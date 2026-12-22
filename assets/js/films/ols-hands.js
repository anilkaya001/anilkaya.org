(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, scatter, fixed, signed, rng, math } = L;
  const LAWS = "-1429,189,140,160,14,11,2,4,10,22,12,14,14,23,38,8,0,7,9,3,36,10,7,14,9,5,15,22,7,9,20,3,22,25,1,8,1,1,1,2,2,17,7,0,1,1,14,11,1,5,2,15,4,9,0,3,8,2,3,5,0,8,13,6,12,1,3,1,2,5,1,4,14,20,4,5,3,2,20,1,5,2,3,6,13,7,8,1,16,10,1,1,1,4,4,6,1,1,5,3,0,9,1,5,1,9,6,7,1,0,0,8,0,13,11,0,1,8,1,3,1,5,1,12,0,3,3,10,8,1,2,0,3,2,0,2,2,6,0,5,1,2,7,4,5,5,5,9,10,4,6,1,3,10,4,2,10,7,3,8,1,2,1,2,2,2,8,2,1,3,3,7,3,13,5,1,1,2,5,12,0,10,0,6,7,3,3,1,7,1,11,3,6,3,6,7,3,4,3,4,3,6,0,3,0,5,18,7,10,1,3,5,1,2,2,6,5,1,15,1,7,6,4,2,4,26,3,9,3,8,3,12,8,4,7,3,0,3,1,11,2,15,9,21,2,5,9,3,15,5,5,2,4,0,17,4,6,22,14,1,1,8,5,0,2,2,62,8,15,8,16,2,12,9,10,18,13,5,8,3,2,18,31,10,17,10,70,12,3,52,29,11,45,32,10,36,76,151,122,336;-11,2,2,-5,1,2,-6,-7,-10,-4,-5,-4,1,1,2,1,1,1,1,2,1,-5,1,-4,1,1,2,1,1,2,-5,-10,1,1,1,2,1,-3,-9,-4,-5,-4,-2,2,-2,1,0,0,1,1,1,-4,-5,-2,-4,-3,-4,1,0,1,1,-2,1,1,0,1,0,1,0,1,-3,-3,0,1,1,1,0,-3,0,-2,1,0,1,1,-1,-3,-1,-2,-1,0,0,0,1,-2,1,-2,0,-2,-1,0,-1,-1,-2,-1,0,-1,-2,0,-1,-2,1,0,0,0,0,-2,-1,0,0,-1,-1,1,0,-1,-1,-1,0,-1,-1,1,-1,-1,0,0,0,0,-1,0,0,0,-1,0,-1,0,0,0,-1,0,0,0,0,0,0,0,0,1,1,1,0,1,0,0,0,1,0,1,1,1,0,1,0,0,0,1,1,0,1,0,-1,0,2,0,0,0,1,-1,0,2,2,2,2,1,0,1,1,1,0,0,2,1,0,2,3,1,2,-1,0,0,-1,1,3,0,1,-1,2,-1,-1,-1,-1,2,5,-1,2,-1,-1,2,2,2,4,5,-1,-1,-1,2,-1,-1,-1,2,-2,0,5,3,7,4,-1,2,2,-1,-1,0,-1,4,3,3,0,4,5,7,-1,2,3,-1,-2,-2,-1,8,-2,-2,3,-2,-1,-1,-1,-1,-1,5,10,-2,-2,-2,-1,-2,-1,5,-1,8,-2,6,4,5,-2,-2,5,5,-2,-2,6,-2,7,-4;4,7,7,4,5,-3,3,2,3,4,3,3,5,-4,-9,-3,6,-8,-2,5,6,2,-5,2,4,-3,5,-2,-6,4,1,1,4,3,3,4,-2,2,1,1,1,1,2,3,2,-10,-4,4,-2,2,-4,1,1,2,1,1,1,-1,2,-1,-1,1,3,-4,3,-4,-4,2,-3,-1,1,2,-4,-7,-4,-1,3,1,-3,2,1,2,-2,2,2,-1,1,2,1,2,-2,-2,-2,1,2,1,2,1,1,-3,1,1,0,0,1,1,1,1,0,1,-2,1,1,-2,1,0,0,0,1,1,0,-1,1,-1,0,1,-1,1,0,0,0,-1,-1,0,0,-1,0,0,0,-1,0,-1,0,0,0,-1,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1,-1,0,0,-1,0,0,0,0,-1,0,0,0,1,0,0,0,-1,-1,0,0,-1,-1,0,-2,-1,-2,0,0,-1,3,-1,-1,0,2,0,-1,-1,-2,-1,0,0,-1,-2,1,-2,-2,-1,-1,1,-1,3,-1,-2,-2,3,1,-2,0,1,-1,3,3,-2,-1,-1,-1,-2,-2,-2,-3,-2,3,2,-3,-1,5,7,-2,-1,0,-1,-3,-2,-2,5,-3,-5,1,-2,-1,-2,4,-2,-2,-2,-4,-2,-3,7,-4,-4,1,0,-4,7,-3,-5,-5,-5,-5,-4,-4,-3,0,2,6,-5,-5,3,4,-4,-6,-3,7,-4,-5,-4,4,-6,-5,-5,5,-7,-4,-9,-7,-12;-5,-12,-2,2,4,14,-5,-4,23,5,2,1,-1,1,15,3,-3,11,11,-7,2,-4,-1,3,3,1,2,10,9,-2,-2,-1,-1,-5,2,2,2,2,0,-2,10,6,0,0,2,-9,7,1,7,-5,7,3,8,1,2,3,2,6,0,2,3,5,2,8,0,6,8,-1,8,2,2,-2,5,-5,7,5,1,3,7,2,1,0,2,0,3,0,0,0,1,-1,0,3,0,5,0,2,0,0,1,-3,1,2,2,0,-1,1,4,-1,1,3,4,0,0,-2,0,0,0,0,0,0,1,0,0,2,0,1,1,0,2,0,0,0,1,1,1,2,1,-1,0,-1,1,1,0,0,1,0,0,0,0,0,0,-1,0,0,0,-1,0,0,-1,1,1,0,1,0,-1,0,-1,0,-1,-1,1,0,1,-3,1,-2,0,-1,-1,0,-2,1,-1,0,-1,0,2,1,-1,-2,1,-1,3,-1,-1,1,-3,-1,-4,0,2,-3,2,-1,-1,1,-1,0,0,0,-5,1,-2,-3,-2,-1,-1,-6,-1,-3,1,-1,-2,-4,-6,-3,-4,-2,-7,-7,-1,1,0,0,1,1,4,-1,-9,7,-11,-5,1,-5,1,-1,-3,-10,3,-1,-8,-2,-2,-1,1,3,2,-16,0,-3,-3,-13,0,2,-4,4,7,-13,-4,0,1,2,7,-1,-1,3,5,-4,2,2,2,-12,-1,-8,2,2,3,-9,-2,-2,-15,11,-3,-12,0,-1,-14,4,-3,5;-14,2,3,0,2,-3,0,0,-58,4,3,0,-45,3,-36,-4,2,-29,-3,1,-47,0,-2,-8,1,3,-43,-2,-23,1,0,-40,2,2,1,-35,-2,0,-37,1,-28,-16,2,-9,2,-27,-19,-32,-1,1,-18,-12,-23,0,-11,-11,-11,-1,1,-3,2,-1,1,-19,-8,-14,-18,1,-18,2,-9,0,-13,-18,-16,0,-21,-9,-14,1,1,-15,-1,-5,0,-17,0,0,1,-5,-1,-8,-2,-13,-5,-6,1,-2,-2,-11,0,0,-6,0,-3,0,-11,-3,1,-8,-7,-10,-8,-7,1,-9,1,-2,1,1,0,0,-6,-4,-1,0,-3,0,-4,0,-1,-4,-2,-1,0,-3,-3,0,0,-2,-2,-1,-2,-1,-2,-1,-1,0,0,0,0,0,1,0,-1,0,0,2,1,3,0,0,3,3,0,1,2,3,0,1,0,6,-1,8,-1,5,7,0,0,8,7,-1,0,8,-1,-1,0,2,0,6,10,0,11,0,-1,2,8,-1,12,-1,0,7,12,0,6,-1,1,-1,6,0,14,0,0,10,-2,-1,20,13,1,0,22,1,-2,12,15,0,1,4,20,20,-1,-1,-1,-1,1,1,-2,0,20,24,28,0,31,15,25,0,-2,23,8,34,2,-1,-1,6,2,1,0,38,12,-3,-2,28,12,-2,-3,32,-2,32,-3,14,38,-2,-2,-1,-1,-3,41,-4,2,-3,-2,3,-4,0,-3,8,3,1,-5,-5,4,-3,-5,1,-4,-1,1,-4,-6,-4;-15,-4,-3,-4,3,3,-6,-5,-13,1,1,-4,-21,0,-10,-4,-2,-14,2,-2,-13,-3,-5,-5,2,0,-11,3,-12,-1,-3,-11,-1,-2,1,-9,-3,-2,-11,-3,-11,-5,0,-4,0,-16,-9,-8,1,-1,-9,-7,-10,-1,-8,-7,-7,1,1,-2,1,1,1,-5,-4,-7,-5,0,-4,0,-6,-2,-6,-11,-3,1,-6,-3,-4,0,1,-7,-2,-3,1,-6,0,-1,0,-3,-2,-4,-1,-4,-2,-3,1,-2,-1,-6,-1,1,-2,0,-2,0,-3,-3,0,-3,-2,-3,-4,-5,0,-2,0,-1,1,0,0,-1,-3,-2,-1,0,-1,0,-1,0,0,-1,-1,-1,0,-1,-1,-1,0,-1,0,-1,-1,0,-1,0,0,-1,0,0,0,0,0,1,0,0,0,1,1,1,0,0,2,2,0,0,1,0,0,0,0,1,1,2,0,2,3,1,0,2,2,1,-1,4,0,-1,0,1,-1,2,5,0,6,-1,0,2,4,0,4,-1,1,2,6,-1,4,0,1,0,3,1,7,3,-2,6,-1,-1,5,4,2,0,6,2,0,6,4,-2,-1,3,8,8,-1,0,-1,2,3,3,2,2,6,14,6,-1,9,5,13,1,0,6,6,10,-2,-1,-1,3,4,2,4,9,5,0,-1,8,6,1,-1,19,2,9,-2,7,18,1,2,-2,-2,1,24,0,7,2,2,-3,0,-2,2,9,8,-3,1,1,-4,3,2,-3,0,-3,-4,4,2,6";
  const IRELAND = "-30,3,15,10,9,1,-2,-7,-2,12,14,9,-4,-7,-7,-16,-2,2,3,4,5,-11,-6,-15,-11,-3,1,-8,-8,-1,11,5,0,-1,1,8,11,8,8,2,4,11,8,3,2,-4,9,11,11,1,3,1";
  const INCOME = "3771,102,0,210,27,44,46,2,37,98,68,69,71,66,25,87,7,117,31,66,27,27,26,4,42,5,43,120,70,43,45,16,2,25,7,113,27,2,32,6,76,11,49,52,36,22,4,32,56,19,27,75,65,17,88,20,69,16,27,4,43,74,34,166,11,3,67,88,19,2,7,21,40,7,15,146,1,5,14,30,63,10,3,41,67,63,55,23,85,172,115,28,59,37,3,0,47,101,52,85,1,1,9,14,10,31,29,2,125,34,58,69,57,4,15,52,2,34,4,31,22,3,17,28,20,47,48,144,20,10,12,23,70,51,19,23,26,38,18,17,0,0,31,25,2,9,99,53,6,2,13,21,84,14,89,85,78,37,21,48,66,133,114,16,211,92,74,204,53,39,44,101,27,64,0,136,36,16,105,11,181,39,85,35,85,11,32,51,148,106,12,65,2,192,265,281,46,57,146,269,26,61,169,475,34,261,192,80,54,73,37,50,444,19,79,186,1550,265,127,194,346,356,404,50,563,96,423,1576,844,474,918,654,539,2708,21353";
  const FOOD = "27656,24232,24232,28480,26600,30544,33500,25584,31956,33800,30652,26371,38636,24881,35360,37232,30100,29692,33384,32742,29757,40850,35464,33800,31772,36088,41860,40132,39060,39260,44200,29920,31096,37480,36140,45240,37778,34845,47320,46800,35349,39967,39576,46800,42328,40622,41964,36152,44356,44410,37800,44456,38532,41236,44486,48348,42780,33100,43110,40300,45982,40404,42432,43600,50340,56120,49660,38346,58120,50880,35764,46696,44200,48406,48258,51272,49732,39700,44845,43681,38394,53875,43300,52270,52676,52260,42904,49556,41640,48552,40080,52000,55073,57791,50336,57208,46290,39205,59120,58852,63076,62800,75712,62080,61476,57628,65884,58864,58835,52838,43034,67944,62470,63180,63755,63312,65460,50063,55315,51562,69368,60048,69368,58254,47632,48568,58852,59317,59062,72840,64012,54388,51896,54860,51792,61451,63380,67080,60864,62112,62112,62112,65000,68042,69680,68176,52349,82160,57052,63059,52780,70044,61964,68000,54340,73424,70890,64599,77502,70848,62845,51126,74253,75032,59684,70876,81331,58814,66420,81068,81120,82000,61256,86060,58022,69620,53476,64048,83096,76908,77480,81158,73782,80736,76128,92558,80135,77276,90740,77676,81090,71210,93498,74524,83096,102232,79534,66201,95952,70056,67495,92975,89024,77145,104988,81536,83780,116200,97700,88328,107146,69217,87907,72639,113816,86532,114342,83144,99396,98300,91289,103357,96839,130572,125096,150978,106795,131880,157039,150437,142480,130115,86392,203268,182720";
  const PAIRS = "4,234,90,176,20,110,17,211,17,213,77,217,16,217,24,200,24,174,3,125,37,199,47,150,37,220,3,134,3,132,3,222,19,222,19,203,50,164,52,226,61,226,79,215,59,231,0,231,133,231,18,231,148,219,78,219,72,206,62,212,89,221,63,221,22,218,53,218,53,193,42,209,25,160,25,196,58,182,25,152,128,230,91,230,189,230,157,230,41,184,123,227,187,227,135,227,139,227,74,227,73,202,29,194,54,180,28,190,28,121,136,224,14,224,60,208,14,105,14,108,183,216,9,51,201,229,107,229,83,229,6,229,48,159,49,156,66,223,6,223,93,162,9,98,9,163,69,228,113,228,6,228,81,228,64,198,15,170,15,171,15,155,103,204,55,214,21,214,21,100,26,192,26,233,158,233,30,233,122,185,12,106";
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)), two = (v) => fixed(v, 2), list = (text) => text.split(",").map(Number);
  const added = (text) => { let sum = 0; return list(text).map((v) => (sum += v)); };
  const tight = (b) => b.small || b.w < 420;
  const plane = (b, x0, x1, y0, y1, w = b.w, h = b.h) => ({
    X: (v) => b.x + (v - x0) / (x1 - x0) * w, Y: (v) => b.y + (y1 - v) / (y1 - y0) * h, V: (y) => y1 - (y - b.y) / h * (y1 - y0), base: b.y + h,
  });

  const SIZES = [1, 2, 4, 13, 26, 52], LEAN = [0, 0.71, 0.72, 0.61, 0.85, 0.72], YEARS = 52, MANY = 300, BAR = 1.96;
  const NAMES = ["a year", "in two years", "in four years", "in thirteen years", "in twenty-six years", "a country"].map((v) => "One piece of news " + v);
  const glued = (v) => { const i = Math.min(SIZES.length - 2, Math.floor(v)); return [i, ease((v - i - 0.45) / 0.1)]; };
  const beyond = (t) => Math.abs(t) > BAR - 1e-9;
  function normal(share) {
    let a = -6, z = 6;
    for (let i = 0; i < 40; i++) { const m = (a + z) / 2; if (math.cdf(m) < share) a = m; else z = m; }
    return a;
  }
  const passed = (t) => t.reduce((n, v) => n + (beyond(v) ? 1 : 0), 0);
  const yearOf = (v) => { const i = Math.min(SIZES.length - 2, Math.floor(v)); return mix(SIZES[i], SIZES[i + 1], v - i) - 1; };
  function placeOf(year) {
    let i = 0;
    while (i < SIZES.length - 2 && year + 1 > SIZES[i + 1]) i++;
    return i + (year + 1 - SIZES[i]) / (SIZES[i + 1] - SIZES[i]);
  }
  const DEEP = -15.5, TALL = 20, FIELD = 0.74;
  const robust = {
    id: "robust", kind: "Called significant, of 300 made-up laws", enter: 1300, hold: 9800, after: 1000, start: { glue: 0 },
    drive: { rise: [[700, 0], [3200, 1]] },
    at(s) {
      const [i, u] = glued(s.glue);
      s.t = each(MANY, (k) => mix(s.laws[i][k], s.laws[i + 1][k], u) / 100);
      s.size = u < 0.5 ? i : i + 1;
      s.n = s.passes[s.size]; s.part = fixed(100 * s.n / MANY) + "%";
    },
    figure: (s) => ({ text: s.part, tone: s.n > 0.08 * MANY ? "amber" : "" }),
    say(s) {
      if (s.size === SIZES.length - 1) return NAMES[s.size] + ": " + s.part + " pass, as a 5% test promises.";
      return NAMES[s.size] + ": " + s.part + (s.size ? " of the false laws still pass." : " of laws nobody wrote pass the test.");
    },
    note: "Births per woman in 188 countries, 1960 to 2011, World Bank. The laws and their dates are drawn by lot.",
    draw(p, s, b) {
      const small = tight(b), h = b.h * FIELD, c = plane(b, 0, MANY, DEEP, TALL, b.w, h), pitch = b.w / MANY, zero = c.Y(0), half = Math.min(pitch * 0.34, 1.6);
      p.as("obs", { from: null, lag: 0.7, by: "x" });
      s.t.forEach((t, k) => { const on = beyond(t); p.mark(c.X(k + 0.5), zero, c.X(k + 0.5), c.Y(t * s.rise), half * p.z, on ? 0.62 : 0.3, on ? 0.12 : 0.01, on ? 0.2 : 0, on ? 4 : 0, 0); });
      p.as("tips", { from: null, lag: 0.7, by: "x" });
      s.t.forEach((t, k) => { const on = beyond(t); p.point(c.X(k + 0.5), c.Y(t * s.rise), { r: clamp(pitch * 0.5, 0.9, 2.2), k: on ? 0.86 : 0.5, tone: on ? "amber" : "white", glow: on ? 0.3 : 0 }); });
      p.as("bars", { from: null });
      for (const q of [BAR, -BAR]) p.dash(b.x, c.Y(q), b.x + b.w, c.Y(q), { k: 0.55, w: 0.6 });
      p.as("luck", { from: null }).path(s.luck.map((z, k) => [c.X((k + 0.5) / s.luck.length * MANY), c.Y(z)]), { tone: "ice", w: small ? 1 : 1.4, k: (k) => (Math.floor(k / Math.ceil(1000 / b.w)) % 2 ? 0 : 0.7) });
      p.label("laws", b.x, b.y, MANY + (small ? " made-up laws" : " made-up laws, a needle each"), { quiet: true });
      p.label("bar", b.x, c.Y(BAR) - 4, small ? "5% bar" : "beyond this bar a law counts as significant", { up: true, hot: true });
      p.label("luck", b.x + b.w * 0.62, c.Y(-BAR) + 5, small ? "luck alone" : "what luck alone would do", { tone: "ice" });
      const y0 = b.y + b.h * 0.87, tall = b.h * (small ? 0.085 : 0.075), X = (t) => b.x + (t + 0.5) / YEARS * b.w, Y = (t) => y0 - s.ireland[t] / 62 * tall, years = yearOf(s.glue), [stop, u] = glued(s.glue), tied = (t, size) => ((t + 1) % size ? 0.8 : 0);
      p.as("glue", { from: null });
      for (let t = 0; t < YEARS - 1; t++) p.beam(X(t), Y(t), X(t + 1), Y(t + 1), { tone: "ice", w: small ? 1.1 : 1.7, k: mix(tied(t, SIZES[stop]), tied(t, SIZES[stop + 1]), u) });
      p.as("years", { from: null });
      for (let t = 0; t < YEARS; t++) p.point(X(t), Y(t), { r: small ? 1.4 : 2.3, k: 0.62 });
      const i = Math.min(YEARS - 2, Math.floor(years)), x = X(years), y = mix(Y(i), Y(i + 1), years - i);
      p.me(x, y);
      p.label("left", b.x, b.foot, small ? "Ireland 1960" : "births in Ireland against their normal, 1960").label("right", b.x + b.w, b.foot, "2011", { align: "r" });
    },
    touch: {
      key: "glue", min: 0, max: SIZES.length - 1, step: 1, label: "Years glued into one piece", hint: "Glue the years together",
      at(s, b) {
        const years = yearOf(s.glue), i = Math.min(YEARS - 2, Math.floor(years)), Y = (t) => b.y + b.h * 0.87 - s.ireland[t] / 62 * b.h * (tight(b) ? 0.085 : 0.075);
        return [b.x + (years + 0.5) / YEARS * b.w, mix(Y(i), Y(i + 1), years - i)];
      },
      of: (x, y, s, b) => placeOf(clamp((x - b.x) / b.w * YEARS - 0.5, 0, YEARS - 1)),
      near: (x, y, s, b) => y > b.y + b.h * 0.8,
      text: (s) => NAMES[s.size] + ", " + s.part + " pass",
    },
  };

  const PEOPLE = 240, HALF = PEOPLE / 2, LEAD = 103, SEED = "ols-controls-10881";
  function course() {
    const r = rng(SEED), score = new Float64Array(PEOPLE), pay = new Float64Array(PEOPLE);
    for (let i = 0; i < PEOPLE; i++) { const able = r.normal(), luck = r.normal(), rest = r.normal(); score[i] = (i < HALF ? 1 : 0) + able + luck; pay[i] = 12 + score[i] + 2 * able + rest; }
    return { score, pay };
  }
  function compare({ score, pay }) {
    const mean = (v, a) => math.mean(v.subarray(a, a + HALF)), s1 = mean(score, 0), s0 = mean(score, HALF), y1 = mean(pay, 0), y0 = mean(pay, HALF);
    let sxx = 0, sxy = 0;
    for (let i = 0; i < PEOPLE; i++) { const d = score[i] - (i < HALF ? s1 : s0); sxx += d * d; sxy += d * pay[i]; }
    return { s1, s0, y1, y0, slope: sxy / sxx, common: (s1 + s0) / 2, lead: [score[LEAD], pay[LEAD]] };
  }
  const gapAt = (m, hold) => m.y1 - m.y0 - hold * m.slope * (m.s1 - m.s0);
  const PAY = [5.2, 19], SCORE = [-2.9, 3.9], ROOM = 0.78;
  const slid = (m, x, y, q) => [mix(x, m.common, q), y - q * m.slope * (x - m.common)];
  const controls = {
    id: "controls", kind: "Euros an hour, trained less untrained", enter: 1300, hold: 10200, after: 900,
    drive: { hold: [[1700, 0], [4700, 1]] },
    at(s) { s.gap = gapAt(s.m, s.hold); },
    figure: (s) => ({ text: signed(s.gap, 2), tone: s.gap > 0.03 ? "up" : s.gap < -0.03 ? "down" : "" }),
    say(s) {
      const lot = two(gapAt(s.m, 0));
      if (s.hold > 0.995) return "At equal scores the untrained are the abler. A gain of " + lot + " looks like a loss.";
      if (s.hold < 0.005) return "The lot was fair: the trained earn " + lot + " euros more an hour.";
      if (!s.held) return "Everybody slides to one score, and the gain " + (s.gap > 0 ? "melts on the way." : "turns into a loss.");
      if (Math.abs(s.gap) < 0.03) return "Half way to one score, the course seems to do nothing.";
      return fixed(100 * s.hold) + "% of the way to one score, " + (s.gap > 0 ? "the gain is down to " + two(s.gap) : "the course seems to cost " + two(-s.gap)) + ".";
    },
    note: "Simulated: 240 people, a smaller sample than the lesson\u2019s, with the same two numbers. The course truly adds 1 euro.",
    draw(p, s, b) {
      const small = tight(b), c = plane(b, ...SCORE, ...PAY, b.w * ROOM), m = s.m, q = s.hold, r = small ? 1.7 : clamp(b.w / 420, 2, 3.1), inside = (y) => y > b.y && y < c.base;
      p.as("floor", { from: null }).hairline(b.x, c.base, b.x + b.w * ROOM, c.base, { k: 0.26 });
      p.as("common", { from: null }).dash(c.X(m.common), b.y, c.X(m.common), c.base, { k: 0.2 + 0.4 * q, w: 0.7, tone: "ice" });
      p.as("obs", { lag: 0.5 });
      for (let i = 0; i < PEOPLE; i++) {
        const on = i < HALF, [u, v] = slid(m, s.score[i], s.pay[i], q), x = c.X(u) + q * (on ? 1 : -1) * (4 + b.w * 0.15 * scatter(i)), y = c.Y(v), seen = x > b.x && x < b.x + b.w * ROOM && inside(y);
        p.point(x, y, { r: on ? r : r * 0.86, k: seen ? (on ? 0.56 : 0.34) : 0, tone: on ? "white" : "flat", glow: on && seen ? 0.1 : 0 });
      }
      const A = slid(m, m.s1, m.y1, q), B = slid(m, m.s0, m.y0, q), xe = b.x + b.w * 0.92, ya = c.Y(A[1]), yb = c.Y(B[1]), w = small ? 1.2 : 1.8;
      p.as("track", { from: null });
      for (const [x, y] of [m.lead, [m.s0, m.y0]]) { const z = slid(m, x, y, 1); p.dash(c.X(x), c.Y(y), c.X(z[0]), c.Y(z[1]), { k: 0.55, w: 0.7, on: 4, off: 4 }); }
      p.as("levels", { from: null }).beam(c.X(A[0]), ya, xe, ya, { w: w * 0.7, k: 0.72 }).beam(c.X(B[0]), yb, xe, yb, { w: w * 0.7, k: 0.72, tone: "flat" });
      p.as("means", { from: null });
      for (const [Q, tone] of [[A, "white"], [B, "flat"]]) p.point(c.X(Q[0]), c.Y(Q[1]), { r: small ? 3.4 : 5, k: 0.9, tone }).ring(c.X(Q[0]), c.Y(Q[1]), small ? 7 : 11 * p.z, { n: 28, w: 0.8, k: 0.6, tone });
      const tone = s.gap > 0.03 ? "up" : s.gap < -0.03 ? "down" : "white";
      p.as("gap", { from: null }).beam(xe, yb, xe, ya, { tone, w: small ? 2.4 : 3.6, k: 0.95 });
      const xl = b.x + b.w * 0.985, lot = clamp(5 * q - 3.2, 0, 1);
      p.as("lot", { from: null });
      for (const [x0, y0, x1, y1] of [[xl, m.y0, xl, m.y1], [xl - 4, m.y0, xl + 4, m.y0], [xl - 4, m.y1, xl + 4, m.y1]]) p.beam(x0, c.Y(y0), x1, c.Y(y1), { tone: "up", k: 0.6 * lot });
      const hand = slid(m, ...m.lead, q);
      p.me(c.X(hand[0]), c.Y(hand[1]));
      const over = ya < yb;
      p.label("one", xe - 10, ya + (over ? -6 : 6), "trained", { align: "r", up: over, hot: true }).label("none", xe - 10, yb + (over ? 6 : -6), "untrained", { align: "r", up: !over });
      p.label("lot", b.x + b.w, Math.min(ya, yb, c.Y(m.y1)) - 25 * p.z, "the lot said " + signed(gapAt(m, 0), 2), { align: "r", up: true, tone: "up", k: lot });
      p.label("pay", b.x, b.y, small ? "pay by person" : "pay an hour, person by person", { quiet: true });
      p.label("across", b.x, b.foot, small ? "low score" : "a low score after the course").label("far", b.x + b.w * ROOM, b.foot, "a high one", { align: "r" });
      p.label("common", c.X(m.common) + 8, c.base - 3, "one score", { up: true, tone: "ice", k: clamp(q * 2 - 1, 0, 1) });
    },
    touch: {
      key: "hold", min: 0, max: 1, step: 0.05, label: "How far the score is held fixed", hint: "Slide everybody to one score",
      at(s, b) { const c = plane(b, ...SCORE, ...PAY, b.w * ROOM), [x, y] = slid(s.m, ...s.m.lead, s.hold); return [c.X(x), c.Y(y)]; },
      of(x, y, s, b) {
        const c = plane(b, ...SCORE, ...PAY, b.w * ROOM), a = s.m.lead, z = slid(s.m, ...s.m.lead, 1), x0 = c.X(a[0]), y0 = c.Y(a[1]), dx = c.X(z[0]) - x0, dy = c.Y(z[1]) - y0;
        const v = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy);
        return v < 0.01 ? 0 : v > 0.99 ? 1 : v;
      },
      text: (s) => fixed(100 * s.hold) + "% of the way to one score, trained less untrained " + signed(s.gap, 2),
    },
  };

  const LEAST = 5, INCOMES = [300, 3080], SPENT = [90, 2620], HERE = 2760;
  function lineAt(s, tau) {
    const [i, j] = s.pairs[tau - LEAST], b = (s.food[j] - s.food[i]) / (s.income[j] - s.income[i]);
    return { i, j, b, a: s.food[i] - b * s.income[i] };
  }
  const tenths = (n) => (n % 10 === 0 ? fixed(n / 10) + " in 10" : fixed(n) + " in 100");
  const quantile = {
    id: "quantile", kind: "Of the next franc, spent on food", enter: 1300, hold: 9800, after: 900,
    drive: { tau: [[1300, 50], [4000, 90]] },
    at(s) {
      s.at = Math.round(clamp(s.tau, LEAST, 100 - LEAST)); s.line = lineAt(s, s.at);
      s.cents = 100 * s.line.b; s.mean = 100 * s.ols.b; s.off = fixed(s.cents) - fixed(s.mean); s.right = !s.off;
    },
    figure: (s) => fixed(s.cents) + " centimes",
    say(s) {
      if (!s.held && s.at > 50 && s.at < 90) return "Higher up, more than the average\u2019s " + fixed(s.mean) + " centimes go to food.";
      return (s.right ? "Here " : s.at === 50 ? "On the middle line " : "On this line ") + fixed(s.cents) + " centimes of one more franc go to food" + (s.right ? ", as the average says." : ". The average says " + fixed(s.mean) + ".");
    },
    note: "235 working families of 1857, from Engel. The richest stands outside the frame.",
    draw(p, s, b) {
      const small = tight(b), c = plane(b, ...INCOMES, ...SPENT), r = small ? 1.6 : clamp(b.w / 460, 2, 3), { a, i, j } = s.line, slope = s.line.b, w = small ? 1.3 : 1.9, x0 = 377, x1 = 2920;
      p.as("floor", { from: null }).hairline(b.x, c.base, b.x + b.w, c.base, { k: 0.26 });
      p.as("obs", { lag: 0.5, by: "x" });
      for (let k = 0; k < s.income.length; k++) {
        const u = s.income[k], v = s.food[k], under = v < a + slope * u, seen = u < INCOMES[1] && v < SPENT[1], own = k === i || k === j;
        p.point(c.X(Math.min(u, INCOMES[1])), c.Y(Math.min(v, SPENT[1])), { r: own ? r * 1.5 : r, k: seen ? (own ? 0.95 : under ? 0.6 : 0.24) : 0, glow: own ? 0.5 : 0 });
      }
      p.as("fan", { from: null });
      for (const q of [10, 25, 50, 75, 90]) { const l = lineAt(s, q); p.hairline(c.X(x0), c.Y(l.a + l.b * x0), c.X(x1), c.Y(l.a + l.b * x1), { tone: "ice", k: 0.11 }); }
      const mean = (x) => s.ols.a + s.ols.b * x, tone = s.right ? "white" : "amber";
      p.as("mean", { from: null }).beam(c.X(x0), c.Y(mean(x0)), c.X(x1), c.Y(mean(x1)), { tone, w: w * 0.8, k: s.right ? 0.9 : 0.72 });
      p.as("line", { from: null }).beam(c.X(x0), c.Y(a + slope * x0), c.X(x1), c.Y(a + slope * x1), { tone: "ice", w, k: 0.92 });
      p.me(c.X(HERE), c.Y(a + slope * HERE));
      const at = c.Y(a + slope * HERE), up = at - c.Y(1775) > 25;
      p.label("line", b.x + b.w, Math.min(b.y, at - 42 * p.z), tenths(s.at) + " families below", { tone: "ice", fig: true, align: "r" });
      p.label("mean", b.x + b.w + 6, up ? c.Y(1775) : Math.max(c.Y(mean(HERE)), at) + 26 * p.z, "average " + fixed(s.mean), { align: "r", up, hot: s.right, tone: s.right ? "" : "amber" });
      p.label("food", b.x, b.y, b.w < 290 ? "food" : small ? "food, in francs" : "spent on food, francs a year", { quiet: true });
      for (const v of small ? [500, 1500, 2500] : [500, 1000, 1500, 2000, 2500]) p.label("t" + v, c.X(v), b.foot, (v > 500 ? "" : "income ") + fixed(v), { align: "c" });
    },
    touch: {
      key: "tau", min: LEAST, max: 100 - LEAST, step: 5, label: "Share of equals who spend less", hint: "Carry the line through the families",
      at: (s, b) => { const c = plane(b, ...INCOMES, ...SPENT); return [c.X(HERE), c.Y(s.line.a + s.line.b * HERE)]; },
      of(x, y, s, b) {
        const v = plane(b, ...INCOMES, ...SPENT).V(y);
        let best = LEAST;
        for (let q = LEAST; q <= 100 - LEAST; q++) { const l = lineAt(s, q), m = lineAt(s, best); if (Math.abs(l.a + l.b * HERE - v) < Math.abs(m.a + m.b * HERE - v)) best = q; }
        return best;
      },
      text: (s) => tenths(s.at) + " below the line, " + fixed(s.cents) + " centimes a franc",
    },
  };

  function make() {
    const income = added(INCOME).map((v) => v / 10), food = list(FOOD).map((v) => v / 100), q = list(PAIRS), world = course();
    const laws = [];
    LAWS.split(";").forEach((text, k) => laws.push(k ? list(text).map((v, i) => v + Math.round(LEAN[k] * laws[k - 1][i])) : added(text)));
    return { laws, passes: laws.map((l) => passed(l.map((v) => v / 100))), luck: each(225, (k) => normal((k + 0.5) / 225)), ireland: added(IRELAND), ...world, m: compare(world), income, food, pairs: each(q.length / 2, (k) => [q[2 * k], q[2 * k + 1]]), ols: math.line(income, food) };
  }
  const film = { title: "Least squares, by hand", poster: "quantile", make, pictures: [robust, controls, quantile] };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("ols-hands", film);
})();
