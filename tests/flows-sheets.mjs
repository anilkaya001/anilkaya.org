import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as B from "../scripts/build-flows-sheets.mjs";
import { DESIGN_PAGES, designPageOf, sheetShell } from "../shared/flows-pages.js";
import { sheetsOn } from "../server/routes/flows-pages.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "scripts/build-flows-sheets.mjs"), "utf8");
let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const ok = (x, m) => { assert.ok(x, m); checks++; };

const flat = (css) => css.replace(/\s+/g, " ").replace(/\s*([{};:,>])\s*/g, "$1").trim();
const vocab = (mod, text, page = "home") => mod.vocabularyOf([text], { page, fixed: mod.FIXED });
const cut = (mod, css, text, page) => flat(mod.compile([css], vocab(mod, text, page)).text);

const RULES = [
  ["a class the page never names goes", ".seen { color: red; } .gone { color: blue; }", '<i class="seen">', ".seen{color:red;}"],
  ["one dead selector leaves its neighbour", ".gone, .seen { color: red; }", '<i class="seen">', ".seen{color:red;}"],
  ["a class joined to a stem stays", ".hm-tide { color: red; } .hx-tide { color: blue; }", 'x.className = "hm-" + k', ".hm-tide{color:red;}"],
  ["a class written in a template stays", ".is-long { color: red; } .has-long { color: blue; }", "`a is-${side}`", ".is-long{color:red;}"],
  ["a class that ends in a joined tail stays", ".long-row { color: red; } .long-cell { color: blue; }", 'k + "-row"', ".long-row{color:red;}"],
  ["a stem of two letters names only what a capital or a figure continues", ".sp12 { color: red; } .spare { color: blue; }", '"sp" + n', ".sp12{color:red;}"],
  ["an id is a name like a class", "#here { color: red; } #gone { color: blue; }", '<p id="here">', "#here{color:red;}"],
  ["a data attribute set through dataset stays", "[data-on-top] { color: red; } [data-off-top] { color: blue; }", "x.dataset.onTop = 1", "[data-on-top]{color:red;}"],
  ["an attribute the browser owns stays", '[aria-current="page"] { color: red; } [open] { color: blue; }', "", '[aria-current="page"]{color:red;}[open]{color:blue;}'],
  ["a list with one live member stays", ":is(.gone, .seen) b { color: red; } :is(.gone, .lost) b { color: blue; }", '<i class="seen">', ":is(.gone,.seen) b{color:red;}"],
  ["an exception never decides by itself", "i:not(.gone) { color: red; }", "", "i:not(.gone){color:red;}"],
  ["a rule for another page goes", '.flows-body[data-flows-page="home"] b { color: red; } .flows-body[data-flows-page="desk"] b { color: blue; }', '<body class="flows-body">', '.flows-body[data-flows-page="home"] b{color:red;}'],
  ["a rule for the closed design goes", '.flows-body:not([data-design="2"]) b { color: red; } .flows-body[data-design="2"] b { color: blue; }', '<body class="flows-body">', '.flows-body[data-design="2"] b{color:blue;}'],
  ["an exception off the body is not the design's", '.seen:not([data-design="2"]) { color: red; }', '<i class="seen">', '.seen:not([data-design="2"]){color:red;}'],
  ["a query that loses its rules goes", "@media (width < 9px) { .gone { color: red; } } @media (width > 9px) { .seen { color: blue; } }", '<i class="seen">', "@media (width > 9px){.seen{color:blue;}}"],
  ["a nested rule is read the same way", ".seen { color: red; .gone & { color: blue; } & .seen { color: green; } }", '<i class="seen">', ".seen{color:red;& .seen{color:green;}}"],
  ["a scope keeps its prelude", "@scope (.seen) to (svg > *) { .gone { color: red; } .seen { color: blue; } }", '<i class="seen">', "@scope (.seen) to (svg > *){.seen{color:blue;}}"],
  ["a later line of one rule wins and the first goes", ".seen { color: red; margin: 0; } .seen { color: blue; }", '<i class="seen">', ".seen{margin:0;}.seen{color:blue;}"],
  ["an important line and a plain one are two", ".seen { color: red !important; } .seen { color: blue; }", '<i class="seen">', ".seen{color:red !important;}.seen{color:blue;}"],
  ["a fallback before a newer form stays", ".seen { color: red; color: oklch(60% 0.1 20); }", '<i class="seen">', ".seen{color:red;color:oklch(60% 0.1 20);}"],
  ["the same rule under a query is another rule", ".seen { color: red; } @media print { .seen { color: blue; } }", '<i class="seen">', ".seen{color:red;}@media print{.seen{color:blue;}}"],
  ["a variable nobody reads goes, and what only it read goes with it", ":root { --a: 1px; --b: var(--c); --c: 2px; } b { margin: var(--a); }", "", ":root{--a:1px;}b{margin:var(--a);}"],
  ["a variable a script reads stays", ":root { --a: 1px; --b: 2px; }", 'getPropertyValue("--b")', ":root{--b:2px;}"],
  ["a variable a script joins stays", ":root { --rank-1: 1px; --rate-1: 2px; }", 'x + "var(--rank-" + n', ":root{--rank-1:1px;}"],
  ["a motion no rule plays goes", "@keyframes a { to { opacity: 0; } } @keyframes b { to { opacity: 1; } } b { animation: a 1s; }", "", "@keyframes a{to{opacity:0;}}b{animation:a 1s;}"],
  ["a registered property follows its variable", '@property --a { syntax: "*"; inherits: false; } @property --b { syntax: "*"; inherits: false; } b { margin: var(--a); }', "", '@property --a{syntax:"*";inherits:false;}b{margin:var(--a);}'],
  ["a font stays", '@font-face { font-family: "A"; src: url("/a.woff2"); }', "", '@font-face{font-family:"A";src:url("/a.woff2");}'],
  ["a picture in a line keeps its marks", 'i { background: url("data:image/svg+xml;base64,a,b;c{}") 0 0 / 1px, none; }', "", 'i{background:url("data:image/svg+xml;base64,a,b;c{}") 0 0 / 1px,none;}'],
  ["a surface the kit only names in passing goes", ".seen { color: red; } .gone { color: blue; }", 'const ACROSS = ".gone, .seen"; <i class="seen">', ".seen{color:red;}"],
  ["a bare address keeps its marks", "i { background: url(data:image/png;base64,ab==); }", "", "i{background:url(data:image/png;base64,ab==);}"],
];

const battery = (mod) => RULES.filter(([, css, text, want]) => { try { return cut(mod, css, text) !== flat(want); } catch { return true; } }).map(([name]) => name);
for (const [name, css, text, want] of RULES) eq(cut(B, css, text), flat(want), name);

{
  const css = '.a{content:"}";color:red;}@media (min-width:1px){.b:is(.c,.d)>i::after{content:"a;b";}}@import "x";';
  eq(flat(B.printSheet(B.parseSheet(css))), flat(css), "a sheet read and written again is the same sheet");
  assert.throws(() => B.parseSheet(".a { color: red;"), /unclosed/); checks++;
  eq(B.splitTop(':is(.a, .b) c, d[x="1,2"], e'), [":is(.a, .b) c", 'd[x="1,2"]', "e"], "a list splits at its own commas alone");
}

{
  const late = B.namesIn(B.parseSheet("b { color: var(--late); animation: glide 1s; } @media (width > 1px) { i { margin: var(--deep, 0); } }"));
  eq(["--late", "glide", "--deep"].every((n) => late.has(n)), true, "a sheet that loads later names what it needs");
}

const pages = await B.pagesOf();
{
  eq([...pages.keys()].sort(), [...DESIGN_PAGES].filter((p) => p !== "unusual" && p !== "ask" && p !== "track" && p !== "history" || pages.has(p)).sort(), "every page of the design is rendered by its own route");
  const all = [...pages.values()].flat().join("\n");
  const said = new Set(all.match(/[A-Za-z_][\w-]*/g));
  const modules = ["shared/flows-pages.js", ...readdirSync(path.join(ROOT, "shared")).filter((f) => /^flows-page-.*\.js$/.test(f)).map((f) => "shared/" + f)];
  const lost = new Set();
  for (const f of modules) for (const m of readFileSync(path.join(ROOT, f), "utf8").matchAll(/class=\\?["']([^"'\\]*)/g))
    for (const w of m[1].replace(/\$\{[^}]*\}?/g, " ").split(/\s+/)) if (/^[A-Za-z_][\w-]*[\w]$/.test(w) && !said.has(w)) lost.add(w);
  const OLD = /^(hm-(ask|big|big-c|big-v|body|count|cw|hero.*|mod|seg|spine|when)|cc-(bear|bull)|fd-.*|fl-(pre|pre-l|pre-n|skel|t|tile|tile-n)|fn-card|flows-lede|is-slot|orc-band|ui-enter|ui-num|const|export|function|typeof|DESIGN_GROUND|c|g|h|is)$/;
  eq([...lost].filter((w) => !OLD.test(w)).sort(), [], "every class the page modules write is seen in some state of some page");
}

ok(B.PASSING.test(readFileSync(path.join(ROOT, "assets/js/flows-lux.js"), "utf8")), "the kit still lists the surfaces a finger drags sideways");
const { files, notes } = await B.buildSheets();
{
  const dir = path.join(ROOT, B.SHEETS_DIR);
  eq(readdirSync(dir).sort(), [...files.keys()].map((f) => path.basename(f)).sort(), "one sheet a page, and no other");
  for (const [name, css] of files) ok(existsSync(path.join(ROOT, name)) && readFileSync(path.join(ROOT, name), "utf8") === css, `${name} is what the builder writes: run node scripts/build-flows-sheets.mjs`);
  for (const n of notes) {
    ok(n.to < n.from * 0.75, `${n.page}: the page's own sheet is under three quarters of its sources (${n.to} of ${n.from})`);
    const text = files.get(`${B.SHEETS_DIR}/${n.page}.css`);
    ok(!/\/\*/.test(text), `${n.page}: no comment is served`);
    ok(text.includes("@font-face"), `${n.page}: the fonts travel with the page`);
    const asks = [...text.matchAll(/url\("?(\/assets\/[^")]+)"?\)/g)].map((m) => m[1]);
    ok(asks.every((u) => existsSync(path.join(ROOT, u.replace(/[?#].*$/, "")))), `${n.page}: every file the sheet asks for exists`);
  }
}

{
  for (const [page, htmls] of pages) for (const html of htmls) {
    const on = sheetShell(html, true), links = B.sheetsOf(on);
    eq(links, [`/assets/css/pages/${page}.css`], `${page}: one sheet is linked`);
    eq(sheetShell(html, false), html, `${page}: with the switch off nothing changes`);
    eq(sheetShell(on, true), on, `${page}: applying it twice changes nothing`);
    const held = B.sheetsOf(html), later = [...on.matchAll(/ data-css="([^"]*)"/g)].flatMap((m) => m[1].split(" ")).map((u) => u.replace(/\?.*$/, ""));
    eq(later.filter((u) => held.includes(u)), [], `${page}: no sheet the page holds is asked for again`);
    const was = [...html.matchAll(/ data-css="([^"]*)"/g)].flatMap((m) => m[1].split(" ")).map((u) => u.replace(/\?.*$/, ""));
    eq(was.filter((u) => !held.includes(u)), later, `${page}: every other sheet is still asked for`);
    const bare = (x) => x.replace(/<link rel="stylesheet"[^>]*>\n?/g, "").replace(/ data-css="[^"]*"/g, "");
    eq(bare(on), bare(html), `${page}: nothing else of the page moves`);
  }
  eq(sheetShell('<body class="flows-body" data-flows-page="home">', true), '<body class="flows-body" data-flows-page="home">', "a page of the closed design keeps its sheets");
  eq([undefined, "", "on", "off", "built", " Built "].map((x) => sheetsOn({ FLOWS_SHEETS: x })), [false, false, false, false, true, true], "only the word built turns it on");
  ok(designPageOf([...pages.values()][0][0]).length > 0, "a page says which page it is");
}

const PLANTS = [
  ["a joined stem is forgotten", 'return words.has(name) || words.has(camel(name.slice(5))) || known(name);', "return words.has(name) || words.has(camel(name.slice(5)));", "for (const m of text.matchAll(/([A-Za-z_][\\w-]*)(?:[\"'`]\\s*\\+|\\$\\{)/g)) prefixes.add(m[1]);", ""],
  ["a joined tail is forgotten", "if (m[1].length > 1) suffixes.add(m[1]);", ""],
  ["a surface named in passing stays", 'const text = raw.replace(PASSING, "");', "const text = raw;"],
  ["a stem of two letters names everything", "&& /^[\\dA-Z]/.test(name.slice(p.length))", ""],
  ["the first dead selector takes the whole rule", "const kept = splitTop(n.sel).filter((x) => canMatch(x, vocab));", "const kept = splitTop(n.sel).every((x) => canMatch(x, vocab)) ? splitTop(n.sel) : [];"],
  ["a list needs every member", "!splitTop(inner).some((x) => canMatch(x, vocab))) return false;\n        if (pseudo === \"has\"", "!splitTop(inner).every((x) => canMatch(x, vocab))) return false;\n        if (pseudo === \"has\""],
  ["an exception decides by itself", 'if (pseudo === "not" && body && splitTop(inner).some((x) => constant(x, vocab))) return false;', 'if (pseudo === "not" && splitTop(inner).some((x) => !canMatch(x, vocab))) return false;'],
  ["the design's exception is read off the body too", 'pseudo === "not" && body && splitTop', 'pseudo === "not" && splitTop'],
  ["another page's rule stays", 'if (name === "data-flows-page" && m[2] === "=") return value === page;', ""],
  ["a query's rule overrides the plain one", 'visit(n.body, where + "|@" + n.name + " " + n.prelude, f);', "visit(n.body, where, f);"],
  ["an important line falls to a plain one", 'last.set(key + "|" + d.prop + (/!\\s*important$/.test(d.value) ? "!" : ""),', 'last.set(key + "|" + d.prop,', 'last.get(key + "|" + d.prop + (/!\\s*important$/.test(d.value) ? "!" : ""))', 'last.get(key + "|" + d.prop)'],
  ["a fallback goes", "|| (end.fresh && end.text !== d.value)", ""],
  ["the first line wins", "if (end.at === mine ||", "if (end.at !== mine ||"],
  ["the variables of a script go", "const uses = new Set(vocab.props), frames = new Set();", "const uses = new Set(), frames = new Set();"],
  ["the joined variables of a script go", "|| vocab.propPrefixes.some((p) => p.length > 2 && prop.startsWith(p));", ";"],
  ["a chain of unread variables stays", "    if (!cut) return list;", "    return list;"],
  ["every motion goes", "if (!frames.has(id) && !vocab.words.has(id))", "if (!vocab.words.has(id))"],
  ["the fonts go", 'if (n.t === "at" && n.name === "font-face") return true;', 'if (n.t === "at" && n.name === "font-face") return false;'],
  ["a picture's marks end the line", 'if (depth > 0) { i++; continue; }', ""],
];
{
  const loadable = SOURCE.replace('path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")', JSON.stringify(ROOT)).replace(/if \(process\.argv\[1\][^]*$/, "");
  ok(loadable !== SOURCE, "the builder can be read as a copy");
  const load = (src) => import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
  eq(battery(await load(loadable)), [], "the copy without a plant passes every rule");
  for (const [name, ...swaps] of PLANTS) {
    let src = loadable;
    for (let i = 0; i < swaps.length; i += 2) { eq(src.split(swaps[i]).length, 2, `PLANT "${name}": its anchor stands once`); src = src.replace(swaps[i], () => swaps[i + 1]); }
    const caught = battery(await load(src));
    ok(caught.length > 0, `PLANTED WRONG BUILD "${name}" passes every rule`);
  }
}

console.log(`flows-sheets: ${checks} checks, ${files.size} pages, ${PLANTS.length} planted wrong builds caught`);
