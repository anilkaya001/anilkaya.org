# anilkaya.org

Personal site of **Anıl Kaya** — *In Econometrics We Trust* — plus the
**Econometrics Lab**, a staged course platform that runs genuine Python,
statsmodels, NumPy, SciPy, pandas, and matplotlib in the browser through
Pyodide/WebAssembly.

The browser frontend is hand-written semantic HTML, CSS, and vanilla JavaScript.
There is no frontend framework, runtime bundler, or runtime npm dependency;
Wrangler bundles the Worker modules when deploying. An authoring script writes
committed per-course JSON, so production needs no content build step. Pyodide
and its scientific packages load from pinned jsDelivr paths only when a learner
runs Python. The pinned npm dependencies under `tests/` are verification tools,
not application dependencies.

## Runtime

`worker.js` is a Cloudflare Worker with Static Assets. It runs before asset
delivery and provides:

- static HTML/CSS/JS/font/image delivery through the `ASSETS` binding;
- consistent security and caching headers;
- canonical `/lab/<course-slug>/` metadata, crawlable outlines, and structured-data rewriting;
- Google OAuth and signed session cookies under `/auth/*`;
- JSON progress/streak APIs under `/api/*` backed by D1 database `iewt`;
- atomic cross-device progress unions and exact progress-derived points;
- owner-bound, same-origin mutations plus a generation-fenced transactional reset.

Cloudflare serves the apex and redirects `www.anilkaya.org` to it while preserving the path and query. A private Cloudflare Artifacts repository holds the source and Git history. The production Workers Builds integration and remaining GitHub Actions workloads are tracked in the [migration audit](docs/flows-2-transition-audit.md).

## Repository map

```text
index.html                      landing page
articles/                       articles index and reusable template
lab/index.html                  academy dashboard, paths, search, and catalogue
lab/course.html                 backing template for clean course-slug pages
assets/css/                     design system and section styles
assets/js/course-catalog.js     lightweight catalogue and learning paths
assets/js/stage-catalog.js      generated browser scoring manifest
courses/<course>/                the source of every lesson: text, one file a module
assets/data/courses/            generated, committed per-course manifests and module JSON
scripts/lab/check.mjs           the author's check: grammar, formulas, words, Python
scripts/generate-course-payloads.mjs  deterministic payload generator
assets/js/lab-core.js           Pyodide runtime and Python editor
assets/js/lab-course.js         course player, grading, progress, splitter
assets/js/storage.js            owner-scoped v2 persistence, migration, and sync generation
assets/js/auth.js               generation-fenced sync, reset, and POST sign-out coordination
shared/session.js               signed-session helpers
shared/course-points.js         generated server scoring manifest (edit the generator)
shared/course-seo.js            canonical slugs and crawlable course metadata
worker.js · wrangler.toml       Worker implementation and configuration
schema.sql                      D1 schema
tests/                          contract, Worker-runtime, and browser suites
AGENTS.md                       where the project stands, the rules, how a change ships (short)
CLAUDE.md                       the same for Claude sessions, with their own few lines
docs/handbook.md                how each part works (long)
DEPLOY.md                       deployment and rollback runbook
```

## Flows

`/flows/` is the members' market-data section: boards, tickers, events, an
options strategy desk and a real-time rail, backed by a nightly pipeline
(`scripts/flows-pipeline.mjs`, run by GitHub Actions) and a live layer. It reads
the feed through `UW_API_KEY`, a Worker secret. The Flows tables are
in `schema.sql`, the vendor base is allow-listed in `shared/flows-vendor-core.js`,
and `docs/handbook.md` ("Architecture", the file map and the Flows sections) and
DEPLOY.md section 10 hold the contracts and the runbook.

`.mcp.json` registers the vendor's hosted MCP server and sends
`Authorization: Bearer ${UW_API_KEY}` from the agent's environment. Calls made
through it spend the same vendor quota as the Worker and the pipeline but are
invisible to the Worker's limiter and to the `x-uw-*` accounting; do not set
`UW_API_KEY` in an agent session that has no need to call the vendor.

## Econometrics Lab data model

The courses span
statistical foundations, regression, maximum likelihood, causal methods,
panels, time series, cointegration, limited outcomes, GMM, and financial
econometrics; every total on a page is counted from them. The catalogue and
payload contracts are
designed for further method families without making unshipped-course claims.

Each course is a folder of text, `courses/<course>/`: `course.md` (address, title,
outcomes), `skills.md` (every skill and its questions), `refs.md` (every work
cited) and one file a module, made from `read`, `code`, `interactive`, challenge
and question stages. `docs/lab-press.md` describes the format. The generator
writes everything a page loads from it, `assets/js/course-catalog.js` (the small
runtime catalogue: course metadata, prerequisites, outcomes and the guided
learning paths of `scripts/lab/paths.json`) and the browser scoring manifest
`assets/js/stage-catalog.js` included.

The course shell fetches the selected course's
`assets/data/courses/<topic>/manifest.json` and then one module file at a time;
the whole-course `<topic>.json` is only its fallback. It does not download any
other course. Generated payloads are committed, carry
`schemaVersion: 2` and stable stage IDs, and have a cap in bytes gzip per module
file (`MODULE_CAP` in `scripts/lab/build.mjs`).

To change or add course content:

1. edit the text under `courses/<course>/` and run
   `node scripts/lab/check.mjs <course>` until it is silent, with `--run` (and
   `LAB_PYTHON`) for lessons whose Python changed;
2. add stages in a new module at the end of the course: a learner's progress is
   kept by place, so no stage moves and none is taken away;
3. do not edit the scoring manifests (`assets/js/stage-catalog.js`,
   `shared/course-points.js`) by hand: they are generated, so a change to stage
   rewards or order reaches them through the generator;
4. run `node scripts/generate-course-payloads.mjs` and `node scripts/gen-docs.mjs`
   and commit every file they change (payloads, the question banks, the
   catalogues, the Worker manifests, the sitemap and the pages that list the
   courses);
5. increment the integer in `assets/version.txt` and update every local CSS
   and JavaScript `?v=` reference for browser-asset changes (a font change
   moves `assets/fonts-version.txt` and the woff2 `?v=` references instead,
   as "Asset versioning" in `docs/handbook.md` describes);
6. run the full test suite.

The contract test verifies topic IDs, module/stage counts, every stage schema,
payload equality/IDs/size, both scoring manifests, local asset existence, and
cache-version consistency. Always read the asset version from
`assets/version.txt` and the fonts version from `assets/fonts-version.txt`;
do not maintain a second hardcoded version in scripts or documentation.

## Academy experience and learning state

The Lab home provides a learner dashboard, resume target, curriculum-wide
metrics, five ordered learning paths, and course discovery by free-text search,
level, and completion status. Initial HTML still contains the real course
links and summaries, so the catalogue remains useful and crawlable without
JavaScript.

`IEWTStorage` stores learning data in validated v2 envelopes scoped to either
the anonymous learner or the exact verified account. Legacy `iewt:progress` and
`iewt:gamify` values migrate only through the anonymous scope; account scopes
stay separate on shared browsers. Guide width is device-wide and intentionally
survives a learning reset.

Anonymous reset clears only the active local learning scope. Signed-in reset is
server-first: `DELETE /api/progress` runs prepared D1 statements in one
`DB.batch()` transaction to increment that user's synchronization generation,
delete progress, and zero points, streak, and last activity. Local data is
cleared only after server success, and the exact owner captured when reset began
is cleared even if another tab changes the active account while the request is
pending. A serialized mutation lane and epoch order and invalidate the active
page's writes around the reset.

Authenticated progress/stats requests carry `X-IEWT-Owner`. Progress and stats
PUTs also carry the owner-scoped `X-IEWT-Generation` returned by the latest GET
or reset. D1 accepts a write only when that value still matches, so a delayed
pre-reset request cannot recreate cleared learning data. Mutations require an
exact owner match to the verified session user; conflicting `Origin` or
`Sec-Fetch-Site` metadata is rejected, while the custom header and lack of CORS
permission block browser cross-origin calls. Present-but-mismatched owner
headers on reads are also rejected. Sign-out is an owner-bound same-origin
`POST /auth/logout`, never a GET, to prevent forced-logout CSRF.

## Local development

Production-equivalent development requires Node.js 22.13 or newer and uses the
pinned Wrangler version:

```bash
cd tests
npm ci
npx playwright install chromium
cd ..

./tests/node_modules/.bin/wrangler d1 execute iewt --local --file schema.sql
./tests/node_modules/.bin/wrangler dev --local
```

For local Google OAuth, add git-ignored `.dev.vars`:

```dotenv
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
SESSION_SECRET=use-a-long-random-local-value
```

`python3 -m http.server` is only a limited static-file preview. It does not
reproduce extensionless routing, Worker response policy, HTML rewriting,
OAuth, APIs, or D1.

## Verification

```bash
cd tests
npm ci
npx playwright install chromium
npm test

cd ..
./tests/node_modules/.bin/wrangler deploy --dry-run --outdir /tmp/anilkaya-worker-dry-run
```

The suite executes curriculum/payload/storage/session contracts, a real local
Wrangler Worker with D1 and static assets, and Playwright across every course
stage. It covers the academy dashboard and filters, one-course payload loading,
owner isolation, reset success/failure and stale-write rejection, same-origin
enforcement, POST-only logout, and responsive/accessibility regressions. GitHub Actions runs it on
pushes to `main`, pull requests, manual dispatch, and a weekly schedule.

## Deployment

See [`DEPLOY.md`](./DEPLOY.md). The short version is:

1. pass `npm test` and the Wrangler dry-run;
2. confirm D1 schema and secrets in the target Cloudflare account;
3. deploy the exact tested commit with pinned Wrangler;
4. run the documented production smoke tests;
5. verify dashboard header rules and both apex/`www` routing;
6. roll back immediately if response encoding, auth, or persistence differs.

Do not assume that a push deploys, that staging exists, or that CI gates an
external Workers Build merely because repository tests are green. Those are
dashboard settings and must be verified independently.
