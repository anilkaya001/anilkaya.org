import { median, quantileSorted } from "./flows-stats.js";
import { compactDp, formatFixed, formatScaled, wholePercent } from "./flows-display-round.js";
import { clock } from "./flows-time.js";
import { ahead, nextSession, sessionsBetween } from "./flows-calendar.js";
import { sessionClose, sessionOpen } from "./flows-freshness.js";
import { fnv1a32 } from "./flows-rng.js";
import { MARKET_YEAR, placeAt, rungsOf, sinceAt, volFit } from "./flows-market-year.js";
import { carriedBy } from "./flows-market-deal.js";
import { ordinal } from "./flows-reading-brief.js";
import { DAY_STORY, aheadRead, breadthRead, daySaid, indexRead, stocksOf, tideRead, weekdaySaid } from "./flows-day-story.js";

export const MARKET = Object.freeze({
  v: 1, capBytes: 36000,
  ledger: 60, place: 20, shed: 10,
  returnsMin: DAY_STORY.returnsMin, curve: 41,
  month: 21, monthMin: 15,
  sectorStocks: DAY_STORY.sectorStocks, sectorMove: 0.0025, sectorLean: 0.03, sectorPart: 0.1,
  flaggedMin: 40, groupMin: 5, groupSide: 0.8, farCap: 1e10,
  expiryShare: 0.1, expiryAhead: 10, reportCap: 1e10, turnBand: 1, turnMin: 60,
  fundLag: 3, fundSums: 120, yieldLag: 1, ratesMin: 40, gammaHeld: 0.25,
});

export const MARKET_KINDS = Object.freeze(["index", "breadth", "funds", "tide", "vol", "dealers", "sectors", "flagged", "groups", "boards", "rates", "calendar"]);

export const MARKET_TITLES = Object.freeze({
  index: "The index", breadth: "Breadth", funds: "Fund money", tide: "Option premium", vol: "Implied volatility", dealers: "Dealer gamma", sectors: "Sectors",
  flagged: "Flagged windows", groups: "Groups", boards: "Boards", rates: "Rates, dollar and crude", calendar: "Calendar",
});

export const GAMMA_FACTS = Object.freeze(["dealers.spyGamma", "dealers.qqqGamma", "dealers.spyBefore", "dealers.qqqBefore", "dealers.spyFlip", "dealers.qqqFlip", "dealers.spyGap", "dealers.qqqGap", "dealers.trade"]);
export const MARKET_DEALER_NOTE = "Dealer figures follow the feed's convention: dealers long calls, short puts.";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const FUNDS = Object.freeze({ SPY: "spy", QQQ: "qqq", IWM: "iwm" });
const FUND_SAID = Object.freeze({ SPY: "the S&P 500 fund", QQQ: "the Nasdaq 100 fund", IWM: "the small-company fund" });

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const whole = (v) => Number.isSafeInteger(v);
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const six = (v) => (v === null ? null : Math.abs(v) >= 1e6 ? Math.round(v) : Math.round(v * 1e6) / 1e6);
const wayOf = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const isDay = (d) => typeof d === "string" && DAY.test(d) && Number.isFinite(Date.parse(d + "T00:00:00Z"));
export const dayOnSaid = (d) => (isDay(d) ? weekdaySaid(d) + ", " + daySaid(d) : null);

export const SAY = Object.freeze({
  move: (v) => formatFixed(100 * v, { dp: 1, suffix: "%", plus: true }),
  share: (v) => formatFixed(100 * v, { dp: 0, suffix: "%" }),
  times: (v) => formatFixed(v, { dp: 1, suffix: "x" }),
  points: (v) => formatFixed(v, { dp: 1, suffix: " points", plus: true }),
  gap: (v) => formatFixed(v, { dp: 1, suffix: " points" }),
  level: (v) => formatFixed(100 * v, { dp: 1, suffix: "%" }),
  yield: (v) => formatFixed(100 * v, { dp: 2, suffix: "%" }),
  bp: (v) => formatFixed(v, { dp: 0, suffix: " bp", plus: true }),
  usd: (v) => formatScaled(v, compactDp, "$", true),
  money: (v) => formatScaled(v, compactDp, "$"),
  price: (v) => formatFixed(v, { dp: 2, prefix: "$", group: true }),
  usual: (v) => formatFixed(v, { dp: 1, suffix: " usual days", plus: true }),
  pctile: (v) => ordinal(wholePercent(v)) + " percentile",
  count: (v) => formatFixed(v, { dp: 0, group: true }),
  sessions: (v) => formatFixed(v, { dp: 0 }) + (v === 1 ? " session" : " sessions"),
  places: (v) => formatFixed(v, { dp: 0 }) + (v === 1 ? " place" : " places"),
  priced: (v) => "\u00b1" + formatFixed(100 * v, { dp: 1, suffix: "%" }),
  name: (v) => v,
  text: (v) => v,
});

const LEDGER = Object.freeze({ slope: 100, premium: 100, corr: 1000, flag5: 1000, flag1: 1000, flagDay: 1000, spyGap: 100, qqqGap: 100, spyGamma: 1e-7, qqqGamma: 1e-7 });

function ledgerOf(prior, session) {
  const h = obj(obj(prior).hist), days = list(h.d), keep = [];
  days.forEach((d, i) => { if (isDay(d) && d < session) keep.push(i); });
  const at = keep.slice(-MARKET.ledger), cols = {};
  for (const key of Object.keys(LEDGER)) cols[key] = at.map((i) => (whole(list(h[key])[i]) ? h[key][i] : null));
  return { d: at.map((i) => days[i]), cols };
}

export function placeOf(values, v) {
  const seen = list(values).filter(finite);
  if (seen.length < MARKET.place || !finite(v)) return null;
  const below = seen.filter((x) => x < v).length + seen.filter((x) => x === v).length / 2;
  return { p: Math.round((1000 * below) / seen.length) / 1000, n: seen.length };
}

const placeSaid = (at, what = " of the past " + at.n + " sessions") => (at.p >= 0.5 ? "higher than on " + SAY.share(at.p) : "lower than on " + SAY.share(1 - at.p)) + what;
export const curveOf = (values, scale, n = MARKET.curve) => { const xs = [...values].sort((a, b) => a - b); return Array.from({ length: n }, (_, i) => Math.round(scale * quantileSorted(xs, i / (n - 1)))); };
const notes = (...parts) => parts.filter(Boolean).join("; ") || null;

export function factRecorder(hist = null, led = {}) {
  const facts = [], withheld = [], seen = new Set();
  const hold = (k, reason) => { if (!seen.has(k)) { seen.add(k); withheld.push({ k, reason }); } return null; };
  return {
    facts, withheld, hold,
    put(k, label, v, unit, o = {}) {
      if (seen.has(k)) return null;
      const num = typeof v === "number";
      if (num ? !Number.isFinite(v) : typeof v !== "string" || !v) return hold(k, o.why || "the feed gave no value");
      let grade = o.grade ?? 2, note = o.note || null, place = num && o.place ? o.place : null;
      if (place) { grade = o.grade ?? 3; note = notes(note, placeSaid(place)); }
      if (num && o.led) {
        const scaled = Math.round(v * LEDGER[o.led]);
        led[o.led] = scaled;
        place = hist ? placeOf(hist.cols[o.led], scaled) : null;
        if (place) { grade = 3; note = notes(note, placeSaid(place)); }
      }
      grade = Math.min(o.cap ?? 3, grade);
      seen.add(k);
      const fact = { k, label, v: num ? six(v) : v, unit, display: o.display ?? SAY[unit](v), grade, note };
      if (o.ref) fact.ref = o.ref;
      if (o.day) fact.day = o.day;
      if (place) fact.place = place;
      facts.push(fact);
      return fact;
    },
  };
}

export function packet(kind, rec, session, o = {}) {
  const usable = rec.facts.some((f) => f.grade >= 2);
  const status = !rec.facts.length ? "withheld" : rec.withheld.length ? "partial" : "ok", reason = rec.facts.length ? null : obj(rec.withheld[0]).reason || "the feed gave no value";
  return { id: kind, kind, title: MARKET_TITLES[kind], status, session, asOf: o.asOf || null, usable, facts: rec.facts, withheld: rec.withheld, ...(reason ? { reason } : {}) };
}

export const gone = (kind, reason, session = null) => ({ id: kind, kind, title: MARKET_TITLES[kind], status: "withheld", session, asOf: null, usable: false, facts: [], withheld: [], reason });

const lateReason = (what, day, session) => (isDay(day) && day !== session ? what + " in the store are from " + dayOnSaid(day) : what + " did not arrive for this session");

export function usualOf(returns) {
  if (returns.length < MARKET.returnsMin) return null;
  const mid = median(returns), u = 1.4826 * median(returns.map((r) => Math.abs(r - mid)));
  return u > 0 ? u : null;
}

export function closesOf(card, session) {
  const out = new Map();
  for (const r of list(obj(obj(obj(card).panels).context).candles)) if (Array.isArray(r) && isDay(r[0]) && r[0] <= session && r[4] > 0) out.set(r[0], r[4]);
  return [...out].map(([d, c]) => ({ d, c })).sort((a, b) => byName(a.d, b.d));
}

export function stepsOf(closes) {
  const out = [];
  for (let i = 1; i < closes.length; i++) if (nextSession(closes[i - 1].d) === closes[i].d) out.push({ d: closes[i].d, r: Math.log(closes[i].c / closes[i - 1].c) });
  return out;
}

export function dayOf(closes, session) {
  const steps = stepsOf(closes), last = steps[steps.length - 1];
  if (!last || last.d !== session) return null;
  const before = steps.slice(0, -1).map((s) => s.r), usual = usualOf(before);
  return usual === null ? null : { move: Math.expm1(last.r), usual, times: Math.abs(last.r) / usual, month: monthOf(before, last.r), n: before.length, close: closes[closes.length - 1].c, before: closes[closes.length - 2].c, steps };
}

export function monthUsual(returns) {
  const late = returns.slice(-MARKET.month);
  if (late.length < MARKET.monthMin) return null;
  const mid = median(late), usual = 1.4826 * median(late.map((x) => Math.abs(x - mid)));
  return usual > 0 ? usual : null;
}

export const monthOf = (before, r) => { const usual = monthUsual(before); return usual === null ? null : Math.abs(r) / usual; };

const INDEX = "Nasdaq 100", INDEX_FROM = "Nasdaq 100, read from its fund QQQ";
export const indexLabel = (tide) => (obj(obj(tide).index).symbol === "QQQ" ? INDEX_FROM : INDEX);

function indexPacket(ctx) {
  const { inp, session, art, base } = ctx, rec = ctx.rec(), nd = indexRead(inp.tide, session), days = {};
  if (nd) {
    const usual = Math.abs(Math.log(1 + nd.move)) / nd.ratio, late = indexSteps(inp.tide, session), month = monthOf(late.slice(0, -1).map((x) => x.r), Math.log(1 + nd.move)), label = indexLabel(inp.tide);
    rec.put("day", label, nd.move, "move", { grade: 3, note: finite(usual) ? "its usual day is " + SAY.level(usual) : null });
    rec.put("times", "The " + nd.label + "'s move over a usual day of its year", nd.ratio, "times", { grade: 3, ref: 1, note: "a usual day is one robust standard deviation of the year" });
    if (month !== null) rec.put("month", "The " + nd.label + "'s move over a usual day of its past month", month, "times", { grade: 3, ref: 1 });
    if (nd.since) rec.put("since", "The " + nd.label + ", when it last moved this far", nd.since, "text", { grade: 3 });
    ctx.day = nd.move;
  } else rec.hold("day", lateReason("the index's closes", obj(inp.tide).sessionDate, session));
  for (const [t, card] of [["SPY", inp.spy], ["QQQ", inp.qqq], ["IWM", inp.iwm]]) {
    const d = dayOf(closesOf(card, session), session);
    if (!d) continue;
    days[t] = d;
    base[t] = { c: d.close, u: six(usualOf(d.steps.map((s) => s.r))), m: six(monthUsual(d.steps.map((s) => s.r))) };
  }
  for (const [t, key] of [["SPY", "spy"], ["IWM", "small"]]) {
    const d = days[t];
    if (!d) { rec.hold(key + "Day", t + "'s closes did not arrive for this session"); continue; }
    rec.put(key + "Day", t + ", " + FUND_SAID[t], d.move, "move", { grade: 3, note: "its usual day is " + SAY.level(d.usual) });
    rec.put(key + "Times", t + "'s move over a usual day of its year", d.times, "times", { grade: 3, ref: 1 });
    if (d.month !== null) rec.put(key + "Month", t + "'s move over a usual day of its past month", d.month, "times", { grade: 3, ref: 1 });
  }
  if (days.SPY && days.IWM) {
    const large = new Map(days.SPY.steps.map((s) => [s.d, s.r])), gaps = days.IWM.steps.filter((s) => large.has(s.d)).map((s) => s.r - large.get(s.d));
    const usual = usualOf(gaps.slice(0, -1)), gap = 100 * (days.IWM.move - days.SPY.move);
    if (usual !== null) {
      rec.put("sizeGap", "Small companies' day less large companies'", gap, "points", { grade: 3, note: "the usual gap is " + formatFixed(100 * usual, { dp: 1 }) + " points" });
      rec.put("sizeTimes", "The small-company gap over its usual size", Math.abs(gaps[gaps.length - 1]) / usual, "times", { grade: 3, ref: 1 });
      base.size = six(usual);
    }
  }
  const year = yearMoves(inp.tide, session);
  if (nd && year.length) art.index = { label: nd.label, bp: year };
  ctx.days = days;
  return packet("index", rec, session, { asOf: obj(inp.tide).generatedAt });
}

export function indexSteps(tide, session) {
  const t = obj(tide), cols = list(t.cols), d = cols.indexOf("d"), c = cols.indexOf("close");
  if (d < 0 || c < 0) return [];
  return stepsOf(list(t.days).filter((r) => Array.isArray(r) && isDay(r[d]) && r[d] <= session && r[c] > 0).map((r) => ({ d: r[d], c: r[c] })).sort((a, b) => byName(a.d, b.d)));
}

const yearMoves = (tide, session) => indexSteps(tide, session).map((s) => Math.round(1e4 * Math.expm1(s.r)));

const sinceWords = (hit, what) => (hit === null ? null : hit.day !== null ? (hit.sessions >= MARKET_YEAR.sinceMin ? what + " since " + daySaid(hit.day) : null) : hit.sessions >= MARKET_YEAR.yearMin ? what + " in a year" : null);

function breadthPacket(ctx) {
  const { inp, session, art, stocks, year } = ctx, rec = ctx.rec(), b = breadthRead(stocks);
  if (!b) return gone("breadth", lateReason("the names' day changes", obj(inp.universe).sessionDate, session));
  const equal = sum(stocks, (s) => s.chg) / stocks.length, carried = carriedBy(stocks, "market|" + session), up = year ? placeAt(year.up) : null, half = "half is even";
  rec.put("up", "Share of " + b.n + " stocks that rose", b.up, "share", { ref: 0.5, place: up, note: half });
  rec.put("down", "Share of " + b.n + " stocks that fell", b.down, "share", { ref: 0.5, place: up ? { p: Math.round(1000 * (1 - up.p)) / 1000, n: up.n } : null, note: half });
  if (up) {
    const most = b.up >= b.down, side = most ? up.p : 1 - up.p, since = sinceWords(sinceAt(most ? year.up : year.down, year.days, 1), "the most");
    if (side >= 0.5) rec.put("wider", "Past sessions on which fewer stocks " + (most ? "rose" : "fell"), side, "share", { grade: 3, ref: 0.5, note: "over " + up.n + " sessions of " + year.names + " stocks" });
    if (since) rec.put("since", "When as many stocks last " + (most ? "rose" : "fell"), since, "text", { grade: 3 });
  }
  rec.put("equal", "The average stock, every name counted the same", equal, "move", { place: year ? placeAt(year.equal) : null });
  if (carried) {
    const rose = carried.way > 0, gained = rose ? "gained" : "lost", side = rose ? "gain" : "loss", chance = carried.chance, grade = chance ? 2 : 1;
    rec.put("cap", "The average stock, weighted by market value", carried.day, "move", { note: "the average stock moved " + SAY.move(equal) });
    rec.put("gap", "Value-weighted day less the average stock's", 100 * (carried.day - equal), "points", {});
    rec.put("five", "Share of the value " + gained + " that five names made", carried.five, "share", { grade, ref: chance ? chance.five.mid : carried.fiveCap, note: chance ? "above " + SAY.share(chance.five.p) + " of " + chance.five.n + " random deals of the day" : "they hold " + SAY.share(carried.fiveCap) + " of the value" });
    rec.put("fiveCap", "Market value held by those five names", carried.fiveCap, "share", { grade: 1 });
    rec.put("lead", "The name that made the most of the " + side, carried.lead.t, "name", {});
    rec.put("leadShare", carried.lead.t + "'s share of the value " + gained, carried.lead.share, "share", { grade, ref: chance ? chance.lead.mid : carried.lead.cap, note: chance ? "above the first name in " + SAY.share(chance.lead.p) + " of " + chance.lead.n + " random deals" : "it holds " + SAY.share(carried.lead.cap) + " of the value" });
    rec.put("leadDay", carried.lead.t + "'s day", carried.lead.day, "move", {});
    if (chance) {
      const dealt = "with the day's moves dealt at random among the same names";
      rec.put("fiveChance", "What five names make " + dealt, chance.five.mid, "share", { note: "the middle of " + chance.five.n + " deals" });
      rec.put("leadChance", "What the first name makes " + dealt, chance.lead.mid, "share", { note: "the middle of " + chance.lead.n + " deals" });
      rec.put("fivePlace", "Random deals in which five names made less", chance.five.p, "share", { ref: 0.5 });
      rec.put("leadPlace", "Random deals in which the first name made less", chance.lead.p, "share", { ref: 0.5 });
    }
  }
  art.breadth = { n: b.n, up: six(b.up), bp: curveOf(stocks.map((s) => s.chg), 1e4), ...(up ? { year: rungsOf(year.up) } : {}) };
  if (carried) art.five = { way: carried.way, five: six(carried.five), cap: six(carried.fiveCap), ...(carried.chance ? { mid: Math.round(1000 * carried.chance.five.mid) / 1000 } : {}), rows: carried.names };
  return packet("breadth", rec, session, { asOf: obj(inp.universe).generatedAt });
}

export function fundRows(regime, session) {
  const by = obj(obj(obj(regime).fundFlows).byEtf);
  return Object.keys(FUNDS).flatMap((t) => {
    const r = obj(by[t]), lag = r.status === "ok" && isDay(r.date) && r.date <= session ? sessionsBetween(r.date, session) : null;
    if (lag === null) return [];
    const sum = finite(r.cum20Usd) ? r.cum20Usd : null, n = whole(r.n) ? r.n : 0;
    return [{ t, day: r.date, lag, last: finite(r.changeUsd) ? r.changeUsd : null, sum, place: sum !== null && finite(r.below20) && r.below20 >= 0 && r.below20 <= 1 && n >= MARKET.fundSums ? r.below20 : null, n, over: whole(r.window) ? r.window : 20 }];
  });
}

function fundsPacket(ctx) {
  const { inp, session, art } = ctx, rec = ctx.rec(), all = fundRows(inp.regime, session), rows = all.filter((r) => r.lag <= MARKET.fundLag), latest = (xs) => xs.map((r) => r.day).sort().pop() || null, day = latest(rows);
  if (!rows.length) return gone("funds", all.length ? "the feed's fund shares stop at " + dayOnSaid(latest(all)) : "the feed gave no fund shares", latest(all));
  for (const r of rows) {
    const k = FUNDS[r.t], own = r.day === day ? null : r.day, over = "over " + r.over + " sessions", grade = r.lag ? 2 : 3;
    if (r.last === null) rec.hold(k + "Day", r.t + ": the feed gave no change in shares"); else rec.put(k + "Day", r.t + " shares created or redeemed on the last day reported", r.last, "usd", { grade: 1, day: own, note: "below zero is redeemed" });
    if (r.sum === null) { rec.hold(k + "Sum", r.t + ": the feed gave no sum " + over); continue; }
    rec.put(k + "Sum", r.t + " shares created or redeemed " + over, r.sum, "usd", { grade: r.place === null ? 1 : grade, day: own, note: "below zero is redeemed" });
    rec.put(k + "To", "The last day of " + r.t + "'s four weeks", weekdaySaid(r.day), "text", { grade, day: own });
    if (r.place === null) rec.hold(k + "Place", r.t + ": fewer than " + MARKET.fundSums + " earlier sums to place it among");
    else rec.put(k + "Place", r.t + "'s fund money " + over + ", among its own year's", r.place, "pctile", { grade, ref: 0.5, day: own, note: "over " + r.n + " overlapping sums" });
  }
  if (rows.some((r) => r.sum !== null)) art.funds = rows.map((r) => [r.t, r.place === null ? null : Math.round(1000 * r.place), r.sum === null ? null : Math.round(r.sum / 1e6)]);
  return packet("funds", rec, day, { asOf: obj(inp.regime).generatedAt });
}

function pathOf(pulse, session) {
  const p = obj(pulse), t = obj(p.tide);
  if ((t.date || p.sessionDate) !== session) return [];
  const open = Number(sessionOpen(session));
  return list(t.points).filter((x) => x && finite(x.callPrem) && finite(x.putPrem) && Number.isFinite(Date.parse(x.t))).map((x) => ({ at: Date.parse(x.t), net: x.callPrem - x.putPrem }))
    .filter((x) => x.at >= open).sort((a, b) => a.at - b.at);
}

export function pathFacts(rec, path, net, grade = 2, year = []) {
  if (path.length < 12) { rec.hold("low", "the session's premium path did not arrive"); return null; }
  const low = path.reduce((a, b) => (b.net < a.net ? b : a)), high = path.reduce((a, b) => (b.net > a.net ? b : a));
  if (!(high.net > low.net)) return null;
  const place = Math.max(0, Math.min(1, (net - low.net) / (high.net - low.net)));
  rec.put("low", "Net premium at its session low", low.net, "usd", { grade });
  rec.put("lowAt", "When net premium was lowest", clock(low.at), "text", { grade });
  rec.put("high", "Net premium at its session high", high.net, "usd", { grade });
  rec.put("highAt", "When net premium was highest", clock(high.at), "text", { grade });
  rec.put("range", "Net premium's place in its session range", place, "share", { grade, ref: 0.5, note: "0% is the low, 100% the high" });
  const middle = year.length >= MARKET.returnsMin ? median(year.map(Math.abs)) : null, run = place < 0.5 ? net - high.net : net - low.net;
  if (middle > 0) rec.put("run", "Net premium's run from its session " + (place < 0.5 ? "high" : "low"), run, "usd", { grade, note: "a middling close is " + SAY.money(middle) + " either way" });
  if (middle > 0) rec.put("runTimes", "Net premium's run over a middling close", Math.abs(run) / middle, "times", { grade, ref: 1 });
  return { low, high, place };
}

export const thin = (path, most) => { const step = Math.max(1, Math.ceil(path.length / most)); return path.filter((_, i) => i % step === 0 || i === path.length - 1); };

function tidePacket(ctx) {
  const { inp, session, art } = ctx, rec = ctx.rec(), index = indexRead(inp.tide, session), t = tideRead(inp.tide, session, index);
  if (!t) return gone("tide", lateReason("the premium ledger's days", obj(inp.tide).sessionDate, session));
  const cols = list(obj(inp.tide).cols), d = cols.indexOf("d"), k = cols.indexOf("net");
  const year = list(obj(inp.tide).days).filter((r) => Array.isArray(r) && isDay(r[d]) && r[d] <= session && finite(r[k])).sort((a, b) => byName(a[d], b[d]));
  const n = year.length - 1, placed = t.below >= 0.5 ? "higher than on " + SAY.share(t.below) : "lower than on " + SAY.share(1 - t.below);
  rec.put("net", "Net option premium: calls less puts, by side of the quote", t.net, "usd", { grade: 3, note: placed + " of the past " + n + " sessions" });
  rec.put("year", "Net option premium against its past year", t.below, "pctile", { grade: 3, ref: 0.5, note: "over " + n + " sessions" });
  if (t.since) rec.put("since", "When net premium was last this far out", t.since, "text", { grade: 3 });
  const size = year.slice(0, -1).filter((r) => Math.abs(r[k]) < Math.abs(t.net)).length / n;
  rec.put("size", "Past sessions whose net premium was smaller, either way", size, "share", { grade: 3, ref: DAY_STORY.tideWeight, note: "over " + n + " sessions" });
  if (t.agree !== null) rec.put("agree", "Days net premium and the index had the same sign", t.agree, "share", { grade: 3, ref: 0.5, note: "over the past year, close to close" });
  const path = pathOf(inp.pulse, session);
  pathFacts(rec, path, t.net, 2, year.slice(0, -1).map((r) => r[k]));
  art.tide = { year: year.map((r) => Math.round(r[k] / 1e6)), ...(path.length ? { t0: new Date(path[0].at).toISOString(), path: thin(path, 40).map((p) => [Math.round((p.at - path[0].at) / 60000), Math.round(p.net / 1e6)]) } : {}) };
  return packet("tide", rec, session, { asOf: obj(inp.tide).generatedAt });
}

const tenorOf = (row, days) => { const i = list(obj(row).tenors).indexOf(days), v = list(obj(row).iv)[i]; return i >= 0 && v > 0 ? v : null; };

function volPacket(ctx) {
  const { inp, session, art, stocks, year } = ctx, rec = ctx.rec(), place = (col) => (year ? placeAt(col) : null);
  const d = list(stocks).filter((s) => s.iv > 0 && s.ivBefore > 0).map((s) => s.iv - s.ivBefore);
  if (d.length >= DAY_STORY.stocks) {
    const up = d.filter((v) => v > 0).length / d.length, down = d.filter((v) => v < 0).length / d.length, mid = 100 * median(d), fit = year && ctx.move ? volFit(year.iv, ctx.move) : null;
    rec.put("median", "Median change in 30-day implied volatility", mid, "points", { place: year ? place(year.iv) : null, note: "over " + d.length + " stocks" });
    rec.put("up", "Share of stocks whose implied volatility rose", up, "share", { ref: 0.5, place: year ? place(year.ivUp) : null, note: "half is even" });
    rec.put("down", "Share of stocks whose implied volatility fell", down, "share", { ref: 0.5, place: year ? place(year.ivDown) : null, note: "half is even" });
    if (fit && finite(ctx.day)) {
      const usual = fit.base + fit.slope * 100 * ctx.day;
      rec.put("usual", "The change such a day in the index usually brings", usual, "points", { grade: 3, note: "a line through " + fit.n + " sessions" });
      rec.put("extra", "The change beyond what such a day usually brings", mid - usual, "points", { place: placeAt(fit.extra) });
    }
    art.iv = { n: d.length, up: six(up), pts: curveOf(d, 1000) };
  } else rec.hold("median", "the names' implied volatilities did not arrive for this session");
  const by = obj(obj(obj(inp.regime).volCurve).byIndex), spy = obj(by.SPY), dated = spy.status === "ok" && spy.date === session;
  if (dated) {
    const near = tenorOf(spy, 30), far = tenorOf(spy, 90), rv = finite(spy.rv20) && spy.rv20 > 0 ? spy.rv20 : null, year = finite(spy.ivp) && spy.ivp >= 0 && spy.ivp <= 100 ? spy.ivp / 100 : null;
    if (near !== null) rec.put("spy", "SPY's 30-day implied volatility", near, "level", { grade: year === null ? 1 : 3, note: year === null ? null : SAY.pctile(year) + " of its year" });
    if (year !== null) rec.put("year", "SPY's implied volatility in its past year", year, "pctile", { grade: 3, ref: 0.5 });
    if (near !== null && far !== null) rec.put("slope", "SPY's 90-day implied volatility less its 30-day", 100 * (far - near), "points", { led: "slope", note: "above zero is the usual upward curve" });
    if (near !== null && rv !== null) rec.put("premium", "SPY's implied volatility less the past month's realised", 100 * (near - rv), "points", { led: "premium", note: "the past month realised " + SAY.level(rv) });
    if (rv !== null) rec.put("past", "SPY's realised volatility over the past month", rv, "level", { grade: near === null ? 1 : 2, note: near === null ? null : "options price " + SAY.level(near) });
    art.term = ["SPY", "QQQ", "IWM"].filter((t) => obj(by[t]).status === "ok" && by[t].date === session).map((t) => ({ t, x: list(by[t].tenors), iv: list(by[t].iv).map((v) => (finite(v) ? Math.round(1000 * v) : null)) }));
  } else rec.hold("slope", lateReason("SPY's term structure figures", spy.date, session));
  const c = obj(inp.dispersion), rho = c.sessionDate === session ? obj(c.implied).rho : null, past = obj(obj(c.realised)["21"]).rho;
  if (finite(rho)) {
    rec.put("corr", "Correlation options price among the Nasdaq 100's members", rho, "share", { grade: finite(past) ? 2 : 1, led: "corr", ...(finite(past) ? { ref: past, note: "the past month realised " + SAY.share(past) } : {}) });
    if (finite(past)) rec.put("corrPast", "Correlation the members had over the past month", past, "share", { grade: 1 });
  } else rec.hold("corr", "the correlation options price did not arrive for this session");
  if (!rec.facts.length) return gone("vol", lateReason("the volatility rows", obj(inp.regime).sessionDate, session));
  return packet("vol", rec, session, { asOf: obj(inp.regime).generatedAt });
}

export function gammaOf(card, session) {
  const c = obj(card), z = obj(obj(obj(c.panels).levels).zeroGamma), book = obj(c.regime).bookGamma;
  if (c.sessionDate !== session) return { why: "the book in the store is from " + (dayOnSaid(c.sessionDate) || "another session") };
  if (!finite(z.atSpot) || z.atSpot === 0) return { why: "the book has no gamma at the price" };
  if (finite(book) && wayOf(book) !== 0 && wayOf(book) !== wayOf(z.atSpot)) return { why: "two ways of counting the book disagree on its sign" };
  const flip = finite(z.px) && z.px > 0 && z.count === 1 ? z.px : null;
  const p = obj(z.profile), x = list(p.x), g = list(p.g), field = x.length > 8 && x.length === g.length && x.every(finite) && g.every(finite) ? { x, g } : null;
  return { gamma: z.atSpot, grade: whole(z.g) ? Math.max(0, Math.min(2, z.g)) : 1, flip, field };
}

export function gammaAt(field, px) {
  const { x, g } = obj(field);
  if (!Array.isArray(x) || !(px >= x[0] && px <= x[x.length - 1])) return null;
  let i = 1;
  while (x[i] < px) i += 1;
  return g[i - 1] + ((px - x[i - 1]) / (x[i] - x[i - 1])) * (g[i] - g[i - 1]);
}

const sideSaid = (g) => (g > 0 ? "long" : "short"), gammaNote = (g) => (g > 0 ? "long: hedging leans against moves" : "short: hedging goes with moves");

function dealersPacket(ctx) {
  const { inp, session, art, days } = ctx, rec = ctx.rec();
  for (const [t, key, card] of [["SPY", "spy", inp.spy], ["QQQ", "qqq", inp.qqq]]) {
    const g = gammaOf(card, session), d = days[t], cap = g.grade;
    if (g.why) { rec.hold(key + "Gamma", t + ": " + g.why); continue; }
    rec.put(key + "Gamma", t + "'s dealers closed " + sideSaid(g.gamma) + " gamma: stock traded for each 1% it moves", g.gamma, "money", { display: SAY.money(Math.abs(g.gamma)), note: gammaNote(g.gamma), led: key + "Gamma", cap });
    const before = d && g.field ? gammaAt(g.field, d.before) : null;
    if (before === null) rec.hold(key + "Before", t + ": the book does not reach the previous close"); else rec.put(key + "Before", "The same book at " + t + "'s previous close: dealers were " + sideSaid(before) + " gamma", before, "money", { display: SAY.money(Math.abs(before)), note: gammaNote(before), cap });
    if (g.flip === null) { rec.hold(key + "Flip", t + ": the book has no single price where gamma changes sign"); continue; }
    rec.put(key + "Flip", t + "'s gamma flip: where dealer gamma changes sign", g.flip, "price", { cap });
    if (d) rec.put(key + "Gap", t + "'s close against its gamma flip, in usual days", Math.log(d.close / g.flip) / d.usual, "usual", { led: key + "Gap", cap });
    if (g.field) art.gamma = [...list(art.gamma), { t, px: d ? d.close : null, was: d ? d.before : null, flip: g.flip, ...slimField(g.field, d ? d.close : g.flip) }];
  }
  const trade = pressTrade(inp.press, session);
  if (trade !== null) rec.put("trade", "SPY stock dealers would trade on a 1% move into the next close", trade, "usd", {});
  const s = expiryOf(inp.spy, session);
  if (s) {
    rec.put("expiry", "SPY's next large expiry", dayOnSaid(s.d), "text", {});
    rec.put("roll", "Share of SPY's gamma in its next large expiry", s.share, "share", { note: "by size, calls and puts together" });
  }
  if (!rec.facts.length) return gone("dealers", "the dealer books did not arrive for this session");
  return packet("dealers", rec, session, { asOf: obj(inp.spy).generatedAt });
}

function slimField(field, px) {
  const near = field.x.map((x, i) => [x, field.g[i]]).filter(([x]) => Math.abs(x / px - 1) <= 0.12), step = Math.max(1, Math.ceil(near.length / 48));
  const kept = near.filter((_, i) => i % step === 0);
  return { x: kept.map(([x]) => Math.round(1e2 * x) / 1e2), g: kept.map(([, g]) => Math.round(g / 1e6)) };
}

export function pressTrade(press, session) {
  const p = obj(press), xs = list(p.x), ts = list(p.days), rows = list(p.gamma), day = nextSession(session);
  if (p.sessionDate !== session || !finite(p.spot) || !finite(p.scale) || !xs.length || !rows.length) return null;
  const col = ts.findIndex((d) => (typeof d === "string" ? d : obj(d).d) === day);
  if (col < 0) return null;
  let at = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - p.spot) < Math.abs(xs[at] - p.spot)) at = i;
  const v = list(rows[col])[at];
  return finite(v) ? v * p.scale : null;
}

export function expiryOf(card, session) {
  const c = obj(obj(obj(card).panels).calendar), end = MARKET.expiryAhead;
  if (obj(card).sessionDate !== session) return null;
  let last = session;
  for (let i = 0; i < end && last; i++) last = nextSession(last);
  const rows = list(c.schedule).filter((r) => r && isDay(r.expiry) && r.expiry > session && finite(r.share) && r.share > 0 && r.share <= 1).map((r) => ({ d: r.expiry, share: r.share })).sort((a, b) => byName(a.d, b.d));
  return rows.find((r) => r.share >= MARKET.expiryShare) || rows.filter((r) => last && r.d <= last).sort((a, b) => b.share - a.share || byName(a.d, b.d))[0] || null;
}

export function sweepSectors(source, session) {
  const w = obj(obj(source).sweep), out = new Map();
  if (w.status !== "ok" || w.session !== session || obj(w.read).truncated === true) return out;
  let all = 0;
  for (const [key, c] of Object.entries(obj(w.classes))) {
    if (!key.startsWith("stock:") || !["cp", "pp", "bu", "be"].every((k) => finite(obj(c)[k]) && c[k] >= 0)) continue;
    const gross = c.cp + c.pp;
    all += gross;
    if (gross > 0 && c.bu + c.be > 0) out.set(key.slice(6), { net: c.bu - c.be, gross, lean: (c.bu - c.be) / gross });
  }
  for (const v of out.values()) v.part = v.gross / all;
  return out;
}

export const tidesOf = (regime, session) => {
  const r = obj(regime);
  return r.sessionDate === session ? new Map(list(obj(r.sectors).rows).filter((x) => x && x.status === "ok" && x.sameSession === true && finite(x.ncp) && finite(x.npp)).map((x) => [x.sector, x.ncp - x.npp])) : new Map();
};

export function withPremium(rows, sweep, tides, year = null) {
  return rows.map(({ sector, move }) => {
    const p = sweep.get(sector), tide = tides.get(sector), k = year ? year.sectors.indexOf(sector) : -1;
    return { sector, move, net: p ? p.net : null, gross: p ? p.gross : null, lean: p ? p.lean : null, part: p ? p.part : null, sure: Boolean(p) && finite(tide) && wayOf(tide) === wayOf(p.net), ...(k >= 0 && p ? { place: placeIn(year.lean[k], p.lean), same: sameSide(year.lean[k], year.moves[k]) } : {}) };
  }).sort((a, b) => b.move - a.move || byName(a.sector, b.sector));
}

function placeIn(col, v) {
  const past = Float64Array.from(col);
  past[past.length - 1] = v;
  return placeAt(past);
}

function sameSide(lean, moves) {
  let n = 0, k = 0;
  for (let i = 0; i < lean.length - 1; i++) {
    if (!finite(lean[i]) || !finite(moves[i]) || Math.abs(moves[i]) < MARKET.sectorMove || lean[i] === 0) continue;
    n += 1;
    if (wayOf(lean[i]) === wayOf(moves[i])) k += 1;
  }
  return n >= MARKET_YEAR.placed ? { share: k / n, n } : null;
}

export function sectorRows(stocks, sweep, tides, year = null) {
  const moves = new Map();
  for (const s of stocks || []) {
    if (s.sector === null) continue;
    const m = moves.get(s.sector) || { n: 0, cap: 0, part: 0 };
    m.n += 1; m.cap += s.cap; m.part += s.cap * s.chg;
    moves.set(s.sector, m);
  }
  return withPremium([...moves].filter(([, m]) => m.n >= MARKET.sectorStocks).map(([sector, m]) => ({ sector, move: m.part / m.cap })), sweep, tides, year);
}

export const turnedAgainst = (r, edge) => r.net !== null && r.sure && Math.abs(r.lean) >= MARKET.sectorLean && (r.part >= MARKET.sectorPart || edge) && Math.abs(r.move) >= MARKET.sectorMove && wayOf(r.net) === -wayOf(r.move);

function sectorsPacket(ctx) {
  const { inp, session, art, stocks, year } = ctx, rec = ctx.rec(), rows = sectorRows(stocks, sweepSectors(obj(inp.market).funds, session), tidesOf(inp.regime, session), year);
  if (rows.length < 5) return gone("sectors", lateReason("the sectors' rows", obj(inp.regime).sessionDate, session));
  const gaps = year ? gapsOf(year, ctx.move) : null, gap = year ? rungsOf(year.spread) : null;
  sectorFacts(rec, rows, { day: finite(ctx.day) ? ctx.day : null, ...(gaps ? { spread: placeAt(year.spread), ahead: placeAt(gaps.ahead), behind: placeAt(gaps.behind) } : {}) });
  art.sectors = sectorArt(rows);
  if (gap) art.gap = gap;
  return packet("sectors", rec, session, { asOf: obj(inp.regime).generatedAt });
}

export const gapsOf = (year, move) => ({ ahead: year.hi.map((v, i) => 100 * v - move[i]), behind: year.lo.map((v, i) => move[i] - 100 * v) });

export const sectorArt = (rows) => rows.map((r) => [r.sector, Math.round(1e4 * r.move), r.net === null ? null : Math.round(r.net / 1e4) / 100, r.lean === null ? null : Math.round(1e4 * r.lean) / 1e4]);

export function sectorFacts(rec, rows, { spread = null, day = null, ahead = null, behind = null, by = "weighted by value" } = {}) {
  const best = rows[0], worst = rows[rows.length - 1], turned = rows.filter((r) => turnedAgainst(r, r === best || r === worst)).sort((a, b) => b.part - a.part || byName(a.sector, b.sector)), top = turned[0];
  rec.put("best", "Best sector", best.sector, "name", {});
  rec.put("bestDay", best.sector + ", " + by, best.move, "move", {});
  rec.put("worst", "Worst sector", worst.sector, "name", {});
  rec.put("worstDay", worst.sector + ", " + by, worst.move, "move", {});
  rec.put("spread", "Best sector less the worst", 100 * (best.move - worst.move), "gap", { place: spread });
  if (spread) rec.put("wider", "Past sessions on which the gap between them was smaller", spread.p, "share", { grade: 3, ref: 0.5, note: "over " + spread.n + " sessions" });
  if (day !== null) {
    rec.put("ahead", "Best sector less the Nasdaq 100", 100 * (best.move - day), "points", { place: ahead });
    rec.put("behind", "The Nasdaq 100 less the worst sector", 100 * (day - worst.move), "points", { place: behind });
  }
  rec.put("fell", "Sectors that fell, of " + rows.length, rows.filter((r) => r.move < 0).length, "count", {});
  if (!rows.some((r) => r.net !== null)) { rec.hold("against", "the premium by sector did not arrive for this session"); return; }
  rec.put("against", "Sectors whose option premium went against their stocks, of " + rows.length, turned.length, "count", {});
  if (!top) return;
  const own = ownOf(top.sector), placed = top.place || null;
  rec.put("turn", "The largest sector whose premium went against its stocks", top.sector, "name", {});
  rec.put("turnNet", own + " net option premium, by side of the quote", top.net, "usd", { grade: placed ? 2 : 1, note: SAY.level(Math.abs(top.lean)) + " of the " + SAY.money(top.gross) + " traded in it" });
  rec.put("turnDay", own + " stocks, " + by, top.move, "move", {});
  rec.put("turnLean", own + " net premium over all its premium", top.lean, "move", { grade: placed ? 3 : 1, place: placed });
  rec.put("turnPart", own + " share of all premium in stocks", top.part, "share", { grade: 1 });
  if (top.same) rec.put("turnSame", "Days " + own + " premium and stocks had the same sign", top.same.share, "share", { grade: 3, ref: 0.5, note: "over " + top.same.n + " sessions" });
}

export function flaggedRead(alerts, session) {
  const a = obj(alerts), rows = list(a.rows).filter((r) => r && typeof r.t === "string" && finite(r.prem) && r.prem > 0);
  if ((a.sessionDate || a.session) !== session || rows.length < MARKET.flaggedMin) return null;
  const names = new Map();
  for (const r of rows) names.set(r.t, (names.get(r.t) || 0) + r.prem);
  const total = sum(rows, (r) => r.prem), order = [...names].sort((x, y) => y[1] - x[1] || byName(x[0], y[0])), big = rows.reduce((x, y) => (y.prem > x.prem ? y : x));
  const today = rows.filter((r) => isDay(r.exp)), kept = sum(today, (r) => r.prem);
  return { total, n: rows.length, five: sum(order.slice(0, 5), (x) => x[1]) / total, names: order.slice(0, 5).map((x) => x[0]), lead: order[0][0], leadShare: order[0][1] / total,
    window: { t: big.t, prem: big.prem, share: big.prem / total }, zero: kept > 0 ? sum(today.filter((r) => r.exp === session), (r) => r.prem) / kept : null, bars: order.slice(0, 12).map((x) => [x[0], x[1] / total]) };
}

function flaggedPacket(ctx) {
  const { inp, session, art } = ctx, rec = ctx.rec(), f = flaggedRead(inp.alerts, session);
  if (!f) return gone("flagged", lateReason("the flagged windows", obj(inp.alerts).sessionDate, session));
  flaggedFacts(rec, f, true);
  art.flagged = { n: f.n, five: six(f.five), bars: f.bars.map(([t, s]) => [t, Math.round(1000 * s) / 1000]) };
  return packet("flagged", rec, session, { asOf: obj(inp.alerts).readAt || obj(inp.alerts).generatedAt });
}

export function flaggedFacts(rec, f, led) {
  const o = (key) => ({ grade: 1, ...(led ? { led: key } : {}) }), of = "of the premium in the " + f.n + " windows kept";
  rec.put("total", "Premium in the " + f.n + " flagged windows kept", f.total, "money", { grade: 1 });
  rec.put("five", "Five names' share " + of, f.five, "share", o("flag5"));
  rec.put("lead", "The name with the most flagged premium", f.lead, "name", { grade: 1 });
  rec.put("leadShare", f.lead + "'s share " + of, f.leadShare, "share", o("flag1"));
  rec.put("window", "The largest window: " + f.window.t, f.window.prem, "money", { grade: 1 });
  rec.put("windowShare", "The largest window's share " + of, f.window.share, "share", { grade: 1 });
  if (f.zero !== null) rec.put("sameDay", "Share " + of + " that expired the same day", f.zero, "share", o("flagDay"));
}

const ownOf = (name) => name + (/s$/.test(name) ? "'" : "'s");
const joined = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);

function groupsRead(relations, stocks, session) {
  const r = obj(relations), t = list(r.t);
  if (r.sessionDate !== session || !stocks) return null;
  const by = new Map(stocks.map((s) => [s.t, s])), market = sum(stocks, (s) => s.chg) / stocks.length, rows = [];
  for (const g of list(r.groups)) {
    const m = list(obj(g).m).map((i) => by.get(t[i])).filter(Boolean);
    if (m.length < MARKET.groupMin) continue;
    const day = sum(m, (s) => s.chg) / m.length, usual = median(m.map((s) => s.sig).filter((v) => v > 0));
    if (!(usual > 0)) continue;
    const gap = day - market, side = m.filter((s) => wayOf(s.chg - market) === wayOf(gap)).length / m.length;
    rows.push({ names: [...m].sort((a, b) => b.cap - a.cap || byName(a.t, b.t)).slice(0, 3).map((s) => s.t), n: m.length, day, gap, side, times: Math.abs(gap) / usual, m });
  }
  if (!rows.length) return null;
  const lead = rows.filter((g) => g.side >= MARKET.groupSide).sort((a, b) => b.times - a.times || b.n - a.n)[0] || null, far = [];
  for (const g of rows) {
    for (const s of g.m) {
      if (s.cap < MARKET.farCap || !(s.sig > 0) || (s.state !== "clear" && s.state !== "ahead" && s.state !== "undated")) continue;
      const rest = (g.day * g.n - s.chg) / (g.n - 1);
      far.push({ t: s.t, day: s.chg, rest, times: Math.abs(s.chg - rest) / s.sig });
    }
  }
  return { market, lead, far: far.sort((a, b) => b.times - a.times || byName(a.t, b.t))[0] || null, rows };
}

function groupsPacket(ctx) {
  const { inp, session, art, stocks } = ctx, rec = ctx.rec(), g = groupsRead(inp.relations, stocks, session);
  if (!g) return gone("groups", lateReason("the groups", obj(inp.relations).sessionDate, session));
  if (g.lead) {
    rec.put("lead", "The group that moved furthest from the market", joined(g.lead.names), "name", { note: g.lead.n + " names that move together" });
    rec.put("leadDay", "The furthest group's average day", g.lead.day, "move", { note: "the average stock moved " + SAY.move(g.market) });
    rec.put("leadTimes", "The furthest group's gap over a member's usual day", g.lead.times, "times", { ref: 1 });
  } else rec.hold("lead", "no group moved as one");
  if (g.far) {
    rec.put("far", "The name furthest from its own group", g.far.t, "name", {});
    rec.put("farDay", g.far.t + "'s day", g.far.day, "move", { note: "the rest of its group moved " + SAY.move(g.far.rest) });
    rec.put("farGroup", g.far.t + "'s group without it, the average day", g.far.rest, "move", {});
  }
  art.groups = g.rows.sort((a, b) => b.n - a.n).slice(0, 24).map((x) => [x.names[0], x.n, Math.round(1e4 * x.day)]);
  return packet("groups", rec, session, { asOf: obj(inp.relations).generatedAt });
}

function turnedShares(track, session) {
  const t = obj(track), days = list(t.sessions).map((s) => obj(s).d), end = days.indexOf(session), band = finite(t.deadBand) ? t.deadBand : MARKET.turnBand;
  if (end < 1) return null;
  const out = [];
  for (let i = 1; i <= end; i++) {
    let n = 0, k = 0;
    for (const row of list(t.names)) {
      const a = list(obj(row).s)[i - 1], b = list(obj(row).s)[i];
      if (!finite(a) || !finite(b) || Math.abs(a) <= band || Math.abs(b) <= band) continue;
      n += 1;
      if (wayOf(a) !== wayOf(b)) k += 1;
    }
    out.push(n >= MARKET.turnMin ? { share: k / n, n, k } : null);
  }
  return out;
}

function longestRun(board, track) {
  const runs = new Map(list(obj(track).names).map((n) => [obj(n).t, obj(n).run]));
  const rows = list(obj(board).rows).slice(0, 25).filter((r) => r && whole(runs.get(r.t)) && runs.get(r.t) > 0).map((r) => ({ t: r.t, run: runs.get(r.t), r: whole(r.r) ? r.r : 99 }));
  return rows.sort((a, b) => b.run - a.run || a.r - b.r || byName(a.t, b.t))[0] || null;
}

function boardsPacket(ctx) {
  const { inp, session } = ctx, rec = ctx.rec(), track = obj(inp.track);
  const dated = (b) => obj(b).sessionDate === session;
  if (track.sessionDate !== session) return gone("boards", lateReason("the boards' track", track.sessionDate, session));
  const shares = turnedShares(track, session), now = shares && shares[shares.length - 1];
  if (now) {
    const past = shares.slice(0, -1).filter(Boolean).map((s) => s.share), at = placeOf(past, now.share);
    rec.put("turned", "Scored names that changed side overnight", now.share, "share", { grade: at ? 3 : 1, note: at ? placeSaid(at) : now.n + " names scored on both sessions" });
    if (at) rec.facts[rec.facts.length - 1].place = at;
  } else rec.hold("turned", "too few names were scored on both sessions");
  for (const [key, board, said] of [["bull", inp.long, "bullish"], ["bear", inp.short, "bearish"]]) {
    const run = dated(board) ? longestRun(board, track) : null;
    if (!run) { rec.hold(key, "the " + said + " board did not arrive for this session"); continue; }
    rec.put(key, "The longest-standing leader of the " + said + " board", run.t, "name", { grade: 1 });
    rec.put(key + "Run", run.t + "'s run on that side", run.run, "sessions", { grade: 1 });
  }
  const climbs = [["bullish", inp.long], ["bearish", inp.short]].flatMap(([said, b]) => (dated(b) ? list(b.rows).filter((r) => r && whole(r.dr) && r.dr > 0 && typeof r.t === "string").map((r) => ({ t: r.t, dr: r.dr, said })) : []));
  const climb = climbs.sort((a, b) => b.dr - a.dr || byName(a.t, b.t))[0];
  if (climb) {
    rec.put("climb", "The largest climb, on the " + climb.said + " board", climb.t, "name", { grade: 1 });
    rec.put("climbBy", climb.t + "'s climb overnight", climb.dr, "places", { grade: 1 });
  }
  return packet("boards", rec, session, { asOf: track.generatedAt });
}

const FUTURES = Object.freeze([["note", "ZN", "Ten-year Treasury note futures"], ["bond", "ZB", "Treasury bond futures"], ["crude", "CL", "Crude futures"], ["gold", "GC", "Gold futures"], ["euro", "6E", "Euro futures, against the dollar"], ["yen", "6J", "Yen futures, against the dollar"]]);

export function futureDay(product, session) {
  const p = obj(product), last = list(p.last);
  if (p.status !== "ok" || last[0] !== session || !finite(p.chg1) || p.chg1 <= -1) return null;
  const steps = stepsOf(list(p.spark).filter((r) => Array.isArray(r) && isDay(r[0]) && r[0] <= session && r[1] > 0).map((r) => ({ d: r[0], c: r[1] }))), before = steps.filter((s) => s.d < session).map((s) => s.r);
  if (before.length < MARKET.ratesMin) return { move: p.chg1, usual: null, times: null, n: before.length };
  const mid = median(before), usual = 1.4826 * median(before.map((r) => Math.abs(r - mid)));
  return usual > 0 ? { move: p.chg1, usual, times: Math.abs(Math.log(1 + p.chg1)) / usual, n: before.length } : { move: p.chg1, usual: null, times: null, n: before.length };
}

function lateSeries(m, session) {
  const curve = list(obj(m.rates).curve).filter((r) => Array.isArray(r) && isDay(r[2])).map((r) => r[2]), pairs = Object.values(obj(obj(m.fx).pairs)).map((p) => list(obj(p).last)[0]).filter(isDay), oil = list(obj(obj(m.commodities).wti).last)[0];
  const mode = (xs) => { const n = new Map(); for (const x of xs) n.set(x, (n.get(x) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || byName(b[0], a[0]))[0]?.[0] || null; };
  return [["Treasury yields", mode(curve)], ["spot currencies", mode(pairs)], ["spot crude", isDay(oil) ? oil : null]].filter(([, d]) => d && d < session);
}

function ratesPacket(ctx) {
  const { inp, session, art } = ctx, rec = ctx.rec(), m = obj(inp.macro), products = obj(obj(m.futures).products), rows = [];
  for (const [k, sym, label] of FUTURES) {
    const d = futureDay(products[sym], session);
    if (!d) { rec.hold(k, label.split(",")[0].toLowerCase() + " did not arrive for this session"); continue; }
    rec.put(k, label, d.move, "move", { grade: d.times === null ? 1 : 2, note: d.usual === null ? null : "its usual day is " + SAY.level(d.usual) });
    if (d.times === null) continue;
    rec.put(k + "Times", label.split(",")[0] + ": the move over a usual day", d.times, "times", { grade: 2, ref: 1, note: "over the past " + d.n + " sessions" });
    rows.push([k, Math.round(1e4 * d.move), Math.round(1e4 * d.usual)]);
  }
  const curve = new Map(list(obj(m.rates).curve).filter((r) => Array.isArray(r) && isDay(r[2]) && finite(r[1])).map((r) => [r[0], r])), ten = curve.get("10year"), two = curve.get("2year"), late = lateSeries(m, session);
  const near = ten && ten[2] <= session ? sessionsBetween(ten[2], session) : null;
  if (near !== null && near <= MARKET.yieldLag) {
    const day = ten[2] === session ? null : ten[2], on = day ? " on " + weekdaySaid(day) : "";
    rec.put("ten", "The ten-year Treasury yield" + on, ten[1] / 100, "yield", { grade: finite(ten[3]) ? 2 : 1, day, note: finite(ten[3]) ? "a month earlier it was " + SAY.yield(ten[3] / 100) : null });
    if (finite(ten[3])) rec.put("tenMonth", "The ten-year yield" + on + " against a month earlier", 100 * (ten[1] - ten[3]), "bp", { day });
    if (two && two[2] === ten[2]) rec.put("curve", "The ten-year yield less the two-year" + on, 100 * (ten[1] - two[1]), "bp", { day, note: "below zero is an inverted curve" });
  }
  if (!rec.facts.length) return { ...gone("rates", late.length ? lateSaid(late) : "the feed gave no dated series"), ...(late.length ? { late } : {}) };
  if (rows.length) art.rates = rows;
  return { ...packet("rates", rec, session, { asOf: m.generatedAt }), ...(late.length ? { late } : {}) };
}

export function lateSaid(late) {
  const days = [...new Set(late.map(([, d]) => d))].sort().reverse();
  return days.map((d) => joined(late.filter((x) => x[1] === d).map(([name]) => name)) + " since " + weekdaySaid(d)).join("; ");
}

const whenSaid = (day, when) => weekdaySaid(day) + (when === 0 ? ", before the open" : ", after the close");
const localDay = (at) => new Date(Date.parse(at) + 3 * 3600000).toISOString().slice(0, 10);

function daysAhead(events, session) {
  const e = obj(events), cal = obj(e.earningsCalendar), macro = list(obj(e.macro).rows);
  return (ahead(session) || []).map((d) => {
    const due = aheadRead({ ...e, macro: { rows: macro.filter((m) => m && m.day === d) } }, session), day = list(cal.sessions).find((s) => s && s.date === d), rows = [];
    for (const [when, at] of [["premarket", 0], ["afterhours", 1]]) for (const r of list(obj(obj(day)[when]).rows)) if (r && typeof r.t === "string" && TICKER.test(r.t) && finite(r.em) && r.em > 0 && finite(r.mcap)) rows.push({ t: r.t, em: r.em, cap: r.mcap, at });
    return { d, r: due ? [due.release, due.at] : null, e: rows.sort((a, b) => b.cap - a.cap || byName(a.t, b.t)).slice(0, 3).map((r) => [r.t, Math.round(1e4 * r.em) / 1e4, r.at, Math.round(r.cap / 1e9)]) };
  });
}

const named = (s) => String(s).replace(/^The /, "the ");

export function calendarFacts(rec, days, now = null, first = false) {
  const at = days.findIndex((d) => d.r && (now === null || Date.parse(d.r[1]) > now)), due = days[at];
  if (due) {
    rec.put("release", "The next major release", due.r[0], "name", { grade: 3 });
    rec.put("releaseAt", "When " + named(due.r[0]) + " is due", weekdaySaid(localDay(due.r[1])) + " at " + clock(due.r[1]), "text", { grade: 3 });
    rec.put("releaseIn", "Sessions until " + named(due.r[0]), at + (first ? 0 : 1), "sessions", { grade: 3 });
  } else rec.hold("release", "no major release in the days ahead");
  const large = days.flatMap((d) => d.e.filter((r) => r[3] >= MARKET.reportCap / 1e9 && (now === null || (r[2] === 1 ? sessionClose(d.d) : sessionOpen(d.d)) > now)).map((r) => ({ t: r[0], em: r[1], when: r[2], cap: r[3], d: d.d }))).sort((a, b) => b.cap - a.cap || byName(a.d, b.d))[0];
  if (large) {
    rec.put("report", "The largest report in the days ahead", large.t, "name", { grade: 3 });
    rec.put("reportAt", "When " + large.t + " reports", whenSaid(large.d, large.when), "text", { grade: 3 });
    rec.put("reportMove", "The move options price for " + large.t + "'s report", large.em, "priced", { grade: 2 });
  } else rec.hold("report", "no large company reports in the days ahead");
}

function calendarPacket(ctx) {
  const { inp, session, art } = ctx, rec = ctx.rec(), e = obj(inp.events);
  if (e.sessionDate !== session) return gone("calendar", lateReason("the calendar", e.sessionDate, session));
  art.calendar = daysAhead(e, session);
  calendarFacts(rec, art.calendar);
  return packet("calendar", rec, session, { asOf: e.generatedAt });
}

const BUILDERS = Object.freeze({
  index: indexPacket, breadth: breadthPacket, funds: fundsPacket, tide: tidePacket, vol: volPacket, dealers: dealersPacket, sectors: sectorsPacket,
  flagged: flaggedPacket, groups: groupsPacket, boards: boardsPacket, rates: ratesPacket, calendar: calendarPacket,
});

export const alongDays = (steps, days) => { const at = new Map(steps.map((s) => [s.d, s.r])); return Float64Array.from(days, (d) => (at.has(d) ? 100 * Math.expm1(at.get(d)) : NaN)); };

export function buildMarketDossier(inputs, { session, generatedAt = null, extend = null } = {}) {
  if (!isDay(session)) return null;
  const inp = obj(inputs), hist = ledgerOf(inp.prior, session), led = {}, art = {}, base = {}, year = obj(inp.year).session === session ? inp.year : null;
  const ctx = { inp, session, art, base, year, move: year ? alongDays(indexSteps(inp.tide, session), year.days) : null, day: null, days: {}, stocks: stocksOf(inp.universe, session), rec: () => factRecorder(hist, led) };
  const packets = {};
  for (const kind of MARKET_KINDS) {
    try { packets[kind] = BUILDERS[kind](ctx); } catch (error) { packets[kind] = gone(kind, "this packet could not be built"); if (typeof inp.log === "function") inp.log(kind, error); }
  }
  const cols = Object.fromEntries(Object.keys(LEDGER).map((k) => [k, [...hist.cols[k], whole(led[k]) ? led[k] : null].slice(-MARKET.ledger)]));
  const out = { v: MARKET.v, status: "ok", session, sessionDate: session, slot: "night", generatedAt, order: MARKET_KINDS, label: INDEX, packets, art, base, hist: { d: [...hist.d, session].slice(-MARKET.ledger), ...cols } };
  const more = typeof extend === "function" ? extend(out, ctx) : null;
  return fitMarket({ ...out, ...obj(more), print: marketPrint(out) });
}

const SHED = Object.freeze([
  ["two of the three term curves", (a) => (list(a.term).length > 1 ? ((a.term = a.term.slice(0, 1)), true) : false)],
  ["the picture of the groups", (a) => a.groups !== undefined && delete a.groups],
  ["the second gamma profile", (a) => (list(a.gamma).length > 1 ? ((a.gamma = a.gamma.slice(0, 1)), true) : false)],
  ["the index's year", (a) => a.index !== undefined && delete a.index],
  ["the session's premium path", (a) => obj(a.tide).path !== undefined && delete a.tide.path && delete a.tide.t0],
]);

export function fitMarket(dossier, cap = MARKET.capBytes) {
  const size = (d) => new TextEncoder().encode(JSON.stringify(d)).length;
  if (size(dossier) <= cap) return dossier;
  const art = structuredClone(dossier.art), cut = [], kept = (hist) => ({ ...dossier, art, hist, cut: [...cut, ...(hist === dossier.hist ? [] : ["the ledger's oldest " + (dossier.hist.d.length - hist.d.length) + " sessions"])] });
  for (const [name, shed] of SHED) {
    if (!shed(art)) continue;
    cut.push(name);
    if (size(kept(dossier.hist)) <= cap) return kept(dossier.hist);
  }
  let hist = dossier.hist;
  while (hist.d.length > MARKET.place) {
    const from = Math.min(MARKET.shed, hist.d.length - MARKET.place);
    hist = Object.fromEntries(Object.entries(hist).map(([k, xs]) => [k, xs.slice(from)]));
    if (size(kept(hist)) <= cap) break;
  }
  return kept(hist);
}

export const marketReady = (d) => obj(d).v === MARKET.v && isDay(obj(d).session) && MARKET_KINDS.every((k) => typeof obj(obj(obj(d).packets)[k]).status === "string");

export function marketIndex(dossier) {
  const out = new Map(), packets = obj(obj(dossier).packets);
  for (const kind of MARKET_KINDS) {
    const p = obj(packets[kind]);
    for (const f of list(p.facts)) { const session = f.day || p.session || null; out.set(kind + "." + f.k, { ...f, id: kind + "." + f.k, kind, session, here: session === obj(dossier).session }); }
  }
  return out;
}

export function marketPrint(dossier) {
  const lines = [...marketIndex(dossier).values()].filter((f) => f.grade >= 2).map((f) => f.id + "=" + f.display).sort();
  return fnv1a32(obj(dossier).session + "|" + obj(dossier).slot + "|" + lines.join("|")).toString(16).padStart(8, "0");
}

export function marketUnknown(dossier) {
  const packets = obj(obj(dossier).packets);
  return MARKET_KINDS.map((k) => obj(packets[k])).filter((p) => p.status === "withheld").map((p) => ({ kind: p.kind, title: p.title, reason: p.reason || "the feed gave no value" }));
}
