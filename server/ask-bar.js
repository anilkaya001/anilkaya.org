import { stepStream } from "./stream.js";
import { askedBy } from "../shared/flows-ask-plan.js";
import { lineOf, rowOut, settle } from "../shared/flows-ask-row.js";
import { SAY, SAY_SCHEMA, checkSay, namesFor, parseSay, sayPlaces, sayPrompt } from "../shared/flows-ask-say.js";

export const SAY_TRIES = 2;

export function stopSaid(stop) {
  if (!stop) return "";
  if (stop.code === "index") return stop.fund ? stop.index + " levels are not stored here. Ask in " + stop.fund + " dollars." : "The " + stop.index + " is not stored here, and no fund stands in for it.";
  if (stop.code === "lost") return stop.t + " is not a name the site holds.";
  if (stop.code === "which") return "Which name? Put a ticker in the question.";
  return "";
}

const bare = ({ put, ...fact }) => fact;

export async function sentence({ question, line, facts, table, tickers, told = "", speak, signal }) {
  const places = sayPlaces(facts), out = { answer: null, model: null, guard: null, failure: null, tries: 0 };
  if (!places.size) return out;
  const names = namesFor([...new Set([...tickers, ...[...places.values()].map((x) => x.t)])], table.said), dates = [line, ...facts.map((f) => f.say)].join(" ");
  let refused = null;
  while (out.tries < SAY_TRIES && !signal.aborted) {
    out.tries++;
    const said = await speak(sayPrompt({ question, line, places, told, refused }), { maxTokens: SAY.maxTokens, temperature: SAY.temperature, schema: SAY_SCHEMA });
    if (!said.text) return { ...out, model: said.model || null, failure: said.why || "unreachable" };
    const raw = parseSay(said.text), got = raw === null ? { ok: false, code: "unparsable", why: "it was not the JSON asked for", text: null } : checkSay(raw, { places, names, dates, told });
    await said.settle(got.ok ? { llm: true, guard: null } : { llm: false, guard: "say:" + got.code }, got.ok ? "" : got.why);
    out.model = said.model || null;
    if (got.ok) return { ...out, answer: got.text, guard: { ok: true } };
    out.guard = { ok: false, why: got.code };
    refused = got.why;
  }
  return out;
}

export function askBar({ question, site = false, ctx = null, read, look, speak, onError }) {
  return stepStream(async (step, signal) => {
    const asked = await read(), views = [];
    let row = rowOut(asked.read);
    step({ step: "read", row });
    if (signal.aborted) return {};
    const tools = await look(asked, { site, signal, step: (o) => { views.push(...o.views, ...o.silences.filter((x) => x && x.read).map((x) => ({ kind: x.tool, line: "", read: { t: x.read.t, dates: x.read.dates, near: x.read.exp } }))); row = settle(rowOut(asked.read), views); step({ ...o, row }); } });
    if (tools.also && tools.also.length) row = settle(rowOut(asked.read), views, askedBy(tools.also));
    const stop = asked.read.stop ? { ...asked.read.stop, say: stopSaid(asked.read.stop) } : null, line = lineOf(row.clauses), tickers = asked.read.asks.flatMap((q) => q.names.map((n) => n.t)).filter(Boolean);
    const lead = tools.lead || [], said = site || stop || !speak || lead.length > 1 || signal.aborted ? null : await sentence({ question, line, facts: tools.facts, table: asked.table, tickers, told: lead[0] || views.map((v) => v.line).filter(Boolean)[0] || "", speak, signal });
    return { row, stop, lead, answer: said ? said.answer : null, llm: Boolean(said && said.answer), model: said ? said.model : null, guard: said ? said.guard : null, llmFailure: said ? said.failure : null, site, matched: tools.facts.length, facts: tools.facts.map(bare), tools: { by: tools.by, guard: tools.guard || null, ran: tools.ran, silences: tools.silences }, views: views.length };
  }, { ctx, onError });
}
