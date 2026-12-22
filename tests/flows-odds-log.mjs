import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadMutated } from "./truth/mutants.mjs";
import { ODDS, above, horizonOf, oddsModel, quantile, quoted } from "../shared/flows-quant-odds.js";
import { smileGate } from "../shared/flows-gate.js";
import { validate } from "../shared/flows-contracts.js";
import { productOf } from "../shared/flows-products.js";
import { DATED_ARCHIVE_KEY_RE, ingestKeyParts } from "../server/store.js";
import { STAGES, declares } from "../scripts/flows-nightly/stages.mjs";

const LEG = "scripts/flows-legs/odds-log.mjs", FIX = JSON.parse(readFileSync(new URL("./fixtures-odds.json", import.meta.url), "utf8"));
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const copy = (v) => JSON.parse(JSON.stringify(v));
const DAY = "2026-12-21";

const WORLDS = FIX.worlds.map((w) => {
  const card = copy(w.card), spot = card.engine.spot, day = w.dates[0];
  card.panels = { ...(card.panels || {}), context: { candles: [[day, spot, spot, spot, spot, 1e6]] } };
  const term = card.engine.event ? { status: "ok", eventMove: { sd: card.engine.event.jq }, silent: {}, earnings: { eventDay: card.engine.event.date } } : null;
  return { name: w.name, card, cardX: { term }, at: Date.parse(day + "T21:45:00Z"), day, spot };
});
const pageSays = (w, px = w.spot) => {
  const m = oddsModel(w.card, { smileGate, term: w.cardX.term, usual: null, ex: null, now: { day: w.day, px, at: w.at } }), h = m.ok ? horizonOf(m, null) : null;
  return h && { e: h.expiry, p: ODDS.LINES.map((line) => { const K = quantile(m, h.s, 1 - line), q = quoted(m, h.s); return q && K >= q[0] * (1 - ODDS.SLACK) && K <= q[1] * (1 + ODDS.SLACK) ? Math.round(100 * K) : null; }), m, h };
};

function battery(L) {
  const bad = [], rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const told = WORLDS.map((w) => ({ w, r: L.saidOf(w.card, w.cardX, w.at), page: pageSays(w) }));
  rule("every price is the one the page prints for that date, in whole cents", () => told.filter((x) => x.page).length >= 3 && told.every(({ r, page }) => (page ? r.e === page.e && JSON.stringify(r.p) === JSON.stringify(page.p) : r === null)));
  rule("each price has the chance its column says", () => told.filter((x) => x.page).every(({ r, page }) => r.p.every((v, i) => v === null || Math.abs(above(page.m, page.h.s, v / 100) - ODDS.LINES[i]) < 2e-3)));
  const w = WORLDS.find((x) => pageSays(x) && pageSays(x).p.every((v) => v !== null));
  rule("a price past the last quoted strike is left empty", () => { const c = copy(w.card); for (const e of c.engine.expiries) if (e.smile) e.smile.kq = [-0.05, 0.05]; const t = { ...w, card: c }, r = L.saidOf(c, w.cardX, w.at), page = pageSays(t); return !page ? r === null : r.p.some((v) => v === null) && JSON.stringify(r.p) === JSON.stringify(page.p); });
  rule("the field is carried to the card's own last close", () => { const c = copy(w.card), px = w.spot * 1.03; c.panels.context.candles = [[w.day, px, px, px, px, 1e6]]; return JSON.stringify(L.saidOf(c, w.cardX, w.at).p) === JSON.stringify(pageSays(w, px).p) && JSON.stringify(pageSays(w, px).p) !== JSON.stringify(pageSays(w).p); });
  rule("a card with no candle, no engine or nothing at all has no row", () => [null, {}, { ...copy(w.card), panels: {} }, { panels: w.card.panels }].every((c) => L.saidOf(c, w.cardX, w.at) === null));
  rule("the job reads the two rows the page reads", () => { const asked = [], r = L.ODDS_LOG_JOB.run("SYA101", { stored: (k) => { asked.push(k); return k === "card:SYA101" ? w.card : k === "card-x:SYA101" ? w.cardX : null; } }); return asked.join() === "card:SYA101,card-x:SYA101" && !!r && L.ODDS_LOG_JOB.run("SYA102", { stored: () => null }) === undefined && L.ODDS_LOG_JOB.run("SYA101", {}) === undefined; });
  const said = new Map([["SYA101", { e: "2027-01-29", p: [18429, 15639, 14146, 12666, 10068] }], ["SYA102", { e: "2027-01-15", p: [null, 6343, 6109, 5869, null] }], ["SYA103", { e: "2027-01-29", p: [null, null, null, null, null] }]]);
  const body = L.buildOddsLog({ said, sessionDate: DAY, generatedAt: DAY + "T21:45:00.000Z" });
  rule("one row a session, a column a line, and no name with nothing said", () => JSON.stringify(body.t) === '["SYA101","SYA102"]' && body.n === 2 && body.cut === 0 && JSON.stringify(body.lines) === "[5,25,50,75,95]" && body.p.length === 5 && JSON.stringify(body.p.map((c) => c[1])) === "[null,6343,6109,5869,null]");
  rule("each name points at its own date", () => JSON.stringify(body.ex) === '["2027-01-15","2027-01-29"]' && body.ex[body.e[0]] === "2027-01-29" && body.ex[body.e[1]] === "2027-01-15");
  rule("the row says what its columns are", () => body.unit === "cents" && /at or above/.test(body.basis) && body.sessionDate === DAY && body.v === 1);
  const many = (n) => new Map(Array.from({ length: n }, (_, i) => ["S" + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + (Math.floor(i / 26) % 26)) + String.fromCharCode(65 + (Math.floor(i / 676) % 26)), { e: ["2027-01-22", "2027-01-29", "2027-02-19"][i % 3], p: [184290 + i, 156390 + i, 141460 + i, 126660 + i, 100680 + i] }]));
  rule("nine hundred and fifty names fit in sixty kilobytes with nothing cut", () => { const b = L.buildOddsLog({ said: many(950), sessionDate: DAY, generatedAt: DAY + "T21:45:00.000Z" }); return b.cut === 0 && b.n === 950 && JSON.stringify(b).length <= 60 * 1024; });
  rule("past the size the last names go and the row says how many", () => { const b = L.buildOddsLog({ said: many(1600), sessionDate: DAY, generatedAt: DAY + "T21:45:00.000Z" }); return JSON.stringify(b).length <= 60 * 1024 && b.cut > 0 && b.cut + b.n === 1600 && b.t[0] === [...many(1).keys()][0] && b.p.every((c) => c.length === b.n); });
  return bad;
}

const leg = await loadMutated(LEG);
eq(battery(leg), [], "the record passes every rule");
const PLANTS = [
  ["the price at the read, not at the close", [["now: { day: last[0], px: last[4], at }", "now: null"]]],
  ["a price past the quotes recorded", [["(q) => !q.last && q.line === line", "(q) => Math.abs(q.p - line) < 0.12"]]],
  ["dollars where cents are stated", [["Math.round(r.px * 100)", "Math.round(r.px)"]]],
  ["the wrong end first", [["ODDS.LINES.map((line) => {", "[...ODDS.LINES].reverse().map((line) => {"]]],
  ["the first date for every name", [["ex.indexOf(r.e)", "0"]]],
  ["a name with nothing said kept", [["isObj(r) && r.p.some((v) => v !== null)", "isObj(r)"]]],
  ["the size ignored", [["JSON.stringify(body).length <= cap || ", "true || "]]],
  ["the cut not counted", [["cut += Math.min(ODDS_LOG.STEP, names.length);", ""]]],
  ["the first names cut", [["names.slice(0, Math.max(0, names.length - ODDS_LOG.STEP))", "names.slice(ODDS_LOG.STEP)"]]],
  ["the companion not read", [['ctx.stored("card-x:" + ticker)', "null"]]],
  ["a rung's own label as the horizon", [["return { e: h.expiry,", "return { e: model.knots[0].expiry,"]]],
];
for (const [name, transforms] of PLANTS) { const bad = battery(await loadMutated(LEG, transforms, { salt: ++planted })); ok(bad.length > 0, `PLANTED WRONG BUILD, ${name}: no rule failed`); if (process.env.SHOW) console.log(name, "->", bad.join(" | ")); }

{
  const key = "odds-log:" + DAY, body = leg.buildOddsLog({ said: new Map([["NVDA", { e: "2027-01-29", p: [18429, 15639, 14146, 12666, 10068] }], ["ABT", { e: "2027-01-15", p: [null, 11210, 10790, 10350, null] }]]), sessionDate: DAY, generatedAt: DAY + "T21:45:00.000Z" });
  ok(ingestKeyParts(key).valid && DATED_ARCHIVE_KEY_RE.test(key) && !ingestKeyParts(key + "x").valid && !ingestKeyParts("odds-log").valid && !ingestKeyParts("odds-log:NVDA").valid, "THE DOOR takes one row a session, written once, and no other spelling of the key");
  ok(productOf(key) && productOf(key).id === "odds-log:dated" && productOf(key).archive === true && productOf(key).capBytes === 60 * 1024, "it is a registered dated product with a stated size");
  eq(validate(key, body, {}).structural, [], "the payload contract accepts what the leg writes");
  const broken = (change) => { const b = copy(body); change(b); return validate(key, b, {}).structural.map((s) => s.path); };
  eq([broken((b) => { b.p[2].pop(); }), broken((b) => { b.e[0] = 7; }), broken((b) => { b.p[1][0] = 20000; }), broken((b) => { b.sessionDate = "2026-12-18"; }), broken((b) => { b.p[0][0] = 184.29; })], [["p"], ["e"], ["p.order"], ["sessionDate"], ["p"]], "a short column, a date that is not there, prices out of order, another day's row and a price in dollars are each refused");
  const at = STAGES.findIndex((s) => s.id === "odds-log");
  ok(at > STAGES.findIndex((s) => s.id === "compute") && STAGES[at].needs.join() === "compute" && declares(STAGES[at], key) && STAGES[at].isolation !== STAGES.find((s) => s.id === "card-x").isolation, "the stage runs after the compute stage, declares its key and is isolated, so a night without it still lands");
}
console.log(`✓ flows-odds-log: ${checks} assertions, ${PLANTS.length} planted wrong builds each failed`);
