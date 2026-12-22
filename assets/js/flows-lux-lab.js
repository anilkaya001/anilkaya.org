(() => {
  "use strict";

  const MINUTE = 60000, HOUR = 3600000;
  const hold = (v, a, b) => Math.max(a, Math.min(b, v));
  const known = (v) => typeof v === "number" && Number.isFinite(v);

  function scaleOf(o, a, b) {
    const t = o.log ? (v) => Math.log10(Math.max(1e-12, v)) : (v) => v, x0 = t(o.lo), span = t(o.hi) - x0 || 1;
    return (v) => a + (hold((t(v) - x0) / span, 0, 1)) * (b - a);
  }

  function logEnds(values, floor = 0) {
    const v = values.filter((x) => known(x) && x > 0);
    if (!v.length) return null;
    const lo = Math.log10(Math.min(...v)), hi = Math.log10(Math.max(...v)), pad = Math.max(floor, (hi - lo) * 0.06);
    return { lo: 10 ** (lo - pad), hi: 10 ** (hi + pad), log: true };
  }

  function logTicks(o, steps) {
    const out = [];
    for (let e = Math.floor(Math.log10(o.lo)); e <= Math.ceil(Math.log10(o.hi)); e++) for (const m of steps) { const v = m * 10 ** e; if (v >= o.lo && v <= o.hi) out.push(v); }
    return out;
  }

  const meets = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const hugs = (m, b) => m.y0 < b.y1 && b.y0 < m.y1 && ((b.anchor !== "start" && m.x1 <= b.x0 && b.x0 - m.x1 < 12) || (b.anchor !== "end" && m.x0 >= b.x1 && m.x0 - b.x1 < 12));
  const figuresOf = (ticks, at, wide) => ticks.map((t) => { const y = Math.round(at(t.v)); return { x0: 0, x1: wide(t.text), y0: y - 14, y1: y }; });

  function placeTags(items, o) {
    const out = [], taken = (o.keep || []).slice(), marks = items.map((q) => ({ id: q.id, x0: q.x - q.r, x1: q.x + q.r, y0: q.y - q.r, y1: q.y + q.r }));
    for (const q of items) {
      if (out.length >= o.most) break;
      const g = q.r + 5, spots = [
        { x: q.x + g, y: q.y + 4, anchor: "start", x0: q.x + g, x1: q.x + g + q.w, y0: q.y - 7, y1: q.y + 7 },
        { x: q.x - g, y: q.y + 4, anchor: "end", x0: q.x - g - q.w, x1: q.x - g, y0: q.y - 7, y1: q.y + 7 },
        { x: q.x, y: q.y - g - 1, anchor: "middle", x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y - g - 12, y1: q.y - g + 2 },
        { x: q.x, y: q.y + g + 10, anchor: "middle", x0: q.x - q.w / 2, x1: q.x + q.w / 2, y0: q.y + g, y1: q.y + g + 13 },
      ].filter((b) => b.x0 >= o.x0 && b.x1 <= o.x1 && b.y0 >= o.y0 && b.y1 <= o.y1 && !taken.some((t) => meets(t, b)))
        .map((b) => ({ ...b, over: marks.filter((m) => m.id !== q.id && (meets(m, b) || hugs(m, b))).length }))
        .sort((a, b) => a.over - b.over);
      if (!spots.length || spots[0].over > (o.over === undefined ? 1 : o.over)) continue;
      out.push({ id: q.id, ...spots[0] });
      taken.push(spots[0], { x0: q.x - q.r, x1: q.x + q.r, y0: q.y - q.r, y1: q.y + q.r });
    }
    return out;
  }

  const rowsOf = (map, rail) => [...new Set([...(map ? map.strikes : []), ...(rail ? rail.strikes.map((q) => q.k) : [])])].sort((a, b) => b - a);
  const inkOf = (v, cap) => (known(v) && v !== 0 && cap > 0 ? 0.1 + 0.9 * Math.sqrt(hold(Math.abs(v) / cap, 0, 1)) : 0);
  const triangle = (x, y, r, dir) => { const f = (v) => String(Math.round(v * 8) / 8), d = dir > 0 ? -1 : 1; return `M${f(x)} ${f(y + d * r)}L${f(x + r * 0.95)} ${f(y - d * r * 0.72)}H${f(x - r * 0.95)}Z`; };

  function timeTicks(t0, t1, W, room = 62) {
    const out = [], every = [1, 2, 3].find((n) => (n * HOUR / Math.max(1, t1 - t0)) * W >= room) || 6;
    for (let t = Math.ceil(t0 / HOUR) * HOUR; t <= t1; t += HOUR) if (Math.round(t / HOUR) % every === 0) out.push(t);
    return out;
  }

  const pure = Object.freeze({ scaleOf, logEnds, logTicks, figuresOf, placeTags, rowsOf, inkOf, triangle, timeTicks });
  if (typeof document === "undefined") { globalThis.__LabSceneTest = pure; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.labScene) return;
  const { s, F } = UI;
  const { f1, f3, hue, hot, beam, stage, svgIn, canvasIn, light, toneOf } = L;
  const TONE = { up: "up", down: "down", open: "white", none: "flat", dot: "white" };

  const pen = document.createElement("canvas").getContext("2d");
  function widthOf(text, weight = 400) {
    pen.font = weight + " 11px " + getComputedStyle(document.body).fontFamily;
    return pen.measureText(text).width;
  }

  function glyph(g, q, x, y, r) {
    if (q.kind === "up" || q.kind === "down") return s("path", { class: "pt " + (q.kind === "up" ? "up" : "dn"), d: triangle(x, y, r, q.kind === "up" ? 1 : -1), fill: hot(q.kind) }, g);
    if (q.kind === "open") return s("circle", { class: "pt hol", cx: f1(x), cy: f1(y), r: f1(r * 0.8), fill: "none", stroke: hue("white"), "stroke-width": 1.1 }, g);
    return s("circle", { class: "pt " + (q.kind === "none" ? "fl" : "dot"), cx: f1(x), cy: f1(y), r: f1(q.kind === "none" ? Math.max(1.6, r * 0.55) : r * 0.5), fill: q.kind === "none" ? hue("flat") : hot("white") }, g);
  }

  function cloud(host, o) {
    const S = { d: null, sel: null, at: null, geo: null };
    let own = null, over = null;

    function paint(el, W, H) {
      S.geo = null;
      const d = S.d;
      if (!d || !d.items.length) return;
      const narrow = W < 560, x0 = narrow ? 44 : 52, x1 = W - (narrow ? 8 : 16), y0 = d.guide ? 26 : 14, base = H - 24;
      const X = scaleOf(d.x, x0 + 8, x1 - 8), Y = scaleOf(d.y, base - 8, y0 + 8), back = svgIn(el, W, H, "");
      for (const t of d.y.ticks) {
        const y = Math.round(Y(t.v)) + 0.5;
        s("path", { class: "lx-hair", d: `M0 ${y}H${W}` }, back);
        s("text", { class: "lx-tx-3", x: 0, y: y - 4, text: t.text }, back);
      }
      s("path", { class: "lx-rule-l", d: `M0 ${base + 0.5}H${W}` }, back);
      let last = -99;
      const kept = d.x.ticks.find((t) => t.keep), wall = kept ? Math.min(X(kept.v), W - widthOf(kept.text) / 2) - widthOf(kept.text) / 2 - 6 : W;
      for (const t of d.x.ticks) {
        const w = widthOf(t.text) / 2, x = Math.round(t === kept ? Math.min(X(t.v), W - w) : X(t.v)) + 0.5;
        if (t !== kept && (x - w < last + 6 || x + w > wall)) continue;
        last = x + w;
        s("path", { class: "lx-rule-m", d: `M${x} ${base + 1}v4` }, back);
        s("text", { class: "lx-tx-3", x, y: base + 17, "text-anchor": x - w < 0 ? "start" : "middle", text: t.text }, back);
      }
      const keep = figuresOf(d.y.ticks, Y, widthOf);
      if (d.guide && d.guide.v > d.x.lo && d.guide.v < d.x.hi) {
        const x = Math.round(X(d.guide.v)) + 0.5;
        s("path", { class: "lx-rule-r", d: `M${x} ${y0 - 10}V${base}` }, back);
        if (!narrow) keep.push({ x0: x - 1, x1: x + 1, y0: y0 - 10, y1: base });
        const put = (text, side) => { const w = widthOf(text); if (side > 0 ? x + 8 + w > W : x - 8 - w < 0) return; s("text", { class: "lx-tx-2", x: x + side * 8, y: 12, "text-anchor": side > 0 ? "start" : "end", text }, back); keep.push({ x0: side > 0 ? x : x - 8 - w, x1: side > 0 ? x + 8 + w : x, y0: 0, y1: 18 }); };
        put(d.guide.left, -1);
        put(d.guide.right, 1);
      }
      const rOf = (q) => (narrow ? 2.6 : 3) + (narrow ? 3 : 5) * Math.sqrt(hold(q.size || 0, 0, 1));
      const spots = d.items.map((q) => ({ q, id: q.id, x: X(q.x), y: Y(q.y), r: rOf(q) }));
      const g = canvasIn(el, W, H);
      for (const p of spots) light(g, p.x, p.y, p.r * 0.8, { tone: TONE[p.q.kind] === "flat" ? "white" : TONE[p.q.kind], k: p.q.kind === "none" ? 0.12 : 0.18 + 0.5 * hold(p.q.size || 0, 0, 1) });
      const svg = svgIn(el, W, H, "");
      for (const p of spots) glyph(s("g", { class: "fl-dot", "data-c": p.id }, svg), p.q, p.x, p.y, p.r);
      const chosen = spots.find((p) => p.id === S.sel);
      if (chosen) keep.push({ x0: chosen.x - 1, x1: chosen.x + 1, y0: chosen.y + chosen.r + 4, y1: base });
      const named = spots.map((p) => ({ id: p.id, x: p.x, y: p.y, r: p.r, w: widthOf(p.q.a, 500) + widthOf(p.q.b) + 1 }));
      const tags = placeTags(named, { keep, most: d.most || (narrow ? 6 : Math.round(W * H / 30000)), x0: 0, x1: W, y0: y0 - 8, y1: base - 2, over: 0 });
      const words = s("g", { class: "fl-tags" }, svg);
      for (const t of tags) {
        const q = spots.find((p) => p.id === t.id).q, tx = s("text", { class: "lx-tx-1 fl-tag", x: f1(t.x), y: f1(t.y), "text-anchor": t.anchor, "data-c": t.id }, words);
        s("tspan", { text: q.a }, tx);
        s("tspan", { class: "is-how", text: q.b }, tx);
      }
      over = s("g", { class: "fl-over" }, svg);
      S.geo = { spots, base, W, H, X, Y, tags };
      mark();
    }

    function mark() {
      const g = S.geo;
      if (!over || !g) return;
      over.replaceChildren();
      for (const id of [...new Set([S.sel, S.at].filter(Boolean))]) {
        const p = g.spots.find((q) => q.id === id);
        if (!p) continue;
        const r = p.r + 4, on = id === S.at;
        beam(over, `M${f1(p.x)} ${f1(p.y + r)}V${g.base}`, { tone: "white", w: 1, k: on ? 0.6 : 0.3 });
        s("circle", { cx: f1(p.x), cy: f1(p.y), r: f1(r), fill: "none", stroke: hue("white"), "stroke-width": on ? 1.6 : 1.1 }, over);
      }
    }

    function look(id) {
      if (S.at === id) return;
      S.at = id;
      mark();
      if (o.read) o.read(id);
    }

    function under(e, reach) {
      if (!S.geo) return null;
      const tag = e.target.closest ? e.target.closest(".fl-tag") : null;
      if (tag) return tag.getAttribute("data-c");
      const b = host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      let best = null, near = reach * reach;
      for (const p of S.geo.spots) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < near) { near = d; best = p.id; } }
      return best;
    }

    host.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") look(under(e, 18)); });
    host.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") look(null); });
    host.addEventListener("click", (e) => { const id = under(e, 26); if (id && o.pick) o.pick(id); });
    host.addEventListener("focusout", () => look(null));
    host.addEventListener("keydown", (e) => {
      if (!S.geo) return;
      const order = S.geo.spots.slice().sort((a, b) => a.x - b.x || a.y - b.y || (a.id < b.id ? -1 : 1)), end = order.length - 1, i = order.findIndex((p) => p.id === (S.at || S.sel)), from = i < 0 ? 0 : i;
      const to = { ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1, PageUp: from + 10, PageDown: from - 10, Home: 0, End: end }[e.key];
      if (to !== undefined) { e.preventDefault(); look(order[hold(to, 0, end)].id); return; }
      if (e.key === "Escape" && S.at) { e.stopPropagation(); look(null); return; }
      if ((e.key === "Enter" || e.key === " ") && (S.at || S.sel) && o.pick) { e.preventDefault(); o.pick(S.at || S.sel); }
    });

    return Object.freeze({
      set(d) { S.d = d; if (own) own.set(paint); else own = stage(host, paint); if (!d) host.replaceChildren(); },
      select(id) { if (S.sel === id) return; S.sel = id; mark(); },
      look,
      get geo() { return S.geo; },
      get at() { return S.at; },
    });
  }

  function strikes(mapHost, railHost, o) {
    const S = { d: null, rows: [], at: null, m: null, r: null };
    let own = null, side = null, overM = null, overR = null;
    const TOP = 4, FOOT = 22, GUT = 46;
    const band = (H) => ({ rh: (H - TOP - FOOT) / Math.max(1, S.rows.length) });
    const every = (rh) => Math.max(1, Math.ceil(13 / rh));

    function labels(svg, rh) {
      S.rows.forEach((k, i) => { if (i % every(rh) === 0 || k === S.d.center) s("text", { class: k === S.d.center ? "lx-tx-1" : "lx-tx-3", x: GUT - 8, y: f1(TOP + (i + 0.5) * rh + 4), "text-anchor": "end", text: F.strike(k) }, svg); });
    }

    function paintMap(el, W, H) {
      S.m = null;
      const map = S.d && S.d.map;
      if (!map) return;
      const { rh } = band(H), n = map.buckets.length, cw = (W - GUT) / n, svg = svgIn(el, W, H, ""), at = new Map(map.strikes.map((k, i) => [k, i]));
      let cap = 1;
      map.cells.forEach((line, i) => line.forEach((v, j) => { if (known(v) && map.decided[i][j]) cap = Math.max(cap, Math.abs(v)); }));
      const end = H - FOOT;
      map.buckets.forEach((ms, j) => {
        if (new Date(ms).getUTCMinutes()) return;
        const x = Math.round(GUT + j * cw) + 0.5;
        s("path", { class: "lx-hair", d: `M${x} ${TOP}V${end}` }, svg);
        if (x + 16 < W && (cw * 4 >= 40 || new Date(ms).getUTCHours() % 2 === 0)) s("text", { class: "lx-tx-3", x, y: H - 6, "text-anchor": "middle", text: F.time(ms, false) }, svg);
      });
      labels(svg, rh);
      const cells = s("g", { class: "fl-cells" }, svg);
      S.rows.forEach((k, r) => {
        const i = at.get(k);
        if (i === undefined) return;
        map.cells[i].forEach((v, j) => {
          if (!known(v) || v === 0) return;
          const x = GUT + j * cw, y = TOP + r * rh;
          if (map.decided[i][j] !== true) { s("rect", { class: "und", x: f1(x + cw / 2 - 1.2), y: f1(y + rh / 2 - 1.2), width: 2.4, height: 2.4 }, cells); return; }
          s("rect", { x: f1(x + 0.75), y: f1(y + 0.75), width: f1(Math.max(1, cw - 1.5)), height: f1(Math.max(1, rh - 1.5)), rx: 2, fill: hue(toneOf(v)), "fill-opacity": f3(inkOf(v, cap)) }, cells);
        });
      });
      const stop = map.buckets[n - 1] + 15 * MINUTE;
      if (known(S.d.asOf) && S.d.asOf < stop && S.d.asOf > map.buckets[0]) {
        const x = Math.round(GUT + ((S.d.asOf - map.buckets[0]) / (stop - map.buckets[0])) * (W - GUT)) + 0.5;
        s("path", { class: "lx-rule-r", d: `M${x} ${TOP}V${end}` }, svg);
      }
      overM = s("g", null, svg);
      S.m = { rh, cw, n, at, W, H };
      mark();
    }

    function paintRail(el, W, H) {
      S.r = null;
      const rail = S.d && S.d.rail;
      if (!rail) return;
      const { rh } = band(H), bare = !S.d.map || el.getBoundingClientRect().top >= mapHost.getBoundingClientRect().bottom, left = bare ? GUT : 4, svg = svgIn(el, W, H, ""), by = new Map(rail.strikes.map((q) => [q.k, q]));
      if (bare) labels(svg, rh);
      let max = 1;
      for (const q of rail.strikes) if (q.net !== null) max = Math.max(max, Math.abs(q.lo), Math.abs(q.hi));
      const mid = left + (W - left) / 2, span = Math.max(8, (W - left) / 2 - 58), at = (v) => mid + (v / max) * span, end = H - FOOT;
      s("path", { class: "lx-rule-l", d: `M${Math.round(mid) + 0.5} ${TOP}V${end}` }, svg);
      s("text", { class: "lx-tx-3", x: f1(mid), y: H - 6, "text-anchor": "middle", text: o.words.rail }, svg);
      S.rows.forEach((k, r) => {
        const q = by.get(k), cy = TOP + (r + 0.5) * rh;
        if (!q) return;
        const dir = q.net === null ? "none" : !q.decided ? "und" : q.net > 0 ? "up" : q.net < 0 ? "down" : "flat", g = s("g", { class: "fl-rail", "data-k": String(k), "data-dir": dir }, svg);
        if (q.net === null) { s("text", { class: "lx-tx-3", x: f1(mid + 5), y: f1(cy + 4), text: UI.DASH }, g); return; }
        s("path", { class: "rng", d: `M${f1(at(q.lo))} ${f1(cy)}H${f1(at(q.hi))}` }, g);
        if (dir === "up" || dir === "down") beam(g, `M${f1(mid)} ${f1(cy)}H${f1(at(q.net))}`, { tone: dir, w: Math.min(4, Math.max(1.6, rh * 0.24)), k: Math.abs(q.net) / max, cap: "butt" });
        else s("path", { class: "und", d: `M${f1(mid)} ${f1(cy)}H${f1(at(q.net))}` }, g);
        if (rh < 11) return;
        const right = q.net >= 0, edge = right ? at(q.hi) + 9 : at(q.lo) - 9;
        if (dir === "und") s("path", { class: "pt hol", d: `M${f1(edge)} ${f1(cy - 4)}l4 4l-4 4l-4 -4z` }, g);
        else if (dir !== "flat") s("path", { class: "pt " + (dir === "up" ? "up" : "dn"), d: triangle(edge, cy, 4, dir === "up" ? 1 : -1), fill: hot(dir) }, g);
        s("text", { class: dir === "und" ? "lx-tx-3" : "lx-tx-1", x: f1(right ? edge + 8 : edge - 8), y: f1(cy + 4), "text-anchor": right ? "start" : "end", text: F.num(q.net, true) }, g);
      });
      overR = s("g", null, svg);
      S.r = { rh, left, W, H, by };
      mark();
    }

    function mark() {
      const a = S.at;
      if (overM) overM.replaceChildren();
      if (overR) overR.replaceChildren();
      if (!a) return;
      const y = (rh) => TOP + a.r * rh;
      if (S.m && overM) {
        s("rect", { x: GUT, y: f1(y(S.m.rh)), width: f1(S.m.W - GUT), height: f1(S.m.rh), fill: hue("white"), "fill-opacity": 0.05 }, overM);
        if (a.j !== undefined) s("rect", { x: f1(GUT + a.j * S.m.cw), y: f1(y(S.m.rh)), width: f1(S.m.cw), height: f1(S.m.rh), rx: 2, fill: "none", stroke: hue("white"), "stroke-width": 1.2 }, overM);
      }
      if (S.r && overR) s("rect", { x: 0, y: f1(y(S.r.rh)), width: f1(S.r.W), height: f1(S.r.rh), fill: hue("white"), "fill-opacity": 0.05 }, overR);
    }

    function look(a) {
      const key = a ? a.r + ":" + a.j : "";
      if (key === S.key) return;
      S.key = key;
      S.at = a;
      mark();
      if (o.read) o.read(a ? { k: S.rows[a.r], j: a.j, i: S.m ? S.m.at.get(S.rows[a.r]) : undefined } : null);
    }

    mapHost.addEventListener("pointermove", (e) => {
      if (!S.m || e.pointerType === "touch") return;
      const b = mapHost.getBoundingClientRect(), x = e.clientX - b.left - GUT, y = e.clientY - b.top - TOP, r = Math.floor(y / S.m.rh), j = Math.floor(x / S.m.cw);
      look(r >= 0 && r < S.rows.length && j >= 0 && j < S.m.n ? { r, j } : null);
    });
    mapHost.addEventListener("click", (e) => {
      if (!S.m) return;
      const b = mapHost.getBoundingClientRect(), r = Math.floor((e.clientY - b.top - TOP) / S.m.rh), j = Math.floor((e.clientX - b.left - GUT) / S.m.cw);
      if (r >= 0 && r < S.rows.length && j >= 0 && j < S.m.n) look({ r, j });
    });
    railHost.addEventListener("pointermove", (e) => {
      if (!S.r || e.pointerType === "touch") return;
      const r = Math.floor((e.clientY - railHost.getBoundingClientRect().top - TOP) / S.r.rh);
      look(r >= 0 && r < S.rows.length ? { r } : null);
    });
    for (const el of [mapHost, railHost]) el.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") look(null); });
    mapHost.addEventListener("focusout", () => look(null));
    mapHost.addEventListener("keydown", (e) => {
      if (!S.m) return;
      if (e.key === "Escape" && S.at) { e.stopPropagation(); look(null); return; }
      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -99], End: [0, 99] }[e.key];
      if (!step) return;
      e.preventDefault();
      const a = S.at || { r: Math.max(0, S.rows.indexOf(S.d.center)), j: S.m.n - 1 };
      look({ r: hold(a.r + step[0], 0, S.rows.length - 1), j: hold((a.j === undefined ? S.m.n - 1 : a.j) + step[1], 0, S.m.n - 1) });
    });

    return Object.freeze({
      set(d) {
        S.d = d;
        S.rows = rowsOf(d.map, d.rail);
        if (d.map) { if (own) own.set(paintMap); else own = stage(mapHost, paintMap); }
        if (d.rail) { if (side) side.set(paintRail); else side = stage(railHost, paintRail); }
      },
      get rows() { return S.rows; },
    });
  }

  function flow(host, d) {
    return stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, d.label), t0 = d.t[0], t1 = d.t[d.t.length - 1], x0 = 2, x1 = W - 38, y0 = 10, y1 = H - 40, mid = Math.round((y0 + y1) / 2) + 0.5;
      const X = (t) => x0 + ((t - t0) / Math.max(1, t1 - t0)) * (x1 - x0), Y = (v) => y1 - ((v + 1) / 2) * (y1 - y0);
      s("path", { class: "lx-rule-l", d: `M${x0} ${mid}H${x1}` }, svg);
      const ends = [];
      d.lines.forEach((q, n) => {
        if (!q.v) { s("text", { class: "lx-tx-3", x: x0, y: y0 + 12 + n * 16, text: q.none }, svg); return; }
        const pts = q.v.map((v, i) => (known(v) ? [X(d.t[i]), Y(v)] : null)), path = L.runs(pts).map(L.pathOf).join("");
        const p = beam(svg, path, { tone: q.tone, w: 1.4, k: n ? 0.2 : 0.55, dash: q.dash || null });
        p.setAttribute("class", "ln " + (n ? "b" : "a"));
        const e = pts.filter(Boolean).pop();
        if (e) ends.push({ y: e[1], text: q.name, tone: q.tone });
      });
      ends.sort((a, b) => a.y - b.y).forEach((e, i) => { const y = i && e.y - ends[i - 1].at < 13 ? ends[i - 1].at + 13 : hold(e.y + 4, y0 + 8, y1); e.at = y; s("text", { class: e.tone === "ice" ? "lx-tx-2 fl-end" : "lx-tx-1 fl-end", x: x1 + 7, y: f1(y), text: e.text }, svg); });
      const inner = timeTicks(t0, t1, x1 - x0).filter((t) => X(t) > x0 + 44 && X(t) < x1 - 38);
      s("text", { class: "lx-tx-3 tick", x: f1(X(t0)), y: H - 24, "data-t": String(t0), text: F.time(t0, false) }, svg);
      for (const t of inner) s("text", { class: "lx-tx-3 tick", x: f1(X(t)), y: H - 24, "text-anchor": "middle", "data-t": String(t), text: F.time(t, false) }, svg);
      s("text", { class: "lx-tx-3 tick", x: W, y: H - 24, "text-anchor": "end", "data-t": String(t1), text: F.time(t1) }, svg);
      for (const q of d.signs || []) {
        const x = X(hold(q.t + 15 * MINUTE, t0, t1));
        if (q.delta) s("path", { class: "pt " + (toneOf(q.delta) === "up" ? "up" : "dn"), d: triangle(x, H - 10, 4, q.delta), fill: hue(toneOf(q.delta)), "data-t": String(q.t) }, svg);
        else s("rect", { class: "pt fl", x: f1(x - 4), y: H - 11, width: 8, height: 2, fill: hue("flat"), "data-t": String(q.t) }, svg);
      }
    });
  }

  function ladder(host, d) {
    return stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, d.label), bins = d.bins.slice().reverse(), top = 22, foot = 4, hi = bins[0].lo, count = Math.round((hi - bins[bins.length - 1].lo) / d.w) + 1, rh = (H - top - foot) / count, mid = W * 0.46, gut = 29, slot = (lo) => Math.round((hi - lo) / d.w);
      const maxO = Math.max(1, ...bins.map((b) => (b.call || 0) + (b.put || 0))), maxS = Math.max(1, ...bins.map((b) => (b.lit || 0) + (b.off || 0))), wo = mid - gut, ws = W - mid - gut;
      const word = (x, anchor, list) => { const t = s("text", { x: f1(x), y: 11, "text-anchor": anchor }, svg); list.forEach((q, i) => s("tspan", { class: q[1] ? "lx-tx-1" : "lx-tx-3", dx: i ? 8 : 0, text: q[0] }, t)); };
      word(wo, "end", [[d.words.puts, 0], [d.words.calls, 1]]);
      word(mid + gut, "start", [[d.words.lit, 1], [d.words.off, 0]]);
      const step = [1, 2, 4, 5, 10, 20, 40, 50, 100].find((n) => n * rh >= 13) || 200;
      for (let i = 0; i < count; i++) if (Math.round((hi - i * d.w) / d.w) % step === 0) s("text", { class: "lx-tx-3", x: f1(mid), y: f1(top + (i + 0.5) * rh + 4), "text-anchor": "middle", text: F.px((hi - i * d.w) / 100, d.dp) }, svg);
      bins.forEach((b) => {
        const y = top + slot(b.lo) * rh, hh = Math.max(1, rh - 1.5), row = s("g", { class: "fl-bin", "data-lo": String(b.lo) }, svg);
        const bar = (x, w, tone, a, cls) => { if (w > 0) s("rect", { class: "bar " + cls, x: f1(x), y: f1(y), width: f1(Math.max(0.5, w)), height: f1(hh), fill: hue(tone), "fill-opacity": a }, row); };
        if (b.call === null && b.put === null) s("path", { class: "void", d: `M0 ${f1(y + hh / 2)}H${f1(wo)}` }, row);
        else { const c = ((b.call || 0) / maxO) * wo, p = ((b.put || 0) / maxO) * wo; bar(wo - c, c, "white", 0.8, "calls"); bar(wo - c - p, p, "white", 0.28, "puts"); }
        if (b.lit === null && b.off === null) s("path", { class: "void", d: `M${f1(mid + gut)} ${f1(y + hh / 2)}H${f1(W)}` }, row);
        else { const l = ((b.lit || 0) / maxS) * ws, q = ((b.off || 0) / maxS) * ws; bar(mid + gut, l, "ice", 0.85, "lit"); bar(mid + gut + l, q, "ice", 0.3, "off"); }
      });
      if (known(d.spot)) { const y = top + ((hi + d.w) / 100 - d.spot) / (d.w / 100) * rh; if (y >= top && y <= H - foot) beam(svg, `M0 ${f1(y)}H${W}`, { tone: "white", w: 1, k: 0.4 }); }
    });
  }

  function halves(host, bars, key, label) {
    return stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, label), v = bars.map((b) => b[key]), max = Math.max(0, ...v.filter(known).map(Math.abs)), mid = Math.round((H - 18) / 2) + 0.5, cw = W / Math.max(1, bars.length);
      s("path", { class: "lx-rule-l", d: `M0 ${mid}H${W}` }, svg);
      v.forEach((q, i) => {
        const x = (i + 0.5) * cw;
        if (known(q) && q !== 0 && max > 0) beam(svg, `M${f1(x)} ${mid}V${f1(mid - (q / max) * (mid - 4))}`, { tone: "white", w: Math.min(3, cw * 0.3), k: Math.abs(q) / max, cap: "butt" });
        if (known(bars[i].t) && new Date(bars[i].t).getUTCMinutes() === 0 && (cw >= 26 || i % 4 === 1)) s("text", { class: "lx-tx-3", x: f1(i * cw), y: H - 3, "text-anchor": i ? "middle" : "start", text: F.time(bars[i].t, false) }, svg);
      });
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { labScene: Object.freeze({ cloud, strikes, flow, ladder, halves, ...pure }) }));
})();
