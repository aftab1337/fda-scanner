import db from '../config/database.js';
import type { BrandedFood } from '../types/fda.js';
import { logger } from '../config/logger.js';

export class ProductRepository {
  /** Find a product by UPC (barcode). */
  findByUpc(upc: string): BrandedFood | null {
    return db.prepare(`
      SELECT id, fdc_id as fdcId, description, brand_owner as brandOwner,
             brand_name as brandName, subbrand_name as subbrandName,
             upc, ingredients, serving_size as servingSize,
             serving_size_unit as servingSizeUnit,
             calories, total_fat as totalFat, saturated_fat as saturatedFat,
             trans_fat as transFat, cholesterol, sodium,
             total_carbs as totalCarbs, dietary_fiber as dietaryFiber,
             total_sugars as totalSugars, added_sugars as addedSugars,
             protein, vitamin_d as vitaminD, calcium, iron, potassium,
             marketplace, data_type as dataType, publication_date as publicationDate,
             updated_at as updatedAt
      FROM products WHERE upc = ? COLLATE NOCASE
    `).get(upc) as BrandedFood | null;
  }

  /**
   * Full-text search using the FTS5 virtual table.
   * Falls back to LIKE scan if the FTS table is unavailable.
   */
  search(query: string, limit = 20): BrandedFood[] {
    // Sanitise FTS query — escape special characters and wrap each token in *...*
    const ftsQuery = query
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(token => `*${token.replace(/[*"]/g, '')}*`)
      .join(' ');

    try {
      const rows = db.prepare(`
        SELECT p.id, p.fdc_id as fdcId, p.description, p.brand_owner as brandOwner,
               p.brand_name as brandName, p.subbrand_name as subbrandName,
               p.upc, p.ingredients, p.serving_size as servingSize,
               p.serving_size_unit as servingSizeUnit,
               p.calories, p.total_fat as totalFat, p.saturated_fat as saturatedFat,
               p.trans_fat as transFat, p.cholesterol, p.sodium,
               p.total_carbs as totalCarbs, p.dietary_fiber as dietaryFiber,
               p.total_sugars as totalSugars, p.added_sugars as addedSugars,
               p.protein, p.vitamin_d as vitaminD, p.calcium, p.iron, p.potassium,
               p.marketplace, p.data_type as dataType,
               p.publication_date as publicationDate,
               p.updated_at as updatedAt,
               bm25(products_fts) AS rank
        FROM products_fts
        JOIN products p ON p.id = products_fts.rowid
        WHERE products_fts MATCH ?
        ORDER BY rank ASC
        LIMIT ?
      `).all(ftsQuery, limit) as BrandedFood[];

      return rows;
    } catch (err) {
      logger.warn({ msg: 'FTS5 search failed, falling back to LIKE', err });
      // Fallback for environments where FTS5 is unavailable
      const pattern = `%${query}%`;
      return db.prepare(`
        SELECT id, fdc_id as fdcId, description, brand_owner as brandOwner,
               brand_name as brandName, subbrand_name as subbrandName,
               upc, ingredients, serving_size as servingSize,
               serving_size_unit as servingSizeUnit,
               calories, total_fat as totalFat, saturated_fat as saturatedFat,
               trans_fat as transFat, cholesterol, sodium,
               total_carbs as totalCarbs, dietary_fiber as dietaryFiber,
               total_sugars as totalSugars, added_sugars as addedSugars,
               protein, vitamin_d as vitaminD, calcium, iron, potassium,
               marketplace, data_type as dataType, publication_date as publicationDate,
               updated_at as updatedAt
        FROM products
        WHERE description LIKE ? COLLATE NOCASE
           OR brand_name LIKE ? COLLATE NOCASE
        ORDER BY updated_at DESC
        LIMIT ?
      `).all(pattern, pattern, limit) as BrandedFood[];
    }
  }

  /** Upsert a single product. */
  upsert(product: BrandedFood): void {
    db.prepare(`
      INSERT INTO products (
        fdc_id, description, brand_owner, brand_name, subbrand_name,
        upc, ingredients, serving_size, serving_size_unit,
        calories, total_fat, saturated_fat, trans_fat, cholesterol, sodium,
        total_carbs, dietary_fiber, total_sugars, added_sugars, protein,
        vitamin_d, calcium, iron, potassium,
        marketplace, data_type, publication_date, updated_at
      ) VALUES (
        @fdcId, @description, @brandOwner, @brandName, @subbrandName,
        @upc, @ingredients, @servingSize, @servingSizeUnit,
        @calories, @totalFat, @saturatedFat, @transFat, @cholesterol, @sodium,
        @totalCarbs, @dietaryFiber, @totalSugars, @addedSugars, @protein,
        @vitaminD, @calcium, @iron, @potassium,
        @marketplace, @dataType, @publicationDate, datetime('now')
      )
      ON CONFLICT(upc) DO UPDATE SET
        description=excluded.description,
        brand_owner=excluded.brand_owner,
        brand_name=excluded.brand_name,
        subbrand_name=excluded.subbrand_name,
        ingredients=excluded.ingredients,
        serving_size=excluded.serving_size,
        serving_size_unit=excluded.serving_size_unit,
        calories=excluded.calories,
        total_fat=excluded.total_fat,
        saturated_fat=excluded.saturated_fat,
        trans_fat=excluded.trans_fat,
        cholesterol=excluded.cholesterol,
        sodium=excluded.sodium,
        total_carbs=excluded.total_carbs,
        dietary_fiber=excluded.dietary_fiber,
        total_sugars=excluded.total_sugars,
        added_sugars=excluded.added_sugars,
        protein=excluded.protein,
        vitamin_d=excluded.vitamin_d,
        calcium=excluded.calcium,
        iron=excluded.iron,
        potassium=excluded.potassium,
        updated_at=datetime('now')
    `).run(product);
  }

  /** Batch upsert — runs inside a transaction for speed. */
  upsertBatch(products: BrandedFood[]): void {
    const upsert = db.transaction((items: BrandedFood[]) => {
      const stmt = db.prepare(`
        INSERT INTO products (
          fdc_id, description, brand_owner, brand_name, subbrand_name,
          upc, ingredients, serving_size, serving_size_unit,
          calories, total_fat, saturated_fat, trans_fat, cholesterol, sodium,
          total_carbs, dietary_fiber, total_sugars, added_sugars, protein,
          vitamin_d, calcium, iron, potassium,
          marketplace, data_type, publication_date, updated_at
        ) VALUES (
          @fdcId, @description, @brandOwner, @brandName, @subbrandName,
          @upc, @ingredients, @servingSize, @servingSizeUnit,
          @calories, @totalFat, @saturatedFat, @transFat, @cholesterol, @sodium,
          @totalCarbs, @dietaryFiber, @totalSugars, @addedSugars, @protein,
          @vitaminD, @calcium, @iron, @potassium,
          @marketplace, @dataType, @publicationDate, datetime('now')
        )
        ON CONFLICT(upc) DO UPDATE SET
          description=excluded.description,
          brand_owner=excluded.brand_owner,
          brand_name=excluded.brand_name,
          subbrand_name=excluded.subbrand_name,
          ingredients=excluded.ingredients,
          serving_size=excluded.serving_size,
          serving_size_unit=excluded.serving_size_unit,
          calories=excluded.calories,
          total_fat=excluded.total_fat,
          saturated_fat=excluded.saturated_fat,
          trans_fat=excluded.trans_fat,
          cholesterol=excluded.cholesterol,
          sodium=excluded.sodium,
          total_carbs=excluded.total_carbs,
          dietary_fiber=excluded.dietary_fiber,
          total_sugars=excluded.total_sugars,
          added_sugars=excluded.added_sugars,
          protein=excluded.protein,
          vitamin_d=excluded.vitamin_d,
          calcium=excluded.calcium,
          iron=excluded.iron,
          potassium=excluded.potassium,
          updated_at=datetime('now')
      `);
      for (const p of items) stmt.run(p);
    });
    upsert(products);
  }

  count(): number {
    const { cnt } = db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number };
    return cnt;
  }
}

export const productRepository = new ProductRepository();