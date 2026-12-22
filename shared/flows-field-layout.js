import { fnv1a32, splitmix32 } from "./flows-rng.js";

export const FIELD_VERSION = 1;

export const FIELD_SECTORS = Object.freeze([
  "Technology", "Communication Services", "Consumer Cyclical", "Industrials", "Basic Materials", "Energy",
  "Utilities", "Real Estate", "Financial Services", "Healthcare", "Consumer Defensive",
]);

export const FIELD_ARC = Object.freeze([
  [-0.632873, -0.774256], [0.632873, -0.774256], [0.867127, -0.498088], [0.978672, 0.205428], [0.609527, 0.792765], [0.287214, 0.957866],
  [-0.197322, 0.980339], [-0.392982, 0.919546], [-0.604265, 0.796783], [-0.962937, 0.269727], [-0.867127, -0.498088],
].map((v) => Object.freeze(v)));

export const FIELD_SHAPES = Object.freeze({ wide: Object.freeze([632, 395]), tall: Object.freeze([415, 602]) });

export const FIELD = Object.freeze({
  NEAR: 12, PARTNERS: 5, NAMES: 1600, PER_NAME: 63, UNIT: 2,
  HUB: 0.16, RIM: 0.985, EDGE: 0.98, EDGE_DEPTH: 0.1, FILL_TO: 0.94, RING: 0.64,
  R_MAX: 30, R_MIN: 2.4, GAP: 1.8, ROOM: 3.4,
  SHARED: 80, OWN: 44, EVERY: 8, SKIN: 1.18,
  REACH: 48, PUSH: 54, SOFT: 44, PULL: 1.9, REST: 7.8, EASE: 8.5, HOLD: 0.08,
  HOME: 0.012, WEDGE: 0.19, FILL: 0.056, SEED: 0.56, FRICTION: 0.55,
  HOT: 27, WARM: 4, COLD: 0.64, PART: 0.45, PART_FROM: 0.5, SETTLE: 160,
});

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const finite = (v) => typeof v === "number" && Number.isFinite(v);

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const DIGIT_AT = new Map([...DIGITS].map((c, i) => [c, i]));

export function packInts(values, width) {
  let out = "";
  for (const v of values) {
    if (!Number.isInteger(v) || v < 0 || v >= 64 ** width) throw new RangeError("packInts: " + v + " does not fit " + width + " digits");
    for (let k = width - 1; k >= 0; k--) out += DIGITS[Math.floor(v / 64 ** k) % 64];
  }
  return out;
}

export function unpackInts(text, width) {
  if (typeof text !== "string" || text.length % width) return null;
  const out = new Array(text.length / width);
  for (let i = 0; i < out.length; i++) {
    let v = 0;
    for (let k = 0; k < width; k++) {
      const d = DIGIT_AT.get(text[i * width + k]);
      if (d === undefined) return null;
      v = v * 64 + d;
    }
    out[i] = v;
  }
  return out;
}

export function packPairs(graph) {
  const { n, m, ea, eb, held } = graph;
  let out = "", k = 0;
  for (let i = 0; i < n; i++) {
    const own = [];
    for (; k < m && ea[k] === i; k++) own.push([eb[k], held[k]]);
    const kept = own.length > FIELD.PER_NAME ? own.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, FIELD.PER_NAME).sort((a, b) => a[0] - b[0]) : own;
    out += packInts([kept.length], 1) + packInts(kept.map(([j, r]) => j * 101 + r), 3);
  }
  return out;
}

export function unpackPairs(text, n) {
  if (typeof text !== "string") return null;
  const out = [];
  let p = 0;
  for (let i = 0; i < n; i++) {
    const c = DIGIT_AT.get(text[p++]);
    if (c === undefined) return null;
    const own = unpackInts(text.slice(p, p + c * 3), 3);
    if (own === null || own.length !== c) return null;
    p += c * 3;
    for (const v of own) out.push([i, Math.floor(v / 101), (v % 101) / 100]);
  }
  return p === text.length ? out : null;
}

function sectorOf(names, index) {
  const s = Number.isInteger(index) ? list(names)[index] : null;
  return typeof s === "string" ? FIELD_SECTORS.indexOf(s) : -1;
}

export function fieldGraph(relations, universe) {
  const rel = isObject(relations) && relations.status === "ok" ? relations : null;
  const uni = isObject(universe) && universe.status === "ok" ? universe : null;
  const info = new Map();
  const caps = uni && isObject(uni.cols) ? list(uni.cols.mcap) : [];
  const unit = uni && isObject(uni.units) && Array.isArray(uni.units.mcap) && uni.units.mcap[1] > 0 ? uni.units.mcap[1] : null;
  list(uni && uni.t).forEach((t, i) => {
    if (typeof t !== "string" || !t || info.has(t) || info.size >= FIELD.NAMES) return;
    info.set(t, { sec: sectorOf(uni.sectors, list(uni.sec)[i]), cap: unit && finite(caps[i]) && caps[i] > 0 ? caps[i] / unit : 0, bm: null, r2: null });
  });
  const rt = list(rel && rel.t);
  rt.forEach((t, i) => {
    if (typeof t !== "string" || !t) return;
    let e = info.get(t);
    if (!e) {
      if (info.size >= FIELD.NAMES) return;
      info.set(t, e = { sec: sectorOf(rel.sectors, list(rel.sec)[i]), cap: 0, bm: null, r2: null });
    }
    if (finite(list(rel.bm)[i])) e.bm = Math.round(rel.bm[i]);
    if (finite(list(rel.r2)[i])) e.r2 = Math.round(rel.r2[i]);
  });
  const t = [...info.keys()].sort(cmp), n = t.length, at = new Map(t.map((x, i) => [x, i]));
  const of = rt.map((x) => (at.has(x) ? at.get(x) : -1));
  const seen = new Map();
  list(rel && rel.p).forEach((flat, i) => {
    const a = of[i];
    if (a === undefined || a < 0 || !Array.isArray(flat)) return;
    for (let k = 0; k + 1 < flat.length; k += 2) {
      const b = Number.isInteger(flat[k]) ? of[flat[k]] : undefined, r = flat[k + 1];
      if (b === undefined || b < 0 || b === a || !finite(r) || r <= 0 || r > 100) continue;
      const key = (a < b ? a * 4096 + b : b * 4096 + a), v = Math.round(r);
      if (!(seen.get(key) >= v)) seen.set(key, v);
    }
  });
  const keys = Float64Array.from(seen.keys()).sort(), m = keys.length;
  const ea = new Int32Array(m), eb = new Int32Array(m), held = new Int32Array(m), er = new Float64Array(m), deg = new Int32Array(n);
  for (let k = 0; k < m; k++) {
    ea[k] = Math.floor(keys[k] / 4096);
    eb[k] = keys[k] % 4096;
    held[k] = seen.get(keys[k]);
    er[k] = held[k] / 100;
    deg[ea[k]]++;
    deg[eb[k]]++;
  }
  const taken = new Uint8Array(n), groups = [];
  for (const g of list(rel && rel.groups)) {
    const own = [...new Set(list(g && g.m).map((i) => (Number.isInteger(i) ? of[i] : undefined)).filter((i) => i !== undefined && i >= 0 && !taken[i]))].sort((a, b) => a - b);
    if (own.length < 2) continue;
    for (const i of own) taken[i] = 1;
    groups.push({ m: own, r: finite(g.r) ? Math.round(g.r) : null, s: sectorOf(rel.sectors, g.sec) });
  }
  groups.sort((a, b) => b.m.length - a.m.length || a.m[0] - b.m[0]);
  const info2 = t.map((x) => info.get(x));
  return {
    n, m, t, ea, eb, held, er, deg, groups,
    sec: Int32Array.from(info2, (e) => e.sec), cap: Float64Array.from(info2, (e) => e.cap),
    bm: info2.map((e) => e.bm), r2: info2.map((e) => e.r2),
  };
}

export function fieldRadii(cap, limits = FIELD) {
  let max = 0;
  for (let i = 0; i < cap.length; i++) if (cap[i] > max) max = cap[i];
  const out = new Float64Array(cap.length);
  for (let i = 0; i < cap.length; i++) out[i] = max > 0 ? Math.max(limits.R_MIN, limits.R_MAX * Math.sqrt(cap[i] / max)) : limits.R_MIN;
  return { rad: out, max };
}

function seedField(graph, limits) {
  const { n, t, sec, deg, groups } = graph;
  const x = new Float64Array(n), y = new Float64Array(n), edge = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const next = splitmix32(fnv1a32(t[i])), u = next() / 4294967296, v = next() / 4294967296, s = sec[i];
    edge[i] = limits.EDGE - limits.EDGE_DEPTH * v;
    let ux, uy, r;
    if (s < 0) { ux = u - 0.5; uy = v - 0.5; r = limits.HUB * 1.25; }
    else {
      const a = FIELD_ARC[s], b = FIELD_ARC[(s + 1) % FIELD_ARC.length], f = 0.12 + 0.76 * u;
      ux = a[0] * (1 - f) + b[0] * f;
      uy = a[1] * (1 - f) + b[1] * f;
      r = deg[i] ? Math.sqrt(0.2 + 0.65 * v) : edge[i];
    }
    const q = Math.sqrt(ux * ux + uy * uy) + 1e-9;
    x[i] = ux / q * r;
    y[i] = uy / q * r;
  }
  for (const g of groups) {
    let mx = 0, my = 0;
    for (const i of g.m) { mx += x[i]; my += y[i]; }
    mx /= g.m.length;
    my /= g.m.length;
    for (const i of g.m) { x[i] += (mx - x[i]) * limits.SEED; y[i] += (my - y[i]) * limits.SEED; }
  }
  return { x, y, edge };
}

function springsOf(graph, limits) {
  const { m, er } = graph, rest = new Float64Array(m), pull = new Float64Array(m);
  for (let k = 0; k < m; k++) {
    const r = er[k];
    rest[k] = limits.REST * Math.sqrt(2 * (1 - r));
    pull[k] = limits.PULL * r * r * Math.sqrt(r);
  }
  return { rest, pull };
}

function gridFor(A, B, cell, n) {
  const ox = A * 1.25, oy = B * 1.25, gx = Math.ceil(2 * ox / cell) + 1, gy = Math.ceil(2 * oy / cell) + 1;
  return { ox, oy, gx, gy, cell, head: new Int32Array(gx * gy), next: new Int32Array(n) };
}

function sow(grid, x, y, n) {
  const { ox, oy, gx, gy, cell, head, next } = grid;
  head.fill(-1);
  for (let i = n - 1; i >= 0; i--) {
    let cx = Math.floor((x[i] + ox) / cell), cy = Math.floor((y[i] + oy) / cell);
    cx = cx < 0 ? 0 : cx >= gx ? gx - 1 : cx;
    cy = cy < 0 ? 0 : cy >= gy ? gy - 1 : cy;
    next[i] = head[cy * gx + cx];
    head[cy * gx + cx] = i;
  }
}

const STEP_X = Int32Array.of(0, -1, 0, 1, 1), STEP_Y = Int32Array.of(0, 1, 1, 1, 0);

function neighbours(grid, x, y, n, out) {
  sow(grid, x, y, n);
  const { gx, gy, cell, head, next } = grid, limit = cell * cell;
  let a = out.a, b = out.b, c = 0;
  for (let cy = 0; cy < gy; cy++) for (let cx = 0; cx < gx; cx++) for (let i = head[cy * gx + cx]; i >= 0; i = next[i]) {
    const xi = x[i], yi = y[i];
    for (let q = 0; q < 5; q++) {
      const qx = cx + STEP_X[q], qy = cy + STEP_Y[q];
      if (qx < 0 || qx >= gx || qy >= gy) continue;
      for (let j = q === 0 ? next[i] : head[qy * gx + qx]; j >= 0; j = next[j]) {
        const dx = xi - x[j], dy = yi - y[j];
        if (dx * dx + dy * dy >= limit) continue;
        if (c === a.length) {
          const a2 = new Int32Array(c * 2), b2 = new Int32Array(c * 2);
          a2.set(a);
          b2.set(b);
          a = a2;
          b = b2;
        }
        a[c] = i;
        b[c++] = j;
      }
    }
  }
  out.a = a;
  out.b = b;
  out.n = c;
}

function wantedRadii(state, bySector, want, limits) {
  const { x, y } = state, h2 = limits.HUB * limits.HUB, span = limits.FILL_TO - h2;
  for (const own of bySector) {
    const c = own.length;
    if (!c) continue;
    const q = new Float64Array(c);
    for (let k = 0; k < c; k++) { const a = x[own[k]] / state.A, b = y[own[k]] / state.B; q[k] = Math.sqrt(a * a + b * b); }
    const sorted = q.slice().sort();
    for (let k = 0; k < c; k++) {
      let lo = 0, hi = c;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < q[k]) lo = mid + 1; else hi = mid; }
      want[own[k]] = Math.sqrt(h2 + span * (lo + 0.5) / c);
    }
  }
}

function relax(graph, state, plan, limits) {
  const { n, m, ea, eb, sec, deg } = graph, { x, y, edge, A, B, rad, rest, pull, members, starts } = state, { steps, from, to, part, partFrom } = plan;
  const vx = new Float64Array(n), vy = new Float64Array(n), fx = new Float64Array(n), fy = new Float64Array(n), want = new Float64Array(n);
  const near = { a: new Int32Array(n * 24 + 8), b: new Int32Array(n * 24 + 8), n: 0 }, grid = gridFor(A, B, limits.REACH * limits.SKIN, n);
  const { REACH, PUSH, SOFT, EASE, HOLD, HOME, WEDGE, FILL, FRICTION, HUB, RIM, RING, ROOM, EVERY } = limits;
  const R2 = REACH * REACH, iA = 1 / A, iB = 1 / B, kA = WEDGE * A, kB = WEDGE * B, sectors = FIELD_ARC.length;
  const ax = new Float64Array(sectors), ay = new Float64Array(sectors), bx = new Float64Array(sectors), by = new Float64Array(sectors), hx = new Float64Array(sectors), hy = new Float64Array(sectors);
  for (let s = 0; s < sectors; s++) {
    const a = FIELD_ARC[s], b = FIELD_ARC[(s + 1) % sectors], cx = a[0] + b[0], cy = a[1] + b[1], q = Math.sqrt(cx * cx + cy * cy);
    ax[s] = a[0]; ay[s] = a[1]; bx[s] = b[0]; by[s] = b[1];
    hx[s] = A * RING * cx / q;
    hy[s] = B * RING * cy / q;
  }
  const bySector = FIELD_ARC.map(() => []);
  for (let i = 0; i < n; i++) if (sec[i] >= 0) bySector[sec[i]].push(i);
  const partAt = Math.floor(steps * partFrom);
  for (let it = 0; it < steps; it++) {
    const left = 1 - it / steps, hot = to + (from - to) * left * Math.sqrt(left), hot2 = hot * hot;
    const apart = it >= partAt ? part * (it - partAt + 1) / (steps - partAt) : 0;
    fx.fill(0);
    fy.fill(0);
    if (it % EVERY === 0) {
      neighbours(grid, x, y, n, near);
      wantedRadii(state, bySector, want, limits);
    }
    const pa = near.a, pb = near.b, pn = near.n;
    for (let p = 0; p < pn; p++) {
      const i = pa[p], j = pb[p], dx = x[i] - x[j], dy = y[i] - y[j], d2 = dx * dx + dy * dy;
      if (d2 >= R2) continue;
      const c = 1 - d2 / R2;
      let f = PUSH * c * c / (d2 + SOFT);
      if (apart > 0) {
        const room = rad[i] + rad[j] + ROOM;
        if (d2 < room * room) { const d = Math.sqrt(d2) + 1e-6; f += apart * (room - d) / d; }
      }
      const px = dx * f, py = dy * f;
      fx[i] += px; fy[i] += py; fx[j] -= px; fy[j] -= py;
    }
    for (let k = 0; k < m; k++) {
      const a = ea[k], b = eb[k], dx = x[b] - x[a], dy = y[b] - y[a], d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const f = pull[k] * (d - rest[k]) / (d * (1 + d / EASE)), px = dx * f, py = dy * f;
      fx[a] += px; fy[a] += py; fx[b] -= px; fy[b] -= py;
    }
    for (let g = 0; g + 1 < starts.length; g++) {
      const lo = starts[g], hi = starts[g + 1];
      let mx = 0, my = 0;
      for (let k = lo; k < hi; k++) { mx += x[members[k]]; my += y[members[k]]; }
      mx /= hi - lo;
      my /= hi - lo;
      for (let k = lo; k < hi; k++) { const i = members[k]; fx[i] += (mx - x[i]) * HOLD; fy[i] += (my - y[i]) * HOLD; }
    }
    for (let i = 0; i < n; i++) {
      const xi = x[i], yi = y[i], nx = xi * iA, ny = yi * iB, q = Math.sqrt(nx * nx + ny * ny) + 1e-9, s = sec[i];
      let gx = fx[i], gy = fy[i];
      if (s >= 0) {
        const p1 = ax[s] * ny - ay[s] * nx, p2 = nx * by[s] - ny * bx[s];
        if (p1 < 0) { gx += p1 * ay[s] * kA; gy -= p1 * ax[s] * kB; }
        if (p2 < 0) { gx -= p2 * by[s] * kA; gy += p2 * bx[s] * kB; }
        gx += (hx[s] - xi) * HOME;
        gy += (hy[s] - yi) * HOME;
        const k = deg[i] ? FILL * (want[i] - q) / q : 0.3 * (edge[i] - q) / q;
        gx += xi * k;
        gy += yi * k;
      } else { gx -= xi * HOME * 4; gy -= yi * HOME * 4; }
      if (q > RIM) { const k = 0.6 * (q - RIM) / q; gx -= xi * k; gy -= yi * k; }
      else if (q < HUB) { const k = 0.6 * (HUB - q) / q; gx += xi * k; gy += yi * k; }
      let ux = vx[i] * FRICTION + gx, uy = vy[i] * FRICTION + gy;
      const v2 = ux * ux + uy * uy;
      if (v2 > hot2) { const k = hot / Math.sqrt(v2); ux *= k; uy *= k; }
      vx[i] = ux; vy[i] = uy; x[i] = xi + ux; y[i] = yi + uy;
    }
  }
}

function settle(state, n, limits) {
  const { x, y, rad, A, B } = state, small = 8, grid = gridFor(A, B, 2 * small + limits.GAP, n), { head, next, gx, gy } = grid, big = [];
  for (let i = 0; i < n; i++) if (rad[i] > small) big.push(i);
  big.sort((a, b) => rad[b] - rad[a] || a - b);
  const part = (i, j) => {
    const room = rad[i] + rad[j] + limits.GAP, dx = x[i] - x[j], dy = y[i] - y[j], d2 = dx * dx + dy * dy, close = room - 0.1;
    if (d2 >= close * close) return 0;
    const d = Math.sqrt(d2);
    const ux = d > 1e-6 ? dx / d : i < j ? -1 : 1, uy = d > 1e-6 ? dy / d : 0, move = 1.02 * (room - d), wi = rad[j] / (rad[i] + rad[j]);
    x[i] += ux * move * wi; y[i] += uy * move * wi; x[j] -= ux * move * (1 - wi); y[j] -= uy * move * (1 - wi);
    return 1;
  };
  for (let pass = 0; pass < limits.SETTLE; pass++) {
    let moved = 0;
    for (let p = 0; p < big.length; p++) {
      const i = big[p];
      for (let j = 0; j < n; j++) if (rad[j] <= small) moved += part(i, j);
      for (let q = p + 1; q < big.length; q++) moved += part(i, big[q]);
    }
    sow(grid, x, y, n);
    for (let cy = 0; cy < gy; cy++) for (let cx = 0; cx < gx; cx++) for (let i = head[cy * gx + cx]; i >= 0; i = next[i]) {
      if (rad[i] > small) continue;
      for (let q = 0; q < 5; q++) {
        const qx = cx + STEP_X[q], qy = cy + STEP_Y[q];
        if (qx < 0 || qx >= gx || qy >= gy) continue;
        for (let j = q === 0 ? next[i] : head[qy * gx + qx]; j >= 0; j = next[j]) if (rad[j] <= small) moved += part(i, j);
      }
    }
    if (!moved) return pass;
  }
  return limits.SETTLE;
}

export function fieldPlace(graph, limits = FIELD) {
  const { n, groups } = graph, { rad, max } = fieldRadii(graph.cap, limits), seed = seedField(graph, limits), { rest, pull } = springsOf(graph, limits);
  const members = Int32Array.from(groups.flatMap((g) => g.m)), starts = [0];
  for (const g of groups) starts.push(starts[starts.length - 1] + g.m.length);
  const C = Math.sqrt(FIELD_SHAPES.wide[0] * FIELD_SHAPES.wide[1]), base = { x: seed.x.map((v) => v * C), y: seed.y.map((v) => v * C), edge: seed.edge, A: C, B: C, rad, rest, pull, members, starts };
  if (n) relax(graph, base, { steps: limits.SHARED, from: limits.HOT, to: limits.WARM, part: limits.PART * 0.5, partFrom: limits.PART_FROM }, limits);
  const out = { rad, max };
  for (const [name, [A, B]] of Object.entries(FIELD_SHAPES)) {
    const own = { ...base, x: base.x.map((v) => v * A / C), y: base.y.map((v) => v * B / C), A, B };
    if (n) {
      relax(graph, own, { steps: limits.OWN, from: limits.WARM, to: limits.COLD, part: limits.PART, partFrom: 0 }, limits);
      settle(own, n, limits);
    }
    const on = (v, half) => Math.max(-half * 1.05, Math.min(half * 1.05, Math.round(v * limits.UNIT) / limits.UNIT));
    out[name] = { x: own.x.map((v) => on(v, A)), y: own.y.map((v) => on(v, B)), A, B };
  }
  return out;
}

export function fieldRoom(place, limits = FIELD) {
  const n = place.rad.length, tenths = Int32Array.from(place.rad, (v) => Math.floor(v * 10 + 1e-9));
  let cut = 0;
  for (const name of Object.keys(FIELD_SHAPES)) {
    const { x, y } = place[name];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const need = (tenths[i] + tenths[j]) / 10, dx = x[i] - x[j];
      if (dx >= need || dx <= -need) continue;
      const dy = y[i] - y[j], d2 = dx * dx + dy * dy;
      if (d2 >= need * need) continue;
      const k = Math.sqrt(d2) / need;
      tenths[i] = Math.floor(tenths[i] * k);
      tenths[j] = Math.floor(tenths[j] * k);
      cut++;
    }
  }
  return { tenths, cut };
}

export function rankOf(values) {
  const n = values.length, order = Array.from(values, (_, i) => i).sort((a, b) => values[a] - values[b] || a - b), out = new Float64Array(n);
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && values[order[j + 1]] === values[order[i]]) j++;
    for (let k = i; k <= j; k++) out[order[k]] = (i + j) / 2;
    i = j + 1;
  }
  return out;
}

export function rankAgreement(a, b) {
  const n = a.length;
  if (n < 3) return null;
  const x = rankOf(a), y = rankOf(b), mean = (n - 1) / 2;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const p = x[i] - mean, q = y[i] - mean; sxy += p * q; sxx += p * p; syy += q * q; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

export function nearestNames(x, y, n, k) {
  const out = new Int32Array(n * k).fill(-1), best = new Float64Array(k), who = new Int32Array(k);
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const dx = x[i] - x[j], dy = y[i] - y[j], d = dx * dx + dy * dy;
      if (c === k && d >= best[k - 1]) continue;
      let p = c < k ? c++ : k - 1;
      while (p > 0 && best[p - 1] > d) { best[p] = best[p - 1]; who[p] = who[p - 1]; p--; }
      best[p] = d;
      who[p] = j;
    }
    for (let q = 0; q < c; q++) out[i * k + q] = who[q];
  }
  return out;
}

export function inWedge(sector, nx, ny) {
  const a = FIELD_ARC[sector], b = FIELD_ARC[(sector + 1) % FIELD_ARC.length];
  return a[0] * ny - a[1] * nx >= -1e-9 && nx * b[1] - ny * b[0] >= -1e-9;
}

export function partnersOf(graph, k = FIELD.PARTNERS) {
  const { n, m, ea, eb, er } = graph, own = Array.from({ length: n }, () => []);
  for (let e = 0; e < m; e++) { own[ea[e]].push([eb[e], er[e]]); own[eb[e]].push([ea[e], er[e]]); }
  return own.map((l) => l.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, k));
}

export function fieldTruth(graph, spot, k = FIELD.NEAR) {
  const { n, m, ea, eb, er, sec } = graph, { x, y, A, B } = spot, near = nearestNames(x, y, n, k);
  let hits = 0, all = 0, home = 0, placed = 0;
  partnersOf(graph).forEach((own, i) => {
    const close = new Set(near.subarray(i * k, i * k + k));
    all += own.length;
    for (const [j] of own) if (close.has(j)) hits++;
  });
  const plane = new Float64Array(m), wanted = new Float64Array(m);
  for (let e = 0; e < m; e++) {
    const dx = x[ea[e]] - x[eb[e]], dy = y[ea[e]] - y[eb[e]];
    plane[e] = Math.sqrt(dx * dx + dy * dy);
    wanted[e] = Math.sqrt(2 * (1 - er[e]));
  }
  for (let i = 0; i < n; i++) if (sec[i] >= 0) { placed++; if (inWedge(sec[i], x[i] / A, y[i] / B)) home++; }
  return { near: all ? hits / all : null, order: rankAgreement(plane, wanted), home: placed ? home / placed : null, partners: all };
}

function groupNames(graph) {
  const { t, cap } = graph;
  return graph.groups.map((g) => {
    const lead = g.m.slice().sort((a, b) => cap[b] - cap[a] || a - b);
    return { a: t[lead[0]], b: t[lead[1]], n: g.m.length, r: g.r, s: g.s };
  });
}

const dayOf = (p) => (isObject(p) && typeof p.sessionDate === "string" ? p.sessionDate : null);
const stampOf = (p) => (isObject(p) && typeof p.generatedAt === "string" ? p.generatedAt : null);
const three = (v) => (v === null ? null : Math.round(v * 1000) / 1000);

export function buildField({ relations = null, universe = null, limits = FIELD } = {}) {
  const graph = fieldGraph(relations, universe), { n, m, t, sec, deg, groups } = graph;
  const from = { relations: dayOf(relations), universe: dayOf(universe) };
  const head = { v: FIELD_VERSION, generatedAt: stampOf(relations) || stampOf(universe), sessionDate: from.relations || from.universe, from };
  if (!n) return { ...head, status: "pending", reason: "No name has been stored yet.", n: 0 };
  const place = fieldPlace(graph, limits), { tenths, cut } = fieldRoom(place, limits);
  const code = (spot) => {
    const flat = new Array(n * 2);
    for (let i = 0; i < n; i++) { flat[i * 2] = Math.round(spot.x[i] * limits.UNIT) + 2048; flat[i * 2 + 1] = Math.round(spot.y[i] * limits.UNIT) + 2048; }
    return packInts(flat, 2);
  };
  const said = (spot) => { const v = fieldTruth(graph, spot, limits.NEAR); return { near: three(v.near), order: three(v.order), home: three(v.home) }; };
  const group = new Array(n).fill(-1);
  groups.forEach((g, k) => { for (const i of g.m) group[i] = k; });
  let alone = 0;
  for (let i = 0; i < n; i++) if (!deg[i]) alone++;
  return {
    ...head, status: "ok", reason: m ? null : "No relation has been stored yet, so names are placed by sector alone.",
    n, sectors: FIELD_SECTORS, shapes: FIELD_SHAPES, hub: limits.HUB, unit: limits.UNIT,
    t, s: Array.from(sec), g: group, r: Array.from(tenths), bm: graph.bm, r2: graph.r2,
    wide: code(place.wide), tall: code(place.tall), pairs: packPairs(graph), groups: groupNames(graph),
    size: { of: "market value", max: place.max || null, floor: place.max ? place.max * (limits.R_MIN / limits.R_MAX) * (limits.R_MIN / limits.R_MAX) : null, rMax: limits.R_MAX, rMin: limits.R_MIN },
    truth: { k: limits.NEAR, pairs: m, chance: three(n > 1 ? Math.min(1, limits.NEAR / (n - 1)) : null), wide: said(place.wide), tall: said(place.tall) },
    basis: { linked: n - alone, alone, nowhere: Array.from(sec).filter((s) => s < 0).length, cut },
  };
}

export const fieldBytes = (payload) => new TextEncoder().encode(JSON.stringify(payload)).length;

export function readField(payload) {
  if (!isObject(payload) || payload.v !== FIELD_VERSION || payload.status !== "ok" || !Array.isArray(payload.t)) return null;
  const n = payload.t.length, unit = payload.unit, spots = {};
  for (const name of Object.keys(FIELD_SHAPES)) {
    const flat = unpackInts(payload[name], 2);
    if (flat === null || flat.length !== n * 2) return null;
    spots[name] = { x: Float64Array.from({ length: n }, (_, i) => (flat[i * 2] - 2048) / unit), y: Float64Array.from({ length: n }, (_, i) => (flat[i * 2 + 1] - 2048) / unit) };
  }
  const pairs = unpackPairs(payload.pairs, n);
  if (pairs === null) return null;
  return { n, t: payload.t, sec: payload.s, group: payload.g, r: payload.r.map((v) => v / 10), pairs, ...spots };
}
