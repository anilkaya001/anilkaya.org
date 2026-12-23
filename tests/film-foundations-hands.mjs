import { bootFilm, digest, near } from "./lib/film-boot.mjs";
import { answer, kin, prove, speaks } from "./lib/film-proof.mjs";
import { apart, BOXES, clear, fixture, held, marks, rules, steady } from "./lib/hands-proof.mjs";

const FILM = "foundations-hands", GENERATOR = "gen-hands-a-fixtures.py";
answer({ "--dump": () => ({ luck: [...bootFilm(FILM).film.data.luck] }) });
const want = fixture(FILM, GENERATOR), sum = (list) => list.reduce((a, b) => a + b, 0);

function testing(own, t) {
  const { fixed, pct } = own.light, P = own.film.pure, d = own.film.data, factor = (v) => fixed(v, v < 9.95 ? 1 : 0);
  t(digest(d.luck, 7) === want.luck && want.gap < 1e-9 && d.luck.length === 1000, "the thousand lucks are scipy's quantiles of the normal law");
  t(near(P.GATE, want.gate, 1e-12), "the gate is scipy's 97.5% point");
  const tenth = (v) => (v ? Math.max(0.1, Math.round(v * 10) / 10) : 0), law = new Map(want.lesson.map(([v, ...rest]) => [fixed(v, 2), rest]));
  want.lesson.forEach(([truth], i) => {
    const l = own.text("testing", undefined, { truth }), s = l.s, told = tenth(truth), [power, size, sign] = law.get(fixed(told, 2)), [, pass, wrong, mean] = want.studies[i], pen = own.draw("testing", BOXES.page, undefined, { truth }), tag = (id) => pen.tags.find((q) => q.id === id), many = size / told;
    t(near(s.pass, power, 1e-12) && near(s.size, size, 1e-12) && near(s.wrong, sign, 1e-9), `at a truth of ${truth} the figures are the lesson's own formula at ${told}: ${power}, ${size}, ${sign}`);
    t(Math.abs(pass / 1000 - want.lesson[i][1]) < 1.6e-3 && Math.abs(mean / want.lesson[i][2] - 1) < 0.004 && Math.abs(wrong / pass - want.lesson[i][3]) < 0.012, `and the thousand lights of ${truth} tell the same: ${pass}, ${mean}, ${wrong}`);
    t(tag("truth").text === `the truth ${fixed(told, 1)}` && tag("printed").text === `what is printed ${fixed(size, 1)}` && own.pic("testing").touch.text(s) === `truth ${fixed(told, 1)} standard errors, printed ${fixed(size, 1)}, ${pct(power)} pass`, `at ${truth} every word is said of the truth that is named, ${told}`);
    t(l.say.includes(` ${pct(power)} of studies pass`) || l.say.startsWith(`${pct(power)} of studies pass`), `the sentence at ${truth} names the share that passes: ${l.say}`);
    if (told) t(l.figure === factor(many) + "\u00d7" && (many < 1.05 ? size > told && /report almost the truth\.$/.test(l.say) : l.say.endsWith(`${factor(many)} times the truth.`)), `and the factor by which they exceed it: ${l.figure}, ${l.say}`);
    else t(l.figure === "\u2014" && /^Nothing is there to exaggerate\./.test(l.say) && /all of them false\.$/.test(l.say), "with no effect at all there is no factor, and the sentence says why");
    t(/^Only /.test(l.say) === (told > 0 && power < 0.5), `"only" is said of fewer than half (${truth})`);
  });
  for (const truth of [0.01, 0.025, 0.04]) { const l = own.text("testing", undefined, { truth }), first = own.text("testing", undefined, { truth: 0.1 }); t(l.figure === first.figure && l.say === first.say, `a truth of ${truth} is small and not nothing: ${l.figure}, ${l.say}`); }
  t(own.at("testing").truth === 1 && own.text("testing").figure === "2.5\u00d7" && own.text("testing").say === "Only 17% of studies pass, and on average they report 2.5 times the truth.", "at rest the picture prints the lesson's figures");
  for (const [size, box] of Object.entries(BOXES)) for (const truth of [0, 0.3, 1, 2.8, 4]) {
    const m = marks(own, "testing", box, { truth }), where = `${size}, truth ${truth}`, [, pass, wrong] = want.studies.find(([v]) => v === truth), mean = want.lesson.find(([v]) => v === truth)[2], [low, high] = m.of("gate"), unit = (high.x0 - low.x0) / 2 / want.gate, X = (v) => (low.x0 + high.x0) / 2 + v * unit, dots = m.of("studies"), base = m.one("axis").y0 - 1;
    t(dots.length === 1000 && dots.every((q, i) => Math.abs(q.x0 - X(truth + d.luck[i])) < 0.05), `${where}: every study stands at its own estimate`);
    t(dots.every((q) => { const off = Math.abs(q.x0 - X(0)) - want.gate * unit; return Math.abs(off) < 0.05 || q.core > 1.2 === off > 0; }) && dots.filter((q) => q.core > 1.2).length === pass, `${where}: the lit ones are those outside the gate, ${pass}`);
    t(dots.filter((q) => q.tone === "amber").length === (truth ? wrong : pass), `${where}: ${truth ? wrong : pass} are false: the wrong side of nothing, or anywhere when nothing is there`);
    const miss = m.one("miss"), wide = Math.min(box.h * 0.84, box.w * 0.7), pitch = Math.min(...dots.map((q) => base - q.y0)) * 2;
    t(Math.abs(miss.x0 - X(truth)) < 0.05 && Math.abs(miss.x1 - X(mean)) < 0.05 && miss.tone === "amber", `${where}: the amber reaches from the truth to the average that is printed`);
    t(dots.every((q, i) => base - q.y0 < wide * Math.exp(-0.5 * Math.max(0, Math.abs(d.luck[i]) - pitch / unit) ** 2) + 1.1 * pitch) && Math.max(...dots.map((q) => base - q.y0)) > wide - 2 * pitch, `${where}: the hill has the shape of the normal law`);
    const rows = new Map();
    dots.forEach((q) => { const r = Math.round((base - q.y0) / pitch - 0.5); rows.set(r, [...(rows.get(r) || []), q.x0]); });
    t([...rows.values()].every((xs) => xs.every((x, i) => !i || x - xs[i - 1] > 2 * dots[0].w + 0.02 * pitch)), `${where}: no study covers another, the closest are ${(Math.min(...[...rows.values()].flatMap((xs) => xs.slice(1).map((x, i) => x - xs[i]))) / pitch).toFixed(3)} rows apart`);
    t(Math.abs(m.me.x0 - X(truth)) < 0.02 && m.me.y0 < Math.min(...dots.map((q) => q.y0)) - pitch * 0.4 && m.me.y0 >= box.y, `${where}: the light rides over the truth, above the last study`);
    t(["g" + want.gate, "zero"].every((id) => m.tag(id)) && Math.abs(m.tag("zero").x - X(0)) < 0.02, `${where}: the ticks stand under what they name`);
  }
  const hand = own.pic("testing").touch, box = BOXES.screen, s1 = own.at("testing"), at1 = hand.at(s1, box)[0], unit = hand.at(own.at("testing", undefined, { truth: 2 }), box)[0] - at1, to = (v) => hand.of(at1 + (v - 1) * unit, 0, s1, box);
  for (let v = 0; v <= 4.0001; v += 0.01) { const back = to(v), k = Math.round(v * 10) / 10; t(Math.abs(v - k) < 0.0299 ? Math.abs(back - k) < 1e-9 : Math.abs(back - v) < 0.031, `the finger at ${v.toFixed(2)} holds the tenth it stands on, and never strays from it: ${back}`); }
}

function influence(own, t) {
  const { fixed, pct, signed } = own.light, P = own.film.pure, d = own.film.data, w = want.insurance, visits = (v) => fixed(Math.abs(v), 2);
  t(JSON.stringify(P.FREE) === JSON.stringify(w.free) && JSON.stringify(P.PAID.concat(Array(78 - P.PAID.length).fill(0))) === JSON.stringify(w.paid), "the visits are counted as numpy counts them in the file");
  t(d.all === w.years && sum(w.free) + sum(w.paid) === w.years && w.all_free && w.first_paying > P.MOST, "20,190 years, and the 800 that pull hardest all had free care");
  for (const [k, gain, se, last] of w.rows) {
    const l = own.text("influence", undefined, { out: k }), s = l.s, share = !k ? "0%" : 1000 * k / w.years < 0.5 ? "<0.1%" : pct(k / w.years, 1);
    t(near(d.left[k], gain, 1e-9), `with ${k} years left out the effect is ${gain}`);
    t(!k || (d.top[k - 1] === last && l.note.includes(`at least ${last} visits`)), `the last one left out had ${last} visits`);
    t(l.figure === share && s.n === k && own.pic("influence").touch.text(s) === `${k} ${k === 1 ? "year" : "years"} left out, ${share} of all, effect ${signed(gain, 2)} visits`, `the figure is their share of all 20,190, ${share}`);
    t(k ? l.say.startsWith(k === 1 ? "Leave out the busiest free-care year, and" : `Leave out the ${k} busiest free-care years, and`) : l.say === `With every one of the 20,190 years in, free care adds ${visits(gain)} visits.`, `the sentence says how many are out and which: ${l.say}`);
    if (k) t(l.say.endsWith(visits(gain) === "0.00" ? "and the effect is gone." : Math.abs(gain) < 1.96 * se ? "and luck could explain the rest." : gain > 0 ? `and the effect is still ${visits(gain)} visits.` : "and free care seems to cut visits."), `and what is left without them, by the same measure on both sides of nothing: ${l.say}`);
  }
  t(P.GONE === w.gone && P.DULL === w.dull && P.TURNED === w.turned && w.stays_dull && w.stays_gone && w.stays_turned && own.at("influence").n === w.gone, "at rest the picture stands where the effect is gone; luck is named where the lesson's error, counted by family, covers what is left");
  t(own.text("influence").figure === "2.7%" && own.text("influence").say === "Leave out the 552 busiest free-care years, and the effect is gone.", "and prints the lesson's figures at rest");
  for (const [size, box] of Object.entries(BOXES)) for (const out of [0, 100, 300, 552, 800]) {
    const m = marks(own, "influence", box, { out }), where = `${size}, ${out} out`, all = m.of("all"), lens = m.of("lens"), cut = m.of("cut"), zero = m.one("zero"), curve = m.of("gain"), bars = m.of("visits"), step = all[1].x0 - all[0].x0, gone = all.filter((q) => q.tone === "amber").length;
    t(Math.abs(gone * step - out / w.years * box.w) <= step + 0.01 && (out > 0) === (gone > 0), `${where}: the bite is drawn to scale, ${gone} strokes of ${all.length}`);
    t(Math.abs(lens[0].x0 - box.x - P.MOST / w.years * box.w) < 0.05 && Math.abs(lens[0].x1 - box.x - box.w) < 0.05 && Math.abs(cut[0].x0 - box.x - out / w.years * box.w) < 0.05 && Math.abs(cut[1].x0 - box.x - out / P.MOST * box.w) < 0.05, `${where}: and the lens opens it`);
    const one = (zero.y0 - curve[0].y0) / d.left[0];
    t(one > box.h * 0.25 && curve.every((q) => { const k = (q.x1 - box.x) / box.w * P.MOST; return Math.abs((zero.y0 - q.y1) / one - d.left[Math.round(k)]) < 0.012; }), `${where}: the curve is what is left of the effect`);
    t(Math.abs((zero.y0 - m.me.y0) / one - d.left[out]) < 1e-3 && Math.abs(m.me.x0 - cut[1].x0) < 0.02, `${where}: the light stands on it, at the cut`);
    const foot = bars[0].y0, tall = (bars[0].y0 - bars[0].y1) / 77;
    t(bars.every((q, i) => { const place = i / (bars.length - 1) * P.MOST, k = Math.min(P.MOST - 1, Math.round(place)); return Math.abs(q.x0 - box.x - place / P.MOST * box.w) < 0.02 && Math.abs((foot - q.y1) / tall - d.top[k]) < 0.05 && (q.tone === "amber") === (place < out); }), `${where}: every bar is one year's visits, amber when it is out`);
    t(Math.min(...bars.map((q) => q.y1)) > zero.y0 + 4, `${where}: the visits stand under the line of no effect, never through it`);
    const start = m.tag("start"), seen = start.o.k > 0.15, tight = box.w < 300;
    t(start.text === `${signed(d.left[0], 2)} ${tight ? "with all years" : "with every year in"}` && Math.abs(start.y - curve[0].y0) < 0.05 && (out < 552 || seen), `${where}: the effect that is at stake is written where the curve begins, once the light has left it`);
    t(m.tag("gain").text === `${signed(d.left[out], 2)} visits` && m.tag("k0").text === "0 left out" && m.tag("k1").text === "800" && m.tag("most").text === (tight ? "77 visits" : "77 visits in a year") && m.tag("zero").text === "no effect", `${where}: what is counted, and in what, stands in the picture itself`);
  }
}

function judge(own, t) {
  testing(own, t);
  influence(own, t);
  const truths = Array.from({ length: 41 }, (_, i) => i / 10), outs = [0, ...Array.from({ length: 20 }, (_, i) => 20 + i * 38), 552, 800];
  held(t, own, "testing", truths);
  held(t, own, "influence", outs);
  apart(t, own, "testing", truths);
  apart(t, own, "influence", outs);
  clear(t, own, "testing", truths, ["truth", "printed", "wrong", "gate"], ["gate"], 0.2);
  clear(t, own, "influence", outs, ["most", "zero", "all", "gain", "start"], ["gain", "zero", "cut"], 0.2);
  steady(t, own, "testing", truths);
  steady(t, own, "influence", [...outs, 1, 2, 10]);
  speaks(t, own);
  kin(t, own);
  for (const line of rules(own)) t(false, line);
}

prove(FILM, judge, [
  ["a gate for ten per cent", "GATE = 1.959963984540054", "GATE = 1.6448536269514722"],
  ["wrong signs averaged with their sign", "math.pdf(GATE - truth) + math.pdf(GATE + truth)) / pass", "math.pdf(GATE - truth) - math.pdf(GATE + truth)) / pass"],
  ["studies that fail counted in the average", "math.pdf(GATE + truth)) / pass };", "math.pdf(GATE + truth)) };"],
  ["a gate with one side", "down = math.tail(GATE + truth), pass", "down = 0, pass"],
  ["figures counted on the thousand lights", "const up = math.tail(GATE - truth), down = math.tail(GATE + truth)", "const up = Math.round(1000 * math.tail(GATE - truth)) / 1000, down = math.tail(GATE + truth)"],
  ["words between two tenths", "Math.max(0.1, Math.round(s.truth * 10) / 10)", "s.truth"],
  ["a small truth called nothing", "Math.max(0.1, Math.round(s.truth * 10) / 10)", "Math.round(s.truth * 10) / 10"],
  ["lights that stay white where all are false", "on && (none || e < 0)", "on && e < 0 && !none"],
  ["luck drawn a little too wide", "z[i] = v;", "z[i] = v * 1.05;"],
  ["an amber that ends at the gate", "end = X(mix(s.truth, printed(s.truth).size, s.tell))", "end = X(GATE)"],
  ["the truth itself, when it is only nearly so", "s.times < 1.05 ? \"almost\"", "s.times < 1.05 ? \"exactly\""],
  ["the wrong sign not told apart", "on && (none || e < 0) ? TONE.amber : TONE.white", "TONE.white"],
  ["a factor for an effect that is not there", "s.times = s.told ? s.size / s.told : null;", "s.times = s.size / Math.max(s.told, 0.05);"],
  ["a hill of another height", "pitch = Math.sqrt(high * unit * Math.sqrt(2 * Math.PI) / N)", "pitch = Math.sqrt(high * unit * 2 / N)"],
  ["a truth that sticks to every fifth", "const v = 10 * hill(s, box).V(x), k = Math.round(v)", "const v = 10 * hill(s, box).V(x), k = 2 * Math.round(v / 2)"],
  ["a gate that runs into the words", "crest + Math.max(pitch * 1.4, 12 * p.z)", "crest - pitch"],
  ["words under the ring of the light", "const gap = 26 * p.z;", "const gap = 12 * p.z;"],
  ["a tick beside its gate", "p.label(\"zero\", X(0), box.foot", "p.label(\"zero\", X(0.4), box.foot"],
  ["years left out that had few visits", "for (let v = FREE.length - 1; top.length < MOST; v--)", "for (let v = 0; top.length < MOST; v++)"],
  ["the paying side shrunk as well", "- s0 / n0);", "- s0 / (n0 - k));"],
  ["a mean over the years that are gone", "s / (n1 - k)", "s / n1"],
  ["one year forgotten", "s -= top[k++]", "s -= top[k++ + 1]"],
  ["luck named with errors that ignore the families", "DULL = 389", "DULL = 466"],
  ["a turn that luck could still explain", "TURNED = 727", "TURNED = 557"],
  ["a share of the free-care years alone", "pct(s.n / s.all, s.n ? 1 : 0)", "pct(s.n / 6822, s.n ? 1 : 0)"],
  ["a few years called none", "s.n && s.n / s.all < 0.0005 ? \"<0.1%\" : ", ""],
  ["years left out, and not said which", "\" busiest free-care years\"", "\" chosen years\""],
  ["a sentence of one line at the end of the way", "`With every one of the ${fixed(s.all)} years in, free care adds ${v} visits.`", "`With every year in, free care adds ${v} visits.`"],
  ["the effect at stake left unsaid", "p.label(\"start\", first, G(s.left[0]), whole", "p.label(\"start\", first, G(s.left[0]), \"with every year in\""],
  ["words that stay in the way of the cut", "k: s.grow * clamp((cut - first - whole.length * (box.phone ? 5.7 : box.W > 1000 ? 8 : 6.4) - lean) / 12, 0, 1)", "k: s.grow"],
  ["an effect written under its own light on a small phone", " || cut + 25 * p.z + visits.length * 7.6 > box.W - 8", ""],
  ["an effect below nothing, written across the line", "far = cut > box.x + box.w * 0.695 || cut", "far = cut"],
  ["an effect struck out by the line of no effect", "far ? Math.max(G(s.gain), c.zero) + 3 * p.z", "far ? G(s.gain) + 3 * p.z"],
  ["two names on one another where a phone lies down", "c.zero + (over ? -1 : 5), \"no effect\", { quiet: true, up: over }", "c.zero + 5, \"no effect\", { quiet: true }"],
  ["a count that nobody names", "\"0 left out\"", "\"0\""],
  ["a bite ten times too wide", "S: (k, all) => box.x + k / all * box.w", "S: (k, all) => box.x + 10 * k / all * box.w"],
  ["a curve on another scale than its light", "G: (v) => zero - v * one", "G: (v) => zero - v * one * (v > 0.5 ? 1.05 : 1)"],
  ["bars as tall as the root of their visits", "V: (v) => base - v / 77 * 0.27 * h", "V: (v) => base - Math.sqrt(v / 77) * 0.27 * h"],
  ["a rest at a round number", "out: [[1800, 0], [5200, GONE]]", "out: [[1800, 0], [5200, 500]]"],
  ["the gate's name beside the truth's", "crest + 24 * p.z, \"the gate\"", "crest - 6, \"the gate\""],
  ["no word for the line of no effect", "p.label(\"zero\", box.x, c.zero + (over ? -1 : 5)", "p.label(\"zero\", box.x + box.w * 0.6, c.zero - 9"],
], "shares, factors, signs and what is left of the effect are those of scipy and numpy, and every dot, bar and line is measured in fourteen rooms");
