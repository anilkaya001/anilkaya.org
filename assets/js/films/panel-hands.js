(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, math, eye, fixed, signed, pct } = L;
  const DOSES = "907,1442,1900,987,-225,994,-304,309,988,-296,224,116,512,250,2017,-160,2181,31,595,293,6,523,594,273,376,-75,204,367,473,587,525,304,325,191,166,1350,479,346,226,383,1345,545,334,46,477,359,320,420,336,495,147,1240,440,285,124,380,1122,1134,797,769,442,544,1200,1355,360,888,376,471,329,413,558,1055,920,494,637,874,897,758,512,868,877,435,1166,1696,343,583,1349,1047,990,549,815,618,333,907,896,399,513,756,1448,465,400,868,1708,1790,1153,213,1310,603,799,483,1171,645,1163,722,729,303,1273,1238,1200,958,916,1071,1084,1269,537,1667,1141,1330,1240,1513,1775,901,1487,1937,1452,1556,2029,1026,1247,1579,1405,1399,1904,1646,1386,1265,1869,1149,1357,1772,1717,2002,1247,1792,1704,751,1477,974,1365,1965,1400,2388,1520,1620,1414,1482,1764,1963,1581,1431,1632,1779,2176,1747,2367,1588,1984,1840,1970,1683,1712,1902,2079,2453,1931,1930,2186,1207";
  const FALLS = "-1150,-1947,-2773,-1278,527,-1413,605,-428,-1312,537,-335,-132,-624,-280,-2942,249,-3337,30,-817,-416,1,-762,-773,-425,-544,228,-229,-543,-674,-918,-788,-350,-428,-320,-200,-1884,-739,-380,-284,-533,-2066,-732,-468,-114,-710,-491,-508,-607,-543,-667,-135,-1817,-658,-435,-112,-527,-1706,-1728,-1099,-1140,-614,-732,-1718,-1919,-557,-1321,-533,-699,-502,-672,-872,-1554,-1613,-739,-961,-1186,-1400,-1112,-745,-1264,-1407,-539,-1688,-2496,-462,-945,-2060,-1520,-1489,-851,-1252,-867,-526,-1336,-1471,-654,-920,-1145,-2220,-800,-670,-1272,-2418,-2731,-1609,-281,-1835,-896,-1183,-883,-1697,-1076,-1824,-1196,-1056,-469,-2025,-1751,-1778,-1483,-1471,-1535,-1684,-1942,-901,-2643,-1811,-2001,-2014,-2446,-2667,-1535,-2231,-3079,-2284,-2369,-3054,-1661,-1903,-2465,-2146,-2227,-3032,-2738,-2074,-1914,-2904,-1704,-2164,-2837,-2647,-3166,-1949,-2637,-2563,-1308,-2158,-1428,-2130,-3013,-2036,-3952,-2276,-2469,-2157,-2353,-2714,-3135,-2450,-2337,-2582,-2716,-3461,-2723,-3821,-2509,-3161,-2827,-3059,-2624,-2606,-2923,-3306,-3998,-3052,-3077,-3815,-2051";

  const slide = (box) => { const axis = box.foot - 28, x0 = box.x + 6, x1 = box.x + box.w - 6; return { axis, x0, x1, base: axis - (box.small ? 24 : 34) }; };
  const onLine = (x, y, at, axis) => Math.abs(x - at) < 26 && Math.abs(y - axis) < 26;

  const YEARS = 20, FADE = 0.8, Z95 = 1.959964;
  const kept = (law, k) => (k ? (law * FADE) ** k : 1);
  function price(law) { let sum = 1; for (let k = 1; k < YEARS; k++) sum += 2 * (1 - k / YEARS) * kept(law, k); return sum; }
  const MID = (YEARS - 1) / 2, ROW = Object.freeze(Array.from({ length: YEARS }, (_, i) => i));
  const land = (box) => {
    const c = slide(box), top = box.y + (box.W > 2000 ? 30 : 22), view = { yaw: -0.3, pitch: box.w > 2 * (c.base - top) ? 0.42 : 0.52, dist: 5, fov: 5 }, bare = eye(view), tall = 0.62, xs = [], ys = [];
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, tall]) { const [a, b] = bare(x, y, z); xs.push(a); if (y === 0 || x === z) ys.push(b); }
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], unit = Math.min((box.w - 8) / (x1 - x0), (c.base - top) / (y1 - y0));
    const see = eye({ ...view, unit, x: box.x + box.w / 2 - unit * (x0 + x1) / 2, y: (top + c.base) / 2 - unit * (y0 + y1) / 2 });
    return { ...c, see, tall, X: (v) => mix(c.x0, c.x1, v), V: (x) => (x - c.x0) / (c.x1 - c.x0) };
  };
  const memories = {
    id: "memories", enter: 1000, hold: 9600, after: 700,
    drive: { law: [[500, 0], [2200, 0], [6400, 0.8]] },
    at(s) {
      s.price = price(s.law);
      s.missed = s.price - 1;
      s.alarms = math.tail(Z95 / Math.sqrt(s.price)) * 2;
    },
    kind: "False alarms, where 5% were promised",
    figure: (s) => ({ text: pct(s.alarms), tone: s.alarms > 0.06 ? "amber" : "" }),
    say: (s) => (s.missed < 0.05 ? "A law that forgets: the long memory of the shocks does no harm." : `The ordinary error counts the ridge, and misses ${fixed(s.missed, 1)} times as much beside it.`),
    note: "Every year of a state with every other, over twenty. The shocks fade by a fifth a year.",
    draw(p, s, box) {
      const c = land(box), { see, tall } = c, small = box.small, at = (t, u, h) => see((t - MID) / MID, h * tall, (u - MID) / MID), lamp = { r: 1, k: 0.5, tone: "amber" };
      p.as("ground", { from: null });
      for (const [t0, u0, t1, u1] of [[0, 0, 19, 0], [19, 0, 19, 19], [19, 19, 0, 19], [0, 19, 0, 0]]) { const a = at(t0, u0, 0), b = at(t1, u1, 0); p.hairline(a[0], a[1], b[0], b[1], { k: 0.18 }); }
      p.as("slopes", { from: null });
      for (const u of ROW) p.path(ROW.map((t) => at(t, u, kept(s.law, Math.abs(t - u)))), { tone: "amber", w: small ? 0.5 : 0.75, k: (i) => 0.05 + 0.6 * kept(s.law, Math.abs(i - u)) });
      p.as("pairs");
      for (const u of ROW) for (const t of ROW) {
        const far = Math.abs(t - u), h = kept(s.law, far), a = at(t, u, 0), b = at(t, u, h);
        p.beam(a[0], a[1], b[0], b[1], { w: (small ? 0.4 : 0.6) * b[2], core: far ? 0.3 * h : 0.55, glow: far ? 0.16 * h : 0.35, heat: 0.2, tone: far ? "amber" : "white" });
      }
      p.as("tops", { from: "pairs" });
      for (const u of ROW) for (const t of ROW) {
        const far = Math.abs(t - u), h = kept(s.law, far), b = at(t, u, h);
        lamp.r = (small ? 1.1 : 1.9) * b[2] * (far ? 0.55 + 0.4 * h : 1.2); lamp.k = far ? 0.14 + 0.6 * h : 0.92; lamp.tone = far ? "amber" : "white";
        p.point(b[0], b[1], lamp);
      }
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.X(s.law), c.axis);
      const end = at(19, 19, 1), edge = at(6, 0, 0);
      p.label("first", end[0] + 6, end[1] - 6, small ? "20 counted" : "20 counted, each year with itself", { up: true, align: "r" });
      p.label("missed", edge[0], edge[1] + 8, `${Math.round(s.missed * YEARS)} missed`, { align: "c", tone: "amber", k: clamp(s.missed * 6, 0, 1) });
      p.label("fresh", box.x, box.foot, "the law forgets").label("stays", box.x + box.w, box.foot, "it stays for ever", { align: "r" });
    },
    touch: {
      key: "law", min: 0, max: 1, step: 0.05, after: 6500, label: "How much of the law is kept from year to year", hint: "Let the law remember, or forget",
      at: (s, box) => { const c = land(box); return [c.X(s.law), c.axis]; },
      of: (x, y, s, box) => land(box).V(x),
      near(x, y, s, box) { const c = land(box); return onLine(x, y, c.X(s.law), c.axis); },
      text: (s) => `the law keeps ${pct(s.law)} a year: ${pct(s.alarms)} false alarms`,
    },
  };

  const TRUTH = 0.5, STUDIES = 40, FIRMS = 100, FEW = 6, MANY = 20, STOPS = Object.freeze(Array.from({ length: (MANY - FEW) / 2 + 1 }, (_, i) => FEW + 2 * i));
  function nickell(rows, rho = TRUTH) { const A = 1 - (1 - rho ** rows) / (rows * (1 - rho)); return rho - (1 + rho) * A / (rows - 1 - 2 * rho * A / (1 - rho)); }
  function inside(y, from, rows, sums) {
    let a = 0, b = 0, ab = 0, aa = 0;
    for (let t = from; t < from + rows; t++) { a += y[t]; b += y[t + 1]; ab += y[t] * y[t + 1]; aa += y[t] * y[t]; }
    sums[0] += ab - a * b / rows; sums[1] += aa - a * a / rows;
  }
  function studies() {
    const r = rng("panel-halves-1"), y = new Float64Array(MANY + 1), start = 1 / Math.sqrt(1 - TRUTH * TRUTH), jog = Array.from({ length: STUDIES }, () => 2 * r.uniform() - 1);
    const full = STOPS.map(() => []), half = STOPS.map(() => []);
    for (let study = 0; study < STUDIES; study++) {
      const all = STOPS.map(() => [[0, 0], [0, 0], [0, 0]]);
      for (let firm = 0; firm < FIRMS; firm++) {
        y[0] = start * r.normal();
        for (let t = 1; t <= MANY; t++) y[t] = TRUTH * y[t - 1] + r.normal();
        STOPS.forEach((rows, i) => { inside(y, 0, rows, all[i][0]); inside(y, 0, rows / 2, all[i][1]); inside(y, rows / 2, rows / 2, all[i][2]); });
      }
      all.forEach(([one, left, right], i) => { full[i].push(one[0] / one[1]); half[i].push((left[0] / left[1] + right[0] / right[1]) / 2); });
    }
    return { full, half, jog };
  }
  function place(rows) {
    const v = clamp(rows, FEW, MANY), i = Math.min(STOPS.length - 2, Math.floor((v - FEW) / 2)), a = STOPS[i], b = STOPS[i + 1], u = (1 / a - 1 / v) / (1 / a - 1 / b), w = ease(clamp((u - 0.5) * 1.6 + 0.5, 0, 1));
    return { i, w, rows: w < 0.5 ? a : b, back: mix(1 / a, 1 / b, w) };
  }
  const wall = (box) => { const x0 = box.x + (box.small ? 14 : 26), x1 = box.x + box.w - (box.small ? 10 : 18), y1 = box.y + 2, y0 = box.y + box.h - 2; return { x0, x1, y0, y1, X: (back) => mix(x1, x0, back * FEW / 2), Y: (v) => mix(y0, y1, (v + 0.2) / 0.9), back: (x) => (x1 - x) / (x1 - x0) * 2 / FEW }; };
  const halves = {
    id: "halves", enter: 1200, hold: 10400, after: 700,
    drive: { rows: [[600, 6], [1700, 6], [4400, 20], [7200, 10]] },
    at(s) {
      s.now = place(s.rows);
      s.n = s.now.rows;
      s.whole = nickell(s.n);
      s.split = nickell(s.n / 2);
      s.ends = 2 * s.whole - s.split;
    },
    kind: (s) => `Reported for a memory of 0.50, with ${s.n} rows a firm`,
    figure: (s) => ({ text: fixed(s.whole, 2), tone: "amber" }),
    say: (s) => `Half the rows miss by about twice as much. The line through both ends at ${fixed(s.ends, 2)}.`,
    note: "Forty simulated studies of 100 firms. More firms would narrow the clouds, not move them.",
    draw(p, s, box) {
      const c = wall(box), { X, Y } = c, { i, w, back } = s.now, small = box.small, xf = X(back), xh = X(2 * back), size = small ? 1.3 : 2.1, sway = small ? 5 : 10;
      const glide = (list, k) => mix(list[i][k], list[i + 1][k], w), law = (d) => mix(nickell(STOPS[i] / d), nickell(STOPS[i + 1] / d), w), whole = law(1), split = law(2), ends = 2 * whole - split;
      p.as("axis", { from: null }).hairline(c.x0 - 8, c.y0, c.x1, c.y0, { k: 0.24 }).hairline(c.x1, c.y0, c.x1, c.y1 - 8, { k: 0.3 }).hairline(xf, c.y0 - 26, xf, Y(whole), { k: 0.12 }).hairline(xh, c.y0, xh, Y(split), { k: 0.12 });
      p.as("truth", { from: null }).dash(c.x0 - 8, Y(TRUTH), c.x1, Y(TRUTH), { on: small ? 5 : 8, off: small ? 5 : 7, k: 0.5, w: 0.8 });
      p.as("home", { from: null }).path(Array.from({ length: 41 }, (_, k) => { const at = 2 / FEW * (1 - k / 40); return [X(at), Y(at ? nickell(1 / at) : TRUTH)]; }), { tone: "ice", w: small ? 0.5 : 0.7, k: 0.26 });
      p.as("rays", { from: null });
      for (let k = 0; k < STUDIES; k++) { const f = glide(s.full, k), h = glide(s.half, k); p.hairline(xh, Y(h), c.x1, Y(2 * f - h), { k: small ? 0.07 : 0.09 }); }
      p.as("line", { from: null }).beam(xh, Y(split), c.x1, Y(ends), { tone: "ice", w: small ? 0.9 : 1.3, k: 0.85 });
      p.as("miss", { from: null });
      for (const [x, v] of [[xf, whole], [xh, split]]) p.beam(x, Y(TRUTH), x, Y(v), { tone: "amber", w: small ? 1 : 1.5, core: 0.95, glow: 0.55, heat: 0.3 });
      p.as("studies", { from: "tops" });
      for (let k = 0; k < STUDIES; k++) p.point(xf + s.jog[k] * sway, Y(glide(s.full, k)), { r: size, k: 0.5, tone: "white" });
      for (let k = 0; k < STUDIES; k++) p.point(xh + s.jog[k] * sway, Y(glide(s.half, k)), { r: size, k: 0.42, tone: "white" });
      for (let k = 0; k < STUDIES; k++) p.point(c.x1 + (small ? 4 : 8) * s.jog[k], Y(2 * glide(s.full, k) - glide(s.half, k)), { r: size * 0.85, k: 0.34, tone: "white" });
      p.me(xf, Y(whole));
      p.label("true", box.x, Y(TRUTH) - 6, small ? "true memory" : "the true memory, 0.50", { up: true });
      p.label("full", xf, c.y0 - 6, `${s.n} rows`, { align: "c", up: true, hot: true });
      p.label("half", xh + 20, box.foot, `halves of ${s.n / 2}`, { align: "r" });
      p.label("ever", box.x + box.w, box.foot, "for ever", { align: "r" });
      p.label("ends", c.x1 - (small ? 7 : 14), Y(TRUTH) - 8, fixed(s.ends, 2), { align: "r", up: true, tone: "ice", fig: true });
    },
    touch: {
      key: "rows", min: FEW, max: MANY, step: 2, after: 7300, label: "Rows per firm", hint: "Give the firms more years, or fewer",
      at: (s, box) => { const c = wall(box); return [c.X(s.now.back), c.Y(mix(nickell(STOPS[s.now.i]), nickell(STOPS[s.now.i + 1]), s.now.w))]; },
      of: (x, y, s, box) => { const back = wall(box).back(x); return back > 1 / MANY ? clamp(1 / back, FEW, MANY) : MANY; },
      near(x, y, s, box) { const c = wall(box); return Math.abs(x - c.X(s.now.back)) < 28 && Math.abs(y - c.Y(s.whole)) < 34; },
      text: (s) => `${s.n} rows a firm: ${fixed(s.whole, 2)} is reported, the two halves say ${fixed(s.split, 2)}`,
    },
  };

  const list = (text) => text.split(",").map((v) => Number(v) / 1000), DOSE = list(DOSES), FALL = list(FALLS), LANDS = DOSE.length, CHOSEN = 60, LAST = LANDS - CHOSEN;
  const STORM = math.mean(FALL), NAMED = Object.freeze([[6, "DR Congo"], [183, "Mongolia"]]);
  function choose(first) {
    let dose = 0, fall = 0, doseAll = 0, fallAll = 0;
    for (let i = 0; i < LANDS; i++) { doseAll += DOSE[i]; fallAll += FALL[i]; if (i >= first && i < first + CHOSEN) { dose += DOSE[i]; fall += FALL[i]; } }
    const rest = (fallAll - fall) / LAST;
    return { dose: dose / CHOSEN, fall: fall / CHOSEN, restDose: (doseAll - dose) / LAST, rest, seems: fall / CHOSEN - rest };
  }
  const sea = (box) => { const c = slide(box), x0 = box.x + 6, x1 = box.x + box.w - 6, y0 = c.base - (box.small ? 0 : 14), y1 = box.y + 22; return { ...c, X: (d) => mix(x0, x1, (d + 0.34) / 2.83), Y: (v) => mix(y1, y0, (0.65 - v) / 4.7), S: (v) => mix(c.x0, c.x1, v / LAST), V: (x) => LAST * (x - c.x0) / (c.x1 - c.x0) }; };
  const storm = {
    id: "storm", kind: "What the programme seems to do", enter: 1200, hold: 10200, after: 700,
    drive: { pace: [[600, 77], [2400, 77], [7000, 128]] },
    at(s) {
      s.first = Math.round(clamp(s.pace, 0, LAST));
      Object.assign(s, choose(s.first));
      s.idle = Math.abs(s.seems) < 0.06;
    },
    figure: (s) => ({ text: signed(s.seems, 2), tone: s.idle ? "" : "amber" }),
    say(s) {
      if (s.idle) return "Chosen from the middle, the programme seems to do nothing. That is the truth.";
      const who = s.first === LAST ? "the sixty fastest falls" : s.first === 0 ? "the sixty slowest falls" : s.seems < 0 ? "faster falls than elsewhere" : "slower falls than elsewhere";
      return `With ${who}, an idle programme seems to ${s.seems < 0 ? "cut" : "raise"} births by ${fixed(Math.abs(s.seems), 2)}.`;
    },
    note: "Births per woman in 188 countries, 1960 to 2011, World Bank. The programme of 1985 is invented.",
    draw(p, s, box) {
      const c = sea(box), { X, Y } = c, small = box.small, calm = Y(0), x = X(s.dose);
      p.as("calm", { from: null }).hairline(X(-0.34), calm, X(2.49), calm, { k: 0.26 });
      p.as("rain", { from: null });
      for (let i = 0; i < LANDS; i++) { const u = clamp(Math.min(i - s.first + 1, s.first + CHOSEN - i), 0, 1); p.beam(X(DOSE[i]), calm, X(DOSE[i]), Y(FALL[i]), { w: small ? 0.45 : 0.6, core: 0.07 + 0.2 * u, glow: 0.03 + 0.1 * u, heat: 0, tone: "white" }); }
      p.as("law", { from: null }).beam(X(-0.34), Y(-0.34 * STORM), X(2.49), Y(2.49 * STORM), { tone: "ice", w: small ? 0.8 : 1.1, core: 0.3, glow: 0.34, heat: 0 });
      p.as("lands", { from: "studies" });
      for (let i = 0; i < LANDS; i++) { const u = clamp(Math.min(i - s.first + 1, s.first + CHOSEN - i), 0, 1); p.point(X(DOSE[i]), Y(FALL[i]), { r: (small ? 1.5 : 2.4) * (0.8 + 0.3 * u), k: 0.2 + 0.62 * u, tone: "white" }); }
      p.as("others", { from: null }).dash(X(-0.34), Y(s.rest), X(2.49), Y(s.rest), { on: small ? 5 : 8, off: small ? 5 : 7, k: 0.5, w: 0.8 });
      p.as("seems", { from: null }).beam(x, Y(s.rest), x, Y(s.fall), { tone: "amber", w: small ? 1.4 : 2.1, core: 1.1 * clamp(Math.abs(s.seems) * 6, 0, 1), glow: 0.7 * clamp(Math.abs(s.seems) * 3, 0, 1), heat: 0.35 });
      p.as("middle", { from: null }).ring(x, Y(s.fall), small ? 5 : 8, { k: 0.8 });
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.S(s.pace), c.axis);
      p.label("rest", box.x, Y(s.rest) + 6, small ? "year effects" : "the fall that year effects expect of all", {});
      p.label("slow", box.x, box.foot, "slowest falls").label("fast", box.x + box.w, box.foot, "fastest falls", { align: "r" });
      const [[high, top], [low, deep]] = NAMED;
      p.label("top", X(DOSE[high]) - 4, Y(FALL[high]) - 7, top, { up: true, quiet: true });
      if (!small) p.label("deep", X(DOSE[low]) + 4, Y(FALL[low]) + 6, deep, { align: "r", quiet: true });
    },
    touch: {
      key: "pace", min: 0, max: LAST, step: 1, after: 7100, label: "Which sixty countries are chosen", hint: "Choose other countries for the programme",
      at: (s, box) => { const c = sea(box); return [c.S(s.pace), c.axis]; },
      of: (x, y, s, box) => sea(box).V(x),
      near(x, y, s, box) { const c = sea(box); return onLine(x, y, c.S(s.pace), c.axis); },
      text: (s) => `countries ${s.first + 1} to ${s.first + CHOSEN} from the slowest fall: births seem to change by ${signed(s.seems, 2)}`,
    },
  };

  const film = { title: "Panel data", poster: "storm", make: studies, pictures: [memories, halves, storm], pure: { YEARS, FADE, kept, price, TRUTH, STOPS, STUDIES, FIRMS, nickell, place, land, DOSE, FALL, LANDS, CHOSEN, LAST, STORM, NAMED, choose } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("panel-hands", film);
})();
