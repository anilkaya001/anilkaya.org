(() => {
  "use strict";

  const SPAN = 7, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };
  const mix = (a, b, p) => a + (b - a) * p;

  const OBS = Object.freeze([1.52, 0.86, 2.62, 2.05, 4.02, 2.98, 4.46]);
  const SHOCKS = Object.freeze([0.35, -0.55, 2.35, -1.9, 1.35, -0.85, 0.45]);

  function leastSquares(y) {
    const n = y.length, mx = (n + 1) / 2, my = y.reduce((a, v) => a + v, 0) / n;
    let sxy = 0, sxx = 0;
    for (let i = 0; i < n; i++) { sxy += (i + 1 - mx) * (y[i] - my); sxx += (i + 1 - mx) ** 2; }
    return [my - (sxy / sxx) * mx, sxy / sxx];
  }

  function garch(z, omega = 0.08, alpha = 0.55, beta = 0.4) {
    let s2 = omega / (1 - alpha - beta) * 0.12;
    return z.map((e) => { const r = Math.sqrt(s2) * e; s2 = omega + alpha * r * r + beta * s2; return r; });
  }

  const observed = (k) => OBS[(k - 1) % SPAN] + 3.6 * Math.floor((k - 1) / SPAN);
  const RETURNS = [0, ...garch(SHOCKS)];
  const GROUPS = [[0, 0.36], [1, 0.02], [1.35, 0.62], [2.35, 0.28], [2.7, 0.88], [3.7, 0.54], [4.05, 1.14], [5.05, 0.8]];
  const SLANT = 0.16;
  const LETTER = [[0, 1], [0.5, 1], [1, 1], [0.67, 0.67], [0.33, 0.33], [0, 0], [0.5, 0], [1, 0]].map(([x, y]) => [x + SLANT * y, y]);
  const PAST = [[0, 0.1], [0.85, 0.34], [1.7, -0.3], [2.55, 0]], ORIGIN = 2.55, HORIZON = 6.4, NEAR = 3.75, SPREAD = 0.8;

  const straight = (points) => (u) => {
    const i = Math.min(points.length - 2, Math.floor(u)), f = u - i;
    return [mix(points[i][0], points[i + 1][0], f), mix(points[i][1], points[i + 1][1], f)];
  };

  const normal = (x, m, sd) => Math.exp(-(((x - m) / sd) ** 2) / 2) / (sd * Math.sqrt(TAU));
  const PRIOR = [0, 1.5], DATUM = [2.6, 0.75], WEIGHT = [1 / PRIOR[1] ** 2, 1 / DATUM[1] ** 2];
  const POSTERIOR = [(PRIOR[0] * WEIGHT[0] + DATUM[0] * WEIGHT[1]) / (WEIGHT[0] + WEIGHT[1]), 1 / Math.sqrt(WEIGHT[0] + WEIGHT[1])];
  const CUTOFF = [[0, 0.62], [1, 0.42], [2, 0.21], [3, 0], [3, 1.24], [4, 1.03], [5, 0.82], [6, 0.62]];
  const WINGS = Object.freeze({ a: 0.02, b: 0.4, rho: -0.4, m: 0.08, sigma: 0.16 });

  function treeOf(K) {
    const nodes = [];
    let leaf = 0;
    const grow = (n, depth, parent) => {
      const at = nodes.push({ depth, parent }) - 1, left = Math.ceil((n - 1) / 2), under = [left, n - 1 - left].filter(Boolean).map((m) => grow(m, depth + 1, at));
      nodes[at].x = under.length ? under.reduce((sum, i) => sum + nodes[i].x, 0) / under.length + (under.length === 1 ? 0.35 : 0) : leaf++;
      return at;
    };
    grow(K, 0, -1);
    const place = (i) => [nodes[i].x, -nodes[i].depth], root = place(0);
    return nodes.map((node, i) => { const way = [i ? place(i - 1) : [root[0], root[1] + 0.45]]; if (i) for (let j = i - 1; j !== node.parent;) { j = nodes[j].parent; way.push(place(j)); } way.push(place(i)); return way; });
  }

  const strand = (t, side) => [t, 0.2 * t + 0.1 * Math.sin(1.7 * t) + side * 0.34 * Math.cos(Math.PI * t * 0.94)];

  const SHAPES = Object.freeze({
    foundations: { name: "bell", ar: 1.72, at: (u) => { const z = (u - 4) * 0.75; return [z, Math.exp(-z * z / 2) / Math.sqrt(TAU)]; } },
    ols: { name: "line", ar: 1.5, poly: true, of: (K) => { const y = Array.from({ length: K }, (_, i) => observed(i + 1)), [a, b] = leastSquares(y); return { at: (u) => [u * K / SPAN, a + b * u * K / SPAN], star: (k) => [k, y[k - 1]] }; } },
    iv2sls: { name: "letter Z", ar: 1.14, poly: true, at: straight(LETTER) },
    did: { name: "step", ar: 1.75, poly: true, at: straight(Array.from({ length: 8 }, (_, u) => [u, u <= 3 ? 0 : 1 - 0.42 ** (u - 3)])) },
    var: { name: "ripple", ar: 1.95, at: (u) => [u, 0.8 ** (u - 1) * Math.sin(1.12 * u) / Math.sin(1.12)] },
    panel: { name: "saw", ar: 1.6, poly: true, at: straight(GROUPS) },
    logit: { name: "letter S", ar: 1.55, at: (u) => { const x = (u - 4) * 1.42; return [x, 1 / (1 + Math.exp(-x))]; } },
    gmm: { name: "valley", ar: 1.3, at: (u) => [u - 4, ((u - 4) / 4) ** 2] },
    mle: { name: "climb", ar: 1.55, at: (u) => { const l = 0.07 + 0.2 * u + 0.018 * u * u; return [l, Math.log(l) - l]; } },
    forecast: { name: "fan", ar: 1.55, at: (u) => {
      if (u <= 3) return straight(PAST)(u);
      const edge = (t, side) => [t, side * SPREAD * Math.sqrt(Math.max(0, t - ORIGIN))];
      if (u <= 4) return edge(mix(ORIGIN, NEAR, (u - 3) ** 2), 1);
      if (u <= 5) return edge(mix(NEAR, HORIZON, u - 4), 1);
      if (u <= 6) return [HORIZON, mix(edge(HORIZON, 1)[1], edge(HORIZON, -1)[1], u - 5)];
      return edge(mix(HORIZON, NEAR, u - 6), -1);
    } },
    coint: { name: "braid", ar: 1.9, at: (u) => (u <= 3 ? strand(u, 1) : u >= 4 ? strand(7 - u, -1) : [3, mix(strand(3, 1)[1], strand(3, -1)[1], u - 3)]) },
    financial: { name: "tremor", ar: 1.85, poly: true, at: straight(RETURNS.map((r, i) => [i, r])) },
    design: { name: "jump", ar: 1.3, poly: true, at: straight(CUTOFF) },
    causalml: { name: "tree", ar: 1.45, of: (K) => ({ ways: treeOf(K) }) },
    bayes: { name: "hill and peak", ar: 1.6, at: (u) => { const x = -4 + 1.2 * u; return [x, Math.max(normal(x, ...PRIOR), normal(x, ...POSTERIOR))]; } },
    implied: { name: "smile", ar: 1.6, at: (u) => { const k = -0.7 + 0.2 * u, d = k - WINGS.m; return [k, WINGS.a + WINGS.b * (WINGS.rho * d + Math.sqrt(d * d + WINGS.sigma ** 2))]; } },
  });

  function ownShape(id) {
    let h = 2166136261, y = 0;
    for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const nodes = Array.from({ length: SPAN + 1 }, (_, i) => { h = (Math.imul(h ^ (h >>> 15), 2246822519) ^ 0x9e3779b9) >>> 0; const at = [i, y]; y += (i % 2 ? 1 : -1) * (0.25 + (h % 997) / 997) + 0.18; return at; });
    return { name: "own", ar: 1.6, poly: true, at: straight(nodes) };
  }

  function shapeOf(id, K = SPAN) {
    const s = SHAPES[id] || ownShape(id), made = s.of ? s.of(K) : s, raw = [], stars = [], corners = Array.from({ length: SPAN + 1 }, (_, i) => i);
    for (let k = 0; k < K; k++) {
      if (made.ways) { const way = made.ways[k]; raw.push([way[0], ...way.slice(1).flatMap((b, i) => [[mix(way[i][0], b[0], 0.5), mix(way[i][1], b[1], 0.5)], b])]); stars.push(way[way.length - 1]); continue; }
      const a = SPAN * k / K, b = SPAN * (k + 1) / K, stops = [a, ...corners.filter((c) => c > a + 1e-9 && c < b - 1e-9), b], list = [made.at(a)];
      for (let j = 1; j < stops.length; j++) { const steps = s.poly ? 2 : Math.max(1, Math.round(28 * (stops[j] - stops[j - 1]))); for (let i = 1; i <= steps; i++) list.push(made.at(mix(stops[j - 1], stops[j], i / steps))); }
      raw.push(list);
      stars.push(made.star ? made.star(k + 1) : made.at(b));
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of [...raw.flat(), ...stars]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const put = ([x, y]) => [(x - x0) / (x1 - x0) - 0.5, (0.5 - (y - y0) / (y1 - y0)) / s.ar];
    return { id, K, name: s.name, ar: s.ar, segs: raw.map((list) => list.map(put)), stars: stars.map(put), feet: made.star ? Array.from({ length: K }, (_, k) => put(made.at(SPAN * (k + 1) / K))) : [], stems: !!made.star };
  }
  const drawn = new Map();
  const figureOf = (id, K) => { const key = id + " " + K; if (!drawn.has(key)) drawn.set(key, shapeOf(id, K)); return drawn.get(key); };

  const SKIES = Object.freeze({
    wide: { base: [1440, 780], at: {
      foundations: [0.142, 0.785, 272], ols: [0.372, 0.772, 250], did: [0.575, 0.868, 224], iv2sls: [0.482, 0.49, 162], panel: [0.748, 0.79, 222], logit: [0.482, 0.152, 222],
      mle: [0.668, 0.13, 224], forecast: [0.668, 0.472, 234], var: [0.905, 0.805, 218], gmm: [0.815, 0.335, 172], coint: [0.904, 0.56, 222], financial: [0.9, 0.13, 228],
    } },
    tall: { base: [370, 372], at: {
      foundations: [0.175, 0.865, 118], ols: [0.52, 0.855, 104], did: [0.845, 0.875, 104], iv2sls: [0.15, 0.612, 56], panel: [0.5, 0.605, 98], var: [0.845, 0.618, 104],
      logit: [0.165, 0.345, 98], forecast: [0.505, 0.35, 104], coint: [0.845, 0.365, 106], mle: [0.165, 0.09, 100], gmm: [0.5, 0.095, 78], financial: [0.84, 0.095, 108],
    } },
  });
  const SAID = Object.freeze({
    foundations: "The curve is the normal density.",
    ols: "The line is the least-squares fit of its own stars.",
    iv2sls: "Z, the name every textbook gives an instrument.",
    did: "An event study: quiet leads, then the effect.",
    var: "One shock, and how it fades.",
    panel: "Every pair falls while the whole climbs.",
    logit: "The logistic curve, from never to always.",
    gmm: "A criterion and its lowest point.",
    mle: "A log-likelihood and its summit.",
    forecast: "The past, then an interval that widens with time.",
    coint: "Two series that never part for long.",
    financial: "Calm days, then wild ones: a GARCH path.",
    design: "Two lines, and the jump between them at the cutoff.",
    causalml: "A causal tree: each split asks who gains more.",
    bayes: "A wide prior, and the posterior the data leave.",
    implied: "The smile: implied volatility from low strikes to high.",
  });
  const NAMES = Object.freeze({ foundations: "Foundations", ols: "OLS", iv2sls: "IV", did: "DiD", var: "VAR", panel: "Panel", logit: "Logit", gmm: "GMM", mle: "Likelihood", forecast: "Forecasting", coint: "Cointegration", financial: "Financial", design: "Experiments", causalml: "Causal ML", bayes: "Bayes", implied: "Options" });
  const QUEUE = Object.freeze({
    wide: ["foundations", "ols", "did", "design", "panel", "var", "iv2sls", "causalml", "forecast", "coint", "logit", "gmm", "bayes", "financial", "mle", "implied"],
    tall: ["foundations", "ols", "did", "design", "iv2sls", "panel", "causalml", "var", "logit", "forecast", "coint", "financial", "mle", "gmm", "bayes", "implied"],
  });

  function seatsOf(kind, ids) {
    const sky = SKIES[kind], [BW, BH] = sky.base, ar = (id) => (SHAPES[id] || ownShape(id)).ar;
    if (ids.every((id) => sky.at[id])) return sky.at;
    const rank = (id) => QUEUE[kind].indexOf(id) + 1 || 99, list = ids.map((id, i) => [id, rank(id), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((o) => o[0]), n = list.length, out = {};
    const wide = kind === "wide", first = Math.min(n, wide ? 6 : n > 12 ? 4 : 3), next = wide ? 4 : first, rows = [first, ...bricks(n - first, next)], R = rows.length, py = BH / R, foot = wide ? 32 : 23;
    let i = 0;
    rows.forEach((here, row) => {
      const [x0, span] = wide && row ? [0.415, 0.57] : wide ? [0.02, 0.96] : [0, 1], cell = span / (row ? next : first);
      for (let col = 0; col < here; col++, i++) {
        const id = list[i], w = Math.min(cell * BW * (wide ? 0.8 : 0.82), (py - foot) * (wide ? 0.69 : 0.8) * ar(id));
        out[id] = [x0 + span / 2 + cell * (col + 0.5 - here / 2), ((R - 1 - row) * py + (py - foot) / 2 + (wide ? 4 : 2)) / BH, w];
      }
    });
    return out;
  }

  function bricks(m, wide) {
    if (m <= 0) return [];
    const R = Math.ceil(m / wide), low = Math.floor(m / R), more = m - low * R, near = Array.from({ length: R }, (_, i) => i).sort((a, b) => Math.abs(a - (R - 1) / 2) - Math.abs(b - (R - 1) / 2) || a - b), long = new Set(near.slice(0, more));
    return Array.from({ length: R }, (_, i) => low + (long.has(i) ? 1 : 0));
  }

  function bookOf(courses, skills) {
    const by = Object.fromEntries(courses.map((c) => [c.id, c])), known = {};
    const depth = (id, trail) => { if (id in known) return known[id]; if (trail.includes(id)) return 0; const d = Math.max(0, ...(by[id].prerequisites || []).filter((n) => by[n]).map((n) => 1 + depth(n, [...trail, id]))); if (!trail.length) known[id] = d; return d; };
    return Object.fromEntries(courses.map((c) => {
      const own = skills.filter((k) => k.courseId === c.id).sort((a, b) => a.order - b.order), K = Math.max(1, own.length), told = Array.from(c.ways || "", (d) => clamp(parseInt(d, 36) || 1, 1, K)), times = Array.from(c.times || "", (d) => parseInt(d, 36) || 7);
      const n = Number.isInteger(c.stages) ? c.stages : told.length, high = Math.max(0, ...told), more = n - told.length;
      const lessons = Array.from({ length: n }, (_, i) => (i < told.length ? told[i] : high < K ? high + 1 + Math.floor((i - told.length) * (K - high) / more) : K));
      return [c.id, { id: c.id, K, skills: own.map((k) => k.id), lessons, minutes: lessons.map((_, i) => times[i] || 7), depth: depth(c.id, []), name: NAMES[c.id] || c.shortTitle || c.title || c.id, said: SAID[c.id] || "" }];
    }));
  }

  function along(list, n) {
    const cum = [0];
    for (let i = 1; i < list.length; i++) cum.push(cum[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]));
    const L = cum[cum.length - 1], points = [], far = [];
    let i = 1;
    for (let j = 1; j <= n; j++) {
      const want = L * j / (n + 1);
      while (i < list.length - 1 && cum[i] < want) i++;
      const f = (want - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
      points.push([mix(list[i - 1][0], list[i][0], f), mix(list[i - 1][1], list[i][1], f), list[i][2] || 0]);
      far.push(want);
    }
    return { points, far, cum, L };
  }

  function runsOf(done, road) {
    const out = [], whole = done.length > 0 && done.every(Boolean);
    let from = null, last = 0;
    done.forEach((lit, j) => {
      if (lit) { if (from === null) from = j ? road.far[j - 1] : 0; last = road.far[j]; }
      if ((!lit || j === done.length - 1) && from !== null) { out.push([from, whole ? road.L : last]); from = null; }
    });
    return out;
  }

  const between = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2] || 0, b[2] || 0, f)];
  function cut(list, cum, a, b) {
    const point = (d) => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; return between(list[i - 1], list[i], (d - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1])); };
    const out = [point(a)];
    for (let i = 0; i < cum.length; i++) if (cum[i] > a && cum[i] < b) out.push(list[i]);
    out.push(point(b));
    return out;
  }

  function mark(course, done, w, h) {
    const fig = figureOf(course.id, course.K), k = Math.min(w, h * fig.ar), at = ([x, y]) => [w - k / 2 + x * k, h / 2 + y * k], held = new Set(done || []);
    const say = (list) => "M" + list.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L"), lit = [];
    fig.segs.forEach((seg, i) => {
      const list = seg.map(at), own = course.lessons.flatMap((d, index) => (d === i + 1 ? [held.has(index)] : [])), road = along(list, own.length);
      for (const [a, b] of runsOf(own, road)) lit.push(say(cut(list, road.cum, a, b)));
    });
    return { base: say(fig.segs.flatMap((seg, i) => (i ? seg.slice(1) : seg)).map(at)) + (fig.stems ? fig.stars.map((p, i) => say([at(fig.feet[i]), at(p)])).join("") : ""), lit: lit.join("") };
  }

  function placed(book, W, H, kind, box = { x: 0, y: 0 }, keep = null) {
    const sky = SKIES[kind], seats = seatsOf(kind, Object.keys(book)), fx = W / sky.base[0], fy = H / sky.base[1], f = Math.min(fx, fy), out = {}, wide = Math.min(fx / f, 1.24), high = Math.min(fy / f, 1.24);
    for (const { id, K, lessons, depth } of Object.values(book)) {
      const [x, y, w] = seats[id], fig = figureOf(id, K), cx = x * W + box.x, near = 1 - Math.min(3, depth) / 4;
      let k = w * f, cy = y * H + box.y;
      const half = k * high / fig.ar / 2, over = keep && cx - k * wide / 2 < keep.right ? keep.bottom - (cy - half) : 0;
      if (over > 0) { const less = Math.max(0.55, 1 - over / (2 * half)); cy += half * (1 - less); k *= less; }
      const move = ([a, b]) => [cx + a * k * wide, cy + b * k * high, near];
      const segs = fig.segs.map((s) => s.map(move)), count = Array(K + 1).fill(0);
      for (const d of lessons) count[d] += 1;
      const roads = segs.map((s, i) => along(s, count[i + 1]));
      out[id] = { id, cx, cy, w: k * wide, h: k * high / fig.ar, near, segs, roads, step: roads.reduce((sum, r) => sum + r.L, 0) / K, stars: fig.stars.map(move), feet: fig.feet.map(move), stems: fig.stems };
    }
    return Object.assign(out, { f });
  }

  function edges(courses, skills) {
    const order = {}, home = {}, out = [];
    for (const s of skills) { (order[s.courseId] = order[s.courseId] || []).push(s); home[s.id] = s.courseId; }
    for (const c of courses) (order[c.id] || []).forEach((s, i, list) => {
      const before = s.after || (i ? [list[i - 1].id] : (c.prerequisites || []).filter((need) => order[need]).map((need) => order[need][order[need].length - 1].id));
      for (const id of before) if (home[id]) out.push({ from: id, to: s.id, inside: home[id] === c.id });
    });
    return out;
  }

  function airOf(W, H, cell = 6) {
    const w = Math.ceil(W / cell) + 1, h = Math.ceil(H / cell) + 1, held = new Uint8Array(w * h);
    const put = (x, y, v) => { const i = Math.floor(x / cell), j = Math.floor(y / cell); if (i >= 0 && j >= 0 && i < w && j < h) held[j * w + i] = Math.max(held[j * w + i], v); };
    return {
      wall(list, v) { for (let i = 1; i < list.length; i++) { const [a, b] = [list[i - 1], list[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell)); for (let j = 0; j <= n; j++) { const x = mix(a[0], b[0], j / n), y = mix(a[1], b[1], j / n); for (const [dx, dy] of [[0, 0], [cell, 0], [-cell, 0], [0, cell], [0, -cell]]) put(x + dx, y + dy, v); } } },
      box([x0, y0, x1, y1], v) { for (let x = x0; x <= x1; x += cell) for (let y = y0; y <= y1; y += cell) put(x, y, v); },
      at(x, y) { const i = Math.floor(x / cell), j = Math.floor(y / cell); return i < 1 || j < 1 || i > w - 3 || j > h - 3 ? 5 : held[j * w + i]; },
    };
  }

  const BENDS = Object.freeze([0, 0.14, -0.14, 0.3, -0.3, 0.5, -0.5, 0.78, -0.78, 1.1, -1.1]), WAYS = Object.freeze(BENDS.flatMap((p) => BENDS.map((q) => [p, q])).sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1])));
  function strandOf(a, before, b, after, air) {
    const D = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1])), n = clamp(Math.round(D / 7), 14, 90), unit = (p, q) => { const d = Math.max(1e-6, Math.hypot(q[0] - p[0], q[1] - p[1])); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
    const [ux, uy] = unit(a, b), out = unit(before, a), into = unit(b, after), cubic = (c, d) => Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1) / n, q = 1 - t, k = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t]; return [k[0] * a[0] + k[1] * c[0] + k[2] * d[0] + k[3] * b[0], k[0] * a[1] + k[1] * c[1] + k[2] * d[1] + k[3] * b[1], mix(a[2] || 0, b[2] || 0, t)]; });
    const tries = [...WAYS.map(([p, q]) => cubic([a[0] + ux * D * 0.33 - uy * D * p, a[1] + uy * D * 0.33 + ux * D * p], [a[0] + ux * D * 0.67 - uy * D * q, a[1] + uy * D * 0.67 + ux * D * q])), ...[0.22, 0.4, 0.62].flatMap((p) => [0.22, 0.4, 0.62].map((q) => cubic([a[0] + out[0] * D * p, a[1] + out[1] * D * p], [b[0] - into[0] * D * q, b[1] - into[1] * D * q])))];
    let best = null, low = Infinity;
    tries.forEach((line, i) => {
      let cost = i ? 0.3 : 0, far = 0, last = a;
      for (const p of line) { far += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; if (Math.hypot(p[0] - a[0], p[1] - a[1]) > 14 && Math.hypot(p[0] - b[0], p[1] - b[1]) > 14) cost += air.at(p[0], p[1]); if (cost > low) return; }
      cost += 9 * (far / D - 1);
      if (cost < low) { low = cost; best = line; }
    });
    return best;
  }

  function routeOf(P, stops, boxes, W, H) {
    const line = [], strands = [], air = airOf(W, H);
    for (const q of Object.values(P)) { if (!q.segs) continue; for (const s of q.segs) air.wall(s, 4); if (q.stems) q.stars.forEach((p, i) => air.wall([p, q.feet[i]], 3)); }
    for (const box of boxes) air.box(box, 4);
    stops.forEach((id, n) => {
      const own = P[id].segs.flatMap((s, k) => (k ? s.slice(1) : s));
      if (n) { const last = P[stops[n - 1]].segs.at(-1), strand = strandOf(last.at(-1), last.at(-3) || last[0], own[0], own[2] || own.at(-1), air); air.wall(strand, 3); strands.push({ from: line.length, to: line.length + strand.length, id: stops[n - 1], next: id }); line.push(...strand); }
      line.push(...own);
    });
    return { line, strands };
  }

  const finely = (list) => list.slice(1).flatMap((b, i) => { const a = list[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)); return Array.from({ length: n }, (_, j) => [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]); });

  function closeOf(q, f, tall) {
    const high = f.h - 40, s = Math.min(f.w / (q.w * 1.12), high / (q.h * 1.3), tall ? 4 : 5);
    return { x: q.cx - (f.x + f.w / 2) / s, y: q.cy - (f.y + high / 2) / s, s };
  }

  function foldOf(title, wide) {
    const parts = title.split(" ");
    let best = null;
    for (let i = 1; i < parts.length; i++) { const two = [parts.slice(0, i).join(" "), parts.slice(i).join(" ")], w = Math.max(...two.map(wide)); if (!best || w < best.w) best = { two, w }; }
    return best;
  }

  function namesOf({ stars, own, links, words, frame, taken, first }) {
    const near = (p, r, dx, dy) => p[0] > r.x - dx && p[0] < r.x + r.w + dx && p[1] > r.y - dy && p[1] < r.y + r.h + dy, meet = (a, b, dx, dy) => a.x < b.x + b.w + dx && a.x + a.w + dx > b.x && a.y < b.y + b.h + dy && a.y + a.h + dy > b.y;
    const lone = stars.map((_, i) => (i === first ? 1e3 : 48)), round = (x, y, gap, { w, h, fold = false }) => [
      [x + gap, y - h / 2, "left"], [x - gap - w, y - h / 2, "right"], [x - w / 2, y - gap - h, "center"], [x - w / 2, y + gap, "center"],
      ...[-0.35, 0.35, -0.7, 0.7].flatMap((k) => [[x + gap, y - h / 2 + h * k, "left"], [x - gap - w, y - h / 2 + h * k, "right"], [x - w / 2 + w * k * 0.7, y - gap - h, "center"], [x - w / 2 + w * k * 0.7, y + gap, "center"]]),
    ].map(([a, b, side], n) => ({ x: a, y: b, w, h, side, fold, cost: 0.4 * Math.min(n, 6) + (fold ? 3 : 0) }));
    const choices = stars.map(([x, y], i) => words[i].forms.flatMap((form) => round(x, y, words[i].gap, form))
      .filter((r) => r.x >= frame.x && r.x + r.w <= frame.x + frame.w && r.y >= frame.y && r.y + r.h <= frame.y + frame.h && !taken.some((t) => meet(r, t, 0, 0)))
      .map((r) => ({ ...r, cost: r.cost + stars.reduce((n, p, j) => n + (j !== i && near(p, r, 9, 7) ? 30 : 0), 0) + own.reduce((n, p) => n + (near(p, r, 5, 2) ? 4 : 0), 0) + links.reduce((n, p) => n + (near(p, r, 3, 1) ? 1 : 0), 0) }))
      .filter((r) => r.cost < lone[i]).sort((a, b) => a.cost - b.cost).slice(0, 18));
    const worth = (i, r) => (r ? r.cost : lone[i]), lead = (list) => list.sort((a, b) => (b === first) - (a === first)), all = stars.map((_, i) => i);
    const place = (order) => {
      const held = stars.map(() => null), clear = (r, i, j = -1) => !r || held.every((o, k) => k === i || k === j || !o || !meet(r, o, 10, 4));
      for (const i of order) held[i] = choices[i].find((r) => clear(r, i)) || null;
      for (let turn = 0, better = true; better && turn < 4; turn++) {
        better = false;
        for (let i = 0; i < stars.length; i++) for (let j = i + 1; j < stars.length; j++) {
          let low = worth(i, held[i]) + worth(j, held[j]) - 0.01, pair = null;
          if (low < 3) continue;
          for (const a of [...choices[i], null]) {
            if (worth(i, a) >= low) break;
            if (!clear(a, i, j)) continue;
            for (const b of [...choices[j], null]) {
              const sum = worth(i, a) + worth(j, b);
              if (sum >= low) break;
              if ((a && b && meet(a, b, 10, 4)) || !clear(b, j, i)) continue;
              low = sum; pair = [a, b];
            }
          }
          if (pair) { [held[i], held[j]] = pair; better = true; }
        }
      }
      return { held, sum: held.reduce((n, r, i) => n + worth(i, r), 0) };
    };
    const tries = [all, [...all].reverse(), [...all].sort((a, b) => choices[a].length - choices[b].length || a - b), [...all].sort((a, b) => worth(b, choices[b][0]) - worth(a, choices[a][0]) || a - b)].map((order) => place(lead(order)));
    return tries.reduce((low, t) => (t.sum < low.sum - 0.01 ? t : low)).held;
  }

  function lightOf(book, state) {
    const mastery = state.mastery || {}, progress = state.progress || {}, today = state.today || "", stars = {}, lessons = {};
    for (const c of Object.values(book)) {
      const done = new Set((progress[c.id] && progress[c.id].done) || []);
      lessons[c.id] = c.lessons.map((skill, index) => ({ index, skill, done: done.has(index) }));
      c.skills.forEach((id, i) => {
        const own = lessons[c.id].filter((l) => l.skill === i + 1), m = mastery[id], level = m ? m.level : 0, tried = !!m;
        stars[id] = { id, courseId: c.id, order: i + 1, level, tried, due: tried && !!m.dueDay && m.dueDay <= today, done: own.filter((l) => l.done).length, of: own.length, lit: level > 0 };
      });
    }
    return { stars, lessons };
  }

  const API = Object.freeze({ SPAN, OBS, SHOCKS, POSTERIOR, SHAPES, SKIES, QUEUE, NAMES, SAID, observed, leastSquares, garch, shapeOf, figureOf, bricks, seatsOf, bookOf, placed, along, runsOf, cut, mark, edges, airOf, strandOf, routeOf, finely, closeOf, foldOf, namesOf, lightOf });
  if (typeof document === "undefined") { globalThis.__LabSkyTest = API; return; }

  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)"), PLAIN = matchMedia("(forced-colors: active)");

  function inks(el) {
    if (PLAIN.matches) {
      const probe = document.createElement("i"), own = (name) => { probe.style.color = name; const c = (getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number); return [c, c]; };
      probe.hidden = true;
      el.append(probe);
      const all = { white: own("CanvasText"), ice: own("LinkText"), amber: own("Highlight") };
      probe.remove();
      return all;
    }
    const held = getComputedStyle(el), c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    c.width = c.height = 1;
    const read = (name, over) => {
      g.clearRect(0, 0, 1, 1);
      g.fillStyle = held.getPropertyValue(name).trim() || held.getPropertyValue(over).trim() || held.color;
      g.fillRect(0, 0, 1, 1);
      return Array.from(g.getImageData(0, 0, 1, 1).data).slice(0, 3);
    };
    return { white: [read("--white", "--label-1"), read("--white-hot", "--label-1")], ice: [read("--ice", "--label-1"), read("--ice-hot", "--label-1")], amber: [read("--warn", "--label-1"), read("--amber-hot", "--label-1")] };
  }

  const lampAt = (r, h) => (1 + (r / h) ** 2) ** -1.5;
  const HALO = Object.freeze([0.9, 1.5, 2.2, 3, 4, 5.2, 6.6, 8.4, 10.6, 13.2, 16.4, 20.2, 24.8, 30].map((r, i, all) => {
    const lit = (q) => (q ? (0.34 * lampAt(q, 3.4) + 0.06 * lampAt(q, 11)) * (1 - ease((q - 18) / 16)) : 0);
    return Object.freeze([2 * r, lit(r) - lit(all[i + 1])]);
  }));
  const REACH = 46;

  function glowOf(rgb) {
    const c = document.createElement("canvas"), R = 92, g = c.getContext("2d");
    c.width = c.height = R * 2;
    const fill = g.createRadialGradient(R, R, 0, R, R, R);
    for (let i = 0; i <= 46; i++) {
      const q = i / 46, r = q * REACH, a = 0.86 * lampAt(r, 2.3) + 0.2 * lampAt(r, 8) + 0.09 * lampAt(r, 19), cut = 1 - ease((q - 0.5) / 0.5);
      fill.addColorStop(q, "rgba(" + rgb.join(",") + "," + Math.min(1, a * cut).toFixed(4) + ")");
    }
    g.fillStyle = fill;
    g.fillRect(0, 0, R * 2, R * 2);
    return c;
  }

  const LOOK = Object.freeze({
    cv: "position:absolute;inset:0;width:100%;height:100%;max-width:none;touch-action:pan-y",
    over: "position:absolute;inset:0;overflow:hidden;pointer-events:none",
    name: "position:absolute;left:0;top:0;font:400 12px/14px var(--font-text);font-size:clamp(12px,.35vw + 7px,14px);color:var(--label-3);white-space:nowrap;will-change:transform",
    breath: "position:absolute;left:0;top:0;width:0;height:0",
    lung: "position:absolute;left:-46px;top:-46px;width:92px;height:92px;max-width:none",
    ring: "position:absolute;left:-9px;top:-9px;width:18px;height:18px;max-width:none;border:2px solid CanvasText;border-radius:50%;box-sizing:border-box;object-position:99px",
    heart: "position:absolute;left:-2.5px;top:-2.5px;width:5px;height:5px;border-radius:50%;background:var(--white-hot);box-shadow:var(--halo);opacity:0",
    tip: "position:absolute;left:0;top:0;font:500 13px/1.4 var(--font-text);font-size:clamp(13px,.36vw + 7.8px,17px);color:var(--label-1);white-space:nowrap;text-shadow:0 0 8px var(--lx-void),0 0 3px var(--lx-void)",
    tags: "font:400 13px/1.4 var(--font-text);font-size:clamp(13px,.36vw + 7.8px,17px)",
    tag: "position:absolute;left:0;top:0;white-space:nowrap;text-shadow:0 0 7px var(--lx-void),0 0 3px var(--lx-void)",
    said: "position:absolute;left:0;top:0;font:400 13px/1.4 var(--font-text);font-size:clamp(13px,.36vw + 7.8px,17px);color:var(--label-3);white-space:nowrap",
    door: "position:absolute;left:-14px;top:-14px;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:none;pointer-events:none;outline-offset:0",
  });

  const handles = new WeakMap(), STUB = 120;

  function sky(host, options = {}) {
    const courses = window.TOPIC_META || [], skills = window.SKILL_CATALOG || [], byId = window.SKILL_BY_ID || {};
    const book = bookOf(courses, skills), ofCourse = Object.fromEntries(Object.values(book).map((c) => [c.id, c.skills]));
    const LINKS = edges(courses, skills).filter((e) => !e.inside);
    const canvas = document.createElement("canvas"), over = document.createElement("div");
    canvas.className = "sky-cv";
    canvas.style.cssText = LOOK.cv;
    canvas.setAttribute("aria-hidden", "true");
    over.className = "sky-o";
    over.style.cssText = LOOK.over;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas, over);
    const g = canvas.getContext("2d");
    let W = 0, H = 0, dpr = 1, kind = "wide", P = null, light = lightOf(book, {}), tone = null, glow = null;
    let cam = { x: 0, y: 0, s: 1 }, fly = null, frame = 0, near = null, chosen = null, focus = null, run = null, birth = null, fresh = null, ended = false, asked = false, unborn = !!options.wait, found = null;
    let lean = [0, 0], tilt = [0, 0], big = 1, soft = 1;
    let state = {}, pathIds = null, breath = null, dream = false;
    let laid = "", route = null, mute = new Set(), ends = [];
    const shape = () => JSON.stringify([options.box ? options.box(W, H) : 0, options.keep ? options.keep(W, H) : 0].map((o) => o && Object.values(o).map(Math.round)));
    const free = () => (options.free ? options.free(W, H) : { x: W * 0.06, y: H * 0.08, w: W * 0.88, h: H * 0.84 });

    const names = {};
    for (const c of courses) {
      const el = document.createElement("span");
      el.className = "sky-n";
      el.style.cssText = LOOK.name;
      el.textContent = book[c.id].name;
      el.setAttribute("aria-hidden", "true");
      over.append(el);
      names[c.id] = el;
    }
    breath = document.createElement("i");
    breath.className = "sky-b";
    breath.style.cssText = LOOK.breath;
    breath.hidden = true;
    tone = inks(host);
    glow = { white: glowOf(tone.white[0]), ice: glowOf(tone.ice[0]), amber: glowOf(tone.amber[0]) };
    const lung = glowOf(tone.white[1]);
    lung.style.cssText = PLAIN.matches ? LOOK.ring : LOOK.lung;
    const heart = document.createElement("i");
    heart.className = "sky-b-p";
    heart.style.cssText = LOOK.heart;
    breath.append(lung, heart);
    over.append(breath);
    if (!REDUCED.matches && lung.animate) lung.animate([{ opacity: 0.55, transform: "scale(0.72)" }, { opacity: 1, transform: "scale(1.15)" }], { duration: 1750, direction: "alternate", iterations: Infinity, easing: "ease-in-out" });
    const tip = document.createElement("span");
    tip.className = "sky-t";
    tip.style.cssText = LOOK.tip;
    tip.hidden = true;
    tip.setAttribute("aria-hidden", "true");
    over.append(tip);
    const tags = document.createElement("div");
    tags.className = "sky-g";
    tags.style.cssText = LOOK.tags;
    tags.setAttribute("aria-hidden", "true");
    over.append(tags);
    const said = document.createElement("span");
    said.className = "sky-c";
    said.style.cssText = LOOK.said;
    said.hidden = true;
    over.append(said);
    const doors = {};
    let held = null;
    if (options.pick && options.say) {
      const group = document.createElement("div");
      group.className = "sky-s";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", options.name || "Skills");
      for (const s of skills) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "sky-s-i";
        b.style.cssText = LOOK.door;
        b.tabIndex = -1;
        b.dataset.skill = s.id;
        doors[s.id] = b;
        group.append(b);
      }
      group.addEventListener("keydown", keys);
      group.addEventListener("focusin", (e) => { const id = e.target.dataset.skill; if (id) { hold(id); near = null; hover(id); } });
      group.addEventListener("focusout", () => hover(null));
      group.addEventListener("click", (e) => { const id = e.target.dataset && e.target.dataset.skill; if (id) options.pick(id, true); });
      over.append(group);
    }

    function hold(id) {
      if (held && doors[held]) doors[held].tabIndex = -1;
      held = id;
      if (doors[id]) doors[id].tabIndex = 0;
    }

    function keys(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || !held) return;
      const s = byId[held], order = (state.order || courses.map((c) => c.id)).filter((id) => ofCourse[id] && ofCourse[id].length), row = order.indexOf(s.courseId), own = ofCourse[s.courseId], i = own.indexOf(held), beside = (step) => ofCourse[order[(row + order.length + step) % order.length]];
      let to = null;
      if (e.key === "ArrowRight") to = own[i + 1] || beside(1)[0];
      else if (e.key === "ArrowLeft") to = own[i - 1] || beside(-1).at(-1);
      else if (e.key === "ArrowDown") to = beside(1)[Math.min(i, beside(1).length - 1)];
      else if (e.key === "ArrowUp") to = beside(-1)[Math.min(i, beside(-1).length - 1)];
      else if (e.key === "Home") to = own[0];
      else if (e.key === "End") to = own[own.length - 1];
      if (!to) return;
      e.preventDefault();
      doors[to].focus({ preventScroll: true });
      if (focus) options.pick(to, true);
    }

    function doorways() {
      for (const s of skills) {
        const b = doors[s.id];
        if (!b) return;
        const [x, y] = X(starAt(s.id));
        b.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
      }
    }

    const X = (p) => [(p[0] - cam.x) * cam.s + lean[0] * (p[2] || 0), (p[1] - cam.y) * cam.s + lean[1] * (p[2] || 0)];
    const bow = (a, b, k, n) => {
      const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * k, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * k, list = [];
      for (let i = 0; i <= n; i++) { const t = i / n, q = 1 - t; list.push([q * q * a[0] + 2 * q * t * mx + t * t * b[0], q * q * a[1] + 2 * q * t * my + t * t * b[1], mix(a[2] || 0, b[2] || 0, t)]); }
      return list;
    };
    const starAt = (id) => { const c = byId[id].courseId; return P[c].stars[ofCourse[c].indexOf(id)]; };
    const css = (c, a) => "rgba(" + c.join(",") + "," + clamp(a, 0, 1).toFixed(3) + ")";

    function lamp(x, y, r, a, which) {
      if (PLAIN.matches || a <= 0.003 || x < -r || y < -r || x > W + r || y > H + r) return;
      g.globalAlpha = Math.min(1, a);
      g.drawImage(glow[which], x - r, y - r, r * 2, r * 2);
      g.globalAlpha = 1;
    }
    function dot(x, y, r, rgb, a) {
      if (a <= 0.003) return;
      g.fillStyle = css(rgb, a);
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    function trace(list, from = 0, to = list.length) {
      g.beginPath();
      for (let i = from; i < to; i++) { const [x, y] = X(list[i]); if (i === from) g.moveTo(x, y); else g.lineTo(x, y); }
    }
    function beam(list, w, k, a, which) {
      trace(list);
      if (PLAIN.matches) { g.lineWidth = 2.4 * w; g.strokeStyle = css(tone[which][1], a); g.stroke(); return; }
      for (const [m, share] of HALO) { g.lineWidth = Math.max(w, m * soft); g.strokeStyle = css(tone[which][0], a * share * k); g.stroke(); }
      g.lineWidth = 1.2 * w; g.strokeStyle = css(tone[which][1], a * (0.5 + 0.5 * k)); g.stroke();
    }
    const long = {}, tagOf = (id) => { const q = P[id], w = long[id] = names[id].offsetWidth || 60, top = q.cy + q.h / 2 + (kind === "tall" ? 9 : 15); return [q.cx - w / 2 - 5, top - 3, q.cx + w / 2 + 5, top + 17]; };
    const lay = () => {
      if (!pathIds || !P) return null;
      const box = options.box ? options.box(W, H) : { x: 0, y: 0, w: W, h: H }, keep = options.keep ? options.keep(W, H) : null, foot = box.y + box.h + (kind === "tall" ? 16 : 26);
      return routeOf(P, pathIds.filter((id) => P[id]), [...courses.map((c) => tagOf(c.id)), [0, 0, W, box.y], [0, foot, W, H], ...(keep ? [[0, 0, keep.right, keep.bottom - 24]] : [])], W, H);
    };

    function walkOf(news) {
      const points = [], marks = [];
      let far = 0;
      const push = (p) => { if (points.length) { const q = points[points.length - 1]; far += Math.hypot(p[0] - q[0], p[1] - q[1]); } points.push(p); };
      const order = (state.order || courses.map((c) => c.id)).filter((id) => P[id]);
      for (const id of order) {
        const own = light.lessons[id], stars = ofCourse[id], hot = [];
        for (let k = 0; k < stars.length; k++) if (news.stars.has(stars[k]) || own.some((l) => l.skill === k + 1 && news.lessons.has(id + ":" + l.index))) hot.push(k);
        if (!hot.length) continue;
        const c = P[id];
        if (points.length) for (const p of bow(points[points.length - 1], c.segs[hot[0]][0], 0.12, 20).slice(1)) push(p);
        for (let k = hot[0]; k <= hot[hot.length - 1]; k++) {
          const at = far + (points.length ? Math.hypot(c.segs[k][0][0] - points[points.length - 1][0], c.segs[k][0][1] - points[points.length - 1][1]) : 0);
          c.segs[k].forEach(push);
          own.filter((l) => l.skill === k + 1).forEach((l, j) => { const key = id + ":" + l.index; if (news.lessons.has(key)) marks.push({ key, at: at + c.roads[k].far[j] }); });
          if (news.stars.has(stars[k])) marks.push({ key: stars[k], at: far });
        }
      }
      const next = state.next && byId[state.next] ? starAt(state.next) : null;
      if (next && points.length) { const q = points[points.length - 1]; if (Math.hypot(q[0] - next[0], q[1] - next[1]) > 2) for (const p of bow(q, next, 0.1, 18).slice(1)) push(p); }
      return points.length > 1 ? { points, marks, far } : null;
    }

    function on(walk, d) {
      let i = 1, sum = 0;
      for (; i < walk.points.length; i++) {
        const a = walk.points[i - 1], b = walk.points[i], step = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (sum + step >= d || i === walk.points.length - 1) return between(a, b, clamp((d - sum) / Math.max(1e-9, step), 0, 1));
        sum += step;
      }
      return walk.points[0];
    }

    function traveller(p) {
      const [x, y] = X(p);
      lamp(x, y, 72 * Math.max(0.7, soft), 1, "white"); dot(x, y, 2 * big, tone.white[1], 1);
    }

    function draw(now) {
      if (!P || !W) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, W, H);
      over.style.visibility = unborn ? "hidden" : "";
      if (unborn) return;
      if (!PLAIN.matches) g.globalCompositeOperation = "lighter";
      g.lineCap = "round"; g.lineJoin = "round";
      const zoom = clamp((cam.s - 1) / 1.2, 0, 1), grow = Math.sqrt(cam.s) * big, on_ = focus || (chosen && byId[chosen].courseId) || (near && byId[near].courseId);
      soft = clamp((kind === "tall" ? 0.5 : 1) * big * cam.s ** 0.6, 0.5, 1.5);
      const rest = 1 + 1.5 * (big - 1);
      const age = birth ? now - birth : 1e9, rank = birth ? (state.order || []) : [];
      const grown = (id) => { const K = book[id].K; if (!birth) return K; const n = Math.max(0, rank.indexOf(id)); return K * ease((age - 840 / courses.length * n) / 760); };
      const hope = (id) => { if (!birth || !dream) return 0; const n = Math.max(0, rank.indexOf(id)); return ease((age - 100 - 840 / courses.length * n) / 620) * (1 - ease((age - 1700 - 420 / courses.length * n) / 1000)); };
      const shade = (id) => (found ? (found.courses.has(id) ? 1 : 0.28) : pathIds && !pathIds.includes(id) ? 0.3 : on_ && zoom > 0 && id !== on_ ? 1 - zoom : 1);
      const lately = (key) => { const at = fresh ? fresh.seen.get(key) : undefined; return at === undefined ? 1 : at === null ? -1 : at === Infinity ? 1.7 : 1 + 1.6 * Math.exp((at - now) / 520); };

      const web = clamp((age - 700) / 700, 0, 1);
      if (web > 0) for (const e of LINKS) {
        const a = byId[e.from].courseId, b = byId[e.to].courseId, hot = on_ && (a === on_ || b === on_);
        const k = (hot ? 0.34 - 0.12 * zoom : pathIds || found ? 0 : kind === "tall" ? 0 : 0.032 * rest) * Math.min(1, shade(a) + (hot ? 1 : 0), shade(b) + (hot ? 1 : 0)) * web;
        if (k < 0.004) continue;
        const list = bow(starAt(e.from), starAt(e.to), 0.1, focus && hot ? 60 : 20);
        g.lineWidth = (hot ? 1 : 0.75) * big; g.strokeStyle = css(tone.white[0], k * (hot ? 1 - zoom : 1));
        if (!hot || zoom < 0.99) { trace(list); g.stroke(); }
        if (!hot || zoom < 0.01) continue;
        const own = (b === on_ ? list.slice().reverse() : list).map(X), [x0, y0] = own[0];
        g.lineCap = "butt";
        for (let i = 1; i < own.length; i++) { const d = Math.hypot(own[i - 1][0] - x0, own[i - 1][1] - y0) / (STUB * big); if (d >= 1) break; g.beginPath(); g.moveTo(...own[i - 1]); g.lineTo(...own[i]); g.strokeStyle = css(tone.white[0], 0.34 * zoom * (1 - d) ** 1.4); g.stroke(); }
        g.lineCap = "round";
      }

      if (route) {
        const { line, strands } = route, p = run && run.path ? ease((now - run.at) / run.dur) : 1, end = Math.max(2, Math.ceil(line.length * p));
        const open = (id) => light.lessons[id].some((l) => !l.done), here = strands.length ? (strands.find((s) => open(s.id)) || strands.at(-1)) : null;
        let from = 0;
        for (const s of [...strands, { from: line.length, to: line.length }]) {
          if (from < end) beam(line.slice(from, Math.min(end, s.from)), 0.9 * big, 0.5, 0.62, "ice");
          for (let i = s.from; i < Math.min(end, s.to); i += 6) {
            const f = (i - s.from) / Math.max(1, s.to - s.from), part = line.slice(i === s.from ? i - 1 : i, Math.min(end, s.to, i + 6) + 1);
            if (part.length < 2) continue;
            g.lineCap = "butt"; trace(part); g.lineWidth = 0.75 * big; g.strokeStyle = css(tone.ice[0], 0.15 + (s === here ? 0.6 * (1 - ease(f)) : 0)); g.stroke(); g.lineCap = "round";
          }
          from = s.to;
        }
        if (p < 1) traveller(line[end - 1]);
      }

      for (const c of courses) {
        const q = P[c.id], sh = shade(c.id), lit = light.lessons[c.id], hot = on_ === c.id ? 1.6 : 1, up = grown(c.id), list = ofCourse[c.id], thin = clamp(q.step * cam.s / (30 * big), 0.4, 1) ** 0.6;
        const wish = hope(c.id);
        if (wish > 0.01) beam(q.segs.slice(0, Math.max(1, Math.ceil(up))).flatMap((s, k) => (k ? s.slice(1) : s)), Math.sqrt(grow), 0.5 + 0.4 * thin, wish, "white");
        for (let k = 0; k < q.segs.length; k++) {
          const born = clamp(up - k, 0, 1);
          if (!born) continue;
          const own = lit.filter((l) => l.skill === k + 1), road = q.roads[k], done = own.map((l) => l.done && lately(c.id + ":" + l.index) > 0), to = light.stars[list[k]];
          trace(q.segs[k]);
          g.lineWidth = 0.8 * big; g.strokeStyle = css(tone.white[0], (PLAIN.matches ? 0.5 : 0.14 * rest) * hot * sh * born); g.stroke();
          const strength = 0.24 + 0.76 * (lately(to.id) < 0 ? (fresh.was.get(to.id) || 0) : to.level) / 5;
          for (const [a, b] of runsOf(done, road)) if (b - a > 0.5) beam(cut(q.segs[k], road.cum, a, b), Math.sqrt(grow), strength * (0.5 + 0.5 * thin), sh * born, "white");
          own.forEach((l, j) => {
            const plan = state.plan && state.plan.courseId === c.id && state.plan.lessons.includes(l.index), v = done[j] ? lately(c.id + ":" + l.index) : 0;
            const seen = Math.max(zoom, v > 1 ? v - 1 : 0, plan && !done[j] ? 0.85 : 0);
            if (seen < 0.02) return;
            const [x, y] = X(road.points[j]);
            if (done[j]) { lamp(x, y, (9 + 9 * (v - 1)) * grow, 0.8 * Math.min(1, seen) * sh * born, "white"); dot(x, y, 0.9 * grow, tone.white[1], Math.min(1, seen) * sh * born); }
            else dot(x, y, 0.8 * grow, tone.white[0], (plan ? 0.85 : 0.34) * Math.min(1, seen) * sh * born);
          });
        }
        q.stars.forEach((p, i) => {
          const born = clamp((up - i - 0.7) / 0.3, 0, 1);
          if (!born) return;
          const id = list[i], s = light.stars[id], [x, y] = X(p), hit = found && found.skills.has(id), pick = id === chosen || id === near, v = lately(id);
          const sight = (hit ? 1 : sh) * born, which = s.due ? "amber" : "white", lv = v < 0 ? (fresh.was.get(id) || 0) : s.level, bright = lv > 0 || (s.due && v > 0);
          if (q.stems) { trace([q.feet[i], p]); g.lineWidth = 0.75 * big; g.strokeStyle = css(tone.white[0], Math.max((bright ? 0.36 : 0.12 * rest) * hot * sh, 0.4 * wish) * born); g.stroke(); }
          if (wish > 0.01) { lamp(x, y, 40 * soft * thin, 0.9 * wish * born, "white"); dot(x, y, 1.4 * grow, tone.white[1], wish * born); }
          if (bright) {
            const k = Math.max(0.2, lv / 5), more = Math.max(1, v);
            lamp(x, y, (17 + 31 * k) * soft * thin * more ** 0.6, (0.5 + 0.5 * k) * sight, which);
            dot(x, y, (PLAIN.matches ? 2 + 2 * k : 0.85 + 0.75 * k) * grow, tone[which][1], (PLAIN.matches ? 1 : 0.75 + 0.25 * k) * sight);
            if (PLAIN.matches && s.due) { g.beginPath(); g.arc(x, y, 7 * grow, 0, TAU); g.lineWidth = 1.5; g.strokeStyle = css(tone[which][1], sight); g.stroke(); }
          } else {
            dot(x, y, 1.15 * grow, tone.white[0], (s.done || PLAIN.matches ? 0.8 : 0.44) * Math.min(1, hot) * sight);
          }
          if (hit || pick) { lamp(x, y, 42 * Math.max(0.7, soft), 0.6, "white"); g.beginPath(); g.arc(x, y, 8 * grow, 0, TAU); g.lineWidth = 1; g.strokeStyle = css(tone.white[1], 0.8); g.stroke(); }
        });
      }

      if (run && run.walk) {
        const p = ease((now - run.at - run.wait) / run.dur);
        if (now > run.at + run.wait && p < 1) traveller(on(run.walk, p * run.walk.far));
      }
      place(zoom, shade, age);
    }

    function room() {
      const shown = [], next = state.next && byId[state.next] && byId[state.next].courseId, first = [next, ...(pathIds || []), ...courses.map((c) => c.id).filter((id) => ofCourse[id].some((k) => light.stars[k].lit || light.stars[k].done)), ...courses.map((c) => c.id)];
      mute = new Set();
      for (const id of new Set(first.filter((id) => id && P[id]))) { const t = tagOf(id); if (t[0] < 0 || t[2] > W || shown.some((o) => t[0] < o[2] - 4 && t[2] > o[0] + 4 && t[1] < o[3] && t[3] > o[1])) mute.add(id); else shown.push(t); }
    }

    function place(zoom, shade, age) {
      for (const c of courses) {
        const q = P[c.id], el = names[c.id], own = ofCourse[c.id].some((id) => light.stars[id].lit || light.stars[id].done), [x, y] = X([q.cx, q.cy + q.h / 2, q.near]);
        const n = Math.max(0, (state.order || []).indexOf(c.id)), seen = clamp((age - 420 - 840 / courses.length * n) / 400, 0, 1);
        el.style.transform = "translate(" + Math.round(x - (long[c.id] || 60) / 2) + "px," + Math.round(y + (kind === "tall" ? 9 : 15)) + "px)";
        el.style.opacity = mute.has(c.id) && !(near && byId[near].courseId === c.id) ? "0" : String((1 - zoom) * Math.max(0.35, shade(c.id)) * seen);
        el.style.color = own ? "var(--label-1)" : "var(--label-3)";
      }
      const next = state.next && byId[state.next] ? starAt(state.next) : null;
      breath.hidden = !next || age < (dream ? 2300 : 900) || !!(run && run.walk) || (chosen && chosen !== state.next && zoom > 0.2);
      if (next) { const [x, y] = X(next); breath.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; }
      if (!tip.hidden && near) { const [x, y] = X(starAt(near)); tip.style.transform = "translate(" + clamp(x, 90, W - 90).toFixed(1) + "px," + (y - 16).toFixed(1) + "px) translate(-50%,-100%)"; }
    }

    function loop(now) {
      frame = 0;
      if (ended) return;
      let more = false;
      if (fly) {
        const p = ease((now - fly.at) / fly.dur);
        cam = { x: mix(fly.a.x, fly.b.x, p), y: mix(fly.a.y, fly.b.y, p), s: Math.exp(mix(Math.log(fly.a.s), Math.log(fly.b.s), p)) };
        const w = mix(fly.a.x + W / 2 / fly.a.s, fly.b.x + W / 2 / fly.b.s, p), h = mix(fly.a.y + H / 2 / fly.a.s, fly.b.y + H / 2 / fly.b.s, p);
        cam.x = w - W / 2 / cam.s; cam.y = h - H / 2 / cam.s;
        if (p >= 1) { cam = fly.b; fly = null; settle(); } else more = true;
      }
      if (birth) { if (now - birth > (dream ? 3300 : 1900)) birth = null; else more = true; }
      if (run) {
        if (run.walk && fresh) {
          const d = ease((now - run.at - run.wait) / run.dur) * run.walk.far;
          if (now > run.at + run.wait) for (const m of run.walk.marks) if (fresh.seen.get(m.key) === null && m.at <= d + 0.5) fresh.seen.set(m.key, now);
        }
        if (now - run.at > run.wait + run.dur) { const then = run.then; run = null; if (then) then(now); } else more = true;
      }
      if (fresh && fresh.until) { if (now > fresh.until) fresh = null; else more = true; }
      const dx = tilt[0] - lean[0], dy = tilt[1] - lean[1];
      if (Math.abs(dx) + Math.abs(dy) > 0.05) { lean = [lean[0] + dx * 0.12, lean[1] + dy * 0.12]; more = true; } else lean = tilt.slice();
      draw(now);
      if (more) wake();
    }
    const wake = () => { if (!frame && !ended && !document.hidden) frame = requestAnimationFrame(loop); };

    function size() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      const now = options.kind ? options.kind(w, h) : w / h > 1.15 ? "wide" : "tall";
      W = w; H = h; kind = now;
      dpr = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(6e6 / (W * H)));
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const box = options.box ? options.box(W, H) : { x: 0, y: 0, w: W, h: H };
      P = placed(book, box.w, box.h, kind, box, options.keep ? options.keep(W, H) : null);
      laid = shape();
      route = lay();
      room();
      big = clamp(P.f, 1, 2) ** 0.55;
      host.dataset.sky = kind;
      fly = null;
      cam = focus ? viewOf(focus) : { x: 0, y: 0, s: 1 };
      settle();
      draw(performance.now());
      if (options.sized) options.sized(W, H, kind);
    }

    const viewOf = (courseId) => closeOf(P[courseId], free(), kind === "tall");

    function go(courseId, instant) {
      if (!P) return;
      focus = courseId || null;
      hands();
      tilt = [0, 0];
      tags.replaceChildren();
      said.hidden = true;
      host.dataset.near = focus ? "1" : "0";
      const b = focus ? viewOf(focus) : { x: 0, y: 0, s: 1 };
      if (instant || REDUCED.matches) { cam = b; fly = null; settle(); draw(performance.now()); return; }
      fly = { a: cam, b, at: performance.now(), dur: 720 };
      wake();
    }

    function settle() {
      ends = [];
      tags.replaceChildren();
      said.hidden = true;
      doorways();
      if (options.settled) options.settled(focus);
      if (!focus) return;
      label();
    }

    function label() {
      const q = P[focus], list = ofCourse[focus], stars = q.stars.map(X), own = q.segs.flatMap((seg) => finely(seg.map(X))), f = free(), taken = [], leaving = LINKS.filter((e) => byId[e.from].courseId === focus || byId[e.to].courseId === focus).map((e) => { const line = bow(starAt(e.from), starAt(e.to), 0.1, 60); return { other: byId[e.from].courseId === focus ? e.to : e.from, line: (byId[e.to].courseId === focus ? line.reverse() : line).map(X) }; });
      const low = Math.max(...own.map((r) => r[1]), ...stars.map((r) => r[1])), links = leaving.flatMap(({ line }) => { const n = line.findIndex((p) => Math.hypot(p[0] - line[0][0], p[1] - line[0][1]) > 0.7 * STUB * big); return finely(line.slice(0, n < 0 ? line.length : n)); });
      said.textContent = book[focus].said;
      said.hidden = !book[focus].said;
      const sw = said.offsetWidth, sx = clamp(f.x + f.w / 2 - sw / 2, 8, Math.max(8, W - sw - 8)), sy = clamp(low + (kind === "tall" ? 44 : 48), f.y + f.h * 0.6, f.y + f.h - 20);
      said.style.transform = "translate(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px)";
      taken.push({ x: sx - 6, y: sy - 4, w: sw + 12, h: 26 });
      const ctx = g, kept = getComputedStyle(tags), em = parseFloat(kept.fontSize) || 13; ctx.save(); ctx.font = kept.font || "13px sans-serif";
      const wide = (words) => Math.ceil(ctx.measureText(words).width) + 2, titles = list.map((id) => byId[id].title), folds = titles.map((title) => (wide(title) > 7 * em ? foldOf(title, wide) : null));
      const words = titles.map((title, i) => ({ gap: list[i] === chosen ? 9 + 8 * Math.sqrt(cam.s) * big : 2 + em, forms: [{ w: wide(title), h: Math.ceil(em * 1.4) }, ...(folds[i] ? [{ w: folds[i].w, h: Math.ceil(em * 2.5), fold: true }] : [])].map((form) => (list[i] === chosen ? { ...form, w: Math.ceil(form.w * 1.04) } : form)) }));
      namesOf({ stars, own, links, words, frame: { x: f.x - 8, y: 6, w: f.w + 16, h: H - 12 }, taken, first: list.indexOf(chosen) }).forEach((r, i) => {
        if (!r) return;
        taken.push({ x: r.x - 5, y: r.y - 3, w: r.w + 10, h: r.h + 6 });
        const id = list[i], el = document.createElement("span"), s = light.stars[id];
        el.className = "sky-g-i";
        el.style.cssText = LOOK.tag + (r.fold ? ";white-space:pre;line-height:1.25;width:" + r.w + "px;text-align:" + r.side : "");
        el.textContent = r.fold ? folds[i].two.join("\n") : titles[i];
        el.style.transform = "translate(" + r.x.toFixed(1) + "px," + r.y.toFixed(1) + "px)";
        el.style.color = s.due ? "var(--warn)" : s.lit || id === chosen ? "var(--label-1)" : "var(--label-2)";
        if (id === chosen) el.style.fontWeight = "500";
        tags.append(el);
        if (!REDUCED.matches && el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
      });
      const hits = (r) => taken.some((t) => r.x < t.x + t.w && r.x + r.w > t.x && r.y < t.y + t.h && r.y + r.h > t.y), on = (list, r, dx, dy) => list.filter(([x, y]) => x > r.x - dx && x < r.x + r.w + dx && y > r.y - dy && y < r.y + r.h + dy).length, over = (r) => on(links, r, 5, 3) + 99 * (on(own, r, 4, 1) + on(stars, r, 9, 7));
      ends = [];
      for (const { other, line } of leaving) {
        const name = book[byId[other].courseId].name, w = wide(name), h = Math.ceil(em * 1.4);
        const r = [1, 0.85, 1.15, 1.3].flatMap((far) => {
          let i = 1;
          while (i < line.length - 1 && Math.hypot(line[i][0] - line[0][0], line[i][1] - line[0][1]) < STUB * big * far + h / 2) i++;
          const [x, y] = line[i];
          return [0.5, 1, 0].map((k) => { const spot = { x: x - w * k, y: y - h / 2, w, h }; return { ...spot, on: over(spot) + (k === 0.5 ? 0 : 0.5), cut: spot.x < 6 || spot.x + w > W - 6 || spot.y < 60 || spot.y + h > f.y + f.h || (kind !== "tall" && spot.x < f.x - 30) || hits(spot) }; });
        }).filter((spot) => !spot.cut && spot.on < 5).sort((a, b) => a.on - b.on)[0];
        if (!r) continue;
        taken.push({ x: r.x - 5, y: r.y - 3, w: w + 10, h: h + 6 });
        ends.push({ x: r.x + w / 2, y: r.y + h / 2, id: other });
        const el = document.createElement("span");
        el.className = "sky-g-e";
        el.style.cssText = LOOK.tag + ";color:var(--label-3)";
        el.textContent = name;
        el.style.transform = "translate(" + r.x.toFixed(1) + "px," + r.y.toFixed(1) + "px)";
        tags.append(el);
      }
      ctx.restore();
    }

    function nearest(x, y, reach) {
      let best = null, d = reach;
      for (const s of skills) {
        if (focus && s.courseId !== focus) continue;
        const [a, b] = X(starAt(s.id)), q = Math.hypot(a - x, b - y);
        if (q < d) { d = q; best = s.id; }
      }
      return best;
    }
    function courseAt(x, y) {
      for (const c of courses) { const q = P[c.id], [a, b] = X([q.cx, q.cy]), pad = 16; if (Math.abs(x - a) < q.w * cam.s / 2 + pad && Math.abs(y - b) < q.h * cam.s / 2 + pad + 8) return c.id; }
      return null;
    }

    function hover(id) {
      if (near === id) { if (!id) host.style.cursor = ""; return; }
      near = id;
      tip.hidden = !id || !!focus;
      if (id && !focus) tip.textContent = byId[id].title;
      host.style.cursor = id ? "pointer" : "";
      draw(performance.now());
    }

    const point = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const moved = (e) => {
      if (e.pointerType !== "mouse" || fly) return;
      const [x, y] = point(e);
      if (focus && ends.some((q) => Math.hypot(q.x - x, q.y - y) < 32)) { hover(null); host.style.cursor = "pointer"; return; }
      if (!focus && !REDUCED.matches) { tilt = [(0.5 - x / W) * 22, (0.5 - y / H) * 14]; wake(); }
      hover(nearest(x, y, focus ? 60 : 30));
    };
    const left = () => { hover(null); if (!REDUCED.matches) { tilt = [0, 0]; wake(); } };
    const pressed = (e) => {
      const [x, y] = point(e);
      const end = focus && ends.find((e) => Math.hypot(e.x - x, e.y - y) < 32);
      let id = end ? end.id : nearest(x, y, focus ? 64 : 36);
      if (!id && !focus) { const c = courseAt(x, y); if (c) id = nearest(x, y, 1e4) && ofCourse[c].reduce((a, b) => (Math.hypot(X(starAt(a))[0] - x, X(starAt(a))[1] - y) <= Math.hypot(X(starAt(b))[0] - x, X(starAt(b))[1] - y) ? a : b)); }
      if (options.pick) options.pick(id);
    };
    let grip = null;
    const turn = (step) => {
      const order = (state.order || courses.map((c) => c.id)).filter((id) => ofCourse[id] && ofCourse[id].length), id = order[(order.indexOf(focus) + step + order.length) % order.length];
      options.pick(ofCourse[id].find((s) => !light.stars[s].lit) || ofCourse[id][0]);
    };
    const landed = (e) => { grip = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, side: 0, done: false } : null; };
    const pulled = (e) => {
      if (!grip || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - grip.x, dy = e.touches[0].clientY - grip.y;
      if (!grip.side && Math.hypot(dx, dy) > 8) grip.side = Math.abs(dx) > 1.4 * Math.abs(dy) ? 1 : -1;
      if (grip.side < 1) return;
      e.preventDefault();
      if (focus && !grip.done && Math.abs(dx) > 44) { grip.done = true; turn(dx < 0 ? 1 : -1); }
    };
    const hands = () => { canvas.removeEventListener("touchmove", pulled); if (options.pick && focus) canvas.addEventListener("touchmove", pulled, { passive: false }); };
    if (options.pick) {
      canvas.addEventListener("touchstart", landed, { passive: true });
      canvas.addEventListener("pointermove", moved);
      canvas.addEventListener("pointerleave", left);
      canvas.addEventListener("click", pressed);
    }

    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(() => size()) : null;
    if (watch) watch.observe(host); else addEventListener("resize", size);
    const shown = () => { if (!document.hidden && (fly || run || birth || (fresh && fresh.until))) wake(); };
    document.addEventListener("visibilitychange", shown);
    size();
    if (document.fonts && document.fonts.status === "loading") document.fonts.ready.then(() => { if (ended || !P) return; room(); if (focus && !fly) settle(); wake(); });

    const handle = Object.freeze({
      element: host,
      update(next) {
        state = next || {};
        light = lightOf(book, state);
        for (const s of skills) if (doors[s.id]) doors[s.id].setAttribute("aria-label", options.say(s, light.stars[s.id]));
        if (!held && doors[state.next || skills[0].id]) hold(state.next || skills[0].id);
        if (P) { room(); draw(performance.now()); }
        if (focus) { tags.replaceChildren(); label(); }
        return light;
      },
      arrive(news, calm) {
        if (!P) return;
        const lessons = new Set((news && news.lessons) || []), stars = new Map((news && news.stars) || []), first = !asked, some = lessons.size + stars.size > 0;
        asked = true;
        unborn = false;
        if (REDUCED.matches || document.hidden) {
          if (some) fresh = { seen: new Map([...lessons, ...stars.keys()].map((key) => [key, Infinity])), was: stars, until: 0 };
          draw(performance.now());
          return;
        }
        const now = performance.now();
        if (first && !calm) { birth = now; dream = !Object.values(light.stars).some((s) => s.lit || s.done); }
        fresh = some ? { seen: new Map([...lessons, ...stars.keys()].map((key) => [key, null])), was: stars, until: 0 } : null;
        const walk = some ? walkOf({ lessons, stars }) : null;
        if (walk) run = { at: now, wait: birth ? 1000 : 260, dur: clamp(700 + walk.far * 1.7, 1100, 3000), walk, then: (at) => { if (fresh) { for (const [key, t] of fresh.seen) if (t === null) fresh.seen.set(key, at); fresh.until = at + 2200; } } };
        else fresh = null;
        if (!birth && !run) draw(now);
        wake();
      },
      path(ids, instant) {
        pathIds = ids && ids.length ? ids.slice() : null;
        for (const c of courses) { const at = pathIds ? pathIds.indexOf(c.id) : -1; names[c.id].textContent = (at < 0 ? "" : at + 1 + "  ") + book[c.id].name; names[c.id].style.whiteSpace = "pre"; }
        route = lay();
        if (P) room();
        if (pathIds && !instant && !REDUCED.matches && P) { birth = null; run = { at: performance.now(), wait: 0, dur: 1400 + 130 * pathIds.length, path: true }; wake(); }
        else if (P) draw(performance.now());
      },
      choose(id, instant) {
        if (chosen && doors[chosen]) doors[chosen].removeAttribute("aria-current");
        chosen = id && byId[id] ? id : null;
        near = null; tip.hidden = true;
        if (chosen) { hold(chosen); if (doors[chosen]) doors[chosen].setAttribute("aria-current", "true"); }
        if (chosen && focus !== byId[chosen].courseId) go(byId[chosen].courseId, instant);
        else if (!chosen && focus) go(null, instant);
        else { if (focus) { tags.replaceChildren(); label(); } draw(performance.now()); }
      },
      find(list) {
        found = list ? { skills: new Set(list), courses: new Set(list.map((id) => byId[id].courseId)) } : null;
        if (P) draw(performance.now());
      },
      at: (id) => (P ? X(starAt(id)) : null),
      light: () => light,
      focus: () => focus,
      busy: () => !!(fly || run || birth || (fresh && fresh.until)),
      size,
      fit() { if (P && !focus && shape() !== laid) size(); },
      end() { ended = true; if (watch) watch.disconnect(); document.removeEventListener("visibilitychange", shown); canvas.remove(); over.remove(); handles.delete(host); },
    });
    handles.set(host, handle);
    return handle;
  }

  let kept = null;
  const shelf = () => { if (!kept && window.TOPIC_META && window.SKILL_CATALOG) kept = bookOf(window.TOPIC_META, window.SKILL_CATALOG); return kept || {}; };

  function still(host, courseId) {
    const fig = figureOf(courseId, (shelf()[courseId] || { K: SPAN }).K);
    const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
    let tone = null, glow = null;
    canvas.className = "sky-still";
    canvas.style.cssText = LOOK.cv;
    host.prepend(canvas);
    const paint = () => {
      const W = host.clientWidth, H = host.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      if (!W || !H) return;
      if (!tone) { tone = inks(host); glow = glowOf(tone.white[0]); }
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      if (!PLAIN.matches) g.globalCompositeOperation = "lighter";
      const w = Math.min(W * 0.72, H * 0.6 * fig.ar), at = ([x, y]) => [W / 2 + x * w, H / 2 + y * w], css = (c, a) => "rgba(" + c.join(",") + "," + a + ")", soft = clamp(w / 230, 0.45, 1.4), R = 34 * soft;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      fig.segs.flat().forEach((p, i) => { const [x, y] = at(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      if (!PLAIN.matches) for (const [m, a] of HALO) { g.lineWidth = Math.max(1, m * soft); g.strokeStyle = css(tone.white[0], a * 0.7); g.stroke(); }
      g.lineWidth = 1.2; g.strokeStyle = css(tone.white[1], 0.86); g.stroke();
      if (fig.stems) fig.stars.forEach((p, i) => { g.beginPath(); g.moveTo(...at(p)); g.lineTo(...at(fig.feet[i])); g.lineWidth = 0.9; g.strokeStyle = css(tone.white[0], 0.4); g.stroke(); });
      for (const p of fig.stars) { const [x, y] = at(p); if (!PLAIN.matches) { g.globalAlpha = 0.8; g.drawImage(glow, x - R, y - R, 2 * R, 2 * R); g.globalAlpha = 1; } g.fillStyle = css(tone.white[1], 1); g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); }
    };
    paint();
    if (typeof ResizeObserver === "function") new ResizeObserver(paint).observe(host);
    return canvas;
  }

  window.Lab = Object.assign(window.Lab || {}, { sky: Object.assign(sky, API, { still, book: shelf, mark: (id, done, w, h) => (shelf()[id] ? mark(shelf()[id], done, w, h) : null), of: (host) => handles.get(host) || null }) });
})();
