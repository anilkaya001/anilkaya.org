export const NEW = Object.freeze({
  design: ["Experiments, Discontinuities & Synthetic Controls", "Intermediate", ["did", "iv2sls"]],
  causalml: ["Causal Machine Learning", "Advanced", ["did", "iv2sls"]],
  bayes: ["Bayesian Econometrics", "Intermediate", ["mle"]],
  implied: ["What Option Prices Know", "Advanced", ["financial"]],
});
const MORE = Object.freeze({ foundations: 2, mle: 2, forecast: 2, coint: 2, financial: 2 });

export function grown(courses, skills) {
  const extra = (id, from, n) => Array.from({ length: n }, (_, i) => ({ id: `${id}.appended-${from + i}`, courseId: id, order: from + i, title: `Appended skill ${from + i}`, practice: "A skill to come.", diagnostic: "", risk: "" }));
  const old = courses.map((c) => ({ ...c, stages: c.stages + 8 * (MORE[c.id] || 3) }));
  const fresh = Object.entries(NEW).map(([id, [title, level, prerequisites]]) => ({ id, slug: id, title, shortTitle: title, level, prerequisites, stages: 40, blurb: "", tags: [], outcomes: [] }));
  const list = [...skills, ...courses.flatMap((c) => extra(c.id, 8, 2 * (MORE[c.id] || 3))), ...Object.keys(NEW).flatMap((id) => extra(id, 1, 10))];
  return { courses: [...old, ...fresh], skills: list };
}
