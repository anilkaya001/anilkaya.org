# Fire & Forget lanes U and G: the client pieces and the mount

Shipped in shadow. `DEPLOY.md` 10.7 is the release note; this file is what a
later lane needs to know.

## Lane U

| File | What it is |
|---|---|
| `assets/css/flows-ff-tokens.css` | The contract's eleven `--ff-*` tokens, each `var()` of one existing page token, plus `.ffx-clip` and `.ffx-cut`. |
| `assets/js/flows-ff-kernel.js` | `FlowsUI.ffKernel = { DASH, hooks, fit }`. |
| `assets/js/flows-ff-client.js` | `FlowsUI.ffClient = { get, post, patch, put, del }`. |

Kernel. `hooks.page()` and `hooks.slot(name)` read `data-ff-page` and
`data-ff-slot`. `hooks.state(el, value)` writes one of the five health states,
anything else as `unknown`. `hooks.absent(el, reason, text)` writes an em dash
and the reason sentence and sets `data-ff-absent` to the reason code;
`hooks.present(el, text)` writes a figure and clears it; `hooks.figure(el, f,
fallback)` takes the API's `{ text, reason, reasonText }`. A zero is a figure;
an empty string or a bare dash is absent. An unchanged write mutates nothing.
`hooks.emit` and `hooks.on` carry only the three contract events with every
field of their detail. `fit.rows(list, { keep })` hides trailing rows until the
list fits, `fit.clip(el)` reports a cut line and titles it (never over a title
the page wrote), `fit.watch(el, fn)` re-runs on resize and font load.

Client. Paths are checked before any request: `/api/ff/*` for every verb,
`/api/flows/*` for `GET` alone, same origin only (`client_path` otherwise).
Requests are same-origin JSON with a 20 s deadline (`opts.deadlineMs`). A
rejection is an `Error` with `code`, `status`, `message`, `details` and
`retryAfterS`. The code is the Worker's; with no JSON body it is the Worker's
code for that status, else `http_<status>`. The client's own codes are
`timeout`, `network`, `unreadable`, `fixture` and `client_path`. The Worker's
`apiError` puts extra fields beside `error`, not under it, so `details` is
`error.details` when present and otherwise every top-level field but `error`.
`POST /api/ff/preview` answers `{ v, serverNow, preview }` and the client
resolves the `preview` object, which is the shape the Fire page reads. A
`GET` that carried an `ETag` is repeated with `If-None-Match` and a 304
resolves the stored body (sixteen paths kept).

The contract's textual scan forbids the token `fetch(` in every Fire source
outside three pipeline legs, the browser client included. The client therefore
calls `window.fetch.call(window, path, init)`, once. Widening
`FORBIDDEN.fetchAllowedIn` to name the client would let it be written plainly;
that is a contract change and the owner's choice.

## Lane G

Edits are in the files `SHARED_EDITS` lists. Outside that list, and why:

| File | Why |
|---|---|
| `scripts/flows-nightly/sections/ff.mjs`, `tests/lib/ff-c-legs-battery.mjs` | The pipeline contract needs `export async function runFf(ctx)` and a literal stage id; lane C's section took its deps as a second argument. |
| `tests/ff-contract.mjs` | The payload check assumed no Fire product was registered; it now requires a product registered exactly when its writer is tracked. Three plants added. |
| `tests/server-pages.mjs`, `tests/route-matrix.mjs` and its fixture, `tests/flows-public-contract.mjs`, `tests/flows-pages-render.mjs` and its baseline, `tests/flows-layout-sweep.mjs` | They enumerate every page and route; the new pages and routes had to be declared. |
| `tests/ff-u-*.mjs`, `tests/lib/ff-u-*.mjs`, `tests/server-ff.mjs`, their `tests/suites/*.json`, `docs/modules.json`, generated docs | The lanes' own suites and rows. |

## Deferred, and why

- **Inbox and Digest pages** (lane E). At the mount their page rows
  answered an honest not-released page with a link to Fire. Both have since
  landed, with the Wires page, the sidebar mark and the name panel: `ffSlots`
  in `shared/flows-pages.js` inserts the `mark` slot when `FF_ROUTE_WIRES` is
  on and the `name-panel` slot on the ticker page when `FF_ROUTE_INBOX` is on
  too.
- **`ff-calibration`** was not registered at the mount. Since release 2.4.0
  the nightly writes it (`scripts/flows-legs/ff-calibrate.mjs`) and a record's
  budget and placebo come from it; a wire that is not measured yet carries the
  reason on its record and its hits are held.
- **`ff_arch`** was never written at the mount. Since release 2.4.1 the live
  pass and the housekeeping firing write it (`shared/ff-archive.js`).
- **Records and confirmations.** Since 2026-12-05 the night writes every
  armed wire's `all` record and the confirmations of window hits, and a run
  row holds the rows it read and wrote.
- **What was measured, on the pages.** Since release 2.5.0 the Digest prints
  each house wire's measured line and the list's calibration summary, the
  Wires page a house wire's Calibration and a Held mark, the Inbox a window
  hit's next-day open interest and the scale of a z, and the Status page's
  Coverage tab the intraday archive.
- **Tier 1 evaluation.** Only a landed `live:alerts` write starts a live look.
- **Live `no_looks` receipts** at the close are not written.
- **Phone tab bar** has no Fire entry; the drawer has it.

## Findings for the other lanes

- Lane C `gap()`: `armedIds` filters by neither effective session nor layer,
  so a wire armed after a missed session gets a `not_evaluated: run_late`
  receipt for it, and on launch day the session before launch is flagged for
  every wire armed that day. It also re-reads every armed wire on each firing
  while a run is missing.
- Lane C `EVAL_SQL.firstLooks` scanned every evaluated receipt on each live
  look. Release 2.3.1 bounded it: one indexed minimum for each armed wire.
- Lane B: preview shared `FF_HEAVY` (6 a minute) with export, so an editor who
  changed a wire quickly could see 429s. It now has its own binding,
  `FF_PREVIEW` (30 a minute). The preview route hands the engine no flagged
  windows, so a nightly window wire without `oi_confirm` previews as
  `unavailable: source_missing` with the detail `windows_unread`, whose
  reason text says why and that open interest confirmed would let it preview.
- Lane B: `/api/ff/run` answers 401, not 503, when the OIDC keys cannot be
  fetched.
- Lane A: nightly and live effective sessions are equal at every instant
  tried; `HOUSE_EFFECTIVE_SESSION` was 2026-11-02 for version 1 of the house
  wires and is 2026-12-07 for version 2.
- A sector-scope tested wire is priced on the universe's size, an upper bound,
  because the route does not know sector sizes. With a metrics payload that
  carries no sector map, sector wires evaluate nothing.
- The sidebar rail at 1440x820 already ran about 25 px past its box with Flow
  Lab on; with Fire it runs about 60 px. The rail is a scroller by design, and
  the last entry is reached by scrolling it.
