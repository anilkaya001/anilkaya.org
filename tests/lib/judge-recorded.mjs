import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { NEWS_NOTICE_RE } from "../../shared/flows-news.js";

const read = (name) => JSON.parse(readFileSync(new URL("../" + name, import.meta.url), "utf8"));

export const LABELS = read("fixtures-judge-labels.json");
export const REPLIES = read("fixtures-judge-replies.json");

export const digest = (body) => createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16);

export const tableOf = (M) => M.names.nameTable(LABELS.names, new Map(LABELS.names.t.map((t, i) => [t, LABELS.names.sec[i]])));

const argmax = (p) => p.indexOf(Math.max(...p));

export function answerOf(q, p) {
  if (q.type === "noul") return { type: "noul", noul: p[0], confidence: Math.max(p[0], 1 - p[0]) };
  const options = q.type === "choice" ? Object.keys(q.criteria) : q.criteria.map((_, i) => String(i));
  const answer = { type: q.type, probabilities: Object.fromEntries(options.map((o, i) => [o, p[i]])), confidence: Math.max(...p) };
  return q.type === "choice" ? { ...answer, choice: options[argmax(p)] } : { ...answer, score: p.reduce((s, x, i) => s + x * i, 0) };
}

export const replyOf = (body, r) => ({ model: r.m, answers: Object.fromEntries(Object.entries(r.a).map(([id, p]) => [id, answerOf(body.questions[id], p)])), usage: { input_tokens: r.tokens, output_tokens: 0 } });

const moved = (x, i) => JSON.parse(JSON.stringify(x).replace(/\bh1\b/g, "h" + (i + 1)));

export function together(asks) {
  const [first] = asks, held = first.state.headlines !== undefined, each = (a) => (held ? a.state.headlines : a.state).h1;
  const heads = Object.fromEntries(asks.map((a, i) => ["h" + (i + 1), each(a)]));
  return { state: held ? { ...first.state, headlines: heads } : heads, questions: Object.assign({}, ...asks.map((a, i) => moved(a.questions, i))) };
}

export const answersOf = (said, i) => Object.fromEntries(Object.entries(said.answers).filter(([id]) => id.startsWith(`h${i + 1}.`)).map(([id, a]) => ["h1." + id.slice(id.indexOf(".") + 1), a]));

export const heldThen = (list) => {
  const kept = list.filter((x) => !x.house && x.p >= 0.6 && (x.one === undefined || !list.some((y) => y !== x && y.one === x.one && (y.p > x.p || x.p - y.p < 0.3))));
  return kept.sort((a, b) => b.p - a.p).map((x) => x.t);
};

export const labelled = (table, M) => new Map(LABELS.headlines.map((h) => {
  const c = M.names.candidates(h.h, h.g || [], table), wire = h.s === "wire";
  return [h.id, { ...h, text: h.h, c, wire, notice: wire && NEWS_NOTICE_RE.test(h.h) }];
}));

export function recorded(M) {
  const table = tableOf(M), heads = labelled(table, M), lines = new Map([...LABELS.prose, ...LABELS.company].map((p) => [p.id, p])), held = new Map(), out = [];
  const take = (r, rows, body) => {
    const reply = replyOf(body, r), said = M.decide.readDecision(reply, body.questions);
    out.push({ ...r, rows, body, reply, said });
    return said;
  };
  const steps = (s) => REPLIES.requests.filter((x) => x.step === s), pick = (from, ids) => ids.map((id) => from.get(id));
  for (const r of steps("names")) {
    const rows = pick(heads, r.ids), said = take(r, rows, together(rows.map((h) => M.judge.namesAsk({ h: h.h, c: h.c }))));
    if (r.m === "clef-2" && said.ok) rows.forEach((h, i) => { const one = new Map(h.c.map((c) => [c.t, c.one])); held.set(h.id, heldThen(M.judge.readNames(answersOf(said, i), h).map((x) => ({ ...x, one: one.get(x.t) })))); });
  }
  for (const r of steps("weights")) {
    const rows = pick(heads, r.ids), about = (h) => (held.get(h.id) || []).map((t) => M.judge.shortName({ t, nm: table.said.get(t) }));
    take(r, rows, together(rows.map((h) => M.judge.weighAsk({ h: h.h, about: about(h) }))));
  }
  for (const r of [...steps("prose"), ...steps("company")]) { const rows = pick(lines, r.ids); take(r, rows, M.judge.guardAsk(rows.map((x) => x.s))); }
  return { table, heads, held, list: out };
}

export function alone(M) {
  const table = tableOf(M), heads = labelled(table, M), by = new Map(REPLIES.requests.filter((r) => r.step === "alone").map((r) => [r.m + " " + r.digest, r])), used = new Set();
  const put = async (model, body) => {
    const key = model.split("/").pop() + " " + digest(body), r = by.get(key);
    if (!r) return null;
    used.add(key);
    const said = M.decide.readDecision(replyOf(body, r), body.questions);
    return said.ok ? said.answers : null;
  };
  const ids = [...new Set([...by.values()].flatMap((r) => r.ids))].sort();
  return { table, heads, ids, put, used, asked: by, models: { first: "@cf/cloudflare/clef-flash", second: "@cf/cloudflare/clef-2" } };
}
