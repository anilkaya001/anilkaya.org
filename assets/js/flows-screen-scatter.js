(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI;
  const IN = 14, LEFT = 50, FOOT = 24, TOP = 22, RIGHT = 14, REACH = 14, HALO = 2.9, REST = 0.66, DIM = 0.13, CELL = 6, CROWD = 3, EACH = 420, LEAST = 0.6;
  const { clamp } = UI.lux;

  K.parts.scatter = (ctx) => {
    const host = ctx.$("scMapP"), places = new Map();
    let w = 0, high = 0, hover = -1, drag = null, ink = null, drawn = "", lamp = null, sizes = null;

    const axisSelect = (side, name) => {
      const el = h("select", { id: "scAx" + side, "aria-label": name });
      el.addEventListener("change", () => {
        const { x, y } = ctx.state, k = el.value;
        hover = -1;
        if (side === "X") ctx.axes(k, k === y ? x : y); else ctx.axes(k === x ? y : x, k);
      });
      return el;
    };
    const sy = axisSelect("Y", "Measure up the side"), sx = axisSelect("X", "Measure along the foot");
    const stock = () => { for (const el of [sx, sy]) el.replaceChildren(...K.SCREEN_GROUPS.map(([g, label]) => { const list = K.MEASURES.filter((m) => m.g === g && K.columnOf(ctx.S, m.k).open); return list.length ? h("optgroup", { label }, ...list.map((m) => h("option", { value: m.k }, m.label))) : null; }).filter(Boolean)); };
    const said = h("p", { class: "sc-ms-n" }), canvas = h("canvas", { role: "img", id: "scMapC" }), plot = h("div", { class: "sc-plot" }, canvas);
    const chosen = (el, way) => { const v = UI.s("svg", { viewBox: "0 0 8 8", "aria-hidden": "true" }); v.append(UI.s("path", { d: "M1 2.5h6L4 6.5z" })); return h("span", { class: "sc-sl" }, h("small", { "aria-hidden": "true" }, way), el, v); };
    stock();
    host.replaceChildren(h("div", { class: "sc-mh" }, chosen(sy, "Up"), h("span", { class: "sc-vs" }, "against"), chosen(sx, "Across"), said), plot);

    const axis = (k) => (K.columnOf(ctx.S, k).open ? k : null);
    const axes = () => { const x = axis(ctx.state.x), y = axis(ctx.state.y); return x && y ? { x, y } : { x: axis("ivp") || "mcap", y: axis("vrp") || "chg" }; };

    const spread = (t) => { let v = 2166136261; for (let i = 0; i < t.length; i++) v = Math.imul(v ^ t.charCodeAt(i), 16777619); return ((v >>> 0) % 1000) / 1000 - 0.5; };
    function placesOf(k) {
      let p = places.get(k);
      if (!p) {
        const c = K.columnOf(ctx.S, k);
        p = Float32Array.from(c.cells, (v, i) => (v === v ? K.placeOf(c.axis, v + 0.7 * spread(ctx.S.t[i] + k)) : NaN));
        places.set(k, p);
      }
      return p;
    }
    const px = (p) => LEFT + p * (w - LEFT - RIGHT), py = (p) => TOP + (1 - p) * (high - TOP - FOOT);
    const inks = () => { const s = getComputedStyle(ctx.root), of = (n) => s.getPropertyValue(n).trim(); return { lit: of("--sc-lit"), out: of("--sc-out"), mid: of("--sc-line"), text: of("--sc-text"), dim: of("--sc-dim"), soft: of("--sc-soft"), hand: of("--sc-hand"), wash: of("--sc-all"), halo: of("--sc-halo"), font: `11px ${getComputedStyle(host).fontFamily}` }; };
    function bulb() {
      if (lamp) return lamp;
      const n = 104, cv = h("canvas", { width: n, height: n }), g = cv.getContext("2d");
      UI.lux.light(g, n / 2, n / 2, n / (2 * HALO));
      return (lamp = cv);
    }
    const roomFor = (n, share) => clamp(Math.sqrt((share * (w - LEFT - RIGHT) * (high - TOP - FOOT)) / (EACH * Math.max(1, n))), LEAST, 1);
    const ends = (b, c) => (b ? [b.lo === -Infinity ? null : K.placeOf(c.axis, b.lo - 0.5), b.hi === Infinity ? null : K.placeOf(c.axis, b.hi + 0.5)] : [null, null]), or = (v, w2) => (v === null ? w2 : v);
    const radii = () => { if (!sizes) sizes = Float32Array.from(K.columnOf(ctx.S, "mcap").cells, (c) => clamp(0.95 * ((c === c ? c : 10) / 10) ** 0.21, 1.1, 5)); return sizes; };

    function rankLink(rows, a, b) {
      const both = [...rows].filter((i) => a[i] === a[i] && b[i] === b[i]), n = both.length;
      if (n < 8) return null;
      const ranks = (v) => { const o = both.slice().sort((p, q) => v[p] - v[q]), r = new Map(); for (let i = 0; i < n;) { let j = i; while (j < n && v[o[j]] === v[o[i]]) j++; for (let q = i; q < j; q++) r.set(o[q], (i + j + 1) / 2); i = j; } return r; };
      const ra = ranks(a), rb = ranks(b), m = (n + 1) / 2;
      let ab = 0, aa = 0, bb = 0;
      for (const i of both) { const x = ra.get(i) - m, y = rb.get(i) - m; ab += x * y; aa += x * x; bb += y * y; }
      return aa && bb ? { r: ab / Math.sqrt(aa * bb), n } : null;
    }

    function paint() {
      if (host.hidden || !w || !ctx.run) return;
      const { x, y } = axes(), key = [ctx.stamp, ctx.stampNamed, ctx.state.focus, hover, x, y, w, high, ctx.lit ? ctx.lit.id : "", drag ? [drag.x0, drag.y0, drag.x1, drag.y1] : ""].join();
      if (key === drawn) return;
      drawn = key;
      if (sx.value !== x) sx.value = x;
      if (sy.value !== y) sy.value = y;
      if (!ink) ink = inks();
      const { S, run, lit } = ctx, X = placesOf(x), Y = placesOf(y), cx = K.columnOf(S, x), cy = K.columnOf(S, y), dpr = Math.min(3, window.devicePixelRatio || 1), g = canvas.getContext("2d");
      const W = Math.round(w * dpr), H = Math.round(high * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, high);
      g.font = `400 ${ink.font}`;
      g.lineWidth = 1;
      g.strokeStyle = ink.mid;
      g.fillStyle = ink.dim;
      const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      g.textBaseline = "alphabetic";
      for (const t of K.ticksOf(cx.axis, cx.m, Math.max(0.08, 74 / w))) { const at = Math.round(px(t.p)) + 0.5; line(at, TOP, at, high - FOOT); g.textAlign = t.p < 0.04 ? "left" : t.p > 0.96 ? "right" : "center"; g.fillText(ctx.tick(x, t.c), at, high - FOOT + 15); }
      g.textAlign = "right";
      g.textBaseline = "middle";
      for (const t of K.ticksOf(cy.axis, cy.m, Math.max(0.1, 40 / high))) { const at = Math.round(py(t.p)) + 0.5; line(LEFT, at, w - RIGHT, at); g.fillText(ctx.tick(y, t.c), LEFT - 8, at); }
      g.strokeStyle = ink.dim;
      g.setLineDash([1, 3]);
      if (cy.m.signed) { const at = Math.round(py(K.placeOf(cy.axis, 0))) + 0.5; line(LEFT, at, w - RIGHT, at); }
      if (cx.m.signed) { const at = Math.round(px(K.placeOf(cx.axis, 0))) + 0.5; line(at, TOP, at, high - FOOT); }
      g.setLineDash([]);
      const bx = ctx.boundOf(x), by = ctx.boundOf(y);
      const [a, z] = ends(bx, cx), [b, q2] = ends(by, cy), share = (or(z, 1) - or(a, 0)) * (or(q2, 1) - or(b, 0));
      if ((bx || by) && !drag) limits(g, a, z, b, q2, line);
      const seen = (i) => X[i] === X[i] && Y[i] === Y[i], image = bulb(), R = radii(), all = run.n === S.n, inBar = (i) => !lit || lit.col.bin[i] === lit.bin;
      let size = roomFor(S.n, 1);
      const dot = (i) => { const r = R[i] * HALO * size; g.drawImage(image, px(X[i]) - r, py(Y[i]) - r, 2 * r, 2 * r); };
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = DIM;
      for (let i = 0; i < S.n; i++) if (seen(i) && !(K.holds(run.pass, i) && inBar(i))) dot(i);
      size = roomFor(run.n, share);
      g.globalAlpha = (all && !lit ? REST : 1) * size;
      let n = 0;
      for (let q = run.n - 1; q >= 0; q--) { const i = run.rows[q]; if (!seen(i)) continue; n++; if (inBar(i)) dot(i); }
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
      labels(g, X, Y, seen, inBar);
      if (drag) box(g, drag.x0, drag.y0, drag.x1, drag.y1);
      const rho = rankLink(run.rows.subarray(0, run.n), cx.cells, cy.cells), link = rho === null ? "" : `rank correlation ${UI.F.signed(rho.r, 2)}, ${UI.F.int(rho.n)} names`;
      if (link) { g.font = `400 ${ink.font}`; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = ink.dim; g.fillText(link, IN, 11); }
      const i = hover >= 0 ? hover : -1;
      said.replaceChildren(...(i >= 0 ? [h("b", null, S.t[i]), ` ${ctx.text(y, i)}, ${ctx.text(x, i)}`] : []));
      canvas.setAttribute("aria-label", `${UI.F.int(n)} names, ${cx.m.label} along the foot and ${cy.m.label} up the side.${link ? " Rank " + link.slice(5) + "." : ""} The histograms of both measures set the same limits from the keyboard.`);
    }
    const outlined = (g, text, x, y) => { g.strokeStyle = ink.halo; g.lineWidth = 3; g.lineJoin = "round"; g.strokeText(text, x, y); g.lineWidth = 1; g.fillText(text, x, y); };

    function limits(g, a, z, b, q, line) {
      const l = px(or(a, 0)), r = px(or(z, 1)), t = py(or(q, 1)), f = py(or(b, 0));
      g.globalAlpha = 0.34;
      g.fillStyle = ink.wash;
      g.fillRect(l, t, r - l, f - t);
      g.globalAlpha = 0.6;
      g.strokeStyle = ink.hand;
      for (const [p, x0] of [[a, l], [z, r]]) if (p !== null) line(Math.round(x0) + 0.5, t, Math.round(x0) + 0.5, f);
      for (const [p, y0] of [[q, t], [b, f]]) if (p !== null) line(l, Math.round(y0) + 0.5, r, Math.round(y0) + 0.5);
      g.globalAlpha = 1;
    }

    function box(g, x0, y0, x1, y1) {
      const l = Math.min(x0, x1), t = Math.min(y0, y1), bw = Math.abs(x1 - x0), bh = Math.abs(y1 - y0);
      g.globalAlpha = 0.34;
      g.fillStyle = ink.wash;
      g.fillRect(l, t, bw, bh);
      g.globalAlpha = 0.6;
      g.strokeStyle = ink.hand;
      g.strokeRect(Math.round(l) + 0.5, Math.round(t) + 0.5, Math.round(bw), Math.round(bh));
      g.globalAlpha = 1;
    }

    function crowdOf(X, Y, seen, inBar) {
      const { run } = ctx, wide = Math.ceil(w / CELL) + 1, held = new Uint8Array(wide * (Math.ceil(high / CELL) + 1)), at = (v) => Math.floor(v / CELL);
      for (let q = 0; q < run.n; q++) { const i = run.rows[q]; if (seen(i) && inBar(i)) held[at(py(Y[i])) * wide + at(px(X[i]))]++; }
      return ([l, t, r, b]) => { let n = 0; for (let v = at(t); v <= at(b); v++) for (let u = at(l); u <= at(r); u++) n += held[v * wide + u] || 0; return n; };
    }

    function labels(g, X, Y, seen, inBar) {
      const { S, state } = ctx, R = radii(), taken = [], most = Math.round(clamp((w * high) / 16000, 6, 34)), crowd = crowdOf(X, Y, seen, inBar);
      g.font = `500 ${ink.font}`;
      g.textBaseline = "middle";
      g.textAlign = "left";
      const put = (i, sure) => {
        if (!seen(i)) return false;
        const x0 = px(X[i]), y0 = py(Y[i]), tw = g.measureText(S.t[i]).width;
        let best = null, least = sure ? Infinity : CROWD + 1;
        for (const [ax, ay] of [[x0 + 4 + R[i], y0], [x0 - 4 - R[i] - tw, y0], [x0 - tw / 2, y0 - 8 - R[i]], [x0 - tw / 2, y0 + 8 + R[i]]]) {
          const r = [ax - 2, ay - 6, ax + tw + 2, ay + 6];
          if (r[0] < LEFT || r[2] > w - 2 || r[1] < 0 || r[3] > high - FOOT + 2) continue;
          if (!sure && taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
          const n = crowd(r);
          if (n < least) { least = n; best = [r, ax, ay]; }
        }
        if (!best) return false;
        taken.push(best[0]);
        g.fillStyle = sure ? ink.text : ink.soft;
        outlined(g, S.t[i], best[1], best[2]);
        return true;
      };
      for (const i of [state.focus, hover]) {
        if (i < 0 || !seen(i)) continue;
        g.strokeStyle = ink.text;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(px(X[i]), py(Y[i]), 4 + R[i], 0, 6.2832);
        g.stroke();
        g.lineWidth = 1;
        put(i, true);
      }
      const order = ctx.order(), few = Math.min(order.length, 400);
      let done = 0;
      for (let q = 0; q < few && done < most; q++) { const i = order[q]; if (i !== state.focus && i !== hover && inBar(i) && put(i, false)) done++; }
    }

    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const closest = (x0, y0) => {
      const { x, y } = axes(), X = placesOf(x), Y = placesOf(y);
      let best = -1, far = REACH * REACH;
      for (let i = 0; i < ctx.S.n; i++) {
        const d = (px(X[i]) - x0) ** 2 + (py(Y[i]) - y0) ** 2 + (K.holds(ctx.run.pass, i) ? 0 : 40);
        if (d < far) { far = d; best = i; }
      }
      return best;
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      const [x0, y0] = at(e);
      drag = { id: e.pointerId, x0, y0, x1: x0, y1: y0, begun: false };
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", (e) => {
      const [x1, y1] = at(e);
      if (!drag) { const i = closest(x1, y1); if (i !== hover) { hover = i; canvas.style.cursor = i >= 0 ? "pointer" : ""; paint(); } return; }
      if (!drag.begun && Math.hypot(x1 - drag.x0, y1 - drag.y0) < 4) return;
      drag.begun = true;
      drag.x1 = clamp(x1, LEFT, w - RIGHT);
      drag.y1 = clamp(y1, TOP, high - FOOT);
      paint();
    });
    const finish = (e, keep) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.begun) { if (keep) { const i = closest(d.x0, d.y0); if (i >= 0) { ctx.focus(i); ctx.show(i); } } return; }
      if (!keep) { paint(); return; }
      const side = (k, a, z, wide) => {
        const c = K.columnOf(ctx.S, k), edge = 3 / wide, lo = a <= edge ? null : K.snapAt(c.axis, a, wide, "lo"), hi = z >= 1 - edge ? null : K.snapAt(c.axis, z, wide, "hi");
        return lo === null && hi === null ? null : { kind: "range", k, lo: lo === null ? null : lo / c.m.per, hi: hi === null ? null : Math.max(hi, lo === null ? hi : lo) / c.m.per, loOpen: false, hiOpen: false };
      };
      const iw = w - LEFT - RIGHT, ih = high - TOP - FOOT, ax = (v) => clamp((v - LEFT) / iw, 0, 1), ay = (v) => clamp(1 - (v - TOP) / ih, 0, 1);
      const at2 = axes();
      ctx.both([at2.x, at2.y], [side(at2.x, Math.min(ax(d.x0), ax(d.x1)), Math.max(ax(d.x0), ax(d.x1)), iw), side(at2.y, Math.min(ay(d.y0), ay(d.y1)), Math.max(ay(d.y0), ay(d.y1)), ih)].filter(Boolean));
    };
    canvas.addEventListener("pointerup", (e) => finish(e, true));
    canvas.addEventListener("pointercancel", (e) => finish(e, false));
    canvas.addEventListener("pointerleave", () => { if (hover >= 0 && !drag) { hover = -1; paint(); } });
    canvas.addEventListener("dblclick", () => { const { x, y } = axes(); if (ctx.boundOf(x) || ctx.boundOf(y)) ctx.both([x, y], []); });
    new ResizeObserver(() => { const nw = plot.clientWidth, nh = plot.clientHeight; if (nw === w && nh === high) return; w = nw; high = nh; paint(); }).observe(plot);

    return { paint, open() { drawn = ""; w = plot.clientWidth; high = plot.clientHeight; paint(); }, close() { hover = -1; drag = null; }, recolor() { ink = lamp = null; drawn = ""; paint(); }, reset() { places.clear(); sizes = null; hover = -1; drawn = ""; stock(); paint(); } };
  };
})();
