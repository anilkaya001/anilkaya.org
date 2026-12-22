(() => {
  "use strict";

  const N = 7, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };
  const mix = (a, b, p) => a + (b - a) * p;

  const LESSONS = Object.freeze({
    ols: "12121343456565677777",
    iv2sls: "1212123434343456565656777777777",
    did: "12121234343435656565677777777",
    var: "121212134343435656565677777777",
    panel: "121212343434565656565777777777",
    logit: "12121213434343456565656577777777",
    gmm: "121212123434343456565656577777777",
    foundations: "11112222223333335544445546666776",
    mle: "11112222223333334455554456666776",
    forecast: "11112222223333334444445546666776",
    coint: "11112233332244445555556656666776",
    financial: "11116622223333332244445546666776",
  });

  const MINUTES = Object.freeze({
    ols: "6a8536a556a85556a535",
    iv2sls: "66a85566a8553566a8554366a8a5555",
    did: "66a85466a855366a8553566a85555",
    var: "66a85556aa85546aa855536a8a5535",
    panel: "66a5546a68546aa8554336aa685553",
    logit: "66a855366a8553466a85555566a85553",
    gmm: "66a8554566aa855466aa8553566a85553",
    foundations: "76ac8776ac8776ac8776ac87676ac876",
    mle: "76ac8776ac8776ac8776ac87676ac876",
    forecast: "76ac8776ac8776ac8776ac87676ac876",
    coint: "76ac8776ac8776ac8776ac87676ac876",
    financial: "76ac8776ac8776ac8776ac87676ac876",
  });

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

  const LINE = leastSquares(OBS), RETURNS = [0, ...garch(SHOCKS)];
  const GROUPS = [[0, 0.36], [1, 0.02], [1.35, 0.62], [2.35, 0.28], [2.7, 0.88], [3.7, 0.54], [4.05, 1.14], [5.05, 0.8]];
  const SLANT = 0.16;
  const LETTER = [[0, 1], [0.5, 1], [1, 1], [0.67, 0.67], [0.33, 0.33], [0, 0], [0.5, 0], [1, 0]].map(([x, y]) => [x + SLANT * y, y]);
  const PAST = [[0, 0.1], [0.85, 0.34], [1.7, -0.3], [2.55, 0]], ORIGIN = 2.55, HORIZON = 6.4, NEAR = 3.75, SPREAD = 0.8;

  const straight = (points) => (u) => {
    const i = Math.min(points.length - 2, Math.floor(u)), f = u - i;
    return [mix(points[i][0], points[i + 1][0], f), mix(points[i][1], points[i + 1][1], f)];
  };

  const strand = (t, side) => [t, 0.2 * t + 0.1 * Math.sin(1.7 * t) + side * 0.34 * Math.cos(Math.PI * t * 0.94)];

  const SHAPES = Object.freeze({
    foundations: { name: "bell", ar: 1.72, at: (u) => { const z = (u - 4) * 0.75; return [z, Math.exp(-z * z / 2) / Math.sqrt(TAU)]; } },
    ols: { name: "line", ar: 1.5, poly: true, at: (u) => [u, LINE[0] + LINE[1] * u], star: (k) => [k, OBS[k - 1]] },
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
  });
  const COURSES = Object.freeze(Object.keys(SHAPES));

  function shapeOf(id) {
    const s = SHAPES[id], raw = [], stars = [];
    const steps = s.poly ? 2 : 28;
    for (let seg = 0; seg < N; seg++) {
      const list = [];
      for (let i = 0; i <= steps; i++) list.push(s.at(seg + i / steps));
      raw.push(list);
    }
    for (let k = 1; k <= N; k++) stars.push(s.star ? s.star(k) : s.at(k));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of [...raw.flat(), ...stars]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const put = ([x, y]) => [(x - x0) / (x1 - x0) - 0.5, (0.5 - (y - y0) / (y1 - y0)) / s.ar];
    return { id, name: s.name, ar: s.ar, segs: raw.map((list) => list.map(put)), stars: stars.map(put), feet: Array.from({ length: N }, (_, k) => put(s.at(k + 1))), stems: !!s.star };
  }
  const FIGURES = Object.freeze(Object.fromEntries(COURSES.map((id) => [id, shapeOf(id)])));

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
    ols: "The line is the least-squares fit of these seven stars.",
    iv2sls: "Z, the name every textbook gives an instrument.",
    did: "An event study: three quiet leads, then the effect.",
    var: "One shock, and how it fades.",
    panel: "Every pair falls while the whole climbs.",
    logit: "The logistic curve, from never to always.",
    gmm: "A criterion and its lowest point.",
    mle: "A log-likelihood and its summit.",
    forecast: "The past, then an interval that widens with time.",
    coint: "Two series that never part for long.",
    financial: "Calm days, then wild ones: a GARCH path.",
  });
  const NAMES = Object.freeze({ foundations: "Foundations", ols: "OLS", iv2sls: "IV", did: "DiD", var: "VAR", panel: "Panel", logit: "Logit", gmm: "GMM", mle: "Likelihood", forecast: "Forecasting", coint: "Cointegration", financial: "Financial" });

  const DEPTH = Object.freeze({ foundations: 0, ols: 0, iv2sls: 1, did: 1, var: 1, panel: 1, logit: 1, mle: 1, forecast: 1, gmm: 2, coint: 2, financial: 3 });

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

  function mark(id, done, w, h) {
    const fig = FIGURES[id], k = Math.min(w, h * fig.ar), at = ([x, y]) => [w - k / 2 + x * k, h / 2 + y * k], held = new Set(done || []);
    const say = (list) => "M" + list.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L"), map = Array.from(LESSONS[id], Number), lit = [];
    fig.segs.forEach((seg, i) => {
      const list = seg.map(at), own = map.flatMap((d, index) => (d === i + 1 ? [held.has(index)] : [])), road = along(list, own.length);
      for (const [a, b] of runsOf(own, road)) lit.push(say(cut(list, road.cum, a, b)));
    });
    return { base: say(fig.segs.flatMap((seg, i) => (i ? seg.slice(1) : seg)).map(at)) + (fig.stems ? fig.stars.map((p, i) => say([at(fig.feet[i]), at(p)])).join("") : ""), lit: lit.join("") };
  }

  function placed(W, H, kind, box = { x: 0, y: 0 }, keep = null) {
    const sky = SKIES[kind], fx = W / sky.base[0], fy = H / sky.base[1], f = Math.min(fx, fy), out = {}, wide = Math.min(fx / f, 1.24), high = Math.min(fy / f, 1.24);
    for (const id of COURSES) {
      const [x, y, w] = sky.at[id], fig = FIGURES[id], cx = x * W + box.x, near = 1 - DEPTH[id] / 4;
      let k = w * f, cy = y * H + box.y;
      const half = k * high / fig.ar / 2, over = keep && cx - k * wide / 2 < keep.right ? keep.bottom - (cy - half) : 0;
      if (over > 0) { const less = Math.max(0.55, 1 - over / (2 * half)); cy += half * (1 - less); k *= less; }
      const move = ([a, b]) => [cx + a * k * wide, cy + b * k * high, near];
      const segs = fig.segs.map((s) => s.map(move)), count = Array(N + 1).fill(0);
      for (const d of LESSONS[id]) count[Number(d)] += 1;
      out[id] = { id, cx, cy, w: k * wide, h: k * high / fig.ar, near, segs, roads: segs.map((s, i) => along(s, count[i + 1])), stars: fig.stars.map(move), feet: fig.feet.map(move), stems: fig.stems };
    }
    return Object.assign(out, { f });
  }

  function edges(courses, skills) {
    const order = {}, out = [];
    for (const s of skills) (order[s.courseId] = order[s.courseId] || []).push(s.id);
    for (const c of courses) {
      const list = order[c.id] || [];
      list.forEach((id, i) => { if (i) out.push({ from: list[i - 1], to: id, inside: true }); });
      for (const need of c.prerequisites || []) out.push({ from: order[need][order[need].length - 1], to: list[0], inside: false });
    }
    return out;
  }

  function lightOf(courses, skills, state) {
    const mastery = state.mastery || {}, progress = state.progress || {}, today = state.today || "", stars = {}, lessons = {};
    for (const c of courses) {
      const map = LESSONS[c.id] || "", done = new Set((progress[c.id] && progress[c.id].done) || []);
      lessons[c.id] = Array.from(map, (d, index) => ({ index, skill: Number(d), done: done.has(index) }));
    }
    for (const s of skills) {
      const own = (lessons[s.courseId] || []).filter((l) => l.skill === s.order), m = mastery[s.id], level = m ? m.level : 0, tried = !!m;
      const done = own.filter((l) => l.done).length, due = tried && !!m.dueDay && m.dueDay <= today;
      stars[s.id] = { id: s.id, courseId: s.courseId, order: s.order, level, tried, due, done, of: own.length, lit: level > 0 };
    }
    return { stars, lessons };
  }

  const API = Object.freeze({ N, LESSONS, MINUTES, OBS, SHOCKS, COURSES, SHAPES, FIGURES, SKIES, NAMES, SAID, DEPTH, leastSquares, garch, shapeOf, placed, along, runsOf, cut, mark, edges, lightOf });
  if (typeof document === "undefined") { globalThis.__LabSkyTest = API; return; }

  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");

  function inks(el) {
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
    tip: "position:absolute;left:0;top:0;font:500 13px/18px var(--font-text);color:var(--label-1);white-space:nowrap;text-shadow:0 0 8px var(--lx-void),0 0 3px var(--lx-void)",
    tags: "font:400 13px/18px var(--font-text)",
    tag: "position:absolute;left:0;top:0;white-space:nowrap",
    said: "position:absolute;left:0;top:0;font:400 13px/18px var(--font-text);color:var(--label-3);white-space:nowrap",
    door: "position:absolute;left:-14px;top:-14px;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:none;pointer-events:none;outline-offset:0",
  });

  const handles = new WeakMap();

  function sky(host, options = {}) {
    const courses = window.TOPIC_META || [], skills = window.SKILL_CATALOG || [], byId = window.SKILL_BY_ID || {};
    const topic = Object.fromEntries(courses.map((c) => [c.id, c])), ofCourse = {};
    for (const s of skills) (ofCourse[s.courseId] = ofCourse[s.courseId] || []).push(s.id);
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
    let W = 0, H = 0, dpr = 1, kind = "wide", P = null, light = lightOf(courses, skills, {}), tone = null, glow = null;
    let cam = { x: 0, y: 0, s: 1 }, fly = null, frame = 0, near = null, chosen = null, focus = null, run = null, birth = null, fresh = null, ended = false, asked = false, unborn = !!options.wait, found = null;
    let lean = [0, 0], tilt = [0, 0], big = 1, soft = 1;
    let state = {}, pathIds = null, breath = null;
    let laid = "", route = null;
    const shape = () => JSON.stringify([options.box ? options.box(W, H) : 0, options.keep ? options.keep(W, H) : 0].map((o) => o && Object.values(o).map(Math.round)));
    const free = () => (options.free ? options.free(W, H) : { x: W * 0.06, y: H * 0.08, w: W * 0.88, h: H * 0.84 });

    const names = {};
    for (const c of courses) {
      const el = document.createElement("span");
      el.className = "sky-n";
      el.style.cssText = LOOK.name;
      el.textContent = NAMES[c.id] || c.shortTitle;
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
    lung.style.cssText = LOOK.lung;
    breath.append(lung);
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
      const s = byId[held], order = courses.map((c) => c.id), row = order.indexOf(s.courseId), own = ofCourse[s.courseId], i = s.order - 1;
      let to = null;
      if (e.key === "ArrowRight") to = own[i + 1] || ofCourse[order[(row + 1) % order.length]][0];
      else if (e.key === "ArrowLeft") to = own[i - 1] || ofCourse[order[(row + order.length - 1) % order.length]][N - 1];
      else if (e.key === "ArrowDown") to = ofCourse[order[(row + 1) % order.length]][i];
      else if (e.key === "ArrowUp") to = ofCourse[order[(row + order.length - 1) % order.length]][i];
      else if (e.key === "Home") to = own[0];
      else if (e.key === "End") to = own[N - 1];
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
    const starAt = (id) => { const s = byId[id]; return P[s.courseId].stars[s.order - 1]; };
    const css = (c, a) => "rgba(" + c.join(",") + "," + clamp(a, 0, 1).toFixed(3) + ")";

    function lamp(x, y, r, a, which) {
      if (a <= 0.003 || x < -r || y < -r || x > W + r || y > H + r) return;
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
      for (const [m, share] of HALO) { g.lineWidth = Math.max(w, m * soft); g.strokeStyle = css(tone[which][0], a * share * k); g.stroke(); }
      g.lineWidth = 1.2 * w; g.strokeStyle = css(tone[which][1], a * (0.5 + 0.5 * k)); g.stroke();
    }
    const tagOf = (id) => { const q = P[id], w = names[id].offsetWidth || 60, top = q.cy + q.h / 2 + (kind === "tall" ? 9 : 15); return [q.cx - w / 2 - 5, top - 3, q.cx + w / 2 + 5, top + 17]; };
    function lay() {
      if (!pathIds || !P) return null;
      const list = [], tags_ = courses.map((c) => tagOf(c.id)), rest = pathIds.filter((id) => P[id]).flatMap((id) => P[id].segs.flat());
      const crowd = (line) => line.slice(2, -2).reduce((n, [x, y]) => n + (tags_.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]) ? 4 : 0) + (rest.some((p) => Math.abs(p[0] - x) + Math.abs(p[1] - y) < 9) ? 1 : 0), 0);
      for (const id of pathIds) {
        const c = P[id];
        if (!c) continue;
        if (list.length) {
          const from = list[list.length - 1], ways = [0.12, -0.12, 0.24, -0.24, 0.36, -0.36].map((k) => bow(from, c.segs[0][0], k, 30)), cost = ways.map((line, i) => crowd(line) + i * 0.6 + (line.some(([x, y]) => x < 6 || x > W - 6 || y < 56 || y > H - 40) ? 9 : 0));
          list.push(...ways[cost.indexOf(Math.min(...cost))].slice(1, -1));
        }
        c.segs.forEach((s, k) => { for (let i = k ? 1 : 0; i < s.length; i++) list.push(s[i]); });
      }
      return list;
    }

    function walkOf(news) {
      const points = [], marks = [];
      let far = 0;
      const push = (p) => { if (points.length) { const q = points[points.length - 1]; far += Math.hypot(p[0] - q[0], p[1] - q[1]); } points.push(p); };
      const order = (state.order || courses.map((c) => c.id)).filter((id) => P[id]);
      for (const id of order) {
        const own = light.lessons[id], stars = ofCourse[id], hot = [];
        for (let k = 0; k < N; k++) if (news.stars.has(stars[k]) || own.some((l) => l.skill === k + 1 && news.lessons.has(id + ":" + l.index))) hot.push(k);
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
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round"; g.lineJoin = "round";
      const zoom = clamp((cam.s - 1) / 1.2, 0, 1), grow = Math.sqrt(cam.s) * big, on_ = focus || (chosen && byId[chosen].courseId) || (near && byId[near].courseId);
      soft = clamp((kind === "tall" ? 0.5 : 1) * big * cam.s ** 0.6, 0.5, 1.5);
      const age = birth ? now - birth : 1e9, rank = birth ? (state.order || []) : [];
      const grown = (id) => { if (!birth) return N; const n = Math.max(0, rank.indexOf(id)); return N * ease((age - 70 * n) / 760); };
      const shade = (id) => (found ? (found.courses.has(id) ? 1 : 0.28) : pathIds && !pathIds.includes(id) ? 0.3 : on_ && zoom > 0.1 && id !== on_ ? 1 - 0.92 * zoom : 1);
      const lately = (key) => { const at = fresh ? fresh.seen.get(key) : undefined; return at === undefined ? 1 : at === null ? -1 : at === Infinity ? 1.7 : 1 + 1.6 * Math.exp((at - now) / 520); };

      const web = clamp((age - 700) / 700, 0, 1);
      if (web > 0) for (const e of LINKS) {
        const a = byId[e.from].courseId, b = byId[e.to].courseId, hot = on_ && (a === on_ || b === on_);
        const k = (hot ? 0.34 - 0.12 * zoom : pathIds || found ? 0 : kind === "tall" ? 0 : 0.032) * Math.min(1, shade(a) + (hot ? 1 : 0), shade(b) + (hot ? 1 : 0)) * web;
        if (k < 0.004) continue;
        trace(bow(starAt(e.from), starAt(e.to), 0.1, 20));
        g.lineWidth = (hot ? 1 : 0.75) * big; g.strokeStyle = css(tone.white[0], k); g.stroke();
      }

      const line = route;
      if (line) {
        const p = run && run.path ? ease((now - run.at) / run.dur) : 1, part = line.slice(0, Math.max(2, Math.ceil(line.length * p)));
        beam(part, 0.9 * big, 0.5, 0.62, "ice");
        if (p < 1) traveller(part[part.length - 1]);
      }

      for (const c of courses) {
        const q = P[c.id], sh = shade(c.id), lit = light.lessons[c.id], hot = on_ === c.id ? 1.6 : 1, up = grown(c.id), list = ofCourse[c.id];
        for (let k = 0; k < N; k++) {
          const born = clamp(up - k, 0, 1);
          if (!born) continue;
          const own = lit.filter((l) => l.skill === k + 1), road = q.roads[k], done = own.map((l) => l.done && lately(c.id + ":" + l.index) > 0), to = light.stars[list[k]];
          trace(q.segs[k]);
          g.lineWidth = 0.8 * big; g.strokeStyle = css(tone.white[0], 0.14 * hot * sh * born); g.stroke();
          const strength = 0.24 + 0.76 * (lately(to.id) < 0 ? (fresh.was.get(to.id) || 0) : to.level) / 5;
          for (const [a, b] of runsOf(done, road)) if (b - a > 0.5) beam(cut(q.segs[k], road.cum, a, b), Math.sqrt(grow), strength, sh * born, "white");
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
          if (q.stems) { trace([q.feet[i], p]); g.lineWidth = 0.75 * big; g.strokeStyle = css(tone.white[0], (bright ? 0.36 : 0.12) * hot * sh * born); g.stroke(); }
          if (bright) {
            const k = Math.max(0.2, lv / 5), more = Math.max(1, v);
            lamp(x, y, (17 + 31 * k) * soft * more ** 0.6, (0.5 + 0.5 * k) * sight, which);
            dot(x, y, (0.85 + 0.75 * k) * grow, tone[which][1], (0.75 + 0.25 * k) * sight);
          } else {
            dot(x, y, 1.15 * grow, tone.white[0], (s.done ? 0.8 : 0.44) * Math.min(1, hot) * sight);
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

    function place(zoom, shade, age) {
      const small = kind === "tall" && P.f < 0.62;
      for (const c of courses) {
        const q = P[c.id], el = names[c.id], own = ofCourse[c.id].some((id) => light.stars[id].lit || light.stars[id].done), [x, y] = X([q.cx, q.cy + q.h / 2, q.near]);
        const n = Math.max(0, (state.order || []).indexOf(c.id)), seen = clamp((age - 420 - 70 * n) / 400, 0, 1);
        el.style.transform = "translate(" + x.toFixed(1) + "px," + (y + (kind === "tall" ? 9 : 15)).toFixed(1) + "px) translateX(-50%)";
        el.style.opacity = small ? "0" : String((1 - zoom) * Math.max(0.35, shade(c.id)) * seen);
        el.style.color = own ? "var(--label-1)" : "var(--label-3)";
      }
      const next = state.next && byId[state.next] ? starAt(state.next) : null;
      breath.hidden = !next || age < 900 || !!(run && run.walk) || (chosen && chosen !== state.next && zoom > 0.2);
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
      if (birth) { if (now - birth > 1900) birth = null; else more = true; }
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
      P = placed(box.w, box.h, kind, box, options.keep ? options.keep(W, H) : null);
      laid = shape();
      route = lay();
      big = clamp(P.f, 1, 2) ** 0.55;
      host.dataset.sky = kind;
      fly = null;
      cam = focus ? viewOf(focus) : { x: 0, y: 0, s: 1 };
      settle();
      draw(performance.now());
      if (options.sized) options.sized(W, H, kind);
    }

    function viewOf(courseId) {
      const q = P[courseId], f = free(), high = f.h - 40, s = Math.min(f.w / (q.w * 1.12), high / (q.h * 1.3), kind === "tall" ? 4 : 3.4);
      return { x: q.cx - (f.x + f.w / 2) / s, y: q.cy - (f.y + high / 2) / s, s };
    }

    function go(courseId, instant) {
      if (!P) return;
      focus = courseId || null;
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
      tags.replaceChildren();
      said.hidden = true;
      doorways();
      if (options.settled) options.settled(focus);
      if (!focus) return;
      label();
    }

    function label() {
      const q = P[focus], list = ofCourse[focus], stars = q.stars.map(X), road = q.segs.flatMap((seg) => { const at = seg.map(X); return at.slice(1).flatMap((b, i) => { const a = at[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)); return Array.from({ length: n }, (_, j) => [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]); }); }), f = free(), taken = [];
      said.textContent = SAID[focus] || "";
      said.hidden = false;
      const sw = said.offsetWidth, sx = clamp(f.x + f.w / 2 - sw / 2, 8, Math.max(8, W - sw - 8)), sy = clamp(Math.max(...road.map((r) => r[1]), ...stars.map((r) => r[1])) + (kind === "tall" ? 44 : 48), f.y + f.h * 0.6, f.y + f.h - 20);
      said.style.transform = "translate(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px)";
      taken.push({ x: sx - 6, y: sy - 4, w: sw + 12, h: 26 });
      const ctx = g; ctx.save(); ctx.font = getComputedStyle(tags).font || "13px sans-serif";
      const rank = list.map((id, i) => i).sort((a, b) => (list[b] === chosen) - (list[a] === chosen) || a - b);
      const hits = (r) => taken.some((t) => r.x < t.x + t.w && r.x + r.w > t.x && r.y < t.y + t.h && r.y + r.h > t.y);
      const cost = (r, me) => stars.reduce((n, [x, y], i) => n + (x > r.x - 9 && x < r.x + r.w + 9 && y > r.y - 7 && y < r.y + r.h + 7 ? (i === me ? 0 : 30) : 0), 0) + road.reduce((n, [x, y]) => n + (x > r.x - 5 && x < r.x + r.w + 5 && y > r.y - 3 && y < r.y + r.h + 3 ? 2 : 0), 0);
      for (const i of rank) {
        const id = list[i], [x, y] = stars[i], title = byId[id].title, w = Math.ceil(ctx.measureText(title).width) + 2, h = 18, gap = id === chosen ? 9 + 8 * Math.sqrt(cam.s) * big : 15;
        const spots = [[x + gap, y - h / 2], [x - gap - w, y - h / 2], [x - w / 2, y - gap - h], [x - w / 2, y + gap], ...[0.35, 0.7].flatMap((k) => [[x + gap, y - h / 2 - h * k], [x + gap, y - h / 2 + h * k], [x - gap - w, y - h / 2 - h * k], [x - gap - w, y - h / 2 + h * k], [x - w / 2 + w * k * 0.7, y - gap - h], [x - w / 2 - w * k * 0.7, y - gap - h], [x - w / 2 + w * k * 0.7, y + gap], [x - w / 2 - w * k * 0.7, y + gap]])];
        let best = null, low = Infinity;
        spots.forEach(([a, b], n) => {
          const r = { x: a, y: b, w, h };
          if (r.x < f.x - 8 || r.x + r.w > f.x + f.w + 8 || r.y < 6 || r.y + r.h > H - 6 || hits(r)) return;
          const c = cost(r, i) + n * 0.4;
          if (c < low) { low = c; best = r; }
        });
        if (!best || low > 24) continue;
        taken.push({ x: best.x - 5, y: best.y - 3, w: best.w + 10, h: best.h + 6 });
        const el = document.createElement("span"), s = light.stars[id];
        el.className = "sky-g-i";
        el.style.cssText = LOOK.tag;
        el.textContent = title;
        el.style.transform = "translate(" + best.x.toFixed(1) + "px," + best.y.toFixed(1) + "px)";
        el.style.color = s.due ? "var(--warn)" : s.lit || id === chosen ? "var(--label-1)" : "var(--label-2)";
        if (id === chosen) el.style.fontWeight = "500";
        tags.append(el);
        if (!REDUCED.matches && el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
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
      if (near === id) return;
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
      if (!focus && !REDUCED.matches) { tilt = [(0.5 - x / W) * 22, (0.5 - y / H) * 14]; wake(); }
      hover(nearest(x, y, focus ? 60 : 30));
    };
    const left = () => { hover(null); if (!REDUCED.matches) { tilt = [0, 0]; wake(); } };
    const pressed = (e) => {
      const [x, y] = point(e);
      let id = nearest(x, y, focus ? 64 : 36);
      if (!id && !focus) { const c = courseAt(x, y); if (c) id = nearest(x, y, 1e4) && ofCourse[c].reduce((a, b) => (Math.hypot(X(starAt(a))[0] - x, X(starAt(a))[1] - y) <= Math.hypot(X(starAt(b))[0] - x, X(starAt(b))[1] - y) ? a : b)); }
      if (options.pick) options.pick(id);
    };
    if (options.pick) {
      canvas.addEventListener("pointermove", moved);
      canvas.addEventListener("pointerleave", left);
      canvas.addEventListener("click", pressed);
    }

    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(() => size()) : null;
    if (watch) watch.observe(host); else addEventListener("resize", size);
    const shown = () => { if (!document.hidden && (fly || run || birth || (fresh && fresh.until))) wake(); };
    document.addEventListener("visibilitychange", shown);
    size();

    const handle = Object.freeze({
      element: host,
      update(next) {
        state = next || {};
        light = lightOf(courses, skills, state);
        for (const s of skills) if (doors[s.id]) doors[s.id].setAttribute("aria-label", options.say(s, light.stars[s.id]));
        if (!held && doors[state.next || skills[0].id]) hold(state.next || skills[0].id);
        if (P) draw(performance.now());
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
        if (first && !calm) birth = now;
        fresh = some ? { seen: new Map([...lessons, ...stars.keys()].map((key) => [key, null])), was: stars, until: 0 } : null;
        const walk = some ? walkOf({ lessons, stars }) : null;
        if (walk) run = { at: now, wait: birth ? 1000 : 260, dur: clamp(700 + walk.far * 1.7, 1100, 3000), walk, then: (at) => { if (fresh) { for (const [key, t] of fresh.seen) if (t === null) fresh.seen.set(key, at); fresh.until = at + 2200; } } };
        else fresh = null;
        if (!birth && !run) draw(now);
        wake();
      },
      path(ids, instant) {
        pathIds = ids && ids.length ? ids.slice() : null;
        for (const c of courses) { const at = pathIds ? pathIds.indexOf(c.id) : -1; names[c.id].textContent = (at < 0 ? "" : at + 1 + "  ") + (NAMES[c.id] || c.shortTitle); names[c.id].style.whiteSpace = "pre"; }
        route = lay();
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

  function still(host, courseId) {
    const fig = FIGURES[courseId];
    if (!fig) return null;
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
      g.globalCompositeOperation = "lighter";
      const w = Math.min(W * 0.72, H * 0.6 * fig.ar), at = ([x, y]) => [W / 2 + x * w, H / 2 + y * w], css = (c, a) => "rgba(" + c.join(",") + "," + a + ")", soft = clamp(w / 230, 0.45, 1.4), R = 34 * soft;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      fig.segs.flat().forEach((p, i) => { const [x, y] = at(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      for (const [m, a] of HALO) { g.lineWidth = Math.max(1, m * soft); g.strokeStyle = css(tone.white[0], a * 0.7); g.stroke(); }
      g.lineWidth = 1.2; g.strokeStyle = css(tone.white[1], 0.86); g.stroke();
      if (fig.stems) fig.stars.forEach((p, i) => { g.beginPath(); g.moveTo(...at(p)); g.lineTo(...at(fig.feet[i])); g.lineWidth = 0.9; g.strokeStyle = css(tone.white[0], 0.4); g.stroke(); });
      for (const p of fig.stars) { const [x, y] = at(p); g.globalAlpha = 0.8; g.drawImage(glow, x - R, y - R, 2 * R, 2 * R); g.globalAlpha = 1; g.fillStyle = css(tone.white[1], 1); g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill(); }
    };
    paint();
    if (typeof ResizeObserver === "function") new ResizeObserver(paint).observe(host);
    return canvas;
  }

  window.Lab = Object.assign(window.Lab || {}, { sky: Object.assign(sky, API, { still, of: (host) => handles.get(host) || null }) });
})();
