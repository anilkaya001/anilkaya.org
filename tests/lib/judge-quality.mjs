import { brier, reliability, wilson } from "../../shared/flows-stats.js";
import { LABELS, REPLIES, alone, answersOf } from "./judge-recorded.mjs";

export const MODELS = Object.freeze(["clef-2", "clef-flash"]);
export const HALVES = Object.freeze(["tune", "test"]);

const RATE = Object.freeze({ "clef-2": 21818, "clef-flash": 3455 });
const share = (k, n) => (n ? k / n : null);

export function rank(pos, neg) {
  if (!pos.length || !neg.length) return null;
  let n = 0;
  for (const p of pos) for (const q of neg) n += p > q ? 1 : p === q ? 0.5 : 0;
  return n / (pos.length * neg.length);
}

export function calibration(pairs) {
  const ps = pairs.map(([p]) => p), ys = pairs.map(([, y]) => (y ? 1 : 0)), r = reliability(ps, ys, { bins: 10 });
  const bins = Array.from({ length: 10 }, (_, i) => {
    const inside = pairs.filter(([p]) => Math.min(9, Math.floor(p * 10)) === i);
    return { n: inside.length, said: inside.length ? inside.reduce((s, [p]) => s + p, 0) / inside.length : null, was: share(inside.filter(([, y]) => y).length, inside.length) };
  });
  return { n: pairs.length, brier: brier(ps, ys), gap: bins.reduce((s, b) => s + (b.n ? b.n * Math.abs(b.said - b.was) : 0), 0) / pairs.length, bins, table: r };
}

export const between = (k, n) => { const w = n ? wilson(k / n, n) : null; return w ? [w.lo ?? w[0], w.hi ?? w[1]] : null; };

export const hits = (tp, fp, fn) => ({ tp, fp, fn, precision: share(tp, tp + fp), recall: share(tp, tp + fn), pi: between(tp, tp + fp), ri: between(tp, tp + fn) });

const cost = (list) => { const whole = list.filter((r) => !r.cut), rows = whole.reduce((n, r) => n + r.rows.length, 0), tokens = whole.reduce((s, r) => s + r.tokens, 0); return { rows, tokens, each: tokens / rows, neurons: whole.reduce((s, r) => s + r.tokens * RATE[r.m] / 1e6, 0) }; };

const picked = (R, step, m, halves) => R.list.filter((r) => r.step === step && r.m === m && halves.includes(r.half));

function tally(rows) {
  let tp = 0, fp = 0, fn = 0;
  const wrong = [];
  for (const [h, held, open = []] of rows) {
    const about = h.a || [], either = h.m || [];
    for (const t of held) if (about.includes(t)) tp++; else if (!either.includes(t)) { fp++; wrong.push([h.id, t, "held"]); }
    for (const t of about) if (!held.includes(t) && !open.includes(t)) { fn++; wrong.push([h.id, t, "missed"]); }
  }
  return { ...hits(tp, fp, fn), wrong };
}

export function ofNames(M, R, m, halves = HALVES) {
  const list = picked(R, "names", m, halves), pairs = [], plain = [], once = [];
  let near = 0;
  for (const r of list) r.rows.forEach((h, i) => {
    const first = M.judge.readNames(answersOf(r.said, i), h);
    for (const n of first) if (!(h.m || []).includes(n.t)) pairs.push([n.p, (h.a || []).includes(n.t)]);
    plain.push([h, M.judge.settleNames(first, first).names]);
    const s = M.judge.settleNames(first);
    once.push([h, s.names, s.unsure]);
    near += first.some(M.judge.nearName);
  });
  const right = pairs.filter(([, y]) => y).map(([p]) => p), others = pairs.filter(([, y]) => !y).map(([p]) => p);
  return { ...tally(plain), rows: plain.length, sure: tally(once), near, auc: rank(right, others), calibration: calibration(pairs), cost: cost(list) };
}

const weighed = (M, R, m, halves) => new Map(picked(R, "weights", m, halves).flatMap((r) => r.rows.map((h, i) => [h.id, M.judge.readWeight(answersOf(r.said, i))])));

const inBand = (h, level) => Math.max(1, level) >= Math.max(1, h.w[0]) && Math.max(1, level) <= Math.max(1, h.w[1]);

export function scoredKinds(M, R, got) {
  const pairs = [], heavy = [], light = [];
  let any = 0, first = 0, band = 0, near = 0, sureKind = 0, sureKindRight = 0, sureLevel = 0, sureLevelRight = 0;
  for (const [id, x] of got) {
    const h = R.heads.get(id), right = h.k.includes(x.kind), level = inBand(h, M.judge.levelOf(x.mean)), s = M.judge.settleWeight(x);
    any += right;
    first += h.k[0] === x.kind;
    band += level;
    near += M.judge.nearEdge(x);
    if (s.kind !== null) { sureKind++; sureKindRight += right; }
    if (s.level !== null) { sureLevel++; sureLevelRight += level; }
    pairs.push([x.top, right]);
    if (h.w[0] >= 2) heavy.push(x.mean);
    if (h.w[1] <= 1) light.push(x.mean);
  }
  const n = got.size;
  return { n, any: any / n, first: first / n, band: band / n, kindI: between(any, n), bandI: between(band, n), near, sureKind, sureKindRight, sureLevel, sureLevelRight, auc: rank(heavy, light), heavy: heavy.length, light: light.length, calibration: calibration(pairs) };
}

export function ofWeights(M, R, m, halves = HALVES) {
  const got = weighed(M, R, m, halves);
  return { ...scoredKinds(M, R, got), cost: cost(picked(R, "weights", m, halves)) };
}

export function ofTriage(M, R, halves = HALVES) {
  const small = weighed(M, R, "clef-flash", halves), large = weighed(M, R, "clef-2", halves), last = new Map();
  let again = 0, heavy = 0, kept = 0;
  for (const [id, x] of small) {
    const up = M.judge.asksLarge(x);
    again += up;
    if (R.heads.get(id).w[0] >= 2) { heavy++; kept += up; }
    last.set(id, up ? large.get(id) : x);
  }
  return { ...scoredKinds(M, R, last), again: again / small.size, heavy, kept };
}

export function ofSentences(M, R, m, halves = HALVES) {
  const list = picked(R, "prose", m, halves), pairs = [];
  let tp = 0, fp = 0, fn = 0;
  const wrong = [];
  for (const r of list) M.judge.readGuard(r.said.answers, r.rows.map((x) => x.s)).forEach((x, i) => {
    const bad = r.rows[i].c !== "fine";
    pairs.push([x.p, bad]);
    if (x.refused && bad) tp++;
    else if (x.refused) { fp++; wrong.push([r.rows[i].id, "refused"]); }
    else if (bad) { fn++; wrong.push([r.rows[i].id, "passed"]); }
  });
  return { ...hits(tp, fp, fn), n: pairs.length, wrong, auc: rank(pairs.filter(([, y]) => y).map(([p]) => p), pairs.filter(([, y]) => !y).map(([p]) => p)), calibration: calibration(pairs), cost: cost(list) };
}

export function ofStories(M, R) {
  const rows = LABELS.headlines.map((h) => ({ st: h.st, ...M.story.tellingOf({ id: h.id, text: h.h, at: 0, kind: h.k[0], names: h.a || [] }, (h.a || []).map((t) => R.table.said.get(t))) }));
  const out = { right: 0, wrong: [], missed: [] };
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j], same = Boolean(a.st) && a.st === b.st, got = M.story.sameStory(a, b) > 0;
    if (same && got) out.right++;
    else if (same) out.missed.push([a.id, b.id]);
    else if (got) out.wrong.push([a.id, b.id]);
  }
  return out;
}

export async function ofAlone(M) {
  const A = alone(M), said = (t) => A.table.said.get(t) || null, rows = [], out = { n: 0, kind: 0, kindRight: 0, level: 0, levelRight: 0, asks: 0, wrong: [] };
  for (const id of A.ids) {
    const h = A.heads.get(id), x = await M.tick.judgeRow({ id, text: h.h, c: h.c, wire: h.wire, notice: h.notice }, { put: A.put, models: A.models, said });
    out.n++;
    if (!x) { out.wrong.push([id, "no answer"]); continue; }
    rows.push([h, x.names, x.unsure]);
    if (x.kind !== null) { out.kind++; out.kindRight += h.k.includes(x.kind); if (!h.k.includes(x.kind)) out.wrong.push([id, x.kind]); }
    if (x.level !== null) { out.level++; out.levelRight += inBand(h, x.level); if (!inBand(h, x.level)) out.wrong.push([id, x.level]); }
  }
  const list = [...A.asked.values()];
  return { ...out, names: tally(rows), requests: list.length, used: A.used.size, tokens: list.reduce((s, r) => s + r.tokens, 0), neurons: list.reduce((s, r) => s + r.tokens * RATE[r.m] / 1e6, 0) };
}

const f = (x, d = 3) => (x === null || x === undefined ? "none" : x.toFixed(d));
const pct = (i) => (i ? `${f(i[0], 2)} to ${f(i[1], 2)}` : "none");

export async function report(M, R) {
  const out = [];
  for (const m of MODELS) for (const h of HALVES) {
    const n = ofNames(M, R, m, [h]), w = ofWeights(M, R, m, [h]);
    out.push(`${m} ${h}: names precision ${f(n.precision)} (${pct(n.pi)}), recall ${f(n.recall)} (${pct(n.ri)}), ${n.tp} right, ${n.fp} wrong, ${n.fn} missed, ${n.near} of ${n.rows} near a boundary, rank ${f(n.auc, 4)}, Brier ${f(n.calibration.brier, 4)}`);
    out.push(`${m} ${h}: kind right ${f(w.any)} (${pct(w.kindI)}), class in its band ${f(w.band)} (${pct(w.bandI)}), ${w.near} of ${w.n} near a boundary, at once ${w.sureKindRight} of ${w.sureKind} kinds and ${w.sureLevelRight} of ${w.sureLevel} classes right, heavy over light ${f(w.auc)}`);
  }
  for (const h of HALVES) {
    const t = ofTriage(M, R, [h]), s = ofSentences(M, R, "clef-flash", [h]);
    out.push(`triage ${h}: to the larger model ${f(t.again)}, heavy kept ${t.kept} of ${t.heavy}, kind right ${f(t.any)}, class in its band ${f(t.band)}, heavy over light ${f(t.auc)}`);
    out.push(`sentences ${h}, clef-flash: caught ${s.tp} of ${s.tp + s.fn}, refused wrongly ${s.fp} of ${s.n - s.tp - s.fn}, rank ${f(s.auc)}, ${f(s.cost.neurons / s.cost.rows, 2)} neurons a sentence`);
  }
  const a = await ofAlone(M);
  out.push(`one headline a request, ${a.n} held-out headlines: names ${a.names.tp} right, ${a.names.fp} wrong, ${a.names.fn} missed; kind given ${a.kind}, right ${a.kindRight}; class given ${a.level}, right ${a.levelRight}; ${a.requests} requests, ${f(a.requests / a.n, 1)} and ${f(a.neurons / a.n, 1)} neurons a headline`);
  const line = (name, c) => `${name}: ${c.n} answers, gap ${f(c.gap)}, ` + c.bins.map((b, i) => (b.n ? `${i}0s ${f(b.said, 2)}/${f(b.was, 2)} of ${b.n}` : null)).filter(Boolean).join("; ");
  for (const m of MODELS) out.push(line(`calibration of names, ${m}`, ofNames(M, R, m).calibration), line(`calibration of kinds, ${m}`, ofWeights(M, R, m).calibration));
  out.push(line("calibration of sentences, clef-flash", ofSentences(M, R, "clef-flash").calibration));
  return out;
}

export const requestsOf = () => REPLIES.requests.length;
