(() => {
  "use strict";
  const UI = window.FlowsUI, X = UI && UI.lux, scene = UI && UI.payoffScene;
  if (!X || !scene || !UI.viewKit || UI.viewStage) return;
  const { s, F, clamp } = UI, { hue, hot, f1, toneOf } = X, K = UI.viewKit;
  const HALO = Object.freeze([[6.5, 0.035], [3.4, 0.08], [2, 0.16]]), TONES = Object.freeze(["ice", "white", "up", "down"]);
  const FONT = Object.freeze({ s: "400 11px ", m: "500 13px ", n: "500 11px " }), { layout } = K;

  function create(host, canvas) {
    const g = canvas.getContext("2d"), svg = s("svg", { class: "vw-svg", "aria-hidden": "true", focusable: "false" });
    canvas.after(svg);
    const under = s("g", { class: "vw-lines" }, svg), over = s("g", { class: "vw-texts" }, svg);
    let L = layout(320, 320), dpr = 1, part = 1, drawn = [0, 0], n = 0, lo = 1, hi = 2, S = new Float64Array(0), sprites = null, last = null;
    let market = S, yours = S, pay = S, ideal = S, texts = [];
    const widths = new Map(), face = getComputedStyle(document.body).fontFamily, pen = document.createElement("canvas").getContext("2d");
    const wide = (text, font = "s") => { const key = font + text; if (!widths.has(key)) { pen.font = FONT[font] + face; widths.set(key, pen.measureText(text).width); } return widths.get(key); };

    const xOf = (p) => (p - lo) / (hi - lo) * L.W, priceAt = (x) => lo + x / L.W * (hi - lo), px = (i) => L.W * i / n;
    const at = (ys, x) => { const k = clamp(x / L.W * n, 0, n), i = Math.min(n - 1, Math.floor(k)); return ys[i] + (ys[i + 1] - ys[i]) * (k - i); };

    function resize() {
      const W = Math.max(1, Math.round(host.clientWidth)), H = Math.max(1, Math.round(host.clientHeight));
      dpr = Math.min(W * H > 1.6e6 ? 1.5 : 2, window.devicePixelRatio || 1);
      const w = Math.round(W * dpr), h = Math.round(H * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
      L = layout(W, H, part);
      n = Math.max(64, Math.round(W / (L.phone ? 2 : 4)));
      [S, market, yours, pay, ideal] = Array.from({ length: 5 }, () => new Float64Array(n + 1));
      range(lo, hi);
      return L;
    }
    function range(a, b) { lo = a; hi = b; for (let i = 0; i <= n; i++) S[i] = lo + (hi - lo) * i / n; }

    function trace(ys, from = 0, to = n) { const p = new Path2D(); p.moveTo(px(from), ys[from]); for (let i = from + 1; i <= to; i++) p.lineTo(px(i), ys[i]); return p; }
    function beam(path, tone, w, k, a = 1) {
      if (!(a > 0.01)) return;
      g.lineJoin = g.lineCap = "round";
      if (k > 0) for (const [m, y] of HALO) { g.strokeStyle = hue(tone); g.globalAlpha = y * (0.35 + 0.65 * k) * a; g.lineWidth = w * m; g.stroke(path); }
      g.strokeStyle = k > 0 ? hot(tone) : hue(tone); g.globalAlpha = a; g.lineWidth = w; g.stroke(path);
      g.globalAlpha = 1;
    }
    function lamps(r) {
      const key = [f1(r), dpr, ...TONES.map(hot)].join();
      if (sprites && sprites.key === key) return sprites;
      const size = r * 5.8 + 2, make = (tone, hollow) => {
        const c = document.createElement("canvas"), k = c.getContext("2d");
        c.width = c.height = Math.ceil(size * dpr);
        k.setTransform(dpr, 0, 0, dpr, 0, 0);
        X.light(k, size / 2, size / 2, r, { tone, k: 1, hollow });
        return c;
      };
      sprites = { key, size, ring: make("ice", true) };
      for (const t of TONES) sprites[t] = make(t, false);
      return sprites;
    }

    function lights(o) {
      const p = o.pitch, set = K.lattice({ W: L.W, p, count: o.count, mine: o.mine, market: o.market }), own = lamps(p * 0.34), half = own.size / 2;
      g.save();
      g.globalCompositeOperation = "lighter";
      for (const c of set.cols) {
        const v = o.shown > 0.5 ? o.value(clamp(priceAt(c.x), lo, hi)) : null, tone = v === null ? o.idle : Math.abs(v) < 0.5 ? "white" : v > 0 ? "up" : "down", k = v === null ? 0.72 : 0.6 + 0.4 * Math.min(1, Math.abs(v) / o.big);
        const x = c.x - half, top = Math.ceil(c.has - 0.04);
        for (let r = 0; r < top; r++) { g.globalAlpha = k * clamp(c.has - r, 0, 1); g.drawImage(own[tone], x, L.base - (r + 0.5) * p - half, own.size, own.size); }
        for (let r = top; r < c.had - 0.04; r++) { g.globalAlpha = 0.3 * clamp(c.had - r, 0, 1); g.drawImage(own.ring, x, L.base - (r + 0.5) * p - half, own.size, own.size); }
      }
      g.restore();
      return set;
    }

    function clear(y0, tall) {
      g.beginPath(); g.rect(0, y0, L.W, tall);
      for (const t of texts) { if (t.dot || t.big) continue; const q = boxOf(t); if (q.y1 > y0 && q.y0 < y0 + tall) g.rect(q.x0 - 5, q.y0 - 1, q.x1 - q.x0 + 10, q.y1 - q.y0 + 2); }
      g.clip("evenodd");
    }
    function payoff(o, i0, i1) {
      const zero = o.zero, y0 = L.payTop - 8, tall = L.foot - y0;
      g.save();
      g.beginPath(); g.rect(0, y0, L.W, tall); g.clip();
      if (o.shown > 0.01) for (const [tone, a, b] of [["up", y0, zero], ["down", zero, L.payBot + 6]]) {
        if (!(b > a)) continue;
        const fill = g.createLinearGradient(0, a, 0, b), side = tone === "up";
        fill.addColorStop(side ? 0 : 1, hue(tone)); fill.addColorStop(side ? 1 : 0, "transparent");
        g.save();
        g.beginPath(); g.rect(0, a, L.W, b - a); g.clip();
        const area = trace(pay); area.lineTo(L.W, zero); area.lineTo(0, zero); area.closePath();
        g.globalAlpha = 0.17 * o.shown; g.fillStyle = fill; g.fill(area);
        g.restore();
      }
      if (o.ideal > 0.01) {
        g.save();
        clear(y0, tall);
        if (i1 > i0) beam(trace(ideal, i0, i1), "white", 1.1, 0.12, 0.5 * o.ideal);
        g.setLineDash([0.5, 4.5]);
        for (const [a, b] of [[0, i0], [i1, n]]) if (b - a > 1) beam(trace(ideal, a, b), "white", 1.3, 0, 0.5 * o.ideal);
        g.restore();
      }
      if (o.shown > 0.01) for (const [tone, a, b] of [["up", y0, zero], ["down", zero, L.payBot + 6]]) {
        if (!(b > a)) continue;
        g.save();
        g.beginPath(); g.rect(0, a - (tone === "up" ? 8 : 0), L.W, b - a + 8); g.clip();
        beam(trace(pay), tone, 2, tone === "up" ? 1 : 0.7, o.shown);
        g.restore();
      }
      g.restore();
    }

    const wider = (q, d) => ({ x0: q.x0 - d, x1: q.x1 + d, y0: q.y0 - d, y1: q.y1 + d });
    const meets = (q, t) => q.x0 < t.x1 + 5 && t.x0 < q.x1 + 5 && q.y0 < t.y1 + 1 && t.y0 < q.y1 + 1;
    const toll = (q, wall, said = []) => (q.x0 < -1 || q.x1 > L.W + 1 ? 16 : 0) + (said.some((t) => meets(q, boxOf(t))) ? 8 : 0) + (lineBox(yours, q) ? 4 : 0) + (lineBox(market, q) ? 2 : 0) + (wall !== null && wall > q.x0 - 3 && wall < q.x1 + 3 ? 1 : 0);
    const lineBox = (ys, q) => { const a = Math.max(ys === ideal ? drawn[0] : 0, Math.floor(q.x0 / L.W * n)), b = Math.min(ys === ideal ? drawn[1] : n, Math.ceil(q.x1 / L.W * n)); for (let i = a; i <= b; i++) { const y = ys[i], z = ys[Math.min(n, i + 1)]; if (Math.max(y, z) > q.y0 && Math.min(y, z) < q.y1) return true; } return false; };
    const boxOf = (t) => { const w = t.w, x0 = t.anchor === "start" ? t.x : t.anchor === "end" ? t.x - w : t.x - w / 2, h = t.big || (t.font === "m" ? 13 : 11); return { x0, x1: x0 + w, y0: t.y - h + 1, y1: t.y + 3 }; };
    function chances(odds) {
      const size = L.phone ? 22 : 34, y = L.top + (L.phone ? 6 : 8);
      return (odds || []).flatMap((q) => {
        const left = q.side === "left", at = { x: left ? 0 : L.W, anchor: left ? "start" : "end" }, lines = L.phone ? q.said.split(L.W < 300 ? /[;,] / : "; ") : [q.said];
        return [{ ...at, text: q.text, y, cls: "vw-n is-" + q.tone + (L.phone ? " is-s" : ""), id: "odds-" + q.tone, w: q.text.length * size * 0.56, big: size }, ...lines.map((text, i) => ({ ...at, text, y: y + 16 + 14 * i, cls: "lx-tx-3", id: "odds-said", w: wide(text) }))];
      });
    }

    function fall(x, y0, y1, gaps) {
      let d = "", y = y0;
      for (const q of gaps.filter((b) => b.x0 - 3 < x && b.x1 + 3 > x && b.y1 > y0 && b.y0 < y1).sort((a, b) => a.y0 - b.y0)) { if (q.y0 - 3 > y) d += `M${x} ${f1(y)}V${f1(q.y0 - 3)}`; y = Math.max(y, q.y1 + 3); }
      return y < y1 ? d + `M${x} ${f1(y)}V${f1(y1)}` : d;
    }

    function words(o) {
      const list = [], rules = [], taken = [];
      const free = (q, lines) => q.x0 > -1 && q.x1 < L.W + 1 && !taken.some((t) => meets(q, t)) && !(lines || []).some((ys) => lineBox(ys, wider(q, 2)));
      const put = (t, lines, spots) => {
        const w = wide(t.text, t.font);
        for (const spot of spots || [{}]) { const m = { anchor: "middle", ...t, ...spot, w }, q = boxOf(m); if (!t.sure && !free(q, lines)) continue; taken.push(q); list.push(m); return m; }
        return null;
      };
      for (const b of o.keep || []) taken.push(b);

      const lanes = [[], [], []], seen = o.flags.filter((f) => f.at >= lo && f.at <= hi).sort((a, b) => a.rank - b.rank), main = seen.find((f) => f.now), mid = main ? xOf(main.at) : L.W / 2;
      for (const f of seen) {
        const w = wide(f.text, f.now ? "n" : "s"), x = xOf(f.at), aside = x < mid ? -1 : 1, fits = (side) => (side < 0 ? x - w - 6 >= 0 : x + w + 6 <= L.W), side = f.now ? 0 : fits(aside) ? aside : -aside, left = side === 0 ? clamp(x - w / 2, 0, L.W - w) : side < 0 ? x - w - 5 : x + 5;
        const row = lanes.findIndex((r) => r.every(([a, b]) => left + w + 6 < a || left - 6 > b));
        if (row < 0) continue;
        lanes[row].push([left, left + w]);
        const y = 11 + row * 14;
        put({ text: f.text, x: left, anchor: "start", y, cls: f.now ? "lx-tx-1" : "lx-tx-3", font: f.now ? "n" : "s", id: f.id, sure: true });
        rules.push({ cls: f.now ? "vw-now" : "lx-ref", d: f.now ? fall(Math.round(x) + 0.5, y + 5, L.foot, o.keep || []) : `M${Math.round(x) + 0.5} ${y - 9}V${L.base}`, id: f.id });
      }

      rules.push({ cls: "lx-rule-l", d: `M0 ${L.base + 0.5}H${L.W}` }, { cls: "lx-rule-l", d: `M0 ${L.foot + 0.5}H${L.W}` });
      if (o.shown > 0.5 || o.ideal > 0.5) rules.push({ cls: "lx-rule-l", d: `M0 ${Math.round(o.zero) + 0.5}H${L.W}` });
      for (const v of scene.ticksOf(lo, hi, Math.max(3, Math.floor(L.W / (L.phone ? 78 : 110))))) {
        const x = xOf(v), half = wide(F.strike(v)) / 2;
        if (x < half - 1 || x > L.W - half + 1) continue;
        rules.push({ cls: "lx-rule-m", d: `M${Math.round(x) + 0.5} ${L.foot + 1}v4` });
        put({ text: F.strike(v), x: clamp(x, half, L.W - half), y: L.foot + 17, cls: "lx-tx-3", id: "tick" });
      }

      for (const t of chances(o.odds)) { list.push(t); taken.push(boxOf(t)); }

      if (o.shown > 0.5 || o.ideal > 0.5) {
        const beamAt = o.flags.find((f) => f.now), wall = beamAt ? xOf(beamAt.at) : -99;
        taken.push({ x0: wall - 1, x1: wall + 1, y0: L.top, y1: L.foot }, { x0: 0, x1: L.W, y0: o.zero - 1, y1: o.zero + 1 });
        const both = [...(o.shown > 0.5 ? [pay] : []), ...(o.ideal > 0.5 ? [ideal] : [])], line = (t) => put({ font: "m", ...t }, both, t.spots) || put({ font: "m", ...t }, null, t.spots);
        for (const b of o.evens) if (b.at >= lo && b.at <= hi) {
          const x = xOf(b.at), text = F.px(b.at), right = { x: x + 7, anchor: "start" }, left = { x: x - 7, anchor: "end" }, low = o.zero + 16, high = o.zero - 8, t = { text, cls: "lx-tx-1", font: "n", id: "breakeven" };
          list.push({ dot: true, x, y: o.zero, id: "even" });
          const spots = b.up ? [{ ...right, y: low }, { ...left, y: high }, { x, y: low + 2 }, { x, y: high - 4 }] : [{ ...left, y: low }, { ...right, y: high }, { x, y: low + 2 }, { x, y: high - 4 }];
          if (!put(t, both, spots)) put(t, null, spots);
        }
        for (const t of o.tags) {
          const a = clamp(xOf(t.a), 0, L.W), b = clamp(xOf(t.b), 0, L.W), y = o.levelY(t.value), gain = t.value > 0, w = wide(t.text, "m"), near = gain ? y - 8 : y + 16, far = gain ? y + 18 : y - 8, at0 = (x) => clamp(x, w / 2, L.W - w / 2);
          line({ text: t.text, cls: "vw-tag is-" + t.tone, id: t.id, y: near, spots: t.open ? [18, 30, -8, 44, 60].flatMap((dy) => [10, 26, 46, 70].map((dx) => ({ x: at0(t.right ? a + dx + w / 2 : a - dx - w / 2), y: Math.max(L.payTop + 4, y + dy) })).concat([12, 30, 52].map((dx) => ({ x: at0(t.right ? a - dx - w / 2 : a + dx + w / 2), y: Math.max(L.payTop + 4, y + dy - 14) })))) : [near, far].flatMap((v) => [0.5, 0.15, 0.85, 0.3, 0.7].map((u) => ({ x: at0(a + (b - a) * u), y: v }))).concat([{ x: b + 9, y: y + 4, anchor: "start" }, { x: a - 9, y: y + 4, anchor: "end" }]) });
        }
        for (const v of o.dollars) {
          const y = o.levelY(v);
          if (y < L.payTop - 2 || y > L.payBot) continue;
          rules.push({ cls: "lx-hair", d: `M0 ${Math.round(y) + 0.5}H${L.W}` });
          put({ text: o.unit(v), x: L.W, y: y - 4, anchor: "end", cls: "lx-tx-3", id: "dollar" }, both, [{}, { y: y + 12 }]);
        }
        if (o.ideal > 0.5) {
          const spots = [], beside = [], inline = [], name = (text) => ({ text, cls: "lx-tx-2", id: "ideal" }), near = () => spots.map(held).concat(beside), held = (q) => ({ ...q, x: clamp(q.x, 34, L.W - 34) }), [a, b] = drawn.map((i) => i / n * L.W);
          for (const [up, down] of [[8, 16], [14, 22], [22, 30]]) for (const u of [0.14, 0.86, 0.22, 0.78, 0.3, 0.7, 0.38, 0.62, 0.06, 0.94]) { const x = a + (b - a) * u, y = at(ideal, x); if (y < L.payTop + 6 || y > L.payBot) continue; for (const v of [y - up, y + down]) if (v > L.payTop + 6 && v < L.payBot + 5) spots.push({ x, y: v }); if (up === 8) { inline.push({ x, y: y + 4 }); beside.push({ x: x - 9, y: y + 4, anchor: "end" }, { x: x + 9, y: y + 4, anchor: "start" }); } }
          put(name("ideal payoff"), both, near()) || put(name("ideal"), both, near()) || put(name("ideal payoff"), o.shown > 0.5 ? [pay] : null, inline.map(held));
        }
      }
      for (const [side, count] of [["left", o.set.below], ["right", o.set.above]]) {
        const v = Math.round(count);
        if (v < 1) continue;
        const left = side === "left", text = left ? "\u2190 " + v + " more" : v + " more \u2192", w = wide(text) + 8, over = (...lines) => Math.min(L.base - 8, Math.min(...lines.flatMap((ys) => [0, w / 2, w].map((d) => at(ys, left ? d : L.W - d)))) - o.pitch - 6), both = over(yours, market);
        put({ text, x: left ? 0 : L.W, anchor: left ? "start" : "end", cls: "lx-tx-3", id: "more-" + side }, [market, yours], [over(yours), ...[0, 14, 28, 42, 56].map((d) => both - d)].map((y) => ({ y })));
      }
      if (o.hover !== null) { const x = xOf(o.hover); rules.push({ cls: "vw-hover", d: `M${f1(x)} ${L.top - 14}V${L.foot}` }); }
      write(under, rules, "path");
      texts = list;
      const plain = list.filter((t) => !t.dot), dots = list.filter((t) => t.dot);
      write(under, dots, "circle");
      write(over, plain, "text");
    }

    function write(box, rows, tag) {
      const pool = box.pool || (box.pool = {}), own = pool[tag] || (pool[tag] = new Map()), used = new Map();
      for (const r of rows) {
        const cls = tag === "circle" ? "vw-even" : r.cls + (r.font === "n" ? " is-n" : ""), all = own.get(cls) || own.set(cls, []).get(cls), i = used.get(cls) || 0;
        used.set(cls, i + 1);
        if (i === all.length) { all.push(s(tag, { class: cls }, box)); all[i].had = {}; }
        const el = all[i], had = el.had, want = tag === "path" ? { d: r.d } : tag === "circle" ? { cx: f1(r.x), cy: f1(r.y), r: 3.6 } : { x: f1(r.x), y: f1(r.y), "text-anchor": r.anchor, "data-id": r.id || "" };
        if (had.away) { el.removeAttribute("visibility"); had.away = false; }
        for (const k of Object.keys(want)) if (had[k] !== want[k]) { el.setAttribute(k, want[k]); had[k] = want[k]; }
        if (tag === "text" && el.textContent !== r.text) el.textContent = r.text;
      }
      for (const [cls, all] of own) for (let i = used.get(cls) || 0; i < all.length; i++) if (!all[i].had.away) { all[i].setAttribute("visibility", "hidden"); all[i].had.away = true; }
    }

    function past(ys, labels, paint) {
      g.save();
      for (const q of labels) if (lineBox(ys, wider(q, 2))) { g.beginPath(); g.rect(0, 0, L.W, L.H); g.rect(q.x0 - 3, q.y0 - 2, q.x1 - q.x0 + 6, q.y1 - q.y0 + 4); g.clip("evenodd"); }
      paint();
      g.restore();
    }

    function draw(o) {
      last = o;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, L.W, L.H);
      o.set = lights(o);
      const i0 = clamp(Math.ceil(xOf(o.quoted[0]) / L.W * n), 0, n), i1 = clamp(Math.floor(xOf(o.quoted[1]) / L.W * n), 0, n);
      past(market, o.labels, () => {
        if (i0 > 0) beam(trace(market, 0, i0), "ice", 1.3, 0, 0.45);
        if (i1 < n) beam(trace(market, i1, n), "ice", 1.3, 0, 0.45);
        if (i1 > i0) beam(trace(market, i0, i1), "ice", 1.3, 0.5);
      });
      past(yours, o.labels, () => beam(trace(yours), "white", 1.8, 1, o.own));
      drawn = [i0, i1];
      words(o);
      payoff(o, i0, i1);
      if (o.hover !== null && o.shown > 0.5) { const x = xOf(o.hover), v = o.value(o.hover); g.save(); g.fillStyle = hot(toneOf(v)); g.beginPath(); g.arc(x, at(pay, x), 3, 0, 2 * Math.PI); g.fill(); g.restore(); }
    }

    return Object.freeze({
      resize, range, draw, split(k) { if (k !== part) { part = k; L = layout(L.W, L.H, k); } }, xOf, priceAt, at, wide, toll, chances,
      get layout() { return L; }, get count() { return n; }, get prices() { return S; }, get span() { return [lo, hi]; },
      get market() { return market; }, get yours() { return yours; }, get pay() { return pay; }, get ideal() { return ideal; },
      get texts() { return texts.filter((t) => !t.dot).map((t) => ({ text: t.text, id: t.id, cls: t.cls, ...boxOf(t) })); }, get frame() { return last; },
      repaint() { widths.clear(); sprites = null; },
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { viewStage: Object.freeze({ create }) }));
})();
