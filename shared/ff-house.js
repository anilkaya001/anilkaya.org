import { TEMPLATES, canonicalJson } from "./ff-contract.js";
import { storedBody, compileWire, subjectKindOf, clauseHashOf } from "./ff-grammar.js";
import { wireSentence } from "./ff-sentence.js";
import { astHash } from "./ff-ids.js";
import { metricById } from "./ff-contract.js";

export const HOUSE_EFFECTIVE_SESSION = "2026-12-07";

export const HOUSE_VERSION = 2;

export const PINNED = Object.freeze({
  "h-t01": "21276bdb301265d0c786cb096d6c54a4fd2eac83b068220b32ee96e11ba38375",
  "h-t02": "fc83a7ff118eae107b1414a35e4bdea60b0944a1b0256371c6ca7be81895418f",
  "h-t03": "f3ba47f1e0c0800a08a1bf40ad46e1a01f68977585faaacc29361c0118b44879",
  "h-t04": "ed5683a84cd77f16e9eec29befb6211563cb9c1bd65febbe58f16d507abb3f00",
  "h-t05": "4c9a052280cb4583bdc60ffb4b8dd36c7d9e8d0ee0ffef30de7f07f013f69d6b",
  "h-t06": "49480553dbc2ee030292de401dfef8a24d9657215516b09a7b161f22a7a7a1f7",
  "h-t07a": "9db9da4307f28c905c3865e8e66cb53db7cdbb8e098b274aa7c2bc421f8d9324",
  "h-t07b": "763e7b3e640858ac495ba52bc0f80276d8e75a833824569fbb6f408606e0f0e9",
  "h-t08": "744ef85c4b451310a0d38ee8afbd3fd4412eb5d614bb0bfa5786d16092997a5c",
});

function entryOf(template, id, title, body) {
  const metrics = body.all.map((c) => metricById(c.m));
  const subjectKind = subjectKindOf(metrics);
  const stored = storedBody(body);
  return Object.freeze({
    id,
    version: HOUSE_VERSION,
    effectiveSession: HOUSE_EFFECTIVE_SESSION,
    template: template.id,
    title,
    sentence: wireSentence(body, subjectKind),
    body,
    subjectKind,
    catchup: template.catchup === true,
    astHash: PINNED[id],
    computedHash: astHash(stored),
  });
}

export const HOUSE_WIRES = Object.freeze(
  TEMPLATES.flatMap((t) => {
    if (t.ast === null) return [];
    if (t.variants) return t.variants.map((v) => entryOf(t, v.id, v.sentence, { ...t.ast, all: v.clauses }));
    return [entryOf(t, t.house[0], t.title, t.ast)];
  }),
);

export const houseById = (id) => HOUSE_WIRES.find((w) => w.id === id) || null;

export function compileHouse(entry, over = {}) {
  return compileWire({
    id: entry.id, layer: "house", version: entry.version, body: entry.body, title: entry.title, sentence: entry.sentence,
    catchup: entry.catchup, effectiveSession: entry.effectiveSession, pinned: entry.astHash, ...over,
  });
}

export function houseRows(entry, nowMs) {
  const stored = storedBody(entry.body);
  return {
    wire: {
      id: entry.id, layer: "house", member_id: null, title: entry.title.slice(0, 80), status: "armed", status_at: nowMs,
      current_version: entry.version, origin: null, created_at: nowMs,
    },
    version: {
      wire_id: entry.id, version: entry.version, template: entry.template, cadence: entry.body.cadence, scope_kind: entry.body.scope.kind,
      control: stored.d.control, exp_week: null, clause_hash: clauseHashOf(entry.body), ast_json: canonicalJson(stored), ast_hash: entry.computedHash,
      sentence: entry.sentence, registry_version: stored.d.rv, effective_session: entry.effectiveSession, created_at: nowMs,
    },
  };
}
