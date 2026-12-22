import { bootFilm, digest, near } from "./lib/film-boot.mjs";
import { answer, kin, prove, speaks } from "./lib/film-proof.mjs";
import { apart, BOXES, clear, fixture, held, marks, rules } from "./lib/hands-proof.mjs";

const FILM = "foundations-hands", GENERATOR = "gen-hands-a-fixtures.py";
answer({ "--dump": () => ({ luck: [...bootFilm(FILM).film.data.luck] }) });
const want = fixture(FILM, GENERATOR), sum = (list) => list.reduce((a, b) => a + b, 0);

function testing(own, t) {
  const { fixed, pct } = own.light, P = own.film.pure, d = own.film.data, factor = (v) => fixed(v, v < 9.95 ? 1 : 0);
  t(digest(d.luck, 7) === want.luck && want.gap < 1e-9 && d.luck.length === 1000, "the thousand lucks are scipy's quantiles of the normal law");
  t(near(P.GATE, want.gate, 1e-12), "the gate is scipy's 97.5% point");
  want.studies.forEach(([truth, pass, wrong, size], i) => {
    const l = own.text("testing", undefined, { truth }), s = l.s, [, power, exact, sign] = want.lesson[i];
    t(s.pass === pass && s.wrong === wrong && near(s.size, size, 1e-10), `at a truth of ${truth}, ${pass} pass, ${wrong} with the wrong sign, ${size} on average`);
    t(Math.abs(pass / 1000 - power) < 1.6e-3 && Math.abs(size / exact - 1) < 0.004 && Math.abs(wrong / pass - sign) < 0.012, `at ${truth} the thousand tell the lesson's closed form: ${power}, ${exact}, ${sign}`);
    t(l.say.includes(pct(pass / 1000)), `the sentence at ${truth} names the share that passes`);
    if (truth) t(l.figure === factor(size / truth) + "\u00d7" && (size / truth < 1.05 ? size > truth && /report almost the truth\.$/.test(l.say) : l.say.endsWith(`${factor(size / truth)} times the truth.`)), `and the factor by which they exceed it: ${l.figure}, ${l.say}`);
    else t(l.figure === "\u2014" && /no factor/.test(l.say) && /are false/.test(l.say), "with no effect at all there is no factor, and the sentence says why");
    t(/^Only /.test(l.say) === (truth > 0 && pass < 500), `"only" is said of fewer than half (${truth})`);
  });
  t(own.at("testing").truth === 1 && own.text("testing").figure === "2.5\u00d7" && own.text("testing").say === "Only 17% of studies pass, and on average they report 2.5 times the truth.", "at rest the picture prints the lesson's figures");
  for (const [size, box] of Object.entries(BOXES)) for (const truth of [0, 0.3, 1, 2.8, 4]) {
    const m = marks(own, "testing", box, { truth }), where = `${size}, truth ${truth}`, s = own.at("testing", undefined, { truth }), [low, high] = m.of("gate"), unit = (high.x0 - low.x0) / 2 / want.gate, X = (v) => (low.x0 + high.x0) / 2 + v * unit, dots = m.of("studies"), base = m.one("axis").y0 - 1;
    t(dots.length === 1000 && dots.every((q, i) => Math.abs(q.x0 - X(truth + d.luck[i])) < 0.05), `${where}: every study stands at its own estimate`);
    t(dots.every((q) => { const off = Math.abs(q.x0 - X(0)) - want.gate * unit; return Math.abs(off) < 0.05 || q.core > 1.2 === off > 0; }) && dots.filter((q) => q.core > 1.2).length === s.pass, `${where}: the lit ones are those outside the gate, ${s.pass}`);
    t(dots.filter((q) => q.tone === "amber").length === (truth ? s.wrong : 0), `${where}: ${s.wrong} stand on the wrong side of nothing`);
    const miss = m.one("miss"), wide = Math.min(box.h * 0.84, box.w * 0.54), pitch = Math.min(...dots.map((q) => base - q.y0)) * 2;
    t(Math.abs(miss.x0 - X(truth)) < 0.05 && Math.abs(miss.x1 - X(s.size)) < 0.05 && miss.tone === "amber", `${where}: the amber reaches from the truth to the average that is printed`);
    t(dots.every((q, i) => base - q.y0 < wide * Math.exp(-0.5 * Math.max(0, Math.abs(d.luck[i]) - pitch / unit) ** 2) + 1.1 * pitch) && Math.max(...dots.map((q) => base - q.y0)) > wide - 2 * pitch, `${where}: the hill has the shape of the normal law`);
    const rows = new Map();
    dots.forEach((q) => { const r = Math.round((base - q.y0) / pitch - 0.5); rows.set(r, [...(rows.get(r) || []), q.x0]); });
    t([...rows.values()].every((xs) => xs.every((x, i) => !i || x - xs[i - 1] > 2 * dots[0].w + 0.02 * pitch)), `${where}: no study covers another, the closest are ${(Math.min(...[...rows.values()].flatMap((xs) => xs.slice(1).map((x, i) => x - xs[i]))) / pitch).toFixed(3)} rows apart`);
    t(Math.abs(m.me.x0 - X(truth)) < 0.02 && m.me.y0 < Math.min(...dots.map((q) => q.y0)) - pitch * 0.4 && m.me.y0 >= box.y, `${where}: the light rides over the truth, above the last study`);
    t(["g" + want.gate, "zero"].every((id) => m.tag(id)) && Math.abs(m.tag("zero").x - X(0)) < 0.02, `${where}: the ticks stand under what they name`);
  }
  const near0 = own.pic("testing").touch, box = BOXES.page, s1 = own.at("testing"), at1 = near0.at(s1, box)[0], unit = (near0.at(own.at("testing", undefined, { truth: 2 }), box)[0] - at1);
  t(near0.of(at1 + 0.015 * unit, 0, s1, box) === 1 && near0.of(at1 - 1.03 * unit, 0, s1, box) === 0 && near0.of(at1 + 0.2 * unit, 0, s1, box) > 1.19, "the finger is helped onto one and onto nothing, and is free between them");
}

function influence(own, t) {
  const { fixed, signed } = own.light, P = own.film.pure, d = own.film.data, w = want.insurance, visits = (v) => fixed(Math.abs(v), 2);
  t(JSON.stringify(P.FREE) === JSON.stringify(w.free) && JSON.stringify(P.PAID.concat(Array(78 - P.PAID.length).fill(0))) === JSON.stringify(w.paid), "the visits are counted as numpy counts them in the file");
  t(d.all === w.years && sum(w.free) + sum(w.paid) === w.years && w.all_free && w.first_paying > P.MOST, "20,190 years, and the 800 that pull hardest all had free care");
  for (const [k, gain, se, last] of w.rows) {
    const l = own.text("influence", undefined, { out: k }), s = l.s, luck = gain < 1.96 * se && gain > 0;
    t(near(d.left[k], gain, 1e-9), `with ${k} years left out the effect is ${gain}`);
    t(!k || (d.top[k - 1] === last && l.note.includes(`at least ${last} visits`)), `the last one left out had ${last} visits`);
    t(l.figure === `${fixed(k)} of ${fixed(w.years)}` && s.n === k && /this one year/.test(l.say) === (k === 1) && own.pic("influence").touch.text(s).startsWith(k === 1 ? "1 year left" : `${k} years left`), `the figure counts them (${k})`);
    if (visits(gain) === "0.00") t(l.say.endsWith("free care adds nothing."), `nothing is left at ${k}`);
    else if (gain < 0) t(l.say.includes(`takes ${visits(gain)} visits away`), `the sign has turned at ${k}`);
    else t(luck ? /luck could explain the rest\.$/.test(l.say) : l.say.includes(`adds ${visits(gain)} visits.`), `the sentence at ${k}: ${l.say}`);
  }
  t(P.GONE === w.gone && P.DULL === w.dull && w.stays_dull && w.stays_gone && own.at("influence").n === w.gone, "at rest the picture stands where the effect is gone; luck is named where the lesson's error, counted by family, begins to cover it");
  t(own.text("influence").figure === "552 of 20,190" && /with every year in, free care adds 1\.05 visits/i.test(own.text("influence", undefined, { out: 0 }).say), "and prints the lesson's figures at both ends");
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
  }
}

function judge(own, t) {
  testing(own, t);
  influence(own, t);
  const truths = [0, ...Array.from({ length: 19 }, (_, i) => 0.13 + i * 0.2), 1, 4], outs = [0, ...Array.from({ length: 20 }, (_, i) => 20 + i * 38), 552, 800];
  held(t, own, "testing", truths);
  held(t, own, "influence", outs);
  apart(t, own, "testing", truths);
  apart(t, own, "influence", outs);
  clear(t, own, "testing", truths, ["truth", "printed", "wrong", "gate"], ["gate"], 0.2);
  clear(t, own, "influence", outs, ["most", "zero", "all", "gain"], ["gain", "zero", "cut"], 0.2);
  speaks(t, own);
  kin(t, own);
  for (const line of rules(own)) t(false, line);
}

prove(FILM, judge, [
  ["a gate for ten per cent", "GATE = 1.959963984540054", "GATE = 1.6448536269514722"],
  ["wrong signs averaged with their sign", "sum += Math.abs(e);", "sum += e;"],
  ["studies that fail counted in the average", "return { pass, wrong, size: sum / pass };", "return { pass, wrong, size: sum / N };"],
  ["a gate with one side", "if (Math.abs(e) < GATE) continue;", "if (e < GATE) continue;"],
  ["luck drawn a little too wide", "z[i] = v;", "z[i] = v * 1.05;"],
  ["an amber that ends at the gate", "end = X(mix(s.truth, s.size, s.tell))", "end = X(GATE)"],
  ["the truth itself, when it is only nearly so", "s.times < 1.05 ? \"almost\"", "s.times < 1.05 ? \"exactly\""],
  ["the wrong sign not told apart", "on && e < 0 && s.truth >= 0.005 ? TONE.amber : TONE.white", "TONE.white"],
  ["a factor for an effect that is not there", "s.times = s.truth < 0.005 ? null : s.size / s.truth;", "s.times = s.size / Math.max(s.truth, 0.05);"],
  ["a hill of another height", "pitch = Math.sqrt(high * unit * Math.sqrt(2 * Math.PI) / N)", "pitch = Math.sqrt(high * unit * 2 / N)"],
  ["a truth that sticks to every tenth", "Math.abs(v - 1) < 0.02 ? 1 : v", "Math.round(v * 5) / 5"],
  ["a gate that runs into the words", "crest + Math.max(pitch * 1.4, 12 * p.z)", "crest - pitch"],
  ["words under the ring of the light", "const gap = 26 * p.z;", "const gap = 12 * p.z;"],
  ["a tick beside its gate", "p.label(\"zero\", X(0), box.foot", "p.label(\"zero\", X(0.4), box.foot"],
  ["years left out that had few visits", "for (let v = FREE.length - 1; top.length < MOST; v--)", "for (let v = 0; top.length < MOST; v++)"],
  ["the paying side shrunk as well", "- s0 / n0);", "- s0 / (n0 - k));"],
  ["a mean over the years that are gone", "s / (n1 - k)", "s / n1"],
  ["one year forgotten", "s -= top[k++]", "s -= top[k++ + 1]"],
  ["luck named with errors that ignore the families", "DULL = 389", "DULL = 466"],
  ["a bite ten times too wide", "S: (k, all) => box.x + k / all * box.w", "S: (k, all) => box.x + 10 * k / all * box.w"],
  ["a curve on another scale than its light", "G: (v) => zero - v * one", "G: (v) => zero - v * one * (v > 0.5 ? 1.05 : 1)"],
  ["bars as tall as the root of their visits", "V: (v) => base - v / 77 * 0.27 * h", "V: (v) => base - Math.sqrt(v / 77) * 0.27 * h"],
  ["a rest at a round number", "out: [[1800, 0], [5200, GONE]]", "out: [[1800, 0], [5200, 500]]"],
  ["the gate's name beside the truth's", "crest + 24 * p.z, \"the gate\"", "crest - 6, \"the gate\""],
  ["no word for the line of no effect", "p.label(\"zero\", box.x, c.zero + 5", "p.label(\"zero\", box.x + box.w * 0.6, c.zero - 9"],
], "shares, factors, signs and what is left of the effect are those of scipy and numpy, and every dot, bar and line is measured in eleven rooms");
