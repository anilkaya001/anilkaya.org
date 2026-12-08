import * as LEAF from "../../shared/flows-neuron-night.js";
import * as SERVER from "../../server/neuron-night.js";

export const S = "2026-12-08";
export const BUILT = "2026-12-08T22:32:39.104Z";
export const OPEN_NEXT = Date.parse("2026-12-09T14:30:00Z");
export const AT = Date.parse("2026-12-09T01:00:00Z");

export const row = (t, r, o = {}) => ({ t, r, s: 60 - r, nw: false, r0: r, dr: 0, chg: 0.004, netPrem: 1500000, ivr: 0.5, sector: "Technology", ...o });
export const LONG = {
  v: 1, side: "long", status: "ok", sessionDate: S, generatedAt: BUILT,
  rows: [
    row("SYN101", 1, { s: 72, nw: true, r0: null, dr: null, chg: 0.0199, netPrem: 41200000, ivr: 0.94 }),
    row("SYN102", 2, { r0: 2, dr: 0, netPrem: -2400000 }),
    row("SYN103", 3, { r0: 9, dr: 6 }),
    row("SYN104", 4, { r0: 1, dr: -3, sector: "<b>Health</b>" }),
    row("SYN105", 5, { nw: true, r0: null, dr: null }),
    row("SYN107", 7, { r0: 30, dr: 23 }),
    row("SYN109", 9, { r0: 18, dr: 9 }),
    row("SYN112", 12, { r0: 35, dr: 23 }),
    row("SYN116", 16, { r0: 60, dr: 44 }),
    { t: "bad ticker", r: 6 },
    row("SYN101", 30),
  ],
};
export const SHORT = {
  v: 1, side: "short", status: "ok", sessionDate: S, generatedAt: BUILT,
  rows: [
    row("SYS201", 1, { r0: 40, dr: 39 }),
    row("SYS202", 2, { nw: true, r0: null, dr: null }),
    row("SYS203", 3, { r0: 3, dr: 0 }),
    row("SYS204", 4, { nw: null, r0: null, dr: null, netPrem: null, ivr: null }),
    row("SYS208", 8, { r0: 20, dr: 12 }),
    row("SYS213", 13, { r0: 40, dr: 27 }),
  ],
};
export const UNI = {
  v: 1, status: "ok", sessionDate: S, generatedAt: BUILT,
  t: ["SYN101", "SYN103", "SYN104", "SYS201", "SYS203", "SYN107"],
  units: { chg: ["fraction", 1e4], sig: ["fraction", 1e5], ed: ["sessions", 1] },
  cols: { chg: [231, -1200, 50, 10, 0, 300], sig: [1650, 2000, null, 1000, 800, 1500], ed: [1, 3, 0, 9, 4, null] },
  edUnstated: { SYN103: 4, SYN104: 1 }, edUnstatedThrough: 2,
};

export function nightDoc({ at = AT, until = OPEN_NEXT, llm = (i) => i % 3 !== 2, text = null } = {}) {
  const picks = LEAF.nightPicks(LONG, SHORT);
  const notes = picks.map((p, i) => {
    const f = LEAF.nightFacts(p, { session: S, universe: UNI });
    const said = text ? text(i, f) : LEAF.ruleNight(f).text;
    return LEAF.nightNote(f, { text: said, llm: llm(i), model: llm(i) ? "@cf/x/model" : null, guard: llm(i) ? null : "night:refused" }, at);
  });
  return { v: 1, kind: "night", session: S, built: BUILT, until, at, lead: LEAF.leadOf(notes), picks: notes };
}

export function nightView(o = {}, now = AT) {
  const doc = nightDoc(o);
  return SERVER.nightBody({ fingerprint: S + "|" + BUILT, ideas: JSON.stringify(doc) }, { mode: "model", at: now, label: () => "Test Model" });
}
