import { fakeD1 } from "./d1-fake.mjs";
import { LABELS } from "./judge-recorded.mjs";
import { appendStripSeries, shapeStrips } from "../../shared/flows-live.js";
import { buildUniverse } from "../../shared/flows-cross.js";

export const SECOND = "@cf/cloudflare/clef-2";
export const FIRST = "@cf/cloudflare/clef-flash";
export const JUDGE_ENV = Object.freeze({
  FLOWS_JUDGE: "on", FLOWS_JUDGE_MODEL: SECOND, FLOWS_JUDGE_NEURONS: "21818,0", FLOWS_JUDGE_FIRST_MODEL: FIRST, FLOWS_JUDGE_FIRST_NEURONS: "3455,0",
  FLOWS_ASK_MODEL: "@cf/zai-org/glm-4.7-flash", FLOWS_ASK_NEURONS: "5500,36400",
});

export const T = (iso) => Date.parse(iso);

export const headline = (iso, text, more = {}) => ({ headline: text, source: "room", createdAt: new Date(T(iso)).toISOString(), createdAtMs: T(iso), major: false, sentiment: null, tickers: [], tags: [], ...more });

const spread = (options, pick, top) => Object.fromEntries(options.map((o) => [o, o === pick ? top : (1 - top) / (options.length - 1)]));

export const isTurned = (request) => {
  const [id, q] = Object.entries(request.questions)[0];
  return Object.keys(q.criteria)[0] === (id.endsWith(".kind") ? "other" : "unrelated");
};

export function scripted(told) {
  return (model, input) => {
    const turned = isTurned(input), answers = {};
    for (const [id, q] of Object.entries(input.questions)) {
      const what = id.slice(3), options = q.type === "choice" ? Object.keys(q.criteria) : null;
      const text = input.state.headlines ? input.state.headlines.h1.headline : input.state.h1, held = told.kind.get(text) || {}, x = turned && held.again ? { ...held, ...held.again } : held;
      if (what === "kind") {
        const pick = x.kind || "other", top = x.top ?? 0.94;
        answers[id] = { type: "choice", choice: pick, probabilities: spread(options, pick, top), confidence: top };
      } else if (what === "weight") {
        const w = x.weight ?? 0.4, low = Math.min(2, Math.floor(w)), p = [0, 0, 0, 0];
        p[low] = 1 - (w - low);
        p[low + 1] = w - low;
        answers[id] = { type: "score", score: w, probabilities: Object.fromEntries(p.map((v, i) => [String(i), v])), confidence: Math.max(...p) };
      } else {
        const about = (turned && told.turned.get(text)) || told.about.get(text), said = about ? about[what] ?? "unrelated" : 0.96, p = typeof said === "number" ? said : 0.03;
        const rest = said === "mention" ? { mention: 0.95, unrelated: 0.02 } : { mention: 0.3 * (1 - p), unrelated: 0.7 * (1 - p) }, probabilities = Object.fromEntries(options.map((o) => [o, o === "subject" ? p : rest[o]]));
        const choice = options.reduce((m, o) => (probabilities[o] > probabilities[m] ? o : m));
        answers[id] = { type: "choice", choice, probabilities, confidence: probabilities[choice] };
      }
    }
    return { model: input.model, answers, usage: { input_tokens: 69 + Math.ceil(JSON.stringify(input.state).length / 4) + 60 * Object.keys(input.questions).length, output_tokens: 0 } };
  };
}

export function judgeWorld(M, { env: extra = {}, latencyMs = 0 } = {}) {
  const f = fakeD1({ latencyMs }), calls = [], kept = [], failed = [], told = { kind: new Map(), about: new Map(), turned: new Map(), turn: null };
  const world = { f, calls, told, kept, failed, clock: 0 }, reply = scripted(told);
  let holds = 0, running = 0;
  world.most = 0;
  const env = { ...JUDGE_ENV, DB: f.D1, ...extra };
  env.AI = extra.AI === null ? undefined : { run: async (model, input) => {
    calls.push({ model, input: JSON.parse(JSON.stringify(input)) });
    world.most = Math.max(world.most, ++running);
    try {
      await null;
      if (told.turn) { const out = await told.turn(model, input, calls.length, reply); if (out !== undefined) return out; }
      return reply(model, input);
    } finally { running--; }
  } };
  const meter = M.meter.createMeter(env, { part: M.ai.AI_JUDGE_SHARE, now: () => world.clock, id: () => "h" + String(++holds).padStart(6, "0"), ensureFlowsTables: async () => {}, broken: () => false, fail: (e) => failed.push(String(e.message)) });
  const deps = { ai: () => M.ai.cappedAi(env, meter), now: () => world.clock, ensureFlowsTables: async () => {}, failed: (e) => failed.push(String(e.message)) };
  const ask = env.AI ? (surface, model, request) => M.calls.aiDecide(env, deps, { surface, model, request, keep: (p) => kept.push(p) }) : null;
  const all = (sql, ...args) => f.db.prepare(sql).all(...args).map((r) => ({ ...r }));

  Object.assign(world, {
    env, ask, all,
    names: (body = LABELS.names) => f.put("names", { v: 1, ...body, lg: body.t.map(() => null), d: body.t.map(() => "2026-12-01") }, 1),
    news: (rows, at, session = new Date(at).toISOString().slice(0, 10), more = {}) => f.live("live:news", { v: 1, key: "live:news", session, status: rows.length ? "ok" : "quiet", rows, ...more }, at, session),
    nightlyNews: (rows, at) => f.put("news", { v: 1, rows }, at),
    universe(session, moves, { at = T(session + "T22:30:00Z"), reports = {}, behind = {} } = {}) {
      const list = Object.keys(moves), rows = LABELS.names.t.map((t, i) => ({ ticker: t, sector: LABELS.names.sec[i], marketcap: String(1e11 - i * 1e8), prev_close: "100", close: String(100 * (1 + ((moves[t] || {}).nightly ?? 0))),
        ...(reports[t] ? { next_earnings_date: reports[t][0], er_time: reports[t][1] } : {}) }));
      const body = buildUniverse(rows, { sessionDate: session, generatedAt: new Date(at).toISOString(), sigma: new Map(LABELS.names.t.map((t) => [t, { s: list.includes(t) ? moves[t].usual : 0.02, f2: 6, f3: 1 }])) });
      body.units.rd = ["sessions", 1];
      body.cols.rd = body.t.map((t) => (behind[t] === undefined ? null : behind[t]));
      body.rdBasis = { unstated: {} };
      f.put("universe", body, at);
      return body;
    },
    strips(session, at, prices, more = {}) {
      const rows = Object.entries(prices).map(([t, [prev, px]]) => ({ ticker: t, date: session, prev_close: String(prev), close: String(px), quote_time: new Date(at - 2000).toISOString() }));
      const body = shapeStrips({ data: rows }, { at, session, names: Object.keys(prices), writer: "worker@rth" });
      f.live("live:strips", { ...body, ...more }, at, session);
      world.series = appendStripSeries(world.series || null, body, { at, session, writer: "worker@rth" });
      f.live("live:strips:series", world.series, at, session);
      return body;
    },
    relations: (betas, r2 = {}) => f.put("relations", { v: 1, t: Object.keys(betas), bm: Object.values(betas).map((b) => Math.round(b * 100)), r2: Object.keys(betas).map((t) => Math.round((r2[t] ?? 0.36) * 100)) }, 1),
    async fire(at, more = {}) {
      world.clock = at;
      const t0 = f.trips.length, c0 = calls.length;
      const out = await M.tick.judgeTick(env, at, { ask, now: () => world.clock, ...more });
      return { ...out, trips: f.trips.length - t0, calls: calls.slice(c0), rowsRead: f.rowsRead(t0), written: f.written(t0) };
    },
    view() { const r = all("SELECT ideas FROM flows_neuron WHERE scope = 'headlines'")[0]; return r ? M.view.readView(r.ideas) : null; },
    body: (now = world.clock) => M.view.viewBody(world.view(), now),
    heads: () => all("SELECT * FROM flows_headline ORDER BY id"),
    spent: () => all("SELECT coalesce(sum(milli), 0) AS m FROM flows_ai_meter")[0].m / 1000,
  });
  return world;
}

export const steps = (calls) => {
  const out = {};
  for (const c of calls) {
    const k = (c.model === SECOND ? "2" : "1") + (Object.keys(c.input.questions)[0].endsWith(".kind") ? "weigh" : "names") + (isTurned(c.input) ? " again" : "");
    out[k] = (out[k] || 0) + 1;
  }
  return out;
};

export const textOf = (c) => (c.input.state.headlines ? c.input.state.headlines.h1.headline : c.input.state.h1);
