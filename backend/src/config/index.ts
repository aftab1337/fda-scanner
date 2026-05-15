import { existsSync } from 'fs';
import { resolve } from 'path';
import dotenv from 'dotenv';

dotenv.config();

function required(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing required env var: ${key}`);
  return val;
}

const dbPath = process.env.DB_PATH ?? './data/fda.db';

export const config = {
  port: parseInt(process.env.PORT ?? '3001', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map(s => s.trim()),
  db: {
    path: resolve(process.cwd(), dbPath),
    // Ensure the directory exists
    init: () => {
      const dir = resolve(process.cwd(), dbPath.replace(/[/\\][^/\\]+$/, ''));
      if (!existsSync(dir)) {
        const { mkdirSync } = require('fs');
        mkdirSync(dir, { recursive: true });
      }
    },
  },
  fdc: {
    apiKey: process.env.FDC_API_KEY ?? '',
    csvPath: process.env.FDC_CSV_PATH ?? './data/branded_food.csv',
  },
  logLevel: process.env.LOG_LEVEL ?? 'info',
};