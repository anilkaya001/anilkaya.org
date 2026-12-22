(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, scatter, fixed, signed } = L;
  const N = 100, MOST = 400, LEAST = 10, SEED = "mle 22", CUT = 1.9207294103470625, FROM = [500, 2.4];
  const one = (v) => Math.round(v * 10) / 10;

  function world() {
    const r = L.rng(SEED), out = [];
    for (let i = 0; i < MOST; i++) out.push(one(502.4 + 3.4 * r.normal()));
    return out;
  }

  const tall = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
  function sums(x) {
    const n = x.length, m = x.reduce((a, v) => a + v, 0) / n, v = x.reduce((a, q) => a + (q - m) ** 2, 0) / n;
    return { n, m, s: Math.sqrt(v), v };
  }
  const hill = (d, m, s) => -0.5 * d.n * Math.log(2 * Math.PI) - d.n * Math.log(s) - d.n * (d.v + (d.m - m) ** 2) / (2 * s * s);
  const zeros = (d, m, s) => Math.floor(-hill(d, m, s) / Math.LN10);

  function step(d, m, s) {
    const e = d.m - m, w = 1 / (s * s), q = d.v + e * e;
    const g0 = d.n * e * w, g1 = d.n * (q * w - 1), h00 = -d.n * w, h01 = -2 * d.n * e * w, h11 = -2 * d.n * q * w, det = h00 * h11 - h01 * h01;
    const dm = -(h11 * g0 - h01 * g1) / det, dl = -(h00 * g1 - h01 * g0) / det;
    return { up: h00 < 0 && det > 0, dm, dl, m: m + dm, s: s * Math.exp(dl), gain: 0.5 * (g0 * dm + g1 * dl) };
  }

  function climb(d, m, s) {
    const path = [{ m, s, l: hill(d, m, s) }];
    for (let i = 0; i < 30; i++) {
      const q = step(d, m, s), from = path[path.length - 1];
      if (!q.up) return { path, ok: false };
      if (q.gain < 1e-8) return { path, ok: true };
      if (Math.abs(q.dl) > 6 || Math.abs(q.dm) > 1e3) return { path, ok: false };
      Object.assign(from, { dm: q.dm, dl: q.dl, gain: q.gain });
      m = q.m; s = q.s;
      path.push({ m, s, l: hill(d, m, s) });
    }
    return { path, ok: false };
  }

  const sure = (d) => ({ se: d.s / Math.sqrt(d.n), half: d.s * Math.sqrt(Math.exp(2 * CUT / d.n) - 1) });
  const ridge = (d, m) => -0.5 * d.n * Math.log(1 + ((d.m - m) / d.s) ** 2);

  const make = () => {
    const x = world(), d = sums(x.slice(0, N)), by = [];
    for (let n = LEAST; n <= MOST; n++) by[n] = sums(x.slice(0, n));
    return { x, d, by, top: hill(d, d.m, d.s), way: climb(d, ...FROM) };
  };

  const G0 = 491, G1 = 514, TALL = 0.2, SEG = 120;
  const flat = (box) => ({ X: (g) => box.x + (g - G0) / (G1 - G0) * box.w, Y: (v) => box.y + box.h - v / TALL * box.h, w: box.phone ? 1.1 : box.W > 2000 ? 2 : 1.45 });
  const grams = (p, box) => { for (const g of box.phone ? [495, 500, 505, 510] : [492, 496, 500, 504, 508, 512]) p.label("g" + g, box.x + (g - G0) / (G1 - G0) * box.w, box.foot, g === (box.phone ? 510 : 512) ? g + " grams" : String(g), { align: "c" }); };
  function bell(p, s, c, box) {
    const pts = Array.from({ length: SEG + 1 }, (_, i) => { const g = G0 + (G1 - G0) * i / SEG; return [c.X(g), c.Y(tall(g, s.m, s.w))]; });
    p.as("veil", { from: null }).area(pts, box.y + box.h, { tone: "ice", core: 0.055, glow: 0.008 });
    p.as("curve").path(pts, { tone: "ice", w: c.w, k: 0.85 });
  }
  const grip = (hint) => ({ key: "m", key2: "w", limits: { m: [494, 510], w: [2, 8] }, step: 0.2, step2: -0.1, hint, label: "Centre and width of the curve", text: (s) => "centre " + fixed(s.m, 1) + ", width " + fixed(s.w, 1), at: (s, box) => { const c = flat(box); return [c.X(s.m), c.Y(tall(s.m, s.m, s.w))]; }, of: (x, y, s, box) => ({ m: G0 + (x - box.x) / box.w * (G1 - G0), w: 1 / (Math.max(0.03, (box.y + box.h - y) / box.h * TALL) * Math.sqrt(2 * Math.PI)) }) });

  function camera(s, box, rows, wide, deep) {
    const yaw = s.yaw * Math.PI / 180, pitch = s.pitch * Math.PI / 180, far = 3.6, A = box.phone ? 1 : 1.55, B = box.phone ? 1.05 : 0.95, Z = box.phone ? 1.4 : 0.95;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), l0 = Math.log(1.75), l1 = Math.log(8), m0 = s.mid - wide;
    const raw = (u, v, z, o) => { const x = u * A, y = v * B, a = x * cy - y * sy, b = x * sy + y * cy, q = far / (far + b * cp - z * Z * sp); o[0] = a * q; o[1] = -((z - 0.42) * Z * cp + b * sp) * q; return o; };
    const lim = [1e9, 1e9, -1e9, -1e9];
    for (const [u, v, z] of [[-1, -1, 0], [1, -1, 0], [-1, 1, 0], [1, 1, 0], [0, -0.1, 1.02]]) { const [x, y] = raw(u, v, z, [0, 0]); lim[0] = Math.min(lim[0], x); lim[1] = Math.min(lim[1], y); lim[2] = Math.max(lim[2], x); lim[3] = Math.max(lim[3], y); }
    const k = Math.min(box.w / (lim[2] - lim[0]), box.h / (lim[3] - lim[1])), ox = box.x + box.w / 2 - k * (lim[0] + lim[2]) / 2, oy = box.y + box.h - k * lim[3];
    const put = (u, v, z, o = [0, 0]) => { raw(u, v, z, o); o[0] = ox + k * o[0]; o[1] = oy + k * o[1]; return o; };
    const U = (m) => (m - m0) / wide - 1, V = (w) => 2 * (Math.log(w) - l0) / (l1 - l0) - 1;
    return { put, U, V, M: (u) => m0 + (u + 1) * wide, W: (v) => Math.exp(l0 + (v + 1) / 2 * (l1 - l0)), z: (l) => 1 - (s.top0 - l) / deep, spot: (m, w, l, o) => put(U(m), V(w), Math.max(0, 1 - (s.top0 - l) / deep), o) };
  }

  function surface(p, s, box, c, d, show = 1, dim = 1) {
    const rows = box.phone ? 40 : 56, cols = box.phone ? 46 : 100, bins = Math.ceil(box.W / 2) + 2, sky = new Float32Array(bins).fill(1e9), X = new Float64Array(cols + 1), Y = new Float64Array(cols + 1), Z = new Float64Array(cols + 1), o = [0, 0];
    const bin = (x) => clamp(Math.round(x / 2), 0, bins - 1);
    p.as("hill", { from: null });
    for (let i = 0; i <= rows; i++) {
      const v = -1 + 2 * i / rows, w = c.W(v), on = i / rows <= show, fog = (1 - 0.42 * i / rows) * dim;
      for (let j = 0; j <= cols; j++) { const u = -1 + 2 * j / cols, z = Math.max(0, c.z(hill(d, c.M(u), w))); c.put(u, v, z, o); X[j] = o[0]; Y[j] = o[1]; Z[j] = z; }
      for (let j = 0; j < cols; j++) {
        const z = (Z[j] + Z[j + 1]) / 2, seen = on && z > 0.002 && (Y[j] + Y[j + 1]) / 2 <= sky[bin((X[j] + X[j + 1]) / 2)] + 0.6;
        if (!seen) { p.mark(0, 0, 0, 0, 0.5, 0, 0, 0, 1, 0); continue; }
        const a = fog * (0.055 + 0.95 * z ** 3.4);
        p.mark(X[j], Y[j], X[j + 1], Y[j + 1], box.phone ? 0.6 : 0.72, 1.5 * a, z > 0.9 ? 0.5 * (z - 0.9) * dim : 0, z ** 6 * 0.8, 1, 0);
      }
      if (on) for (let j = 0; j < cols; j++) { const a = bin(X[j]), b = bin(X[j + 1]); for (let q = Math.min(a, b); q <= Math.max(a, b); q++) { const t = a === b ? 0 : (q - a) / (b - a), y = Y[j] + (Y[j + 1] - Y[j]) * t; if (y < sky[q]) sky[q] = y; } }
    }
  }
  function ground(p, s, box, c, k) {
    if (k <= 0) return;
    const line = (a, b) => { const q = c.put(...a), r = c.put(...b); p.hairline(q[0], q[1], r[0], r[1], { k: 0.3 * k }); };
    p.as("floor", { from: null }); line([-1, -1, 0], [1, -1, 0]); line([1, -1, 0], [1, 1, 0]);
    for (const g of [500, 502, 504, 506]) { const u = c.U(g); if (u < -1.01 || u > 1.01) continue; const q = c.put(u, -1, 0); p.label("m" + g, q[0], q[1] + (box.phone ? 5 : 8), g + (g === 502 ? " g, centre" : " g"), { align: "c", k }); }
    for (const w of [2, 3, 4, 6]) { const q = c.put(1, c.V(w), 0); if (q[0] < box.x + box.w + 60) p.label("w" + w, q[0] + 6, q[1], (w === 2 ? "width " : "") + w, { mid: true, k }); }
  }
  const find = (c, x, y, box, d) => { let best = 1e9, at = [d.m, d.s]; for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) { const v = -1 + i / 30, u = -1 + j / 30, m = c.M(u), w = c.W(v), l = hill(d, m, w); if (c.z(l) <= 0) continue; const q = c.spot(m, w, l), e = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (e < best) { best = e; at = [m, w]; } } return at; };
  const WIDE = 4.7, DEEP = 88;
  const view = (s, box) => camera(s, box, 0, s.wide || WIDE, s.deep || DEEP);

  const pictures = [
    {
      id: "one", kind: "One bag of coffee", hold: 8500,
      drive: { go: [[600, 0], [2600, 1], [4700, 2]], show: [[200, 0], [1300, 1]] },
      at(s) { if (s.m === undefined) { s.m = s.go < 1 ? mix(496.5, s.x[0], s.go) : mix(s.x[0], 500, s.go - 1); s.w = 4; } s.v = tall(s.x[0], s.m, s.w); },
      figure: (s) => fixed(s.v, 3),
      say: (s) => (s.held ? "Centred on " + fixed(s.m, 1) + " grams, " + fixed(s.w, 1) + " wide, it stands " + fixed(s.v, 3) + " tall here." : "The curve's height at " + fixed(s.x[0], 1) + " grams says how well it fits."),
      note: () => "One simulated bag, one normal curve. The height is a density, not a chance.",
      draw(p, s, box) {
        const c = flat(box), base = box.y + box.h, x = c.X(s.x[0]);
        grams(p, box);
        p.as("axis").hairline(box.x, base, box.x + box.w, base, { k: 0.3 });
        bell(p, s, { ...c, Y: (v) => c.Y(v * s.show) }, box);
        p.as("obs").beam(x, base, x, c.Y(s.v * s.show), { w: box.phone ? 1.2 : 1.8, k: 0.7 });
        p.label("me", x + 10, base - 8, fixed(s.x[0], 1) + " g", { up: true, hot: true });
        p.me(x, c.Y(s.v * s.show));
      },
      touch: { ...grip("Slide the curve"), after: 1500 },
    },
    {
      id: "product", kind: "The product of a hundred heights", hold: 9000,
      drive: { fall: [[300, 0], [2400, 1, "line"]], go: [[2400, 0], [4200, 1], [6200, 2]] },
      at(s) { if (s.m === undefined) { s.m = s.go < 1 ? mix(500, 505, s.go) : mix(505, s.d.m, s.go - 1); s.w = s.go < 1 ? mix(4, 2.9, s.go) : mix(2.9, s.d.s, s.go - 1); } s.z = zeros(s.d, s.m, s.w); s.best = zeros(s.d, s.d.m, s.d.s); },
      figure: (s) => s.z + " zeros",
      say: (s) => (s.held && s.z !== s.best ? "come before its first digit. The best curve leaves " + s.best + "." : "Multiply all hundred heights: " + s.z + " zeros before the first digit."),
      note: () => "Its size depends on the unit. It only ranks one curve against another.",
      draw(p, s, box) {
        const c = flat(box), base = box.y + box.h, w = box.phone ? 0.8 : box.W > 2000 ? 1.7 : 1.15;
        grams(p, box);
        p.as("axis").hairline(box.x, base, box.x + box.w, base, { k: 0.3 });
        bell(p, s, c, box);
        p.as("obs");
        s.x.slice(0, N).forEach((g, i) => { const u = i ? ease((s.fall - 0.7 * scatter(i)) / 0.3) : 1, h = tall(g, s.m, s.w), y = c.Y(h), k = 0.14 + 0.46 * h / tall(s.m, s.m, s.w); if (u < 1) { const q = mix(box.y, base, u); p.beam(c.X(g), q, c.X(g), q, { w: w * 1.7, k: 0.5 * Math.min(1, u * 5) }); } else p.beam(c.X(g), base, c.X(g), y, { w, k }); });
        p.me(c.X(s.x[0]), c.Y(tall(s.x[0], s.m, s.w)));
      },
      touch: { ...grip("Slide and stretch the curve"), after: 2600 },
    },
    {
      id: "hill", kind: "Its logarithm", hold: 9500,
      start: { yaw: -26, pitch: 24 },
      drive: { gather: [[200, 0], [1500, 1]], sweep: [[900, 0], [3400, 1, "line"]], go: [[4300, 0], [7400, 1]] },
      at(s) { s.mid = s.d.m; s.top0 = s.top; if (s.m === undefined) { s.m = mix(s.d.m, FROM[0], s.go); s.w = Math.exp(mix(Math.log(s.d.s), Math.log(FROM[1]), s.go)); } s.l = hill(s.d, s.m, s.w); },
      figure: (s) => ({ text: fixed(s.l, 1), tone: "ice" }),
      say: () => "Every point is one curve. Its height is the log of that product.",
      note: (s) => "Here: centre " + fixed(s.m, 1) + " g, width " + fixed(s.w, 1) + " g. The summit stands at " + fixed(s.top, 1) + ".",
      draw(p, s, box) {
        const c = view(s, box), me = c.spot(s.m, s.w, s.l);
        surface(p, s, box, c, s.d, s.sweep);
        ground(p, s, box, c, s.sweep);
        if (s.gather < 1) { const f = flat(box), base = box.y + box.h; p.as("obs"); s.x.slice(0, N).forEach((g, i) => { const u = ease((s.gather - 0.35 * scatter(i)) / 0.65), x = f.X(g), y = f.Y(tall(g, s.d.m, s.d.s)); p.beam(mix(x, me[0], u), mix(base, me[1], u), mix(x, me[0], u), mix(y, me[1], u), { w: 1, k: 0.45 * (1 - u * 0.6) }); }); }
        const foot = c.spot(s.m, s.w, -1e9), front = c.put(c.U(s.m), -1, 0);
        p.as("curve").path(Array.from({ length: SEG + 1 }, (_, i) => { const u = -1 + 2 * i / SEG, g = c.M(u), q = c.put(u, -1, tall(g, s.m, s.w) * 1.7); return q; }), { tone: "ice", w: box.phone ? 0.9 : 1.2, k: 0.62 });
        p.as("drop", { from: null }).beam(me[0], me[1], foot[0], foot[1], { w: 0.6, k: 0.26 * s.sweep }).beam(foot[0], foot[1], front[0], front[1], { w: 0.6, k: 0.26 * s.sweep });
        p.me(me[0], me[1]);
      },
      touch: { key: "m", key2: "w", limits: { m: [498, 506.8], w: [1.8, 7.6] }, step: 0.2, step2: 0.1, after: 3600, label: "Centre and width", hint: "Walk on the hill", text: (s) => "centre " + fixed(s.m, 1) + ", width " + fixed(s.w, 1) + ", height " + fixed(s.l, 1), at: (s, box) => view(s, box).spot(s.m, s.w, s.l), of: (x, y, s, box) => { const [m, w] = find(view(s, box), x, y, box, s.d); return { m, w }; } },
    },
    {
      id: "newton", kind: "Newton's method", hold: 10000,
      start: { yaw: -26, pitch: 24 },
      drive: { go: [[900, 0], [2300, 1], [3500, 2], [4500, 3], [5300, 4], [6000, 5]] },
      at(s) { s.mid = s.d.m; s.top0 = s.top; const own = s.m !== undefined; if (!own) { s.m = FROM[0]; s.w = FROM[1]; } s.climb = own ? climb(s.d, s.m, s.w) : s.way; s.last = s.climb.path.length - 1; s.i = own ? s.last : Math.min(s.last, s.go); },
      figure: (s) => (s.climb.ok ? Math.ceil(s.i - 1e-6) + (Math.ceil(s.i - 1e-6) === 1 ? " step" : " steps") : { text: "Lost", tone: "amber" }),
      say: (s) => (s.climb.ok ? "Each step goes to the top of a parabola fitted underfoot." : "The parabola underfoot has no top here. Newton needs a better start."),
      note: (s) => (s.climb.ok ? "From " + fixed(s.m, 1) + " g and " + fixed(s.w, 1) + " g to " + fixed(s.d.m, 1) + " and " + fixed(s.d.s, 1) + ", the best centre and width." : "It only climbs where the hill curves down in every direction."),
      draw(p, s, box) {
        const c = view(s, box), path = s.climb.path, li = Math.min(Math.floor(s.i), s.last), u = s.i - li, here = path[li], lift = (q, t) => q.l + 2 * q.gain * t - q.gain * t * t;
        surface(p, s, box, c, s.d, 1, 0.8);
        ground(p, s, box, c, 1);
        const between = (q, t) => { const m = q.m + q.dm * t, w = q.s * Math.exp(q.dl * t); return [m, w]; };
        for (let i = 0; i < Math.min(5, s.last); i++) {
          const q = path[i], on = i < li ? 1 : i === li ? ease(u) : 0, pts = [], arc = [];
          for (let k = 0; k <= 26; k++) { const t = k / 26, [m, w] = between(q, t * on); pts.push(c.spot(m, w, hill(s.d, m, w))); const a = -0.45 + 1.9 * t, [am, aw] = between(q, a), z = lift(q, a); arc.push(c.put(clamp(c.U(am), -1.2, 1.2), clamp(c.V(aw), -1.1, 1.1), Math.max(0, c.z(z)))); }
          p.as("way" + i, { from: null }).path(pts, { w: box.phone ? 1.2 : 1.7, k: on ? 0.8 : 0 });
          p.as("arc" + i, { from: null }).path(arc, { tone: "amber", w: box.phone ? 0.8 : 1, k: i === li && !s.held ? 0.62 : i < li ? (s.held ? 0.34 : 0.16) : 0 });
        }
        p.as("stop", { from: null }); path.slice(0, li + 1).forEach((q) => { const a = c.spot(q.m, q.s, q.l); p.point(a[0], a[1], { r: box.phone ? 2 : 3, k: 0.7 }); });
        const [m, w] = here.gain ? between(here, ease(u)) : [here.m, here.s], a = c.spot(m, w, hill(s.d, m, w));
        if (s.held) { const b = c.spot(s.m, s.w, path[0].l); p.point(b[0], b[1], { r: box.phone ? 2.6 : 3.6, k: 0.9 }); }
        p.me(a[0], a[1]);
      },
      touch: { key: "m", key2: "w", limits: { m: [498, 506.8], w: [1.8, 7.6] }, step: 0.2, step2: 0.1, after: 6000, label: "Where Newton starts", hint: "Drop the start elsewhere", text: (s) => (s.climb.ok ? s.last + " steps" : "lost") + " from " + fixed(s.m, 1) + " and " + fixed(s.w, 1), at: (s, box) => view(s, box).spot(s.m, s.w, hill(s.d, s.m, s.w)), of: (x, y, s, box) => { const [m, w] = find(view(s, box), x, y, box, s.d); return { m, w }; } },
    },
    {
      id: "sure", kind: (s) => "The centre, from " + s.n + " bags", hold: 11000,
      drive: { turn: [[300, 0], [2300, 1]], near: [[2000, 0], [3700, 1]], cut: [[3700, 0], [4700, 1]], more: [[5600, 0], [7200, 1], [8000, 1], [9600, 0]] },
      at(s) { if (s.n === undefined) s.n = N * 4 ** s.more; s.n = Math.round(clamp(s.n, LEAST, MOST)); s.b = s.by[s.n]; s.e = sure(s.b); s.yaw = -26 * (1 - s.turn); s.pitch = 24 * (1 - s.turn); s.mid = s.d.m; s.top0 = hill(s.b, s.b.m, s.b.s); s.deep = Math.exp(mix(Math.log(DEEP), Math.log(7), s.near)); s.wide = mix(WIDE, 3.2, s.near); },
      figure: (s) => "\u00b1" + fixed(s.e.half, 2) + " g",
      say: () => "Cut the hill 1.92 below its summit: the width is an interval of about 95%.",
      note: () => "Four times the bags, half the width. Over many samples, about 95 in 100 hold the truth.",
      draw(p, s, box) {
        const c = view(s, box), a = c.spot(s.b.m, s.b.s, s.top0);
        surface(p, s, box, c, s.b, 1, mix(0.8, 0.5, s.near));
        ground(p, s, box, c, 1 - s.near);
        if (s.near > 0.5) for (const g of [500, 501, 502, 503, 504, 505]) { const u = c.U(g); if (Math.abs(u) <= 1) p.label("m" + g, c.put(u, -1, 0)[0], box.foot, g === 502 ? "502 grams" : String(g), { align: "c", k: s.near }); }
        const pts = Array.from({ length: SEG + 1 }, (_, i) => { const u = -1 + 2 * i / SEG, m = c.M(u), w = Math.sqrt(s.b.v + (s.b.m - m) ** 2); return c.spot(m, w, s.top0 + ridge(s.b, m)); });
        p.as("curve").path(pts, { tone: "ice", w: box.phone ? 1.2 : 1.7, k: 0.9 * s.turn });
        const lo = s.b.m - s.e.half, hi = s.b.m + s.e.half, y = c.spot(s.b.m, s.b.s, s.top0 - CUT)[1], base = c.put(0, -1, 0)[1], xl = c.put(c.U(lo), -1, 0)[0], xh = c.put(c.U(hi), -1, 0)[0], xm = c.put(c.U(s.b.m), -1, 0)[0];
        if (s.cut > 0) {
          const l = mix(xm, xl, s.cut), r = mix(xm, xh, s.cut);
          p.as("chord", { from: null }).beam(l, y, r, y, { w: box.phone ? 1.6 : 2.4, k: 0.95 }).beam(l, y, l, mix(y, base, s.cut), { w: 0.7, k: 0.34 }).beam(r, y, r, mix(y, base, s.cut), { w: 0.7, k: 0.34 });
          p.label("lo", l - 8, y + 14, fixed(lo, 1), { align: "r", fig: true, k: s.cut }); p.label("hi", r + 8, y + 14, fixed(hi, 1), { fig: true, k: s.cut });
          p.label("cut", xm, (a[1] + y) / 2, "1.92", { align: "c", mid: true, k: s.cut });
        }
        p.me(a[0], a[1]);
      },
      touch: { key: "n", min: LEAST, max: MOST, step: 10, after: 4700, label: "Number of bags", hint: "Squeeze the interval", text: (s) => s.n + " bags, give or take " + fixed(s.e.half, 2) + " grams", at: (s, box) => { const c = view(s, box); return [c.put(c.U(s.b.m + s.e.half), -1, 0)[0], c.spot(s.b.m, s.b.s, s.top0 - CUT)[1]]; }, of: (x, y, s, box) => { const c = view(s, box), half = Math.max(0.05, c.M((x - c.put(-1, -1, 0)[0]) / (c.put(1, -1, 0)[0] - c.put(-1, -1, 0)[0]) * 2 - 1) - s.b.m); return 2 * CUT / Math.log(1 + (half / s.d.s) ** 2); } },
    },
  ];

  const FILM = { title: "Maximum likelihood", poster: 3, make, pictures };
  const PURE = { N, MOST, LEAST, CUT, FROM, world, tall, sums, hill, zeros, step, climb, sure, ridge };
  if (typeof document === "undefined") globalThis.__FilmTest = Object.assign(PURE, FILM); else L.film("mle", FILM);
})();
