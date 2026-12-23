import assert from "node:assert/strict";
import * as K from "../server/http.js";
import { createRouter } from "../server/router.js";
import { flowsPageRows, FLOWS_PAGE_SLUGS, FLOWS_PUBLIC_SLUGS, FLOWS_GONE_SLUGS } from "../server/routes/flows-pages.js";
import { bookShell } from "../shared/flows-book-shell.js";
import { FLOWS_NAV, FLOWS_PAGES, FLOWS_TABS, ownerNav } from "../shared/flows-pages.js";
import { positioningMode } from "../shared/flows-pos-switch.js";
import { load as loadResearch } from "../shared/flows-research-model.js";
import { workerSource, expect, absent, moduleSource } from "./lib/source-scan.mjs";
import { ALONE, OFF, ON, RAIL, aloneAt, countRow, drawnOn, lent, openTo, rowOf, shownToAll, withRow, withoutLent, withoutRow } from "./lib/alone-pages.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const { HttpError, redirect, requireMethod } = K;
const STUB = { currentFlowsUser: async () => null, readFlowsSummary: async () => null, isOwner: () => false };
const table = createRouter(flowsPageRows(STUB));

const SLUGS = ["", "long", "short", "watch", "market", "network", "now", "desk", "strategy", ...ALONE.map((p) => p.key), "ticker", "moves", "rotation", "waterfall", "flowlab", "ledger", "macro", "events", "political", "positioning", "status", "atlas"];
eq(FLOWS_PAGE_SLUGS, SLUGS, "the page list is the gated pages in their old order, the Network and Flagged now pop-outs after Market, the pages the new design alone has after Strategy, the gated Moves, Rotation, Waterfall and Flow Lab pages before the ledger, and the authenticated atlas; the four pages of the retired wires product are gone from it");
eq(FLOWS_PUBLIC_SLUGS, ["about"], "the public front door serves About");
const expectedPaths = ["/flows", "/flows/login/"];
for (const slug of SLUGS) {
  expectedPaths.push("/flows/" + (slug ? slug + "/" : ""));
  if (slug) expectedPaths.push("/flows/" + slug);
}
for (const slug of FLOWS_PUBLIC_SLUGS) expectedPaths.push("/flows/" + slug + "/", "/flows/" + slug);
const researchPaths = ["/flows/research/", "/flows/research"];
expectedPaths.push(...researchPaths);
eq(FLOWS_GONE_SLUGS, ["2", "ask", "track", "history", "unusual", "glossary"], "the removed pages are Flows 2, Ask, Track, History, Unusual and the Glossary");
const GONE_TO = { unusual: "/flows/", glossary: "/flows/about/" };
const goneTarget = (path) => "https://anilkaya.org" + (GONE_TO[path.split("/")[2]] || "/flows/");
const gonePaths = FLOWS_GONE_SLUGS.flatMap((slug) => ["/flows/" + slug + "/", "/flows/" + slug]);
expectedPaths.push(...gonePaths);
eq(table.rows.map((r) => r.path), expectedPaths, "the family includes the signed-in pages, the public pages, and the research and retired aliases");
ok(table.rows.every((r) => r.auth === "none" && r.methods.join() === "GET,HEAD"), "every row is GET and HEAD with no gate: an anonymous visitor gets the login page, not a 401");
ok(new Set(table.rows.map((r) => r.id)).size === table.rows.length && table.rows.every((r) => r.id.startsWith("flows.pages.")), "ids are unique and namespaced");
eq(table.rows.filter((r) => r.path.length > "/flows/".length && !r.path.endsWith("/")).map((r) => r.path.slice("/flows/".length)),
  [...SLUGS.filter(Boolean), ...FLOWS_PUBLIC_SLUGS, "research", ...FLOWS_GONE_SLUGS], "the bare redirects include the research alias and one per routed page other than the overview");

{
  const call = (user, path, env = {}) => {
    const url = new URL(path, "https://anilkaya.org");
    const router = createRouter(flowsPageRows({
      ...scenario(user ? { username: user } : null).deps, macroOn: (e) => e.FLOWS_MACRO === "on",
    }));
    return router.handle({ request: new Request(url), url, env, ctx: {} });
  };
  const anonymous = await call(null, "/flows/atlas/");
  eq(await anonymous.text(), FLOWS_PAGES.loginPage(), "the atlas uses Flows sign-in");
  const bare = await call("member", "/flows/atlas");
  eq([bare.status, bare.headers.get("Location")], [308, "https://anilkaya.org/flows/atlas/"], "the atlas has one canonical page");
  const map = (html) => { const at = html.indexOf('<div class="pn ow am" id="atlas">'), end = html.indexOf("</nav>", at); return at < 0 || end < 0 ? "" : html.slice(at, end); };
  const links = (html) => [...html.matchAll(/<a class="am-t" href="([^"]+)">/g)].map((m) => m[1]);
  const GATED = [...ALONE.map((p) => p.key), "moves", "rotation", "waterfall", "positioning", "ledger", "flowlab", "macro", "status"].map((slug) => "/flows/" + slug + "/");
  const ALWAYS = ["", "market", "now", "network", "long", "short", "watch", "ticker", "events", "political", "strategy", "desk"].map((slug) => "/flows/" + (slug ? slug + "/" : ""));
  const drawn = (html) => { for (const a of html.split('<a class="am-t"').slice(1)) if (!/<svg [^>]*aria-hidden="true"[^>]*>(?:<path class="[a-z][0-9]?" d="M[^"]+"\/>){2,}<\/svg><b>[^<]+<\/b><span>[^<]+<\/span><\/a>/.test(a)) return a.slice(0, 60); return ""; };
  const member = map(await (await call("member", "/flows/atlas/")).text()), owner = map(await (await call("anilkaya", "/flows/atlas/", { FLOWS_DESIGN: "owner", FLOWS_MACRO: "on", FLOWS_FLOWLAB: "on" })).text());
  eq(links(member).sort(), ALWAYS.slice().sort(), "a member's map holds the tools that carry no switch, each once, and none that is closed to them");
  eq(links(owner).sort(), [...ALWAYS, ...GATED].sort(), "an owner's map holds every page of Flows, each once");
  eq([drawn(member), drawn(owner)], ["", ""], "and every tool is a drawing with its name and one line, hidden from a screen reader where it is only a picture");
  ok(!/style=|<script|\d\.\d{2,}/.test(owner) && !/#[0-9a-f]{3,8}\b/i.test(owner.replace(/&#\d+;/g, "")), "the drawings carry no colour, no script and no coordinate finer than a tenth");
  ok((owner.match(/<h2 id="am-q\d+">[^<]+\?<\/h2>/g) || []).length === 8 && (member.match(/<h2 /g) || []).length === 6, "each group is the question it answers, and a group with nothing open is left out");
  const spans = (html) => [...html.matchAll(/data-n="(\d)" data-span="(\d)"/g)].map((m) => +m[2]).reduce((x, y) => x + y, 0);
  eq([spans(owner) % 8, spans(member) % 8], [0, 0], "Home takes the columns the other groups leave, so the last row of the eight is full");
  const disabled = map(await (await call("anilkaya", "/flows/atlas/", { FLOWS_MOVES: "off" })).text());
  ok(!links(disabled).includes("/flows/moves/") && links(disabled).includes("/flows/rotation/"), "an explicit off hides a tool from the owner too");
}

{
  const at = Date.parse("2024-11-20T19:30:00Z");
  const minute = 60_000;
  const strikes = [98, 99, 100, 101, 102];
  const contracts = strikes.map((strike) => ({
    id: "TEST  241122C" + String(strike * 1000).padStart(8, "0"),
    strike, type: "call", iv: .2, openInterest: 200, multiplier: 100,
    quoteAt: at - 5_000, openInterestAsOf: at - 20 * minute, expiresAt: "2024-11-22T21:00:00Z",
  }));
  const trade = { id: "eligible", option_chain_id: contracts[2].id.replaceAll(" ", ""), price: 2, size: 10,
    nbbo_bid: 1.8, nbbo_ask: 2, executed_at: at - 5_000, received_at: at - 4_500,
    nbbo_bid_at: at - 5_100, nbbo_ask_at: at - 5_100 };
  const input = {
    schemaVersion: 1, source: '=Recording, "lab"', symbol: "TEST", captureMode: "point-in-time",
    asOf: at, sessionEndsAt: at + 90 * minute, coverage: { chainComplete: true, printsComplete: true },
    contracts, trades: [trade],
    bars: Array.from({ length: 46 }, (_, i) => ({ time: at - (45 - i) * minute, close: 100 + .05 * (i % 2), volume: 800 })),
  };
  const research = loadResearch(input, { symbol: "TEST" });
  const result = research.evaluate();
  eq([research.meta.symbol, result.contractCount, result.coverage.signedPrints, result.rows.length], ["TEST", 5, 1, 77],
    "a provider-neutral ticker takes both compact print and padded chain identifiers and produces all grid nodes");
  ok(research.csv(result).split("\n")[1].startsWith('"\'=Recording, ""lab"""'),
    "the recorded provider label is quoted and formula-safe in CSV");
  assert.throws(() => loadResearch(input, { symbol: "AAPL" }), /recording is for TEST/);
  assert.throws(() => loadResearch({ ...input, trades: [{ ...trade, option_chain_id: "AAPL241122C00100000" }] }), /outside this ticker/);
  checks += 2;
  const wrongExpiry = { ...input, contracts: [{ ...contracts[0], expiresAt: "2024-11-21T21:00:00Z" }, ...contracts.slice(1)] };
  ok(!loadResearch(wrongExpiry).meta.modelReady, "a contract whose OCC expiry conflicts with its timestamp does not qualify");
}

const FLOWS_READER_FROM = { "/flows/": "overview", "/flows/long/": "long", "/flows/short/": "short", "/flows/watch/": "watch" };

const word = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");

const POSITIONING_ENTRY = '<a href="/flows/positioning/" data-pos-nav><svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-stack"/></svg><span class="rail-label">Positioning</span></a>';
const RAIL_TOOLS = '\n    </div>\n    <p class="rail-group" id="railTools">';
const withPositioningEntry = (page) => {
  const parts = page.split(RAIL_TOOLS);
  return parts.length === 2 ? parts[0] + "\n      " + POSITIONING_ENTRY + RAIL_TOOLS + parts[1] : page;
};
const posWord = (env) => { const w = word(env.FLOWS_POSITIONING); return w === "on" || w === "off" ? w : "owner"; };
const FALL_ENTRY = '<a href="/flows/waterfall/" data-fall-nav><svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-unusual"/></svg><span class="rail-label">Waterfall</span></a>';
const RAIL_BOARDS = '\n    </div>\n    <p class="rail-group" id="railBoards">';
const withFallEntry = (page) => {
  const parts = page.split(RAIL_BOARDS);
  return parts.length === 2 ? parts[0] + "\n      " + FALL_ENTRY + RAIL_BOARDS + parts[1] : page;
};
const askedName = (url) => { const t = (url.searchParams.get("t") || "").trim().toUpperCase(); return /^[A-Z][A-Z0-9.-]{0,9}$/.test(t) ? t : ""; };
const fallWord = (env) => { const w = word(env.FLOWS_FALL); return w === "on" || w === "off" ? w : "owner"; };

const gateTaken = (value, owner) => { const w = String(value || "owner").trim().toLowerCase(); return w === "on" || (w !== "off" && owner); };
const BAR_SLUGS = ["overview", "long", "short", "watch", "market", "network", "now", "desk", "strategy", ...ALONE, "ticker", { moves: "FLOWS_MOVES" }, { rotation: "FLOWS_ROTATION" },
  { waterfall: "FLOWS_FALL" }, "flowlab", { ledger: "FLOWS_LEDGER" }, "events", "political", { positioning: "FLOWS_POSITIONING" }, "status", "atlas"];
const barWords = (env, owner) => {
  const lab = word(env.FLOWS_FLOWLAB);
  const words = [];
  for (const slug of BAR_SLUGS) {
    if (slug.gate) { if (openTo(env, owner, slug)) words.push(slug.key); } else if (typeof slug === "object") {
      const [[name, key]] = Object.entries(slug);
      if (gateTaken(env[key], owner)) words.push(name);
    } else if (slug === "flowlab" ? lab === "on" || (lab === "owner" && owner) : slug === "status" ? owner : true) words.push(slug);
  }
  if (word(env.FLOWS_FRONT_DOOR || "on") !== "off") words.push("about");
  const risk = gateTaken(env.FLOWS_EVENTRISK, owner);
  if (risk) words.push("eventrisk");
  if (risk && word(env.FLOWS_EVENTRISK_HALTS) === "on") words.push("halts");
  if (word(env.FLOWS_DESIGN) === "2" || (word(env.FLOWS_DESIGN) === "owner" && owner)) words.push("design");
  const response = word(env.FLOWS_RESEARCH ?? "owner");
  if (response === "on" || (response === "owner" && owner)) words.push("research");
  return words;
};
const withBarWords = (page, env, owner) => {
  const parts = page.split(/ data-open="[a-z0-9 ]*"/);
  assert.ok(parts.length <= 2, "a page names what the bar may open once");
  if (parts.length !== 2) return page;
  const worded = parts[0] + ` data-open="${barWords(env, owner).join(" ")}"` + parts[1], own = worded.split("\n").filter((x) => x.includes("<script") && x.includes("/assets/js/flows-chart.js?v=")).length, later = worded.split("\n").filter((x) => x.startsWith('<i hidden data-defer="bar-ask"') && x.includes("/assets/js/flows-chart.js?v="));
  assert.ok(own <= 1 && later.length === 1, "a page names the chart file once itself at most, and the bar names it once");
  return own ? worded.split("\n").filter((x) => x !== later[0]).join("\n") : worded;
};

function oldChain(path, rc, d) {
  const { request, env, url } = rc;
  if (path === "/flows") {
    requireMethod(request, ["GET", "HEAD"]);
    return redirect(new URL("/flows/", url).toString(), 308);
  }
  if (path === "/flows/login/") {
    requireMethod(request, ["GET", "HEAD"]);
    return new Response(FLOWS_PAGES.loginPage(), { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  return (async () => {
    if (Object.hasOwn(FLOWS_READER_FROM, path) && url.searchParams.has("t")) {
      const wanted = (url.searchParams.get("t") || "").trim();
      if (wanted) {
        requireMethod(request, ["GET", "HEAD"]);
        return redirect(new URL("/flows/ticker/?t=" + encodeURIComponent(wanted) + "&s=signal&from=" + FLOWS_READER_FROM[path], url).toString(), 302);
      }
    }
    const FLOWS_PUBLIC = {
      "/flows/about/": () => FLOWS_PAGES.aboutPage({ positioning: posWord(env) === "on", ...Object.fromEntries(ALONE.map((p) => [p.key, shownToAll(env, p)])) }),
    };
    if (Object.hasOwn(FLOWS_PUBLIC, path) && String(env.FLOWS_FRONT_DOOR || "on").trim().toLowerCase() !== "off") {
      requireMethod(request, ["GET", "HEAD"]);
      return new Response(FLOWS_PUBLIC[path](), { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    const FLOWS_ROUTES = {
      "/flows/": (u, summary) => FLOWS_PAGES.overviewPage({ username: u, summary }),
      "/flows/long/": (u) => FLOWS_PAGES.sidePage({ username: u, side: "long" }),
      "/flows/short/": (u) => FLOWS_PAGES.sidePage({ username: u, side: "short" }),
      "/flows/watch/": (u) => FLOWS_PAGES.watchPage({ username: u }),
      "/flows/market/": (u, summary, owner, e) => FLOWS_PAGES.marketPage({ username: u, owner, field: openTo(e, owner, aloneAt("/flows/field/")) }),
      "/flows/network/": (u) => FLOWS_PAGES.networkPage({ username: u }),
      "/flows/now/": (u) => FLOWS_PAGES.nowPage({ username: u }),
      "/flows/desk/": (u) => FLOWS_PAGES.deskPage({ username: u }),
      "/flows/strategy/": (u) => FLOWS_PAGES.strategyPage({ username: u }),
      ...Object.fromEntries(ALONE.map((p) => [p.path, (u) => FLOWS_PAGES[p.page]({ username: u, ...(p.key === "draw" ? { name: askedName(url) } : {}) })])),
      "/flows/ticker/": (u, summary, owner, e) => {
        const mode = word(e.FLOWS_RESEARCH ?? "owner");
        return FLOWS_PAGES.tickerPage({ username: u, research: mode === "on" || (mode === "owner" && owner) });
      },
      "/flows/moves/": (u) => FLOWS_PAGES.movesPage({ username: u }),
      "/flows/rotation/": (u) => FLOWS_PAGES.rotationPage({ username: u }),
      "/flows/waterfall/": (u) => FLOWS_PAGES.waterfallPage({ username: u }),
      "/flows/flowlab/": (u) => FLOWS_PAGES.flowlabPage({ username: u }),
      "/flows/ledger/": (u) => FLOWS_PAGES.ledgerPage({ username: u }),
      "/flows/macro/": (u) => FLOWS_PAGES.macroPage({ username: u }),
      "/flows/events/": (u, summary, owner, env) => {
        const w = String(env && env.FLOWS_EVENTRISK || "").trim().toLowerCase();
        const open = w === "on" || ((w !== "off") && owner === true);
        return FLOWS_PAGES.eventsPage({ username: u, eventrisk: open, halts: String(env && env.FLOWS_EVENTRISK_HALTS || "").trim().toLowerCase() === "on" });
      },
      "/flows/political/": (u, summary, owner, env) => FLOWS_PAGES.politicalPage({ username: u, layers: positioningMode(env, owner) }),
      "/flows/positioning/": (u) => FLOWS_PAGES.positioningPage({ username: u }),
      "/flows/status/": (u) => FLOWS_PAGES.statusPage({ username: u }),
    };
    if (Object.hasOwn(FLOWS_ROUTES, path)) {
      requireMethod(request, ["GET", "HEAD"]);
      const session = await d.currentFlowsUser(request, env);
      const gateOf = { "/flows/moves/": "FLOWS_MOVES", "/flows/rotation/": "FLOWS_ROTATION", "/flows/waterfall/": "FLOWS_FALL", "/flows/ledger/": "FLOWS_LEDGER", "/flows/positioning/": "FLOWS_POSITIONING", ...Object.fromEntries(ALONE.map((p) => [p.path, p.gate])) }[path];
      if (session && gateOf) {
        const mode = String(env[gateOf] || "owner").trim().toLowerCase();
        if (mode === "off" || (mode !== "on" && !d.isOwner(env, session.username))) throw HttpError.of("not_found");
        if (aloneAt(path) && !drawnOn(env, d.isOwner(env, session.username))) throw HttpError.of("not_found");
      }
      if (session && path === "/flows/macro/") { d.isOwner(env, session.username); throw HttpError.of("not_found"); }
      const summary = session && path === "/flows/" ? await d.readFlowsSummary(env, "board") : null;
      const owner = session ? d.isOwner(env, session.username) : false;
      if (session && path === "/flows/flowlab/") {
        const lab = String(env.FLOWS_FLOWLAB || "").trim().toLowerCase();
        if (!(lab === "on" || (lab === "owner" && owner))) throw HttpError.of("not_found");
      }
      if (session && path === "/flows/status/" && !owner) throw new HttpError(404, "not_found", "Not found");
      const drawn = session ? FLOWS_ROUTES[path](session.username, summary, owner, env) : FLOWS_PAGES.loginPage();
      const placed = session && path !== "/flows/positioning/" && (posWord(env) === "on" || (posWord(env) === "owner" && owner)) ? withPositioningEntry(drawn) : drawn;
      const fallen = session && path !== "/flows/waterfall/" && (fallWord(env) === "on" || (fallWord(env) === "owner" && owner)) ? withFallEntry(placed) : placed;
      const railed = ALONE.reduce((html, p) => (session && path !== p.path && openTo(env, owner, p) ? withRow(html, p) : html), fallen);
      const page = bookShell(railed, path.slice(7, -1), Boolean(session) && openTo(env, owner, aloneAt("/flows/book/")));
      const barred = session ? withBarWords(page, env, owner) : page;
      const body = session && owner ? ownerNav(barred) : barred;
      return new Response(body, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    if (path === "/flows/long" || path === "/flows/short" || path === "/flows/desk"
        || path === "/flows/watch"
        || path === "/flows/market" || path === "/flows/network" || path === "/flows/now" || path === "/flows/ticker"
        || path === "/flows/moves" || path === "/flows/rotation" || path === "/flows/waterfall" || path === "/flows/flowlab" || path === "/flows/ledger" || path === "/flows/macro" || path === "/flows/events"
        || path === "/flows/political" || path === "/flows/positioning"
        || path === "/flows/strategy" || aloneAt(path + "/")
        || path === "/flows/status" || path === "/flows/about") {
      requireMethod(request, ["GET", "HEAD"]);
      return redirect(new URL(path + "/", url).toString(), 308);
    }
    if (Object.hasOwn(FLOWS_PUBLIC, path)) throw new HttpError(404, "not_found", "Not found");
    return "fell-through";
  })();
}

const view = (e) => (e ? { status: e.status, code: e.code, message: e.message, headers: e.headers } : null);
async function outcome(run) {
  try {
    const res = await run();
    if (res === "fell-through" || res === null) return { fell: true };
    return { status: res.status, headers: [...res.headers].sort(), body: await res.text() };
  } catch (e) {
    return { threw: view(e) };
  }
}

function scenario(user) {
  const log = [];
  return {
    log,
    deps: {
      currentFlowsUser: async (request) => { log.push(["user", request.method]); return user; },
      readFlowsSummary: async (env, scope) => { log.push(["summary", scope]); return { scope, n: 3 }; },
      isOwner: (env, username) => { log.push(["owner", username]); return username === "anilkaya"; },
    },
  };
}

const PATHS = [...new Set([...expectedPaths.filter((path) => path !== "/flows/atlas" && path !== "/flows/atlas/"), "/flows/zz/", "/flows/zz", "/flows/login", "/flows/logout", "/flows/long//", "/flows/LONG/", "/flows/", "/flows//",
  "/flows/fire/", "/flows/fire", "/flows/inbox/", "/flows/inbox", "/flows/digest/", "/flows/digest", "/flows/wires/", "/flows/wires"])];
const QUERIES = ["", "?t=NVDA", "?t=", "?t=%20", "?t=%20nvda%20", "?t=a%26b", "?x=1", "?t=NVDA&t=AAPL", "?t=BRK.B&refresh=1", "?T=NVDA"];
const METHODS = ["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"];
const USERS = [null, { username: "anilkaya" }, { username: "member<x>" }];
const ENVS = [{ tag: "env" }, { tag: "env", FLOWS_FRONT_DOOR: "off" }, { tag: "env", FLOWS_FRONT_DOOR: " OFF " }, { tag: "env", FLOWS_FRONT_DOOR: "maybe" }, { tag: "env", FLOWS_FRONT_DOOR: "" }, { tag: "env", FLOWS_LEDGER: "on" }, { tag: "env", FLOWS_LEDGER: " OFF " }, { tag: "env", FLOWS_LEDGER: "maybe" },
  { tag: "env", FLOWS_POSITIONING: " On " }, { tag: "env", FLOWS_POSITIONING: "off" }, { tag: "env", ...ON }, { tag: "env", ...OFF, FLOWS_ROTATION: "on" },
  { tag: "env", FF_MODE: "on", FF_ROUTE_FIRE: "on", FF_ROUTE_INBOX: "on", FF_ROUTE_WIRES: "on" }];
const isOff = (env) => String(env.FLOWS_FRONT_DOOR || "on").trim().toLowerCase() === "off";

let compared = 0;
let offOther = 0;
for (const path of PATHS) {
  for (const q of QUERIES) {
    for (const method of METHODS) {
      for (const user of USERS) {
        for (const env of ENVS) {
          const mk = () => {
            const sc = scenario(user);
            const url = new URL("https://anilkaya.org" + path + q);
            const request = new Request(url, { method });
            return { sc, rc: { request, env, url, ctx: {} } };
          };
          const a = mk();
          const b = mk();
          const router = createRouter(flowsPageRows(a.sc.deps));
          const got = await outcome(() => router.handle(a.rc, { flows: async () => assert.fail("the page rows never consult the Flows gate") }));
          const want = await outcome(() => oldChain(path, b.rc, b.sc.deps));
          const key = `${method} ${path}${q} ${user && user.username} ${JSON.stringify(env)}`;
          const publicOff = isOff(env) && path === "/flows/about/";
          if (researchPaths.includes(path)) {
            const name = q === "?t=BRK.B&refresh=1" ? "BRK.B" : "NVDA";
            if (method === "GET" || method === "HEAD") eq([got.status, got.headers.find((h) => h[0] === "location")], [308, ["location", `https://anilkaya.org/flows/ticker/?t=${name}&chart=response`]], key + ": the research alias points to the canonical Ticker chart");
            else eq(got.threw && [got.threw.status, got.threw.code], [405, "method_not_allowed"], key + ": the research alias accepts GET and HEAD");
            eq(a.sc.log, [], key + ": the redirect does not read a session");
          } else if (gonePaths.includes(path)) {
            eq(want, { fell: true }, key + ": the chain had no row for a removed page and answered it with the unknown-page 404");
            if (method === "GET" || method === "HEAD") eq([got.status, got.headers.find((h) => h[0] === "location")], [308, ["location", goneTarget(path)]], key + ": a removed page is a 308 to Flows home, the Glossary to About");
            else eq(got.threw && [got.threw.status, got.threw.code], [405, "method_not_allowed"], key + ": a removed page takes GET and HEAD only");
            eq(a.sc.log, [], key + ": and reads no session");
          } else if (publicOff && method !== "GET" && method !== "HEAD") {
            eq(want.threw && want.threw.status, 404, key + ": the chain answered a switched-off front door with the Flows 404 whatever the method");
            eq(got.threw && [got.threw.status, got.threw.code, got.threw.headers.Allow], [405, "method_not_allowed", "GET, HEAD"], key + ": the table answers a method the row does not take with its 405 first");
            offOther++;
          } else if (want.fell) {
            eq(got, { fell: true }, key + ": a path that is not a page falls through to the chain");
            eq(a.sc.log, [], key + ": and reads no session");
          } else {
            eq(got, want, key);
            eq(a.sc.log, b.sc.log, key + ": the same reads in the same order");
          }
          compared++;
        }
      }
    }
  }
}
ok(offOther > 0, "the switched-off front door was compared under methods other than GET and HEAD: " + offOther);
ok(compared >= 5000, "every path, query, method and member was compared with the code it replaced: " + compared);

{
  const path = "/flows/ticker/?t=NVDA&chart=response";
  const url = new URL(path, "https://anilkaya.org");
  const call = async (user, env) => {
    const router = createRouter(flowsPageRows(scenario(user ? { username: user } : null).deps));
    return router.handle({ request: new Request(url), env, url, ctx: {} }).then((response) => response.text());
  };
  for (const [user, env, expected] of [
    ["anilkaya", {}, true], ["anilkaya", { FLOWS_RESEARCH: "off" }, false],
    ["anilkaya", { FLOWS_RESEARCH: "INVALID" }, false], ["member", {}, false],
    ["member", { FLOWS_RESEARCH: " owner " }, false], ["member", { FLOWS_RESEARCH: " ON " }, true],
    [null, { FLOWS_RESEARCH: "on" }, false],
  ]) {
    const page = await call(user, env);
    eq(page.includes('id="ftGResponse"'), expected, "the signed-in response panel honors the research switch and owner role");
    eq(page.includes('id="ftResponse"'), expected, "research code is absent when the response panel is gated");
    if (user === null) eq(page, FLOWS_PAGES.loginPage(), "the explicit response deep link still requires a member session");
  }
  for (const [query, ticker] of [["?t=%20aapl%20", "AAPL"], ["?t=GONE1", "NVDA"], ["?t=https%3A%2F%2Fexample.com", "NVDA"]]) {
    const alias = new URL("/flows/research/" + query, "https://anilkaya.org");
    const response = await table.handle({ request: new Request(alias), env: {}, url: alias, ctx: {} });
    eq(response.headers.get("Location"), `https://anilkaya.org/flows/ticker/?t=${ticker}&chart=response`, "the research alias accepts valid symbols and handles other values on the canonical origin");
  }
}

{
  const sc = scenario({ username: "anilkaya" });
  const router = createRouter(flowsPageRows(sc.deps));
  const rc = (path) => ({ request: new Request("https://anilkaya.org" + path), env: {}, url: new URL("https://anilkaya.org" + path), ctx: {} });
  const home = await router.find("/flows/").handler(rc("/flows/"));
  eq(sc.log, [["user", "GET"], ["summary", "board"], ["owner", "anilkaya"]], "Home reads the session, then the board summary, then asks whether the member is an owner, once each");
  eq([home.status, home.headers.get("Content-Type")], [200, "text/html; charset=utf-8"], "and answers 200 HTML");
  sc.log.length = 0;
  await router.find("/flows/long/").handler(rc("/flows/long/"));
  eq(sc.log, [["user", "GET"], ["owner", "anilkaya"]], "every other page reads the session, then asks whether the member is an owner");
  sc.log.length = 0;
  const anonymous = createRouter(flowsPageRows(scenario(null).deps));
  const login = await anonymous.find("/flows/market/").handler(rc("/flows/market/"));
  eq([login.status, await login.text()], [200, FLOWS_PAGES.loginPage()], "an anonymous visitor gets the login page with HTTP 200");
  const hop = await router.find("/flows/watch/").handler(rc("/flows/watch/?t=%20msft%20"));
  eq([hop.status, hop.headers.get("Location"), sc.log.length], [302, "https://anilkaya.org/flows/ticker/?t=msft&s=signal&from=watch", 0], "the reader redirect precedes the session read");
  const gate = async (user) => {
    const t = createRouter(flowsPageRows(scenario(user).deps));
    try {
      const res = await t.find("/flows/status/").handler(rc("/flows/status/"));
      return [res.status, (await res.text()) === FLOWS_PAGES.loginPage() ? "login" : "page"];
    } catch (e) {
      return [e.status, e.code];
    }
  };
  eq(await gate({ username: "anilkaya" }), [200, "page"], "the Status page is served to an owner");
  eq(await gate({ username: "member<x>" }), [404, "not_found"], "a signed-in member who is not an owner gets the unknown-page 404");
  eq(await gate(null), [200, "login"], "and an anonymous visitor gets the sign-in page like every gated page");
  const SIDEBAR_PAGES = ["", "long", "short", "watch", "market", "network", "now", "desk", "strategy", ...ALONE.map((p) => p.key), "ticker", "moves", "rotation", "waterfall", "flowlab", "ledger", "macro", "events", "political", "positioning", "status"];
  for (const slug of SIDEBAR_PAGES) {
    const path = "/flows/" + (slug ? slug + "/" : "");
    const env = { FLOWS_DESIGN: "2", ...ON, FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_RESEARCH: "on", FLOWS_LEDGER: "on", FLOWS_FLOWLAB: "on", FLOWS_POSITIONING: "on", FLOWS_MACRO: "on", FLOWS_FALL: "on" };
    const call = (deps) => createRouter(flowsPageRows({ ...deps, macroOn: (e) => e.FLOWS_MACRO === "on" })).find(path).handler({ ...rc(path), env }).then((r) => r.text());
    const asOwner = await call(scenario({ username: "anilkaya" }).deps);
    ok(!asOwner.includes("railOps") && !asOwner.includes(">Operations<") && !asOwner.includes('href="/flows/status/"') && !asOwner.includes("view=latency"), path + ": NO SIDEBAR CARRIES AN OPERATIONS GROUP, a Status link or a Latency link, an owner's included");
    if (slug === "status") continue;
    const asMember = await call({ ...scenario({ username: "anilkaya" }).deps, isOwner: () => false });
    ok(!asMember.includes("railOps") && !asMember.includes("/flows/status/"), path + ": a member's HTML names neither the group nor the page");
    if (slug === "events") {
      const views = (t) => ["evIss", "evPol", "evHal"].filter((id) => t.includes(`id="${id}"`)).length;
      eq([/ data-risk="(\w+)"/.exec(asOwner)?.[1], views(asOwner), / data-risk="(\w+)"/.exec(asMember)?.[1], views(asMember), asMember.includes("flows-er")], ["on", 3, "off", 0, false], path + ": the event-risk views are the owner's alone while the switch ships owner");
    }
    if (slug === "market" || slug === "events") continue;
    const brand = /<a class="ff-brand" href="([^"]*)"/;
    ok((asOwner.match(brand) || [])[1] === "/flows/status/#view=coverage" && (asMember.match(brand) || [])[1] === "/flows/about/", path + ": the trade-mark opens data coverage for an owner and About for a member");
    if (slug === "political") continue;
    const words = (t) => (t.match(/ data-open="([a-z0-9 ]*)"/) || ["", ""])[1].split(" ");
    eq(words(asOwner).filter((w) => !words(asMember).includes(w)).sort(), ["eventrisk", "status"], path + ": the bar opens the Status page and the event-risk views for an owner alone");
    eq(words(asMember).filter((w) => !words(asOwner).includes(w)), [], path + ": and opens nothing for a member that it does not open for an owner");
    const noBrand = (t) => t.replace(/<a class="ff-brand"[\s\S]*?<\/a>/, "").replace(/ data-open="[a-z0-9 ]*"/, "");
    eq(noBrand(asOwner), noBrand(asMember), path + ": and is otherwise byte-identical to the member's");
  }
  const ledgerAs = async (user, env) => {
    const t = createRouter(flowsPageRows(scenario(user).deps));
    try {
      const res = await t.find("/flows/ledger/").handler({ ...rc("/flows/ledger/"), env });
      return [res.status, (await res.text()) === FLOWS_PAGES.loginPage() ? "login" : "page"];
    } catch (e) {
      return [e.status, e.code];
    }
  };
  eq(await ledgerAs({ username: "member<x>" }, {}), [404, "not_found"], "the Ledger page is closed to a member while FLOWS_LEDGER is unset: the owner opens it by setting it to on");
  eq(await ledgerAs({ username: "anilkaya" }, {}), [200, "page"], "and open to an owner");
  eq(await ledgerAs({ username: "member<x>" }, { FLOWS_LEDGER: "on" }), [200, "page"], "on opens it to a member");
  eq(await ledgerAs({ username: "anilkaya" }, { FLOWS_LEDGER: "off" }), [404, "not_found"], "off closes it to the owner too");
  eq(await ledgerAs({ username: "member<x>" }, { FLOWS_LEDGER: "members" }), [404, "not_found"], "a value that is not on, off or owner fails closed for a member");
  eq(await ledgerAs(null, {}), [200, "login"], "and an anonymous visitor is answered with the sign-in page whatever the switch says");
  const macroAs = async (user, env, deps = {}) => {
    const sc = scenario(user);
    const t = createRouter(flowsPageRows({ ...sc.deps, macroOn: (e, owner) => { const m = String(e.FLOWS_MACRO || "").trim().toLowerCase(); return m === "on" || (m === "owner" && owner === true); }, ...deps }));
    try {
      const res = await t.find("/flows/macro/").handler({ ...rc("/flows/macro/"), env });
      return [res.status, (await res.text()) === FLOWS_PAGES.loginPage() ? "login" : "page"];
    } catch (e) {
      return [e.status, e.code];
    }
  };
  eq(await macroAs({ username: "member<x>" }, { FLOWS_MACRO: "owner" }), [404, "not_found"], "the Macro page is closed to a member while FLOWS_MACRO is owner");
  eq(await macroAs({ username: "anilkaya" }, { FLOWS_MACRO: "owner" }), [200, "page"], "and open to an owner");
  eq(await macroAs({ username: "member<x>" }, { FLOWS_MACRO: "on" }), [200, "page"], "on opens it to a member");
  eq(await macroAs({ username: "anilkaya" }, { FLOWS_MACRO: "off" }), [404, "not_found"], "off closes it to the owner too");
  eq(await macroAs({ username: "anilkaya" }, {}), [404, "not_found"], "an unset switch is off");
  eq(await macroAs({ username: "member<x>" }, { FLOWS_MACRO: "members" }), [404, "not_found"], "a value that is not on, off or owner fails closed");
  eq(await macroAs(null, {}), [200, "login"], "an anonymous visitor is answered with the sign-in page whatever the switch says");
  const wrangler = (await import("node:fs")).readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  ok(/^FLOWS_MACRO = "on"$/m.test(wrangler) && /^FLOWS_MACRO_LIVE = "on"$/m.test(wrangler), "wrangler.toml ships both Macro switches open to every signed-in member");
  ok(/^FLOWS_LEDGER = "on"$/m.test(wrangler), "wrangler.toml ships the switch on: the ledger is every member's page");

  const member = { username: "member<x>" };
  const NAV_PAGES = ["", "long", "short", "watch", "market", "network", "now", "desk", "strategy", ...ALONE.map((p) => p.key), "ticker", "moves", "rotation", "flowlab", "ledger", "events", "political"];
  const navEnv = { FLOWS_DESIGN: "2", ...ON, FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_LEDGER: "on", FLOWS_FLOWLAB: "on", FLOWS_FALL: "on" };
  {
    const POS_PAGES = NAV_PAGES;
    const entry = '<a href="/flows/positioning/" data-pos-nav>';
    for (const slug of POS_PAGES) {
      const path = "/flows/" + (slug ? slug + "/" : "");
      const draw = (user, env) => createRouter(flowsPageRows(scenario(user).deps)).find(path).handler({ ...rc(path), env }).then((r) => r.text());
      const open = await draw(member, { ...navEnv, FLOWS_POSITIONING: "on" });
      const rail = open.slice(open.indexOf('<nav class="flows-rail"'), open.indexOf('<div class="fx-side-f">'));
      eq(rail.match(/<a href="\/flows\/positioning\/"[^>]*>/g), [entry], path + ": with Positioning open the sidebar carries one Positioning entry");
      ok(rail.indexOf('id="railMarket"') < rail.indexOf(entry) && rail.indexOf('<a href="/flows/political/"') < rail.indexOf(entry) && rail.indexOf(entry) < rail.indexOf('id="railTools"'), path + ": last in the Market group, after Political");
      for (const env of [{ ...navEnv, FLOWS_POSITIONING: "off" }, { ...navEnv, FLOWS_POSITIONING: "owner" }, navEnv, { ...navEnv, FLOWS_POSITIONING: "yes" }]) {
        const shut = await draw(member, env);
        ok(!shut.includes("data-pos-nav"), path + ": a member's sidebar has no Positioning entry while the page is not open to members (" + JSON.stringify(env.FLOWS_POSITIONING) + ")");
        if (slug !== "political") eq(open.replace("\n      " + POSITIONING_ENTRY, "").replace(/( data-open="[a-z0-9 ]*) positioning(?=[ "])/, "$1"), shut, path + ": the entry, and the same page in what the bar may open, are the only differences the switch makes");
      }
      const owner = { username: "anilkaya" };
      ok((await draw(owner, { ...navEnv, FLOWS_POSITIONING: "owner" })).includes(entry) && (await draw(owner, navEnv)).includes(entry), path + ": an owner's sidebar has it while the page is open to owners");
      ok(!(await draw(owner, { ...navEnv, FLOWS_POSITIONING: "off" })).includes("data-pos-nav"), path + ": and nobody's has it while the page is off");
      ok((withPositioningEntry(open).match(/data-pos-nav/g) || []).length === 2, path + ": PLANTED WRONG BUILD caught: a shell that adds the entry twice is counted as two");
    }
    const own = await createRouter(flowsPageRows(scenario(member).deps)).find("/flows/positioning/").handler({ ...rc("/flows/positioning/"), env: { FLOWS_POSITIONING: "on" } }).then((r) => r.text());
    eq(own.match(/<a href="\/flows\/positioning\/"[^>]*>/g), ['<a href="/flows/positioning/" class="is-on" aria-current="page">'], "the Positioning page marks its own entry as the current page and adds no second one");
    ok(/^FLOWS_POSITIONING = "on"$/m.test(wrangler), "wrangler.toml ships Positioning open to members, so the entry is in every member's sidebar");
  }
  {
    const owner = { username: "anilkaya" }, SAID_ON = { FLOWS_DESIGN: "2" };
    const draw = (user, slug, env, query = "", cookie = "") => {
      const url = new URL("https://anilkaya.org/flows/" + (slug ? slug + "/" : "") + query);
      return createRouter(flowsPageRows(scenario(user).deps)).find(url.pathname).handler({ request: new Request(url, { headers: cookie ? { Cookie: cookie } : {} }), url, ctx: {}, env }).then((r) => r.text());
    };
    const railOf = (html) => [...html.slice(html.indexOf('<nav class="flows-rail"'), html.indexOf('<div class="fx-side-f">')).matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    for (const p of ALONE) {
      const base = { ...navEnv };
      delete base[p.gate];
      for (const slug of ["", "long", "ledger", p.key === "draw" ? "ticker" : "moves"]) {
        const path = "/flows/" + (slug ? slug + "/" : "") + ", " + p.name, open = await draw(member, slug, { ...base, [p.gate]: " On " });
        eq(countRow(open, p), 1, path + ": with its page open the sidebar carries one entry for it");
        const order = RAIL[p.group], group = railOf(open).filter((href) => order.includes(href));
        eq(group, order.filter((href) => group.includes(href)), path + ": in the order the rail states for its group");
        for (const own of ["off", "owner", undefined, "yes"]) {
          const shut = await draw(member, slug, own === undefined ? base : { ...base, [p.gate]: own });
          eq([open === shut, withRow(shut, p)], [false, open], path + ": a member's sidebar has no entry while the page is not open to members, and is otherwise the same (" + own + ")");
          eq(withoutRow(open, p).replace(rowOf(p) + "\n      ", ""), shut, path + ": taking the entry out gives that page back");
        }
        eq([countRow(await draw(owner, slug, base), p), countRow(await draw(owner, slug, { ...base, [p.gate]: "off" }), p)], [1, 0], path + ": an owner has it while the page is open to owners, and nobody has it while it is off");
        eq(countRow(withRow(open, p), p), 2, path + ": PLANTED WRONG BUILD caught: a shell that adds the entry twice is counted as two");
      }
      const own = await draw(member, p.key, { ...SAID_ON, [p.gate]: "on" });
      eq(own.match(new RegExp(`<a href="${p.path}"[^>]*>`, "g")), [`<a href="${p.path}" class="is-on" aria-current="page">`], p.name + " marks its own entry as the current page and adds no second one");
      eq(/<title>([^<]*)<\/title>/.exec(own)[1], "Flows \u2014 " + p.name, p.name + " is the title of its own page");
      for (const [user, w, want] of [[member, "on", 200], [member, "owner", 404], [member, undefined, 404], [member, "members", 404], [owner, "owner", 200], [owner, undefined, 200], [owner, "off", 404]]) {
        const got = await draw(user, p.key, w === undefined ? SAID_ON : { ...SAID_ON, [p.gate]: w }).then(() => 200, (e) => e.status);
        eq(got, want, `${p.name} answers ${want} to ${user === owner ? "an owner" : "a member"} while ${p.gate} is ${w}`);
      }
      for (const [user, design, want] of [[member, "2", 200], [member, "owner", 404], [member, "1", 404], [member, undefined, 404], [owner, "owner", 200], [owner, undefined, 404]]) {
        const env = { [p.gate]: "on", ...(design ? { FLOWS_DESIGN: design } : {}) }, got = await draw(user, p.key, env).then(() => 200, (e) => e.status), home = await draw(user, "", env);
        eq([got, countRow(home, p)], [want, want === 200 ? 1 : 0], `${p.name} is a page of the new design alone: ${want} to ${user === owner ? "an owner" : "a member"} while FLOWS_DESIGN is ${design}, and the sidebar agrees`);
      }
      ok(new RegExp(`^${p.gate} = "${p.ships}"$`, "m").test(wrangler), `wrangler.toml ships ${p.name} ${p.ships === "on" ? "open to every signed-in member" : "to its owner first"}`);
    }
    const named = async (query, cookie) => { const page = await draw(member, "draw", navEnv, query, cookie), held = /id="vwMain"[^>]*?(?: data-t="([^"]*)")?>/.exec(page); return [held[1] || "", /id="vwName"[^>]*value="([^"]*)"/.exec(page)[1], (/data-reads="([^"]*)"/.exec(page) || [])[1]]; };
    eq(await named("?t=nvda", "fx_name=SPY"), ["NVDA", "NVDA", "/api/flows/card?t=NVDA"], "Draw: the asked name is the page's, before the last one read, and its card is the first read");
    eq(await named("", "a=1; fx_name=SPY; b=2"), ["SPY", "SPY", "/api/flows/card?t=SPY"], "with none asked it is the last one read");
    eq([await named("?t=%3Cscript%3E", "fx_name=SPY"), await named("", "fx_name=<b>"), await named("", "xfx_name=SPY")], Array(3).fill(["", "", "/api/flows/card?t={t}"]), "and text that is no symbol is never the page's");
  }
  {
    const book = aloneAt("/flows/book/"), draw = (user, path, env) => createRouter(flowsPageRows(scenario(user).deps)).find(path).handler({ ...rc(path), env }).then((r) => r.text());
    for (const path of [...book.lends, "/flows/", "/flows/moves/", "/flows/draw/"]) {
      const open = await draw(member, path, navEnv), shut = await draw(member, path, { ...navEnv, [book.gate]: "off" }), gives = book.lends.includes(path);
      eq([lent(open), (open.match(/data-defer="book-store"/g) || []).length], gives ? [2, 3] : [0, 0], path + (gives ? ": the button's script and the three files it asks for on a press" : ": nothing of the Book but its row"));
      eq([withoutRow(withoutLent(open), book), /flows-book|data-book-nav|book-store/.test(shut)], [shut, false], path + ": and nothing else, and with the Book shut none of its files is named");
    }
  }
  {
    const groupOf = (id) => FLOWS_NAV.find((g) => g.id === id).items.map((i) => i.key);
    const tabOf = (key) => FLOWS_TABS.filter((t) => t.keys.includes(key)).map((t) => t.label);
    eq(FLOWS_TABS.map((t) => t.label), ["Home", "Boards", "Search", "Market", "Watch"], "the phone tab bar is five slots, the one bar for names, codes and questions in the middle");
    eq(FLOWS_TABS.filter((t) => t.search).map((t) => [t.label, t.glyph]), [["Search", "neuron"]], "and that one slot opens the bar");
    const alone = (tab) => ALONE.filter((p) => p.tab === tab).map((p) => p.key);
    eq(FLOWS_TABS.find((t) => t.label === "Market").keys, [...groupOf("railMarket"), ...alone("Market")], "the Market tab stands for the sidebar's Market group, Positioning included, and for the Field, which is the market on one plane");
    eq(FLOWS_TABS.find((t) => t.label === "Boards").keys, [...groupOf("railBoards"), ...alone("Boards")], "and the Boards tab for the Boards group and the Screener, since the reader's own list has the fifth slot");
    for (const key of groupOf("railTools")) eq(tabOf(key), [], key + ": a Tools page has no tab, because the Tools group has none; the drawer is its way in");
    ok(!FLOWS_NAV.some((g) => g.items.some((i) => i.key === "fire")) && groupOf("railMarket").includes("positioning"), "Positioning is a Market page, and the retired Fire page is in no group");
    const lit = (html) => { const bar = html.slice(html.indexOf('<nav class="fx-tabs"'), html.indexOf("</nav>", html.indexOf('<nav class="fx-tabs"'))); return [...bar.matchAll(/<a href="([^"]+)"[^>]*aria-current="true"/g)].map((m) => m[1]); };
    const pageOf = { overview: () => FLOWS_PAGES.overviewPage({ username: "m" }), long: () => FLOWS_PAGES.sidePage({ username: "m", side: "long" }), short: () => FLOWS_PAGES.sidePage({ username: "m", side: "short" }), watch: () => FLOWS_PAGES.watchPage({ username: "m" }),
      market: () => FLOWS_PAGES.marketPage({ username: "m" }), moves: () => FLOWS_PAGES.movesPage({ username: "m" }), rotation: () => FLOWS_PAGES.rotationPage({ username: "m" }), waterfall: () => FLOWS_PAGES.waterfallPage({ username: "m" }), flowlab: () => FLOWS_PAGES.flowlabPage({ username: "m" }), ledger: () => FLOWS_PAGES.ledgerPage({ username: "m" }), macro: () => FLOWS_PAGES.macroPage({ username: "m" }),
      events: () => FLOWS_PAGES.eventsPage({ username: "m" }), political: () => FLOWS_PAGES.politicalPage({ username: "m" }), positioning: () => FLOWS_PAGES.positioningPage({ username: "m" }),
      ...Object.fromEntries(ALONE.map((p) => [p.key, () => FLOWS_PAGES[p.page]({ username: "m" })])), strategy: () => FLOWS_PAGES.strategyPage({ username: "m" }), desk: () => FLOWS_PAGES.deskPage({ username: "m" }) };
    eq(Object.keys(pageOf).sort(), FLOWS_NAV.flatMap((g) => g.items.map((i) => i.key)).sort(), "every sidebar entry has a page to draw here");
    for (const [key, draw] of Object.entries(pageOf)) {
      const want = FLOWS_TABS.filter((t) => t.keys.includes(key)).map((t) => t.href);
      eq(lit(draw()), want, key + ": the tab bar lights " + (want[0] || "no tab"));
    }
    eq(lit(pageOf.positioning()), ["/flows/market/"], "the Positioning page lights the Market tab");
    ok(lit(pageOf.positioning().replace(/(<a href="\/flows\/market\/") aria-current="true"/, "$1")).length === 0, "PLANTED WRONG BUILD caught: a tab bar that forgot Positioning lights nothing on its page");
  }
  for (const slug of ["fire", "inbox", "digest", "wires"]) {
    for (const path of ["/flows/" + slug + "/", "/flows/" + slug]) {
      eq(createRouter(flowsPageRows(scenario(member).deps)).find(path), null, path + ": A PAGE OF THE RETIRED WIRES PRODUCT IS NO ROW OF THE TABLE, so the chain answers it as it answers any unknown Flows page, with the 404");
    }
    ok(!Object.hasOwn(FLOWS_PAGES, slug + "Page"), slug + ": and no page function draws it");
  }
  ok(!/^FF_[A-Z_]+ = /m.test(wrangler) && !/name = "FF_/.test(wrangler), "wrangler.toml names no switch and no limiter of the retired wires product, so no variable can bring a page back");
  const bare = await router.find("/flows/political").handler(rc("/flows/political"));
  eq([bare.status, bare.headers.get("Location")], [308, "https://anilkaya.org/flows/political/"], "a bare page path is a 308 to its slash form");
}

{
  const w = workerSource();
  const text = moduleSource("worker.js");
  expect(w, /createRouter\(flowsReadRows\([\s\S]*?flowsIngestRows\([\s\S]*?\),\s*flowsPageRows\(\{/, { min: 1, max: 1, why: "the Worker's one table takes the flows-pages family" });
  for (const p of table.rows.map((r) => r.path)) {
    absent(text, new RegExp('path === "' + p.replace(/[-/]/g, "\\$&") + '"'), { anchor: /path === "\/flows\/login"/, why: p + " is a table row and no longer a branch of the chain" });
  }
  absent(text, /\bFLOWS_ROUTES\b|\bFLOWS_READER_FROM\b/, { anchor: /path === "\/flows\/logout"/, why: "the page table moved out of the Worker" });
  absent(text, /FLOWS_PAGES\.(?!loginPage)\w+Page/, { anchor: /FLOWS_PAGES\.loginPage\(/, why: "the Worker renders only the sign-in page itself" });
  const src = moduleSource("server/routes/flows-pages.js");
  ok(!/from "\.\.\/\.\.\/worker\.js"|cloudflare:|\bfetch\(|\benv\.DB\b/.test(src), "the family imports neither the Worker nor the platform and reads no store: the session and the summary are injected");
  ok(!/\bsetCookie\b|Set-Cookie|\.json\(/.test(src), "and sets no cookie and answers no JSON");
}

console.log("server-pages: " + checks + " checks");
