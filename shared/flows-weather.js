export const WEATHER_VERSION = 1;
export const WEATHER = Object.freeze({
  MIN_SESSIONS: 60, MIN_NAMES: 30,
  LEVEL: 0.25, HEAVY: 0.8, NARROW: 0.45, BROAD: 0.6, CALM: 33, ROUGH: 60,
  POWER_FLOOR: 0.45, HUE_FROM: 0.12, HUE_SPAN: 0.33,
});
export const WEATHER_IDS = Object.freeze({ nightly: Object.freeze(["tide-daily", "market"]), live: Object.freeze(["live:market", "live:strips"]) });
export const WEATHER_COOKIE = "fx_wx";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const day = (v) => (typeof v === "string" && DAY.test(v) ? v : null);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (v, p) => { const k = 10 ** p; return Math.round(v * k) / k; };

export function rankOf(sorted, v) {
  let below = 0, same = 0;
  for (const s of sorted) { if (s < v) below++; else if (s === v) same++; }
  return sorted.length ? (below + same / 2) / sorted.length : null;
}

const median = (list) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function tideWord(tau) {
  const a = Math.abs(tau);
  if (a < WEATHER.LEVEL) return "Level tide";
  const side = tau < 0 ? "bearish tide" : "bullish tide";
  return a >= WEATHER.HEAVY ? "Heavy " + side : side[0].toUpperCase() + side.slice(1);
}
export const reachWord = (share) => (share < WEATHER.NARROW ? "narrow" : share > WEATHER.BROAD ? "broad" : "mixed");
export const calmWord = (rank) => (rank < WEATHER.CALM ? "calm" : rank > WEATHER.ROUGH ? "rough" : "unsettled");

function ledgerOf(row) {
  if (!row || row.status !== "ok" || !Array.isArray(row.cols) || !Array.isArray(row.days)) return null;
  const at = row.cols.indexOf("net"), dAt = row.cols.indexOf("d");
  if (at < 0 || dAt < 0) return null;
  const days = [], nets = [];
  for (const r of row.days) { const v = num(r[at]), d = day(r[dAt]); if (v !== null && d) { days.push(d); nets.push(v); } }
  return nets.length >= WEATHER.MIN_SESSIONS ? { days, nets } : null;
}

function liveOf(rows) {
  const m = rows["live:market"], s = rows["live:strips"], tide = m && m.tide;
  const session = day(m && m.session);
  if (!session || !tide || tide.status !== "ok" || !Array.isArray(tide.net) || !s || s.session !== session || !Array.isArray(s.fields) || !s.rows) return null;
  let net = null, at = null;
  for (let i = tide.net.length - 1; i >= 0 && net === null; i--) { net = num(tide.net[i]); at = net === null ? null : tide.t[i]; }
  if (net === null) return null;
  const nAt = s.fields.indexOf("net"), rAt = s.fields.indexOf("ivRank");
  const nets = [], ranks = [];
  for (const row of Object.values(s.rows)) {
    if (!Array.isArray(row)) continue;
    const v = nAt < 0 ? null : num(row[nAt]), r = rAt < 0 ? null : num(row[rAt]);
    if (v !== null && v !== 0) nets.push(v);
    if (r !== null && r >= 0 && r <= 100) ranks.push(r);
  }
  return {
    basis: "live", session, asOf: typeof at === "string" ? at : null, net,
    sides: nets.length >= WEATHER.MIN_NAMES ? { up: nets.filter((v) => v > 0).length, of: nets.length } : null,
    iv: ranks.length >= WEATHER.MIN_NAMES ? { rank: median(ranks), of: ranks.length } : null,
  };
}

function nightlyOf(rows, ledger) {
  const m = rows.market, session = day(rows["tide-daily"] && rows["tide-daily"].sessionDate);
  if (!ledger || !session || ledger.days[ledger.days.length - 1] !== session) return null;
  const same = m && m.sessionDate === session, b = same && m.breadth, v = same && m.vol;
  const up = num(b && b.bull), down = num(b && b.bear), iv = num(v && v.ivRankMedian), n = num(v && v.ivRankQuoted);
  return {
    basis: "nightly", session, asOf: typeof rows["tide-daily"].generatedAt === "string" ? rows["tide-daily"].generatedAt : null,
    net: ledger.nets[ledger.nets.length - 1],
    sides: up !== null && down !== null && up + down >= WEATHER.MIN_NAMES ? { up, of: up + down } : null,
    iv: iv !== null && n !== null && n >= WEATHER.MIN_NAMES ? { rank: iv * 100, of: n } : null,
  };
}

export function weatherOf(rows) {
  const src = rows && typeof rows === "object" ? rows : {};
  const ledger = ledgerOf(src["tide-daily"]);
  if (!ledger) return { v: WEATHER_VERSION, status: "unavailable", why: "no-ledger" };
  const night = nightlyOf(src, ledger), now = liveOf(src);
  const pick = now && (!night || now.session > night.session || (now.session === night.session && !night.sides)) ? now : night;
  if (!pick) return { v: WEATHER_VERSION, status: "unavailable", why: "no-session" };
  const whole = ledger.nets.filter((_, i) => ledger.days[i] !== pick.session || pick.basis === "nightly");
  const rank = rankOf(whole, pick.net), tau = round(clamp(2 * rank - 1, -1, 1), 4);
  const sign = pick.net === 0 ? 0 : Math.sign(pick.net);
  const with_ = pick.sides && sign ? (sign > 0 ? pick.sides.up : pick.sides.of - pick.sides.up) : null;
  const share = with_ === null ? null : round(with_ / pick.sides.of, 4);
  const calm = pick.iv ? round(pick.iv.rank, 1) : null;
  const words = [tideWord(tau), share === null ? null : reachWord(share), calm === null ? null : calmWord(calm)].filter(Boolean);
  return {
    v: WEATHER_VERSION, status: "ok", why: null, basis: pick.basis, session: pick.session, asOf: pick.asOf,
    tide: { net: pick.net, rank: round(rank, 4), of: whole.length, tau, word: tideWord(tau), low: Math.min(...whole), high: Math.max(...whole) },
    reach: share === null ? null : { share, k: with_, of: pick.sides.of, word: reachWord(share) },
    calm: calm === null ? null : { rank: calm, of: pick.iv.of, word: calmWord(calm) },
    said: words.join(", "),
  };
}

export function lightOf(w) {
  if (!w || w.status !== "ok") return null;
  return { tau: w.tide.tau, reach: w.reach ? w.reach.share : 0.5, rough: w.calm ? w.calm.rank / 100 : 0.3, session: w.session };
}

export function weatherCookie(w) {
  const l = lightOf(w);
  return l ? [Math.round(l.tau * 100), Math.round(l.reach * 100), Math.round(l.rough * 100), l.session.replaceAll("-", "")].join(".") : "";
}

const COOKIE = new RegExp("(?:^|;\\s*)" + WEATHER_COOKIE + "=(-?\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{8})(?:;|$)");

export function hueOf(tau) {
  const k = clamp((Math.abs(tau) - WEATHER.HUE_FROM) / WEATHER.HUE_SPAN, 0, 1);
  return k * k * (3 - 2 * k);
}

export function weatherStyle(cookie) {
  const m = COOKIE.exec(String(cookie || ""));
  if (!m) return "";
  const tau = Number(m[1]), reach = Number(m[2]), rough = Number(m[3]);
  if (Math.abs(tau) > 100 || reach > 100 || rough > 100) return "";
  const power = Math.round((WEATHER.POWER_FLOOR + (1 - WEATHER.POWER_FLOOR) * Math.abs(tau) / 100) * 100);
  const hue = Math.round(hueOf(tau / 100) * 100);
  return `--wx-tau:${tau / 100};--wx-down:${tau < 0 ? hue : 0}%;--wx-up:${tau > 0 ? hue : 0}%;--wx-reach:${reach}%;--wx-rough:${rough / 100};--wx-power:${power / 100}`;
}
