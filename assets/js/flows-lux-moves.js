(() => {
  "use strict";

  const BEYOND = Object.freeze({ 2: 0.0455003, 3: 0.0026998 });
  const LIM = 4.25, LIM_TALL = 3.5, TALL_AT = 640;
  const hold = (v, a, b) => Math.max(a, Math.min(b, v));
  const density = (z) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);

  function reading(ms) {
    const v = ms.filter((x) => typeof x === "number" && Number.isFinite(x)), n = v.length;
    if (!n) return null;
    const s = v.slice().sort((a, b) => a - b), m = n >> 1;
    const tail = (k) => ({ up: v.filter((x) => x > k).length, down: v.filter((x) => x < -k).length, want: n * BEYOND[k] });
    return { n, rms: Math.sqrt(v.reduce((a, x) => a + x * x, 0) / n), median: n % 2 ? s[m] : (s[m - 1] + s[m]) / 2, up: v.filter((x) => x > 0).length, down: v.filter((x) => x < 0).length, two: tail(2), three: tail(3) };
  }

  function pile(items, W, H, o) {
    const lim = o.lim, U = (W - 2 * o.side) / (2 * lim), cx = W / 2;
    const colOf = (z, p) => Math.round((hold(z, -lim, lim) * U) / p);
    const tallest = (p) => {
      const at = new Map();
      let top = 0;
      for (const q of items) { const c = colOf(q.z, p), k = (at.get(c) || 0) + 1; at.set(c, k); if (k > top) top = k; }
      return top;
    };
    let p = o.max, tall = tallest(p);
    while (p > o.min && tall * p > H) { p = Math.max(o.min, p - 0.25); tall = tallest(p); }
    const step = tall * p > H ? H / tall : p, tops = new Map();
    const lights = items.slice().sort((a, b) => (b.cap || 0) - (a.cap || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((q) => {
      const col = colOf(q.z, p), row = tops.get(col) || 0;
      tops.set(col, row + 1);
      return { id: q.id, col, row, x: cx + col * p, y: (row + 0.5) * step, q };
    });
    return { lim, U, cx, p, step, tall, tops, lights, n: items.length };
  }

  const pricedAt = (z, g) => g.n * density(z) * (g.p / g.U) * g.step;

  function coreOf(cap, top, p) {
    if (!(cap > 0) || !(top > 1e9)) return 0.2 * p;
    return p * (0.2 + 0.24 * hold(Math.log10(cap / 1e9) / Math.log10(top / 1e9), 0, 1));
  }

  const meets = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  function flags(items, o) {
    const out = [], s = o.side;
    for (const q of items) {
      const at = q.w.findIndex((v) => (s > 0 ? q.x + v <= o.x1 : q.x - v >= o.x0)), w = q.w[at];
      if (at < 0) continue;
      const x0 = s > 0 ? q.x : q.x - w, x1 = x0 + w;
      let y = q.y;
      for (const r of out) if (r.x > x0 - 4 && r.x < x1 + 4) y = Math.min(y, r.y - o.row);
      const box = { x0, x1, y0: y - o.row, y1: y };
      if (y - o.row < o.top || (o.keep || []).some((k) => meets(k, box))) continue;
      out.push({ id: q.id, x: q.x, y, foot: q.foot, cut: at, x0, x1 });
    }
    return out;
  }

  const pure = Object.freeze({ BEYOND, LIM, LIM_TALL, density, reading, pile, pricedAt, coreOf, flags });
  if (typeof document === "undefined") { globalThis.__MovesSceneTest = pure; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.movesScene) return;
  const { h, s, F } = UI;
  const { f1, hue, ink, rgba, beam, stage, svgIn, fade, nextId } = L;
  const TONE = Object.freeze({ up: ["--up", "--up-hot"], down: ["--down", "--down-hot"], flat: ["--white", "--white-hot"] });
  const toneOf = (z) => (z > 0 ? "up" : z < 0 ? "down" : "flat");
  const minus = (v) => String(v).replace("-", "\u2212");

  const SPRITES = new Map();
  function sprite(tone) {
    const [a, b] = TONE[tone].map(ink), key = tone + a + b;
    if (SPRITES.has(key)) return SPRITES.get(key);
    const cv = document.createElement("canvas"), n = 104, g = cv.getContext("2d");
    cv.width = cv.height = n;
    const f = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    f.addColorStop(0, rgba(b, 1));
    f.addColorStop(0.2, rgba(b, 0.96));
    f.addColorStop(0.34, rgba(a, 0.92));
    f.addColorStop(0.4, rgba(a, 0.3));
    f.addColorStop(0.66, rgba(a, 0.09));
    f.addColorStop(1, rgba(a, 0));
    g.fillStyle = f;
    g.fillRect(0, 0, n, n);
    SPRITES.set(key, cv);
    return cv;
  }

  function sheet(host, W, H) {
    const dpr = Math.min(3, window.devicePixelRatio || 1), cv = h("canvas", { class: "lx-cv", width: Math.round(W * dpr), height: Math.round(H * dpr), "aria-hidden": "true" });
    host.append(cv);
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return g;
  }

  function lights(g, list, base, p, top) {
    g.globalCompositeOperation = "lighter";
    for (const l of list) {
      const { q } = l, tone = toneOf(q.z), r = coreOf(q.cap, top, p), y = base - l.y, k = (0.3 + 0.7 * Math.min(1, Math.abs(q.z) / 2.2)) * (q.lit === false ? 0.13 : 1);
      g.globalAlpha = k;
      if (q.event) {
        g.strokeStyle = rgba(ink(TONE[tone][1]), 1);
        g.lineWidth = Math.max(0.9, r * 0.3);
        g.beginPath();
        g.arc(l.x, y, r * 0.98, 0, 2 * Math.PI);
        g.stroke();
      } else {
        const R = r * 2.9;
        g.drawImage(sprite(tone), l.x - R, y - R, 2 * R, 2 * R);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  const pen = document.createElement("canvas").getContext("2d");
  function widthOf(text, weight) {
    pen.font = weight + " 11px " + getComputedStyle(document.body).fontFamily;
    return pen.measureText(text).width;
  }

  function axis(svg, g, W, y, o = {}) {
    s("path", { class: "lx-rule-l", d: `M0 ${y + 0.5}H${W}` }, svg);
    for (let z = -Math.floor(g.lim); z <= g.lim; z++) {
      const x = Math.round(g.cx + z * g.U) + 0.5;
      s("path", { class: "lx-rule-m", d: `M${x} ${y + 1}v${z % 2 ? 3 : 5}` }, svg);
      if (o.text !== false && !(o.sparse && z % 2)) s("text", { class: "lx-tx-3", x, y: y + 17, "text-anchor": "middle", text: z > 0 ? "+" + z : minus(z) }, svg);
    }
  }

  function field(host, o) {
    const S = { rows: [], sel: null, at: null, geo: null, ends: null };
    let own = null, over = null, late = false;

    function paint(el, W, H) {
      const narrow = W < TALL_AT;
      S.geo = null;
      if (!S.rows.length) return;
      const foot = 24, head = narrow ? 20 : 12, base = H - foot, side = narrow ? 50 : Math.min(118, W * 0.075), lim = narrow ? LIM_TALL : LIM;
      const G = pile(S.rows, W, base - head, { lim, side, max: narrow ? 9 : Math.max(16, W / 118), min: narrow ? 2.5 : 4 });
      const top = S.rows.reduce((m, q) => Math.max(m, q.cap || 0), 0), svgB = svgIn(el, W, H, "");
      const X = (z) => G.cx + hold(z, -lim, lim) * G.U, curve = [];
      for (let x = 0; x <= W; x += 3) curve.push([x, base - pricedAt((x - G.cx) / G.U, G)]);
      const line = "M" + curve.map((c) => f1(c[0]) + " " + f1(c[1])).join("L");
      for (const z of [-2, 2]) s("path", { class: "lx-hair", d: `M${Math.round(X(z)) + 0.5} ${head}V${base}` }, svgB);
      s("path", { d: line + `V${base}H0Z`, fill: fade(svgB, "ice", 0.13, 0.02, nextId("m")) }, svgB);
      const cv = sheet(el, W, H);
      lights(cv, G.lights, base, G.p, top);
      const svg = svgIn(el, W, H, "");
      beam(svg, line, { tone: "ice", w: 1.3, k: 0.5 });
      axis(svg, G, W, base, { sparse: narrow });
      const median = S.ends ? S.ends.median : null;
      if (median !== null) {
        const x = Math.round(X(median)) + 0.5;
        s("path", { class: "lx-rule-r", d: `M${x} ${base + 1}v7` }, svg);
      }
      S.geo = { ...G, base, X, W, H, narrow, head, topOf: (col) => base - (G.tops.get(col) || 0) * G.step };
      const keep = figures(svg, S.geo);
      priced(svg, S.geo, named(svg, S.geo, keep));
      over = s("g", { class: "mv-over" }, svg);
      mark();
    }

    function figures(svg, g) {
      const e = S.ends, keep = [];
      if (!e) return keep;
      const put = (x, anchor, n, tone, word) => {
        const t = s("g", { class: "mv-tail" }, svg);
        s("text", { class: "mv-tail-n", x, y: g.narrow ? 38 : 33, "text-anchor": anchor, "data-tone": n ? tone : null, text: F.int(n) }, t);
        s("text", { class: "lx-tx-2", x, y: g.narrow ? 53 : 51, "text-anchor": anchor, text: word + " more than two" }, t);
        s("text", { class: "lx-tx-3", x, y: g.narrow ? 67 : 66, "text-anchor": anchor, text: "options priced " + F.int(e.two.want / 2) }, t);
        const w = g.narrow ? 112 : 126;
        keep.push({ x0: anchor === "start" ? x : x - w, x1: anchor === "start" ? x + w : x, y0: 0, y1: g.narrow ? 72 : 72 });
      };
      put(0, "start", e.two.down, "down", "fell");
      put(g.W, "end", e.two.up, "up", "rose");
      return keep;
    }

    function priced(svg, g, taken) {
      if (g.narrow) return;
      const text = "what options priced", w = widthOf(text, 400) + 10;
      const spots = [-1.28, 1.28, -1.05, 1.05, -0.85, 0.85].map((z) => {
        const sgn = Math.sign(z), x = g.X(z) + sgn * 8, y = g.base - pricedAt(z, g) - 7, a = sgn > 0 ? x : x - w, b = a + w;
        let low = g.base;
        for (const [col] of g.tops) { const cx = g.cx + col * g.p; if (cx > a - g.p && cx < b + g.p) low = Math.min(low, g.topOf(col)); }
        const at = Math.min(y, low - 8), box = { x0: a, x1: b, y0: at - 12, y1: at + 4 };
        return { x, y: at, sgn, lift: Math.max(0, y - at) + (taken.some((t) => meets(t, box)) ? 1e4 : 0) };
      }).sort((a, b) => a.lift - b.lift);
      s("text", { class: "lx-tx-2 mv-priced", x: f1(spots[0].x), y: f1(spots[0].y), "text-anchor": spots[0].sgn > 0 ? "start" : "end", text }, svg);
    }

    function named(svg, g, keep) {
      const out = s("g", { class: "mv-flags" }, svg), taken = [];
      for (const side of [1, -1]) {
        const want = g.lights.filter((l) => l.q.z * side > 2 && l.q.lit !== false).sort((a, b) => Math.abs(b.q.z) - Math.abs(a.q.z)).slice(0, g.narrow ? 7 : 60);
        const items = want.map((l) => {
          const a = l.q.id, b = " " + l.q.move, c = g.narrow ? "" : " " + l.q.how, one = widthOf(a, 500) + 8, two = one + widthOf(b, 500) + 1, r = coreOf(l.q.cap, 0, g.p) + 5;
          return { id: l.id, x: l.x, y: Math.min(g.base - l.y - r, g.topOf(l.col) - 5), foot: g.base - l.y - r + 2, w: [two + (c ? widthOf(c, 400) + 2 : 0), two, one], a, b, c };
        });
        const placed = flags(items, { side, row: 14, top: g.narrow ? 74 : 4, x0: 0, x1: g.W, keep });
        for (const f of placed) {
          const q = items.find((i) => i.id === f.id), tone = side > 0 ? "up" : "down";
          s("path", { d: `M${f1(f.x)} ${f1(f.foot)}V${f1(f.y - 9)}`, stroke: hue(tone), "stroke-opacity": 0.42, "stroke-width": 1, fill: "none" }, out);
          const t = s("text", { class: "lx-tx-1 mv-flag", x: f1(f.x + side * 4), y: f1(f.y - 1), "text-anchor": side > 0 ? "start" : "end", "data-t": f.id }, out);
          s("tspan", { text: q.a }, t);
          if (f.cut < 2) s("tspan", { class: "is-" + tone, text: q.b }, t);
          if (f.cut < 1 && q.c) s("tspan", { class: "is-how", text: q.c }, t);
          taken.push({ x0: f.x0 - 3, x1: f.x1 + 3, y0: f.y - 14, y1: f.y + 2 }, { x0: f.x - 3, x1: f.x + 3, y0: f.y - 9, y1: f.foot });
        }
      }
      return taken;
    }

    function mark() {
      const g = S.geo;
      if (!over || !g) return;
      over.replaceChildren();
      const ids = [...new Set([S.sel, S.at].filter(Boolean))];
      for (const id of ids) {
        const l = g.lights.find((x) => x.id === id);
        if (!l) continue;
        const y = g.base - l.y, r = Math.max(4.5, g.p * 0.62);
        beam(over, `M${f1(l.x)} ${f1(y + r)}V${g.base}`, { tone: "white", w: 1, k: id === S.at ? 0.6 : 0.3 });
        s("circle", { cx: f1(l.x), cy: f1(y), r: f1(r), fill: "none", stroke: hue("white"), "stroke-width": id === S.at ? 1.6 : 1.1 }, over);
      }
    }

    function look(id) {
      if (S.at === id) return;
      S.at = id;
      mark();
      if (o.read) o.read(id);
    }

    function under(e, reach) {
      const g = S.geo;
      if (!g) return null;
      const b = host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      const flag = e.target.closest ? e.target.closest(".mv-flag") : null;
      if (flag) return flag.dataset.t;
      let best = null, near = reach * reach;
      for (const l of g.lights) { const d = (l.x - x) ** 2 + (g.base - l.y - y) ** 2; if (d < near && l.q.lit !== false) { near = d; best = l; } }
      return best && best.id;
    }

    host.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") look(under(e, 16)); });
    host.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "touch") look(null);
      if (late) { late = false; draw(); }
    });
    host.addEventListener("click", (e) => {
      const id = under(e, 24);
      if (id && o.pick) o.pick(id);
    });
    host.addEventListener("keydown", (e) => {
      const g = S.geo;
      if (!g) return;
      const order = g.lights.filter((l) => l.q.lit !== false).sort((a, b) => a.q.z - b.q.z || (a.id < b.id ? -1 : 1)), last = order.length - 1;
      if (last < 0) return;
      const i = order.findIndex((l) => l.id === (S.at || S.sel)), from = i < 0 ? last : i;
      const to = { ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1, PageUp: from + 10, PageDown: from - 10, Home: 0, End: last }[e.key];
      if (to !== undefined) { e.preventDefault(); look(order[hold(to, 0, last)].id); return; }
      if (e.key === "Escape" && S.at) { e.stopPropagation(); look(null); return; }
      if ((e.key === "Enter" || e.key === " ") && S.at && o.pick) { e.preventDefault(); o.pick(S.at); }
    });
    host.addEventListener("focusout", () => look(null));

    function draw() {
      if (own) own.redraw(); else own = stage(host, paint);
    }

    return Object.freeze({
      set(rows, ends) {
        const key = JSON.stringify(rows.map((q) => [q.id, q.z, q.lit === false ? 0 : 1, q.event ? 1 : 0, q.how]));
        if (key === S.key) return;
        const fresh = !S.key;
        S.key = key;
        S.rows = rows;
        S.ends = ends;
        if (!fresh && host.matches(":hover") && !document.activeElement.closest(".mv-names")) late = true;
        draw();
      },
      select(id) { if (S.sel === id) return; S.sel = id; mark(); },
      look,
      get geo() { return S.geo; },
      get at() { return S.at; },
    });
  }

  function strip(host, rows, o) {
    return stage(host, (el, W, H) => {
      const lim = LIM, pitch = Math.max(2.5, Math.min(o.pitch, (W - 12) / (2 * lim) / 4.5)), G = pile(rows, W, H - 3, { lim, side: 6, max: pitch, min: pitch }), top = o.top, base = H - 1;
      const back = svgIn(el, W, H, "");
      for (const z of [-2, 0, 2]) s("path", { class: z ? "lx-hair" : "lx-rule-l", d: `M${Math.round(G.cx + z * G.U) + 0.5} 0V${H}` }, back);
      lights(sheet(el, W, H), G.lights, base, G.p, top);
      const svg = svgIn(el, W, H, "");
      if (Number.isFinite(o.median)) beam(svg, `M${f1(G.cx + hold(o.median, -lim, lim) * G.U)} ${H}V${Math.max(2, H - 15)}`, { tone: "white", w: 1.8, k: 0.7, cap: "butt" });
    });
  }

  function scale(host) {
    return stage(host, (el, W, H) => {
      const U = (W - 12) / (2 * LIM);
      axis(svgIn(el, W, H, ""), { lim: LIM, U, cx: W / 2 }, W, 0, { sparse: U < 34 });
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { movesScene: Object.freeze({ field, strip, scale, reading, LIM }) }));
})();
