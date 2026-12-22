import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { flowsPageRows } from "../server/routes/flows-pages.js";
import { OPS_SWITCHES } from "../server/ops.js";
import { ALONE as OWN, placeAfter } from "../shared/flows-alone.js";
import { TOOLS, drawing } from "../shared/flows-about-art.js";
import { atlasBody } from "../shared/flows-atlas.js";
import { DESIGN_PAGES, FLOWS_NAV, FLOWS_PAGES, FLOWS_TABS, railNav } from "../shared/flows-pages.js";
import { MEMBER_SLUGS } from "../shared/flows-member-shell.js";
import { loadMutated } from "./truth/mutants.mjs";
import { ALL_OPEN, ALONE, RAIL, countRow, withRail } from "./lib/alone-pages.mjs";

const REPO = new URL("../", import.meta.url), read = (p) => readFileSync(new URL(p, REPO), "utf8"), there = (p) => existsSync(new URL(p, REPO));
let checks = 0, planted = 0;
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const WORLD = Object.freeze({
  own: OWN, nav: FLOWS_NAV, tabs: FLOWS_TABS, design: DESIGN_PAGES, members: MEMBER_SLUGS, switches: OPS_SWITCHES, tools: TOOLS, pages: Object.keys(FLOWS_PAGES),
  paths: flowsPageRows({ currentFlowsUser: async () => null, readFlowsSummary: async () => null, isOwner: () => false }).map((r) => r.path), atlas: atlasBody(ALL_OPEN),
  status: read("assets/js/flows-status.js"), wrangler: read("wrangler.toml"), weights: Object.keys(JSON.parse(read("tests/fixtures-flows-weight.json")).pages), there,
});

export function missing(w) {
  const out = [], need = (cond, msg) => { if (!cond) out.push(msg); };
  need(w.own.map((p) => p.key).join() === ALONE.map((p) => p.key).join(), `the site's table names ${w.own.map((p) => p.key).join(", ")} and the tests' table ${ALONE.map((p) => p.key).join(", ")}`);
  for (const g of w.nav) if (RAIL[g.id]) need(g.items.map((i) => i.href).join() === RAIL[g.id].join(), `${g.group}: the rail reads ${g.items.map((i) => i.label).join(", ")}`);
  for (const p of ALONE) {
    const own = w.own.find((x) => x.key === p.key) || {}, bare = p.path.slice(0, -1), said = (s) => `${p.name} ${s}`;
    need(own.path === p.path && own.label === p.name && own.gate === p.gate && own.glyph === p.glyph && own.group === p.group, said("is not the page the tests' table states"));
    need(w.pages.includes(p.page), said("has no page function"));
    need(w.paths.includes(p.path) && w.paths.includes(bare), said("has no route, or no bare redirect"));
    need(w.design.includes(p.key), said("is not a page of the design"));
    need(typeof own.sheet === "string" && w.there(own.sheet.slice(1)), said("has no sheet of its own"));
    need(w.there(`assets/css/pages/${p.key}.css`), said("has no compiled sheet"));
    need(w.weights.includes(p.key), said("has no stated weight"));
    need(w.tabs.filter((t) => t.keys.includes(p.key)).map((t) => t.label).join() === (p.tab || ""), said("lights another tab on a phone"));
    need(w.members.includes(p.key) === p.member, said(p.member ? "lacks My list and Since your last visit" : "carries My list, which it does not take"));
    need(w.switches.includes(p.gate), said("has a switch the owner cannot see"));
    need(new RegExp(`^\\s+${p.gate}: "on opens [^"]+; owner opens it to owners only; off closes it",$`, "m").test(w.status), said("has a switch that Status does not explain"));
    need(new RegExp(`^${p.gate} = "(?:on|owner)"$`, "m").test(w.wrangler), said("has no switch in wrangler.toml"));
    need(w.atlas.split(`<a class="am-t" href="${p.path}">`).length === 2 && w.atlas.includes(`<b>${p.name}</b>`), said("is not on All pages with a drawing"));
    const plate = w.tools.filter((t) => t[0] === p.key);
    need(plate.length === 1 && plate[0][1] === p.name && plate[0][2].split(/(?<=[.!?])\s+/).every((s) => s.split(/\s+/).length <= 14) && /<path /.test(drawing(p.key)), said("has no plate on About with a drawing and short sentences"));
  }
  return out;
}

eq(missing(WORLD), [], "EVERY PAGE THAT STANDS ALONE IN THE NEW DESIGN HAS ALL A PAGE NEEDS: its route, its place in the rail, its tab, its sheet, its weight, its switch with a sentence, and a drawing on All pages and on About");

const less = (list, x) => list.filter((y) => y !== x), last = ALONE.at(-1), without = [
  ["no row in the site's table", { own: OWN.slice(0, -1) }, /names/], ["no row in the tests' table", { own: [...OWN, { ...OWN[0], key: "next" }] }, /names/],
  ["a gate that is another page's", { own: OWN.map((p) => (p.key === last.key ? { ...p, gate: ALONE[0].gate } : p)) }, /not the page/],
  ["no route", { paths: less(WORLD.paths, last.path) }, /no route/], ["no bare redirect", { paths: less(WORLD.paths, last.path.slice(0, -1)) }, /no route/],
  ["not of the design", { design: less(DESIGN_PAGES, last.key) }, /design/], ["no compiled sheet", { there: (p) => p !== `assets/css/pages/${last.key}.css` && there(p) }, /compiled sheet/],
  ["no sheet", { there: (p) => p !== OWN.at(-1).sheet.slice(1) && there(p) }, /no sheet/], ["no weight", { weights: less(WORLD.weights, last.key) }, /weight/],
  ["a switch the owner cannot see", { switches: less(OPS_SWITCHES, last.gate) }, /cannot see/], ["a switch with no sentence", { status: WORLD.status.replace(last.gate + ":", "FLOWS_OTHER:") }, /explain/],
  ["a switch that ships nowhere", { wrangler: WORLD.wrangler.replace(last.gate, "FLOWS_OTHER") }, /wrangler/], ["not on All pages", { atlas: atlasBody({ ...ALL_OPEN, [last.key]: false }) }, /All pages/],
  ["no plate on About", { tools: TOOLS.filter((t) => t[0] !== last.key) }, /About/], ["another tab lit", { tabs: FLOWS_TABS.map((t) => ({ ...t, keys: [...t.keys, last.key] })) }, /tab/],
  ["a rail in another order", { nav: FLOWS_NAV.map((g) => ({ ...g, items: [...g.items].reverse() })) }, /the rail reads/],
];
for (const [title, change, by] of without) { const got = missing({ ...WORLD, ...change }); ok(got.some((m) => by.test(m)), `PLANTED WRONG BUILD FAILS: ${title} (${got.join(" | ") || "nothing was missing"})`); planted++; }

eq([placeAfter(["a", "b"], "a", "x", (v) => v), placeAfter(["a", "b"], "", "x", (v) => v), placeAfter(["a", "b"], "b", "x", (v) => v)], [["a", "x", "b"], ["x", "a", "b"], ["a", "b", "x"]], "a row stands after the one it names, or first");

function railFaults(nav) {
  const bare = FLOWS_PAGES.sidePage({ username: "m", side: "long" }), out = [], hrefs = (html) => [...html.slice(html.indexOf('<nav class="flows-rail"'), html.indexOf('<div class="fx-side-f">')).matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
  for (let bits = 0; bits < 1 << ALONE.length; bits++) {
    const open = ALONE.filter((_, i) => bits & (1 << i)), got = nav(bare, Object.fromEntries(open.map((p) => [p.key, true])), "long"), want = open.reduce((html, p) => withRail(html, p), bare);
    if (got !== want) out.push(`with ${open.map((p) => p.name).join(", ") || "none"} open the rail reads ${hrefs(got).join(" ")}`);
  }
  const all = nav(bare, { ...ALL_OPEN, positioning: true, waterfall: true }, "long"), listed = hrefs(all);
  for (const [id, order] of Object.entries(RAIL)) if (order.some((href) => !listed.includes(href)) || listed.filter((h) => order.includes(h)).join() !== order.join()) out.push(`${id} reads ${listed.filter((h) => order.includes(h)).join(" ")}`);
  if (nav(all, { ...ALL_OPEN, positioning: true, waterfall: true }, "long") !== all) out.push("a second pass adds rows again");
  for (const p of ALONE) { const own = FLOWS_PAGES[p.page]({ username: "m" }); if (countRow(nav(own, ALL_OPEN, p.key), p) !== 0) out.push(`${p.name} is listed twice on its own page`); }
  for (const [html, open] of [[null, ALL_OPEN], ["<p>no rail</p>", ALL_OPEN], [bare, null], [bare, {}], [bare, { [ALONE[0].key]: "on" }]]) if (nav(html, open, "long") !== html) out.push("a page with no rail, or a gate that is not exactly open, is changed");
  return out;
}
eq(railFaults(railNav), [], `THE RAIL CARRIES EXACTLY THE OPEN PAGES, each in the place its group states, over all ${1 << ALONE.length} sets of them, whatever stands between; twice is once; and a page marks its own row and gets no second one`);
for (const [title, edits] of [
  ["a row stands at the end of its group", [["const near = Math.max(-1, ...g.items.slice(0, i).map(", "const near = Math.max(-1, ...g.items.map("]]],
  ["a row stands first in its group", [["const at = near < 0 ? from : out.indexOf(\"</a>\", near) + 4;", "const at = from;"]]],
  ["a closed page has its row", [["open[it.key] !== true || ", ""]]],
  ["a page names itself twice", [["it.key === slug || ", ""]]],
  ["a second pass adds the rows again", [[" || out.includes(` data-${it.mark}-nav>`)", ""]]],
  ["a gate that is merely truthy opens", [["open[it.key] !== true || ", "!open[it.key] || "]]],
]) { const M = await loadMutated("shared/flows-pages.js", edits); ok(railFaults(M.railNav).length > 0, "PLANTED WRONG BUILD FAILS: " + title); planted++; }

console.log(`✓ flows-alone: ${checks} checks over ${ALONE.length} pages that the new design alone has, ${planted} planted wrong builds each failed`);
