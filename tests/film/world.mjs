import { project } from "../../server/routes/flows-macro.js";
import { barsPayload } from "../../shared/flows-bars.js";
import { compactDp, fixedHalfUp, formatScaled } from "../../shared/flows-display-round.js";
import { emitRead, nightlyEmit } from "../lib/nightly-emit.mjs";
import { NOW } from "../lib/page-answers.mjs";
import { extra } from "../lib/sweep-world.mjs";

const HEADLINES = ["Chip makers lead as yields ease", "Treasury auction draws steady demand", "Crude slips on a larger build", "Retail sales beat the median estimate", "Small caps lag for a third session",
  "Dollar firms before the inflation print", "Airlines gain as fuel costs fall", "Regional banks steady after the stress test", "Copper rises on lower stocks", "Drug makers mixed before the rule change"];

const seeded = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export function bridge(seed, from, to, n, size) {
  const r = seeded(seed), w = [0];
  for (let i = 1; i < n; i++) w.push(w[i - 1] + normal(r));
  return w.map((v, i) => { const u = i / (n - 1); return Math.round(from + (to - from) * u + size * (v - w[n - 1] * u) / Math.sqrt(n)); });
}

const read = (key) => emitRead(nightlyEmit(), key);

function tide() {
  const p = structuredClone(read("pulse")), pts = p.tide.points, n = pts.length, end = pts[n - 1];
  const calls = bridge(11, 4e6, end.callPrem, n, 9e7), puts = bridge(29, -2e6, end.putPrem, n, 6e7);
  pts.forEach((q, i) => { q.callPrem = calls[i]; q.putPrem = puts[i]; });
  return p;
}

function news() {
  const p = structuredClone(read("news"));
  p.rows.forEach((q, i) => { q.headline = "Sample: " + HEADLINES[i % HEADLINES.length]; });
  return p;
}

const candles = (t) => { const card = read("card:" + t), c = card && card.panels && card.panels.context; return c && Array.isArray(c.candles) && c.candles.length > 1 ? c.candles : null; };
const signed = (v, d, unit) => (v < 0 ? "\u2212" : "+") + fixedHalfUp(Math.abs(v), d) + unit;

export function reading(t) {
  const card = read("card:" + t), rows = candles(t);
  if (!rows) return null;
  const at = new Date(NOW).toISOString(), last = rows.at(-1)[4], move = (last / rows.at(-2)[4] - 1) * 100, flip = card.zeroGamma, n = card.panels.path && card.panels.path.lead && card.panels.path.lead.n;
  const cite = (id, label, display) => ({ id, label, display, asOf: at, kind: id.split(".")[0], grade: 3 }), line = (text, ...cites) => ({ text, cites });
  const px = cite("price.last", "Last price", "$" + fixedHalfUp(last, 2)), chg = cite("price.chg", "Change from the previous close", signed(move, 2, "%"));
  const drivers = [], tensions = [], watch = [];
  if (Number.isFinite(flip)) {
    const f = cite("options.engine.level.flip", "Gamma flip", "$" + fixedHalfUp(flip, 2)), away = Math.abs(flip / last - 1) * 100, below = flip < last;
    drivers.push(line(`The dealer book is net ${below ? "long" : "short"} gamma here; the flip is ${fixedHalfUp(away, 1)}% ${below ? "below" : "above"}, at ${f.display}.`, f, px));
    watch.push(line(`${below ? "Below" : "Above"} ${f.display} the sign of the book turns.`, f));
  }
  if (n && Number.isFinite(n.persistencePct)) tensions.push(line(`${n.netDelta > 0 ? "Buying" : "Selling"} ran the same way in ${n.persistencePct}% of the session's minutes.`, cite("flow.path", "Minutes that ran with the day", n.persistencePct + "%")));
  return { version: 6, status: "fallback", ticker: t, generated: false, label: "Deterministic reading", model: null, modelName: null, neurons: null, tokens: null, provenance: "Assembled from templates over the dossier's facts.", note: null, why: "off", fingerprint: "film", asOf: at, session: card.sessionDate, generatedAt: null,
    coverage: { ok: 10, partial: 1, withheld: 1, pending: 0 }, tags: [], refused: [], convention: "Every dealer figure is on the feed's convention: dealers long calls, short puts.",
    sections: { identity: null, now: line(`The last price is ${px.display}, ${chg.display} from the previous close.`, px, chg), drivers, tensions, watch, unknown: [] } };
}

function bars(u) {
  const t = u.searchParams.get("t"), rows = candles(t);
  if (!rows || u.searchParams.get("tf") !== "1d") return undefined;
  const data = rows.map(([d, open, high, low, close, volume]) => ({ date: d, start_time: d + "T13:30:00Z", open, high, low, close, volume }));
  return barsPayload({ ticker: t, tf: "1d", body: { data }, readAt: NOW, session: read("card:" + t).sessionDate });
}

export function answer(route, u) {
  const t = u.searchParams.get("t");
  if (route === "bars") return bars(u);
  if (route === "pulse") return tide();
  if (route === "news") return news();
  if (route === "tide-daily") return read("tide-daily") || undefined;
  if (route === "summary" && t) { const r = reading(t); return r ? { status: "ok", scope: t, summary: null, ideas: [], tier: "family", code: null, why: "x", read: r } : undefined; }
  if (route === "macro" && u.searchParams.get("part")) return project(extra("macro", u), u.searchParams.get("part"), u.searchParams.get("sector"));
  return extra(route, u) || undefined;
}

const cell = (h, n, g, hit, ci, mean, meanCi) => ({ h, band: "all", n, g, status: "ok", mean, meanCi, hit, hitCi: ci, beyond: { n: n - 6, g, status: "ok", mean: mean / 2, meanCi: meanCi.map((v) => v - mean / 2), hit: hit - 0.02, hitCi: ci.map((v) => v - 0.02) } });

export function waterfallBodies(day, through) {
  const end = day.rows.at(-1).ts, from = end - 30 * 60000, late = day.rows.filter((r) => r.ts > from), sums = new Map();
  for (const r of late) sums.set(r.t, (sums.get(r.t) || 0) + r.pc);
  const [name, cents] = [...sums].sort((a, b) => b[1] - a[1])[0], calls = late.filter((r) => r.r === "c").length;
  const text = `${late.length} prints passed the flag line in thirty minutes, ${calls} of them calls. ${name} carried ${formatScaled(cents / 100, compactDp, "$")} of the premium.`;
  return {
    "/api/flows/neuron-live": JSON.stringify({ v: 1, mode: "model", status: "ok", session: day.meta.session, sent: 1, asOf: end, notes: [{ at: Date.now(), from, to: end, n: late.length, text, llm: false }] }),
    "/api/flows/fall-record": JSON.stringify({ v: 1, sessions: 14, through, minSessions: 10, cells: [cell(0, 118, 14, 0.53, [0.45, 0.61], 0.09, [-0.11, 0.29]), cell(1, 104, 13, 0.55, [0.46, 0.63], 0.14, [-0.1, 0.38]), cell(5, 61, 9, 0.52, [0.4, 0.64], 0.08, [-0.4, 0.56])] }),
  };
}
