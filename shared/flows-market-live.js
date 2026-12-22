import { median } from "./flows-stats.js";
import { previousSession, sessionsBetween } from "./flows-calendar.js";
import { sessionOpen } from "./flows-freshness.js";
import { classOf } from "./flows-floor-funds.js";
import { SECTOR_TIDES } from "./flows-live.js";
import { MARKET, MARKET_KINDS, SAY, calendarFacts, curveOf, factRecorder, flaggedFacts, flaggedRead, gone, isDay, marketPrint, marketReady, packet, pathFacts, sectorFacts, thin } from "./flows-market-dossier.js";

const LIVE_SLOTS = Object.freeze(["mid", "close"]);
const LIVE_NAMES_MIN = 60;

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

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
  const one = (t, key, times, label) => {
    const s = strips.get(t), b = obj(base[t]);
    if (!s) { rec.hold(key, t + "'s price did not arrive"); return null; }
    rec.put(key, label, s.chg, "move", { grade: near, note: b.u > 0 ? "its usual day is " + SAY.level(b.u) : null });
    if (b.u > 0) rec.put(times, t + "'s move" + so + " over its usual day", Math.abs(Math.log(1 + s.chg)) / b.u, "times", { grade: far, ref: 1 });
    return s;
  };
  const q = one("QQQ", "day", "times", "QQQ, the Nasdaq 100 fund"), spy = one("SPY", "spyDay", "spyTimes", "SPY, the S&P 500 fund"), small = one("IWM", "smallDay", "smallTimes", "IWM, the small-company fund");
  if (spy && small) {
    rec.put("sizeGap", "Small companies' day less large companies'", 100 * (small.chg - spy.chg), "points", { grade: near });
    if (base.size > 0) rec.put("sizeTimes", "The small-company gap over its usual size", Math.abs(Math.log((1 + small.chg) / (1 + spy.chg))) / base.size, "times", { grade: far, ref: 1 });
  }
  if (!rec.facts.length) return gone("index", "the live prices did not arrive for this session");
  if (q) art.index = { label: "QQQ", bp: [...list(obj(obj(night.art).index).bp), Math.round(1e4 * q.chg)] };
  return packet("index", rec, session);
}

function breadthLive({ strips, session, slot, art }) {
  const names = [...strips.values()].filter((s) => !classOf(s.t)), n = names.length;
  if (n < LIVE_NAMES_MIN) return null;
  const rec = factRecorder(), so = slot === "mid" ? " so far" : "";
  rec.put("up", "Share of the " + n + " names read live that rose" + so, names.filter((s) => s.chg > 0).length / n, "share", { ref: 0.5, note: "half is even" });
  rec.put("down", "Share of the " + n + " names read live that fell" + so, names.filter((s) => s.chg < 0).length / n, "share", { ref: 0.5, note: "half is even" });
  rec.put("equal", "Their average move" + so + ", every name counted the same", names.reduce((a, s) => a + s.chg, 0) / n, "move", {});
  art.breadth = { n, up: Math.round((1e6 * names.filter((s) => s.chg > 0).length) / n) / 1e6, bp: curveOf(names.map((s) => s.chg), 1e4) };
  return packet("breadth", rec, session);
}

function tideLive({ night, market, session, slot, art }) {
  const t = obj(market.tide), at = list(t.t), net = list(t.net);
  if (market.session !== session || t.status !== "ok" || t.date !== session || !at.length || at.length !== net.length) return null;
  const open = Number(sessionOpen(session)), path = at.map((x, i) => ({ at: Date.parse(x), net: net[i] })).filter((p) => p.at >= open && finite(p.net));
  if (!path.length) return null;
  const rec = factRecorder(), last = path[path.length - 1].net, so = slot === "mid" ? " so far" : "";
  const year = list(obj(obj(night.art).tide).year).filter(finite), below = year.length >= 60 ? year.filter((v) => v < last / 1e6).length / year.length : null;
  rec.put("net", "Net option premium" + so + ": calls less puts, by side of the quote", last, "usd", { grade: slot === "close" && below !== null ? 3 : 2, note: below === null ? null : (below >= 0.5 ? "higher than on " + SAY.share(below) : "lower than on " + SAY.share(1 - below)) + " of the past " + year.length + " closes" });
  if (below !== null) rec.put("year", "Net option premium" + so + " against the past year's closes", below, "pctile", { grade: slot === "close" ? 3 : 1, ref: 0.5, note: "over " + year.length + " sessions" });
  const agree = list(obj(obj(night.packets).tide).facts).find((f) => f.k === "agree");
  if (agree) rec.put("agree", agree.label, agree.v, "share", { grade: 3, ref: 0.5, note: agree.note });
  pathFacts(rec, path, last, slot === "close" ? 2 : 1, year.map((v) => v * 1e6));
  const t0 = path[0].at;
  art.tide = { year: [...year, Math.round(last / 1e6)], t0: new Date(t0).toISOString(), path: thin(path, 40).map((p) => [Math.round((p.at - t0) / 60000), Math.round(p.net / 1e6)]) };
  return packet("tide", rec, session);
}

const LIVE_TENORS = Object.freeze([1, 5, 7, 14, 30, 60, 90, 180, 365]);

function volLive({ vol, strips, session, art }) {
  const rec = factRecorder(), d = [...strips.values()].filter((s) => !classOf(s.t) && s.iv !== null && s.ivBefore !== null).map((s) => s.iv - s.ivBefore);
  if (d.length >= LIVE_NAMES_MIN) {
    rec.put("median", "Median change in 30-day implied volatility", 100 * median(d), "points", { note: "over the " + d.length + " names read live" });
    rec.put("up", "Share of those names whose implied volatility rose", d.filter((v) => v > 0).length / d.length, "share", { ref: 0.5, note: "half is even" });
    rec.put("down", "Share of those names whose implied volatility fell", d.filter((v) => v < 0).length / d.length, "share", { ref: 0.5, note: "half is even" });
    art.iv = { n: d.length, up: Math.round((1e6 * d.filter((v) => v > 0).length) / d.length) / 1e6, pts: curveOf(d, 1000) };
  }
  const row = obj(obj(vol.index).SPY);
  if (vol.session === session && row.status === "ok" && row.date === session) {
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

function sectorsLive({ market, breadth, session, art }) {
  const s = obj(market.sectors), nets = breadth.session === session ? obj(obj(breadth.sectors).rows) : {};
  if (market.session !== session || s.status !== "ok") return null;
  const by = new Map(list(s.rows).filter((r) => r && finite(r.chg)).map((r) => [r.etf, r.chg]));
  const rows = SECTOR_TIDES.filter((x) => by.has(x.etf)).map((x) => ({ sector: x.sector, move: by.get(x.etf), net: lastOf(nets[x.sector]) }));
  if (rows.length < 5) return null;
  const total = rows.reduce((n, r) => n + Math.abs(r.net || 0), 0);
  const ranked = rows.map((r) => ({ ...r, share: r.net !== null && total > 0 ? Math.abs(r.net) / total : null })).sort((a, b) => b.move - a.move || byName(a.sector, b.sector));
  const rec = factRecorder();
  sectorFacts(rec, ranked, false, "by its fund");
  art.sectors = ranked.map((r) => [r.sector, Math.round(1e4 * r.move), r.net === null ? null : Math.round(r.net / 1e4) / 100, r.share === null ? null : Math.round(1000 * r.share) / 1000]);
  return packet("sectors", rec, session);
}

function dealersLive({ night, strips, art }) {
  const p = obj(obj(night.packets).dealers), rec = factRecorder(), base = obj(night.base);
  const old = new Map(list(p.facts).map((f) => [f.k, f]));
  if (!old.size) return null;
  for (const [t, key] of [["SPY", "spy"], ["QQQ", "qqq"]]) {
    const flip = old.get(key + "Flip"), s = strips.get(t), u = obj(base[t]).u;
    const gamma = old.get(key + "Gamma");
    if (gamma) rec.put(key + "Gamma", gamma.label, gamma.v, "money", { grade: 1, note: gamma.note, display: gamma.display });
    if (!flip) continue;
    rec.put(key + "Flip", flip.label, flip.v, "price", { grade: 2 });
    if (s && u > 0) rec.put(key + "Gap", t + "'s price now against that level, in its usual days", Math.log(s.px / flip.v) / u, "usual", { grade: 2 });
  }
  for (const k of ["trade", "expiry", "roll"]) if (old.has(k)) rec.put(k, old.get(k).label, old.get(k).v, old.get(k).unit, { grade: Math.min(2, old.get(k).grade), note: old.get(k).note, display: old.get(k).display });
  if (obj(night.art).gamma) art.gamma = night.art.gamma.map((g) => (strips.get(g.t) ? { ...g, px: strips.get(g.t).px } : g));
  return packet("dealers", rec, p.session, { asOf: p.asOf });
}

function fundsLive(night, session) {
  const p = obj(obj(night.packets).funds);
  if (p.status === "withheld" || !isDay(p.session)) return null;
  const facts = list(p.facts).map((f) => ({ ...f, grade: Math.min(sessionsBetween(f.day || p.session, session) > MARKET.fundLag ? 1 : 2, f.grade) }));
  return { packet: { ...p, facts, usable: facts.some((f) => f.grade >= 2) }, art: list(obj(night.art).funds) };
}

const held = (p) => (p && p.status !== "withheld" ? { ...p, facts: p.facts.map((f) => ({ ...f, grade: Math.min(1, f.grade) })), usable: false } : p);

export function liveMarket(night, rows, { session, slot, now, generatedAt = null } = {}) {
  if (!marketReady(night) || !isDay(session) || !LIVE_SLOTS.includes(slot) || !finite(now) || night.session !== previousSession(session)) return null;
  const r = obj(rows), art = {}, strips = stripsOf(r.strips, session), market = obj(r.market), vol = obj(r.vol), breadth = obj(r.breadth);
  const ctx = { night, strips, market, vol, breadth, session, slot, now, art }, was = obj(night.packets);
  const packets = { ...Object.fromEntries(MARKET_KINDS.map((k) => [k, held(was[k])])) };
  packets.index = indexLive(ctx);
  for (const [kind, build] of [["breadth", breadthLive], ["tide", tideLive], ["vol", volLive], ["sectors", sectorsLive], ["dealers", dealersLive]]) {
    const p = build(ctx);
    if (p) packets[kind] = p;
  }
  const flagged = flaggedRead(r.alerts, session);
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
  const live = ["index", "tide", "sectors"].filter((k) => packets[k].session === session && packets[k].usable);
  if (live.length < 2) return null;
  const out = { v: MARKET.v, session, slot, generatedAt, order: MARKET_KINDS, label: "QQQ", packets, art };
  return { ...out, print: marketPrint(out) };
}
