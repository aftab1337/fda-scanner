import BetterSqlite3, { Database } from 'better-sqlite3';
import { config } from './index.js';
import { logger } from './logger.js';

config.db.init();

const db: Database = new BetterSqlite3(config.db.path);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

logger.info({ msg: 'Database connected', path: config.db.path });

export default db;