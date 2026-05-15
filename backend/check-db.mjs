import Database from 'better-sqlite3';

const db = new Database('./data/fda.db');

const sample = db.prepare("SELECT upc, description, brand_name, ingredients, calories FROM products WHERE description IS NOT NULL AND description != '' LIMIT 5").all();
console.log('Sample products with description:');
console.log(JSON.stringify(sample, null, 2));

const total = db.prepare('SELECT COUNT(*) as cnt FROM products').get();
const withDesc = db.prepare("SELECT COUNT(*) as cnt FROM products WHERE description IS NOT NULL AND description != ''").get();
console.log(`Total: ${total.cnt}, With description: ${withDesc.cnt}`);

db.close();