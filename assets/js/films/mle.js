(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, scatter, fixed, signed } = L;
  const N = 100, MOST = 400, LEAST = 25, SEED = "mle 22", CUT = 1.9207294103470625, FROM = [500, 2.4];
  const one = (v) => Math.round(v * 10) / 10;

  const small = (box) => box.small || box.w < 560;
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
  function bags(by, half, near) {
    let best = clamp(Math.round(near), LEAST, MOST), miss = Math.abs(sure(by[best]).half - half);
    for (let n = Math.max(LEAST, Math.floor(near * 0.85)); n <= Math.min(MOST, near * 1.18); n++) {
      const e = Math.abs(sure(by[n]).half - half);
      if (e < miss) { miss = e; best = n; }
    }
    return best;
  }
  const ridge = (d, m) => -0.5 * d.n * Math.log(1 + ((d.m - m) / d.s) ** 2);

  const make = () => {
    const x = world(), d = sums(x.slice(0, N)), by = [];
    for (let n = LEAST; n <= MOST; n++) by[n] = sums(x.slice(0, n));
    return { x, d, by, top: hill(d, d.m, d.s), way: climb(d, ...FROM) };
  };

  const G0 = 491, G1 = 514, TALL = 0.15, SEG = 120;
  const flat = (box) => ({ X: (g) => box.x + (g - G0) / (G1 - G0) * box.w, Y: (v) => box.y + box.h - v / TALL * box.h, w: small(box) ? 1.1 : 1.45 });
  const grams = (p, box) => {
    for (const g of small(box) ? [495, 500, 505, 510] : [492, 496, 500, 504, 508, 512]) {
      p.label("g" + g, box.x + (g - G0) / (G1 - G0) * box.w, box.foot, g === (small(box) ? 510 : 512) ? g + " grams" : String(g), { align: "c" });
    }
  };
  function bell(p, s, c, box) {
    const pts = Array.from({ length: SEG + 1 }, (_, i) => { const g = G0 + (G1 - G0) * i / SEG; return [c.X(g), c.Y(tall(g, s.m, s.w))]; });
    p.as("veil", { from: null }).area(pts, box.y + box.h, { tone: "ice", core: 0.055, glow: 0.008 });
    p.as("curve").path(pts, { tone: "ice", w: c.w, k: 0.85 });
  }
  const grip = (hint) => ({
    key: "m", key2: "w", limits: { m: [494, 510], w: [2.7, 8] }, step: 0.2, step2: -0.1, hint, label: "Centre and width of the curve",
    text: (s) => "centre " + fixed(s.m, 1) + ", width " + fixed(s.w, 1), at: (s, box) => { const c = flat(box); return [c.X(s.m), c.Y(tall(s.m, s.m, s.w))]; },
    of: (x, y, s, box) => ({ m: G0 + (x - box.x) / box.w * (G1 - G0), w: 1 / (Math.max(0.03, (box.y + box.h - y) / box.h * TALL) * Math.sqrt(2 * Math.PI)) })
  });

  const WIDE = 4.7, DEEP = 88, slim = (box) => box.w < box.h * 1.2, above = (box) => box.w < 360 || slim(box);
  function camera(s, box, wide, deep) {
    const near = s.near || 0, yaw = s.yaw * Math.PI / 180, pitch = s.pitch * Math.PI / 180, deepness = (1 - (s.turn || 0)) / 3.6, A = slim(box) ? 1 : mix(1.5, 2.2, near),
      B = slim(box) ? 1.05 : 0.95, Z = slim(box) ? mix(1.95, 2.3, near) : mix(1, 1.55, near);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), l0 = Math.log(2), l1 = Math.log(7.6), m0 = s.mid - wide;
    const raw = (u, v, z, o) => {
      const x = u * A, y = v * B, a = x * cy - y * sy, b = x * sy + y * cy, q = 1 / (1 + (b * cp - z * Z * sp) * deepness);
      o[0] = a * q;
      o[1] = -((z - 0.42) * Z * cp + b * sp) * q;
      return o;
    };
    const lim = [1e9, 1e9, -1e9, -1e9];
    for (const [u, v, z] of [[-1, -1, 0], [1, -1, 0], [-1, 1, 0], [1, 1, 0], [0, -0.1, 1.02]]) {
      const [x, y] = raw(u, v, z, [0, 0]);
      lim[0] = Math.min(lim[0], x);
      lim[1] = Math.min(lim[1], y);
      lim[2] = Math.max(lim[2], x);
      lim[3] = Math.max(lim[3], y);
    }
    const k = Math.min(box.w / (lim[2] - lim[0]), box.h / (lim[3] - lim[1])), ox = box.x + box.w / 2 - k * (lim[0] + lim[2]) / 2, oy = box.y + box.h - k * lim[3];
    const put = (u, v, z, o = [0, 0]) => { raw(u, v, z, o); o[0] = ox + k * o[0]; o[1] = oy + k * o[1]; return o; };
    const U = (m) => (m - m0) / wide - 1, V = (w) => 2 * (Math.log(w) - l0) / (l1 - l0) - 1;
    return {
      put, U, V, M: (u) => m0 + (u + 1) * wide, W: (v) => Math.exp(l0 + (v + 1) / 2 * (l1 - l0)), z: (l) => 1 - (s.top0 - l) / deep,
      spot: (m, w, l, o) => put(U(m), V(w), Math.max(0, 1 - (s.top0 - l) / deep), o),
    };
  }

  const kept = new Map();
  function sheet(s, box, c, d) {
    const id = [small(box), box.x, box.y, box.w, box.h, s.yaw, s.pitch, s.mid, s.top0, s.wide, s.deep, s.near, s.turn, d.n].join();
    if (kept.has(id)) return kept.get(id);
    const rows = small(box) ? 38 : 50, cols = small(box) ? 44 : 84, bins = Math.ceil(box.W / 2) + 2, sky = new Float32Array(bins).fill(1e9),
      X = new Float64Array(cols + 1),
      Y = new Float64Array(cols + 1), Z = new Float64Array(cols + 1), o = [0, 0], out = new Float32Array((rows + 1) * cols * 5);
    const bin = (x) => clamp(Math.round(x / 2), 0, bins - 1), band = Math.min(1, 1.6 * Math.sqrt((s.deep || DEEP) / d.n));
    for (let i = 0, q = 0; i <= rows; i++) {
      const t = -1 + 2 * i / rows, v = mix(t, clamp(c.V(d.s) + t * band, -1, 1), s.near || 0), w = c.W(v), peak = c.z(hill(d, d.m, w)),
        bend = peak - c.z(hill(d, d.m + 1, w)),
        foot = peak > 0 ? Math.sqrt(peak / bend) : 0, from = Math.max(-1, c.U(d.m - foot)), to = Math.min(1, c.U(d.m + foot));
      for (let j = 0; j <= cols; j++) {
        const u = mix(from, to, j / cols), z = Math.max(0, peak - bend * (c.M(u) - d.m) ** 2);
        c.put(u, v, z, o);
        X[j] = o[0];
        Y[j] = o[1];
        Z[j] = z;
      }
      for (let j = 0; j < cols; j++, q += 5) {
        const z = (Z[j] + Z[j + 1]) / 2;
        if (z <= 0.002 || (Y[j] + Y[j + 1]) / 2 > sky[bin((X[j] + X[j + 1]) / 2)] + 0.6) continue;
        out[q] = X[j]; out[q + 1] = Y[j]; out[q + 2] = X[j + 1]; out[q + 3] = Y[j + 1]; out[q + 4] = z;
      }
      for (let j = 0; j < cols; j++) {
        const a = bin(X[j]), b = bin(X[j + 1]);
        for (let q = Math.min(a, b); q <= Math.max(a, b); q++) {
          const t = a === b ? 0 : (q - a) / (b - a), y = Y[j] + (Y[j + 1] - Y[j]) * t;
          if (y < sky[q]) sky[q] = y;
        }
      }
    }
    if (kept.size > 5) kept.delete(kept.keys().next().value);
    const made = { rows, cols, out };
    kept.set(id, made);
    return made;
  }
  function surface(p, s, box, c, d, show = 1, dim = 1) {
    const { rows, cols, out } = sheet(s, box, c, d), w = (small(box) ? 0.6 : 0.72) * p.z;
    p.as("hill", { from: null });
    for (let i = 0, q = 0; i <= rows; i++) {
      const fog = i / rows <= show ? (1 - 0.42 * i / rows) * dim : 0;
      for (let j = 0; j < cols; j++, q += 5) {
        const z = out[q + 4], a = z ? fog * (0.075 + 0.95 * z ** 3) : 0;
        p.mark(out[q], out[q + 1], out[q + 2], out[q + 3], w, 1.5 * a, z > 0.9 && a ? 0.5 * (z - 0.9) * dim : 0, z ** 6 * 0.8, 1, 0);
      }
    }
  }
  function ground(p, s, box, c, k) {
    if (k <= 0) return;
    const line = (a, b) => { const q = c.put(...a), r = c.put(...b); p.hairline(q[0], q[1], r[0], r[1], { k: 0.3 * k }); };
    p.as("floor", { from: null }); line([-1, -1, 0], [1, -1, 0]); line([1, -1, 0], [1, 1, 0]);
    const [a, b] = [500, 502].map((g) => c.put(c.U(g), -1, 0)), few = b[0] - a[0] < 84 && b[1] - a[1] < 17;
    for (const g of few ? [500, 504] : [500, 502, 504, 506]) {
      const u = c.U(g);
      if (u < -1.01 || u > 1.01) continue;
      const q = c.put(u, -1, 0);
      p.label("m" + g, q[0] - 4, q[1] + (small(box) ? 4 : 7), (g === (few ? 504 : 502) ? "centre " : "") + g + " g", { align: "r", k });
    }
    for (const w of few ? [3, 6] : [3, 4, 6]) {
      const q = c.put(1, c.V(w), 0);
      p.label("w" + w, q[0] + 7, q[1], (w === 3 ? "width " : "") + w + " g", { mid: true, k: k * (1 - (s.turn || 0)) ** 2 });
    }
  }
  function find(c, x, y, s, d) {
    const o = [0, 0], cost = (u, v) => {
      if (Math.abs(u) > 1 || Math.abs(v) > 1) return 1e9;
      const m = c.M(u), w = c.W(v), l = hill(d, m, w);
      if (c.z(l) <= 0) return 1e9;
      c.spot(m, w, l, o);
      return (o[0] - x) ** 2 + (o[1] - y) ** 2 + 260 * ((m - s.m) / 4.7) ** 2 + 260 * Math.log(w / s.w) ** 2;
    };
    const slide = (at) => {
      let e = cost(...at);
      for (let h = 0.06; h > 3e-4; h /= 2) for (let k = 0, moved = true; moved && k < 12; k++) {
        moved = false;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          const q = [at[0] + j * h, at[1] + i * h], v = cost(...q);
          if (v < e) { e = v; at = q; moved = true; }
        }
      }
      return [e, at];
    };
    let best = 1e9, near = [c.U(d.m), c.V(d.s)];
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { const e = cost(j / 14, i / 14); if (e < best) { best = e; near = [j / 14, i / 14]; } }
    const [p, q] = [slide(near), slide([c.U(s.m), c.V(s.w)])], at = p[0] < q[0] - 1 ? p[1] : q[1];
    return [c.M(at[0]), c.W(at[1])];
  }
  const room = (s, box) => {
    const t = box.bare ? 1 : s.turn || 0, free = box.W - box.x - box.w - (box.small ? 8 : 16), side = Math.max(0, (box.small ? 62 : 68) - free) * (1 - t);
    return above(box) ? { ...box, y: box.y + box.h * 0.17 * (1 - t), w: box.w - side, h: box.h * (0.83 + 0.17 * t) } : {
      ...box, x: box.x + box.w * 0.25 * (1 - t), w: box.w * (0.75 + 0.25 * t) - side,
    };
  };
  const view = (s, box) => {
    const q = room(s, box), air = 16 * (s.near || 0);
    return camera(s, { ...q, y: q.y + air, h: q.h - air }, s.wide || WIDE, s.deep || DEEP);
  };
  function inset(p, s, box, m, w, k = 1) {
    if (box.bare) return;
    const q = above(box) ? { x: box.x, y: box.y + 2, w: box.w * 0.42, h: box.h * 0.17 } : { x: box.x, y: box.y + box.h * 0.26, w: box.w * 0.23, h: box.h * 0.5 },
      X = (g) => q.x + (g - G0) / (G1 - G0) * q.w, base = q.y + q.h, Y = (v) => base - Math.min(1.12, v / 0.17) * q.h, top = tall(m, m, w), o = { w: small(box) ? 0.45 : 0.6 };
    p.as("axis").hairline(q.x, base, q.x + q.w, base, { k: 0.3 * k });
    p.as("obs"); for (let i = 0; i < N; i++) { const h = tall(s.x[i], m, w); o.k = k * (0.1 + 0.4 * h / top); p.beam(X(s.x[i]), base, X(s.x[i]), Y(h), o); }
    p.as("curve").path(Array.from({ length: SEG + 1 }, (_, i) => { const g = G0 + (G1 - G0) * i / SEG; return [X(g), Y(tall(g, m, w))]; }), {
      tone: "ice", w: small(box) ? 0.8 : 1.1, k: 0.8 * k,
    });
    if (k > 0.02) p.label("its", q.x, base + (small(box) ? 5 : 11), small(box) ? "its curve" : "its curve, a hundred bags", {
      k: k * clamp((s.sweep === undefined ? 1 : s.sweep) * 4, 0, 1),
    });
  }

  const oneBag = {
    id: "one", kind: "One bag of coffee", hold: 8500,
    drive: { go: [[600, 0], [2600, 1], [4700, 2]], show: [[200, 0], [1300, 1]] },
    at(s) { if (s.m === undefined) { s.m = s.go < 1 ? mix(496.5, s.x[0], s.go) : mix(s.x[0], 500, s.go - 1); s.w = 4; } s.v = tall(s.x[0], s.m, s.w); },
    figure: (s) => fixed(s.v, 3),
    say: (s) => (s.held ? "Centred on " + fixed(s.m, 1) + " grams, " + fixed(s.w, 1) + " wide, it stands " + fixed(s.v, 3) + " tall here."
      : "The curve's height at " + fixed(s.x[0], 1) + " grams says how well it fits."),
    note: () => "One simulated bag, one normal curve. The height is a density, not a chance.",
    draw(p, s, box) {
      const c = flat(box), base = box.y + box.h, x = c.X(s.x[0]);
      grams(p, box);
      p.as("axis").hairline(box.x, base, box.x + box.w, base, { k: 0.3 });
      bell(p, s, { ...c, Y: (v) => c.Y(v * s.show) }, box);
      p.as("obs").beam(x, base, x, c.Y(s.v * s.show), { w: small(box) ? 1.2 : 1.8, k: 0.7 });
      p.label("me", x + 10, base - 8, fixed(s.x[0], 1) + " g", { up: true, hot: true });
      p.me(x, c.Y(s.v * s.show));
    },
    touch: { ...grip("Slide the curve"), after: 1500 },
  };

  const aHundred = {
    id: "product", kind: (s) => "The product of " + (s.k === N ? "a hundred heights" : s.k + (s.k === 1 ? " height" : " heights")), hold: 9000,
    drive: { fall: [[300, 0], [3000, 1, "line"]], go: [[3000, 0], [4700, 1], [6500, 2]] },
    down: (s, i) => (i ? (s.fall - 0.7 * scatter(i)) / 0.3 : 1),
    at(s) {
      if (s.m === undefined) { s.m = s.go < 1 ? mix(500, 505, s.go) : mix(505, s.d.m, s.go - 1); s.w = s.go < 1 ? mix(4, 2.9, s.go) : mix(2.9, s.d.s, s.go - 1); }
      const landed = s.fall < 1 && !s.held ? s.x.slice(0, N).filter((_, i) => this.down(s, i) >= 1) : null;
      s.k = landed ? landed.length : N;
      s.z = zeros(landed ? sums(landed) : s.d, s.m, s.w);
      s.best = zeros(s.d, s.d.m, s.d.s);
    },
    figure: (s) => s.z + (s.z === 1 ? " zero" : " zeros"),
    say(s) {
      if (s.k < N) return "Every height is below one: each bag makes the product smaller.";
      return s.held && s.z !== s.best ? `They come before the first digit. The best curve leaves ${s.best}.` : `Multiply all hundred heights: ${s.z} zeros before the first digit.`;
    },
    note: () => "Its size depends on the unit: it only ranks curves.",
    draw(p, s, box) {
      const c = flat(box), base = box.y + box.h, w = small(box) ? 0.8 : 1.15;
      grams(p, box);
      p.as("axis").hairline(box.x, base, box.x + box.w, base, { k: 0.3 });
      bell(p, s, c, box);
      p.as("obs");
      s.x.slice(0, N).forEach((g, i) => {
        const u = ease(this.down(s, i)), h = tall(g, s.m, s.w), y = c.Y(h), k = 0.1 + 0.4 * h / tall(s.m, s.m, s.w);
        if (u < 1) { const q = mix(box.y, base, u); p.beam(c.X(g), q, c.X(g), q, { w: w * 1.7, k: 0.5 * Math.min(1, u * 5) }); } else p.beam(c.X(g), base, c.X(g), y, { w, k });
      });
      p.me(c.X(s.x[0]), c.Y(tall(s.x[0], s.m, s.w)));
    },
    touch: { ...grip("Slide and stretch the curve"), after: 3100 },
  };

  const theHill = {
    id: "hill", kind: "Its logarithm", hold: 9500,
    start: { yaw: -26, pitch: 24 },
    drive: { sweep: [[700, 0], [3400, 1, "line"]], go: [[4300, 0], [7400, 1]] },
    at(s) {
      s.mid = s.d.m;
      s.top0 = s.top;
      if (s.m === undefined) { s.m = mix(s.d.m, FROM[0], s.go); s.w = Math.exp(mix(Math.log(s.d.s), Math.log(FROM[1]), s.go)); } s.l = hill(s.d, s.m, s.w);
    },
    figure: (s) => ({ text: fixed(s.l, 1), tone: "ice" }),
    say: () => "Every point is one curve. Its height is the log of that product.",
    note: (s) => "Here: centre " + fixed(s.m, 1) + " g, width " + fixed(s.w, 1) + " g. Summit: " + fixed(s.top, 1) + ".",
    draw(p, s, box) {
      const c = view(s, box), me = c.spot(s.m, s.w, s.l);
      surface(p, s, box, c, s.d, s.sweep);
      ground(p, s, box, c, s.sweep);
      inset(p, s, box, s.m, s.w);
      const foot = c.spot(s.m, s.w, -1e9), front = c.put(c.U(s.m), -1, 0);
      p.as("drop", { from: null }).beam(me[0], me[1], foot[0], foot[1], { w: 0.6, k: 0.26 * s.sweep }).beam(foot[0], foot[1], front[0], front[1], { w: 0.6, k: 0.26 * s.sweep });
      p.me(me[0], me[1]);
    },
    touch: {
      key: "m", key2: "w", limits: { m: [498, 506.8], w: [2.1, 7.2] }, step: 0.2, step2: 0.1, after: 3600, label: "Centre and width", hint: "Walk on the hill",
      text: (s) => "centre " + fixed(s.m, 1) + ", width " + fixed(s.w, 1) + ", height " + fixed(s.l, 1), at: (s, box) => view(s, box).spot(s.m, s.w, s.l),
      of: (x, y, s, box) => { const [m, w] = find(view(s, box), x, y, s, s.d); return { m, w }; },
    },
  };

  const theClimb = {
    id: "newton", kind: "Newton's method", hold: 10000,
    start: { yaw: -26, pitch: 24 },
    drive: { go: [[900, 0], [2300, 1], [3500, 2], [4500, 3], [5300, 4], [6000, 5]] },
    at(s) {
      s.mid = s.d.m;
      s.top0 = s.top;
      const own = s.m !== undefined;
      if (!own) { s.m = FROM[0]; s.w = FROM[1]; } s.climb = own ? climb(s.d, s.m, s.w) : s.way;
      s.last = s.climb.path.length - 1;
      s.i = own ? s.last : Math.min(s.last, s.go);
    },
    figure: (s) => (s.climb.ok ? Math.ceil(s.i - 1e-6) + (Math.ceil(s.i - 1e-6) === 1 ? " step" : " steps") : { text: "Lost", tone: "amber" }),
    say(s) {
      if (s.climb.ok) return "Each step goes to the top of a parabola fitted underfoot.";
      return `${s.last ? `After ${s.last} ${s.last === 1 ? "step" : "steps"} the parabola` : "Here the parabola underfoot"} has no top. Newton needs a better start.`;
    },
    note(s) {
      const q = s.climb.path, gain = (i) => q[i + 1].l - q[i].l, g = (i) => fixed(gain(i), 1);
      if (!s.climb.ok) return "It only climbs where the hill curves down in every direction.";
      if (s.last < 3) return "From here the summit is almost in reach.";
      const rest = q[s.last].l - q[3].l, end = s.last < 4 ? "." : rest < 0.1 ? ", then almost nothing." : `, then ${fixed(rest, 1)} more.`;
      return gain(0) < 0 ? `The first overshoots and lands ${fixed(-gain(0), 1)} lower. The next two gain ${g(1)} and ${g(2)}${end}` : `They gain ${g(0)}, ${g(1)} and ${g(2)}${end}`;
    },
    draw(p, s, box) {
      const c = view(s, box), path = s.climb.path, li = Math.min(Math.floor(s.i), s.last), u = s.i - li, here = path[li],
        lift = (q, t) => q.l + 2 * q.gain * t - q.gain * t * t;
      surface(p, s, box, c, s.d, 1, 0.85);
      ground(p, s, box, c, 1);
      const between = (q, t) => [q.m + q.dm * t, q.s * Math.exp(q.dl * t)], inside = (m, w) => Math.abs(c.U(m)) <= 1 && Math.abs(c.V(w)) <= 1;
      for (let i = 0; i < Math.min(5, s.last); i++) {
        const q = path[i], on = i < li ? 1 : i === li ? ease(u) : 0, pts = [], arc = [];
        for (let k = 0; k <= 26; k++) {
          const t = k / 26, [m, w] = between(q, t * on);
          pts.push(inside(m, w) ? c.spot(m, w, hill(s.d, m, w)) : [0, NaN]);
          const a = -0.3 + 1.7 * t, [am, aw] = between(q, a), z = c.z(lift(q, a));
          arc.push(z < 0 || z > 1.1 || !inside(am, aw) ? [0, NaN] : c.put(c.U(am), c.V(aw), z));
        }
        p.as("way" + i, { from: null }).path(pts, { w: small(box) ? 1.2 : 1.7, k: on ? 0.8 : 0 });
        p.as("arc" + i, { from: null }).path(arc, { tone: "amber", w: small(box) ? 0.8 : 1, k: i === li && !s.held ? 0.66 : i < li ? 0.3 : 0 });
      }
      p.as("stop", { from: null });
      path.slice(0, li + 1).forEach((q) => { const a = c.spot(q.m, q.s, q.l); p.point(a[0], a[1], { r: small(box) ? 2 : 3, k: inside(q.m, q.s) ? 0.7 : 0 }); });
      const [m, w] = !s.climb.ok ? [s.m, s.w] : here.gain ? between(here, ease(u)) : [here.m, here.s], a = c.spot(m, w, hill(s.d, m, w));
      if (s.held) { const b = c.spot(s.m, s.w, path[0].l); p.point(b[0], b[1], { r: small(box) ? 2.6 : 3.6, k: 0.9 }); }
      inset(p, s, box, m, clamp(w, 2, 9));
      p.me(a[0], a[1]);
    },
    touch: {
      key: "m", key2: "w", limits: { m: [498, 506.8], w: [2.1, 7.2] }, step: 0.2, step2: 0.1, after: 6000, label: "Where Newton starts", hint: "Drop the start elsewhere",
      text: (s) => (s.climb.ok ? s.last + " steps" : "lost") + " from " + fixed(s.m, 1) + " and " + fixed(s.w, 1), at: (s, box) => view(s, box).spot(s.m, s.w, hill(s.d, s.m, s.w)),
      of: (x, y, s, box) => { const [m, w] = find(view(s, box), x, y, s, s.d); return { m, w }; },
    },
  };

  const theCut = {
    id: "sure", kind: (s) => "Centre of " + s.n + " bags, 95% interval", hold: 11000,
    drive: { turn: [[300, 0], [2300, 1]], near: [[2000, 0], [3700, 1]], cut: [[3700, 0], [5300, 1]], more: [[5600, 0], [7200, 1], [8000, 1], [9600, 0]] },
    at(s) {
      if (s.n === undefined) s.n = N * 4 ** s.more;
      s.n = Math.round(clamp(s.n, LEAST, MOST));
      s.b = s.by[s.n];
      s.e = sure(s.b);
      s.yaw = -26 * (1 - s.turn);
      s.pitch = 24 * (1 - s.turn);
      s.mid = mix(s.d.m, s.b.m, s.near);
      s.top0 = hill(s.b, s.b.m, s.b.s);
      s.deep = Math.exp(mix(Math.log(DEEP), Math.log(7), s.near));
      s.wide = mix(WIDE, 2, s.near);
    },
    figure: (s) => "\u00b1" + fixed(s.e.half, 2) + " g",
    say: () => "Cut the hill 1.92 below its summit: the width is the interval.",
    note: () => "Four times the bags, about half the width. Of intervals cut like this, about 95 in 100 hold the truth.",
    draw(p, s, box) {
      const c = view(s, box), a = c.spot(s.b.m, s.b.s, s.top0);
      surface(p, s, box, c, s.b, 1, mix(0.85, 0.5, s.near));
      inset(p, s, box, s.d.m, s.d.s, 1 - s.turn);
      ground(p, s, box, c, 1 - s.near);
      if (s.near > 0.5) for (let g = Math.ceil(s.mid - s.wide), last = Math.floor(s.mid + s.wide); g <= last; g++) {
        p.label("m" + g, c.put(c.U(g), -1, 0)[0], box.foot, g === last ? g + " grams" : String(g), { align: "c", k: s.near });
      }
      const pts = [], high = [], foot = s.b.s * Math.sqrt(Math.exp(2 * s.deep / s.n) - 1), from = Math.max(-1, c.U(s.b.m - foot)), to = Math.min(1, c.U(s.b.m + foot));
      for (let i = 0; i <= SEG; i++) {
        const m = c.M(mix(from, to, i / SEG)), l = s.top0 + ridge(s.b, m);
        pts.push(c.spot(m, Math.sqrt(s.b.v + (s.b.m - m) ** 2), l));
        high.push(c.z(l));
      }
      p.as("ridge", { from: null }).path(pts, { tone: "ice", w: small(box) ? 1.2 : 1.7, k: (i) => s.turn * (0.3 + 0.62 * Math.max(0, high[i])) });
      const lo = s.b.m - s.e.half, hi = s.b.m + s.e.half, y = c.spot(s.b.m, s.b.s, s.top0 - CUT)[1], base = c.put(0, -1, 0)[1], xl = c.put(c.U(lo), -1, 0)[0],
        xh = c.put(c.U(hi), -1, 0)[0], xm = c.put(c.U(s.b.m), -1, 0)[0];
      if (s.cut > 0) {
        const fell = clamp(2.2 * s.cut, 0, 1), open = clamp(2 * s.cut - 1, 0, 1), l = mix(xm, xl, open), r = mix(xm, xh, open), foot = mix(y, base, open), deep = y - a[1],
          beside = 0.62 * (xh - xm) > 48 * p.z, clear = (xm - xl) * Math.sqrt(Math.min(1.4, 0.5 + 12 / deep)) + 5;
        p.as("chord", { from: null }).beam(l, y, r, y, { w: small(box) ? 1.6 : 2.4, k: open ? 0.95 : 0 });
        for (const x of [l, r]) p.beam(x, y, x, foot, { w: 0.7, k: 0.34 });
        p.as("fall", { from: null }).beam(a[0], a[1], a[0], mix(a[1], y, fell), { w: small(box) ? 0.7 : 0.9, k: 0.6 });
        const roomy = xh - xl > (small(box) ? 110 : 120 * p.z), ly = roomy ? y + 12 : base - 26, out = roomy ? -9 : 9;
        p.label("lo", l - out, ly, fixed(lo, 1), { align: roomy ? "l" : "r", fig: true, k: clamp(4 * open - 3, 0, 1) });
        p.label("hi", r + out, ly, fixed(hi, 1), { align: roomy ? "r" : "l", fig: true, k: clamp(4 * open - 3, 0, 1) });
        p.label("cut", beside ? xm + 9 : xm - clear, a[1] + deep / 2 + 4, "1.92", { align: beside ? "l" : "r", mid: true, fig: true, k: fell });
      }
      p.me(a[0], a[1]);
    },
    touch: {
      key: "n", min: LEAST, max: MOST, step: 10, after: 5300, label: "Number of bags", hint: "Squeeze the interval",
      text: (s) => s.n + " bags, give or take " + fixed(s.e.half, 2) + " grams",
      at: (s, box) => { const c = view(s, box); return [c.put(c.U(s.b.m + s.e.half), -1, 0)[0], c.spot(s.b.m, s.b.s, s.top0 - CUT)[1]]; },
      of: (x, y, s, box) => {
        const c = view(s, box), half = Math.max(0.05, c.M((x - c.put(-1, -1, 0)[0]) / (c.put(1, -1, 0)[0] - c.put(-1, -1, 0)[0]) * 2 - 1) - s.b.m);
        return bags(s.by, half, 2 * CUT / Math.log(1 + (half / s.d.s) ** 2));
      }
    },
  };

  const pictures = [oneBag, aHundred, theHill, theClimb, theCut];

  const FILM = { title: "Maximum likelihood", poster: 3, make, pictures };
  const PURE = { N, MOST, LEAST, CUT, FROM, world, tall, sums, hill, zeros, step, climb, sure, ridge };
  if (typeof document === "undefined") { globalThis.__FilmTest = Object.assign(PURE, FILM); return; }
  L.film("mle", FILM);
})();
