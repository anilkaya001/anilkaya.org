import { SESSION_DAYS, sessionIndex } from "./flows-calendar.js";
import { median, quantileSorted } from "./flows-stats.js";

export const MARKET_YEAR = Object.freeze({ sessions: 250, names: 200, closes: 200, sectorNames: 5, placed: 40, rungs: 21, vol: 40, sinceMin: 15, yearMin: 240 });

const DAY_MS = 86400000;
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const list = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const blank = (n) => new Float64Array(n).fill(NaN);

function axisOf(session, sessions) {
  const end = sessionIndex(session);
  if (end === null || end < sessions) return null;
  const days = SESSION_DAYS.slice(end - sessions, end + 1);
  return { days, at: new Map(days.map((d, i) => [d, i])), epoch: new Map(days.map((d, i) => [Date.parse(d + "T00:00:00Z") / DAY_MS, i])) };
}

function closesInto(px, broken, card, at) {
  const context = obj(obj(obj(card).panels).context);
  px.fill(0);
  broken.fill(0);
  let n = 0;
  for (const r of list(context.candles)) {
    const i = Array.isArray(r) ? at.get(r[0]) : undefined;
    if (i !== undefined && r[4] > 0) { if (px[i] === 0) n += 1; px[i] = r[4]; }
  }
  for (const b of list(context.breaks)) { const i = at.get(obj(b).date); if (i !== undefined) broken[i] = 1; }
  return n;
}

function volInto(iv, card, at) {
  iv.fill(0);
  for (const r of list(obj(obj(obj(obj(card).panels).volContext).ivRank).rows)) { const i = at.get(obj(r).date); if (i !== undefined && r.vol > 0) iv[i] = r.vol; }
}

function premiumInto(net, gross, hist, epoch) {
  net.fill(NaN);
  gross.fill(NaN);
  const h = obj(hist), v = obj(h.volume), bb = obj(v.bb), calls = list(obj(v.lcp).x), puts = list(obj(v.lpp).x), xs = list(bb.x), scale = 10 ** (finite(bb.s) ? bb.s : NaN), base = Date.parse(h.d0 + "T00:00:00Z") / DAY_MS;
  if (!finite(scale) || !finite(base)) return;
  list(h.dd).forEach((n, k) => {
    const i = epoch.get(base + n);
    if (i === undefined || !finite(xs[k]) || !finite(calls[k]) || !finite(puts[k])) return;
    net[i] = xs[k] * scale;
    gross[i] = 10 ** (calls[k] / 1000) + 10 ** (puts[k] / 1000);
  });
}

export function marketYear({ stocks, session, cardOf, histOf = () => null } = {}, { names = MARKET_YEAR.names, sessions = MARKET_YEAR.sessions } = {}) {
  const axis = axisOf(session, sessions);
  if (!axis || !Array.isArray(stocks) || typeof cardOf !== "function") return null;
  const T = sessions + 1, sectors = [...new Set(stocks.map((s) => s.sector).filter(Boolean))].sort(byName), S = sectors.length, slot = new Map(sectors.map((s, k) => [s, k]));
  const px = new Float64Array(T), broken = new Uint8Array(T), iv = new Float64Array(T), net = blank(T), gross = blank(T);
  const n = new Int32Array(T), rose = new Int32Array(T), fell = new Int32Array(T), sum = new Float64Array(T), dv = Array.from({ length: T }, () => []);
  const sn = new Int32Array(S * T), scap = new Float64Array(S * T), spart = new Float64Array(S * T), snet = new Float64Array(S * T), sgross = new Float64Array(S * T);
  let used = 0;
  for (const s of stocks) {
    const card = cardOf(s.t);
    if (!card || card.sessionDate !== session || closesInto(px, broken, card, axis.at) < MARKET_YEAR.closes || !(px[T - 1] > 0)) continue;
    used += 1;
    volInto(iv, card, axis.at);
    premiumInto(net, gross, histOf(s.t), axis.epoch);
    const own = slot.has(s.sector) ? slot.get(s.sector) * T : -1, perShare = s.cap / px[T - 1];
    for (let i = 1; i < T; i++) {
      if (iv[i] > 0 && iv[i - 1] > 0) dv[i].push(iv[i] - iv[i - 1]);
      if (own >= 0 && gross[i] > 0) { snet[own + i] += net[i]; sgross[own + i] += gross[i]; }
      if (!(px[i] > 0) || !(px[i - 1] > 0) || broken[i] || broken[i - 1]) continue;
      const r = px[i] / px[i - 1] - 1, cap = perShare * px[i - 1];
      n[i] += 1;
      sum[i] += r;
      if (r > 0) rose[i] += 1; else if (r < 0) fell[i] += 1;
      if (own >= 0) { sn[own + i] += 1; scap[own + i] += cap; spart[own + i] += cap * r; }
    }
  }
  if (used < names) return null;
  const col = () => blank(sessions), out = { session, names: used, days: axis.days.slice(1), up: col(), down: col(), equal: col(), iv: col(), ivUp: col(), ivDown: col(), spread: col(), hi: col(), lo: col(), sectors, moves: sectors.map(col), lean: sectors.map(col) };
  for (let i = 1; i < T; i++) {
    const j = i - 1, enough = Math.max(names / 2, 1);
    if (n[i] >= enough) { out.up[j] = rose[i] / n[i]; out.down[j] = fell[i] / n[i]; out.equal[j] = sum[i] / n[i]; }
    if (dv[i].length >= enough) { out.iv[j] = 100 * median(dv[i]); out.ivUp[j] = dv[i].filter((v) => v > 0).length / dv[i].length; out.ivDown[j] = dv[i].filter((v) => v < 0).length / dv[i].length; }
    let hi = -Infinity, lo = Infinity, many = 0;
    for (let k = 0; k < S; k++) {
      const at = k * T + i;
      if (sgross[at] > 0) out.lean[k][j] = snet[at] / sgross[at];
      if (sn[at] < MARKET_YEAR.sectorNames) continue;
      const move = spart[at] / scap[at];
      out.moves[k][j] = move;
      many += 1;
      if (move > hi) hi = move;
      if (move < lo) lo = move;
    }
    if (many >= 3) { out.hi[j] = hi; out.lo[j] = lo; out.spread[j] = 100 * (hi - lo); }
  }
  return out;
}

export function placeAt(col, j = col.length - 1, { least = MARKET_YEAR.placed } = {}) {
  const now = col[j];
  if (!finite(now)) return null;
  let n = 0, below = 0;
  for (let i = 0; i < col.length; i++) {
    if (i === j || !finite(col[i])) continue;
    n += 1;
    if (col[i] < now) below += 1; else if (col[i] === now) below += 0.5;
  }
  return n >= least ? { p: Math.round((1000 * below) / n) / 1000, n } : null;
}

export function rungsOf(col, scale = 1000) {
  const xs = Array.from(col.slice(0, -1)).filter(finite).sort((a, b) => a - b);
  return xs.length < MARKET_YEAR.placed ? null : Array.from({ length: MARKET_YEAR.rungs }, (_, i) => Math.round(scale * quantileSorted(xs, i / (MARKET_YEAR.rungs - 1))));
}

export function sinceAt(col, days, way) {
  const j = col.length - 1, now = col[j];
  if (!finite(now)) return null;
  let i = j - 1;
  while (i >= 0 && !(finite(col[i]) && (way > 0 ? col[i] >= now : col[i] <= now))) i -= 1;
  return { day: i >= 0 ? days[i] : null, sessions: j - Math.max(i, 0) };
}

export function volFit(iv, index) {
  const at = [];
  for (let i = 0; i < iv.length - 1; i++) if (finite(iv[i]) && finite(index[i])) at.push(i);
  if (at.length < MARKET_YEAR.vol) return null;
  const mx = at.reduce((a, i) => a + index[i], 0) / at.length, my = at.reduce((a, i) => a + iv[i], 0) / at.length;
  let sxx = 0, sxy = 0;
  for (const i of at) { sxx += (index[i] - mx) ** 2; sxy += (index[i] - mx) * (iv[i] - my); }
  if (!(sxx > 0)) return null;
  const slope = sxy / sxx, base = my - slope * mx, extra = blank(iv.length);
  for (let i = 0; i < iv.length; i++) if (finite(iv[i]) && finite(index[i])) extra[i] = iv[i] - base - slope * index[i];
  return { slope, base, n: at.length, extra };
}
