export const SKY_VERSION = 1;
export const SKY = Object.freeze({
  MIN_SESSIONS: 60, MIN_NAMES: 30,
  LEVEL: 0.25, HEAVY: 0.8, NARROW: 0.45, BROAD: 0.6, CALM: 33, ROUGH: 60,
  KEEP_DAYS: 4, FLOOR: 0.45, HUE_FROM: 0.12, HUE_SPAN: 0.33,
});
export const SKY_IDS = Object.freeze({
  nightly: Object.freeze(["tide-daily", "market"]),
  live: Object.freeze(["live:market", "live:strips"]),
});
export const SKY_COOKIE = "fx_sky";
export const SKY_WHY = Object.freeze({
  "no-year": "Too few sessions are stored to rank the tide.",
  "no-session": "No session's tide has been read yet.",
  "no-names": "Too few names are read this session to count.",
  "no-iv": "Too few names carry an IV rank this session.",
  "no-side": "The tide is exactly level, so no side leads.",
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const day = (v) => (typeof v === "string" && DAY.test(v) ? v : null);
const text = (v) => (typeof v === "string" && v ? v : null);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (v, p) => { const k = 10 ** p; return Math.round(v * k) / k; };

export function rankOf(values, v) {
  if (!values.length) return null;
  let below = 0, same = 0;
  for (const s of values) { if (s < v) below++; else if (s === v) same++; }
  return (below + same / 2) / values.length;
}

export function middleOf(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function tideWord(tau) {
  const a = Math.abs(tau);
  if (a < SKY.LEVEL) return "Level tide";
  if (a >= SKY.HEAVY) return tau < 0 ? "Heavy bearish tide" : "Heavy bullish tide";
  return tau < 0 ? "Bearish tide" : "Bullish tide";
}
export const reachWord = (share) => (share < SKY.NARROW ? "narrow" : share > SKY.BROAD ? "broad" : "mixed");
export const calmWord = (rank) => (rank < SKY.CALM ? "calm" : rank > SKY.ROUGH ? "rough" : "unsettled");

function yearOf(row) {
  if (!row || row.status !== "ok" || !Array.isArray(row.cols) || !Array.isArray(row.days)) return null;
  const dAt = row.cols.indexOf("d"), nAt = row.cols.indexOf("net");
  if (dAt < 0 || nAt < 0) return null;
  const days = [];
  for (const r of row.days) {
    const d = Array.isArray(r) ? day(r[dAt]) : null, v = Array.isArray(r) ? num(r[nAt]) : null;
    if (d && v !== null) days.push({ d, v });
  }
  return days.length >= SKY.MIN_SESSIONS ? days : null;
}

function liveOf(rows) {
  const m = rows["live:market"], tide = m && m.tide, session = day(m && m.session);
  if (!session || !tide || tide.status !== "ok" || !Array.isArray(tide.net)) return null;
  let net = null, asOf = null;
  for (let i = tide.net.length - 1; i >= 0 && net === null; i--) {
    net = num(tide.net[i]);
    if (net !== null) asOf = text(Array.isArray(tide.t) ? tide.t[i] : null);
  }
  if (net === null) return null;
  const s = rows["live:strips"], same = s && s.session === session && Array.isArray(s.fields) && s.rows && typeof s.rows === "object";
  const nAt = same ? s.fields.indexOf("net") : -1, rAt = same ? s.fields.indexOf("ivRank") : -1;
  let up = 0, down = 0;
  const ranks = [];
  for (const row of same ? Object.values(s.rows) : []) {
    if (!Array.isArray(row)) continue;
    const v = nAt < 0 ? null : num(row[nAt]), r = rAt < 0 ? null : num(row[rAt]);
    if (v !== null && v > 0) up++;
    if (v !== null && v < 0) down++;
    if (r !== null && r >= 0 && r <= 100) ranks.push(r);
  }
  return { basis: "live", session, asOf, net, up, down, iv: ranks.length ? { rank: middleOf(ranks), of: ranks.length } : null };
}

function nightlyOf(rows, year) {
  const t = rows["tide-daily"], m = rows.market, last = year[year.length - 1];
  const session = day(t && t.sessionDate);
  if (!session || last.d !== session) return null;
  const same = m && m.sessionDate === session, b = same && m.breadth, v = same && m.vol;
  const up = num(b && b.bull), down = num(b && b.bear), both = up !== null && down !== null;
  const rank = num(v && v.ivRankMedian), of = num(v && v.ivRankQuoted);
  return {
    basis: "nightly", session, asOf: text(t.generatedAt), net: last.v,
    up: both ? up : 0, down: both ? down : 0,
    iv: rank !== null && of !== null ? { rank: rank * 100, of } : null,
  };
}

const dark = (why) => ({ v: SKY_VERSION, status: "unavailable", why, note: SKY_WHY[why] });

export function skyOf(rows) {
  const src = rows && typeof rows === "object" ? rows : {};
  const year = yearOf(src["tide-daily"]);
  if (!year) return dark("no-year");
  const night = nightlyOf(src, year), now = liveOf(src);
  const pick = now && (!night || now.session > night.session) ? now : night;
  if (!pick) return dark("no-session");
  const whole = pick.basis === "live" ? year.filter((q) => q.d !== pick.session) : year;
  const values = whole.map((q) => q.v), rank = rankOf(values, pick.net), lean = 2 * rank - 1;
  const side = Math.sign(pick.net), tau = side && side === Math.sign(lean) ? round(clamp(lean, -1, 1), 4) : 0;
  const names = pick.up + pick.down, k = side > 0 ? pick.up : pick.down;
  const reach = side && names >= SKY.MIN_NAMES ? { share: round(k / names, 4), k, of: names } : null;
  const calm = pick.iv && pick.iv.of >= SKY.MIN_NAMES ? { rank: round(pick.iv.rank, 1), of: pick.iv.of } : null;
  if (reach) reach.word = reachWord(reach.share);
  if (calm) calm.word = calmWord(calm.rank);
  return {
    v: SKY_VERSION, status: "ok", why: null, basis: pick.basis, session: pick.session, asOf: pick.asOf,
    tide: { net: pick.net, rank: round(rank, 4), of: whole.length, tau, word: tideWord(tau), year: values.map((v) => round(v / 1e6, 1)) },
    reach, reachWhy: reach ? null : side ? "no-names" : "no-side",
    calm, calmWhy: calm ? null : "no-iv",
    said: [tideWord(tau), reach && reach.word, calm && calm.word].filter(Boolean).join(", "),
  };
}

export function lightOf(sky) {
  if (!sky || sky.status !== "ok") return null;
  return {
    tau: Math.round(100 * sky.tide.tau),
    reach: sky.reach ? Math.round(100 * sky.reach.share) : null,
    calm: sky.calm ? Math.round(sky.calm.rank) : null,
    session: sky.session,
  };
}

const part = (v) => (v === null ? "x" : String(v));
export function skyCookie(sky) {
  const l = lightOf(sky);
  return l ? [part(l.tau), part(l.reach), part(l.calm), l.session.replaceAll("-", "")].join(".") : "";
}

const COOKIE = new RegExp("(?:^|;\\s*)" + SKY_COOKIE + "=(-?\\d{1,3})\\.(\\d{1,3}|x)\\.(\\d{1,3}|x)\\.(\\d{4})(\\d{2})(\\d{2})(?:;|$)");

export function hueOf(tau) {
  const k = clamp((Math.abs(tau) / 100 - SKY.HUE_FROM) / SKY.HUE_SPAN, 0, 1);
  return Math.round(k * k * (3 - 2 * k) * 100);
}
export const powerOf = (tau) => round(SKY.FLOOR + (1 - SKY.FLOOR) * Math.abs(tau) / 100, 2);

export function skyLight(cookie, now) {
  const m = COOKIE.exec(String(cookie || ""));
  if (!m) return null;
  const tau = Number(m[1]), reach = m[2] === "x" ? null : Number(m[2]), calm = m[3] === "x" ? null : Number(m[3]);
  if (Math.abs(tau) > 100 || reach > 100 || calm > 100) return null;
  const session = m[4] + "-" + m[5] + "-" + m[6], at = Date.parse(session + "T00:00:00Z");
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== session) return null;
  const age = Math.floor(now / DAY_MS) - at / DAY_MS;
  return age >= 0 && age <= SKY.KEEP_DAYS ? { tau, reach, calm, session } : null;
}

export const skySaid = (light) => (light ? [tideWord(light.tau / 100), light.reach === null ? "" : reachWord(light.reach / 100), light.calm === null ? "" : calmWord(light.calm)].filter(Boolean).join(", ") : "");

export function skyStyle(light) {
  if (!light) return "";
  const hue = hueOf(light.tau) + "%";
  return [
    "--sky-down:" + (light.tau < 0 ? hue : "0%"),
    "--sky-up:" + (light.tau > 0 ? hue : "0%"),
    "--sky-x:" + (light.reach === null ? 0 : light.reach) + "%",
    "--sky-t:" + light.tau / 100,
    "--sky-k:" + powerOf(light.tau),
    "--sky-w:" + (light.calm === null ? 0 : light.calm / 100),
  ].join(";");
}
