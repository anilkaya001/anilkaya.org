import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ASSET = readFileSync(path.join(ROOT, "assets/js/flows-asset.js"), "utf8"), SRC = readFileSync(path.join(ROOT, "assets/js/flows-headline.js"), "utf8");
let checks = 0;
const same = (got, want, said) => { checks++; assert.deepStrictEqual(got, want, said); };

const LIST = {
  SYA101: "Larkspur Tooling", SYA102: "NVIDIA", SYA103: "BrightForge", SYA104: "Target", PQM: "Harrow Morris", SYA106: "Best Buy", SYA107: "Nasdaq", SYA108: "Dow",
  SYA109: "Viking Therapeutics", SYA110: "Kohl's", SYA111: "Micron Technology", SYA112: "T-Mobile US", SYA113: "AT&T", SYA114: "Harrow & Finch", SYA115: "Bank of Larkspur",
  SYA116: "eBay", SYA117: "Harrow Morris Foods", SYA118: "Quantum Computing", SYA119: "Strategy", SYA120: "Gap", SYA121: "Super Micro Computer",
  GOOGL: "Alphabet", SPCX: "Space Exploration Technologies", AMD: "Advanced Micro Devices", GM: "General Motors", IBM: "International Business Machines",
};
const CASES = [
  ["Larkspur Tooling lifts its outlook for the year", [], "SYA101"],
  ["Nvidia opens a design office in Ankara", [], "SYA102"],
  ["NVIDIA opens a design office in Ankara", [], "SYA102"],
  ["BrightForge sells its foundry arm", [], "SYA103"],
  ["Target Rich Season For Dealmakers", [], null],
  ["Target trims its store plan", ["SYA104"], "SYA104"],
  ["Price target raised for a grocer", ["SYA104"], null],
  ["Island PQM Asks For More Time", ["PQM"], null],
  ["How PQM stock moves after earnings", ["PQM"], null],
  ["$PQM climbs after hours", [], "PQM"],
  ["A new chief at a food group (NYSE: PQM)", [], "PQM"],
  ["A lender is fined (NASDAQ: ZZQ)", ["ZZQ"], null],
  ["A meal costs $PQMXYZ in the test", [], null],
  ["Best Buy Zones For Patient Savers", [], null],
  ["Best Buy opens ten stores", ["SYA106"], "SYA106"],
  ["Nasdaq Slips As Yields Rise", ["SYA107"], null],
  ["Dow Jumps 300 Points", ["SYA108"], null],
  ["Viking Sinks While Larkspur Tooling Rises", [], "SYA101"],
  ["Viking Therapeutics reports trial data", [], "SYA109"],
  ["A Strategy That Survived The Gap In Yields", [], null],
  ["Strategy adds to its coins", ["SYA119"], "SYA119"],
  ["Google unveils a smaller model", [], "GOOGL"],
  ["SpaceX books two launches", [], "SPCX"],
  ["AMD ships its server chips", [], "AMD"],
  ["A cloud order for IBM", [], "IBM"],
  ["Larkspur Tooling's plan clears a vote", [], "SYA101"],
  ["Kohl's picks a new chair", [], "SYA110"],
  ["Kohl\u2019s picks a new chair", [], "SYA110"],
  ["LARKSPUR TOOLING ANNOUNCES AN OFFERING", [], "SYA101"],
  ["TARGET DATE FUNDS GROW", [], null],
  ["The larkspur tooling of old gardens", [], null],
  ["Larkspur, Tooling And Other Trades", [], null],
  ["Makers lose ground to Larkspur Tooling and Nvidia", [], "SYA101"],
  ["Nvidia supplies Larkspur Tooling", ["SYA101"], "SYA101"],
  ["Nvidia supplies Larkspur Tooling", ["SYA110"], "SYA102"],
  ["Micron Dives On Earnings", [], "SYA111"],
  ["Super Micro Delays A Filing", [], "SYA121"],
  ["T-Mobile adds lines", [], "SYA112"],
  ["AT&T cuts its debt", [], "SYA113"],
  ["Harrow & Finch wins a contract", [], "SYA114"],
  ["Bank of Larkspur buys a branch", [], "SYA115"],
  ["bank of Larkspur, a poem", [], null],
  ["eBay raises a fee", [], "SYA116"],
  ["Harrow Morris Foods recalls a soup", [], "SYA117"],
  ["Harrow Morris recalls a soup", [], "PQM"],
  ["Quantum Computing Shares Rally", [], null],
  ["GM slows its hiring", ["GM"], "GM"],
  ["GM Crops Meet New Rules", [], null],
  ["A council meets on parking", [], null],
  [null, ["SYA101"], null],
];
const TOPICS = [
  ["Bitcoin falls as a blockade holds", "coins"], ["A norovirus outbreak shuts schools", "health"], ["Missiles hit a port in Ukraine", "conflict"], ["SEC charges a broker with fraud", "law"],
  ["Crude slips as the rig count rises", "energy"], ["Fed holds, inflation cools", "economy"], ["Tariff talks resume", "economy"], ["Tariffs on cabinets delayed", "economy"], ["Chip makers plan new fabs", "technology"], ["Chips lead the day", "technology"],
  ["A cyberattack takes a site down", "technology"], ["Stocks end the year higher", "economy"], ["A choir tours the coast", "page"],
];

async function helper(src, list = LIST) {
  const t = Object.keys(list), body = { v: 1, status: "ok", t, nm: t.map((k) => list[k] + " Inc"), sn: t.map((k) => list[k]), lg: t.map(() => 1) };
  const ctx = vm.createContext({ window: { FlowsUI: Object.freeze({}) }, document: {}, fetch: async () => ({ ok: true, json: async () => body }) });
  vm.runInContext(ASSET, ctx);
  vm.runInContext(src, ctx);
  const A = ctx.window.FlowsUI.headline, early = A.about(CASES[0][0], []);
  await A.read();
  return { A, early };
}

async function battery(src) {
  const bad = [], { A, early } = await helper(src);
  if (early !== null) bad.push("a mark before the list of names is read");
  for (const [headline, tags, want] of CASES) { const got = A.about(headline, tags); if (got !== want) bad.push(`${headline} [${tags}] gave ${got}, not ${want}`); }
  for (const [headline, want] of TOPICS) { const got = A.topic(headline); if (!got || got.k !== want || !got.said) bad.push(`${headline} was filed under ${got && got.k}, not ${want}`); }
  return bad;
}

same(await battery(SRC), [], "A HEADLINE EARNS A COMPANY'S MARK BY ITS WORDS: " + CASES.length + " headlines and " + TOPICS.length + " subjects");
{
  const { A } = await helper(SRC, { SYA101: "Larkspur Tooling" });
  same([A.about("Google unveils a smaller model", []), A.about("Larkspur Tooling rises", undefined)], [null, "SYA101"], "an everyday name opens nothing when its company is not on the list");
}

const PLANTS = [
  ["a tag alone earns the mark", "if (told && S.at.has(told[1].toUpperCase())) return told[1].toUpperCase();", "if (told && S.at.has(told[1].toUpperCase())) return told[1].toUpperCase(); if (own.size) return Array.from(own)[0];"],
  ["a ticker written as a word earns it", "var at = (S.forms.get(list[i].low) || [])", "if (own.has(list[i].raw)) return list[i].raw; var at = (S.forms.get(list[i].low) || [])"],
  ["capitals not asked for", "if (!/^[A-Z0-9]/.test(w.raw) && !INNER.test(w.raw) && !(k && JOIN.test(w.low))) return false;", ""],
  ["a comma read over", "if (w.last && k < form.length - 1) return false;", ""],
  ["an ordinary word earns it", "!(KNOWN.has(key) || ALIAS[key] ||", "!(true || ALIAS[key] ||"],
  ["an ordinary phrase earns it", ": LOOSE.has(key))) continue;", ": false)) continue;"],
  ["the index taken for its company", "|| (one && NEVER.has(key))", ""],
  ["the first name wins over the tagged one", "(tagged && !best.tagged) || ", ""],
  ["a possessive hides the name", ".replace(/'s?$/, \"\")", ""],
  ["the short form not learned", "if (cut.length < full.length) put(cut, t);", ""],
  ["an unlisted ticker in brackets", "if (told && S.at.has(told[1].toUpperCase()))", "if (told)"],
  ["everyday names forgotten", "[ALIAS, TAGGED].forEach", "[TAGGED].forEach"],
  ["an everyday short name without its tag", "&& !TAGGED[key])", ") || TAGGED[key]"],
  ["the shorter company wins", "form.length > best.n", "form.length < best.n"],
  ["subjects read in another order", 'for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i][2]', 'for (var i = TOPICS.length - 2; i >= 0; i--) if (TOPICS[i][2]'],
];
for (const [said, from, to] of PLANTS) {
  assert.strictEqual(SRC.split(from).length, 2, "the planted build's target occurs exactly once: " + said);
  let bad;
  try { bad = await battery(SRC.replace(from, () => to)); } catch (e) { bad = [String(e.message)]; }
  checks++;
  assert.ok(bad.length, "PLANTED WRONG BUILD NOT CAUGHT: " + said);
}
console.log(`\u2713 flows-headline-mark: ${checks} assertions, ${CASES.length} headlines, ${PLANTS.length} planted wrong builds each failed`);
