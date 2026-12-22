import assert from "node:assert/strict";
import { readFileSync, statSync, existsSync, appendFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import * as PAGES from "../shared/flows-pages.js";
import { memberShell } from "../shared/flows-member-shell.js";
import { flowlabShell } from "../shared/flows-flowlab-shell.js";

const REPO = new URL("../", import.meta.url);
const sizeOf = (src) => statSync(new URL("." + src, REPO)).size;
const gzipOf = (src) => gzipSync(readFileSync(new URL("." + src, REPO)), { level: 9 }).length;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const TICKER_RAISE = { od: "OD-08", bytes: 1613, why: "FlowsUI.defer ships on every route that ships flows-ui.js and the ticker defers no group, so the raise is a debt that P2-18 pays with measured savings in its own PR" };
const EVENT_MOVE_WHY = { bytes: 842, gzip: 305, why: "correctness audit of 2026-12-07 (release 2.26.1): the ticker's Earnings card and module say why a report move is withheld (too far out, within quote noise, no premium in the options), and the card's realised median is the median of the eight reports it draws (467 B in flows-ticker-glance.js, 375 B in flows-ticker.js)" };
const GLASS_V3 = { bytes: 3833, gzip: 571, why: "design v3 Lane 1: the liquid-glass tokens, the aurora ground, the .ui-card rim, caustic and lift, the chrome, the glass segmented control, .ui-num and the three fallbacks in flows.css, measured against 8ab346eb (the base the branch was rebased onto) after the dead .ak-nn rules and nineteen unread tokens were deleted; every Flows route links flows.css" };
const GLASS_LENS = { bytes: 396, gzip: 78, why: "design v3 Lane 1, refraction on four surfaces: the --glass-lens token, its @supports gate, the reduced-transparency and forced-colours drops, and the two backdrop-filter pairs on .ui-seg-knob and .ak-dock-head in flows.css; the filter itself is page markup, outside this table; every Flows route links flows.css" };
const GLASS_SITE = { bytes: 84, gzip: 5, why: "design v3 Lane 1, one more place for visual integration: the sidebar's two switchers (.fx-site, Home Articles Lab Flows and About Glossary) are segmented controls in everything but their paint, so they take the glass well and the glass knob of .ui-seg instead of the flat fills" };
const GLASS_REBASE = { bytes: 480, gzip: 80, why: "design v3 Lane 1 rebased onto main: the shared flows.css grew under it, 449 to 469 B over the raw CSS ceiling on every page at the rebase; raise approved by the owner" };
const HOME_BENTO = { od: "OD-HOME-BENTO", bytes: 11200, gzip: 2950, cssBytes: 23900, cssGzip: 3450, why: "owner-approved: the Home bento puts every module on one screen at five sizes, which costs the faces (strip, row, glance, sheet), the pager and the net decision in flows-overview.js (+10.8 KB raw, +2.9 KB gzip) and the grid, container-query fit blocks and compact faces in flows-home.css (+23.9 KB raw, +3.5 KB gzip), measured against origin/main"};
const STATUS_RAISE = { od: "OD-STATUS-1", bytes: 300, deferredBytes: 850, why: "owner-approved: the whole-card counts, per-key caps and readable rail and feed cards cost 281 B of eager flows-status.js on statusPage, measured against the 115.68 KiB ceiling, and 817 B across the status-panels files, measured against the 179 KiB deferred allowance; the follow-up moves the status painters that only the non-Health tabs use into the status-panels group and deletes this raise" };
const MOVES_PARTS = { bytes: 3557, gzip: 1005, why: "lane 5: the Moves drill panel prints the parts of a move (market, the median of at least ten same-sector peers, the name against them) in the header strip: peerParts and partsHtml, the five explanatory sentences and the labels in flows-moves.js, which retires the info dialog's line that said parts of the move were not built; measured against main at 161.25 KiB raw and 49.97 KiB gzip of eager JavaScript on movesPage" };
const MOVES_EARNINGS = { od: "LANE-4", bytes: 3640, gzip: 1027, why: "lane 4: the Moves controller reads the earnings window, the report-session column and the unstated-time ages from the universe payload instead of a literal 21, ages them by the sessions between the nightly and the live roster, sets a name that has just reported apart under a Reaction day or Day after chip, and says in the foot when the payload states no window, the nightly is more than two sessions old or the report column is withheld; a report whose time is not stated is its own state (Report time not stated, chip Time unstated) beside an unplaced state that is never tested, which the carried forward ages (edUnstated, read with the horizon the map is complete through, edUnstatedThrough, by F.later) and the sector medians need, 53,277 to 56,917 B raw and 16,022 to 17,049 B gzip" };
const MOVES_SECTORS = { bytes: 6927, gzip: 1661, cssBytes: 1422, cssGzip: 173, why: "lane 5: the Moves lists panel gets the Sectors view its own info dialog and leaf sentences described and the radar rebuild dropped: sectorStats and shareText, the row and dialog painters, the keyboard and the switch, and the rules for the table, in flows-moves.js and flows-moves.css; measured against the same files at the commit before it" };
const SKIP_FOCUS = { bytes: 50, why: "lane 5: the sign-in, About, Glossary and not-found pages open with a skip link to a main that takes focus, and that main draws no outline of its own: one rule in flows.css, which every Flows page carries, and the desk's CSS ceiling had no headroom left" };
const NETWORK_TICKER = { bytes: 687, why: "lane 5: the ticker builds the Flow network module the dock always named (buildNetwork, 0.7 KB of flows-ticker.js) and defers the group file; the dock button no longer says not built" };
const NETWORK_GROUP = { bytes: 23757, why: "lane 5, plus 34 bytes for the sided-only nodes: flows-ticker-network.js is the deferred group network, asked for when the module nears the viewport; it adds nothing to the eager JavaScript" };
const LEDGER_PAGE = { bytes: 42161, gzip: 11353, cssBytes: 34571, cssGzip: 6733, why: "the Premium ledger is a new route: its controller flows-sfc.js and its sheet flows-sfc.css are the whole cost of it above the shared kernel (flows-ui.js, flows-dock.js, flows-fresh.js, base.css, flows.css), and it defers nothing but the dock's Ask file; measured when the page landed and again when the page was redrawn with its skeleton, hero, strip and fixed-layout tables, which added 5.9 KB of controller and 12.3 KB of sheet, and again when the page was redesigned as a Balance hero with a lean interval bar, sign marks, responsive wordings that fit instead of cut, panel tabs and the first-paint skeleton of every cell, which added 4.5 KB of controller and 2.9 KB of sheet, plus the 1 KiB of eager headroom the floor requires" };
const FLOWLAB_PAGE = { bytes: 66500, gzip: 18400, cssBytes: 13800, cssGzip: 3100, why: "Flow Lab is a new owner-gated route: its controller flows-flowlab.js, the drill sheet flows-drill.js and its sheet flows-flowlab.css are the whole cost of it above the shared kernel" };
const FLOWLAB_ENTRY = { bytes: 17500, gzip: 5300, cssBytes: 13800, why: "Flow Lab drill sheet: the deferred group drill (flows-drill.js and its own sheet) that the Unusual, ticker and Moves pages ask for on the first contract opened" };
const FLOWLAB_LINK = { movesBytes: 260, belowBytes: 1700, networkBytes: 1450, why: "Flow Lab entry points: the Moves drill panel links the name to Flow Lab, the Unusual feed rows and the ticker Flow network open a contract in the drill sheet, and the feed rows take one 44 px button column in flows-feeds.css; each renders only when #fxFlowlab is on the page" };
const RT_STAMP = { bytes: 184, gzip: 51, why: "the live ledger: flows-rt.js stamps each topic with the page's monotonic time when a frame arrives (performance.now(), three sites and the topic record) and status() hands that stamp, the hub's send time, the hub's read time and the poll interval back, 184 B raw (35,965 to 36,149) on every route that loads the rail eagerly; the strip needs the stamp to print a receipt age that does not depend on the wall clock" };
const LEDGER_HOOKS = { bytes: 2259, gzip: 719, why: "the live ledger: flows-sfc.js writes a repaint into the cells that changed instead of replacing the markup (the morph seam, setText and the in-place attribute writes), keeps keyboard focus and the figure line through it, and hands the heartbeat's update time to the live module, 2,259 B raw (42,377 to 44,636) over the controller the page landed with" };
const LEDGER_LIVE = { bytes: 138867, why: "the live Premium ledger, owner-only behind FLOWS_LEDGER_LIVE: the deferred group ledger-live is the rail client (flows-rt.js, 36,149 B), the browser build of the book and view code (flows-ledger.bundle.js, 80,563 B: the same shared modules the Worker builds the view with, so the page can apply each arriving window exactly) and the glue (flows-sfc-live.js, 22,155 B); a page with the switch off declares none of it and the eager JavaScript does not move" };
const NN_ORB = { bytes: 10364, why: "design v3 Lane 2, the physics orb, made clear glass on 2026-12-07 (release 2.26.0): flows-nn-orb.js is a deferred group (WebGL ray-traced N-BK7 sphere with exact Fresnel and Snell per channel, the N mark as a refracted filament from 41 points with an arc-length pulse, a colourless environment in linear light) asked for after load on Home and the ticker; the thin film and the three coloured emitters it replaced were 9,815 B, the mark and the exact optics add 490 B; it adds nothing to the eager JavaScript" };
const NN_KERNEL = { bytes: 974, uiBytes: 524, gzip: 250, why: "design v3 Lane 2, owner-approved: FlowsUI.nn in flows-ui.js (the six-state setter and the busy flag, 524 B raw) and the dock's two-stylesheet loader and phone Ask slot in flows-dock.js (450 B) ship on every gated route, measured with node tests/flows-weight.mjs against the Lane 1 base" };
const NN_TICKER = { bytes: 2438, gzip: 685, why: "design v3 Lane 2, owner-approved: flows-ticker.js wiring on the ticker, the strip, verdict card and rail states, the schedule flags that clear at the give-up, the edges and the evidence rims, measured against the Lane 1 base" };
const STRIP_NAV = { css: 900, gzip: 260, jsGzip: 140, why: "the Strategy page's structure and expiry strips carry back and forward buttons, so a mouse reader can move sideways without a trackpad; the rules sit in flows-tools.css, which the desk loads too" };
const HOME_FIT = { cssGzip: 100, mapCss: 230, deferred: 850, why: "the KPI cells size their figure by the cell's height and carry the day stamp on the label line, and the condensed flow map has a compact mode, so neither is cut when the Neuron strip shortens the stage" };
const NN_HOME = { bytes: 452, gzip: 129, why: "design v3 Lane 2, owner-approved: flows-overview.js swaps the orb for the calc tile on the computed line and asks for the physics orb group, measured against the Lane 1 base" };
const FALL_PAST = { od: "W4", bytes: 16192, why: "the Waterfall's past sessions, owner-only: the deferred group fall-past is the CSV writer the boards already defer (flows-export.js, 6,113 B) and the dialog that lists the kept sessions, draws one session's strong clusters with the Neuron's notes and downloads it as CSV (flows-waterfall-past.js, 10,079 B); both are fetched only when the owner opens Past sessions" };
const NN_ASK = { bytes: 1004, why: "design v3 Lane 2, owner-approved: flows-ask.js settles the dock head and the screen edge on every answer path and draws the answer tile as the app tile; it is the shared deferred dock file of every gated route, measured against the Lane 1 base" };
const ASK_SELECTION = { bytes: 1190, why: "N5 part 3: the dock sends the page's selection (the Waterfall's selected cluster, read from data-ask-sel) with each question, shows it as a Selected chip that follows the page through a MutationObserver, and says in the answer when a name came from the selection, which grew the shared deferred dock file flows-ask.js from 71,802 to 72,992 B raw on every gated route, measured against ceae2672" };
const ASK_PAGE_CONTEXT = { bytes: 665, why: "N5 part 2: the dock sends the page it is open on and its view with each question (pageContext) and names the events calendar and the Premium ledger in its Looked up mark, which grew the shared deferred dock file flows-ask.js from 71,137 to 71,802 B raw on every gated route, measured against 1e170615" };
const NN_FLOWS_CSS = { bytes: 451, gzip: 69, why: "design v3 Lane 2, owner-approved: flows.css gains the phone Ask slot style and the sticky dock head, measured against the Lane 1 base; every Flows route links flows.css" };
const NN_IDENTITY = { ticker: { bytes: 12191, gzip: 2722 }, overview: { bytes: 12301, gzip: 2750 }, why: "design v3 Lane 2, owner-approved: flows-nn.css (12.6 KB: the tokens, the CSS orb, the four-strip edge, the screen edge, the motion and the forced-colours block, linked eagerly by Home and the ticker) net of the gradient tiles it deletes from flows-home.css, flows-ticker.css and flows-ask.css, measured against the Lane 1 base; the spec estimated 6.5 KiB and the finished sheet with the cite rims and calc tile is larger" };
const FRESH_MIRROR = { od: "DIR-2026-12-05-6", bytes: 61, why: "the owner's direction of 2026-12-05, item 6 (speed): flows-ui.js writes the freshness pill's state and beat on the body as well as on the pill (61 B raw), so the brand mark's rules read an attribute of the body and no rule has to find the pill inside it; the rule they replace, body:has(#fxFresh ...), was re-checked on every insert anywhere in the page, and without it the performance lab's trace on the phone profile restyles 5,602 elements where it restyled 6,602 while Home loads and 14,503 where it restyled 17,396 on Market, and spends 556 ms where it spent 828 ms recalculating style on Home and 1,245 ms where it spent 2,071 ms on Market (means of two traces of each tree, taken in both orders on one shared machine; the boards and a name's page restyle 1 to 2 per cent fewer); raised only on the four routes that had under 61 B to spare: three under their ceiling (the ticker, the boards and Watch) and one above the 1 KiB floor (the Ledger)" };
const ASK_STORED_RAISE = { od: "OD-12", bytes: 57, why: "P1-42: the Ask guarantee now says the box answers from what the site has stored, names the stored sources and that asking places no market-data request, which grew the dock file flows-ask.js by 57 B raw (68,331 to 68,388) on every route that defers it; raised only on the routes whose deferred allowance had under 57 B of headroom" };
const LEAN_RULE = { bytes: 405, why: "lane 4 audit: the Floor and the River added each flagged window's whole premium to its majority side, so a 510k ask against 490k bid window read as 100% bullish while the Network read it as +2%; both now add the window's ask, bid and unattributed dollars (the Network's rule) and the River colours a sphere by the Now list's rule, which costs 399 B in the two deferred files, and the earnings copy that now names its unit (\"within 21 sessions\", 4 B longer than \"within 30 days\") costs 4 B in flows-market-below.js, 403 B together, measured with node tests/flows-weight.mjs" };
const ASK_RULE = { bytes: 215, why: "lane 4 audit: the ticker printed its alert card's Ask side as the ask dollars over the whole premium, 38% for a name whose ask-side attribution is 75% of the part the feed sided, while the Unusual page prints the sided share; the card now prints the site's one rule through F.askSaid with its sided share and withholds the figure from a card written before the change, which costs about 210 B of flows-ticker.js, measured with node tests/flows-weight.mjs" };
const DESK_FORWARD = { bytes: 9900, gzip: 3350, why: "Premium Desk decisions 1 and 2: flows-desk.js reads the server's forward records and cut (bandOf and winHalf, the delta and Win % bands, the forward sentences, the cut note: 6.5 KB raw, 1.9 KB gzip) and the browser bundle gains carryOf, deltaBand, lineCompare, winRange and outsideRange with the card's forward-aware frame (2.5 KB raw, 1.1 KB gzip), measured against 8b47e40, plus the 1 KiB of headroom the floor requires; the early-exercise correction then added the slope t-statistic, the ramp and the flag to the bundle and one forward sentence to flows-desk.js, 150 B of gzip over the first measure, and the visible note on how the short-call list was cut (one status line, 0.7 KB raw, 0.2 KB gzip, so the phone keeps its first line in view); the short-call chunk is deferred and adds nothing to the eager JavaScript" };
const STRATEGY_BUNDLE = { gzip: 250, why: "Premium Desk decisions 1 and 2: the strategy page loads the same flows-quant.bundle.js as the desk, which gained carryOf, deltaBand, lineCompare, winRange and outsideRange (+2.5 KB raw, +1.1 KB gzip); raw JavaScript stayed inside its ceiling and only the gzip ceiling had less than 1.1 KB of room, measured against 8b47e40; the early-exercise correction (the slope t-statistic, the ramp, the flag) then added another 0.15 KB of gzip to the same bundle" };
const DESK_CALLS = { bytes: 2500, why: "Premium Desk decisions 1 and 2: the deferred short-call chunk reads the server's cut and forward records (the lazy engine for cut rows, the bands in the Net delta and Win % cells, the neighbouring-quote range and its information line, the delta floor in the formula, the EV label and the band column of the export), 2.5 KB raw over 8b47e40; it adds nothing to the eager JavaScript" };
const GLASS_BYTES_PLAIN = (GLASS_V3.bytes + GLASS_LENS.bytes + GLASS_SITE.bytes) / 1024;
const COLD_GROUND = { bytes: 500, gzip: 150, why: "the cold ground of design 2 and the two edge-fade masks of its top bar are colour values, and the design sheet may hold none, so the three tokens sit in the token block of flows.css, which every Flows route links: 488 B raw and 141 B gzip on each page, measured against cf6b0b73" };
const GATE_TWO_SIDED = { readBytes: 247, readGzip: 92, quantBytes: 341, quantGzip: 103, why: "the gate draws a fit within eight points of its mids that sits inside the spread of four in five of its two-sided quotes (insideWideQuotes and its three lines in the gate leaf, which rides in the read bundle: 21,776 to 22,023 B raw on the ticker), and the fitter counts two-sided quotes apart (fitStats and twoSidedOf in the browser bundle: 71,852 to 72,193 B raw on the desk and the strategy lab), measured against 67277006" };
const CURVE_GATE = { bytes: 3759, gzip: 1439, why: "the Fire & Forget gate on the ticker: the gate leaf rides in the read bundle (16,818 to 18,548 B raw, its five reason sentences among them), the glance marks, names and draws a withheld expiry and reads the opening expiry and the path clock from the leaf (91,322 to 92,893 B), and the ticker gates Two worlds, the Smile view and the flow path labels (274,844 to 275,302 B); 1,439 B gzip in all" };
const GLASS_BYTES = (GLASS_V3.bytes + GLASS_LENS.bytes + GLASS_SITE.bytes + GLASS_REBASE.bytes) / 1024;
const GLASS_GZIP = (GLASS_V3.gzip + GLASS_LENS.gzip + GLASS_SITE.gzip) / 1024;
const GLASS_V3_TICKER = { bytes: 219, gzip: 37, why: "design v3 Lane 1: the ticker's strip, rail and chart panels take the sheen, the caustic and the lift in flows-ticker.css" };
const KERNEL_LIMIT = { kib: 4.0, decision: "F-07 PR 1 measured FlowsUI.defer at 1.6 KB where section 2.10 ruling 8 counted 0.9 KB, so the V and L share of the kernel is stated as 3.8 KB instead of 3.1; UX-2026-12-19r6 moved focus to the slot and announced the result of a Retry, which takes FlowsUI.defer to 1.8 KB and the share to 4.0 KB" };

const CEILING_KIB = {
  tickerPage: 411 + (6504 + 752) / 1024 + (411 + 6504 / 1024 + 2310 / 1024) - (411 + 6504 / 1024) + (411 + 6504 / 1024 + 2310 / 1024 + 265 / 1024) - (411 + 6504 / 1024 + 2310 / 1024) + (411 + 6504 / 1024 + 2310 / 1024 + 265 / 1024 - 65 / 1024) - (411 + 6504 / 1024 + 2310 / 1024 + 265 / 1024) + 405 / 1024 + 64 / 1024 + 702 / 1024 + 56300 / 1024 + 2400 / 1024 + 32000 / 1024 + 2348 / 1024 + 210 / 1024 + 1400 / 1024 + 5700 / 1024 + 2500 / 1024 + 2895 / 1024 + 1300 / 1024 + 2200 / 1024 + 256 / 1024 + NN_KERNEL.bytes / 1024 + NN_TICKER.bytes / 1024 + NETWORK_TICKER.bytes / 1024 + RT_STAMP.bytes / 1024 + 1000 / 1024 + CURVE_GATE.bytes / 1024 + FRESH_MIRROR.bytes / 1024 + EVENT_MOVE_WHY.bytes / 1024,
  overviewPage: 246 + 1483 / 1024 + (246 + 2327 / 1024) - (246) + (246 + 2327 / 1024 + 265 / 1024) - (246 + 2327 / 1024) + (246 + 2327 / 1024 + 265 / 1024 - 958 / 1024) - (246 + 2327 / 1024 + 265 / 1024) + 2322 / 1024 + 3600 / 1024 + 3900 / 1024 + 442 / 1024 + NN_KERNEL.bytes / 1024 + NN_HOME.bytes / 1024 + HOME_BENTO.bytes / 1024 + 9 / 1024 + RT_STAMP.bytes / 1024,
  sidePage: 230 + 7778 / 1024 + (230 + 7778 / 1024 + 2327 / 1024) - (230 + 7778 / 1024) + (230 + 7778 / 1024 + 2327 / 1024 + 265 / 1024) - (230 + 7778 / 1024 + 2327 / 1024) + 2322 / 1024 + 608 / 1024 + 608 / 1024 + 1536 / 1024 + 1470 / 1024 + 442 / 1024 + NN_KERNEL.bytes / 1024 + RT_STAMP.bytes / 1024 + FRESH_MIRROR.bytes / 1024,
  watchPage: 230 + 7778 / 1024 + (230 + 7778 / 1024 + 2327 / 1024) - (230 + 7778 / 1024) + (230 + 7778 / 1024 + 2327 / 1024 + 265 / 1024) - (230 + 7778 / 1024 + 2327 / 1024) + 2322 / 1024 + 608 / 1024 + 608 / 1024 + 1536 / 1024 + 1470 / 1024 + 442 / 1024 + NN_KERNEL.bytes / 1024 + RT_STAMP.bytes / 1024 + FRESH_MIRROR.bytes / 1024,
  deskPage: 243 + 7093 / 1024 + (243 + 7093 / 1024 + 2327 / 1024) - (243 + 7093 / 1024) + (243 + 7093 / 1024 + 2327 / 1024 + 265 / 1024) - (243 + 7093 / 1024 + 2327 / 1024) + 2010 / 1024 + 360 / 1024 + 8400 / 1024 + 442 / 1024 + 10050 / 1024 + 128 / 1024 + NN_KERNEL.bytes / 1024 + DESK_FORWARD.bytes / 1024 + 165 / 1024 + 1700 / 1024,
  strategyPage: 261 + 5786 / 1024 + (261 + 5786 / 1024 + 2327 / 1024) - (261 + 5786 / 1024) + (261 + 5786 / 1024 + 2327 / 1024 + 265 / 1024) - (261 + 5786 / 1024 + 2327 / 1024) + 2010 / 1024 + 442 / 1024 + NN_KERNEL.bytes / 1024,
  marketPage: 213 + 293 / 1024 + (213 + 2327 / 1024) - (213) + (213 + 2327 / 1024 + 265 / 1024) - (213 + 2327 / 1024) + (213 + 2327 / 1024 + 265 / 1024 - 939 / 1024) - (213 + 2327 / 1024 + 265 / 1024) + 2322 / 1024 + 846 / 1024 + 846 / 1024 + 9.5 + 442 / 1024 + NN_KERNEL.bytes / 1024 + 191 / 1024 + 300 / 1024 + RT_STAMP.bytes / 1024 + 784 / 1024,
  networkPage: 125,
  nowPage: 129,
  unusualPage: 191 + (191 + 2327 / 1024) - (191) + (191 + 2327 / 1024 + 265 / 1024) - (191 + 2327 / 1024) + (191 + 2327 / 1024 + 265 / 1024 - 314 / 1024) - (191 + 2327 / 1024 + 265 / 1024) + 2322 / 1024 + 2000 / 1024 + 1300 / 1024 + 2400 / 1024 + 442 / 1024 + NN_KERNEL.bytes / 1024 + 700 / 1024 + 1306 / 1024 + RT_STAMP.bytes / 1024,
  eventsPage: 155 + 5786 / 1024 + (155 + 5786 / 1024 + 2327 / 1024) - (155 + 5786 / 1024) + (155 + 5786 / 1024 + 2327 / 1024 + 265 / 1024) - (155 + 5786 / 1024 + 2327 / 1024) + 2010 / 1024 + NN_KERNEL.bytes / 1024,
  rotationPage: 96,
  waterfallPage: 157.8,
  flows2Page: 96 + 4,
  atlasPage: 82,
  movesPage: 151 + 5522 / 1024 + 442 / 1024 + 320 / 1024 + 64 / 1024 + NN_KERNEL.bytes / 1024 + MOVES_PARTS.bytes / 1024 + MOVES_SECTORS.bytes / 1024 + 144 / 1024 + MOVES_EARNINGS.bytes / 1024 + RT_STAMP.bytes / 1024 + FLOWLAB_LINK.movesBytes / 1024,
  ledgerPage: 82.6 + LEDGER_PAGE.bytes / 1024 + LEDGER_HOOKS.bytes / 1024 + FRESH_MIRROR.bytes / 1024,
  flowlabPage: 135.2 + FLOWLAB_PAGE.bytes / 1024,
  macroPage: 182.5,
  politicalPage: 130 + 2010 / 1024 + 700 / 1024 + 442 / 1024 + NN_KERNEL.bytes / 1024,
  positioningPage: 116.6,
  loginPage: 5,
  aboutPage: 5,
  notFoundPage: 5,
  statusPage: 80 + 1792 / 1024 + 24.5 + 9 + 442 / 1024 + STATUS_RAISE.bytes / 1024 + NN_KERNEL.bytes / 1024,
};

const GZIP_KIB = {
  tickerPage: 125 + (2126 + 226) / 1024 + (125 + 2126 / 1024 + 821 / 1024) - (125 + 2126 / 1024) + (125 + 2126 / 1024 + 821 / 1024 + 101 / 1024) - (125 + 2126 / 1024 + 821 / 1024) + 150 / 1024 + 15600 / 1024 + 800 / 1024 + 8800 / 1024 + 736 / 1024 + 420 / 1024 + 3500 / 1024 + 1618 / 1024 + NN_KERNEL.gzip / 1024 + NN_TICKER.gzip / 1024 + CURVE_GATE.gzip / 1024 + EVENT_MOVE_WHY.gzip / 1024,
  overviewPage: 82 - 7712 / 1024 + (82 - 7712 / 1024 + 830 / 1024) - (82 - 7712 / 1024) + (82 - 7712 / 1024 + 830 / 1024 + 101 / 1024) - (82 - 7712 / 1024 + 830 / 1024) + (82 - 7712 / 1024 + 830 / 1024 + 101 / 1024 - 288 / 1024) - (82 - 7712 / 1024 + 830 / 1024 + 101 / 1024) + 722 / 1024 + 1800 / 1024 + 1350 / 1024 + 149 / 1024 + NN_KERNEL.gzip / 1024 + NN_HOME.gzip / 1024 + HOME_BENTO.gzip / 1024,
  sidePage: 69 + 2571 / 1024 + (69 + 2571 / 1024 + 830 / 1024) - (69 + 2571 / 1024) + (69 + 2571 / 1024 + 830 / 1024 + 101 / 1024) - (69 + 2571 / 1024 + 830 / 1024) + 722 / 1024 + 428 / 1024 + 428 / 1024 + 450 / 1024 + 149 / 1024 + NN_KERNEL.gzip / 1024,
  watchPage: 69 + 2571 / 1024 + (69 + 2571 / 1024 + 830 / 1024) - (69 + 2571 / 1024) + (69 + 2571 / 1024 + 830 / 1024 + 101 / 1024) - (69 + 2571 / 1024 + 830 / 1024) + 722 / 1024 + 428 / 1024 + 428 / 1024 + 450 / 1024 + 149 / 1024 + NN_KERNEL.gzip / 1024,
  deskPage: 80 + 1937 / 1024 + (80 + 1937 / 1024 + 830 / 1024) - (80 + 1937 / 1024) + (80 + 1937 / 1024 + 830 / 1024 + 101 / 1024) - (80 + 1937 / 1024 + 830 / 1024) + (80 + 1937 / 1024 + 830 / 1024 + 101 / 1024 + 10 / 1024) - (80 + 1937 / 1024 + 830 / 1024 + 101 / 1024) + 641 / 1024 + 680 / 1024 + 2900 / 1024 + 184 / 1024 + 1480 / 1024 + 64 / 1024 + NN_KERNEL.gzip / 1024 + DESK_FORWARD.gzip / 1024 + 500 / 1024,
  strategyPage: 83 + 1932 / 1024 + (83 + 1932 / 1024 + 830 / 1024) - (83 + 1932 / 1024) + (83 + 1932 / 1024 + 830 / 1024 + 101 / 1024) - (83 + 1932 / 1024 + 830 / 1024) + 641 / 1024 + 149 / 1024 + NN_KERNEL.gzip / 1024 + STRATEGY_BUNDLE.gzip / 1024 + STRIP_NAV.jsGzip / 1024,
  marketPage: 76 - 10914 / 1024 + (76 - 10998 / 1024 + 830 / 1024) - (76 - 10998 / 1024) + (76 - 10998 / 1024 + 830 / 1024 + 101 / 1024) - (76 - 10998 / 1024 + 830 / 1024) + (76 - 10998 / 1024 + 830 / 1024 + 101 / 1024 - 322 / 1024) - (76 - 10998 / 1024 + 830 / 1024 + 101 / 1024) + 722 / 1024 + 3.3 + 149 / 1024 + NN_KERNEL.gzip / 1024,
  networkPage: 39,
  nowPage: 40.3,
  unusualPage: 87 - 30788 / 1024 + (87 - 30788 / 1024 + 830 / 1024) - (87 - 30788 / 1024) + (87 - 30788 / 1024 + 830 / 1024 + 101 / 1024) - (87 - 30788 / 1024 + 830 / 1024) + 722 / 1024 + 2000 / 1024 + 149 / 1024 + NN_KERNEL.gzip / 1024 + 200 / 1024 + 531 / 1024 + 100 / 1024,
  eventsPage: 34 + 1932 / 1024 + (34 + 1932 / 1024 + 830 / 1024) - (34 + 1932 / 1024) + (34 + 1932 / 1024 + 830 / 1024 + 101 / 1024) - (34 + 1932 / 1024 + 830 / 1024) + (34 + 1932 / 1024 + 830 / 1024 + 101 / 1024 - 98 / 1024) - (34 + 1932 / 1024 + 830 / 1024 + 101 / 1024) + 641 / 1024 + 2000 / 1024 + 149 / 1024 + 500 / 1024 + NN_KERNEL.gzip / 1024,
  rotationPage: 30.8,
  waterfallPage: 49.6,
  flows2Page: 29.9 + 1.5,
  atlasPage: 26,
  movesPage: 47.5 + 1122 / 1024 + 149 / 1024 + NN_KERNEL.gzip / 1024 + MOVES_PARTS.gzip / 1024 + MOVES_SECTORS.gzip / 1024 + MOVES_PARTS.gzip / 1024 + MOVES_SECTORS.gzip / 1024 + MOVES_EARNINGS.gzip / 1024,
  ledgerPage: 27 + LEDGER_PAGE.gzip / 1024 + LEDGER_HOOKS.gzip / 1024,
  flowlabPage: 42.1 + FLOWLAB_PAGE.gzip / 1024,
  macroPage: 55.5,
  politicalPage: 41.5 + 641 / 1024 + 149 / 1024 + NN_KERNEL.gzip / 1024,
  positioningPage: 37.1,
  loginPage: 3,
  aboutPage: 3,
  notFoundPage: 3,
  statusPage: 27 + 9.5 + NN_KERNEL.gzip / 1024,
};

const CSS_KIB = {
  tickerPage: 103 + (565 + 1294) / 1024 + 1861 / 1024 + 320 / 1024 + 2107 / 1024 + 9900 / 1024 + 12150 / 1024 + 6400 / 1024 + 1030 / 1024 + 3600 / 1024 + 1286 / 1024 + GLASS_BYTES + GLASS_V3_TICKER.bytes / 1024 + NN_FLOWS_CSS.bytes / 1024 + NN_IDENTITY.ticker.bytes / 1024,
  overviewPage: 104 + (779 + 11690) / 1024 + 300 / 1024 + 1700 / 1024 + 15400 / 1024 + 800 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024 + NN_IDENTITY.overview.bytes / 1024 + HOME_BENTO.cssBytes / 1024,
  sidePage: 102 + 565 / 1024 + 1700 / 1024 + 2400 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  watchPage: 102 + 565 / 1024 + 1700 / 1024 + 2400 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  deskPage: 111 + 880 / 1024 + 1700 / 1024 + 8600 / 1024 + (1180 + SKIP_FOCUS.bytes) / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024 + 63 / 1024 + STRIP_NAV.css / 1024,
  strategyPage: 111 + 880 / 1024 + 1700 / 1024 + 640 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024 + 32 / 1024 + 69 / 1024 + STRIP_NAV.css / 1024,
  marketPage: 94 + 1263 / 1024 + 1230 / 1024 + 160 / 1024 + 13.4 + 8.5 + 2000 / 1024 + 5.8 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024 + 842 / 1024 + 160 / 1024 + 41 / 1024 + HOME_FIT.mapCss / 1024,
  networkPage: 96,
  nowPage: 90,
  unusualPage: 113 + 5007 / 1024 + 1700 / 1024 + 6000 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  eventsPage: 105 + 565 / 1024 + 160 / 1024 + 367 / 1024 + 367 / 1024 + 1500 / 1024 + 4700 / 1024 + 200 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  rotationPage: 97.7,
  waterfallPage: 106,
  flows2Page: 97.7 + 1.1,
  atlasPage: 90,
  movesPage: 95.5 + 1700 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024 + MOVES_SECTORS.cssBytes / 1024,
  ledgerPage: 86.5 + LEDGER_PAGE.cssBytes / 1024,
  flowlabPage: 86.5 + FLOWLAB_PAGE.cssBytes / 1024,
  macroPage: 104.5,
  politicalPage: 103 + 1700 / 1024 + 400 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  positioningPage: 136.2,
  loginPage: 80 + 565 / 1024 + 1700 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  aboutPage: 81 + 565 / 1024 + 1700 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  notFoundPage: 81 + 565 / 1024 + 1700 / 1024 + GLASS_BYTES + NN_FLOWS_CSS.bytes / 1024,
  statusPage: 82 + 7.5 + 5.5 + 1700 / 1024 + GLASS_BYTES_PLAIN + NN_FLOWS_CSS.bytes / 1024,
};

const CSS_GZIP_KIB = {
  tickerPage: 23 + (64 + 269) / 1024 + 308 / 1024 + 1400 / 1024 + 2900 / 1024 + 2700 / 1024 + 248 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + GLASS_V3_TICKER.gzip / 1024 + NN_FLOWS_CSS.gzip / 1024 + NN_IDENTITY.ticker.gzip / 1024,
  overviewPage: 23 + (100 + 2592) / 1024 + 400 / 1024 + 2400 / 1024 + 150 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024 + NN_IDENTITY.overview.gzip / 1024 + HOME_BENTO.cssGzip / 1024 + 11 / 1024 + HOME_FIT.cssGzip / 1024,
  sidePage: 22 + 64 / 1024 + 400 / 1024 + 150 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024 + 27 / 1024,
  watchPage: 22 + 64 / 1024 + 400 / 1024 + 150 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024 + 27 / 1024,
  deskPage: 24 + 64 / 1024 + 400 / 1024 + 1500 / 1024 + 113 / 1024 + 64 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024 + STRIP_NAV.gzip / 1024,
  strategyPage: 24 + 64 / 1024 + 400 / 1024 - 17 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024 + STRIP_NAV.gzip / 1024,
  marketPage: 21 + 206 / 1024 + 2516 / 1024 + 2516 / 1024 + 300 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024 + 408 / 1024 + 60 / 1024 + 21 / 1024 + 8 / 1024,
  networkPage: 21,
  nowPage: 21,
  unusualPage: 25 + 599 / 1024 + 400 / 1024 + 1800 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024,
  eventsPage: 23 + 64 / 1024 + 400 / 1024 + 1800 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024,
  rotationPage: 23.5,
  waterfallPage: 24,
  flows2Page: 22.6,
  atlasPage: 21.3,
  movesPage: 21 + 400 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024 + MOVES_SECTORS.cssGzip / 1024,
  ledgerPage: 18.6 + LEDGER_PAGE.cssGzip / 1024,
  flowlabPage: 18.6 + FLOWLAB_PAGE.cssGzip / 1024,
  macroPage: 24.5,
  politicalPage: 23.5 + 400 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024,
  positioningPage: 28.2,
  loginPage: 18 + 64 / 1024 + 400 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024,
  aboutPage: 18 + 64 / 1024 + 400 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024,
  notFoundPage: 18 + 64 / 1024 + 400 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024,
  statusPage: 18 + 4 + 400 / 1024 + (GLASS_V3.gzip + GLASS_REBASE.gzip) / 1024 + NN_FLOWS_CSS.gzip / 1024,
};

const FORMAT_CORE = { od: "MATH-1", bytes: 1737, gzip: 543, why: "lane 2 math audit: flows-ui.js carries the one rounding rule of shared/flows-display-round.js (fixedHalfUp, formatFixed, formatScaled and the unit floors, 1,344 B), F.strike and F.etDay (228 B) and the guards that make an unreadable number throw or answer null instead of printing a zero (165 B), measured as 71,076 to 72,813 B raw and 22,524 to 23,067 B gzip, so every route that ships flows-ui.js grows by it; the browser imports nothing, so the copy is the price of one rounding rule that tests/math-format.mjs holds equal to the leaf" };
const TICKER_DEALER_LABELS = { bytes: 1595, gzip: 601, why: "lane 2 math audit: the ticker's Dealers tiles state their convention (dollars per 1% move, over dollar average daily volume, the feed's sign) in long text with an information button, the zero-gamma line counts its crossings, and the ticker's rounding sites call the shared rule, measured as 263,737 to 265,332 B raw and 77,181 to 77,782 B gzip" };
const TICKER_PRINTS_MOVE = { bytes: 1137, gzip: 322, why: "lane 2 math audit: the ticker lists canceled prints after the live ones with their own count and sentence, names the feed's end-of-week move and the one-standard-deviation move by what each is, and states the convention and the zero-gamma assumption in the chip facts, measured as 265,332 to 266,469 B raw and 77,782 to 78,104 B gzip" };
const BOARD_MOVE_LABEL = { bytes: 280, gzip: 80, why: "lane 2 math audit: the board's Move column title, cell tooltip and legend line say it is one standard deviation of 30-day implied volatility over the board's horizon on a 252-session year, a priced range and not a forecast, measured as 85,645 to 85,925 B raw and 24,959 to 25,039 B gzip in flows-board.js" };
const NO_UI_ROUTES = new Set(["loginPage", "aboutPage", "notFoundPage"]);
for (const name of Object.keys(CEILING_KIB)) {
  if (NO_UI_ROUTES.has(name)) continue;
  if (name !== "eventsPage") CEILING_KIB[name] += FORMAT_CORE.bytes / 1024;
  GZIP_KIB[name] += FORMAT_CORE.gzip / 1024;
}
const HORIZON_CORE = { od: "LANE-4", bytes: 1867, gzip: 677, why: "lane 4: flows-ui.js carries the page copy of the earnings state (F.earn, F.earnIn), of the sessions elapsed since the nightly (F.elapsed) and of the window sentence (F.horizon), 72,813 to 74,680 B raw and 23,120 to 23,797 B gzip, because the Moves page, Home's Leaders, Market's Volatility lens and Skyline and the ticker's Move lab each used to carry the number 21 and now read the window and the report-session column from the universe payload; the state has two candidate reaction sessions for a report whose time is not stated (F.later, which reads the carried map of unstated forward reports with the horizon it is complete through, so that a report missing from a cut map is never taken as stated, is 287 B of the 1,867; 337 B are the two-candidate rule and the by-membership elapsed count), and one copy in the kernel, held equal to shared/flows-horizon.js over 218,790 cells by tests/flows-horizon.mjs, replaces five" };
for (const name of Object.keys(CEILING_KIB)) {
  if (NO_UI_ROUTES.has(name)) continue;
  if (name !== "eventsPage") CEILING_KIB[name] += HORIZON_CORE.bytes / 1024;
  GZIP_KIB[name] += HORIZON_CORE.gzip / 1024;
}
const SIDE_KEEP = { bytes: 298, gzip: 158, why: "owner request of 2026-11-14 (the navigation stays open while switching pages): the shell in flows-ui.js keeps the sidebar's state in the fx_side preference cookie (read, write and clear, one state for the drawer and the rail, aria-expanded and inert from it, focus on the current link of a kept drawer), 74,680 to 74,932 B raw and 23,672 to 23,810 B gzip, on every route that loads the kernel" };
for (const name of Object.keys(CEILING_KIB)) {
  if (NO_UI_ROUTES.has(name)) continue;
  if (name !== "eventsPage") CEILING_KIB[name] += SIDE_KEEP.bytes / 1024;
  GZIP_KIB[name] += SIDE_KEEP.gzip / 1024;
}
const CALIB_READ = { od: "MATH-2", bytes: 331, gzip: 72, why: "second math audit: FlowsUI.calibTag, drawn with no payload at every call site, reads /api/flows/calib once and removes the tag at 100 effective outcomes, 74,680 to 75,011 B, so the Not yet calibrated tag can clear" };
for (const name of Object.keys(CEILING_KIB)) {
  if (NO_UI_ROUTES.has(name)) continue;
  if (name !== "eventsPage") CEILING_KIB[name] += CALIB_READ.bytes / 1024;
  GZIP_KIB[name] += CALIB_READ.gzip / 1024;
}
const EVENTS_RECENT = { od: "LANE-4", bytes: 4498, gzip: 1127, cssBytes: 379, cssGzip: 46, why: "lane 4: the Events page counts the names whose report moved the price on the reaction session and the one before and the names whose report time is not stated, lists the largest movers among those that reacted on the nightly's session in typical days, names those that reacted two to five sessions ago, says why when the report column is withheld, pending or empty, cut or has no window, and prints its window in sessions through a date (flows-events.js 49,488 to 53,986 B raw and 14,009 to 15,136 B gzip, flows-feeds.css 31,209 to 31,588 B raw and 6,129 to 6,175 B gzip); the raw JavaScript ceiling is held by HELD_RAW_KIB, so only gzip and the sheet rise" };
const EVENTS_ER = { od: "WP6", gzip: 160, why: "the Events page asks for the event-risk group after load and marks its week columns by date, a few hundred bytes of the page's own script; the group itself is deferred and counted by DEFERRED" };
GZIP_KIB.eventsPage += (EVENTS_RECENT.gzip + EVENTS_ER.gzip) / 1024;
CSS_KIB.eventsPage += EVENTS_RECENT.cssBytes / 1024;
CSS_GZIP_KIB.eventsPage += EVENTS_RECENT.cssGzip / 1024;
const ER_HALTS_CSS = { od: "WP6-HALTS", cssBytes: 543, cssGzip: 129, why: "the Events page header carries the halts channel's state chip and hides the filter chips on the four event-risk views (flows-feeds.css 33,112 to 33,655 B raw and 6,441 to 6,570 B gzip)" };
CSS_KIB.eventsPage += ER_HALTS_CSS.cssBytes / 1024;
CSS_GZIP_KIB.eventsPage += ER_HALTS_CSS.cssGzip / 1024;
GZIP_KIB.eventsPage += 190 / 1024;
CEILING_KIB.tickerPage += (TICKER_DEALER_LABELS.bytes + TICKER_PRINTS_MOVE.bytes) / 1024;
GZIP_KIB.tickerPage += (TICKER_DEALER_LABELS.gzip + TICKER_PRINTS_MOVE.gzip) / 1024;
const TICKER_LEGEND_TIPS = { bytes: 130, gzip: 105, why: "less text: the ticker chart legend names each layer in a word or two and the longer wording moves into the item's title, so the sentences are still in the file and the file is a few words heavier; the face lost 13 words and a row." };
const TICKER_QUOTES = { od: "DIR-2026-12-05-5", bytes: 858, gzip: 245, why: "the feed in full, the quotes read before the close on the cards: each engine idea's details say when its quotes were read in TRT, how many minutes before the close and against what price, or that they were read after the close and why (858 B raw, 245 B gzip in flows-ticker.js)" };
CEILING_KIB.tickerPage += TICKER_QUOTES.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_QUOTES.gzip / 1024;
CEILING_KIB.tickerPage += TICKER_LEGEND_TIPS.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_LEGEND_TIPS.gzip / 1024;
for (const name of ["sidePage", "watchPage"]) {
  CEILING_KIB[name] += BOARD_MOVE_LABEL.bytes / 1024;
  GZIP_KIB[name] += BOARD_MOVE_LABEL.gzip / 1024;
}
const MEMBER_CSS = { bytes: 1525, gzip: 263, why: "lane 6 member state: flows.css carries the two toolbar buttons the member shell injects (.fx-mem, an icon on a phone and a labelled button from 1100 px), the Watch page's My list action (.fm-act), the disabled export item and the member export menu's width, opaque ground and 44 px size for any coarse pointer, measured as 77,391 to 78,916 B raw and 15,634 to 15,897 B gzip; the action takes the header row's own height so the Watch title and tools do not move when the info button arrives; the dialogs, rows and switch sit in flows-member.css, loaded only when a member opens one" };
const MEMBER_TICKER_CSS = { bytes: 1145, gzip: 220, why: "lane 6 member state: the ticker's star slot is reserved in the server HTML by two rules in flows-ticker.css (a 44 px inline box of no height beside the title and an absolutely placed button inside it), so the subtitle and flags never move when the star arrives, and the star's own rules (size, hover, focus, pressed fill, a dimmer colour while the list cannot be read, forced colours) sit there too so that the star needs no sheet of its own: the ticker pays 1,145 B raw and 220 B gzip of eager style to save the 8 KB sheet and the 13 KB of dialogs and store that every ticker view used to fetch for it" };
const MEMBER_EXPORT_JS = { bytes: 1483, gzip: 510, why: "lane 6 member state: FlowsUI.exportMenu adopts a server-rendered details element (opts.el), fills its items from opts.remote with a quota note that a late answer cannot overwrite, keeps an item with aria-disabled instead of disabled, returns focus to the Export button, and no longer prints the text null when an input is missing, adopts the toggle event that opened it by identity so one opening reads the limit once, ties the limited items to the limit line with aria-describedby, measured as 4,630 to 6,113 B raw on the three routes that load flows-export.js" };
for (const name of Object.keys(CSS_KIB)) {
  CSS_KIB[name] += MEMBER_CSS.bytes / 1024;
  CSS_GZIP_KIB[name] += MEMBER_CSS.gzip / 1024;
}
CSS_KIB.tickerPage += MEMBER_TICKER_CSS.bytes / 1024;
CSS_GZIP_KIB.tickerPage += MEMBER_TICKER_CSS.gzip / 1024;
const RAIL_FIT = { bytes: 790, gzip: 141, why: "shell follow-ups: flows.css sizes the sidebar's rows to the height the rail has (a grid of 26 to 34 px rows per group, a :has floor per group size, tighter headings under 900 px and again under 800 px), 78,168 to 78,958 B raw; every Flows route links flows.css" };
for (const name of Object.keys(CSS_KIB)) { CSS_KIB[name] += RAIL_FIT.bytes / 1024; CSS_GZIP_KIB[name] += RAIL_FIT.gzip / 1024; }
const RAIL_TEN = { bytes: 262, gzip: 28, why: "Rotation: the Market group holds a tenth entry, so flows.css adds the ten-row height floor and tightens the group margins under 850 and 800 px tall so the rail still fits at 1440x820 and 1024x768 with no row under 26 px, 80,483 to 80,745 B raw; every Flows route links flows.css" };
for (const name of ["eventsPage"]) { CSS_KIB[name] += RAIL_TEN.bytes / 1024; CSS_GZIP_KIB[name] += RAIL_TEN.gzip / 1024; }
const PULSE_BEAT = { bytes: 1535 + 380, gzip: 411 + 130, cssBytes: 783 + 240, cssGzip: 74 + 30, why: "the pulse: flows-ui.js beats the freshness pill and the Fire & Forget flame once only when a committed key's write stamp advances (the per-source stamps, the beat counter, the Pulse sentence in the pill's details and freshness.pulse), 75,300 to 76,835 B raw and 24,012 to 24,423 B gzip; flows.css replaces the timer-driven breathing with two one-shot beat animations on the flame, its halo and the pill and puts the flame out while the pill is stale or pending, 78,958 to 79,741 B raw and 15,732 to 15,806 B gzip" };
for (const name of Object.keys(CEILING_KIB)) {
  if (NO_UI_ROUTES.has(name)) continue;
  if (name !== "eventsPage") CEILING_KIB[name] += PULSE_BEAT.bytes / 1024;
  GZIP_KIB[name] += PULSE_BEAT.gzip / 1024;
}
for (const name of Object.keys(CSS_KIB)) { CSS_KIB[name] += PULSE_BEAT.cssBytes / 1024; CSS_GZIP_KIB[name] += PULSE_BEAT.cssGzip / 1024; }
const ORB_SLOT = { bytes: 542, gzip: 117, why: "the Neuron orb docked in the top bar: flows.css reserves the 44 px slot oracleShell puts at the bar's end, lets the bar title give way first (and take no width while a hero hides it) and the freshness label shrink with an ellipsis, and closes the bar's gaps and the freshness button's padding to 4 px on a phone, where the slot also takes 8 px of the gutter, so the orb, its pill and its toast never sit over page content; 78,958 to 79,500 B raw and 15,732 to 15,849 B gzip, on every Flows route that links flows.css" };
for (const name of Object.keys(CSS_KIB)) { CSS_KIB[name] += ORB_SLOT.bytes / 1024; CSS_GZIP_KIB[name] += ORB_SLOT.gzip / 1024; }
for (const name of Object.keys(CSS_KIB)) { CSS_KIB[name] += COLD_GROUND.bytes / 1024; CSS_GZIP_KIB[name] += COLD_GROUND.gzip / 1024; }
const ASSET_MARK = { od: "DIR-2026-12-06-14", cssBytes: 1324, cssGzip: 320, tickerBytes: 673, tickerGzip: 227, tickerCss: 44, tickerCssGzip: 23, helperKib: 4, g2Bytes: 2737, g2Gzip: 231, why: "names and logos for every asset: flows.css gains the .ui-logo box every page can use (a reserved square, the light tile behind an image, the monogram, twelve tints, forced colours), the ticker's head places the mark and repaints its name when the list arrives, and flows-asset.js is one small script the route adds after the kernel only while FLOWS_ASSETS is on" };
for (const name of Object.keys(CSS_KIB)) { CSS_KIB[name] += ASSET_MARK.cssBytes / 1024; CSS_GZIP_KIB[name] += ASSET_MARK.cssGzip / 1024; }
CSS_KIB.tickerPage += ASSET_MARK.tickerCss / 1024;
CSS_GZIP_KIB.tickerPage += ASSET_MARK.tickerCssGzip / 1024;
CEILING_KIB.tickerPage += ASSET_MARK.tickerBytes / 1024;
GZIP_KIB.tickerPage += ASSET_MARK.tickerGzip / 1024;
CEILING_KIB.tickerPage += GATE_TWO_SIDED.readBytes / 1024;
GZIP_KIB.tickerPage += GATE_TWO_SIDED.readGzip / 1024;
for (const page of ["deskPage", "strategyPage"]) {
  CEILING_KIB[page] += GATE_TWO_SIDED.quantBytes / 1024;
  GZIP_KIB[page] += GATE_TWO_SIDED.quantGzip / 1024;
}
const LOGO_FRAME = { od: "DIR-2026-12-07-27", cssBytes: 65, cssGzip: 40, helperBytes: 415, why: "the owner's direction of 2026-12-07, item 27, every logo filling its G2 box: flows.css gains the rule that draws a framed logo edge to edge with no padding (65 B raw on every route), and flows-asset.js reads the names list's framed flag and marks the box (3,779 to 4,194 B raw, on a page only while FLOWS_ASSETS is on)" };
for (const name of Object.keys(CSS_KIB)) { CSS_KIB[name] += LOGO_FRAME.cssBytes / 1024; CSS_GZIP_KIB[name] += LOGO_FRAME.cssGzip / 1024; }
for (const name of ["deskPage", "sidePage", "watchPage"]) {
  CEILING_KIB[name] += MEMBER_EXPORT_JS.bytes / 1024;
  GZIP_KIB[name] += MEMBER_EXPORT_JS.gzip / 1024;
}
const RT_HALTS = { od: "WP6-HALTS", bytes: 884, gzip: 206, routes: ["marketPage", "movesPage", "networkPage", "nowPage", "overviewPage", "sidePage", "tickerPage", "unusualPage", "watchPage"], why: "WP6 halts channel: the rail client carries the sixth topic (its ring, grace and default list), a heartbeat that tells a page when the channel's state turns, and the halts() adapter the Events page reads; flows-rt.js is eager on these nine routes, so each carries the same bytes" };
for (const name of RT_HALTS.routes) {
  CEILING_KIB[name] += RT_HALTS.bytes / 1024;
  GZIP_KIB[name] += RT_HALTS.gzip / 1024;
}
const RT_PRINTS = { od: "DIR-2026-12-07-26", bytes: 805, gzip: 204, routes: RT_HALTS.routes, why: "the owner's direction of 2026-12-07, item 26, use far more of the feed's socket: the rail client carries the seventh topic, tr (every option print of the name a member reads, classified in the hub), as rows keyed by name with the newest kept, and the prints() reader the ticker's live layer calls; flows-rt.js is eager on these nine routes, so each carries the same bytes" };
for (const name of RT_PRINTS.routes) {
  CEILING_KIB[name] += RT_PRINTS.bytes / 1024;
  GZIP_KIB[name] += RT_PRINTS.gzip / 1024;
}
const TICKER_PRINTS = { od: "DIR-2026-12-07-26", bytes: 6, gzip: 4, deferredBytes: 2477, why: "the same direction on a name's page: flows-ticker.js asks the rail for tr (6 B eager), and the deferred live layer adds the net of calls bought and puts sold to the Flow card's foot, with its sentence in the title and the description (since when the hub listened, the share with a side, by side, taker delta, sweeps, gaps and what was left out): 15,799 to 18,276 B raw in flows-ticker-live.js" };
CEILING_KIB.tickerPage += TICKER_PRINTS.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_PRINTS.gzip / 1024;
const RT_NETFLOW = { od: "DIR-2026-12-07-26", bytes: 607, gzip: 106, routes: RT_HALTS.routes, why: "the same direction, the next channel: the rail client carries the eighth topic, nf (the feed's own running total of a name's net premium for the session, net_flow:<T>), as rows keyed by name with the newest kept, and the netFlow() reader the ticker's live layer calls; flows-rt.js is eager on these nine routes, so each carries the same bytes" };
for (const name of RT_NETFLOW.routes) {
  CEILING_KIB[name] += RT_NETFLOW.bytes / 1024;
  GZIP_KIB[name] += RT_NETFLOW.gzip / 1024;
}
const TICKER_NETFLOW = { od: "DIR-2026-12-07-26", bytes: 6, gzip: 2, deferredBytes: 2019, why: "the same direction on a name's page: flows-ticker.js asks the rail for nf (6 B eager), and the deferred live layer puts the feed's running session total on the Flow card's figure while the stream is live, with a sentence that says whose total it is, when, and its calls and puts parts: 18,276 to 20,295 B raw in flows-ticker-live.js" };
CEILING_KIB.tickerPage += TICKER_NETFLOW.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_NETFLOW.gzip / 1024;
const RT_STRIKES = { od: "DIR-2026-12-07-26", bytes: 1231, gzip: 297, routes: RT_HALTS.routes, why: "the same direction, the ninth topic: the rail client carries gs (dealer gamma by strike and expiry of a name, gex_strike_expiry:<T>) as rows keyed by name, expiry and strike, each with its own stamp, and offers gammaStrikes(ticker) in dollars by expiry" };
for (const name of RT_STRIKES.routes) {
  CEILING_KIB[name] += RT_STRIKES.bytes / 1024;
  GZIP_KIB[name] += RT_STRIKES.gzip / 1024;
}
const TICKER_STRIKES = { od: "DIR-2026-12-07-26", bytes: 2322, gzip: 797, deferredBytes: 1201, why: "the same direction on a name's page: flows-ticker.js asks the rail for gs (6 B eager), the glance draws the chosen expiry's gamma bars from the feed's live book when it covers four in five of the card's strikes and its scale is within a half and twice the nightly book's, and says live, when and how many strikes, or why the nightly book stands (2,316 B eager), and the deferred live layer hands it the live book and repaints the rail at most every five seconds" };
CEILING_KIB.tickerPage += TICKER_STRIKES.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_STRIKES.gzip / 1024;
const RT_FALL = { od: "DIR-2026-12-07-30", bytes: 458, gzip: 90, routes: RT_HALTS.routes, why: "the owner's direction of 2026-12-07, item 30, a Waterfall of the option prints with the shape of informed buying: the rail client carries the tenth topic, wf (the flagged prints the hub's rule scores on the all-names prints channel), as an append ring of 500 with its grace, and the waterfall() reader the Waterfall page calls; flows-rt.js is eager on these nine routes, so each carries the same bytes (39,676 to 40,134 raw)" };
for (const name of RT_FALL.routes) {
  CEILING_KIB[name] += RT_FALL.bytes / 1024;
  GZIP_KIB[name] += RT_FALL.gzip / 1024;
}
const RT_ALERTS = { od: "DIR-2026-12-07-30", bytes: 1074, gzip: 172, routes: RT_HALTS.routes, why: "the same direction, item 30, strong flags caught on every page: the rail client carries the eleventh topic, wn (the strong Waterfall clusters the hub derives from the book, with the Neuron's note attached), merged latest-wins by cluster and capped at the 60 newest, its grace, the fallAlerts() reader the Neuron's orb calls, and a quiet subscription that registers no freshness entry so the topic never moves a page's pill; flows-rt.js is eager on these nine routes, so each carries the same bytes (40,134 to 41,208 raw)" };
for (const name of RT_ALERTS.routes) {
  CEILING_KIB[name] += RT_ALERTS.bytes / 1024;
  GZIP_KIB[name] += RT_ALERTS.gzip / 1024;
}
const FALL_PAGE_ALERTS = { od: "DIR-2026-12-07-30", bytes: 666 + RT_ALERTS.bytes, gzip: 249 + RT_ALERTS.gzip, why: "the Waterfall page opens the cluster its address names (#ck=, the link on an orb card: it sets the page's name and side filters and selects the cluster's best print once the cluster is in a frame), flows-waterfall.js 34,598 to 35,264 B raw, and it loads the rail client eagerly, so it carries the strong-cluster topic's bytes like the nine routes above" };
CEILING_KIB.waterfallPage += FALL_PAGE_ALERTS.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_PAGE_ALERTS.gzip / 1024;
const HOME_LIVE_READ = { od: "N4", bytes: 2954, gzip: 829, cssBytes: 642, why: "the Neuron's live read on Home (always on, the owner's direction of 2026-12-07): flows-overview.js asks GET /api/flows/neuron-live at load and on the session heartbeat at most once in 55 s, and while the newest note is under forty minutes old it writes the note into the Neuron tile, its stretch in TRT in a Live chip and its provenance under More, restoring the session summary after (2,954 B raw, 829 B gzip: 116,552 to 119,506 B); flows-home.css draws the chip (642 B); the curve sheet's share is weighed with the design sheets below" };
const HOME_PRICE_LINE = { od: "N7", bytes: 1777, gzip: 609, why: "the Bullish and Bearish rows draw each name's daily close over its last 50 sessions in the cell the score strip held: priceInto draws the line from one read of /api/flows/closes for the names on screen (up to 30, one request, held until the lists have drawn), trackInto keeps only the cross tag, and a name with no usable closes prints a dash with the route's own reason in its title (1,777 B raw, 609 B gzip: 119,506 to 121,283 B and 35,925 to 36,534 B)" };
CEILING_KIB.overviewPage += HOME_PRICE_LINE.bytes / 1024;
GZIP_KIB.overviewPage += HOME_PRICE_LINE.gzip / 1024;
CEILING_KIB.overviewPage += HOME_LIVE_READ.bytes / 1024;
GZIP_KIB.overviewPage += HOME_LIVE_READ.gzip / 1024;
CSS_KIB.overviewPage += HOME_LIVE_READ.cssBytes / 1024;
const HOME_NIGHT_READ = { od: "N4", bytes: 8417, gzip: 1931, cssBytes: 1116, cssGzip: 148, why: "the Neuron's overnight read on Home: the server draws the lead note in the Neuron tile and keeps the board summary in an inert template, and flows-overview.js takes the summary out of it at boot, arms one timer for the next open and gives the summary back then, builds the same tile and the More sheet's list of both boards' names when a read arrives on the page's own poll (a page left open across the nightly), steps aside for a fresh live note and keeps the old-summary note on the summary (8,417 B raw, 1,931 B gzip: 119,506 to 127,923 B); flows-home.css lays out the chip, the two boards' lists and their tags (1,116 B raw, 148 B gzip: 59,212 to 60,328 B and 10,230 to 10,378 B)" };
CEILING_KIB.overviewPage += HOME_NIGHT_READ.bytes / 1024;
GZIP_KIB.overviewPage += HOME_NIGHT_READ.gzip / 1024;
CSS_KIB.overviewPage += HOME_NIGHT_READ.cssBytes / 1024;
CSS_GZIP_KIB.overviewPage += HOME_NIGHT_READ.cssGzip / 1024;
const HOME_NET_PAGE = { od: "SPEED-7", bytes: 136, gzip: 20, why: "on a phone Home's flow network waits for its own page: at the s fit netWant answers nothing while the network's tile is not on the open page and the sheet does not hold it, netApply ignores that answer, and setPage asks again when a page opens, so Now loads neither flows-net.js nor flows-net-map.js (129,700 to 129,836 B raw, 38,694 to 38,714 B gzip)" };
CEILING_KIB.overviewPage += HOME_NET_PAGE.bytes / 1024;
GZIP_KIB.overviewPage += HOME_NET_PAGE.gzip / 1024;
const HOME_TIDE_LATER = { od: "C3", bytes: 859, gzip: 268, why: "of a live and a nightly tide series of one session the hero draws the one whose last point carrying a net is later, a tie keeping the live series, and the nightly tide keeps the 0DTE line the live layer read for its own session and borrows none of another (the correctness audit's C3; 129,836 to 130,695 B raw, 38,714 to 38,982 B gzip)" };
CEILING_KIB.overviewPage += HOME_TIDE_LATER.bytes / 1024;
GZIP_KIB.overviewPage += HOME_TIDE_LATER.gzip / 1024;
const FALL_LIVE_READ = { od: "N4", bytes: 3548, gzip: 1021, cssBytes: 3154, why: "the same live read on the Waterfall: flows-waterfall.js draws a band above the prints with the newest note, its stretch in TRT and a Live or Last read mark, announces a new note, keeps the band's place when there is none yet, opens the session's earlier reads in a dialog and asks the route once on load and then at most once in 55 s while the tab is shown (3,548 B raw, 1,021 B gzip: 35,264 to 38,812 B); flows-waterfall.css lays out the band, its phone and forced-colours forms and the dialog's list (3,154 B)" };
CEILING_KIB.waterfallPage += FALL_LIVE_READ.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_LIVE_READ.gzip / 1024;
CSS_KIB.waterfallPage += FALL_LIVE_READ.cssBytes / 1024;
const FALL_RECORD = { od: "DIR-2026-12-07-30", bytes: 1036, gzip: 298, cssBytes: 26, deferredBytes: 4883, why: "the same direction, the rule's own track record (W6): flows-waterfall.js adds the side panel's fourth tab, Record, which loads the deferred fall-past group and asks it to draw the record, and a section of the info dialog that says how an outcome is measured (1,036 B raw, 298 B gzip: 40,704 to 41,740 B), flows-waterfall.css gives the Record host the side panel's flex box (26 B); the deferred flows-waterfall-past.js draws the record (by close, next close and fifth close: the share the flagged way and the mean move with their 95% ranges, a band switch, the line on how many sessions it rests on), each kept cluster's moves since strong and three CSV columns (4,883 B: 10,681 to 15,564 B)" };
CEILING_KIB.waterfallPage += FALL_RECORD.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_RECORD.gzip / 1024;
CSS_KIB.waterfallPage += FALL_RECORD.cssBytes / 1024;
const FALL_BEYOND = { od: "DIR-2026-12-07-30", bytes: 318, gzip: 136, deferredBytes: 1118, why: "the same direction, the record beyond the market's own move (W7): flows-waterfall.js says in its info dialog how the market fund's move is taken out and how the move is scaled (318 B raw, 136 B gzip: 41,740 to 42,058 B); the deferred flows-waterfall-past.js adds the Measure switch that opens on Beyond the market, each kept cluster's moves beyond the market and three CSV columns (1,118 B: 15,564 to 16,682 B)" };
CEILING_KIB.waterfallPage += FALL_BEYOND.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_BEYOND.gzip / 1024;
const FALL_DEBRIEF = { od: "DIR-2026-12-07-30", bytes: 1728, gzip: 368, cssBytes: 43, deferredBytes: 328, why: "the same direction, the Neuron's debrief of each kept session (W8): flows-waterfall.js turns the Neuron's strip into the session's debrief once the session's live reads are over, with its source and the record in the title and a Debrief button that opens the full text in the reads dialog (1,728 B raw, 368 B gzip: 42,058 to 43,786 B), flows-waterfall.css lights the strip's glyph for it (43 B); the deferred flows-waterfall-past.js prints each kept session's debrief under its line (328 B: 16,682 to 17,010 B)" };
CEILING_KIB.waterfallPage += FALL_DEBRIEF.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_DEBRIEF.gzip / 1024;
CSS_KIB.waterfallPage += FALL_DEBRIEF.cssBytes / 1024;
const FALL_HEARD = { od: "DIR-2026-12-07-30", bytes: 53, gzip: 16, why: "the same direction, headlines said only where they were heard (W9): flows-waterfall.js says a cluster's headlines after its first print were not read when the hub did not listen over that stretch, beside the sentence it already had for the stretch before (43,786 to 43,839 B)" };
CEILING_KIB.waterfallPage += FALL_HEARD.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_HEARD.gzip / 1024;
const FALL_PUSH = { od: "DIR-2026-12-07-30", bytes: 189, gzip: 40, cssBytes: 243, deferredBytes: 6707, why: "the same direction, a notification on the owner's phone or desktop when a cluster turns strong (W11): flows-waterfall.js opens the deferred fall-push group from the bell in the title row (189 B raw, 40 B gzip: 43,839 to 44,028 B), flows-waterfall.css sizes the notifications dialog and its 44 px buttons (243 B); the deferred flows-waterfall-push.js reads this device's state, asks the browser for permission, registers the service worker under /flows/, subscribes with the rail object's key, sends a test, turns the device off and tells an iPhone tab, which has no push, to add the Waterfall to the Home Screen first (6,707 B), fetched only when the bell is pressed; the service worker itself (flows-push-sw.js, 1,663 B) is served at /flows/push-sw.js to the browser's worker and never to a page" };
CEILING_KIB.waterfallPage += FALL_PUSH.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_PUSH.gzip / 1024;
CSS_KIB.waterfallPage += FALL_PUSH.cssBytes / 1024;
const FALL_NORMS = { od: "DIR-2026-12-07-30", bytes: 1715, gzip: 595, why: "the same direction, each print against the name's own past: flows-waterfall.js prints the selected print's distance in typical moves, its IV against the name's 30-day and the name's IV percentile, each a dash with its reason when the nightly universe lacks it, adds the best strike's distance to each cluster row and its spoken label, sets the cluster line aside first when the detail panel is short, and explains the three measures in the info dialog (1,715 B raw, 595 B gzip: 38,989 to 40,704 B)" };
CEILING_KIB.waterfallPage += FALL_NORMS.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_NORMS.gzip / 1024;
const FALL_FDA = { od: "DIR-2026-12-07-30", bytes: 1344, gzip: 423, why: "the same direction, the FDA calendar beside each cluster (W13): flows-waterfall.js marks a print and a cluster row with an FDA chip whose title says whether the calendar dates a drug catalyst for the name inside the option's life (with its day or window) or a window that only overlaps it, puts the same sentence in the print's detail and in both rows' spoken labels, and adds FDA to the phone's sub line (44,028 to 45,372 B raw, 13,406 to 13,829 B gzip)" };
CEILING_KIB.waterfallPage += FALL_FDA.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_FDA.gzip / 1024;
const FALL_NEWS = { od: "DIR-2026-12-07-30", bytes: 684, gzip: 189, why: "the same direction, a headline after a strong cluster (W14): flows-waterfall.js marks a cluster row whose first headline came after the cluster turned strong with a News chip, its title giving the minutes after the strong line and after the first print, and adds the same to the cluster's sentence in the detail and its spoken label (45,372 to 46,056 B raw, 13,829 to 14,018 B gzip)" };
CEILING_KIB.waterfallPage += FALL_NEWS.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_NEWS.gzip / 1024;
const FALL_REPEAT = { od: "DIR-2026-12-07-30", bytes: 4035, gzip: 1085, why: "the same direction, a name that comes back strong (W17): flows-waterfall.js reads /api/flows/fall-repeat once, checks the index's shape, counts the kept sessions before the live session in which the cluster's name was strong on the same side, and draws an Again chip on the cluster row with the sentence in its title and on the detail's notes (4,035 B raw, 1,085 B gzip)" };
CEILING_KIB.waterfallPage += FALL_REPEAT.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_REPEAT.gzip / 1024;
const FALL_SELECT = { od: "DIR-2026-12-07-30", bytes: 532, gzip: 128, why: "the same direction, the selected cluster told to the Neuron (N5 part 3): flows-waterfall.js marks the cluster of the selected print on the page's body as data-ask-sel with its label, once a change, so the Ask dock can send it with a question that points at it (46,056 to 46,588 B raw, 13,958 to 14,086 B gzip)" };
CEILING_KIB.waterfallPage += FALL_SELECT.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_SELECT.gzip / 1024;
const FALL_MORE = { od: "DIR-2026-12-07-30", bytes: 958, gzip: 242, why: "the same direction, other expiries beside a strong cluster (W15): flows-waterfall.js marks a cluster row whose name and side scored 55 or more in other expiries with a +N exp chip, its sentence in the chip's title, the row's spoken label and the detail's cluster line, said as a floor where the book was full (46,588 to 47,546 B raw, 14,086 to 14,328 B gzip)" };
CEILING_KIB.waterfallPage += FALL_MORE.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_MORE.gzip / 1024;
const FALL_PEERS = { od: "DIR-2026-12-07-30", bytes: 1466, gzip: 372, why: "the same direction, the names that move most with a strong cluster's name beyond the market (W16): flows-waterfall.js marks a cluster row some of whose partners have its right flagged with an n/k peers chip, its sentence in the chip's title, the row's spoken label and the detail's cluster line, the sentence that none of them has where the count is whole, and a floor where the book was full (47,546 to 49,012 B raw, 14,328 to 14,700 B gzip)" };
CEILING_KIB.waterfallPage += FALL_PEERS.bytes / 1024;
GZIP_KIB.waterfallPage += FALL_PEERS.gzip / 1024;
const BOARD_PREMIUM = { od: "DIR-2026-12-07-26", bytes: 3574, gzip: 957, routes: ["sidePage", "watchPage"], why: "the same direction on the boards: flows-board.js asks the rail for nf beside px, and its Premium column, its sort, its map and the Net premium chip turn to today's running total from net_flow:<T> when every name on the board has one, keep the ranking session's figures until then and once the stream goes quiet past its stale line, re-check at that line when no frame comes, and say in the column's title, the summary and the board's line which session they show" };
for (const name of BOARD_PREMIUM.routes) {
  CEILING_KIB[name] += BOARD_PREMIUM.bytes / 1024;
  GZIP_KIB[name] += BOARD_PREMIUM.gzip / 1024;
}

const VOLDESK_MARKET = { od: "WP3", bytes: 1500, gzip: 600, cssBytes: 110, cssGzip: 120, why: "WP3 volatility structure: flows-market.js opens the Vol desk tab on first use (one optional fetch, the deferred volDesk group and the short sub-switch labels) and flows-market.css shows the tab's panel and sizes eleven tabs on a phone; the desk itself and the cross-check strip are deferred groups with their own sheets and add nothing eager" };
const VOLDESK_TICKER = { od: "WP3", bytes: 262, gzip: 183, why: "WP3 review fixes: flows-ticker.js joins a late card-x to the card it already holds. The engine cross-check that also took it through setCardX left the reader's pages on 2026-12-06 and took 138 B of the 400 with it" };
CEILING_KIB.tickerPage += VOLDESK_TICKER.bytes / 1024;
GZIP_KIB.tickerPage += VOLDESK_TICKER.gzip / 1024;
const MOVES_IV_HELD = { bytes: 405, gzip: 134, why: "the Moves page reads the universe's list of names whose previous-close IV is held out as doubtful, leaves them out of the live rows too and names them in the foot, measured as flows-moves.js 57140 to 57545 B raw" };
CEILING_KIB.movesPage += MOVES_IV_HELD.bytes / 1024;
GZIP_KIB.movesPage += MOVES_IV_HELD.gzip / 1024;
const LENS_GATE = { od: "DESIGN-B0", bytes: 140, gzip: 82, eventsGzip: 82, why: "the lens gate: Safari and Firefox parse a url() in backdrop-filter and draw nothing, so an @supports query cannot say where the lens runs; flows-ui.js, which every gated route ships, marks the root for Chromium alone from globalThis.navigator?.userAgentData in its first statement, which a context with no navigator (the suites that load the file in a bare vm) passes over (140 B raw, 82 B gzip, measured as 77,177 to 77,317 B), and flows.css trades the @supports block for one attribute rule (25 B less raw); the events route keeps its raw ceiling, which has room, and takes the same 82 B of gzip, which its held-ceiling fixture below counts as it counts the kernel's" };
for (const name of Object.keys(CEILING_KIB)) {
  if (NO_UI_ROUTES.has(name)) continue;
  if (name !== "eventsPage") CEILING_KIB[name] += LENS_GATE.bytes / 1024;
  GZIP_KIB[name] += (name === "eventsPage" ? LENS_GATE.eventsGzip : LENS_GATE.gzip) / 1024;
}
const TICKER_AGE = { bytes: 1260, gzip: 361, why: "always fresh: the ticker's Stale chip counts a kept card's age in exchange sessions over the sixty sessions before today the page now carries, and says why the card is old (the run for the expected session has not published, or did not land a new read of the name, or did not rebuild the card), measured as flows-ticker.js 267,406 to 268,666 B raw and 78,654 to 79,015 B gzip" };
CEILING_KIB.tickerPage += TICKER_AGE.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_AGE.gzip / 1024;
const RELIABLE_READING = { bytes: 2030 + 1506, gzip: 560 + 328, why: "reliable reading: flows-ticker.js ends every reading and Neuron wait in a terminal state, a server fallback's reason and retry time printed in the rail, the polling schedule's end said in plain words with one more round five minutes later up to three, and a Neuron stall with a retry time not polled as pending, measured as 2,018 B raw with node tests/flows-weight.mjs; the review fixes add 1506 B raw and 328 B gzip: one bounded re-poll at the server's retry time, the Neuron's rounds carried, and a failed poll kept on the schedule" };
CEILING_KIB.tickerPage += RELIABLE_READING.bytes / 1024;
GZIP_KIB.tickerPage += RELIABLE_READING.gzip / 1024;
const TICKER_RESPONSE_TAB = { bytes: 1998 + 38, gzip: 493 + 20, why: "price response: flows-ticker.js builds its chart switch from a list of views so a third tab, Price response, can be offered to a reader the research switch admits, opens it from ?chart=response and loads the response group on demand; the model, the panel and their stylesheet are deferred and cost a reader without the tab nothing, measured as flows-ticker.js 272,808 to 274,806 B raw and 79,606 to 80,099 B gzip; the three tabs then take one-word labels so the chart title is not cut, 38 B raw and 20 B gzip more" };
CEILING_KIB.tickerPage += TICKER_RESPONSE_TAB.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_RESPONSE_TAB.gzip / 1024;
const TICKER_WIDE = { od: "DESIGN-H", bytes: 693 + 1142, gzip: 223 + 386, why: "2560 x 1440 is a first-class screen (the owner's direction of 2026-12-06): under the design switch a name's page fills it. flows-ticker.js shows the surface and terrain beside the price chart from 2000 x 1100 px instead of behind a tab (693 B raw, 223 B gzip: 275,302 to 275,995 B), and flows-ticker-glance.js draws the six glance cards' charts at the card's own width and spare height, where they were a 184 x 66 px picture centred in a card twice as wide, and lets the hero chart take the height its panel has (1,142 B raw, 386 B gzip: 92,891 to 94,033 B). With the switch off every one of these paths is skipped and the page draws what it drew" };
CEILING_KIB.tickerPage += TICKER_WIDE.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_WIDE.gzip / 1024;
const HOME_WIDE = { od: "DESIGN-H", bytes: 284, gzip: 106, deferredBytes: 637, why: "2560 x 1440 on Home, under the design switch: flows-overview.js draws up to sixteen rows of a board and of a list where it drew ten and eight, because the grid for very large screens has room for fourteen and the fitter hides what does not fit, and shows the headlines tile's list when the tile is tall (284 B raw, 106 B gzip: 113,147 to 113,431 B); the deferred flows-overview-below.js writes that list, the headlines after the lead with their age and source (637 B raw, 148 B gzip: 43,156 to 43,793 B). With the switch off the caps are the old ones and no list is written" };
CEILING_KIB.overviewPage += HOME_WIDE.bytes / 1024;
GZIP_KIB.overviewPage += HOME_WIDE.gzip / 1024;
const HOME_PICTURE = { od: "DIR-2026-12-06-J", kernelBytes: 487, kernelGzip: 147, bytes: 2322, gzip: 674, belowBytes: 2147, tideBytes: 9891, netBytes: 67, clientBytes: 1753, clientGzip: 567, d2Kib: 36.25, d2GzipKib: 4.75, g2Kib: 2.25, g2GzipKib: 0.25, why: "the owner's direction of 2026-12-06 11:36 UTC: under the design switch Home takes the placement of his picture, its headlines carry a thumbnail, its tide tile has a daily view, and on every Flows page the rail is hidden at rest. The kernel treats an unpinned page under the design as a drawer at every width and can show the rail without taking the page (487 B raw, 147 B gzip, on every route that loads it; with the switch off the branch is not taken). flows-overview.js fills the three reading tiles from the readings the chip row was built from, keeps the Session and Daily switch of the tide tile and lets a one-row headline list stand (2,322 B raw, 674 B gzip). Deferred on Home: the headline rows with their thumbnails in flows-overview-below.js (2,147 B), the daily tide chunk flows-overview-tide.js, asked for at idle and only by the bento (9891 B), and 67 B in flows-net.js for a tile-sized scene. flows-glass.js, which only the design switch links, wires the pin, the pointer's rest on the brand mark and the left edge (1,753 B raw, 567 B gzip). The design sheet carries the placement, the tile faces at each fit, the rail and the daily chart (36.25 KiB raw, 4.75 KiB gzip, linked only under the switch), and the curve sheet mirrors its new radii (2.25 KiB raw). Home's rules sit in the shared design sheet because the curve build reads one design sheet; a Home-only sheet is the next step and would return these bytes to every other page" };
for (const name of Object.keys(CEILING_KIB)) { CEILING_KIB[name] += HOME_PICTURE.kernelBytes / 1024; GZIP_KIB[name] += HOME_PICTURE.kernelGzip / 1024; }
CEILING_KIB.overviewPage += HOME_PICTURE.bytes / 1024;
GZIP_KIB.overviewPage += HOME_PICTURE.gzip / 1024;
const TICKER_VOLMAP = { bytes: 1237, gzip: 227, why: "the volatility map: flows-ticker.js names the module in the dock, builds its slot for every card that carries fitted expiries, asks for the volmap group when the slot nears the viewport and leaves Escape to the map while one of its cells is selected, measured as flows-ticker.js 275,837 to 277,074 B raw and 80,462 to 80,689 B gzip; the model, the drawing and the sheet are deferred" };
const VOLMAP_CURVES = { g2Bytes: 1518, g2Gzip: 400, why: "the volatility map's sheet rounds its tiles, its two toggles, its drawing and its ramp keys, and the curve build mirrors every border-radius declaration of a Flows sheet into flows-g2.css: 181,543 to 183,061 B raw on main, measured by building the sheet with and without flows-ticker-volmap.css" };
CEILING_KIB.tickerPage += TICKER_VOLMAP.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_VOLMAP.gzip / 1024;
const TICKER_BARS = { bytes: 5249, gzip: 1000, cssBytes: 46, why: "the price chart with indicators in the price chart's own box: flows-ticker.js makes Price the candle view and Month ahead the old chart, hands the chart the panel header's slot, the card's levels and a 26 px top margin, and passes its price scale to the glance (277,767 to 280,338 B raw, 80,911 to 81,588 B gzip); flows-ticker-glance.js gains the candle mode, in which the left plot is the chart's slot and the strike rail is drawn on the chart's own scale with an expiry chip row (94,033 to 96,725 B raw, 27,317 to 28,122 B gzip); flows-ticker-live.js stands aside in candle mode (+61 B); flows-ticker.css gains the slot and the compact chips (+46 B over the ceiling's slack); the engine, the chart and its sheet are deferred" };
const BARS_CURVES = { g2Bytes: 769, g2Gzip: 92, d2Bytes: 121, d2Gzip: 30, why: "the design sheet narrows the reading column to clamp(260px, 15vw, 320px) where the price chart and the surface stand side by side (flows-d2.css 115,347 to 115,468 B raw, 16,302 to 16,332 B gzip); the chart's sheet rounds its chips, its two dialogs and its number fields, and the curve build mirrors every border-radius declaration of a Flows sheet into flows-g2.css: 189,107 to 189,876 B raw on main, measured by building the sheet with and without flows-bars.css" };
CEILING_KIB.tickerPage += TICKER_BARS.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_BARS.gzip / 1024;
const MERGE_BARS_DESIGN = { od: "MERGE-2.20.0", gzip: 40, why: "release 2.20.0 (the chart) and the design branch (Financials, names) each raised the ticker's gzip ceiling by their own growth of flows-ticker.js; compressed together the file is 40 B larger than the two raises add up to" };
GZIP_KIB.tickerPage += MERGE_BARS_DESIGN.gzip / 1024;
CSS_KIB.tickerPage += TICKER_BARS.cssBytes / 1024;
const TICKER_CHART2 = { od: "OWNER-2026-12-06", bytes: 4900, gzip: 1340, cssBytes: 460, deferBytes: 14700, why: "the owner asked on 6 Dec for a crosshair, a chart to drag, a rail that stays put and lines up with the price box, and a Price response that works without a recording: the bars chart gains the vertical drag, the price-scale stretch, Fit chart and the crosshair it hands the rail; the glance gains the rail's own scale, axis, frame and crosshair tag; the response tab gains dealer gamma by price from the stored card" };
CEILING_KIB.tickerPage += TICKER_CHART2.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_CHART2.gzip / 1024;
CSS_KIB.tickerPage += TICKER_CHART2.cssBytes / 1024;
const TICKER_SURFACE = { od: "OWNER-2026-12-06", bytes: 310, gzip: 117, why: "the owner asked on 6 Dec for one fitted surface across every expiry and no expiry shown unfitted or repaired: the read bundle reads the stored eSSVI slices and the SVI fits refined on the surface, and the opening expiry prefers a sound curve that also has dealer gamma by strike (19,057 to 19,258 B raw, 7,031 to 7,105 B gzip); the glance names the three new fit methods on its expiry chips (101,057 to 101,166 B raw, 29,258 to 29,301 B gzip)" };
CEILING_KIB.tickerPage += TICKER_SURFACE.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_SURFACE.gzip / 1024;
const TICKER_LOCAL = { od: "OWNER-2026-12-06", bytes: 2575, gzip: 1049, cssBytes: 69, deferBytes: 6045, why: "stage B of the owner's frontier surface: Dupire local volatility and the rough-volatility reading H. The read bundle carries the leaf (19,258 to 21,776 B raw, 7,105 to 8,141 B gzip) so the page and the engine compute it one way; the glance passes each expiry's stored eSSVI slice (+57 B); flows-ticker.css places the Implied and Local switch in the surface's corner (+69 B); the deferred surface view gains the local mesh, the switch, the table column and the captions (62,274 to 68,319 B)" };
CEILING_KIB.tickerPage += TICKER_LOCAL.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_LOCAL.gzip / 1024;
CSS_KIB.tickerPage += TICKER_LOCAL.cssBytes / 1024;
const TICKER_TOUCH = { od: "OWNER-2026-12-06", bytes: 18, gzip: 0, cssBytes: 680, deferBytes: 19432, why: "stage C of the owner's frontier surface: the chance of touching each wall before the chosen expiry under a rough local-stochastic volatility model whose leverage is calibrated to the surface by particles. The model ships in its own deferred bundle, flows-quant-lsv.bundle.js (14,664 B raw, 7,095 B gzip), loaded with the surface view and never on first paint; the surface view gains the touch block, its chunked run and the table's note (68,319 to 73,087 B); the glance exports its level reader (+18 B); flows-ticker.css lays out the three readings (+680 B)" };
CEILING_KIB.tickerPage += TICKER_TOUCH.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_TOUCH.gzip / 1024;
CSS_KIB.tickerPage += TICKER_TOUCH.cssBytes / 1024;
const TICKER_PHONE_CLEAR = { bytes: 144, gzip: 65, why: "the phone chart keeps the flip label, its claim marker and the spot dot apart, and the stacked chart's legend names the long and short gamma swatches" };
CEILING_KIB.tickerPage += TICKER_PHONE_CLEAR.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_PHONE_CLEAR.gzip / 1024;
const TICKER_CHART_TOUCH = { od: "UX-2026-12-18d", bytes: 229, gzip: 55, why: "the user swarm, a finger can read the price chart: touch and pen move the crosshair on pointerdown and pointermove, the reading stays after the finger lifts, and on a narrow chart the reading and legend sit under the plot before the expiry rail (flows-ticker-glance.js 104,419 to 104,648 B raw, 30,411 to 30,466 B gzip)" };
CEILING_KIB.tickerPage += TICKER_CHART_TOUCH.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_CHART_TOUCH.gzip / 1024;
const TICKER_SWARM_WORDS = { od: "UX-2026-12-18e", bytes: 549, gzip: 175, why: "the user swarm's wording and naming findings on the ticker page: the Score and Signal disclosures say how the score is made, the Events tile gives its reason under a dash, the chart range and the expiry ticks are named in words a reader and a screen reader share, and the Open in place sheet opens with its selected tab in view (flows-ticker.js 487 B and flows-ticker-glance.js 62 B raw, 166 B and 9 B gzip, measured with node tests/flows-weight.mjs)" };
CEILING_KIB.tickerPage += TICKER_SWARM_WORDS.bytes / 1024;
GZIP_KIB.tickerPage += TICKER_SWARM_WORDS.gzip / 1024;
const DESK_COVERED_WORDS = { od: "UX-2026-12-18e", bytes: 208, gzip: 71, why: "the user swarm: the Sell tabs say in a title what each one sells, and a covered-call line is called a covered call in its row, in the Best deployment head and in the next best lines (flows-desk.js, measured with node tests/flows-weight.mjs)" };
CEILING_KIB.deskPage += DESK_COVERED_WORDS.bytes / 1024;
GZIP_KIB.deskPage += DESK_COVERED_WORDS.gzip / 1024;
const DESK_DIALOG_FIT = { od: "UX-2026-12-18f", bytes: 30, gzip: 15, why: "the Show all dialog's list is a size container, so a phone gets the compact row grid instead of the wide table that scrolled sideways and stacked the ticker over the strike (flows-desk.css, measured with wc -c and gzip -9 against origin/main)" };
CEILING_KIB.deskPage += DESK_DIALOG_FIT.bytes / 1024;
GZIP_KIB.deskPage += DESK_DIALOG_FIT.gzip / 1024;
const DESK_REPORT_STATES = { bytes: 6710, gzip: 1901, cssBytes: 1075, cssGzip: 192, strategyCssBytes: 758, strategyCssGzip: 133, why: "an unknown report date is a dash with its reason on every line, and the Lines and Plan views say whether the report is inside the expiry, not inside it or not known: flows-desk.js reads each line's report once, in the three states and seven named reasons the tests pin, and draws the mark under each line, the statement above the Lines, the caption and the next-best marks in the Plan, the long sentence in the line's disclosure and the Smile head's note (90,223 to 96,933 B raw, 27,153 to 29,054 B gzip); flows-tools.css and flows-desk.css style them (758 and 317 B raw, 133 and 59 B gzip), and the Strategy lab links flows-tools.css too, so its CSS ceiling rises by that file's 758 B and 133 B without drawing any of the rules; flows-desk-calls.js, deferred, loses 84 B raw and 31 B gzip by reading the same shared builders; every figure is a byte count against origin/main with node's gzip at level 9" };
CEILING_KIB.deskPage += DESK_REPORT_STATES.bytes / 1024;
GZIP_KIB.deskPage += DESK_REPORT_STATES.gzip / 1024;
CSS_KIB.deskPage += DESK_REPORT_STATES.cssBytes / 1024;
CSS_GZIP_KIB.deskPage += DESK_REPORT_STATES.cssGzip / 1024;
CSS_KIB.strategyPage += DESK_REPORT_STATES.strategyCssBytes / 1024;
CSS_GZIP_KIB.strategyPage += DESK_REPORT_STATES.strategyCssGzip / 1024;
const SESSION_SHARE = { bytes: 904, gzip: 217, why: "Home reads the whole-session option premium the nightly publishes beside the alerts and says what share of it the alerts are, measured as 904 B raw and 217 B gzip of flows-overview.js with node tests/flows-weight.mjs" };
CEILING_KIB.overviewPage += SESSION_SHARE.bytes / 1024;
GZIP_KIB.overviewPage += SESSION_SHARE.gzip / 1024;
const SESSION_CHIPS = { bytes: 958, gzip: 460, why: "the Flow page heads its alerts with the whole-session option premium and the share of it the alerts are, measured as 958 B raw of flows-unusual.js" };
CEILING_KIB.unusualPage += SESSION_CHIPS.bytes / 1024;
GZIP_KIB.unusualPage += SESSION_CHIPS.gzip / 1024;
CEILING_KIB.marketPage += VOLDESK_MARKET.bytes / 1024;
GZIP_KIB.marketPage += VOLDESK_MARKET.gzip / 1024;
CSS_KIB.marketPage += VOLDESK_MARKET.cssBytes / 1024;
CSS_GZIP_KIB.marketPage += VOLDESK_MARKET.cssGzip / 1024;
const FLOWLAB_HEATMAP = { bytes: 363, gzip: 102, why: "Flow Lab reads fix: the heatmap kind draws a cell whose net range includes zero as an outlined cell rather than a colour, from an undecided grid the caller passes beside the values, thins its column labels by a step the caller states and hands its readout the row and column, so the strike map shows which strikes are undecided; flows-chart.js grew from 51,591 to 51,954 B raw and from 15,068 to 15,170 B gzip, and every route that ships it eagerly rises by exactly that, so no route's headroom moves" };
const FLOWLAB_READS = { bytes: 10088, gzip: 2534, cssBytes: 724, cssGzip: 147, why: "Flow Lab reads fix: flows-flowlab.js names the class of every failed read to the reader (the sentence tables and the throttled, held and kept banners), draws the strike map and the strike rail with sided ranges, the expiry nets with their unknown share, the greek flow's ticks, the trade-code table and the group tiles (48,594 to 58,682 B raw, 13,164 to 15,698 B gzip); flows-flowlab.css carries the undecided bar, the range line, the hollow sign and the phone note height (13,953 to 14,677 B raw, 3,116 to 3,263 B gzip)" };
const FLOWLAB_DRILL_READS = { bytes: 783, gzip: 215, why: "Flow Lab reads fix: the drill sheet names the class of a failed contract read and the number of contracts a structure search looked through (flows-drill.js 17,500 to 18,283 B raw, 5,256 to 5,471 B gzip); it is eager on Flow Lab and deferred on the pages that open a contract" };
for (const name of ["tickerPage", "deskPage", "overviewPage", "strategyPage", "sidePage", "watchPage", "marketPage", "flowlabPage", "unusualPage"]) {
  CEILING_KIB[name] += FLOWLAB_HEATMAP.bytes / 1024;
  GZIP_KIB[name] += FLOWLAB_HEATMAP.gzip / 1024;
}
CEILING_KIB.flowlabPage += (FLOWLAB_READS.bytes + FLOWLAB_DRILL_READS.bytes) / 1024;
GZIP_KIB.flowlabPage += (FLOWLAB_READS.gzip + FLOWLAB_DRILL_READS.gzip) / 1024;
CSS_KIB.flowlabPage += FLOWLAB_READS.cssBytes / 1024;
CSS_GZIP_KIB.flowlabPage += FLOWLAB_READS.cssGzip / 1024;

const CAP_TIDE = {
  home: { bytes: 5275, gzip: 1637, cssBytes: 1221, cssGzip: 175 },
  market: { bytes: 5795, gzip: 1660, cssBytes: 1652, cssGzip: 306 },
  why: "the cap-weighted Market Tide: flows-overview.js paints the hero line (the live or nightly rule, the reasons a figure is withheld, the fitter that keeps the line inside the identity column, the pill's facts) and flows-market.js the hero cell (the same rule, the meter centred on zero, the disclosure); flows-home.css and flows-market.css lay them out. Each page carries its own copy of the rule because assets/js imports nothing",
};
CEILING_KIB.overviewPage += CAP_TIDE.home.bytes / 1024;
GZIP_KIB.overviewPage += CAP_TIDE.home.gzip / 1024;
CSS_KIB.overviewPage += CAP_TIDE.home.cssBytes / 1024;
CSS_GZIP_KIB.overviewPage += CAP_TIDE.home.cssGzip / 1024;
CEILING_KIB.marketPage += CAP_TIDE.market.bytes / 1024;
GZIP_KIB.marketPage += CAP_TIDE.market.gzip / 1024;
CSS_KIB.marketPage += CAP_TIDE.market.cssBytes / 1024;
CSS_GZIP_KIB.marketPage += CAP_TIDE.market.cssGzip / 1024;
const MARKET_TIDE_LATER = { od: "C3", bytes: 760, gzip: 217, why: "the Market view of the tide takes the same series by the same rule, of a live and a nightly series of one session the one whose last point carrying a net is later (71,980 to 72,740 B raw); the route's gzip ceiling already held its 217 B, so only the raw ceiling moves" };
CEILING_KIB.marketPage += MARKET_TIDE_LATER.bytes / 1024;
const ORB_CORNER_MARKET = { bytes: 307, why: "the orb docked in the top bar: flows-market.css no longer holds the stage's right margin and phone bottom margin that kept the floating orb's corner clear, 39,360 to 39,053 B raw" };
CSS_KIB.marketPage -= ORB_CORNER_MARKET.bytes / 1024;

const RATCHET_KIB = { raw: 12, gzip: 3, css: 3, cssGzip: 3 };
const HELD_RAW_KIB = { eventsPage: 50 };

const BASES = [
  { key: "raw", label: "JS raw", ceilings: CEILING_KIB },
  { key: "gzip", label: "JS gzip", ceilings: GZIP_KIB },
  { key: "css", label: "CSS raw", ceilings: CSS_KIB },
  { key: "cssGzip", label: "CSS gzip", ceilings: CSS_GZIP_KIB },
];

const judge = (row, bases = BASES) => {
  const faults = [];
  for (const base of bases) {
    const ceiling = base.ceilings[row.name];
    if (ceiling === undefined) { faults.push(`${row.name} has no ${base.label} ceiling`); continue; }
    const used = row[base.key];
    if (used > ceiling * 1024) {
      faults.push(`${row.name} ${base.label} ${used} B is over its ${ceiling} KiB ceiling`);
    }
    const slackLimit = base.key === "raw" && HELD_RAW_KIB[row.name] !== undefined
      ? HELD_RAW_KIB[row.name] : RATCHET_KIB[base.key];
    if (ceiling * 1024 - used > slackLimit * 1024) {
      faults.push(`${row.name} ${base.label} ceiling ${ceiling} KiB sits ${Math.round((ceiling * 1024 - used) / 1024)} KiB ` +
        `above ${used} B, past the ${slackLimit} KiB the ratchet allows`);
    }
  }
  return faults;
};


const DEFERRED = {
  tickerPage: { groups: { surface: ["/assets/js/flows-quant-lsv.bundle.js", "/assets/js/flows-ticker-surface.js"], movelab: "/assets/js/flows-ticker-movelab.js", network: "/assets/js/flows-ticker-network.js", live: "/assets/js/flows-ticker-live.js", private: "/assets/js/flows-ticker-private.js", "nn-orb": "/assets/js/flows-nn-orb.js", response: ["/assets/js/flows-research-model.bundle.js", "/assets/js/flows-ticker-response.js"], fin: "/assets/js/flows-ticker-fin.js", volmap: "/assets/js/flows-ticker-volmap.js", bars: ["/assets/js/flows-bars-ind.js", "/assets/js/flows-bars.js"] } },
  unusualPage: { groups: { net: "/assets/js/flows-net.js", netmap: "/assets/js/flows-net-map.js", "flow-below": "/assets/js/flows-unusual-below.js" }, modules: ["uaTimelineCard", "uaNamesCard", "uaUrgencyCard", "uaFeedCard", "uaSurpriseCard"] },
  marketPage: { groups: { voldesk: "/assets/js/flows-voldesk.js", floor: "/assets/js/flows-market-floor.js", river: "/assets/js/flows-market-river.js", "market-below": "/assets/js/flows-market-below.js", net: "/assets/js/flows-net.js", netmap: "/assets/js/flows-net-map.js" }, modules: ["mkSectorsCard", "mkGroupsCard", "mkExpiryCard", "mkVolCard", "mkRadarCard", "mkAdvCard", "mkVolumeCard", "mkAgainstCard", "mkMoversCard", "mkOiCard", "mkDarkCard", "mkImpactCard", "mkInsidersCard", "mkSeasonCard"] },
  eventsPage: { groups: { er: "/assets/js/flows-er.js" } },
  waterfallPage: { groups: { "fall-past": ["/assets/js/flows-export.js", "/assets/js/flows-waterfall-past.js"], "fall-push": ["/assets/js/flows-waterfall-push.js"] } },
  networkPage: { groups: { net: "/assets/js/flows-net.js", netmap: "/assets/js/flows-net-map.js" } },
  deskPage: { groups: { "desk-calls": "/assets/js/flows-desk-calls.js" } },
  macroPage: { groups: { "macro-charts": ["/assets/js/flows-macro-charts.js"] } },
  ledgerPage: { groups: { "ledger-live": ["/assets/js/flows-rt.js", "/assets/js/flows-ledger.bundle.js", "/assets/js/flows-sfc-live.js"] } },
  statusPage: { groups: { "status-panels": ["/assets/js/flows-chart.js", "/assets/js/flows-status-latency.js", "/assets/js/flows-status-capacity.js", "/assets/js/flows-status-coverage.js"] } },
  overviewPage: { groups: { "home-below": "/assets/js/flows-overview-below.js", "home-net": "/assets/js/flows-net.js", "home-netmap": "/assets/js/flows-net-map.js", "nn-orb": "/assets/js/flows-nn-orb.js", "home-tide": "/assets/js/flows-overview-tide.js" }, modules: ["hmChg", "hmVol", "hmEvents", "hmNews"] },
};
const SHARED_DEFERRED = {
  link: { file: "/assets/js/flows-link.js", declared: null },
  keep: { file: "/assets/js/flows-focus-keep.js", declared: null },
};
const GPU_ONLY = {};
const SHARED_GROUPS = new Set(["oracle", "member", "drill"]);
const BAR_GROUPS = {
  bar: ["/assets/js/flows-bar-kit.bundle.js", "/assets/js/flows-bar.js"],
  "bar-ask": ["/assets/js/flows-bar-views.js", "/assets/js/flows-bar-ask.js"],
  define: ["/assets/js/flows-define.bundle.js", "/assets/js/flows-bar-define.js"],
};
const CHART_FILE = "/assets/js/flows-chart.js";
const hasBar = (m) => /<dialog[^>]*\bid="fxPal"/.test(m.html);
const barGroups = (m) => (hasBar(m) ? { ...BAR_GROUPS, "bar-ask": m.srcs.includes(CHART_FILE) ? BAR_GROUPS["bar-ask"] : [CHART_FILE, ...BAR_GROUPS["bar-ask"]] } : {});
const tableOf = (m) => ({ ...(DEFERRED[m.name] || {}), groups: { ...((DEFERRED[m.name] || {}).groups || {}), ...barGroups(m) } });
const MEMBER_BOOT_MAX = 2318;
const MEMBER_CORE_GZIP_MAX = 6 * 1024;
const MEMBER_GROUP = ["/assets/js/storage.js", "/assets/js/flows-member.js", "/assets/js/flows-member-ui.js"];
const MEMBER_GROUP_KIB = 75;
const MEMBER_MARKUP_BYTES = 2400;
const MEMBER_SLUG = { overviewPage: "overview", sidePage: "long", watchPage: "watch", marketPage: "market", networkPage: "network", nowPage: "now", deskPage: "desk", strategyPage: "strategy", tickerPage: "ticker", movesPage: "moves", unusualPage: "unusual", ledgerPage: "ledger", eventsPage: "events", politicalPage: "political" };
const ORACLE_FILES = ["/assets/js/flows-oracle-core.js", "/assets/js/flows-oracle.js", "/assets/js/flows-oracle-boot.js"];
const NEURON_RESTORE = { bytes: 2922, why: "a Neuron hidden by mistake could only come back by a keyboard chord a phone cannot press; Hidden now leaves a restore button that offers Undo for ten seconds and then stays as a small Show the Neuron button, and restoring returns the mode chosen before hiding without pulling focus out of an open sheet, which grew flows-oracle.js from 39,034 to 41,956 B" };
const ORB_SAY = { bytes: 736, why: "the orb docked in the top bar: placeSay lays the pill, the phone toast and the wide Undo in the bar's free span and marks data-room when it is too narrow, run on paint, on resize and from a ResizeObserver that destroy disconnects, which grew flows-oracle.js from 41,956 to 42,692 B" };
const ORB_FALL = { od: "DIR-2026-12-07-30", bytes: 3851, why: "the same direction, item 30: the Neuron's orb catches a strong Waterfall cluster on every page that holds the rail and has the Waterfall open to its reader; it joins the strong-cluster topic quietly, turns each newly strong cluster into a signal (the pill, a phone toast, one spoken line, a card under Right now with the prints, strikes and score and a link that opens the cluster on the Waterfall), and adds the Neuron's note to the card when it is written; flows-oracle.js 42,883 to 46,436 B and flows-oracle-core.js 21,770 to 22,068 B raw (the Waterfall wording)" };
const ORACLE_R4 = { od: "UX-2026-12-19r4", bytes: 122, why: "the ticker rail's Neuron block is named for what it judges, 'Priced calls', and says whether its view could not be read or has not been published; the orb carries a title that says what it opens (flows-oracle.js 46,606 to 46,743 B raw)" };
const ORACLE_DEFERRED_KIB = 60 + (NEURON_RESTORE.bytes + ORB_SAY.bytes + ORB_FALL.bytes + ORACLE_R4.bytes) / 1024;
const ORACLE_MARKUP_BYTES = 720;
const NET_SETTLE = { bytes: 667, why: "the flow network waits up to 900 ms for sectors before its first draw, cancels that wait once it has drawn, and glides nodes only when a data arrival follows a complete draw, so a refresh no longer shows nodes sliding into place: flows-net.js 86,276 to 86,943 B raw" };
const DEFERRED_KIB = {
  tickerPage: 80 + 7.3 + (38836 + 18916) / 1024 + 23400 / 1024 + 15800 / 1024 + NN_ORB.bytes / 1024 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + NETWORK_GROUP.bytes / 1024, overviewPage: 120 + 82272 / 1024 + 24200 / 1024 + NN_ORB.bytes / 1024 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + (260 + 848) / 1024 + HOME_FIT.deferred / 1024 + NET_SETTLE.bytes / 1024, sidePage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, watchPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, deskPage: 120 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + DESK_CALLS.bytes / 1024, strategyPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, marketPage: 323 + LEAN_RULE.bytes / 1024 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + (2240 + 627) / 1024 + HOME_FIT.deferred / 1024 + NET_SETTLE.bytes / 1024, networkPage: 210 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + NET_SETTLE.bytes / 1024, nowPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024,
  unusualPage: 196 + 960 / 1024 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + (26400 + 745) / 1024 + HOME_FIT.deferred / 1024 + NET_SETTLE.bytes / 1024, eventsPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + 42, movesPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, rotationPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, waterfallPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + FALL_PAST.bytes / 1024 + FALL_RECORD.deferredBytes / 1024 + FALL_BEYOND.deferredBytes / 1024 + FALL_DEBRIEF.deferredBytes / 1024 + FALL_PUSH.deferredBytes / 1024, flows2Page: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, atlasPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, ledgerPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + LEDGER_LIVE.bytes / 1024, macroPage: 80 + 15.4 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, politicalPage: 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024, loginPage: 0, aboutPage: 0, notFoundPage: 0, statusPage: 80 + 80 + 15 + 4 + STATUS_RAISE.deferredBytes / 1024 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024 + ASK_STORED_RAISE.bytes / 1024 + FLOWLAB_HEATMAP.bytes / 1024,
};
const DARK_POOL_TIME = { bytes: 107, why: "lane 2 math audit: the Market page's dark-pool list drops canceled prints, prints its times in TRT through F.time and its prices through F.px, and says how many canceled prints it left out, measured as 58,946 to 59,053 B raw in the deferred flows-market-below.js" };
DEFERRED_KIB.marketPage += DARK_POOL_TIME.bytes / 1024;
DEFERRED_KIB.tickerPage += TICKER_PRINTS.deferredBytes / 1024;
DEFERRED_KIB.tickerPage += TICKER_NETFLOW.deferredBytes / 1024;
DEFERRED_KIB.tickerPage += TICKER_STRIKES.deferredBytes / 1024;
DEFERRED_KIB.ledgerPage += RT_PRINTS.bytes / 1024;
DEFERRED_KIB.ledgerPage += RT_NETFLOW.bytes / 1024;
DEFERRED_KIB.ledgerPage += RT_STRIKES.bytes / 1024;
DEFERRED_KIB.ledgerPage += RT_ALERTS.bytes / 1024;
DEFERRED_KIB.positioningPage = 80 + (NN_ASK.bytes + ASK_PAGE_CONTEXT.bytes + ASK_SELECTION.bytes) / 1024;
DEFERRED_KIB.tickerPage += TICKER_CHART2.deferBytes / 1024;
DEFERRED_KIB.tickerPage += TICKER_LOCAL.deferBytes / 1024;
DEFERRED_KIB.tickerPage += TICKER_TOUCH.deferBytes / 1024;
const FLOOR_FUNDS_DEFERRED = { bytes: 21330, eagerBytes: 784, why: "WP1: the Floor draws a second, labelled basis from the market payload's funds block and the live:funds row (a Basis control, the session model, the previous-session choice, the plain-words readouts, the session tables and side list), measured as 46,657 to 67,987 B raw in the deferred flows-market-floor.js and 64,771 to 65,609 B in the eager flows-market.js, which reads the block and the live row and keeps the Basis address through a tab change" };
DEFERRED_KIB.marketPage += FLOOR_FUNDS_DEFERRED.bytes / 1024;
const FLOOR_SESSION_LABEL = { bytes: 296 + 400, why: "the Floor names the session of its fund figures on every basis, labels a sector-row answer to a refused fill, says none read on an unread session row and opens on the session basis by default: 67,969 to 68,265 B raw in the deferred flows-market-floor.js" };
DEFERRED_KIB.marketPage += FLOOR_SESSION_LABEL.bytes / 1024;
const FLOOR_EVERY_DOLLAR = { od: "DIR-2026-12-07-25", bytes: 18390, why: "the owner's direction of 2026-12-07, item 25, account for every dollar on the Floor: the whole-session view draws the market sweep's stock sectors, the ETFs and index roots outside the tables and a Not read remainder against the feed's own total, each index option root is its own pillar, the lean is continuous over the sided premium, heights are log min-max with a Linear toggle, rows stand by their tallest pillar and alternate by least occlusion, labels shrink to fit and a tap is resolved by the drawing: 69,623 to 88,013 B raw in the deferred flows-market-floor.js" };
DEFERRED_KIB.marketPage += FLOOR_EVERY_DOLLAR.bytes / 1024;
const HORIZON_DEFERRED = { od: "LANE-4", tickerBytes: 2947, marketBytes: 1261, why: "lane 4: the ticker's Move lab reads the earnings window and the report-session column from the universe, ages them by the sessions elapsed and shows a Reacting today, Reacted one session ago or Report time not stated state, and reads the carried forward ages of unstated report times (flows-ticker-movelab.js 19,302 to 22,249 B), and Market's Skyline and Volatility lens read the same window, column and ages in place of a literal 21 (flows-skyline.js 22,056 to 22,571 B, flows-market-below.js 59,053 to 59,799 B)" };
DEFERRED_KIB.tickerPage += HORIZON_DEFERRED.tickerBytes / 1024;
DEFERRED_KIB.marketPage += HORIZON_DEFERRED.marketBytes / 1024;
const VOLDESK_DEFERRED = { od: "WP3", marketBytes: 37700, why: "WP3 volatility structure: the Vol desk controller (flows-voldesk.js) is a deferred group, requested on the first open of the Vol desk tab" };
DEFERRED_KIB.marketPage += VOLDESK_DEFERRED.marketBytes / 1024;
const NETMAP_FOCUS = { bytes: 596, why: "shell follow-ups: flows-net-map.js finds the focused chip again by id after every repaint, falls back to the selected chip and keeps the phone layer switch focused (25,222 to 25,818 B raw); a deferred group on every page that draws the condensed map" };
for (const name of Object.keys(DEFERRED_KIB)) if (DEFERRED[name] && JSON.stringify(DEFERRED[name]).includes("flows-net-map.js")) DEFERRED_KIB[name] += NETMAP_FOCUS.bytes / 1024;
const NETMAP_FIND = { od: "UX-2026-12-18c", bytes: 821, cssBytes: 377, why: "the user swarm finding 104: the condensed map's table pulls the selected node's paths first and marks them, and its Show all dialog gets a filter field (flows-net-map.js 26,215 to 27,036 B raw after the share clause, flows-net-map.css 9,092 to 9,469 B raw), deferred on every page that draws the map" };
for (const name of Object.keys(DEFERRED_KIB)) if (DEFERRED[name] && JSON.stringify(DEFERRED[name]).includes("flows-net-map.js")) DEFERRED_KIB[name] += NETMAP_FIND.bytes / 1024;
const NETMAP_WORDS = { od: "UX-2026-12-19b", bytes: 320, why: "the user swarm finding 365: the network readout and a name chip's tooltip name a sector as the sector chip does, by the feed's name and not the model's short label (flows-net-map.js, deferred on every page that draws the map); set the figure to the measured growth" };
for (const name of Object.keys(DEFERRED_KIB)) if (DEFERRED[name] && JSON.stringify(DEFERRED[name]).includes("flows-net-map.js")) DEFERRED_KIB[name] += NETMAP_WORDS.bytes / 1024;
for (const name of ["marketPage", "overviewPage", "networkPage"]) CSS_KIB[name] += NETMAP_FIND.cssBytes / 1024;
const NETMAP_FOLD = { od: "UX-2026-12-19a", bytes: 2194, cssBytes: 586, why: "the user swarm findings 363 and 364: the condensed map's table says when the selected node's paths come first, and a path row that ends in Other names opens the names folded into that path, in the table and in Show all (flows-net-map.js and flows-net-map.css, deferred on every page that draws the map); measured: flows-net-map.js 27,036 to 29,550 B raw (2,514 B with the 320 B of NETMAP_WORDS, the fold button's target, ring and way back and the caption's short label) and flows-net-map.css 9,469 to 10,055 B raw" };
for (const name of Object.keys(DEFERRED_KIB)) if (DEFERRED[name] && JSON.stringify(DEFERRED[name]).includes("flows-net-map.js")) DEFERRED_KIB[name] += NETMAP_FOLD.bytes / 1024;
for (const name of ["marketPage", "overviewPage", "networkPage"]) CSS_KIB[name] += NETMAP_FOLD.cssBytes / 1024;
const FLOOR_LABEL_SCALE = { od: "UX-2026-12-18c", bytes: 129, why: "the user swarm finding 98: the Floor's tile labels grow with the stage past 1,995 px so they are about 14 px at 2560 x 1440 (flows-market-floor.js 88,157 to 88,286 B raw), deferred on the Market page" };
DEFERRED_KIB.marketPage += FLOOR_LABEL_SCALE.bytes / 1024;
const FLOOR_R3 = { od: "UX-2026-12-19r3", bytes: 287, why: "the Floor's legend gives the reason for a squeezed scale in two short sentences, its phone line follows the measure switch and its side list leaves out the classes with nothing flagged from the count (flows-market-floor.js 88,393 to 88,680 B raw), deferred on the Market page" };
DEFERRED_KIB.marketPage += FLOOR_R3.bytes / 1024;
const NETSCENE_SECFULL = { od: "UX-2026-12-19r3", bytes: 78, why: "a stock node of the network carries the feed's own sector name beside the model's label, so a name folded into Other is named as its sector chip would name it (flows-net.js 87,154 to 87,232 B raw), deferred on every page that draws the network" };
for (const name of Object.keys(DEFERRED_KIB)) if (DEFERRED[name] && JSON.stringify(DEFERRED[name]).includes("flows-net.js")) DEFERRED_KIB[name] += NETSCENE_SECFULL.bytes / 1024;
const SWARM_R4_DEFERRED = { od: "UX-2026-12-19r4", why: "the user swarm of 2026-12-19, round 4: the files that load after the page's first paint grow where a reader meets a failed read, a count, a sort or a unit: the ticker's expiry strip and network (flows-ticker-network.js, flows-bars.js), the desk's short calls (flows-desk-calls.js), the Market Floor and the Session river, the Waterfall's past and push lists, and the condensed network's row budget (flows-net-map.js)", pages: { tickerPage: 581, overviewPage: 95, deskPage: 773, marketPage: 3144, unusualPage: 95, waterfallPage: 1062, networkPage: 95 } };
for (const [name, bytes] of Object.entries(SWARM_R4_DEFERRED.pages)) DEFERRED_KIB[name] += bytes / 1024;
const SWARM_R5_DEFERRED = { od: "UX-2026-12-19r6", why: "the user swarm of 2026-12-19, round 5: the Now page's stamps, counts, gutter labels and statuses, Home's Reporting and Breadth rows and the Market tide year, the ticker's hedging note, second skip link, Gamma tab, signed capsule and retry announcements, the Floor and River readouts, the network map's links, definition and forced-colours rules, the Moves and board headings and sort memory, the Macro spread chips and short-window rules, the Strategy and desk sentences, the Ledger's spoken names and the Political late wording (the files that load after the first paint)", pages: { tickerPage: 319, overviewPage: 1456, marketPage: 2388, unusualPage: 1274, networkPage: 1274 } };
for (const [name, bytes] of Object.entries(SWARM_R5_DEFERRED.pages)) DEFERRED_KIB[name] += bytes / 1024;
DEFERRED_KIB.tickerPage += FLOWLAB_LINK.networkBytes / 1024;
const RESPONSE_DEFERRED = { bytes: 40201 + 15827, why: "price response: the research model bundle (40,201 B) and its panel (15,827 B) load only when a reader the research switch admits opens the Price response tab; 1,148 B of the panel came with release 2.17.1, where it links its own sheet, draws nothing until that sheet has loaded and sizes the price axis to its widest label" };
DEFERRED_KIB.tickerPage += RESPONSE_DEFERRED.bytes / 1024;
const VOLMAP_DEFERRED = { bytes: 39200, why: "the volatility map: flows-ticker-volmap.js (the model, both strike axes, both colourings, the side columns, the tiles, the reading and the table) is the deferred group volmap, asked for when the module nears the viewport or its dock button opens it; it adds nothing to the eager JavaScript and links its own sheet" };
DEFERRED_KIB.tickerPage += VOLMAP_DEFERRED.bytes / 1024;
const BARS_DEFERRED = { bytes: 10501 + 41897 + 61, why: "flows-ticker-live.js stands aside in candle mode (61 B); the price chart with indicators: flows-bars-ind.js (nine indicators and their parameters) and flows-bars.js (the reduction to a frame, the canvas, the pointer and keyboard, the two dialogs) are the deferred group bars, asked for when the Chart view's box is on screen; they add nothing to the eager JavaScript and link their own sheet" };
DEFERRED_KIB.tickerPage += BARS_DEFERRED.bytes / 1024;
const ER_HALTS_LIVE = { od: "WP6-HALTS", bytes: 301, why: "the Events page connects the rail for the halts channel when the halts switch is on, and its halts pane follows the channel's state as it turns instead of the state at first paint (flows-er.js, a deferred group file)" };
DEFERRED_KIB.eventsPage += ER_HALTS_LIVE.bytes / 1024;
DEFERRED_KIB.unusualPage += FLOWLAB_LINK.belowBytes / 1024;
DEFERRED_KIB.flowlabPage = 80 + NN_ASK.bytes / 1024;
const RELATIONS_DAILY = { od: "DIR-2026-12-05-8", marketBytes: 13108, tickerBytes: 4384, mapCssBytes: 422, tickerCssBytes: 1012, why: "the owner's direction of 2026-12-05, item 8, Relations must work: flows-relations.js gains the Daily moves layer (the payload decoder, the groups, pairs and cross-sector lists, the ring of a group with its chords and 44 px hit targets, the states), and reads the nightly payload itself so the first-paint file does not, 19,489 to 32,597 B raw, deferred on the Market page; flows-ticker-movelab.js gains the Moves with block and its own read, 22,261 to 26,645 B raw, deferred on the ticker; flows-net-map.css gains the layer's rules, 8,670 to 9,092 B raw, on the three pages that load the sheet; flows-ticker.css gains the block's rules, 62,521 to 63,533 B raw" };
DEFERRED_KIB.marketPage += RELATIONS_DAILY.marketBytes / 1024;
DEFERRED_KIB.tickerPage += RELATIONS_DAILY.tickerBytes / 1024;
CSS_KIB.tickerPage += RELATIONS_DAILY.tickerCssBytes / 1024;
const MOVES_CLOSES = { od: "DIR-2026-12-05-9", bytes: 347, why: "the analyst's review of the live pages: the Moves detail drew its 21-session line from the card's score history, which a name that was never on a board does not have, so most names read as holding no closes while their card carries a year of daily bars; closesOf reads the daily bars and falls back to score history, flows-moves.js 57,545 to 57,892 B raw after the foot stopped repeating the four reading sentences" };
CEILING_KIB.movesPage += MOVES_CLOSES.bytes / 1024;
const SMILE_KINK = { od: "DIR-2026-12-05-1", readBytes: 509, readGzip: 200, fullBytes: 1993, fullGzip: 762, why: "the owner's direction of 2026-12-05, item 1, the gate withholds a confounding curve: the gate's limit is now a kink narrower than 0.45 of the quotes' spacing (kinkWidth for SVI and SSVI, quoteGap, the fallback for a card stored before the spacing was kept), which the read bundle carries to the ticker, 18,548 to 19,057 B raw; the full bundle also carries the fitter's spacing-relative sigma floor, the gate inside fitGrade and dk and why on a stored smile, 69,707 to 71,700 B raw, on the desk and the strategy page" };
CEILING_KIB.tickerPage += SMILE_KINK.readBytes / 1024;
GZIP_KIB.tickerPage += SMILE_KINK.readGzip / 1024;
for (const name of ["deskPage", "strategyPage"]) { CEILING_KIB[name] += SMILE_KINK.fullBytes / 1024; GZIP_KIB[name] += SMILE_KINK.fullGzip / 1024; }
const EARLY_READS = { od: "DIR-2026-12-05-6", kernelBytes: 668, kernelGzip: 190, earlyBytes: 1122, earlyGzip: 629, boardBytes: 1627, boardGzip: 442, netBytes: 113, routes: ["overviewPage", "sidePage", "watchPage", "marketPage", "movesPage", "tickerPage"], why: "the owner's direction of 2026-12-05, item 6, the speed of the site: a page's first reads leave before its scripts have run (flows-early.js, 1,122 B raw on the six page kinds that declare reads; the kernel hands each one to the first fetch of its address and bounds it by the caller's deadline or signal, and a chained deferred group loads without a second idle wait, flows-ui.js 77,177 to 77,845 B raw on every route that ships it); the board's row fit measures the table a handful of times where it measured once per trimmed row, 85,950 to 87,577 B raw; the flow network takes the universe columns its page already holds, flows-net.js 86,943 to 87,056 B raw, deferred" };
for (const name of Object.keys(CEILING_KIB)) {
  if (NO_UI_ROUTES.has(name)) continue;
  if (name !== "eventsPage") CEILING_KIB[name] += EARLY_READS.kernelBytes / 1024;
  GZIP_KIB[name] += EARLY_READS.kernelGzip / 1024;
}
for (const name of EARLY_READS.routes) { CEILING_KIB[name] += EARLY_READS.earlyBytes / 1024; GZIP_KIB[name] += EARLY_READS.earlyGzip / 1024; }
for (const name of ["sidePage", "watchPage"]) { CEILING_KIB[name] += EARLY_READS.boardBytes / 1024; GZIP_KIB[name] += EARLY_READS.boardGzip / 1024; }
for (const name of ["overviewPage", "marketPage", "unusualPage"]) DEFERRED_KIB[name] += EARLY_READS.netBytes / 1024;
const REVIEW_TWO = { od: "DIR-2026-12-05-9", movesBytes: 147, movesGzip: 51, floorBytes: 1272, belowBytes: 1575, why: "the owner's direction of 2026-12-05, item 9, use every page and refine it, three findings of the review of the live pages: the Moves detail prints the reason beside each dash of its card block (dashWhy and four reasons, on the eager route); the Market Floor stretches its row pitch until the floor fills its stage instead of leaving two fifths of it empty (fitBox, stretchOf, a binary search over the pitch, and the camera fitted to the pillars drawn, in the deferred floor group); Home's Reporting row prints its date alone and, in its tag, whether the report is before the open or after the close, read from the earnings calendar the events payload already carries (reportTimes, reportTag, a Time column in the detail table, in the deferred home-below group)" };
CEILING_KIB.movesPage += REVIEW_TWO.movesBytes / 1024;
GZIP_KIB.movesPage += REVIEW_TWO.movesGzip / 1024;
DEFERRED_KIB.marketPage += REVIEW_TWO.floorBytes / 1024;
DEFERRED_KIB.overviewPage += REVIEW_TWO.belowBytes / 1024;
DEFERRED_KIB.overviewPage += HOME_WIDE.deferredBytes / 1024;
DEFERRED_KIB.overviewPage += (HOME_PICTURE.belowBytes + HOME_PICTURE.tideBytes + HOME_PICTURE.netBytes) / 1024;
const ASK_LOOKUPS = { od: "N5", bytes: 1749, gzip: 649, why: "the Ask box looks things up before it answers (release 2.40.0): the dock file flows-ask.js names what the Neuron looked up in a Looked up mark on the answer and in its method (the Waterfall's strong clusters among them for the owner), who chose the lookups, that none called the feed and what was not found, which grew it by 1,749 B raw and 649 B gzip (69,388 to 71,137 B) on every route that defers the dock" };
for (const name of Object.keys(DEFERRED_KIB)) if (DEFERRED_KIB[name] > 0) DEFERRED_KIB[name] += ASK_LOOKUPS.bytes / 1024;
const FINANCIALS = { od: "DIR-2026-12-06-D5", tickerBytes: 977, tickerGzip: 186, deferredBytes: 32008, why: "the owner's direction of 2026-12-06, a financials module on every asset's page: flows-ticker-fin.js is the deferred group fin, asked for when the module nears the viewport and declared only under the design switch (32,008 B raw, 1,057 B of it the one row that names the blocks sharing one absent reason, with its own sheet of 10,070 B that loads with it and is on no page's eager CSS); the eager flows-ticker.js gains buildFinancials, the module's info, the dock entry and the reason a fund has none, 977 B raw" };
CEILING_KIB.tickerPage += FINANCIALS.tickerBytes / 1024;
GZIP_KIB.tickerPage += FINANCIALS.tickerGzip / 1024;
DEFERRED_KIB.tickerPage += FINANCIALS.deferredBytes / 1024;
const NAMES_ROWS = { od: "DIR-2026-12-06-D3", boardBytes: 763, boardGzip: 228, homeBytes: 783, homeGzip: 236, d2Bytes: 792, d2Gzip: 75, why: "the owner's direction of 2026-12-06, names and logos wherever a ticker is the subject: under the design switch flows-board.js puts the asset's mark where the sector glyph stood and the company's name on a row's second line, and writes the names into rows painted before the list arrived, 87,577 to 88,340 B raw on the two boards and the Watchlist; flows-overview.js does the same for Home's Bullish, Bearish and Leaders rows (a 20 px mark before the ticker, the name beside it where the tile has room), 115,743 to 116,526 B raw, with their rules in the design sheet, 115,347 to 116,139 B" };
for (const name of ["sidePage", "watchPage"]) { CEILING_KIB[name] += NAMES_ROWS.boardBytes / 1024; GZIP_KIB[name] += NAMES_ROWS.boardGzip / 1024; }
const SWARM_LABELS = { od: "UX-2026-12-15", why: "the user swarm of 2026-12-15, friction findings answered with a label, a title or a reason where the page said nothing: an empty board filter names the other board, the Premium column says what its sign means, the Events headers and the Macro count say what they hold, the Home and Market wording says which population a figure covers, and a dash carries its reason; each route's growth is measured here", routes: {"sidePage": {"raw": 270, "gzip": 110}, "watchPage": {"raw": 270, "gzip": 110}, "eventsPage": {"gzip": 85}, "ledgerPage": {"raw": 64}, "waterfallPage": {"raw": 137}} };
SWARM_LABELS.deferred = {"overviewPage": 75, "statusPage": 2};
for (const [name, n] of Object.entries(SWARM_LABELS.deferred)) DEFERRED_KIB[name] += n / 1024;
const ADDRESS_STATE = { od: "UX-2026-12-18", why: "the Moves filters and the selected name, and the Flow page's Calls and Puts choice, are kept in the address, so Back from a ticker page returns to the same view (flows-moves.js 745 B, flows-unusual.js 278 B, flows-feed-os.js 41 B)", routes: { movesPage: { raw: 745, gzip: 293 }, unusualPage: { raw: 319, gzip: 185 }, eventsPage: { raw: 41, gzip: 32 } } };
for (const [name, d] of Object.entries(ADDRESS_STATE.routes)) { CEILING_KIB[name] += d.raw / 1024; GZIP_KIB[name] += d.gzip / 1024; }
const COUNT_AND_CUE = { od: "UX-2026-12-18b", why: "the Premium ledger's resting line names why the outside columns are a dash (flows-sfc.js 192 B), the Home Headlines count follows the rows the fitter leaves (flows-overview.js 338 B, and 111 B of the deferred chunk)", routes: { ledgerPage: { raw: 192, gzip: 83 }, overviewPage: { raw: 338, gzip: 253 } }, deferred: { overviewPage: 111 } };
for (const [name, d] of Object.entries(COUNT_AND_CUE.routes)) { CEILING_KIB[name] += d.raw / 1024; GZIP_KIB[name] += d.gzip / 1024; }
for (const [name, n] of Object.entries(COUNT_AND_CUE.deferred)) DEFERRED_KIB[name] += n / 1024;
const SWARM_WATERFALL = { od: "UX-2026-12-18g", why: "the swarm's Waterfall findings: the Level filter offers the two lines the list can hold and the empty line says how many prints passed every gate, the scoring dialog opens on the 0 to 100 scale and the flag and strong lines, the empty detail panel says why the list is empty, the phone's panel switch is a 44 px target on a coarse pointer, and Retry keeps focus and says a repeat failure is one (flows-waterfall.js 145 B, flows-waterfall.css 56 B, flows-waterfall-past.js 563 B deferred; measured with wc -c and gzip -9 against origin/main)", routes: { waterfallPage: { raw: 145, gzip: 41, css: 56 } }, deferred: { waterfallPage: 563 } };
for (const [name, d] of Object.entries(SWARM_WATERFALL.routes)) { CEILING_KIB[name] += d.raw / 1024; GZIP_KIB[name] += d.gzip / 1024; CSS_KIB[name] += d.css / 1024; }
for (const [name, n] of Object.entries(SWARM_WATERFALL.deferred)) DEFERRED_KIB[name] += n / 1024;
const SWARM_FEEDS = { od: "UX-2026-12-18h", why: "the swarm's Events findings: the one-screen fitter's Show all button says how many rows it cut (flows-feed-os.js 101 B, on the three pages that load it), the Events dashes say why in their title, the realized list's header names its move, the Reaction popover defines its columns, and an FDA date between two listed sessions rides in the next one with its weekday (flows-events.js 709 B; measured with wc -c and gzip -9 against origin/main)", routes: { eventsPage: { raw: 810, gzip: 264 }, unusualPage: { raw: 101, gzip: 44 }, positioningPage: { raw: 101, gzip: 44 } } };
for (const [name, d] of Object.entries(SWARM_FEEDS.routes)) { CEILING_KIB[name] += d.raw / 1024; GZIP_KIB[name] += d.gzip / 1024; }
const SWARM_FILINGS = { od: "UX-2026-12-18i", why: "the swarm's Positioning and Political findings: the short-sale pane dates its figures, the insider strip says when it shows fewer days than the window, a hedge-fund legend, the filings list says what each row holds and opens on its title, the accumulating states are counted and named, and a filing with no stated side says so (flows-pos.js 256 B, flows-political.js 750 B; measured with wc -c and gzip -9 against origin/main)", routes: { positioningPage: { raw: 256, gzip: 103 }, politicalPage: { raw: 750, gzip: 201 } } };
for (const [name, d] of Object.entries(SWARM_FILINGS.routes)) { CEILING_KIB[name] += d.raw / 1024; GZIP_KIB[name] += d.gzip / 1024; }
const SWARM_BOOKS = { od: "UX-2026-12-18j", why: "the swarm's Macro, Ledger and Moves findings: the Names table says its unit and signs its tilt, the hero cells say what was bought, the Macro info dialog lists what the feed does not carry, and the Moves note says how many names were counted (flows-sfc.js 89 B, flows-moves.js 13 B, flows-macro.js minus 8 B, and 65 B of the ledger bundle the view code is built into; measured with wc -c and gzip -9 against origin/main)", routes: { ledgerPage: { raw: 89, gzip: 33 }, movesPage: { raw: 13, gzip: 27 }, macroPage: { raw: 0, gzip: 11 } }, deferred: { ledgerPage: 65 } };
for (const [name, d] of Object.entries(SWARM_BOOKS.routes)) { CEILING_KIB[name] += d.raw / 1024; GZIP_KIB[name] += d.gzip / 1024; }
for (const [name, n] of Object.entries(SWARM_BOOKS.deferred)) DEFERRED_KIB[name] += n / 1024;
const SWARM_STATUS = { od: "UX-2026-12-18k", why: "the swarm's Status findings: the banner names the sources it could not read and a store outage is a failed read, the worst-stale-key card says when it was not measured, and a repaint replaces only the lines that changed so focus and an open dialog keep their place (flows-status.js 1843 B eager, flows-status-latency.js 10 B deferred; measured with wc -c and gzip -9 against origin/main)", routes: { statusPage: { raw: 1843, gzip: 605 } }, deferred: { statusPage: 10 } };
for (const [name, d] of Object.entries(SWARM_STATUS.routes)) { CEILING_KIB[name] += d.raw / 1024; GZIP_KIB[name] += d.gzip / 1024; }
for (const [name, n] of Object.entries(SWARM_STATUS.deferred)) DEFERRED_KIB[name] += n / 1024;
for (const [name, d] of Object.entries(SWARM_LABELS.routes)) { CEILING_KIB[name] += (d.raw || 0) / 1024; GZIP_KIB[name] += (d.gzip || 0) / 1024; CSS_KIB[name] += (d.css || 0) / 1024; CSS_GZIP_KIB[name] += (d.cssGzip || 0) / 1024; }
const SWARM_R3 = { od: "UX-2026-12-19r3", why: "the user swarm of 2026-12-19, round 3: the Floor legend and phone line, the Now list popover, touch target and exact dollars, Home Show all counts, the ticker Last print and engine chip, the Events fitter and Week cells, the strategy and desk labels, the Positioning, Ledger, Macro and Status wording, Flow Lab and Waterfall copy, the pop-out pick and the folded names, and the keyboard focus rings of every page", routes: { aboutPage: { css: 207, cssGzip: 27 }, atlasPage: { css: 106, cssGzip: 16 }, deskPage: { raw: 118, gzip: 51, css: 336, cssGzip: 64 }, eventsPage: { raw: 482, gzip: 151, css: 223, cssGzip: 74 }, flowlabPage: { raw: 363, gzip: 121, css: 316, cssGzip: 59 }, flows2Page: { css: 160, cssGzip: 29 }, ledgerPage: { raw: 98, gzip: 35, css: 163, cssGzip: 26 }, loginPage: { css: 106, cssGzip: 16 }, macroPage: { raw: 802, gzip: 275, css: 106, cssGzip: 16 }, marketPage: { css: 365, cssGzip: 138 }, movesPage: { raw: 224, gzip: 52, css: 187, cssGzip: 36 }, networkPage: { raw: -46, gzip: -2, css: 106, cssGzip: 93 }, notFoundPage: { css: 207, cssGzip: 27 }, nowPage: { raw: 1199, gzip: 411, css: 683, cssGzip: 153 }, overviewPage: { raw: 79, gzip: 13, css: 191, cssGzip: 105 }, politicalPage: { css: 198, cssGzip: 41 }, positioningPage: { raw: 873, gzip: 238, css: 223, cssGzip: 74 }, rotationPage: { css: 160, cssGzip: 29 }, sidePage: { raw: 125, gzip: 48, css: 172, cssGzip: 26 }, statusPage: { raw: 21, gzip: 11, css: 106, cssGzip: 16 }, strategyPage: { raw: 175, gzip: 45, css: 260, cssGzip: 43 }, tickerPage: { raw: 570, gzip: 167, css: 484, cssGzip: 113 }, unusualPage: { raw: 685, gzip: 191, css: 223, cssGzip: 74 }, watchPage: { raw: 125, gzip: 48, css: 172, cssGzip: 26 }, waterfallPage: { raw: 565, gzip: 158, css: 106, cssGzip: 16 } } };
for (const [name, d] of Object.entries(SWARM_R3.routes)) { CEILING_KIB[name] += (d.raw || 0) / 1024; GZIP_KIB[name] += (d.gzip || 0) / 1024; CSS_KIB[name] += (d.css || 0) / 1024; CSS_GZIP_KIB[name] += (d.cssGzip || 0) / 1024; }
const SWARM_R4 = { od: "UX-2026-12-19r4", why: "the user swarm of 2026-12-19, round 4: the ticker's rail and failed-read wording, the Since and My list buttons, the Market Funds and Relations tabs, Macro's stamps and CPI, the Strategy lab's strip and custom name, the desk's sizing and short-call wording, the Rotation units and legend, the Status, Waterfall and atlas labels, the Positioning key and counts, the Political, Flow Lab and board readouts, and the Events and Moves headings", routes: { deskPage: { raw: 374, gzip: 91, css: 149, cssGzip: 26 }, eventsPage: { raw: 318, gzip: 84, css: 9, cssGzip: 7 }, flowlabPage: { raw: 140, gzip: 32 }, macroPage: { raw: 719, gzip: 243, css: 81, cssGzip: 11 }, marketPage: { raw: 70, gzip: 5, css: 296, cssGzip: 28 }, movesPage: { raw: 310, gzip: 84 }, politicalPage: { raw: 329, gzip: 118 }, positioningPage: { raw: 1192, gzip: 383, css: 61, cssGzip: 21 }, rotationPage: { raw: 507, gzip: 128, css: 146, cssGzip: 36 }, statusPage: { raw: 249, gzip: 91 }, strategyPage: { raw: 2831, gzip: 1048, css: 149, cssGzip: 26 }, tickerPage: { raw: 225, gzip: 74 }, unusualPage: { css: 9, cssGzip: 7 }, waterfallPage: { css: 281, cssGzip: 24 } } };
for (const [name, d] of Object.entries(SWARM_R4.routes)) { CEILING_KIB[name] += (d.raw || 0) / 1024; GZIP_KIB[name] += (d.gzip || 0) / 1024; CSS_KIB[name] += (d.css || 0) / 1024; CSS_GZIP_KIB[name] += (d.cssGzip || 0) / 1024; }
const SWARM_R5 = { od: "UX-2026-12-19r6", why: "the user swarm of 2026-12-19, round 5: the Now page's stamps, counts, gutter labels and statuses, Home's Reporting and Breadth rows and the Market tide year, the ticker's hedging note, second skip link, Gamma tab, signed capsule and retry announcements, the Floor and River readouts, the network map's links, definition and forced-colours rules, the Moves and board headings and sort memory, the Macro spread chips and short-window rules, the Strategy and desk sentences, the Ledger's spoken names and the Political late wording", routes: { aboutPage: { css: 70, cssGzip: 5 }, atlasPage: { raw: 181, gzip: 54, css: 70, cssGzip: 5 }, deskPage: { raw: 542, gzip: 135, css: 183, cssGzip: 28 }, eventsPage: { raw: 181, gzip: 54, css: 70, cssGzip: 5 }, flowlabPage: { raw: 1979, gzip: 623, css: 120, cssGzip: 12 }, flows2Page: { raw: 1055, gzip: 310, css: 121, cssGzip: 26 }, ledgerPage: { raw: 836, gzip: 311, css: 162, cssGzip: 7 }, loginPage: { css: 70, cssGzip: 5 }, macroPage: { raw: 458, gzip: 126, css: 871, cssGzip: 149 }, marketPage: { raw: 181, gzip: 54, css: 1023, cssGzip: 172 }, movesPage: { raw: 518, gzip: 172, css: 190, cssGzip: 52 }, networkPage: { raw: 181, gzip: 54, css: 1023, cssGzip: 171 }, notFoundPage: { css: 70, cssGzip: 5 }, nowPage: { raw: 379, gzip: 135, css: 70, cssGzip: 5 }, overviewPage: { raw: 353, gzip: 104, css: 1208, cssGzip: 230 }, politicalPage: { raw: 1020, gzip: 267, css: 173, cssGzip: 14 }, positioningPage: { raw: 181, gzip: 54, css: 70, cssGzip: 5 }, rotationPage: { raw: 181, gzip: 54, css: 70, cssGzip: 5 }, sidePage: { raw: 723, gzip: 260, css: 70, cssGzip: 5 }, statusPage: { raw: 181, gzip: 54, css: 70, cssGzip: 5 }, strategyPage: { raw: 1034, gzip: 293, css: 70, cssGzip: 5 }, tickerPage: { raw: 1781, gzip: 525, css: 366, cssGzip: 74 }, unusualPage: { raw: 181, gzip: 54, css: 70, cssGzip: 5 }, watchPage: { raw: 723, gzip: 260, css: 70, cssGzip: 5 }, waterfallPage: { raw: 181, gzip: 54, css: 70, cssGzip: 5 } } };
for (const [name, d] of Object.entries(SWARM_R5.routes)) { CEILING_KIB[name] += (d.raw || 0) / 1024; GZIP_KIB[name] += (d.gzip || 0) / 1024; CSS_KIB[name] += (d.css || 0) / 1024; CSS_GZIP_KIB[name] += (d.cssGzip || 0) / 1024; }
const SWARM_R5_KERNEL = { od: "UX-2026-12-19r6", bytes: 181, why: "a deferred group whose script fails to load puts focus on its slot and announces the retry (flows-ui.js, 181 B raw), already counted in every route of SWARM_R5 and named here for the core-alone bound" };
const FLOWLAB_DRILL_MINUTES = { od: "UX-2026-12-19r6", bytes: 1673, why: "the contract drill's Minutes chart reads out each minute by pointer and arrow keys, carries a zero label and hourly TRT ticks and drops the false no-unit sentence (flows-drill.js 18,283 to 19,956 B raw), already counted in the Flow Lab route of SWARM_R5" };
CEILING_KIB.overviewPage += NAMES_ROWS.homeBytes / 1024;
const FOCUS_KEEP = { od: "UX-2026-12-19r5", kernelBytes: 222, kernelGzip: 47, fileBytes: 3355, why: "a repaint that rebuilds the focused control dropped a keyboard reader to the top of the page on the Desk, Macro, Market, Moves, Home, Political, Strategy, Rotation and the ticker: flows-ui.js carries a two-line stub (222 B raw, 47 B gzip, on every route that loads the kernel) that loads flows-focus-keep.js, the file that puts focus back on the rebuilt control, on the first focus of the page, so a reader who never focuses anything downloads nothing; the file (3,355 B) is counted as a deferred file of each of those routes" };
const KERNEL_FREE = new Set(["aboutPage", "loginPage", "notFoundPage"]);
for (const name of Object.keys(CEILING_KIB)) if (!KERNEL_FREE.has(name)) { CEILING_KIB[name] += FOCUS_KEEP.kernelBytes / 1024; GZIP_KIB[name] += FOCUS_KEEP.kernelGzip / 1024; }
const MARKET_WORDS = { od: "UX-2026-12-18c", bytes: 718, gzip: 230, deferredBytes: 350, why: "the 2026-12-18 user swarm on the Market page: the hero's net tide, breadth and put to call open a disclosure, the ETF cells and the Volatility card take one source for implied volatility and say whose options the tide covers, the cap-weighted sheet says what the net tide is, the Extremes columns and the Floor legend say what they rank (flows-market.js 718 B raw and 230 B gzip, the deferred chunk 243 B and the Floor 107 B raw, measured with node tests/flows-weight.mjs); no CSS byte moves" };
CEILING_KIB.marketPage += MARKET_WORDS.bytes / 1024;
GZIP_KIB.marketPage += MARKET_WORDS.gzip / 1024;
DEFERRED_KIB.marketPage += MARKET_WORDS.deferredBytes / 1024;
GZIP_KIB.overviewPage += NAMES_ROWS.homeGzip / 1024;
const NAMES_MOVES = { od: "DIR-2026-12-06-D3", bytes: 1483, gzip: 475, d2Bytes: 634, d2Gzip: 91, why: "the owner's direction of 2026-12-06, names and logos wherever a ticker is the subject, on Moves: under the design switch flows-moves.js puts a 16 px mark before the ticker of every row of its two lists and before the selected name in its panel, and writes the company's name into the row's title and spoken label and beside the sector in the panel (1,483 B raw); the design sheet makes the ticker's column room for the mark at three widths (634 B)" };
CEILING_KIB.movesPage += NAMES_MOVES.bytes / 1024;
GZIP_KIB.movesPage += NAMES_MOVES.gzip / 1024;
const NAMES_POLITICAL = { od: "DIR-2026-12-06-D3", bytes: 1682, gzip: 539, d2Bytes: 964, d2Gzip: 118, why: "the owner's direction of 2026-12-06, names and logos wherever a ticker is the subject, on Political: under the design switch flows-political.js puts a 16 px mark before the ticker of every stock row and every filing row and before the selected stock in its panel, and writes the company's name into the title and spoken label of rows and map tiles and beside the stated reason in the panel (1,682 B raw); the design sheet widens the ticker's column of the stock list at three container widths and of the filings list (964 B)" };
CEILING_KIB.politicalPage += NAMES_POLITICAL.bytes / 1024;
GZIP_KIB.politicalPage += NAMES_POLITICAL.gzip / 1024;
const GLASS_WELLS = { od: "DIR-2026-12-07-28", d2Bytes: 982, d2Gzip: 156, why: "the owner's direction of 2026-12-07, one physically based glass and ground on every page: under the design switch the scenes draw on the pane's own glass, so the opaque wells the current design gives the Floor, the Session, the flow network, its slot and the ticker's surface canvas are transparent, and Market's hero strip is one glass pane with the pane rim, hairline dividers and its tone washes made translucent (flows-d2.css 118,309 to 119,291 B raw, 16,692 to 16,848 B gzip); the shader's seek list in flows-glass.css gains the strip, 10 B" };
const NAMES_EVENTS = { od: "DIR-2026-12-06-D3", deferredBytes: 474, d2Bytes: 451, d2Gzip: 50, why: "the owner's direction of 2026-12-06, names and logos wherever a ticker is the subject, on Home's Reporting tile: under the design switch flows-overview-below.js (the deferred group home-below) wraps each reporting name in a span that carries the asset's mark and the company's name as its title (474 B raw); the design sheet shows the mark only where the tile has the room, on a stage of 2,000 by 1,100 px or more (451 B)" };
DEFERRED_KIB.overviewPage += NAMES_EVENTS.deferredBytes / 1024;
const BENTO_NET = { od: "DIR-2026-12-06-D1", bytes: 26, gzip: 13, deferredBytes: 139, mapBytes: 94, why: "the owner's direction of 2026-12-06, Home in the picture's placement: at 1440 x 820 the network tile is 574 px wide and the condensed map drew one layer at a time below 640 px, where the picture shows four; flows-net-map.js takes the width under which it shows one layer as an option and narrows its chips to 104 px between 480 and 640 px (25,818 to 25,912 B raw, deferred on every page that draws the map), and flows-overview.js asks for 480 px under the design switch (116,526 to 116,552 B raw); the bento's Headlines tile keeps eight rows, as the picture does (flows-overview-below.js 46,414 to 46,459 B raw)" };
CEILING_KIB.overviewPage += BENTO_NET.bytes / 1024;
GZIP_KIB.overviewPage += BENTO_NET.gzip / 1024;
DEFERRED_KIB.overviewPage += BENTO_NET.deferredBytes / 1024;
for (const name of ["marketPage", "unusualPage", "networkPage"]) if (DEFERRED_KIB[name] !== undefined) DEFERRED_KIB[name] += BENTO_NET.mapBytes / 1024;
const HEADLINES_FIRST = { od: "DIR-2026-12-05-9", belowBytes: 1694, why: "the owner's direction of 2026-12-05, item 9, a finding of the review of the live Home page: the Headlines tile led with the newest row whatever it was, and 51 of the 60 rows stored on 2026-12-04 came from three release wires. The feed's major flag does not separate the two kinds (seven of the nine rows it flagged that day were release-wire rows), so the tile and the eight rows behind All are picked by source tier: a newsroom row that is major or names a screened or carded name, a newsroom row, a release that is major or names one, a release, and a law-firm notice on a release wire last, shown in stored order with the rule stated in the list's lead only when it changed the list (the ten release wires, the notice pattern, newsTier, newsPick and one clause of the cap sentence, in the deferred Home chunk; the list and the pattern are held equal to the leaf's by the Home headlines render test). The first-paint file's 102 bytes, the set of universe names it hands the painter and the repaint when the universe lands, fit the headroom it had." };
DEFERRED_KIB.overviewPage += HEADLINES_FIRST.belowBytes / 1024;
for (const name of ["marketPage", "overviewPage", "networkPage"]) CSS_KIB[name] += RELATIONS_DAILY.mapCssBytes / 1024;
const NETMAP_SHARE = { od: "UX-2026-12-18c", bytes: 228, why: "the condensed network's readout of a name says its share of its own sector where the sector has its own chip (flows-net-map.js 25,987 to 26,215 B raw), deferred on every page that draws the map" };
for (const name of Object.keys(DEFERRED_KIB)) if (DEFERRED[name] && JSON.stringify(DEFERRED[name]).includes("flows-net-map.js")) DEFERRED_KIB[name] += NETMAP_SHARE.bytes / 1024;
const EVENTS_POPOVERS = { od: "UX-2026-12-18c", gzip: -135, why: "the Earnings, Macro and FDA About popovers are shorter and the long notes sit behind one closed fold (flows-events.js 57,706 to 57,128 B raw, 16,241 to 16,106 B gzip)" };
GZIP_KIB.eventsPage += EVENTS_POPOVERS.gzip / 1024;
const ONE_BAR = {
  od: "OVERHAUL-7", js: -8537, jsGzip: -2755, css: -3617, cssGzip: -338, kernelBytes: -3623, dockFile: 72975, slack: 1024,
  more: { overviewPage: { js: -488, jsGzip: -168, css: -734, cssGzip: -228 }, tickerPage: { js: 155, jsGzip: 50, css: -734, cssGzip: -228 } },
  groups: { bar: { bytes: 54384, gzip: 19943 }, "bar-ask": { bytes: 65066, gzip: 19912 }, define: { bytes: 34675, gzip: 12658 } },
  sheets: { "/assets/css/flows-bar.css": 11880, "/assets/css/flows-bar-ask.css": 20461 },
  why: "one bar replaces the search palette and the Ask panel. Every route stops shipping flows-dock.js (4,914 B) and the palette in flows-ui.js (78,938 to 75,315 B), and the panel's rules leave flows.css (82,390 to 78,773 B), so each ceiling falls by what its page saved. What the bar needs loads after the page: the finder when the browser is idle, the answer when a question is asked, the definitions when a figure is asked about. They replace the panel's one deferred file, flows-ask.js (72,975 B). All figures measured on the branch, page by page, against the release it was cut from",
};
for (const name of Object.keys(CEILING_KIB)) {
  const own = ONE_BAR.more[name] || {}, kernel = !KERNEL_FREE.has(name);
  if (kernel) { CEILING_KIB[name] += (ONE_BAR.js + (own.js || 0)) / 1024; GZIP_KIB[name] += (ONE_BAR.jsGzip + (own.jsGzip || 0)) / 1024; }
  CSS_KIB[name] += (ONE_BAR.css + (own.css || 0)) / 1024;
  CSS_GZIP_KIB[name] += (ONE_BAR.cssGzip + (own.cssGzip || 0)) / 1024;
}
const barAllowance = (charted) => Object.values(ONE_BAR.groups).reduce((a, g) => a + g.bytes, 0) + ONE_BAR.slack + (charted ? 0 : sizeOf(CHART_FILE));

const FLOOR_BYTES = 1024;
const EAGER_KERNEL = [
  { team: "V", name: "freshness pill", kib: 0.3, landed: { file: "/assets/js/flows-ui.js", has: /\bfreshAll\b/ } },
  { team: "V", name: "FlowsUI.defer", kib: 1.8, landed: { file: "/assets/js/flows-ui.js", has: /\bfunction defer\(/, from: /\n  const loadJs = /, to: /\n  const link = / } },
  { team: "V", name: "FlowsUI.link queue stub", kib: 0.4, landed: { file: "/assets/js/flows-ui.js", has: /\bconst link = / } },
  { team: "L", name: "frame scheduler core", kib: 1.5, landed: null },
  { team: "F", name: "Flow Radar stub", kib: 0.4, landed: null },
  { team: "F", name: "X-Basis", kib: 0.3, landed: null },
];
const NO_RELIEF_ROW = "no relief row yet (plan 5.7)";
const BELOW_FLOOR = {
  tickerPage: "OD-08",
  sidePage: NO_RELIEF_ROW,
  watchPage: NO_RELIEF_ROW,
  movesPage: NO_RELIEF_ROW,
  marketPage: NO_RELIEF_ROW,
  networkPage: NO_RELIEF_ROW,
  nowPage: NO_RELIEF_ROW,
  overviewPage: NO_RELIEF_ROW,
  statusPage: "OD-STATUS-1: the follow-up that moves the non-Health painters of flows-status.js into the status-panels group",
};

const LOADER = /createElement\(\s*["']script["']\s*\)|\bh\(\s*["']script["']|\bimport\(|new\s+Worker\(|importScripts\(/;
const LOADERS = new RegExp(LOADER.source, "g");

function declarationProblems(html, table, route) {
  const problems = [];
  const seen = new Map();
  const own = new Set([...html.matchAll(/<script[^>]+src="([^"?]+)/g)].map((m) => m[1]));
  for (const m of html.matchAll(/<i\b[^>]*\bdata-defer=[^>]*>/g)) {
    const tag = m[0];
    const group = (/\bdata-defer="([^"]*)"/.exec(tag) || [])[1];
    const src = (/\bdata-src="([^"]*)"/.exec(tag) || [])[1];
    if (!group) { problems.push("a deferred element has no group name"); continue; }
    if (!/\shidden(\s|>|=)/.test(tag)) problems.push(`${group}: the element is not hidden`);
    if (src === undefined) { problems.push(`${group}: no data-src`); continue; }
    if (/[\s,;|]/.test(src)) { problems.push(`${group}: one file per element, and ${JSON.stringify(src)} is a list the version scan cannot read past its first URL`); continue; }
    const m2 = /^(\/assets\/js\/[A-Za-z0-9._-]+\.js)\?v=\d+$/.exec(src);
    if (!m2) { problems.push(`${group}: ${src} is not a versioned /assets/js/ path`); continue; }
    const file = m2[1];
    if (own.has(file)) problems.push(`${group}: ${file} is also a script src of the route`);
    const listed = table.groups[group];
    if (listed === undefined) problems.push(`${group}: not in DEFERRED for ${route}`);
    else if (!(Array.isArray(listed) ? listed : [listed]).includes(file)) problems.push(`${group}: ${file} is not among DEFERRED's files for the group`);
    if (!seen.has(group)) seen.set(group, []);
    seen.get(group).push(file);
  }
  for (const [group, files] of Object.entries(table.groups)) {
    const want = Array.isArray(files) ? files : [files];
    const got = seen.get(group) || [];
    for (const f of want) if (!got.includes(f)) problems.push(`${group}: DEFERRED lists ${f} and the page declares no element for it`);
  }
  return problems;
}

const pageNames = Object.keys(PAGES)
  .filter((k) => typeof PAGES[k] === "function" && /Page$/.test(k))
  .sort();

ok(pageNames.length >= 12,
   `every page function is discovered from the module rather than listed here ` +
   `(${pageNames.length} found) — a route added without a ceiling below fails this suite ` +
   `rather than shipping unmeasured`);

const measured = [];

for (const name of pageNames) {
  let html;
  try {
    html = String(PAGES[name]({ username: "tester", ticker: "AAPL", net: true, live: name === "ledgerPage", eventrisk: name === "eventsPage", scenes: name === "tickerPage", research: name === "tickerPage", bars: name === "tickerPage", privateLens: name === "tickerPage", voldesk: name === "marketPage", push: name === "waterfallPage", design: name === "overviewPage" || name === "tickerPage" }));
  } catch (error) {
    assert.fail(`${name} threw while rendering: ${error && error.message}`);
  }

  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)]
    .map((m) => m[1].split("?")[0]);

  ok(srcs.length > 0, `${name} emits at least one script, so the measurement has a subject`);

  let bytes = 0;
  let gzip = 0;
  const parts = [];
  for (const src of srcs) {

    let size = null;
    try { size = sizeOf(src); } catch { size = null; }
    ok(size !== null,
       `${name} emits ${src} and that file exists — a deferred script that 404s leaves the ` +
       `route a shell with no renderer, and it fails silently: the document renders, nothing ` +
       `draws, and no error reaches anything that watches`);
    if (size === null) continue;
    ok(size > 0, `${src} is not empty`);
    bytes += size;
    gzip += gzipOf(src);
    parts.push(src.split("/").pop() + " " + Math.round(size / 1024) + "k");
  }

  const hrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)]
    .map((m) => m[1].split("?")[0]);
  ok(hrefs.length > 0, `${name} emits at least one stylesheet, so the CSS measurement has a subject`);
  let css = 0;
  let cssGzip = 0;
  for (const href of hrefs) {
    let size = null;
    try { size = sizeOf(href); } catch { size = null; }
    ok(size !== null, `${name} links ${href} and that file exists`);
    if (size === null) continue;
    css += size;
    cssGzip += gzipOf(href);
  }

  measured.push({ name, kib: bytes / 1024, raw: bytes, bytes, gzip, css, cssGzip, parts, html, srcs });
}

measured.sort((a, b) => b.kib - a.kib);
console.log("  route JavaScript, uncompressed:");
for (const m of measured) {
  const ceiling = CEILING_KIB[m.name];
  console.log(
    "    " + String(Math.round(m.kib)).padStart(4) + "k" +
    (ceiling ? " / " + String(ceiling) + "k" : "  (no ceiling)") +
    "  " + m.name.replace(/Page$/, "").padEnd(10) + m.parts.join("  "));
}

{
  const kib = (n) => (n / 1024).toFixed(1);
  const rows = [...measured].sort((a, b) => a.name.localeCompare(b.name));
  const head = ["route", "JS raw", "JS gzip", "CSS raw", "CSS gzip"];
  const line = (cells) => "  " + cells.map((c, i) => (i === 0 ? String(c).padEnd(10) : String(c).padStart(22))).join("");
  console.log("  weight ledger, KiB used / ceiling (headroom):");
  console.log(line(head));
  const table = [];
  for (const m of rows) {
    const cells = BASES.map((b) => `${kib(m[b.key])} / ${b.ceilings[m.name]} (${kib(b.ceilings[m.name] * 1024 - m[b.key])})`);
    console.log(line([m.name.replace(/Page$/, ""), ...cells]));
    table.push("| " + [m.name.replace(/Page$/, ""), ...cells].join(" | ") + " |");
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        "\n### Flows weight ledger, KiB used / ceiling (headroom)\n\n| route | JS raw | JS gzip | CSS raw | CSS gzip |\n|---|---|---|---|---|\n" +
        table.join("\n") + "\n");
    } catch {}
  }
}

for (const m of measured) {
  const faults = judge(m);
  eq(faults.join("; "), "",
     `${m.name} is inside all four ceilings and no ceiling hangs loose of it. Raw JavaScript stays the binding ` +
     `basis (parse and compile cost follows raw bytes); gzip and CSS ceilings sit 2-3 KiB above the measurement. ` +
     `A change that saves bytes lowers the ceiling in the same diff, so the saving cannot be spent by the next ` +
     `change unseen; one that adds them raises it in the diff where it can be argued`);
}

{
  const base = { name: "marketPage", raw: 240782 + ONE_BAR.js + RT_HALTS.bytes + RT_PRINTS.bytes + RT_NETFLOW.bytes + RT_STRIKES.bytes + RT_FALL.bytes + RT_ALERTS.bytes + PULSE_BEAT.bytes + EARLY_READS.kernelBytes + EARLY_READS.earlyBytes + HOME_PICTURE.kernelBytes + MARKET_TIDE_LATER.bytes + MARKET_WORDS.bytes + (SWARM_R3.routes.marketPage.raw || 0) + ((SWARM_R4.routes.marketPage || {}).raw || 0) + ((SWARM_R5.routes.marketPage || {}).raw || 0), gzip: 72969 + ONE_BAR.jsGzip + RT_HALTS.gzip + RT_PRINTS.gzip + RT_NETFLOW.gzip + RT_STRIKES.gzip + RT_FALL.gzip + RT_ALERTS.gzip + PULSE_BEAT.gzip + EARLY_READS.kernelGzip + EARLY_READS.earlyGzip + HOME_PICTURE.kernelGzip + MARKET_WORDS.gzip + (SWARM_R3.routes.marketPage.gzip || 0) + ((SWARM_R4.routes.marketPage || {}).gzip || 0) + ((SWARM_R5.routes.marketPage || {}).gzip || 0), css: 137186 + ONE_BAR.css + PULSE_BEAT.cssBytes + 488 + RELATIONS_DAILY.mapCssBytes + NETMAP_FIND.cssBytes + ASSET_MARK.cssBytes + LOGO_FRAME.cssBytes + NETMAP_FOLD.cssBytes + (SWARM_R3.routes.marketPage.css || 0) + ((SWARM_R4.routes.marketPage || {}).css || 0) + ((SWARM_R5.routes.marketPage || {}).css || 0), cssGzip: 28551 + ONE_BAR.cssGzip + PULSE_BEAT.cssGzip + 141 + ASSET_MARK.cssGzip + LOGO_FRAME.cssGzip + (SWARM_R3.routes.marketPage.cssGzip || 0) + ((SWARM_R4.routes.marketPage || {}).cssGzip || 0) + ((SWARM_R5.routes.marketPage || {}).cssGzip || 0) };
  eq(judge(base).join("; "), "", "the ledger judge passes today's market route");
  ok(judge({ ...base, gzip: base.gzip + 8 * 1024 }).length > 0,
     "the judge fails a route inflated by 8 KiB of gzip");
  ok(judge({ ...base, raw: base.raw + 8 * 1024 }).length > 0, "the judge fails a route inflated by 8 KiB raw");
  ok(judge({ ...base, css: base.css + 8 * 1024 }).length > 0, "the judge fails a stylesheet inflated by 8 KiB");
  ok(judge({ ...base, cssGzip: base.cssGzip + 8 * 1024 }).length > 0, "the judge fails a stylesheet inflated by 8 KiB of gzip");
  ok(judge({ ...base, gzip: base.gzip - 8 * 1024 }).length > 0,
     "the ratchet fails a route that saved 8 KiB of gzip and left its ceiling where it was");
  ok(judge({ ...base, raw: base.raw - 13 * 1024 }).length > 0,
     "the ratchet fails a route that saved 13 KiB raw and left its ceiling where it was");
  ok(judge({ ...base, name: "nowhere" }).length === 4, "a route with no ceilings fails on all four bases");
  const events = { name: "eventsPage", raw: 118228 + ONE_BAR.js + NN_KERNEL.bytes + HOME_PICTURE.kernelBytes + SWARM_FEEDS.routes.eventsPage.raw + (SWARM_R3.routes.eventsPage.raw || 0) + ((SWARM_R4.routes.eventsPage || {}).raw || 0) + ((SWARM_R5.routes.eventsPage || {}).raw || 0), gzip: 40627 + ONE_BAR.jsGzip + SWARM_FEEDS.routes.eventsPage.gzip + NN_KERNEL.gzip + EVENTS_ER.gzip + PULSE_BEAT.gzip + LENS_GATE.gzip + EARLY_READS.kernelGzip + HOME_PICTURE.kernelGzip + (SWARM_LABELS.routes.eventsPage.gzip || 0) + (SWARM_R3.routes.eventsPage.gzip || 0) + ((SWARM_R4.routes.eventsPage || {}).gzip || 0) + ((SWARM_R5.routes.eventsPage || {}).gzip || 0), css: 119045 + ONE_BAR.css + NN_FLOWS_CSS.bytes + RAIL_FIT.bytes + RAIL_TEN.bytes + ER_HALTS_CSS.cssBytes + PULSE_BEAT.cssBytes + ORB_SLOT.bytes + COLD_GROUND.bytes + ASSET_MARK.cssBytes + LOGO_FRAME.cssBytes + (SWARM_R3.routes.eventsPage.css || 0) + ((SWARM_R4.routes.eventsPage || {}).css || 0) + ((SWARM_R5.routes.eventsPage || {}).css || 0), cssGzip: 24824 + ONE_BAR.cssGzip + NN_FLOWS_CSS.gzip + RAIL_FIT.gzip + ER_HALTS_CSS.cssGzip + PULSE_BEAT.cssGzip + ORB_SLOT.gzip + COLD_GROUND.gzip + ASSET_MARK.cssGzip + LOGO_FRAME.cssGzip + (SWARM_R3.routes.eventsPage.cssGzip || 0) + ((SWARM_R4.routes.eventsPage || {}).cssGzip || 0) + ((SWARM_R5.routes.eventsPage || {}).cssGzip || 0) };
  eq(judge(events).join("; "), "", "events, whose ceiling is held for the earnings strip, passes with its wide raw headroom");
  eq(Object.keys(HELD_RAW_KIB).join(", "), "eventsPage", "events is the only route whose raw ceiling is held above the ratchet");
}

for (const name of Object.keys(CEILING_KIB)) {
  for (const t of [GZIP_KIB, CSS_KIB, CSS_GZIP_KIB]) {
    ok(Object.prototype.hasOwnProperty.call(t, name) && Object.keys(t).length === Object.keys(CEILING_KIB).length,
       `${name} has an entry in every ceiling table and no table has a stray one`);
  }
}

for (const m of measured) {
  const ceiling = CEILING_KIB[m.name];
  ok(ceiling !== undefined,
     `${m.name} has a stated ceiling — a route measured at ${Math.round(m.kib)}k with no ` +
     `budget is a route nobody chose the size of`);
  if (ceiling === undefined) continue;
  ok(m.kib <= ceiling,
     `${m.name} ships ${Math.round(m.kib)}k of JavaScript, inside its ${ceiling}k ceiling. ` +
     `If this fails, the question is whether the route needed what it just gained — raising ` +
     `the ceiling is a decision and should look like one in the diff`);
}

for (const name of Object.keys(CEILING_KIB)) {
  ok(pageNames.includes(name),
     `the ceiling for ${name} guards a route that still exists — a stale entry reads as a ` +
     `budget and enforces nothing`);
}

{
  const heaviest = measured[0];
  const panelRoutes = measured.filter((m) => m.parts.some((p) => /^flows-panels\.js/.test(p)));
  const dossierRoutes = measured.filter((m) => m.parts.some((p) => /^flows-ticker\.js/.test(p)));
  ok(heaviest.kib > 250,
     `the heaviest route still ships over 250k (${Math.round(heaviest.kib)}k on ` +
     `${heaviest.name}) — asserted as a STANDING FACT rather than as a target, so that the ` +
     `day someone splits that bundle this line fails and has to be rewritten deliberately ` +
     `rather than the improvement passing unnoticed`);

  eq(panelRoutes.length, 0,
     `no route links flows-panels.js (${panelRoutes.map((m) => m.name).join(", ") || "none"}) — the panel ` +
     `library was deleted when the ticker dossier was rebuilt on FlowsUI, and its renderers now live in ` +
     `the dossier's own controller`);
  ok(!existsSync(new URL("assets/js/flows-panels.js", REPO)), "and the file itself is gone, not orphaned");
  eq(dossierRoutes.map((m) => m.name).join(", "), "tickerPage",
     `the dossier's renderers ship on exactly one route — the bundle they replaced was on four, and on ` +
     `three of them the only thing that ever reached it was the card dialog: none of flows-overview.js, ` +
     `flows-board.js or flows-watch.js contains the string FlowsPanels, and on /flows/watch/ not even the ` +
     `dialog did, because that page minted no opener for its delegation to find`);
}

{

  {
    for (const route of measured) {
      ok(!route.parts.some((part) => /^flows-drawers\.js/.test(part)),
         `no route links flows-drawers.js (${route.name}) — it was the deferred half of the old panel library`);
    }
    ok(!existsSync(new URL("assets/js/flows-drawers.js", REPO)),
       "and it is deleted rather than orphaned: its drawers were folded into the dossier's modules");
    const dossier = readFileSync(new URL("assets/js/flows-ticker.js", REPO), "utf8");
    ok(!/createElement\(\s*["']script["']\s*\)|import\(/.test(dossier),
       "the dossier defers no script of its own, so the ticker row above counts every byte the page " +
       "runs — the old page arrived at 422k and fetched 89k of drawers after it, which this table never saw");
  }

  {
    const ui = readFileSync(new URL("assets/js/flows-chart.js", REPO), "utf8");
    const exported = ui.match(/const chart = Object\.freeze\(\{([\s\S]*?)\}\);/);
    ok(exported && /\bline\b/.test(exported[1]) && /\bLEVELS\b/.test(exported[1]),
       "the chart export list is found, so the next line reads it rather than nothing");
    const dead = ["cone", "levels", "area"].filter((name) => new RegExp("\\b" + name + "\\b").test(exported[1]));
    eq(dead.join(", "), "",
       "FlowsUI.chart exports none of cone, levels or area: no page drew them, and they shipped on every Flows route");
    ok(!/function (cone|levels|area)\(/.test(ui), "and their bodies are deleted, not merely unexported");
    for (const route of measured) {
      ok(!route.parts.some((part) => /^flows-cursor\.js/.test(part)), `no route links flows-cursor.js (${route.name})`);
    }
    ok(!existsSync(new URL("assets/js/flows-cursor.js", REPO)), "and flows-cursor.js is deleted rather than orphaned");
  }

  {
    const CHART_ROUTES = ["deskPage", "flowlabPage", "macroPage", "marketPage", "overviewPage", "sidePage", "strategyPage", "tickerPage",
      "unusualPage", "watchPage"];
    const FREE_ROUTES = ["aboutPage", "eventsPage", "loginPage", "notFoundPage", "politicalPage"];
    const chartRoutes = measured.filter((m) => m.parts.some((p) => /^flows-chart\.js/.test(p))).map((m) => m.name).sort();
    eq(chartRoutes.join(", "), CHART_ROUTES.join(", "),
       "the chart library ships on exactly the nine routes that draw a chart, and the routes that draw none never download it");
    for (const name of FREE_ROUTES) {
      ok(pageNames.includes(name) && !chartRoutes.includes(name), `${name} does not link flows-chart.js`);
    }
    for (const name of CHART_ROUTES) {
      const html = String(PAGES[name]({ username: "tester", ticker: "AAPL", net: true, live: name === "ledgerPage", eventrisk: name === "eventsPage", scenes: name === "tickerPage", research: name === "tickerPage", bars: name === "tickerPage", privateLens: name === "tickerPage", voldesk: name === "marketPage", push: name === "waterfallPage", design: name === "overviewPage" || name === "tickerPage" }));
      const order = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1].split("?")[0]);
      const at = order.indexOf("/assets/js/flows-ui.js");
      ok(at >= 0 && order[at + 1] === "/assets/js/flows-chart.js",
         `${name} links flows-chart.js directly after flows-ui.js, so no script between them captures a FlowsUI without chart`);
      ok(/<script src="[^"]*flows-chart\.js\?v=\d+" defer><\/script>/.test(html), `${name} loads it deferred at the asset version`);
    }
    const core = sizeOf("/assets/js/flows-ui.js"), lib = sizeOf("/assets/js/flows-chart.js");
    console.log("  flows-ui.js " + core + " B, flows-chart.js " + lib + " B");
    ok(core < 71000 + ONE_BAR.kernelBytes + SWARM_R5_KERNEL.bytes + FOCUS_KEEP.kernelBytes + NN_KERNEL.uiBytes + 64 + FORMAT_CORE.bytes + HORIZON_CORE.bytes + CALIB_READ.bytes + PULSE_BEAT.bytes + EARLY_READS.kernelBytes + HOME_PICTURE.kernelBytes, `flows-ui.js is the core alone (${core} B): the chart library is not in it`);
    ok(!/const chart = Object\.freeze|function (drawLine|diverging|heatmap|payoff|sparkline)\(/.test(readFileSync(new URL("assets/js/flows-ui.js", REPO), "utf8")),
       "and none of the chart drawing functions is left behind in the core");
  }

  for (const [group, files] of Object.entries(BAR_GROUPS)) {
    const raw = files.reduce((n, f) => n + sizeOf(f), 0), zipped = files.reduce((n, f) => n + gzipOf(f), 0), cap = ONE_BAR.groups[group];
    ok(raw <= cap.bytes + ONE_BAR.slack && raw >= cap.bytes - 3 * ONE_BAR.slack, `the ${group} group is ${raw} B raw, within 1 KiB over and 3 KiB under its stated ${cap.bytes} B (${ONE_BAR.od})`);
    ok(zipped <= cap.gzip + ONE_BAR.slack / 2, `and ${zipped} B gzip against its stated ${cap.gzip} B`);
    const wouldFit = measured.filter((m) => hasBar(m) && (CEILING_KIB[m.name] - m.kib) * 1024 >= raw);
    eq(wouldFit.length, 0, `the ${group} group (${raw} B) fits inside the eager headroom of no route, which is why it loads after the page`);
  }
  for (const [href, cap] of Object.entries(ONE_BAR.sheets)) {
    const bytes = sizeOf(href);
    ok(bytes <= cap + ONE_BAR.slack && bytes >= cap - 3 * ONE_BAR.slack, `${href} is ${bytes} B, within 1 KiB over and 3 KiB under its stated ${cap} B, and rides on its group rather than in the head`);
    for (const m of measured) ok(!new RegExp(`<link[^>]+href="${href}`).test(m.html), `${m.name} does not link ${href} in its head`);
  }
  console.log(`  the bar, on every page with the kernel: ${Object.entries(BAR_GROUPS).map(([g, files]) => `${g} ${files.reduce((n, f) => n + sizeOf(f), 0)} B (${files.reduce((n, f) => n + gzipOf(f), 0)} B gzip)`).join(", ")}`);
}

{
  const read = (src) => readFileSync(new URL("." + src, REPO), "utf8");
  const sizes = new Map();
  const bytesOf = (src) => { if (!sizes.has(src)) sizes.set(src, sizeOf(src)); return sizes.get(src); };

  for (const name of Object.keys(DEFERRED_KIB)) if (!KERNEL_FREE.has(name)) DEFERRED_KIB[name] += FOCUS_KEEP.fileBytes / 1024;
  console.log("  deferred JavaScript, uncompressed (allowance in KiB is stated, not derived):");
  for (const m of measured) {
    const table = tableOf(m);
    const problems = declarationProblems(m.html, table, m.name);
    eq(problems.join("; "), "", `${m.name} declares exactly the files DEFERRED and the bar list for it, one per <i hidden data-defer data-src> element`);
    eq(hasBar(m), !KERNEL_FREE.has(m.name), `${m.name}: every page with the kernel carries the bar, and no page without it does`);
    if (hasBar(m)) DEFERRED_KIB[m.name] += (barAllowance(m.srcs.includes(CHART_FILE)) - ONE_BAR.dockFile) / 1024;

    const files = [];
    for (const [group, list] of Object.entries(table.groups)) for (const f of Array.isArray(list) ? list : [list]) files.push({ f, how: "group " + group });
    if (m.srcs.includes("/assets/js/flows-ui.js")) { files.push({ f: SHARED_DEFERRED.link.file, how: "link" }); files.push({ f: SHARED_DEFERRED.keep.file, how: "keep" }); }
    for (const f of GPU_ONLY[m.name] || []) files.push({ f, how: "gpu" });

    let total = 0;
    for (const { f } of files) {
      ok(existsSync(new URL("." + f, REPO)) && bytesOf(f) > 0, `${m.name}: deferred ${f} exists and is not empty`);
      ok(!m.srcs.includes(f), `${m.name}: ${f} is deferred and also a script src of the route, so it would be paid for twice`);
      total += bytesOf(f);
    }
    m.deferredBytes = total;
    m.deferredFiles = files;
    const allowance = DEFERRED_KIB[m.name];
    ok(allowance !== undefined, `${m.name} has a stated deferred allowance`);
    ok(total <= allowance * 1024,
       `${m.name} defers ${Math.round(total / 1024)}k (${files.map((x) => x.f.split("/").pop()).join(", ") || "nothing"}), inside its stated ${allowance}k allowance — a deferred file that grows is a decision`);
    ok(m.bytes + total <= (CEILING_KIB[m.name] + allowance) * 1024,
       `${m.name}: eager plus deferred plus GPU-only is ${Math.round((m.bytes + total) / 1024)}k, inside ceiling ${CEILING_KIB[m.name]}k plus allowance ${allowance}k`);
    console.log("    " + m.name.replace(/Page$/, "").padEnd(10) + String(Math.round(total / 1024)).padStart(4) + "k / " + String(allowance).padStart(2) + "k  " + files.map((x) => x.f.split("/").pop() + " (" + x.how + ")").join("  "));
  }
  for (const m of measured) {
    const table = DEFERRED[m.name];
    if (!table || !table.modules) continue;
    for (const id of table.modules) ok(new RegExp(`<section[^>]*\\bid="${id}"`).test(m.html), `${m.name}: the module ${id} that DEFERRED lists is a section of the page`);
    for (const [group, list] of Object.entries(table.groups)) {
      for (const f of Array.isArray(list) ? list : [list]) {
        const chunk = read(f);
        const attached = /\.attach\(\{([^}]*)\}\)/.exec(chunk);
        if (!attached) continue;
        const names = attached[1].split(",").map((x) => x.trim()).filter(Boolean);
        ok(names.length >= 4, `${m.name}: the ${group} chunk hands ${names.length} painters back`);
        for (const nme of names) {
          ok(new RegExp(`\\bfunction ${nme}\\(`).test(chunk), `${m.name}: ${nme} is defined in ${f.split("/").pop()}`);
          for (const src of m.srcs) {
            if (/flows-(ui|fresh|rt)\.js$/.test(src)) continue;
            ok(!new RegExp(`\\bfunction ${nme}\\(`).test(read(src)), `${m.name}: and ${nme} is not also defined in the first-paint file ${src.split("/").pop()}`);
          }
        }
      }
    }
  }
  for (const name of Object.keys(DEFERRED)) ok(pageNames.includes(name), `DEFERRED names ${name}, a route that still exists`);
  for (const name of Object.keys(DEFERRED_KIB)) ok(pageNames.includes(name), `the allowance for ${name} guards a route that still exists`);

  {
    const bad = { groups: { net: "/assets/js/flows-net.js" } };
    const base = (extra) => `<script src="/assets/js/flows-ui.js?v=1" defer></script>${extra}`;
    const good = base('<i hidden data-defer="net" data-src="/assets/js/flows-net.js?v=1"></i>');
    eq(declarationProblems(good, bad, "fixture").join("; "), "", "the declaration checker passes a well-formed element");
    const has = (html, table, text) => declarationProblems(html, table, "fixture").some((p) => p.includes(text));
    ok(has(base('<i hidden data-defer="net" data-src="/assets/js/flows-net.js?v=1 /assets/js/flows-x.js?v=1"></i>'), bad, "one file per element"),
       "A SPACE-SEPARATED data-src FAILS: the version scan cannot see a second URL in a list");
    ok(has(base('<i hidden data-defer="net" data-src="/assets/js/flows-net.js?v=1,/assets/js/flows-x.js?v=1"></i>'), bad, "one file per element"), "and so does a comma-separated one");
    ok(has(good, { groups: {} }, "not in DEFERRED"), "A DEFERRED FILE MISSING FROM THE DEFERRED TABLE FAILS");
    ok(has(base(""), bad, "declares no element"), "a table entry with no element on the page fails");
    ok(has(base('<i hidden data-defer="net" data-src="/assets/js/flows-net.js"></i>'), bad, "not a versioned"), "an unversioned data-src fails");
    ok(has(base('<i data-defer="net" data-src="/assets/js/flows-net.js?v=1"></i>'), bad, "not hidden"), "an element that is not hidden fails");
    ok(has(`${good}<script src="/assets/js/flows-net.js?v=1" defer></script>`, bad, "also a script src"), "a file that is deferred and also a script src fails");
    ok(has(base('<i hidden data-defer="net" data-src="/assets/js/flows-other.js?v=1"></i>'), bad, "not among DEFERRED"), "a file other than the one the table names fails");
  }

  {
    const assetDir = new URL("assets/js/", REPO);
    const names = readdirSync(assetDir).filter((n) => /^flows-.*\.js$/.test(n));
    ok(names.includes("flows-ui.js") && names.includes("flows-bar.js") && names.length > 15, "the loader scan reads every flows-*.js file");
    const found = {};
    for (const n of names) {
      const src = readFileSync(new URL(n, assetDir), "utf8");
      const hits = [...src.matchAll(LOADERS)];
      if (hits.length) found[n] = { count: hits.length, at: hits.map((x) => x.index) };
    }
    eq(Object.keys(found).sort().join(", "), "flows-glass.js, flows-snow.js, flows-ui.js", "ONE LOADER: a script element or a dynamic import is created only by FlowsUI.defer; the two workers of design 2, the snow scene's and the ground's, are each started by their own boot script from the versioned URL the server wrote on the canvas");
    eq(found["flows-snow.js"].count, 1, "the snow boot starts one worker");
    ok(/w = new Worker\(c\.dataset\.src\);/.test(readFileSync(new URL("flows-snow.js", assetDir), "utf8")), "from the canvas's data-src and from nowhere else");
    eq(found["flows-glass.js"].count, 1, "the ground's client starts one worker");
    ok(/w = new Worker\(c\.dataset\.src\);/.test(readFileSync(new URL("flows-glass.js", assetDir), "utf8")), "from its own canvas's data-src, which names the client itself: one file is the page's script and the worker");
    {
      const GROUND_CLIENT = { od: "DESIGN-C", bytes: 62054 + HOME_PICTURE.clientBytes, gzip: 19418 + HOME_PICTURE.clientGzip, slack: 1024, why: "the ground of design 2 is drawn, not layered: a light field summed as radiance and dithered before it is rounded cannot be written as stylesheet gradients, which an engine adds in encoded values and rounds layer by layer. flows-glass.js is one deferred file with two roles: on the page it reads the field's table from the generated sheet, hands two canvases to a worker and never draws; as that worker it paints the field once a size (about 130 ms at 1440x820, off the main thread) and, while the winter scene is on, hangs the eave: a fir garland of about ten needles a pixel of width with snow and coloured bulbs, rasterised in linear light on the device's own grid (about 250 ms at 1440 px, once a size), and repaints the patch of a twinkling bulb twelve times a second (0.5 ms a tick at one canvas pixel a CSS pixel, 1.4 ms at two). It grew by 11,233 B (2,836 B gzip) with the eave: the garland's geometry, the coverage of a needle, a mound and a bulb, and the painter that keeps what each bulb adds as its own patch are 8.9 KB of source, and the roles grew by 2.3 KB for the second canvas and the device scale. The yard, a line of snowy firs with one lit fir in every second group on a bank of snow, drawn the same way on a third canvas over the bottom 120 px of the open pages alone (the sign-in page, a refused sign-in, the not-found page), added 6,445 B more (about 1.9 KB gzip): 4.9 KB of leaf source for the firs, the bank and the band's own sky, 1.6 KB of roles, which also measure where the page's card ends so that the yard is planted only with clear space above it; it costs a page that has no yard canvas nothing but those bytes, and an open page about 250 ms of worker time at 1440 px on a dense display. 25.8 KB of the file was the optics leaf's own source, written into it by the build so that the page and the proof run the same arithmetic. The shader glass added 26,817 B (8,851 B gzip), to 62,054 B and 19,418 B gzip: the rim of every glass surface that lies on the ground is one WebGL2 fragment shader, and its role on the page is 18.7 KB (one context, a device probe read back as numbers before the root is marked, the measure of each surface and its lens, strips packed into one atlas and read back once a flush, a drawing buffer given back at rest, the observers, and the five ways back to the stylesheet rim), the fragment and vertex shaders travel as 5.7 KB of text written from the leaf, and three more leaf functions are mirrored (the strips of a surface, the atlas, the field as uniforms; 2.3 KB). It costs a device that fails the probe, a software rasteriser, and a reader who asked for less transparency, more contrast or forced colours nothing but those bytes. It is linked only under the FLOWS_DESIGN switch, after every script of the page, so no route ceiling above moves" };
      const bytes = statSync(new URL("flows-glass.js", assetDir)).size, zipped = gzipOf("/assets/js/flows-glass.js");
      ok(bytes <= GROUND_CLIENT.bytes + GROUND_CLIENT.slack && bytes >= GROUND_CLIENT.bytes - 3 * GROUND_CLIENT.slack, `flows-glass.js is ${bytes} B raw, within 1 KiB over and 3 KiB under its stated ${GROUND_CLIENT.bytes} B (${GROUND_CLIENT.od})`);
      ok(zipped <= GROUND_CLIENT.gzip + GROUND_CLIENT.slack / 2, `flows-glass.js is ${zipped} B gzip against its stated ${GROUND_CLIENT.gzip} B`);
      console.log(`  ground client, design 2 only: ${bytes} B (${zipped} B gzip), run after the load event`);
    }
    {
      const SNOW_SCENE = { boot: 9277, bootGzip: 3527, worker: 27948, workerGzip: 8840, slack: 1024, why: "the winter scene of design 2: a deferred boot script that never draws and a worker that holds the whole scene. Neither is on a route this ledger weighs, because the design shell is applied after the page function; they are weighed here so a file that grows is still a decision" };
      for (const [file, raw, gz] of [["flows-snow.js", SNOW_SCENE.boot, SNOW_SCENE.bootGzip], ["flows-snow-worker.js", SNOW_SCENE.worker, SNOW_SCENE.workerGzip]]) {
        const bytes = statSync(new URL(file, assetDir)).size, zipped = gzipOf("/assets/js/" + file);
        ok(bytes <= raw + SNOW_SCENE.slack && bytes >= raw - 3 * SNOW_SCENE.slack, `${file} is ${bytes} B raw, within 1 KiB over and 3 KiB under its stated ${raw} B`);
        ok(zipped <= gz + SNOW_SCENE.slack / 2, `${file} is ${zipped} B gzip against its stated ${gz} B`);
      }
      console.log(`  snow scene, design 2 only: boot ${statSync(new URL("flows-snow.js", assetDir)).size} B, worker ${statSync(new URL("flows-snow-worker.js", assetDir)).size} B, loaded after the load event`);
    }
    eq(found["flows-ui.js"].count, 1, "flows-ui.js creates one script element, shared by FlowsUI.defer and the FlowsUI.link stub, and the bar loads through it");
    const ui = read("/assets/js/flows-ui.js");
    const from = ui.indexOf("const loadJs = ");
    const to = ui.indexOf("const queued = ");
    ok(from > 0 && to > from && found["flows-ui.js"].at[0] > from && found["flows-ui.js"].at[0] < to, "and it sits in loadJs, the function FlowsUI.defer calls");
    const linkAt = ui.indexOf("const link = ");
    ok(linkAt > to && /loadJs\(me\.replace\("flows-ui\.js", "flows-link\.js"\)\)/.test(ui.slice(linkAt, linkAt + 700)), "the link stub loads its body through that same function");
    ok(/\bdefer,/.test(ui.slice(ui.lastIndexOf("window.FlowsUI = Object.freeze({"))), "FlowsUI.defer is exported");

    for (const m of measured) {
      const table = tableOf(m);
      const used = new Set();
      for (const src of [...m.srcs, ...Object.values(barGroups(m)).flat()]) {
        let code;
        try { code = read(src); } catch { continue; }
        for (const g of code.matchAll(/\.defer\(\s*["']([\w-]+)["']/g)) used.add(g[1]);
      }
      const extra = [...used].filter((g) => table.groups[g] === undefined && !SHARED_GROUPS.has(g));
      eq(extra.join(", "), "", `${m.name} defers only what DEFERRED lists for it (${Object.keys(table.groups).join(", ") || "nothing"})`);
    }
    const oracleBytes = ORACLE_FILES.reduce((a, f) => a + sizeOf(f), 0);
    ok(oracleBytes > 0 && oracleBytes <= ORACLE_DEFERRED_KIB * 1024, `the Neuron's two files weigh ${oracleBytes} B, inside their stated ${ORACLE_DEFERRED_KIB} KiB, and load only when a page carries its markup`);
    for (const m of measured) {
      if (!hasBar(m)) continue;
      const shelled = PAGES.oracleShell(m.html, "on", "overview");
      const added = shelled.length - m.html.length;
      ok(added > 0 && added <= ORACLE_MARKUP_BYTES + 400, `${m.name}: the Neuron's placeholder adds ${added} B of markup`);
      eq(PAGES.oracleShell(m.html, "off", "overview"), m.html, `${m.name}: with the switch off the page is untouched`);
    }
    const assetBytes = sizeOf("/assets/js/flows-asset.js");
    ok(assetBytes > 0 && assetBytes <= ASSET_MARK.helperKib * 1024 + LOGO_FRAME.helperBytes, `the names-and-logos helper weighs ${assetBytes} B, inside its stated ${ASSET_MARK.helperKib} KiB and the ${LOGO_FRAME.helperBytes} B the framed flag added, and is on a page only while its switch is on`);
    for (const m of measured) {
      eq(PAGES.assetShell(m.html, false), m.html, `${m.name}: with the names-and-logos switch off the page is untouched`);
      const on = PAGES.assetShell(m.html, true);
      const hasKernel = m.parts.some((p) => /^flows-ui\.js/.test(p));
      eq(on.length - m.html.length, hasKernel ? ("\n<script src=\"/assets/js/flows-asset.js?v=" + read("/assets/version.txt").trim() + "\" defer></script>").length : 0, `${m.name}: with it on ${hasKernel ? "one script tag is added after the kernel" : "a page with no kernel gets nothing"}`);
    }
    const drillBytes = sizeOf("/assets/js/flows-drill.js");
    ok(drillBytes > 0 && drillBytes <= FLOWLAB_ENTRY.bytes + FLOWLAB_DRILL_READS.bytes + FLOWLAB_DRILL_MINUTES.bytes, `the drill sheet weighs ${drillBytes} B, inside its stated ${FLOWLAB_ENTRY.bytes + FLOWLAB_DRILL_READS.bytes + FLOWLAB_DRILL_MINUTES.bytes} B, and loads only when a page carries #fxFlowlab`);
    for (const slug of ["unusual", "ticker", "moves"]) {
      const base = "<html><body><main>x</main></body></html>";
      const shelled = flowlabShell(base, slug, true);
      ok(/data-defer="drill"[^>]*data-src="\/assets\/js\/flows-drill\.js\?v=\d+"/.test(shelled) && shelled.includes('id="fxFlowlab"'), `${slug}: the shell declares the drill group and its root`);
      eq(flowlabShell(base, slug, false), base, `${slug}: with the switch off the page is untouched`);
    }
    const bootBytes = sizeOf("/assets/js/flows-member-boot.js");
    ok(bootBytes > 0 && bootBytes <= MEMBER_BOOT_MAX, `the member boot weighs ${bootBytes} B, inside its stated ${MEMBER_BOOT_MAX} B, and is the only eager member script`);
    const memberBytes = MEMBER_GROUP.reduce((a, f) => a + sizeOf(f), 0);
    ok(memberBytes > 0 && memberBytes <= MEMBER_GROUP_KIB * 1024, `the member files (storage.js, the module and the dialogs) weigh ${memberBytes} B together, inside their stated ${MEMBER_GROUP_KIB} KiB`);
    const coreGzip = gzipOf("/assets/js/flows-member.js");
    ok(coreGzip > 0 && coreGzip <= MEMBER_CORE_GZIP_MAX, `the module the ticker's star and the export menu load weighs ${coreGzip} B gzip, inside ${MEMBER_CORE_GZIP_MAX} B: the dialogs and the store load only when a member opens one`);
    const coreText = read("/assets/js/flows-member.js");
    ok(!/IEWTStorage\.(?!flowsWatchlist|setFlowsWatchlist|clearFlowsWatchlist|onFlowsWatchlist)/.test(coreText) && !coreText.includes("createElement(\"dialog\")") && !coreText.includes("showModal"), "the module holds no dialog and calls only the watch-list part of the store");
    ok(sizeOf("/assets/css/flows-member.css") <= 10 * 1024, "the member sheet stays under 10 KiB and rides on the group, not on the page");
    for (const m of measured) {
      const slug = MEMBER_SLUG[m.name];
      if (!slug) continue;
      ok(!m.html.includes("flows-member"), `${m.name}: the page itself carries no member script or sheet`);
      const shelled = memberShell(m.html, { slug, on: true, exportOpen: false });
      const added = shelled.length - m.html.length;
      ok(added > 0 && added <= MEMBER_MARKUP_BYTES, `${m.name}: the member markup adds ${added} B`);
      eq(memberShell(m.html, { slug, on: false }), m.html, `${m.name}: with the switch off the page is untouched`);
    }
    const dossier = read("/assets/js/flows-ticker.js");
    ok(!LOADER.test(dossier), "the dossier creates no script element of its own");
    eq(/\.defer\(/.test(dossier), Object.keys(DEFERRED.tickerPage.groups).length > 0,
       "and calls FlowsUI.defer only if DEFERRED.tickerPage lists a group");
  }

  {
    const kernelV = EAGER_KERNEL.filter((k) => k.team !== "F").reduce((a, k) => a + k.kib, 0);
    ok(kernelV <= KERNEL_LIMIT.kib + 1e-9, `the shared eager kernel of teams V and L is ${kernelV.toFixed(1)} KB, at most ${KERNEL_LIMIT.kib} (${KERNEL_LIMIT.decision})`);
    for (const k of EAGER_KERNEL) {
      if (!k.landed) continue;
      const src = read(k.landed.file);
      ok(k.landed.has.test(src), `kernel entry "${k.name}" is marked landed and is in ${k.landed.file}`);
      if (k.landed.from) {
        const a = src.search(k.landed.from), b = src.search(k.landed.to);
        ok(a >= 0 && b > a, `kernel entry "${k.name}" has a measurable span in ${k.landed.file}`);
        const kib = Buffer.byteLength(src.slice(a, b)) / 1024;
        ok(Math.abs(kib - k.kib) <= 0.15, `kernel entry "${k.name}" is stated at ${k.kib} KB and measures ${kib.toFixed(2)} KB, so the ledger says what landed`);
      }
    }
    if (TICKER_RAISE) {
      const grouped = Object.entries(DEFERRED.tickerPage.groups).filter(([g]) => g !== "surface" && g !== "movelab" && g !== "network" && g !== "live" && g !== "private" && g !== "nn-orb" && g !== "response" && g !== "fin" && g !== "volmap" && g !== "bars").map(([, f]) => f).flat().reduce((a, f) => a + bytesOf(f), 0);
      ok(TICKER_RAISE.bytes <= 1613, `the ticker's raise (${TICKER_RAISE.od}) is at most the 1,613 B it was made with`);
      ok(grouped < TICKER_RAISE.bytes, `THE TICKER'S ${TICKER_RAISE.bytes} B RAISE STAYS ONLY WHILE THE TICKER DEFERS LESS THAN IT: ${grouped} B of group files are deferred; once they reach the raise, delete TICKER_RAISE (${TICKER_RAISE.od}) and the ceiling returns to 400 KiB`);
      console.log(`  ticker ceiling carries a pending ${TICKER_RAISE.od} deduction of ${TICKER_RAISE.bytes} B: ${TICKER_RAISE.why}`);
    }
    for (const k of EAGER_KERNEL) {
      if (k.landed) continue;
      const hit = readdirSync(new URL("assets/js/", REPO)).filter((n) => /^flows-.*\.js$/.test(n)).filter((n) => /\bFlowsUI\.(scheduler|frame)\b|\bX-Basis\b|\bflowRadarStub\b/.test(readFileSync(new URL("assets/js/" + n, REPO), "utf8")));
      eq(hit.join(", "), "", `kernel entry "${k.name}" is pending and absent from the tree, so the list cannot claim bytes already counted`);
    }
    const pending = EAGER_KERNEL.filter((k) => !k.landed).reduce((a, k) => a + k.kib * 1024, 0);
    console.log(`  eager headroom against the 1 KiB floor, with the ${(pending / 1024).toFixed(1)} KB of pending kernel entries still to land on a live route:`);
    const live = (m) => m.srcs.includes("/assets/js/flows-rt.js");
    const below = [];
    for (const m of [...measured].sort((a, b) => (CEILING_KIB[a.name] * 1024 - a.bytes) - (CEILING_KIB[b.name] * 1024 - b.bytes))) {
      const headroom = Math.round(CEILING_KIB[m.name] * 1024 - m.bytes);
      const after = live(m) ? Math.round(headroom - pending) : headroom;
      console.log("    " + m.name.replace(/Page$/, "").padEnd(10) + String(headroom).padStart(7) + " B now" + (live(m) ? String(after).padStart(8) + " B after the kernel" : "") + (after < FLOOR_BYTES ? "   BELOW THE FLOOR" + (BELOW_FLOOR[m.name] ? " (" + BELOW_FLOOR[m.name] + ")" : "") : ""));
      ok(headroom >= 0, `${m.name} has non-negative headroom`);
      if (after < FLOOR_BYTES) below.push(m.name);
    }
    eq(below.sort().join(", "), Object.keys(BELOW_FLOOR).sort().join(", "),
       "THE ROUTES BELOW THE 1 KiB FLOOR ARE EXACTLY THE ONES NAMED WITH A RELIEF ROW: a route that falls under it without a named relief fails, and a route that gets back over it must leave the list, so the list only shrinks on purpose");
  }
}

{
  const DESIGN_SHEETS = {
    od: "DESIGN-A",
    "/assets/css/flows-d2.css": { kib: 76.5, gzipKib: 11.5 },
    "/assets/css/flows-g2.css": { kib: 178.5, gzipKib: 17.25 },
    "/assets/css/flows-glass.css": { kib: 20, gzipKib: 12 },
    lens: { src: "/assets/img/flows-glass.svg", kib: 13, gzipKib: 4.75 },
    why: "design 2 is three stylesheets that only the FLOWS_DESIGN switch links, after every other sheet of the page, and one deferred script weighed with the loaders above (DESIGN-C): flows-d2.css (the layout, the title row, the panes, the top bar, the winter scene's canvas and switch, every page's repairs under the prefix, and since the optics pass the rules that hand each glass surface its rim and its lens; 67.4 KB, 9.7 KB gzip, 5.4 KB of it the prefix repeated where a rule's subject was a list of classes of one weight: an engine files a rule under the class of its subject, a list has none, and such a rule was tried on every element of the page; 4.9 KB more since the float pass, to 73.7 KB and 10.5 KB gzip: every dialog, sheet, popover and the Ask dock as one float glass, their places on a phone, and the repairs the floats needed; 0.3 KB more, to 74.0 KB, for the two repairs the shader's bevel asked for; 3.5 KB more, to 77.5 KB and 11.2 KB gzip, for 2560 x 1440: Home's seven-row grid for very large screens and its headlines list, a name's page uncapped with the surface beside the price chart, Market's tide rows, and a strip's Show all button moved clear of the bevel; 0.4 KB more, to 78.1 KB and 11.5 KB gzip, for Home's sheet, whose content scrolls in a box that ends 8 px inside the float's outline so that no row passes under the bevel, and 0.1 KB more, to 78.2 KB, for the command palette's list and the feed dialog's body, held to the same clearance), the generated flows-g2.css (every border-radius of the Flows sheets mirrored twice under its own selector and at-rules: for an engine that draws corner-shape, the literal exponent and corner box with no custom property, 59.4 KB of the file; for an engine that does not, the hugging arc as a plain length and, from a 12.55 px radius or a 37.7 px capsule, one of six shape() paths named by a variable and applied by one scoped rule; 189.0 KB, 17.8 KB gzip, with list subjects written apart as in the design sheet, and 2.9 KB more, to 191.5 KB, for the mirror of the float rules, then 0.3 KB for the mirror of that button's corner, and 9.1 KB less, to 182.7 KB and 17.0 KB gzip, once the retired pages' sheets left the tree. It grew from 112.4 KB on purpose: the property-driven form it replaces computed the curve on every element through registered properties and cost one full style recalculation of Home about 45 ms natively and 200 ms on the path at a four times throttled processor, where the direct form costs about 10 ms and 33 ms) and the generated flows-glass.css (a frost token per slab and eight rims, each a palette PNG at two pixels a CSS pixel in a data URI so that no engine waits on a request to draw an edge; 15.8 KB, 10.3 KB gzip, because an image does not compress twice; and since the ground pass 3.1 KB more, to 18.9 KB and 11.4 KB gzip: the first paint of the ground as one fitted gradient an emitter over the ambient gradient, 2.3 KB, the field's table as plain numbers for the client that draws it, 112 then, 144 since the eave, whose fir and bulbs travel in it with the band's height and the time the garland takes to fade in as two more tokens, 190 B in all, and 175 since the yard, whose 31 numbers, height token and clearance token are 190 B more, and the three tokens the orb reads its environment from; and since the shader glass 1.3 KB more, to 20.2 KB and 11.8 KB gzip: the shader's table as 71 plain numbers (the lens of each role, the three indices, the lights, and what the device probe must read back), the list of surfaces the shader seeks, and the one rule that takes the stylesheet rim off a surface the shader has drawn). The lens file flows-glass.svg (13.0 KB, 4.7 KB gzip: four displacement filters, each map nine small tiles) is named only by tokens under the engine gate, so an engine the gate has not marked never requests it. With the switch off none of the four is requested, so no route ceiling above moves",
  };
  const off = String(PAGES.overviewPage({ username: "anilkaya" }));
  const on = PAGES.designShell(off, true);
  const linked = (html) => [...html.matchAll(/<link rel="stylesheet" href="([^"?]+)(?:\?v=\d+)?">/g)].map((m) => m[1]);
  const g2Sheet = "/assets/css/flows-g2.css";
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + ASSET_MARK.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + ASSET_MARK.g2Gzip / 1024 };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + HOME_PICTURE.g2Kib, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + HOME_PICTURE.g2GzipKib };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + NAMES_ROWS.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + NAMES_ROWS.d2Gzip / 1024 };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + NAMES_MOVES.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + NAMES_MOVES.d2Gzip / 1024 };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + NAMES_POLITICAL.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + NAMES_POLITICAL.d2Gzip / 1024 };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + NAMES_EVENTS.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + NAMES_EVENTS.d2Gzip / 1024 };
  const VOLMAP_CURVES = { od: "MERGE-2.18.0", g2Bytes: 1518, g2Gzip: 162, why: "release 2.18.0 on main added the volatility map's sheet, and the curve sheet mirrors its radii under the switch: flows-g2.css 187,589 to 189,107 B on this branch, the same 1,518 B main's own copy grew by. Main's cap had the room; this branch's had been spent on Home's bento" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + VOLMAP_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + VOLMAP_CURVES.g2Gzip / 1024 };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + BARS_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + BARS_CURVES.g2Gzip / 1024 };
  const FALL_CURVES = { od: "DIR-2026-12-07-30", g2Bytes: 4178, g2Gzip: 283, why: "the Waterfall's sheet rounds its stat cells, rows, chips, bars, buttons, the ticker field and its dialogs, and the curve build mirrors every border-radius declaration of a Flows sheet into flows-g2.css under the design switch: 189,972 to 193,939 B raw and 18,188 to 18,471 B gzip, measured by building the sheet on this branch" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + FALL_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + FALL_CURVES.g2Gzip / 1024 };
  const LIVE_READ_CURVES = { od: "N4", g2Bytes: 955, g2Gzip: 94, why: "the Neuron's live read rounds Home's Live chip dot and the Waterfall band, its mark, its dot and the dialog's rows, and the curve build mirrors every border-radius of a Flows sheet into flows-g2.css under the design switch: 194,290 to 195,245 B raw and 18,493 to 18,587 B gzip, measured by building the sheet on this branch" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + LIVE_READ_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + LIVE_READ_CURVES.g2Gzip / 1024 };
  const NIGHT_READ_CURVES = { od: "N4", g2Bytes: 86, g2Gzip: 7, why: "the overnight chip's dot casts its own ring, so the curve build adds one exception for it to flows-g2.css: 195,939 to 196,025 B raw and 18,643 to 18,650 B gzip, measured by building the sheet on this branch" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + NIGHT_READ_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + NIGHT_READ_CURVES.g2Gzip / 1024 };
  const PAST_CURVES = { od: "W4", g2Bytes: 694, g2Gzip: 70, why: "the Waterfall's past-sessions sheet rounds the session buttons, the cluster rows and their two pills, and the curve build mirrors every border-radius of a Flows sheet into flows-g2.css under the design switch: 195,245 to 195,939 B, measured by building the sheet with and without flows-waterfall-past.css" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + PAST_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + PAST_CURVES.g2Gzip / 1024 };
  const NETMAP_FIND_CURVES = { od: "UX-2026-12-18c", g2Bytes: 147, g2Gzip: 10, why: "the condensed map's filter field rounds its corners and the curve build mirrors the declaration into flows-g2.css: 196,025 to 196,172 B raw and 18,650 to 18,660 B gzip, measured by building the sheet" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + NETMAP_FIND_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + NETMAP_FIND_CURVES.g2Gzip / 1024 };
  const RING_CURVES = { od: "UX-2026-12-19r3", g2Bytes: 1197, g2Gzip: 252, why: "the keyboard focus rings of every page keep their offset inside the control, and the curve build mirrors each new outline-offset declaration into flows-g2.css: 196,172 to 197,369 B raw and 18,638 to 18,890 B gzip, measured by building the sheet on this branch" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + RING_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + RING_CURVES.g2Gzip / 1024 };
  const REPORT_CURVES = { g2Bytes: 145, g2Gzip: 12, d2Bytes: 202, d2Gzip: 25, why: "the Premium desk's report statement and its mark under each line (the report-date rules of flows-tools.css): the curve build mirrors the statement's radius into flows-g2.css, 197,369 to 197,514 B raw and 18,890 to 18,902 B gzip, and flows-d2.css sets the design-2 type of the mark, the caption and the statement, 119,294 to 119,496 B raw and 16,852 to 16,877 B gzip, measured against origin/main with node's gzip at level 9" };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + REPORT_CURVES.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + REPORT_CURVES.g2Gzip / 1024 };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + REPORT_CURVES.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + REPORT_CURVES.d2Gzip / 1024 };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + HOME_PICTURE.d2Kib, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + HOME_PICTURE.d2GzipKib };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + BARS_CURVES.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + BARS_CURVES.d2Gzip / 1024 };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + GLASS_WELLS.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + GLASS_WELLS.d2Gzip / 1024 };
  const SWARM_R5_SHEETS = { od: "UX-2026-12-19r6", d2Bytes: 1508, d2Gzip: 203, g2Bytes: 208, g2Gzip: 44, why: "the design sheet gives the Reporting and Nearly in heads a 24 px Show all and a wider popover, lets the Now page scroll on a short landscape phone and keeps Open clear of the pill, and the curve build mirrors the Ledger's visually hidden verdict into flows-g2.css (flows-d2.css 119,294 to 120,646 B raw, 16,852 to 17,039 B gzip; flows-g2.css 197,369 to 197,482 B raw, 18,890 to 18,914 B gzip)" };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + SWARM_R5_SHEETS.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + SWARM_R5_SHEETS.d2Gzip / 1024 };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + SWARM_R5_SHEETS.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + SWARM_R5_SHEETS.g2Gzip / 1024 };
  const BAR_SHEETS = { od: "OVERHAUL-7", d2Bytes: -1755, d2Gzip: -283, g2Bytes: -3626, g2Gzip: -212, why: "the Ask panel's own rules leave the design sheet with the panel (flows-d2.css 120,987 to 119,232 B raw) and the curve build mirrors the radii of the bar's two sheets in place of the panel's (flows-g2.css 197,722 to 194,096 B raw), measured by building the sheets" };
  DESIGN_SHEETS["/assets/css/flows-d2.css"] = { kib: DESIGN_SHEETS["/assets/css/flows-d2.css"].kib + BAR_SHEETS.d2Bytes / 1024, gzipKib: DESIGN_SHEETS["/assets/css/flows-d2.css"].gzipKib + BAR_SHEETS.d2Gzip / 1024 };
  DESIGN_SHEETS[g2Sheet] = { kib: DESIGN_SHEETS[g2Sheet].kib + BAR_SHEETS.g2Bytes / 1024, gzipKib: DESIGN_SHEETS[g2Sheet].gzipKib + BAR_SHEETS.g2Gzip / 1024 };
  const added = linked(on).filter((href) => !linked(off).includes(href));
  eq(added.join(", "), Object.keys(DESIGN_SHEETS).filter((k) => k.startsWith("/")).join(", "), "THE DESIGN SWITCH LINKS EXACTLY THE SHEETS THE LEDGER WEIGHS, read from the HTML designShell emits");
  eq(linked(on).slice(-added.length).join(", "), added.join(", "), "and they are the last sheets of the head");
  const scripts = (html) => [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?v=\d+)?"[^>]*>/g)].map((m) => m[1]);
  eq(scripts(on).filter((src) => !scripts(off).includes(src)).join(", "), "/assets/js/flows-glass.js", "THE DESIGN SWITCH ADDS ONE SCRIPT, the ground's client, weighed above");
  ok(/<script src="\/assets\/js\/flows-glass\.js\?v=\d+" defer><\/script>\n<\/body>/.test(on) && (on.match(/<script\b/g) || []).length === (off.match(/<script\b/g) || []).length + 1, "deferred, versioned and the last element of the body, so it runs after every script of the page");
  eq(PAGES.designShell(off, false), off, "and with the switch off the page is the page: nothing above is weighed twice");
  let raw = 0, zipped = 0;
  for (const href of added) {
    const cap = DESIGN_SHEETS[href];
    const bytes = sizeOf(href), gz = gzipOf(href);
    raw += bytes; zipped += gz;
    ok(bytes <= cap.kib * 1024, `${href} is ${bytes} B, within its stated ${cap.kib} KiB (${DESIGN_SHEETS.od})`);
    ok(gz <= cap.gzipKib * 1024, `${href} is ${gz} B gzipped, within its stated ${cap.gzipKib} KiB`);
    ok(bytes >= (cap.kib - RATCHET_KIB.css) * 1024, `${href} is ${bytes} B, more than ${RATCHET_KIB.css} KiB under its ${cap.kib} KiB ceiling: lower the ceiling to what landed`);
    ok(gz >= (cap.gzipKib - RATCHET_KIB.cssGzip) * 1024, `${href} is ${gz} B gzipped, more than ${RATCHET_KIB.cssGzip} KiB under its ${cap.gzipKib} KiB ceiling: lower the ceiling to what landed`);
  }
  {
    const lens = DESIGN_SHEETS.lens;
    const bytes = sizeOf(lens.src), gz = gzipOf(lens.src);
    ok(bytes <= lens.kib * 1024 && gz <= lens.gzipKib * 1024, `${lens.src} is ${bytes} B (${gz} B gzip), within its stated ${lens.kib} KiB and ${lens.gzipKib} KiB`);
    ok(bytes >= (lens.kib - RATCHET_KIB.css) * 1024, `${lens.src} is ${bytes} B, more than ${RATCHET_KIB.css} KiB under its ${lens.kib} KiB ceiling: lower the ceiling to what landed`);
    const named = Object.keys(DESIGN_SHEETS).filter((k) => k.startsWith("/")).filter((href) => readFileSync(new URL("." + href, REPO), "utf8").includes(lens.src));
    eq(named.join(", "), "/assets/css/flows-glass.css", "the lens file is named by the glass sheet alone");
    const sheet = readFileSync(new URL("./assets/css/flows-glass.css", REPO), "utf8");
    const uses = [...sheet.matchAll(/^.*flows-glass\.svg.*$/gm)].map((m) => m[0]);
    const gate = sheet.indexOf(':root:where([data-refract="1"])');
    ok(uses.length > 0 && gate > 0 && uses.every((line) => sheet.indexOf(line) > gate), "and only below the engine gate, so an engine the gate has not marked never requests it");
    raw += bytes; zipped += gz;
  }
  console.log(`  design 2 (${DESIGN_SHEETS.od}), linked only under the switch: ${added.map((href) => `${href.split("/").pop()} ${sizeOf(href)} B (${gzipOf(href)} B gzip)`).join(", ")}; with the lens file ${raw} B and ${zipped} B gzip in all, and one deferred script, the ground's client`);
}

console.log(`✓ flows-weight: ${checks} assertions — every route's JavaScript weighed from the ` +
  `HTML it actually emits rather than from a list that could go stale, every emitted script ` +
  `proven to exist so a deferred 404 cannot leave a route a silent shell, a stated ceiling ` +
  `per route and no ceiling without a route, the table printed on every run so the number ` +
  `lives in the log of a build that passed, and the bar's three deferred groups proven to fit ` +
  `inside no route's eager headroom`);
