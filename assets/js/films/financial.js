(() => {
  "use strict";

  const L = globalThis.Light || globalThis.__LightTest;
  const { clamp, mix, ease, fixed, signed, rng, math } = L;
  const DAYS = 1000, VIEW = 250, ALPHA = 0.1, BETA = 0.87, CALM = 0.011, NU = 5, WILD = 50, NEAR = 2, YEAR = 252, SEED = "financial 1";
  const OMEGA = CALM * CALM * (1 - ALPHA - BETA);

  function simulate(g) {
    const r = new Float64Array(DAYS);
    let v = CALM * CALM, z = 0, start = v;
    for (let t = -200; t < DAYS; t++) {
      if (t > -200) v = OMEGA + ALPHA * z * z + BETA * v;
      if (t === 0) start = v;
      const top = g.normal();
      let chi = 0;
      for (let i = 0; i < NU; i++) chi += g.normal() ** 2;
      z = Math.sqrt(v * (NU - 2) / NU) * top / Math.sqrt(chi / NU);
      if (t >= 0) r[t] = z;
    }
    return { r, start };
  }

  function band(w, day, value) {
    const s = new Float64Array(DAYS + 1);
    let v = w.start;
    s[0] = Math.sqrt(v);
    for (let t = 0; t < DAYS; t++) { const r = t === day ? value : w.r[t]; v = OMEGA + ALPHA * r * r + BETA * v; s[t + 1] = Math.sqrt(v); }
    return s;
  }
  const simple = (log) => Math.exp(log) - 1;
  const worstOf = (r) => { let k = 0; for (let t = 1; t < r.length; t++) if (r[t] < r[k]) k = t; return k; };
  const wildest = (r) => Array.from(r, (_, t) => t).sort((a, b) => Math.abs(r[b]) - Math.abs(r[a]) || a - b).slice(0, WILD);

  function company(w, u) {
    const at = Float64Array.from(w.key, (k, t) => (1 - u) * t + u * k), order = Array.from(at, (_, t) => t).sort((a, b) => at[a] - at[b] || a - b), place = new Int32Array(DAYS), lit = new Uint8Array(DAYS), links = [];
    order.forEach((t, i) => { place[t] = i; });
    for (const t of w.wild) lit[place[t]] = 1;
    let count = 0, last = -1e9;
    for (let i = 0; i < DAYS; i++) if (lit[i]) {
      let near = false;
      for (let d = 1; d <= NEAR; d++) if (lit[i - d] || lit[i + d]) near = true;
      if (near) count++;
      if (i - last <= NEAR) links.push([order[last], order[i]]);
      last = i;
    }
    return { place, count, links };
  }

  function spread(r) {
    const m = math.mean(r);
    return { m, sd: math.sd(r, m) };
  }
  const beyond = (r, p, k) => { let n = 0; for (let t = 0; t < r.length; t++) if (Math.abs(r[t] - p.m) > k * p.sd) n++; return n; };
  const twoTails = (k) => 2 * (1 - math.cdf(k));
  const crossed = (r, s, z) => { const out = []; for (let t = 0; t < r.length; t++) if (r[t] < -z * s[t]) out.push(t); return out; };
  const zOf = (p) => { let a = 0, b = 8; for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (1 - math.cdf(c) > p) a = c; else b = c; } return (a + b) / 2; };

  function luck(n, p) {
    let term = Math.exp(n * Math.log(1 - p)), sum = term, k = 0, lo = -1;
    for (;;) {
      if (lo < 0 && sum >= 0.025) lo = k;
      if (sum >= 0.975 || k >= n) return [lo, k];
      term *= (n - k) / (k + 1) * p / (1 - p);
      sum += term;
      k++;
    }
  }

  function make(seed = SEED) {
    const g = rng(seed), w = simulate(g);
    w.key = Float64Array.from({ length: DAYS }, () => g.uniform() * DAYS);
    w.wild = wildest(w.r);
    w.worst = worstOf(w.r);
    w.from = clamp(w.worst - 80, 0, DAYS - VIEW);
    w.sigma = band(w, -1, 0);
    w.p = spread(w.r);
    w.log = new Float64Array(DAYS + 1);
    for (let t = 0; t < DAYS; t++) w.log[t + 1] = w.log[t] + w.r[t];
    w.full = company(w, 1);
    w.end = w.r[w.worst];
    return w;
  }

  const per = (v, d = 1) => signed(100 * v, d) + "%";
  const nextLow = (s) => simple(-2 * band(s, s.worst, s.value)[s.worst + 1]);
  const levelText = (p) => { const v = 100 * p; return fixed(v, v < 0.95 ? 1 : v < 9.5 && Math.abs(v - Math.round(v)) > 0.05 ? 1 : 0) + "%"; };
  const count = (v) => (v < 10 ? fixed(v, 1) : fixed(v, 0));
  const about = (v) => { const e = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return fixed(Math.round(v / e) * e, 0); };
  const tally = (s) => crossed(s.r, s.sigma, zOf(s.level)).length;

  const say = {
    steps: (s) => "1,000 steps of one price. The worst day lost " + fixed(-100 * simple(s.end), 1) + "%.",
    company(s) {
      const n = company(s, s.mix).count;
      if (s.mix < 0.005) return n + " of the 50 wildest days had another within two days.";
      return s.mix > 0.995 ? "Shuffled, " + n + " do. Not one return has changed." : "Partly shuffled, " + n + " of the 50 still have company.";
    },
    band: (s) => "After a day of " + per(simple(s.value)) + " the band reaches down to " + per(nextLow(s)) + ".",
    tail(s) {
      const q = twoTails(s.k), n = DAYS * q;
      if (n >= 1) return "A normal curve allows " + count(n) + " such days in 1,000.";
      const years = 1 / q / YEAR;
      return "A normal curve allows one such day in " + (years < 10 ? fixed(years, 1) : about(years)) + " years.";
    },
    line(s) { const n = tally(s), a = DAYS * s.level; return "The line allows " + count(a) + (fixed(a, a < 10 ? 1 : 0) === "1.0" ? " day" : " days") + " in 1,000. " + (n === 0 ? "None" : n) + " crossed it."; },
  };
  const figure = {
    steps: (s) => per(simple(s.end)),
    company: (s) => company(s, s.mix).count + " of 50",
    band: (s) => per(nextLow(s)),
    tail: (s) => { const n = beyond(s.r, s.p, s.k); return n + (n === 1 ? " day" : " days"); },
    line: (s) => tally(s) + " crossed",
  };
  const note = {
    steps: () => "Simulated. Drawn in logs, printed as a simple loss.",
    company: () => "Read it like a page: every light is a day, wild days are linked.",
    band: () => "Two deviations. Each day\u2019s band knows only the days before it.",
    tail: (s) => "Beyond " + fixed(s.k, 1) + " deviations, both sides, " + YEAR + " trading days a year.",
    line(s) { const [a, b] = luck(DAYS, s.level); return "Luck alone gives " + a + " to " + b + ". The line assumes normal shocks."; },
  };

  const PURE = { id: "financial", DAYS, VIEW, ALPHA, BETA, OMEGA, NU, WILD, NEAR, SEED, make, band, simple, company, spread, beyond, twoTails, crossed, zOf, luck, nextLow, tally, say, figure, note };
  if (typeof document === "undefined") { globalThis.__FilmTest = PURE; return; }

  function steps(p, s, b) {
    const X = (t) => b.x + (t + 0.5) / DAYS * b.w, lo = Math.min(...s.log), hi = Math.max(...s.log), u1 = b.h / (hi - lo), top = Math.max(...Array.from(s.r, Math.abs)) * 1.08, u2 = b.h / 2 / top, u = u1 * (u2 / u1) ** s.zoom, mid = b.y + b.h / 2, P = (v) => b.y + (hi - v) * u1, head = Math.round(s.upto * (DAYS - 1));
    p.as("axis").hairline(b.x, mid, b.x + b.w, mid, { k: 0.17 * s.drop });
    p.as("days");
    for (let t = 0; t < DAYS; t++) {
      const d = ease(clamp(s.drop * 1.5 - 0.5 * t / DAYS, 0, 1)), r = s.r[t], big = Math.min(1, Math.abs(r) / top), on = t <= head;
      p.mark(X(t), mix(P(s.log[t]), mid, d), X(t), mix(P(s.log[t + 1]), mid - r * u, d), b.phone ? 0.6 : 0.75, on ? mix(1.1, 0.35 + 0.9 * big, d) : 0, on ? mix(0.12, 0.03 + 0.5 * big * big, d) : 0, 0.4 * big, 0, 0);
    }
    const w = s.worst, m = ease(clamp(s.drop * 1.3, 0, 1)), dw = ease(clamp(s.drop * 1.5 - 0.5 * w / DAYS, 0, 1)), wy = mix(P(s.log[w + 1]), mid - s.end * u, dw);
    p.me(mix(X(head), X(w), m), mix(P(s.log[head + 1]), wy, m));
    p.label("a", b.x, b.foot, "day 1").label("b", b.x + b.w, b.foot, "day 1,000", { align: "r" });
    p.label("worst", X(w), wy + (b.phone ? 9 : 12), figure.steps(s), { align: "c", fig: true, k: clamp(s.zoom * 2 - 1, 0, 1) });
  }

  function page(b) {
    const cols = b.phone ? 25 : 50, rows = DAYS / cols, cw = b.w / cols, ch = b.h / rows;
    return { cols, cw, ch, at: (i) => [b.x + (i % cols + 0.5) * cw, b.y + (Math.floor(i / cols) + 0.5) * ch] };
  }

  function companyArt(p, s, b) {
    const g = page(b), now = company(s, s.mix), cap = Math.abs(s.r[s.wild[WILD - 1]]), R = Math.min(g.cw, g.ch) * 0.3, wild = new Uint8Array(DAYS), u = clamp(s.mix, 0, 1);
    for (const t of s.wild) wild[t] = 1;
    const where = (t) => { const [x0, y0] = g.at(t), [x1, y1] = g.at(s.full.place[t]), k = 0.16 * Math.sin(Math.PI * u) * (t % 2 ? 1 : -1); return [mix(x0, x1, u) - (y1 - y0) * k, mix(y0, y1, u) + (x1 - x0) * k]; };
    p.as("days", { lag: 0.8, by: "x" });
    for (let t = 0; t < DAYS; t++) { const [x, y] = where(t), a = Math.min(1, Math.abs(s.r[t]) / cap); p.point(x, y, wild[t] ? { r: R * 1.05, core: 2.2, glow: 1.5, heat: 0.7 } : { r: Math.max(0.7, R * (0.3 + 0.55 * a)), core: 0.05 + 0.5 * a ** 1.6, glow: 0, heat: 0 }); }
    p.as("links", { from: null, lag: 0.4 });
    const near = (t0, t1) => { const [x0, y0] = where(t0), [x1, y1] = where(t1), len = Math.hypot(x1 - x0, y1 - y0) / g.cw; if (Math.abs(y1 - y0) < g.ch * 0.6) p.beam(x0, y0, x1, y1, { core: 1.5 * Math.exp(-Math.max(0, len - NEAR - 0.2) * 2), glow: 0.8 * Math.exp(-Math.max(0, len - NEAR - 0.2) * 2), heat: 0.4, w: Math.max(0.9, R * 0.28) }); else if (u < 0.01 || u > 0.99) { p.beam(x0, y0, b.x + b.w, y0, { core: 1.2, glow: 0.5, w: Math.max(0.9, R * 0.28) }); p.beam(b.x, y1, x1, y1, { core: 1.2, glow: 0.5, w: Math.max(0.9, R * 0.28) }); } };
    for (const [a, c] of now.links) near(a, c);
    const [mx, my] = where(s.worst);
    p.me(mx, my, { r: R * 1.35 });
    p.label("a", b.x, b.foot, "in order", { hot: u < 0.5 }).label("b", b.x + b.w, b.foot, "shuffled", { align: "r", hot: u >= 0.5 });
    p.as("rail").hairline(b.x + (b.phone ? 62 : 80), b.foot + 8, b.x + b.w - (b.phone ? 62 : 80), b.foot + 8, { k: 0.3 });
  }

  function bandArt(p, s, b) {
    const X = (t) => b.x + (t - s.from + 0.5) / VIEW * b.w, sig = band(s, s.worst, s.value), last = s.from + VIEW;
    let top = 0;
    for (let t = s.from; t < last; t++) top = Math.max(top, Math.abs(s.r[t]), 2 * s.sigma[t]);
    top *= 1.12;
    const mid = b.y + b.h / 2, u = b.h / 2 / top, Y = (v) => mid - v * u;
    p.as("axis").hairline(b.x, mid, b.x + b.w, mid);
    p.as("days");
    for (let t = 0; t < DAYS; t++) { const on = t >= s.from && t < last, r = t === s.worst ? s.value : s.r[t], big = Math.min(1, Math.abs(r) / top), x = on ? X(t) : t < s.from ? b.x - 12 : b.x + b.w + 12; p.mark(x, mid, x, Y(r), b.phone ? 0.55 : clamp(b.w / VIEW * 0.16, 0.8, 1.6), on ? 0.5 + 0.8 * big : 0, on ? 0.05 + 0.45 * big * big : 0, 0.5 * big, 0, 0); }
    const edge = (q) => Array.from({ length: VIEW }, (_, i) => [X(s.from + i), Y(q * 2 * sig[s.from + i])]);
    p.as("up", { from: null }).path(edge(1), { tone: "ice", k: 0.72, w: b.phone ? 0.9 : 1.2, upto: s.open });
    p.as("low", { from: null }).path(edge(-1), { tone: "ice", k: 0.72, w: b.phone ? 0.9 : 1.2, upto: s.open });
    p.as("veil", { from: null });
    const gap = b.phone ? 3 : 4.6, n = Math.floor(b.w / gap);
    for (let i = 0; i <= n * s.open; i++) { const t = Math.min(last - 1, s.from + Math.floor(i * gap / b.w * VIEW)), h = 2 * sig[t] * u; p.mark(b.x + i * gap, mid - h, b.x + i * gap, mid + h, 0.6, 0.075, 0.012, 0, 1, 0); }
    p.me(X(s.worst), Y(s.value));
    const n1 = s.worst + 1, low = -2 * sig[n1];
    p.as("next", { from: null }).beam(X(n1), Y(low), X(n1) + (b.phone ? 12 : 22), Y(low), { tone: "ice", k: 0.8 * s.open, w: 1 });
    p.label("low", X(n1) + (b.phone ? 15 : 27), Y(low), per(nextLow(s)) + " the day after", { mid: true, tone: "ice", k: s.open });
    p.label("a", b.x, b.foot, "day " + fixed(s.from + 1, 0)).label("b", b.x + b.w, b.foot, "day " + fixed(last, 0), { align: "r" });
  }

  function tailBox(s, b) {
    let far = 0;
    for (const r of s.r) far = Math.max(far, Math.abs(r - s.p.m) / s.p.sd);
    const E = clamp(Math.ceil(far + 0.2), 5, 12);
    return { E, X: (d) => b.x + (d + E) / (2 * E) * b.w };
  }

  function tailArt(p, s, b) {
    const { E, X } = tailBox(s, b), size = b.phone ? 0.5 : 0.25, bins = Math.round(2 * E / size), full = new Int32Array(bins), slot = new Int32Array(DAYS), row = new Int32Array(DAYS), c0 = 0.3, base = b.y + b.h;
    for (let t = 0; t < DAYS; t++) { const d = (s.r[t] - s.p.m) / s.p.sd; slot[t] = clamp(Math.floor((d + E) / size), 0, bins - 1); row[t] = ++full[slot[t]]; }
    const most = Math.max(...full, DAYS * size * math.pdf(0)) * 1.05, lin = (c) => c / most, lg = (c) => (c <= c0 ? 0 : Math.log(c / c0) / Math.log(most / c0)), H = (c) => base - mix(lin(c), lg(c), s.log) * b.h;
    p.as("axis").hairline(b.x, base, b.x + b.w, base);
    for (const c of [1, 10, 100]) if (c < most) p.hairline(b.x, H(c), b.x + b.w, H(c), { k: 0.08 * s.log });
    p.as("days", { lag: 0.6, by: "x" });
    const dot = b.phone ? 1.7 : clamp(b.w / bins * 0.13, 1.6, 4);
    for (let t = 0; t < DAYS; t++) { const d = (s.r[t] - s.p.m) / s.p.sd, far = Math.abs(d) > s.k; p.point((X(-E + slot[t] * size) + X(-E + (slot[t] + 1) * size)) / 2, H(row[t]), { tone: far ? "amber" : "white", r: far ? dot * 1.35 : dot, core: far ? 2.4 : 0.42, glow: far ? 1.8 : 0.015, heat: far ? 0.8 : 0 }); }
    const N = 160, curve = [];
    for (let i = 0; i <= N; i++) { const d = -E + 2 * E * i / N, c = DAYS * size * math.pdf(d); if (c > c0 * 0.98 || s.log < 0.5) curve.push([X(d), H(Math.max(c, c0 * s.log))]); }
    p.as("bell", { from: null }).path(curve, { tone: "ice", k: 0.78, w: b.phone ? 1 : 1.3, upto: s.draw });
    p.as("posts", { from: null });
    for (const q of [-1, 1]) p.hairline(X(q * s.k), b.y + b.h * 0.08, X(q * s.k), base, { k: 0.5 * s.draw, tone: "amber" });
    const w = s.worst;
    p.me((X(-E + slot[w] * size) + X(-E + (slot[w] + 1) * size)) / 2, H(row[w]), { tone: "white" });
    const mark = E > 7 ? 4 : 2;
    for (let d = -Math.floor(E / mark) * mark; d <= E; d += mark) p.label("x" + d, X(d), b.foot, d ? signed(d, 0) : "average", { align: "c" });
    for (const c of [1, 10, 100]) if (c < most) p.label("c" + c, b.x + b.w, H(c) - 3, c + (c === 1 ? " day" : " days"), { align: "r", up: true, quiet: true, k: s.log });
    p.label("bell", X(1.55), H(DAYS * size * math.pdf(1.55)) - 4, "normal", { tone: "ice", up: true, k: s.draw });
  }

  function lineBox(s, b) {
    const zero = b.y + b.h * 0.34, u = b.h * 0.64 / (-s.end * 1.02);
    return { zero, u, X: (t) => b.x + (t + 0.5) / DAYS * b.w, Y: (v) => zero - v * u };
  }

  function lineArt(p, s, b) {
    const { zero, X, Y } = lineBox(s, b), z = zOf(s.level), out = crossed(s.r, s.sigma, z), hit = new Int32Array(DAYS).fill(-1), step = Math.max(1, Math.floor(DAYS / (b.w / 2)));
    out.forEach((t, i) => { hit[t] = i; });
    p.as("axis").hairline(b.x, zero, b.x + b.w, zero);
    p.as("days");
    for (let t = 0; t < DAYS; t++) { const r = s.r[t], on = hit[t] >= 0, y = Math.max(b.y + b.h * 0.12, Y(r)); p.mark(X(t), zero, X(t), y, on ? (b.phone ? 0.9 : 1.3) : b.phone ? 0.5 : 0.65, on ? 2.2 : r < 0 ? 0.34 : 0.13, on ? 1.1 : 0.01, on ? 0.7 : 0, on ? 4 : 0, 0); }
    const pts = [];
    for (let t = 0; t < DAYS; t += step) pts.push([X(t), Y(-z * s.sigma[t])]);
    p.as("low").path(pts, { tone: "ice", k: 0.7, w: b.phone ? 0.9 : 1.2, upto: s.open });
    const [a, c] = luck(DAYS, s.level), want = DAYS * s.level, n = out.length, pitch = Math.min(b.phone ? 9 : 15, b.w / (Math.max(n, c) + 3)), y = b.y + 6, tall = b.phone ? 13 : 20, at = (i) => b.x + (i + 0.5) * pitch;
    p.as("luck", { from: null }).mark(b.x + (a - 0.1) * pitch, y + tall + 6, b.x + (c + 0.1) * pitch, y + tall + 6, 1.1, 0.5 * s.count, 0.06 * s.count, 0, 1, 0);
    p.mark(b.x + want * pitch, y - 4, b.x + want * pitch, y + tall + 11, 0.6, 0.9 * s.count, 0.1 * s.count, 0, 1, 0);
    p.as("tally", { from: null });
    out.forEach((t, i) => { const d = ease(clamp(s.count * 1.7 - 0.7 * i / Math.max(1, n), 0, 1)); p.mark(mix(X(t), at(i), d), mix(zero, y, d), mix(X(t), at(i), d), mix(Y(s.r[t]), y + tall, d), b.phone ? 1.1 : 1.7, d ? 1.7 : 0, d ? 0.5 : 0, 0.5, 4, 0); });
    p.me(X(s.worst), Y(s.end), { tone: "amber" });
    p.label("allowed", b.x + (c + 0.1) * pitch + 8, y + tall + 6, "what luck allows", { mid: true, tone: "ice", k: s.count });
    p.label("lvl", b.x + b.w, Y(-z * s.sigma[DAYS - 1]) + 8, "the " + levelText(s.level) + " line", { align: "r", tone: "ice", k: s.open });
    p.label("a", b.x, b.foot, "day 1").label("b", b.x + b.w, b.foot, "day 1,000", { align: "r" });
  }

  const drop = { upto: [[0, 0], [100, 0], [2500, 1, "line"]], drop: [[0, 0], [3000, 0], [4700, 1, "line"]], zoom: [[0, 0], [4500, 0], [5700, 1]] };
  L.film("financial", {
    title: "Financial econometrics", make, poster: "company",
    pictures: [
      { id: "steps", kind: "1,000 days", figure: figure.steps, say: say.steps, note: note.steps, drive: drop, enter: 500, after: 5000, hold: 9200, draw: steps },
      { id: "company", kind: "Wild days with company", figure: figure.company, say: say.company, note: note.company, start: { mix: 0 }, enter: 1700, after: 1600, hold: 9600, draw: companyArt,
        touch: { key: "mix", min: 0, max: 1, step: 0.1, label: "Shuffle the days", hint: "Shuffle the days", at: (s, b) => [mix(b.x + (b.phone ? 62 : 80), b.x + b.w - (b.phone ? 62 : 80), s.mix), b.foot + 8], of: (x, y, s, b) => (x - b.x - (b.phone ? 62 : 80)) / (b.w - (b.phone ? 124 : 160)), text: (s) => figure.company(s) + " have company" } },
      { id: "band", kind: "The band that breathes", figure: figure.band, say: say.band, note: note.band, at: (s) => { if (s.value === undefined) s.value = s.end; }, drive: { open: [[0, 0], [600, 0], [3000, 1, "line"]] }, enter: 1400, after: 2400, hold: 9400, draw: bandArt,
        touch: { key: "value", min: -0.12, max: 0.12, step: 0.005, back: true, label: "The worst day\u2019s return", hint: "Take the worst day and pull it", at: (s, b) => { let top = 0; for (let t = s.from; t < s.from + VIEW; t++) top = Math.max(top, Math.abs(s.r[t]), 2 * s.sigma[t]); return [b.x + (s.worst - s.from + 0.5) / VIEW * b.w, b.y + b.h / 2 - s.value / (top * 1.12) * b.h / 2]; }, of: (x, y, s, b) => { let top = 0; for (let t = s.from; t < s.from + VIEW; t++) top = Math.max(top, Math.abs(s.r[t]), 2 * s.sigma[t]); return clamp((b.y + b.h / 2 - y) / (b.h / 2), -0.97, 0.97) * top * 1.12; }, text: (s) => per(simple(s.value)) + ", next day " + figure.band(s) } },
      { id: "tail", kind: (s) => "Beyond " + fixed(s.k, 1) + " deviations", figure: figure.tail, say: say.tail, note: note.tail, start: { k: 4 }, drive: { draw: [[0, 0], [1200, 0], [2200, 1]], log: [[0, 0], [3000, 0], [4600, 1]] }, enter: 1500, after: 4400, hold: 10400, draw: tailArt,
        touch: { key: "k", min: 1, max: 6, step: 0.1, label: "Deviations from the average", hint: "Move the threshold", at: (s, b) => [tailBox(s, b).X(s.k), b.y + b.h * 0.2], of: (x, y, s, b) => { const { E } = tailBox(s, b); return (x - b.x) / b.w * 2 * E - E; }, text: (s) => figure.tail(s) + " beyond " + fixed(s.k, 1) + " deviations" } },
      { id: "line", kind: (s) => "The " + levelText(s.level) + " line", figure: figure.line, say: say.line, note: note.line, start: { level: 0.01 }, drive: { open: [[0, 0], [900, 0], [2600, 1, "line"]], count: [[0, 0], [3400, 0], [5400, 1, "line"]] }, enter: 1500, after: 3000, hold: 10400, draw: lineArt,
        touch: { key: "level", min: 0.001, max: 0.1, step: 0.001, label: "Share of bad days allowed", hint: "Lower the line, or raise it", at: (s, b) => [b.x + b.w - 8, lineBox(s, b).Y(-zOf(s.level) * s.sigma[DAYS - 1])], of: (x, y, s, b) => { const { zero, u } = lineBox(s, b); return 1 - math.cdf(Math.max(0, (y - zero) / u / s.sigma[DAYS - 1])); }, text: (s) => levelText(s.level) + " line, " + figure.line(s) } },
    ],
  });
})();
