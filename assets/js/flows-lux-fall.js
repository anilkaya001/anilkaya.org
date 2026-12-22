(() => {
  "use strict";

  const STEPS = Object.freeze([
    { k: "read", label: "Read", out: [], gone: "" },
    { k: "whole", label: "Single leg", tiny: "One leg", out: ["unshaped", "other-day", "leg", "adjusted", "extended"], gone: "were spread legs, crosses or adjusted contracts" },
    { k: "stock", label: "Stocks", out: ["fund"], gone: "were on funds or indexes" },
    { k: "size", label: "Over $25K", tiny: "$25K+", long: "Over $25,000", out: ["small"], gone: "were under $25,000" },
    { k: "bought", label: "Bought", long: "Bought on the ask side", out: ["not-bought"], gone: "were not bought on the ask side" },
    { k: "otm", label: "OTM", long: "Out of the money", out: ["not-otm"], gone: "were not out of the money" },
    { k: "tenor", label: "1 to 60 days", tiny: "60 days", out: ["tenor"], gone: "had under 1 or over 60 days left" },
    { k: "fresh", label: "Volume > OI", tiny: "Vol > OI", long: "Volume above OI", out: ["seasoned"], gone: "had volume at or under open interest" },
    { k: "pass", label: "Passed all", tiny: "Passed", long: "Passed every gate", out: ["report", "duplicate"], gone: "had an earnings report before expiry" },
  ]);
  const FLAGGED = Object.freeze({ k: "flag", label: "Flagged", long: "Flagged, 55 or more", gone: "scored under 55" });
  const STRONG = Object.freeze({ k: "strong", label: "Strong", long: "Strong, 70 or more", gone: "scored 55 to 69" });
  const LINES = 220, SCORE_LO = 70, SCORE_HI = 100, SESSION_MIN = 390;
  const PHI = 0.6180339887498949, RHO = 0.7548776662466927, TAU = 0.5698402909980532;

  const frac = (v) => v - Math.floor(v);
  const count = (o, k) => (o && Number.isSafeInteger(o[k]) && o[k] >= 0 ? o[k] : 0);
  const level = (lv, k) => (lv && lv[k] && Number.isSafeInteger(lv[k].n) && lv[k].n >= 0 ? { n: lv[k].n, pc: Number.isSafeInteger(lv[k].pc) ? lv[k].pc : null } : null);

  function cascade(funnel, levels) {
    if (!funnel || typeof funnel !== "object") return null;
    const read = STEPS.reduce((s, g) => s + g.out.reduce((q, k) => q + count(funnel, k), 0), 0) + count(funnel, "pass");
    if (!read) return null;
    let left = read;
    const rows = STEPS.map((g) => {
      const out = g.out.reduce((s, k) => s + count(funnel, k), 0);
      left -= out;
      return { k: g.k, label: g.label, long: g.long || g.label, tiny: g.tiny || g.label, gone: g.gone, n: left, out };
    });
    const flag = level(levels, "flag"), strong = level(levels, "strong"), watch = level(levels, "watch");
    if (flag && strong) {
      const n = flag.n + strong.n, pc = flag.pc === null || strong.pc === null ? null : flag.pc + strong.pc;
      rows.push({ ...FLAGGED, n, out: Math.max(0, left - n), pc }, { ...STRONG, n: strong.n, out: flag.n, pc: strong.pc });
      if (watch && watch.pc !== null && pc !== null) rows[STEPS.length - 1].pc = watch.pc + pc;
    }
    return { read, rows };
  }

  const logOf = (n) => Math.log10(Math.max(1, n));
  const share = (n, top) => (top > 1 ? logOf(n) / logOf(top) : 0);

  function survivors(counts, lines) {
    const top = Math.log10(1 + Math.max(0, counts[0] || 0)) || 1;
    let last = lines;
    return counts.map((c) => (last = Math.min(last, c > 0 ? Math.max(1, Math.round(lines * Math.log10(1 + c) / top)) : 0)));
  }

  function steps(w, n, o) {
    const pitch = (w - o.left - o.right) / n, len = Math.max(12, pitch - Math.max(14, pitch * 0.3));
    return Array.from({ length: n }, (_, i) => ({ x: o.left + i * pitch, len, pitch }));
  }

  function decades(top) {
    const out = [];
    for (let v = 10; v < top; v *= 10) out.push(v);
    return out;
  }

  function lightsOf(clusters, day, axis, open) {
    if (!Array.isArray(clusters) || open === null) return [];
    const out = [];
    for (const c of clusters) {
      const s = c && Number.isFinite(c.s) ? c.s : null;
      if (s === null || s < SCORE_LO) continue;
      const at = axis(Number.isFinite(c.ss) ? c.ss : c.last, day);
      if (at === null) continue;
      out.push({ ck: c.ck || c.id, t: c.t, r: c.r, s, pc: Number.isFinite(c.pc) ? c.pc : 0, u: Math.max(0, Math.min(1, (at - open) / SESSION_MIN)), v: Math.max(0, Math.min(1, (s - SCORE_LO) / (SCORE_HI - SCORE_LO))), c });
    }
    return out;
  }

  const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function placeLabels(items, bounds) {
    const taken = items.map((p) => ({ x: p.x - p.r, y: p.y - p.r, w: 2 * p.r, h: 2 * p.r, own: p.id }));
    const out = [];
    for (const p of items.filter((q) => q.text).sort((a, b) => a.rank - b.rank)) {
      const w = p.width, h = 12, tries = [[p.x + p.r + 4, p.y - 6, "start"], [p.x - p.r - 4 - w, p.y - 6, "end"], [p.x - w / 2, p.y - p.r - 15, "middle"], [p.x - w / 2, p.y + p.r + 3, "middle"]];
      for (const [x, y, anchor] of tries) {
        const box = { x: x - 2, y, w: w + 4, h };
        if (box.x < bounds.x || box.x + box.w > bounds.x + bounds.w || box.y < bounds.y || box.y + box.h > bounds.y + bounds.h) continue;
        if (taken.some((t) => t.own !== p.id && hits(t, box))) continue;
        taken.push(box);
        out.push({ id: p.id, text: p.text, anchor, x: anchor === "start" ? x : anchor === "end" ? x + w : x + w / 2, y: y + 10 });
        break;
      }
    }
    return out;
  }

  const pure = Object.freeze({ STEPS, LINES, cascade, logOf, share, survivors, steps, decades, lightsOf, placeLabels });
  if (typeof document === "undefined") { globalThis.__FallSceneTest = pure; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.fallScene) return;
  const { h, s, F } = UI;
  const { f1, f3, hue, hot, ink, rgba, beam, point, stage, svgIn } = L;
  const HUES = Object.freeze({ up: "--up", down: "--down" });
  const CALM = matchMedia("(prefers-reduced-motion: reduce)");
  const money = (cents) => (Number.isFinite(cents) ? F.money(cents / 100) : UI.DASH);
  const side = (r) => (r === "c" ? "calls" : "puts");
  const plain = (n) => (n >= 1e6 ? F.num(n) : F.int(n));
  const gateSaid = (g, top) => (g.k === "read" ? F.int(g.n) + " prints read, every one the feed sent" : F.int(g.n) + " left, " + F.pct(g.n / top, g.n / top < 0.01 ? 2 : 0) + " of all" + (g.out ? " \u00b7 " + F.int(g.out) + " " + g.gone : ""));
  const lightSaid = (p) => p.t + " " + side(p.r) + " " + F.day(p.c.e) + " \u00b7 " + money(p.pc) + (Number.isFinite(p.c.n) ? " in " + F.int(p.c.n) + (p.c.n === 1 ? " print" : " prints") : "") + " \u00b7 score " + F.int(p.s) + " \u00b7 strong " + F.time(p.c.ss);

  function threads(live) {
    return Array.from({ length: live[0] }, (_, j) => {
      let end = 0;
      while (end + 1 < live.length && j < live[end + 1]) end++;
      const b = frac(j * TAU);
      return { u: Math.pow(frac(j * PHI), 1.4), q: frac(j * RHO), b, end, a: b > 0.94 ? 0.5 : 0.028 + 0.075 * b * b, w: b > 0.94 ? 0.6 : 0.6 + 1.5 * (1 - b) };
    });
  }

  function bloom(g, dpr, W, H, k) {
    const small = document.createElement("canvas"), f = 7;
    small.width = Math.max(1, Math.round(W / f));
    small.height = Math.max(1, Math.round(H / f));
    const q = small.getContext("2d");
    if (!q) return;
    q.imageSmoothingQuality = "high";
    q.drawImage(g.canvas, 0, 0, small.width, small.height);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "lighter";
    g.imageSmoothingQuality = "high";
    g.globalAlpha = k;
    g.drawImage(small, 0, 0, g.canvas.width, g.canvas.height);
    g.restore();
  }

  function veil(g, at, y, i, stopped, floor, tint) {
    const lip = at[i].x + at[i].len, n = Math.round(8 + 64 * stopped), reach = Math.max(16, (floor - y[i]) * (0.3 + 0.7 * stopped)), wide = 5 + at[i].pitch * 0.42 * stopped;
    for (let j = 0; j < n; j++) {
      const q = frac((j + 1) * PHI), b = frac((j + 1) * TAU), low = Math.min(floor, y[i] + reach * (0.35 + 0.65 * b)), x = lip - 5 + q * wide;
      const ink = g.createLinearGradient(0, y[i], 0, low);
      ink.addColorStop(0, rgba(tint, (0.05 + 0.2 * b * b) * (0.35 + 0.65 * stopped)));
      ink.addColorStop(1, rgba(tint, 0));
      g.strokeStyle = ink;
      g.lineWidth = 0.6 + 1.8 * (1 - b);
      g.beginPath();
      g.moveTo(lip - 9, y[i] - 1);
      g.quadraticCurveTo(x, y[i] - 1, x + 1.5, y[i] + (low - y[i]) * 0.3);
      g.lineTo(x + 2, low);
      g.stroke();
    }
  }

  function water(g, dpr, model, geo) {
    const { at, y, n, live } = geo, white = ink("--white-hot"), cool = ink("--white"), rows = model.rows;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "lighter";
    g.lineJoin = "round";
    g.lineCap = "round";
    const thick = live.map((c) => 5 + 14 * Math.sqrt(c / LINES));
    for (let i = 0; i < n - 1; i++) if (rows[i].n > 0) veil(g, at, y, i, 1 - rows[i + 1].n / rows[i].n, geo.floor, cool);
    for (const t of threads(live)) {
      const strong = t.end === n - 1;
      g.strokeStyle = rgba(strong ? white : cool, t.a);
      g.lineWidth = t.w;
      g.beginPath();
      g.moveTo(geo.from, y[0] - 1 - t.u * thick[0]);
      for (let i = 0; i <= t.end; i++) {
        const top = y[i] - 1 - t.u * thick[i], lip = at[i].x + at[i].len;
        if (i === t.end) { g.lineTo(strong ? lip : lip - t.q * at[i].len * 0.5, top); break; }
        const next = y[i + 1] - 1 - t.u * thick[i + 1], land = at[i + 1].x + at[i + 1].len * (0.5 * t.q - 0.06), off = lip - 5 * t.b;
        g.lineTo(off, top);
        g.quadraticCurveTo((off + land) / 2, top, land, next);
      }
      g.stroke();
    }
    const base = y[n - 1] - 1, lip = at[n - 1].x + at[n - 1].len, feed = [...geo.items].sort((a, b) => a.x - b.x);
    feed.forEach((q, i) => {
      const tone = ink(HUES[q.p.r === "c" ? "up" : "down"]), lane = base - 0.4 - 3.4 * (1 - i / Math.max(1, feed.length)), turn = Math.min(14, Math.max(2, (lane - q.y) * 0.6)), k = 0.3 + 0.7 * q.k;
      const rise = g.createLinearGradient(0, lane, 0, q.y);
      rise.addColorStop(0, rgba(cool, 0.5));
      rise.addColorStop(0.3, rgba(tone, 0.3 + 0.35 * k));
      rise.addColorStop(1, rgba(tone, 0.5 + 0.5 * k));
      g.strokeStyle = rise;
      g.lineWidth = 0.7 + 0.9 * q.k;
      g.beginPath();
      g.moveTo(at[n - 1].x + at[n - 1].len * (0.15 + 0.8 * frac(i * PHI)), lane);
      g.lineTo(Math.max(lip, q.x - turn), lane);
      g.quadraticCurveTo(q.x, lane, q.x, lane - turn);
      if (q.y < lane - turn) g.lineTo(q.x, q.y + q.size * 0.6);
      g.stroke();
    });
    g.globalCompositeOperation = "source-over";
    bloom(g, dpr, geo.W, geo.H, 0.42);
  }

  function stream(g, dpr, model, geo) {
    const { y, live, n, cx, half } = geo, white = ink("--white-hot"), cool = ink("--white");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    threads(live).forEach((t, j) => {
      const X = (i) => cx + (frac(j * PHI) - 0.5) * 2 * half[i];
      g.strokeStyle = rgba(t.end === n - 1 ? white : cool, t.a > 0.3 ? 0.62 : 0.12 + 2.6 * t.a * t.a * 20);
      g.lineWidth = 0.7 + t.w * 0.5;
      g.beginPath();
      g.moveTo(X(0), geo.top);
      for (let i = 0; i <= t.end; i++) {
        const x = X(i), low = y[i] + geo.row * 0.5;
        g.lineTo(x, low - geo.row * 0.3);
        if (i < t.end) g.bezierCurveTo(x, low, X(i + 1), low, X(i + 1), low + geo.row * 0.3);
        else if (i === n - 1) g.lineTo(x, geo.foot);
        else { const away = x + (x < cx ? -1 : 1) * (4 + 12 * t.b); g.bezierCurveTo(x, low, away, low, away, low + geo.row * (0.2 + 0.5 * t.b)); }
      }
      g.stroke();
    });
    g.globalCompositeOperation = "source-over";
    bloom(g, dpr, geo.W, geo.H, 0.6);
  }

  function sheet(host, W, H) {
    const dpr = Math.min(3, window.devicePixelRatio || 1), cv = h("canvas", { class: "lx-cv", width: Math.round(W * dpr), height: Math.round(H * dpr), "aria-hidden": "true" });
    host.append(cv);
    return [cv.getContext("2d"), dpr];
  }

  function lightsIn(S, box) {
    const { x0, x1, base, top } = box, lights = lightsOf(S.clusters, S.day, F.axis, F.open(S.day)), most = lights.reduce((m, p) => Math.max(m, p.pc), 1), span = x1 - x0;
    const rankOf = new Map([...lights].sort((a, b) => b.pc - a.pc).map((p, i) => [p.ck, i]));
    return lights.map((p, i) => {
      const k = Math.sqrt(p.pc / most), size = 2.4 + 5.2 * k, rank = Math.min(rankOf.get(p.ck), i * 1.5), text = p.t + " " + money(p.pc);
      return { id: p.ck, x: x0 + p.u * span, y: base - p.v * (base - top), r: size + 1.5, size, k, rank, text: rank < Math.max(8, Math.round(span / 34)) ? text : "", width: text.length * 5.7, p };
    });
  }

  function field(svg, S, box, items) {
    const { x0, x1, base, top } = box, open = F.open(S.day), span = x1 - x0;
    for (const q of [80, 90, 100]) {
      const at = base - (q - SCORE_LO) / (SCORE_HI - SCORE_LO) * (base - top);
      s("path", { class: "lx-hair", d: `M${f1(x0)} ${Math.round(at) + 0.5}H${f1(x1)}` }, svg);
      s("text", { class: "lx-tx-3", x: f1(x0 - 6), y: f1(at + 4), "text-anchor": "end", text: String(q) }, svg);
    }
    s("path", { class: "lx-rule-l", d: `M${f1(x0)} ${Math.round(base) + 1.5}H${f1(x1)}` }, svg);
    if (open !== null) {
      for (let m = Math.ceil(open / 60) * 60; m <= open + SESSION_MIN; m += span < 330 ? 120 : 60) {
        const at = x0 + (m - open) / SESSION_MIN * span;
        if (at > x1 - 14 || at < x0 + 12) continue;
        s("path", { class: "lx-rule-t", d: `M${Math.round(at) + 0.5} ${f1(base + 1)}v4` }, svg);
        s("text", { class: "lx-tx-3", x: f1(at), y: f1(base + 16), "text-anchor": "middle", text: F.tick(m) }, svg);
      }
    }
    const g = s("g", { class: "wf-lights" }, svg);
    for (const q of items) {
      const up = q.p.r === "c", tone = up ? "up" : "down", a = q.size, k = 0.25 + 0.75 * q.k;
      for (const [m, o] of [[3.2, 0.08], [1.9, 0.18]]) s("circle", { class: "lx-halo", cx: f1(q.x), cy: f1(q.y), r: f1(a * m), fill: hue(tone), "fill-opacity": f3(o * k) }, g);
      s("path", { d: up ? `M${f1(q.x)} ${f1(q.y - a)}l${f1(a)} ${f1(a * 1.7)}h${f1(-2 * a)}z` : `M${f1(q.x)} ${f1(q.y + a)}l${f1(a)} ${f1(-a * 1.7)}h${f1(-2 * a)}z`, fill: k > 0.6 ? hot(tone) : hue(tone), "data-ck": q.id }, g);
    }
    for (const t of placeLabels(items, { x: x0 - 2, y: top - 8, w: span + 2, h: base - top + 4 })) s("text", { class: "lx-tx-2", x: f1(t.x), y: f1(t.y), "text-anchor": t.anchor, text: t.text }, svg);
    if (!items.length) s("text", { class: "lx-tx-3", x: f1((x0 + x1) / 2), y: f1((top + base) / 2), "text-anchor": "middle", text: S.none }, svg);
  }

  function scene(host, o) {
    const S = { cascade: null, clusters: [], day: null, sel: null, at: null, marks: [], gates: [], none: "" };
    let own = null, over = null, svg = null, busy = false, late = false;

    function paint(el, W, H) {
      const tall = W < 640, c = S.cascade;
      el.dataset.tall = tall ? "1" : "0";
      S.gates = [];
      S.marks = [];
      if (!c) return;
      const [g, dpr] = sheet(el, W, H), n = c.rows.length, counts = c.rows.map((r) => r.n), live = survivors(counts, LINES);
      svg = svgIn(el, W, H, "");
      if (tall) paintTall(g, dpr, W, H, n, live); else paintWide(g, dpr, W, H, n, live);
      over = s("g", { class: "wf-over" }, svg);
      mark();
    }

    function paintWide(g, dpr, W, H, n, live) {
      const c = S.cascade, split = Math.round(W * (o.split || 0.6)), top = 26, floor = H - 28;
      const at = steps(split, n, { left: 14, right: 0 }), y = c.rows.map((r) => Math.round(top + (1 - share(r.n, c.read)) * (floor - top)));
      const wide = at[0].pitch >= 66;
      for (const v of decades(c.read)) {
        const py = Math.round(top + (1 - share(v, c.read)) * (floor - top)) + 0.5;
        s("path", { class: "lx-hair", d: `M14 ${py}H${f1(split)}` }, svg);
        if (py > y[0] + 56) s("text", { class: "lx-tx-3", x: 14, y: py - 4, text: v >= 1e6 ? v / 1e6 + "M" : v >= 1e4 ? v / 1e3 + "K" : F.int(v) }, svg);
      }
      const base = y[n - 1], box = { x0: split + 30, x1: W - 14, base, top: top + 14 };
      S.marks = lightsIn(S, box);
      water(g, dpr, c, { at, y, n, live, floor, from: 0, W, H, items: S.marks });
      c.rows.forEach((r, i) => {
        s("path", { class: "lx-rule-m", d: `M${f1(at[i].x)} ${y[i] + 1.5}h${f1(at[i].len)}` }, svg);
        const paid = Number.isFinite(r.pc) && wide ? F.money(r.pc / 100) : null, low = y[i] + (paid ? 48 : 34) > H + 4, ly = low ? y[i] - (paid ? 38 : 24) : y[i] + 17;
        s("text", { class: "wf-n", x: f1(at[i].x), y: ly, text: wide || r.n < 1e5 ? F.int(r.n) : plain(r.n) }, svg);
        s("text", { class: "lx-tx-3", x: f1(at[i].x), y: ly + 14, text: wide ? r.label : r.tiny || r.label }, svg);
        if (paid) s("text", { class: "lx-tx-3 wf-paid", x: f1(at[i].x), y: ly + 28, text: paid }, svg);
        S.gates.push({ i, x0: at[i].x - 4, x1: at[i].x + at[i].pitch - 4, y: y[i], r, lip: at[i].x + at[i].len });
      });
      field(svg, S, box, S.marks);
      S.path = fallPath(at, y, n);
    }

    function paintTall(g, dpr, W, H, n, live) {
      const c = S.cascade, below = 200, row = Math.min(34, (H - below) / n), top = 0, y = c.rows.map((_, i) => top + row * (i + 0.5));
      const room = W - 28 - 116 - 76, cx = 14 + 116 + room / 2, half = c.rows.map((r) => Math.max(2, share(r.n, c.read) * room / 2));
      stream(g, dpr, c, { y, live, n, cx, half, row, top: 0, foot: y[n - 1] + row * 0.5, W, H });
      c.rows.forEach((r, i) => {
        if (i) s("path", { class: "lx-hair", d: `M14 ${Math.round(y[i] - row / 2) + 0.5}H${W - 14}` }, svg);
        s("text", { class: "wf-g", x: 14, y: f1(y[i] + 4), text: r.long }, svg);
        s("text", { class: "wf-n", x: W - 14, y: f1(y[i] + 4.5), "text-anchor": "end", text: F.int(r.n) }, svg);
        if (Number.isFinite(r.pc)) s("text", { class: "lx-tx-3 wf-paid", x: f1(W - 22 - [...F.int(r.n)].reduce((q, ch) => q + (ch === "," ? 3.6 : 7.8), 0)), y: f1(y[i] + 4), "text-anchor": "end", text: F.money(r.pc / 100) }, svg);
        S.gates.push({ i, x0: 0, x1: W, y: y[i], r, tall: row });
      });
      const from = top + row * n, box = { x0: 36, x1: W - 14, base: H - 22, top: from + 46 };
      if (host.parentElement) host.parentElement.style.setProperty("--wf-fy", Math.round(from) + "px");
      S.marks = lightsIn(S, box);
      for (const q of S.marks) s("path", { d: `M${f1(q.x)} ${f1(box.base)}V${f1(q.y + q.size)}`, stroke: hue(q.p.r === "c" ? "up" : "down"), "stroke-opacity": f1(0.25 + 0.4 * q.k), "stroke-width": 1, fill: "none" }, svg);
      field(svg, S, box, S.marks);
      S.path = null;
    }

    function fallPath(at, y, n) {
      let d = "M" + f1(at[0].x) + " " + (y[0] - 3);
      for (let i = 0; i < n; i++) {
        const lip = at[i].x + at[i].len;
        d += "L" + f1(lip) + " " + (y[i] - 3);
        if (i < n - 1) d += "Q" + f1((lip + at[i + 1].x + 6) / 2) + " " + (y[i] - 3) + " " + f1(at[i + 1].x + 6) + " " + (y[i + 1] - 3);
      }
      return d;
    }

    function mark() {
      if (!over) return;
      over.replaceChildren();
      const on = S.at || (S.sel ? { ck: S.sel } : null), q = on && on.ck ? S.marks.find((m) => m.id === on.ck) : null;
      if (q) {
        s("circle", { cx: f1(q.x), cy: f1(q.y), r: f1(q.size + 5), fill: "none", stroke: hot("white"), "stroke-width": 1.2 }, over);
        beam(over, `M${f1(q.x)} ${f1(q.y + q.size + 5)}V${f1(Math.max(...S.marks.map((m) => m.y), q.y) + 1)}`, { tone: "white", w: 1, k: 0.4 });
      }
      const gate = S.at && S.at.i !== undefined ? S.gates[S.at.i] : null;
      if (gate) {
        if (gate.tall) s("rect", { class: "wf-row", x: 6, y: f1(gate.y - gate.tall / 2), width: f1(gate.x1 - 12), height: f1(gate.tall), rx: 7 }, over);
        else beam(over, `M${f1(gate.x0 + 4)} ${gate.y + 1.5}H${f1(gate.lip)}`, { tone: "white", w: 1.8, k: 0.9 });
      }
    }

    function said() {
      if (S.at && S.at.i !== undefined) { const r = S.gates[S.at.i] && S.gates[S.at.i].r; return r ? { k: r.label, v: gateSaid(r, S.cascade.read) } : null; }
      if (S.at && S.at.ck) { const q = S.marks.find((m) => m.id === S.at.ck); return q ? { k: "", v: lightSaid(q.p), field: true } : null; }
      return null;
    }

    function look(next) {
      const a = S.at, same = (a === next) || (a && next && a.i === next.i && a.ck === next.ck);
      if (same) return;
      S.at = next;
      mark();
      if (o.read) o.read(said());
    }

    function under(e) {
      const b = host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      let best = null, near = 22;
      for (const m of S.marks) { const d = Math.hypot(m.x - x, m.y - y); if (d < near) { near = d; best = m; } }
      if (best) return { ck: best.id };
      const gate = S.gates.find((q) => (q.tall ? Math.abs(q.y - y) <= q.tall / 2 : x >= q.x0 && x < q.x1));
      return gate ? { i: gate.i } : null;
    }

    host.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") look(under(e)); });
    host.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") look(null); });
    host.addEventListener("click", (e) => {
      const q = under(e);
      look(q);
      if (q && q.ck && o.pick) o.pick(q.ck);
    });
    host.addEventListener("keydown", (e) => {
      const stops = [...S.gates.map((q) => ({ i: q.i })), ...[...S.marks].sort((a, b) => a.x - b.x).map((m) => ({ ck: m.id }))];
      if (!stops.length) return;
      const i = S.at ? stops.findIndex((q) => q.i === S.at.i && q.ck === S.at.ck) : -1;
      const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? Math.max(0, i) - 1 : e.key === "Home" ? 0 : e.key === "End" ? stops.length - 1 : null;
      if (to !== null) { e.preventDefault(); look(stops[Math.max(0, Math.min(stops.length - 1, to))]); return; }
      if (e.key === "Escape" && S.at) { e.stopPropagation(); look(null); return; }
      if ((e.key === "Enter" || e.key === " ") && S.at && S.at.ck && o.pick) { e.preventDefault(); o.pick(S.at.ck); }
    });
    host.addEventListener("focusout", () => look(null));

    function draw() {
      if (own) own.redraw(); else own = stage(host, paint);
    }

    function set(next) {
      const key = JSON.stringify([next.day, next.none, next.cascade && next.cascade.rows.map((r) => r.n), (next.clusters || []).map((c) => [c.ck || c.id, c.s, c.pc])]);
      if (key === S.key) return;
      S.key = key;
      S.cascade = next.cascade;
      S.clusters = next.clusters || [];
      S.day = next.day;
      S.none = next.none || "";
      if (host.matches(":hover") && own) { late = true; return; }
      draw();
    }
    host.addEventListener("pointerleave", () => { if (late) { late = false; draw(); } });

    function drop(n) {
      if (CALM.matches || busy || !S.path || !svg || document.hidden || !(n > 0)) return;
      busy = true;
      const dot = s("g", { class: "wf-drop", style: "offset-path:path('" + S.path + "')" }, svg);
      point(dot, 0, 0, { tone: "white", r: 2.6, k: 1 });
      dot.addEventListener("animationend", () => { dot.remove(); busy = false; }, { once: true });
      setTimeout(() => { if (dot.isConnected) dot.remove(); busy = false; }, 2600);
    }

    return Object.freeze({ set, drop, select(ck) { if (S.sel === ck) return; S.sel = ck; mark(); }, get marks() { return S.marks; }, get gates() { return S.gates; } });
  }

  function mini(host, c, top) {
    return stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, "");
      if (!c) return;
      const n = c.rows.length, pitch = (W - 5) / n, Y = (v) => 3 + (1 - share(v, top)) * (H - 6);
      const pts = [];
      c.rows.forEach((r, i) => pts.push([i * pitch, Y(r.n)], [(i + 1) * pitch, Y(r.n)]));
      const d = pts.map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join("");
      s("path", { d: d + `V${H}H0Z`, fill: L.fade(svg, "white", 0.16, 0, L.nextId("m")) }, svg);
      beam(svg, d, { tone: "white", w: 1.1, k: 0.3, cap: "butt" });
      const e = pts[pts.length - 1];
      point(svg, e[0], e[1], { tone: "white", r: 1.7, k: 0.8 });
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { fallScene: Object.freeze({ scene, mini, cascade, gateSaid, STEPS }) }));
})();
