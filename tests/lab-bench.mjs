import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { bootLight, lint, near, patched, SIZES } from "./lib/film-boot.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
let checks = 0;
const ok = (value, message) => { checks++; assert.ok(value, message); };
const same = (a, b, message) => { checks++; assert.deepEqual(plain(a), b, message); };

const reference = JSON.parse(read("tests/fixtures-lab.json"));
same(createHash("sha256").update(read("tests/gen-lab-fixtures.py")).digest("hex"), reference.provenance.sha256, "the generator changed after it wrote the fixture: run tests/gen-lab-fixtures.py again");

const FILES = { "macro-forecasting-desk": "macro-synthetic-v1.csv", "fx-volatility-risk": "fx-synthetic-v1.csv", "factor-pricing-lab": "factors-synthetic-v1.csv" };
function bootProject(edits = []) {
  const { box, light } = bootLight();
  vm.runInContext(patched(read("assets/js/project.js"), edits, "project.js"), box, { filename: "project.js" });
  const kit = vm.runInContext("globalThis.__ProjectTest", box);
  assert.ok(kit, "project.js shows its pure half to Node");
  const data = Object.fromEntries(Object.entries(FILES).map(([id, file]) => [id, kit.DESK[id].of(kit.parse(read("assets/data/projects/" + file)))]));
  return { kit, light, macro: data["macro-forecasting-desk"], fx: data["fx-volatility-risk"], factors: data["factor-pricing-lab"], data };
}
function stateOf(own, id, picture, held) {
  const film = own.kit.DESK[id].def, pic = film.pictures.find((p) => p.id === picture);
  return { pic, s: own.light.settle(film, pic, own.data[id], pic.hold, held || null) };
}
const spoken = ({ pic, s }) => { const f = pic.figure(s); return { figure: typeof f === "object" ? f.text : String(f), say: pic.say(s) }; };

function judge(own) {
  const bad = [], hold = (name, a, b, e = 1e-9) => { if (!near(a, b, e)) bad.push(`${name}: ${a}, not ${b}`); }, all = (name, a, b, e) => { if (a.length !== b.length) bad.push(`${name}: ${a.length} values, not ${b.length}`); b.forEach((v, i) => hold(`${name}[${i}]`, a[i], v, e)); };
  const { macro, fx, factors, kit } = own;
  reference.normal.forEach(([q, z]) => hold("normal quantile " + q, kit.normalOut(q), z, 1e-7));
  all("swing", macro.swing.slice(1), reference.macro.swing);
  for (const key of ["model", "mean", "last"]) all("rmse " + key, macro.rmse[key], reference.macro.rmse[key]);
  all("forecasts at each horizon", macro.miss.model.map((row) => row.length), reference.macro.counts);
  hold("intercept", macro.own.a, reference.macro.a); hold("memory", macro.own.b, reference.macro.b); hold("variance", macro.own.s2, reference.macro.s2);
  all("centre", macro.centre, reference.macro.centre); all("spread ahead", macro.sd, reference.macro.sd);
  if (fx.n !== reference.fx.n || fx.tested.length !== reference.fx.tested) bad.push(`${fx.tested.length} tested days of ${fx.n}`);
  if (fx.worst !== reference.fx.worst) bad.push(`the worst day is ${fx.worst}, not ${reference.fx.worst}`);
  for (const [w, want] of Object.entries(reference.fx.vol)) { const { s } = stateOf(own, "fx-volatility-risk", "band", { w: Number(w) }); hold(`volatility now, ${w} days`, s.now, want.now); hold(`calmest, ${w} days`, s.calm, want.calm); hold(`wildest, ${w} days`, s.wild, want.wild); }
  for (const want of reference.fx.lines) {
    const line = stateOf(own, "fx-volatility-risk", "line", { c: want.c }).s, tail = stateOf(own, "fx-volatility-risk", "tail", { c: want.c }).s;
    if (line.hits !== want.hits || tail.hits !== want.hits) bad.push(`${line.hits} and ${tail.hits} days below ${want.c}, not ${want.hits}`);
    hold(`probability of ${want.c}`, line.p, want.p, 1e-12); hold(`days expected below ${want.c}`, line.due, want.due); hold(`loss beyond ${want.c}`, tail.es, want.shortfall);
  }
  hold("a dollar kept", factors.kept[240], reference.factors.kept); hold("a dollar in the market", factors.market[240], reference.factors.market); hold("a dollar after a hundred months", factors.kept[100], reference.factors.kept100);
  for (const name of ["capm", "three"]) { all(name + " coefficients", factors[name].b, reference.factors[name].b); all(name + " robust errors", factors[name].se, reference.factors[name].se); hold(name + " fit", factors[name].r2, reference.factors[name].r2); }
  for (const [end, want] of Object.entries(reference.factors.roll)) all("window to " + end, factors.roll[Number(end) - 36], want, 1e-8);
  for (const [b, want] of Object.entries(reference.factors.left)) hold(`left after a hedge of ${b}`, stateOf(own, "factor-pricing-lab", "hedge", { b: Number(b) }).s.rest, want);
  const said = [
    ["fx-volatility-risk", "line", { c: 2.326 }, "5 of 539", "Days fell below the 1% line, which expects 5.4."],
    ["fx-volatility-risk", "line", null, "5 of 539", "Days fell below the 1% line, which expects 5.4."],
    ["fx-volatility-risk", "tail", { c: 2.326 }, "1.21%", "Average loss on the 5 days past the 1% line."],
    ["fx-volatility-risk", "level", { t: 0 }, "\u2014", "2 January 2023. One euro costs 1.1269 dollars."],
    ["fx-volatility-risk", "level", { t: 1 }, "\u22120.74%", "3 January 2023. One euro costs 1.1186 dollars."],
    ["macro-forecasting-desk", "race", { h: 1 }, "1.16", "The model's typical miss. The average misses by 1.18, last month by 1.47."],
    ["macro-forecasting-desk", "fan", null, "0.0 to 4.4%", "Annualised monthly inflation a year ahead, with 95% probability, if the model holds."],
    ["factor-pricing-lab", "three", { sure: 0.95 }, "3 of 4", "Market, size and value stand clear of zero."],
    ["factor-pricing-lab", "three", { sure: 0.999 }, "2 of 4", "Market and size stand clear of zero."],
    ["factor-pricing-lab", "dollar", { t: 240 }, "$2.99", "December 2024. The same dollar in the market is $2.65."],
    ["factor-pricing-lab", "roll", { t: 240 }, "0.92", "Market exposure to December 2024. Size +0.30, value \u22120.09."],
  ];
  for (const [id, picture, held, figure, say] of said) { const got = spoken(stateOf(own, id, picture, held)); if (got.figure !== figure || got.say !== say) bad.push(`${picture} says "${got.figure}", "${got.say}"`); }
  return bad;
}

{
  const own = bootProject();
  same(judge(own), [], "the projects agree with numpy, scipy and statsmodels");
  for (const [id, desk] of Object.entries(own.kit.DESK)) {
    const film = desk.def, data = own.data[id], pic = (name) => film.pictures.find((p) => p.id === name);
    film.data = data;
    const at = (name, ms, held) => { const p = pic(name); return own.light.settle(film, p, data, ms === undefined ? p.hold : ms, held || null); };
    const text = (name, ms, held) => { const p = pic(name), s = at(name, ms, held), f = p.figure(s), v = (q) => (typeof q === "function" ? q(s) : q || ""); return { kind: v(p.kind), figure: typeof f === "object" ? f.text : String(f), say: v(p.say), note: v(p.note), s }; };
    const draw = (name, box, ms, held) => { const p = pic(name), pen = new own.light.Pen(); pen.start(box); p.draw(pen, at(name, ms, held), box); return pen; };
    same(lint({ film, light: own.light, pic, at, text, draw }), [], `${id}: every sentence, mark and label holds over the whole story and the reach of the finger`);
    const tasks = JSON.parse(vm.runInNewContext("window={};" + read("assets/js/project-catalog.js") + ";JSON.stringify(window.PROJECT_BY_ID)"))[id].tasks.map((task) => task.id);
    same(Object.keys(desk.shows), tasks, `${id}: every task turns the figure, and no other name does`);
    ok(Object.values(desk.shows).every((name) => pic(name)), `${id}: a task names a picture that exists`);
    for (const p of film.pictures) for (const size of Object.values(SIZES)) for (const v of [p.touch.min, (p.touch.min + p.touch.max) / 2, p.touch.max]) {
      const s = at(p.id, p.hold, { [p.touch.key]: v }), [x, y] = p.touch.at(s, size);
      ok(x >= size.x - 1 && x <= size.x + size.w + 1 && y >= size.y - 40 && y <= size.y + size.h + 1, `${id}, ${p.id}: the handle at ${v} stands in the picture, not at ${x}, ${y}`);
    }
  }
}

const PLANTED = [
  ["the forecast sees its own month", ["const past = y.subarray(0, o), e", "const past = y.subarray(0, o + 1), e"]],
  ["growth is not written at a yearly rate", ["over.push(growth(cpi, k, 1200 / k))", "over.push(growth(cpi, k, 1200))"]],
  ["a plain change for a log change", ["scale * Math.log(v[i + k] / v[i])", "scale * (v[i + k] / v[i] - 1)"]],
  ["the band does not widen with the memory", ["v += own.b ** (2 * h);", "v += own.b ** h;"]],
  ["the volatility holds the day it judges", ["v[t] = math.sd(r.subarray(t - w, t))", "v[t] = math.sd(r.subarray(Math.max(0, t - w + 1), t + 1))"]],
  ["the first sixty days are judged too", ["Array.from({ length: n - LOOK }, (_, i) => i + LOOK)", "Array.from({ length: n - LOOK + 10 }, (_, i) => Math.min(n - 1, i + LOOK))"]],
  ["gains are counted for losses", ["at(s) { s.p = math.cdf(-s.c); s.hits = s.tested.filter((t) => s.z[t] < -s.c)", "at(s) { s.p = math.cdf(-s.c); s.hits = s.tested.filter((t) => s.z[t] > s.c)"]],
  ["the expected days are counted over all days", ["s.due = s.p * s.tested.length;", "s.due = s.p * s.n;"]],
  ["the loss beyond is read in deviations", ["s.es = beyond.length ? math.mean(beyond.map((t) => s.r[t])) : NaN;", "s.es = beyond.length ? math.mean(beyond.map((t) => s.z[t] * s.own[s.n])) : NaN;"]],
  ["a year of 365 days", ["year = Math.sqrt(252)", "year = Math.sqrt(365)"]],
  ["the robust error forgets its freedom", ["se.push(Math.sqrt(v * n / (n - k)))", "se.push(Math.sqrt(v))"]],
  ["residuals are not squared in the meat", ["meat[i][j] += f.res[t] ** 2 * cols[i][t] * cols[j][t]", "meat[i][j] += Math.abs(f.res[t]) * cols[i][t] * cols[j][t]"]],
  ["returns are added, not compounded", ["kept.push(kept[t] * (1 + p[t]))", "kept.push(kept[t] + p[t])"]],
  ["the window is a month short", ["const cut = (v) => v.subarray(t - WINDOW, t)", "const cut = (v) => v.subarray(t - WINDOW + 1, t)"]],
  ["the hedge is bought, not sold", ["v - b * s.m[t])", "v + b * s.m[t])"]],
  ["the third factor is the second again", ["robust([one, m, d.smb, d.hml], p)", "robust([one, m, d.smb, d.smb.map((v, i) => v + 1e-3 * d.hml[i])], p)"]],
  ["the interval is one deviation wide", ["s.c = normalOut(0.5 + s.sure / 2); const { b, se } = s.three;", "s.c = 1; const { b, se } = s.three;"]],
  ["the sentence names the wrong line", ["Days fell below the ${share(s.p)} line", "Days fell below the ${share(2 * s.p)} line"]],
];
for (const [name, edit] of PLANTED) {
  let found;
  try { found = judge(bootProject([edit])); } catch (error) { if (error.code === "ERR_ASSERTION") throw error; found = null; }
  ok(found !== null, `the planted build "${name}" crashes: it must run and be wrong`);
  ok(found.length > 0, `the planted build "${name}" passes`);
}

function bootCourse(edits = []) {
  const box = vm.createContext({});
  vm.runInContext(patched(read("assets/js/lab-course.js"), edits, "lab-course.js"), box, { filename: "lab-course.js" });
  return vm.runInContext("globalThis.__CourseTest", box);
}
const FOREIGN = /[\u1d62\u2c7c\u209c\u2070-\u209f\u1d40\u1d56\u02b0\u0233\u1e21]/;
const SET = [
  ["y = \u03b2\u2080 + \u03b2\u2081\u00b7x + \u03b5", true, "<i>y</i> = <i>\u03b2</i><sub>0</sub> + <i>\u03b2</i><sub>1</sub>\u00b7<i>x</i> + <i>\u03b5</i>"],
  ["y\u1d62\u209c", true, "<i>y</i><sub><i>it</i></sub>"],
  ["shrink like 1\u2044\u221an", false, "shrink like 1/\u221an"],
  ["Y\u209c\u208b\u2081", true, "<i>Y</i><sub><i>t</i>\u22121</sub>"],
  ["(X\u1d40X)\u207b\u00b9", true, "(<i>X</i><sup>T</sup><i>X</i>)<sup>\u22121</sup>"],
  ["Var(\u03b2\u0302_FE)", true, 'Var(<i class="hat hat--tall">\u03b2</i><sub>FE</sub>)'],
  ["\u03b5\u0304\u1d62", true, '<i class="hat hat--bar">\u03b5</i><sub><i>i</i></sub>'],
  ["\u0233(treated, after)", true, "<i>y\u0304</i>(treated, after)"],
  ["1 / (1 + e^(\u2212\u03b7))", true, "1 / (1 + <i>e</i><sup>\u2212<i>\u03b7</i></sup>)"],
  ["\u03c3\u00b2_\u03b5", true, "<i>\u03c3</i><sup>2</sup><sub><i>\u03b5</i></sub>"],
  ["E[y | x]", true, "E[<i>y</i> | <i>x</i>]"],
  ["a\u2081\u2082\u207d\u1d56\u207e", true, "<i>a</i><sub>12</sub><sup>(<i>p</i>)</sup>"],
  ["e^0.69\u22482, p_hat and posterior_mean", false, "e<sup>0.69</sup>\u22482, p_hat and posterior_mean"],
  ["Why \u03b1\u1d62 is dangerous", false, "Why \u03b1<sub><i>i</i></sub> is dangerous"],
  ["If A = [[0.5, 0.4],[0.0, 1]] and A\u00b2", false, 'If A\u00a0=\u00a0<span class="mat" role="img" aria-label="a matrix with rows 0.5, 0.4; 0.0, 1"><span class="mat__r"><span>0.5</span><span>0.4</span></span><span class="mat__r"><span>0.0</span><span>1</span></span></span> and A<sup>2</sup>'],
  ["Is \u03b2\u0302 unbiased?", false, 'Is <span class="hat hat--tall">\u03b2</span> unbiased?'],
  ["a < b & \"c\"", false, "a &lt; b &amp; &quot;c&quot;"],
  ["A plain sentence, with 2 numbers and x.", false, "A plain sentence, with 2 numbers and x."],
];
const setBad = (kit) => SET.filter(([text, math, want]) => kit.setting(text, math) !== want).map(([text]) => text);
{
  const kit = bootCourse();
  same(setBad(kit), [], "formulas are set as a book would set them");
  for (const [text, want] of [["p", true], ["y1", true], ["y = 1", true], ["Cov(z,x)", true], ["\u03b1\u1d62", true], ["k\u00b7(k\u00b7p+1)", true], ["sm.OLS(y, x\u0302)", false], ["y ~ x", false], ["treated:post", false], ["IV2SLS", false], ["endog", false], ['smf.ols("y ~ x", df)', false], ["res.get_margeff()", false]]) same(kit.spoken(text), want, `${text} is ${want ? "mathematics" : "code"}`);
  let seen = 0;
  for (const file of readdirSync(new URL("../assets/data/courses/", import.meta.url)).filter((name) => name.endsWith(".json"))) {
    for (const stage of JSON.parse(read("assets/data/courses/" + file)).modules.flatMap((module) => module.stages)) {
      const words = [stage.title, stage.html, stage.note, stage.prompt, stage.explain, stage.hint, stage.lead].filter(Boolean).join(" ").replace(/<pre>[\s\S]*?<\/pre>/g, " ").split(/<[^>]+>/).map((part) => part.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
      for (const word of words) for (const math of [false, true]) {
        const out = kit.setting(word, math); seen++;
        if (FOREIGN.test(out) || (out.match(/<(\w+)/g) || []).length !== (out.match(/<\/\w+/g) || []).length) assert.fail(`${stage.id}: "${word.slice(0, 80)}" is not set whole: ${out.slice(0, 160)}`);
      }
    }
  }
  ok(seen > 4000, `${seen} strings of the lessons are set and none keeps a letter the site's font does not hold`);
  for (const [name, edit] of [
    ["the transpose is slanted", ['"<sup>" + index([...high].map(higher).join("")) + "</sup>"', '"<sup><i>" + esc([...high].map(higher).join("")) + "</i></sup>"']],
    ["words lean like variables", ["word.length === 1 &&", "word.length > 0 &&"]],
    ["any underscore becomes an index", ["_(FE|RE|\\u03b5|\\u03b1)(?![A-Za-z(])", "_([A-Za-z]+)(?![A-Z(])"]],
    ["the hat is lost", ['over ? (over === "\\u0302" ? "hat" : "hat hat--bar")', 'over ? (over === "\\u0302" ? "" : "hat hat--bar")']],
    ["an angle bracket is let through", ["let out = \"\", at = 0;", "let out = \"\", at = 0; if (/</.test(text)) return text;"]],
  ]) ok(setBad(bootCourse([edit])).length > 0, `the planted setting "${name}" passes`);
}
const ONE = [["S^{-1}", "s^-1."], ["S^\u22121", "S^-1"], ["S\u207b\u00b9", "S-1"], ["de\u2013meaning", "De-Meaning"], ["the  Within estimator", "within estimator"], ["(exclusion)", "Exclusion!"]], TWO = [["S", "S^-1"], ["relevance", "exclusion"], ["with", "within"]];
const heardBad = ({ normTxt }) => [...ONE.filter(([a, b]) => normTxt(a) !== normTxt(b)), ...TWO.filter(([a, b]) => normTxt(a) === normTxt(b))].map((pair) => pair.join(" and "));
same(heardBad(bootCourse()), [], "a typed answer is heard whichever keyboard wrote it");
for (const [name, edit] of [["a raised sign is another answer", ['.normalize("NFKC")', ""]], ["a long dash is another answer", ['.replace(/[\\u2010-\\u2015\\u2212]/g, "-")', ""]], ["a brace is another answer", ['.replace(/[{}]/g, "")', ""]]]) ok(heardBad(bootCourse([edit])).length > 0, `the planted ear "${name}" passes`);

function bootCore(edits = []) {
  const box = vm.createContext({ window: {} });
  vm.runInContext(patched(read("assets/js/lab-core.js"), edits, "lab-core.js"), box, { filename: "lab-core.js" });
  return box.window.Lab;
}
const TRACE = (kind, line, extra = "") => `Traceback (most recent call last):\n  File "/lib/python312.zip/_pyodide/_base.py", line 523, in eval_code\n  File "<exec>", line ${line}, in <module>\n${extra}${kind}`;
const ERRORS = [
  [TRACE("NameError: name 'yy' is not defined", 4), "a = 1\nb = 2\nc = 3\nprint(yy)", undefined, { kind: "NameError", line: 4, say: "Python does not know yy. Set it on an earlier line, spelled the same." }],
  [TRACE("ModuleNotFoundError: No module named 'sklearn'", 1), "import sklearn", undefined, { kind: "ModuleNotFoundError", line: 1, say: "This page has no package named sklearn." }],
  [TRACE("KeyError: 'wage'", 2), "import pandas\ndf['wage']", undefined, { kind: "KeyError", line: 2, say: "There is no column or key named wage." }],
  [TRACE("numpy.linalg.LinAlgError: Singular matrix", 3), "a\nb\nc", undefined, { kind: "LinAlgError", line: 3, say: "This matrix has no inverse. Two columns may say the same thing." }],
  [TRACE("AssertionError", 9), "a = 1\nb = 2", 2, { kind: "AssertionError", line: 0, say: "The check says the value is not right yet." }],
  [TRACE("TypeError: unsupported operand type(s) for -: 'ellipsis' and 'float'", 8), "mean = ...\nspread = mean - 1.0", 2, { kind: "TypeError", line: 1, say: "This line still holds three dots. Put your own calculation there." }],
  [TRACE("TypeError: unsupported operand type(s) for +: 'ellipsis' and 'int'", 3), "def f(x):\n    return ...  # yours\nprint(f(1) + 1)", 3, { kind: "TypeError", line: 2, say: "This line still holds three dots. Put your own calculation there." }],
  [TRACE("ValueError: operands could not be broadcast together with shapes (3,) (4,)", 2, '  File "/lib/python3.12/site-packages/numpy/x.py", line 77, in f\n'), "a\nb", undefined, { kind: "ValueError", line: 2, say: "The arrays on this line have lengths that do not match." }],
  [TRACE("RuntimeError: the model did not converge", 1), "fit()", undefined, { kind: "RuntimeError", line: 1, say: "the model did not converge" }],
];
const TABLE = ["==============================================================================", "                 coef    std err          t      P>|t|      [0.025      0.975]", "------------------------------------------------------------------------------", "const          2.0183      0.098     20.565      0.000       1.824       2.213", "x1            -0.0317      0.105     -0.302      0.763      -0.240       0.176", "treated:post   1.2e-05   3.1e-06      3.871      0.000    5.92e-06    1.81e-05", "=============================================================================="].join("\n");
const coreBad = (lab) => {
  const bad = ERRORS.filter(([message, code, own, want]) => { const got = lab.explain(message, code, own); return Object.keys(want).some((key) => got[key] !== want[key]); }).map(([message]) => message.split("\n").pop());
  const rows = plain(lab.estimates(TABLE));
  if (rows.length !== 3 || rows[0].name !== "const" || rows[1].coef !== -0.0317 || rows[1].lo !== -0.24 || rows[1].hi !== 0.176 || rows[2].name !== "treated:post" || rows[2].lo !== 5.92e-6 || rows.some((row) => row.level !== 95)) bad.push("the table of estimates");
  if (plain(lab.estimates("a list\n1 2 3 4 5 6 7\nx 1 2 3 4 5 6")).length) bad.push("numbers that are no table");
  if ((plain(lab.estimates(TABLE.replace("[0.025      0.975]", "[0.05       0.95]")))[0] || {}).level !== 90) bad.push("the level of a 90% table");
  return bad;
};
{
  same(coreBad(bootCore()), [], "errors and estimates are read as Python wrote them");
  for (const [name, edit] of [
    ["the first line of a trace is taken", ["for (const m of text.matchAll(/File \"<exec>\", line (\\d+)/g)) line = Number(m[1]);", "for (const m of text.matchAll(/line (\\d+)/g)) line = line || Number(m[1]);"]],
    ["the grader's own line is shown", ["const mine = line > 0 && line <= own;", "const mine = line > 0;"]],
    ["the ends of an interval change places", ["const [coef, se, t, p, lo, hi] = m.slice(2).map(Number);", "const [coef, se, t, p, hi, lo] = m.slice(2).map(Number);"]],
    ["every table is a 95% table", ["level = Math.round((Number(\"0.\" + head[2]) - Number(\"0.\" + head[1])) * 1000) / 10;", "level = 95;"]],
    ["three dots are not seen", ["if (open) return", "if (open && false) return"]],
  ]) ok(coreBad(bootCore([edit])).length > 0, `the planted reading "${name}" passes`);
}

const COURSES = readdirSync(new URL("../assets/data/courses/", import.meta.url), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
const NAMING = COURSES.filter((id) => JSON.parse(read(`assets/data/courses/${id}.json`)).modules.some((module) => module.stages.some((stage) => stage.figure)));
function guessed(source) {
  const table = /const TOUCH = Object\.freeze\((\{[\s\S]*?\n {2}\})\);/.exec(source), given = table ? Object.keys(vm.runInNewContext(`(${table[1]})`)) : [];
  return [...given.filter((id) => NAMING.includes(id)).map((id) => `${id} names its own pictures and is given others`), ...COURSES.filter((id) => table && !NAMING.includes(id) && !given.includes(id)).map((id) => `${id} has no picture at all`)];
}
same(guessed(read("assets/js/lab-course.js")), [], "a course whose lessons name their pictures is given no other, and the first edition keeps its own");
ok(!NAMING.length || guessed(read("assets/js/lab-course.js").replace("const TOUCH = Object.freeze({\n", `const TOUCH = Object.freeze({\n    ${NAMING[0]}: ["one"],\n`)).length === 1, "a picture nobody named would pass");

console.log(`lab-bench: ${checks} checks, ${PLANTED.length + 14} planted builds failed as they must`);
