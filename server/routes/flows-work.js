import { HttpError, json, readJSON, requireSameOrigin } from "../http.js";
import { PLACES_ONLY, WORK, tickerOf } from "../../shared/flows-work.js";
import { LAYOUT, heardRow, isQuestion, layoutCodes, layoutOfRead, mutedOf, saidOf, shownRow, spokenName, strangersIn, typedBy } from "../../shared/flows-work-rule.js";
import { rowOut, stopSaid } from "../../shared/flows-ask-row.js";
import { memberAllowed } from "../../shared/flows-access.js";

export const workMode = (env) => {
  const raw = String((env && env.FLOWS_WORK) || "owner").trim().toLowerCase();
  return raw === "on" || raw === "off" ? raw : "owner";
};

export const workOpen = (env, owner) => {
  const mode = workMode(env);
  return mode === "on" || (mode === "owner" && owner === true);
};

export function flowsWorkRows(deps) {
  const { store, isOwner = () => false, macroOn = () => false, openWords = () => "", askNames = async () => null, readAsked = null, askLayout = null, views: readViews, floodPeriodS = 60, now = Date.now } = deps;

  const gate = ({ env, session }) => {
    if (!workOpen(env, isOwner(env, session && session.username))) throw HttpError.of("work_off");
  };

  const CLOSED = "Macro is closed for this account.";

  const views = async (rc) => {
    const { request, env, session } = rc;
    gate(rc);
    requireSameOrigin(request);
    const body = await readJSON(request), codes = body.panes;
    if (!Array.isArray(codes) || !codes.length || codes.length > WORK.asked || !codes.every((c) => typeof c === "string" && c.length > 0 && c.length <= WORK.code)) throw HttpError.of("invalid_panes");
    const owner = isOwner(env, session && session.username), closed = macroOn(env, owner) ? {} : { rates: CLOSED, cross: CLOSED };
    const out = await readViews(env, codes, { store, closed, names: await askNames(env).catch(() => null), open: openWords(env, session && session.username, owner), now: now() });
    if (out === null) throw HttpError.of("store_unreadable");
    return json(out, 200, { "Cache-Control": "no-store" });
  };

  const none = (note, more = {}) => ({ v: WORK.v, by: "none", panes: [], note, ...more });

  const layout = async (rc) => {
    const { request, env, session } = rc;
    gate(rc);
    requireSameOrigin(request);
    const body = await readJSON(request), subject = tickerOf(body.subject), text = typeof body.text === "string" ? spokenName(body.text.trim(), subject) : "";
    if (!text || body.text.length > LAYOUT.text) throw HttpError.of("invalid_sentence");
    const owner = isOwner(env, session && session.username), asked = await readAsked(env, text, subject), table = asked.table, today = asked.read.today;
    const known = (t) => !table || !table.size || table.at.has(t), closed = macroOn(env, owner) ? {} : { rates: CLOSED, cross: CLOSED };
    const typed = typedBy(text, asked.read, { subject, today, known }), heard = heardRow(rowOut(asked.read));
    const strangers = typed ? [] : strangersIn(text, asked.read, { subject, today, known });
    let got = typed ? { panes: typed, by: "code", topic: null, lost: [], over: [] } : strangers.length ? { panes: [], by: "reader", topic: null, lost: strangers, over: [] } : layoutOfRead(asked.read, text, { known }), model = null, guard = null;
    if (!got && isQuestion(asked.read)) return json(none("That is a question for the Neuron.", { ask: true, row: heard }), 200, { "Cache-Control": "no-store" });
    if (!got && askLayout && !asked.read.stop) {
      if (!(await memberAllowed(env.AI_ASK, session))) throw HttpError.of("rate_limited", "Ten sentences a minute is the limit.", { "Retry-After": String(floodPeriodS) });
      const said = await askLayout(env, text, subject, { known, today });
      guard = said.guard || null;
      model = said.model || null;
      if (said.panes && said.panes.length) got = { panes: said.panes, by: "model", topic: null, lost: [], over: [] };
    }
    const place = PLACES_ONLY.includes(text.toUpperCase()) ? text.toUpperCase() + " is a page; no pane shows it." : null, lost = place || (got ? saidOf(got) : null);
    if (!got || !got.panes.length) return json(none(lost || stopSaid(asked.read.stop) || "No pane answers that sentence.", { row: heard, guard }), 200, { "Cache-Control": "no-store" });
    const row = got.by === "code" ? null : shownRow(heard, got.panes, { topic: got.topic });
    let codes = layoutCodes(got.panes), note = lost;
    const read = (list) => readViews(env, list, { store, closed, names: table, open: openWords(env, session && session.username, owner), now: now() });
    let views = await read(codes);
    if (views === null) throw HttpError.of("store_unreadable");
    const told = new Set(), once = views.panes.map((p) => Boolean(p.view) || (!told.has(p.silence) && Boolean(told.add(p.silence))));
    if (once.includes(false)) { codes = codes.filter((_, i) => once[i]); views = { ...views, panes: views.panes.filter((_, i) => once[i]) }; }
    const muted = got.by === "code" ? null : mutedOf(codes, views.panes);
    if (muted) {
      const more = muted.add ? await read([muted.add]) : null, held = more && more.panes[0].view ? more : null;
      codes = [...muted.keep.map((i) => codes[i]), ...(held ? [muted.add] : [])];
      views = { ...views, panes: [...muted.keep.map((i) => views.panes[i]), ...(held ? held.panes : [])], rows: { ...views.rows, ...(held ? held.rows : {}) } };
      note = note || muted.said;
    }
    const first = views.panes[0];
    if (!first.view && /^ECON\./.test(codes[0])) {
      const all = codes[0].replace(/^ECON\.[A-Z]+/, "ECON"), next = await read([all]);
      if (next && next.panes[0].view) { note = first.silence; codes = [all, ...codes.slice(1)]; views = { ...views, panes: [next.panes[0], ...views.panes.slice(1)], rows: { ...views.rows, ...next.rows } }; }
    }
    return json({ v: WORK.v, by: got.by, panes: codes, row, note, guard, model, views }, 200, { "Cache-Control": "no-store" });
  };

  return [{ id: "work-layout", path: "/api/flows/layout", methods: ["POST"], auth: "flows", handler: layout }, { id: "work-views", path: "/api/flows/views", methods: ["POST"], auth: "flows", handler: views }];
}
