(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI;
  const LEFT = 52, FOOT = 26, TOP = 8, RIGHT = 14, REACH = 14;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  K.parts.scatter = (ctx) => {
    const host = ctx.$("scMapP"), places = new Map();
    let w = 0, high = 0, hover = -1, drag = null, ink = null, drawn = "";

    const axisSelect = (side, name) => {
      const el = h("select", { id: "scAx" + side, "aria-label": name });
      for (const [g, label] of K.SCREEN_GROUPS) {
        const list = K.MEASURES.filter((m) => m.g === g && K.columnOf(ctx.S, m.k).open);
        if (list.length) el.append(h("optgroup", { label }, ...list.map((m) => h("option", { value: m.k }, m.label))));
      }
      el.addEventListener("change", () => {
        const { x, y } = ctx.state, k = el.value;
        hover = -1;
        if (side === "X") ctx.axes(k, k === y ? x : y); else ctx.axes(k === x ? y : x, k);
      });
      return el;
    };
    const sy = axisSelect("Y", "Measure up the side"), sx = axisSelect("X", "Measure along the foot");
    const swap = h("button", { type: "button", class: "sc-link sc-swap", onclick: () => ctx.axes(ctx.state.y, ctx.state.x) }, "Swap");
    const said = h("p", { class: "sc-ms-n", title: "Rank correlation of the names that pass every filter" }), canvas = h("canvas", { role: "img", id: "scMapC" }), plot = h("div", { class: "sc-plot" }, canvas);
    const held = (el, way) => { const v = UI.s("svg", { viewBox: "0 0 8 8", "aria-hidden": "true" }); v.append(UI.s("path", { d: "M1 2.5h6L4 6.5z" })); return h("span", { class: "ui-tag sc-sl" }, h("small", { "aria-hidden": "true" }, way), el, v); };
    host.replaceChildren(h("div", { class: "sc-mh" }, held(sy, "Up"), h("span", { class: "sc-vs" }, "against"), held(sx, "Across"), swap, said), plot);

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
    const inks = () => { const s = getComputedStyle(ctx.root), of = (n) => s.getPropertyValue(n).trim(); return { on: of("--sc-on"), pick: of("--sc-pick"), out: of("--sc-out"), mid: of("--sc-line"), text: of("--sc-text"), dim: of("--sc-dim"), soft: of("--sc-soft"), wash: of("--sc-wash"), halo: of("--sc-halo"), font: `${of("--fs-micro")} ${getComputedStyle(host).fontFamily}` }; };

    function rankLink(rows, a, b) {
      const both = [...rows].filter((i) => a[i] === a[i] && b[i] === b[i]), n = both.length;
      if (n < 8) return null;
      const ranks = (v) => { const o = both.slice().sort((p, q) => v[p] - v[q]), r = new Map(); for (let i = 0; i < n;) { let j = i; while (j < n && v[o[j]] === v[o[i]]) j++; for (let q = i; q < j; q++) r.set(o[q], (i + j + 1) / 2); i = j; } return r; };
      const ra = ranks(a), rb = ranks(b), m = (n + 1) / 2;
      let ab = 0, aa = 0, bb = 0;
      for (const i of both) { const x = ra.get(i) - m, y = rb.get(i) - m; ab += x * y; aa += x * x; bb += y * y; }
      return aa && bb ? ab / Math.sqrt(aa * bb) : null;
    }

    function paint() {
      if (host.hidden || !w || !ctx.run) return;
      const { x, y } = ctx.state, key = [ctx.stamp, ctx.state.focus, hover, x, y, w, high, drag ? [drag.x0, drag.y0, drag.x1, drag.y1] : ""].join();
      if (key === drawn) return;
      drawn = key;
      if (sx.value !== x) sx.value = x;
      if (sy.value !== y) sy.value = y;
      if (!ink) ink = inks();
      const { S, run } = ctx, X = placesOf(x), Y = placesOf(y), cx = K.columnOf(S, x), cy = K.columnOf(S, y), dpr = Math.min(3, window.devicePixelRatio || 1), g = canvas.getContext("2d");
      const W = Math.round(w * dpr), H = Math.round(high * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, high);
      g.font = `400 ${ink.font}`;
      g.lineWidth = 1;
      g.strokeStyle = ink.mid;
      g.fillStyle = ink.dim;
      const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      for (const t of K.ticksOf(cx.axis, cx.m, Math.max(0.08, 74 / w))) { const at = Math.round(px(t.p)) + 0.5; line(at, TOP, at, high - FOOT); g.fillText(ctx.tick(x, t.c), at, high - FOOT + 15); }
      g.textAlign = "right";
      g.textBaseline = "middle";
      for (const t of K.ticksOf(cy.axis, cy.m, Math.max(0.1, 40 / high))) { const at = Math.round(py(t.p)) + 0.5; line(LEFT, at, w - RIGHT, at); g.fillText(ctx.tick(y, t.c), LEFT - 8, at); }
      const bx = ctx.boundOf(x), by = ctx.boundOf(y);
      if ((bx || by) && !drag) {
        const a = bx ? K.placeOf(cx.axis, bx.lo - 0.5) : 0, z = bx ? K.placeOf(cx.axis, bx.hi + 0.5) : 1, b = by ? K.placeOf(cy.axis, by.lo - 0.5) : 0, q = by ? K.placeOf(cy.axis, by.hi + 0.5) : 1;
        box(g, px(a), py(q), px(z), py(b));
      }
      const dot = (i, r, tone) => { g.fillStyle = tone; g.beginPath(); g.arc(px(X[i]), py(Y[i]), r, 0, 6.2832); g.fill(); };
      const seen = (i) => X[i] === X[i] && Y[i] === Y[i];
      for (let i = 0; i < S.n; i++) if (seen(i) && !K.holds(run.pass, i)) dot(i, 1.75, ink.out);
      let n = 0;
      for (let q = run.n - 1; q >= 0; q--) if (seen(run.rows[q])) { dot(run.rows[q], 3, run.n < S.n ? ink.pick : ink.on); n++; }
      labels(g, X, Y, seen);
      if (drag) box(g, drag.x0, drag.y0, drag.x1, drag.y1);
      const rho = rankLink(run.rows.subarray(0, run.n), cx.cells, cy.cells), link = rho === null ? "" : `correlation ${UI.F.signed(rho, 2)}`;
      const lost = run.n - n, text = [link, lost ? `${UI.F.int(lost)} without both` : ""].filter(Boolean).join(" \u00b7 ");
      if (said.textContent !== text) said.textContent = text;
      canvas.setAttribute("aria-label", `${UI.F.int(n)} names, ${cx.m.label} along the foot and ${cy.m.label} up the side. ${link ? "Rank " + link + "." : ""} The histograms of both measures set the same limits from the keyboard.`);
    }

    function box(g, x0, y0, x1, y1) {
      const l = Math.min(x0, x1), t = Math.min(y0, y1), bw = Math.abs(x1 - x0), bh = Math.abs(y1 - y0);
      g.globalAlpha = 0.5;
      g.fillStyle = ink.wash;
      g.fillRect(l, t, bw, bh);
      g.strokeStyle = ink.pick;
      g.strokeRect(Math.round(l) + 0.5, Math.round(t) + 0.5, Math.round(bw), Math.round(bh));
      g.globalAlpha = 1;
    }

    function labels(g, X, Y, seen) {
      const { S, run, state } = ctx, taken = [], most = Math.round(clamp((w * high) / 16000, 6, 34));
      g.font = `600 ${ink.font}`;
      g.textBaseline = "middle";
      g.textAlign = "left";
      const put = (i, sure) => {
        if (!seen(i)) return false;
        const x0 = px(X[i]), y0 = py(Y[i]), tw = g.measureText(S.t[i]).width;
        for (const [ax, ay] of [[x0 + 6, y0], [x0 - 6 - tw, y0], [x0 - tw / 2, y0 - 10], [x0 - tw / 2, y0 + 10]]) {
          const r = [ax - 2, ay - 6, ax + tw + 2, ay + 6];
          if (r[0] < LEFT || r[2] > w - 2 || r[1] < 0 || r[3] > high - FOOT + 2) continue;
          if (!sure && taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
          taken.push(r);
          g.strokeStyle = ink.halo;
          g.lineWidth = 3;
          g.lineJoin = "round";
          g.strokeText(S.t[i], ax, ay);
          g.lineWidth = 1;
          g.fillStyle = sure ? ink.text : ink.soft;
          g.fillText(S.t[i], ax, ay);
          return true;
        }
        return false;
      };
      for (const i of [state.focus, hover]) {
        if (i < 0 || !seen(i)) continue;
        g.strokeStyle = ink.text;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(px(X[i]), py(Y[i]), 6, 0, 6.2832);
        g.stroke();
        g.lineWidth = 1;
        put(i, true);
      }
      let done = 0;
      for (let q = 0; q < run.n && done < most; q++) { const i = run.rows[q]; if (i !== state.focus && i !== hover && put(i, false)) done++; }
    }

    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const closest = (x0, y0) => {
      const X = placesOf(ctx.state.x), Y = placesOf(ctx.state.y);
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
      if (!drag) { const i = closest(x1, y1); if (i !== hover) { hover = i; canvas.style.cursor = i >= 0 ? "pointer" : ""; canvas.title = i >= 0 ? `${ctx.S.t[i]} ${ctx.company(i) || ""}` : ""; paint(); } return; }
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
      ctx.both([ctx.state.x, ctx.state.y], [side(ctx.state.x, Math.min(ax(d.x0), ax(d.x1)), Math.max(ax(d.x0), ax(d.x1)), iw), side(ctx.state.y, Math.min(ay(d.y0), ay(d.y1)), Math.max(ay(d.y0), ay(d.y1)), ih)].filter(Boolean));
    };
    canvas.addEventListener("pointerup", (e) => finish(e, true));
    canvas.addEventListener("pointercancel", (e) => finish(e, false));
    canvas.addEventListener("pointerleave", () => { if (hover >= 0 && !drag) { hover = -1; paint(); } });
    canvas.addEventListener("dblclick", () => ctx.both([ctx.state.x, ctx.state.y], []));
    new ResizeObserver(() => { const nw = plot.clientWidth, nh = plot.clientHeight; if (nw === w && nh === high) return; w = nw; high = nh; paint(); }).observe(plot);

    return { paint, open() { drawn = ""; w = plot.clientWidth; high = plot.clientHeight; paint(); }, close() { hover = -1; drag = null; }, recolor() { ink = null; drawn = ""; paint(); } };
  };
})();
