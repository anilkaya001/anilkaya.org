const ROLE = (index, k, scale, rise) => Object.freeze({ index, k, scale, rise });

export const G2_ROLES = Object.freeze({
  pane: ROLE(0, 1.6, 1.3, 1.3),
  control: ROLE(0, 1.6, 1.3, 1.3),
  float: ROLE(0, 1.6, 1.3, 1.3),
  pill: ROLE(1, 1.25, 1.3, 1),
});

export const G2_ROUND = ROLE(2, 1, 1, 1);

export const G2_INDEXED = Object.freeze([G2_ROLES.pane, G2_ROLES.pill, G2_ROUND]);

export const exponentOf = (k) => 2 ** k;

export function unitCorner(n) {
  if (!(Number.isFinite(n) && n >= 2)) throw new RangeError("flows-g2: a corner needs an exponent of at least 2, not " + n);
  const m = 1 - 2 ** (-1 / n);
  const beta = (3 * m + Math.sqrt(12 * m - 15 * m * m)) / 6;
  const p = 2 * m + beta;
  return Object.freeze({
    n, m, beta, p,
    apex: beta / (3 * Math.SQRT2 * m * m),
    apexTrue: (n - 1) * 2 ** (1 / n) / Math.SQRT2,
    matched: 2 * m + 3 * m * m * (n - 1) * 2 ** (1 / n),
    hug: m / (1 - Math.SQRT1_2),
  });
}

export function cornerCubics(n, rx = 1, ry = rx, p = unitCorner(n).p) {
  const { m } = unitCorner(n);
  return [
    [[0, ry], [0, ry * p], [0, ry * 2 * m], [rx * m, ry * m]],
    [[rx * m, ry * m], [rx * 2 * m, 0], [rx * p, 0], [rx, 0]],
  ];
}

export function cubicPoint(c, t) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]];
}

export function cubicVelocity(c, t) {
  const u = 1 - t;
  return [0, 1].map((i) => 3 * u * u * (c[1][i] - c[0][i]) + 6 * u * t * (c[2][i] - c[1][i]) + 3 * t * t * (c[3][i] - c[2][i]));
}

export function cubicAcceleration(c, t) {
  const u = 1 - t;
  return [0, 1].map((i) => 6 * u * (c[2][i] - 2 * c[1][i] + c[0][i]) + 6 * t * (c[3][i] - 2 * c[2][i] + c[1][i]));
}

export function cubicCurvature(c, t) {
  const v = cubicVelocity(c, t), a = cubicAcceleration(c, t);
  const speed = Math.hypot(v[0], v[1]);
  return speed === 0 ? 0 : (v[0] * a[1] - v[1] * a[0]) / (speed * speed * speed);
}

export function cubicEndCurvature(c, end) {
  const [p0, p1, p2] = end === 0 ? [c[0], c[1], c[2]] : [c[3], c[2], c[1]];
  const ax = p1[0] - p0[0], ay = p1[1] - p0[1], bx = p2[0] - p1[0], by = p2[1] - p1[1];
  const len = Math.hypot(ax, ay);
  const k = len === 0 ? 0 : (2 / 3) * (ax * by - ay * bx) / (len * len * len);
  return end === 0 ? k : -k;
}

export function cubicTangent(c, t) {
  let v = cubicVelocity(c, t);
  if (Math.hypot(v[0], v[1]) < 1e-12) v = t < 0.5 ? [c[2][0] - c[0][0], c[2][1] - c[0][1]] : [c[3][0] - c[1][0], c[3][1] - c[1][1]];
  const len = Math.hypot(v[0], v[1]);
  return [v[0] / len, v[1] / len];
}

export function superellipsePoint(n, theta, rx = 1, ry = rx) {
  return [rx * (1 - Math.cos(theta) ** (2 / n)), ry * (1 - Math.sin(theta) ** (2 / n))];
}

export function superellipseCurvature(n, theta) {
  const u = Math.cos(theta) ** (2 / n), v = Math.sin(theta) ** (2 / n);
  if (u === 0 || v === 0) return n > 2 ? 0 : n === 2 ? 1 : Infinity;
  return (n - 1) * (u * v) ** (n - 2) / (u ** (2 * n - 2) + v ** (2 * n - 2)) ** 1.5;
}

export function superellipseDistance(n, point, rx = 1, ry = rx) {
  const dist = (theta) => { const q = superellipsePoint(n, theta, rx, ry); return Math.hypot(q[0] - point[0], q[1] - point[1]); };
  const STEPS = 720;
  let best = Infinity, at = 0;
  for (let i = 0; i <= STEPS; i++) { const d = dist((Math.PI / 2) * (i / STEPS)); if (d < best) { best = d; at = i; } }
  let lo = (Math.PI / 2) * (Math.max(0, at - 1) / STEPS), hi = (Math.PI / 2) * (Math.min(STEPS, at + 1) / STEPS);
  for (let i = 0; i < 60; i++) {
    const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
    if (dist(a) < dist(b)) hi = b; else lo = a;
  }
  return Math.min(best, dist((lo + hi) / 2));
}

export function superellipseNormal(n, theta, rx = 1, ry = rx) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const x = -(c ** (2 - 2 / n)) / rx, y = -(s ** (2 - 2 / n)) / ry;
  const len = Math.hypot(x, y);
  return [x / len, y / len];
}

export function superellipseNearest(n, point, rx = 1, ry = rx, steps = 96) {
  const dist = (theta) => { const q = superellipsePoint(n, theta, rx, ry); return Math.hypot(q[0] - point[0], q[1] - point[1]); };
  const QUARTER = Math.PI / 2;
  let best = Infinity, at = 0;
  for (let i = 0; i <= steps; i++) { const d = dist(QUARTER * (i / steps)); if (d < best) { best = d; at = i; } }
  let lo = QUARTER * (Math.max(0, at - 1) / steps), hi = QUARTER * (Math.min(steps, at + 1) / steps);
  for (let i = 0; i < 64; i++) {
    const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
    if (dist(a) < dist(b)) hi = b; else lo = a;
  }
  const theta = (lo + hi) / 2;
  return { theta, point: superellipsePoint(n, theta, rx, ry), distance: dist(theta), normal: superellipseNormal(n, theta, rx, ry) };
}

export function cornerField(n, point, rx = 1, ry = rx) {
  const [x, y] = point;
  const edges = [];
  if (y >= ry || rx === 0 || ry === 0) edges.push({ d: x, e: [-1, 0] });
  if (x >= rx || rx === 0 || ry === 0) edges.push({ d: y, e: [0, -1] });
  if (rx > 0 && ry > 0 && (x < rx || y < ry)) {
    const near = superellipseNearest(n, point, rx, ry);
    const inside = x >= rx || y >= ry || (x >= 0 && y >= 0 && ((rx - x) / rx) ** n + ((ry - y) / ry) ** n <= 1);
    edges.push({ d: inside ? near.distance : -near.distance, e: near.normal });
  }
  let best = edges[0];
  for (const c of edges) if (c.d < best.d) best = c;
  return best;
}

export function cornerDeviation(n, samples = 400, p = unitCorner(n).p) {
  const [first] = cornerCubics(n, 1, 1, p);
  let worst = 0;
  for (let i = 0; i <= samples; i++) worst = Math.max(worst, superellipseDistance(n, cubicPoint(first, i / samples)));
  return worst;
}

export function hugGap(n, samples = 400) {
  const { hug } = unitCorner(n);
  const [first] = cornerCubics(n);
  let gap = 0, outside = 0;
  for (let i = 0; i <= samples; i++) {
    const q = cubicPoint(first, i / samples);
    const inside = q[1] >= hug ? q[0] : hug - Math.hypot(hug - q[0], hug - q[1]);
    if (inside > gap) gap = inside;
    if (-inside > outside) outside = -inside;
  }
  return Object.freeze({ gap, outside });
}

const clampRadius = (r, half) => Math.max(0, Math.min(r, half));

export const G2_PATH_GAP = 0.25;

export function pathFloor(role = G2_ROLES.pane, gap = G2_PATH_GAP) {
  return gap / (hugGap(exponentOf(role.k)).gap * role.scale);
}

export function outline(width, height, radii, n, corner = cornerCubics) {
  const list = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
  const corners = list.map((r) => {
    const [x, y] = Array.isArray(r) ? r : [r, r];
    return [clampRadius(x, width / 2), clampRadius(y, height / 2)];
  });
  const frames = [
    { o: [0, 0], ex: [1, 0], ey: [0, 1] },
    { o: [width, 0], ex: [0, 1], ey: [-1, 0] },
    { o: [width, height], ex: [-1, 0], ey: [0, -1] },
    { o: [0, height], ex: [0, -1], ey: [1, 0] },
  ];
  const segments = [];
  frames.forEach((f, i) => {
    const [rx, ry] = corners[i];
    const along = i % 2 === 0 ? [rx, ry] : [ry, rx];
    const place = (q) => [f.o[0] + q[0] * f.ex[0] + q[1] * f.ey[0], f.o[1] + q[0] * f.ex[1] + q[1] * f.ey[1]];
    const cubics = corner(n, along[0], along[1]).map((c) => c.map(place));
    if (segments.length) {
      const from = segments[segments.length - 1].points.at(-1);
      segments.push({ kind: "L", corner: null, points: [from, cubics[0][0]] });
    }
    if (rx > 0 && ry > 0) cubics.forEach((c, half) => segments.push({ kind: "C", corner: i, half, points: c }));
    else segments.push({ kind: "L", corner: i, points: [cubics[0][0], cubics[1][3]] });
  });
  segments.push({ kind: "L", corner: null, points: [segments.at(-1).points.at(-1), segments[0].points[0]] });
  return segments;
}

export function outlinePath(width, height, radii, n, digits = 4) {
  const unit = 10 ** digits;
  const f = (v) => String(Math.round(v * unit) / unit);
  const segs = outline(width, height, radii, n);
  let d = `M${f(segs[0].points[0][0])} ${f(segs[0].points[0][1])}`;
  for (const s of segs) {
    if (s.kind === "L") d += `L${f(s.points[1][0])} ${f(s.points[1][1])}`;
    else d += `C${s.points.slice(1).map((q) => f(q[0]) + " " + f(q[1])).join(" ")}`;
  }
  return d + "Z";
}

export function outlineDistance(width, height, radii, n, point, samples = 96) {
  let best = Infinity;
  for (const s of outline(width, height, radii, n)) {
    if (s.kind === "L") {
      const [a, b] = s.points;
      const vx = b[0] - a[0], vy = b[1] - a[1];
      const len2 = vx * vx + vy * vy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((point[0] - a[0]) * vx + (point[1] - a[1]) * vy) / len2));
      best = Math.min(best, Math.hypot(a[0] + t * vx - point[0], a[1] + t * vy - point[1]));
      continue;
    }
    const dist = (t) => { const q = cubicPoint(s.points, t); return Math.hypot(q[0] - point[0], q[1] - point[1]); };
    let at = 0, near = Infinity;
    for (let i = 0; i <= samples; i++) { const d = dist(i / samples); if (d < near) { near = d; at = i; } }
    let lo = Math.max(0, at - 1) / samples, hi = Math.min(samples, at + 1) / samples;
    for (let i = 0; i < 40; i++) {
      const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
      if (dist(a) < dist(b)) hi = b; else lo = a;
    }
    best = Math.min(best, near, dist((lo + hi) / 2));
  }
  return best;
}

export function decode(values) {
  const [a, b, c] = values;
  const c2 = (a - 2 * b + c) / 2;
  return [a, b - a - c2, c2];
}

export const decoded = (coefficients, q) => coefficients[0] + coefficients[1] * q + coefficients[2] * q * q;

export function roleTable() {
  const corners = G2_INDEXED.map((r) => unitCorner(exponentOf(r.k === 1 ? G2_ROLES.pane.k : r.k)));
  return Object.freeze({
    k: decode(G2_INDEXED.map((r) => r.k)),
    scale: decode(G2_INDEXED.map((r) => r.scale)),
    rise: decode(G2_INDEXED.map((r) => r.rise)),
    m: decode(corners.map((c) => c.m)),
    p: decode(corners.map((c) => c.p)),
    hug: decode(G2_INDEXED.map((r, i) => (r.k === 1 ? 1 : corners[i].hug))),
  });
}

export function shapeCss(corners, { width = "100%", height = "100%" } = {}) {
  const list = Array.isArray(corners) ? corners : [corners, corners, corners, corners];
  const sub = (edge, v) => `calc(${edge} - ${v})`;
  const [tl, tr, br, bl] = list;
  const at = (c, part) => c[part];
  return "shape(" + [
    `from 0 ${at(tl, "y")}`,
    `curve to ${at(tl, "xm")} ${at(tl, "ym")} with 0 ${at(tl, "yp")} / 0 ${at(tl, "y2")}`,
    `curve to ${at(tl, "x")} 0 with ${at(tl, "x2")} 0 / ${at(tl, "xp")} 0`,
    `hline to ${sub(width, at(tr, "x"))}`,
    `curve to ${sub(width, at(tr, "xm"))} ${at(tr, "ym")} with ${sub(width, at(tr, "xp"))} 0 / ${sub(width, at(tr, "x2"))} 0`,
    `curve to ${width} ${at(tr, "y")} with ${width} ${at(tr, "y2")} / ${width} ${at(tr, "yp")}`,
    `vline to ${sub(height, at(br, "y"))}`,
    `curve to ${sub(width, at(br, "xm"))} ${sub(height, at(br, "ym"))} with ${width} ${sub(height, at(br, "yp"))} / ${width} ${sub(height, at(br, "y2"))}`,
    `curve to ${sub(width, at(br, "x"))} ${height} with ${sub(width, at(br, "x2"))} ${height} / ${sub(width, at(br, "xp"))} ${height}`,
    `hline to ${at(bl, "x")}`,
    `curve to ${at(bl, "xm")} ${sub(height, at(bl, "ym"))} with ${at(bl, "xp")} ${height} / ${at(bl, "x2")} ${height}`,
    `curve to 0 ${sub(height, at(bl, "y"))} with 0 ${sub(height, at(bl, "y2"))} / 0 ${sub(height, at(bl, "yp"))}`,
    "close",
  ].join(", ") + ")";
}

export function cornerTerms(x, y, m, p) {
  const mul = (a, b) => `calc(${a} * ${b})`;
  return Object.freeze({ x, y, xm: mul(x, m), ym: mul(y, m), x2: mul(x, `2 * ${m}`), y2: mul(y, `2 * ${m}`), xp: mul(x, p), yp: mul(y, p) });
}
