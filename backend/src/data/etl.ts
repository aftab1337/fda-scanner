/**
 * ETL — USDA FoodData Central (April 2026 Release)
 *
 * Strategy:
 *   1. Stream `branded_food.csv` → upsert product metadata to SQLite.
 *      (Delivered as a ^-delimited CSV; no nutrients in that file.)
 *   2. Stream `food_nutrient.csv` in the same pass — for each fdc_id we
 *      encounter, collect its nutrients and UPDATE the previously-inserted
 *      row in a second pass (or buffer in memory and flush after the first pass).
 *
 * Because the full branded_food.csv can be 3-4 M rows (~1 GB), we:
 *   - First pass: insert all products with nutrients = NULL
 *   - Second pass: update nutrient columns for each fdc_id
 *
 * The food_nutrient.csv is processed after branded_food.csv; it maps
 * fdc_id + nutrient_id → amount (one row per nutrient per product).
 *
 * Usage:
 *   FDC_RESET=true npm run etl:run    — wipe DB before import
 *   FDC_CSV_PATH=/path/to/file       — override branded_food.csv location
 */

import { createReadStream, existsSync, statSync } from 'fs';
import { createInterface } from 'readline';
import { resolve } from 'path';
import { config } from '../config/index.js';
import { logger } from '../config/logger.js';
import db from '../config/database.js';
import { productRepository } from '../repositories/product.repository.js';

// ── Key FDC nutrient IDs we store ────────────────────────────────────────────

const NUTRIENTS: Record<number, string> = {
  1008: 'calories',      // energy_kcal
  1004: 'totalFat',      // total fat (g)
  1253: 'saturatedFat',  // fatty acids, total saturated (g)
  1257: 'transFat',      // fatty acids, total trans (g)
  1010: 'cholesterol',   // cholesterol (mg)
  1093: 'sodium',        // sodium (mg)
  1005: 'totalCarbs',    // carbohydrate, by difference (g)
  1079: 'dietaryFiber',  // fiber, total dietary (g)
  2000: 'totalSugars',   // sugars, total (g)
  2003: 'addedSugars',   // added sugars (g)  [might be missing → fallback to 2000]
  1003: 'protein',        // protein (g)
  1110: 'vitaminD',       // vitamin D (D2 + D3) (mcg)
  1087: 'calcium',        // calcium (mg)
  1089: 'iron',           // iron (mg)
  1092: 'potassium',      // potassium (mg)
};

// ── CSV line parser (handles FDC's ^ delimiter and quoted fields) ─────────────

// FDC CSVs use , (comma) as delimiter and " for quoting
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let inQuotes = false;
  let current = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// ── Product row → object keyed by header name ─────────────────────────────────

type CsvRow = Record<string, string>;

function parseBrandedFoodRow(values: string[], headers: string[]): CsvRow {
  const row: CsvRow = {};
  headers.forEach((h, i) => { row[h] = values[i] ?? ''; });
  return row;
}

function parseNutrientRow(values: string[], headers: string[]): CsvRow {
  const row: CsvRow = {};
  headers.forEach((h, i) => { row[h] = values[i] ?? ''; });
  return row;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const str = (v: string) => v?.trim() ?? '';
const num = (v: string): number | null => {
  const n = parseFloat(v);
  return isNaN(n) ? null : n;
};

// ── Main ─────────────────────────────────────────────────────────────────────

async function parseCsv<T extends CsvRow>(
  filePath: string,
  headerGuard: string,
  parser: (values: string[], headers: string[]) => T,
): Promise<{ headers: string[]; rows: T[] }> {
  const headers: string[] = [];
  const rows: T[] = [];

  const rl = createInterface({
    input: createReadStream(filePath, { encoding: 'utf-8', highWaterMark: 128 * 1024 }),
    crlfDelay: Infinity,
  });

  let lineNo = 0;
  for await (const rawLine of rl) {
    lineNo++;
    if (!rawLine.trim()) continue;

    const values = parseCsvLine(rawLine);

    if (headers.length === 0) {
      // Verify delimiter by checking first header name
      headers.push(...values.map(h => h.trim().replace(/^["']|["']$/g, '')));
      logger.info({ msg: 'CSV header', colCount: headers.length, sample: headers.slice(0, 5).join(' | ') });
      continue;
    }

    rows.push(parser(values, headers));
  }

  return { headers, rows };
}

async function runEtl() {
  const reset = process.env.FDC_RESET === 'true';
  const csvDir = resolve(process.cwd(), 'data');
  const brandedPath = resolve(csvDir, 'branded_food.csv');
  const nutrientPath = resolve(csvDir, 'food_nutrient.csv');

  // ── Validate files ─────────────────────────────────────────────────────────

  if (!existsSync(brandedPath)) {
    logger.error({ msg: 'branded_food.csv not found', path: brandedPath });
    logger.info({ msg: 'Download from https://fdc.nal.usda.gov/data-download-files.html' });
    process.exit(1);
  }

  if (reset) {
    logger.info('FDC_RESET=true — wiping existing data…');
    db.exec('DELETE FROM products;');
    logger.info('Database wiped.');
  }

  // ── Build nutrient lookup from food_nutrient.csv ─────────────────────────
  //    We load ALL (fdc_id, nutrient_id, amount) rows into a Map so we can
  //    do a fast lookup when processing branded_food rows.

  logger.info({ msg: 'Building nutrient lookup from food_nutrient.csv', path: nutrientPath });

  const nutrientLookup = new Map<number, Map<number, number>>();
  let nutRows = 0;

  if (existsSync(nutrientPath)) {
    const rl = createInterface({
      input: createReadStream(nutrientPath, { encoding: 'utf-8', highWaterMark: 256 * 1024 }),
      crlfDelay: Infinity,
    });

    let headers: string[] = [];
    let lineNo = 0;

    for await (const rawLine of rl) {
      lineNo++;
      if (!rawLine.trim()) continue;

      const values = parseCsvLine(rawLine);

      if (headers.length === 0) {
        headers = values.map(h => h.trim().replace(/^["']|["']$/g, ''));
        continue;
      }

      const row: CsvRow = {};
      headers.forEach((h, i) => { row[h] = values[i] ?? ''; });

      const fdcId = parseInt(row['fdc_id'] ?? '', 10);
      const nutrientId = parseInt(row['nutrient_id'] ?? '', 10);
      const amount = parseFloat(row['amount'] ?? '');

      if (!isNaN(fdcId) && !isNaN(nutrientId) && !isNaN(amount) && NUTRIENTS[nutrientId]) {
        if (!nutrientLookup.has(fdcId)) nutrientLookup.set(fdcId, new Map());
        nutrientLookup.get(fdcId)!.set(nutrientId, amount);
      }

      nutRows++;
      if (nutRows % 5_000_000 === 0) {
        logger.info({ msg: '  nutrient rows indexed', count: nutRows.toLocaleString() });
      }
    }

    logger.info({ msg: 'Nutrient lookup built', fdcIds: nutrientLookup.size.toLocaleString(), totalRows: nutRows.toLocaleString() });
  } else {
    logger.warn({ msg: 'food_nutrient.csv not found — nutrients will be null' });
  }

  // ── Stream branded_food.csv and upsert ───────────────────────────────────

  const stats = statSync(brandedPath);
  logger.info({ msg: 'Processing branded_food.csv', path: brandedPath, sizeMb: Math.round(stats.size / 1e6) });

  let totalUpserted = 0;
  let skipped = 0;
  const BATCH = 5_000;
  let batch: Parameters<typeof productRepository.upsertBatch>[0] = [];

  const rl = createInterface({
    input: createReadStream(brandedPath, { encoding: 'utf-8', highWaterMark: 256 * 1024 }),
    crlfDelay: Infinity,
  });

  let headers: string[] = [];
  let lineNo = 0;
  let lastLog = Date.now();

  for await (const rawLine of rl) {
    lineNo++;

    if (lineNo % 500_000 === 0) {
      const elapsed = ((Date.now() - lastLog) / 1000).toFixed(1);
      logger.info({ msg: 'Progress', lines: lineNo.toLocaleString(), upserted: totalUpserted.toLocaleString(), elapsed_s: elapsed });
      lastLog = Date.now();
    }

    if (!rawLine.trim()) continue;

    const values = parseCsvLine(rawLine);

    if (headers.length === 0) {
      headers = values.map(h => h.trim().replace(/^["']|["']$/g, ''));
      logger.info({ msg: 'branded_food header', colCount: headers.length, sample: headers.slice(0, 5).join(' | ') });
      continue;
    }

    const row = parseBrandedFoodRow(values, headers);

    const fdcId = parseInt(str(row['fdc_id'] ?? ''), 10);
    const upc = str(row['gtin_upc'] ?? '');
    // The actual product name is in short_description (column 19), not a dedicated "description" column.
    // Column [5] is the "ingredients" field.
    const description = str(row['short_description'] ?? '');

    if (!fdcId || (!upc && !description)) { skipped++; continue; }

    // Look up nutrients for this fdc_id
    const nutMap = nutrientLookup.get(fdcId);
    const nut = (id: number) => nutMap?.get(id) ?? null;

    batch.push({
      fdcId,
      description,
      brandOwner: str(row['brand_owner'] ?? ''),
      brandName: str(row['brand_name'] ?? ''),
      subbrandName: str(row['subbrand_name'] ?? ''),
      upc,
      ingredients: str(row['ingredients'] ?? ''),
      servingSize: num(str(row['serving_size'] ?? '')),
      servingSizeUnit: str(row['serving_size_unit'] ?? ''),
      calories: nut(1008),
      totalFat: nut(1004),
      saturatedFat: nut(1253),
      transFat: nut(1257),
      cholesterol: nut(1010),
      sodium: nut(1093),
      totalCarbs: nut(1005),
      dietaryFiber: nut(1079),
      totalSugars: nut(2000),
      addedSugars: nut(2003) ?? nut(2000),
      protein: nut(1003),
      vitaminD: nut(1110),
      calcium: nut(1087),
      iron: nut(1089),
      potassium: nut(1092),
      marketplace: str(row['market_country'] ?? ''),
      dataType: str(row['data_type'] ?? 'Branded'),
      publicationDate: str(row['available_date'] ?? ''),
    });

    if (batch.length >= BATCH) {
      productRepository.upsertBatch(batch);
      totalUpserted += batch.length;
      batch = [];
    }
  }

  // Flush remaining
  if (batch.length > 0) {
    productRepository.upsertBatch(batch);
    totalUpserted += batch.length;
  }

  const elapsed = ((Date.now() - lastLog) / 1000).toFixed(1);
  logger.info({ msg: 'ETL complete', rowsUpserted: totalUpserted.toLocaleString(), skipped, totalMs: elapsed });
  logger.info({ msg: 'DB products', count: productRepository.count().toLocaleString() });
}

runEtl().catch(err => {
  logger.error({ msg: 'ETL failed', err: err.message });
  process.exit(1);
});