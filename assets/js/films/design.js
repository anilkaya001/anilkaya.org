(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, fixed, signed, pct, rng, math } = L;
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const small = (b) => b.small || b.w < 560;
  const zoom = (b) => clamp(b.W / 1440, 1, 1.7), one = (v) => fixed(v, 1), two = (v) => fixed(v, 2);

  const steps = (v, from, unit) => v.map((d) => (from += d) / unit);
  const SHARES = "0W0810b0D1C7391:009101800;D:;720271000631018;0:190;900910550000280000028012410110000180102350000910011214119027100000015319100161020020053010080010000352001901171012331000150210100080561210611801006130:00001171180100001710101072001170001091000001090000262007111000192627210:923132000073181DA33617364374";
  const BORN = [
    "1t01od1ko1js1ij1gz1gs2to2su2gm2862261ys1vr23a2081yu1ze1y01ww1vi1tk1o61l81qs1s61ua1s91s21p41f417m16814013611b10410o10o10410e0za0yq0za0zu10o10o10411i12c10y0yq",
    "1k31hx1dq1ea1ek1ek1gi1ju1l81kd1iq1h71hn1hm1r21ta1py1nq1li1ju1h21g51hc1c21c21eu1eu1ea1dq1dg1f41fo1d61ay19k17m14k12c10o0zk10o10e1040za0zk10e11810o11i10o0yq0y6",
    "1hw1hw1h21fe1dq1cc1cw1e01eu1g81ig1jk1jk1j01iq1ig1hm1gi1fy1fy1fo1g81iq1li1m21ls1mw1nq1mm1ky1k41fo1c215y12m0yq0w80uu0ua0w80yg0xm0y60zu0yg10e11i13614010e0wi118",
    "1y01w21tk1r21ok1n61mc1ko1ja1iq1ja1ke1ko1ju1jk1j01iq1i61hc1gs1gi1h21ko1mm1l81ky1nq1po1mw1ju1gi1c417412h12w1180zh0y60yg0wi0xm0yq10410e10y0zu10413615e16s16s16s",
  ];
  const LOVES = steps([8, 46, 12, 174, 83, 15, 44, 36, 32, 5, 213, 31, 3, 55, 14, 1, 58, 89, 14, 5, 6, 220, 25, 7, 36, 78, 36, 30, 107, 10], 0, 1000);
  const HEAT = [..."1124676421123321123467656"].map(Number);

  const N = 302, HALF = 151, TOSSES = 400, MOST = 9, SEED = "design-302";
  function deal(g, y) {
    const o = each(N, (i) => i), side = new Uint8Array(N);
    for (let i = N - 1; i > 0; i--) { const j = g.int(i + 1), t = o[i]; o[i] = o[j]; o[j] = t; }
    let a = 0, b = 0;
    for (let i = 0; i < N; i++) if (i < HALF) { side[o[i]] = 1; a += y[o[i]]; } else b += y[o[i]];
    return { side, gap: (a - b) / HALF };
  }
  function coin(y) {
    const g = rng(SEED);
    let ours = deal(g, y);
    while (one(ours.gap) !== "\u22122.1") ours = deal(g, y);
    const tosses = [ours, ...each(TOSSES, () => deal(g, y))];
    for (const t of tosses) {
      const full = [0, 0];
      t.seat = new Uint8Array(N);
      for (let i = N - 1; i >= 0; i--) t.seat[i] = full[t.side[i]]++;
    }
    return { y, tosses, gaps: Float64Array.from(tosses.slice(1), (t) => t.gap), usual: Math.sqrt(4 * math.variance(y) / N) };
  }
  const isFar = (gap, seen) => Math.abs(gap) >= Math.abs(seen) - 1e-9, asFar = (gaps, seen) => gaps.filter((v) => isFar(v, seen)).length;

  const PUPILS = 4000, LINE = 60, BLOCK = 20, TRUTH = 3;
  const area = (x) => x ** 3.5 * (1 / 3.5 - x / 2.25 + x * x / 5.5) / (1 / 3.5 - 1 / 2.25 + 1 / 5.5);
  function invert(f, q, lo, hi) {
    for (let k = 0; k < 44; k++) { const m = (lo + hi) / 2; if (f(m) < q) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  const since = (mark, v) => { const i = mark.findIndex((s) => s >= v); return i < 0 ? PUPILS : i; };
  function exam() {
    const mark = new Float64Array(PUPILS);
    for (let i = 0; i < PUPILS; i++) mark[i] = 100 * invert(area, (i + 0.4) / PUPILS, i ? mark[i - 1] / 100 : 0, 1);
    return { mark, line: since(mark, LINE) };
  }
  function pupils(seed) {
    const { mark, line } = exam(), g = rng(seed), z = each(400, (j) => invert(math.cdf, (j + 0.5) / 400, -4, 4));
    const size = Math.sqrt(z.reduce((a, v) => a + v * v, 0) / 400), luck = [0, 1].map(() => new Float64Array(PUPILS));
    for (const out of luck) for (const [from, way, n] of [[line, 1, PUPILS - line], [line - 1, -1, line]]) {
      for (let k = 0; k < n; k += BLOCK) {
        const mix = each(BLOCK, (j) => z[20 * j + g.int(20)]);
        for (let j = 0; j < BLOCK; j++) { const q = j + g.int(BLOCK - j), t = mix[j]; mix[j] = mix[q]; mix[q] = t; if (k + j < n) out[from + way * (k + j)] = mix[j] / size; }
      }
    }
    return { seed, mark, line, promise: luck[0], chance: luck[1] };
  }
  const without = (s) => LINE - 40 + (s / 20) ** 2, gain = (s) => TRUTH * Math.exp(-(s - LINE) / 10);

  function windows(w) {
    const { mark, line } = w, pay = Float64Array.from(mark, (s, i) => without(s) + (i >= line ? gain(s) : 0) + 6 * w.chance[i]);
    const sum = new Float64Array(PUPILS + 1), sq = new Float64Array(PUPILS + 1);
    for (let i = 0; i < PUPILS; i++) { sum[i + 1] = sum[i] + pay[i]; sq[i + 1] = sq[i] + pay[i] * pay[i]; }
    const part = (a, b) => { const n = b - a, m = (sum[b] - sum[a]) / n; return { n, m, v: (sq[b] - sq[a] - n * m * m) / (n - 1) }; };
    const near = (h) => {
      const lose = part(since(mark, LINE - h), line), win = part(line, since(mark, LINE + h + 1e-9)), gap = win.m - lose.m, se = Math.sqrt(win.v / win.n + lose.v / lose.n);
      return { lose, win, gap, se, lo: gap - 1.96 * se, hi: gap + 1.96 * se };
    };
    return { pay, near };
  }

  const BINS = 20;
  function school(w) {
    const { mark, promise } = w, first = (v) => since(mark, v), lo = first(50), all = each(first(70) - lo, (i) => lo + i), bin = mark.map((s) => Math.floor(s - 50));
    const seat = new Uint8Array(PUPILS), turn = new Uint16Array(PUPILS).fill(PUPILS), mate = new Uint16Array(PUPILS), g = rng(w.seed + "-swap");
    for (let c = 0; c < BINS; c++) all.filter((i) => bin[i] === c).sort((a, b) => promise[a] - promise[b]).forEach((i, k) => { seat[i] = k; });
    const pick = (from, good) => {
      const out = all.filter((i) => mark[i] >= from && mark[i] < from + 4 && promise[i] > 0 === good);
      for (let i = out.length - 1; i > 0; i--) { const j = g.int(i + 1), t = out[i]; out[i] = out[j]; out[j] = t; }
      return out;
    };
    const up = pick(56, true), down = pick(60, false), m = Math.min(up.length, down.length);
    for (let j = 0; j < m; j++) { turn[up[j]] = turn[down[j]] = j; mate[up[j]] = down[j]; mate[down[j]] = up[j]; }
    const look = (done) => {
      const n = new Float64Array(BINS), pay = new Float64Array(BINS), mum = new Float64Array(BINS);
      for (const i of all) { const c = bin[turn[i] < done ? mate[i] : i]; n[c]++; pay[c] += without(mark[i]) + 4 * promise[i]; mum[c] += 12 + 1.5 * promise[i]; }
      const read = (v) => {
        const mean = v.map((a, c) => a / n[c]), side = (from) => {
          const x = each(10, (c) => from + c - 9.5), r = x.map((a, c) => Math.sqrt(n[from + c] * (1 - Math.abs(a) / 10)));
          return math.fit([r, r.map((a, c) => a * x[c])], r.map((a, c) => a * mean[from + c])).b;
        };
        const l = side(0), r = side(10);
        return { mean, l, r, gap: r[0] - l[0] };
      };
      return { n, pay: read(pay), mum: read(mum) };
    };
    return { all, seat, turn, mate, up, m, look, below: first(60) - first(58), above: first(62) - first(60) };
  }

  function births() {
    const [own, ...donors] = BORN.map((t) => each(YEARS, (i) => parseInt(t.slice(3 * i, 3 * i + 3), 36) / 1000));
    const judge = (w) => {
      const ghost = own.map((_, t) => donors.reduce((a, d, j) => a + w[j] * d[t], 0));
      return { ghost, miss: Math.sqrt(own.slice(0, 7).reduce((a, v, t) => a + (v - ghost[t]) ** 2, 0) / 7), gap: own[7] - ghost[7], home: Math.max(...own.slice(33, 51).map((v, t) => Math.abs(v - ghost[t + 33]))) };
    };
    return { own, donors, judge };
  }

  function lean(values, want) {
    const at = (th) => { const e = values.map((v) => Math.exp(th * v)), s = e.reduce((a, v) => a + v, 0); return e.map((v) => v / s); };
    const mean = (w) => w.reduce((a, v, i) => a + v * values[i], 0);
    if (Math.abs(mean(at(0)) - want) < 1e-9) return at(0);
    let lo = -1, hi = 60;
    for (let k = 0; k < 48; k++) { const m = (lo + hi) / 2; if (mean(at(m)) < want) lo = m; else hi = m; }
    return at((lo + hi) / 2);
  }
  const PAST = HEAT.slice(0, 20), LATER = math.mean(HEAT.slice(20)), OWN = 1.4, LOVE0 = math.mean(LOVES), HEAT0 = math.mean(PAST);

  function make() {
    const flock = coin(steps([...SHARES].map((c) => 48 - c.charCodeAt()), 928, 10)), w = pupils("design-3192");
    return { flock, w, win: windows(w), school: school(w), births: births() };
  }
  const pure = { LOVES, HEAT };

  const REACH = MOST - 2.1, ROWS = [20, 19, 18, 17, 16, 15, 14, 13, 12, 7];
  const SEATS = ROWS.flatMap((n, r) => each(n, (c) => [c - (n - 1) / 2, r]));
  function scales(b, seen, z) {
    const arm = Math.min(b.w * (small(b) ? 0.33 : 0.3), b.h * 0.92, 400 * z), top = b.y + arm * 0.28 + 5, base = Math.min(b.y + b.h, b.foot - 27 * z), deep = base - top, S = 0.287 * deep / REACH,
      cx = b.x + b.w / 2, turn = Math.atan(S * seen / deep), c = Math.cos(turn), n = Math.sin(turn), pitch = Math.min(arm * 0.86 / 20, b.h * 0.024), line = b.h * 0.05;
    const pan = (side) => ({ x: cx - side * arm * c, y: top + side * arm * n + line + 10 * pitch });
    return { top, base, deep, S, cx, X: (v) => cx + S * v, pitch, ends: [cx - arm * c, top + arm * n, cx + arm * c, top - arm * n], pan };
  }

  const experiment = {
    id: "experiment", enter: 900, hold: 11500, after: 2200,
    start: { give: 0 },
    drive: {
      deal: [[700, 0], [1800, 1]], free: [[1800, 0], [3100, 1, "line"]], home: [[6400, 0], [7000, 1]],
      go: [[3200, 0], [3700, 1], [4100, 2], [4400, 3], [4900, 9], [5500, 60], [6300, TOSSES, "line"]],
    },
    at(s) {
      const f = s.flock, k = Math.min(TOSSES, Math.floor(s.go)), u = ease(clamp((s.go - k) * 1.5 - 0.25, 0, 1));
      s.many = Math.round(s.go);
      s.from = s.home > 0 ? f.tosses[TOSSES] : f.tosses[k];
      s.to = s.home > 0 ? f.tosses[0] : f.tosses[Math.min(TOSSES, k + 1)];
      s.part = s.home > 0 ? s.home : u;
      const swing = s.free < 1 ? Math.exp(-4.2 * s.free) * Math.cos(15 * s.free) * (1 - s.free) : 0;
      s.seen = mix(s.from.gap, s.to.gap, s.part) * (s.free > 0 ? 1 - swing : 0) + s.give;
      s.luck = asFar(f.gaps, s.seen);
      s.share = Math.round(100 * s.luck / TOSSES);
      s.busy = s.go > 0 && s.home < 1;
    },
    kind: (s) => (!s.free ? "School districts" : s.busy ? "Toss " + Math.max(1, s.many) + ", in points" : "One half less the other, in points"),
    figure(s) {
      if (!s.free) return String(N);
      return { text: signed(s.seen, 1), tone: s.busy ? "" : s.luck > TOSSES / 20 ? "amber" : "up" };
    },
    say(s) {
      if (!s.free) return "A coin deals them into two halves.";
      if (s.busy) return "Toss again, and again. Still nothing is done to anybody.";
      const give = one(s.give), seen = one(Math.abs(s.seen));
      if (s.give < 0.05) return "Nothing was done to anybody. The halves still lie " + seen + " points apart.";
      if (seen === "0.0") return "A programme lifts one half by " + give + ". The balance stands level.";
      if (s.seen < 0) return "A programme lifts one half by " + give + ", and it still looks worse.";
      return "It lifts by " + give + ". You see " + seen + (s.luck > 4 ? ", and luck does as much " + s.share + " times in 100." : s.luck ? ". Luck does as much once in " + fixed(TOSSES / s.luck) + " tosses." : ". In " + TOSSES + " tosses luck never did as much.");
    },
    note: (s) => (s.free && s.go >= TOSSES ? TOSSES + " more tosses: the usual gap is " + one(s.flock.usual) + ". Real results in mathematics, California 1998."
      : "Share of pupils above the national median in mathematics, California 1998."),
    draw(p, s, b) {
      const f = s.flock, g = scales(b, s.seen, p.z), r = clamp(g.pitch * 0.36, 1.1, 5) / p.z, disc = Math.min(b.w * 0.42, b.h * 0.44);
      const place = (t, i) => { const q = SEATS[t.seat[i]], c = g.pan(t.side[i] ? 1 : -1); return [c.x + q[0] * g.pitch, c.y - (q[1] + 0.6) * g.pitch * 0.92 - (t.side[i] ? block : 0)]; };
      const block = s.give * g.pitch * 0.62, spots = s.go > 200 && s.home === 0 ? 0.75 : 1;
      p.as("district", { by: "i", lag: 0.3 });
      for (let i = 0; i < N; i++) {
        const a = place(s.from, i), e = s.part ? place(s.to, i) : a, k = f.y[i] / 100, u = ease(clamp(s.deal * 1.8 - 0.8 * i / N, 0, 1)), th = 2.39996 * i, far = disc * Math.sqrt((i + 0.5) / N);
        const x = mix(g.cx + far * Math.cos(th), mix(a[0], e[0], s.part), u), y = mix(b.y + b.h / 2 + far * Math.sin(th), mix(a[1], e[1], s.part), u);
        p.point(x, y, { r, core: spots * (0.16 + 2.1 * k * k), glow: 0.55 * k ** 4, heat: k });
      }
      const on = clamp(s.deal * 3 - 2, 0, 1);
      p.as("beam", { from: null }).beam(...g.ends, { k: 0.62 * on, w: small(b) ? 1 : 1.4 });
      p.as("pan", { from: null });
      for (const side of [1, -1]) {
        const c = g.pan(side), wide = g.pitch * 10.4;
        p.beam(c.x - wide, c.y, c.x + wide, c.y, { k: 0.5 * on, w: small(b) ? 0.8 : 1.1 });
        for (const q of [-1, 1]) p.hairline(c.x, g.ends[2 - side], c.x + q * wide, c.y, { k: 0.2 * on });
      }
      const left = g.pan(1), some = s.give ? 1 : 0;
      p.as("gift", { from: null });
      for (let i = -6.5; i < 7; i++) { const x = left.x + i / 0.7 * g.pitch; p.beam(x, left.y, x, left.y - block, { tone: "teal", w: small(b) ? 0.9 : 1.6, core: 0.75 * some, glow: 0.16 * some }); }
      p.as("axis", { from: null }).hairline(g.X(-8), g.base, g.X(8), g.base, { k: 0.22 * on });
      const size = Math.sqrt(0.36 * g.deep * g.S * 5.31 / TOSSES), cols = Math.round(16 * g.S / size), heap = math.pile(f.gaps, -8, 8, cols), w = 16 * g.S / cols, still = !s.busy;
      p.as("toss", { from: null });
      for (let i = 0; i < TOSSES; i++) {
        const far = isFar(f.gaps[i], s.seen), k = i < s.many ? 1 : 0, hot = still && far;
        p.point(g.X(-8) + (heap.col[i] + 0.5) * w, g.base - (heap.row[i] + 0.5) * size, { r: size * 0.36 / p.z, tone: hot ? "amber" : "ice", core: k * (hot ? 1.5 : 0.42), glow: k * (hot ? 0.24 : 0.03), heat: hot ? 0.45 : 0 });
      }
      const tip = g.X(s.seen);
      p.as("needle", { from: null }).beam(g.cx, g.top, tip, g.base, { k: 0.72 * on, w: small(b) ? 0.9 : 1.3 });
      p.me(mix(g.cx, tip, on), mix(b.y + b.h / 2, g.base, ease(on)));
      if (on > 0.9) {
        const right = g.pan(-1), hot = s.give >= 0.05;
        p.label("one", left.x, left.y + 8 * p.z, hot ? "151 districts, +" + one(s.give) : "151 school districts", { align: "c", tone: hot ? "teal" : undefined, hot });
        p.label("two", right.x, right.y + 8 * p.z, "the other 151", { align: "c" });
        p.label("heap", g.X(-5.6), g.base - g.deep * 0.13, TOSSES + " tosses", { align: "r", tone: "ice", k: still && g.deep > 130 ? 1 : 0 });
        for (const v of g.S > 7 ? [-5, 0, 5] : [0]) p.label("x" + v, g.X(v), b.foot, v ? signed(v, 0) : "level", { align: "c" });
      }
    },
    touch: {
      key: "give", min: 0, max: MOST, step: 0.1, after: 7100, label: "What the programme adds, in points", hint: "Push the needle: add a programme",
      at: (s, b) => { const g = scales(b, s.seen, zoom(b)); return [g.X(s.seen), g.base]; },
      of: (x, y, s, b) => { const g = scales(b, 0, zoom(b)); return (x - g.cx) / g.S - s.flock.tosses[0].gap; },
      text: (s) => "programme " + signed(s.give, 1) + ", in sight " + signed(s.seen, 1) + ", luck does as much " + s.share + " times in 100",
    },
  };

  const WIDE = 60, pays = (b) => { const X = (v) => b.x + v / 100 * b.w, Y = (v) => b.y + b.h - (v - 13) / 38 * b.h; return { X, Y }; };
  const jump = {
    id: "jump", enter: 1500, hold: 10500, after: 1700,
    drive: { near: [[2300, WIDE], [5300, 2]], seen: [[900, 0], [1700, 1]] },
    at(s) { s.q = s.win.near(s.near); s.held3 = s.q.lo <= TRUTH && s.q.hi >= TRUTH; s.all = s.near > 59.5; },
    kind: "Winners earn more, in thousands a year",
    figure: (s) => ({ text: signed(s.q.gap, 1), tone: s.held3 ? "up" : "amber" }),
    say(s) {
      const w = fixed(s.near, s.near < 10 && s.near % 1 ? 1 : 0), gap = one(s.q.gap);
      if (s.all) return "Winners earn " + gap + " thousand more. The scholarship did not do all this.";
      if (s.held3) return "Within " + w + " points of the line: " + gap + ". The scholarship adds 3.0 there.";
      return "Within " + w + " points of the line: " + gap + (s.near <= 10 ? ". Near, and not near enough." : ". Most of it is better marks.");
    },
    note: (s) => fixed(s.q.lose.n + s.q.win.n) + " simulated pupils, 95% interval " + one(s.q.lo) + " to " + one(s.q.hi) + ". Better marks alone bring better pay.",
    draw(p, s, b) {
      const { X, Y } = pays(b), { mark, line } = s.w, q = s.q, step = small(b) ? 8 : 4, a = LINE - s.near, c = Math.min(100, LINE + s.near), r = small(b) ? 1.1 : 1.7;
      p.as("dust", { from: "district", lag: 0.4, by: "x" });
      for (let i = step >> 1; i < PUPILS; i += step) {
        const x = mark[i], y = Y(s.win.pay[i]), on = x >= a && x <= c, ok = y > b.y - 2 && y < b.y + b.h + 2 ? 1 : 0;
        p.point(X(x), y, { r, core: ok * (on ? 0.95 : 0.2), glow: ok * (on ? 0.1 : 0), heat: 0 });
      }
      p.as("floor", { from: null }).hairline(b.x, b.y + b.h, b.x + b.w, b.y + b.h);
      p.as("rule", { from: "needle" }).dash(X(LINE), b.y, X(LINE), b.y + b.h, { tone: "amber", k: 0.5, w: 0.8 });
      p.as("gate", { from: "beam" });
      for (const v of [a, c]) p.beam(X(v), b.y, X(v), b.y + b.h, { k: 0.4 * s.seen, w: small(b) ? 0.8 : 1.1 });
      const low = Y(q.lose.m), high = Y(q.win.m), w = small(b) ? 1.6 : 2.4;
      p.as("mean", { from: null }).beam(X(a), low, X(LINE), low, { k: 0.86 * s.seen, w }).beam(X(LINE), high, X(c), high, { k: 0.86 * s.seen, w });
      const tone = s.held3 ? "up" : "amber", x = X(LINE);
      p.as("gap", { from: null }).beam(x, low, x, high, { tone, k: 0.92 * s.seen, w: w * 1.15 });
      const fade = (v) => s.seen * clamp(Math.abs(v) / 6, 0, 1), left = (x - X(a)) / p.z - 92, right = (X(c) - x) / p.z - 58;
      const t = low - (Y(20) - Y(20 + TRUTH)), l = Math.min(x - 26 * p.z, left < 0 ? X(a) : x);
      p.as("truth", { from: null }).dash(l, t, x + 8 * p.z, t, { tone: "ice", k: 0.8 * s.seen, w: 0.9 });
      p.label("truth", l - 5 * p.z, t, "truly 3.0", { align: "r", mid: true, tone: "ice", k: fade(left) });
      p.me(X(a), b.y + b.h * 0.93);
      p.label("gap", right < 0 ? X(c) + 9 * p.z : x + 12 * p.z, (low + high) / 2, signed(q.gap, 1), { fig: true, tone, mid: true, k: fade(right) });
      for (const v of small(b) ? [20, 60, 100] : [0, 20, 40, 60, 80, 100]) p.label("x" + v, X(v), b.foot, v === 60 ? "60 points" : String(v), { align: v === 100 ? "r" : v ? "c" : "l", hot: v === 60 });
    },
    touch: {
      key: "near", min: 2, max: WIDE, step: 0.5, after: 5400, label: "How near to the line, in points", hint: "Open and close the window",
      at: (s, b) => [pays(b).X(LINE - s.near), b.y + b.h * 0.93], of: (x, y, s, b) => LINE - (x - b.x) / b.w * 100,
      near: (x, y, s, b) => Math.abs(x - pays(b).X(LINE - s.near)) < 24 && y > b.y && y < b.y + b.h + 10,
      text: (s) => "within " + fixed(s.near, 1) + " points, " + signed(s.q.gap, 1),
    },
  };

  function bench(b) {
    const X = (v) => b.x + (v - 50) / BINS * b.w, step = b.w / BINS, cols = Math.max(3, Math.min(6, Math.round(step / (small(b) ? 4.4 : 9)))), rows = Math.ceil(84 / cols),
      pitch = Math.min(b.h * 0.5 / rows, (b.h - 74) * 0.6 / rows, step / (cols + 0.7)), top = b.y + b.h - rows * pitch, low = b.y + Math.max(50, Math.min(b.h * 0.36, (b.h - 74) * 0.45)), free = top - low;
    return { X, cols, pitch, top, roomy: free > 60, base: b.y + b.h, M: (v) => mix(low, b.y + (small(b) ? 24 : 30), (v - 10.4) / 3.2), hand: (u) => [X(mix(56, 64, u)), top - Math.min(Math.max(40, b.h * 0.1), free * 0.6) - Math.sin(Math.PI * u) * Math.max(0, b.h - 200) * 0.06] };
  }
  const proof = {
    id: "proof", enter: 1600, hold: 10500, after: 1900,
    start: {}, drive: { swap: [[2300, 0], [5400, 1]], seen: [[1000, 0], [1900, 1]] },
    at(s) {
      s.done = Math.round(s.swap * s.school.m);
      s.q = s.school.look(s.done);
    },
    kind: "What a worthless scholarship seems to add",
    figure: (s) => ({ text: signed(s.q.pay.gap, 1), tone: Math.abs(s.q.pay.gap) < 0.05 ? "" : "amber" }),
    say(s) {
      if (!s.done) return "Honest marks: nothing jumps at the line of 60 points.";
      return (s.done === 1 ? "One promising pupil took the mark of a weak one" : s.done + " promising pupils took the marks of weak ones") + ". No bar moves. " + (s.q.mum.gap < 0.25 ? "Nobody can tell." : "The mothers\u2019 schooling jumps.");
    },
    note: "In thousands a year. 4,000 simulated pupils, counted within 2 points of the line.",
    draw(p, s, b) {
      const g = bench(b), q = s.school, { mark, promise } = s.w, { l, r, mean, gap } = s.q.mum, far = clamp(g.pitch * 0.36, 0.9, 5) / p.z, flow = s.swap * (q.m + 5);
      const spot = (i) => [g.X(Math.floor(mark[i]) + 0.5) + (q.seat[i] % g.cols - (g.cols - 1) / 2) * g.pitch, g.base - (Math.floor(q.seat[i] / g.cols) + 0.5) * g.pitch];
      p.as("dust", { lag: 0.4, by: "x" });
      for (const i of q.all) {
        const j = q.turn[i], u = ease(clamp((flow - j) / 5, 0, 1)), k = clamp((promise[i] + 2) / 4, 0, 1);
        let [x, y] = spot(i);
        if (u > 0) { const to = spot(q.mate[i]); x = mix(x, to[0], u); y = mix(y, to[1], u) - Math.sin(Math.PI * u) * (q.up[j] === i ? 0.34 : 0.12) * b.h; }
        p.point(x, y, { r: far, core: 0.1 + 1.9 * k * k, glow: 0.35 * k ** 5, heat: k * k });
      }
      p.as("floor", { from: null }).hairline(b.x, g.base + 1, b.x + b.w, g.base + 1);
      p.as("rule", { from: null }).dash(g.X(LINE), g.M(13.6), g.X(LINE), g.base, { tone: "amber", k: 0.5, w: 0.8 });
      p.as("way", { from: null }).path(each(9, (i) => g.hand(i / 8)), { k: 0.2, w: 0.7 });
      p.as("mothers", { from: "mean" });
      for (let c = 0; c < BINS; c++) p.point(g.X(50.5 + c), g.M(mean[c]), { r: small(b) ? 2.2 : 3.6, k: 0.72 * s.seen, tone: "ice" });
      const w = small(b) ? 1 : 1.5, side = { tone: "ice", k: 0.6 * s.seen, w };
      p.as("sides", { from: "gate" }).beam(g.X(50), g.M(l[0] - 10 * l[1]), g.X(LINE), g.M(l[0]), side).beam(g.X(LINE), g.M(r[0]), g.X(70), g.M(r[0] + 10 * r[1]), side);
      p.as("gap").beam(g.X(LINE), g.M(l[0]), g.X(LINE), g.M(r[0]), { tone: "amber", k: 0.94 * s.seen, w: w * 2 });
      p.me(...g.hand(s.swap));
      const k = g.roomy ? 1 : 0;
      p.label("mothers", b.x, b.y, "the mothers\u2019 years of school", { tone: "ice" });
      p.label("below", g.X(LINE) - 7 * p.z, g.top - 5 * p.z, q.below + " pupils", { align: "r", up: true, k });
      p.label("above", g.X(LINE) + 7 * p.z, g.top - 5 * p.z, q.above + " pupils", { up: true, k });
      p.label("gap", k ? g.X(LINE) + 12 * p.z : b.x + b.w, k ? Math.min(g.M(12) + 18 * p.z, g.top - 28 * p.z) : b.y + 8, signed(gap, 1) + " years", { fig: true, tone: "amber", mid: true, align: k ? "l" : "r", k: gap < 0.25 ? 0 : s.seen });
      for (const v of [50, 60, 70]) p.label("x" + v, g.X(v), b.foot, v === 60 ? "60 points" : String(v), { align: v === 50 ? "l" : v === 70 ? "r" : "c", hot: v === 60 });
    },
    touch: {
      key: "swap", min: 0, max: 1, step: 0.02, after: 5500, label: "Promising pupils who swap marks with weak ones", hint: "Carry the promising over the line",
      at: (s, b) => bench(b).hand(s.swap), of: (x, y, s, b) => { const g = bench(b); return (x - g.X(56)) / (g.X(64) - g.X(56)); },
      text: (s) => s.done + " swaps, pay jumps by " + signed(s.q.pay.gap, 1),
    },
  };

  const BEST = [0.39469, 0.15293], YEARS = 52, NAMES = ["Hungary", "Latvia", "Russia"];
  const inside = (h, l) => {
    h = Math.max(0, h); l = Math.max(0, l);
    if (h + l <= 1) return [h, l];
    const o = (h + l - 1) / 2; h -= o; l -= o;
    return h < 0 ? [0, 1] : l < 0 ? [1, 0] : [h, l];
  };
  function atlas(b) {
    const tall = b.h > b.w * 0.95, c = tall ? { x: b.x, y: b.y, w: b.w, h: b.h * 0.58 } : { x: b.x, y: b.y, w: b.w * 0.6, h: b.h }, foot = tall ? c.y + c.h + 6 : b.foot;
    const room = tall ? { x: b.x, y: b.y + b.h * 0.72, w: b.w, h: b.h * 0.28 } : { x: b.x + b.w * 0.72, y: b.y + b.h * 0.2, w: b.w * 0.28, h: b.h * 0.62 };
    const side = Math.min(room.w * (tall ? 0.62 : 0.78), room.h / 0.866), cx = room.x + room.w / 2, y0 = room.y + (room.h + side * 0.866) / 2;
    const at = [[cx - side / 2, y0], [cx + side / 2, y0], [cx, y0 - side * 0.866]];
    return {
      c, foot, at, tall, X: (t) => c.x + t / (YEARS - 1) * c.w, Y: (v) => c.y + c.h - (v - 1) / 2.8 * c.h,
      P: (h, l) => [0, 1].map((k) => h * at[0][k] + l * at[1][k] + (1 - h - l) * at[2][k]),
      back: (x, y) => { const r = (y0 - y) / (side * 0.866), l = (x - (cx - side / 2)) / side - r / 2; return inside(1 - r - l, l); },
    };
  }
  const synthetic = {
    id: "synthetic", enter: 1700, hold: 10500, after: 900, start: { h: BEST[0], l: BEST[1] },
    drive: { year: [[600, 6], [2600, 6], [3200, 7], [5200, YEARS - 1, "line"]], ghost: [[600, 0], [1900, 1]] },
    at(s) {
      [s.a, s.c] = inside(s.h, s.l);
      s.mix = [s.a, s.c, 1 - s.a - s.c];
      s.q = s.births.judge(s.mix);
    },
    kind: (s) => (s.year < 7 ? "Births a woman, Romania 1966" : "Births a woman more than its ghost, 1967"),
    figure: (s) => (s.year < 7 ? two(s.births.own[6]) : { text: signed(s.q.gap, 2), tone: "up" }),
    say(s) {
      if (s.year < 7) return "Three countries, mixed, walk beside Romania for seven years.";
      if (s.q.miss < 0.0555) return "Romania bans abortion. Births leap " + two(s.q.gap) + " above its ghost, a mixture of three countries.";
      return "This ghost already missed by " + two(s.q.miss) + " before the ban. Births still leap by " + two(s.q.gap) + ".";
    },
    note: (s) => (s.year < 7 ? "World Bank data. In 1966 a decree forbids abortion and family planning."
      : "No mixture of the three comes nearer than " + two(s.births.own[7] - Math.max(...s.births.donors.map((d) => d[7]))) + ". From 1993 to 2010 they stay within " + two(s.q.home) + ". World Bank data."),
    draw(p, s, b) {
      const g = atlas(b), { own, donors } = s.births, { ghost } = s.q, sm = small(b), w = sm ? 1.1 : 1.6;
      const track = (v) => each(YEARS, (t) => { const u = Math.min(t, s.year), i = Math.min(YEARS - 2, Math.floor(u)); return [g.X(u), g.Y(mix(v[i], v[i + 1], u - i))]; }), so = (k) => (i) => (i < s.year ? k : 0);
      p.as("ban", { from: null });
      const x0 = g.X(6.5), x1 = g.X(Math.min(29.5, Math.max(6.5, s.year))), gap = sm ? 3 : 5 * p.z;
      for (let x = x0 + gap / 2, i = 0; i < Math.floor((g.X(29.5) - x0) / gap); i++, x += gap) p.mark(x, g.c.y, x, g.c.y + g.c.h, gap * 0.5, x < x1 ? 0.01 : 0, 0, 0, 5, 0);
      p.as("floor", { from: null }).hairline(g.c.x, g.c.y + g.c.h, g.c.x + g.c.w, g.c.y + g.c.h);
      p.as("donor", { from: null });
      donors.forEach((d, j) => p.path(track(d), { tone: "ice", upto: s.year / (YEARS - 1), core: s.ghost * (0.12 + 0.5 * s.mix[j]), glow: 0, heat: 0, w: 0.7 }));
      p.as("miss", { from: null });
      for (let t = 0; t < 7; t++) p.beam(g.X(t), g.Y(own[t]), g.X(t), g.Y(ghost[t]), { tone: "amber", core: 1.7 * s.ghost, glow: 0.5 * s.ghost, w: sm ? 1.4 : 2.2 });
      p.as("ghost", { from: "mothers" }).path(track(ghost), { tone: "ice", k: so(0.78 * s.ghost), w });
      p.as("own", { from: "sides" }).path(track(own), { k: so(0.86), w });
      p.as("dot", { from: "dust" });
      for (let t = 0; t < YEARS; t++) p.point(g.X(t), g.Y(own[t]), { r: sm ? 1.7 : 2.6, core: t <= s.year ? 1.6 : 0, glow: t <= s.year ? 0.3 : 0 });
      const lit = clamp(s.year - 6, 0, 1), y7 = g.Y(own[7]), yg = g.Y(ghost[7]);
      p.as("gap", { from: null }).beam(g.X(7), yg, g.X(7), mix(yg, y7, lit), { tone: "up", k: 0.94 * (lit > 0 ? 1 : 0), w: sm ? 2 : 3.2 });
      p.as("map", { from: null });
      g.at.forEach((q, i) => { const e = g.at[(i + 1) % 3]; p.beam(q[0], q[1], e[0], e[1], { k: 0.34 * s.ghost, w: 0.8 }); });
      const me = g.P(s.a, s.c);
      g.at.forEach((q, i) => p.beam(q[0], q[1], me[0], me[1], { tone: "ice", core: s.ghost * (0.1 + 1.5 * s.mix[i]), glow: 0.35 * s.ghost * s.mix[i] ** 2, w: 0.5 + 2.2 * s.mix[i] }));
      const far = sm ? 1 : p.z;
      p.me(...me);
      p.label("own", g.X(8) + 9 * far, y7, "Romania", { hot: true, mid: true, k: lit });
      p.label("ban", g.X(29.5) - 7 * far, g.c.y + 5 * far, "no abortion", { align: "r", quiet: true, k: g.c.w > 330 ? clamp(s.year - 28, 0, 1) : 0 });
      NAMES.forEach((n, i) => p.label("n" + i, g.at[i][0] + (g.tall ? (i ? 19 : -19) : 0), g.at[i][1] + (i === 2 ? (g.tall ? -7 : -18) : g.tall ? 0 : i && sm ? 34 : 17) * far, n + " " + pct(s.mix[i]), { align: g.tall ? (i ? "l" : "r") : "c", mid: g.tall, up: !g.tall && i === 2, tone: "ice", hot: s.mix[i] > 0.6, k: s.ghost }));
      for (const [t, y, align] of [[0, "1960", "l"], [7, "1967", "c"], [30, "1990", "c"], [51, "2011", "r"]]) if (t || g.X(7) - g.X(0) > 54) p.label("t" + t, g.X(t), g.foot, y, { align, hot: t === 7 });
    },
    touch: {
      key: "h", key2: "l", limits: { h: [0, 1], l: [0, 1] }, step: 0.05, step2: 0.05, after: 5300, label: "The mixture of three countries", hint: "Move the light: mix another ghost",
      at: (s, b) => atlas(b).P(s.a, s.c), of: (x, y, s, b) => { const [h, l] = atlas(b).back(x, y); return { h, l }; },
      near: (x, y, s, b) => { const g = atlas(b); return y > g.at[2][1] - 14 && y < g.at[0][1] + 14 && x > g.at[0][0] - 14 && x < g.at[1][0] + 14; },
      text: (s) => s.mix.map((v, i) => pct(v) + " " + NAMES[i]).join(", ") + ", 1967 misses by " + two(s.q.gap),
    },
  };

  function field(b) {
    const sm = small(b), left = sm ? 58 : 84 * zoom(b), low = sm ? 26 : 40, tall = b.h > b.w, wide = tall ? b.w - left : Math.min(b.w - left, b.h * 1.75), x0 = tall ? b.x + left : b.x + (b.w - wide + left) / 2;
    const w = tall ? wide : wide - left * 0.5;
    return { x0, base: b.y + b.h - low, X: (v) => x0 + v / 1.55 * w, Y: (v) => b.y + b.h - low - v / 7.3 * (b.h - low) };
  }
  const sdid = {
    id: "sdid", enter: 1700, hold: 10500, after: 1600, start: {},
    drive: { love: [[2400, LOVE0], [3700, OWN], [4500, OWN], [5600, LOVE0]], heat: [[0, HEAT0]], seen: [[900, 0], [2200, 1]] },
    at(s) {
      s.dx = Math.round(100 * Math.max(0, OWN - s.love)) / 100; s.dy = Math.round(10 * Math.max(0, LATER - s.heat)) / 10;
      s.miss = s.dx * s.dy;
      s.wt = lean(LOVES, Math.min(OWN, s.love)); s.vt = lean(PAST, Math.min(LATER, s.heat));
      s.like = !s.dx; s.same = !s.dy;
    },
    kind: "Ice cream a law seems to sell, cones a head",
    figure: (s) => ({ text: signed(s.miss, 2), tone: s.miss < 0.005 ? "" : "amber" }),
    say(s) {
      if (s.like && s.same) return "Both sides are closed. One would have been enough.";
      if (s.like) return "Compare it with towns that love heat as much, and nothing is left.";
      if (s.same) return "Compare these summers with summers as hot, and nothing is left.";
      return "The law does nothing. A town that loves heat met hotter summers.";
    },
    note: "The false effect is the area. Simulated: 31 towns, 25 summers, noise left out.",
    draw(p, s, b) {
      const g = field(b), sm = small(b), x1 = g.X(OWN), y1 = g.Y(LATER), x = g.X(s.love), y = g.Y(s.heat), big = sm ? 10 : 17;
      p.as("floor", { from: null }).hairline(g.x0, g.base, g.X(1.55), g.base).hairline(g.x0, g.base, g.x0, g.Y(7.3));
      p.as("town", { from: "dot" });
      LOVES.forEach((v, i) => p.point(g.X(v), g.base, { r: 1.1 + big * Math.sqrt(s.wt[i]) * 0.9, tone: "ice", core: 0.35 + 2.4 * Math.sqrt(s.wt[i]), glow: 1.8 * s.wt[i], heat: 0.3 }));
      p.as("summer", { from: "own" });
      const row = new Map();
      PAST.forEach((v, i) => { const n = row.get(v) || 0; row.set(v, n + 1); p.point(g.x0 - (n + 1) * (sm ? 9 : 14) * p.z, g.Y(v), { r: 1.1 + big * Math.sqrt(s.vt[i]) * 0.62, tone: "ice", core: 0.35 + 2.4 * Math.sqrt(s.vt[i]), glow: 1.6 * s.vt[i], heat: 0.3 }); });
      p.as("area", { from: "ban" });
      const n = Math.round((x1 - g.X(LOVE0)) / (sm ? 3 : 4.6 * p.z)), k = s.seen * (s.miss > 0.002 ? 1 : 0);
      for (let i = 0; i < n; i++) { const q = mix(x, x1, (i + 0.5) / n); p.mark(q, y, q, y1, (sm ? 0.7 : 0.95) * p.z, 0.42 * k, 0.1 * k, 0.1, 4, 0); }
      const edge = { tone: "amber", k: 0.85 * s.seen, w: sm ? 1.4 : 2.1 };
      p.as("sides", { from: "map" }).beam(x, y, x1, y, edge).beam(x1, y, x1, y1, { ...edge, k: 0.5 * s.seen }).beam(x1, y1, x, y1, { ...edge, k: 0.5 * s.seen }).beam(x, y1, x, y, edge);
      p.as("fall", { from: null });
      const c = { k: 0.5 * s.seen, w: 0.8, on: 4, off: 5 }, o = { ...c, tone: "ice" };
      p.dash(x, y, x, g.base, o).dash(x, y, g.x0, y, o).dash(x1, y, x1, g.base, c).dash(x, y1, g.x0, y1, c);
      p.as("law", { from: null }).point(x1, g.base, { r: sm ? 3.2 : 5, k: 0.95 * s.seen }).point(g.x0, y1, { r: sm ? 3.2 : 5, k: 0.95 * s.seen });
      p.me(x, y);
      p.label("own", x1, g.base + (sm ? 12 : 18) * p.z, sm ? "the town" : "the town with the law", { align: "c", hot: true, k: s.seen });
      p.label("mix", Math.min(x, x1 - (sm ? 78 : 170) * p.z), g.base + (sm ? 12 : 18) * p.z, sm ? "others" : "the other towns", { align: "c", tone: "ice", k: s.seen });
      p.label("after", g.x0 + 9 * p.z, y1 - 7 * p.z, b.w < 300 ? "after" : sm ? "summers after" : "the summers after", { up: true, hot: true, k: s.seen });
      p.label("before", g.x0 + 6 * p.z, y + 7 * p.z, b.w < 300 ? "before" : "summers before", { tone: "ice", k: s.seen * (y - y1 > (sm ? 12 : 16) ? 1 : 0) });
      if (x1 - x > 80 * p.z && y - y1 > 40 * p.z) p.label("area", mix(x, x1, 0.55), mix(y, y1, 0.6), two(s.dx) + " \u00d7 " + one(s.dy), { align: "c", mid: true, fig: true, k: s.seen });
      p.label("more", g.X(1.55), b.foot, "loves heat more", { align: "r", quiet: true });
      p.label("hot", g.x0 + 9 * p.z, g.Y(7.3), "a hotter summer", { quiet: true, k: y1 - g.Y(7.3) > 38 ? 1 : 0 });
    },
    touch: {
      key: "love", key2: "heat", limits: { love: [LOVE0, OWN], heat: [HEAT0, LATER] }, step: 0.02, step2: 0.1, after: 5700, label: "How alike the towns and the summers are", hint: "Take the corner and close one side",
      at: (s, b) => { const g = field(b); return [g.X(s.love), g.Y(s.heat)]; },
      of: (x, y, s, b) => { const g = field(b); return { love: (x - g.x0) / (g.X(1) - g.x0), heat: (g.base - y) / (g.base - g.Y(1)) }; },
      text: (s) => "towns differ by " + two(s.dx) + ", summers by " + one(s.dy) + ", false effect " + two(s.miss),
    },
  };

  const film = { title: "Experiments and quasi-experiments", poster: "synthetic", make, pictures: [experiment, jump, proof, synthetic, sdid], pure };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("design", film);
})();
