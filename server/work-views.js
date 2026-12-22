import { WORK, codeOfPane, paneOfCode } from "../shared/flows-work.js";
import { runTools, toolKeys } from "../shared/flows-ask-tools.js";
import { askToolData } from "./ask-tools.js";
import { storedFrom } from "./store.js";
import { addressOf, openCodes } from "../shared/flows-codes.js";

export const WORK_ROW_CEILING = 51;

const LIVE = "live:", LATER = 60;
const OF_KEY = Object.freeze({
  strips: ["live:strips"], market: ["live:market"], breadth: ["live:breadth"], alerts: ["live:alerts", "flowalerts"], night: ["market"],
  ledger: ["live:alerts", "live:breadth", "flowalerts", "universe"],
});

export const rowsOfKey = (key) => (Object.hasOwn(OF_KEY, key) ? OF_KEY[key] : [key]);
export const rowsOf = (calls) => [...new Set(toolKeys(calls).flatMap(rowsOfKey))].sort();

const liveRow = (r) => ({ payload: r.payload, readAt: Number(r.read_at), session: r.session, cadenceS: Number(r.cadence_s), source: r.source, writer: r.writer, updatedAt: Number(r.updated_at) });

const NOTHING = Object.freeze({ screen: (v) => !(v.rows || []).length, reports: (v) => !(v.later || []).length && (v.days || []).every((d) => !d.n) });
const nothing = (v) => Boolean(v && Object.hasOwn(NOTHING, v.kind) && NOTHING[v.kind](v));

const refused = (code, silence) => ({ code, view: null, silence, rows: [] });

export async function workViews(env, codes, { store, ledgerReader = null, ledgerView = undefined, closed = {}, names = null, open: words = "", now = Date.now() }) {
  const pages = new Map(openCodes(words).map((c) => [c.code, c])), page = (view) => { const [code, t] = (view && view.open && view.open[0]) || []; return code && pages.has(code) ? addressOf(pages.get(code), t || null) : null; };
  const panes = codes.map((code) => ({ code, pane: paneOfCode(code) })), open = panes.filter((p) => p.pane && !Object.hasOwn(closed, p.pane.call.name));
  const ids = rowsOf(open.map((p) => p.pane.call)), got = ids.length ? await store.readDesk(env, ids.filter((k) => !k.startsWith(LIVE)), ids.filter((k) => k.startsWith(LIVE)), now) : { rows: new Map(), clock: null };
  if (got === null) return null;
  const night = async (_, key) => storedFrom(got.rows.get(key)), many = async (_, keys) => new Map(keys.filter((k) => got.rows.has(k)).map((k) => [k, storedFrom(got.rows.get(k))])), of = async (id) => { const r = got.rows.get(id); return r && r.payload ? liveRow(r) : null; };
  const ledger = ledgerReader && ledgerReader({ store: { readMany: many }, ensureFlowsTables: async () => {}, readLiveRows: async (_, asked) => ({ rows: asked.map((k) => got.rows.get(k)).filter(Boolean), clock: got.clock }), view: ledgerView });
  const data = Object.assign(await askToolData(env, toolKeys(open.map((p) => p.pane.call)), { read: night, readMany: many, live: of, ledger, names, now }), { later: LATER });
  return {
    v: WORK.v, now,
    panes: panes.map(({ code, pane }) => {
      if (!pane) return refused(code, "That code opens no pane.");
      if (Object.hasOwn(closed, pane.call.name)) return refused(codeOfPane(pane), closed[pane.call.name]);
      const out = runTools([pane.call], data), got = out.views[0] || null, bare = nothing(got) ? got.line : null, view = bare ? null : got, none = bare ? { say: bare } : out.silences[0] || null;
      return { code: codeOfPane(pane), view, open: page(view), silence: view ? null : none ? none.say : out.facts.length ? out.facts[0].say : "Nothing is stored for this pane.", ...(none && none.read ? { read: none.read } : {}), rows: rowsOf([pane.call]) };
    }),
    rows: Object.fromEntries(ids.filter((k) => got.rows.has(k)).map((k) => [k, Number(got.rows.get(k).updated_at)])),
  };
}
