(() => {
  "use strict";
  const page = typeof document === "undefined" ? null : document.getElementById("fxSnow").scene;
  const say = page ? page.hear : (m) => self.postMessage(m);
  const L = Object.freeze({
    AREA: 9000, MIN: 32, MAX: 340, DEPTH_POWER: 1.7, BUCKETS: 6, MARGIN: 14, SPRITE: 48,
    FRAME_MS: 33, FRAME_SLACK_MS: 4, MAX_DT: 0.05, MAX_PIXELS: 2200000,
    R_FAR: 0.36, R_NEAR: 1.8, V_FAR: 7.7, V_NEAR: 34, A_FAR: 0.08, A_NEAR: 0.31,
    SWAY_FAR: 5, SWAY_NEAR: 20, SWAY_HZ_MIN: 0.35, SWAY_HZ_SPAN: 0.65, WIND_FAR: 0.35,
    WIND_A: 8, WIND_A_HZ: 0.045, WIND_B: 5, WIND_B_HZ: 0.011, WIND_B_PHASE: 1.9,
    GUST_GAP_MIN: 16, GUST_GAP_SPAN: 26, GUST_DUR_MIN: 2.6, GUST_DUR_SPAN: 2.2, GUST_AMP_MIN: 42, GUST_AMP_SPAN: 30,
    WAKE_R: 96, WAKE_PULL: 0.55, WAKE_MIN: 60, WAKE_MAX: 900, IMPULSE_TAU: 0.9, IMPULSE_MAX: 180,
    SLOW_MS: 45, PAUSE_MS: 250, WINDOW: 90, STRIKES: 2,
  });
  const TAU = Math.PI * 2, column = () => new Float32Array(L.MAX);
  const x = column(), y = column(), d = column(), vy = column(), sw = column(), fr = column(), ph = column(), zf = column(), ux = column(), uy = column();
  const start = new Uint16Array(L.BUCKETS + 1), level = new Float32Array(L.BUCKETS);
  let canvas = null, ctx = null, sprite = null, snow = [255, 255, 255];
  let W = 0, H = 0, K = 1, DPR = 1, n = 0, t = 0, state = 1, wind = 0, gustAt = 0, gustDur = 1, gustAmp = 0;
  let running = false, queued = false, still = false, stopped = false, live = false, governed = true, lastRaf = -1, lastDraw = -1, frames = 0, skipped = 0, sum = 0, cnt = 0, strikes = 0;
  let ptrX = -1, ptrY = -1, ptrVx = 0, ptrVy = 0, ptrAt = -1;

  const rand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let r = Math.imul(state ^ (state >>> 15), 1 | state);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const raf = typeof self.requestAnimationFrame === "function" ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16);
  const countFor = (w, h) => Math.max(L.MIN, Math.min(L.MAX, Math.round((w * h) / L.AREA)));
  const tint = (a) => "rgba(" + snow[0] + "," + snow[1] + "," + snow[2] + "," + a + ")";

  function scatter(count) {
    n = count;
    for (let i = 0; i < n; i++) {
      const z = Math.pow((i + rand()) / n, L.DEPTH_POWER);
      x[i] = rand() * W;
      y[i] = rand() * (H + L.MARGIN) - L.MARGIN;
      d[i] = 2 * (L.R_FAR + (L.R_NEAR - L.R_FAR) * z);
      vy[i] = (L.V_FAR + (L.V_NEAR - L.V_FAR) * z) * (0.85 + 0.3 * rand());
      sw[i] = L.SWAY_FAR + (L.SWAY_NEAR - L.SWAY_FAR) * z;
      fr[i] = (L.SWAY_HZ_MIN + L.SWAY_HZ_SPAN * rand()) * TAU;
      ph[i] = rand() * TAU;
      zf[i] = L.WIND_FAR + (1 - L.WIND_FAR) * z;
      ux[i] = 0; uy[i] = 0;
    }
    for (let b = 0; b < L.BUCKETS; b++) {
      start[b] = Math.round((n * b) / L.BUCKETS);
      level[b] = L.A_FAR + (L.A_NEAR - L.A_FAR) * Math.pow((b + 0.5) / L.BUCKETS, L.DEPTH_POWER);
    }
    start[L.BUCKETS] = n;
  }

  function paint() {
    const s = L.SPRITE, c = page ? document.createElement("canvas") : new OffscreenCanvas(s, s);
    c.width = c.height = s;
    const g = c.getContext("2d"), grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [at, a] of [[0, 1], [0.25, 0.78], [0.5, 0.37], [0.75, 0.1], [1, 0]]) grad.addColorStop(at, tint(a));
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    sprite = c;
  }

  function fit(w, h, dpr) {
    DPR = dpr;
    const k = Math.min(1, Math.sqrt(L.MAX_PIXELS / Math.max(1, w * h)));
    const same = W === w && H === h && K === k;
    W = w; H = h; K = k;
    if (!same) { canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k)); }
    ctx.setTransform(K, 0, 0, K, 0, 0);
    if (!same || !n) scatter(countFor(w, h));
  }

  function govern(gap) {
    if (!governed || gap > L.PAUSE_MS) { sum = 0; cnt = 0; return; }
    sum += gap;
    if (++cnt < L.WINDOW) return;
    const mean = sum / cnt;
    sum = 0; cnt = 0;
    if (mean <= L.SLOW_MS) { strikes = 0; return; }
    strikes++;
    if (strikes >= L.STRIKES) {
      stopped = true;
      run(false, false);
      say({ t: "stop", why: "slow" });
    } else scatter(Math.max(L.MIN, n >> 1));
  }

  function frame(now) {
    queued = false;
    if (!running) return;
    queued = true;
    raf(frame);
    if (lastRaf >= 0) govern(now - lastRaf);
    lastRaf = now;
    if (!running) return;
    if (lastDraw >= 0 && now - lastDraw < L.FRAME_MS - L.FRAME_SLACK_MS) { skipped++; return; }
    const dt = lastDraw < 0 ? 0 : Math.min(L.MAX_DT, (now - lastDraw) / 1000);
    lastDraw = now;
    t += dt;
    if (t >= gustAt + gustDur) { gustAt = t + L.GUST_GAP_MIN + L.GUST_GAP_SPAN * rand(); gustDur = L.GUST_DUR_MIN + L.GUST_DUR_SPAN * rand(); gustAmp = (rand() < 0.5 ? -1 : 1) * (L.GUST_AMP_MIN + L.GUST_AMP_SPAN * rand()); }
    const gu = t > gustAt && t < gustAt + gustDur ? Math.sin(((t - gustAt) / gustDur) * Math.PI) : 0;
    wind = L.WIND_A * Math.sin(t * L.WIND_A_HZ * TAU) + L.WIND_B * Math.sin(t * L.WIND_B_HZ * TAU + L.WIND_B_PHASE) + gustAmp * gu * gu;
    const m = L.MARGIN, span = W + 2 * m, decay = Math.exp(-dt / L.IMPULSE_TAU), r2 = L.WAKE_R * L.WAKE_R;
    const wake = ptrAt >= 0 && now - ptrAt < 140 ? Math.hypot(ptrVx, ptrVy) : 0, pull = wake > L.WAKE_MIN ? Math.min(1, wake / L.WAKE_MAX) * L.WAKE_PULL : 0;
    ctx.clearRect(0, 0, W, H);
    for (let b = 0; b < L.BUCKETS; b++) {
      ctx.globalAlpha = level[b];
      for (let i = start[b], e = start[b + 1]; i < e; i++) {
        if (pull) {
          const ax = x[i] - ptrX, ay = y[i] - ptrY, q = ax * ax + ay * ay;
          if (q < r2) {
            const f = (1 - q / r2) * pull * zf[i];
            ux[i] += (ptrVx * f - ux[i]) * 0.35; uy[i] += (ptrVy * f - uy[i]) * 0.35;
            const len = Math.hypot(ux[i], uy[i]);
            if (len > L.IMPULSE_MAX) { ux[i] *= L.IMPULSE_MAX / len; uy[i] *= L.IMPULSE_MAX / len; }
          }
        }
        let px = x[i] + (wind * zf[i] + Math.sin(ph[i] + t * fr[i]) * sw[i] + ux[i]) * dt, py = y[i] + (vy[i] + uy[i]) * dt;
        ux[i] *= decay; uy[i] *= decay;
        if (py > H + m) { py = -m; px = rand() * W; }
        if (px > W + m) px -= span; else if (px < -m) px += span;
        x[i] = px; y[i] = py;
        ctx.drawImage(sprite, px - d[i] * 0.5, py - d[i] * 0.5, d[i], d[i]);
      }
    }
    ctx.globalAlpha = 1;
    frames++;
    if (!live) { live = true; say({ t: "live" }); }
  }

  function run(on, fresh) {
    if (fresh) { stopped = false; strikes = 0; sum = 0; cnt = 0; }
    const go = Boolean(on) && !stopped && !still && ctx !== null;
    if (go === running) return;
    running = go;
    lastRaf = -1; lastDraw = -1;
    if (running && !queued) { queued = true; raf(frame); }
    if (!running && ctx) ctx.clearRect(0, 0, W, H);
  }

  const told = (m) => {
    if (m.t === "init" && !ctx) {
      canvas = m.canvas;
      ctx = canvas.getContext("2d");
      if (!ctx) { say({ t: "stop", why: "context" }); return; }
      if (Array.isArray(m.snow) && m.snow.length === 3) snow = m.snow.map((q) => Math.max(0, Math.min(255, Math.round(Number(q) || 0))));
      state = (Number(m.seed) | 0) || 1;
      still = m.still === true;
      governed = m.govern !== false;
      paint();
      fit(Number(m.w) || 1, Number(m.h) || 1, Number(m.dpr) || 1);
      gustAt = L.GUST_GAP_MIN * 0.5 + L.GUST_GAP_SPAN * rand() * 0.5;
    } else if (m.t === "size" && ctx) {
      fit(Number(m.w) || 1, Number(m.h) || 1, Number(m.dpr) || DPR);
    } else if (m.t === "ptr") {
      const at = performance.now();
      if (m.x === undefined || m.x === null) { ptrAt = -1; return; }
      if (ptrAt >= 0 && at - ptrAt < 120 && at > ptrAt) { const k = 1000 / (at - ptrAt); ptrVx = (m.x - ptrX) * k; ptrVy = (m.y - ptrY) * k; } else { ptrVx = 0; ptrVy = 0; }
      ptrX = m.x; ptrY = m.y; ptrAt = at;
    } else if (m.t === "run") {
      if (m.still !== undefined) still = m.still === true;
      run(m.on, m.fresh === true);
    } else if (m.t === "stats") {
      say({ t: "stats", ask: m.ask, n, frames, skipped, running, stopped, still, strikes, wind, w: W, h: H, k: K, px: canvas ? [canvas.width, canvas.height] : null, level: Array.from(level), start: Array.from(start), d: m.all ? Array.from(d.subarray(0, n)) : null, x: m.all ? Array.from(x.subarray(0, n)) : null, y: m.all ? Array.from(y.subarray(0, n)) : null, limits: L });
    }
  };
  if (page) { page.postMessage = told; page.kept.forEach(told); } else self.addEventListener("message", (e) => told(e.data || {}));
})();
