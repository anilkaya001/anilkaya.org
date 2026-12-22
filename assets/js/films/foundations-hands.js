(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, signed, pct, math, TONE } = L;
  const N = 1000, GATE = 1.959963984540054, FAR = 4, LO = -3.7, HI = 7.6;
  const FREE = Object.freeze([1488, 1216, 997, 751, 572, 413, 300, 261, 181, 141, 103, 87, 48, 48, 35, 27, 20, 14, 11, 14, 12, 8, 6, 7, 5, 2, 3, 2, 7, 0, 3, 6, 2, 2, 7, 1, 0, 1, 4, 0, 2, 2, 0, 0, 2, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1]);
  const PAID = Object.freeze([4820, 2601, 1800, 1133, 773, 555, 389, 270, 227, 146, 103, 103, 70, 61, 47, 32, 36, 19, 26, 21, 14, 14, 13, 12, 8, 6, 7, 4, 5, 6, 5, 2, 2, 3, 2, 4, 0, 4, 5, 1, 1, 3, 0, 0, 4, 2, 1, 0, 1, 0, 0, 0, 2, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  const MOST = 800, GONE = 552, DULL = 389, TURNED = 727;

  function luckOf() {
    const z = new Float64Array(N);
    let v = 0;
    for (let i = N / 2; i < N; i++) {
      for (let k = 0; k < 9; k++) v += ((i + 0.5) / N - math.cdf(v)) / math.pdf(v);
      z[i] = v;
      z[N - 1 - i] = -v;
    }
    return z;
  }
  function printed(truth) {
    const up = math.tail(GATE - truth), down = math.tail(GATE + truth), pass = up + down;
    return { pass, wrong: down / pass, size: (truth * (up - down) + math.pdf(GATE - truth) + math.pdf(GATE + truth)) / pass };
  }

  function make() {
    const top = [], left = [], both = (n) => n.reduce((q, m, v) => [q[0] + m, q[1] + m * v], [0, 0]), [n1, s1] = both(FREE), [n0, s0] = both(PAID);
    for (let v = FREE.length - 1; top.length < MOST; v--) for (let i = 0; i < FREE[v] && top.length < MOST; i++) top.push(v);
    for (let k = 0, s = s1; k <= MOST; s -= top[k++]) left.push(s / (n1 - k) - s0 / n0);
    return { luck: luckOf(), top, left, all: n1 + n0 };
  }

  let laid = null;
  function hill(s, box) {
    if (laid && laid.box === box && laid.luck === s.luck) return laid;
    const unit = box.w / (HI - LO), base = box.y + box.h, high = Math.min(box.h * 0.84, box.w * 0.7), pitch = Math.sqrt(high * unit * Math.sqrt(2 * Math.PI) / N),
      row = new Uint16Array(N), last = [], rows = (z) => Math.max(1, Math.ceil(N * math.pdf(z) * pitch / unit - 0.2));
    for (let i = 0; i < N; i++) {
      const m = rows(s.luck[i]);
      let k = 0;
      while (last.length < m) last.push(-9);
      for (let j = 1; j < m; j++) if (last[j] < last[k]) k = j;
      last[k] = s.luck[i];
      row[i] = k;
    }
    laid = { box, luck: s.luck, unit, base, pitch, row, X: (v) => box.x + (v - LO) * unit, V: (x) => LO + (x - box.x) / unit, crest: base - last.length * pitch - pitch * 0.9 };
    return laid;
  }
  const times = (v) => fixed(v, v < 9.95 ? 1 : 0);

  const testing = {
    id: "testing", kind: "What gets printed, against the truth", enter: 1200, hold: 10000, after: 1800,
    drive: { shut: [[900, 0], [1600, 1]], tell: [[1600, 0], [2200, 1]], truth: [[2400, 3.6], [5200, 1]] },
    at(s) {
      if (s.held) s.shut = s.tell = 1;
      s.told = s.truth < 0.005 ? 0 : Math.max(0.1, Math.round(s.truth * 10) / 10);
      Object.assign(s, printed(s.told));
      s.times = s.told ? s.size / s.told : null;
    },
    figure: (s) => (s.times === null ? { text: "\u2014", tone: "amber" } : { text: times(s.times) + "\u00d7", tone: s.times >= 1.15 ? "amber" : "" }),
    say(s) {
      const share = pct(s.pass);
      if (s.times === null) return `Nothing is there to exaggerate. Still ${share} of studies pass, all of them false.`;
      return `${s.pass < 0.5 ? "Only " : ""}${share} of studies pass, and on average they report ${s.times < 1.05 ? "almost" : times(s.times) + " times"} the truth.`;
    },
    note: "A thousand studies, spread as chance spreads them. Sizes are averaged without their signs.",
    draw(p, s, box) {
      const h = hill(s, box), { X, base, pitch, crest } = h, r = pitch * 0.36, dim = mix(0.5, 0.26, s.shut), x = X(s.truth), end = X(mix(s.truth, printed(s.truth).size, s.tell)), none = s.told === 0;
      p.as("axis", { from: null }).hairline(box.x, base + 1, box.x + box.w, base + 1, { k: 0.2 });
      p.as("truth", { from: null }).dash(x, crest, x, base, { on: 5, off: 5, k: 0.42, w: 0.7 });
      p.as("studies", { from: null, lag: 0.7, by: "x" });
      for (let i = 0; i < N; i++) {
        const e = s.truth + s.luck[i], on = Math.abs(e) >= GATE ? s.shut : 0, x = X(e), y = base - (h.row[i] + 0.5) * pitch;
        p.mark(x, y, x, y, r, mix(dim, 1.9, on), 0.16 * on, 0.5 * on, on && (none || e < 0) ? TONE.amber : TONE.white, 0);
      }
      p.as("gate", { from: null });
      for (const g of [-GATE, GATE]) p.beam(X(g), base + 5, X(g), mix(base + 5, crest + Math.max(pitch * 1.4, 12 * p.z), s.shut), { w: box.small ? 0.7 : 0.9, k: 0.62 * s.shut });
      const miss = { tone: "amber", core: 1.25 * s.tell, glow: 1.1 * s.tell, heat: 0.3, w: box.small ? 1.3 : 1.8 };
      p.as("miss", { from: null }).beam(x, crest, end, crest, miss);
      p.beam(end, crest, end, base, { tone: "amber", core: 1.1 * s.tell, glow: 0.1 * s.tell, heat: 0.3, w: 0.7 });
      p.me(x, crest);
      const gap = 26 * p.z;
      p.label("truth", x - gap, crest, (box.small ? "truth " : "the truth ") + fixed(s.told, 1), { align: "r", mid: true, hot: true });
      p.label("printed", Math.max(end + 10 * p.z, x + gap), crest, (box.small ? "printed " : "what is printed ") + fixed(s.size, 1), { mid: true, tone: "amber", k: s.tell });
      if (s.wrong > 0.05) p.label("wrong", X(-GATE) - 7, base - 7 * pitch - 6, none ? "false" : box.small ? "wrong" : "wrong sign", { align: "r", up: true, tone: "amber", k: s.shut });
      p.label("gate", X(-GATE) - 7, crest + 24 * p.z, "the gate", { align: "r", k: s.shut });
      for (const g of [-GATE, GATE]) p.label("g" + g, X(g), box.foot, fixed(g, 2), { align: "c", k: s.shut });
      p.label("zero", X(0), box.foot, "0", { align: "c" });
      if (!box.small) p.label("four", X(4), box.foot, "4", { align: "c" });
      p.label("unit", box.x + box.w, box.foot, "standard errors", { align: "r", quiet: true });
    },
    touch: {
      key: "truth", min: 0, max: FAR, step: 0.1, after: 5300, label: "The true effect", hint: "Take the truth and move it",
      at: (s, box) => { const h = hill(s, box); return [h.X(s.truth), h.crest]; },
      of(x, y, s, box) { const v = 10 * hill(s, box).V(x), k = Math.round(v), d = v - k; return (k + Math.sign(d) * Math.max(0, Math.abs(d) - 0.3) * 2.5) / 10; },
      near(x, y, s, box) { const h = hill(s, box); return y > h.crest - 24 && y < h.base + 12 && Math.abs(x - h.X(s.truth)) < 30; },
      text: (s) => `truth ${fixed(s.told, 1)} standard errors, printed ${fixed(s.size, 1)}, ${pct(s.pass)} pass`,
    },
  };

  function shelf(box) {
    const band = clamp(box.h * 0.05, 9, 44), y0 = box.y, y1 = y0 + band + Math.max(32, box.h * 0.12), base = box.y + box.h, h = base - y1, one = 0.66 * h / 1.3, zero = y1 + 1.05 * one;
    return {
      band, y0, y1, base, zero, X: (k) => box.x + k / MOST * box.w, K: (x) => (x - box.x) / box.w * MOST,
      S: (k, all) => box.x + k / all * box.w, G: (v) => zero - v * one, V: (v) => base - v / 77 * 0.27 * h,
    };
  }
  const shareOf = (s) => (s.n && s.n / s.all < 0.0005 ? "<0.1%" : pct(s.n / s.all, s.n ? 1 : 0));
  const influence = {
    id: "influence", kind: "Share of the years left out, the busiest first", enter: 1200, hold: 10000, after: 1800,
    drive: { grow: [[200, 0], [1300, 1]], out: [[1800, 0], [5200, GONE]] },
    at(s) {
      if (s.held) s.grow = 1;
      s.n = Math.round(clamp(s.out, 0, MOST));
      s.gain = s.left[s.n];
    },
    figure: (s) => ({ text: shareOf(s), tone: s.n ? "amber" : "" }),
    say(s) {
      const v = fixed(Math.abs(s.gain), 2);
      if (!s.n) return `With every one of the ${fixed(s.all)} years in, free care adds ${v} visits.`;
      return `Leave out the ${s.n === 1 ? "busiest free-care year" : s.n + " busiest free-care years"}, and ` + (v === "0.00" ? "the effect is gone." : s.n < DULL ? `the effect is still ${v} visits.`
        : s.n < TURNED ? "luck could explain the rest." : "free care seems to cut visits.");
    },
    note: (s) => "RAND Health Insurance Experiment, 1974 to 1981: 20,190 person-years." + (s.n ? ` Those left out had free care and at least ${s.top[s.n - 1]} visits.` : " Free care against paying a share."),
    draw(p, s, box) {
      const c = shelf(box), { X, S, G, V, base } = c, cut = X(s.n), bite = S(s.n, s.all), fine = box.small ? 2.6 : 4 * p.z, n = Math.floor(box.w / fine), w = (box.small ? 0.55 : 0.7) * p.z;
      p.as("all", { from: null, lag: 0.6, by: "x" });
      for (let i = 0; i <= n; i++) {
        const x = box.x + i * fine, gone = x < bite - 0.01;
        p.mark(x, c.y0, x, c.y0 + c.band, w, gone ? 1.6 : 0.34, gone ? 0.5 : 0, gone ? 0.5 : 0, gone ? TONE.amber : TONE.white, 0);
      }
      p.as("lens", { from: null }).hairline(S(MOST, s.all), c.y0 + c.band, box.x + box.w, c.y1, { k: 0.13 * s.grow }).hairline(box.x, c.y0 + c.band, box.x, c.y1, { k: 0.13 * s.grow });
      p.as("cut", { from: null }).beam(bite, c.y0 + c.band, cut, c.y1, { tone: "amber", core: s.n ? 0.7 : 0, glow: 0, heat: 0, w: 0.6 }).beam(cut, c.y1, cut, G(s.gain), { tone: "amber", core: s.n ? 0.7 : 0, glow: 0, heat: 0, w: 0.6 });
      p.as("visits", { from: null, lag: 0.6, by: "x" });
      for (let i = 0; i <= n; i++) {
        const k = Math.min(MOST - 1, Math.round(i / n * MOST)), x = X(i / n * MOST), v = s.top[k], gone = i / n * MOST < s.n, up = 0.25 + 0.75 * Math.min(1, v / 40);
        p.mark(x, base, x, mix(base, V(v), s.grow), w, (gone ? 0.42 : 0.95) * up, gone ? 0.02 : 0.05 * up, gone ? 0 : 0.3 * up, gone ? TONE.amber : TONE.white, 0);
      }
      p.as("zero", { from: null }).hairline(box.x, c.zero, box.x + box.w, c.zero, { k: 0.34 });
      const stops = Array.from({ length: 121 }, (_, i) => Math.round(MOST * (i / 120) ** 1.5));
      p.as("gain", { from: null }).path(stops.map((k) => [X(k), G(s.left[k])]), { tone: "ice", w: box.small ? 1.1 : 1.6, k: (i) => (stops[i] < s.n ? 0.85 : 0.3), upto: s.grow });
      p.me(cut, G(s.gain));
      const tight = box.w < 300, over = tight || box.h < 180, visits = signed(s.gain, 2) + " visits", far = cut > box.x + box.w * 0.695 || cut + 25 * p.z + visits.length * 7.6 > box.W - 8, tone = s.gain > 0.005 ? "up" : s.gain < -0.005 ? "down" : "white";
      p.label("gain", cut + (far ? -25 : 25) * p.z, far ? Math.max(G(s.gain), c.zero) + 3 * p.z : G(s.gain) - 8 * p.z, visits, { align: far ? "r" : "l", up: !far, fig: true, tone });
      const first = box.x + (box.small ? 14 : 18) * p.z, whole = signed(s.left[0], 2) + (tight ? " with all years" : " with every year in"), lean = 8 * (cut - bite) / (c.y1 - c.y0 - c.band);
      p.label("start", first, G(s.left[0]), whole, { mid: true, k: s.grow * clamp((cut - first - whole.length * (box.phone ? 5.7 : box.W > 1000 ? 8 : 6.4) - lean) / 12, 0, 1) });
      p.label("all", box.x + box.w, c.y0 + c.band + 5, "all " + fixed(s.all) + " years", { align: "r" });
      p.label("zero", box.x, c.zero + (over ? -1 : 5), "no effect", { quiet: true, up: over });
      p.label("most", X(0) + (box.small ? 9 : 14) * p.z, V(77) - 5, tight ? "77 visits" : "77 visits in a year", { k: s.grow });
      p.label("k0", box.x, box.foot, "0 left out");
      p.label("gone", X(GONE), box.foot, fixed(GONE), { align: "c", hot: true });
      p.label("k1", box.x + box.w, box.foot, fixed(MOST), { align: "r" });
    },
    touch: {
      key: "out", min: 0, max: MOST, step: 8, after: 5300, label: "Years left out", hint: "Put the years back, one by one",
      at: (s, box) => { const c = shelf(box); return [c.X(s.n), c.G(s.gain)]; },
      of(x, y, s, box) { const k = shelf(box).K(x); return Math.abs(k - GONE) < 7 ? GONE : k; },
      near(x, y, s, box) { const c = shelf(box); return Math.abs(x - c.X(s.n)) < 28 && y > c.y1 - 6 && y < c.base + 10; },
      text: (s) => `${s.n} ${s.n === 1 ? "year" : "years"} left out, ${shareOf(s)} of all, effect ${signed(s.gain, 2)} visits`,
    },
  };

  const film = { title: "Foundations", poster: "testing", make, pictures: [testing, influence], pure: { N, GATE, MOST, GONE, DULL, TURNED, FREE, PAID, printed, hill } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("foundations-hands", film);
})();
