(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.lux || UI.marketArt) return;
  const { s, isNum, F } = UI, LX = UI.lux, { f1, clamp, beam, point, pathOf, smooth, clip, fade, nextId } = LX;

  const PEN = document.createElement("canvas").getContext("2d"), WIDE = new Map();
  let face = null;
  function wide(text) {
    if (!WIDE.has(text)) {
      if (face === null) face = "500 11px " + (getComputedStyle(document.body).getPropertyValue("font-family") || "sans-serif");
      PEN.font = face;
      WIDE.set(text, Math.ceil(PEN.measureText(text).width) + 1);
    }
    return WIDE.get(text);
  }

  const toneOf = (v) => (v > 0 ? "up" : v < 0 ? "down" : "flat");
  const inkOf = (tone) => (tone === "up" ? "lx-tx-up" : tone === "down" ? "lx-tx-down" : tone === "dim" ? "lx-tx-3" : "lx-tx-1");
  const last = (a) => a[a.length - 1];
  const nearest = (list, v, of) => list.reduce((a, b, i) => (Math.abs(of(b) - v) < Math.abs(of(list[a]) - v) ? i : a), 0);

  const SIDES = Object.freeze({
    r: (x, y, w, q) => [x + q, y + 4, x + q, x + q + w], l: (x, y, w, q) => [x - q, y + 4, x - q - w, x - q, "end"],
    u: (x, y, w, q) => [x, y - q, x - w / 2, x + w / 2, "middle"], d: (x, y, w, q) => [x, y + q + 8, x - w / 2, x + w / 2, "middle"],
    ur: (x, y, w, q) => [x, y - q, x, x + w], ul: (x, y, w, q) => [x, y - q, x - w, x, "end"],
    dr: (x, y, w, q) => [x, y + q + 8, x, x + w], dl: (x, y, w, q) => [x, y + q + 8, x - w, x, "end"],
  });

  function ground(svg, W, H, facts, cited, slot) {
    const held = [], marks = [], course = [];
    const clear = ([x0, y0, x1, y1]) => !course.some((p, i) => {
      const o = course[i - 1], a = o ? Math.max(x0 + 1, o[0]) : 0, b = o ? Math.min(x1 - 1, p[0]) : -1;
      if (a >= b) return false;
      const at = (x) => o[1] + ((x - o[0]) / (p[0] - o[0] || 1)) * (p[1] - o[1]), u = at(a), v = at(b);
      return Math.max(u, v) > y0 + 1.5 && Math.min(u, v) < y1 - 1.5;
    });
    const free = (b) => b[0] >= -0.5 && b[1] >= -0.5 && b[2] <= W + 0.5 && b[3] <= H + 0.5 && !held.some((q) => b[0] < q[2] + 4 && b[2] > q[0] - 4 && b[1] < q[3] + 1 && b[3] > q[1] - 1);
    const c = {
      svg, W, H, slot, held, marks, course,
      v: (id) => (facts[id] ? isNum(facts[id].v) : null),
      word: (id) => (facts[id] && typeof facts[id].v === "string" ? facts[id].v : null),
      said: (id) => (facts[id] ? facts[id].display : null),
      name: (id) => (facts[id] ? facts[id].label.split(",")[0] : ""),
      has: (...ids) => ids.some((id) => cited.has(id)),
      mark(ids, x, y) {
        const own = ids.filter((id) => cited.has(id));
        const g = s("g", { class: "mr-m", "data-f": own.join(" ") }, svg);
        if (own.length) marks.push({ ids: own, x, y });
        return g;
      },
      keep(x0, y0, x1, y1) { held.push([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]); },
      tag(g, text, x, y, sides, tone = "white", gap = 7, beside = 0) {
        if (!text) return false;
        const w = wide(text);
        for (const side of course.length ? new Set([...sides, ...Object.keys(SIDES)]) : sides) {
          let [tx, ty, x0, x1, anchor] = SIDES[side](side.length < 2 ? x : side[1] === "r" ? x + beside : x - beside, y, w, gap);
          if (side === "u" || side === "d") { const off = x0 < 0 ? -x0 : x1 > W ? W - x1 : 0; tx += off; x0 += off; x1 += off; }
          if (!free([x0, ty - 9, x1, ty + 2]) || !clear([x0, ty - 9, x1, ty + 2])) continue;
          held.push([x0, ty - 9, x1, ty + 2]);
          s("text", { class: inkOf(tone), x: f1(tx), y: f1(ty), "text-anchor": anchor || null, text }, g);
          return true;
        }
        return false;
      },
      note(text, x, y, anchor) {
        const w = wide(text), x0 = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
        if (!free([x0, y - 9, x0 + w, y + 2])) return false;
        held.push([x0, y - 9, x0 + w, y + 2]);
        s("text", { class: "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || null, text }, svg);
        return true;
      },
      line(d, cls = "lx-hair", g = svg) { return s("path", { class: cls, d }, g); },
      span(x, y0, y1, g) {
        c.keep(x, y0, x, y1);
        return c.line("M" + f1(x) + " " + f1(y0) + "V" + f1(y1), "mr-span", g);
      },
    };
    return c;
  }

  function spread(ys, gap, lo, hi) {
    const at = ys.map((y, i) => [clamp(y, lo, hi), i]).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < at.length; i++) at[i][0] = Math.max(at[i][0], at[i - 1][0] + gap);
    const over = at.length ? last(at)[0] - hi : 0;
    if (over > 0) { last(at)[0] = hi; for (let i = at.length - 2; i >= 0; i--) at[i][0] = Math.min(at[i][0], at[i + 1][0] - gap); }
    const out = [];
    for (const [y, i] of at) out[i] = y;
    return out;
  }

  function year(c, values, o) {
    const { svg, W, H } = c, n = values.length, tags = o.tags.filter((t) => t.v !== null && t.text), foot = o.foot ? 15 : 0;
    const gut = Math.max(34, ...tags.map((t) => wide(t.text) + 9)), wall = W - gut, all = [0, ...values, ...tags.map((t) => t.v), ...(o.usual ? [o.usual, -o.usual] : [])];
    const hi = Math.max(...all), lo = Math.min(...all), pad = 4, X = (i) => (wall * (i + 0.5)) / n, Y = (v) => pad + ((hi - v) / (hi - lo || 1)) * (H - foot - 2 * pad), zero = Y(0), w = clamp((wall / n) * 0.62, 0.7, 4);
    if (o.usual) s("rect", { class: "mr-band", x: 0, y: f1(Y(o.usual)), width: f1(wall), height: f1(Y(-o.usual) - Y(o.usual)) }, svg);
    c.line("M0 " + f1(zero) + "H" + f1(wall));
    for (const way of [1, -1]) s("path", { class: "mr-rest", stroke: LX.hue(toneOf(way)), "stroke-width": f1(w), d: values.slice(0, n - 1).map((v, i) => (v * way > 0 ? "M" + f1(X(i)) + " " + f1(zero) + "V" + f1(Y(v)) : "")).join("") }, svg);
    const at = spread(tags.map((t) => Y(t.v)), 13, 6, H - foot - 6);
    tags.forEach((t, i) => {
      const y = Y(t.v), g = c.mark(t.ids, X(n - 1), y);
      if (t.lead) {
        beam(g, "M" + f1(X(n - 1)) + " " + f1(zero) + "V" + f1(y), { tone: t.tone, w: Math.max(2, w), k: t.k, cap: "butt" });
        point(g, X(n - 1), y, { tone: t.tone, r: 2.2, k: t.k });
      } else c.line("M" + f1(X(n - 1) + 3) + " " + f1(y) + "H" + f1(wall + 5), "mr-tick", g);
      c.held.push([wall + 6, at[i] - 6, W, at[i] + 6]);
      s("text", { class: inkOf(t.tone), x: f1(wall + 9), y: f1(at[i] + 4), text: t.text }, g);
    });
    return { X, Y, zero, wall, n };
  }

  function earlier(values, now) {
    for (let i = values.length - 2; i >= 0; i--) if (now > 0 ? values[i] >= now : values[i] <= now) return i;
    return -1;
  }

  const P = {};

  P.index = (c, art) => {
    const bp = art.index.bp, day = c.v("index.day"), times = c.v("index.times"), now = day === null ? last(bp) : 1e4 * day, usual = times > 0 ? Math.abs(1e4 * Math.log(1 + now / 1e4)) / times : null, pair = c.has("index.sizeGap", "index.sizeTimes"), fund = (key, name) => {
      const day = c.v("index." + key + "Day"), ids = ["index." + key + "Day", "index." + key + "Times"], one = c.has(ids[0]) || pair;
      return !c.has(...ids) && !pair ? null : { ids: [...ids, "index.sizeGap", "index.sizeTimes"], v: day === null ? null : 1e4 * day, text: name + " " + (one || !c.said(ids[1]) ? c.said(ids[0]) : c.said(ids[1])) };
    };
    const t = year(c, [...bp.slice(0, -1), now], { usual, tags: [
      { ids: ["index.day"], v: now, text: art.index.label + (c.said("index.day") ? " " + c.said("index.day") : ""), tone: toneOf(now), lead: true, k: clamp((times ?? 1) / 3, 0.3, 1) },
      fund("spy", "SPY"), fund("small", "IWM"),
    ].filter(Boolean) });
    if (c.has("index.times") && usual) {
      const g = c.mark(["index.times"], t.wall / 2, t.Y(usual));
      c.line("M0 " + f1(t.Y(usual)) + "H" + f1(t.wall) + "M0 " + f1(t.Y(-usual)) + "H" + f1(t.wall), "lx-ref", g);
      c.tag(g, c.said("index.times") + " a usual day", 2, t.Y(usual), ["ur", "dr"]);
    }
    if (c.has("index.since")) since(c, t, bp, now, "index.since");
  };

  function since(c, t, values, now, id) {
    const i = earlier(values, now);
    if (i < 0) return;
    const x = t.X(i), y = t.Y(values[i]), g = c.mark([id], x, y);
    beam(g, "M" + f1(x) + " " + f1(t.zero) + "V" + f1(y), { tone: "white", w: 1.6, k: 0.4, cap: "butt" });
  }

  P.tide = (c, art) => {
    const m = art.tide.year, net = c.v("tide.net"), now = net === null ? last(m) : net / 1e6, share = c.v("tide.year"), agree = c.has("tide.agree") ? c.v("tide.agree") : null;
    const t = year(c, [...m.slice(0, -1), now], { foot: agree !== null, tags: [{ ids: ["tide.net"], v: now, text: c.said("tide.net") || " ", tone: toneOf(now), lead: true, k: share === null ? 0.6 : clamp(2 * Math.abs(share - 0.5), 0.3, 1) }] });
    if (c.has("tide.year")) {
      const g = c.mark(["tide.year"], t.wall / 3, t.Y(now));
      c.line("M0 " + f1(t.Y(now)) + "H" + f1(t.wall), "lx-ref", g);
      c.tag(g, c.said("tide.year"), 2, t.Y(now), share < 0.5 ? ["dr", "ur"] : ["ur", "dr"]);
    }
    if (c.has("tide.since")) since(c, t, m, now, "tide.since");
    if (agree !== null) portion(c, ["tide.agree"], agree, c.said("tide.agree") + " same sign", c.H - 5, 0, t.wall);
  };

  function portion(c, ids, share, text, y, x0, x1) {
    const g = c.mark(ids, x0 + (share * (x1 - x0)) / 2, y);
    c.line("M" + f1(x0) + " " + f1(y) + "H" + f1(x1), "mr-track", g);
    beam(g, "M" + f1(x0) + " " + f1(y) + "H" + f1(x0 + share * (x1 - x0)), { tone: "white", w: 1.6, k: 0.25, cap: "butt" });
    const w = wide(text), at = x0 + share * (x1 - x0) + 6;
    s("text", { class: "lx-tx-1", x: f1(Math.min(at, c.W - w)), y: f1(y + 4), text }, g);
  }

  function yearOf(c, id, rungs, v, text) {
    if (!Array.isArray(rungs) || rungs.length < 3 || v === null) { portion(c, [id], c.v(id), text, c.H - 6, 0, c.W * 0.5); return; }
    const y = c.H - 6, end = c.W * 0.5, lo = Math.min(rungs[0], v), hi = Math.max(last(rungs), v), X = (q) => 1 + ((q - lo) / (hi - lo || 1)) * (end - 2), g = c.mark([id], X(v), y);
    c.line(rungs.map((q) => "M" + f1(X(q)) + " " + f1(y - 3.5) + "v7").join(""), "mr-year", g);
    beam(g, "M" + f1(X(v)) + " " + f1(y - 5) + "v10", { tone: "white", w: 2, k: 1, cap: "butt" });
    s("text", { class: "lx-tx-1", x: f1(end + 9), y: f1(y + 4), text }, g);
  }

  P.path = (c, art) => {
    const { svg, W, H, slot } = c, pts = art.tide.path, net = c.v("tide.net"), end = net === null ? last(pts)[1] : net / 1e6, low = c.has("tide.low", "tide.lowAt", "tide.range", "tide.run", "tide.runTimes") ? c.v("tide.low") : null, high = c.has("tide.high", "tide.highAt", "tide.range", "tide.run", "tide.runTimes") ? c.v("tide.high") : null;
    const all = [0, end, ...pts.map((p) => p[1]), ...[low, high].filter((v) => v !== null).map((v) => v / 1e6)], hi = Math.max(...all), lo = Math.min(...all), most = Math.max(last(pts)[0], slot === "mid" ? 390 : 1);
    const text = c.said("tide.net"), gut = text ? wide(text) + 11 : 8, top = high === null ? 6 : 17, foot = low === null ? 6 : 18;
    const X = (m) => (m / most) * (W - gut), Y = (v) => top + ((hi - v) / (hi - lo || 1)) * (H - top - foot), zero = Y(0), line = pts.map((p, i) => [X(p[0]), Y(i === pts.length - 1 ? end : p[1])]), d = smooth(line);
    c.line("M0 " + f1(zero) + "H" + f1(W - gut));
    for (const [tone, a, b] of [["up", 0, zero], ["down", zero, H]]) {
      const box = clip(svg, 0, a, W, b - a);
      s("path", { d: d + "V" + f1(zero) + "H0Z", fill: fade(svg, tone, tone === "up" ? 0.2 : 0.02, tone === "up" ? 0.02 : 0.2, nextId("a")), "clip-path": box }, svg);
      beam(svg, d, { tone, w: 1.4, k: 0.35, clip: box });
    }
    const e = last(line), g = c.mark(["tide.net", "tide.year"], e[0], e[1]);
    point(g, e[0], e[1], { tone: toneOf(end), r: 2.4, k: 0.9 });
    if (text) c.tag(g, text, e[0], e[1], ["r", "dl", "ul", "l"], toneOf(end));
    for (const [ids, v, at, sides] of [[["tide.high", "tide.highAt"], high, "tide.highAt", ["u", "ur", "ul"]], [["tide.low", "tide.lowAt"], low, "tide.lowAt", ["d", "dr", "dl"]]]) {
      if (v === null) continue;
      const i = nearest(pts, v / 1e6, (p) => p[1]), x = X(pts[i][0]), y = Y(v / 1e6), g = c.mark(ids, x, y);
      point(g, x, y, { tone: "white", r: 1.9, k: 0.6 });
      const own = v / 1e6 === end && x > W - gut - 16 ? "" : c.said(ids[0]) || "", time = (c.said(at) || "").replace(" TRT", "");
      c.tag(g, own + (own && time ? " \u00b7 " : "") + time, x, y, own ? [...sides, "r", "l"] : ["ul", "dl", "u", "d"]);
    }
    if (c.has("tide.range", "tide.run", "tide.runTimes")) {
      const far = (c.v("tide.range") ?? 0) < 0.5 ? hi : lo, r = c.mark(["tide.range", "tide.run", "tide.runTimes"], e[0], Y((far + end) / 2));
      c.span(e[0], Y(far), e[1], r);
    }
  };

  function curve(c, pts, o) {
    const { svg, W } = c, H = c.H - (o.foot || 0), n = pts.length, edge = Math.max(1, Math.round(0.05 * (n - 1))), hi = Math.max(0, pts[n - 1 - edge], ...o.see), lo = Math.min(0, pts[edge], ...o.see);
    const zero = clamp(3 + (hi / (hi - lo || 1)) * (H - 6), 17, H - 18), unit = Math.min(hi > 0 ? (zero - 3) / hi : Infinity, lo < 0 ? (H - 3 - zero) / -lo : Infinity), X = (q) => q * W, Y = (v) => zero - v * (Number.isFinite(unit) ? unit : 1), line = pts.map((v, i) => [X(i / (n - 1)), Y(v)]), d = smooth(line);
    c.course.push(...line);
    for (const [tone, a, b] of [[o.tones[0], 0, zero], [o.tones[1], zero, H]]) {
      const box = clip(svg, 0, a, W, b - a), over = a === 0;
      s("path", { d: d + "V" + f1(zero) + "H0Z", fill: fade(svg, tone, over ? 0.26 : 0.02, over ? 0.02 : 0.26, nextId("a")), "clip-path": box }, svg);
      beam(svg, d, { tone, w: 1.4, k: 0.3, clip: box });
    }
    c.line("M0 " + f1(zero) + "H" + W);
    c.keep(0, zero, W, zero);
    const at = (v) => { let i = 0; while (i < n - 2 && pts[i + 1] < v) i++; return clamp((i + (pts[i + 1] === pts[i] ? 0 : (v - pts[i]) / (pts[i + 1] - pts[i]))) / (n - 1), 0, 1); };
    const side = (ids, share, right, text) => {
      const x0 = right ? X(1 - share) : 0, x1 = right ? W : X(share), g = c.mark(ids, (x0 + x1) / 2, zero);
      beam(g, "M" + f1(x0) + " " + f1(zero) + "H" + f1(x1), { tone: o.tones[right ? 0 : 1], w: 2, k: clamp(2 * Math.abs(share - 0.5), 0.25, 1), cap: "butt" });
      c.tag(g, text, (x0 + x1) / 2, zero, right ? ["d", "u"] : ["u", "d"]);
    };
    const along = (q) => { const i = Math.min(n - 2, Math.floor(clamp(q, 0, 1) * (n - 1))), k = clamp(q, 0, 1) * (n - 1) - i; return Y(pts[i] + k * (pts[i + 1] - pts[i])); };
    return { X, Y, zero, at, side, line: along };
  }

  P.breadth = (c, art) => {
    const a = art.breadth, own = [["breadth.equal", "average "], ["breadth.cap", "by value "], ["index.day", c.name("index.day") + " "]].filter(([id]) => c.has(id) || (id !== "index.day" && c.has("breadth.gap"))).map(([id, word]) => [id, c.v(id), word]).filter((r) => r[1] !== null), see = own.map((r) => 1e4 * r[1]), foot = c.has("breadth.wider") ? 17 : 0;
    const t = curve(c, a.bp, { tones: ["up", "down"], see, foot });
    const left = own.length > 0 && own.every((r) => r[1] >= 0), room = Math.max(0, ...own.map((r) => wide(r[2] + c.said(r[0])))) + 8, tip = t.line(left ? room / c.W : 1 - room / c.W), lo = left ? 6 : Math.max(t.zero + 8, tip + 8), hi = left ? Math.min(t.zero - 8, tip - 8) : c.H - foot - 6, most = Math.max(0, 1 + Math.floor((hi - lo) / 13)), ys = spread(own.slice(0, most).map((r) => t.Y(1e4 * r[1])), 13, lo, hi);
    own.forEach(([id, v, word], i) => {
      const x = t.X(t.at(1e4 * v)), y = t.Y(1e4 * v), g = c.mark(id === "index.day" ? [id] : [id, "breadth.gap"], x, y), text = word + c.said(id), w = wide(text), x0 = left ? 2 : c.W - 2 - w;
      if (i < most && (left ? x - w > 14 : x0 - x > 8)) c.line(left ? "M" + f1(w + 6) + " " + f1(ys[i]) + "L" + f1(x) + " " + f1(y) : "M" + f1(x) + " " + f1(y) + "L" + f1(x0 - 4) + " " + f1(ys[i]), "mr-lead", g);
      point(g, x, y, { tone: "white", r: 2.1, k: 0.7 });
      if (i >= most) return;
      c.held.push([x0, ys[i] - 6, x0 + w, ys[i] + 6]);
      s("text", { class: "lx-tx-1", x: f1(x0), y: f1(ys[i] + 4), text }, g);
    });
    if (c.has("breadth.up")) t.side(["breadth.up", "breadth.since"], c.v("breadth.up"), true, c.said("breadth.up") + " rose");
    if (c.has("breadth.down")) t.side(["breadth.down", "breadth.since"], c.v("breadth.down"), false, c.said("breadth.down") + " fell");
    if (foot) yearOf(c, "breadth.wider", a.year, 1000 * a.up, "wider than " + c.said("breadth.wider") + " of days");
  };

  P.iv = (c, art) => {
    const a = art.iv, mid = c.has("vol.median") ? c.v("vol.median") : null, usual = c.has("vol.usual") ? c.v("vol.usual") : null, t = curve(c, a.pts, { tones: ["ice", "flat"], see: [mid, usual].filter((v) => v !== null).map((v) => 10 * v) });
    if (c.has("vol.up")) t.side(["vol.up"], c.v("vol.up"), true, c.said("vol.up") + " rose");
    if (c.has("vol.down")) t.side(["vol.down"], c.v("vol.down"), false, c.said("vol.down") + " fell");
    const x = t.X(0.5), at = mid ?? usual;
    if (usual !== null) c.line("M" + f1(x - 13) + " " + f1(t.Y(10 * usual)) + "h26", "mr-tick", c.mark(["vol.usual"], x, t.Y(10 * usual)));
    if (mid !== null) {
      const g = c.mark(["vol.median"], x, t.Y(10 * mid));
      c.span(x, t.zero, t.Y(10 * mid), g);
      point(g, x, t.Y(10 * mid), { tone: "white", r: 2.2, k: 0.7 });
    }
    if (at !== null) c.tag(c.mark(["vol.median", "vol.usual"], x, t.Y(10 * at)), [mid === null ? "" : c.said("vol.median"), usual === null ? "" : "usual " + c.said("vol.usual").replace(mid === null ? "" : " points", "")].filter(Boolean).join(", "), x, t.Y(10 * at), at < 0 ? ["dr", "r", "d"] : ["ul", "l", "u"], "white", 7, 5);
  };

  function strip(c, y, h, rows, o) {
    const { svg, W } = c, sum = rows.reduce((n, r) => n + r.share, 0), most = Math.max(1, sum), end = (sum / most) * W, r = Math.min(3, h / 2);
    s("rect", { class: "mr-band", x: 0, y: f1(y), width: W, height: f1(h), rx: r }, svg);
    let x = 0;
    rows.forEach((q, i) => {
      const w = (q.share / most) * W, g = c.mark(q.ids, x + w / 2, y + h / 2), k = clamp(q.share / (rows[0].share || 1), 0.15, 1);
      s("rect", { class: "mr-cell", x: f1(x + 0.75), y: f1(y), width: f1(Math.max(0.5, w - 1.5)), height: f1(h), rx: r, fill: LX.hue(o.tone), "fill-opacity": 0.1 + 0.34 * k }, g);
      beam(g, "M" + f1(x + 1) + " " + f1(y + h - 0.6) + "H" + f1(x + Math.max(1.5, w - 1)), { tone: o.tone, w: 1.2, k: o.lit ? k : 0, cap: "butt" });
      if (o.names && h >= 12 && wide(q.t) + 6 <= w) s("text", { class: i ? "lx-tx-2" : "lx-tx-1", x: f1(x + w / 2), y: f1(y + h / 2 + 4), "text-anchor": "middle", text: q.t }, g);
      x += w;
    });
    const g = c.mark(o.ids, end, y + h / 2), w = wide(o.said), fits = beside(c, rows, o.said) && h >= 10;
    c.line("M" + f1(end) + " " + f1(y - 2) + "V" + f1(y + h + 2), "mr-tick", g);
    if (fits) s("text", { class: "lx-tx-1", x: f1(end + 8), y: f1(y + h / 2 + 4), text: o.said }, g);
    else s("text", { class: "lx-tx-1", x: f1(Math.max(end, w)), y: f1(y + h + 13), "text-anchor": "end", text: o.said }, g);
  }
  const beside = (c, rows, text) => { const sum = rows.reduce((n, r) => n + r.share, 0); return (sum / Math.max(1, sum)) * c.W + 8 + wide(text) <= c.W; };

  P.five = (c, art) => {
    const { way, rows, mid } = art.five, H = c.H, side = way > 0 ? "gain" : "loss", lead = c.v("breadth.leadShare"), alone = !c.has("breadth.five") && c.has("breadth.leadChance"), chance = alone ? c.v("breadth.leadChance") : c.v("breadth.fiveChance") ?? isNum(mid);
    const one = rows.slice(0, alone ? 1 : 5).map((r, i) => ({ t: r[0], share: i === 0 && lead !== null ? lead : r[1], ids: i === 0 ? ["breadth.lead", "breadth.leadShare", "breadth.leadDay"] : [] }));
    const upper = alone ? c.said("breadth.leadShare") + " of the " + side : (c.said("breadth.five") || F.pct(art.five.five, 0)) + " of the " + side, id = alone ? "breadth.leadChance" : "breadth.fiveChance";
    const two = chance === null ? rows.map((r) => ({ t: r[0], share: r[2], ids: [] })) : [{ t: "", share: chance, ids: [] }], lower = chance === null ? (c.said("breadth.fiveCap") || F.pct(art.five.cap, 0)) + " of the value" : (c.said(id) || F.pct(chance, 0)) + " by chance";
    const gap = beside(c, one, upper) ? 8 : 20, h = clamp((H - gap - 1) / 2, 10, 26), y = Math.max(0.5, (H - 2 * h - gap) / 2);
    strip(c, y, h, one, { tone: toneOf(way), names: true, lit: true, ids: alone ? ["breadth.leadShare"] : ["breadth.five", "breadth.fivePlace"], said: upper });
    strip(c, y + h + gap, h, two, { tone: "white", names: false, lit: false, ids: chance === null ? ["breadth.fiveCap"] : [id, "breadth.leadPlace"], said: lower });
  };

  P.flagged = (c, art) => {
    const bars = art.flagged.bars, day = c.has("flagged.sameDay") ? c.v("flagged.sameDay") : null, H = c.H, h = clamp(H - (day === null ? 18 : 34), 10, 26), y = Math.max(2, (H - h - (day === null ? 14 : 30)) / 2);
    const top = bars.slice(0, 5).map(([t, share], i) => ({ t, share, ids: i === 0 ? ["flagged.lead", "flagged.leadShare", "flagged.window", "flagged.windowShare"] : [] }));
    strip(c, y, h, top, { tone: "white", names: true, lit: true, ids: ["flagged.five", "flagged.total"], said: (c.said("flagged.five") || F.pct(art.flagged.five, 0)) + " in five names" });
    if (day !== null) portion(c, ["flagged.sameDay"], day, c.said("flagged.sameDay") + " expired that day", y + h + 24, 0, c.W * 0.6);
  };

  P.funds = (c, art) => {
    const { svg, W, H } = c, rows = art.funds.map(([t, at, sum]) => {
      const key = "funds." + t.toLowerCase(), ids = ["Sum", "Place", "To", "Day"].map((k) => key + k), place = c.v(ids[1]), usd = c.v(ids[0]);
      return { t, ids, on: c.has(...ids), p: place ?? (at === null ? null : at / 1000), tone: toneOf(usd ?? sum ?? 0), money: c.has(ids[0], ids[1], ids[2]) ? c.said(ids[0]) : c.has(ids[3]) ? c.said(ids[3]) : null, rank: c.has(ids[1]) ? c.said(ids[1]) : null };
    });
    const name = Math.max(...rows.map((r) => wide(r.t))) + 10, paid = Math.max(0, ...rows.map((r) => (r.money ? wide(r.money) + 10 : 0))), tight = W < 330, said = (r) => (tight ? r.rank.replace(" percentile", "") : r.rank), far = Math.max(0, ...rows.map((r) => (r.rank ? wide(said(r)) + 10 : 0)));
    const x1 = W - paid - far, X = (p) => name + p * (x1 - name), step = H / rows.length;
    s("rect", { class: "mr-band", x: f1(X(0.25)), y: 0, width: f1(X(0.75) - X(0.25)), height: H }, svg);
    c.line("M" + f1(X(0.5)) + " 0V" + H, "lx-hair");
    rows.forEach((r, i) => {
      const y = step * (i + 0.5), x = r.p === null ? X(0.5) : X(r.p), g = r.on ? c.mark(r.ids, x, y) : svg, print = (text, x, cls, anchor) => s("text", { class: cls, x: f1(x), y: f1(y + 4), "text-anchor": anchor, text }, g), k = r.p === null ? 0 : clamp(2 * Math.abs(r.p - 0.5), 0.25, 1);
      c.line("M" + name + " " + f1(y) + "H" + f1(x1), "mr-track", g);
      print(r.t, 0, r.on ? "lx-tx-1" : "lx-tx-3", null);
      if (r.p !== null && r.on) {
        beam(g, "M" + f1(X(0.5)) + " " + f1(y) + "H" + f1(x), { tone: r.tone, w: 2, k, cap: "butt" });
        point(g, x, y, { tone: r.tone, r: 2.4, k: Math.max(0.3, k) });
      } else if (r.p !== null) s("circle", { class: "mr-dim", cx: f1(x), cy: f1(y), r: 2, fill: LX.hue("flat") }, g);
      if (r.rank) print(said(r), W - paid, "lx-tx-1", "end");
      if (r.money) print(r.money, W, inkOf(r.tone), "end");
    });
  };

  const FOOT = Object.freeze([[7, "1w"], [30, "1m"], [90, "3m"], [365, "1y"]]);
  P.term = (c, art) => {
    const { svg, W, H } = c, row = art.term.find((r) => r.t === "SPY") || art.term[0], xs = row.x, iv = row.iv, spy = c.v("vol.spy"), past = c.has("vol.past", "vol.premium") ? c.v("vol.past") : null, foot = H >= 48 ? 14 : 2;
    const pts = xs.map((d, i) => [d, d === 30 && spy !== null ? 1000 * spy : iv[i]]).filter((p) => isNum(p[1]) !== null), at = (d) => pts.find((p) => p[0] === d), all = [...pts.map((p) => p[1]), ...(past === null ? [] : [1000 * past])];
    const hi = Math.max(...all), lo = Math.min(...all), a = Math.log(pts[0][0]), b = Math.log(last(pts)[0]), X = (d) => 2 + ((Math.log(d) - a) / (b - a || 1)) * (W - 4), Y = (v) => 13 + ((hi - v) / (hi - lo || 1)) * (H - foot - 17);
    const line = pts.map((p) => [X(p[0]), Y(p[1])]), d = smooth(line);
    c.course.push(...line);
    s("path", { d: d + "V" + f1(H - foot) + "H2Z", fill: fade(svg, "ice", 0.16, 0, nextId("a")) }, svg);
    beam(svg, d, { tone: "ice", w: 1.6, k: 0.5 });
    if (foot > 2) for (const [day, word] of FOOT) if (day >= pts[0][0] && day <= last(pts)[0]) c.note(word, clamp(X(day), 7, W - 8), H - 2, "middle");
    if (past !== null) {
      const y = Y(1000 * past), g = c.mark(["vol.past", "vol.premium"], W * 0.25, y);
      c.line("M0 " + f1(y) + "H" + W, "mr-dash", g);
      c.tag(g, c.said("vol.past") + " realised", 2, y, ["ur", "dr"]);
    }
    const near = at(30), far = at(90);
    if (near) {
      const x = X(30), y = Y(near[1]), g = c.mark(["vol.spy", "vol.year", "vol.premium", "vol.slope"], x, y), span = past !== null && c.has("vol.premium");
      if (span) {
        c.span(x, y, Y(1000 * past), g);
      }
      point(g, x, y, { tone: "ice", r: 2.4, k: 0.9 });
      if (spy !== null && c.has("vol.spy", "vol.year", "vol.premium", "vol.slope")) c.tag(g, c.said("vol.spy") + " priced", x, y, past !== null && past < spy ? ["u", "ul", "ur", "d"] : span ? ["ur", "ul", "d", "dr"] : ["d", "u", "ul", "ur", "dl", "dr"], "white", 7, span ? 5 : 0);
    }
    if (near && far && c.has("vol.slope")) {
      const g = c.mark(["vol.slope"], X(90), Y(far[1]));
      point(g, X(90), Y(far[1]), { tone: "ice", r: 2, k: 0.6 });
      c.tag(g, c.said("vol.slope"), X(90), Y(far[1]), ["u", "ur", "d", "ul"]);
    }
  };

  const SCALE = 20;
  P.corr = (c) => {
    const { W, H } = c, y = Math.round(H / 2) + 4, X = (v) => clamp(v, 0, 1) * W, now = c.v("vol.corr"), past = c.v("vol.corrPast"), shown = (id) => c.has(id) || c.has("vol.corr", "vol.corrPast");
    c.line(Array.from({ length: SCALE + 1 }, (_, i) => "M" + f1(clamp((i / SCALE) * W, 0.5, W - 0.5)) + " " + y + "v" + (i % 10 ? -3 : -6)).join("") + "M0 " + y + "H" + W, "mr-scale");
    c.note("0%", 0, y + 13);
    c.note("100%", W, y + 13, "end");
    if (past !== null && shown("vol.corrPast")) { const g = c.mark(["vol.corrPast"], X(past), y); c.line("M" + f1(X(past)) + " " + (y + 1) + "v-13", "mr-tick", g); c.tag(g, c.said("vol.corrPast") + " realised", X(past), y, ["d", "dl", "dr"]); }
    if (now !== null && shown("vol.corr")) { const g = c.mark(["vol.corr"], X(now), y); beam(g, "M" + f1(X(now)) + " " + y + "v-16", { tone: "ice", w: 2, k: 0.8, cap: "butt" }); c.tag(g, c.said("vol.corr") + " priced", X(now), y - 14, ["u", "r", "l"]); }
  };

  function book(c, art, who) {
    const { svg, W, H } = c, row = art.gamma.find((r) => r.t === who), key = "dealers." + who.toLowerCase();
    const flip = c.v(key + "Flip") ?? row.flip;
    const xs = row.x, gs = row.g, px = row.px, hi = Math.max(0, ...gs), lo = Math.min(0, ...gs), X = (v) => ((v - xs[0]) / (last(xs) - xs[0] || 1)) * W, Y = (v) => 17 + ((hi - v) / (hi - lo || 1)) * (H - 23), zero = Y(0), line = xs.map((x, i) => [X(x), Y(gs[i])]), d = smooth(line);
    c.course.push(...line);
    for (const [tone, a, b] of [["ice", 0, zero], ["amber", zero, H]]) {
      const box = clip(svg, 0, a, W, b - a), over = a === 0;
      s("path", { d: d + "V" + f1(zero) + "H0Z", fill: fade(svg, tone, over ? 0.3 : 0.03, over ? 0.03 : 0.3, nextId("a")), "clip-path": box }, svg);
      beam(svg, d, { tone, w: 1.4, k: 0.35, clip: box });
    }
    c.line("M0 " + f1(zero) + "H" + W);
    const at = (v) => { let i = 0; while (i < xs.length - 2 && xs[i + 1] < v) i++; return gs[i] + ((v - xs[i]) / (xs[i + 1] - xs[i] || 1)) * (gs[i + 1] - gs[i]); };
    if (isNum(flip) !== null && flip > xs[0] && flip < last(xs)) {
      const g = c.mark([key + "Flip", key + "Gap"], X(flip), zero);
      if (c.has(key + "Gap") && isNum(px) !== null) c.line("M" + f1(X(flip)) + " " + f1(zero) + "H" + f1(X(px)), "mr-span", g);
      s("path", { class: "mr-flip", d: "M" + f1(X(flip)) + " " + f1(zero - 6) + "V" + f1(zero + 6) }, g);
      if (c.has(key + "Flip", key + "Gap")) c.tag(g, c.has(key + "Gap") ? c.said(key + "Gap") : c.said(key + "Flip"), X(flip), zero, gs[0] < 0 ? ["ul", "dr", "u", "d"] : ["dl", "ur", "d", "u"]);
    }
    const was = isNum(row.was);
    if (c.has(key + "Before") && was !== null && was > xs[0] && was < last(xs)) {
      const x = X(was), v = c.v(key + "Before"), y = Y(v === null ? at(was) : v / 1e6), g = c.mark([key + "Before"], x, y);
      c.line("M" + f1(x) + " " + f1(zero) + "V" + f1(y), "mr-dash", g);
      point(g, x, y, { tone: "white", r: 1.9, k: 0.3 });
      c.tag(g, c.said(key + "Before") + " before", x, y, y > zero ? ["dl", "dr", "d", "l", "r"] : ["ul", "ur", "u", "l", "r"], "dim", 7, 4);
    }
    if (isNum(px) !== null && px > xs[0] && px < last(xs)) {
      const x = X(px), y = Y(at(px)), g = c.mark([key + "Gamma", "dealers.trade"], x, y);
      c.span(x, zero, y, g);
      point(g, x, y, { tone: "white", r: 2.4, k: 0.9 });
      const said = c.has(key + "Gamma") ? c.said(key + "Gamma") : c.has("dealers.trade") ? c.said("dealers.trade") : null;
      if (said) void (c.tag(g, said, x, y > zero ? zero : Y(hi), ["u", "ur", "ul", "r", "l", "d"], "white", 7, 5) || c.tag(g, said, x, y, ["d", "u"], "white", 7, 5));
    }
  }
  P.gamma = (c, art) => book(c, art, "SPY");
  P.gammaq = (c, art) => book(c, art, "QQQ");

  P.sectors = (c, art) => {
    const { svg, W } = c, rows = art.sectors, n = rows.length, paired = c.has("sectors.turnNet", "sectors.turnLean", "sectors.turnSame", "sectors.against") && rows.some((r) => r[2] !== null), find = (id) => { const name = c.word(id); return name === null ? -1 : rows.findIndex((r) => r[0] === name); };
    const b = c.has("sectors.best", "sectors.bestDay", "sectors.spread", "sectors.wider") ? 0 : -1, w = c.has("sectors.worst", "sectors.worstDay", "sectors.spread", "sectors.wider") ? n - 1 : -1, t = c.has("sectors.turn", "sectors.turnDay", "sectors.turnNet", "sectors.turnLean") ? find("sectors.turn") : -1;
    const foot = c.has("sectors.wider", "sectors.turnSame") ? 17 : 0, H = c.H - foot, mid = paired ? Math.round(H * 0.52) : H, step = W / n, bar = clamp(step * 0.42, 3, 22), X = (i) => step * (i + 0.5);
    const lane = (from, to, values, over, under) => { const up = Math.max(0, ...values), down = Math.max(0, ...values.map((v) => -v)), unit = (to - from - over - under) / (up + down || 1), zero = from + over + up * unit; return { zero, Y: (v) => zero - v * unit }; };
    const move = rows.map((r) => r[1]), nets = rows.map((r) => r[2] ?? 0), day = lane(0, mid, move, 14, paired ? 4 : 14), net = paired ? lane(mid + 2, H, nets, 14, nets.some((v) => v < 0) ? 13 : 3) : null;
    const cell = (x, y, zero, tone, g) => s("path", { class: "mr-dimbar", d: "M" + f1(x) + " " + f1(zero) + "V" + f1(y), stroke: LX.hue(tone), "stroke-width": f1(bar), "stroke-opacity": 0.3, fill: "none" }, g), edge = (x, y, tone, g, k = 0.8) => beam(g, "M" + f1(x - bar / 2) + " " + f1(y) + "H" + f1(x + bar / 2), { tone, w: 2, k, cap: "butt" });
    const lit = new Set([b, w, t].filter((i) => i >= 0)), later = [], dayAt = (i) => { const v = c.v(i === t ? "sectors.turnDay" : i === b ? "sectors.bestDay" : "sectors.worstDay"); return day.Y(v === null ? rows[i][1] : 1e4 * v); };
    rows.forEach((r, i) => { if (!lit.has(i)) cell(X(i), day.Y(r[1]), day.zero, toneOf(r[1]), svg); if (net && i !== t && r[2] !== null) cell(X(i), net.Y(r[2]), net.zero, toneOf(r[2]), svg); });
    c.line("M0 " + f1(day.zero) + "H" + W + (net ? "M0 " + f1(net.zero) + "H" + W : ""));
    for (const i of lit) c.keep(X(i) - bar / 2, day.zero, X(i) + bar / 2, dayAt(i));
    const one = (i, ids, text, sides) => {
      const y = dayAt(i), v = c.v(ids[1]), tone = toneOf(v === null ? rows[i][1] : v), g = c.mark(ids, X(i), y);
      cell(X(i), y, day.zero, tone, g);
      edge(X(i), y, tone, g);
      c.tag(g, text, X(i) + (sides[0].endsWith("l") ? bar / 2 : -bar / 2), y, sides, tone, 4);
    };
    const index = c.has("index.day") ? c.v("index.day") : null;
    if (index !== null) {
      const y = clamp(day.Y(1e4 * index), 10, mid - 10), g = c.mark(["index.day"], W / 2, y), said = c.name("index.day") + " " + c.said("index.day"), below = move.filter((v) => v < 0).length * 2 >= n;
      c.line("M0 " + f1(y) + "H" + W, "mr-dash", g);
      const side = Math.min(Math.max(y, below ? 0 : day.zero), below ? day.zero : mid);
      later.push(() => void (below ? c.tag(g, said, W, side, ["ul"], "white", 5) || c.tag(g, said, 0, side, ["ur"], "white", 5) || c.tag(g, said, W, side, ["dl"], "white", 5) : c.tag(g, said, 0, side, ["dr"], "white", 5) || c.tag(g, said, W, side, ["dl"], "white", 5) || c.tag(g, said, 0, side, ["ur"], "white", 5)));
    }
    const text = (i, id) => short(rows[i][0]) + (c.said(id) ? " " + c.said(id) : "");
    const best = ["sectors.best", "sectors.bestDay", "sectors.spread"], worst = ["sectors.worst", "sectors.worstDay", "sectors.spread"];
    if (t >= 0) one(t, ["sectors.turn", "sectors.turnDay", ...(t === b ? best : []), ...(t === w ? worst : [])], text(t, "sectors.turnDay"), rows[t][1] >= 0 ? ["ur", "ul", "u"] : ["dr", "dl", "d"]);
    if (b >= 0 && b !== t) one(b, best, text(b, "sectors.bestDay"), dayAt(b) <= day.zero ? ["ur", "u"] : ["dr", "d"]);
    if (w >= 0 && w !== t) one(w, worst, text(w, "sectors.worstDay"), rows[w][1] < 0 ? ["dl", "d"] : ["ul", "u"]);
    if (net) {
      if (t >= 0 && rows[t][2] !== null) {
        const v = c.v("sectors.turnNet"), q = v === null ? rows[t][2] : v / 1e6, y = net.Y(q), g = c.mark(["sectors.turnNet", "sectors.turnLean"], X(t), y);
        c.keep(X(t) - bar / 2, net.zero, X(t) + bar / 2, y);
        cell(X(t), y, net.zero, toneOf(q), g);
        edge(X(t), y, toneOf(q), g, clamp(rows[t][3] === null ? 0.5 : 6 * Math.abs(rows[t][3]), 0.3, 1));
        c.tag(g, c.said("sectors.turnNet") || "", X(t) - bar / 2, y, q < 0 ? ["dr", "dl", "d"] : ["ur", "ul", "u"], toneOf(q), 4);
      }
      c.note("Net premium", W, mid + 11, "end") || c.note("Net premium", 0, mid + 11);
    }
    for (const put of later) put();
    if (c.has("sectors.wider")) yearOf(c, "sectors.wider", art.gap, 10 * (rows[0][1] - rows[n - 1][1]), c.v("sectors.wider") >= 0.995 ? "the widest of a year" : "wider than " + c.said("sectors.wider") + " of days");
    else if (c.has("sectors.turnSame")) portion(c, ["sectors.turnSame"], c.v("sectors.turnSame"), "same sign on " + c.said("sectors.turnSame") + " of days", c.H - 6, 0, W * 0.5);
    for (const [id, on] of [["sectors.fell", (r) => r[1] < 0], ["sectors.against", (r) => r[2] !== null && r[1] * r[2] < 0]]) {
      if (!c.has(id)) continue;
      const g = c.mark([id], W / 2, day.zero);
      rows.forEach((r, i) => { if (on(r)) s("circle", { class: "mr-dot", cx: f1(X(i)), cy: f1(day.zero), r: 1.8 }, g); });
    }
  };

  const OUTSIDE = Object.freeze({ note: "10Y", bond: "30Y", crude: "Crude", gold: "Gold", euro: "Euro", yen: "Yen" });
  P.rates = (c, art) => {
    const { svg, W, H } = c, rows = art.rates.filter((r) => has(OUTSIDE, r[0]) && r[2] > 0).map(([k, bp, usual]) => { const v = c.v("rates." + k); return { k, ids: ["rates." + k, "rates." + k + "Times"], z: (v === null ? bp : 1e4 * v) / usual }; }), n = rows.length, step = W / n, bar = clamp(step * 0.36, 4, 24), X = (i) => step * (i + 0.5);
    const up = Math.max(1, ...rows.map((r) => r.z)), down = Math.max(1, ...rows.map((r) => -r.z)), top = 14, foot = 28, unit = (H - top - foot) / (up + down), zero = top + up * unit, Y = (z) => zero - z * unit;
    s("rect", { class: "mr-band", x: 0, y: f1(Y(1)), width: W, height: f1(2 * unit) }, svg);
    c.line("M0 " + f1(zero) + "H" + W);
    rows.forEach((r, i) => {
      const on = c.has(...r.ids), y = Y(r.z), tone = toneOf(r.z), g = on ? c.mark(r.ids, X(i), y) : svg;
      s("path", { class: on ? null : "mr-dimbar", d: "M" + f1(X(i)) + " " + f1(zero) + "V" + f1(y), stroke: LX.hue(tone), "stroke-width": f1(bar), "stroke-opacity": on ? 0.42 : 0.24, fill: "none" }, g);
      s("text", { class: on ? "lx-tx-1" : "lx-tx-3", x: f1(X(i)), y: H - 2, "text-anchor": "middle", text: OUTSIDE[r.k] }, g);
      if (!on) return;
      beam(g, "M" + f1(X(i) - bar / 2) + " " + f1(y) + "H" + f1(X(i) + bar / 2), { tone, w: 2, k: clamp(Math.abs(r.z) / 2.5, 0.3, 1), cap: "butt" });
      c.tag(g, c.said(r.ids[0]) || c.said(r.ids[1]), X(i), y, r.z > 0 ? ["u"] : ["d"], tone, 4);
    });
  };

  P.groups = (c, art) => {
    const { svg, W, H } = c, rows = art.groups.map(([t, n, bp]) => ({ t, n, v: bp })), lead = c.word("groups.lead"), day = c.has("groups.lead", "groups.leadDay", "groups.leadTimes") ? c.v("groups.leadDay") : null, away = c.has("groups.far", "groups.farDay", "groups.farGroup"), far = away ? c.v("groups.farDay") : null, rest = away ? c.v("groups.farGroup") : null, first = lead ? lead.split(/,| and /)[0].trim() : null;
    const seen = [0, ...rows.map((r) => r.v), ...[day, far, rest].filter((v) => v !== null).map((v) => 1e4 * v)], hi = Math.max(...seen), lo = Math.min(...seen), pad = 12, X = (v) => pad + ((v - lo) / (hi - lo || 1)) * (W - 2 * pad), y = Math.round(H * 0.56), taken = [];
    c.line("M0 " + y + "H" + W);
    c.line("M" + f1(X(0)) + " " + (y - 8) + "V" + (y + 8), "mr-tick");
    c.note("0%", X(0), Math.min(H - 2, y + 24), "middle");
    for (const r of [...rows].sort((a, b) => b.n - a.n)) {
      const own = r.t === first, x = X(own && day !== null ? 1e4 * day : r.v), size = clamp(1.2 + Math.sqrt(r.n) * 0.42, 2, 5);
      let dy = 0;
      if (!own) for (const step of [0, -1, 1, -2, 2]) { dy = step * 6; if (!taken.some((q) => Math.abs(q[0] - x) < size + q[2] && Math.abs(q[1] - dy) < 6)) break; }
      taken.push([x, dy, size]);
      if (own) continue;
      s("circle", { class: "mr-dim", cx: f1(x), cy: f1(y + dy), r: f1(size), fill: LX.hue(toneOf(r.v)) }, svg);
    }
    if (day !== null) {
      const x = X(1e4 * day), tone = toneOf(day), g = c.mark(["groups.lead", "groups.leadDay", "groups.leadTimes"], x, y);
      point(g, x, y, { tone, r: 3.6, k: 1 });
      c.tag(g, first + (lead.includes(" and ") || lead.includes(",") ? " group " : " ") + c.said("groups.leadDay"), x, y - 2, ["u", "ul", "ur"], tone);
    }
    if (far !== null) {
      const x = X(1e4 * far), g = c.mark(["groups.far", "groups.farDay", "groups.farGroup"], x, y);
      if (rest !== null) c.line("M" + f1(X(1e4 * rest)) + " " + y + "H" + f1(x), "mr-span", g);
      point(g, x, y, { tone: toneOf(far), r: 2.6, k: 0.8 });
      c.tag(g, (c.word("groups.far") || "") + " " + c.said("groups.farDay"), x, y, ["d", "dl", "dr", "u"], toneOf(far));
    }
  };

  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  P.calendar = (c, art) => {
    const { svg, W, H } = c, days = art.calendar, n = days.length, step = W / n, base = H - 14, due = c.has("calendar.release", "calendar.releaseAt", "calendar.releaseIn") ? c.word("calendar.release") : null, who = c.has("calendar.report", "calendar.reportAt", "calendar.reportMove") ? c.word("calendar.report") : null, mid = Math.max(18, base - 12);
    days.forEach((d, i) => {
      const x = step * i;
      if (i) c.line("M" + f1(x) + " 4V" + f1(base));
      s("text", { class: "lx-tx-3", x: f1(x + step / 2), y: H - 2, "text-anchor": "middle", text: DAYS[new Date(d.d + "T12:00:00Z").getUTCDay()] + " " + Number(d.d.slice(8, 10)) }, svg);
    });
    c.line("M0 " + f1(base) + "H" + W);
    const at = days.findIndex((d) => d.r && d.r[0] === due), rep = days.findIndex((d) => d.e.some((r) => r[0] === who));
    days.forEach((d, i) => {
      const cx = step * (i + 0.5), own = i === at;
      if (d.r) {
        const x = cx - step * 0.18, g = own ? c.mark(["calendar.release", "calendar.releaseAt", "calendar.releaseIn"], x, mid) : svg;
        if (own) beam(g, "M" + f1(x) + " " + f1(base) + "V" + f1(mid), { tone: "white", w: 1.6, k: 0.8, cap: "butt" }); else c.line("M" + f1(x) + " " + f1(base) + "V" + f1(mid + 4), "mr-tick", g);
        if (own) c.tag(g, due[0].toUpperCase() + due.slice(1) + (c.said("calendar.releaseAt") ? " " + (/\d\d:\d\d/.exec(c.said("calendar.releaseAt")) || [""])[0] : ""), x, mid, ["u", "ur", "ul"]);
      }
      d.e.forEach((r, j) => {
        const x = cx + step * (0.1 + 0.13 * j), y = base - 5, size = clamp(1 + Math.log10(1 + r[3]) * 1.1, 1.4, 4.5), mine = i === rep && r[0] === who;
        if (!mine) { s("circle", { class: "mr-dim", cx: f1(x), cy: f1(y), r: f1(size), fill: LX.hue("amber") }, svg); return; }
        const g = c.mark(["calendar.report", "calendar.reportAt", "calendar.reportMove"], x, y);
        point(g, x, y, { tone: "amber", r: Math.max(2.4, size), k: 0.9 });
        const said = who + (c.said("calendar.reportMove") ? " " + c.said("calendar.reportMove") : "");
        if (!c.tag(g, said, x, y - 1, ["u", "ur", "ul"]) && c.tag(g, said, x, y - 20, ["u", "ur", "ul"])) c.line("M" + f1(x) + " " + f1(y - 7) + "V" + f1(y - 24), "mr-lead", g);
      });
    });
  };

  const SHORT = Object.freeze({ "Consumer Cyclical": "Cyclicals", "Consumer Defensive": "Defensives", "Communication Services": "Communications", "Financial Services": "Financials", "Basic Materials": "Materials" });
  const short = (name) => SHORT[name] || name;

  const SAID = Object.freeze({
    index: "Each day of a year, the usual day shaded", tide: "Net option premium, each session of a year", path: "Net option premium through the session",
    breadth: "Each name\u2019s day, worst to best", five: "What the largest movers made, against chance", iv: "Each name\u2019s change in implied volatility",
    term: "SPY\u2019s implied volatility by time to expiry", corr: "Correlation among the Nasdaq 100\u2019s members", gamma: "SPY\u2019s dealer gamma by price", gammaq: "QQQ\u2019s dealer gamma by price", sectors: "Eleven sectors, best to worst day",
    rates: "Six markets outside stocks, a usual day shaded", flagged: "Flagged premium by name", funds: "Fund money over four weeks, its place in its year", groups: "Groups that move together, by day", calendar: "The sessions ahead",
  });
  const books = (who) => (a) => Array.isArray(a.gamma) && a.gamma.some((r) => r.t === who);
  const NEEDS = Object.freeze({ path: (a) => a.tide && Array.isArray(a.tide.path) && a.tide.path.length > 1, corr: () => true, gamma: books("SPY"), gammaq: books("QQQ") });
  const KIND = [
    [/^index\./, "index"], [/^breadth\.(?:five|fiveCap|fiveChance|fivePlace|lead|leadShare|leadDay|leadChance|leadPlace)$/, "five"], [/^breadth\./, "breadth"], [/^funds\./, "funds"],
    [/^tide\.(?:low|lowAt|high|highAt|range|run|runTimes)$/, "path"], [/^tide\./, "tide"], [/^vol\.(?:median|up|down|usual|extra)$/, "iv"], [/^vol\.corr/, "corr"], [/^vol\./, "term"],
    [/^dealers\.(?:spy|trade)/, "gamma"], [/^dealers\.qqq/, "gammaq"], [/^sectors\./, "sectors"], [/^rates\./, "rates"], [/^flagged\./, "flagged"], [/^groups\./, "groups"], [/^calendar\./, "calendar"],
  ];
  const has = (o, k) => typeof k === "string" && Object.hasOwn(o, k), holds = (kind, art) => Boolean(has(P, kind) && (has(NEEDS, kind) ? NEEDS[kind](art || {}) : art && art[kind]));
  const ALSO = Object.freeze({ path: /^tide\.net$/, breadth: /^index\.day$/, sectors: /^index\.day$/, iv: /^breadth\.n$/ });
  const kindOf = (id, art, near = null) => { const hit = KIND.find(([re]) => re.test(id)), k = hit ? hit[1] : null; return has(ALSO, near) && ALSO[near].test(id) && holds(near, art) ? near : k && holds(k, art) ? k : null; };

  const bitsOf = (hex) => [...String(hex || "")].flatMap((ch) => { const v = parseInt(ch, 16) || 0; return [v >> 3 & 1, v >> 2 & 1, v >> 1 & 1, v & 1]; });
  function often(host, W, H, { on, over }) {
    const lit = bitsOf(on), known = bitsOf(over), first = known.indexOf(1), end = known.lastIndexOf(1) + 1;
    if (first < 0 || end - first < 2) return null;
    const svg = LX.svgIn(host, W, H), step = (W - 5) / (end - first), X = (i) => step * (i - first + 0.5), held = lit.flatMap((v, i) => (v && known[i] ? [i] : []));
    s("path", { class: "mr-year", "stroke-width": f1(clamp(step * 0.6, 0.6, 2)), d: known.map((v, i) => (v && !lit[i] ? "M" + f1(X(i)) + " " + f1(H / 2 - 1.5) + "v3" : "")).join("") }, svg);
    if (held.length) beam(svg, held.map((i) => "M" + f1(X(i)) + " 1V" + f1(H - 1)).join(""), { tone: "white", w: clamp(step * 0.8, 1, 2.4), k: 0.35, cap: "butt" });
    beam(svg, "M" + f1(W - 1.5) + " 0V" + H, { tone: "ice", w: 2, k: 1, cap: "butt" });
    return { svg, held: held.length, n: known.filter(Boolean).length };
  }

  function draw(host, W, H, { kind, art, facts, ids, slot, label = "" }) {
    const svg = LX.svgIn(host, W, H, label), c = ground(svg, W, H, facts, new Set(ids.filter((id) => facts[id])), slot);
    P[kind](c, art);
    return { svg, marks: c.marks };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { marketArt: Object.freeze({ draw, often, kindOf, holds, said: (kind) => SAID[kind] || "", kinds: Object.freeze(Object.keys(P)), wide }) }));
})();
