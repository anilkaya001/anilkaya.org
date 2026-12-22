import { formatFixed, formatScaled } from "./flows-display-round.js";
import { calendarDays } from "./flows-quant-time.js";
import { weekdayOf } from "./flows-book-dates.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const FAR_DAYS = 330;

export const usd = (v, plus = false) => formatFixed(v, { dp: 0, prefix: "$", plus, group: true });
export const share = (v, plus = false) => formatFixed(v, { dp: 0, shift: 2, suffix: "%", plus });
export const tailSaid = (v) => (v < -0.0005 ? `${share(-v)} offsets` : share(Math.max(0, v)));

export function wholePercents(shares) {
  const raw = shares.map((v) => (Number.isFinite(v) ? v * 100 : 0)), out = raw.map(Math.floor), sum = raw.reduce((s, v) => s + v, 0);
  if (Math.abs(sum - 100) > 0.5) return raw.map(Math.round);
  raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 100 - out.reduce((s, v) => s + v, 0)).forEach(([, i]) => { out[i]++; });
  return out.map((v) => v || 0);
}

const twoFigures = (a) => { const m = 10 ** Math.max(0, Math.floor(Math.log10(a)) - 1); return Math.round(a / m) * m; };
const stepOf = (a, n) => (a >= 10 ** n ? 10 ** (Math.floor(Math.log10(a)) - n + 1) : 1);
export const drawn = (v, plus = false) => { const m = stepOf(Math.abs(v), 3), r = Math.round(v / m) * m; return Math.abs(r) >= 1e6 ? formatScaled(r, () => 2, "$", plus) : usd(r, plus); };
export function drawnPair(a, b) {
  const apart = Math.abs(a - b), m = Math.min(stepOf(Math.max(Math.abs(a), Math.abs(b)), 3), apart < 1 ? Infinity : stepOf(apart, 2));
  return [a, b].map((v) => usd(Math.round(v / m) * m, true));
}
export const about = (v, plus = false) => { const a = Math.abs(v), r = a >= 10 ? twoFigures(a) : a; return r >= 1e6 ? formatScaled(v < 0 ? -r : r, () => 1, "$", plus) : usd(v < 0 ? -r : r, plus); };

const grain = (a) => (a >= 1e12 ? 1e11 : a >= 1e9 ? 1e8 : a >= 1e6 ? 1e5 : 1);
const spoken = (v) => (Math.abs(v) >= 1e6 ? formatScaled(v, () => 1, "$", true) : usd(v, true));
export function rangeSaid(a, b) {
  const least = Math.min(Math.abs(a), Math.abs(b)), step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, least))) - 1);
  const out = (v, up) => { const s = Math.max(step, grain(Math.abs(v))); return (up ? Math.ceil(v / s - 1e-9) : Math.floor(v / s + 1e-9)) * s; };
  const p = spoken(out(a, a > b)), q = spoken(out(b, b >= a));
  return a === b || p === q ? null : `${p} to ${q}`;
}

export const unitOf = (v) => (Math.abs(v) >= 10 ? 10 ** (Math.floor(Math.log10(Math.abs(v))) - 1) : 1);
export const usdTo = (v, unit, plus = false) => {
  const r = unit > 1 ? Math.round(v / unit) * unit : v;
  return r === 0 && v !== 0 && unit > 1 ? `${v < 0 ? "\u2212" : plus ? "+" : ""}<${usd(unit)}` : usd(r, plus);
};

export const sayDay = (day, asOf) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}${asOf && calendarDays(asOf, day) > FAR_DAYS ? " " + day.slice(0, 4) : ""}`;
export const sayWeekday = (day) => DAYS[weekdayOf(day)];
export const sayChange = ({ on, prior, whole }, asOf) => (!whole ? `since ${sayDay(prior, asOf)}` : on === asOf ? "today" : calendarDays(on, asOf) < 7 ? sayWeekday(on) : sayDay(on, asOf));
export const sayNear = (day, asOf) => { const n = calendarDays(asOf, day); return n > 0 && n < 7 ? sayWeekday(day) : sayDay(day, asOf); };

const strike = (k) => String(Math.round(k * 1e4) / 1e4);
const RIGHT = { C: "call", P: "put" };

export function sayWhat(pos) {
  const o = pos.legs.filter((l) => l.y !== "S"), up = [...new Set(o.map((l) => l.k))].sort((a, b) => a - b).map(strike), right = o.length ? RIGHT[o[0].y] : "", all = up.join("/");
  switch (pos.f) {
    case "shares": return { text: Math.abs(pos.n) === 1 ? "share" : "shares", many: Math.abs(pos.n) !== 1 };
    case "single": return { text: `${all} ${right}${Math.abs(pos.n) === 1 ? "" : "s"}`, many: Math.abs(pos.n) !== 1 };
    case "vertical": return { text: `${(right === "put" ? up.slice().reverse() : up).join("/")} ${right} spread`, many: false, brief: `${right} spread` };
    case "butterfly": case "condor": return { text: `${all} ${right} ${pos.f}`, many: false, brief: `${right} ${pos.f}` };
    case "calendar": return { text: `${all} ${right} calendar`, many: false, brief: `${right} calendar` };
    case "diagonal": return { text: `${o.map((l) => strike(l.k)).join("/")} ${right} diagonal`, many: false, brief: `${right} diagonal` };
    case "ratio": return { text: `${all} ${Math.abs(o[0].q)}x${Math.abs(o[1].q)} ${right} ratio`, many: false, brief: `${right} ratio` };
    case "custom": return { text: `${pos.legs.length} legs`, many: true };
    default: return { text: `${all} ${pos.f}`, many: false, brief: pos.f };
  }
}

export const sayWhen = (pos, asOf) => [...new Set(pos.legs.filter((l) => l.y !== "S").map((l) => l.x))].sort().map((d) => sayDay(d, asOf)).join("/");
export const sayLegs = (pos) => pos.legs.map((l) => `${l.q < 0 ? "\u2212" : "+"}${Math.abs(l.q) === 1 ? "" : Math.abs(l.q) + " "}${l.y === "S" ? "shares" : strike(l.k) + " " + RIGHT[l.y]}`).join("  ");

const count = (n) => formatFixed(Math.abs(n), { dp: Number.isInteger(n) ? 0 : 2, group: true });
const COMBOS = new Set(["iron condor", "iron butterfly"]);

export function sayPosition(pos, asOf) {
  const { text } = sayWhat(pos), when = sayWhen(pos, asOf), lead = COMBOS.has(pos.f) ? "" : pos.n < 0 ? "Short " : "Long ";
  return `${lead}${count(pos.n)} ${pos.t} ${when ? when + " " : ""}${text}`;
}

export function sayCost(cost) {
  if (cost === null) return "no entry price";
  return cost > 0 ? `paid ${usd(cost)}` : cost < 0 ? `took in ${usd(-cost)}` : "at no cost";
}

export const DATE_WORDS = Object.freeze({
  nodate: () => "No such date.",
  past: (r, asOf) => `${sayDay(r.date, asOf)} has passed.`,
  weekday: (r, asOf) => `${sayDay(r.date, asOf)} is a ${sayWeekday(r.date)}.`,
  closed: (r, asOf) => `The market is closed on ${sayDay(r.date, asOf)}.`,
  listed: (r, asOf) => `${sayDay(r.date, asOf)} is not a listed expiry.`,
  same: () => "Both dates are one expiry.",
});
export const sayDate = (r, asOf) => DATE_WORDS[r.code](r, asOf);
export const sayTook = (days, asOf) => `Took ${days.map((d) => sayDay(d, asOf)).join(" and ")}, the nearest listed expiry.`;

export const IDLE_WORDS = Object.freeze({
  card: "No stored prices for this name.",
  expired: "Expired.",
  vol: "No stored volatility for this name.",
});
export const IDLE_SHORT = Object.freeze({ card: "no stored prices", expired: "expired", vol: "no volatility" });
export const NOTE_WORDS = Object.freeze({
  short: (n) => `${n.t} has ${n.n} daily returns; the market fills the rest.`,
  prior: (n) => `${n.t} uses the site's standard volatility decay.`,
  report: (n) => `${n.t} reports inside the month with no past sizes stored.`,
  still: (n) => `${n.t} volatility is held still; no co-movement is stored.`,
  old: (n) => `${n.t} stands at its ${sayDay(n.day)} close; the last run did not read it.`,
  law: (n) => `${n.t} has no stored volatility; its own history stands in.`,
});
export const MARK_WORDS = Object.freeze({
  outside: "Strike outside the quoted range.",
  one: "One volatility for this expiry; its curve is withheld.",
  between: "Volatility read between two stored expiries.",
  far: "One stored volatility this far out; the nearest curve lends its shape.",
  beyond: "Past the stored expiries; the last volatility is carried on.",
  none: "No stored volatility.",
});
export const HOLD_WORDS = Object.freeze({ legs: "A book holds 200 legs.", names: "A book holds 40 names.", position: "That position could not be kept.", name: "A book needs a name.", taken: "Another book has that name.", books: "Five books at most.", full: "The account copy is full.", moved: "It changed in another tab. Look again." });

export const MEASURE_WORDS = Object.freeze({
  history: Object.freeze({ label: "Own history", said: "Model-implied", from: "the names' own past days at today's volatility" }),
  options: Object.freeze({ label: "Option prices", said: "Market-implied", many: "Market-implied for each name, past correlation", from: "the same days, fitted to option prices" }),
});
export const lawSaid = (measure, names) => (MEASURE_WORDS[measure].many && names > 1 ? MEASURE_WORDS[measure].many : MEASURE_WORDS[measure].said);

const money2 = (v) => formatScaled(v, (n) => (n >= 1e4 ? 0 : 2), "$");
export const WATCH_WORDS = Object.freeze({
  today: Object.freeze({ short: (w) => (w.short && w.pays > 0 ? "expires today, in the money" : "expires today"), long: (w) => (w.pays > 0 ? `Expires at today's close. It pays ${money2(w.pays)} a share at this price.` : "Expires at today's close. It pays nothing at this price.") }),
  ex: Object.freeze({
    short: (w, asOf) => (w.by ? `may be assigned ${sayDay(w.by, asOf)}` : `ex-date about ${sayDay(w.day, asOf)}`),
    long: (w, asOf) => (w.by ? `In the money over the ${sayDay(w.day, asOf)} ex-date. Its holder may take the shares on ${sayDay(w.by, asOf)}.` : `In the money, with an ex-date estimated ${sayDay(w.day, asOf)} to ${sayDay(w.to, asOf)}. It may be assigned the day before.`),
  }),
  deep: Object.freeze({ short: () => "may be assigned any day", long: () => "Worth no more than exercising it pays. It may be assigned any day." }),
});
export const watchFirst = (list) => ["today", "ex", "deep"].map((k) => (list || []).find((w) => w.kind === k)).find(Boolean) || null;

const part = (text, tone) => (tone ? { text, tone } : { text });
const lossTone = (v) => (v > 0 ? "down" : v < 0 ? "up" : undefined);
const sum = (v) => part(about(Math.abs(v)), lossTone(v));

const OFTEN = 0.075, LEADS = 0.5, LEADS_BY = 1.25;
export function answerOf({ measure, loss, often = 0.05, day, asOf, parts }) {
  const said = part(MEASURE_WORDS[measure].said, measure === "options" ? "ice" : undefined), on = sayNear(day, asOf), out = [];
  if (loss > 0 && often > OFTEN) out.push([said, part(": down "), sum(loss), part(` on ${on}, ${share(often)} of the time.`)]);
  else if (loss > 0) out.push([said, part(": down more than "), sum(loss), part(` on ${on}, one time in twenty.`)]);
  else out.push([said, part(": up at least "), sum(loss), part(` on ${on}, nineteen times in twenty.`)]);
  const own = (parts || []).filter((p) => p.share !== null).sort((a, b) => b.share - a.share), top = own[0], low = own[own.length - 1];
  if (own.length < 2 || !(top.share > 0)) return out;
  if (own.length > 2 && top.share < LEADS && top.share < LEADS_BY * own[1].share) { out.push([part(`No position carries more than ${share(Math.ceil(top.share * 100 - 1e-9) / 100)} of it.`)]); return out; }
  const verb = (p, many, one) => (p.many ? many : one);
  if (top.share > 1 && low.share < 0) out.push([part(`${top.t} ${top.what} ${verb(top, "carry", "carries")} more than all of it; ${low.t} ${low.what} ${verb(low, "offset", "offsets")}.`)]);
  else out.push([part(`${top.t} ${top.what} ${verb(top, "carry", "carries")} `), part(share(Math.min(1, top.share))), part(" of it.")]);
  return out;
}
export function answersOf(o) {
  const full = answerOf(o), brief = answerOf({ ...o, parts: (o.parts || []).map((p) => ({ ...p, what: p.brief || p.what })) });
  return [full, brief, full.slice(0, 1)];
}
export function triedOf({ loss, was, day, asOf }) {
  const on = sayNear(day, asOf), amount = (v) => (v > 0 ? sum(v) : part(`a gain of ${about(-v)}`, lossTone(v)));
  return loss > 0 ? [[part("With it: down more than "), sum(loss), part(` on ${on}, one time in twenty.`)], [part("Without it: "), amount(was), part(".")]] : [[part("With it: up at least "), sum(loss), part(` on ${on}, nineteen times in twenty.`)], [part("Without it: "), amount(was), part(".")]];
}
export const plain = (sentences) => sentences.map((s) => s.map((p) => p.text).join("")).join(" ");

const pct = (p, tiny) => formatFixed(p, { dp: tiny ? 1 : 0, shift: 2, suffix: "%" });

export function chanceSaid({ measure, below, above, range = null, some = null, amount, day, asOf }) {
  const down = below <= above, p = down ? below : above, tiny = p > 0 && p < 0.0095, ends = range ? (down ? range : [1 - range[1], 1 - range[0]]) : null;
  return {
    chance: pct(p, tiny), range: ends && pct(ends[0], tiny) !== pct(ends[1], tiny) ? `${formatFixed(ends[0], { dp: tiny ? 1 : 0, shift: 2 })} to ${pct(ends[1], tiny)}` : null,
    words: `${down ? "below" : "above"} ${usd(amount, true)} on ${sayDay(day, asOf)}`, some: some === null ? null : `${pct(Math.max(p, some), tiny)} at some close until then`, said: MEASURE_WORDS[measure].said, down,
  };
}

export function usualOut(n, p = 0.05, side = 0.025) {
  let term = (1 - p) ** n, sum = term, lo = null;
  for (let k = 0; k <= n; k++) {
    if (lo === null && sum > side) lo = k;
    if (sum >= 1 - side) return [lo, k];
    term *= (n - k) / (k + 1) * p / (1 - p); sum += term;
  }
  return [lo || 0, n];
}
export const otherSaid = (measure, es) => `${MEASURE_WORDS[measure].label}: ${drawn(-es, true)}`;
export const recordSaid = (r) => (r ? `${r.out} of the last ${r.days} days fell outside the 1-in-20 line. ${usualOut(r.days).join(" to ")} is usual.` : r === null ? "Too few past days to check the 1-in-20 line." : "Checking the 1-in-20 line on past days.");

export const closeSaid = (q) => (!q || q.close === null ? null : q.close > 0 ? `Closing there brings ${usd(q.close)}, ${usd(q.spread)} under the middle.` : q.close < 0 ? `Closing there costs ${usd(-q.close)}, ${usd(q.spread)} over the middle.` : "Closing there brings nothing.");

export const EVENT_WORDS = Object.freeze({ expiry: "expiry", report: "report", ex: "ex-dividend" });
const NEXT_WORDS = Object.freeze({ expiry: "expiry", report: "report", ex: "ex-date" });
export const isGuess = (e) => e.sure === false && e.kind !== "expiry";
export const sayNext = (e, asOf) => `${sayDay(e.day, asOf)} ${NEXT_WORDS[e.kind]}${isGuess(e) ? ", est." : ""}`;
export const SAME_RANGE = "Every redraw says the same.";
export const RANGE_ENDS = "The range knows only this past. The next can be worse.";

export const NO_LIMIT = "No limit";
const mostOf = (v, away) => (v === null ? NO_LIMIT : v * away < 0.5 ? "Nothing" : `At most ${usd(v, true)}`);
export function endsSaid(e) {
  if (!e) return null;
  const { least, most } = e, sure = (v, away) => (v !== null && v * away >= 0.5 ? `at least ${usd(Math.abs(v))}` : null);
  return { lose: mostOf(least, -1), make: mostOf(most, 1), risk: least === null || least <= -0.5, gain: most === null || most >= 0.5, kept: sure(least, 1), lost: sure(most, -1) };
}

export function datesAhead({ rows, events, days }) {
  const by = new Map(), last = days[days.length - 1];
  const put = (day, kind, t, sure, guess) => { const k = `${day} ${kind} ${guess}`, had = by.get(k); if (!had) by.set(k, { day, kind, sure, names: [t] }); else if (!had.names.includes(t)) had.names.push(t); };
  for (const r of rows) for (const l of r.legs) if (l.y !== "S" && l.x > last) put(l.x, "expiry", r.t, true, false);
  for (const e of events) put(e.kind === "report" ? e.said : e.day, e.kind, e.t, e.sure, isGuess(e));
  return [...by.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

export const sayEvent = (e) => `${e.t} ${EVENT_WORDS[e.kind]}`;
