(() => {
  "use strict";
  const L = Object.freeze({
    AREA_PER_FLAKE: 4200, MIN: 48, MAX: 340, NEAR_SHARE: 0.4, OVER_PANE: 0.55,
    FRAME_MS: 33, FRAME_SLACK_MS: 4, MAX_DT: 0.05, MAX_PIXELS: 2200000,
    R_FAR: 0.5, R_NEAR: 2.5, V_FAR: 14, V_NEAR: 62, A_FAR: 0.16, A_NEAR: 0.62,
    SWAY_FAR: 5, SWAY_NEAR: 20, SWAY_HZ_MIN: 0.35, SWAY_HZ_SPAN: 0.65, DEPTH_POWER: 1.7, WIND_FAR: 0.35,
    BUCKETS: 6, MARGIN: 14,
    HERO_AREA: 150000, HERO_MIN: 3, HERO_MAX: 9, HERO_SIZE_MIN: 13, HERO_SIZE_SPAN: 9, HERO_V_MIN: 20, HERO_V_SPAN: 14, HERO_A: 0.5, HERO_SPIN: 0.5, HERO_SPRITE: 64, HERO_KINDS: 3,
    WIND_A: 8, WIND_A_HZ: 0.045, WIND_B: 5, WIND_B_HZ: 0.011, WIND_B_PHASE: 1.9,
    GUST_GAP_MIN: 16, GUST_GAP_SPAN: 26, GUST_DUR_MIN: 2.6, GUST_DUR_SPAN: 2.2, GUST_AMP_MIN: 42, GUST_AMP_SPAN: 30, GUST_SHED: 34,
    WAKE_R: 96, WAKE_PULL: 0.55, WAKE_MIN: 60, WAKE_MAX: 900, IMPULSE_TAU: 0.9, IMPULSE_MAX: 180,
    CELL: 3, CAP_MIN: 3.5, CAP_MAX: 9, CAP_PER_W: 28, CAP_SMALL_H: 80, CAP_SMALL: 0.6, CAP_END: 0.9, CAP_BULGE: 0.28,
    LIP_MIN: 1.2, LIP_SPAN: 2.6, LIP_END: 0.7, CAP_SCALE_MAX: 2,
    PRE_MIN: 0.3, PRE_SPAN: 0.5, PRE_FINE: 0.16, GROW_TAU: 70, DRIFT_HZ: 0.006, RELAX_MS: 600, SMOOTH: 0.22, DEPOSIT: 0.3, LAND: 0.14, ERODE: 0.07, REDRAW: 0.45, CAPS_PER_FRAME: 2,
    SILL_H: 4.5, SILL_CORNER: 20, SILL_CORNER_W: 140,
    DRIFT: 96, DRIFT_LIFE_MIN: 0.8, DRIFT_LIFE_SPAN: 0.9, DRIFT_G: 70, DRIFT_RATE: 0.012,
    SPARK: 20, SPARK_RATE: 2.6, SPARK_LIFE_MIN: 0.5, SPARK_LIFE_SPAN: 0.5, SPARK_SIZE: 10, SPARK_A: 0.9, SPARK_SPRITE: 32, SPARK_MIN_H: 1.5,
    GRID: 12, LEDGES: 96,
    SLOW_MS: 45, PAUSE_MS: 250, WINDOW: 90, STRIKES: 2, SPRITE: 48,
    GROUND_AREA: 9000, GROUND_R: 0.62, GROUND_V: 0.5, GROUND_A: 0.7, GROUND_FRAME_MS: 66, GALE_MIN: 0.3, GALE_SPAN: 1.7,
  });
  const TAU = Math.PI * 2;
  const x = new Float32Array(L.MAX), y = new Float32Array(L.MAX), d = new Float32Array(L.MAX), vy = new Float32Array(L.MAX);
  const sw = new Float32Array(L.MAX), fr = new Float32Array(L.MAX), ph = new Float32Array(L.MAX), zf = new Float32Array(L.MAX);
  const ux = new Float32Array(L.MAX), uy = new Float32Array(L.MAX), ov = new Uint8Array(L.MAX);
  const start = new Uint16Array(L.BUCKETS + 1), level = new Float32Array(L.BUCKETS);
  const hx = new Float32Array(L.HERO_MAX), hy = new Float32Array(L.HERO_MAX), hs = new Float32Array(L.HERO_MAX), hv = new Float32Array(L.HERO_MAX);
  const hr = new Float32Array(L.HERO_MAX), hw = new Float32Array(L.HERO_MAX), hp = new Float32Array(L.HERO_MAX), hk = new Uint8Array(L.HERO_MAX);
  const qx = new Float32Array(L.DRIFT), qy = new Float32Array(L.DRIFT), qu = new Float32Array(L.DRIFT), qv = new Float32Array(L.DRIFT), ql = new Float32Array(L.DRIFT), qm = new Float32Array(L.DRIFT);
  const kx = new Float32Array(L.SPARK), ky = new Float32Array(L.SPARK), kl = new Float32Array(L.SPARK), km = new Float32Array(L.SPARK);
  const lx0 = new Float32Array(L.LEDGES), lx1 = new Float32Array(L.LEDGES), ly = new Float32Array(L.LEDGES), lb = new Float32Array(L.LEDGES);
  const ledges = new Map();
  let order = [];
  let canvas = null, ctx = null, sprite = null, glint = null, sparks = 0, owed = 0, crystals = [], occ = new Uint8Array(1), cols = 1, rows = 1;
  let snow = [255, 255, 255], cool = [200, 220, 255], dark = [0, 0, 0];
  let W = 0, H = 0, K = 1, DPR = 1, n = 0, near = 0, heroes = 0, t = 0, state = 1, scrollY = 0, still = false, frozen = false;
  let running = false, queued = false, lastRaf = -1, lastDraw = -1, lastRelax = 0, frames = 0, skipped = 0, landed = 0, culled = 0, shed = 0, capDraws = 0;
  let sum = 0, cnt = 0, strikes = 0, stopped = false, live = false, governed = true, lands = 0;
  let gustAt = 0, gustDur = 1, gustAmp = 0, wind = 0;
  let ptrX = -1, ptrY = -1, ptrVx = 0, ptrVy = 0, ptrAt = -1, drifts = 0, cursor = 0;
  let PT = 14, ST = 28, DRAPE = 0.8727, ground = false, gale = 1;

  const rand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let r = Math.imul(state ^ (state >>> 15), 1 | state);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const hash = (i) => {
    let r = Math.imul(i | 0, 0x9e3779b1) ^ 0x85ebca6b;
    r = Math.imul(r ^ (r >>> 15), 0x2c1b3c6d);
    r = Math.imul(r ^ (r >>> 12), 0x297a2d39);
    return ((r ^ (r >>> 15)) >>> 0) / 4294967296;
  };
  const noise = (v) => {
    const i = Math.floor(v), f = v - i, s = f * f * (3 - 2 * f);
    return hash(i) + (hash(i + 1) - hash(i)) * s;
  };
  const smoother = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * v * (v * (v * 6 - 15) + 10));
  const fullness = (c, seed, at) => L.PRE_MIN + L.PRE_SPAN * noise(c * 0.09 + seed * 3.17 + at) + L.PRE_FINE * (noise(c * 0.41 + seed * 11.3 - at * 2) - 0.5);
  const raf = typeof self.requestAnimationFrame === "function"
    ? (f) => self.requestAnimationFrame(f)
    : (f) => setTimeout(() => f(performance.now()), 16);
  const countFor = (w, h) => Math.max(L.MIN, Math.min(L.MAX, Math.round((w * h) / (ground ? L.GROUND_AREA : L.AREA_PER_FLAKE))));
  const heroesFor = (w, h) => ground ? 0 : Math.max(L.HERO_MIN, Math.min(L.HERO_MAX, Math.round((w * h) / L.HERO_AREA)));
  const tint = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
  const mix = (a, b, k) => [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];

  function scatter(count) {
    n = count;
    near = ground ? 0 : Math.round(n * L.NEAR_SHARE);
    const far = n - near, per = L.BUCKETS, kr = ground ? L.GROUND_R : 1, kv = ground ? L.GROUND_V : 1, ka = ground ? L.GROUND_A : 1;
    for (let i = 0; i < n; i++) {
      const z = Math.pow((i + rand()) / n, L.DEPTH_POWER);
      x[i] = rand() * W;
      y[i] = rand() * (H + L.MARGIN) - L.MARGIN;
      d[i] = 2 * kr * (L.R_FAR + (L.R_NEAR - L.R_FAR) * z);
      vy[i] = kv * (L.V_FAR + (L.V_NEAR - L.V_FAR) * z) * (0.85 + 0.3 * rand());
      sw[i] = L.SWAY_FAR + (L.SWAY_NEAR - L.SWAY_FAR) * z;
      fr[i] = (L.SWAY_HZ_MIN + L.SWAY_HZ_SPAN * rand()) * TAU;
      ph[i] = rand() * TAU;
      zf[i] = L.WIND_FAR + (1 - L.WIND_FAR) * z;
      ux[i] = 0; uy[i] = 0;
    }
    for (let b = 0; b < per; b++) {
      start[b] = Math.round((n * b) / per);
      level[b] = ka * (L.A_FAR + (L.A_NEAR - L.A_FAR) * Math.pow((b + 0.5) / per, L.DEPTH_POWER));
    }
    start[per] = n;
    near = n - far;
    heroes = heroesFor(W, H);
    for (let i = 0; i < heroes; i++) {
      hx[i] = rand() * W;
      hy[i] = rand() * H;
      hs[i] = L.HERO_SIZE_MIN + L.HERO_SIZE_SPAN * rand();
      hv[i] = L.HERO_V_MIN + L.HERO_V_SPAN * rand();
      hr[i] = rand() * TAU;
      hw[i] = (rand() - 0.5) * 2 * L.HERO_SPIN;
      hp[i] = rand() * TAU;
      hk[i] = i % L.HERO_KINDS;
    }
  }

  function paint() {
    const s = L.SPRITE, c = new OffscreenCanvas(s, s), g = c.getContext("2d"), grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, tint(snow, 1));
    grad.addColorStop(0.25, tint(snow, 0.78));
    grad.addColorStop(0.5, tint(snow, 0.37));
    grad.addColorStop(0.75, tint(snow, 0.1));
    grad.addColorStop(1, tint(snow, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    sprite = c;
    const q2 = L.SPARK_SPRITE, gc = new OffscreenCanvas(q2, q2), gg = gc.getContext("2d"), mid = q2 / 2;
    const core = gg.createRadialGradient(mid, mid, 0, mid, mid, mid * 0.42);
    core.addColorStop(0, tint(snow, 1));
    core.addColorStop(1, tint(snow, 0));
    gg.fillStyle = core;
    gg.fillRect(0, 0, q2, q2);
    for (let a = 0; a < 2; a++) {
      const ray = a === 0 ? gg.createLinearGradient(0, mid, q2, mid) : gg.createLinearGradient(mid, 0, mid, q2);
      ray.addColorStop(0, tint(snow, 0));
      ray.addColorStop(0.5, tint(snow, 1));
      ray.addColorStop(1, tint(snow, 0));
      gg.fillStyle = ray;
      if (a === 0) gg.fillRect(0, mid - 0.8, q2, 1.6); else gg.fillRect(mid - 0.8, 0, 1.6, q2);
    }
    glint = gc;
    crystals = [];
    for (let k = 0; k < L.HERO_KINDS; k++) {
      const q = L.HERO_SPRITE, cc = new OffscreenCanvas(q, q), cg = cc.getContext("2d"), R = q / 2 - 3;
      cg.translate(q / 2, q / 2);
      cg.strokeStyle = tint(snow, 1);
      cg.lineCap = "round";
      for (let a = 0; a < 6; a++) {
        cg.save();
        cg.rotate((a * TAU) / 6);
        cg.lineWidth = 2.4;
        cg.beginPath(); cg.moveTo(0, 0); cg.lineTo(0, -R); cg.stroke();
        cg.lineWidth = 1.8;
        const twigs = k === 0 ? [0.42, 0.68] : k === 1 ? [0.34, 0.58, 0.8] : [0.5, 0.74];
        for (let j = 0; j < twigs.length; j++) {
          const at = -R * twigs[j], len = R * (k === 2 ? 0.34 : 0.26) * (1 - 0.25 * j);
          cg.beginPath();
          cg.moveTo(0, at); cg.lineTo(len * 0.82, at - len * 0.58);
          cg.moveTo(0, at); cg.lineTo(-len * 0.82, at - len * 0.58);
          cg.stroke();
        }
        cg.restore();
      }
      cg.fillStyle = tint(snow, 1);
      cg.beginPath(); cg.arc(0, 0, k === 1 ? 3.4 : 2.6, 0, TAU); cg.fill();
      crystals.push(cc);
    }
  }

  function shape(g) {
    const theta = DRAPE, r = g.r, arc = r * theta, flat = Math.max(0, g.w - 2 * r), S = flat + 2 * arc;
    const cells = Math.max(4, Math.ceil(S / L.CELL)), step = S / cells;
    if (!g.h || g.h.length !== cells + 1) {
      g.h = new Float32Array(cells + 1); g.max = new Float32Array(cells + 1); g.lip = new Float32Array(cells + 1); g.seen = new Float32Array(cells + 1);
      g.bx = new Float32Array(cells + 1); g.by = new Float32Array(cells + 1); g.nx = new Float32Array(cells + 1); g.ny = new Float32Array(cells + 1);
      g.fresh = true;
    }
    g.cells = cells; g.step = step; g.arc = arc; g.flat = flat; g.S = S;
    const sill = g.kind === "sill";
    const top = sill ? L.SILL_H : Math.max(L.CAP_MIN, Math.min(L.CAP_MAX, g.w / L.CAP_PER_W)) * (g.ht < L.CAP_SMALL_H ? L.CAP_SMALL : 1);
    g.top = top;
    for (let c = 0; c <= cells; c++) {
      const s = c * step, e = Math.min(s, S - s);
      if (s < arc) {
        const a = theta - s / r;
        g.bx[c] = r - r * Math.sin(a); g.by[c] = r - r * Math.cos(a); g.nx[c] = -Math.sin(a); g.ny[c] = -Math.cos(a);
      } else if (s <= arc + flat) {
        g.bx[c] = r + (s - arc); g.by[c] = 0; g.nx[c] = 0; g.ny[c] = -1;
      } else {
        const a = (s - arc - flat) / r;
        g.bx[c] = g.w - r + r * Math.sin(a); g.by[c] = r - r * Math.cos(a); g.nx[c] = Math.sin(a); g.ny[c] = -Math.cos(a);
      }
      if (sill) {
        const corner = Math.exp(-Math.pow(e / L.SILL_CORNER_W, 2) * 3);
        g.max[c] = top + (L.SILL_CORNER - top) * corner;
        g.lip[c] = 0;
      } else {
        const rise = smoother(e / (arc + 10)), bulge = 1 + L.CAP_BULGE * Math.exp(-Math.pow((e - arc - 7) / 9, 2));
        g.max[c] = (L.CAP_END + (top - L.CAP_END) * rise) * bulge;
        g.lip[c] = (L.LIP_END + (L.LIP_MIN + L.LIP_SPAN * noise(s * 0.05 + g.seed * 7.31) - L.LIP_END) * smoother(e / 7)) * Math.min(1, top / 6);
      }
    }
    if (g.fresh) {
      for (let c = 0; c <= cells; c++) g.h[c] = g.max[c] * Math.max(0.12, Math.min(1, fullness(c, g.seed, 0)));
      g.fresh = false;
    }
    g.dirty = true;
    if (g.off) {
      const k = Math.min(L.CAP_SCALE_MAX, DPR), pw = Math.max(1, Math.round(g.cw * k)), phh = Math.max(1, Math.round(g.ch * k));
      if (g.off.width !== pw || g.off.height !== phh) { g.off.width = pw; g.off.height = phh; }
      g.k = k;
    }
  }

  function trace(g, c2, outer, shift) {
    const cells = g.cells, ox = 0, oy = g.kind === "sill" ? ST : PT;
    let px = 0, py = 0;
    for (let i = 0; i <= cells; i++) {
      const c = outer ? i : cells - i, k = outer ? g.h[c] : -(g.lip[c] + shift);
      const qx2 = ox + g.bx[c] + g.nx[c] * k, qy2 = oy + g.by[c] + g.ny[c] * k;
      if (i === 0) { if (outer) c2.moveTo(qx2, qy2); else c2.lineTo(qx2, qy2); } else if (i === cells) c2.lineTo(qx2, qy2); else c2.quadraticCurveTo(px, py, (px + qx2) / 2, (py + qy2) / 2);
      px = qx2; py = qy2;
    }
  }

  function drawCap(g) {
    const c2 = g.c2d;
    if (!c2) return;
    const k = g.k || 1, sill = g.kind === "sill", hgt = g.off.height / k;
    c2.setTransform(k, 0, 0, k, 0, 0);
    c2.clearRect(0, 0, g.off.width / k, hgt);
    if (!sill) {
      for (let pass = 0; pass < 2; pass++) {
        c2.beginPath(); trace(g, c2, true, 0); trace(g, c2, false, pass === 0 ? 2.8 : 1.3); c2.closePath();
        c2.fillStyle = tint(dark, pass === 0 ? 0.1 : 0.18);
        c2.fill();
      }
    }
    const body = new Path2D();
    trace(g, body, true, 0);
    if (sill) { body.lineTo(g.w, hgt); body.lineTo(0, hgt); } else trace(g, body, false, 0);
    body.closePath();
    const grad = c2.createLinearGradient(0, (sill ? ST - L.SILL_CORNER : PT - g.top * 1.3), 0, hgt);
    grad.addColorStop(0, tint(snow, 0.98));
    grad.addColorStop(0.5, tint(mix(snow, cool, 0.12), 0.97));
    grad.addColorStop(1, tint(mix(snow, cool, 0.42), 0.96));
    c2.fillStyle = grad;
    c2.fill(body);
    if (!sill) {
      c2.save();
      c2.clip(body);
      c2.beginPath(); trace(g, c2, false, 0);
      c2.strokeStyle = tint(mix(cool, dark, 0.35), 0.3);
      c2.lineWidth = 3.2;
      c2.stroke();
      c2.restore();
    }
    for (let c = 0; c <= g.cells; c++) g.seen[c] = g.h[c];
    g.dirty = false;
    capDraws++;
  }

  function relax(dt) {
    const grow = 1 - Math.exp(-dt / L.GROW_TAU), gust = Math.abs(wind) > L.GUST_SHED && !still;
    const lose = gust ? Math.min(0.5, L.ERODE * dt * (Math.abs(wind) / L.GUST_SHED)) : 0;
    for (const g of order) {
      const cells = g.cells, h = g.h, max = g.max;
      let prev = h[0], worst = 0;
      for (let c = 0; c <= cells; c++) {
        const target = max[c] * Math.max(0.12, Math.min(1, fullness(c, g.seed, t * L.DRIFT_HZ) + 0.08));
        const here = h[c], next = c < cells ? h[c + 1] : here;
        let v = here + (target - here) * grow;
        v += ((prev + next) * 0.5 - v) * L.SMOOTH;
        if (lose) v *= 1 - lose * (0.4 + 0.6 * noise(c * 0.21 + t * 0.7));
        if (v > max[c]) v = max[c]; else if (v < 0) v = 0;
        prev = here;
        h[c] = v;
        const diff = Math.abs(v - g.seen[c]);
        if (diff > worst) worst = diff;
      }
      if (worst > L.REDRAW) g.dirty = true;
      if (lose && g.on && drifts < L.DRIFT) {
        const want = Math.min(6, Math.round(g.w * L.DRIFT_RATE * (Math.abs(wind) / L.GUST_SHED)));
        for (let j = 0; j < want && drifts < L.DRIFT; j++) {
          const c = 1 + Math.floor(rand() * (cells - 1)), i = drifts++;
          qx[i] = g.vx + g.bx[c]; qy[i] = g.vy + g.by[c] - h[c];
          qu[i] = wind * (0.7 + 0.6 * rand()); qv[i] = -(8 + 26 * rand());
          ql[i] = 0; qm[i] = L.DRIFT_LIFE_MIN + L.DRIFT_LIFE_SPAN * rand();
          shed++;
        }
      }
    }
  }

  function place() {
    let m = 0;
    order = [];
    cols = Math.max(1, Math.ceil(W / L.GRID)); rows = Math.max(1, Math.ceil(H / L.GRID));
    if (occ.length < cols * rows) occ = new Uint8Array(cols * rows); else occ.fill(0, 0, cols * rows);
    for (const g of ledges.values()) {
      g.vx = g.x; g.vy = g.fixed ? g.y : g.y - scrollY;
      g.on = g.vy > -4 && g.vy < H + 4 && g.vx < W && g.vx + g.w > 0;
      order.push(g);
      if (g.kind !== "sill") {
        const c0 = Math.max(0, Math.ceil((g.vx + g.r * 0.3) / L.GRID)), c1 = Math.min(cols, Math.floor((g.vx + g.w - g.r * 0.3) / L.GRID));
        const r0 = Math.max(0, Math.ceil((g.vy + g.r * 0.3) / L.GRID)), r1 = Math.min(rows, Math.floor((g.vy + g.ht - g.r * 0.3) / L.GRID));
        for (let r = r0; r < r1; r++) if (c1 > c0) occ.fill(1, r * cols + c0, r * cols + c1);
      }
      if (g.on && m < L.LEDGES) {
        g.slot = m;
        lx0[m] = g.vx + (g.kind === "sill" ? 0 : g.r * 0.3); lx1[m] = g.vx + g.w - (g.kind === "sill" ? 0 : g.r * 0.3); ly[m] = g.vy; lb[m] = g.top + 2;
        m++;
      } else g.slot = -1;
    }
    order.sort((a, b) => a.slot - b.slot);
    return m;
  }
  let slots = 0;
  const bySlot = [];
  function index() {
    slots = place();
    bySlot.length = 0;
    for (const g of order) if (g.slot >= 0) bySlot[g.slot] = g;
  }

  function land(i, px, py0, py1) {
    for (let j = 0; j < slots; j++) {
      const top = ly[j];
      if (py1 < top - lb[j] || py0 > top + 2 || px < lx0[j] || px > lx1[j]) continue;
      const g = bySlot[j], u = px - g.vx, r = g.r;
      let s;
      if (u < r) s = r * (DRAPE - Math.asin(Math.min(1, (r - u) / r)));
      else if (u > g.w - r) s = g.arc + g.flat + r * Math.asin(Math.min(1, (u - (g.w - r)) / r));
      else s = g.arc + (u - r);
      if (s < 0 || s > g.S) continue;
      const c = Math.round(s / g.step), surf = top + g.by[c] - g.h[c];
      if (py0 > surf || py1 < surf) continue;
      const room = g.max[c] - g.h[c];
      if (room <= 0.05 || hash(i * 7919 + lands++) > L.LAND) return false;
      const add = Math.min(room, L.DEPOSIT * d[i] * 0.5);
      g.h[c] += add;
      if (c > 0) g.h[c - 1] = Math.min(g.max[c - 1], g.h[c - 1] + add * 0.5);
      if (c < g.cells) g.h[c + 1] = Math.min(g.max[c + 1], g.h[c + 1] + add * 0.5);
      if (g.h[c] - g.seen[c] > L.REDRAW) g.dirty = true;
      landed++;
      return true;
    }
    return false;
  }

  function fit(w, h, dpr) {
    W = Math.max(1, w); H = Math.max(1, h); DPR = Math.max(1, dpr || 1);
    K = Math.min(1, Math.sqrt(L.MAX_PIXELS / (W * H)));
    canvas.width = Math.max(1, Math.round(W * K));
    canvas.height = Math.max(1, Math.round(H * K));
    ctx.setTransform(K, 0, 0, K, 0, 0);
    const want = countFor(W, H);
    if (n === 0 || Math.abs(want - n) > n * 0.25) scatter(want);
    index();
  }

  function govern(gap) {
    if (!governed || gap > L.PAUSE_MS) { sum = 0; cnt = 0; return; }
    sum += gap; cnt++;
    if (cnt < L.WINDOW) return;
    const mean = sum / cnt;
    sum = 0; cnt = 0;
    if (mean <= L.SLOW_MS) return;
    strikes++;
    if (strikes >= L.STRIKES) {
      running = false; stopped = true;
      ctx.clearRect(0, 0, W, H);
      self.postMessage({ t: "stop", why: "slow" });
    } else {
      scatter(Math.max(L.MIN, n >> 1));
    }
  }

  function caps(limit) {
    let done = 0;
    const count = order.length;
    for (let j = 0; j < count && done < limit; j++) {
      const g = order[(cursor + j) % count];
      if (g.dirty && g.c2d && (g.on || limit > count)) { drawCap(g); done++; }
    }
    cursor = count ? (cursor + 1) % count : 0;
  }

  function frame(now) {
    queued = false;
    if (!running) return;
    queued = true;
    raf(frame);
    if (lastRaf >= 0) govern(now - lastRaf);
    lastRaf = now;
    if (!running) return;
    if (lastDraw >= 0 && now - lastDraw < (ground ? L.GROUND_FRAME_MS : L.FRAME_MS) - L.FRAME_SLACK_MS) { skipped++; return; }
    const dt = lastDraw >= 0 ? Math.min(ground ? 2 * L.MAX_DT : L.MAX_DT, (now - lastDraw) / 1000) : 0;
    lastDraw = now;
    t += dt;
    if (t >= gustAt + gustDur) {
      gustAt = t + L.GUST_GAP_MIN + L.GUST_GAP_SPAN * rand();
      gustDur = L.GUST_DUR_MIN + L.GUST_DUR_SPAN * rand();
      gustAmp = (L.GUST_AMP_MIN + L.GUST_AMP_SPAN * rand()) * (rand() < 0.5 ? -1 : 1);
    }
    const gu = t > gustAt ? Math.sin(((t - gustAt) / gustDur) * Math.PI) : 0;
    wind = gale * (L.WIND_A * Math.sin(t * L.WIND_A_HZ * TAU) + L.WIND_B * Math.sin(t * L.WIND_B_HZ * TAU + L.WIND_B_PHASE) + gustAmp * gu * gu);
    if (now - lastRelax >= L.RELAX_MS) { relax(lastRelax ? Math.min(2, (now - lastRelax) / 1000) : 0); lastRelax = now; }
    const m = L.MARGIN, span = W + 2 * m, decay = Math.exp(-dt / L.IMPULSE_TAU);
    const wake = ptrAt >= 0 && now - ptrAt < 140 ? Math.hypot(ptrVx, ptrVy) : 0, pull = wake > L.WAKE_MIN ? Math.min(1, wake / L.WAKE_MAX) * L.WAKE_PULL : 0;
    const far = n - near, r2 = L.WAKE_R * L.WAKE_R;
    ctx.clearRect(0, 0, W, H);
    culled = 0;
    for (let b = 0; b < L.BUCKETS; b++) {
      ctx.globalAlpha = level[b];
      for (let i = start[b], e = start[b + 1]; i < e; i++) {
        let px = x[i], py = y[i];
        if (pull) {
          const ax = px - ptrX, ay = py - ptrY, q = ax * ax + ay * ay;
          if (q < r2) {
            const f = (1 - q / r2) * pull * zf[i];
            ux[i] += (ptrVx * f - ux[i]) * 0.35; uy[i] += (ptrVy * f - uy[i]) * 0.35;
            const cap = L.IMPULSE_MAX, len = Math.hypot(ux[i], uy[i]);
            if (len > cap) { ux[i] *= cap / len; uy[i] *= cap / len; }
          }
        }
        const fall = vy[i] + uy[i];
        const nx2 = px + (wind * zf[i] + Math.sin(ph[i] + t * fr[i]) * sw[i] + ux[i]) * dt;
        let ny2 = py + fall * dt;
        ux[i] *= decay; uy[i] *= decay;
        px = nx2;
        if (fall > 0 && slots && land(i, px, py, ny2)) { ny2 = -m - rand() * 40; px = rand() * W; }
        else if (ny2 > H + m) { ny2 = -m; px = rand() * W; }
        if (px > W + m) px -= span; else if (px < -m) px += span;
        x[i] = px; y[i] = ny2;
        const over = px >= 0 && ny2 >= 0 && px < W && ny2 < H && occ[((ny2 / L.GRID) | 0) * cols + ((px / L.GRID) | 0)] === 1;
        ov[i] = over ? 1 : 0;
        if (over) { if (i < far) culled++; continue; }
        const s = d[i];
        ctx.drawImage(sprite, px - s * 0.5, ny2 - s * 0.5, s, s);
      }
      const from = Math.max(start[b], far);
      if (from < start[b + 1]) {
        ctx.globalAlpha = level[b] * L.OVER_PANE;
        for (let i = from, e = start[b + 1]; i < e; i++) {
          if (!ov[i]) continue;
          const s = d[i];
          ctx.drawImage(sprite, x[i] - s * 0.5, y[i] - s * 0.5, s, s);
        }
      }
    }
    if (drifts) {
      let keep = 0;
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < drifts; i++) {
        const life = ql[i] + dt;
        if (life >= qm[i]) continue;
        qv[i] += L.DRIFT_G * dt;
        const px = qx[i] + qu[i] * dt, py = qy[i] + qv[i] * dt, s = 2.2 * (1 - life / qm[i]) + 0.8;
        qx[keep] = px; qy[keep] = py; qu[keep] = qu[i]; qv[keep] = qv[i]; ql[keep] = life; qm[keep] = qm[i];
        keep++;
        ctx.drawImage(sprite, px - s * 0.5, py - s * 0.5, s, s);
      }
      drifts = keep;
    }
    for (let i = 0; i < heroes; i++) {
      hr[i] += hw[i] * dt;
      hy[i] += hv[i] * dt;
      hx[i] += (wind * 0.9 + Math.sin(hp[i] + t * 0.7) * 16) * dt;
      if (hy[i] > H + 30) { hy[i] = -30; hx[i] = rand() * W; }
      if (hx[i] > W + 30) hx[i] -= W + 60; else if (hx[i] < -30) hx[i] += W + 60;
      const s = hs[i], c = Math.cos(hr[i]) * K, sn = Math.sin(hr[i]) * K, in2 = hx[i] >= 0 && hy[i] >= 0 && hx[i] < W && hy[i] < H && occ[((hy[i] / L.GRID) | 0) * cols + ((hx[i] / L.GRID) | 0)] === 1;
      ctx.globalAlpha = in2 ? L.HERO_A * L.OVER_PANE : L.HERO_A;
      ctx.setTransform(c, sn, -sn, c, hx[i] * K, hy[i] * K);
      ctx.drawImage(crystals[hk[i]], -s * 0.5, -s * 0.5, s, s);
    }
    ctx.setTransform(K, 0, 0, K, 0, 0);
    owed += L.SPARK_RATE * dt;
    while (owed >= 1) {
      owed -= 1;
      if (!slots || sparks >= L.SPARK) continue;
      const g = bySlot[Math.floor(rand() * slots)];
      if (!g || g.fixed || g.kind === "sill") continue;
      const c = 1 + Math.floor(rand() * Math.max(1, g.cells - 1));
      if (g.h[c] < L.SPARK_MIN_H) continue;
      const i = sparks++;
      kx[i] = g.vx + g.bx[c] + (rand() - 0.5) * 3; ky[i] = g.vy + g.by[c] - g.h[c] * (0.3 + 0.5 * rand());
      kl[i] = 0; km[i] = L.SPARK_LIFE_MIN + L.SPARK_LIFE_SPAN * rand();
    }
    if (sparks) {
      let keep = 0;
      for (let i = 0; i < sparks; i++) {
        const life = kl[i] + dt;
        if (life >= km[i]) continue;
        const f = Math.sin((life / km[i]) * Math.PI), s = L.SPARK_SIZE * (0.45 + 0.55 * f);
        kx[keep] = kx[i]; ky[keep] = ky[i]; kl[keep] = life; km[keep] = km[i];
        ctx.globalAlpha = L.SPARK_A * f;
        ctx.drawImage(glint, kx[keep] - s * 0.5, ky[keep] - s * 0.5, s, s);
        keep++;
      }
      sparks = keep;
    }
    ctx.globalAlpha = 1;
    caps(L.CAPS_PER_FRAME);
    frames++;
    if (!live) { live = true; self.postMessage({ t: "live" }); }
  }

  function rest() {
    ctx.clearRect(0, 0, W, H);
    for (let b = 0; b < L.BUCKETS; b++) {
      ctx.globalAlpha = level[b];
      for (let i = start[b], e = start[b + 1]; i < e; i++) ctx.drawImage(sprite, x[i] - d[i] * 0.5, y[i] - d[i] * 0.5, d[i], d[i]);
    }
    ctx.globalAlpha = 1;
  }

  function settle() {
    if (!ctx) return;
    if (ground && still) rest(); else caps(order.length + 1);
    if (!live && (still || frozen)) { live = true; self.postMessage({ t: "live" }); }
  }

  function run(on, fresh) {
    if (fresh) { stopped = false; strikes = 0; sum = 0; cnt = 0; }
    const go = Boolean(on) && !stopped && !still && !frozen && ctx !== null;
    if (go === running) { if (!go) settle(); return; }
    running = go;
    lastRaf = -1; lastDraw = -1;
    if (running && !queued) { queued = true; raf(frame); }
    if (!running) { if (ctx) ctx.clearRect(0, 0, W, H); settle(); }
  }

  function take(list, sy) {
    scrollY = Number(sy) || 0;
    const seen = new Set();
    for (const it of list || []) {
      if (ledges.size >= L.LEDGES && !ledges.has(it.id)) continue;
      seen.add(it.id);
      let g = ledges.get(it.id);
      if (!g) {
        g = { id: it.id, seed: hash(it.id * 131 + 7) * 97, kind: it.kind || "cap", off: null, c2d: null, h: null, dirty: true, fresh: true, slot: -1, on: false };
        ledges.set(it.id, g);
      }
      if (it.cap) { g.off = it.cap; g.c2d = g.off.getContext("2d"); }
      const moved = g.w !== it.w || g.r !== it.r || g.ht !== it.h || g.cw !== it.cw || g.ch !== it.ch || Boolean(it.cap);
      g.cw = it.cw; g.ch = it.ch;
      g.x = it.x; g.y = it.y; g.w = Math.max(8, it.w); g.ht = it.h; g.r = Math.max(0, Math.min(it.r, it.w / 2, it.h / 2)); g.fixed = Boolean(it.fixed);
      if (moved) shape(g);
    }
    for (const id of [...ledges.keys()]) if (!seen.has(id)) ledges.delete(id);
    index();
    if (!running) settle();
  }

  self.addEventListener("message", (e) => {
    const m = e.data || {};
    if (m.t === "init" && !ctx) {
      canvas = m.canvas;
      ctx = canvas.getContext("2d");
      if (!ctx || typeof Path2D !== "function") { ctx = null; self.postMessage({ t: "stop", why: "context" }); return; }
      const ink = (v, f) => (Array.isArray(v) && v.length === 3 ? v.map((q) => Math.max(0, Math.min(255, Math.round(Number(q) || 0)))) : f);
      snow = ink(m.snow, snow); cool = ink(m.cool, cool); dark = ink(m.dark, dark);
      state = (Number(m.seed) | 0) || 1;
      still = m.still === true;
      ground = m.ground === true;
      if (ground) gale = L.GALE_MIN + L.GALE_SPAN * Math.max(0, Math.min(1, Number(m.rough) || 0));
      if (m.padTop > 0) PT = m.padTop;
      if (m.sillTop > 0) ST = m.sillTop;
      if (m.drape > 0) DRAPE = m.drape;
      governed = m.govern !== false;
      paint();
      fit(Number(m.w) || 1, Number(m.h) || 1, Number(m.dpr) || 1);
      gustAt = L.GUST_GAP_MIN * 0.5 + L.GUST_GAP_SPAN * rand() * 0.5;
    } else if (m.t === "size" && ctx) {
      fit(Number(m.w) || 1, Number(m.h) || 1, Number(m.dpr) || DPR);
      for (const g of ledges.values()) shape(g);
      if (!running) settle();
    } else if (m.t === "ledges" && ctx) {
      take(m.list, m.y);
    } else if (m.t === "scroll" && ctx) {
      scrollY = Number(m.y) || 0;
      index();
    } else if (m.t === "ptr") {
      const at = performance.now();
      if (m.x === undefined || m.x === null) { ptrAt = -1; return; }
      if (ptrAt >= 0 && at - ptrAt < 120 && at > ptrAt) { const k = 1000 / (at - ptrAt); ptrVx = (m.x - ptrX) * k; ptrVy = (m.y - ptrY) * k; } else { ptrVx = 0; ptrVy = 0; }
      ptrX = m.x; ptrY = m.y; ptrAt = at;
    } else if (m.t === "run") {
      if (m.still !== undefined) still = m.still === true;
      run(m.on, m.fresh === true);
    } else if (m.t === "freeze" && ctx) {
      frozen = m.on !== false;
      if (frozen) {
        const fill = Math.max(0, Math.min(1, Number(m.fill)));
        for (const g of ledges.values()) { for (let c = 0; c <= g.cells; c++) g.h[c] = g.max[c] * fill; g.dirty = true; }
        run(false, false);
      }
    } else if (m.t === "stats") {
      const caplist = [];
      for (const g of ledges.values()) {
        let hi = 0, top = 0, over = 0;
        for (let c = 0; c <= g.cells; c++) { if (g.h[c] > hi) hi = g.h[c]; if (g.max[c] > top) top = g.max[c]; if (g.h[c] > g.max[c] + 1e-4) over++; }
        caplist.push({ id: g.id, kind: g.kind, w: g.w, r: g.r, cells: g.cells, hi, top, over, on: g.on, fixed: g.fixed, px: g.off ? [g.off.width, g.off.height] : null });
      }
      self.postMessage({ t: "stats", ask: m.ask, n, near, heroes, frames, skipped, landed, culled, shed, drifts, sparks, capDraws, running, stopped, still, frozen, strikes, wind, w: W, h: H, k: K, px: canvas ? [canvas.width, canvas.height] : null, level: Array.from(level), start: Array.from(start), slots, caps: caplist, limits: L });
    }
  });
})();
