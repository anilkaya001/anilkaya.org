import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { ROOT } from "./lib/screen-page.mjs";
import { SCENARIOS, failedSoFar, patience } from "./lib/screen-scenarios.mjs";
import { applyTransforms } from "./truth/mutants.mjs";

const PART = (() => { const m = /^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
const ONLY = process.env.PLANT_ONLY ? new RegExp(process.env.PLANT_ONLY) : null;
const FILES = { rail: "/assets/js/flows-screen-rail.js", table: "/assets/js/flows-screen-table.js", peek: "/assets/js/flows-screen-peek.js", page: "/assets/js/flows-screen.js", scatter: "/assets/js/flows-screen-scatter.js", sheet: "/assets/css/flows-screen.css" };
const source = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, fs.readFileSync(path.join(ROOT, f), "utf8")]));
const D = { sizes: [[1440, 820]], designs: [true] }, M = { sizes: [[390, 844]], designs: [false] };

const PLANTS = [
  ["bars stand by count, not by its root", "rail", [["Math.sqrt(v / peak) * tall", "(v / peak) * tall"]], "rest"],
  ["a slider says no words", "rail", [['node.setAttribute("aria-valuetext", v === null ? none : ctx.said(r.k, v));', ""]], "rest"],
  ["the bright bars are every name's", "rail", [["(b) => counts[base + b], peak, ink.on", "(b) => r.col.all[b], peak, ink.on"]], "brush"],
  ["names outside the band look chosen", "rail", [["(within(b) ? 0 : counts[base + b]), peak, ink.out", "(within(b) ? 0 : counts[base + b]), peak, ink.pick"]], "brush"],
  ["a brush always starts at the left", "rail", [['if (way === "new") apply(from, p);', 'if (way === "new") apply(0, p);']], "brush"],
  ["the edge is a limit", "rail", [["EDGE = 2.5", "EDGE = -9"]], "brush"],
  ["a cancelled drag stays", "rail", [["if (keep) ctx.commit(); else ctx.revert();", "ctx.commit();"]], "brush"],
  ["a press sets a filter", "rail", [["Math.abs(e.clientX - drag.x) < 3", "Math.abs(e.clientX - drag.x) < 0"]], "brush"],
  ["a handle drags both limits", "rail", [['else if (way === "lo") apply(p, z);', 'else if (way === "lo") apply(p, z + p - a);']], "brush"],
  ["every slider is a tab stop", "rail", [["node.tabIndex = x === r ? 0 : -1", "node.tabIndex = 0"]], "thumbs"],
  ["End does nothing", "rail", [['put(lo, e.key === "End" ? null : lo)', "put(lo, hi)"]], "thumbs"],
  ["the slider says its old value", "rail", [['node.setAttribute("aria-valuenow", String(v === null ? end : clamp(v, least, most)));', 'if (!node.hasAttribute("aria-valuenow") || v === null) node.setAttribute("aria-valuenow", String(end));']], "thumbs"],

  ["the bar is upside down", "table", [["col.rank[i].toFixed(2)", "(1 - col.rank[i]).toFixed(2)"]], "rest"],
  ["an absent value prints a zero", "table", [['put(td._x, gone ? "\\u2014" : ctx.bare(c.k, i));', 'put(td._x, gone ? "0" : ctx.bare(c.k, i));']], "rest"],
  ["a fall is green", "table", [['v > 0 ? "up" : v < 0 ? "down" : ""', 'v < 0 ? "up" : v > 0 ? "down" : ""']], "rest"],
  ["every row is in the page", "table", [["Math.ceil(high / tall) + OVER * 2", "rows.length"]], "rest"],
  ["a row that stays is not moved", "table", [["if (tr._at !== at) {", "if (tr._at < 0) {"]], "brush"],
  ["a scroll shows rows further on", "table", [["Math.floor(seen / tall) - OVER", "Math.floor(seen / tall) + OVER"]], "table"],
  ["the list ends early", "table", [["translateY(${deep - 1}px)", "translateY(${deep / 2}px)"]], "table"],
  ["the row in focus is not told", "table", [['table.setAttribute("aria-activedescendant", tr.id);', ""]], "table"],
  ["the reading order stays shuffled", "table", [["else body.insertBefore(tr, next);", ""]], "table"],
  ["shift sorts alone", "table", [["ctx.sortBy(key, e.shiftKey)", "ctx.sortBy(key, false)"]], "sorting"],
  ["a company is written as markup", "table", [['put(td._x, ctx.company(i) || "");', 'td.innerHTML = ctx.company(i) || "";']], "hostile"],
  ["the phone's row shows the cap whatever the sort", "table", [["[ctx.state.sort[0].k, ...play].find(own)", '["mcap"].find(own)']], "phone"],

  ["the dot stands on the whole range", "peek", [["(pc - 5) / 90", "pc / 100"]], "peek", { pick: ["name"] }],
  ["an absent measure gives no reason", "peek", [["tip = gone ? ctx.why(m.k, i) : m.def", "tip = m.def"]], "peek", { pick: ["name"] }],
  ["the set's median is the name's", "peek", [["if (some) place(line.set, \"--p\", spot(p.median));", "if (some) place(line.set, \"--p\", spot(50));"]], "peek", { pick: ["name"] }],
  ["a set reads its percentile, not its value", "peek", [["ctx.middle(m.k)", "nth(p.median)"]], "peek", { pick: ["name"] }],
  ["a finding repeats the filter", "peek", [[" && !held.has(m.k))", ")"]], "peek", { pick: ["still"] }],
  ["a fourth finding squeezes in", "peek", [["pick.length === 3", "pick.length === 4"]], "peek", { pick: ["late"] }],
  ["a set with nothing to say gives its room away", "sheet", [[".sc-same { gap: 1px; min-height: 92px; }", ".sc-same { gap: 1px; }"]], "peek", { pick: ["still"] }],
  ["a name with no partner gives its room away", "sheet", [[".sc-kin { gap: 4px; min-height: 80px; }", ".sc-kin { gap: 4px; }"]], "peek", { pick: ["still"] }],
  ["a name off the live roster says nothing", "peek", [['if (!live) return h("p", { class: "sc-pn" }, now ? "No live price for this name." : "No later price for this name.");', "if (!live) return null;"]], "peek", { pick: ["still"] }],
  ["related names wait for a quiet moment", "page", [["    if (i >= 0) related();\n", ""]], "peek", { pick: ["late"] }],

  ["words write the address as they are typed", "page", [["    state.draft = got.filters;\n    offer(q, got);", "    state.filters = got.filters;\n    write(true);\n    offer(q, got);"]], "words"],
  ["an empty box offers nothing", "page", [["if (ctx.S && !$(\"scQ\").value && list.hidden) unfold(", "if (false) unfold("]], "words"],
  ["unknown words vanish", "page", [['    $("scQ").value = rest;\n', '    $("scQ").value = "";\n']], "words"],
  ["a chip counts every name", "page", [["ctx.run.without[j] - ctx.run.n) : \"\")", "ctx.run.without[j]) : \"\")"]], "brush"],
  ["every move paints at once", "page", [["if (frame) return; frame = requestAnimationFrame(() => { frame = 0; paint(keep); });", "paint(keep);"]], "brush"],
  ["Back leaves the page", "page", [['history.pushState(null, "", url)', 'history.replaceState(null, "", url)']], "address"],
  ["the cookie is everyone's", "page", [['"; Path=/flows; SameSite=Lax"', '"; Path=/; SameSite=Lax"']], "address"],
  ["the cookie wins over the address", "page", [["restore(location.hash.length > 1 ? location.hash.slice(1) : kept());", "restore(kept() || location.hash.slice(1));"]], "address"],
  ["a pending night prints null", "page", [['$("scNone").replaceChildren(h("p", null, h("b", null, text)));', '$("scNone").replaceChildren(h("p", null, h("b", null, text)), null);']], "states", { pick: ["pending"] }],
  ["the last filter removed drops the focus", "page", [["...K.NAMED_SCREENS.map(pill)); back(); return; }", "...K.NAMED_SCREENS.map(pill)); return; }"]], "words"],
  ["the names come back without the focus", "page", [['else if (was) $("scT").focus({ preventScroll: true });', ""]], "words"],
  ["a tap on a cross opens the keyboard", "page", [["const none = () => (TOUCH.matches ?", "const none = () => (false ?"]], "phone"],
  ["Retry asks nothing", "page", [['root.dataset.state = "loading"; load(); }', 'root.dataset.state = "loading"; }']], "states", { pick: ["failed"] }],
  ["a filter that cannot apply looks applied", "page", [['"data-off": on ? null : ""', '"data-off": null']], "states", { pick: ["relations"] }],
  ["a row of the same session is live", "page", [["body.session > universe.sessionDate", "body.session >= universe.sessionDate"]], "live", { pick: ["none"] }],
  ["a stale row is live", "page", [['state !== "stale" && state !== "pending" && ', ""]], "live", { pick: ["none"] }],
  ["a closed session is live", "page", [['now = state !== "closed"', "now = true"]], "live", { pick: ["closed"] }],

  ["the axes are crossed", "scatter", [["g.arc(px(X[i]), py(Y[i]), r, 0, 6.2832); g.fill(); };", "g.arc(px(Y[i]), py(X[i]), r, 0, 6.2832); g.fill(); };"]], "scatter"],
  ["a box filters one measure", "scatter", [["side(ctx.state.x, Math.min(ax(d.x0)", "null && side(ctx.state.x, Math.min(ax(d.x0)"]], "scatter"],
  ["a measure stands against itself", "scatter", [["ctx.axes(k === x ? y : x, k)", "ctx.axes(x, k)"]], "scatter"],
  ["the correlation counts ties wrong", "scatter", [["(i + j + 1) / 2", "i + 1"], ["const ra = ranks(a), rb = ranks(b)", "const ra = ranks(b), rb = ranks(b)"]], "scatter"],

  ["the rows stand 40 px tall", "sheet", [["top: 0; height: 32px; contain", "top: 0; height: 40px; contain"]], "rest"],
  ["the page runs past the screen", "sheet", [["  height: 100dvh;\n", "  height: 108dvh;\n"]], "fit", D],
  ["the peek is away on a desk", "sheet", [["@media (min-width: 1360px) {\n  @container", "@media (min-width: 1600px) {\n  @container"]], "fit", D],
  ["the peek stays when the dock takes its room", "sheet", [["@media (min-width: 1360px) {\n  @container screen (min-width: 1040px)", "@media (min-width: 1360px) {\n  @container screen (min-width: 40px)"]], "fit", D],
  ["the room is asked of an element whose padding alone changes", "sheet", [["  .sc { container: screen / inline-size; }", "  .flows-body[data-flows-page=\"screen\"] .flows-main { container: screen / inline-size; }"]], "fit", D],
  ["a measure's name is cut", "sheet", [["var(--mw, 120px)", "var(--mw, 88px)"]], "fit", D],
  ["a caption loses its tails", "sheet", [["align-self: start; padding-bottom: 3px;", "align-self: start;"]], "fit", D],
  ["the ticks run together", "rail", [["APART = 36", "APART = 14"]], "fit", D],
  ["a filtered column is cut to keep the close", "table", [['play.includes("px") || !tight(bare - WIDE.px - WIDE.chg)', "true"]], "fit", { sizes: [[1440, 820]], designs: [false] }],
  ["the phone's header stands off its columns", "sheet", [["  .sc-t { --end: 14px;", "  .sc-t { --end: 14px; } .sc-t thead tr { --end: 2px; } .sc-t {"]], "fit", M],
  ["a handle is too thin for a thumb", "sheet", [["  .sc-th { width: 44px; margin-left: -22px;", "  .sc-th { width: 16px; margin-left: -8px;"]], "phone"],
  ["a strip that cannot scroll cuts its filters", "sheet", [["overflow: auto hidden; scrollbar-width: none;", "overflow: hidden;"]], "fit", { sizes: [[1024, 768]], designs: [false] }],
  ["the strip does not say there is more", "page", [["if (more) strip.dataset.more = more; else delete strip.dataset.more;", ""]], "fit", { sizes: [[1024, 768]], designs: [false] }],
  ["the newest filter is out of sight", "page", [["if (far > 0) box.scrollLeft += far + 32;", ""]], "words"],
  ["the bar lies over the last names", "sheet", [["+ var(--safe-b) + 64px); }", "+ var(--safe-b) + 8px); }"]], "fit", M],
  ["the last row runs under the rim", "sheet", [["min-width: 0; padding-bottom: 4px; overflow: hidden;", "min-width: 0; overflow: hidden;"]], "fit", D],
  ["a phone on its side shows no names", "sheet", [["  .sc { flex: none; height: 440px; }", "  .sc { flex: 1; }"]], "small"],
  ["the date is cut on a narrow phone", "sheet", [["  .sc-stamp .o { display: none; }", "  .sc-stamp .o { display: inline; }"]], "small"],
  ["a phone's columns have no unit", "sheet", [["  .sc-hb { min-height: 44px; padding-top: 0; }", "  .sc-hb { min-height: 44px; padding-top: 0; } .sc-hb small { display: none; }"]], "small"],
  ["a wider phone leaves its room empty", "table", [[".slice(0, spare)", ".slice(0, 0)"]], "small"],
  ["one screen takes every tap", "sheet", [["  .sc-hold { position: relative;", "  .sc-hold {"]], "phone"],
  ["the scatter's menus do not say which way they run", "sheet", [["  .sc-sl small { display: block;", "  .sc-sl small { display: none;"]], "phone"],
  ["focus cannot be seen", "sheet", [["\n.sc-top { display: grid;", "\n.flows-body .sc :focus-visible { outline: none; }\n.sc-top { display: grid;"]], "access", { pick: ["keys"] }],
  ["the table's ring is cut by its panel", "sheet", [[".flows-body .sc-t:focus-visible { outline-offset: -2px; }\n", ""]], "access", { pick: ["keys"] }],
  ["forced colours lose the bars", "sheet", [["  .sc { --sc-all: GrayText; --sc-on: CanvasText; --sc-pick: Highlight;", "  .sc { --sc-all: Canvas; --sc-on: Canvas; --sc-pick: Canvas;"]], "access", { pick: ["forced"] }],
];

patience.ms = 5000;
const browser = await chromium.launch(), missed = [];
let ran = 0;
for (let i = 0; i < PLANTS.length; i++) {
  if (i % PART[1] !== PART[0] || (ONLY && !ONLY.test(PLANTS[i][0]))) continue;
  const [name, file, change, scenario, opts] = PLANTS[i], began = Date.now(), files = { [FILES[file]]: applyTransforms(source[file], change, FILES[file]) };
  let bad, broke = "";
  try { ({ bad } = await SCENARIOS[scenario](browser, { files }, opts)); } catch (e) { bad = failedSoFar().slice(); broke = String(e.message).split("\n")[0].slice(0, 100); }
  for (const c of browser.contexts()) await c.close();
  ran++;
  if (!bad.length) missed.push(name);
  if (process.env.SHOW_PLANTS || !bad.length) console.log(`${bad.length ? "caught" : "MISSED"} ${name} (${((Date.now() - began) / 1000).toFixed(1)} s): ${(bad[0] || "").slice(0, 150)}${broke ? `, then it broke: ${broke}` : ""}`);
}
await browser.close();
assert.deepEqual(missed, [], "each planted wrong build fails a check of its scenario, not only by a crash");
console.log(`✓ flows-screen-plants, part ${PART[0] + 1} of ${PART[1]}: ${ran} of ${PLANTS.length} planted wrong builds failed`);
