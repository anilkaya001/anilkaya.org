(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, fixed, signed, pct } = L;
  const GROWTHS = "-698,-267,-753,89,513,115,280,172,-108,-58,-318,210,102,263,-170,434,15,15,-309,590,69,248,499,364,-458,-85,46,74,-376,42,4,462,264,-223,-125,384,-233,-27,-398,-218,-22,198,-695,964,-94,-169,-111,411,566,-174,216,624,-96,-563,191,-423,13,-347,-175,-360,415,591,195,545,-55,-208,86,198,470,370,-427,-85,1398,-140,98,-98,-147,248,28,45,-819,178,880,595,-660,391,-532,-705,376,-352,-90,346,532,254,272,289,229,-32,-39,83,-30,311,-106,3,-88,-48,-139,-194,145,19,343,-171,157,-110,204,59,-69,58,-187,144,-91,-302,-544,-216,217,-82,-158,144,83,25,55,-286,-30,-57,191,21,127,-145,80,-252,-227,107,-46,-80,356,-58,20,-35,242,92,-154,12,-11,118,272,-139,-110,174,304,-351,415,-340,-100,-371,58,-375,-106,76,-195,-142,-327,-97,60,318,-102,-153,-46,-46,24,71,-204,19,-160,336,-245,-291,88,-250,-3,38,-142,-389,-22,-528,-578,-718,-241,-7", PRICES = "-210,221,-193,-99,-20,-1,-29,11,-202,35,-168,-79,87,-93,44,-231,-133,-16,-3,-46,-6,-104,9,209,-174,148,-442,27,54,116,123,-18,159,-14,-29,155,8,66,36,125,-154,45,15,-196,22,-3,-139,-47,-60,80,108,452,-161,697,131,254,78,386,59,-432,5,-71,116,-431,108,109,15,318,-133,-76,80,166,321,162,83,217,432,155,389,294,-381,16,129,31,198,-123,-487,-296,539,-312,-374,-33,169,149,103,-46,-186,-85,-205,143,-141,-20,125,-807,160,30,329,148,-9,7,-66,-6,62,7,29,141,-31,-206,222,-40,45,402,-219,-351,-87,19,111,-11,-9,26,-47,-66,-120,4,-68,-17,65,-52,9,-9,-83,-70,35,104,-96,-21,-1,-224,-124,19,-95,-170,37,-25,-9,37,-72,50,-32,77,78,-174,106,-267,2,-265,-83,197,-16,96,10,-116,-133,66,77,-4,42,30,-117,102,-175,651,-523,-20,-58,-399,155,195,74,-8,283,-153,480,-923,-1007,178,563,486";
  const WORKED = "17,23,31,44,48,53,59,62,64,67,68,68,69,69,68,68,67,66,65,64|16,20,27,37,36,39,43,42,44,44,42,41,40,38,37,35,33,30,28,26|14,18,23,31,32,34,37,33,30,29,22,17,13,7,2,-3,-8,-12,-16,-20|14,16,21,27,28,28,29,24,18,15,7,1,-5,-13,-19,-25,-31,-37,-42,-47|14,17,23,31,33,34,35,28,23,19,11,4,-2,-9,-13,-17,-22,-25,-28,-31|11,14,23,29,33,30,24,0,-15,-21,-38,-50,-60,-73,-79,-86,-97,-103,-107,-112|8,11,20,26,28,23,16,-12,-28,-36,-54,-67,-79,-93,-103,-114,-130,-141,-151,-158|11,19,29,38,42,39,36,6,-11,-25,-48,-64,-79,-95,-106,-118,-135,-148,-164,-176|11,19,30,38,41,40,36,9,-7,-20,-46,-61,-77,-95,-107,-121,-137,-147,-160,-168|12,22,33,39,41,40,39,10,-7,-22,-53,-75,-95,-111,-126,-141,-155,-169,-182,-191|12,22,33,39,42,40,39,11,-5,-20,-53,-77,-99,-119,-136,-152,-169,-182,-195,-203|12,23,33,37,39,40,39,12,-4,-19,-50,-73,-92,-112,-128,-146,-161,-174,-188,-194|11,20,29,33,36,38,34,7,-10,-25,-58,-83,-105,-131,-152,-173,-188,-205,-221,-228", LOOKED = "16,18,21,27,33,23,12,-26,-45,-58,-87,-111,-138,-162,-178,-206,-228,-237,-255,-255|14,16,20,23,24,15,3,-38,-60,-73,-106,-133,-163,-190,-208,-235,-256,-269,-290,-291|14,16,23,26,29,23,15,-24,-43,-56,-83,-110,-134,-164,-183,-212,-233,-245,-265,-267|14,16,23,27,30,25,18,-19,-37,-47,-73,-99,-123,-152,-171,-200,-223,-233,-253,-253|11,15,21,22,24,19,13,-22,-43,-57,-83,-113,-138,-168,-187,-217,-240,-251,-274,-273|8,14,22,20,22,17,10,-29,-48,-63,-88,-119,-143,-176,-198,-225,-249,-257,-282,-280|11,19,27,27,30,27,22,-14,-32,-47,-71,-101,-126,-161,-184,-213,-237,-244,-270,-270|11,21,29,29,32,28,22,-13,-33,-48,-72,-100,-123,-157,-181,-210,-236,-243,-268,-269|12,22,29,29,31,27,20,-13,-33,-48,-72,-99,-119,-153,-180,-208,-234,-240,-262,-262|12,23,29,30,32,28,21,-13,-33,-49,-73,-101,-121,-155,-183,-211,-239,-246,-271,-271|12,22,26,26,26,24,16,-18,-40,-57,-81,-108,-128,-164,-193,-221,-249,-256,-279,-278|11,20,24,23,22,20,12,-24,-46,-61,-85,-112,-134,-169,-197,-225,-251,-258,-280,-280|12,20,25,23,24,22,16,-19,-42,-58,-83,-108,-130,-165,-193,-220,-252,-261,-285,-286";
  const RATES = "869,899,889,943,994,1019,814,825,717,713,714,656,606,531,544,561,567,619,576,576,648,722,803,867,815", PATHS = "365,116,-118,-322,-455,-587,-719,-853|360,123,-98,-301,-431,-560,-695,-827|357,131,-77,-277,-404,-530,-665,-796|355,141,-54,-248,-370,-493,-627,-754|355,163,-5,-183,-298,-411,-538,-658|361,192,52,-102,-207,-308,-422,-534|377,231,115,-12,-104,-191,-290,-392|393,263,162,53,-29,-107,-196,-289|420,311,227,141,73,6,-68,-148|465,388,326,268,219,168,113,53|495,439,393,351,314,275,232,185|529,499,473,449,426,402,374,345|550,537,525,514,504,491,477,461|562,560,558,557,556,554,552,548", HELD = "0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0|1,1,1,1,0,0,1,8,4,4,6,3,2,5,13,10,7,10,6,4,10,19,15,10,14,9,7,14,21,13,12,14,10,7,10|3,1,1,2,1,1,1,14,9,7,10,6,4,9,22,18,12,16,12,8,18,29,26,17,21,17,13,25,31,23,19,22,19,14,18|4,2,2,3,1,1,2,20,14,10,14,9,6,14,29,27,17,22,18,12,26,37,36,24,27,25,20,34,40,32,26,28,27,22,25|7,4,4,6,2,2,4,29,25,17,22,16,12,24,40,42,27,31,30,21,39,48,49,36,37,38,32,47,51,46,37,40,41,36,38|11,6,6,9,4,4,6,38,38,25,30,26,19,35,50,54,38,41,42,31,50,58,59,48,48,50,44,57,61,56,49,52,53,50,49|16,9,9,14,7,7,10,47,50,35,38,36,28,47,59,63,50,50,53,43,60,67,66,59,58,61,56,65,70,65,59,63,64,64,59|20,11,12,17,9,9,13,53,57,42,45,44,35,54,65,68,57,57,60,51,66,73,70,66,65,68,64,70,75,70,66,70,71,71,65|26,14,17,23,13,14,17,60,65,52,53,53,46,62,72,74,66,66,68,62,72,79,75,73,74,75,74,75,81,75,73,78,78,79,72|35,19,25,33,19,22,24,70,73,64,66,65,61,71,81,80,76,77,78,75,79,85,81,81,83,83,84,81,86,82,82,86,86,88,80|43,22,31,41,24,31,30,77,77,72,74,71,71,76,85,84,81,83,83,82,83,89,85,85,88,88,89,85,89,86,86,91,90,92,85|54,27,40,54,29,45,39,84,80,79,83,78,81,81,90,87,86,90,88,89,87,92,90,89,93,92,94,89,92,90,90,95,94,95,90|62,31,45,66,34,59,47,88,82,83,89,82,88,84,92,90,90,94,91,93,90,94,92,92,96,94,96,92,94,93,93,97,96,97,93|67,34,50,75,39,70,55,90,84,86,93,84,92,87,94,92,92,96,93,96,92,95,94,94,97,96,98,94,96,95,95,98,97,98,95";

  const list = (text) => text.split(",").map((v) => Number(v) / 100), table = (text) => text.split("|").map(list);
  const slide = (box) => { const axis = box.foot - 28, x0 = box.x + 6, x1 = box.x + box.w - 6; return { axis, x0, x1, base: axis - (box.small ? 24 : 34) }; };
  const head = (box, more = 0) => box.y + (box.y > 40 ? 18 * Math.max(1, box.W / 1440) : box.h < 200 ? 9 : 18) + more;
  const onLine = (x, y, at, axis) => Math.abs(x - at) < 26 && Math.abs(y - axis) < 26;
  const between = (v, last) => { const i = clamp(Math.floor(v), 0, last - 1), w = ease(clamp((v - i - 0.5) * 1.6 + 0.5, 0, 1)); return { i, w, n: w < 0.5 ? i : i + 1 }; };
  const glide = (rows, { i, w }, k) => mix(rows[i][k], rows[i + 1][k], w);
  const count = (last) => Array.from({ length: last + 1 }, (_, i) => i);

  const GROWTH = list(GROWTHS), PRICE = list(PRICES), QUARTERS = GROWTH.length, SUMMER = 57, AUTUMN = 194, REACH = 1.8;
  const cross = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0) / a.length;
  const ROOT = (() => { const a = Math.sqrt(cross(GROWTH, GROWTH)), b = cross(GROWTH, PRICE) / a; return Object.freeze([a, b, Math.sqrt(cross(PRICE, PRICE) - b * b)]); })();
  const START = Math.atan2(ROOT[1], ROOT[2]), ARC = 90 - START * 180 / Math.PI;
  const lay = (z, v) => [ROOT[0] * z, ROOT[1] * z + ROOT[2] * v], strip = (a, b) => { const z = a / ROOT[0]; return [z, (b - ROOT[1] * z) / ROOT[2]]; };
  function names(turn) {
    const a = START + turn * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), told = (i) => { const [z, v] = strip(GROWTH[i], PRICE[i]); return { demand: z * s + v * c, supply: z * c - v * s }; };
    return { share: s * s, demand: lay(s, c), supply: lay(c, -s), summer: told(SUMMER), autumn: told(AUTUMN) };
  }
  const field = (box) => { const x0 = box.x, x1 = box.x + box.w, y0 = box.y + box.h, y1 = box.y; return { X: (v) => mix(x0, x1, (v + 10.9) / 25.5), Y: (v) => mix(y0, y1, (v + 12.1) / 20.4), at: (x, y) => [25.5 * (x - x0) / (x1 - x0) - 10.9, 20.4 * (y0 - y) / (y0 - y1) - 12.1] }; };
  const reach = (v, top, low) => Math.min(3.9, ...v.map((a, i) => (a ? (a > 0 ? [14.3, top] : [-10.6, low])[i] / a : Infinity)));
  const stories = {
    id: "stories", enter: 1000, hold: 10400, after: 700,
    drive: { turn: [[600, 0], [1700, 0], [4900, ARC], [7400, 36]] },
    at(s) { Object.assign(s, names(s.turn)); },
    kind: "Of the surprises in output, demand made",
    figure: (s) => pct(s.share),
    say: (s) => `Demand\u2019s part in output\u2019s surprises. In 2008 demand fell by ${fixed(-s.autumn.demand, 1)}, and it falls in every story.`,
    note: "198 quarters, 1960 to 2009, less what four lags expected. Shocks count in standard deviations.",
    draw(p, s, box) {
      const { X, Y, at } = field(box), small = box.small, brief = small || box.h < 200, top = at(0, head(box, 4))[1], far = [reach(s.demand, top, -9), reach(s.supply, top, -9)];
      p.as("axis", { from: null }).hairline(X(-10.9), Y(0), X(14.6), Y(0), { k: 0.2 }).hairline(X(0), Y(-12.1), X(0), Y(8.3), { k: 0.2 });
      p.as("shape", { from: null }).path(count(72).map((i) => { const [a, b] = lay(REACH * Math.cos(i * Math.PI / 36), REACH * Math.sin(i * Math.PI / 36)); return [X(a), Y(b)]; }), { tone: "ice", w: small ? 0.5 : 0.7, k: 0.3 });
      p.as("quarters", { from: "studies" });
      for (let i = 0; i < QUARTERS; i++) { const named = i === SUMMER || i === AUTUMN; p.point(X(GROWTH[i]), Y(PRICE[i]), { r: (small ? 1.3 : 2) * (named ? 1.9 : 1), k: named ? 0.95 : 0.36, tone: "white" }); }
      p.as("names", { from: null });
      for (const [v, r, tone] of [[s.demand, far[0], "ice"], [s.supply, far[1], "violet"]]) {
        p.beam(X(0), Y(0), X(v[0] * r), Y(v[1] * r), { tone, w: small ? 0.7 : 1, k: 0.62 });
        const back = [-v[0], -v[1]], q = reach(back, 8, -11.8);
        p.beam(X(0), Y(0), X(back[0] * q), Y(back[1] * q), { tone, w: small ? 0.5 : 0.7, core: 0.2, glow: 0.12, heat: 0 });
      }
      p.as("told", { from: null });
      for (const [i, told] of [[SUMMER, s.summer], [AUTUMN, s.autumn]]) {
        const a = [s.demand[0] * told.demand, s.demand[1] * told.demand];
        p.beam(X(0), Y(0), X(a[0]), Y(a[1]), { tone: "ice", w: small ? 1.1 : 1.7, core: 0.9, glow: 0.5, heat: 0.2 });
        p.beam(X(a[0]), Y(a[1]), X(GROWTH[i]), Y(PRICE[i]), { tone: "violet", w: small ? 1.1 : 1.7, core: 0.9, glow: 0.5, heat: 0.2 });
      }
      p.me(X(s.demand[0] * REACH), Y(s.demand[1] * REACH));
      p.label("demand", X(s.demand[0] * far[0]), Y(s.demand[1] * far[0]) - 4, "demand", { align: "c", up: true, tone: "ice" });
      p.label("supply", X(s.supply[0] * far[1]), Y(s.supply[1] * far[1]) + 6, "supply", { align: "c", tone: "violet" });
      p.label("summer", X(GROWTH[SUMMER]), Y(PRICE[SUMMER]) - 9, small ? "1974" : "summer 1974", { align: "c", up: true, hot: true });
      p.label("autumn", X(GROWTH[AUTUMN]), Y(PRICE[AUTUMN]) + 7, small ? "2008" : "end of 2008", { align: "c", hot: true });
      p.label("prices", box.x, box.y, brief ? "prices up" : "prices higher than expected", { quiet: true });
      p.label("output", box.x + box.w, box.foot, brief ? "output up" : "output higher than expected", { align: "r", quiet: true });
    },
    touch: {
      key: "turn", min: 0, max: ARC, step: ARC / 32, after: 7500, label: "Angle of the two names", hint: "Turn the axes, the cloud does not mind",
      at: (s, box) => { const { X, Y } = field(box); return [X(s.demand[0] * REACH), Y(s.demand[1] * REACH)]; },
      of(x, y, s, box) {
        const [z, v] = strip(...field(box).at(x, y)), turn = (Math.atan2(z, v) - START) * 180 / Math.PI;
        return clamp(turn < ARC / 2 - 180 ? turn + 360 : turn, 0, ARC);
      },
      near(x, y, s, box) { const { X, Y } = field(box); return Math.hypot(x - X(s.demand[0] * REACH), y - Y(s.demand[1] * REACH)) < 32; },
      text: (s) => `demand makes ${pct(s.share)} of output\u2019s surprises; in 2008 it fell by ${fixed(-s.autumn.demand, 1)}`,
    },
  };

  const FEW = 4, MANY = 16, FAR = 20, WORK = table(WORKED).map((row) => [0, ...row]), LOOK = table(LOOKED).map((row) => [0, ...row]), AHEAD = count(FAR);
  const years = (box) => { const c = slide(box), x0 = box.x + (box.small ? 38 : 48), x1 = box.x + box.w - (box.small ? 14 : 26), y1 = head(box, 8), y0 = c.base; return { ...c, X: (h) => mix(x0, x1, h / FAR), Y: (v) => mix(y1, y0, (0.85 - v) / 4.4), S: (lags) => mix(c.x0, c.x1, (lags - FEW) / (MANY - FEW)), V: (x) => FEW + (MANY - FEW) * (x - c.x0) / (c.x1 - c.x0) }; };
  const twenty = {
    id: "twenty", enter: 1200, hold: 10800, after: 700,
    drive: { lags: [[600, FEW], [1800, FEW], [5400, MANY], [7800, 8]] },
    at(s) {
      s.now = between(s.lags - FEW, MANY - FEW);
      s.n = FEW + s.now.n;
      s.worked = WORK[s.now.n][FAR];
      s.looked = LOOK[s.now.n][FAR];
      s.apart = s.worked - s.looked;
    },
    kind: (s) => `Points between the two answers, with ${s.n} lags`,
    figure: (s) => ({ text: fixed(s.apart, 1), tone: "amber" }),
    say: (s) => `Points apart after five years. Worked out: ${signed(s.worked, 2)}%. Looked up in the record: ${signed(s.looked, 2)}%.`,
    note: "Prices five years after the bill rate jumps by one point. 202 American quarters.",
    draw(p, s, box) {
      const c = years(box), { X, Y } = c, small = box.small, work = AHEAD.map((h) => glide(WORK, s.now, h)), look = AHEAD.map((h) => glide(LOOK, s.now, h));
      p.as("calm", { from: null }).hairline(X(0), Y(0), X(FAR), Y(0), { k: 0.26 });
      p.as("others", { from: null });
      for (const row of WORK) p.path(row.map((v, h) => [X(h), Y(v)]), { tone: "ice", w: small ? 0.4 : 0.5, k: 0.1 });
      for (const row of LOOK) p.path(row.map((v, h) => [X(h), Y(v)]), { tone: "white", w: small ? 0.4 : 0.5, k: 0.05 });
      p.as("looks", { from: null });
      for (const h of AHEAD.slice(1)) p.hairline(X(0), Y(0), X(h), Y(look[h]), { k: small ? 0.09 : 0.11 });
      p.as("ends", { from: null });
      for (const [rows, tone] of [[WORK, "ice"], [LOOK, "white"]]) for (const row of rows) p.point(X(FAR) + (small ? 7 : 13), Y(row[FAR]), { r: small ? 1 : 1.5, k: 0.34, tone });
      p.as("gap", { from: null }).beam(X(FAR), Y(work[FAR]), X(FAR), Y(look[FAR]), { tone: "amber", w: small ? 1.2 : 1.8, core: 0.95, glow: 0.55, heat: 0.3 });
      p.as("steps", { from: null }).path(work.map((v, h) => [X(h), Y(v)]), { tone: "ice", w: small ? 0.9 : 1.3, k: 0.85 });
      p.as("feet", { from: "quarters" });
      for (const h of AHEAD) p.point(X(h), Y(work[h]), { r: small ? 1.5 : 2.3, k: 0.6, tone: "ice" });
      p.as("record", { from: "quarters" });
      for (const h of AHEAD.slice(1)) p.point(X(h), Y(look[h]), { r: small ? 1.8 : 2.8, k: 0.85, tone: "white" });
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.S(s.lags), c.axis);
      p.label("today", X(0) - 8, Y(0), "today", { align: "r", mid: true });
      p.label("later", X(FAR) + (small ? 12 : 20), head(box), "five years on", { align: "r", up: true });
      p.label("worked", X(5), Y(Math.max(work[5], work[8])) - 7, "worked out", { up: true, tone: "ice" });
      p.label("looked", X(FAR) + (small ? 6 : 10), Y(Math.min(...look.slice(-4))) + (small ? 6 : 9), "looked up", { align: "r" });
      p.label("few", box.x, box.foot, `${FEW} lags`).label("many", box.x + box.w, box.foot, `${MANY} lags`, { align: "r" });
    },
    touch: {
      key: "lags", min: FEW, max: MANY, step: 1, after: 7900, label: "Lags of both answers", hint: "Give both more lags, or fewer",
      at: (s, box) => { const c = years(box); return [c.S(s.lags), c.axis]; },
      of: (x, y, s, box) => clamp(years(box).V(x), FEW, MANY),
      near(x, y, s, box) { const c = years(box); return onLine(x, y, c.S(s.lags), c.axis); },
      text: (s) => `${s.n} lags: worked out ${signed(s.worked, 2)}%, looked up ${signed(s.looked, 2)}%`,
    },
  };

  const RATE = list(RATES), PATH = table(PATHS), HOLD = table(HELD), TIGHT = Object.freeze([Infinity, 3, 2, 1.5, 1, 0.7, 0.5, 0.4, 0.3, 0.2, 0.15, 0.1, 0.07, 0.05]);
  const LAST = TIGHT.length - 1, BACK = 16, ON = 8, CAME = RATE[BACK + ON], NUMBERS = 36, SERIES = 7, LAGS = 5;
  const FREE = Object.freeze(HOLD.map((row) => NUMBERS - row.reduce((sum, v) => sum + v, 0)));
  const spring = (box) => {
    const c = slide(box), small = box.small, x0 = box.x + 4, x1 = box.x + box.w - (small ? 10 : 22), y1 = head(box, 8), y0 = c.base, X = (t) => mix(x0, x1, (t + BACK) / (BACK + ON)), Y = (v) => mix(y1, y0, (10.4 - v) / 19.4);
    const top = Y(3.4) + (small ? 16 : 6), low = Y(-9) - (small ? 25 : 0), right = X(-1.3), gap = Math.min((low - top) / (LAGS - 1), (small ? right - x0 - 6 : (right - x0) * 0.66) / SERIES, 62);
    return { ...c, X, Y, top: (top + low) / 2 - gap * (LAGS - 1) / 2, gap, right, S: (v) => mix(c.x0, c.x1, v / LAST), V: (x) => LAST * (x - c.x0) / (c.x1 - c.x0) };
  };
  const invented = {
    id: "invented", enter: 1200, hold: 10400, after: 700,
    drive: { firm: [[600, 0], [2000, 0], [6900, 10]] },
    at(s) {
      s.now = between(s.firm, LAST);
      s.n = s.now.n;
      s.free = FREE[s.n];
      s.says = PATH[s.n][ON - 1];
    },
    kind: "The bill rate in two years, asked in spring 1987",
    figure: (s) => ({ text: fixed(s.says, 1) + "%", tone: "amber" }),
    say: (s) => `The forecast for 1989, where ${fixed(CAME, 1)}% came. ` + (s.n ? `The real quarters settle ${fixed(s.free, 0)} of its 36 numbers.` : "All 36 numbers are learned from 109 quarters."),
    note: "Each light is one number of an equation. Violet is held by the quarters that never happened.",
    draw(p, s, box) {
      const c = spring(box), { X, Y, gap } = c, small = box.small, path = [RATE[BACK], ...PATH[0].map((_, k) => glide(PATH, s.now, k))], size = small ? 1.5 : 2.3, light = clamp(gap * 0.16, 2, small ? 3.2 : 8);
      p.as("calm", { from: null }).hairline(X(0), Y(0), X(ON), Y(0), { k: 0.22 }).hairline(X(0), Y(10.2), X(0), Y(-9), { k: 0.2 });
      p.as("others", { from: null });
      for (const row of PATH) p.path([RATE[BACK], ...row].map((v, h) => [X(h), Y(v)]), { tone: "ice", w: small ? 0.4 : 0.5, k: 0.1 });
      p.as("past", { from: null }).path(RATE.slice(0, BACK + 1).map((v, i) => [X(i - BACK), Y(v)]), { tone: "white", w: small ? 0.8 : 1.1, k: 0.7 });
      p.as("came", { from: null }).path(RATE.slice(BACK).map((v, i) => [X(i), Y(v)]), { tone: "white", w: small ? 0.6 : 0.8, k: 0.34 });
      p.as("miss", { from: null }).beam(X(ON), Y(CAME), X(ON), Y(path[ON]), { tone: "amber", w: small ? 1.2 : 1.8, core: 0.95, glow: 0.55, heat: 0.3 });
      p.as("asked", { from: null }).path(path.map((v, h) => [X(h), Y(v)]), { tone: "ice", w: small ? 0.9 : 1.3, k: 0.85 });
      p.as("steps", { from: "record" });
      for (let h = 1; h <= ON; h++) p.point(X(h), Y(path[h]), { r: size, k: 0.7, tone: "ice" });
      p.as("learned", { from: "feet" });
      for (let i = -1; i < SERIES * LAGS; i++) { const col = i < 0 ? 0 : 1 + i % SERIES, row = i < 0 ? 0 : Math.floor(i / SERIES), held = i < 0 ? 0 : glide(HOLD, s.now, i); p.point(c.right - (SERIES - col) * gap, c.top + row * gap, { r: light, core: 0.95 * (1 - held), glow: 0.4 * (1 - held), heat: 0.5 * (1 - held), tone: "white" }); }
      p.as("believed", { from: "feet" });
      for (let i = 0; i < SERIES * LAGS; i++) p.point(c.right - (SERIES - 1 - i % SERIES) * gap, c.top + Math.floor(i / SERIES) * gap, { r: light, core: 0.72 * glide(HOLD, s.now, i), glow: 0.5 * glide(HOLD, s.now, i), heat: 0, tone: "violet" });
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.S(s.firm), c.axis);
      p.label("now", X(0) - 6, head(box), "spring 1987", { align: "r", up: true });
      p.label("came", X(ON) + (small ? 6 : 12), Y(Math.max(...RATE.slice(-3))) - (small ? 7 : 9), `${fixed(CAME, 1)}% came`, { align: "r", up: true });
      p.label("zero", X(0) + 5, Y(0) + 3, "0%", { quiet: true });
      const wide = !small, side = c.right - SERIES * gap - light - 8;
      p.label("near", wide ? side : c.right + light, wide ? c.top : c.top - light - 5, "a quarter ago", { align: "r", mid: wide, up: !wide });
      p.label("far", wide ? c.right - (SERIES - 1) * gap - light - 8 : c.right + light, wide ? c.top + (LAGS - 1) * gap : c.top + (LAGS - 1) * gap + light + 4, "five quarters ago", { align: "r", mid: wide });
      p.label("loose", box.x, box.foot, "no belief").label("tight", box.x + box.w, box.foot, "a firm belief", { align: "r" });
    },
    touch: {
      key: "firm", min: 0, max: LAST, step: 1, after: 7000, label: "How firmly the belief is held", hint: "Hold the belief firmly, or let it go",
      at: (s, box) => { const c = spring(box); return [c.S(s.firm), c.axis]; },
      of: (x, y, s, box) => clamp(spring(box).V(x), 0, LAST),
      near(x, y, s, box) { const c = spring(box); return onLine(x, y, c.S(s.firm), c.axis); },
      text: (s) => `${s.n ? "lambda " + TIGHT[s.n] : "no belief"}: a forecast of ${fixed(s.says, 1)}%, where ${fixed(CAME, 1)}% came`,
    },
  };

  const film = { title: "Vector autoregression", poster: "stories", pictures: [stories, twenty, invented], pure: { GROWTH, PRICE, ROOT, ARC, SUMMER, AUTUMN, REACH, names, field, WORK, LOOK, RATE, PATH, HOLD, FREE, TIGHT, spring } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("var-hands", film);
})();
