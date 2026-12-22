import { asEuropean, impliedVolB76 } from "./flows-quant-bs.js";

export const EXERCISE = Object.freeze({ STEPS: 96, STRETCH: Math.sqrt(1.5), REACH: 5, VOLS: 6, ROOM: 1.05, ROUNDS: 6, SETTLED: 1e-6, LEAST: 1e-4, SPOT_BLUR: 2e-3, CLEAR_OF: 3 });

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const HALF = Math.ceil(EXERCISE.REACH * Math.sqrt(EXERCISE.STEPS) / EXERCISE.STRETCH), SIZE = 2 * HALF + 1;
const FREE = new Float64Array(SIZE), HELD = new Float64Array(SIZE), NOW = new Float64Array(SIZE), PRICE = new Float64Array(SIZE);

function premiumsOn({ T, r, q, vol, call, steps }) {
  const half = Math.ceil(EXERCISE.REACH * Math.sqrt(steps) / EXERCISE.STRETCH), last = 2 * half, dt = T / steps, dx = EXERCISE.STRETCH * vol * Math.sqrt(dt), sign = call ? 1 : -1;
  const tilt = (r - q - vol * vol / 2) * dt / (2 * dx), disc = Math.exp(-r * dt), up = disc * (1 / 3 + tilt), mid = disc / 3, down = disc * (1 / 3 - tilt);
  for (let j = 0; j <= last; j++) { PRICE[j] = Math.exp((j - half) * dx); FREE[j] = HELD[j] = NOW[j] = Math.max(0, sign * (PRICE[j] - 1)); }
  for (let n = 1; n <= steps; n++) {
    let free = FREE[0], held = HELD[0];
    for (let j = 1; j < last; j++) {
      const f = FREE[j], h = HELD[j], wait = up * FREE[j + 1] + mid * f + down * free;
      FREE[j] = wait > NOW[j] ? wait : NOW[j];
      HELD[j] = up * HELD[j + 1] + mid * h + down * held;
      free = f; held = h;
    }
    const strike = Math.exp(-r * n * dt), share = Math.exp(-q * n * dt);
    for (const j of [0, last]) { HELD[j] = Math.max(0, sign * (PRICE[j] * share - strike)); FREE[j] = Math.max(NOW[j], HELD[j]); }
  }
  return { at: Float64Array.from({ length: last + 1 }, (_, j) => Math.max(0, FREE[j] - HELD[j])), half, step: EXERCISE.STRETCH / Math.sqrt(steps) };
}

function through(values, at) {
  const i = Math.min(values.length - 3, Math.max(1, Math.floor(at))), t = at - i;
  return -t * (t - 1) * (t - 2) / 6 * values[i - 1] + (t + 1) * (t - 1) * (t - 2) / 2 * values[i] - (t + 1) * t * (t - 2) / 2 * values[i + 1] + (t + 1) * t * (t - 1) / 6 * values[i + 2];
}

const within = (sheet, z) => { const at = z / sheet.step + sheet.half; return at <= 0 || at >= sheet.at.length - 1 ? null : through(sheet.at, at); };

export function exerciseTable({ T, r, q, lo, hi, call }) {
  const L = EXERCISE, from = Math.log(lo / L.ROOM), step = (Math.log(hi * L.ROOM) - from) / (L.VOLS - 1);
  const sheets = Array.from({ length: L.VOLS }, (_, i) => [L.STEPS, L.STEPS / 2].map((steps) => premiumsOn({ T, r, q, vol: Math.exp(from + i * step), call, steps })));
  return (S, K, vol) => {
    const z = Math.log(S / K) / (vol * Math.sqrt(T)), each = sheets.map(([fine, coarse]) => { const a = within(fine, z), b = within(coarse, z); return a === null || b === null ? null : 2 * a - b; });
    return each.includes(null) ? null : K * Math.max(0, through(each, (Math.log(vol) - from) / step));
  };
}

const quoted = (row) => fin(row.bid) && row.bid > 0 && fin(row.ask) && row.ask >= row.bid;

function volsOf(rows, F, D, T) {
  const at = new Map();
  for (const row of rows) {
    if (!quoted(row)) continue;
    const own = asEuropean(row), out = row.type === "P" ? row.K < F : row.K >= F, kept = at.get(row.K);
    if (kept && !out) continue;
    const vol = impliedVolB76(F, D, row.K, T, (own.bid + own.ask) / 2, row.type, kept ? kept : null);
    if (vol > 0) at.set(row.K, vol);
  }
  return [...at].sort((a, b) => a[0] - b[0]);
}

export function widthOfForward(rows) {
  const seen = new Map();
  let least = Infinity;
  for (const row of rows) {
    if (!quoted(row)) continue;
    const width = row.ask - row.bid, other = seen.get(row.K);
    if (other && other.type !== row.type) least = Math.min(least, (width + other.width) / 2);
    else seen.set(row.K, { type: row.type, width });
  }
  return least < Infinity ? least : 0;
}

const clear = (paid, blur) => (paid === 0 ? 0 : paid * paid * paid / (paid * paid + blur * blur));

export function paidOut({ F, S, T, r, width, first = null }) {
  if (!first) return clear(r * T - Math.log(F / S), EXERCISE.CLEAR_OF * Math.hypot(width / F, EXERCISE.SPOT_BLUR));
  return paidOut({ ...first, S, r }) + clear(r * (T - first.T) - Math.log(F / first.F), Math.hypot(width / F, first.width / first.F));
}

function nearest(list, K) {
  let lo = 0, hi = list.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (list[m][0] <= K) lo = m; else hi = m; }
  return Math.abs(list[lo][0] - K) <= Math.abs(list[hi][0] - K) ? list[lo][1] : list[hi][1];
}

export function withoutExercise(rows, { S, T, r, forward, first = null }) {
  const L = EXERCISE;
  if (!(S > 0) || !(T > 0) || !fin(r)) return rows;
  const width = widthOfForward(rows), opening = first ? { F: first.F, T: first.T, width: widthOfForward(first.rows) } : null;
  let now = rows, last = null;
  for (let round = 0; round < L.ROUNDS; round++) {
    const { F, D } = forward(now) || {};
    if (!(F > 0) || !(D > 0)) return rows;
    if (last !== null && Math.abs(F - last) < L.SETTLED * S) break;
    last = F;
    const vols = volsOf(now, F, D, T);
    if (!vols.length) return rows;
    const q = paidOut({ F, S, T, r, width, first: opening }) / T, at = F * Math.exp((q - r) * T), levels = vols.map((v) => v[1]), lo = Math.min(...levels), hi = Math.max(...levels);
    const tables = { C: q > 0 ? exerciseTable({ T, r, q, lo, hi, call: true }) : null, P: r > 0 ? exerciseTable({ T, r, q, lo, hi, call: false }) : null };
    now = rows.map((row) => {
      const table = tables[row.type], worth = table && quoted(row) ? table(at, row.K, nearest(vols, row.K)) : null;
      return worth >= L.LEAST ? { ...row, eep: worth } : row;
    });
  }
  return now;
}
