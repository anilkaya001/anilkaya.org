import { VIEW, MEASURES, VOL_MEASURES, capital, columnOf, count, dayOf, envelope, fact, figure, fin, histogram, kept, listed, money, moveOver, nothing, ofYear, pct, points, put, richness, round, rowOf, said, shareBelow, shortDay, signOf, str, stripOf, universeOk } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { boundaries, clock } from "./flows-time.js";
import { cleanLabel } from "./flows-dossier.js";
import { askShareRead, askSplit } from "./flows-tape-stats.js";
import { clocked, expiring, notKept, ofPrices, past, standing } from "./flows-ask-clock.js";

const session = (u) => dayOf(u && u.sessionDate);
const grouped = (n) => formatFixed(n, { dp: 0, group: true });

const within = (universe, sector) => { const si = sector && Array.isArray(universe.sectors) ? universe.sectors.indexOf(sector) : -1; return { si, inside: (i) => si < 0 || (Array.isArray(universe.sec) && universe.sec[i] === si), where: si < 0 ? "" : " in " + sector }; };

export function rankLook(universe, { column = "iv30", order = "high", sector = null, value = false, move = null, when = null } = {}, { mark = null, now = null } = {}) {
  const m = Object.hasOwn(MEASURES, column) ? MEASURES[column] : null;
  if (!universeOk(universe)) return nothing("The nightly universe is not published, so nothing was ranked.");
  if (value === true) return valueLook(universe, { order, sector }, { mark, now });
  const vals = m ? columnOf(universe, column) : null, h = column === "iv30" && VIEW.moves1.includes(move) ? move : null, say = h ? "one standard deviation over " + count(h, "session") : m && m.say, label = h ? "implied move, " + count(h, "session") : m && m.label, unit = h ? "pm" : m && m.unit;
  if (!vals) return nothing("The universe does not carry " + (m ? m.say : "that measure") + ".");
  const { si, inside, where } = within(universe, sector), rows = [], shown = (v) => (h ? "\u00b1" + pct(v) : said(m.unit, v, m));
  for (let i = 0; i < universe.t.length; i++) { const v = h ? moveOver(vals[i], h) : fin(vals[i]); if (v !== null && inside(i) && (column !== "mcap" || v > 0)) rows.push({ t: universe.t[i], v }); }
  if (!rows.length) return nothing("No name" + where + " carries " + say + ".");
  rows.sort((a, b) => (order === "low" ? a.v - b.v : b.v - a.v) || (a.t < b.t ? -1 : 1));
  const at = str(universe.generatedAt), day = session(universe), top = rows.slice(0, VIEW.rank), dist = histogram(rows.map((x) => x.v)), i0 = mark ? rows.findIndex((x) => x.t === mark) : -1, slug = "rank/" + column + (h ? h : "") + "/" + order + (si < 0 ? "" : "/" + sector), live = Boolean(universe.live), key = column === "chg" ? "day" : h ? "move" + h : column, from = order === "low" ? "lowest" : "highest";
  const row = (x, i) => fact(slug + "/" + x.t, x.t + " ranked number " + (i + 1) + " of " + rows.length + " names" + where + " by " + say + ", from the " + from + ": " + shown(x.v) + " in the session of " + shortDay(day) + ".", "universe", at, [x.t], [put(x.t, key, shown(x.v), say, { v: x.v, side: m.signed ? signOf(x.v) : null }), put(x.t, key + ".rank", String(i + 1), "its place by " + label, { v: i + 1 })]);
  const facts = top.slice(0, 8).map(row);
  if (i0 >= 8) facts.push(row(rows[i0], i0));
  if (dist) facts.push(fact(slug + "/median", "The median name" + where + " by " + say + " stood at " + shown(dist.median) + ".", "universe", at, [], [put(null, key + ".median", shown(dist.median), "the median name's " + label, { v: dist.median })]));
  const st = ofPrices(universe, now), on = st.running ? " by " + clock(at) : " on " + shortDay(day), spoken = h ? h + "-session implied move" : m.line || label, first = top[0], way = column === "chg" && (order === "low" ? first.v < 0 : first.v > 0) ? (order === "low" ? (st.running ? " is down" : " fell") : st.running ? " is up" : " rose") : null;
  const priced = live ? " of " + rows.length + (si < 0 ? "" : " " + sector) + " names priced " + (st.running ? "live" : on.trim()) : "", placedBy = live ? priced : where;
  const against = !h && m.turned && order === "low" && first.v < 0 ? m.turned : null, head = h ? (order === "low" ? "Smallest" : "Largest") : order === "low" ? m.low : m.high, lead = way ? first.t + way + " the most" + placedBy : first.t + (st.running ? " has the " : " had the ") + (against ? "largest " + against : head.toLowerCase() + " " + spoken) + placedBy, tail = ", " + (against ? said(m.unit, Math.abs(first.v), { ...m, signed: false }) : shown(first.v)) + ".", led = live ? lead + tail : [lead + on + tail, lead + tail + " That was" + on + "."].find((x, i) => i > 0 || x.split(" ").length <= 14);
  return { facts, used: top.length, view: envelope("screen", (against ? "Largest " + against : head + " " + label) + (si < 0 ? "" : ", " + sector), { other: notKept("The ranking", when, day), at, session: day, ...clocked(st), sub: count(rows.length, "name") + (live ? (st.running ? " with a live price, " + shortDay(day) : " with a price") : ""), note: h ? "One standard deviation from the stored volatility." : st.running ? "The move so far, from the close before." : say.toLowerCase() === label.toLowerCase() ? null : capital(say) + ".", open: [["SCRN", null], column === "gexAdv" ? ["GEX", top[0].t] : column === "chg" ? ["MOVES", null] : [VOL_MEASURES.includes(column) ? "VOL" : order === "low" && m.dir ? "BEAR" : "BULL", null]],
    column: h ? "move" + h : column, unit, dp: m.dp, signed: m.signed, dir: m.dir, order, sector: si < 0 ? null : sector, of: rows.length, rows: top.map((x) => [x.t, kept(x.v)]), full: m.unit === "of100" ? [0, 100] : null, dist, mark: i0 >= VIEW.rank ? { t: mark, v: kept(rows[i0].v), n: i0 + 1 } : null,
    line: i0 >= 0 ? mark + "'s " + spoken + (st.running ? on + " is " : on + " was ") + shown(rows[i0].v) + ", number " + (i0 + 1) + " of " + rows.length + (live && st.running ? " priced live." : ".") : led }) };
}

function valueLook(universe, { order, sector }, { mark, now }) {
  const own = columnOf(universe, "ivp"), gap = columnOf(universe, "vrp"), iv = columnOf(universe, "iv30"), low = order === "low", word = low ? "cheap" : "rich", { si, inside, where } = within(universe, sector);
  if (!own || !gap) return nothing("The universe does not carry the two measures behind cheap and rich.");
  const all = [];
  for (let i = 0; i < universe.t.length; i++) if (inside(i) && fin(own[i]) !== null && fin(gap[i]) !== null) all.push({ t: universe.t[i], p: own[i], g: gap[i], iv: iv ? fin(iv[i]) : null });
  if (!all.length) return nothing("No name" + where + " carries both measures behind " + word + ".");
  const P = all.map((x) => x.p), G = all.map((x) => x.g), rated = all.map((x) => ({ ...x, z: (shareBelow(P, x.p) + shareBelow(G, x.g)) / 2, w: richness(x.p, x.g) })), rows = rated.filter((x) => x.w === word).sort((a, b) => (low ? a.z - b.z : b.z - a.z) || (low ? a.g - b.g : b.g - a.g) || (a.t < b.t ? -1 : 1));
  const at = str(universe.generatedAt), day = session(universe), mine = mark ? rated.find((x) => x.t === mark) : null, over = (g) => points(Math.abs(g)) + " points " + (g > 0 ? "over" : "under") + " realised", slug = "value/" + word + (si < 0 ? "" : "/" + sector), both = (x) => ofYear(round(x.p, 0)) + ", " + over(x.g);
  const row = (x, i) => fact(slug + "/" + x.t, x.t + (i === null ? " is " + (x.w === "mixed" ? "mixed, not " + word : x.w || "ordinary") : " is number " + (i + 1) + " of the " + count(rows.length, word + " name")) + where + ": " + both(x) + ".", "universe", at, [x.t], [put(x.t, "ivp", formatFixed(x.p, { dp: 0 }) + "%", "share of its past year with a lower implied volatility", { v: x.p, side: low ? "low" : "high" }), put(x.t, "gap", over(x.g), "implied against realised", { v: x.g, side: x.g > 0 ? "over" : "under" }), put(x.t, "word", x.w || "ordinary", "rich, cheap or mixed", { side: x.w })]);
  const facts = [fact(slug, count(rows.length, "name") + " of " + all.length + where + " " + (rows.length === 1 ? "is" : "are") + " " + word + " by both measures: the share of the year and the gap to realised.", "universe", at), ...rows.slice(0, 8).map(row), ...(mine && !rows.slice(0, 8).includes(mine) ? [row(mine, rows.includes(mine) ? rows.indexOf(mine) : null)] : [])];
  const first = rows[0], old = past(day, now), stood = (x) => "It stood " + both(x).replace(/^the /, "at the ") + ".", valued = (t, w, x) => (old ? "On " + old + " " + t + " was " + w + ". " + stood(x) : t + " is " + w + ": " + both(x).replace(/^the /, "") + ".");
  return { facts, used: Math.min(8, rows.length), view: envelope("screen", (low ? "Cheapest" : "Richest") + " volatility" + (si < 0 ? "" : ", " + sector), { at, session: day, live: false, sub: count(rows.length, "name") + " of " + all.length + ", by both measures", open: [["SCRN", null], ["VOL", first ? first.t : null]], note: capital(word) + " needs both: " + (low ? "under 25%" : "over 75%") + " of its year, " + (low ? "under" : "over") + " realised.",
    column: "value", unit: "of100", dp: 0, signed: false, dir: false, order, sector: si < 0 ? null : sector, of: rows.length, among: all.length, rows: rows.slice(0, VIEW.rank).map((x) => [x.t, round(x.p, 0), kept(x.g)]), full: [0, 100], dist: null, mark: null,
    line: mine ? (old ? mark + "'s volatility was " + (mine.w || "ordinary") + " on " + old + ". " + stood(mine) : valued(mark, mine.w || "ordinary", mine)) : first ? valued(first.t, low ? "cheapest" : "richest", first) : "No name" + where + (old ? " was " : " is ") + word + " by both measures on " + shortDay(day) + "." }) };
}

const BOARD = Object.freeze({ up: Object.freeze(["Bullish", "BULL"]), down: Object.freeze(["Bearish", "BEAR"]) });
const placed = (dr) => (dr > 0 ? "up " : "down ") + count(Math.abs(dr), "place");

export function boardLook(board, { side = "up", ticker = "", when = null } = {}, { now = null } = {}) {
  const [word, code] = BOARD[side === "down" ? "down" : "up"], rows = board && Array.isArray(board.rows) ? board.rows.filter((r) => r && typeof r.t === "string" && fin(r.s) !== null) : null, name = "the " + word + " board", old = past(board && board.sessionDate, now);
  if (!rows) return nothing(capital(name) + " is not published.");
  const at = str(board.generatedAt), day = session(board), slug = "board/" + side, score = (v) => said("num", v, { dp: 0, signed: true }), other = notKept(capital(name), when, day);
  if (!rows.length) return { facts: [fact(slug, "No name cleared " + name + " in the session of " + shortDay(day) + ".", "board", at)], used: 0 };
  rows.sort((a, b) => ((fin(a.r) ?? 1e9) - (fin(b.r) ?? 1e9)) || (Math.abs(b.s) - Math.abs(a.s)) || (a.t < b.t ? -1 : 1));
  const fresh = rows.filter((r) => r.nw === true), moved = rows.filter((r) => fin(r.dr) !== null && r.dr !== 0), up = moved.filter((r) => r.dr > 0), down = moved.filter((r) => r.dr < 0), far = up.slice().sort((a, b) => (b.dr - a.dr) || (a.t < b.t ? -1 : 1))[0];
  const facts = [fact(slug, count(rows.length, "name") + " cleared " + name + " in the session of " + shortDay(day) + ": " + fresh.length + " new since the board before it, " + up.length + " higher in rank and " + down.length + " lower.", "board", at, [], [put(null, "board.n", String(rows.length), "names on " + name, { v: rows.length }), put(null, "board.new", String(fresh.length), "names new to " + name, { v: fresh.length })])];
  for (const [i, r] of rows.slice(0, 8).entries()) facts.push(fact(slug + "/" + r.t, r.t + " is number " + (fin(r.r) ?? i + 1) + " on " + name + " with a score of " + score(r.s) + (r.nw === true ? ", new to it" : fin(r.dr) ? ", " + placed(r.dr) : "") + ".", "board", at, [r.t], [put(r.t, "score", score(r.s), "its score", { v: r.s, side: signOf(r.s) }), put(r.t, "board.rank", String(fin(r.r) ?? i + 1), "its place on " + name, { v: fin(r.r) ?? i + 1 })]));
  if (fresh.length > 0 && fresh.some((r) => rows.indexOf(r) >= 8)) facts.push(fact(slug + "/new", "The strongest names new to " + name + " are " + listed(fresh.slice(0, 5).map((r) => r.t)) + ".", "board", at, fresh.slice(0, 5).map((r) => r.t)));
  if (far) facts.push(fact(slug + "/climb", far.t + " climbed the furthest on " + name + ", " + placed(far.dr) + (fin(far.r) === null ? "" : " to number " + far.r) + ".", "board", at, [far.t]));
  if (other) facts.push(fact(slug + "/day", other, "board", at));
  const own = ticker ? rows.findIndex((r) => r.t === ticker) : -1, mine = own < 0 ? null : rows[own], n = mine && (fin(mine.r) ?? own + 1);
  if (mine && own >= 8) facts.push(fact(slug + "/" + ticker, ticker + " is number " + n + " on " + name + " with a score of " + score(mine.s) + ".", "board", at, [ticker], [put(ticker, "score", score(mine.s), "its score", { v: mine.s, side: signOf(mine.s) }), put(ticker, "board.rank", String(n), "its place on " + name, { v: n })]));
  if (ticker && !mine) facts.push(fact(slug + "/" + ticker, ticker + " is not on " + name + " of " + shortDay(day) + ".", "board", at, [ticker]));
  return { facts, used: Math.min(8, rows.length), view: envelope("screen", word + " board, strongest first", { at, session: day, live: false, sub: count(rows.length, "name"), open: [[code, null]], other, note: "Scores run from \u2212100 to 100; places are against the board before.",
    figures: [figure("New", String(fresh.length), "text", { k: "fresh" }), figure("Higher and lower in rank", up.length + " and " + down.length, "text", { k: "places" })],
    column: "score", unit: "num", dp: 0, signed: true, dir: true, order: side === "down" ? "low" : "high", sector: null, of: rows.length, rows: rows.slice(0, VIEW.rank).map((r) => [r.t, r.s, r.nw === true ? "new" : fin(r.dr)]), full: side === "down" ? [-100, 0] : [0, 100], dist: null, mark: mine && own >= VIEW.rank ? { t: ticker, v: mine.s, n, gap: mine.nw === true ? "new" : fin(mine.dr) } : null, t: mine ? ticker : null,
    line: mine ? (old ? "On " + old + " " + ticker + " was" : ticker + " is") + " number " + n + " of " + rows.length + " on " + name + ", at " + score(mine.s) + "." : ticker ? ticker + (old ? " was" : " is") + " not on " + name + " of " + shortDay(day) + "." : (old ? "On " + old + " " + rows[0].t + " led " : rows[0].t + " leads ") + name + " at " + score(rows[0].s) + ". " + (fresh.length === 1 ? "One name " + (old ? "was" : "is") : (fresh.length || "No") + " names " + (old ? "were" : "are")) + " new." }) };
}

const sideOf = (r) => { const side = askShareRead([r]).side; return side !== "ask" && side !== "bid" ? 0 : (r.cp === "C") === (side === "ask") ? 1 : -1; };

export function heldOf(record) {
  const rows = record && Array.isArray(record.rows) ? record.rows : [], R = (record && record.record) || {}, cap = fin(record && record.cap), n = Number.isInteger(record && record.held) ? record.held : rows.length, capped = (cap !== null && n >= cap) || fin(record && record.shed) > 0 || fin(R.shed) > 0, read = fin(R.everEntered) ?? fin(record && record.seen);
  return { n, capped, read: capped && read > n ? read : null };
}

export function flaggedView(record, { ticker = "", right = "both", sector = null, when = null } = {}, { now = null } = {}) {
  const day = dayOf(record && (record.session || record.sessionDate)), at = str(record && record.readAt), b = day ? boundaries(day) : null, held = heldOf(record), st = standing("alerts", { session: day, at }, now), due = expiring(when, day);
  const rows = [], sum = { all: 0, calls: 0, bull: 0, bear: 0, none: 0 };
  for (const r of record && Array.isArray(record.rows) ? record.rows : []) {
    if (!r || typeof r.t !== "string" || !(fin(r.prem) > 0) || (r.cp !== "C" && r.cp !== "P") || (ticker && r.t !== ticker) || (right === "calls" && r.cp !== "C") || (right === "puts" && r.cp !== "P") || (due && !due.holds(r.exp))) continue;
    const split = askSplit(r), ask = split.ask / r.prem, bid = split.bid / r.prem, ms = Date.parse(r.spanStart || r.firstAt || "");
    sum.all += r.prem;
    if (r.cp === "C") sum.calls += r.prem;
    sum.bull += r.prem * (r.cp === "C" ? ask : bid);
    sum.bear += r.prem * (r.cp === "C" ? bid : ask);
    sum.none += r.prem * Math.max(0, 1 - ask - bid);
    rows.push([r.t, r.cp, fin(r.k), dayOf(r.exp), Math.round(r.prem), Number.isFinite(ms) ? ms : null, kept(ask), kept(bid), sideOf(r), r.sweep === true ? 1 : 0, r.opening === true ? 1 : 0]);
  }
  if (!rows.length) return null;
  rows.sort((x, y) => (y[4] - x[4]) || (x[0] < y[0] ? -1 : 1));
  const net = sum.bull - sum.bear, top = rows[0], share = (v) => (sum.all > 0 ? v / sum.all : null), what = right === "both" ? "windows" : right, other = due ? null : notKept("Flagged flow", when, day), gone = !st.live, led = st.running ? "" : "On " + shortDay(day) + " ", kept0 = st.running ? "held" : "of " + shortDay(day), all = "the " + grouped(held.n) + " largest flagged windows " + kept0;
  const lead = (ticker ? "Its largest " : "The largest ") + (st.live ? "is " : "was ") + (ticker ? "" : top[0] + " ") + (top[1] === "C" ? "calls" : "puts") + ", " + money(top[4]) + ".";
  const first = due ? "Of " + (held.capped ? "the " + grouped(held.n) + " largest windows " : grouped(held.n) + " flagged windows ") + kept0 + ", " + rows.length + (rows.length === 1 ? (gone ? " was" : " is") : gone ? " were" : " are") + (ticker ? " " + ticker : sector ? " in " + sector : "") + (right === "both" ? "" : " " + right) + due.said + "."
    : right === "both" && !ticker && !sector ? (held.capped ? "Of " + all + ", calls " : led ? led + "calls " : "Calls ") + (gone ? "held " : "hold ") + pct(share(sum.calls), 0) + " of " + (held.capped ? "premium." : "the premium in " + count(rows.length, "flagged window") + ".")
    : (ticker || sector || "The market") + (gone ? " had " : " has ") + (held.capped ? rows.length + " of " + all : count(rows.length, "flagged window") + (st.running ? "" : " on " + shortDay(day))) + ", " + money(sum.all) + ".";
  return envelope("flagged", ticker ? ticker + " flagged " + what : sector ? "Flagged " + what + ", " + sector : "Flagged " + what + (due ? "" : " of the session"), { at, session: day, ...clocked(st), t: ticker || null, sub: (due ? capital(due.said.trim()) + ", of " + grouped(held.n) + " held" : held.capped ? grouped(held.n) + " held" + (held.read ? " of " + grouped(held.read) + " read" : "") : "All " + grouped(held.n) + " held") + ", " + shortDay(day), open: [ticker ? ["FLOW", ticker] : ["NET", null], ["LEDG", ticker || null]],
    figures: [figure("Premium in these", sum.all, "money", { k: "held", note: count(rows.length, right === "both" ? "window" : right.slice(0, -1) + " window") }), right === "both" ? figure("In calls", share(sum.calls), "pct", { k: "callShare", dp: 0 }) : null, figure("Bullish less bearish", net, "money", { k: "bull", signed: true, note: pct(share(sum.none), 0) + " with no side" })].filter(Boolean),
    from: b ? b.open.ms : null, to: b ? b.close.ms : null, of: rows.length, rows: rows.slice(0, VIEW.flagged), other, note: "Calls bought or puts sold count as bullish, by convention.",
    line: right === "both" || ticker || sector || due ? first + " " + lead : (held.capped ? "Among " + all + ", " : led) + (held.capped || led ? right : capital(right)) + (gone ? " carried " : " carry ") + money(sum.all) + ". " + lead });
}

export function movesView(universe, { k = 2, side = "both", when = null, count: tally = false } = {}, { now = null } = {}) {
  if (!universeOk(universe)) return null;
  const chg = columnOf(universe, "chg"), sig = columnOf(universe, "sig"), rd = universe.cols && Array.isArray(universe.cols.rd) ? columnOf(universe, "rd") : null, ed = universe.cols && Array.isArray(universe.cols.ed) ? columnOf(universe, "ed") : null, live = Boolean(universe.live), aheadBy = live && Array.isArray(universe.ahead) ? universe.ahead.indexOf(session(universe)) + 1 : 0;
  if (!chg || !sig) return null;
  const all = [];
  for (let i = 0; i < universe.t.length; i++) {
    const c = chg[i], s = sig[i];
    if (fin(c) === null || !(s > 0) || c <= -1) continue;
    all.push([universe.t[i], kept(c), kept(Math.log(1 + c) / s), (live ? aheadBy > 0 && ed && ed[i] === aheadBy : rd && rd[i] === 0) ? 1 : 0]);
  }
  if (!all.length) return null;
  const sided = all.filter((x) => (side === "up" ? x[2] > 0 : side === "down" ? x[2] < 0 : true)).sort((a, b) => (Math.abs(b[2]) - Math.abs(a[2])) || (a[0] < b[0] ? -1 : 1)), hits = sided.filter((x) => Math.abs(x[2]) >= k), up = hits.filter((x) => x[2] > 0).length, down = hits.length - up;
  const edge = 5, bins = VIEW.bins, counts = new Array(bins).fill(0), first = sided[0], word = count(k, "typical day"), day = session(universe), other = notKept("The move", when, day), st = ofPrices(universe, now);
  for (const x of all) counts[Math.min(bins - 1, Math.max(0, Math.floor(((Math.max(-edge, Math.min(edge, x[2])) + edge) / (2 * edge)) * bins)))]++;
  const sat = live && !st.running, far = first && first[0] + (hits.length ? (st.running ? " has moved" : " moved") + " furthest" + (sat ? " of " + count(all.length, "name") : "") + ": " : (st.running ? " has gone" : " went") + " furthest: ") + pct(first[1], 2, true) + ", " + formatFixed(Math.abs(first[2]), { dp: 1 }) + " typical days.", whole = live && st.running ? "Of " + count(all.length, "name") + " measured live, " : "On " + shortDay(day) + " ", gone = side === "both" ? "moved " : side === "up" ? "risen " : "fallen ";
  const priced = chg.filter((c) => fin(c) !== null && c > -1), wide = priced.filter((c) => c > 0).length, fell = priced.filter((c) => c < 0).length, flat = priced.length - wide - fell;
  return envelope("moves", "Moves beyond " + word + (side === "both" ? "" : ", " + side), { at: str(universe.generatedAt), session: day, ...clocked(st), sub: count(all.length, "name") + (live ? (st.running ? " measured live, " + shortDay(day) : " measured") : ""), open: [["MOVES", null], ["ROT", null]],
    figures: [figure("Beyond " + word, String(hits.length), "text", { k: "beyond", note: (hits.length ? pct(hits.length / all.length, 1) + " of " : "of ") + count(all.length, "name") }), side === "both" ? (hits.length ? figure("Up and down", up + " and " + down, "text", { k: "upDown" }) : figure("Up and down, any size", wide + " and " + fell, "text", { k: "upDown" })) : null, !hits.length ? null : figure("With a report", String(hits.filter((h) => h[3]).length), "text", { k: "withReport", note: "in its reaction session" })].filter(Boolean),
    k, side, of: hits.length, rows: (hits.length ? hits : sided).slice(0, VIEW.moves), dist: { lo: -edge, hi: edge, counts, n: all.length }, other, note: (hits.length ? null : "None went that far, so the furthest are shown."),
    line: tally === true ? (st.running && live ? "Of " + count(priced.length, "name") + " priced live, " + wide + (wide === 1 ? " is" : " are") + " up and " + fell + " down" : "On " + shortDay(day) + ", " + wide + " of " + count(priced.length, "name") + " rose and " + fell + " fell") + (flat ? ", " + flat + " level." : ".") : hits.length ? whole + far : (st.running ? whole + "none has " : whole + "none of " + count(all.length, "name") + " had ") + gone + word + "." + (first ? " " + far : "") });
}

export function partnersView(rel, { universe = null, strips = null, asked = null, now = null, beta = false, beside = null } = {}) {
  if (!rel || rel.status !== "ok" || !str(rel.ticker)) return null;
  const t = rel.ticker, list = (Array.isArray(rel.partners) ? rel.partners : []).filter((p) => p && typeof p.t === "string" && fin(p.r) !== null).slice(0, VIEW.partners), members = rel.group && Array.isArray(rel.group.members) ? rel.group.members.filter((x) => typeof x === "string") : [], base = session(universe), names = [t, ...list.map((p) => p.t)], strip = stripOf(strips, t), fresh = Boolean(strip && strip.session && (!base || strip.session > base)) && names.every((x) => { const s = stripOf(strips, x); return s && s.chg !== null; });
  const move = (x) => { const s = fresh ? stripOf(strips, x) : null, row = rowOf(universe, x); return fresh ? (s ? s.chg : null) : row ? row("chg") : null; }, day = fresh ? strip.session : base, st = fresh ? standing("strips", strip, now) : null;
  const rows = list.map((p) => [p.t, round(p.r, 2), kept(move(p.t))]), g = members.length ? { ...rel.group, members } : null, held = new Set([t, ...rows.map((x) => x[0])]);
  const more = g ? g.members.filter((x) => !held.has(x)).slice(0, VIEW.members).map((x) => [x, kept(move(x))]) : [];
  if (!rows.length && !g) return null;
  const placed = beside ? rows.findIndex((x) => x[0] === beside) : -1, other = beside && beside !== t && rows.length ? (placed < 0 ? beside + " is not among " + t + "'s closest partners; " + rows[0][0] + " leads them at " : beside + " is number " + (placed + 1) + " of " + t + "'s partners, a rank correlation of ") + formatFixed(rows[Math.max(0, placed)][1], { dp: 2 }) + "." : null;
  return envelope("partners", "What moves with " + t, { at: str(rel.generatedAt), session: dayOf(rel.sessionDate), t, sub: "Beyond the market" + (fin(rel.n) ? ", " + count(rel.n, "session") : ""), open: [["FIELD", null], ["PRICE", t]],
    figures: [g ? figure("Group", String(fin(g.size) || g.members.length), "text", { k: "group", note: (str(g.sector) ? "mostly " + g.sector : "names") }) : null, g && fin(g.r) !== null ? figure("Mean correlation", g.r, "num", { k: "rho", dp: 2 }) : null, fin(rel.beta) !== null ? figure("Beta to the market", rel.beta, "num", { k: "beta", dp: 2 }) : null, fin(rel.r2) !== null ? figure("Moves the market explains", rel.r2, "pct", { k: "beta2", dp: 0 }) : null].filter(Boolean),
    chg: kept(move(t)), rows, more, asked, mark: placed < 0 ? null : beside, moved: day ? { day, at: fresh ? strip.at : null, live: Boolean(st && st.live) } : null, note: asked ? t + " is the largest " + asked.word + " name, read in its place." : day ? "Moves are of " + shortDay(day) + (st && st.running ? " so far." : ".") : null,
    line: (asked ? asked.t + " itself is not measured. " : "") + (other && !asked ? other : beta && fin(rel.beta) !== null ? t + "'s beta is " + formatFixed(rel.beta, { dp: 2 }) + (fin(rel.n) ? " over " + count(rel.n, "session") : "") + (fin(rel.r2) === null ? "." : "; the market explains " + pct(rel.r2, 0) + " of its moves.") : rows.length ? t + " tracks " + rows[0][0] + " most closely, a rank correlation of " + formatFixed(rows[0][1], { dp: 2 }) + "." : t + " sits in a group of " + g.members.length + " names.") });
}

export function ledgerView(v, { when = null } = {}, { now = null } = {}) {
  if (!v || v.status !== "ok") return null;
  const a = Object.fromEntries((v.flow && Array.isArray(v.flow.arrows) ? v.flow.arrows : []).filter(Boolean).map((x) => [x.id, fin(x.cents)])), get = (id) => a[id] ?? 0;
  const bought = get("callsAsk") + get("putsAsk"), sold = get("callsBid") + get("putsBid"), unknown = fin(v.flow && v.flow.noside && v.flow.noside.cents) ?? 0, total = bought + sold + unknown, L = v.lean || {}, P = v.period || {};
  if (!(total > 0)) return null;
  const rows = (v.sectors && Array.isArray(v.sectors.rows) ? v.sectors.rows : []).filter((r) => r && r.key && r.kind !== "total" && fin(r.premium) > 0).sort((x, y) => y.premium - x.premium).slice(0, VIEW.sectors).map((r) => [cleanLabel(r.key, 30), Math.round(r.premium / 100), fin(r.takerC) === null ? null : Math.round(r.takerC / 100), Math.round((fin(r.uC) ?? 0) / 100)]);
  const lo = fin(L.lo), hi = fin(L.hi), text = str(L.line && L.line.text), at = str(P.asOf), day = dayOf(P.session), st = standing("alerts", { session: day, at }, now), other = notKept("The ledger", when, day), late = Array.isArray(v.periods) && P.id !== "intraday" ? v.periods.find((x) => x && x.id === "intraday") : null, why = str(P.reason) || (late && /^No (?:live )?read/.test(str(late.reason) || "") ? late.reason : null), of = v.scope && Number.isInteger(v.scope.held) ? "The " + grouped(v.scope.held) + " largest flagged windows held" + (Number.isInteger(v.scope.seen) ? " of " + grouped(v.scope.seen) + " read" : "") : null, past = st.running ? "" : "On " + shortDay(day) + " ";
  return envelope("ledger", "Premium bought and sold", { at, session: day, ...clocked(P.source === "live" ? st : null), sub: of, open: [["LEDG", null], ["FLOOR", null]],
    figures: [figure("Bought, ask side", bought / 100, "money", { k: "bought" }), figure("Sold, bid side", sold / 100, "money", { k: "bidSide" }), figure("Side unknown", unknown / 100, "money", { k: "noSide" })],
    bought: Math.round(bought / 100), sold: Math.round(sold / 100), unknown: Math.round(unknown / 100), lo, hi, calls: Math.round((get("callsAsk") - get("callsBid")) / 100), puts: Math.round((get("putsAsk") - get("putsBid")) / 100), rows, other, note: why || "Held flagged windows only, not every trade.",
    line: text && !past ? text : past + (past ? "takers" : "Takers") + " bought " + money(bought / 100) + " and sold " + money(sold / 100) + " in the held windows." });
}
