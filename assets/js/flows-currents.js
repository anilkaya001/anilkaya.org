(() => {
  "use strict";
  const UI = window.FlowsUI;
  const LUX = UI && UI.lux;
  if (!LUX || !UI.net || UI.currents) return;
  const { h, F } = UI;
  const { css, clamp, text, size, font } = LUX;
  const money = (v) => F.money(v);
  const pct = (v) => F.pct(v, 0);
  const jitter = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const WORD = { 0: "Sector", 1: "Side", 2: "Name", 3: "Lean" };

  function plan(M, W, H, o) {
    const layers = o.layers, pad = o.pad, top = o.top, bottom = H - o.bottom, avail = bottom - top;
    const cols = layers.map((l) => M.layers[l].map((n) => ({ n, id: n.id, v: n.v })));
    const slot = o.slot, gap = o.gap;
    const need = (k) => Math.max(...cols.map((c) => c.reduce((s, x) => s + Math.max(slot, x.v * k), 0) + gap * (c.length - 1)));
    let lo = 0, hi = avail / (M.total || 1);
    if (need(hi) > avail) { for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (need(m) > avail) hi = m; else lo = m; } } else lo = hi;
    const k = lo, at = new Map(), n = cols.length;
    const xs = cols.map((_, i) => (i === 0 ? 0 : i === n - 1 ? W : W * o.stops[i]));
    cols.forEach((c, i) => {
      const tall = c.reduce((s, x) => s + Math.max(slot, x.v * k), 0) + gap * (c.length - 1), free = avail - tall;
      const extra = c.length > 1 ? Math.min(free / (c.length - 1), gap * 2.4) : 0;
      let y = top + (avail - tall - extra * (c.length - 1)) / 2;
      for (const x of c) {
        const hgt = Math.max(slot, x.v * k), bar = Math.max(1.5, x.v * k);
        Object.assign(x, { col: i, x: xs[i], y: y + (hgt - bar) / 2, h: bar, cy: y + hgt / 2, slot: hgt, inn: 0, out: 0 });
        at.set(x.id, x);
        y += hgt + gap + extra;
      }
    });
    const hops = [];
    for (let i = 0; i < n - 1; i++) {
      const by = new Map();
      for (const p of M.paths) {
        const a = p.ids[layers[i]], b = p.ids[layers[i + 1]], key = a + "|" + b;
        const e = by.get(key) || { a, b, v: 0, bull: 0, bear: 0, i };
        e.v += p.v; e.bull += p.bull; e.bear += p.bear;
        by.set(key, e);
      }
      const list = [...by.values()].filter((e) => at.has(e.a) && at.has(e.b));
      list.sort((p, q) => at.get(p.b).cy - at.get(q.b).cy);
      for (const e of list) { const A = at.get(e.a); e.y0 = A.y + A.out; A.out += e.v * k; }
      list.sort((p, q) => at.get(p.a).cy - at.get(q.a).cy);
      for (const e of list) { const B = at.get(e.b); e.y1 = B.y + B.inn; B.inn += e.v * k; }
      hops.push(list);
    }
    return { k, cols, at, hops, xs, W, H, pad, layers };
  }

  function related(M, id) {
    if (!id) return null;
    if (Array.isArray(id)) return new Set(id);
    const on = new Set([id]);
    for (const p of M.paths) if (p.ids.includes(id)) for (const x of p.ids) on.add(x);
    return on;
  }

  function mount(host, opts = {}) {
    const S = { rows: [], st: null, session: null, map: null, failed: false };
    let mode = "lean", M = null, G = null, sel = null, dead = false;
    const box = h("div", { class: "lx-cur" });
    const keys = h("div", { class: "lx-cur-k", role: "group", "aria-label": "Flow network, by premium" });
    const say = h("p", { class: "lx-cur-s", role: "status", "aria-live": "polite" });
    const hush = h("div", { class: "lx-cur-h", hidden: true });
    const cv = LUX.surface(box, "", paint);
    box.append(keys, say, hush);
    const side = opts.paths ? h("div", { class: "lx-cur-l", role: "group", "aria-label": "Largest paths by premium" }) : null;
    host.replaceChildren(box, ...(side ? [side] : []));
    host.classList.toggle("has-paths", Boolean(side));
    const seg = UI.segmented("Where the flow ends", [{ label: "Lean" }, { label: "Expiry" }], (i) => { mode = i ? "dte" : "lean"; sel = null; rebuild(); }, 0);
    if (opts.head) opts.head.append(seg);

    const conf = (W, H) => {
      const slim = W < 460, roomy = H > 420;
      return {
        layers: slim ? [0, 2, 3] : [0, 1, 2, 3], stops: slim ? [0, 0.44, 1] : [0, 0.31, 0.635, 1], pad: size("--lx-pad", 14),
        top: opts.top ?? 48, bottom: opts.bottom ?? 30, slot: roomy ? 22 : 16, gap: roomy ? 10 : 6,
        names: clamp(Math.floor((H - 90) / (roomy ? 42 : 34)), 4, 9), groups: clamp(Math.floor((H - 90) / (roomy ? 40 : 34)), 4, 9),
      };
    };
    function rebuild() {
      if (dead) return;
      const W = box.clientWidth, H = box.clientHeight;
      if (W < 8 || H < 8) return;
      const c = conf(W, H);
      M = modelOf(c.names, c.groups);
      const bad = !M || !M.total;
      hush.hidden = !bad;
      if (bad) hush.textContent = S.st && S.st.reason ? S.st.reason : "Reading the flagged windows.";
      G = bad ? null : plan(M, W, H, c);
      buttons();
      rest();
      paths();
      cv.ask();
    }
    const modelOf = (names, groups) => (S.rows.length ? UI.net.model(S.rows, { out: mode, names, groups, session: S.session, unread: S.failed, sectorOf: S.map ? (t) => (S.map.has(t) ? S.map.get(t) : null) : () => undefined }) : null);
    function paths() {
      if (!side) return;
      const H = side.clientHeight, deep = H < 80 || !G ? null : modelOf(24, 14), all = deep ? deep.paths.filter((p) => p.v > 0 && p.ids[2] !== "n:~") : [];
      if (!all.length) { side.replaceChildren(); return; }
      const node = new Map(deep.layers.flat().map((n) => [n.id, n])), say1 = (id) => { const n = node.get(id); return n ? n.short || n.label : ""; };
      const shown = (ids) => ids.map((id) => (G.at.get(id) ? id : id.startsWith("n:") ? "n:~" : id.startsWith("s:") ? "s:~" : id));
      const top = all.slice(0, Math.max(1, Math.floor((H - 58) / 44))), most = top[0].v;
      side.replaceChildren(h("div", { class: "lx-cur-lh" }, h("b", null, "Largest paths"), h("span", null, "by premium")),
        ...top.map((p) => {
          const n = node.get(p.ids[2]), sec = node.get(p.ids[0]), on = shown(p.ids);
          const row = h("a", { class: "lx-cur-p", href: "/flows/ticker/?t=" + encodeURIComponent(n.ticker), "data-tone": p.bull >= p.bear ? "up" : "down" },
            h("span", { class: "lx-cur-pn" }, h("b", null, n.label), h("small", null, (sec ? LUX.sector(sec.label) : "") + ", " + say1(p.ids[1]).toLowerCase())),
            h("span", { class: "lx-cur-pb", "aria-hidden": "true" }, h("i", { style: { width: Math.max(1.5, p.v / most * 100).toFixed(1) + "%" } })),
            h("span", { class: "lx-cur-pv" }, h("b", null, money(p.v)), h("small", null, say1(p.ids[3]))));
          row.addEventListener("pointerenter", () => pick(on));
          row.addEventListener("pointerleave", () => pick(null));
          row.addEventListener("focus", () => pick(on));
          row.addEventListener("blur", () => pick(null));
          return row;
        }),
        h("p", { class: "lx-cur-lf" }, "These " + top.length + " paths carry " + pct(top.reduce((a, p) => a + p.v, 0) / deep.total) + " of the sided premium."));
    }
    const label = (x) => (G.layers[x.col] === 0 ? LUX.sector(x.n.label) : x.n.short || x.n.label);
    const lean = (n) => { const b = n.bull / (n.bull + n.bear || 1); return b >= 0.5 ? pct(b) + " bullish" : pct(1 - b) + " bearish"; };
    function rest() {
      if (!M || !M.total) { say.textContent = ""; return; }
      const n = sel && !Array.isArray(sel) && G.at.get(sel) ? G.at.get(sel).n : null;
      say.textContent = n ? (n.full || n.label) + " · " + money(n.v) + " · " + pct(n.share) + " · " + lean(n)
        : money(M.total) + " with a stated side, of " + money(M.flagged) + " flagged";
    }
    function pick(id) { if (id === sel) return; sel = id; rest(); cv.ask(); }
    function buttons() {
      const had = keys.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      keys.replaceChildren();
      if (!G) return;
      const all = G.cols.flat();
      all.forEach((x, i) => {
        const n = x.n, tag = n.ticker ? "a" : "button";
        const b = h(tag, tag === "a" ? { class: "lx-cn", href: "/flows/ticker/?t=" + encodeURIComponent(n.ticker) } : { class: "lx-cn", type: "button" });
        b.dataset.id = x.id;
        b.tabIndex = i === 0 ? 0 : -1;
        b.setAttribute("aria-label", WORD[G.layers[x.col]] + ", " + (n.full || n.label) + ", " + money(n.v) + ", " + pct(n.share) + ", " + lean(n) + " by convention");
        const w = x.col === G.cols.length - 1 ? 118 : Math.min(150, (G.xs[x.col + 1] - G.xs[x.col]) * 0.62);
        Object.assign(b.style, { left: (x.col === G.cols.length - 1 ? G.W - w : x.x) + "px", top: x.cy - Math.max(12, x.slot / 2) + "px", width: w + "px", height: Math.max(24, x.slot) + "px" });
        b.addEventListener("pointerenter", () => pick(x.id));
        b.addEventListener("focus", () => pick(x.id));
        b.addEventListener("blur", () => pick(null));
        if (tag === "button") b.addEventListener("click", () => pick(sel === x.id ? null : x.id));
        keys.append(b);
        if (had === x.id) { b.tabIndex = 0; b.focus({ preventScroll: true }); }
      });
    }
    keys.addEventListener("pointerleave", () => { if (!keys.contains(document.activeElement)) pick(null); });
    keys.addEventListener("keydown", (e) => {
      const at = document.activeElement && G && G.at.get(document.activeElement.dataset.id);
      if (!at) return;
      const col = G.cols[at.col], i = col.indexOf(at);
      const near = (c) => (c ? c.reduce((a, b) => (Math.abs(b.cy - at.cy) < Math.abs(a.cy - at.cy) ? b : a)) : null);
      const to = { ArrowDown: col[i + 1], ArrowUp: col[i - 1], ArrowRight: near(G.cols[at.col + 1]), ArrowLeft: near(G.cols[at.col - 1]), Home: G.cols[0][0], End: G.cols[G.cols.length - 1][0] }[e.key];
      if (!to) return;
      e.preventDefault();
      for (const b of keys.children) { const on = b.dataset.id === to.id; b.tabIndex = on ? 0 : -1; if (on) b.focus(); }
    });

    function band(g, e, tone, y0, y1, hgt, x0, x1, dim) {
      if (hgt < 0.05) return;
      const hue = tone === "bull" ? "--lx-jade" : "--lx-ember", deep = tone === "bull" ? "--lx-jade-high" : "--lx-ember-high", mid = (x0 + x1) / 2;
      const fill = g.createLinearGradient(x0, 0, x1, 0), K = dim ? 0.16 : 1;
      fill.addColorStop(0, css(deep, 0.10 * K)); fill.addColorStop(0.5, css(hue, 0.15 * K)); fill.addColorStop(1, css(hue, 0.24 * K));
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(x0, y0); g.bezierCurveTo(mid, y0, mid, y1, x1, y1);
      g.lineTo(x1, y1 + hgt); g.bezierCurveTo(mid, y1 + hgt, mid, y0 + hgt, x0, y0 + hgt);
      g.closePath(); g.fill();
      const n = clamp(Math.round(hgt * 0.85), 1, 44), seed = e.y0 * 3.1 + e.y1 * 1.7;
      const ink = g.createLinearGradient(x0, 0, x1, 0);
      ink.addColorStop(0, css(deep, 0.30 * K)); ink.addColorStop(0.42, css(hue, 0.46 * K)); ink.addColorStop(1, css(hue, 0.74 * K));
      g.strokeStyle = ink;
      for (let j = 0; j < n; j++) {
        const u = (j + 0.5) / n, r = jitter(seed + j * 7.3), q = jitter(seed + j * 3.9 + 11);
        const a = y0 + u * hgt, b = y1 + (u + (r - 0.5) * 0.10) * hgt, w = (x1 - x0) * (0.40 + 0.18 * q);
        g.globalAlpha = 0.30 + 0.70 * Math.pow(r, 1.6);
        g.lineWidth = 0.55 + 0.75 * q;
        g.beginPath(); g.moveTo(x0, a); g.bezierCurveTo(x0 + w, a, x1 - w, b, x1, b); g.stroke();
      }
      g.globalAlpha = 1;
    }
    function paint(g, W, H) {
      if (!G || !M || Math.abs(G.W - W) > 1 || Math.abs(G.H - H) > 1) { if (S.rows.length && !dead) { const c = conf(W, H); if (M) { G = plan(M, W, H, c); buttons(); } else return; } else return; }
      const on = related(M, sel);
      g.save();
      g.globalCompositeOperation = "screen";
      for (const list of G.hops) {
        for (const e of [...list].sort((a, b) => b.v - a.v)) {
          const A = G.at.get(e.a), B = G.at.get(e.b), dim = on && !(on.has(e.a) && on.has(e.b));
          const x0 = A.x + (A.col === 0 ? 0 : 2), x1 = B.x - (B.col === G.cols.length - 1 ? 0 : 1);
          const up = e.bull * G.k, dn = e.bear * G.k;
          band(g, e, "bull", e.y0, e.y1, up, x0, x1, dim);
          band(g, e, "bear", e.y0 + up, e.y1 + up, dn, x0, x1, dim);
        }
      }
      g.restore();
      const px = size("--lx-2", 12), small = size("--lx-1", 11);
      for (const col of G.cols) {
        for (const x of col) {
          const last = x.col === G.cols.length - 1, first = x.col === 0, dim = on && !on.has(x.id), hue = x.n.bull >= x.n.bear ? "--lx-jade" : "--lx-ember";
          const bx = first ? 0 : last ? W - 3 : x.x - 1;
          if (!dim) {
            const R = 26 + x.h * 0.3, glow = g.createRadialGradient(bx, x.cy, 0, bx, x.cy, R);
            glow.addColorStop(0, css(hue, 0.30)); glow.addColorStop(1, css(hue, 0));
            g.fillStyle = glow; g.fillRect(bx - R, x.cy - R, 2 * R, 2 * R);
          }
          g.fillStyle = css("--lx-ink", dim ? 0.3 : 0.92);
          g.fillRect(bx, x.y, first || last ? 3 : 2, x.h);
          const share = pct(x.n.share), nm = label(x), val = money(x.n.v), a = dim ? 0.35 : 1;
          g.font = font(px, 500);
          const wn = g.measureText(nm).width;
          if (last) {
            const tx = W - G.pad;
            text(g, nm, tx, x.cy - 3, { px, w: 500, a: "right", c: "--label-1", k: a, deep: !dim });
            text(g, share + "  " + val, tx, x.cy + 11, { px: small, w: 500, a: "right", c: "--label-1", k: a * 0.86, deep: !dim });
          } else {
            const tx = first ? G.pad : x.x + 8;
            text(g, nm, tx, x.cy + 4, { px, w: 500, c: "--label-1", k: a, deep: !dim });
            text(g, val, tx + wn + 7, x.cy + 4, { px: small, w: 500, c: "--label-1", k: a * 0.8, deep: !dim });
          }
        }
      }
    }
    const ro = new ResizeObserver(() => rebuild());
    ro.observe(box);
    return {
      take(alerts, st) {
        const ok = alerts && Array.isArray(alerts.rows);
        S.rows = ok ? alerts.rows : [];
        S.session = ok && typeof alerts.sessionDate === "string" ? alerts.sessionDate : null;
        S.st = st || null;
        rebuild();
      },
      sectors(u) {
        if (u && u.status === "ok" && Array.isArray(u.t) && Array.isArray(u.sec) && Array.isArray(u.sectors)) { S.map = new Map(u.t.map((t, i) => [String(t).toUpperCase(), Number.isInteger(u.sec[i]) ? u.sectors[u.sec[i]] || null : null])); S.failed = false; } else S.failed = true;
        if (S.rows.length) rebuild();
      },
      destroy() { dead = true; ro.disconnect(); cv.destroy(); seg.remove(); box.remove(); if (side) side.remove(); },
    };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { currents: Object.freeze({ mount, plan }) }));
})();
