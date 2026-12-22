(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  function rng(seed) {
    let a = 0x9e3779b9 ^ seed, b = 0x243f6a88 + seed, c = 0xb7e15162, d = 1 | (seed * 2 + 1);
    const next = () => {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
    for (let i = 0; i < 16; i++) next();
    let spare = null;
    const normal = () => {
      if (spare !== null) { const v = spare; spare = null; return v; }
      let u, v, s;
      do { u = 2 * next() - 1; v = 2 * next() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
      const m = Math.sqrt(-2 * Math.log(s) / s);
      spare = v * m;
      return u * m;
    };
    return { uniform: next, normal };
  }
  const spoken = (v) => { const [a, b] = String(Math.abs(Math.round(v * 1e6) / 1e6)).split("."); return (v < 0 ? "−" : "") + a.replace(/\B(?=(\d{3})+$)/g, ",") + (b ? "." + b : ""); };
  const seedOf = (text) => { let h = 2166136261; for (const c of String(text)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 1000003; };

  const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  function ols(x, y) {
    const mx = mean(x), my = mean(y);
    let sxx = 0, sxy = 0;
    for (let i = 0; i < x.length; i++) { sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my); }
    const slope = sxy / sxx;
    return { slope, level: my - slope * mx };
  }
  const phi = (z) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const logistic = (z) => 1 / (1 + Math.exp(-z));

  function eigen2(m) {
    const tr = m[0][0] + m[1][1], det = m[0][0] * m[1][1] - m[0][1] * m[1][0], q = tr * tr / 4 - det;
    return q >= 0 ? [[tr / 2 + Math.sqrt(q), 0], [tr / 2 - Math.sqrt(q), 0]] : [[tr / 2, Math.sqrt(-q)], [tr / 2, -Math.sqrt(-q)]];
  }
  const mul = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
  function chol2(s) { const l = Math.sqrt(s[0][0]), m = s[1][0] / l; return [[l, 0], [m, Math.sqrt(s[1][1] - m * m)]]; }
  function irf(A, S, order, h) {
    const P = order === 0 ? chol2(S) : (() => { const L = chol2([[S[1][1], S[1][0]], [S[0][1], S[0][0]]]); return [[L[1][1], L[1][0]], [L[0][1], L[0][0]]]; })();
    const out = [P];
    for (let i = 1; i <= h; i++) out.push(mul(A, out[i - 1]));
    return out;
  }
  function simVar(A, S, n, r) {
    const L = chol2(S), out = [];
    let y = [0, 0];
    for (let t = -40; t < n; t++) {
      const e = [r.normal(), r.normal()], u = [L[0][0] * e[0], L[1][0] * e[0] + L[1][1] * e[1]];
      y = [A[0][0] * y[0] + A[0][1] * y[1] + u[0], A[1][0] * y[0] + A[1][1] * y[1] + u[1]];
      if (t >= 0) out.push(y);
    }
    return out;
  }
  function solve2(a, b) { const d = a[0][0] * a[1][1] - a[0][1] * a[1][0]; return [(b[0] * a[1][1] - b[1] * a[0][1]) / d, (a[0][0] * b[1] - a[1][0] * b[0]) / d]; }
  function agree(rows) {
    const a = [[0, 0], [0, 0]], c = [0, 0];
    for (const [p, q, v] of rows) { a[0][0] += p * p; a[0][1] += p * q; a[1][0] += p * q; a[1][1] += q * q; c[0] += p * v; c[1] += q * v; }
    return solve2(a, c);
  }
  function blend(m, s, avg, se) { const a = 1 / (s * s), b = 1 / (se * se); return { mean: (a * m + b * avg) / (a + b), sd: 1 / Math.sqrt(a + b) }; }
  function acf(y, lags) { const m = mean(y), d = y.map((v) => v - m), all = d.reduce((q, v) => q + v * v, 0); return range(lags + 1, (k) => d.slice(k).reduce((q, v, t) => q + v * d[t], 0) / all); }
  function pooled(e, se) { const w = se.map((v) => 1 / (v * v)), all = w.reduce((q, v) => q + v, 0); return e.reduce((q, v, i) => q + v * w[i], 0) / all; }
  const pairs = (n) => { const out = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([i, j]); return out; };

  const line = (key, x0, y0, x1, y1, hw, k, e, tone, more) => ({ key, p: [x0, y0, x1, y1], hw, k, e, tone, ...more });
  const dot = (key, x, y, r, k, e, tone, more) => line(key, x, y, x, y, r, k, e, tone, more);
  const strip = (key, pts, hw, k, e, tone, o = {}) => pts.slice(1).map((q, i) => {
    const u = i / Math.max(1, pts.length - 2), a = pts[i];
    if (o.dash && i % 2) return null;
    return line(key + i, a[0], a[1], q[0], q[1], hw, typeof k === "function" ? k(u) : k, typeof e === "function" ? e(u) : e, tone, o.flow ? {} : { from: [a[0], a[1], a[0], a[1]], d: (o.d || 0) + (o.run || 0.9) * u, dur: 0.16, heat: o.heat === undefined ? 0.6 : o.heat });
  }).filter(Boolean);
  const curve = (n, f) => range(n + 1, (i) => f(i / n));
  const under = (pts, x, wide) => Math.max(...pts.filter((q) => q[0] <= x + 1).map((q, i, all) => { const n = all[i + 1]; return q[0] >= x - wide ? q[1] : n && n[0] > x - wide ? lerp(q[1], n[1], (x - wide - q[0]) / (n[0] - q[0])) : -Infinity; })) + 9;
  const rail = (key, x0, y0, x1, y1, k) => line(key, x0, y0, x1, y1, 0.5, (k || 0.17) * 0.42, 0, "white", { d: 0, dur: 0.8 });

  const size = (b) => (b.phone ? { dot: 1.75, beam: 0.95, fine: 0.55, word: 6.2 } : b.wide ? { dot: 4, beam: 2, fine: 1, word: 8.6 } : { dot: 2.6, beam: 1.25, fine: 0.7, word: 6.6 });

  function fitted(n, a, slope, sd, x0, x1, r) {
    const x = range(n, (i) => x0 + (x1 - x0) * (i + 0.15 + 0.7 * r.uniform()) / n), e = x.map((v) => r.normal() * sd(v)), f = ols(x, e);
    return x.map((v, i) => ({ x: v, e: e[i] - f.level - f.slope * v, y: a + slope * v + e[i] - f.level - f.slope * v }));
  }

  function cloud(b, o) {
    const r = rng(o.seed), z = size(b), n = b.phone ? 54 : 92, a = o.a === undefined ? 2 : o.a, s = o.slope === undefined ? 0.5 : o.slope, hi = 6;
    const sd = o.fan ? (v) => 0.1 + 0.2 * v : () => o.sd || 0.62;
    const pts = fitted(n, a, s, sd, 0.12, hi - 0.1, r), top = Math.max(a + s * hi, ...pts.map((p) => p.y)) + 0.35, low = Math.min(0, ...pts.map((p) => p.y - 0.2));
    const X = (v) => b.x + v / hi * b.w, Y = (v) => b.y + b.h - (v - low) / (top - low) * b.h, big = Math.max(...pts.map((p) => Math.abs(p.e)));
    const seen = pts.map((p, i) => { const q = Math.abs(p.e) / big; return dot("o" + i, X(p.x), Y(p.y), z.dot * (0.86 + 0.3 * q), 0.34 + 1.25 * q * q, 0.02 + 0.34 * q * q, "white", { d: 0.5 * r.uniform(), dur: 0.95, curl: 0.3 * (r.uniform() - 0.5), heat: q }); });
    const fit = (flow) => strip("f", curve(48, (u) => [X(u * hi), Y(a + s * u * hi)]), z.beam, 1.7, 0.4, "white", { d: 0.35, run: 0.75, flow });
    const floor = [rail("ax", b.x, b.y + b.h, b.x + b.w, b.y + b.h), rail("ay", b.x, b.y + b.h, b.x, b.y)];
    const names = [{ x: b.x + b.w, y: b.y + b.h - 8, text: "x", align: "r", up: true, i: true }, { x: b.x + 10, y: b.y, text: "y", align: "l", i: true }];
    const out = pts.reduce((m, p) => (Math.abs(p.e) > Math.abs(m.e) ? p : m), pts[0]), at = o.at === undefined ? 4.35 : o.at;
    const ask = { marks: [...floor, ...seen, ...fit()], tags: names }, still = seen.map((m) => ({ ...m, d: 0, dur: 0.7, k: m.k * 0.7, e: m.e * 0.5 }));
    let done = { marks: [...floor, ...still, ...fit(true)], tags: names };
    if (o.step) {
      const x0 = 3, y0 = a + s * x0;
      done = { marks: [...floor, ...still, ...fit(true), line("run", X(x0), Y(y0), X(x0 + 1), Y(y0), z.fine, 0.9, 0.1, "ice", { from: [X(x0), Y(y0), X(x0), Y(y0)], d: 0.2, dur: 0.5 }), line("rise", X(x0 + 1), Y(y0), X(x0 + 1), Y(y0 + s), z.beam * 1.5, 1.8, 0.7, "ice", { from: [X(x0 + 1), Y(y0), X(x0 + 1), Y(y0)], d: 0.6, dur: 0.5, heat: 0.7 })],
        tags: [...names, { x: X(x0 + 0.5), y: Y(y0) + 8, text: "1", align: "c", tone: "ice", cls: "fig", wait: 420 }, { x: X(x0 + 1) + 12, y: Y(y0 + s / 2), text: String(s), align: "l", mid: true, tone: "ice", cls: "fig", wait: 800 }] };
    } else if (o.fan) {
      const g = b.phone ? 12 : 22, slopes = range(g, () => { const q = range(80, (i) => hi * (i + 0.5) / 80), w = q.map((v) => a + s * v + r.normal() * sd(v)); return ols(q, w); });
      done = { marks: [...floor, ...still.map((m) => ({ ...m, k: m.k * 0.4, e: 0 })), ...slopes.flatMap((g0, j) => strip("g" + j + "_", curve(10, (u) => [X(u * hi), Y(g0.level + g0.slope * u * hi)]), z.fine, 0.34, 0.03, "ice", { d: 0.15 + 0.02 * j, run: 0.5, heat: 0.2 })), ...fit(true)], tags: [...names, { x: b.x + (b.phone ? 28 : 40), y: b.y + 2, text: g + " samples, one middle", align: "l", tone: "ice", wait: 700 }], slopes: slopes.map((q) => q.slope) };
    }
    return { ask, done, on: [X(at), Y(a + s * at)], off: [X(at), Y(Math.min(top - 0.3, a + s * at + 1.35))], foot: [X(at), Y(a + s * at)], rest: [X(out.x), Y(out.y)], data: { x: pts.map((p) => p.x), y: pts.map((p) => p.y) } };
  }

  function nodes(b, o) {
    const z = size(b), r = rng(o.seed), y = b.y + b.h * (b.phone ? 0.68 : 0.65), A = [b.x + b.w * 0.06, y], B = [b.x + b.w * 0.5, y], C = [b.x + b.w * 0.94, y];
    const bundle = (key, p, q, n, wide, k, d, tone) => range(n, (s) => {
      const off = n === 1 ? 0 : (s / (n - 1) * 2 - 1) * wide, a = 0.75 + 0.5 * r.uniform();
      return strip(key + s + "_", curve(b.phone ? 14 : 20, (t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t) + off * Math.sin(Math.PI * t) ** a]), z.fine, k * (1 - 0.5 * Math.abs(off / (wide || 1))), 0.05, tone || "white", { d: d + 0.012 * s, run: 0.55, heat: 0.3 });
    }).flat();
    const lift = b.h * (b.phone ? 0.5 : 0.46), arc = (t) => [lerp(A[0], C[0], t), y - lift * 4 * t * (1 - t)];
    const strong = o.strong === undefined ? 0.9 : o.strong, n1 = Math.round(lerp(3, 17, strong)), sag = b.h * 0.13;
    const seat = (key, p, d) => dot(key, p[0], p[1], z.dot * 1.9, 2.1, 1.5, "white", { d, dur: 0.7, heat: 0.9 });
    const seats = [seat("z", A, 0), seat("x", B, 0.3), seat("y", C, 0.6)];
    const names = [["z", A], ["x", B], ["y", C]].map(([t, p], i) => ({ x: p[0], y: p[1] + (b.phone ? 14 : 22), text: t, align: "c", i: true, cls: "var", wait: 200 + 200 * i }));
    const direct = (k, tone, d) => strip("d", curve(b.phone ? 34 : 56, arc), z.fine * 1.2, k, k * 0.2, tone, { d, run: 0.8, dash: true, heat: 0.2 });
    const base = () => [...seats, ...bundle("p", A, B, n1, sag, 0.5, 0.15), ...bundle("q", B, C, 9, sag * 0.62, 0.42, 0.45)];
    const top = arc(0.5);
    const all = curve(b.phone ? 34 : 56, arc), third = Math.round(all.length * 0.36);
    const cut = [all.slice(0, third), all.slice(all.length - third)].flatMap((part, i) => strip("d" + i + "_", part, z.fine, 0.3, 0.02, "white", { d: 0.5, run: 0.7, dash: true }));
    const ask = { marks: [...base(), ...(o.only ? cut : direct(0.42, "white", 0.6))], tags: [...names, o.only ? null : { x: top[0], y: top[1] - 12, text: "?", align: "c", up: true, cls: "fig", wait: 900 }].filter(Boolean) };
    const still = base().map((m) => ({ ...m, from: undefined, d: 0, dur: 0.5 }));
    const done = o.only
      ? { marks: [...still, line("s0", top[0] - 9, top[1] - 13, top[0] - 9, top[1] + 13, z.beam, 1.6, 0.6, "white", { d: 0.2, dur: 0.5 }), line("s1", top[0] + 9, top[1] - 13, top[0] + 9, top[1] + 13, z.beam, 1.6, 0.6, "white", { d: 0.2, dur: 0.5 }), ...cut], tags: [...names, { x: top[0], y: top[1] - 26, text: "no direct path", align: "c", up: true, wait: 500 }] }
      : { marks: [...still, ...direct(1.5, "amber", 0.1)], tags: [...names, { x: top[0], y: top[1] - 12, text: "still possible", align: "c", up: true, tone: "amber", wait: 500 }] };
    const m = [lerp(B[0], C[0], 0.5), y];
    return { ask, done, on: m, off: [m[0], y - b.h * 0.26], foot: m, rest: [A[0], A[1]] };
  }

  function did(b, o) {
    const z = size(b), [t0, t1, c0, c1] = o.values, lo = Math.min(t0, t1, c0, c1), hi = Math.max(t0, t1, c0, c1), pad = (hi - lo) * 0.16, long = Math.max(2, ...o.values.map((v) => spoken(v).length)) - 2, inL = (b.phone ? 34 : 62) + long * (b.phone ? 9 : b.wide ? 18 : 14), inR = b.phone ? 96 : 150;
    const X = (u) => b.x + inL + u * (b.w - inL - inR), Y = (v) => b.y + b.h - (v - lo + pad) / (hi - lo + 2 * pad) * b.h, gap = t1 - t0 - (c1 - c0), would = t0 + c1 - c0;
    const go = (key, p, q, tone, d, flow) => strip(key, curve(30, (u) => [X(u), Y(lerp(p, q, u))]), z.beam * 1.1, 1.8, 0.45, tone, { d, run: 0.8, flow });
    const ends = [["t0", 0, t0, "white"], ["t1", 1, t1, "white"], ["c0", 0, c0, "ice"], ["c1", 1, c1, "ice"]].map(([k, u, v, tone], i) => dot("end" + k, X(u), Y(v), z.dot * 1.5, 2.1, 1.3, tone, { d: 0.1 + 0.7 * u, dur: 0.6, heat: 0.8 }));
    const posts = [rail("p0", X(0), b.y + b.h, X(0), b.y + b.h * 0.02, 0.13), rail("p1", X(1), b.y + b.h, X(1), b.y + b.h * 0.02, 0.13)];
    const apart = b.phone ? 23 : b.wide ? 44 : 34, seat = (v, w) => { const mid = (Y(v) + Y(w)) / 2, far = Y(v) - Y(w); return Math.abs(far) >= apart ? Y(v) : mid + (far > 0 || (far === 0 && v < w) ? 1 : -1) * apart / 2; };
    const num = (u, v, text, tone, wait, sub) => ({ x: X(u) + (u ? 14 : -14), y: seat(v, tone === "ice" ? (u ? t1 : t0) : u ? c1 : c0), text, sub, align: u ? "l" : "r", mid: true, tone, cls: "fig", wait });
    const tags = [num(0, t0, spoken(t0), "white", 250), num(1, t1, spoken(t1), "white", 900, "treated"), num(0, c0, spoken(c0), "ice", 250), num(1, c1, spoken(c1), "ice", 900, "control"), { x: X(0), y: b.foot, text: "before", align: "c" }, { x: X(1), y: b.foot, text: "after", align: "c" }];
    const ask = { marks: [...posts, ...go("t", t0, t1, "white", 0.15), ...go("c", c0, c1, "ice", 0.25), ...ends], tags };
    const done = { marks: [...posts, ...go("t", t0, t1, "white", 0, true), ...go("c", c0, c1, "ice", 0, true), ...ends, ...strip("w", curve(b.phone ? 34 : 46, (u) => [X(u), Y(lerp(t0, would, u))]), z.fine * 1.2, 0.9, 0.12, "ice", { d: 0.1, run: 0.6, dash: true }), line("gap", X(1), Y(would), X(1), Y(t1), z.beam * 2, 2.1, 1.1, "white", { from: [X(1), Y(would), X(1), Y(would)], d: 0.7, dur: 0.6, heat: 0.9 })],
      tags: [...tags.slice(0, 2).map((t, i) => (i === 1 ? { ...t, sub: null } : t)), ...tags.slice(2), { x: X(1) - 16, y: (Y(would) + Y(t1)) / 2, text: spoken(gap), align: "r", mid: true, cls: "big", wait: 1000 }] };
    return { ask, done, on: [X(1), Y(t1)], off: [X(1), Y(lerp(would, t1, 0.35))], foot: [X(1), Y(t1)], rest: [X(0), Y(t0)], gap };
  }

  function paths(b, o) {
    const r = rng(o.seed), z = size(b), T = 12, law = 5.5, X = (t) => b.x + (t + 0.4) / (T - 0.2) * b.w, grow = (t) => (t > law ? 1.4 + 2.6 * (1 - Math.exp(-(t - law) / 2.4)) : 0);
    const c = range(T, (t) => 8 + 0.42 * t + 0.16 * r.normal()), shift = 3, w = range(T, (t) => 8 + shift + 0.42 * t + 0.16 * r.normal()), y = w.map((v, t) => v + grow(t)), lo = Math.min(...c) - 0.6, hi = Math.max(...y) + 0.5, Y = (v) => b.y + b.h - (v - lo) / (hi - lo) * b.h;
    const path = (key, v, tone, d, flow) => strip(key, range(T, (t) => [X(t), Y(v[t])]), z.beam, 1.6, 0.36, tone, { d, run: 0.9, flow });
    const beads = (key, v, tone) => v.map((q, t) => dot(key + t, X(t), Y(q), z.dot, 1.5, 0.4, tone, { d: 0.1 + 0.07 * t, dur: 0.6, heat: 0.5 }));
    const wall = rail("law", X(law), b.y + b.h, X(law), b.y, 0.3), tags = [{ x: X(law) + 8, y: b.y, text: "treatment", align: "l" }, { x: X(T - 1), y: Y(y[T - 1]) - 14, text: "treated", align: "r", up: true }, { x: X(T - 1), y: under(range(T, (t) => [X(t), Y(c[t])]), X(T - 1), z.word * 7), text: "control", align: "r", tone: "ice" }];
    const all = (flow) => [wall, ...path("t", y, "white", 0.1, flow), ...path("c", c, "ice", 0.2, flow), ...beads("a", y, "white"), ...beads("b", c, "ice")];
    const off = Math.floor(law), would = range(T - off, (i) => [X(off + i), Y(w[off + i])]);
    const done = { marks: [...all(true), ...strip("w", range(41, (i) => { const u = i / 40 * (T - 1 - off), j = Math.min(T - 2, off + Math.floor(u)), f = u - (j - off); return [X(off + u), Y(lerp(w[j], w[j + 1], f))]; }), z.fine * 1.2, 0.95, 0.12, "ice", { d: 0.1, run: 0.7, dash: true }), ...range(T - off - 1, (i) => line("e" + i, X(off + 1 + i), Y(w[off + 1 + i]), X(off + 1 + i), Y(y[off + 1 + i]), z.fine * 1.5, 1.1, 0.24, "white", { from: [would[i + 1][0], would[i + 1][1], would[i + 1][0], would[i + 1][1]], d: 0.6 + 0.06 * i, dur: 0.5 }))], tags: [...tags, { x: X(T - 1), y: under(would, X(T - 1), z.word * 14), text: "untreated path", align: "r", tone: "ice", wait: 700 }] };
    const at = 9;
    return { ask: { marks: all(), tags }, done, on: [X(at), Y(y[at])], off: [X(at), Y(y[at] + 1.7)], foot: [X(at), Y(y[at])], rest: [X(0), Y(y[0])] };
  }

  function panel(b, o) {
    const r = rng(o.seed), z = size(b), G = 5, m = b.phone ? 8 : 11, beta = 0.8, units = range(G, (g) => {
      const cx = 1.7 + 1.65 * g, level = 9.6 - 2.05 * g, x = range(m, (i) => cx + 1.9 * ((i + 0.5) / m - 0.5) + 0.12 * r.normal()), y = x.map((v) => level + beta * (v - cx) + 0.2 * r.normal());
      return { x, y, mx: mean(x), my: mean(y) };
    });
    const all = units.flatMap((u) => u.x.map((x, i) => [x, u.y[i]])), wx = units.flatMap((u) => u.x.map((x) => x - u.mx)), wy = units.flatMap((u) => u.y.map((y) => y - u.my)), within = ols(wx, wy), pooled = ols(all.map((p) => p[0]), all.map((p) => p[1]));
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs) - 0.4, x1 = Math.max(...xs) + 0.4, y0 = Math.min(...ys) - 0.5, y1 = Math.max(...ys) + 0.5;
    const X = (v) => b.x + (v - x0) / (x1 - x0) * b.w, Y = (v) => b.y + b.h - (v - y0) / (y1 - y0) * b.h, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const reach = Math.max(...wx.map(Math.abs)) * 1.15, tall = Math.max(...wy.map(Math.abs)) * 1.5, WX = (v) => b.x + b.w * (0.5 + 0.46 * v / reach), WY = (v) => b.y + b.h * (0.5 - 0.46 * v / tall);
    const tone = (g) => (g % 2 ? "ice" : "white");
    const seen = units.flatMap((u, g) => u.x.map((x, i) => dot("o" + g + "_" + i, X(x), Y(u.y[i]), z.dot, 1.05, 0.2, tone(g), { d: 0.35 * r.uniform(), dur: 0.9, heat: 0.4 })));
    const bars = units.map((u, g) => line("m" + g, X(Math.min(...u.x)) - 8, Y(u.my), X(Math.max(...u.x)) + 8, Y(u.my), z.fine, 0.6, 0.06, tone(g), { from: [X(u.mx), Y(u.my), X(u.mx), Y(u.my)], d: 0.5 + 0.08 * g, dur: 0.5 }));
    const home = units.flatMap((u, g) => u.x.map((x, i) => dot("o" + g + "_" + i, WX(x - u.mx), WY(u.y[i] - u.my), z.dot, 1.05, 0.2, tone(g), { d: 0.1 * g, dur: 1.15, heat: 0.4 })));
    const fit = strip("f", curve(40, (u) => { const v = lerp(-reach, reach, u); return [WX(v), WY(within.slope * v)]; }), z.beam, 1.8, 0.42, "white", { d: 0.9, run: 0.6 });
    const cross = [rail("cx", b.x, WY(0), b.x + b.w, WY(0), 0.14), rail("cy", WX(0), b.y, WX(0), b.y + b.h, 0.14)];
    const at = reach * 0.62;
    return { ask: { marks: [...seen, ...bars], tags: units.map((u, g) => ({ x: g === G - 1 ? X(Math.min(...u.x)) - 14 : X(Math.max(...u.x)) + 14, y: Y(u.my), text: "unit " + (g + 1), align: g === G - 1 ? "r" : "l", mid: true, wait: 500 + 80 * g })) }, done: { marks: [...cross, ...home, ...fit], tags: [{ x: WX(0) + 8, y: b.y, text: b.phone ? "own means, at zero" : "each unit's own mean, at zero", align: "l", wait: 900 }] }, on: [WX(at), WY(within.slope * at)], off: [WX(at), WY(within.slope * at) - b.h * 0.24], foot: [WX(at), WY(within.slope * at)], slip: { off: [X(units[2].mx) + b.w * 0.16, Y(units[2].my) - b.h * 0.2], foot: [X(units[2].mx) + b.w * 0.16, Y(units[2].my)] }, rest: [X(units[0].x[0]), Y(units[0].y[0])], within: within.slope, pooled: pooled.slope, units };
  }

  const VA = [[0.86, -0.42], [0.36, 0.72]], VS = [[1, 0.55], [0.55, 1]];
  function series(b, o) {
    const r = rng(o.seed), z = size(b), n = 56, y = simVar(VA, VS, n, r), half = b.h * 0.5, top = Math.max(...y.flat().map(Math.abs)), X = (t) => b.x + t / (n - 1) * b.w, Y = (j, v) => b.y + half * (j + 0.5) - v / top * half * 0.46;
    const one = (j, tone, d, flow) => strip("s" + j + "_", range(n, (t) => [X(t), Y(j, y[t][j])]), z.beam, 1.6, 0.36, tone, { d, run: 1, flow });
    const zero = [0, 1].map((j) => rail("z" + j, b.x, Y(j, 0), b.x + b.w, Y(j, 0), 0.13));
    const ev = eigen2(VA), R = Math.min(b.w, b.h) * 0.42, cx = b.x + b.w * 0.5, cy = b.y + b.h * 0.5;
    const ring = strip("u", curve(96, (u) => [cx + R * Math.cos(2 * Math.PI * u), cy - R * Math.sin(2 * Math.PI * u)]), z.beam, 1.1, 0.25, "ice", { d: 0.1, run: 0.9 });
    const roots = ev.map(([a, i], j) => dot("ev" + j, cx + R * a, cy - R * i, z.dot * 2, 2.2, 1.5, "white", { d: 0.7, dur: 0.8, heat: 0.9 }));
    const cross = [rail("cx", cx - R * 1.12, cy, cx + R * 1.12, cy, 0.15), rail("cy", cx, cy - R * 1.12, cx, cy + R * 1.12, 0.15)];
    const last = Math.round(n * 0.7), near = Math.ceil(n * 0.09), named = (j, text, tone) => { const own = y.slice(0, near).map((q) => q[j]), over = Math.max(...own) <= -Math.min(...own); return { x: b.x, y: over ? Y(j, top) - 2 : Y(j, -top) + 2, text, align: "l", i: true, up: !over, tone }; };
    return { ask: { marks: [...zero, ...one(0, "white", 0.1), ...one(1, "ice", 0.2)], tags: [named(0, "y₁"), named(1, "y₂", "ice")] }, done: { marks: [...cross, ...ring, ...roots], tags: [{ x: cx + R * 0.72, y: cy - R * 0.72 - 10, text: "1", align: "l", up: true, tone: "ice" }, { x: cx + R * ev[0][0] - (b.phone ? 12 : 18), y: cy - R * ev[0][1], text: "eigenvalue " + Math.hypot(ev[0][0], ev[0][1]).toFixed(2), align: "r", mid: true, wait: 900 }] }, on: [cx + R * ev[0][0], cy - R * ev[0][1]], off: [cx + R * 0.98, cy - R * 0.86], foot: [cx + R * Math.cos(0.7205), cy - R * Math.sin(0.7205)], slip: { off: [X(last), Y(0, y[last][0]) + (y[last][0] > 0 ? 1 : -1) * half * 0.34], foot: [X(last), Y(0, y[last][0])] }, rest: [X(n - 1), Y(0, y[n - 1][0])], eigen: ev };
  }

  function response(b, o) {
    const z = size(b), h = 16, one = irf(VA, VS, 0, h).map((m) => m[1][0]), two = irf(VA, VS, 1, h).map((m) => m[1][0]), top = Math.max(...one, ...two), lo = Math.min(0, ...one, ...two), Y = (v) => b.y + b.h - (v - lo * 1.15) / (top * 1.12 - lo * 1.15) * b.h, X = (t) => b.x + t / h * b.w;
    const run = (key, v, tone, k, d, flow) => [...strip(key, range(h + 1, (t) => [X(t), Y(v[t])]), z.beam, 1.6 * k, 0.4 * k, tone, { d, run: 0.9, flow }), ...v.map((q, t) => line(key + "v" + t, X(t), Y(0), X(t), Y(q), z.fine, 0.34 * k, 0.03, tone, flow ? {} : { from: [X(t), Y(0), X(t), Y(0)], d: d + 0.9 * t / h, dur: 0.4 }))];
    const base = rail("ax", b.x, Y(0), b.x + b.w, Y(0), 0.24), name = [{ x: X(4) + (b.phone ? 10 : 18), y: Y(one[4]) - (b.phone ? 10 : 24), text: "first, then second", align: "l", up: true }, { x: b.x + b.w, y: b.foot, text: "16 periods", align: "r" }, { x: b.x, y: b.foot, text: "shock", align: "l" }];
    const at = 5;
    return { ask: { marks: [base, ...run("a", one, "white", 1, 0.1)], tags: name }, done: { marks: [base, ...run("a", one, "white", 0.75, 0, true), ...run("b", two, "ice", 1, 0.2)], tags: [...name, { x: X(12), y: Y(two[12]) + (b.phone ? 12 : 22), text: "second, then first", align: "c", tone: "ice", wait: 900 }] }, on: [X(at), Y(one[at])], off: [X(at), Y(one[at]) - b.h * 0.24], foot: [X(at), Y(one[at])], rest: [X(0), Y(one[0])], one, two };
  }

  function sCurve(b, o) {
    const r = rng(o.seed), z = size(b), beta = o.beta, span = o.span || 4.6 / beta, X = (v) => b.x + (v + span) / (2 * span) * b.w, Y = (p) => b.y + b.h * (0.95 - 0.9 * p), P = (v) => logistic(beta * v), n = b.phone ? 40 : 74;
    const seen = range(n, (i) => { const v = lerp(-span, span, (i + r.uniform()) / n), one = r.uniform() < P(v); return dot("o" + i, X(v), Y(one ? 1 : 0), z.dot * 0.9, 0.85, 0.12, "white", { d: 0.5 * r.uniform(), dur: 0.8, heat: 0.3 }); });
    const s = (flow) => strip("f", curve(70, (u) => { const v = lerp(-span, span, u); return [X(v), Y(P(v))]; }), z.beam, 1.8, 0.42, "white", { d: 0.25, run: 0.9, flow }), walls = [rail("p0", b.x, Y(0), b.x + b.w, Y(0), 0.16), rail("p1", b.x, Y(1), b.x + b.w, Y(1), 0.16)], tags = [{ x: b.x, y: Y(1) + 8, text: "1", align: "l" }, { x: b.x + b.w, y: Y(0) - 8, text: "0", align: "r", up: true }];
    const still = seen.map((m) => ({ ...m, k: m.k * 0.6, d: 0 }));
    let done;
    if (o.odds) {
      const at = [0, 1, 2, 3];
      done = { marks: [...walls, ...still, ...s(true), ...at.map((v, i) => line("st" + i, X(v), Y(0), X(v), Y(P(v)), z.beam, 1.3, 0.3, "ice", { from: [X(v), Y(0), X(v), Y(0)], d: 0.15 + 0.14 * i, dur: 0.5, heat: 0.4 })), ...at.map((v, i) => dot("sd" + i, X(v), Y(P(v)), z.dot * 1.5, 2, 1, "white", { d: 0.3 + 0.14 * i, dur: 0.5, heat: 0.8 }))], tags: [...tags, ...at.map((v, i) => ({ x: X(v), y: Y(P(v)) - 14, text: String(Math.round(Math.exp(beta * v))), align: "c", up: true, cls: "fig", wait: 350 + 160 * i })), { x: X(0) - 14, y: Y(P(0)) - 14, text: "odds", align: "r", up: true, wait: 350 }] };
    } else {
      const at = [-0.62, 0, 0.62].map((u) => u * span), len = b.w * (b.phone ? 0.16 : 0.13);
      done = { marks: [...walls, ...still, ...s(true).map((m) => ({ ...m, k: 1.1, e: 0.2 })), ...at.map((v, i) => { const g = beta * P(v) * (1 - P(v)), dx = len / b.w * 2 * span; return line("tg" + i, X(v - dx), Y(P(v) - g * dx), X(v + dx), Y(P(v) + g * dx), z.beam * 1.3, 1.9, 0.6, "ice", { from: [X(v), Y(P(v)), X(v), Y(P(v))], d: 0.15 + 0.15 * i, dur: 0.6, heat: 0.6 }); })], tags: [...tags, ...at.map((v, i) => ({ x: X(v) + (i === 2 ? 0 : 12), y: Y(P(v)) + (i === 2 ? 26 : 22), text: (beta * P(v) * (1 - P(v))).toFixed(2), align: i === 2 ? "c" : "l", cls: "fig", tone: "ice", wait: 450 + 160 * i }))] };
    }
    const at = span * 0.3;
    return { ask: { marks: [...walls, ...seen, ...s()], tags }, done, on: [X(at), Y(P(at))], off: [X(at), Y(P(at)) + b.h * 0.3], foot: [X(at), Y(P(at))], rest: [X(-span * 0.9), Y(P(-span * 0.9))] };
  }

  function beams(b, o) {
    const r = rng(o.seed), z = size(b), m = o.m, R = Math.min(b.w, b.h) * 0.5, cx = b.x + b.w * 0.5, cy = b.y + b.h * 0.5, turn = r.uniform() * 0.4 + 0.28;
    const rows = range(m, (j) => { const t = turn + Math.PI * j / m; return [Math.cos(t), Math.sin(t), (j % 2 ? 1 : -1) * (0.05 + 0.075 * r.uniform())]; }), best = agree(rows), S = R * (b.phone ? 0.95 : 0.92);
    const far = Math.hypot(b.w, b.h), ray = rows.map(([p, q, v], j) => { const x = cx + p * v * S, y = cy - q * v * S; let a = -far, c = far; const dx = -q, dy = -p; for (const [d0, pos, lo, hi] of [[dx, x, b.x - (b.phone ? 24 : 0), b.x + b.w + (b.phone ? 24 : 40)], [dy, y, b.y, b.y + b.h]]) { if (Math.abs(d0) < 1e-9) continue; const u = (lo - pos) / d0, w = (hi - pos) / d0; a = Math.max(a, Math.min(u, w)); c = Math.min(c, Math.max(u, w)); } return { j, a: [x + dx * a, y + dy * a], c: [x + dx * c, y + dy * c] }; });
    const lines = (d, k) => ray.flatMap(({ j, a, c }) => strip("l" + j + "_", curve(24, (u) => [lerp(a[0], c[0], u), lerp(a[1], c[1], u)]), z.beam, k, 0.32 * k, "white", { d: d + 0.12 * j, run: 0.6 }));
    const cross = pairs(m).map(([i, j]) => solve2([[rows[i][0], rows[i][1]], [rows[j][0], rows[j][1]]], [rows[i][2], rows[j][2]])).map((t, i) => dot("x" + i, cx + t[0] * S, cy - t[1] * S, z.dot, 1.6, 0.6, "ice", { d: 0.1 + 0.05 * i, dur: 0.5, heat: 0.6 }));
    const at = [cx + best[0] * S, cy - best[1] * S];
    return { ask: { marks: lines(0.05, 1.3), tags: [{ x: b.x, y: b.foot, text: m + " conditions, each a line", align: "l" }] }, done: { marks: [...lines(0, 0.8).map((q) => ({ ...q, from: undefined, d: 0 })), ...cross], tags: [{ x: b.x, y: b.foot, text: pairs(m).length + " crossings, no single point", align: "l", wait: 400 }] }, on: at, off: [at[0] + R * 0.5, at[1] - R * 0.36], foot: at, rest: [ray[0].a[0], ray[0].a[1]], best, rows };
  }

  function bars(b, o) {
    const z = size(b), m = o.m, k = o.k, gap = b.w / m, X = (i) => b.x + gap * (i + 0.5), top = b.y + b.h * 0.1, base = b.y + b.h, hw = b.phone ? 1.3 : b.wide ? 3.2 : 2, cut = b.phone ? 8 : 14;
    const tall = (i, s, tone, d) => range(cut, (j) => line("b" + i + "_" + j, X(i), lerp(base, top, s * j / cut), X(i), lerp(base, top, s * (j + 1) / cut), hw, tone === "flat" ? 0.5 : 1.9, tone === "flat" ? 0.02 : 0.4, tone, { d, dur: 0.8, heat: tone === "flat" ? 0 : 0.35 }));
    const floor = rail("ax", b.x, base + 1, b.x + b.w, base + 1, 0.2);
    const ask = { marks: [floor, ...range(m, (i) => tall(i, 1, "white", 0.05 * i)).flat()], tags: range(m, (i) => ({ x: X(i), y: b.foot, text: String(i + 1), align: "c", wait: 200 + 50 * i })) };
    const done = { marks: [floor, ...range(m, (i) => tall(i, i < k ? 0.04 : 1, i < k ? "flat" : "white", 0.06 * (i < k ? i : 0))).flat()], tags: [{ x: (X(0) + X(k - 1)) / 2, y: b.foot, text: k + " spent on parameters", align: "c", wait: 500 }, { x: (X(k) + X(m - 1)) / 2, y: b.foot, text: String(m - k) + " left to test", align: "c", hot: true, wait: 700 }] };
    const at = X(m - 2);
    return { free: m - k, ask, done, on: [at, top], off: [at + gap * 0.5, lerp(base, top, 0.45)], foot: [at + gap * 0.5, base], rest: [X(0), top] };
  }

  function ellipse(b, o) {
    const r = rng(o.seed), z = size(b), n = b.phone ? 170 : 340, S = [[1, 0.78], [0.78, 0.82]], L = chol2(S), cx = b.x + b.w * 0.5, cy = b.y + b.h * 0.5, U = Math.min(b.w, b.h) * 0.158, ex = b.w > b.h ? 1.25 : 1;
    const raw = range(n, () => [r.normal(), r.normal()]), q = raw.map(([a, c]) => [L[0][0] * a, L[1][0] * a + L[1][1] * c]);
    const d2 = raw.map(([a, c]) => Math.hypot(a, c)), glow = (d) => clamp(1.35 - 0.38 * d, 0.2, 1.3);
    const place = (key, list, d) => list.map(([a, c], i) => dot(key + i, cx + a * U * ex, cy - c * U, z.dot * 0.95, glow(d2[i]), 0.16 * glow(d2[i]), "white", { d: d * r.uniform(), dur: 1, heat: 0.3 }));
    const ring = (key, M, s, tone, d) => strip(key, curve(80, (u) => { const a = Math.cos(2 * Math.PI * u) * s, c = Math.sin(2 * Math.PI * u) * s; return [cx + (M[0][0] * a + M[0][1] * c) * U * ex, cy - (M[1][0] * a + M[1][1] * c) * U]; }), z.fine * 1.2, 1, 0.16, tone, { d, run: 0.8 });
    const axes = [rail("cx", b.x, cy, b.x + b.w, cy, 0.12), rail("cy", cx, b.y, cx, b.y + b.h, 0.12)], I = [[1, 0], [0, 1]];
    return { ask: { marks: [...axes, ...place("o", q, 0.4), ...ring("r", L, 2, "ice", 0.4)], tags: [{ x: cx + L[0][0] * 2 * U * ex + 10, y: cy - L[1][0] * 2 * U - 10, text: "S", align: "l", up: true, i: true, cls: "var", tone: "ice" }] }, done: { marks: [...axes, ...place("o", raw, 0.2), ...ring("r", I, 2, "ice", 0.4)], tags: [{ x: cx, y: Math.min(b.foot, cy + 2.5 * U + 8), text: "weighted by the inverse of S", align: "c", tone: "ice", wait: 700 }] }, on: [cx, cy], off: [cx + 2.6 * U * ex, cy + 1.6 * U], foot: [cx, cy], rest: [cx - 2 * U * ex, cy + 1.7 * U], S, L, unit: [U * ex, U], centre: [cx, cy] };
  }

  function thousand(b, o) {
    const r = rng(o.seed), z = size(b), lit = Math.round(o.p * 1000), R = Math.min(b.w, b.h) * 0.5, cx = b.x + b.w / 2, cy = b.y + b.h / 2, turn = Math.PI * (3 - Math.sqrt(5)), pick = new Set();
    while (pick.size < lit) pick.add(Math.floor(80 + r.uniform() * 860));
    const at = (i) => { const q = R * Math.sqrt((i + 0.5) / 1000); return [cx + q * Math.cos(i * turn), cy + q * Math.sin(i * turn)]; }, rad = clamp(R / 172, 0.9, 3.4), list = [...pick], first = list[0], far = at(list[list.length - 1]), way = at(first)[1] - b.h * 0.2 < b.y ? 1 : -1;
    const seen = (dim) => range(1000, (i) => { const [x, y] = at(i), hot = pick.has(i); return dot("o" + i, x, y, hot ? rad * 2 : rad, hot ? 2.4 : dim, hot ? 2.2 : 0.008, "white", { d: 0.7 * i / 1000, dur: 0.9, heat: hot ? 1 : 0 }); });
    const tags = [{ x: cx, y: b.foot, text: lit + " in 1,000", align: "c" }];
    return { ask: { marks: seen(0.36), tags }, done: { marks: seen(0.2), tags }, on: at(first), off: [at(first)[0], at(first)[1] + way * b.h * 0.2], foot: at(first), rest: at(first), lit, far };
  }

  function bell(b, o) {
    const r = rng(o.seed), z = size(b), n = b.phone ? 230 : 460, take = 30, draws = range(n, () => { let s = 0; for (let i = 0; i < take; i++) s += -Math.log(1 - r.uniform()); return (s / take - 1) * Math.sqrt(take); });
    const lo = -3.2, hi = 3.6, cols = b.phone ? 34 : 46, step = (hi - lo) / cols, pile = new Array(cols).fill(0), order = draws.map((v, i) => [Math.floor((clamp(v, lo, hi - 1e-9) - lo) / step), i]), most = (() => { const c = new Array(cols).fill(0); for (const [g] of order) c[g]++; return Math.max(...c, n * step * phi(0)); })();
    const dy = b.h * 0.94 / most, X = (v) => b.x + (v - lo) / (hi - lo) * b.w, base = b.y + b.h, rad = clamp(Math.min(dy, b.w / cols) * 0.3, 0.9, 3.2);
    const seen = order.map(([g, i]) => { const y = base - (pile[g]++ + 0.5) * dy; return dot("o" + i, b.x + (g + 0.5) / cols * b.w, y, rad, 0.62, 0.05, "white", { d: 0.7 * r.uniform(), dur: 0.95, heat: 0.2 }); });
    const c = strip("f", curve(90, (u) => { const v = lerp(lo, hi, u); return [X(v), base - n * step * phi(v) * dy]; }), z.beam, 1.7, 0.42, "ice", { d: 0.5, run: 0.8 }), floor = rail("ax", b.x, base + 1, b.x + b.w, base + 1, 0.18), at = 0.75, top = base - n * step * phi(at) * dy;
    return { ask: { marks: [floor, ...seen, ...c], tags: [{ x: b.x, y: b.foot, text: n + " averages of " + take + " draws", align: "l" }] }, done: null, on: [X(at), top], off: [X(2.6), base - b.h * 0.42], foot: [X(2.6), base - n * step * phi(2.6) * dy], rest: [X(-3), base - 4], draws };
  }

  function hill(b, o) {
    const r = rng(o.seed), z = size(b), n = 40, truth = 1.4, data = range(n, () => -Math.log(1 - r.uniform()) / truth), sum = data.reduce((s, v) => s + v, 0), L = (t) => n * Math.log(t) - t * sum, best = n / sum, lo = best * 0.36, hi = best * 2.1, top = L(best), low = Math.min(L(lo), L(hi));
    const X = (t) => b.x + (t - lo) / (hi - lo) * b.w, Y = (v) => b.y + b.h * 0.05 + (top - v) / (top - low) * b.h * 0.9;
    const steps = [lo * 1.12];
    for (let i = 0; i < 6; i++) { const t = steps[i]; steps.push(t + (n / t - sum) / (n / (t * t))); }
    const c = strip("f", curve(80, (u) => { const t = lerp(lo, hi, u); return [X(t), Y(L(t))]; }), z.beam, 1.7, 0.42, "white", { d: 0.1, run: 0.9 });
    const veil = range(b.phone ? 60 : 110, (i) => { const t = lerp(lo, hi, i / (b.phone ? 59 : 109)); return line("v" + i, X(t), b.y + b.h, X(t), Y(L(t)), z.fine, 0.13, 0.01, "white", { from: [X(t), b.y + b.h, X(t), b.y + b.h], d: 0.1 + 0.9 * i / 110, dur: 0.5 }); });
    const climb = steps.slice(0, 6).map((t, i) => dot("n" + i, X(t), Y(L(t)), z.dot * 1.3, 1.9, 0.9, "ice", { d: 0.6 + 0.12 * i, dur: 0.5, heat: 0.7 }));
    return { ask: { marks: [...veil, ...c, ...climb], tags: [{ x: X(best), y: Y(top) - 14, text: "log likelihood", align: "c", up: true, wait: 700 }] }, done: null, on: [X(best), Y(top)], off: [X(lerp(best, hi, 0.62)), Y(top)], foot: [X(lerp(best, hi, 0.62)), Y(L(lerp(best, hi, 0.62)))], rest: [X(steps[0]), Y(L(steps[0]))], best, steps, data };
  }

  function fan(b, o) {
    const r = rng(o.seed), z = size(b), n = 44, h = 14, ar = 0.82, y = [0];
    for (let t = 1; t < n; t++) y.push(ar * y[t - 1] + r.normal());
    const f = range(h + 1, (k) => ar ** k * y[n - 1]), sd = range(h + 1, (k) => Math.sqrt(range(k, (j) => ar ** (2 * j)).reduce((s, v) => s + v, 0))), top = Math.max(...y.map(Math.abs), ...f.map((v, k) => Math.abs(v) + 1.96 * sd[k]), Math.abs(f[7]) + 2.9 * sd[7]) * 1.05, X = (t) => b.x + t / (n + h - 1) * b.w, Y = (v) => b.y + b.h * 0.5 - v / top * b.h * 0.48;
    const past = strip("s", range(n, (t) => [X(t), Y(y[t])]), z.beam, 1.6, 0.36, "white", { d: 0.05, run: 0.8 }), mid = strip("m", range(h + 1, (k) => [X(n - 1 + k), Y(f[k])]), z.beam, 1.5, 0.36, "ice", { d: 0.85, run: 0.4 });
    const band = [0.5, 1, 1.5, 1.96].flatMap((q, i) => [1, -1].flatMap((s) => strip("b" + i + (s > 0 ? "u" : "l"), range(h + 1, (k) => [X(n - 1 + k), Y(f[k] + s * q * sd[k])]), z.fine, 0.75 - 0.14 * i, 0.06, "ice", { d: 0.9 + 0.06 * i, run: 0.4 }))), veil = range(h * 6, (i) => { const u = i / (h * 6 - 1) * h, k = Math.min(h - 1, Math.floor(u)), w = u - k, m = lerp(f[k], f[k + 1], w), q = 1.96 * lerp(sd[k], sd[k + 1], w); return line("w" + i, X(n - 1 + u), Y(m - q), X(n - 1 + u), Y(m + q), z.fine, 0.1, 0.01, "ice", { from: [X(n - 1 + u), Y(m), X(n - 1 + u), Y(m)], d: 0.9 + 0.5 * u / h, dur: 0.4 }); });
    const at = 7;
    return { ask: { marks: [rail("ax", b.x, Y(0), b.x + b.w, Y(0), 0.13), ...veil, ...past, ...mid, ...band], tags: [{ x: X(n - 1 + h), y: b.foot, text: "95 in 100 inside", align: "r", tone: "ice" }] }, done: null, on: [X(n - 1 + at), Y(f[at])], off: [X(n - 1 + at), Y(f[at] + 2.9 * sd[at])], foot: [X(n - 1 + at), Y(f[at] + 1.96 * sd[at])], rest: [X(n - 1), Y(y[n - 1])], sd, f, y };
  }

  function walks(b, o) {
    const r = rng(o.seed), z = size(b), n = 64, pull = 0.24, a = [0], c = [2.2];
    for (let t = 1; t < n; t++) { const e = r.normal() * 0.62, gap = c[t - 1] - a[t - 1]; a.push(a[t - 1] + e + 0.12 * r.normal()); c.push(o.loose ? c[t - 1] + 0.66 * r.normal() : c[t - 1] + e - pull * gap + 0.42 * r.normal()); }
    const all = [...a, ...c], lo = Math.min(...all), hi = Math.max(...all), X = (t) => b.x + t / (n - 1) * b.w, Y = (v) => b.y + b.h * 0.97 - (v - lo) / (hi - lo) * b.h * 0.94;
    const ties = o.loose ? [] : range(n, (t) => line("g" + t, X(t), Y(a[t]), X(t), Y(c[t]), z.fine, 0.16 + 0.5 * Math.min(1, Math.abs(c[t] - a[t]) / 2.4), 0.03, "amber", { from: [X(t), Y((a[t] + c[t]) / 2), X(t), Y((a[t] + c[t]) / 2)], d: 0.1 + 0.9 * t / n, dur: 0.4 }));
    const at = Math.round(n * 0.62);
    return { ask: { marks: [...ties, ...strip("s", range(n, (t) => [X(t), Y(a[t])]), z.beam, 1.6, 0.36, "white", { d: 0.05, run: 0.95 }), ...strip("t", range(n, (t) => [X(t), Y(c[t])]), z.beam, 1.6, 0.36, "ice", { d: 0.05, run: 0.95 })], tags: [{ x: b.x, y: b.foot, text: o.loose ? "two walks, no tie" : "two walks, one tie", align: "l" }] }, done: null, on: [X(at), Y(a[at])], off: [X(at), Y(a[at]) + b.h * (Y(a[at]) < b.y + b.h * 0.74 ? 0.22 : -0.22)], foot: [X(at), Y(a[at])], rest: [X(n - 1), Y(a[n - 1])] };
  }

  function returns(b, o) {
    const r = rng(o.seed), z = size(b), n = b.phone ? 110 : 190, w = 0.05, al = 0.13, be = 0.82;
    let v = w / (1 - al - be), last = 0;
    const y = [], s = [];
    for (let t = -80; t < n; t++) { v = w + al * last * last + be * v; last = Math.sqrt(v) * r.normal(); if (t >= 0) { y.push(last); s.push(Math.sqrt(v)); } }
    const top = Math.max(...y.map(Math.abs), ...s.map((q) => 2.33 * q)) * 1.03, X = (t) => b.x + (t + 0.5) / n * b.w, Y = (q) => b.y + b.h * 0.5 - q / top * b.h * 0.5, mid = Y(0), past = y.map((q, t) => q < -2.33 * s[t]);
    const seen = y.map((q, t) => line("r" + t, X(t), mid, X(t), Y(q), clamp(b.w / n * 0.27, 0.5, 2.4), past[t] ? 2 : 0.5 + 0.3 * Math.abs(q) / top, past[t] ? 0.8 : 0.05, past[t] ? "amber" : "white", { from: [X(t), mid, X(t), mid], d: 0.1 + 0.9 * t / n, dur: 0.4, heat: past[t] ? 0.6 : 0.1 }));
    const band = [1, -1].flatMap((g) => strip(g > 0 ? "u" : "l", range(n, (t) => [X(t), Y(g * 2.33 * s[t])]), z.beam * 0.9, 1.3, 0.3, "ice", { d: 0.2, run: 0.95 })), at = range(n, (t) => t).slice(Math.round(n * 0.3), Math.round(n * 0.85)).reduce((m, t) => (s[t] < s[m] ? t : m)), k = past.filter(Boolean).length;
    return { ask: { marks: [...seen, ...band], tags: [{ x: b.x, y: b.foot, text: k + " of " + n + " days past the line", align: "l" }] }, done: null, on: [X(at), Y(-2.33 * s[at])], off: [X(at), Math.min(b.y + b.h, Y(-2.33 * s[at] - top * 0.3))], foot: [X(at), Y(-2.33 * s[at])], rest: [X(n - 1), mid], past: k, y, s };
  }

  function settle(b, o) {
    const r = rng(o.seed), z = size(b), n = 240, from = 4, m = b.phone ? 9 : 13, steps = b.phone ? 34 : 56, own = range(m, () => { let s = 0; return range(n, (i) => { s += r.normal(); return s / (i + 1); }); }), seen = [...new Set(range(steps + 1, (j) => Math.round(from * (n / from) ** (j / steps))))];
    const wide = (i) => 1.96 / Math.sqrt(i), top = Math.max(wide(from), ...own.map((p) => Math.max(...seen.map((i) => Math.abs(p[i - 1]))))) * 1.04, X = (i) => b.x + Math.log(i / from) / Math.log(n / from) * b.w, Y = (v) => b.y + b.h / 2 - v / top * b.h / 2;
    const lanes = own.flatMap((p, j) => strip("a" + j + "_", seen.map((i) => [X(i), Y(p[i - 1])]), z.fine * 1.15, 0.95, 0.12, "white", { d: 0.05 + 0.02 * j, run: 1, heat: 0.3 })), edge = [1, -1].flatMap((g) => strip(g > 0 ? "u" : "l", curve(40, (u) => { const i = from * (n / from) ** u; return [X(i), Y(g * wide(i))]; }), z.beam * 0.9, 1.3, 0.3, "ice", { d: 0.25, run: 1 })), at = 88;
    return { ask: { marks: [rail("ax", b.x, Y(0), b.x + b.w, Y(0), 0.3), ...lanes, ...edge], tags: [{ x: b.x, y: b.foot, text: from + " draws", align: "l" }, { x: b.x + b.w, y: b.foot, text: n + " draws", align: "r" }] }, done: null, on: [X(at), Y(0)], off: [X(at), Y(0.4 * top)], foot: [X(at), Y(0)], rest: [X(from), Y(own[0][from - 1])], own, wide };
  }

  function memory(b, o) {
    const r = rng(o.seed), z = size(b), n = 200, lags = 20, ar = 0.6 + (o.seed % 4) / 12, y = [0];
    for (let t = 1; t < n; t++) y.push(ar * y[t - 1] + r.normal());
    const a = acf(y, lags), edge = 1.96 / Math.sqrt(n), lo = Math.min(-edge * 1.3, ...a) * 1.06, X = (k) => b.x + (k + 0.4) / (lags + 0.8) * b.w, Y = (v) => b.y + b.h - (v - lo) / (1.05 - lo) * b.h, far = a.map((v) => Math.abs(v) > edge);
    const stems = a.flatMap((v, k) => [line("s" + k, X(k), Y(0), X(k), Y(v), z.beam * 0.9, far[k] ? 1.1 : 0.4, far[k] ? 0.2 : 0.02, "white", { from: [X(k), Y(0), X(k), Y(0)], d: 0.1 + 0.045 * k, dur: 0.5 }), dot("o" + k, X(k), Y(v), z.dot * 1.25, far[k] ? 2 : 0.8, far[k] ? 0.8 : 0.05, "white", { from: [X(k), Y(0), X(k), Y(0)], d: 0.1 + 0.045 * k, dur: 0.5, heat: far[k] ? 0.8 : 0.2 })]);
    const band = [1, -1].flatMap((g) => strip(g > 0 ? "u" : "l", curve(b.phone ? 24 : 40, (u) => [b.x + u * b.w, Y(g * edge)]), z.fine * 1.2, 0.9, 0.1, "ice", { d: 0.5, run: 0.7, dash: true })), at = 3;
    return { ask: { marks: [rail("ax", b.x, Y(0), b.x + b.w, Y(0), 0.3), ...stems, ...band], tags: [{ x: X(0), y: b.foot, text: "lag 0", align: "l" }, { x: X(lags), y: b.foot, text: "lag " + lags, align: "r" }, { x: b.x + b.w, y: Y(edge) - 6, text: "95 in 100 of noise", align: "r", up: true, tone: "ice", wait: 900 }] }, done: null, on: [X(at), Y(a[at])], off: [X(at), Y(a[at]) - Math.min(b.h * 0.24, Y(a[at]) - b.y)], foot: [X(at), Y(a[at])], rest: [X(0), Y(1)], y, a, edge };
  }

  function jump(b, o) {
    const r = rng(o.seed), z = size(b), n = b.phone ? 56 : 104, hop = 1.15, cut = 0.42, pts = range(n, (i) => { const x = -1 + 2 * (i + 0.15 + 0.7 * r.uniform()) / n; return { x, y: 1 + 0.9 * x + (x < 0 ? 0 : hop) + cut * r.normal() }; });
    const sides = [pts.filter((p) => p.x < 0), pts.filter((p) => p.x >= 0)], [L, R] = sides.map((q) => ols(q.map((p) => p.x), q.map((p) => p.y))), ys = pts.map((p) => p.y), lo = Math.min(...ys) - 0.12, hi = Math.max(...ys) + 0.12;
    const X = (v) => b.x + (v + 1) / 2 * b.w, Y = (v) => b.y + b.h - (v - lo) / (hi - lo) * b.h, fit = (f, v) => f.level + f.slope * v, gap = R.level - L.level;
    const seen = pts.map((p, i) => dot("o" + i, X(p.x), Y(p.y), z.dot * 0.95, 0.55, 0.06, "white", { d: 0.5 * r.uniform(), dur: 0.9, curl: 0.3 * (r.uniform() - 0.5), heat: 0.3 }));
    const fits = [...strip("l", curve(30, (u) => [X(u - 1), Y(fit(L, u - 1))]), z.beam * 1.1, 1.7, 0.42, "white", { d: 0.3, run: 0.5 }), ...strip("r", curve(30, (u) => [X(u), Y(fit(R, u))]), z.beam * 1.1, 1.7, 0.42, "white", { d: 0.85, run: 0.5 })], post = rail("cut", X(0), b.y + b.h, X(0), b.y, 0.34);
    const tags = [{ x: X(0), y: b.foot, text: "the cutoff", align: "c" }], at = 0.42, y = Y(fit(R, at));
    return { ask: { marks: [post, ...seen, ...fits], tags }, done: { marks: [post, ...seen.map((m) => ({ ...m, d: 0, dur: 0.6, k: 0.4, e: 0 })), ...fits.map((m) => ({ ...m, from: undefined, d: 0, dur: 0.6 })), line("gap", X(0), Y(L.level), X(0), Y(R.level), z.beam * 2, 2.1, 1, "ice", { from: [X(0), Y(L.level), X(0), Y(L.level)], d: 0.35, dur: 0.6, heat: 0.8 })], tags: [...tags, { x: X(0) - 14, y: Y((L.level + R.level) / 2), text: gap.toFixed(2), align: "r", mid: true, tone: "ice", cls: "fig", wait: 700 }] }, on: [X(at), y], off: [X(at), Y(fit(R, at) - hop * 0.9)], foot: [X(at), y], rest: [X(pts[0].x), Y(pts[0].y)], gap, x: pts.map((p) => p.x), y: ys };
  }

  function posterior(b, o) {
    const r = rng(o.seed), z = size(b), n = 9, sd = 1.7, prior = { mean: -1.05, sd: 1 }, x = range(n, () => 1.25 + sd * r.normal()), avg = mean(x), se = sd / Math.sqrt(n), post = blend(prior.mean, prior.sd, avg, se), lo = Math.min(-4, avg - 4 * se), hi = Math.max(3.4, avg + 3.4 * se), peak = phi(0) / post.sd;
    const X = (v) => b.x + (clamp(v, lo, hi) - lo) / (hi - lo) * b.w, base = b.y + b.h, Y = (d) => base - d / peak * b.h * 0.92, den = (q, v) => phi((v - q.mean) / q.sd) / q.sd, data = { mean: avg, sd: se };
    const fade = (q) => (u) => clamp(den(q, lerp(lo, hi, u)) / peak * 16, 0, 1), hump = (key, q, hw, k, e, tone, more) => strip(key, curve(90, (u) => { const v = lerp(lo, hi, u); return [X(v), Y(den(q, v))]; }), hw, (u) => k * fade(q)(u), (u) => e * fade(q)(u), tone, more), m = b.phone ? 60 : 110;
    const veil = range(m, (i) => { const v = lerp(post.mean - 3 * post.sd, post.mean + 3 * post.sd, i / (m - 1)); return line("v" + i, X(v), base, X(v), Y(den(post, v)), z.fine, 0.14, 0.01, "white", { from: [X(v), base, X(v), base], d: 0.6 + 0.6 * i / m, dur: 0.5 }); });
    const seeds = x.map((v, i) => line("x" + i, X(v), base + 1, X(v), base - b.h * 0.035, z.beam * 0.8, 1.1, 0.2, "ice", { from: [X(v), b.y, X(v), b.y], d: 0.05 * i, dur: 0.7 }));
    const side = (q, k) => ({ x: X(q.mean + k * q.sd) + (k < 0 ? -10 : 10), y: Y(den(q, q.mean + k * q.sd)), align: k < 0 ? "r" : "l", mid: true });
    return { ask: { marks: [rail("ax", b.x, base + 1, b.x + b.w, base + 1, 0.2), ...seeds, ...hump("p", prior, z.beam * 0.8, 0.9, 0.12, "white", { d: 0.15, run: 0.7, dash: true }), ...hump("d", data, z.beam * 0.9, 1.2, 0.26, "ice", { d: 0.35, run: 0.7 }), ...veil, ...hump("q", post, z.beam * 1.2, 1.9, 0.5, "white", { d: 0.7, run: 0.8 })], tags: [{ ...side(prior, -0.9), text: "before" }, { ...side(data, 1.25), text: "the data", tone: "ice" }, { x: X(post.mean), y: Y(peak) - 12, text: "after", align: "c", up: true, hot: true, wait: 900 }] }, done: null, on: [X(post.mean), Y(peak)], off: [X(post.mean - 2.5 * post.sd), Y(peak * 0.62)], foot: [X(post.mean - 2.5 * post.sd), Y(den(post, post.mean - 2.5 * post.sd))], rest: [X(prior.mean), Y(den(prior, prior.mean))], x, avg, se, prior, post };
  }

  function smile(b, o) {
    const r = rng(o.seed), z = size(b), n = b.phone ? 17 : 27, turn = 0.1 + (o.seed % 5) / 60, vol = (k) => Math.sqrt(0.02 + turn * (-0.45 * (k - 0.02) + Math.hypot(k - 0.02, 0.14))), lo = -0.5, hi = 0.42;
    const quotes = range(n, (i) => { const k = lerp(lo, hi, (i + 0.5) / n), half = 0.004 + 0.03 * Math.abs(k); return { k, half, mid: vol(k) + half * 0.7 * (2 * r.uniform() - 1) }; }), high = Math.max(vol(lo), ...quotes.map((q) => q.mid + q.half)), low = Math.min(...quotes.map((q) => q.mid - q.half)) - 0.012, top = high + (high - low) * (b.phone ? 0.1 : 0.07);
    const X = (k) => b.x + (k - lo) / (hi - lo) * b.w, Y = (v) => b.y + b.h - (v - low) / (top - low) * b.h;
    const bars = quotes.map((q, i) => line("q" + i, X(q.k), Y(q.mid - q.half), X(q.k), Y(q.mid + q.half), z.beam * 1.2, 0.75, 0.05, "ice", { from: [X(q.k), Y(q.mid), X(q.k), Y(q.mid)], d: 0.05 + 0.6 * i / n, dur: 0.5 }));
    const best = strip("f", curve(80, (u) => [X(lerp(lo, hi, u)), Y(vol(lerp(lo, hi, u)))]), z.beam * 1.15, 1.8, 0.45, "white", { d: 0.45, run: 0.8 }), at = -0.24;
    return { ask: { marks: [rail("ax", b.x, b.y + b.h, b.x + b.w, b.y + b.h), rail("ay", b.x, b.y + b.h, b.x, b.y), ...bars, ...best], tags: [{ x: b.x + b.w, y: b.foot, text: "strike", align: "r" }, { x: b.x + 10, y: b.y, text: "volatility", align: "l" }] }, done: null, on: [X(at), Y(vol(at))], off: [X(at), Y(lerp(vol(at), top, 0.72))], foot: [X(at), Y(vol(at))], rest: [X(hi), Y(vol(hi))], quotes, vol };
  }

  function sorted(b, o) {
    const r = rng(o.seed), z = size(b), n = b.phone ? 40 : 72, own = range(n, () => { const se = 0.3 + 0.35 * r.uniform(); return { se, e: 0.62 + 0.62 * r.normal() + se * r.normal() }; }).sort((p, q) => p.e - q.e), avg = pooled(own.map((p) => p.e), own.map((p) => p.se)), ends = own.flatMap((p) => [p.e - 1.96 * p.se, p.e + 1.96 * p.se]), lo = Math.min(0, ...ends) - 0.1, hi = Math.max(...ends) + 0.1;
    const X = (i) => b.x + (i + 0.5) / n * b.w, Y = (v) => b.y + b.h - (v - lo) / (hi - lo) * b.h, up = own.map((p) => p.e - 1.96 * p.se > 0), gain = up.filter(Boolean).length;
    const spans = own.map((p, i) => line("s" + i, X(i), Y(p.e - 1.96 * p.se), X(i), Y(p.e + 1.96 * p.se), z.fine, up[i] ? 0.62 : 0.24, up[i] ? 0.05 : 0, "white", { from: [X(i), Y(p.e), X(i), Y(p.e)], d: 0.1 + 0.8 * i / n, dur: 0.5 })), dots = own.map((p, i) => dot("o" + i, X(i), Y(p.e), z.dot * 0.95, up[i] ? 1.9 : 0.6, up[i] ? 0.6 : 0.03, "white", { d: 0.1 + 0.8 * i / n, dur: 0.5, heat: up[i] ? 0.8 : 0.2 }));
    const middle = strip("a", curve(40, (u) => [b.x + u * b.w, Y(avg)]), z.beam, 1.4, 0.36, "ice", { d: 0.5, run: 0.7 }), at = Math.round(n * 0.3);
    return { ask: { marks: [rail("zero", b.x, Y(0), b.x + b.w, Y(0), 0.4), ...spans, ...dots, ...middle], tags: [{ x: b.x, y: b.foot, text: gain + " of " + n + " intervals lie above zero", align: "l" }, { x: b.x + 2, y: Y(avg) - 8, text: "average", align: "l", up: true, tone: "ice", wait: 800 }] }, done: null, on: [X(at), Y(avg)], off: [X(at), Y(lerp(avg, hi, 0.62))], foot: [X(at), Y(avg)], rest: [X(0), Y(own[0].e)], own, avg, gain };
  }

  function map(b, o) {
    const z = size(b), n = o.total, rows = o.topics.length, gap = b.h / rows, X = (i) => b.x + (i + 0.5) / n * b.w, Y = (t) => b.y + (o.topics.indexOf(t) + 0.72) * gap, up = gap * 0.42;
    const lines = o.topics.map((t, j) => { const y = Y(t), own = o.marks.filter((m) => m.topic === t), got = own.length ? own.filter((m) => m.state === "on").length / own.length : 0; return strip("m" + t, curve(12, (u) => [b.x + u * b.w, y]), z.fine, 0.16 + 1.2 * got, 0.01 + 0.2 * got, "white", { d: 0.05 * j, run: 0.5, heat: got * 0.6 }); }).flat();
    const seat = (m) => [X(m.i), Y(m.topic) - (m.state === "off" ? up : 0)];
    const dots = o.marks.map((m) => { const [x, y] = seat(m), on = m.state === "on"; return dot("w" + m.i, x, y, z.dot * (on ? 1.3 : 1.15), on ? 2 : m.state === "off" ? 1.3 : 0.9, on ? 0.9 : m.state === "off" ? 0.4 : 0.14, "white", { d: 0.3 + 0.075 * m.i, dur: 0.5, heat: on ? 0.9 : 0.3 }); });
    const drops = o.marks.filter((m) => m.state === "off").map((m) => { const [x, y] = seat(m); return line("r" + m.i, x, y + z.dot * 2.4, x, Y(m.topic), 0.5, 0.4, 0, "white", { from: [x, y, x, y], d: 0.6 + 0.035 * m.i, dur: 0.5 }); });
    const seats = o.marks.map(seat), hops = seats.length - 1, high = (p, q) => Math.max(gap * 0.62, p[1] - q[1] > gap * 1.5 ? (p[1] - q[1]) * (b.phone ? 0.44 : 0.58) : 0);
    const hop = (i, u) => { const p = seats[i], q = seats[i + 1]; return [lerp(p[0], q[0], u), lerp(p[1], q[1], u) - 4 * u * (1 - u) * high(p, q)]; };
    const fall = (i) => 1 - i / Math.max(1, hops), way = range(Math.max(0, hops), (i) => strip("k" + i + "_", curve(p2(seats[i], seats[i + 1]) ? 34 : 14, (u) => hop(i, u)), z.beam * 0.86, 1.25 * fall(i) ** 1.7 + 0.16, 0.34 * fall(i) ** 2 + 0.004, "white", { d: 0.3 + 0.075 * i, run: 0.075, heat: 0.4 })).flat();
    function p2(p, q) { return p[1] - q[1] > gap * 1.5; }
    const first = o.marks[0];
    return { ask: { marks: [...lines, ...way, ...drops, ...dots], tags: [] }, done: null, rest: first ? seat(first) : null, hop, hops };
  }

  function horizon(b, o) {
    const z = size(b), base = b.y + b.h * 0.9, days = o.days, one = (d) => { const [y, m, q] = d.split("-").map(Number); return Date.UTC(y, m - 1, q) / 864e5; }, t0 = one(o.today), gap = days.map(([d]) => one(d) - t0), span = Math.max(7, ...gap) * 1.04, X = (g) => b.x + Math.sqrt(g / span) * b.w, most = Math.max(1, ...days.map((d) => d[1]));
    const axis = strip("ax", curve(30, (u) => [b.x + u * b.w, base]), z.fine, (u) => 0.75 - 0.6 * u, 0.04, "white", { d: 0.05, run: 0.8 }), ticks = range(Math.min(60, Math.floor(span) + 1), (i) => line("t" + i, X(i), base, X(i), base + (i % 7 ? 4 : 9), 0.5, 0.3, 0, "white", { from: [X(i), base, X(i), base], d: 0.2 + 0.02 * i, dur: 0.4 }));
    const tops = days.map(([, n]) => base - b.h * (0.1 + 0.68 * n / most));
    const beams = days.flatMap((day, i) => [line("b" + i, X(gap[i]), base, X(gap[i]), tops[i], z.beam, 1.2, 0.3, "white", { from: [X(gap[i]), base, X(gap[i]), base], d: 0.4 + 0.08 * i, dur: 0.7, heat: 0.5 }), dot("d" + i, X(gap[i]), tops[i], z.dot * 1.4, 2, 1, "white", { from: [X(gap[i]), base, X(gap[i]), base], d: 0.4 + 0.08 * i, dur: 0.7, heat: 0.8 })]);
    const tags = [{ x: b.x, y: base + 16, text: "today", align: "l", hot: true }], room = z.word * 9, seen = [b.x + z.word * 3], figures = [];
    days.forEach(([, n], i) => {
      const x = X(gap[i]), end = x > b.x + b.w - room / 2;
      if (figures.every((q) => Math.abs(q - x) > z.word * 5)) { figures.push(x); tags.push({ x, y: tops[i] - 14, text: String(n), align: end ? "r" : "c", up: true, cls: "fig", wait: 700 + 80 * i }); }
      if (seen.every((q) => Math.abs(q - x) > room)) { seen.push(x); tags.push({ x: end ? b.x + b.w : x, y: base + 16, text: gap[i] === 1 ? "tomorrow" : "in " + gap[i] + " days", align: end ? "r" : "c", wait: 500 + 80 * i }); }
    });
    return { ask: { marks: [...axis, ...ticks, ...beams], tags }, done: null, rest: [b.x, base] };
  }

  const MAKE = { cloud, nodes, did, paths, panel, series, response, sCurve, beams, bars, ellipse, thousand, bell, hill, fan, walks, returns, settle, memory, jump, posterior, smile, sorted };

  const OWN = Object.freeze({
    "ols-slope-meaning": { of: "cloud", a: 2, slope: 0.5, step: true, figure: "y = 2 + 0.5x" },
    "iv-relevance-is-not-exclusion": { of: "nodes", strong: 1 },
    "did-two-by-two": { of: "did", values: [20, 31, 18, 23] },
    "panel-within-transformation": { of: "panel" },
    "var-reduced-form-basics": { of: "series" },
    "logit-odds-ratio": { of: "sCurve", beta: Math.LN2, span: 4.4, odds: true, figure: "β = ln 2" },
    "gmm-identification-count": { of: "beams", m: 4 },
    "ols-heteroskedasticity": { of: "cloud", a: 1.4, slope: 0.62, fan: true, figure: "E[ε|X] = 0" },
    "iv-exclusion-name": { of: "nodes", strong: 0.7, only: true },
    "did-design-diagnostics": { of: "paths" },
    "panel-hausman-choice": { of: "thousand", p: 0.002, figure: "p = 0.002" },
    "var-cholesky-ordering": { of: "response" },
    "logit-interpretation-set": { of: "sCurve", beta: 1.2 },
    "gmm-j-degrees-freedom": { of: "bars", m: 7, k: 3 },
    "gmm-efficient-weight": { of: "ellipse" },
  });
  const COURSE = Object.freeze({ ols: ["cloud"], iv2sls: ["nodes"], did: ["paths"], var: ["series", "response"], panel: ["panel"], logit: ["sCurve"], gmm: ["beams", "ellipse"], foundations: ["bell"], mle: ["hill"], forecast: ["fan"], coint: ["walks"], financial: ["returns"], design: ["jump"], bayes: ["posterior"], implied: ["smile"], causalml: ["sorted"] });

  const SKILL = Object.freeze([
    ["ols", /sampling|t-inference/, "bell"], ["ols", /control/, "nodes"], ["ols", /cluster/, "panel"],
    ["iv2sls", /overident/, "beams"], ["did", /inference/, "bell"], ["did", /two-by-two|did-regression/, "paths"],
    ["var", /impulse|variance|identif|projection|shock/, "response"], ["var", /granger|bayes/, "fan"], ["var", /lag-selection/, "memory"], ["var", /./, "series"],
    ["panel", /inference/, "bell"], ["logit", /mle/, "hill"],
    ["gmm", /iv-as/, "nodes"], ["gmm", /weight|variance|efficien/, "ellipse"], ["gmm", /./, "beams"],
    ["foundations", /large-numbers|estimator|monte|influence/, "settle"], ["mle", /robust/, "bell"],
    ["forecast", /stationar/, "series"], ["forecast", /acf|arma|diagnostic|transform/, "memory"],
    ["coint", /spurious|unit-root/, "walks", { loose: true }], ["coint", /kalman|nowcast|filter/, "fan"], ["financial", /factor|depend|copula|correlat/, "cloud"],
    ["design", /experiment|random/, "settle"], ["design", /synthetic|sdid/, "paths"], ["causalml", /selection|orthogonal|adjust/, "cloud"], ["causalml", /propens|overlap|robust/, "sCurve"], ["implied", /premium|variance/, "returns"], ["implied", /signal|flow|predict/, "cloud"], ["bayes", /sampl|chain|metropolis|gibbs|hamilton/, "settle"], ["bayes", /hierarch|shrink|pool/, "sorted"],
  ]);

  function table(ask) {
    const pairs = [...ask.matchAll(/([−-]?\d[\d,]*(?:\.\d+)?)\s*→\s*([−-]?\d[\d,]*(?:\.\d+)?)|\bfrom\s+([−-]?\d[\d,]*(?:\.\d+)?)\s+to\s+([−-]?\d[\d,]*(?:\.\d+)?)/gi)];
    if (pairs.length !== 2) return [];
    const ends = pairs.map((m) => [m[1] || m[3], m[2] || m[4]]);
    if (ends.some((e) => e.every((v) => /^(?:19|20)\d\d,?$/.test(v)))) return [];
    const who = [ask.slice(0, pairs[0].index), ask.slice(pairs[0].index + pairs[0][0].length, pairs[1].index)].map((words) => { const near = words.split(/[.!?:;]\s/).pop(), t = /\btreat(?:ed|ment)\b/i.test(near), c = /\b(?:controls?|others?|comparison|untreated|rest)\b/i.test(near); return t === c ? "" : t ? "t" : "c"; }).join("");
    if (who !== "tc" && who !== "ct") return [];
    const read = ends.map((e) => e.map((v) => Number(v.replace(/,/g, "").replace("−", "-"))));
    return who === "tc" ? read : read.reverse();
  }

  function specFor(item) {
    const own = OWN[item.id];
    if (own) return { seed: seedOf(item.id), ...own };
    const seed = seedOf(item.id), text = [item.title, item.prompt, item.skillId, ...(item.skillIds || [])].join(" ").toLowerCase(), list = COURSE[item.courseId || item.topic] || COURSE.ols, skill = [item.skillId, ...(item.skillIds || [])].filter(Boolean).join(" "), near = SKILL.find(([course, words]) => course === item.courseId && skill && words.test(skill.replaceAll(course + ".", ""))), o = { seed, of: near ? near[2] : list[seed % list.length], ...(near ? near[3] : null) };
    const ask = String(item.prompt);
    if (o.of === "cloud") { o.fan = /heterosk|robust|gauss|quantile/.test(text); o.a = 1.2 + (seed % 7) / 5; o.slope = 0.3 + (seed % 5) / 9; }
    if (o.of === "nodes") { o.strong = /weak|f-stat|\bf\b/.test(text) ? 0.12 : 0.85; o.only = /exclusion|valid/.test(text); }
    if (o.of === "sCurve") { o.beta = 0.7 + (seed % 6) / 6; }
    if (o.of === "beams") { const n = ask.match(/(\d+)\s+(?:moment|instrument)/); o.m = clamp(n ? Number(n[1]) : 4, 3, 7); }
    if (item.courseId === "did") {
      const [t, c] = table(ask);
      if (t && Math.abs(t[1] - t[0] - c[1] + c[0]) > 0.12 * (Math.max(...t, ...c) - Math.min(...t, ...c))) { o.of = "did"; o.values = [...t, ...c]; }
    }
    if (!near && item.courseId === "var" && /order|cholesky|impulse|irf|shock|identif/.test(text)) o.of = "response";
    if (!near && item.courseId === "gmm" && /weight|efficien|two-step/.test(text)) o.of = "ellipse";
    if (item.courseId === "gmm") { const m = ask.match(/m = (\d+) moment/), k = ask.match(/k = (\d+) param/); if (m && k && Number(m[1]) <= 14 && Number(k[1]) < Number(m[1])) { o.of = "bars"; o.m = Number(m[1]); o.k = Number(k[1]); } }
    const p = ask.match(/\(?p(?:-value)?\s*[=≈]\s*(0\.0\d+)/);
    if (p && /\btest|granger|p-value/.test(text) && Math.round(Number(p[1]) * 1000) === Number(p[1]) * 1000) { o.of = "thousand"; o.p = Number(p[1]); }
    return o;
  }

  function plate(spec, box) {
    const made = MAKE[spec.of](box, spec);
    if (!made.done) made.done = { marks: made.ask.marks.map((m) => ({ ...m, from: undefined, d: 0, dur: 0.6 })), tags: made.ask.tags };
    return made;
  }

  const art = Object.freeze({ plate, map, horizon, specFor, seedOf, rng, OWN, COURSE, SKILL, curve, strip, line, dot, clamp, lerp, stats: Object.freeze({ ols, eigen2, irf, agree, acf, blend, pooled, logistic, phi, VA, VS }) });
  if (typeof document === "undefined") { globalThis.__QuizArtTest = art; return; }
  if (!window.FlowsUI) window.FlowsUI = Object.freeze({});
  const me = document.getElementById("quizArt");
  if (me) me.art = art;
})();
