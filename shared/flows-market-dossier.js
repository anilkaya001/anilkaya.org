import { median, quantileSorted } from "./flows-stats.js";
import { compactDp, formatFixed, formatScaled, wholePercent } from "./flows-display-round.js";
import { clock } from "./flows-time.js";
import { ahead, nextSession, sessionsBetween } from "./flows-calendar.js";
import { sessionClose, sessionOpen } from "./flows-freshness.js";
import { fnv1a32 } from "./flows-rng.js";
import { ordinal } from "./flows-reading-brief.js";
import { DAY_STORY, aheadRead, breadthRead, daySaid, indexRead, stocksOf, tideRead, weekdaySaid } from "./flows-day-story.js";

export const MARKET = Object.freeze({
  v: 1, capBytes: 30000,
  ledger: 60, place: 20, shed: 10,
  returnsMin: DAY_STORY.returnsMin, curve: 41,
  sectorStocks: DAY_STORY.sectorStocks, sectorNet: 0.05, sectorMove: 0.0025,
  flaggedMin: 40, groupMin: 5, groupSide: 0.8, farCap: 1e10,
  expiryShare: 0.1, expiryAhead: 10, reportCap: 1e10, turnBand: 1, turnMin: 60,
  fundLag: 3, fundSums: 120,
});

export const MARKET_KINDS = Object.freeze(["index", "breadth", "funds", "tide", "vol", "dealers", "sectors", "flagged", "groups", "boards", "rates", "calendar"]);

export const MARKET_TITLES = Object.freeze({
  index: "The index", breadth: "Breadth", funds: "Fund money", tide: "Option premium", vol: "Implied volatility", dealers: "Dealer gamma", sectors: "Sectors",
  flagged: "Flagged windows", groups: "Groups", boards: "Boards", rates: "Rates, dollar and crude", calendar: "Calendar",
});

export const GAMMA_FACTS = Object.freeze(["dealers.spyGamma", "dealers.qqqGamma", "dealers.spyFlip", "dealers.qqqFlip", "dealers.spyGap", "dealers.qqqGap", "dealers.trade"]);
export const MARKET_DEALER_NOTE = "Dealer figures follow the feed's convention: dealers long calls, short puts.";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const TWINS = Object.freeze({ GOOG: "GOOGL", FOX: "FOXA", NWS: "NWSA", BRKA: "BRKB" });
const FUNDS = Object.freeze({ SPY: "spy", QQQ: "qqq", IWM: "iwm" });
const FUND_SAID = Object.freeze({ SPY: "the S&P 500 fund", QQQ: "the Nasdaq 100 fund", IWM: "the small-company fund" });

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const whole = (v) => Number.isSafeInteger(v);
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const six = (v) => (Math.abs(v) >= 1e6 ? Math.round(v) : Math.round(v * 1e6) / 1e6);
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
  level: (v) => formatFixed(100 * v, { dp: 1, suffix: "%" }),
  usd: (v) => formatScaled(v, compactDp, "$", true),
  money: (v) => formatScaled(v, compactDp, "$"),
  price: (v) => formatFixed(v, { dp: 2, prefix: "$", group: true }),
  usual: (v) => formatFixed(v, { dp: 1, suffix: " usual days", plus: true }),
  sd: (v) => formatFixed(v, { dp: 1, suffix: " sd", plus: true }),
  pctile: (v) => ordinal(wholePercent(v)) + " percentile",
  count: (v) => formatFixed(v, { dp: 0, group: true }),
  sessions: (v) => formatFixed(v, { dp: 0 }) + (v === 1 ? " session" : " sessions"),
  places: (v) => formatFixed(v, { dp: 0 }) + (v === 1 ? " place" : " places"),
  priced: (v) => "\u00b1" + formatFixed(100 * v, { dp: 1, suffix: "%" }),
  name: (v) => v,
  text: (v) => v,
});

const LEDGER = Object.freeze({
  up: 1000, five: 1000, lead: 1000, iv: 100, ivUp: 1000, slope: 100, premium: 100, corr: 1000,
  spread: 100, against: 1, flag5: 1000, flag1: 1000, flagDay: 1000, spyGap: 100, qqqGap: 100,
});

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

const placeSaid = (at) => (at.p >= 0.5 ? "higher than on " + SAY.share(at.p) : "lower than on " + SAY.share(1 - at.p)) + " of the past " + at.n + " sessions";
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
      let grade = o.grade ?? 2, note = o.note || null, place = null;
      if (num && o.led) {
        const scaled = Math.round(v * LEDGER[o.led]);
        led[o.led] = scaled;
        place = hist ? placeOf(hist.cols[o.led], scaled) : null;
        if (place) { grade = 3; note = notes(note, placeSaid(place)); }
      }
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
  const usual = usualOf(steps.slice(0, -1).map((s) => s.r));
  return usual === null ? null : { move: Math.expm1(last.r), usual, times: Math.abs(last.r) / usual, n: steps.length - 1, close: closes[closes.length - 1].c, steps };
}

function indexPacket(ctx) {
  const { inp, session, art, base } = ctx, rec = ctx.rec();
  const nd = indexRead(inp.tide, session), days = {};
  if (nd) {
    const usual = Math.abs(Math.log(1 + nd.move)) / nd.ratio;
    rec.put("day", nd.label, nd.move, "move", { grade: 3, note: finite(usual) ? "its usual day is " + SAY.level(usual) : null });
    rec.put("times", nd.label + "'s move over its usual day", nd.ratio, "times", { grade: 3, ref: 1, note: "a usual day is one robust standard deviation of the past year's days" });
    if (nd.since) rec.put("since", nd.label + ", when it last moved this far", nd.since, "text", { grade: 3 });
    ctx.label = nd.label;
  } else rec.hold("day", lateReason("the index's closes", obj(inp.tide).sessionDate, session));
  for (const [t, card] of [["SPY", inp.spy], ["QQQ", inp.qqq], ["IWM", inp.iwm]]) {
    const d = dayOf(closesOf(card, session), session);
    if (!d) continue;
    days[t] = d;
    base[t] = { c: d.close, u: six(d.usual) };
  }
  for (const [t, key] of [["SPY", "spy"], ["IWM", "small"]]) {
    const d = days[t];
    if (!d) { rec.hold(key + "Day", t + "'s closes did not arrive for this session"); continue; }
    rec.put(key + "Day", t + ", " + FUND_SAID[t], d.move, "move", { grade: 3, note: "its usual day is " + SAY.level(d.usual) });
    rec.put(key + "Times", t + "'s move over its usual day", d.times, "times", { grade: 3, ref: 1 });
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

function yearMoves(tide, session) {
  const t = obj(tide), cols = list(t.cols), d = cols.indexOf("d"), c = cols.indexOf("close");
  if (d < 0 || c < 0) return [];
  const closes = list(t.days).filter((r) => Array.isArray(r) && isDay(r[d]) && r[d] <= session && r[c] > 0).map((r) => ({ d: r[d], c: r[c] })).sort((a, b) => byName(a.d, b.d));
  return stepsOf(closes).map((s) => Math.round(1e4 * Math.expm1(s.r)));
}

function carriedBy(stocks) {
  const held = new Set(stocks.map((s) => s.t)), rows = stocks.filter((s) => !(TWINS[s.t] && held.has(TWINS[s.t])));
  const total = sum(rows, (s) => s.cap), day = sum(rows, (s) => s.cap * s.chg) / total, way = wayOf(day);
  const side = rows.filter((s) => wayOf(s.chg) === way && way !== 0).map((s) => ({ t: s.t, part: Math.abs(s.cap * s.chg), cap: s.cap, chg: s.chg }))
    .sort((a, b) => b.part - a.part || byName(a.t, b.t));
  const gross = sum(side, (s) => s.part), five = side.slice(0, 5);
  if (!(gross > 0) || five.length < 5) return null;
  return { day, way, total, five: sum(five, (s) => s.part) / gross, fiveCap: sum(five, (s) => s.cap) / total, names: five.map((s) => [s.t, Math.round((1000 * s.part) / gross) / 1000, Math.round((1000 * s.cap) / total) / 1000]),
    lead: { t: five[0].t, share: five[0].part / gross, cap: five[0].cap / total, day: five[0].chg } };
}

function breadthPacket(ctx) {
  const { inp, session, art, stocks } = ctx, rec = ctx.rec(), b = breadthRead(stocks);
  if (!b) return gone("breadth", lateReason("the names' day changes", obj(inp.universe).sessionDate, session));
  const equal = sum(stocks, (s) => s.chg) / stocks.length, carried = carriedBy(stocks);
  rec.put("up", "Share of " + b.n + " stocks that rose", b.up, "share", { ref: 0.5, led: "up", note: "half is even" });
  rec.put("down", "Share of " + b.n + " stocks that fell", b.down, "share", { ref: 0.5, note: "half is even" });
  rec.put("equal", "The average stock, every name counted the same", equal, "move", {});
  if (carried) {
    const up = carried.way > 0 ? "gained" : "lost", side = carried.way > 0 ? "gain" : "loss";
    rec.put("cap", "The average stock, weighted by market value", carried.day, "move", { note: "the average stock moved " + SAY.move(equal) });
    rec.put("gap", "Value-weighted day less the average stock's", 100 * (carried.day - equal), "points", {});
    rec.put("five", "Share of the value " + up + " that five names carried", carried.five, "share", { ref: carried.fiveCap, led: "five", note: "they hold " + SAY.share(carried.fiveCap) + " of the value" });
    rec.put("fiveCap", "Market value held by the five names that carried most", carried.fiveCap, "share", { grade: 1 });
    rec.put("lead", "The name that carried the most of the " + side, carried.lead.t, "name", {});
    rec.put("leadShare", carried.lead.t + "'s share of the value " + up, carried.lead.share, "share", { ref: carried.lead.cap, led: "lead", note: "it holds " + SAY.share(carried.lead.cap) + " of the value" });
    rec.put("leadDay", carried.lead.t + "'s day", carried.lead.day, "move", {});
  }
  art.breadth = { n: b.n, up: six(b.up), bp: curveOf(stocks.map((s) => s.chg), 1e4) };
  if (carried) art.five = { way: carried.way, five: six(carried.five), cap: six(carried.fiveCap), rows: carried.names };
  return packet("breadth", rec, session, { asOf: obj(inp.universe).generatedAt });
}

export function fundRows(regime, session) {
  const by = obj(obj(obj(regime).fundFlows).byEtf);
  return Object.keys(FUNDS).flatMap((t) => {
    const r = obj(by[t]), lag = r.status === "ok" && isDay(r.date) && r.date <= session ? sessionsBetween(r.date, session) : null;
    if (lag === null) return [];
    const sum = finite(r.cum20Usd) ? r.cum20Usd : null;
    return [{ t, day: r.date, lag, last: finite(r.changeUsd) ? r.changeUsd : null, sum, z: sum !== null && finite(r.z20) && whole(r.n) && r.n >= MARKET.fundSums ? r.z20 : null, n: whole(r.n) ? r.n : 0, over: whole(r.window) ? r.window : 20 }];
  });
}

function fundsPacket(ctx) {
  const { inp, session, art } = ctx, rec = ctx.rec(), all = fundRows(inp.regime, session), rows = all.filter((r) => r.lag <= MARKET.fundLag), latest = (xs) => xs.map((r) => r.day).sort().pop() || null, day = latest(rows);
  if (!rows.length) return gone("funds", all.length ? "the feed's fund shares stop at " + dayOnSaid(latest(all)) : "the feed gave no fund shares", latest(all));
  for (const r of rows) {
    const k = FUNDS[r.t], own = r.day === day ? null : r.day, over = "over " + r.over + " sessions";
    if (r.last === null) rec.hold(k + "Day", r.t + ": the feed gave no change in shares"); else rec.put(k + "Day", r.t + " shares created or redeemed on the last day reported", r.last, "usd", { grade: 1, day: own, note: "below zero is redeemed" });
    if (r.sum === null) { rec.hold(k + "Sum", r.t + ": the feed gave no sum " + over); continue; }
    rec.put(k + "Sum", r.t + " shares created or redeemed " + over, r.sum, "usd", { grade: r.z === null ? 1 : r.lag ? 2 : 3, day: own, note: "below zero is redeemed" });
    if (r.z === null) rec.hold(k + "Place", r.t + ": fewer than " + MARKET.fundSums + " earlier sums to place it against");
    else rec.put(k + "Place", r.t + "'s fund money " + over + ", against its own year", r.z, "sd", { grade: r.lag ? 2 : 3, day: own, note: "over the " + r.n + " sums before it" });
  }
  if (rows.some((r) => r.sum !== null)) art.funds = rows.map((r) => [r.t, r.z === null ? null : Math.round(100 * r.z), r.sum === null ? null : Math.round(r.sum / 1e6)]);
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
  if (t.agree !== null) rec.put("agree", "Days net premium and the index had the same sign", t.agree, "share", { grade: 3, ref: 0.5, note: "over the past year, close to close" });
  const path = pathOf(inp.pulse, session);
  pathFacts(rec, path, t.net, 2, year.slice(0, -1).map((r) => r[k]));
  art.tide = { year: year.map((r) => Math.round(r[k] / 1e6)), ...(path.length ? { t0: new Date(path[0].at).toISOString(), path: thin(path, 40).map((p) => [Math.round((p.at - path[0].at) / 60000), Math.round(p.net / 1e6)]) } : {}) };
  return packet("tide", rec, session, { asOf: obj(inp.tide).generatedAt });
}

const tenorOf = (row, days) => { const i = list(obj(row).tenors).indexOf(days), v = list(obj(row).iv)[i]; return i >= 0 && v > 0 ? v : null; };

function volPacket(ctx) {
  const { inp, session, art, stocks } = ctx, rec = ctx.rec();
  const d = list(stocks).filter((s) => s.iv > 0 && s.ivBefore > 0).map((s) => s.iv - s.ivBefore);
  if (d.length >= DAY_STORY.stocks) {
    const up = d.filter((v) => v > 0).length / d.length, down = d.filter((v) => v < 0).length / d.length;
    rec.put("median", "Median change in 30-day implied volatility", 100 * median(d), "points", { led: "iv", note: "over " + d.length + " stocks" });
    rec.put("up", "Share of stocks whose implied volatility rose", up, "share", { ref: 0.5, led: "ivUp", note: "half is even" });
    rec.put("down", "Share of stocks whose implied volatility fell", down, "share", { ref: 0.5, note: "half is even" });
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
  return { gamma: z.atSpot, flip, field };
}

function dealersPacket(ctx) {
  const { inp, session, art, days } = ctx, rec = ctx.rec();
  for (const [t, key, card] of [["SPY", "spy", inp.spy], ["QQQ", "qqq", inp.qqq]]) {
    const g = gammaOf(card, session), d = days[t];
    if (g.why) { rec.hold(key + "Gamma", t + ": " + g.why); continue; }
    rec.put(key + "Gamma", t + "'s dealers are " + (g.gamma > 0 ? "long" : "short") + " gamma: stock traded for each 1% it moves", g.gamma, "money", { display: SAY.money(Math.abs(g.gamma)), note: g.gamma > 0 ? "long: hedging leans against moves" : "short: hedging adds to moves" });
    if (g.flip === null) { rec.hold(key + "Flip", t + ": the book has no single price where gamma changes sign"); continue; }
    rec.put(key + "Flip", t + "'s gamma flip: where dealer gamma changes sign", g.flip, "price", { grade: 2 });
    if (d) rec.put(key + "Gap", t + "'s close against its gamma flip, in usual days", Math.log(d.close / g.flip) / d.usual, "usual", { grade: 2, led: key + "Gap" });
    if (g.field) art.gamma = [...list(art.gamma), { t, px: d ? d.close : null, flip: g.flip, ...slimField(g.field, d ? d.close : g.flip) }];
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

export function sectorRows(regime, stocks, session) {
  const r = obj(regime), moves = new Map();
  for (const s of stocks || []) {
    if (s.sector === null) continue;
    const m = moves.get(s.sector) || { n: 0, cap: 0, part: 0 };
    m.n += 1; m.cap += s.cap; m.part += s.cap * s.chg;
    moves.set(s.sector, m);
  }
  const nets = r.sessionDate === session ? new Map(list(obj(r.sectors).rows).filter((x) => x && x.status === "ok" && x.sameSession === true && finite(x.ncp) && finite(x.npp)).map((x) => [x.sector, x.ncp - x.npp])) : new Map();
  const total = sum([...nets.values()], Math.abs);
  return [...moves].filter(([, m]) => m.n >= MARKET.sectorStocks).map(([sector, m]) => {
    const net = nets.has(sector) ? nets.get(sector) : null;
    return { sector, move: m.part / m.cap, net, share: net !== null && total > 0 ? Math.abs(net) / total : null };
  }).sort((a, b) => b.move - a.move || byName(a.sector, b.sector));
}

const turnedAgainst = (r) => r.net !== null && r.share >= MARKET.sectorNet && Math.abs(r.move) >= MARKET.sectorMove && wayOf(r.net) !== 0 && wayOf(r.net) !== wayOf(r.move);

function sectorsPacket(ctx) {
  const { inp, session, art, stocks } = ctx, rec = ctx.rec(), rows = sectorRows(inp.regime, stocks, session);
  if (rows.length < 5) return gone("sectors", lateReason("the sectors' rows", obj(inp.regime).sessionDate, session));
  sectorFacts(rec, rows);
  art.sectors = rows.map((r) => [r.sector, Math.round(1e4 * r.move), r.net === null ? null : Math.round(r.net / 1e4) / 100, r.share === null ? null : Math.round(1000 * r.share) / 1000]);
  return packet("sectors", rec, session, { asOf: obj(inp.regime).generatedAt });
}

export function sectorFacts(rec, rows, led = true, by = "weighted by value") {
  const best = rows[0], worst = rows[rows.length - 1], turned = rows.filter(turnedAgainst).sort((a, b) => b.share - a.share || byName(a.sector, b.sector)), top = turned[0];
  rec.put("best", "Best sector", best.sector, "name", {});
  rec.put("bestDay", best.sector + ", " + by, best.move, "move", {});
  rec.put("worst", "Worst sector", worst.sector, "name", {});
  rec.put("worstDay", worst.sector + ", " + by, worst.move, "move", {});
  rec.put("spread", "Best sector less the worst", 100 * (best.move - worst.move), "points", led ? { led: "spread" } : {});
  if (rows.some((r) => r.net !== null)) {
    const down = rows.filter((r) => r.move < 0).length;
    rec.put("fell", "Sectors that fell, of " + rows.length, down, "count", {});
    rec.put("against", "Sectors whose option premium went against their stocks, of " + rows.length, turned.length, "count", led ? { led: "against" } : {});
    if (top) {
      rec.put("turn", "The largest sector whose premium went against its stocks", top.sector, "name", {});
      rec.put("turnNet", ownOf(top.sector) + " net option premium", top.net, "usd", {});
      rec.put("turnDay", ownOf(top.sector) + " stocks, " + by, top.move, "move", {});
      rec.put("turnShare", ownOf(top.sector) + " share of all sectors' net premium", top.share, "share", { ref: 1 / rows.length, note: "an even share is " + SAY.share(1 / rows.length) });
    }
  } else rec.hold("against", "the sectors' option premium did not arrive for this session");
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

function ratesPacket(ctx) {
  const { inp, session } = ctx, rec = ctx.rec(), m = obj(inp.macro), curve = new Map(list(obj(m.rates).curve).filter((r) => Array.isArray(r) && isDay(r[2]) && finite(r[1])).map((r) => [r[0], r]));
  const ten = curve.get("10year"), two = curve.get("2year"), seen = [];
  if (ten) seen.push(ten[2]);
  if (ten && ten[2] === session) {
    rec.put("ten", "The ten-year Treasury yield", ten[1] / 100, "level", { grade: finite(ten[3]) ? 2 : 1, note: finite(ten[3]) ? "a month ago it was " + SAY.level(ten[3] / 100) : null });
    if (finite(ten[3])) rec.put("tenMonth", "The ten-year yield against a month ago", ten[1] - ten[3], "points", {});
    if (two && two[2] === session) rec.put("curve", "The ten-year yield less the two-year", ten[1] - two[1], "points", { note: "below zero is an inverted curve" });
  }
  const pairs = Object.values(obj(obj(m.fx).pairs)).filter((p) => p && p.status === "ok" && Array.isArray(p.last) && isDay(p.last[0]) && finite(p.chg1)), dollar = [];
  for (const [name, p] of Object.entries(obj(obj(m.fx).pairs))) {
    if (!p || p.status !== "ok" || !Array.isArray(p.last) || !finite(p.chg1) || p.last[0] !== session) continue;
    dollar.push(name.startsWith("USD") ? wayOf(p.chg1) : name.endsWith("USD") ? -wayOf(p.chg1) : 0);
  }
  if (pairs.length) seen.push(pairs.map((p) => p.last[0]).sort()[0]);
  if (dollar.length >= 5) rec.put("dollar", "Major currencies the dollar rose against, of " + dollar.length, dollar.filter((v) => v > 0).length / dollar.length, "share", { ref: 0.5 });
  const oil = obj(obj(m.commodities).wti);
  if (oil.status === "ok" && Array.isArray(oil.last) && isDay(oil.last[0])) {
    seen.push(oil.last[0]);
    if (oil.last[0] === session && finite(oil.chg1)) rec.put("crude", "WTI crude", oil.chg1, "move", { grade: 1 });
  }
  if (rec.facts.length) return packet("rates", rec, session, { asOf: m.generatedAt });
  const stop = seen.sort().pop();
  return gone("rates", stop ? "the feed's series stop at " + dayOnSaid(stop) : "the feed gave no dated series", stop || null);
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

export function buildMarketDossier(inputs, { session, generatedAt = null } = {}) {
  if (!isDay(session)) return null;
  const inp = obj(inputs), hist = ledgerOf(inp.prior, session), led = {}, art = {}, base = {};
  const ctx = { inp, session, art, base, days: {}, label: null, stocks: stocksOf(inp.universe, session), rec: () => factRecorder(hist, led) };
  const packets = {};
  for (const kind of MARKET_KINDS) {
    try { packets[kind] = BUILDERS[kind](ctx); } catch (error) { packets[kind] = gone(kind, "this packet could not be built"); if (typeof inp.log === "function") inp.log(kind, error); }
  }
  const cols = Object.fromEntries(Object.keys(LEDGER).map((k) => [k, [...hist.cols[k], whole(led[k]) ? led[k] : null].slice(-MARKET.ledger)]));
  const out = { v: MARKET.v, status: "ok", session, sessionDate: session, slot: "night", generatedAt, order: MARKET_KINDS, label: ctx.label, packets, art, base, hist: { d: [...hist.d, session].slice(-MARKET.ledger), ...cols } };
  return fitMarket({ ...out, print: marketPrint(out) });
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
