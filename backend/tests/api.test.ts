import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';

const mockProduct = {
  fdcId: 1105904,
  description: 'WESSON VEGETABLE OIL',
  brandOwner: 'Richardson Oilseed Products (US) Limited',
  brandName: 'Wesson',
  subbrandName: null,
  upc: '00027000612323',
  ingredients: '100% Soybean Oil',
  servingSize: 15,
  servingSizeUnit: 'MLT',
  calories: 800,
  totalFat: 93.33,
  saturatedFat: 0,
  transFat: 0,
  cholesterol: null,
  sodium: 0,
  totalCarbs: 0,
  dietaryFiber: 0,
  totalSugars: 0,
  addedSugars: 0,
  protein: 0,
  vitaminD: null,
  calcium: 0,
  iron: 0,
  potassium: 0,
  marketplace: 'United States',
  dataType: 'Branded',
  publicationDate: '2020-11-13',
};

const { mockDb, mockPrepare } = vi.hoisted(() => {
  const mp = { get: vi.fn(), all: vi.fn(() => []), run: vi.fn() };
  return { mockDb: { exec: vi.fn(), prepare: vi.fn(() => mp), pragma: vi.fn() }, mockPrepare: mp };
});

const { mockProductSvc } = vi.hoisted(() => ({
  mockProductSvc: {
    getByUpc: vi.fn<(upc: string) => Promise<typeof mockProduct | null>>(),
    search: vi.fn<(query: string, limit: number) => typeof mockProduct[]>(),
  },
}));

vi.mock('../src/config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('../src/config/database.js', () => ({ default: mockDb, __esModule: true }));
vi.mock('../src/services/product.service.js', () => ({ productService: mockProductSvc }));

import { productController } from '../src/controllers/product.controller.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { requestLogger } from '../src/middleware/request-logger.js';

function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(compression());
  app.use(express.json());
  app.use(requestLogger);
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), database: { products: 465110 } });
  });
  app.get('/api/products/search', (req, res, next) => productController.search(req, res, next));
  app.get('/api/products/:upc', (req, res, next) => productController.getByUpc(req, res, next));
  app.use(errorHandler);
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockProductSvc.getByUpc.mockReset();
  mockProductSvc.search.mockReset();
});

// ── Health ───────────────────────────────────────────────────────────────────

describe('Health API', () => {
  it('GET /api/health returns 200 with status ok', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', database: { products: 465110 } });
  });
});

// ── Product Lookup ───────────────────────────────────────────────────────────

describe('Product Lookup — GET /api/products/:upc', () => {
  it('returns product with correct BrandedFood shape', async () => {
    mockProductSvc.getByUpc.mockResolvedValueOnce(mockProduct);
    const app = createApp();
    const res = await request(app).get('/api/products/00027000612323');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'success',
      data: {
        upc: '00027000612323',
        description: 'WESSON VEGETABLE OIL',
        brandName: 'Wesson',
        fdcId: 1105904,
        servingSize: 15,
        servingSizeUnit: 'MLT',
      },
    });
  });

  it('maps all nutrition fields as numbers or null', async () => {
    mockProductSvc.getByUpc.mockResolvedValueOnce(mockProduct);
    const app = createApp();
    const res = await request(app).get('/api/products/00027000612323');
    const d = res.body.data;
    expect(typeof d.fdcId).toBe('number');
    expect(typeof d.upc).toBe('string');
    expect(typeof d.calories).toBe('number');
    expect(d.calories).toBe(800);
    expect(d.totalFat).toBe(93.33);
    expect(d.saturatedFat).toBe(0);
    expect(d.sodium).toBe(0);
    expect(d.cholesterol).toBeNull();
    expect(d.vitaminD).toBeNull();
  });

  it('returns full ingredient string', async () => {
    mockProductSvc.getByUpc.mockResolvedValueOnce(mockProduct);
    const app = createApp();
    const res = await request(app).get('/api/products/00027000612323');
    expect(res.body.data.ingredients).toBe('100% Soybean Oil');
  });

  it('returns success with null data when product not found in DB', async () => {
    mockProductSvc.getByUpc.mockResolvedValueOnce(null);
    const app = createApp();
    const res = await request(app).get('/api/products/99999999999999');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'success', data: null });
  });

  it('returns 500 when service throws unexpected error', async () => {
    mockProductSvc.getByUpc.mockRejectedValueOnce(new Error('Database connection failed'));
    const app = createApp();
    const res = await request(app).get('/api/products/00027000612323');
    expect(res.status).toBe(500);
    expect(res.body.status).toBe('error');
  });
});

// ── Product Search ───────────────────────────────────────────────────────────

describe('Product Search — GET /api/products/search', () => {
  it('returns an array under data key with count field', async () => {
    mockProductSvc.search.mockReturnValueOnce([mockProduct]);
    const app = createApp();
    const res = await request(app).get('/api/products/search?q=wesson');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'success',
      data: expect.any(Array),
      count: expect.any(Number),
    });
  });

  it('returns first product with correct upc and description', async () => {
    mockProductSvc.search.mockReturnValueOnce([mockProduct]);
    const app = createApp();
    const res = await request(app).get('/api/products/search?q=WESSON');
    expect(res.body.data[0]).toMatchObject({
      upc: '00027000612323',
      description: 'WESSON VEGETABLE OIL',
    });
  });

  it('count field equals array length', async () => {
    mockProductSvc.search.mockReturnValueOnce([mockProduct, { ...mockProduct, upc: '00027000612324' }]);
    const app = createApp();
    const res = await request(app).get('/api/products/search?q=oil');
    expect(res.body.count).toBe(res.body.data.length);
  });

  it('returns 400 when q parameter is missing', async () => {
    const app = createApp();
    const res = await request(app).get('/api/products/search');
    expect(res.status).toBe(400);
  });

  it('returns 400 when q parameter is blank', async () => {
    const app = createApp();
    const res = await request(app).get('/api/products/search?q=   ');
    expect(res.status).toBe(400);
  });

  it('passes limit parameter to search service', async () => {
    mockProductSvc.search.mockReturnValueOnce([]);
    const app = createApp();
    await request(app).get('/api/products/search?q=oil&limit=5');
    expect(mockProductSvc.search).toHaveBeenCalledWith('oil', 5);
  });

  it('caps limit at 100', async () => {
    mockProductSvc.search.mockReturnValueOnce([]);
    const app = createApp();
    await request(app).get('/api/products/search?q=oil&limit=999');
    expect(mockProductSvc.search).toHaveBeenCalledWith('oil', 100);
  });

  it('uses default limit of 20', async () => {
    mockProductSvc.search.mockReturnValueOnce([]);
    const app = createApp();
    await request(app).get('/api/products/search?q=oil');
    expect(mockProductSvc.search).toHaveBeenCalledWith('oil', 20);
  });
});

// ── Error handling ─────────────────────────────────────────────────────────

describe('Error handling', () => {
  it('returns 404 for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/api/nonexistent');
    expect(res.status).toBe(404);
  });

  it('returns 404 for POST to GET-only route', async () => {
    const app = createApp();
    const res = await request(app).post('/api/products/search').send({});
    expect(res.status).toBe(404);
  });

  it('returns 500 with status error on unexpected service exceptions', async () => {
    mockProductSvc.search.mockImplementation(() => { throw new Error('Unexpected'); });
    const app = createApp();
    const res = await request(app).get('/api/products/search?q=test');
    expect(res.status).toBe(500);
    expect(res.body.status).toBe('error');
  });
});