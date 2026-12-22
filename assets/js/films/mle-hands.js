(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, signed, pct } = L;
  const GROWTH = Object.freeze([2494, -119, 349, 2219, -468, 163, -1291, 592, 1853, 1603, 2015, 1778, 1098, 920, 243, 1299, 1245, 1865, 757, 2220, 1142, 1350, 277, 2426, 1348, 2009, 2384, 2425, 332, 656, 807, 877, 21, 795, 760, 2040, 1684, 682, 432, 1563, 291, 630, -471, -157, 181, 886, -1066, 2720, 566, 795, 277, 1772, 2344, 954, 1634, 2526, 1150, -535, 949, -881, 256, -994, -394, -1224, 761, 1670, 1298, 2248, 749, 489, 724, 1154, 1968, 1773, -21, 341, 3859, 976, 1314, 167, 94, 716, 275, 322, -2071, -186, 1833, 2057, -801, 1208, -1254, -1655, 540, -386, 79, 1236, 2223, 1953, 2046, 1921, 1712, 967, 811, 939, 843, 1550, 756, 956, 401, 960, 482, 553, 1058, 864, 1697, 516, 1276, 515, 1326, 934, 745, 790, 218, 1039, 397, -2, -880, -486, 673, 420, 391, 1092, 1057, 1027, 1047, 184, 638, 525, 1312, 969, 1359, 642, 1104, 245, 215, 837, 695, 683, 1714, 866, 1086, 766, 1472, 1247, 764, 940, 895, 1311, 1716, 887, 779, 1264, 1780, 261, 1932, 84, 590, -330, 654, -275, 353, 855, 529, 498, 21, 404, 794, 1662, 895, 702, 708, 732, 864, 993, 425, 757, 515, 1303, 360, 27, 728, 300, 791, 883, 525, -182, 361, -678, -1380, -1661, -185, 686].map((v) => v / 1000));
  const Q = GROWTH.length, LAST = Q - 1, SPRING = 196, FROM = 159, FIRST = 163, STEPS = 60;
  const OFFICIAL = Object.freeze([[4, 7], [43, 46], [58, 63], [83, 85], [89, 94], [125, 127], [168, 170], [195, 200]]);
  const SEASON = ["winter", "spring", "summer", "autumn"], WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  const odds = (v, said) => (v < 0.005 ? ["<", "under ", "Under "][said || 0] + "1%" : v > 0.995 ? [">", "over ", "Over "][said || 0] + "99%" : pct(v));
  const quarter = (t) => { const q = t + 1; return SEASON[q % 4] + " " + (1959 + Math.floor(q / 4)); };

  function forward(m) {
    const before = new Float64Array(Q), after = new Float64Array(Q), bell = (y, c) => Math.exp(-0.5 * ((y - c) / m.s) ** 2) / (m.s * Math.sqrt(2 * Math.PI));
    let a = m.first, height = 0;
    for (let t = 0; t < Q; t++) {
      const f1 = a * bell(GROWTH[t], m.m1), both = f1 + (1 - a) * bell(GROWTH[t], m.m2);
      height += Math.log(both);
      before[t] = a;
      after[t] = f1 / both;
      a = after[t] * m.p11 + (1 - after[t]) * (1 - m.p22);
    }
    return { before, after, height };
  }
  function seen(m, f, T, tally) {
    const w = new Float64Array(Q);
    w[T] = f.after[T];
    for (let t = T - 1; t >= 0; t--) {
      const up1 = w[t + 1] / f.before[t + 1], up2 = (1 - w[t + 1]) / (1 - f.before[t + 1]);
      w[t] = f.after[t] * (m.p11 * up1 + (1 - m.p11) * up2);
      if (tally) { tally[0] += f.after[t] * m.p11 * up1; tally[1] += (1 - f.after[t]) * m.p22 * up2; }
    }
    return w;
  }
  function climb() {
    let m = { m1: -0.5, m2: 1, s: 0.8, p11: 0.8, p22: 0.9, first: 0.5 };
    for (let i = 1; ; i++) {
      const f = forward(m), stay = [0, 0], w = seen(m, f, LAST, stay);
      if (i === STEPS) return { m, ...f, hind: w };
      let one = 0, y1 = 0, y2 = 0, e = 0;
      for (let t = 0; t < Q; t++) { one += w[t]; y1 += w[t] * GROWTH[t]; y2 += (1 - w[t]) * GROWTH[t]; }
      const m1 = y1 / one, m2 = y2 / (Q - one);
      for (let t = 0; t < Q; t++) e += w[t] * (GROWTH[t] - m1) ** 2 + (1 - w[t]) * (GROWTH[t] - m2) ** 2;
      m = { m1, m2, s: Math.sqrt(e / Q), p11: stay[0] / (one - w[LAST]), p22: stay[1] / (Q - 1 - one + w[LAST]), first: w[0] };
    }
  }
  const lit = (w, T) => OFFICIAL.filter(([a, b]) => { for (let t = a; t <= Math.min(b, T); t++) if (w[t] > 0.5) return true; return false; }).length;

  function make() {
    const f = climb(), known = Array.from({ length: Q }, (_, T) => seen(f.m, f, T));
    return { ...f, known };
  }

  function span(s, box) {
    const from = mix(0, FROM, s.near), wide = box.w / (Q - from), base = box.y + box.h, foot = box.h * 0.36, zero = base - foot * 0.42, floor = base - foot - box.h * 0.02, unit = foot * mix(0.13, 0.25, s.near);
    return { from, wide, base, zero, floor, X: (t) => box.x + (t - from + 0.5) * wide, T: (x) => (x - box.x) / wide + from - 0.5, Y: (p) => floor - p * (floor - box.y - 4), G: (v) => zero - v * unit };
  }
  const latent = {
    id: "latent", enter: 1000, hold: 12000, after: 700,
    drive: { edge: [[300, 0], [2700, LAST, "line"], [5000, LAST], [6200, SPRING]], near: [[3900, 0], [5000, 1]] },
    at(s) {
      if (s.held) s.near = 1;
      s.T = Math.round(clamp(s.edge, 0, LAST));
      s.live = s.after[s.T];
      s.later = s.hind[s.T];
      s.found = lit(s.known[s.T], s.T);
    },
    kind: (s) => (s.near < 0.5 ? "Official recessions that light up" : `Chance of a slump in ${quarter(s.T)}`),
    figure: (s) => (s.near < 0.5 ? s.found + " of 8" : { text: odds(s.live), tone: s.later - s.live > 0.2 ? "amber" : "ice" }),
    say(s) {
      if (s.near < 0.5) return s.T < LAST ? "One number a quarter, and a chance that it was a slump." : `One number a quarter, and ${WORDS[s.found]} of eight recessions light up.`;
      return `A slump in ${quarter(s.T)}? ` + (s.T > SPRING ? `${odds(s.live, 2)}. And spring 2008 has risen from ${pct(s.after[SPRING])} to ${pct(s.known[s.T][SPRING])}.`
        : `The quarters up to then say ${odds(s.live, 1)}` + (odds(s.live) === odds(s.later) ? ", and so do all of them." : `. All of them say ${odds(s.later, 1)}.`));
    },
    note: "US output, Bureau of Economic Analysis. Shaded: official recessions, NBER. The model was fitted to the whole record.",
    draw(p, s, box) {
      const c = span(s, box), { X, Y, G } = c, fine = box.small, k0 = Math.floor(s.edge), u = s.edge - k0, a = s.known[clamp(k0, 0, LAST)], b = s.known[clamp(k0 + 1, 0, LAST)];
      const now = (t) => (t <= k0 ? mix(a[t], b[t], u) : 0), w = clamp(c.wide * 0.2, 0.5, 3.6), shown = (t) => (X(t) >= box.x - 1 ? 1 : 0), into = (t) => shown(t) * clamp(s.edge - t + 1, 0, 1);
      p.as("bands", { from: null });
      for (const [q0, q1] of OFFICIAL) {
        const x0 = X(q0 - 0.5), x1 = X(q1 + 0.5), m = 6 * (q1 - q0 + 1);
        for (let i = 0; i < m; i++) { const x = mix(x0, x1, (i + 0.5) / m); p.mark(x, box.y, x, c.floor, Math.max(0.5, (x1 - x0) / m / 2), x < box.x - 1 ? 0 : 0.038, 0, 0, 0, 0); }
      }
      p.as("floor", { from: null }).hairline(box.x, c.floor, box.x + box.w, c.floor, { k: 0.2 }).hairline(box.x, c.zero, box.x + box.w, c.zero, { k: 0.2 }).hairline(box.x, Y(0.5), box.x + box.w, Y(0.5), { k: 0.1 });
      p.as("growth", { from: null });
      for (let t = 0; t < Q; t++) p.mark(X(t), c.zero, X(t), G(GROWTH[t]), w * p.z, 0.85 * into(t), 0, 0, 0, 0);
      p.as("chance", { from: null });
      for (let t = 0; t < Q; t++) { const v = now(t), on = into(t), top = Math.min(v, mix(v, s.hind[t], s.near)); p.mark(X(t), c.floor, X(t), Y(top), w * p.z, on * (0.3 + 1.7 * v), on * 0.5 * v * v, 0.7 * v, 1, 0); }
      p.as("gap", { from: null });
      for (let t = 0; t < Q; t++) { const v = now(t), over = v > s.hind[t], on = t <= k0 && s.near > 0 ? into(t) * s.near * clamp(Math.abs(s.hind[t] - v) * 12, 0, 1) : 0; p.mark(X(t), Y(v), X(t), Y(s.hind[t]), (over ? w : 0.7) * p.z, (over ? 0.8 : 1.3) * on, (over ? 0.1 : 0.35) * on, over ? 0.1 : 0.4, 4, 0); }
      p.as("later", { from: null });
      for (let t = 0; t < Q; t++) p.point(X(t), Y(s.hind[t]), { r: fine ? 1.3 : 2, core: 1.1 * s.near * shown(t), glow: 0, heat: 0.2, tone: "ice" });
      const x = X(s.edge), live = mix(s.after[clamp(k0, 0, LAST)], s.after[clamp(k0 + 1, 0, LAST)], u), edge = X(s.edge + 0.5);
      p.as("edge", { from: null }).dash(edge, box.y + 18 * p.z, edge, c.base, { on: 4, off: 5, k: 0.36, w: 0.5 });
      p.me(x, Y(live));
      const near = s.near > 0.98, T = s.T, whose = fine ? "US growth" : "US growth each quarter", side = Math.min(X(SPRING - 2.5) - 9 * p.z, X(SPRING) - 25 * p.z);
      if (near && s.edge >= SPRING - 0.01) p.label("spring", side, Y(now(SPRING)), `spring 2008 ${pct(s.known[T][SPRING])}`, { align: "r", mid: true, hot: true, tone: "ice" });
      if (near && s.later - s.live > 0.2) p.label("later", side, Y(s.later), `${box.w < 300 ? "all" : "later quarters"} say ${pct(s.later)}`, { align: "r", mid: true, tone: "amber" });
      const foot = quarter(T), half = foot.length * 3.4 * (box.W > 1000 ? 1.35 : 1), at = clamp(x, box.x + half, box.x + box.w - half);
      if (near) p.label("now", at, box.foot, foot, { align: "c", hot: true });
      for (const y of near ? [2000, 2002, 2004, 2006, 2008] : fine ? [1960, 1980, 2000] : [1960, 1970, 1980, 1990, 2000]) {
        const q = (y - 1959.25) * 4, xq = X(q);
        if (xq >= box.x && (!near || Math.abs(xq - at) > half + (fine ? 30 : 36) * p.z)) p.label("y" + y, xq, box.foot, String(y), { align: "c" });
      }
      if (near) p.label("official", X(OFFICIAL[6][1] + 0.5) + 6 * p.z, box.y, "official recession", { quiet: true }).label("chance", box.x, box.y, fine ? "chance" : "chance of a slump").label("half", box.x, Y(0.5) - 3, "50%", { up: true, quiet: true }).label("growth", box.x, G(-0.5) + 3, whose, { k: clamp((edge - box.x - 4 - whose.length * (box.phone ? 6.8 : box.W > 1000 ? 9 : 7.4)) / 8, 0, 1) });
    },
    touch: {
      key: "edge", min: FIRST, max: LAST, step: 1, after: 6300, label: "Last quarter that is known", hint: "Pull time forward, one quarter at a time",
      at: (s, box) => { const c = span(s, box), k = clamp(Math.floor(s.edge), 0, LAST), u = s.edge - k; return [c.X(s.edge), c.Y(mix(s.after[k], s.after[Math.min(LAST, k + 1)], u))]; },
      of(x, y, s, box) { const v = span({ near: 1 }, box).T(x), k = Math.round(v), d = v - k; return k + Math.sign(d) * Math.max(0, Math.abs(d) - 0.3) * 2.5; },
      near(x, y, s, box) { const c = span(s, box); return Math.abs(x - c.X(s.edge)) < 24 && y > box.y - 6 && y < c.base + 10; },
      text: (s) => `${quarter(s.T)}, ${odds(s.live, 1)}, ${s.T > SPRING ? "spring 2008 now " + pct(s.known[s.T][SPRING]) : "later " + odds(s.later, 1)}`,
    },
  };

  const LATER = Object.freeze([0, 115, 230, 346, 461, 577, 694, 810, 927, 1044, 1161, 1279, 1397, 1515, 1634, 1753, 1872, 1992, 2113, 2233, 2355, 2476, 2599, 2716, 2828, 2942, 3056, 3171, 3286, 3402, 3520, 3638, 3757, 3877, 3998, 4121, 4174, 4220, 4265, 4310, 4356, 4401, 4445, 4490, 4535, 4579, 4597, 4610, 4622, 4633, 4647, 4613, 4546, 4466, 4374, 4280, 4180, 4057, 3911, 3746, 3555, 3341, 3171, 2937, 2700, 2455, 2141, 1764, 1345, 827, 325, -52, -559, -1247, -2087, -3194, -4170, -5182, -4747].map((v) => v / 10000));
  const KEPT = Object.freeze([0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 7, 7, 7, 9, 9, 11, 13, 14, 14, 14, 16, 17, 19, 20, 22, 23, 26, 29, 30, 36, 37, 39, 41, 43, 47, 58, 62, 66]);
  const FULL = LATER.length - 1, CHOSEN = 44;
  function sheet(box) {
    const top = 0.9, low = -0.66, h = box.h;
    return { X: (f) => box.x + f / 100 * box.w, F: (x) => (x - box.x) / box.w * 100, Y: (v) => box.y + (top - v) / (top - low) * h };
  }
  const penalised = {
    id: "penalised", kind: "Explained of what came after", enter: 1200, hold: 10000, after: 1000,
    drive: { fit: [[500, 0], [2600, CHOSEN], [3400, CHOSEN], [5600, FULL]] },
    at(s) {
      s.f = clamp(s.fit, 0, FULL);
      s.n = Math.round(s.f);
      s.later = LATER[s.n];
      s.kept = KEPT[s.n];
    },
    figure: (s) => ({ text: signed(100 * s.later, 0) + "%", tone: s.later < 0 ? "down" : s.later > 0 ? "up" : "" }),
    say(s) {
      if (!s.kept) return "The penalty leaves no predictor: the forecast is the plain average.";
      const who = s.kept === 66 ? "All 66 predictors explain" : `Penalised, ${WORDS[s.kept] || s.kept} ${s.kept === 1 ? "predictor explains" : "predictors explain"}`;
      return `${who} ${s.n}% of the past, ` + (s.later < 0 ? "then do worse than the average." : `and ${fixed(100 * s.later, 0)}% of what came after.`);
    },
    note: "US unemployment, Bureau of Labor Statistics. Fitted on 1960 to 1994, judged on 1994 to 2009.",
    draw(p, s, box) {
      const c = sheet(box), { X, Y } = c, small = box.small, k = Math.floor(s.f), y = mix(LATER[k], LATER[Math.min(FULL, k + 1)], s.f - k), x = X(s.f), line = (n) => Array.from({ length: n + 1 }, (_, i) => [X(i), Y(LATER[i])]);
      p.as("axis", { from: null }).hairline(box.x, box.y, box.x, box.y + box.h, { k: 0.16 }).hairline(box.x, Y(0), box.x + box.w, Y(0), { k: 0.36 });
      p.as("held", { from: null }).dash(X(0), Y(0), X(FULL), Y(FULL / 100), { on: small ? 5 : 8, off: small ? 5 : 7, k: 0.42, w: 0.7 });
      p.as("path", { from: null }).path(line(FULL), { tone: "ice", w: small ? 1.2 : 1.8, k: (i) => (i < s.f ? 0.88 : 0.26) });
      p.as("flattery", { from: null }).beam(x, Y(y), x, Y(s.f / 100), { tone: "amber", core: 1.25, glow: 0.8 * Math.min(1, Math.abs(s.f / 100 - y) * 4), heat: 0.3, w: small ? 1.2 : 1.8 });
      p.as("stops", { from: null }).point(X(CHOSEN), Y(LATER[CHOSEN]), { r: small ? 2 : 3, tone: "ice", core: 1.6, glow: 0.2 }).point(X(FULL), Y(LATER[FULL]), { r: small ? 2 : 3, tone: "ice", core: 1.6, glow: 0.2 });
      p.me(x, Y(y));
      const lost = s.n - 100 * s.later, mid = (Y(y) + Y(s.f / 100)) / 2, rise = Y(y) - mid, over = rise - 16 * p.z, beside = x + Math.max(10 * p.z, Math.sqrt(Math.max(0, (25 * p.z) ** 2 - over * over)));
      if (small) p.label("what", box.x + 8, box.y, "change in unemployment").label("up", box.x + 8, box.y + 17 * p.z, "explained, 1994 to 2009");
      else p.label("what", box.x + 8, box.y, "change in unemployment explained, 1994 to 2009");
      p.label("across", box.x + box.w, box.foot, "explained, 1960 to 1994", { align: "r" });
      p.label("none", box.x, box.foot, "0%");
      p.label("worse", box.x + 8, Y(0) + 5, small ? "worse than average" : "worse than the plain average", { quiet: true, k: s.f < 16 ? 0 : 1 });
      p.label("held", X(FULL) + 7 * p.z, Y(FULL / 100), small ? "if it held" : "if the fit held", { mid: true });
      p.label("three", X(CHOSEN) - 7 * p.z, Y(LATER[CHOSEN]) - 6 * p.z, "three predictors", { align: "r", up: true, tone: "ice", k: s.f > 24 && s.f < 54 ? 0 : 1 });
      p.label("all", X(FULL - 2.5) - 26 * p.z, Y(LATER[FULL]), "no penalty, all 66", { align: "r", mid: true, tone: "ice" });
      if (lost >= 10 && rise > 18 * p.z) p.label("lost", beside, mid, "flattery", { up: true, tone: "amber" }).label("points", beside, mid, fixed(lost, 0) + " points", { tone: "amber" });
    },
    touch: {
      key: "fit", min: 0, max: FULL, step: 1, after: 5700, label: "Share of the past that is explained", hint: "Raise the penalty: pull the fit back",
      at: (s, box) => { const c = sheet(box), k = Math.floor(s.f), y = mix(LATER[k], LATER[Math.min(FULL, k + 1)], s.f - k); return [c.X(s.f), c.Y(y)]; },
      of(x, y, s, box) { const v = sheet(box).F(x), k = Math.round(v), d = v - k; return k + Math.sign(d) * Math.max(0, Math.abs(d) - 0.3) * 2.5; },
      near(x, y, s, box) { return Math.abs(x - sheet(box).X(s.f)) < 24 && y > box.y - 6 && y < box.y + box.h + 10; },
      text: (s) => `${s.kept === 66 ? "no penalty" : "penalised"}, ${s.kept === 1 ? "1 predictor" : s.kept + " predictors"}, ${s.n}% of the past, ${fixed(100 * s.later, 0)}% of what came after`,
    },
  };

  const film = { title: "Maximum likelihood", poster: "latent", make, pictures: [latent, penalised], pure: { GROWTH, LATER, KEPT, OFFICIAL, SPRING, FIRST, LAST, forward, seen, lit, quarter } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("mle-hands", film);
})();
