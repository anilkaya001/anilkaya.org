export const TIMINGS = Object.freeze(["ttfb", "fcp", "lcp", "apiDone", "domQuiet", "tbt", "scriptMs", "layoutMs"]);
export const BYTES_TOLERANCE = 0.01;

export function median(values) {
  const xs = values.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = xs.length >> 1;
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

export const spread = (values) => {
  const xs = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  return xs.length ? { med: median(xs), min: Math.min(...xs), max: Math.max(...xs), n: xs.length } : { med: null, min: null, max: null, n: 0 };
};

export function summarise(runs) {
  const good = runs.filter(Boolean);
  const first = good[0] || null;
  const timings = Object.fromEntries(TIMINGS.map((k) => [k, spread(good.map((r) => r[k]))]));
  const bytes = good.map((r) => r.bytes);
  const stableRequests = good.every((r) => r.requests === first.requests && r.cached === first.cached);
  const stableBytes = good.every((r) => Math.abs(r.bytes - first.bytes) <= BYTES_TOLERANCE * Math.max(1, first.bytes));
  const kinds = {};
  for (const r of good) for (const [k, v] of Object.entries(r.byKind)) { (kinds[k] ||= { n: [], bytes: [] }); kinds[k].n.push(v.n); kinds[k].bytes.push(v.bytes); }
  return {
    runs: good.length,
    status: first ? first.status : null,
    settled: good.every((r) => r.settled),
    stable: stableRequests && stableBytes,
    timings,
    requests: first ? first.requests : null,
    cached: first ? first.cached : null,
    failed: good.reduce((m, r) => Math.max(m, r.failed), 0),
    bytes: median(bytes),
    byKind: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, { n: median(v.n), bytes: median(v.bytes) }])),
    apiCalls: first ? first.api.length : null,
    api: first ? first.api.map((a) => ({ path: a.path, start: Math.round(a.start), end: a.end === null ? null : Math.round(a.end), bytes: a.bytes, status: a.status })) : [],
    wire: first ? first.wire.map((w) => ({ path: w.path, kind: w.kind, start: Math.round(w.start), end: w.end === null ? null : Math.round(w.end), bytes: w.bytes })) : [],
    d1Trips: median(good.map((r) => (r.server ? r.server.d1Trips : null))),
    d1RowsRead: median(good.map((r) => (r.server ? r.server.d1RowsRead : null))),
    d1RowsWritten: median(good.map((r) => (r.server ? r.server.d1RowsWritten : null))),
    workerMs: median(good.map((r) => (r.server ? r.server.workerMs : null))),
    heapMB: median(good.map((r) => r.heapMB)),
    nodes: first ? first.nodes : null,
    cls: median(good.map((r) => r.cls)),
    errors: [...new Set(good.flatMap((r) => r.errors))],
  };
}

const ms = (v) => (v === null || v === undefined ? "—" : String(Math.round(v)));
const kb = (v) => (v === null || v === undefined ? "—" : (v / 1024).toFixed(1));

export const COLUMNS = Object.freeze([
  ["page", (r) => r.id],
  ["requests", (r) => `${r.s.requests ?? "—"}${r.s.cached ? ` (+${r.s.cached} cached)` : ""}`],
  ["KB on the wire", (r) => kb(r.s.bytes)],
  ["API calls", (r) => String(r.s.apiCalls ?? "—")],
  ["store trips", (r) => ms(r.s.d1Trips)],
  ["rows read", (r) => ms(r.s.d1RowsRead)],
  ["first byte", (r) => ms(r.s.timings.ttfb.med)],
  ["first paint", (r) => ms(r.s.timings.fcp.med)],
  ["largest paint", (r) => ms(r.s.timings.lcp.med)],
  ["data in", (r) => ms(r.s.timings.apiDone.med)],
  ["page quiet", (r) => (r.s.settled ? ms(r.s.timings.domQuiet.med) : `${ms(r.s.timings.domQuiet.med)} (never quiet)`)],
  ["blocked", (r) => ms(r.s.timings.tbt.med)],
  ["script", (r) => ms(r.s.timings.scriptMs.med)],
  ["layout", (r) => ms(r.s.timings.layoutMs.med)],
]);

export function table(rows, columns = COLUMNS) {
  const head = "| " + columns.map(([name]) => name).join(" | ") + " |";
  const rule = "|" + columns.map(() => "---").join("|") + "|";
  return [head, rule, ...rows.map((r) => "| " + columns.map(([, cell]) => cell(r)).join(" | ") + " |")].join("\n");
}

export function compare(before, after, keys = ["bytes", "requests", "apiCalls", "d1Trips", "d1RowsRead"], timings = ["fcp", "lcp", "apiDone", "domQuiet", "tbt", "scriptMs"]) {
  const out = [];
  const index = new Map(before.map((r) => [r.key, r]));
  for (const a of after) {
    const b = index.get(a.key);
    if (!b) { out.push({ key: a.key, added: true }); continue; }
    const delta = {};
    for (const k of keys) delta[k] = a.s[k] === null || b.s[k] === null ? null : a.s[k] - b.s[k];
    for (const k of timings) delta[k] = a.s.timings[k].med === null || b.s.timings[k].med === null ? null : a.s.timings[k].med - b.s.timings[k].med;
    out.push({ key: a.key, delta });
  }
  return out;
}
