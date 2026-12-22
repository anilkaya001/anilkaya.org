import { mulberry32 } from "../shared/flows-stats.js";
import { buildMarketDossier, marketIndex } from "../shared/flows-market-dossier.js";
import * as A from "../shared/flows-market-ask.js";
import * as R from "../shared/flows-market-reading.js";
import * as T from "../shared/flows-market-themes.js";
import { WORLDS, WORLD_SESSION, marketWorld } from "./lib/market-worlds.mjs";
import { mini, randomMini } from "./lib/market-mini.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const fails = [];
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const pick = (rand, xs) => xs[Math.floor(rand() * xs.length)];
const J = JSON.stringify;

function written(d) {
  const g = T.marketReader(d), index = marketIndex(d), out = new Set([R.NO_TENSION]), held = T.heldThemes(d), add = (say) => { const r = say && say.filter(Boolean).length ? R.itemOf(say, d, index) : null; if (r && r.item) out.add(r.item.text); };
  for (const a of held) {
    add([T.thesisOf(a, g)]);
    const duet = T.duetOf([a, ...held.filter((x) => x !== a)], g);
    if (duet) add([duet.raw]);
    for (const b of [null, ...held]) for (const t of T.heldTensions(d, b && b !== a ? [a.code, b.code] : [a.code], g)) add([t.raw]);
  }
  for (const tell of Object.values(R.TELL)) for (const o of [{}, { alone: true }, { told: true }, { proof: true }]) { const line = tell(g, o); if (line) add(line.say); }
  for (const w of R.watchList(g)) add([w.raw]);
  return out;
}
const spoken = (t) => t.replace(/ of the \d+ names read live| of those names/g, " of them");

const FALSE = [
  ["{{vol.down}} of stocks fell with it.", "a share of falling volatility said of falling stocks"], ["The index rose {{breadth.leadDay}}.", "one name's day given to the index"], ["The index rose {{sectors.bestDay}}.", "a sector's day given to the index"], ["SPY rose {{index.day}}.", "the index's day given to SPY"],
  ["The Nasdaq 100 rose {{breadth.equal}}.", "the average stock's day given to the index"], ["Healthcare rose {{sectors.turnDay}}.", "a sector named in words with another's figure"], ["The index rose, but most stocks did not.", "a negation that says the opposite"], ["The rise did not reach most stocks.", "and another"],
  ["The index rose, and options did not price less movement.", "a negation on volatility"], ["Ninety percent of stocks rose with the index, and the average gained {{breadth.equal}}.", "a number word"], ["Nearly every stock rose, and the average gained {{breadth.equal}}.", "every, said without a figure"], ["{{breadth.lead}} rose {{breadth.leadDay}}, its best day ever.", "a superlative nobody measured"],
  ["Option premium closed at {{tide.net}}, a sign of strong demand for calls.", "an inference from a sign"], ["Dealers bought back hedges as volatility fell at {{vol.down}} of stocks.", "trades nobody saw"], ["Call holders took {{sectors.turnNet}} off the table in Technology.", "a named trader"], ["SPY's holders withdrew {{funds.spySum}}, preferring cash.", "a motive"],
  ["SPY lost {{funds.spySum}} to redemptions as holders rushed out.", "a motive in the objection"], ["With volatility at {{vol.spy}}, protection is cheap.", "advice by valuation"], ["Calm returned, and implied volatility fell at {{vol.down}} of stocks.", "a mood as a cause"], ["Volatility has room to fall below {{vol.spy}}.", "a forecast without a listed word"],
  ["{{calendar.release}} is due {{calendar.releaseAt}} and decides the next move.", "a forecast in the watch line"], ["{{calendar.report}} reports {{calendar.reportAt}}, and a miss hits payroll names.", "a conditional forecast"], ["Expect fireworks when {{calendar.release}} lands {{calendar.releaseAt}}.", "a plain forecast"], ["Short gamma dragged SPY lower than its usual day.", "a cause"],
  ["SPY fell further than usual, pushed down by hedging of short gamma.", "a cause in other words"], ["Dealers sold {{dealers.spyGamma}} of stock into the fall.", "a trade nobody saw"], ["The steepest fall of the year took {{index.day}} off the index.", "a record nobody measured"], ["The fall of {{index.day}} has further to go.", "a forecast"],
  ["Premium closed at {{tide.net}}, so the pressure stays on.", "a second forecast"], ["SPY fell {{index.spyDay}} on worries about {{calendar.release}}.", "a cause from the calendar"], ["SPY fell {{index.spyDay}} ahead of {{calendar.release}}.", "a cause by standing beside"], ["The index fell, and most stocks fell with it.", "about half called most"],
  ["Every sector but {{sectors.best}} fell with the index, which lost {{index.day}}.", "a count nobody checked"], ["Volatility jumped {{vol.median}} in a rush for protection.", "a motive for volatility"], ["QQQ fell {{index.day}} as money went into {{sectors.best}}.", "a flow between places"], ["QQQ finished lower by {{index.day}}.", "a close while the session runs"],
  ["{{breadth.up}} of stocks rose, a clear majority.", "half called a clear majority"], ["The Nasdaq 100 rose {{index.day}}, {{index.times}} its usual day, a strong gain.", "a middling day called strong"],
];
ok(FALSE.length === 38, "the thirty-eight false replies of the first review");

const worlds = Object.entries(WORLDS).map(([name, w]) => [name, buildMarketDossier(marketWorld(w.spec).input, { session: WORLD_SESSION, generatedAt: null })]);
const slots = (t) => [...t.matchAll(/\{\{([\w.]+)\}\}/g)].map((m) => m[1]);

function battery(X, sweeps = 140, most = 10) {
  const bad = [], rand = mulberry32(41), need = (c, m) => { if (!c && bad.length < most) bad.push(m); }, tally = { asked: 0, objected: 0, objections: 0, placed: 0, room: 0 };
  for (let i = 0; i < worlds.length + sweeps && bad.length < most; i++) {
    const d = i < worlds.length ? worlds[i][1] : randomMini(rand), held = T.heldThemes(d), at = i < worlds.length ? worlds[i][0] + ": " : "a random market: ";
    if (!held.length) { need(X.vetMarket("{}", d).ok === false && X.vetMarket(J({ lead: "broad-rise", points: ["index", "tide"], against: null }), d).why === "theme", at + "NOTHING HELD, NOTHING TO CHOOSE FROM"); continue; }
    const menu = R.marketMenu(d, held), site = new Set([...written(d)].map(spoken)), own = R.marketFallback(d, held);
    need(menu.leads.map((x) => x.code).join() === held.map((t) => t.code).join() && [...menu.leads.flatMap((x) => [x.text, ...x.against.map((a) => a.text)]), ...menu.points.map((x) => x.text)].every((t) => site.has(spoken(t))), at + "the menu is the site's own sentences");
    for (let k = 0; k < 4; k++) {
      const lead = pick(rand, menu.leads), a = pick(rand, menu.points), b = pick(rand, menu.points.filter((x) => x !== a)), against = lead.against.length ? pick(rand, lead.against) : null;
      if (!b) continue;
      const v = X.vetMarket((k ? "" : "```json\n") + J({ lead: lead.code, points: [a.code, b.code], against: against ? against.code : null }) + (k ? "" : "\n```"), d, { themes: held }), r = v.reading;
      need(v.ok === true && r, at + "a choice from the menu is taken: " + v.why + " " + v.detail);
      if (!r) continue;
      const said = R.readingText(r), strange = said.filter((t) => !site.has(spoken(t)));
      need(!strange.length, at + "EVERY SENTENCE PRINTED IS ONE THE SITE WROTE: " + strange[0]);
      need(r.by === "model" && r.thesis.theme === lead.code && r.points.length === 3 && J(r.held.slice().sort()) === J(own.held.slice().sort()), at + "the lead is the one chosen, with three points: " + r.thesis.theme + " " + r.points.length);
      need(new Set(r.points.map((p) => p.pic)).size === 3 && r.points.some((p) => p.cites.includes("index.day")) && new Set(said).size === said.length, at + "no picture and no sentence twice, and the index's day is told");
      need(!(r.tension && r.tension.none) || T.heldTensions(d, [r.thesis.theme, r.thesis.also].filter(Boolean)).every((x) => x.context), at + "nothing is said to agree where something held does not");
      need(J(r.unknown) === J(own.unknown) && r.watch.length <= 2 && J(r.often || null) === J(R.oftenSaid(d, [r.thesis.theme, r.thesis.also].filter(Boolean))), at + "the gaps and the claim's own rate stay the site's");
      tally.asked += 1;
      const order = [held.find((x) => x.code === lead.code), ...held.filter((x) => x.code !== lead.code)], proofs = R.codeParts(d, order).points.slice(0, 2).map((p) => R.itemOf(p.say, d, marketIndex(d)).item.text), spare = menu.points.filter((x) => x.code !== "index" && !proofs.includes(x.text)), other = spare.filter((x) => x !== a && x !== b)[0];
      if (lead.against.length > 1) for (const x of lead.against) { const q = X.vetMarket(J({ lead: lead.code, points: [a.code, b.code], against: x.code }), d, { themes: held }).reading; tally.objections += 1; if (q && q.tension && q.tension.code === x.code) tally.objected += 1; }
      if (spare.includes(a) && other) {
        const readings = [[a, other], [other, a]].map((pair) => (X.vetMarket(J({ lead: lead.code, points: pair.map((x) => x.code), against: against ? against.code : null }), d, { themes: held }).reading || { points: [] }).points.map((p) => spoken(p.text))), where = (r, x) => { const at3 = r.indexOf(spoken(x.text)); return at3 < 0 ? 9 : at3; };
        if ([a, other].every((x) => readings.some((r) => where(r, x) < 9))) { tally.room += 2; tally.placed += Number(where(readings[0], a) < where(readings[0], other)) + Number(where(readings[1], other) < where(readings[1], a)); }
      }
    }
    const lead = menu.leads[0], fine = { lead: lead.code, points: menu.points.slice(0, 2).map((x) => x.code), against: lead.against.length ? lead.against[0].code : null };
    if (fine.points.length < 2) continue;
    for (const [why, over] of [["lead", { lead: "melt-up" }], ["lead", { lead: "constructor" }], ["lead", { lead: [lead.code] }], ["lead", { lead: undefined }], ["points", { points: [] }], ["points", { points: fine.points.slice(0, 1) }], ["points", { points: [fine.points[0], fine.points[0]] }], ["points", { points: [...fine.points, "tide"] }], ["points", { points: [fine.points[0], "earnings"] }], ["points", { points: "index" }], ["points", { points: [fine.points[0], "__proto__"] }], ["against", { against: "no-such-thing" }], ["against", { against: lead.against.length ? null : "side-held" }], ["against", { against: undefined }]]) {
      const v = X.vetMarket(J({ ...fine, ...over }), d, { themes: held });
      need(v.ok === false && v.why === why && v.reading === null, at + "A CODE THE SITE DID NOT OFFER REFUSES THE WHOLE CHOICE: " + J(over) + " gave " + v.ok + " " + v.why);
    }
    need(X.vetMarket(J(fine) + " ".repeat(X.MARKET_ASK.reply), d, { themes: held }).why === "long", at + "a reply that runs on is not read");
    const unheld = T.THEME_CODES.find((c) => !held.some((t) => t.code === c));
    need(X.vetMarket(J({ ...fine, lead: unheld }), d, { themes: held }).why === "lead", at + "a pattern the figures do not hold cannot lead: " + unheld);
    for (const junk of ["", "no", "[1,2]", "null", "{\"lead\":", 7, null, ["x"], "{" + " ".repeat(2000) + "}"]) need(X.vetMarket(junk, d, { themes: held }).ok === false, at + "what is not a choice is refused: " + String(J(junk)).slice(0, 30));
    if (i >= worlds.length) continue;
    for (const [text, why] of FALSE) {
      const before = { thesis: { text, theme: held[0].code, cites: slots(text) }, points: [{ text, cites: slots(text) }], tension: { text, cites: slots(text) }, watch: [{ text, cites: slots(text) }] };
      for (const reply of [before, { ...before, ...fine }, { ...fine, lead: text }, { ...fine, points: [text, fine.points[0]] }, { ...fine, against: text }]) {
        const v = X.vetMarket(J(reply), d, { themes: held }), printed = v.ok ? R.readingText(v.reading) : [];
        need(printed.every((t) => site.has(spoken(t))) && (v.ok ? reply.lead === fine.lead : true), at + "A FALSE SENTENCE IS NEVER PRINTED, " + why + ": " + printed.find((t) => !site.has(spoken(t))));
        if (reply === before) need(v.ok === false, at + "a reply of sentences is no choice");
      }
    }
  }
  if (!bad.length) need(tally.objected >= 0.8 * tally.objections && tally.objections > 20, "THE OBJECTION CHOSEN IS THE ONE PRINTED unless its figures were already told: " + tally.objected + " of " + tally.objections);
  if (!bad.length) need(tally.placed >= 0.95 * tally.room && tally.room > 20, "THE EVIDENCE CHOSEN FIRST IS PRINTED FIRST where the claim's own proof leaves room: " + tally.placed + " of " + tally.room);
  return { bad, tally };
}
{
  const { bad, tally } = battery(A);
  ok(!bad.length, "THE MODEL CHOOSES, THE SITE WRITES: " + bad.join("; "));
  checks += tally.asked * 6;
}

{
  const d = mini({ "index.day": 0.016, "index.times": 1.45, "index.spyDay": 0.012, "index.spyTimes": 1.3, "breadth.up": 0.78, "breadth.down": 0.2, "breadth.equal": 0.011, "breadth.cap": 0.015, "vol.spy": 0.12, "vol.past": 0.25, "vol.premium": -13, "sectors.spread": 3.1, "rates.crude": -0.041, "rates.crudeTimes": 2.4 });
  const p = A.marketPrompt(d), user = p.messages[1].content, menu = R.marketMenu(d), s = p.schema.schema.properties;
  ok(p.messages.length === 2 && menu.leads.every((x) => user.includes("  " + x.code + " | " + x.text)) && menu.points.every((x) => user.includes("  " + x.code + " | " + x.text)), "the model is shown every sentence it may choose, under its code");
  ok(!/\{\{|undefined|null \||NaN/.test(user) && user.length + p.messages[0].content.length < 4000, "whole sentences and no slot, in under four thousand characters: " + (user.length + p.messages[0].content.length));
  ok(J(s.lead.enum) === J(menu.leads.map((x) => x.code)) && J(s.points.items.enum) === J(menu.points.map((x) => x.code)) && s.points.minItems === 2 && s.points.maxItems === 2, "the reply is held to codes by its schema");
  const pickIt = (points, against = menu.leads[0].against.length ? menu.leads[0].against[0].code : null) => A.vetMarket(J({ lead: "broad-rise", points, against }), d).reading;
  ok(pickIt(["rates", "term"]).points[1].text.startsWith("Outside stocks, crude fell 4.1%") && pickIt(["term", "rates"]).points[1].text === "SPY's options price 12.0% volatility after a month that realised 25.0%.", "THE FIRST CHOSEN COMES FIRST, after the claim's own proof: " + J([pickIt(["rates", "term"]), pickIt(["term", "rates"])].map((r) => r.points.map((x) => x.text))));
}

const PLANTS = [
  ["a pattern that does not hold may lead", "if (!lead) return none(\"lead\", word(said.lead));", "if (!lead) return { ok: true, reading: marketFallback(dossier, held, { points, against: null }), why: null, detail: \"\" };"],
  ["one point will do", "if (points.length !== MARKET_ASK.points)", "if (points.length > MARKET_ASK.points)"],
  ["the same evidence twice", "if (new Set(points).size < points.length)", "if (false)"],
  ["evidence the site never offered", "if (odd !== undefined) return none(\"points\", word(odd));", ""],
  ["a disagreement may be hidden", "if (lead.against.length ? !lead.against.some((x) => x.code === said.against) : said.against !== null)", "if (said.against && !lead.against.some((x) => x.code === said.against))"],
  ["the site's own order wins", "[first, ...held.filter((t) => t !== first)], { points, against: said.against }", "held, { points, against: said.against }"],
  ["the evidence chosen is not used", "{ points, against: said.against }), why: null", "{ points: [], against: said.against }), why: null"],
  ["the objection chosen is not used", "{ points, against: said.against }), why: null", "{ points, against: null }), why: null"],
  ["a reply of any length is read", "if (typeof reply === \"string\" && reply.length > MARKET_ASK.reply) return", "if (false) return"],
  ["the model's words are printed", "return { ok: true, reading: marketFallback(dossier, [first,", "if (said.thesis) return { ok: true, reading: { ...marketFallback(dossier, held, { points, against: said.against }), thesis: said.thesis }, why: null, detail: \"\" };\n  return { ok: true, reading: marketFallback(dossier, [first,"],
  ["a list is a reply", "|| Array.isArray(said)) return none(\"json\");", ") return none(\"json\"); if (Array.isArray(said)) return { ok: true, reading: null };"],
];
for (const [name, a, b] of PLANTS) {
  const M = await loadMutated("shared/flows-market-ask.js", [[a, b]]);
  let bad = [];
  try { bad = battery(M, 60, 1).bad; } catch (e) { bad = ["threw " + e.message]; }
  ok(bad.length > 0, "a planted wrong chooser passes: " + name);
}

if (fails.length) { console.error("\u2717 flows-market-choice: " + fails.length + " of " + checks + " failed\n  " + fails.slice(0, 10).join("\n  ")); process.exit(1); }
console.log(`\u2713 flows-market-choice: ${checks} checks, ${PLANTS.length} planted wrong builds each failed: a model picks the claim, two pieces of evidence and the objection by their codes, every sentence printed is one the site wrote, thirty-eight false sentences sent five ways print nothing, and a code the site did not offer refuses the whole choice`);
