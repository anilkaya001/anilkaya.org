import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { launch, walking } from "./lib/browser.mjs";
import * as S from "./lib/site-shell.mjs";
import { COURSE_TOPICS } from "../shared/course-seo.js";
import { LISTS, filmed, ideas as ideaRows, line as lineRows, stale } from "../scripts/build-site-lists.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "..");
const ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain", ".html": "text/html; charset=utf-8", ".webmanifest": "application/manifest+json", ".csv": "text/csv" };
const SIZES = Object.freeze({ s: [320, 640], m: [390, 844], v: [768, 1024], t: [1024, 768], d: [1440, 900], w: [2560, 1440] });
const only = (process.env.SHELL_ONLY || "").split(",").filter(Boolean), wanted = (name) => !only.length || only.includes(name);
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

const PENDING = Object.freeze([]);
const REDIRECT = "lab/lesson.html";

let checks = 0, planted = 0;
const missed = [];
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };
const caught = (title, fails) => { planted++; checks++; if (!fails.length) missed.push(title); };

const pages = execFileSync("git", ["ls-files", "*.html"], { cwd: ROOT }).toString().split("\n").filter((f) => f && !f.startsWith("tests/") && !f.startsWith("docs/"));
const SITE = pages.filter((f) => f !== REDIRECT);

function once(src, edits, where) {
  let out = src;
  for (const [from, to] of edits) {
    assert.equal(out.split(from).length - 1, 1, `a planted build's anchor must stand once in ${where}: ${String(from).slice(0, 80)}`);
    out = out.replace(from, () => to);
    assert.notEqual(out, src, `a planted build must change ${where}`);
  }
  return out;
}

function markup() {
  eq(SITE.length, 12, "EVERY PAGE OUTSIDE FLOWS: the front page, the Lab's eight, Articles, its template and the not-found page are held to one shell");
  for (const f of SITE) {
    const fails = S.problems(read(f), { room: S.roomOf(f) });
    if (PENDING.includes(f)) ok(fails.length > 0, `${f} wears the shell now: take it off the list of pages still to come`);
    else eq(fails, [], `${f}: THE SAME HEAD, BAR AND FOOT AS EVERY PAGE`);
  }
  for (const f of PENDING) ok(SITE.includes(f), `${f} is on the list of pages to come and is no page of the site`);
  const sample = read("articles/index.html"), room = { room: "articles" };
  const wrong = [
    ["the old sheet beside the new one", [["<link rel=\"stylesheet\" href=\"/assets/css/site.css", "<link rel=\"stylesheet\" href=\"/assets/css/base.css?v=1\"><link rel=\"stylesheet\" href=\"/assets/css/site.css"]]],
    ["two sheets of its own", [["</head>", `<link rel="stylesheet" href="/assets/css/site-lab.css?v=${S.ASSETS()}"></head>`]]],
    ["no leave to move in the head", [[S.MOVE, ""]]],
    ["the leave to move behind the sheets", [[S.MOVE, ""], ["</head>", S.MOVE + "</head>"]]],
    ["the rooms in another order", [["<a href=\"/lab/\">Lab</a>\n      <a href=\"/flows/\">Flows</a>", "<a href=\"/flows/\">Flows</a>\n      <a href=\"/lab/\">Lab</a>"]]],
    ["no room lit", [[" class=\"is-active\" aria-current=\"page\"", ""]]],
    ["no way past the bar", [["<a class=\"skip\" href=\"#main\">", "<a href=\"#main\">"]]],
    ["a main the skip link cannot reach", [[" tabindex=\"-1\" class=\"ideas\"", " class=\"ideas\""]]],
    ["a second h1", [["<h2 id=\"ideas-t\">Ideas to play, one minute each</h2>", "<h1 id=\"ideas-t\">Ideas to play, one minute each</h1>"]]],
    ["no foot", [["<p>In Econometrics We Trust</p>", ""]]],
  ];
  for (const [title, edits] of wrong) caught("markup: " + title, S.problems(once(sample, edits, "articles/index.html"), room));
}

const blockOf = (css, open) => { const i = css.indexOf(open), j = css.indexOf("\n}", i); assert.ok(i >= 0 && j > i, `a block ${open}`); return css.slice(i, j); };
const tokensOf = (block) => new Map([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].replace(/\s+/g, " ").trim()]));
const facesOf = (css) => [...css.matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => m[0].replace(/\s+/g, " ").trim());

function tokenFaults(site) {
  const out = [], mine = tokensOf(blockOf(site, ":root {")), theirs = tokensOf(blockOf(read("assets/css/flows-lux.css"), '.flows-body[data-lux="1"] {'));
  let shared = 0;
  for (const [name, value] of mine) {
    if (!theirs.has(name) || /^--(t|s-\d)/.test(name)) continue;
    const want = theirs.get(name) === "var(--lx-up)" ? theirs.get("--lx-up") : theirs.get(name);
    shared++;
    if (value !== want) out.push(`${name} is ${value} here and ${want} in Flows`);
  }
  if (shared < 45) out.push(`only ${shared} tokens are shared with Flows`);
  const a = facesOf(site), b = facesOf(read("assets/css/base.css"));
  if (a.length !== 6 || a.join("\n") !== b.join("\n")) out.push("the font faces are not the ones Flows declares");
  const lamp = /--gl-ground: (radial-gradient\(110% 100%.*?\)), radial-gradient/.exec(read("assets/css/flows-lux-glass.css"));
  if (!lamp || mine.get("--lamp") !== lamp[1]) out.push("the lamp is not the lamp of Flows");
  return out;
}

const keys = (css) => { const i = css.indexOf("@keyframes lx-eps {"); return i < 0 ? "" : css.slice(i, css.indexOf("\n}", i)); };

function sheet() {
  const site = read("assets/css/site.css"), own = read("assets/css/site-read.css");
  eq([/--eps:\s*url\("[^"]*"\)/.exec(site)[0], keys(site)], [/--eps:\s*url\("[^"]*"\)/.exec(read("assets/css/base.css"))[0], keys(read("assets/css/flows-lux.css"))], "ONE MARK: the same stroke, and the same light running along it, on the site and in Flows");
  eq(tokenFaults(site), [], "ONE LANGUAGE: the inks, the lights, the panes, the faces and the lamp are Flows' own, by name and value");
  for (const [f, css] of [["site.css", site], ["site-read.css", own]]) {
    ok(!css.includes("/*"), `${f} carries no comment`);
    ok(!/text-transform:\s*uppercase|letter-spacing:\s*0\.[1-9]/.test(css), `${f} sets no capitals and no wide letters`);
    ok(!/gold|navy/i.test(css), `${f} names no gold and no navy`);
    eq((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, `${f} closes every brace`);
  }
  const literals = [...own.replace(/url\("[^"]*"\)/g, "").matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)].map((m) => m[0]).filter((c) => !/^rgba\((223, 230, 245|255, 255, 255|141, 187, 255), /.test(c));
  eq(literals, [], "a page's own sheet has no colour of its own but the halo of the three lights");
  for (const [title, edits] of [
    ["an ink of its own", [["  --label-3: rgba(224, 230, 243, 0.54);", "  --label-3: rgba(224, 230, 243, 0.42);"]]],
    ["a lamp on the other side", [["radial-gradient(110% 100% at -2% -2%,", "radial-gradient(110% 100% at 102% -2%,"]]],
    ["a font of another version", [["GoogleSans-latin.woff2?v=" + S.FONTS(), "GoogleSans-latin.woff2?v=1"]]],
  ]) caught("sheet: " + title, tokenFaults(once(site, edits, "site.css")));
}

const pngOf = (file) => { const b = readFileSync(path.join(ROOT, file)); return b.toString("latin1", 1, 4) === "PNG" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };
function iconFaults(text, head = S.shellHead()) {
  const out = [], m = JSON.parse(text), ground = tokensOf(blockOf(read("assets/css/site.css"), ":root {")).get("--lx-void");
  for (const k of ["theme_color", "background_color"]) if (m[k] !== ground) out.push(`${k} is ${m[k]}, the ground is ${ground}`);
  if (!head.includes(`name="theme-color" content="${ground}"`)) out.push("the head names another colour for the window than the ground");
  for (const i of m.icons) {
    const file = i.src.slice(1);
    if (!existsSync(path.join(ROOT, file))) { out.push(`${i.src} is not there`); continue; }
    if (i.type === "image/png" && (pngOf(file) || []).join("x") !== i.sizes) out.push(`${i.src} is ${(pngOf(file) || []).join("x")}, said to be ${i.sizes}`);
  }
  for (const size of ["192x192", "512x512"]) if (!m.icons.some((i) => i.sizes === size && i.type === "image/png")) out.push(`no icon of ${size}, so a phone cannot keep the site`);
  if (!m.icons.some((i) => i.purpose === "maskable")) out.push("no icon a phone may cut to its own shape");
  const touch = /rel="apple-touch-icon" href="\/([^"]+)"/.exec(head);
  if (!touch || (existsSync(path.join(ROOT, touch[1])) ? pngOf(touch[1]) : []).join("x") !== "180x180") out.push("the head links no icon of 180 pixels");
  for (const s of m.shortcuts || []) if (!S.ROOMS.some((r) => r.href === s.url || r[0] === s.url || r.includes?.(s.url))) out.push(`the shortcut ${s.url} is no room`);
  return out;
}
function icons() {
  const text = read("site.webmanifest");
  eq(iconFaults(text), [], "THE SITE ON A HOME SCREEN: icons of the sizes they say, on the ground's own colour");
  for (const [title, edits] of [["the old gold behind the window", [['"theme_color": "#07080b"', '"theme_color": "#0a0a08"']]], ["an icon that is not there", [["/assets/img/icon-192.png", "/assets/img/icon-193.png"]]], ["an icon of another size", [['"src": "/assets/img/icon-192.png",\n      "type": "image/png",\n      "sizes": "192x192"', '"src": "/assets/img/icon-192.png",\n      "type": "image/png",\n      "sizes": "256x256"']]]]) caught("icons: " + title, iconFaults(once(text, edits, "site.webmanifest")));
}

function outlier(edits = []) {
  const box = vm.createContext({});
  vm.runInContext(once(read("assets/js/outlier.js"), edits, "outlier.js"), box);
  return box.__OutlierTest;
}
const LINE = () => [...read("404.html").matchAll(/<li[^>]*style="--i:(\d+)"[^>]*><a href="([^"]+)"(?: data-said="([^"]+)")?(?: data-also="([^"]+)")?><span>([^<]+)</g)].map((m) => ({ i: Number(m[1]), href: m[2], said: m[3] || m[5], also: (m[4] || "").split(" ").filter(Boolean) }));

const ASKED = [
  ["/nope", "/lab/", "nope", "4 letters do not fit."], ["/x", "/", "x", "One letter does not fit."], ["/labb/", "/lab/", "b", "One letter does not fit."],
  ["/Lab/", "/lab/", "L", "One letter is a capital."], ["/flow", "/flows/", "s/", "2 letters are missing."],
  ["/lab/panel-data/", "/lab/panel-fixed-random-effects/", "data", "4 letters do not fit."],
  ["/lab/ordinary-least-square/", "/lab/ordinary-least-squares/", "s", "One letter is missing."],
  ["/lab/ols/", "/lab/ordinary-least-squares/", "ls", "2 letters do not fit."], ["/lab/var/", "/lab/vector-autoregression/", "ar", "2 letters do not fit."],
  ["/lab/iv/", "/lab/instrumental-variables-2sls/", "v", "One letter does not fit."], ["/lab/garch/", "/lab/financial-econometrics-risk-factor-models/", "garch", "5 letters do not fit."],
  ["/articles/old-one/", "/articles/", "old-one", "7 letters do not fit."], ["/lab/revew/", "/lab/review/", "i", "One letter is missing."],
];

function nearestFaults(T, line) {
  const out = [];
  for (const [asked, href, rest, words] of ASKED) {
    const { best } = T.nearest(T.typed(asked), line), got = line[best.i].href, left = T.left(best).join(""), said = T.said("X", best)[0];
    if (got !== href) out.push(`${asked} is laid beside ${got}, not ${href}`);
    else if (left !== rest) out.push(`${asked}: "${left}" is left over, not "${rest}"`);
    else if (said !== words) out.push(`${asked}: "${said}"`);
    const own = [...T.typed(asked)], fitted = own.filter((c, i) => best.fits[i]).length;
    if (best.wrong.length && fitted + best.wrong.length !== own.length) out.push(`${asked}: letters are lost`);
  }
  return out;
}

function notFound() {
  const line = LINE(), exist = new Set(["/", "/flows/", "/flows/about/", ...pages.filter((f) => f.endsWith("index.html") && !f.includes("_template")).map((f) => "/" + f.replace(/index\.html$/, "")), ...COURSE_TOPICS.map((t) => `/lab/${t.slug}/`)]);
  eq(line.map((p) => p.i), line.map((_, i) => i), "the pages stand on the line one after the other");
  eq([...line.map((p) => p.href)].sort(), [...exist].sort(), "THE LINE IS THE SITE: every page that exists stands on it once, and no other");
  const T = outlier();
  eq(nearestFaults(T, line), [], "THE LETTERS THAT DO NOT FIT ARE COUNTED FROM THE ADDRESS: the nearest page, the rest and the sentence for thirteen wrong addresses");
  eq(T.typed("/a%00b%E2%80%8Fc"), "/abc", "an address is read without control and direction marks");
  eq(T.typed("/%zz"), "/%zz", "an address that cannot be decoded is shown as it came");
  for (const [title, edits] of [
    ["runs of two letters fit", [["RUN = 3", "RUN = 2"]]],
    ["the shortest page wins", [["y.gap - y.gap", "0"]].map(() => ["x.gap - y.gap", "pages[x.i].href.length - pages[y.i].href.length"])],
    ["short names are not known", [["y.called - x.called || ", ""]]],
    ["the ends of an address never fit", [["    ends(0, 0);\n", ""]]],
    ["one letter in the plural", [["const n = left(row).length, one = n === 1,", "const n = left(row).length, one = false,"]]],
    ["capitals pass unseen", [["row.missing.length ? row.missing : row.capital || []", "row.missing"]]],
  ]) {
    let fails;
    try { fails = nearestFaults(outlier(edits), line); } catch (e) { fails = [String(e)]; }
    caught("not found: " + title, fails);
  }
}

const ROOM = 16;
const madeUp = (n) => Array.from({ length: Math.max(0, n) }, (_, i) => ({ id: `made-up-${i}`, slug: `made-up-course-${i}`, name: `Trials, Cut-offs & Made-up Controls ${i + 1}`, description: "A course that is still to come, with a sentence as long as the others have." }));
const LONGER = [...COURSE_TOPICS, ...madeUp(2)], GROWN = [...COURSE_TOPICS, ...madeUp(ROOM - COURSE_TOPICS.length)];
const grown = (own = {}) => Object.fromEntries(Object.keys(LISTS).map((f) => [f, [[read(f), LISTS[f](read(f), GROWN, () => true)]]]).filter(([, [[was, now]]]) => was !== now).concat(Object.entries(own)));

function listFaults(edits = {}) {
  const out = [];
  for (const f of Object.keys(LISTS)) {
    const text = once(read(f), edits[f] || [], f);
    if (LISTS[f](text, COURSE_TOPICS, filmed) !== text) out.push(`${f} does not list what the site has`);
  }
  return out;
}
function lists() {
  eq(stale(), [], "WHAT THE PAGES LIST AND COUNT IS WRITTEN FROM THE CATALOGUE: node scripts/build-site-lists.mjs");
  eq(listFaults(), [], "both lists are the generator's, to the letter");
  eq(ideaRows().map((r) => r.id).sort(), COURSE_TOPICS.map((t) => t.id).filter(filmed).sort(), "an idea stands in the list when its film exists, and only then");
  const now = ideaRows(COURSE_TOPICS, () => true), some = ideaRows(LONGER, (id) => id !== "made-up-1"), all = lineRows(LONGER);
  eq([some.length, some.some((r) => r.id === "made-up-1"), all.length], [COURSE_TOPICS.length + 1, false, lineRows().length + 2], "two more courses come after the ones that are there, the one without a film only on the line");
  eq(some.slice(0, now.length).map((r) => r.id), now.map((r) => r.id), "the order of the ideas holds when the Lab grows");
  const wide = LISTS["404.html"](read("404.html"), LONGER);
  ok(wide.includes("Cut-offs &amp; Made-up") && wide.includes(`--pages:${all.length};`) && LISTS["articles/index.html"](read("articles/index.html"), LONGER, () => true).includes(`--ideas:${LONGER.length}"`), "a grown list writes its own count and sets its names as text");
  ok(!/\b(twelve|sixteen|\d+) (ideas|courses|lessons|pages)\b/i.test(read("articles/index.html") + read("404.html")), "no total is typed into the words");
  const row = /^ *<li[^>]*><a href="\/lab\/ordinary-least-squares\/".*<\/li>\n/m.exec(read("404.html"))[0], n = lineRows().length, words = COURSE_TOPICS.find((t) => t.id === "ols").description;
  for (const [title, edits] of [
    ["a course gone from the line", { "404.html": [[row, ""]] }],
    ["a line that miscounts its pages", { "404.html": [[`--pages:${n};`, `--pages:${n - 1};`]] }],
    ["an idea in words of its own", { "articles/index.html": [[words, words + " And more."]] }],
  ]) caught("lists: " + title, listFaults(edits));
}

const FIX = JSON.parse(readFileSync(path.join(HERE, "fixtures-read.json"), "utf8"));
function figure(edits = []) {
  const box = vm.createContext({});
  vm.runInContext(once(read("assets/js/read-figure.js"), edits, "read-figure.js"), box);
  return box.__ReadFigureTest;
}
function figureFaults(T) {
  const out = [], near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), drawn = T.sample(40, 7);
  if (!drawn.x.every((v, i) => near(v, FIX.x[i])) || !drawn.y.every((v, i) => near(v, FIX.y[i]))) out.push("the forty observations are not the ones the reference was computed on");
  for (const k of FIX.cases) {
    const r = T.influence([...FIX.x, k.at[0]], [...FIX.y, k.at[1]], 40);
    for (const [name, a, b] of [["slope with it", r.all.slope, k.with], ["slope without it", r.rest.slope, k.without], ["leverage", r.leverage, k.leverage], ["mean leverage", r.mean, k.mean], ["studentized residual", r.student, k.student], ["Cook's distance", r.cook, k.cook], ["change", r.change, k.change]]) if (!near(a, b)) out.push(`${name} at ${k.at}: ${a} against ${b}`);
  }
  return out;
}
function statistics() {
  eq(FIX.provenance.sha256, createHash("sha256").update(readFileSync(path.join(HERE, "gen-read-fixtures.py"))).digest("hex"), "the reference was written by the generator as it stands");
  eq(figureFaults(figure()), [], `THE FIGURE'S NUMBERS ARE STATSMODELS' (${FIX.provenance.statsmodels}), at six places of the point`);
  for (const [title, edits] of [
    ["the residual divided by the spread with the point", [["Math.sqrt(rest.s2 * (1 - h))", "Math.sqrt(all.s2 * (1 - h))"]]],
    ["leverage without the mean", [["const h = 1 / all.n + ", "const h = "]]],
    ["Cook's distance not squared below", [["(1 - h) ** 2)", "(1 - h))"]]],
    ["the spread over n", [["s2: rss / (n - 2)", "s2: rss / n"]]],
    ["the change the wrong way round", [["change: all.slope - rest.slope", "change: rest.slope - all.slope"]]],
    ["another draw", [["-2 * Math.log(1 - u())", "-2 * Math.log(u())"]]],
  ]) caught("figure: " + title, figureFaults(figure(edits)));
}

const slugs = new Map(COURSE_TOPICS.map((t) => [`/lab/${t.slug}/`, "lab/course.html"]));
async function route(page, patch, asked) {
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== ORIGIN) return r.fulfill({ status: 404, body: "" });
    if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 200, contentType: "application/json", body: u.pathname === "/api/markets" ? '{"quotes":[]}' : '{"user":null}' });
    asked.push(u.pathname);
    let key = slugs.get(u.pathname) || decodeURIComponent(u.pathname).slice(1);
    if (existsSync(path.join(ROOT, key)) && statSync(path.join(ROOT, key)).isDirectory()) key = path.join(key, "index.html");
    const there = key && existsSync(path.join(ROOT, key)), file = there ? key : "404.html", type = MIME[path.extname(file)] || "application/octet-stream";
    if (!there && path.extname(u.pathname)) return r.fulfill({ status: 404, body: "" });
    const body = patch && patch[file] ? once(read(file), patch[file], file) : null;
    return r.fulfill({ status: there ? 200 : 404, contentType: type, ...(body === null ? { path: path.join(ROOT, file) } : { body }) });
  });
}

const nameOf = (browser) => browser.browserType().name();
async function open(browser, url, { size = "d", patch = null, motion = false, touch = size === "m" || size === "s", script = true, contrast = null, forced = false, opaque = false } = {}) {
  const [width, height] = SIZES[size] || size;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, ...(nameOf(browser) === "firefox" ? {} : { isMobile: touch }), reducedMotion: motion ? "no-preference" : "reduce", javaScriptEnabled: script, forcedColors: forced ? "active" : "none", contrast });
  const page = await ctx.newPage(), errors = [], asked = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  if (opaque) { const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] }); }
  await route(page, patch, asked);
  await page.goto(ORIGIN + url, { waitUntil: "load" });
  if (script) await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors, asked };
}

const FLOWS_BAR = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark">${["base", "flows", "flows-d2", "flows-g2", "flows-glass", "flows-lux-glass", "flows-lux"].map((f) => `<link rel="stylesheet" href="/assets/css/${f}.css">`).join("")}</head><body class="flows-body has-rail" data-flows-page="market" data-design="2" data-lux="1"><header class="topbar fx-bar" id="fxBar"><button type="button" class="fx-iconbtn" id="fxSideBtn" aria-label="Sidebar"></button><span class="fx-bar-sp"></span></header><nav class="fx-tabs" id="fxTabs"><a href="/flows/" aria-current="true"><svg class="ui-g"></svg><span>Home</span></a><a href="/flows/long/"><svg class="ui-g"></svg><span>Boards</span></a><a href="/x"><svg class="ui-g"></svg><span>S</span></a><a href="/y"><svg class="ui-g"></svg><span>M</span></a><a href="/z"><svg class="ui-g"></svg><span>A</span></a></nav></body></html>`;

const readMark = (sel) => { const e = document.querySelector(sel), b = e.getBoundingClientRect(), c = getComputedStyle(e), k = getComputedStyle(e, "::before"), w = parseFloat(k.width); return { ink: [b.x + (b.width - w) / 2, b.y + (b.height - w) / 2, w].map((v) => Math.round(v * 100) / 100), letter: k.maskImage, light: [k.backgroundImage, k.backgroundPosition, k.backgroundSize].join(" "), glow: c.filter, box: [c.backgroundImage, c.backgroundColor, c.boxShadow].join(" ") }; };
const readEdge = (sel) => { const bar = document.querySelector(".topbar"), b = document.querySelector(sel).getBoundingClientRect(); return { edge: bar.getBoundingClientRect().x + parseFloat(getComputedStyle(bar).paddingLeft), line: b.y + b.height / 2 }; };
const readTabs = (sel) => { const e = document.querySelector(sel), b = e.getBoundingClientRect(), c = getComputedStyle(e), s = getComputedStyle(e.querySelector("a")); return { box: [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 100) / 100), ground: c.backgroundColor, edge: c.boxShadow, font: s.fontSize + " " + s.fontFamily.split(",")[0] }; };

async function inkOf(page, shot) {
  return page.evaluate(async (a) => {
    const i = await createImageBitmap(await (await fetch("data:image/png;base64," + a)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext("2d");
    g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, i.width, i.height).data, at = (x, y) => (d[(y * i.width + x) * 4] + d[(y * i.width + x) * 4 + 1] + d[(y * i.width + x) * 4 + 2]) / 3, cols = [], rows = [];
    for (let x = 0; x < i.width; x++) { let m = 0; for (let y = 0; y < i.height; y++) m = Math.max(m, at(x, y)); if (m > 110) cols.push(x); }
    for (let y = 0; y < i.height; y++) { let m = 0; for (let x = 0; x < i.width; x++) m = Math.max(m, at(x, y)); if (m > 110) rows.push([y, m]); }
    return { left: cols[0], wide: cols[cols.length - 1] - cols[0] + 1, high: rows[rows.length - 1][0] - rows[0][0] + 1, top: Math.max(...rows.slice(0, 4).map((r) => r[1])), foot: Math.max(...rows.slice(-5).map((r) => r[1])), px: [...d] };
  }, shot.toString("base64"));
}

async function sameBar(browser, { patch = null, sizes = ["m", "t", "d", "w"] } = {}) {
  const fails = [];
  for (const size of sizes) {
    const { page, ctx } = await open(browser, "/articles/", { size, patch });
    const mark = await page.evaluate(readMark, ".topbar__brand"), bar = await page.evaluate(readEdge, ".topbar__brand"), tabs = size === "m" ? await page.evaluate(readTabs, ".pill") : null;
    const clip = ([x, y, w]) => ({ x: Math.max(0, Math.floor(x)), y: Math.floor(y), width: Math.ceil(w), height: Math.ceil(w) }), at = clip(mark.ink), ink = await inkOf(page, await page.screenshot({ clip: at }));
    checks++;
    if (Math.abs(at.x + ink.left - bar.edge) > 1) fails.push(`at ${size} the letter begins at ${at.x + ink.left}, the page at ${bar.edge}`);
    if (Math.abs(ink.high - 24) > 2 || Math.abs(ink.wide - 15) > 2) fails.push(`at ${size} the letter is ${ink.wide} by ${ink.high} pixels, not 15 by 24`);
    if (ink.foot < ink.top + 50) fails.push(`at ${size} the letter is not lit from its foot (${ink.top.toFixed(0)} above, ${ink.foot.toFixed(0)} below)`);
    if (mark.box !== "none rgba(0, 0, 0, 0) none") fails.push(`at ${size} the letter stands in a box: ${mark.box}`);
    await page.route(ORIGIN + "/flows-bar", (r) => r.fulfill({ contentType: MIME[".html"], body: FLOWS_BAR }));
    await page.goto(ORIGIN + "/flows-bar", { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const flows = await page.evaluate(readEdge, "#fxSideBtn");
    for (const k of Object.keys(bar)) if (bar[k] !== flows[k]) fails.push(`the bar at ${size}: its ${k} is at ${bar[k]}, in Flows at ${flows[k]}`);
    if (tabs) { const theirs = await page.evaluate(readTabs, "#fxTabs"); for (const k of Object.keys(tabs)) if (JSON.stringify(tabs[k]) !== JSON.stringify(theirs[k])) fails.push(`the tab bar: ${k} is ${JSON.stringify(tabs[k])}, in Flows ${JSON.stringify(theirs[k])}`); }
    const theirs = await page.evaluate(readMark, "#fxSideBtn"), other = await inkOf(page, await page.screenshot({ clip: at }));
    for (const k of Object.keys(mark)) if (JSON.stringify(mark[k]) !== JSON.stringify(theirs[k])) fails.push(`the mark at ${size}: its ${k} is ${JSON.stringify(mark[k]).slice(0, 160)}, in Flows ${JSON.stringify(theirs[k]).slice(0, 160)}`);
    let sum = 0;
    for (let i = 0; i < ink.px.length; i += 4) sum += Math.abs(ink.px[i] - other.px[i]);
    if (sum / (ink.px.length / 4) > 5) fails.push(`the mark at ${size} differs from the mark of Flows by ${(sum / (ink.px.length / 4)).toFixed(1)} code values a pixel`);
    await ctx.close();
  }
  return fails;
}

const layoutRead = () => {
  const out = [], W = document.documentElement.clientWidth, H = innerHeight, box = (e) => e.getBoundingClientRect(), pill = document.querySelector(".pill"), rooms = [...pill.querySelectorAll("a")], brand = document.querySelector(".topbar__brand"), social = document.querySelector(".topbar__social");
  if (document.documentElement.scrollWidth > W + 1) out.push(`the page is ${document.documentElement.scrollWidth} wide in a window of ${W}`);
  for (const e of [brand, social, ...rooms]) { const b = box(e); if (b.left < -0.5 || b.right > W + 0.5 || b.top < -0.5 || b.bottom > H + 0.5 || !b.width) out.push(`${e.textContent || e.className} leaves the window`); }
  const coarse = matchMedia("(pointer: coarse)").matches, need = coarse ? 44 : 32;
  const reach = (e) => { const b = box(e), cx = b.left + b.width / 2, cy = b.top + b.height / 2, hit = (x, y) => { const h = document.elementFromPoint(Math.min(W - 1, Math.max(0, x)), Math.min(H - 1, Math.max(0, y))); return h && (h === e || e.contains(h)); }; const r = need / 2 - 1; return hit(cx - r, cy) && hit(cx + r, cy) && hit(cx, cy - Math.min(r, cy)) && hit(cx, cy + r); };
  for (const e of [brand, social, ...rooms]) if (!reach(e)) out.push(`${e.textContent || e.className} is smaller than ${need} px under a finger`);
  const on = rooms.filter((a) => a.getAttribute("aria-current") === "page");
  for (const a of on) { const dot = a.querySelector(".pill__here"), d = box(dot), b = box(a); if (Math.abs(d.left + d.width / 2 - b.left - b.width / 2) > 1) out.push("the point does not stand under its room"); if (d.width < 4) out.push("the point is too small to see"); }
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3 * (m[3] === undefined ? 1 : m[3]); };
  if (on.length && rooms.some((a) => a !== on[0] && lum(getComputedStyle(a).color) * 1.6 > lum(getComputedStyle(on[0]).color))) out.push("the room we are in is not lit against the others");
  for (const f of document.querySelectorAll(".site-footer")) { const b = box(f); if (W < 768 && scrollY + b.bottom > document.documentElement.scrollHeight - 49) out.push("the foot stands behind the tab bar"); }
  return out;
};

const MADE = ["/articles/", "/articles/_template/", "/nope", "/lab/panel-data-and-more/"];
async function layout(browser, { patch = null, sizes = Object.keys(SIZES), list = MADE } = {}) {
  const fails = [];
  for (const url of list) for (const size of sizes) {
    const { page, ctx, errors } = await open(browser, url, { size, patch });
    await page.waitForTimeout(150);
    for (const f of await page.evaluate(layoutRead)) fails.push(`${url} at ${size}: ${f}`);
    if (errors.length) fails.push(`${url} at ${size} threw ${errors[0]}`);
    await page.keyboard.press("Tab");
    const skip = await page.evaluate(() => { const a = document.activeElement, b = a.getBoundingClientRect(); return { cls: a.className, on: b.top >= 0 && b.height >= 44 }; });
    if (skip.cls !== "skip" || !skip.on) fails.push(`${url} at ${size}: the first Tab does not show the way past the bar`);
    await page.keyboard.press("Enter");
    if (!(await page.evaluate(() => document.activeElement && document.activeElement.id === "main"))) fails.push(`${url} at ${size}: the way past the bar does not lead to the page`);
    await ctx.close();
  }
  return fails;
}

const roomRead = () => {
  const out = [], H = innerHeight, W = innerWidth, rows = [...document.querySelectorAll(".ideas__t")].map((a) => a.getBoundingClientRect()), dots = [...document.querySelectorAll(".ol-pages a")].map((a) => a.getBoundingClientRect());
  if (rows.length && document.documentElement.scrollHeight > H + 1) out.push(`the list needs ${document.documentElement.scrollHeight - H} px more than the window has`);
  rows.forEach((b, i) => { if (i && b.top < rows[i - 1].bottom - 0.5) out.push(`titles ${i} and ${i + 1} overlap`); if (b.height < 24) out.push(`title ${i + 1} is ${b.height.toFixed(0)} px high`); });
  dots.forEach((b, i) => { const x = b.left + b.width / 2; if (x < 6 || x > W - 6) out.push(`page ${i + 1} stands outside the window`); if (i && x - dots[i - 1].left - dots[i - 1].width / 2 < 9) out.push(`pages ${i} and ${i + 1} touch`); });
  return out;
};
async function room(browser, { patch = null } = {}) {
  const fails = [];
  const now = COURSE_TOPICS.length, more = GROWN.length;
  for (const [url, size, courses] of [["/articles/", "d", now], ["/articles/", [1440, 830], now], ["/articles/", [1280, 720], now], ["/articles/", [1920, 1080], now], ["/articles/", "d", more], ["/articles/", [1440, 800], more], ["/articles/", "t", more], ["/articles/", "w", more], ["/nope", "d", more], ["/nope", "m", more], ["/nope", "s", more], ["/nope", "w", more]]) {
    const { page, ctx } = await open(browser, url, { size, patch: courses === GROWN.length ? grown(patch || {}) : patch, touch: size === "m" || size === "s" });
    await page.waitForTimeout(120);
    checks++;
    for (const f of await page.evaluate(roomRead)) fails.push(`${url} with ${courses} courses at ${size}: ${f}`);
    await ctx.close();
  }
  return fails;
}

async function outlierPage(browser, { patch = null, sizes = ["d", "m", "s", "w"] } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); }, line = LINE(), T = outlier();
  for (const size of sizes) for (const asked of ["/nope", "/lab/panel-data/", "/lab/financial-econometric/", "/lab/ordinary-least-square/"]) {
    const { page, ctx } = await open(browser, asked, { size, patch });
    await page.waitForTimeout(120);
    const { best } = T.nearest(asked, line), rest = T.left(best);
    const got = await page.evaluate(() => {
      const b = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top, r.bottom, r.left, r.right]; }, near = document.querySelector(".ol-pages .is-near a"), r = near.getBoundingClientRect(), fall = document.querySelector(".ol-fall").getBoundingClientRect(), say = document.querySelector(".ol-say").getBoundingClientRect(), last = document.querySelector(".ol-say .btns").getBoundingClientRect();
      const dots = [...document.querySelectorAll(".ol-pages a")].map((a) => { const q = a.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }), lb = document.querySelector(".ol-you p").getBoundingClientRect(), slot = document.querySelector(".ol-line"), turn = getComputedStyle(slot).rotate;
      return { lead: document.querySelector(".ol .lead").textContent, near: near.getAttribute("href"), foot: [fall.left, fall.bottom], top: fall.top, dot: [r.left + r.width / 2, r.top + r.height / 2], you: b(".ol-you b"), letters: [...document.querySelectorAll(".ol-fall i")].map((i) => [i.textContent, i.getBoundingClientRect().top + i.getBoundingClientRect().height / 2]), go: [...document.querySelectorAll(".ol .btns a")].map((a) => [a.getAttribute("href"), a.textContent]), dots, label: [lb.left, lb.right, lb.top, lb.bottom, document.querySelector(".ol-you p").textContent, [...document.querySelectorAll(".ol-you mark")].map((m) => m.textContent).join("")], textEnds: [say.right, last.bottom], turn, W: innerWidth, small: matchMedia("(pointer: coarse)").matches ? [...document.querySelectorAll(".ol-sky a, .ol-sky button")].filter((a) => getComputedStyle(a).pointerEvents !== "none").map((a) => a.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length : 0 };
    });
    const at = `${asked} at ${size}`, page0 = line[best.i];
    need(got.near === page0.href, `${at}: the beam stands on ${got.near}`);
    need(got.lead === T.said(page0.said, best).join(" "), `${at}: "${got.lead}"`);
    need(Math.hypot(got.foot[0] - got.dot[0], got.foot[1] - got.dot[1]) < 1.5, `${at}: the beam misses its page by ${Math.hypot(got.foot[0] - got.dot[0], got.foot[1] - got.dot[1]).toFixed(1)} px`);
    need(Math.hypot(got.you[0] - got.foot[0], (got.you[1] + got.you[2]) / 2 - got.top) < 1.5, `${at}: the point does not stand at the head of its beam`);
    need(got.top < got.dot[1] - 60, `${at}: the point is not far from the line`);
    need(got.letters.every(([c]) => rest.includes(c)) && got.letters.length >= Math.min(rest.length, 4), `${at}: the letters on the beam are ${got.letters.map(([c]) => c).join("")}`);
    need(got.letters.every(([, y], i, all) => !i || y - all[i - 1][1] >= 18), `${at}: two letters on the beam touch`);
    need(got.label[0] >= -0.5 && got.label[1] <= got.W + 0.5 && got.label[4] === asked, `${at}: the address leaves the window`);
    need(got.small === 0, `${at}: ${got.small} targets under a finger are smaller than 44 px`);
    need(best.wrong.length === 0 || got.label[5] === best.wrong.join(""), `${at}: the lit letters are ${got.label[5]}`);
    need(got.go[0][0] === page0.href && got.go[1][0] === "/" && got.go.every((g) => g[1].length > 6), `${at}: the ways on lead to ${got.go.map((g) => g[0])}`);
    need(got.label[2] > got.textEnds[1] - 1 || got.label[0] > got.textEnds[0] - 1 || got.W >= 1024, `${at}: the address runs through the words`);
    const [a, z] = [got.dots[0], got.dots.at(-1)], slope = (z[1] - a[1]) / (z[0] - a[0]);
    need(got.dots.every(([x, y]) => Math.abs(y - a[1] - slope * (x - a[0])) < 1), `${at}: the pages do not stand on one line`);
    need(Math.abs(Number.parseFloat(got.turn) - Math.atan(slope) * 180 / Math.PI) < 0.3, `${at}: the line leans ${got.turn}, its pages ${(Math.atan(slope) * 180 / Math.PI).toFixed(2)}`);
    await ctx.close();
  }
  const { page, ctx } = await open(browser, "/lab/panel-data/", { patch });
  const grip = await page.evaluate(() => { const a = document.querySelector(".ol-you b").getBoundingClientRect(), f = document.querySelector(".ol-fall").getBoundingClientRect(); return [a.left + 7, a.top + 7, f.height]; });
  await page.mouse.move(grip[0], grip[1]); await page.mouse.down(); await page.mouse.move(grip[0], grip[1] + grip[2] * 0.4, { steps: 4 });
  const held = await page.evaluate(() => document.querySelector(".ol-you b").getBoundingClientRect().top + 7);
  need(Math.abs(held - grip[1] - grip[2] * 0.4) < 6, `the point does not follow the hand (${held.toFixed(0)} for ${(grip[1] + grip[2] * 0.4).toFixed(0)})`);
  await page.mouse.up(); await page.waitForTimeout(700);
  need(Math.abs(await page.evaluate(() => document.querySelector(".ol-you b").getBoundingClientRect().top + 7) - grip[1]) < 1.5 && new URL(page.url()).pathname === "/lab/panel-data/", "let go on the way, the point does not return");
  await page.mouse.move(grip[0], grip[1]); await page.mouse.down(); await page.mouse.move(grip[0], grip[1] + grip[2], { steps: 4 }); await page.mouse.up();
  need(await page.waitForURL((u) => u.pathname === "/lab/panel-fixed-random-effects/", { timeout: 4000 }).then(() => true, () => false), "brought to the line, the point does not open its page");
  await ctx.close();
  const plain = await open(browser, "/nope", { patch, script: false });
  need((await plain.page.locator(".ol-pages a").count()) === lineRows().length && (await plain.page.locator(".ol .btns a").count()) === 2 && (await plain.page.locator(".ol .lead").textContent()).trim().length > 10, "without a script the page offers no way on");
  if (nameOf(browser) !== "firefox") need(await plain.page.evaluate(() => { const [a, z] = [...document.querySelectorAll(".ol-pages li")].filter((x, i, all) => !i || i === all.length - 1).map((x) => x.getBoundingClientRect()); return Math.abs(Number.parseFloat(getComputedStyle(document.querySelector(".ol-line")).rotate) - Math.atan2(z.top - a.top, z.left - a.left) * 180 / Math.PI) < 0.3; }), "without a script the line does not run through its pages");
  await plain.ctx.close();
  return fails;
}

async function reading(browser, { patch = null } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); }, T = figure();
  const { page, ctx } = await open(browser, "/articles/_template/", { patch });
  const outs = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-out]")].map((o) => [o.dataset.out, o.textContent])));
  const say = (v, d = 2) => (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(d);
  const want = (at) => { const r = T.influence([...FIX.x, at[0]], [...FIX.y, at[1]], 40); return { without: say(r.rest.slope), with: say(r.all.slope), leverage: say(r.leverage), mean: say(r.mean), cook: say(r.cook), student: say(r.student, 1), change: say(r.change) }; };
  const agree = (got, w) => Object.keys(w).every((k) => got[k] === w[k]);
  need(agree(await outs(), want([9.35, 3.1])), `the text says ${JSON.stringify(await outs())}`);
  need((await page.evaluate(() => { const by = {}; for (const o of document.querySelectorAll("[data-out]")) (by[o.dataset.out] = by[o.dataset.out] || new Set()).add(o.textContent); return Object.values(by).every((s) => s.size === 1); })), "one number is said in two ways on the page");
  await page.locator(".lv-hand").focus();
  await page.keyboard.press("ArrowUp"); await page.keyboard.press("Shift+ArrowLeft");
  need(agree(await outs(), want([8.85, 3.2])), "the sentences do not follow the point moved by the keys");
  const b = await page.locator(".lv-hand").boundingBox(), x0 = b.x + 32, y0 = b.y + 32, before = await outs();
  await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 - 300, y0 - 160, { steps: 5 }); await page.mouse.up();
  const after = await outs();
  need(after.with !== before.with && after.without === before.without, "a drag of the point does not turn the line, or turns the line without it");
  need(await page.evaluate(() => { const h = document.querySelector(".lv-hand").getBoundingClientRect(), d = document.querySelectorAll(".lv-line.is-drop")[0], s = d.ownerSVGElement.getBoundingClientRect(); return Math.hypot(s.left + Number(d.getAttribute("x1")) - h.left - 32, s.top + Number(d.getAttribute("y1")) - h.top - 32) < 1.5; }), "the beam does not start at the point");
  const width = await page.evaluate(() => { const p = document.querySelector(".prose > p"), g = document.createElement("canvas").getContext("2d"), c = getComputedStyle(p); g.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; const words = [...document.querySelectorAll(".prose > p")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" "); return p.getBoundingClientRect().width / (g.measureText(words).width / words.length); });
  need(width >= 55 && width <= 78, `a line of text holds ${width.toFixed(0)} characters`);
  const sizes = await page.evaluate(() => { const c = getComputedStyle(document.querySelector(".prose > p")); return c.fontSize + "/" + c.lineHeight; });
  need(sizes === "17px/28px", `the text is set ${sizes}`);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2)); await page.waitForTimeout(250);
  const mid = await page.evaluate(() => { const bar = document.querySelector(".read__bar").getBoundingClientRect(), room = innerHeight - 56 - 26 + 2, share = scrollY / (document.documentElement.scrollHeight - innerHeight), side = document.querySelector(".side").getBoundingClientRect(), text = document.querySelector(".prose > p").getBoundingClientRect(); return { drawn: bar.height / room, share, beside: side.left > text.right, at: document.querySelectorAll(".read__toc a[aria-current]").length, marks: document.querySelectorAll(".read__toc a").length, heads: document.querySelectorAll(".prose > h2").length }; });
  need(Math.abs(mid.drawn - mid.share) < 0.02, `the beam says ${(mid.drawn * 100).toFixed(0)} per cent read at ${(mid.share * 100).toFixed(0)}`);
  need(mid.beside, "a note does not stand in the margin on a desk");
  need(mid.at === 1 && mid.marks === mid.heads, "the sections are not marked along the beam");
  await page.evaluate(() => { const r = document.querySelector('.ref[href="#n-trace"]').getBoundingClientRect(); scrollBy(0, r.top - innerHeight * 0.42); }); await page.waitForTimeout(200);
  need(await page.evaluate(() => document.getElementById("n-trace").classList.contains("is-lit") && !document.getElementById("n-leverage").classList.contains("is-lit")), "the note of the line being read does not light");
  await ctx.close();
  const phone = await open(browser, "/articles/_template/", { size: "m", patch });
  need(await phone.page.evaluate(() => { const s = document.querySelector(".side").getBoundingClientRect(), p = document.querySelector(".prose > p").getBoundingClientRect(); return s.top >= p.bottom - 1 && s.right <= innerWidth && s.height > 20; }), "on a phone a note does not follow its paragraph");
  await phone.ctx.close();
  return fails;
}

async function ideas(browser, { patch = null } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
  const { page, ctx, asked } = await open(browser, "/articles/", { patch });
  const rows = await page.evaluate(() => [...document.querySelectorAll(".ideas__list > li")].map((li) => ({ id: li.dataset.idea, plays: [...li.querySelectorAll("[data-play]")].map((a) => a.dataset.play), hrefs: [...li.querySelectorAll("a")].map((a) => a.getAttribute("href")) })));
  need(rows.length === ideaRows().length && new Set(rows.map((r) => r.id)).size === rows.length, `${rows.length} ideas stand on the page`);
  for (const r of rows) { const t = COURSE_TOPICS.find((x) => x.id === r.id), href = t && `/lab/${t.slug}/`; need(t && r.plays.every((p) => p === r.id) && r.hrefs.every((h) => h === href || h === href + "#play") && r.hrefs.includes(href), `${r.id} leads to ${r.hrefs}`); }
  need(await page.evaluate(() => /No article is published yet\./.test(document.querySelector(".ideas__h").textContent)), "the page does not say that no article is published");
  const lit = () => page.evaluate(() => [...document.querySelectorAll(".ideas__list > li")].filter((li) => getComputedStyle(li.querySelector(".ideas__more")).visibility === "visible").map((li) => li.dataset.idea));
  await page.locator('[data-idea="did"] .ideas__t').hover(); await page.waitForTimeout(260);
  need((await lit()).join() === "did", `resting on a title lights ${await lit()}`);
  const all = await page.locator('[data-idea="did"] .ideas__t').boundingBox();
  await page.mouse.move(all.x + 20, all.y + 10); await page.mouse.move(all.x + 60, all.y + all.height + 12); await page.mouse.move(900, 700); await page.waitForTimeout(220);
  need((await lit()).join() === "did", "crossing a title on the way to the button chooses it");
  await page.locator('[data-idea="did"] .ideas__t').focus(); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(60);
  need((await lit()).join() === rows[rows.findIndex((r) => r.id === "did") + 1].id, "the arrow keys do not walk the titles");
  const films = [...new Set(asked.filter((p) => p.startsWith("/assets/js/films/")))];
  need(films.length <= 3, `films read before they were shown: ${films}`);
  await ctx.close();
  return fails;
}

async function carriesPages(browser) {
  const page = await browser.newPage(), style = "<!doctype html><style>@view-transition { navigation: auto }</style>";
  try {
    await page.route("**/*", (r) => r.fulfill({ contentType: "text/html", body: style + (r.request().url().endsWith("/two") ? "<h1>two</h1>" : '<a href="/two">one</a>') }));
    await page.addInitScript(() => addEventListener("pagereveal", (e) => { window.__carried = e.viewTransition ? "carried" : "plain"; }));
    await page.goto("https://moves.test/one", { waitUntil: "load" });
    await page.click("a");
    await page.waitForURL("**/two");
    return await page.waitForFunction(() => window.__carried, null, { polling: 100, timeout: 4000 }).then((h) => h.jsonValue(), () => "no frame");
  } finally { await page.close(); }
}

const WATCH = `(() => {
  const names = () => [...document.querySelectorAll("*")].map((e) => [getComputedStyle(e).viewTransitionName, e]).filter(([n]) => n && n !== "none").map(([n, e]) => { const b = e.getBoundingClientRect(); return [n, Math.round(b.left), Math.round(b.top), Math.round(b.width)]; });
  const keep = (k, v) => { const all = JSON.parse(localStorage.getItem("vt") || "[]"); all.push([k, v]); localStorage.setItem("vt", JSON.stringify(all)); };
  addEventListener("pagereveal", (e) => { if (e.viewTransition) { e.viewTransition.ready.then(() => keep("ran", true), (x) => keep("ran", String(x))); e.viewTransition.finished.then(() => keep("ended", true), (x) => keep("ended", String(x))); } keep("reveal", { moves: Boolean(e.viewTransition), names: names(), built: Boolean(document.querySelector("#main h1")) }); });
  addEventListener("load", () => addEventListener("pageswap", (e) => keep("swap", { moves: Boolean(e.viewTransition), names: names() })));
})()`;

async function travel(browser, size, { patch = null, motion = true, tries = 2, from = "/articles/", press = '.pill a[href="/lab/"]', to = "/lab/", keep = true } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(`${from} to ${to} at ${size}: ${msg}`); };
  const { page, ctx, errors } = await open(browser, from, { size, patch, motion, touch: false });
  try {
    await page.addInitScript(WATCH);
    await page.reload({ waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.evaluate(() => localStorage.setItem("vt", "[]"));
    await page.locator(press).first().click();
    if (!(await page.waitForURL((u) => u.pathname === to, { timeout: 15000 }).then(() => true, () => false))) { need(false, "the link does not open its page"); return fails; }
    await page.waitForFunction((moves) => { const log = JSON.parse(localStorage.getItem("vt") || "[]"), told = (k) => log.some(([x]) => x === k); return told("swap") && told("reveal") && (!moves || told("ended")); }, motion, { timeout: 5000 }).catch(() => null);
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem("vt") || "[]")), told = (k) => (log.find(([x]) => x === k) || [])[1], swap = told("swap"), reveal = told("reveal");
    if (!swap || !reveal) { need(false, "the browser never told of the change of page"); return fails; }
    if (motion && !(swap.moves && reveal.moves) && tries > 1) { await ctx.close(); return await travel(browser, size, { patch, motion, tries: tries - 1, from, press, to, keep }); }
    if (!motion) { need(!swap.moves && !reveal.moves, "it moves although less motion was asked for"); return fails; }
    need(swap.moves && reveal.moves, "the change of page is not carried");
    need(told("ran") === true && told("ended") === true, `the change of page is given up before it has run (${told("ran")}, ${told("ended")})`);
    need(errors.length === 0, "a page threw " + errors[0]);
    need(reveal.built, "the new page is shown before its title stands");
    const of = (l, n) => l.filter(([x]) => x === n);
    for (const n of size === "m" ? ["lx-bar", "lx-tabs"] : ["lx-bar"]) { const [a, b] = [of(swap.names, n), of(reveal.names, n)]; need(a.length === 1 && b.length === 1 && a[0].join() === b[0].join(), `${n} does not hold its place (${a}, ${b})`); }
    if (keep) { const [a, b] = [of(swap.names, "site-here"), of(reveal.names, "site-here")]; need(a.length === 1 && b.length === 1 && a[0].join() !== b[0].join(), `the point does not travel (${a}, ${b})`); }
  } finally { await ctx.close().catch(() => null); }
  return fails;
}

async function steady(browser, { patch = null } = {}) {
  const fails = [], { page, ctx } = await open(browser, "/articles/", { size: "d", patch, motion: true });
  await page.locator(".pill a").nth(1).evaluate((a) => { a.href = "/nope"; });
  const dark = await page.evaluate(() => { const css = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }), out = {}; const walk = (rules) => { for (const r of rules) { if (r.cssRules && r.type === CSSRule.MEDIA_RULE) { if (matchMedia(r.conditionText).matches) walk([...r.cssRules]); } else if (r.selectorText && /::view-transition-(old|new)\(lx-bar\)/.test(r.selectorText)) for (const m of r.selectorText.matchAll(/::view-transition-(old|new)\(lx-bar\)/g)) if (r.style.animationDuration) out[m[1]] = [r.style.animationDuration, r.style.animationTimingFunction].join(" "); } }; walk(css); return out; });
  checks++;
  if (!dark.old || dark.old !== dark.new || !/linear/.test(dark.old)) fails.push(`the two pictures of the bar fade by different clocks (${dark.old} and ${dark.new}), so it dims in the middle of a change`);
  await ctx.close();
  return fails;
}

const brightest = (page, shot) => page.evaluate(async (a) => { const i = await createImageBitmap(await (await fetch("data:image/png;base64," + a)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext("2d"); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let m = 0; for (let k = 0; k < d.length; k += 4) m = Math.max(m, (d[k] + d[k + 1] + d[k + 2]) / 3); return m; }, shot.toString("base64"));
async function veil(browser, { patch = null } = {}) {
  const fails = [];
  for (const [size, motion] of [["d", true], ["m", true], ["m", false]]) {
    const { page, ctx } = await open(browser, "/articles/_template/", { size, patch, motion }), [W, H] = SIZES[size];
    await page.addStyleTag({ content: ".pill a, .topbar__brand, .topbar__social, .read__bar { visibility: hidden !important; } .topbar::after { content: none !important; }" });
    for (const [name, under, y, most] of [["the bar", ".hero-t", 4, 24], ...(size === "m" ? [["the tab bar", ".prose > p", H - 46, 16]] : [])]) {
      await page.evaluate(([s, mid]) => { const b = document.querySelector(s).getBoundingClientRect(); scrollBy({ top: b.top + b.height / 2 - mid, behavior: "instant" }); }, [under, y + 20]);
      await page.waitForTimeout(400);
      const got = await brightest(page, await page.screenshot({ clip: { x: 0, y, width: W, height: 36 } }));
      checks++;
      if (got > most) fails.push(`at ${size}${motion ? "" : ", without motion,"} words pass through ${name}: the brightest pixel under it stands at ${got.toFixed(0)} of 255, not ${most}`);
    }
    await ctx.close();
  }
  return fails;
}

const COURSE = "/lab/ordinary-least-squares/";
async function under(browser, { patch = null, list = [[COURSE, true], [COURSE, false], ["/articles/_template/", true], ["/lab/", true, 16]] } = {}) {
  const fails = [];
  for (const [url, motion, from = 0] of list) {
    const { page, ctx } = await open(browser, url, { size: "m", patch, motion });
    await page.addStyleTag({ content: ".pill, .topbar__brand, .topbar__social, .read__bar { visibility: hidden !important; } .topbar::after { content: none !important; }" });
    await page.waitForTimeout(900);
    let worst = [0, 0];
    for (const top of [4, 8, 12, 16, 22, 28, 34, 40, 48, 56, 64, 80].filter((y) => y >= from)) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), top);
      await page.waitForTimeout(motion ? 60 : 260);
      const got = await brightest(page, await page.screenshot({ clip: { x: 0, y: 2, width: SIZES.m[0], height: 50 } }));
      checks++;
      if (got > worst[0]) worst = [got, top];
    }
    if (worst[0] > 24) fails.push(`${url}${motion ? "" : ", without motion"}: ${worst[1]} px down the page its words stand in the bar at ${worst[0].toFixed(0)} of 255, not 24`);
    await ctx.close();
  }
  return fails;
}

async function walk(browser, { patch = null, list = [["/articles/", "m"], ["/lab/", "m"], [COURSE, "m"], ["/articles/_template/", "m"], ["/articles/", [320, 256]]] } = {}) {
  const fails = [];
  for (const [url, size] of list) {
    const { page, ctx } = await open(browser, url, { size, patch, touch: true }), hidden = [], seen = new Set();
    await page.waitForFunction(() => [...document.querySelectorAll("a[href], button:not([disabled]), summary, input")].filter((e) => e.getClientRects().length && e.tabIndex >= 0).length >= 14, null, { timeout: 20000 }).catch(() => {});
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press("Tab");
      const at = await page.evaluate(() => { const e = document.activeElement, bar = document.querySelector(".pill"), b = e.getBoundingClientRect(); if (!e || e === document.body) return null; e.dataset.tabbed = e.dataset.tabbed || String(document.querySelectorAll("[data-tabbed]").length + 1); return { n: e.dataset.tabbed, name: (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 40), under: !e.closest(".topbar, .skip") && b.height < innerHeight / 2 ? Math.round(b.bottom - bar.getBoundingClientRect().top) : -1 }; });
      if (!at || seen.has(at.n)) break;
      seen.add(at.n);
      if (at.under > 1) hidden.push(`${at.name} (${at.under} px)`);
    }
    checks += seen.size;
    if (seen.size < 12) fails.push(`${url}: only ${seen.size} controls were reached by the Tab key`);
    if (hidden.length) fails.push(`${url} at ${Array.isArray(size) ? size.join(" by ") : size}: ${hidden.length} of ${seen.size} controls take the focus under the tab bar: ${hidden.slice(0, 4).join(", ")}`);
    await ctx.close();
  }
  return fails;
}

async function flick(browser, { patch = null, list = ["/nope", "/articles/_template/"] } = {}) {
  const fails = [];
  for (const url of list) {
    const { page, ctx } = await open(browser, url, { size: "m", patch }), cdp = await ctx.newCDPSession(page), hand = url === "/nope" ? ".ol-you button" : ".lv-hand", link = url === "/nope" ? ".ol .btns a:last-child" : ".topbar__brand";
    const send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] }), mid = (sel) => page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel);
    await page.evaluate(() => { window.__clicks = 0; document.addEventListener("click", (e) => { e.preventDefault(); window.__clicks++; }, true); window.__moves = []; addEventListener("touchmove", (e) => window.__moves.push(e.defaultPrevented), { passive: true }); });
    for (let i = 0; i < 4; i++) {
      const [x, y] = await mid(hand), away = url === "/nope" ? [0, -90] : [i % 2 ? 60 : -60, -30], tap = await mid(link);
      await send("touchStart", x, y);
      for (let k = 1; k <= 5; k++) { await send("touchMove", x + away[0] * k / 5, y + away[1] * k / 5); await page.waitForTimeout(12); }
      await send("touchEnd"); await page.waitForTimeout(100);
      await send("touchStart", ...tap); await page.waitForTimeout(20); await send("touchEnd"); await page.waitForTimeout(260);
    }
    checks += 2;
    const [got, moves] = await page.evaluate(() => [window.__clicks, window.__moves]);
    if (got !== 4) fails.push(`${url}: of four taps right after a quick drag ${got} counted`);
    if (moves.length < 4 || !moves.every(Boolean)) fails.push(`${url}: ${moves.filter((m) => !m).length} of ${moves.length} moves of a held point are left to the browser, which flings the page nobody sees`);
    await ctx.close();
  }
  return fails;
}

async function modes(browser, { patch = null } = {}) {
  const fails = [], need = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
  const ratio = () => { const probe = document.createElement("canvas").getContext("2d"), over = (c) => { probe.fillStyle = "#07080b"; probe.fillRect(0, 0, 1, 1); probe.fillStyle = c; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data, l = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * l(d[0]) + 0.7152 * l(d[1]) + 0.0722 * l(d[2]); }, r = getComputedStyle(document.documentElement), at = (n) => (over(r.getPropertyValue(n)) + 0.05) / (over("#07080b") + 0.05); return [at("--label-1"), at("--label-2"), at("--label-3")]; };
  const usual = await open(browser, "/articles/", { patch });
  need((await usual.page.evaluate(ratio)).every((r) => r >= 4.5), `the inks stand at ${(await usual.page.evaluate(ratio)).map((r) => r.toFixed(1))} to one`);
  await usual.ctx.close();
  for (const [name, o] of [["reduced transparency", { opaque: true }], ["more contrast", { contrast: "more" }]]) {
    const { page, ctx } = await open(browser, "/articles/", { patch, ...o }), r = await page.evaluate(ratio);
    need(r.every((v) => v >= 7), `under ${name} the inks stand at ${r.map((v) => v.toFixed(1))} to one`);
    need(await page.evaluate(() => getComputedStyle(document.body, "::before").backgroundImage === "none"), `under ${name} the lamp is still on`);
    await ctx.close();
  }
  const forced = await open(browser, "/nope", { patch, forced: true });
  need(await forced.page.evaluate(() => { const m = document.querySelector(".topbar__brand"), k = getComputedStyle(m, "::before"); return getComputedStyle(m).filter === "none" && k.backgroundImage === "none" && k.backgroundColor !== "rgba(0, 0, 0, 0)" && getComputedStyle(document.querySelector(".btn")).borderTopWidth === "1px"; }), "under forced colours the mark is not drawn in a colour of the system, or the button has no edge");
  const quiet = await forced.page.evaluate(() => { const q = document.querySelector(".btn--quiet"); return q ? getComputedStyle(q).borderTopWidth : "none there"; });
  need(quiet === "0px", `under forced colours a quiet button stands in a box (${quiet})`);
  await forced.ctx.close();
  return fails;
}

const CSS = "assets/css/site.css", READ = "assets/css/site-read.css";
const WRONG = {
  bar: [["a page that begins a pixel further in", { [CSS]: [["@media (min-width: 768px) { :root { --gutter: 28px;", "@media (min-width: 768px) { :root { --gutter: 29px;"]] }], ["a letter inside its box", { [CSS]: [["  margin-left: calc(var(--eps-box) * -0.27);\n", ""]] }], ["the tile again", { [CSS]: [["  border-radius: 9px;\n  color: var(--label-1);", "  border-radius: 9px;\n  background: var(--surface-2);\n  color: var(--label-1);"]] }], ["a letter without light", { [CSS]: [["  background: radial-gradient(closest-side, var(--label-1) 30%, transparent) 115% 150%", "  background: var(--label-1);\n  --was: radial-gradient(closest-side, var(--label-1) 30%, transparent) 115% 150%"]] }]],
  layout: [["a tab bar trapped in the bar", { [CSS]: [["  height: calc(var(--bar-h) + var(--safe-t));\n  padding: var(--safe-t)", "  height: calc(var(--bar-h) + var(--safe-t));\n  transform: translateZ(0);\n  padding: var(--safe-t)"]] }], ["a point nobody sees", { [CSS]: [["  width: 5px;\n  height: 5px;\n  margin-left: -2.5px;", "  width: 2px;\n  height: 2px;\n  margin-left: -1px;"]] }], ["a foot behind the tab bar", { [CSS]: [["  body { padding-bottom: var(--foot-room); }\n", ""]] }], ["rooms too low for a finger", { [CSS]: [["gap: 5px; height: auto; min-height: 44px; padding: 0;", "gap: 1px; height: 20px; min-height: 0; padding: 0;"]] }]],
  room: [["rows that do not shrink", { [READ]: [["--row: clamp(28px, calc((100svh - 290px - 5.4vw) / var(--ideas)), 76px);", "--row: clamp(38px, 5.1svh, 64px);"]] }], ["pages at a fixed step", { [READ]: [["--dx: calc(54cqw / (var(--pages) - 1));", "--dx: 2.45cqw;"]] }]],
  outlier: [["a beam beside its page", { [READ]: [[".ol-fall { position: absolute; left: var(--px);", ".ol-fall { position: absolute; left: calc(var(--px) + 6px);"]] }], ["a line that leans too much", { [READ]: [["--turn: atan2(calc(-1 * var(--dy)), var(--dx));", "--turn: atan2(calc(-1.2 * var(--dy)), var(--dx));"]] }], ["pages too close for a finger", { [READ]: [["@media (pointer: coarse) { .ol-pages a { pointer-events: none; } ", "@media (pointer: coarse) { "]] }], ["a line turned too far by the script", { "assets/js/outlier.js": [["Math.atan2(z.top - a.top, z.left - a.left)", "Math.atan2(1.2 * (z.top - a.top), z.left - a.left)"]] }], ["an address that runs out of the window", { "assets/js/outlier.js": [["if (over > 0) label.style.left", "if (over > 9999) label.style.left"]] }], ["a point that stays where it is let go", { "assets/js/outlier.js": [["    root.dataset.free = \"1\";\n    pull(0);", "    root.dataset.free = \"1\";"]] }]],
  reading: [["a number typed into the text", { "articles/_template/index.html": [["Without it the slope is <output data-out=\"without\"></output>.", "Without it the slope is <output data-out=\"without\">0.6</output>."], ["src=\"/assets/js/read-figure.js", "src=\"/assets/js/none.js"]] }], ["text as wide as the window", { [READ]: [[".read { --text: 544px;", ".read { --text: 760px;"]] }], ["a beam that starts half read", { [READ]: [["@keyframes read-down { from { transform: scaleY(0); }", "@keyframes read-down { from { transform: scaleY(0.5); }"]] }], ["the furthest note lights", { "assets/js/read.js": [["if (d < least) { least = d; best = x; }", "if (d > 1) { best = notes[0]; }"]] }]],
  ideas: [["a title that leads elsewhere", { "articles/index.html": [['<a class="ideas__t" href="/lab/logit-probit/#play" data-play="logit">', '<a class="ideas__t" href="/lab/logit/#play" data-play="logit">']] }], ["every title crossed is chosen", { "assets/js/ideas.js": [["const STAY = 90;", "const STAY = 0;"]] }]],
  travel: [["no leave in the head", { "articles/index.html": [[S.MOVE, ""]] }], ["a point without a name", { [CSS]: [["  .pill__here { view-transition-name: site-here; }\n", ""]] }], ["a bar without a name", { [CSS]: [["  .topbar { view-transition-name: lx-bar; }\n", ""]] }]],
  steady: [["two clocks", { [CSS]: [["::view-transition-old(lx-bar), ::view-transition-new(lx-bar), ::view-transition-old(lx-tabs), ::view-transition-new(lx-tabs) { animation-duration: 240ms; animation-timing-function: linear; }", "::view-transition-old(lx-bar) { animation-duration: 120ms; } ::view-transition-new(lx-bar) { animation-duration: 240ms; }"]] }]],
  veil: [["a bar that counts on its blur", { [CSS]: [["  .topbar { view-transition-name: lx-bar; }\n  .topbar::before { background: var(--lx-void); }\n", "  .topbar { view-transition-name: lx-bar; }\n"]] }], ["a tab bar that counts on its blur", { [CSS]: [["    background: var(--lx-void);\n    box-shadow: inset 0 1px 0 var(--sep-strong);", "    background: var(--mat-side);\n    backdrop-filter: blur(16px) saturate(1.8);\n    box-shadow: inset 0 1px 0 var(--sep-strong);"]] }]],
  under: [["a bar whose ground fades behind its own letters", { [CSS]: [["  -webkit-mask-image: linear-gradient(#000 calc(100% - 18px), transparent);\n  mask-image: linear-gradient(#000 calc(100% - 18px), transparent);", "  -webkit-mask-image: linear-gradient(#000 40%, transparent);\n  mask-image: linear-gradient(#000 40%, transparent);"]] }], ["a bar that takes a third of a screen to close", { [CSS]: [["animation-range: 0 16px;", "animation-range: 0 280px;"]] }]],
  walk: [["no room kept above the tab bar", { [CSS]: [["  scroll-padding-bottom: calc(var(--foot-room) * 1.2);\n", ""]] }]],
  flick: [["a drag that eats the next tap", { "assets/js/outlier.js": [["  hand.addEventListener(\"touchmove\", (e) => { if (from) e.preventDefault(); }, { passive: false });\n", ""]] }], ["a figure that eats the next tap", { "assets/js/read-figure.js": [["  hand.addEventListener(\"touchmove\", (e) => { if (held) e.preventDefault(); }, { passive: false });\n", ""]] }]],
  modes: [["quiet ink too quiet", { [CSS]: [["--lx-ink-3: rgba(224, 230, 243, 0.76);", "--lx-ink-3: rgba(224, 230, 243, 0.5);"]] }], ["a box round a quiet button", { [CSS]: [["  .btn--quiet { border: 0; }", "  .btn--quiet { border-color: transparent; }"]] }]],
};

if (wanted("markup")) markup();
if (wanted("sheet")) { sheet(); icons(); }
if (wanted("line")) { notFound(); lists(); }
if (wanted("statistics")) statistics();
const run = { bar: sameBar, layout, room, outlier: outlierPage, reading, ideas, flick, veil, under, walk, modes };
const ENGINES = (process.env.SHELL_ENGINES || "").split(",").filter(Boolean);
const parts = ["bar", "layout", "room", "outlier", "reading", "ideas", "flick", "veil", "under", "walk", "modes", "travel"].filter(wanted), plants = !only.includes("noplants");
if (parts.length) {
  const browser = await launch();
  try {
    const WORDS = { veil: "NO WORD STANDS BEHIND THE BAR WITH MOTION ON, NOR EVER BEHIND THE TAB BAR: a named bar blurs nothing, so its ground is solid", under: "ON A PHONE NO WORD OF THE PAGE STANDS IN THE BAR, HOWEVER LITTLE THE PAGE HAS MOVED", walk: "THE TAB KEY NEVER LANDS ON A CONTROL UNDER THE TAB BAR", flick: "A TAP RIGHT AFTER A QUICK DRAG OF THE POINT COUNTS, ON BOTH PAGES WHOSE POINT CAN BE TAKEN", room: "THE LISTS HAVE ROOM FOR SIXTEEN COURSES: THE IDEAS FIT ONE SCREEN AND EVERY PAGE STANDS ON THE LINE INSIDE THE WINDOW", bar: "THE MARK STANDS WHERE THE PAGE BEGINS, LIT FROM ITS FOOT, IN NO BOX, AND THE BAR AND THE TAB BAR ARE FLOWS' OWN TO THE PIXEL", layout: "AT SIX WIDTHS NOTHING LEAVES THE WINDOW, EVERY ROOM IS A FULL TARGET AND THE FIRST TAB LEADS PAST THE BAR", outlier: "THE POINT STANDS OVER ITS PAGE, THE BEAM IS MADE OF THE LETTERS THAT DO NOT FIT, AND THE HAND CAN BRING IT HOME", reading: "THE READING PAGE SAYS WHAT ITS FIGURE SHOWS, LIGHTS THE NOTE BEING READ AND KEEPS THE READER'S PLACE", ideas: "TWELVE IDEAS LEAD WHERE THEY SAY AND ONE PICTURE IS SHOWN AT A TIME", modes: "THE DISPLAY MODES ARE KEPT" };
    const SMALL = { layout: { sizes: ["m"], list: ["/articles/"] }, bar: { sizes: ["d"] }, outlier: { sizes: ["m"] }, under: { list: [[COURSE, true]] }, walk: { list: [["/articles/", "m"]] } };
    for (const part of parts) {
      if (!run[part]) continue;
      eq(await run[part](browser), [], WORDS[part]);
      if (plants) for (const [title, patch] of WRONG[part] || []) { let fails; try { fails = await run[part](browser, { ...(SMALL[part] || {}), patch }); } catch (e) { if (/anchor|must change/.test(String(e))) throw e; fails = [String(e)]; } caught(`${part}: ${title}`, fails); }
    }
  } finally { await browser.close(); }
  if (parts.includes("travel")) {
    const moving = await launch(walking());
    try {
      eq(await carriesPages(moving), "carried", `Chromium ${moving.version()} carries a bare page to the next one`);
      for (const size of ["d", "m"]) {
        eq(await travel(moving, size, { from: "/articles/_template/", press: ".read__end a", to: "/articles/", keep: false }), [], "INSIDE A ROOM THE BAR HOLDS ITS PLACE AND THE PAGE CHANGES UNDER IT");
        eq(await travel(moving, size, { from: "/nope", press: '.pill a[href="/articles/"]', to: "/articles/" }), [], "FROM A WRONG ADDRESS THE POINT FLIES HOME INTO THE BAR");
      }
      eq(await travel(moving, "d", { motion: false, from: "/nope", press: '.pill a[href="/articles/"]', to: "/articles/" }), [], "UNDER REDUCED MOTION THE PAGE SIMPLY CHANGES");
      eq(await steady(moving), [], "THE BAR DOES NOT DIM WHILE A PAGE CHANGES");
      if (plants) {
        for (const [title, patch] of WRONG.travel) caught("travel: " + title, await travel(moving, "d", { patch, from: "/nope", press: '.pill a[href="/articles/"]', to: "/articles/" }));
        for (const [title, patch] of WRONG.steady) caught("steady: " + title, await steady(moving, { patch }));
      }
    } finally { await moving.close(); }
  }
}
for (const name of ENGINES) {
  const other = await (await import("playwright"))[name].launch();
  try {
    for (const part of ["layout", "room", "outlier", "reading", "ideas"].filter(wanted)) eq(await run[part](other), [], `${name} ${other.version()}, ${part}: THE SAME PAGE IN EVERY ENGINE`);
    console.log(`  ${name} ${other.version()}: the shell's pages hold`);
  } finally { await other.close(); }
}
checks++;
assert.deepEqual(missed, [], "EVERY PLANTED WRONG BUILD FAILS");
console.log(`✓ site-shell-render: ${checks} checks, ${planted} planted wrong builds caught, ${PENDING.length} pages still to come`);
