(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, math, fixed, signed, TONE } = L;
  const N = 200, HALF = N / 2, REPS = 1000, TRUE_B = 0.3, GAMMA = 1.2, JUMP = 2, NOISE_X = 0.9, NOISE_Y = 0.6, LO = -0.5, HI = 1.5,
    TIGHT = Math.sqrt(GAMMA * GAMMA + NOISE_Y * NOISE_Y) / JUMP / Math.sqrt(N / 4);

  function groups(x, y, z) {
    const m = { x0: 0, x1: 0, y0: 0, y1: 0 };
    for (let i = 0; i < N; i++) { if (z[i]) { m.x1 += x[i] / HALF; m.y1 += y[i] / HALF; } else { m.x0 += x[i] / HALF; m.y0 += y[i] / HALF; } }
    let wxx = 0, wxy = 0, wyy = 0;
    for (let i = 0; i < N; i++) { const u = x[i] - (z[i] ? m.x1 : m.x0), v = y[i] - (z[i] ? m.y1 : m.y0); wxx += u * u; wxy += u * v; wyy += v * v; }
    const dx = m.x1 - m.x0, dy = m.y1 - m.y0;
    return { ...m, mx: (m.x0 + m.x1) / 2, my: (m.y0 + m.y1) / 2, dx, dy, wxx, wxy, wyy, bxx: N / 4 * dx * dx, bxy: N / 4 * dx * dy };
  }

  function make() {
    const r = rng("iv-55"), z = new Uint8Array(N), u = new Float64Array(N), v = new Float64Array(N), x = new Float64Array(N), y = new Float64Array(N),
      e = new Float64Array(N), szv = new Float64Array(REPS), sze = new Float64Array(REPS);
    for (let k = 0; k < REPS; k++) for (let i = 0; i < N; i++) {
      const a = r.normal(), s = a + NOISE_X * r.normal(), q = NOISE_Y * r.normal(), won = i % 2, w = won - 0.5;
      szv[k] += w * s; sze[k] += w * (GAMMA * a + q);
      if (k) continue;
      z[i] = won; u[i] = a; v[i] = s; e[i] = q; x[i] = 12 + JUMP * won + s; y[i] = TRUE_B * x[i] + GAMMA * a + q;
    }
    const g = groups(x, y, z), ols = math.line(x, y), iv = g.dy / g.dx, a = g.my - iv * g.mx;
    let ssr = 0, su = 0, sxu = 0, sxe = 0;
    for (let i = 0; i < N; i++) { ssr += (y[i] - a - iv * x[i]) ** 2; }
    const mu = math.mean(u), me = math.mean(e);
    for (let i = 0; i < N; i++) { su += (z[i] ? 1 : -1) * u[i] / HALF; sxu += (x[i] - ols.mx) * (u[i] - mu); sxe += (x[i] - ols.mx) * (e[i] - me); }
    const s2x = g.wxx / (N - 2), rank = new Uint16Array(N), by = Array.from(u.keys()).sort((p, q) => u[p] - u[q]);
    by.forEach((i, k) => { rank[i] = k; });
    let mine = 1;
    for (let i = 1; i < N; i += 2) if (Math.abs(x[i] - 14.6) + Math.abs(y[i] - 5.6) < Math.abs(x[mine] - 14.6) + Math.abs(y[mine] - 5.6)) mine = i;
    const bias = sxu / ols.sxx, drift = sxe / ols.sxx, full = Float64Array.from(szv, (q, k) => TRUE_B + sze[k] / (JUMP * N / 4 + q)),
      strong = math.density(full.filter((q) => q >= LO && q < HI), LO, HI, 130);
    return { z, u, v, x, y, e, g, ols, iv, a, seIv: Math.sqrt(ssr / (N - 2) / g.bxx), gapU: su, s2x, F: g.dx * g.dx * N / 4 / s2x, rank, mine, bias, drift, strong, szv, sze, x0: Math.min(...x) - 0.3, x1: Math.max(...x) + 0.3, y0: Math.min(...y) - 0.35, y1: Math.max(...y) + 0.35 };
  }

  const frame = (s, box) => ({ X: (v) => box.x + (v - s.x0) / (s.x1 - s.x0) * box.w, Y: (v) => box.y + box.h - (v - s.y0) / (s.y1 - s.y0) * box.h, back: (y) => s.y0 + (box.y + box.h - y) / box.h * (s.y1 - s.y0) });
  const bright = (s, i, t) => mix(0.46, 0.05 + 0.85 * (s.rank[i] / (N - 1)) ** 1.6, t);
  function axes(p, box, x, y) {
    p.as("axis", { from: null }).hairline(box.x, box.y + box.h, box.x + box.w, box.y + box.h, { k: 0.17 })
      .hairline(box.x, box.y, box.x, box.y + box.h, { k: 0.1 });
    p.label("ax", box.x + box.w, box.foot, x, { align: "r" }).label("ay", box.x + 8, box.y, y, {});
  }
  function through(p, s, box, f, mx, my, b, o, grow = 1) {
    let a = s.x0, z = mix(s.x0, s.x1, grow);
    const lim = (x, y) => (y > s.y1 ? mx + (s.y1 - my) / b : y < s.y0 ? mx + (s.y0 - my) / b : x);
    a = lim(a, my + b * (a - mx)); z = Math.min(z, lim(s.x1, my + b * (s.x1 - mx)));
    p.beam(f.X(a), f.Y(my + b * (a - mx)), f.X(z), f.Y(my + b * (z - mx)), o);
    return [f.X(z), f.Y(my + b * (z - mx)), f.X(a), f.Y(my + b * (a - mx))];
  }
  const thick = (box) => (box.small ? 1.1 : 1.6);
  const dot = (box) => (box.small ? 2.1 : 2.8);

  const hidden = {
    id: "hidden", kind: "A year of school seems to pay", enter: 1500, hold: 10400, after: 2300,
    drive: { grow: [[1500, 0], [2700, 1]], shown: [[4600, 0], [6000, 1]], tie: [[0, GAMMA]] },
    at(s) { s.b = TRUE_B + s.tie * s.bias + s.drift; s.my = math.mean(s.y) + (s.tie - GAMMA) * math.mean(s.u); },
    figure: (s) => ({ text: signed(s.b, 2), tone: s.shown > 0.5 && s.b - TRUE_B > 0.06 ? "amber" : "" }),
    say: (s) => (s.held ? (Math.abs(s.tie) < 0.08 ? "Without the hidden cause the line tells the truth." : `Ability now lifts pay by ${fixed(s.tie, 1)}, and the line follows.`) : s.shown < 0.5 ? "More school, more pay. The line looks sure of itself." : "Now brighter is abler: ability lifts school and pay, and nobody measured it."),
    note: `Simulated: a year of school truly adds ${fixed(TRUE_B, 2)}. The rest is ability.`,
    draw(p, s, box) {
      const f = frame(s, box), o = { r: dot(box), k: 0.46 };
      axes(p, box, "years of school", "pay");
      p.as("obs", { from: null, lag: 0.7, by: "x" });
      for (let i = 0; i < N; i++) { o.k = i === s.mine ? 0 : bright(s, i, s.shown); p.point(f.X(s.x[i]), f.Y(s.y[i] + (s.tie - GAMMA) * s.u[i]), o); }
      p.me(f.X(s.x[s.mine]), f.Y(s.y[s.mine] + (s.tie - GAMMA) * s.u[s.mine]));
      p.as("truth", { from: null });
      const t = (v) => s.my + TRUE_B * (v - s.ols.mx);
      p.dash(f.X(s.x0), f.Y(t(s.x0)), f.X(s.x1), f.Y(t(s.x1)), { k: 0.5 * s.shown });
      if (s.shown > 0.9) p.label("truth", box.x + box.w, f.Y(t(s.x1)) + 6 + 70 * (f.Y(t(s.x0)) - f.Y(t(s.x1))) / box.w, "truth " + signed(TRUE_B, 2), { align: "r" });
      p.as("line", { from: null });
      const wrong = s.shown > 0.5 && Math.abs(s.b - TRUE_B) > 0.06,
        e = through(p, s, box, f, s.ols.mx, s.my, s.b, { tone: wrong ? "amber" : "ice", w: thick(box), core: 2 * Math.min(1, s.grow * 4), glow: mix(0.9, 0.4, s.shown) * Math.min(1, s.grow * 4), heat: 0.65 }, s.grow);
      if (s.grow > 0.98) p.label("slope", e[2] + 10, e[3] + 9, "line " + signed(s.b, 2), { hot: true, tone: wrong ? "amber" : "ice" });
    },
    touch: {
      key: "tie", min: -0.4, max: 1.6, step: 0.1, back: true, after: 6100, label: "How much ability lifts pay", hint: "Take the line and press it to the truth",
      at(s, box) {
        const f = frame(s, box), v = Math.min(s.ols.mx + 2.1, s.ols.mx + (s.y1 - s.my) / Math.max(0.05, s.b) * 0.92);
        return [f.X(v), f.Y(s.my + s.b * (v - s.ols.mx))];
      },
      of(x, y, s, box) {
        const f = frame(s, box), d = Math.max(0.8, s.x0 + (x - box.x) / box.w * (s.x1 - s.x0) - s.ols.mx);
        return ((f.back(y) - s.my) / d - TRUE_B - s.drift) / s.bias;
      },
      near(x, y, s, box) {
        const f = frame(s, box), v = s.x0 + (x - box.x) / box.w * (s.x1 - s.x0);
        return v > s.ols.mx + 0.4 && Math.abs(y - f.Y(s.my + s.b * (v - s.ols.mx))) < 26;
      },
      text: (s) => `ability lifts pay by ${fixed(s.tie, 1)}, the line says ${signed(s.b, 2)}`,
    },
  };

  function stacks(s, box, value, lo, hi) {
    const tight = box.phone || box.small, bins = box.phone ? 26 : 24, H = box.h / bins, col = new Uint16Array(N), row = new Uint16Array(N),
      full = new Map();
    let most = 1;
    for (let i = 0; i < N; i++) {
      const b = clamp(Math.floor((value[i] - lo) / (hi - lo) * bins), 0, bins - 1), key = b + (s.z[i] ? 1000 : 0), q = full.get(key) || 0;
      col[i] = b;
      row[i] = q;
      full.set(key, q + 1);
      most = Math.max(most, q + 1);
    }
    const W = Math.min(H * 1.25, box.w * 0.44 / (most + 2)), X0 = [box.x + box.w * (tight ? 0.222 : 0.27), box.x + box.w * (tight ? 0.778 : 0.73)],
      half = (most / 2 + 1) * W;
    return { X0, W, H, most, half, x: (i) => X0[s.z[i]] + (row[i] % 2 ? -1 : 1) * Math.ceil(row[i] / 2) * W, y: (v) => box.y + box.h - (v - lo) / (hi - lo) * box.h, bin: (i) => box.y + box.h - (col[i] + 0.5) * H };
  }
  const lottery = {
    id: "lottery", kind: "Gap in ability", enter: 1700, hold: 9000, after: 900,
    drive: { show: [[1500, 0], [2400, 1]] },
    figure: (s) => signed(s.gapU, 2),
    say: "Luck cuts the cloud in two. A lottery does not ask about ability.",
    note: "We can look, because we simulated it. In real data this must be argued.",
    draw(p, s, box) {
      const g = stacks(s, box, s.u, -3.1, 3.1), o = { r: Math.min(g.W, g.H) * 0.34 / p.z, k: 0.5 };
      p.as("obs", { lag: 0.5, curl: 0.16 });
      for (let i = 0; i < N; i++) { o.k = i === s.mine ? 0 : bright(s, i, 1); p.point(g.x(i), g.bin(i), o); }
      p.me(g.x(s.mine), g.bin(s.mine));
      const m = [0, 0], b = g.X0[1] + g.half;
      for (let i = 0; i < N; i++) m[s.z[i]] += s.u[i] / HALF;
      p.as("pole", { from: null });
      for (const k of [0, 1]) {
        p.hairline(g.X0[k] - g.half, box.y + box.h, g.X0[k] + g.half, box.y + box.h, { k: 0.2 });
        p.beam(g.X0[k] - g.half, g.y(m[k]), g.X0[k] + g.half, g.y(m[k]), { w: 1, k: 0.8 * s.show, tone: "ice" });
      }
      p.as("level", { from: null })
        .dash(g.X0[0] + g.half, g.y(m[0]), mix(g.X0[0] + g.half, g.X0[1] - g.half, s.show), g.y(m[0]), { k: 0.45 * s.show });
      p.label("lost", g.X0[0], box.foot, "lost the lottery", { align: "c", hot: true })
        .label("won", g.X0[1], box.foot, "won it", { align: "c", hot: true });
      p.label("mean", (g.X0[0] + g.X0[1]) / 2, g.y(m[0]) - 6, box.small ? "average" : "average ability", { align: "c", up: true, tone: "ice", k: s.show });
      if (!box.small) p.label("up", b + 14, box.y, "abler", {}).label("down", b + 14, box.y + box.h, "less able", { up: true });
    },
  };

  const first = {
    id: "first", kind: "What winning adds", enter: 1300, hold: 9000, after: 900,
    drive: { jump: [[1300, 0], [2600, 1]] },
    figure: (s) => `${signed(s.g.dx, 1)} years`,
    say: (s) => `The first stage: winners stay ${fixed(s.g.dx, 1)} years longer, by luck alone.`,
    note: (s) => `First-stage F is ${fixed(s.F)}. The rule of thumb asks for more than 10.`,
    draw(p, s, box) {
      const g = stacks(s, box, s.x, s.x0, s.x1), o = { r: Math.min(g.W, g.H) * 0.34 / p.z, k: 0.5 }, A = g.X0[0] + g.half, B = g.X0[1] - g.half,
        y0 = g.y(s.g.x0), y1 = g.y(s.g.x1);
      p.as("obs", { lag: 0.4 });
      for (let i = 0; i < N; i++) { o.k = i === s.mine ? 0 : bright(s, i, 1); p.point(g.x(i), g.bin(i), o); }
      p.me(g.x(s.mine), g.bin(s.mine));
      p.as("pole");
      p.hairline(g.X0[0] - g.half, box.y + box.h, A, box.y + box.h, { k: 0.2 }).beam(g.X0[0] - g.half, y0, A, y0, { w: 1.1, k: 0.85, tone: "ice" });
      p.hairline(B, box.y + box.h, g.X0[1] + g.half, box.y + box.h, { k: 0.2 }).beam(B, y1, g.X0[1] + g.half, y1, { w: 1.1, k: 0.85, tone: "ice" });
      p.as("jump", { from: "level" }).dash(A, y0, mix(A, B, s.jump), y0, { k: 0.45 * s.jump })
        .beam(B, y0, B, mix(y0, y1, s.jump), { w: 1.6, k: s.jump, glow: 0.45 * s.jump, tone: "white" });
      if (s.jump > 0.95) p.label("jump", B - 12, box.small ? y1 + 8 : (y0 + y1) / 2, signed(s.g.dx, 1) + " years", { align: "r", mid: true, fig: true });
      p.label("lost", g.X0[0], box.foot, "lost the lottery", { align: "c", hot: true })
        .label("won", g.X0[1], box.foot, "won it", { align: "c", hot: true });
      if (!box.small) p.label("up", g.X0[1] + g.half + 14, box.y, "longer in school", {}).label("down", g.X0[1] + g.half + 14, box.y + box.h, "shorter", { up: true });
    },
  };

  const second = {
    id: "second", kind: "A year of school pays", enter: 1300, hold: 11000, after: 900,
    drive: { fold: [[1500, 0], [5400, 1]] },
    at(s) { const l = (1 - s.fold) ** 2; s.b = (s.g.bxy + l * s.g.wxy) / (s.g.bxx + l * s.g.wxx); },
    figure: (s) => ({ text: s.fold > 0.995 ? `${signed(s.iv, 2)} \u00b1 ${fixed(1.96 * s.seIv, 2)}` : signed(s.b, 2), tone: s.fold < 0.4 ? "amber" : "" }),
    say: (s) => (s.fold > 0.995 ? "Second stage: compare only what luck moved, and the slope comes near the truth." : s.fold < 0.02 ? "Winners and losers, back among school and pay." : "Every light moves to the average of its half of the lottery."),
    note: (s) => `The plain line said ${signed(s.ols.b, 2)}. The truth is ${signed(TRUE_B, 2)}. That luck pays only through school is assumed.`,
    draw(p, s, box) {
      const f = frame(s, box), q = s.fold, o = { r: dot(box), k: 0.46 };
      axes(p, box, "years of school", "pay");
      p.as("truth", { from: null })
        .dash(f.X(s.x0), f.Y(s.g.my + TRUE_B * (s.x0 - s.g.mx)), f.X(s.x1), f.Y(s.g.my + TRUE_B * (s.x1 - s.g.mx)), { k: 0.42 });
      p.as("obs", { lag: 0.4 });
      for (let i = 0; i < N; i++) {
        const x = mix(s.x[i], s.z[i] ? s.g.x1 : s.g.x0, q), y = mix(s.y[i], s.z[i] ? s.g.y1 : s.g.y0, q);
        o.k = i === s.mine ? 0 : bright(s, i, 1) * mix(1, 0.5, q);
        o.tone = "white";
        p.point(f.X(x), f.Y(y), o);
      }
      p.as("ghost", { from: null });
      for (let i = 0; i < N; i++) p.mark(f.X(s.x[i]), f.Y(s.y[i]), f.X(s.x[i]), f.Y(s.y[i]), dot(box) * p.z * 0.8, 0.16 * Math.min(1, q * 3), 0, 0, 0, 0);
      p.as("halves", { from: null });
      for (const k of [0, 1]) p.ring(f.X(k ? s.g.x1 : s.g.x0), f.Y(k ? s.g.y1 : s.g.y0), box.small ? 9 : 13, { n: 28, w: 1.1, k: 0.85, tone: "ice" });
      p.as("line", { from: null });
      const wrong = clamp(1 - q * 2.2, 0, 1), e = through(p, s, box, f, s.g.mx, s.g.my, s.b, { tone: "amber", w: thick(box), k: 0.75 * wrong });
      p.as("found", { from: null });
      through(p, s, box, f, s.g.mx, s.g.my, s.b, { tone: "ice", w: thick(box), core: 2 * (1 - wrong), glow: 1 - wrong, heat: 0.7 });
      p.me(f.X(mix(s.x[s.mine], s.z[s.mine] ? s.g.x1 : s.g.x0, q)), f.Y(mix(s.y[s.mine], s.z[s.mine] ? s.g.y1 : s.g.y0, q)));
      p.label("lost", f.X(s.g.x0) - (box.small ? 14 : 20), f.Y(s.g.y0) - 12, "lost", { align: "r", up: true, hot: true, k: q })
        .label("won", f.X(s.g.x1) + (box.small ? 10 : 14), f.Y(s.g.y1) + 12, "won", { hot: true, k: q });
      p.label("slope", e[0] - 6, e[1] - 8, (s.fold > 0.995 ? "two stages " : "line ") + signed(s.b, 2), { align: "r", up: true, hot: true, tone: wrong > 0.5 ? "amber" : "ice" });
    },
    touch: {
      key: "fold", min: 0, max: 1, step: 0.05, back: true, after: 1500, label: "How far the lights are gathered", hint: "Take our light: let it out, gather it",
      at(s, box) { const f = frame(s, box), i = s.mine; return [f.X(mix(s.x[i], s.g.x1, s.fold)), f.Y(mix(s.y[i], s.g.y1, s.fold))]; },
      of(x, y, s, box) {
        const f = frame(s, box), i = s.mine, x0 = f.X(s.x[i]), y0 = f.Y(s.y[i]), dx = f.X(s.g.x1) - x0, dy = f.Y(s.g.y1) - y0;
        return ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy);
      },
      text: (s) => `${fixed(s.fold * 100)} percent gathered, slope ${signed(s.b, 2)}`,
    },
  };

  function spread(s, box) {
    const w = box.w, X = (v) => box.x + (v - LO) / (HI - LO) * w, ppu = w / (HI - LO), high = box.h * (box.phone ? 0.94 : 0.98), base = box.y + box.h;
    const each = high * 0.86 * TIGHT * ppu * 2.5066 / REPS, p = clamp(Math.sqrt(each), 3, 22), cols = Math.round(w / p), pw = w / cols,
      inside = s.sorted.filter((v) => v >= LO && v < HI), pile = math.pile(inside, LO, HI, cols), dy = Math.min(p, each / pw, high * 0.97 / pile.most);
    let skip = 0;
    while (skip < REPS && s.sorted[skip] < LO) skip++;
    const phone = box.phone, iw = phone ? box.w * 0.34 : Math.min(box.w * 0.24, 380), ih = phone ? box.h * 0.3 : Math.min(box.h * 0.5, 300),
      inset = { x: box.x + box.w - iw, y: phone ? box.y + 6 : box.y - Math.min(110, box.y - box.top - 44), w: iw, h: ih };
    const span = ih - (phone ? 38 : 16), lift = (v) => inset.y + ih - 8 - v / 2.6 * span;
    return { X, ppu, high, base, pw, dy, pile, skip, inside, count: inside.length, inset, span, lift, top: inside.length * pw / ppu * dy };
  }
  const weak = {
    id: "weak", kind: "Median of a thousand estimates", enter: 1700, hold: 12400, after: 900,
    drive: { pi: [[3800, JUMP], [8200, 0.24]], grow: [[1900, 0], [3300, 1]] },
    at(s) {
      const est = new Float64Array(REPS), S = N / 4;
      for (let k = 0; k < REPS; k++) est[k] = TRUE_B + s.sze[k] / (s.pi * S + s.szv[k]);
      s.est = est; s.sorted = math.sorted(est); s.median = math.quantile(s.sorted, 0.5, true);
      s.outside = s.sorted.reduce((q, v) => q + (v < LO || v >= HI ? 1 : 0), 0);
      s.lie = TRUE_B + GAMMA / (1 + NOISE_X * NOISE_X + s.pi * s.pi / 4);
      s.nowF = (s.pi + s.szv[0] / S) ** 2 * S / s.s2x;
    },
    figure: (s) => ({ text: signed(s.median, 2), tone: s.nowF < 10 ? "amber" : "" }),
    say: (s) => (s.pi > 1.6 ? "With a strong lottery, a thousand estimates gather around the truth." : s.pi > 0.8 ? "Weaken the lottery, and the same recipe begins to stray." : "Weaken the lottery and the estimates spread, and lean toward the line that lied."),
    note: (s) => `First-stage F in our sample: ${fixed(s.nowF, 1)}. Outside the frame: ${fixed(s.outside)} of ${fixed(REPS)}.`,
    draw(p, s, box) {
      const g = spread(s, box), phone = box.phone, small = box.small, near = !phone && (small || !box.words),
        o = { r: Math.min(g.pw, Math.max(3, g.dy)) * 0.34 / p.z, core: 0.6, glow: 0.01, heat: 0, tone: "ice" };
      p.as("axis").hairline(box.x, g.base + 1, box.x + box.w, g.base + 1, { k: 0.2 });
      let own = 0;
      while (own < REPS - 1 && s.sorted[own] < s.est[0]) own++;
      p.as("est", { from: "ghost", lag: 0.9, curl: 0.2 });
      let mx = g.X(clamp(s.est[0], LO, HI)), my = g.base;
      for (let k = 0; k < REPS; k++) {
        const i = k - g.skip, on = i >= 0 && i < g.count, x = on ? box.x + (g.pile.col[i] + 0.5) * g.pw : k < g.skip ? box.x - 6 : box.x + box.w + 6,
          y = on ? g.base - (g.pile.row[i] + 0.5) * g.dy : g.base - 4;
        if (k === own) { mx = clamp(x, box.x, box.x + box.w); my = y; }
        o.core = on && k !== own ? 0.6 : 0;
        p.point(x, y, o);
      }
      const d = math.density(g.inside, LO, HI, 130),
        pts = Array.from(d, (q, i) => [g.X(LO + (HI - LO) * i / 130), g.base - Math.min(box.h, q * g.top)]);
      p.as("curve", { from: null })
        .path(pts, { tone: "ice", w: small ? 1 : 1.3, k: (i) => 0.25 + 0.6 * Math.sqrt(Math.min(1, d[i] / 3.4)), upto: s.grow });
      const was = s.strong,
        then = Array.from(was, (q, i) => [g.X(LO + (HI - LO) * i / 130), g.base - Math.min(box.h, q * REPS * g.pw / g.ppu * g.dy)]),
        gone = clamp((1.7 - s.pi) / 0.6, 0, 1), tall = Math.max(...was);
      p.as("then", { from: null });
      for (let i = 0; i < 130; i++) p.mark(then[i][0], then[i][1], then[i + 1][0], then[i + 1][1], 0.7 * p.z, was[i] > tall * 0.004 ? 0.42 * gone : 0, 0, 0, TONE.white, 0);
      if (gone > 0.9) p.label("then", g.X(TRUE_B + 1.3 * TIGHT) + 8, g.base - Math.min(box.h, 0.43 * tall * REPS * g.pw / g.ppu * g.dy), small ? "strong" : "with a strong lottery", {});
      const crown = Math.max(g.base - box.h * 0.6, phone ? g.inset.y + g.inset.h + 30 : 0);
      p.as("stand", { from: null }).dash(g.X(TRUE_B), g.base, g.X(TRUE_B), box.y + 2, { k: 0.5 })
        .dash(g.X(s.lie), g.base, g.X(s.lie), crown, { k: 0.55, tone: "amber" });
      p.beam(g.X(s.median), g.base, g.X(s.median), g.base - box.h * 0.16, { w: 1.1, k: 0.85, tone: "white" });
      p.me(mx, my, { r: Math.max(o.r * 1.3, 3) });
      const q = g.inset, a = q.x + q.w * 0.22, b = q.x + q.w * 0.68, l = q.w * 0.15;
      p.as("small", { from: null }).hairline(q.x, q.y + q.h, q.x + q.w, q.y + q.h, { k: 0.2 });
      p.beam(a - l, g.lift(0), a + l, g.lift(0), { w: 1, k: 0.6, tone: "ice" }).dash(a + l, g.lift(0), b, g.lift(0), { k: 0.35 })
        .beam(b - l, g.lift(s.pi), b + l, g.lift(s.pi), { w: 1.1, k: 0.9, tone: "ice" }).beam(b, g.lift(0), b, g.lift(s.pi), { w: 1.2, k: 0.7 });
      p.label("lost", a, q.y + q.h + 6, "lost", { align: "c" }).label("won", b, q.y + q.h + 6, "won", { align: "c" })
        .label("years", q.x + q.w, g.lift(s.pi) - (small ? 20 : 12), signed(s.pi, 1) + " years", { align: "r", up: true, hot: true });
      p.label("truth", g.X(TRUE_B), box.foot, "truth " + signed(TRUE_B, 2), { align: small ? "r" : "c", hot: true })
        .label("lie", g.X(s.lie) + (near ? -6 : 6), crown, small || near ? "plain line" : "where the plain line goes", { align: near ? "r" : "l", tone: "amber" });
      for (const v of small ? [-0.5, 1, 1.5] : [-0.5, 0, 0.5, 1, 1.5]) if (Math.abs(v - TRUE_B) * g.ppu > 58) p.label("t" + v, g.X(v), box.foot, fixed(v, 1), { align: "c" });
    },
    touch: {
      key: "pi", min: 0, max: 2.6, step: 0.1, after: 3400, label: "Years of school that winning adds", hint: "Take the winners\u2019 bar and move it",
      at(s, box) { const g = spread(s, box); return [g.inset.x + g.inset.w * 0.68, g.lift(s.pi)]; },
      of(x, y, s, box) { const g = spread(s, box); return (g.inset.y + g.inset.h - 8 - y) / g.span * 2.6; },
      text: (s) => `winning adds ${fixed(s.pi, 1)} years, median estimate ${signed(s.median, 2)}, F ${fixed(s.nowF, 1)}`,
    },
  };

  const film = { title: "Instrumental variables", poster: "first", make, pictures: [hidden, lottery, first, second, weak], pure: { N, REPS, TRUE_B, GAMMA, JUMP, groups } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("iv2sls", film);
})();
