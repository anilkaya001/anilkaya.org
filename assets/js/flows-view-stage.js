(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.viewStage) return;
  const { cssVar, clamp } = UI;

  const TOKENS = {
    light: ["--white-hot", "--num-ice-a"], ice: ["--ice", "--num-ice-b"], amber: ["--warn"], up: ["--up"], down: ["--down"],
    call: ["--lvl-call", "--up"], put: ["--lvl-put", "--down"], one: ["--label-1"], two: ["--label-2"], three: ["--label-3"], ground: ["--surface-0"],
  };
  const GLASS = Object.freeze({ INDEX: 1.5168, STEPS: 32, KEY: Object.freeze([-0.56, -0.828]), FILL: Object.freeze([0.8, -0.6]) });
  const STOPS = 30;

  const BEVEL = (() => {
    const out = new Float64Array(GLASS.STEPS + 1);
    for (let i = 1; i < GLASS.STEPS; i++) {
      const v = 1 - i / GLASS.STEPS, deep = Math.sqrt(1 - v * v), tilt = Math.atan(v / deep);
      out[i] = deep * Math.tan(tilt - Math.asin(Math.sin(tilt) / GLASS.INDEX));
    }
    return out;
  })();
  function bend(u) {
    if (!(u > 0 && u < 1)) return 0;
    const k = u * GLASS.STEPS, i = Math.floor(k);
    return BEVEL[i] + (BEVEL[i + 1] - BEVEL[i]) * (k - i);
  }

  const SYSTEM = { light: "Highlight", ice: "Highlight", amber: "CanvasText", up: "CanvasText", down: "CanvasText", call: "CanvasText", put: "CanvasText", one: "CanvasText", two: "CanvasText", three: "CanvasText", ground: "Canvas" };
  const forced = window.matchMedia("(forced-colors: active)");

  function palette() {
    const c = document.createElement("canvas").getContext("2d"), css = getComputedStyle(document.body), probe = document.createElement("i"), out = { flat: forced.matches };
    probe.hidden = true;
    document.body.append(probe);
    for (const [key, names] of Object.entries(TOKENS)) {
      if (out.flat) probe.style.color = SYSTEM[key];
      c.fillStyle = out.flat ? getComputedStyle(probe).color : names.map((name) => css.getPropertyValue(name).trim()).find(Boolean) || cssVar("--label-1");
      const v = String(c.fillStyle), m = v[0] === "#" ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) : (v.match(/[\d.]+/g) || []).map(Number);
      out[key] = { r: m[0] || 0, g: m[1] || 0, b: m[2] || 0, a: m.length > 3 ? m[3] : 1 };
    }
    probe.remove();
    return out;
  }
  const ink = (c, a = 1) => `rgb(${c.r} ${c.g} ${c.b} / ${Math.round(clamp(a * c.a, 0, 1) * 1e4) / 1e4})`;

  function niceStep(span, count) {
    const raw = span / Math.max(1, count), p = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * p) return m * p;
    return 10 * p;
  }

  function layout(W, H, { head = 0, foot = 0 } = {}) {
    const phone = W < 620, axis = phone ? 40 : 46, top = head + (phone ? 38 : 46), payBot = H - foot - (phone ? 18 : 22);
    const room = Math.max(120, payBot - top - axis), pay = Math.round(room * (phone ? 0.34 : 0.36)), base = payBot - pay - axis, ticks = base + (phone ? 30 : 34);
    return { W, H, phone, x0: 0, x1: W, pad: phone ? 12 : 16, top, base, axis, ticks, crest: ticks + 14, payTop: base + axis, payBot, font: phone ? 11 : 12 };
  }

  function spread(items, gap, lo, hi) {
    let row = items.slice().sort((a, b) => a.x - b.x || a.rank - b.rank);
    const wide = () => row.reduce((s, m) => s + m.w, 0) + gap * (row.length - 1);
    while (row.length > 1 && wide() > hi - lo) { const out = row.reduce((a, b) => (b.rank > a.rank ? b : a)); row = row.filter((m) => m !== out); }
    const off = [], blocks = [], most = hi - wide();
    let run = 0, i = 0;
    for (const m of row) { off.push(run + m.w / 2); run += m.w + gap; }
    row.forEach((m, k) => {
      let b = { w: m.pull, s: m.pull * (m.x - off[k]), n: 1 };
      while (blocks.length && blocks[blocks.length - 1].s / blocks[blocks.length - 1].w > b.s / b.w) { const a = blocks.pop(); b = { w: a.w + b.w, s: a.s + b.s, n: a.n + b.n }; }
      blocks.push(b);
    });
    for (const b of blocks) for (let k = 0; k < b.n; k++, i++) row[i] = { ...row[i], at: clamp(b.s / b.w, lo, Math.max(lo, most)) + off[i] };
    return row;
  }

  function create(host, canvas) {
    const g = canvas.getContext("2d");
    let L = layout(1, 1), P = palette(), S = new Float64Array(0), n = 0, lo = 1, hi = 2, dpr = 1, texel = 3, boxes = [], face = cssVar("--font-text");
    let market = S, yours = S, payY = S, idealY = S;
    const sheet = (low) => { const c = document.createElement("canvas"); return { c, g: c.getContext("2d", { willReadFrequently: true }), key: "", low, y: 0 }; };
    const halo = { yours: sheet(false), gap: sheet(false), rim: sheet(false), amber: sheet(false), ideal: sheet(true), gain: sheet(true), loss: sheet(true) };
    const widths = new Map(), font = (weight, size = L.font) => `${weight} ${size}px ${face}`;

    const xOf = (p) => L.x0 + (p - lo) / (hi - lo) * (L.x1 - L.x0);
    const priceAt = (x) => lo + (x - L.x0) / (L.x1 - L.x0) * (hi - lo);
    const px = (i) => L.x0 + (L.x1 - L.x0) * i / n;
    const at = (ys, x) => { const k = clamp((x - L.x0) / (L.x1 - L.x0) * n, 0, n), i = Math.min(n - 1, Math.floor(k)); return ys[i] + (ys[i + 1] - ys[i]) * (k - i); };

    function resize(insets) {
      const r = host.getBoundingClientRect(), W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height));
      dpr = Math.min(W * H > 1.8e6 ? 1.5 : 2, window.devicePixelRatio || 1);
      const w = Math.round(W * dpr), h = Math.round(H * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      L = layout(W, H, insets);
      texel = L.phone ? 2 : W > 1500 ? 4 : 3;
      for (const s of Object.values(halo)) { s.y = s.low ? L.payTop - 8 : 0; s.c.width = Math.ceil(W / texel); s.c.height = Math.ceil(((s.low ? H : L.base) - s.y) / texel); s.key = ""; }
      n = Math.max(48, Math.round((L.x1 - L.x0) / (L.phone ? 2 : 3)));
      S = new Float64Array(n + 1); market = new Float64Array(n + 1); yours = new Float64Array(n + 1); payY = new Float64Array(n + 1); idealY = new Float64Array(n + 1);
      return L;
    }
    function range(a, b) {
      lo = a; hi = b;
      for (let i = 0; i <= n; i++) S[i] = lo + (hi - lo) * i / n;
    }

    function trace(c, ys, from = 0, to = n) {
      c.moveTo(px(from), ys[from]);
      for (let i = from + 1; i <= to; i++) c.lineTo(px(i), ys[i]);
    }
    function line(c, ys, style, width, from = 0, to = n) { c.strokeStyle = style; c.lineWidth = width; c.lineJoin = "round"; c.beginPath(); trace(c, ys, from, to); c.stroke(); }
    function under(ys, floor) { g.beginPath(); trace(g, ys); g.lineTo(px(n), floor); g.lineTo(px(0), floor); g.closePath(); }

    function between(a, b) {
      g.beginPath();
      let open = -1;
      for (let i = 0; i <= n; i++) {
        const over = a[i] < b[i] - 0.05;
        if (over && open < 0) open = Math.max(0, i - 1);
        if (open < 0 || (over && i < n)) continue;
        g.moveTo(px(open), a[open]);
        for (let k = open + 1; k <= i; k++) g.lineTo(px(k), a[k]);
        for (let k = i; k >= open; k--) g.lineTo(px(k), b[k]);
        g.closePath();
        open = -1;
      }
    }

    function bloom(to, tone, paint, ...rings) {
      const key = to === halo.rim || to === halo.amber ? shape(market) : "";
      if (key && to.key === key) return;
      to.key = key;
      const c = to.g, away = to.c.width + 600;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, to.c.width, to.c.height); c.globalCompositeOperation = "lighter";
      c.shadowColor = ink({ ...tone, a: 1 }, 1); c.shadowOffsetX = away;
      c.setTransform(1 / texel, 0, 0, 1 / texel, -away, -to.y / texel);
      for (const [r, a] of rings) { c.shadowBlur = Math.max(3, 2 * r / texel); c.globalAlpha = a; paint(c); }
      c.globalAlpha = 1; c.shadowOffsetX = 0; c.shadowBlur = 0;
    }
    function shape(ys) {
      let a = 0, b = 0;
      for (let i = 0; i <= n; i++) { a += ys[i]; b += ys[i] * i; }
      return a + "|" + b;
    }
    function glow(from, alpha) { g.globalAlpha = alpha; g.drawImage(from.c, 0, from.y, from.c.width * texel, from.c.height * texel); g.globalAlpha = 1; }

    function along(tone, alphaAt) {
      const f = g.createLinearGradient(L.x0, 0, L.x1, 0);
      for (let j = 0; j <= STOPS; j++) f.addColorStop(j / STOPS, ink(tone, alphaAt(Math.round(j / STOPS * n))));
      return f;
    }
    const slope = (ys, i) => { const a = Math.max(0, i - 2), b = Math.min(n, i + 2); return (ys[b] - ys[a]) / (px(b) - px(a)); };
    function lit(i) {
      const s = slope(market, i), len = Math.hypot(s, 1), body = clamp((L.base - market[i]) / 46, 0, 1);
      const key = Math.max(0, (s * GLASS.KEY[0] - GLASS.KEY[1]) / len), fill = Math.max(0, (s * GLASS.FILL[0] - GLASS.FILL[1]) / len);
      return { key: key * body, spec: Math.pow(key, 22) * body, fill: Math.pow(fill, 6) * body, body };
    }

    function through(x, from, to, style, dash, wide) {
      const s = slope(market, clamp(Math.round((x - L.x0) / (L.x1 - L.x0) * n), 0, n)), len = Math.hypot(s, 1), top = at(market, x), deep = L.phone ? 22 : 40;
      g.strokeStyle = style; g.lineWidth = wide; g.setLineDash(dash);
      g.beginPath();
      g.moveTo(x, from);
      if (top < to) {
        g.lineTo(x, Math.max(from, top));
        for (let y = Math.max(from, top); y < to; y += 3) g.lineTo(x + deep * bend((y - top) / len / deep) * s / len, y);
      }
      g.lineTo(x, to);
      g.stroke();
      g.setLineDash([]);
    }

    function grid(step) {
      for (let p = Math.ceil(lo / step) * step; p <= hi + 1e-9; p += step) {
        const x = Math.round(xOf(p)) + 0.5;
        through(x, L.top - 26, L.base, ink(P.one, 0.08), [], 1);
        g.beginPath(); g.moveTo(x, L.payTop); g.lineTo(x, L.payBot); g.strokeStyle = ink(P.one, 0.05); g.stroke();
      }
    }

    function glass() {
      let peak = L.base;
      for (let i = 0; i <= n; i++) if (market[i] < peak) peak = market[i];
      const light = Array.from({ length: STOPS + 1 }, (_, j) => lit(Math.round(j / STOPS * n))), of = (fn) => { const f = g.createLinearGradient(L.x0, 0, L.x1, 0); light.forEach((v, j) => f.addColorStop(j / STOPS, ink(P.one, fn(v)))); return f; };
      bloom(halo.rim, P.one, (c) => line(c, market, of((v) => 0.22 + 0.68 * v.key + 0.5 * v.fill), 12), [L.phone ? 5 : 8, 1]);
      g.save();
      under(market, L.base);
      g.clip();
      const body = g.createLinearGradient(0, peak, 0, L.base);
      body.addColorStop(0, ink(P.one, 0.075)); body.addColorStop(0.5, ink(P.one, 0.03)); body.addColorStop(1, ink(P.one, 0.05));
      g.fillStyle = body;
      g.fillRect(L.x0, peak - 2, L.x1 - L.x0, L.base - peak + 2);
      glow(halo.rim, 0.6);
      g.save();
      g.translate(L.phone ? 3 : 5, L.phone ? 5 : 8);
      line(g, market, of((v) => 0.75 * v.spec), L.phone ? 1.6 : 2.4);
      g.restore();
      g.restore();
      line(g, market, of((v) => 0.16 + 0.42 * v.key + 0.42 * v.spec + 0.3 * v.fill), 1.25);
    }

    function light() {
      const tell = (i) => Math.log(Math.max(L.base - yours[i], 0.25) / Math.max(L.base - market[i], 0.25)) / Math.LN2;
      const near = L.phone ? 4 : 6, far = L.phone ? 14 : 30;
      bloom(halo.yours, P.ice, (c) => line(c, yours, ink(P.ice, 1), near), [near, 0.8], [far, 0.9]);
      const deep = (L.base - L.top) * 0.2;
      bloom(halo.gap, P.ice, (c) => line(c, yours, along(P.ice, (i) => 0.35 + 0.65 * clamp(tell(i) * 1.5, 0, 1)), deep * 0.5), [near * 1.6, 0.35], [deep, 0.75]);
      bloom(halo.amber, P.amber, (c) => line(c, market, ink(P.amber, 1), near), [near, 1]);
      g.save();
      between(yours, market);
      g.clip();
      g.fillStyle = along(P.ice, (i) => 0.05 + 0.15 * clamp(tell(i), 0, 1));
      g.fillRect(L.x0, 0, L.x1 - L.x0, L.base);
      glow(halo.gap, 0.85);
      g.restore();
      g.save();
      between(market, yours);
      g.clip();
      g.fillStyle = along(P.amber, (i) => 0.015 + 0.055 * clamp(-tell(i), 0, 1));
      g.fillRect(L.x0, 0, L.x1 - L.x0, L.base);
      glow(halo.amber, 0.55);
      line(g, market, ink(P.amber, 0.6), 2);
      g.restore();
      g.save();
      g.beginPath(); g.rect(0, 0, L.W, L.base); g.clip();
      glow(halo.yours, 0.5);
      line(g, yours, ink(P.ice, 0.85), 3);
      line(g, yours, ink(P.light, 1), 1.7);
      g.restore();
    }

    const reach = ([a, b]) => [clamp(Math.ceil((a - lo) / (hi - lo) * n), 0, n - 1), clamp(Math.floor((b - lo) / (hi - lo) * n), 1, n)];
    function profit(d) {
      const zero = d.zero, W = L.x1 - L.x0, roof = L.payTop - 8;
      let most = 1e-9;
      for (let i = 0; i <= n; i++) most = Math.max(most, L.base - yours[i]);
      const odds = (i) => Math.sqrt(clamp((L.base - yours[i]) / most, 0, 1));
      if (d.shown > 0.01) for (const [tone, to, up] of [[P.up, halo.gain, true], [P.down, halo.loss, false]]) {
        bloom(to, tone, (c) => line(c, payY, along(tone, (i) => 0.25 + 0.75 * odds(i)), 9), [L.phone ? 4 : 6, 1], [L.phone ? 14 : 24, 0.5]);
        g.save();
        g.beginPath(); g.rect(L.x0, up ? roof : zero, W, Math.max(0, up ? zero - roof : L.H - zero)); g.clip();
        under(payY, zero); g.clip();
        g.fillStyle = along(tone, (i) => (0.03 + 0.17 * odds(i)) * d.shown);
        g.fillRect(L.x0, roof, W, L.H - roof);
        glow(to, 0.72 * d.shown);
        g.restore();
      }
      g.fillStyle = ink(P.one, 0.22);
      g.fillRect(L.x0, Math.round(zero), W, 1);
      g.save();
      g.beginPath(); g.rect(L.x0, roof, W, L.H - roof); g.clip();
      if (d.ideal > 0.01) {
        const fade = (alpha) => { const f = g.createLinearGradient(0, roof, 0, roof + 30); f.addColorStop(0, ink(P.ice, 0)); f.addColorStop(1, ink(P.ice, alpha)); return f; };
        const [from, to] = reach(d.quoted);
        bloom(halo.ideal, P.ice, (c) => line(c, idealY, fade(1), 4, from, to), [L.phone ? 4 : 6, 0.9]);
        glow(halo.ideal, 0.5 * d.ideal);
        line(g, idealY, fade(0.62 * d.ideal), 1.5, from, to);
      }
      if (d.shown > 0.01) line(g, payY, ink(P.light, d.shown), 2);
      g.restore();
    }

    function edges() {
      const w = clamp((L.phone ? 18 : 40) / L.W, 0, 0.2), f = g.createLinearGradient(0, 0, L.W, 0);
      f.addColorStop(0, ink(P.ground, 0)); f.addColorStop(w, ink(P.ground, 1)); f.addColorStop(1 - w, ink(P.ground, 1)); f.addColorStop(1, ink(P.ground, 0));
      g.globalCompositeOperation = "destination-in";
      g.fillStyle = f; g.fillRect(0, 0, L.W, L.H);
      g.globalCompositeOperation = "source-over";
    }

    function measure(text, weight, size) {
      const set = font(weight, size), key = set + text;
      let w = widths.get(key);
      if (w === undefined) { if (widths.size > 600) widths.clear(); g.font = set; w = g.measureText(text).width; widths.set(key, w); }
      return w;
    }
    function put(text, x, y, color, { weight = 500, size = L.font, align = "center" } = {}) {
      g.font = font(weight, size); g.textAlign = align; g.textBaseline = "middle"; g.lineJoin = "round";
      g.strokeStyle = ink(P.ground, 0.72); g.lineWidth = 3; g.strokeText(text, x, y);
      g.fillStyle = color; g.fillText(text, x, y);
    }
    function label(text, x, y, color, o = {}) {
      const w = measure(text, o.weight || 500, o.size || L.font), align = o.align || "center";
      let a = align === "left" ? x : align === "right" ? x - w : x - w / 2;
      a = clamp(a, L.pad, L.W - L.pad - w);
      const b = { a, b: a + w, c: y - 8, d: y + 8, text };
      if (o.soft && boxes.some((k) => b.a < k.b + 5 && b.b > k.a - 5 && b.c < k.d && b.d > k.c)) return false;
      boxes.push(b);
      put(text, a, y, color, { ...o, align: "left" });
      return true;
    }

    function axis(step, marks, say) {
      const y1 = L.base + (L.phone ? 13 : 15), y2 = L.ticks, pill = L.phone ? 9 : 10;
      g.fillStyle = ink(P.one, 0.2); g.fillRect(L.x0, L.base, L.W, 1);
      const on = marks.filter((m) => m.at > lo && m.at < hi).map((m) => ({ ...m, x: xOf(m.at), w: measure(m.label, 500) + (m.main ? 14 : 0), pull: m.main ? 40 : 1 }));
      for (const m of on) if (!m.main) { g.fillStyle = ink(P[m.tone] || P.two, 1); g.fillRect(Math.round(m.x) - 0.5, L.base - 9, 1.5, 13); }
      for (const m of spread(on, L.phone ? 8 : 12, L.pad, L.W - L.pad)) {
        const c = P[m.tone] || P.two;
        if (m.main) {
          g.fillStyle = ink(P.one, 1); g.beginPath(); g.roundRect(m.at - m.w / 2, y1 - pill, m.w, pill * 2, 6); g.fill();
          g.font = font(500); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = ink(P.ground, 1); g.fillText(m.label, m.at, y1 + 0.5);
        } else put(m.label, m.at, y1, ink(c, 1));
        boxes.push({ a: m.at - m.w / 2, b: m.at + m.w / 2, c: y1 - pill, d: y1 + pill, text: m.label });
      }
      let last = -1e9;
      for (let p = Math.ceil(lo / step) * step; p <= hi + 1e-9; p += step) {
        const t = say(p), x = xOf(p), w = measure(t, 400);
        if (x - w / 2 < L.pad || x + w / 2 > L.W - L.pad || x - w / 2 < last + (L.phone ? 12 : 18)) continue;
        last = x + w / 2;
        put(t, x, y2, ink(P.three, 1), { weight: 400 });
        boxes.push({ a: x - w / 2, b: last, c: y2 - 6, d: y2 + 6, text: t });
      }
    }

    function ghosts(own) {
      for (const [p, far] of own) {
        if (!(p > lo && p < hi) || !(far > 0)) continue;
        const x = xOf(p), y = at(market, x);
        g.globalAlpha = far;
        g.beginPath(); g.arc(x, y, L.phone ? 3.5 : 4, 0, 7); g.fillStyle = ink(P.ground, 1); g.fill(); g.strokeStyle = ink(P.one, 0.85); g.lineWidth = 1.25; g.stroke();
        g.globalAlpha = 1;
      }
    }

    function notes(d) {
      if (d.shown < 0.5) return;
      const zero = d.zero, evens = d.evens.filter((b) => b.at > lo && b.at < hi).map((b) => ({ ...b, x: xOf(b.at), text: d.say(b.at) }));
      for (const b of evens) { g.beginPath(); g.arc(b.x, zero + 0.5, 3.5, 0, 7); g.fillStyle = ink(P.ground, 1); g.fill(); g.strokeStyle = ink(P.light, 1); g.lineWidth = 1.5; g.stroke(); }
      const wide = evens.map((b) => measure(b.text, 500)), pinch = evens.length === 2 && evens[0].side > 0 && evens[1].side < 0 && evens[1].x - evens[0].x < wide[0] + wide[1] + 26;
      const rows = pinch || zero + 15 >= L.H - 8 ? [true] : [false, true];
      for (const b of evens) {
        const half = measure(b.text, 500) / 2, spots = [8, 20, 34].flatMap((far) => rows.map((up) => [b.x + (up ? -b.side : b.side) * (far + half), up ? zero - 13 : zero + 15]));
        if (!spots.some(([x, y]) => (d.ideal < 0.5 || free(x, y, half, [idealY], 7)) && label(b.text, x, y, ink(P.one, 1), { soft: true }))) label(b.text, ...spots[0], ink(P.one, 1));
      }
      for (const t of d.tags) { const [x, y, inside] = clear(t, measure(t.text, 500) / 2, d); label(t.text, x, y, ink(inside ? P.one : P[t.tone] || P.one, 1)); }
      for (const k of d.legs) if (k.K > lo && k.K < hi) {
        const text = d.tick(k.K), half = measure(text, 400) / 2, y = k.y + (k.over ? -11 : 12), x = xOf(k.K) + k.dir * (5 + half);
        if (d.ideal < 0.5 || free(x, y, half, [idealY], 6)) label(text, x, y, ink(P.two, 1), { weight: 400, soft: true });
      }
      if (d.ideal > 0.5) name(L.phone ? "Ideal" : "Ideal payoff", d.quoted);
    }

    const free = (x, y, half, lines, gap = 9) => { for (let u = -half - 2; u <= half + 2; u += 3) if (lines.some((ys) => Math.abs(at(ys, x + u) - y) < gap)) return false; return true; };
    function clear(t, half, d) {
      const y = t.y + (t.over ? -13 : 14), inside = t.y + (t.over ? 16 : -15), [left, right] = [t.a, t.b].map((p) => xOf(clamp(p, lo, hi))), mid = (left + right) / 2;
      if (d.ideal < 0.5) return [mid, y];
      const a = Math.max(left, L.pad) + half, b = Math.min(right, L.W - L.pad) - half, along = b > a ? [0.5, 0.36, 0.64, 0.22, 0.78, 0.08, 0.92, 0, 1].map((k) => a + (b - a) * k) : [mid];
      if (free(mid, y, half, [idealY])) return [mid, y];
      const tops = [-half, -half / 2, 0, half / 2, half].map((u) => at(idealY, mid + u)), past = t.over ? Math.min(...tops) - 11 : Math.max(...tops) + 12;
      if ((t.over ? y - past : past - y) <= 20 && past >= L.crest && past < L.payBot + 14) return [mid, past];
      for (const x of along) if (free(x, y, half, [idealY])) return [x, y];
      if (Math.abs(d.zero - t.y) > 26) for (const x of along) if (free(x, inside, half, [idealY, payY])) return [x, inside, true];
      for (const x of [right + half + 9, left - half - 9]) if (x - half > L.pad && x + half < L.W - L.pad && free(x, t.y, half, [idealY, payY])) return [x, t.y];
      return [mid, y];
    }

    function name(text, quoted) {
      const half = measure(text, 500) / 2 + 4, spots = [], [from, to] = reach(quoted).map(px);
      for (let x = Math.max(L.pad, from) + half; x <= Math.min(L.W - L.pad, to) - half; x += 16) {
        const y = at(idealY, x), over = at(payY, x) >= y, sides = [-half, -half / 2, 0, half / 2, half].map((u) => at(idealY, x + u)), spot = over ? Math.min(...sides) - 9 : Math.max(...sides) + 10;
        if (spot > L.payTop + 4 && spot < L.payBot && free(x, spot, half, [payY])) spots.push([Math.abs(at(payY, x) - y) - Math.abs(sides[0] - sides[4]) * 0.8, x, spot]);
      }
      spots.sort((a, b) => b[0] - a[0]);
      for (const [far, x, y] of spots.slice(0, 24)) if (far > -14 && label(text, x, y, ink(P.ice, 1), { soft: true })) return;
    }

    function cross(p) {
      const x = xOf(p);
      g.strokeStyle = ink(P.one, 0.42); g.lineWidth = 1;
      g.beginPath(); g.moveTo(Math.round(x) + 0.5, L.top - 26); g.lineTo(Math.round(x) + 0.5, L.payBot); g.stroke();
      for (const [ys, c] of [[market, P.two], [yours, P.light], [payY, P.light]]) { g.beginPath(); g.arc(x, at(ys, x), 3, 0, 7); g.fillStyle = ink(c, 1); g.fill(); }
    }

    function plain(d) {
      const [from, to] = reach(d.quoted), dashed = (dash, fn) => { g.setLineDash(dash); fn(); g.setLineDash([]); };
      dashed([6, 4], () => line(g, market, ink(P.one, 1), 1.5));
      line(g, yours, ink(P.light, 1), 3);
      g.fillStyle = ink(P.one, 1); g.fillRect(L.x0, Math.round(d.zero), L.W, 1);
      g.save();
      g.beginPath(); g.rect(L.x0, L.payTop - 8, L.W, L.H); g.clip();
      if (d.ideal > 0.5) dashed([2, 4], () => line(g, idealY, ink(P.light, 1), 1.5, from, to));
      if (d.shown > 0.5) line(g, payY, ink(P.one, 1), 2.5);
      g.restore();
    }

    function draw(d) {
      boxes = [];
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "low";
      g.clearRect(0, 0, L.W, L.H);
      const step = niceStep(hi - lo, Math.floor(L.W / (L.phone ? 62 : 96))), last = d.marks.find((m) => m.main && m.at > lo && m.at < hi);
      if (P.flat) { plain(d); axis(step, d.marks, d.tick); ghosts(d.own); notes(d); if (d.hover !== null) cross(d.hover); return; }
      grid(step);
      glass();
      if (last) through(Math.round(xOf(last.at)) + 0.5, L.top - 26, L.base, ink(P.one, 0.42), [2, 4], 1);
      light();
      profit(d);
      if (last) { const x = Math.round(xOf(last.at)) + 0.5; g.strokeStyle = ink(P.one, 0.3); g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x, L.payTop); g.lineTo(x, L.payBot); g.stroke(); g.setLineDash([]); }
      edges();
      axis(step, d.marks, d.tick);
      ghosts(d.own);
      notes(d);
      if (d.hover !== null) cross(d.hover);
    }

    return {
      resize, range, xOf, priceAt, draw, at,
      repaint() { P = palette(); face = cssVar("--font-text"); widths.clear(); for (const s of Object.values(halo)) s.key = ""; },
      get layout() { return L; }, get prices() { return S; }, get market() { return market; }, get yours() { return yours; }, get pay() { return payY; }, get ideal() { return idealY; }, get count() { return n; }, get span() { return [lo, hi]; }, get labels() { return boxes; },
      pixel: (x, y) => Array.from(g.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data),
    };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { viewStage: Object.freeze({ create, layout, niceStep, spread, bend, GLASS }) }));
})();
