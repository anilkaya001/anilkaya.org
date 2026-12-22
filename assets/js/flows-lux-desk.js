(() => {
  "use strict";

  const EDGE = Object.freeze({ top: 34, bottom: 24, right: 14 });
  const hold = (v, a, b) => Math.max(a, Math.min(b, v));

  function linear(d0, d1, r0, r1) {
    const m = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0), f = (v) => r0 + (v - d0) * m;
    f.inv = (p) => (m === 0 ? d0 : d0 + (p - r0) / m);
    return f;
  }

  function parseRisk(raw) {
    const t = String(raw === null || raw === undefined ? "" : raw).trim().toLowerCase();
    if (t === "any") return { any: true, axis: null, at: null };
    const m = /^([dw])(\d{1,3})$/.exec(t);
    if (!m) return null;
    const n = Number(m[2]);
    return n >= 1 && n <= 99 ? { any: false, axis: m[1] === "d" ? 0 : 1, at: n / 100 } : null;
  }

  const riskWord = (any, axis, at) => (any ? "any" : (axis === 0 ? "d" : "w") + Math.round(at / 0.01));

  function within(x, { any, axis, at }) {
    if (any) return true;
    if (typeof x !== "number" || !Number.isFinite(x)) return false;
    return axis === 0 ? x <= at + 1e-9 : x >= at - 1e-9;
  }

  function reach(xs, axis, start, few = 8) {
    const v = xs.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => (axis === 0 ? a - b : b - a));
    if (!v.length || within(v[0], { any: false, axis, at: start })) return start;
    const at = v[Math.min(few, v.length) - 1];
    return axis === 0 ? hold(Math.ceil(at * 20 - 1e-9) / 20, 0.05, 0.99) : hold(Math.floor(at * 20 + 1e-9) / 20, 0.01, 0.95);
  }

  function lanes(list, gap, lo, hi) {
    const most = Math.max(1, Math.floor((hi - lo) / gap) + 1), out = list.map((q, i) => ({ ...q, i, y: hold(q.y, lo, hi) })).sort((a, b) => a.y - b.y || a.i - b.i);
    while (out.length > most) out.splice(out.findIndex((q, k) => k > 0 && q.y - out[k - 1].y === Math.min(...out.slice(1).map((p, j) => p.y - out[j].y))), 1);
    for (let k = 1; k < out.length; k++) out[k].y = Math.max(out[k].y, out[k - 1].y + gap);
    for (let k = out.length - 1; k >= 0; k--) out[k].y = Math.min(out[k].y, k === out.length - 1 ? hi : out[k + 1].y - gap);
    return out.sort((a, b) => a.i - b.i);
  }

  function leaders(names, most) {
    const at = new Set(names.map((q, i) => [q.top, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, most).map((q) => q[1]));
    return names.filter((q, i) => at.has(i));
  }

  function past(rows, limit, x) {
    if (limit.any) return [];
    const away = (r) => { const v = x(r); return typeof v === "number" && Number.isFinite(v) && !within(v, limit) ? Math.abs(v - limit.at) : null; };
    return rows.map((r, i) => [away(r), i, r]).filter((q) => q[0] !== null).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((q) => q[2]);
  }

  function clearest(cx, cy, wide, room, marks) {
    const at = (flip, dy) => { const x = flip ? cx - 14 : cx + 14, y = cy + dy; return { flip, x, y, box: [flip ? x - wide : x, y - 12, flip ? x : x + wide, y + 4] }; };
    const inside = (q) => q.box[0] >= room.left && q.box[2] <= room.right && q.box[1] >= room.top - 8 && q.box[3] <= room.base;
    const cost = (q) => marks.filter(([x, y]) => x > q.box[0] - 3 && x < q.box[2] + 3 && y > q.box[1] - 3 && y < q.box[3] + 3).length;
    const spots = [at(false, -8), at(true, -10), at(false, 20), at(true, 22)], fits = spots.filter(inside);
    if (fits.length) return fits.map((q, i) => [cost(q), i, q]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2];
    const x = Math.min(Math.max(room.left + wide, cx - 14), room.right), y = Math.max(room.top + 4, cy - 14);
    return { flip: true, x, y, box: [x - wide, y - 12, x, y + 4] };
  }

  function beside(q, wide, room, marks, taken) {
    const flip = q.x + 10 + wide > room.right, x = flip ? q.x - 10 : q.x + 10, l = flip ? x - wide : x;
    const free = (p) => p.box[1] >= room.top - 8 && p.box[3] <= room.base && !taken.some((b) => p.box[0] < b[2] + 6 && p.box[2] > b[0] - 6 && p.box[1] < b[3] + 1 && p.box[3] > b[1] - 1);
    const under = (p) => marks.filter((m) => m[0] > p.box[0] - 3 && m[0] < p.box[2] + 3 && m[1] > p.box[1] - 3 && m[1] < p.box[3] + 3).length;
    const steps = [4, -5, 13].map((dy) => ({ flip, x, y: q.y + dy, box: [l, q.y + dy - 10, l + wide, q.y + dy + 2] })).filter(free);
    return steps.length ? steps.map((p, i) => [under(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][2] : null;
  }

  function tightest(rows) {
    let best = null;
    for (const r of Array.isArray(rows) ? rows : []) {
      if (!r || typeof r.t !== "string" || !Array.isArray(r.legs)) continue;
      const quoted = r.legs.filter((l) => l[1] !== "S").map((l) => (typeof l[4] === "number" && typeof l[5] === "number" && l[4] > 0 && l[5] >= l[4] ? (2 * (l[5] - l[4])) / (l[5] + l[4]) : Infinity));
      const worst = quoted.length ? Math.max(...quoted) : Infinity;
      if (Number.isFinite(worst) && (!best || worst < best.spread)) best = { t: r.t, spread: worst };
    }
    return best;
  }

  if (typeof document === "undefined") {
    globalThis.__DeskSceneTest = Object.freeze({ EDGE, linear, parseRisk, riskWord, within, reach, lanes, leaders, past, clearest, beside, tightest });
    return;
  }

  const UI = window.FlowsUI;
  if (!UI) return;
  const { h, s } = UI;
  let veils = 0;
  const pure = { parseRisk, riskWord, within, reach, past, tightest };

  function frontier(host, o) {
    const C = UI.chart, L = window.FlowsUI.lux, { w, H, ax, x0, x1 } = o, small = w < 600, left = small ? 38 : 46, base = H - EDGE.bottom, right = w - EDGE.right;
    const x = linear(x0, x1, left, right), up = linear(ax.lo, ax.cap, base, EDGE.top), y = (v) => up(hold(v, ax.lo, ax.cap));
    const box = h("div", { class: "tl-scrub dk-plot" });
    host.append(box);
    const ctx = L ? L.canvasIn(box, w, H) : null;
    const svg = C.svgRoot(box, w, H, false, o.said);
    let last = Infinity;
    for (const t of ax.ticks) {
      const at = y(t.v);
      if (last - at < 26 || at < EDGE.top - 6) continue;
      last = at;
      s("line", { class: t.v === 0 ? "base" : "lx-hair", x1: left, x2: right, y1: at, y2: at }, svg);
      s("text", { class: "lx-tx-3", x: left - 8, y: at + 4, text: t.text, "text-anchor": "end", "data-v": String(t.v) }, svg);
    }
    if (y(0) !== last) s("line", { class: "base", x1: left, x2: right, y1: y(0), y2: y(0) }, svg);
    for (const t of o.xTicks) if (x(t.v) > left + 10 && x(t.v) < right - 6) s("text", { class: "lx-tx-3", x: x(t.v), y: H - 6, text: t.text, "text-anchor": "middle" }, svg);
    const cut = o.limit === null ? null : hold(x(o.limit), left, right), low = o.axis === 0;
    const inside = cut === null ? null : low ? [left - 6, cut - left + 6] : [cut, right - cut + 10], beyond = cut === null ? null : low ? [cut, right - cut + 10] : [left - 6, cut - left + 6];
    const lit = L && inside ? L.clip(svg, inside[0], 0, inside[1], H) : null, dim = L && beyond ? L.clip(svg, beyond[0], 0, beyond[1], H) : null;
    if (o.guide && x(o.guide.v) < right) {
      s("line", { x1: x(o.guide.v), x2: x(o.guide.v), y1: EDGE.top, y2: base, class: "dk-floor", "data-at": String(o.guide.v) }, svg);
      s("text", { x: x(o.guide.v) + 5, y: EDGE.top + 10, text: o.guide.text, class: "lx-tx-3 dk-floor-l" }, svg);
    }
    if (L && inside) {
      const id = "dkv" + ++veils, g0 = s("linearGradient", { id, x1: low ? 1 : 0, x2: low ? 0 : 1, y1: 0, y2: 0 }, svg.querySelector("defs") || s("defs", null, svg));
      s("stop", { class: "dk-veil-a", offset: 0 }, g0);
      s("stop", { class: "dk-veil-b", offset: 1 }, g0);
      s("rect", { class: "dk-veil", x: low ? left : cut, y: EDGE.top, width: Math.max(0, low ? cut - left : right - cut), height: base - EDGE.top, fill: `url(#${id})` }, svg);
    }
    const n = o.fronts.length, names = [], drawn = new Map();
    const keep = (r, node) => { const k = r.expiry; if (!drawn.has(k)) drawn.set(k, []); drawn.get(k).push(node); };
    o.fronts.forEach((fr, i) => {
      if (fr.length > 1) {
        const P = fr.map((p) => [x(p.x), y(p.y)]), over = fr.findIndex((p) => p.y > ax.cap), stop = over < 0 ? P.length : Math.max(1, over), k = n > 1 ? 0.34 + (0.5 * i) / (n - 1) : 0.7;
        const d = C.pathOf(P.slice(0, stop));
        if (L && stop > 1) {
          L.halo(svg, d, { tone: "ice", w: 1.4, k, clip: lit });
          keep(fr[0].r, s("path", { d, class: "dk-front", "data-expiry": fr[0].r.expiry, "stroke-opacity": L.f3(0.5 + 0.5 * k), "clip-path": lit }, svg));
          if (dim) { L.halo(svg, d, { tone: "ice", w: 1, k: 0.12 + 0.2 * k, clip: dim }); keep(fr[0].r, s("path", { d, class: "dk-front-x", "stroke-opacity": L.f3(0.24 + 0.3 * k), "clip-path": dim }, svg)); }
        } else if (stop > 1) keep(fr[0].r, s("path", { d, class: "dk-front", "data-expiry": fr[0].r.expiry }, svg));
        if (stop < P.length) s("path", { d: C.pathOf(P.slice(stop - 1)), class: "dk-front is-off", "data-expiry": fr[0].r.expiry }, svg);
      }
      const end = low ? fr[fr.length - 1] : fr[0], text = o.name(fr[0].r);
      if (end && text) names.push({ k: fr[0].r.expiry, top: end.y, x: x(end.x), y: y(end.y), text, off: cut !== null && (low ? x(end.x) > cut + 1 : x(end.x) < cut - 1) });
    });
    const g = s("g", null, svg);
    for (const p of o.pts) {
      const cx = x(p.x), cy = y(p.y), over = p.y > ax.cap, off = cut !== null && (low ? cx > cut + 0.5 : cx < cut - 0.5), hot = p.on || p.chosen, r = hot ? 4.2 : p.front ? 3.6 : 2.6;
      if (ctx) L.light(ctx, cx, cy, r, { tone: p.tone || "ice", k: off ? 0.2 : hot || p.front ? 1 : 0.62 });
      const m = C.marker(g, over ? "tri" : p.shape, cx, cy, UI.cssVar(p.color || "--ice"), hot ? 3 : p.front ? 2.4 : 1.8);
      m.setAttribute("fill-opacity", p.front || hot ? "1" : "0.55");
      if (p.bind) m.setAttribute("data-bind", p.bind);
      if (p.front) m.setAttribute("data-front", "");
      if (off) m.setAttribute("data-off", "");
    }
    const marks = o.pts.map((p) => [x(p.x), y(p.y)]), taken = [];
    const pick = o.pts.find((p) => p.chosen), tags = lanes(leaders(names.filter((q) => !pick || Math.hypot(q.x - x(pick.x), q.y - y(pick.y)) > 1), 2), 15, EDGE.top + 2, base - 6);
    if (pick) {
      const cx = x(pick.x), cy = y(pick.y), wide = o.pick.length * 6.7 + 4, spot = clearest(cx, cy, wide, { left, right, top: EDGE.top, base }, marks);
      s("line", { class: "dk-lead-l", x1: left, x2: cx - 10, y1: cy, y2: cy }, svg);
      s("line", { class: "dk-lead-l", x1: cx, x2: cx, y1: cy + 10, y2: base }, svg);
      s("circle", { class: "dk-ring", cx, cy, r: 8 }, svg);
      s("text", { class: "lx-tx-1 dk-pick-t", x: spot.x, y: spot.y, "text-anchor": spot.flip ? "end" : "start", text: o.pick }, svg);
      taken.push(spot.box);
    }
    const tag = (q, cls, full) => {
      const spot = beside(q, q.text.length * 6, { right: w, top: EDGE.top, base }, marks, full);
      return spot && { k: q.k, tx: spot.x, ty: spot.y, box: spot.box, node: s("text", { class: cls, x: spot.x, y: spot.y, "text-anchor": spot.flip ? "end" : "start", text: q.text }, svg) };
    };
    const said = [];
    for (const q of tags) { const t = tag(q, "lx-tx-2 dk-end" + (q.off ? " is-off" : ""), taken.concat(said.map((v) => v.box))); if (t) said.push(t); }
    let warm = null, extra = null;
    const light = (k) => {
      if (k === warm) return;
      for (const n of drawn.get(warm) || []) n.classList.remove("is-hot");
      for (const t of said) t.node.classList.remove("is-hot", "is-mute");
      if (extra) { extra.node.remove(); extra = null; }
      warm = k;
      if (k === null) return;
      for (const n of drawn.get(k) || []) n.classList.add("is-hot");
      const held = said.find((t) => t.k === k), q = names.find((t) => t.k === k);
      if (held) { held.node.classList.add("is-hot"); return; }
      if (!q || (pick && Math.hypot(q.x - x(pick.x), q.y - y(pick.y)) <= 1)) return;
      extra = tag(q, "lx-tx-1 dk-end is-hot", taken);
      if (extra) for (const t of said) if (Math.abs(t.ty - extra.ty) < 13 && Math.abs(t.tx - extra.tx) < 60) t.node.classList.add("is-mute");
    };
    if (cut !== null) s("line", { class: "dk-limit", x1: cut, x2: cut, y1: EDGE.top - 8, y2: base }, svg);
    const order = o.pts.slice().sort((a, b) => a.x - b.x), at = order.findIndex((p) => p.on);
    if (at >= 0) box._scrubAt = at;
    C.scrub(box, svg, { xs: order.map((p) => x(p.x)), ys: order.map((p) => y(p.y)), reach: 30, first: true, xh: 0, top: EDGE.top, bottom: base, label: o.key, onMove: (i) => { const p = order[i], r = o.read(p); light(p.r.expiry); return { noLine: true, top: Math.max(0, y(p.y) - 44), say: r.say, parts: r.parts }; } });
    box.setAttribute("aria-label", o.key);
    box.addEventListener("pointermove", () => requestAnimationFrame(() => { if (!(box._scrubAt >= 0)) light(null); }));
    for (const e of ["pointerleave", "pointercancel", "blur"]) box.addEventListener(e, () => { if (!(box._scrubAt >= 0)) light(null); });
    const take = () => { const i = box._scrubAt; if (i >= 0 && order[i]) o.take(order[i].r); };
    box.addEventListener("click", take);
    box.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); take(); } });
    return { x, left, right, top: EDGE.top, base, shown: order.length };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { deskScene: Object.freeze({ frontier, EDGE, ...pure }) }));
})();
