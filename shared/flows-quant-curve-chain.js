import { CURVE_LINES, curveSlice, fitCurve, hasDensity, heldOutScore, isTwoSided, quoteScore } from "./flows-quant-curve-fit.js";
import { curveSpline, pava, sliceSvi, sliceTotalVariance, storedParams } from "./flows-quant-smile.js";

export const CURVE_WHY = Object.freeze({
  slice: "the expiry has no parametric slice to start from",
  few: "it has too few two-sided quotes",
  inside: "its parametric slice already lies inside every quote",
  solver: "the programme did not settle",
  share: "the curve is not inside more quotes than the slice",
  held: "the curve predicts held-out quotes worse than the slice fits them",
  density: "the stored curve has a negative density",
  calendar: "the curve crosses a neighbouring expiry",
});

const fin = (v) => typeof v === "number" && Number.isFinite(v);

export function wingsOf(slice) {
  if (slice.method === "curve") { const sp = curveSpline(slice); return { left: -sp.left, right: sp.right, reach: Math.max(-sp.x[0], sp.x[sp.n - 1]) }; }
  const p = sliceSvi(slice), w0 = sliceTotalVariance(slice, 0), reach = w0 > 0 ? CURVE_LINES.CORE * Math.sqrt(w0) : 0;
  return p ? { left: p.b * (1 - p.rho), right: p.b * (1 + p.rho), reach } : { left: null, right: null, reach };
}

export function calendarReach(a, b) {
  return Math.max(wingsOf(a).reach, wingsOf(b).reach) * CURVE_LINES.DENSITY_REACH;
}

export function calendarRoom(lower, upper, points = CURVE_LINES.CAL_POINTS) {
  const reach = calendarReach(lower, upper);
  let worst = Infinity;
  for (let i = 0; i <= points; i++) {
    const k = -reach + 2 * reach * i / points, wa = sliceTotalVariance(lower, k), wb = sliceTotalVariance(upper, k);
    if (fin(wa) && fin(wb)) worst = Math.min(worst, wb - wa);
  }
  return worst;
}

function wall(slice, reach) {
  const w = wingsOf(slice);
  return { at: (k) => sliceTotalVariance(slice, k), left: w.left, right: w.right, reach };
}

function boundary(rows, i, side) {
  const j = i + side, other = rows[j], L = CURVE_LINES;
  if (!other) return null;
  const shapes = rows.map((row) => (row.mode === "slice" ? row.own : row.free || row.own)), reach = calendarReach(shapes[i], shapes[j]);
  if (other.mode === "slice") return wall(other.own, reach);
  const lo = Math.min(i, j), hi = Math.max(i, j), firm = Math.max(rows[i].firm, other.firm);
  const between = (values, weigh, gap) => {
    const at = [], v = [], wt = [];
    values.forEach((x, m) => { if (fin(x)) { v.push(x - at.length * gap); at.push(m); wt.push(rows[m].mode === "slice" ? 1 / L.UNQUOTED : weigh(rows[m])); } });
    const u = pava(v, wt), a = at.indexOf(lo), b = at.indexOf(hi);
    return a < 0 || b < 0 ? null : (u[a] + a * gap + u[b] + b * gap) / 2;
  };
  const wings = shapes.map(wingsOf), widest = Math.max(...shapes.map((s) => Math.sqrt(sliceTotalVariance(s, 0) || 0)));
  const near = (row, k) => { const off = Math.max(row.kLo - k, k - row.kHi); return off <= 0 ? 1 : L.UNQUOTED * Math.exp(-L.FADE / firm * Math.min(off / widest, 20)); };
  const slope = (end) => between(wings.map((w) => w[end]), () => L.UNQUOTED, firm * L.CAL_GAP * L.CAL_SLOPE * widest);
  return {
    reach, left: slope("left"), right: slope("right"),
    at: (k) => between(shapes.map((s) => sliceTotalVariance(s, k)), (row) => near(row, k), firm * L.CAL_GAP * L.CAL_MARGIN * sliceTotalVariance(shapes[hi], k)),
  };
}

export function curveChain(list) {
  const L = CURVE_LINES;
  const rows = list.map((e) => {
    const own = e && e.slice ? e.slice : null, points = e && Array.isArray(e.points) ? e.points : [], two = points.filter(isTwoSided);
    const base = own && own.method !== "curve" ? { ...own, params: storedParams(own), raw: undefined } : null;
    const row = { own, points, base, why: null, mode: "slice", slice: own, free: null, held: null, score: null, gain: 0, firm: 1, bends: false, whole: true, kLo: Infinity, kHi: -Infinity };
    if (!base || !(sliceTotalVariance(base, 0) > 0)) return { ...row, why: "slice" };
    if (two.length < L.MIN_QUOTES) return { ...row, why: "few" };
    const score = quoteScore(base, points);
    return { ...row, score, bends: true, whole: hasDensity(base), why: score.inside === score.n ? "inside" : null, kLo: two[0].k, kHi: two[two.length - 1].k };
  });
  const drop = (row, why) => { if (row.mode === "curve") row.why = why; row.mode = "slice"; row.slice = row.own; row.bends = false; };
  const drawn = (row, floor, cap, firm) => {
    const wing = row.mode === "wing", fit = fitCurve({ points: row.points, T: row.base.T, base: row.base, floor, cap, firm, wing });
    const slice = fit.ok ? curveSlice(row.base, row.points, fit.knots, wing) : null, s = slice ? quoteScore(slice, row.points) : null;
    if (!s) return { why: "solver" };
    if (wing ? s.inside < row.score.inside : s.inside <= row.score.inside) return { why: "share" };
    return slice.checks.ok ? { why: null, slice, gain: s.inside - row.score.inside, floor, cap, firm, held: null } : { why: "density" };
  };
  const draw = (row, floor, cap) => { const { why, ...got } = drawn(row, floor, cap, row.firm); if (!why) Object.assign(row, got); return why; };
  const predicts = (row) => {
    if (row.mode === "wing") return true;
    if (!row.held) row.held = heldOutScore({ points: row.points, T: row.base.T, base: row.base, floor: row.floor, cap: row.cap, firm: row.firm });
    return !!row.held && row.held.rmse <= row.score.rmse;
  };
  for (const row of rows) {
    if (row.why) continue;
    row.mode = "curve";
    const why = draw(row, null, null) || (predicts(row) ? null : "held");
    if (why) { drop(row, why); row.bends = why === "held"; } else row.free = row.slice;
  }
  const chain = rows.filter((row) => row.own), tied = new Set(), bend = (row) => { if (row.mode === "slice" && row.bends) { row.mode = "wing"; row.bends = false; } };
  for (const row of chain) if (row.mode === "slice" && row.bends && !row.whole) {
    bend(row);
    if (draw(row, null, null)) drop(row); else row.free = row.slice;
  }
  for (let i = 1; i < chain.length; i++) if (calendarRoom(chain[i - 1].slice, chain[i].slice) < 0) { bend(chain[i - 1]); bend(chain[i]); }
  const crossed = () => chain.map((row, i) => i).filter((i) => i > 0 && (chain[i - 1].mode !== "slice" || chain[i].mode !== "slice") && calendarRoom(chain[i - 1].slice, chain[i].slice) < 0);
  for (let pass = 0; pass < 8 * chain.length; pass++) {
    const bad = crossed();
    if (!bad.length) {
      const poor = [...tied].filter((i) => chain[i].mode !== "slice" && !predicts(chain[i]));
      if (!poor.length) break;
      for (const i of poor) drop(chain[i], "calendar");
    } else {
      const fresh = bad.flatMap((i) => [i - 1, i]).filter((i) => (chain[i].mode === "slice" ? chain[i].bends : !tied.has(i)));
      for (const i of fresh) { tied.add(i); bend(chain[i]); }
      if (!fresh.length) for (const i of bad) {
        const live = [chain[i - 1], chain[i]].filter((row) => row.mode !== "slice");
        if (!live.length) continue;
        if (live.every((row) => row.firm < L.CAL_FIRMEST)) for (const row of live) row.firm *= L.CAL_FIRMER;
        else drop(live.reduce((a, b) => (b.gain <= a.gain ? b : a)), "calendar");
      }
    }
    for (const i of tied) if (chain[i].mode !== "slice" && draw(chain[i], boundary(chain, i, -1), boundary(chain, i, 1))) drop(chain[i], "calendar");
  }
  const clear = (i, slice) => (i === 0 || calendarRoom(chain[i - 1].slice, slice) >= 0) && (i + 1 === chain.length || calendarRoom(slice, chain[i + 1].slice) >= 0);
  chain.forEach((row, i) => { if (row.mode === "wing" && row.whole && clear(i, row.own)) drop(row); });
  const redrawn = (row, i) => {
    const curve = row.mode === "curve", mode = curve ? "curve" : "wing";
    if (!row.score || row.mode === "wing" || (curve ? row.gain === row.score.n - row.score.inside : clear(i, row.slice))) return false;
    const [floor, cap] = [chain[i - 1], chain[i + 1]].map((other) => (other ? wall(other.slice, calendarReach(row.slice, other.slice)) : null));
    for (let firm = 1; firm <= L.CAL_FIRMEST; firm *= L.CAL_FIRMER) {
      const { why, ...got } = drawn({ ...row, mode }, floor, cap, firm), next = { ...row, mode, ...got };
      if (why || (curve && !(next.gain > row.gain))) return false;
      if (clear(i, next.slice)) return predicts(next) && !!Object.assign(row, next);
    }
    return false;
  };
  for (let pass = 0; pass < L.SWEEPS && chain.map(redrawn).some(Boolean); pass++);
  for (let bad = crossed(); bad.length; bad = crossed()) for (const i of bad) for (const j of [i - 1, i]) drop(chain[j], "calendar");
  const beside = (row) => { const i = chain.indexOf(row), room = [[i - 1, i], [i, i + 1]].filter(([a, b]) => a >= 0 && b < chain.length).map(([a, b]) => calendarRoom(chain[a].slice, chain[b].slice)); return room.length ? { ok: true, worstGap: Math.min(...room) } : null; };
  return rows.map((row) => ({
    slice: row.mode === "slice" ? null : { ...row.slice, checks: { ...row.slice.checks, calendar: beside(row) } },
    mode: row.mode, why: row.mode === "curve" ? null : row.why, before: row.score, held: row.held,
  }));
}
