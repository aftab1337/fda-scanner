/**
 * ETL Cron — Automated USDA FDC data refresh
 *
 * Runs on a schedule (default: weekly, Sat 02:00 UTC) to keep the local
 * SQLite DB in sync with the latest USDA FoodData Central release.
 *
 * Strategy:
 *   1. Check DB staleness (skip if data is < 7 days old by default).
 *   2. Stream-parse branded_food.csv through the existing ETL upsert logic.
 *   3. Build the nutrient lookup from food_nutrient.csv at start-up.
 *   4. Log progress, duration, and final row counts.
 *
 * Usage:
 *   node dist/data/etl-cron.js       — start scheduler (keeps process alive)
 *   node dist/data/etl-cron.js --once — run ETL once without scheduling
 *
 * Env vars:
 *   ETL_CRON_SCHEDULE   — cron expression (default: '0 2 * * 6', Sat 02:00 UTC)
 *   ETL_FORCE=true      — skip staleness check and run regardless
 *   ETL_RESET=true      — wipe DB before re-importing
 *   ETL_DATA_DIR=./data — override data directory
 *   FDC_API_KEY=...     — required for USDA authenticated endpoints
 */

import { createReadStream, existsSync, statSync } from 'fs';
import { createInterface } from 'readline';
import { join, resolve } from 'path';
import https from 'https';
import http from 'http';
import cron from 'node-cron';
import type { NutrientMap } from './etl-cron-types.js';
import { logger } from '../config/logger.js';
import db from '../config/database.js';
import { productRepository } from '../repositories/product.repository.js';
import { runMigrations } from './migrate.js';

// ── Key FDC nutrient IDs ──────────────────────────────────────────────────────

const NUTRIENTS: Record<number, string> = {
  1008: 'calories',    1004: 'totalFat',    1253: 'saturatedFat',
  1257: 'transFat',    1010: 'cholesterol', 1093: 'sodium',
  1005: 'totalCarbs',  1079: 'dietaryFiber', 2000: 'totalSugars',
  2003: 'addedSugars', 1003: 'protein',    1110: 'vitaminD',
  1087: 'calcium',     1089: 'iron',        1092: 'potassium',
};

// ── CSV helpers (same as etl.ts) ────────────────────────────────────────────────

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

const str = (v: string) => v?.trim() ?? '';
const num = (v: string): number | null => {
  const n = parseFloat(v);
  return isNaN(n) ? null : n;
};

// ── Nutrient lookup ─────────────────────────────────────────────────────────────

async function buildNutrientLookup(nutrientPath: string): Promise<NutrientMap> {
  const lookup = new Map<number, Map<number, number>>();
  let rows = 0;

  if (!existsSync(nutrientPath)) {
    logger.warn({ msg: 'ETL cron: food_nutrient.csv not found', path: nutrientPath });
    return { get: () => null };
  }

  const rl = createInterface({
    input: createReadStream(nutrientPath, { encoding: 'utf-8', highWaterMark: 256 * 1024 }),
    crlfDelay: Infinity,
  });

  let headers: string[] = [];

  for await (const rawLine of rl) {
    if (!rawLine.trim()) continue;

    const values = parseCsvLine(rawLine);

    if (headers.length === 0) {
      headers = values.map(h => h.trim().replace(/^["']|["']$/g, ''));
      continue;
    }

    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = values[i] ?? ''; });

    const fdcId = parseInt(row['fdc_id'] ?? '', 10);
    const nutrientId = parseInt(row['nutrient_id'] ?? '', 10);
    const amount = parseFloat(row['amount'] ?? '');

    if (!isNaN(fdcId) && !isNaN(nutrientId) && !isNaN(amount) && NUTRIENTS[nutrientId]) {
      if (!lookup.has(fdcId)) lookup.set(fdcId, new Map());
      lookup.get(fdcId)!.set(nutrientId, amount);
    }

    rows++;
    if (rows % 5_000_000 === 0) {
      logger.info({ msg: 'ETL cron: nutrient rows indexed', count: rows.toLocaleString() });
    }
  }

  logger.info({ msg: 'ETL cron: nutrient lookup ready', fdcIds: lookup.size.toLocaleString(), rows: rows.toLocaleString() });

  return {
    get: (fdcId: number, nutrientId: number) => lookup.get(fdcId)?.get(nutrientId) ?? null,
  };
}

// ── ETL core ─────────────────────────────────────────────────────────────────

interface EtlResult {
  rowsUpserted: number;
  skipped: number;
  durationMs: number;
}

async function runEtl(
  brandedPath: string,
  nutrientMap: NutrientMap,
  options: { reset: boolean },
): Promise<EtlResult> {
  if (options.reset) {
    logger.info('ETL cron: ETL_RESET=true — wiping existing data…');
    db.exec('DELETE FROM products;');
  }

  const start = Date.now();
  let totalUpserted = 0;
  let skipped = 0;
  const BATCH = 5_000;
  let batch: Parameters<typeof productRepository.upsertBatch>[0] = [];
  let lastLog = start;
  let lineNo = 0;

  const rl = createInterface({
    input: createReadStream(brandedPath, { encoding: 'utf-8', highWaterMark: 256 * 1024 }),
    crlfDelay: Infinity,
  });

  let headers: string[] = [];

  for await (const rawLine of rl) {
    lineNo++;

    if (lineNo % 500_000 === 0) {
      const elapsed = ((Date.now() - lastLog) / 1000).toFixed(1);
      logger.info({ msg: 'ETL cron: progress', lines: lineNo.toLocaleString(), elapsed_s: elapsed });
      lastLog = Date.now();
    }

    if (!rawLine.trim()) continue;

    const values = parseCsvLine(rawLine);

    if (headers.length === 0) {
      headers = values.map(h => h.trim().replace(/^["']|["']$/g, ''));
      continue;
    }

    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = values[i] ?? ''; });

    const fdcId = parseInt(str(row['fdc_id'] ?? ''), 10);
    const upc = str(row['gtin_upc'] ?? '');
    const description = str(row['short_description'] ?? '');

    if (!fdcId || (!upc && !description)) { skipped++; continue; }

    const nut = (id: number) => nutrientMap.get(fdcId, id);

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

  if (batch.length > 0) {
    productRepository.upsertBatch(batch);
    totalUpserted += batch.length;
  }

  return { rowsUpserted: totalUpserted, skipped, durationMs: Date.now() - start };
}

// ── Staleness check ─────────────────────────────────────────────────────────

function isDataStale(maxAgeDays = 7): boolean {
  try {
    const result = db
      .prepare('SELECT MAX(updated_at) as updated_at FROM products')
      .get() as { updated_at: string | null } | undefined;

    const updatedAt = result?.updated_at;

    if (!updatedAt) {
      logger.info({ msg: 'ETL cron: no products in DB — will run ETL' });
      return true;
    }

    const lastUpdate = new Date(updatedAt).getTime();
    const ageDays = (Date.now() - lastUpdate) / (1000 * 60 * 60 * 24);

    logger.info({ msg: 'ETL cron: DB age check', ageDays: Math.round(ageDays * 10) / 10 + ' days' });
    return ageDays > maxAgeDays;
  } catch {
    return true;
  }
}

// ── USDA download ─────────────────────────────────────────────────────────────

async function downloadUsdaCsv(url: string, apiKey: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const isHttps = url.startsWith('https');
    const mod = isHttps ? https : http;

    const req = mod.get(url, {
      headers: { Authorization: `Basic ${Buffer.from(apiKey + ':').toString('base64')}` },
      timeout: 300_000,
    }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        const location = res.headers.location;
        if (location) { downloadUsdaCsv(location, apiKey).then(resolve).catch(reject); return; }
      }
      if (res.statusCode !== 200) {
        reject(new Error(`USDA download failed: HTTP ${res.statusCode}`));
        return;
      }

      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });

    req.on('error', reject);
    req.setTimeout(300_000, () => { req.destroy(); reject(new Error('Download timed out')); });
  });
}

// ── Main ETL executor ─────────────────────────────────────────────────────────

async function executeEtl(): Promise<void> {
  const dataDir = resolve(process.env.ETL_DATA_DIR ?? process.cwd(), 'data');
  const brandedPath = join(dataDir, 'branded_food.csv');
  const nutrientPath = join(dataDir, 'food_nutrient.csv');

  if (!existsSync(brandedPath)) {
    // Attempt auto-download from USDA if CSV is missing
    const apiKey = process.env.FDC_API_KEY ?? '';
    const downloadUrl = process.env.ETL_DOWNLOAD_URL ?? '';

    if (apiKey && downloadUrl) {
      logger.info({ msg: 'ETL cron: CSV not found — attempting USDA auto-download' });
      try {
        const zipBuffer = await downloadUsdaCsv(downloadUrl, apiKey);
        // Zip extraction would go here — for now, surface the error
        logger.info({ msg: 'ETL cron: zip downloaded, extraction requires unzip step' });
      } catch (err) {
        logger.error({ msg: 'ETL cron: auto-download failed', err });
      }
    }

    throw new Error(`branded_food.csv not found at ${brandedPath} — set ETL_DATA_DIR or download from https://fdc.nal.usda.gov/data-download-files.html`);
  }

  const stat = statSync(brandedPath);
  logger.info({ msg: 'ETL cron: starting', path: brandedPath, sizeMb: Math.round(stat.size / 1e6) });

  const reset = process.env.ETL_RESET === 'true';
  const nutrientMap = await buildNutrientLookup(nutrientPath);
  const result = await runEtl(brandedPath, nutrientMap, { reset });

  logger.info({
    msg: 'ETL cron: complete',
    rowsUpserted: result.rowsUpserted.toLocaleString(),
    skipped: result.skipped.toLocaleString(),
    durationMs: result.durationMs,
  });

  logger.info({
    msg: 'ETL cron: DB product count',
    count: productRepository.count().toLocaleString(),
  });
}

// ── Cron scheduler ─────────────────────────────────────────────────────────

function startScheduler(schedule: string) {
  if (!cron.validate(schedule)) throw new Error(`Invalid cron expression: ${schedule}`);

  logger.info({ msg: 'ETL cron: scheduler started', schedule });

  cron.schedule(schedule, async () => {
    logger.info({ msg: 'ETL cron: tick received' });

    if (!isDataStale() && process.env.ETL_FORCE !== 'true') {
      logger.info({ msg: 'ETL cron: data is fresh — skipping this run' });
      return;
    }

    if (!process.env.FDC_API_KEY) {
      logger.warn({ msg: 'ETL cron: FDC_API_KEY not set — skipping ETL' });
      return;
    }

    try {
      await executeEtl();
    } catch (err) {
      logger.error({ msg: 'ETL cron: run failed', err });
    }
  });
}

// ── CLI ────────────────────────────────────────────────────────────────────────

async function main() {
  runMigrations();

  const isOnce = process.argv.includes('--once');
  const schedule = process.env.ETL_CRON_SCHEDULE ?? '0 2 * * 6'; // Sat 02:00 UTC

  if (isOnce) {
    logger.info({ msg: 'ETL cron: --once mode' });
    if (!isDataStale() && process.env.ETL_FORCE !== 'true') {
      logger.info({ msg: 'ETL cron: data is fresh — use ETL_FORCE=true to override' });
      return;
    }
    await executeEtl();
    return;
  }

  startScheduler(schedule);

  process.stdin.resume();
  logger.info({ msg: 'ETL cron: process waiting for scheduled runs (Ctrl+C to exit)' });

  process.on('SIGTERM', () => { logger.info('ETL cron: SIGTERM received'); process.exit(0); });
  process.on('SIGINT', () => { logger.info('ETL cron: SIGINT received'); process.exit(0); });
}

main().catch(err => {
  logger.error({ msg: 'ETL cron: fatal error', err: err.message ?? String(err) });
  process.exit(1);
});