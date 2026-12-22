import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { createRouter } from "../server/router.js";
import { flowsPageRows, designOn, FLOWS_PAGE_SLUGS, FLOWS_PUBLIC_SLUGS } from "../server/routes/flows-pages.js";
import { OPS_SWITCHES } from "../server/ops.js";
import { launch } from "./lib/browser.mjs";
import { SPECS, mount, dropEmit, NOW } from "./lib/page-world.mjs";
import { STRATEGY_TICKER, DESK_QUERY, strategyWorld, deskWorld } from "./lib/design2-world.mjs";
import * as G2W from "./lib/g2-world.mjs";
import { census, censusFaults } from "./lib/optics-world.mjs";
import * as G from "../shared/flows-g2.js";
import { lensOf } from "../shared/flows-optics.js";
import { buildGlass, parseRules, spreadIs, GLASS_LENSES, GLASS_RIMS } from "../scripts/build-flows-glass.mjs";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { audit, closeFloats, floatFaults, floatRead, FLOATS, focusAudit, openDialogs, pressFirst, pressTab, scrollsAt, sheetProblems, tabNames, TABLISTS, VIEWPORTS } from "./lib/design2-audit.mjs";
import { measureText, low } from "./lib/glass-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ONLY = process.env.D2_ONLY ? new RegExp(process.env.D2_ONLY) : null;
const JOBS = Math.max(1, Math.min(4, Number(process.env.D2_JOBS) || 3));
const PICK = process.env.D2_FLOATS ? new RegExp(process.env.D2_FLOATS) : null;
const SHOTS = process.env.D2_SHOTS || null;
const SHEET = fs.readFileSync(path.join(ROOT, "assets/css/flows-d2.css"), "utf8");
const { DESIGN_PAGES, designShell, designPageOf } = PAGES;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const ARGS = { username: "anilkaya", owner: true, research: true, scenes: true, net: true, design: true };
const WORLD = { strategy: { mount: "/flows/strategy/?t=" + STRATEGY_TICKER, api: strategyWorld(NOW) }, desk: { mount: "/flows/desk/" + DESK_QUERY, api: deskWorld() } };
const REFUSED = "Those credentials were not recognised.";
const RETIRED = Object.freeze(["unusual"]);
const ALL = [
  ...SPECS.filter((s) => !RETIRED.includes(s.id)).map((s) => ({ ...s, ...(WORLD[s.id] || {}) })),
  { id: "notfound", html: () => PAGES.notFoundPage(), url: "/flows/zzz/" },
  { id: "refused", html: () => PAGES.loginPage({ error: REFUSED }), url: "/flows/login" },
];
const render = (spec) => (spec.html ? spec.html() : String(PAGES[spec.fn]({ ...ARGS, ...(spec.args || {}) })));
const LINK = /<link rel="stylesheet" href="\/assets\/css\/flows-d2\.css\?v=\d+">\n<link rel="stylesheet" href="\/assets\/css\/flows-g2\.css\?v=\d+">\n<link rel="stylesheet" href="\/assets\/css\/flows-glass\.css\?v=\d+">\n/;
const GROUND = /\n<canvas class="fx-ground" id="fxGround" aria-hidden="true" data-src="\/assets\/js\/flows-glass\.js\?v=\d+"><\/canvas>\n<canvas class="fx-eave" id="fxEave" aria-hidden="true"><\/canvas>/;
const BOOT = /<script src="\/assets\/js\/flows-glass\.js\?v=\d+" defer><\/script>\n<\/body>/;
const YARD = /\n<canvas class="fx-yard" id="fxYard" aria-hidden="true" hidden><\/canvas>/;
const PIN = /<button type="button" class="fx-pin" id="fxPin"[\s\S]*?<\/button>/;
const LEAD = /\s*<div class="fx-bar-lead hm-head" id="hmHead">[\s\S]*?<\/div>/;
const undo = (html) => html.replace(LINK, "").replace(' data-design="2"', "").replace(GROUND, "").replace(YARD, "").replace(BOOT, "</body>").replace(PIN, "");
const frame = (html) => { const i = html.indexOf("<main"), j = html.indexOf("</main>"); return i < 0 || j < 0 ? html : html.slice(0, i).replace(LEAD, "").replace('class="topbar fx-bar has-hero"', 'class="topbar fx-bar"') + html.slice(j); };

{
  const table = [
    [undefined, false, false], ["", false, false], ["1", false, false], ["on", false, false], ["off", false, false], ["true", false, false], ["02", false, false], ["2.0", false, false], ["two", false, false],
    ["owners", false, false], ["2", true, true], [" 2 ", true, true], ["owner", false, true], [" Owner ", false, true], ["OWNER", false, true],
  ];
  for (const [value, member, owner] of table) {
    const env = value === undefined ? {} : { FLOWS_DESIGN: value };
    eq([designOn(env, false), designOn(env, true)], [member, owner], `FLOWS_DESIGN=${JSON.stringify(value)}: a member ${member ? "gets" : "keeps the current design, not"} the new design and an owner ${owner ? "gets it" : "does not"}`);
  }
  eq([designOn(undefined, true), designOn(null, false)], [false, false], "a missing environment is the current design");
  const wrangler = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
  const staging = fs.readFileSync(path.join(ROOT, "wrangler.staging.toml"), "utf8");
  ok(/^FLOWS_DESIGN = "owner"$/m.test(wrangler) && /^FLOWS_DESIGN = "1"$/m.test(staging), "THE SWITCH SHIPS AS owner IN PRODUCTION AND 1 ON STAGING: an owner gets the new design, a member keeps the current one until the last surfaces are converted");
  ok(OPS_SWITCHES.includes("FLOWS_DESIGN"), "the owner's Status page lists the switch");
}

{
  for (const spec of ALL) {
    const html = render(spec);
    eq(designShell(html, false), html, `${spec.id}: with the switch off designShell returns the page untouched`);
    eq(designShell(html, "2"), html, `${spec.id}: anything but true is off`);
    const on = designShell(html, true);
    const key = designPageOf(html);
    if (DESIGN_PAGES.includes(key)) {
      ok(on !== html && on.includes(' data-design="2"') && LINK.test(on), `${spec.id}: the switch marks the body and links the design sheet, the generated curves sheet and the generated glass sheet`);
      ok(GROUND.test(on) && BOOT.test(on) && on.split("fxGround").length === 2 && on.split("fxEave").length === 2 && on.split("flows-glass.js").length === 3, `${spec.id}: the switch adds the ground's canvas and the eave's as the first children of the body and their deferred client as the last, once each`);
      eq([YARD.test(on), on.split("fxYard").length], PAGES.designOpen(html) ? [true, 2] : [false, 1], `${spec.id}: the yard's canvas is added to an open page (the sign-in page, a refused sign-in, the not-found page) and to no other`);
      eq(undo(on), html, `${spec.id}: THE SWITCH ADDS ONE ATTRIBUTE, THREE LINKS, THE GROUND'S CANVASES AND THEIR CLIENT, AND NOTHING ELSE`);
      eq([on.split("flows-d2.css").length, on.split("flows-g2.css").length, on.split("flows-glass.css").length], [2, 2, 2], `${spec.id}: each sheet is linked once`);
      ok(/flows-d2\.css\?v=\d+">\n<link rel="stylesheet" href="\/assets\/css\/flows-g2\.css\?v=\d+">\n<link rel="stylesheet" href="\/assets\/css\/flows-glass\.css\?v=\d+">\n<\/head>/.test(on), `${spec.id}: the three sheets are the last in the head, the design sheet, then the mirror of every radius, so each wins equal specificity, then the glass`);
      eq(designShell(on, true), on, `${spec.id}: applying the switch twice changes nothing`);
    } else {
      eq(on, html, `${spec.id}: a page that is not on DESIGN_PAGES stays in the current design with the switch on`);
    }
  }
  const covered = new Set(ALL.map((s) => designPageOf(render(s))));
  eq(DESIGN_PAGES.filter((k) => !covered.has(k)), [], "every page on DESIGN_PAGES is rendered by a spec of this suite");
  eq([...new Set(DESIGN_PAGES)].length, DESIGN_PAGES.length, "DESIGN_PAGES names each page once");
  eq(designShell(PAGES.notFoundPage(), true) !== PAGES.notFoundPage(), DESIGN_PAGES.includes("doc"), "the not-found page follows the public documents");
  eq(DESIGN_PAGES.length, 24, "twenty-four page keys are listed: every Flows shell page, the sign-in page and the public documents, the not-found page among them");
  eq(ALL.filter((spec) => !DESIGN_PAGES.includes(designPageOf(render(spec)))).map((s) => s.id), [], "NO FLOWS PAGE IS LEFT IN THE CURRENT DESIGN WITH THE SWITCH ON");
}

const OPEN = { FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_2: "on", FLOWS_LEDGER: "on", FLOWS_FLOWLAB: "on", FLOWS_POSITIONING: "on", FLOWS_MACRO: "on" };
const routes = (rows) => {
  const table = createRouter(rows({
    currentFlowsUser: async (request) => { const who = request.headers.get("X-Test-User"); return who ? { username: who } : null; },
    readFlowsSummary: async () => null, isOwner: (env, username) => username === "anilkaya", macroOn: (env) => env.FLOWS_MACRO === "on",
  }));
  return async (pathname, user, env) => {
    const url = new URL(pathname, "https://anilkaya.test");
    try {
      const res = await table.handle({ request: new Request(url, { headers: user ? { "X-Test-User": user } : {} }), url, env, ctx: {} });
      return await res.text();
    } catch (error) {
      return "refused " + error.status + " " + error.code;
    }
  };
};
const PATHS = ["/flows/login/", ...FLOWS_PAGE_SLUGS.map((s) => "/flows/" + (s ? s + "/" : "")), ...FLOWS_PUBLIC_SLUGS.map((s) => "/flows/" + s + "/")];

const FIN = /\n  <i hidden data-defer="fin" data-src="[^"]+" data-css="[^"]+" id="ftFin"><\/i>/;

async function routeFailures(rows) {
  const call = routes(rows);
  const fails = [];
  const saved = Date.now;
  Date.now = () => Date.parse("2026-10-27T15:00:00Z");
  try {
    for (const pathname of PATHS) {
      for (const user of [null, "member", "anilkaya"]) {
        const base = await call(pathname, user, OPEN);
        for (const value of ["1", "", "on", "off", "two", "20"]) {
          if (await call(pathname, user, { ...OPEN, FLOWS_DESIGN: value }) !== base) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=${JSON.stringify(value)} moved the page`);
        }
        const key = designPageOf(base);
        const listed = DESIGN_PAGES.includes(key);
        const all = await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "2" });
        if ((all !== base) !== listed) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${listed ? "left a listed page in the current design" : "changed a page that is not listed"}`);
        const bento = all.includes(" data-bento");
        if ((key === "overview" && all !== base) !== bento) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${bento ? "served the bento where Home is not" : "served Home without the bento"}`);
        const fin = FIN.test(all);
        if ((key === "ticker" && all !== base) !== fin) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${fin ? "declared the financials group off a name's page" : "served a name's page without its financials group"}`);
        if (bento ? frame(undo(all)) !== frame(base) || all.includes('id="hmAlerts"') || all.includes('id="ccVerdict"') : undo(all).replace(FIN, "") !== base) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 changed more than the attribute, the links, the rail's pin, on Home the stage and its title and, on a name's page, the financials group`);
        if (listed && all.includes('id="fxSide"') !== PIN.test(all)) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${PIN.test(all) ? "pinned a page with no rail" : "left a rail without its pin"}`);
        const mine = await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "owner" });
        const signedInOwner = user === "anilkaya" && !base.includes('<main class="flows-auth"') && !base.includes('<main class="fx-doc"');
        if (mine !== (signedInOwner ? all : base)) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=owner ${signedInOwner ? "did not reach the owner" : "reached someone who is not a signed-in owner"}`);
      }
    }
  } finally {
    Date.now = saved;
  }
  return fails;
}

{
  eq(await routeFailures(flowsPageRows), [], "THROUGH THE ROUTE TABLE, FOR EVERY PAGE AND CALLER: 1, an empty value, on, off and a misspelling are byte for byte the page with no switch; 2 changes exactly the listed pages by one attribute and the design links, the pin in the rail's head, on Home the stage and its title and, on a name's page, the declaration of its financials group; owner reaches a signed-in owner alone, and never the public pages, which read no session");
  const wrongRoute = [
    ["the shipped value 1 turns the design on", [['return mode === "2" || (mode === "owner" && owner === true);', 'return mode === "1" || mode === "2" || (mode === "owner" && owner === true);']]],
    ["owner opens the design to members", [['return mode === "2" || (mode === "owner" && owner === true);', 'return mode === "2" || mode === "owner";']]],
    ["an unset switch is read as owner, like the page gates", [['const mode = String((env && env.FLOWS_DESIGN) || "").trim().toLowerCase();', 'const mode = String((env && env.FLOWS_DESIGN) || "owner").trim().toLowerCase();']]],
    ["the sign-in page ignores the switch", [["handler: ({ env }) => html(dressed(FLOWS_PAGES.loginPage(), env, false)),", "handler: () => html(FLOWS_PAGES.loginPage()),"]]],
    ["Home keeps the current stage under the switch", [["net: homeNet(env, owner), design: designOn(env, owner) })", "net: homeNet(env, owner), design: false })"]]],
    ["a name's page served without its financials group under the switch", [["research: researchOn(env, owner), design: designOn(env, owner), bars:", "research: researchOn(env, owner), design: false, bars:"]]],
    ["the rail's pin is never served", [["return html(railShell(dressed(sideShell(owner ? ownerNav(railed) : railed, cookie), env, owner), cookie));", "return html(dressed(sideShell(owner ? ownerNav(railed) : railed, cookie), env, owner));"]]],
    ["a signed-out visitor gets the new sign-in page under owner", [["if (!session) return html(dressed(FLOWS_PAGES.loginPage(), env, false));", "if (!session) return html(dressed(FLOWS_PAGES.loginPage(), env, true));"]]],
  ];
  for (const [title, transforms] of wrongRoute) {
    const mod = await loadMutated("server/routes/flows-pages.js", transforms);
    ok((await routeFailures(mod.flowsPageRows)).length > 0, "PLANTED WRONG BUILD FAILS: " + title);
  }
  const wrongShell = [
    ["the shell ignores its switch", [['if (on !== true || typeof html !== "string" || html.includes(\' data-design="2"\')) return html;', 'if (typeof html !== "string" || html.includes(\' data-design="2"\')) return html;']]],
    ["the shell converts a page that is not listed", [[" || !DESIGN_PAGES.includes(designPageOf(html))) return html;", ") return html;"]]],
  ];
  for (const [title, transforms] of wrongShell) {
    const mod = await loadMutated("shared/flows-pages.js", transforms);
    const moved = SPECS.some((spec) => {
      const html = String(mod[spec.fn]({ ...ARGS, ...(spec.args || {}) }));
      const off = mod.designShell(html, false) !== html;
      const stray = !mod.DESIGN_PAGES.includes(mod.designPageOf(html)) && mod.designShell(html, true) !== html;
      return off || stray;
    }) || mod.designShell('<head>\n</head>\n<body class="flows-body has-rail" data-flows-page="zz">', true).includes("data-design");
    ok(moved, "PLANTED WRONG BUILD FAILS: " + title);
  }
}

{
  eq(sheetProblems(SHEET), [], "THE SHEET: every selector starts with .flows-body[data-design=\"2\"], so no rule applies with the switch off; no colour literal; no comment");
  const wrongSheet = [
    ["a rule with no design prefix", SHEET + "\n.ui-card { border-radius: 4px; }\n"],
    ["one unprefixed selector in a list", SHEET + '\n.flows-body[data-design="2"] .a, .b { margin: 0; }\n'],
    ["an unprefixed rule inside a media query", SHEET + "\n@media (max-width: 899px) {\n  .flows-head { padding: 0; }\n}\n"],
    ["a colour literal", SHEET + '\n.flows-body[data-design="2"] .a { color: #fff; }\n'],
    ["an rgb() colour", SHEET + '\n.flows-body[data-design="2"] .a { background: rgba(0, 0, 0, 0.4); }\n'],
    ["a comment", SHEET + "\n/* note */\n"],
    ["a prefix on the wrong value", SHEET + '\n.flows-body[data-design="1"] .a { margin: 0; }\n'],
  ];
  for (const [title, css] of wrongSheet) ok(sheetProblems(css).length > 0, "PLANTED WRONG BUILD FAILS: " + title);

  const SNOW_LISTS = ['.flows-body[data-design="2"] > :is(.fx-snow, .fx-cap)', '.flows-body[data-design="2"][data-snow="on"] > :is(.fx-snow, .fx-cap)'];
  const MIXED_LISTS = 13;
  const subjects = (css) => [...new Set(parseRules(css, "flows-d2.css", false).flatMap((r) => r.selectors))];
  const lists = (css) => subjects(css).filter((sel) => spreadIs(sel).length > 1).sort();
  const mixed = (css) => subjects(css).filter((sel) => spreadIs(sel).length === 1 && spreadIs(sel, false).length > 1);
  eq(lists(SHEET), SNOW_LISTS, "NO RULE'S SUBJECT IS A LIST OF CLASSES OF ONE WEIGHT: an engine files a rule under the class of its subject, a list of several has none, and the rule is then tried on every element of the page; the winter scene's two selectors, which its own suite pins, are the stated exceptions");
  ok(mixed(SHEET).length <= MIXED_LISTS, `and the lists whose members weigh differently, which cannot be written apart without changing which rule wins, are no more than the ${MIXED_LISTS} counted on 2026-12-05 (${mixed(SHEET).length})`);
  ok(lists(SHEET + '\n.flows-body[data-design="2"] :is(.zz-a, .zz-b) { margin: 0; }\n').length > SNOW_LISTS.length, "PLANTED WRONG BUILD FAILS: a new rule whose subject is a list");
}

{
  globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };
  const worker = (await import("../worker.js")).default;
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const envOf = (value, snow) => ({
    ...(value === undefined ? {} : { FLOWS_DESIGN: value }), ...(snow ? { FLOWS_SNOW: snow } : {}), ASSETS: { fetch: async () => new Response("", { status: 404 }) }, DB: fakeD1({ latencyMs: 0 }).D1,
    FLOWS_CREDENTIALS: JSON.stringify({ anilkaya: "x".repeat(43) }), FLOWS_PEPPER: "design2-pepper-design2-pepper", SESSION_SECRET: "s".repeat(40), FLOWS_READ_MODE: "off",
  });
  for (const value of [undefined, "1", "owner", "two", "2"]) {
    const on = value === "2";
    const missing = await worker.fetch(new Request("https://anilkaya.test/flows/zzz/", { headers: { "Sec-Fetch-Site": "same-origin" } }), envOf(value), ctx);
    eq([missing.status, await missing.text()], [404, designShell(PAGES.notFoundPage(), on)], `FLOWS_DESIGN=${JSON.stringify(value)}: THE WORKER'S OWN NOT-FOUND PAGE ${on ? "TAKES THE NEW DESIGN" : "is byte for byte the current one"}`);
    const refused = await worker.fetch(new Request("https://anilkaya.test/flows/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: "https://anilkaya.test", "Sec-Fetch-Site": "same-origin" }, body: "username=anilkaya&password=wrong" }), envOf(value), ctx);
    eq([refused.status, await refused.text()], [401, designShell(PAGES.loginPage({ error: REFUSED, name: "anilkaya" }), on)], `FLOWS_DESIGN=${JSON.stringify(value)}: A REFUSED SIGN-IN ${on ? "TAKES THE NEW DESIGN" : "is byte for byte the current page"}, and owner never reaches it, because it reads no session`);
  }
  for (const value of ["1", "2"]) {
    const on = value === "2";
    const missing = await worker.fetch(new Request("https://anilkaya.test/flows/zzz/", { headers: { "Sec-Fetch-Site": "same-origin" } }), envOf(value, "on"), ctx);
    eq(await missing.text(), PAGES.snowShell(designShell(PAGES.notFoundPage(), on), true), `FLOWS_DESIGN=${JSON.stringify(value)} with the winter scene on: the Worker's not-found page is dressed as the route table dresses a page, ${on ? "canvas and boot script included" : "which adds nothing to the current design"}`);
  }
}

const shelled = (spec) => designShell(render(spec), true);
const planted = (html, css) => html.replace(LINK, (m) => m + "<style>" + css + "</style>\n");

async function open(browser, spec, [width, height], html, patch = null) {
  const coarse = width < 600;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: coarse, isMobile: coarse, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await mount(page, html, spec.mount || spec.url, patch, spec.api || null);
  return { ctx, page, errors };
}

async function settled(page) {
  let m = await page.evaluate(audit);
  for (let n = 0; n < 5 && m.clipped.length; n++) { await page.waitForTimeout(250); m = await page.evaluate(audit); }
  return m;
}

function layoutFaults(m, spec, width, errors) {
  const bad = [];
  if (m.design !== "2") bad.push("the body carries no data-design=\"2\"");
  if (m.h1 !== 1) bad.push(`${m.h1} h1 elements`);
  if (m.sw > m.iw) bad.push(`horizontal scroll of ${m.sw - m.iw}px`);
  if (!scrollsAt(spec.id, width) && m.sh > m.ih + 1) bad.push(`page scroll of ${m.sh - m.ih}px on a one-screen page`);
  if (m.clipped.length) bad.push(`clipped: ${m.clipped.slice(0, 3).join(" | ")}`);
  if (m.small.length) bad.push(`targets under 24px: ${m.small.slice(0, 4).join(" | ")}`);
  if (errors.length) bad.push(`page error: ${errors[0]}`);
  return bad;
}

const UNCLIPPED = (await buildGlass()).report.unclipped;
const FORCE = (tier) => ({ tier, owner1: G2W.TIER1_OWNER, owner2: G2W.TIER2_OWNER, flip: G2W.TIER2_FLIP, drop: G2W.TIER2_DROP });

async function curves(page) {
  const bad = [];
  let rounded = 0;
  for (const tier of [1, 2]) {
    await page.evaluate(G2W.forceTier, FORCE(tier));
    const got = await page.evaluate(G2W.collect, { owner: tier === 1 ? G2W.TIER1_OWNER : G2W.TIER2_OWNER, exempt: UNCLIPPED });
    if (!got.linked) bad.push(`tier ${tier}: the generated sheet is not on the page`);
    rounded += got.rounded;
    for (const rec of got.records) for (const fault of G2W.judge(rec, tier)) bad.push(`tier ${tier}: ${fault}`);
    if (tier === 2) for (const fault of await page.evaluate(G2W.spill)) bad.push(`tier 2: ${fault}`);
  }
  await page.evaluate(G2W.forceTier, FORCE(1));
  return { bad: [...new Set(bad)], rounded };
}

const GLASS = { rims: GLASS_RIMS.map((surface) => surface.id), lenses: GLASS_LENSES.map((surface) => surface.id), scale: G.G2_ROLES.pane.scale };
const glassSeen = { rimmed: 0, lensed: 0 };
const engineLine = [];

async function glass(page) {
  const found = await page.evaluate(census, GLASS);
  glassSeen.rimmed += found.rimmed.length;
  glassSeen.lensed += found.lensed.length;
  return [...new Set(censusFaults(found))];
}

async function ringsOf(page) {
  const native = await page.evaluate(G2W.focusRings, 60);
  await page.evaluate(G2W.forceTier, FORCE(2));
  const path = await page.evaluate(G2W.focusRings, 60);
  await page.evaluate(G2W.forceTier, FORCE(1));
  return G2W.ringFaults(native, path);
}

async function sweepTabs(page, spec, width, errors, g2) {
  const names = await page.evaluate(tabNames, TABLISTS[spec.id] || "");
  const bad = [];
  let rounded = 0;
  for (let i = 1; i < names.length; i++) {
    if (!(await page.evaluate(pressTab, i))) continue;
    await page.waitForTimeout(500);
    const faults = layoutFaults(await settled(page), spec, width, errors);
    if (g2) { const c = await curves(page); rounded += c.rounded; if (c.bad.length) faults.push(`curves: ${c.bad.slice(0, 3).join(" | ")}`); const g = await glass(page); if (g.length) faults.push(`glass: ${g.slice(0, 3).join(" | ")}`); }
    if (faults.length) bad.push(`tab "${names[i]}": ${faults.join(" ;; ")}`);
  }
  return { bad, seen: Math.max(0, names.length - 1), rounded };
}

async function judge(page, spec, width, errors, { contrast = true, focus = true, tabs = false, g2 = false } = {}) {
  const m = await settled(page);
  const bad = layoutFaults(m, spec, width, errors);
  if (!(await page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 8000 }).then(() => true, () => false))) bad.push("the ground's canvas never came on, so the page stands on its first paint");
  let rounded = 0;
  if (g2) { const c = await curves(page); rounded += c.rounded; if (c.bad.length) bad.push(`curves: ${c.bad.slice(0, 4).join(" | ")}`); const g = await glass(page); if (g.length) bad.push(`glass: ${g.slice(0, 4).join(" | ")}`); }
  if (contrast) {
    const lo = low(await measureText(page, { scrollSteps: 0 }));
    if (scrollsAt(spec.id, width)) {
      const chrome = await page.addStyleTag({ content: ".topbar, .fx-tabs, .fx-side { visibility: hidden !important; }" });
      lo.push(...low(await measureText(page, { scrollSteps: 3 })));
      await chrome.evaluate((node) => node.remove());
    }
    if (lo.length) bad.push(`contrast under 4.5:1: ${[...new Set(lo)].slice(0, 3).join(" | ")}`);
  }
  if (focus) {
    await page.keyboard.press("Tab");
    const f = await page.evaluate(focusAudit, 60);
    if (f.seen === 0) bad.push("no control took focus");
    if (f.bad.length) bad.push(`no visible focus ring: ${f.bad.slice(0, 5).join(", ")}`);
    if (g2) {
      const rings = await ringsOf(page);
      soft.rings += rings.seen; soft.ringsClipped += rings.clipped;
      if (rings.faults.length) bad.push(`focus rings in the path tier: ${rings.faults.slice(0, 3).join(" | ")}`);
    }
  }
  let seen = 0;
  if (tabs) {
    const swept = await sweepTabs(page, spec, width, errors, g2);
    bad.push(...swept.bad);
    seen = swept.seen;
    rounded += swept.rounded;
  }
  return { bad, m, seen, rounded };
}

const FLOAT = { selector: FLOATS, rim: "float-22", material: "--mat-thick", radius: 22, scale: G.G2_ROLES.float.scale, clear: lensOf("float", 22 * G.G2_ROLES.float.scale).w + 2, held: [".hm-sheet", ".ui-pal", ".fd-dlg"] };
const SHOW_ALL = { text: "^(show all|show more|details)\\b" };
const OPENERS = [
  ["the freshness popover", { selector: ".fx-bar .ui-fresh" }],
  ["the one bar", { key: "Control+KeyK" }],
  ["the first Show all", SHOW_ALL],
  ["the ticker's module sheet", { selector: ".ft-dock button" }],
];
const floatSeen = { read: 0, lit: 0, kinds: new Set(), scrolled: 0, under: new Set() };

async function floats(page, { deep = true, spec = null } = {}) {
  const bad = [];
  const read = async (what, alone = true) => {
    const found = await page.evaluate(floatRead, FLOAT);
    floatSeen.read += found.length;
    for (const f of found) floatSeen.kinds.add(f.el.replace(/^#\w+/, "").split(".").slice(0, 2).join("."));
    for (const f of found) if (f.edge !== null) { floatSeen.scrolled++; if (f.edge < FLOAT.clear - 0.5) floatSeen.under.add(f.el.replace(/^#\w+/, "").split(".").slice(0, 2).join(".")); }
    for (const fault of floatFaults(found, { ...FLOAT, alone })) bad.push(`${what}: ${fault}`);
    for (const fault of await glass(page)) bad.push(`${what}: glass: ${fault}`);
    if (deep && found.length) { const c = await curves(page); for (const fault of c.bad.slice(0, 3)) bad.push(`${what}: curves: ${fault}`); }
    return found;
  };
  const opened = async (what, how) => {
    if (how.key) await page.keyboard.press(how.key);
    else if (!(await page.evaluate(pressFirst, how))) return false;
    await page.waitForTimeout(500);
    const found = await read(what);
    if (SHOTS && found.length) await page.screenshot({ path: path.join(SHOTS, `${spec ? spec.id : "page"}-${page.viewportSize().width}-${what.replace(/[^\w]+/g, "-").slice(0, 60)}.png`) });
    if (found.some((f) => f.text > 0 && f.h >= 4)) {
      const m = await page.evaluate(audit, FLOATS);
      if (m.clipped.length) bad.push(`${what}: clipped: ${m.clipped.slice(0, 3).join(" | ")}`);
      if (m.small.length) bad.push(`${what}: targets under 24px: ${m.small.slice(0, 4).join(" | ")}`);
      const lo = low(await measureText(page, { scrollSteps: 0, within: FLOATS }));
      floatSeen.lit++;
      if (lo.length) bad.push(`${what}: contrast under 4.5:1: ${[...new Set(lo)].slice(0, 3).join(" | ")}`);
    }
    await page.keyboard.press("Escape");
    await page.evaluate(closeFloats);
    await page.waitForTimeout(250);
    return found.length > 0;
  };
  if (await page.evaluate(openDialogs)) {
    await page.waitForTimeout(200);
    await read("every dialog of the page shown at once", false);
    await page.evaluate(closeFloats);
    await page.waitForTimeout(120);
  }
  let listed = false;
  for (const [what, how] of OPENERS) {
    const got = await opened(what, how);
    if (how === SHOW_ALL) listed = got;
  }
  if (!listed && spec) {
    const names = await page.evaluate(tabNames, TABLISTS[spec.id] || "");
    for (let i = 1; i < names.length && !listed; i++) {
      if (!(await page.evaluate(pressTab, i))) continue;
      await page.waitForTimeout(450);
      listed = await opened(`the first Show all, on the tab "${names[i]}"`, SHOW_ALL);
    }
  }
  return [...new Set(bad)];
}

const browser = await launch();
const started = Date.now();
const failures = [];
const soft = { cut: 0, under44: 0, marks: 0, tabs: 0, rounded: 0, rings: 0, ringsClipped: 0, pinned: 0 };
const CURVED = [1440, 390];
let swept = 0;
try {
  const jobs = [];
  for (const spec of ALL) {
    const html = render(spec);
    if (!DESIGN_PAGES.includes(designPageOf(html))) continue;
    for (const size of VIEWPORTS) if (!ONLY || ONLY.test(`${spec.id}@${size[0]}`)) jobs.push({ spec, size });
  }
  const kept = ALL.find((spec) => spec.id === "long");
  if (kept && (!ONLY || ONLY.test(`long-pinned@${VIEWPORTS[0][0]}`))) jobs.push({ spec: kept, size: VIEWPORTS[0], pin: true });
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { spec, size, pin = false } = job;
      const key = `${spec.id}${pin ? "-pinned" : ""}@${size[0]}x${size[1]}`;
      let handle = null;
      try {
        handle = await open(browser, spec, size, pin ? PAGES.railShell(shelled(spec), "fn_rail=pin") : shelled(spec));
        const { bad, m, seen, rounded } = await judge(handle.page, spec, size[0], handle.errors, { tabs: true, g2: CURVED.includes(size[0]) });
        soft.cut += m.cut.length; soft.under44 += size[0] < 600 ? m.under44 : 0; soft.marks += m.marks; soft.tabs += seen; soft.rounded += rounded;
        if (pin) soft.pinned = rounded; else swept++;
        if (bad.length) failures.push(`${key}: ${bad.join(" ;; ")}`);
      } catch (error) {
        failures.push(`${key}: ${String(error && error.message || error).slice(0, 300)}`);
      } finally {
        if (handle) await handle.ctx.close();
      }
    }
  };
  await Promise.all(Array.from({ length: JOBS }, worker));
  eq(failures, [], "WITH THE SWITCH ON, EVERY FLOWS PAGE AT 1440x820, 1024x768 AND 390x844: the body is marked, one h1, no horizontal scroll, no page scroll on a one-screen page, no text cut by a clipping ancestor, every target at least 24px or reachable over 24px, no page error, text at 4.5:1 over its own pixels, and a visible focus ring on every sampled control; then every further tab of the page's first tab list is pressed and held to the same layout checks. AT 1440x820 AND 390x844, IN EVERY ONE OF THOSE STATES, EVERY VISIBLE ELEMENT WITH A RADIUS CARRIES THE REGISTERED CURVE: natively its role's superellipse on a corner box of 1.3 radii, and, with corner-shape dropped by an injected rule, the generated path of the same curve for its size, control point for control point; a full circle stays a circle; nothing the design left square is rounded; and no clipped element keeps a part outside its box");
  if (!ONLY) ok(swept >= ALL.length * VIEWPORTS.length, `every page was swept at every viewport (${swept})`);
  if (!ONLY) ok(soft.rounded > 13500, `the curve check read ${soft.rounded} rounded elements across both tiers, the rail at rest and so not among them`);
  if (!ONLY) ok(soft.pinned > 40, `and with the rail pinned on a board its rounded boxes were read in both tiers too (${soft.pinned} on that page)`);
  console.log(`    rings: ${soft.rings} read, ${soft.ringsClipped} clipped; glass: ${glassSeen.rimmed} rims and ${glassSeen.lensed} lenses read`);
  if (!ONLY) ok(glassSeen.rimmed > 1000 && glassSeen.lensed > 100, `IN EVERY ONE OF THOSE STATES EVERY GLASS SURFACE WAS READ: ${glassSeen.rimmed} rims, each the registered one for its material and radius and none on a box smaller than two of its tiles, ${glassSeen.lensed} lenses, each a registered one for its radius, and no pane, knob, chrome or float of a registered radius left without its rim`);
  if (!ONLY) ok(soft.rings > 1200 && soft.ringsClipped > 20, `IN THE PATH TIER ${soft.rings} FOCUSED CONTROLS WERE READ: the ${soft.ringsClipped} that are clipped to the path draw their ring inside it, and every other one keeps the offset it has natively`);

  if (!ONLY || ONLY.test("floats")) {
    const jobs = [];
    for (const spec of ALL) {
      if (!DESIGN_PAGES.includes(designPageOf(render(spec)))) continue;
      for (const size of [VIEWPORTS[0], VIEWPORTS[2]]) if (!PICK || PICK.test(`${spec.id}@${size[0]}`)) jobs.push({ spec, size });
    }
    const lost = [];
    const worker = async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const { spec, size } = job;
        let handle = null;
        try {
          handle = await open(browser, spec, size, shelled(spec));
          await handle.page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 8000 }).catch(() => null);
          await handle.page.waitForTimeout(500);
          const bad = await floats(handle.page, { spec });
          if (handle.errors.length) bad.push(`page error: ${handle.errors[0]}`);
          if (bad.length) lost.push(`${spec.id}@${size[0]}x${size[1]}: ${bad.slice(0, 4).join(" ;; ")}`);
        } catch (error) {
          lost.push(`${spec.id}@${size[0]}x${size[1]}: ${String(error && error.message || error).slice(0, 300)}`);
        } finally {
          if (handle) await handle.ctx.close();
        }
      }
    };
    await Promise.all(Array.from({ length: JOBS }, worker));
    eq(lost, [], "EVERY FLOAT OF EVERY FLOWS PAGE, AT 1440x820 AND 390x844: every dialog the page holds is shown, then the freshness popover, the one bar, the first Show all (looked for on every tab of the page's first tab list until one is found) and the ticker's module sheet are opened by their own controls. Each one is the float glass (the thick material, something frosted behind it), wears the registered float rim on four equal corners of the registered curve, and stands at least 8px inside every edge of the viewport, or is a square full-bleed sheet with no rim; one opened by its own control has nothing of the page over any of its four edges; with it open the page's glass census and both curve tiers still hold; no text inside it is cut by a clipping ancestor, every target in it is 24px or reachable over 24px, and its text is at 4.5:1 over its own pixels");
    console.log(`    floats: ${floatSeen.read} read in ${floatSeen.kinds.size} kinds (${[...floatSeen.kinds].sort().join(", ")}), ${floatSeen.lit} measured for contrast`);
    console.log(`    floats with a scrolling box: ${floatSeen.scrolled}; kinds whose scrolling box ends under ${FLOAT.clear}px from the outline, reported and not yet held (${FLOAT.held.join(", ")} are held): ${[...floatSeen.under].filter((kind) => !FLOAT.held.some((h) => kind.includes(h))).sort().join(", ") || "none"}`);
    if (!ONLY && !PICK) ok(floatSeen.read > 150 && floatSeen.kinds.size >= 14 && floatSeen.lit > 60, `${floatSeen.read} floats of ${floatSeen.kinds.size} kinds were read and ${floatSeen.lit} had their text measured`);

    const P = '.flows-body[data-design="2"]';
    const at = (id) => ALL.find((s) => s.id === id);
    const wrongFloats = [
      ["a dialog on the pane's material", at("long"), VIEWPORTS[0], `${P} dialog { background: var(--mat-regular) !important; }`, /NOT THE FLOAT GLASS/],
      ["a dialog with nothing frosted behind it", at("long"), VIEWPORTS[0], `${P} dialog { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }`, /NOTHING FROSTED BEHIND IT/],
      ["a dialog without its rim", at("long"), VIEWPORTS[2], `${P} dialog { border-image: none !important; }`, /WITHOUT THE FLOAT RIM/],
      ["a dialog on the pane's 14px corner", at("long"), VIEWPORTS[0], `${P} dialog { border-radius: calc(var(--r-md) * ${G.G2_ROLES.float.scale}) !important; }`, /CORNERS OF/],
      ["the Flow Lab dialogs at the main column's full width, as the current design opens them", at("flowlab"), VIEWPORTS[0], `${P} .flows-main > dialog.fl-dlg { width: 100%; max-width: none; }`, /fl-dlg: STANDS 0\//],
      ["a dialog pinned to the top left corner of the window", at("desk"), VIEWPORTS[0], `${P} .dk-sc-dialog { margin: 0 !important; }`, /dk-sc-dialog: STANDS 0\/0\//],
      ["a phone sheet that reaches the screen's edges and keeps its corners", at("overview"), VIEWPORTS[2], `${P} .hm-sheet { inset: auto 0 0 0 !important; width: 100% !important; }`, /hm-sheet: STANDS 0\//],
      ["the one bar flush with the window", at("long"), VIEWPORTS[0], `${P} dialog.ui-pal.qb { margin: 0 !important; }`, /ui-pal\.qb: STANDS 0\/0\//],
      ["the ticker's sheet left under the phone's tab bar, as the current design leaves it", at("ticker"), VIEWPORTS[2], `${P} .ft-sheet { bottom: 12px !important; }`, /ft-sheet: COVERED BY SOMETHING THAT IS NOT PART OF IT/],
      ["a sheet that scrolls its own box, so a row passes under the bevel", at("overview"), VIEWPORTS[0], `${P} .hm-sheet[open] { display: block !important; overflow: auto !important; max-height: 240px !important; }`, /hm-sheet: CONTENT SCROLLS UNDER THE BEVEL/],
      ["a bar whose list scrolls to the outline", at("long"), VIEWPORTS[0], `${P} .qb-foot { display: none !important; } ${P} .qb .qb-b, ${P} .qb .ui-pal-list { margin: 0 !important; padding-bottom: 0 !important; } ${P} .qb .ui-pal-list::after { content: ""; display: block; height: 900px; }`, /ui-pal\.qb: CONTENT SCROLLS UNDER THE BEVEL/],
      ["a Show all dialog whose body scrolls to the outline", at("events"), VIEWPORTS[2], `${P} .fd-dlg-b { margin-bottom: 0 !important; }`, /fd-dlg: CONTENT SCROLLS UNDER THE BEVEL/],
      ["text at a fifth of full ink inside a popover", at("long"), VIEWPORTS[0], `${P} .ui-pop { --label-1: var(--label-4); --label-2: var(--label-4); --label-3: var(--label-4); }`, /the freshness popover: contrast under 4\.5:1/],
    ];
    for (const [title, spec, size, css, want] of PICK ? [] : wrongFloats) {
      const handle = await open(browser, spec, size, planted(shelled(spec), css));
      try {
        await handle.page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 8000 }).catch(() => null);
        await handle.page.waitForTimeout(500);
        const bad = await floats(handle.page, { deep: false, spec });
        ok(bad.some((b) => want.test(b)), `PLANTED WRONG FLOAT FAILS: ${title} (${bad.join(" ;; ").slice(0, 220) || "nothing was reported"})`);
      } finally {
        await handle.ctx.close();
      }
    }
  }

  if (!ONLY || ONLY.test("planted")) {
    const board = SPECS.find((s) => s.id === "long");
    const market = SPECS.find((s) => s.id === "market");
    const doc = SPECS.find((s) => s.id === "about");
    const P = '.flows-body[data-design="2"]';
    const wrong = [
      ["the page is served without the switch's attribute", board, VIEWPORTS[0], (html) => html.replace(' data-design="2"', ""), /data-design/],
      ["a second h1", board, VIEWPORTS[0], (html) => html.replace("<h1 ", "<h1>Boards</h1><h1 "), /h1 elements/],
      ["a document wider than the phone", doc, VIEWPORTS[2], (html) => planted(html, `${P} .fx-doc { width: 640px; max-width: none; }`), /horizontal scroll/],
      ["a one-screen page that grows past the viewport", board, VIEWPORTS[0], (html) => planted(html, `${P}[data-flows-page="long"] .flows-main { height: auto; overflow: visible; } ${P} .bd-mod { min-height: 1400px; }`), /page scroll/],
      ["board rows shorter than their own text", board, VIEWPORTS[0], (html) => planted(html, `${P} .bd-body > .bd-row { height: 9px; min-height: 0; overflow: hidden; }`), /clipped/],
      ["a stat strip taller than its pane allows", board, VIEWPORTS[2], (html) => planted(html, `${P} .bd-hero .ui-chips { height: 30px; overflow: hidden; } ${P} .bd-hero .ui-gchip { min-height: 60px; justify-content: flex-end; }`), /clipped/],
      ["a view switch 14px tall", board, VIEWPORTS[0], (html) => planted(html, `${P} .bd-sides { padding: 0; } ${P} .bd-sides a { min-height: 0; height: 14px; font-size: 9px; }`), /targets under 24px/],
      ["muted text at a fifth of full ink", board, VIEWPORTS[0], (html) => planted(html, `${P} { --label-2: var(--label-4); --label-3: var(--label-4); }`), /contrast under 4.5:1/],
      ["a bright pane under white text", board, VIEWPORTS[0], (html) => planted(html, `${P} { --d2-pane: var(--label-2); }`), /contrast under 4.5:1/],
      ["the view switch draws no focus ring", board, VIEWPORTS[0], (html) => planted(html, `${P} .bd-sides a:focus-visible { outline: 0; box-shadow: none; }`), /no visible focus ring/],
      ["no control draws a focus ring", board, VIEWPORTS[2], (html) => planted(html, `${P} :focus-visible, ${P} .bd-body > .bd-row:has(.bd-open:focus-visible) { outline: 0 !important; box-shadow: none !important; }`), /no visible focus ring/],
      ["the pane padding beats the Market fitter's tight fallback on a tab that is not the first", market, VIEWPORTS[2], (html) => planted(html, `${P} .mk-panel > .mk-mod[data-tight] { padding: 16px 14px; gap: 10px; } ${P} .mk-mod[data-tight] > .ui-mod-h { min-height: 32px; }`), /^tab ".*clipped/, { contrast: false, focus: false, tabs: true }],
    ];
    for (const [title, spec, size, mutate, want, opts] of wrong) {
      const html = mutate(shelled(spec));
      ok(html !== shelled(spec), `the planted build "${title}" changes the page`);
      const handle = await open(browser, spec, size, html);
      try {
        const { bad } = await judge(handle.page, spec, size[0], handle.errors, opts);
        ok(bad.some((b) => want.test(b)), `PLANTED WRONG BUILD FAILS: ${title} (${bad.join(" ;; ").slice(0, 200) || "nothing was reported"})`);
      } finally {
        await handle.ctx.close();
      }
    }
  }

  const board = ALL.find((s) => s.id === "long");
  const CURVE = G2W.G2_SHEET;
  const CURVES = fs.readFileSync(path.join(ROOT, "assets/css/flows-g2.css"), "utf8");
  const PATHS_AT = CURVES.indexOf("@supports (not (corner-shape");
  const swap = (text, from, to) => { if (!text.includes(from)) throw new Error("planted curve anchor missing: " + String(from).slice(0, 70)); return text.split(from).join(to); };
  const edit = (text, pattern, to) => { const out = text.replace(pattern, to); if (out === text) throw new Error("planted curve pattern matched nothing: " + pattern); return out; };
  const native = (fn) => ({ [CURVE]: [[CURVES, fn(CURVES.slice(0, PATHS_AT)) + CURVES.slice(PATHS_AT)]] });
  const paths = (fn) => ({ [CURVE]: [[CURVES, CURVES.slice(0, PATHS_AT) + fn(CURVES.slice(PATHS_AT))]] });
  const both = (fn) => ({ [CURVE]: [[CURVES, fn(CURVES)]] });
  const UNIT = G.unitCorner(G.exponentOf(G.G2_ROLES.pane.k));
  const SCALE = G.G2_ROLES.pane.scale;
  const n4 = (v) => String(Number(v.toFixed(4)));
  const CONTROL = (k) => `min(${n4(22 * SCALE * UNIT.p * k)}px, ${n4(50 * UNIT.p * k)}%)`;
  async function silhouettes(size, patch, engine = null) {
    const coarse = size[0] < 600 && !engine;
    const ctx = await (engine || browser).newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 4, hasTouch: coarse, isMobile: coarse, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const out = [];
    try {
      await mount(page, shelled(board), board.url, patch);
      for (const tier of engine ? [2] : [1, 2]) {
        if (!engine) await page.evaluate(G2W.forceTier, FORCE(tier));
        for (const kind of ["pane", "button", "pill"]) {
          const t = await page.evaluate(G2W.pick, { kind, exempt: UNCLIPPED, owner: tier === 1 || engine ? G2W.TIER1_OWNER : G2W.TIER2_OWNER });
          if (!t) { out.push({ tier, kind, missing: true }); continue; }
          const role = kind === "pill" ? G.G2_ROLES.pill : G.G2_ROLES.pane;
          const n = G.exponentOf(role.k);
          const rx = kind === "pill" ? Math.min(t.h / 2 * role.scale, t.w / 2) : Math.min(t.r * role.scale, t.w / 2);
          const ry = kind === "pill" ? t.h / 2 : Math.min(t.r * role.rise, t.h / 2);
          let worst = 0, exact = 0, used = 0;
          for (const [flipX, flipY] of [[false, false], [true, false], [true, true], [false, true]]) {
            const pad = 2;
            const cw = Math.min(Math.ceil(rx) + 6, Math.floor(t.w / 2)) + pad, ch = Math.min(Math.ceil(ry) + 6, Math.floor(t.h / 2)) + pad;
            const x0 = flipX ? Math.ceil(t.x + t.w) + pad - cw : Math.floor(t.x) - pad, y0 = flipY ? Math.ceil(t.y + t.h) + pad - ch : Math.floor(t.y) - pad;
            const padX = flipX ? x0 + cw - (t.x + t.w) : t.x - x0, padY = flipY ? y0 + ch - (t.y + t.h) : t.y - y0;
            const png = (await page.screenshot({ clip: { x: x0, y: y0, width: cw, height: ch }, type: "png", animations: "disabled" })).toString("base64");
            const found = await page.evaluate(G2W.cornerEdge, { png, scale: 4, padX, padY, flipX, flipY });
            const a = G2W.cornerError(found, { rx, ry, n });
            const b = G2W.cornerError(found, { rx, ry, n, exact: true });
            worst = Math.max(worst, a.worst); exact = Math.max(exact, b.worst); used += a.used;
          }
          out.push({ tier, kind, name: t.name, w: t.w, h: t.h, rx, ry, worst, exact, used, clipped: t.clipped, shape: t.shape });
          await page.evaluate(G2W.unpick);
        }
      }
    } finally {
      await ctx.close();
    }
    return out;
  }

  if (!ONLY || ONLY.test("silhouette")) {
    for (const size of [VIEWPORTS[0], VIEWPORTS[2]]) {
      const found = await silhouettes(size, null);
      if (process.env.D2_DEBUG) console.log(JSON.stringify(found));
      eq(found.filter((f) => f.missing).map((f) => `${f.kind} in tier ${f.tier}`), [], `${size[0]}x${size[1]}: the board shows a pane, a button and a pill to measure in both tiers`);
      for (const f of found) {
        ok(f.used >= 40, `${size[0]}x${size[1]} tier ${f.tier}, the ${f.kind} ${f.name} (${Math.round(f.w)}x${Math.round(f.h)}): ${f.used} edge points were read off its four corners at device scale 4`);
        ok(f.worst <= 0.5, `${size[0]}x${size[1]} tier ${f.tier}, the ${f.kind}: THE RENDERED SILHOUETTE LIES WITHIN 0.5 PX OF ITS SUPERELLIPSE (${f.worst.toFixed(3)} px at the worst of ${f.used} points, corner box ${f.rx.toFixed(1)} by ${f.ry.toFixed(1)} px)`);
        if (f.tier === 2) {
          const onPath = f.kind === "pane" || (f.kind === "pill" && f.h >= 2 * G.pathFloor(G.G2_ROLES.pill));
          eq(f.clipped, onPath, `${size[0]}x${size[1]} tier 2, the ${f.kind}: ${onPath ? "it is drawn by the generated path" : "it is under the floor, so it is drawn by its hugging arc and is not clipped"}`);
          if (onPath) ok(f.exact <= 0.5, `${size[0]}x${size[1]} tier 2, the ${f.kind}: and within 0.5 px of the two-cubic path itself (${f.exact.toFixed(3)} px)`);
        }
      }
      console.log(`    silhouettes at ${size[0]}x${size[1]}: ${found.map((f) => `tier ${f.tier} ${f.kind} ${f.worst.toFixed(3)} px`).join(", ")}`);
    }
  }

  if (!ONLY || ONLY.test("engines")) {
    const { firefox, webkit } = await import("playwright");
    const wanted = (process.env.D2_ENGINES || "").split(",").map((v) => v.trim()).filter(Boolean);
    const T2 = "(not (corner-shape: superellipse(2))) and (clip-path: shape(from 0 min(1px, 50%), curve to 1px 0 with 0 0 / 0 0, hline to calc(100% - 1px), close))";
    for (const [name, type] of [["webkit", webkit], ["firefox", firefox]]) {
      let other = null;
      try { other = await type.launch(); } catch (error) {
        if (wanted.includes(name)) throw error;
        console.log(`    ${name}: no build of it is installed here, so the path tier was not rendered in it in this run`);
        continue;
      }
      try {
        const version = other.version();
        const bad = [];
        let rounded = 0, clipped = 0, pages = 0;
        for (const spec of ALL) {
          if (ONLY && !ONLY.test("engines") && !ONLY.test(`${spec.id}@`)) continue;
          const handle = await open(other, spec, VIEWPORTS[0], shelled(spec));
          try {
            await handle.page.waitForTimeout(400);
            const tier = await handle.page.evaluate((query) => [CSS.supports("corner-shape: superellipse(2)"), CSS.supports(query)], T2);
            if (tier[0] || !tier[1]) { bad.push(`${spec.id}: this build ${tier[0] ? "draws corner-shape itself" : "does not parse the path tier's shape()"}, so it does not take the path tier`); continue; }
            const got = await handle.page.evaluate(G2W.collect, { owner: G2W.TIER1_OWNER, exempt: UNCLIPPED });
            if (!got.linked) bad.push(`${spec.id}: the generated sheet is not on the page`);
            rounded += got.rounded;
            clipped += got.records.filter((rec) => /^shape\(/.test(rec.clip)).reduce((n, rec) => n + rec.n, 0);
            const faults = new Set();
            for (const rec of got.records) for (const fault of G2W.judge(rec, 2)) faults.add(fault);
            for (const fault of await handle.page.evaluate(G2W.spill)) faults.add(fault);
            if (faults.size) bad.push(`${spec.id}: ${[...faults].slice(0, 3).join(" | ")}`);
            if (handle.errors.length) bad.push(`${spec.id}: page error: ${handle.errors[0]}`);
            pages++;
          } finally {
            await handle.ctx.close();
          }
        }
        eq(bad, [], `${name} ${version}, WHICH TAKES THE PATH TIER BY ITSELF, EVERY FLOWS PAGE AT 1440x820: every visible element with a radius is clipped to the generated path of its curve, control point for control point as that engine computes it, or sits under the floor on its hugging arc within ${G2W.ARC_LINE} px of the native outline; a full circle stays a circle; no clipped element keeps a part outside its box`);
        ok(pages >= ALL.length - 1 && rounded > 1500 && clipped > 100, `${name}: ${pages} pages, ${rounded} rounded elements and ${clipped} clipped ones were read in it`);
        const found = await silhouettes(VIEWPORTS[0], null, other);
        eq(found.filter((f) => f.missing).map((f) => f.kind), [], `${name}: the board shows a pane, a button and a pill to measure`);
        for (const f of found) {
          ok(f.used >= 40 && f.worst <= 0.5, `${name} ${version}, the ${f.kind} ${f.name} (${Math.round(f.w)}x${Math.round(f.h)}): THE SILHOUETTE THAT ENGINE RENDERS LIES WITHIN 0.5 PX OF ITS SUPERELLIPSE (${f.worst.toFixed(3)} px at the worst of ${f.used} points read at device scale 4)`);
          if (f.kind === "pane") ok(f.clipped && f.exact <= 0.5, `${name}: the pane is drawn by the generated path, within 0.5 px of the two-cubic path itself (${f.exact.toFixed(3)} px)`);
        }
        engineLine.push(`${name} ${version}`);
        console.log(`    ${name} ${version}: ${pages} pages, ${rounded} rounded and ${clipped} clipped elements judged; silhouettes ${found.map((f) => `${f.kind} ${f.worst.toFixed(3)} px`).join(", ")}`);
      } finally {
        await other.close();
      }
    }
  }

  if (!ONLY || ONLY.test("planted")) {
    const P = '.flows-body[data-design="2"]';
    ok(PATHS_AT > 0 && CURVES.includes(CONTROL(1)) && CURVES.includes("corner-shape: superellipse(1.6); border-radius: 28.6px;"), "the generated sheet writes the pane's corner box and its control point where the planted builds change them");
    const market = ALL.find((s) => s.id === "market");
    const wrongCurve = [
      ["border-radius alone: the corner box is scaled and an arc is drawn in it", native((t) => swap(t, "corner-shape: superellipse(1.6)", "corner-shape: round")), null, /tier 1: .*NOT THE REGISTERED SUPERELLIPSE/],
      ["a wrong exponent: the squircle superellipse(2) for every corner", native((t) => swap(t, "corner-shape: superellipse(1.6);", "corner-shape: superellipse(2.0);")), null, /tier 1: .*NOT THE REGISTERED SUPERELLIPSE/],
      ["a control point of the tier 2 path moved by 3 per cent", paths((t) => swap(t, CONTROL(1), CONTROL(1.03))), null, /tier 2: .*NOT THE REGISTERED ONE/],
      ["the tier 2 path missing for one component, the pane", paths((t) => edit(t, /^( {4})(.+) \{ clip-path: var\(--g2-k\); \}$/m, (m, pad, list) => `${pad}${list.split(", ").filter((sel) => !/\.ui-card$/.test(sel)).join(", ")} { clip-path: var(--g2-k); }`)), null, /tier 2: section[^:]*: TIER 2 DRAWS NO PATH/],
      ["a pill cap two thirds of the height", paths((t) => edit(t, /border-radius: (\d*\.?\d+)px \/ (\d*\.?\d+)px; --g2-k: initial;/g, (m, x, y) => `border-radius: ${x}px / ${n4(Number(y) * 2 / 3)}px; --g2-k: initial;`)), null, /tier 2: .*for a pill of this height/],
      ["the radius scale left out", native((t) => edit(t, /corner-shape: superellipse\(1\.6\); border-radius: (\d*\.?\d+)px;/g, (m, v) => `corner-shape: superellipse(1.6); border-radius: ${n4(Number(v) / SCALE)}px;`)), null, /tier 1: .*REGISTERED 1\.3 TIMES/],
      ["a mirror that rounds what the design left square: 6px for the board's flat header row", both((t) => t + `${P} .bd-head { border-radius: 6px !important; }\n`), null, /ROUNDED A CORNER THE DESIGN LEFT SQUARE/],
      ["the avatar's circle given the corner role", native((t) => edit(t, /(\.fx-avatar) \{ corner-shape: round; border-radius: ([^;]+); \}/, (m, sel, v) => `${sel} { corner-shape: superellipse(1.6); border-radius: calc(${v} * ${SCALE}); }`)), null, /A FULL CIRCLE THE SHEET TURNED INTO A SUPERELLIPSE/, board, null, true],
      ["a hit area clipped away: the segmented buttons clipped although their pseudo-element reaches outside", both((t) => t + `${P} .ui-seg-i { clip-path: shape(from 0 0, hline to 100%, vline to 100%, hline to 0, close) !important; }\n`), null, /tier 2: button\.ui-seg-i: ::after reaches/],
      ["a stale mirror: 14px for the pane the design rounds 22px", native((t) => swap(t, ".ui-card { corner-shape: superellipse(1.6); border-radius: 28.6px; }", ".ui-card { corner-shape: superellipse(1.6); border-radius: 18.2px; }")), null, /tier 1: .*CORNER BOX IS 18\.2px, REGISTERED 1\.3 TIMES THE DESIGN RADIUS 22px/],
      ["a pane left on its arc: every clip of the path tier cleared", paths((t) => edit(t, /--g2-k: var\(--g2-s\d+\);/g, "--g2-k: initial;")), null, /tier 2: .*TIER 2 DRAWS NO PATH FOR IT.*not under the 12\.55 px floor/],
      ["a rim arc that is the design radius, not the hugging arc", paths((t) => edit(t, /border-radius: (\d*\.?\d+)px; --g2-k: initial; --g2-f: initial;/g, (m, v) => `border-radius: ${n4(Number(v) / (SCALE * UNIT.hug))}px; --g2-k: initial; --g2-f: initial;`)), null, /tier 2: .*the hugging arc is/],
      ["a squeezed track left on the arc of its unsqueezed corner box", paths((t) => edit(t, /(\.mk-track \.mk-bar) \{ border-radius: \d*\.?\d+px;/, (m, sel) => `${sel} { border-radius: ${n4(9 * SCALE * UNIT.hug)}px;`)), null, /tier 2: i\.mk-bar[^:]*: LEFT ON ITS HUGGING ARC AND/, market, "Sectors"],
    ];
    for (const [title, patch, css, want, where = board, tab = null, pin = false] of wrongCurve) {
      const base = pin ? PAGES.railShell(shelled(where), "fn_rail=pin") : shelled(where);
      const html = css ? planted(base, css) : base;
      const handle = await open(browser, where, VIEWPORTS[0], html, patch);
      try {
        if (tab) {
          const at = (await handle.page.evaluate(tabNames, TABLISTS[where.id] || null)).indexOf(tab);
          ok(at >= 0 && await handle.page.evaluate(pressTab, at), `the ${where.id} page has the ${tab} tab the planted build is shown on`);
          await handle.page.waitForTimeout(700);
        }
        const c = await curves(handle.page);
        ok(c.bad.some((b) => want.test(b)), `PLANTED WRONG BUILD FAILS: ${title} (${c.bad.slice(0, 2).join(" ;; ").slice(0, 220) || "nothing was reported"})`);
      } finally {
        await handle.ctx.close();
      }
    }
    for (const [title, patch, want, size] of [
      ["the ring fallback dropped: a control that is not clipped loses the offset its own rule gave it", paths((t) => swap(t, "outline-offset: var(--g2-f, var(--g2-o)) !important;", "outline-offset: var(--g2-f) !important;")), /NOT CLIPPED AND ITS FOCUS RING MOVED/, VIEWPORTS[0]],
      ["a clipped control left with its ring outside the clip", paths((t) => swap(t, "--g2-f: -2px;", "--g2-unused-f: 0;")), /CLIPPED TO THE PATH AND ITS FOCUS RING SITS OUTSIDE IT/, VIEWPORTS[2]],
    ]) {
      const handle = await open(browser, board, size, PAGES.railShell(shelled(board), "fn_rail=pin"), patch);
      try {
        await handle.page.keyboard.press("Tab");
        const rings = await ringsOf(handle.page);
        ok(rings.faults.some((f) => want.test(f)), `PLANTED WRONG BUILD FAILS: ${title} (${rings.faults.slice(0, 2).join(" ;; ").slice(0, 220) || "nothing was reported"})`);
      } finally {
        await handle.ctx.close();
      }
    }
    for (const [title, patch, floor] of [
      ["the silhouette of an arc in the scaled corner box", native((t) => swap(t, "corner-shape: superellipse(1.6)", "corner-shape: round")), 1],
      ["the silhouette of the squircle superellipse(2)", native((t) => swap(t, "corner-shape: superellipse(1.6);", "corner-shape: superellipse(2.0);")), 0.5],
    ]) {
      const pane = (await silhouettes(VIEWPORTS[0], patch)).find((f) => f.tier === 1 && f.kind === "pane");
      ok(pane && pane.worst > floor, `PLANTED WRONG BUILD FAILS: ${title} is ${pane ? pane.worst.toFixed(2) : "?"} px from the registered curve at the pane`);
    }
  }
} finally {
  await browser.close();
  dropEmit();
}

console.log(`✓ flows-design2-render: ${checks} assertions — the switch's values for a member and an owner, the shipped value, the shell adding one attribute, three links, the ground's canvas and its client to every Flows page, every page through the route table byte for byte with the switch off or misspelt, the Worker's own 404 and refused sign-in under each value, the design sheet's prefix, colour and comment scan, ${swept} page and viewport pairs swept for scroll, clipping, targets, contrast and focus and ${soft.tabs} further tab states for layout, ${soft.rounded} rounded boxes held to their role in the native tier and in the path tier at 1440 and 390 px, ${soft.rings} focused controls read in the path tier (${soft.ringsClipped} of them clipped, each with its ring inside the clip), ${glassSeen.rimmed} computed rims and ${glassSeen.lensed} lenses read on the surfaces that own them, a pane, a button and a pill measured against the superellipse at device scale 4 in both tiers${engineLine.length ? `, the path tier judged natively in ${engineLine.join(" and ")}` : ""} (${Math.round((Date.now() - started) / 1000)} s; soft counts: ${soft.cut} truncated labels with no title, ${soft.under44} phone targets under 44px, ${soft.marks} chart marks under 24px), and the planted wrong builds that each fail`);
