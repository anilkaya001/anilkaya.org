import { hasMaths, plain } from "./compose.mjs";
import { eachInline, formulasOf, inlinesOf } from "./source.mjs";
import { hasBox, lengthOf, wordsOf } from "./words.mjs";

export const PHONE = Object.freeze({ column: 350, size: 18, least: 0.72 });
export const WIDEST = PHONE.column / (PHONE.size * PHONE.least);
const at = (stage, n, text) => ({ file: stage.file, line: n || stage.n, text });

export function plainRules(stage) {
  const problems = [];
  const lists = inlinesOf(stage).map((c) => ({ c, n: stage.n }));
  for (const c of stage.choices || []) lists.push({ c: c.c, n: c.n });
  if (stage.prompt) lists.push({ c: stage.prompt, n: stage.n });
  for (const { c, n } of lists) {
    if (!hasMaths(c)) continue;
    try { plain(c); } catch (error) { problems.push(at(stage, n, `this formula cannot be said in a line of text, which the review pages need: ${error.message}`)); }
  }
  return problems;
}

export function formulaWidths(stage, maths, key) {
  const problems = [];
  for (const f of formulasOf(stage)) {
    const made = f.display ? maths.formulas[key(f.tex, true)] : null;
    if (made && made.w > WIDEST) problems.push(at(stage, f.n, `this formula is ${made.w.toFixed(0)} em wide and a phone shows ${WIDEST.toFixed(0)} at 72 %: break it with \\begin{aligned}`));
  }
  return problems;
}

export function newRules(stage) {
  const { problems, advice } = wordsOf(stage);
  const say = (n, text) => problems.push(at(stage, n, text)), hint = (n, text) => advice.push(at(stage, n, text));
  if (stage.heading) say(stage.at.heading, "heading: is for lessons that were moved: a new lesson is called by its title");
  if (stage.variant) say(stage.at.variant, "variant: is for questions that were moved");
  eachInline(stage, (node) => { if (node.t === "box" && node.old) say(node.n, `::: ${node.kind} is an old form: use statement, example, pitfall or practice`); });
  for (const c of [...(stage.choices || []), ...(stage.steps || []).flatMap((s) => s.choices)]) if (!c.why) say(c.n, "this choice has no reason: write :: and why it is right or wrong");
  if (stage.type === "match" && stage.pairs.length < 4) say(stage.n, `a match has four to six pairs, here are ${stage.pairs.length}`);
  if (stage.type === "codechallenge" && !stage.solution) say(stage.n, "a codechallenge needs a ```python solution block");
  if (stage.type === "numeric" && !stage.checks.length) say(stage.n, "a numeric needs a ```python check block that computes answer");
  if (stage.type === "read") {
    if (!hasBox(stage, ["statement"])) say(stage.n, "a lesson says its claim once exactly: a ::: statement block is missing");
    if (!hasBox(stage, ["example", "pitfall", "practice"])) say(stage.n, "a lesson has an example, a pitfall or a practice block");
    const words = lengthOf(stage);
    if (words < 400 || words > 1200) hint(stage.n, `${words} words: a lesson has 500 to 1,000`);
  }
  for (const p of stage.params) {
    const steps = (p.value - p.min) / p.step, all = (p.max - p.min) / p.step;
    if (Math.abs(steps - Math.round(steps)) > 1e-6) say(p.n, `the slider starts at ${p.value}, which is no step from ${p.min} by ${p.step}`);
    if (Math.abs(all - Math.round(all)) > 1e-6) say(p.n, `the slider never reaches ${p.max} from ${p.min} by ${p.step}`);
  }
  for (const code of [stage.code, stage.template, stage.starter, stage.solution].filter(Boolean)) {
    if (/default_rng\(\s*\)|np\.random\.(normal|rand|randn|random|uniform|choice|randint|seed|standard_normal|poisson|binomial|exponential|shuffle|permutation)\(/.test(code.v)) say(code.n, "random numbers without a seed of their own: rng = np.random.default_rng(1)");
    for (const [name, line] of [["np", "import numpy as np"], ["pd", "import pandas as pd"], ["plt", "import matplotlib.pyplot as plt"], ["sm", "import statsmodels.api as sm"]]) {
      if (new RegExp(`(^|[^\\w.])${name}\\.`, "m").test(code.v) && !new RegExp(`\\bas ${name}\\b`).test(code.v)) say(code.n, `the code uses ${name} and never imports it: ${line}`);
    }
    const tab = code.v.split("\n").findIndex((row) => /\t/.test(row));
    if (tab >= 0) say(code.n + tab, "a tab in the code: use spaces");
    if (/plt\.show\(/.test(code.v)) say(code.n, "plt.show() does nothing here: leave it out");
  }
  return { problems, advice };
}
