import { config } from '../config/index.js';
import type { FdcApiResponse } from '../types/fda.js';
import { logger } from '../config/logger.js';

const BASE = 'https://api.nal.usda.gov/fdc/v1';

export class FdcApiClient {
  private get apiKey() {
    return config.fdc.apiKey;
  }

  /** Look up a single product by its FDC ID. */
  async getById(fdcId: number): Promise<FdcApiResponse | null> {
    const url = `${BASE}/food/${fdcId}?api_key=${this.apiKey}`;
    const res = await fetch(url);
    if (!res.ok) {
      if (res.status === 404) return null;
      throw new Error(`FDC API ${res.status} for fdcId ${fdcId}`);
    }
    return res.json() as Promise<FdcApiResponse>;
  }

  /** Search products by query string (up to 150 results). */
  async search(query: string, pageSize = 25): Promise<FdcApiResponse[]> {
    const url = `${BASE}/foods/search?api_key=${this.apiKey}&query=${encodeURIComponent(query)}&pageSize=${pageSize}&dataType=Branded`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`FDC search API ${res.status}`);
    const data = await res.json() as { foods: FdcApiResponse[] };
    return data.foods ?? [];
  }

  /** Fetch multiple products by their FDC IDs in one call (up to 25). */
  async getByIds(fdcIds: number[]): Promise<FdcApiResponse[]> {
    if (fdcIds.length === 0) return [];
    const url = `${BASE}/foods?api_key=${this.apiKey}&fdcIds=${fdcIds.join(',')}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`FDC batch API ${res.status}`);
    return res.json() as Promise<FdcApiResponse[]>;
  }
}

export const fdcApiClient = new FdcApiClient();
logger.info({ msg: 'FDC API client initialised', hasKey: Boolean(config.fdc.apiKey) });