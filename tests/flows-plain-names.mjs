import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import * as HEAD from "../shared/flows-headline.js";
import * as NAMES from "../shared/flows-identity.js";
import * as NEWS from "../shared/flows-news.js";
import { reduceNews } from "../shared/flows-dossier-vendor.js";
import { loadMutated, ROOT } from "./truth/mutants.mjs";

let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const HEADLINES = [
  ["Larkspur Slows Its Move Out Of One Country - RTRS www.reuters.com/business/aut...", "Larkspur Slows Its Move Out Of One Country", "Reuters"],
  ["Larkspur To Freeze Hiring After Weak Sales - BBG .https://www.bloomberg.com/news/x-y?srnd=z", "Larkspur To Freeze Hiring After Weak Sales", "Bloomberg"],
  ["A New Model Can Break Into Some Apps - Information www.theinformation.com/briefings/ex...", "A New Model Can Break Into Some Apps", "The Information"],
  ["Minister Expected To Ask For More Time, Seek Extension - N12 www.site.test/news", "Minister Expected To Ask For More Time, Seek Extension", "N12"],
  ["Larkspur opens a second plant www.axios.com/2026/12/18/e...", "Larkspur opens a second plant", "Axios"],
  ["Larkspur opens a second plant (Reuters)", "Larkspur opens a second plant", "Reuters"],
  ["Larkspur &amp; Fenwick hires an industry leader &#8211; again", "Larkspur & Fenwick hires an industry leader \u2013 again", null],
  ["Council Says The Bridge Should Reopen By Spring \u2013 Letter Seen By Reuters", "Council Says The Bridge Should Reopen By Spring \u2013 Letter Seen By Reuters", null],
  ["Sentiment Dec F: 61.2 (est 60.4; prev 60.3) - Expectations: 63.1 (est 62.9; prev 63.4)", "Sentiment Dec F: 61.2 (est 60.4; prev 60.3) - Expectations: 63.1 (est 62.9; prev 63.4)", null],
  ["$SYN  A Broker Starts Larkspur With A Buy Rating, Price Objective $450", "A Broker Starts Larkspur With A Buy Rating, Price Objective $450", null],
  ["Larkspur Buys Plants As  A Rival Leaves", "Larkspur Buys Plants As A Rival Leaves", null],
  ["Larkspur Says It Will Not Sell.", "Larkspur Says It Will Not Sell.", null],
  ["Ask - BBG", "Ask - BBG", null],
  ["https://www.reuters.com/x", null, "Reuters"],
  ["www.example.test/abc The words after an address stay here", "The words after an address stay here", null],
  ["&lt;b&gt;Larkspur&lt;/b&gt; rises after results", "&lt;b&gt;Larkspur&lt;/b&gt; rises after results", null],
  ["Larkspur\u202e rises\u200b after results", "Larkspur rises after results", null],
  ["Larkspur wins a contract - Not A Known Outlet", "Larkspur wins a contract - Not A Known Outlet", null],
  ["  ", null, null], [null, null, null], [5, null, null],
];

const COMPANIES = [
  ["SYA101", "Larkspur, Inc. Class A Common Stock", "Larkspur, Inc.", "Larkspur"],
  ["SYA102", "Fenwick Solutions Corp Class A", "Fenwick Solutions Corp", "Fenwick Solutions"],
  ["SYA103", "Orrin plc Ordinary Shares", "Orrin plc", "Orrin"],
  ["SYA104", "Quillfeather Oyj American Depositary Shares", "Quillfeather Oyj", "Quillfeather"],
  ["SYA105", "Tamsin & Co. Inc.", "Tamsin & Co. Inc.", "Tamsin"],
  ["SYA106", "Verity and Company Incorporated", "Verity and Company Incorporated", "Verity"],
  ["SYA107", "The Marlowe Corporation", "The Marlowe Corporation", "Marlowe"],
  ["SYA108", "Hartley Worldwide Holdings Inc.", "Hartley Worldwide Holdings Inc.", "Hartley Worldwide"],
  ["SYA109", "Nu Holdings Ltd", "Nu Holdings Ltd", "Nu Holdings"],
  ["SYA110", "Ivers Group Incorporated", "Ivers Group Incorporated", "Ivers Group"],
  ["SYA111", "Copper Lane Gold Trust", "Copper Lane Gold Trust", "Copper Lane Gold Trust"],
  ["SYA112", "Pell Bancshares Incorporated", "Pell Bancshares Incorporated", "Pell Bancshares"],
  ["SYA113", "Company", "Company", "Company"],
  ["SYA114", "SLX N.V.", "SLX N.V.", "SLX"],
  ["SYA115", null, null, null],
];

const words = (s) => (s || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

function headlineBattery(M) {
  const bad = [];
  const say = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); };
  const run = (x) => { try { return M.headlineOf(x); } catch (error) { bad.push("threw: " + error.message); return { text: null, outlet: null }; } };
  for (const [raw, text, outlet] of HEADLINES) {
    const got = run(raw);
    say(got.text === text, "the words: " + JSON.stringify(raw) + " reads " + JSON.stringify(got.text));
    say(got.outlet === outlet, "the outlet: " + JSON.stringify(raw) + " is " + JSON.stringify(got.outlet));
    if (got.text !== null) say(run(got.text).text === got.text, "read twice it is the same: " + JSON.stringify(raw));
    say(got.text === null || !/https?:|www\./i.test(got.text), "no address is left: " + JSON.stringify(raw));
  }
  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pool = ["Larkspur", "raises", "its", "outlook", "3%", "$4.5B", "Q4", "in", "Asia,", "sources:", "say", "U.S.", "(est 4)", "\u2019s", "10-year"];
  for (let i = 0; i < 400; i++) {
    const s = Array.from({ length: 4 + Math.floor(rnd() * 10) }, () => pool[Math.floor(rnd() * pool.length)]).join(" ");
    say(run(s).text === s && run(s).outlet === null, "a plain headline is left as it came");
  }
  return bad;
}

function nameBattery(M) {
  const bad = [];
  const say = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); };
  const run = (f, ...a) => { try { return f(...a); } catch (error) { bad.push("threw: " + error.message); return null; } };
  for (const [, raw, full, short] of COMPANIES) {
    const f = run(M.companyName, raw), s = run(M.shortName, raw);
    say(f === full, "full: " + raw + " is " + f);
    say(s === short, "short: " + raw + " is " + s);
    if (f !== null) {
      say(run(M.companyName, f) === f && run(M.shortName, f) === s, "read twice it is the same: " + raw);
      say(words(f).every((w) => words(raw).includes(w)) && words(s).every((w) => words(raw).includes(w)), "no word is added: " + raw);
    }
  }
  const t = ["GOOG", "GOOGL", "CRWD", "SYA101", "FWONK", "SYA115"];
  const nm = ["Alphabet Inc Class C", "Alphabet Inc Class A", "Crowdstrike Holdings Inc", "Larkspur, Inc. Class A Common Stock", "Liberty Media Corporation Series C Liberty Formula One Common", null];
  const two = run(M.namesOf, t, nm) || { nm: [], sn: [] };
  say(two.nm[0] === "Alphabet Inc Class C" && two.nm[1] === "Alphabet Inc Class A" && two.sn[0] === "Alphabet" && two.sn[1] === "Alphabet", "two listings of one company keep their class in the full name");
  say(two.nm[2] === "CrowdStrike Holdings, Inc." && two.sn[2] === "CrowdStrike", "a company's own styling stands over the feed's");
  say(two.nm[3] === "Larkspur, Inc.", "one listing drops its class");
  say(two.nm[4] === "Liberty Media Corporation, Formula One Group" && two.sn[4] === "Formula One Group", "a tracking stock is named for what it tracks");
  say(two.nm[5] === null && two.sn[5] === null, "a name that is not held stays absent");
  const body = { v: 1, status: "ok", n: 2, t: ["SYA101", "SYA115"], nm: ["Larkspur, Inc. Class A Common Stock", null], lg: [7, 0], d: [1, 2] };
  const served = JSON.parse(run(M.namesServed, JSON.stringify(body)) || "{}");
  say(JSON.stringify(served) === JSON.stringify({ ...body, nm: ["Larkspur, Inc.", null], sn: ["Larkspur", null] }), "the served list keeps every other column");
  for (const odd of ["not json", "[]", "null", "{\"nm\":\"x\"}", "{\"t\":[\"A\"],\"nm\":[]}"]) say(run(M.namesServed, odd) === odd, "a body that is not the list passes through: " + odd);
  return bad;
}

function rowBattery(M) {
  const bad = [];
  const say = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); };
  const row = (over) => ({ created_at: "2026-12-18T10:00:00Z", headline: "Larkspur Slows Its Move Out Of One Country - RTRS www.reuters.com/a", source: "A Relay", is_major: false, tickers: ["SYA101"], tags: [], ...over });
  const f = M.newsFields(row()) || {};
  say(f.headline === "Larkspur Slows Its Move Out Of One Country" && f.source === "Reuters", "the one news row carries the words and the outlet that wrote them");
  say((M.newsFields(row({ headline: "Larkspur opens a plant" })) || {}).source === "A Relay", "a headline that names no outlet keeps the source it came from");
  say((M.newsFields(row({ source: "PR NewsWire", headline: "Larkspur opens a second plant - BBG" })) || {}).source === "PR NewsWire", "a release stays a release whatever it says");
  say(M.newsFields(row({ headline: "https://www.reuters.com/a" })) === null, "an address alone is not a headline");
  const both = M.shapeNews({ data: [row(), row({ headline: "Larkspur Slows Its Move Out Of One Country" })] }, { names: new Set() });
  say(both.rows.length === 1 && both.duplicates === 1, "the same headline with and without its address is one row");
  return bad;
}

eq(headlineBattery(HEAD), [], "THE CORRECT BUILD reads every headline shape");
eq(rowBattery(NEWS), [], "THE CORRECT BUILD writes the one news row");
eq(nameBattery(NAMES), [], "THE CORRECT BUILD names every company shape");

{
  const row = (over) => ({ created_at: "2026-12-18T10:00:00Z", headline: "Larkspur Slows Its Move Out Of One Country - RTRS www.reuters.com/a", source: "A Relay", is_major: false, tickers: ["SYA101"], tags: [], ...over });
  const d = reduceNews({ data: [row()] }, "SYA101");
  eq([d.rows[0].h, d.rows[0].src], ["Larkspur Slows Its Move Out Of One Country", "Reuters"], "a name's dossier reads the same words and outlet");
}

{
  const src = readFileSync(path.join(ROOT, "assets/js/flows-asset.js"), "utf8");
  const helper = (body) => {
    const win = { FlowsUI: Object.freeze({}) };
    const ctx = vm.createContext({ window: win, document: {}, fetch: async () => ({ ok: true, json: async () => body }), Map, Object, Array, String, Number, Math, Promise, encodeURIComponent });
    vm.runInContext(src, ctx);
    return win.FlowsUI.asset;
  };
  const list = { v: 1, status: "ok", t: ["GOOGL", "MSFT"], nm: ["Alphabet Inc Class A", "Microsoft Corporation"], sn: ["Alphabet", "Microsoft"], lg: [3, 0] };
  const a = helper(list);
  await a.load();
  eq([a.name("GOOGL"), a.short("GOOGL"), a.short("ZZZ")], ["Alphabet Inc Class A", "Alphabet", null], "THE PAGE HELPER hands a page both names");
  const old = helper({ ...list, sn: undefined });
  await old.load();
  eq(old.short("MSFT"), "Microsoft Corporation", "a list kept from before the short names answers with the full one");
}

const PLANTS = [
  ["shared/flows-headline.js", headlineBattery, [
    ["addresses kept", [["    addressed = true;\n    if (outlet === null) outlet = outletOfHost(rest);\n    return \" \";", "    addressed = true;\n    if (outlet === null) outlet = outletOfHost(rest);\n    return whole;"]]],
    ["the relay's code left in the words", [["      text = cut[1].replace(TAIL, \"\");", "      text = text;"]]],
    ["an unknown ending taken for an outlet", [["    if (said !== null && cut[1].length >= LEAST) {", "    if (cut[1].length >= LEAST) {"]]],
    ["a headline cut to one word", [["said !== null && cut[1].length >= LEAST", "said !== null"]]],
    ["markup written back", [["code !== 60 && code !== 62 && ", ""], ["const ENTITY = Object.freeze({ amp: \"&\",", "const ENTITY = Object.freeze({ lt: \"<\", gt: \">\", amp: \"&\","]]],
    ["entities left as they came", [["if (word) return own(ENTITY, word.toLowerCase()) ?? whole;", "if (word) return whole;"]]],
    ["hidden characters kept", [[".replace(UNSEEN, \" \")", ""]]],
    ["the address's outlet not read", [["    if (outlet === null) outlet = outletOfHost(rest);\n", ""]]],
    ["a full stop taken from every headline", [["  if (addressed) text = text.replace(TAIL, \"\");", "  text = text.replace(TAIL, \"\");"]]],
    ["the cashtag kept", [["  if (tag && tag[1].length >= LEAST) text = tag[1];", ""]]],
  ]],
  ["shared/flows-news.js", rowBattery, [
    ["the outlet not printed", [["said.outlet || newsSource(row.source)", "newsSource(row.source)"]]],
    ["a release credited to an outlet", [["newsFromWire(row) ? newsSource(row.source) : said.outlet", "said.outlet"]]],
    ["the headline stored as it came", [["  const headline = said.text;", "  const headline = text(row.headline);"]]],
  ]],
  ["shared/flows-identity.js", nameBattery, [
    ["share classes kept", [["  const issue = name.replace(SHARES, \"\");", "  const issue = name;"]]],
    ["the class kept on every name", [["(keepClass ? issue : issue.replace(CLASS, \"\"))", "issue"]]],
    ["the class lost where two listings share a name", [["seen.get(n) > 1 ? companyName(raws[i], { keepClass: true }) : n", "seen.get(n) > 1 ? n : n"]]],
    ["one legal ending taken, not all", [["for (let i = 0; i < 3; i++) {\n    const next", "for (let i = 0; i < 1; i++) {\n    const next"]]],
    ["a two-letter name left behind", [["if (held !== name && (/\\s/.test(held) || held.length >= 5)) name = held;", "if (held !== name) name = held;"]]],
    ["a name emptied", [["if (next === name || !/[\\p{L}\\p{N}]/u.test(next)) break;", "if (next === name) break;"], ["const LEGAL = /[,\\s]+(?:&\\s*|and\\s+)?", "const LEGAL = /[,\\s]*(?:&\\s*|and\\s+)?"]]],
    ["the group taken with the ending", [["const HOLDING = /[,\\s]+holdings?$/i;", "const HOLDING = /[,\\s]+(?:holdings?|group)$/i;"]]],
    ["the company's own styling ignored", [["(own[i] ? own[i][0] : companyName(raw))", "companyName(raw)"]]],
    ["the short names left out", [["return JSON.stringify({ ...body, ...namesOf(body.t, body.nm) });", "return JSON.stringify({ ...body, nm: namesOf(body.t, body.nm).nm });"]]],
    ["a broken list served as if it were one", [[" || body.t.length !== body.nm.length) return text;", ") return text;"]]],
    ["the article kept", [["  const bare = name.replace(/^the\\s+/i, \"\");", "  const bare = name;"]]],
  ]],
];
let salt = 1;
for (const [file, battery, list] of PLANTS) {
  for (const [name, edits] of list) {
    const M = await loadMutated(file, edits, { salt: salt++ });
    const bad = battery(M);
    ok(bad.length > 0, "A PLANTED WRONG BUILD (" + name + ") must fail");
    planted++;
  }
}
console.log(`✓ flows-plain-names: ${checks} checks, ${planted} planted wrong builds each failed — a headline without its address or its relay's code and with the outlet that wrote it, a company without its share class or legal ending`);
