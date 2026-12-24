import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { createRouter } from "../server/router.js";
import { flowsPageRows, designOn, FLOWS_PAGE_SLUGS, FLOWS_PUBLIC_SLUGS } from "../server/routes/flows-pages.js";
import { OPS_SWITCHES } from "../server/ops.js";
import { launch } from "./lib/browser.mjs";
import { ALONE, ON, countRow, withRow, withoutLent } from "./lib/alone-pages.mjs";
import { SPECS, mount, dropEmit, NOW } from "./lib/page-world.mjs";
import { exampleWorld } from "./lib/book-example.mjs";
import { STRATEGY_TICKER, DESK_QUERY, strategyWorld, deskWorld } from "./lib/design2-world.mjs";
import * as G2W from "./lib/g2-world.mjs";
import { census, censusFaults } from "./lib/optics-world.mjs";
import * as G from "../shared/flows-g2.js";
import { buildGlass, parseRules, spreadIs, GLASS_LENSES, GLASS_RIMS } from "../scripts/build-flows-glass.mjs";
import { fakeD1 } from "./lib/d1-fake.mjs";
import { audit, decked, focusAudit, pressTab, PHONE, PHONE_LIST, scrollsAt, sheetProblems, tabNames, TABLISTS, VIEWPORTS } from "./lib/design2-audit.mjs";
import { measureText, low } from "./lib/glass-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ONLY = process.env.D2_ONLY ? new RegExp(process.env.D2_ONLY) : null;
const JOBS = Math.max(1, Math.min(4, Number(process.env.D2_JOBS) || 3));
const SHEET = fs.readFileSync(path.join(ROOT, "assets/css/flows-d2.css"), "utf8");
const { DESIGN_PAGES, designShell, designPageOf } = PAGES;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const ARGS = { username: "anilkaya", owner: true, research: true, scenes: true, net: true, design: true };
const WORLD = { strategy: { mount: "/flows/strategy/?t=" + STRATEGY_TICKER, api: strategyWorld(NOW) }, desk: { mount: "/flows/desk/" + DESK_QUERY, api: deskWorld() }, book: await exampleWorld() };
const REFUSED = "Those credentials were not recognised.";
const RETIRED = Object.freeze(["unusual"]);
const ALL = [
  ...SPECS.filter((s) => !RETIRED.includes(s.id)).map((s) => ({ ...s, ...(WORLD[s.id] || {}) })),
  { id: "notfound", html: () => PAGES.notFoundPage(), url: "/flows/zzz/" },
  { id: "refused", html: () => PAGES.loginPage({ error: REFUSED }), url: "/flows/login" },
];
const render = (spec) => (spec.html ? spec.html() : String(PAGES[spec.fn]({ ...ARGS, ...(spec.args || {}) })));
const OWN = "flows-(?:d2|g2|glass|field|lux(?:-[a-z]+)*|door|bar(?:-ask|-views)?)";
const LINK = new RegExp(`(?:<link rel="stylesheet" href="/assets/css/${OWN}\\.css\\?v=\\d+">\\n)+(?=</head>)`);
const WAIT = '<link rel="expect" href="#flowsMain" blocking="render">\n';
const MOVE = "<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>\n";
const GROUND = /\n<canvas class="fx-ground" id="fxGround" aria-hidden="true" data-src="\/assets\/js\/flows-glass\.js\?v=\d+"><\/canvas>/;
const DOOR = /\n<canvas class="fx-door" aria-hidden="true"[^>]*><\/canvas>/;
const FOOT = /<footer class="fx-door-f">[\s\S]*?<\/footer>\n/;
const PIN = /<button type="button" class="fx-pin" id="fxPin"[\s\S]*?<\/button>/;
const LEAD = /\s*<div class="fx-bar-lead hm-head" id="hmHead">[\s\S]*?<\/div>/;
const SKY = [/\n<i class="fx-sky" id="fxSky"[^>]*><\/i>/, /<button type="button" class="fx-sky-b" id="fxSkyB"[\s\S]*?<\/button>\s*/, /\s*<div class="lx-line" id="fxSkyL"[\s\S]*?<\/div>/, /<i hidden data-defer="sky" data-src="[^"]+"><\/i>\n/];
const PIECES = [/\n<script src="\/assets\/js\/flows-lux(?:-(?:table|home|name|macro))?\.js\?v=\d+" defer><\/script>/g, /<script src="\/assets\/js\/flows-(?:glass|door)\.js\?v=\d+" defer><\/script>\n/g, /<i hidden data-defer="(?:sheets|wall)" data-src="[^"]+" data-css="[^"]+"><\/i>\s*/g];
const BAR_CHART = /<i hidden data-defer="bar-ask" data-src="\/assets\/js\/flows-chart\.js\?v=\d+"><\/i>\n/;
const BAR_OPEN = /(<i hidden data-defer="bar" [^>]*data-open="[^"]*) design(?=[ "])/;
const undo = (html) => {
  let out = html.replace(BAR_CHART, "").replace(BAR_OPEN, "$1").replace(LINK, "").replace(MOVE, "").replace(WAIT, "").replace(' data-design="2" data-lux="1"', "").replace(GROUND, "").replace(PIN, "").replace('data-glance="on"', 'data-glance="off"');
  for (const re of [...PIECES, ...SKY]) out = out.replace(re, "");
  return PAGES.designOpen(html) ? out.replace(DOOR, "").replace(FOOT, "") : out;
};
const HOME_OWN = [/ data-reads="[^"]*"/, /<link rel="stylesheet" href="\/assets\/css\/flows-home\.css\?v=\d+">\n/, /<span class="fx-bar-t" id="fxBarT" aria-hidden="true">[^<]*<\/span>/, /<script src="\/assets\/js\/flows-(?:chart|minute-boot)\.js\?v=\d+" defer><\/script>\n?/];
const homeFrame = (html) => HOME_OWN.reduce((text, re) => text.replace(re, ""), frame(html)).trimEnd();
const sheetsOf = (html) => [...html.matchAll(/<link rel="stylesheet" href="\/assets\/css\/([a-z0-9-]+)\.css\?v=\d+">/g)].map((m) => m[1]);
const COMMON = ["flows-d2", "flows-g2", "flows-glass", "flows-lux-glass", "flows-lux"];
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
  ok(/^FLOWS_DESIGN = "2"$/m.test(wrangler) && /^FLOWS_DESIGN = "[12]"$/m.test(staging), "THE SWITCH SHIPS AS 2 IN PRODUCTION: every member and every signed-out reader gets the design, and staging states its own value");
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
      const sheets = sheetsOf(on), at = sheets.indexOf("flows-d2"), mine = sheets.slice(at), scripts = [...on.matchAll(/<script src="\/assets\/js\/(flows-[a-z0-9-]+)\.js\?v=\d+" defer><\/script>/g)].map((m) => m[1]);
      ok(on !== html && on.includes(' data-design="2" data-lux="1"') && LINK.test(on), `${spec.id}: the switch marks the body and links the design's sheets as the last in the head`);
      eq([mine.slice(0, 5), mine.slice(5).filter((name) => !(name === "flows-field" ? key === "field" : /^flows-bar/.test(name) ? key === "work" : /^flows-(?:lux-[a-z-]+|door)$/.test(name))), new Set(sheets).size], [COMMON, [], sheets.length], `${spec.id}: the design sheet, the mirror of every radius, the optics, the lamp and the design's kit follow every older sheet in that order, a page's own after them, each linked once (${mine.join(", ")})`);
      ok(GROUND.test(on) && on.split('id="fxGround"').length === 2 && scripts.filter((name) => name === "flows-glass").length === 1 && !/fxEave|fxYard/.test(on), `${spec.id}: the ground's canvas is the first child of the body and its client is asked for once; no garland and no yard`);
      eq([on.split('class="fx-door"').length - 1, scripts.filter((name) => name === "flows-door").length, mine.filter((name) => name === "flows-door").length], PAGES.designOpen(html) || spec.id === "about" ? [1, 1, 1] : [0, 0, 0], `${spec.id}: the front door's picture, its client and its sheet are on the public pages, once each, and on no other`);
      eq([on.includes(WAIT), scripts.filter((name) => name === "flows-lux").length], html.includes('id="flowsMain"') ? [true, 1] : [false, 0], `${spec.id}: a shell page paints once its main region is parsed and carries the kit once`);
      ok(on.split("@view-transition").length === 2 && on.includes(MOVE) && on.indexOf(MOVE) < on.indexOf("</head>"), `${spec.id}: the leave to carry a page change stands in the head itself, once: the browser asks for it when the body opens, before a linked sheet has arrived`);
      eq(undo(on), html.replace(BAR_CHART, ""), `${spec.id}: THE SWITCH ADDS THE BODY'S MARK, THE DESIGN'S OWN FILES, THE GROUND AND, ON A PUBLIC PAGE, ITS PICTURE, AND NOTHING ELSE`);
      eq(designShell(on, true), on, `${spec.id}: applying the switch twice changes nothing`);
    } else {
      eq(on, html, `${spec.id}: a page that is not on DESIGN_PAGES stays in the current design with the switch on`);
    }
  }
  const covered = new Set(ALL.map((s) => designPageOf(render(s))));
  eq(DESIGN_PAGES.filter((k) => !covered.has(k)), [], "every page on DESIGN_PAGES is rendered by a spec of this suite");
  eq([...new Set(DESIGN_PAGES)].length, DESIGN_PAGES.length, "DESIGN_PAGES names each page once");
  eq(designShell(PAGES.notFoundPage(), true) !== PAGES.notFoundPage(), DESIGN_PAGES.includes("doc"), "the not-found page follows the public documents");
  ok(DESIGN_PAGES.length >= 24, `${DESIGN_PAGES.length} page keys are listed: every Flows shell page, the sign-in page and the public documents, the not-found page among them`);
  eq(ALL.filter((spec) => !DESIGN_PAGES.includes(designPageOf(render(spec)))).map((s) => s.id), [], "NO FLOWS PAGE IS LEFT IN THE CURRENT DESIGN WITH THE SWITCH ON");
}

const OPEN = { FLOWS_MOVES: "on", FLOWS_ROTATION: "on", ...ON, FLOWS_LEDGER: "on", FLOWS_FLOWLAB: "on", FLOWS_POSITIONING: "on", FLOWS_MACRO: "on" };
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
const HMAP = /\n  <i hidden data-defer="hedgemap" data-src="[^"]+" data-css="[^"]+" id="ftHedgeMap"><\/i>/;
const PLAY = [
  /<button type="button" class="ft-play" data-minute aria-haspopup="dialog" aria-label="[^"]+"><svg [^>]*><path d="[^"]+" fill="currentColor"\/><\/svg><span>Play<\/span><\/button>/,
  /\n  <i hidden data-defer="minute" data-src="[^"]+" data-css="[^"]+" data-story="name" id="mnGroup"><\/i>(?:\n  <i hidden data-defer="minute" data-src="[^"]+"><\/i>){6}/,
  /<script src="\/assets\/js\/flows-minute-boot\.js\?v=\d+" defer><\/script>\n/,
];
const played = (html) => PLAY.every((re) => re.test(html)), unplayed = (html) => PLAY.reduce((left, re) => left.replace(re, ""), html);

async function routeFailures(rows) {
  const call = routes(rows);
  const fails = [];
  const saved = Date.now;
  Date.now = () => Date.parse("2026-10-27T15:00:00Z");
  try {
    for (const pathname of PATHS) {
      for (const user of [null, "member", "anilkaya"]) {
        const base = await call(pathname, user, OPEN);
        const alone = user && ALONE.find((page) => page.path === pathname);
        if (alone) {
          const drawn = await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "2" });
          for (const value of [undefined, "1", "off"]) if (!/^refused 404 /.test(await call(pathname, user, { ...OPEN, FLOWS_DESIGN: value }))) fails.push(`${pathname} as ${user}: a page the new design alone has was served with FLOWS_DESIGN=${value}`);
          if (!drawn.includes(' data-design="2" data-lux="1"') || !DESIGN_PAGES.includes(designPageOf(drawn))) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 did not serve the page the new design alone has`);
          if (!/^refused 404 /.test(await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "2", [alone.gate]: "off" }))) fails.push(`${pathname} as ${user}: ${alone.gate}=off still serves the page`);
          if ((await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "owner" })) !== (user === "anilkaya" ? drawn : base)) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=owner is not the owner's alone`);
          continue;
        }
        for (const value of ["1", "", "on", "off", "two", "20"]) {
          if (await call(pathname, user, { ...OPEN, FLOWS_DESIGN: value }) !== base) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=${JSON.stringify(value)} moved the page`);
        }
        if (/data-lux="|data-design|fxGround|fxSky|\/flows-lux(?:-table)?\.(?:js|css)/.test(base)) fails.push(`${pathname} as ${user}: with no switch the page carries a piece of the design`);
        const key = designPageOf(base);
        const listed = DESIGN_PAGES.includes(key);
        const all = await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "2" });
        const shut = Object.fromEntries(ALONE.map((page) => [page.gate, "off"]));
        const plain = await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "2", ...shut });
        if ((all !== base) !== listed) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${listed ? "left a listed page in the current design" : "changed a page that is not listed"}`);
        const bento = all.includes(" data-bento");
        if ((key === "overview" && all !== base) !== bento) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${bento ? "served the bento where Home is not" : "served Home without the bento"}`);
        if (all.includes('id="fxPal"') && BAR_OPEN.test(all) !== listed) fails.push(`${pathname} as ${user}: the finder ${listed ? "is not told that the design's own pages are open" : "is told of pages that are not"}`);
        const fin = FIN.test(all) && HMAP.test(all);
        if ((key === "ticker" && all !== base) !== played(all)) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${played(all) ? "gave a page that is no name's the name's Play" : "served a name's page without its Play"}`);
        if ((key === "ticker" && all !== base) !== fin) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 ${fin ? "declared the financials group off a name's page" : "served a name's page without its financials group"}`);
        if ((plain.match(/\/assets\/js\/flows-chart\.js/g) || []).length !== 1 && plain.includes('id="fxPal"')) fails.push(`${pathname} as ${user}: the chart file the bar draws with is not named exactly once`);
        if (bento ? homeFrame(undo(plain)) !== homeFrame(base.replace(BAR_CHART, "")) || plain.includes('id="hmAlerts"') || plain.includes('id="ccVerdict"') : (key === "ticker" ? unplayed : (x) => x)(undo(plain).replace(FIN, "").replace(HMAP, "")) !== base.replace(BAR_CHART, "")) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 changed more than the attribute, the links, the rail's pin, on Home the stage, its title and its own files and, on a name's page, the financials group, the hedging map and its Play`);
        for (const page of ALONE) {
          const { [page.gate]: _, ...others } = shut, one = await call(pathname, user, { ...OPEN, FLOWS_DESIGN: "2", ...others }), bare = (page.lends || []).includes(pathname) ? withoutLent(one) : one;
          const named = pathname === "/flows/about/" || (user !== null && (pathname === "/flows/atlas/" || (page.led || []).includes(pathname)));
          if (plain.includes(page.path)) fails.push(`${pathname} as ${user}: ${page.name} is named with its own switch off`);
          if ((bare !== one) !== (user !== null && (page.lends || []).includes(pathname)) || (named ? withRow(plain, page) === one || !one.includes(page.name) : withRow(plain, page) !== bare)) fails.push(`${pathname} as ${user}: ${page.gate} did not add the row of ${page.name} in the rail and its place among all pages, and nothing else`);
          if (listed && countRow(one, page) !== (one.includes('id="fxSide"') ? 1 : 0)) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 names ${page.name} ${countRow(one, page)} times in the rail`);
        }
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
  eq(await routeFailures(flowsPageRows), [], "THROUGH THE ROUTE TABLE, FOR EVERY PAGE AND CALLER: 1, an empty value, on, off and a misspelling are byte for byte the page with no switch; 2 changes exactly the listed pages by one attribute and the design links, the pin in the rail's head, the rows of the pages the new design alone has, on Home the stage, its title and its own files and, on a name's page, the declaration of its financials group, its hedging map and its Play; owner reaches a signed-in owner alone, and never the public pages, which read no session");
  const wrongRoute = [
    ["the shipped value 1 turns the design on", [['return mode === "2" || (mode === "owner" && owner === true);', 'return mode === "1" || mode === "2" || (mode === "owner" && owner === true);']]],
    ["owner opens the design to members", [['return mode === "2" || (mode === "owner" && owner === true);', 'return mode === "2" || mode === "owner";']]],
    ["an unset switch is read as owner, like the page gates", [['const mode = String((env && env.FLOWS_DESIGN) || "").trim().toLowerCase();', 'const mode = String((env && env.FLOWS_DESIGN) || "owner").trim().toLowerCase();']]],
    ["the sign-in page ignores the switch", [["handler: ({ env }) => html(dressed(FLOWS_PAGES.loginPage(), env, false)),", "handler: () => html(FLOWS_PAGES.loginPage()),"]]],
    ["Home keeps the current stage under the switch", [["net: homeNet(env, owner), design: designOn(env, owner), read:", "net: homeNet(env, owner), design: false, read:"]]],
    ["a name's page served without its financials group under the switch", [["research: researchOn(env, owner), design: designOn(env, owner), bars:", "research: researchOn(env, owner), design: false, bars:"]]],
    ["the rail's pin is never served", [["railShell(dressed(sideShell(owner ? ownerNav(barred) : barred, cookie), env, owner), cookie)", "dressed(sideShell(owner ? ownerNav(barred) : barred, cookie), env, owner)"]]],
    ["the rail names a page the current design does not have", [["const drawn = designOn(env, owner); return Object.fromEntries(", "const drawn = true; return Object.fromEntries("]]],
    ["a page the new design alone has is served in the current design", [["if (session && page.drawn && !designOn(env, isOwner(env, session.username))) throw HttpError.of(\"not_found\");", ""]]],
    ["the sky is served with the switch off", [["skyShell(railShell(", "((page) => page.replace('<button type=\"button\" class=\"ui-fresh\" id=\"fxFresh\"', '<i class=\"fx-sky\" id=\"fxSky\"></i><button type=\"button\" class=\"ui-fresh\" id=\"fxFresh\"'))(railShell("]]],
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

  const MIXED_LISTS = 13;
  const subjects = (css) => [...new Set(parseRules(css, "flows-d2.css", false).flatMap((r) => r.selectors))];
  const lists = (css) => subjects(css).filter((sel) => spreadIs(sel).length > 1).sort();
  const mixed = (css) => subjects(css).filter((sel) => spreadIs(sel).length === 1 && spreadIs(sel, false).length > 1);
  eq(lists(SHEET), [], "NO RULE'S SUBJECT IS A LIST OF CLASSES OF ONE WEIGHT: an engine files a rule under the class of its subject, a list of several has none, and the rule is then tried on every element of the page");
  ok(mixed(SHEET).length <= MIXED_LISTS, `and the lists whose members weigh differently, which cannot be written apart without changing which rule wins, are no more than the ${MIXED_LISTS} counted on 2026-12-05 (${mixed(SHEET).length})`);
  ok(lists(SHEET + '\n.flows-body[data-design="2"] :is(.zz-a, .zz-b) { margin: 0; }\n').length > 0, "PLANTED WRONG BUILD FAILS: a new rule whose subject is a list");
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
  await mount(page, html, spec.mount || spec.url, patch, spec.api || null, spec.now);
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
  const rolls = decked(spec.id, width, PHONE_LIST[spec.id] ? m.rolls.filter((r) => !r.includes(PHONE_LIST[spec.id] + " ")) : m.rolls);
  if (width < PHONE && rolls.length) bad.push(`a scroll inside the phone's one column: ${rolls.slice(0, 3).join(" | ")}`);
  if (m.clipped.length) bad.push(`clipped: ${m.clipped.slice(0, 3).join(" | ")}`);
  if (m.small.length) bad.push(`targets under 24px: ${m.small.slice(0, 4).join(" | ")}`);
  if (errors.length) bad.push(`page error: ${errors[0]}`);
  return bad;
}

const UNCLIPPED = (await buildGlass()).report.unclipped;
const FORCE = (tier) => ({ tier, owner1: G2W.TIER1_OWNER, owner2: G2W.TIER2_OWNER, flip: G2W.TIER2_FLIP, drop: G2W.TIER2_DROP });

const told = new Map();
const missed = [];
const tellAll = (faults, at) => { for (const fault of faults) { if (!told.has(fault)) told.set(fault, new Set()); told.get(fault).add(at); } };

async function curves(page) {
  const bad = [];
  let rounded = 0;
  for (const tier of [1, 2]) {
    await page.evaluate(G2W.forceTier, FORCE(tier));
    const got = await page.evaluate(G2W.collect, { owner: tier === 1 ? G2W.TIER1_OWNER : G2W.TIER2_OWNER, exempt: UNCLIPPED, boxes: G2W.DESIGN_TEXT });
    if (!got.linked) bad.push(`tier ${tier}: the generated sheet is not on the page`);
    rounded += got.rounded;
    for (const rec of got.records) for (const fault of G2W.judge(rec, tier)) bad.push(`tier ${tier}: ${fault}`);
    if (tier === 2) for (const rec of got.records) if (/^shape\(/.test(rec.clip)) soft.paths.set(rec.name, (soft.paths.get(rec.name) || 0) + rec.n);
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
    if (g2) { const c = await curves(page), g = await glass(page); rounded += c.rounded; tellAll([...c.bad, ...g], `${spec.id}@${width}`); if (c.bad.length) faults.push(`curves: ${c.bad.slice(0, 3).join(" | ")}`); if (g.length) faults.push(`glass: ${g.slice(0, 3).join(" | ")}`); }
    if (faults.length) bad.push(`tab "${names[i]}": ${faults.join(" ;; ")}`);
  }
  return { bad, seen: Math.max(0, names.length - 1), rounded };
}

const CHROME = '.topbar, .fx-tabs, .fx-side, .ft-glance[data-glance="on"] .ft-name';

async function judge(page, spec, width, errors, { contrast = true, focus = true, tabs = false, g2 = false } = {}) {
  const m = await settled(page);
  const bad = layoutFaults(m, spec, width, errors);
  if (!(await page.waitForFunction(() => document.body.dataset.ground === "on", null, { timeout: 8000 }).then(() => true, () => false))) bad.push("the ground's canvas never came on, so the page stands on its first paint");
  let rounded = 0;
  if (g2) { const c = await curves(page), g = await glass(page); rounded += c.rounded; tellAll([...c.bad, ...g], `${spec.id}@${width}`); if (c.bad.length) bad.push(`curves: ${c.bad.slice(0, 4).join(" | ")}`); if (g.length) bad.push(`glass: ${g.slice(0, 4).join(" | ")}`); }
  if (contrast) {
    const rolls = scrollsAt(spec.id, width);
    const lo = low(await measureText(page, { scrollSteps: 0, within: rolls ? CHROME : null }));
    if (rolls) {
      const chrome = await page.addStyleTag({ content: `:is(${CHROME}) { visibility: hidden !important; }` });
      lo.push(...low(await measureText(page, { scrollSteps: Math.min(12, Math.ceil(m.sh / m.ih)) })));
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
      tellAll(rings.faults.map((fault) => "ring: " + fault), `${spec.id}@${width}`);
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

const browser = await launch();
const started = Date.now();
const failures = [];
const soft = { cut: 0, under44: 0, marks: 0, tabs: 0, rounded: 0, rings: 0, ringsClipped: 0, pinned: 0, paths: new Map() };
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
  console.log(`    swept ${swept}; ${soft.rounded} rounded boxes, ${soft.pinned} beside the pinned rail; rings: ${soft.rings} read, ${soft.ringsClipped} clipped; glass: ${glassSeen.rimmed} rims and ${glassSeen.lensed} lenses read; cut to a path: ${[...soft.paths].map(([name, n]) => name + " " + n).join(", ") || "nothing"}`);
  if (failures.length) {
    for (const line of failures) console.log("  " + line.slice(0, 900));
    for (const [fault, at] of [...told].sort((a, b) => b[1].size - a[1].size)) console.log(`  ${at.size} at ${[...at].slice(0, 4).join(", ")}: ${fault}`);
  }
  eq(failures, [], "WITH THE SWITCH ON, EVERY FLOWS PAGE AT 1440x820, 1024x768 AND 390x844: the body is marked, one h1, no horizontal scroll, no page scroll on a one-screen page, no text cut by a clipping ancestor, every target at least 24px or reachable over 24px, no page error, text at 4.5:1 over its own pixels, and a visible focus ring on every sampled control; then every further tab of the page's first tab list is pressed and held to the same layout checks. AT 1440x820 AND 390x844, IN EVERY ONE OF THOSE STATES, EVERY VISIBLE ELEMENT WITH A RADIUS CARRIES THE REGISTERED CURVE: natively its role's superellipse on a corner box of 1.3 radii, and, with corner-shape dropped by an injected rule, the generated path of the same curve for its size, control point for control point; a full circle stays a circle; nothing the design left square is rounded; and no clipped element keeps a part outside its box");
  if (!ONLY) ok(swept >= ALL.length * VIEWPORTS.length, `every page was swept at every viewport (${swept})`);
  if (!ONLY) ok(soft.rounded > 9500, `the curve check read ${soft.rounded} rounded elements across both tiers, the rail at rest and so not among them; the new pages draw about 10,500, where the old ones drew a box round every chip`);
  if (!ONLY) ok(soft.paths.size > 0 && [...soft.paths.keys()].every((name) => /\.(?:nn-calc|ui-logo)\b/.test(name)), `IN THE PATH TIER THE BOXES STILL CUT TO A PATH ARE THE NEURON'S TILE AND A NAME'S MARK, whose radii are a share of their own size: every other corner is the design's own arc or an older one under the floor (${[...soft.paths.keys()].join(", ") || "none was cut"})`);
  if (!ONLY) ok(soft.pinned > 40, `and with the rail pinned on a board its rounded boxes were read in both tiers too (${soft.pinned} on that page)`);
  if (!ONLY) ok(glassSeen.rimmed > 640 && glassSeen.lensed > 100, `IN EVERY ONE OF THOSE STATES EVERY GLASS SURFACE WAS READ: ${glassSeen.rimmed} rims, where the new pages lay about 700 because a pane no longer stands inside a pane, each the registered one for its material and radius and none on a box smaller than two of its tiles, ${glassSeen.lensed} lenses, each a registered one for its radius, and no pane, knob, chrome or float of a registered radius left without its rim`);
  if (!ONLY) ok(soft.rings > 1200 && soft.ringsClipped === 0, `IN THE PATH TIER ${soft.rings} FOCUSED CONTROLS WERE READ: the new pages cut none of them to a path (${soft.ringsClipped}), and every one keeps the ring offset it has natively`);

  if (!ONLY || ONLY.test("planted")) {
    const board = SPECS.find((s) => s.id === "long");
    const market = SPECS.find((s) => s.id === "market");
    const doc = SPECS.find((s) => s.id === "about");
    const P = '.flows-body[data-design="2"]';
    const wrong = [
      ["the page is served without the switch's attribute", board, VIEWPORTS[0], (html) => html.replace(' data-design="2"', ""), /data-design/],
      ["a second h1", board, VIEWPORTS[0], (html) => html.replace("<h1 ", "<h1>Boards</h1><h1 "), /h1 elements/],
      ["a document wider than the phone", doc, VIEWPORTS[2], (html) => planted(html, `${P} .fx-doc[data-doc][id] { width: 640px; max-width: none; }`), /horizontal scroll/],
      ["a one-screen page that grows past the viewport", board, VIEWPORTS[0], (html) => planted(html, `${P}[data-flows-page="long"] .flows-main { height: auto; overflow: visible; } ${P} .ui-card.bd-list { min-height: 1400px; }`), /page scroll/],
      ["board rows shorter than their own text", board, VIEWPORTS[0], (html) => planted(html, `${P} .bd-body .lx-tb > .lx-tr { height: 9px; min-height: 0; overflow: hidden; }`), /clipped/],
      ["a stat strip taller than its pane allows", board, VIEWPORTS[2], (html) => planted(html, `${P} .bd-facts { height: 30px; overflow: hidden; } ${P} .bd-fact { min-height: 60px; align-items: flex-end; }`), /clipped/],
      ["a view switch 14px tall", board, VIEWPORTS[0], (html) => planted(html, `${P} .bd-tabs { padding: 0; } ${P}[data-lux] .bd-tabs > a { min-height: 0; height: 14px; padding: 0 4px; font-size: 9px; } ${P} .bd-tabs > a::after { content: none; }`), /targets under 24px/],
      ["muted text at a fifth of full ink", board, VIEWPORTS[0], (html) => planted(html, `${P} { --label-2: var(--label-4); --label-3: var(--label-4); }`), /contrast under 4.5:1/],
      ["a bright pane under white text", board, VIEWPORTS[0], (html) => planted(html, `${P}[data-lux] { --d2-pane: var(--label-2); --lx-pane: var(--label-2); }`), /contrast under 4.5:1/],
      ["the view switch draws no focus ring", board, VIEWPORTS[0], (html) => planted(html, `${P}[data-lux] .bd-tabs > a:focus-visible { outline: 0; box-shadow: none; }`), /no visible focus ring/],
      ["no control draws a focus ring", board, VIEWPORTS[2], (html) => planted(html, `${P} :focus-visible, ${P} .bd-find:focus-within { outline: 0 !important; box-shadow: none !important; }`), /no visible focus ring/],
      ["a line of readings shorter than its text on a Market view that is not the first", market, VIEWPORTS[0], (html) => planted(html, `${P} .mk-facts { height: 7px; }`), /^tab ".*clipped/, { contrast: false, focus: false, tabs: true }],
    ];
    for (const [title, spec, size, mutate, want, opts] of wrong) {
      const html = mutate(shelled(spec));
      ok(html !== shelled(spec), `the planted build "${title}" changes the page`);
      const handle = await open(browser, spec, size, html);
      try {
        const { bad } = await judge(handle.page, spec, size[0], handle.errors, opts);
        checks++;
        if (!bad.some((b) => want.test(b))) missed.push(`${title}: ${bad.join(" ;; ").slice(0, 300) || "nothing was reported"}`);
      } finally {
        await handle.ctx.close();
      }
    }
    eq(missed.splice(0), [], "EVERY PLANTED WRONG PAGE FAILS THE SWEEP FOR ITS OWN FAULT");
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
  const POINT = String(Number(UNIT.p.toFixed(6)));
  const OWN_PANE = [/(&\.flows-body\[data-lux="1"\] \.ui-card, [^{}]*\{ corner-shape: superellipse\(1\.6\); )border-radius: var\(--lx-r\);/, /(&\.flows-body\[data-lux="1"\] \.ui-card, [^{}]*\{ )border-radius: var\(--lx-r\); --g2-k: initial;/];
  const HOME = ALL.find((s) => s.id === "overview"), NAME = ALL.find((s) => s.id === "ticker");
  const SHOWN = [[board, ["pane", "button"]], [NAME, ["pill"]]];
  async function silhouettes(size, patch, engine = null, shown = SHOWN) {
    const out = [];
    for (const [spec, kinds] of shown) out.push(...await silhouettesOf(spec, kinds, size, patch, engine));
    return out;
  }
  async function silhouettesOf(spec, kinds, size, patch, engine) {
    const coarse = size[0] < 600 && !engine;
    const ctx = await (engine || browser).newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 4, hasTouch: coarse, isMobile: coarse, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const out = [];
    try {
      await mount(page, shelled(spec), spec.mount || spec.url, patch, spec.api || null);
      for (const tier of engine ? [2] : [1, 2]) {
        const owner = tier === 1 || engine ? G2W.TIER1_OWNER : G2W.TIER2_OWNER;
        if (!engine) await page.evaluate(G2W.forceTier, FORCE(tier));
        await page.evaluate(G2W.collect, { owner, exempt: UNCLIPPED, boxes: G2W.DESIGN_TEXT });
        for (const kind of kinds) {
          const t = await page.evaluate(G2W.pick, { kind, exempt: UNCLIPPED, owner });
          if (!t) { out.push({ tier, kind, missing: true }); continue; }
          const role = kind === "pill" ? G.G2_ROLES.pill : G.G2_ROLES.pane;
          const own = t.own && kind !== "pill", arc = own && tier === 2;
          const n = arc ? 2 : G.exponentOf(role.k);
          const rx = kind === "pill" ? Math.min(t.h / 2 * role.scale, t.w / 2) : Math.min(own ? t.r : t.r * role.scale, t.w / 2);
          const ry = kind === "pill" ? t.h / 2 : Math.min(own ? t.r : t.r * role.rise, t.h / 2);
          let worst = 0, exact = 0, used = 0, native = 0;
          for (const [flipX, flipY] of [[false, false], [true, false], [true, true], [false, true]]) {
            const pad = 2;
            const cw = Math.min(Math.ceil(rx) + 6, Math.floor(t.w / 2)) + pad, ch = Math.min(Math.ceil(ry) + 6, Math.floor(t.h / 2)) + pad;
            const x0 = flipX ? Math.ceil(t.x + t.w) + pad - cw : Math.floor(t.x) - pad, y0 = flipY ? Math.ceil(t.y + t.h) + pad - ch : Math.floor(t.y) - pad;
            const padX = flipX ? x0 + cw - (t.x + t.w) : t.x - x0, padY = flipY ? y0 + ch - (t.y + t.h) : t.y - y0;
            const png = (await page.screenshot({ clip: { x: x0, y: y0, width: cw, height: ch }, type: "png", animations: "disabled" })).toString("base64");
            const found = await page.evaluate(G2W.cornerEdge, { png, scale: 4, padX, padY, flipX, flipY });
            const a = G2W.cornerError(found, { rx, ry, n });
            const b = arc ? a : G2W.cornerError(found, { rx, ry, n, exact: true });
            if (arc) native = Math.max(native, G2W.cornerError(found, { rx: Math.min(t.r * role.scale, t.w / 2), ry: Math.min(t.r * role.rise, t.h / 2), n: G.exponentOf(role.k) }).worst);
            worst = Math.max(worst, a.worst); exact = Math.max(exact, b.worst); used += a.used;
          }
          out.push({ tier, kind, own, arc, native, name: t.name, w: t.w, h: t.h, rx, ry, worst, exact, used, clipped: t.clipped, shape: t.shape });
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
      eq(found.filter((f) => f.missing).map((f) => `${f.kind} in tier ${f.tier}`), [], `${size[0]}x${size[1]}: the board shows a pane and a button, and a name's page a pill, to measure in both tiers`);
      eq(found.filter((f) => !f.own && f.kind !== "pill").map((f) => f.name), [], `${size[0]}x${size[1]}: the pane and the button measured are the design's own`);
      for (const f of found) {
        ok(f.used >= 40, `${size[0]}x${size[1]} tier ${f.tier}, the ${f.kind} ${f.name} (${Math.round(f.w)}x${Math.round(f.h)}): ${f.used} edge points were read off its four corners at device scale 4`);
        ok(f.worst <= 0.5, `${size[0]}x${size[1]} tier ${f.tier}, the ${f.kind}: THE RENDERED SILHOUETTE LIES WITHIN 0.5 PX OF ITS ${f.arc ? "ARC" : "SUPERELLIPSE"} (${f.worst.toFixed(3)} px at the worst of ${f.used} points, corner box ${f.rx.toFixed(1)} by ${f.ry.toFixed(1)} px)`);
        if (f.arc) ok(f.native <= G2W.NARROW_LINE, `${size[0]}x${size[1]} tier 2, the ${f.kind}: and that arc lies within ${G2W.NARROW_LINE} px of the curve an engine with corner-shape draws (${f.native.toFixed(3)} px)`);
        if (f.tier === 2) {
          const onPath = !f.own && (f.kind === "pane" || (f.kind === "pill" && f.h >= 2 * G.pathFloor(G.G2_ROLES.pill)));
          eq(f.clipped, onPath, `${size[0]}x${size[1]} tier 2, the ${f.kind}: ${onPath ? "it is drawn by the generated path" : f.own ? "the design states its arc, so it is not clipped" : "it is under the floor, so it is drawn by its hugging arc and is not clipped"}`);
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
            const got = await handle.page.evaluate(G2W.collect, { owner: G2W.TIER1_OWNER, exempt: UNCLIPPED, boxes: G2W.DESIGN_TEXT });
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
        eq(bad, [], `${name} ${version}, WHICH TAKES THE PATH TIER BY ITSELF, EVERY FLOWS PAGE AT 1440x820: every corner the design states is the plain arc of 14, 8 or 6 px, every older one is clipped to the generated path of its curve, control point for control point as that engine computes it, or sits under the floor on its hugging arc within ${G2W.ARC_LINE} px of the native outline; a full circle stays a circle; no clipped element keeps a part outside its box`);
        ok(pages >= ALL.length - 1 && rounded > 1500 && clipped > 0, `${name}: ${pages} pages, ${rounded} rounded elements and ${clipped} clipped ones were read in it, the last of them the Neuron's tile`);
        const found = await silhouettes(VIEWPORTS[0], null, other);
        eq(found.filter((f) => f.missing).map((f) => f.kind), [], `${name}: the board shows a pane and a button, and a name's page a pill, to measure`);
        for (const f of found) {
          ok(f.used >= 40 && f.worst <= 0.5, `${name} ${version}, the ${f.kind} ${f.name} (${Math.round(f.w)}x${Math.round(f.h)}): THE SILHOUETTE THAT ENGINE RENDERS LIES WITHIN 0.5 PX OF ITS ${f.arc ? "ARC" : "SUPERELLIPSE"} (${f.worst.toFixed(3)} px at the worst of ${f.used} points read at device scale 4)`);
          if (f.kind === "pane") ok(f.own && !f.clipped && f.native <= G2W.NARROW_LINE, `${name}: the pane is drawn by the design's own arc, unclipped, within ${G2W.NARROW_LINE} px of the curve an engine with corner-shape draws (${f.native.toFixed(3)} px)`);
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
    ok(PATHS_AT > 0 && OWN_PANE[0].test(CURVES.slice(0, PATHS_AT)) && OWN_PANE[1].test(CURVES.slice(PATHS_AT)), "the generated sheet restates the design's pane in both tiers where the planted builds change it");
    const wrongCurve = [
      ["border-radius alone: an arc is drawn in the corner box", native((t) => swap(t, "corner-shape: superellipse(1.6)", "corner-shape: round")), null, /tier 1: .*NOT THE REGISTERED SUPERELLIPSE/],
      ["a wrong exponent: the squircle superellipse(2) for every corner", native((t) => swap(t, "corner-shape: superellipse(1.6);", "corner-shape: superellipse(2.0);")), null, /tier 1: .*NOT THE REGISTERED SUPERELLIPSE/],
      ["a control point of the tier 2 path moved by 3 per cent, on the one tile that is still cut to a path", paths((t) => swap(t, `* ${POINT})`, `* ${n4(UNIT.p * 1.03)})`)), null, /tier 2: .*NOT THE REGISTERED ONE/, HOME],
      ["the design's pane cut to the older pane's path", paths((t) => edit(t, OWN_PANE[1], "$1border-radius: var(--lx-r); --g2-k: var(--g2-s2860);")), null, /tier 2: .*CLIPPED TO AN OLDER PATH/],
      ["a pill cap two thirds of the height", paths((t) => edit(t, /border-radius: (\d*\.?\d+)px \/ (\d*\.?\d+)px; --g2-k: initial;/g, (m, x, y) => `border-radius: ${x}px / ${n4(Number(y) * 2 / 3)}px; --g2-k: initial;`)), null, /tier 2: .*for a pill of this height/, NAME],
      ["the radius scale left out", native((t) => edit(t, /corner-shape: superellipse\(1\.6\); border-radius: (\d*\.?\d+)px;/g, (m, v) => `corner-shape: superellipse(1.6); border-radius: ${n4(Number(v) / SCALE)}px;`)), null, /tier 1: .*REGISTERED 1\.3 TIMES/],
      ["a mirror that rounds what the design left square: 6px for the board's flat header row", both((t) => t + `${P} .bd-body .lx-tr.lx-th { border-radius: 6px !important; }\n`), null, /ROUNDED A CORNER THE DESIGN LEFT SQUARE/],
      ["the avatar's circle given the corner role", native((t) => edit(t, /(\.fx-avatar) \{ corner-shape: round; border-radius: ([^;]+); \}/, (m, sel, v) => `${sel} { corner-shape: superellipse(1.6); border-radius: calc(${v} * ${SCALE}); }`)), null, /A FULL CIRCLE THE SHEET TURNED INTO A SUPERELLIPSE/, board, null, true],
      ["a hit area clipped away: the segmented buttons clipped although their pseudo-element reaches outside", both((t) => t + `${P} .ui-seg-i { clip-path: shape(from 0 0, hline to 100%, vline to 100%, hline to 0, close) !important; }\n`), null, /tier 2: button\.ui-seg-i[^:]*: ::after reaches/, HOME],
      ["the design's own corner box multiplied again", native((t) => edit(t, OWN_PANE[0], "$1border-radius: calc(var(--lx-r) * 1.3);")), null, /tier 1: .*CORNER IS 23\.66px WHERE THE DESIGN STATES 18\.2px/],
      ["the corner box of the curve on a plain arc, where the design states the arc", paths((t) => edit(t, OWN_PANE[1], "$1border-radius: 18.2px; --g2-k: initial;")), null, /tier 2: .*CORNER IS 18\.2px WHERE THE DESIGN STATES 14px/],
      ["a rim arc that is the design radius, not the hugging arc", paths((t) => edit(t, /border-radius: (\d*\.?\d+)px; --g2-k: initial; --g2-f: initial;/g, (m, v) => `border-radius: ${n4(Number(v) / (SCALE * UNIT.hug))}px; --g2-k: initial; --g2-f: initial;`)), null, /tier 2: .*the hugging arc is/],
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
        checks++;
        if (!c.bad.some((b) => want.test(b))) missed.push(`${title}: ${c.bad.slice(0, 2).join(" ;; ").slice(0, 300) || "nothing was reported"}`);
      } finally {
        await handle.ctx.close();
      }
    }
    const SCOPE = '  @scope (.flows-body[data-design="2"]) to (svg > *) {';
    for (const [title, patch, want, size] of [
      ["the ring fallback dropped: a control that is not clipped loses the offset its own rule gave it", paths((t) => swap(t, "outline-offset: var(--g2-f, var(--g2-o)) !important;", "outline-offset: var(--g2-f) !important;")), /NOT CLIPPED AND ITS FOCUS RING MOVED/, VIEWPORTS[0]],
      ["a control cut to a path with its ring left outside the cut", paths((t) => swap(t, SCOPE, `  ${P} .bd-tabs > a { clip-path: shape(from 0 0, hline to 100%, vline to 100%, hline to 0, close) !important; }\n${SCOPE}`)), /CLIPPED TO THE PATH AND ITS FOCUS RING SITS OUTSIDE IT/, VIEWPORTS[0]],
    ]) {
      const handle = await open(browser, board, size, PAGES.railShell(shelled(board), "fn_rail=pin"), patch);
      try {
        await handle.page.keyboard.press("Tab");
        const rings = await ringsOf(handle.page);
        checks++;
        if (!rings.faults.some((f) => want.test(f))) missed.push(`${title}: ${rings.faults.slice(0, 2).join(" ;; ").slice(0, 300) || "nothing was reported"}`);
      } finally {
        await handle.ctx.close();
      }
    }
    for (const [title, patch, floor] of [
      ["the silhouette of an arc in the scaled corner box", native((t) => swap(t, "corner-shape: superellipse(1.6)", "corner-shape: round")), 1],
      ["the silhouette of the squircle superellipse(2)", native((t) => swap(t, "corner-shape: superellipse(1.6);", "corner-shape: superellipse(2.0);")), 0.5],
    ]) {
      const pane = (await silhouettes(VIEWPORTS[0], patch, null, [[board, ["pane"]]])).find((f) => f.tier === 1 && f.kind === "pane");
      checks++;
      if (!(pane && pane.worst > floor)) missed.push(`${title}: ${pane ? pane.worst.toFixed(2) : "?"} px from the registered curve at the pane`);
    }
    eq(missed.splice(0), [], "EVERY PLANTED WRONG CURVE, RING AND SILHOUETTE FAILS FOR ITS OWN FAULT");
  }
} finally {
  await browser.close();
  dropEmit();
}

console.log(`✓ flows-design2-render: ${checks} assertions — the switch's values for a member and an owner, the shipped value, what the shell adds to every page and nothing else, every page through the route table byte for byte with the switch off or misspelt, the Worker's own 404 and refused sign-in under each value, the design sheet's prefix, colour and comment scan, ${swept} page and viewport pairs swept for scroll, clipping, targets, contrast and focus and ${soft.tabs} further tab states for layout, ${soft.rounded} rounded boxes held to their role in the native tier and in the path tier at 1440 and 390 px, ${soft.rings} focused controls read in the path tier (${soft.ringsClipped} of them clipped, each with its ring inside the clip), ${glassSeen.rimmed} computed rims and ${glassSeen.lensed} lenses read on the surfaces that own them, a pane, a button and a pill measured against the superellipse at device scale 4 in both tiers${engineLine.length ? `, the path tier judged natively in ${engineLine.join(" and ")}` : ""} (${Math.round((Date.now() - started) / 1000)} s; soft counts: ${soft.cut} truncated labels with no title, ${soft.under44} phone targets under 44px, ${soft.marks} chart marks under 24px), and the planted wrong builds that each fail; dialogs, sheets and popovers are held by flows-shell-render`);
