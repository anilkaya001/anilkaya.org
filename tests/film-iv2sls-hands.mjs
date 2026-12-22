import { answer, speaks } from "./lib/film-proof.mjs";
import { bootFilm, digest, near } from "./lib/film-boot.mjs";
import { clear, grips, labels, marks, prints, prove, reference, ROOMS, story } from "./lib/hands-rooms.mjs";

const FILM = "iv2sls-hands";
answer({ "--dump": () => { const d = bootFilm(FILM).film.data; return { g: Array.from(d.g), luck: Array.from(d.luck) }; } });
const want = reference(FILM, "gen-hands-b-fixtures.py");
const held = (key, v) => ({ [key]: v }), places = (v) => (Math.abs(v) < 9.995 ? 2 : Math.abs(v) < 99.95 ? 1 : 0), whole = (v) => Math.round(v).toLocaleString("en-US");

function judge(own, t, all) {
  const w = want, d = own.film.data, { US } = own.film.pure, { TONE, signed, fixed } = own.light;
  t(US.n === w.own.n && near(US.F, w.own.F, 1e-9) && near(d.bar, w.own.bar, 1e-9), "the quarters, the first-stage F and the bar are those of the real series");
  for (const [F, lo, hi, gap, ulo, uhi, arm] of w.weak) {
    const l = own.text("weak", undefined, held("F", F)), q = l.s.set, where = `F ${F.toFixed(2)}`, shape = lo === null ? "all" : hi === null ? "out" : "in", part = l.figure.split(" ");
    t(q.shape === shape && (lo === null || near(q.lo, lo, 1e-5)) && (hi === null || near(q.hi, hi, 1e-5)) && (gap === null || near(q.gap, gap, 1e-5)), `${where}: the effects kept are those whose regression is not refused`);
    t(near(l.s.usual.lo, ulo, 1e-9) && near(l.s.usual.hi, uhi, 1e-9) && near(own.film.pure.refuse(3.55, F), arm, 1e-9), `${where}: the usual interval is two-stage least squares', the slope's height the t statistic`);
    t(shape === "all" ? l.figure === "any effect" && /refuse no effect\. The usual interval still has two ends\.$/.test(l.say) : shape === "out" ? l.figure === "all but a gap" && /fails its own test: what is kept has no end/.test(l.say) && F < w.own.shore && prints(own.pic("weak").touch.text(l.s).split(" ")[5], gap, places(gap)) && prints(own.pic("weak").touch.text(l.s).split(" ")[7], lo, places(lo)) : prints(part[0], lo, places(lo)) && prints(part[2], hi, places(hi)) && F > w.own.shore, `${where}: "${l.figure}", "${l.say}"`);
    t(shape !== "in" || (hi > 4.3 ? /the upper end is running away/ : new RegExp(`: what is kept is ${Math.round(100 * ((hi - lo) / (uhi - ulo) - 1))}% wider than the usual interval`)).test(l.say), `${where}: "${l.say}" is how much longer the honest set is, until its end leaves the picture`);
  }
  t(own.text("weak").figure === "0.09 to 0.78" && /^Effects above the water are refused\. What is kept has two ends\.$/.test(own.text("weak").say), "at rest it prints the lesson's set, says what it is a set of, and that it has two ends");
  for (const [c, a, b, v] of w.late) {
    const l = own.text("late", undefined, held("place", c)), where = `place ${c.toFixed(3)}`;
    t(near(l.s.p0, a, 1e-9) && near(l.s.p1, b, 1e-9) && near(l.s.v, v, 1e-9), `${where}: the window and the average over it are the integral of the line`);
    t(prints(l.figure, v, 2) && (Math.abs(v) < 0.02 ? /the sign turns/.test(l.say) : l.say.includes(fixed(Math.abs(v), 2) + (v > 0 ? " more" : " fewer"))), `${where}: "${l.figure}", "${l.say}"`);
    t(Math.abs(c - 0.28) < 0.004 ? /^Oregon\u2019s draw .* they made /.test(l.say) : /[Tt]he line says|Oregon\u2019s line says|the sign turns/.test(l.say) && !/they made|found/.test(l.say), `${where}: "${l.say}" gives as seen only what Oregon saw, the rest as what its line says`);
  }
  t(own.text("late").figure === "+0.27" && /^Oregon/.test(own.text("late").say) && own.text("late", undefined, held("place", 0.925)).figure === "\u22120.58" && /Massachusetts/.test(own.text("late", undefined, held("place", 0.925)).say), "Oregon and Massachusetts are printed as the paper has them");
  t(digest([...d.g, ...d.luck]) === w.data, "the judges on the screen are the ones the reference tried");
  for (const [spread, inside, outside, count] of w.designs) {
    const l = own.text("designs", undefined, held("spread", spread)), where = `${spread} apart`, honest = outside < 1 ? "below 1" : whole(outside);
    t(digest(l.s.T, 0) === count && near(l.s.inside, inside, 1e-8) && near(l.s.outside, outside, 1e-7), `${where}: the counts are binomial and both F statistics those of the regressions over 5,000 people`);
    t(l.figure === "F " + whole(inside) && (spread === 0 ? /^All judges are alike, and F is still 101\. Your own case did that\.$/.test(l.say) : l.say.includes("F says " + whole(inside)) && l.say.includes("honestly " + honest)), `${where}: "${l.figure}", "${l.say}"`);
    t(own.pic("designs").touch.text(l.s).endsWith(honest) && own.draw("designs", ROOMS.desk, undefined, held("spread", spread)).tags.find((q) => q.id === "out").text.endsWith("F " + honest), `${where}: and the honest one stands in the picture and is told to the reader's own machine`);
  }
  t(own.text("designs").figure === "F 101", "at rest the F of judges who are all alike");
  { const mid = [...d.g].reduce((a, v) => a + v, 0) / 100, sd = Math.sqrt([...d.g].reduce((a, v) => a + (v - mid) ** 2, 0) / 99);
    for (let k = 0; k <= 100; k++) { const l = own.text("designs", undefined, held("spread", k / 1000)), said = Number((/stray by about ([\d.]+) points?:/.exec(l.say) || [])[1] || 0); t(k < 5 ? said === 0 && /alike/.test(l.say) : said > 0 && Math.abs(said - k / 10 * sd) < 0.55 + 0.06 * k / 10, `${k / 10} points: "${l.say}" gives the standard deviation of the true rates`); }
    const h = own.pic("designs").touch, s = own.at("designs", undefined, held("spread", 0.004)); t(h.of(...h.at(s, ROOMS.lesson), s, ROOMS.lesson) === 0, "a finger that is nearly there makes the judges alike"); }
  story(t, own, "designs", [[/^True rates stray by about 10 points: F says 325, honestly 147/, (s) => near(s.spread, 0.1, 1e-9)], [/grow alike, and the honest F runs out/, (s) => s.spread < 0.1 && s.spread > 0 && s.outside < 1500 * s.spread], [/^All judges are alike, and F is still 101/, (s) => s.spread < 0.0005]]);
  story(t, own, "weak", [[/What is kept has two ends/, (s) => s.set.shape === "in" && s.set.hi < 4.3]]);
  story(t, own, "late", [[/^Oregon.*0\.27 more emergency visits/, (s) => near(s.v, 0.27, 1e-9)]]);
  for (const [spread, [a, b], [c, e]] of w.courts) { const [, inside, outside] = w.designs.find((q) => near(q[0], spread)); t(inside >= a && inside <= b && outside <= e && (spread === 0 || outside >= c), `${spread} apart: the court on the screen is an ordinary one, in the middle half of 4,000`); }
  for (const [size, b] of Object.entries(ROOMS)) {
    const tick = (pen, id) => pen.tags.find((q) => q.id === id).x;
    for (const F of [0.4, 3.5, 7, 20, w.own.F]) {
      const row = w.weak.find((q) => near(q[0], F, 1e-9)), [, lo, hi, , ulo, uhi, arm] = row, pen = own.draw("weak", b, undefined, held("F", F)), one = tick(pen, "t1") - tick(pen, "t0"), X = (v) => tick(pen, "t0") + v * one, floor = marks(own, pen, "floor")[0].y0, level = marks(own, pen, "level")[0].y0, unit = (floor - level) / w.own.bar, set = marks(own, pen, "set")[0], bar = marks(own, pen, "usual")[0], where = `${size}, F ${F.toFixed(1)}`, me = marks(own, pen, "me")[0], land = marks(own, pen, "land");
      t(Math.abs(set.x0 - (lo === null ? b.x : X(lo))) < 0.05 && Math.abs(set.x1 - (hi === null || hi > 4.3 ? b.x + b.w : X(hi))) < 0.05, `${where}: the set under the water runs from end to end`);
      t([["lo", lo], ["hi", hi]].every(([id, v]) => { const q = pen.tags.find((g) => g.id === id); return v === null || v < -1.95 || (id === "hi" && me.x0 - X(v) <= 72 * pen.z) ? q.o.k === 0 : q.o.k === 1 && prints(q.text, v, places(v)); }) && pen.tags.find((q) => q.id === "away").o.k === (hi === null ? 1 : 0), `${where}: the ends that stand in the picture are written beside it`);
      t(Math.abs(bar.x0 - Math.max(b.x, X(ulo))) < 0.05 && Math.abs(bar.x1 - X(uhi)) < 0.05, `${where}: the usual interval is drawn on the same axis`);
      t(Math.abs(floor - me.y0 - unit * arm) < 0.05 && Math.abs(me.x0 - X(3.55)) < 0.05, `${where}: the handle lies on the slope at its t statistic`);
      const roof = marks(own, pen, "roof");
      t(roof.every((m) => Math.abs(floor - m.y0 - unit * Math.sqrt(F)) < 0.05 && (m.tone === TONE.amber) === (F < w.own.shore)), `${where}: the slope's ceiling is the first stage's own t statistic, marked when it fails the test`);
      { const q = pen.tags.find((g) => g.id === "F"), top = floor - unit * Math.sqrt(F); t(q.text.endsWith("first-stage F " + fixed(F, 1)) && q.x > marks(own, pen, "roof")[0].x0 && q.x < me.x0 - 24 && q.y <= Math.max(top - 4, b.y + 16) && q.y >= Math.min(top - 6, level - 17) && (q.o.tone === "amber") === (F < w.own.shore), `${where}: the F stands at the ceiling it is, not somewhere in the room`); }
      t(land.every((m) => { const v = (m.x0 - X(0)) / one, h = Math.min(8.8, own.film.pure.refuse(v, F)); return Math.abs(floor - m.y0 - unit * h) < 0.05; }), `${where}: the land is the t statistic at every effect`);
    }
    for (const c of [0.075, 0.28, 0.485, 0.925]) {
      const [, p0, p1, v] = w.late.reduce((q, r) => (Math.abs(r[0] - c) < Math.abs(q[0] - c) ? r : q)), at = w.late.reduce((q, r) => (Math.abs(r[0] - c) < Math.abs(q[0] - c) ? r : q))[0], pen = own.draw("late", b, undefined, held("place", at)), base = marks(own, pen, "zero")[0].y0, heads = marks(own, pen, "heads"), unit = (base - heads[0].y0) / (w.line[1] + w.line[0] * 0.005), found = marks(own, pen, "found")[0], where = `${size}, place ${at.toFixed(3)}`;
      t(heads.length === 100 && heads.every((m, i) => Math.abs(base - m.y0 - unit * (w.line[1] + w.line[0] * (i + 0.5) / 100)) < 0.02), `${where}: every person stands at what insurance does to them`);
      t(Math.abs(base - found.y0 - unit * v) < 0.02 && Math.abs(found.x0 - b.x - p0 * b.w) < 0.02 && Math.abs(found.x1 - b.x - p1 * b.w) < 0.02, `${where}: the study's answer spans the people it moved`);
      t(heads.filter((m) => m.tone !== TONE.white).length === heads.filter((_, i) => (i + 0.5) / 100 > p0 && (i + 0.5) / 100 < p1).length, `${where}: only the people it moved are lit`);
    }
    for (const spread of [0, 0.05, 0.1]) {
      const pen = own.draw("designs", b, undefined, held("spread", spread)), s = own.at("designs", undefined, held("spread", spread)), floor = marks(own, pen, "floor")[0].y0, level = marks(own, pen, "level")[0].y0, unit = (floor - level) / 0.4, bars = marks(own, pen, "obs"), dots = marks(own, pen, "true"), sorted = [...s.T].sort((x, y) => x - y), gap = marks(own, pen, "spread")[0], g = [...d.g], where = `${size}, ${spread} apart`;
      t(bars.length === 100 && bars.every((m, i) => Math.abs(floor - m.y1 - unit * sorted[i] / 50) < 0.02), `${where}: every column is a judge's share, in rising order`);
      t(dots.every((m, i) => Math.abs(floor - m.y0 - unit * (0.4 + spread * g[s.order[i]])) < 0.02) && Math.abs(gap.y0 - gap.y1 - unit * spread * (Math.max(...g) - Math.min(...g))) < 0.02, `${where}: the true rates and the bracket share the columns' scale`);
    }
  }
  grips(t, own, "weak", [0.4, 2, 3.9, 12, 30, 48.0537, 60]);
  grips(t, own, "late", [0.075, 0.2, 0.28, 0.485, 0.7, 0.925]);
  grips(t, own, "designs", [0, 0.02, 0.05, 0.1]);
  clear(t, own, "weak", [0.4, 3.5, 9, 48, 60]);
  clear(t, own, "late", [0.2, 0.28, 0.485, 0.6, 0.67, 0.8, 0.925]);
  if (all) { labels(t, own); speaks(t, own); }
}

prove(FILM, judge, [
  ["a bar of the normal law", "bar: math.tOut(0.95, US.n - 2)", "bar: 1.96"],
  ["a set that forgets the second error", "US.own - 2 * v * US.cross + v * v", "US.own + v * v"],
  ["ends swapped when the slope is under water", "return { shape: \"out\", lo: (B - Math.sqrt(D)) / A", "return { shape: \"out\", lo: (B + Math.sqrt(D)) / A"],
  ["a usual interval without the first stage", "const se = Math.sqrt(bend(US.b) / F);", "const se = Math.sqrt(US.own / F);"],
  ["a set measured from the middle of the usual interval", "(s.set.hi - s.set.lo) / (s.usual.hi - s.usual.lo)", "2 * (s.set.hi - US.b) / (s.usual.hi - s.usual.lo)"],
  ["a set that forgets what lies below its gap", "far(s.set.gap) + \" to \" + far(s.set.lo)", "far(s.set.lo) + \" to \" + far(s.set.lo)"],
  ["an upper end called lost while it stands", "if (s.set.shape === \"out\") return F", "if (s.F < 6) return F"],
  ["the slope drawn without the instrument's strength", "t = (v) => refuse(v, s.F), at", "t = (v) => refuse(v, 40), at"],
  ["a handle that is not on the slope", "p.me(c.X(ARM), c.Y(t(ARM)));", "p.me(c.X(ARM), c.Y(t(ARM) * 0.95));"],
  ["a ceiling at F and not at its root", "const roof = c.Y(Math.sqrt(s.F));", "const roof = c.Y(s.F / 7);"],
  ["a line through the middle of the wrong people", "SLOPE = (DRAW - ALWAYS) / (MIDDLE - OREGON[0] / 2)", "SLOPE = (DRAW - ALWAYS) / (MIDDLE - OREGON[0])"],
  ["an average read at the window's edge", "s.v = visits((s.p0 + s.p1) / 2)", "s.v = visits(s.p0)"],
  ["a window that keeps its width", "mix(OREGON[1], LAW[1], t)]", "mix(OREGON[0], LAW[0], t) + 0.26]"],
  ["more said where it is fewer", "(s.v > 0 ? \" more\" : \" fewer\")", "(s.v > -0.3 ? \" more\" : \" fewer\")"],
  ["a ruler's answer given as something seen", "return \"The line says \" + v", "return \"They made \" + v"],
  ["walls through the names of the states", "p.hairline(x, Math.min(zero, y) - 10 * p.z, x, Math.max(zero, y) + 10 * p.z,", "p.hairline(x, b.y, x, c.base,"],
  ["an F that hangs in the air", "Math.max(b.y + 16, s.set.shape === \"in\" ? roof - 5 : wet - 16)", "b.y + 16"],
  ["the length of the bracket given as the spread", "s.points = fixed(100 * s.spread);", "s.points = fixed(100 * s.spread * (s.high - s.low));"],
  ["judges who are never quite alike", "return v < 0.005 ? 0 : v;", "return v;"],
  ["everybody lit", "p.point(c.X(u), c.Y(v), { r: Math.min(pitch * 0.36, 3.2), k: on ? 0.85 : 0.3, tone: on ?", "p.point(c.X(u), c.Y(v), { r: Math.min(pitch * 0.36, 3.2), k: on ? 0.85 : 0.3, tone: u ?"],
  ["the own case left in on both sides", "cross += t * (t - 1) / (CASES - 1)", "cross += t * t / CASES"],
  ["an F without its degrees of freedom", "part / ((all - part) / (n - 2))", "part / ((all - part) / JUDGES)"],
  ["judges with more cases than they have", "CASES = 50", "CASES = 60"],
  ["the honest F hidden", "honestly \" + says(s.outside)", "honestly \" + says(s.inside)"],
  ["the wrong F beside the columns", "\"without your own case: F \") + says(s.outside)", "\"without your own case: F \") + says(s.inside)"],
  ["a sentence that changes with every frame of the story", "if (!s.held && s.spread < MOST) return", "if (s.held && s.spread < 0) return"],
  ["columns that do not rise", "sort((a, b) => T[a] - T[b] || s.g[a] - s.g[b])", "sort((a, b) => s.g[a] - s.g[b])"],
  ["another court", "iv2sls-designs-12089", "iv2sls-designs-12090"],
], "the set, the study's answer and both first-stage F are those of statsmodels at every place of the finger");
