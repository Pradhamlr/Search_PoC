const { Client } = require('@elastic/elasticsearch');
const config = require('./config');

const client = new Client({ node: config.es.node });

/*
 * Synonyms live here, in the derived layer. Changing this list and
 * reindexing costs nothing and touches no product data.
 *
 * Equivalent form  ->  "a, b, c"      (expands in every direction)
 * One-way form     ->  "a => b"       (a finds b, b does not find a)
 */
const SYNONYMS = [
  'home, house, household',
  'sofa, couch, settee',
  'cupboard, wardrobe, almirah',
  'dustbin, dust bin, trash can, garbage bin',
  'bookshelf, book shelf, book rack',
  'bedsheet, bed sheet, bed cover',
  'mat, rug, carpet',
  'jar, canister, container',
  'pan, skillet',
  // British and American spellings of the same idea. An English stemmer
  // does not collapse these, so they have to be stated.
  'organiser, organizer, organisation, organization',
  'tiffin, lunch box, lunchbox',
  'mixie => mixer grinder',
  'almyra => almirah',
];

const settings = {
  number_of_shards: 1,
  number_of_replicas: 0,
  analysis: {
    filter: {
      en_stem: { type: 'stemmer', language: 'english' },
      // "how to do house organization" -> [house, organization].
      // Words that appear in everything carry no information, so dropping
      // them is what lets a natural-language query match at all.
      en_stop: { type: 'stop', stopwords: '_english_' },
      split_words: {
        type: 'word_delimiter_graph',
        catenate_words: true,
        preserve_original: true,
        generate_word_parts: true,
        generate_number_parts: true,
      },
      product_synonyms: {
        type: 'synonym_graph',
        synonyms: SYNONYMS,
      },
    },
    analyzer: {
      // Stage 1: no stemming, no expansion. Just case folding.
      exact_an: {
        tokenizer: 'standard',
        filter: ['lowercase'],
      },
      // Stages 2-3 and all index-time analysis.
      idx_an: {
        tokenizer: 'standard',
        filter: ['lowercase', 'split_words', 'en_stop', 'en_stem'],
      },
      // Stages 4-5. Query-time only, so the list can change without a reindex.
      syn_an: {
        tokenizer: 'standard',
        filter: ['lowercase', 'product_synonyms', 'en_stop', 'en_stem'],
      },
    },
  },
};

/*
 * Matching happens on search_text alone. The display fields ride along in
 * _source so a search is answered by Elasticsearch without a MySQL round
 * trip. They are not indexed: they exist to be shown, not searched.
 */
const mappings = {
  properties: {
    product_id: { type: 'integer' },
    popularity: { type: 'integer' },
    category: { type: 'keyword' },
    title: { type: 'text', index: false },
    description: { type: 'text', index: false },
    brand: { type: 'keyword', index: false },
    price: { type: 'scaled_float', scaling_factor: 100 },
    in_stock: { type: 'boolean' },
    search_text: {
      type: 'text',
      analyzer: 'idx_an',
      fields: {
        exact: { type: 'text', analyzer: 'exact_an' },
        syn: { type: 'text', analyzer: 'idx_an', search_analyzer: 'syn_an' },
      },
    },
  },
};

async function recreateIndex() {
  const index = config.es.index;
  const exists = await client.indices.exists({ index });
  if (exists) await client.indices.delete({ index });
  await client.indices.create({ index, settings, mappings });
  return index;
}

module.exports = { client, recreateIndex, settings, mappings, SYNONYMS };
