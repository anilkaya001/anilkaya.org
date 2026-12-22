import { calendarDays, isMonthly, isSession, parseDay, shiftDay } from "./flows-quant-time.js";

export const FAR_MONTHS = 36;

const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
export const weekdayOf = (day) => new Date(parseDay(day).t).getUTCDay();

export function standardExpiry(y, m) {
  for (let i = 0; i < 8; i++) { const day = iso(y, m, 14 + i); if (isMonthly(day)) return day; }
  return null;
}

export function chainOf(listed, asOf) {
  const near = [...new Set((listed || []).filter((d) => parseDay(d)))].sort().filter((d) => d >= asOf), last = near[near.length - 1] || null;
  if (!last) return { days: [], last: null };
  const far = [];
  let y = Number(asOf.slice(0, 4)), m = Number(asOf.slice(5, 7));
  for (let i = 0; i <= FAR_MONTHS; i++) { const day = standardExpiry(y, m); if (day && day > last) far.push(day); if (++m > 12) { m = 1; y++; } }
  return { days: [...near, ...far], last };
}

const nearest = (days, target, n) => days.map((d) => [Math.abs(calendarDays(target, d)), d]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? 1 : -1)).slice(0, n).map((x) => x[1]).sort();

function dayFor(spec, asOf) {
  const y0 = Number(asOf.slice(0, 4)), m0 = Number(asOf.slice(5, 7));
  if (spec.dte !== undefined) return { day: shiftDay(asOf, spec.dte), loose: true };
  if (spec.m === undefined && spec.wd !== undefined) { let d = asOf; while (weekdayOf(d) !== spec.wd) d = shiftDay(d, 1); return { day: d, loose: true }; }
  if (spec.m === undefined) {
    for (let i = 0; i < 14; i++) { const m = (m0 - 1 + i) % 12 + 1, y = y0 + Math.floor((m0 - 1 + i) / 12), day = iso(y, m, spec.d); if (parseDay(day) && day >= asOf) return { day, loose: true }; }
    return { day: null };
  }
  const at = (y) => (spec.d === undefined ? standardExpiry(y, spec.m) : parseDay(iso(y, spec.m, spec.d)) ? iso(y, spec.m, spec.d) : null);
  if (spec.y !== undefined) return { day: at(spec.y), loose: false };
  for (let y = y0; y <= y0 + 4; y++) { const day = at(y); if (day && day >= asOf) return { day, loose: false }; }
  return { day: null };
}

export function resolveSpec(spec, listed, asOf) {
  if (spec.any) {
    const tries = spec.any.map((s) => resolveSpec(s, listed, asOf)), i = tries.findIndex((r) => r.ok);
    return i > 0 ? { ...tries[i], took: true } : tries[0];
  }
  const { day, loose } = dayFor(spec, asOf);
  if (!day) return { ok: false, code: "nodate", date: null, near: [] };
  if (day < asOf) return { ok: false, code: "past", date: day, near: [] };
  if (!loose && spec.wd !== undefined && weekdayOf(day) !== spec.wd) return { ok: false, code: "weekday", date: day, near: [] };
  const { days, last } = chainOf(listed, asOf);
  if (!days.length) return isSession(day) ? { ok: true, date: day, took: loose, unlisted: true, beyond: false } : { ok: false, code: "closed", date: day, near: [] };
  if (days.includes(day)) return { ok: true, date: day, took: loose, unlisted: false, beyond: day > last };
  if (loose) {
    const same = spec.dte !== undefined || !isSession(day) && spec.d === undefined ? null : days.find((d) => (spec.d !== undefined ? Number(d.slice(8)) === spec.d : weekdayOf(d) === spec.wd));
    const date = same || nearest(days, day, 1)[0];
    return { ok: true, date, took: true, unlisted: false, beyond: date > last };
  }
  return { ok: false, code: "listed", date: day, near: nearest(days, day, 2) };
}

const specOf = (x) => (typeof x === "string" ? { y: Number(x.slice(0, 4)), m: Number(x.slice(5, 7)), d: Number(x.slice(8, 10)) } : x);

export function resolvePosition(pos, listed, asOf) {
  const seen = new Map(), out = { took: [], beyond: [], unlisted: false };
  const legs = [];
  for (const l of pos.legs) {
    if (!l.x) { legs.push({ ...l, x: null }); continue; }
    const key = JSON.stringify(l.x);
    if (!seen.has(key)) seen.set(key, resolveSpec(specOf(l.x), listed, asOf));
    const r = seen.get(key);
    if (!r.ok) return { ok: false, code: r.code, date: r.date, near: r.near, spec: l.x };
    if (r.took && !out.took.includes(r.date)) out.took.push(r.date);
    if (r.beyond && !out.beyond.includes(r.date)) out.beyond.push(r.date);
    if (r.unlisted) out.unlisted = true;
    legs.push({ ...l, x: r.date });
  }
  if (pos.f === "calendar" || pos.f === "diagonal") {
    if (legs[0].x === legs[1].x) return { ok: false, code: "same", date: legs[0].x, near: [], spec: null };
    if (legs[0].x > legs[1].x) { legs.reverse(); legs[0].q = -1; legs[1].q = 1; }
  }
  return { ok: true, pos: { ...pos, legs }, ...out };
}

export function withDate(pos, from, date) {
  const key = JSON.stringify(from);
  return { ...pos, legs: pos.legs.map((l) => (l.x && JSON.stringify(l.x) === key ? { ...l, x: specOf(date) } : l)) };
}

const num = (v) => String(Math.round(v * 1e6) / 1e6);

export function printPosition(pos) {
  const n = pos.n, sign = n < 0 ? "-" : "+", q = num(Math.abs(n)), legs = pos.legs, opts = legs.filter((l) => l.y !== "S");
  const price = (v) => (pos.e === null ? "" : ` @${num(v)}`);
  if (pos.f === "shares") return `${sign}${q} ${pos.t}${price(pos.e)}`;
  const day = opts[0].x, ks = [...new Set(opts.map((l) => l.k))].sort((a, b) => a - b).map(num).join("/"), y = opts[0].y;
  if (pos.f === "single") return `${sign}${q} ${pos.t} ${day} ${num(opts[0].k)} ${y}${price(pos.e)}`;
  if (pos.f === "calendar") return `${sign}${q} ${pos.t} ${legs[0].x} ${legs[1].x} ${num(legs[0].k)} ${y} calendar${price(pos.e)}`;
  if (pos.f === "diagonal") return `${sign}${q} ${pos.t} ${legs[0].x} ${legs[1].x} ${num(legs[0].k)}/${num(legs[1].k)} ${y} diagonal${price(pos.e)}`;
  if (pos.f === "iron condor" || pos.f === "iron butterfly") return `${q} ${pos.t} ${day} ${ks} ${pos.f}${pos.e === null ? (n < 0 ? " debit" : "") : ` ${num(Math.abs(pos.e))} ${n < 0 ? "db" : "cr"}`}`;
  if (pos.f === "ratio") return `${sign}${q} ${pos.t} ${day} ${Math.abs(opts[0].q)}x${Math.abs(opts[1].q)} ${ks} ${y} ratio${pos.e === null ? "" : ` ${num(Math.abs(pos.e))} ${pos.e * n < 0 ? "cr" : "db"}`}`;
  if (["risk reversal", "collar", "synthetic"].includes(pos.f)) return `${sign}${q} ${pos.t} ${day} ${ks} ${pos.f}${pos.e === null ? "" : ` ${num(Math.abs(pos.e))} ${pos.e * n < 0 ? "cr" : "db"}`}`;
  if (pos.f === "covered call" || pos.f === "protective put") return `${sign}${q} ${pos.t} ${day} ${ks} ${pos.f}${price(pos.e)}`;
  if (["vertical", "butterfly", "condor"].includes(pos.f)) return `${sign}${q} ${pos.t} ${day} ${ks} ${y} ${pos.f === "vertical" ? "spread" : pos.f}${price(pos.e)}`;
  if (pos.f === "straddle" || pos.f === "strangle") return `${sign}${q} ${pos.t} ${day} ${ks} ${pos.f}${price(pos.e)}`;
  return null;
}
