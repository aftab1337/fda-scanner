import type { Request, Response, NextFunction } from 'express';
import { productService } from '../services/product.service.js';
import { ValidationError } from '../utils/errors.js';

export class ProductController {
  /**
   * GET /api/products/:upc
   * Barcode lookup — tries local DB first, then FDC API as fallback.
   */
  async getByUpc(req: Request, res: Response, next: NextFunction) {
    try {
      const upc = String(req.params.upc ?? '');
      if (!upc) throw new ValidationError('UPC is required');
      const product = await productService.getByUpc(upc);
      res.json({ status: 'success', data: product });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/products/search?q=query&limit=20
   * Full-text search on local DB.
   */
  async search(req: Request, res: Response, next: NextFunction) {
    try {
      const q = String(req.query.q ?? '');
      if (!q.trim()) throw new ValidationError('Search query is required');
      const limit = Math.min(parseInt(String(req.query.limit ?? '20'), 10), 100);
      const results = productService.search(q, limit);
      res.json({ status: 'success', data: results, count: results.length });
    } catch (err) {
      next(err);
    }
  }
}

export const productController = new ProductController();