(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, fixed, signed, rng, math, TONE } = L;
  const DAYS = 1000, VIEW = 250, ALPHA = 0.1, BETA = 0.87, CALM = 0.011, NU = 5, WILD = 50, NEAR = 2, WIDE = 2, YEAR = 252, SEED = "financial-7";
  const OMEGA = CALM * CALM * (1 - ALPHA - BETA);
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));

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
    for (let t = 0; t < DAYS; t++) {
      const r = t === day ? value : w.r[t];
      v = OMEGA + ALPHA * r * r + BETA * v;
      s[t + 1] = Math.sqrt(v);
    }
    return s;
  }
  const simple = (log) => Math.exp(log) - 1;
  const wildest = (r) => each(DAYS, (t) => t).sort((a, b) => Math.abs(r[b]) - Math.abs(r[a]) || a - b).slice(0, WILD);

  function company(w, u) {
    const at = Float64Array.from(w.key, (k, t) => (1 - u) * t + u * k), order = each(DAYS, (t) => t).sort((a, b) => at[a] - at[b] || a - b);
    const place = new Int32Array(DAYS), lit = new Uint8Array(DAYS + 2 * NEAR), links = [];
    order.forEach((t, i) => { place[t] = i; });
    for (const t of w.wild) lit[place[t] + NEAR] = 1;
    let count = 0, last = -1e9;
    for (let i = 0; i < DAYS; i++) if (lit[i + NEAR]) {
      let near = 0;
      for (let d = 1; d <= NEAR; d++) near += lit[i + NEAR - d] + lit[i + NEAR + d];
      if (near) count++;
      if (i - last <= NEAR) links.push([order[last], order[i]]);
      last = i;
    }
    return { place, count, links };
  }

  const spread = (r) => { const m = math.mean(r); return { m, sd: math.sd(r, m) }; };
  function beyond(r, p, k) {
    let n = 0;
    for (let t = 0; t < r.length; t++) if (Math.abs(r[t] - p.m) > k * p.sd) n++;
    return n;
  }
  const twoTails = (k) => 2 * (1 - math.cdf(k));
  function crossed(r, s, z) {
    const out = [];
    for (let t = 0; t < r.length; t++) if (r[t] < -z * s[t]) out.push(t);
    return out;
  }
  function zOf(p) {
    let a = 0, b = 8;
    for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (1 - math.cdf(c) > p) a = c; else b = c; }
    return (a + b) / 2;
  }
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

  function make(kit, seed = SEED) {
    const g = rng(seed), w = simulate(g);
    w.key = Float64Array.from({ length: DAYS }, () => g.uniform() * DAYS);
    w.wild = wildest(w.r);
    w.low = new Int32Array(DAYS);
    w.log = new Float64Array(DAYS + 1);
    w.top = 0;
    for (let t = 0; t < DAYS; t++) {
      w.low[t] = t && w.r[w.low[t - 1]] <= w.r[t] ? w.low[t - 1] : t;
      w.log[t + 1] = w.log[t] + w.r[t];
      w.top = Math.max(w.top, Math.abs(w.r[t]));
    }
    w.worst = w.low[DAYS - 1];
    w.end = w.r[w.worst];
    w.from = clamp(w.worst - 80, 0, DAYS - VIEW);
    w.sigma = band(w, -1, 0);
    w.p = spread(w.r);
    w.far = 0;
    for (const r of w.r) w.far = Math.max(w.far, Math.abs(r - w.p.m) / w.p.sd);
    w.tall = 0;
    for (let t = w.from; t < w.from + VIEW; t++) w.tall = Math.max(w.tall, Math.abs(w.r[t]), WIDE * w.sigma[t]);
    w.calm = Math.min(...w.sigma.slice(w.from, w.from + VIEW));
    w.full = company(w, 1);
    w.calmly = crossed(w.r, w.sigma, zOf(0.01));
    return w;
  }

  const per = (v, d = 1) => fixed(100 * v, d) + "%", days = (n) => n + (n === 1 ? " day" : " days");
  const levelText = (p) => { const v = 100 * p; return fixed(v, Math.abs(v - Math.round(v)) > 0.05 && v < 9.5 ? 1 : 0) + "%"; };
  const count = (v) => fixed(v, v < 9.95 && Math.abs(v - Math.round(v)) > 0.05 ? 1 : 0);
  const about = (v) => { const e = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return fixed(Math.round(v / e) * e, 0); };
  const pure = { DAYS, VIEW, ALPHA, BETA, OMEGA, CALM, NU, WILD, NEAR, WIDE, YEAR, SEED, band, simple, company, spread, beyond, twoTails, crossed, zOf, luck };

  const dayX = (b) => (t) => b.x + (t + 0.5) / DAYS * b.w;
  const ends = (p, b, a, c) => p.label("left", b.x, b.foot, a).label("right", b.x + b.w, b.foot, c, { align: "r" });

  const steps = {
    id: "steps", kind: (s) => (s.upto < 1 ? "The worst day so far" : "The worst day"), enter: 500, hold: 9400, after: 900,
    drive: { upto: [[150, 0], [2900, 1, "line"]], drop: [[3500, 0], [5200, 1, "line"]], zoom: [[5000, 0], [6200, 1]] },
    at(s) { s.head = Math.round(s.upto * (DAYS - 1)); s.pit = s.low[s.head]; },
    figure: (s) => per(simple(s.r[s.pit])),
    say(s) {
      const worst = s.r[s.pit] < 0 ? "The worst day lost " + per(-simple(s.r[s.pit])) + "." : "No day has lost yet.";
      return fixed(s.head + 1) + (s.head ? " steps" : " step") + " of one price. " + worst;
    },
    note: "Simulated. Drawn in logs, printed as a simple loss.",
    draw(p, s, b) {
      const X = dayX(b), hi = Math.max(...s.log), u1 = b.h / (hi - Math.min(...s.log)), P = (v) => b.y + (hi - v) * u1;
      const mid = b.y + b.h / 2, u = u1 * (b.h / 2 / (s.top * 1.08) / u1) ** s.zoom, thin = (b.phone ? 0.6 : 0.75) * p.z;
      const wave = (t) => ease(clamp(s.drop * 1.5 - 0.5 * t / DAYS, 0, 1));
      p.as("axis").hairline(b.x, mid, b.x + b.w, mid, { k: 0.17 * s.drop });
      p.as("days");
      for (let t = 0; t < DAYS; t++) {
        const d = wave(t), r = s.r[t], big = Math.abs(r) / s.top, on = t <= s.head ? 1 : 0;
        const y0 = mix(P(s.log[t]), mid, d), y1 = mix(P(s.log[t + 1]), mid - r * u, d);
        p.mark(X(t), y0, X(t), y1, thin, on * mix(1.1, 0.35 + 0.9 * big, d), on * mix(0.12, 0.03 + 0.5 * big * big, d), 0.4 * big, 0, 0);
      }
      const w = s.worst, m = ease(clamp(s.drop * 1.3, 0, 1)), y = mix(P(s.log[w + 1]), mid - s.end * u, wave(w));
      p.me(mix(X(s.head), X(w), m), mix(P(s.log[s.head + 1]), y, m));
      ends(p, b, "day 1", "day " + fixed(DAYS));
      p.label("worst", X(w) + 13 * p.z, y, per(simple(s.end)), { mid: true, fig: true, k: clamp(s.zoom * 2 - 1, 0, 1) });
    },
  };

  function pageOf(b) {
    const want = Math.sqrt(DAYS * b.w / b.h), off = (c) => Math.abs(Math.log(c / want));
    const cols = [20, 25, 40, 50, 100].reduce((a, c) => (off(c) < off(a) ? c : a)), cw = b.w / cols, ch = b.h / (DAYS / cols);
    return { cw, ch, R: Math.min(cw, ch) * 0.3, at: (i) => [b.x + (i % cols + 0.5) * cw, b.y + (Math.floor(i / cols) + 0.5) * ch] };
  }
  function railBox(b) {
    const m = b.phone ? 68 : b.W > 2000 ? 96 : 76;
    return [b.x + m, b.x + b.w - m, b.foot + (b.W > 2000 ? 11 : 8)];
  }
  const wildDays = {
    id: "company", kind: "Wild days with company", enter: 1800, hold: 10000, after: 1500, start: { mix: 0 },
    at(s) { s.now = company(s, s.mix); },
    figure: (s) => s.now.count + " of " + WILD,
    say(s) {
      if (s.mix < 0.005) return s.now.count + " of the 50 wildest days had another within two days.";
      if (s.mix > 0.995) return "Shuffled, " + s.now.count + " do. Not one return has changed.";
      return "Partly shuffled, " + s.now.count + " of the 50 still have company.";
    },
    note: "Read it like a page: every light is a day, the 50 wildest burn.",
    draw(p, s, b) {
      const g = pageOf(b), R = g.R, u = clamp(s.mix, 0, 1), bend = 0.06 * Math.sin(Math.PI * u);
      const cap = Math.abs(s.r[s.wild[WILD - 1]]), wild = new Uint8Array(DAYS);
      const hot = { r: R * 1.05 / p.z, core: 2.2, glow: b.W > 2000 ? 0.85 : 1.2, heat: 0.7 }, calm = { r: 1, core: 0, glow: 0, heat: 0 };
      for (const t of s.wild) wild[t] = 1;
      const where = (t) => {
        const [x0, y0] = g.at(t), [x1, y1] = g.at(s.full.place[t]), k = t % 2 ? bend : -bend;
        return [mix(x0, x1, u) - (y1 - y0) * k, mix(y0, y1, u) + (x1 - x0) * k];
      };
      p.as("days", { lag: 0.9, by: "x" });
      for (let t = 0; t < DAYS; t++) {
        const [x, y] = where(t), a = Math.min(1, Math.abs(s.r[t]) / cap);
        calm.r = Math.max(0.7, R * (0.3 + 0.55 * a)) / p.z;
        calm.core = 0.06 + 0.5 * a ** 1.6;
        p.point(x, y, wild[t] ? hot : calm);
      }
      p.as("links", { from: null, lag: 0.6 });
      const still = u < 0.01 || u > 0.99, w = Math.max(0.9, R * 0.28) / p.z;
      for (const [a, c] of s.now.links) {
        const [x0, y0] = where(a), [x1, y1] = where(c), k = Math.exp(-2 * Math.max(0, Math.hypot(x1 - x0, y1 - y0) / g.cw - NEAR - 0.2));
        if (Math.abs(y1 - y0) < g.ch * 0.6) p.beam(x0, y0, x1, y1, { core: 1.5 * k, glow: 0.8 * k, heat: 0.4, w });
        else if (still) p.beam(x0, y0, b.x + b.w, y0, { core: 1.5, glow: 0.8, heat: 0.4, w }).beam(b.x, y1, x1, y1, { core: 1.5, glow: 0.8, heat: 0.4, w });
      }
      const [mx, my] = where(s.worst), [x0, x1, y] = railBox(b);
      p.me(mx, my, { r: Math.max(3, R * 1.35) / p.z });
      p.as("rail", { from: null }).hairline(x0, y, x1, y, { k: b.bare ? 0 : 0.28 });
      p.label("left", b.x, b.foot, "in order", { hot: u < 0.5 }).label("right", b.x + b.w, b.foot, "shuffled", { align: "r", hot: u >= 0.5 });
    },
    touch: {
      key: "mix", min: 0, max: 1, step: 0.1, after: 2700, label: "Shuffle the days", hint: "Shuffle the days",
      at(s, b) { const [x0, x1, y] = railBox(b); return [mix(x0, x1, s.mix), y]; },
      of(x, y, s, b) { const [x0, x1] = railBox(b), u = (x - x0) / (x1 - x0); return u < 0.02 ? 0 : u > 0.98 ? 1 : u; },
      text: (s) => wildDays.figure(s) + " have company",
    },
  };

  const SIDE = { turn: 0.5, tilt: 1.15, units: 1, up: 0.5, low: 0.12, days: (q) => 1.05 - 0.35 * q };
  const FRONT = { turn: 1.08, tilt: 0.9, units: 0.55, up: 0.32, low: 0.08, days: (q) => 1.02 * q };
  function relief(b, top, lift) {
    const o = b.h > b.w ? FRONT : SIDE, turn = o.turn * lift, tilt = o.tilt * lift, half = b.h / 2, away = Math.sin(Math.PI * lift), far = 1 - 0.18 * away;
    const long = far * mix(1, o.days(b.h / b.w), lift * lift), unit = far * mix(1, o.units, lift * (2 - lift)) * half / top, up = far * o.up * b.h * Math.sin(tilt);
    const cx = b.x + b.w / 2, cy = b.y + half + (o.low * lift - 0.09 * away) * b.h, c = Math.cos(turn), n = Math.sin(turn), flat = Math.cos(tilt);
    const at = (x, v, h = 0) => {
      const g = long * (x - cx), q = unit * v;
      return [cx + g * c - q * n, cy - (g * n + q * c) * flat - h * up];
    };
    const back = (x, y, from) => {
      const [u0, y0] = at(from, 0), [u1, y1] = at(from, top), du = u1 - u0, dy = y1 - y0;
      return ((x - u0) * du + (y - y0) * dy) / (du * du + dy * dy) * top;
    };
    return { at, back };
  }
  function bandBox(s, b) {
    const top = s.tall * 1.12, X = (t) => b.x + (t - s.from + 0.5) / VIEW * b.w;
    return { ...relief(b, top, s.lift), top, X };
  }
  const bell = (z) => (1 + z * z / (NU - 2)) ** (-(NU + 1) / 2), REACH = 3.2, WEEK = 5;
  const breath = {
    id: "band", kind: "The band that breathes", enter: 1500, hold: 13000, after: 2500,
    drive: { open: [[700, 0], [3200, 1, "line"]], lift: [[5200, 0], [7800, 1]] },
    at(s) {
      if (s.value === undefined) s.value = s.end;
      s.sig = band(s, s.worst, s.value);
      s.next = simple(-WIDE * s.sig[s.worst + 1]);
    },
    figure: (s) => per(s.next),
    say: (s) => "After a day of " + (s.value > 0 ? "+" : "") + per(simple(s.value)) + ", the band reaches down to " + per(s.next) + ".",
    note: (s) => (s.lift > 0.5 ? "One curve a day, all of one area: calm days tall, wild days flat. Each" : "Two deviations. Each day\u2019s band")
      + " knows only the days before it.",
    draw(p, s, b) {
      const { at, X } = bandBox(s, b), last = s.from + VIEW, w = (b.phone ? 0.55 : clamp(b.w / VIEW * 0.16, 0.8, 1.5)) * p.z;
      const line = { tone: "ice", k: mix(0.78, 0.34, s.lift), w: (b.phone ? 0.95 : 1.25) * mix(1, 0.7, s.lift), upto: s.open }, low = mix(1, b.small ? 0.5 : 0.7, s.lift);
      const on = (t, z, sig) => at(X(t), z * sig[t], bell(z) * s.calm / sig[t]), edge = (q, sig) => each(VIEW, (i) => on(s.from + i, q * WIDE, sig));
      p.as("axis", { from: "rail" }).hairline(...at(b.x, 0), ...at(b.x + b.w, 0));
      p.as("days");
      for (let t = 0; t < DAYS; t++) {
        const seen = t >= s.from && t < last, r = t === s.worst ? s.value : s.r[t], big = Math.min(1, Math.abs(r) / s.tall);
        const x = seen ? X(t) : t < s.from ? b.x - 12 : b.x + b.w + 12;
        p.mark(...at(x, 0), ...at(x, r), w, seen ? (0.5 + 0.8 * big) * low : 0, seen ? 0.05 + 0.45 * big * big : 0, 0.5 * big, 0, 0);
      }
      p.as("ghost", { from: null });
      for (const q of [-1, 1]) p.path(edge(q, s.sigma), { tone: "ice", core: s.held ? 0.3 : 0, glow: 0, heat: 0, w: 0.6 });
      p.as("up", { from: null }).path(edge(1, s.sig), line);
      p.as("low", { from: null }).path(edge(-1, s.sig), line);
      p.as("veil", { from: null });
      const step = b.small ? 2.5 : 1, bright = b.small ? 2 * WEEK : WEEK, rows = b.small ? 18 : 22, zs = each(rows + 1, (j) => REACH * (2 * j / rows - 1)), high = zs.map(bell);
      const haze = zs.map((z) => (Math.abs(z - REACH / rows) < WIDE ? 0.085 : 0)), body = zs.map((z) => bell(z - REACH / rows));
      for (let i = 0; i < VIEW / step; i++) {
        const t = s.from + Math.floor(i * step), sd = s.sig[t], x = X(t), k = i * step <= VIEW * s.open ? 1 : 0;
        const week = i * step % bright ? 0.2375 : 1.425, sure = week * (0.25 + 0.75 * Math.min(1, s.calm / sd));
        let from = at(x, zs[0] * sd, high[0] * s.calm / sd);
        for (let j = 1; j <= rows; j++) {
          const to = at(x, zs[j] * sd, high[j] * s.calm / sd), core = k * mix(haze[j], sure * body[j], s.lift);
          p.mark(from[0], from[1], to[0], to[1], 0.6 * p.z, core, 0.14 * core, 0, 1, 0);
          from = to;
        }
      }
      p.as("crest", { from: null }).path(each(VIEW, (i) => on(s.from + i, 0, s.sig)), { tone: "ice", k: 0.85 * s.lift, w: b.phone ? 1 : 1.4 });
      const [x1, y1] = on(s.worst + 1, -WIDE, s.sig), arm = (b.phone ? 12 : 22) * p.z;
      p.as("next", { from: null }).beam(x1, y1, x1 + arm, y1, { tone: "ice", k: b.bare ? 0 : 0.85 * s.open, w: 1.1 });
      p.me(...at(X(s.worst), s.value));
      const word = per(s.next) + " the day after", aside = b.phone ? s.lift : 0, end = on(last - 1, -REACH, s.sig)[1];
      p.label("next", x1 + arm + 5, y1, word, { mid: true, tone: "ice", k: s.open * clamp(1 - 4 * aside, 0, 1) });
      p.label("after", b.x + b.w, y1 + 30, word, { tone: "ice", align: "r", k: clamp(4 * aside - 3, 0, 1) });
      p.label("left", b.x, mix(b.foot, at(b.x, 0)[1] + 8 + 0.02 * b.h, s.lift), "day " + fixed(s.from + 1));
      p.label("right", b.x + b.w, mix(b.foot, end + (b.phone ? 0.097 * b.h : 10), s.lift), "day " + fixed(last), { align: "r" });
    },
    touch: {
      key: "value", min: -0.12, max: 0.12, step: 0.005, back: true, after: 7900, label: "The worst day\u2019s return", hint: "Take the worst day and pull it",
      at(s, b) { const { at, X } = bandBox(s, b); return at(X(s.worst), s.value); },
      of(x, y, s, b) { const { back, top, X } = bandBox(s, b); return clamp(back(x, y, X(s.worst)), -0.98 * top, 0.98 * top); },
      text: (s) => per(simple(s.value)) + ", the day after " + breath.figure(s),
    },
  };

  const FLOOR = 0.3;
  function tailBox(s, b) {
    const E = clamp(Math.ceil(s.far + 0.2), 5, 12);
    return { E, X: (d) => b.x + (d + E) / (2 * E) * b.w };
  }
  const tail = {
    id: "tail", kind: (s) => "Beyond " + fixed(s.k, 1) + " deviations", enter: 1600, hold: 10800, after: 4500, start: { k: 4 },
    drive: { draw: [[1300, 0], [2400, 1]], log: [[3100, 0], [4800, 1]] },
    at(s) { s.seen = beyond(s.r, s.p, s.k); s.share = twoTails(s.k); },
    figure: (s) => ({ text: days(s.seen), tone: "amber" }),
    say(s) {
      const n = DAYS * s.share, years = 1 / s.share / YEAR;
      if (n >= 0.995) return "A normal curve allows " + count(n) + " such " + (count(n) === "1" ? "day" : "days") + " in 1,000.";
      return "A normal curve allows one such day in " + (years < 9.95 ? fixed(years, 1) : about(years)) + " years.";
    },
    note: "Both sides of the average. " + YEAR + " trading days a year.",
    draw(p, s, b) {
      const { E, X } = tailBox(s, b), size = b.phone ? 0.5 : 0.25, bins = Math.round(2 * E / size), base = b.y + b.h;
      const full = new Int32Array(bins), slot = new Int32Array(DAYS), row = new Int32Array(DAYS);
      for (let t = 0; t < DAYS; t++) {
        slot[t] = clamp(Math.floor(((s.r[t] - s.p.m) / s.p.sd + E) / size), 0, bins - 1);
        row[t] = ++full[slot[t]];
      }
      const most = Math.max(...full, DAYS * size * math.pdf(0)) * 1.05, log = (c) => (c <= FLOOR ? 0 : Math.log(c / FLOOR) / Math.log(most / FLOOR));
      const H = (c) => base - mix(c / most, log(c), s.log) * b.h, C = (t) => X(-E + (slot[t] + 0.5) * size);
      p.as("axis").hairline(b.x, base, b.x + b.w, base);
      for (const c of [1, 10, 100]) p.hairline(b.x, H(Math.min(c, most)), b.x + b.w, H(Math.min(c, most)), { k: c < most ? 0.1 * s.log : 0 });
      const dot = b.phone ? 1.7 : clamp(b.w / bins * 0.13, 1.6, 4) / p.z;
      const calm = { r: dot, core: 0.44, glow: 0.015, heat: 0 }, far = { tone: "amber", r: dot * 1.4, core: 2.4, glow: 1.8, heat: 0.8 };
      p.as("days", { lag: 0.7, by: "x" });
      for (let t = 0; t < DAYS; t++) p.point(C(t), H(row[t]), Math.abs(s.r[t] - s.p.m) > s.k * s.p.sd ? far : calm);
      const bell = each(181, (i) => {
        const d = E * (i / 90 - 1), c = DAYS * size * math.pdf(d);
        return [X(d), c < FLOOR * 0.9 && s.log > 0.5 ? NaN : H(Math.max(c, FLOOR * s.log))];
      });
      p.as("bell", { from: null }).path(bell, { tone: "ice", k: 0.8, w: b.phone ? 1 : 1.3, upto: s.draw });
      p.as("posts", { from: null });
      for (const q of [-1, 1]) p.hairline(X(q * s.k), b.y + b.h * 0.1, X(q * s.k), base, { k: 0.55 * s.draw, tone: "amber" });
      p.me(C(s.worst), H(row[s.worst]));
      const mark = E > 7 ? 4 : 2;
      for (let d = -Math.floor(E / mark) * mark; d <= E; d += mark) p.label("x" + d, X(d), b.foot, d ? signed(d, 0) : "average", { align: "c" });
      for (const c of [1, 10, 100]) {
        const up = H(c) - b.y > (b.W > 2000 ? 26 : 20);
        if (c < most) p.label("c" + c, b.x + b.w, H(c) + (up ? -3 : 3), days(c), { align: "r", up, quiet: true, k: s.log });
      }
      p.label("bell", X(-1.7) - (b.phone ? 6 : 10), H(DAYS * size * math.pdf(1.7)) - 4, "normal", { align: "r", tone: "ice", up: true, k: s.draw });
    },
    touch: {
      key: "k", min: 1, max: 6, step: 0.1, after: 4900, label: "Deviations from the average", hint: "Move the threshold",
      at: (s, b) => [tailBox(s, b).X(s.k), b.y + b.h * 0.24],
      of(x, y, s, b) { const { E } = tailBox(s, b); return (x - b.x) / b.w * 2 * E - E; },
      near: (x, y, s, b) => Math.abs(x - tailBox(s, b).X(s.k)) < 22 && y > b.y,
      text: (s) => tail.figure(s).text + " beyond " + fixed(s.k, 1) + " deviations",
    },
  };

  function lineBox(s, b) {
    const up = Math.max(...s.r), head = b.phone ? 44 : 62 * (b.W > 2000 ? 1.5 : 1), u = (b.h - head) / (up - s.end) * 0.99, zero = b.y + head + up * u;
    return { zero, u, Y: (v) => zero - v * u };
  }
  function free(s, room, edge) {
    for (let t = DAYS - 1 - edge; t > room; t -= 5) if (!s.calmly.some((d) => d > t - room - edge / 2 && d < t + edge / 2)) return t;
    return DAYS - 1 - edge;
  }
  const line = {
    id: "line", kind: (s) => "Below the " + levelText(s.level) + " line", enter: 1600, hold: 11000, after: 3000, start: { level: 0.01 },
    drive: { open: [[1000, 0], [2800, 1, "line"]], count: [[3600, 0], [5800, 1, "line"]] },
    at(s) { s.z = zOf(s.level); s.out = crossed(s.r, s.sigma, s.z); s.luck = luck(DAYS, s.level); },
    figure: (s) => ({ text: days(s.out.length), tone: "amber" }),
    say(s) {
      const may = count(DAYS * s.level);
      return "The line allows " + may + (may === "1" ? " day" : " days") + " in 1,000. " + (s.out.length || "None") + " crossed it.";
    },
    note: (s) => "95% of the time luck alone gives " + s.luck[0] + " to " + s.luck[1] + ". The line assumes normal shocks.",
    draw(p, s, b) {
      const X = dayX(b), { zero, Y } = lineBox(s, b), hit = new Uint8Array(DAYS), big = b.W > 2000;
      for (const t of s.out) hit[t] = 1;
      p.as("axis").hairline(b.x, zero, b.x + b.w, zero);
      p.as("days");
      for (let t = 0; t < DAYS; t++) {
        const r = s.r[t];
        if (hit[t] && s.open * DAYS >= t) p.mark(X(t), zero, X(t), Y(r), (b.phone ? 0.9 : 1.3) * p.z, 2.2, 1.1, 0.7, TONE.amber, 0);
        else p.mark(X(t), zero, X(t), Y(r), (b.phone ? 0.5 : 0.65) * p.z, r < 0 ? 0.36 : 0.14, 0.01, 0, 0, 0);
      }
      const step = Math.max(1, Math.floor(DAYS / (b.w / 2))), low = each(Math.ceil(DAYS / step), (i) => [X(i * step), Y(-s.z * s.sigma[i * step])]);
      p.as("low", { from: "bell" }).path(low, { tone: "ice", k: 0.74, w: b.phone ? 0.95 : 1.25, upto: s.open });
      const [a, c] = s.luck, n = s.out.length, pitch = Math.min((b.phone ? 9 : 15) * p.z, b.w / (Math.max(n, c) + 3)), at = (i) => b.x + (i + 0.5) * pitch;
      const y = b.y + 4, tall = (b.phone ? 14 : 22) * p.z, under = y + tall + 6 * p.z, want = b.x + DAYS * s.level * pitch, side = b.x + (c + 0.1) * pitch;
      p.as("luck", { from: null }).mark(b.x + (a - 0.1) * pitch, under, side, under, 1.2 * p.z, 0.75 * s.count, 0.06 * s.count, 0, 1, 0);
      p.mark(want, y - 5, want, under + 5, 0.7 * p.z, 1.1 * s.count, 0.1 * s.count, 0, 1, 0);
      p.as("tally", { from: null });
      s.out.forEach((t, i) => {
        const d = ease(clamp(s.count * 1.7 - 0.7 * i / n, 0, 1)), x = mix(X(t), at(i), d);
        p.mark(x, mix(zero, y, d), x, mix(Y(s.r[t]), y + tall, d), (b.phone ? 1.1 : 1.7) * p.z, d ? 1.7 : 0, d ? 0.5 : 0, 0.5, TONE.amber, 0);
      });
      p.me(X(s.worst), Y(s.end));
      const beside = b.x + b.w - side > (big ? 170 : 128), luckText = "luck gives " + a + " to " + c;
      if (beside) p.label("luck", side + 8, under, luckText, { mid: true, tone: "ice", k: s.count });
      else p.label("luck", side, under + 5, luckText, { align: "r", tone: "ice", k: s.count });
      const room = Math.ceil((b.phone ? 66 : big ? 112 : 82) / b.w * DAYS), spot = free(s, room, Math.ceil(24 / b.w * DAYS));
      const deep = Math.max(...each(room + 1, (i) => Y(Math.min(-s.z * s.sigma[spot - i], s.r[spot - i]))));
      p.label("line", X(spot), deep + 7, "the " + levelText(s.level) + " line", { align: "r", tone: "ice", k: s.open });
      ends(p, b, "day 1", "day " + fixed(DAYS));
    },
    touch: {
      key: "level", min: 0.001, max: 0.1, step: 0.001, after: 5900, label: "Share of bad days allowed", hint: "Lower the line, or raise it",
      at: (s, b) => [b.x + b.w, lineBox(s, b).Y(-s.z * s.sigma[DAYS - 1])],
      of(x, y, s, b) { const { zero, u } = lineBox(s, b); return 1 - math.cdf(Math.max(0, (y - zero) / u / s.sigma[DAYS - 1])); },
      near(x, y, s, b) { const t = clamp(Math.floor((x - b.x) / b.w * DAYS), 0, DAYS - 1); return Math.abs(y - lineBox(s, b).Y(-s.z * s.sigma[t])) < 16; },
      text: (s) => levelText(s.level) + " line, " + line.figure(s).text + " below it",
    },
  };

  const film = { title: "Financial econometrics", poster: "band", make, pictures: [steps, wildDays, breath, tail, line], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("financial", film);
})();
