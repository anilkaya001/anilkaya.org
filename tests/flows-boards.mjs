import assert from "node:assert/strict";
import { build, answer, SEVEN, METAL_FUNDS } from "./lib/bench-world.mjs";
import { bootLux } from "./lib/lux-boot.mjs";
import { sessionsBetween } from "../shared/flows-calendar.js";

const FILES = ["flows-lux-table.js", "flows-boards-model.js", "flows-boards-mine.js"], COLS = "t,sec,px,chg,iv30p,ivp,si,vrp,tilt,ed";
const boot = (more = {}) => { const { UI } = bootLux([], { files: FILES, more }); return { M: UI.boardsModel, B: UI.boardMine, F: UI.F }; };
const get = (w, path) => answer(w, new URL("https://x.test/api/flows/" + path));
const feeds = (w) => ({ long: get(w, "board?side=long"), short: get(w, "board?side=short"), watch: get(w, "board?side=watch"), track: get(w, "scoretrack"), uni: get(w, "universe?cols=" + COLS), strips: get(w, "lk?k=strips"), ideas: get(w, "ideas"), series: get(w, "lk?k=strips:series"), flags: get(w, "flowalerts") });
const near = (a, b, e = 1e-9) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= e);
const FORBIDDEN = /\b(?:will|should|shall|expect|likely|forecast|predict|target|tape|unusual|conviction|buy now|sell now)\b|\u2014|vendor/i;
const words = (s) => s.split(/\s+/).filter(Boolean).length, sign = (v, band) => (v === null || Math.abs(v) <= band ? 0 : Math.sign(v));
const middle = (list) => { const v = list.slice().sort((a, b) => a - b); return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null; };
const MINUS = "\u2212", said = (v) => (v > 0 ? "+" : v < 0 ? MINUS : "") + Math.abs(v);
let checks = 0;

function judge({ M, B, F }) {
  const bad = [], t = (ok, why) => { checks++; if (!ok && !bad.includes(why)) bad.push(why); };
  for (let seed = 1; seed <= 9; seed++) {
    const w = build({ seed, band: seed % 3 === 0 ? 4 : 1 }), D = feeds(w), m = M.collect(D), band = seed % 3 === 0 ? 4 : 1, all = [...w.truth.name.values()], scored = all.filter((q) => q.score !== null);
    t(m.day === w.last && m.live === true && m.liveDay === w.session && m.band === band && m.prevDay === D.track.sessions[40].d, "the page knows its close, its live session and the session before");
    t(m.scored.length === scored.length && m.scored.every((r) => w.truth.name.get(r.t).score === r.s), "every name scored tonight is on the page once, with its own score");
    t(m.scored.every((r, i) => !i || m.scored[i - 1].s >= r.s), "the field runs from the highest score to the lowest");
    for (const [list, side] of [[m.up, 1], [m.down, -1]]) {
      const want = scored.filter((q) => sign(q.score, band) === side);
      t(list.length === want.length && list.every((r) => sign(r.s, band) === side), "a side holds the names past the dead band, on its own sign");
      t(list.every((r, i) => r.rank === i + 1 && (!i || Math.abs(list[i - 1].s) >= Math.abs(r.s))), "a side ranks from its strongest score");
    }
    t(m.inside.length === scored.filter((q) => sign(q.score, band) === 0).length, "a score inside the dead band belongs to neither side");
    for (const r of m.scored) {
      const q = w.truth.name.get(r.t), live = w.truth.live.get(r.t), side = sign(q.score, band);
      let run = 0;
      if (side) for (let i = 41; i >= 0 && sign(q.hist[i], band) === side; i--) run++;
      t(r.prev === q.prev && r.crossed === (side !== 0 && sign(q.prev, band) !== side), "a name crossed only when its side at the last session was another");
      t(r.run === (side ? run : null), "a run counts the sessions in a row on this side");
      t(live ? r.lit && r.px === live.px && r.chg === live.chg : !r.lit && near(r.px, q.px, 1e-6) && near(r.chg, q.chg, 1e-9), "a followed name shows its live price, every other its last close");
      t(live ? near(r.z, live.chg / (live.iv30p / Math.sqrt(252)), 1e-9) : r.z === null, "a move is measured in the implied day, and only on a live price");
      t(live ? r.today === live.net : r.today === null, "today's net premium is the live row's, or absent");
      t(r.net === (q.row ? q.row.netPrem : null) && near(r.share, q.tilt, 1e-9), "the session's net premium and its share come from the ranking session");
      t(r.ed === q.ed && r.ahead === (q.ed === null || q.ed < 1 ? null : q.ed - sessionsBetween(w.last, w.session)), "sessions to a report count from the live session");
      t(r.sector === q.sector && (q.row ? r.regime === q.row.gRegime && r.agree === q.row.cnv : r.regime === null && r.agree === null), "a name with no card row says so, never a zero");
    }
    for (const view of ["long", "short"]) {
      const list = view === "long" ? m.up : m.down, truth = list.map((r) => w.truth.name.get(r.t)), side = view === "long" ? 1 : -1, crossed = truth.filter((q) => sign(q.prev, band) !== side).length, line = M.said(m, view), facts = M.facts(m, view);
      t(line.startsWith(`${list.length} of ${scored.length} names lean ${view === "long" ? "bullish" : "bearish"}`) && line.includes(crossed ? `${crossed} ${crossed === 1 ? "was" : "were"} not a session ago` : "all of them were"), "the sentence counts the side and what was not there a session ago");
      t(words(line) <= 14 && !FORBIDDEN.test(line), "the sentence keeps to the house's words");
      const mid = middle(truth.map((q) => q.score)), prem = truth.filter((q) => q.row).map((q) => q.row.netPrem), known = truth.filter((q) => q.row);
      t(facts[0].v === said(Math.round(mid)), "the median is the middle score");
      t(near(facts[1].tone, prem.reduce((a, b) => a + b, 0), 1) && facts[1].of === `${prem.length} name${prem.length === 1 ? "" : "s"}`, "net premium sums the rows that state one and says how many");
      t(facts[2].v === String(truth.filter((q) => Math.sign(q.tilt) === -side).length), "premium against the score counts the opposite sign");
      t(facts[3].v === String(known.filter((q) => q.row.gRegime === "short").length) && facts[3].of === "of " + known.length + " books", "short gamma counts the names whose book is short");
      const lo = side > 0 ? 12 : -60, hi = side > 0 ? 40 : -9, cut = M.pick(m, view, { range: [lo, hi] });
      t(cut.length === truth.filter((q) => q.score >= lo && q.score <= hi).length && cut.every((r) => r.s >= lo && r.s <= hi), "a range keeps both of its ends");
      t(M.pick(m, view, { q: "sy" }).every((r) => r.t.startsWith("SY")) && M.pick(m, view, { q: "tech" }).every((r) => r.sector === "Technology") && M.pick(m, view, { q: "house", firm: (x) => (x === "NVDA" ? "Quiet House" : "") }).every((r) => r.t === "NVDA"), "a search reads the ticker, the sector and the company");
    }
    const stream = new Map(m.up.map((q, i) => [q.t, (i % 2 ? -1 : 1) * (1e6 + 1000 * i)])), wet = M.collect({ ...D, running: (x, day) => (day === w.last && stream.has(x) ? stream.get(x) : null) }), part = M.collect({ ...D, running: (x) => (x === m.up[0].t ? 5e6 : null) });
    t(wet.flows === true && wet.up.every((q) => q.today === stream.get(q.t) && q.flowing) && wet.down.every((q) => !q.flowing && q.today === (w.truth.live.has(q.t) ? w.truth.live.get(q.t).net : null)), "the feed's running total stands for today where it streams, the last read elsewhere");
    t(M.facts(wet, "long")[1].k === "Net premium today" && near(M.facts(wet, "long")[1].tone, [...stream.values()].reduce((a, b) => a + b, 0), 1) && M.facts(wet, "short")[1].k === "Net premium", "a side sums today only when every name on it streams");
    t(part.flows === true && M.facts(part, "long")[1].k === "Net premium" && part.up.every((q) => q.net === w.truth.name.get(q.t).row?.netPrem || q.net === null), "one name streaming never mixes two sessions in one sum");
    const held = D.strips, lots = Object.keys(held.rows), at = (b, x, k) => b.rows[x][b.fields.indexOf(k)], air = { status: "ok", session: held.session, fields: ["chg", "px", "own"], rows: Object.fromEntries(lots.filter((x, i) => i % 2).map((x, i) => [x, [0.001 * (i + 1), 500 + i, 9]])) }, both = M.prices(air, held), old = (b, state) => ({ ...b, __ff: { stateAt: () => state } });
    t(lots.every((x) => (air.rows[x] ? both.rows[x] === air.rows[x] : at(both, x, "px") === at(held, x, "px") && at(both, x, "chg") === at(held, x, "chg") && at(both, x, "own") === null)), "a streamed price stands, a name off the stream keeps the stored read, field by field");
    t(M.prices(null, held) === held && M.prices(air, null) === air && M.prices(null, null) === null && M.prices({ status: "pending" }, held) === held, "with one source alone that source stands");
    t(M.prices({ ...air, session: w.last }, held) === held && M.prices(air, { ...held, session: w.last }) === air, "prices of two sessions are never mixed: the later session stands alone");
    t(M.prices(null, old(held, "stale")) === null && M.prices(old(air, "stale"), held) === held && M.prices(null, old(held, "closed")).session === held.session && M.collect({ ...D, strips: M.prices(null, old(held, "stale")) }).live === false, "past its stale line a read is no price: the page goes back to the close");
    const aged = (f) => ({ ...f, sessionDate: w.truth.days ? w.truth.days[w.truth.days.length - 2][0] : "2026-01-02" }), late = M.collect({ ...D, short: aged(D.short), watch: aged(D.watch), ideas: aged(D.ideas) });
    t(late.day === m.day && late.down.every((q) => q.row === null || D.long.rows.includes(q.row)) && late.up.every((q) => q.idea === (q.row && q.row.idea ? (q.row.idea.structure || q.row.idea) : null)), "a board or a list of ideas of an older session is not joined to tonight's");
    const edge = m.up[m.up.length - 1];
    t(M.pick(m, "long", { range: [edge.s, edge.s] }).some((r) => r.t === edge.t), "a range of one score holds that score");
    t(M.pick(m, "watch", { names: ["NVDA", "GLD", "SYZ999"] }).map((r) => r.t).join() === "NVDA,GLD,SYZ999", "a list keeps its order and every name in it");
    const stray = M.pick(m, "watch", { names: ["SYZ999"] })[0];
    t(stray.known === false && stray.px === null && stray.s === null && stray.z === null, "a name nothing covers is empty, not zero");
    t(M.agreed(m).length <= 12 && M.agreed(m).every((x, i, a) => !i || w.truth.name.get(a[i - 1]).row.cnv >= w.truth.name.get(x).row.cnv), "the ready list of agreement runs from the most agreed");

    const P = B.paths(D.series, D.strips);
    t(P.day === w.session && P.open === 1050 && P.mins[0] === 1061 && P.mins.every((v, i) => !i || v - P.mins[i - 1] === 15), "a path runs on the session's clock from the open");
    for (const [k, live] of w.truth.live) {
      const own = P.at(k), day = live.iv30p / Math.sqrt(252);
      t(own && own.price.every((v, i) => (live.price[i] === null ? v === null : near(v, live.price[i], 1e-6))), "a path is the stored prices, and a missing read stays missing");
      t(own.z.every((v, i) => (live.price[i] === null ? v === null : near(v, (live.price[i] / live.prev - 1) / day, 1e-6))), "a path is measured from the last close in the name's own implied day");
      t(own.net.every((v, i) => v === live.path[i]), "the premium path is in dollars");
    }
    t(P.at("SYZ999") === null && B.paths({ ...D.series, session: w.last }, D.strips).at("NVDA") === null && B.paths(null, null).at("NVDA") === null, "a path of another session has no close to stand on");

    const by = B.flags(D.flags, w.session);
    for (const k of new Set(D.flags.rows.map((r) => r.t))) {
      const list = D.flags.rows.filter((r) => r.t === k), q = by.get(k);
      t(q.n === list.length && near(q.total, list.reduce((a, r) => a + r.prem, 0), 1e-3) && q.top.prem === Math.max(...list.map((r) => r.prem)), "flagged windows are counted, summed and led by the largest");
    }
    t(B.flags(D.flags, w.last).size === 0 && B.flags({ status: "pending" }, w.session).size === 0, "windows of another session say nothing about this one");
    for (const r of M.pick(m, "watch", { names: [...SEVEN, ...METAL_FUNDS, "SYA101", ...m.scored.map((q) => q.t)] })) {
      const lines = B.changed(r, { flag: by.get(r.t) || null, visit: null, ahead: r.ahead, scored: "on Monday", traded: "today" });
      t(lines.length > 0 && lines.every((q) => words(q.text) <= 14 && !FORBIDDEN.test(q.text) && !/undefined|null|NaN/.test(q.text)), "what changed is said in the house's words, and something is always said");
      const turned = lines.find((q) => q.id === "side");
      t(Boolean(turned) === Boolean(r.crossed) && (!turned || r.prev === null || turned.text === `Turned ${r.side > 0 ? "bullish" : "bearish"} on Monday, ${said(Math.round(r.prev))} to ${said(Math.round(r.s))}`), "a turn names its side and both scores");
      t(Boolean(lines.find((q) => q.id === "move")) === (r.z !== null && Math.abs(r.z) >= 1), "a move is news from one implied day on");
      t(Boolean(lines.find((q) => q.id === "report")) === (r.ahead !== null && r.ahead <= 5), "a report is news inside five sessions");
      t(Boolean(lines.find((q) => q.id === "none")) === (lines.length === 1 && lines[0].id === "none"), "a quiet name says one quiet line");
    }
  }
  const w = build({ seed: 4 }), D = feeds(w), one = M.collect(D).scored.find((r) => r.t === "SYA101"), by = B.flags(D.flags, w.session), list = D.flags.rows.filter((r) => r.t === "SYA101"), top = list.slice().sort((a, b) => b.prem - a.prem)[0];
  const lines = B.changed(one, { flag: by.get("SYA101"), scored: "on Monday", traded: "today", ahead: 3 });
  t(lines[0].text === `Turned bullish on Monday, ${MINUS}18 to +44` && lines[0].tone === "up", "the first line is the turn");
  t(lines.some((q) => q.text === `${list.length} flagged windows today, ${F.money(list.reduce((a, r) => a + r.prem, 0))}`) && lines.some((q) => q.text === `Largest ${F.money(top.prem)} in ${top.k} ${top.cp === "C" ? "calls" : "puts"} at ${F.time(top.spanStart)}`), "the windows line and the largest window are the record's own");
  t(lines.some((q) => q.text.startsWith("Reports in 3 sessions")), "a report three sessions out is said");
  const visit = B.since({ state: "some", groups: [{ id: "board", lines: [{ t: "SYA101", kind: "flipped", rest: "flipped from bearish to bullish" }] }, { id: "soon", lines: [{ t: "SYA101", rest: "2026-12-10" }] }, { id: "moves", error: true, lines: [{ t: "SYA101", rest: "x" }] }] });
  t(B.changed(one, { visit: visit.get("SYA101") })[0].text === "Flipped from bearish to bullish" && !visit.get("SYA101").moves && B.since({ state: "first", groups: [{ id: "board", lines: [{ t: "A", rest: "x" }] }] }).size === 0, "a visit's own change takes the place of the session's, and a failed group is left out");
  const rest = { ...D, strips: { ...D.strips, session: w.last } }, calm = M.collect(rest);
  t(calm.live === false && calm.scored.every((r) => !r.lit && r.today === null && near(r.px, w.truth.name.get(r.t).px, 1e-6)), "after the nightly the page reads the close, not a stale live row");
  t(calm.scored.every((r) => near(r.z, w.truth.name.get(r.t).chg / (w.truth.name.get(r.t).iv30p / Math.sqrt(252)), 1e-9)), "at the close a move is still measured in the implied day before it");
  const bare = M.collect({ track: D.track, uni: D.uni });
  t(bare.scored.length > 0 && bare.scored.every((r) => r.row === null && r.net === null), "with the boards unread the score history still fills the page");
  const young = M.collect({ ...D, long: { ...D.long, v: 1 } }), kin = D.long.rows.find((q) => q.fam && typeof q.fam.V === "number"), famOf = (x) => x.scored.find((q) => q.t === kin.t).fam;
  t(famOf(young).V === undefined && famOf(young).O === undefined && famOf(young).F === kin.fam.F && famOf(M.collect(D)).V === kin.fam.V, "a board from before the measures changed withholds the two whose meaning moved");
  const cold = (b) => ({ ...b, rows: b.rows.map((q) => ({ ...q, nw: null, dr: null })) });
  t(M.collect({ ...D, long: cold(D.long), short: cold(D.short), watch: cold(D.watch) }).moves === false && M.collect(D).moves === true, "a board with no earlier one to compare says nothing moved or came");
  const few = M.collect({ ...D, track: { status: "pending" }, long: { ...D.long, rows: D.long.rows.slice(0, 5), cleared: 12, scored: 40 }, short: { ...D.short, cleared: D.short.rows.length, scored: 40 } }), kept = few.down.length;
  t(M.said(few, "long") === "The strongest 5 of 12 names that lean bullish." && few.pool.long === 12 && M.said(few, "short") === `${kept} of 40 names lean bearish.` && few.pool.short === kept && M.collect(D).pool.long === M.collect(D).up.length, "without the score record the page says how many of the side it shows");
  t(M.collect({}).scored.length === 0 && M.said(M.collect({}), "long") === null, "with nothing read there is no sentence");
  const july = build({ seed: 2, session: "2026-07-14", open: "13:30" });
  t(B.paths(july.live["strips:series"], july.live.strips).open === 990 && B.openOf("2026-12-08") === 1050 && B.openOf("nonsense") === null, "the open moves with New York's clock change");
  return bad;
}

const sound = judge(boot());
assert.deepEqual(sound, [], "the boards' model holds: " + sound.join("; "));

const MODEL = "flows-boards-model.js", MINE = "flows-boards-mine.js";
const PLANTED = [
  ["a name crosses when it stayed", { [MODEL]: [["sideOf(prev, band) !== side", "sideOf(prev, band) === side"]] }],
  ["the dead band is ignored", { [MODEL]: [["Math.abs(v) <= band ? 0", "v === 0 ? 0"]] }],
  ["a stale live row stands in for the close", { [MODEL]: [["S.day > day), scored", "S.day >= day), scored"]] }],
  ["an implied day without its square root", { [MODEL]: [["const YEAR = Math.sqrt(252)", "const YEAR = 252"]] }],
  ["today's premium printed as the session's", { [MODEL]: [["net: row ? num(row.netPrem) : null", "net: row ? S.get(t, \"net\") : null"]] }],
  ["a run that forgets the side", { [MODEL]: [["sideOf(hist[i], band) === last", "sideOf(hist[i], band) !== 0"]] }],
  ["a mean called a median", { [MODEL]: [["return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null;", "return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;"]] }],
  ["premium with the score counted as against it", { [MODEL]: [["Math.sign(r.share) === -r.side", "Math.sign(r.share) === r.side"]] }],
  ["the bearish side ranked from its weakest", { [MODEL]: [["sort((a, b) => a.s - b.s || order(a)", "sort((a, b) => b.s - a.s || order(a)"]] }],
  ["a range that loses its end", { [MODEL]: [["r.s <= o.range[1]", "r.s < o.range[1]"]] }],
  ["sessions to a report not aged", { [MODEL]: [["ed < gone ? null : ed - gone", "ed < gone ? null : ed"]] }],
  ["a missing row read as a zero", { [MODEL]: [["agree: row ? num(row.cnv) : null", "agree: row ? num(row.cnv) : 0"]] }],
  ["live premium for a name with no live row", { [MODEL]: [["today: flow !== null ? flow : on ? S.get(t, \"net\") : null", "today: flow !== null ? flow : on ? S.get(t, \"net\") : 0"]] }],
  ["a stream nobody listens to", { [MODEL]: [["today: flow !== null ? flow : on", "today: on"]] }],
  ["a sum over the names that happen to stream", { [MODEL]: [["run = own.length > 0 && own.every((r) => r.flowing)", "run = own.length > 0 && own.some((r) => r.flowing)"]] }],
  ["a stored price over the stream's", { [MODEL]: [["if (!Array.isArray(rows[t]) && Array.isArray(r))", "if (Array.isArray(r))"]] }],
  ["a stored row read in the stream's field order", { [MODEL]: [["rows[t] = at.map((i) => (i < 0 ? null : r[i]))", "rows[t] = r"]] }],
  ["two sessions in one list of prices", { [MODEL]: [["if (day(a) !== day(b)) return day(a) > day(b) ? a : b;", ""]] }],
  ["a price kept past its stale line", { [MODEL]: [["own && !lapsed(own) &&", "own &&"]] }],
  ["last night's ideas beside tonight's board", { [MODEL]: [["I && I.sessionDate === day && Array.isArray(I.rows)", "I && Array.isArray(I.rows)"]] }],
  ["two boards of two sessions in one list", { [MODEL]: [["books = all.filter((b) => b.sessionDate === day)", "books = all"]] }],
  ["the published rows read as the whole side", { [MODEL]: [["Math.max(shown[k], own(k, \"cleared\") || 0)", "shown[k]"]] }],
  ["an early board's quality read as today's", { [MODEL]: [["if (!(num(b.v) >= 2)) early.add(r.t);", ""]] }],
  ["a missing rank move read as a move", { [MODEL]: [["scored.some((r) => r.dr !== null || r.isNew === true)", "scored.some((r) => r.dr !== 0)"]] }],
  ["a path without its base price", { [MINE]: [["base + v * (scale.px || 0.01)", "v * (scale.px || 0.01)"]] }],
  ["a path measured from the first read", { [MINE]: [["v / prev - 1", "v / base - 1"]] }],
  ["a missing read drawn as the base price", { [MINE]: [["px.map((v) => (num(v) === null ? null", "px.map((v) => (false ? null"]] }],
  ["the largest window is the first", { [MINE]: [["if (!q.top || r.prem > q.top.prem)", "if (!q.top)"], ["q.total += r.prem;", "q.total = r.prem;"]] }],
  ["windows of another session", { [MINE]: [["(own.session || own.sessionDate) !== day", "false"]] }],
  ["a turn said the wrong way round", { [MINE]: [["\"Turned \" + (r.side > 0 ? \"bullish\" : \"bearish\")", "\"Turned \" + (r.side > 0 ? \"bearish\" : \"bullish\")"]] }],
  ["an open that ignores the clock change", { [MINE]: [["=== 10 ? \"T13:30:00Z\"", "=== 99 ? \"T13:30:00Z\""]] }],
  ["a failed group read as news", { [MINE]: [["(g && !g.error && Array.isArray(g.lines)", "(g && Array.isArray(g.lines)"]] }],
];
for (const [name, more] of PLANTED) {
  let found;
  try { found = judge(boot(more)); } catch (error) { found = ["threw: " + error.message]; if (/mutant anchor/.test(error.message)) throw error; }
  assert.ok(found.length > 0, "the planted build must fail: " + name);
  console.log("  ✓ caught: " + name + " (" + found[0] + ")");
}
console.log(`flows-boards: ${checks} checks over ten worlds, ${PLANTED.length} planted wrong builds caught.`);
