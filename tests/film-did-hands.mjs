import { answer, speaks } from "./lib/film-proof.mjs";
import { bootFilm, digest, near } from "./lib/film-boot.mjs";
import { clear, grips, labels, marks, prints, prove, reference, ROOMS, story } from "./lib/hands-rooms.mjs";

const FILM = "did-hands";
answer({ "--dump": () => ({ studies: bootFilm(FILM).film.data.list.map((q) => Array.from(q.y)) }) });
const want = reference(FILM, "gen-hands-b-fixtures.py");
const zero = (v) => Math.abs(v) < 0.005, held = (key, v) => ({ [key]: v });

function judge(own, t, whole) {
  const w = want, d = own.film.data, TONE = own.light.TONE;
  t(d.cells.length === 27 && d.cells.every((c, i) => near(c.w, w.weights[i], 1e-9)), "every year of a state under the law has the weight that statsmodels leaves it");
  t(JSON.stringify(d.cells.filter((c) => c.w < 0).map((c) => [c.g, c.t])) === JSON.stringify(w.minus), "the same years count with a minus");
  for (const [g, est, average] of w.staggered) {
    const l = own.text("staggered", undefined, held("grows", g)), where = `growth ${g}`;
    t(near(l.s.est, est, 1e-9) && near(l.s.true, average, 1e-9), `${where}: the regression and the average gain are those of the panel`);
    t(prints(l.figure, est, 2), `${where}: ${l.figure} is printed, the regression gives ${est.toFixed(4)}`);
    t(g === 0 ? /never grow: only now is the regression right/.test(l.say) : zero(est) ? /finds nothing/.test(l.say) : est < 0 ? /reports a loss/.test(l.say) : l.say.includes(l.figure) && l.say.includes(own.light.signed(average, 2)), `${where}: "${l.say}" is true there`);
    t((l.s.est < 0) === (g > w.turn), `${where}: the sign turns at ${w.turn.toFixed(3)} a year`);
  }
  t(own.text("staggered").figure === "\u22120.42" && /Every light is a gain/.test(own.text("staggered").say), "at rest it prints the lesson's number");
  for (const [k, ...path] of w.modern) {
    const l = own.text("modern", undefined, held("late", k)), where = `second wave ${k}`;
    t(l.s.path.length === 27 && l.s.path.every((v, i) => near(v, path[i], 1e-8)), `${where}: every dot is the event study's coefficient`);
    t(prints(l.figure, path[0], 2), `${where}: ${l.figure} is printed ten years before, the regression gives ${path[0].toFixed(4)}`);
    t(zero(path[0]) ? /false past is gone/.test(l.say) : path[0] < 0 ? /turns down/.test(l.say) : /never was|before it move/.test(l.say), `${where}: "${l.say}" is true there`);
  }
  t(own.text("modern").figure === "+0.74", "at rest the first dot is the lesson's");
  t(digest(d.list.flatMap((q) => [...q.y])) === w.data && d.list.length === 240, "the studies on the screen are the ones the reference counted");
  for (const [gate, n, ...mean] of w.sensitivity) {
    const l = own.text("sensitivity", undefined, held("gate", gate)), where = `gate ${gate}`;
    t(l.s.pass.n === n && [...l.s.pass.mean].every((v, i) => near(v, mean[i], 1e-9)), `${where}: ${n} studies pass, with these averages`);
    t(prints(l.figure, mean[5], 2) && l.say.includes(Math.round(100 * n / 240) + "% of the studies "), `${where}: "${l.figure}" and "${l.say}" say so`);
    t(own.pic("sensitivity").touch.text(l.s).startsWith(Math.round(100 * n / 240) + "% pass"), `${where}: and the reader's own machine is told the same`);
  }
  { const [, n, ...mean] = w.sensitivity.at(-1), l = own.text("sensitivity"), half = 3 * Math.sqrt(w.law.share * (1 - w.law.share) / 240);
    t(l.figure === "+0.39" && l.say.includes("58%"), "at rest it prints the lesson's two numbers");
    t(Math.abs(n / 240 - w.law.share) < half && Math.abs(mean[5] - w.law.first) < 3 * w.law.spread / Math.sqrt(n), "the 240 studies are ordinary ones among 400,000"); }
  story(t, own, "staggered", [[/^Gains that never grow/, (s) => s.grows < 0.0005], [/the regression falls behind/, (s) => s.grows > 0 && s.est < s.true && s.est > -0.005], [/reports a loss/, (s) => s.est <= -0.005]]);
  story(t, own, "modern", [[/one path, and the years before the law are empty/, (s) => zero(s.lead) && s.path.slice(0, 9).every(zero)], [/a past that never was/, (s) => s.lead >= 0.005]]);
  { const first = (gate) => own.at("sensitivity", undefined, held("gate", gate)).first;
    story(t, own, "sensitivity", [[/^98% of the studies look clean/, (s) => near(s.gate, 2.2, 1e-9)], [/gets stricter, and the false effect grows/, (s) => s.gate < 2.2 && s.first >= first(2.2) - 0.005 && s.first <= first(own.film.pure.USUAL) + 0.005], [/^58% of the studies look clean/, (s) => s.gate <= own.film.pure.USUAL + 0.0021]]); }
  for (const [size, b] of Object.entries(ROOMS)) {
    for (const g of [0, 0.13, 0.3, 0.34]) {
      const [, est, average] = w.staggered[Math.round(g * 100)], pen = own.draw("staggered", b, undefined, held("grows", g)), base = marks(own, pen, "zero")[0].y0, lights = marks(own, pen, "obs"), unit = (base - lights[0].y0) / 0.3, where = `${size}, growth ${g}`;
      t(lights.length === 405 && lights.filter((m) => m.tone === TONE.amber).length === 15 * w.minus.length, `${where}: 405 lights, those that count with a minus marked`);
      t(lights.every((m, i) => Math.abs(base - m.y0 - unit * (0.3 + g * d.cells[Math.floor(i / 15)].age)) < 0.02), `${where}: every light stands at its gain`);
      t(Math.abs(base - marks(own, pen, "found")[0].y0 - unit * est) < 0.02 && Math.abs(base - marks(own, pen, "truth")[0].y0 - unit * average) < 0.02, `${where}: the regression's line and the average are drawn to the same scale`);
      t(marks(own, pen, "found")[0].tone === (zero(est) ? TONE.white : est < 0 ? TONE.down : TONE.up), `${where}: the line's tone is the sign it prints`);
    }
    for (const k of [0, 0.1, 0.3, 0.5]) {
      const path = w.modern[Math.round(k * 50)].slice(1), pen = own.draw("modern", b, undefined, held("late", k)), base = marks(own, pen, "truth")[0].y0, dots = marks(own, pen, "obs"), first = marks(own, pen, "first"), unit = (base - first.at(-1).y1) / (0.3 * 17), second = marks(own, pen, "second"), where = `${size}, second wave ${k}`;
      t(dots.length === 27 && dots.every((m, i) => Math.abs(base - m.y0 - unit * path[i]) < 0.02), `${where}: every dot stands at its coefficient`);
      t(Math.abs(base - second.at(-1).y1 - unit * k * 10) < 0.02 && Math.abs(second.at(-1).x1 - dots[19].x0) < 0.02, `${where}: the second wave ends after ten years at ten gains`);
    }
    for (const gate of [0.6, 1.1, 1.6, 2.3]) {
      const [, n, ...mean] = w.sensitivity.find((q) => near(q[0], gate)), pen = own.draw("sensitivity", b, undefined, held("gate", gate)), base = marks(own, pen, "zero")[0].y0, walls = marks(own, pen, "gate"), unit = (base - walls[0].y0) / gate, dots = marks(own, pen, "dots"), lines = marks(own, pen, "obs"), where = `${size}, gate ${gate}`;
      t(dots.length === 9 && dots.every((m, i) => Math.abs(base - m.y0 - unit * mean[i]) < 0.02) && Math.abs(walls[1].y0 - base - unit * gate) < 0.02, `${where}: gate and averages share one scale`);
      const bright = Math.max(...lines.map((m) => m.core));
      t(lines.length === 1920 && lines.filter((m) => m.core === bright).length === 8 * n, `${where}: ${n} studies are lit`);
    }
  }
  grips(t, own, "staggered", [0, 0.07, 0.13, 0.3, 0.34]);
  grips(t, own, "modern", [0, 0.1, 0.26, 0.3, 0.42, 0.5]);
  grips(t, own, "sensitivity", [0.6, 0.95, 1.1087, 1.7, 2.3]);
  clear(t, own, "modern", [0.1, 0.3, 0.5]);
  clear(t, own, "sensitivity", [0.6, 1.1, 2.3]);
  if (whole) { labels(t, own); speaks(t, own); }
}

prove(FILM, judge, [
  ["a regression that forgets the sizes of its weights", "c.w /= sum", "c.w = Math.abs(c.w) / sum"],
  ["an average over states and not over years of the law", "cells.reduce((a, c) => a + gain(c), 0) / cells.length", "cells.reduce((a, c) => a + gain(c), 0) / 30"],
  ["a second wave a year late", "LATE = 10", "LATE = 11"],
  ["gains that grow from the first year on", "FIRST + s.grows * c.age;", "FIRST + s.grows * (c.age + 1);"],
  ["a loss called a gain", "if (s.est < 0) return", "if (s.est < -0.2) return"],
  ["a sentence that changes with every frame of the story", "if (!s.held && s.est > -0.005) return", "if (s.held && s.est > 9) return"],
  ["lights that stay where they were", "const y = c.Y(s.gain(q)), against = q.w < 0, o =", "const y = c.Y(FIRST + 0.3 * q.age), against = q.w < 0, o ="],
  ["an event study without states that never pass the law", "sizes = [WAVE, WAVE, NEVER], ages", "sizes = [WAVE, WAVE, 1], ages"],
  ["coefficients shifted by a year", "b[i < FAR - 1 ? i : i - 1]", "b[Math.min(25, i)]"],
  ["the first wave's path given to both", "FIRST * v + s.late * s.event[1][i]", "FIRST * v + FIRST * s.event[1][i]"],
  ["the figure read nine years before", "s.lead = s.path[0]", "s.lead = s.path[1]"],
  ["a second wave drawn too short", "path(each(FAR + 10,", "path(each(FAR + 9,"],
  ["a gate that looks at the last year alone", "Math.max(...y.slice(0, BEFORE).map(Math.abs))", "Math.abs(y[BEFORE - 1])"],
  ["another draw of studies", "did-sensitivity-231", "did-sensitivity-232"],
  ["studies whose groups do not drift", "DRIFT * (i - BEFORE) + NOISE", "NOISE"],
  ["the average of all printed as that of the survivors", "s.first = s.pass.mean[BEFORE + 1]", "s.first = s.pass.mean[BEFORE + 2]"],
  ["a gate drawn at another height", "p.beam(x0, c.Y(q), x1, c.Y(q)", "p.beam(x0, c.Y(q * 0.9), x1, c.Y(q * 0.9)"],
  ["the axis run through the words beside the finger", "low ? mine : end - 18 * p.z", "low ? zero : end - 18 * p.z"],
  ["a number lost among the threads", "p.label(\"one\", cut + 8, b.y,", "p.label(\"one\", c.X(BEFORE + 1), c.Y(s.first) - 26,"],
  ["a share of nothing in particular", "share(s) + \" of the studies look clean.", "share(s) + \" look clean."],
  ["an empty past where there is a false one", "if (Math.abs(s.lead) < 0.005) return", "if (Math.abs(s.lead) < 0.4) return"],
  ["a finger that misses the gate by a fifth", "BEFORE + AFTER + 1).V(y),", "BEFORE + AFTER + 1).V(y) * 1.2,"],
], "the panel regression, the event study and the studies that pass are those of statsmodels at every place of the finger");
