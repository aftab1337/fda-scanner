import type { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger.js';

export const requestLogger = (req: Request, _res: Response, next: NextFunction) => {
  const start = Date.now();
  logger.info({ msg: '→', method: req.method, path: req.path });
  _res.on('finish', () => {
    const ms = Date.now() - start;
    logger.info({ msg: '←', method: req.method, path: req.path, status: _res.statusCode, ms });
  });
  next();
};