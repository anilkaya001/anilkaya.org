import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { answer, census, grips, kin, labels, ordinary, prove, reference, speaks } from "./lib/film-proof.mjs";

const FILM = "gmm";
const stats = (w, P) => ({ A: w.means[0], AfromB: Math.abs(w.means[0] - w.means[1]), C: Math.abs(w.means[2] - P.TRUTH), stays: P.energy(w.three, [1, 1, 1], w.even), equal: P.missOf(P.answers(w, 0)), precise: P.missOf(P.answers(w, 0.5)), alone: P.missOf(P.answers(w, 1)), three: P.tension(w.three, w.thirds).J, four: P.fourth(w, P.BIAS).J, reached: P.reached(w.tests, 7.815) });

answer({
  "--dump": () => { const { film } = bootFilm(FILM), d = film.data, P = film.pure; return { x: d.x.map((q) => [...q]), m: d.m.map((q) => [...q]), v: d.v.map((q) => [...q]), truth: P.TRUTH, bias: P.BIAS, reach: P.REACH, sd: [...P.SD] }; },
  "--census": () => census(FILM, stats),
});

const want = reference(FILM);

function judge(own, t) {
  const d = own.film.data, P = own.film.pure, L = own.light, w = want, F = L.F, two = (v) => L.fixed(v, 2);
  const lit = (pen, name, slot) => pen.groups.get(name).at.map((i) => pen.f[i * F + slot]);
  t(d.x.every((q, j) => digest(q) === w.x[j]) && d.m.every((q, j) => digest(q) === w.m[j]) && d.v.every((q, j) => digest(q) === w.v[j]), "the readings and the four hundred samples on the screen are those the reference read");
  t(w.noise.every((p) => p > 0.01), "every source draws from the normal law it is said to have");
  ordinary(t, own, FILM, w, stats);
  t(d.means.every((m, j) => near(m, w.means[j])) && d.vars.every((v, j) => near(v, w.vars[j])), "means and variances are numpy's");

  for (const [theta, pull] of w.pulls) { const l = own.text("one", undefined, { theta }); t(near(own.at("one", undefined, { theta }).pull, pull, 1e-9) && l.figure === L.signed(pull, 2) && (Math.abs(pull) < 0.03 || (l.say.includes(two(Math.abs(pull))) && l.say.includes(pull > 0 ? "right" : "left"))), `at ${theta} the readings pull by ${pull} on average`); }
  t(own.text("one").figure === two(w.means[0]) && /add to zero/.test(own.text("one").say), "the beam comes to rest at the mean");
  t(near(d.even, w.even, 1e-7) && own.text("three").figure === two(w.even), "three equal conditions balance where scipy finds the least sum of squares");
  t(["A", "B", "C"].every((_, j) => own.text("three").note.includes(two(w.means[j]))), "and each source's own answer is printed");
  for (const size of ["phone", "desk"]) {
    const pen = own.draw("one", SIZES[size]), at = pen.groups.get("A").at, box = SIZES[size], X = (v) => box.x + box.w / 2 + (v - P.TRUTH) / 3.3 * box.w / 2, xs = at.map((i) => pen.f[i * F]), ys = at.map((i) => pen.f[i * F + 1]), order = Array.from(xs.keys()).sort((a, b) => ys[a] - ys[b]);
    t(xs.every((x, i) => Math.abs(x - X(d.x[0][i])) < 0.02), `${size}: every light stands at its reading`);
    t(order.every((i, k) => !k || xs[i] >= xs[order[k - 1]]), `${size}: in the order of size from top to bottom`);
    const pull = pen.groups.get("Apull").at, sum = pull.reduce((q, i) => q + pen.f[i * F + 2] - pen.f[i * F], 0);
    t(Math.abs(sum) < 0.2, `${size}: the threads to the right are as long together as those to the left`);
  }

  for (const [off, q] of w.valley) { const s = own.at("valley", undefined, { off }), l = own.text("valley", undefined, { off }); t(near(s.q, q, 1e-8) && l.figure === two(q), `${off} beside the balance the squared pulls add to ${q}`); if (Math.abs(off) > 0.01) t(l.say.includes(two(q)) && l.say.includes(two(w.even + off)), "and the sentence says so"); }
  t(near(own.at("valley").floor, w.stays, 1e-9) && own.text("valley").figure === two(w.stays), "the ball rests where the least is left");
  for (const size of ["phone", "desk"]) {
    const pen = own.draw("valley", SIZES[size]), box = SIZES[size], at = pen.groups.get("valley").at, base = pen.f[pen.groups.get("floor").at[0] * F + 1], V = (x) => P.TRUTH + (x - box.x - box.w / 2) / (box.w / 2) * 2.05, unit = (base - pen.f[at[0] * F + 1]) / P.energy(d.three, [1, 1, 1], V(pen.f[at[0] * F]));
    t(at.every((i) => Math.abs((base - pen.f[i * F + 1]) / unit - P.energy(d.three, [1, 1, 1], V(pen.f[i * F]))) < 0.01), `${size}: the valley is the sum of the squared pulls at every answer`);
    const left = pen.groups.get("left").at[0];
    t(Math.abs((pen.f[left * F + 1] - pen.f[left * F + 3]) / unit - w.stays) < 0.01, `${size}: and the amber piece is as tall as what stays`);
  }

  for (const [trust, miss, theta] of w.trust) { const s = own.at("weights", undefined, { trust }); t(near(s.miss, miss, 1e-9) && own.text("weights", undefined, { trust }).figure === two(miss) && own.text("weights", undefined, { trust }).say.endsWith(two(miss) + "."), `with trust ${trust} the four hundred answers miss by ${miss}`); t(near(s.theta, theta, 1e-9), `and ours is ${theta}`); }
  t(near(own.at("weights").trust, 0.5) && w.trust.every((q) => q[1] >= w.precise - 1e-3), "at rest every source is trusted by its precision, and none of the other weights on this rail does clearly better");
  t(own.text("weights").figure === two(w.precise) && own.text("weights", 2000).figure === two(w.equal), "the picture goes from equal trust to trust by precision");
  { const pen = own.draw("weights", SIZES.desk), box = SIZES.desk, all = own.at("weights").all; t(lit(pen, "worlds", 0).every((x, i) => Math.abs(x - (box.x + box.w / 2 + (all[i] - P.TRUTH) / 1.05 * box.w / 2)) < 0.02), "every bar is one sample's answer"); }
  for (const size of ["phone", "desk"]) for (const [trust, miss] of w.trust) {
    const box = SIZES[size], pen = own.draw("weights", box, undefined, { trust }), from = lit(pen, "miss", 0)[0], to = lit(pen, "miss", 2)[0];
    t(Math.abs(from - box.x - box.w / 2) < 0.02 && Math.abs(to - from - miss / 1.05 * box.w / 2) < 0.02, `${size}: with trust ${trust} the amber reaches from the truth as far as the answers typically miss`);
  }

  for (const [bias, J, theta, se] of w.fourth) {
    const s = own.at("fourth", undefined, { bias }), l = own.text("fourth", undefined, { bias });
    t(near(s.t.J, J, 1e-8) && near(s.t.theta, theta, 1e-9) && near(s.t.se, se, 1e-9) && s.t.df === 3, `with the fourth source off by ${bias} Cochran's Q in statsmodels is ${J}, the film's J ${s.t.J}`);
    t(l.figure === `J ${L.fixed(J, 1)}` && l.say.includes(L.fixed(J, 1)) && /disagree/.test(l.say) === J > w.critical, `and the sentence judges it at 5%: ${l.say}`);
  }
  t(own.text("fourth", 0).figure === `J ${L.fixed(w.honest, 1)}` && /reads true/.test(own.text("fourth", 0).note), "before it is moved the fourth source reads true");
  t(near(P.tension(d.three, d.thirds).J, w.without, 1e-8), "the tension without the fourth is the one of three sources");
  for (const size of ["phone", "desk"]) {
    const pen = own.draw("fourth", SIZES[size]), box = SIZES[size], base = pen.f[pen.groups.get("floor").at[0] * F + 1], V = (x) => P.TRUTH + (x - box.x - box.w / 2) / (box.w / 2) * 2.05, s = own.at("fourth"), bowl = pen.groups.get("valley").at, left = pen.groups.get("left").at[0], unit = (base - pen.f[left * F + 3]) / s.t.J;
    t(bowl.every((i) => Math.abs((base - pen.f[i * F + 1]) / unit - P.energy([...d.three, d.means[3] + 1], s.t.w, V(pen.f[i * F]))) < 0.05), `${size}: the raised valley is the weighted sum of squares`);
  }

  t(digest(d.tests, 7) === w.tests, "the four hundred tests are statsmodels' Q of four hundred samples with four true sources");
  for (const [bias, J, n, p] of w.test) {
    const l = own.text("test", undefined, { bias });
    t(l.figure === `${n} of 400` && l.say.includes(L.fixed(J, 1)) && l.say.includes(n ? String(n) : "none"), `at ${bias} the reference counts ${n} samples at ${J} or more: ${l.figure}`);
    const said = l.note.match(/gives ([\d.,]+) in ([\d,]+)\./), q = said ? Number(said[1].replace(/,/g, "")) / Number(said[2].replace(/,/g, "")) : NaN;
    t(Math.abs(q / p - 1) < 0.06, `the chance the note gives, ${l.note}, is scipy's ${p} to two figures`);
  }
  t(own.text("test").figure === `${w.test[0][2]} of 400` && near(w.test[0][0], P.BIAS), "at rest it is the sample of the picture before");
  for (const size of ["phone", "desk"]) {
    const pen = own.draw("test", SIZES[size], undefined, { bias: 0.5 }), box = SIZES[size], tone = lit(pen, "worlds", 8), core = lit(pen, "worlds", 5), J = own.at("test", undefined, { bias: 0.5 }).J, dim = core.filter((_, i) => d.tests[i] < J), bright = core.filter((_, i) => d.tests[i] >= J);
    t(tone.length === 400 && Math.min(...bright) > Math.max(...dim), `${size}: the samples that reached ours are the lit ones`);
    t(new Set(pen.groups.get("worlds").at.map((i) => `${pen.f[i * F].toFixed(1)},${pen.f[i * F + 1].toFixed(1)}`)).size === 400, `${size}: four hundred samples, four hundred lights`);
    t(pen.groups.get("worlds").at.every((i) => pen.f[i * F + 1] > box.y - 2), `${size}: none above the picture`);
  }

  grips(t, own, "one", [2.6, 3.8, 5.5, 7.4]);
  grips(t, own, "valley", [-0.8, -0.3, 0.2, 0.88]);
  grips(t, own, "weights", [0, 0.25, 0.5, 0.7, 1]);
  grips(t, own, "fourth", [-0.75, -0.2, 0.6, 1.25]);
  grips(t, own, "test", [0.35, 0.6, 1], { error: 1e-4 });
  kin(t, own);
  labels(t, own);
  speaks(t, own);
  for (const line of lint(own)) t(false, line);
}

prove(FILM, judge, [
  ["a miss measured from the answer, not from the truth", "beam(X(TRUTH), level, X(away), level,", "beam(X(s.theta), level, X(s.theta + s.miss), level,"],
  ["weights of one over the deviation", "const w = vars.map((q) => N / q)", "const w = vars.map((q) => Math.sqrt(N / q))"],
  ["a covariance that is not centred", "vars = x.map((q, j) => spreadOf(q, means[j]))", "vars = x.map((q) => spreadOf(q, 0))"],
  ["variances of the samples not centred", "v[j][k] = spreadOf(q, m[j][k]);", "v[j][k] = spreadOf(q, 0);"],
  ["variances over n less one", "return s / x.length;", "return s / (x.length - 1);"],
  ["as many degrees of freedom as conditions", "often(math.chi2(s.J, 3))", "often(math.chi2(s.J, 4))"],
  ["a verdict with four degrees of freedom", "s.odd = math.chi2(s.t.J, 3) < CRIT;", "s.odd = math.chi2(s.t.J, 4) < CRIT;"],
  ["samples below ours counted", "if (tests[i] >= J) n++;", "if (tests[i] < J) n++;"],
  ["tests made with the fourth source off", "tests[k] = tension(SD.map((_, j) => m[j][k]),", "tests[k] = tension(SD.map((_, j) => m[j][k] + (j === 3 ? 0.4 : 0)),"],
  ["a miss measured from the answers' own mean", "s += (a[i] - TRUTH) ** 2;", "s += (a[i] - math.mean(a)) ** 2;"],
  ["trust by the deviation at the middle of the rail", "const k = t / (1 - t);", "const k = t;"],
  ["the balance of four called the balance of three", "even = balance(three, EVEN)", "even = balance(means, [1, 1, 1, 1])"],
  ["a sum of pulls that are not squared", "s += w[j] * (means[j] - theta) ** 2;", "s += w[j] * Math.abs(means[j] - theta);"],
  ["the bias at rest whatever the hand says", "s.off = s.bias * s.come;", "s.off = BIAS * s.come;"],
  ["a beam that stops beside the mean", "time: [[1500, 0], [6500, 5, \"line\"]]", "time: [[1500, 0], [6500, 0.6, \"line\"]]"],
  ["a trust that stops short of precision", "drive: { trust: [[2600, 0], [5200, 0.5]] }", "drive: { trust: [[2600, 0], [5200, 0.4]] }"],
  ["a valley drawn for one source", "return [X(v), Y(energy(s.three, EVEN, v))];", "return [X(v), Y(3 * (v - s.even) ** 2)];"],
  ["lights in no order", "o.forEach((i, k) => { at[i] = k; });", "o.forEach((i, k) => { at[k] = i; });"],
  ["a finger that pulls the beam twice as far", "of: (x, y, s, b) => value(x, b, ONE),", "of: (x, y, s, b) => value(x, b, 2 * ONE),"],
  ["a word above its picture", "b.y, two(s.theta), { hot: true", "b.y - 6, two(s.theta), { hot: true"],
  ["a sample chosen by hand", "SEED = \"gmm-264\"", "SEED = \"gmm-1\""],
  ["a sentence of fifteen words", "\"Each reading pulls toward itself. Here the pulls add to zero.\"", "\"Each reading pulls toward itself. Here all of the forty-eight pulls to the left and right add up to zero.\""],
], "every figure of the film on moments is the one numpy, scipy and statsmodels compute from the readings on the screen");
