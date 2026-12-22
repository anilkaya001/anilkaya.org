import { VIEW, MEASURES, VOL_MEASURES, capital, columnOf, count, dayOf, envelope, fact, figure, fin, histogram, kept, listed, money, nothing, pct, round, rowOf, said, shortDay, str, stripOf, universeOk } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { addSessions } from "./flows-calendar.js";
import { boundaries } from "./flows-time.js";
import { cleanLabel } from "./flows-dossier.js";
import { HORIZON_SESSIONS, laterCandidate } from "./flows-horizon.js";
import { askShareRead, askSplit } from "./flows-tape-stats.js";

const session = (u) => dayOf(u && u.sessionDate);

export function rankLook(universe, { column = "iv30", order = "high", sector = null } = {}, { mark = null } = {}) {
  const m = Object.hasOwn(MEASURES, column) ? MEASURES[column] : null;
  if (!universeOk(universe)) return nothing("The nightly universe is not published, so nothing was ranked.");
  const vals = m ? columnOf(universe, column) : null;
  if (!vals) return nothing("The universe does not carry " + (m ? m.say : "that measure") + ".");
  const si = sector && Array.isArray(universe.sectors) ? universe.sectors.indexOf(sector) : -1, inside = (i) => si < 0 || (Array.isArray(universe.sec) && universe.sec[i] === si), rows = [];
  for (let i = 0; i < universe.t.length; i++) if (fin(vals[i]) !== null && inside(i)) rows.push({ t: universe.t[i], v: vals[i] });
  const where = si < 0 ? "" : " in " + sector;
  if (!rows.length) return nothing("No name" + where + " carries " + m.say + ".");
  rows.sort((a, b) => (order === "low" ? a.v - b.v : b.v - a.v) || (a.t < b.t ? -1 : 1));
  const at = str(universe.generatedAt), day = session(universe), top = rows.slice(0, VIEW.rank), dist = histogram(rows.map((x) => x.v)), i0 = mark ? rows.findIndex((x) => x.t === mark) : -1, slug = "rank/" + column + "/" + order + (si < 0 ? "" : "/" + sector);
  const facts = top.slice(0, 8).map((x, i) => fact(slug + "/" + x.t, x.t + " ranked number " + (i + 1) + " of " + rows.length + " names" + where + " by " + m.say + ", from the " + (order === "low" ? "lowest" : "highest") + ": " + said(m.unit, x.v, m) + " in the session of " + day + ".", "universe", at, [x.t]));
  if (i0 >= 8) facts.push(fact(slug + "/" + mark, mark + " ranked number " + (i0 + 1) + " of " + rows.length + " names" + where + " by " + m.say + ", from the " + (order === "low" ? "lowest" : "highest") + ": " + said(m.unit, rows[i0].v, m) + " in the session of " + day + ".", "universe", at, [mark]));
  if (dist) facts.push(fact(slug + "/median", "The median name" + where + " by " + m.say + " stood at " + said(m.unit, dist.median, m) + ".", "universe", at));
  return { facts, used: top.length, view: envelope("screen", (order === "low" ? m.low : m.high) + " " + m.label + (si < 0 ? "" : ", " + sector), { at, session: day, live: Boolean(universe.live), sub: count(rows.length, "name"), note: m.say.toLowerCase() === m.label.toLowerCase() ? null : capital(m.say) + ".", open: [["SCRN", null], column === "gexAdv" ? ["GEX", top[0].t] : column === "chg" ? ["EXTR", null] : [VOL_MEASURES.includes(column) ? "VOL" : order === "low" && m.dir ? "BEAR" : "BULL", null]],
    column, unit: m.unit, dp: m.dp, signed: m.signed, dir: m.dir, order, sector: si < 0 ? null : sector, of: rows.length, rows: top.map((x) => [x.t, kept(x.v)]), dist, mark: i0 >= VIEW.rank ? { t: mark, v: kept(rows[i0].v), n: i0 + 1 } : null,
    line: i0 >= 0 ? mark + "'s " + m.label + (m.day ? " on " + shortDay(day) + " was " : " is ") + said(m.unit, rows[i0].v, m) + ", number " + (i0 + 1) + " of " + rows.length + "." : capital(m.label) + (m.day ? " on " + shortDay(day) : "") + ": " + top[0].t + (order === "low" ? " is lowest at " + said(m.unit, top[0].v, m) + "." : " leads at " + said(m.unit, top[0].v, m) + (dist ? ", the median name " + said(m.unit, dist.median, m) + "." : ".")) }) };
}

const BOARD = Object.freeze({ up: Object.freeze(["Bullish", "BULL"]), down: Object.freeze(["Bearish", "BEAR"]) });
const placed = (dr) => (dr > 0 ? "up " : "down ") + count(Math.abs(dr), "place");

export function boardLook(board, { side = "up" } = {}) {
  const [word, code] = BOARD[side === "down" ? "down" : "up"], rows = board && Array.isArray(board.rows) ? board.rows.filter((r) => r && typeof r.t === "string" && fin(r.s) !== null) : null, name = "the " + word + " board";
  if (!rows) return nothing(capital(name) + " is not published.");
  const at = str(board.generatedAt), day = session(board), slug = "board/" + side, score = (v) => said("num", v, { dp: 0, signed: true });
  if (!rows.length) return { facts: [fact(slug, "No name cleared " + name + " in the session of " + day + ".", "board", at)], used: 0 };
  rows.sort((a, b) => ((fin(a.r) ?? 1e9) - (fin(b.r) ?? 1e9)) || (Math.abs(b.s) - Math.abs(a.s)) || (a.t < b.t ? -1 : 1));
  const fresh = rows.filter((r) => r.nw === true), moved = rows.filter((r) => fin(r.dr) !== null && r.dr !== 0), up = moved.filter((r) => r.dr > 0), down = moved.filter((r) => r.dr < 0), far = up.slice().sort((a, b) => (b.dr - a.dr) || (a.t < b.t ? -1 : 1))[0];
  const facts = [fact(slug, count(rows.length, "name") + " cleared " + name + " in the session of " + day + ": " + fresh.length + " new since the board before it, " + up.length + " higher in rank and " + down.length + " lower.", "board", at)];
  for (const [i, r] of rows.slice(0, 8).entries()) facts.push(fact(slug + "/" + r.t, r.t + " is number " + (fin(r.r) ?? i + 1) + " on " + name + " with a score of " + score(r.s) + (r.nw === true ? ", new to it" : fin(r.dr) ? ", " + placed(r.dr) : "") + ".", "board", at, [r.t]));
  if (fresh.length > 0 && fresh.some((r) => rows.indexOf(r) >= 8)) facts.push(fact(slug + "/new", "The strongest names new to " + name + " are " + listed(fresh.slice(0, 5).map((r) => r.t)) + ".", "board", at, fresh.slice(0, 5).map((r) => r.t)));
  if (far) facts.push(fact(slug + "/climb", far.t + " climbed the furthest on " + name + ", " + placed(far.dr) + (fin(far.r) === null ? "" : " to number " + far.r) + ".", "board", at, [far.t]));
  return { facts, used: Math.min(8, rows.length), view: envelope("screen", word + " board, strongest first", { at, session: day, live: false, sub: count(rows.length, "name"), open: [[code, null]], note: "Scores run from \u2212100 to 100; places are against the board before.",
    figures: [figure("New", String(fresh.length), "text"), figure("Higher and lower in rank", up.length + " and " + down.length, "text")],
    column: "score", unit: "num", dp: 0, signed: true, dir: true, order: side === "down" ? "low" : "high", sector: null, of: rows.length, rows: rows.slice(0, VIEW.rank).map((r) => [r.t, r.s, r.nw === true ? "new" : fin(r.dr)]), dist: null, mark: null,
    line: rows[0].t + " leads " + name + " at " + score(rows[0].s) + "; " + (fresh.length === 1 ? "one name is new." : (fresh.length || "no") + " names are new.") }) };
}

const sideOf = (r) => { const side = askShareRead([r]).side; return side !== "ask" && side !== "bid" ? 0 : (r.cp === "C") === (side === "ask") ? 1 : -1; };

export function flaggedView(record, { ticker = "", right = "both", sector = null } = {}) {
  const day = dayOf(record && (record.session || record.sessionDate)), at = str(record && record.readAt), b = day ? boundaries(day) : null;
  const rows = [], sum = { all: 0, calls: 0, bull: 0, bear: 0, none: 0 };
  for (const r of record && Array.isArray(record.rows) ? record.rows : []) {
    if (!r || typeof r.t !== "string" || !(fin(r.prem) > 0) || (r.cp !== "C" && r.cp !== "P") || (ticker && r.t !== ticker) || (right === "calls" && r.cp !== "C") || (right === "puts" && r.cp !== "P")) continue;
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
  const net = sum.bull - sum.bear, top = rows[0], share = (v) => (sum.all > 0 ? v / sum.all : null);
  const what = right === "both" ? "windows" : right, lead = "The largest flagged window is " + top[0] + (top[1] === "C" ? " calls" : " puts") + ", " + money(top[4]);
  return envelope("flagged", ticker ? ticker + " flagged " + what : sector ? "Flagged " + what + ", " + sector : "Flagged " + what + " of the session", { at, session: day, live: true, t: ticker || null, sub: count(rows.length, right === "both" ? "window" : right.slice(0, -1) + " window") + " held, " + shortDay(day), open: [ticker ? ["FLOW", ticker] : ["NET", null], ["LEDG", ticker || null]],
    figures: [figure("Premium", sum.all, "money"), right === "both" ? figure("In calls", share(sum.calls), "pct", { dp: 0 }) : null, figure("Bullish less bearish", net, "money", { signed: true, note: pct(share(sum.none), 0) + " with no side" })].filter(Boolean),
    from: b ? b.open.ms : null, to: b ? b.close.ms : null, of: rows.length, rows: rows.slice(0, VIEW.flagged), note: "Calls bought or puts sold count as bullish, by convention.",
    line: right === "both" ? lead + "; calls hold " + pct(share(sum.calls), 0) + " of premium." : lead + (top[6] + top[7] > 0 ? ", " + pct(top[6], 0) + " of it on the ask side." : ".") });
}

export function movesView(universe, { k = 2, side = "both" } = {}) {
  if (!universeOk(universe)) return null;
  const chg = columnOf(universe, "chg"), sig = columnOf(universe, "sig"), rd = universe.cols && Array.isArray(universe.cols.rd) ? columnOf(universe, "rd") : null, ed = universe.cols && Array.isArray(universe.cols.ed) ? columnOf(universe, "ed") : null, live = Boolean(universe.live), aheadBy = live && Array.isArray(universe.ahead) ? universe.ahead.indexOf(session(universe)) + 1 : 0;
  if (!chg || !sig) return null;
  const all = [], hits = [];
  let up = 0, down = 0;
  for (let i = 0; i < universe.t.length; i++) {
    const c = chg[i], s = sig[i];
    if (fin(c) === null || !(s > 0) || c <= -1) continue;
    const z = Math.log(1 + c) / s;
    all.push(z);
    if (Math.abs(z) < k || (side === "up" && z <= 0) || (side === "down" && z >= 0)) continue;
    if (z > 0) up++; else down++;
    hits.push([universe.t[i], kept(c), kept(z), (live ? aheadBy > 0 && ed && ed[i] === aheadBy : rd && rd[i] === 0) ? 1 : 0]);
  }
  if (!all.length) return null;
  hits.sort((a, b) => (Math.abs(b[2]) - Math.abs(a[2])) || (a[0] < b[0] ? -1 : 1));
  const edge = 5, bins = VIEW.bins, counts = new Array(bins).fill(0), first = hits[0], word = k + " typical days";
  for (const z of all) counts[Math.min(bins - 1, Math.max(0, Math.floor(((Math.max(-edge, Math.min(edge, z)) + edge) / (2 * edge)) * bins)))]++;
  return envelope("moves", "Moves beyond " + word + (side === "both" ? "" : ", " + side), { at: str(universe.generatedAt), session: session(universe), live, sub: count(all.length, "name") + (live ? " with a live price" : ""), open: [["MOVES", null], ["ROT", null]],
    figures: [figure("Beyond " + word, String(hits.length), "text", { note: pct(hits.length / all.length, 1) + " of names" }), side === "both" ? figure("Up and down", up + " and " + down, "text") : null, figure("With a report", String(hits.filter((h) => h[3]).length), "text", { note: "in its reaction session" })].filter(Boolean),
    k, side, of: hits.length, rows: hits.slice(0, VIEW.moves), dist: { lo: -edge, hi: edge, counts, n: all.length },
    line: first ? "On " + shortDay(session(universe)) + " " + first[0] + " moved the furthest, " + pct(first[1], 1, true) + ", or " + formatFixed(Math.abs(first[2]), { dp: 1 }) + " of its typical days." : "No name moved that far in this session." });
}

const SLOT = Object.freeze({ premarket: "bmo", afterhours: "amc" });

function slotsOf(events) {
  const cal = events && events.earningsCalendar, out = new Map();
  for (const s of cal && Array.isArray(cal.sessions) ? cal.sessions : []) for (const key of Object.keys(SLOT)) for (const r of s && s[key] && Array.isArray(s[key].rows) ? s[key].rows : []) if (r && typeof r.t === "string" && dayOf(r.d || s.date)) out.set(r.t + "|" + (r.d || s.date), SLOT[key]);
  return out;
}

export function reportsView(universe, { days = 5 } = {}, { events = null } = {}) {
  if (!universeOk(universe)) return null;
  const ed = columnOf(universe, "ed"), mcap = columnOf(universe, "mcap"), im5 = columnOf(universe, "im5"), base = session(universe), ahead = Array.isArray(universe.ahead) ? universe.ahead : [];
  if (!ed || !base) return null;
  const slots = slotsOf(events), day = (n) => (n === 0 ? base : dayOf(ahead[n - 1])), cols = [];
  let total = 0, first = null;
  for (let n = 0; n <= Math.min(days, ahead.length); n++) {
    const d = day(n), names = [];
    if (!d) continue;
    for (let i = 0; i < universe.t.length; i++) {
      if (ed[i] !== n) continue;
      const later = laterCandidate(universe.edUnstated, universe.edUnstatedThrough, universe.t[i], n), before = n === 0 ? null : day(n - 1);
      names.push({ t: universe.t[i], m: mcap ? fin(mcap[i]) : null, mv: im5 ? fin(im5[i]) : null, w: later === null ? slots.get(universe.t[i] + "|" + d) === "bmo" ? "bmo" : before && slots.get(universe.t[i] + "|" + before) === "amc" ? "amc" : "" : "unst" });
    }
    if (n === 0 && !names.length) continue;
    names.sort((a, b) => ((b.m ?? -1) - (a.m ?? -1)) || (a.t < b.t ? -1 : 1));
    total += names.length;
    if (names.length && (!first || (names[0].m ?? -1) > (first.m ?? -1))) first = { ...names[0], d };
    cols.push({ d, n: names.length, rows: names.slice(0, VIEW.perDay).map((x) => [x.t, x.m === null ? null : Math.round(x.m), kept(x.mv), x.w]) });
  }
  if (!cols.length) return null;
  const reach = Number.isInteger(universe.hz) ? universe.hz : HORIZON_SESSIONS, later = [];
  if (total < 12) for (let i = 0; i < universe.t.length; i++) if (ed[i] > ahead.length && ed[i] <= reach && mcap && fin(mcap[i]) !== null) later.push({ t: universe.t[i], m: mcap[i], n: ed[i], mv: im5 ? fin(im5[i]) : null });
  const next = later.sort((a, b) => b.m - a.m).slice(0, 12).sort((a, b) => (a.n - b.n) || (b.m - a.m)).map((x) => [x.t, addSessions(base, x.n), Math.round(x.m), kept(x.mv)]).filter((x) => x[1]);
  return envelope("reports", "Earnings reaction sessions ahead", { at: str(universe.generatedAt), session: base, sub: count(total, "name") + ", largest first", open: [["EARN", null]],
    days: cols, total, later: next, note: "Each name sits on the session that trades its report.",
    line: first ? first.t + " is the largest, on " + shortDay(first.d) + (first.mv === null ? "." : ", with " + pct(first.mv) + " implied over 5 days.") : "No name reports in the next " + count(days, "session") + "." });
}

export function partnersView(rel, { universe = null, strips = null, asked = null } = {}) {
  if (!rel || rel.status !== "ok" || !str(rel.ticker)) return null;
  const move = (t) => { const s = stripOf(strips, t), row = rowOf(universe, t); return s && s.chg !== null ? s.chg : row ? row("chg") : null; }, t = rel.ticker;
  const rows = (Array.isArray(rel.partners) ? rel.partners : []).filter((p) => p && typeof p.t === "string" && fin(p.r) !== null).slice(0, VIEW.partners).map((p) => [p.t, round(p.r, 2), kept(move(p.t))]);
  const members = rel.group && Array.isArray(rel.group.members) ? rel.group.members.filter((x) => typeof x === "string") : [], g = members.length ? { ...rel.group, members } : null, held = new Set([t, ...rows.map((x) => x[0])]);
  const more = g ? g.members.filter((x) => !held.has(x)).slice(0, VIEW.members).map((x) => [x, kept(move(x))]) : [];
  if (!rows.length && !g) return null;
  return envelope("partners", "What moves with " + t, { at: str(rel.generatedAt), session: dayOf(rel.sessionDate), t, sub: "Beyond the market" + (fin(rel.n) ? ", " + count(rel.n, "session") : ""), open: [["REL", null], ["PRICE", t]],
    figures: [g ? figure("Group", String(fin(g.size) || g.members.length), "text", { note: (str(g.sector) ? "mostly " + g.sector : "names") }) : null, g && fin(g.r) !== null ? figure("Mean correlation", g.r, "num", { dp: 2 }) : null, fin(rel.r2) !== null ? figure("Moves the market explains", rel.r2, "pct", { dp: 0 }) : null].filter(Boolean),
    chg: kept(move(t)), rows, more, asked, note: asked ? asked.t + " has no stored relations; " + t + " is the largest " + asked.word + " name." : null,
    line: rows.length ? t + " tracks " + rows[0][0] + " most closely, a rank correlation of " + formatFixed(rows[0][1], { dp: 2 }) + "." : t + " sits in a group of " + g.members.length + " names." });
}

export function ledgerView(v) {
  if (!v || v.status !== "ok") return null;
  const a = Object.fromEntries((v.flow && Array.isArray(v.flow.arrows) ? v.flow.arrows : []).filter(Boolean).map((x) => [x.id, fin(x.cents)])), get = (id) => a[id] ?? 0;
  const bought = get("callsAsk") + get("putsAsk"), sold = get("callsBid") + get("putsBid"), unknown = fin(v.flow && v.flow.noside && v.flow.noside.cents) ?? 0, total = bought + sold + unknown, L = v.lean || {};
  if (!(total > 0)) return null;
  const rows = (v.sectors && Array.isArray(v.sectors.rows) ? v.sectors.rows : []).filter((r) => r && r.key && r.kind !== "total" && fin(r.premium) > 0).sort((x, y) => y.premium - x.premium).slice(0, VIEW.sectors).map((r) => [cleanLabel(r.key, 30), Math.round(r.premium / 100), fin(r.takerC) === null ? null : Math.round(r.takerC / 100), Math.round((fin(r.uC) ?? 0) / 100)]);
  const lo = fin(L.lo), hi = fin(L.hi), text = str(L.line && L.line.text), at = str(v.period && v.period.asOf);
  return envelope("ledger", "Premium bought and sold", { at, session: dayOf(v.period && v.period.session), live: Boolean(v.period && v.period.source === "live"), sub: v.scope && Number.isInteger(v.scope.held) ? formatFixed(v.scope.held, { dp: 0, group: true }) + (Number.isInteger(v.scope.seen) ? " of " + formatFixed(v.scope.seen, { dp: 0, group: true }) : "") + " flagged windows held" : null, open: [["LEDG", null], ["FLOOR", null]],
    figures: [figure("Bought, ask side", bought / 100, "money"), figure("Sold, bid side", sold / 100, "money"), figure("Side unknown", unknown / 100, "money")],
    bought: Math.round(bought / 100), sold: Math.round(sold / 100), unknown: Math.round(unknown / 100), lo, hi, calls: Math.round((get("callsAsk") - get("callsBid")) / 100), puts: Math.round((get("putsAsk") - get("putsBid")) / 100), rows, note: "Held flagged windows only, not every trade.",
    line: text || "Takers bought " + money(bought / 100) + " and sold " + money(sold / 100) + "." });
}

const RAW = /^[+\u2212-]?\d{1,7}(?:\.\d{1,4})?(?:%|[KMB])?$/;

export const drugsAhead = (rows, today) => rows.filter((r) => r && r.tgt && dayOf(r.tgt.from) && (dayOf(r.tgt.to) || r.tgt.from) >= today)
  .map((r) => ({ r, by: r.tgt.p === "day" ? r.tgt.from : dayOf(r.tgt.to) || r.tgt.from })).sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : a.r.t < b.r.t ? -1 : 1)).map((x) => x.r);

const asRaw = (v) => { const t = typeof v === "string" ? v.trim() : ""; return !RAW.test(t) ? null : /^\d{5,}$/.test(t) ? formatFixed(Number(t), { dp: 0, group: true }) : t; };

export function eventsView(doc, { ticker = "", days = 5, about = null } = {}, { today = null, now = null } = {}) {
  if (!doc || typeof doc !== "object" || !dayOf(today) || fin(now) === null) return null;
  const end = addSessions(today, days), cols = new Map();
  if (end === null) return null;
  for (let n = 0, d = today; d && d <= end && n <= days; n++) { cols.set(d, []); d = addSessions(today, n + 1); }
  const put = (d, row) => { if (cols.has(d)) cols.get(d).push(row); };
  const macro = !ticker && about !== "drug" && doc.macro && doc.macro.status === "ok" && Array.isArray(doc.macro.rows) ? doc.macro.rows : [], fda = about !== "macro" && doc.fda && doc.fda.status === "ok" && Array.isArray(doc.fda.rows) ? doc.fda.rows : [], seen = new Set(), alone = Boolean(ticker) || about === "drug";
  let releases = 0, next = null;
  for (const r of macro) {
    const ms = Date.parse((r && r.at) || ""), d = dayOf(r && r.day), name = cleanLabel(r && r.event, 60), period = cleanLabel(r && r.period, 24) || null;
    if (!d || !name || !Number.isFinite(ms) || ms <= now || !cols.has(d) || seen.has(r.at + name + period) || releases >= VIEW.macro) continue;
    seen.add(r.at + name + period);
    releases++;
    if (!next || ms < next.ms) next = { ms, name };
    put(d, ["macro", ms, name, period, asRaw(r.prevRaw)]);
  }
  const later = [];
  let drugs = 0;
  for (const r of alone ? drugsAhead(fda, today) : fda) {
    const from = dayOf(r && r.tgt && r.tgt.from);
    if (!from || typeof r.t !== "string" || (ticker && r.t !== ticker) || drugs >= (about === "drug" ? VIEW.drugs : VIEW.fda)) continue;
    const what = cleanLabel(r.cat, 40) || "Catalyst", drug = cleanLabel(r.drug, 48) || null, exact = r.tgt.p === "day";
    if (exact && cols.has(from)) { drugs++; put(from, ["fda", null, r.t, what, drug]); } else if (alone) { drugs++; later.push([r.t, what, drug, from, exact ? null : dayOf(r.tgt.to)]); }
  }
  if (!releases && !drugs) return null;
  const near = [...cols.values()].some((rows) => rows.length), first = later[0], due = first && (first[4] ? "by " + shortDay(first[4]) : shortDay(first[3]));
  const list = [...cols].map(([d, rows]) => ({ d, rows: rows.sort((x, y) => (x[1] ?? Infinity) - (y[1] ?? Infinity)) }));
  return envelope("events", ticker ? ticker + " drug catalysts" : about === "drug" ? "Drug dates ahead" : about === "macro" ? "Macro releases ahead" : "Releases and drug dates ahead", { at: str(doc.generatedAt), session: dayOf(doc.sessionDate), t: ticker || null, sub: [releases ? count(releases, "macro release") : null, drugs ? count(drugs, "drug catalyst") : null].filter(Boolean).join(", "), open: alone ? [["FDA", null]] : [["ECON", null], ["FDA", null]], days: list, later, note: releases ? "Times are in TRT." : null,
    line: next ? "Next is " + next.name + " on " + shortDay(new Date(next.ms + 108e5).toISOString().slice(0, 10)) + "." : alone && !near && first ? "No drug date in the next " + days + " sessions; " + first[0] + " is next, " + due + "." : count(drugs, "drug catalyst") + " on the calendar." });
}
