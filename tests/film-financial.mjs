import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { answer, census, grips, kin, labels, ordinary, prove, reference, speaks } from "./lib/film-proof.mjs";

const FILM = "financial";
const stats = (w, P) => ({ worst: -P.simple(w.end), deviation: w.p.sd, company: P.company(w, 0).count, shuffled: w.full.count, beyond3: P.beyond(w.r, w.p, 3), beyond4: P.beyond(w.r, w.p, 4), crossed1: P.crossed(w.r, w.sigma, 2.326348).length, crossed5: P.crossed(w.r, w.sigma, 1.644854).length });

answer({
  "--dump": () => { const { film } = bootFilm(FILM), d = film.data, P = film.pure; return { r: [...d.r], start: d.start, key: [...d.key], omega: P.OMEGA, alpha: P.ALPHA, beta: P.BETA, nu: P.NU, wild: P.WILD, near: P.NEAR, wide: P.WIDE, year: P.YEAR }; },
  "--census": () => census(FILM, stats),
});

const want = reference(FILM);

function judge(own, t) {
  const d = own.film.data, P = own.film.pure, L = own.light, w = want, F = L.F, per = (v, n = 1) => L.fixed(100 * v, n) + "%";
  const lit = (pen, name, slot) => pen.groups.get(name).at.map((i) => pen.f[i * F + slot]);
  t(digest(d.r) === w.r && digest([d.start], 15) === w.start, "the thousand days on the screen are the days the reference read");
  t(P.ALPHA + P.BETA < 1 && near(P.OMEGA / (1 - P.ALPHA - P.BETA), P.CALM ** 2), "the simulated variance has the mean it is said to have");
  t(w.shocks.ks > 0.01 && Math.abs(w.shocks.sd - 1) < 0.1, "days over their own deviation are draws of a scaled t with five degrees");
  ordinary(t, own, FILM, w, stats);
  t(digest(d.sigma, 12) === w.sigma, "the band is the recursion that scipy's filter runs");

  for (const [head, loss] of w.running) {
    const ms = 150 + 2750 * head / 999, s = own.at("steps", ms), l = own.text("steps", ms), sofar = Math.min(...d.r.subarray(0, s.head + 1));
    t(Math.abs(s.head - head) <= 1 && near(d.r[s.pit], sofar, 1e-12), "the worst day so far is the lowest return up to the head");
    if (s.head === head) t(l.figure === per(loss) && (loss < 0 ? l.say.endsWith(`The worst day lost ${per(-loss)}.`) : /No day has lost yet/.test(l.say)), `after ${head + 1} steps it prints ${per(loss)}`);
  }
  t(own.text("steps").figure === per(w.worst) && own.text("steps").say === `1,000 steps of one price. The worst day lost ${per(-w.worst)}.`, "the worst day is a simple loss, not a log return");
  t(near(P.simple(d.end), w.worst) && d.worst === w.worstDay, "and the traveller is that day");

  for (const [mix, count] of w.company) { const s = own.at("company", undefined, { mix }); t(s.now.count === count && own.text("company", undefined, { mix }).figure === `${count} of 50`, `shuffled by ${mix} the reference counts ${count} days with company, the film ${s.now.count}`); }
  t(own.text("company").figure === `${w.company[0][1]} of 50` && own.text("company", undefined, { mix: 1 }).say === `Shuffled, ${w.company[w.company.length - 1][1]} do. Not one return has changed.`, "both ends of the hand are said");
  t(d.wild.length === 50 && Math.min(...d.wild.map((i) => Math.abs(d.r[i]))) >= Math.max(...Array.from(d.r, (v, i) => (d.wild.includes(i) ? 0 : Math.abs(v)))), "the fifty wildest days are the fifty largest");
  for (const size of ["phone", "desk"]) for (const mix of [0, 1]) {
    const pen = own.draw("company", SIZES[size], undefined, { mix }), x = lit(pen, "days", 0), y = lit(pen, "days", 1), r = lit(pen, "days", 4), seats = new Set(x.map((v, i) => `${v.toFixed(1)},${y[i].toFixed(1)}`)), big = new Set(d.wild), bright = r.filter((_, i) => big.has(i)), dim = r.filter((_, i) => !big.has(i));
    t(seats.size === 1000, `${size}: a thousand days have a thousand seats, shuffled ${mix}`);
    t(Math.min(...bright) > Math.max(...dim), `${size}: and only the fifty wildest burn`);
  }

  for (const [value, down] of w.next) { const s = own.at("band", undefined, { value }), l = own.text("band", undefined, { value }); t(near(s.next, down, 1e-9) && l.figure === per(down), `a day of ${value} puts the band at ${per(down)}`); }
  t(own.text("band").figure === per(w.next[0][1]) && own.text("band").say === `After a day of ${per(w.worst)}, the band reaches down to ${per(w.next[0][1])}.`, "at rest it is the worst day itself");
  {
    const s = own.at("band", undefined, { value: 0 }), rest = own.at("band");
    t(Array.from({ length: d.worst + 1 }, (_, i) => i).every((i) => s.sig[i] === rest.sig[i]), "a day pulled by hand changes no band before it, nor its own");
    t(s.sig[d.worst + 1] < rest.sig[d.worst + 1] && s.sig[d.worst + 30] < rest.sig[d.worst + 30], "and every band after it");
    const pen = own.draw("band", SIZES.desk, 5000), low = pen.groups.get("low").at, up = pen.groups.get("up").at, mid = SIZES.desk.y + SIZES.desk.h / 2, ratio = low.map((i, k) => (pen.f[i * F + 1] - mid) / rest.sig[d.from + k]);
    t(low.length === 249 && ratio.every((v) => Math.abs(v / ratio[0] - 1) < 1e-3), "the band is drawn at one multiple of its deviation");
    for (const size of ["phone", "desk"]) for (const value of [undefined, 0, -0.1]) {
      const box = SIZES[size], hand = value === undefined ? undefined : { value }, sig = own.at("band", undefined, hand).sig, up = own.draw("band", box, undefined, hand), at = up.groups.get("veil").at, rows = box.small ? 18 : 22, step = box.small ? 2.5 : 1, crest = up.groups.get("crest").at;
      const curves = Array.from({ length: at.length / rows }, (_, i) => {
        const own1 = at.slice(i * rows, (i + 1) * rows), day = Math.floor(i * step), end = own1[rows - 1] * F, on = own1.map((k) => [up.f[k * F], up.f[k * F + 1]]).concat([[up.f[end + 2], up.f[end + 3]]]), a = on[0], z = on[rows];
        const area = Math.abs(on.reduce((sum, [x, y], k) => { const [u, v] = on[(k + 1) % on.length]; return sum + x * v - u * y; }, 0)) / 2;
        return { day, area, wide: Math.hypot(z[0] - a[0], z[1] - a[1]) / sig[d.from + day], tall: ((a[1] + z[1]) / 2 - on[rows / 2][1]) * sig[d.from + day], top: on[rows / 2] };
      });
      t(curves.length === 250 / step && curves.every((c) => Math.abs(c.area / curves[0].area - 1) < 1e-3), `${size}: every day's curve covers the same area`);
      t(curves.every((c) => Math.abs(c.wide / curves[0].wide - 1) < 1e-3 && Math.abs(c.tall / curves[0].tall - 1) < 1e-3), `${size}: as wide as its deviation, and as much lower as it is wider`);
      t(curves.every((c) => c.day > 248 || Math.hypot(up.f[crest[c.day] * F] - c.top[0], up.f[crest[c.day] * F + 1] - c.top[1]) < 0.02), `${size}: the bright line runs from top to top`);
      const axis = up.groups.get("axis").at, low = (id, y) => (up.tags.find((g) => g.id === id).y - y) / box.h, first = low("left", up.f[axis[0] * F + 1]), last = low("right", up.f[axis.at(-1) * F + 3]);
      t(first > 0 && first < 0.08 && last > 0 && last < 0.16, `${size}: the first and the last day are named beside their ends (${first.toFixed(3)}, ${last.toFixed(3)})`);
    }
    const row = own.draw("band", SIZES.desk), veil = row.groups.get("veil").at.slice(0, 22), foot = (i) => [row.f[veil[i] * F], row.f[veil[i] * F + 1]], last = veil[21] * F, [x0, y0] = foot(0);
    const rise = (i) => { const [x, y] = foot(i); return y0 + (row.f[last + 3] - y0) * (x - x0) / (row.f[last + 2] - x0) - y; }, law = (z) => (1 + z * z / 3) ** -3, edge = law(3.2);
    t(veil.every((_, i) => Math.abs(rise(i) / rise(11) - (law(3.2 * (i / 11 - 1)) - edge) / (1 - edge)) < 1e-3), "every curve has the shape of the shocks: Student's, five degrees of freedom, a deviation of one");
    t(up.every((i, k) => Math.abs(pen.f[i * F + 1] - mid + (pen.f[low[k] * F + 1] - mid)) < 0.02), "above and below alike");
  }

  for (const [k, seen, share] of w.tails) {
    const s = own.at("tail", undefined, { k }), l = own.text("tail", undefined, { k }), n = 1000 * share, years = 1 / share / 252;
    t(s.seen === seen && l.figure === (seen === 1 ? "1 day" : `${seen} days`), `beyond ${k} deviations numpy counts ${seen}, the film ${s.seen}`);
    t(near(s.share, share, 1e-9), `the normal share beyond ${k} is scipy's`);
    const said = l.say.match(/allows (?:one such day in )?([\d.,]+)/), value = said ? Number(said[1].replace(/,/g, "")) : NaN, aim = n >= 0.995 ? n : years;
    t(Math.abs(value / aim - 1) < 0.051 || Math.abs(value - aim) <= 0.05, `beyond ${k} the sentence is right to two figures: ${l.say} (${aim})`);
    t(n >= 0.995 ? / in 1,000\.$/.test(l.say) : / years\.$/.test(l.say), "and names its unit");
  }
  t(near(own.at("tail").k, 4), "the threshold rests at four deviations");
  for (const size of ["phone", "desk"]) {
    const box = SIZES[size], pen = own.draw("tail", box), at = pen.groups.get("days").at, seat = new Set(at.map((i) => `${pen.f[i * F].toFixed(1)},${pen.f[i * F + 1].toFixed(1)}`)), tone = lit(pen, "days", 8);
    t(at.length === 1000 && at.every((i) => pen.f[i * F + 1] <= box.y + box.h + 0.5 && pen.f[i * F + 1] >= box.y - 1), `${size}: a thousand lights stand between the axis and the top`);
    t(seat.size > 940, `${size}: one light a day in its column`);
    const early = own.draw("tail", box, 2900);
    const base = box.y + box.h, size2 = box.phone ? 0.5 : 0.25, bell = early.groups.get("bell").at, most = Math.min(...bell.map((i) => early.f[i * F + 1])), dots = early.groups.get("days").at.map((i) => base - early.f[i * F + 1]), step = Math.min(...dots);
    t(Math.abs((base - most) / step / (1000 * size2 / Math.sqrt(2 * Math.PI)) - 1) < 0.02, `${size}: before the axis turns the normal curve stands on the scale of the days`);
    t(tone.length === 1000, "every day has its colour");
  }

  for (const [level, z, crossed, lo, hi] of w.lines) {
    const s = own.at("line", undefined, { level }), l = own.text("line", undefined, { level });
    t(near(s.z, z, 1e-8), `the quantile of ${level} is scipy's`);
    t(s.out.length === crossed && l.figure === (crossed === 1 ? "1 day" : `${crossed} days`), `at ${level} the reference counts ${crossed} crossings, the film ${s.out.length}`);
    t(s.luck[0] === lo && s.luck[1] === hi && l.note.startsWith(`95% of the time luck alone gives ${lo} to ${hi}.`), `luck at ${level} is the binomial range ${lo} to ${hi}, the film says ${s.luck}`);
  }
  t(own.text("line").kind === "Below the 1% line" && w.lines.some(([level, , crossed]) => near(level, 0.01) && own.text("line").figure === `${crossed} days`), "the line rests at one in a hundred");
  {
    const box = SIZES.desk, pen = own.draw("line", box), tone = lit(pen, "days", 8), amber = tone.filter((v) => v === tone[own.at("line").out[0]]).length;
    t(amber === own.at("line").out.length && pen.groups.get("tally").at.length === amber, "the crossing days are the ones in amber, each once in the tally");
  }

  grips(t, own, "company", [0, 0.25, 0.6, 1], { error: 1e-6 });
  grips(t, own, "band", [-0.06, -0.02, 0.01, 0.05], { error: 1e-6 });
  grips(t, own, "tail", [1, 2.5, 4, 6]);
  grips(t, own, "line", [0.001, 0.01, 0.05, 0.1], { error: 1e-6 });
  kin(t, own);
  labels(t, own);
  speaks(t, own);
  for (const line of lint(own)) t(false, line);
}

prove(FILM, judge, [
  ["a log return printed as a loss", "const simple = (log) => Math.exp(log) - 1;", "const simple = (log) => log;"],
  ["a band that has seen its own day", "s[t + 1] = Math.sqrt(v);\n    }\n    return s;", "s[t] = Math.sqrt(v);\n    }\n    s[DAYS] = Math.sqrt(v);\n    return s;"],
  ["news and memory exchanged", "v = OMEGA + ALPHA * r * r + BETA * v;", "v = OMEGA + BETA * r * r + ALPHA * v;"],
  ["a band at the average deviation", "let v = w.start;\n    s[0]", "let v = CALM * CALM;\n    s[0]"],
  ["one tail counted, two said", "const twoTails = (k) => 2 * (1 - math.cdf(k));", "const twoTails = (k) => 1 - math.cdf(k);"],
  ["only the bad side counted", "if (Math.abs(r[t] - p.m) > k * p.sd) n++;", "if (p.m - r[t] > k * p.sd) n++;"],
  ["calendar days for trading days", "years = 1 / s.share / YEAR;", "years = 1 / s.share / 365;"],
  ["company within three days", "NEAR = 2, WIDE = 2", "NEAR = 3, WIDE = 2"],
  ["pairs counted for days", "if (near) count++;", "count += near;"],
  ["a shuffle that is no shuffle", "(k, t) => (1 - u) * t + u * k", "(k, t) => (1 - 0.6 * u) * t + 0.6 * u * k"],
  ["a quantile of both sides", "if (1 - math.cdf(c) > p) a = c;", "if (2 * (1 - math.cdf(c)) > p) a = c;"],
  ["luck of one side", "if (sum >= 0.975 || k >= n) return [lo, k];", "if (sum >= 0.95 || k >= n) return [lo, k];"],
  ["a line at the average deviation", "if (r[t] < -z * s[t]) out.push(t);", "if (r[t] < -z * CALM) out.push(t);"],
  ["the last day for the worst", "w.worst = w.low[DAYS - 1];", "w.worst = DAYS - 1;"],
  ["the worst day of all from the start", "s.pit = s.low[s.head];", "s.pit = s.worst;"],
  ["two days on one seat", "[b.x + (i % cols + 0.5) * cw, b.y + (Math.floor(i / cols) + 0.5) * ch]", "[b.x + (i % cols + 0.5) * cw, b.y + (Math.floor(i / cols / 2) + 0.5) * ch]"],
  ["a normal curve on another scale", "const d = E * (i / 90 - 1), c = DAYS * size * math.pdf(d);", "const d = E * (i / 90 - 1), c = 1.2 * DAYS * size * math.pdf(d);"],
  ["calm days as low as wild ones", "high[j] * s.calm / sd), core", "high[j]), core"],
  ["a crest that keeps its height in the storm", "bell(z) * s.calm / sig[t]), edge", "bell(z)), edge"],
  ["normal curves for shocks that are not", "const bell = (z) => (1 + z * z / (NU - 2)) ** (-(NU + 1) / 2)", "const bell = (z) => Math.exp(-0.5 * z * z)"],
  ["a first day named at the foot of the page", "mix(b.foot, at(b.x, 0)[1] + 8 + 0.02 * b.h, s.lift), \"day \"", "b.foot, \"day \""],
  ["a finger that pulls the day by half", "/ (du * du + dy * dy) * top;", "/ (du * du + dy * dy) * top / 2;"],
  ["a band drawn lower than it is wide", "p.as(\"low\", { from: null }).path(edge(-1, s.sig), line);", "p.as(\"low\", { from: null }).path(edge(-0.9, s.sig), line);"],
  ["a finger that reads the level from the wrong day", "return 1 - math.cdf(Math.max(0, (y - zero) / u / s.sigma[DAYS - 1])); },", "return 1 - math.cdf(Math.max(0, (y - zero) / u / s.sigma[0])); },"],
  ["two words on one spot", "p.label(\"worst\", X(w) + 13 * p.z, y, per(simple(s.end)), { mid: true,", "p.label(\"worst\", X(w), y + 9, per(simple(s.end)), { align: \"c\","],
  ["a sample chosen by hand", "SEED = \"financial-7\"", "SEED = \"financial-1\""],
  ["a sentence of fifteen words", "\" knows only the days before it.\",", "\" was made from nothing at all but the days that came before it.\","],
], "every figure of the financial film is the one numpy, scipy and an independent count give for the days on the screen");
