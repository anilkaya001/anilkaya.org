import { recordOf, sessionsTo } from "./book-world.mjs";

const fitted = (e) => ({ expiry: e[0], T: e[1], sessions: 1, hSessions: 1, forward: { F: e[2], D: e[3] }, smile: e[7] === null
  ? { method: "flat", n: 2, twoSided: 2, atmIv: e[5], params: { iv: e[5] }, kq: e[6] }
  : { method: "essvi", n: 24, twoSided: 24, fitInTwoSided: 1, rmseIvPts: 0.3, atmIv: e[5], params: { a: e[7][0], b: e[7][1], rho: e[7][2], m: e[7][3], sigma: e[7][4] }, kq: e[6], dk: 0.02 } });

export function cardOf(rec, { ideas = [], structures = [] } = {}) {
  const dates = sessionsTo(rec.at, rec.c.length);
  return {
    ticker: rec.t, sessionDate: rec.at, sector: rec.sec,
    engine: {
      asOf: rec.at, spot: rec.px, expiries: rec.ex.map(fitted), event: rec.ev && rec.ev.d ? { date: rec.ev.d, jq: rec.ev.j } : null,
      pLaw: rec.g ? { params: { omega: rec.g[0], alpha: rec.g[1], beta: rec.g[2], sigma2Next: rec.g[3] }, grade: rec.g[4] } : null, ideas, structures,
    },
    panels: { context: { status: "ok", candles: rec.c.map((c, i) => [dates[i], c, c, c, c, 1000]).filter((x) => x[4]), breaks: [] } },
  };
}

export const extraOf = (rec, events = []) => ({
  ticker: rec.t, sessionDate: rec.at, ivDyn: rec.v ? { status: "ok", spotVolCorr: rec.v[0], volOfVolRel: rec.v[1], phi: rec.v[2], iv: rec.v[3] } : { status: "quiet" },
  term: { expiries: [...rec.ex.map((e) => ({ expiry: e[0], iv: e[5] })), ...rec.xt.map(([expiry, iv]) => ({ expiry, iv }))], eventMove: null },
  earnings: { next: rec.ev && rec.ev.d ? { d: rec.ev.d, when: rec.ev.w, confirmed: rec.ev.ok } : null, events },
  vx: { parts: { dividends: { at: rec.at, rv: 1, x: !rec.dv ? { none: true } : rec.dv.k === "declared" ? { none: false, nextEx: rec.dv.d } : { none: false, nextEx: null, expected: { from: rec.dv.d, to: rec.dv.to } } } } },
});

export function storedWorld(records, { ideas = null, covered = [], logos = {}, cards = {} } = {}) {
  const listed = records.filter((r) => r.t !== "SPY"), vol = (r) => (r.u ? [5000, Math.round(5000 * r.u)] : [null, null]);
  const out = {
    universe: { v: 1, sessionDate: records[0].at, t: [...listed.map((r) => r.t), ...covered], units: {}, cols: { iv30: [...listed.map((r) => vol(r)[0]), ...covered.map(() => null)], iv30p: [...listed.map((r) => vol(r)[1]), ...covered.map(() => null)] } },
    roster: { sessionDate: records[0].at, depth: { SPY: "index" } },
    relations: { sessionDate: records[0].at, t: records.filter((r) => r.b !== null).map((r) => r.t), bm: records.filter((r) => r.b !== null).map((r) => Math.round(r.b * 100)), r2: records.filter((r) => r.b !== null).map((r) => Math.round((r.r2 || 0) * 100)) },
  };
  for (const r of records) { out["card:" + r.t] = cardOf(r, cards[r.t]); out["card-x:" + r.t] = extraOf(r, r.events || []); }
  for (const [t, b64] of Object.entries(logos)) out["logo:" + t] = { v: 1, ticker: t, type: "image/webp", b64 };
  if (ideas) out.ideas = { sessionDate: records[0].at, rows: ideas };
  return out;
}

export { recordOf };
