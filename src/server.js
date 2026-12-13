const path = require('path');
const express = require('express');
const config = require('./config');
const { search } = require('./cascade');
const { legacySearch } = require('./db');

const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));

/* The current behaviour: SELECT ... LIKE '%q%' over every row. */
app.get('/api/legacy', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ query: q, took: 0, results: [] });
  try {
    const { rows, took } = await legacySearch(q);
    res.json({ query: q, took, results: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* The cascade. Returns the full trace so the UI can show what fired. */
app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ query: q, trace: [], results: [] });
  try {
    const started = Date.now();
    // Served entirely from Elasticsearch. MySQL is not queried here.
    const out = await search(q);
    res.json({
      query: q,
      stage: out.stage,
      stageLabel: out.stageLabel,
      didYouMean: out.didYouMean,
      trace: out.trace,
      took: Date.now() - started,
      results: out.results,
    });
  } catch (e) {
    const hint = String(e.message).includes('ECONNREFUSED')
      ? 'Elasticsearch is not running.'
      : null;
    res.status(500).json({ error: e.message, hint });
  }
});

app.listen(config.port, () => {
  console.log(`\n  Search PoC running at http://localhost:${config.port}`);
  console.log(`  MySQL   ${config.mysql.host}:${config.mysql.port}/${config.mysql.database}`);
  console.log(`  Elastic ${config.es.node} (index: ${config.es.index})\n`);
});
