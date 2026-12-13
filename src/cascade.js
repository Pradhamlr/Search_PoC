const { client } = require('./es');
const config = require('./config');

const SIZE = 12;

// What a result needs to be displayed. search_text stays in the index.
const DISPLAY_FIELDS = [
  'product_id', 'title', 'description', 'category', 'brand', 'price', 'in_stock', 'popularity',
];

/*
 * The cascade. Each stage loosens the match a little further. A query only
 * falls to the next stage when the one above it returned fewer than
 * MIN_RESULTS hits.
 *
 * Precision drops as you go down. That is deliberate: at the bottom the
 * alternative is not a better result, it is no result.
 *
 * minimum_should_match '2<70%' reads: with 2 words or fewer, require all of
 * them; with more, require 70%. A plain '70%' of 2 words rounds down to 1,
 * which turns a two-word query into "either word" — "matress protecter"
 * then matched mixer grinders on "Overload protection".
 */
const STAGES = [
  {
    name: 'exact',
    label: 'Exact match',
    note: 'every word, as typed',
    query: (q) => ({
      match: { 'search_text.exact': { query: q, operator: 'and' } },
    }),
  },
  {
    name: 'analysed',
    label: 'Stemmed',
    note: 'organize / organizing / organization become one word',
    query: (q) => ({
      match: { search_text: { query: q, operator: 'and' } },
    }),
  },
  {
    name: 'partial',
    label: 'Drop low-value terms',
    note: 'stop requiring every word; 70% is enough (1-2 word queries still need all)',
    query: (q) => ({
      match: { search_text: { query: q, minimum_should_match: '2<70%' } },
    }),
  },
  {
    name: 'synonyms',
    label: 'Expand synonyms',
    note: 'home finds house, sofa finds couch',
    query: (q) => ({
      match: { 'search_text.syn': { query: q, minimum_should_match: '2<60%' } },
    }),
  },
  {
    name: 'fuzzy',
    label: 'Correct spelling',
    note: 'edit distance against the catalogue vocabulary, not a dictionary',
    query: (q) => ({
      match: {
        'search_text.syn': {
          query: q,
          minimum_should_match: '2<60%',
          fuzziness: 'AUTO',
          prefix_length: 1,
          max_expansions: 50,
        },
      },
    }),
  },
];

const FALLBACK = {
  name: 'fallback',
  label: 'Popular items',
  note: 'nothing matched; never show a blank page',
};

async function runStage(stage, q) {
  const started = Date.now();
  const res = await client.search({
    index: config.es.index,
    size: SIZE,
    _source: DISPLAY_FIELDS,
    query: stage.query(q),
  });
  return {
    hits: res.hits.hits,
    total: res.hits.total.value,
    took: Date.now() - started,
  };
}

async function runFallback() {
  const started = Date.now();
  const res = await client.search({
    index: config.es.index,
    size: 8,
    _source: DISPLAY_FIELDS,
    query: { match_all: {} },
    sort: [{ popularity: 'desc' }],
  });
  return {
    hits: res.hits.hits,
    total: res.hits.total.value,
    took: Date.now() - started,
  };
}

/* "Did you mean" — only consulted once the cheap stages have failed. */
async function suggest(q) {
  try {
    const res = await client.search({
      index: config.es.index,
      size: 0,
      suggest: {
        did_you_mean: {
          text: q,
          term: { field: 'search_text', suggest_mode: 'popular', min_word_length: 4 },
        },
      },
    });
    const parts = res.suggest?.did_you_mean || [];
    let changed = false;
    const rebuilt = parts
      .map((p) => {
        if (p.options && p.options.length) {
          changed = true;
          return p.options[0].text;
        }
        return p.text;
      })
      .join(' ');
    return changed && rebuilt.toLowerCase() !== q.toLowerCase() ? rebuilt : null;
  } catch (e) {
    return null;
  }
}

async function search(q) {
  const trace = [];
  let resolved = null;

  for (const stage of STAGES) {
    const r = await runStage(stage, q);
    const ok = r.hits.length >= config.minResults;
    trace.push({
      stage: stage.name,
      label: stage.label,
      note: stage.note,
      hits: r.total,
      took: r.took,
      used: ok,
    });
    if (ok) {
      resolved = { stage, ...r };
      break;
    }
  }

  if (!resolved) {
    const r = await runFallback();
    trace.push({
      stage: FALLBACK.name,
      label: FALLBACK.label,
      note: FALLBACK.note,
      hits: r.total,
      took: r.took,
      used: true,
    });
    resolved = { stage: FALLBACK, ...r };
  }

  // "Did you mean" is worth showing whenever exact and analysed both missed.
  const cheapStagesMissed = trace.length > 2;
  const didYouMean = cheapStagesMissed ? await suggest(q) : null;

  return {
    query: q,
    stage: resolved.stage.name,
    stageLabel: resolved.stage.label,
    didYouMean,
    trace,
    results: resolved.hits.map((h) => ({ ...h._source, score: h._score })),
  };
}

module.exports = { search, STAGES, FALLBACK };
