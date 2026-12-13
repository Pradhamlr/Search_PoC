# Search PoC — fixing zero results without touching the data

MySQL holds the catalogue and is never modified. Elasticsearch holds a derived
index built from it. Search runs as a cascade: each stage loosens the match a
little further, and a query only falls through when the stage above returned
nothing.

The UI shows the current behaviour (`SELECT ... LIKE '%q%'`) and the cascade
side by side, with a trace of which stages fired.

---

## 1. Elasticsearch

No admin rights needed — the archive ships with its own JDK.

1. Download the Elasticsearch 8.x archive for your OS from elastic.co.
2. Extract it anywhere you can write to.
3. Open `config/elasticsearch.yml` and add:

   ```yaml
   discovery.type: single-node
   xpack.security.enabled: false
   ```

   Security off means plain HTTP on `localhost:9200`. Correct for a local
   demo, wrong for anything else.

4. If RAM is tight, set a modest heap in `config/jvm.options`:

   ```
   -Xms1g
   -Xmx1g
   ```

5. Start it:

   ```
   bin/elasticsearch          # macOS / Linux
   bin\elasticsearch.bat      # Windows
   ```

6. Check it: open `http://localhost:9200` — you should get a JSON banner.

## 2. The app

```bash
npm install
cp .env.example .env        # copy .env.example to .env on Windows
# edit .env with your MySQL password
npm run setup               # seeds MySQL, then builds the index
npm start
```

Open `http://localhost:3000`.

---

## What each piece does

| File | Role |
| --- | --- |
| `scripts/seed.js` | Fills MySQL with ~265 dummy products. Deliberately worded so the vocabulary gap is visible. |
| `scripts/reindex.js` | Reads MySQL, builds the Elasticsearch index. Read-only on the source. In production this is a nightly cron. |
| `src/es.js` | Index mapping, analysers and the synonym set. |
| `src/cascade.js` | The five stages plus the fallback. |
| `src/db.js` | MySQL access, including the legacy `LIKE` query for comparison. |
| `src/server.js` | Two endpoints: `/api/legacy` and `/api/search`. |
| `public/index.html` | Single-page UI, no build step. |

## The cascade

| Stage | What it does | Elasticsearch |
| --- | --- | --- |
| Exact | every word, as typed | `match` on `search_text.exact`, `operator: and` |
| Stemmed | organize / organizing / organization collapse | `match` on `search_text`, `operator: and` |
| Partial | stop requiring every word | `minimum_should_match: 70%` |
| Synonyms | home finds house, sofa finds couch | `synonym_graph` in the search analyser |
| Spelling | typo tolerance against the catalogue vocabulary | `fuzziness: AUTO` |
| Fallback | never a blank page | popular items by `popularity` |

Stop condition is `MIN_RESULTS` in `.env`. Set it to 3 or 5 to watch more
stages fire.

## Things to try

| Query | Resolves at | Why |
| --- | --- | --- |
| `home organization` | Synonyms | products say "household" and "house" |
| `how to do house organization` | Partial | "how", "to", "do" match nothing and get outvoted |
| `bookshelf` | Synonyms | finds both "bookshelf" and "book shelf" |
| `matress protecter` | Spelling | two typos |
| `mixie` | Synonyms | one-way mapping to "mixer grinder" |
| `xylophone` | Fallback | genuinely not stocked |

## Notes

- Nothing writes to the `products` table after seeding. The index is a pure
  function of the database — delete it, re-run `npm run reindex`, and you are
  back where you started.
- There is no index on `title` or `description` in MySQL. A B-tree index
  could not serve `LIKE '%q%'` anyway, which is part of the point.
- Synonyms are applied at query time, so the list can change without a
  reindex. Edit `SYNONYMS` in `src/es.js` and restart.
- Elasticsearch returns IDs and scores. The product rows shown in the UI are
  fetched from MySQL by ID, so there is one source of truth for what is
  displayed.
