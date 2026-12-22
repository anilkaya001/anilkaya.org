import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { answer, census, grips, kin, labels, ordinary, prove, reference, speaks } from "./lib/film-proof.mjs";

const FILM = "coint";
const stats = (w, P) => ({ apart: Math.abs(w.lead[P.DAYS - 1] - w.free[P.DAYS - 1]), widest: w.big, half: w.home.half === null ? 99 : w.home.half, follower: w.home.follower, leader: Math.abs(w.home.leader), reading: w.raw, found: P.missOf(P.filter(w.seen, w.best), w.lead) });

answer({
  "--dump": () => { const { film } = bootFilm(FILM), d = film.data, P = film.pure; return { e1: [...d.e1], e2: [...d.e2], seen: [...d.seen], tie: P.TIE, noise: P.NOISE }; },
  "--census": () => census(FILM, stats),
});

const want = reference(FILM);

function judge(own, t) {
  const d = own.film.data, P = own.film.pure, L = own.light, w = want, F = L.F, pc = (v) => L.fixed(100 * v) + "%";
  const lit = (pen, name, slot) => pen.groups.get(name).at.map((i) => pen.f[i * F + slot]);
  t(digest(d.e1) === w.e1 && digest(d.e2) === w.e2 && digest(d.seen) === w.seen, "the shocks and the readings on the screen are those the reference read");
  t(digest(d.lead) === w.lead && digest(d.free) === w.free && digest(d.tied) === w.tied, "both walks are the sums of their own steps, and the tied one is the same steps with a pull");
  t(w.normal > 0.01, "the steps are draws of the normal law");
  ordinary(t, own, FILM, w, stats);

  for (const [day, apart] of w.apart) {
    const ms = 150 + 3650 * day / 239, s = own.at("walks", ms), l = own.text("walks", ms);
    t(Math.abs(s.day - day) <= 1, "the walk is drawn day by day");
    if (s.day === day) t(l.figure === L.fixed(apart, 1) && l.say.endsWith(`${L.fixed(apart, 1)} apart.`), `after ${day + 1} days the walks stand ${apart} apart`);
  }
  for (const [day, apart] of w.apart) {
    const l = own.text("walks", undefined, { upto: day / 239 });
    t(l.s.day === day && l.figure === L.fixed(apart, 1), `the hand on day ${day + 1} says ${l.figure}, the reference ${apart}`);
  }
  t(own.text("walks").figure === L.fixed(w.apart[w.apart.length - 1][1], 1) && /After 240 days/.test(own.text("walks").say), "the last day is day 240");

  for (const [tie, widest, day] of w.ties) {
    const s = own.at("tied", undefined, { tie }), l = own.text("tied", undefined, { tie });
    t(near(s.apart, widest, 1e-9) && s.w === day, `with ${tie} of the gap closed a day the widest gap is ${widest} on day ${day}, the film says ${s.apart} on ${s.w}`);
    t(l.figure === L.fixed(widest, 1) && l.say.includes(`${L.fixed(widest, 1)} apart`) && (tie < 0.005 || l.note.includes(pc(tie))), "and both are printed");
  }
  t(near(own.at("tied").tie, P.TIE) && near(own.at("tied", 0).tie, 0), "the tie goes from none to the one of the simulation");

  t(near(d.home.rho, w.rho, 1e-9) && near(d.home.half, w.half, 1e-9), "what a gap keeps is the slope of statsmodels' regression through the origin, and half is gone after log one half over log that slope");
  t(near(d.home.follower, w.follower, 1e-9) && near(d.home.leader, w.leader, 1e-9), "both answers to the gap are statsmodels' slopes");
  t(near(d.home.rho, 1 + d.home.leader - d.home.follower, 1e-12), "and they add up: what is kept is one, plus the leader's answer, less the follower's");
  t(own.text("gap").figure === `${L.fixed(w.half, 1)} days` && own.text("gap").note.includes(L.fixed(w.rho, 2)), "both are printed");
  t(own.text("pull").figure === L.fixed(w.follower, 2) && own.text("pull").note.includes(L.signed(w.leader, 2)), "so are the two answers");
  for (const g of [-6.5, -3, -0.5, 1, 4.25, 6.5]) { const l = own.text("pull", undefined, { g }); t(l.figure === L.signed(w.follower * g, 1) && l.say.includes(L.signed(g, 1)), `a gap of ${g} moves the follower by the slope times ${g}`); }
  for (const z of [1, 2.5, 4, 6.75]) { const l = own.text("gap", undefined, { z }); t(l.figure === `${L.fixed(w.half, 1)} days` && l.say === `A gap of ${L.fixed(z, 1)} is ${L.fixed(z / 2, 1)} after ${L.fixed(w.half, 1)} days, on average.`, `a gap of ${z} takes as long to halve as any other`); }
  t(near(own.at("gap").z, Math.abs(d.gap[d.far]), 1e-12), "the gap in the hand rests at the widest of the days");
  for (const size of ["phone", "desk"]) for (const z of [1.5, 4]) {
    const box = SIZES[size], pen = own.draw("gap", box, undefined, { z }), mid = box.y + box.h / 2, rest = own.draw("gap", box), unit = (mid - rest.f[rest.groups.get("fade").at[0] * F + 1]) / d.gap[d.far], half = pen.groups.get("half").at[0] * F;
    t(pen.groups.get("fade").at.every((i) => { const day = (pen.f[i * F + 2] - box.x) / box.w * 239 - d.far; return Math.abs((mid - pen.f[i * F + 3]) / unit - z * w.rho ** day) < 0.02; }), `${size}: a gap of ${z} comes home by the same share a day`);
    t(Math.abs(pen.f[half] - box.x - (d.far + w.half) / 239 * box.w) < 0.1 && Math.abs((mid - pen.f[half + 3]) / unit - z / 2) < 0.02, `${size}: and its half stands at the same day`);
  }
  for (const size of ["phone", "desk"]) {
    const box = SIZES[size], pen = own.draw("gap", box), X = (day) => box.x + day / 239 * box.w, mid = box.y + box.h / 2, fade = pen.groups.get("fade").at, top = (own.draw("gap", box).f, pen.f[fade[0] * F + 1]), unit = (mid - top) / d.gap[d.far], half = pen.groups.get("half").at[0];
    t(fade.every((i) => { const day = (pen.f[i * F + 2] - box.x) / box.w * 239 - d.far; return Math.abs((mid - pen.f[i * F + 3]) / unit - d.gap[d.far] * w.rho ** day) < 0.02; }), `${size}: the curve home loses the same share every day`);
    t(Math.abs(pen.f[half * F] - X(d.far + w.half)) < 0.1 && Math.abs((mid - pen.f[half * F + 3]) / unit - d.gap[d.far] / 2) < 0.02, `${size}: and the mark stands where half is gone`);
    const cloud = own.draw("pull", box), at = cloud.groups.get("follow").at, slope = cloud.groups.get("slope").at, x0 = box.x + box.w / 2, y0 = box.y + box.h / 2, ux = box.w / 2 / (d.big * 1.06), uy = box.h / 2 / 3.4;
    t(at.length === 239 && at.every((i, k) => Math.abs((cloud.f[i * F] - x0) / ux - d.gap[k]) < 0.02 && Math.abs((y0 - cloud.f[i * F + 1]) / uy - (d.tied[k + 1] - d.tied[k])) < 0.02), `${size}: every point is one gap and the follower's step the day after`);
    t(slope.every((i) => Math.abs((y0 - cloud.f[i * F + 1]) / uy - w.follower * (cloud.f[i * F] - x0) / ux) < 0.02), `${size}: the line through them has the printed slope`);
  }

  t(near(d.raw, w.raw, 1e-9) && own.text("hidden").figure === `\u00b1${L.fixed(w.raw, 1)}`, "a reading misses by its own root mean square");
  t(near(d.best, w.best, 1e-9), "the gain is the one of the Riccati equation in scipy, and of the local level model in statsmodels");
  t(near(w.best, w.settled, 1e-6), "whose filter settles on it");
  for (const [gain, miss, doubt] of w.gains) {
    const s = own.at("found", undefined, { gain }), l = own.text("found", undefined, { gain });
    t(near(s.miss, miss, 1e-9) && l.figure === `\u00b1${L.fixed(miss, 1)}` && l.say === `Believe ${pc(gain)} of each surprise: the typical miss is ${L.fixed(miss, 1)}.`, `believing ${gain} of a surprise misses by ${miss}`);
    t(near(P.doubt(gain, 1, P.NOISE ** 2), doubt, 1e-9), `and the band at ${gain} is the doubt that gain settles at`);
  }
  t(own.text("found").figure === `\u00b1${L.fixed(w.found, 1)}` && own.text("found").note.includes(pc(w.best)), "at rest the film believes what Kalman's gain says");
  t(Math.min(...w.gains.map((g) => g[2])) >= P.doubt(d.best, 1, P.NOISE ** 2) - 1e-9, "no other gain settles at a smaller doubt");
  t(own.at("found", 400).upto === 0 && own.at("found").upto === 1, "the leader is found from the first day to the last");
  { const pen = own.draw("found", SIZES.desk, undefined, { gain: 0.95 }), b = SIZES.desk, veil = pen.groups.get("veil").at; t(veil.every((i) => Math.min(pen.f[i * F + 1], pen.f[i * F + 3]) >= b.y - 9 && Math.max(pen.f[i * F + 1], pen.f[i * F + 3]) <= b.y + b.h + 9), "a wide band stays inside its picture"); }
  t(lit(own.draw("hidden", SIZES.desk), "seen", 1).length === 240, "a reading a day");

  grips(t, own, "walks", [0, 0.2, 0.65, 1]);
  grips(t, own, "tied", [0, 0.18, 0.33, 0.5]);
  grips(t, own, "gap", [1, 2.5, 4, 6.75]);
  grips(t, own, "pull", [-6.5, -2, 0.5, 3, 6.5]);
  grips(t, own, "found", [0.02, 0.28, 0.6, 1]);
  kin(t, own);
  labels(t, own);
  speaks(t, own);
  for (const line of lint(own)) t(false, line);
}

prove(FILM, judge, [
  ["a pull toward where the leader is today", "tie * (w.lead[t - 1] - y[t - 1])", "tie * (w.lead[t] - y[t - 1])"],
  ["a free walk that is not free", "w.free = follow(w, 0);", "w.free = follow(w, 0.004);"],
  ["other steps for the tied walk", "+ w.e2[t];\n    return y;", "+ (tie ? w.e1[t] : w.e2[t]);\n    return y;"],
  ["the last gap for the widest", "s.w = widest(s.gaps);", "s.w = DAYS - 1;"],
  ["a gap regressed on itself the same day", "keep += z * g[t];", "keep += z * g[t - 1];"],
  ["the follower's level for its step", "a2 += z * (y[t] - y[t - 1]);", "a2 += z * y[t];"],
  ["the leader's answer with the wrong sign", "leader: a1 / zz,", "leader: -a1 / zz,"],
  ["half a life by the first day's rate", "Math.log(0.5) / Math.log(rho)", "0.5 / (1 - rho)"],
  ["the doubt of the best gain at every gain", "Math.sqrt(((1 - K) ** 2 * Q + K * K * R) / (1 - (1 - K) ** 2))", "Math.sqrt((1 - K) * (Math.sqrt(Q * Q + 4 * Q * R) + Q) / 2)"],
  ["a doubt without the reading's own noise", "((1 - K) ** 2 * Q + K * K * R)", "((1 - K) ** 2 * Q)"],
  ["a gain that forgets to square the noise", "w.best = gainOf(1 / (NOISE * NOISE));", "w.best = gainOf(1 / NOISE);"],
  ["a filter that sees the next reading", "m[t] = m[t - 1] + K * (seen[t] - m[t - 1]);", "m[t] = m[t - 1] + K * (seen[Math.min(t + 1, m.length - 1)] - m[t - 1]);"],
  ["a miss that is the mean and not the root of the mean square", "s += (a[t] - b[t]) ** 2;\n    return Math.sqrt(s / a.length);", "s += Math.abs(a[t] - b[t]);\n    return s / a.length;"],
  ["the cloud a day late", "p.point(X(g), Y(s.tied[t] - s.tied[t - 1]),", "p.point(X(g), Y(s.tied[Math.min(DAYS - 1, t + 1)] - s.tied[Math.min(DAYS - 2, t)]),"],
  ["a curve that falls in a straight line", "C = (d) => [X(s.far + d), Y1(z0 * s.home.rho ** d)]", "C = (d) => [X(s.far + d), Y1(z0 * Math.max(0, 1 - (1 - s.home.rho) * d))]"],
  ["a wide gap that takes longer to halve", "[hx, hy] = C(h || 0)", "[hx, hy] = C((h || 0) * s.z / s.big)"],
  ["a third of the gap said for its half", "fixed(s.z / 2, 1) + \" after \" + half", "fixed(s.z / 3, 1) + \" after \" + half"],
  ["a gap held by its middle", "clamp((y - Y(0)) / (Y(s.gap[s.far] > 0 ? 1 : -1) - Y(0)), 1, 6.75)", "clamp(2 * (y - Y(0)) / (Y(s.gap[s.far] > 0 ? 1 : -1) - Y(0)), 1, 6.75)"],
  ["a hand that says the gap and not the step", "s.move = s.home.follower * s.g;", "s.move = s.g;"],
  ["a light walked back too far", "of: (x, y, s, b) => (x - b.x) / b.w,", "of: (x, y, s, b) => 0.9 * (x - b.x) / b.w,"],
  ["a band that leaves its picture", "inside = (v) => clamp(Y(v), b.y - 8, b.y + b.h + 8)", "inside = (v) => Y(v)"],
  ["a finger on another scale", "clamp((x - b.x - b.w / 2) / (b.w / 2), -0.97, 0.97)", "clamp((x - b.x - b.w / 2) / b.w, -0.97, 0.97)"],
  ["words above the picture", "inset = head(b)", "inset = 8"],
  ["a sample chosen by hand", "SEED = \"coint-215\"", "SEED = \"coint-2\""],
  ["a sentence of fifteen words", "\"Nothing brings the follower back.\"", "\"Nothing at all ever brings the follower back to the leader once the two have parted.\""],
], "every figure of the cointegration film is the one statsmodels, scipy and a direct sum give for the walks on the screen");
