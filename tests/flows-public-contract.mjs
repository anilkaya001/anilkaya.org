import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { FLOWS_NAV } from "../shared/flows-pages.js";
import { workerSource } from "./lib/source-scan.mjs";
import { ALONE, ON } from "./lib/alone-pages.mjs";
import { shellBar } from "./lib/site-shell.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

const worker = (await import("../worker.js")).default;
const ASSETS = { fetch: async () => new Response("asset", { status: 200 }) };
const ctx = { waitUntil() {} };
const call = (route, init = {}, env = {}) =>
  worker.fetch(new Request("https://anilkaya.org" + route, init), { ASSETS, ...env }, ctx);

const readRepo = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

for (const [route, name] of [["/flows/about/", "about"]]) {
  const res = await call(route);
  eq(res.status, 200, `${name} answers a signed-out reader with the page, not the sign-in form`);
  const html = await res.text();
  ok((res.headers.get("Content-Type") || "").startsWith("text/html"), `${name} is HTML`);
  eq(res.headers.get("Cache-Control"), "no-store", `${name} goes through the finaliser: /flows/ responses are no-store`);
  eq(res.headers.get("X-Frame-Options"), "DENY", `${name} carries the security headers`);
  ok(/default-src/.test(res.headers.get("Content-Security-Policy") || ""), `${name} carries the HTML CSP`);
  ok(!res.headers.has("Set-Cookie"), `${name} sets no cookie`);
  ok(/<meta name="robots" content="noindex, nofollow">/.test(html), `${name} is noindexed like every Flows page`);
  eq((html.match(/<h1[\s>]/g) || []).length, 1, `${name} has exactly one h1`);
  ok(!/Sign in<\/h1>|name="password"/.test(html), `${name} is not the sign-in form`);
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1].split("?")[0]);
  eq(scripts.join(","), "/assets/js/site.js", `${name} ships the site's own small script and nothing else`);
  ok(!/<script(?![^>]*src=)/.test(html), `${name} has no inline script`);
  ok(!/innerHTML|data-info|fetch\(/.test(html), `${name} makes no request and opens no popover`);
  const sheets = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1].split("?")[0]);
  eq(sheets.join(","), "/assets/css/base.css,/assets/css/flows.css,/assets/css/flows-public.css", `${name} links the shared sheets and its own`);
  for (const href of [...html.matchAll(/(?:href|src)="(\/[^"#]*)/g)].map((m) => m[1].split("?")[0])) {
    if (href.startsWith("/assets/")) ok(fs.existsSync(path.join(ROOT, href)), `${name} links ${href} and it exists`);
  }
  const head = await call(route, { method: "HEAD" });
  eq(head.status, 200, `${name} answers HEAD`);
  const post = await call(route, { method: "POST" });
  eq(post.status, 405, `${name} refuses POST`);
  const bare = await call(route.replace(/\/$/, ""), { redirect: "manual" });
  eq(bare.status, 308, `${name} without the slash redirects permanently`);
  eq(bare.headers.get("Location"), "https://anilkaya.org" + route, `${name} redirect lands on the canonical path`);
  const off = await call(route, {}, { FLOWS_FRONT_DOOR: "off" });
  eq(off.status, 404, `${name} is a 404 when FLOWS_FRONT_DOOR is off`);
  const odd = await call(route, {}, { FLOWS_FRONT_DOOR: "maybe" });
  eq(odd.status, 200, `${name} treats any value but off as on`);
}

{
  const html = await (await call("/flows/about/")).text();
  for (const needle of ["Not investment advice", "withheld", "assigned credential"]) {
    ok(html.includes(needle), `the about page says: ${needle}`);
  }
  ok(!/\b(returns?|outperform|beat the market|guarantee|profit)\b/i.test(html),
     "and makes no performance claim");
  const links = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
  for (const href of ["/flows/login/", "/"]) ok(links.includes(href), `the about page links ${href}`);
  ok(!links.includes("/flows/glossary/") && !/Glossary/.test(html), "and no longer names a glossary");
  const firstIn = (h) => { const i = h.indexOf('href="/flows/login/"'); return i > 0 && i < h.indexOf('id="aFilm"'); };
  const loginLinks = (h) => h.split('href="/flows/login/"').length - 1;
  ok(firstIn(html) && loginLinks(html) === 2, "the about page shows the way in before the video, and again at the foot");
  const noHead = html.replace('<p class="fx-doc-actions"><a class="flows-submit" href="/flows/login/">Sign in</a></p>\n    ', "");
  ok(noHead !== html && !(firstIn(noHead) && loginLinks(noHead) === 2), "PLANTED WRONG BUILD caught: the header sign-in link removed");
  ok(!/<strong>(?:Unusual|All pages|Flows 2)\.?<\/strong>/.test(html), "nor the Unusual page, nor a second way to list the same pages");
  const prose = html.slice(html.indexOf('id="aFilm"'), html.indexOf('id="fxRelease"')).replace(/<h2[\s\S]*?<\/h2>/g, " ").replace(/<\/(?:li|p|figcaption)>/g, "\u0000").replace(/<[^>]*>/g, " ").replace(/&[^;]+;/g, "\u0027");
  const long = (text) => text.split("\u0000").flatMap((p) => p.trim().split(/(?<=[.!?])\s+/)).filter((s) => s.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length > 14);
  eq(long(prose).join(" | "), "", "no sentence of About is longer than fourteen words");
  ok(long(prose + "\u0000One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.").length === 1, "PLANTED WRONG BUILD caught: a sentence of fifteen words");
}

{
  const html = await (await call("/flows/about/")).text();
  const css = readRepo("assets/css/flows-public.css");
  const leads = (h) => { const d = h.indexOf('class="fx-doc-lede"'), r = h.indexOf('id="fxRelease"'); return d > 0 && r > 0 && d < r; };
  const looks = (c) => /\.fx-doc \.fx-doc-release\s*\{[^}]*font:\s*var\(--t-footnote\)/.test(c);
  ok(leads(html), "the about page says what Flows is before it names the release");
  ok(/Release \d+\.\d+\.\d+/.test(html) && /id="fxRelease">(?:(?!<\/p>)[\s\S])*<strong>Release \d+\.\d+\.\d+\.<\/strong>/.test(html), "and still prints the literal release number the deploy check reads");
  ok(html.indexOf("<h1>Flows</h1>") < html.indexOf('class="fx-doc-lede"') && html.indexOf('class="fx-doc-lede"') < html.indexOf('<section aria-labelledby="aFilm">'), "the description sits in the header, after the title");
  const lede = /<p class="fx-doc-lede">[^<]*<\/p>/.exec(html);
  const rel = /<p class="fx-doc-release" id="fxRelease">[\s\S]*?<\/p>/.exec(html);
  ok(lede !== null && rel !== null, "the description and the release line are each one paragraph");
  const swapped = html.replace(rel[0], "").replace(lede[0], rel[0] + lede[0]);
  ok(swapped !== html && !leads(swapped), "PLANTED WRONG BUILD caught: the release line put back above the description");
  ok(looks(css), "the release line has a footnote look in the current design");
  ok(!looks(css.replace(/\.fx-doc \.fx-doc-release\s*\{[^}]*\}\n?/, "")), "PLANTED WRONG BUILD caught: the release line with no style of its own");
}

{
  const html = await (await call("/flows/about/", {}, { FLOWS_DESIGN: "2", ...ON, FLOWS_POSITIONING: "on", FLOWS_FALL: "on" })).text();
  for (const env of [{}, { FLOWS_POSITIONING: "owner" }, { FLOWS_POSITIONING: "off" }, { FLOWS_POSITIONING: "yes" }]) {
    const shut = await (await call("/flows/about/", {}, { ...env, FLOWS_DESIGN: "2", ...ON, FLOWS_FALL: "on" })).text();
    ok(!shut.includes("Positioning</strong>"), "the about page does not describe Positioning while the page is not open to members (" + JSON.stringify(env) + ")");
    eq(html.replace(/\n      <li><strong>Positioning<\/strong>.*?<\/li>/, ""), shut, "and that line is the only difference the switch makes");
  }
  for (const env of [{}, { FLOWS_FALL: "owner" }, { FLOWS_FALL: "off" }, { FLOWS_FALL: "yes" }]) {
    const shut = await (await call("/flows/about/", {}, { ...env, FLOWS_DESIGN: "2", ...ON, FLOWS_POSITIONING: "on" })).text();
    ok(!shut.includes("Waterfall</strong>"), "the about page does not describe the Waterfall while the page is not open to members (" + JSON.stringify(env) + ")");
    eq(html.replace(/\n      <li><strong>Waterfall<\/strong>.*?<\/li>/, ""), shut, "and that line is the only difference the waterfall switch makes");
  }
  for (const p of ALONE) {
    const line = new RegExp(`\\n      <li><strong>${p.name}</strong>.*?</li>`);
    for (const word of [undefined, "owner", "off", "yes"]) {
      const env = { FLOWS_DESIGN: "2", ...ON, FLOWS_POSITIONING: "on", FLOWS_FALL: "on", [p.gate]: word }, shut = await (await call("/flows/about/", {}, env)).text();
      ok(!shut.includes(`${p.name}</strong>`), `the about page does not describe ${p.name} while the page is not open to members (${word})`);
      eq(html.replace(line, ""), shut, "and that line is the only difference its switch makes");
    }
    for (const FLOWS_DESIGN of ["1", "owner"]) {
      const old = await (await call("/flows/about/", {}, { FLOWS_DESIGN, ...ON, FLOWS_POSITIONING: "on", FLOWS_FALL: "on" })).text();
      ok(!old.includes(`${p.name}</strong>`), `nor while the design it is drawn in is not every reader's (FLOWS_DESIGN ${FLOWS_DESIGN})`);
    }
  }
  const NEEDLE = {
    overview: "<strong>Home</strong>", watch: "(the Watchlist)", long: "<strong>Boards</strong>", short: "<strong>Boards</strong>",
    market: "<strong>Market</strong>", moves: "<strong>Moves</strong>", rotation: "<strong>Rotation</strong>", flowlab: "<strong>Flow Lab</strong>", ledger: "<strong>Ledger</strong>", macro: "<strong>Macro</strong>", events: "<strong>Events</strong>",
    political: "<strong>Political</strong>", strategy: "<strong>Strategy</strong>", desk: "<strong>Premium desk</strong>",
    positioning: "<strong>Positioning</strong>", waterfall: "<strong>Waterfall</strong>", ...Object.fromEntries(ALONE.map((p) => [p.key, `<strong>${p.name}</strong>`])),
  };
  const members = FLOWS_NAV.filter((g) => !g.only).flatMap((g) => g.items.map((i) => i.key)).sort();
  eq(Object.keys(NEEDLE).sort().join(","), members.join(","), "the about page's table names every page the members' sidebar links, so a new page cannot ship unlisted");
  const unlisted = (page) => Object.entries(NEEDLE).filter(([, needle]) => !page.includes(needle)).map(([key]) => key);
  eq(unlisted(html).join(","), "", "the about page describes every page the members' sidebar links");
  ok(unlisted(html.replace(/<li><strong>Moves<\/strong>.*?<\/li>/, "")).join(",") === "moves", "PLANTED WRONG BUILD caught: an about page that forgot Moves is named");
  ok(unlisted(html.replace(/<li><strong>Events<\/strong>.*?<\/li>/, "").replace(/<li><strong>Political<\/strong>.*?<\/li>/, "")).join(",") === "events,political", "and one that forgot two pages names both");
  const keys = html.slice(html.indexOf('id="aKeys"'), html.indexOf('id="aAccess"'));
  ok(/<kbd>Ctrl<\/kbd> <kbd>K<\/kbd>/.test(keys) && /<kbd>\/<\/kbd>/.test(keys) && /<kbd>\?<\/kbd>/.test(keys) && /<kbd>Alt<\/kbd>/.test(keys) && /<kbd>Esc<\/kbd>/.test(keys), "the about page's keyboard section names Ctrl K, /, ?, Alt and Esc");
  const pages = readRepo("shared/flows-pages.js");
  ok(pages.includes('aria-keyshortcuts="Meta+K Control+K /"'), "and the shell really declares the bar's shortcuts, so the section cannot describe keys nothing answers");
  const bar = readRepo("assets/js/flows-bar.js");
  ok(/e\.key !== "\?"/.test(bar) && /e\.key === "Alt"/.test(bar) && /pointerType !== "touch"/.test(bar), "and the bar binds the question mark, Alt and the long press");
  const ui = readRepo("assets/js/flows-ui.js");
  ok(/\(e\.metaKey \|\| e\.ctrlKey\)[^\n]*"k"/.test(ui) && /e\.key === "Escape"/.test(ui), "the kernel binds Ctrl or Command K and Escape");
}

{
  const login = await (await call("/flows/login/")).text();
  ok(login.includes('href="/flows/about/"'), "the sign-in page links to the about page");
  ok(!login.includes("/flows/glossary/"), "and to no glossary");
  const gate = await (await call("/flows/")).text();
  ok(gate.includes('href="/flows/about/"'), "the sign-in form served in place of a members' page links to it too");
  for (const name of ["overviewPage", "marketPage", "tickerPage", "deskPage"]) {
    const side = PAGES[name]({ username: "tester", ticker: "AAPL" });
    ok(side.includes('aria-label="About Flows"') && side.includes('href="/flows/about/"') && !side.includes("/flows/glossary/") && !side.includes('href="/flows/unusual/"'),
       `${name}'s sidebar footer links the about page, and no page links the Glossary or the Unusual page`);
  }
  eq((await call("/flows/market/")).status, 200, "a members' route still answers a signed-out reader with the sign-in form");
  ok((await (await call("/flows/market/")).text()).includes('name="password"'), "and does not leak the page");
}

{
  for (const [route, to] of [["/flows/glossary/", "/flows/about/"], ["/flows/glossary", "/flows/about/"], ["/flows/unusual/", "/flows/"], ["/flows/unusual", "/flows/"]]) {
    const res = await call(route, { redirect: "manual" });
    eq(res.status, 308, `${route} is retired: a permanent redirect`);
    eq(res.headers.get("Location"), "https://anilkaya.org" + to, `${route} lands on ${to}`);
    eq((await call(route, { method: "POST" })).status, 405, `${route} takes GET and HEAD only`);
    eq((await call(route, { redirect: "manual" }, { FLOWS_FRONT_DOOR: "off" })).status, 308, `${route} redirects whatever the front-door switch says`);
  }
  ok(typeof PAGES.glossaryPage === "undefined" && typeof PAGES.FLOWS_PAGES.glossaryPage === "undefined", "the Glossary page function is gone");
  ok(!fs.existsSync(path.join(ROOT, "shared/flows-glossary.js")), "and so is its module");
  ok(!FLOWS_NAV.some((g) => g.items.some((i) => i.key === "unusual" || /unusual/.test(i.href))), "the sidebar has no Unusual entry");
}

{
  const src = workerSource();
  ok(/FLOWS_FRONT_DOOR/.test(src), "the Worker reads the front-door switch");
  const toml = readRepo("wrangler.toml");
  ok(/^FLOWS_FRONT_DOOR\s*=\s*"on"/m.test(toml), "and wrangler.toml states it on");
}

{
  const stamped = (generatedAt) => PAGES.overviewPage({ username: "t", summary: { text: "Bullish premium. Rest of it.", generatedAt } });
  const time = (html) => /<time datetime="([^"]*)">([^<]*)<\/time>/.exec(html);
  const summer = time(stamped("2026-10-12T13:31:00.000Z"));
  eq(summer[2], "2026-10-12 16:31 TRT", "the Neuron's written time is printed in TRT with the zone named, not as UTC");
  const winter = time(stamped("2026-11-02T22:05:00Z"));
  eq(winter[2], "2026-11-03 01:05 TRT", "and its date follows the TRT day across midnight");
  eq(time(stamped("2026-10-12"))[2], "", "a date-only stamp has no clock to print");
  ok(!/ UTC</.test(stamped("2026-10-12T13:31:00.000Z")), "no UTC label is left on the Home page");
}

{
  const bypass = (html) => {
    const problems = [];
    const body = html.slice(html.indexOf("<body"));
    const first = /<(a|button|input|select|textarea)\b[^>]*>/.exec(body);
    if (!first || first[1] !== "a" || !/class="flows-skip"/.test(first[0])) return ["the first focusable element is not the skip link"];
    const target = /href="#([^"]+)"/.exec(first[0]);
    if (!target) return ["the skip link has no target"];
    if (!/^<a[^>]*>Skip to content<\/a>/.test(body.slice(first.index))) problems.push("the skip link does not say Skip to content");
    const mains = body.match(/<main\b[^>]*>/g) || [];
    if (mains.length !== 1) problems.push("the page has " + mains.length + " main elements");
    else if (!mains[0].includes('id="' + target[1] + '"')) problems.push("the skip link targets #" + target[1] + " and main is " + mains[0]);
    else if (!mains[0].includes('tabindex="-1"')) problems.push("main cannot take focus, so the skip lands nowhere");
    return problems;
  };
  const pages = { login: PAGES.loginPage({}), about: PAGES.aboutPage(), notFound: PAGES.notFoundPage() };
  for (const [name, html] of Object.entries(pages)) {
    eq(bypass(html).join("; "), "", `${name}: the first Tab stop is a skip link to a main that can take focus`);
    ok(html.includes('class="topbar"') && html.indexOf('class="flows-skip"') > 0 && html.indexOf('class="flows-skip"') < html.indexOf('class="topbar"'), `${name}: the skip link comes before the site navigation it bypasses`);
  }
  const about = pages.about;
  ok(bypass(about.replace('<a class="flows-skip" href="#docMain">Skip to content</a>', "")).length > 0, "PLANTED WRONG BUILD caught: a page with no skip link");
  ok(bypass(about.replace('href="#docMain"', 'href="#nowhere"')).length > 0, "and a link to an id that is not main");
  ok(bypass(about.replace('id="docMain" tabindex="-1"', 'id="docMain"')).length > 0, "and a main that cannot take focus");
  ok(bypass(about.replace("Skip to content</a>", "Menu</a>")).length > 0, "and a link that does not say what it does");
  const link = '<a class="flows-skip" href="#docMain">Skip to content</a>';
  const pill = /<header class="topbar">[\s\S]*?<\/header>/.exec(about);
  ok(pill !== null && bypass(about.replace(link, "").replace(pill[0], pill[0] + link)).length > 0, "and a skip link placed after the navigation it should bypass");
  const signIn = await (await call("/flows/")).text();
  const aboutLink = (h) => /<a href="\/flows\/about\/"([^>]*)>What Flows is<\/a>/.exec(h);
  const tall = (h) => { const m = aboutLink(h); return m !== null && /display:inline-flex/.test(m[1]) && /min-height:(2[4-9]|[3-9]\d)px/.test(m[1]); };
  ok(tall(signIn), "the sign-in card's What Flows is link is at least 24 px high for every reader, not only under the design switch");
  ok(!tall(signIn.replace(/ style="[^"]*"(>What Flows is)/, "$1")), "PLANTED WRONG BUILD caught: the link with no height");
  ok(!tall(signIn.replace("min-height:24px", "min-height:18px")), "and a link held to 18 px");
  const css = readRepo("assets/css/flows.css");
  ok(/\.flows-skip\s*\{[^}]*top:-5rem/.test(css) && /\.flows-skip:focus\s*\{[^}]*top:1rem/.test(css), "the skip link is off screen until it is focused");
  ok(/\.flows-auth:focus, \.fx-doc:focus \{ outline: 0; \}/.test(css), "and the main it lands on draws no outline of its own");
}

{
  const flat = (x) => x.replace(/\s+/g, " ").trim(), barOf = (html) => flat(/<header class="topbar">[\s\S]*?<\/header>/.exec(html)[0]);
  eq(barOf(PAGES.aboutPage()), barOf(shellBar("flows")), "ONE BAR: a reader who is not signed in to Flows sees the bar of the rest of the site");
  const rulesOf = (css, prefix = "") => {
    const out = new Map();
    const walk = (text, media) => {
      for (let i = 0; i < text.length;) {
        const j = text.indexOf("{", i);
        if (j < 0) return;
        let k = j, depth = 0, quote = "";
        for (; k < text.length; k++) { const c = text[k]; if (quote) { if (c === quote) quote = ""; } else if (c === '"' || c === "'") quote = c; else if (c === "{") depth++; else if (c === "}" && --depth === 0) break; }
        const head = flat(text.slice(i, j)), body = text.slice(j + 1, k);
        i = k + 1;
        if (/^@(media|supports)/.test(head)) { walk(body, head); continue; }
        if (head.startsWith("@")) continue;
        for (const one of head.split(/,\s*(?![^()]*\))/)) {
          if (!one.startsWith(prefix)) continue;
          const name = `${media}|${one.slice(prefix.length)}`, held = out.get(name) || new Map();
          for (const d of body.split(/;(?![^"]*"[^"]*(?:"[^"]*"[^"]*)*$)/)) { const at = d.indexOf(":"); if (at > 0) held.set(flat(d.slice(0, at)) + (/^\s*content$/.test(d.slice(0, at)) ? flat(d.slice(at + 1)) : ""), flat(d.slice(at + 1))); }
          out.set(name, held);
        }
      }
    };
    walk(css, "");
    return out;
  };
  const site = rulesOf(readRepo("assets/css/site.css")), under = rulesOf(readRepo("assets/css/base.css")).get("|.topbar__brand::before") || new Map(), faults = (door) => {
    const own = rulesOf(door, '.flows-body[data-lux="1"] '), out = [];
    let held = 0;
    for (const [name, want] of site) {
      const sel = name.slice(name.indexOf("|") + 1);
      if (!/^\.(topbar|pill)(?:__\w+)?(?![\w-])/.test(sel) || /^@media print/.test(name)) continue;
      const got = own.get(name);
      if (!got) { out.push(`${name} is missing`); continue; }
      for (const [k, v] of want) { if (k === "border-radius") continue; held++; if (got.get(k) !== v) out.push(`${name}: ${k} is ${got.get(k)}, on the site ${v}`); }
    }
    const mark = own.get("|.topbar__brand::before") || new Map();
    for (const side of ["width", "height"]) if (under.has(side) && mark.get(side) !== "auto") out.push(`base.css gives the mark a ${side} of ${under.get(side)}, which the door does not take back`);
    if (held < 130) out.push(`only ${held} declarations are held`);
    return out;
  }, door = readRepo("assets/css/flows-door.css");
  assert.deepEqual(faults(door), [], "ITS RULES ARE THE SITE'S, declaration by declaration, but for the radii, which Flows cuts by its own curve");
  checks++;
  const above = (css) => [/\.flows-auth \{ align-content: end; padding: 72px 16px calc\(64px \+ var\(--tab-h\)/, /\.fx-doc\[data-doc="card"\] \{ position: fixed; top: auto; bottom: calc\(72px \+ var\(--tab-h\)/, /> \.fx-door-f \{ bottom: calc\(var\(--tab-h\)/].filter((r) => !r.test(css)).length;
  eq(above(door), 0, "on a phone the sign-in card, the not-found card and the line under them stand above the tab bar, one above the other");
  ok(above(door.replace("bottom: calc(72px + var(--tab-h) + ", "bottom: calc(72px + ")) === 1, "PLANTED WRONG BUILD caught: a not-found card on top of the line under it");
  for (const [title, a, b] of [["a bar two pixels lower", "height: calc(var(--bar-h) + var(--safe-t)); padding: var(--safe-t)", "height: calc(var(--bar-h) + var(--safe-t) + 2px); padding: var(--safe-t)"], ["a dimmer room", ".pill a.is-active { color: var(--white-hot);", ".pill a.is-active { color: var(--label-2);"], ["the mark in the size of base.css", "inset: 0; width: auto; height: auto;", "inset: 0;"], ["the name closer to the mark", "margin-left: 6.5px;", "margin-left: 2px;"], ["a mark set further in", "* -0.27); color", "* -0.2); color"], ["a tab bar of another height", "height: calc(var(--tab-h) + var(--safe-b)); margin: 0;", "height: calc(var(--tab-h) + var(--safe-b) + 6px); margin: 0;"]]) {
    eq(door.split(a).length, 2, `the anchor of a planted build stands once: ${title}`);
    ok(faults(door.replace(a, b)).length > 0, "PLANTED WRONG BUILD caught: " + title);
  }
}

console.log(`✓ flows-public: ${checks} assertions — the front door answers a signed-out reader as a static, noindexed, headered page, moves to a 404 behind one switch and links in from the sign-in form; the Glossary and the Unusual page are permanent redirects`);
