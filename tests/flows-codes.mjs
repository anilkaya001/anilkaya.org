import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as CODES from "../shared/flows-codes.js";
import * as RANK from "../shared/flows-bar-rank.js";
import * as NEXT from "../shared/flows-bar-next.js";
import * as PAGES from "../shared/flows-pages.js";
import * as LAB_COPY from "../shared/flows-flowlab-copy.js";
import { createRouter } from "../server/router.js";
import { flowsPageRows } from "../server/routes/flows-pages.js";
import { ORACLE_BUNDLES, buildOracleBundle } from "../scripts/build-flows-oracle-bundle.mjs";
import { mulberry32 } from "../shared/flows-stats.js";
import { ALONE, ON } from "./lib/alone-pages.mjs";
import { CAPS, LIST } from "./lib/bar-names.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const tick = path.join(ROOT, "assets/js/flows-ticker.js"), TICKER_JS = fs.readFileSync(tick, "utf8");

const note = () => {
  const fails = [];
  return {
    fails,
    check: (c, m) => { if (!c) fails.push(m); },
    same: (a, b, m) => { try { assert.deepEqual(a, b); } catch { fails.push(m + " (got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b) + ")"); } },
  };
};

const GROUPS = ["name", "today", "market", "find", "calendar", "money", "macro", "tools", "lab", "site"];
const SAMPLE = "SYA101";

function tableBattery(C) {
  const { fails, check, same } = note(), sprite = new Set([...PAGES.overviewPage({ username: "x" }).matchAll(/<symbol id="g-([a-z0-9-]+)"/g)].map((m) => m[1]));
  same(C.CODE_GROUPS.map((g) => g.id), GROUPS, "the groups are the ten of the opening view, in order");
  check(C.CODES.length >= 60, "the table holds every function of the site (" + C.CODES.length + ")");
  same([...new Set(C.CODES.map((c) => c.code))].length, C.CODES.length, "no code is used twice");
  same([...new Set(C.CODES.map((c) => c.title))].length, C.CODES.length, "and no title");
  const said = new Set();
  for (const c of C.CODES) {
    const at = c.code + ": ";
    check(/^[A-Z][A-Z0-9]{1,5}$/.test(c.code), at + "two to six capitals or digits, typed without a shift key");
    check(GROUPS.includes(c.group), at + "it sits in a known group");
    check(sprite.has(c.glyph), at + "its glyph " + c.glyph + " is in the page's sprite");
    check(c.title.length >= 2 && c.title.length <= 26 && !/[.!?]$/.test(c.title), at + "its title is a plain label (" + c.title + ")");
    check(typeof c.says === "string" && /[.]$/.test(c.says) && c.says.trim().split(/\s+/).length <= 14 && c.says.split(/[.!?]\s/).length === 1, at + "its line is one sentence of at most fourteen words (" + c.says + ")");
    check(!said.has(c.says), at + "its line is its own");
    said.add(c.says);
    check(!/\bconviction\b|\bvendor\b|\btape\b|\bsignals?\b.*\bbuy\b/i.test(c.title + " " + c.says), at + "no word the site does not print");
    check(/^[a-z0-9 ]+$/.test(c.words) && c.words.split(" ").length >= 2, at + "its search words are lower case words");
    check(c.href !== null || c.named !== null, at + "it leads somewhere");
    check(c.href === null || (c.href.startsWith("/flows/") && !c.href.includes("{t}")), at + "its plain address is a page of the site");
    check(c.named === null || (c.named.startsWith("/flows/") && c.named.split("{t}").length === 2), at + "its named address takes the name once");
    check((c.group === "name") === (c.href === null), at + "a function of one name, and only such a function, needs a name");
    same(C.codeOf(c.code.toLowerCase()), c, at + "it is found whatever its case");
    same(C.addressOf(c, "BRK.B/x&y"), c.named === null ? null : c.named.replace("{t}", "BRK.B%2Fx%26y"), at + "a name is encoded into its address");
    same(C.addressOf(c), c.href, at + "with no name the plain address is used");
  }
  same([C.codeOf(""), C.codeOf(null), C.codeOf("NOPE1"), C.addressOf(null, "X")], [null, null, null, null], "an unknown code is nothing");
  same([C.slugOf("/flows/"), C.slugOf("/flows/market/#view=tide"), C.slugOf("/flows/?t=1"), C.slugOf("/flows/2/"), C.slugOf("/lab/"), C.slugOf("https://example.com/flows/")], ["overview", "market", "overview", "2", null, null], "an address names its page, and one off the site names none");
  same(C.openCodes("").length, 0, "with nothing open no code is offered");
  return fails;
}

const ALL_ON = { ...ON, FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_FALL: "on", FLOWS_2: "on", FLOWS_FLOWLAB: "on", FLOWS_LEDGER: "on", FLOWS_POSITIONING: "on", FLOWS_RESEARCH: "on", FLOWS_EVENTRISK: "on", FLOWS_EVENTRISK_HALTS: "on", FLOWS_DESIGN: "2", FLOWS_FRONT_DOOR: "on" };
const WRANGLER = Object.fromEntries([...fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8").matchAll(/^(FLOWS_[A-Z0-9_]+)\s*=\s*"([^"]*)"/gm)].map((m) => [m[1], m[2]]));
const GRID = [["everything on", ALL_ON, true], ["everything off", Object.fromEntries(Object.keys(ALL_ON).map((k) => [k, "off"])), false], ["owner only", Object.fromEntries(Object.keys(ALL_ON).map((k) => [k, "owner"])), null], ["as shipped", WRANGLER, null],
  ...Object.keys(ALL_ON).map((k) => [k + " off", { ...ALL_ON, [k]: "off" }, true]), ["the three rendered switches off", ALL_ON, false]];

const visit = (env, owner, extra) => {
  const part = () => (extra === null ? owner : extra);
  const router = createRouter(flowsPageRows({ currentFlowsUser: async () => ({ username: owner ? "anilkaya" : "member" }), readFlowsSummary: async () => null, isOwner: () => owner, scenesOn: part, voldeskOn: part, macroOn: part, macroLiveOn: part })), seen = new Map();
  return async (address) => {
    const url = new URL(address, "https://anilkaya.org"), key = url.pathname + url.search;
    if (!seen.has(key)) seen.set(key, router.handle({ request: new Request(url), url, env, ctx: {} }).then(async (r) => (r ? { status: r.status, html: r.status === 200 ? await r.text() : "" } : { status: 0, html: "" }), (e) => ({ status: e.status || 500, html: "" })));
    return seen.get(key);
  };
};

const aliases = (file) => Object.fromEntries([...(/alias: \{([^}]*)\}/.exec(fs.readFileSync(path.join(ROOT, "assets/js/" + file), "utf8")) || ["", ""])[1].matchAll(/([a-z]+): "([a-z]+)"/g)].map((m) => [m[1], m[2]]));
const ALIAS = { "/flows/events/": aliases("flows-events.js"), "/flows/macro/": aliases("flows-macro.js"), "/flows/positioning/": aliases("flows-pos.js"), "/flows/flowlab/": LAB_COPY.OLD_VIEWS };
const held = (html, address, view) => { const at = address.split(/[?#]/)[0], word = (ALIAS[at] || {})[view] || (new RegExp('data-moved="[^"]*\\b' + view + ":([a-z]+)").exec(html) || [])[1] || view; return new RegExp('data-(?:tab|v|view)="' + word + '"').test(html); };
const MODULES = new Set([...TICKER_JS.matchAll(/id: "m-([A-Za-z]+)"/g)].map((m) => m[1]).concat([...(/const PANEL_MOD = \{([\s\S]*?)\};/.exec(TICKER_JS) || ["", ""])[1].matchAll(/([A-Za-z_]+): "/g)].map((m) => m[1])));
const CELLS = new Set([...(/const HASH_CELL = \{([^}]*)\}/.exec(TICKER_JS) || ["", ""])[1].matchAll(/([a-z]+): "/g)].map((m) => m[1]));
const DECLARED = { fin: "fin", private: "private", response: "response", days: "sheets", hedgemap: "hedgemap", why: "sheets" };

async function leads(get, address) {
  const page = await get(address.split("#")[0]);
  if (page.status !== 200) return "status " + page.status;
  if (!/data-defer="bar"/.test(page.html) && !address.startsWith("/flows/about/")) return "not a member's page";
  const view = CODES.viewOf(address), hash = /#([A-Za-z]+)$/.exec(address), chart = /[?&]chart=([a-z]+)/.exec(address);
  if (view && !held(page.html, address, view) && !(address.startsWith("/flows/status/") && new RegExp('"' + view + '"').test(fs.readFileSync(path.join(ROOT, "assets/js/flows-status.js"), "utf8")))) return "no view " + view;
  if (view === "halts" && !page.html.includes('data-halts="on"')) return "the halts stream is off for this reader";
  if (hash && address.startsWith("/flows/ticker/") && hash[1] !== "ftGrid" && !MODULES.has(hash[1]) && !CELLS.has(hash[1])) return "no module " + hash[1];
  if (hash && DECLARED[hash[1]] && !page.html.includes('data-defer="' + DECLARED[hash[1]] + '"')) return "module " + hash[1] + " is not on this reader's page";
  if (chart && chart[1] === "response" && !page.html.includes('data-defer="response"')) return "no response tab";
  return null;
}

async function routeBattery(C) {
  const { fails, check, same } = note();
  let read = 0;
  for (const [title, env, extra] of GRID) {
    for (const owner of [true, false]) {
      const get = visit(env, owner, extra), at = title + (owner ? ", an owner" : ", a member") + ": ";
      const home = await get("/flows/"), open = (/data-defer="bar"[^>]*data-open="([^"]*)"/.exec(home.html) || [])[1];
      check(typeof open === "string" && open.length > 0, at + "the page tells the bar what is open");
      const got = new Map(C.openCodes(open || "").map((c) => [c.code, c]));
      for (const c of C.CODES) {
        const mine = got.get(c.code) || { href: null, named: null };
        for (const [what, raw, shown] of [["plain", c.href, mine.href], ["named", c.named, mine.named]]) {
          if (raw === null) { check(shown === null, at + c.code + " has no " + what + " address to show"); continue; }
          const why = await leads(get, raw.replace("{t}", SAMPLE));
          read++;
          if (shown !== null && why !== null) fails.push(at + c.code + " is offered, and its " + what + " address leads nowhere: " + why);
          if (shown === null && why === null) fails.push(at + c.code + " is hidden, and its " + what + " address is open to this reader");
        }
      }
    }
  }
  check(read > 2500, "every address was read under every switch by both readers (" + read + ")");
  const everything = new Map(C.openCodes(EVERYTHING).map((c) => [c.code, c]));
  same(C.CODES.filter((c) => !everything.has(c.code)).map((c) => c.code), [...C.AWAITING], "with every switch on, the only codes left out are those whose page is still to come");
  return fails;
}

const EVERYTHING = ALONE.map((p) => p.key).join(" ") + " overview long short watch market network now desk strategy ticker moves rotation waterfall 2 flowlab ledger macro events political positioning status atlas about scenes voldesk eventrisk halts design research";

const TYPED = [
  ["nvra", "NVRA"], ["NVRA", "NVRA"], ["$nvra", "NVRA"], ["Nvra", "NVRA"], [" nvra", "NVRA"], ["novera", "NVRA"], ["nov", "NOVA"], ["nova", "NOVA"], ["novera dev", "NVRA"], ["devices", "NVRA"], ["aprilia", "APRL"], ["april", "APRL"], ["apr", "APR"], ["ap", "APRL"], ["a", "A"], ["f", "F"], ["t", "T"],
  ["mu", "MU"], ["mica", "MICA"], ["micaline", "MICA"], ["tesselink", "TSLK"], ["teselink", "TSLK"], ["tessalink", "TSLK"], ["tesselnik", "TSLK"], ["tsl", "TSL"], ["tslk", "TSLK"], ["fordham", "F"], ["fordham motors", "F"], ["telegraph lines", "T"], ["bf.b", "BFB"], ["BF.B", "BFB"], ["brk.b", "BRKB"], ["brk/b", "BRKB"], ["berkshire", "BRKB"],
  ["google", "GOOGL"], ["facebook", "META"], ["s&p 500", "SPY"], ["S&P", "SPY"], ["nasdaq", "QQQ"], ["russell 2000", "IWM"], ["dow jones", "DIA"], ["gold", "GLD"], ["gold miners", "GDX"], ["bitcoin", "IBIT"], ["oil", "USO"], ["long bonds", "TLT"], ["joint & bone", "JNT"], ["joint and bone", "JNT"], ["odell", "ODP"], ["o'dell", "ODP"], ["soci\u00e9t\u00e9 ardente", "SRDT"], ["societe", "SRDT"], ["7stone", "SVN"], ["homestead", "HD"], ["costmere wholesale", "COST"],
  ["gex", ".GEX"], ["tide", ".TIDE"], ["TIDE", ".TIDE"], ["home", ".HOME"], ["fx", ".FX"], ["vol", ".VOL"], ["earn", ".EARN"], ["earnings", ".EARN"], ["earnings calendar", ".EARN"], ["yield curve", ".RATES"], ["curve", ".RATES"], ["watchlist", ".WATCH"], ["insider", ".INSD"], ["congress", ".CONG"], ["dark pool", ".PRINT"], ["short interest", ".SHRT"], ["halts", ".HALT"], ["macro", ".MACRO"], ["strategy", ".VIEW"], ["premium desk", ".DESK"], ["the tide", ".TIDE"], ["go home", ".HOME"], ["open watchlist", ".WATCH"], ["currencies", ".FX"], ["seasonality", ".SEAS"], ["keyboard", ".ABOUT"], ["what is flows", ".ABOUT"], ["how far it moves", ".MOVE"], ["iv rank", ".VOL"],
  ["net", "NET"], ["lab", "LAB"], ["car", "CAR"], ["all", "ALL"], ["on", "ON"],
  ["nvra gex", "NVRA.GEX"], ["gex nvra", "NVRA.GEX"], ["NVRA GEX", "NVRA.GEX"], ["nvra gamma", "NVRA.GEX"], ["nvra earnings", "NVRA.EARN"], ["novera smile", "NVRA.SURF"], ["t vol", "T.VOL"], ["nvra financials", "NVRA.FIN"], ["ledger mica", "MICA.LEDG"], ["nvra move", "NVRA.MOVE"], ["tesselink surface", "TSLK.SURF"], ["apr chart", "APR.PRICE"], ["gamma for nvra", "NVRA.GEX"], ["show me nvra", "NVRA"], ["nvra please", "NVRA"],
  ["what moved today", "?"], ["is nvra vol rich?", "?"], ["compare nvra and mica", "?"], ["NVRA vs MICA", "?"], ["why did TSLK fall", "?"], ["how rich is mu", "?"], ["who reports this week", "?"], ["chance nvra above 200", "?"], ["cheapest volatility in technology", "?"], ["qwertyuiopas", "?"], ["? tide", "?"], ["tide?", "?"], ["most expensive options", "?"], ["rank iv", "?"],
  ["zzzz", "ZZZZ"], ["ZZQQ", "ZZQQ"],
];
const WITH = [["gex", "NVRA", "NVRA.GEX"], ["odds", "NVRA", "NVRA.ODDS"], ["earnings", "NVRA", ".EARN"], ["tide", "NVRA", ".TIDE"], ["surface", "MICA", "MICA.SURF"], ["mica gex", "NVRA", "MICA.GEX"], ["t", "NVRA", "T"], ["hedging", "NVRA", "NVRA.HEDGE"], ["is it rich?", "NVRA", "?"]];

function rankBattery(R, C = CODES) {
  const { fails, check, same } = note(), names = { t: LIST.map((x) => x[0]), nm: LIST.map((x) => x[1]) }, index = R.indexNames(names, new Map(Object.entries(CAPS))), codes = C.openCodes(EVERYTHING), ctx = (o = {}) => ({ index, codes, recent: [], subject: null, page: "overview", ...o });
  const first = (text, o) => { const got = R.rankBar(text, ctx(o)), r = got.rows[got.pick]; return r ? (r.kind === "ask" ? "?" : r.key) : null; };
  for (const [text, want] of TYPED) same(first(text), want, "typed \u201c" + text + "\u201d");
  for (const [text, subject, want] of WITH) same(first(text, { subject }), want, "on " + subject + "\u2019s page, typed \u201c" + text + "\u201d");
  for (const [text] of TYPED) {
    const got = R.rankBar(text, ctx()), at = "\u201c" + text + "\u201d: ", keys = got.rows.map((r) => r.key);
    same(got.rows.filter((r) => r.kind === "ask").length, 1, at + "the question is offered once");
    same(got.rows[got.rows.length - 1].kind, "ask", at + "and last");
    same(new Set(keys).size, keys.length, at + "no row twice");
    check(got.rows.length <= R.BAR.NAMES + R.BAR.CODES + 1 || /\s$/.test(text), at + "the list stays short (" + got.rows.length + ")");
    check(got.rows.every((r) => r.kind === "ask" ? r.href === null : r.kind === "name" ? r.href === "/flows/ticker/?t=" + r.t : r.needs ? r.href === null : r.href === C.addressOf(C.codeOf(r.code), r.t)), at + "every row leads where its code says");
  }
  const nvra = R.rankBar("nvra ", ctx());
  same(nvra.rows[0].key, "NVRA", "a name and a space keeps the name first");
  same(nvra.rows.slice(1, -1).map((r) => r.key), codes.filter((c) => c.named !== null).map((c) => "NVRA." + c.code), "and lists every function of one name after it, in the table's order");
  const gex = R.rankBar("GEX ", ctx());
  check(gex.rows.slice(0, -1).length >= 7 && gex.rows.slice(0, -1).every((r) => r.code === "GEX" && r.t), "a function of one name and a space lists names for it");
  same(gex.rows[0].t, "SPY", "largest first, the index funds among them");
  same(R.rankBar("GEX ", ctx({ recent: ["MU"] })).rows[0].t, "MU", "and a name used lately before them");
  same(R.rankBar("ap", ctx({ recent: ["APT"] })).rows[0].t, "APT", "among names that match alike, one used lately comes first");
  same(R.rankBar("apr", ctx({ recent: ["APRL"] })).rows[0].t, "APR", "but never before the exact ticker");
  const gexAlone = R.rankBar("gex", ctx()).rows[0];
  same([gexAlone.needs, gexAlone.href], [true, null], "a function of one name, with no name, waits for one");
  same(R.rankBar("nvra gex", ctx()).rows.slice(0, -1).every((r) => r.t === "NVRA") && R.rankBar("nvra gex", ctx()).rows.length > 8, true, "after a name and its function come the name's other functions");
  const both = R.rankBar("net", ctx()).rows.map((r) => r.key);
  check(both.indexOf("NET") === 0 && both.indexOf(".NET") === 1, "a ticker that is also a code comes first and the code next (" + both.slice(0, 3).join(" ") + ")");
  const open = R.rankBar("zzzz", ctx()).rows[0];
  same([open.open, open.nm], [true, null], "a ticker the list does not hold can still be opened, and is marked");
  same(R.rankBar("nvra 200 calls", ctx()).rows.some((r) => r.kind === "ask"), true, "anything typed can be asked");

  const start = R.rankBar("", ctx({ recent: ["MU", "NVRA.GEX", ".TIDE", "GONE1", "ZZZZ"], subject: null }));
  same([start.opening, start.rows.filter((r) => r.sec === "recent").map((r) => r.key)], [true, ["MU", "NVRA.GEX", ".TIDE"]], "opened empty, what was used lately comes first and a name no longer listed is left out");
  same(start.rows.filter((r) => r.sec === "ask").length, 3, "then three questions");
  same(start.rows.filter((r) => GROUPS.includes(r.sec)).map((r) => r.code), GROUPS.flatMap((g) => C.CODES.filter((c) => c.group === g && codes.some((x) => x.code === c.code)).map((c) => c.code)), "then every open code, by group");
  const named = R.rankBar("", ctx({ subject: "MICA", recent: ["MICA", "MU"] }));
  same(named.rows.filter((r) => r.sec === "recent").map((r) => r.key), ["MU"], "on a name's page that name is not listed as used lately");
  check(named.rows.filter((r) => r.sec === "subject").every((r) => r.t === "MICA" && r.href.includes("MICA")) && named.rows.filter((r) => r.sec === "subject").length === codes.filter((c) => c.named !== null).length, "its functions are listed for it");
  check(named.rows.filter((r) => r.sec === "ask").every((r) => r.q.includes("MICA")), "and the questions are about it");
  same(R.rankBar("", ctx({ picked: true })).rows.find((r) => r.sec === "ask").q, R.PICKED, "with a cluster picked in the Waterfall the first question is about it");

  const rnd = mulberry32(20261221), junk = ["", " ", "\u0000", "\u202e", "$$$", "...", "<img src=x onerror=1>", "a".repeat(5000), "\ud83d\ude80 nvra", "NVRA".repeat(400), "%00", "__proto__", "constructor", "toString", "?", "? ", "-", "/", "\\", "' or 1=1", "\u0130stanbul"];
  for (let i = 0; i < 400; i++) junk.push(Array.from({ length: 1 + Math.floor(rnd() * 24) }, () => String.fromCharCode(32 + Math.floor(rnd() * 95))).join(""));
  for (const text of junk) {
    try {
      const got = R.rankBar(text, ctx());
      if (!got.opening && String(text).trim().replace(/^\?\s*/, "") && (got.rows.length === 0 || !got.rows[got.pick])) fails.push("junk " + JSON.stringify(text.slice(0, 30)) + " left nothing to choose");
      if (got.rows.some((r) => r.href && !r.href.startsWith("/flows/"))) fails.push("junk " + JSON.stringify(text.slice(0, 30)) + " made an address off the site");
      if (got.rows.some((r) => r.kind === "ask" && r.q.length > R.BAR.TEXT)) fails.push("junk made a question longer than the box holds");
    } catch (e) { fails.push("junk " + JSON.stringify(text.slice(0, 30)) + " threw: " + e.message); }
  }

  same(R.readRecent("a=1; fx_recent=NVRA~.TIDE~NVRA.GEX~NVRA~bad key~<x>~" + "Z".repeat(20) + "~BRK.B~BRK-B.GEX; b=2"), ["NVRA", ".TIDE", "NVRA.GEX", "BRK.B", "BRK-B.GEX"], "the cookie is read for keys alone, each once");
  same(R.readRecent("fx_recent=" + Array.from({ length: 40 }, (_, i) => "T" + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26))).join("~")).length, R.BAR.RECENT_KEEP, "and never more than it keeps");
  same([R.readRecent(""), R.readRecent(null), R.readRecent("fx_recentx=NVRA")], [[], [], []], "no cookie is no memory");
  same(R.nextRecent(["A", "B", "C"], "B"), ["B", "A", "C"], "what was just used moves to the front");
  same(R.nextRecent(["A"], "not a key"), ["A"], "and a string that is no key is not kept");
  const cookie = R.recentCookie(["NVRA", ".TIDE"]);
  check(/^fx_recent=NVRA~\.TIDE; Path=\/flows; Max-Age=31536000; SameSite=Lax$/.test(cookie), "the cookie is first party, on /flows, for a year (" + cookie + ")");
  same(R.readRecent(cookie.split(";")[0]), ["NVRA", ".TIDE"], "and reads back what was written");

  const cost = (h, cuts) => cuts.reduce((s, [a, b]) => s + h.slice(a, b).reduce((x, y) => x + y, 0) ** 2, 0);
  const brute = (h, n) => { let best = Infinity; const go = (at, left, acc) => { if (left === 1) { best = Math.min(best, acc + h.slice(at).reduce((x, y) => x + y, 0) ** 2); return; } for (let i = at + 1; i <= h.length - left + 1; i++) go(i, left - 1, acc + h.slice(at, i).reduce((x, y) => x + y, 0) ** 2); }; go(0, Math.min(n, h.length), 0); return best; };
  for (let i = 0; i < 60; i++) {
    const h = Array.from({ length: 1 + Math.floor(rnd() * 9) }, () => 2 + Math.floor(rnd() * 14)), n = 1 + Math.floor(rnd() * 5), cuts = R.splitColumns(h, n);
    if (Math.abs(cost(h, cuts) - brute(h, n)) > 1e-9 || cuts[0][0] !== 0 || cuts[cuts.length - 1][1] !== h.length || cuts.some(([a, b], k) => b <= a || (k && a !== cuts[k - 1][1]))) fails.push("columns of " + JSON.stringify(h) + " in " + n + " are not the most even split in order: " + JSON.stringify(cuts));
  }
  return fails;
}

const V = {
  name: { kind: "name", t: "MICA", px: 212.4, names: undefined }, odds: { kind: "odds", t: "MICA", px: null }, flagged: { kind: "flagged", rows: [["NVRA", "C"], ["MU", "P"]] }, screen: { kind: "screen", rows: [["TSLK", 1], ["MU", 0.5]] },
  compare: { kind: "compare", names: ["NVRA", "MICA"] }, partners: { kind: "partners", t: "MU", rows: [["TSLK", 0.7, 0.01]] }, reports: { kind: "reports", days: [{ d: "2026-12-22", rows: [] }, { d: "2026-12-23", rows: [["KO", 1, 0.02, "bmo"]] }] }, ledger: { kind: "ledger" },
};

function nextBattery(N) {
  const { fails, check, same } = note();
  same([0.8, 9.6, 21, 98, 212.4, 480, 1234.5].map(N.roundAbove), ["1", "10.5", "22.5", "105", "225", "525", "1300"], "the price asked about is a round one about a twentieth above");
  same([null, 0, -3, NaN, "x"].map(N.roundAbove), [null, null, null, null, null], "and no price is made from none");
  for (const p of [0.31, 1.7, 12.3, 44.9, 99, 180, 640, 2210, 9800]) { const k = Number(N.roundAbove(p)); check(k > p * 1.04 && k <= p * 1.12 + 0.5, "a price of " + p + " is asked at " + k); }
  same(N.followUps([], ""), ["What is unusual today?", "What moved beyond its typical day?", "Who reports this week?"], "with nothing drawn it offers three questions on the market");
  same(N.followUps([V.name], "how is mica doing"), ["Is MICA vol rich?", "Where is dealer gamma for MICA?", "Chance MICA finishes above 225?"], "after a name: its volatility, its gamma, a price above it");
  same(N.followUps([V.compare], "compare nvra and mica")[0], "Where is dealer gamma for NVRA?", "after a comparison: one of the two");
  same(N.followUps([V.partners], "what moves with mu")[0], "Compare MU and TSLK", "after what moves with it: the closest of them beside it");
  same(N.followUps([V.flagged], "what is unusual today")[0], "What is unusual in NVRA?", "after the market's flagged windows: the largest name");
  check(N.followUps([V.reports], "x").some((q) => q.includes("KO")), "the calendar's own first name is asked about");
  same(N.followUps([{ kind: "contract", t: "MICA", px: null }, V.name], "mica 225c jan 15"), ["Is MICA vol rich?", "Where is dealer gamma for MICA?", "What moves with MICA?"], "after a contract, whose chance is on its card: no second chance of the same kind");
  same([N.followUps([{ kind: "define", key: "vanna", t: null, next: "Where is dealer gamma for SPY?" }], "what is vanna")[0], N.followUps([{ kind: "define", key: "iv30", t: "MICA", next: "Is MICA vol rich?" }], "what is iv30")[0]], ["Where is dealer gamma for SPY?", "Is MICA vol rich?"], "after a definition: the question that shows the thing itself");
  for (const [k, v] of Object.entries(V)) {
    const got = N.followUps([v], "what is unusual today");
    check(got.length === 3 && new Set(got).size === 3 && got.every((q) => q.length <= N.NEXT.text), k + ": three different questions that fit a chip");
    check(!got.some((q) => q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === "what is unusual today"), k + ": never the question just asked");
    check(got.every((q) => !/\b(will|should|buy|sell)\b/i.test(q)), k + ": and none of them asks for advice (" + got.join(" / ") + ")");
  }
  same(N.followUps([{ kind: "name", t: "<b>x</b>" }], "").some((q) => /[<>]/.test(q)), false, "a string that is no ticker never becomes a question");
  same(N.followUps(null, null).length, 3, "and nothing at all is still three questions");
  return fails;
}

deep(tableBattery(CODES), [], "THE CODES TABLE: sixty and more codes, each used once, each with a plain title, one short sentence, a glyph of the sprite and an address that takes a name once");
checks += CODES.CODES.length * 13;
deep(await routeBattery(CODES), [], "EVERY ADDRESS RESOLVES: under every switch, for a member and an owner, a code is offered exactly when its page answers this reader and carries the view, module or tab it names");
checks += CODES.CODES.length * GRID.length * 2;
const ranked = rankBattery(RANK);
deep(ranked, [], "THE RANKING: " + TYPED.length + " typed inputs and " + WITH.length + " on a name's page choose what a reader means; junk, oversized and hostile text never throws and never leaves the site");
checks += TYPED.length * 6 + WITH.length + 480;
ok(TYPED.length + WITH.length >= 120, "more than eighty typed inputs are held (" + (TYPED.length + WITH.length) + ")");
deep(nextBattery(NEXT), [], "THE NEXT QUESTIONS: three, different, short, on what was just drawn, and never the one just asked");
checks += 40;

for (const spec of ORACLE_BUNDLES.filter((x) => /flows-(?:bar-kit|define)\.bundle/.test(x.out))) {
  ok(fs.readFileSync(path.join(ROOT, spec.out), "utf8") === await buildOracleBundle(spec), spec.out + " is the build of its sources (else run node scripts/build-flows-oracle-bundle.mjs)");
}
ok(ORACLE_BUNDLES.filter((x) => /flows-(?:bar-kit|define)\.bundle/.test(x.out)).length === 2, "both of the bar's bundles are built by the one script");

const TABLE_PLANTS = [
  ["two codes alike", [['row("macro", "FX", "Currencies"', 'row("macro", "CMDT", "Currencies"']]],
  ["a glyph the sprite lacks", [['{ glyph: "gamma" }),\n  row("name", "FLOW"', '{ glyph: "gammas" }),\n  row("name", "FLOW"']]],
  ["a line of two sentences", [['HOME: "The market on one screen: tide, boards, leaders and what changed."', 'HOME: "The market. On one screen."']]],
  ["a name left out of its address", [['const TICKER = "/flows/ticker/?t={t}";', 'const TICKER = "/flows/ticker/?t=";']]],
  ["a name put in raw", [["encodeURIComponent(ticker)", "ticker"]]],
  ["codes matched by case", [["BY_CODE.get(String(code || \"\").toUpperCase())", "BY_CODE.get(String(code || \"\"))"]]],
];
const ROUTE_PLANTS = [
  ["a view the page does not have", [['MARKET + "volatility"', 'MARKET + "voldesks"']]],
  ["a page that is gone", [['"/flows/now/"', '"/flows/unusual/"']]],
  ["a module the name's page does not have", [['TICKER + "#movelab"', 'TICKER + "#moves"']]],
  ["a gated view offered to everyone", [['EVENTS + "halts", null, { glyph: "stop", need: "halts" }', 'EVENTS + "halts", null, { glyph: "stop" }']]],
  ["the owner's page offered to a member", [["open.has(slugOf(address)) &&", "true &&"]]],
  ["the named half behind the plain half's gate", [["named = passes(c.named, c.needNamed, set)", "named = plain && passes(c.named, c.needNamed, set)"]]],
  ["a page still to come offered now", [["export function openCodes(open) {\n  const set = words(open);", "export function openCodes(open) {\n  const set = words(open);\n  set.add(\"screen\");"]]],
];
const RANK_PLANTS = [
  ["size ignored", [["index.mass[b[1]] - index.mass[a[1]] || (index.t[a[1]]", "(index.t[a[1]]"]]],
  ["what was used lately ignored", [["recent && tier >= 20 && recent.has(index.t[i]) ? 1.5 : 0", "0"]]],
  ["what was used lately put before the exact ticker", [["recent && tier >= 20 && recent.has(index.t[i]) ? 1.5 : 0", "recent && recent.has(index.t[i]) ? 40 : 0"]]],
  ["no everyday names", [["Object.hasOwn(ALIASES, folded.join(\" \")) ? ALIASES[folded.join(\" \")] : null", "null"]]],
  ["a slip of one letter lost", [["if (!hits.length && flat.length >= 5 && folded.length === 1)", "if (false)"]]],
  ["the function read only after the name", [["for (const flip of [false, true])", "for (const flip of [false])"]]],
  ["a question read as a name", [["if (raw.length > 1 && ASKING.has(raw[0].toLowerCase().replace(/[^a-z']/g, \"\"))) return true;", ""]]],
  ["a code before the ticker of the same letters", [["const base = f.score < 1 ? 5 : f.score;", "const base = f.score < 1 ? -1 : f.score;"]]],
  ["the name's page forgotten", [["if (f.code.named !== null && subject)", "if (false)"]]],
  ["the question not offered", [["if (ask.q) rows.push(ask);", "if (ask.q && !rows.length) rows.push(ask);"]]],
  ["accents kept", [["import { ALIASES, STAND_IN, fold, oneEdit } from \"./flows-ask-alias.js\";", "import { ALIASES, STAND_IN, fold as plain, oneEdit } from \"./flows-ask-alias.js\";\nconst fold = (s) => (/[\\u0080-\\uffff]/.test(String(s ?? \"\")) ? String(s).toLowerCase() : plain(s));"]]],
  ["a name no longer listed recalled", [["return index.at.has(t) ? nameRow(t, namedAt(index, t), 0) : null;", "return nameRow(t, namedAt(index, t), 0);"]]],
  ["the cookie on the whole site", [["; Path=/flows;", "; Path=/;"]]],
  ["any text kept in the cookie", [["k.length <= 16 && RECENT_KEY.test(k)", "k.length > 0"]]],
  ["uneven columns", [["const v = cost[c - 1][j] + sum * sum;", "const v = cost[c - 1][j] + sum;"]]],
  ["the box's limit dropped", [["String(input ?? \"\").slice(0, BAR.TEXT)", "String(input ?? \"\")"]]],
];
const NEXT_PLANTS = [
  ["the question just asked offered again", [[".trim() !== said) out.push(text);", ".trim() !== \"\\u0000\") out.push(text);"]]],
  ["any string taken for a ticker", [["typeof t === \"string\" && TICKER.test(t)", "typeof t === \"string\""]]],
  ["a price under the last one", [["price * 1.05", "price * 0.95"]]],
  ["a contract's own chance asked again under it", [[" && !has(\"contract\", one)", ""]]],
  ["a definition followed by the market's calendar", [["if (first.kind === \"define\" && typeof first.next === \"string\") add(first.next);", ""]]],
  ["the same offers whatever was drawn", [["const first = shown[0], one = leadOf(first)", "const first = shown[0], one = null && leadOf(first)"]]],
];
for (const [list, rel, battery, what] of [[TABLE_PLANTS, "shared/flows-codes.js", tableBattery, "table"], [ROUTE_PLANTS, "shared/flows-codes.js", routeBattery, "routes"], [RANK_PLANTS, "shared/flows-bar-rank.js", rankBattery, "ranking"], [NEXT_PLANTS, "shared/flows-bar-next.js", nextBattery, "next questions"]]) {
  for (const [title, transforms] of list) {
    const M = await loadMutated(rel, transforms);
    const got = await Promise.resolve().then(() => battery(M)).catch((e) => ["threw " + e.message]);
    ok(got.length > 0, "PLANTED (" + what + "): " + title + " must fail");
  }
}

console.log(`\u2713 flows-codes: ${checks} checks; ${CODES.CODES.length} codes resolve under ${GRID.length} settings for a member and an owner, ${TYPED.length + WITH.length} typed inputs choose what a reader means, ${TABLE_PLANTS.length + ROUTE_PLANTS.length + RANK_PLANTS.length + NEXT_PLANTS.length} planted wrong builds fail`);
