import { LRUCache } from 'lru-cache';
import { config } from '../config/index.js';
import type { FdcApiResponse } from '../types/fda.js';
import { logger } from '../config/logger.js';

const BASE = 'https://api.nal.usda.gov/fdc/v1';

function buildClient(cache: LRUCache<string, FdcApiResponse | FdcApiResponse[]>) {
  const apiKey = config.fdc.apiKey;

  return {
    /**
     * Look up a single product by its FDC ID.
     * Result is cached keyed by `"id-{fdcId}"` for 1 hour.
     */
    async getById(fdcId: number): Promise<FdcApiResponse | null> {
      const key = `id-${fdcId}`;
      const cached = cache.get(key) as FdcApiResponse | undefined;
      if (cached !== undefined) {
        logger.debug({ msg: '[FDC cache HIT] getById', fdcId });
        return cached;
      }

      const url = `${BASE}/food/${fdcId}?api_key=${apiKey}`;
      const res = await fetch(url);
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error(`FDC API ${res.status} for fdcId ${fdcId}`);
      }

      const data = await res.json() as FdcApiResponse;
      cache.set(key, data);
      logger.debug({ msg: '[FDC cache MISS] getById', fdcId });
      return data;
    },

    /**
     * Search products by query string.
     * Results are cached keyed by `"search-{query}-{pageSize}"` for 10 minutes.
     */
    async search(query: string, pageSize = 25): Promise<FdcApiResponse[]> {
      const key = `search-${query}-${pageSize}`;
      const cached = cache.get(key) as FdcApiResponse[] | undefined;
      if (cached !== undefined) {
        logger.debug({ msg: '[FDC cache HIT] search', query });
        return cached;
      }

      const url = `${BASE}/foods/search?api_key=${apiKey}&query=${encodeURIComponent(query)}&pageSize=${pageSize}&dataType=Branded`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`FDC search API ${res.status}`);

      const payload = await res.json() as { foods: FdcApiResponse[] };
      const foods = payload.foods ?? [];
      cache.set(key, foods);
      logger.debug({ msg: '[FDC cache MISS] search', query, hits: foods.length });
      return foods;
    },

    /**
     * Fetch multiple products by their FDC IDs in one call (up to 25).
     * Caches each individual `getById` result; also returns a cached array
     * keyed by `"batch-{sortedIds}"`.
     */
    async getByIds(fdcIds: number[]): Promise<FdcApiResponse[]> {
      if (fdcIds.length === 0) return [];
      const sorted = [...fdcIds].sort((a, b) => a - b);
      const batchKey = `batch-${sorted.join(',')}`;
      const cached = cache.get(batchKey) as FdcApiResponse[] | undefined;
      if (cached !== undefined) {
        logger.debug({ msg: '[FDC cache HIT] getByIds', count: fdcIds.length });
        return cached;
      }

      const url = `${BASE}/foods?api_key=${apiKey}&fdcIds=${sorted.join(',')}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`FDC batch API ${res.status}`);

      const foods = await res.json() as FdcApiResponse[];
      // Individual IDs cached separately so individual lookups hit cache next time
      for (const food of foods) {
        cache.set(`id-${food.fdcId}`, food);
      }
      cache.set(batchKey, foods);
      logger.debug({ msg: '[FDC cache MISS] getByIds', count: fdcIds.length });
      return foods;
    },

    /** Clear the entire cache (useful between ETL runs). */
    clearCache() {
      cache.clear();
      logger.info('FDC API cache cleared');
    },
  };
}

// ── Cache instance ────────────────────────────────────────────────────────────
// 'search' results: up to 50 entries, TTL 10 min
// 'id-*' results: up to 10 000 entries, TTL 60 min
// 'batch-*' results: up to 500 entries, TTL 60 min
const cache = new LRUCache<string, FdcApiResponse | FdcApiResponse[]>({
  max: 10_000,
  ttl: 60 * 60 * 1000,
  updateAgeOnGet: false,
  sizeCalculation: (val) => {
    if (Array.isArray(val)) return val.length;
    if (typeof val === 'object' && val !== null) return 1;
    return 1;
  },
});

export type FdcApiClient = ReturnType<typeof buildClient>;
export const fdcApiClient: FdcApiClient = buildClient(cache);

logger.info({
  msg: 'FDC API client initialised',
  hasKey: Boolean(config.fdc.apiKey),
  cacheMax: cache.max,
  cacheTtlMs: cache.ttl,
});