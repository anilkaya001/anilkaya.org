export const NEXT = Object.freeze({ show: 3, text: 56 });

const SAY = Object.freeze({
  vol: (t) => "Is " + t + " vol rich?",
  gamma: (t) => "Where is dealer gamma for " + t + "?",
  flagged: (t) => "What is unusual in " + t + "?",
  partners: (t) => "What moves with " + t + "?",
  smile: (t) => "How steep is the " + t + " smile?",
  odds: (t, k) => "Chance " + t + " finishes above " + k + "?",
  compare: (a, b) => "Compare " + a + " and " + b,
  sector: (s) => "How is " + s.toLowerCase() + " doing?",
  cheap: (s) => "Cheapest volatility in " + s.toLowerCase() + "?",
});
const MARKET = Object.freeze({
  flagged: "What is unusual today?", ledger: "Are takers buying or selling?", moves: "What moved beyond its typical day?", reports: "Who reports this week?", events: "Which macro releases are due?", move5: "Largest implied 5-day move", rich: "Most expensive volatility", shorts: "Highest short interest", tide: "How is the tide today?", sectors: "Which sectors lead today?",
});

const TICKER = /^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z]{1,2})?$/;
const good = (t) => typeof t === "string" && TICKER.test(t);

export function roundAbove(price) {
  if (!(typeof price === "number" && Number.isFinite(price) && price > 0)) return null;
  const aim = price * 1.05, step = [0.5, 1, 2.5, 5, 10, 25, 50, 100, 250, 500, 1000].find((s) => aim / s <= 45) || 2500, k = Math.ceil(aim / step) * step;
  return String(k);
}

const sectorOf = (r) => (Array.isArray(r) ? [r[1], r[0]].find((x) => typeof x === "string" && x) || null : null);

const leadOf = (v) => {
  if (v.kind === "sectors") return null;
  if (good(v.t)) return v.t;
  if (Array.isArray(v.names)) return v.names.find(good) || null;
  if (v.kind === "reports") { const d = (v.days || []).find((x) => x.rows && x.rows.length); return d && good(d.rows[0][0]) ? d.rows[0][0] : null; }
  const r = Array.isArray(v.rows) ? v.rows[0] : null;
  return Array.isArray(r) && good(r[0]) ? r[0] : null;
};

export function followUps(views, question = "") {
  const shown = (Array.isArray(views) ? views : []).filter((v) => v && typeof v.kind === "string"), out = [], said = String(question).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!shown.length) return [MARKET.flagged, MARKET.moves, MARKET.reports];
  const has = (kind, t = null) => shown.some((v) => v.kind === kind && (t === null || v.t === t));
  const add = (text) => { if (text && text.length <= NEXT.text && !out.includes(text) && text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() !== said) out.push(text); };
  const first = shown[0], one = leadOf(first), named = first.kind === "compare" || good(first.t);
  const px = shown.map((v) => (v.t === one && typeof v.px === "number" ? v.px : null)).find((x) => x !== null) || null, up = roundAbove(px);
  if (first.kind === "define" && typeof first.next === "string") add(first.next);
  if (first.kind === "compare") for (const t of first.names.filter(good)) { if (!has("gamma", t)) add(SAY.gamma(t)); if (!has("vol", t)) add(SAY.vol(t)); }
  if (first.kind === "partners" && Array.isArray(first.rows) && first.rows[0] && good(first.rows[0][0])) add(SAY.compare(one, first.rows[0][0]));
  if (first.kind === "screen" && Array.isArray(first.rows) && first.rows[1] && good(first.rows[1][0]) && one) add(SAY.compare(one, first.rows[1][0]));
  const funds = shown.find((v) => v.kind === "sectors" && Array.isArray(v.rows) && v.rows.length > 1), own = funds && funds.rows.find((r) => r[0] === funds.mark);
  if (first.kind === "tide" || first.kind === "sectors") {
    if (!funds) add(MARKET.sectors);
    else if (own) add(SAY.cheap(sectorOf(own)));
    else for (const s of [funds.rows[0], funds.rows[funds.rows.length - 1]].map(sectorOf)) if (s) add(SAY.sector(s));
    if (!has("tide")) add(MARKET.tide);
    if (!has("ledger")) add(MARKET.ledger);
  }
  if (one) {
    if (!has("flagged", one) && !named) add(SAY.flagged(one));
    if (!has("vol", one)) add(SAY.vol(one));
    if (named && !has("gamma", one)) add(SAY.gamma(one));
    if (named && !has("odds", one) && !has("contract", one) && up) add(SAY.odds(one, up));
    if (!has("partners", one)) add(SAY.partners(one));
    if (named && !has("flagged", one)) add(SAY.flagged(one));
    if (!has("smile", one)) add(SAY.smile(one));
  }
  if (first.kind === "flagged" && !has("ledger")) add(MARKET.ledger);
  if (first.kind === "reports") add(MARKET.move5);
  if (first.kind === "ledger" && !has("flagged")) add(MARKET.flagged);
  if (!has("moves")) add(MARKET.moves);
  if (!has("events")) add(MARKET.events);
  if (!has("reports")) add(MARKET.reports);
  return out.slice(0, NEXT.show);
}
