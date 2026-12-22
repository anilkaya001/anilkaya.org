import assert from "node:assert/strict";
import { createRouter } from "../server/router.js";
import { flowsPageRows, FLOWS_PAGE_SLUGS } from "../server/routes/flows-pages.js";
import { FLOWS_NAV } from "../shared/flows-pages.js";
import * as ATLAS from "../shared/flows-atlas.js";
import { loadMutated } from "./truth/mutants.mjs";
import { ALONE } from "./lib/alone-pages.mjs";

let checks = 0, planted = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const FILE = "shared/flows-atlas.js", COLUMNS = 8;
const GATES = { owner: "/flows/status/", hasMacro: "/flows/macro/", hasFlowLab: "/flows/flowlab/", hasMoves: "/flows/moves/", hasRotation: "/flows/rotation/", hasLedger: "/flows/ledger/", hasPositioning: "/flows/positioning/", hasWaterfall: "/flows/waterfall/", ...Object.fromEntries(ALONE.map((p) => [p.key, p.path])) };
const KEYS = Object.keys(GATES), OPEN = Object.fromEntries(KEYS.map((k) => [k, true])), DRAWN = 400;
const dice = (() => { let a = 280; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const SETS = [KEYS, [], ...KEYS.map((k) => [k]), ...KEYS.flatMap((a, i) => [KEYS.filter((k) => k !== a), ...KEYS.slice(i + 1).map((b) => KEYS.filter((k) => k !== a && k !== b))]), ...Array.from({ length: DRAWN }, () => { const share = dice(); return KEYS.filter(() => dice() < share); })];
const table = createRouter(flowsPageRows({ currentFlowsUser: async () => null, readFlowsSummary: async () => null, isOwner: () => false }));
const links = (html) => [...html.matchAll(/<a class="am-t" href="([^"]+)"/g)].map((m) => m[1]);
const words = (s) => s.trim().split(/\s+/).length;

const fewest = (sizes) => {
  let best = null;
  const lay = (i, rows, loose) => {
    if (best && rows > best[0]) return;
    if (i === sizes.length) { if (!best || rows < best[0] || loose < best[1]) best = [rows, loose]; return; }
    for (let j = i, used = 0; j < sizes.length && (used += sizes[j]) <= COLUMNS; j++) lay(j + 1, rows + 1, loose + (COLUMNS - used) ** 2);
  };
  lay(0, 0, 0);
  return best || [1, COLUMNS ** 2];
};

function problems(M) {
  const bad = [], say = (cond, msg) => { if (!cond) bad.push(msg); };
  const html = M.atlasBody(OPEN), all = links(html), want = FLOWS_PAGE_SLUGS.filter((s) => s !== "atlas").map((s) => "/flows/" + (s ? s + "/" : ""));
  say(JSON.stringify([...all].sort()) === JSON.stringify([...want].sort()), "the map holds every page of the site once and no other: " + want.filter((h) => !all.includes(h)).concat(all.filter((h) => !want.includes(h))).join(", "));
  say(all.every((h) => { const row = table.find(h); return row && row.methods.includes("GET"); }), "every tool on the map has a route");
  say(FLOWS_NAV.flatMap((g) => g.items).every((it) => all.includes(it.href)), "every page the sidebar links is on the map");
  for (const set of SETS) {
    const access = Object.fromEntries(KEYS.map((k) => [k, set.includes(k)])), shut = KEYS.filter((k) => !access[k]).map((k) => GATES[k]), page = M.atlasBody(access), got = links(page);
    if (got.some((h) => shut.includes(h)) || got.length !== want.length - shut.length) { bad.push("a closed tool is on the map, or an open one is not: " + shut.join(", ")); break; }
    if (!page.includes(">" + got.length + " tools, by the question each one answers<")) { bad.push("the count does not say " + got.length + " tools"); break; }
    let at = 0;
    const sizes = M.atlasGroups(access).map((g) => g.tools.length), [least, loose] = fewest(sizes), rows = [[]];
    for (const g of M.atlasGroups(access)) { if (rows.at(-1).reduce((n, x) => n + x.span, 0) >= COLUMNS) rows.push([]); rows.at(-1).push(g); }
    if (rows.length !== least || rows.reduce((n, r) => n + (COLUMNS - r.reduce((m, g) => m + g.tools.length, 0)) ** 2, 0) !== loose) { bad.push(`the rows are not the fewest and the evenest there are with ${shut.join(", ")} closed: ${rows.map((r) => r.map((g) => g.tools.length).join("+")).join(", ")}`); break; }
    for (const g of M.atlasGroups(access)) {
      if (g.span < g.tools.length || at + g.span > COLUMNS) { bad.push("a question's tools do not fit its columns: " + g.ask + " with " + shut.join(", ") + " closed"); break; }
      at = (at + g.span) % COLUMNS;
    }
    if (at) { bad.push("a row ends in a hole of " + (COLUMNS - at) + " columns with " + shut.join(", ") + " closed"); break; }
  }
  for (const access of [undefined, {}, { hasMoves: "yes", owner: 1 }]) say(links(M.atlasBody(access)).every((h) => !Object.values(GATES).includes(h)), "only a gate that is exactly open shows its tool");
  const art = [...html.matchAll(/<svg viewBox="0 0 (\d+) 90"[^>]*aria-hidden="true"[^>]*>(.*?)<\/svg>/g)];
  say(art.length === all.length && new Set(art.map((a) => a[2])).size === art.length, "every tool has a drawing of its own, hidden from assistive technology");
  say(art.every((a) => /<path /.test(a[2]) && !/NaN|undefined|Infinity|<text/.test(a[2]) && [...a[2].matchAll(/-?\d+(?:\.\d+)?/g)].every((n) => Math.abs(Number(n[0])) <= Number(a[1]) + 40)), "a drawing is lines inside its own frame, with no words and no broken coordinate");
  const said = [...html.matchAll(/<b>([^<]+)<\/b><span>([^<]+)<\/span>/g)];
  say(said.length === all.length && said.every((m) => words(m[1]) <= 3 && words(m[2]) <= 14 && !/\d/.test(m[2])), "each tool has its name and one line that claims no figure");
  say((html.match(/<h1/g) || []).length === 1 && (html.match(/<h2/g) || []).length === M.atlasGroups(OPEN).length && M.atlasGroups(OPEN).every((g) => g.ask.endsWith("?")), "one title, and each group is a question");
  return bad;
}

eq(problems(ATLAS), [], "the map holds its tools, its gates, its rows and its drawings");

const PLANTS = [
  ["a closed tool is shown", [["access[t[4]] === true", "access[t[4]] !== null"]]],
  ["a gate that is merely truthy opens", [["access[t[4]] === true", "Boolean(access[t[4]])"]]],
  ["a row ends in a hole", [["(g === wide ? left : 0)", "0"]]],
  ["a question spills over its row", [["if (used > COLUMNS) break;", "if (used > COLUMNS + 2) break;"]]],
  ["the last tool stands alone over a whole row", [["(COLUMNS - used) ** 2", "0"], ["next[1] < held[1]", "next[1] <= held[1]"]]],
  ["the count is of the questions", [["count = groups.reduce((n, g) => n + g.tools.length, 0)", "count = groups.length"]]],
  ["a tool leads nowhere", [['"/flows/moves/"', '"/flows/move/"']]],
  ["a page is missing", [['    ["Rotation", "/flows/rotation/", "Which funds lead and fade", rotation, "hasRotation"],\n', ""]]],
  ["two tools share a drawing", [['"What Congress disclosed", political]', '"What Congress disclosed", positioning]']]],
  ["a coordinate is not a number", [["fixedHalfUp(Math.abs(v), 1).replace(/\\.0$/, \"\")", "String(v * undefined)"]]],
];
for (const [name, edits] of PLANTS) { ok(problems(await loadMutated(FILE, edits)).length > 0, "a planted wrong build is caught: " + name); planted++; }
console.log(`flows-atlas: ${checks} checks over ${SETS.length} sets of open tools (every one shut alone, open alone, and every pair shut), ${planted} planted wrong builds caught`);
