(() => {
  "use strict";

  const L = globalThis.Light || globalThis.__LightTest;
  const { clamp, mix, ease, fixed, signed, rng } = L;
  const DAYS = 240, TIE = 0.18, NOISE = 3, SEED = "coint 1";

  function follow(w, tie) {
    const y = new Float64Array(DAYS);
    for (let t = 1; t < DAYS; t++) y[t] = y[t - 1] + tie * (w.lead[t - 1] - y[t - 1]) + w.e2[t];
    return y;
  }
  const gapOf = (w, y) => Float64Array.from(y, (v, t) => w.lead[t] - v);
  const widest = (g) => { let k = 0; for (let t = 1; t < g.length; t++) if (Math.abs(g[t]) > Math.abs(g[k])) k = t; return k; };

  function home(w, y) {
    const g = gapOf(w, y);
    let zz = 0, keep = 0, a1 = 0, a2 = 0;
    for (let t = 1; t < DAYS; t++) { const z = g[t - 1]; zz += z * z; keep += z * g[t]; a1 += z * (w.lead[t] - w.lead[t - 1]); a2 += z * (y[t] - y[t - 1]); }
    const rho = keep / zz;
    return { rho, leader: a1 / zz, follower: a2 / zz, half: rho > 0 && rho < 1 ? Math.log(0.5) / Math.log(rho) : null };
  }

  const gainOf = (q) => (Math.sqrt(q * q + 4 * q) - q) / 2;
  const doubt = (K, Q, R) => Math.sqrt(((1 - K) ** 2 * Q + K * K * R) / (1 - (1 - K) ** 2));
  function filter(seen, K) {
    const m = new Float64Array(seen.length);
    m[0] = seen[0];
    for (let t = 1; t < m.length; t++) m[t] = m[t - 1] + K * (seen[t] - m[t - 1]);
    return m;
  }
  const missOf = (a, b) => { let s = 0; for (let t = 0; t < a.length; t++) s += (a[t] - b[t]) ** 2; return Math.sqrt(s / a.length); };

  function make(seed = SEED) {
    const g = rng(seed), w = { e1: new Float64Array(DAYS), e2: new Float64Array(DAYS), lead: new Float64Array(DAYS), seen: new Float64Array(DAYS) };
    for (let t = 1; t < DAYS; t++) { w.e1[t] = g.normal(); w.e2[t] = g.normal(); w.lead[t] = w.lead[t - 1] + w.e1[t]; }
    for (let t = 0; t < DAYS; t++) w.seen[t] = w.lead[t] + NOISE * g.normal();
    w.free = follow(w, 0);
    w.tied = follow(w, TIE);
    w.home = home(w, w.tied);
    w.gap = gapOf(w, w.tied);
    w.far = widest(w.gap);
    w.best = gainOf(1 / (NOISE * NOISE));
    w.raw = missOf(w.seen, w.lead);
    return w;
  }

  const wideOf = (s) => { const g = gapOf(s, follow(s, s.tie)); return Math.abs(g[widest(g)]); };
  const missAt = (s) => missOf(filter(s.seen, s.gain), s.lead);
  const pc = (v) => fixed(100 * v, 0) + "%";

  const say = {
    walks: (s) => "Two walks from one start. After " + DAYS + " days: " + fixed(Math.abs(s.lead[DAYS - 1] - s.free[DAYS - 1]), 1) + " apart.",
    tied: (s) => (s.tie < 0.005 ? "The same steps, no pull: up to " : "The same steps and a pull: never more than ") + fixed(wideOf(s), 1) + " apart.",
    gap: (s) => (s.home.half === null ? "This gap does not close: nothing brings it home." : "On average, half of a gap closes in " + fixed(s.home.half, 1) + " days."),
    pull: (s) => (s.held ? "After a gap of " + signed(s.g, 1) + " the follower moves " + signed(s.home.follower * s.g, 1) + ", on average." : "Each unit of gap moves the follower " + fixed(s.home.follower, 2) + " the next day."),
    hidden: (s) => "The walk is hidden now. A reading misses it by " + fixed(s.raw, 1) + ".",
    found: (s) => "Believe " + pc(s.gain) + " of each surprise: the typical miss is " + fixed(missAt(s), 1) + ".",
  };
  const figure = {
    walks: (s) => fixed(Math.abs(s.lead[DAYS - 1] - s.free[DAYS - 1]), 1),
    tied: (s) => fixed(wideOf(s), 1),
    gap: (s) => (s.home.half === null ? "\u2014" : fixed(s.home.half, 1) + " days"),
    pull: (s) => (s.held ? signed(s.home.follower * s.g, 1) : fixed(s.home.follower, 2)),
    hidden: (s) => "\u00b1" + fixed(s.raw, 1),
    found: (s) => "\u00b1" + fixed(missAt(s), 1),
  };
  const note = {
    walks: () => "Simulated: every day each adds a fresh normal step of its own.",
    tied: (s) => (s.tie < 0.005 ? "Without a pull the distance has no home." : "Each day the follower closes " + pc(s.tie) + " of the gap. No step was changed."),
    gap: (s) => "Estimated: a gap keeps " + fixed(s.home.rho, 2) + " of itself from one day to the next.",
    pull: (s) => "The leader answers with " + signed(s.home.leader, 2) + ": it does the leading.",
    hidden: () => "A reading is the walk plus normal noise of deviation " + NOISE + ".",
    found: (s) => "Kalman\u2019s gain for this walk and this noise is " + pc(s.best) + ".",
  };

  const PURE = { id: "coint", DAYS, TIE, NOISE, SEED, make, follow, gapOf, widest, home, gainOf, doubt, filter, missOf, missAt, wideOf, say, figure, note };
  if (typeof document === "undefined") { globalThis.__FilmTest = PURE; return; }

  const dayX = (b) => (t) => b.x + t / (DAYS - 1) * b.w;
  const span = (...lists) => { let lo = Infinity, hi = -Infinity; for (const l of lists) for (const v of l) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
  const plane = (b, [lo, hi], room = 0.06) => { const pad = (hi - lo) * room; return (v) => b.y + (hi + pad - v) / (hi - lo + 2 * pad) * b.h; };

  function pair(p, s, b, y, upto, Y, flat = 0, home = 0) {
    const X = dayX(b), w = b.phone ? 0.95 : 1.25, end = upto * (DAYS - 1), at = (v, t) => [X(t), mix(Y(v), home, flat)], big = Math.max(...Array.from(s.lead, (v, t) => Math.abs(v - y[t]))) || 1;
    const top = Array.from(s.lead, (v, t) => mix(Y(v), home - (Y(0) - Y(v - y[t])), flat)), low = Array.from(y, (v) => mix(Y(v), home, flat));
    p.as("gap");
    for (let t = 0; t < DAYS; t++) { const g = Math.abs(s.lead[t] - y[t]) / big, on = t <= end; p.mark(X(t), top[t], X(t), low[t], b.phone ? 0.5 : 0.8, on ? 0.1 + 0.34 * g : 0, on ? 0.02 + 0.07 * g : 0, 0, 0, 0); }
    p.as("lead").path(Array.from(top, (v, t) => [X(t), v]), { k: 0.72, w, upto });
    p.as("follow").path(Array.from(low, (v, t) => [X(t), v]), { tone: "teal", k: 0.66 * (1 - 0.75 * flat), w, upto });
    const k = Math.floor(end), f = end - k, q = Math.min(DAYS - 1, k + 1);
    return { X, at, head: [X(end), mix(top[k], top[q], f)], tail: [X(end), mix(low[k], low[q], f)] };
  }

  function walks(p, s, b) {
    const Y = plane(b, span(s.lead, s.free)), q = pair(p, s, b, s.free, s.upto, Y);
    p.as("two", { from: null }).point(q.tail[0], q.tail[1], { tone: "teal", r: b.phone ? 2.4 : 3.4, core: 2.4, glow: 2.2, heat: 0.8 });
    p.me(q.head[0], q.head[1]);
    names(p, s, b, Y, s.free, clamp(s.upto * 6 - 5, 0, 1));
    p.label("a", b.x, b.foot, "day 1").label("b", b.x + b.w, b.foot, "day " + DAYS, { align: "r" });
  }

  function names(p, s, b, Y, y, k) {
    const e = DAYS - 1, up = s.lead[e] >= y[e], near = Math.abs(Y(s.lead[e]) - Y(y[e])) < 30;
    p.label("lead", b.x + b.w - (b.phone ? 10 : 14), Y(s.lead[e]) + (up ? (near ? -16 : -12) : 14), "leader", { align: "r", up, hot: true, k });
    p.label("follow", b.x + b.w - (b.phone ? 10 : 14), Y(y[e]) + (up ? 14 : near ? -16 : -12), "follower", { align: "r", up: !up, k });
  }

  function tied(p, s, b) {
    const y = follow(s, s.tie), Y = plane(b, span(s.lead, s.free)), q = pair(p, s, b, y, 1, Y), g = gapOf(s, y), w = widest(g);
    p.as("wide", { from: null }).beam(q.X(w), Y(s.lead[w]), q.X(w), Y(y[w]), { k: 0.75, w: b.phone ? 1 : 1.5 });
    p.me(q.head[0], q.head[1]);
    p.label("wide", q.X(w), Math.min(Y(s.lead[w]), Y(y[w])) - 8, fixed(Math.abs(g[w]), 1), { align: "c", up: true, fig: true });
    const r = rail(p, b);
    p.label("a", b.x, b.foot, "free").label("b", b.x + b.w, b.foot, "tied", { align: "r" });
    return r;
  }
  const railBox = (b) => { const m = b.phone ? 46 : 60; return [b.x + m, b.x + b.w - m, b.foot + 8]; };
  function rail(p, b) { const [x0, x1, y] = railBox(b); p.as("rail").hairline(x0, y, x1, y, { k: 0.3 }); }

  function gapArt(p, s, b) {
    const Y0 = plane(b, span(s.lead, s.free)), top = Math.abs(s.gap[s.far]) * 1.12, f = clamp(s.flat, 0, 1), mid = b.y + b.h / 2, Y1 = (v) => mid - v / top * b.h / 2, X = dayX(b), big = Math.abs(s.gap[s.far]);
    const hi = Array.from(s.lead, (v, t) => mix(Y0(v), Y1(s.gap[t]), f)), lo = Array.from(s.tied, (v) => mix(Y0(v), mid, f));
    p.as("gap");
    for (let t = 0; t < DAYS; t++) { const g = Math.abs(s.gap[t]) / big; p.mark(X(t), hi[t], X(t), lo[t], b.phone ? 0.55 : clamp(b.w / DAYS * 0.17, 0.8, 1.8), mix(0.1 + 0.34 * g, 0.2 + 0.75 * g, f), mix(0.03, 0.02 + 0.25 * g * g, f), 0.2 * g * f, 0, 0); }
    p.as("lead").path(Array.from(hi, (v, t) => [X(t), v]), { k: 0.6, w: b.phone ? 0.85 : 1.1 });
    p.as("follow").path(Array.from(lo, (v, t) => [X(t), v]), { tone: "teal", k: 0.66 * (1 - 0.8 * f), w: b.phone ? 0.9 : 1.2 });
    const h = s.home.half, from = s.far, room = 20, C = (d) => [X(from + d), Y1(s.gap[from] * s.home.rho ** d)];
    p.as("fade", { from: null }).path(Array.from({ length: 41 }, (_, i) => C(room * i / 40)), { tone: "ice", k: 0.85, w: b.phone ? 1.1 : 1.5, upto: clamp(s.fall / room, 0.001, 1) });
    if (h !== null) {
      const [hx, hy] = C(h), on = clamp((s.fall - h) * 2, 0, 1);
      p.as("half", { from: null }).beam(hx, mid, hx, hy, { tone: "ice", k: 0.6 * on, w: 1 }).beam(C(0)[0], hy, hx, hy, { tone: "ice", k: 0.35 * on, w: 0.6 });
      p.label("half", hx + (b.phone ? 8 : 12), hy - 3, "half, " + fixed(h, 1) + " days on", { tone: "ice", up: s.gap[from] > 0, k: on });
    }
    const m = C(Math.min(s.fall, room));
    p.me(mix(X(DAYS - 1), m[0], s.go), mix(hi[DAYS - 1], m[1], s.go));
    p.label("a", b.x, b.foot, "day 1").label("b", b.x + b.w, b.foot, "day " + DAYS, { align: "r" });
    p.label("zero", b.x + b.w, mid - 5, "no gap", { align: "r", up: true, quiet: true, k: f });
  }

  function pullBox(s, b) {
    const top = Math.abs(s.gap[s.far]) * 1.08, up = 4.2, room = b.phone ? b.h : b.h;
    return { top, X: (v) => b.x + b.w / 2 + v / top * b.w / 2, Y: (v) => b.y + room / 2 - v / up * room / 2 };
  }

  function pull(p, s, b) {
    const { top, X, Y } = pullBox(s, b), a = s.home;
    p.as("axis").hairline(b.x, Y(0), b.x + b.w, Y(0)).hairline(X(0), b.y, X(0), b.y + b.h);
    p.as("lead", { lag: 0.6 });
    for (let t = 1; t < DAYS; t++) p.point(X(s.gap[t - 1]), Y(s.lead[t] - s.lead[t - 1]), { r: b.phone ? 1.2 : 1.7, core: 0.26, glow: 0 });
    p.as("follow", { lag: 0.6 });
    for (let t = 1; t < DAYS; t++) p.point(X(s.gap[t - 1]), Y(s.tied[t] - s.tied[t - 1]), { tone: "teal", r: b.phone ? 1.6 : 2.4, core: 1, glow: 0.12 });
    const cut = (k) => Math.min(top * 0.97, k ? 4.1 / Math.abs(k) : top);
    p.as("slope", { from: "gap" }).path(Array.from({ length: 81 }, (_, i) => { const v = cut(a.follower) * (i / 40 - 1); return [X(v), Y(a.follower * v)]; }), { tone: "ice", k: 0.75 * s.draw, w: b.phone ? 1.1 : 1.5 });
    p.as("still", { from: null }).path(Array.from({ length: 41 }, (_, i) => { const v = top * 0.97 * (i / 20 - 1); return [X(v), Y(a.leader * v)]; }), { k: 0.4 * s.draw, w: 0.8 });
    const y = a.follower * s.g;
    p.as("step", { from: null }).beam(X(s.g), Y(0), X(s.g), Y(y), { tone: "ice", k: 0.8 * s.draw, w: b.phone ? 1.2 : 1.6 });
    p.me(X(s.g), Y(y));
    p.label("follow", X(top * 0.97), Y(a.follower * top * 0.97) - 8, "follower", { align: "r", up: true, tone: "ice", k: s.draw }).label("lead", b.x, Y(-a.leader * top * 0.97) + 6, "leader", { k: s.draw });
    p.label("x", b.x + b.w, b.foot, "gap, the day before", { align: "r" }).label("y", X(0) + 8, b.y, "next step");
  }

  function hiddenArt(p, s, b, K, found) {
    const X = dayX(b), Y = plane(b, span(s.lead, s.seen), 0.03);
    p.as("lead").path(Array.from(s.lead, (v, t) => [X(t), Y(v)]), { tone: "flat", core: mix(1.6, 0.5, s.dark), glow: mix(0.6, 0, s.dark), heat: 0, w: b.phone ? 0.8 : 1 });
    p.as("seen", { from: found ? undefined : "follow", lag: 0.6 });
    for (let t = 0; t < DAYS; t++) p.point(X(t), Y(s.seen[t]), { r: b.phone ? 1.5 : 2.3, core: found ? 0.42 : 1.05, glow: found ? 0 : 0.08 });
    p.label("a", b.x, b.foot, found ? "believe nothing" : "day 1").label("b", b.x + b.w, b.foot, found ? "believe all" : "day " + DAYS, { align: "r" });
    return { X, Y };
  }

  function hidden(p, s, b) {
    const { X, Y } = hiddenArt(p, s, b, 0, false), t = DAYS - 1;
    p.as("miss", { from: null });
    for (let i = 0; i < DAYS; i++) { const d = Math.abs(s.seen[i] - s.lead[i]); p.beam(X(i), Y(s.lead[i]), X(i), Y(s.seen[i]), { core: 0.12 * s.dark * Math.min(1, d / 6) + 0.05 * s.dark, glow: 0, heat: 0, w: 0.5 }); }
    p.me(X(t), Y(s.seen[t]));
    p.label("truth", X(6), Y(s.lead[6]) + (s.seen[6] > s.lead[6] ? 10 : -10), "the hidden walk", { quiet: true, up: s.seen[6] <= s.lead[6], k: s.dark });
  }

  function found(p, s, b) {
    const { X, Y } = hiddenArt(p, s, b, s.gain, true), m = filter(s.seen, s.gain), e = 2 * doubt(s.gain, 1, NOISE * NOISE), end = s.upto * (DAYS - 1), gap = b.phone ? 3 : 4.6, n = Math.floor(b.w / gap);
    p.as("veil", { from: null });
    for (let i = 0; i <= n * s.upto; i++) { const t = Math.min(DAYS - 1, i * gap / b.w * (DAYS - 1)), k = Math.floor(t), v = mix(m[k], m[Math.min(DAYS - 1, k + 1)], t - k); p.mark(b.x + i * gap, Y(v - e), b.x + i * gap, Y(v + e), 0.6, 0.085, 0.012, 0, 1, 0); }
    p.as("find", { from: null }).path(Array.from(m, (v, t) => [X(t), Y(v)]), { tone: "ice", k: 0.8, w: b.phone ? 1.1 : 1.5, upto: s.upto });
    const k = Math.floor(end), v = mix(m[k], m[Math.min(DAYS - 1, k + 1)], end - k);
    p.me(X(end), Y(v));
    rail(p, b);
  }

  const onRail = (key, lo, hi) => ({ at: (s, b) => { const [x0, x1, y] = railBox(b); return [mix(x0, x1, (s[key] - lo) / (hi - lo)), y]; }, of: (x, y, s, b) => { const [x0, x1] = railBox(b); return lo + (x - x0) / (x1 - x0) * (hi - lo); } });
  L.film("coint", {
    title: "Cointegration and state space", make, poster: "tied",
    pictures: [
      { id: "walks", kind: "Two walks, no tie", figure: figure.walks, say: say.walks, note: note.walks, drive: { upto: [[0, 0], [150, 0], [3400, 1, "line"]] }, enter: 500, after: 3200, hold: 7600, draw: walks },
      { id: "tied", kind: "The same steps, tied", figure: figure.tied, say: say.tied, note: note.tied, drive: { tie: [[0, 0], [900, 0], [3400, TIE]] }, enter: 700, after: 1600, hold: 9600, draw: tied,
        touch: { key: "tie", min: 0, max: 0.5, step: 0.02, label: "The pull", hint: "Loosen the tie, or tighten it", ...onRail("tie", 0, 0.5), text: (s) => pc(s.tie) + " of the gap a day, widest " + figure.tied(s) } },
      { id: "gap", kind: "The gap, always coming home", figure: figure.gap, say: say.gap, note: note.gap, drive: { flat: [[0, 0], [300, 0], [2300, 1]], go: [[0, 0], [1700, 0], [3000, 1]], fall: [[0, 0], [3200, 0], [6200, 20, "out"]] }, enter: 600, after: 2600, hold: 9000, draw: gapArt },
      { id: "pull", kind: "The pull", figure: figure.pull, say: say.pull, note: note.pull, at: (s) => { if (s.g === undefined) s.g = Math.abs(s.gap[s.far]) * 0.6; }, drive: { draw: [[0, 0], [1500, 0], [2500, 1]] }, enter: 1500, after: 1700, hold: 9000, draw: pull,
        touch: { key: "g", min: -8, max: 8, step: 0.25, label: "A gap", hint: "Take a gap and widen it", at: (s, b) => { const { X, Y } = pullBox(s, b); return [X(s.g), Y(s.home.follower * s.g)]; }, of: (x, y, s, b) => { const { top } = pullBox(s, b); return clamp((x - b.x - b.w / 2) / (b.w / 2), -0.97, 0.97) * top; }, text: (s) => "gap " + signed(s.g, 1) + ", next step " + signed(s.home.follower * s.g, 1) } },
      { id: "hidden", kind: "The walk, hidden", figure: figure.hidden, say: say.hidden, note: note.hidden, drive: { dark: [[0, 0], [1700, 0], [2900, 1]] }, enter: 1600, after: 1900, hold: 7200, draw: hidden },
      { id: "found", kind: "The walk, found", figure: figure.found, say: say.found, note: note.found, start: { dark: 1 }, at: (s) => { if (s.gain === undefined) s.gain = s.best; }, drive: { upto: [[0, 0], [300, 0], [3300, 1, "line"]] }, enter: 700, after: 2600, hold: 10000, draw: found,
        touch: { key: "gain", min: 0.02, max: 1, step: 0.02, label: "How much of a surprise to believe", hint: "Believe more, or less", ...onRail("gain", 0.02, 1), text: (s) => pc(s.gain) + " believed, typical miss " + figure.found(s) } },
    ],
  });
})();
