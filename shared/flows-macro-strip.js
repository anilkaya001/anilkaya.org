export const STRIP_POINTS = 42;
export const STRIP_ORDER = Object.freeze(["10Y", "2s10s", "EURUSD", "USDJPY", "CL", "BTC", "GC", "NG", "GBPUSD", "SI"]);

const finite = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const day = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

function priced(k, kind, x) {
  if (!x || x.status !== "ok" || !Array.isArray(x.last)) return null;
  const v = finite(x.last[1]), d = day(x.last[0]);
  if (v === null || d === null) return null;
  const sp = (Array.isArray(x.spark) ? x.spark : []).map((p) => (Array.isArray(p) ? finite(p[1]) : null)).filter((p) => p !== null).slice(-STRIP_POINTS);
  return { k, kind, v, d, chg: finite(x.chg1), sp: sp.length > 1 ? sp : [] };
}

export function macroStrip(payload) {
  const m = payload && typeof payload === "object" ? payload : {}, rates = m.rates && m.rates.status === "ok" ? m.rates : null;
  const curve = new Map((rates && Array.isArray(rates.curve) ? rates.curve : []).filter(Array.isArray).map((r) => [r[0], r]));
  const pairs = (m.fx && m.fx.pairs) || {}, products = (m.futures && m.futures.products) || {}, coins = m.crypto || {};
  const make = {
    "10Y": () => {
      const r = curve.get("10year"), v = r ? finite(r[1]) : null, d = r ? day(r[2]) : null;
      return v === null || d === null ? null : { k: "10Y", kind: "yield", v, d, was: finite(r[3]), ago: finite(r[5]) };
    },
    "2s10s": () => {
      const a = curve.get("2year"), b = curve.get("10year"), lo = a ? finite(a[1]) : null, hi = b ? finite(b[1]) : null;
      if (lo === null || hi === null || day(a[2]) === null || a[2] !== b[2]) return null;
      return { k: "2s10s", kind: "spread", v: Math.round((hi - lo) * 1e4) / 100, d: b[2], curve: [...curve.values()].map((r) => finite(r[1])).filter((q) => q !== null) };
    },
    BTC: () => priced("BTC", "coin", coins.BTC),
  };
  for (const k of ["EURUSD", "USDJPY", "GBPUSD"]) make[k] = () => priced(k, "fx", pairs[k]);
  for (const k of ["CL", "GC", "NG", "SI"]) make[k] = () => priced(k, "future", products[k]);
  return STRIP_ORDER.map((k) => make[k]()).filter(Boolean);
}
