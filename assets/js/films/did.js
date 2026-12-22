(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, scatter, fixed, signed, math: { mean, variance, tOut } } = L;
  const N = 40, T = 12, LAW = 6, SEED = "did 40";
  const COMMON = [0, 1.2, 0.5, 1.7, 2.5, 1.6, 2.3, 3.5, 2.8, 4.1, 4.8, 4.2];
  const EFFECT = [1.1, 1.9, 2.5, 2.9, 3.2, 3.3];
  const one = (v) => Math.round(v * 10) / 10;

  function world() {
    const r = L.rng(SEED), shops = [];
    for (const g of [1, 0]) for (let i = 0; i < N; i++) {
      const own = (g ? 19.5 : 14.5) + 1.5 * r.normal();
      shops.push({ g, y: COMMON.map((c, t) => one(own + c + (g && t >= LAW ? EFFECT[t - LAW] : 0) + 1.2 * r.normal())) });
    }
    return shops;
  }

  function study(shops) {
    const A = shops.filter((s) => s.g), B = shops.filter((s) => !s.g), line = (S) => COMMON.map((_, t) => mean(S.map((s) => s.y[t])));
    const a = line(A), b = line(B), crit = tOut(0.95, A.length + B.length - 2);
    const over = (y, from, to) => mean(y.slice(from, to));
    const gap = over(a, 0, LAW) - over(b, 0, LAW), stray = Math.max(...a.slice(0, LAW).map((v, t) => Math.abs(v - b[t] - gap)));
    const twice = (change) => {
      const p = A.map(change), q = B.map(change), est = mean(p) - mean(q), se = Math.sqrt(variance(p) / p.length + variance(q) / q.length);
      return { est, se, lo: est - crit * se, hi: est + crit * se };
    };
    const dates = [null, 1, 2, 3, 4, 5, 6].map((d) => { if (!d) return null; const end = d === LAW ? T : LAW; return twice((s) => over(s.y, d, end) - over(s.y, 0, d)); });
    const path = (bend) => b.map((v, t) => v + gap + (t >= LAW ? bend * (t - LAW + 1) / (T - LAW) : 0));
    const effect = (bend) => { const p = path(bend); return mean(a.slice(LAW).map((v, i) => v - p[LAW + i])); };
    const quarters = COMMON.map((_, t) => (t === LAW - 1 ? { est: 0, se: 0, lo: 0, hi: 0 } : twice((s) => s.y[t] - s.y[LAW - 1])));
    const leads = quarters.slice(0, LAW - 1), lags = quarters.slice(LAW);
    return {
      a, b, gap, stray, crit, dates, path, effect, quarters, did: dates[LAW],
      gainA: over(a, LAW, T) - over(a, 0, LAW), gainB: over(b, LAW, T) - over(b, 0, LAW), even: effect(0) / (effect(0) - effect(1)),
      held: leads.filter((q) => q.lo <= 0 && q.hi >= 0).length, clear: lags.filter((q) => q.lo > 0).length, grows: lags.every((q, i) => !i || q.est >= lags[i - 1].est),
    };
  }

  const make = () => { const shops = world(); return { shops, q: study(shops) }; };
  const LO = 10.8, HI = 30.6, DLO = -1.5, DHI = 4.5, COUNT = ["No", "One", "Two", "Three", "Four", "Five"];

  function plane(box, span = T) {
    const X = (t) => box.x + (t + 0.5) / span * box.w, Y = (v) => box.y + (HI - v) / (HI - LO) * box.h, D = (v) => box.y + (DHI - v) / (DHI - DLO) * box.h;
    return { X, Y, D, w: box.phone ? 1.2 : box.W > 2000 ? 2.4 : 1.7, r: box.phone ? 2 : box.W > 2000 ? 4.6 : 3.2 };
  }
  const run = (y, c, upto, up = 0) => { const pts = []; for (let t = 0; t <= Math.min(T - 1, Math.floor(upto)); t++) pts.push([c.X(t), c.Y(y[t] + up)]); const t = Math.floor(upto); if (t < T - 1 && upto > t) pts.push([mix(c.X(t), c.X(t + 1), upto - t), c.Y(mix(y[t], y[t + 1], upto - t) + up)]); return pts; };
  const at = (y, u) => { const t = Math.min(T - 1, Math.floor(u)); return t < T - 1 ? mix(y[t], y[t + 1], u - t) : y[t]; };
  function threads(p, s, c, upto, k, group, g) {
    p.as(group);
    const n = Math.ceil(upto);
    s.shops.forEach((shop, i) => { if (shop.g !== g) return; for (let t = 0; t < n; t++) { const u = Math.min(1, upto - t); p.mark(c.X(t), c.Y(shop.y[t]), mix(c.X(t), c.X(t + 1), u), c.Y(mix(shop.y[t], shop.y[t + 1], u)), 0.5, k, 0, 0, 0, 0); } });
  }
  function means(p, s, c, upto, o = {}) {
    const q = s.q, dots = (y, k, name) => { p.as(name); for (let t = 0; t <= upto + 1e-6; t++) p.point(c.X(t), c.Y(y[t]), { r: c.r * 0.72, k }); };
    if (o.a !== 0) { p.as("A").path(run(q.a, c, upto), { w: c.w, k: 0.8 * (o.a === undefined ? 1 : o.a) }); dots(q.a, 0.7 * (o.a === undefined ? 1 : o.a), "dotA"); }
    if (o.b !== 0) { p.as("B").path(run(q.b, c, upto, o.lift || 0), { w: c.w * 0.85, k: 0.5 * (o.b === undefined ? 1 : o.b) }); p.as("dotB"); for (let t = 0; t <= upto + 1e-6; t++) p.point(c.X(t), c.Y(q.b[t] + (o.lift || 0)), { r: c.r * 0.6, k: 0.5 * (o.b === undefined ? 1 : o.b) }); }
  }
  function quartersAt(p, box, c, n = T, first = 0) { for (let t = first; t < n; t++) if (!box.phone || n === LAW || t % 2 === (n === T ? 1 : 0)) p.label("t" + t, c.X(t), box.foot, t === n - 1 && !box.phone ? "quarter " + (t + 1) : String(t + 1), { align: "c" }); }
  const law = (p, box, c, k = 1, when = LAW) => { const x = (c.X(when - 1) + c.X(when)) / 2; p.as("law", { from: null }).beam(x, box.y + box.h * (1 - k), x, box.y + box.h, { tone: "amber", w: box.phone ? 0.8 : 1, k: 0.62 }); return x; };
  const less = (v, d = 1) => fixed(Math.abs(v), d);

  const pictures = [
    {
      id: "step", hold: 9500, after: 300,
      start: { lift: 0 },
      drive: { walk: [[500, 0], [2500, 5, "line"]], crowd: [[2300, 0], [3400, 1]], join: [[2700, 0], [3700, 1]], other: [[3500, 0], [4700, 1]], rung: [[4700, 0], [5900, 1]] },
      kind: (s) => (s.rung > 0 ? "Region A less region B" : "One shop"),
      figure: (s) => { if (!s.rung) return fixed(s.shops[0].y[Math.round(s.walk)], 1); const v = s.q.gap - s.lift; return s.held ? fixed(v, 1) : fixed(s.q.gap, 1); },
      say: (s) => (!s.rung ? "Its staff, quarter by quarter." : !s.held ? "The two regions walk in step: the gap barely moves." : Math.abs(s.q.gap - s.lift) < 0.05 ? "Lifted by " + fixed(s.lift, 1) + ", region B lies on region A." : "Now " + less(s.q.gap - s.lift) + " apart, and still in step."),
      note: (s) => (s.held ? "Levels may differ. The method only asks for the same steps." : "For six quarters it stays within " + fixed(s.q.stray, 2) + " of its mean. Simulated: forty shops a region."),
      draw(p, s, box) {
        const c = plane(box, LAW), q = s.q, me = s.shops[0].y, up = s.lift;
        quartersAt(p, box, c, LAW);
        if (s.crowd > 0) threads(p, s, c, LAW - 1, 0.16 * s.crowd, "threadA", 1);
        if (s.other > 0) threads(p, s, c, LAW - 1, 0.13 * s.other * (s.held ? 0.35 : 1), "threadB", 0);
        p.as("own").path(run(me, c, s.walk), { w: c.w * 0.7, k: mix(0.75, 0.2, s.crowd) });
        means(p, s, c, LAW - 1, { a: s.crowd, b: s.other, lift: up });
        if (s.rung > 0) { p.as("rung", { from: null }); for (let t = 0; t < LAW; t++) { const k = clamp(s.rung * 1.8 - t * 0.16, 0, 1), y0 = c.Y(q.b[t] + up), y1 = c.Y(q.a[t]); p.beam(c.X(t), y0, c.X(t), mix(y0, y1, ease(k)), { w: box.phone ? 0.9 : 1.2, k: 0.42 * Math.min(1, Math.abs(q.gap - up) / 2 + 0.2) }); } }
        if (s.other > 0.5) { p.label("a", c.X(LAW - 1), c.Y(q.a[LAW - 1]) - 14, "region A", { align: "r", up: true, hot: true }); p.label("b", c.X(LAW - 1), c.Y(q.b[LAW - 1] + up) + 12, "region B", { align: "r" }); }
        p.me(c.X(s.walk), c.Y(mix(at(me, s.walk), at(q.a, s.walk), s.join)));
      },
      touch: { key: "lift", min: 0, max: 8, step: 0.1, back: true, after: 5900, label: "Lift region B", hint: "Lift region B", text: (s) => "lifted by " + fixed(s.lift, 1), at: (s, box) => { const c = plane(box, LAW); return [c.X(LAW - 1), c.Y(s.q.b[LAW - 1] + s.lift)]; }, of: (x, y, s, box) => HI - (y - box.y) / box.h * (HI - LO) - s.q.b[LAW - 1] },
    },
    {
      id: "law", kind: "Region A, after less before",
      drive: { span: [[200, LAW], [1500, T]], law: [[1100, 0], [1700, 1]], go: [[1600, LAW - 1], [4200, T - 1, "line"]], level: [[4100, 0], [5200, 1]] },
      figure: (s) => { const n = Math.floor(s.go + 1e-6), v = n < LAW ? 0 : mean(s.q.a.slice(LAW, n + 1)) - mean(s.q.a.slice(0, LAW)); return { text: signed(v, 1), tone: v > 0.05 ? "up" : "" }; },
      say: (s) => "A law passes in region A. Its shops gain " + fixed(s.q.gainA, 1) + ".",
      note: (s) => "Region B passed no law, and its shops gained " + fixed(s.q.gainB, 1) + " as well.",
      draw(p, s, box) {
        const c = plane(box, s.span), q = s.q;
        quartersAt(p, box, c, s.span > 11.5 ? T : LAW);
        threads(p, s, c, s.go, 0.1, "threadA", 1); threads(p, s, c, s.go, 0.08, "threadB", 0);
        means(p, s, c, s.go);
        if (s.law > 0) { const x = law(p, box, c, s.law); if (s.law > 0.9) p.label("law", x, box.y - 4, "the law", { align: "c", up: true, tone: "amber" }); }
        if (s.level > 0) for (const [y, g, name, tone] of [[q.a, q.gainA, "A", "up"], [q.b, q.gainB, "B", "white"]]) {
          const y0 = mean(y.slice(0, LAW)), y1 = mean(y.slice(LAW)), x0 = c.X(-0.3), xm = (c.X(LAW - 1) + c.X(LAW)) / 2, x1 = c.X(T - 0.7);
          p.as("level" + name, { from: null }).hairline(x0, c.Y(y0), mix(x0, x1, s.level), c.Y(y0), { k: 0.34 }).hairline(xm, c.Y(y1), mix(xm, x1, s.level), c.Y(y1), { k: 0.34 });
          const x = c.X(T - 0.72);
          p.as("gain" + name, { from: null }).beam(x, c.Y(y0), x, mix(c.Y(y0), c.Y(y1), s.level), { tone, w: box.phone ? 1.6 : 2.4, k: name === "A" ? 0.85 : 0.5 });
          p.label("gain" + name, x - (box.phone ? 7 : 12), (c.Y(y0) + c.Y(y1)) / 2, signed(g, 1), { align: "r", mid: true, fig: true, tone, k: s.level });
        }
        p.me(c.X(s.go), c.Y(at(q.a, s.go)));
      },
    },
    {
      id: "path", kind: "The path nobody saw", hold: 9000,
      start: { bend: 0 }, drive: { lift: [[500, 0], [2100, 1]], fill: [[2300, 0], [4200, 1]] },
      at(s) { s.e = s.q.effect(s.bend); },
      figure: (s) => ({ text: signed(s.e, 1), tone: s.e > 0.05 ? "up" : s.e < -0.05 ? "down" : "" }),
      say: (s) => (!s.held || Math.abs(s.bend) < 0.05 ? "If both would have kept step, the law added " + fixed(s.e, 1) + "." : Math.abs(s.e) < 0.05 ? "Had A drifted up " + fixed(s.bend, 1) + " anyway, the law did nothing." : "Had A drifted " + (s.bend > 0 ? "up " : "down ") + less(s.bend) + " anyway, the law " + (s.e > 0 ? "added " : "took ") + less(s.e) + "."),
      note: (s) => signed(s.q.gainA, 1) + " less " + signed(s.q.gainB, 1) + ". No data can check the dashed path: it is an assumption.",
      draw(p, s, box) {
        const c = plane(box), q = s.q, path = q.path(s.bend), up = q.gap * s.lift, y = (t) => (t < LAW ? q.b[t] + up : mix(q.b[t] + up, path[t], s.lift));
        quartersAt(p, box, c);
        threads(p, s, c, T - 1, 0.07, "threadA", 1); threads(p, s, c, T - 1, 0.05, "threadB", 0);
        const x = law(p, box, c); p.label("law", x, box.y - 4, "the law", { align: "c", up: true, tone: "amber" });
        if (s.fill > 0) {
          p.as("effect", { from: null });
          const gap = box.phone ? 2.8 : box.W > 2000 ? 6 : 4.4, x0 = c.X(LAW - 1), x1 = c.X(T - 1), end = mix(x0, x1, s.fill), all = Array.from({ length: T }, (_, t) => y(t));
          for (let px = x0 + gap; px <= end; px += gap) { const u = LAW - 1 + (px - x0) / (x1 - x0) * (T - LAW), a = at(q.a, u), b = at(all, u), d = a - b; p.mark(px, c.Y(b), px, c.Y(a), box.phone ? 0.7 : 1, 0.12 + 0.5 * Math.min(1, Math.abs(d) / 4), 0.03 + 0.18 * Math.min(1, Math.abs(d) / 4), 0, d >= 0 ? 2 : 3, 0); }
        }
        means(p, s, c, T - 1, { b: 0.7 });
        p.as("ghost", { from: "B" });
        const dash = box.phone ? 5 : box.W > 2000 ? 12 : 8;
        for (let t = 0; t < T - 1; t++) { const xa = c.X(t), ya = c.Y(y(t)), xb = c.X(t + 1), yb = c.Y(y(t + 1)); p.dash(xa, ya, xb, yb, { on: dash, off: dash * 0.75, w: box.phone ? 1 : 1.5, tone: "ice", k: 0.85 }); }
        if (s.lift > 0.9 && !s.held) p.label("ghost", c.X(T - 1), c.Y(y(T - 1)) + (box.phone ? 12 : 16), box.phone ? "without the law" : "region A without the law", { align: "r", tone: "ice" });
        p.me(c.X(T - 1), c.Y(q.a[T - 1]));
      },
      touch: { key: "bend", min: -6, max: 7, step: 0.1, after: 2200, label: "Bend the path nobody saw", hint: "Bend the path nobody saw", text: (s) => "drift " + signed(s.bend, 1) + ", effect " + signed(s.e, 1), at: (s, box) => { const c = plane(box); return [c.X(T - 1), c.Y(s.q.path(s.bend)[T - 1])]; }, of: (x, y, s, box) => HI - (y - box.y) / box.h * (HI - LO) - s.q.path(0)[T - 1] },
    },
    {
      id: "leads", kind: (s) => "Quarter " + (s.n + 1) + ", against quarter 6", hold: 9000,
      drive: { flat: [[300, 0], [2000, 1]], base: [[2100, 0], [2800, 1]], open: [[2700, 0], [4400, 1]] },
      at(s) { if (s.t === undefined) s.t = T - 1; s.n = Math.round(clamp(s.t, 0, T - 1)); s.e = s.q.quarters[s.n]; },
      figure: (s) => ({ text: signed(s.e.est, 1), tone: s.e.lo > 0 ? "up" : s.e.hi < 0 ? "down" : "" }),
      say: (s) => (s.held ? (s.n === LAW - 1 ? "Quarter 6 is the yardstick: zero by construction." : s.e.lo <= 0 && s.e.hi >= 0 ? "Its interval holds zero, from " + fixed(s.e.lo, 1) + " to " + fixed(s.e.hi, 1) + "." : "Its interval runs from " + fixed(s.e.lo, 1) + " to " + fixed(s.e.hi, 1) + ", clear of zero.") : (s.q.held === 5 ? "All five" : COUNT[s.q.held] + " of five") + " leads hold zero. The effect " + (s.q.grows ? "grows to " : "reaches ") + fixed(s.q.quarters[T - 1].est, 1) + "."),
      note: () => "95% intervals over shops. Quiet leads support the assumption; they cannot settle it.",
      draw(p, s, box) {
        const c = plane(box), q = s.q, zero = c.D(0), shift = (q.a[LAW - 1] - q.b[LAW - 1] - q.gap) * s.base, d = (t) => q.a[t] - q.b[t] - q.gap - shift, y = (t) => mix(c.Y(q.a[t]), c.D(d(t)), s.flat);
        quartersAt(p, box, c);
        const x = law(p, box, c); p.label("law", x, box.y - 4, "the law", { align: "c", up: true, tone: "amber" });
        p.as("ghost"); const g = (t) => mix(c.Y(q.b[t] + q.gap), zero, s.flat), dash = box.phone ? 5 : box.W > 2000 ? 12 : 8; for (let t = 0; t < T - 1; t++) p.dash(c.X(t), g(t), c.X(t + 1), g(t + 1), { on: dash, off: dash * 0.75, w: box.phone ? 0.8 : 1.1, tone: "ice", k: 0.62 });
        p.label("zero", box.x, zero + 6, "no difference", { tone: "ice", k: s.flat });
        if (s.open > 0) { p.as("span", { from: null }); for (let t = 0; t < T; t++) { if (t === LAW - 1) continue; const e = q.quarters[t], u = ease(clamp(s.open * 2 - t * 0.09, 0, 1)), on = e.lo > 0, k = t === s.n && s.held ? 0.7 : on ? 0.5 : 0.3; p.beam(c.X(t), mix(c.D(e.est), c.D(e.hi), u), c.X(t), mix(c.D(e.est), c.D(e.lo), u), { tone: on ? "up" : "white", w: box.phone ? 2 : box.W > 2000 ? 5 : 3.4, k: k * 0.8 }); } }
        p.as("A").path(Array.from({ length: T }, (_, t) => [c.X(t), y(t)]), { w: c.w * 0.7, k: mix(0.8, 0.26, s.flat) });
        p.as("dotA"); for (let t = 0; t < T; t++) p.point(c.X(t), y(t), { r: c.r * (t === LAW - 1 ? 0.8 : 1.15), k: t < LAW ? 0.62 : 0.85, tone: s.flat > 0.5 && q.quarters[t].lo > 0 ? "up" : "white" });
        p.me(c.X(s.n), y(s.n));
      },
      touch: { key: "t", min: 0, max: T - 1, step: 1, after: 4300, label: "Quarter", hint: "Read any quarter", text: (s) => "quarter " + (s.n + 1) + ", " + signed(s.e.est, 1), at: (s, box) => { const c = plane(box); return [c.X(s.n), c.D(s.e.est)]; }, of: (x, y, s, box) => (x - box.x) / box.w * T - 0.5 },
    },
    {
      id: "placebo", kind: (s) => (s.d === LAW ? "The true date" : "A false date, before quarter " + (s.d + 1)), hold: 10500,
      drive: { go: [[1000, 1], [1900, 1], [2200, 2], [3000, 2], [3300, 3], [4100, 3], [4400, 4], [5200, 4], [5500, 5], [6500, 5], [7200, 6]] },
      at(s) { if (s.when === undefined) s.when = s.go; s.d = Math.round(clamp(s.when, 1, LAW)); s.e = s.q.dates[s.d]; },
      figure: (s) => ({ text: signed(s.e.est, 1), tone: s.e.lo > 0 ? "up" : s.e.hi < 0 ? "down" : "" }),
      say: (s) => (s.d === LAW ? "Only at the true date does the gap open." : s.e.lo <= 0 && s.e.hi >= 0 ? "Pretend the law came here, and nothing is found." : "Pretend the law came here, and something is found."),
      note: (s) => "95% interval " + fixed(s.e.lo, 1) + " to " + fixed(s.e.hi, 1) + (s.d === LAW ? ", from all twelve quarters." : ". Only the six quarters before the law are used."),
      draw(p, s, box) {
        const c = plane(box), q = s.q, d = s.d, end = d === LAW ? T : LAW, base = mean(q.a.slice(0, d)) - mean(q.b.slice(0, d)), v = (t) => q.a[t] - q.b[t] - base, lit = clamp((s.when - 5) * 1, 0, 1);
        quartersAt(p, box, c);
        const xs = (u) => (c.X(u - 1) + c.X(u)) / 2, x = xs(s.when);
        p.as("law").beam(x, box.y, x, box.y + box.h, { tone: "amber", w: box.phone ? 0.8 : 1, k: 0.62 });
        p.label("law", clamp(x, box.x + 40, box.x + box.w - 40), box.y - 4, d === LAW ? "the law" : "no law here", { align: "c", up: true, tone: "amber" });
        p.as("ghost").hairline(box.x, c.D(0), box.x + box.w, c.D(0), { tone: "ice", k: 0.3 });
        const x0 = c.X(-0.3), xe = c.X(end - 0.7), h = c.D(s.e.est), tone = s.e.lo > 0 ? "up" : "white";
        p.as("before", { from: null }).beam(x0, c.D(0), xs(d), c.D(0), { w: box.phone ? 1.4 : 2, tone: "ice", k: 0.7 });
        p.as("effect"); const gap = box.phone ? 2.8 : box.W > 2000 ? 6 : 4.4, n = Math.floor((xe - xs(d)) / gap); for (let i = 1; i <= n; i++) { const px = xs(d) + i * gap; p.mark(px, c.D(0), px, h, box.phone ? 0.7 : 1, 0.1 + 0.42 * Math.min(1, Math.abs(s.e.est) / 3), 0.02 + 0.14 * Math.min(1, Math.abs(s.e.est) / 3), 0, tone === "up" ? 2 : 0, 0); }
        p.as("after", { from: null }).beam(xs(d), h, xe, h, { w: box.phone ? 1.4 : 2, tone, k: 0.85 });
        p.as("dotA"); for (let t = 0; t < T; t++) p.point(c.X(t), c.D(v(t)), { r: c.r, k: t < LAW ? 0.6 : mix(0.1, 0.6, lit), tone: t >= d && t < end && tone === "up" ? "up" : "white" });
        p.me((xs(d) + xe) / 2, h);
      },
      touch: { key: "when", min: 1, max: LAW, step: 1, after: 1200, label: "Date of the law", hint: "Drag the date", text: (s) => (s.d === LAW ? "true date" : "before quarter " + (s.d + 1)) + ", " + signed(s.e.est, 1), at: (s, box) => { const c = plane(box); return [(c.X(s.when - 1) + c.X(s.when)) / 2, box.y + box.h * 0.12]; }, of: (x, y, s, box) => (x - box.x) / box.w * T },
    },
  ];

  const FILM = { title: "Difference in differences", poster: 2, make, pictures };
  const PURE = { N, T, LAW, world, study };
  if (typeof document === "undefined") globalThis.__FilmTest = Object.assign(PURE, FILM); else L.film("did", FILM);
})();
