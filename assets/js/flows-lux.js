(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || !document.body || document.body.dataset.lux !== "1") return;
  const { h, F } = UI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const usd = (v, sign) => F.money(v, sign === true);
  const NS = "http://www.w3.org/2000/svg";

  function lead() {
    const bar = document.getElementById("fxBar"), sp = bar && bar.querySelector(".fx-bar-sp"), h1 = document.querySelector("#flowsMain h1");
    if (!sp || !h1 || bar.querySelector(".fx-bar-lead")) return;
    const box = h("div", { class: "fx-bar-lead lx-lead" }), row = h1.parentElement, name = h1.closest(".ft-name");
    bar.insertBefore(box, document.getElementById("lxWx") || sp);
    if (name) { box.append(name); return; }
    const stamp = row.querySelector(":scope > [id$=Meta], :scope > [id$=Stamp]");
    box.append(h1);
    if (stamp) { stamp.classList.add("lx-stamp"); box.append(stamp); }
    if (![...row.children].some((c) => !c.hidden && (c.children.length || c.textContent.trim() || c.id))) row.classList.add("lx-empty");
  }
  lead();

  function inks() {
    const make = (tag, at, kids) => { const n = document.createElementNS(NS, tag); for (const k of Object.keys(at)) n.setAttribute(k, at[k]); n.append(...(kids || [])); return n; };
    const fade = (id, hue, line) => make("linearGradient", { id, ...line }, [make("stop", { offset: 0, style: "stop-color: var(" + hue + "-high); stop-opacity: 0.3" }), make("stop", { offset: 1, style: "stop-color: var(" + hue + ")" })]);
    document.body.append(make("svg", { width: 0, height: 0, "aria-hidden": "true", focusable: "false", class: "lx-inks" }, [make("defs", {}, [
      fade("lxRight", "--lx-jade", { x1: 0, y1: 0, x2: 1, y2: 0 }), fade("lxLeft", "--lx-ember", { x1: 1, y1: 0, x2: 0, y2: 0 }),
      fade("lxUp", "--lx-jade", { x1: 0, y1: 1, x2: 0, y2: 0 }), fade("lxDown", "--lx-ember", { x1: 0, y1: 0, x2: 0, y2: 1 }),
      fade("lxFall", "--lx-ember", { x1: 0, y1: 1, x2: 0, y2: 0 }), fade("lxIce", "--lx-ice", { x1: 0, y1: 1, x2: 0, y2: 0 }),
    ])]));
  }
  inks();

  const CACHE = new Map();
  function rgb(name) {
    if (CACHE.has(name)) return CACHE.get(name);
    const p = document.createElement("i");
    p.style.color = "var(" + name + ")";
    p.style.forcedColorAdjust = "none";
    p.hidden = true;
    document.body.append(p);
    const m = (getComputedStyle(p).color.match(/[\d.]+/g) || [255, 255, 255]).map(Number);
    p.remove();
    const c = m.length > 3 ? m.slice(0, 4) : [...m.slice(0, 3), 1];
    CACHE.set(name, c);
    return c;
  }
  const css = (name, a = 1) => { const c = rgb(name); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (c[3] * a).toFixed(3) + ")"; };
  const heat = (name, t, a = 1) => {
    const p = rgb(name), q = rgb(name + "-high"), k = 0.3 + 0.7 * clamp(t, 0, 1);
    return "rgba(" + [0, 1, 2].map((i) => Math.round(q[i] + (p[i] - q[i]) * k)).join(",") + "," + a.toFixed(3) + ")";
  };
  const font = (px, weight = 400) => weight + " " + px + "px " + (UI.cssVar("--font-text") || "sans-serif");
  const size = (name, fallback) => parseFloat(UI.cssVar(name)) || fallback;
  const path = (pts) => {
    const p = new Path2D(), n = pts.length;
    if (!n) return p;
    p.moveTo(pts[0][0], pts[0][1]);
    if (n < 3) { for (let i = 1; i < n; i++) p.lineTo(pts[i][0], pts[i][1]); return p; }
    const dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0] || 1e-6; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    for (let i = 0; i < n - 1; i++) { const k = dx[i] / 3; p.bezierCurveTo(pts[i][0] + k, pts[i][1] + t[i] * k, pts[i + 1][0] - k, pts[i + 1][1] - t[i + 1] * k, pts[i + 1][0], pts[i + 1][1]); }
    return p;
  };

  function surface(host, cls, paint) {
    const cv = h("canvas", { class: "lx-cv " + (cls || ""), "aria-hidden": "true" });
    host.append(cv);
    let raf = 0, dead = false;
    const run = () => {
      raf = 0;
      if (dead || !cv.isConnected) return;
      const W = Math.round(host.clientWidth), H = Math.round(host.clientHeight), K = Math.min(2, window.devicePixelRatio || 1);
      if (W < 8 || H < 8) return;
      if (cv.width !== Math.round(W * K) || cv.height !== Math.round(H * K)) { cv.width = Math.round(W * K); cv.height = Math.round(H * K); }
      const g = cv.getContext("2d");
      g.setTransform(K, 0, 0, K, 0, 0);
      g.clearRect(0, 0, W, H);
      paint(g, W, H, K);
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(run); };
    const ro = new ResizeObserver(ask);
    ro.observe(host);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ask);
    ask();
    return { el: cv, ask, destroy: () => { dead = true; ro.disconnect(); cv.remove(); } };
  }

  function text(g, str, x, y, o = {}) {
    g.font = font(o.px || size("--lx-1", 11), o.w || 400);
    g.textAlign = o.a || "left";
    g.textBaseline = o.b || "alphabetic";
    if (o.deep) {
      g.save();
      g.shadowColor = css("--lx-sky-0"); g.shadowBlur = 9 * g.getTransform().a; g.fillStyle = css("--lx-sky-0", 0.9);
      for (let i = 0; i < 3; i++) g.fillText(str, x, y);
      g.restore();
    }
    if (o.halo !== false) { g.strokeStyle = css("--lx-sky-0", 0.6); g.lineWidth = 3; g.lineJoin = "round"; g.strokeText(str, x, y); }
    g.fillStyle = css(o.c || "--label-3", o.k === undefined ? 1 : o.k);
    g.fillText(str, x, y);
    return g.measureText(str).width;
  }

  const SECTORS = [[/^tech|information tech/, "Technology"], [/health/, "Healthcare"], [/financ/, "Financials"], [/cyclical|discretionary/, "Cyclicals"], [/defensive|staples/, "Defensives"], [/^industr/, "Industrials"], [/^energy/, "Energy"], [/material/, "Materials"], [/^real est/, "Real estate"], [/^utilit/, "Utilities"], [/^comm(s|unic)/, "Comms"]];
  const sector = (name) => { const s = String(name).trim().toLowerCase(), hit = SECTORS.find((x) => x[0].test(s)); return hit ? hit[1] : name; };

  const SENTENCE = /(?<=[.!?]["\u201d)]?)\s+(?=[A-Z(\u2212+$\d-])/;
  const days = (s) => String(s).replace(/\b(20\d\d)-\d\d-\d\d\b/g, (m, y) => { const d = F.day(m); return d === UI.DASH ? m : d.replace(" ", "\u00a0") + (Number(y) === new Date().getUTCFullYear() ? "" : ",\u00a0" + y); });
  const CLAUSE = /; | \(|, (?=and |with |while |but )/g;
  function whole(el, node, full, { mark = " \u2026", clause = true } = {}) {
    const cut = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1, rest = el.querySelector(".lx-rest");
    if (rest) rest.remove();
    node.data = full;
    if (!cut()) return;
    const parts = full.split(SENTENCE);
    for (let k = parts.length - 1; k > 0; k--) {
      node.data = parts.slice(0, k).join(" ") + mark;
      if (cut()) continue;
      el.append(h("span", { class: "visually-hidden lx-rest" }, " " + parts.slice(k).join(" ")));
      return;
    }
    for (const at of clause ? [...parts[0].matchAll(CLAUSE)].map((m) => m.index).reverse() : []) {
      node.data = full.slice(0, at) + " \u2026";
      if (cut()) continue;
      el.append(h("span", { class: "visually-hidden lx-rest" }, full.slice(at)));
      return;
    }
    node.data = full;
  }

  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function unspark(str) {
    if (typeof str !== "string" || str.length < 4 || str.length % 2) return null;
    const out = [];
    for (let i = 0; i < str.length; i += 2) { const a = B64.indexOf(str[i]), b = B64.indexOf(str[i + 1]); if (a < 0 || b < 0) return null; out.push(((a << 6) | b) / 4095); }
    return out;
  }

  const sheetOf = (w, h2) => { const c = document.createElement("canvas"); c.width = w; c.height = h2; return c; };

  function curtain(g, W, H, o) {
    const q = o.q || 0.5, cw = Math.max(2, Math.round(W * q)), ch = Math.max(2, Math.round(H * q));
    const off = sheetOf(cw, ch), c2 = off.getContext("2d"), img = c2.createImageData(cw, ch), px = img.data;
    const { xs, ys, power, tone } = o, n = xs.length;
    const up = rgb("--lx-jade"), dn = rgb("--lx-ember"), mid = rgb("--lx-ice"), wh = rgb("--lx-ink");
    const upH = rgb("--lx-jade-high"), dnH = rgb("--lx-ember-high"), midH = rgb("--lx-ice-high");
    const hue = (t) => (t > 0 ? up : t < 0 ? dn : mid), high = (t) => (t > 0 ? upH : t < 0 ? dnH : midH);
    const x0 = xs[0], x1 = xs[n - 1], tall = o.tall, gain = o.gain || 1;
    let i = 0;
    for (let cx = 0; cx < cw; cx++) {
      const x = (cx + 0.5) / q;
      if (x < x0 || x > x1) continue;
      while (i < n - 2 && x >= xs[i + 1]) i++;
      const t = (x - xs[i]) / (xs[i + 1] - xs[i] || 1), Y = ys[i] + (ys[i + 1] - ys[i]) * t;
      const j = t < 0.5 ? Math.max(0, i - 1) : Math.min(n - 2, i + 1), e = Math.abs(t - 0.5) * 2, k = 0.5 * Math.pow(e, 3);
      const P = power[i] * (1 - k) + power[j] * k, ca = hue(tone[i]), cb = hue(tone[j]), ha = high(tone[i]), hb = high(tone[j]);
      const hr = ha[0] * (1 - k) + hb[0] * k, hg = ha[1] * (1 - k) + hb[1] * k, hbl = ha[2] * (1 - k) + hb[2] * k;
      const r = ca[0] * (1 - k) + cb[0] * k, gg = ca[1] * (1 - k) + cb[1] * k, b = ca[2] * (1 - k) + cb[2] * k;
      const L = tall * (0.34 + 0.9 * P), edge = Math.min(1, (x - x0) / 14);
      for (let cy = 0; cy < ch; cy++) {
        const d = Y - (cy + 0.5) / q;
        let a, wht = 0;
        if (d >= 0) { a = P * 0.62 * Math.exp(-d / L) + 0.42 * Math.exp(-d / 7) * (0.4 + 0.6 * P); wht = 0.5 * Math.exp(-d / 5); }
        else { a = 0.5 * Math.exp(d / 1.6) + (0.05 + 0.10 * P) * Math.exp(d / 26); }
        a *= edge * gain;
        if (a < 0.004) continue;
        const at = (cy * cw + cx) * 4;
        const s = d > 0 ? Math.min(1, d / (tall * 0.8)) : 0, R = r + (hr - r) * s, G = gg + (hg - gg) * s, B = b + (hbl - b) * s;
        px[at] = R + (wh[0] - R) * wht; px[at + 1] = G + (wh[1] - G) * wht; px[at + 2] = B + (wh[2] - B) * wht;
        px[at + 3] = Math.min(255, a * 255);
      }
    }
    c2.putImageData(img, 0, 0);
    g.save();
    g.globalCompositeOperation = "screen";
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(off, 0, 0, W, H);
    g.restore();
  }

  function stepsOf(net) {
    const d = [];
    for (let i = 0; i < net.length - 1; i++) d.push(net[i + 1] - net[i]);
    const m = d.map(Math.abs).sort((a, b) => a - b), top = m[Math.floor(m.length * 0.94)] || m[m.length - 1] || 1;
    return { tone: d.map((v) => Math.sign(v)), power: d.map((v) => 0.10 + 0.90 * Math.pow(Math.min(1, Math.abs(v) / top), 0.75)), top };
  }

  function front(host, first) {
    let o = first, cur = -1, geo = null;
    const box = h("div", { class: "lx-front", tabindex: "0", role: "img" });
    const read = h("div", { class: "lx-read", hidden: true });
    const live = h("p", { class: "visually-hidden", "aria-live": "polite" });
    host.append(box, live);
    const plot = surface(box, "", paint);
    box.append(read);

    function layout(W, H) {
      const lay = o.layout ? o.layout(W, H) : {};
      const top = lay.top ?? 18, bottom = H - (lay.foot ?? 22) - (lay.pad ?? 14), left = lay.left ?? 0, right = W - (lay.right ?? 0);
      const pts = o.t.map((t, i) => ({ t, v: o.net[i], i })).filter((p) => fin(p.t) && fin(p.v));
      const all = pts.map((p) => p.v).concat(o.legs ? [...o.call, ...o.put].filter(fin) : []);
      const lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 1;
      const x = (t) => left + ((t - o.open) / (o.close - o.open)) * (right - left);
      const y = (v) => top + ((hi - v) / span) * (bottom - top);
      return { W, H, top, bottom, left, right, pts, lo, hi, x, y, foot: lay.foot ?? 22 };
    }
    function paint(g, W, H) {
      geo = layout(W, H);
      const { pts, x, y, top, bottom, left, right } = geo;
      if (pts.length < 2) return;
      const xs = pts.map((p) => x(p.t)), ys = pts.map((p) => y(p.v)), st = stepsOf(pts.map((p) => p.v));
      const zero = y(0);
      g.strokeStyle = css("--sep-strong");
      g.lineWidth = 1;
      g.setLineDash([2, 4]);
      g.beginPath(); g.moveTo(left, Math.round(zero) + 0.5); g.lineTo(right, Math.round(zero) + 0.5); g.stroke();
      g.setLineDash([]);
      curtain(g, W, H, { xs, ys, power: st.power, tone: st.tone, tall: (o.tall || 0.62) * (bottom - top + 40), gain: o.gain || 1 });
      if (o.legs) for (const [arr, name, dash] of [[o.call, "Calls", []], [o.put, "Puts", [3, 3]]]) {
        const leg = pts.filter((p) => fin(arr[p.i])).map((p) => [x(p.t), y(arr[p.i])]);
        if (leg.length < 2) continue;
        const [lx, lyy] = leg[leg.length - 1];
        g.strokeStyle = css("--label-2", 0.62); g.lineWidth = 1; g.setLineDash(dash); g.stroke(path(leg)); g.setLineDash([]);
        const lab = W - lx > 100 ? name + " " + usd(arr[pts[pts.length - 1].i], true) : name;
        text(g, lab, Math.min(W - 2, lx + 9), lyy + 4, { px: size("--lx-1", 11), c: "--label-2", a: W - lx < 38 ? "right" : "left" });
      }
      const hue = pts[pts.length - 1].v < 0 ? "--lx-ember" : "--lx-jade", line = path(xs.map((v, i) => [v, ys[i]]));
      g.save();
      g.lineCap = "round"; g.lineJoin = "round";
      g.strokeStyle = css(hue, 0.5); g.lineWidth = 5; g.filter = "blur(4px)"; g.stroke(line);
      g.filter = "none";
      g.strokeStyle = css("--lx-ink", 0.96); g.lineWidth = o.stroke || 1.6; g.stroke(line);
      g.restore();
      const px = size("--lx-1", 11), base = H - geo.foot, ly = base + 13;
      const every = [30, 60, 120].find((m) => ((right - left) * m) / (o.close - o.open) >= 46) || 180;
      for (let m = Math.ceil(o.open / every) * every; m <= o.close; m += every) {
        const X = x(m);
        if (X < left + 18 || X > right - 18) continue;
        g.fillStyle = css("--sep-strong"); g.fillRect(Math.round(X), base - 3, 1, 3);
        text(g, F.tick(m), X, ly, { a: "center", px, c: "--label-2" });
      }
      if (!o.quiet) {
        const zx = Math.min(right - 6, x(o.close) - 6);
        text(g, "0", zx, zero - 4, { a: "right", px });
        const li = pts.reduce((a, p, i) => (p.v < pts[a].v ? i : a), 0), hI = pts.reduce((a, p, i) => (p.v > pts[a].v ? i : a), 0);
        const ends = pts.length - 1;
        const mark = (i, below) => {
          const X = xs[i], Y = ys[i], str = usd(pts[i].v);
          g.fillStyle = css("--lx-ink"); g.beginPath(); g.arc(X, Y, 1.8, 0, 7); g.fill();
          g.font = font(px); const w = g.measureText(str).width;
          const cx = clamp(X, left + w / 2 + 4, right - w / 2 - 4), near = ys.filter((v, k) => Math.abs(xs[k] - cx) <= w / 2 + 8), low = Math.max(Y, ...near) + 14, under = below && low <= base - 5;
          text(g, str, cx, under ? low : Math.min(Y, ...near) - 8, { a: "center", px, c: "--label-2", deep: below && !under });
        };
        if (li !== ends && Math.abs(xs[li] - xs[ends]) > 54 && pts[li].v < 0) mark(li, true);
        if (hI !== ends && Math.abs(xs[hI] - xs[ends]) > 54 && pts[hI].v > 0 && xs[hI] > left + 20) mark(hI, false);
      }
      const ex = xs[xs.length - 1], ey = ys[ys.length - 1];
      const glow = g.createRadialGradient(ex, ey, 0, ex, ey, 16);
      glow.addColorStop(0, css(hue, 0.75)); glow.addColorStop(1, css(hue, 0));
      g.fillStyle = glow; g.fillRect(ex - 16, ey - 16, 32, 32);
      g.fillStyle = css("--lx-white"); g.beginPath(); g.arc(ex, ey, 3.2, 0, 7); g.fill();
      if (o.now) {
        g.font = font(px, 500);
        const beside = W - ex - 11 >= g.measureText(o.now).width;
        text(g, o.now, beside ? ex + 9 : W - 2, beside ? ey + 4 : ey - 12, { px, c: "--label-1", w: 500, a: beside ? "left" : "right" });
      }
      if (cur >= 0 && pts[cur]) {
        const X = xs[cur];
        g.lineWidth = 1; g.strokeStyle = css("--label-2", 0.7); g.beginPath(); g.moveTo(Math.round(X) + 0.5, top); g.lineTo(Math.round(X) + 0.5, bottom); g.stroke();
        g.fillStyle = css("--lx-white"); g.beginPath(); g.arc(X, ys[cur], 3, 0, 7); g.fill();
      }
    }
    function at(i) {
      const p = geo && geo.pts[i];
      cur = p ? i : -1;
      if (o.onAt) o.onAt(p ? p.i : -1);
      read.hidden = !p;
      if (p) {
        const cell = (k, v) => [h("span", null, k), h("b", null, v)];
        read.replaceChildren(...cell(F.tick(p.t) + " TRT", usd(p.v, true)), ...(o.call && fin(o.call[p.i]) ? cell("Calls", usd(o.call[p.i], true)) : []), ...(o.put && fin(o.put[p.i]) ? cell("Puts", usd(o.put[p.i], true)) : []));
        const X = geo.x(p.t), w = read.offsetWidth || 120;
        read.style.left = clamp(X + 12 + w > geo.W ? X - w - 12 : X + 12, 4, Math.max(4, geo.W - w - 4)) + "px";
        read.style.top = Math.max(4, geo.top - 6) + "px";
      }
      plot.ask();
    }
    box.addEventListener("pointermove", (e) => {
      if (!geo || !geo.pts.length) return;
      const X = e.clientX - box.getBoundingClientRect().left;
      let best = 0;
      geo.pts.forEach((p, i) => { if (Math.abs(geo.x(p.t) - X) < Math.abs(geo.x(geo.pts[best].t) - X)) best = i; });
      if (best !== cur) at(best);
    });
    box.addEventListener("pointerleave", () => at(-1));
    box.addEventListener("blur", () => at(-1));
    box.addEventListener("keydown", (e) => {
      const n = geo ? geo.pts.length : 0;
      const to = { ArrowLeft: cur < 0 ? n - 1 : Math.max(0, cur - 1), ArrowRight: cur < 0 ? n - 1 : Math.min(n - 1, cur + 1), Home: 0, End: n - 1, Escape: -1 }[e.key];
      if (to === undefined || !n) return;
      e.preventDefault();
      at(to);
      live.textContent = cur >= 0 ? read.innerText.replace(/\s+/g, " ") : "";
    });
    const label = () => box.setAttribute("aria-label", (o.label || "Net tide") + ". Each ray is one step between reads: colour is its direction, brightness its size. Arrow keys read a point.");
    label();
    return { el: box, set: (next) => { o = next; label(); plot.ask(); }, destroy: () => { plot.destroy(); box.remove(); live.remove(); } };
  }

  function radar(host, first) {
    let o = first, cur = -1;
    const cv = surface(host, "lx-radar", (g, W, H) => {
      const px = size("--lx-1", 11), n = o.t.length, left = o.left, right = W - o.right, rowH = H / o.rows.length, x = (t) => left + ((t - o.open) / (o.close - o.open)) * (right - left);
      const steps = o.rows.map((r) => r.v.map((v, i) => (i && fin(v) && fin(r.v[i - 1]) ? v - r.v[i - 1] : null))), flat = steps.flat().filter(fin).map(Math.abs).sort((a, b) => a - b), most = flat[Math.floor(flat.length * 0.985)] || 1;
      const wide = o.rows.reduce((m, r) => Math.max(m, Math.abs(r.end)), 0) || 1;
      o.rows.forEach((r, k) => {
        const y = k * rowH, mid = y + rowH / 2, tall = Math.max(4, rowH - 4);
        g.fillStyle = css("--sep"); g.fillRect(left, Math.round(y + rowH) - 1, right - left, 1);
        for (let i = 1; i < n; i++) {
          const d = steps[k][i];
          if (!fin(d) || !d) continue;
          const a = Math.pow(clamp(Math.abs(d) / most, 0, 1), 0.72), x0 = x(o.t[i - 1]), w = Math.max(1, x(o.t[i]) - x0 - 0.8), hh = Math.max(1.5, tall * (0.2 + 0.8 * a));
          g.fillStyle = heat(d > 0 ? "--lx-jade" : "--lx-ember", a, 0.12 + 0.88 * a);
          g.fillRect(x0, mid - hh / 2, w, hh);
        }
        text(g, r.k, 0, mid + px * 0.36, { px, c: "--label-2", halo: false });
        if (o.right >= 100) {
          const cx = right + 34, half = 22, bw = Math.max(1.5, Math.abs(r.end) / wide * half);
          g.fillStyle = css("--sep-strong"); g.fillRect(cx, mid - 6, 1, 12);
          g.fillStyle = css(r.end < 0 ? "--down-mark" : "--up-mark"); g.fillRect(r.end < 0 ? cx - bw : cx + 1, mid - 2, bw, 4);
        }
        text(g, usd(r.end, true), W, mid + px * 0.36, { px, a: "right", c: r.end < 0 ? "--down" : "--up", halo: false });
      });
      if (cur > 0) { const X = (x(o.t[cur - 1]) + x(o.t[cur])) / 2; g.strokeStyle = css("--label-1", 0.55); g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(X) + 0.5, 0); g.lineTo(Math.round(X) + 0.5, H); g.stroke(); }
    });
    cv.el.removeAttribute("aria-hidden");
    cv.el.setAttribute("role", "img");
    const said = () => cv.el.setAttribute("aria-label", "Net premium by sector: " + o.rows.map((r) => r.k + " " + usd(r.end, true)).join(", ") + ". Each cell is one step between reads.");
    said();
    return { el: cv.el, at: (i) => { if (i !== cur) { cur = i; cv.ask(); } }, set: (next) => { o = next; said(); cv.ask(); }, destroy: cv.destroy };
  }

  function year(host, first) {
    let o = first, cur = -1, geo = null, open = false;
    const box = h("button", { type: "button", class: "lx-year", "aria-pressed": "false" });
    const cap = h("span", { class: "lx-year-c" }), side = h("span", { class: "lx-year-c lx-year-r" });
    const plot = h("span", { class: "lx-year-p" }), live = h("span", { class: "visually-hidden", "aria-live": "polite" });
    box.append(plot, cap, side);
    host.append(box, live);
    const tone = (v) => (v < 0 ? "--lx-ember" : "--lx-jade");
    const index = (g, W, top, foot, bw) => {
      const v = o.days.map((d) => d.close), have = v.filter(fin), lo = Math.min(...have), hi = Math.max(...have), px = size("--lx-1", 11);
      const y = (c) => foot - 4 - ((c - lo) / (hi - lo || 1)) * (foot - 4 - top - px - 6), pts = [];
      v.forEach((c, i) => { if (fin(c)) pts.push([(i + 0.5) * bw, y(c)]); });
      const line = path(pts), fill = new Path2D(line), a = pts[0], z = pts[pts.length - 1];
      fill.lineTo(z[0], foot); fill.lineTo(a[0], foot); fill.closePath();
      const wash = g.createLinearGradient(0, top, 0, foot);
      wash.addColorStop(0, css("--lx-ice", 0.3)); wash.addColorStop(0.55, css("--lx-ice-high", 0.16)); wash.addColorStop(1, css("--lx-ice-deep", 0));
      g.fillStyle = wash; g.fill(fill);
      g.lineWidth = 1.5; g.lineJoin = "round"; g.strokeStyle = css("--lx-ink"); g.stroke(line);
      g.fillStyle = css("--lx-ink"); g.beginPath(); g.arc(z[0], z[1], 2.4, 0, 7); g.fill();
      const name = o.index + " " + F.px(have[have.length - 1], 2);
      g.font = font(px);
      const room = W - g.measureText(name).width - 6, crest = Math.min(...pts.filter((p) => p[0] >= room).map((p) => p[1]));
      text(g, name, W, Math.max(top + px, crest - 7), { px, a: "right", c: "--label-1", deep: true });
      return (i) => (fin(v[i]) ? [(i + 0.5) * bw, y(v[i])] : null);
    };
    const cv = surface(plot, "", (g, W, H) => {
      const n = o.days.length;
      if (!n) return;
      const px = size("--lx-1", 11), tall = open && H > 84, foot = tall ? H - px - 7 : H, high = tall ? Math.round((foot) * 0.38) : H, two = tall && Boolean(o.index), mid = tall && !two ? foot / 2 : foot - high / 2, half = (tall && !two ? foot : high) / 2 - 1;
      const top = Math.max(...o.days.map((d) => Math.abs(d.net))) || 1, bw = W / n, w = Math.max(1, bw * 0.62);
      geo = { bw, n };
      if (tall) {
        let last = -99, month = "";
        o.days.forEach((d, i) => {
          const m = d.d.slice(0, 7), x = i * bw;
          if (m === month) return;
          month = m;
          if (!i || x - last < 46 || x > W - 28) return;
          last = x;
          g.fillStyle = css("--sep"); g.fillRect(Math.round(x), 0, 1, foot);
          text(g, F.day(d.d).split(" ")[0], x + 4, H - 2, { px, halo: false });
        });
      }
      const at = two ? index(g, W, 0, foot - high - 6, bw) : null;
      o.days.forEach((d, i) => {
        const size1 = Math.pow(Math.abs(d.net) / top, 0.8), long = Math.max(1, size1 * half), x = i * bw + (bw - w) / 2, last = i === n - 1, on = i === cur;
        g.fillStyle = last || on ? css("--lx-ink") : heat(tone(d.net), size1, 0.62 + 0.34 * size1);
        g.fillRect(x, d.net < 0 ? mid : mid - long, last ? Math.max(2, w) : w, long);
      });
      g.fillStyle = css("--sep-strong"); g.fillRect(0, Math.round(mid), W, 1);
      if (tall && cur >= 0) {
        const x = (cur + 0.5) * bw, p = at && at(cur);
        g.fillStyle = css("--label-1", 0.4); g.fillRect(Math.round(x), 0, 1, foot);
        if (p) { g.fillStyle = css("--lx-ink"); g.beginPath(); g.arc(p[0], p[1], 3, 0, 7); g.fill(); }
      }
    });
    const dayOf = (d) => F.day(d.d) + ", " + d.d.slice(0, 4), worth = (d) => usd(d.net, true) + (open && o.index ? " " + UI.MID + " " + o.index + " " + (fin(d.close) ? F.px(d.close, 2) : UI.DASH) : "");
    const said = () => {
      const d = cur >= 0 ? o.days[cur] : null;
      cap.textContent = d ? dayOf(d) : open && o.follow ? o.follow : o.left || "Past year, by day";
      side.textContent = d ? worth(d) : open && o.follow ? "" : o.right || "";
      box.setAttribute("aria-pressed", String(open));
      box.setAttribute("aria-label", (o.left || "Past year, by day") + ". " + (o.right || "") + ". " + (open && o.follow ? o.follow + " " : "") + (open ? "Back to the session." : "Open the daily view.") + " Arrow keys read a day.");
    };
    const go = (i) => { if (i === cur) return; cur = i; said(); cv.ask(); };
    box.addEventListener("pointermove", (e) => { if (geo) go(clamp(Math.floor((e.clientX - plot.getBoundingClientRect().left) / geo.bw), 0, geo.n - 1)); });
    box.addEventListener("pointerleave", () => go(-1));
    box.addEventListener("blur", () => go(-1));
    box.addEventListener("keydown", (e) => {
      const n = o.days.length, to = { ArrowLeft: cur < 0 ? n - 1 : Math.max(0, cur - 1), ArrowRight: cur < 0 ? n - 1 : Math.min(n - 1, cur + 1), Home: 0, End: n - 1 }[e.key];
      if (to === undefined || !n) return;
      e.preventDefault();
      go(to);
      live.textContent = dayOf(o.days[to]) + ", " + worth(o.days[to]);
    });
    box.addEventListener("click", () => { if (o.onOpen) o.onOpen(); });
    said();
    const place = () => {
      const under = o.under && o.under.getBoundingClientRect(), pane = host.getBoundingClientRect();
      if (open && under) box.style.setProperty("--yr", Math.round(pane.bottom - under.bottom - 20) + "px"); else box.style.removeProperty("--yr");
    };
    const ro = new ResizeObserver(() => { if (open) place(); });
    ro.observe(host);
    return { el: box, set: (next) => { o = next; said(); cv.ask(); }, open: (on) => { open = on; cur = -1; place(); said(); cv.ask(); }, destroy: () => { ro.disconnect(); cv.destroy(); box.remove(); live.remove(); } };
  }

  function gauge(o) {
    const el = h("span", { class: "lx-g", "data-kind": o.kind, "aria-hidden": "true" });
    const put = (cls, a, b, tone) => { const i = h("i", { class: cls }); i.style.left = (clamp(a, 0, 1) * 100).toFixed(2) + "%"; if (b !== undefined) i.style.width = (Math.max(0, clamp(b, 0, 1) - clamp(a, 0, 1)) * 100).toFixed(2) + "%"; if (tone) i.dataset.tone = tone; el.append(i); };
    if (o.kind === "split") { put("lx-g-b", 0, o.share - 0.004, "up"); put("lx-g-b", o.share + 0.004, 1, "down"); put("lx-g-t", 0.5); }
    else if (o.kind === "zero") {
      const v = clamp(0.5 + o.v / (2 * o.max), 0, 1);
      put("lx-g-t", 0.5);
      put("lx-g-b", Math.min(0.5, v), Math.max(0.5, v), o.v < 0 ? "down" : "up");
      if (fin(o.tick)) put("lx-g-m", 0.5 + o.tick / (2 * o.max));
    } else if (o.kind === "band") {
      const at = (x) => (x - o.lo) / (o.hi - o.lo);
      if (fin(o.a) && fin(o.b)) put("lx-g-band", at(o.a), at(o.b));
      if (fin(o.mean)) put("lx-g-t", at(o.mean));
      put("lx-g-m", at(o.v));
    }
    return el;
  }

  function term(host, o) {
    const cv = surface(host, "", (g, W, H) => {
      const px = size("--lx-1", 11), top = 8, bottom = H - 16, right = W - (o.right ?? 34), left = 1, X = (d) => left + (Math.sqrt(d) - Math.sqrt(o.tenors[0])) / (Math.sqrt(o.tenors[o.tenors.length - 1]) - Math.sqrt(o.tenors[0])) * (right - left);
      const all = o.series.flatMap((s) => s.v).concat(o.series.map((s) => s.rv)).filter(fin), lo = Math.min(...all), hi = Math.max(...all), Y = (v) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top);
      let free = Infinity;
      for (const [d, k] of o.marks.slice().sort((a, b) => b[0] - a[0])) {
        if (d < o.tenors[0]) continue;
        g.fillStyle = css("--sep"); g.fillRect(Math.round(X(d)), top, 1, bottom - top); g.font = font(px);
        const half = g.measureText(k).width / 2, at = clamp(X(d), Math.max(6, half), right - 4);
        if (at + half + 5 > free) continue;
        free = at - half;
        text(g, k, at, H - 3, { px, a: "center", halo: false });
      }
      const tags = [];
      o.series.forEach((s, i) => {
        const pts = o.tenors.map((d, j) => [X(d), s.v[j]]).filter((p) => fin(p[1])).map(([x, v]) => [x, Y(v)]), lead = i === 0;
        if (pts.length < 2) return;
        if (lead) {
          const p = path(pts), fill = new Path2D(p);
          fill.lineTo(pts[pts.length - 1][0], bottom); fill.lineTo(pts[0][0], bottom); fill.closePath();
          const gr = g.createLinearGradient(0, top, 0, bottom); gr.addColorStop(0, css("--lx-ice", 0.28)); gr.addColorStop(1, css("--lx-ice", 0));
          g.fillStyle = gr; g.fill(fill);
        }
        g.strokeStyle = css(lead ? "--lx-ink" : "--lx-ice", lead ? 1 : 0.62); g.lineWidth = lead ? 1.75 : 1.25; g.lineJoin = "round"; g.stroke(path(pts));
        const e = pts[pts.length - 1];
        g.fillStyle = css(lead ? "--lx-ink" : "--lx-ice", lead ? 1 : 0.8); g.beginPath(); g.arc(e[0], e[1], lead ? 2.4 : 1.8, 0, 7); g.fill();
        tags.push({ y: e[1], t: s.k, lead });
        if (fin(s.rv) && lead) { const x = X(o.rvAt || 30); g.strokeStyle = css("--lx-gold"); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 7, Y(s.rv)); g.lineTo(x + 7, Y(s.rv)); g.stroke(); text(g, o.rvSaid || "Realised", x + 10, Y(s.rv) + 4, { px, c: "--lx-gold" }); }
      });
      tags.sort((a, b) => a.y - b.y);
      for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < px + 1) tags[i].y = tags[i - 1].y + px + 1;
      for (const t of tags) text(g, t.t, right + 6, t.y + 4, { px, c: t.lead ? "--label-1" : "--label-3", w: t.lead ? 500 : 400 });
    });
    return cv;
  }

  function swarm(host, o) {
    return surface(host, "", (g, W, H) => {
      const px = size("--lx-1", 11), base = H - 17, top = 2, max = o.max || Math.max(...o.items.map((d) => Math.abs(d.v))) || 1, mid = W / 2;
      const X = (v) => mid + (v / max) * (W / 2 - 6);
      let r = clamp(Math.sqrt((W * (base - top)) / (o.items.length * 9)), 1.1, 5), placed = [];
      for (let pass = 0; pass < 14; pass++) {
        const cols = new Map(), step = r * 2 + 0.5;
        placed = [...o.items].sort((a, b) => a.v - b.v).map((d) => { const c = Math.round((X(d.v) - mid) / step), n = cols.get(c) || 0; cols.set(c, n + 1); return { d, x: mid + c * step, y: base - r - 1 - n * step }; });
        if (Math.min(...placed.map((p) => p.y)) - r >= top) break;
        r *= 0.88;
      }
      g.fillStyle = css("--sep-strong"); g.fillRect(0, base, W, 1);
      g.fillRect(Math.round(mid), base, 1, 4);
      for (const p of placed) { g.fillStyle = p.d.on ? css("--lx-ink") : css(p.d.v < 0 ? "--lx-ember" : "--lx-jade", 0.86); g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); }
      text(g, o.fmt(-max), 0, H - 2, { px, halo: false }); text(g, "0", mid, H - 2, { px, a: "center", halo: false }); text(g, o.fmt(max), W, H - 2, { px, a: "right", halo: false });
      const ends = [placed[0], placed[placed.length - 1]].filter(Boolean);
      for (const p of ends) if (p.d.k) { const right = p.x > mid; const crowd = Math.min(...placed.filter((q) => Math.abs(q.x - p.x) < 46).map((q) => q.y)); g.strokeStyle = css("--label-3", 0.7); g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y - r - 1); g.lineTo(p.x, Math.max(px + 3, crowd - r - 6)); g.stroke(); text(g, p.d.k, clamp(p.x, 2, W - 2), Math.max(px, crowd - r - 9), { px, c: "--label-1", w: 500, a: right ? "right" : "left" }); }
    });
  }

  function ladder(host, o) {
    return surface(host, "", (g, W, H) => {
      const px = size("--lx-1", 11), base = H - 17, top = px + 4, n = Math.min(o.cols.length, Math.max(2, Math.floor(W / 46))), shown = o.cols.slice(0, n), cw = W / n, max = Math.max(...shown.flatMap((c) => c.items.map((d) => d.v))) || 1;
      const Y = (v) => base - (v / max) * (base - top);
      g.fillStyle = css("--sep-strong"); g.fillRect(0, base, W, 1);
      shown.forEach((c, i) => {
        const items = [...c.items].sort((a, b) => b.v - a.v), step = Math.min(9, (cw - 8) / Math.max(1, items.length)), x0 = i * cw + 1;
        items.forEach((d, j) => {
          const x = x0 + j * step + step / 2, y = Y(d.v), gr = g.createLinearGradient(0, y, 0, base);
          gr.addColorStop(0, css("--lx-ice", 0.95)); gr.addColorStop(1, css("--lx-ice", 0.12));
          g.fillStyle = gr; g.fillRect(x - 1, y, 2, base - y);
          g.fillStyle = css("--lx-ink"); g.beginPath(); g.arc(x, y, j === 0 ? 2.4 : 1.6, 0, 7); g.fill();
        });
        if (items[0]) { const room = cw - 4; g.font = font(px, 500); const str = items[0].k; if (g.measureText(str).width <= room) text(g, str, x0, Y(items[0].v) - 6, { px, c: "--label-1", w: 500 }); }
        text(g, c.k, x0, H - 2, { px, halo: false, c: i ? "--label-3" : "--label-2" });
      });
    });
  }

  function area(host, o) {
    return surface(host, "", (g, W, H) => {
      const v = o.v.filter(fin), n = v.length;
      if (n < 2) return;
      const top = o.top ?? 6, bottom = H - (o.foot ?? 2), lo = Math.min(...v), hi = Math.max(...v), right = W - (o.right ?? 4);
      const pts = v.map((y, i) => [(i / (n - 1)) * right, bottom - ((y - lo) / (hi - lo || 1)) * (bottom - top)]), hue = o.hue || (v[n - 1] >= v[0] ? "--lx-jade" : "--lx-ember"), line = path(pts), fill = new Path2D(line);
      fill.lineTo(right, H); fill.lineTo(0, H); fill.closePath();
      const gr = g.createLinearGradient(0, top, 0, H); gr.addColorStop(0, css(hue, o.k ?? 0.34)); gr.addColorStop(0.5, css(hue + "-high", (o.k ?? 0.34) * 0.62)); gr.addColorStop(1, css(hue + "-high", 0));
      g.fillStyle = gr; g.fill(fill);
      g.strokeStyle = css(hue); g.lineWidth = o.stroke || 1.5; g.lineJoin = "round"; g.stroke(line);
      const e = pts[n - 1]; g.fillStyle = css("--lx-ink"); g.beginPath(); g.arc(e[0], e[1], 2.2, 0, 7); g.fill();
    });
  }

  function relief(o) {
    const { h: hi, l: lo, v, from, to, n, dom, rows, look } = o, i0 = Math.max(0, Math.floor(from)), i1 = Math.min(n, Math.ceil(to)), cols = i1 - i0, step = (dom[1] - dom[0]) / rows;
    if (cols < 2 || !(step > 0)) return null;
    const grid = new Float32Array(cols * rows), run = new Float64Array(rows);
    const add = (j, sign) => {
      const vol = v[j], a = lo[j], b = hi[j];
      if (!fin(vol) || !fin(a) || !fin(b) || vol <= 0) return;
      const span = Math.max(b - a, step), r0 = Math.max(0, Math.floor((a - dom[0]) / step)), r1 = Math.min(rows - 1, Math.floor((a + span - dom[0]) / step));
      for (let r = r0; r <= r1; r++) { const p0 = dom[0] + r * step, cut = Math.min(a + span, p0 + step) - Math.max(a, p0); if (cut > 0) run[r] += sign * vol * cut / span; }
    };
    for (let j = Math.max(0, i0 - look + 1); j < i0; j++) add(j, 1);
    let top = 0;
    for (let c = 0; c < cols; c++) {
      add(i0 + c, 1);
      if (i0 + c - look >= 0 && c > 0) add(i0 + c - look, -1);
      for (let r = 0; r < rows; r++) { const q = Math.max(0, run[r]); grid[c * rows + r] = q; if (q > top) top = q; }
    }
    if (!(top > 0)) return null;
    const soft = new Float32Array(grid.length), kern = (sd) => { const n2 = Math.ceil(sd * 2.4), w = []; let q = 0; for (let k = -n2; k <= n2; k++) { const e = Math.exp(-(k * k) / (2 * sd * sd)); w.push(e); q += e; } return w.map((e) => e / q); };
    const kr = kern(rows * 0.014), kc = kern(2.2), hr = kr.length >> 1, hc = kc.length >> 1;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { let q = 0; for (let k = -hr; k <= hr; k++) q += kr[k + hr] * grid[c * rows + clamp(r + k, 0, rows - 1)]; soft[c * rows + r] = q; }
    top = 0;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { let q = 0; for (let k = -hc; k <= hc; k++) q += kc[k + hc] * soft[clamp(c + k, 0, cols - 1) * rows + r]; grid[c * rows + r] = q; if (q > top) top = q; }
    for (let k = 0; k < grid.length; k++) grid[k] = Math.pow(grid[k] / top, 0.8);
    return { grid, cols, rows, i0, i1, top };
  }

  let keptRelief = null;
  function terrain(ctx, o) {
    const W = o.x1 - o.x0, H = o.y1 - o.y0, key = [o.key, o.from, o.to, o.dom[0], o.dom[1], W, H].join("|");
    if (!keptRelief || keptRelief.key !== key) {
      const R = relief({ ...o, rows: clamp(Math.round(H / 4), 40, 130), look: o.look || 60 });
      if (!R) { keptRelief = { key, img: null }; return; }
      const cw = Math.max(2, Math.round(W / 2)), ch = Math.max(2, Math.round(H / 2)), cv = sheetOf(cw, ch), c2 = cv.getContext("2d"), img = c2.createImageData(cw, ch), px = img.data;
      const deep = rgb("--lx-land-0"), ice = rgb("--lx-land-1"), ink = rgb("--lx-land-2"), { grid, cols, rows } = R, span = o.to - o.from, end = o.n - o.from;
      const at = (c, r) => {
        const x = clamp(c, 0, cols - 1), y = clamp(r, 0, rows - 1), a = Math.floor(x), b = Math.floor(y), a1 = Math.min(cols - 1, a + 1), b1 = Math.min(rows - 1, b + 1), fx = x - a, fy = y - b;
        return (grid[a * rows + b] * (1 - fy) + grid[a * rows + b1] * fy) * (1 - fx) + (grid[a1 * rows + b] * (1 - fy) + grid[a1 * rows + b1] * fy) * fx;
      };
      const field = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) { const r = (1 - (y + 0.5) / ch) * rows - 0.5; for (let x = 0; x < cw; x++) field[y * cw + x] = at(((x + 0.5) / cw) * span + o.from - R.i0 - 0.5, r); }
      const LV = 9, relief2 = 5.5;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const k = y * cw + x, z = field[k], zx = field[y * cw + Math.min(cw - 1, x + 1)] - field[y * cw + Math.max(0, x - 1)], zy = field[Math.min(ch - 1, y + 1) * cw + x] - field[Math.max(0, y - 1) * cw + x];
        const nx = -zx * relief2 * 6, ny = -zy * relief2 * 2.2, len = Math.sqrt(nx * nx + ny * ny + 1), lit = clamp((-0.46 * nx - 0.66 * ny + 0.60) / len, 0, 1.4);
        const past = ((x + 0.5) / cw) * span, fade = past > end ? Math.max(0, 1 - (past - end) / Math.max(1, span - end)) : 1;
        const line = Math.floor(z * LV) !== Math.floor(field[y * cw + Math.max(0, x - 1)] * LV) || Math.floor(z * LV) !== Math.floor(field[Math.max(0, y - 1) * cw + x] * LV);
        const t = clamp(z * 1.15, 0, 1), q = t * t, m = k * 4;
        for (let i = 0; i < 3; i++) { const base = deep[i] + (ice[i] - deep[i]) * t; px[m + i] = clamp((base + (ink[i] - base) * q * 0.55) * (0.38 + 0.82 * lit), 0, 255); }
        px[m + 3] = clamp((0.10 + 0.46 * t) * (0.5 + 0.7 * lit) + (line && z > 0.05 ? 0.10 : 0), 0, 0.66) * fade * Math.min(1, z * 7) * 255;
      }
      c2.putImageData(img, 0, 0);
      keptRelief = { key, img: cv };
    }
    if (!keptRelief.img) return;
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(keptRelief.img, o.x0, o.y0, W, H);
    ctx.restore();
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, {
    lux: Object.freeze({ rgb, css, heat, sector, whole, days, font, size, path, surface, text, curtain, stepsOf, front, radar, year, gauge, term, swarm, ladder, area, unspark, relief, terrain, clamp, fin, NS }),
  }));
})();
