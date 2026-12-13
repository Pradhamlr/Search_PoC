const mysql = require('mysql2/promise');
const config = require('./config');

let pool;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...config.mysql,
      waitForConnections: true,
      connectionLimit: 5,
    });
  }
  return pool;
}

/*
 * Elasticsearch decides WHICH rows and in what order. MySQL supplies what is
 * actually shown. One source of truth for the data, one derived structure
 * for finding it.
 */
async function fetchByIds(ids) {
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await getPool().query(
    `SELECT id, title, description, category, brand, price, in_stock, popularity
       FROM products
      WHERE id IN (${placeholders})`,
    ids
  );
  // Restore the order Elasticsearch ranked them in.
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

/* The way the app searches today: a full table scan on every keystroke. */
async function legacySearch(q) {
  const started = Date.now();
  const like = `%${q}%`;
  const [rows] = await getPool().query(
    `SELECT id, title, description, category, brand, price, in_stock, popularity
       FROM products
      WHERE title LIKE ? OR description LIKE ?
      LIMIT 12`,
    [like, like]
  );
  return { rows, took: Date.now() - started };
}

async function allProducts() {
  const [rows] = await getPool().query(
    `SELECT id, title, description, category, brand, popularity FROM products`
  );
  return rows;
}

module.exports = { getPool, fetchByIds, legacySearch, allProducts };
