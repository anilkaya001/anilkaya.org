(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, math, fixed, signed, TONE } = L;
  const G = 8, T = 12, N = G * T, TRUE_B = 0.7, REACH = 1.3;

  function sums(d) {
    let wxx = 0, wxy = 0, wyy = 0, bxx = 0, bxy = 0, byy = 0;
    const mx = math.mean(d.gx), my = math.mean(d.gy);
    for (let g = 0; g < G; g++) {
      const u = d.gx[g] - mx, v = d.gy[g] - my;
      bxx += T * u * u; bxy += T * u * v; byy += T * v * v;
      for (let t = 0; t < T; t++) { const a = d.x[g * T + t] - d.gx[g], b = d.y[g * T + t] - d.gy[g]; wxx += a * a; wxy += a * b; wyy += b * b; }
    }
    return { mx, my, wxx, wxy, wyy, bxx, bxy, byy };
  }
  const slopeAt = (q, l) => (l > 1e6 ? q.bxy / q.bxx : (q.wxy + l * l * q.bxy) / (q.wxx + l * l * q.bxx));

  function make() {
    const r = rng("panel-3"), x = new Float64Array(N), y = new Float64Array(N), gx = new Float64Array(G), gy = new Float64Array(G);
    for (let g = 0; g < G; g++) {
      const m = 2 + 1.05 * g + 0.16 * r.normal(), level = 12.6 - 1.25 * m + 0.62 * r.normal();
      for (let t = 0; t < T; t++) {
        const i = g * T + t; x[i] = m + 0.56 * r.normal(); y[i] = level + TRUE_B * x[i] + 0.34 * r.normal(); gx[g] += x[i] / T; gy[g] += y[i] / T;
      }
    }
    const d = { x, y, gx, gy }, q = sums(d), within = q.wxy / q.wxx, df = N - G - 1, s2 = (q.wyy - within * q.wxy) / df, between = q.bxy / q.bxx;
    const s1 = (q.byy - between * q.bxy) / (G - 2), keep = Math.sqrt(s2 / s1), random = slopeAt(q, keep);
    const vf = s2 / q.wxx, vr = s2 / (q.wxx + keep * keep * q.bxx), hausman = (within - random) ** 2 / (vf - vr);
    const own = 6;
    let mine = own * T;
    for (let t = 0; t < T; t++) {
      const i = own * T + t; if (x[i] - gx[own] > 0.35 && Math.abs(x[i] - gx[own] - 0.9) < Math.abs(x[mine] - gx[own] - 0.9)) mine = i;
    }
    return { ...d, q, within, between, pooled: slopeAt(q, 1), random, keep, s2, s1, df, se: Math.sqrt(vf), seRandom: Math.sqrt(vr), hausman, p: math.chi2(hausman, 1), own, mine, x0: Math.min(...x) - 0.35, x1: Math.max(...x) + 0.35, y0: Math.min(...y) - 0.4, y1: Math.max(...y) + 0.4 };
  }

  const frame = (s, box, x0 = s.x0, x1 = s.x1, y0 = s.y0, y1 = s.y1) => ({ x0, x1, y0, y1, X: (v) => box.x + (v - x0) / (x1 - x0) * box.w, Y: (v) => box.y + box.h - (v - y0) / (y1 - y0) * box.h, box });
  const seen = (s, i, b, w) => {
    const g = (i / T) | 0;
    return [s.q.mx + b * (s.gx[g] - s.q.mx) + w * (s.x[i] - s.gx[g]), s.q.my + b * (s.gy[g] - s.q.my) + w * (s.y[i] - s.gy[g])];
  };
  function across(p, f, mx, my, b, o, upto = 1) {
    let a = f.x0, z = f.x0 + (f.x1 - f.x0) * upto;
    const at = (v) => my + b * (v - mx);
    for (const y of [f.y0, f.y1]) if (Math.abs(b) > 1e-9) {
      const v = mx + (y - my) / b;
      if ((at(a) - y) * (at(mx) - y) < 0 && v < mx) a = Math.max(a, v);
      if ((at(z) - y) * (at(mx) - y) < 0 && v > mx) z = Math.min(z, v);
    }
    p.beam(f.X(a), f.Y(at(a)), f.X(z), f.Y(at(z)), o);
    return [f.X(z), f.Y(at(z)), f.X(a), f.Y(at(a))];
  }
  function axes(p, box, x, y, k = 1) {
    p.as("axis").hairline(box.x, box.y + box.h, box.x + box.w, box.y + box.h, { k: 0.17 * k })
      .hairline(box.x, box.y, box.x, box.y + box.h, { k: 0.1 * k });
    p.label("ax", box.x + box.w, box.foot, x, { align: "r" }).label("ay", box.x + 8, box.y, y, {});
  }
  function crowd(p, s, f, b, w, o) {
    p.as("obs", o);
    const q = { r: f.box.small ? 2.1 : 2.8, k: 0.5, glow: 0.02 };
    for (let i = 0; i < N; i++) {
      const [x, y] = seen(s, i, b, w); q.k = i === s.mine ? 0 : (o.lit && ((i / T) | 0) === s.own ? 0.7 : 0.46); p.point(f.X(x), f.Y(y), q);
    }
    const m = seen(s, s.mine, b, w);
    p.me(f.X(m[0]), f.Y(m[1]));
  }
  const strong = (box) => (box.small ? 1.1 : 1.6);

  const pooled = {
    id: "pooled", kind: "One slope for everyone", enter: 1500, hold: 7800, after: 1900,
    drive: { grow: [[1500, 0], [3000, 1]] },
    figure: (s) => signed(s.pooled, 2),
    say: "One line through everyone: more advertising, fewer sales.",
    note: `Simulated: eight firms, twelve years. In truth advertising adds ${fixed(TRUE_B, 2)}.`,
    draw(p, s, box) {
      const f = frame(s, box);
      axes(p, box, "advertising", "sales");
      crowd(p, s, f, 1, 1, { from: null, lag: 0.7, by: "x" });
      p.as("line", { from: null });
      const e = across(p, f, s.q.mx, s.q.my, s.pooled, { tone: "ice", w: strong(box), core: 2 * Math.min(1, s.grow * 4), glow: Math.min(1, s.grow * 4), heat: 0.7 }, s.grow);
      if (s.grow > 0.98) p.label("slope", e[0], e[1] + 12, "slope " + signed(s.pooled, 2), { align: "r", hot: true, tone: "ice" });
    },
  };

  function eight(p, s, f, b, w, k, lift = 0) {
    p.as("own", { lag: 0.3, by: "i" });
    const reach = REACH;
    for (let g = 0; g < G; g++) {
      const mx = s.q.mx + b * (s.gx[g] - s.q.mx), my = s.q.my + b * (s.gy[g] - s.q.my) + (g === s.own ? lift : 0), mine = g === s.own;
      p.beam(f.X(mx - reach), f.Y(my - reach * s.within), f.X(mx + reach), f.Y(my + reach * s.within), { tone: "ice", w: f.box.small ? 0.9 : 1.2, k: (mine ? 0.9 : 0.66) * k });
    }
  }
  const share = (v) => (v > 0 && v < 0.005 ? "under 1%" : fixed(v * 100) + "%");
  const levels = {
    id: "levels", kind: "Slope inside each firm", enter: 1300, hold: 9800, after: 900,
    drive: { part: [[600, 0], [2600, 1]], lift: [[0, 0]] },
    at(s) {
      const gy = Float64Array.from(s.gy); gy[s.own] += s.lift;
      const my = math.mean(gy); let xy = 0;
      for (let g = 0; g < G; g++) xy += T * (s.gx[g] - s.q.mx) * (gy[g] - my);
      s.wrong = (s.q.wxy + xy) / (s.q.wxx + s.q.bxx); s.my = my;
    },
    figure: (s) => signed(s.within, 2),
    say: (s) => (Math.abs(s.lift) > 0.05 ? "Move a firm: the pooled line tilts, the eight never do." : "Inside every firm sales rise. Low sellers advertise most, and that hides it."),
    note: (s) => `Eight parallel lines, one level each. The pooled line still says ${signed(s.wrong, 2)}.`,
    draw(p, s, box) {
      const f = frame(s, box);
      axes(p, box, "advertising", "sales", 0.8);
      p.as("star", { from: "obs" });
      const o = { w: 0.6, k: 0 };
      for (let i = 0; i < N; i++) {
        const g = (i / T) | 0, up = g === s.own ? s.lift : 0;
        o.k = (g === s.own ? 0.3 : 0.17) * s.part;
        const a = s.part;
        p.beam(f.X(s.x[i]), f.Y(s.y[i] + up), mix(f.X(s.x[i]), f.X(s.gx[g]), a), mix(f.Y(s.y[i] + up), f.Y(s.gy[g] + up), a), o);
      }
      p.as("line");
      const e = across(p, f, s.q.mx, s.my, s.wrong, { tone: "amber", w: strong(box) * 0.8, k: 0.62 });
      eight(p, s, f, 1, 1, s.part, s.lift);
      p.as("obs");
      const q = { r: box.small ? 2.1 : 2.8, k: 0.5, glow: 0.02 };
      for (let i = 0; i < N; i++) {
        const g = (i / T) | 0; q.k = i === s.mine ? 0 : g === s.own ? 0.72 : 0.44; p.point(f.X(s.x[i]), f.Y(s.y[i] + (g === s.own ? s.lift : 0)), q);
      }
      p.me(f.X(s.x[s.mine]), f.Y(s.y[s.mine] + s.lift));
      p.label("slope", e[0], e[1] + 12, "pooled " + signed(s.wrong, 2), { align: "r", hot: true, tone: "amber" });
      p.label("ours", f.X(s.gx[s.own] + REACH), f.Y(s.gy[s.own] + s.lift + REACH * s.within) - 8, "our firm", { up: true, hot: true, align: "c" });
    },
    touch: {
      key: "lift", min: -2.4, max: 2, step: 0.2, back: true, after: 2600, label: "Level of our firm", hint: "Take our firm and move it up or down",
      at(s, box) { const f = frame(s, box); return [f.X(s.gx[s.own]), f.Y(s.gy[s.own] + s.lift)]; },
      of(x, y, s, box) { const f = frame(s, box); return f.y0 + (box.y + box.h - y) / box.h * (f.y1 - f.y0) - s.gy[s.own]; },
      text: (s) => `level moved by ${signed(s.lift, 1)}, pooled slope ${signed(s.wrong, 2)}, slope inside firms ${signed(s.within, 2)}`,
    },
  };

  const slide = {
    id: "slide", kind: "The slope as the averages go", enter: 900, hold: 10600, after: 500,
    drive: { pull: [[1200, 0], [5600, 1]] },
    at(s) { s.b = slopeAt(s.q, 1 - s.pull); },
    figure: (s) => ({ text: signed(s.b, 2), tone: s.b < 0 ? "amber" : "" }),
    say: (s) => (s.pull > 0.995 ? "Take away each firm\u2019s own average, and the slope turns around." : s.pull < 0.02 ? "Eight firms, each at its own average." : `${fixed(s.pull * 100)}% of each firm\u2019s average is taken away.`),
    note: (s) => (s.pull > 0.995 ? "What is left is the change inside each firm: the within estimator." : "The slope is fitted again at every step."),
    draw(p, s, box) {
      const f = frame(s, box), l = 1 - s.pull, turn = ease(clamp((s.b + 0.05) / 0.4, 0, 1));
      axes(p, box, "advertising", "sales", 0.8);
      p.as("way", { from: null });
      for (let g = 0; g < G; g++) {
        const x0 = f.X(s.gx[g]), y0 = f.Y(s.gy[g]), x1 = f.X(s.q.mx + l * (s.gx[g] - s.q.mx)), y1 = f.Y(s.q.my + l * (s.gy[g] - s.q.my));
        p.beam(x0, y0, x1, y1, { w: 0.6, k: 0.5 * Math.sqrt(s.pull * l), tone: "flat", glow: 0 });
        p.point(x0, y0, { r: box.small ? 1.6 : 2.2, k: 0.7 * Math.sqrt(s.pull * l), tone: "flat", glow: 0 });
      }
      p.as("star");
      const o = { w: 0.6, k: 0 };
      for (let i = 0; i < N; i++) {
        const g = (i / T) | 0, [x, y] = seen(s, i, l, 1);
        o.k = (g === s.own ? 0.3 : 0.17) * Math.max(0, 1 - s.pull * 1.15);
        p.beam(f.X(x), f.Y(y), f.X(s.q.mx + l * (s.gx[g] - s.q.mx)), f.Y(s.q.my + l * (s.gy[g] - s.q.my)), o);
      }
      eight(p, s, f, l, 1, 1 - 0.45 * s.pull);
      p.as("line");
      const w = strong(box) * mix(0.8, 1.15, turn), e = across(p, f, s.q.mx, s.q.my, s.b, { tone: "amber", w, k: 0.7 * (1 - turn) });
      p.as("turned", { from: null });
      across(p, f, s.q.mx, s.q.my, s.b, { tone: "ice", w, core: 2 * turn, glow: 1.1 * turn, heat: 0.75 });
      crowd(p, s, f, l, 1, { lit: true });
      const lean = Math.max(0, s.b) * (f.Y(0) - f.Y(1)) / (f.X(1) - f.X(0)), room = box.W >= 2000 ? 34 : 26,
        aside = s.b < 0 ? 4 : clamp(room / Math.max(lean, 0.01), 16, 64);
      p.label("slope", e[0] - aside, s.b < 0 ? e[1] + 14 : Math.max(box.y, Math.min(e[1], e[1] + aside * lean - room)), "slope " + signed(s.b, 2), { align: "r", hot: true, tone: turn > 0.5 ? "ice" : "amber" });
    },
    touch: {
      key: "pull", min: 0, max: 1, step: 0.05, back: true, label: "Share of each firm\u2019s average taken away", hint: "Take our firm: push it out, pull it in",
      at(s, box) {
        const f = frame(s, box), l = 1 - s.pull; return [f.X(s.q.mx + l * (s.gx[s.own] - s.q.mx)), f.Y(s.q.my + l * (s.gy[s.own] - s.q.my))];
      },
      of(x, y, s, box) {
        const f = frame(s, box), x0 = f.X(s.gx[s.own]), y0 = f.Y(s.gy[s.own]), dx = f.X(s.q.mx) - x0, dy = f.Y(s.q.my) - y0;
        return ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy);
      },
      text: (s) => `${fixed(s.pull * 100)} percent taken away, slope ${signed(s.b, 2)}`,
    },
  };

  const WIDE = 1.75, HIGH = 1.7;
  const view4 = (s, box) => {
    const z = ease(s.zoom);
    return frame(s, box, mix(s.x0, s.q.mx - WIDE, z), mix(s.x1, s.q.mx + WIDE, z), mix(s.y0, s.q.my - HIGH, z), mix(s.y1, s.q.my + HIGH, z));
  };
  const inner = {
    id: "within", kind: "The within slope", enter: 900, hold: 9000, after: 700,
    drive: { zoom: [[300, 0], [2300, 1]], band: [[2300, 0], [3300, 1]], move: [[0, 0]] },
    at(s) {
      const d = s.x[s.mine] - s.gx[s.own];
      s.b = s.within + s.move * d / s.q.wxx;
      const yy = s.q.wyy + 2 * s.move * (s.y[s.mine] - s.gy[s.own]) + s.move * s.move * (1 - 1 / T);
      s.err = Math.sqrt((yy - s.b * s.b * s.q.wxx) / s.df / s.q.wxx);
      s.half = math.tOut(0.95, s.df) * s.err;
    },
    figure: (s) => `${signed(s.b, 2)} \u00b1 ${fixed(s.half, 2)}`,
    say: (s) => (Math.abs(s.move) > 0.02 ? "One year of one firm moves the slope this much." : "A firm that advertises above its own average tends to sell above it."),
    note: (s) => `Eight averages are spent: ${N} observations leave ${s.df} degrees of freedom.`,
    draw(p, s, box) {
      const f = view4(s, box), z = ease(s.zoom);
      const cx = f.X(s.q.mx), cy = f.Y(s.q.my);
      p.as("axis").hairline(box.x, mix(box.y + box.h, cy, z), box.x + box.w, mix(box.y + box.h, cy, z), { k: 0.17 })
        .hairline(mix(box.x, cx, z), box.y, mix(box.x, cx, z), box.y + box.h, { k: 0.14 });
      p.label("ax", box.x + box.w, box.foot, z > 0.5 ? "advertising, against its own average" : "advertising", { align: "r" })
        .label("ay", mix(box.x, cx, z) + (z > 0.5 && box.phone ? -8 : 8), box.y, z > 0.5 ? "sales, against its own average" : "sales", { align: z > 0.5 && box.phone ? "r" : "l" });
      p.as("band", { from: null });
      const n = box.small ? 36 : 72;
      for (let i = 0; i <= n; i++) {
        const v = f.x0 + (f.x1 - f.x0) * i / n, d = v - s.q.mx, m = s.q.my + s.b * d, q = Math.abs(d) * s.half * s.band;
        p.mark(f.X(v), clamp(f.Y(m - q), box.y - 8, box.y + box.h + 8), f.X(v), clamp(f.Y(m + q), box.y - 8, box.y + box.h + 8), 0.7, 0.13 * s.band, 0.02 * s.band, 0, TONE.ice, 0);
      }
      p.as("obs", { lag: 0.2 });
      const o = { r: box.small ? 2.4 : 3.2, k: 0.5, glow: 0.02 };
      for (let i = 0; i < N; i++) {
        const g = (i / T) | 0, [x, y] = seen(s, i, 0, 1), d = g === s.own ? -s.move / T : 0;
        o.k = i === s.mine ? 0 : g === s.own ? 0.74 : 0.46;
        p.point(f.X(x), clamp(f.Y(y + d), box.y - 20, box.y + box.h + 20), o);
      }
      p.as("turned");
      across(p, f, s.q.mx, s.q.my, s.b, { tone: "ice", w: strong(box) * 1.15, core: 2, glow: 1.1, heat: 0.75 });
      const m = seen(s, s.mine, 0, 1);
      p.me(f.X(m[0]), f.Y(m[1] + s.move * (1 - 1 / T)));
    },
    touch: {
      key: "move", min: -3.2, max: 1.6, step: 0.2, back: true, after: 2500, label: "Sales of our firm in one year", hint: "Take our light and move it",
      at(s, box) { const f = view4(s, box), m = seen(s, s.mine, 0, 1); return [f.X(m[0]), f.Y(m[1] + s.move * (1 - 1 / T))]; },
      of(x, y, s, box) {
        const f = view4(s, box), m = seen(s, s.mine, 0, 1); return ((box.y + box.h - y) / box.h * (f.y1 - f.y0) + f.y0 - m[1]) / (1 - 1 / T);
      },
      text: (s) => `moved by ${signed(s.move, 1)}, slope ${signed(s.b, 2)}`,
    },
  };

  const spotOf = (l) => l / (1 + l);
  function rig(s, box) {
    const phone = box.phone, lo = -0.68, hi = 0.92, X = (u) => box.x + u * box.w, Y = (v) => box.y + (hi - v) / (hi - lo) * box.h;
    const w = box.w * (phone ? 0.5 : 0.36), h = phone ? box.h * 0.33 : Math.min(w * 0.52, box.y - box.top + box.h * 0.36),
      inset = { ...box, x: box.x + box.w - w, y: phone ? box.y + 4 : box.top + 40, w, h: phone ? h : h - 8 };
    return { X, Y, inset };
  }
  const dial = {
    id: "dial", kind: "One dial, four estimators", enter: 1300, hold: 12000, after: 900,
    drive: { u: [[1500, 1], [3600, 0.5], [4700, 0.5], [6900, -1]] },
    at(s) {
      if (s.u < 0.5 && !s.held) s.u = mix(spotOf(s.keep), 0.5, clamp((s.u + 1) / 1.5, 0, 1));
      s.l = s.u > 0.9995 ? 1e9 : s.u / (1 - s.u);
      s.b = slopeAt(s.q, s.l);
      s.near = Math.abs(s.u - spotOf(s.keep)) < 0.006 ? "random" : s.u < 0.004 ? "within" : Math.abs(s.u - 0.5) < 0.006 ? "pooled" : s.u > 0.996 ? "between" : "";
    },
    figure: (s) => ({ text: signed(s.b, 2), tone: s.b < 0 ? "amber" : "" }),
    say: (s) => ({ random: "Random effects assumes levels unrelated to advertising. Here that is false.", within: "Within: only changes inside a firm, whatever its level.", pooled: "Pooled: averages and changes count alike.", between: "Now the light is the estimate. Between: only firm averages count." })[s.near] || (s.l < 1 ? `Firm averages count ${share(s.l * s.l)} as much as changes inside firms.` : `Changes inside firms count ${share(1 / s.l / s.l)} as much as firm averages.`),
    note: (s) => (s.near === "random" || s.near === "within" ? `Hausman sets the two against each other: H = ${fixed(s.hausman)}, p ${s.p < 0.001 ? "below 0.001" : "= " + fixed(s.p, 3)}.` : `The true effect is ${signed(TRUE_B, 2)}.`),
    draw(p, s, box) {
      const g = rig(s, box), phone = box.phone, l = s.l, b = Math.min(1, l), w = l > 1 ? 1 / l : 1, f = frame(s, g.inset);
      p.as("axis").hairline(box.x, g.Y(0), box.x + box.w, g.Y(0), { k: 0.17 });
      p.as("truth", { from: null }).dash(box.x, g.Y(TRUE_B), box.x + box.w * (phone ? 0.46 : 0.6), g.Y(TRUE_B), { k: 0.42 });
      const pts = [];
      for (let i = 0; i <= 140; i++) { const u = i / 140; pts.push([g.X(u), g.Y(slopeAt(s.q, u > 0.9999 ? 1e9 : u / (1 - u)))]); }
      p.as("curve", { from: "band" }).path(pts, { tone: "ice", w: strong(box), k: 0.8 });
      p.as("obs", { lag: 0.3 });
      const o = { r: box.small ? 1.3 : 1.8, k: 0.42, glow: 0 };
      for (let i = 0; i < N; i++) { const [x, y] = seen(s, i, b, w); p.point(f.X(x), f.Y(y), o); }
      p.as("turned");
      across(p, f, s.q.mx, s.q.my, s.b, { tone: s.b < 0 ? "amber" : "ice", w: 1.2, core: 1.8, glow: 0.6, heat: 0.6 });
      const marks = [["within", 0, s.within], ["random", spotOf(s.keep), s.random], ["pooled", 0.5, s.pooled], ["between", 1, s.between]];
      p.as("stops", { from: null });
      for (const [name, u, v] of marks) {
        const x = g.X(u), y = g.Y(v), on = s.near === name;
        p.point(x, y, { r: box.small ? 2.6 : 3.4, k: on ? 0.9 : 0.55, tone: "ice" });
        p.label(name, name === "random" ? x + 28 : x, name === "within" ? Math.max(y - 10, box.y + 18) : name === "random" ? y - 4 : y + 16, (name === "random" ? "random effects" : name) + " " + signed(v, 2), { align: u === 1 ? "r" : u === 0.5 ? "c" : "l", up: name === "within", mid: name === "random", hot: on, tone: on ? "white" : "" });
      }
      p.label("truth", box.x + box.w * (phone ? 0.46 : 0.6), g.Y(TRUE_B) + 6, box.small ? "truth " + signed(TRUE_B, 2) : "true effect " + signed(TRUE_B, 2), { align: "r" });
      p.label("zero", box.x + box.w, g.Y(0) - 5, "slope 0", { align: "r", up: true })
        .label("left", box.x, box.foot, "only changes inside firms", {})
        .label("right", box.x + box.w, box.foot, "only firm averages", { align: "r" });
      p.me(g.X(s.u), g.Y(s.b));
    },
    touch: {
      key: "u", min: 0, max: 1, step: 0.02, after: 7000, label: "Weight of the firm averages", hint: "Take the light and turn the dial",
      at(s, box) { const g = rig(s, box); return [g.X(s.u), g.Y(s.b)]; },
      of(x, y, s, box) {
        const u = clamp((x - box.x) / box.w, 0, 1); for (const q of [0, spotOf(s.keep), 0.5, 1]) if (Math.abs(u - q) < 0.014) return q; return u;
      },
      near(x, y, s, box) {
        const g = rig(s, box), u = clamp((x - box.x) / box.w, 0, 1); return Math.abs(y - g.Y(slopeAt(s.q, u > 0.999 ? 1e9 : u / (1 - u)))) < 26;
      },
      text: (s) => `slope ${signed(s.b, 2)}${s.near ? ", " + s.near : ""}`,
    },
  };

  const film = { title: "Panel data", poster: "levels", make, pictures: [pooled, levels, slide, inner, dial], pure: { G, T, N, TRUE_B, sums, slopeAt, seen } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("panel", film);
})();
