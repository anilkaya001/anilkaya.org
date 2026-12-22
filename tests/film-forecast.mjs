import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { answer, census, grips, kin, labels, ordinary, prove, reach, reference, speaks } from "./lib/film-proof.mjs";

const FILM = "forecast";
const NINE = 1.959964, EIGHT = 1.281552, HALF = 0.67449;
const stats = (w, P) => ({ memory: w.f.r, average: Math.abs(w.f.mu), shock: w.f.s, lost: P.lost(w.mem), today: Math.abs(w.end - w.f.mu), kept95: P.kept(w.p, NINE), kept80: P.kept(w.p, EIGHT), kept50: P.kept(w.p, HALF), tomorrow: Math.abs(w.p.miss[0] / w.p.sd[0]) });
const fits = (w, P) => { for (let k = P.lost(w.mem); k < w.mem.r.length; k++) if (Math.abs(w.mem.r[k]) >= w.mem.band) return false; return true; };

answer({ "--dump": () => { const d = bootFilm(FILM).film.data; return { y: [...d.y], e: [...d.e] }; }, "--census": () => census(FILM, stats, fits) });

const want = reference(FILM);

function judge(own, t) {
  const d = own.film.data, P = own.film.pure, L = own.light, w = want, F = L.F;
  const lit = (pen, name, slot) => pen.groups.get(name).at.map((i) => pen.f[i * F + slot]);
  t(digest(d.y) === w.y, "the series on the screen is the series the reference was computed from");
  ordinary(t, own, FILM, w, stats, fits);
  t(near(d.f.mu, w.mu) && near(d.f.r, w.rho) && near(d.f.s, w.sigma), "average, memory and shock are those of the Yule and Walker equations in statsmodels");
  t(w.acf.every((r, k) => near(d.mem.r[k], r)) && near(d.mem.band, w.band, 1e-4), "every autocorrelation is the one of statsmodels, and so is the band of a series without memory");
  t(own.text("series").figure === L.signed(w.day160, 1) && own.text("series").kind === "Day 160", "the first picture ends on the value of day 160");
  for (const ms of [150, 900, 2000, 2900]) { const s = own.at("series", ms), day = Math.round(s.upto * 159); t(own.text("series", ms).figure === L.signed(d.y[day], 1) && own.text("series", ms).kind === `Day ${day + 1}`, "and on its way prints the day it stands on"); }

  for (let lag = 1; lag <= 24; lag++) {
    const l = own.text("past", undefined, { lag }), r = w.acf[lag], loud = Math.abs(r) >= w.band;
    t(l.figure === L.fixed(r, 2), `${lag} days back prints statsmodels' autocorrelation`);
    t(loud ? r > 0 ? l.say.startsWith(`On average ${L.fixed(r, 2)} of`) : /changed its sign/.test(l.say) : /cannot be told from noise/.test(l.say), `and the sentence ${lag} days back says what the number says: ${l.say}`);
  }
  for (const size of ["phone", "desk"]) {
    const a = own.draw("series", SIZES[size]), b = own.draw("past", SIZES[size]), c = own.draw("past", SIZES[size], undefined, { lag: 7 }), ya = lit(a, "days", 1), yb = lit(b, "days", 1), yc = lit(c, "days", 1);
    t(ya.every((y, i) => Math.abs(y - yb[i]) < 0.02 && Math.abs(y - yc[i]) < 0.02), `${size}: no point changes its height when the axis changes under it`);
    const V = (y) => (SIZES[size].y + SIZES[size].h / 2 - y) / (SIZES[size].h / 2) * d.top, tips = lit(a, "kept", 3).slice(1), roots = lit(a, "reach", 1).slice(1), ends = lit(a, "reach", 3);
    t(tips.every((y, i) => Math.abs(V(y) - w.fitted[i]) < 1e-3 && Math.abs(roots[i] - y) < 1e-3) && ends.every((y, i) => Math.abs(V(y) - d.y[i]) < 1e-3), `${size}: the blue of a day ends where statsmodels fits it, and the white reaches from there to the day`);
    t(lit(b, "kept", 3).slice(1).every((y, i) => Math.abs(y - tips[i]) < 0.02) && lit(b, "reach", 3).slice(1).every((y, i) => Math.abs(y - ends[i + 1]) < 0.02), `${size}: both keep their heights when the axis changes, so the blue ends lie on the line`);
    const xb = lit(b, "days", 0), box = SIZES[size], far = lit(c, "days", 0);
    t(Array.from({ length: 159 }, (_, i) => i + 1).every((i) => Math.abs(xb[i] - (box.x + box.w / 2 + d.y[i - 1] / d.top * box.w / 2)) < 0.02), `${size}: and stands over the value of the day before`);
    t(Array.from({ length: 152 }, (_, i) => i + 8).every((i) => Math.abs(far[i] - (box.x + box.w / 2 + d.y[i - 7] / d.top * box.w / 2)) < 0.02), `${size}: or of the day seven days before`);
    const fit = b.groups.get("fit").at, slope = (i) => (b.f[i * F + 3] - b.f[i * F + 1]) / (b.f[i * F + 2] - b.f[i * F]) * -(box.w / box.h);
    t(fit.every((i) => Math.abs(slope(i) - w.acf[1]) < 2e-3), `${size}: the line through the cloud has the slope that is printed`);
  }

  t(P.lost(d.mem) === w.lost && own.text("memory").figure === `${w.lost} days`, "the memory is lost at the first bar inside the band");
  t(w.acf.slice(w.lost).every((r) => Math.abs(r) < w.band), "and no later bar leaves the band");
  t(own.at("memory").lag === 24, "the last picture of the memory shows all twenty-four bars");
  {
    const pen = own.draw("memory", SIZES.desk), at = pen.groups.get("bars").at, base = pen.f[pen.groups.get("axis").at[0] * F + 1], highs = at.filter((_, i) => i % 2 === 0).map((i) => base - pen.f[i * F + 3]), unit = highs[0] / w.acf[1];
    t(highs.length === 24 && highs.every((h, i) => Math.abs(h - unit * w.acf[i + 1]) < 0.05), "every bar is as tall as its autocorrelation, on one scale");
    const curve = pen.groups.get("curve").at.map((i) => (base - pen.f[i * F + 3]) / unit);
    t(curve.every((v, i) => Math.abs(v - w.rho ** (i + 2)) < 1e-3), "the curve is the estimate to the power of the days");
  }

  for (const [keep, r, gone] of w.kept) {
    const s = own.at("memory", undefined, { keep }), l = own.text("memory", undefined, { keep }), name = keep ? L.fixed(keep, 2) : "nothing";
    t(r.every((v, i) => near(s.mem.r[i + 1], v, 1e-9)), `with ${keep} of a day kept every bar is the autocorrelation statsmodels finds in the same shocks`);
    t(l.figure === (gone === 1 ? "1 day" : `${Math.min(gone, 24)} days`), `the first bar inside the noise is ${gone}, the film says ${l.figure}`);
    t(l.say === (gone > 24 ? `Keep ${name} of each day: above the noise for all 24 days.` : `Keep ${name} of each day: lost in noise after ${l.figure}.`), `and the sentence says so: ${l.say}`);
    t(gone <= 24 || r.every((v) => v >= w.band), "above the noise is said when every bar is");
    const pen = own.draw("memory", SIZES.desk, undefined, { keep }), at = pen.groups.get("bars").at, base = pen.f[pen.groups.get("axis").at[0] * F + 1], rest = own.draw("memory", SIZES.desk), unit = (base - rest.f[rest.groups.get("bars").at[0] * F + 3]) / w.acf[1];
    t(r.every((v, i) => Math.abs((base - pen.f[at[2 * i] * F + 3]) / unit - v) < 1e-3), "every bar is drawn as tall as it is, on the scale it had");
    t(lit(pen, "days", 1).every((v) => v >= SIZES.desk.y - 1 && v <= SIZES.desk.y + SIZES.desk.h + 1), "and no day leaves the picture");
  }

  for (const q of w.ahead) {
    const s = own.at("fan", undefined, { today: q.today }), l = own.text("fan", undefined, { today: q.today });
    t(q.mean.every((m, h) => { const a = P.ahead(d.f, q.today, h + 1); return near(a.mean, m, 1e-7) && near(a.sd, q.sd[h], 1e-7); }), `from ${q.today} the forecast and its error are those of statsmodels for all twenty-four days`);
    t(near(s.next.lo, q.lo, 1e-6) && near(s.next.hi, q.hi, 1e-6), "and so is the 95% range of tomorrow");
    t(l.figure === L.signed(q.mean[0], 1) && l.say === `Today at ${L.signed(q.today, 1)} puts tomorrow between ${L.signed(q.lo, 1)} and ${L.signed(q.hi, 1)}.`, "both are printed");
  }
  t(own.text("fan").figure === L.signed(w.ahead[0].mean[0], 1) && near(w.ahead[0].today, d.end), "at rest today is the last day of the series");
  for (const size of ["phone", "desk"]) {
    const box = SIZES[size], pen = own.draw("fan", box, 3900), at = pen.groups.get("fan").at, by = new Map(), back = box.phone ? 18 : 32, pitch = box.w / (back + 24), x0 = box.x + back * pitch, V = (y) => (box.y + box.h / 2 - y) / (box.h / 2) * d.top;
    for (const i of at) { const x = pen.f[i * F], c = by.get(x) || [0, 0, 0], v = V((pen.f[i * F + 1] + pen.f[i * F + 3]) / 2), k = pen.f[i * F + 5]; c[0] += k; c[1] += k * v; c[2] += k * v * v; by.set(x, c); }
    for (const [x, c] of by) { const h = (x - x0) / pitch, a = P.ahead(d.f, d.end, h), m = c[1] / c[0], sd = Math.sqrt(c[2] / c[0] - m * m); if (Math.round(h * 8) % 24 === 0) t(Math.abs(m - a.mean) < 0.02 && Math.abs(sd / a.sd - 0.99) < 0.03, `${size}: the light ${h.toFixed(1)} days ahead is brightest at the forecast and as wide as its error`); }
  }
  for (const size of ["phone", "desk", "poster"]) for (const today of [undefined, 3.8]) {
    const box = SIZES[size], hand = today === undefined ? undefined : { today }, pen = own.draw("fan", box, undefined, hand), at = pen.groups.get("fan").at, q = w.ahead.find((a) => near(a.today, today === undefined ? d.end : today, 1e-9));
    const rows = box.phone ? 24 : 30, per = at.length / rows / 24, line = pen.groups.get("curve").at;
    const bells = q.sd.map((sd, i) => {
      const own1 = at.slice(((i + 1) * per - 1) * rows, (i + 1) * per * rows), last = own1[rows - 1] * F, on = own1.map((k) => [pen.f[k * F], pen.f[k * F + 1]]).concat([[pen.f[last + 2], pen.f[last + 3]]]), a = on[0], z = on[rows];
      const area = Math.abs(on.reduce((sum, [x, y], k) => { const [u, v] = on[(k + 1) % on.length]; return sum + x * v - u * y; }, 0)) / 2;
      return { area, wide: Math.hypot(z[0] - a[0], z[1] - a[1]) / sd, tall: ((a[1] + z[1]) / 2 - on[rows / 2][1]) * sd, top: on[rows / 2] };
    });
    t(per >= 3 && Number.isInteger(per), `${size}: every day has a bell of its own`);
    t(bells.every((c) => Math.abs(c.area / bells[0].area - 1) < 1e-4), `${size}: every day's bell covers the same area`);
    t(bells.every((c) => Math.abs(c.wide / bells[0].wide - 1) < 1e-4), `${size}: is as wide as statsmodels' error of that day`);
    t(bells.every((c) => Math.abs(c.tall / bells[0].tall - 1) < 1e-4), `${size}: and as much lower as it is wider`);
    t(bells.every((c, i) => { const k = line[4 * i] * F; return Math.hypot(pen.f[k + 2] - c.top[0], pen.f[k + 3] - c.top[1]) < 0.02; }), `${size}: the forecast runs along the crest`);
  }
  for (const size of Object.keys(SIZES)) for (let v = -5; v <= 5; v += 0.5) {
    const box = SIZES[size], pen = own.draw("fan", box, undefined, { today: v }), low = ["fan", "curve", "edge"].flatMap((g) => lit(pen, g, 1).concat(lit(pen, g, 3)));
    t(Math.min(...low) > box.y - 12 && Math.max(...low) < box.y + box.h + 8, `${size}: with today at ${v} the whole ridge stands inside the picture`);
  }
  for (const size of Object.keys(SIZES)) for (let ms = 5000; ms <= 6800; ms += 200) {
    const box = SIZES[size], pen = own.draw("fan", box, ms), ends = (slot) => ["fan", "curve", "edge", "past"].flatMap((g) => lit(pen, g, slot).concat(lit(pen, g, slot + 2))), low = ends(1), wide = ends(0);
    t(Math.min(...low) > box.y - 12 && Math.max(...low) < box.y + 1.03 * box.h + 8, `${size}: and so it does ${ms} ms in, while it rises`);
    t(Math.min(...wide) > 0 && Math.max(...wide) < box.W + 5, `${size}: from edge to edge ${ms} ms in`);
  }
  {
    const n = P.MAY, ends = d.may.map((path) => path[P.FAN]), sd = P.ahead(d.f, 0, P.FAN).sd, m = ends.reduce((a, v) => a + v, 0) / n, s = Math.sqrt(ends.reduce((a, v) => a + (v - m) ** 2, 0) / (n - 1));
    t(Math.abs(m) < 3 * sd / Math.sqrt(n) && s > 0.65 * sd && s < 1.4 * sd, "the thirty-six futures spread as the model says");
  }

  t(own.at("tomorrow").inside === w.inside && own.text("tomorrow").figure === L.signed(w.tomorrow, 1) && own.text("tomorrow").say.includes(w.inside ? "inside" : "outside"), "tomorrow is the next day of the series, inside or outside by the numbers");
  for (const [level, kept, z] of w.levels) {
    const l = own.text("promise", undefined, { level });
    t(near(P.zOf(level), z, 1e-9), `the quantile of ${level} is scipy's`);
    t(l.figure === `${kept} of 100` && l.say === `Each forecast promised ${L.fixed(100 * level, 0)}%. Of 100, ${kept} kept it.`, `at ${level} the reference counts ${kept}: ${l.figure}`);
  }
  t(near(own.at("promise").level, 0.95) && w.levels.some(([v, kept]) => near(v, 0.95) && own.text("promise").figure === `${kept} of 100`), "the promise at rest is 95%");
  for (const level of [0.3, 0.8, 0.95]) {
    const pen = own.draw("promise", SIZES.desk, undefined, { level }), at = pen.groups.get("bars").at, z = P.zOf(level), long = at.map((i) => Math.abs(pen.f[i * F + 3] - pen.f[i * F + 1])), tone = lit(pen, "arrived", 8), marks = pen.groups.get("arrived").at, bar = at.map((i) => [Math.min(pen.f[i * F + 1], pen.f[i * F + 3]), Math.max(pen.f[i * F + 1], pen.f[i * F + 3])]);
    t(long.every((v, i) => Math.abs(v / long[0] - d.p.sd[i] / d.p.sd[0]) < 1e-3), `at ${level} the hundred ranges are drawn on one scale`);
    const amber = marks.filter((i, k) => { const y = pen.f[i * F + 1]; return y < bar[k][0] - 0.01 || y > bar[k][1] + 0.01; }).length;
    t(amber === 100 - P.kept(d.p, z), `and ${amber} lights stand outside their own range`);
    t(new Set(tone).size <= 2, "in one other colour");
  }

  grips(t, own, "past", [1, 6.5, 12, 24]);
  grips(t, own, "memory", [0.05, 0.4, 0.8, 0.93]);
  grips(t, own, "fan", [-4, -1.2, 0, 2.4, 4]);
  for (const size of ["phone", "desk"]) {
    const g = own.pic("fan").touch, box = SIZES[size], [x, y] = g.at(own.at("fan", undefined, { today: 1 }), box), s = own.at("fan", undefined, { today: 2 }), [u, v] = g.at(s, box), long = Math.hypot(u - x, v - y);
    t([-40, 25, 60].every((off) => near(g.of(u + off * (v - y) / long, v - off * (u - x) / long, s, box), 2, 1e-6)), `${size}: a finger beside the axis of the values reads the value it is level with`);
  }
  grips(t, own, "promise", [0.3, 0.5, 0.8, 0.95]);
  reach(own, (p, h, v, l) => { if (p.id === "promise") t(l.s.kept >= 0 && l.s.kept <= 100, "a count of a hundred"); });
  kin(t, own);
  labels(t, own);
  speaks(t, own);
  for (const line of lint(own)) t(false, line);
}

prove(FILM, judge, [
  ["autocorrelation without the average taken out", "s += (y[t] - mu) * (y[t - k] - mu);", "s += y[t] * y[t - k];"],
  ["each autocovariance over its own count", "c[k] = s / n;", "c[k] = s / (n - k);"],
  ["a forecast that has seen the day it forecasts", "ahead(fit(y, n), y[n - 1], 1)", "ahead(fit(y, n + 1), y[n - 1], 1)"],
  ["a forecast made from the day itself", "ahead(fit(y, n), y[n - 1], 1)", "ahead(fit(y, n), y[n], 1)"],
  ["one fit for all hundred days", "ahead(fit(y, n), y[n - 1], 1)", "ahead(fit(y, DAYS), y[n - 1], 1)"],
  ["the spread of the series in place of the shock", "s: Math.sqrt(m.c0 * (1 - r * r))", "s: Math.sqrt(m.c0)"],
  ["a doubt that does not grow", "(1 - f.r ** (2 * h)) / (1 - f.r * f.r)", "(1 - f.r ** 2) / (1 - f.r * f.r)"],
  ["a doubt that grows as a random walk's", "f.s * Math.sqrt((1 - f.r ** (2 * h)) / (1 - f.r * f.r))", "f.s * Math.sqrt(h)"],
  ["a forecast that fades to zero, not to the average", "mean: f.mu + f.r ** h * (today - f.mu)", "mean: f.r ** h * today"],
  ["a quantile of one side", "if (2 * math.cdf(c) - 1 < level)", "if (math.cdf(c) < level)"],
  ["a kept promise that is a broken one", "if (Math.abs(p.miss[i]) <= z * p.sd[i]) n++;", "if (Math.abs(p.miss[i]) > z * p.sd[i]) n++;"],
  ["a band of 90%", "band: 1.96 / Math.sqrt(n)", "band: 1.645 / Math.sqrt(n)"],
  ["the figure of the day after the one the hand is on", "figure: (s) => fixed(s.mem.r[lagOf(s)], 2),", "figure: (s) => fixed(s.mem.r[Math.min(LAGS, lagOf(s) + 1)], 2),"],
  ["points that move up when the axis changes", "p.point(X(v), Y(s.y[t]), { r: b.phone ? 1.5 : 2.2,", "p.point(X(v), Y(s.y[t] * 0.97), { r: b.phone ? 1.5 : 2.2,"],
  ["a cloud over the wrong day", "before = (t) => mix(s.y[t - k], s.y[Math.max(0, t - k - 1)], fr)", "before = (t) => mix(s.y[Math.max(0, t - k - 1)], s.y[t - k], fr)"],
  ["a memory that stops before the last bar", "drive: { lag: [[1400, 1], [5000, LAGS, \"line\"]] }", "drive: { lag: [[1400, 1], [5000, LAGS - 1, \"line\"]] }"],
  ["a day that keeps something of itself", "(t ? s.y[t - 1] : mu)), X, Y,", "(t ? s.y[t] : mu)), X, Y,"],
  ["what is kept measured from zero", "keeps = (v) => mu + r * (v - mu);", "keeps = (v) => r * v;"],
  ["a hand that keeps less than it says", "s.y = walk(s.e, s.keep);", "s.y = walk(s.e, 0.9 * s.keep);"],
  ["a finger on the second bar", "return [X(1), Y(s.mem.r[1])];", "return [X(1), Y(s.mem.r[2])];"],
  ["bells as wide at every distance", "a.mean + zs[j] * a.sd, highs[j]", "a.mean + zs[j] * one, highs[j]"],
  ["bells that keep their height as they widen", "highs[j] * Math.min(1, sure));", "highs[j]);"],
  ["a crest that does not sink with its bells", "high = (z, sd) => bell(z) * Math.min(1, one / sd);", "high = (z, sd) => bell(z);"],
  ["a forecast drawn under its own ridge", "(i) => ridge(1 + i / 4, 0)), line", "(i) => { const [x, y] = ridge(1 + i / 4, 0); return [x, y + 6 * s.lift]; }), line"],
  ["a ridge that leaves its picture", "up: 0.5, low: 0.075, past: 1,", "up: 0.62, low: 0, past: 1,"],
  ["today printed as tomorrow", "figure: (s) => ({ text: signed(s.y[DAYS], 1), tone: s.inside", "figure: (s) => ({ text: signed(s.y[DAYS - 1], 1), tone: s.inside"],
  ["ranges drawn at one width", "const r = s.z * s.p.sd[i];", "const r = s.z * s.p.sd[0];"],
  ["a finger that lifts today by half", "/ (du * du + dy * dy);", "/ (du * du + dy * dy) / 2;"],
  ["a finger read up the screen, not along the values", "return ((x - u0) * du + (y - y0) * dy) / (du * du + dy * dy);", "return (y - y0) / dy + 0 * (x - u0 + du);"],
  ["a word above its picture", "c.y, \"each day\");", "c.y - 2, \"each day\");"],
  ["a sample chosen by hand", "SEED = \"forecast-205\"", "SEED = \"forecast-3\""],
  ["a sentence of fifteen words", "\"The forecast fades to the average while the doubt opens.\"", "\"The forecast fades slowly back to the average of the series while the doubt opens wide.\""],
], "every figure of the forecasting film is the one statsmodels and scipy compute from the days on the screen");
