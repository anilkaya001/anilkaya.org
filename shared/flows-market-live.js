import { median } from "./flows-stats.js";
import { clock } from "./flows-time.js";
import { previousSession, sessionsBetween } from "./flows-calendar.js";
import { sessionClose, sessionOpen } from "./flows-freshness.js";
import { classOf } from "./flows-floor-funds.js";
import { SECTOR_TIDES } from "./flows-live.js";
import { TIDE_CLOSE_SLACK_MIN } from "./flows-tide-daily.js";
import { placeOn } from "./flows-market-past.js";
import { MARKET, MARKET_KINDS, SAY, calendarFacts, curveOf, factRecorder, flaggedFacts, flaggedRead, gone, isDay, marketPrint, marketReady, packet, pathFacts, sectorArt, sectorFacts, sweepSectors, thin, withPremium } from "./flows-market-dossier.js";

const LIVE_SLOTS = Object.freeze(["mid", "close"]);
const LIVE_NAMES_MIN = 60;
export const LIVE_AGE = Object.freeze({ closeMin: TIDE_CLOSE_SLACK_MIN, midMin: Object.freeze({ market: 15, funds: 15, strips: 25, vol: 25, breadth: 25, alerts: 25 }), barMin: 25, nights: 3 });

const MINUTE = 60000;
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);

function lateAt(at, allowed, { slot, session, now }) {
  const least = slot === "close" ? Number(sessionClose(session)) - LIVE_AGE.closeMin * MINUTE : now - allowed * MINUTE;
  return finite(at) && at >= least ? null : finite(at) ? "last read at " + clock(at) : "not dated";
}
const readOf = (row) => Date.parse(obj(obj(row).fresh).readAt || obj(row).readAt || "");

function stripsOf(strips, session) {
  const s = obj(strips), fields = list(s.fields), at = (k) => fields.indexOf(k), rows = obj(s.rows), out = new Map();
  if (s.session !== session || at("px") < 0 || at("chg") < 0) return out;
  for (const [t, r] of Object.entries(rows)) {
    if (!Array.isArray(r) || !(r[at("px")] > 0) || !finite(r[at("chg")])) continue;
    const iv = r[at("iv30")], before = r[at("iv30p")];
    out.set(t, { t, px: r[at("px")], chg: r[at("chg")], iv: iv > 0 ? iv : null, ivBefore: before > 0 ? before : null });
  }
  return out;
}

function indexLive({ night, strips, session, slot, art }) {
  const rec = factRecorder(), base = obj(night.base), far = slot === "close" ? 3 : 2, near = slot === "close" ? 3 : 2, so = slot === "mid" ? " so far" : "";
  const one = (t, stem, key, label) => {
    const s = strips.get(t), b = obj(base[t]), size = s ? Math.abs(Math.log(1 + s.chg)) : 0;
    if (!s) { rec.hold(key, t + "'s price did not arrive"); return null; }
    rec.put(key, label, s.chg, "move", { grade: near, note: b.u > 0 ? "its usual day is " + SAY.level(b.u) : null });
    if (b.u > 0) rec.put(stem + (stem ? "Times" : "times"), t + "'s move" + so + " over a usual day of its year", size / b.u, "times", { grade: far, ref: 1 });
    if (b.m > 0) rec.put(stem + (stem ? "Month" : "month"), t + "'s move" + so + " over a usual day of its past month", size / b.m, "times", { grade: far, ref: 1 });
    return s;
  };
  const q = one("QQQ", "", "day", "Nasdaq 100, read from its fund QQQ"), spy = one("SPY", "spy", "spyDay", "SPY, the S&P 500 fund"), small = one("IWM", "small", "smallDay", "IWM, the small-company fund");
  if (spy && small) {
    rec.put("sizeGap", "Small companies' day less large companies'", 100 * (small.chg - spy.chg), "points", { grade: near });
    if (base.size > 0) rec.put("sizeTimes", "The small-company gap over its usual size", Math.abs(Math.log((1 + small.chg) / (1 + spy.chg))) / base.size, "times", { grade: far, ref: 1 });
  }
  if (!rec.facts.length) return gone("index", "the live prices did not arrive for this session");
  if (q) art.index = { label: "Nasdaq 100", bp: [...list(obj(obj(night.art).index).bp), Math.round(1e4 * q.chg)] };
  return packet("index", rec, session);
}

const placed = (rungs, v, slot, n = 250) => { const p = slot === "close" ? placeOn(rungs, 1000 * v) : null; return p === null ? null : { p, n }; };

function breadthLive({ night, strips, session, slot, art }) {
  const names = [...strips.values()].filter((s) => !classOf(s.t)), n = names.length;
  if (n < LIVE_NAMES_MIN) return null;
  const rec = factRecorder(), so = slot === "mid" ? " so far" : "", up = names.filter((s) => s.chg > 0).length / n, down = names.filter((s) => s.chg < 0).length / n, at = placed(obj(night.yard).up, up, slot), side = at ? (up >= down ? at.p : 1 - at.p) : null;
  rec.put("n", "Names read live, most of them large", n, "count", { grade: 3 });
  rec.put("up", "Share of the " + n + " names read live that rose" + so, up, "share", { grade: 2, ref: 0.5, place: at, note: "half is even" });
  rec.put("down", "Share of the " + n + " names read live that fell" + so, down, "share", { grade: 2, ref: 0.5, place: at ? { p: Math.round(1000 * (1 - at.p)) / 1000, n: at.n } : null, note: "half is even" });
  if (side !== null && side >= 0.5) rec.put("wider", "Past sessions on which fewer of these names " + (up >= down ? "rose" : "fell"), side, "share", { grade: 2, ref: 0.5, note: "over a year of these names' closes" });
  rec.put("equal", "Their average move" + so + ", every name counted the same", names.reduce((a, s) => a + s.chg, 0) / n, "move", {});
  art.breadth = { n, up: Math.round(1e6 * up) / 1e6, bp: curveOf(names.map((s) => s.chg), 1e4), ...(at ? { year: list(night.yard.up) } : {}) };
  return packet("breadth", rec, session);
}

function tideLive(ctx) {
  const { night, market, session, slot, art, why } = ctx, t = obj(market.tide), at = list(t.t), net = list(t.net);
  if (market.session !== session || t.status !== "ok" || t.date !== session || !at.length || at.length !== net.length) return null;
  const open = Number(sessionOpen(session)), path = at.map((x, i) => ({ at: Date.parse(x), net: net[i] })).filter((p) => p.at >= open && finite(p.net));
  if (!path.length) return null;
  const late = why.market || lateAt(path[path.length - 1].at, LIVE_AGE.barMin, ctx);
  if (late) return gone("tide", "the premium path was " + late, session);
  const rec = factRecorder(), last = path[path.length - 1].net, so = slot === "mid" ? " so far" : "";
  const year = list(obj(obj(night.art).tide).year).filter(finite), below = year.length >= 60 ? year.filter((v) => v < last / 1e6).length / year.length : null, size = year.length >= 60 ? year.filter((v) => Math.abs(v) < Math.abs(last) / 1e6).length / year.length : null, g = slot === "close" ? 3 : 1;
  rec.put("net", "Net option premium" + so + ": calls less puts, by side of the quote", last, "usd", { grade: slot === "close" && below !== null ? 3 : 2, note: below === null ? null : (below >= 0.5 ? "higher than on " + SAY.share(below) : "lower than on " + SAY.share(1 - below)) + " of the past " + year.length + " closes" });
  if (below !== null) rec.put("year", "Net option premium" + so + " against the past year's closes", below, "pctile", { grade: g, ref: 0.5, note: "over " + year.length + " sessions" });
  if (size !== null) rec.put("size", "Past closes whose net premium was smaller, either way", size, "share", { grade: g, ref: 0.2, note: "over " + year.length + " sessions" });
  const agree = list(obj(obj(night.packets).tide).facts).find((f) => f.k === "agree");
  if (agree) rec.put("agree", agree.label, agree.v, "share", { grade: 3, ref: 0.5, note: agree.note });
  pathFacts(rec, path, last, slot === "close" ? 2 : 1, year.map((v) => v * 1e6));
  const t0 = path[0].at;
  art.tide = { year: [...year, Math.round(last / 1e6)], t0: new Date(t0).toISOString(), path: thin(path, 40).map((p) => [Math.round((p.at - t0) / MINUTE), Math.round(p.net / 1e6)]) };
  return packet("tide", rec, session, { asOf: new Date(path[path.length - 1].at).toISOString() });
}

const LIVE_TENORS = Object.freeze([1, 5, 7, 14, 30, 60, 90, 180, 365]);

function volLive({ night, vol, strips, session, slot, art, why, day }) {
  const rec = factRecorder(), d = [...strips.values()].filter((s) => !classOf(s.t) && s.iv !== null && s.ivBefore !== null).map((s) => s.iv - s.ivBefore);
  if (d.length >= LIVE_NAMES_MIN) {
    const mid = 100 * median(d), yard = obj(night.yard), fit = slot === "close" && finite(day) ? list(yard.fit) : [], usual = fit.length === 3 ? fit[1] + fit[0] * 100 * day : null, at = usual === null ? null : placed(yard.extra, mid - usual, slot, fit[2]);
    rec.put("median", "Median change in 30-day implied volatility", mid, "points", { grade: 2, place: placed(yard.iv, mid, slot, fit[2]), note: "over the " + d.length + " names read live" });
    if (at) {
      rec.put("usual", "The change such a day in the index usually brings", usual, "points", { note: "a line through " + fit[2] + " sessions of these names" });
      rec.put("extra", "The change beyond what such a day usually brings", mid - usual, "points", { grade: 2, place: at });
    }
    rec.put("up", "Share of those names whose implied volatility rose", d.filter((v) => v > 0).length / d.length, "share", { ref: 0.5, note: "half is even" });
    rec.put("down", "Share of those names whose implied volatility fell", d.filter((v) => v < 0).length / d.length, "share", { ref: 0.5, note: "half is even" });
    art.iv = { n: d.length, up: Math.round((1e6 * d.filter((v) => v > 0).length) / d.length) / 1e6, pts: curveOf(d, 1000) };
  }
  const row = obj(obj(vol.index).SPY);
  if (!why.vol && vol.session === session && row.status === "ok" && row.date === session) {
    if (row.v30 > 0) rec.put("spy", "SPY's 30-day implied volatility", row.v30, "level", { grade: row.rv > 0 ? 2 : 1, note: row.rv > 0 ? "the past month realised " + SAY.level(row.rv) : null });
    if (row.v30 > 0 && row.v90 > 0) rec.put("slope", "SPY's 90-day implied volatility less its 30-day", 100 * (row.v90 - row.v30), "points", { note: "above zero is the usual upward curve" });
    if (row.v30 > 0 && row.rv > 0) rec.put("premium", "SPY's implied volatility less the past month's realised", 100 * (row.v30 - row.rv), "points", { note: "the past month realised " + SAY.level(row.rv) });
    if (row.v30 > 0 && row.rv > 0) rec.put("past", "SPY's realised volatility over the past month", row.rv, "level", { note: "options price " + SAY.level(row.v30) });
    const x = LIVE_TENORS.filter((n) => row["v" + n] > 0);
    if (x.length > 3) art.term = [{ t: "SPY", x, iv: x.map((n) => Math.round(1000 * row["v" + n])) }];
  }
  return rec.facts.length ? packet("vol", rec, session) : null;
}

const lastOf = (row) => { const v = obj(row), net = list(v.net); return v.status === "ok" && finite(net[net.length - 1]) ? net[net.length - 1] : null; };

function sectorsLive({ night, market, breadth, funds, session, slot, art, why, day }) {
  const s = obj(market.sectors);
  if (why.market || market.session !== session || s.status !== "ok") return null;
  const by = new Map(list(s.rows).filter((r) => r && finite(r.chg)).map((r) => [r.etf, r.chg])), nets = !why.breadth && breadth.session === session ? obj(obj(breadth.sectors).rows) : {};
  const rows = SECTOR_TIDES.filter((x) => by.has(x.etf)).map((x) => ({ sector: x.sector, move: by.get(x.etf) }));
  if (rows.length < 5) return null;
  const tides = new Map(SECTOR_TIDES.map((x) => [x.sector, lastOf(nets[x.sector])]).filter(([, v]) => v !== null));
  const ranked = withPremium(rows, why.funds ? new Map() : sweepSectors(funds, session), tides), rec = factRecorder(), yard = obj(night.yard), best = ranked[0], worst = ranked[ranked.length - 1], known = finite(day) ? day : null;
  sectorFacts(rec, ranked, { by: "by its fund", day: known, spread: placed(yard.spread, 100 * (best.move - worst.move), slot), ...(known === null ? {} : { ahead: placed(yard.ahead, 100 * (best.move - known), slot), behind: placed(yard.behind, 100 * (known - worst.move), slot) }) });
  art.sectors = sectorArt(ranked);
  if (rec.facts.some((f) => f.k === "wider")) art.gap = list(yard.spread);
  return packet("sectors", rec, session);
}

function dealersLive({ night, strips, session, art }) {
  const p = obj(obj(night.packets).dealers), rec = factRecorder(), base = obj(night.base), fresh = night.session === previousSession(session);
  const old = new Map(list(p.facts).map((f) => [f.k, f])), carry = (k, grade) => { const f = old.get(k); if (f) rec.put(k, f.label, f.v, f.unit, { grade: Math.min(fresh ? grade : 1, f.grade), note: f.note, display: f.display }); return f; };
  if (!old.size) return null;
  for (const [t, key] of [["SPY", "spy"], ["QQQ", "qqq"]]) {
    const s = strips.get(t), u = obj(base[t]).u;
    carry(key + "Gamma", 1);
    carry(key + "Before", 1);
    const flip = carry(key + "Flip", 2);
    if (flip && s && u > 0) rec.put(key + "Gap", t + "'s price now against that level, in its usual days", Math.log(s.px / flip.v) / u, "usual", { grade: Math.min(fresh ? 2 : 1, flip.grade) });
  }
  for (const k of ["trade", "expiry", "roll"]) carry(k, 2);
  if (obj(night.art).gamma) art.gamma = night.art.gamma.map((g) => (strips.get(g.t) ? { ...g, was: g.px, px: strips.get(g.t).px } : g));
  return packet("dealers", rec, p.session, { asOf: p.asOf });
}

function fundsLive(night, session) {
  const p = obj(obj(night.packets).funds);
  if (p.status === "withheld" || !isDay(p.session)) return null;
  const facts = list(p.facts).map((f) => ({ ...f, grade: Math.min(sessionsBetween(f.day || p.session, session) > MARKET.fundLag ? 1 : 2, f.grade) }));
  return { packet: { ...p, facts, usable: facts.some((f) => f.grade >= 2) }, art: list(obj(night.art).funds) };
}

const held = (p) => (p && p.status !== "withheld" ? { ...p, facts: p.facts.map((f) => ({ ...f, grade: Math.min(1, f.grade) })), usable: false } : p);

const nightsBack = (night, session) => { const n = isDay(night) && night < session ? sessionsBetween(night, session) : null; return n !== null && n >= 1 && n <= LIVE_AGE.nights ? n : null; };

export function liveMarket(night, rows, { session, slot, now, generatedAt = null } = {}) {
  if (!marketReady(night) || !isDay(session) || !LIVE_SLOTS.includes(slot) || !finite(now)) return null;
  const back = nightsBack(night.session, session);
  if (back === null) return null;
  const r = obj(rows), art = {}, when = { slot, session, now }, why = Object.fromEntries(Object.entries(LIVE_AGE.midMin).map(([k, allowed]) => [k, lateAt(readOf(r[k]), allowed, when)]));
  const strips = why.strips ? new Map() : stripsOf(r.strips, session), market = obj(r.market), quote = strips.get("QQQ");
  const ctx = { ...when, night, strips, market, vol: obj(r.vol), breadth: obj(r.breadth), funds: obj(r.funds), art, why, day: quote ? quote.chg : null }, was = obj(night.packets);
  const packets = { ...Object.fromEntries(MARKET_KINDS.map((k) => [k, held(was[k])])) };
  packets.index = why.strips && obj(r.strips).session === session ? gone("index", "the live prices were " + why.strips, session) : indexLive(ctx);
  for (const [kind, build] of [["breadth", breadthLive], ["tide", tideLive], ["vol", volLive], ["sectors", sectorsLive], ["dealers", dealersLive]]) {
    const p = build(ctx);
    if (p) packets[kind] = p;
  }
  const flagged = why.alerts ? null : flaggedRead(r.alerts, session);
  if (flagged) {
    const rec = factRecorder();
    flaggedFacts(rec, flagged, false);
    packets.flagged = packet("flagged", rec, session, { asOf: obj(r.alerts).readAt });
    art.flagged = { n: flagged.n, five: Math.round(1e6 * flagged.five) / 1e6, bars: flagged.bars.map(([t, s]) => [t, Math.round(1000 * s) / 1000]) };
  }
  const days = list(obj(night.art).calendar).filter((d) => d && (slot === "mid" ? d.d >= session : d.d > session));
  if (days.length) {
    const rec = factRecorder();
    calendarFacts(rec, days, now, days[0].d === session);
    art.calendar = days;
    packets.calendar = packet("calendar", rec, session, { asOf: obj(was.calendar).asOf });
  }
  const funds = fundsLive(night, session);
  if (funds) packets.funds = funds.packet;
  if (funds && funds.art.length) art.funds = funds.art;
  if (obj(night.art).groups) art.groups = night.art.groups;
  const live = (k) => packets[k].session === session && packets[k].usable;
  if (!live("index") || !["tide", "sectors", "breadth"].some(live)) return null;
  const late = ["tide"].filter((k) => !live(k));
  const out = { v: MARKET.v, session, slot, generatedAt, order: MARKET_KINDS, label: "Nasdaq 100", packets, art, ...(night.past ? { past: night.past } : {}), ...(late.length ? { late } : {}), ...(back > 1 ? { night: night.session } : {}) };
  return { ...out, print: marketPrint(out) };
}
