import assert from "node:assert/strict";
import * as K from "../server/http.js";
import { createRouter } from "../server/router.js";
import { flowsPageRows, FLOWS_PAGE_SLUGS, FLOWS_PUBLIC_SLUGS, FLOWS_GONE_SLUGS } from "../server/routes/flows-pages.js";
import { FLOWS_NAV, FLOWS_PAGES, FLOWS_TABS, FIRE_SHADOW_LINE, ffSlots, ownerNav } from "../shared/flows-pages.js";
import { INBOX_SHADOW_LINE } from "../shared/ff-pages-inbox.js";
import { positioningMode } from "../shared/flows-pos-switch.js";
import { load as loadResearch } from "../shared/flows-research-model.js";
import { workerSource, expect, absent, moduleSource } from "./lib/source-scan.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const { HttpError, redirect, requireMethod } = K;
const STUB = { currentFlowsUser: async () => null, readFlowsSummary: async () => null, isOwner: () => false };
const table = createRouter(flowsPageRows(STUB));

const SLUGS = ["", "long", "short", "watch", "market", "network", "now", "desk", "strategy", "ticker", "moves", "rotation", "2", "flowlab", "unusual", "ledger", "macro", "events", "political", "positioning", "status", "fire", "inbox", "digest", "wires", "atlas"];
eq(FLOWS_PAGE_SLUGS, SLUGS, "the page list is the gated pages in their old order, the Network and Flagged now pop-outs after Market, the owner-gated moves and Flow Lab pages before unusual, the four Fire & Forget pages, and the authenticated atlas");
eq(FLOWS_PUBLIC_SLUGS, ["about", "glossary"], "the public front door serves About and Glossary");
const expectedPaths = ["/flows", "/flows/login/"];
for (const slug of SLUGS) {
  expectedPaths.push("/flows/" + (slug ? slug + "/" : ""));
  if (slug) expectedPaths.push("/flows/" + slug);
}
for (const slug of FLOWS_PUBLIC_SLUGS) expectedPaths.push("/flows/" + slug + "/", "/flows/" + slug);
const researchPaths = ["/flows/research/", "/flows/research"];
expectedPaths.push(...researchPaths);
eq(FLOWS_GONE_SLUGS, ["ask", "track", "history"], "the removed pages are Ask, Track and History");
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
  const body = (html) => html.match(/<section class="fv2-atlas"[\s\S]*?<\/section>/)?.[0] || "";
  const member = body(await (await call("member", "/flows/atlas/")).text());
  ok(member.includes("All pages") && member.includes('href="/flows/ticker/?t=NVDA"'), "the member has a native name entry");
  ok(["status", "flowlab", "macro", "moves", "rotation", "positioning", "ledger", "fire", "wires", "inbox"].every((slug) =>
    !member.includes('href="/flows/' + slug + '/"')), "the atlas hides routes that the member cannot open");
  ok(!member.includes("chart=response"), "owner research stays outside the member atlas");
  const owner = body(await (await call("anilkaya", "/flows/atlas/", { FLOWS_MACRO: "on", FF_MODE: "shadow", FF_ROUTE_WIRES: "on" })).text());
  ok(["status", "macro", "moves", "rotation", "positioning", "ledger", "wires"].every((slug) =>
    owner.includes('href="/flows/' + slug + '/"')), "the atlas keeps eligible owner tools");
  ok(owner.includes('href="/flows/ticker/?t=NVDA&amp;chart=response"'), "eligible readers can open the response tab from the atlas");
  const disabled = body(await (await call("anilkaya", "/flows/atlas/", { FLOWS_RESEARCH: "off", FLOWS_MOVES: "off" })).text());
  ok(!disabled.includes("chart=response") && !disabled.includes('href="/flows/moves/"'), "explicit off flags also hide links for the owner");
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
    asOf: at, sessionEndsAt: at + 90 * minute, coverage: { chainComplete: true, tapeComplete: true },
    contracts, trades: [trade],
    bars: Array.from({ length: 46 }, (_, i) => ({ time: at - (45 - i) * minute, close: 100 + .05 * (i % 2), volume: 800 })),
  };
  const research = loadResearch(input, { symbol: "TEST" });
  const result = research.evaluate();
  eq([research.meta.symbol, result.contractCount, result.coverage.signedPrints, result.rows.length], ["TEST", 5, 1, 77],
    "a provider-neutral ticker takes both compact tape and padded chain identifiers and produces all grid nodes");
  ok(research.csv(result).split("\n")[1].startsWith('"\'=Recording, ""lab"""'),
    "the recorded provider label is quoted and formula-safe in CSV");
  assert.throws(() => loadResearch(input, { symbol: "AAPL" }), /recording is for TEST/);
  assert.throws(() => loadResearch({ ...input, trades: [{ ...trade, option_chain_id: "AAPL241122C00100000" }] }), /outside this ticker/);
  checks += 2;
  const wrongExpiry = { ...input, contracts: [{ ...contracts[0], expiresAt: "2024-11-21T21:00:00Z" }, ...contracts.slice(1)] };
  ok(!loadResearch(wrongExpiry).meta.modelReady, "a contract whose OCC expiry conflicts with its timestamp does not qualify");
}

const FLOWS_READER_FROM = { "/flows/": "overview", "/flows/long/": "long", "/flows/short/": "short", "/flows/watch/": "watch" };

const FF_PAGE_FLAG = { "/flows/fire/": "FF_ROUTE_FIRE", "/flows/inbox/": "FF_ROUTE_INBOX", "/flows/digest/": "FF_ROUTE_INBOX", "/flows/wires/": "FF_ROUTE_WIRES" };
const ffWord = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const ffModeOf = (env) => (ffWord(env.FF_MODE) === "on" ? "on" : ffWord(env.FF_MODE) === "shadow" ? "shadow" : "off");
const ffOpen = (env, flag) => ffModeOf(env) !== "off" && ffWord(env[flag]) === "on";
const FIRE_ENTRY = '<a href="/flows/fire/" data-ff-nav><svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-fire"/></svg><span class="rail-label">Fire</span></a>\n      <a href="/flows/strategy/"';
const withFireEntry = (page) => {
  const parts = page.split('<a href="/flows/strategy/"');
  return parts.length === 2 ? parts[0] + FIRE_ENTRY + parts[1] : page;
};

const unslot = (html) => html
  .replace(/\n    <div class="ffx-mark-slot" data-ff-slot="mark"[^>]*><\/div>/, "")
  .replace(/<span class="ffx-np-slot" data-ff-slot="name-panel"><\/span>/, "")
  .replace(/<i hidden data-defer="ff-(?:kit|mark)"[^>]*><\/i>\n|<script src="\/assets\/js\/flows-ff-(?:mark|name-panel)\.js\?v=\d+" defer><\/script>\n/g, "");

const POSITIONING_ENTRY = '<a href="/flows/positioning/" data-pos-nav><svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-stack"/></svg><span class="rail-label">Positioning</span></a>';
const RAIL_TOOLS = '\n    </div>\n    <p class="rail-group" id="railTools">';
const withPositioningEntry = (page) => {
  const parts = page.split(RAIL_TOOLS);
  return parts.length === 2 ? parts[0] + "\n      " + POSITIONING_ENTRY + RAIL_TOOLS + parts[1] : page;
};
const posWord = (env) => { const w = ffWord(env.FLOWS_POSITIONING); return w === "on" || w === "off" ? w : "owner"; };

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
      "/flows/about/": () => FLOWS_PAGES.aboutPage({ positioning: posWord(env) === "on" }),
      "/flows/glossary/": () => FLOWS_PAGES.glossaryPage(),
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
      "/flows/market/": (u, summary, owner) => FLOWS_PAGES.marketPage({ username: u, owner }),
      "/flows/network/": (u) => FLOWS_PAGES.networkPage({ username: u }),
      "/flows/now/": (u) => FLOWS_PAGES.nowPage({ username: u }),
      "/flows/desk/": (u) => FLOWS_PAGES.deskPage({ username: u }),
      "/flows/strategy/": (u) => FLOWS_PAGES.strategyPage({ username: u }),
      "/flows/ticker/": (u, summary, owner, e) => {
        const mode = ffWord(e.FLOWS_RESEARCH ?? "owner");
        return FLOWS_PAGES.tickerPage({ username: u, research: mode === "on" || (mode === "owner" && owner) });
      },
      "/flows/moves/": (u) => FLOWS_PAGES.movesPage({ username: u }),
      "/flows/rotation/": (u) => FLOWS_PAGES.rotationPage({ username: u }),
      "/flows/2/": (u) => FLOWS_PAGES.flows2Page({ username: u }),
      "/flows/flowlab/": (u) => FLOWS_PAGES.flowlabPage({ username: u }),
      "/flows/unusual/": (u, summary, owner) => FLOWS_PAGES.unusualPage({ username: u, owner }),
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
      "/flows/fire/": (u, summary, owner, e) => {
        const w = String(e && e.FLOWS_EVENTRISK || "").trim().toLowerCase();
        return FLOWS_PAGES.firePage({ username: u, shadow: ffModeOf(e) === "shadow", feed: w === "on" || ((w !== "off") && owner === true) });
      },
      "/flows/inbox/": (u, summary, owner, e) => FLOWS_PAGES.inboxPage({ username: u, shadow: ffModeOf(e) === "shadow" }),
      "/flows/digest/": (u, summary, owner, e) => FLOWS_PAGES.digestPage({ username: u, shadow: ffModeOf(e) === "shadow" }),
      "/flows/wires/": (u, summary, owner, e) => FLOWS_PAGES.wiresPage({ username: u, shadow: ffModeOf(e) === "shadow" }),
    };
    if (Object.hasOwn(FLOWS_ROUTES, path)) {
      requireMethod(request, ["GET", "HEAD"]);
      const session = await d.currentFlowsUser(request, env);
      const gateOf = { "/flows/moves/": "FLOWS_MOVES", "/flows/rotation/": "FLOWS_ROTATION", "/flows/2/": "FLOWS_2", "/flows/ledger/": "FLOWS_LEDGER", "/flows/positioning/": "FLOWS_POSITIONING" }[path];
      if (session && gateOf) {
        const mode = String(env[gateOf] || "owner").trim().toLowerCase();
        if (mode === "off" || (mode !== "on" && !d.isOwner(env, session.username))) throw HttpError.of("not_found");
      }
      if (session && path === "/flows/macro/") { d.isOwner(env, session.username); throw HttpError.of("not_found"); }
      if (session && Object.hasOwn(FF_PAGE_FLAG, path) && !ffOpen(env, FF_PAGE_FLAG[path])) throw HttpError.of("not_found");
      const summary = session && path === "/flows/" ? await d.readFlowsSummary(env, "board") : null;
      const owner = session ? d.isOwner(env, session.username) : false;
      if (session && path === "/flows/flowlab/") {
        const lab = String(env.FLOWS_FLOWLAB || "").trim().toLowerCase();
        if (!(lab === "on" || (lab === "owner" && owner))) throw HttpError.of("not_found");
      }
      if (session && path === "/flows/status/" && !owner) throw new HttpError(404, "not_found", "Not found");
      const drawn = session ? FLOWS_ROUTES[path](session.username, summary, owner, env) : FLOWS_PAGES.loginPage();
      const fired = session && ffOpen(env, "FF_ROUTE_FIRE") && path !== "/flows/fire/" ? withFireEntry(drawn) : drawn;
      const slotted = session ? ffSlots(fired, { mark: ffOpen(env, "FF_ROUTE_WIRES"), panel: ffOpen(env, "FF_ROUTE_INBOX"), slug: path === "/flows/" ? "overview" : path.split("/")[2] }) : fired;
      const page = session && path !== "/flows/positioning/" && (posWord(env) === "on" || (posWord(env) === "owner" && owner)) ? withPositioningEntry(slotted) : slotted;
      const body = session && owner ? ownerNav(page) : page;
      return new Response(body, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    if (path === "/flows/long" || path === "/flows/short" || path === "/flows/desk"
        || path === "/flows/watch"
        || path === "/flows/market" || path === "/flows/network" || path === "/flows/now" || path === "/flows/ticker"
        || path === "/flows/moves" || path === "/flows/rotation" || path === "/flows/2" || path === "/flows/flowlab" || path === "/flows/unusual" || path === "/flows/ledger" || path === "/flows/macro" || path === "/flows/events"
        || path === "/flows/political" || path === "/flows/positioning"
        || path === "/flows/strategy"
        || path === "/flows/status" || path === "/flows/about" || path === "/flows/glossary"
        || path === "/flows/fire" || path === "/flows/inbox" || path === "/flows/digest" || path === "/flows/wires") {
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

const PATHS = [...new Set([...expectedPaths.filter((path) => path !== "/flows/atlas" && path !== "/flows/atlas/"), "/flows/zz/", "/flows/zz", "/flows/login", "/flows/logout", "/flows/long//", "/flows/LONG/", "/flows/", "/flows//"])];
const QUERIES = ["", "?t=NVDA", "?t=", "?t=%20", "?t=%20nvda%20", "?t=a%26b", "?x=1", "?t=NVDA&t=AAPL", "?t=BRK.B&refresh=1", "?T=NVDA"];
const METHODS = ["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"];
const USERS = [null, { username: "anilkaya" }, { username: "member<x>" }];
const ENVS = [{ tag: "env" }, { tag: "env", FLOWS_FRONT_DOOR: "off" }, { tag: "env", FLOWS_FRONT_DOOR: " OFF " }, { tag: "env", FLOWS_FRONT_DOOR: "maybe" }, { tag: "env", FLOWS_FRONT_DOOR: "" }, { tag: "env", FLOWS_LEDGER: "on" }, { tag: "env", FLOWS_LEDGER: " OFF " }, { tag: "env", FLOWS_LEDGER: "maybe" },
  { tag: "env", FLOWS_POSITIONING: " On " }, { tag: "env", FLOWS_POSITIONING: "off", FF_MODE: "on", FF_ROUTE_FIRE: "on" },
  { tag: "env", FF_MODE: "shadow", FF_ROUTE_FIRE: "on", FF_ROUTE_INBOX: "on", FF_ROUTE_WIRES: "on" }, { tag: "env", FF_MODE: " ON ", FF_ROUTE_FIRE: "on", FF_ROUTE_INBOX: "yes" }];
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
          const publicOff = isOff(env) && (path === "/flows/about/" || path === "/flows/glossary/");
          if (researchPaths.includes(path)) {
            const name = q === "?t=BRK.B&refresh=1" ? "BRK.B" : "NVDA";
            if (method === "GET" || method === "HEAD") eq([got.status, got.headers.find((h) => h[0] === "location")], [308, ["location", `https://anilkaya.org/flows/ticker/?t=${name}&chart=response`]], key + ": the research alias points to the canonical Ticker chart");
            else eq(got.threw && [got.threw.status, got.threw.code], [405, "method_not_allowed"], key + ": the research alias accepts GET and HEAD");
            eq(a.sc.log, [], key + ": the redirect does not read a session");
          } else if (gonePaths.includes(path)) {
            eq(want, { fell: true }, key + ": the chain had no row for a removed page and answered it with the unknown-page 404");
            if (method === "GET" || method === "HEAD") eq([got.status, got.headers.find((h) => h[0] === "location")], [308, ["location", "https://anilkaya.org/flows/"]], key + ": a removed page is a 308 to Flows home");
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
  const SIDEBAR_PAGES = ["", "long", "short", "watch", "market", "network", "now", "desk", "strategy", "ticker", "moves", "rotation", "2", "flowlab", "unusual", "ledger", "macro", "events", "political", "positioning", "status", "fire", "inbox", "digest", "wires"];
  for (const slug of SIDEBAR_PAGES) {
    const path = "/flows/" + (slug ? slug + "/" : "");
    const env = { FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_2: "on", FLOWS_RESEARCH: "on", FLOWS_LEDGER: "on", FLOWS_FLOWLAB: "on", FLOWS_POSITIONING: "on", FLOWS_MACRO: "on", FF_MODE: "shadow", FF_ROUTE_FIRE: "on", FF_ROUTE_INBOX: "on", FF_ROUTE_WIRES: "on" };
    const call = (deps) => createRouter(flowsPageRows({ ...deps, macroOn: (e) => e.FLOWS_MACRO === "on" })).find(path).handler({ ...rc(path), env }).then((r) => r.text());
    const asOwner = await call(scenario({ username: "anilkaya" }).deps);
    ok(!asOwner.includes("railOps") && !asOwner.includes(">Operations<") && !asOwner.includes('href="/flows/status/"') && !asOwner.includes("view=latency"), path + ": NO SIDEBAR CARRIES AN OPERATIONS GROUP, a Status link or a Latency link, an owner's included");
    if (slug === "status") continue;
    const asMember = await call({ ...scenario({ username: "anilkaya" }).deps, isOwner: () => false });
    ok(!asMember.includes("railOps") && !asMember.includes("/flows/status/"), path + ": a member's HTML names neither the group nor the page");
    if (slug === "events") ok(asOwner.includes("erRiskCard") && !asMember.includes("erRiskCard") && !asMember.includes("flows-er"), path + ": the event-risk views are the owner's alone while the switch ships owner");
    if (slug === "market" || slug === "unusual" || slug === "events") continue;
    const brand = /<a class="ff-brand" href="([^"]*)"/;
    ok((asOwner.match(brand) || [])[1] === "/flows/status/#view=coverage" && (asMember.match(brand) || [])[1] === "/flows/about/", path + ": the trade-mark opens data coverage for an owner and About for a member");
    if (slug === "fire") {
      ok(asOwner.includes('id="ffxSeg"') && asOwner.includes('data-defer="er-fire"') && !asMember.includes("ffxSeg") && !asMember.includes("flows-er-fire"), path + ": the feed templates are the owner's alone while the event-risk switch ships owner");
      const noBrand = (t) => t.replace(/<a class="ff-brand"[\s\S]*?<\/a>/, "");
      const strip = (t) => noBrand(t).replace(/<div class="ffx-seg"[\s\S]*?<\/div>/, "").replace(/\n        <ul class="ffx-tpls ffx-feed"[\s\S]*?<\/i>/, "").replace(' id="ffxTplFoot"', "").replace('\n        <p class="ffx-foot" id="ffxFeedFoot" hidden></p>', "");
      eq(strip(asOwner), strip(asMember), path + ": and is otherwise byte-identical to the member's");
      continue;
    }
    if (slug === "political") continue;
    const noBrand = (t) => t.replace(/<a class="ff-brand"[\s\S]*?<\/a>/, "");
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
  const FF_ON = { FF_MODE: "on", FF_ROUTE_FIRE: "on", FF_ROUTE_INBOX: "on", FF_ROUTE_WIRES: "on" };
  const ffAs = async (slug, user, env) => {
    const path = "/flows/" + slug + "/";
    try {
      const res = await createRouter(flowsPageRows(scenario(user).deps)).find(path).handler({ ...rc(path), env });
      const text = await res.text();
      return [res.status, text === FLOWS_PAGES.loginPage() ? "login" : "page", text];
    } catch (e) {
      return [e.status, e.code, ""];
    }
  };
  const FF_FLAG = { fire: "FF_ROUTE_FIRE", inbox: "FF_ROUTE_INBOX", digest: "FF_ROUTE_INBOX", wires: "FF_ROUTE_WIRES" };
  for (const slug of Object.keys(FF_FLAG)) {
    eq((await ffAs(slug, member, {})).slice(0, 2), [404, "not_found"], slug + ": a Fire & Forget page is the unknown-page 404 while FF_MODE is unset");
    eq((await ffAs(slug, member, { ...FF_ON, FF_MODE: "off" })).slice(0, 2), [404, "not_found"], slug + ": and while it is off, whatever the route switches say");
    eq((await ffAs(slug, member, { ...FF_ON, FF_MODE: "members" })).slice(0, 2), [404, "not_found"], slug + ": a mode that is neither on nor shadow fails closed");
    eq((await ffAs(slug, { username: "anilkaya" }, { ...FF_ON, FF_MODE: "off" })).slice(0, 2), [404, "not_found"], slug + ": for an owner too");
    eq((await ffAs(slug, member, { ...FF_ON, [FF_FLAG[slug]]: "off" })).slice(0, 2), [404, "not_found"], slug + ": its own route switch closes it");
    eq((await ffAs(slug, member, { ...FF_ON, [FF_FLAG[slug]]: "yes" })).slice(0, 2), [404, "not_found"], slug + ": and only the word on opens it");
    eq((await ffAs(slug, null, {})).slice(0, 2), [200, "login"], slug + ": an anonymous visitor gets the sign-in page whatever the switches say");
    eq((await ffAs(slug, null, FF_ON)).slice(0, 2), [200, "login"], slug + ": with the switches on as well");
    for (const mode of ["on", "shadow", " Shadow "]) {
      const [status, kind, text] = await ffAs(slug, member, { ...FF_ON, FF_MODE: mode });
      eq([status, kind], [200, "page"], slug + ": open to every member under FF_MODE " + mode.trim());
      const shadow = mode.trim().toLowerCase() === "shadow";
      eq(text.split(slug === "inbox" ? INBOX_SHADOW_LINE : FIRE_SHADOW_LINE).length - 1, shadow ? 1 : 0, slug + ": the shadow sentence is on the page exactly when the mode is shadow");
      ok(text.includes('data-ff-page="' + slug + '"'), slug + ": the page carries its data-ff-page hook");
    }
  }
  eq((await ffAs("inbox", member, { ...FF_ON, FF_ROUTE_FIRE: "off" })).slice(0, 2), [200, "page"], "a route switch closes only its own pages: Fire off leaves the Inbox open");
  eq((await ffAs("fire", member, { ...FF_ON, FF_ROUTE_INBOX: "off", FF_ROUTE_WIRES: "off" })).slice(0, 2), [200, "page"], "and Inbox and Wires off leave Fire open");
  ok(FIRE_SHADOW_LINE === "Running in shadow: wires are evaluated, hits are not delivered yet." && FIRE_SHADOW_LINE.split(/\s+/).length <= 14, "the shadow sentence is one short sentence");
  {
    const fire = (await ffAs("fire", member, { ...FF_ON, FF_MODE: "shadow" }))[2];
    const banner = /<p class="ffx-banner" id="ffxBanner"([^>]*)>([^<]*)<\/p>/.exec(fire);
    ok(banner && !/\bhidden\b/.test(banner[1]) && banner[2] === FIRE_SHADOW_LINE, "in shadow the Fire page's banner is shown and says so");
    const live = /<p class="ffx-banner" id="ffxBanner"([^>]*)>([^<]*)<\/p>/.exec((await ffAs("fire", member, FF_ON))[2]);
    ok(live && /\bhidden\b/.test(live[1]) && live[2] === "", "and with FF_MODE on the banner is hidden and empty");
    {
      const text = (await ffAs("inbox", member, FF_ON))[2];
      ok(!text.includes("not_released") && text.includes('id="ffxInbox"') && text.includes("/assets/js/flows-ff-inbox.js"), "inbox: the Inbox is the built page, not the not-released placeholder");
    }
    {
      const text = (await ffAs("digest", member, FF_ON))[2];
      ok(!text.includes('data-ff-absent="not_released">') || !text.includes("is not released yet."), "digest: the Digest is built, not the not-released placeholder");
      ok(/<p class="ffx-banner" id="ffxDigBanner" hidden><\/p>/.test(text), "digest: with FF_MODE on its shadow banner is hidden and empty");
      ok(/<p class="ffx-banner" id="ffxDigBanner" data-ff-mode="shadow" data-past="Running in shadow: [^"]*">Running in shadow: /.test((await ffAs("digest", member, { ...FF_ON, FF_MODE: "shadow" }))[2]), "digest: in shadow the banner is shown");
    }
    {
      const text = (await ffAs("wires", member, FF_ON))[2];
      ok(!text.includes("not_released") && text.includes('id="ffxWires"') && text.includes("/assets/js/flows-ff-wires.js"), "wires: the Wires page is the built page, not the not-released placeholder");
    }
    {
      const text = FLOWS_PAGES.ffPendingPage({ username: "m", page: "wires", shadow: false });
      ok(/— unavailable: the [A-Za-z ]+ is not released yet\./.test(text) && text.includes('data-ff-absent="not_released"'), "the placeholder for a page that is not built still says so as an em dash with its reason, though no route serves it now that the Inbox, the Digest and the Wires page are built");
      ok(text.includes('<a class="ds-btn" href="/flows/fire/">Open Fire</a>'), "and links to Fire");
    }
  }
  const NAV_PAGES = ["", "long", "short", "watch", "market", "network", "now", "desk", "strategy", "ticker", "moves", "rotation", "2", "flowlab", "unusual", "ledger", "events", "political", "inbox", "digest", "wires"];
  const navEnv = { FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_2: "on", FLOWS_LEDGER: "on", FLOWS_FLOWLAB: "on" };
  for (const slug of NAV_PAGES) {
    const path = "/flows/" + (slug ? slug + "/" : "");
    const draw = (env) => createRouter(flowsPageRows(scenario(member).deps)).find(path).handler({ ...rc(path), env }).then((r) => r.text());
    const open = await draw({ ...navEnv, ...FF_ON });
    const links = open.match(/<a href="\/flows\/fire\/"[^>]*>/g) || [];
    eq(links, ['<a href="/flows/fire/" data-ff-nav>'], path + ": with Fire open the sidebar carries one Fire entry");
    ok(open.indexOf('<a href="/flows/fire/" data-ff-nav>') < open.indexOf('<a href="/flows/strategy/"') && open.indexOf('id="railTools"') < open.indexOf('<a href="/flows/fire/" data-ff-nav>'), path + ": in the Tools group, before Strategy");
    if (FF_FLAG[slug]) continue;
    for (const env of [navEnv, { ...navEnv, ...FF_ON, FF_MODE: "off" }, { ...navEnv, ...FF_ON, FF_ROUTE_FIRE: "off" }, { ...navEnv, FF_ROUTE_FIRE: "on" }]) {
      const shut = await draw(env);
      ok(!shut.includes("/flows/fire/") && !shut.includes("data-ff-nav"), path + ": with Fire closed no member page names it");
      eq(unslot(open.replace('<a href="/flows/fire/" data-ff-nav><svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-fire"/></svg><span class="rail-label">Fire</span></a>\n      ', "")), unslot(shut), path + ": and the entry is the only difference the switch makes, beside the Wires mark");
    }
  }
  {
    const POS_PAGES = NAV_PAGES.filter((slug) => !FF_FLAG[slug]);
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
        if (slug !== "political") eq(open.replace("\n      " + POSITIONING_ENTRY, ""), shut, path + ": and the entry is the only difference the switch makes");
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
    const groupOf = (id) => FLOWS_NAV.find((g) => g.id === id).items.map((i) => i.key);
    const tabOf = (key) => FLOWS_TABS.filter((t) => t.keys.includes(key)).map((t) => t.label);
    eq(FLOWS_TABS.map((t) => t.label), ["Home", "Boards", "Search", "Market"], "the phone tab bar is four sections and Ask: five slots");
    eq(FLOWS_TABS.find((t) => t.label === "Market").keys, groupOf("railMarket"), "the Market tab stands for exactly the sidebar's Market group, Positioning included");
    eq(FLOWS_TABS.find((t) => t.label === "Boards").keys, groupOf("railBoards"), "and the Boards tab for exactly the Boards group");
    for (const key of groupOf("railTools")) eq(tabOf(key), [], key + ": a Tools page has no tab, because the Tools group has none; the drawer is its way in");
    ok(groupOf("railTools").includes("fire") && groupOf("railMarket").includes("positioning"), "Fire is a Tools page and Positioning a Market page");
    const lit = (html) => { const bar = html.slice(html.indexOf('<nav class="fx-tabs"'), html.indexOf("</nav>", html.indexOf('<nav class="fx-tabs"'))); return [...bar.matchAll(/<a href="([^"]+)"[^>]*aria-current="true"/g)].map((m) => m[1]); };
    const pageOf = { overview: () => FLOWS_PAGES.overviewPage({ username: "m" }), long: () => FLOWS_PAGES.sidePage({ username: "m", side: "long" }), short: () => FLOWS_PAGES.sidePage({ username: "m", side: "short" }), watch: () => FLOWS_PAGES.watchPage({ username: "m" }),
      market: () => FLOWS_PAGES.marketPage({ username: "m" }), moves: () => FLOWS_PAGES.movesPage({ username: "m" }), rotation: () => FLOWS_PAGES.rotationPage({ username: "m" }), unusual: () => FLOWS_PAGES.unusualPage({ username: "m" }), flowlab: () => FLOWS_PAGES.flowlabPage({ username: "m" }), ledger: () => FLOWS_PAGES.ledgerPage({ username: "m" }), macro: () => FLOWS_PAGES.macroPage({ username: "m" }),
      events: () => FLOWS_PAGES.eventsPage({ username: "m" }), political: () => FLOWS_PAGES.politicalPage({ username: "m" }), positioning: () => FLOWS_PAGES.positioningPage({ username: "m" }),
      fire: () => FLOWS_PAGES.firePage({ username: "m" }), strategy: () => FLOWS_PAGES.strategyPage({ username: "m" }), desk: () => FLOWS_PAGES.deskPage({ username: "m" }), atlas: () => FLOWS_PAGES.atlasPage({ username: "m" }) };
    eq(Object.keys(pageOf).sort(), FLOWS_NAV.flatMap((g) => g.items.map((i) => i.key)).sort(), "every sidebar entry has a page to draw here");
    for (const [key, draw] of Object.entries(pageOf)) {
      const want = FLOWS_TABS.filter((t) => t.keys.includes(key)).map((t) => t.href);
      eq(lit(draw()), want, key + ": the tab bar lights " + (want[0] || "no tab"));
    }
    eq(lit(pageOf.positioning()), ["/flows/market/"], "the Positioning page lights the Market tab");
    ok(lit(pageOf.positioning().replace(/(<a href="\/flows\/market\/") aria-current="true"/, "$1")).length === 0, "PLANTED WRONG BUILD caught: a tab bar that forgot Positioning lights nothing on its page");
  }
  {
    const fire = (await ffAs("fire", member, FF_ON))[2];
    eq(fire.match(/<a href="\/flows\/fire\/"[^>]*>/g), ['<a href="/flows/fire/" class="is-on" aria-current="page">'], "the Fire page marks its own entry as the current page and adds no second one");
  }
  ok(/^FF_MODE = "shadow"$/m.test(wrangler) && /^FF_ROUTE_FIRE = "on"$/m.test(wrangler), "wrangler.toml ships Fire & Forget in shadow with the Fire page on");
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
  absent(text, /FLOWS_PAGES\.(overviewPage|sidePage|watchPage|marketPage|networkPage|nowPage|deskPage|strategyPage|tickerPage|unusualPage|movesPage|rotationPage|flows2Page|ledgerPage|macroPage|eventsPage|politicalPage|positioningPage|statusPage|firePage|inboxPage|digestPage|wiresPage|ffPendingPage)/, { anchor: /FLOWS_PAGES\.loginPage\(/, why: "the Worker renders only the sign-in page itself" });
  const src = moduleSource("server/routes/flows-pages.js");
  ok(!/from "\.\.\/\.\.\/worker\.js"|cloudflare:|\bfetch\(|\benv\.DB\b/.test(src), "the family imports neither the Worker nor the platform and reads no store: the session and the summary are injected");
  ok(!/\bsetCookie\b|Set-Cookie|\.json\(/.test(src), "and sets no cookie and answers no JSON");
}

console.log("server-pages: " + checks + " checks");
