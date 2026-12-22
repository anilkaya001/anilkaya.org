export const BANDS = Object.freeze({ MAX: 32, REACH: 4, UNIT: 1e-4, PLACES: 1e4 });

const fin = (v) => typeof v === "number" && Number.isFinite(v);

export function packBands(points, sd) {
  const two = (Array.isArray(points) ? points : []).filter((p) => fin(p.K) && fin(p.k) && fin(p.ivBid) && p.ivBid > 0 && fin(p.ivAsk) && p.ivAsk >= p.ivBid && (!(sd > 0) || Math.abs(p.k) <= BANDS.REACH * sd));
  if (!two.length) return null;
  const every = Math.ceil(two.length / BANDS.MAX), from = ((two.length - 1) % every) >> 1, out = { k: [], b: [], w: [] };
  let last = 0;
  for (let i = from; i < two.length; i += every) {
    const at = Math.round(two[i].K * BANDS.PLACES), bid = Math.round(two[i].ivBid / BANDS.UNIT);
    out.k.push((at - last) / BANDS.PLACES);
    out.b.push(bid);
    out.w.push(Math.round(two[i].ivAsk / BANDS.UNIT) - bid);
    last = at;
  }
  return out;
}

export function readBands(code) {
  const { k, b, w } = code && typeof code === "object" ? code : {};
  if (!Array.isArray(k) || !Array.isArray(b) || !Array.isArray(w) || !k.length || k.length !== b.length || k.length !== w.length) return [];
  const out = [];
  let at = 0;
  for (let i = 0; i < k.length; i++) {
    if (!fin(k[i]) || !(b[i] > 0) || !(w[i] >= 0) || (i > 0 && !(k[i] > 0))) return [];
    at += Math.round(k[i] * BANDS.PLACES);
    out.push({ K: at / BANDS.PLACES, lo: b[i] * BANDS.UNIT, hi: (b[i] + w[i]) * BANDS.UNIT });
  }
  return out;
}
