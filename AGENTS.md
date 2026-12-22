# anilkaya.org — project handbook for coding agents

Personal site of Anıl Kaya: a landing page, an Articles section, and the
**Econometrics Lab** — an interactive course platform that runs real Python
(statsmodels) in the browser via Pyodide/WebAssembly.

The browser frontend has no framework, frontend bundler, or runtime npm
dependency. It is plain HTML, CSS, and vanilla JavaScript. Wrangler bundles the
Worker modules during deployment. Course authoring has one explicit generation
step that writes committed JSON payloads; production does not generate or
compile them. The committed npm dependencies under `tests/` are development-only
and power verification.

## Standing rules from the owner

The owner gave these across working sessions and they hold until the owner
changes them. They are written here so that no session has to be told twice.
Read `docs/handoff.md` before anything else: it says what is live, what is in
flight, where unfinished work is kept and what to do next. Update both files
in the same pull request as the work they describe.

- **Shipping.** A change goes out as a draft pull request, and when CI is green
  it is marked ready, squash-merged, deployed and checked on the live site;
  then the owner is told in one line what is live. A merge is its own command.
  Releases are cut with `node scripts/release.mjs feature|performance "<title>"`:
  a feature or interface change raises the minor number and resets the patch,
  a performance, latency or data-correctness change raises the patch.
- **Words.** The data provider and its brand are never named in shipped or
  committed text, a pull request or a document: it is "the feed". The word
  "tape" is never used in text a reader sees. Times are in TRT.
- **Honest data.** A value that is absent is an em dash with its reason, never
  a zero and never a guess. Nothing is called built, tested or passing unless
  it was run and seen in that session.
- **Conventions.** Every convention is explicit, named and tested. Source
  carries no comments (see "Commentary").
- **Cost and time.** The site runs inside five dollars a month, on Cloudflare
  wherever Cloudflare can do the job. No job runs longer than ten hours.
- **Code shape.** Work is modular and vectorised: small single-purpose
  modules with pure leaves, and data handled as columns and batches (typed
  arrays, one pass over a column, one batch to the store) and not as one
  object and one round trip per item.
- **Design.** All of Flows is one design language, the optical bench of
  `docs/overhaul-2026-12.md`: a dark room with one lamp, panes of clear glass,
  and data as the only thing that gives off light (`FLOWS_DESIGN`). Its parts
  are in `assets/js/flows-lux.js` and `assets/css/flows-lux.css`; a page uses
  them and never draws its own. Every curve is G2 continuous (a superellipse
  corner, or its two-cubic fit where the engine has no `corner-shape`), and
  glass is physically based: refraction from Snell's law through a stated
  thickness and edge profile, Fresnel reflection, dispersion from a catalogue
  glass, on a ground composed in linear light.
- **Agents.** The owner allows workflows and sub-agents where they help
  (2026-12-21, direction 33 of `docs/handoff.md`). Each works in its own
  worktree and branch, none merges, opens a pull request or deploys, and one
  lead looks at every picture and every figure before a release.
- **Nothing is lost.** In-flight work is committed and pushed often. Every
  working branch, uncommitted work included, is kept on the remote as
  `claude/wip/<branch>` after each milestone and before a long wait, and
  `docs/handoff.md` names those branches.
- **The feed and production.** An agent session never calls the feed's API or
  its hosted tool server and never reads its key. Production data is read-only
  to an agent: no hand write to the production database.

## Architecture

```text
Browser ──► Cloudflare edge
              ├─ /assets/*  served asset-first from the static bundle, no Worker
              │             invocation; the root `_headers` file sets its headers
              └─ everything else ──► Cloudflare Worker (worker.js; runs first)
                    ├─ /auth/*  Google OAuth → HMAC-signed session cookie
                    ├─ /api/*   owner-scoped JSON API backed by D1 (SQLite)
                    ├─ /api/rt/* Flows real-time rail → Pulse Durable Object
                    ├─ /lab/<course-slug>/ → crawlable course HTML via HTMLRewriter
                    └─ everything else → ASSETS binding
```

- `wrangler.toml` is the Worker source of truth: name `anilkaya`, entrypoint
  `worker.js`, static directory `.`, binding `ASSETS`, D1 binding `DB` to
  database name `iewt`, and the Durable Object binding `PULSE` to the
  SQLite-backed class `Pulse` (migration `v1`), which `worker.js` exports from
  `shared/flows-rt-hub.js`.
- `assets.run_worker_first = ["/*", "!/assets/*"]`. Every route except
  `/assets/*` invokes `worker.js` first, which keeps response headers, cache
  policy, and course metadata rewriting in the Worker; a plain `true` would
  put the Worker, its finalizer and an `ASSETS` binding fetch in front of every
  stylesheet, script, font and image as well. `/assets/*` is served asset-first
  by the edge, and the root `_headers` file (uploaded with the static bundle,
  never served) carries its policy: the same seven security headers, one-year
  immutable for `/assets/css/*`, `/assets/js/*` and `/assets/fonts/*`, one
  hour for `/assets/img/*`, `/assets/data/*` and the two version tokens
  `assets/version.txt` and `assets/fonts-version.txt`. The
  asset layer matches by path only, so an unversioned `/assets/css/*` request
  gets the immutable policy too, and a missing file under `/assets/` is
  answered by the asset layer's `404.html` with its path's policy and no CSP
  rather than by the Worker. `.gitignore` un-ignores `_headers` (its `_*` rule
  would drop it from the served tree) and `.assetsignore` must not list it.
- `assets.html_handling = "auto-trailing-slash"`. Each course has a descriptive
  canonical path such as `/lab/ordinary-least-squares/`. Legacy
  `/lab/course?m=<id>` and `/lab/lesson?m=<id>` forms receive a 308 redirect;
  missing or invalid IDs redirect to `/lab/` instead of exposing a soft 404.
- `.assetsignore` excludes Worker code, `server/`, `shared/`, `docs/` (the 1 MB
  vendor OpenAPI specification), tests, authoring-only combined
  curriculum scripts, the private article template, `CNAME`, local secrets,
  schema, Markdown, dotfiles, and configuration from the Cloudflare static
  bundle. `tests/contracts.mjs` holds `servedFiles()` equal to a declared list of
  pages and asset directories, so a new top-level file is declared or ignored.
  `CNAME` remains in Git for GitHub Pages.
- Secrets are bindings, never source: `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET`, and `SESSION_SECRET`.
- Invocation observability is enabled in `wrangler.toml`; application code
  emits structured logs only for unexpected failures and OAuth callback errors.
- The account is on Workers Paid (the owner confirmed it on 2026-10-10 from
  the Cloudflare invoice dated 2026-09-30, period to 2026-10-29). Until that
  upgrade D1 on Workers Free had two daily caps, both reset at 00:00 UTC and
  both shared by everything on the account, the audit's own queries included:
  **100,000 rows written and 5,000,000 rows read**. Paid bills D1 rows against
  monthly allowances instead of refusing at a daily cap, so read the current
  figures in the dashboard; the Worker's `503 store_quota` handling and the
  rows-read ceilings stay as the fuse, and every row budget below is still
  written in rows. The write cap is priced
  in DEPLOY.md section 10.4b; the read cap was found exceeded on 2026-09-29
  (an audit `SELECT` at about 21:36 UTC failed with error 7500). Who spent it,
  and whether the Worker's own reads and writes were refused, are unverified
  until `live:alerts.record.reads` continuity across that evening and the D1
  dashboard's rows read by hour are read. The Worker turns that error into
  `503 store_quota` with `Retry-After` to 00:00 UTC, serves the last good
  copy of a nightly Flows key (kept in `caches.default` for 24 hours, stamped
  `X-Fresh-State: stale`, `X-Fresh-Reason: store`) instead of a bare 503, and
  `tests/flows-reads-contract.mjs` holds a rows-read ceiling per read route.
  The copy lives only in a data centre that served the key within 24 hours
  and can be evicted earlier, so it softens a quota day for the colos readers
  use and guarantees nothing; it is proven on local workerd and a Cache API
  fake, not on the production edge. Budget any new query in rows, not only in
  round trips, and never scan a payload table or expand a `json_each` over a
  large array on a polled route.

- Workers AI is billed on the Paid plan beyond the 10,000 free neurons a day,
  and Cloudflare no longer refuses the call that would exceed it, so the Worker
  does: every model call goes through `cappedAi` (`shared/flows-ai.js`), which
  reserves the call's dearest cost before the model runs (one conditional
  insert into `flows_ai_hold` by `server/ai-meter.js`) and refuses at
  `FLOWS_AI_DAILY_CAP_NEURONS` (30,000, about $0.22 a day) or
  `FLOWS_AI_DAILY_CAP_CALLS` (2,500), counting the settled spend, the calls in
  flight and the spend recorded before the meter, or when the reservation
  cannot be written. Calls that start together cannot pass the cap together.
  The refusal is the failure reason `budget`; the deterministic reading stands
  and the reader is told the site's own budget is spent. After the call the
  hold is settled into `flows_ai_meter` at the reply's own `usage.neurons`
  (exact), else its tokens at the model's rates with cached input at the third
  rate of `FLOWS_*_NEURONS`, else an estimate (`estimateUsage`: characters over
  3.7, `maxTokens` for a length stop or a reasoning reply, flagged `estimated`,
  never printed as a reading's reported cost); a model that throws has its hold
  released. A settlement that cannot be written logs `ai spend not recorded`
  once, leaves the hold counted at its bound until it lapses after ten
  minutes, and stops that isolate from asking a model again
  (`AI_SPEND_UNRECORDED`). A
  model with no configured
  rate is priced at the dearest model on the plan. `tests/lib/ai-guard.mjs`
  holds this in two halves. Statically (`checkModelCalls`, run by
  `flows-neuron` and `flows-reading-worker`), it reads `worker.js`'s whole
  import closure plus every file under `shared/` and `server/` and allows
  exactly one read of the `AI` binding into a value, in `shared/flows-ai.js`:
  a property access, a bracketed or destructured read, a destructured
  parameter and any other bare `AI` token elsewhere fail, and only
  `!x.AI` and `Boolean(x && x.AI)` count as truthiness tests. A quoted `"AI"`
  string is not treated as a read (the entity allowlists need it), so computed
  access (`Reflect.get(env, "AI")`, a key held in a constant,
  `String.fromCharCode`) is caught only by the runtime guard, and only on the
  paths the in-process suites drive. `askModels(` appears once outside its own
  module, in `server/ai.js`, handed `deps.ai()`; every other model call is
  `aiCall(env, aiDeps(env), ...)` (the reading's is `deps.call`, bound to
  `aiCall(env, aiDeps(env, deps.ai), ...)`), and `aiDeps` is built once from
  `meteredAi(env)`. Every `cappedAi` that builds `meteredAi` or the reading's
  `deps.ai` must have a second
  argument, the meter, that is not a `null`, `undefined`, `void` or other
  literal; that the meter really reserves against the day's spend is proved by
  `flows-reading-worker`, which drives the summary and Ask routes through
  `worker.js` with the day's spend past the cap and requires that no model
  is reached, and by `flows-ai-meter`, which starts forty reservations at once
  and grants exactly those that fit. At run time (`guardAi`), the in-process suites hand `worker.js`
  a binding whose `run` throws unless it is called from inside `cappedAi`'s
  own lines.

- Every member-facing vendor read passes a per-request `vendorGate(env,
  session)` where a vendor call would follow: the `MEMBER_VENDOR` rate-limit
  binding (60 a minute, keyed by `memberId(session)`, consulted at most once
  per request), then the shared `UW_ONDEMAND` budget. The shared budget is
  charged per vendor call in the chain and strategy builds: `serveCachedVendorRead`
  checks the member once before building and hands the builder `chargedFetch`,
  which takes one `UW_ONDEMAND` token before each `uwFetch` (the chain's
  option-contracts pages, ohlc, stock-state and the info read; the strategy
  context's breakdown, its dated retry, the exposure fallback, ohlc,
  stock-state, info and the SPY index read; an expiry's call and put pages and
  its engine stock-state). A cached info or index copy costs no token. A
  refusal in the middle of a build (`VendorRefused`, which the builders' own
  `.catch` handlers rethrow through `keepRefusal`) stops the remaining calls and
  is answered like a member refusal. The dossier, the stock-state quote and
  the screener classify are charged per call as well. The tape is charged once
  per refresh, and a premium refresh makes two vendor calls for that token. It
  covers
  `/api/flows/chain` (which the desk reads), `/api/flows/strategy`, the
  stock-state quote behind
  `/api/flows/live` and `/api/flows/now?t=`, the tape miss, the screener
  classify behind an unknown name's card, and the dossier fan-out of
  `/api/flows/dossier` and the summary route's reading (one member
  token per assembly; the Ask box takes none, because its dossier is cache-only). A refusal makes no further vendor call. Chain and strategy keep
  their copy six hours (`VENDOR_COPY_KEEP_SECONDS`) and serve it as a hit only
  inside its 120 s TTL; past the TTL a refused member gets the kept copy
  stamped `X-Fresh-State: stale`, `X-Fresh-Reason: throttled` with its true
  `X-Chain-Age`, or, with none kept, JSON `429 rate_limited` with
  `Retry-After: 60`. The quote keeps its `unavailable`/`throttled` body. The
  tape asks the member half of the gate before its `flows_tape` insert and lease
  claim: a refused member's read of a stale row is served `stale-throttled` (or
  `pending`/`throttled` with no usable row) and writes nothing, and an unknown
  name left unclassified by the refused gate is `pending` (`throttled`) before
  any insert. An unknown name's card read by a refused member answers
  `{status: "unavailable", why: "throttled"}` with `X-Fresh-Reason: throttled`
  and `Retry-After`, not a coverage verdict; the ticker page prints its
  `wh-throttled` copy. The dossier's vendor packets go `pending`, and the
  reading built from such a dossier is neither generated nor stored (see "Flows
  reading"). Both bindings are flood brakes and fail open. The Tier 1 and focus
  ticks consult neither; `tests/flows-reads-contract.mjs` and
  `tests/flows-dossier-reads.mjs` hold both sides.

### Vendor key and the project's MCP server

`.mcp.json` registers the vendor's hosted MCP server
(`https://unusualwhales.com/public-api/mcp`) with
`Authorization: Bearer ${UW_API_KEY}` expanded from the environment of an agent
session. Nothing in the site, the tests or the workflows reads the file. A
session with `UW_API_KEY` set can spend the vendor quota through those tools,
outside the Worker's limiter and the `x-uw-*` accounting that the plan budgets
against. Builders and reviewers must not call the vendor's tools or endpoints
unless a row says to, and an agent environment that does not need the vendor
should not carry the key.

### External deployment state

Repository files cannot prove Workers Builds branch mapping, dashboard secrets,
custom domains, staging environments, or deployment gates. Verify those in the
Cloudflare dashboard before changing production assumptions.

As observed on 2026-07-12, the apex used the Worker API while
`www.anilkaya.org` was still served by GitHub Pages and redirected to the apex.
The `CNAME` file therefore supports a live hybrid redirect path; do not remove
it until `www` is attached to the Worker and verified.

As verified on 2026-07-15, the zone-level `Security Headers` response transform
no longer writes a second Content-Security-Policy. The live HTML CSP therefore
comes from `worker.js` and permits the Cloudflare Web Analytics beacon. The
remaining transform rows still overlap several Worker headers, so compare live
header readback with this repository after any dashboard rule change.

## File map

The File map, the course counts, the production globals and the suite lists in
this file sit between `gen:` markers and are written by `node scripts/gen-docs.mjs`
from `docs/modules.json`, `docs/globals.json`, `tests/suites/*.json` and the
catalogue; edit those inputs and regenerate, never the text between markers.
A new tracked file needs a row in `docs/modules.json`. `docs/index.md` is the
full generated index, and `docs/map-2026-10-05.md` is the frozen system map
(a dated snapshot, never edited).

<!-- gen:filemap -->
The file map is `docs/file-map.md` (one line per module) and `docs/index.md` (every tracked file, its exports and the suites that reach it). Both are generated from `docs/modules.json`.
<!-- /gen:filemap -->

## Curriculum and stage contracts

<!-- gen:courses -->
`window.TOPIC_META` in the lightweight `course-catalog.js` holds 12 courses
(365 stages in all, which `tests/contracts.mjs` and `tests/academy-contract.mjs`
pin):

```text
ols 20 · iv2sls 31 · did 29 · var 30 · panel 30 · logit 32 · gmm 33
foundations 32 · mle 32 · forecast 32 · coint 32 · financial 32
```

Courses by module count, each module owning ordered stages: 4 modules: `ols`,
`iv2sls`, `did`, `var`, `panel`, `logit`, `gmm`; 5 modules: `foundations`,
`mle`, `forecast`, `coint`, `financial`.
The generated review bank holds 106 items, the skill graph 84 skills,
the challenge bank 252 variants, and `LEARNING_PATHS` 5 guided paths.
<!-- /gen:courses -->
The canonical authoring inputs remain `curriculum.js`, `curriculum-data.js`, and
`curriculum-questions.js`; neither the catalogue nor the course page downloads
those heavyweight combined sources. Run this after any authored course change:

```bash
node scripts/generate-course-payloads.mjs
```

Commit all changed generated course payloads plus `assets/data/review-bank.json`,
`assets/js/review-catalog.js`, and `shared/review-manifest.js`. The generator
adds `schemaVersion: 2` and stable per-module stage IDs. Review IDs are globally
namespaced as `<course-id>:<stage-id>`. Current course progress is still stored
by flattened stage index, so inserting or reordering stages changes the meaning
of existing progress; append stages or ship an explicit progress migration.

Stage schemas:

- `read`: `{ type, title, html }`
- `code`: `{ type, title, code, note?/html? }`
- `interactive`: `{ type, title, note, params, template }`; template uses
  `{{paramName}}` placeholders.
- `quiz`: `{ type, title, prompt, choices, answer, hint?, explain?, points? }`
- `truefalse`: boolean `answer`
- `multi`: `choices` plus integer-index `answers[]`
- `numeric`: finite `answer`, non-negative `tol` and/or `rtol`, optional `unit`
- `fillblank`: prompt containing exactly one `___`, plus non-empty `accept[]`

Default rewards are read 5, code 10, interactive 10, and quiz 15. Authored
question rewards override defaults: true/false 10, fill-blank 15, numeric 20,
and multi-select 20. `tests/contracts.mjs` proves that authored curricula,
generated payloads, the browser manifest, and `shared/course-points.js` remain
identical. It also requires unique generated stage IDs and caps every module
file at 6,144 bytes gzip.

Both client and server derive points from unique completed stages. This repairs
legacy local under-counts and stale/tampered totals. Client-submitted point
totals are deliberately ignored; D1 recomputes its exact total atomically from
the merged progress rows.

## Client persistence

All browser storage access must go through `window.IEWTStorage`. Learning data
uses owner-scoped v2 envelopes:

- `iewt:progress:v2:<encoded-owner>` → `{ version: 2, owner, value: progress }`
- `iewt:gamify:v2:<encoded-owner>` → `{ version: 2, owner, value: gamify }`
- `iewt:mastery:v2:<encoded-owner>` → `{ version: 2, owner, value: mastery }`
- `iewt:mastery-outbox:v2:<encoded-owner>` → pending idempotent review attempts
- `iewt:placement:v2:<encoded-owner>` → `{ version: 2, owner, value: { band, score, total, completedDay, recommendedTopic } | null }`
- `iewt:sync:v2:<encoded-owner>` → `{ version: 2, owner, generation }`
- `iewt:activeOwner` → the account scope last verified and announced by this browser
- `iewt:guideW` → device-wide guide-column width percentage
- `iewt:splitW` → legacy width key, migrated once to `iewt:guideW`

The old `iewt:progress` and `iewt:gamify` values are anonymous-only migration
inputs and mirrors; authenticated state must never be copied into them. On its
first local binding, an account without an existing local scope may claim work
completed before sign-in. A returning local account scope stays isolated from
another account or anonymous profile on the same browser. Cross-tab owner
changes invalidate stale synchronization state.

`storage.js` validates owners, shapes, bounds, dates, numbers, and non-negative
safe-integer synchronization generations. Every native
`localStorage` operation is inside `try/catch`; an in-memory copy preserves the
current page when storage is unavailable. `resetLearning()` clears progress,
gamification, mastery, its retry outbox, and placement for an explicit or active
owner, records the confirmed reset generation, and deliberately preserves
`iewt:guideW`.

When signed in, the client serializes mutations, binds them to the verified
account and a mutation epoch, unions local and remote progress, uploads only
missing work, then refreshes exact server-derived points and monotonic streak
state. Initial signed-in hydration uses `/api/bootstrap`; granular endpoints
remain the mutation and compatibility surface. Every authenticated progress,
stats, mastery, and placement request carries `X-IEWT-Owner`. Their PUTs and the
standalone placement DELETE also carry the latest owner-scoped
`X-IEWT-Generation`. D1 uses an atomic JSON-union UPSERT guarded by that
generation, so overlapping snapshots cannot delete completed stages and a
delayed pre-reset write cannot recreate cleared data. Mastery attempts use a
stable attempt ID and a local outbox: signed-in retries are idempotent, while
signed-out review remains owner-scoped on the device.

## API contract

Every `/api/*` response, including errors, is JSON and `Cache-Control: no-store`.
Errors use:

```json
{ "error": { "code": "unauthorized", "message": "Authentication required" } }
```

- `GET /api/me` → `200 { user: { id, email, name } | null }`
- `GET /api/bootstrap` → signed-out `200 { user: null }`; signed-in `200 { user, progress, stats, mastery, placement, generation }`
- `GET /api/progress` → `200 { progress, generation }`; signed-out → JSON 401
- `PUT /api/progress` with `X-IEWT-Generation`, body `{ model, done }` → `{ ok: true, done, generation }`
- `DELETE /api/progress` → `{ ok: true, progress: {}, stats: { points: 0, streak: 0, last: null }, mastery: {}, placement: null, generation }`
- `GET /api/stats` → `{ stats: { points, streak, last }, generation }`
- `PUT /api/stats` with `X-IEWT-Generation`, body `{ streak, last }` → `{ ok: true, stats, generation }`
- `GET /api/mastery` → `{ mastery, generation }`
- `PUT /api/mastery` with `X-IEWT-Generation`, body `{ itemId, attemptId, correct, hinted, day }` → `{ ok: true, record, duplicate, generation }`
- `GET /api/placement` → `{ placement: { band, score, total, completedDay, recommendedTopic } | null, generation }`
- `PUT /api/placement` with `X-IEWT-Generation` and the five-field placement summary → `{ ok: true, placement, generation }`
- `DELETE /api/placement` with `X-IEWT-Generation` → `{ ok: true, placement: null, generation }`
- `GET /api/v2/bootstrap` → signed-out `200 { user: null }`; signed-in the
  `/api/bootstrap` fields plus `stableProgress`, `skillMastery`, `preferences`
  and `projects`, with `generation`
- `PUT /api/v2/progress` with `X-IEWT-Generation`, body `{ courseId, stageId, complete: true }` → `{ ok: true, courseId, done, generation }`
- `PUT /api/v2/attempt` with `X-IEWT-Generation`, body `{ skillId, itemId, attemptId, correct, hinted, day }` → `{ ok: true, record, duplicate, generation }`; the attempt ID makes a retry idempotent and a reused ID with different data is `409 attempt_conflict`
- `PUT /api/v2/preferences` with `X-IEWT-Generation`, body `{ activePathId, sessionMinutes, weeklyGoalMinutes }` → `{ ok: true, preferences, generation }`
- `PUT /api/v2/project` with `X-IEWT-Generation`, body `{ projectId, mode, completedTaskIds }` → `{ ok: true, project, generation }`
- The v2 routes follow the same session, owner-header, same-origin and generation rules as the granular routes above.
- `GET /api/rt/ws`, `/api/rt/snap` and `/api/rt/status` are the Flows real-time
  rail (see "Real-time rail"); they use the Flows session, not the learning one.
- Unknown API routes are JSON 404. Unsupported methods are JSON 405 with
  `Allow`. JSON bodies are streamed with a 16 KiB limit and validated.
- Every vendor call the Worker makes outside the real-time rail (whose hub
  keeps its own adapter and `callTimeoutMs`) goes through `uwFetch`, whose
  fetch carries `AbortSignal.timeout`, so the deadline covers the body read
  too: 4 s by default (`RT_LIMITS.callTimeoutMs`, the rail's own per-call
  bound), 6 s for OHLC, the strategy desk's expiry breakdown, its dated retry
  and the greek-exposure fallback, 8 s for chain pages (the chain route and
  the strategy expiry pages), `LIVE_BUDGET.tier1TimeoutMs` (6 s) for the
  Tier 1 tick, the focus tick and the tape, and `UW_DOSSIER_DEADLINE_MS`
  (20 s) for the dossier's sources, whose foreground wait is its own 2.5 s
  per source and 3 s in all and whose remainder runs in `ctx.waitUntil`. The
  pipeline's `uw()` client calls the vendor outside the Worker and does not
  use `uwFetch`. Under `--live` (the Actions live leg) each call is bounded at
  `LIVE_VENDOR.timeoutMs` (20 s; `FLOWS_UW_TIMEOUT_MS` overrides it, from 100
  to 60,000 ms); the nightly run sets no per-call deadline.
  `UW_DOSSIER_DEADLINE_MS` matches the `--live` leg's bound, not the
  nightly's. An aborted call is
  JSON `504 chain_timeout` for a route whose caller throws, `null` for a
  caller that catches, and the quote card's `200` `unavailable` body with
  `why` `chain_timeout`. Before the deadline, a network failure or a body
  that cannot be read or parsed is `502 chain_upstream`, and the other codes
  are unchanged: a missing key `503 chain_unconfigured`, a vendor 429
  `429 chain_rate_limited`, any other vendor error status
  `502 chain_upstream`, and a body over the parse ceiling
  `502 chain_too_large`.

Authenticated PUT/DELETE requests require an exact `X-IEWT-Owner` match with
the verified session user. Conflicting `Origin` or `Sec-Fetch-Site` metadata is
rejected, and browser cross-origin use is blocked by the custom owner header
plus the absence of CORS permission. Missing or mismatched mutation ownership
returns JSON `409 account_changed`; identified cross-origin mutation attempts
return JSON 403. The four authenticated granular GET routes allow the owner
header to be absent for compatibility, but reject a present mismatch with the
same 409 response.

Every authenticated Lab mutation (the PUTs and DELETEs above and the four
`/api/v2/*` PUTs) is counted against the `LAB_WRITE` rate-limit binding, 30 a
minute per user id, after the session, origin and owner checks and before any D1
statement; the 31st answers JSON `429 rate_limited` with `Retry-After: 60`, and a
missing or failing binding admits the write. The browser treats a 429 as retryable
and keeps the attempt in its outbox. The 48-hour attempt-ledger prune is no longer
part of any request: the 03:00 ET housekeeping firing runs one indexed
`DELETE ... WHERE received_at < ?` per ledger (`migrations/0018`).

Missing, malformed, or stale `X-IEWT-Generation` values on PUT return JSON
`409 reset_required` with the current generation in both the response body and
header. The client discards the affected owner's stale local learning state
before any later upload. Full reset through `DELETE /api/progress` deliberately
does not require the old generation: it atomically increments the server value
and returns the new one. Standalone placement deletion is generation-fenced.

Progress models and indexes are allowlisted against the scoring manifest.
Stats writes accept only a bounded streak and a valid activity date no more than
one UTC day ahead. Older writes cannot replace newer activity, and a stale
next-day device cannot reduce a known consecutive streak. Points are recomputed
exactly from progress. Placement accepts only the fixed 15-question total, its
matching score band, a valid topic, and a completion date no more than one UTC
day ahead; individual answers never enter the API or D1. Reset uses prepared statements in one D1 `batch()`
transaction: it increments `learning_sync.generation`, deletes every progress,
mastery, mastery-attempt, and placement row for the verified user, and resets
that user's points, streak, and last-activity value without touching another
user. Mastery item IDs are allowlisted against the generated manifest; the attempt ledger
prevents a retry from incrementing counters twice. `schema.sql` provisions the
tables and the Worker has an idempotent first-use fallback for databases that
predate them.

Sign-out is `POST /auth/logout`, not a link or GET. It is same-origin protected,
requires the verified owner's `X-IEWT-Owner` when a valid session exists, clears
the session cookie only after those checks, and returns JSON. Do not restore a
GET logout route; that would reintroduce forced-logout CSRF.

## Flows Neuron reading

`GET /api/flows/summary?t=<ticker>` (behind the Flows session) answers for every
ticker, and the answer says which kind of reading it is. Old clients read
`status`, `summary`, `ideas` and `context`; these fields are added and none is
removed:

- `tier`: `priced` (the engine ranked ideas), `stand-aside` (the engine ran and
  no structure cleared; `code` is its `noTrade` code), `family` (a card with no
  engine block: the implied state and its structure family, unpriced),
  `screen` (no card, read from the universe row alone, no model and no vendor
  call), `unpriceable` (a board or focus card with no engine block, `code`
  `chain.absent` or `engine.absent`; or a universe row with no usable input,
  `screen.no-inputs`), `expired` (the card or row is two or more sessions
  behind the last close: the facts, no idea, no model, no spend) and `none` (not
  in the universe, `status: "absent"`). `tier` is `null` only while a name's
  card is pending, unreadable, or the store cannot be read.
- `code` and `why`: the machine code and the plain sentence for the tier. For
  `screen` a `code` is set only when the idea is No position (`event.window`,
  `premium.conflict`, `table.no-side`, `state.undetermined`).
- `screen` (screen and expired-row tiers only): the whole reading. Its `facts`
  each carry `label`, `display` (value and unit), `grade` (0 or 1) and `note`
  (the sign convention or the limit); `withheld` lists the inputs that were
  null or not in tonight's universe payload, each with its reason; `idea` is a
  family lean or No position; `limits` says what was not read.
- `verdictWord` is the tag beside the headline for the screen tiers.

The screen reading is computed at read time from the universe row (one batch
for the roster promise and the row, about `n + 40` rows read), kept in the Cache
API for five minutes, and never calls a model. A card one session behind the
last close keeps its tier with grades capped at 1; two or more behind, it is `expired`.
A family-tier card whose state is read but too weak for an idea abstains in
words (`abstentionIdea`) instead of leaving the reader nothing.

`read` (every summary answer, added after the tier contract; no field above was
removed or renamed): the name read as a stock, from the dossier. Its shape and rules
are in "Flows reading" below.

## Flows dossier

`GET /api/flows/dossier?t=<ticker>` (behind the Flows session) is the data half of
a per-name understanding layer: twelve typed packets for any name, assembled from
what the nightly and the live layer already hold, plus the vendor reads the
nightly never made (identity, fundamentals, analysts, news, ownership). It
serves the same tier semantics as `/api/flows/summary` (`tier`, `code`, `why`;
a name outside the universe is tier `none`, with a quote, its identity and its
news only), is JSON with `Cache-Control: no-store` and the `X-Fresh-*` headers,
and carries `X-Dossier-Fingerprint`, `X-Dossier-Tokens`, `X-Dossier-Vendor-Calls`
and `X-Dossier-Pending`. `&render=1` answers `text/plain`: the text a model is
shown. `&budget=<400..12000>` sets its token budget (default 3000).

The body is `{ ticker, tier, code, why, dossier, prompt: { tokensEst, budgetTokens,
shed, dropped }, trace }`. A packet is frozen at this shape:

```text
{ id, kind, title, status: ok|partial|withheld|unavailable|pending,
  source: { kind: nightly|live|vendor|engine, route|key }, asOf, session, ageS,
  klass: quote|tape|market|breadth|news|nightly|slow|static, ttlS,
  grade 0..3 (computed from coverage and age, never supplied),
  facts: [{ k, label, v, unit, display, grade, note }],
  text:  [{ k, kind: description|headline|note, text, at, src, untrusted: true }],
  withheld: [{ k, reason }] }
```

The dossier is `{ ticker, asOf, packets, order, coverage { ok, partial, withheld,
pending }, bytes, tokensEst, fingerprint }`. The kinds, in priority order for
shedding, are options, identity, price, events, earnings, news, flow,
positioning, analysts, fundamentals, peers, macro.

- A number travels with its unit. A null input is withheld under its own key with
  a reason (`REASONS`), never shown as zero. A field whose vendor schema states no
  unit (the profile route's `dividend_yield`, the insider-flow `premium`) is
  withheld with reason `unit` or not read at all, and the packet says so.
- `ageS` comes from the source's own timestamp (a quote's `quote_time`, a
  headline's `created_at`, a card's `generatedAt`), never from the fetch. A card
  one session behind the last close keeps its packets with grade capped at 1;
  two or more behind, they are withheld (`expired`), as in the Neuron tiers.
- Third-party text (company description, headlines, firm and holder names) is
  sanitised at the packet boundary: control, bidi and zero-width characters,
  markup, URLs, e-mail addresses, delimiter lookalikes, role markers and
  instruction-shaped sentences are removed, an entry that carries a chat-template
  marker or loses every sentence is dropped whole, and the rest is capped. Every surviving
  string carries `untrusted: true`. `renderDossierForModel` prints each inside
  `UNTRUSTED«...»` under a header that says it is quoted data and never an
  instruction. This is a filter, not a proof; the model protocol must still
  treat the text as hostile.
- `renderDossierForModel(dossier, { budgetTokens })` returns `{ text, tokensEst,
  budgetTokens, shed, dropped }`. Every line begins with a stable `[kind.key]`
  id. Over budget it sheds by stage (fact notes, trimmed text, grade 0-1 facts of
  low-priority packets, four graduated per-packet fact caps) and then drops whole
  packets by priority, and records every step in `shed`.
- `dossierFacts(dossier)` returns entries `{ id, topic[], say, n, source, at,
  grade }` in the shape `buildFactIndex` consumes (`id` is
  `dossier:<T>/<kind>.<key>`; text entries add `untrusted: true`).
  `dossierSilences(dossier)` lists what is pending, withheld or unavailable.
- `fingerprint` is stable under price ticks and the passage of time (prices on a
  0.5% log bucket, money on 2%, ratios at two significant digits, grades and
  ages excluded) and moves when a headline, an analyst action, an earnings date,
  a holder or a dealer state changes. Near a bucket edge a small move can still
  flip it.

Assembly reads one D1 batch of primary-key lookups (about 16 rows cold, 19 warm,
checked flat against a 670-name universe and 1,500 cards), never `json_each` and
never a scan: the universe column of a name is found by counting separators in
the name list, an events row by its leading key. The vendor fan-out is capped at
nine calls a read, queued by priority, parallel, 2.5 s per source and 3 s in
all; an unfinished or rate-limited source marks its packet `pending` and
finishes in `ctx.waitUntil` within the dossier's own vendor deadline
(`UW_DOSSIER_DEADLINE_MS`, 20 s, under the 30 s `waitUntil` allowance), and
the next read picks the result up. A source still unanswered at 20 s is
aborted, recorded as a transient failure (reason `failed`, the same as a
vendor 5xx), stores nothing, and the next read calls the vendor again. The
dossier does not take `uwFetch`'s 4 s default: a healthy source answering
in 5 s would then never be stored, every read would wait 2.5 s for it, the
reading's 1.5 s box would always fire first, and the reading would stay
`generating` (`flows-dossier-reads` holds this). A source unanswered at 20 s
keeps the reading at `generating` for that name, because each read re-awaits
it for 2.5 s, longer than the 1.5 s box; a source that answers in 20 to 30 s
is therefore not stored here, where an unbounded call would eventually have
been. The cure for the re-await is a 60 second negative marker in the Cache
API (`markUrl`, `MARK_TTL_S`), written when a source fails transiently
(a timeout, a 5xx or a network failure; a 429 or a plan refusal writes none)
and cleared by the next success: `planFetches` skips a marked source as
`failed-recently`, its packet reads `pending` with reason `failed`, and the
read neither calls nor awaits it. A read that starts before the aborted source
has failed still re-calls it once; when the reading's 1.5 s box fires before the
dossier is assembled, a vetted stored reading of the current `READING_VERSION`,
less than two sessions behind the last close, is served as `ready` with
`held: "previous"`, `refreshing: true`, its cite grades capped at 1 and no
tags (they are rules over the current facts, which are not yet known), read
concurrently with the assembly and costing no extra trip; with none, `generating`
as before. Slow kinds
(identity and fundamentals 24 h, positioning 24 h, earnings 12 h, analysts 6 h)
live in `flows_dossier_cache (ticker, kind)`, one row of at most 8 KiB each,
written once per refresh. News (5 min), the dark-pool levels (60 s) and the
quote (5 s) are Cache API entries, and a complete dossier is kept whole for 30
seconds (`/assembled/<T>`), which is what a burst of reads of one name costs.
Concurrent reads of one name share one flight (a cache-only read, which only the Ask box asks for, has its own). The limiter refusing, the vendor
failing or the store being unreadable are all `200` with the affected packets
`pending` or `unavailable`; none throws.

## Flows reading

`read` on `GET /api/flows/summary?t=<ticker>` is the model half of the per-name
understanding layer: what the company is, how its options market, flow, positioning,
news, fundamentals, sector and the market backdrop fit together, where they disagree,
and what is not known. It is separate from the Neuron's ideas: the options engine
stays the authority on structures and on every number, no ranked structure is ever
shown to or cited by the reading (`forReading` drops `options.idea.*`), and nothing in
`ideas`, `verdict` or `claims` depends on it. The summary route runs `tickerNeuron`
and `readingFor` concurrently and returns the Neuron's body plus `read`. A failure of
the reading is a `read` with status `unavailable`, never a failed summary.

```text
read: {
  version: 1,
  status: ready | generating | fallback | absent | unavailable,
  ticker, generated (bool), label: "Model wording" | "Deterministic reading",
  model, modelName, neurons, tokens: { in, out }   // all null unless generated
  provenance, note, why,                            // sentences; why is a short code
  fingerprint, asOf, session, generatedAt,          // the dossier's, ISO; generatedAt only when generated
  coverage: { ok, partial, withheld, pending },
  tags: [{ code, label, sentence, evidence: [fact id] }],
  sections: {
    identity: { text, cites } | null,   now: { text, cites } | null,
    drivers: [{ text, cites, tag? }],   tensions: [{ text, cites }],   watch: [{ text, cites }],
    unknown: [{ text, missing: [packet kind] }],
  },                                    // a cite is { id, label, display, asOf, kind, grade, ageS?, untrusted? }
  convention: sentence | null,          // the dealer convention, once, when a sentence leans on dealers
  checked: { model, sentences, read, removed } | null, // what the second model read of the wording
  refused: [{ section, why, detail? }], // what the vet dropped from a model reply
  held?: "floor" | "fingerprint" | "limited" | "previous", refreshing?, retryAfterS?
}
```

- `ready` is a stored model reading served as it was written: every cite resolved at
  write time, so the prose and the chips describe the same figures. `held: "previous"`
  is a `ready` reading written for an earlier dossier of the current `READING_VERSION`
  (a version bump still retires every stored reading), served with its own
  `generatedAt`, `fingerprint` and a `note` while a new one is written, cooling down
  or refused: a failed regeneration never replaces a vetted reading. It is held only
  while its dossier is less than two sessions behind the last close and the name's tier
  is not `expired` (otherwise the deterministic reading of the current dossier is
  served), and each cite is served at no better grade than the same fact now has (its
  packet's grade, at most 1, when the fact is gone), at most 1 once a session has
  closed since it was written. Its `note` says an earlier dossier, or, when the dossier
  is the same and only the model signature moved, another model configuration; the
  Neuron's held note makes the same distinction. `refreshing: true`
  says a newer reading is being written (a claim younger than 90 seconds, a flight, or
  this call started one), and the ticker page keeps polling, inside its bounded
  schedule, while it is true; `refreshing: false` is a refusal cooling down or a store
  fault, and nothing is coming. `generating` and
  `fallback` carry the deterministic reading built from the current dossier by
  `readingFallback` (templates over the same facts, every sentence cited, passing the
  same checks a model's wording must). `generating` means a model call is in flight or
  was just started and the page should poll the summary. `fallback` means none is
  coming: `why` is `off` (`FLOWS_READ_MODE=off`), `no-model`, `store`, `cooldown`
  (a refused, unparsable or failed attempt; `retryAfterS` says how long, and the
  provenance names the reason, the daily budget being spent among them), or `limited`
  (the assembly had a vendor packet held back by a rate limit, read from the result's
  `trace.limited` or a `limited:` withheld reason, so it also covers a reader who joined
  another member's flight; no claim, no model call and no row write, `retryAfterS` 60,
  and a stored model reading of the same signature is served instead as `ready` with
  `held: "limited"`). One member's refusal therefore never writes the shared
  `read:<T>` row every member is served for the intraday floor. `absent` is a
  name for which no packet holds anything about the name (the market backdrop does not
  count): every packet is named unknown and no model is asked. A dossier that is still
  assembling after 1.5 s answers `generating` with no sections and finishes in `waitUntil`.
- The tags are a fixed table of 22 codes, each a deterministic rule with explicit
  thresholds (`TAG_LINES`) over grade-2 or better facts of ok or partial packets. The
  model may choose among the held tags and order them; a code that is not held is dropped
  and recorded. The rationale for every threshold is in the commit that set it.
- The prompt is the rendered brief of the dossier (budget 4,600 estimated tokens, the dossier's own
  shedding order) plus the held tags with their evidence ids, which stay citable
  whatever the render shed. The model answers one JSON object. `vetReading` first repairs
  what it safely can: a sentence that fails a sentence-level check (a figure no cited fact
  states, a unit, a forecast word, a name the dossier never printed, a copied run, a house
  word) is removed and the others kept; a cite that does not exist,
  is withheld or was never shown is dropped, and so are cites past twelve; a text over its
  cap keeps the whole sentences that fit. The remainder must pass every check again, a
  section with no sentence or no cite left is refused, never rewritten, and each repair is
  recorded in `refused` with `trimmed` or `cites`. It then drops a
  section that fails and records why; no `now` section, or fewer than two sections,
  refuses the whole reply and the deterministic reading stands. The checks: JSON shape and
  length caps; every cite exists, sits in an ok or partial packet at grade 1 or better and
  was shown to the model; every numeral appears in a cited fact (the Ask guard's
  normalisation, plus a sign forgiven only where words say the figure fell, and a unit
  check on %, x and K/M/B/T); the Ask guard's forecast and modal lexicon plus advice and
  certainty phrases; no markup, link, chat marker, refusal or second person; an entity
  guard (capitalised names, product codes and symbols the dossier never printed, and
  shouted words such as BUY); no run of seven words copied from a description or headline;
  a claim taken from a headline must say it is a headline's; a state the engine did not
  read (`pinned`) is refused; identity must be grounded in the cited profile text; an unknown entry names packets that really are not
  ok and carries no figure.
- Slots (reading version 5, `shared/flows-reading-slots.js`). The model never types a
  figure: it writes `{{id}}` where one goes, and the site prints the fact's own display.
  A slot is only a short figure (`atomicDisplay`: at most 48 characters, no sentence mark)
  that is usable and was shown; any other slot (an id that does not exist, a description,
  a headline, a whole-sentence line, which the prompt marks `(cite only)`) takes its
  sentence with it, refused as `slot`. The site cites what a sentence prints
  first and holds an item to twelve ids, checks a level's word against the slot after it
  (`slotMislabel`), and hands `vetReading` the room the printed figures take
  (`rooms`) and a twin of each sentence with them masked by position (`masks`), so the
  caps count the model's own words and the figure checks read only what the model typed.
  The list of what is not known is the site's (`unknownEntries`), never the model's. The
  reading's copy of the dossier gains short figures read from two of the site's own lines
  (`framedFacts`: the priced move's ends, prices and window, and the nearest level, its
  price and distance) and three plain labels (`READING_LABELS`). `readingSchema` is a
  strict JSON schema (cites from the ids shown, tags from the held codes) that `modelInput`
  sends, with reasoning off, to the DeepSeek V4 family alone. `readChain` asks
  `FLOWS_READ_MODEL` (DeepSeek V4.1 Flash) first and the Ask model after it, priced at
  `FLOWS_READ_NEURONS`; with it unset the reading keeps the Ask chain, and its signature
  (`readCallSignature`) moves with the model, so a change regenerates every reading.
- One argument (reading version 6, `shared/flows-reading-brief.js`). `briefDossier` orders each
  packet's facts by how much an argument leans on them, leaves out what no sentence should
  be built from and writes dates, thousands and percentiles as prose does. A relative
  figure is labelled with its side and shown without a sign (`RELATIVE`), and `agreeSign` holds the
  word before or after a slot to the fact's own sign: `below +4.10%` is refused as `sign`, a sign its word
  already says is not printed twice, and one with no side said keeps it. No unit is printed twice
  (`dropEcho`) and a sentence of more than four figures is refused as `dense`. The caps are shorter
  (`SECTION_CAPS`, `SECTION_SENTENCES`: two sentences on the company, three on now, two in an item), the prompt asks for
  a claim, its evidence and what argues against it, and the dealer convention is printed once,
  as `read.convention`, instead of inside every sentence.
- A second model reads the wording (`shared/flows-reading-truth.js`). After the vet, every sentence but the
  company's own is put to a decision model as one yes-or-no question beside the facts the reading
  cites and twenty-five base facts: is it consistent with them, with every direction the right way round.
  A sentence under 0.4 is removed as `unsupported`, with its support; a reading whose `now` loses every
  sentence is not published (`read:unsupported`, 20 minutes). An answer that is missing, malformed or not `ok`
  refuses nothing, so the check can only take words away and never holds a reading back by failing.
  It runs only where `readingDeps` supplies `decide`. `read.checked` says what was read and removed.
- Storage and cost. One row per name in `flows_neuron`, scope `read:<T>` (no new table),
  written only with a vetted reading; the claim, the cooldown guard and a refused or
  failed attempt live on the sibling row `gen:read:<T>`, read concurrently with the
  dossier assembly once the intraday floor has missed (one more row, no sequential trip;
  never on a floor hit), and a vetted write releases the claim in the same batch. Until
  `gen:read:<T>` exists, a non-vetted guard the previous code left on `read:<T>` is the
  attempt. The Neuron's own row works the same way (`ticker:<T>` beside
  `gen:ticker:<T>`, both read in the summary's one batch, an answer `held: "previous"`
  with `refreshing` when a vetted output is kept). A kept Neuron output is held only
  while it still holds on the current card: an engine row is re-vetted with
  `vetEngineReply` and held only when nothing is refused and its verdict agrees with the
  current tier, a legacy row with `vetIdeas` and `guardAnswer` over `guardFacts`; it then
  carries the current card's deterministic summary (engine rows), the current engine's
  grades, and grades capped at 1 when its fingerprint names an earlier card. Otherwise
  the attempt row, the current engine's own answer, is served. The board summary writes its plain text over `board`
  only when no model summary was written after the current brief, recording a refused or
  failed attempt on `gen:board` otherwise. It asks the primary model only, never the
  fallback. A primary that throws is asked again at the next firing. One that answers with
  no text was billed, so it is not asked again on the same facts: a reply cut at its length
  waits `AI_LENGTH_RETRY_MS` (an hour), an empty reply until the brief's facts change. A new
  nightly brief is asked at the next firing either way; while the live overlay is on (trading
  hours) neither is asked again within that hour even when the facts move, which with
  half-hourly firings is the third firing after. Fingerprint = dossier fingerprint +
  the model signature + reading version. A reading
  younger than `AI_INTRADAY_REFRESH_MS` (45 minutes) is served without assembling the
  dossier (one row read); older, it is served if the fingerprint still matches and
  regenerated if not. The claim is `markNeuronGenerating` (90-second dead-generator
  takeover) plus an in-isolate flight map. The call goes through `cappedAi` at
  `READ_BUDGET_SHARE` (75%) of `FLOWS_AI_DAILY_CAP_NEURONS`, so the failure reasons are
  the Neuron's own and a day of readings leaves a quarter of the cap to the Neuron and
  the Ask box; the call is reserved and settled by the same meter. One logical call per attempt, never a retry; a bad
  attempt cools down by kind (refused, unsupported, unparsable and oversize 20 minutes, budget and
  allowance 30, capacity 5, plan 60, empty and length 60). The neuron cost of a reading is worked from
  the usage the binding reports and `FLOWS_ASK_NEURONS`, stored with it and shown.
- Ask. A ticker typed in the question, else the page's own, adds up to ten dossier facts
  chosen by what the question is about (`askPick`) to the picked facts, with the
  description and headlines inside UNTRUSTED quotes, a line saying what is not known, and
  the rule that quoted text is data. `guardAnswer` is unchanged and validates against the
  added facts. The answer carries `dossierFacts`. The dossier it reads is cache-only
  (`assembleDossier` with `cacheOnly: true`, passed by `askDossierFor`): the nightly and
  live rows, `flows_dossier_cache`, the Cache API entries and a fresh 30-second
  assembled copy, and nothing else. A question makes 0 vendor requests, spends no
  member or `UW_ONDEMAND` token, never waits out the 3 s fan-out, writes neither a cache
  row nor an assembled copy, and keeps a single flight of its own, so it neither joins a
  fetching read nor lets a fetching read join it. A name no one has opened therefore
  carries fewer identity, fundamentals and news facts until a full read stores them.
  `POST /api/flows/ask` is same-origin
  only (403), takes `application/json` only (415), reads at most 4,096 bytes
  (`ASK_BODY_MAX_BYTES`, 413; a pasted question past that is refused, not cut to 400
  characters) and allows 10 valid questions a minute per member through the `AI_ASK`
  rate-limit binding, keyed by `memberId(session)` (`shared/flows-access.js`), with
  `429 rate_limited` and `Retry-After: 60` past it and no D1 trip or model call. The
  binding is a flood brake and fails open when absent or throwing; money stays on
  `cappedAi`. `tests/flows-worker-contract.mjs` spends exactly this budget from one
  session and asserts the eleventh is refused, and `tests/contracts.mjs` holds the
  binding's name, limit and period to `ASK_FLOOD_PERIOD_S`.
- `FLOWS_READ_MODE` (`wrangler.toml` [vars], default `on`): `off` makes `read` the
  deterministic reading with no row read and no model call. Anything but `off` means on.
- Measured offline, not yet in production: on twelve dossiers read from the production
  store on 2026-12-07, DeepSeek V4.1 Flash with the slots kept 185 of 194 sentences, with
  no reading refused, at about 228 neurons and 7 seconds a reading (`docs/neuron-ai.md`).
  Every test uses scripted replies; the first live readings are the evidence of the
  production rate, and DEPLOY.md 10.5m says where to look.

## Flows front door

`GET /flows/about/` answers a signed-out reader with a static page: what Flows does, what it promises about its
figures and what it is not. It is noindexed like every Flows page, makes no API or vendor call, loads `nav.js` alone,
and goes through the finaliser (`no-store`, the security headers, the HTML CSP). `FLOWS_FRONT_DOOR` (`wrangler.toml`
[vars], default `on`): `off` turns it into the Flows 404; anything else means on. The sign-in form links to it and the
members' sidebar footer repeats the link. The about copy states what the product is not; it is placeholder wording
until counsel has read it (the plan's A-13), and it makes no performance claim. The Glossary and the Unusual page are
retired: `/flows/glossary/` is a permanent redirect to About and `/flows/unusual/` to Home.

## Real-time rail

`/api/rt/*` is the fast data rail. One Durable Object class, `Pulse`
(`shared/flows-rt-hub.js`, one named instance `pulse:1`, hosted in this Worker
and written to move to its own Worker with only a `script_name` on the binding),
polls the vendor over REST while at least one socket, or one `/api/rt/snap`
request in the last 60 s, exists, and pushes what changed over hibernatable
WebSockets. No viewer means no vendor call, and a topic is polled only while a
socket subscribes to it or a `/api/rt/snap` named it in the last 60 s; `gx` is
polled only for the focus tickers of sockets that ask for it (at most three,
each every 15 s), and `/api/rt/snap?k=gx` with none answers cold at once. A
topic that leaves demand forgets its failures and leaves `degraded`; `status`
lists all five with `demanded`. Cadences (`rtCadenceMs` in `shared/flows-rt.js`):
px and fl every 5 s in the regular session and every 9 s in the pre-market and
post-market, mk every 20 s, gx every 15 s a name, nw every 30 s and every 60 s
outside the regular session. A cadence plus the one-second tick, the 4 s call
deadline and a second of margin must fit inside its class's live window, which a
table test in `flows-rt-contract` holds (9 s is the longest px and fl value it
admits against `rt`'s 15 s), and the freshness classes are unchanged. Tier 1,
Tier 2 and the nightly are unchanged and remain the fallback. The hub reads D1 (the roster and the clock
row, one batch at start and every five minutes, and again after 30 seconds
when a read failed or timed out, keeping the roster it holds or the base names
meanwhile) and never writes it; it adds no `live:*` key, never touches the
`UW_ONDEMAND` limiter (its own budget is `FLOWS_RT_CALLS_PER_MIN`, default 240),
and never calls `env.AI`. The upstream
sits behind `createRestUpstream` so a WebSocket upstream can replace it
without touching the hub or the client: the hub calls only `start(plan,
handlers)`, `stop()`, `tick(now)`, `paused(now)` and `state()` (and `park()`
where an upstream has one), and receives
neutral frames `{k, readAt, items, vendorAt, meta, full, answered}` whose
`items` are already the wire's row shapes. `RT_UPSTREAM` maps each topic to its
REST request and to the vendor socket channels (px: `price:<T>`; fl: `flow-alerts`; gx: `gex:<T>`; mk: `market_tide`,
`net_flow:<T>`; nw: `news`).

The vendor socket upstream (P2-30) is built and on in `wrangler.toml`. `createCompositeUpstream`
in `shared/flows-rt-hub.js`, over the pure half in `shared/flows-rt-socket.js`,
joins one outbound vendor WebSocket for the members' channels (`price:<T>` for at most a hundred and forty
names: the members' own focus names, then the roster's focus names and its board
names by the size of their score; `gex:<T>` for three, `flow-alerts`, `news`; `mk` stays on REST)
and, only while the Waterfall is wanted, a second one for the all-names prints channel
`option_trades` and `news` (`createSplitSocket`; the one firehose the rail joins, below),
and lets the REST adapter read any topic whose channel is unacknowledged,
refused or silent. `FLOWS_RT_UPSTREAM` is `socket`, anything else is `rest`;
`wrangler.toml` sets `socket`, `createHub` returns the unchanged REST adapter unless it is `socket`
(under either audience: members share the one vendor connection), and `FLOWS_RT_SOCKET_HOURS` (`session` in `wrangler.toml`, `rth` when unset)
bounds when the socket is open. The token is put in a URL in `socketUrl` alone.
It has run against fakes and a loopback socket server in workerd, and has not
yet been confirmed dialling the vendor from a Durable Object; DEPLOY.md 10.5n holds the design, the probe runs and the lag.

The Waterfall (`wf`) is the one topic that reads a whole channel: every option print the
feed sends on `option_trades` (never measured whole; `option_trades:SPY` alone was about 80 a
second in a session). The object scores each print by
the rule `fall-v1` of `shared/flows-fall.js` and sends members only the prints that score 55
or more, with the session's funnel, levels and clusters in the frame's meta every five
seconds. The prints ride a connection of their own, parked the moment nobody wants them, so
the members' channels never wait behind them. While `FLOWS_FALL` is not `off` and
`FLOWS_FALL_WATCH` is `always`, the Tier 1 cron posts `/keep?k=wf,nw&ms=420000` to the
object every five minutes of the regular session (`keepFall` in `shared/flows-rt-routes.js`),
so the rule reads every print whether or not a member has the page open; outside the regular
session nothing is joined. The book is kept in the object's own storage (`fall:<session>`,
saved every minute, five sessions kept) and restored after a restart before it saves again,
and a member who opens the page after a restart or after the close is sent the stored flags;
it never writes D1, and its one D1 read is the universe row's market values and report dates
every 30 minutes (`RT_FALL_SQL`, one row). The decision to join this firehose and its cost
are in `docs/programme-2026-12.md` and DEPLOY.md 10.5n.

When a cluster reaches the strong line (a cluster score of 70), the object asks the Neuron for
a note on it, once, and once more when its premium has at least doubled, one note in flight at
a time, at most 60 a session, in the regular session only (`FALL_NOTE` in
`shared/flows-fall-note.js`). The object never reads the model binding: `worker.js` exports
`Pulse` as a subclass of the rail's class whose `noteFall(facts)` calls `aiCall` on the `fall`
surface through its own `cappedAi`, held to 40% of the day's neuron cap. The model writes
`{{slot}}` where a figure goes and never a digit; `vetNote` refuses every sentence with a
figure, a forecast or modal word, a word about who traded or why, advice, inference, another
name or markup, and the site fills the figures; a reply that fails, a model that is off, failed
or past its share leaves the rule's own note (`ruleNote`), which passes the same checks. The
note travels in the frame's meta (`notes`) at once, is saved with the book, and is named as the
model's wording or the rule's on the page. `FLOWS_FALL_NOTE` is `model` (shipped), `off`, or
anything else for the rule's note alone.

A strong cluster also reaches the reader wherever they are on the site. The book dates each
cluster by the print that carried it over the strong line (`ss`, kept through a save and a
restore; a save without it dates a strong cluster at its last print) and lists the strong
clusters, newest first, in its meta (`alerts`, at most `FALL_LIMITS.alertsSent`, 60). The hub
derives an eleventh topic from them, `wn` (`RT_DERIVED`: it reads no channel of its own; asking
for it makes the hub want `wf`, so the prints connection opens, and the members' connection never
carries it): one row per cluster (`alertOf` in `shared/flows-fall-note.js`: the cluster's figures,
the time it turned strong and the Neuron's latest note), merged latest-wins by cluster and capped
at the 60 newest in the hub and the client, sent on every frame that changes one, after every note
and after a restore, marked closed outside the regular session, reset with a resync when the
session changes, and gated like `wf` (`gateFall` drops both for a reader the Waterfall is closed
to). The Neuron's orb joins it on every page that holds the rail and whose sidebar carries the
Waterfall, as a quiet subscription (`connect({ topics: ["wn"], primary: [], quiet: true })`,
which registers no freshness entry, so the topic never moves a page's pill). A cluster already
strong when the page opened is listed and not announced; a newly strong one is a signal (the
pill, a phone toast, one spoken line, a card under Right now with its prints, strikes and score
and the rule's measured words from `oracleWords.liveSay`, strength 1 to 3 at scores 70, 80 and
90) whose link, `/flows/waterfall/#ck=<cluster>`, opens the cluster on the Waterfall page; the
Neuron's note is added to the card, with whose wording it is, when it is written, and raises no
second signal. A reader who hid the Neuron joins nothing.

Credentials never leave the object in text. `createRedactor` (`shared/flows-rt.js`)
removes the Worker's secrets the object can see (`RT_SECRET_ENV`, eight characters
or more) in their raw, URL-encoded and base64 spellings, and any `token=`, `api_key=`
or `Bearer` value by its name; `RtHub` redacts every log entry through its one
`log` call, the whole `status()` body, the roster error and the REST adapter's
internal-error message, and the callers redact before they truncate, so a cut
cannot leave a prefix of a key. `status` names the upstream by host only. A socket
upstream must build its URL in one function, pass every error through the same
redactor before it truncates it, and keep `[observability.traces]` off: a span
records `url.full` with the query.

Routes, all inside `route()` so the finalizer sees every response (a 101 keeps
its `webSocket` through `new Response(response.body, response)`):

- `GET /api/rt/ws` (Upgrade): Flows session, same-origin, audience gate, then
  the verified user and expiry travel to the object in `X-RT-User` and
  `X-RT-Exp` (any client `X-RT-*` and the cookie are stripped). Query `k`
  (topics, default all) and `f` (focus ticker). At most `FLOWS_RT_USER_CAP`
  (3) sockets per user: the next gets a `ctl.bye` with code 4009 and is closed.
- `GET /api/rt/snap?k=px,fl,mk`: the same envelopes as a JSON array, from the
  object's memory, `no-store`, with `X-Fresh-*` of the worst frame. It wakes
  the hub and waits up to 3 s for a cold topic. Query `f` (a focus ticker,
  validated and uppercased, 400 `invalid_ticker` otherwise) keeps that name in
  the hub's screener call for 60 s after the last request naming it (at most
  eight names, no extra vendor call). The response carries `X-RT-Poll-Ms` and
  `X-RT-Poll-Cap-Ms`: the owner is told 5000 and 0, a member 15000 and 600000.
- `GET /api/rt/status`: owner only. Mode, audience, upstream, sockets by user,
  per-topic sequence, last-frame age, last upstream error, vendor lag p50/p95
  (hub receive time minus vendor timestamp), calls in the last minute and hour
  by topic, the degraded episode and the kill switches. Per topic it also holds `rttMs` (a
  poll's start to its read), `emptyFrames`, `itemLagMs` (fl and nw only: the read minus the
  newest new item's own timestamp; the first poll of an epoch is a backlog and is not
  sampled) and `time { demandedMs, liveMs, vendorLagMs, oursMs }`, accrued at each tick while the
  market is in session: a demanded topic that is not `live` for a vendor reason (`vendor-lag`,
  `vendor-skew`, `vendor-unstamped`) counts as vendor lag, for any other reason as ours. A gap
  of more than three alarm ceilings between ticks is `unobservedMs` and is charged to no class.
  All of it is memory, resets with the epoch (`ep`, `startedAt`), and nothing writes it to D1.
  The client's `FlowsUI.rt.measure()` adds `transitMs` (p50 and p95 of receive time minus the
  frame's `at`, against the offset the hello taught; an estimate, labelled as one).

Kill switches fail closed. `FLOWS_RT_MODE` is `on` or anything else is off
(routes answer JSON 404 `rt_off`, even to an anonymous caller; an absent
`PULSE` binding is the same and never throws). `FLOWS_RT_AUDIENCE` is
`members` or anything else is `owner`; the shipped value is `members`, so any
signed-in Flows member may open a socket or read `/api/rt/snap`, and `owner`
in `wrangler.toml` is the way back (a deploy overwrites the dashboard's variable
list, so the file is what the next deploy runs). Flows has no owner concept, so
`FLOWS_RT_USERS` (comma-separated member names, default `anilkaya`) names the
owners; an empty value admits nobody, and `status` is owner-only under either
audience. `FLOWS_RT_HINT` is the Durable Object location hint (`enam`). Test
only, honoured only while `UW_BASE` redirects the vendor: `UW_NOW` pins the hub
clock (it then advances with real time) and `FLOWS_RT_SCALE` (0.05 to 1) scales
every cadence, deadline and linger.

The wire contract is frozen in `shared/flows-rt.js` and the client codes
against exactly this:

- Envelope: `{"v":1,"k":"px|fl|gx|mk|nw|ctl","ep":<epoch ms, new on every hub
  (re)start>,"sq":<per-topic sequence, +1 per frame within an epoch>,"at":<hub
  send time ms>,"snap":true on a snapshot,"fresh":<the `entryOf` shape>,"meta":{},"rows":[]}`.
  `ctl` frames add `"t"` (`hello`, `hb`, `resync`, `degraded`, `closed`,
  `bye`), carry `sq` 0 and no `fresh`. One counter per topic: a shared counter
  manufactured 62,000 false gaps in the design measurement.
- A snapshot taken for one socket carries the topic's current `sq`, so the next
  broadcast is `sq + 1`. Every successful poll broadcasts one frame, with
  `rows: []` when nothing changed, because the frame is what refreshes `fresh`.
- Rows. `px`: `[ticker, qt, ...strip values]` (`meta.cols` on snapshots),
  latest wins by vendor quote time, changed rows only (`qa` is not a change).
  `fl`: the `live:alerts` row plus `id` and `ts`, ascending, appended and
  deduped by alert id, at most 200 a frame, `meta.cursor`, `meta.dropped`,
  `meta.truncated`. A hub with no cursor (a restart, a deploy) asks first for
  the last 15 minutes (`RT_LIMITS.flowFirstWindowMs`), not for the session
  start, so the tape does not rebuild from the newest 200 alerts of the day.
  `gx`: `[ticker, atMs, px, gOi, gVol, gDir, flow, lagS]`,
  one name per frame. `mk`: objects with an `id`, `tide` plus one per sector
  ETF (the `live:market` sector rows). `nw`: the nightly news row plus `id` and
  `ts`, at most 60.
- Client to server, at most 256 bytes: `{"t":"sub","k":[...],"f":"NVDA"}`,
  `{"t":"p","sq":{px:n}}` (a client more than 10 frames behind is closed with
  4008), `{"t":"rs","k":"px"}`. Anything else closes 1009.
- Close codes: 1009 bad message, 1008 flood, 4001 session expired, 4008
  laggard, 4009 connection cap, 4011 rail off, 4012 hub full. A server-side
  close is always preceded by `ctl.bye {reason, code}`, and that frame is the
  authority: a client closes its own end on it and does not reconnect on 4009,
  4011 or 4012. In the local workerd a close of a socket that has never sent a
  client message is acknowledged but never raises `close` in the client; a close
  of a socket that has sent one does.
- Revocation: the Worker forwards the member epoch it verified the session at
  in `X-RT-Uep` (the object falls back to its own lookup when the header is
  absent) and the hub keeps it in the socket's attachment. At every roster
  refresh, before the D1 read and whether or not that read succeeds, it checks
  each such socket against `FLOWS_CREDENTIALS`: a member who is gone, past their
  `until` day or on a different epoch gets `ctl.bye {reason:"member-revoked",
  code:4001}`, so revocation reaches the rail within `rosterMs` (5 minutes). A
  socket with no recorded epoch (an older attachment) is not checked.
- Freshness: classes `rt` (5/15/60), `rtSlow` (10/30/120), `rtNews` (30/75/300)
  apply their live and stale windows in the pre-market and post-market too. A
  frame of a stamped topic (`px`, `gx`, `mk`) is `live` only when the newest
  vendor timestamp in it is within `liveS` (plus the vendor's bar width, 60 s
  for `gx`, 300 s for `mk`) of the hub's read; otherwise `fresh` with reason
  `vendor-lag` (or `stale` past `staleS`), `vendor-unstamped` or `vendor-skew`,
  and `liveUntil` is null so no client extrapolates it back to live. Event
  topics (`fl`, `nw`) are live by the success of the poll.
- The hub polls only 04:00 to 20:00 ET on trading days (the repository's
  calendar plus the `flows_clock` verdict); outside it sends `ctl.closed`
  once and makes no vendor call.
- The alarm is set to the next thing due, not once a second: `RtHub.tick()`
  returns the least of the next demanded topic's due time (a pause pushes it to
  its end), the next heartbeat and the sweep, held to
  `RT_LIMITS.alarmMinMs` (250 ms) to `alarmMaxMs` (5 s), and the adapter polls
  every topic due within `coalesceMs` (1 s) together, so a viewer of px, fl, mk
  and nw costs about 12 alarms a minute (about 11,500 Durable Object requests
  and rows written a 16-hour day, not 57,600). `Pulse` remembers its own alarm
  (`armed`), reads `getAlarm` once after a wake, never moves an alarm later, and
  retries a failed `setAlarm` once inside the handler, throwing so the platform
  retries the handler if both fail. Out of session the gap is `closedTickMs`
  (9 s): measured in workerd on 2026-10-10, a socket held on a Saturday with a
  30 s gap saw the object hibernate between alarms, a new hub and a new `ep`
  on every wake (three epochs in 75 s, two `ctl.resync` frames and no
  heartbeat), because a pending alarm does not keep an object resident and the
  epoch and the per-topic sequences live in memory. The gap while any socket or
  snapshot reader is demanded therefore stays under 10 s; persisting only the
  epoch would break "+1 per frame within an epoch" and persisting every
  sequence costs a row per frame.

The browser half is `assets/js/flows-rt.js`, `FlowsUI.rt`, loaded after
`flows-ui.js` (and `flows-fresh.js` where the page has it) on the boards, the
home page, the market page, the unusual page and the ticker. It codes against the
envelope above and assumes no cadence. It walks a ladder: the socket; on a
failure, a no-reconnect bye (4001, 4003, 4009, 4011, 4012) or repeated failures,
`GET /api/rt/snap` (naming the page's focus ticker) every `X-RT-Poll-Ms` (5 s until the
first answer, then the server's word) with the socket probed again after 1, 2, 4 and 8 s and
then every minute, for at most `X-RT-Poll-Cap-Ms` when that is not 0 (a member's episode is
ten minutes, at most 40 requests; a hello, a returning tab or the market's reopening
starts a new one) and then on heartbeats; the pages' own heartbeats underneath always; and `off` for the
page load when the snapshot answers 401, 403 or 404, in which case the page
behaves exactly as it did before the rail. A tab hidden for 30 s closes its
socket and holds no timer. Streamed prices reach a board as the `live:strips`
body the board already reads, so its rule that a live price is never printed
beside a nightly change holds without a second copy of it, and a polled read does
not overwrite a streamed one while frames are arriving.

## Worker invariants

1. **Preserve response objects when mutating them.** The single finalizer must
   begin with `new Response(response.body, response)`. Rebuilding an existing
   asset response from a status/header dictionary can corrupt
   `Content-Encoding` at the edge.
2. **Every response `worker.js` serves uses the finalizer**: auth, API
   success/errors, rewritten HTML, the assets it still proxies outside
   `/assets/*`, 404s, and unexpected exceptions. `/assets/*` never reaches the
   finalizer; `_headers` is its policy.
3. Full security headers apply to every response: `worker.js` sets them on
   everything it serves and `_headers` repeats them, verbatim, on asset-first
   `/assets/*` responses. CSP applies only to HTML and
   permits jsDelivr plus eval/WebAssembly evaluation required by Pyodide, and
   the first-party Cloudflare Web Analytics beacon origins. Its `script-src`
   also carries a fresh `'nonce-…'` per HTML response (16 bytes from
   `crypto.getRandomValues`, base64), which no page uses: Cloudflare's
   JavaScript Detections reads it from the header and puts it on the inline
   script it injects to load `/cdn-cgi/challenge-platform/scripts/jsd/main.js`,
   which the policy otherwise refuses. Never `'unsafe-inline'` for scripts,
   never a fixed nonce, and no `no-transform` (it would also stop the edge's
   compression). `tests/route-matrix.mjs` holds the policy byte for byte with
   the nonce normalised, one 16-byte `script-src` nonce per HTML response,
   a different one each time, and no CSP on a non-HTML response.
4. HTML is `no-cache`; successful/304 versioned assets are immutable for one
   year; other successful/304 assets cache for one hour; API/auth is `no-store`.
   Under `/assets/*` the policy is written by path in `_headers` (`css`, `js`,
   `fonts` immutable; `img`, `data` and the two version tokens one hour),
   because the asset
   layer sees neither the query string nor the status. Three classes therefore
   differ from what the finalizer computed: `/assets/css|js|fonts/*` is
   immutable even without `?v=` (was one hour), `/assets/data/*` is one hour
   even without `?v=` (unversioned JSON such as
   `/assets/data/projects/provenance.json` was the platform default
   `public, max-age=0, must-revalidate`), and `/assets/img/*` is one hour even
   with `?v=` (`atmosphere.svg?v=` was immutable). A missing file under
   `/assets/css|js|fonts/*` is a 404 under that immutable policy;
   `tests/worker-regression.mjs` pins it and DEPLOY.md §9 bumps the version on
   the first forward deploy after a rollback.
5. HTML sends no `Clear-Site-Data`. The one-time `"cache"` repair for the
   2026-07 encoding incident was retired in #116, and
   `tests/worker-regression.mjs` asserts the header is absent. Do not bring it
   back: it empties every returning reader's cache of the immutable assets.
6. Every `/lab/<valid-course-slug>/` receives an apex-domain canonical, exact
   title/description, Open Graph/Twitter fields, visible H1 and module
   outline (four modules for the seven original courses, five for the five
   newer ones, which share the generic Open Graph image), related course links, and one parseable Course + Breadcrumb JSON-LD
   graph. Generic and invalid legacy routes never return an indexable shell.
7. Malformed, oversized, wrongly signed, or expired sessions fail closed as an
   anonymous user and never throw a request-level 500.

Dashboard Transform Rules can override Worker and `_headers` headers after
code runs. A post-deploy header smoke test is mandatory; remove or align stale
dashboard rules if live headers differ from `worker.js` or `_headers`.

## Asset versioning

Two integer tokens version the browser assets. `assets/version.txt` is the
asset version: every local CSS and JavaScript reference in HTML, the course
shell's `data-asset-version` and `ASSET_VERSION` in `shared/flows-pages.js`
carry it as `?v=`. `assets/fonts-version.txt` is the fonts version: every
`@font-face` URL in `base.css` and every font preload in HTML carry it
instead, so an asset bump changes no woff2 URL and a returning visitor keeps
the fonts cached for the year `_headers` promises. Do not copy a current
value of either into documentation or automation.

The fonts token sits beside `assets/version.txt`, not under `assets/fonts/`:
`_headers` makes `/assets/fonts/*` immutable, and a second rule matching the
same path joins its `Cache-Control` onto the first with a comma rather than
replacing it, so a token in that directory would need the detach syntax to
stay revalidatable. `/assets/fonts-version.txt` gets the same one-hour rule as
`/assets/version.txt`, and neither token is fetched by any page.

When any file under `assets/css/`, `assets/js/`, or `assets/data/` changes:

1. increment `assets/version.txt`;
2. update every non-font `/assets/...?v=` reference (CSS and JavaScript, and
   also the image and data references such as `atmosphere.svg?v=` in
   `base.css` and `flows.css`), every `data-asset-version` on the seven Lab
   shells (`lab/course.html`, `lab/review/`, `lab/placement/`,
   `lab/challenge/` and the three `lab/projects/*/` pages), and
   `ASSET_VERSION` in `shared/flows-pages.js`, which
   `tests/flows-features.mjs` holds equal to `assets/version.txt`; running
   `node scripts/bump-assets.mjs` does steps 1 and 2 and is the safe way;
3. run the contract test (`npm run test:contracts`).

`test:contracts` runs `contracts.mjs` and then `lib-contract.mjs`, and
`lib-contract` holds the committed tree to `node scripts/bump-assets.mjs
--check`. That gate is stricter than `contracts.mjs`, which checks only the
CSS and JavaScript references, the fonts and three of the seven shells
(course, review, placement): `--check` also fails on an image or data
`?v=` in any page or sheet that is off the asset version, and on a
`data-asset-version` on `lab/challenge/` or a `lab/projects/*/` page that
is. A hand bump that moves only CSS and JavaScript can therefore pass
`contracts.mjs` and still turn CI red; the failure names each stale file
and reference.

`node scripts/bump-assets.mjs` does steps 1 and 2: it increments the token,
moves every non-font `/assets/...?v=` in the HTML outside `tests/` and `docs/`
and in `assets/css/*.css`, every `data-asset-version` and `ASSET_VERSION`,
and sets every woff2 `?v=` to `assets/fonts-version.txt` (normally a no-op).
It never runs the course generator: a change to a Lab source that
`lab-suite.bundle.js` bundles still needs
`node scripts/generate-course-payloads.mjs`. `--check` changes nothing and
exits non-zero when any reference is off its token or, read with the contract
test's own pattern, carries no `?v=` at all, which is the quick test after a
merge. A bump gives such a reference its token, and refuses, writing nothing,
when the reference runs on past `.css`, `.js` or `.woff2` (a `.json` the
pattern reads as `.js`).

A blanket rewrite of `?v=<old>` to `?v=<new>` also catches the fourteen woff2
references (six `@font-face` URLs in `base.css`, one Google Sans preload in each
of the eight pages that preload it). The Flows pages preload the same file
from `head()` in `shared/flows-pages.js`, whose `FONTS_VERSION` constant
(deliberately not `ASSET_VERSION` and not read through `v()`) is held equal to
`assets/fonts-version.txt` by `tests/flows-features.mjs`; `contracts.mjs` does
not scan that file, so those references are not in the fourteen, and
`bump-assets` never moves the constant. A merge takes such a rewrite from
another branch silently, because this branch's font lines are unchanged.
The contract test fails on the first moved font reference, naming the file
and the expected token. After a bump and after any merge, run
`grep -rn 'woff2?v=' --include=*.html --include=*.css .` from the repository
root and set every hit back to the integer in `assets/fonts-version.txt`;
the contract test's summary line then reports fourteen font references at
that token.

When a font under `assets/fonts/` changes:

1. set `assets/fonts-version.txt` to the new `assets/version.txt` value (the
   `@font-face` URLs change, so `base.css` changes and the asset version
   increments with it);
2. update every woff2 `?v=` in `base.css` and the HTML preloads, and
   `FONTS_VERSION` in `shared/flows-pages.js`;
3. run the contract test.

The fonts token is therefore the asset version at which a font last changed
and never runs ahead of `assets/version.txt`. The contract test compares
changed files under `assets/css|js|data/` with `assets/version.txt` and
changed fonts with `assets/fonts-version.txt`, so a missing bump of either
fails CI.

## Testing and CI

```bash
# Requires Node.js 22.13 or newer.
cd tests
npm ci
npx playwright install chromium
npm test

# From the repository root: bundle/config validation without deployment
./tests/node_modules/.bin/wrangler deploy --dry-run --outdir /tmp/anilkaya-worker-dry-run
```

The suites prove:

- all twelve curricula (four or five modules each), every stage schema, exact generated
  per-course payloads and IDs, deterministic review artefacts, the
  balanced 15-item placement bank and sanitized result contract,
  browser/server mastery-scheduler parity, payload-size budgets, scoring
  manifests, owner-scoped v2 migration/reset behavior, local asset
  existence/versioning, and hardened sessions;
- real Worker-first routing, canonical redirects, all twelve crawlable metadata
  and syllabus variants,
  response-cloned asset byte integrity, conditional caching, security headers,
  JSON API errors, OAuth and POST-only logout behavior, D1 user isolation,
  concurrent progress union, owner-header and same-origin enforcement, mastery
  idempotency, generation-fenced transactional reset, stale-write rejection,
  and exact derived points;
- academy cockpit fold visibility, placement routing, command-center metrics,
  the guided learning paths, search/level/status filters, all five placement and
  Daily Mastery Review formats, single-course payload
  isolation, anonymous and signed-in reset safety, no
  horizontal overflow or browser errors across 320/390/768/1440 widths,
  WCAG-AA faint text, pill geometry, 44×44 primary course targets (including
  range inputs), ≥16 px text inputs, every stage heading outline, rapid
  navigation, preserved unsaved work during sync, splitter migration and
  keyboard persistence, blocked/malformed/quota-limited storage, score
  reconciliation, boot live-region output, grading edge cases, exact rewards,
  and duplicate-award prevention.

Source scans go through `tests/lib/source-scan.mjs`, never a raw read of
`worker.js`: `workerSource()` is the Worker's whole import closure, `slice()`
throws on a missing marker or a cut across a module boundary, `expect()`
takes a `min` of at least 1, and `absent()` requires a positive `anchor` that
must match the same source, so no scan passes on an empty match.

**Fixture policy (the repository is public).** A fixture is invented and says
so, and nothing invented may reach a member. The guard is four independent
layers, each proved by planted wrong builds in `tests/fixture-guard.mjs` and
`tests/flows-fixture-guard-render.mjs`: the pipeline refuses before the network
(`publish()` in `scripts/flows-nightly/store.mjs`: a fixture name, a
`fixture: true` stamp, or any fake having run, unless the ingest host is
loopback or a `.test` name; and a fake vendor base never publishes to a
non-test ingest), the Worker's ingest door answers 422 `fixture_ticker` or
`fixture_payload` for the same, the read routes answer 400 `invalid_ticker`
for a fixture name, and the browser quarantines a page that is sent one. The
only waiver is the request host; no variable switches a guard off. Rules for
what goes into a fixture:

1. An invented ticker is `SY<letter><3 digits>` (`SYN` for screener names,
   `SYL`, `SYS` and `SYW` for live boards, `SYX` for anything else) or
   `GONE<digit>`: `shared/flows-fixture-names.js` is the one definition. Never
   a letters-only word, which is or can become a listing, and never a bare
   prefix rule, which would refuse a real symbol. Letters-only names are
   tolerated only in pure unit tests that never reach publish, ingest or a page.
2. A real symbol appears in a fixture only where the code keys on that name
   (SPY, QQQ, IWM, DIA, the XL* sector ETFs, the focus roster of
   `shared/flows-focus.js`, the Mag 7 in the focus tests). Its figures are
   invented, and the dry run says so: every object payload it writes carries
   `fixture: true`.
3. A fixture token (the namespace above) is written only in `tests/`, `docs/`,
   Markdown, `scripts/flows-nightly/fixtures.mjs`, `scripts/flows-legs/*-fake.mjs`,
   `scripts/flows-legs/fake-vendor.mjs`, `scripts/flows-legs/live-day.mjs`,
   `scripts/render-preview.fixtures.json` and `scripts/eval-garch-tails.mjs`.
   A fake is called outside those files only inside a dry-run branch, and each
   fake taints the process on entry (`scripts/flows-legs/taint.mjs`).
4. No real person's name and no real issuer attached to a real symbol: invent
   both, as `fakePoliticalRaws` does.
5. No vendor row, verbatim or clipped. A fixture is written from the vendor's
   OpenAPI document and `scripts/flows-probe-shapes.json` by a generator it
   names in `source` or `provenance.generator` (see `tests/gen-dossier-fixtures.py`
   and `tests/gen-probe-fixtures.py`). The four older probe-derived fixtures,
   `tests/fixtures-live-probe.json`, `tests/fixtures-flows-legs-probe.json`,
   `tests/fixtures-vol-probe.json` and `tests/fixtures-flows-positioning.json`,
   were regenerated that way on 2026-10-25 by `tests/gen-probe-fixtures.py`
   (invented values and tickers, keys and JSON types checked against
   `scripts/flows-probe-shapes.json`), so `LEGACY` in
   `tests/flows-probe-contract.mjs` is empty; it may never name anything but
   those four, and the suite holds each to its generator, a source that says
   it is not vendor data and the manifest hash. Purging the earlier rows from
   git history is the owner's decision.
6. The Lab teaching datasets (`assets/data/projects/*-synthetic-v1.csv`,
   `synthetic: true` in their provenance) are not tickers and stay.
7. The Flows Vision sample world (calibration, latency and budget figures with
   real symbols) is concept data. `tests/fixture-guard.mjs` fails when one of its
   signature figures appears in a served or Worker file; the latency tab and the
   ticker rebuild that port those boards must compute their figures.
8. A page rendered from the dry emit for a screenshot goes through
   `scripts/render-preview.mjs`, which serves it from a `.test` origin and prints
   a Fixture data ribbon; a screenshot without that ribbon is not evidence of
   what production shows.

The other shared test helpers live beside it, each held by
`tests/lib-contract.mjs` (run after `contracts.mjs` in `test:contracts`):
`tests/lib/browser.mjs` (`launch()` is `chromium.launch()` plus
`executablePath` from `PW_CHROMIUM_PATH` when that variable is set; unset, it
passes the caller's options untouched; a path that is not a file throws; only
`lib-contract` launches through it until the 29 `chromium.launch()` call sites
move over, so the sandbox's browser suites still need `PLAYWRIGHT_BROWSERS_PATH`);
`tests/lib/served-tree.mjs` (`servedFiles()`: the tracked and unignored
untracked files, a symlink to a file counted under its own name because
wrangler's walk follows links and uploads it, a symlink to a directory not;
a symlink to nothing that `.assetsignore` does not cover throws, because
wrangler `fs.stat`s every unignored entry and that rejection fails the whole
asset upload; all of it minus `.assetsignore` and wrangler's own
`/.assetsignore`, `/_redirects`, `/_headers`, matched by git's own gitignore
engine); `tests/lib/cpu-budget.mjs` (the thread CPU clock, the `flows-quant`
reference workload, interleaved subject and reference windows, a budget held
as a ratio to the reference with an absolute floor of the clock's resolution
over a window's runs); `tests/lib/d1-fake.mjs` (the counting D1 fake over
`node:sqlite` that `flows-reads-contract` uses: trips, rows read by query
plan, rows written, and the fail, throw, hang and slow switches). New CPU
ceilings and new in-process D1 suites use these rather than another copy.
`tests/lib/suite-registry.mjs` is the registry's scanner and checker (the import
closure walk, the class rule, the literal-read scan, the glob matcher, `--write`),
held by `run-contract`.

No member name lives in the source: the `FLOWS_CREDENTIALS` secret is the only
roster, `throttleBucket(username, members)` gives a name its own lockout counter
only when the secret lists it, `verifyFlowsSession` refuses a call with no
member map, and `scripts/generate-flows-credentials.mjs --mint` needs `--from`.
Tests take their twelve names from `tests/lib/fixture-roster.mjs`, and
`flows-auth-contract` fails on a roster read in, or a fixture name written as a
literal in, `worker.js`, `shared/`, `scripts/` or `server/`.

GitHub Actions runs these gates on pushes to `main`, on pull requests, by
manual dispatch, and on a weekly schedule (`17 6 * * 1`, Monday 06:17 UTC). It
uses pinned dependencies from `tests/package-lock.json`.

`npm test` is `node run.mjs`, the fail-late runner. It runs every suite
registered in `tests/suites/` (one file per suite), the `fast` suites first and
each group in name order, with `tests/` as the working directory, whatever an earlier suite did; kills a suite at its
`timeoutS`, else at the larger of 120 s and three times its `medianS`; and
exits 1 when any suite failed or timed out, 0 only when all passed, 2 on a
usage or manifest error before anything runs, and 128 plus the signal's
number (130, 143 or 129) when interrupted by SIGINT, SIGTERM or SIGHUP. The
signal is passed to the running suite's process group, which gets two seconds
to clean up before SIGKILL, and the table so far is still printed. A repeat
within 500 ms is the same interrupt (one Ctrl-C reaches the runner from the
terminal and again from npm when the script shell execs it), and only a
signal after that window kills the suite at once. When a suite exits,
whatever is left in its process group is killed. It prints a table
of every suite's result, seconds and assertions, and appends it as Markdown,
with the last 40 lines of each failure, to `$GITHUB_STEP_SUMMARY` when that
is set. **Every suite needs a file `tests/suites/<name>.json`**, one line:
`{"name": "x", "class": "N", "group": "shard", "timing": false, "medianS": 1.2, "shard": 3, "files": ["x.mjs"], "covers": []}`
(name, class `N`, `C` or `W`, `group` `fast` or `shard` (only `contracts` and
`run` are `fast`), `timing`, `medianS`, an optional `timeoutS`, a `shard` pin,
an optional `command`, `files` and `covers`). The runner refuses to start and
exits 2 on a `test:*` script with no file, a file whose `name` is not its own
file name, a suite with a script and a `command`, an empty `command`, and a pin
outside 1 to 6. A suite takes its command from its `test:<name>` script in
`tests/package.json`; a new suite should carry a `command` of its own instead,
so that adding it touches no line of `package.json` either, and a suite without
a script runs alone with `node run.mjs --only x`. A new suite is a new file and
nothing else, so two branches that each add one merge without a textual
conflict (the test builds such a repository and merges it, with the old
single-array `suites.json` as the control that does conflict).

The registry is the single list of what the suites are and what they read:
`files` are the files the suite's script runs (flags skipped), `timing` marks the
suites with an in-process CPU or wall-clock gate (the tag the flake policy
keys on), and `covers` are globs of the repository files the suite reads that
its import closure does not reach (pages, assets, schema, fixtures), which the
planned affected-suite selection joins to the closure. A helper is any other
`tests/*.mjs` or `tests/lib/*.mjs` that a suite's import closure reaches; there
is no list of them to edit. After writing the new file, `node
tests/lib/suite-registry.mjs --write` fills `class`, `group`, `timing` (false),
`files` and `covers` from the tree and never drops a `covers` entry that still
matches a file; without `--write` the same command checks the registry and exits
1 on a problem. `run-contract` holds it: a test file in no suite's `files` that no
suite's import closure reaches, a `class` that is not what the import closure
makes it (`W` if it reaches `tests/worker-server.mjs`, else `C` if it imports
`playwright` outside the optional launcher `tests/lib/browser.mjs`, else `N`), a
`files` list that differs from the script, an unknown `group`, a non-boolean
`timing`, a literal path the suite reads that no `covers` glob names, and a glob
that matches nothing each fail, proved on a miniature repository in a temporary
directory.
`node run.mjs --only a,b` (from `tests/`, names without the `test:` prefix)
runs those suites alone, `--bail` stops at the first failure as the old
chain did, and `--timeout-scale=x` multiplies every timeout on a slow
machine (a timeout past `setTimeout`'s 2^31-1 ms is held there, so a very
large scale switches timeouts off rather than firing them at once).
`--jobs n` (1 to 8; CI passes 2 to every shard) runs up to n suites side by
side: the ordinary suites share the lanes in name order, and the suites that
boot workerd (class `W`) or carry `timing` run afterwards, one at a time, so a
port, a CPU budget or a wall-clock gate never shares the machine. A suite's
output is held and printed whole when it finishes, the table stays in name
order, every limit is one and a half times as long (`PARALLEL_TIMEOUT_FACTOR`),
the slow-suite warning is not printed, and a signal stops every running suite.
The suites of one invocation share one dry-run emit; `nightlyEmit()` takes a
lock beside the directory before it builds, so two suites that start together
build it once.
`--group fast|shard` runs one group, in manifest order. `--shard i/n` runs
the i-th of n shards of the `shard` group. At the CI count (24, `CI_SHARDS` in
`run.mjs`) a suite goes to the shard its own file pins; a suite with no valid
pin is placed after the pinned ones. At any other count nothing is pinned and
every suite is placed. Placement is longest `medianS` first, each suite into
the shard whose wall time it leaves shortest (on a tie the smaller sum of
medians, then the lower shard), the fast suites in no shard and weighed in
none. A shard's wall time is the runner's own schedule (`shardWall`): the
suites that do not run alone go, in manifest order, to whichever of the
`CI_JOBS` (2) lanes frees first, the suites that run alone (a `W` suite, a
`timing` suite) follow one at a time, and 24 s of Chromium install is added
when the shard holds a `C` or `W` suite. Each shard runs in manifest order.
`node run.mjs --repin` rewrites every pin to that packing, one line per file,
and strips the pin from a suite in the `fast` group.
`node run.mjs --medians <dir>` (a directory of CI shard logs, or single files;
repeatable) rewrites each suite's `medianS` to the median of the seconds its
`passed` rows show in the runner's result tables (`tests/lib/ci-medians.mjs`).
A failure, a timeout, a pass on retry and a suite the logs do not hold change
nothing. It changes no pin: repin in a second command.
`--needs-browser` with either prints `true` or `false` (whether the
selection holds a `C` or `W` suite) and runs nothing. An empty shard or
group, a bad `i/n`, an unknown group, and `--only` with `--shard` or
`--group` are usage errors (exit 2) that run nothing. `npm run test:x`
still runs one suite by itself, and `npm test` with no flag still runs the
whole chain.

**Flake policy.** Only a suite tagged `timing` in its `tests/suites/<name>.json` (an
in-process CPU or wall-clock gate; the manifest refuses the tag on any suite that
is not class `N`, so a Chromium or workerd suite is never retried) is run a second
time, and only when `CI` is `true`: locally the first failure is the result. A
timeout is not retried, because a hang is not a flake. A pass on the retry is
green and printed as `FLAKY` in the table, the step summary (with the first
attempt's last lines) and, under GitHub Actions, as a `::warning`; a second
failure is a failure. Every FLAKY outcome is to be answered by an entry in
`tests/quarantine.json`, `{suite, assertion, firstSeen, expires, issue}` with
`expires` at most seven days after `firstSeen`; the run says whether an
unexpired entry exists, and `run-contract` (the `run` suite, in the fast job)
fails the moment any entry is malformed, names a suite that is not tagged
`timing`, or has expired, so a flake is fixed or renewed in a reviewed pull
request (a renewal is a new entry with a new `firstSeen` and issue) inside the
week. The file is empty until a first flake is recorded. A flaky Chromium
interaction suite is fixed in the test: wait for the settled state, never an
intermediate one.

In CI (`.github/workflows/regression.yml`) the chain runs as a `fast` job
(full history and `ASSET_DIFF_BASE`, the Worker dry run, then
`node run.mjs --group fast`, no Chromium), twenty-four `shard` jobs (a matrix of
`--shard 1/24` to `24/24`, each with `--jobs 2`, fail-fast off, a shallow
checkout, Chromium installed only when `--needs-browser` answers `true`), and
`test`, which needs both,
runs `if: always()`, and is green only when the fast job and every shard
succeeded. `test` is the job a ruleset on `main` should require (A-15); as
of 2026-10-05 `main` has no branch protection and no ruleset, so nothing
requires it yet and Workers Builds still deploys `main` on merge.
On a push to `main` a fourth job, `reuse`, runs first (`scripts/ci-reuse.mjs`, read-only
token). The pull-request run's `test` job writes a `tested-tree` commit status on the PR
head, whose description is the git tree of the exact commit `fast` checked out and whose link
is the run. The push run takes the merged PR from the pushed commit, looks for a successful
`tested-tree` status by `github-actions[bot]` naming the pushed tree, and then reads the run
behind it through the Actions API: it must be completed and successful, event
`pull_request`, workflow `.github/workflows/regression.yml`, on that PR head, in this
repository. Only then are `fast` and the shards skipped (`test` requires them skipped),
about 32 runner-minutes saved and push-to-green about two minutes. Any doubt, an API error
included, runs the full gate; the weekly schedule and manual dispatch never reuse. `statuses:
write` belongs to the `test` job alone and `pull-requests: read` to `reuse` alone.

**Adding a suite
means adding `tests/suites/<name>.json` with a `command` and a `shard` pin from 1 to 24 and
running `node run-contract.mjs` from `tests/`; refreshing a `medianS` means
editing that one line, or `node run.mjs --medians <dir of shard logs>` for
all of them.** There is no published table to republish
(`PUBLISHED_SHARDS` is gone). The contract holds each `shard`-group suite to a
pin (`EVERY SUITE OF THE SHARD GROUP PINS ITS SHARD`) and the twenty-four shards to a
balance: the heaviest, counted as its wall time under the two-lane schedule,
within 1.3 times the lightest (`A SHARD FAR OUTSIDE THE TOLERANCE FAILS`, whose
message prints the loads). A suite too long for one shard is split: one file
that takes `--part=i/n`, and one `tests/suites/<name>.json` per part; the
registry check fails when the parts registered for a file are not each of 1/n
to n/n exactly once. Pin a new suite to the lightest shard; when a
refresh or a run of additions pushes the balance past the tolerance, run
`node run.mjs --repin` and commit the changed pins in their own pull request.
Moving CI to another shard count changes `CI_SHARDS` in `run.mjs`, the
workflow's three counts and the pins together, and `--repin` writes the pins.
Client pull requests that bump the asset token are merged in a train: the
integrator merges a batch, resolves any `?v=` and `assets/version.txt`
conflict by taking the base's values, and runs `node scripts/bump-assets.mjs`
and then `--check` once for the batch, not once per rebase. The same train ends
with `node run.mjs --repin` from `tests/` after each merge batch: pins chosen by
branches that were each balanced alone drift apart once their suites meet, and
the contract's balance line is where that shows.

### Which suites need the dev server, and which do not

Some suites boot workerd (`wrangler dev`, through `tests/worker-server.mjs`)
and some only need Node and Playwright. It is worth knowing which is which
BEFORE deciding what can be run before a push.

**In the agent sandbox, run the server suites with `FLOWS_TEST_SANDBOX=1`.**

```bash
cd tests && FLOWS_TEST_SANDBOX=1 node flows-worker-contract.mjs
```

With it set, `startWorker()` copies the regular files Git sees in the working
tree (`git ls-files --cached --others --exclude-standard`, skipping dot
directories) into a temporary directory and runs `wrangler dev` there. It also
sets `CLOUDFLARE_CF_FETCH_ENABLED=false` and `WRANGLER_SEND_METRICS=false`.
`HTTPS_PROXY` stays set and TLS verification stays on. CI leaves the variable
unset and runs exactly as before. Measured on 2026-09-23 with it set:
`flows-watch-render` passed in 12 seconds and `flows-worker-contract` in two to
five minutes, depending on load. Without it, under the same conditions, the
first suite was still silent when `timeout` killed it at 200 seconds.

The hang was never the network. `wrangler dev` watches its assets directory,
which is the repository root, with a watcher that follows symlinks, and no CLI
flag turns that watcher off. The sandbox tree is full of symlink loops:
`tests/node_modules/node_modules` points at its own parent, each worktree's
`tests/node_modules` is a symlink into that loop, and the main checkout holds
dozens of worktrees under `.claude/worktrees/`. The crawl consumed 4.3 GB of
memory in 80 seconds, and one run hit the 8 GB heap limit and ran out of
memory after seven minutes. That starves the reload: `reloadComplete` never
arrives, the ProxyWorker stays paused, and the port accepts connections
without answering. The `Request.cf` fetch through the proxy fails in under
three seconds and does not cause the hang. The copy contains no symlinks, so
the watcher has nothing to follow. Without the variable, a worktree with a
single symlinked `node_modules` often boots after all, because the loop
reaches `ELOOP` and the watcher disables itself. That made the failure look
intermittent.

**This list is measured, not inferred.** Grepping for `workerd` misclassifies
in both directions: `contracts.mjs` and `flows-weight.mjs` merely mention the
string and run fine, and a suite can need a server without naming it. Each
entry below was run and timed.

<!-- gen:suites-local -->
`tests/suites/` registers 468 suites: 367 that need only Node (N), 90 that also
need Playwright's Chromium (C) and 11 that boot workerd (W). The class is derived from
each suite's import closure, so this list cannot drift from it. A name is the
`test:<name>` script in `tests/package.json`: run one with `npm run test:<name>` or
`node run.mjs --only <name>` from `tests/`.

Confirmed to run with no server and no browser (N):

```
contracts                 run                       academy                   approval-frames
architecture              ci-affected               docs                      fixture-guard
flows                     flows-about-art           flows-ahead               flows-ai-broker
flows-ai-meter            flows-ai-salvage          flows-alert-grid          flows-alerts
flows-alone               flows-analogue            flows-ask                 flows-ask-chance
flows-ask-follow          flows-ask-read            flows-ask-steps           flows-ask-tools
flows-ask-views           flows-atlas               flows-attrib              flows-bar-render-a
flows-bar-render-b        flows-bar-render-c        flows-bar-render-d        flows-bar-render-e
flows-bar-render-f        flows-bar-row-render-a    flows-bar-row-render-b    flows-bars
flows-bars-chart          flows-bars-ind            flows-basis               flows-bench
flows-boards              flows-boards-render       flows-book-doc            flows-book-face
flows-book-parse          flows-book-sim            flows-book-value          flows-brief
flows-calendar            flows-calibration         flows-cap-tide            flows-card-pack
flows-chain-panels        flows-changes             flows-closes              flows-codes
flows-contracts           flows-conviction          flows-copy-lint           flows-coverage
flows-curve               flows-curve-nightly       flows-curve-readers       flows-d1-budget
flows-data-fixes          flows-day-story           flows-days-render         flows-decide
flows-decisions-closed    flows-deepen              flows-defer-render        flows-define
flows-desk-audit          flows-desk-calls          flows-desk-sc             flows-dispatch-check
flows-dispersion          flows-door                flows-door-v2             flows-dossier
flows-dossier-reads       flows-dupire              flows-early-render        flows-engine-budget
flows-er-leaves           flows-er-nightly          flows-er-route            flows-er-rt
flows-er-switch           flows-essvi               flows-events              flows-events-render
flows-evt                 flows-exercise            flows-fact-ids            flows-fall-day
flows-fall-debrief        flows-fall-note           flows-fall-out            flows-feed-catalog
flows-feed-spec-refresh   flows-field-layout        flows-field-map           flows-field-model
flows-field-read          flows-field-render        flows-field-render-b      flows-field-render-c
flows-field-render-d      flows-field-render-e      flows-film                flows-fin-render
flows-floor-funds         flows-floor-funds-live    flows-flow-below-render   flows-flow-registry
flows-flowlab             flows-flowlab-nightly     flows-flowlab-onescreen   flows-flowlab-render
flows-focus-ring-render   flows-focus-ring-sweep    flows-forward             flows-forward-lab
flows-freshness           flows-g2                  flows-garch               flows-gate
flows-gate-render         flows-glass-render        flows-guard-lexicon       flows-headline-mark
flows-home-below-render   flows-home-bento-render   flows-home-net-render     flows-home-news-render
flows-home-onescreen      flows-home-reporting-render flows-horizon             flows-horizon-lint
flows-identity            flows-judge               flows-judge-client        flows-judge-render
flows-judge-render-b      flows-judge-render-c      flows-judge-worker        flows-lab-scene
flows-lean                flows-ledger              flows-ledger-book         flows-ledger-live
flows-ledger-live-plants-a flows-ledger-live-plants-b flows-ledger-live-render  flows-ledger-live-render-b
flows-legs                flows-light               flows-live                flows-lsv
flows-lux                 flows-lux-home            flows-lux-home-render     flows-lux-home-render-b
flows-lux-home-render-c   flows-lux-name            flows-lux-name-render     flows-lux-table
flows-macro               flows-macro-render        flows-market              flows-market-render
flows-market-views        flows-member-export       flows-member-mutants      flows-member-onescreen
flows-member-render       flows-member-shell        flows-member-since        flows-member-state
flows-member-worker       flows-meter-worker        flows-mint                flows-minute
flows-minute-render       flows-moves-own-render    flows-moves-render        flows-moves-render-b
flows-moves-render-c      flows-moves-sig           flows-names-render        flows-net-map-render
flows-neuron              flows-neuron-night        flows-neuron-now          flows-neuron-screen
flows-news                flows-night-render        flows-nn-render           flows-now-render
flows-odds                flows-odds-draw           flows-odds-draw-b         flows-odds-log
flows-odds-render         flows-odds-render-b       flows-optics              flows-oracle
flows-oracle-core         flows-oracle-fall-render  flows-oracle-home-render  flows-oracle-live
flows-oracle-render       flows-oracle-restore-render flows-overlay             flows-payload-shape
flows-payoffs             flows-permits             flows-pipeline-chaos      flows-pipeline-mutants
flows-plain-names         flows-plan-facts          flows-political           flows-political-render
flows-political-trail     flows-popout-render       flows-pos-leaves          flows-pos-nightly
flows-pos-plan            flows-pos-render          flows-pos-route           flows-pos-switch
flows-positioning         flows-preclose            flows-premium-rank        flows-private-render
flows-probe               flows-public              flows-pulse               flows-push
flows-quant               flows-quant-audit         flows-quant-card          flows-quant-qp
flows-quant-view          flows-reaction            flows-read-failures       flows-readers
flows-reading             flows-reading-slots       flows-reading-terminal    flows-reading-truth
flows-reading-worker      flows-reads               flows-ready               flows-rebuild
flows-record              flows-registry-contract   flows-relations           flows-release
flows-reports             flows-rotation            flows-rotation-flow       flows-rotation-render
flows-round               flows-rt                  flows-rt-fall             flows-rt-gamma
flows-rt-netflow          flows-rt-prints           flows-scores              flows-screen
flows-screen-night        flows-screen-page-a       flows-screen-page-b       flows-screen-page-c
flows-screen-query        flows-screen-source       flows-second-read         flows-sfc
flows-sfc-render          flows-sfc-route           flows-sfc-view            flows-sheets
flows-sheets-render       flows-sides               flows-sign                flows-sky
flows-smile-floor         flows-snow                flows-snow-render         flows-speculate
flows-starts              flows-stats               flows-stock               flows-strategy-render-a
flows-strategy-render-b   flows-strategy-render-c   flows-sweep               flows-tape-stats
flows-targets             flows-tide-daily          flows-tide-later-render   flows-time
flows-transport           flows-truth               flows-universe            flows-unusual
flows-variation           flows-vendor-budget       flows-vendor-extras       flows-verdict
flows-view-kit            flows-view-render-a       flows-view-render-b       flows-view-render-c
flows-view-render-d       flows-vol                 flows-voldesk             flows-volmap
flows-warnings            flows-weight              flows-whiskers-render     flows-why-render
flows-write-batch         flows-ws-probe            lab-write                 launch-readiness
mark                      markets                   mastery                   math-browser
math-darkpool             math-dealer               math-duplicates           math-flow
math-format               math-print                math-short                math-sigma
math-site                 math-time                 math-units                math-vol
pipeline                  route-matrix              server-ai                 server-book
server-desk               server-desk-sc            server-field              server-flowlab
server-identity           server-ingest             server-judge              server-kernel
server-log                server-macro              server-odds               server-ops
server-oracle             server-pages              server-quotes             server-router
server-rt                 server-voldesk            staging
```

Confirmed to run with no server but with Chromium (C; set `PLAYWRIGHT_BROWSERS_PATH`):

```
dev-tools                 flows-asset-render        flows-bar-views-render    flows-bars-render
flows-book-render-a       flows-book-render-b       flows-book-render-c       flows-book-render-d
flows-book-render-e       flows-book-render-f       flows-book-render-g       flows-brand-render
flows-chart-kernel        flows-deadline-render     flows-defaults-render     flows-define-pages
flows-design2-render      flows-desk-audit-render   flows-desk-calls-render   flows-desk-client
flows-desk-onescreen      flows-desk-ratio          flows-desk-scene          flows-desk-wiring
flows-export              flows-fall-past-render    flows-fall-repeat         flows-fixture-guard-render
flows-flow-net-render     flows-focus-keep-render   flows-focus-resize-sweep-a flows-focus-resize-sweep-b
flows-glance-frame-render flows-glance-live-render  flows-glance-render       flows-ground-render
flows-index               flows-kit                 flows-layout-sweep        flows-layout-sweep-b
flows-link                flows-movelab-render      flows-moves0              flows-net-render
flows-optics-render       flows-orb-clear-render-a  flows-orb-clear-render-b  flows-orb-clear-render-c
flows-orb-clear-render-d  flows-pages-render        flows-preclose-cards-a    flows-preclose-cards-b
flows-preclose-cards-c    flows-push-render         flows-readers-render      flows-reading-render
flows-render              flows-response-render     flows-rim-render          flows-rt-client
flows-screen-plants-a     flows-screen-plants-b     flows-screen-plants-c     flows-screen-plants-d
flows-screen-plants-e     flows-screen-render-a     flows-screen-render-b     flows-screen-render-c
flows-sfc-firstpaint      flows-shell-render-a      flows-shell-render-b      flows-shell-render-c
flows-shell-render-d      flows-side-keep-render    flows-status-render       flows-strip
flows-surface-render      flows-tap-render          flows-ticker              flows-ticker-age-render
flows-ticker-firstpaint-render flows-volmap-render       flows-waterfall-render-a  flows-waterfall-render-b
flows-waterfall-render-c  flows-wide-render         landing-motion            market-ticker
placement                 site-ground-render
```
<!-- /gen:suites-local -->

`placement-contract` needs Playwright's Chromium but no workerd: it serves the repository's
static files from its own `http.createServer` on loopback. Run it with
`PLAYWRIGHT_BROWSERS_PATH` set like the other browser suites.

`flows-pages-render` needs Chromium and no server, about 150 s (set `PLAYWRIGHT_BROWSERS_PATH`):
it runs the pipeline dry run once for its emit and renders every page function three times.

`market-ticker-render` needs Playwright's Chromium but no server: it serves the
landing script and a snapshot from `page.route` on a fake origin and fixes
`Date.now` in the page. Run it with `PLAYWRIGHT_BROWSERS_PATH` set like the
other browser suites.

`landing-motion` needs Chromium and no server either: it serves the real
`index.html` and its assets from disk through `page.route` and a stubbed
`/api/markets`. It traces the page under reduced motion and counts
`FireAnimationFrame` events (none after the first second, none after a
resize), checks the still frame is drawn and redrawn on resize, counts its
draws through a served copy of `particles.js` (one at load, one per viewport
change, a synthetic `contextrestored` at DPR 2 redrawn into every quadrant),
compares its brightness with a 40-pass settled reference and a single pass
served the same way, and drives the marquee's Pause button by keyboard and
mouse, waiting on each animation's `ready` and polling `currentTime` rather
than sleeping a fixed time. The held-refresh block installs `page.clock`,
serves an empty `particles.js` and three distinct snapshots, and runs once
with motion and once under reduced motion. Measured on 2026-10-05: about 35 s,
116 assertions, at a load average of about 5 (48 s at a load average of 15).

`flows-index-render` needs Chromium and no server, and `flows-public` neither: the first serves the real page HTML and
assets from `page.route` with every script but `flows-index.js` stubbed to nothing, the second imports `worker.js` into
Node with a bare `ASSETS` stub (the front door touches no binding). Set `PLAYWRIGHT_BROWSERS_PATH` for the first.

`flows-chart-kernel` needs Chromium and no server: it serves the chart scripts from disk through `page.route` on a fake origin and runs about 12 s. `flows-kit-render` needs Chromium and no server: it serves `base.css` and `flows.css` from disk through `page.route` and renders the design-system kit from markup the test holds, so it runs in a few seconds and fails on a token, a state or a hit area before any page adopts it.

`flows-desk-client` needs Chromium and no server either: `tests/desk-fixtures.mjs` serves the
assets from disk and the chain payloads from `page.route`, so the Premium desk runs against
fixtures built to the chain payload contract rather than against workerd. Its Node half runs
`assets/js/flows-desk.js` in a `vm` with no `document`, which is the only context that exposes
the desk's pure functions as `__FlowsDeskTest`. `flows-desk-wiring` is the same shape (Chromium, `page.route`,
no server); measured on 2026-09-30 at about 12 s, against 31 s for `flows-desk-client`.

`academy-contract` builds its three schema databases over `node:sqlite`, so it
needs Node 22.13 or newer and runs under `--disable-warning=ExperimentalWarning`
like the reads suite; measured on 2026-10-05 at under 1 s with no server. Its
DDL scan matches `CREATE` and `DROP` of a table, index, trigger or view in any
case and with any whitespace between the words, and a `CREATE` that is not
inside an evaluated top-level constant, or any `DROP` at all, fails it.

`flows-neuron-screen` was measured on 2026-09-30: 0.3 s with no server and 18,474 assertions. It runs
`screenReading` alone: the sign and size of book gamma worked by hand against the implied daily move, each
threshold from both sides, every input null or unpublished, 27 synthetic states compared with `regimeState`,
the vendor's own NVDA row through `buildUniverse` and the reading, and every sentence of 147 readings through
the ask guard with modals on. `flows-reads-contract` shifts the clock (`shiftClock`) to 2026-09-25 13:00 UTC for
the blocks that read a card dated 2026-09-24, because a card two sessions behind the real date is now tier
`expired`; a new fixture with a fixed session needs the same.

`lib-contract` was measured on 2026-10-05: about 3 s with no server and 257 checks (258 with
`PW_CHROMIUM_PATH` set, which adds a real launch; in this sandbox it is
`/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell`, and CI leaves it unset). It builds a
throwaway git repository for the served-tree semantics, drives the CPU budget on an injected clock, and runs
`scripts/bump-assets.mjs` on a copy of the pages and sheets it lists from Git without the tool. It reads no
history, so no diff against a base can turn it red, but it does constrain the tree: it fails when the committed
pages and sheets do not pass `bump-assets --check` (see "Asset versioning"), and when an unignored symlink to
nothing would fail the asset upload. It needs Node 22.13 or newer for `node:sqlite`.

`flows-neuron` was measured on 2026-10-05: about 4 s with no server and about 750 assertions. Its last blocks drive
`worker.js` through the dossier harness's counting D1 over `node:sqlite` (the kept Neuron output, its re-vet
against a new card, the board summary's `gen:board` row, and the real `scheduled()` board firing with a fallback
configured, which asks the primary alone: a thrown primary, a billed empty or cut reply on the same facts, and a
moved brief with the live overlay off and on), so it needs Node 22.13 or newer and runs under
`--disable-warning=ExperimentalWarning` like the reads suite.

`flows-dossier-contract` was measured on 2026-10-03: 11 s with no server and 14,249 assertions. It builds
every packet from the nightly payload fixtures and from `tests/fixtures-dossier-vendor.json`, proves with a
recording `Proxy` that each reducer reads only the fields `DOSSIER_READS` names and the probe list holds
(a `WIRE_RENAMES` spec name is read as a fallback and the strict list holds its wire name instead),
fuzzes the sanitiser with instruction, markup, URL, bidi, role-marker and obfuscated text, runs the renderer to
every budget from 400 to 12,000 tokens, and checks the fingerprint over 120 random price levels.
`flows-dossier-reads` was measured the same day: 4.4 s and 232 checks; on 2026-10-05, with the 5 s source held through the summary route, about 12 s and 241 checks. It imports `worker.js` into Node with the
counting D1 fake over `node:sqlite` (Node 22.13 or newer, run under `--disable-warning=ExperimentalWarning`) and
a stubbed vendor at `https://uw.test`, and asserts round trips, rows read cold and warm, vendor calls (eight cold
for a carded name, nine for a universe-only name with four queued), parallelism, the deadline and `pending`, the
single flight, the limiter's refusal, plan refusals cached, the 30-second copy and CPU as a ratio to the summary
route on the same fake. A fixture-dated suite there shifts the clock with `shiftClock`; it awaits `ctx.waitUntil`
before it clears the Cache fake, because the 30-second copy is written in the background.

`flows-reading` was measured on 2026-10-03: 2.8 s, 1,528 checks, no server. Its tag block holds every threshold
from both sides on the archetype dossiers (and the grade gate and the packet-status gate), the fallback is run
through the same checks as a model's wording, and some thirty adversarial replies go through `vetReading`:
invented figures, a difference of two cited figures, a forecast word of each kind, an invented customer, product
and symbol, an instruction obeyed from a poisoned description and headline, a cite to a pending, unseen or
unknown id, a tag not held, quote stuffing, oversize output, fenced JSON, prose, a dealer statement without the
convention and markup of every kind, then a 3,000-reply fuzz. Reading CPU on the momentum dossier: tags 0.1 ms,
fallback and shape 0.2 ms, prompt 0.5 ms, vet 1.7 ms.
`flows-reading-worker` was measured the same day: 5.9 s, 179 checks, no workerd (the dossier harness's counting D1
over `node:sqlite`, a scripted AI binding, Node 22.13 or newer, `--disable-warning=ExperimentalWarning`). It drives
`worker.js`: cold, hit, floor, fingerprint, refusal and cooldown, budget refusal, single flight, another isolate's
marker, kill switch, no model, store fault, the additive field, and the Ask box; it prints the CPU of a summary
call on the fake (stored reading 2.0 ms, none stored 4.6 ms, the dossier route from its copy 1.9 ms).
`flows-reading-render` needs Chromium and no server (set `PLAYWRIGHT_BROWSERS_PATH`): about 9 s, 63 checks, against
a fixture card and `page.route` stubs of the summary. It checks chips, labels, the three states, polling, no markup
from model text, keyboard focus and no horizontal scroll at 320, 390 and 1280.
`flows-ai-salvage` was measured on 2026-10-11: about 6 s with no server and 27,196 assertions, most of them cut offsets. The
scan of a reply cut at 3,000 characters costs 0.02 ms of CPU (a salvage with the vet, 1.3 ms, the vet being the cost); it needs no
Node floor beyond the suite's own. A reply whose text is malformed rather than cut (a token that is not JSON) keeps nothing, as
`parseReading` finds it, and the scan records the offset where the grammar broke (`malformedAt`).
`flows-reads-contract` runs the Neuron's own assertions with `FLOWS_READ_MODE=off` and filters the dossier's trips
out of them; a final block prices the reading: a summary hit reads 4 rows (the Neuron's card, its row and its claim row, and the reading's one), a miss 20 before the response and 32 with the background generation (the fake counts some of the background spend reads before the response; structurally a miss reads two rows more than before the claim rows, `gen:ticker:<T>` and `gen:read:<T>`, and no extra sequential trip).

`flows-starts-contract` was measured on 2026-09-29: about 4 s with no server. It
spawns the pipeline a handful of times as a child process, against loopback HTTP
servers standing in for the vendor and for GitHub's API, and runs everything else on
a virtual clock.

`flows-reads-contract` was measured on 2026-09-28: about 20 s with no server,
of which three blocks wait out the flights' deadlines (2 s for the schema
bootstrap and its 1.5 s retry, 12 s for the market snapshot's refresh); on
2026-09-30, with the rows-read ceilings and the last-good copy, 33 s of wall
time and about 1 s of CPU.
It imports `worker.js` into Node with a counting fake of the D1 binding over
`node:sqlite` (one trip per `first`, `all`, `run` or `batch`) and asserts how
many cross-region round trips each Flows read route costs, cold and warm.
`node:sqlite` loads without a flag only from Node 22.13.0, so
`tests/package.json` sets `engines.node` to `>=22.13`; on 22.5 through 22.12
the suite fails to import with `No such built-in module: node:sqlite`. The
suite runs under `--disable-warning=ExperimentalWarning`, which on 22.22.2
silences the SQLite notice and nothing else; the blanket `--no-warnings` would
also hide a deprecation raised by `worker.js` under Node.

`flows-verdict-contract` was measured on 2026-09-30: 15 s with no server, and
about 800 checks. It drives the real `rthTick` over a `node:sqlite` database
with the real schema, one Tier 1 tick per five-minute mark for a session, so it
needs Node 22.13 or newer like the ledger and reads suites.

`flows-ledger-contract` was measured on 2026-09-29: under one second with no
server. It drives the ledger's SQL and the real Tier 1, focus and heartbeat
functions over a `node:sqlite` binding, so it needs Node 22.13 or newer and
runs under `--disable-warning=ExperimentalWarning` like the reads suite.

`flows-readers-contract` was measured on 2026-09-30: under 1 s with no server,
on the same counting D1 fake and `node:sqlite` as `flows-reads-contract`, so it
takes the same Node floor. `flows-readers-render` about 10 s: Chromium against
stubbed `/api/flows/*` routes, a fake clock and `page.clock.runFor`, no workerd.

`flows-pipeline-contract` was measured on 2026-09-24: 123 s with no server (192 s
as the CI median in `tests/suites/`). It
was on neither list, so a source scan in it (every ingest call site must
`await ingestHeaders(`) went unrun until CI caught it.

`flows-quant` was measured on 2026-09-23: about 5 s with no server (8 s at a
load average of 4.6 on 4 cores). It spawns itself once more, as a fresh
process, to time the Worker path of the options engine (one 400-quote expiry
fitted and 24 structures priced) in a clean heap; that child is part of the
total. The child reads the main thread's own CPU clock
(`process.threadCpuUsage()`, wall clock only where it is missing), because
CPU time is what the Workers limit meters and a loaded machine inflates wall
time several-fold. That clock ticks at the kernel's resolution (4 ms in the
sandbox), so runs are timed in windows of five and the budget is read from
the window means. The child warms the engine first, so it does not measure a
cold isolate's first requests. Since 2026-09-30 it also times a fixed
reference workload in the same windows, and the budget is held as a ratio to
its median (worst case under 1.2, costliest window under 2.0): the absolute
median moved from 4.6 to 6.4 ms between runs of the same code on a shared
machine while the ratio held.
`flows-quant-audit` was measured on 2026-09-30: under 6 s with no server. It
builds three GARCH laws through the pipeline's 32,768-path draws and runs a
1.5M-draw JavaScript reference for the earnings overlay.
`flows-truth` was measured on 2026-10-11: 30 to 45 s on a machine at a load average of 9 (the kill matrix is a quarter of
it), 708 assertions, no server and no D1 fake. It loads the real `shared/flows-garch.js`, and its one socket block opens a
loopback listener on an ephemeral port that speaks the WebSocket protocol by hand; nothing in it calls the network.
`flows-alert-grid` was measured on 2026-10-11: about 120 s with no server on a machine at a load average of 3, 999
assertions, of which the kill matrix of five planted wrong builds is 45 s. It prints the covered and report-only cells,
the J x D power table for both constructions (sixty-minute rows included), the challenger arm, the macro-day stress cell
and the registered rule's choice with its margin. The exact world's 0.02 bar is held on a registered seed (a calibrated
rule fails it on about one seed in three); FLOWS_TRUTH_DEEP=1 runs 670 names on fresh seeds in roughly an hour and tests
it as q over H_N plus three standard errors. The detectors share one null-cell bank with the suite, so a wrong build that
touches only the table builder would not be seen by them.
`flows-rt-contract` was measured on 2026-10-11: about 32 s with no server, 1,288
assertions, on a machine shared with other suites. Its roster-read block drives
the hub on the fake clock through a D1 that hangs once and recovers within 35 s,
that hangs twice with no stacked 3 s timers and reads at least 30 s apart, that
never answers (the 25 base names are kept), and a hung five-minute refresh that
keeps the full roster. It drives the real hub on a
fake clock and fake sockets against a stub vendor, loads `Pulse` with a fake
`ctx`, runs the roster SQL over `node:sqlite` (so it needs Node 22.13 and runs
under `--disable-warning=ExperimentalWarning`), and prints the CPU per poll and
the bytes per frame it measured: on a 157-name roster with every row changing,
px costs about 3 ms of CPU a poll and 31.7 KB a frame, fl 0.3 ms, gx 0.7 ms,
mk 0.3 ms, nw 0.5 ms; a px snapshot is 32 KB, an fl snapshot 81 KB.
`flows-rt-server` boots workerd five times (the rail, a Saturday, the same Saturday
at production cadence for 75 s with a silent socket to prove the object keeps one
`ep` and sends no `ctl.resync`, the switch off, production cadence) with persisted Durable Object storage, because raw workerd
with in-memory Durable Object storage crashes when an alarm fires; the first
three run at `FLOWS_RT_SCALE=0.2`, the last at real cadence and takes a minute
of wall time by itself. It needs `FLOWS_TEST_SANDBOX=1` in the sandbox and was
measured on 2026-10-03 at 151 s with 158 assertions. It also prints the vendor
calls a minute at real cadence for one socket on all five topics with one focus
ticker (px 12, fl 12, gx 4, mk 6, nw 2 on 2026-10-10; mk was 12 at a 10 s
cadence and gx 59 before it read focus tickers only) and the alert-to-client
latency it saw (p50 2.1 s, p95 4.6 s over 40 alerts). Its first boot also opens
the upgrade by hand, with and without an offer of `permessage-deflate`, reads the
101's `Sec-WebSocket-Extensions` and parses each frame off the socket with
`tests/lib/ws-wire.mjs`: on local workerd the offer is accepted and the payload
travels at 0.15 of its JSON size (215 assertions on 2026-10-10).
`flows-rt-client` needs Chromium and no server: `page.routeWebSocket` plays the
hub for the stub tests, and for the integration block it bridges the page's
socket to a real `RtHub` driven by `rt-fixtures.mjs` on a virtual clock. It was
measured on 2026-10-03 at about 80 s with 260 checks, most of it real waiting
while the paused fake clock is stepped (`page.clock.pauseAt`, because an
installed clock otherwise keeps running in real time and fires the timers under
test early). Set `RT_ONLY` to a regular expression of section names (`merge`,
`gap`, `bye`, `backoff`, `poll`, `hub`, `board`, `home`, `unusual`, `market`,
`ticker`, ...) to run part of it; `RT_ONLY=measure` runs the measurement block
alone on the real clock and prints the numbers DEPLOY.md 10.5n quotes.
`flows-net-render` needs Chromium and no server (set `PLAYWRIGHT_BROWSERS_PATH`);
it is registered in `tests/suites/flows-net-render.json` as class `C`. It serves `unusualPage` itself, the assets from disk and the alerts, the universe
and every other `/api/flows/*` route from `page.route`, and closes the rail's
socket with 4011. It was measured on 2026-10-05 at about 75 s with 164 checks (load average 7.5);
the 3D version on 2026-10-10 at 115 s with 13,483 checks (load average 2), most of it
real waiting for glides, inertia and recentring and the label check at six camera angles per width
and output. The test hooks on the mounted net are `camera()`, `orbit(yaw, pitch)` (degrees, as a
drag would set them, painted at once), `recentre()`, `paints()` (one traced frame of the painter's
sequence), `labels()` (each with the pitch its displacement is judged against), `fits(yaw, pitch)`
(whether an arrangement fits there, the camera left where it was) and `node(id)`. It
prints two CPU figures: the median animation frame on the page, and a
synchronous loop of 240 frames (`FlowsUI.net.of(el).measure(240)`) at 360 edges
and 400 pulses. The loop is the steadier figure on a loaded machine, where
headless Chromium may run only a few animation frames a second; the suite holds
its median under 4 ms, a guard rather than the 2 ms target the module was built to.
`flows-quant-card` was measured the same day: under 2 s with no server. It
rebuilds the `FlowsQuant` bundle in memory and fails when the committed file
differs, then runs the bundle in a bare `vm` context against the modules.
`run-contract` (the `run` suite) was measured on 2026-10-05: 15 to 21 s (about 45 s on a loaded 4-core machine, with the scratch merge) with no
server and 379 assertions (about 550 since the suite registry became a directory),
almost all of it waiting out the fixtures' timeouts
and kill graces. It checks `tests/suites/` against `package.json`, the pins and
the shard balance, merges two branches that each add a suite in a scratch
repository, then
spawns `run.mjs` against fixture suites in a temporary directory: a failure, a
hang that ignores SIGTERM, a flaky suite, a detached process that holds a
suite's output open past its timeout, 3 MiB on one unterminated line, 80 wide
failures under the step-summary limit, a ✓ split across the 64 KiB pipe chunk,
a child left in a suite's group after the suite exits 0 and after it leaves on
SIGTERM, a timeout scale past `setTimeout`'s range, and the runner itself sent
SIGTERM, SIGINT, SIGHUP, two SIGINTs 5 ms apart and a second SIGINT 800 ms
later mid-suite. Its process checks read `/proc` where it exists and `ps`
elsewhere, so it runs on macOS too.

<!-- gen:suites-server -->
Confirmed to need one (W; set `FLOWS_TEST_SANDBOX=1` in the agent sandbox):

```
browser                   flows-chain               flows-desk                flows-legacy
flows-motion              flows-overview            flows-rt-server           flows-sections
flows-strategy            flows-worker              worker
```
<!-- /gen:suites-server -->

`flows-strategy` was measured on 2026-09-23 at 13 s with `FLOWS_TEST_SANDBOX=1`
(CI median 22 s); it boots workerd for the strategy page and its `engine=1`
route. `flows-unusual-contract` was measured on 2026-09-24 at 80 to 92 s with
`FLOWS_TEST_SANDBOX=1`; it boots workerd through `startWorker`. `browser` is
`npm run test:browser` (`regression.mjs`: Chromium against `startWorker()`).

`flows-motion` was in NEITHER list until 2026-09-13 and was measured then: it
boots workerd, so without `FLOWS_TEST_SANDBOX=1` it hangs in this sandbox
until the timeout kills it. That matters beyond the bookkeeping — a suite
that HANGS reports as a failure to any runner that wraps
it in `timeout`, so an unmeasured suite can be mistaken for a real assertion
failure and sent chasing a defect that does not exist. If a suite produces no
output and dies at the timeout, confirm that it ran with
`FLOWS_TEST_SANDBOX=1` before reading it as red.
Anything not named in either list has not been measured — run it and find
out rather than assuming.

**Why this section exists.** `flows-card-render` was filed as needing a
server. It does not — it renders through `page.setContent` and finished in
nine seconds when measured locally (`tests/suites/` holds the CI median). Because it was skipped locally it went unrun for a whole
branch, and it then found three real defects at once: a drawer count left
behind by a new panel, a chart shipping `preserveAspectRatio="none"` so its
bar heights meant nothing, and an SVG label clipped off its own canvas by
the switch to Inter. All three were invisible to every check that WAS being
run, and all three cost a CI round trip each.

**Ordering matters less than it did.** Until 2026-10-05 `npm test` was one
chain of `&&` links that stopped at the first failure, so a suite near the
front hid every suite behind it, and a count or a threshold in a late suite
could be stale for a long time and say nothing. The runner now attempts every
suite and reports every failure of a run in its table, so read the whole table,
not the first red row. Under `--bail` the old masking returns: a suite after
the first failure is listed as not run, which says nothing about it.

## Local development

For production-equivalent routing and API behavior:

```bash
cd tests && npm ci && cd ..
./tests/node_modules/.bin/wrangler d1 execute iewt --local --file schema.sql
./tests/node_modules/.bin/wrangler dev --local
```

Put local-only OAuth values in `.dev.vars` (git-ignored). A plain
`python3 -m http.server` can preview individual static files, but it does not
implement canonical extensionless routing, Worker headers, auth, API, D1, or
HTML rewriting and is therefore not a complete test environment.

## Commentary

Source files carry no comments: JavaScript, CSS, HTML, SQL, YAML, TOML,
Python and the ignore files are code only. The reasoning behind a threshold, a
ceiling or a rule lives in the commit that set it (`git log -p` on the line)
and in `docs/`, never inline. Do not add comments, banners or doc blocks;
write the argument in the commit message. Generated files
(`assets/js/lab-suite.bundle.js`, `assets/js/review-catalog.js`,
`assets/js/stage-catalog.js`, `shared/review-manifest.js`,
`shared/stage-manifest.js`, `shared/skill-manifest.js`,
`shared/course-points.js`, `shared/course-seo.js`) are written by
`scripts/generate-course-payloads.mjs` without banners; edit the generator,
not its output. `docs/index.md` and the marked sections of this file are
written by `scripts/gen-docs.mjs` the same way. `assets/js/flows-quant.bundle.js` is generated the same way by
`scripts/build-flows-quant-bundle.mjs` (esbuild from the pinned
`tests/node_modules`, tree-shaken from `shared/flows-quant-browser.js`), and so
is `assets/js/flows-quant-read.bundle.js`, tree-shaken from
`shared/flows-quant-read.js`: the smile and law readers alone, for the ticker
dossier, which draws what the Worker priced and re-prices nothing. Run the
script after any change to a `shared/flows-quant-*` module the browser reaches;
it writes both, and never edit either bundle by hand. `scripts/strip-comments.mjs` is now a no-op on
this tree and stays only because a Workers Builds build command may still
invoke it; it can be retired once that dashboard field is confirmed clear.

## Design and accessibility invariants

- JavaScript remains IIFE-based and framework-free; production globals are
  deliberate:<!-- gen:globals -->
  `Lab`, `Auth`, `Gamify`, `FX`, `IEWTStorage`, `MasteryScheduler`,
  `REVIEW_ITEMS`, `TOPIC_META`, `TOPIC_BY_ID`, `COURSE_STAGE_POINTS`,
  `LEARNING_PATHS`, `toast`, `COURSE_STAGE_IDS`, `COURSE_SKILLS`,
  `SKILL_CATALOG`, `SKILL_BY_ID`, `SkillMasteryScheduler`, `PROJECT_CATALOG`,
  `PROJECT_BY_ID`, `FlowsUI`, and `FlowsQuant`.
  <!-- /gen:globals --> The rail's browser
  half is `FlowsUI.rt` (`connect`, `on`, `transport` and the adapters), added to
  the existing global rather than a new one, and the flow network is
  `FlowsUI.net` (`model`, `mount`, `of`), added the same way by the one page
  that loads it.
  (`flowsCardPrefetch` was on this list and went with the card dialog: it
  warmed a card on hover so a modal would open instantly, and a board row is a
  link to `/flows/ticker/?t=` now. `FlowsPanels` went with the ticker rebuild:
  the dossier's modules are drawn from `FlowsUI` inside `flows-ticker.js`, the
  only page that ever called the panel library, and `flows-panels.js` and
  `flows-drawers.js` are deleted. `FlowsCursor` went with `flows-cursor.js`,
  which no page emitted.)
  This list is an ALLOWLIST: a global that is not on it is an undocumented
  one. `tests/contracts.mjs` reads it from this paragraph and scans every
  script under `assets/js`. Each assignment to `window`, `globalThis` or
  `self` by a dotted or string-quoted key (`=` or any compound assignment,
  the logical `||=`, `&&=` and `??=` among them, and `++` or `--` on the
  same line before or after the key), and each `var`, `let`, `const`,
  `class` or `function` declaration (`function*` with the star on either
  side) at the script's top level (by bracket depth, over a scan that skips
  strings, templates, comments and regular expressions, a `/` after an
  operator, after a keyword such as `return` or `typeof`, or after the `)`
  that closes an `if`, `while`, `for` or `with` head opening one; a `var`,
  `let` or `const` wherever it stands at that depth, the body of a braceless
  `if` or `else` and a labelled statement included; every declarator of a
  list, at any indentation), must name a global on it. It fails outright on
  `Object.assign`, `Object.defineProperty`, `Object.defineProperties`,
  `Reflect.set` or `Reflect.defineProperty` with the global object itself as
  the target, on a top-level destructuring declaration, and on a file whose
  brackets it cannot balance. The only others it admits are
  `CURRICULUM` below, the `fetch` wrapper in `flows-ui.js` (in that file
  alone), and `globalThis.__<Name>Test` hooks bound only where there is no
  `document`. It is a scanner, not a parser, and it judges the top level
  by bracket depth alone, so the list of what it cannot see is not complete.
  Among the forms that create globals and pass it are: `this.Foo = 1` at
  the top level or inside a top-level arrow function (a classic script's
  top-level `this` is the global object even in strict mode, and most
  scripts here are `(() => { "use strict"; ... })()`); an alias of the
  global object (`const g = window; g.Foo = 1`), a computed key, `eval`,
  `new Function` and `with`; a destructuring or `for`-`in`/`of` assignment
  target (`[window.Foo] = a`, `({ a: window.Foo } = o)`,
  `for (window.Foo of xs)`); a `var` inside a top-level block, `for` head,
  `try` or `switch` (`for (var Foo = 0;;)`, `if (x) { var Foo = 1 }`); a
  function declared inside a top-level block in sloppy code; an assignment
  to an undeclared name in a file that is not strict; and a `/` it still
  misreads, such as a division after a `}` read as a regular expression
  (`x = {} / 2`), which hides any top-level declaration inside the misread
  span without the unbalanced-file failure whenever that span happens to
  balance. Every
  script under `assets/js` is strict except `curriculum.js`,
  `curriculum-data.js` (authoring inputs) and the two generated FlowsQuant
  bundles; keep a new script strict. `FlowsUI` is the shared Flows UI primitives (formatters that keep the
  minus U+2212 and the absent-value em dash, and the
  score-strip chart whose gap-is-not-zero contract is enforced in the
  primitive rather than re-derived per page) — the seed of the component
  layer, introduced with the Track page, since removed.
  `FlowsQuant` is the options engine's browser face: the generated bundle
  of the same `shared/flows-quant-*` modules the pipeline and the Worker run,
  exposing what `/flows/strategy/` needs to reprice a leg the reader edits,
  and the laws the ticker dossier's Two worlds module draws:
  `repriceStructure`, the smile and law readers it stands on, and the
  Black-76 primitives beneath them. The ticker dossier loads the read build
  instead, under the same global name: the six readers it calls and none of
  the pricer. It is a global because the strategy page
  is an IIFE with no module loader, and it is generated rather than written
  so a smile or a probability can never be computed one way on the server
  and another in the page.
  `CURRICULUM` is an authoring/generator input, not a production course-page
  payload. `globalThis.__FlowsDeskTest` and `globalThis.__IEWTPlacementTest` are
  test hooks that exist only so a `vm` context or Chromium can reach pure
  functions. `lesson-redirect.js` is an IIFE and declares no global.
- Design tokens live in `base.css`; typography is self-hosted subset Google
  Sans (upright and italic, variable from 400 to 700, tabular figures under
  `tnum`) on every page, with JetBrains Mono for code alone;
  `assets/fonts/NOTICE.md` holds the recipe. Re-subset from upstream for new
  glyph coverage rather than editing WOFF2 files.
- Matplotlib uses a Computer Modern-style, gridless theme; figures appear in
  the guide column.
- The course page has one topic `h1` followed by stage `h2` content without
  skipped heading levels.
- The adjustable divider is a keyboard-operable ARIA `separator` with numeric
  value attributes; it is not a slider.
- Primary course controls provide at least 44×44 CSS-pixel targets on coarse
  pointers; course text inputs are at least 16 px to prevent iOS focus zoom.
- Pyodide boot progress uses a non-empty `role="status"` live region.
- Pill tabs remain equal-width; the fixed-size indicator animates only
  `transform`.
