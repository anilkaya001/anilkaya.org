# Handoff

What is live, what is in flight and what comes next. A session reads this first and rewrites it in every pull request, so a restart loses nothing. The owner's standing rules are in `AGENTS.md`; the audit, the order of work and the decisions taken on the owner's behalf are in `docs/programme-2026-12.md`.

Last written: 2026-12-05, with release 2.7.0.

## The owner's direction, 2026-12-05

These replace anything older that disagrees with them.

1. **Fire & Forget is not a wires product.** It is one standard pipeline per asset: every name goes through the same steps and comes out as the same standard record, and a gate withholds any value, curve or series that fails its checks, so a page never shows a confounding figure, a broken plot or a silent gap. Fast, automatic, the same result for every name. The wires pages, the "Arm a wire" chip and the Inbox were a misreading and are switched off.
2. **Delete** the Unusual page and everything only it uses, and the Glossary. The flow network stays.
3. **A snowy, animated ground, in Flows only.** The warm ground is gone.
4. **One shape in the top bar**, no hard edge beside the sidebar.
5. **Less text.** No stacked warnings, no flag that does not change what the reader does.
6. **Speed**, of the site and of the path from a change to production.
7. **Use the feed in full**: every category the plan includes, every name.
8. **Relations** must work on production data.
9. Then use the site as a professional quantitative analyst would, grade it and refine it. Do not ask; decide, record the decision, ship.

## Live

| Release | What a reader gets |
|---|---|
| 2.7.0 | Winter, in the owner's design: snow falls in depth, settles on the top edge and corners of every panel and along the bottom of the window, large crystals turn as they fall, gusts blow snow off the ledges and the settled snow glints. A Snow switch sits beside the brand in the sidebar foot. `FLOWS_SNOW = "on"` in `wrangler.toml`; set it to anything else when the season is over. |
| 2.6.0 | For the owner's design: the freshness pill, Search and Ask share one height and corner; the strip beside the sidebar fades in; the ground is cold. For everyone: the flow network waits for sectors and no longer slides nodes into place after a refresh. The wires product is off (`FF_MODE = "off"`, `FF_NIGHTLY` off): its pages are the unknown-page 404 and no page carries its mark or panel. |
| 2.5.0 | Flows design 2 for the owner: `FLOWS_DESIGN = "owner"` in `wrangler.toml`. A member keeps the current design. |

The live passes run on the Worker (`FLOWS_LIVE_MODE = "worker"`); rolling back is that one word set to `actions` and a deploy.

## Order of work

Each line is its own pull request and its own release, so something reaches production every time.

| # | Work | State |
|---|---|---|
| 1 | The winter scene of design 2. | Shipped as release 2.7.0. |
| 2 | Deletions: the Unusual page, its scripts, sheet, route and suites; the Glossary; the wires pages, scripts, routes, tables' readers and suites. `/flows/unusual/` redirects to the network. | Not started. Cuts about 45 minutes of suite time from every CI run. |
| 3 | A faster path to production: suites run two at a time inside a shard, the slowest suites split, the browser and the dry-run emit cached, one command that waits for green, merges, deploys and verifies. Target: under 8 minutes from push to green. | Measured: the last full run took 19 minutes, the longest shard 1,133 s. |
| 4 | Fire & Forget as the per-asset pipeline and gate: a standard record with fixed sections, a gate with named checks, the same code path for every name, a refill on demand when a record is thin or old, one plain state line per page. | Design in `docs/programme-2026-12.md`. |
| 5 | The feed in full: every operation in the specification held against what the nightly and the live passes read, a deep record for every name every night, the unused categories. | Audit not started. |
| 6 | Relations on production data. | Not started. |
| 7 | Site speed: the performance lab registered, every page measured, the top costs removed. | Lab built on `claude/wip/perf`. |
| 8 | Copy: less text and fewer warnings on every page. | Not started. |
| 9 | The analyst's review: use every page, grade it, refine, repeat. | After 1 to 8. |

## In flight

Every branch below is on the remote. A `claude/wip/<branch>` ref is a snapshot of a working tree, uncommitted work included; restore one with `git fetch origin claude/wip/<branch>` and `git worktree add <dir> FETCH_HEAD`.

| Work | Branch | State | Next step |
|---|---|---|---|
| Data backbone: one complete write a night of each name's detail payload, Oracle rows retired with their names, the brief measured in bytes | `claude/wip/backbone` | Built; pipeline contract, simulator, kill matrix and golden emit pass locally. | Take main, cut a performance release, land before the nightly of Monday 2026-12-07. Proof: the door's ring holds no `regression` finding the night after. |
| A planted build that no longer applies fails its suite; `scripts/keep-work.mjs` snapshots every working tree; `scripts/dev-clean.mjs` removes test leftovers that no live process holds | `claude/wip/plant-guard` | Built and checked. The suites that plant builds by their own means (about 113 files) are not audited. | Open a tests-only pull request. |
| Performance lab: the real Worker served over loopback HTTP/2 to a throttled Chromium, D1 round trips counted per page | `claude/wip/perf` | The world builds, the driver and the report run. | Register it, measure every page, fix the top costs. |
| Design 2, further passes: the last four surfaces, G2 corners, glass by Snell and Fresnel | `claude/flows-design`, draft pull request 356, snapshot `claude/wip/flows-design` | One agent in repeated passes. Its notes carry the owner's direction above. | Review each pass, land it as its own release, then set `FLOWS_DESIGN = "2"` for every member and move the suites that boot the local Worker (pinned to design 1 in `tests/worker-server.mjs`) to the new design. |

Closed: pull request 358 (the wires pages showing what was measured), withdrawn by the owner's direction.

## Checks that must be made at a set time

| When (UTC) | What | If it fails |
|---|---|---|
| Monday 2026-12-07, 14:40 | The first live passes run by the Worker write their keys. | After twenty minutes of failed passes set `FLOWS_LIVE_MODE = "actions"` and deploy. |
| Monday 2026-12-07, 23:30 | The first nightly after the cutover landed and left no `regression` finding in the door's ring. | If no run started, dispatch `flows-pipeline.yml` once. |

## How work is kept

- A working tree is snapshotted to `claude/wip/<branch>` after each milestone and before a long wait. The snapshot is built from a temporary index, so it never touches the tree it copies.
- Production payloads pulled for review stay outside the repository and are never committed.
- `scripts/deploy.mjs` deploys only when the checkout is `origin/main` and the `test` check on that commit succeeded.
