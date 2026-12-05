# Fire & Forget lane C: the legs and the evaluator

Lane C is the part that feeds the engine and runs it inside Cloudflare. The nightly leg is member-free: it computes metric values and the hist-backed z from what the pipeline already holds, replays the house wires on shuffled history, and posts three payloads. The Worker-side evaluator reads them, calls lane A's engine and writes through lane B's store. Neither calls the vendor or a model.

## Files

| File | What it is |
|---|---|
| `scripts/flows-legs/ff-metrics.mjs` | `buildMetrics`: the `ff-metrics` payload (names, integer columns at the metric's step, baseline counts, floored indices, reasons by run, the sector block, the confirmed carry) and `requestRun`, the one `fetch` of the leg (a bearer POST that never follows a redirect). |
| `scripts/flows-legs/ff-carry.mjs` | The `ff-carry` payload (the session's opening windows, at most 180, largest premium first) and `resolveCarried`, which picks the windows of the previous session to confirm tonight. |
| `scripts/flows-legs/ff-calibrate.mjs` | `buildCalibration`: the `ff-calibration` payload. For each house wire it replays the replayable clauses on date-shuffled stored history with the leg's own column builders (`histColumns`, `sectorBlock`, `skewShiftAt`) and the engine's own family test (`bhCutoff`, `holdsEntry`), and reports the firings, what the registered null expects, both as weekly rates, the verdict, and the same count in the real order. About 9 s of CPU on 650 carded names. |
| `scripts/flows-nightly/sections/ff.mjs` | The `ff` stage: publishes the three payloads (metrics, calibration, carry), then asks `/api/ff/run` for the night. A calibration that cannot be built costs only its own payload, and the evaluator then holds the wires it could not measure. `FF_NIGHTLY=off` skips it. A failed request never fails the night; the housekeeping gap check flags a night that never ran. |
| `server/ff-eval.js` | `createEvaluator({ store, flowsStore })`: `nightly`, `live` and `gap`. |

## Payload shapes

`ff-metrics.cols[id]` is an array aligned with `t`, integers at the metric's step, trailing nulls trimmed. `n[id]` is the baseline count, `f[id]` the indices where the floor was the scale (a list, not a 0 or 1 per name), `why[id][reason]` the indices, as runs of three or more `[from, to]`, a reason `missing` being the absence of one. `sectors` holds the same for the sector metrics beside `names`, `of` (the sector index of each name) and `members`. `windows.carry` is the confirmed block: the previous session's windows with `oic`, the share of the window that appears in tonight's open interest change, as an integer ratio.

The skew columns: `vol.rr25.30d` is the engine's `skew.rr25.30` fact (put minus call) with the sign inverted. `vol.rr25_med5.30d` is the median of the last five sessions of the stored series, sign inverted, at least four present. `vol.rr25_med5.30d.x0` is 1 when that median is at or above a bar and the median of the twenty sessions before it is at or below minus the bar (at least sixteen present), the bar being the larger of 0.5 vol point and twice the name's own daily noise: 1.4826 times the median absolute deviation of the consecutive differences of those twenty sessions, over the square root of two (a difference of two sessions has twice the variance of one). The premium columns: `hist` keeps gross call and put premium as `lcp` and `lpp`, 1,000 times the base-10 logarithm of the dollars (0 for a real zero), so a small premium keeps about a tenth of a per cent of precision beside a large one; a put to call premium ratio is `thin` under $25,000 on either side.

Reasons are honest: `stale` (the source is not tonight's), `warming` (under 15 baseline sessions), `thin` (under 100 contracts or $25,000 on a side, or no spread), `out_of_range` (a value with no logarithm), `not_carded` (the name has no hist or card-x), `sector_coverage` (under 10 constituents with 18 of the last 20 sessions), `short_history`. A value is never zero for want of one.

## The evaluator

`nightly(env, { session })` claims `nightly:<session>` (a lease, three attempts), seeds the house wires and moves a stored one forward to the code's version, reads `ff-metrics`, `flowalerts` and `ff-calibration`, decides the holds (`houseCalibration`: the contract's "Calibration and the hold"), builds the lane A snapshot, hands the engine the armed wires, the state rows, the session's stored hit keys, the first looks and the caps used, and writes hits, then state, then receipts, all fenced by the run's attempt token. A receipt counts the hits the store accepted; a refused hit is counted as capped. A payload that is missing is `source_missing` and one from another session `source_stale`, as a receipt with no hit.

Tonight's windows come from `flowalerts` (premium, days to expiry from the session, out of the money from strike and underlying, volume over open interest). Last night's windows come from the confirmed carry and carry only premium, volume over open interest and the confirmation, so a hit on them is about confirmation and never repeats last night's live firing; a window whose next-day open interest is not among the vendor's ten largest changes is unobservable and never a refusal.

`live(env, { alerts })` runs a tick on `live:alerts` only inside the regular session. `gap(env)` is the housekeeping check: after the nightly deadline with no done run it writes `not_evaluated` receipts (`run_late`, or `run_failed`) for every armed nightly wire, which a late run upgrades.

After the receipts the night settles two things under the same run token. It files a confirmation for each window hit of the carried session and for tonight's hits of wires that read `contract.oi_confirm` (`confirmRowsOf`), and it recomputes the `all` record of every armed wire from the receipts, hits and confirmations kept (`recordsOf`). A look reads the tail of each hit stream (`hitTails`: a session's caps and a margin), the state rows of its own cadence's wires and each wire's first evaluated session, so its cost does not grow with history. Every statement of a look goes through `meterDb`, which adds the rows the database reports, and the run row keeps the sums.

Switches: `FF_MODE` first (`on`, `shadow`, anything else off), then the most restrictive matching `ff_switches` row (off over hold over on), then the calibration hold on a house wire whose switch is on; a held wire's hits are stored `held`.

## Left to lane G

Calling `createEvaluator` from `/api/ff/run` and the housekeeping firing (`evaluate`, `gap`), a `readMany` over `flows_payload`, registering `ff-metrics` and `ff-carry` as products and the `ff` stage in `scripts/flows-nightly/stages.mjs`, the dry-run emit of both keys, `FF_*` variables, and the live snapshot's strips columns (only `live:alerts` windows are read today; `flow.net_premium` has no live source).

## Proof

| Suite | What it holds |
|---|---|
| `ff-c-legs` | The metrics leg on the dry-run emit against an independent z in each space, the sector sums, the skew shift, put premium, implied ratio and confirmation oracles, synthetic edge cases, the byte cap, the carry rules, the stage; the calibration leg against an independent family test (a closed-form t tail and a step-up written from the definition), an independent recomputation of the placebo and replay counts of three wires on seeded worlds with and without gaps, a heavy-tailed world that must come out outside, and 66 planted wrong builds, none of which may fail only because its text no longer applies. |
| `ff-c-eval` | The evaluator over the real tables in SQLite: modes, switches, sources, caps, windows, the gap check and its late upgrade, the live tick, records, confirmations, bounded reads, run telemetry, the calibration read with its three holds, the move of a stored house wire to version 2, and 75 planted wrong builds. |
| `ff-c-chain` | The legs' payloads through the evaluator into rows, with the expected hits worked from the raw emit. |
