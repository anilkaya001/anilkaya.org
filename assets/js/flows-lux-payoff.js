(() => {
  "use strict";

  const CAP = 3.2, AIR = 0.12, HEAD = AIR / (1 + 1.5 * AIR), LOT = 100, COUNT = Object.freeze({ few: 200, many: 1000 });
  const hold = (v, a, b) => Math.max(a, Math.min(b, v));
  const finite = (v) => typeof v === "number" && Number.isFinite(v);

  function valueAt(pts, x) {
    if (!pts || !pts.length) return null;
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const a = pts[i - 1], b = pts[i], w = b[0] - a[0]; return w > 0 ? a[1] + ((x - a[0]) / w) * (b[1] - a[1]) : b[1]; }
    return pts[pts.length - 1][1];
  }

  function areaOf(pts) {
    let a = 0;
    for (let i = 1; i < pts.length; i++) a += ((pts[i][1] + pts[i - 1][1]) / 2) * (pts[i][0] - pts[i - 1][0]);
    return a;
  }

  function outcomes(pts, n) {
    const total = pts && pts.length > 1 ? areaOf(pts) : 0, out = [];
    if (!(total > 0)) return out;
    let i = 1, before = 0, cell = 0;
    const cellOf = (j) => ((pts[j][1] + pts[j - 1][1]) / 2) * (pts[j][0] - pts[j - 1][0]);
    cell = cellOf(1);
    for (let k = 0; k < n; k++) {
      const want = ((k + 0.5) / n) * total;
      while (before + cell < want && i < pts.length - 1) { before += cell; i++; cell = cellOf(i); }
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], w = x1 - x0, left = want - before, slope = w > 0 ? (y1 - y0) / w : 0;
      const u = Math.abs(slope) < 1e-12 ? (y0 > 0 ? left / y0 : w / 2) : (-y0 + Math.sqrt(Math.max(0, y0 * y0 + 2 * slope * left))) / slope;
      out.push(x0 + hold(u, 0, w));
    }
    return out;
  }

  function shareWhere(pts, test) {
    const total = pts && pts.length > 1 ? areaOf(pts) : 0;
    if (!(total > 0)) return null;
    let a = 0;
    for (let i = 1; i < pts.length; i++) if (test((pts[i][0] + pts[i - 1][0]) / 2)) a += ((pts[i][1] + pts[i - 1][1]) / 2) * (pts[i][0] - pts[i - 1][0]);
    return a / total;
  }

  function split(pts) {
    const out = [];
    let run = null;
    const push = (sign, p) => { if (!run || run.sign !== sign) { run = { sign, pts: [] }; out.push(run); } run.pts.push(p); };
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[i - 1], sp = Math.sign(p[1]), sq = q ? Math.sign(q[1]) : 0;
      if (q && sp !== 0 && sq !== 0 && sp !== sq) {
        const x = q[0] + ((0 - q[1]) / (p[1] - q[1])) * (p[0] - q[0]);
        push(sq, [x, 0]);
        push(sp, [x, 0]);
      } else if (q && sq === 0 && sp !== 0 && run && run.sign !== sp) push(sp, q);
      push(sp === 0 ? (run ? run.sign : 0) : sp, p);
    }
    for (const r of out) if (r.sign === 0) { const k = r.pts.find((p) => p[1] !== 0); r.sign = k ? Math.sign(k[1]) : 1; }
    return out.filter((r) => r.pts.length > 1);
  }

  function reach(d) {
    const v = d.exp.filter((p) => p[0] >= d.lo - 1e-9 && p[0] <= d.hi + 1e-9).map((p) => p[1]).concat(valueAt(d.exp, d.lo), valueAt(d.exp, d.hi));
    let hi = Math.max(0, ...v), lo = Math.min(0, ...v);
    if (d.pu && finite(d.ml) && d.ml < 0) hi = Math.min(hi, -d.ml * CAP);
    if (d.lu && finite(d.mp) && d.mp > 0) lo = Math.max(lo, -d.mp * CAP);
    if (hi - lo < 1e-9) hi = lo + 1;
    return { lo, hi };
  }

  function stack(xs, px, max, H) {
    const colOf = (x, p) => Math.round(px(x) / p);
    const tallest = (p) => { const at = new Map(); let top = 0; for (const x of xs) { const c = colOf(x, p), k = (at.get(c) || 0) + 1; at.set(c, k); if (k > top) top = k; } return top; };
    let p = max, tall = tallest(p);
    while (p > 2 && tall * p > H) { p -= 0.25; tall = tallest(p); }
    const step = tall * p > H ? H / tall : p, tops = new Map();
    const lights = xs.map((x) => { const col = colOf(x, p), row = tops.get(col) || 0; tops.set(col, row + 1); return { v: x, x: col * p, y: (row + 0.5) * step, row }; });
    return { p, step, tall, lights };
  }

  function rows(items, W, gap) {
    const lanes = [], out = [];
    for (const q of items.slice().sort((a, b) => a.x - b.x)) {
      const x = hold(q.x, q.w / 2, W - q.w / 2);
      let i = 0;
      while (lanes[i] !== undefined && x - q.w / 2 < lanes[i] + gap) i++;
      lanes[i] = x + q.w / 2;
      out.push({ ...q, at: x, row: i });
    }
    return out;
  }

  const ticksOf = (lo, hi, n) => {
    const raw = (hi - lo) / Math.max(1, n), mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) || 10 * mag, out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  };

  function sides(runs, lo, hi) {
    let g = 0, l = 0, gw = 0, lw = 0;
    for (const r of runs) { const a = Math.max(lo, r.pts[0][0]), b = Math.min(hi, r.pts[r.pts.length - 1][0]), w = b - a; if (w > 0) { if (r.sign > 0) { g += w * (a + b) / 2; gw += w; } else { l += w * (a + b) / 2; lw += w; } } }
    return gw > 0 && lw > 0 && g / gw < l / lw - (hi - lo) * 0.04 ? "left" : "right";
  }

  const pure = Object.freeze({ CAP, COUNT, valueAt, areaOf, outcomes, shareWhere, split, reach, stack, rows, ticksOf, sides, picture });
  const quantile = (cdf, p, lo, hi) => { let a = lo, b = hi; for (let i = 0; i < 48; i++) { const m = Math.sqrt(a * b); if (cdf(m) < p) a = m; else b = m; } return Math.sqrt(a * b); };

  function bell(cdf, lo, hi, n) {
    const out = [], r = (hi / lo) ** (1 / n);
    let x0 = lo, c0 = cdf(lo);
    for (let i = 0; i < n; i++) { const x1 = i === n - 1 ? hi : x0 * r, c1 = cdf(x1); out.push([(x0 + x1) / 2, Math.max(0, c1 - c0) / (x1 - x0)]); x0 = x1; c0 = c1; }
    return out;
  }

  function lawsAt(Q, setup, expiry) {
    const front = setup && setup.expiries.get(expiry);
    if (!front) return null;
    const S = setup.S, law = setup.ctx.lawsOf(front, S).main, q = (x) => Q.riskNeutralCdf(front.slice, x), p = law ? (x) => Q.lawIntervalsProb(law, [[0, x]]) : null;
    const at = (cdf, a) => quantile(cdf, a, S / 60, S * 60), all = p ? [q, p] : [q];
    return { q, p, lo: at(q, 0.005), hi: at(q, 0.995), far: [Math.min(...all.map((f) => at(f, 0.0002))), Math.max(...all.map((f) => at(f, 0.9998)))] };
  }

  function picture(Q, P, o = {}) {
    const { setup, res, legs, expiry, S } = P, laws = lawsAt(Q, setup, expiry), ks = legs.filter((l) => l.type !== "S").map((l) => l.K), must = ks.concat(S === null ? [] : [S], P.be || []);
    let lo = laws ? laws.lo : Math.min(...must) * 0.8, hi = laws ? laws.hi : Math.max(...must) * 1.2;
    if (o.held) [lo, hi] = o.held;
    else {
      const pad = (hi - lo) * 0.03;
      for (const v of must) { lo = Math.min(lo, v - pad); hi = Math.max(hi, v + pad); }
      lo = Math.max(lo, S === null ? 0 : S * 0.02);
    }
    const c = res && res.curves, norm = legs.map((l) => ({ type: l.type, K: l.K, side: l.side, qty: l.qty })), many = new Set(legs.filter((l) => l.expiry).map((l) => l.expiry)).size > 1;
    let exp = null;
    if (!many && P.cost !== null) exp = [...new Set([lo, hi, ...ks, ...(P.be || [])])].filter((x) => x >= lo && x <= hi).sort((a, b) => a - b).map((x) => [x, Q.payoffValue(norm, x) * LOT - P.cost]);
    else if (c) exp = c.x.map((x, i) => [x, c.expiry[i]]);
    if (!exp || exp.length < 2) return null;
    const past = laws ? [Math.min(lo, laws.far[0]), Math.max(hi, laws.far[1])] : null, w = finite(P.popP) ? P.popP : P.popQ, win = finite(w) ? Math.round(w / 0.01) : null, other = !o.brief && finite(P.popP) && finite(P.popQ) ? (o.narrow ? ", options " : "; options say ") + o.chance(P.popQ) : "";
    return {
      odds: win === null ? null : { win: o.chance(w), lose: win === 0 || win === 100 ? o.chance(1 - w) : 100 - win + "%", winSaid: "in profit" + other, loseSaid: "at a loss, " + (finite(P.popP) ? "model" : "market") + "-implied" },
      lo, hi, exp, now: c ? c.x.map((x, i) => [x, c.t0[i]]) : null, q: laws ? bell(laws.q, past[0], past[1], 240) : null, p: laws && laws.p ? bell(laws.p, past[0], past[1], 240) : null,
      spot: S, be: (P.be || []).filter((b) => b >= lo && b <= hi), legs: legs.filter((l) => l.type !== "S").map((l) => ({ K: l.K, text: o.flag(l) })),
      mp: P.maxP, ml: P.maxL, pu: P.pu, lu: P.lu, edit: Boolean(o.edit),
    };
  }

  if (typeof document === "undefined") { globalThis.__PayoffSceneTest = pure; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.payoffScene) return;
  const { s, F } = UI;
  const { f1, beam, point, stage, svgIn, fade, clip, nextId, canvasIn, light, hue, pathOf, smooth, toneOf } = L;
  const whole = (v) => { const n = F.int(Math.abs(v)); return Math.abs(v) >= 1e5 ? F.money(v, true) : (v < 0 ? UI.MINUS : v > 0 ? "+" : "") + (n[0] === "<" ? "<$" + n.slice(1) : "$" + n); };
  const price = (v) => (v > 0 ? F.strike(+v) : "0");
  const pen = document.createElement("canvas").getContext("2d");
  const wide = (text, weight = 400, size = 11) => { pen.font = weight + " " + size + "px " + getComputedStyle(document.body).fontFamily; return pen.measureText(text).width; };

  function scene(host, o = {}) {
    const S = { d: null, geo: null, at: null };
    let own = null, over = null;

    function paint(el, W, H) {
      const d = S.d;
      S.geo = null;
      if (!d) return;
      const narrow = W < 640, foot = 22, base = H - foot, dens = d.p || d.q, hl = dens ? hold(H * 0.3, 56, 190) : 0;
      const X = (v) => ((v - d.lo) / (d.hi - d.lo)) * W, flags = [];
      if (finite(d.spot) && d.spot >= d.lo && d.spot <= d.hi) flags.push({ x: X(d.spot), w: wide("now " + F.px(d.spot), 500) + 6, spot: true, text: "now " + F.px(d.spot) });
      if (!d.edit) for (const l of d.legs || []) if (finite(l.K) && l.K >= d.lo && l.K <= d.hi) flags.push({ x: X(l.K), w: wide(l.text) + 6, text: l.text, K: l.K });
      const placed = rows(flags, W, 8).map((q) => ({ ...q, y: 11 + q.row * 14 })), deep = placed.reduce((m, q) => Math.max(m, q.y), 0);
      const floor = base - hl - (dens ? 12 : 0), top = Math.max(narrow || d.edit ? 32 : 30, (deep + 23 - HEAD * floor) / (1 - HEAD)), { lo: v0, hi: v1 } = reach(d), air = (v1 - v0) * AIR;
      const Y = (v) => floor - ((v - v0 + air * 0.5) / (v1 - v0 + air * 1.5)) * (floor - top), zero = Math.round(Y(0)) + 0.5;
      const pts = [[d.lo, valueAt(d.exp, d.lo)], ...d.exp.filter((p) => p[0] > d.lo && p[0] < d.hi), [d.hi, valueAt(d.exp, d.hi)]], runs = split(pts);
      const back = svgIn(el, W, H, "");
      for (const r of runs) {
        const x0 = X(r.pts[0][0]), x1 = X(r.pts[r.pts.length - 1][0]);
        if (r.sign > 0) s("rect", { x: f1(x0), y: top - 8, width: f1(x1 - x0), height: base - top + 8, fill: fade(back, "up", 0.02, 0.075, nextId("p")) }, back);
      }
      const box = clip(back, 0, top - 8, W, floor - top + 16);
      for (const r of runs) {
        const line = pathOf(r.pts.map((p) => [X(p[0]), Y(p[1])])), tone = toneOf(r.sign), x0 = f1(X(r.pts[0][0])), x1 = f1(X(r.pts[r.pts.length - 1][0]));
        s("path", { d: line + `L${x1} ${zero}L${x0} ${zero}Z`, fill: r.sign > 0 ? fade(back, tone, 0.34, 0.05, nextId("f")) : fade(back, tone, 0.03, 0.16, nextId("f")), "clip-path": box }, back);
      }
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, back);
      let pile = null, n = 0;
      if (dens) {
        n = narrow ? COUNT.few : COUNT.many;
        const all = d.p ? outcomes(d.p, n) : [], xs = all.filter((v) => v >= d.lo && v <= d.hi);
        pile = stack(xs, X, narrow ? 8 : 11, hl - 4);
        pile.below = all.filter((v) => v < d.lo).length;
        pile.above = all.filter((v) => v > d.hi).length;
        const g = canvasIn(el, W, H), r = pile.p * 0.34, big = Math.max(1, Math.min(Math.max(...xs.map((v) => Math.abs(valueAt(d.exp, v))), 1), Math.max(Math.abs(v0), Math.abs(v1))));
        for (const l of pile.lights) { const v = valueAt(d.exp, l.v); light(g, l.x, base - l.y, r, { tone: v > 0 ? "up" : v < 0 ? "down" : "white", k: 0.62 + 0.38 * Math.min(1, Math.abs(v) / big) }); }
      }
      const svg = svgIn(el, W, H, ""), cut = clip(svg, 0, top - 8, W, floor - top + 16);
      if (d.q) {
        const total = areaOf(d.q), unit = d.p ? (n * (pile.p / (W / (d.hi - d.lo))) * pile.step) / total : 0, seen = d.q.filter((p) => p[0] >= d.lo && p[0] <= d.hi), peak = Math.max(...seen.map((p) => p[1])), k = d.p ? unit : (hl - 8) / peak, high = Math.min(1, (hl + 6) / Math.max(1e-9, peak * k));
        const line = smooth(seen.map((p) => [X(p[0]), base - p[1] * k * high]));
        if (!d.p) s("path", { d: line + `L${f1(X(seen[seen.length - 1][0]))} ${base}L${f1(X(seen[0][0]))} ${base}Z`, fill: fade(svg, "ice", 0.16, 0.02, nextId("q")) }, svg);
        beam(svg, line, { tone: "ice", w: 1.3, k: 0.5 });
        S.priced = { k: k * high };
      }
      s("path", { class: "lx-rule-l", d: `M0 ${base + 0.5}H${W}` }, svg);
      for (const v of ticksOf(d.lo, d.hi, Math.max(3, Math.floor(W / (narrow ? 78 : 110))))) {
        const x = X(v);
        s("path", { class: "lx-rule-m", d: `M${Math.round(x) + 0.5} ${base + 1}v4` }, svg);
        if (x > 14 && x < W - 14) s("text", { class: "lx-tx-3", x: f1(x), y: base + 17, "text-anchor": "middle", text: price(v) }, svg);
      }
      const grid = ticksOf(v0, v1, hold(Math.floor((floor - top) / 30), 1, 4)).filter((v) => v !== 0 && Y(v) >= top + 6 && Y(v) <= floor - (d.lu ? 24 : 4));
      for (const v of grid) s("path", { class: "lx-hair", d: `M0 ${Math.round(Y(v)) + 0.5}H${W}` }, svg);
      if (d.now && d.now.length > 1) beam(svg, smooth(d.now.filter((p) => p[0] >= d.lo && p[0] <= d.hi).map((p) => [X(p[0]), Y(p[1])])), { tone: "ice", w: 1.2, k: 0.25, clip: cut, dash: "1 4" });
      for (const r of runs) beam(svg, pathOf(r.pts.map((p) => [X(p[0]), Y(p[1])])), { tone: toneOf(r.sign), w: 2, k: r.sign > 0 ? 1 : 0.7, clip: cut });

      for (const q of placed) {
        const from = placed.reduce((m, o) => (o.y >= q.y && Math.abs(o.at - q.x) < o.w / 2 ? Math.max(m, o.y) : m), q.y) + 5;
        if (q.spot) s("path", { class: "po-now", d: `M${Math.round(q.x) + 0.5} ${from}V${base}` }, svg);
        else s("path", { class: "lx-ref", d: `M${Math.round(q.x) + 0.5} ${from}V${f1(Math.max(from, Y(hold(valueAt(d.exp, q.K), v0, v1))))}` }, svg);
        s("text", { class: q.spot ? "lx-tx-1" : "lx-tx-3", x: f1(q.at), y: q.y, "text-anchor": "middle", text: q.text }, svg);
      }
      if (finite(d.spot) && d.now && d.spot >= d.lo && d.spot <= d.hi) point(svg, X(d.spot), Y(hold(valueAt(d.now, d.spot), v0, v1)), { tone: "ice", r: 2.2, k: 0.8 });

      const tags = placed.map((q) => ({ x0: q.at - q.w / 2, x1: q.at + q.w / 2, y0: q.y - 11, y1: q.y + 3 }));
      const put = (text, x, y, anchor, cls) => {
        const w = wide(text, 500, 13), x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2, q = { x0, x1: x0 + w, y0: y - 11, y1: y + 3 };
        if (tags.some((t) => q.x0 < t.x1 + 4 && t.x0 < q.x1 + 4 && q.y0 < t.y1 && t.y0 < q.y1)) return;
        tags.push(q);
        s("text", { class: "po-tag " + cls, x: f1(x), y: f1(y), "text-anchor": anchor, text }, svg);
      };
      const at = (want) => { const hit = pts.filter((p) => Math.abs(p[1] - want) < Math.max(0.01, Math.abs(want) * 1e-4)).map((p) => p[0]); return hit.length ? [Math.min(...hit), Math.max(...hit)] : null; };
      const label = (want, text, cls, dy) => {
        const q = at(want);
        if (!q) return;
        const a = X(q[0]), b = X(q[1]), y = Y(want) + dy;
        if (dy > 0) { const half = wide(text, 500, 13) / 2 + 2; put(text, hold((Math.max(0, a) + Math.min(W, b)) / 2, half, W - half), y, "middle", cls); }
        else if (a <= 1 && b >= W - 1) put(text, 2, y, "start", cls);
        else if (a <= 1) put(text, 2, y, "start", cls);
        else if (b >= W - 1) put(text, W - 2, y, "end", cls);
        else put(text, (a + b) / 2, y, "middle", cls);
      };
      if (d.pu) { const q = pts.find((p, i) => i && p[1] >= v1 && pts[i - 1][1] < v1) || null, out = q ? q[0] : d.hi, i = pts.findIndex((p) => p[0] === out), a = pts[Math.max(0, i - 1)], b = pts[i], x = a && b && b[1] > a[1] ? a[0] + ((v1 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) : out; const at = X(x); if (W - at > 110) put("no cap", at + 12, Y(v1) + 8, "start", "is-up"); else put("no cap", Math.max(40, at - 10), Y(v1) + 8, "end", "is-up"); }
      else if (finite(d.mp)) label(d.mp, whole(d.mp), "is-" + toneOf(d.mp), -8);
      if (d.lu) put("no floor", W - 2, Y(v0) - 6, "end", "is-down");
      else if (finite(d.ml) && !narrow) label(d.ml, whole(d.ml), "is-" + toneOf(d.ml), 16);
      for (const v of grid) {
        const text = whole(v), q = { x0: W - 2 - wide(text), x1: W - 2, y0: Y(v) - 14, y1: Y(v) - 1 };
        if (tags.some((t) => q.x0 < t.x1 + 4 && t.x0 < q.x1 + 4 && q.y0 < t.y1 && t.y0 < q.y1)) continue;
        tags.push(q);
        s("text", { class: "lx-tx-3 po-y", x: W - 2, y: f1(Y(v) - 4), "text-anchor": "end", text }, svg);
      }
      const free = [];
      for (const b of d.be || []) {
        if (b < d.lo || b > d.hi) continue;
        const x = X(b), text = price(b), w = wide(text, 500) + 4, x0 = hold(x - w / 2, 0, W - w);
        s("circle", { cx: f1(x), cy: zero, r: 3.6, fill: hue("--lx-void"), stroke: hue("--white-hot"), "stroke-width": 1.4 }, svg);
        if (free.some((q) => x0 < q[1] + 4 && q[0] < x0 + w + 4)) continue;
        free.push([x0, x0 + w]);
        s("text", { class: "lx-tx-1 po-be", x: f1(x0 + w / 2), y: zero + 17, "text-anchor": "middle", text }, svg);
      }
      if (d.odds && dens) {
        const at = sides(runs, d.lo, d.hi), gain = d.odds, y = base - hl + (narrow ? 18 : 34);
        for (const [side, text, under, cls] of [[at, gain.win, gain.winSaid, "is-up"], [at === "left" ? "right" : "left", gain.lose, gain.loseSaid, "is-down"]]) {
          const g = s("g", { class: "po-odds " + cls }, svg), x = side === "left" ? 2 : W - 2, anchor = side === "left" ? "start" : "end";
          s("text", { class: "po-n", x, y, "text-anchor": anchor, text }, g);
          (narrow ? under.split(", ").slice(0, hl < 72 ? 1 : 2) : [under]).forEach((line, i) => s("text", { class: "lx-tx-3", x, y: y + 16 + 14 * i, "text-anchor": anchor, text: line }, g));
        }
      }
      if (pile && hl >= 92) for (const [n0, side] of [[pile.below, "left"], [pile.above, "right"]]) if (n0) {
        const text = side === "left" ? "\u2190 " + n0 + " more" : n0 + " more \u2192", w = wide(text) + 8, rise = pile.lights.reduce((m, l) => ((side === "left" ? l.x < w : l.x > W - w) ? Math.max(m, l.y + pile.step / 2) : m), 2 * Math.ceil(pile.step));
        if (base - rise - 17 > base - hl + 54) s("text", { class: "lx-tx-3 po-past", x: side === "left" ? 2 : W - 2, y: f1(base - rise - 6), "text-anchor": side === "left" ? "start" : "end", text }, svg);
      }
      over = s("g", { class: "po-over" }, svg);
      const scale = (v) => X(v);
      scale.inv = (px) => d.lo + (px / W) * (d.hi - d.lo);
      S.geo = { X: scale, Y, W, H, top, floor, base, zero, n, lights: pile ? pile.lights.length : 0, pile, v0, v1, runs, narrow };
      if (o.scale) o.scale(scale, W);
      mark();
    }

    function reading(x) {
      const d = S.d, v = valueAt(d.exp, x);
      return { x, exp: v, now: d.now ? valueAt(d.now, x) : null, above: d.p ? shareWhere(d.p, (q) => q >= x) : null };
    }

    function mark() {
      const g = S.geo;
      if (!over || !g) return;
      over.replaceChildren();
      if (S.at === null) return;
      const x = g.X(S.at), v = valueAt(S.d.exp, S.at), y = g.Y(hold(v, g.v0, g.v1));
      beam(over, `M${f1(x)} ${g.top - 6}V${g.base}`, { tone: "white", w: 1, k: 0.35 });
      point(over, x, y, { tone: v > 0 ? "up" : v < 0 ? "down" : "white", r: 3, k: 1 });
    }

    function look(x) {
      if (!S.d) return;
      S.at = x === null ? null : hold(x, S.d.lo, S.d.hi);
      mark();
      if (o.read) o.read(S.at === null ? null : reading(S.at));
    }

    const where = (e) => { const b = host.getBoundingClientRect(); return S.geo ? S.geo.X.inv(hold(e.clientX - b.left, 0, S.geo.W)) : null; };
    host.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch" || e.buttons) look(where(e)); });
    host.addEventListener("pointerdown", (e) => look(where(e)));
    host.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") look(null); });
    host.addEventListener("focusout", () => look(null));
    host.addEventListener("keydown", (e) => {
      const d = S.d;
      if (!d || e.target !== host) return;
      const from = S.at === null ? (finite(d.spot) ? d.spot : (d.lo + d.hi) / 2) : S.at, w = (d.hi - d.lo) / 100;
      const to = { ArrowRight: from + w, ArrowUp: from + w, ArrowLeft: from - w, ArrowDown: from - w, PageUp: from + 10 * w, PageDown: from - 10 * w, Home: d.lo, End: d.hi }[e.key];
      if (to !== undefined) { e.preventDefault(); look(to); return; }
      if (e.key === "Escape" && S.at !== null) { e.stopPropagation(); look(null); }
    });

    return Object.freeze({
      set(d) { S.d = d; if (S.at !== null && d) S.at = hold(S.at, d.lo, d.hi); if (own) own.set(paint); else own = stage(host, paint); if (S.at !== null && o.read && d) o.read(reading(S.at)); },
      look,
      get geo() { return S.geo; },
      get at() { return S.at; },
    });
  }

  function mini(svg, pts, W, H, o = {}) {
    const xs = pts.map((p) => p[0]), lo = xs[0], hi = xs[xs.length - 1], vs = pts.map((p) => p[1]);
    let v1 = Math.max(0, ...vs), v0 = Math.min(0, ...vs);
    if (o.pu && v0 < 0) v1 = Math.min(v1, -v0 * CAP);
    if (o.lu && v1 > 0) v0 = Math.max(v0, -v1 * CAP);
    const X = (v) => 1 + ((v - lo) / ((hi - lo) || 1)) * (W - 2), Y = (v) => H - 4 - ((v - v0) / ((v1 - v0) || 1)) * (H - 8), zero = Math.round(Y(0)) + 0.5, box = clip(svg, 0, 1, W, H - 2);
    s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, svg);
    if (finite(o.spot) && o.spot > lo && o.spot < hi) s("path", { class: "lx-rule-m", d: `M${Math.round(X(o.spot)) + 0.5} 3V${H - 3}` }, svg);
    for (const r of split(pts)) {
      const line = pathOf(r.pts.map((p) => [X(p[0]), Y(p[1])])), tone = toneOf(r.sign);
      s("path", { d: line + `L${f1(X(r.pts[r.pts.length - 1][0]))} ${zero}L${f1(X(r.pts[0][0]))} ${zero}Z`, fill: hue(tone), "fill-opacity": r.sign > 0 ? 0.16 : 0.09, "clip-path": box }, svg);
      beam(svg, line, { tone, w: 1.4, k: r.sign > 0 ? 0.7 : 0.35, clip: box });
    }
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { payoffScene: Object.freeze({ scene, mini, whole, ...pure }) }));
})();
