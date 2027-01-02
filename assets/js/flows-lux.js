(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || UI.lux || document.body.dataset.lux !== "1") return;
  const { h, s, isNum, cssVar } = UI;

  const HALO = Object.freeze([[6.5, 0.035], [3.4, 0.08], [2, 0.16]]);
  const HOT = Object.freeze({ up: "--up-hot", down: "--down-hot", ice: "--ice-hot", white: "--white-hot", amber: "--amber-hot", flat: "--label-2" });
  const HUE = Object.freeze({ up: "--up", down: "--down", ice: "--ice", white: "--white", amber: "--warn", flat: "--label-3" });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const f3 = (v) => v.toFixed(3);
  const toneOf = (v) => (isNum(v) === null || v === 0 ? "flat" : v > 0 ? "up" : "down");
  const hue = (t) => cssVar(HUE[t] || t);
  const hot = (t) => cssVar(HOT[t] || t);

  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const INK = new Map();
  function ink(token) {
    const css = cssVar(token);
    if (!INK.has(css)) {
      probe.canvas.width = probe.canvas.height = 1;
      probe.fillStyle = css;
      probe.fillRect(0, 0, 1, 1);
      INK.set(css, [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3));
    }
    return INK.get(css);
  }
  const rgba = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + f3(a) + ")";

  const calm = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: true };
  const PANE = ".ui-card, .hm-kpi, .ftg-card, .ft-gchart, .ft-rail, .mk-hero, .mc-hero, .bd-hero";
  const LIT = new WeakMap(), LIT_ID = new Map(), ENTRY_MS = 700, HAND_MS = 1500;
  let hand = -Infinity;
  for (const kind of ["click", "keydown"]) window.addEventListener(kind, () => { hand = performance.now(); }, true);
  function land(host) {
    if (calm.matches) return;
    const pane = host.closest(PANE), now = performance.now();
    const seen = pane && pane.id ? LIT_ID : LIT, key = pane && (pane.id || pane), since = pane ? seen.get(key) : undefined;
    if (host.closest("[data-still]")) { if (pane && since === undefined) seen.set(key, -Infinity); return; }
    if (since !== undefined && now - since > ENTRY_MS && now - hand > HAND_MS) return;
    host.classList.add("is-new");
    setTimeout(() => host.classList.remove("is-new"), ENTRY_MS);
    if (!pane || since !== undefined) return;
    seen.set(key, now);
    if (!pane.dataset.lit) pane.dataset.lit = "1";
  }

  const STAGES = new WeakMap();
  function stage(host, paint) {
    const held = STAGES.get(host);
    if (held) { held.set(paint); return held; }
    let raf = 0, W = 0, H = 0, seen = false;
    const go = () => {
      raf = 0;
      const w = Math.floor(host.clientWidth), hh = Math.floor(host.clientHeight);
      if (w < 8 || hh < 8) return;
      W = w; H = hh;
      host.replaceChildren();
      paint(host, W, H);
      if (!seen) { seen = true; land(host); }
      host.dispatchEvent(new Event("lx-paint"));
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(go); };
    if (window.ResizeObserver) new ResizeObserver(() => { if (Math.floor(host.clientWidth) !== W || Math.floor(host.clientHeight) !== H) ask(); }).observe(host);
    go();
    const own = { redraw: ask, set(next) { paint = next; go(); }, now: go };
    STAGES.set(host, own);
    return own;
  }

  const settle = (root) => { for (const el of root.querySelectorAll("*")) { const held = STAGES.get(el); if (held) held.now(); } };

  const svgIn = (host, W, H, label) => s("svg", {
    class: "lx-svg", width: W, height: H, viewBox: `0 0 ${W} ${H}`,
    ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true", focusable: "false" }),
  }, host);

  const pathOf = (pts) => pts.map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join("");

  function smooth(pts) {
    const n = pts.length;
    if (n < 3) return pathOf(pts);
    const dx = [], m = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0] || 1e-6; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    const t = [m[0]];
    for (let i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) t[i] = 0;
      else { const a = 2 * dx[i] + dx[i - 1], b = dx[i] + 2 * dx[i - 1]; t[i] = (a + b) / (a / m[i - 1] + b / m[i]); }
    }
    t[n - 1] = m[n - 2];
    let d = "M" + f1(pts[0][0]) + " " + f1(pts[0][1]);
    for (let i = 0; i < n - 1; i++) {
      const k = dx[i] / 3;
      d += "C" + f1(pts[i][0] + k) + " " + f1(pts[i][1] + t[i] * k) + " " + f1(pts[i + 1][0] - k) + " " + f1(pts[i + 1][1] - t[i + 1] * k) + " " + f1(pts[i + 1][0]) + " " + f1(pts[i + 1][1]);
    }
    return d;
  }

  function runs(points) {
    const out = [];
    let on = null;
    for (const p of points) {
      if (!p) { on = null; continue; }
      if (!on) out.push(on = []);
      on.push(p);
    }
    return out;
  }

  function halo(g, d, o = {}) {
    const w = o.w || 1.4, k = o.k === undefined ? 0.6 : clamp(o.k, 0, 1);
    if (k > 0) for (const [m, a] of HALO) s("path", { d, fill: "none", "stroke-linejoin": "round", "stroke-linecap": o.cap || "round", "clip-path": o.clip || null, class: "lx-halo", stroke: hue(o.tone || "white"), "stroke-width": f1(w * m), "stroke-opacity": f3(a * (0.35 + 0.65 * k)) }, g);
  }

  function beam(g, d, o = {}) {
    const w = o.w || 1.4, k = o.k === undefined ? 0.6 : clamp(o.k, 0, 1), tone = o.tone || "white";
    const base = { d, fill: "none", "stroke-linejoin": "round", "stroke-linecap": o.cap || "round", "clip-path": o.clip || null };
    halo(g, d, { ...o, w, k, tone });
    return s("path", { ...base, stroke: k > 0 ? hot(tone) : hue(tone), "stroke-width": w, "stroke-opacity": o.a || null, "stroke-dasharray": o.dash || null }, g);
  }

  function point(g, x, y, o = {}) {
    const r = o.r || 2.2, tone = o.tone || "white", k = o.k === undefined ? 0.7 : o.k;
    if (k > 0) for (const [m, a] of [[3.6, 0.09], [2.2, 0.2]]) s("circle", { class: "lx-halo", cx: f1(x), cy: f1(y), r: f1(r * m), fill: hue(tone), "fill-opacity": f3(a * k) }, g);
    return s("circle", { cx: f1(x), cy: f1(y), r, fill: hot(tone) }, g);
  }

  function fade(svg, tone, a0, a1, id) {
    const defs = svg.querySelector("defs") || s("defs", null, svg);
    const g = s("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    s("stop", { offset: 0, "stop-color": hue(tone), "stop-opacity": a0 }, g);
    s("stop", { offset: 1, "stop-color": hue(tone), "stop-opacity": a1 }, g);
    return `url(#${id})`;
  }

  let serial = 0;
  const nextId = (p) => "lx" + p + ++serial;

  function canvasIn(host, W, H) {
    const dpr = Math.min(3, window.devicePixelRatio || 1), cv = h("canvas", { class: "lx-cv", width: Math.round(W * dpr), height: Math.round(H * dpr), "aria-hidden": "true" });
    host.append(cv);
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return g;
  }

  const LIGHTS = new Map();
  function sprite(name) {
    const tone = HUE[name] && name !== "flat" ? name : "white", a = ink(HUE[tone]), b = ink(HOT[tone]), key = tone + a + b;
    if (LIGHTS.has(key)) return LIGHTS.get(key);
    const cv = document.createElement("canvas"), n = 104, g = cv.getContext("2d");
    cv.width = cv.height = n;
    const f = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    for (const [at, c, k] of [[0, b, 1], [0.2, b, 0.96], [0.34, a, 0.92], [0.4, a, 0.3], [0.66, a, 0.09], [1, a, 0]]) f.addColorStop(at, rgba(c, k));
    g.fillStyle = f;
    g.fillRect(0, 0, n, n);
    LIGHTS.set(key, cv);
    return cv;
  }

  function light(g, x, y, r, o = {}) {
    const tone = o.tone || "white";
    g.save();
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = o.k === undefined ? 1 : clamp(o.k, 0, 1);
    if (o.hollow) {
      g.strokeStyle = rgba(ink(HOT[tone] && tone !== "flat" ? HOT[tone] : HOT.white), 1);
      g.lineWidth = Math.max(0.9, r * 0.3);
      g.beginPath();
      g.arc(x, y, r * 0.98, 0, 2 * Math.PI);
      g.stroke();
    } else g.drawImage(sprite(tone), x - r * 2.9, y - r * 2.9, r * 5.8, r * 5.8);
    g.restore();
  }

  function clip(svg, x, y, w, hh) {
    const id = nextId("c"), defs = svg.querySelector("defs") || s("defs", null, svg);
    s("rect", { x, y, width: Math.max(0, w), height: Math.max(0, hh) }, s("clipPath", { id }, defs));
    return `url(#${id})`;
  }

  const FIG = /^([+\u2212\u00b1\u2265\u2264<]*)([$\u20ac]?)([+\u2212]?[\d.,]+|\u2014)(\s?[A-Za-z%\u00d7]{1,4})?$/;
  function fig(text, o = {}) {
    const t = String(text), m = FIG.exec(t.trim());
    const cls = "lx-fig" + (o.size ? " is-" + o.size : "");
    if (!m) return h("span", { class: cls, "data-tone": o.tone || null }, t);
    const dot = m[3].lastIndexOf(".");
    return h("span", { class: cls, "data-tone": o.tone || null },
      m[1] ? h("i", { class: "lx-fig-s" }, m[1]) : null,
      m[2] ? h("i", { class: "lx-fig-c" }, m[2]) : null,
      o.split && dot > 0 ? [m[3].slice(0, dot), h("i", { class: "lx-fig-d" }, m[3].slice(dot))] : m[3],
      m[4] ? h("i", { class: "lx-fig-u" }, m[4]) : null);
  }

  const known = (values) => (values || []).map(isNum).filter((v) => v !== null);
  function rugBins(values, x) {
    const at = new Map();
    for (const v of known(values)) { const px = Math.round(x(v)); at.set(px, (at.get(px) || 0) + 1); }
    return at;
  }
  function shareBelow(values, v) {
    const all = known(values), at = isNum(v);
    return all.length && at !== null ? all.filter((q) => q <= at).length / all.length : null;
  }
  function median(values) {
    const v = known(values).sort((a, b) => a - b), m = v.length >> 1;
    return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null;
  }

  function rule(host, o) {
    const label = o.label || "";
    return stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, label);
      const lo = o.lo, hi = o.hi, pad = o.pad === undefined ? 1 : o.pad;
      const x = (v) => pad + (clamp(v, lo, hi) - lo) / ((hi - lo) || 1) * (W - 2 * pad);
      const foot = o.ends ? 13 : 0, y0 = H - foot - 0.5, tall = o.fill ? y0 - 1 : Math.min(o.tall || 14, y0 - 1), up = o.fill ? Math.round(tall * 0.66) : Math.min(o.rugTall || 9, y0 - 1), low = o.fill ? up : 7;
      const n = o.ticks || Math.max(10, Math.round(W / 7) - Math.round(W / 7) % 10);
      const major = o.major || n / (n % 4 === 0 ? 4 : 2);
      if (o.band) {
        const a = x(o.band[0]), b = x(o.band[1]);
        s("rect", { class: "lx-rule-b", x: f1(a), y: f1(y0 - low), width: f1(Math.max(1, b - a)), height: low }, svg);
      }
      if (Array.isArray(o.rug)) {
        const by = ["", "", "", ""];
        for (const [px, c] of rugBins(known(o.rug).filter((v) => v >= lo && v <= hi), x)) by[Math.min(4, c) - 1] += "M" + (px + 0.5) + " " + y0 + "v" + -up;
        by.forEach((d, i) => { if (d) s("path", { class: "lx-rug", "data-n": i + 1, d }, svg); });
      } else {
        const minor = [], mid = [];
        for (let i = 0; i <= n; i++) {
          const px = Math.round(pad + (i / n) * (W - 2 * pad)) + (i === n ? -0.5 : 0.5);
          (i % major === 0 ? mid : minor).push("M" + px + " " + y0 + "V" + (y0 - (i % major === 0 ? 6 : 3)));
        }
        s("path", { class: "lx-rule-t", d: minor.join("") }, svg);
        s("path", { class: "lx-rule-m", d: mid.join("") }, svg);
      }
      s("path", { class: "lx-rule-l", d: "M" + pad + " " + y0 + "H" + (W - pad) }, svg);
      for (const r of o.refs || []) {
        if (isNum(r.v) === null) continue;
        const px = x(r.v);
        s("path", { class: "lx-rule-r", d: "M" + f1(px) + " " + y0 + "v" + -(r.tall || 10) }, svg);
        const at = isNum(o.v) === null || tall < (r.tall || 10) + 2 ? null : x(o.v), aside = at !== null && r.text && Math.abs(at - px) < r.text.length * 2.9 + 3 ? (at < px ? 1 : -1) : 0;
        if (r.text) s("text", { class: "lx-tx-3", x: f1(aside ? at + aside * 5 : clamp(px, 12, W - 12)), y: f1(y0 - (r.tall || 10) - 3), "text-anchor": aside > 0 ? "start" : aside ? "end" : "middle", text: r.text }, svg);
      }
      if (o.jaws) {
        const a = f1(x(o.jaws[0])), b = f1(x(o.jaws[1])), t = Math.min(tall, up + 3);
        s("path", { class: "lx-rule-j", d: `M${a} ${y0}m3 ${-t}h-3v${t}h3M${b} ${y0}m-3 ${-t}h3v${t}h-3` }, svg);
      }
      if (isNum(o.v) !== null) {
        const px = x(o.v), tone = o.tone || "white";
        const from = o.from === undefined ? null : x(o.from);
        if (from !== null && Math.abs(px - from) > 0.5) beam(svg, "M" + f1(from) + " " + y0 + "H" + f1(px), { tone, w: 1.6, k: o.k === undefined ? 0.7 : o.k, cap: "butt" });
        beam(svg, "M" + f1(px) + " " + y0 + "v" + -tall, { tone, w: 2, k: o.k === undefined ? 0.8 : o.k, cap: "butt" });
      }
      if (o.ends) {
        s("text", { class: "lx-tx-3", x: 0, y: H - 1.5, text: o.ends[0] }, svg);
        if (o.ends[2]) s("text", { class: "lx-tx-3", x: f1(x(o.ends[3] === undefined ? (lo + hi) / 2 : o.ends[3])), y: H - 1.5, "text-anchor": "middle", text: o.ends[2] }, svg);
        s("text", { class: "lx-tx-3", x: W, y: H - 1.5, "text-anchor": "end", text: o.ends[1] }, svg);
      }
    });
  }

  function spark(host, values, o = {}) {
    return stage(host, (el, W, H) => {
      const seen = (values || []).map(isNum), all = known(values);
      const svg = svgIn(el, W, H, o.label || "");
      if (all.length < 2) return;
      const vs = all.concat(isNum(o.ref) !== null ? [o.ref] : []);
      let lo = Math.min(...vs), hi = Math.max(...vs);
      if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
      const pr = o.right === undefined ? 5 : o.right, pt = o.top === undefined ? 4 : o.top, pb = o.bottom === undefined ? 4 : o.bottom;
      const X = (i) => (o.left || 0) + i / ((o.n || values.length) - 1 || 1) * (W - pr - (o.left || 0));
      const Y = (v) => pt + (hi - v) / (hi - lo) * (H - pt - pb);
      const parts = runs(seen.map((v, i) => (v === null ? null : [X(i), Y(v)]))), draw = o.smooth === false ? pathOf : smooth, long = parts.filter((r) => r.length > 1);
      const d = long.map(draw).join(""), last = parts[parts.length - 1], e = last[last.length - 1];
      const tone = o.tone || "white";
      if (isNum(o.ref) !== null) s("path", { class: "lx-ref", d: "M0 " + f1(Y(o.ref)) + "H" + W }, svg);
      if (o.area && d) s("path", { d: long.map((r) => draw(r) + "L" + f1(r[r.length - 1][0]) + " " + H + "L" + f1(r[0][0]) + " " + H + "Z").join(""), fill: fade(svg, tone, o.area, 0, nextId("a")) }, svg);
      if (d) beam(svg, d, { tone, w: o.w || 1.3, k: o.k === undefined ? 0.45 : o.k });
      for (const r of parts) if (r.length === 1 && r !== last) point(svg, r[0][0], r[0][1], { tone, r: 0.9, k: 0 });
      if (o.end !== false) point(svg, e[0], e[1], { tone: o.endTone || tone, r: o.r || 1.9, k: 0.8 });
    });
  }

  function spectrum(host, values, o = {}) {
    const v = Float64Array.from(known(values)).sort();
    return stage(host, (el, W, H) => {
      const dpr = Math.min(3, window.devicePixelRatio || 1), cw = Math.round(W * dpr), ch = Math.round(H * dpr);
      const cv = h("canvas", { class: "lx-cv", width: cw, height: ch, role: "img", "aria-label": o.label || "" });
      el.append(cv);
      const n = v.length, g = cv.getContext("2d");
      if (!n || !g) return;
      const mags = Float64Array.from(v, Math.abs).sort(), top = mags[Math.floor(0.97 * (n - 1))] || 1;
      const line = Math.max(1, Math.round(dpr)), pitch = n * (line + Math.round(dpr)) <= cw ? Math.max(line + 1, Math.floor(cw / n)) : line;
      const cols = Math.floor(cw / pitch), up = hue("up"), down = hue("down"), upH = hot("up"), downH = hot("down");
      const zero = v.findIndex((x) => x >= 0), split = zero < 0 ? n : zero;
      for (let c = 0; c < cols; c++) {
        const a = Math.floor((c / cols) * n), b = Math.max(a + 1, Math.floor(((c + 1) / cols) * n));
        let sum = 0;
        for (let i = a; i < b; i++) sum += v[i];
        const m = sum / (b - a), k = Math.min(1, Math.abs(m) / top), tall = Math.max(2 * dpr, ch * (0.22 + 0.78 * Math.sqrt(k)));
        g.globalAlpha = 0.16 + 0.84 * Math.pow(k, 0.62);
        g.fillStyle = m >= 0 ? (k > 0.82 ? upH : up) : k > 0.82 ? downH : down;
        g.fillRect(c * pitch, ch - tall, Math.max(1, pitch > 2 * dpr ? line : pitch), tall);
      }
      g.globalAlpha = 1;
      g.fillStyle = cssVar("--label-1");
      g.fillRect(Math.round((split / n) * cw), 0, Math.max(1, Math.round(dpr)), ch);
    });
  }

  function emission(host, values, o = {}) {
    const v = known(values);
    return stage(host, (el, W, H) => {
      const foot = o.ends ? 13 : 0, dpr = Math.min(3, window.devicePixelRatio || 1), cw = Math.round(W * dpr), ch = Math.round((H - foot) * dpr);
      const cv = h("canvas", { class: "lx-cv lx-em", width: cw, height: ch, style: { height: H - foot + "px" }, role: "img", "aria-label": o.label || "" });
      el.append(cv);
      const g = cv.getContext("2d"), t = o.log ? (x) => Math.log(Math.max(1e-9, x)) : (x) => x;
      const a = t(o.lo), b = t(o.hi), X = (x) => (clamp(t(x), a, b) - a) / ((b - a) || 1);
      if (!g || !v.length) return;
      const line = Math.max(1, Math.round(dpr)), bins = new Float64Array(Math.ceil(cw / line));
      for (const x of v) bins[Math.min(bins.length - 1, Math.floor(X(x) * bins.length))] += 1;
      const top = Float64Array.from(bins).sort()[Math.floor(0.95 * (bins.length - 1))] || 1;
      g.fillStyle = hue(o.tone || "white");
      bins.forEach((c, i) => {
        if (!c) return;
        g.globalAlpha = 0.08 + 0.62 * (1 - Math.exp(-1.4 * c / top));
        g.fillRect(i * line, 0, line, ch);
      });
      g.globalAlpha = 1;
      const svg = svgIn(el, W, H, "");
      if (isNum(o.v) !== null) beam(svg, "M" + f1(X(o.v) * W) + " 0V" + (H - foot), { tone: o.mark || "white", w: 2, k: 1, cap: "butt" });
      if (o.ends) o.ends.forEach(([x, text], i) => s("text", { class: "lx-tx-3", x: f1(X(x) * W), y: H - 1.5, "text-anchor": i === 0 ? "start" : i === o.ends.length - 1 ? "end" : "middle", text }, svg));
    });
  }

  function fam(rows, label) {
    return h("div", { class: "lx-fam", role: "list", "aria-label": label }, rows.map((r) => {
      const v = isNum(r.v), w = v === null ? 0 : Math.min(100, Math.abs(v)) / (r.signed ? 2 : 1);
      return h("span", { class: "lx-fam-r", role: "listitem" }, h("span", { class: "lx-fam-k" }, r.k),
        h("span", { class: "lx-fam-b" + (r.signed ? " is-signed" : ""), "aria-hidden": "true" }, v === null ? null
          : h("i", { "data-tone": r.signed ? toneOf(v) : null, style: { left: f1(!r.signed ? 0 : v < 0 ? 50 - w : 50) + "%", width: f1(Math.max(1, w)) + "%", "--k": f3(0.35 + 0.65 * Math.abs(v) / 100) } })),
        h("span", { class: "lx-fam-v" }, r.text));
    }));
  }

  function facts(host, rows) {
    host.classList.add("lx-facts");
    host.replaceChildren(...rows.filter(Boolean).flatMap((r) => [
      h("span", { class: "lx-fact-k", title: r.why || null }, r.k),
      h("b", { class: "lx-fact-v", "data-tone": r.tone && r.tone !== "flat" ? r.tone : null, title: r.why || null }, r.v === null || r.v === undefined ? UI.DASH : r.v),
    ]));
    return host;
  }

  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function unpack(text) {
    if (typeof text !== "string" || text.length < 4 || text.length % 2) return [];
    const out = [];
    for (let i = 0; i < text.length; i += 2) {
      const a = B64.indexOf(text[i]), b = B64.indexOf(text[i + 1]);
      if (a < 0 || b < 0) return [];
      out.push((a * 64 + b) / 4095);
    }
    return out;
  }

  const lamped = new WeakMap(), LAMP_HOLD = 24, LAMPS = ".ui-card, .hm-kpi, .ftg-card, .ft-gchart, .ft-rail, .ft-strip";
  let lampW = 0, lampR = 1;
  function lampOn(early) {
    if (window.innerWidth !== lampW) { lampW = window.innerWidth; lampR = Math.hypot(lampW, window.innerHeight) || 1; }
    const born = [];
    for (const el of document.querySelectorAll(LAMPS)) {
      const was = lamped.get(el);
      if ((early && was) || !el.offsetWidth) continue;
      let x = 0, y = 0;
      for (let at = el; at; at = at.offsetParent) { x += at.offsetLeft; y += at.offsetTop; }
      if (was && was.R === lampR && Math.abs(was.x - x) < LAMP_HOLD && Math.abs(was.y - y) < LAMP_HOLD) continue;
      lamped.set(el, { x, y, R: early ? 0 : lampR });
      if (early) { el.dataset.lamp = "new"; born.push(el); }
      const q = Math.hypot(Math.max(0, x), Math.max(0, y)) / (0.85 * lampR);
      el.style.setProperty("--lit", f3(0.34 + 0.66 / ((1 + q * q) * Math.sqrt(1 + q * q))));
    }
    if (!born.length) return;
    void document.body.offsetWidth;
    for (const el of born) delete el.dataset.lamp;
  }
  function centre(list) {
    const on = list.querySelector('[aria-selected="true"], [aria-current]');
    if (on && list.scrollWidth > list.clientWidth + 1) list.scrollLeft = on.offsetLeft - list.offsetLeft - (list.clientWidth - on.offsetWidth) / 2;
  }
  function strips() {
    for (const list of document.querySelectorAll(".mk-tabs, .fd-tabs, .mc-tabs, .fl-tabs")) {
      if (list.dataset.lx) continue;
      list.dataset.lx = "1";
      centre(list);
      if (window.MutationObserver) new MutationObserver(() => centre(list)).observe(list, { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
    }
  }
  let opened = null;
  const NAMED = 'a[href*="/flows/ticker/"]', ROW = 'tr, li, [role="listitem"], [role="row"]';
  const named = (address) => {
    try { const u = new URL(address, location.href); return u.origin === location.origin && u.pathname === "/flows/ticker/" ? (u.searchParams.get("t") || "").toUpperCase() : ""; } catch { return ""; }
  };
  addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest(NAMED) : null;
    opened = a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey ? a.closest(ROW) || a : null;
  }, true);
  addEventListener("unhandledrejection", (e) => { if (e.reason instanceof DOMException && /^Transition was /.test(e.reason.message)) e.preventDefault(); });
  const forgive = (move) => { if (move) for (const told of [move.updateCallbackDone, move.ready, move.finished]) if (told) told.catch(() => {}); };
  addEventListener("pageswap", (e) => {
    forgive(e.viewTransition);
    if (!e.viewTransition || !opened || !opened.isConnected) return;
    document.body.dataset.lxFrom = "1";
    opened.dataset.lxOpen = "1";
  });
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    delete document.body.dataset.lxFrom;
    for (const el of document.querySelectorAll("[data-lx-open]")) delete el.dataset.lxOpen;
  });
  if (document.prerendering) {
    const kept = () => document.cookie.split("; ").filter((c) => /^(fn_rail|fx_side|fx_snow)=/.test(c)).sort().join(), then = kept();
    document.addEventListener("prerenderingchange", () => { if (kept() !== then) location.reload(); }, { once: true });
  }
  addEventListener("pagereveal", (e) => {
    forgive(e.viewTransition);
    const from = e.viewTransition && window.navigation && navigation.activation && navigation.activation.from, t = from && from.url ? named(from.url) : "";
    if (!t || named(location.href)) return;
    const a = [...document.querySelectorAll(NAMED)].find((x) => named(x.href) === t && x.checkVisibility({ visibilityProperty: true }) && x.getBoundingClientRect().bottom > 0 && x.getBoundingClientRect().top < innerHeight);
    if (!a) return;
    const row = a.closest(ROW) || a, done = () => { delete row.dataset.lxOpen; };
    row.dataset.lxOpen = "1";
    e.viewTransition.finished.then(done, done);
  });

  function room() {
    const bar = document.getElementById("fxBar"), sp = bar && bar.querySelector(".fx-bar-sp");
    if (!sp || !window.ResizeObserver) return;
    let held = 0;
    new ResizeObserver(() => {
      const end = Math.ceil((document.documentElement.clientWidth - sp.getBoundingClientRect().right) / 8) * 8;
      if (end > 0 && end !== held) document.body.style.setProperty("--bar-end", (held = end) + "px");
    }).observe(sp);
  }
  room();

  let lifted = null;
  const lift = () => {
    const on = window.scrollY > 3;
    if (on === lifted) return;
    lifted = on;
    if (on) document.body.dataset.lift = "1"; else delete document.body.dataset.lift;
  };
  addEventListener("scroll", lift, { passive: true });
  lift();

  const ACROSS = ".ui-chart, .hm-stage, .hx-scrub, .bx-scrub, .bd-field, .sc-h, .sg-scene, .fb-canvas, .fl-plot, .fn-stage, .ftg-svg, .ftsf-cv, .vm-svg, .vw-plot, .wk-h, .wk-f, .bk-plot";
  let touch = {};
  const hold = (e) => {
    const [a, b] = e.touches, x = Math.abs(a.clientX - touch.x), y = Math.abs(a.clientY - touch.y);
    if (touch.way === "pan-y" && x + y > 7) touch.way = !b && x > y && "none";
    if (touch.way === "none" && e.cancelable) e.preventDefault();
  };
  const holdTouch = (el) => el.addEventListener("touchmove", hold, { passive: false });
  const SHEET = matchMedia("(max-width: 767.98px)");
  let pull = null;
  addEventListener("pointerdown", (e) => {
    if (!/touch|pen/.test(e.pointerType)) return;
    const on = e.target;
    let el = on, way = on.matches("input") ? "" : "auto";
    while (el && way === "auto") { const c = getComputedStyle(el); way = c.touchAction; el = !/auto|scroll/.test(c.overflow) && el.parentElement; }
    touch = { x: e.clientX, y: e.clientY, way: way.split(" ")[0] };
    if (touch.way !== "none") return;
    holdTouch(on);
    el = SHEET.matches && !on.closest("button, a, input, select, textarea") && on.closest("dialog:not(.ui-pal, .mn), .ui-pop, .ak-dock-panel, .orc-sheet, .fx-side");
    if (el && touch.y - el.getBoundingClientRect().top < 56) pull = { el, y: touch.y, at: e.timeStamp, d: 0, id: e.pointerId };
  }, true);
  addEventListener("pointermove", (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    pull.d = Math.max(0, e.clientY - pull.y);
    pull.el.style.transition = "none";
    pull.el.style.translate = "0 " + pull.d + "px";
  }, { passive: true });
  const drop = (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const { el, d, at } = pull, shut = e.type === "pointerup" && (d > 96 || (d > 24 && d / Math.max(1, e.timeStamp - at) > 0.6));
    pull = null;
    el.style.transition = "";
    setTimeout(() => { el.style.translate = ""; }, shut && !el.close && !el.popover ? 400 : 0);
    if (shut) { const x = el.querySelector(".ak-dock-close, .orc-close"); if (x) x.click(); else if (el.close) el.close(); else if (el.popover) el.hidePopover(); else UI.shell.closeSidebar(); }
  };
  addEventListener("pointerup", drop);
  addEventListener("pointercancel", drop);

  function sheet(o) {
    const id = o.id || nextId("s"), glyph = UI.glyph("x");
    const title = h("h2", { class: "lx-sheet-t", id: id + "T", tabindex: "-1" }, o.title), meta = h("span", { class: "lx-meta" }, o.meta || "");
    const body = h("div", { class: "lx-sheet-b" });
    const el = h("dialog", { class: "lx-sheet" + (o.wide ? " is-wide" : ""), id, "aria-labelledby": id + "T" },
      h("header", { class: "lx-sheet-h" }, title, meta, o.actions || null, h("button", { class: "lx-x", type: "button", "aria-label": "Close", onclick: () => el.close() }, glyph)), body);
    let down = null, from = null;
    el.addEventListener("pointerdown", (e) => { down = e.target; });
    el.addEventListener("click", (e) => { if (e.target === el && down === el) el.close(); });
    el.addEventListener("close", () => { if (el.open) return; if (from && from.isConnected) from.focus({ preventScroll: true }); from = null; if (o.onClose) o.onClose(); });
    document.body.append(el);
    return Object.freeze({
      el, body, title, meta,
      open(opener) { from = opener || document.activeElement; if (!el.open) el.showModal(); title.focus({ preventScroll: true }); },
      close() { if (el.open) el.close(); },
    });
  }

  addEventListener("load", strips);
  addEventListener("resize", () => { for (const list of document.querySelectorAll("[data-lx]")) centre(list); });

  let lampAt = 0;
  const lampSoon = () => { clearTimeout(lampAt); lampAt = setTimeout(() => { lampOn(); document.querySelectorAll(ACROSS).forEach(holdTouch); }, 120); };
  addEventListener("resize", lampSoon);
  addEventListener("load", lampSoon);
  if (window.MutationObserver) new MutationObserver(() => { lampOn(true); lampSoon(); }).observe(document.body, { childList: true, subtree: true });

  const JUDGE = Object.freeze({ READ: 60, LINE: 45, SPAN: 390, LEAST: 100 });
  const gone = (iso, minutes, now) => UI.freshness.market(new Date(now)).open && !(now - Date.parse(iso) < minutes * 60000);
  const judged = (block, session = null, now = Date.now()) => (block && block.status === "ok" && (session === null || block.session === session) && !gone(block.asOf, JUDGE.READ, now) ? block : null);
  const measured = (story, now = Date.now()) => (story && story.line && !gone(story.line.asOf, JUDGE.LINE, now) ? story.line : null);

  const toldAt = (iso, session) => { const day = UI.F.trtDay(iso); return (session && day && day !== session ? UI.F.day(day) + " " : "") + UI.F.time(iso); };
  const pathFrom = (paths, t) => (paths && paths.bp ? paths : paths && paths.of && paths.of[t] ? { from: paths.from, span: paths.span, m: paths.m, bp: paths.of[t] } : null);
  const readAt = (path, m) => Date.parse(path.from) + Math.round(m * 60) * 1000;
  function splitOf(path, at) {
    const pts = path ? path.m.map((m, i) => [m, isNum(path.bp[i])]).filter((q) => q[1] !== null) : [];
    if (pts.length < 2) return null;
    const t = clamp((Date.parse(at) - Date.parse(path.from)) / 60000, pts[0][0], pts[pts.length - 1][0]), k = Math.max(0, pts.findLastIndex((q) => readAt(path, q[0]) <= Date.parse(at))), v = pts[k][1];
    return { all: pts, node: [t, v], since: pts[k][0], before: pts.slice(0, pts[k][0] < t ? k + 1 : k).concat([[t, v]]), after: [[t, v]].concat(pts.slice(k + 1)) };
  }
  const litTone = (line) => { const tone = line && line.state !== "within" ? toneOf(line.after) : "flat"; return tone === "flat" ? "white" : tone; };
  const afterShare = (line) => { const a = Math.abs(line.after || 0), b = Math.abs(line.before || 0); return a + b > 0 ? a / (a + b) : 0; };
  function split(host, o) {
    const cut = splitOf(o.path, o.at);
    if (!cut) return null;
    return stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, o.label || ""), vs = cut.all.map((q) => q[1]), mid = (Math.min(...vs) + Math.max(...vs)) / 2, half = Math.max(JUDGE.LEAST, Math.max(...vs) - Math.min(...vs)) / 2, lo = mid - half, hi = mid + half, pad = 3, x = (m) => 1 + clamp(m / ((o.path.span || JUDGE.SPAN) - 10), 0, 1) * (W - 5), y = (v) => pad + (hi - v) / (hi - lo) * (H - 2 * pad), at = (list) => list.map(([m, v]) => [x(m), y(v)]);
      const k = o.line ? afterShare(o.line) : 0;
      if (cut.before.length > 1) s("path", { class: "lx-split-b", d: pathOf(at(cut.before)) }, svg);
      if (cut.after.length > 1) beam(svg, pathOf(at(cut.after)), { tone: litTone(o.line), w: 1.4, k });
      point(svg, x(cut.node[0]), y(cut.node[1]), { tone: "white", r: 1.7, k: 0.6 });
    });
  }

  const lux = Object.freeze({ stage, settle, svgIn, pathOf, smooth, runs, halo, beam, point, fade, clip, nextId, sheet, canvasIn, light, fig, rule, rugBins, shareBelow, median, facts, spark, spectrum, emission, fam, unpack, judged, measured, toldAt, pathFrom, readAt, splitOf, afterShare, litTone, split, toneOf, hue, hot, ink, rgba, clamp, f1, f3 });
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { lux }));

  if (document.getElementById("fxSky")) {
    const sky = UI.defer("sky");
    let asked = false;
    for (const el of ["fxSkyB", "fxSkyW"].map((id) => document.getElementById(id))) if (el) el.addEventListener("click", () => {
      if (el.dataset.info || asked) return;
      asked = true;
      sky.then(() => el.click());
    });
    const pill = document.getElementById("fxFresh");
    let held = false;
    if (pill) pill.addEventListener("click", (e) => {
      if (held || window.FlowsUI.sky) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (held === null) return;
      held = null;
      Promise.race([sky, new Promise((done) => setTimeout(done, 1500))]).then(() => { held = true; pill.click(); });
    }, true);
  }
})();
