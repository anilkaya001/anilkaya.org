import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as LEAF from "../shared/flows-speculate.js";
import { createRouter } from "../server/router.js";
import { flowsPageRows } from "../server/routes/flows-pages.js";
import { ASSET_VERSION, FIRST_READS } from "../shared/flows-pages.js";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const vars = Object.fromEntries([...read("wrangler.toml").split("[vars]")[1].split(/\n\[/)[0].matchAll(/^([A-Z0-9_]+)\s*=\s*"([^"]*)"/gm)].map((m) => [m[1], m[2]]));
const deps = (user, owner) => ({
  currentFlowsUser: async () => user, readFlowsSummary: async () => null, isOwner: () => owner, scenesOn: () => true, voldeskOn: () => true, macroOn: () => true, macroLiveOn: () => true,
});
const get = async (address, { user = { username: "rose" }, owner = false, env = {} } = {}) => {
  const url = new URL(address, "https://anilkaya.org");
  return createRouter(flowsPageRows(deps(user, owner))).handle({ request: new Request(url), url, env: { ...vars, FLOWS_DESIGN: "2", ...env }, ctx: {} });
};
const SPENDS = ["/flows/strategy/", "/flows/desk/", "/flows/flowlab/", "/flows/waterfall/", "/flows/ticker/"];
const NEVER = ["/flows/login", "/flows/logout", "/flows/status/", "/flows/about/", "/flows/now/", "/flows/network/", "/flows/atlas/"];
const bare = (p) => p.replace(/\*$/, "");

const audit = (L) => {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  const R = L.speculationRules();
  need(Object.keys(R).sort().join() === "prefetch,prerender", "two kinds of rule");
  const all = [...R.prerender.map((r) => ["prerender", r]), ...R.prefetch.map((r) => ["prefetch", r])];
  for (const [kind, r] of all) {
    const w = r.where && r.where.and;
    need(Array.isArray(w) && w.length === 2 && Array.isArray(w[0].href_matches) && w[0].href_matches.length, `${kind} ${r.tag}: names its addresses`);
    need(w && w[1].not && /\[target\]/.test(w[1].not.selector_matches) && /\[download\]/.test(w[1].not.selector_matches), `${kind} ${r.tag}: leaves a link to another window and a download alone`);
    need(["moderate", "conservative"].includes(r.eagerness), `${kind} ${r.tag}: waits for the reader's hand`);
    for (const p of w ? w[0].href_matches : []) {
      need(p.startsWith("/flows/") || (kind === "prefetch" && ["/", "/lab/*", "/articles/*"].includes(p)), `${p}: inside Flows, or a page of the site whose document alone is fetched`);
      need(!NEVER.some((n) => n.startsWith(bare(p)) && p.endsWith("*") ? true : n === p), `${p}: not a page that must be asked for`);
    }
  }
  const of = (kind, tag) => (R[kind].find((r) => r.tag === tag) || { where: { and: [{ href_matches: [] }] }, eagerness: "" });
  const pages = of("prerender", "page").where.and[0].href_matches;
  need(pages.length >= 10 && pages[0] === "/flows/" && !pages.some((p) => p.includes("*")), "whole pages are named one by one");
  need(!pages.some((p) => SPENDS.includes(bare(p))), "a page whose opening reads the feed or asks the model is never prepared on a hover");
  need(of("prerender", "name").eagerness === "conservative", "a name's page is prepared only once the pointer is pressed");
  need(of("prefetch", "document").eagerness === "moderate", "its document alone is fetched on the hover");
  need(SPENDS.every((p) => of("prefetch", "document").where.and[0].href_matches.includes(p + "*")), "every spending page has its document fetched");
  need(!of("prefetch", "document").where.and[0].href_matches.some((p) => pages.includes(bare(p))), "no page is under both");
  need(["/", "/lab/*", "/articles/*"].every((p) => of("prefetch", "document").where.and[0].href_matches.includes(p)), "the front page, the Lab and the articles have their documents fetched, from Flows as well");
  need(["/", "/lab/", "/lab/ordinary-least-squares/", "/lab/review/", "/articles/"].every(L.siteAhead) && ["/flows/", "/flows/about/", "/api/me", "/auth/google", "/labs/", "/lab", "/assets/js/site.js", "/index.html"].every((p) => !L.siteAhead(p)), "the site's own pages carry the rules, and nothing else does");
  need(L.speculationHeader("545") === '"/assets/data/flows-speculation.json?v=545"', "the header is a quoted address");
  need(L.speculateOn({ FLOWS_SPECULATE: "on" }) === true && ["off", "", "yes", undefined, "o n"].every((v) => L.speculateOn({ FLOWS_SPECULATE: v }) === false) && L.speculateOn(null) === false, "one word turns it on");
  need(JSON.stringify(JSON.parse(L.speculationText())) === JSON.stringify(R) && L.speculationText().endsWith("}\n"), "the file is the rules");
  return bad;
};
eq(audit(LEAF), [], "the rules");
eq(read(LEAF.SPECULATION_FILE.slice(1)), LEAF.speculationText(), "the served file is what the module writes: node -e with speculationText() after a change");
ok(read("_headers").includes(LEAF.SPECULATION_FILE + "\n  Content-Type: " + LEAF.SPECULATION_TYPE + "\n"), "the file goes out under its own type, without which a browser ignores it");

for (const p of LEAF.PREPARED) {
  const r = await get(p);
  ok(r && r.status === 200 && r.headers.get("Speculation-Rules") === `"${LEAF.SPECULATION_FILE}?v=${ASSET_VERSION}"`, `${p}: a member's page exists and carries the rules`);
}
for (const p of LEAF.FETCHED.filter((x) => !LEAF.SITE.includes(x))) ok((await get(bare(p), { owner: true })).status === 200, `${p}: exists`);
const none = async (address, o, msg) => { const r = await get(address, o); ok(r && r.headers.get("Speculation-Rules") === null, msg); };
await none("/flows/", { user: null }, "the sign-in page carries no rules");
await none("/flows/about/", {}, "nor does a public page");
await none("/flows/market", {}, "nor a redirect");
await none("/flows/", { env: { FLOWS_SPECULATE: "off" } }, "nor any page with the switch off");
await none("/flows/", { env: { FLOWS_SPECULATE: undefined } }, "nor with the switch unset");
await none("/flows/", { env: { FLOWS_DESIGN: "1" } }, "nor the old design, which has no guard for a changed sidebar");
ok(Object.keys(FIRST_READS).length >= 6 && !Object.values(FIRST_READS).flat().some((a) => /\/(chain|strategy|live|tape|dossier|now)\b/.test(String(a))), "a prepared page's first reads spend nothing on the feed");

const WORKER = (await import("../worker.js")).default;
const site = async (address, { env = {}, type = "text/html; charset=utf-8", status = 200, method = "GET" } = {}) => WORKER.fetch(new Request(new URL(address, "https://anilkaya.org"), { method }), { ...vars, ...env, ASSETS: { fetch: async () => new Response(method === "HEAD" ? null : "<!doctype html><title>x</title>", { status, headers: { "Content-Type": type } }) } }, { waitUntil() {}, passThroughOnException() {} });
const told = async (address, o) => (await site(address, o)).headers.get("Speculation-Rules");
for (const p of ["/", "/lab/", "/lab/placement/", "/lab/projects/factor-pricing-lab/", "/articles/"]) eq(await told(p), LEAF.speculationHeader(ASSET_VERSION), `${p}: the Worker sends the rules with a page of the site`);
eq(await told("/lab/", { method: "HEAD" }), LEAF.speculationHeader(ASSET_VERSION), "a HEAD says what the GET says");
for (const [address, o, msg] of [["/nothing-here/", { status: 404 }, "a missing address carries none"], ["/lab/nothing-here/", { status: 404 }, "nor one under the Lab"], ["/robots.txt", { type: "text/plain" }, "nor a file that is no page"], ["/lab/", { env: { FLOWS_SPECULATE: "off" } }, "nor any page with the switch off"], ["/lab/", { env: { FLOWS_SPECULATE: undefined } }, "nor with the switch unset"], ["/lab/course?m=ols", {}, "nor a redirect"]]) eq(await told(address, o), null, msg);

const KIT = read("assets/js/flows-lux.js");
const guardOf = (src) => { const i = src.indexOf("if (document.prerendering) {"), j = src.indexOf("\n  }\n", i); assert.ok(i > 0 && j > i, "the kit holds the guard"); return src.slice(i, j + 4); };
const GUARD = guardOf(KIT);
const wake = (code, { prerendering = true, before = "", after = before }) => {
  let on = null, reloads = 0;
  const document = { prerendering, cookie: before, addEventListener: (n, f, o) => { assert.deepEqual([n, o.once], ["prerenderingchange", true]); on = f; } };
  vm.runInNewContext(code, { document, location: { reload: () => { reloads++; } } });
  document.cookie = after;
  if (on) on();
  return { heard: on !== null, reloads };
};
const guard = (code) => {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  need(wake(code, { prerendering: false, before: "fn_rail=pin", after: "" }).heard === false, "a page opened the plain way listens for nothing");
  need(wake(code, { before: "fx_side=1; a=2; fn_rail=pin", after: "fn_rail=pin; a=3; fx_side=1" }).reloads === 0, "another cookie changes nothing, nor their order");
  for (const [b, a] of [["", "fn_rail=pin"], ["fn_rail=pin", ""], ["fx_side=1", "fx_side=0"], ["x=1", "x=1; fx_snow=off"]]) need(wake(code, { before: b, after: a }).reloads === 1, `a page prepared before "${b}" became "${a}" is loaded again`);
  return bad;
};
eq(guard(GUARD), [], "the guard against a page prepared before the reader changed the shell");

const file = "shared/flows-speculate.js";
for (const [name, from, to] of [
  ["Strategy prepared on a hover", '"/flows/rotation/", "/flows/ledger/",', '"/flows/rotation/", "/flows/strategy/", "/flows/ledger/",'],
  ["a name prepared on a hover", 'where(NAMED), eagerness: "conservative"', 'where(NAMED), eagerness: "moderate"'],
  ["every page prepared at once", 'where(PREPARED), eagerness: "moderate"', 'where(PREPARED), eagerness: "immediate"'],
  ["another window's link prepared", '"[target], [download]"', '"[download]"'],
  ["a header without its quotes", '`"${SPECULATION_FILE}?v=${version}"`', '`${SPECULATION_FILE}?v=${version}`'],
  ["any word turns it on", '=== "on"', '!== "off"'],
  ["all of Flows prepared", '  "/flows/", "/flows/long/"', '  "/flows/*", "/flows/long/"'],
  ["the desk's document not fetched", '"/flows/desk/*", ', ""],
  ["the Lab's documents not fetched", '["/", "/lab/*", "/articles/*"]', '["/", "/articles/*"]'],
  ["the whole site named, Flows' sign-in and all", '["/", "/lab/*", "/articles/*"]', '["/*"]'],
]) ok(audit(await loadMutated(file, [[from, to]])).length > 0, `planted: ${name}`);
for (const [name, from, to] of [
  ["a pinned rail forgotten", "fn_rail|", ""], ["always loaded again", "kept() !== then", "true"], ["never loaded again", "kept() !== then", "false"],
  ["any cookie loads the page again", "/^(fn_rail|fx_side|fx_snow)=/.test(c)", "true"], ["order read as a change", ".sort()", ""],
]) { assert.ok(GUARD.split(from).length === 2, `the plant applies: ${name}`); ok(guard(GUARD.replace(from, () => to)).length > 0, `planted: ${name}`); }

console.log(`✓ flows-speculate: ${checks} assertions — which pages a browser may prepare and when, the file against its module, the header on a member's page and on the site's own pages, and the guard for a changed shell, with 15 planted wrong builds`);
