import db from '../config/database.js';
import { logger } from '../config/logger.js';
import { resolve } from 'path';

const DB_PATH = resolve(process.cwd(), 'data', 'fda.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  fdc_id           INTEGER NOT NULL,
  description      TEXT    NOT NULL,
  brand_owner      TEXT,
  brand_name       TEXT,
  subbrand_name    TEXT,
  upc              TEXT    UNIQUE NOT NULL,
  ingredients      TEXT,
  serving_size     REAL,
  serving_size_unit TEXT,
  calories         REAL,
  total_fat        REAL,
  saturated_fat    REAL,
  trans_fat        REAL,
  cholesterol      REAL,
  sodium           REAL,
  total_carbs      REAL,
  dietary_fiber    REAL,
  total_sugars     REAL,
  added_sugars     REAL,
  protein          REAL,
  vitamin_d        REAL,
  calcium          REAL,
  iron             REAL,
  potassium        REAL,
  marketplace      TEXT,
  data_type        TEXT,
  publication_date TEXT,
  updated_at       TEXT    DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_upc       ON products(upc);
CREATE INDEX IF NOT EXISTS idx_products_brand     ON products(brand_name);
CREATE INDEX IF NOT EXISTS idx_products_data_type ON products(data_type);
`;

db.exec(SCHEMA);
logger.info({ msg: 'Migrations complete', path: DB_PATH });