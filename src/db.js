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

/*
 * Read only by the reindex job. MySQL stays the source of truth; the search
 * path never queries it and serves what the index holds.
 */
async function allProducts() {
  const [rows] = await getPool().query(
    `SELECT id, title, description, category, brand, price, in_stock, popularity
       FROM products`
  );
  return rows;
}

module.exports = { getPool, legacySearch, allProducts };
