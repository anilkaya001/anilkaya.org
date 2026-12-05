# Completion programme, December 2026

The owner asked for Fire & Forget, the data backbone and performance to be finished to a standard that can be checked. This file is the record of that work: what was found, in what order it is being fixed, the test that proves each fix, the decisions taken on the owner's behalf, and what is still open. It is updated in the pull request that changes a row.

Every figure below was read on 2026-12-05 from production, read-only: the D1 database over the Cloudflare API, the Worker's invocation logs for the seven days to that morning, and the run record of the 2026-12-04 nightly. No name-level figure from the feed is quoted here.

## 1. What the audit found

| Id | Area | Finding | Evidence |
|---|---|---|---|
| A1 | Wires | No wire has a record. | `ff_record` held 0 rows after 13 evaluated sessions; `writeRecords` existed in the store and nothing called it. |
| A2 | Wires | No confirmation is ever filed. | `ff_confirm` held 0 rows; the nightly stage reported confirmed windows that the Worker never stored. |
| A3 | Wires | A run does not say what it cost or how long it took. | `ff_run.rows_read` and `rows_written` were the literal 0 and `finished_at` equalled `started_at` on every row. |
| A4 | Wires | The intraday archive never started. | `ff_arch` held 0 rows and has no writer, so the 60-session clock for intraday detectors has not begun. |
| A5 | Wires | Two house templates fire on noise. | The skew-flip wire wrote its cap of 10 hits and counted about 75 more every night, on a different set of names; the two implied-move wires did the same at about 40 each. A one-session sign change of a single-expiry risk reversal, and a ratio read far from the report, are not events. |
| A6 | Wires | No calibration exists, so no wire has a published false-alarm figure and the product is still in shadow. | `scripts/flows-legs/ff-calibrate.mjs` is absent; `FF_MODE` is `shadow`; all 434 hits are `held`. |
| A7 | Wires | One template waits for a history column. | The put-premium template is `metric_warming` every night. |
| A8 | Wires | A look read tables whole. | Every look read every state row (1,411), every evaluated receipt and every hit, 78 times a session. |
| A9 | Wires | The acceptance suite the contract lists was never built. | No `tests/ff-accept-*.mjs`. |
| B1 | Backbone | Each name's detail payload is written twice a night, the first time incomplete. | The door's warn ring was full of 200 `regression` findings on `card-x`, all inside the flow stage; a reader of a name's page in those minutes gets the thinner payload, and the door cannot be enforced while this stands. |
| B2 | Backbone | The door has been in warn mode since 2026-10-24. | `FLOWS_DOOR_V2 = "warn"`; no route passes `enforce`. |
| B3 | Backbone | A name that leaves the universe keeps its Oracle row for ever. | 762 `oracle:<T>` rows older than the last session, the oldest from 2026-10-26, beside 652 current ones. |
| B4 | Backbone | The brief is 5 KiB under the ingest cap with nothing to stop it growing. | `brief` was 122,837 bytes against 131,072; the same cap stopped `events` on 2026-10-15. |
| B5 | Docs | The handbook states a 100 KiB universe budget. | The code's budget is 124 KiB and the stored payload is 113,812 bytes. |
| P1 | Speed | Reader routes are fast one at a time and nobody had measured a page. | Per-route wall time at European edge locations: 35 to 110 ms for one-read routes, 170 to 280 ms for the rotation, macro and unusual routes. No page-level measurement existed. |
| P2 | Speed | The wires' health poll costs 10 ms of CPU and 110 ms of wall time, every minute, per open tab. | Invocation logs, `/api/ff/health`. |
| P3 | Speed | The nightly takes about 35 minutes, 9 of them in one single-threaded stage. | Stage ledger of 2026-12-04: `cards` 548 s of wall time for 419 s of CPU. |

What was checked and found sound: the nightly's reconcile (2,672 keys asked, 0 differing), the learned pacing line (at its 1,500 a minute ceiling with one to six refusals a night), the health gate (0 failures), public pages and assets (compressed, immutable, served from the edge cache), and the live evaluation hook under `FLOWS_LIVE_MODE = "worker"` (the Worker's own pass starts a look when it has written the alerts).

## 2. Order of work and the proof of each fix

| Step | Fixes | Proof | State |
|---|---|---|---|
| 1 | A1, A2, A3, A8 | `tests/ff-c-eval.mjs`: records, confirmations, bounded reads, telemetry and the state prune over the real tables, each figure recomputed independently, and 47 planted wrong builds that each fail | this change |
| 2 | A5, A6, A7 | a replay of each candidate definition over the stored history, registry version 2, house versions 2, a calibration payload written by the nightly | open |
| 3 | A4 | rows per session, byte cap, retention and the off switch, on the real tables | open |
| 4 | B1, B3, B4, B5 | the pipeline simulator and the door suite; a quarantine ring with no regression finding the night after | open |
| 5 | P1, P2, P3 | a page-level measurement tool with a fixed network and CPU profile, before and after | open |
| 6 | A9, then `FF_MODE = "on"` | the acceptance suite; a calibration record inside the budget | open |
| 7 | B2 | the door suite with `enforce`; the shipped value stays `warn` until the ring is clean | open |

## 3. Decisions

| Decision | Reason |
|---|---|
| A wire's `all` record is recomputed every night from the receipts, hits and confirmations kept, not added to. | A recomputed figure cannot drift and repairs itself after a failed night; the cost is one read of the kept rows a night, which the budget now prices. |
| A session's hits are read from the tail of each hit stream, sized by the session's caps. | The hit table has no index by session and adding one would make every hit cost a sixth row; a stream's sequence is gapless and in time order, so its last rows are the session's. A hit that later rows push out of the tail cannot be written twice, because the store's unique key refuses it. |
| A confirmation is filed for every hit on a flagged window, not only for the template that reads the confirmation. | The question a reader asks of any opening-flow hit is whether it showed in the next session's open interest; the bar is the template's own 0.70. |
| An unobservable confirmation stays out of the confirmed share. | The feed publishes only each name's ten largest open-interest changes; absence from that list says nothing. |
| The state prune deletes only quiet periods that have ended. | That is the one deletion the engine itself would make at the name's next look, so it changes no outcome; a row still firing may be the only thing that stops a repeat. |
| The Fire & Forget read budget rises from 93,000 to 340,000 rows a weekday at twelve members. | The old figure left the evaluator's own reads out; the new one counts them, and the weekday total is 17.5 per cent of the daily line the tests guard. |
| The interface work runs as a separate workflow on its own branch and does not merge itself. | The owner asked for one agent in repeated passes; one integrator keeps the asset version and the release sequence consistent. |

## 4. Open limits

- A live wire's receipt records its first look of the session only; later looks add hits but do not update the receipt's counts, so a live wire's firings are the stored hits plus the capped count of that first look.
- The record's budget and placebo figures are nulls with the reason `no_calibration` until step 2 lands.
- A hit's confirmation is in the API's hit detail; the page that shows it is part of step 6.
- Per-route times come from the Worker's invocation logs, whose wall time includes work done after the response. They rank routes; they are not response times.

## 5. Reproducing the checks

```bash
cd tests
node --disable-warning=ExperimentalWarning ff-c-eval.mjs
node run.mjs --only ff-b-budget,ff-b-routes,ff-b-store,ff-contract,server-ff,flows-d1-budget --timeout-scale=3
```

The production reads behind section 1 need the account's API token and are not part of any suite.
