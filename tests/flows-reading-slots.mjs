import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, applyTransforms, absolutise } from "./truth/mutants.mjs";
import { archetype } from "./reading-archetypes.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const MINUS = String.fromCharCode(0x2212);
const CLAUSE = "on the feed's convention (dealers long calls, short puts)";
const DS = "@cf/deepseek-ai/deepseek-v4.1-flash-1017";
const GLM = "@cf/zai-org/glm-4.7-flash";
const LLAMA = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const clone = (x) => JSON.parse(JSON.stringify(x));

const FILES = { r: "shared/flows-reading.js", s: "shared/flows-reading-slots.js", a: "shared/flows-ai.js" };
const dataUrl = (body) => "data:text/javascript;base64," + Buffer.from(body).toString("base64");
let salt = 0;

async function loadSet(plant = {}) {
  salt++;
  const src = (rel, tr) => applyTransforms(readFileSync(path.join(ROOT, rel), "utf8"), tr || [], rel);
  const rBody = absolutise(src(FILES.r, plant.r), path.dirname(path.join(ROOT, FILES.r))) + "\n".repeat(salt);
  const rUrl = dataUrl(rBody);
  const sText = src(FILES.s, plant.s);
  const sLinked = sText.replace(/from "\.\/flows-reading\.js"/g, () => "from \"" + rUrl + "\"");
  const sBody = absolutise(sLinked, path.dirname(path.join(ROOT, FILES.s))) + "\n".repeat(salt);
  const aBody = absolutise(src(FILES.a, plant.a), path.dirname(path.join(ROOT, FILES.a))) + "\n".repeat(salt);
  return { R: await import(rUrl), S: await import(dataUrl(sBody)), A: await import(dataUrl(aBody)) };
}

function patched(dossier, patches) {
  const d = clone(dossier);
  for (const [id, fact] of patches) {
    const kind = id.slice(0, id.indexOf("."));
    const k = id.slice(kind.length + 1);
    const p = d.packets[kind];
    const at = p.facts.findIndex((x) => x.k === k);
    if (fact === null) { if (at >= 0) p.facts.splice(at, 1); continue; }
    const f = { k, unit: "text", grade: 3, ...fact };
    if (at >= 0) p.facts[at] = { ...p.facts[at], ...f };
    else p.facts.push(f);
  }
  return d;
}

const WINGS = "Options price 10 sessions from " + MINUS + "6.6% to +5.8% (one standard deviation of 30-day implied volatility, each end at its own wing, on a 252-session year) " +
  String.fromCharCode(0x2014) + " 158.76 to 179.70, leaning down on the wing skew, against 8% realized. A priced range, not a forecast: under the market's own pricing about two closes in three land inside it.";
const BAND = "Options price a one-standard-deviation move of " + String.fromCharCode(0xb1) + "4.8% over 1 session (30-day implied volatility on a 252-session year) " +
  String.fromCharCode(0x2014) + " 49.93 to 54.91, against 9% realized. A priced range, not a forecast: under the market's own pricing about two closes in three land inside it.";
const NEAR = "Nearest: strike-sum crossing at 126.50, 0.7% below spot 127.40 " + String.fromCharCode(0x2014) + " 0.30 ATR.";

async function battery(M) {
  const { R, S, A } = M;
  const bad = [];
  const want = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); };
  const run = async (fn) => { try { await fn(); } catch (e) { bad.push("crash: " + String(e && e.message).slice(0, 120)); } };
  const base = archetype("base");
  const tags = R.heldTags(base);
  const prompt = R.promptForReading(base, tags);
  const index = R.readIndex(R.forReading(base));
  const fill = (text, cites = []) => S.fillItem({ text, cites }, "now", index, prompt.shown);

  await run(() => {
    const r = fill("The last close is {{price.last}}, up {{price.change}} on the day.", ["price.last"]);
    want(r.item && r.item.text === "The last close is $127.40, up +1.27% on the day.", "fill: a slot prints the fact's own display, exactly");
    want(r.item && JSON.stringify(r.item.cites) === JSON.stringify(["price.last", "price.change"]), "fill: the ids a sentence prints are cited first, each once");
    want(r.room === "$127.40".length + "+1.27%".length, "fill: the room is the length of what the site printed");
    const spaced = fill("The last close is {{ price.last }}.");
    want(spaced.item && spaced.item.text === "The last close is $127.40.", "fill: spaces inside the braces are allowed");
  });

  await run(() => {
    const r = fill("The nearest level is {{options.f.levels}}.", ["options.f.levels"]);
    want(r.item === null && r.refused.some((x) => x.why === "slot" && x.detail === "options.f.levels"), "frame: a line that is a sentence is never slotted, and its sentence goes");
    want(/^\[options\.f\.levels\] \(cite only\) /m.test(prompt.user) && /^\[price\.last\] Last price/m.test(prompt.user), "frame: the prompt marks sentence lines (cite only) and leaves short figures unmarked");
    want(!R.atomicDisplay("Nearest: put wall at 120.00, 5.8% below spot 127.40.") && R.atomicDisplay("$127.40") && R.atomicDisplay("10 sessions (the priced-move window)") && !R.atomicDisplay("x".repeat(R.SLOT_MAX_DISPLAY + 1)), "frame: a short figure is a slot, a sentence or a long line is not");
  });

  await run(() => {
    for (const [text, why] of [
      ["The figure is {{price.nothing}}.", "an id that does not exist"],
      ["The headline is {{news.h1}}.", "a headline"],
      ["The company is {{identity.description}}.", "a description"],
      ["The close is {{ price.last}.", "a broken slot"],
      ["The close is {{price.last}} and {{}} more.", "an empty slot"],
    ]) {
      const r = fill(text);
      want(r.item === null && r.refused.some((x) => x.why === "slot"), "slot: " + why + " takes its sentence with it");
    }
    const short = clone(base);
    short.packets.news.text[0] = { ...short.packets.news.text[0], text: "Example raises its guidance" };
    const si = R.readIndex(R.forReading(short));
    const sp = R.promptForReading(short, R.heldTags(short));
    const sr = S.fillItem({ text: "The news is {{news.h1}}.", cites: [] }, "now", si, sp.shown);
    want(sp.shown.has("news.h1") && R.atomicDisplay(si.get("news.h1").display) && sr.item === null && sr.refused.some((x) => x.why === "slot" && x.detail === "news.h1"), "slot: a short headline is cited, never slotted");
    const kept = fill("The close is {{price.last}}. The other is {{price.nothing}}.");
    want(kept.item && kept.item.text === "The close is $127.40." && kept.refused.length === 1, "slot: only the sentence with the bad slot goes");
  });

  await run(() => {
    const shed = new Set([...prompt.shown].filter((id) => id !== "price.hi52"));
    const r = S.fillItem({ text: "The high is {{price.hi52}}.", cites: [] }, "now", index, shed);
    want(r.item === null && r.refused.some((x) => x.why === "slot" && x.detail === "price.hi52"), "unshown: an id the model was not shown is not slotted");
  });

  await run(() => {
    const d = fill("Dealers are long gamma above {{options.engine.level.flip}}.");
    want(d.item && d.item.text === "Dealers are long gamma above $124.00, " + CLAUSE + ".", "clause: a dealer sentence gets the convention before its full stop");
    want(d.room === "$124.00".length + 2 + CLAUSE.length, "clause: the room counts the clause too");
    const once = fill("Dealers are long gamma above {{options.engine.level.flip}} " + CLAUSE + ".");
    want(once.item && once.item.text.split(CLAUSE).length === 2, "clause: a sentence that already says it gets it once");
    const silent = fill("The state ends near {{options.engine.level.flip}}.");
    want(silent.item && silent.item.text.endsWith(", " + CLAUSE + "."), "clause: a dealer figure with no dealer word still gets it");
    const plain = fill("The last close is {{price.last}}.");
    want(plain.item && !plain.item.text.includes(CLAUSE), "clause: a sentence with nothing of dealers gets none");
    const quoted = S.withClause("The book reads pinned.”");
    want(quoted.text === "The book reads pinned, " + CLAUSE + ".”", "clause: it goes inside the closing quote, before the stop");
  });

  await run(() => {
    const ids = [...prompt.shown].filter((id) => /^(?:price|flow|analysts|events)\./.test(id) && S.slotFact(index, prompt.shown, id) && !/^[\u2212+-]?\$/.test(index.get(id).display)).slice(0, R.SECTION_COUNTS.cites + 1);
    const text = ids.map((id) => "One figure here is {{" + id + "}}.").join(" ");
    const r = fill(text);
    want(ids.length === R.SECTION_COUNTS.cites + 1 && r.item && r.item.cites.length === R.SECTION_COUNTS.cites && r.refused.some((x) => x.why === "cites"), "limit: the sentence that brings a thirteenth id goes, twelve stay (" + ids.length + " ids)");
    const own = S.fillItem({ text: "The close is {{price.last}}.", cites: ids }, "now", index, prompt.shown);
    want(own.item && own.item.cites.length === R.SECTION_COUNTS.cites && own.item.cites[0] === "price.last", "limit: the model's own cites fill the rest of the twelve after the printed ones");
  });

  await run(() => {
    const ids = ["price.last", "price.change", "price.r5", "price.r21", "price.rsi", "price.rvol", "price.adx", "price.atr", "price.rv20", "flow.strip.lean"];
    const words = ["and", "that", "is", "the", "figure", "the", "page", "reads", "for", "it", "in", "plain", "terms", "here"];
    const pads = ids.map(() => []);
    const build = () => ids.map((id, i) => (i ? "The next one is {{" : "The first one is {{") + id + "}}" + (pads[i].length ? " " + pads[i].join(" ") : "") + ".").join(" ");
    let filled = S.fillItem({ text: build(), cites: [] }, "now", index, prompt.shown);
    for (let w = 0; filled.item && filled.item.text.length - filled.room < R.SECTION_CAPS.now - 30; w++) {
      pads[w % ids.length].push(words[Math.floor(w / ids.length) % words.length]);
      filled = S.fillItem({ text: build(), cites: [] }, "now", index, prompt.shown);
    }
    const reply = { now: { text: build(), cites: [] }, drivers: [{ text: "The close is {{price.sma50}} against its 50-day average.", cites: [] }], tensions: [], tags: [], watch: [] };
    const prose = filled.item.text.length - filled.room;
    want(filled.item.text.length > R.SECTION_CAPS.now && prose <= R.SECTION_CAPS.now, "room: (setup) the printed text is over the cap and the prose is not (" + filled.item.text.length + ", " + prose + ")");
    const v = S.vetSlotted(reply, base, tags, { shown: prompt.shown, rendered: prompt.user });
    want(v.ok && v.sections.now && v.sections.now.text === filled.item.text, "room: the cap counts the model's own words, not the figures the site printed");
    const long = { ...reply, now: { text: "The close is {{price.last}}. " + "This is a long stretch of plain words with nothing in it at all. ".repeat(10), cites: [] } };
    const lv = S.vetSlotted(long, base, tags, { shown: prompt.shown, rendered: prompt.user });
    want(lv.ok && lv.sections.now && lv.sections.now.text.length < long.now.text.length && lv.refused.some((x) => x.section === "now" && x.why === "length"), "room: prose over the cap is still cut to whole sentences");
  });

  await run(() => {
    const value = { now: { text: "There was {{analysts.changes.up}} upgrade in the last 30 days, against 21 sessions to the report.", cites: [] }, drivers: [], tensions: [], watch: [] };
    const f = S.fillSlots(value, index, prompt.shown);
    const twin = f.masks.get(f.value.now);
    want(twin && twin.get(f.value.now.text) === "There was " + S.MASK + " upgrade in the last 30 days, against 21 sessions to the report.", "mask: the twin hides exactly what the site printed and keeps every word the model typed");
    const reply = { now: { text: "The gamma flip sits at {{options.engine.level.flip}}, and the state ends at {{options.invalidation}}.", cites: [] }, drivers: [{ text: "The close is {{price.sma50}} against its 50-day average.", cites: [] }], tensions: [], tags: [], watch: [] };
    const v = S.vetSlotted(reply, base, tags, { shown: prompt.shown, rendered: prompt.user });
    want(v.ok && v.sections.now && v.sections.now.text.includes("$120.00"), "mask: a printed figure next to another level's word is not read as mislabelled");
    const typed = { ...reply, now: { text: "The last close is {{price.last}} and the figure is 412.55.", cites: [] } };
    const tv = S.vetSlotted(typed, base, tags, { shown: prompt.shown, rendered: prompt.user });
    want(!tv.ok || !tv.sections.now || !/412\.55/.test(tv.sections.now.text), "mask: a figure the model typed itself is still checked");
  });

  await run(() => {
    const wrong = fill("The call wall at {{options.engine.level.flip}} holds.");
    want(wrong.item === null && wrong.refused.some((x) => x.why === "mislabeled"), "label: a level's word before another level's figure takes the sentence");
    const right = fill("The gamma flip at {{options.engine.level.flip}} holds.");
    want(right.item !== null, "label: the right level under its own word stands");
    const rel = fill("It sits below spot at {{options.engine.level.flip}}.");
    want(rel.item !== null, "label: below spot at a figure is a relation, not a label");
    const near = patched(base, [["options.f.levels", { label: "Key levels & distance to spot", display: NEAR, v: NEAR, grade: 2 }], ["options.engine.level.strikeSumCrossing", null]]);
    const ni = R.readIndex(R.forReading(near));
    const np = R.promptForReading(near, R.heldTags(near));
    const nr = S.fillItem({ text: "The strike-sum crossing at {{options.nearest.price}} sits close by.", cites: [] }, "now", ni, np.shown);
    want(nr.item !== null && nr.item.text.includes("$126.50"), "label: the nearest level, read from its line, is a level of its own kind");
  });

  await run(() => {
    const reply = {
      now: { text: "The last close is {{price.last}}.", cites: [] },
      drivers: [{ text: "The nearest level is {{options.f.levels}}.", cites: [] }, { text: "The return over 21 sessions is {{price.r21}}.", cites: ["zzz.none"] }],
      tensions: [], tags: [], watch: [],
      unknown: [{ text: "Nothing at all is known here.", missing: ["price"] }],
    };
    const v = S.vetSlotted(reply, base, tags, { shown: prompt.shown, rendered: prompt.user });
    want(v.ok && JSON.stringify(v.sections.unknown) === JSON.stringify(R.unknownEntries(base)), "unknown: what is not known is the site's list, never the model's");
    want(v.refused.some((x) => x.section === "drivers.0" && x.why === "slot") && v.refused.some((x) => x.section === "drivers.1" && x.why === "unknown-id"), "unknown: every refusal names the model's own item, even after an earlier item went");
    want(v.ok && v.sections.drivers.length === 1 && v.sections.drivers[0].text === "The return over 21 sessions is +6.30%.", "unknown: the surviving driver is printed in full");
  });

  await run(() => {
    const at = (list, k) => list.find((x) => x.k === k);
    const w = R.framedFacts({ k: "f.pricedMove", display: WINGS, grade: 2 });
    want(w.length === 5 && at(w, "priced.window").display === "10 sessions" && at(w, "priced.down").display === MINUS + "6.6%" && at(w, "priced.down").v === -6.6 &&
      at(w, "priced.up").display === "+5.8%" && at(w, "priced.low").display === "$158.76" && at(w, "priced.high").display === "$179.70", "derived: the priced move's ends, its prices and its window, read from the site's own line");
    const b = R.framedFacts({ k: "f.pricedMove", display: BAND, grade: 2 });
    want(b.length === 4 && at(b, "priced.move").display === String.fromCharCode(0xb1) + "4.8%" && at(b, "priced.window").display === "1 session" && at(b, "priced.low").display === "$49.93", "derived: the symmetric band and a window of one session");
    const n = R.framedFacts({ k: "f.levels", display: NEAR, grade: 2 });
    want(n.length === 3 && at(n, "nearest.level").display === "strike-sum crossing" && at(n, "nearest.price").display === "$126.50" && at(n, "nearest.price").levelKind === "strike_sum_crossing" && at(n, "nearest.gap").display === "0.7% below spot" && at(n, "nearest.gap").v === -0.7, "derived: the nearest level, its price and its distance");
    want(R.framedFacts({ k: "f.pricedMove", display: "Options price something else entirely.", grade: 2 }).length === 0 && R.framedFacts({ k: "f.levels", display: "Nearest: nothing.", grade: 2 }).length === 0, "derived: a line in another shape gives nothing, never a guess");
    const d = patched(base, [["options.f.pricedMove", { label: "The priced move", display: WINGS, v: WINGS, grade: 2 }]]);
    const di = R.readIndex(R.forReading(d));
    want(di.get("options.priced.low") && di.get("options.priced.low").grade === 2 && di.get("options.priced.low").usable && !d.packets.options.facts.some((f) => f.k === "priced.low"), "derived: the facts join the reading's copy at the line's own grade and never the stored dossier");
  });

  await run(() => {
    const sc = S.readingSchema(index, prompt.shown, tags);
    const s = sc.schema;
    const ids = S.citableIds(index, prompt.shown);
    want(sc.name === "reading" && s.additionalProperties === false && JSON.stringify(s.required) === JSON.stringify(["identity", "now", "drivers", "tensions", "tags", "watch"]) && !("unknown" in s.properties), "schema: six sections, no list of unknowns, nothing else");
    want(JSON.stringify(s.properties.now.properties.cites.items.enum) === JSON.stringify(ids) && s.properties.now.properties.cites.maxItems === R.SECTION_COUNTS.cites && s.properties.now.additionalProperties === false, "schema: a cite is one of the ids the model was shown, at most twelve");
    want(JSON.stringify(s.properties.tags.items.enum) === JSON.stringify([...new Set(tags.map((t) => t.code))]) && s.properties.drivers.maxItems === R.SECTION_COUNTS.drivers, "schema: a tag is one of the held codes");
    const none = S.readingSchema(index, prompt.shown, []).schema.properties.tags;
    want(none.maxItems === 0 && !("enum" in none.items), "schema: with no held tag the list must be empty");
    want(ids.every((id) => prompt.shown.has(id) && index.get(id).usable) && ids.includes("identity.description"), "schema: descriptions and headlines can be cited, though never slotted");
  });

  await run(() => {
    const msgs = [{ role: "user", content: "x" }];
    const schema = S.readingSchema(index, prompt.shown, tags);
    const d = A.modelInput(DS, msgs, { maxTokens: 1300, temperature: 0.15, schema });
    want(d.reasoning_effort === "none" && d.max_completion_tokens === 1300 && !("max_tokens" in d) && d.temperature === 0.15, "input: the reading model is asked not to reason, with its own output field");
    want(d.response_format && d.response_format.type === "json_schema" && d.response_format.json_schema.strict === true && d.response_format.json_schema.name === "reading" && d.response_format.json_schema.schema === schema.schema, "input: and is held to the schema, strictly");
    want(!("response_format" in A.modelInput(DS, msgs, { maxTokens: 1300, temperature: 0.15 })), "input: no schema, no response format");
    const g = A.modelInput(GLM, msgs, { maxTokens: 1300, temperature: 0.15, schema });
    want(!("response_format" in g) && g.chat_template_kwargs && g.chat_template_kwargs.enable_thinking === false, "input: the fallback model is never sent a schema it cannot keep");
    const l = A.modelInput(LLAMA, msgs, { maxTokens: 1300, temperature: 0.15, schema });
    want(JSON.stringify(Object.keys(l).sort()) === JSON.stringify(["max_tokens", "messages", "temperature"]), "input: the instruct model gets what it always got");
    want(A.keepsSchema(DS) && !A.keepsSchema(GLM) && !A.keepsSchema(LLAMA), "input: only the model measured to keep a schema is said to");
  });

  await run(() => {
    const ask = { FLOWS_ASK_MODEL: GLM, FLOWS_ASK_FALLBACK_MODEL: LLAMA, FLOWS_ASK_NEURONS: "5500,36400", FLOWS_ASK_FALLBACK_NEURONS: "26668,204805" };
    const env = { ...ask, FLOWS_READ_MODEL: DS, FLOWS_READ_NEURONS: "27273,109091" };
    want(JSON.stringify(A.readChain(env)) === JSON.stringify([DS, GLM]), "chain: the reading asks its own model first and the Ask model after it, two in all");
    want(JSON.stringify(A.readChain(ask)) === JSON.stringify([GLM, LLAMA]), "chain: with no reading model the reading keeps the Ask chain");
    want(JSON.stringify(A.readChain({ FLOWS_READ_MODEL: DS })) === "[]", "chain: with no Ask model at all there is no model to ask");
    want(JSON.stringify(A.readChain({ ...ask, FLOWS_READ_MODEL: GLM })) === JSON.stringify([GLM, LLAMA]), "chain: a reading model equal to the Ask model is asked once");
    want(A.readCallSignature(env) !== A.aiCallSignature(env) && A.readCallSignature(ask) === A.aiCallSignature(ask), "chain: the reading's signature moves with its own model, so a change regenerates readings");
    const r = A.modelRates(env, DS);
    want(r && r.inPerM === 27273 && r.outPerM === 109091, "rates: the reading model is priced at its own configured rates");
    want(A.modelRates(ask, DS) === null, "rates: and at none when it is not configured");
  });

  await run(() => {
    const toml = readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
    const rates = [...toml.matchAll(/^FLOWS_\w*NEURONS\s*=\s*"(\d+),(\d+)(?:,(\d+))?"/gm)].map((m) => [Number(m[1]), Number(m[2]), m[3] === undefined ? null : Number(m[3])]);
    want(rates.length >= 3 && rates.every(([i, o, c]) => i <= A.AI_WORST_RATES.inPerM && o <= A.AI_WORST_RATES.outPerM && (c === null || c <= i)), "rates: the price used for a model with no rate is at least every configured model's, and a cached rate is never above its input rate");
    want(/^FLOWS_READ_MODEL\s*=\s*"@cf\/deepseek-ai\/deepseek-v4\.1-flash-1017"$/m.test(toml) && /^FLOWS_READ_NEURONS\s*=\s*"27273,109091,545"$/m.test(toml), "rates: wrangler.toml names the reading model and its published rates, cached input included");
  });

  return bad;
}

const PLANTS = [
  { id: "frames-slottable", plant: { r: [["  return d.length > 0 && d.length <= SLOT_MAX_DISPLAY && !SENTENCE_MARK.test(d);", "  return d.length > 0;"]] }, why: "frame" },
  { id: "cite-only-unmarked", plant: { r: [["    return line.slice(0, m[0].length) + CITE_ONLY + line.slice(m[0].length);", "    return line;"]] }, why: "frame" },
  { id: "text-slottable", plant: { s: [["  if (!f || f.withheld || !f.usable || f.text !== null) return null;", "  if (!f || f.withheld || !f.usable) return null;"]] }, why: "slot" },
  { id: "unshown-slottable", plant: { s: [["  if (shown && !shown.has(id)) return null;\n  if (!atomicDisplay", "  if (!atomicDisplay"]] }, why: "unshown" },
  { id: "broken-slot-kept", plant: { s: [["    if (SLOT_ANY.test(span.text)) { refused.push({ section: where, ...bad(\"slot\", \"a slot that is not an id\") }); continue; }\n", ""]] }, why: "slot" },
  { id: "no-clause", plant: { s: [["    if ((usesDealer || DEALER_WORDS.test(sentence)) && !dealerClauseOk(sentence)) {", "    if (false) {"]] }, why: "clause" },
  { id: "clause-after-stop", plant: { s: [["  return { text: s.slice(0, end.index) + CLAUSE_JOIN + DEALER_CLAUSE + end[1], added: CLAUSE_JOIN.length + DEALER_CLAUSE.length };", "  return { text: s + \" \" + DEALER_CLAUSE + \".\", added: DEALER_CLAUSE.length + 2 };"]] }, why: "clause" },
  { id: "clause-by-words-only", plant: { s: [["    if ((usesDealer || DEALER_WORDS.test(sentence)) && !dealerClauseOk(sentence)) {", "    if (DEALER_WORDS.test(sentence) && !dealerClauseOk(sentence)) {"]] }, why: "clause" },
  { id: "no-figure-limit", plant: { s: [["    if (ids.length + fresh.length > SECTION_COUNTS.cites) {", "    if (false) {"]] }, why: "limit" },
  { id: "room-ignored", plant: { s: [["{ ...opts, rooms: filled.rooms, masks: filled.masks }", "{ ...opts, masks: filled.masks }"]] }, why: "room" },
  { id: "masks-ignored", plant: { s: [["{ ...opts, rooms: filled.rooms, masks: filled.masks }", "{ ...opts, rooms: filled.rooms }"]] }, why: "mask" },
  { id: "mask-by-string", plant: { s: [["    twins.set(sentence, twin);", "    twins.set(sentence, mine.reduce((acc, x) => acc.split(x.display).join(MASK), sentence));"]] }, why: "mask" },
  { id: "label-check-off", plant: { s: [["    if (label) { refused.push({ section: where, ...bad(\"mislabeled\", label) }); continue; }", ""]] }, why: "label" },
  { id: "relation-not-excused", plant: { s: [["  if (kind === \"spot\" && RELATION.test(head.slice(0, head.length - m[1].length))) return null;\n", ""]] }, why: "label" },
  { id: "nearest-not-a-level", plant: { r: [["  if (near && near.usable && isNum(near.value) && typeof near.levelKind === \"string\") out.push({ kind: near.levelKind, px: near.value });\n", ""]] }, why: "label" },
  { id: "model-unknown-kept", plant: { s: [["  return { ...verdict, refused, slots: filled.used, sections: { ...verdict.sections, unknown: unknownEntries(dossier) } };", "  return { ...verdict, refused, slots: filled.used };"]] }, why: "unknown" },
  { id: "dropped-items-shift", plant: { s: [["    out[key] = value[key].map((item, i) => take(item, key + \".\" + i));", "    out[key] = value[key].map((item, i) => take(item, key + \".\" + i)).filter((x) => x !== REMOVED);"]] }, why: "unknown" },
  { id: "derived-sign-lost", plant: { r: [["display: MINUS + w[2] + \"%\" }", "display: w[2] + \"%\" }"]] }, why: "derived" },
  { id: "schema-open", plant: { s: [["    ? { type: \"array\", items: { type: \"string\", enum: ids }, maxItems: SECTION_COUNTS.cites }", "    ? { type: \"array\", items: { type: \"string\" }, maxItems: SECTION_COUNTS.cites }"]] }, why: "schema" },
  { id: "reasoning-on", plant: { a: [["      reasoning_effort: \"none\",\n", ""]] }, why: "input" },
  { id: "schema-never-sent", plant: { a: [["      ...(format ? { response_format: format } : {}),\n", ""]] }, why: "input" },
  { id: "read-model-ignored", plant: { a: [["  if (read === null || !ask.length) return ask;", "  if (true) return ask;"]] }, why: "chain" },
  { id: "worst-rate-below-read", plant: { a: [["export const AI_WORST_RATES = Object.freeze({ inPerM: 27273, outPerM: 204805 });", "export const AI_WORST_RATES = Object.freeze({ inPerM: 26668, outPerM: 204805 });"]] }, why: "rates" },
];

const shipped = await battery(await loadSet());
assert.deepEqual(shipped, [], "THE SHIPPED SLOTS hold every rule: " + shipped.join(" | "));
checks++;
for (const p of PLANTS) {
  const got = await battery(await loadSet(p.plant));
  ok(got.some((m) => m.startsWith(p.why + ":")), `PLANTED WRONG BUILD ${p.id} is caught by the ${p.why} probe (failed: ${got.join(" | ") || "none"})`);
}

console.log(`✓ flows-reading-slots: ${checks} checks — the model writes {{id}} where a figure goes and the site prints it: short figures only, the sentence lines marked cite only, a bad slot taking its sentence with it, the dealer convention added by the site before the stop, twelve ids an item, the cap counting the model's own words, the printed figures masked from the figure checks by position, level labels checked against the slot, the site's own list of what is not known, the priced move and nearest level read from the site's own lines, a strict schema for the one model that keeps it, its own model and rates; and ${PLANTS.length} planted wrong builds that each fail`);
