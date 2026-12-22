import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./screen-page.mjs";
import { applyTransforms } from "../truth/mutants.mjs";

export const FILES = { rail: "/assets/js/flows-screen-rail.js", table: "/assets/js/flows-screen-table.js", peek: "/assets/js/flows-screen-peek.js", page: "/assets/js/flows-screen.js", scatter: "/assets/js/flows-screen-scatter.js", sheet: "/assets/css/flows-lux-screen.css" };
export const source = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, fs.readFileSync(path.join(ROOT, f), "utf8")]));
const W = { sizes: [[1920, 1080]] }, D = { sizes: [[1440, 820]] }, M = { sizes: [[390, 844]] }, T = { sizes: [[1024, 768]] };

const PLANTS = [
  ["bars stand by count, not by its root", "rail", [["whole = Math.max(1.5, Math.sqrt(all / peak) * tall)", "whole = Math.max(1.5, (all / peak) * tall)"]], "rest"],
  ["a slider says no words", "rail", [['node.setAttribute("aria-valuetext", (v === null ? none : ctx.said(r.k, v)) +', 'node.setAttribute("data-x", (v === null ? none : ctx.said(r.k, v)) +']], "rest"],
  ["the lit part is the root of its count", "rail", [["Math.max(1, (whole * v) / all)", "Math.max(1, Math.sqrt(v / peak) * tall)"]], "brush"],
  ["names outside the band look chosen", "rail", [["(within(b) ? 0 : counts[base + b]), ink.out", "(within(b) ? 0 : counts[base + b]), ink.lit"]], "brush"],
  ["a brush always starts at the left", "rail", [['if (way === "new") apply(from, p);', 'if (way === "new") apply(0, p);']], "brush"],
  ["the edge is a limit", "rail", [["EDGE = 2.5", "EDGE = -9"]], "brush"],
  ["a cancelled drag stays", "rail", [["if (keep) ctx.commit(); else ctx.revert();", "ctx.commit();"]], "brush"],
  ["a press sets a filter", "rail", [["Math.abs(e.clientX - drag.x) < 3", "Math.abs(e.clientX - drag.x) < 0"]], "brush"],
  ["a handle drags both limits", "rail", [['else if (way === "lo") apply(p, z);', 'else if (way === "lo") apply(p, z + p - a);']], "brush"],
  ["the names without a value are not read out", "rail", [["if (past(e) && r.col.missing) none(r); else read(r, place(e));", "read(r, place(e));"]], "brush"],
  ["a filter keeps quiet about the names it cannot place", "page", [['tail = lost ? `, ${F.int(lost)} blank` : "";', 'tail = "";']], "brush"],
  ["every slider is a tab stop", "rail", [["node.tabIndex = x === r ? 0 : -1", "node.tabIndex = 0"]], "thumbs"],
  ["End does nothing", "rail", [['put(lo, e.key === "End" ? null : lo)', "put(lo, hi)"]], "thumbs"],
  ["the slider says its old value", "rail", [['node.setAttribute("aria-valuenow", String(v === null ? end : clamp(v, least, most)));', 'if (!node.hasAttribute("aria-valuenow") || v === null) node.setAttribute("aria-valuenow", String(end));']], "thumbs"],
  ["every key press is a step of history", "rail", [["ctx.commit(true); };", "ctx.commit(); };"]], "thumbs"],

  ["the histograms stop when the second table comes", "rail", [["          if (r.w) ticks(r);\n", "          r.w = 0;\n"]], "brush"],
  ["a slider's key is not kept", "page", [["    state.filters = next;\n    ask(false);\n  }\n  function rested()", "    state.filters = next;\n    write(false);\n    ask(false);\n  }\n  function rested()"]], "thumbs"],
  ["five presses inside one frame go one step", "page", [["if (frame) compute(); const at", "const at"]], "thumbs"],
  ["a limit takes its histogram's scale away", "rail", [["on && said.length > (ctx.phone() ? 18 : 24)", "on"]], "brush"],

  ["a percent is divided before it is rounded", "page", [['(plus ? F.signed(v, dp) : F.px(v, dp)) + "%"', "F.pct(v / 100, dp, plus)"]], "peek", { pick: ["name"] }],
  ["a place is read from a 32-bit share", "peek", [["(100 * (col.mid[i] - 0.5)) / col.n", "100 * col.rank[i]"]], "peek", { pick: ["name"] }],
  ["the sorted column gives way to the filters'", "table", [['new Set([lead.k, "chg", ...first])', "new Set(first)"]], "words"],
  ["names chosen on live prices stay over the close", "page", [['if (over || state.on === "live") ask(true);', 'if (state.on === "live") ask(true);']], "live", { pick: ["stops"] }],
  ["live prices are painted with the old rows", "page", [["table.refresh(K.rowsOf(order, ctx.run.pass));", "table.refresh();"]], "live", { pick: ["live"] }],

  ["the line is upside down", "table", [["f3(col.rank[i])", "f3(1 - col.rank[i])"]], "rest"],
  ["an absent value prints a zero", "table", [['put(td._x, gone ? "\\u2014" : ctx.text(c.k, i));', 'put(td._x, gone ? "0" : ctx.text(c.k, i));']], "rest"],
  ["a fall is green", "table", [['v > 0 ? "up" : v < 0 ? "down" : ""', 'v < 0 ? "up" : v > 0 ? "down" : ""']], "rest"],
  ["every row is in the page", "table", [["Math.ceil(high / tall) + OVER * 2", "rows.length"]], "rest"],
  ["the day's column does not name its session", "table", [['"Day, " + ctx.day()', '"Day"']], "rest"],
  ["a row that stays is not moved", "table", [["if (tr._at !== at) {", "if (tr._at < 0) {"]], "brush"],
  ["a scroll shows rows further on", "table", [["Math.floor(seen / tall) - OVER", "Math.floor(seen / tall) + OVER"]], "table"],
  ["the list ends early", "table", [["translateY(${deep - 1}px)", "translateY(${deep / 2}px)"]], "table"],
  ["the row in focus is not told", "table", [['table.setAttribute("aria-activedescendant", tr.id);', ""]], "table"],
  ["the reading order stays shuffled", "table", [["else body.insertBefore(tr, next);", ""]], "table"],
  ["shift sorts alone", "table", [["ctx.sortBy(key, e.shiftKey)", "ctx.sortBy(key, false)"]], "sorting"],
  ["a company is written as markup", "table", [['if (c.id === "nm") put(td._x, ctx.company(i) || "");', 'if (c.id === "nm") td.innerHTML = ctx.company(i) || "";']], "hostile"],
  ["the phone's row shows the cap whatever the sort", "table", [["[...asked, ctx.state.sort[0].k, ...play].find(own)", '["mcap"].find(own)']], "phone"],

  ["the light stands off its place", "peek", [["Math.max(0, pc / 100)", "Math.max(0, (pc - 5) / 90)"]], "peek", { pick: ["name"] }],
  ["an absent measure gives no reason", "peek", [['(has ? ", " + ctx.place(pc) : ", " + ctx.why(m.k, i))', '(has ? ", " + ctx.place(pc) : "")']], "peek", { pick: ["name"] }],
  ["the median of the set is the middle of the track", "peek", [['if (some) place(line.set, "--p", spot(p.median));', 'if (some) place(line.set, "--p", spot(50));']], "peek", { pick: ["name"] }],
  ["a set reads its place, not its value", "peek", [['p && p.median !== null ? ctx.middle(m.k) : "\\u2014"', 'p && p.median !== null ? ctx.place(p.median) : "\\u2014"']], "peek", { pick: ["name"] }],
  ["a finding repeats the filter", "peek", [[" && !taken.has(m.k))", ")"]], "peek", { pick: ["still"] }],
  ["a finding gives its place before its value", "peek", [['h("b", null, ctx.middle(m.k)), h("em", null, ctx.place(p.median))', 'h("b", null, ctx.place(p.median)), h("em", null, ctx.middle(m.k))']], "peek", { pick: ["still"] }],
  ["a fourth finding squeezes in", "peek", [["pick.length === 3", "pick.length === 4"]], "peek", { pick: ["late"] }],
  ["the lines jump while a limit is dragged", "peek", [["const next = ctx.busy() ? Math.max(held, more.offsetHeight) : 0;", "const next = 0;"]], "peek", { pick: ["still"] }],
  ["a hole stands under one finding", "sheet", [[".sc-same { display: grid; align-content: start; gap: 1px; }", ".sc-same { display: grid; align-content: start; gap: 1px; min-height: 120px; }"]], "peek", { pick: ["still"] }],
  ["a name with no partner gives its room away", "sheet", [["gap: 0 10px; min-height: 24px;", "gap: 0 10px; min-height: 0;"]], "peek", { pick: ["still"] }],
  ["a name off the live roster says nothing", "peek", [['if (!live) return h("p", { class: "sc-pn" }, now ? "No live price for this name." : "No later price for this name.");', "if (!live) return null;"]], "peek", { pick: ["still"] }],

  ["words write the address as they are typed", "page", [["    state.draft = got.filters;\n    offer(q, got);", "    state.filters = got.filters;\n    write(true);\n    offer(q, got);"]], "words"],
  ["an empty box offers nothing", "page", [["if (ctx.S && !$(\"scQ\").value && list.hidden) unfold(", "if (false) unfold("]], "words"],
  ["unknown words vanish", "page", [['    $("scQ").value = rest;\n', '    $("scQ").value = "";\n']], "words"],
  ["a company cannot be found by its name", "page", [["for (const x of called(", "for (const x of [] || called("]], "words"],
  ["the names without a next date are not counted", "page", [['undated(j) ? F.int(undated(j)) + " undated" : ""', '""']], "words"],
  ["Escape loses the filter it was changing", "page", [["if (f) add([f]); else ask(false); }", "ask(false); }"]], "words"],
  ["a chip counts every name", "page", [['"+" + F.int(ctx.run.without[j] - ctx.run.n)', '"+" + F.int(ctx.run.without[j])']], "brush"],
  ["every move paints at once", "page", [["if (frame) return; frame = requestAnimationFrame(() => { frame = 0; paint(keep); });", "paint(keep);"]], "brush"],
  ["Back leaves the page", "page", [['else history.pushState(null, "", place(next));\n      if (layer)', 'else history.replaceState(null, "", place(next));\n      if (layer)']], "address"],
  ["the cookie is everyone's", "page", [['"; Path=/flows; SameSite=Lax"', '"; Path=/; SameSite=Lax"']], "address"],
  ["the cookie wins over the address", "page", [["restore(location.hash.length > 1 ? location.hash.slice(1) : kept());", "restore(kept() || location.hash.slice(1));"]], "address"],
  ["a pending night prints null", "page", [['$("scNone").replaceChildren(h("p", null, h("b", null, text)));', '$("scNone").replaceChildren(h("p", null, h("b", null, text)), null);']], "states", { pick: ["pending"] }],
  ["the last filter removed drops the focus", "page", [["...K.NAMED_SCREENS.map(pill)); back(); return; }", "...K.NAMED_SCREENS.map(pill)); return; }"]], "words"],
  ["the names come back without the focus", "page", [['else if (was) $("scT").focus({ preventScroll: true });', ""]], "words"],
  ["a tap on a cross opens the keyboard", "page", [["const none = () => (TOUCH.matches ?", "const none = () => (false ?"]], "phone"],
  ["Back leaves the phone's sheet open", "page", [['if (SMALL.matches && !layer) { history.pushState(null, "", location.href); layer = 1; }', ""]], "phone"],
  ["Retry asks nothing", "page", [['root.dataset.state = "loading"; load(); }', 'root.dataset.state = "loading"; }']], "states", { pick: ["failed"] }],
  ["a filter that cannot apply looks applied", "page", [['"data-off": on ? null : ""', '"data-off": null']], "states", { pick: ["relations"] }],
  ["a filter that cannot apply does not say why", "page", [['noted || (f ? off(f) : "")', "noted"]], "states", { pick: ["shed"] }],
  ["a row of the same session is live", "page", [["body.session > universe.sessionDate", "body.session >= universe.sessionDate"]], "live", { pick: ["none"] }],
  ["a stale row is live", "page", [['state2 !== "stale" && state2 !== "pending" && ', ""]], "live", { pick: ["none"] }],
  ["a closed session has a running clock", "page", [['now = state2 !== "closed"', "now = true"]], "live", { pick: ["closed"] }],
  ["a live price stands among the closes", "page", [['const next = want === "live" ? K.openScreen(K.liveUniverse(joined(), live.rows, live.gone)) : closeS;', "const next = closeS;"]], "live", { pick: ["live"] }],
  ["live prices that lapse stay", "page", [["if (live && ff.staleAt) lapse", "if (false) lapse"]], "live", { pick: ["stops"] }],
  ["a page opens on live prices", "page", [['map: false, on: "close" };', 'map: false, on: "live" };'], ['state.on = p.get("on") === "live" ? "live" : "close";', 'state.on = "live";']], "live", { pick: ["live"] }],

  ["the night before is read at rest", "page", [["if (!shown.length || ctx.onLive()", "if (ctx.onLive()"]], "rest"],
  ["the night before is read at once", "page", [["namedNow() ? 0 : OPEN_MS", "0"]], "since", { pick: ["asked"] }],
  ["a change is told though a measure was not kept", "page", [["    if (c.why) return `${K.measureOf(c.f.k).label} was not kept on ${priorDay()}`;\n", "    if (c.why) return `No change since ${priorDay()}`;\n"]], "since", { pick: ["missing"] }],
  ["the names nobody can place are not counted", "page", [["c.blind.length ? `, ${F.int(c.blind.length)} untold` : \"\"", '""']], "since", { pick: ["asked"] }],
  ["a night is compared with itself", "page", [["u.sessionDate < universe.sessionDate ?", "u.sessionDate <= universe.sessionDate ?"]], "since", { pick: ["none"] }],
  ["those who left are said to have come", "page", [["`${F.int(c.came.length)} came in, ${F.int(c.left.length)} left", "`${F.int(c.left.length)} came in, ${F.int(c.came.length)} left"]], "since", { pick: ["asked"] }],

  ["a measure on its way loses its room", "rail", [["r.el.hidden = !col.open && !wait;", "r.el.hidden = !col.open;"]], "extras", { pick: ["slow"] }],
  ["a table of another night is joined", "page", [["const u = K.joinUniverse(universe, x);", "const u = K.joinUniverse(universe, { ...x, sessionDate: universe.sessionDate });"]], "extras", { pick: ["other"] }],
  ["a table that failed is still loading", "page", [['extras = { state: "failed", x: null }; rail.late(); ask(true); });', 'extras = { state: "loading", x: null }; rail.late(); ask(true); });']], "extras", { pick: ["failed"] }],
  ["Retry does not read the second table", "page", [['{ extras.state = "idle"; readExtras(); }', '{ }']], "extras", { pick: ["failed"] }],

  ["the axes are crossed", "scatter", [["px(X[i]) - r, py(Y[i]) - r, 2 * r, 2 * r", "px(Y[i]) - r, py(X[i]) - r, 2 * r, 2 * r"]], "scatter"],
  ["the scatter waits for a press", "page", [["on = beside || state.map;", "on = state.map;"]], "scatter"],
  ["a filter dims nothing", "scatter", [["g.globalAlpha = DIM;", "g.globalAlpha = 1;"]], "scatter"],
  ["a pointer on a bar lights nothing", "rail", [["      ctx.glow(r.k, b);\n", ""]], "scatter"],
  ["a box filters one measure", "scatter", [["ctx.both([at2.x, at2.y], [side(at2.x,", "ctx.both([at2.x, at2.y], [null && side(at2.x,"]], "scatter"],
  ["a measure stands against itself", "scatter", [["ctx.axes(k === x ? y : x, k)", "ctx.axes(x, k)"]], "scatter"],
  ["the correlation counts ties wrong", "scatter", [["(i + j + 1) / 2", "i + 1"], ["const ra = ranks(a), rb = ranks(b)", "const ra = ranks(b), rb = ranks(b)"]], "scatter"],

  ["the rows stand 40 px tall", "sheet", [[".sc-t { --row: 28px;", ".sc-t { --row: 40px;"]], "rest"],
  ["the page runs past the screen", "sheet", [["height: 100vh; height: 100dvh;", "height: 100vh; height: 108dvh;"]], "fit", D],
  ["the picture is away on a desk", "sheet", [["  .flows-body[data-lux=\"1\"] .sc .sc-side { display: flex; }", ""]], "fit", D],
  ["the picture stays when the dock takes its room", "sheet", [["  .flows-body[data-lux=\"1\"].has-dock-open .sc .sc-side { display: none; }\n", ""]], "fit", D],
  ["a measure's name is cut", "sheet", [["var(--mw, 140px)", "var(--mw, 88px)"]], "fit", D],
  ["the title row lies under the bar beside the dock", "sheet", [["  .flows-body[data-lux=\"1\"].has-dock-open .sc-top { margin-right: calc(var(--bar-end) - 416px - max(var(--gutter), var(--safe-r))); }\n", ""]], "fit", W],
  ["the Screens menu is cut at its last names", "sheet", [["  .flows-body[data-lux=\"1\"] .ui-pop:has(.sc-menu[data-of=\"scNamed\"]) { width: 500px; max-height: calc(100% - 16px); }\n", ""]], "since", { pick: ["asked"] }],
  ["the ticks run together", "rail", [["APART = 36", "APART = 14"]], "fit", D],
  ["the phone's header stands off its columns", "sheet", [["  .sc-t { --row: 52px; --end: 12px;", "  .sc-t { --row: 52px; --end: 12px; } .sc-t thead tr { --end: 2px; } .sc-t {"]], "fit", M],
  ["a handle is too thin for a thumb", "sheet", [["  .sc-th { width: 44px; margin-left: -22px;", "  .sc-th { width: 16px; margin-left: -8px;"]], "phone"],
  ["a phone is told to drag", "sheet", [['  .sc-chips[data-kind="named"] .sc-hint { display: none; }\n', ""]], "phone"],
  ["a strip that cannot scroll cuts its filters", "sheet", [["overflow: auto hidden; overscroll-behavior: contain; scrollbar-width: none;", "overflow: hidden;"]], "fit", M],
  ["the strip does not say there is more", "page", [["if (more) strip.dataset.more = more; else delete strip.dataset.more;", ""]], "fit", M],
  ["the newest filter is out of sight", "page", [["if (far > 0) strip.scrollLeft += far + 32;", ""]], "words"],
  ["the bar lies over the last names", "sheet", [["+ var(--safe-b) + 66px); }", "+ var(--safe-b) + 8px); }"]], "fit", M],
  ["a phone on its side shows no names", "sheet", [["  .sc { flex: none; height: 440px; }", "  .sc { flex: 1; }"]], "small"],
  ["a wider phone leaves its room empty", "table", [[".slice(0, spare)", ".slice(0, 0)"]], "small"],
  ["the line on who left is too thin for a thumb", "sheet", [["  .sc .sc-since { order: -1; height: 44px; }\n  .sc-since::before { inset: 0; }\n", ""]], "access", { pick: ["touch"] }],
  ["the help goes away while a question stands", "sheet", [["  .sc-top:has(.sc-since:not([hidden])) .sc-stamp { display: none; }\n", "  .sc-top:has(.sc-since:not([hidden])) .sc-id > :not(h1) { visibility: hidden; }\n"]], "phone"],
  ["one screen takes every tap", "sheet", [["  .sc-hold { position: relative;", "  .sc-hold {"]], "phone"],
  ["the scatter's menus do not say which way they run", "sheet", [["left: 0; display: block; color: var(--label-3); font: var(--lx-f-micro); pointer-events: none;", "left: 0; display: none;"]], "phone"],
  ["focus cannot be seen", "sheet", [["\n.sc-top { display: flex;", "\n.flows-body .sc :focus-visible { outline: none; }\n.sc-top { display: flex;"]], "access", { pick: ["keys"] }],
  ["the table's ring is cut by its panel", "sheet", [[".flows-body .sc-t:focus-visible { outline-offset: -2px; }\n", ""]], "access", { pick: ["keys"] }],
  ["forced colours lose the bars", "sheet", [["  .sc { --sc-all: GrayText; --sc-lit: CanvasText; --sc-hand: Highlight; --sc-out: GrayText;", "  .sc { --sc-all: Canvas; --sc-lit: Canvas; --sc-hand: Canvas; --sc-out: Canvas;"]], "access", { pick: ["forced"] }],
];

const SIGHT = new Set(["the lines jump while a limit is dragged", "the newest filter is out of sight"]);
const STANDS = { rest: ["rest", "bars"], brush: ["brush", "bars", "words"], thumbs: ["keys", "brush"], peek: ["look", "live"], small: ["phone"] };
const told = ([name, file, change, scenario, opts]) => ({ name, scenario, opts, walks: STANDS[scenario] || [scenario], files: () => ({ [FILES[file]]: applyTransforms(source[file], change, FILES[file]) }) });
const seen = ([name, file, , scenario]) => file === "sheet" || SIGHT.has(name) || ["scatter", "fit"].includes(scenario);

export const PAGE_PLANTS = PLANTS.filter((p) => !seen(p)).map(told);
export const SIGHT_PLANTS = PLANTS.filter(seen).map(told);
