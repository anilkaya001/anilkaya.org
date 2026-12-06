(() => {
  "use strict";
  const ENCODE_STEPS = 1024;
  const decode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const encode = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const hash = (i) => {
    let r = Math.imul(i | 0, 0x9e3779b1) ^ 0x85ebca6b;
    r = Math.imul(r ^ (r >>> 15), 0x2c1b3c6d);
    r = Math.imul(r ^ (r >>> 12), 0x297a2d39);
    return ((r ^ (r >>> 15)) >>> 0) / 4294967296;
  };
  const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));
  const threshold = (x, y) => {
    const a = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
    return a - Math.floor(a);
  };
  function encodeTable() {
    const table = new Float64Array(ENCODE_STEPS + 2);
    for (let k = 0; k < table.length; k++) table[k] = 255 * encode(Math.min(1, (k / ENCODE_STEPS) ** 2));
    return table;
  }
  function codeOf(v, i, j, c, table, dither) {
    const s = Math.sqrt(v <= 0 ? 0 : v >= 1 ? 1 : v) * ENCODE_STEPS, k = s | 0;
    return Math.floor(table[k] + (table[k + 1] - table[k]) * (s - k) + (dither ? threshold(i + 5 * c, j + 3 * c) : 0.5));
  }
  function ambient(v, field) {
    const s = field.base;
    let i = 1;
    while (i < s.length - 1 && v > s[i].at) i++;
    const a = s[i - 1], b = s[i], k = Math.min(1, Math.max(0, (v - a.at) / (b.at - a.at)));
    const out = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const lo = decode(a.rgb[c] / 255); out[c] = lo + (decode(b.rgb[c] / 255) - lo) * k; }
    return out;
  }
  function bulbAt(d2, bulb, reach) {
    const far = reach * reach;
    if (d2 >= far) return 0;
    const d = Math.sqrt(d2), s = 1 - d2 / far;
    const core = d <= bulb.r - bulb.edge ? 1 : d >= bulb.r + bulb.edge ? 0 : 0.5 - 0.5 * Math.sin(1.5707963267948966 * (d - bulb.r) / bulb.edge);
    return core + bulb.glow * s * s * lamp(d2 / (bulb.halo * bulb.halo));
  }
  function twinkle(bulb, t, g) {
    if (!(bulb.rate > 0)) return 1;
    const turn = bulb.rate * t + bulb.phase, x = (turn - Math.floor(turn)) / g.dip;
    return x >= 1 ? 1 : 1 - g.depth * (0.5 - 0.5 * Math.cos(6.283185307179586 * x));
  }
  function fieldOf(list) {
    if (!Array.isArray(list) || list[0] !== 1 || list.some((v) => typeof v !== "number" || v !== v)) return null;
    let at = 1;
    const take = (n) => { at += n; return list.slice(at - n, at); };
    const base = [], emitters = [], strings = [], palette = [];
    for (let n = take(1)[0]; n > 0; n--) { const [p, r, g, b] = take(4); base.push({ at: p, rgb: [r, g, b] }); }
    for (let n = take(1)[0]; n > 0; n--) { const [x, y, rx, ry, r, g, b, power] = take(8); emitters.push({ x, y, rx, ry, rgb: [r, g, b], power }); }
    const [flux, height, limit, area, most, seed, low, high, skew, sigma] = take(10);
    const stars = { area, most, seed, low, high, skew, sigma, cold: take(3), warm: take(3) };
    const [reach, depth, slow, fast, dip, jitter, sown, rise] = take(8);
    for (let n = take(1)[0]; n > 0; n--) { const [span, shift, top, sag, deep, droop, pitch, drop, core, edge, glow, halo, power, every] = take(14); strings.push({ span, shift, top, sag, most: deep, droop, pitch, drop, core, edge, glow, halo, power, every }); }
    for (let n = take(1)[0]; n > 0; n--) palette.push(take(3));
    if (at !== list.length || base.length < 2 || !palette.length) return null;
    return { base, emitters, flux, height, limit, stars, garland: { reach, depth, slow, fast, dip, jitter, seed: sown, rise, strings, palette } };
  }
  function layout(cols, rows, w, h, field) {
    const s = field.stars, g = field.garland, stars = [], bulbs = [];
    const count = Math.min(s.most, Math.round((w * h) / s.area));
    for (let n = 0; n < count; n++) {
      const k = s.seed + n * 4, peak = s.low * Math.pow(s.high / s.low, Math.pow(hash(k + 2), s.skew)), tone = hash(k + 3), rgb = [0, 0, 0];
      for (let c = 0; c < 3; c++) { const cold = decode(s.cold[c] / 255); rgb[c] = peak * (cold + (decode(s.warm[c] / 255) - cold) * tone); }
      stars.push({ x: Math.min(cols - 1, Math.floor(hash(k) * cols)), y: Math.min(rows - 1, Math.floor(hash(k + 1) * rows)), rgb });
    }
    let id = 0, low = 0;
    for (const r of g.strings) {
      const spans = Math.max(1, Math.round(w / r.span)), len = w / spans, sag = Math.min(r.most, len * r.sag), top = Math.cosh(r.droop), cuts = 240, arc = [0];
      const dip = (q) => sag * (top - Math.cosh(r.droop * (2 * q - 1))) / (top - 1);
      for (let i = 1; i <= cuts; i++) arc.push(arc[i - 1] + Math.hypot(len / cuts, dip(i / cuts) - dip((i - 1) / cuts)));
      const each = Math.max(1, Math.round(arc[cuts] / r.pitch)), gap = arc[cuts] / each;
      for (let n = -1; n <= spans; n++) for (let b = 0; b < each; b++, id++) {
        const want = (b + 0.5) * gap, k = g.seed + id * 5, tone = g.palette[id % g.palette.length], rgb = [0, 0, 0];
        let i = 1;
        while (i < cuts && arc[i] < want) i++;
        const q = (i - 1 + (want - arc[i - 1]) / (arc[i] - arc[i - 1])) / cuts, x = (n + r.shift + q) * len, lit = r.power * (1 - g.jitter + 2 * g.jitter * hash(k + 1));
        if (x < -g.reach || x > w + g.reach) continue;
        for (let c = 0; c < 3; c++) rgb[c] = lit * decode(tone[c] / 255);
        bulbs.push({ x, y: r.top + dip(q) + r.drop, r: r.core * (1 - g.jitter + 2 * g.jitter * hash(k + 2)), edge: r.edge, glow: r.glow, halo: r.halo, rate: id % r.every === 0 ? g.slow + (g.fast - g.slow) * hash(k + 3) : 0, phase: hash(k + 4), rgb });
      }
      low = Math.max(low, r.top + sag + r.drop);
    }
    return { cols, rows, w, h, stars, bulbs, strip: Math.min(rows, Math.max(0, Math.ceil((low + g.reach) * rows / h) + 1)) };
  }
  function painter(scene, field) {
    const { cols, rows, w, h, stars, bulbs, strip } = scene, g = field.garland;
    const table = encodeTable(), hh = field.height * field.height, far = 2 * field.stars.sigma * field.stars.sigma, sx = w / cols, sy = h / rows;
    const pools = field.emitters.map((e) => ({ x: e.x, y: e.y, rx: e.rx, ry: e.ry, k: field.flux * e.power, c: [decode(e.rgb[0] / 255), decode(e.rgb[1] / 255), decode(e.rgb[2] / 255)] }));
    const byRow = new Map();
    for (const s of stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = s.x + dx, y = s.y + dy, k = Math.exp(-(dx * dx + dy * dy) / far);
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      if (!byRow.has(y)) byRow.set(y, []);
      byRow.get(y).push(x, k * s.rgb[0], k * s.rgb[1], k * s.rgb[2]);
    }
    const line = new Float64Array(cols * 3), base = new Float32Array(cols * strip * 3), work = new Float32Array(cols * strip * 3);
    const kernels = bulbs.map((b) => {
      const x0 = Math.max(0, Math.floor((b.x - g.reach) / sx)), x1 = Math.min(cols - 1, Math.ceil((b.x + g.reach) / sx));
      const y0 = Math.max(0, Math.floor((b.y - g.reach) / sy)), y1 = Math.min(strip - 1, Math.ceil((b.y + g.reach) / sy));
      const wide = Math.max(0, x1 - x0 + 1), tall = Math.max(0, y1 - y0 + 1), k = new Float32Array(wide * tall);
      for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) {
        const dx = (x0 + i + 0.5) * sx - b.x, dy = (y0 + j + 0.5) * sy - b.y;
        k[j * wide + i] = bulbAt(dx * dx + dy * dy, b, g.reach);
      }
      return { x0, y0, wide, tall, k, lit: 0 };
    });
    const seal = (pixels, x0, y0, x1, y1, dither) => {
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const at = (j * cols + i) * 3, to = (j * cols + i) * 4;
        pixels[to] = codeOf(work[at], i, j, 0, table, dither);
        pixels[to + 1] = codeOf(work[at + 1], i, j, 1, table, dither);
        pixels[to + 2] = codeOf(work[at + 2], i, j, 2, table, dither);
        pixels[to + 3] = 255;
      }
    };
    const add = (n, by) => {
      const q = kernels[n], rgb = bulbs[n].rgb;
      for (let j = 0; j < q.tall; j++) for (let i = 0; i < q.wide; i++) {
        const k = by * q.k[j * q.wide + i], at = ((q.y0 + j) * cols + q.x0 + i) * 3;
        if (k === 0) continue;
        work[at] += k * rgb[0];
        work[at + 1] += k * rgb[1];
        work[at + 2] += k * rgb[2];
      }
    };
    const glow = (pixels, t, gain, dither) => {
      work.set(base);
      for (let n = 0; n < bulbs.length; n++) {
        kernels[n].lit = gain > 0 ? gain * twinkle(bulbs[n], t, g) : 0;
        if (kernels[n].lit > 0) add(n, kernels[n].lit);
      }
      if (strip > 0) seal(pixels, 0, 0, cols - 1, strip - 1, dither);
    };
    const frame = (pixels, t, gain, dither) => {
      for (let j = 0; j < rows; j++) {
        const v = (j + 0.5) / rows, a = ambient(v, field), spots = byRow.get(j);
        for (let i = 0; i < cols; i++) {
          const u = (i + 0.5) / cols;
          let r = a[0], gr = a[1], b = a[2];
          for (let p = 0; p < pools.length; p++) {
            const e = pools[p], dx = (u - e.x) / e.rx, dy = (v - e.y) / e.ry, f = e.k * lamp((dx * dx + dy * dy) / hh);
            r += f * e.c[0];
            gr += f * e.c[1];
            b += f * e.c[2];
          }
          line[i * 3] = r;
          line[i * 3 + 1] = gr;
          line[i * 3 + 2] = b;
        }
        if (spots) for (let n = 0; n < spots.length; n += 4) {
          line[spots[n] * 3] += spots[n + 1];
          line[spots[n] * 3 + 1] += spots[n + 2];
          line[spots[n] * 3 + 2] += spots[n + 3];
        }
        if (j < strip) { base.set(line, j * cols * 3); continue; }
        for (let i = 0; i < cols; i++) {
          const to = (j * cols + i) * 4;
          pixels[to] = codeOf(line[i * 3], i, j, 0, table, dither);
          pixels[to + 1] = codeOf(line[i * 3 + 1], i, j, 1, table, dither);
          pixels[to + 2] = codeOf(line[i * 3 + 2], i, j, 2, table, dither);
          pixels[to + 3] = 255;
        }
      }
      glow(pixels, t, gain, dither);
    };
    const flick = (pixels, t, gain, dither, slack) => {
      let x0 = cols, y0 = strip, x1 = -1, y1 = -1;
      for (let n = 0; n < bulbs.length; n++) {
        const q = kernels[n], lit = gain > 0 ? gain * twinkle(bulbs[n], t, g) : 0;
        if (Math.abs(lit - q.lit) <= slack || q.wide === 0 || q.tall === 0) continue;
        add(n, lit - q.lit);
        q.lit = lit;
        seal(pixels, q.x0, q.y0, q.x0 + q.wide - 1, q.y0 + q.tall - 1, dither);
        x0 = Math.min(x0, q.x0);
        y0 = Math.min(y0, q.y0);
        x1 = Math.max(x1, q.x0 + q.wide - 1);
        y1 = Math.max(y1, q.y0 + q.tall - 1);
      }
      return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    };
    return { strip, frame, glow, flick };
  }
  function gridOf(w, h, field) {
    const k = Math.min(1, Math.sqrt(field.limit / (Math.max(1, w) * Math.max(1, h))));
    return { cols: Math.max(1, Math.round(w * k)), rows: Math.max(1, Math.round(h * k)) };
  }
  if (typeof document === "undefined") {
    const TICK_MS = 80, SLACK = 0.004, MAX_DT = 0.25, REFRESH = 900;
    let canvas = null, ctx = null, field = null, scene = null, paint = null, band = null;
    let W = 1, H = 1, lit = false, still = false, paused = false, frozen = false, running = false;
    let gain = 0, t = 0, timer = 0, last = -1, since = 0, ticks = 0, draws = 0, drawMs = 0, tickMs = 0;
    const draw = () => {
      const at = performance.now(), g = gridOf(W, H, field);
      scene = layout(g.cols, g.rows, W, H, field);
      paint = painter(scene, field);
      const full = new ImageData(g.cols, g.rows);
      paint.frame(full.data, t, gain, true);
      band = paint.strip > 0 ? new ImageData(g.cols, paint.strip) : null;
      if (band) band.data.set(full.data.subarray(0, band.data.length));
      if (canvas.width !== g.cols || canvas.height !== g.rows) { canvas.width = g.cols; canvas.height = g.rows; }
      ctx.putImageData(full, 0, 0);
      since = 0;
      draws++;
      drawMs = performance.now() - at;
      self.postMessage({ t: "drawn", w: W, h: H, cols: g.cols, rows: g.rows });
    };
    const shine = () => {
      if (!band) return;
      paint.glow(band.data, t, gain, true);
      ctx.putImageData(band, 0, 0);
      since = 0;
    };
    const step = () => {
      timer = 0;
      if (!running) return;
      const now = performance.now(), dt = last < 0 ? 0 : Math.min(MAX_DT, (now - last) / 1000), want = lit ? 1 : 0, moved = gain !== want;
      last = now;
      t += dt;
      if (moved) { const by = field.garland.rise > 0 ? dt / field.garland.rise : 1; gain = want > gain ? Math.min(want, gain + by) : Math.max(want, gain - by); }
      if (moved || ++since >= REFRESH) shine();
      else if (band) { const d = paint.flick(band.data, t, gain, true, SLACK); if (d) ctx.putImageData(band, 0, 0, d[0], d[1], d[2], d[3]); }
      ticks++;
      tickMs += (performance.now() - now - tickMs) * 0.1;
      if (!lit && gain === 0) { running = false; return; }
      timer = setTimeout(step, TICK_MS);
    };
    const go = () => {
      if (!scene || frozen) return;
      const want = lit ? 1 : 0;
      if (still || paused) {
        if (timer) { clearTimeout(timer); timer = 0; }
        running = false;
        if (still && gain !== want) { gain = want; shine(); }
        return;
      }
      if (!running && (lit || gain !== want)) { running = true; last = -1; timer = setTimeout(step, TICK_MS); }
    };
    self.addEventListener("message", (e) => {
      const m = e.data || {};
      if (m.t === "init" && !ctx) {
        field = fieldOf(m.list);
        canvas = m.canvas;
        ctx = field && canvas ? canvas.getContext("2d", { alpha: false }) : null;
        if (!ctx || typeof ImageData !== "function") { ctx = null; self.postMessage({ t: "stop" }); return; }
        W = Math.max(1, Number(m.w) || 1);
        H = Math.max(1, Number(m.h) || 1);
        lit = m.lit === true;
        still = m.still === true;
        paused = m.hidden === true;
        if (still && lit) gain = 1;
        draw();
        go();
      } else if (!ctx) {
        return;
      } else if (m.t === "size") {
        W = Math.max(1, Number(m.w) || 1);
        H = Math.max(1, Number(m.h) || 1);
        draw();
      } else if (m.t === "scene") {
        lit = m.lit === true;
        still = m.still === true;
        paused = m.hidden === true;
        go();
      } else if (m.t === "freeze") {
        frozen = true;
        running = false;
        if (timer) { clearTimeout(timer); timer = 0; }
        t = Number(m.at) || 0;
        gain = Math.max(0, Math.min(1, Number(m.gain)));
        draw();
      } else if (m.t === "stats") {
        self.postMessage({ t: "stats", ask: m.ask, w: W, h: H, cols: scene.cols, rows: scene.rows, strip: scene.strip, bulbs: scene.bulbs.length, stars: scene.stars.length, lit, still, paused, frozen, running, gain, time: t, ticks, draws, drawMs, tickMs });
      }
    });
    return;
  }
  const c = document.getElementById("fxGround");
  if (!c) return;
  const body = document.body;
  const able = typeof Worker === "function" && typeof c.transferControlToOffscreen === "function";
  const NONE = ["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"].map((q) => matchMedia(q));
  const STILL = matchMedia("(prefers-reduced-motion: reduce)");
  const LATE_MS = 140;
  const none = () => NONE.some((m) => m.matches);
  const size = () => ({ w: c.clientWidth, h: c.clientHeight });
  let w = null, dead = false, late = 0, sent = "";
  const tell = () => { if (w) w.postMessage({ t: "scene", lit: body.dataset.snow === "on", still: STILL.matches, hidden: document.hidden || none() }); };
  const fit = () => {
    const s = size(), now = s.w + "x" + s.h;
    if (!w || now === sent || s.w < 1 || s.h < 1) return;
    sent = now;
    w.postMessage({ t: "size", w: s.w, h: s.h });
  };
  const begin = () => {
    const list = getComputedStyle(body).getPropertyValue("--gl-field").trim().split(/\s+/).map(Number), s = size();
    if (list.length < 8 || list.some((v) => v !== v) || s.w < 1 || s.h < 1) return;
    const off = c.transferControlToOffscreen();
    w = new Worker(c.dataset.src);
    w.onmessage = (e) => {
      const m = e.data || {};
      if (m.t === "drawn") { if (!dead && !none()) body.dataset.ground = "on"; c.dispatchEvent(new CustomEvent("ground:drawn", { detail: m })); }
      else if (m.t === "stop") { dead = true; body.dataset.ground = "off"; }
      else if (m.t === "stats") c.dispatchEvent(new CustomEvent("ground:stats", { detail: m }));
    };
    w.onerror = () => { dead = true; body.dataset.ground = "off"; };
    sent = s.w + "x" + s.h;
    w.postMessage({ t: "init", canvas: off, list, lit: body.dataset.snow === "on", still: STILL.matches, hidden: document.hidden, w: s.w, h: s.h }, [off]);
    new MutationObserver(tell).observe(body, { attributes: true, attributeFilter: ["data-snow"] });
    if (typeof ResizeObserver === "function") new ResizeObserver(() => { clearTimeout(late); late = setTimeout(fit, LATE_MS); }).observe(c);
  };
  const sync = () => {
    if (dead || !able) return;
    if (none()) { body.dataset.ground = "off"; tell(); return; }
    if (!w) { begin(); return; }
    body.dataset.ground = "on";
    fit();
    tell();
  };
  for (const m of [...NONE, STILL]) m.addEventListener("change", sync);
  document.addEventListener("visibilitychange", tell);
  c.addEventListener("ground:ask", (e) => { if (w) w.postMessage(Object.assign({ t: "stats" }, e.detail || {})); });
  const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 200);
  if (document.readyState === "complete") idle(sync);
  else window.addEventListener("load", () => idle(sync), { once: true });
})();
