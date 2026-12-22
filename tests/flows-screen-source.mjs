import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as PAGES from "../shared/flows-pages.js";
import { SCREEN_DEFER, SCREEN_DESCRIPTION, SCREEN_SCRIPTS } from "../shared/flows-page-screen.js";
import { parseQuery } from "../shared/flows-screen-query.js";
import { MEASURES, NOT_OFFERED, SCREEN_GROUPS } from "../shared/flows-screen-measures.js";
import { NAMED_SCREENS } from "../shared/flows-screen-named.js";
import { htmlToText, lintText } from "./lib/copy-lint.mjs";
import { nullAppends } from "./lib/member-null-guard.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const OWN = ["assets/js/flows-screen.js", "assets/js/flows-screen-rail.js", "assets/js/flows-screen-table.js", "assets/js/flows-screen-peek.js", "assets/js/flows-screen-scatter.js"];
const SHEET = "assets/css/flows-lux-screen.css", PAGE = "shared/flows-page-screen.js";
const ASKED = ["/api/flows/lk?k=strips", "/api/flows/relations", "/api/flows/universe", "/api/flows/universe-prev", "/api/flows/universe-x"];
const SIZES = new Set(["11px", "12px", "13px", "15px", "16px", "20px"]), SMALL = /^(?:50%|2px|3px|1\.5px|3\.5px)$/;

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const COLOUR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/gi;
const literals = (js) => [...js.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
const sentences = (js) => literals(js).filter((t) => /^[A-Z\u201c]/.test(t) && /[a-z] [a-z]/i.test(t) && !/[<>]/.test(t)).map((t) => t.replace(/\$\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, "9"));

export function scriptFaults(js) {
  const out = [];
  for (const [rule, re] of [
    ["storage", /\b(?:localStorage|sessionStorage|indexedDB|IEWTStorage)\b/g],
    ["markup", /\b(?:innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|DOMParser)\b|document\.write/g],
    ["code", /\beval\(|\bnew Function\b|\bimport\(/g],
    ["post", /\bmethod\s*:|\bsendBeacon\b|\bXMLHttpRequest\b|\bWebSocket\b/g],
    ["colour", COLOUR],
    ["zone", /toLocale(?:Date|Time)?String|Intl\.DateTimeFormat|getHours\(|getTimezoneOffset/g],
  ]) for (const m of js.matchAll(re)) out.push(`${rule}: ${m[0]}`);
  for (const n of nullAppends(js)) out.push(`a null is put on the page: ${JSON.stringify(n).slice(0, 80)}`);
  if (!/^\(\(\) => \{\n {2}"use strict";\n/.test(js)) out.push("not a strict closure");
  return out;
}

export function sheetFaults(css) {
  const out = [];
  for (const m of css.matchAll(COLOUR)) out.push(`colour: ${m[0]}`);
  if (/!important/.test(css)) out.push("!important");
  for (const m of css.matchAll(/border(?:-\w+)*-radius:\s*([^;}]+)/g)) if (!/^var\(--lx-r(?:-ctl|-cell)?\)$/.test(m[1].trim()) && !SMALL.test(m[1].trim())) out.push("a radius of its own: " + m[1].trim());
  for (const [, who, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (!/\.ui-g\b/.test(who)) for (const m of body.matchAll(/(?<![\w-])font(?:-size)?\s*:\s*([^;}]+)/g)) for (const [size] of m[1].matchAll(/[\d.]+(?:px|rem|em|pt)\b/g)) if (!SIZES.has(size)) out.push(`type off the scale: ${m[1].trim()}`);
  for (const m of css.matchAll(/(?<![\w-])(?:animation|transition)\s*:\s*([^;}]+)/g)) if (m[1].trim() !== "none" && !/prefers-reduced-motion: no-preference\)[^@]*$/.test(css.slice(0, m.index))) out.push(`motion without asking: ${m[1].trim()}`);
  return out;
}

const texts = (js, html) => [...sentences(js), ...(html ? [htmlToText(html)] : [])];
export const copyFaults = (list) => list.flatMap((t) => lintText(t)).filter((x) => x.rule !== "stance").map((x) => `${x.rule}: ${x.sentence.trim().slice(0, 60)}`);

const source = Object.fromEntries([...OWN, SHEET, PAGE].map((f) => [f, read(f)]));
const html = PAGES.FLOWS_PAGES.screenPage({ username: "test" });
const main = html.slice(html.indexOf('<div class="sc" id="sc"'), html.indexOf("</main>"));

for (const f of OWN) eq(scriptFaults(source[f]), [], f);
eq(sheetFaults(source[SHEET]), [], SHEET);
eq([...new Set(OWN.flatMap((f) => [...source[f].matchAll(/\bfetch\(\s*("[^"]*"|`[^`]*`|[^,)]+)/g)].map((m) => m[1].replace(/^"|"$/g, ""))))].sort(), ASKED, "the page reads five stored rows and nothing else");
eq(OWN.flatMap((f) => [...source[f].matchAll(/document\.cookie\s*=/g)]).length, 1, "one cookie is written, in one place");
ok(OWN.every((f) => !/\bwindow\.(?!FlowsUI\b|matchMedia\b|devicePixelRatio\b|requestIdleCallback\b|addEventListener\b|innerHeight\b|innerWidth\b)\w+/.test(source[f])), "and no global of its own");

eq(copyFaults([...OWN, PAGE].flatMap((f) => texts(source[f]))), [], "every sentence of the page's files is short and plain");
eq(copyFaults([main, SCREEN_DESCRIPTION, ...MEASURES.flatMap((m) => [m.def, m.sub]), ...NAMED_SCREENS.map((s) => s.why), ...NOT_OFFERED.map(([n, why]) => `${n}: ${why}.`)].map((t) => (t === main ? htmlToText(t) : t))), [], "so is every one the page is served with");
const RESTS_ON = {
  chg: [/previous close/], mv: [/without its sign/], ivp: [/own past year|past year/, /from the feed/], ivr: [/lowest and highest of the past year/, /0 its low, 100 its high/], vrp: [/less a month's realised/], rv20: [/21 daily moves/, /annualised/], iv30: [/30 days out/, /annualised/],
  im5: [/half the time/, /5 days out/], im30: [/half the time/, /30 days out/], ts: [/30-day over 90-day/], fs: [/7-day over 30-day/], tilt: [/Calls bought and puts sold, less the reverse/, /bullish up/], secDiv: [/less that of its sector/],
  dDelta: [/daily share volume/], dVega: [/daily dollar volume/], gexAdv: [/1% move/, /daily dollar volume/, /dealers long calls, short puts/], dex: [/1% move/, /no convention for its sign/], vanna: [/1% move/, /no convention for its sign/],
  ed: [/from the nightly session/, /nearer session when the report's hour is not stated/], erq: [/over the moves options had priced/, /12 quarters/], insd: [/buys less sells/, /three months/], ins3m: [/buys less sells/, /shares outstanding/],
  skew: [/25-delta put less the call/, /30 days/], vov: [/day to day, annualised/], spr: [/Median quoted spread/, /mid price/, /read after the close/], sig: [/past year/], f2: [/last 252/, /2 typical days/], f3: [/last 252/, /3 typical days/],
};
const unsaid = (list) => list.flatMap((m) => { const all = [m.sub, m.def, m.note].filter(Boolean).join(" "); return (RESTS_ON[m.k] || []).filter((re) => !re.test(all)).map((re) => `${m.k} does not say ${re.source}`); });
ok(Object.keys(RESTS_ON).every((k) => MEASURES.some((m) => m.k === k)), "every measure held to its words exists");
eq(unsaid(MEASURES), [], "a measure says the window, the base and the convention it rests on");
const nouns = [...OWN, PAGE].flatMap((f) => literals(source[f])).filter((t) => /\b(?:unusual ?whales|vendor|provider|tape|UTC|GMT|Eastern)\b/i.test(t));
eq(nouns, [], "and none names the source, the tape or another clock");

eq((main.match(/<h1\b/g) || []).length, 1, "one title");
const levels = [...main.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
ok(levels.every((l, i) => !i || l <= levels[i - 1] + 1), "no heading level is skipped");
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
eq(ids.filter((x, i) => ids.indexOf(x) !== i), [], "every id is one element's");
ok([...main.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].every((m) => /aria-label="[^"]+"/.test(m[1]) || m[2].replace(/<[^>]*>/g, "").trim()), "every button has a name");
eq([...main.matchAll(/class="sc-m" data-k="(\w+)"/g)].map((m) => m[1]), SCREEN_GROUPS.flatMap(([g]) => MEASURES.filter((m) => m.g === g).map((m) => m.k)), "every measure has its histogram in the served page, group by group");
eq(SCREEN_GROUPS.map((g) => g[1]), ["Volatility", "Flow", "Dealers", "Events", "Price", "Ownership", "Trading"], "volatility and flow come first, and price only after events");
eq((main.match(/role="slider"/g) || []).length, MEASURES.length * 2, "with two handles each");
eq([...main.matchAll(/data-defer="([^"]+)" data-src="([^"?]+)/g)].map((m) => [m[1], m[2]]), SCREEN_DEFER.map((d) => [...d]), "the scatter, the live reader and the file writer wait their turn");
const eager = [...html.matchAll(/<script[^>]*\bsrc="([^"?]+)/g)].map((m) => m[1]);
eq(eager.filter((s) => /flows-screen/.test(s)), [...SCREEN_SCRIPTS], "the page's scripts in the order they need each other");
const drawn = PAGES.designShell(html, true);
eq([...drawn.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map((m) => m[1]).filter((s) => /screen/.test(s)), ["/" + SHEET], "and its one sheet, linked with the design");
ok(MEASURES.every((m) => { const esc = (t) => t.replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/</g, "&lt;"), at = main.indexOf(`data-k="${m.k}"`), title = /title="([^"]*)"/.exec(main.slice(at))[1]; return title === esc([m.def, m.note].filter(Boolean).join(" ")); }), "each measure's definition and its note stand in its title");
{
  const hint = /placeholder="([^"]+)"/.exec(main)[1], got = parseQuery(hint, { strict: true });
  ok(got.left.length === 0 && got.filters.length === 3 && got.filters[0].k === "ivp", "the example in the box is a question the box understands whole, of the measure it names: " + hint);
}
ok(/@media \(pointer: coarse\) \{\n {2}\.sc-th \{ width: 44px;/.test(source[SHEET]), "a finger's handles are 44 pixels wide at any screen width");
for (const f of [...SCREEN_SCRIPTS, "/" + SHEET, ...SCREEN_DEFER.map((d) => d[1])]) ok(fs.existsSync(path.join(ROOT, f)), `${f} is in the tree`);
ok(PAGES.DESIGN_PAGES.includes("screen"), "the page takes the site's design");
ok(PAGES.FLOWS_NAV.some(({ group, items }) => group === "Today" && items.some((i) => i.href === "/flows/screen/" && i.label === "Screener")), "the sidebar lists it in its first group");
ok(/^FLOWS_SCREEN = "on"$/m.test(read("wrangler.toml")), "the switch ships on");
execFileSync(process.execPath, [path.join(ROOT, "scripts/build-flows-ledger-bundle.mjs"), "--check"], { cwd: ROOT, stdio: "pipe" });
checks++;

const swap = (text, a, b) => { assert.ok(text.includes(a), `a planted fault did not apply: ${a.slice(0, 60)}`); return text.replace(a, () => b); };
const CTRL = OWN[0], TABLE = OWN[2], PEEK = OWN[3], RAIL = OWN[1];
const PLANTS = [
  ["a preference in the browser's store", () => scriptFaults(swap(source[CTRL], "document.cookie =", "localStorage.last ="))],
  ["a company name written as markup", () => scriptFaults(swap(source[TABLE], "tr.replaceChildren(", "tr.innerHTML = String("))],
  ["a colour in a script", () => scriptFaults(swap(source[RAIL], 'of("--sc-all")', '"#8a93a6"'))],
  ["a clock in the reader's zone", () => scriptFaults(swap(source[CTRL], "F.time(universe.generatedAt)", "new Date(universe.generatedAt).toLocaleTimeString()"))],
  ["a null handed to the page", () => scriptFaults(swap(source[CTRL], '$("scNone").replaceChildren(h("p", null, h("b", null, text)));', '$("scNone").replaceChildren(h("p", null, h("b", null, text)), null);'))],
  ["a write to the server", () => scriptFaults(swap(source[CTRL], 'fetch("/api/flows/relations", { ', 'fetch("/api/flows/relations", { method: "POST", '))],
  ["a colour in the sheet", () => sheetFaults(swap(source[SHEET], "--sc-hand: var(--white);", "--sc-hand: #3d8bff;"))],
  ["a corner of its own", () => sheetFaults(swap(source[SHEET], ".sc-ask { position: relative;", ".sc-ask { border-radius: 9px; position: relative;"))],
  ["a rule that shouts", () => sheetFaults(swap(source[SHEET], ".sc-none[hidden] { display: none; }", ".sc-none[hidden] { display: none !important; }"))],
  ["type off the site's scale", () => sheetFaults(swap(source[SHEET], ".sc-hb sup { font: var(--lx-f-micro);", ".sc-hb sup { font: 500 9px / 1 var(--font-text);"))],
  ["a sheet that slides whatever the reader asked", () => sheetFaults(swap(source[SHEET], ".sc-ask { position: relative;", ".sc-ask { transition: opacity 200ms; position: relative;"))],
  ["a sentence that runs on", () => copyFaults(sentences(swap(source[PEEK], "No name moves with it beyond the market.", "No other name in the whole nightly universe was found to move together with it beyond the market.")))],
  ["a corner off the design's scale", () => sheetFaults(swap(source[SHEET], ".sc-chip { display: inline-flex; flex: none; align-items: center; height: 28px; border-radius: var(--lx-r-ctl);", ".sc-chip { border-radius: 14px;"))],
  ["a priced move without its odds", () => unsaid(MEASURES.map((m) => ({ ...m, sub: String(m.sub).replace("half the time", "expected"), def: m.def.replace("about half the time", "on average") })))],
  ["dealer figures without the feed's convention", () => unsaid(MEASURES.map((m) => ({ ...m, note: null })))],
  ["a spread that does not say when it was quoted", () => unsaid(MEASURES.map((m) => (m.k === "spr" ? { ...m, note: null } : m)))],
  ["a skew that does not say which side is over", () => unsaid(MEASURES.map((m) => ({ ...m, def: m.def.replace("put less the call", "put and call") })))],
  ["a promise", () => copyFaults(sentences(swap(source[PEEK], "No name moves with it beyond the market.", "These names will move with it.")))],
];
for (const [name, faults] of PLANTS) { const got = faults(); if (process.env.SHOW_PLANTS) console.log(name.padEnd(48), got[0] || "SURVIVED"); ok(got.length > 0, `a planted fault survived: ${name}`); }

console.log(`✓ flows-screen-source: ${checks} assertions over ${OWN.length + 2} files, ${PLANTS.length} planted faults each found`);
