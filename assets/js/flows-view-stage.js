(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.viewStage) return;
  const { cssVar, clamp } = UI;

  const TOKENS = { light: "--num-ice-a", ice: "--num-ice-b", amber: "--warn", up: "--up", down: "--down", one: "--label-1", two: "--label-2", three: "--label-3", accent: "--accent-ink", ground: "--surface-0" };

  function palette() {
    const c = document.createElement("canvas").getContext("2d"), out = {};
    for (const [k, name] of Object.entries(TOKENS)) {
      c.fillStyle = cssVar("--label-1");
      c.fillStyle = cssVar(name);
      const v = String(c.fillStyle), m = v[0] === "#" ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) : (v.match(/[\d.]+/g) || []).map(Number);
      out[k] = { r: m[0] || 0, g: m[1] || 0, b: m[2] || 0, a: m.length > 3 ? m[3] : 1 };
    }
    return out;
  }
  const ink = (c, a = 1) => `rgb(${c.r} ${c.g} ${c.b} / ${Math.round(clamp(a * c.a, 0, 1) * 1e4) / 1e4})`;

  function niceStep(span, count) {
    const raw = span / Math.max(1, count), p = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * p) return m * p;
    return 10 * p;
  }

  function layout(W, H) {
    const phone = W < 620, pad = phone ? 14 : W > 1500 ? 34 : 24, axis = phone ? 40 : 46, top = phone ? 46 : W > 1500 ? 84 : 66;
    const pay = Math.round(H * (phone ? 0.31 : 0.34)), base = H - pay - axis;
    return { W, H, phone, x0: pad, x1: W - pad, top, base, axis, payTop: base + axis, payBot: H - (phone ? 10 : 16), font: phone ? 11 : W > 1500 ? 13 : 12 };
  }

  function create(host, canvas) {
    const g = canvas.getContext("2d");
    let L = layout(1, 1), P = palette(), S = new Float64Array(0), n = 0, lo = 1, hi = 2, dpr = 1;
    let market = new Float64Array(0), yours = new Float64Array(0), payY = new Float64Array(0), idealY = new Float64Array(0);
    const font = (weight, size = L.font) => `${weight} ${size}px ${cssVar("--font-text")}`;

    const xOf = (p) => L.x0 + (p - lo) / (hi - lo) * (L.x1 - L.x0);
    const priceAt = (x) => lo + (x - L.x0) / (L.x1 - L.x0) * (hi - lo);

    function resize() {
      const r = host.getBoundingClientRect(), W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height));
      dpr = Math.min(W * H > 1.6e6 ? 1.5 : 2, window.devicePixelRatio || 1);
      const w = Math.round(W * dpr), h = Math.round(H * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      L = layout(W, H);
      n = Math.max(48, Math.round((L.x1 - L.x0) / (L.phone ? 2 : 3)));
      S = new Float64Array(n + 1); market = new Float64Array(n + 1); yours = new Float64Array(n + 1); payY = new Float64Array(n + 1); idealY = new Float64Array(n + 1);
      return L;
    }

    function range(a, b) {
      lo = a; hi = b;
      for (let i = 0; i <= n; i++) S[i] = lo + (hi - lo) * i / n;
    }

    const px = (i) => L.x0 + (L.x1 - L.x0) * i / n;
    function trace(ys, from = 0, to = n) {
      g.moveTo(px(from), ys[from]);
      for (let i = from + 1; i <= to; i++) g.lineTo(px(i), ys[i]);
    }
    const closed = (ys, floor) => { g.beginPath(); trace(ys); g.lineTo(px(n), floor); g.lineTo(px(0), floor); g.closePath(); };

    function between(a, b) {
      g.beginPath();
      let open = -1;
      for (let i = 0; i <= n; i++) {
        const over = a[i] < b[i] - 0.05;
        if (over && open < 0) open = i;
        if (open >= 0 && (!over || i === n)) {
          const end = over ? i : i;
          const start = Math.max(0, open - 1);
          g.moveTo(px(start), a[start]);
          for (let k = start + 1; k <= end; k++) g.lineTo(px(k), a[k]);
          for (let k = end; k >= start; k--) g.lineTo(px(k), b[k]);
          g.closePath();
          open = -1;
        }
      }
    }

    function gridLines(step) {
      const first = Math.ceil(lo / step) * step;
      g.lineWidth = 1;
      for (let p = first; p <= hi + 1e-9; p += step) {
        const x = Math.round(xOf(p)) + 0.5, k = clamp(Math.round((x - L.x0) / (L.x1 - L.x0) * n), 1, n - 1), surface = market[k];
        const lean = clamp((market[k + 1] - market[k - 1]) / (px(k + 1) - px(k - 1)), -1.4, 1.4), bend = -lean * (L.phone ? 6 : 10), deep = L.phone ? 18 : 30;
        g.strokeStyle = ink(P.one, 0.045);
        g.beginPath(); g.moveTo(x, L.top - 14); g.lineTo(x, Math.min(surface, L.base)); g.stroke();
        g.beginPath(); g.moveTo(x, L.payTop); g.lineTo(x, L.payBot); g.stroke();
        if (surface < L.base - 1) {
          g.strokeStyle = ink(P.one, 0.09);
          g.beginPath();
          for (let y = surface; y <= L.base; y += 4) { const at = x + bend * Math.exp(-(y - surface) / deep); if (y === surface) g.moveTo(at, y); else g.lineTo(at, y); }
          g.lineTo(x, L.base);
          g.stroke();
        }
      }
    }

    function glass() {
      let peak = L.base;
      for (let i = 0; i <= n; i++) if (market[i] < peak) peak = market[i];
      closed(market, L.base);
      const body = g.createLinearGradient(0, peak, 0, L.base);
      body.addColorStop(0, ink(P.one, 0.17)); body.addColorStop(0.35, ink(P.one, 0.085)); body.addColorStop(1, ink(P.one, 0.035));
      g.fillStyle = body;
      g.fill();
      g.save();
      closed(market, L.base);
      g.clip();
      const key = g.createLinearGradient(L.x0, 0, L.x1, 0);
      key.addColorStop(0, ink(P.one, 0.30)); key.addColorStop(0.42, ink(P.one, 0.20)); key.addColorStop(0.62, ink(P.one, 0.07)); key.addColorStop(1, ink(P.one, 0.13));
      g.strokeStyle = key;
      for (const [w, a] of [[34, 0.22], [18, 0.34], [8, 0.5]]) { g.lineWidth = w; g.globalAlpha = a; g.beginPath(); trace(market); g.stroke(); }
      g.globalAlpha = 1;
      g.restore();
      const rim = g.createLinearGradient(L.x0, 0, L.x1, 0);
      rim.addColorStop(0, ink(P.one, 0.30)); rim.addColorStop(0.36, ink(P.one, 0.86)); rim.addColorStop(0.60, ink(P.one, 0.46)); rim.addColorStop(1, ink(P.one, 0.26));
      g.strokeStyle = rim; g.lineWidth = 1.25; g.lineJoin = "round";
      g.beginPath(); trace(market); g.stroke();
      const foot = g.createLinearGradient(L.x0, 0, L.x1, 0);
      foot.addColorStop(0, ink(P.one, 0)); foot.addColorStop(0.5, ink(P.one, 0.34)); foot.addColorStop(1, ink(P.one, 0));
      g.fillStyle = foot; g.fillRect(L.x0, L.base - 0.5, L.x1 - L.x0, 1);
    }

    function light() {
      const fall = L.phone ? 0.6 : 1;
      g.lineJoin = "round"; g.lineCap = "round";
      g.save();
      between(yours, market);
      g.clip();
      g.fillStyle = ink(P.ice, 0.10);
      g.fillRect(L.x0, 0, L.x1 - L.x0, L.base);
      g.strokeStyle = ink(P.ice, 1);
      for (const [w, a] of [[150, 0.045], [92, 0.06], [48, 0.09], [20, 0.12]]) { g.globalAlpha = a; g.lineWidth = w * fall; g.beginPath(); trace(yours); g.stroke(); }
      g.restore();
      g.save();
      between(market, yours);
      g.clip();
      g.fillStyle = ink(P.amber, 0.05);
      g.fillRect(L.x0, 0, L.x1 - L.x0, L.base);
      g.strokeStyle = ink(P.amber, 1);
      for (const [w, a] of [[90, 0.035], [46, 0.05], [18, 0.08]]) { g.globalAlpha = a; g.lineWidth = w * fall; g.beginPath(); trace(market); g.stroke(); }
      g.restore();
      g.save();
      g.beginPath(); g.rect(0, 0, L.W, L.base + 1); g.clip();
      for (const [w, a, c] of [[24, 0.05, P.ice], [12, 0.10, P.ice], [6, 0.20, P.ice], [2.6, 0.72, P.ice], [1.3, 1, P.light]]) { g.strokeStyle = ink(c, a); g.lineWidth = w; g.beginPath(); trace(yours); g.stroke(); }
      g.restore();
      let most = 0;
      for (let i = 0; i <= n; i++) most = Math.max(most, L.base - yours[i]);
      if (most > 0) for (let i = 0; i < n; i++) {
        const a = Math.pow((L.base - yours[i]) / most, 1.4);
        if (a > 0.01) { g.fillStyle = ink(P.ice, 0.5 * a); g.fillRect(px(i), L.base + 1, px(i + 1) - px(i) + 0.5, 2); }
      }
    }

    function text(s, x, y, color, { weight = 500, size = L.font, align = "center", base = "middle" } = {}) {
      g.font = font(weight, size); g.textAlign = align; g.textBaseline = base; g.fillStyle = color;
      g.fillText(s, x, y);
    }

    function place(items, gap) {
      const kept = [];
      for (const it of items.slice().sort((a, b) => a.rank - b.rank)) {
        g.font = font(it.weight || 500, it.size || L.font);
        const w = g.measureText(it.text).width, x = clamp(it.x, L.x0 + w / 2 - 6, L.x1 - w / 2 + 6), a = x - w / 2, b = x + w / 2;
        if (kept.some((k) => a < k.b + gap && b > k.a - gap)) continue;
        kept.push({ ...it, x, a, b });
      }
      return kept;
    }

    function axis(step, marks, say) {
      const y1 = L.base + (L.phone ? 14 : 16), y2 = L.base + (L.phone ? 30 : 35);
      const on = marks.filter((m) => m.at > lo && m.at < hi).map((m) => ({ ...m, x: xOf(m.at) }));
      for (const m of on) {
        const c = P[m.tone] || P.two;
        g.strokeStyle = ink(c, m.main ? 0.5 : 0.42); g.lineWidth = 1; g.setLineDash(m.main ? [2, 4] : []);
        g.beginPath();
        if (m.main) { g.moveTo(m.x, L.top - 14); g.lineTo(m.x, L.payBot); } else { g.moveTo(m.x, L.base - (L.phone ? 8 : 12)); g.lineTo(m.x, L.base + 5); }
        g.stroke(); g.setLineDash([]);
      }
      for (const m of place(on.map((m) => ({ text: m.label, x: m.x, rank: m.rank, tone: m.tone, weight: m.main ? 600 : 500 })), 8)) text(m.text, m.x, y1, ink(P[m.tone] || P.two, 1), { weight: m.weight });
      const ticks = [];
      for (let p = Math.ceil(lo / step) * step; p <= hi + 1e-9; p += step) ticks.push({ text: say(p), x: xOf(p), rank: Math.abs(p - (lo + hi) / 2) });
      for (const t of place(ticks, L.phone ? 10 : 16)) text(t.text, t.x, y2, ink(P.three, 1), { weight: 400 });
    }

    function payoff(d) {
      const zero = d.zero, right = L.x1, left = L.x0;
      if (d.shown > 0.01) {
        g.save(); g.globalAlpha = d.shown;
        for (const [tone, up] of [[P.up, true], [P.down, false]]) {
          g.save();
          g.beginPath(); g.rect(left, up ? L.payTop - 4 : zero, right - left, up ? zero - L.payTop + 4 : L.payBot - zero + 4); g.clip();
          closed(payY, zero);
          const f = g.createLinearGradient(0, up ? L.payTop : L.payBot, 0, zero);
          f.addColorStop(0, ink(tone, 0.30)); f.addColorStop(1, ink(tone, 0.06));
          g.fillStyle = f; g.fill();
          g.restore();
        }
        g.restore();
      }
      g.fillStyle = ink(P.one, 0.20); g.fillRect(left, Math.round(zero), right - left, 1);
      g.save();
      g.beginPath(); g.rect(left - 2, L.payTop - 6, right - left + 4, L.payBot - L.payTop + 12); g.clip();
      g.lineJoin = "round"; g.lineCap = "round";
      if (d.ideal > 0.01) for (const [w, a] of [[11, 0.07], [5, 0.12], [1.5, 0.55]]) { g.strokeStyle = ink(P.ice, a * d.ideal); g.lineWidth = w; g.beginPath(); trace(idealY); g.stroke(); }
      if (d.shown > 0.01) { g.strokeStyle = ink(P.light, d.shown); g.lineWidth = L.phone ? 2 : 2.25; g.beginPath(); trace(payY); g.stroke(); }
      g.restore();
      if (d.shown > 0.5) {
        const events = place(d.evens.filter((b) => b > lo && b < hi).map((b, i) => ({ text: d.say(b), x: xOf(b), at: xOf(b), rank: i, weight: 600 })), 6);
        for (const b of d.evens) { if (!(b > lo && b < hi)) continue; const x = xOf(b); g.beginPath(); g.arc(x, zero + 0.5, 3.5, 0, 7); g.fillStyle = ink(P.ground, 1); g.fill(); g.strokeStyle = ink(P.light, 1); g.lineWidth = 1.5; g.stroke(); }
        const below = zero + (L.phone ? 13 : 16) < L.payBot - 4;
        for (const e of events) text(e.text, e.x, below ? zero + (L.phone ? 13 : 16) : zero - 13, ink(P.one, 0.92), { weight: 600 });
        for (const k of d.legs) {
          if (!(k.K > lo && k.K < hi)) continue;
          const x = xOf(k.K), dir = k.qty > 0 ? -1 : 1, y = zero + 0.5;
          g.fillStyle = ink(P.one, 0.6); g.beginPath(); g.moveTo(x - 4, y + dir * 3); g.lineTo(x + 4, y + dir * 3); g.lineTo(x, y + dir * 10); g.closePath(); g.fill();
        }
        for (const t of d.tags) text(t.text, t.right ? right : left, t.y, ink(P[t.tone], 1), { weight: 600, align: t.right ? "right" : "left" });
      }
    }

    function hover(p, y0) {
      if (p === null) return;
      const x = xOf(p);
      g.strokeStyle = ink(P.one, 0.34); g.lineWidth = 1;
      g.beginPath(); g.moveTo(Math.round(x) + 0.5, y0); g.lineTo(Math.round(x) + 0.5, L.payBot); g.stroke();
    }

    function draw(d) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, L.W, L.H);
      const step = niceStep(hi - lo, Math.floor((L.x1 - L.x0) / (L.phone ? 62 : 92)));
      gridLines(step);
      glass();
      light();
      axis(step, d.marks, d.tick);
      payoff(d);
      hover(d.hover, L.top - 14);
    }

    return {
      resize, range, xOf, priceAt, draw,
      repaint() { P = palette(); },
      get layout() { return L; }, get prices() { return S; }, get market() { return market; }, get yours() { return yours; }, get pay() { return payY; }, get ideal() { return idealY; }, get count() { return n; }, get span() { return [lo, hi]; },
      pixel: (x, y) => Array.from(g.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data),
    };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { viewStage: Object.freeze({ create, layout, niceStep }) }));
})();
