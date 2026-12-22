(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, scatter, fixed, signed, math: { mean, variance, tOut } } = L;
  const N = 40, T = 12, LAW = 6, SEED = "did 40";
  const COMMON = [0, 1.2, 0.5, 1.7, 2.5, 1.6, 2.3, 3.5, 2.8, 4.1, 4.8, 4.2];
  const EFFECT = [1.1, 1.9, 2.5, 2.9, 3.2, 3.3];
  const one = (v) => Math.round(v * 10) / 10;

  const small = (box) => box.small || box.w < 560;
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
    const dates = [null, 1, 2, 3, 4, 5, 6].map((d) => {
      if (!d) return null;
      const end = d === LAW ? T : LAW;
      return twice((s) => over(s.y, d, end) - over(s.y, 0, d));
    });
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
  const LO = [9.2, 12.8], HI = [33.4, 31.2], DLO = -1.5, DHI = 4.6;

  function plane(box, span = T, near = 0) {
    const lo = mix(...LO, near), hi = mix(...HI, near), X = (t) => box.x + (t + 0.5) / span * box.w, Y = (v) => box.y + (hi - v) / (hi - lo) * box.h,
      D = (v) => box.y + (DHI - v) / (DHI - DLO) * box.h;
    return {
      X, Y, D, V: (y) => hi - (y - box.y) / box.h * (hi - lo), top: box.y - 4, base: box.y + box.h, w: small(box) ? 1.2 : 1.7, r: small(box) ? 2 : 3.2,
      thread: small(box) ? 0.55 : 1, gap: small(box) ? 2.8 : 4.4 * (box.W > 1440 ? Math.min(1.7, box.W / 1440) : 1), on: small(box) ? 5 : box.W > 2000 ? 12 : 8,
    };
  }
  const run = (y, c, upto, up = 0) => {
    const pts = [];
    for (let t = 0; t <= Math.min(T - 1, Math.floor(upto)); t++) pts.push([c.X(t), c.Y(y[t] + up)]);
    const t = Math.floor(upto);
    if (t < T - 1 && upto > t) pts.push([mix(c.X(t), c.X(t + 1), upto - t), c.Y(mix(y[t], y[t + 1], upto - t) + up)]);
    return pts;
  };
  const at = (y, u) => { const t = Math.min(T - 1, Math.floor(u)); return t < T - 1 ? mix(y[t], y[t + 1], u - t) : y[t]; };
  function threads(p, s, c, upto, k, group, g) {
    p.as(group);
    const n = Math.ceil(upto), soft = 0.09 * (c.base - c.top);
    s.shops.forEach((shop, i) => {
      if (shop.g !== g) return;
      for (let t = 0; t < n; t++) {
        const u = Math.min(1, upto - t), y0 = c.Y(shop.y[t]), y1 = c.Y(mix(shop.y[t], shop.y[t + 1], u)),
          seen = clamp((Math.min(y0, y1) - c.top) / soft, 0, 1) * clamp((c.base - Math.max(y0, y1)) / soft, 0, 1);
        p.mark(c.X(t), y0, mix(c.X(t), c.X(t + 1), u), y1, 0.5 * p.z, seen * k * c.thread, 0, 0, 0, 0);
      }
    });
  }
  function means(p, s, c, upto, o = {}) {
    const q = s.q, dots = (y, k, name) => { p.as(name); for (let t = 0; t <= upto + 1e-6; t++) p.point(c.X(t), c.Y(y[t]), { r: c.r * 0.72, k }); };
    if (o.a !== 0) { p.as("A").path(run(q.a, c, upto), { w: c.w, k: 0.8 * (o.a === undefined ? 1 : o.a) }); dots(q.a, 0.7 * (o.a === undefined ? 1 : o.a), "dotA"); }
    if (o.b !== 0) {
      p.as("B").path(run(q.b, c, upto, o.lift || 0), { w: c.w * 0.85, k: 0.5 * (o.b === undefined ? 1 : o.b) });
      p.as("dotB");
      for (let t = 0; t <= upto + 1e-6; t++) p.point(c.X(t), c.Y(q.b[t] + (o.lift || 0)), { r: c.r * 0.6, k: 0.5 * (o.b === undefined ? 1 : o.b) });
    }
  }
  function quartersAt(p, box, c, n = T, first = 0) {
    for (let t = first; t < n; t++) {
      if (small(box) && n !== LAW && t % 2 !== (n === T ? 1 : 0)) continue;
      p.label("t" + t, c.X(t), box.foot, t === n - 1 && !small(box) ? "quarter " + (t + 1) : String(t + 1), { align: "c" });
    }
  }
  const law = (p, box, x, k = 1, name = "the law", o = { from: null }, seen = 1) => {
    p.as("law", o).beam(x, box.y + box.h * (1 - k), x, box.y + box.h, { tone: "amber", w: small(box) ? 0.8 : 1, k: 0.62 });
    if (k > 0.9) p.label("law", x + 9, box.y + 2, name, { tone: "amber", k: seen });
  };
  const less = (v, d = 1) => fixed(Math.abs(v), d);

  const inStep = {
    id: "step", hold: 9500, after: 300,
    start: { lift: 0 },
    drive: {
      walk: [[500, 0], [2500, 5, "line"]], crowd: [[2300, 0], [3400, 1]], join: [[2700, 0], [3700, 1]], other: [[3500, 0], [4700, 1]], rung: [[4700, 0], [5900, 1]],
    },
    kind: (s) => (s.rung > 0 ? "Region A less region B" : "One shop"),
    figure: (s) => { if (!s.rung) return fixed(s.shops[0].y[Math.round(s.walk)], 1); const v = s.q.gap - s.lift; return s.held ? fixed(v, 1) : fixed(s.q.gap, 1); },
    say(s) {
      if (!s.rung) return "Its staff, quarter by quarter.";
      if (!s.held) return "The two regions walk in step: the gap barely moves.";
      return Math.abs(s.q.gap - s.lift) < 0.05 ? `Lifted by ${fixed(s.lift, 1)}, region B lies on region A.` : `Now ${less(s.q.gap - s.lift)} apart, and still in step.`;
    },
    note: (s) => (s.held ? "Levels may differ. The method only asks for the same steps."
      : s.rung ? "For six quarters the gap stays within " + fixed(s.q.stray, 2) + " of its mean."
      : "Simulated: forty shops in each of two regions, twelve quarters."),
    draw(p, s, box) {
      const c = plane(box, LAW), q = s.q, me = s.shops[0].y, up = s.lift;
      quartersAt(p, box, c, LAW);
      if (s.crowd > 0) threads(p, s, c, LAW - 1, 0.16 * s.crowd, "threadA", 1);
      if (s.other > 0) threads(p, s, c, LAW - 1, 0.13 * s.other * (s.held ? 0.35 : 1), "threadB", 0);
      p.as("own").path(run(me, c, s.walk), { w: c.w * 0.7, k: mix(0.75, 0.2, s.crowd) });
      means(p, s, c, LAW - 1, { a: s.crowd, b: s.other, lift: up });
      if (s.rung > 0) {
        p.as("rung", { from: null });
        for (let t = 0; t < LAW; t++) {
          const k = clamp(s.rung * 1.8 - t * 0.16, 0, 1), y0 = c.Y(q.b[t] + up), y1 = c.Y(q.a[t]);
          p.beam(c.X(t), y0, c.X(t), mix(y0, y1, ease(k)), { w: small(box) ? 0.9 : 1.2, k: 0.42 * Math.min(1, Math.abs(q.gap - up) / 2 + 0.2) });
        }
      }
      if (s.other > 0.5) {
        const side = !small(box), ya = c.Y(q.a[LAW - 1]), yb = c.Y(q.b[LAW - 1] + up), over = yb < ya ? -1 : 1,
          push = side ? Math.max(0, 11 * p.z - Math.abs(yb - ya) / 2) : 13,
          tag = (id, y, way, x, name, hot) => p.label(id, x, y + way * push, name, { align: side ? "l" : "r", mid: side, up: !side && way < 0, hot });
        tag("a", ya, -over, c.X(LAW - 1) + (side ? 26 : 0), "region A", true);
        tag("b", yb, over, c.X(LAW - 1) + (side ? 26 : -26), "region B", false);
      }
      p.me(c.X(s.walk), c.Y(mix(at(me, s.walk), at(q.a, s.walk), s.join)));
    },
    touch: {
      key: "lift", min: 0, max: 8, step: 0.1, back: true, after: 5900, label: "Lift region B", hint: "Lift region B", text: (s) => "lifted by " + fixed(s.lift, 1),
      at: (s, box) => { const c = plane(box, LAW); return [c.X(LAW - 1), c.Y(s.q.b[LAW - 1] + s.lift)]; }, of: (x, y, s, box) => plane(box, LAW).V(y) - s.q.b[LAW - 1],
    },
  };

  const theLaw = {
    id: "law", kind: "Region A, after less before",
    drive: { span: [[200, LAW], [1500, T]], law: [[1100, 0], [1700, 1]], go: [[1600, LAW - 1], [4200, T - 1, "line"]], level: [[4100, 0], [5200, 1]] },
    at(s) {
      s.n = Math.min(T - 1, Math.floor(s.go + 1e-6));
      s.up = [s.q.a, s.q.b].map((y) => (s.n < LAW ? 0 : mean(y.slice(LAW, s.n + 1)) - mean(y.slice(0, LAW))));
    },
    figure: (s) => ({ text: signed(s.up[0], 1), tone: s.up[0] > 0.05 ? "up" : "" }),
    say(s) {
      if (s.n === T - 1) return "Region A's shops gain " + fixed(s.q.gainA, 1) + " staff on average.";
      if (!s.held) return "A law passes in region A, and only there.";
      return `${s.n === LAW ? "One quarter" : s.n - LAW + 1 + " quarters"} into the law, region A's shops gained ${fixed(s.up[0], 1)}.`;
    },
    note: (s) => (s.held || s.n === T - 1 ? `Region B passed no law, and its shops gained ${fixed(s.up[1], 1)} as well.` : "Six quarters before the law, six after it."),
    draw(p, s, box) {
      const c = plane(box, s.span), q = s.q;
      quartersAt(p, box, c, s.span > 11.5 ? T : LAW);
      threads(p, s, c, s.go, 0.1, "threadA", 1); threads(p, s, c, s.go, 0.08, "threadB", 0);
      means(p, s, c, s.go);
      if (s.law > 0) law(p, box, (c.X(LAW - 1) + c.X(LAW)) / 2, s.law);
      if (s.level > 0) for (const [y, g, name, tone] of [[q.a, s.up[0], "A", "up"], [q.b, s.up[1], "B", "white"]]) {
        const y0 = mean(y.slice(0, LAW)), y1 = y0 + g, x0 = c.X(-0.3), xm = (c.X(LAW - 1) + c.X(LAW)) / 2, x1 = c.X(T - 0.7);
        p.as("level" + name, { from: null }).hairline(x0, c.Y(y0), mix(x0, x1, s.level), c.Y(y0), { k: 0.34 }).hairline(xm, c.Y(y1), mix(xm, x1, s.level), c.Y(y1), { k: 0.34 });
        const x = c.X(T - 0.72);
        p.as("gain" + name, { from: null }).beam(x, c.Y(y0), x, mix(c.Y(y0), c.Y(y1), s.level), { tone, w: small(box) ? 1.6 : 2.4, k: name === "A" ? 0.85 : 0.5 });
        p.label("gain" + name, x - (small(box) ? 7 : 12), (c.Y(y0) + c.Y(y1)) / 2, signed(g, 1), { align: "r", mid: true, fig: true, tone, k: s.level });
      }
      p.me(c.X(s.go), c.Y(at(q.a, s.go)));
    },
    touch: {
      key: "go", min: LAW, max: T - 1, step: 1, after: 5300, label: "Quarters with the law", hint: "Walk through the quarters",
      text: (s) => "quarter " + (s.n + 1) + ", gain " + signed(s.up[0], 1), at: (s, box) => { const c = plane(box); return [c.X(s.go), c.Y(at(s.q.a, s.go))]; },
      of: (x, y, s, box) => (x - box.x) / box.w * T - 0.5,
    },
  };

  const thePath = {
    id: "path", kind: "The path nobody saw", hold: 9000,
    start: { bend: 0 }, drive: { near: [[300, 0], [2100, 1]], lift: [[500, 0], [2100, 1]], fill: [[2300, 0], [4200, 1]] },
    at(s) { s.e = s.q.effect(s.bend); },
    figure: (s) => ({ text: signed(s.e, 1), tone: s.e > 0.05 ? "up" : s.e < -0.05 ? "down" : "" }),
    say(s) {
      if (!s.held || Math.abs(s.bend) < 0.05) return `If A would have kept step with B, the law added ${fixed(s.e, 1)}.`;
      if (Math.abs(s.e) < 0.05) return `Had A drifted up ${fixed(s.bend, 1)} anyway, the law did nothing.`;
      return `Had A drifted ${s.bend > 0 ? "up" : "down"} ${less(s.bend)} anyway, the law ${s.e > 0 ? "added" : "took"} ${less(s.e)}.`;
    },
    note: (s) => signed(s.q.gainA, 1) + " less " + signed(s.q.gainA - s.e, 1) + ". No data can check the dashed path: it is an assumption.",
    draw(p, s, box) {
      const c = plane(box, T, s.near), q = s.q, path = q.path(s.bend), up = q.gap * s.lift, y = (t) => (t < LAW ? q.b[t] + up : mix(q.b[t] + up, path[t], s.lift));
      quartersAt(p, box, c);
      threads(p, s, c, T - 1, 0.045, "threadA", 1); threads(p, s, c, T - 1, 0.035, "threadB", 0);
      law(p, box, (c.X(LAW - 1) + c.X(LAW)) / 2);
      if (s.fill > 0) {
        p.as("effect", { from: null });
        const gap = c.gap, x0 = c.X(LAW - 1), x1 = c.X(T - 1), end = mix(x0, x1, s.fill), all = Array.from({ length: T }, (_, t) => y(t));
        for (let px = x0 + gap; px <= end; px += gap) {
          const u = LAW - 1 + (px - x0) / (x1 - x0) * (T - LAW), a = at(q.a, u), b = at(all, u), d = a - b;
          p.mark(px, c.Y(b), px, c.Y(a), (small(box) ? 0.6 : 0.8) * p.z, 0.1 + 0.42 * Math.min(1, Math.abs(d) / 4), 0.02 + 0.14 * Math.min(1, Math.abs(d) / 4), 0, d >= 0 ? 2 : 3, 0);
        }
      }
      means(p, s, c, T - 1, { b: 0.7 });
      p.as("ghost", { from: "B" });
      const dash = c.on;
      for (let t = 0; t < T - 1; t++) {
        const xa = c.X(t), ya = c.Y(y(t)), xb = c.X(t + 1), yb = c.Y(y(t + 1));
        p.dash(xa, ya, xb, yb, { on: dash, off: dash * 0.75, w: small(box) ? 1 : 1.5, tone: "ice", k: 0.85 });
      }
      if (s.lift > 0.9 && !s.held) {
        p.label("ghost", c.X(T - 1), c.Y(y(T - 1)) + (small(box) ? 26 : 18), small(box) ? "without the law" : "region A without the law", { align: "r", tone: "ice" });
      }
      p.me(c.X(T - 1), c.Y(q.a[T - 1]));
    },
    touch: {
      key: "bend", min: -6, max: 7, step: 0.1, after: 2200, label: "Bend the path nobody saw", hint: "Bend the path nobody saw",
      text: (s) => "drift " + signed(s.bend, 1) + ", effect " + signed(s.e, 1), at: (s, box) => {
        const c = plane(box, T, 1);
        return [c.X(T - 1), c.Y(s.q.path(s.bend)[T - 1])];
      },
      of: (x, y, s, box) => plane(box, T, 1).V(y) - s.q.path(0)[T - 1],
    },
  };

  const theLeads = {
    id: "leads", kind: (s) => "Quarter " + (s.n + 1) + ", against quarter 6", hold: 9000,
    drive: { flat: [[300, 0], [2000, 1]], base: [[2100, 0], [2800, 1]], open: [[2700, 0], [4400, 1]] },
    at(s) { if (s.t === undefined) s.t = T - 1; s.n = Math.round(clamp(s.t, 0, T - 1)); s.e = s.q.quarters[s.n]; },
    figure: (s) => ({ text: signed(s.e.est, 1), tone: s.e.lo > 0 ? "up" : s.e.hi < 0 ? "down" : "" }),
    say(s) {
      const { held, grows, quarters } = s.q, range = `${fixed(s.e.lo, 1)} to ${fixed(s.e.hi, 1)}`;
      if (s.open < 0.4) return "Lay the dashed path flat: what is left is the effect.";
      if (!s.held) return `${held === 5 ? "The" : held + " of 5"} early intervals hold zero. Then the effect ${grows ? "grows to" : "reaches"} ${fixed(quarters[T - 1].est, 1)}.`;
      if (s.n === LAW - 1) return "Quarter 6 is the yardstick: zero by construction.";
      return s.e.lo <= 0 && s.e.hi >= 0 ? `Its interval holds zero, from ${range}.` : `Its interval runs from ${range}, clear of zero.`;
    },
    note: () => "95% intervals over shops. Quiet quarters before the law support the assumption; they cannot settle it.",
    draw(p, s, box) {
      const c = plane(box, T, 1), q = s.q, zero = c.D(0), shift = (q.a[LAW - 1] - q.b[LAW - 1] - q.gap) * s.base, d = (t) => q.a[t] - q.b[t] - q.gap - shift,
        y = (t) => mix(c.Y(q.a[t]), c.D(d(t)), s.flat);
      quartersAt(p, box, c);
      law(p, box, (c.X(LAW - 1) + c.X(LAW)) / 2);
      p.as("ghost");
      const g = (t) => mix(c.Y(q.b[t] + q.gap), zero, s.flat), dash = c.on;
      for (let t = 0; t < T - 1; t++) p.dash(c.X(t), g(t), c.X(t + 1), g(t + 1), { on: dash, off: dash * 0.75, w: small(box) ? 0.8 : 1.1, tone: "ice", k: 0.62 });
      p.label("zero", box.x + box.w, zero + 7, "no difference", { align: "r", tone: "ice", k: s.flat });
      if (s.open > 0) {
        p.as("span", { from: null });
        for (let t = 0; t < T; t++) {
          if (t === LAW - 1) continue;
          const e = q.quarters[t], u = ease(clamp(s.open * 2 - t * 0.09, 0, 1)), on = e.lo > 0, k = t === s.n && s.held ? 0.7 : on ? 0.5 : 0.3;
          p.beam(c.X(t), mix(c.D(e.est), c.D(e.hi), u), c.X(t), mix(c.D(e.est), c.D(e.lo), u), { tone: on ? "up" : "white", w: small(box) ? 1.7 : 2.8, k: k * 0.8 });
        }
      }
      p.as("A").path(Array.from({ length: T }, (_, t) => [c.X(t), y(t)]), { w: c.w * 0.7, k: mix(0.8, 0.26, s.flat) });
      p.as("dotA");
      for (let t = 0; t < T; t++) p.point(c.X(t), y(t), {
        r: c.r * (t === LAW - 1 ? 0.8 : 1.15), k: t < LAW ? 0.62 : 0.85, tone: s.flat > 0.5 && q.quarters[t].lo > 0 ? "up" : "white",
      });
      p.me(c.X(s.n), y(s.n));
    },
    touch: {
      key: "t", min: 0, max: T - 1, step: 1, after: 4300, label: "Quarter", hint: "Read any quarter", text: (s) => "quarter " + (s.n + 1) + ", " + signed(s.e.est, 1),
      at: (s, box) => { const c = plane(box); return [c.X(s.n), c.D(s.e.est)]; }, of: (x, y, s, box) => (x - box.x) / box.w * T - 0.5,
    },
  };

  const thePlacebo = {
    id: "placebo", kind: (s) => (s.d === LAW ? "The true date" : "A false date, before quarter " + (s.d + 1)), hold: 10500,
    drive: {
      name: [[900, 0], [1200, 1]], go: [[1000, 1], [1900, 1], [2200, 2], [3000, 2], [3300, 3], [4100, 3], [4400, 4], [5200, 4], [5500, 5], [6500, 5], [7200, 6]],
      pour: [[0, 1], [6500, 1], [6800, 0], [7500, 0], [8900, 1]],
    },
    at(s) { if (s.when === undefined) s.when = s.go; else s.pour = 1; s.d = Math.round(clamp(s.when, 1, LAW)); s.e = s.q.dates[s.d]; },
    figure: (s) => ({ text: signed(s.e.est, 1), tone: s.e.lo > 0 ? "up" : s.e.hi < 0 ? "down" : "" }),
    say: (s) => (s.d === LAW ? "Only at the true date does the gap open."
      : s.e.lo <= 0 && s.e.hi >= 0 ? "Pretend the law came here, and nothing is found."
      : "Pretend the law came here, and something is found."),
    note: (s) => "95% interval " + fixed(s.e.lo, 1) + " to " + fixed(s.e.hi, 1) + (s.d === LAW
      ? ". A shock to region A alone that day would look the same."
      : ". Only the six quarters before the law are used."),
    draw(p, s, box) {
      const c = plane(box), q = s.q, d = s.d, end = d === LAW ? T : LAW, base = mean(q.a.slice(0, d)) - mean(q.b.slice(0, d)), v = (t) => q.a[t] - q.b[t] - base,
        lit = clamp((s.when - 5) * 1, 0, 1);
      quartersAt(p, box, c);
      const xs = (u) => (c.X(u - 1) + c.X(u)) / 2, x = xs(s.when);
      law(p, box, x, 1, d === LAW ? "the law" : "no law here", {}, s.name);
      p.as("ghost").hairline(box.x, c.D(0), box.x + box.w, c.D(0), { tone: "ice", k: 0.3 });
      const x0 = c.X(-0.3), xe = c.X(end - 0.7), h = c.D(s.e.est), tone = s.e.lo > 0 ? "up" : "white", even = ease(s.pour), level = (t) => mix(c.D(v(t)), h, even);
      p.as("before", { from: null }).beam(x0, c.D(0), xs(d), c.D(0), { w: small(box) ? 1.4 : 2, tone: "ice", k: 0.7 });
      p.as("effect");
      const gap = c.gap, n = Math.floor((xe - xs(d)) / gap);
      for (let i = 1; i <= n; i++) {
        const px = xs(d) + i * gap;
        p.mark(px, c.D(0), px, level(Math.min(end - 1, Math.floor((px - box.x) / box.w * T))), (small(box) ? 0.55 : 0.75) * p.z, 0.08 + 0.2 * Math.min(1, Math.abs(s.e.est) / 3), 0.01 + 0.03 * Math.min(1, Math.abs(s.e.est) / 3), 0, tone === "up" ? 2 : 0, 0);
      }
      p.as("after", { from: null });
      for (let t = 0; t < T; t++) {
        const one = even === 1, on = one ? t === d : t >= d && t < end;
        p.beam(Math.max(xs(d), c.X(t - 0.5)), level(t), one ? xe : Math.min(xe, c.X(t + 0.5)), level(t), { w: small(box) ? 1.4 : 2, tone, k: on ? 0.85 : 0 });
      }
      p.as("dotA");
      for (let t = 0; t < T; t++) p.point(c.X(t), c.D(v(t)), {
        r: c.r, k: t < LAW ? 0.6 : mix(0.1, 0.6, lit), tone: t >= d && t < end && tone === "up" ? "up" : "white",
      });
      p.me((xs(d) + xe) / 2, h);
    },
    touch: {
      key: "when", min: 1, max: LAW, step: 1, after: 1200, label: "Date of the law", hint: "Drag the date",
      text: (s) => (s.d === LAW ? "true date" : "before quarter " + (s.d + 1)) + ", " + signed(s.e.est, 1),
      at: (s, box) => { const c = plane(box); return [(c.X(s.when - 1) + c.X(s.when)) / 2, box.y + Math.max(40, box.h * 0.12)]; },
      of: (x, y, s, box) => (x - box.x) / box.w * T,
    },
  };

  const pictures = [inStep, theLaw, thePath, theLeads, thePlacebo];

  const FILM = { title: "Difference in differences", poster: 2, make, pictures };
  const PURE = { N, T, LAW, world, study };
  if (typeof document === "undefined") { globalThis.__FilmTest = Object.assign(PURE, FILM); return; }
  L.film("did", FILM);
})();
