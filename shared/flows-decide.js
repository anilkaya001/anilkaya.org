export const DECIDE = Object.freeze({ questions: 64, options: 255, levels: 10, idChars: 100, sumSlack: 0.02 });

export const QUESTION_ID = /^[A-Za-z0-9_.-]{1,100}$/;

const plain = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const said = (x) => typeof x === "string" ? x.trim() !== "" : x !== null && typeof x === "object";

export function questionFault(q) {
  if (!plain(q) || !said(q.instructions)) return "instructions";
  if (q.type === "noul") return q.criteria === undefined || plain(q.criteria) ? null : "criteria";
  if (q.type === "choice") {
    const ids = plain(q.criteria) ? Object.keys(q.criteria) : [];
    return ids.length >= 2 && ids.length <= DECIDE.options && ids.every((id) => id.trim() !== "") ? null : "criteria";
  }
  if (q.type === "score") return Array.isArray(q.criteria) && q.criteria.length >= 2 && q.criteria.length <= DECIDE.levels ? null : "criteria";
  return "type";
}

export function requestFault(request) {
  if (!plain(request)) return "request";
  if (request.state === undefined || request.state === null || request.state === "") return "state";
  if (!plain(request.questions)) return "questions";
  const ids = Object.keys(request.questions);
  if (!ids.length || ids.length > DECIDE.questions) return "questions";
  for (const id of ids) {
    if (!QUESTION_ID.test(id)) return "id:" + id.slice(0, DECIDE.idChars);
    const fault = questionFault(request.questions[id]);
    if (fault) return fault + ":" + id;
  }
  return null;
}

const share = (p) => typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 1;

function distribution(given, options) {
  if (!plain(given)) return null;
  const keys = Object.keys(given);
  if (keys.length !== options.length) return null;
  const out = [];
  let sum = 0;
  for (const o of options) {
    if (!Object.hasOwn(given, o) || !share(given[o])) return null;
    out.push(given[o]);
    sum += given[o];
  }
  return Math.abs(sum - 1) <= DECIDE.sumSlack ? out : null;
}

export function readAnswer(q, a) {
  if (!plain(a) || a.type !== q.type) return null;
  if (a.confidence !== undefined && !share(a.confidence)) return null;
  if (q.type === "noul") return share(a.noul) ? { type: "noul", p: a.noul } : null;
  if (q.type === "choice") {
    const options = Object.keys(q.criteria), p = distribution(a.probabilities, options);
    if (!p || typeof a.choice !== "string") return null;
    const at = options.indexOf(a.choice), top = Math.max(...p);
    if (at < 0 || p[at] < top - DECIDE.sumSlack) return null;
    return { type: "choice", pick: options[p.indexOf(top)], top, p: Object.fromEntries(options.map((o, i) => [o, p[i]])) };
  }
  const p = distribution(a.probabilities, q.criteria.map((_, i) => String(i)));
  if (!p || typeof a.score !== "number" || !Number.isFinite(a.score)) return null;
  const mean = p.reduce((s, x, i) => s + x * i, 0);
  return Math.abs(mean - a.score) <= DECIDE.sumSlack * (p.length - 1) ? { type: "score", mean, p } : null;
}

export function readDecision(reply, questions) {
  if (!plain(reply) || !plain(reply.answers)) return { ok: false, why: "shape", at: "" };
  const asked = Object.keys(questions), given = Object.keys(reply.answers);
  if (given.length !== asked.length) return { ok: false, why: "questions", at: "" };
  const answers = {};
  for (const id of asked) {
    if (!Object.hasOwn(reply.answers, id)) return { ok: false, why: "questions", at: id };
    const a = readAnswer(questions[id], reply.answers[id]);
    if (!a) return { ok: false, why: "answer", at: id };
    answers[id] = a;
  }
  return { ok: true, answers };
}

export function decisionTokens(reply) {
  const u = plain(reply) && plain(reply.usage) ? reply.usage : null, n = u ? u.input_tokens : null;
  return Number.isInteger(n) && n > 0 ? n : null;
}
