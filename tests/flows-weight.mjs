import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { flowlabShell } from "../shared/flows-flowlab-shell.js";
import { memberShell } from "../shared/flows-member-shell.js";
import * as PAGES from "../shared/flows-pages.js";
import { servedPages } from "./lib/served-pages.mjs";

const REPO = new URL("../", import.meta.url), LEDGER = new URL("./fixtures-flows-weight.json", import.meta.url);
const KINDS = Object.freeze({
  js: { over: [1024, 512], under: [6144, 2048], said: "script the page runs at once" },
  css: { over: [1024, 512], under: [4096, 1536], said: "style linked in the head" },
  later: { over: [2048, 1024], under: [8192, 3072], said: "script asked for later" },
  laterCss: { over: [1024, 512], under: [4096, 1536], said: "style asked for later" },
  html: { over: [768, 384], under: [3072, 1024], said: "the page itself" },
});
const STUBS = Object.freeze(["/assets/js/flows-link.js", "/assets/js/flows-focus-keep.js"]);
const LOADERS = Object.freeze({ "flows-dock.js": 1, "flows-ui.js": 1, "flows-snow.js": 2, "flows-glass.js": 1, "flows-book.js": 1 });
const REASON_MIN = 40;

let checks = 0;
const ok = (x, m) => { assert.ok(x, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const weights = new Map();
const weigh = (src) => {
  if (!weights.has(src)) { const f = new URL("." + src, REPO); weights.set(src, existsSync(f) ? (() => { const b = readFileSync(f); return [b.length, gzipSync(b, { level: 9 }).length]; })() : null); }
  return weights.get(src);
};
const bare = (u) => u.replace(/\?.*$/, "");
const read = (src) => readFileSync(new URL("." + src, REPO), "utf8");

export function partsOf(html) {
  const problems = [], groups = new Map(), asset = (u, kind) => {
    const m = /^(\/assets\/(?:js|css)\/[\w./-]+\.(?:js|css))\?v=\d+$/.exec(u);
    if (!m) { problems.push(`${kind}: ${u || "nothing"} is not one versioned file of the site`); return null; }
    return m[1];
  };
  const js = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]*)"/g)].map((m) => asset(m[1], "a script")).filter(Boolean);
  const css = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\shref="([^"]*)"/g)].map((m) => asset(m[1], "a sheet")).filter(Boolean);
  const later = [], laterCss = [];
  for (const m of html.matchAll(/<(\w+)\b[^>]*\bdata-(?:src|css|defer)="[^>]*>/g)) {
    const tag = m[0], group = (/\bdata-defer="([^"]*)"/.exec(tag) || [])[1], src = (/\bdata-src="([^"]*)"/.exec(tag) || [])[1], sheets = (/\bdata-css="([^"]*)"/.exec(tag) || [])[1];
    if (group !== undefined) {
      if (!group) problems.push("a group has no name");
      if (!/\shidden(?=[\s>=])/.test(tag)) problems.push(`${group}: its element is not hidden`);
      if (src === undefined) problems.push(`${group}: it names no file`);
    }
    if (src !== undefined && !/^\/(?!assets\/)/.test(src)) {
      const f = asset(src, group ? group : "a later script");
      if (f && js.includes(f) && group !== undefined) problems.push(`${group}: ${f} is run at once as well`);
      if (f) later.push(f);
      if (f && group) groups.set(group, [...(groups.get(group) || []), f]);
    }
    for (const u of sheets ? sheets.split(" ") : []) { const f = asset(u, "a later sheet"); if (f) laterCss.push(f); }
  }
  if (js.includes("/assets/js/flows-ui.js")) later.push(...STUBS);
  const once = (xs, but = []) => [...new Set(xs)].filter((x) => !but.includes(x));
  return { js: once(js), css: once(css), later: once(later, js), laterCss: once(laterCss, css), groups, problems, twice: js.length !== new Set(js).size || css.length !== new Set(css).size };
}

export function weightOf(html, parts = partsOf(html)) {
  const sum = (files) => files.reduce((s, f) => { const w = weigh(f) || [0, 0]; return [s[0] + w[0], s[1] + w[1]]; }, [0, 0]);
  return { js: sum(parts.js), css: sum(parts.css), later: sum(parts.later), laterCss: sum(parts.laterCss), html: [Buffer.byteLength(html), gzipSync(html, { level: 9 }).length] };
}

export const statedOf = (ledger, page) => {
  const base = ledger.pages[page];
  if (!base) return null;
  return Object.fromEntries(Object.keys(KINDS).map((k) => [k, [0, 1].map((i) => ledger.raises.reduce((s, r) => s + ((r.pages[page] || {})[k] || [0, 0])[i], base[k][i]))]));
};

export function judge(page, used, ledger) {
  const stated = statedOf(ledger, page), out = [];
  if (!stated) return [`${page} has no stated weight`];
  for (const [kind, rule] of Object.entries(KINDS)) for (const i of [0, 1]) {
    const is = used[kind][i], said = stated[kind][i], unit = i ? "B gzipped" : "B";
    if (is > said + rule.over[i]) out.push(`${page}: ${rule.said} is ${is} ${unit}, ${is - said} over the ${said} it states`);
    if (is < said - rule.under[i]) out.push(`${page}: ${rule.said} is ${is} ${unit}, ${said - is} under the ${said} it states: say so, or the next change spends it unseen`);
  }
  return out;
}

export function raiseOf(used, ledger, why, on) {
  const pages = {};
  for (const [page, w] of used) {
    const stated = statedOf(ledger, page);
    if (!stated) { ledger.pages[page] = w; continue; }
    if (!judge(page, w, ledger).length) continue;
    const moved = Object.fromEntries(Object.keys(KINDS).map((k) => [k, [0, 1].map((i) => w[k][i] - stated[k][i])]).filter(([, d]) => d[0] || d[1]));
    if (Object.keys(moved).length) pages[page] = moved;
  }
  return Object.keys(pages).length ? { on, why, pages } : null;
}

const line = (x) => JSON.stringify(x);
const print = (l) => `{\n"release":${line(l.release)},"why":${line(l.why)},\n"pages":{\n${Object.entries(l.pages).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${line(k)}:${line(v)}`).join(",\n")}\n},\n"raises":[${l.raises.length ? "\n" + l.raises.map(line).join(",\n") + "\n" : ""}]\n}\n`;
const release = /export const RELEASE = "([\d.]+)"/.exec(read("/shared/flows-release.js"))[1];

const served = await servedPages(), used = new Map(), first = new Map();
for (const s of served) if (s.world === "shipped" && !used.has(s.path === "/flows/about/" ? "about" : s.page) && (s.who === "member" || s.page === "status" || s.who === "visitor")) { const key = s.path === "/flows/about/" ? "about" : s.page; used.set(key, weightOf(s.html)); first.set(key, s.html); }

const at = process.argv.indexOf("--raise"), base = process.argv.indexOf("--base");
if (at > 0 || base > 0) {
  const why = String(process.argv[(at > 0 ? at : base) + 1] || "");
  if (why.length < REASON_MIN) { console.error(`flows-weight: say why in a sentence of ${REASON_MIN} characters or more`); process.exit(2); }
  const ledger = base > 0 ? { release, why, pages: Object.fromEntries(used), raises: [] } : JSON.parse(readFileSync(LEDGER, "utf8"));
  if (at > 0) { const r = raiseOf(used, ledger, why, release); if (r) ledger.raises.push(r); console.log(r ? `flows-weight: raised ${Object.keys(r.pages).join(", ")}` : "flows-weight: nothing to raise"); }
  writeFileSync(LEDGER, print(ledger));
  process.exit(0);
}

const ledger = JSON.parse(readFileSync(LEDGER, "utf8"));
{
  const kb = (n) => (n / 1024).toFixed(1).padStart(7), rows = [...used].sort((a, b) => b[1].js[0] - a[1].js[0]);
  const head = `  ${"page".padEnd(12)}${Object.keys(KINDS).map((k) => (k + " KiB").padStart(16)).join("")}`;
  console.log(head);
  const table = rows.map(([page, w]) => [page, ...Object.keys(KINDS).map((k) => `${kb(w[k][0])} ${("(" + (w[k][1] / 1024).toFixed(1) + ")").padStart(8)}`)]);
  for (const [page, ...cells] of table) console.log(`  ${page.padEnd(12)}${cells.join("")}`);
  if (process.env.GITHUB_STEP_SUMMARY) try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### What each Flows page weighs, KiB (gzipped)\n\n| page | ${Object.keys(KINDS).join(" | ")} |\n|---|${Object.keys(KINDS).map(() => "---").join("|")}|\n${table.map((r) => "| " + r.join(" | ") + " |").join("\n")}\n`); } catch {}
}

eq([...used.keys()].sort(), Object.keys(ledger.pages).sort(), "EVERY PAGE THE SITE SERVES HAS A STATED WEIGHT, and no weight is stated for a page that is gone");
for (const [page, w] of used) { eq(judge(page, w, ledger), [], `${page} weighs what the ledger says. When a change earns its bytes, or saves some: node flows-weight.mjs --raise "<why, in a sentence>"`); }
for (const r of [{ why: ledger.why }, ...ledger.raises]) ok(typeof r.why === "string" && r.why.length >= REASON_MIN, "every stated weight says why");
for (const r of ledger.raises) { ok(/^\d+\.\d+\.\d+$/.test(r.on), "a raise names its release"); for (const p of Object.keys(r.pages)) ok(ledger.pages[p], `a raise names ${p}, a page that exists`); }

const scripts = readdirSync(new URL("assets/js/", REPO)).filter((f) => /^flows.*\.js$/.test(f)), source = new Map(scripts.map((f) => ["/assets/js/" + f, read("/assets/js/" + f)]));
{
  const known = new Map(), words = new Map(), wordsOf = (f) => {
    if (!words.has(f)) { const text = source.get(f) || ""; words.set(f, { said: new Set([...text.matchAll(/["'`]([\w-]+)["'`]/g)].map((m) => m[1])), stems: [...text.matchAll(/["'`]([\w-]+-)(?:["'`]\s*\+|\$\{)/g)].map((m) => m[1]) }); }
    return words.get(f);
  };
  for (const s of served) {
    const parts = partsOf(s.html), said = `${s.path} as ${s.who}, ${s.world}`;
    eq(parts.problems, [], `${said}: each later file stands alone in a hidden element, versioned, and is not run at once as well`);
    ok(!parts.twice, `${said}: no file is named twice`);
    for (const f of [...parts.js, ...parts.css, ...parts.later, ...parts.laterCss]) ok(weigh(f) && weigh(f)[0] > 0, `${said}: ${f} exists and is not empty, so no later file is a silent 404`);
    const ui = parts.js.indexOf("/assets/js/flows-ui.js"), chart = parts.js.indexOf("/assets/js/flows-chart.js");
    ok(chart < 0 || parts.js.slice(ui + 1, chart).every((f) => /\/flows-(?:lux[\w-]*|asset)\.js$/.test(f)), `${said}: only the kit and the names helper stand between the kernel and the chart library, so no page's own script holds a kernel without charts`);
    ok(!parts.js.includes("/assets/js/flows-ask.js"), `${said}: the Ask panel's own script waits for its first use`);
    if (!known.has(s.path)) known.set(s.path, { groups: new Set(), files: new Set() });
    const k = known.get(s.path);
    for (const g of parts.groups.keys()) k.groups.add(g);
    for (const f of [...parts.js, ...parts.later]) k.files.add(f);
  }
  for (const [path, k] of known) {
    const all = [...k.files].map(wordsOf);
    eq([...k.groups].filter((g) => !all.some((w) => w.said.has(g) || w.stems.some((x) => g.startsWith(x)))), [], `${path}: every group the page declares is named by one of its scripts, so nothing is declared for nobody`);
  }
}

{
  const found = {};
  for (const [f, text] of source) { const n = [...text.matchAll(/createElement\(\s*["']script["']\s*\)|\bh\(\s*["']script["']|\bimport\(|new\s+Worker\(|importScripts\(/g)].length; if (n) found[f.split("/").pop()] = n; }
  eq(found, { ...LOADERS }, "ONE LOADER: only the kernel, the Ask panel and Safari's snow create a script element, and only the snow, the ground and the Book's paths start a worker");
  for (const [slug, html] of first) {
    eq(PAGES.oracleShell(html, "off", slug), html, `${slug}: with the Neuron's switch off a page is untouched`);
    eq(PAGES.assetShell(html, false), html, `${slug}: with the names switch off a page is untouched`);
    eq(memberShell(html, { slug, on: false }), html, `${slug}: with member state off a page is untouched`);
    eq(flowlabShell(html, slug, false), html, `${slug}: with Flow Lab closed a page is untouched`);
  }
}

{
  const page = [...used.keys()][0], w = used.get(page), l = { release: "0.0.0", why: ledger.why, pages: { [page]: w }, raises: [] }, off = (k, i, d) => ({ ...w, [k]: w[k].map((x, j) => (j === i ? x + d : x)) });
  eq(judge(page, w, l), [], "the judge passes a page that weighs what it states");
  for (const [k, rule] of Object.entries(KINDS)) for (const i of [0, 1]) {
    eq(judge(page, off(k, i, rule.over[i]), l).length, 0, `${k}: a page may grow by its allowance`);
    eq(judge(page, off(k, i, rule.over[i] + 1), l).length, 1, `${k}: ONE BYTE MORE FAILS`);
    eq(judge(page, off(k, i, -rule.under[i] - 1), l).length, 1, `${k}: A SAVING NOBODY WROTE DOWN FAILS`);
  }
  eq(judge("nowhere", w, l).length, 1, "a page without a stated weight fails");
  const grown = new Map([[page, off("js", 0, 5000)]]), r = raiseOf(grown, l, "because the page draws one more picture that a reader asked for", "0.0.1");
  eq(r.pages, { [page]: { js: [5000, 0] } }, "a raise states exactly what moved");
  eq(judge(page, grown.get(page), { ...l, raises: [r] }), [], "and with it the page passes");
  eq(raiseOf(new Map([[page, w]]), l, "nothing moved", "0.0.1"), null, "nothing is raised for a page that fits");
  eq(JSON.parse(print({ ...l, raises: [r] })), { ...l, raises: [r] }, "the ledger reads back as it was written");
  const v = "?v=1", ui = `<script src="/assets/js/flows-ui.js${v}" defer></script>`, el = (x) => ui + x, bad = (html) => partsOf(html).problems.length > 0;
  eq(partsOf(el(`<i hidden data-defer="net" data-src="/assets/js/flows-net.js${v}"></i>`)).problems, [], "a well-formed group passes");
  for (const [name, html] of [
    ["two files in one element", el(`<i hidden data-defer="net" data-src="/assets/js/flows-net.js${v} /assets/js/flows-rt.js${v}"></i>`)],
    ["a file without its version", el('<i hidden data-defer="net" data-src="/assets/js/flows-net.js"></i>')],
    ["an element that shows", el(`<i data-defer="net" data-src="/assets/js/flows-net.js${v}"></i>`)],
    ["a group without a file", el('<i hidden data-defer="net"></i>')],
    ["a group without a name", el(`<i hidden data-defer="" data-src="/assets/js/flows-net.js${v}"></i>`)],
    ["a file run at once as well", el(`<script src="/assets/js/flows-net.js${v}" defer></script><i hidden data-defer="net" data-src="/assets/js/flows-net.js${v}"></i>`)],
    ["a script from somewhere else", '<script src="https://example.test/x.js"></script>'],
    ["a sheet without its version", '<link rel="stylesheet" href="/assets/css/base.css">'],
  ]) ok(bad(html), `PLANTED WRONG PAGE "${name}" passes`);
}

const total = [...used.values()].reduce((s, w) => s + w.js[0], 0);
console.log(`flows-weight: ${checks} checks, ${used.size} pages weighed as a member is served them, ${(total / 1024 / used.size).toFixed(0)} KiB of script at once on average, ${ledger.raises.length} raises since ${ledger.release}`);
