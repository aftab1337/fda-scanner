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

-- FTS5 virtual table for fast full-text search on description and brand_name
CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
  description,
  brand_name,
  content='products',
  content_rowid='id'
);
`;

// Sync FTS table after every insert/update/delete on products
const FTS_TRIGGERS = `
CREATE TRIGGER IF NOT EXISTS products_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_fts(rowid, description, brand_name)
  VALUES (new.id, new.description, new.brand_name);
END;

CREATE TRIGGER IF NOT EXISTS products_ad AFTER DELETE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, description, brand_name)
  VALUES ('delete', old.id, old.description, old.brand_name);
END;

CREATE TRIGGER IF NOT EXISTS products_au AFTER UPDATE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, description, brand_name)
  VALUES ('delete', old.id, old.description, old.brand_name);
  INSERT INTO products_fts(rowid, description, brand_name)
  VALUES (new.id, new.description, new.brand_name);
END;
`;

function runMigrations() {
  db.exec(SCHEMA);
  db.exec(FTS_TRIGGERS);
  logger.info({ msg: 'Migrations complete', path: DB_PATH });
}

runMigrations();

export { runMigrations };