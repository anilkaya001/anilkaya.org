import { readFileSync } from "node:fs";
import { cronJob } from "../../shared/flows-live-worker.js";

export const CAPS = Object.freeze({ written: 100000, read: 5000000 });

export const UPSERT_READS_PER_WRITE = 1;

export const WEEKDAY = "2026-09-22";
export const WEEKEND = "2026-09-26";

const DOW = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };

function expand(field, lo, hi, names = null) {
  const out = new Set();
  for (const part of field.split(",")) {
    const [range, step] = part.split("/");
    const n = (x) => (names && Object.hasOwn(names, x) ? names[x] : Number(x));
    let from = lo;
    let to = hi;
    if (range !== "*") {
      const [a, b] = range.split("-");
      from = n(a);
      to = b === undefined ? (step === undefined ? from : hi) : n(b);
    }
    const by = step === undefined ? 1 : Number(step);
    if (![from, to, by].every(Number.isFinite) || by < 1) throw new Error("d1-budget: unreadable cron field " + field);
    for (let v = from; v <= to; v += by) out.add(v);
  }
  return out;
}

export function cronStrings(toml = readFileSync(new URL("../../wrangler.toml", import.meta.url), "utf8")) {
  const m = /^crons\s*=\s*\[([^\]]*)\]/m.exec(toml);
  if (!m) throw new Error("d1-budget: wrangler.toml declares no crons");
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

export function dayFirings(crons, day) {
  const base = Date.parse(day + "T00:00:00Z");
  const dow = new Date(base).getUTCDay();
  const out = [];
  for (const cron of crons) {
    const [mi, hr, dom, mo, wd] = cron.split(/\s+/);
    if (dom !== "*" || mo !== "*") throw new Error("d1-budget: " + cron + " is not a daily cron");
    if (!expand(wd, 0, 6, DOW).has(dow)) continue;
    for (const h of [...expand(hr, 0, 23)].sort((a, b) => a - b)) {
      for (const m of [...expand(mi, 0, 59)].sort((a, b) => a - b)) {
        const at = base + (h * 60 + m) * 60000;
        out.push({ cron, at, job: cronJob(cron, at) });
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export function firingCounts(crons = cronStrings()) {
  const count = (day) => {
    const c = { rth: 0, focus: 0, funds: 0, housekeeping: 0, summary: 0 };
    for (const f of dayFirings(crons, day)) {
      if (!Object.hasOwn(c, f.job)) throw new Error("d1-budget: a cron firing maps to the unpriced job " + f.job);
      c[f.job]++;
    }
    return c;
  };
  return { weekday: count(WEEKDAY), weekend: count(WEEKEND) };
}

export const ENGINE_CEILINGS = Object.freeze({
  rth: Object.freeze({ trips: 3, read: 14, written: 5 }),
  focus: Object.freeze({ trips: 2, read: 650, written: 2 }),
  funds: Object.freeze({ trips: 2, read: 2, written: 1 }),
  summary: Object.freeze({ trips: 2, read: 5, written: 1 }),
  housekeeping: Object.freeze({ trips: 11, read: 5, written: 3 }),
});

export const COLD_START = Object.freeze({
  trips: 6,
  written: 28,
  startsPerWeekday: 312,
  source: "worst case: every one of the 312 Tier 1, focus, housekeeping and summary firings (the funds tick runs no bootstrap) on a fresh isolate runs the schema bootstrap batch (30 statements, 27 of them CREATE, three column probes); whether D1 bills a DDL statement as a row written is unmeasured (PLAN.final.md section 12), so each is counted as one",
});

export const TIER2 = Object.freeze({
  passesPerWeekday: 84,
  pass: Object.freeze({ trips: 13, read: 0, written: 14 }),
  storedReadsPerPass: 6,
  runReadsPerWeekday: 8,
  watchReadsPerWeekday: 520,
  source: "W02 section 2.5: 84 passes a weekday; scripts/flows-legs/live.mjs reads board:long, board:short, board:watch, focus, relations and live:heartbeat once a pass, and the universe once a run for the cap-weighted tide's ticker list (a weekday is five runs; priced at eight); watch.mjs at most 5 reads a 5-minute tick in session. The native owner also budgets one clock lookup per RTH firing, one slot claim per pass and reads of universe, held alerts, strips series and funds per pass. The alternatives are both priced as a conservative ceiling",
});

export const NIGHTLY = Object.freeze({
  posts: Object.freeze({ cards: 706, cardX: 868, hist: 694, views: 27, deletes: 8 }),
  readRows: 3900,
  source: "measured log 2026-10-02 (W02 section 2.5, DEPLOY.md 832-837, 928-932): about 700 keys written, upsert reads about 700, archive walk about 270, store listing about 580; plus a full deepening night (docs/deepening.md): the governor's 535 rotated names each post a card, a card-x and a hist",
});

export const RAIL = Object.freeze({
  hoursDemanded: 16,
  loadEveryMinutes: 5,
  source: "shared/flows-rt-hub.js: the roster batch every five minutes while a viewer or a snapshot request holds demand; a 16-hour viewing day is the planning assumption",
});

export const MEMBERS = Object.freeze({
  count: 12,
  readRowsPerMemberDay: 18000,
  source: "PLAN.final.md 5.3: 6,700-18,000 rows read per member-day; the upper figure",
});

export const PLANNED = Object.freeze([
  Object.freeze({ id: "oracle.nightly", row: "oracle", written: 1730, read: 1730, source: "docs/oracle.md: one oracle row for each of the 856 carded names, oracle-top and oracle-norm, each post adding one manifest row through the door trigger (written 862 x 2) and, in warn mode, reading two rows for its tuple" }),
  Object.freeze({ id: "odds.nightly", row: "odds", written: 2, read: 2, source: "docs/file-map.md, the probability field: one row a session, odds-log:<date>, written once, with its manifest row through the door trigger" }),
  Object.freeze({ id: "odds.read", row: "odds", written: 0, read: 480, source: "docs/file-map.md, the probability field: two rows a miss of GET /api/flows/odds (the name's stored quotes and the first record's key), none inside five minutes; twelve members at twenty names a day" }),
  Object.freeze({ id: "flowlab.nightly", row: "WP2", written: 10, read: 10, source: "docs/packages/WP2-flow-intelligence.md 7.3: five nightly keys, each post adding one manifest row through the door trigger (written 5 x 2) and, in warn mode, reading two rows for its tuple" }),
  Object.freeze({ id: "flowlab.nightly-read", row: "WP2", written: 0, read: 600, source: "docs/packages/WP2-flow-intelligence.md 7.3: one row a read of the nightly route; twelve members at fifty reads a day" }),
  Object.freeze({ id: "observer", row: "P1-25", written: 4, read: 672, source: "PLAN.final.md 5.3: transitions only; 48 firings of a 14-row batch" }),
  Object.freeze({ id: "ai.counters", row: "P1-08, P1-44", written: 660, read: 0, source: "PLAN.final.md 5.3: about 260 outcome and 400 class rows at about 200 calls" }),
  Object.freeze({ id: "ai.notes", row: "P1-45", written: 40, read: 0, source: "PLAN.final.md 5.3" }),
  Object.freeze({ id: "neuron.now", row: "N4, W8", written: 96, read: 3528, source: "server/neuron-now.js: each of a weekday's 108 session firings reads live:alerts, the now row of flows_neuron, live:market and live:strips by primary key in one batch (432 rows), and each of at most 96 notes a session upserts the one now row (one written, reading one); the live strip on Home and the Waterfall reads the now row, the latest debrief row (the owner's) and the overnight row by primary key in one batch, at most three rows a poll every 55 s while a page is open (about a thousand polls a day); the note's model call is priced with the others in ai.meter" }),
  Object.freeze({ id: "neuron.night", row: "N4", written: 1, read: 2200, source: "server/neuron-night.js: each of a day's 48 housekeeping firings reads the session and build stamp of meta and both boards and the overnight row of flows_neuron by primary key in one batch (four rows, 192 a day); once a nightly, the first firing after it lands reads both boards and the universe by primary key (three rows) and upserts the one overnight row (one written, reading one); Home's summary read adds the overnight row once a minute of its cache (about 2,000 a day); the notes' model calls, at most ten a night, are priced with the others in ai.meter" }),
  Object.freeze({ id: "neuron.market", row: "Overhaul 21", written: 10, read: 4460, source: "server/market-read.js: each of a day's 48 housekeeping firings reads the dossier's stamp and the market row of flows_neuron by primary key in one batch (96 rows a day); each of the three slots loads the dossier and, twice a day, six live rows (15), a close whose premium path is late loads them again at the next two firings at most (14), and writes the site's reading once, the model's once when it passes and a failed attempt's reason once (9 at most), and the nightly posts one key more (one manifest row through the door trigger); the route reads one row a minute in each data centre that serves it (4,320 rows for three)" }),
  Object.freeze({ id: "fall.day", row: "W4, W8, W17", written: 2, read: 3062, source: "server/fall-day.js: the Waterfall's archive writes one flows_fall_day row a session (an insert that reads one) and, in the same batch, upserts the Neuron's debrief row of flows_neuron (one written, reading one), having read the record's stats for the debrief once (at most 720 rows); each of the twelve housekeeping firings of the six hours after the close reads the session's row by primary key (12 rows) and the first asks the hub for the session's book; the owner's past-sessions list reads at most thirty rows a load and a session one row, a few dozen loads a day; the Ask box's Waterfall lookup reads the newest or a named session's row only when the hub cannot be read; the owner's repeat index reads the twenty newest kept rows in key order once a cache miss, at most every fifteen minutes (96 a day, 1,920 rows); the rail's hub reads the same twenty rows once a session for the Neuron's notes (20 rows), and while that read fails at most once every five minutes" }),
  Object.freeze({ id: "fall.out", row: "W6", written: 6, read: 4000, source: "server/fall-out.js: the Waterfall's track record runs in the archive's window (twelve housekeeping firings after the close); each reads the universe's session and the eight newest kept sessions by primary key and the held outcomes of those sessions (at most 48 rows), about 57 rows a firing; the night the universe lands it reads the universe's columns, the relations row's betas and at most six kept sessions and writes one flows_fall_out row for each kept session the close measures, at most six; the owner's Record tab reads at most 720 rows of stats a load and a kept session its six horizons, a few loads a day" }),
  Object.freeze({ id: "ai.meter", row: "N6", written: 600, read: 3600, source: "docs/neuron-ai.md section 6, server/ai-meter.js: at 200 model calls a day (production made 9 to 33 a day from 2026-12-02 to 2026-12-07, and the live read adds at most 96 a session) each call inserts its hold and deletes it (two rows; the hold table has no secondary index) and upserts one meter row (three written, reading one), in place of the two usage rows a call wrote before; the reservation reads the day's meter rows, live holds and the old usage row twice (about twelve rows at three models and a call in flight), and a spend view reads about six rows" }),
  Object.freeze({ id: "judge", row: "DIR-2026-12-21 judge", written: 3600, read: 30000, source: "server/judge.js, server/routes/flows-headlines.js: tests/server-judge.mjs drives a weekday's 156 firings over 320 headlines, which change about 2,300 rows and read about 4,500 with the row each upsert finds; after 180 days the prune drops a day's 420 kept rows and reads as many; for the pages the day's list is one row a minute in one data centre (1,440), the news and card reads gain one row each (twelve members at 200 a day, 2,400) and a name's thirty days about 40 rows of at most 121 (twelve members at thirty names, 14,400)" }),
  Object.freeze({ id: "archive.ideas", row: "P0-42, P3-01", written: 3, read: 0, source: "PLAN.final.md 5.3" }),
  Object.freeze({ id: "lab.attempt-index", row: "P0-10", written: 200, read: 0, source: "PLAN.final.md 5.3: one index row per attempt" }),
  Object.freeze({ id: "dossier.slow-kinds", row: "P3-11", written: 800, read: 0, source: "PLAN.final.md 5.3" }),
  Object.freeze({ id: "member.state", row: "P3-35, Decision 6", written: 600, read: 54000, source: "100 members a day: 30 visit writes (a ping writes at most once a minute and otherwise reads 2 rows), 3 list writes, 3 exports (one row written each; the daily count read twice, about 100 rows), 100 pings (200 rows), 10 state reads and 5 Since reads of 5 rows; the 03:00 ET sweep deletes at most 500 export rows and re-seals at most 50" }),
  Object.freeze({ id: "book.view", row: "Overhaul 13", written: 600, read: 53000, source: "server/routes/flows-book.js: 100 members a day opening the Book ten times: each open reads the sealed books and the member row (2 rows) and one pack of about sixteen names by primary key (three rows a name and three shared, 51 rows); six saves a member upsert one row each; the example's pack is read once in five minutes a data centre and kept in the Cache API" }),
  Object.freeze({ id: "audit.log", row: "P2-26", written: 10, read: 0, source: "PLAN.final.md 5.3" }),
  Object.freeze({ id: "ops.views", row: "P1-27, P2-03", written: 0, read: 4800, source: "24 rows a minute for 2.5 hours of owner viewing plus ten AI-block reads of 280 plus thirty coverage reads of 48" }),
  Object.freeze({ id: "coverage.view", row: "B1", written: 0, read: 37000, source: "B1 of the pipeline design: the owner's coverage read looks up the three name keys of every universe name by primary key (1,890 rows for the 630 names of 2026-11-13, 3,000 at the 1,000-name ceiling) plus the metadata ids, held 60 s in the Cache API, so a dozen reads a day is under 37,000" }),
  Object.freeze({ id: "positioning.view", row: "WP4", written: 0, read: 300, source: "WP4 section 13: the Positioning page reads one stored key (one row) a load, a drill reads one card-x row, and an owner opens the page about 300 times a day at most; the nightly adds one payload key to the posts already counted and card-x writes are unchanged in number" }),
  Object.freeze({ id: "lab.active-at", row: "P1-71", written: 0, read: 3, source: "PLAN.final.md 5.3: at most 3 rows after the scans are removed" }),
  Object.freeze({ id: "voldesk.view", row: "WP3", written: 4, read: 800, source: "docs/packages/WP3-volatility-structure.md: two nightly posts (voldesk and voldesk-stance) each add one manifest row through the door trigger; the route reads one primary-key row, 12 members a day opening the tab about 40 times, and the nightly reads the two prior payloads and up to 250 prior card-x rows by primary key" }),
  Object.freeze({ id: "eventrisk.nightly", row: "WP6", written: 4, read: 4, source: "docs/packages/WP6-event-risk.md 7.5: the eventrisk key nightly and the weekly er-sectors key, each adding one manifest row through the door trigger, and the two prior reads the stage makes through the ingest read path" }),
  Object.freeze({ id: "eventrisk.view", row: "WP6", written: 0, read: 600, source: "docs/packages/WP6-event-risk.md 7.1: owner reads of one row each (plain, sectors and one name's card-x), a few hundred a day at worst; the quote form reads no row" }),
  Object.freeze({ id: "work.view", row: "Overhaul 14", written: 0, read: 45000, source: "server/work-views.js: the Workspace reads its panes in one statement of primary keys, 51 at most (tests/server-work.mjs) and about 12 for a ready layout; a hundred members a day, each opening four layouts (48 rows), saying ten sentences (120) and leaving the page open two hours, in which twenty-four live rows move and three to six rows are read again each time (144): about 312 rows a member, 31,200 a day, held under 45,000" }),
  Object.freeze({ id: "identity.names", row: "DIR-2026-12-06-14", written: 1800, read: 6000, source: "shared/flows-identity.js: on its weekly run the identity leg posts at most one logo row a name and the names list a few times (about 880 posts on the first run, a thirtieth of that after), each adding one manifest row through the door trigger and, in warn mode, reading two rows for its tuple; a member's page reads the list once in five minutes a data centre and a logo once a day a data centre a version, one row each by primary key" }),
  Object.freeze({ id: "preclose.quotes", row: "DIR-2026-12-05-7, Overhaul 6", written: 4100, read: 8200, source: "shared/flows-preclose.js: one quotes row a name a session for the universe and the 18 funds of the fund table (1,018 names); each post writes the row and, in the same batch, the copy of the session before it (server/store.js KEEP_PREVIOUS_SQL), and each of the two adds one manifest row through the door trigger (1,018 x 4 written); in warn mode a post reads two rows for its tuple and one for the copy (3,054); the reader lists the kind once and the nightly lists it once and reads each key of the session by primary key (3,054), a second start lists it again (1,018), and a reader who opens Draw your view between the reader's run and the nightly costs a second row (under 1,000)" }),
  Object.freeze({ id: "door.v2", row: "B3", written: 9212, read: 96800, source: "DESIGN.md 2.1 and 12 (B3, warn mode): 2,303 nightly posts (a full deepening night) add one manifest row each through the trigger and read two rows (the key's stored tuple and the universe's name list); the quarantine ring is priced at 2,303 would-have-refused events, each an insert plus its prune and body-clear rows (3), and a brake count of at most 40 rows read" }),
]);

export const AI_CAP_WORST_WRITES = 7500;

export const MEASURED_CEILINGS = Object.freeze({ nightlyPostWritten: 1, rosterRead: 190 });

export const D1_USERS = Object.freeze({
  "worker.js": ["engines", "members.pages", "nightly.ingest", "tier2.ingest", "ops.views", "ai.counters"],
  "server/ai.js": ["ai.counters"],
  "server/ai-meter.js": ["ai.meter"],
  "server/fall-day.js": ["fall.day"],
  "server/fall-out.js": ["fall.out"],
  "server/judge.js": ["judge"],
  "server/flows-live-tier2.js": ["tier2.ingest", "tier2.native-clock"],
  "server/member-store.js": ["member.state", "book.view"],
  "server/neuron-night.js": ["neuron.night"],
  "server/market-read.js": ["neuron.market"],
  "server/neuron-now.js": ["neuron.now"],
  "server/ops.js": ["ops.views"],
  "server/schema.js": ["engines"],
  "server/store.js": ["nightly.ingest", "members.pages", "door.v2", "coverage.view", "book.view"],
  "shared/flows-dossier-worker.js": ["members.pages", "dossier.slow-kinds"],
  "shared/flows-ledger.js": ["engines", "tier2.ingest"],
  "shared/flows-live-worker.js": ["engines", "tier2.ingest"],
  "shared/flows-rt-hub.js": ["rail.roster"],
  "shared/lab-sign-in.js": ["lab.active-at"],
});

export function railLoads() {
  return RAIL.hoursDemanded * (60 / RAIL.loadEveryMinutes);
}

export function ledger(counts, measured = MEASURED_CEILINGS) {
  const engines = [];
  for (const job of Object.keys(ENGINE_CEILINGS)) {
    const c = ENGINE_CEILINGS[job];
    engines.push({ id: "engines." + job, kind: "engine", firings: counts.weekday[job],
      written: counts.weekday[job] * c.written,
      read: counts.weekday[job] * (c.read + UPSERT_READS_PER_WRITE * c.written) });
  }
  engines.push({ id: "engines.cold-start", kind: "engine", written: COLD_START.startsPerWeekday * COLD_START.written, read: COLD_START.startsPerWeekday * 4 });
  const t2 = TIER2.passesPerWeekday;
  const p = TIER2.pass;
  const posts = Object.values(NIGHTLY.posts).reduce((a, b) => a + b, 0);
  const rows = [
    ...engines,
    { id: "tier2.ingest", kind: "engine", written: t2 * p.written,
      read: t2 * (p.read + UPSERT_READS_PER_WRITE * p.written + TIER2.storedReadsPerPass) + TIER2.runReadsPerWeekday + TIER2.watchReadsPerWeekday },
    { id: "tier2.native-clock", kind: "engine", written: t2,
      read: counts.weekday.rth + t2 * (1 + UPSERT_READS_PER_WRITE + 4) },
    { id: "nightly.ingest", kind: "engine", written: posts * measured.nightlyPostWritten + 1,
      read: NIGHTLY.readRows + UPSERT_READS_PER_WRITE * posts },
    { id: "rail.roster", kind: "reader", written: 0, read: railLoads() * measured.rosterRead },
    { id: "members.pages", kind: "reader", written: 0, read: MEMBERS.count * MEMBERS.readRowsPerMemberDay },
    ...PLANNED.map((x) => ({ id: x.id, kind: "planned", written: x.written, read: x.read })),
  ];
  return rows;
}

export function totals(rows) {
  return rows.reduce((t, r) => ({ written: t.written + r.written, read: t.read + r.read }), { written: 0, read: 0 });
}
