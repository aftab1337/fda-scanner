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

  /** Text search on description. */
  search(query: string, limit = 20): BrandedFood[] {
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
      ORDER BY updated_at DESC
      LIMIT ?
    `).all(pattern, limit) as BrandedFood[];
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