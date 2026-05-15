import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';

import { config } from './config/index.js';
import { logger } from './config/logger.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';

import productRoutes from './routes/product.routes.js';
import healthRoutes from './routes/health.routes.js';

const app = express();

// ── Middleware ────────────────────────────────────────────────────────────────

app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(requestLogger);

// ── Routes ───────────────────────────────────────────────────────────────────

app.use('/api/health', healthRoutes);
app.use('/api/products', productRoutes);

// ── Error handler ────────────────────────────────────────────────────────────

app.use(errorHandler);

// ── Start ────────────────────────────────────────────────────────────────────

app.listen(config.port, '0.0.0.0', () => {
  logger.info({ msg: `Server ready on :${config.port}`, env: config.nodeEnv });
});

export default app;