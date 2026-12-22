(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, scatter, fixed, pct, math } = L;
  const N = 140, SEED = "logit 43", MOST = 12;
  const one = (v) => Math.round(v * 10) / 10;
  const curve = (z) => 1 / (1 + Math.exp(-z));

  const small = (box) => box.small || box.w < 560;
  function world() {
    const r = L.rng(SEED), rows = [];
    for (let i = 0; i < N; i++) {
      const h = one(clamp(5.4 + 2.5 * r.normal(), 0.2, MOST));
      rows.push({ h, y: r.uniform() < curve(1.2 * (h - 5.3)) ? 1 : 0 });
    }
    return rows;
  }

  function climb(rows, probit) {
    let a = 0, b = 0, steps = 0;
    for (; steps < 60; steps++) {
      let g0 = 0, g1 = 0, w0 = 0, w1 = 0, w2 = 0;
      for (const { h, y } of rows) {
        const z = a + b * h, p = probit ? math.cdf(z) : curve(z), g = probit ? (y ? math.pdf(z) / p : -math.pdf(z) / (1 - p)) : y - p,
          w = probit ? g * (g + z) : p * (1 - p);
        g0 += g; g1 += g * h; w0 += w; w1 += w * h; w2 += w * h * h;
      }
      const det = w0 * w2 - w1 * w1, da = (w2 * g0 - w1 * g1) / det, db = (w0 * g1 - w1 * g0) / det;
      a += da; b += db;
      if (Math.abs(da) + Math.abs(db) < 1e-12) break;
    }
    return { a, b, mid: -a / b, steps };
  }

  const chance = (q, b, mid) => curve((q.y ? 1 : -1) * b * (q.h - mid));
  const height = (rows, b, mid) => rows.reduce((s, q) => s - Math.log1p(Math.exp((q.y ? -1 : 1) * b * (q.h - mid))), 0);

  const wrong = (rows, cut) => rows.filter((q) => (q.h >= cut) !== (q.y === 1)).length;
  function sorted(rows) {
    let best = [0, rows.length];
    for (let k = 0; k <= 10 * MOST; k++) { const n = wrong(rows, k / 10); if (n < best[1]) best = [k / 10, n]; }
    return best;
  }

  function study(rows) {
    const line = math.line(rows.map((q) => q.h), rows.map((q) => q.y)), logit = climb(rows, false), probit = climb(rows, true);
    const straight = (h) => line.a + line.b * h, at = (h) => curve(logit.a + logit.b * h), too = (h) => math.cdf(probit.a + probit.b * h);
    const slope = (h) => logit.b * at(h) * (1 - at(h));
    let apart = 0;
    for (let i = 0; i <= 1200; i++) apart = Math.max(apart, Math.abs(at(i / 100) - too(i / 100)));
    return {
      line, logit, probit, straight, at, too, slope, apart, passed: rows.filter((q) => q.y).length, over: rows.filter((q) => straight(q.h) > 1 || straight(q.h) < 0).length,
      best: sorted(rows), mean: math.mean(rows.map((q) => slope(q.h))), top: height(rows, logit.b, logit.mid), me: rows.reduce((m, q, i) => (q.h > rows[m].h ? i : m), 0),
    };
  }

  const STEEP = 4, SEG = 96;
  const make = () => {
    const rows = world(), q = study(rows);
    return { rows, q, rise: Array.from({ length: SEG + 1 }, (_, i) => height(rows, STEEP * i / SEG, q.logit.mid)) };
  };

  function seats(s, box) {
    const pitch = small(box) ? 5.4 : box.W > 2000 ? 18 : 11.6, cols = Math.max(20, Math.round(box.w / pitch)), full = new Map(), out = [];
    for (const { h, y } of s.rows) {
      const col = Math.min(cols - 1, Math.floor(h / MOST * cols)), key = 2 * col + y, row = full.get(key) || 0;
      full.set(key, row + 1);
      out.push([box.x + (col + 0.5) / cols * box.w, row, key]);
    }
    for (const e of out) e.push(full.get(e[2]));
    return out;
  }

  const frame = (tight) => (tight ? [1.03, -0.03] : [1.55, -0.3]);
  const spot = (h, v, box) => { const [hi, lo] = frame(); return [box.x + h / MOST * box.w, box.y + (hi - v) / (hi - lo) * box.h]; };
  function scene(p, s, box, tight) {
    const [hi, lo] = frame(tight), H = box.h * (tight ? 0.64 : 1), X = (h) => box.x + h / MOST * box.w, Y = (v) => box.y + (hi - v) / (hi - lo) * H,
      deep = box.y + box.h;
    p.as("rail").hairline(box.x, Y(1), box.x + box.w, Y(1), { k: 0.3 }).hairline(box.x, Y(0), box.x + box.w, Y(0), { k: 0.3 });
    if (!tight) {
      p.label("one", box.x, Y(1) + (small(box) ? 7 : 9), "passed, 100%");
      p.label("nil", box.x + box.w, Y(0) + (small(box) ? 7 : 9), "failed, 0%", { align: "r" });
    }
    return { X, Y, deep, r: small(box) ? 2.1 : 3.7, dy: small(box) ? 5 : box.W > 2000 ? 14 : 8.8, lean: small(box) ? 1.5 : box.W > 2000 ? 4.4 : 3, seat: seats(s, box) };
  }
  const hours = (p, box, at = box.foot) => {
    for (const h of small(box) ? [0, 6, 12] : [0, 3, 6, 9, 12]) {
      p.label("h" + h, box.x + h / MOST * box.w, at, h === 12 ? "12 hours of study" : String(h), { align: h === 12 ? "r" : h ? "c" : "l" });
    }
  };

  function trace(p, f, X, Y, o = {}) {
    p.as(o.name || "curve", o.way);
    const seg = p.box.W < 520 ? SEG / 2 : SEG, to = seg * (o.upto === undefined ? 1 : o.upto);
    for (let i = 0; i < seg && i < to; i++) {
      const a = i / seg * MOST, b = (i + 1) / seg * MOST, u = f(a), v = f(b), out = u > 1.0001 || u < -0.0001;
      p.lit(X(a), Y(u), X(b), Y(v), o.w || (small(p.box) ? 1.05 : 1.35), { tone: out ? "amber" : o.tone || "ice", k: o.k || 0.82 });
    }
  }
  const crowd = (p, s, c, k) => {
    p.as("obs");
    s.rows.forEach((q, i) => { if (i !== s.q.me) p.point(c.seat[i][0], c.Y(q.y) - (q.y ? 1 : -1) * (c.seat[i][1] + 0.9) * c.dy, { r: c.r, k }); });
  };
  const reach = (x, y, s, box) => (x - box.x) / box.w * MOST;
  const student = (hint) => ({ key: "h", min: 0, max: MOST, step: 0.1, label: "Hours of study", hint });
  const clock = (h) => fixed(h, 1) + " hours";

  const theOutcomes = {
    id: "outcomes", kind: (s) => (s.held ? "On the wrong side" : "Zeros and ones"), hold: 7000,
    start: { fall: 1, show: 1 }, drive: { show: [[300, 0], [1100, 1]], fall: [[500, 0], [3600, 1, "line"]] },
    down: (s, i) => ease((s.fall - (i === s.q.me ? 0 : 0.14 + 0.6 * scatter(i))) / 0.26),
    at(s) { if (s.cut === undefined) s.cut = s.q.best[0]; s.line = one(s.cut); s.miss = wrong(s.rows, s.line); },
    figure: (s) => (s.held ? { text: s.miss + " of " + N, tone: "amber" } : s.rows.filter((q, i) => q.y && theOutcomes.down(s, i) > 0.5).length + " of " + N),
    say: (s) => (s.held ? `Cut at ${clock(s.line)}: ${s.miss} students land on the wrong side.` : "Each student passed or failed. Nothing lies between."),
    note(s) {
      if (!s.held) return "Simulated: 140 students, placed by their hours of study.";
      return `Even the best cut, at ${clock(s.q.best[0])}, misses ${s.q.best[1]}. Zeros and ones need a chance, not a cut.`;
    },
    draw(p, s, box) {
      const c = scene(p, s, box);
      hours(p, box);
      if (s.held) p.as("cut", { from: null }).beam(c.X(s.cut), c.Y(1.32), c.X(s.cut), c.Y(-0.27), { tone: "ice", w: small(box) ? 1.1 : 1.5, k: 0.7 });
      p.as("obs");
      s.rows.forEach((q, i) => {
        const off = s.held && (q.h >= s.line) !== (q.y === 1), u = this.down(s, i), [x, row, , n] = c.seat[i],
          y = mix(c.Y(0.5) - (row - (n - 1) / 2) * c.dy, c.Y(q.y) - (q.y ? 1 : -1) * (row + 0.9) * c.dy, u);
        if (i === s.q.me) p.me(x, y); else p.as("obs").point(x, y, { r: c.r, k: off ? 0.95 : s.show * mix(0.26, 0.56, u), tone: off ? "amber" : "white" });
      });
    },
    touch: {
      key: "cut", min: 0, max: MOST, step: 0.1, after: 3800, label: "A cut in hours", hint: "Sort them with one cut",
      text: (s) => clock(s.line) + ", " + s.miss + " on the wrong side", at: (s, box) => spot(s.cut, 0.5, box), of: reach,
    },
  };

  const theLine = {
    id: "line", kind: "The straight line",
    start: { turn: 1 }, drive: { turn: [[500, 0], [2600, 1]] },
    at(s) { if (s.h === undefined) s.h = s.rows[s.q.me].h; s.v = s.q.line.my + s.q.line.b * s.turn * (s.h - s.q.line.mx); },
    figure: (s) => ({ text: pct(s.v), tone: s.v > 1 || s.v < 0 ? "amber" : "ice" }),
    say(s) {
      if (s.v > 1) return `${s.held ? `After ${clock(s.h)} the line promises` : "The line promises this student"} a ${pct(s.v)} chance of passing.`;
      return `At ${clock(s.h)} the line ${s.v < 0 ? "falls below zero. No chance can" : "promises " + pct(s.v)}.`;
    },
    note: (s) => "Least squares on zeros and ones. " + s.q.over + " of its " + N + " promises lie outside 0 to 100%.",
    draw(p, s, box) {
      const c = scene(p, s, box), f = (h) => s.q.line.my + s.q.line.b * s.turn * (h - s.q.line.mx), gap = small(box) ? 3 : 5;
      hours(p, box);
      crowd(p, s, c, 0.3);
      p.as("over", { from: "curve" });
      for (let x = box.x + gap / 2; x < box.x + box.w; x += gap) {
        const v = f((x - box.x) / box.w * MOST);
        if (v > 1 || v < 0) p.beam(x, c.Y(v > 1 ? 1 : 0), x, c.Y(v), { tone: "amber", w: 0.7, core: 0.34, glow: 0.12, heat: 0 });
      }
      trace(p, f, c.X, c.Y);
      p.as("drop").beam(c.X(s.h), c.Y(0), c.X(s.h), c.Y(s.v), { w: 0.7, k: 0.36 });
      p.me(c.X(s.h), c.Y(s.v));
    },
    touch: {
      ...student("Move the student"), text: (s) => clock(s.h) + ", " + pct(s.v),
      at: (s, box) => spot(s.h, s.v, box), of: reach,
    },
  };

  const theCurve = {
    id: "curve", kind: "The curve that bends",
    start: { bend: 1, twin: 1 }, drive: { bend: [[500, 0], [2800, 1]], twin: [[3200, 0], [4700, 1]] },
    at(s) { if (s.h === undefined) s.h = s.rows[s.q.me].h; s.v = mix(s.q.straight(s.h), s.q.at(s.h), s.bend); },
    figure: (s) => ({ text: pct(s.v, 1), tone: s.v > 1 || s.v < 0 ? "amber" : "ice" }),
    say(s) {
      if (!s.held) return "The logistic curve bends every promise back between 0 and 100%.";
      return `At ${clock(s.h)}: logit ${pct(s.q.at(s.h), 1)}, probit ${pct(s.q.too(s.h), 1)}, straight line ${pct(s.q.straight(s.h))}.`;
    },
    note: (s) => "The probit curve never strays more than " + fixed(100 * s.q.apart, 1) + " points from it.",
    draw(p, s, box) {
      const c = scene(p, s, box), f = (h) => mix(s.q.straight(h), s.q.at(h), s.bend);
      hours(p, box);
      crowd(p, s, c, 0.34);
      trace(p, f, c.X, c.Y);
      if (s.twin > 0) {
        trace(p, s.q.too, c.X, c.Y, { name: "twin", way: { from: null }, upto: s.twin, tone: "violet", w: small(box) ? 0.7 : 0.9, k: 0.62 });
        if (s.twin > 0.98) {
          const h = s.q.logit.mid + 1.5;
          p.label("logit", c.X(s.q.logit.mid - 1.25), c.Y(s.q.at(s.q.logit.mid - 0.9)), "logit", { tone: "ice", align: "r", up: true });
          p.label("probit", c.X(h), c.Y(s.q.too(h)) + 14, "probit");
        }
      }
      p.as("drop").beam(c.X(s.h), c.Y(0), c.X(s.h), c.Y(s.v), { w: 0.7, k: 0.36 });
      p.me(c.X(s.h), c.Y(s.v));
    },
    touch: {
      ...student("Move the student"), text: (s) => clock(s.h) + ", " + pct(s.v, 1), at: (s, box) => spot(s.h, s.v, box), of: reach,
    },
  };

  const theLikelihood = {
    id: "likelihood", kind: "Log-likelihood", hold: 9000,
    drive: { go: [[600, 0], [3200, 1.9], [5600, 1]] },
    at(s) { if (s.b === undefined) s.b = s.q.logit.b * s.go; s.l = height(s.rows, s.b, s.q.logit.mid); },
    figure: (s) => ({ text: fixed(s.l, 1), tone: "ice" }),
    say: (s) => (s.held && s.q.top - s.l > 0.05 ? "Steepness " + fixed(s.b, 2) + " stands " + fixed(s.q.top - s.l, 1) + " below the top of the hill."
      : "Each beam is the chance the curve gave to what happened."),
    note: (s) => "Their logs add up to the height of the hill. Its top, " + fixed(s.q.top, 1) + ", is the logit fit. Amber: what the curve least expected.",
    strip(s, box) {
      const top = box.y + box.h * 0.73, H = box.h * 0.27, lo = -N * Math.LN2 * 1.04;
      return { X: (b) => box.x + b / STEEP * box.w, Y: (l) => top + (s.q.top - l) / (s.q.top - lo) * H };
    },
    draw(p, s, box) {
      const c = scene(p, s, box, true), z = this.strip(s, box), mid = s.q.logit.mid, w = small(box) ? 0.55 : 0.85;
      p.as("obs");
      s.rows.forEach((q, i) => {
        const v = curve(s.b * (q.h - mid)), g = q.y ? v : 1 - v, [x0, row, , n] = c.seat[i], x = x0 + (row - (n - 1) / 2) * c.lean, low = g < 0.2;
        p.beam(x, c.Y(q.y ? 0 : 1), x, c.Y(v), { tone: low ? "amber" : "white", w: low ? w * 1.7 : w, k: low ? 0.8 : 0.13 + 0.3 * g });
      });
      trace(p, (h) => curve(s.b * (h - mid)), c.X, c.Y, { k: 0.95 });
      const pts = s.rise.map((l, i) => [z.X(STEEP * i / SEG), z.Y(l)]);
      p.as("hill", { from: null }).path(pts, { tone: "ice", k: 0.5, w: small(box) ? 0.9 : 1.1 });
      p.as("fall", { from: null }).area(pts, box.y + box.h, { tone: "ice", core: 0.05, glow: 0.01 });
      p.label("flat", box.x, box.foot, "flat");
      p.label("step", box.x + box.w, box.foot, "a step", { align: "r" });
      p.label("b", clamp(z.X(s.b), box.x + 92 * p.z, box.x + box.w - 104 * p.z), box.foot, "steepness " + fixed(s.b, 2), { align: "c", hot: true });
      p.me(z.X(s.b), z.Y(s.l));
    },
    touch: {
      key: "b", min: 0, max: STEEP, step: 0.05, label: "Steepness", hint: "Bend the curve", after: 5600,
      text: (s) => "steepness " + fixed(s.b, 2) + ", log-likelihood " + fixed(s.l, 1), at: (s, box) => {
        const z = theLikelihood.strip(s, box);
        return [z.X(s.b), z.Y(s.l)];
      },
      of: (x, y, s, box) => (x - box.x) / box.w * STEEP,
    },
  };

  const theSlope = {
    id: "slope", kind: "Marginal effect", hold: 9000,
    drive: { go: [[900, 0], [4200, 1], [6600, 2]] },
    at(s) {
      if (s.h === undefined) s.h = s.go < 1 ? mix(s.rows[s.q.me].h, s.q.logit.mid, s.go) : mix(s.q.logit.mid, 7.4, s.go - 1);
      s.v = s.q.at(s.h);
      s.m = s.q.slope(s.h);
    },
    figure: (s) => fixed(100 * s.m, 1) + " points",
    say: (s) => "At " + clock(s.h) + " the curve climbs " + fixed(100 * s.m, 1) + " points an hour.",
    note: (s) => "Averaged over all " + N + " students: " + fixed(100 * s.q.mean, 1) + ". The straight line said " + fixed(100 * s.q.line.b, 1) + " to everyone.",
    draw(p, s, box) {
      const c = scene(p, s, box, true), base = box.y + box.h, top = s.q.logit.b / 4, V = (m) => base - m / top * box.h * 0.26, w = small(box) ? 0.6 : 0.95;
      hours(p, box);
      p.as("obs");
      s.rows.forEach((q, i) => {
        const m = s.q.slope(q.h), [x0, row, , n] = c.seat[i], x = x0 + (row - (n - 1) / 2) * c.lean;
        p.beam(x, base, x, V(m), { w, k: 0.14 + 0.36 * m / top });
      });
      trace(p, s.q.at, c.X, c.Y, { k: 0.7 });
      const bell = Array.from({ length: SEG + 1 }, (_, i) => { const h = MOST * i / SEG; return [c.X(h), V(s.q.slope(h))]; });
      p.as("hill").path(bell, { tone: "ice", k: 0.5, w: small(box) ? 0.9 : 1.1 });
      p.as("fall").area(bell, base, { tone: "ice", core: 0.05, glow: 0.01 });
      p.as("mean", { from: null }).dash(box.x, V(s.q.mean), box.x + box.w, V(s.q.mean), { tone: "ice", k: 0.4 });
      p.label("mean", box.x, V(s.q.mean) - 5, "average " + fixed(100 * s.q.mean, 1), { up: true, tone: "ice" });
      const x = c.X(s.h), y = c.Y(s.v), run = box.w / MOST, up = c.Y(s.v + s.m) - y,
        far = Math.min(small(box) ? 1.7 : 1.5, (small(box) ? 58 : 170 * p.z) / Math.hypot(run, up)), on = Math.min(far, (box.y + 2 - y) / up);
      p.as("touch", { from: "curve" }).beam(x - far * run, y - far * up, x + on * run, y + on * up, { w: small(box) ? 1.2 : 1.6, k: 0.95 });
      p.as("drop", { from: null }).beam(x, V(s.m), x, y, { w: 0.7, k: 0.3 });
      p.me(x, y);
    },
    touch: {
      ...student("Slide along the curve"), after: 1500, text: (s) => clock(s.h) + ", " + fixed(100 * s.m, 1) + " points an hour",
      at: (s, box) => [box.x + s.h / MOST * box.w, box.y + (1.03 - s.v) / 1.06 * box.h * 0.64], of: reach,
    },
  };

  const pictures = [theOutcomes, theLine, theCurve, theLikelihood, theSlope];

  const FILM = { title: "Logit and probit", poster: 3, make, pictures };
  const PURE = { N, MOST, world, wrong, study, climb, chance, height, curve };
  if (typeof document === "undefined") { globalThis.__FilmTest = Object.assign(PURE, FILM); return; }
  L.film("logit", FILM);
})();
