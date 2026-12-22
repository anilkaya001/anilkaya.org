export const symbolOf = (t, leg) => `${t.replace(/[^A-Z0-9]/g, "")}${leg.x.slice(2, 4)}${leg.x.slice(5, 7)}${leg.x.slice(8, 10)}${leg.y}${String(Math.round(leg.k * 1000)).padStart(8, "0")}`;

const known = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function shapeQuotes(t, body) {
  if (!body || body.v !== 1 || body.ticker !== t || typeof body.sessionDate !== "string" || !Array.isArray(body.q)) return { status: "absent", t };
  const q = body.q.filter((r) => Array.isArray(r) && typeof r[0] === "string" && known(r[1]) && known(r[2]) && r[2] > 0 && r[2] >= r[1]).map((r) => [r[0], r[1], r[2]]);
  return q.length ? { status: "ok", t, day: body.sessionDate, at: typeof body.generatedAt === "string" ? body.generatedAt : null, px: known(body.px) && body.px > 0 ? body.px : null, q } : { status: "absent", t };
}

export function quotesFor(got, { t, n, legs }) {
  if (!got || got.status !== "ok") return null;
  const held = new Map(got.q.map((r) => [r[0], [r[1], r[2]]])), of = (l) => (l.y === "S" ? null : held.get(symbolOf(t, l)) || null);
  if (!legs.some((l) => of(l) !== null)) return null;
  let close = 0, middle = 0;
  for (const l of legs) {
    const w = n * l.q * (l.y === "S" ? 1 : 100), r = l.y === "S" ? got.px !== null && [got.px, got.px] : of(l);
    if (!r) { close = null; break; }
    close += w * r[w > 0 ? 0 : 1]; middle += w * (r[0] + r[1]) / 2;
  }
  return { day: got.day, at: got.at, px: got.px, of, close, spread: close === null ? null : middle - close };
}
