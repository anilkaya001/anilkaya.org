# Handoff

What is live, what is in flight and what comes next. A session reads this first and rewrites it in every pull request, so a restart loses nothing. The owner's standing rules are in `AGENTS.md`; the audit, the order of work and the decisions taken on the owner's behalf are in `docs/programme-2026-12.md`.

Last written: 2026-12-06, with release 2.10.2.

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
| 2.12.0 | Nothing new to see yet. Option quotes are read a second time, about twenty minutes before the close, and stored for every name; the nightly fits and prices each name on both sets and writes the comparison into its run record (`meta.preclose`): how many legs are inside the spread line, how many structures grade 1 or better, how many names hold an idea, on the quotes read at night and on the quotes read before the close. Every card is still built from the night's quotes. The first read is Monday 2026-12-07 at about 20:38 UTC, the first comparison that night. |
| 2.11.1 | Faster pages. Home, the boards, Watch, Market, Moves and a name's page ask for their data before their scripts have run, so the first figures arrive about a tenth of a second sooner on a desk and about a third of a second sooner on a phone, on a first visit and on a return. The Bullish and Bearish boards no longer freeze a phone for over a second while they fit their rows. Home asks for one payload fewer (30 KB) because its flow network reuses the names and sectors Home already holds. |
| 2.11.0 | More curves, and none with a corner. The gate withholds a fitted curve when it bends more sharply than its quotes can show, where it used to withhold every fit that touched a limit of its shape; a curve that is one-sided across its quotes is drawn. On the stored cards of 2026-12-04 that draws 1,965 of 5,658 expiry curves where 1,541 were drawn, and opens 437 of 912 names on a sound curve where 375 opened. The chip reads KINKED FIT where it read FIT AT LIMIT. From the next nightly the fit itself cannot make that corner (its floor is half the spacing of its quotes), a structure priced on a withheld curve grades 0 and is not offered as an idea, and every stored curve carries its quotes' spacing and the fitter's own reason. |
| 2.10.2 | Less to read. The Session scene's three-line legend is one line, with the full method beside the tables; the Floor's legend names the measure and nothing else; the Moves page loses its two chips and the four sentences its foot repeated from the information dialog; the Move lab's closing paragraph is one sentence. The Moves detail draws a name's last 21 closes from the card's daily bars; it had read them from score history, which a name that was never on a board does not have, so most names said the card held no closes. |
| 2.10.1 | Nothing new to see by itself: a dispatch-only workflow, `flows-rebuild.yml`, recomputes the `relations` payload from the cards already stored, with no read of the feed, so the Relations tab and each name's Moves with block need not wait for a nightly. It was dispatched at 23:22 UTC on 2026-12-05 and wrote the payload: 641 names, 52 groups. |
| 2.10.0 | The Relations tab works. It opens on Daily moves: groups of names whose daily moves track each other once the market's own move is taken out, each with its members, its mean correlation and its sector, beside the strongest pairs and the strongest pairs across sectors. Each name's page says, in its Move lab, what the name moves with, its beta, the share of its moves the market explains and its group. The figures are the nightly's new `relations` payload; until the first nightly that carries it has run, the tab and the block say that the nightly writes this after the close. The three flow layers are still there as `Flow: active`, `Flow: lean` and `Flow: beyond`. |
| 2.9.1 | Nothing new to see. The nightly writes each name's detail payload once, at the end of the run, where it wrote it twice with the first copy incomplete; an Oracle row is removed with the name's card; the brief is held to a byte budget. Its first run is the nightly of Monday 2026-12-07. |
| 2.9.0 | Two pages fewer. The Unusual page and the Glossary are gone from the navigation, the footer, the sign-in page and About; `/flows/unusual/` answers with a 308 to Home, where the flow network and the flagged list are, and `/flows/glossary/` with a 308 to About. Each term keeps its definition on the information button that used it. |
| 2.8.0 | The gate, on every name's page. A fitted curve is drawn only when its fit is sound; where it is not, the page draws the quotes and the at-the-money level and names the reason on the expiry's chip (FIT AT LIMIT, FEW QUOTES, LOOSE FIT, NO FIT). A page opens on the nearest sound curve from 7 to 60 days out. The flow card and the flow path print the time of the first print and no invented end. The reading calls a report priced only on the report's own one-day move. Claim markers no longer sit on the report label, and the six cards under the chart clip no word. |
| 2.7.0 | Winter, in the owner's design: snow falls in depth, settles on the top edge and corners of every panel and along the bottom of the window, large crystals turn as they fall, gusts blow snow off the ledges and the settled snow glints. A Snow switch sits beside the brand in the sidebar foot. `FLOWS_SNOW = "on"` in `wrangler.toml`; set it to anything else when the season is over. |
| 2.6.0 | For the owner's design: the freshness pill, Search and Ask share one height and corner; the strip beside the sidebar fades in; the ground is cold. For everyone: the flow network waits for sectors and no longer slides nodes into place after a refresh. The wires product is off (`FF_MODE = "off"`, `FF_NIGHTLY` off): its pages are the unknown-page 404 and no page carries its mark or panel. |
| 2.5.0 | Flows design 2 for the owner: `FLOWS_DESIGN = "owner"` in `wrangler.toml`. A member keeps the current design. |

The live passes run on the Worker (`FLOWS_LIVE_MODE = "worker"`); rolling back is that one word set to `actions` and a deploy.

## Order of work

Each line is its own pull request and its own release, so something reaches production every time.

| # | Work | State |
|---|---|---|
| 1 | The winter scene of design 2. | Shipped as release 2.7.0. |
| 2 | Deletions: the Unusual page, its scripts, sheet, route and suites; the Glossary; the wires pages, scripts, routes, tables' readers and suites. | Step one is release 2.9.0: the route, the navigation entry, every link and the Glossary are gone, and both addresses redirect. Left, as one change with no reader-facing difference: `unusualPage`, `flows-unusual.js`, `flows-unusual-below.js` and the page's rules in `flows-feeds.css` are still in the tree because fourteen test files render that page, among them the suites of the flow network, the deferred loader and the feed stage; move those suites to Home or to a bare host, then delete the page code, its suites, and the wires code and suites (the two wires suites that plant builds take 400 s and 366 s). |
| 3 | A faster path to production. | Step one is on main: a shard runs its suites in two lanes (`node run.mjs --jobs 2`; workerd and timing suites still run alone). Push to green fell from about 19 minutes to 11 minutes 16 seconds; the longest shard is 10 minutes 46 seconds, set by one suite of 540 s (`flows-moves-render`). Left: split the suites over 300 s (`flows-moves-render`, `flows-market-onescreen`), delete the wires suites (row 2), repin, then try three lanes. Target: under 8 minutes. |
| 4 | Fire & Forget as the per-asset pipeline and gate. | Step one is release 2.8.0: `shared/flows-gate.js` and the page that reads it. Step two is release 2.11.0, in the nightly: the fit cannot bend inside one gap of its quotes, the gate's limit is that same bend and not a parameter at its clamp, the engine grades no structure on a curve the gate withholds, and every stored smile carries `dk` and `why`. Step three waits for the nightly of 2026-12-07, the first to store `why`: 673 of the 2,237 flat expiries of 2026-12-04 had seven or more quotes, and the stored reason will say which of the fitter's exits made them flat (too few usable quotes after cleaning, a failed SSVI, or a repair that could not clear the calendar check against the expiry before it). The dominant exit is fixed with that count in hand, not before. Still open after it: (c) every name gets a score, a company name (from the feed's stock-info operation; the screener's name field is empty on the wire) and `endedAt` on its flow path; (d) one record state per name, published with the card. |
| 5 | The feed in full: every operation in the specification held against what the nightly and the live passes read, a deep record for every name every night, the unused categories. | Audit done. Of the 217 documented paths, 192 are registered operations and every one is read. Not read: the socket channels beyond the four the rail joins, the day's prints in full, a user search the house does not call, and eleven routes that are mostly older spellings of something read another way (programme, section 5, lists them). The nightly of 2026-12-04 made 28,247 calls and carded all 652 universe names, so neither categories nor volume is the gap. The gap is the hour: quotes read after the close had a median leg spread of 40% of the mid, 12% of two-sided legs passed the spread line and 2,361 of 2,557 structures were refused for it, while the ten most liquid names read 3 to 10%. Step one is release 2.12.0: quotes read before the close, in shadow mode. Next: read `meta.preclose` after the first nights; if the earlier quotes are tighter, build the mode that puts them on a card with their read time printed beside every price. |
| 6 | Relations on production data. | Shipped as release 2.10.0: the nightly `relations` payload, `GET /api/flows/relations`, the Daily moves layer of the Market page's Relations tab and the Moves with block on each name's page. Not built: the pairwise values inside a group (a matrix view needs them in the payload), and an order of the ring's nodes that crosses fewer chords. |
| 7 | Site speed: the performance lab registered, every page measured, the top costs removed. | Step one is release 2.11.1: the lab is in the tree (`tests/perf/`, a tool, not a suite), the first reads of six page kinds leave before the scripts run, the board's row fit no longer lays the table out once per row, and Home's network takes the universe columns Home holds. Left, in the order the lab's trace ranks them on the phone profile: (a) Market lays out and styles every tab's modules at load, about 1.2 s of blocked main thread; the inactive panels can skip rendering until their tab opens; (b) a `body:has(#fxFresh ...)` rule (the brand mark's beat) makes every DOM insert re-check the whole page, about a third of Market's restyled elements; a mirrored attribute on `body` does the same job; (c) Home's network and its condensed map are loaded on a phone although their pager page is not open; (d) the ticker asks `oracle?t=` twice; (e) the other page kinds declare no first reads yet (Events, Political, Positioning, Rotation, the desk, the strategy page). |
| 8 | Copy: less text and fewer warnings on every page. | Step one is release 2.10.2 (Market's Session and Floor, Moves, the Move lab, the Relations notes). Left, by the word count of each page rendered from production data: the ticker (the chart's two legend rows, the reading's footnote), the Market hero's disclosures, the headlines note behind Home's All, Political, and the boards' column notes. |
| 9 | The analyst's review: use every page, grade it, refine, repeat. | After 1 to 8. |

## What the review of the live pages found, 2026-12-05

Every page was rendered from a local replica of the production store and read as an analyst would. Fixed in 2.10.2: the Moves detail's 21-session line. Open:

| Page | Finding |
|---|---|
| Home | The Headlines tile leads with wire items that name no ticker: 31 of the 60 stored rows are neither flagged major nor tagged with a ticker. Ranking them last touches three suites that hold a new headline to the top of the card, so it is its own change; the cleaner cure is in the nightly's own keep rule. |
| Home | A Reporting row cuts its distance short ("next sessi…") at the widest fit. |
| Market, Floor | The scene leaves the top two fifths of its stage empty; the camera can sit closer. |
| Market, Relations | A group is named by its two most central names; a reader would know it faster by its two largest. The payload carries no market cap. |
| Ticker | The reading's stated last price and the header's can be from different reads; check on production that both carry their own time. |
| Moves | Conviction and Latest flow are a dash for a name that was never scored; the reason is not printed beside the dash. Row 4 (c) gives every name a score. |

## In flight

Every branch below is on the remote. A `claude/wip/<branch>` ref is a snapshot of a working tree, uncommitted work included; restore one with `git fetch origin claude/wip/<branch>` and `git worktree add <dir> FETCH_HEAD`.

| Work | Branch | State | Next step |
|---|---|---|---|
| A planted build that no longer applies fails its suite; `scripts/keep-work.mjs` snapshots every working tree; `scripts/dev-clean.mjs` removes test leftovers that no live process holds | `claude/wip/plant-guard` | Built and checked. The suites that plant builds by their own means (about 113 files) are not audited. | Open a tests-only pull request. |
| Design 2, further passes: the last four surfaces, G2 corners, glass by Snell and Fresnel | `claude/flows-design`, draft pull request 356, snapshot `claude/wip/flows-design` | One agent in repeated passes. Its notes carry the owner's direction above. Passes 1 and 2 are done (every surface in design 2, curvature-continuous corners in two tiers). A restart of the machine at 20:30 UTC on 2026-12-05 stopped pass 3 (the glass optics) after four hours; it was resumed from the workflow's own record, run `wf_648780b4-af4`, and told to commit hourly. | Review each pass, land it as its own release, then set `FLOWS_DESIGN = "2"` for every member and move the suites that boot the local Worker (pinned to design 1 in `tests/worker-server.mjs`) to the new design. |

Closed: pull request 358 (the wires pages showing what was measured), withdrawn by the owner's direction.

## Checks that must be made at a set time

| When (UTC) | What | If it fails |
|---|---|---|
| Monday 2026-12-07, 14:40 | The first live passes run by the Worker write their keys. | After twenty minutes of failed passes set `FLOWS_LIVE_MODE = "actions"` and deploy. |
| Monday 2026-12-07, 20:50 | The pre-close reader ran: one `flows-preclose` run waited for 20:38 and its line reads how many of the universe's names it wrote, how many had no regular-session print and how many it left. | If no run was waiting by 20:30, dispatch `flows-preclose.yml` once; it reads only inside the window. A run that wrote under half the names exits 1 and the nightly records what it could use. |
| Monday 2026-12-07, 23:30 | The first nightly after the cutover landed and left no `regression` finding in the door's ring. | If no run started, dispatch `flows-pipeline.yml` once. |
| Monday 2026-12-07, 23:30 | The same nightly's `meta.preclose` holds the comparison: `names.used` of `names.chains`, and in `pre` against `post` the legs inside the spread line, the structures graded 1 or better and the names with an idea. Read its `preclose` and `cards` stage records for what the second pricing cost (the card stage spent 419 s of CPU on 2026-12-04). | `names.used` of 0 with `refused.absent` high means the reader did not run; `refused.session` means it wrote another day; `thin` high means the two reads hold different contracts. A `pre` no tighter than `post` means the feed's quotes before the close are not what the spread line needs, and the remedy is another source, not this one. |
| Monday 2026-12-07, 23:30 | The same nightly's cards carry `dk` and `why` on every smile, and no idea stands on a withheld curve. Pull the cards read-only, tabulate the gate's states and the `why` of every flat expiry by its quote count, and compare with 2026-12-04 (flat 2,237, sound 1,965 under the same rule, kinked 949, thin 457, loose 50). | A flat count that did not move is expected: the floor cures kinks, not flats. A kinked count that did not fall means carried cards (the rotation keeps a deep card up to 40 sessions) or SSVI corners; read which. |
| Monday 2026-12-07, 23:30 | The same nightly stored `relations` with status `ok` (its stage record reads `relations`, and `GET /api/flows/ops?part=coverage` lists the key). | A thin payload is not published, so read the stage's line in the run log: it names what was short (the market fund's closes, or the count of names with 120 returns). |

## How work is kept

- A working tree is snapshotted to `claude/wip/<branch>` after each milestone and before a long wait. The snapshot is built from a temporary index, so it never touches the tree it copies.
- Production payloads pulled for review stay outside the repository and are never committed.
- `scripts/deploy.mjs` deploys only when the checkout is `origin/main` and the `test` check on that commit succeeded.
