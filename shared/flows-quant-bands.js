export const BANDS = Object.freeze({ MAX: 32, REACH: 4, UNIT: 1e-4, PLACES: 1e4 });

const fin = (v) => typeof v === "number" && Number.isFinite(v);

const spread = (list, room) => Array.from({ length: room }, (_, i) => list[Math.round(i * (list.length - 1) / (room - 1))]);

function chosen(two, missed) {
  if (two.length <= BANDS.MAX) return two;
  const out = two.filter(missed);
  if (out.length > BANDS.MAX - 2) return spread(two, BANDS.MAX);
  return [...out, ...spread(two.filter((p) => !missed(p)), BANDS.MAX - out.length)].sort((a, b) => a.k - b.k);
}

export function packBands(points, sd, missed = () => false) {
  const two = (Array.isArray(points) ? points : []).filter((p) => fin(p.K) && fin(p.k) && fin(p.ivBid) && p.ivBid > 0 && fin(p.ivAsk) && p.ivAsk >= p.ivBid && (!(sd > 0) || Math.abs(p.k) <= BANDS.REACH * sd));
  if (!two.length) return null;
  const out = { k: [], b: [], w: [] };
  let last = 0;
  for (const p of chosen(two, missed)) {
    const at = Math.round(p.K * BANDS.PLACES), bid = Math.round(p.ivBid / BANDS.UNIT);
    out.k.push((at - last) / BANDS.PLACES);
    out.b.push(bid);
    out.w.push(Math.round(p.ivAsk / BANDS.UNIT) - bid);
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
