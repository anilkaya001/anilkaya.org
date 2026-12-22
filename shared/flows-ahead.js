const fin = (v) => typeof v === "number" && Number.isFinite(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const round = (v) => Math.round(v * 1e5) / 1e5;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export const AHEAD_FUNDS = Object.freeze(["SPY", "QQQ", "IWM"]);

export const AHEAD_NAMES_MAX = 200;

export function pricedDays(expiries) {
  const seen = new Map();
  for (const r of Array.isArray(expiries) ? expiries : []) {
    const iv = isObject(r) && isObject(r.smile) ? r.smile.atmIv : null;
    if (!fin(iv) || iv <= 0 || !fin(r.T) || r.T <= 0 || !Number.isInteger(r.sessions) || r.sessions < 1 || !DAY.test(String(r.expiry)) || seen.has(r.sessions)) continue;
    seen.set(r.sessions, { n: r.sessions, until: r.expiry, w: iv * iv * r.T });
  }
  const out = [];
  let from = 0, w = 0;
  for (const p of [...seen.values()].sort((a, b) => a.n - b.n)) {
    const v = (p.w - w) / (p.n - from);
    out.push([from, p.n, p.until, v > 0 ? round(Math.sqrt(v)) : null]);
    from = p.n;
    w = p.w;
  }
  return out;
}

export function reportMove(event, date) {
  return isObject(event) && event.date === date && fin(event.jq) && event.jq > 0 ? round(event.jq) : null;
}

export function reportNames(events) {
  const rows = isObject(events) && Array.isArray(events.rows) ? events.rows : [], out = new Map();
  for (const r of rows) if (isObject(r) && typeof r.t === "string" && r.t && DAY.test(String(r.d)) && !out.has(r.t) && out.size < AHEAD_NAMES_MAX) out.set(r.t, r.d);
  return out;
}

export function aheadBody(names, funds, cards) {
  const own = {}, reports = {};
  let session = null;
  for (const t of AHEAD_FUNDS) {
    const got = funds.get(t), days = got ? pricedDays(got.part) : [];
    own[t] = days.length ? { session: got.session || null, days } : { session: got ? got.session || null : null, days: [], why: got ? "no_expiry" : "no_card" };
    if (days.length && got.session && (session === null || got.session > session)) session = got.session;
  }
  for (const [t, d] of names) {
    const got = cards.get(t), j = got ? reportMove(got.part, d) : null;
    if (j !== null) reports[t] = j;
  }
  const n = Object.keys(reports).length;
  return { v: 1, status: session === null && !n ? "unavailable" : "ok", session, funds: own, reports, priced: n, of: names.size };
}
