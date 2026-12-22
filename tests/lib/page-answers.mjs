import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { liveEntry, phaseView } from "../../shared/flows-live-worker.js";
import { phaseAt, expectedNightlySession } from "../../shared/flows-freshness.js";
import { realisticWorld, respondWith } from "./sfc-render-world.mjs";
import { payloadFor as voldeskPayload } from "./voldesk-world.mjs";
import { buildField } from "../../shared/flows-field-layout.js";
import { bodyOf, readingFrom } from "./market-read-world.mjs";

export const NOW = Date.parse("2026-08-24T15:25:00.000Z");
const iso = (ms) => new Date(ms).toISOString();

export function answersFrom(dir, prefix = "p-") {
  let ledgerAnswer = null;

  const emitted = (name) => {
    const flat = path.join(dir, prefix + name.replace(":", "-") + ".json");
    if (existsSync(flat)) return JSON.parse(readFileSync(flat, "utf8"));
    const raw = path.join(dir, prefix + name + ".json");
    return existsSync(raw) ? JSON.parse(readFileSync(raw, "utf8")) : null;
  };

  const liveFile = (key) => emitted("live-" + (key.startsWith("live:") ? key.slice(5) : key));

  const entryFor = (payload) => {
    const f = payload && payload.fresh;
    if (!f) return null;
    return liveEntry({ readAt: Date.parse(f.readAt), session: f.session, cadenceS: f.cadenceS, source: f.source }, Date.parse(f.readAt), NOW, null);
  };

  const nightlyEntry = (p) => {
    if (!p) return { state: "pending", reason: "unpublished", klass: "nightly" };
    const meta = { readAt: Date.parse(p.generatedAt || p.readAt || "2026-08-24T22:00:00Z"), session: p.sessionDate, cadenceS: 86400, source: "actions", klass: "nightly" };
    return liveEntry(meta, meta.readAt, NOW, null);
  };

  const READ = {
    version: 1, status: "fallback", ticker: "NVDA", generated: false, label: "Deterministic reading", model: null, modelName: null, neurons: null, tokens: null,
    provenance: "Deterministic reading: assembled from templates over the dossier's facts.", note: null, why: "cooldown",
    fingerprint: "d1.abc", asOf: iso(NOW), session: "2026-08-24", generatedAt: null, coverage: { ok: 8, partial: 2, withheld: 2, pending: 0 },
    tags: [{ code: "dealer-pinned", label: "Dealers pinning", sentence: "The implied dealer state is pinned on the feed's convention (dealers long calls, short puts).", evidence: ["options.state"] }],
    sections: {
      identity: { text: "NVIDIA designs graphics processors and data-centre accelerators.", cites: [{ id: "identity.description", label: "Company description", display: "profile", asOf: iso(NOW), kind: "identity", grade: 2 }] },
      now: { text: "The last price is $127.40, +1.27% from the previous close.", cites: [{ id: "price.last", label: "Last price", display: "$127.40", asOf: iso(NOW), kind: "price", grade: 3 }] },
      drivers: [{ text: "The implied dealer state is pinned on the feed's convention (dealers long calls, short puts).", cites: [{ id: "options.state", label: "Implied dealer state", display: "pinned", asOf: iso(NOW), kind: "options", grade: 2 }] }],
      tensions: [], watch: [], unknown: [{ text: "Fundamentals are withheld, so nothing is claimed about revenue.", missing: ["fundamentals"] }],
    },
    refused: [],
  };

  function answer(route, u) {
    const q = u.searchParams;
    switch (route) {
      case "board": return emitted("board-" + (q.get("side") || "long"));
      case "market": case "events": case "scoretrack": case "meta": case "flowalerts": case "pulse": case "news":
      case "political": case "positioning": case "unusual": case "movers": case "universe": case "regime": case "ideas": case "focus": case "roster": case "record": case "brief":
        return emitted(route) || { status: "pending" };
      case "field": return buildField({ relations: emitted("relations"), universe: emitted("universe") });
      case "reading": { const night = emitted("market-dossier"); return night ? bodyOf(readingFrom(night), NOW) : { status: "pending", reading: null }; }
      case "sectors": return emitted("sector-trix") || { status: "pending", rows: [] };
      case "sector-premium": return emitted("sector-premium") || { status: "pending", sectors: [] };
      case "card": return emitted("card-" + q.get("t")) || { status: "pending" };
      case "card-x": return emitted("card-x-" + q.get("t")) || { status: "pending" };
      case "hist": return emitted("hist-" + q.get("t")) || { status: "pending" };
      case "flowlab/nightly": return emitted("flowlab-" + q.get("k")) || { status: "pending" };
      case "flowlab/screen": case "flowlab/contract": case "flowlab/name": case "flowlab/group": case "flowlab/lit": case "flowlab/venues":
        return { v: 1, asOf: new Date(NOW).toISOString(), session: null, part: route.slice(8), calls: 1, why: "empty", x: null };
      case "ai-usage": return { spend: { neurons: 4200, cap: 30000, calls: 40 } };
      case "ledger": { ledgerAnswer ||= respondWith(realisticWorld()); return ledgerAnswer(u); }
      case "summary": return { status: "ok", scope: q.get("t") || "", summary: null, ideas: [], tier: "family", code: null, why: "x", read: READ };
      case "lk": {
        const keys = {};
        for (const k of String(q.get("k") || "").split(",")) {
          const p = liveFile("live:" + k);
          keys[k] = p ? { status: "ok", payload: p, updatedAt: Date.parse(p.fresh.readAt), fresh: entryFor(p) } : { status: "pending", fresh: { state: "pending", reason: "unpublished", klass: "market" } };
        }
        return { serverNow: NOW, phase: phaseView(phaseAt(NOW, null)), keys };
      }
      case "now": {
        const keys = {};
        for (const k of String(q.get("k") || "").split(",").filter(Boolean)) {
          const id = k.startsWith("live:") ? k : "live:" + k;
          const p = liveFile(id);
          keys[id] = p ? entryFor(p) : { state: "pending", reason: "unpublished", klass: "market" };
        }
        for (const k of String(q.get("n") || "").split(",").filter(Boolean)) keys[k] = nightlyEntry(emitted(k.replace(":", "-")));
        return { serverNow: NOW, tier1: { at: iso(NOW - 120000), okAt: iso(NOW - 120000), why: null }, clock: null,
          expected: expectedNightlySession(NOW, null), phase: phaseView(phaseAt(NOW, null)), keys };
      }
      case "voldesk": return voldeskPayload("ok");
      default: return null;
    }
  }

  return answer;
}
