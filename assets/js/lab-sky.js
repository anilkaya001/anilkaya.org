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
    financial: "11116622223333224444554466667766",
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
      foundations: [0.138, 0.775, 252], ols: [0.362, 0.77, 226], did: [0.566, 0.862, 206], iv2sls: [0.476, 0.492, 146], panel: [0.742, 0.795, 204], logit: [0.468, 0.15, 206],
      mle: [0.66, 0.125, 206], forecast: [0.662, 0.47, 216], var: [0.9, 0.81, 204], gmm: [0.812, 0.345, 158], coint: [0.902, 0.565, 206], financial: [0.896, 0.125, 214],
    } },
    tall: { base: [370, 372], at: {
      foundations: [0.175, 0.865, 118], ols: [0.52, 0.855, 104], did: [0.845, 0.875, 104], iv2sls: [0.145, 0.598, 68], panel: [0.5, 0.605, 98], var: [0.845, 0.618, 104],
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

  function placed(W, H, kind) {
    const sky = SKIES[kind], f = Math.min(W / sky.base[0], H / sky.base[1]), out = {};
    for (const id of COURSES) {
      const [x, y, w] = sky.at[id], fig = FIGURES[id], cx = x * W, cy = y * H, k = w * f;
      const move = ([a, b]) => [cx + a * k, cy + b * k];
      out[id] = { id, cx, cy, w: k, h: k / fig.ar, segs: fig.segs.map((s) => s.map(move)), stars: fig.stars.map(move), feet: fig.feet.map(move), stems: fig.stems };
    }
    return out;
  }

  function along(list, n) {
    const cum = [0];
    for (let i = 1; i < list.length; i++) cum.push(cum[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]));
    const L = cum[cum.length - 1], out = [];
    let i = 1;
    for (let j = 1; j <= n; j++) {
      const want = L * j / (n + 1);
      while (i < list.length - 1 && cum[i] < want) i++;
      const f = (want - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
      out.push([mix(list[i - 1][0], list[i][0], f), mix(list[i - 1][1], list[i][1], f), want]);
    }
    return { points: out, cum, L };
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
      stars[s.id] = { id: s.id, courseId: s.courseId, order: s.order, level, tried, due, done, of: own.length, lit: level > 0, k: level > 0 ? 0.3 + 0.7 * level / 5 : done || tried ? 0.12 : 0 };
    }
    return { stars, lessons };
  }

  const API = Object.freeze({ N, LESSONS, MINUTES, OBS, SHOCKS, COURSES, SHAPES, FIGURES, SKIES, NAMES, SAID, leastSquares, garch, shapeOf, placed, along, edges, lightOf });
  if (typeof document === "undefined") { globalThis.__LabSkyTest = API; return; }

  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
  const FORCED = matchMedia("(forced-colors: active)");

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

  function glowOf(rgb) {
    const c = document.createElement("canvas"), R = 64, g = c.getContext("2d");
    c.width = c.height = R * 2;
    const fill = g.createRadialGradient(R, R, 0, R, R, R);
    for (let i = 0; i <= 24; i++) {
      const q = i / 24, fall = (1 + (q * 6.4) ** 2) ** -1.5, cut = 1 - ease((q - 0.55) / 0.45);
      fill.addColorStop(q, "rgba(" + rgb.join(",") + "," + (fall * cut).toFixed(4) + ")");
    }
    g.fillStyle = fill;
    g.fillRect(0, 0, R * 2, R * 2);
    return c;
  }

  const LOOK = Object.freeze({
    cv: "position:absolute;inset:0;width:100%;height:100%;max-width:none;touch-action:pan-y",
    over: "position:absolute;inset:0;overflow:hidden;pointer-events:none",
    name: "position:absolute;left:0;top:0;font:400 12px/14px var(--font-text);color:var(--label-3);white-space:nowrap;will-change:transform",
    breath: "position:absolute;left:0;top:0;width:0;height:0",
    lung: "position:absolute;left:-34px;top:-34px;width:68px;height:68px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--white-hot) 92%,transparent) 0 2.6px,color-mix(in srgb,var(--white) 46%,transparent) 4px,color-mix(in srgb,var(--white) 15%,transparent) 11px,transparent 33px)",
    tip: "position:absolute;left:0;top:0;font:500 13px/18px var(--font-text);color:var(--label-1);white-space:nowrap;text-shadow:0 0 8px var(--lx-void),0 0 3px var(--lx-void)",
    tags: "font:400 13px/18px var(--font-text)",
    tag: "position:absolute;left:0;top:0;white-space:nowrap",
    said: "position:absolute;left:0;top:0;font:400 13px/18px var(--font-text);color:var(--label-3);white-space:nowrap",
    door: "position:absolute;left:-14px;top:-14px;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:none;pointer-events:none;outline-offset:0",
  });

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
    let cam = { x: 0, y: 0, s: 1 }, fly = null, frame = 0, near = null, chosen = null, focus = null, dim = 0, run = null, fresh = null, ended = false, asked = false, found = null;
    let state = {}, pathIds = null, breath = null;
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
    const lung = document.createElement("i");
    lung.style.cssText = LOOK.lung;
    breath.append(lung);
    over.append(breath);
    if (!REDUCED.matches && lung.animate) lung.animate([{ opacity: 0.6, transform: "scale(0.8)" }, { opacity: 1, transform: "scale(1.12)" }], { duration: 1750, direction: "alternate", iterations: Infinity, easing: "ease-in-out" });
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

    const X = (p) => [(p[0] - cam.x) * cam.s, (p[1] - cam.y) * cam.s];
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
    function beam(list, w, a, which) {
      trace(list);
      for (const [m, share] of [[8, 0.05], [3.4, 0.12]]) { g.lineWidth = w * m; g.strokeStyle = css(tone[which][0], a * share); g.stroke(); }
      g.lineWidth = w; g.strokeStyle = css(tone[which][1], a); g.stroke();
    }
    const cut = (list, cum, a, b) => {
      const out = [];
      const point = (d) => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const f = (d - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]); return [mix(list[i - 1][0], list[i][0], f), mix(list[i - 1][1], list[i][1], f)]; };
      out.push(point(a));
      for (let i = 0; i < cum.length; i++) if (cum[i] > a && cum[i] < b) out.push(list[i]);
      out.push(point(b));
      return out;
    };

    function linkOf(from, to) {
      const a = starAt(from), b = starAt(to), dx = b[0] - a[0], dy = b[1] - a[1], bow = 0.1, list = [];
      const mx = (a[0] + b[0]) / 2 - dy * bow, my = (a[1] + b[1]) / 2 + dx * bow;
      for (let i = 0; i <= 20; i++) { const t = i / 20, q = 1 - t; list.push([q * q * a[0] + 2 * q * t * mx + t * t * b[0], q * q * a[1] + 2 * q * t * my + t * t * b[1]]); }
      return list;
    }

    function trail() {
      if (!pathIds || !P) return null;
      const list = [], marks = [];
      pathIds.forEach((id, n) => {
        const c = P[id];
        if (!c) return;
        if (n) {
          const a = list[list.length - 1], b = c.segs[0][0], dx = b[0] - a[0], dy = b[1] - a[1];
          const mx = (a[0] + b[0]) / 2 - dy * 0.12, my = (a[1] + b[1]) / 2 + dx * 0.12;
          for (let i = 1; i < 24; i++) { const t = i / 24, q = 1 - t; list.push([q * q * a[0] + 2 * q * t * mx + t * t * b[0], q * q * a[1] + 2 * q * t * my + t * t * b[1]]); }
        }
        marks.push(list.length);
        for (const s of c.segs) for (let i = list.length && s !== c.segs[0] ? 1 : 0; i < s.length; i++) list.push(s[i]);
      });
      return { list, marks };
    }

    function draw(now) {
      if (!P || !W) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round"; g.lineJoin = "round";
      const zoom = clamp((cam.s - 1) / 1.2, 0, 1), grow = Math.sqrt(cam.s), on = focus || (chosen && byId[chosen].courseId) || (near && byId[near].courseId);
      const born = run ? clamp((now - run.at) / 1100, 0, 1) : 1;
      const shade = (id) => (found ? (found.courses.has(id) ? 1 : 0.28) : pathIds && !pathIds.includes(id) ? 0.3 : on && zoom > 0.1 && id !== on ? 1 - 0.72 * zoom : 1);

      for (const e of LINKS) {
        const a = byId[e.from].courseId, b = byId[e.to].courseId, hot = on && (a === on || b === on), both = light.stars[e.from].lit && light.stars[e.to].done > 0;
        const k = (both ? 0.15 : 0.07) * (kind === "tall" ? 0.62 : 1) * (hot ? 2.8 : 1) * Math.min(shade(a), shade(b)) * (pathIds ? 0.5 : 1) * born;
        trace(linkOf(e.from, e.to));
        g.lineWidth = hot ? 1 : 0.75; g.strokeStyle = css(tone.white[0], k); g.stroke();
      }

      const line = trail();
      if (line) {
        const p = run && run.path ? ease((now - run.at) / run.dur) : 1, n = Math.max(2, Math.ceil(line.list.length * p));
        const part = line.list.slice(0, n);
        beam(part, 1.1, 0.42, "ice");
        if (p < 1) { const [x, y] = X(part[part.length - 1]); lamp(x, y, 34, 0.9, "white"); dot(x, y, 2.6, tone.white[1], 1); }
      }

      for (const c of courses) {
        const q = P[c.id], sh = shade(c.id), lit = light.lessons[c.id];
        for (let k = 0; k < N; k++) {
          const own = lit.filter((l) => l.skill === k + 1), road = along(q.segs[k], own.length), hot = on === c.id ? 1.7 : 1;
          trace(q.segs[k]);
          g.lineWidth = 0.75; g.strokeStyle = css(tone.white[0], 0.105 * hot * sh * born); g.stroke();
          const doneAll = own.length && own.every((l) => l.done), base = 0.52;
          let from = own.length && own[0].done ? 0 : null, last = 0;
          own.forEach((l, j) => {
            const at = road.points[j][2];
            if (l.done && from === null) from = at;
            if (l.done) last = at;
            if ((!l.done || j === own.length - 1) && from !== null) {
              const end = doneAll ? road.L : last;
              if (end - from > 0.5) beam(cut(q.segs[k], road.cum, from, end), 1.05 * grow, base * sh * born, "white");
              from = null;
            }
          });
          own.forEach((l, j) => {
            const [x, y] = X(road.points[j]), news = fresh && fresh.lessons.has(c.id + ":" + l.index), flash = news ? fresh.k : 0;
            const plan = state.plan && state.plan.courseId === c.id && state.plan.lessons.includes(l.index);
            if (l.done) { if (!news || flash > 0) { dot(x, y, 1.05 * grow, tone.white[1], (0.9) * sh * born); lamp(x, y, 7 * grow, (0.5 + flash * 0.5) * sh * born, "white"); } }
            else dot(x, y, 0.85 * grow, tone.white[0], (plan ? 0.8 : 0.26 * hot) * sh * born);
          });
        }
        if (q.stems) for (let k = 0; k < N; k++) {
          const a = q.feet[k], b = q.stars[k], s = light.stars[ofCourse[c.id][k]];
          trace([a, b]);
          g.lineWidth = 0.75 * grow; g.strokeStyle = css(tone.white[0], (s.lit ? 0.5 : 0.16) * sh * born); g.stroke();
        }
        q.stars.forEach((p, i) => {
          const id = ofCourse[c.id][i], s = light.stars[id], [x, y] = X(p), hit = found && found.skills.has(id), pick = id === chosen || id === near;
          const news = fresh && fresh.stars.has(id), boost = news ? 1 + 0.9 * fresh.flare : 1, which = s.due ? "amber" : "white", k = Math.min(1, s.k * boost), sight = (hit ? 1 : sh) * born;
          if (s.k > 0.2 || s.due) {
            const r = (1.35 + 1.5 * k) * grow;
            lamp(x, y, (13 + 25 * k) * grow, (0.35 + 0.65 * k) * sight, which);
            dot(x, y, r, tone[which][0], sight); dot(x, y, r * 0.62, tone[which][1], sight);
          } else {
            dot(x, y, 1.75 * grow, tone.white[0], (s.k ? 0.72 : 0.46) * sight);
          }
          if (hit || pick) { lamp(x, y, 30 * grow, 0.55, "white"); g.beginPath(); g.arc(x, y, 7.5 * grow, 0, TAU); g.lineWidth = 1; g.strokeStyle = css(tone.white[1], 0.85); g.stroke(); }
        });
      }

      if (run && run.walk) {
        const p = ease((now - run.at - run.wait) / run.dur), n = clamp(p, 0, 1) * (run.walk.length - 1), i = Math.min(run.walk.length - 2, Math.floor(n)), f = n - i;
        if (now > run.at + run.wait && p < 1) {
          const [x, y] = X([mix(run.walk[i][0], run.walk[i + 1][0], f), mix(run.walk[i][1], run.walk[i + 1][1], f)]);
          lamp(x, y, 36, 0.95, "white"); dot(x, y, 2.4, tone.white[1], 1);
        }
      }
      place(zoom, shade);
    }

    function place(zoom, shade) {
      for (const c of courses) {
        const q = P[c.id], el = names[c.id], own = ofCourse[c.id].some((id) => light.stars[id].lit || light.stars[id].done), [x, y] = X([q.cx, q.cy + q.h / 2]);
        el.style.transform = "translate(" + x.toFixed(1) + "px," + (y + (kind === "tall" ? 9 : 15)).toFixed(1) + "px) translateX(-50%)";
        el.style.opacity = String((1 - zoom) * Math.max(0.35, shade(c.id)));
        el.style.color = own ? "var(--label-1)" : "var(--label-3)";
      }
      const next = state.next && byId[state.next] ? starAt(state.next) : null;
      breath.hidden = !next || (chosen && chosen !== state.next && zoom > 0.2);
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
      if (run) {
        const over = now - run.at > run.wait + run.dur;
        if (over) { const then = run.then; run = null; if (then) then(); } else more = true;
      }
      if (fresh && fresh.at) {
        const p = (now - fresh.at) / 1500;
        fresh.k = ease(p * 2); fresh.flare = p < 1 ? Math.sin(Math.PI * clamp(p, 0, 1)) : 0;
        if (p >= 1) { fresh = null; } else more = true;
      }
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
      if (!tone) { tone = inks(host); glow = { white: glowOf(tone.white[0]), ice: glowOf(tone.ice[0]), amber: glowOf(tone.amber[0]) }; }
      const box = options.box ? options.box(W, H) : { x: 0, y: 0, w: W, h: H };
      P = placed(box.w, box.h, kind);
      if (box.x || box.y) for (const id of COURSES) {
        const q = P[id], shift = ([a, b]) => [a + box.x, b + box.y];
        q.cx += box.x; q.cy += box.y; q.segs = q.segs.map((s) => s.map(shift)); q.stars = q.stars.map(shift); q.feet = q.feet.map(shift);
      }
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
      const q = P[focus], list = ofCourse[focus], stars = q.stars.map(X), road = q.segs.flat().map(X), f = free(), taken = [];
      said.textContent = SAID[focus] || "";
      said.hidden = false;
      const sw = said.offsetWidth, sx = clamp(f.x + f.w / 2 - sw / 2, 8, Math.max(8, W - sw - 8)), sy = clamp(Math.max(...road.map((r) => r[1]), ...stars.map((r) => r[1])) + (kind === "tall" ? 34 : 44), f.y + f.h * 0.6, f.y + f.h - 20);
      said.style.transform = "translate(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px)";
      taken.push({ x: sx - 6, y: sy - 4, w: sw + 12, h: 26 });
      const ctx = g; ctx.save(); ctx.font = getComputedStyle(tags).font || "13px sans-serif";
      const rank = list.map((id, i) => i).sort((a, b) => (list[b] === chosen) - (list[a] === chosen) || a - b);
      const hits = (r) => taken.some((t) => r.x < t.x + t.w && r.x + r.w > t.x && r.y < t.y + t.h && r.y + r.h > t.y);
      const cost = (r, me) => stars.reduce((n, [x, y], i) => n + (x > r.x - 9 && x < r.x + r.w + 9 && y > r.y - 7 && y < r.y + r.h + 7 ? (i === me ? 0 : 30) : 0), 0) + road.reduce((n, [x, y]) => n + (x > r.x - 2 && x < r.x + r.w + 2 && y > r.y && y < r.y + r.h ? 3 : 0), 0);
      for (const i of rank) {
        const id = list[i], [x, y] = stars[i], title = byId[id].title, w = Math.ceil(ctx.measureText(title).width) + 2, h = 18, gap = 15;
        const spots = [[x + gap, y - h / 2], [x - gap - w, y - h / 2], [x - w / 2, y - gap - h], [x - w / 2, y + gap], [x + gap * 0.7, y - gap - h * 0.6], [x + gap * 0.7, y + gap * 0.6], [x - gap * 0.7 - w, y - gap - h * 0.6], [x - gap * 0.7 - w, y + gap * 0.6]];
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
    const moved = (e) => { if (e.pointerType !== "mouse" || fly) return; const [x, y] = point(e); hover(nearest(x, y, focus ? 60 : 30)); };
    const left = () => hover(null);
    const pressed = (e) => {
      const [x, y] = point(e);
      let id = nearest(x, y, focus ? 64 : 36);
      if (!id && !focus) { const c = courseAt(x, y); if (c) id = nearest(x, y, 1e4) && ofCourse[c].reduce((a, b) => (Math.hypot(X(starAt(a))[0] - x, X(starAt(a))[1] - y) <= Math.hypot(X(starAt(b))[0] - x, X(starAt(b))[1] - y) ? a : b)); }
      if (options.pick) options.pick(id);
    };
    canvas.addEventListener("pointermove", moved);
    canvas.addEventListener("pointerleave", left);
    canvas.addEventListener("click", pressed);

    function walkTo(id) {
      const s = byId[id], q = P[s.courseId], list = [];
      for (let k = 0; k < s.order; k++) list.push(...q.segs[k]);
      if (q.stems) list.push(q.stars[s.order - 1]);
      return list;
    }

    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(() => size()) : null;
    if (watch) watch.observe(host); else addEventListener("resize", size);
    const shown = () => { if (!document.hidden && (fly || run || fresh)) wake(); };
    document.addEventListener("visibilitychange", shown);
    size();

    return Object.freeze({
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
      arrive(news) {
        if (!P || asked) return;
        asked = true;
        const lessons = new Set((news && news.lessons) || []), stars = new Set((news && news.stars) || []), any = lessons.size + stars.size > 0;
        if (REDUCED.matches) return;
        if (any) fresh = { lessons, stars, k: 0, flare: 0, at: 0 };
        run = { at: performance.now(), wait: 250, dur: 900, walk: state.next && byId[state.next] ? walkTo(state.next) : null, then: () => { if (fresh) { fresh.at = performance.now(); wake(); } } };
        wake();
      },
      path(ids, instant) {
        pathIds = ids && ids.length ? ids.slice() : null;
        if (pathIds && !instant && !REDUCED.matches && P) { run = { at: performance.now(), wait: 0, dur: 1400 + 130 * pathIds.length, path: true }; wake(); }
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
      busy: () => !!(fly || run || fresh),
      size,
      end() { ended = true; if (watch) watch.disconnect(); document.removeEventListener("visibilitychange", shown); canvas.remove(); over.remove(); },
    });
  }

  function still(host, courseId) {
    const fig = FIGURES[courseId];
    if (!fig) return null;
    const canvas = document.createElement("canvas"), g = canvas.getContext("2d"), tone = inks(host), glow = glowOf(tone.white[0]);
    canvas.className = "sky-still";
    canvas.style.cssText = LOOK.cv;
    host.replaceChildren(canvas);
    const paint = () => {
      const W = host.clientWidth, H = host.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      if (!W || !H) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      const w = Math.min(W * 0.78, H * 0.62 * fig.ar), at = ([x, y]) => [W / 2 + x * w, H / 2 + y * w], css = (c, a) => "rgba(" + c.join(",") + "," + a + ")";
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      fig.segs.flat().forEach((p, i) => { const [x, y] = at(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      for (const [m, a] of [[12, 0.045], [5, 0.1], [1.4, 0.92]]) { g.lineWidth = m; g.strokeStyle = css(tone.white[a > 0.5 ? 1 : 0], a); g.stroke(); }
      if (fig.stems) fig.stars.forEach((p, i) => { const a = at(p), b = at(fig.feet[i]); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineWidth = 1; g.strokeStyle = css(tone.white[0], 0.5); g.stroke(); });
      for (const p of fig.stars) { const [x, y] = at(p); g.drawImage(glow, x - 26, y - 26, 52, 52); g.fillStyle = css(tone.white[1], 1); g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); }
    };
    paint();
    if (typeof ResizeObserver === "function") new ResizeObserver(paint).observe(host);
    return canvas;
  }

  window.Lab = Object.assign(window.Lab || {}, { sky: Object.assign(sky, API, { still }) });
})();
