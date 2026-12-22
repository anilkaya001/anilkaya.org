import { stepStream } from "./stream.js";
import { followUps } from "../shared/flows-ask-follow.js";
import { askedBy } from "../shared/flows-ask-plan.js";
import { rowOut, settle } from "../shared/flows-ask-row.js";

export function stopSaid(stop) {
  if (!stop) return "";
  if (stop.code === "index") return stop.fund ? stop.index + " levels are not stored here. Ask in " + stop.fund + " dollars." : "The " + stop.index + " is not stored here, and no fund stands in for it.";
  if (stop.code === "lost") return stop.t + " is not a name the site holds.";
  if (stop.code === "which") return "Which name? Put a ticker in the question.";
  return "";
}

const bare = ({ put, ...fact }) => fact;

export function askBar({ question, site = false, ctx = null, read, look, onError }) {
  return stepStream(async (step, signal) => {
    const asked = await read(), views = [];
    let row = rowOut(asked.read), second = null;
    step({ step: "read", row });
    if (signal.aborted) return {};
    const tools = await look(asked, { site, signal, step: ({ facts, ...o }) => {
      views.push(...o.views, ...o.silences.filter((x) => x && x.read).map((x) => ({ kind: x.tool, line: "", read: { t: x.read.t, dates: x.read.dates, near: x.read.exp } })));
      row = settle(rowOut(asked.read), views);
      if (o.lead && !asked.read.stop) second = (followUps({ question, lead: o.lead, views: o.views, facts, asks: asked.read.asks, now: Date.now() })[0] || { say: null }).say;
      step({ ...o, second, row });
    } });
    if (tools.also && tools.also.length) row = settle(rowOut(asked.read), views, askedBy(tools.also));
    const stop = asked.read.stop ? { ...asked.read.stop, say: stopSaid(asked.read.stop) } : null;
    return { row, stop, lead: tools.lead || [], second, site, matched: tools.facts.length, facts: tools.facts.map(bare), tools: { by: tools.by, guard: tools.guard || null, ran: tools.ran, silences: tools.silences }, views: views.length };
  }, { ctx, onError });
}
