import { VIEW, columnOf, count, dayOf, envelope, fin, kept, listed, pct, shortDay, str, universeOk } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { addSessions, sessionsBetween } from "./flows-calendar.js";
import { cleanLabel } from "./flows-dossier.js";
import { HORIZON_SESSIONS, laterCandidate } from "./flows-horizon.js";

const SLOT = Object.freeze({ premarket: "bmo", afterhours: "amc" });

function slotsOf(events) {
  const cal = events && events.earningsCalendar, out = new Map();
  for (const r of events && Array.isArray(events.rows) ? events.rows : []) if (r && typeof r.t === "string" && dayOf(r.d)) out.set(r.t + "|" + r.d, "dated");
  for (const s of cal && Array.isArray(cal.sessions) ? cal.sessions : []) for (const key of Object.keys(SLOT)) for (const r of s && s[key] && Array.isArray(s[key].rows) ? s[key].rows : []) if (r && typeof r.t === "string" && dayOf(r.d || s.date)) out.set(r.t + "|" + (r.d || s.date), SLOT[key]);
  return out;
}

const spanOf = (when) => { const from = dayOf(when && when.from), to = dayOf(when && when.to); return from && to ? { from, to } : null; };
export const spanSaid = (s) => (s.from === s.to ? "on " + shortDay(s.to) : `from ${shortDay(s.from)} to ${shortDay(s.to)}`);

function tradedRows(universe, { base, span, inside, size }) {
  const rd = columnOf(universe, "rd"), chg = columnOf(universe, "chg"), unsure = (universe.rdBasis && universe.rdBasis.unstated) || {}, out = [];
  if (!rd) return out;
  for (let i = 0; i < universe.t.length; i++) {
    const t = universe.t[i], late = rd[i] === null && Number.isInteger(unsure[t]) && unsure[t] > 0, n = late ? unsure[t] - 1 : rd[i];
    if (!Number.isInteger(n) || n < 0 || !inside(i)) continue;
    const d = n === 0 ? base : addSessions(base, -n);
    if (d && d >= span.from && d <= span.to) out.push({ t, n: -n, d, m: size(i), gone: true, late, c: n === 0 && !late && chg ? fin(chg[i]) : null });
  }
  return out;
}

export function reportRows(universe, { days = 5, when = null, sector = null } = {}, slots = new Map()) {
  const ed = universeOk(universe) ? columnOf(universe, "ed") : null, mcap = universeOk(universe) ? columnOf(universe, "mcap") : null, base = dayOf(universe && universe.sessionDate), span = spanOf(when), out = [], dates = new Map(), si = sector && universe && Array.isArray(universe.sectors) ? universe.sectors.indexOf(sector) : -1;
  if (!ed || !base) return null;
  const dateOf = (n) => { if (!dates.has(n)) dates.set(n, n === 0 ? base : addSessions(base, n)); return dates.get(n); };
  for (let i = 0; i < universe.t.length; i++) {
    const t = universe.t[i], ed0 = ed[i];
    if (!Number.isInteger(ed0) || ed0 < 0 || (!span && ed0 > days + 1) || (sector && (si < 0 || !Array.isArray(universe.sec) || universe.sec[i] !== si))) continue;
    const eve = ed0 > 0 ? slots.get(t + "|" + dateOf(ed0 - 1)) : undefined, after = eve === "amc" || eve === "dated", n = after ? ed0 - 1 : ed0, d = dateOf(n), held = slots.get(t + "|" + d);
    if (!span && n > days) continue;
    if (d && (!span || (d >= span.from && d <= span.to))) out.push({ t, n, d, ed: ed0, m: mcap ? fin(mcap[i]) : null, time: after ? "amc" : held === "bmo" ? "bmo" : null, dated: after || held !== undefined, ...(span && ed0 === 0 ? { gone: true, late: true, c: null } : {}) });
  }
  if (span && span.from <= base) out.push(...tradedRows(universe, { base, span, inside: (i) => !sector || (si >= 0 && Array.isArray(universe.sec) && universe.sec[i] === si), size: (i) => (mcap ? fin(mcap[i]) : null) }));
  return { base, span, rows: out.sort((a, b) => ((b.m ?? -1) - (a.m ?? -1)) || (a.t < b.t ? -1 : 1)) };
}

const slotOf = (universe, slots, x) => (x.gone ? (x.late ? "unst" : slots.get(x.t + "|" + x.d) === "bmo" ? "bmo" : "") : x.time || (laterCandidate(universe.edUnstated, universe.edUnstatedThrough, x.t, x.ed) !== null ? "unst" : ""));

export function timedRows(universe, call, events) {
  const slots = slotsOf(events), got = reportRows(universe, call, slots);
  if (!got || (call.time !== "bmo" && call.time !== "amc")) return got;
  return { ...got, all: got.rows.length, timeless: got.rows.filter((x) => x.gone).length, rows: got.rows.filter((x) => x.gone || slotOf(universe, slots, x) === call.time) };
}

const TIMED = Object.freeze({ bmo: " before the open", amc: " after the close" });
const SAID = Object.freeze({ names: 4, words: 14 });
const brief = (s) => (s.split(" ").length <= SAID.words ? s : null);
const daysOf = (rows) => [...new Set(rows.map((x) => x.d))].sort();
const lateSaid = (rows, timed) => { const late = timed ? [] : rows.filter((x) => x.time === "amc"); return !late.length ? "" : late.length === rows.length ? " after the close" : ", " + listed(late.map((x) => x.t)) + " after the close"; };
const doSaid = (rows, one) => (rows.every((x) => x.dated) ? (one ? " reports" : " report") : one ? " trades its report" : " trade reports");

function dueSaid(due, traded, { span, sector, timed, days }) {
  const on = daysOf(due), n = due.length, big = due[0], over = on.length > 1 ? "from " + shortDay(on[0]) + " to " + shortDay(on[on.length - 1]) : "on " + shortDay(on[0]), before = !traded.length ? "" : " " + count(traded.length, "name") + " already traded " + (traded.length === 1 ? "its own." : "theirs.");
  const each = on.map((d, i) => { const own = due.filter((x) => x.d === d); return listed(own.map((x) => x.t)) + (i ? "" : doSaid(due, own.length === 1) + timed) + " on " + shortDay(d) + lateSaid(own, timed); }).join(", ") + ".", all = listed(due.map((x) => x.t)) + doSaid(due, false) + timed + " " + over + ".";
  const named = n > SAID.names ? null : brief(each) || brief(all);
  if (named) return named + before;
  return n + " " + (sector || "screened") + " names" + doSaid(due, false) + timed + " " + (traded.length ? over : span ? spanSaid(span) : "in the next " + count(days, "session")) + ". " + big.t + " is the largest" + (on.length > 1 ? ", on " + shortDay(big.d) : "") + ".";
}

function tradedSaid(rows, span) {
  const n = rows.length, big = rows[0], day = big.c === null ? "." : ", " + pct(big.c, 2, true) + " that day.", named = n > SAID.names || n === 1 ? null : brief(listed(rows.map((x) => x.t)) + " traded reports " + spanSaid(span) + ".");
  return named ? named + " " + big.t + " is the largest" + day : count(n, "screened name") + (n === 1 ? " traded a report " : " traded reports ") + spanSaid(span) + ". " + (n === 1 ? "It is " : "The largest is ") + big.t + day;
}

export function reportsView(universe, { days = 5, when = null, sector = null, time = null } = {}, { events = null, later = 12 } = {}) {
  const got = timedRows(universe, { days, when, sector, time }, events);
  if (!got) return null;
  const { base, span, rows } = got, ahead = Array.isArray(universe.ahead) ? universe.ahead.map(dayOf) : [], slots = slotsOf(events), near = [];
  const slot = (x) => slotOf(universe, slots, x), timed = got.timeless ? "" : TIMED[time] || "", of = sector ? " in " + sector : "";
  const row = (x) => [x.t, x.m === null ? null : Math.round(x.m), x.gone ? kept(x.c) : null, slot(x)], traded = rows.filter((x) => x.gone), due = rows.filter((x) => !x.gone);
  const most = span && span.from === span.to ? VIEW.rank : VIEW.perDay, column = (d, names) => near.push({ d, n: names.length, rows: names.slice(0, most).map(row) });
  if (due.length || !traded.length) for (let n = 0; n <= Math.min(span ? ahead.length : days, ahead.length); n++) {
    const d = n === 0 ? base : ahead[n - 1], names = due.filter((x) => x.n === n);
    if (d && (n > 0 || names.length) && (!span || (d >= span.from && d <= span.to))) column(d, names);
  }
  const spare = VIEW.reportDays - near.length;
  if (traded.length && spare > 0) for (const d of [...new Set(traded.map((x) => x.d))].sort().slice(-spare)) column(d, traded.filter((x) => x.d === d));
  near.sort((a, b) => (a.d < b.d ? -1 : 1));
  const reach = Number.isInteger(universe.hz) ? universe.hz : HORIZON_SESSIONS, horizon = () => reportRows(universe, { sector, days: reach }, slots).rows, bare = Boolean(span) && !rows.length, eve = bare && span.to > base ? horizon().filter((x) => x.time === "amc" && x.d < span.from && addSessions(x.d, 1) >= span.from) : [];
  const far = bare ? horizon().filter((x) => x.d > span.to) : span ? rows : rows.length < 12 && !timed ? horizon() : [];
  const held = new Set(near.map((c) => c.d)), beyond = far.filter((x) => !held.has(x.d) && x.m !== null).slice(0, span && !bare && !near.length ? VIEW.rank : later).sort((a, b) => (a.n - b.n) || (b.m - a.m)).map((x) => [x.t, x.d, Math.round(x.m), null]);
  const first = due[0] || traded[0], n = rows.length, was = first && first.gone, soon = far.reduce((a, x) => (a === null || x.n < a.n ? x : a), null), big = beyond[0], then = !soon ? "" : " Next comes " + soon.t + ", on " + shortDay(soon.d) + (big && big[1] > soon.d ? "; of the largest, " + big[0] + ", on " + shortDay(big[1]) : "") + ".";
  if (!near.length && !beyond.length && !span) return null;
  return envelope("reports", (sector ? sector + " reports" : "Reports") + timed + ", " + (span ? spanSaid(span) : "next " + count(days, "session")), { at: str(universe.generatedAt), session: base, sub: n > 1 ? count(n, "name") + (due.length && traded.length ? ", " + traded.length + " already traded" : "") : null, open: [["EARN", null]],
    days: near, total: n, later: beyond, span, note: got.timeless ? "Whether a past report came before the open is not stored." : timed ? "Names whose time is not stated are left out." : due.some((x) => x.time === "amc") ? "A name marked close reports after that close and trades the next session." : "Each name sits on the session that trade" + (was ? "d" : "s") + " its report.",
    line: was ? tradedSaid(rows, span) : first && n === 1 ? first.t + " is the only screened name" + (sector ? " of " + sector : "") + (first.dated ? " reporting" : " trading a report") + timed + (!span ? " by " + shortDay(first.d) : span.from === span.to ? " " + spanSaid(span) : " " + spanSaid(span) + ", on " + shortDay(first.d)) + lateSaid([first], timed) + "." : first ? dueSaid(due, traded, { span, sector, timed, days }) : (span && span.to <= base ? "No screened name" + of + " with a stated time traded a report " + spanSaid(span) : "No screened name" + of + (span && sessionsBetween(base, span.to) > reach ? " trades a report" : " reports") + timed + " " + (span ? spanSaid(span) : "in the next " + count(days, "session"))) + "." + (eve.length && !timed ? " That session trades " + (eve.length === 1 ? eve[0].t + "'s, out after the close before." : listed(eve.slice(0, 3).map((x) => x.t)) + ", out after the close before.") : then) });
}

const TIDY = [[/^Conference (?:Bd|Board) - /i, ""], [/\bIdx\b/gi, "index"], [/\bAvg\b/gi, "average"], [/\bEst\b/gi, "estimate"]];
export const tidied = (name) => TIDY.reduce((s, [from, to]) => s.replace(from, to), name || "");

const RELEASE = Object.freeze({
  cpi: /\bcpi\b|consumer price/i, pce: /\bpce\b/i, ppi: /\bppi\b|producer price/i, payrolls: /payroll|non-?farm|unemployment|employment situation|jobs report/i, fomc: /fomc|federal reserve|fed (?:funds|rate|interest)|rate decision|beige book/i, gdp: /\bgdp\b|gross domestic/i,
  jobless: /jobless|initial claims/i, retail: /retail sales/i, ism: /\bism\b|\bpmi\b/i, sentiment: /confidence|sentiment/i, housing: /home sales|housing|building permits|home price/i, jolts: /jolts|job openings/i,
});
export const RELEASE_SAID = Object.freeze({ cpi: "consumer price", pce: "PCE", ppi: "producer price", payrolls: "jobs report", fomc: "Fed", gdp: "GDP", jobless: "jobless claims", retail: "retail sales", ism: "ISM", sentiment: "confidence", housing: "housing", jolts: "job openings" });
export const isRelease = (key, r) => Boolean(r) && Object.hasOwn(RELEASE, key) && (r.tag === key || RELEASE[key].test(String(r.event || "")));

const RELEASE_WORDS = new Set(("conference board bd consumer consumers confidence sentiment expectations pce core price prices index indices y m q yoy mom qoq mm yy spending personal income savings durable goods orders order factory new existing pending home homes sales housing starts building permits construction mortgage applications weekly monthly quarterly annual jobless initial continuing claims " +
  "unemployment rate nonfarm non farm payroll payrolls private employment adp jolts job openings jobs report average hourly earnings labor labour costs cost productivity unit participation cpi ppi inflation producer import export trade balance current account gdp gross domestic product deflator final preliminary advance second third revised estimate industrial production capacity utilization manufacturing " +
  "services composite pmi ism sp global markit non ex food energy autos auto and of the to for in fed federal reserve fomc minutes meeting decision interest funds target beige book chair speech speaks testimony press statement treasury budget auction bill bills note notes bond bonds year month day retail wholesale business inventories leading economic economy index credit nfib small optimism michigan university " +
  "richmond philadelphia philly dallas chicago kansas city new york empire state atlanta cleveland national activity case shiller fhfa house oil crude gasoline natural gas distillate stocks rig count baker hughes eia api redbook vehicle vehicles total net long term tic flows capital challenger layoffs cuts bank balance sheet money supply survey outlook").split(" "));
export const releaseSaid = (name) => { const w = String(name || "").toLowerCase().match(/[a-z]+/g) || []; return w.length && w.length <= 9 && w.every((x) => RELEASE_WORDS.has(x)) ? name : "a macro release"; };

const RAW = /^[+\u2212-]?\d{1,7}(?:\.\d{1,4})?(?:%|[KMB])?$/;

export const drugsAhead = (rows, today) => rows.filter((r) => r && r.tgt && dayOf(r.tgt.from) && (dayOf(r.tgt.to) || r.tgt.from) >= today)
  .map((r) => ({ r, by: r.tgt.p === "day" ? r.tgt.from : dayOf(r.tgt.to) || r.tgt.from })).sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : a.r.t < b.r.t ? -1 : 1)).map((x) => x.r);

export const asRaw = (v) => { const t = typeof v === "string" ? v.trim() : ""; return !RAW.test(t) ? null : /^\d{5,}$/.test(t) ? formatFixed(Number(t), { dp: 0, group: true }) : t; };

const touches = (r, span) => { const from = dayOf(r.tgt.from), to = r.tgt.p === "day" ? from : dayOf(r.tgt.to) || from; return from <= span.to && to >= span.from; };

export function reachOf(today, days, when) {
  const span = spanOf(when), end = span ? span.to : addSessions(today, days);
  return end === null ? null : { from: span && span.from > today ? span.from : today, to: end, span };
}

export function macroRows(doc, reach, { now, event = null }) {
  const seen = new Set(), rows = [];
  for (const r of doc.macro && doc.macro.status === "ok" && Array.isArray(doc.macro.rows) ? doc.macro.rows : []) {
    const ms = Date.parse((r && r.at) || ""), day = dayOf(r && r.day), name = tidied(cleanLabel(r && r.event, 60)), period = cleanLabel(r && r.period, 24) || null, key = (r && r.at) + "|" + name + "|" + period;
    if (!day || !name || !Number.isFinite(ms) || ms <= now || day < reach.from || day > reach.to || seen.has(key) || (event && !isRelease(event, r))) continue;
    seen.add(key);
    rows.push({ at: r.at, ms, day, name, period, prev: asRaw(r.prevRaw) });
  }
  return rows.sort((a, b) => (a.ms - b.ms) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export const macroEnd = (doc) => (doc.macro && Array.isArray(doc.macro.rows) ? doc.macro.rows : []).reduce((m, r) => { const d = dayOf(r && r.day); return d && (m === null || d > m) ? d : m; }, null);

export function eventsView(doc, { ticker = "", days = 5, about = null, when = null, event = null } = {}, { today = null, now = null } = {}) {
  if (!doc || typeof doc !== "object" || !dayOf(today) || fin(now) === null) return null;
  const reach = reachOf(today, days, when);
  if (!reach) return null;
  const macro = !ticker && about !== "drug" ? macroRows(doc, reach, { now, event }).slice(0, VIEW.macro) : [], fda = !event && about !== "macro" && doc.fda && doc.fda.status === "ok" && Array.isArray(doc.fda.rows) ? doc.fda.rows : [], alone = Boolean(ticker) || about === "drug", cols = new Map(), later = [], cap = about === "drug" ? VIEW.drugs : VIEW.fda;
  const place = (d, row) => { if (!cols.has(d)) cols.set(d, []); cols.get(d).push(row); };
  if (!reach.span) for (let n = 0, d = today; d && d <= reach.to && n <= days; n++) { cols.set(d, []); d = addSessions(today, n + 1); }
  for (const r of macro) place(r.day, ["macro", r.ms, r.name, r.period, r.prev]);
  let drugs = 0;
  for (const r of alone || reach.span ? drugsAhead(fda, reach.from) : fda) {
    const from = dayOf(r && r.tgt && r.tgt.from);
    if (!from || typeof r.t !== "string" || (ticker && r.t !== ticker) || drugs >= cap || (reach.span && !touches(r, reach))) continue;
    const what = cleanLabel(r.cat, 40) || "Catalyst", drug = cleanLabel(r.drug, 48) || null, exact = r.tgt.p === "day";
    if (exact && from >= reach.from && from <= reach.to) { drugs++; place(from, ["fda", null, r.t, what, drug]); } else if (alone || reach.span) { drugs++; later.push([r.t, what, drug, from, exact ? null : dayOf(r.tgt.to)]); }
  }
  if (!macro.length && !drugs) return null;
  const list = [...cols].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, rows]) => ({ d, rows: rows.sort((x, y) => (x[1] ?? Infinity) - (y[1] ?? Infinity)) })), near = list.some((c) => c.rows.length), first = later[0], due = first && (first[4] ? "by " + shortDay(first[4]) : shortDay(first[3])), next = macro[0];
  return envelope("events", event ? "The next " + RELEASE_SAID[event] + " release" : ticker ? ticker + " drug catalysts" : (about === "drug" ? "Drug dates" : about === "macro" ? "Macro releases" : "Releases and drug dates") + (reach.span ? " " + spanSaid(reach.span) : " ahead"), { at: str(doc.generatedAt), session: dayOf(doc.sessionDate), t: ticker || null, sub: [macro.length ? count(macro.length, "macro release") : null, drugs ? count(drugs, "drug catalyst") : null].filter(Boolean).join(", "), open: alone ? [["FDA", null]] : [["ECON", null], ["FDA", null]], days: list, later, note: macro.length ? "Times are in TRT. Prev is the reading before." : null,
    line: next ? "Next is " + releaseSaid(next.name) + " on " + shortDay(new Date(next.ms + 108e5).toISOString().slice(0, 10)) + (event && next.prev ? ", after " + next.prev + " before." : ".") : alone && !near && first ? "No drug date " + (reach.span ? spanSaid(reach.span) : "in the next " + days + " sessions") + "; " + first[0] + " is next, " + due + "." : count(drugs, "drug catalyst") + (reach.span ? " " + spanSaid(reach.span) : " on the calendar") + (first ? "; " + first[0] + " is first, " + due : "") + "." });
}
