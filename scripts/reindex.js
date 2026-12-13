/*
 * Builds the derived index from MySQL.
 *
 * Reads only. Writes nothing back. The index is a pure function of the
 * database: delete it, run this again, and you are where you started.
 * In production this would be a nightly cron.
 */

const { client, recreateIndex } = require('../src/es');
const { allProducts, getPool } = require('../src/db');
const config = require('../src/config');

/*
 * Everything searchable, concatenated into one field. This is the only
 * transformation applied to the source data, and it happens on the way out.
 */
function searchText(p) {
  return [p.title, p.description, p.category, p.brand].filter(Boolean).join(' ');
}

async function main() {
  const started = Date.now();

  await client.ping();
  console.log(`Elasticsearch reachable at ${config.es.node}`);

  const index = await recreateIndex();
  console.log(`Created index "${index}" with analysers and synonym set`);

  const products = await allProducts();
  console.log(`Read ${products.length} rows from MySQL`);

  const operations = [];
  for (const p of products) {
    operations.push({ index: { _index: index, _id: String(p.id) } });
    operations.push({
      product_id: p.id,
      popularity: p.popularity || 0,
      search_text: searchText(p),
      // Display fields. Search serves these straight from the index.
      title: p.title,
      description: p.description,
      brand: p.brand,
      category: p.category,
      // mysql2 returns DECIMAL as a string ("199.00"). Kept as-is so the
      // displayed price matches the legacy panel; the float mapping coerces it.
      price: p.price,
      in_stock: Boolean(p.in_stock),
    });
  }

  const res = await client.bulk({ refresh: true, operations });
  if (res.errors) {
    const firstError = res.items.find((i) => i.index && i.index.error);
    throw new Error(`Bulk index failed: ${JSON.stringify(firstError.index.error)}`);
  }

  const count = await client.count({ index });
  console.log(`Indexed ${count.count} documents in ${Date.now() - started} ms`);

  await getPool().end();
  await client.close();
}

main().catch(async (e) => {
  console.error('\nReindex failed:', e.message);
  if (String(e.message).includes('ECONNREFUSED')) {
    console.error('Elasticsearch is not running. Start it with bin/elasticsearch.');
  }
  process.exit(1);
});
