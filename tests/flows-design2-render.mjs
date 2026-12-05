import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { createRouter } from "../server/router.js";
import { flowsPageRows, designOn, FLOWS_PAGE_SLUGS, FLOWS_PUBLIC_SLUGS } from "../server/routes/flows-pages.js";
import { OPS_SWITCHES } from "../server/ops.js";
import { launch } from "./lib/browser.mjs";
import { SPECS, mount, dropEmit } from "./lib/page-world.mjs";
import { audit, focusAudit, pressTab, scrollsAt, sheetProblems, tabNames, TABLISTS, VIEWPORTS } from "./lib/design2-audit.mjs";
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

const ARGS = { username: "anilkaya", owner: true, research: true, scenes: true, net: true };
const render = (spec) => String(PAGES[spec.fn]({ ...ARGS, ...(spec.args || {}) }));
const LINK = /<link rel="stylesheet" href="\/assets\/css\/flows-d2\.css\?v=\d+">\n/;
const undo = (html) => html.replace(LINK, "").replace(' data-design="2"', "");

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
  for (const spec of SPECS) {
    const html = render(spec);
    eq(designShell(html, false), html, `${spec.id}: with the switch off designShell returns the page untouched`);
    eq(designShell(html, "2"), html, `${spec.id}: anything but true is off`);
    const on = designShell(html, true);
    const key = designPageOf(html);
    if (DESIGN_PAGES.includes(key)) {
      ok(on !== html && on.includes(' data-design="2"') && LINK.test(on), `${spec.id}: the switch marks the body and links the sheet`);
      eq(undo(on), html, `${spec.id}: THE SWITCH ADDS ONE ATTRIBUTE AND ONE LINK AND NOTHING ELSE`);
      eq(on.split("flows-d2.css").length, 2, `${spec.id}: the sheet is linked once`);
      ok(on.indexOf("flows-d2.css") > on.lastIndexOf('<link rel="stylesheet"', on.indexOf("flows-d2.css") - 1) - 1 && on.indexOf("flows-d2.css") < on.indexOf("</head>"), `${spec.id}: the sheet is the last one in the head, so it wins equal specificity`);
      eq(designShell(on, true), on, `${spec.id}: applying the switch twice changes nothing`);
    } else {
      eq(on, html, `${spec.id}: a page that is not on DESIGN_PAGES stays in the current design with the switch on`);
    }
  }
  const covered = new Set(SPECS.map((s) => designPageOf(render(s))));
  eq(DESIGN_PAGES.filter((k) => !covered.has(k)), [], "every page on DESIGN_PAGES is rendered by a spec of this suite");
  eq([...new Set(DESIGN_PAGES)].length, DESIGN_PAGES.length, "DESIGN_PAGES names each page once");
  eq(designShell(PAGES.notFoundPage(), true) !== PAGES.notFoundPage(), DESIGN_PAGES.includes("doc"), "the not-found page follows the public documents");
}

const OPEN = { FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_2: "on", FLOWS_LEDGER: "on", FLOWS_FLOWLAB: "on", FLOWS_POSITIONING: "on", FLOWS_MACRO: "on", FF_MODE: "shadow", FF_ROUTE_FIRE: "on", FF_ROUTE_INBOX: "on", FF_ROUTE_WIRES: "on" };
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
        if (undo(all) !== base) fails.push(`${pathname} as ${user}: FLOWS_DESIGN=2 changed more than the attribute and the link`);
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
  eq(await routeFailures(flowsPageRows), [], "THROUGH THE ROUTE TABLE, FOR EVERY PAGE AND CALLER: 1, an empty value, on, off and a misspelling are byte for byte the page with no switch; 2 changes exactly the listed pages by one attribute and one link; owner reaches a signed-in owner alone, and never the public pages, which read no session");
  const wrongRoute = [
    ["the shipped value 1 turns the design on", [['return mode === "2" || (mode === "owner" && owner === true);', 'return mode === "1" || mode === "2" || (mode === "owner" && owner === true);']]],
    ["owner opens the design to members", [['return mode === "2" || (mode === "owner" && owner === true);', 'return mode === "2" || mode === "owner";']]],
    ["an unset switch is read as owner, like the page gates", [['const mode = String((env && env.FLOWS_DESIGN) || "").trim().toLowerCase();', 'const mode = String((env && env.FLOWS_DESIGN) || "owner").trim().toLowerCase();']]],
    ["the sign-in page ignores the switch", [["handler: ({ env }) => html(designShell(FLOWS_PAGES.loginPage(), designOn(env, false))),", "handler: () => html(FLOWS_PAGES.loginPage()),"]]],
    ["a signed-out visitor gets the new sign-in page under owner", [["if (!session) return html(designShell(FLOWS_PAGES.loginPage(), designOn(env, false)));", "if (!session) return html(designShell(FLOWS_PAGES.loginPage(), designOn(env, true)));"]]],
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
}

const shelled = (spec) => designShell(render(spec), true);
const planted = (html, css) => html.replace(LINK, (m) => m + "<style>" + css + "</style>\n");

async function open(browser, spec, [width, height], html) {
  const coarse = width < 600;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: coarse, isMobile: coarse, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await mount(page, html, spec.url);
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

async function sweepTabs(page, spec, width, errors) {
  const names = await page.evaluate(tabNames, TABLISTS[spec.id] || "");
  const bad = [];
  for (let i = 1; i < names.length; i++) {
    if (!(await page.evaluate(pressTab, i))) continue;
    await page.waitForTimeout(500);
    const faults = layoutFaults(await settled(page), spec, width, errors);
    if (faults.length) bad.push(`tab "${names[i]}": ${faults.join(" ;; ")}`);
  }
  return { bad, seen: Math.max(0, names.length - 1) };
}

async function judge(page, spec, width, errors, { contrast = true, focus = true, tabs = false } = {}) {
  const m = await settled(page);
  const bad = layoutFaults(m, spec, width, errors);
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
  }
  let seen = 0;
  if (tabs) {
    const swept = await sweepTabs(page, spec, width, errors);
    bad.push(...swept.bad);
    seen = swept.seen;
  }
  return { bad, m, seen };
}

const browser = await launch();
const started = Date.now();
const failures = [];
const soft = { cut: 0, under44: 0, marks: 0, tabs: 0 };
let swept = 0;
try {
  const jobs = [];
  for (const spec of SPECS) {
    const html = render(spec);
    if (!DESIGN_PAGES.includes(designPageOf(html))) continue;
    for (const size of VIEWPORTS) if (!ONLY || ONLY.test(`${spec.id}@${size[0]}`)) jobs.push({ spec, size });
  }
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { spec, size } = job;
      const key = `${spec.id}@${size[0]}x${size[1]}`;
      let handle = null;
      try {
        handle = await open(browser, spec, size, shelled(spec));
        const { bad, m, seen } = await judge(handle.page, spec, size[0], handle.errors, { tabs: true });
        soft.cut += m.cut.length; soft.under44 += size[0] < 600 ? m.under44 : 0; soft.marks += m.marks; soft.tabs += seen;
        swept++;
        if (bad.length) failures.push(`${key}: ${bad.join(" ;; ")}`);
      } catch (error) {
        failures.push(`${key}: ${String(error && error.message || error).slice(0, 300)}`);
      } finally {
        if (handle) await handle.ctx.close();
      }
    }
  };
  await Promise.all(Array.from({ length: JOBS }, worker));
  eq(failures, [], "WITH THE SWITCH ON, EVERY LISTED PAGE AT 1440x820, 1024x768 AND 390x844: the body is marked, one h1, no horizontal scroll, no page scroll on a one-screen page, no text cut by a clipping ancestor, every target at least 24px or reachable over 24px, no page error, text at 4.5:1 over its own pixels, and a visible focus ring on every sampled control; then every further tab of the page's first tab list is pressed and held to the same layout checks");
  if (!ONLY) ok(swept >= DESIGN_PAGES.length * VIEWPORTS.length, `every listed page was swept at every viewport (${swept})`);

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
} finally {
  await browser.close();
  dropEmit();
}

console.log(`✓ flows-design2-render: ${checks} assertions — the switch's values for a member and an owner, the shipped value, the shell adding one attribute and one link to the listed pages and nothing to the rest, every page through the route table byte for byte with the switch off or misspelt, the sheet's prefix, colour and comment scan, ${swept} page and viewport pairs swept for scroll, clipping, targets, contrast and focus and ${soft.tabs} further tab states for layout (${Math.round((Date.now() - started) / 1000)} s; soft counts: ${soft.cut} truncated labels with no title, ${soft.under44} phone targets under 44px, ${soft.marks} chart marks under 24px), and the planted wrong builds that each fail`);
