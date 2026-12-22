export const NEW = Object.freeze({
  design: ["Experiments, Discontinuities & Synthetic Controls", "Intermediate", ["did", "iv2sls"]],
  causalml: ["Causal Machine Learning", "Advanced", ["did", "iv2sls"]],
  bayes: ["Bayesian Econometrics", "Intermediate", ["mle"]],
  implied: ["What Option Prices Know", "Advanced", ["financial"]],
});
const MORE = Object.freeze({ foundations: 2, mle: 2, forecast: 2, coint: 2, financial: 2 });

export function grown(courses, skills) {
  const size = (id) => skills.filter((s) => s.courseId === id).length, want = (id) => (NEW[id] ? 10 : 7 + 2 * (MORE[id] || 3));
  const extra = (id) => Array.from({ length: Math.max(0, want(id) - size(id)) }, (_, i) => ({ id: `${id}.appended-${size(id) + i + 1}`, courseId: id, order: size(id) + i + 1, title: `Appended skill ${size(id) + i + 1}`, practice: "A skill to come.", diagnostic: "", risk: "" }));
  const old = courses.map((c) => ({ ...c, stages: c.stages + 4 * extra(c.id).length }));
  const fresh = Object.entries(NEW).filter(([id]) => !courses.some((c) => c.id === id)).map(([id, [title, level, prerequisites]]) => ({ id, slug: id, title, shortTitle: title, level, prerequisites, stages: 40, blurb: "", tags: [], outcomes: [] }));
  return { courses: [...old, ...fresh], skills: [...skills, ...[...old, ...fresh].flatMap((c) => extra(c.id))] };
}
