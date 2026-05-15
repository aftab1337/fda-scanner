import { productRepository } from '../repositories/product.repository.js';
import { fdcApiClient } from './fdc-api.js';
import type { BrandedFood } from '../types/fda.js';
import { NotFoundError } from '../utils/errors.js';
import { logger } from '../config/logger.js';

export class ProductService {
  /**
   * Lookup a product by UPC.
   * 1. Check local DB first.
   * 2. If not found and FDC API key is present, query the FDC API and
   *    upsert the result to local DB for next time.
   */
  async getByUpc(upc: string): Promise<BrandedFood> {
    const clean = upc.replace(/[^0-9]/g, '');
    if (!clean) throw new NotFoundError('Invalid UPC format');

    let product = productRepository.findByUpc(clean);

    if (!product && process.env.FDC_API_KEY) {
      logger.info({ msg: 'UPC not in DB, querying FDC API', upc: clean });
      const apiResults = await fdcApiClient.search(clean, 5);
      const match = apiResults.find(p =>
        p.gtinUpc === clean || String(p.gtinUpc).padStart(13, '0') === clean,
      );

      if (match) {
        product = this.mapApiToProduct(match);
        productRepository.upsert(product);
        logger.info({ msg: 'FDC API result cached locally', upc: clean, fdcId: match.fdcId });
      }
    }

    if (!product) throw new NotFoundError(`No product found for UPC: ${clean}`);
    return product;
  }

  /** Text search — searches local DB only. */
  search(query: string, limit = 20): BrandedFood[] {
    return productRepository.search(query.trim(), limit);
  }

  private mapApiToProduct(apiResult: import('../types/fda.js').FdcApiResponse): BrandedFood {
    const n = apiResult.labelNutrients ?? {};
    return {
      fdcId: apiResult.fdcId,
      description: apiResult.description ?? '',
      brandOwner: apiResult.brandOwner ?? null,
      brandName: apiResult.brandName ?? null,
      subbrandName: null,
      upc: apiResult.gtinUpc ?? '',
      ingredients: apiResult.ingredients ?? null,
      servingSize: apiResult.servingSize ?? null,
      servingSizeUnit: apiResult.servingSizeUnit ?? null,
      calories: n.calories?.value ?? null,
      totalFat: n.totalFat?.value ?? null,
      saturatedFat: n.saturatedFat?.value ?? null,
      transFat: n.transFat?.value ?? null,
      cholesterol: n.cholesterol?.value ?? null,
      sodium: n.sodium?.value ?? null,
      totalCarbs: n.totalCarbohydrate?.value ?? null,
      dietaryFiber: n.dietaryFiber?.value ?? null,
      totalSugars: n.totalSugars?.value ?? null,
      addedSugars: n.addedSugars?.value ?? null,
      protein: n.protein?.value ?? null,
      vitaminD: n.vitaminD?.value ?? null,
      calcium: n.calcium?.value ?? null,
      iron: n.iron?.value ?? null,
      potassium: n.potassium?.value ?? null,
      marketplace: null,
      dataType: 'Branded',
      publicationDate: null,
    };
  }
}

export const productService = new ProductService();