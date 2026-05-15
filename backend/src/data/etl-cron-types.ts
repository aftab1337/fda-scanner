/** Shared types for ETL cron components */

export interface NutrientMap {
  /** Returns the nutrient amount for a given fdcId + nutrientId, or null if absent. */
  get(fdcId: number, nutrientId: number): number | null;
}

export interface EtlResult {
  rowsUpserted: number;
  skipped: number;
  durationMs: number;
}