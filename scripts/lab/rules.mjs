import { hasMaths, plain } from "./compose.mjs";
import { eachInline, inlinesOf } from "./source.mjs";
import { hasBox, lengthOf, wordsOf } from "./words.mjs";

export const PHONE = Object.freeze({ column: 358, inset: 20, number: 29, em: 20 * 0.72, text: 17, least: 12 }), WIDEST = 27;
export const CODE_WIDE = 76, CODE_NOTED = 60;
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
  const problems = [], advice = [];
  const seek = (list, inset) => { for (const node of list || []) {
    if (node.t === "box") seek(node.body, ["example", "practice"].includes(node.kind) ? inset : PHONE.inset);
    const made = node.t === "math" ? maths.formulas[key(node.tex, true)] : null;
    if (!made) continue;
    const over = Math.round(made.w * PHONE.em + (node.key ? PHONE.number : 0) + inset - PHONE.column);
    if (made.w > WIDEST) problems.push(at(stage, node.n, `this formula is ${made.w.toFixed(0)} em wide and ${WIDEST} is the most a phone can show: break it with \\begin{aligned}`));
    else if (over > 0) advice.push(at(stage, node.n, `on a phone this formula is ${over} px wider than its column and scrolls: break it with \\begin{aligned}`));
  } };
  for (const list of [stage.body, stage.note, stage.after, stage.prompt]) seek(list, 0);
  const told = new Set();
  eachInline(stage, (node) => {
    const made = node.t === "m" && !told.has(node.tex) ? maths.formulas[key(node.tex, false)] : null, room = PHONE.column - PHONE.inset;
    if (!made || made.w * PHONE.text <= room) return;
    told.add(node.tex);
    const px = room / made.w;
    (px < PHONE.least ? problems : advice).push(at(stage, node.n, `this formula is ${made.w.toFixed(0)} em wide and stands in a line of text: a phone shrinks it to ${px.toFixed(0)} px, set it between two lines of $$`));
  });
  return { problems, advice };
}

export function newRules(stage, old = null) {
  const { problems, advice } = wordsOf(stage);
  const say = (n, text) => problems.push(at(stage, n, text)), hint = (n, text) => advice.push(at(stage, n, text));
  if (stage.heading) say(stage.at.heading, "heading: is for lessons that were moved: a new lesson is called by its title");
  if (stage.variant && !old) say(stage.at.variant, "variant: is for questions that were moved");
  eachInline(stage, (node) => { if (node.t === "box" && node.old) say(node.n, `::: ${node.kind} is an old form: use statement, example, pitfall or practice`); });
  if (stage.titleInline && hasMaths(stage.titleInline)) say(stage.n, "a title is plain words: it also stands in the list of lessons and in the tab, where no formula can be set");
  if (stage.accept?.some((answer) => /,\s/.test(answer))) say(stage.n, "accept: parts its answers with |, and a comma belongs to the answer");
  for (const c of [...(stage.choices || []), ...(stage.steps || []).flatMap((s) => s.choices)]) if (!c.why) say(c.n, "this choice has no reason: write :: and why it is right or wrong");
  if (stage.type === "match" && stage.pairs.length === 3) say(stage.n, `a match has four to six pairs, here are ${stage.pairs.length}`);
  if (stage.type === "codechallenge" && !stage.solution) say(stage.n, "a codechallenge needs a ```python solution block");
  if (stage.type === "numeric" && !stage.checks.length) say(stage.n, "a numeric needs a ```python check block that computes answer");
  if (stage.type === "read") {
    if (!hasBox(stage, ["statement"])) say(stage.n, "a lesson says its claim once exactly: a ::: statement block is missing");
    if (!hasBox(stage, ["example", "pitfall", "practice"])) say(stage.n, "a lesson has an example, a pitfall or a practice block");
    const words = lengthOf(stage);
    if (words < 400 || words > 1200) hint(stage.n, `${words} words: a lesson has 500 to 1,000`);
  }
  for (const p of stage.params || []) {
    const steps = (p.value - p.min) / p.step, all = (p.max - p.min) / p.step;
    if (Math.abs(steps - Math.round(steps)) > 1e-6) say(p.n, `the slider starts at ${p.value}, which is no step from ${p.min} by ${p.step}`);
    if (Math.abs(all - Math.round(all)) > 1e-6) say(p.n, `the slider never reaches ${p.max} from ${p.min} by ${p.step}`);
  }
  for (const code of [stage.code, stage.template, stage.starter, stage.tests, stage.solution].filter(Boolean)) {
    if (/default_rng\(\s*\)|np\.random\.(normal|rand|randn|random|uniform|choice|randint|seed|standard_normal|poisson|binomial|exponential|shuffle|permutation)\(/.test(code.v)) say(code.n, "random numbers without a seed of their own: rng = np.random.default_rng(1)");
    for (const [name, line] of [["np", "import numpy as np"], ["pd", "import pandas as pd"], ["plt", "import matplotlib.pyplot as plt"], ["sm", "import statsmodels.api as sm"]]) {
      if (code !== stage.tests && new RegExp(`(^|[^\\w.])${name}\\.`, "m").test(code.v) && !new RegExp(`\\bas ${name}\\b`).test(code.v)) say(code.n, `the code uses ${name} and never imports it: ${line}`);
    }
    code.v.split("\n").forEach((row, i) => {
      if (/\t/.test(row)) say(code.n + i, "a tab in the code: use spaces");
      if (row.length > CODE_WIDE) say(code.n + i, `a line of ${row.length} characters: ${CODE_WIDE} is the most, or it breaks on the page`);
      else if (row.length > CODE_NOTED && /\S.*\s#\s/.test(row)) hint(code.n + i, `a comment that ends at column ${row.length}: put it on the line above`);
    });
    if (/(?:^|[^\w.])input\s*\(/m.test(code.v)) say(code.n, "input() asks a reader who cannot answer here: use a slider, or a value to change");
    if (/["']https?:\/\//.test(code.v)) say(code.n, "the code reaches for the network and there is none: use statsmodels.datasets, or simulate");
    if (/plt\.show\(/.test(code.v)) say(code.n, "plt.show() does nothing here: leave it out");
  }
  const shown = [], boxed = (list) => { for (const node of list || []) { if (node.t === "pre" && node.lang === "python" && !node.role) shown.push(node); if (node.t === "box") boxed(node.body); } };
  for (const list of [stage.body, stage.note, stage.after]) boxed(list);
  for (const node of shown) {
    node.v.split("\n").forEach((row, i) => { if (row.length > CODE_WIDE) say(node.from + i, `a line of ${row.length} characters: ${CODE_WIDE} is the most, or it breaks on the page`); });
    hint(node.n, "this python is only shown and never run: a code lesson runs it, a python check beside it holds what the words say");
  }
  return { problems, advice };
}

export function giveaways(stages) {
  const asked = stages.flatMap((stage) => [stage, ...(stage.steps || []).map((step) => ({ ...step, file: stage.file, n: step.choices[0].n }))]).filter((q) => q.choices?.length > 2 && q.choices.filter((c) => c.right).length === 1).map((q) => {
    const words = q.choices.map((c) => plain(c.c).split(/\s+/).filter(Boolean).length), place = q.choices.findIndex((c) => c.right), next = Math.max(...words.filter((_, i) => i !== place));
    return { file: q.file, n: q.choices[place].n, place, long: words[place] - next, right: words[place], next };
  });
  const longest = asked.filter((q) => q.long > 0), places = asked.reduce((sum, q) => { sum[q.place] = (sum[q.place] || 0) + 1; return sum; }, []), most = places.reduce((best, n, i) => ((n || 0) > (places[best] || 0) ? i : best), 0), notes = [], advice = [];
  if (asked.length < 8) return { notes, advice };
  if (longest.length > asked.length / 2) {
    notes.push(`the right answer is the longest one in ${longest.length} of ${asked.length} questions: who always takes the longest passes. Put its reason behind :: and give the wrong ones a reason of the same length`);
    advice.push(...[...longest].sort((a, b) => b.long - a.long).slice(0, 5).filter((q) => q.long > 3).map((q) => at(q, q.n, `the right answer has ${q.right} words and no other more than ${q.next}`)));
  }
  if (places[most] > asked.length * 0.45) notes.push(`the right answer stands in place ${most + 1} in ${places[most]} of ${asked.length} questions: the order of the choices is free`);
  return { notes, advice };
}
