import { composer, hasMaths, plain, rich } from "./compose.mjs";
import { GRADED } from "./source.mjs";

export function stagePayload(stage, tools) {
  const eqs = new Map();
  const seek = (list) => { for (const node of list || []) { if (node.t === "math" && node.key) eqs.set(node.key, eqs.size + 1); if (node.t === "box") seek(node.body); } };
  for (const list of [stage.body, stage.note, stage.after, stage.prompt]) seek(list);
  const make = composer({ ...tools, eqs });
  const { inline, blocks, flow } = make;
  const twin = (out, name, list) => { out[name] = plain(list); if (rich(list)) out[`${name}Html`] = inline(list); };
  const twins = (out, name, lists) => { out[name] = lists.map((list) => (list ? plain(list) : "")); if (lists.some((list) => list && rich(list))) out[`${name}Html`] = lists.map((list) => (list ? inline(list) : "")); };
  const out = { type: stage.type, id: stage.id, skillIds: stage.skills, estimatedMinutes: stage.minutes, difficulty: stage.level, title: plain(stage.titleInline) };
  if (hasMaths(stage.titleInline)) out.titleHtml = inline(stage.titleInline);
  if (GRADED.includes(stage.type)) out.variantId = stage.variant || `${stage.id}-core`;
  if (stage.points !== undefined) out.points = stage.points;
  const choices = (into, list) => {
    twins(into, "choices", list.map((c) => c.c));
    if (list.some((c) => c.why)) twins(into, "why", list.map((c) => c.why));
  };
  const { type } = stage;
  if (type === "read") {
    out.html = `${stage.heading ? `<h2>${inline(stage.heading)}</h2>` : ""}${blocks(stage.body)}`;
    if (stage.figure) out.figure = stage.figure;
  } else if (type === "code" || type === "interactive") {
    out.note = flow(stage.note);
    if (type === "code") out.code = stage.code.v;
    else { out.params = stage.params.map(({ name, label, min, max, step, value }) => ({ name, label, min, max, step, value })); out.template = stage.template.v; }
    if (stage.after.length) out.after = blocks(stage.after);
  } else if (type === "codechallenge") {
    out.note = flow(stage.note); out.starter = stage.starter.v; out.tests = stage.tests.v;
    if (stage.solution) out.solution = stage.solution.v;
    twins(out, "hints", stage.hints.map((h) => h.c)); twin(out, "success", stage.success);
  } else if (type === "case") {
    out.note = flow(stage.note);
    out.steps = stage.steps.map((s) => { const step = {}; twin(step, "prompt", s.prompt); choices(step, s.choices); step.answer = s.choices.findIndex((c) => c.right); twin(step, "explain", s.explain); return step; });
  } else if (type === "match") {
    out.note = flow(stage.note);
    out.pairs = stage.pairs.map((p) => { const pair = {}; twin(pair, "left", p.left); twin(pair, "right", p.right); return pair; });
  } else {
    out.prompt = flow(stage.prompt, '<p class="quiz__prompt">');
    if (stage.lead) out.lead = inline(stage.lead);
    if (type === "quiz" || type === "multi") {
      choices(out, stage.choices);
      if (type === "quiz") out.answer = stage.choices.findIndex((c) => c.right); else out.answers = stage.choices.flatMap((c, i) => (c.right ? [i] : []));
    } else if (type === "truefalse") out.answer = stage.answer;
    else if (type === "numeric") for (const key of ["answer", "tol", "rtol", "unit"]) { if (stage[key] !== undefined) out[key] = stage[key]; }
    else out.accept = stage.accept;
    twin(out, "hint", stage.hints[0].c);
    if (stage.hints.length > 1) twins(out, "hints", stage.hints.map((h) => h.c));
    out.explain = inline(stage.explain);
  }
  return { payload: out, glyphs: make.used };
}
