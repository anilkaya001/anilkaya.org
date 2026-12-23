(() => {
  "use strict";

  const TAU = Math.PI * 2, F = 12, ROOM = 65536;
  const TONES = Object.freeze(["white", "ice", "up", "down", "amber", "flat", "violet", "teal"]);
  const TONE = Object.freeze(Object.fromEntries(TONES.map((t, i) => [t, i])));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };
  const scatter = (i) => (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;

  function rng(seed) {
    const text = String(seed);
    let h = 1779033703 ^ text.length;
    for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    const word = () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return h | 0; };
    let a = word(), b = word(), c = word(), d = word(), spare = null;
    const uniform = () => {
      const t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
    for (let i = 0; i < 16; i++) uniform();
    const normal = () => {
      if (spare !== null) { const v = spare; spare = null; return v; }
      const r = Math.sqrt(-2 * Math.log(1 - uniform())), t = TAU * uniform();
      spare = r * Math.sin(t);
      return r * Math.cos(t);
    };
    const int = (n) => Math.floor(uniform() * n);
    const fill = (n, f) => { const out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = f(i); return out; };
    return Object.freeze({ uniform, normal, int, fill, normals: (n) => fill(n, normal), expo: () => -Math.log(1 - uniform()) });
  }

  function mean(v) { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s / v.length; }
  function variance(v, m = mean(v)) { let s = 0; for (let i = 0; i < v.length; i++) s += (v[i] - m) ** 2; return s / (v.length - 1); }
  const sd = (v, m) => Math.sqrt(variance(v, m));
  const sorted = (v) => Float64Array.from(v).sort();
  function quantile(v, p, ready) {
    const s = ready ? v : sorted(v), at = (s.length - 1) * p, i = Math.floor(at);
    return i + 1 < s.length ? s[i] + (at - i) * (s[i + 1] - s[i]) : s[i];
  }

  function line(x, y) {
    const n = x.length, mx = mean(x), my = mean(y);
    let sxx = 0, sxy = 0, syy = 0;
    for (let i = 0; i < n; i++) { const u = x[i] - mx, v = y[i] - my; sxx += u * u; sxy += u * v; syy += v * v; }
    const b = sxy / sxx, a = my - b * mx;
    let ssr = 0;
    for (let i = 0; i < n; i++) ssr += (y[i] - a - b * x[i]) ** 2;
    const s2 = ssr / (n - 2);
    return { n, mx, my, sxx, sxy, syy, a, b, ssr, s2, df: n - 2, r2: 1 - ssr / syy, se: Math.sqrt(s2 / sxx), seA: Math.sqrt(s2 * (1 / n + mx * mx / sxx)) };
  }

  function solve(A, y) {
    const n = y.length, M = A.map((r, i) => [...r, y[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (!(Math.abs(M[p][c]) > 1e-300)) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  function fit(cols, y) {
    const k = cols.length, n = y.length, A = [], c = [];
    for (let i = 0; i < k; i++) {
      A.push([]);
      for (let j = 0; j < k; j++) { let s = 0; for (let t = 0; t < n; t++) s += cols[i][t] * cols[j][t]; A[i].push(s); }
      let s = 0;
      for (let t = 0; t < n; t++) s += cols[i][t] * y[t];
      c.push(s);
    }
    const b = solve(A, c);
    if (!b) return null;
    let ssr = 0;
    const res = new Float64Array(n);
    for (let t = 0; t < n; t++) { let f = 0; for (let i = 0; i < k; i++) f += b[i] * cols[i][t]; res[t] = y[t] - f; ssr += res[t] * res[t]; }
    const df = n - k, s2 = ssr / df, inv = A.map((_, i) => solve(A, A.map((__, j) => (i === j ? 1 : 0))));
    return { b, se: b.map((_, i) => Math.sqrt(s2 * inv[i][i])), ssr, s2, df, res, inv };
  }

  const pdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(TAU);
  function tail(x) {
    if (x < 0) return 1 - tail(-x);
    if (x < 3) { let t = x, s = x; for (let k = 3; t > 1e-18 * s; k += 2) { t *= x * x / k; s += t; } return 0.5 - pdf(x) * s; }
    let c = x;
    for (let k = 160; k > 0; k--) c = x + k / c;
    return pdf(x) / c;
  }
  const cdf = (x) => (x < 0 ? tail(-x) : 1 - tail(x));
  function tIn(t, df) {
    const u = Math.atan(Math.abs(t) / Math.sqrt(df)), c = Math.cos(u), s = Math.sin(u), odd = df % 2;
    let term = odd ? c : 1, sum = df === 1 ? 0 : term;
    for (let k = odd ? 3 : 2; k <= df - 2; k += 2) { term *= (k - 1) / k * c * c; sum += term; }
    return odd ? (2 / Math.PI) * (u + s * sum) : s * sum;
  }
  function tOut(level, df) {
    let lo = 0, hi = 2;
    while (tIn(hi, df) < level && hi < 1e6) hi *= 2;
    for (let i = 0; i < 80 && hi - lo > 1e-13 * hi; i++) { const m = (lo + hi) / 2; if (tIn(m, df) < level) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function chi2(x, k) {
    if (!(x > 0)) return 1;
    const h = x / 2;
    let term, sum;
    if (k % 2 === 0) { term = 1; sum = 1; for (let j = 1; j < k / 2; j++) { term *= h / j; sum += term; } return Math.exp(-h) * sum; }
    term = Math.sqrt(h) / (Math.sqrt(Math.PI) / 2); sum = k > 1 ? term : 0;
    for (let j = 1; j < (k - 1) / 2; j++) { term *= h / (j + 0.5); sum += term; }
    return 2 * tail(Math.sqrt(x)) + Math.exp(-h) * sum;
  }

  const width = (v) => {
    const s = sorted(v), q = (quantile(s, 0.75, true) - quantile(s, 0.25, true)) / 1.34, d = sd(v);
    return 0.9 * (q > 0 ? Math.min(q, d) : d) * v.length ** -0.2;
  };
  function density(v, lo, hi, n = 160, bw = width(v)) {
    const out = new Float64Array(n + 1), step = (hi - lo) / n, u = step / bw, turn = Math.exp(-u * u);
    for (let i = 0; i < v.length; i++) {
      const from = Math.max(0, Math.ceil((v[i] - 6 * bw - lo) / step)), to = Math.min(n, Math.floor((v[i] + 6 * bw - lo) / step)),
        z = (lo + from * step - v[i]) / bw;
      let g = Math.exp(-0.5 * z * z), r = Math.exp(-u * (z + 0.5 * u));
      for (let j = from; j <= to; j++) { out[j] += g; g *= r; r *= turn; }
    }
    for (let j = 0; j <= n; j++) out[j] /= v.length * bw * Math.sqrt(TAU);
    return out;
  }
  function pile(v, lo, hi, cols) {
    const n = v.length, col = new Uint16Array(n), row = new Uint16Array(n), full = new Uint16Array(cols);
    let most = 0, out = 0;
    for (let i = 0; i < n; i++) {
      if (v[i] < lo || v[i] >= hi) out++;
      const c = clamp(Math.floor((v[i] - lo) / (hi - lo) * cols), 0, cols - 1);
      col[i] = c;
      row[i] = full[c]++;
      if (full[c] > most) most = full[c];
    }
    return { col, row, full, most, out };
  }

  function smooth(pts, n) {
    const m = pts.length;
    if (m < 3) return pts.slice();
    const dx = [], s = [], t = [], out = [];
    for (let i = 0; i < m - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0] || 1e-9; s[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    t[0] = s[0]; t[m - 1] = s[m - 2];
    for (let i = 1; i < m - 1; i++) {
      const a = 2 * dx[i] + dx[i - 1], b = dx[i] + 2 * dx[i - 1]; t[i] = s[i - 1] * s[i] <= 0 ? 0 : (a + b) / (a / s[i - 1] + b / s[i]);
    }
    for (let j = 0, i = 0; j <= n; j++) {
      const x = pts[0][0] + (pts[m - 1][0] - pts[0][0]) * j / n;
      while (i < m - 2 && x > pts[i + 1][0]) i++;
      const u = (x - pts[i][0]) / dx[i], u2 = u * u, u3 = u2 * u;
      out.push([x, (2 * u3 - 3 * u2 + 1) * pts[i][1] + (u3 - 2 * u2 + u) * dx[i] * t[i] + (3 * u2 - 2 * u3) * pts[i + 1][1] + (u3 - u2) * dx[i] * t[i + 1]]);
    }
    return out;
  }

  function fixed(v, d = 0, shift = 0) {
    if (typeof v !== "number" || !Number.isFinite(v)) return "\u2014";
    const [m, e] = String(Math.abs(v)).split("e"), [a, b = ""] = m.split(".");
    let digits = a + b, point = a.length + Number(e || 0) + shift;
    if (point < 0) { digits = "0".repeat(-point) + digits; point = 0; }
    digits = digits.padEnd(point + d + 1, "0");
    const n = BigInt(digits.slice(0, point + d) || "0") + (digits.charCodeAt(point + d) >= 53 ? 1n : 0n), s = n.toString().padStart(d + 1, "0");
    const whole = (d ? s.slice(0, -d) : s).replace(/\B(?=(\d{3})+$)/g, ",");
    return (v < 0 && n > 0n ? "\u2212" : "") + whole + (d ? "." + s.slice(-d) : "");
  }
  const signed = (v, d) => { const t = fixed(v, d); return v > 0 && /[1-9]/.test(t) ? "+" + t : t; };
  const pct = (v, d = 0) => fixed(v, d, 2) + "%";

  function eye({ yaw = 0, pitch = 0.5, dist = 4, fov = 3.2, x = 0, y = 0, unit = 1 } = {}) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return (X, Y, Z, out = [0, 0, 0]) => {
      const u = cy * X - sy * Z, w = sy * X + cy * Z, s = fov / Math.max(0.05, dist + w * cp - Y * sp);
      out[0] = x + unit * u * s; out[1] = y - unit * (Y * cp + w * sp) * s; out[2] = s;
      return out;
    };
  }

  function along(frames, ms) {
    if (ms <= frames[0][0]) return frames[0][1];
    for (let i = 1; i < frames.length; i++) {
      const [b, v, how] = frames[i];
      if (ms < b) {
        const [a, u] = frames[i - 1], p = (ms - a) / (b - a); return mix(u, v, how === "line" ? p : how === "out" ? 1 - (1 - p) ** 3 : ease(p));
      }
    }
    return frames[frames.length - 1][1];
  }

  const ids = new Map(), names = [""];
  const idOf = (name) => { let i = ids.get(name); if (i === undefined) { i = names.length; ids.set(name, i); names.push(name); } return i; };

  class Buf {
    constructor(cap = 1024) { this.n = 0; this.cap = cap; this.f = new Float32Array(cap * F); this.key = new Uint32Array(cap); }
    need(n) {
      if (n <= this.cap) return;
      let c = this.cap;
      while (c < n) c *= 2;
      const f = new Float32Array(c * F), key = new Uint32Array(c);
      f.set(this.f); key.set(this.key);
      this.f = f; this.key = key; this.cap = c;
    }
  }

  const coreOf = (k) => 2.6 * k ** 1.35, glowOf = (k) => 1.4 * k ** 3.6;
  const NONE = Object.freeze({});

  class Pen extends Buf {
    constructor() { super(); this.groups = new Map(); this.tags = []; this.box = null; this.g = null; this.z = 1; }
    start(box) {
      this.box = box;
      this.z = box && box.W > 1440 ? Math.min(1.7, box.W / 1440) : 1;
      this.n = 0;
      this.groups.clear();
      this.tags = [];
      return this.as("ink");
    }
    as(name, o) {
      let g = this.groups.get(name);
      if (!g) { g = { id: idOf(name), name, at: [], from: undefined, lag: 0, by: "scatter", curl: 0 }; this.groups.set(name, g); }
      if (o) for (const k of ["from", "lag", "by", "curl"]) if (o[k] !== undefined) g[k] = o[k];
      this.g = g;
      return this;
    }
    mark(x0, y0, x1, y1, w, core, glow, heat, tone, d) {
      this.need(this.n + 1);
      const i = this.n++, j = i * F, f = this.f, g = this.g;
      f[j] = x0;
      f[j + 1] = y0;
      f[j + 2] = x1;
      f[j + 3] = y1;
      f[j + 4] = w;
      f[j + 5] = core;
      f[j + 6] = glow;
      f[j + 7] = heat;
      f[j + 8] = tone;
      f[j + 9] = d;
      this.key[i] = g.id * ROOM + g.at.length;
      g.at.push(i);
      return this;
    }
    lit(x0, y0, x1, y1, w, o) {
      const k = o.k === undefined ? 0.6 : clamp(o.k, 0, 1);
      return this.mark(x0, y0, x1, y1, w * this.z, o.core === undefined ? coreOf(k) : o.core, o.glow === undefined ? glowOf(k) : o.glow, o.heat === undefined ? 0.85 * k * k : o.heat, typeof o.tone === "number" ? o.tone : TONE[o.tone] || 0, o.d || 0);
    }
    point(x, y, o = NONE) { return this.lit(x, y, x, y, o.r === undefined ? 2.2 : o.r, o); }
    beam(x0, y0, x1, y1, o = NONE) { return this.lit(x0, y0, x1, y1, o.w === undefined ? 1 : o.w, o); }
    me(x, y, o = NONE) {
      this.as("me");
      return this.mark(x, y, x, y, (o.r === undefined ? (this.box && this.box.small ? 3 : 4.2) : o.r) * this.z, o.core === undefined ? 3 : o.core, o.glow === undefined ? 4 : o.glow, 1, TONE[o.tone] || 0, 0);
    }
    hairline(x0, y0, x1, y1, o = NONE) { return this.mark(x0, y0, x1, y1, 0.5, o.k === undefined ? 0.17 : o.k, 0, 0, TONE[o.tone] || 0, o.d || 0); }
    path(pts, o = NONE) {
      const flat = typeof pts[0] === "number", n = flat ? pts.length / 2 : pts.length, X = flat ? (i) => pts[2 * i] : (i) => pts[i][0],
        Y = flat ? (i) => pts[2 * i + 1] : (i) => pts[i][1];
      const end = (n - 1) * (o.upto === undefined ? 1 : clamp(o.upto, 0, 1)), w = o.w === undefined ? 1 : o.w,
        each = typeof o.k === "function" ? { ...o } : o;
      for (let i = 0; i < n - 1 && i < end; i++) {
        const u = Math.min(1, end - i), x0 = X(i), y0 = Y(i), x1 = X(i + 1), y1 = Y(i + 1);
        if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
        if (each !== o) each.k = o.k(i, n);
        this.lit(x0, y0, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, w, each);
      }
      return this;
    }
    area(pts, y0, o = NONE) {
      const gap = o.gap || (this.box && this.box.small ? 2.6 : 4), n = pts.length, a = pts[0][0],
        b = a + (pts[n - 1][0] - a) * (o.upto === undefined ? 1 : clamp(o.upto, 0, 1)), m = Math.max(1, Math.floor((pts[n - 1][0] - a) / gap)),
        core = o.core === undefined ? 0.1 : o.core, glow = o.glow === undefined ? 0.03 : o.glow, tone = TONE[o.tone] || 0;
      for (let j = 0, i = 0; j <= m; j++) {
        const x = a + (pts[n - 1][0] - a) * j / m;
        if (x > b + 1e-6) break;
        while (i < n - 2 && x > pts[i + 1][0]) i++;
        const u = clamp((x - pts[i][0]) / ((pts[i + 1][0] - pts[i][0]) || 1), 0, 1), y = mix(pts[i][1], pts[i + 1][1], u);
        if (Number.isFinite(y)) this.mark(x, y0, x, y, o.w || 0.6, core, glow, 0, tone, 0);
      }
      return this;
    }
    dash(x0, y0, x1, y1, o = NONE) {
      const L = Math.hypot(x1 - x0, y1 - y0), on = o.on || 6, off = o.off || 6, n = Math.max(1, Math.floor((L + off) / (on + off))),
        ux = (x1 - x0) / (L || 1), uy = (y1 - y0) / (L || 1);
      for (let i = 0; i < n; i++) {
        const s = i * (on + off), e = Math.min(L, s + on); this.lit(x0 + ux * s, y0 + uy * s, x0 + ux * e, y0 + uy * e, o.w || 0.6, o);
      }
      return this;
    }
    ring(cx, cy, r, o = NONE) {
      const n = o.n || Math.max(16, Math.min(72, Math.round(r * 1.2))), to = TAU * (o.upto === undefined ? 1 : o.upto), a0 = o.start || 0;
      for (let i = 0; i < n; i++) {
        const a = a0 + to * i / n, b = a0 + to * (i + 1) / n;
        this.lit(cx + r * Math.cos(a), cy + r * Math.sin(a), cx + r * Math.cos(b), cy + r * Math.sin(b), o.w || 1, o);
      }
      return this;
    }
    square(x, y, w, h, o = NONE) {
      const x1 = x + w, y1 = y + h;
      this.lit(x, y, x1, y, o.w || 0.7, o);
      this.lit(x1, y, x1, y1, o.w || 0.7, o);
      this.lit(x1, y1, x, y1, o.w || 0.7, o);
      this.lit(x, y1, x, y, o.w || 0.7, o);
      if (o.fill) {
        const gap = o.gap || 4, m = Math.max(1, Math.floor(Math.abs(w) / gap));
        for (let i = 1; i < m; i++) this.mark(x + w * i / m, y, x + w * i / m, y1, 0.6, o.fill, o.fill * 0.25, 0, TONE[o.tone] || 0, o.d || 0);
      }
      return this;
    }
    halo(x, y, r, o = NONE) { return this.mark(x, y, x, y, r, 0, o.glow === undefined ? 1 : o.glow, 0, TONE[o.tone] || 0, 0); }
    grid(o) {
      const b = o.box || this.box, k = o.k === undefined ? 0.07 : o.k;
      for (const x of o.x || []) this.mark(x, b.y, x, b.y + b.h, 0.5, k, 0, 0, TONE[o.tone] || 0, 0);
      for (const y of o.y || []) this.mark(b.x, y, b.x + b.w, y, 0.5, k, 0, 0, TONE[o.tone] || 0, 0);
      return this;
    }
    density(v, o) {
      const n = o.n || 160, d = density(v, o.lo, o.hi, n, o.bw), top = o.top || Math.max(...d),
        X = o.X || ((q) => this.box.x + (q - o.lo) / (o.hi - o.lo) * this.box.w), base = o.base === undefined ? this.box.y + this.box.h : o.base,
        h = o.h || this.box.h, pts = Array.from(d, (q, i) => [X(o.lo + (o.hi - o.lo) * i / n), base - q / top * h]);
      if (o.area !== false) this.area(pts, base, o);
      return this.path(pts, o);
    }
    label(id, x, y, text, o = NONE) {
      if (text !== null && text !== undefined && text !== "") this.tags.push({ id: String(id), x, y, text: String(text), o }); return this;
    }
  }

  function plan(old, fin) {
    const claims = new Map(), mates = new Map(), orphans = [], want = [], pool = [];
    for (const g of fin.groups.values()) if (g.from !== null) {
      const src = typeof g.from === "string" ? g.from : g.name; if (old.groups.has(src)) claims.set(src, g);
    }
    const lit = (i) => old.f[i * F + 5] + old.f[i * F + 6] > 1e-3, mid = (f, i) => f[i * F] + f[i * F + 2];
    for (const [name, at] of old.groups) if (!claims.has(name)) for (const i of at) if (lit(i)) pool.push(i);
    for (const g of fin.groups.values()) {
      const size = g.at.length, m = { at: new Int32Array(size).fill(-1), k: new Float32Array(size).fill(1) };
      mates.set(g.id, m);
      if (g.from === null || !size) continue;
      const src = typeof g.from === "string" ? g.from : g.name, L = old.groups.get(src);
      if (!L) { for (let q = 0; q < size; q++) want.push([g, q]); continue; }
      const same = src === g.name, stays = !same && fin.groups.has(src);
      if (same) for (let q = 0; q < size; q++) { m.at[q] = L[q % L.length]; if (q >= L.length) m.k[q] = 0; }
      else for (let q = 0; q < size; q++) { m.at[q] = L[Math.floor((q + 0.5) * L.length / size)]; m.k[q] = stays ? 0 : Math.min(1, L.length / size); }
      if (same) for (let q = size; q < L.length; q++) orphans.push([L[q], null, -1]);
      else if (!stays && L.length > size) {
        const hit = new Set(m.at); L.forEach((i, q) => { if (!hit.has(i)) orphans.push([i, g, Math.floor(q * size / L.length)]); });
      }
    }
    pool.sort((a, b) => mid(old.f, a) - mid(old.f, b) || a - b);
    if (want.length && pool.length) {
      want.sort((a, b) => mid(fin.f, a[0].at[a[1]]) - mid(fin.f, b[0].at[b[1]]));
      const hit = new Set();
      want.forEach(([g, q], w) => {
        const i = pool[Math.floor((w + 0.5) * pool.length / want.length)], m = mates.get(g.id);
        m.at[q] = i;
        m.k[q] = Math.min(1, pool.length / want.length);
        hit.add(i);
      });
      pool.forEach((i, w) => { if (!hit.has(i)) { const [g, q] = want[Math.floor(w * want.length / pool.length)]; orphans.push([i, g, q]); } });
    } else for (const i of pool) orphans.push([i, null, -1]);
    return { old, mates, orphans };
  }

  const TAIL = 30, TAIL_S = 0.5, ME = idOf("me"), OFF = idOf("~");

  class Air extends Buf {
    constructor() { super(2048); this.last = new Float32Array(4096); this.lastKey = new Uint32Array(2048); this.lastN = 0; this.tail = []; }
    slot(f, j, tone, i) {
      f[j + 8] = tone;
      f[j + 9] = 0;
      const q = i < this.lastN && this.lastKey[i] === this.key[i];
      f[j + 10] = q ? this.last[2 * i] : f[j];
      f[j + 11] = q ? this.last[2 * i + 1] : f[j + 1];
    }
    take(pen, hand, s, dur, now) {
      const f0 = pen.f, box = pen.box;
      this.need(pen.n + (hand ? hand.orphans.length : 0) + TAIL);
      const f = this.f, old = hand && hand.old ? hand.old.f : null;
      let live = false, i = 0;
      for (const g of pen.groups.values()) {
        const m = hand ? hand.mates.get(g.id) : null;
        for (let q = 0; q < g.at.length; q++, i++) {
          const a = g.at[q] * F, j = i * F;
          this.key[i] = g.id * ROOM + q;
          let p = 1, mate = -1, share = 1;
          if (hand) {
            const lag = f0[a + 9] + (g.lag ? g.lag * (g.by === "x" ? clamp((f0[a] - box.x) / box.w, 0, 1) : g.by === "y" ? clamp((f0[a + 1] - box.y) / box.h, 0, 1) : g.by === "i" ? q / g.at.length : scatter(q)) : 0);
            p = ease((s - lag) / dur);
            if (p < 1) live = true;
            if (m && q < m.at.length) { mate = m.at[q]; share = m.k[q]; }
          }
          for (let k = 0; k < 8; k++) f[j + k] = f0[a + k];
          let tone = f0[a + 8] * 10, blend = 0;
          if (p < 1 && mate >= 0) {
            const b = mate * F, bend = g.curl * (scatter(q * 7 + 3) * 2 - 1) * Math.sin(Math.PI * p),
              dx = (f[j] + f[j + 2] - old[b] - old[b + 2]) / 2, dy = (f[j + 1] + f[j + 3] - old[b + 1] - old[b + 3]) / 2;
            for (let k = 0; k < 8; k++) {
              const from = k === 5 || k === 6 ? old[b + k] * share : old[b + k]; f[j + k] = from + (f[j + k] - from) * p;
            }
            f[j] -= dy * bend; f[j + 2] -= dy * bend; f[j + 1] += dx * bend; f[j + 3] += dx * bend;
            const was = old[b + 9] > 0.5 ? (old[b + 8] / 9) | 0 : old[b + 8] % 9;
            if (was !== f0[a + 8]) { tone = was + 9 * f0[a + 8]; blend = p; }
          } else if (p < 1) { f[j + 5] *= p; f[j + 6] *= p; }
          this.slot(f, j, tone, i);
          f[j + 9] = blend;
          if (g.id === ME && q === 0) this.trail(f[j], f[j + 1], now, f[j + 4], hand && mate < 0 ? p : 1);
        }
      }
      if (hand && live) for (let o = 0; o < hand.orphans.length; o++) {
        const [from, g, q] = hand.orphans[o], b = from * F, j = i * F, p = ease(s / (g ? dur : dur * 0.6));
        if (p >= 1) continue;
        this.key[i] = OFF * ROOM + (o & 65535);
        for (let k = 0; k < 8; k++) f[j + k] = old[b + k];
        const now2 = g ? pen.groups.get(g.name) : null, at = now2 && q < now2.at.length ? now2.at[q] * F : -1;
        if (at >= 0) for (let k = 0; k < 5; k++) f[j + k] += (f0[at + k] - f[j + k]) * p;
        f[j + 5] *= 1 - p; f[j + 6] *= 1 - p;
        this.slot(f, j, old[b + 9] > 0.5 ? ((old[b + 8] / 9) | 0) * 10 : (old[b + 8] % 9) * 10, i);
        i++;
      }
      this.n = i;
      if (this.comet(now)) live = true;
      if (this.last.length < this.n * 2) { this.last = new Float32Array(this.cap * 2); this.lastKey = new Uint32Array(this.cap); }
      for (let k = 0; k < this.n; k++) { this.last[2 * k] = f[k * F]; this.last[2 * k + 1] = f[k * F + 1]; this.lastKey[k] = this.key[k]; }
      this.lastN = this.n;
      return live;
    }
    trail(x, y, now, r, k) {
      const t = this.tail, e = t[t.length - 1];
      if (e && now < e[2]) t.length = 0;
      if (!e || Math.hypot(e[0] - x, e[1] - y) > 1.2) t.push([x, y, now, r * k]);
      while (t.length > TAIL || (t.length && now - t[0][2] > TAIL_S * 1000)) t.shift();
    }
    comet(now) {
      const t = this.tail, f = this.f;
      if (t.length < 2) return false;
      for (let i = 0; i < t.length - 1; i++) {
        const [x0, y0, at, r] = t[i], [x1, y1] = t[i + 1], a = clamp(1 - (now - at) / (TAIL_S * 1000), 0, 1), j = this.n * F;
        this.key[this.n] = OFF * ROOM + 40000 + i;
        f[j] = x0;
        f[j + 1] = y0;
        f[j + 2] = x1;
        f[j + 3] = y1;
        f[j + 4] = Math.max(0.4, r * 0.62 * a);
        f[j + 5] = 1.7 * a * a;
        f[j + 6] = 0.7 * a * a;
        f[j + 7] = 0.6 * a;
        this.slot(f, j, 0, this.n);
        this.n++;
      }
      return true;
    }
    keep() {
      const groups = new Map();
      for (let i = 0; i < this.n; i++) {
        const g = Math.floor(this.key[i] / ROOM);
        if (g === OFF) continue;
        const name = names[g];
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(i);
      }
      return { f: this.f.slice(0, this.n * F), n: this.n, groups };
    }
    clear() { this.lastN = 0; this.tail.length = 0; }
  }

  function settle(film, pic, data, ms, own) {
    const s = Object.assign({}, data, pic.start);
    if (pic.drive) for (const k of Object.keys(pic.drive)) s[k] = along(pic.drive[k], ms);
    if (own) Object.assign(s, own);
    s.held = !!own;
    if (pic.at) pic.at(s);
    return s;
  }

  const STROKE = { start: 138, length: 45, tall: 18, turns: [[222, 9.4, 4.6], [-184, 20.4, 1.55], [220, 33, 6]] };
  function letter(n = 260) {
    const X = [0], Y = [0], ds = STROKE.length / n, rad = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      let a = STROKE.start;
      for (const [by, at, wide] of STROKE.turns) a += by * cdf(((i + 0.5) * ds - at) / wide);
      X.push(X[i] + ds * Math.cos(a * rad));
      Y.push(Y[i] - ds * Math.sin(a * rad));
    }
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), k = STROKE.tall / (y1 - y0);
    return X.map((x, i) => [(x - (x0 + x1) / 2) * k, (Y[i] - (y0 + y1) / 2) * k]);
  }
  let mark = null;
  const END = Object.freeze({
    id: "end", kind: "End", enter: 1700, hold: Infinity,
    draw(p, s, box) {
      if (!mark) mark = letter();
      const k = Math.min(box.W * 0.62, box.H * 0.38, 420) / 24, cx = box.W / 2, cy = box.H * (box.phone ? 0.38 : 0.36),
        pts = mark.map(([x, y]) => [cx + x * k, cy + y * k]), e = pts[pts.length - 1], w = Math.max(1.6, k * 0.26), r = Math.max(2.4, k * 0.42);
      p.as("letter", { lag: 0.5, curl: 0.5 }).path(pts, { w, core: 1.9, glow: Math.min(0.9, 2.2 / (w * p.z)), heat: 0.8 });
      p.me(e[0], e[1], { r, glow: Math.min(2.4, 60 / (r * p.z) ** 2) });
    },
  });

  const MATH = Object.freeze({ mean, variance, sd, sorted, quantile, line, solve, fit, pdf, cdf, tail, tIn, tOut, chi2, width, density, pile, smooth });
  const KIT = Object.freeze({ TONES, TONE, clamp, mix, ease, along, scatter, rng, math: MATH, eye, fixed, signed, pct });

  const IDEAS = Object.freeze([["foundations", "statistical-foundations-simulation-asymptotics", "Foundations"], ["ols", "ordinary-least-squares", "Ordinary least squares"], ["iv2sls", "instrumental-variables-2sls", "Instrumental variables"], ["did", "difference-in-differences", "Difference in differences"], ["design", "experiments-discontinuities-synthetic-control", "Experiments"], ["causalml", "causal-machine-learning", "Causal machine learning"], ["panel", "panel-fixed-random-effects", "Panel data"], ["logit", "logit-probit", "Logit and probit"], ["gmm", "generalized-method-of-moments", "Method of moments"], ["mle", "maximum-likelihood-numerical-econometrics", "Maximum likelihood"], ["bayes", "bayesian-econometrics", "Bayesian econometrics"], ["forecast", "univariate-time-series-forecasting", "Forecasting"], ["var", "vector-autoregression", "Vector autoregression"], ["coint", "cointegration-vecm-state-space", "Cointegration"], ["financial", "financial-econometrics-risk-factor-models", "Financial econometrics"], ["implied", "option-implied-information", "What option prices know"]].map(([id, slug, title]) => Object.freeze({ id, slug, title, href: "/lab/" + slug + "/" })));

  const EMPTY = { f: new Float32Array(0), n: 0, groups: new Map() };
  const dataOf = (film) => { if (!film.data) film.data = Object.freeze(film.make ? film.make(KIT) : {}); return film.data; };
  const listOf = (film) => film.list || (film.list = [...film.pictures, film.closing || END]);

  class Run {
    constructor(film) {
      this.film = film; this.pen = new Pen(); this.air = new Air(); this.i = -1; this.own = null; this.back = null; this.hand = null; this.s = null;
    }
    get T() { return this.pic.hold === undefined ? 8000 : this.pic.hold; }
    get enter() { return this.pic.enter === undefined ? 1200 : this.pic.enter; }
    finish(i, box, own) {
      const pic = listOf(this.film)[i], p = new Pen(), s = settle(this.film, pic, dataOf(this.film), pic.hold === undefined ? 8000 : pic.hold, own);
      p.start(box);
      pic.draw(p, s, box);
      return { pen: p, s };
    }
    open(i, box, how) {
      const old = how === "fly" && this.i >= 0 ? this.air.keep() : EMPTY;
      this.pic = listOf(this.film)[i]; this.i = i; this.box = box; this.own = null; this.back = null;
      this.until = this.pic.drive ? Math.max(...Object.values(this.pic.drive).map((f) => f[f.length - 1][0])) : 0;
      this.hand = how === "cut" ? null : plan(old, this.finish(i, box, null).pen);
      if (how !== "fly") this.air.clear();
    }
    frame(ms, now, story = ms) {
      this.s = settle(this.film, this.pic, dataOf(this.film), story, this.own);
      this.pen.start(this.box);
      this.pic.draw(this.pen, this.s, this.box);
      const live = this.air.take(this.pen, this.hand, ms / 1000, this.enter / 1000, now);
      if (this.hand && !live && ms >= this.enter) this.hand = null;
      return live || story < this.until;
    }
    hold(v) {
      const t = this.pic.touch, next = typeof v === "object" ? v : { [t.key]: v };
      this.own = Object.assign({}, this.own);
      for (const k of Object.keys(next)) {
        const lim = t.limits ? t.limits[k] : [t.min, t.max]; this.own[k] = lim ? clamp(next[k], lim[0], lim[1]) : next[k];
      }
      this.back = null;
    }
    free(ms) {
      if (!this.own) return;
      const story = settle(this.film, this.pic, dataOf(this.film), ms, null);
      this.back = Object.keys(this.own).map((k) => [k, story[k], 0]);
    }
    spring(dt) {
      if (!this.back || !this.own) return false;
      const n = Math.max(1, Math.round(dt / 4)), step = Math.max(0.001, dt / 1000 / n);
      let quiet = true;
      for (const b of this.back) {
        const lim = this.pic.touch.limits ? this.pic.touch.limits[b[0]] : [this.pic.touch.min, this.pic.touch.max], span = lim ? lim[1] - lim[0] : 1;
        let x = this.own[b[0]] - b[1], v = b[2];
        for (let i = 0; i < n; i++) { v += (-190 * x - 15 * v) * step; x += v * step; }
        this.own[b[0]] = b[1] + x; b[2] = v;
        if (Math.abs(x) > span * 4e-4 || Math.abs(v) > span * 4e-3) quiet = false;
      }
      if (quiet) { this.own = null; this.back = null; }
      return true;
    }
  }

  if (typeof document === "undefined") {
    globalThis.__LightTest = Object.freeze({ ...KIT, F, ROOM, Pen, Air, plan, settle, STROKE, letter, END, Run, IDEAS, KIT });
    return;
  }

  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
  const SRC = document.currentScript?.src || new URL("/assets/js/light.js", location.href).href;
  const beside = (path) => { const u = new URL(path, SRC); u.search = new URL(SRC).search; return u.href; };
  const LAMP = 15, REACH = 4.4, CELL = 3, MAX_PX = 5.2e6, FIRM = Object.freeze({ passive: false });
  let accepted = false;

  const h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue; if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...kids.filter((c) => c !== null && c !== undefined));
    return el;
  };
  const draws = (d, fill) => {
    const NS = "http://www.w3.org/2000/svg", g = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    for (const [k, v] of Object.entries({ viewBox: "0 0 18 18", width: 18, height: 18, "aria-hidden": "true", focusable: "false" })) g.setAttribute(k, v);
    for (const [k, v] of Object.entries({ d, fill: fill ? "currentColor" : "none", stroke: fill ? "none" : "currentColor", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" })) p.setAttribute(k, v);
    g.append(p);
    return g;
  };

  const INKS = { white: ["--white", "--label-1"], ice: ["--ice"], up: ["--up"], down: ["--down"], amber: ["--warn"], flat: ["--label-3"], violet: ["--s-purple"], teal: ["--s-teal"] };
  const HOTS = { white: "--white-hot", ice: "--ice-hot", up: "--up-hot", down: "--down-hot", amber: "--amber-hot", flat: "--label-2" };
  const SPARE = { white: "#dfe6f5", ice: "#8dbbff", up: "#3ddc9a", down: "#ff6f66", amber: "#ffb35a", flat: "#7d8290", violet: "#b9a3ff", teal: "#63d3d6" };
  const toLinear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  let probe = null;
  function inkOf(css) {
    if (!probe) { const c = document.createElement("canvas"); c.width = c.height = 1; probe = c.getContext("2d", { willReadFrequently: true }); }
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = css; probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data, a = d[3] / 255;
    return [d[0], d[1], d[2]].map((v) => toLinear(v) * a);
  }

  const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\n";
  const VERT = HEAD + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aL; layout(location=2) in vec4 aT;
uniform vec4 uS; uniform vec4 uT; uniform vec3 uInk[8]; uniform vec3 uHot[8];
out vec2 vD; flat out vec4 vG; flat out vec3 vC;
void main() {
  vec2 a = aP.xy, b = aP.zw;
  float len = distance(a, b), hw = max(aL.x, uS.z), power = aL.x / hw;
  if (len < 6.0 && uT.x > 0.5) {
    vec2 v = a - aT.zw; float s = length(v), full = len + 2.0 * hw;
    if (s > 0.6 && s < 400.0) { a -= v; power *= full / (full + s); len = distance(a, b); }
  }
  vec2 u = len > 1e-3 ? (b - a) / len : vec2(1.0, 0.0), w = vec2(-u.y, u.x);
  int c = int(aT.x + 0.5), ta = c % 9, tb = c / 9;
  vec3 ink = mix(uInk[ta], uInk[tb], aT.y), hot = mix(uHot[ta], uHot[tb], aT.y);
  float halo = uT.y, e = halo > 0.5 ? aL.z * power : aL.y * power;
  float reach = halo > 0.5 ? uS.w : hw + (aL.z > 0.02 ? 7.0 : 1.2);
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float along = (k.x + 1.0) * 0.5 * len + k.x * reach, across = k.y * reach;
  vD = vec2(along, across);
  vG = vec4(len, hw, e, aL.z * power);
  vC = halo > 0.5 ? ink : mix(ink, hot, clamp(aL.w, 0.0, 1.0));
  vec2 pos = a + u * along + w * across;
  if (halo > 0.5 ? e < 0.004 : e + aL.z < 1e-3) pos = vec2(-1e4);
  gl_Position = vec4(pos / uS.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
  const LAW = `
float lamp(float along, float across, float len, float h) {
  float a2 = 1.0 + across * across / (h * h), s1 = along / h, s0 = (along - len) / h;
  return (s1 / sqrt(a2 + s1 * s1) - s0 / sqrt(a2 + s0 * s0)) / a2;
}`;
  const CORE = HEAD + `
in vec2 vD; flat in vec4 vG; flat in vec3 vC; uniform vec4 uS; out vec4 o;` + LAW + `
void main() {
  float len = vG.x, hw = vG.y, aa = uS.z, d = abs(vD.y);
  float butt = clamp((hw + aa - d) / (2.0 * aa), 0.0, 1.0) * clamp((vD.x + aa) / (2.0 * aa), 0.0, 1.0) * clamp((len - vD.x + aa) / (2.0 * aa), 0.0, 1.0);
  float far = length(vec2(max(max(-vD.x, vD.x - len), 0.0), vD.y)), disc = clamp((hw + aa - far) / (2.0 * aa), 0.0, 1.0);
  float body = mix(disc, butt, smoothstep(0.0, 0.03, len / hw));
  float ext = max(0.0, hw - 0.5 * len), near = vG.w > 0.02 ? 0.06 * lamp(vD.x + ext, vD.y, len + 2.0 * ext, 2.2 + hw) * smoothstep(hw + 7.0, hw + 3.0, far) : 0.0;
  o = vec4(1.0 - exp(-(vC * vG.z * body + vC * vG.w * near)), 1.0);
}`;
  const HALO = HEAD + `
in vec2 vD; flat in vec4 vG; flat in vec3 vC; uniform vec4 uS; out vec4 o;` + LAW + `
void main() {
  float hw = vG.y, ext = max(0.0, hw - 0.5 * vG.x), r = length(vec2(max(max(-vD.x, vD.x - vG.x), 0.0), vD.y));
  float e = vG.z * hw * lamp(vD.x + ext, vD.y, vG.x + 2.0 * ext, uS.w / ${REACH}) * smoothstep(uS.w, uS.w * 0.55, r);
  o = vec4(vC * e * 0.05, 1.0);
}`;
  const FULL = HEAD + `
out vec2 vU;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vU = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const BLEND = HEAD + `
in vec2 vU; uniform sampler2D uCore; uniform sampler2D uGlow; uniform vec3 uVoid; uniform vec4 uRoom; out vec4 o;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 glow(vec2 u) {
  vec2 s = vec2(textureSize(uGlow, 0)), x = u * s - 0.5, f = fract(x), i = floor(x) + 0.5;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 1.0 + w1 / g0) / s, h1 = (i + 1.0 + w3 / g1) / s;
  return (texture(uGlow, h0).rgb * g0.x + texture(uGlow, vec2(h1.x, h0.y)).rgb * g1.x) * g0.y + (texture(uGlow, vec2(h0.x, h1.y)).rgb * g0.x + texture(uGlow, h1).rgb * g1.x) * g1.y;
}
void main() {
  vec2 d = (vU - uRoom.xy) * vec2(uRoom.z, 1.0);
  bool bare = uRoom.w < 0.0;
  vec2 q = min(vU, 1.0 - vU);
  float soft = bare ? smoothstep(0.0, 0.1, q.x) * smoothstep(0.0, 0.1, q.y) : smoothstep(0.0, 22.0 / (float(textureSize(uGlow, 0).x) * ${CELL}.0), q.x), edge = bare ? smoothstep(0.0, 0.02, min(q.x, q.y)) : 1.0;
  vec3 wall = bare ? vec3(0.0) : uVoid * (0.55 + 1.5 * pow(1.0 + dot(d, d) / 0.32, -1.5) * uRoom.w);
  vec3 c = 1.0 - (1.0 - texture(uCore, vU).rgb * edge) * exp(-glow(vU) * soft - wall);
  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  o = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0 * step(1e-5, c.r + c.g + c.b), 1.0);
}`;

  function lens(canvas, o = {}) {
    let gl = null, R = null, W = 0, H = 0, scale = 1, cap = 0, ink = [], hot = [], dark = [0, 0, 0], ended = false, drawn = 0;
    const room = [0.5, 0.45, o.ground === false ? -1 : 1];

    function program(v, f) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const x = gl.createShader(type);
        gl.shaderSource(x, src); gl.compileShader(x);
        if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x) || "shader");
        gl.attachShader(p, x);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || "link");
      const at = (n) => gl.getUniformLocation(p, n);
      return { p, s: at("uS"), t: at("uT"), ink: at("uInk"), hot: at("uHot"), core: at("uCore"), glow: at("uGlow"), dark: at("uVoid"), room: at("uRoom") };
    }

    function boot() {
      gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: accepted, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !accepted });
      if (!gl) return false;
      try {
        const core = program(VERT, CORE), halo = program(VERT, HALO), blend = program(FULL, BLEND);
        const deep = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")), vao = gl.createVertexArray(),
          buf = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        for (let i = 0; i < 3; i++) {
          gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, i * 16); gl.vertexAttribDivisor(i, 1);
        }
        gl.bindVertexArray(null);
        R = { core, halo, blend, deep, vao, buf, bare: gl.createVertexArray(), a: null, b: null };
      } catch (e) { R = null; gl = null; if (o.fault) o.fault(String(e && e.message)); return false; }
      return true;
    }

    function target(w, hh, format) {
      const tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, hh);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fb, w, h: hh, ok };
    }
    const drop = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } };

    function inks() {
      const at = getComputedStyle(canvas.isConnected ? canvas : document.body), read = (n) => at.getPropertyValue(n).trim();
      ink = TONES.map((t) => inkOf(INKS[t].map(read).find(Boolean) || SPARE[t]));
      hot = TONES.map((t, i) => { const v = HOTS[t] ? read(HOTS[t]) : ""; return v ? inkOf(v) : ink[i].map((q) => q + (1 - q) * 0.6); });
      dark = inkOf(read("--lx-void") || "#07080b");
    }

    function resize(w, hh, dpr) {
      w = Math.max(1, w); hh = Math.max(1, hh);
      const s = Math.min(dpr || 1, 3, Math.sqrt(MAX_PX / (w * hh))), cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(hh * s));
      if (w === W && hh === H && canvas.width === cw && canvas.height === ch && ink.length) return;
      W = w; H = hh; scale = s;
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      inks();
      if (!R) return;
      drop(R.a); drop(R.b);
      R.a = target(cw, ch, gl.SRGB8_ALPHA8);
      const gw = Math.max(4, Math.ceil(W / CELL)), gh = Math.max(4, Math.ceil(H / CELL));
      R.b = R.deep ? target(gw, gh, gl.RGBA16F) : null;
      if (!R.b || !R.b.ok) { drop(R.b); R.b = target(gw, gh, gl.SRGB8_ALPHA8); }
    }

    function pass(prog, to, n, moving, halo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
      gl.viewport(0, 0, to.w, to.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog.p);
      gl.uniform4f(prog.s, W, H, 0.5 / scale, REACH * lampOf(W));
      gl.uniform4f(prog.t, moving ? 1 : 0, halo ? 1 : 0, 0, 0);
      gl.uniform3fv(prog.ink, ink.flat());
      gl.uniform3fv(prog.hot, hot.flat());
      gl.bindVertexArray(R.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }

    function draw(air, moving) {
      drawn += 1;
      if (!R) return plain(air);
      if (ended || gl.isContextLost()) return false;
      gl.bindBuffer(gl.ARRAY_BUFFER, R.buf);
      if (cap < air.cap) { cap = air.cap; gl.bufferData(gl.ARRAY_BUFFER, cap * F * 4, gl.DYNAMIC_DRAW); }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, air.f, 0, air.n * F);
      gl.enable(gl.BLEND);
      if (R.b.ok && R.deep) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      pass(R.halo, R.b, air.n, moving, true);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      pass(R.core, R.a, air.n, moving, false);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(R.blend.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.a.tex); gl.uniform1i(R.blend.core, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.b.tex); gl.uniform1i(R.blend.glow, 1);
      gl.uniform3f(R.blend.dark, dark[0], dark[1], dark[2]);
      gl.uniform4f(R.blend.room, room[0], room[1], W / H, room[2]);
      gl.bindVertexArray(R.bare);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }

    function plain(air) {
      const g = canvas.getContext("2d");
      if (!g) return false;
      sketch(g, air, [W, H, scale], ink, hot, { room, dark });
      return true;
    }

    const live = boot();
    const lost = (e) => { e.preventDefault(); R = null; if (o.lost) o.lost(); };
    if (live) canvas.addEventListener("webglcontextlost", lost);
    return Object.freeze({
      canvas, live, room, resize, inks, draw,
      size: () => [W, H, scale],
      frames: () => drawn,
      end() {
        if (ended) return;
        ended = true;
        canvas.removeEventListener("webglcontextlost", lost);
        if (gl) { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); }
        R = null;
      },
    });
  }

  const lampOf = (W) => LAMP * (W > 1600 ? Math.min(1.6, W / 1600) : W < 700 ? 0.9 : 1);
  const toCode = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const steps = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function toneOf(f, j, ink) {
    const a = ink[f[j + 8] % 9], b = ink[(f[j + 8] / 9) | 0], q = f[j + 9];
    return q < 0.01 ? a : a.map((v, k) => mix(v, b[k], q));
  }

  const GRAIN = 4;
  function haze(air, W, H, ink, wall) {
    const w = Math.ceil(W / GRAIN), hh = Math.ceil(H / GRAIN), sum = new Float32Array(w * hh * 3), f = air.f, h0 = lampOf(W), far = REACH * h0,
      bare = !wall || wall.room[2] < 0;
    for (let i = 0; i < air.n; i++) {
      const j = i * F, hw = f[j + 4];
      if (f[j + 6] < 0.004) continue;
      const ax = f[j], ay = f[j + 1], bx = f[j + 2], by = f[j + 3], len = Math.hypot(bx - ax, by - ay), ux = len > 1e-3 ? (bx - ax) / len : 1,
        uy = len > 1e-3 ? (by - ay) / len : 0,
        ext = Math.max(0, hw - len / 2), c = toneOf(f, j, ink), e = 0.05 * f[j + 6] * hw,
        x0 = Math.max(0, Math.floor((Math.min(ax, bx) - far) / GRAIN)), x1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + far) / GRAIN)),
        y0 = Math.max(0, Math.floor((Math.min(ay, by) - far) / GRAIN)), y1 = Math.min(hh - 1, Math.ceil((Math.max(ay, by) + far) / GRAIN));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5) * GRAIN - ax, dy = (y + 0.5) * GRAIN - ay, along = dx * ux + dy * uy, off = dy * ux - dx * uy,
          past = Math.max(-along, along - len, 0), r = Math.sqrt(past * past + off * off);
        if (r >= far) continue;
        const a2 = 1 + off * off / (h0 * h0), s1 = (along + ext) / h0, s0 = (along - ext - len) / h0,
          v = e * (s1 / Math.sqrt(a2 + s1 * s1) - s0 / Math.sqrt(a2 + s0 * s0)) / a2 * steps(far, far * 0.55, r), k = 3 * (y * w + x);
        sum[k] += v * c[0]; sum[k + 1] += v * c[1]; sum[k + 2] += v * c[2];
      }
    }
    const cv = document.createElement("canvas"), g = cv.getContext("2d"), px = g.createImageData(w, hh);
    cv.width = w; cv.height = hh;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, v = (y + 0.5) / hh, qx = Math.min(u, 1 - u), qy = Math.min(v, 1 - v), k = y * w + x,
        grain = (52.9829189 * ((x * 0.06711056 + y * 0.00583715) % 1)) % 1 - 0.5,
        soft = !wall ? 1 : bare ? steps(0, 0.1, qx) * steps(0, 0.1, qy) : steps(0, 22, qx * W),
        lit = bare ? 0 : 0.55 + 1.5 * (1 + (((u - wall.room[0]) * W / H) ** 2 + (1 - v - wall.room[1]) ** 2) / 0.32) ** -1.5 * wall.room[2];
      for (let q = 0; q < 3; q++) {
        const c = toCode(1 - Math.exp(-sum[3 * k + q] * soft - (bare ? 0 : wall.dark[q] * lit))); px.data[4 * k + q] = c > 0.02 ? c + grain : 0;
      }
      px.data[4 * k + 3] = 255;
    }
    g.putImageData(px, 0, 0);
    return cv;
  }

  function sketch(g, air, [W, H, scale], ink, hot, wall) {
    const f = air.f;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.globalCompositeOperation = wall ? "copy" : "screen";
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(haze(air, W, H, ink, wall), 0, 0, W, H);
    g.globalCompositeOperation = "screen";
    for (let i = 0; i < air.n; i++) {
      const j = i * F, core = f[j + 5], glow = f[j + 6], heat = f[j + 7], a = toneOf(f, j, ink), b = toneOf(f, j, hot),
        dot = Math.hypot(f[j + 2] - f[j], f[j + 3] - f[j + 1]) < 0.5;
      if (core + glow < 1e-3) continue;
      g.lineCap = dot ? "round" : "butt";
      for (const [wide, k] of glow > 0.02 ? [[5, 0.05 * glow], [2.2, 0.07 * glow], [0, core]] : [[0, core < 0.3 ? core * 0.55 : core]]) {
        g.strokeStyle = "rgb(" + a.map((v, q) => Math.round(toCode(1 - Math.exp(-k * mix(v, b[q], heat))))).join(",") + ")";
        g.lineWidth = Math.max(2 * f[j + 4] + wide, 0.8 / scale);
        g.beginPath(); g.moveTo(f[j], f[j + 1]); g.lineTo(f[j + 2] + (dot ? 0.01 : 0), f[j + 3]); g.stroke();
      }
    }
    g.globalCompositeOperation = "source-over";
  }

  let shared = null;
  const dark = () => shared || (shared = lens(document.createElement("canvas"), { ground: false }));
  function still(cv, w, hh, dpr, air, moving) {
    const d = dark(), g = cv.getContext("2d");
    if (!g) return;
    d.resize(w, hh, dpr);
    const [, , scale] = d.size(), cw = Math.round(w * scale), ch = Math.round(hh * scale);
    if (cv.width !== cw) cv.width = cw;
    if (cv.height !== ch) cv.height = ch;
    d.draw(air, moving);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "copy";
    g.drawImage(d.canvas, 0, 0);
    g.globalCompositeOperation = "source-over";
  }

  const boxOf = (W, H) => {
    const phone = W < 700; return { x: 0, y: 0, w: W, h: H, W, H, foot: H, phone, small: phone, unit: phone ? 3.4 : W > 2000 ? 6 : 4.6, bare: false };
  };

  function pen(ctx, box) {
    if (ctx instanceof Pen) return ctx;
    const p = new Pen(), air = new Air(), at = getComputedStyle(ctx.canvas && ctx.canvas.isConnected ? ctx.canvas : document.body),
      read = (n) => at.getPropertyValue(n).trim();
    const ink = TONES.map((t) => inkOf(INKS[t].map(read).find(Boolean) || SPARE[t])), hot = TONES.map((t, i) => {
      const v = HOTS[t] ? read(HOTS[t]) : ""; return v ? inkOf(v) : ink[i];
    });
    p.start(box);
    p.done = () => {
      air.take(p, null, 0, 1, 0);
      const m = ctx.getTransform();
      sketch(ctx, air, [box.W, box.H, m.a || 1], ink, hot, null);
      ctx.setTransform(m);
      p.start(box);
      return p;
    };
    return p;
  }

  function stage(canvas, o) {
    const eyeOf = lens(canvas, { ground: o.ground, lost: () => { if (o.lost) o.lost(); } }), p = new Pen(), air = new Air();
    let box = boxOf(1, 1), raf = 0, t = 0, last = 0, seen = true, awake = true, ended = false;
    const words = o.labels ? new Words(o.labels) : null;
    const paint = (at, moving, f = o.draw) => {
      p.start(box);
      const go = f(p, at, box);
      air.take(p, null, 0, 1, at * 1000);
      eyeOf.draw(air, moving);
      if (words) words.put(p.tags, box, 0);
      return go;
    };
    const calm = () => REDUCED.matches;
    const quiet = () => {
      if (ended) return; if (typeof o.still === "function") paint(0, false, (a, _, b) => o.still(a, b)); else paint(Infinity, false);
    };
    const tick = (ms) => {
      raf = 0;
      if (ended || !awake || !seen || document.hidden) { last = 0; return; }
      const dt = Math.min(50, ms - (last || ms));
      last = ms; t += dt / 1000;
      if (paint(t, true) === false) { awake = false; last = 0; return; }
      raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (ended) return; if (calm()) { quiet(); return; } awake = true; if (!raf && seen && !document.hidden) raf = requestAnimationFrame(tick);
    };
    const size = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      box = Object.assign(boxOf(Math.round(r.width), Math.round(r.height)), o.box ? o.box(Math.round(r.width), Math.round(r.height)) : null);
      eyeOf.resize(box.W, box.H, window.devicePixelRatio || 1);
      if (calm() || !raf) { if (calm()) quiet(); else { paint(t, false); wake(); } }
    };
    const ro = new ResizeObserver(size), io = new IntersectionObserver((list) => {
      seen = list[list.length - 1].isIntersecting; if (seen && awake) wake();
    });
    const see = () => { if (!document.hidden && awake) wake(); };
    ro.observe(canvas); io.observe(canvas);
    document.addEventListener("visibilitychange", see);
    return Object.freeze({
      get box() { return box; }, get t() { return t; }, live: eyeOf.live, room: eyeOf.room, wake, paint: () => (calm() ? quiet() : paint(t, false)),
      rest() { awake = false; cancelAnimationFrame(raf); raf = 0; last = 0; },
      end() {
        ended = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", see); eyeOf.end();
      },
    });
  }

  class Words {
    constructor(host) { this.host = host; this.held = new Map(); }
    put(tags, box, wait) {
      const seen = new Set();
      for (const { id, x, y, text, o } of tags) {
        if (seen.has(id)) continue;
        seen.add(id);
        let e = this.held.get(id);
        const cls = "fm-tag" + (o.hot ? " is-hot" : "") + (o.fig ? " is-fig" : "") + (o.quiet ? " is-quiet" : "");
        if (!e) {
          e = { el: h("span", { class: cls }), cls, text: null, tone: null, w: 0, h: 0, at: "", k: null };
          this.held.set(id, e);
          this.host.append(e.el);
          const pause = o.wait === undefined ? wait : wait ? o.wait : 0, el = e.el;
          if (pause) { el.style.transitionDelay = pause + "ms"; requestAnimationFrame(() => { if (!el.dataset.gone) el.classList.add("is-on"); }); } else el.classList.add("is-on");
        }
        if (cls !== e.cls) { const on = e.el.classList.contains("is-on"); e.el.className = cls + (on ? " is-on" : ""); e.cls = cls; e.w = 0; }
        if (text !== e.text) { e.el.textContent = e.text = text; e.w = 0; }
        const tone = o.tone || "";
        if (tone !== e.tone) { if (tone) e.el.dataset.tone = tone; else delete e.el.dataset.tone; e.tone = tone; }
        if (!e.w) { e.w = e.el.offsetWidth; e.h = e.el.offsetHeight; }
        const pad = box.small ? 8 : 16,
          left = clamp(x - (o.align === "c" ? e.w / 2 : o.align === "r" ? e.w : 0), pad, Math.max(pad, box.W - pad - e.w)),
          top = y - (o.mid ? e.h / 2 : o.up ? e.h : 0), at = "translate(" + Math.round(left * 4) / 4 + "px," + Math.round(top * 4) / 4 + "px)";
        if (at !== e.at) e.el.style.transform = e.at = at;
        const k = o.k === undefined ? 1 : Math.round(clamp(o.k, 0, 1) * 50) / 50;
        if (k !== e.k) { e.el.style.setProperty("--k", k); e.k = k; }
      }
      for (const [id, e] of this.held) if (!seen.has(id)) {
        this.held.delete(id);
        e.el.dataset.gone = "1";
        e.el.style.transitionDelay = "0ms";
        e.el.classList.remove("is-on");
        setTimeout(() => e.el.remove(), 260);
      }
    }
    clear() { for (const e of this.held.values()) e.el.remove(); this.held.clear(); }
  }

  class Grip {
    constructor(host, run, on) {
      this.run = run; this.on = on; this.live = false; this.at = "";
      this.el = h("div", { class: "fm-grip", role: "slider", tabindex: "0", hidden: true });
      host.append(this.el);
      this.el.addEventListener("pointerdown", (e) => { if (!e.button) { e.stopPropagation(); this.take(e); } });
      this.el.addEventListener("pointermove", (e) => this.move(e));
      for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) this.el.addEventListener(t, (e) => { if (this.live) { e.stopPropagation(); this.drop(t === "pointerup" && !this.moved && e); } });
      this.el.addEventListener("keydown", (e) => this.key(e));
      this.el.addEventListener("click", (e) => e.stopPropagation());
    }
    set(run) {
      this.run = run;
      const t = run.pic && run.pic.touch;
      this.el.hidden = !t;
      this.el.classList.remove("is-on");
      this.at = "";
      if (!t) return;
      this.el.setAttribute("aria-label", t.label);
      const [low, high] = t.limits ? t.limits[t.key] : [t.min, t.max];
      for (const [end, v] of [["min", low], ["max", high], ["now"]]) this.el[v === undefined ? "removeAttribute" : "setAttribute"]("aria-value" + end, v);
      this.now = undefined;
    }
    place(on) {
      const t = this.run.pic.touch;
      if (!t) return;
      const [x, y] = t.at(this.run.s, this.run.box), at = "translate(" + (x - 24).toFixed(1) + "px," + (y - 24).toFixed(1) + "px)";
      if (at !== this.at) this.el.style.transform = this.at = at;
      this.x = x; this.y = y;
      if (on && !this.el.classList.contains("is-on")) this.el.classList.add("is-on");
      const text = t.text(this.run.s);
      if (text !== this.said) { this.el.setAttribute("aria-valuetext", text); this.said = text; }
      if (t.key) {
        const v = this.run.s[t.key];
        if (typeof v === "number" && v !== this.now) { this.el.setAttribute("aria-valuenow", Math.round(v * 1e4) / 1e4); this.now = v; }
      }
    }
    near(e) {
      const t = this.run.pic && this.run.pic.touch;
      if (!t || !this.run.s || !this.el.classList.contains("is-on")) return false;
      const [x, y] = this.spot(e);
      return Math.hypot(x - this.x, y - this.y) < 40 || !!(t.near && t.near(x, y, this.run.s, this.run.box));
    }
    spot(e) { const r = this.el.parentNode.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    take(e) {
      const [x, y] = this.spot(e);
      this.from = e; this.moved = false; this.live = true;
      this.el.dataset.used = "1"; this.el.dataset.live = "1";
      this.off = Math.hypot(x - this.x, y - this.y) < 60 ? [x - this.x, y - this.y] : [0, 0];
      try { this.el.setPointerCapture(e.pointerId); } catch { this.moved = false; }
      this.on("take");
    }
    move(e) {
      if (!this.live || (!this.moved && Math.hypot(e.clientX - this.from.clientX, e.clientY - this.from.clientY) < 6)) return;
      this.moved = true;
      const [x, y] = this.spot(e);
      this.run.hold(this.run.pic.touch.of(x - this.off[0], y - this.off[1], this.run.s, this.run.box));
      this.on("move");
    }
    drop(tap) {
      this.live = false;
      delete this.el.dataset.live;
      if (tap && this.on("tap", tap)) return;
      if (this.run.pic.touch && this.run.pic.touch.back) this.run.free(this.run.pic.hold || 8000);
      this.on("drop");
    }
    key(e) {
      const t = this.run.pic.touch, k = e.key, dx = k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : 0,
        dy = k === "ArrowUp" ? 1 : k === "ArrowDown" ? -1 : 0;
      if (!t || !this.run.s || e.altKey || e.ctrlKey || e.metaKey) return;
      const now = { ...this.run.s, ...this.run.own };
      if (k === "Home" || k === "End") this.run.hold(k === "Home" ? t.min : t.max);
      else if (!dx && !dy) return;
      else if (t.step2 && dy) this.run.hold({ [t.key]: now[t.key], [t.key2]: now[t.key2] + dy * t.step2 });
      else if (t.key2) this.run.hold({ [t.key]: now[t.key] + (dx || dy) * t.step, [t.key2]: now[t.key2] });
      else this.run.hold(now[t.key] + (dx || dy) * t.step);
      e.preventDefault(); e.stopPropagation();
      this.el.dataset.used = "1";
      this.run.air.lastN = 0;
      this.on("key");
    }
  }

  const films = new Map(), coming = new Map();
  function film(id, def) { const f = Object.assign({}, def, { id, data: null, list: null }); films.set(id, f); return f; }
  function load(id) {
    if (films.has(id)) return Promise.resolve(films.get(id));
    if (!coming.has(id)) coming.set(id, new Promise((ok, no) => {
      const el = h("script", { src: beside("films/" + id + ".js") });
      el.addEventListener("load", () => (films.has(id) ? ok(films.get(id)) : no(new Error("film " + id))));
      el.addEventListener("error", () => { coming.delete(id); el.remove(); no(new Error("film " + id)); });
      document.head.append(el);
    }));
    return coming.get(id);
  }
  let dress = null;
  function sheet() {
    if (!dress) dress = document.querySelector("link[data-film]") ? Promise.resolve() : new Promise((ok) => {
      const el = h("link", { rel: "stylesheet", href: beside("../css/film.css"), "data-film": true });
      el.addEventListener("load", ok);
      el.addEventListener("error", ok);
      document.head.append(el);
    });
    return dress;
  }

  const said = (v) => (v && typeof v === "object" ? v : { text: v === null || v === undefined ? "" : String(v), tone: "" });
  const told = (v, s) => (typeof v === "function" ? v(s) : v || "");
  const lineOf = (pic, s) => ({ kind: told(pic.kind, s), figure: said(told(pic.figure, s)), say: told(pic.say, s), note: told(pic.note, s) });

  const icon = { pause: "M6 4.2v9.6M12 4.2v9.6", play: "M6 4l8 5-8 5z", close: "M4.5 4.5l9 9M13.5 4.5l-9 9", text: "M3.5 5h11M3.5 9h11M3.5 13h7" };
  const HOLD_MS = 220, SWIPE = 72, SLIP = 10, GO_ON = "Tap to go on";
  const S = { on: false, el: null };

  function button(cls, name, node, run) {
    const b = h("button", { type: "button", class: "fm-b " + cls, "aria-label": name, title: name }, node);
    b.addEventListener("click", (e) => { e.stopPropagation(); run(); });
    return b;
  }

  function build() {
    const el = {};
    el.cv = h("canvas", { class: "fm-cv", "aria-hidden": "true" });
    el.tags = h("div", { class: "fm-tags", "aria-hidden": "true" });
    el.bars = h("div", { class: "fm-bars", role: "group", "aria-label": "Pictures" });
    el.name = h("p", { class: "fm-name" });
    el.pause = button("is-pause", "Pause", draws(icon.pause), () => toggle());
    el.read = button("is-text", "Read as text", draws(icon.text), () => texts(!S.text));
    el.close = button("is-close", "Close", draws(icon.close), () => close());
    el.eye = h("p", { class: "fm-eye" });
    el.fig = h("p", { class: "fm-fig" });
    el.say = h("p", { class: "fm-line" });
    el.note = h("p", { class: "fm-note" });
    el.words = h("div", { class: "fm-say" }, el.eye, el.fig, el.say, el.note);
    el.hint = h("p", { class: "fm-hint" });
    el.text = h("div", { class: "fm-text" }); el.text.hidden = true;
    el.live = h("p", { class: "fm-sr", role: "status" });
    el.doors = h("div", { class: "fm-doors" });
    el.last = h("div", { class: "fm-last" }, el.doors, button("fm-again", "Play again", h("span", null, "Play again"), () => go(0)));
    el.last.hidden = true;
    el.top = h("div", { class: "fm-top" }, el.bars, h("div", { class: "fm-row" }, el.name, h("div", { class: "fm-ctl" }, el.read, el.pause, el.close)));
    el.dlg = h("dialog", { class: "fm", tabindex: "-1", autofocus: true }, el.cv, el.tags, el.words, el.hint, el.last, el.text, el.top, el.live);
    document.body.append(el.dlg);
    el.dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    el.dlg.addEventListener("keydown", keys);
    for (const [type, f] of [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", cancel]]) el.dlg.addEventListener(type, f);
    for (const type of ["touchmove", "wheel"]) el.dlg.addEventListener(type, (e) => { if (!e.target.closest(".fm-text")) e.preventDefault(); }, FIRM);
    return el;
  }

  function frameUp() {
    const W = S.el.dlg.clientWidth, H = S.el.dlg.clientHeight, low = H < 520, split = low && W > 1.2 * H, phone = W < 700 && !split;
    const mx = phone ? 24 : Math.round(Math.max(split ? 24 : 56, W * 0.055)),
      top = low ? 70 : phone ? (H < 640 ? 68 : 78) : Math.round(Math.max(84, H * 0.1));
    S.c = { W, H, phone, mx, top, split, unit: phone || split ? 3.4 : W > 2000 ? 6 : 4.6 };
    S.el.dlg.style.setProperty("--fm-x", mx + "px");
    S.el.dlg.style.setProperty("--fm-y", top + "px");
    S.lens.resize(W, H, window.devicePixelRatio || 1);
  }

  function placed() {
    const { W, H, phone, mx, top, split, unit } = S.c, r = S.el.words.getBoundingClientRect(), words = S.el.words.hidden ? 0 : r.bottom;
    const least = split ? top : top + (phone ? 150 : Math.round(clamp(H * 0.24, 170, 330))), y = split ? 86 : Math.max(least, words + 18),
      bottom = H - (split ? 40 : phone ? 92 : 104);
    const box = { x: split ? mx + W * 0.34 : mx, y, w: split ? W - 2 * mx - W * 0.34 : W - 2 * mx, h: Math.max(80, bottom - y - 22), foot: bottom, W, H, top, phone, small: phone || split, split, unit, words, bare: false };
    S.lens.room[0] = 0.5; S.lens.room[1] = 1 - (y + box.h * 0.5) / H;
    return box;
  }

  const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function speak(pic, s) {
    const l = lineOf(pic, s), el = S.el;
    write(el.eye, l.kind); write(el.fig, l.figure.text); write(el.say, l.say); write(el.note, l.note);
    const tone = l.figure.tone || "";
    if ((el.fig.dataset.tone || "") !== tone) el.fig.dataset.tone = tone;
    return l;
  }

  function barsUp() {
    const n = S.film.pictures.length;
    S.el.bars.replaceChildren(...S.film.pictures.map((pic, i) => {
      const b = h("button", { type: "button", class: "fm-bar", "aria-label": (i + 1) + " of " + n + ", " + (typeof pic.kind === "string" ? pic.kind : lineOf(pic, settle(S.film, pic, dataOf(S.film), pic.hold || 8000, null)).kind) }, h("i"));
      b.addEventListener("click", (e) => { e.stopPropagation(); go(i); });
      return b;
    }));
    S.fills = [...S.el.bars.querySelectorAll("i")];
  }

  function doorsUp() {
    const f = S.film, at = IDEAS.findIndex((q) => q.id === f.id), idea = at >= 0 ? IDEAS[at] : null,
      next = idea ? IDEAS[(at + 1) % IDEAS.length] : null, out = [];
    for (const d of f.doors || (idea ? [{ text: "Start lesson 1", href: idea.href }] : [])) {
      const a = h("a", { class: out.length ? "fm-quiet" : "fm-door", href: d.href }, d.text);
      a.addEventListener("click", (e) => { if (new URL(a.href).pathname === location.pathname && !e.metaKey && !e.ctrlKey) { e.preventDefault(); close(); } });
      out.push(a);
    }
    if (next && !f.doors) {
      const b = h("button", { type: "button", class: "fm-quiet" }, "Next idea: " + next.title);
      b.addEventListener("click", (e) => { e.stopPropagation(); load(next.id).then((q) => change(q), () => { location.href = next.href; }); });
      out.push(b);
    }
    S.el.doors.replaceChildren(...out);
  }

  const calm = () => REDUCED.matches || !S.lens.live;

  function go(i, how) {
    const list = listOf(S.film), n = clamp(i, 0, list.length - 1), pic = list[n], last = pic.id === "end";
    S.i = n; S.pic = pic; S.ms = 0; S.said = false; S.grab = false; S.stay = false;
    S.el.last.hidden = !last; S.el.words.hidden = last;
    if (!last) {
      const fin = S.run.finish(n, S.box || placed(), null), l = speak(pic, fin.s);
      S.el.words.dataset.long = l.figure.text.length > 10 ? "1" : "0";
      S.el.words.dataset.on = "0"; S.el.words.dataset.said = "0";
      void S.el.words.offsetWidth;
      S.el.words.dataset.on = "1";
      S.el.live.textContent = l.kind + ": " + l.figure.text + ". " + l.say + " " + l.note;
    }
    S.box = placed();
    S.el.dlg.dataset.scene = pic.id;
    S.el.hint.textContent = pic.touch ? pic.touch.hint || pic.touch.label : "";
    S.fills.forEach((f, k) => {
      f.style.transform = "scaleX(" + (k < n ? 1 : 0) + ")"; S.el.bars.children[k].setAttribute("aria-current", k === n ? "true" : "false");
    });
    S.whole = S.paused;
    if (calm() || S.paused) { rest(); return; }
    S.run.open(n, S.box, how || (S.run.i < 0 ? "born" : "fly"));
    S.grip.set(S.run);
    S.flying = true; S.last = 0;
    paint(0);
    wake();
  }

  function rest() {
    S.run.open(S.i, S.box, "cut");
    S.grip.set(S.run);
    S.ms = Number.isFinite(S.run.T) ? S.run.T : 1e9;
    S.el.words.dataset.on = S.el.words.dataset.said = "1"; S.said = true;
    paint(0);
    if (S.fills[S.i]) S.fills[S.i].style.transform = "scaleX(1)";
  }

  function paint() {
    S.flying = S.run.frame(S.ms, S.now);
    S.lens.draw(S.run.air, true);
    S.words.put(S.run.pen.tags, S.box, calm() || S.run.own ? 0 : S.ms < 60 ? 420 : 0);
    if (S.pic.id !== "end") speak(S.pic, S.run.s);
    if (S.run.pic.touch) S.grip.place(calm() || S.ms >= (S.run.pic.touch.after === undefined ? S.run.enter : S.run.pic.touch.after));
    S.dirty = false;
  }

  function tick(at) {
    S.raf = 0;
    if (!S.on || S.hidden) return;
    const dt = Math.min(50, at - (S.last || at)), stand = S.held || S.paused || S.grab || S.stay, T = S.run.T;
    S.last = at; S.now += dt;
    if (!stand && !calm()) S.ms += dt;
    const sprung = S.run.spring(dt);
    if (S.dirty || sprung || (S.flying && (!stand || S.grab || S.stay))) paint();
    if (!stand && !calm()) {
      if (S.fills[S.i]) S.fills[S.i].style.transform = "scaleX(" + Math.min(1, S.ms / T) + ")";
      if (!S.said && S.ms >= (S.pic.after === undefined ? 500 : S.pic.after)) { S.said = true; S.el.words.dataset.said = "1"; }
      if (S.ms >= T) { go(S.i + 1); return; }
    }
    if (calm() ? !(S.dirty || S.run.back) : !Number.isFinite(T) && !S.flying && !S.dirty) return;
    if (stand && !S.grab && !S.run.back && !S.dirty && !(S.stay && S.flying)) return;
    wake();
  }
  const wake = () => { if (!S.raf && S.on && !S.hidden) S.raf = requestAnimationFrame(tick); };

  function grabbed(what, e) {
    if (what === "drop" || what === "tap") { S.grab = false; S.last = 0; S.el.dlg.dataset.grab = "0"; }
    if (what === "tap") { if (e.timeStamp - S.grip.from.timeStamp < HOLD_MS) turn(e); else wake(); return true; }
    if (what === "take") { S.grab = true; S.el.dlg.dataset.grab = "1"; }
    if (what === "drop" || what === "key") { S.stay = true; if (!calm()) S.ms = Math.max(S.ms, S.run.until, S.run.enter, S.run.pic.touch.after || 0); write(S.el.hint, what === "key" ? "Enter goes on" : GO_ON); }
    S.said = true; S.el.words.dataset.said = "1";
    S.dirty = true;
    wake();
  }

  function toggle(v) {
    S.paused = v === undefined ? !S.paused : v;
    if (!S.paused && S.stay) { S.stay = false; write(S.el.hint, S.pic.touch ? S.pic.touch.hint || S.pic.touch.label : ""); }
    const name = S.paused ? "Play" : "Pause";
    S.el.pause.setAttribute("aria-label", name); S.el.pause.title = name;
    S.el.pause.replaceChildren(draws(S.paused ? icon.play : icon.pause, S.paused));
    S.el.dlg.dataset.paused = S.paused ? "1" : "0";
    S.last = 0;
    if (!S.paused) { texts(false); if (S.whole && !calm()) go(S.i); else wake(); }
  }

  function texts(on) {
    S.text = on;
    S.el.read.setAttribute("aria-pressed", on ? "true" : "false");
    S.el.text.hidden = !on;
    if (!on) return;
    if (!S.paused) toggle(true);
    S.text = true;
    S.el.text.replaceChildren(h("h2", null, S.film.title), h("ol", null, ...S.film.pictures.map((pic, i) => {
      const l = lineOf(pic, S.run.finish(i, S.box, null).s),
        b = h("button", { type: "button", class: "fm-text-r" }, h("span", null, l.kind), h("b", { "data-tone": l.figure.tone || null }, l.figure.text), h("p", null, l.say + " " + l.note));
      b.addEventListener("click", (e) => { e.stopPropagation(); toggle(false); go(i); });
      return h("li", null, b);
    })));
  }

  const inside = (e) => !(e.target.closest?.("button, a, .fm-text, .fm-grip"));
  function down(e) {
    if (!inside(e) || e.button) return;
    if (S.run && S.grip.near(e)) { S.grip.take(e); return; }
    S.press = e;
    S.holdAt = setTimeout(() => { if (S.press) { S.held = true; S.el.dlg.dataset.held = "1"; } }, HOLD_MS);
  }
  function move(e) { if (S.press && !S.held && Math.hypot(e.clientX - S.press.clientX, e.clientY - S.press.clientY) > SLIP) clearTimeout(S.holdAt); }
  function release() { clearTimeout(S.holdAt); S.press = null; S.held = false; S.last = 0; S.el.dlg.dataset.held = "0"; }
  function up(e) {
    const p = S.press, held = S.held;
    if (!p) return;
    release();
    const dx = e.clientX - p.clientX, dy = e.clientY - p.clientY;
    if (!S.run) { if (dy > SWIPE) close(); return; }
    if (held && e.timeStamp - p.timeStamp >= HOLD_MS && Math.max(Math.abs(dx), Math.abs(dy)) <= SWIPE) { wake(); return; }
    if (Math.abs(dy) > SWIPE && Math.abs(dy) > Math.abs(dx) * 1.4) { if (dy > 0) close(); return; }
    if (Math.abs(dx) > SWIPE) { go(S.i + (dx < 0 ? 1 : -1)); return; }
    turn(e);
  }
  const turn = (e) => go(S.i + (!S.stay && e.clientX < S.c.W * 0.33 ? -1 : 1));
  function cancel() { if (S.press) { release(); wake(); } }

  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || !S.run) return;
    const k = e.key, on = e.target.closest?.("button, a");
    if (k === "ArrowRight") go(S.i + 1);
    else if (k === "ArrowLeft") go(S.i - 1);
    else if (k === "Enter" && !on) go(S.i + 1);
    else if (k === " " && !on) toggle();
    else if (S.text || !/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(k)) return;
    e.preventDefault();
  }

  let sized = 0;
  const onSize = () => {
    clearTimeout(sized);
    sized = setTimeout(() => { if (!S.on || !S.film) return; frameUp(); S.box = placed(); const own = S.run.own, ms = S.ms; S.run.open(S.i, S.box, "cut"); S.run.own = own; S.ms = ms; S.grip.set(S.run); paint(); }, 120);
  };
  const onSee = () => { S.hidden = document.hidden; S.last = 0; if (!S.hidden) wake(); };

  function change(f) {
    const first = !S.run;
    S.film = f;
    const run = new Run(f);
    if (S.run) { run.air = S.run.air; run.i = 0; }
    S.run = run; S.box = null;
    S.el.dlg.setAttribute("aria-label", f.title);
    write(S.el.name, f.title);
    if (!S.grip) S.grip = new Grip(S.el.dlg, run, grabbed);
    barsUp(); doorsUp();
    go(first ? S.first : 0, first ? "born" : "fly");
  }

  async function play(id, o = {}) {
    if (S.on) return;
    S.back = o.from || document.activeElement;
    S.on = true;
    const mine = S.asked = {}, title = IDEAS.find((q) => q.id === id)?.title || "Film";
    await sheet();
    if (S.asked !== mine) return;
    if (!S.el) S.el = build();
    Object.assign(S, { paused: false, held: false, grab: false, hidden: document.hidden, now: 0, last: 0, ms: 0, i: 0, run: null, film: null, box: null, grip: null, text: false, press: null });
    S.el.dlg.dataset.state = "wait";
    S.el.dlg.setAttribute("aria-label", title); write(S.el.name, title);
    S.el.dlg.showModal();
    S.el.dlg.focus({ preventScroll: true });
    let f = null;
    try { f = await load(id); } catch { f = null; }
    if (S.asked !== mine) return;
    if (!f) {
      const again = h("button", { type: "button", class: "fm-door" }, "Try again"), back = S.back;
      again.addEventListener("click", () => { close(); play(id, { ...o, from: back }); });
      S.el.dlg.dataset.state = "none"; S.el.doors.replaceChildren(h("p", { class: "fm-line", role: "alert" }, "This film did not load."), again);
      S.el.last.hidden = false; again.focus({ preventScroll: true });
      return;
    }
    S.lens = lens(S.el.cv, { lost: () => { if (S.on) close(); } });
    S.words = new Words(S.el.tags);
    S.el.dlg.dataset.state = "on";
    frameUp();
    addEventListener("resize", onSize);
    document.addEventListener("visibilitychange", onSee);
    const at = typeof o.at === "string" && !/^\d+$/.test(o.at) ? f.pictures.findIndex((q) => q.id === o.at) + 1 : Number(o.at) || 1;
    S.first = clamp(at - 1, 0, f.pictures.length - 1);
    change(f);
  }

  function close() {
    if (!S.on) return;
    S.on = S.asked = false;
    cancelAnimationFrame(S.raf); S.raf = 0;
    clearTimeout(S.holdAt);
    removeEventListener("resize", onSize);
    document.removeEventListener("visibilitychange", onSee);
    if (S.lens) { S.lens.end(); S.lens = null; }
    S.el.dlg.close();
    S.el.dlg.remove();
    S.el = null;
    if (/^#play/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    if (S.back && S.back.isConnected && S.back.focus) S.back.focus();
  }

  function seek(i, ms, own) {
    if (!S.on || !S.run) return null;
    S.paused = false; S.el.dlg.dataset.seek = "1";
    if (S.i !== i || S.ms > ms) {
      S.box = null;
      if (i > 0 && !calm()) { S.i = i - 1; S.box = placed(); S.run.open(i - 1, S.box, "cut"); S.run.frame(S.run.T, 0); }
      go(i, i > 0 && !calm() ? "fly" : "cut");
    }
    S.paused = true;
    if (own) S.run.hold(own);
    ms = calm() ? S.ms : Math.min(ms, (Number.isFinite(S.run.T) ? S.run.T : S.run.enter) + 1000);
    if (ms - S.ms > 640) { S.now += ms - S.ms - 640; S.ms = ms - 640; }
    while (S.ms < ms) { const d = Math.min(16, ms - S.ms); S.ms += d; S.now += d; S.flying = S.run.frame(S.ms, S.now); }
    S.said = true; S.el.words.dataset.said = "1";
    paint(); paint();
    for (const e of S.el.tags.children) if (!e.dataset.gone) { e.style.transitionDelay = "0ms"; e.classList.add("is-on"); }
    if (S.fills[i]) S.fills[i].style.transform = "scaleX(" + Math.min(1, ms / S.run.T) + ")";
    let box = [1e9, 1e9, -1e9, -1e9], under = 0;
    const f = S.run.air.f, said = S.el.words.hidden ? [] : [...S.el.words.children].flatMap((e) => {
      const q = document.createRange(); q.selectNodeContents(e); return [...q.getClientRects()];
    });
    for (let k = 0; k < S.run.air.n; k++) {
      const j = k * F;
      if (f[j + 5] + f[j + 6] < 1e-3) continue;
      box = [Math.min(box[0], f[j], f[j + 2]), Math.min(box[1], f[j + 1], f[j + 3]), Math.max(box[2], f[j], f[j + 2]), Math.max(box[3], f[j + 1], f[j + 3])];
      if (f[j + 5] > 0.05 && [0, 0.25, 0.5, 0.75, 1].some((q) => { const x = mix(f[j], f[j + 2], q), y = mix(f[j + 1], f[j + 3], q); return said.some((r) => x > r.left && x < r.right && y > r.top + 3 && y < r.bottom - 3); })) under += 1;
    }
    return { scene: S.pic.id, marks: S.run.air.n, live: S.lens.live, box, under, frames: S.lens.frames(), figure: S.el.fig.textContent, say: S.el.say.textContent, note: S.el.note.textContent };
  }

  const settleBox = (W, H, bare) => {
    const phone = W < 1.3 * H, small = W < 520, px = Math.round(W * (bare ? 0.07 : 0.05)) + 4, top = bare ? Math.round(H * 0.1) : 18,
      foot = bare ? Math.round(H * 0.1) : 42;
    return { x: px, y: top, w: W - 2 * px, h: H - top - foot, foot: H - foot + 10, W, H, top, phone, small, split: false, unit: small ? 3.4 : 4.6, words: 0, bare };
  };
  const POSTER = 480, atOnce = () => REDUCED.matches || !dark().live;

  function alive(host, id, which, o) {
    const cv = h("canvas", { class: "fm-still", "aria-hidden": "true" }),
      tags = o.bare ? null : h("div", { class: "fm-tags", "aria-hidden": "true" }),
      line = o.bare ? null : h("p", { class: "fm-figline" }, h("b"), h("span"));
    const T = { run: null, box: null, at: 0, k: 1, W: 0, H: 0, ms: 0, now: 0, last: 0, raf: 0, seen: false, dirty: false, flying: false, grab: false, over: false, ended: false },
      words = tags ? new Words(tags) : null;
    const room = h("div", { class: "fm-room" }, cv, tags);
    host.classList.add(o.bare ? "fm-poster" : "fm-fig-host");
    host.prepend(room);
    if (line) host.append(line);
    let grip = null;
    const paint = () => {
      T.flying = T.run.frame(T.ms, T.now, o.bare ? T.run.T : T.ms);
      still(cv, T.box.W, T.box.H, (window.devicePixelRatio || 1) * T.k, T.run.air, true);
      if (words) words.put(T.run.pen.tags, T.box, 0);
      if (line) {
        const l = lineOf(T.run.pic, T.run.s);
        write(line.firstChild, l.figure.text);
        write(line.lastChild, l.say);
        line.firstChild.dataset.tone = l.figure.tone || "";
      }
      if (grip && T.run.pic.touch) grip.place(T.ms >= Math.min(T.run.until, T.run.pic.touch.after === undefined ? T.run.enter : T.run.pic.touch.after));
      T.dirty = false;
    };
    const tick = (at) => {
      T.raf = 0;
      if (T.ended || document.hidden) { T.last = 0; return; }
      const dt = Math.min(50, at - (T.last || at));
      T.last = at; T.now += dt;
      const end = (o.bare ? T.run.enter : Math.max(T.run.until, T.run.enter)) + 60;
      if ((T.flying || T.ms < end) && !T.grab) T.ms += dt * (o.bare ? 1.4 : 1);
      else if (T.grab && T.ms < end) T.ms = end;
      const sprung = T.run.spring(dt);
      if (T.dirty || sprung || T.flying) paint();
      if (T.flying || sprung || T.ms < end) wake(); else T.last = 0;
    };
    const wake = () => { if (!T.raf && !T.ended && T.run) T.raf = requestAnimationFrame(tick); };
    const size = () => {
      if (!T.run) return;
      const r = room.getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height);
      if (W < 40 || H < 40 || (T.box && T.W === W && T.H === H)) return;
      const first = !T.box;
      T.W = W; T.H = H; T.k = o.bare ? Math.min(1, W / POSTER) : 1;
      T.box = settleBox(Math.round(W / T.k), Math.round(H / T.k), o.bare);
      T.run.open(T.at, T.box, first && !atOnce() ? "born" : "cut");
      if (!first || atOnce()) T.ms = T.run.T;
      if (grip) grip.set(T.run);
      paint(); wake();
    };
    const placeOf = (f, want) => (typeof want === "number" ? clamp(want, 0, f.pictures.length - 1) : Math.max(0, f.pictures.findIndex((p) => p.id === want)));
    const show = (want) => {
      which = want;
      if (!T.run || !T.box) return;
      const n = placeOf(T.run.film, want);
      if (n === T.at) return;
      T.at = n; T.grab = false; T.over = false;
      T.run.open(n, T.box, atOnce() ? "cut" : "fly");
      T.ms = atOnce() ? T.run.T : 0;
      if (grip) grip.set(T.run);
      paint(); wake();
    };
    const ro = new ResizeObserver(size), io = new IntersectionObserver((list) => {
      if (!list[list.length - 1].isIntersecting || T.seen) return;
      T.seen = true; io.disconnect();
      Promise.all([load(id), sheet()]).then(([f]) => {
        if (T.ended) return;
        T.at = placeOf(f, which === undefined ? f.poster || 0 : which);
        T.run = new Run(f);
        if (!o.bare) {
          grip = new Grip(room, T.run, (what) => { T.grab = what === "take" ? true : what === "drop" ? false : T.grab; T.dirty = true; wake(); });
          room.addEventListener("pointerdown", (e) => { if (!e.button && !e.target.closest(".fm-grip") && grip.near(e)) grip.take(e); });
          room.addEventListener("touchmove", (e) => { if (grip.live) e.preventDefault(); }, FIRM);
        }
        ro.observe(room); size();
        host.dataset.film = "on";
      }, () => { host.dataset.film = "none"; });
    }, { rootMargin: "160px" });
    io.observe(host);
    if (o.bare) {
      const lean = (e) => {
        const pic = T.run && T.run.pic, t = pic && pic.touch;
        if (!t || e.pointerType === "touch" || !T.run.s || REDUCED.matches) return;
        const r = room.getBoundingClientRect(), u = (e.clientX - r.left) / r.width * 2 - 1, lo = t.min, hi = t.max;
        if (lo === undefined || t.key2) return;
        const rest = settle(T.run.film, pic, dataOf(T.run.film), T.run.T, null)[t.key], to = u < 0 ? mix(rest, lo, -u * 0.8) : mix(rest, hi, u * 0.8);
        if (!T.run.own) T.run.own = { [t.key]: T.run.s[t.key] };
        T.run.back = [[t.key, to, T.run.back ? T.run.back[0][2] : 0]];
        T.over = true; wake();
      };
      const leave = () => { if (T.over && T.run.own) { T.over = false; T.run.free(T.run.T); wake(); } };
      host.addEventListener("pointermove", lean); host.addEventListener("pointerleave", leave);
    }
    return Object.freeze({ host, show, run: () => T.run, paint: () => { if (T.run) { T.dirty = true; wake(); } }, end() { T.ended = true; cancelAnimationFrame(T.raf); ro.disconnect(); io.disconnect(); room.remove(); if (line) line.remove(); } });
  }
  const poster = (host, id, o = {}) => alive(host, id, o.picture, { ...o, bare: true });
  const touch = (host, id, picture, o = {}) => alive(host, id, picture, { ...o, bare: false });

  const own = () => {
    const d = document.body && document.body.dataset.course;
    if (d) return d;
    const i = IDEAS.find((q) => location.pathname === q.href);
    return i ? i.id : "site";
  };
  function ask() {
    const m = /^#play(?:=([a-z][a-z0-9]*)?\.?(\d+)?)?$/.exec(location.hash);
    if (m) play(m[1] || own(), { at: m[2] });
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-play]");
    if (!b || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    play(b.dataset.play || own(), { at: b.dataset.at, from: b });
  });
  document.addEventListener("pointerover", (e) => { const b = e.target.closest?.("[data-play]"); if (b && !b.dataset.warm) { b.dataset.warm = "1"; sheet(); load(b.dataset.play || own()).catch(() => null); } }, { passive: true });
  addEventListener("hashchange", ask);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ask, { once: true }); else queueMicrotask(ask);

  window.Light = Object.freeze({
    ...KIT, ideas: IDEAS, stage, pen, film, load, play, close, poster, touch, seek,
    accept(v) { accepted = !!v; }, warm: (id) => { sheet(); return load(id); },
    state: () => ({ on: S.on, i: S.i, picture: S.pic?.id ?? null, film: S.film?.id ?? null, paused: !!S.paused, grab: !!S.grab, ms: S.ms, ids: S.film?.pictures.map((p) => p.id) || [], flying: !!S.flying }),
  });
})();
