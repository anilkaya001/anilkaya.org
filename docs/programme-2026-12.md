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
| A10 | Wires | One metric was stored with the opposite sign from its label. | `vol.rr25.30d` is labelled call minus put; the leg stored the engine's `skew.rr25.30` fact, which `shared/flows-fact-ids.js` registers as put minus call, unchanged. The first data inventory had the engine's sign wrong and the suite's oracle copied it. No house wire read the metric. Found while replaying A5. |
| A11 | Wires | The registered null does not describe the dollar-flow z scores, so the tested wires fired far more often by chance than their budget says. | The run-up wire stored 10 hits in 14 sessions, about 3.6 a week, against a budget of 0.28 a week. The z was a robust z of raw dollars; its tails are far heavier than a Student t with 5 degrees of freedom. Found while building A6. |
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
| 1 | A1, A2, A3, A8 | `tests/ff-c-eval.mjs`: records, confirmations, bounded reads, telemetry and the state prune over the real tables, each figure recomputed independently, and 47 planted wrong builds that each fail | done, release 2.3.1 |
| 2 | A5, A6, A7, A10, A11 | `tests/ff-c-legs.mjs` (2,112 checks, 66 planted wrong builds): the columns against independent oracles in each z space, the skew shift, the premium columns, and the calibration leg recomputed independently on seeded worlds. `tests/ff-c-eval.mjs` (287 checks, 75 planted wrong builds): the calibration read, the three holds, the move to version 2. `docs/ff/inventory.md`, "Registry version 2", holds the replay on stored history: the run-up clause 21 firings on 480 shuffled nights against 26.6 expected; the skew wire 7 on the last 36 real nights and 0 on 504 shuffled. | done, release 2.4.0 |
| 3 | A4 | `tests/ff-b-archive.mjs` (129 checks, 67 planted wrong builds): the slot rules on regular, winter and early-close sessions, a whole session of 78 passes leaving 26 rows that are each the first landing of their quarter hour byte for byte, the closing rows, the status and size rules, the switch, the 120-session prune, the reader, and the Worker's hooks in both live modes | done, release 2.4.1 |
| 4 | B1, B3, B4, B5 | `tests/flows-pipeline-contract.mjs`, the pipeline simulator's `volflow` world and its kill matrix: one write of each `card-x` key a night, the held payload written when the merged one is refused, an Oracle row retired only for a name with no card and only when the card ledger was read. `tests/flows-ask.mjs`: the brief's byte budget. Field proof: a quarantine ring with no `regression` finding the night after | done in the code, release 2.9.1; the field proof waits for the nightly of 2026-12-07 |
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
| The calibration is computed inside the nightly's `ff` stage and stored as a payload; the separate weekly workflow the contract planned is dropped. | The stage already holds every input, the replay costs about 9 s of CPU, and a figure measured every night cannot be a week stale when a wire is released. |
| The placebo is a shuffle of dates shared by every name, not a shuffle within each name. | It keeps the dependence between names on a date, which is what makes a family test fire in bursts, and removes only the order of dates. |
| A tested house wire delivers only when it is measured inside its budget; otherwise its hits are stored held, with the reason on its record. | A budget is a claim; an unmeasured claim is not delivered. A fact wire states a fact and is not held. |
| A tested wire with no history to replay is judged on its own record once it has twenty evaluated sessions. | For a z taken against a long window the real order is its own placebo, and the cooldown only makes the count conservative. |
| The dollar-flow z scores moved to signed-log and log space rather than to another null. | One registered null stays; the transform makes it describe the data. The scale floors were chosen on stored history so that the shuffled count matches the expectation, and the nightly measures it again every night. |
| The skew wire asks for a level change beyond twice the name's own daily noise, five sessions against twenty. | One session's value carries about 2.5 vol points of noise for the median name, so a one-session crossing fired on one carded name in eight. |
| All nine house wires moved to version 2 at the session of 2026-12-07, including the three whose clauses did not change. | The registry version is part of a wire's stored form, so its pinned hash changes; a quiet period carries over where the clauses are the same. |
| The Fire page's Start list shows one row per template; the two implied-move house wires share the row "Implied move vs history", which starts from the above form. | The list holds nine 44-pixel rows on a short phone and cannot scroll. The hedge-demand template became available and needed a row; the two implied-move rows differed only in the comparison, which is one tap in the composer. |
| A hit's evidence names the space its z was taken in. | A reader must be able to tell a z on a log scale from one on raw dollars; the client prints it with the confirmation and held-state display in step 6. |
| The local pre-push run no longer narrows silently on a wide change. | `scripts/prepush.mjs` ran 14 suites when the selector answered that the change was too wide for a partial run; it now runs the suites the change reaches, or all of them, and says which. |
| Gross call and put premium are stored as a thousandth-of-a-decade logarithm. | The other columns keep four digits of the column's largest value, which would lose a $50,000 day beside a $5 billion one; the log form keeps a tenth of a per cent everywhere and adds 2.5 KiB to a history that had 3.9 KiB of room. |
| The archive keeps the stored strips payload of the first pass in each quarter hour that read the feed, and three closing rows, 29 a session where the contract had planned 28. | The closing strips snapshot is what makes the last block of the session, usually its busiest, measurable; without it the series stops about thirteen minutes before the close. |
| An archive row is copied inside the database by one statement that selects the stored live row. | The Worker never moves a 27 to 100 KB body through its own memory, the slot is the row's own read time and not the clock of the firing that asks, and first-landing-wins needs no read before the write. |
| A pass that read nothing does not take the slot. | The next pass of the same quarter hour may read the feed; an empty snapshot filed first would have kept it out. |
| 120 sessions are kept, twice what a detector needs to arm. | A placebo needs more history than the null it tests; the cost is about 110 MB. |
| The archive's reader is built now, with no detector to call it. | The reader is the proof that what is stored can be turned into per-name quarter-hour changes; finding out in sixty sessions that it cannot would cost sixty sessions. |
| The mount suite refuses a planted wrong build whose text no longer matches the source. | Two of its plants had stopped applying and were being counted as caught, because a build that fails to load fails every check. |
| The wires product is switched off, not deleted, in the release that answers the owner (`FF_MODE = "off"`, `FF_NIGHTLY` off in the nightly workflow). | The owner retired it on 2026-12-05 as a misreading of Fire & Forget. A switch reaches production in one release and can be undone; removing its pages, routes, scripts and suites is a larger change that follows on its own. |
| Fire & Forget now names the per-asset pipeline and gate: one standard record per name, the same steps for every name, a gate that withholds any value, curve or series that fails a named check. | The owner's definition. A name with a confounding value, a broken curve or a missing series is the case the gate exists for. |
| The flow network draws once, after its sectors arrive or 900 ms, and glides nodes only when new data follows a complete draw. | Every rebuild used to slide existing nodes from their old places, so a refresh showed nodes jumping as sectors, the web font and the legend each arrived. |
| Design 2 takes a cold ground of its own (`--snow-ground`) and the three top-bar controls share one height and one corner. | The owner's direction: the warm ground goes, and the bar's shapes agree. The tokens sit in the token block of `flows.css` because the design sheet may hold no colour value. |
| The snow is one canvas in front of the page, and depth is a rule rather than a second canvas behind it: a far flake inside a pane is not drawn, a near flake over a pane is drawn at 55 per cent. | A canvas behind the glass panes would make the browser blur its backdrop again on every frame for every pane, for flakes the blur then hides. In front, a frame costs one composite, and the dimming keeps figures readable. |
| The scene runs in a worker, from typed arrays, at 30 frames a second at most, one canvas pixel per CSS pixel, and a governor halves it and then stops it when frames average over 45 ms. | The page's own scripts must not pay for decoration, and a slow device must get the page before the snow. |
| Settled snow is a canvas per pane, placed in document coordinates, and only its landings are simulated. | A cap that is part of the document scrolls with its pane at no cost; the worker needs the ledges only to decide where flakes land and what is behind a pane. |
| Reduced motion keeps the settled snow and stops everything that moves; reduced transparency, more contrast and forced colours remove the scene; the reader's own switch is a cookie. | Moving decoration that starts by itself needs a way to stop it, and a reader who asked for less must not get more. |
| Flakes are not counted in the contrast check; settled snow is, with every cap at its limit. | A flake is under a glyph for a fraction of a second and all flakes together cover under 0.3 per cent of the screen; a cap is persistent, so text is held to 4.5:1 with all of them full. |
| The Christmas lights were not built. | Behind the blurred top bar they would not be seen, and in front of it they would cross the controls. |
| The gate is a leaf of named checks (`shared/flows-gate.js`), read by the page through the read bundle, and it starts with the fitted curve. | The owner's direction: one standard record per asset and a gate that withholds what fails. A check that the Worker, the nightly and the page all import cannot be applied one way in one place; the page is first because it corrects the cards already stored. |
| A curve is sound only when its fit is inside its shape's limits (rho under 0.999, an SVI sigma over its floor), stands on enough quotes (7 for SVI, 4 for SSVI, 6 for a mixture) and misses them by at most 3 volatility points. | Measured on the cards of 2026-12-04: of 5,658 expiry fits 1,517 had run to a limit, which the page drew as a kinked V, 2,237 were one flat volatility, 329 stood on too few quotes and 34 were loose; 1,541 pass. |
| The share of quotes inside their spread is not a gate check. | Thirteen of 3,421 fits fell under 0.6 and half of those missed their quotes by about one point: on tight spreads the share fails tight fits. The error in volatility points is the line. |
| A withheld expiry keeps its quotes and its at-the-money level, and its column is named Quotes. | The quotes were measured; only the curve through them failed. A dashed line with no reason reads as a broken chart. |
| A page opens on the nearest sound curve from 7 to 60 days out, and where there is none it opens where it always did. | 375 of 912 names open on a sound curve this way, where 146 did. The window stops at 60 days so that no page opens on a far expiry for the sake of a curve. |
| The flow path prints its start and, until the card carries the time of its last print, no end. | The card stored the count of active minutes, and the page added it to the start: a session with 160 active minutes was drawn as ending 160 minutes after its first print. |
| The reading calls a report priced only when the report's own one-day priced move is above the median one-day move after past reports. | It compared the move priced to the nearest weekly expiry, several sessions of ordinary movement included, with a one-day figure. `READING_VERSION` moved to 4, so a stored reading written under the old rule is written again on its next read. |
| A shard runs its suites in two lanes; workerd suites and the suites with a timing gate run alone. | Measured on the same tree: push to green fell from about 19 minutes to 11 minutes 16 seconds. A workerd suite binds ports and a timing suite measures the machine, so neither shares it. |
| `/flows/unusual/` redirects to Home and `/flows/glossary/` to About, each with a 308, through the one table of retired addresses (`FLOWS_GONE` in `server/routes/flows-pages.js`). | A saved link must land on a page that holds what the old one held: Home carries the flow network and the flagged list, and About carries what Flows is. One table, so a retired address can never answer two ways. |
| The Unusual page leaves in two steps: the route, the navigation and every link first, the page function and its scripts second. | Fourteen test files render that page function, among them the suites of the flow network, the deferred loader and the feed stage. Deleting it in the same change would delete their cover of the network, which stays; the reader's side of the deletion does not wait for the suites to move. |
| The Glossary is deleted, not folded into About. | The owner's direction: no glossary. Every line it held was already the exact string of an information button on the page that uses the term, so no definition is lost. |
| Each name's detail payload is held in the run's memory through the night and written once, in the stage that completes it. | The ingest door counted 200 regressions a night: the volatility leg wrote a thin payload that the flow leg replaced minutes later, and a reader in between got the thin one. One write also halves the rows written for these keys. |
| A payload held for its one write falls back in order: the latest body, the one held before it, the first one held. | A refused write must not leave the stored row a night old when an earlier, smaller body of tonight would have been accepted. |
| An Oracle row is retired only for a name that holds no card tonight, and only on a night when the card ledger itself was read. | 762 rows had outlived their names. Removing on a guess would delete the row of a name whose card write merely failed, so a night with no ledger removes nothing. |
| The brief is measured in bytes against a named budget (`BRIEF_BYTE_BUDGET`, 120 KiB), where it was measured in characters against a number in the stage. | The ingest cap is in bytes and a multi-byte character counted as one; the same cap stopped the events payload for two nights in October. |

## 4. Open limits

- A live wire's receipt records its first look of the session only; later looks add hits but do not update the receipt's counts, so a live wire's firings are the stored hits plus the capped count of that first look.
- The hedge-demand wire's false-alarm rate is not measured yet: its history columns arrive with the first nightly after release 2.4.0, and its hits are held until a calibration puts it inside its budget.
- The volatility-break wire has no stored history to replay; it is held until its own record has twenty evaluated sessions at version 2, about four weeks.
- The tested wires are rare by construction: a family test over about 650 names at a 5 per cent false-discovery rate rejects only an extreme z. The run-up clause is true on 1 or 2 name-nights in the last 60 sessions of stored history. Gating the family by a calendar fact before the test (only names with a report due) would be valid and far more sensitive; it is a change to the engine's family rule and is not made here.
- The replay keeps real events in the history and removes only their order, so it tests the null's tail, not what follows a hit.
- A hit's confirmation, a house wire's held state and the space of a z are in the API; the pages that show them are part of step 6.
- The archive's progress is in the owner's `GET /api/flows/ops?part=coverage` and no page prints it yet; the Status page's Coverage tab gets the line with step 6. Until then `DEPLOY.md` 10.7 gives the query.
- The archive holds the roster the live pass reads (127 names on 2026-12-04), not the whole universe, and a slot in which no pass read the feed has no row. It is never backfilled.
- Other suites that plant wrong builds may share the mount suite's blind spot for a plant that no longer applies; a guard in the shared loader is a change for every such suite and is not made here.
- The gate withholds a failed curve on the page; the nightly still fits and stores it, and the engine still prices structures on it. Until the fitter falls back at a limit and the engine refuses a failed curve, an idea's probability can rest on a curve the page will not draw. That is the next step of row 4.
- The gate's quotes are the volatility panel's (a grid by moneyness), not the full set the fitter read, so a withheld expiry can show five quotes where the fit stood on twenty.
- 537 of 912 names still open on an expiry with no sound curve: 361 on a flat volatility, 125 on a fit at a limit, 46 on too few quotes and 5 on a loose fit. The cure is in the fitter and in fresher quotes at the nightly's read, not on the page.
- The Unusual page's function, its two controller scripts and its rules in the feed sheet are still in the tree, and the scripts are still served as static files that no page loads. They leave with the second step of row 2.
- The flow path has no end time until the first nightly after `endedAt` is added to the card; until then its right-hand label is empty and a step is named by its number.
- Per-route times come from the Worker's invocation logs, whose wall time includes work done after the response. They rank routes; they are not response times.

## 5. Reproducing the checks

```bash
cd tests
node --disable-warning=ExperimentalWarning ff-c-eval.mjs
node --disable-warning=ExperimentalWarning ff-c-legs.mjs
node --disable-warning=ExperimentalWarning ff-b-archive.mjs
node run.mjs --only ff-a-stats,ff-a-grammar,ff-a-engine,ff-c-chain,ff-b-budget,ff-b-routes,ff-b-store,ff-b-mutants-routes,ff-contract,server-ff,flows-d1-budget,flows-positioning,pipeline --timeout-scale=3
```

The production reads behind section 1 need the account's API token and are not part of any suite.
