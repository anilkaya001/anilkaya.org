(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, signed, rng } = L;
  const DAYS = 240, TIE = 0.18, NOISE = 3, AFTER = 20, STEP = 3.4, SEED = "coint-215";
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  function follow(w, tie) {
    const y = new Float64Array(DAYS);
    for (let t = 1; t < DAYS; t++) y[t] = y[t - 1] + tie * (w.lead[t - 1] - y[t - 1]) + w.e2[t];
    return y;
  }
  const gapOf = (w, y) => Float64Array.from(y, (v, t) => w.lead[t] - v);
  const widest = (g) => g.reduce((k, v, t) => (Math.abs(v) > Math.abs(g[k]) ? t : k), 0);

  function home(w, y) {
    const g = gapOf(w, y);
    let zz = 0, keep = 0, a1 = 0, a2 = 0;
    for (let t = 1; t < DAYS; t++) {
      const z = g[t - 1];
      zz += z * z;
      keep += z * g[t];
      a1 += z * (w.lead[t] - w.lead[t - 1]);
      a2 += z * (y[t] - y[t - 1]);
    }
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
  function missOf(a, b) {
    let s = 0;
    for (let t = 0; t < a.length; t++) s += (a[t] - b[t]) ** 2;
    return Math.sqrt(s / a.length);
  }

  function make(kit, seed = SEED) {
    const g = rng(seed), w = { e1: new Float64Array(DAYS), e2: new Float64Array(DAYS), lead: new Float64Array(DAYS), seen: new Float64Array(DAYS) };
    for (let t = 1; t < DAYS; t++) { w.e1[t] = g.normal(); w.e2[t] = g.normal(); w.lead[t] = w.lead[t - 1] + w.e1[t]; }
    for (let t = 0; t < DAYS; t++) w.seen[t] = w.lead[t] + NOISE * g.normal();
    w.free = follow(w, 0);
    w.tied = follow(w, TIE);
    w.home = home(w, w.tied);
    w.gap = gapOf(w, w.tied);
    w.far = widest(w.gap);
    w.big = Math.abs(w.gap[w.far]);
    w.best = gainOf(1 / (NOISE * NOISE));
    w.raw = missOf(w.seen, w.lead);
    return w;
  }

  const pc = (v) => fixed(100 * v) + "%";
  const pure = { DAYS, TIE, NOISE, SEED, follow, gapOf, widest, home, gainOf, doubt, filter, missOf };

  const dayX = (b) => (t) => b.x + t / (DAYS - 1) * b.w;
  const span = (a, c) => [Math.min(...a, ...c), Math.max(...a, ...c)];
  const head = (b) => (b.W > 2000 ? 34 : 25);
  const plane = (b, [lo, hi], inset = head(b)) => (v) => b.y + inset + (hi - v) / (hi - lo) * (b.h - 2 * inset);
  const chars = (b) => (b.phone ? 6.2 : b.W > 2000 ? 8.4 : 6.6);
  function railBox(b, left, right) {
    const c = chars(b);
    return [b.x + left.length * c + 22, b.x + b.w - right.length * c - 22, b.foot + (b.W > 2000 ? 11 : 8)];
  }
  function rail(p, b, left, right, at) {
    const [x0, x1, y] = railBox(b, left, right), h = 4 * p.z;
    p.as("rail", { from: null }).hairline(x0, y, x1, y, { k: b.bare ? 0 : 0.28 });
    if (at !== undefined) p.hairline(mix(x0, x1, at), y - h, mix(x0, x1, at), y + h, { k: b.bare ? 0 : 0.6, tone: "ice" });
    p.label("left", b.x, b.foot, left).label("right", b.x + b.w, b.foot, right, { align: "r" });
  }
  const onRail = (key, lo, hi, left, right) => ({
    key, min: lo, max: hi,
    at(s, b) { const [x0, x1, y] = railBox(b, left, right); return [mix(x0, x1, (s[key] - lo) / (hi - lo)), y]; },
    of(x, y, s, b) { const [x0, x1] = railBox(b, left, right); return lo + (x - x0) / (x1 - x0) * (hi - lo); },
  });
  const ends = (p, b) => p.label("left", b.x, b.foot, "day 1").label("right", b.x + b.w, b.foot, "day " + DAYS, { align: "r" });

  function clear(list, X, x0, x1, up) {
    const here = list.filter((_, t) => X(t) >= x0 && X(t) <= x1);
    return up ? Math.min(...here) : Math.max(...here);
  }
  function quiet(list, X, line, wide) {
    let best = null, a = 0;
    for (let t = 1; t <= list.length; t++) {
      if (t < list.length && (list[t] < line) === (list[a] < line)) continue;
      const room = X(t - 1) - X(a);
      if (room > wide && (!best || room > best.room)) best = { x: (X(a) + X(t - 1)) / 2, up: list[a] > line, room };
      a = t;
    }
    return best;
  }
  function ribbon(p, b, top, low, gap, big, o) {
    const X = dayX(b), end = o.upto * (DAYS - 1), k = Math.floor(end), q = Math.min(DAYS - 1, k + 1);
    const w = b.phone ? 0.95 : 1.25, thin = clamp(b.w / DAYS / 3, 0.5, 1);
    p.as("gap");
    for (let t = 0; t < DAYS; t++) {
      const g = Math.min(1, Math.abs(gap[t]) / big), on = t <= end ? o.dim : 0;
      const core = mix(0.1 + 0.3 * g, 0.16 + 0.7 * g, o.flat) * thin, glow = mix(0.02 + 0.06 * g, 0.01 + 0.22 * g * g, o.flat);
      p.mark(X(t), top[t], X(t), low[t], o.w * p.z, core * on, glow * on, 0.2 * g * o.flat, 0, 0);
    }
    p.as("lead").path(top.map((y, t) => [X(t), y]), { k: 0.74 * (0.55 + 0.45 * o.dim), w, upto: o.upto });
    p.as("follow").path(low.map((y, t) => [X(t), y]), { tone: "teal", k: 0.68 * (1 - 0.72 * o.flat), w, upto: o.upto });
    return { X, lead: [X(end), mix(top[k], top[q], end - k)], tail: [X(end), mix(low[k], low[q], end - k)] };
  }

  const walks = {
    id: "walks", kind: "Two walks, no tie", enter: 500, hold: 9400, after: 900,
    drive: { upto: [[150, 0], [3800, 1, "line"]] },
    at(s) {
      s.day = Math.round(s.upto * (DAYS - 1));
      s.apart = Math.abs(s.lead[s.day] - s.free[s.day]);
    },
    figure: (s) => fixed(s.apart, 1),
    say: (s) => "Two walks from one start" + (s.day ? ". After " + (s.day + 1) + " days: " : ": ") + fixed(s.apart, 1) + " apart.",
    note: (s) => (s.held ? "Some days they meet. Nothing keeps them together." : "Simulated: every day each adds a fresh normal step of its own."),
    draw(p, s, b) {
      const Y = plane(b, span(s.lead, s.free)), top = Array.from(s.lead, Y), low = Array.from(s.free, Y), g = gapOf(s, s.free);
      const q = ribbon(p, b, top, low, g, Math.abs(g[widest(g)]), { upto: s.upto, flat: 0, dim: 1, w: b.phone ? 0.5 : 0.8 });
      p.as("two", { from: null }).point(q.tail[0], q.tail[1], { tone: "teal", r: b.phone ? 2.6 : 3.6, core: 2.4, glow: 2.2, heat: 0.8 });
      p.me(q.lead[0], q.lead[1]);
      const x = q.lead[0], long = b.W > 2000 ? 76 : 56, k = clamp(s.upto * 4 - 0.4, 0, 1), up = s.lead[s.day] >= s.free[s.day];
      const over = (list, y, far) => Math.max(b.y + (b.W > 2000 ? 22 : 16), Math.min(clear(list, q.X, x - long, x, true), y - far) - 7);
      const under = (list, y, far) => Math.max(clear(list, q.X, x - long, x, false), y + far) + 7;
      p.label("lead", x, (up ? over : under)(top, q.lead[1], 9), "leader", { align: "r", up, hot: true, k });
      p.label("follow", x, (up ? under : over)(low, q.tail[1], 4), "follower", { align: "r", up: !up, k });
      ends(p, b);
    },
    touch: {
      key: "upto", min: 0, max: 1, step: 0.05, after: 4400, label: "The day", hint: "Walk the light back",
      at(s, b) {
        const t = s.upto * (DAYS - 1), k = Math.floor(t);
        return [dayX(b)(t), plane(b, span(s.lead, s.free))(mix(s.lead[k], s.lead[Math.min(DAYS - 1, k + 1)], t - k))];
      },
      of: (x, y, s, b) => (x - b.x) / b.w,
      text: (s) => "day " + (s.day + 1) + ", " + walks.figure(s) + " apart",
    },
  };

  const tied = {
    id: "tied", kind: "The same steps, tied", enter: 600, hold: 10000, after: 1600,
    drive: { tie: [[1000, 0], [3800, TIE]] },
    at(s) {
      s.path = follow(s, s.tie);
      s.gaps = gapOf(s, s.path);
      s.w = widest(s.gaps);
      s.apart = Math.abs(s.gaps[s.w]);
    },
    figure: (s) => fixed(s.apart, 1),
    say: (s) => (s.tie < 0.005 ? "The same steps, no pull: up to " : "The same steps and a pull: never more than ") + fixed(s.apart, 1) + " apart.",
    note: (s) => (s.tie < 0.005 ? "Nothing brings the follower back." : "Each day the follower closes " + pc(s.tie) + " of the gap. No step was changed."),
    draw(p, s, b) {
      const Y = plane(b, span(s.lead, s.free)), g = gapOf(s, s.free), most = Math.abs(g[widest(g)]);
      const q = ribbon(p, b, Array.from(s.lead, Y), Array.from(s.path, Y), s.gaps, mix(most, s.apart, 0.6), { upto: 1, flat: 0, dim: 1, w: b.phone ? 0.5 : 0.8 });
      const loose = clamp(s.tie / 0.05, 0, 1), ghost = Array.from(s.free, Y), end = b.x + b.w, up = s.free[DAYS - 1] >= s.lead[DAYS - 1];
      p.as("free", { from: null }).path(ghost.map((y, t) => [q.X(t), y]), { tone: "teal", core: 0.3 * loose, glow: 0, heat: 0, w: 0.6 });
      const away = clear(ghost, q.X, end - (b.W > 2000 ? 150 : 108), end, up) + (up ? -7 : 7);
      p.label("free", end, away, "without the pull", { align: "r", up, quiet: true, k: loose });
      const x = q.X(s.w), y0 = Y(s.lead[s.w]), y1 = Y(s.path[s.w]);
      p.as("wide", { from: "two" }).beam(x, y0, x, y1, { core: 2.2, glow: 0.8, heat: 0.6, w: b.phone ? 1.1 : 1.6 });
      p.me(q.lead[0], q.lead[1]);
      p.label("wide", x, Math.min(y0, y1) - 7, fixed(s.apart, 1), { align: "c", up: true, fig: true });
      rail(p, b, "free", "tied");
    },
    touch: {
      ...onRail("tie", 0, 0.5, "free", "tied"), step: 0.02, after: 4000, label: "The pull", hint: "Loosen the tie, or tighten it",
      text: (s) => pc(s.tie) + " of the gap a day, widest " + tied.figure(s),
    },
  };

  const level = (s, b) => (v) => b.y + b.h / 2 - v / s.big * (b.h / 2 - head(b));
  const gap = {
    id: "gap", kind: "The gap, coming home", enter: 600, hold: 11000, after: 3000,
    drive: {
      flat: [[500, 0], [2600, 1]], dim: [[2900, 1], [4000, 0.34]],
      go: [[2300, 0], [3700, 1]], fall: [[3900, 0], [7000, AFTER, "out"]],
    },
    at(s) { if (s.z === undefined) s.z = Math.abs(s.gap[s.far]); },
    figure: (s) => (s.home.half === null ? "\u2014" : fixed(s.home.half, 1) + " days"),
    say(s) {
      if (s.home.half === null) return "This gap does not close: nothing brings it home.";
      const half = fixed(s.home.half, 1) + " days";
      return s.held ? "A gap of " + fixed(s.z, 1) + " is " + fixed(s.z / 2, 1) + " after " + half + ", on average." : "On average, half of a gap closes in " + half + ".";
    },
    note: (s) => (s.held ? "On average, wide or narrow, a gap loses the same share every day." : "Estimated: a gap keeps " + fixed(s.home.rho, 2) + " of itself from one day to the next."),
    draw(p, s, b) {
      const X = dayX(b), f = clamp(s.flat, 0, 1), mid = b.y + b.h / 2, Y0 = plane(b, span(s.lead, s.free)), Y1 = level(s, b);
      const top = Array.from(s.lead, (v, t) => mix(Y0(v), Y1(s.gap[t]), f)), low = Array.from(s.tied, (v) => mix(Y0(v), mid, f));
      ribbon(p, b, top, low, s.gap, s.big, { upto: 1, flat: f, dim: s.dim, w: b.phone ? 0.55 : clamp(b.w / DAYS * 0.17, 0.8, 1.6) });
      const up = s.gap[s.far] > 0, z0 = up ? s.z : -s.z, C = (d) => [X(s.far + d), Y1(z0 * s.home.rho ** d)], [x0, y0] = C(0), m = C(s.fall);
      const fade = { tone: "ice", core: 2.4, glow: 1.5, heat: 0.8, w: b.phone ? 1.2 : 1.7, upto: clamp(s.fall / AFTER, 0.001, 1) };
      p.as("fade", { from: null }).path(each(41, (i) => C(AFTER * i / 40)), fade);
      const h = s.home.half, on = h === null ? 0 : clamp((s.fall - h) * 2, 0, 1), [hx, hy] = C(h || 0);
      p.as("half", { from: null }).beam(hx, mid, hx, hy, { tone: "ice", k: 0.75 * on, w: 1 }).beam(x0, hy, hx, hy, { tone: "ice", k: 0.45 * on, w: 0.7 });
      p.me(mix(X(DAYS - 1), m[0], s.go), mix(top[DAYS - 1], m[1], s.go));
      const [near, long, least] = b.W > 2000 ? [28, 160, 22] : [22, 118, 16], right = x0 > b.x + b.w * 0.66 || x0 + near + long > b.W + 4;
      const from = right ? x0 - near : Math.max(hx + 12, x0 + near);
      const free = clear(top.map((y, t) => Math.min(y, low[t])), X, right ? from - long : from, right ? from : from + long, true) - 8;
      const at = up ? Math.max(b.y + least, Math.min(hy + 8, free)) : hy;
      if (h !== null) p.label("half", from, at, "half after " + fixed(h, 1) + " days", { align: right ? "r" : "l", up, mid: !up, tone: "ice", k: on });
      const aside = x0 + (right ? near : -near), room = b.W > 2000 ? 42 : 28, beside = clear(top, X, right ? aside : aside - room, right ? aside + room : aside, up);
      const stand = up ? Math.min(y0, beside - 11) : Math.max(y0, beside + 11);
      p.label("wide", aside, stand, fixed(s.z, 1), { align: right ? "l" : "r", mid: true, fig: true, k: s.go * clamp(1 - Math.abs(stand - y0) / 12, 0, 1) });
      const calm = quiet(top, X, mid, b.W > 2000 ? 62 : 44);
      if (calm) p.label("zero", calm.x, mid + (calm.up ? -5 : 5), "no gap", { align: "c", up: calm.up, quiet: true, k: clamp(f * 4 - 3, 0, 1) });
      ends(p, b);
    },
    touch: {
      key: "z", min: 1, max: 6.75, step: 0.25, back: true, after: 7200, label: "The size of the gap", hint: "Take the gap and shrink it",
      at: (s, b) => [dayX(b)(s.far), level(s, b)(s.gap[s.far] > 0 ? s.z : -s.z)],
      of(x, y, s, b) { const Y = level(s, b); return clamp((y - Y(0)) / (Y(s.gap[s.far] > 0 ? 1 : -1) - Y(0)), 1, 6.75); },
      text: (s) => "gap " + fixed(s.z, 1) + ", " + fixed(s.z / 2, 1) + " after " + gap.figure(s),
    },
  };

  function pullBox(s, b) {
    const top = s.big * 1.06;
    return { top, X: (v) => b.x + b.w / 2 + v / top * b.w / 2, Y: (v) => b.y + b.h / 2 - v / STEP * b.h / 2 };
  }
  const pull = {
    id: "pull", kind: "The pull", enter: 1700, hold: 9600, after: 1700,
    drive: { draw: [[1600, 0], [2700, 1]], reach: [[2500, 0], [4000, 0.62]] },
    at(s) {
      if (s.g === undefined) s.g = s.big * s.reach;
      s.move = s.home.follower * s.g;
    },
    figure: (s) => (s.held ? signed(s.move, 1) : fixed(s.home.follower, 2)),
    say: (s) => (s.held
      ? "After a gap of " + signed(s.g, 1) + " the follower moves " + signed(s.move, 1) + ", on average."
      : "Each unit of gap moves the follower " + fixed(s.home.follower, 2) + " the next day."),
    note: (s) => "On average, by least squares. The leader\u2019s own answer is " + signed(s.home.leader, 2) + ".",
    draw(p, s, b) {
      const { top, X, Y } = pullBox(s, b), a = s.home, far = top * 0.97;
      p.as("axis", { from: null }).hairline(b.x, Y(0), b.x + b.w, Y(0)).hairline(X(0), b.y, X(0), b.y + b.h, { k: 0.12 });
      p.as("lead", { lag: 0.7 });
      for (let t = 1; t < DAYS; t++) p.point(X(s.gap[t - 1]), Y(s.lead[t] - s.lead[t - 1]), { r: b.phone ? 1.2 : 1.8, core: 0.32, glow: 0, heat: 0 });
      p.as("follow", { lag: 0.7 });
      for (let t = 1; t < DAYS; t++) {
        const g = s.gap[t - 1], u = Math.abs(g) / s.big;
        p.point(X(g), Y(s.tied[t] - s.tied[t - 1]), { tone: "teal", r: b.phone ? 1.7 : 2.6, core: 0.7 + 0.8 * u, glow: 0.05 + 0.25 * u, heat: 0.2 });
      }
      const line = (k, n) => each(n + 1, (i) => { const v = far * (2 * i / n - 1); return [X(v), Y(k * v)]; });
      p.as("slope", { from: "gap" }).path(line(a.follower, DAYS - 1), { tone: "ice", core: 1.9 * s.draw, glow: 0.7 * s.draw, heat: 0.7, w: b.phone ? 1.1 : 1.5 });
      p.as("still", { from: null }).path(line(a.leader, 40), { core: 0.75 * s.draw, glow: 0.05, w: 0.8 });
      p.as("step", { from: "half" }).beam(X(s.g), Y(0), X(s.g), Y(s.move), { tone: "ice", core: 2.4 * s.draw, glow: 1.2 * s.draw, heat: 0.8, w: b.phone ? 1.3 : 1.8 });
      p.me(X(s.g), Y(s.move));
      p.label("follow", X(far), Y(a.follower * far) - 10, "follower", { align: "r", up: true, tone: "ice", hot: true, k: s.draw });
      p.label("lead", X(far), Y(a.leader * far) + 8, "leader", { align: "r", k: s.draw });
      p.label("left", b.x, b.foot, "follower ahead").label("right", b.x + b.w, b.foot, "leader ahead", { align: "r" });
      p.label("up", X(0) + 8, b.y, b.phone ? "next step" : "its step the next day");
    },
    touch: {
      key: "g", min: -6.5, max: 6.5, step: 0.25, after: 4200, label: "A gap", hint: "Take a gap and widen it",
      at(s, b) { const { X, Y } = pullBox(s, b); return [X(s.g), Y(s.move)]; },
      of: (x, y, s, b) => clamp((x - b.x - b.w / 2) / (b.w / 2), -0.97, 0.97) * pullBox(s, b).top,
      text: (s) => "gap " + signed(s.g, 1) + ", next step " + signed(s.move, 1),
    },
  };

  function readings(p, s, b, k, dots) {
    const X = dayX(b), Y = plane(b, span(s.lead, s.seen), 8);
    p.as("lead").path(each(DAYS, (t) => [X(t), Y(s.lead[t])]), { core: mix(1.7, 0.34, k), glow: mix(0.6, 0, k), heat: 0, w: b.phone ? 0.85 : 1.1 });
    p.as("seen", { from: dots ? undefined : "follow", lag: 0.7 });
    for (let t = 0; t < DAYS; t++) p.point(X(t), Y(s.seen[t]), { r: b.phone ? 1.5 : 2.3, core: dots ? 0.5 : 1.15, glow: dots ? 0 : 0.1, heat: 0.2 });
    return { X, Y };
  }

  const hidden = {
    id: "hidden", kind: "The leader, hidden", enter: 1700, hold: 7600, after: 1900,
    drive: { dark: [[1900, 0], [3400, 1]] },
    figure: (s) => "\u00b1" + fixed(s.raw, 1),
    say: (s) => "The leader is hidden: a reading typically misses it by " + fixed(s.raw, 1) + ".",
    note: "A reading is the leader plus normal noise of deviation " + NOISE + ".",
    draw(p, s, b) {
      const { X, Y } = readings(p, s, b, s.dark, false);
      p.as("miss", { from: null });
      for (let t = 0; t < DAYS; t++) {
        const far = Math.min(1, Math.abs(s.seen[t] - s.lead[t]) / (3 * NOISE));
        p.beam(X(t), Y(s.lead[t]), X(t), Y(s.seen[t]), { core: s.dark * (0.05 + 0.2 * far), glow: 0, heat: 0, w: b.phone ? 0.45 : 0.6 });
      }
      p.me(X(DAYS - 1), Y(s.seen[DAYS - 1]));
      ends(p, b);
    },
  };

  const NONE = "believe little", ALL = "believe all";
  const found = {
    id: "found", kind: "The leader, found", enter: 700, hold: 10600, after: 1200, start: { dark: 1 },
    drive: { upto: [[400, 0], [3600, 1, "line"]] },
    at(s) {
      if (s.gain === undefined) s.gain = s.best;
      s.track = filter(s.seen, s.gain);
      s.miss = missOf(s.track, s.lead);
    },
    figure: (s) => "\u00b1" + fixed(s.miss, 1),
    say: (s) => "Believe " + pc(s.gain) + " of each surprise: the typical miss is " + fixed(s.miss, 1) + ".",
    note: (s) => "Kalman\u2019s gain for this walk and this noise is " + pc(s.best) + ".",
    draw(p, s, b) {
      const { X, Y } = readings(p, s, b, 1, true), m = s.track, e = 2 * doubt(s.gain, 1, NOISE * NOISE), end = s.upto * (DAYS - 1);
      const at = (t) => { const k = Math.floor(t); return mix(m[k], m[Math.min(DAYS - 1, k + 1)], t - k); };
      const n = Math.floor(b.w / ((b.phone ? 3 : 4.6) * p.z)), inside = (v) => clamp(Y(v), b.y - 8, b.y + b.h + 8);
      p.as("veil", { from: "miss" });
      for (let i = 0; i <= n; i++) {
        const x = b.x + i / n * b.w, v = at(i / n * (DAYS - 1)), on = i <= n * s.upto;
        p.mark(x, inside(v - e), x, inside(v + e), 0.6 * p.z, on ? 0.1 : 0, on ? 0.012 : 0, 0, 1, 0);
      }
      let climb = 0;
      for (let t = 1; t < DAYS; t++) climb += Math.abs(Y(m[t]) - Y(m[t - 1]));
      const calm = 1 / Math.max(1, Math.hypot(climb, b.w) / b.w / 1.7), light = { tone: "ice", core: 1.9 * calm ** 0.4, glow: 0.75 * calm, heat: 0.7 };
      p.as("find", { from: null }).path(each(DAYS, (t) => [X(t), Y(m[t])]), { ...light, w: b.phone ? 1.15 : 1.5, upto: s.upto });
      p.me(X(end), Y(at(end)));
      rail(p, b, NONE, ALL, (s.best - 0.02) / 0.98);
    },
    touch: {
      ...onRail("gain", 0.02, 1, NONE, ALL), step: 0.02, after: 3700, label: "How much of a surprise to believe", hint: "Believe more, or less",
      text: (s) => pc(s.gain) + " believed, typical miss " + found.figure(s),
    },
  };

  const film = { title: "Cointegration and state space", poster: "walks", make, pictures: [walks, tied, gap, pull, hidden, found], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("coint", film);
})();
