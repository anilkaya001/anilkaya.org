(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, fixed, signed, rng, math } = L;
  const DAYS = 160, MORE = 100, PHI = 0.8, LAGS = 24, FAN = 24, MAY = 36, KEEP = 0.95, SEED = "forecast-205";
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  function walk(e, keep) {
    const y = Float64Array.from(e);
    for (let t = 1; t < y.length; t++) y[t] += keep * y[t - 1];
    return y;
  }
  function memory(y, n, lags) {
    let mu = 0;
    for (let t = 0; t < n; t++) mu += y[t];
    mu /= n;
    const c = new Float64Array(lags + 1);
    for (let k = 0; k <= lags; k++) {
      let s = 0;
      for (let t = k; t < n; t++) s += (y[t] - mu) * (y[t - k] - mu);
      c[k] = s / n;
    }
    return { n, mu, c0: c[0], r: Float64Array.from(c, (v) => v / c[0]), band: 1.96 / Math.sqrt(n) };
  }
  function fit(y, n) {
    const m = memory(y, n, 1), r = m.r[1];
    return { mu: m.mu, r, s: Math.sqrt(m.c0 * (1 - r * r)) };
  }
  const ahead = (f, today, h) => ({
    mean: f.mu + f.r ** h * (today - f.mu),
    sd: f.s * Math.sqrt((1 - f.r ** (2 * h)) / (1 - f.r * f.r)),
  });
  function lost(m) {
    for (let k = 1; k < m.r.length; k++) if (Math.abs(m.r[k]) < m.band) return k;
    return m.r.length;
  }
  function zOf(level) {
    let a = 0, b = 8;
    for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (2 * math.cdf(c) - 1 < level) a = c; else b = c; }
    return (a + b) / 2;
  }

  function promises(y) {
    const at = new Float64Array(MORE), sd = new Float64Array(MORE), miss = new Float64Array(MORE);
    for (let i = 0; i < MORE; i++) {
      const n = DAYS + i, a = ahead(fit(y, n), y[n - 1], 1);
      at[i] = a.mean; sd[i] = a.sd; miss[i] = y[n] - a.mean;
    }
    return { at, sd, miss };
  }
  function kept(p, z) {
    let n = 0;
    for (let i = 0; i < p.miss.length; i++) if (Math.abs(p.miss[i]) <= z * p.sd[i]) n++;
    return n;
  }

  function make(kit, seed = SEED) {
    const g = rng(seed), e = g.normals(DAYS + MORE), may = each(MAY, () => new Float64Array(FAN + 1));
    e[0] /= Math.sqrt(1 - PHI * PHI);
    const y = walk(e, PHI), mem = memory(y, DAYS, LAGS), f = fit(y, DAYS), p = promises(y);
    for (const path of may) for (let h = 1; h <= FAN; h++) path[h] = f.r * path[h - 1] + f.s * g.normal();
    let top = Math.abs(f.mu) + 2.9 * ahead(f, f.mu, FAN).sd;
    for (const v of y) top = Math.max(top, 1.04 * Math.abs(v));
    return { e: e.subarray(0, DAYS), y, may, mem, f, p, top, end: y[DAYS - 1], z95: zOf(0.95), most: Math.max(...p.sd) };
  }

  const days = (n) => n + (n === 1 ? " day" : " days");
  const lagOf = (s) => clamp(Math.round(s.lag), 1, LAGS);
  function tomorrowOf(s, today) {
    const a = ahead(s.f, today, 1), half = s.z95 * a.sd;
    return { lo: a.mean - half, hi: a.mean + half, mid: a.mean };
  }
  const pure = { DAYS, MORE, LAGS, FAN, MAY, PHI, SEED, walk, memory, fit, ahead, lost, zOf, promises, kept, lagOf, tomorrowOf };

  const fine = (b) => (b.phone ? 0.8 : 1);
  const level = (s, b, top = s.top) => (v) => b.y + b.h / 2 - v / top * (b.h / 2);
  const chars = (b) => (b.phone ? 6.2 : b.W > 2000 ? 8.4 : 6.6);
  function railBox(b, left, right) {
    const c = chars(b);
    return [b.x + left.length * c + 22, b.x + b.w - right.length * c - 22, b.foot + 8 * (b.W > 2000 ? 1.4 : 1)];
  }
  function rail(p, b, left, right, stops, hot) {
    const [x0, x1, y] = railBox(b, left, right), h = 3 * p.z;
    p.as("rail", { from: null }).hairline(x0, y, x1, y, { k: b.bare ? 0 : 0.26 });
    for (const u of stops || []) p.hairline(mix(x0, x1, u), y - h, mix(x0, x1, u), y + h, { k: b.bare ? 0 : 0.34 });
    p.label("left", b.x, b.foot, left, { hot: hot === 0 }).label("right", b.x + b.w, b.foot, right, { align: "r", hot: hot === 1 });
  }
  const onRail = (key, lo, hi, left, right) => ({
    key, min: lo, max: hi,
    at(s, b) { const [x0, x1, y] = railBox(b, left, right); return [mix(x0, x1, (s[key] - lo) / (hi - lo)), y]; },
    of(x, y, s, b) { const [x0, x1] = railBox(b, left, right); return lo + (x - x0) / (x1 - x0) * (hi - lo); },
  });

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

  function parts(p, s, b, before, X, Y, lit, o) {
    const { mu, r } = s.f, w = b.phone ? 0.6 : 0.85, keeps = (v) => mu + r * (v - mu);
    p.as("kept", o);
    before.forEach((v, t) => p.beam(X(t), Y(mu), X(t), Y(keeps(v)), { tone: "ice", w, core: lit(t) * (0.12 + 0.7 * Math.abs(keeps(v) - mu) / s.top), glow: 0, heat: 0 }));
    p.as("reach", o);
    before.forEach((v, t) => p.beam(X(t), Y(keeps(v)), X(t), Y(s.y[t]), { w, core: lit(t) * (0.1 + 0.5 * Math.abs(s.y[t] - keeps(v)) / s.top), glow: 0, heat: 0 }));
  }

  const series = {
    id: "series", kind: (s) => "Day " + (Math.round(s.upto * (DAYS - 1)) + 1), enter: 600, hold: 6800, after: 2500,
    drive: { upto: [[150, 0], [2900, 1, "line"]] },
    figure: (s) => signed(s.y[Math.round(s.upto * (DAYS - 1))], 1),
    say: () => "Each day keeps something of the day before.",
    note: "Simulated, with 0.8 kept. Blue is what a day keeps, white is chance.",
    draw(p, s, b) {
      const X = (t) => b.x + t / (DAYS - 1) * b.w, Y = level(s, b), mu = s.f.mu;
      const end = s.upto * (DAYS - 1), k = Math.floor(end), v = k < DAYS - 1 ? mix(s.y[k], s.y[k + 1], end - k) : s.y[k];
      p.as("mean").hairline(b.x, Y(mu), b.x + b.w, Y(mu));
      p.as("line").path(each(DAYS, (t) => [X(t), Y(s.y[t])]), { upto: s.upto, k: 0.52, w: fine(b) });
      parts(p, s, b, each(DAYS, (t) => (t ? s.y[t - 1] : mu)), X, Y, (t) => (t <= end ? 1 : 0));
      p.as("days");
      for (let t = 0; t < DAYS; t++) p.point(X(t), Y(s.y[t]), { r: b.phone ? 1.1 : 1.6, core: t <= end ? 1.1 : 0, glow: 0 });
      p.me(X(end), Y(v));
      p.label("left", b.x, b.foot, "day 1").label("right", b.x + b.w, b.foot, "day " + DAYS, { align: "r" });
      const calm = quiet(each(DAYS, (t) => Y(s.y[t])), X, Y(mu), b.W > 2000 ? 66 : 48);
      if (calm) p.label("mean", calm.x, Y(mu) + (calm.up ? -6 : 6), "average", { align: "c", up: calm.up, quiet: true });
    },
  };

  const tall = (b) => b.w < b.h * 1.25;
  const cloudBox = (b, side) => (tall(b)
    ? { x: b.x, y: b.y, w: b.w, h: mix(b.h, b.h * 0.42, side) }
    : { x: b.x, y: b.y, w: mix(b.w, Math.min(b.h * 1.05, b.w * 0.36), side), h: b.h });
  function cloud(p, s, b, side) {
    const c = cloudBox(b, side), Y = level(s, c), X = (v) => c.x + c.w / 2 + v / s.top * (c.w / 2);
    const mu = s.f.mu, r = s.mem.r[lagOf(s)], k = Math.min(LAGS, Math.floor(s.lag)), fr = Math.min(1, s.lag - k);
    const before = (t) => mix(s.y[t - k], s.y[Math.max(0, t - k - 1)], fr);
    p.as("mean").hairline(c.x, Y(mu), c.x + c.w, Y(mu));
    p.as("upright", { from: side ? undefined : null }).hairline(X(mu), c.y, X(mu), c.y + c.h, { k: 0.12 });
    const was = each(DAYS, (t) => (t >= s.lag ? before(t) : mu)), o = { lag: 0.5, by: "x" };
    parts(p, { f: { mu, r }, y: s.y, top: s.top }, b, was, (t) => X(was[t]), Y, (t) => (t >= s.lag ? 0.6 * (1 - side) : 0), o);
    p.as("days", o);
    was.forEach((v, t) => p.point(X(v), Y(s.y[t]), { r: b.phone ? 1.5 : 2.2, core: t >= s.lag ? 1 : 0, glow: t >= s.lag ? 0.12 : 0 }));
    const most = s.top * 0.97 - Math.abs(mu), cut = Math.min(most, r ? most / Math.abs(r) : most), n = DAYS - 1;
    const line = each(n + 1, (i) => { const v = cut * (2 * i / n - 1); return [X(mu + v), Y(mu + r * v)]; });
    p.as("fit", { from: side ? undefined : "line" }).path(line, { tone: "ice", k: 0.7, w: b.phone ? 1 : 1.3 });
    return [X(before(DAYS - 1)), Y(s.y[DAYS - 1]), c];
  }

  const BACK = "1 day back", FAR = String(LAGS);
  const past = {
    id: "past", kind: "What yesterday says", enter: 1700, hold: 9000, after: 1500, start: { lag: 1 },
    figure: (s) => fixed(s.mem.r[lagOf(s)], 2),
    say(s) {
      const k = lagOf(s), r = s.mem.r[k];
      if (Math.abs(r) < s.mem.band) return "After " + days(k) + ", what is left cannot be told from noise.";
      if (r < 0) return "After " + days(k) + " a day\u2019s distance has changed its sign.";
      return "On average " + fixed(r, 2) + " of a day\u2019s distance is left " + (k === 1 ? "one day" : days(k)) + " later.";
    },
    note: "No point changed its height. Only the axis under it did.",
    draw(p, s, b) {
      const [x, y, c] = cloud(p, s, b, 0), k = lagOf(s), mu = s.f.mu;
      p.me(x, y);
      p.label("across", c.x + c.w, level(s, c)(mu) + 5, k === 1 ? "the day before" : k + " days before", { align: "r" });
      p.label("up", c.x + c.w / 2 + mu / s.top * c.w / 2 + 8, c.y, "each day");
      rail(p, b, BACK, FAR, each(LAGS, (i) => i / (LAGS - 1)));
    },
    touch: {
      ...onRail("lag", 1, LAGS, BACK, FAR), step: 1, label: "Days back", hint: "Slide further back",
      text: (s) => days(lagOf(s)) + " back, " + past.figure(s),
    },
  };

  const LOW = 0.36;
  function bars(b) {
    const c = cloudBox(b, 1), q = tall(b)
      ? { x: b.x, y: b.y + b.h * 0.49, w: b.w, h: b.h * 0.51 }
      : { x: c.x + c.w + b.w * 0.05, y: b.y, w: b.w * 0.95 - c.w, h: b.h };
    const base = q.y + q.h / (1 + LOW);
    return { q, base, X: (k) => q.x + (k - 0.5) / LAGS * q.w, Y: (r) => base - r * q.h / (1 + LOW) };
  }
  const first = (s, keep) => memory(walk(s.e, keep), DAYS, 1).r[1];
  function keeping(s, r) {
    let a = 0, b = KEEP;
    for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (first(s, c) < r) a = c; else b = c; }
    return (a + b) / 2;
  }
  const recall = {
    id: "memory", kind: "Memory, day by day", enter: 1300, hold: 11000, after: 4700, start: { side: 1, keep: PHI },
    drive: { lag: [[1400, 1], [5000, LAGS, "line"]] },
    at(s) {
      if (s.keep === PHI) return;
      s.y = walk(s.e, s.keep);
      s.mem = memory(s.y, DAYS, LAGS);
      s.f = fit(s.y, DAYS);
      s.top = Math.max(s.top, 1.04 * Math.max(...s.y.map(Math.abs)));
    },
    figure: (s) => days(Math.min(lost(s.mem), LAGS)),
    say(s) {
      const k = lost(s.mem), kept = s.keep < 0.005 ? "nothing" : fixed(s.keep, 2);
      if (s.held) return "Keep " + kept + " of each day: " + (k > LAGS ? "above the noise for all " + days(LAGS) : "lost in noise after " + days(k)) + ".";
      if (k > LAGS) return "After " + days(LAGS) + " the memory still stands above noise.";
      return "After " + days(k) + " the memory cannot be told from noise.";
    },
    note: (s) => (s.held ? "The same shocks. Only what a day keeps has changed." : "Dashed: a series without memory stays inside 95% of the time."),
    draw(p, s, b) {
      const { q, base, X, Y } = bars(b), gone = Math.min(LAGS, lost(s.mem)), band = s.mem.band;
      cloud(p, s, b, s.side);
      p.as("axis", { from: null }).hairline(q.x, base, q.x + q.w, base);
      p.as("noise", { from: null });
      for (const v of [band, -band]) p.dash(q.x, Y(v), q.x + q.w, Y(v), { core: 0.3, glow: 0, w: 0.5 });
      p.as("bars", { from: null });
      for (let k = 1; k <= LAGS; k++) {
        const r = s.mem.r[k], a = Math.abs(r), up = clamp(s.lag - k + 1, 0, 1), far = a >= band, y = mix(base, Y(r), up), on = up ? 1 : 0;
        const bar = far ? { core: 0.35 + 1.5 * a, glow: 0.5 * a, heat: 0.7 * a } : { core: 0.24, glow: 0, heat: 0 };
        const tip = far ? { core: 0.5 + 1.6 * a, glow: 0.9 * a, heat: 0.8 } : { core: 0.4, glow: 0, heat: 0 };
        p.beam(X(k), base, X(k), y, { ...bar, w: b.phone ? 1.5 : 2.1, core: bar.core * on, glow: bar.glow * on });
        p.point(X(k), y, { ...tip, r: b.phone ? 2.4 : 3.6, core: tip.core * on, glow: tip.glow * on });
      }
      const law = each(LAGS, (i) => [X(i + 1), Y(s.f.r ** (i + 1))]), upto = clamp((s.lag - 1) / (LAGS - 1), 0.001, 1);
      p.as("curve", { from: null }).path(law, { tone: "ice", k: 0.62, w: b.phone ? 0.9 : 1.2, upto });
      const m = Math.min(s.lag, gone), i = Math.floor(m), r = mix(s.mem.r[i], s.mem.r[Math.min(LAGS, i + 1)], m - i);
      p.me(X(m), Y(r));
      for (const k of [1, 6, 12, 18, 24]) p.label("l" + k, X(k), b.foot, k === 1 ? "1 day" : String(k), { align: "c" });
      p.label("noise", q.x + q.w, Y(-band) + 5, "noise", { align: "r", quiet: true });
      const rule = fixed(s.f.r, 2) + " to the power of the days";
      p.label("curve", X(4.4) + 6, Y(Math.max(band, s.f.r ** 4.4)) - 5, rule, { tone: "ice", up: true, k: clamp((s.lag - 8) / 6, 0, 1) });
    },
    touch: {
      key: "keep", min: 0, max: KEEP, step: 0.05, after: 5600, label: "What a day keeps", hint: "Pull the first bar up, or down",
      at(s, b) { const { X, Y } = bars(b); return [X(1), Y(s.mem.r[1])]; },
      of(x, y, s, b) { const { base, Y } = bars(b); return keeping(s, (base - y) / (base - Y(1))); },
      text: (s) => "keeps " + fixed(s.keep, 2) + ", noise after " + recall.figure(s),
    },
  };

  function fanBox(b) {
    const back = b.phone ? 18 : 32, pitch = b.w / (back + FAN), x0 = b.x + back * pitch;
    return { back, pitch, x0, X: (t) => x0 + (t - DAYS + 1) * pitch };
  }
  const SIDE = { turn: -0.5, tilt: 1.2, units: 1, up: 0.5, low: 0.075, past: 1, days: (q) => 1.05 - 0.35 * q };
  const FRONT = { turn: -1.3, tilt: 0.8, units: 0.46, up: 0.4, low: 0.03, past: 0.3, days: (q) => 1.26 * q };
  const viewOf = (b) => (b.h > b.w ? FRONT : SIDE);
  function relief(s, b, lift) {
    const o = viewOf(b), turn = o.turn * lift, tilt = o.tilt * lift, half = b.h / 2, away = Math.sin(Math.PI * lift), far = 1 - 0.18 * away;
    const days = far * mix(1, o.days(b.h / b.w), lift * lift), unit = far * mix(1, o.units, lift * (2 - lift)) * half / s.top, up = far * o.up * b.h * Math.sin(tilt);
    const cx = b.x + b.w / 2, cy = b.y + half + (o.low * lift - 0.09 * away) * b.h, c = Math.cos(turn), n = Math.sin(turn), flat = Math.cos(tilt);
    const at = (x, v, h = 0) => {
      const g = days * (x - cx), q = unit * v;
      return [cx + g * c - q * n, cy - (g * n + q * c) * flat - h * up];
    };
    const back = (x, y, from) => {
      const [u0, y0] = at(from, 0), [u1, y1] = at(from, 1), du = u1 - u0, dy = y1 - y0;
      return ((x - u0) * du + (y - y0) * dy) / (du * du + dy * dy);
    };
    return { at, back };
  }
  const bell = (z) => Math.exp(-0.5 * z * z);
  function field(p, s, b, today, after) {
    const { back, pitch, x0, X } = fanBox(b), lift = after ? 0 : s.lift, { at } = relief(s, b, lift), f = s.f, T = DAYS - 1, first = T - back;
    const old = mix(1, viewOf(b).past, lift), seen = after ? clamp(s.gate, 0, 1) : 1;
    const val = (t) => (t === T ? today : s.y[t]), dim = after ? 0.62 : 1, w = b.phone ? 0.5 : 0.65;
    const one = ahead(f, today, 1).sd, high = (z, sd) => bell(z) * Math.min(1, one / sd);
    p.as("mean").hairline(...at(b.x, f.mu), ...at(b.x + b.w, f.mu));
    p.as("days");
    for (let t = 0; t < DAYS; t++) p.point(...at(X(Math.max(first - 2, t)), val(t)), { r: b.phone ? 1.3 : 1.9, core: t >= first ? 1.1 * old : 0, glow: 0 });
    p.as("past", { from: after ? undefined : "fit" }).path(each(back + 1, (i) => at(X(first + i), val(first + i))), { k: 0.54 * old, w: fine(b) });
    const fair = (b.phone ? 3.4 : 5) * p.z, per = Math.max(3, Math.round(pitch / fair)), cols = FAN * per, rows = b.phone ? 24 : 30;
    const zs = each(rows + 1, (j) => -3 + 6 * j / rows), highs = zs.map(bell), body = zs.map((z, j) => bell(-3 + 6 * (j - 0.5) / rows));
    p.as("fan", { from: after ? undefined : null, lag: after ? 0 : 0.7, by: "x" });
    for (let i = 1; i <= cols; i++) {
      const x = x0 + i * pitch / per, a = ahead(f, today, i / per), lit = clamp(s.open * (cols + 12) - i, 0, 12) / 12 * dim;
      const light = pitch / per / fair * mix(1, i < per ? 0 : i % per ? 0.35 : 1.8, lift), sure = one / a.sd;
      const slice = (j) => at(x, a.mean + zs[j] * a.sd, highs[j] * Math.min(1, sure));
      let [u0, y0] = slice(0);
      for (let j = 1; j <= rows; j++) {
        const [u1, y1] = slice(j), d = body[j] * Math.min(1.2, sure) * lit * light;
        const on = Math.min(y0, y1) > b.y - 12 && Math.max(y0, y1) < b.y + b.h + 8 ? d : 0;
        p.mark(u0, y0, u1, y1, (b.phone ? 0.8 : 0.95) * p.z, 0.72 * on, 0.05 * on, 0, 1, 0);
        u0 = u1; y0 = y1;
      }
    }
    const thin = (b.phone ? 0.1 : 0.17) * (after ? 0.35 : 1 - lift), day = each(FAN + 1, (h) => ahead(f, today, h));
    const could = (path, h) => {
      const [u, y] = at(X(T + h), day[h].mean + path[h], h ? high(path[h] / day[h].sd, day[h].sd) : 0);
      return [u, clamp(y, b.y - 14, b.y + b.h + 8)];
    };
    p.as("may", { from: after ? undefined : null });
    for (const path of s.may) for (let h = 1, was = could(path, 0); h <= FAN; h++) {
      const now = could(path, h);
      p.beam(...was, ...now, { w, core: thin * clamp(s.open * (FAN + 3) - h, 0, 1), glow: 0, heat: 0 });
      was = now;
    }
    const ridge = (h, z) => { const a = ahead(f, today, h); return at(X(T + h), a.mean + z * a.sd, high(z, a.sd) * Math.min(1, h)); };
    const crest = each(FAN * 4 - 3, (i) => ridge(1 + i / 4, 0)), line = { tone: "ice", k: 0.8 * s.open * dim, w: b.phone ? 1 : 1.4 };
    p.as("curve").beam(...at(x0, today), ...crest[0], { ...line, k: line.k * mix(1, 0.3, lift) }).path(crest, line);
    p.as("edge", { from: after ? undefined : null });
    const along = (u) => lift + (FAN - lift) * mix(u * u, u, lift);
    for (const q of [-s.z95, s.z95]) {
      p.path(each(49, (i) => ridge(along(i / 48), q)), { tone: "ice", core: 0.42 * s.open * dim, glow: 0, heat: 0, w: 0.55 });
    }
    const [left, mean] = at(b.x, f.mu), [now, root] = at(x0, today), [last, floor] = at(X(T + FAN), day[FAN].mean);
    p.label("mean", left, mean - 6, "average", { quiet: true, up: true, k: seen * clamp(1 - 4 * lift, 0, 1) });
    p.label("level", left - 8 * p.z, mean, "average", { quiet: true, align: "r", mid: true, k: b.small ? 0 : clamp(4 * lift - 3, 0, 1) });
    p.label("now", now, mix(b.foot, root + 16, lift), "today", { align: "c", hot: true });
    p.label("right", mix(b.x + b.w, last + 32, lift), mix(b.foot, floor + 16, lift), "in " + FAN + " days", { align: "r" });
    const rise = clamp(at(0, day[3].mean + s.z95 * day[3].sd)[1], b.y + 12, b.y + b.h - 12);
    const room = clamp((root - rise - 20) / 12, 0, 1), flat = clamp(1 - 4 * lift, 0, 1);
    p.label("edge", X(T + 3) - 9, rise, "95% range", { align: "r", mid: true, tone: "ice", k: seen * s.open * flat * room });
    return { X, Y: (v) => at(0, v)[1], T };
  }

  const fan = {
    id: "fan", kind: "Tomorrow, before it comes", enter: 1200, hold: 11800, after: 1900,
    drive: { open: [[500, 0], [2600, 1]], lift: [[4400, 0], [6800, 1]] },
    at(s) { if (s.today === undefined) s.today = s.end; s.next = tomorrowOf(s, s.today); },
    figure: (s) => signed(s.next.mid, 1),
    say: (s) => (s.held
      ? "Today at " + signed(s.today, 1) + " puts tomorrow between " + signed(s.next.lo, 1) + " and " + signed(s.next.hi, 1) + "."
      : "The forecast fades to the average while the doubt opens."),
    note: (s) => (s.lift > 0.5 ? "Each day\u2019s bell holds all its chance: the wider, the lower." : MAY + " futures the model allows.")
      + " The estimate\u2019s own error is left out.",
    draw(p, s, b) {
      field(p, s, b, s.today, false);
      p.me(...relief(s, b, s.lift).at(fanBox(b).x0, s.today));
    },
    touch: {
      key: "today", min: -5, max: 5, step: 0.2, back: true, after: 6900, label: "Today\u2019s value", hint: "Take today and lift it",
      at: (s, b) => relief(s, b, s.lift).at(fanBox(b).x0, s.today),
      of: (x, y, s, b) => relief(s, b, s.lift).back(x, y, fanBox(b).x0),
      text: (s) => "today " + signed(s.today, 1) + ", tomorrow " + fan.figure(s),
    },
  };

  const came = {
    id: "tomorrow", kind: "Tomorrow", enter: 1100, hold: 9400, after: 2200, start: { open: 1 },
    drive: { gate: [[600, 0], [1200, 1]], day: [[1400, 0], [2200, 1], [3500, 1], [7900, FAN - 1, "line"]] },
    at(s) { s.next = tomorrowOf(s, s.end); s.inside = s.y[DAYS] >= s.next.lo && s.y[DAYS] <= s.next.hi; },
    figure: (s) => ({ text: signed(s.y[DAYS], 1), tone: s.inside ? "" : "amber" }),
    say: (s) => "Tomorrow came at " + signed(s.y[DAYS], 1) + ", " + (s.inside ? "inside" : "outside") + " the 95% range.",
    note: "The days after it are one path, not more tests.",
    draw(p, s, b) {
      const { X, Y, T } = field(p, s, b, s.end, true), k = Math.floor(s.day), v = mix(s.y[T + k], s.y[Math.min(T + FAN, T + k + 1)], s.day - k);
      const g = clamp(s.gate, 0, 1), x = X(T + 1), tick = (b.phone ? 4 : 7) * p.z, { lo, hi } = s.next;
      const o = { tone: "ice", k: 0.85 * g, w: b.phone ? 1.1 : 1.6 }, word = { tone: "ice", align: "r", mid: true, k: g };
      p.as("gate", { from: null }).beam(x, Y(lo), x, mix(Y(lo), Y(hi), g), o);
      for (const q of [lo, hi]) p.beam(x - tick, Y(q), x + tick, Y(q), o);
      p.as("came", { from: null }).path(each(FAN, (i) => [X(T + i), Y(s.y[T + i])]), { upto: s.day / (FAN - 1), k: 0.6, w: fine(b) * 1.1 });
      p.as("arrived", { from: null });
      for (let i = 1; i < FAN; i++) p.point(X(T + i), Y(s.y[T + i]), { r: b.phone ? 1.3 : 1.9, core: i <= k ? 1.1 : 0, glow: 0 });
      p.me(X(T + s.day), Y(v));
      p.label("hi", x - tick - 6, Y(hi), signed(hi, 1), word).label("lo", x - tick - 6, Y(lo), signed(lo, 1), word);
    },
  };

  const PLAIN = 3.4;
  const promise = {
    id: "promise", kind: "A hundred forecasts, one day ahead", enter: 1700, hold: 10400, after: 3300, start: { level: 0.95 },
    drive: { flat: [[2300, 0], [3700, 1]] },
    at(s) { s.z = zOf(s.level); s.kept = kept(s.p, s.z); },
    figure: (s) => s.kept + " of " + MORE,
    say: (s) => "Each forecast promised " + fixed(100 * s.level, 0) + "%. Of " + MORE + ", " + s.kept + " kept it.",
    note: "Each forecast saw only the days before it.",
    draw(p, s, b) {
      const n = MORE, X = (i) => b.x + (i + 0.5) / n * b.w, Y = level(s, b, mix(s.top, PLAIN * s.most, s.flat)), wide = clamp(b.w / n * 0.17, 0.6, 2.4);
      const mid = (i) => s.p.at[i] * (1 - s.flat), out = (i) => Math.abs(s.p.miss[i]) > s.z * s.p.sd[i];
      const broke = { tone: "amber", r: b.phone ? 2.3 : 3.4, core: 2.6, glow: 2.4, heat: 0.9 }, stood = { r: b.phone ? 1.4 : 2.3, core: 1.4, glow: 0.12, heat: 0.4 };
      p.as("mean").hairline(b.x, Y(0), b.x + b.w, Y(0));
      p.as("bars", { from: "fan", lag: 0.6, by: "x" });
      for (let i = 0; i < n; i++) {
        const r = s.z * s.p.sd[i];
        p.mark(X(i), Y(mid(i) - r), X(i), Y(mid(i) + r), wide, out(i) ? 0.55 : 0.2, out(i) ? 0.14 : 0.02, 0, 1, 0);
      }
      p.as("caps", { from: "edge", lag: 0.6, by: "x" });
      for (let i = 0; i < n; i++) for (const q of [-s.z, s.z]) {
        const y = Y(mid(i) + q * s.p.sd[i]);
        p.mark(X(i) - wide * 1.7, y, X(i) + wide * 1.7, y, 0.7 * p.z, 1, 0.05, 0, 1, 0);
      }
      p.as("arrived", { lag: 0.6, by: "x" });
      for (let i = 0; i < n; i++) p.point(X(i), Y(mid(i) + s.p.miss[i]), out(i) ? broke : stood);
      p.me(X(0), Y(mid(0) + s.p.miss[0]));
      p.label("left", b.x, b.foot, "tomorrow").label("right", b.x + b.w, b.foot, "day " + MORE, { align: "r" });
      p.label("top", X(n - 1) - 24, Y(mid(n - 1) + s.z * s.p.sd[n - 1]) - 4, fixed(100 * s.level, 0) + "% range", { align: "r", up: true, tone: "ice", k: s.flat });
    },
    touch: {
      key: "level", min: 0.2, max: 0.99, step: 0.01, after: 3800, label: "The level promised", hint: "Promise less, or more",
      at: (s, b) => [b.x + b.w - 0.5 / MORE * b.w, level(s, b, PLAIN * s.most)(s.z * s.p.sd[MORE - 1])],
      of: (x, y, s, b) => 2 * math.cdf(Math.max(0, (b.y + b.h / 2 - y) / (b.h / 2) * PLAIN * s.most / s.p.sd[MORE - 1])) - 1,
      near: (x, y, s, b) => Math.abs(y - level(s, b, PLAIN * s.most)(s.z * s.p.sd[MORE - 1])) < 22,
      text: (s) => fixed(100 * s.level, 0) + "% promised, " + promise.figure(s) + " kept",
    },
  };

  const film = { title: "Forecasting", poster: "fan", make, pictures: [series, past, recall, fan, came, promise], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("forecast", film);
})();
