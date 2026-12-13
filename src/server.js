const path = require('path');
const express = require('express');
const config = require('./config');
const { search } = require('./cascade');
const { fetchByIds, legacySearch } = require('./db');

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
    const out = await search(q);
    // Elasticsearch picked the rows; MySQL supplies what is displayed.
    const results = await fetchByIds(out.ids);
    res.json({
      query: q,
      stage: out.stage,
      stageLabel: out.stageLabel,
      didYouMean: out.didYouMean,
      trace: out.trace,
      took: Date.now() - started,
      results: results.map((r) => ({ ...r, score: out.scores[r.id] })),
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
