(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, fixed, pct } = L;
  const HEIGHTS = "1146,1083,1010,927,838,745,652,561,475,396,326,263,210,164,126,95,70,50,34,22,14,7,3,1,0,0,2,4,6,10,13,21,30,39,48,57,65,74,82,90,97,115,130,144,156,167,177,186,194,201,208,219,229,238,245,251,257,262,266,270,273,279,283,287,290,293,294,296,297,297,298,298,296,293,289";
  const SHARES = "3586,3143,2767,2448,2180,1954,1760,1588,1442,1316,1208,1109,1022,946,877,817,764,714,670,631,591,559,526,498,472,446,425,404,385,368,351,335,321", SIZES = "637,684,733,782,832,882,932,982,1033,1083,1134,1183,1233,1283,1333,1382,1433,1483,1533,1583,1633,1682,1732,1782,1832,1881,1933,1982,2033,2084,2134,2183,2234";
  const WANDERS = "-211,-546,-445,-634,-1236,-1251,-1491,-1393,-1822,-2258,-1943,-1779,-1596,-1484,-1783,-1932,-1639,-1506,-1117,-530,-974,-552,-692,-209,8,-560,-52,-287,-1038,-559,-224,-481,-249,-704,-940,-803,-1111,-922,-279,-955,-1322,-1332,-1330,-1061,-1475,-1656,-1675,-1184,-1310,-1178,-1689,-1893,-930,-744,-526,-289,341,619,746,762,-171,1004,1067,1008,1260,798,1839,1383,1975,1603,866,782,936,1130,1087,1226,686,923,754,1118,1589,1038,1177,1125";

  const list = (text) => text.split(",").map((v) => Number(v) / 100);
  const count = (last) => Array.from({ length: last + 1 }, (_, i) => i);
  const along = (rows, v) => { const i = clamp(Math.floor(v), 0, rows.length - 2); return mix(rows[i], rows[i + 1], v - i); };
  const slide = (box) => { const axis = box.foot - 28, x0 = box.x + 6, x1 = box.x + box.w - 6; return { axis, x0, x1, base: axis - (box.small ? 24 : 34) }; };
  const head = (box, more = 0) => box.y + (box.y > 40 ? 18 * Math.max(1, box.W / 1440) : box.h < 200 ? 9 : 18) + more;
  const onLine = (x, y, at, axis) => Math.abs(x - at) < 26 && Math.abs(y - axis) < 26;

  const run = (from, to, step) => count(Math.round((to - from) / step)).map((i) => Math.round((from + i * step) * 10) / 10);
  const FEARS = Object.freeze([...run(0, 3, 0.1), ...run(3.2, 5, 0.2), ...run(5.5, 10, 0.5), ...run(11, 20, 1), ...run(22, 40, 2), ...run(45, 60, 5)]);
  const HEIGHT = list(HEIGHTS), END = FEARS.length - 1, WATER = 3.84, USUAL = 5, HIGH = 12.2, WET = HEIGHT.findIndex((v) => v < WATER), SHORE = WET - (WATER - HEIGHT[WET]) / (HEIGHT[WET - 1] - HEIGHT[WET]);
  const PLACE = FEARS.map((fear) => Math.log1p(fear) / Math.log1p(FEARS[END])), stop = (fear) => FEARS.indexOf(fear), shown = (fear) => fixed(fear, fear && fear < 10 ? 1 : 0);
  const valley = (box) => {
    const x0 = box.x + 6, x1 = box.x + box.w - 6, y0 = box.foot - 30, y1 = head(box), X = (fear) => mix(x0, x1, Math.log1p(fear) / Math.log1p(FEARS[END]));
    return { x0, x1, y0, X, Y: (v) => mix(y0, y1, v / HIGH), P: (walk) => mix(x0, x1, along(PLACE, walk)), W(x) { const u = clamp((x - x0) / (x1 - x0), 0, 1), i = clamp(PLACE.findIndex((v) => v >= u), 1, END); return i - 1 + (u - PLACE[i - 1]) / (PLACE[i] - PLACE[i - 1]); } };
  };
  const wall = {
    id: "wall", enter: 1000, hold: 10400, after: 700,
    drive: { walk: [[600, stop(2.4)], [1900, stop(2.4)], [6400, END]] },
    at(s) {
      s.n = clamp(Math.round(s.walk), 0, END);
      s.fear = FEARS[s.n];
      s.height = HEIGHT[s.n];
    },
    kind: (s) => `Height of the criterion at a fear of ${shown(s.fear)}`,
    figure: (s) => fixed(s.height, 1),
    say: (s) => `The data\u2019s complaint against a fear of ${shown(s.fear)}. ` + (s.height > WATER ? `Luck alone seldom gets past ${fixed(WATER, 1)}.` : `Up to ${fixed(WATER, 1)} it may be luck.`),
    note: "200 American quarters. For every fear the patience that fits best.",
    draw(p, s, box) {
      const c = valley(box), { X, Y } = c, small = box.small, curve = FEARS.map((fear, i) => [X(fear), Y(HEIGHT[i])]), x = c.P(s.walk), y = Y(along(HEIGHT, s.walk));
      p.as("ground", { from: null }).hairline(c.x0, c.y0, c.x1, c.y0, { k: 0.24 });
      p.as("water", { from: null }).area([[c.P(SHORE), Y(WATER)], ...curve.slice(WET)], Y(WATER), { tone: "ice", core: 0.12 });
      p.as("line", { from: null }).dash(c.P(SHORE), Y(WATER), c.x1, Y(WATER), { tone: "ice", k: 0.6, w: small ? 0.6 : 0.8 });
      p.as("usual", { from: null }).beam(X(0), c.y0, X(USUAL), c.y0, { tone: "amber", w: small ? 1.3 : 2, core: 0.95, glow: 0.55, heat: 0.3 });
      p.as("valley", { from: null }).path(curve, { tone: "ice", w: small ? 0.9 : 1.3, k: 0.85 });
      p.as("height").beam(x, c.y0, x, y, { w: small ? 0.8 : 1.1, k: 0.5 });
      p.me(x, y);
      p.label("wall", X(0.3) + (small ? 32 : 40), Y(9.4), "a wall", { mid: true });
      p.label("water", c.x1, Y(WATER) - 17, `under water: ${fixed(1, 1)} and up`, { align: "r", up: true, tone: "ice" });
      p.label("usual", box.x, box.foot, `usual interval: 0 to ${USUAL}`, { tone: "amber" });
      p.label("far", box.x + box.w, box.foot, `a fear of ${FEARS[END]}`, { align: "r" });
    },
    touch: {
      key: "walk", min: 0, max: END, step: 1, after: 6500, label: "The fear that is tested", hint: "Walk along the valley, in both directions",
      at: (s, box) => { const c = valley(box); return [c.P(s.walk), c.Y(along(HEIGHT, s.walk))]; },
      of: (x, y, s, box) => clamp(valley(box).W(x), 0, END),
      near(x, y, s, box) { const c = valley(box); return onLine(x, y, c.P(s.walk), c.Y(along(HEIGHT, s.walk))); },
      text: (s) => `a fear of ${shown(s.fear)} stands at ${fixed(s.height, 1)}, the water at ${fixed(WATER, 1)}`,
    },
  };

  const PATIENCE = 0.97, SLUMP = 0.96, BOOM = 1.08, MOST = 10, LOW = 0.94, SPAN = 0.16, GROWTHS = count(48).map((i) => LOW + SPAN * i / 48);
  const worth = (growth, fear) => PATIENCE * growth ** -fear, ticket = (growth, fear) => 50 * worth(growth, fear);
  const states = (box) => { const c = slide(box), y1 = head(box, box.h < 200 ? 6 : 10); return { ...c, X: (growth) => mix(c.x0, c.x1, (growth - LOW) / SPAN), Y: (q) => mix(c.base, y1, q / 1.84), S: (fear) => mix(c.x0, c.x1, fear / MOST), V: (x) => MOST * (x - c.x0) / (c.x1 - c.x0) }; };
  const kernel = {
    id: "kernel", enter: 1200, hold: 10400, after: 700,
    drive: { fear: [[600, 0], [1800, 0], [5400, MOST], [7800, 5]] },
    at(s) {
      s.n = Math.round(s.fear * 2) / 2;
      s.slump = ticket(SLUMP, s.n);
      s.boom = ticket(BOOM, s.n);
    },
    kind: (s) => `Price of the slump ticket at a fear of ${fixed(s.n, 1)}`,
    figure: (s) => ({ text: fixed(s.slump, 1), tone: "amber" }),
    say: (s) => `Price of the slump ticket. The boom ticket costs ${fixed(s.boom, 1)}; both pay 50 on average.`,
    note: "Spending falls by 4% in a slump and grows by 8% in a boom. Patience is 0.97.",
    draw(p, s, box) {
      const c = states(box), { X, Y } = c, small = box.small, line = (fear) => GROWTHS.map((g) => [X(g), Y(worth(g, fear))]), body = { tone: "ice", w: small ? 1.6 : 2.6, core: 0.6, glow: 0.4, heat: 0.1 }, more = { tone: "amber", w: small ? 1.6 : 2.6, core: 0.95, glow: 0.6, heat: 0.3 };
      p.as("ground", { from: null }).hairline(c.x0, c.base, c.x1, c.base, { k: 0.24 });
      p.as("others", { from: null });
      for (const fear of count(MOST)) p.path(line(fear), { tone: "ice", w: small ? 0.4 : 0.5, k: 0.1 });
      p.as("fearless", { from: null }).dash(c.x0, Y(PATIENCE), c.x1, Y(PATIENCE), { k: 0.5, w: small ? 0.6 : 0.8 });
      p.as("tickets", { from: "height" });
      for (const g of [SLUMP, BOOM]) p.beam(X(g), c.base, X(g), Y(Math.min(PATIENCE, worth(g, s.fear))), body);
      p.as("timing", { from: "usual" });
      for (const g of [SLUMP, BOOM]) p.beam(X(g), Y(PATIENCE), X(g), Y(worth(g, s.fear)), more);
      p.as("worth", { from: "valley" }).path(line(s.fear), { tone: "ice", w: small ? 0.9 : 1.3, k: 0.85 });
      p.as("tops", { from: null });
      for (const g of [SLUMP, BOOM]) p.point(X(g), Y(worth(g, s.fear)), { r: small ? 2.2 : 3.4, k: 0.95 });
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.S(s.fear), c.axis);
      p.label("slump", box.x, head(box), `slump ticket ${fixed(s.slump, 1)}`, { up: true, hot: true });
      p.label("boom", box.x + box.w, head(box), `boom ticket ${fixed(s.boom, 1)}`, { align: "r", up: true, hot: true });
      p.label("none", X(1) + 8, Y(PATIENCE) - 6, `without fear ${fixed(50 * PATIENCE, 1)}`, { up: true, quiet: true });
      p.label("calm", box.x, box.foot, "no fear").label("dread", box.x + box.w, box.foot, `a fear of ${MOST}`, { align: "r" });
    },
    touch: {
      key: "fear", min: 0, max: MOST, step: 0.5, after: 7900, label: "Fear of a bad year", hint: "Make the buyer calmer, or more afraid",
      at: (s, box) => { const c = states(box); return [c.S(s.fear), c.axis]; },
      of: (x, y, s, box) => clamp(states(box).V(x), 0, MOST),
      near(x, y, s, box) { const c = states(box); return onLine(x, y, c.S(s.fear), c.axis); },
      text: (s) => `a fear of ${fixed(s.n, 1)}: the slump ticket costs ${fixed(s.slump, 1)}, the boom ticket ${fixed(s.boom, 1)}`,
    },
  };

  const SHARE = list(SHARES), SIZE = list(SIZES), RIGHT = list(WANDERS), MONTHS = RIGHT.length, NARROW = 4, WIDE = 20;
  const tags = (band) => { let tag = 0; return RIGHT.map((v) => { if (Math.abs(v - tag) > band) tag = v; return tag; }); };
  const years = (box) => { const c = slide(box), y1 = head(box, box.h < 200 ? 6 : 10), low = -34, top = 32; return { ...c, X: (t) => mix(c.x0, c.x1, t / MONTHS), Y: (v) => mix(c.base, y1, (clamp(v, low, top) - low) / (top - low)), S: (band) => mix(c.x0, c.x1, (band - NARROW) / (WIDE - NARROW)), V: (x) => NARROW + (WIDE - NARROW) * (x - c.x0) / (c.x1 - c.x0) }; };
  const shops = {
    id: "shops", enter: 1200, hold: 10800, after: 700,
    drive: { band: [[600, NARROW], [1800, NARROW], [5400, WIDE], [8000, 10]] },
    at(s) {
      s.n = Math.round(s.band * 2) / 2;
      const i = Math.round((s.n - NARROW) * 2);
      s.share = SHARE[i] / 100;
      s.size = SIZE[i] / 100;
      s.tags = tags(s.band);
    },
    kind: (s) => `Prices that change in a month, with a band of ${pct(s.n / 100, s.n % 1 ? 1 : 0)}`,
    figure: (s) => pct(s.share, 1),
    say: (s) => `Prices that change in a month, by ${pct(s.size, 1)} on average. Your town shows ${pct(0.1)} and ${pct(0.12)}.`,
    note: "One shop over seven years. Its right price wanders by 4% a month. The share is that of 20,000 such shops.",
    draw(p, s, box) {
      const c = years(box), { X, Y } = c, small = box.small, tag = s.tags;
      p.as("room", { from: null });
      for (let t = 0; t < MONTHS; t++) p.area([[X(t), Y(tag[t] + s.band)], [X(t + 1), Y(tag[t] + s.band)]], Y(tag[t] - s.band), { tone: "violet", core: small ? 0.06 : 0.09, glow: 0.02 });
      p.as("edges", { from: null });
      for (const side of [1, -1]) for (let t = 0; t < MONTHS; t++) p.hairline(X(t), Y(tag[t] + side * s.band), X(t + 1), Y(tag[t] + side * s.band), { tone: "violet", k: 0.42 });
      p.as("right", { from: "worth" }).path([[X(0), Y(0)], ...RIGHT.map((v, t) => [X(t + 0.5), Y(v)])], { tone: "ice", w: small ? 0.7 : 1, k: 0.7 });
      p.as("tag", { from: null });
      for (let t = 0; t < MONTHS; t++) p.beam(X(t), Y(tag[t]), X(t + 1), Y(tag[t]), { w: small ? 0.9 : 1.3, k: 0.85 });
      p.as("changes", { from: "timing" });
      for (let t = 0; t < MONTHS; t++) { const was = t ? tag[t - 1] : 0, on = was === tag[t] ? 0 : 1; p.beam(X(t), Y(was), X(t), Y(tag[t]), { tone: "amber", w: small ? 1.2 : 1.8, core: 0.95 * on, glow: 0.55 * on, heat: 0.3 * on }); }
      p.as("line", { from: null }).hairline(c.x0, c.axis, c.x1, c.axis, { k: 0.3 });
      p.me(c.S(s.band), c.axis);
      p.label("tag", box.x, head(box), "price on the tag", { up: true, hot: true });
      p.label("right", box.x + box.w, head(box), "the right price", { align: "r", up: true, tone: "ice" });
      p.label("narrow", box.x, box.foot, `band ${pct(NARROW / 100)}`).label("wide", box.x + box.w, box.foot, `band ${pct(WIDE / 100)}`, { align: "r" });
    },
    touch: {
      key: "band", min: NARROW, max: WIDE, step: 0.5, after: 8100, label: "The band, in percent", hint: "Let the shop act sooner, or later",
      at: (s, box) => { const c = years(box); return [c.S(s.band), c.axis]; },
      of: (x, y, s, box) => clamp(years(box).V(x), NARROW, WIDE),
      near(x, y, s, box) { const c = years(box); return onLine(x, y, c.S(s.band), c.axis); },
      text: (s) => `a band of ${pct(s.n / 100, s.n % 1 ? 1 : 0)}: ${pct(s.share, 1)} of prices change in a month, by ${pct(s.size, 1)}`,
    },
  };

  const film = { title: "Generalized method of moments", poster: "wall", pictures: [wall, kernel, shops], pure: { FEARS, HEIGHT, WATER, SHORE, USUAL, valley, PATIENCE, worth, states, SHARE, SIZE, RIGHT, tags, years } };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("gmm-hands", film);
})();
