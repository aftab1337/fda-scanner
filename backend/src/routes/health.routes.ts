import { Router, Request, Response } from 'express';
import db from '../config/database.js';
import { logger } from '../config/logger.js';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  const dbSize = (() => {
    try {
      const { cnt } = db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number };
      return cnt;
    } catch {
      return 0;
    }
  })();

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: { products: dbSize },
  });
});

export default router;