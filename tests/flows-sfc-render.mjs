import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { flowsPageRows, FLOWS_PAGE_SLUGS } from "../server/routes/flows-pages.js";
import { ledgerView, parseScope } from "../shared/flows-sfc-view.js";
import * as COPY from "../shared/flows-sfc-copy.js";
import { moneyShort, moneyOut, leanBounds } from "../shared/flows-sfc-display.js";
import { lintText, htmlToText, stringLeaves, tooLong } from "./lib/copy-lint.mjs";
import { loadVariant } from "./lib/sfc-variant.mjs";
import { storedInput, NOW_INTRADAY } from "./lib/sfc-stored.mjs";
import { mount, HTML, BOOKS, JS, CSS, ROOT, realisticWorld, determinedWorld, inputFor, respondWith } from "./lib/sfc-render-world.mjs";

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const MINUS = "−", DASH = "—";
const COPY_TOTAL_ALL = "Total, all rows";
const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(|(?<![-\w])(?:white|black|red|green|blue|gray|grey|orange|yellow)(?![-\w])/;
const booked = (b, w, h, o = {}) => mount(b, w, h, { html: BOOKS, ...o });
const beams = (page) => page.$$eval("#sfPaidList .lx-tb .lx-tr, #sfNamesList .lx-tb .lx-tr", (a) => a.filter((r) => r.getClientRects().length > 0).map((r) => {
  const cell = r.querySelector('[data-k="b"]'), svg = cell && cell.querySelector("svg");
  return svg ? [Math.round(cell.getBoundingClientRect().width), Math.round(svg.getBoundingClientRect().width), svg.querySelectorAll("path, rect").length] : [0, 0, 0];
}));
const whole = (page) => page.$$eval(".sf-st tbody th", (a) => a.length > 0 && a.every((th) => {
  const range = document.createRange();
  range.selectNodeContents(th);
  return range.getBoundingClientRect().right <= th.getBoundingClientRect().right + 0.5;
}));
const lit = (list, least = 60) => list.length > 1 && list.every(([cell, svg, marks]) => cell >= least && Math.abs(cell - svg) <= 2 && marks > 1);
const bars = (page) => page.$$eval("#sfBody .sf-st tbody td.tl .tw", (a) => a.filter((w) => w.getClientRects().length > 0).map((w) => {
  const c = w.closest("td").getBoundingClientRect(), all = [...w.children].map((e) => e.getBoundingClientRect());
  return [Math.min(...all.map((b) => b.left)) - c.left, c.right - Math.max(...all.map((b) => b.right)), Math.min(...all.map((b) => b.top)) - c.top, c.bottom - Math.max(...all.map((b) => b.bottom)), w.querySelector("svg").getBoundingClientRect().width].map((v) => Math.round(v * 10) / 10);
}));
const drawn = (list) => list.length >= 10 && list.every(([left, right, top, bottom, wide]) => Math.min(left, right, top, bottom) >= 0 && wide >= 35.5);
const joined = (page) => page.$$eval(".sf-st .h-tilt small", (a) => a.length > 0 && a.every((e) => {
  const text = e.firstChild, at = text.data.indexOf("±"), top = (i) => { const r = document.createRange(); r.setStart(text, i); r.setEnd(text, i + 1); return r.getBoundingClientRect().top; };
  return at > 0 && Math.abs(top(at) - top(at + 1)) < 1;
}));
const tickers = (page) => page.$$eval("#sfNamesList .lx-tb .lx-tr", (a) => a.filter((r) => r.getClientRects().length > 0).map((r) => {
  const cell = r.querySelector('[data-k="t"]'), name = cell.querySelector("b");
  return [name.textContent, Math.round((cell.getBoundingClientRect().right - name.getBoundingClientRect().right) * 10) / 10, cell.querySelectorAll(".ui-logo").length];
}));
const firms = (page, within = "#sfNamesList") => page.$$eval(within + " .lx-tb .lx-tf", (a) => a.filter((e) => e.getClientRects().length > 0 && e.textContent !== "").map((e) => {
  const range = document.createRange();
  range.selectNodeContents(e);
  return range.getBoundingClientRect().width <= e.getBoundingClientRect().width + 0.5;
}));
const lines = (page) => page.$$eval("#sfBody .sf-wt tbody :is(th, td.ct)", (a) => a.map((e) => {
  const range = document.createRange();
  range.selectNodeContents(e);
  return new Set([...range.getClientRects()].map((b) => Math.round(b.top))).size;
}));
const filled = async (page) => {
  await page.$$eval("#sfBody .sf-wt tbody tr", (a) => a.forEach((r, i) => { for (const id of ["ask", "bid"]) { const cell = r.querySelector(".c-" + id); if (cell) cell.textContent = i % 2 ? "8,888" : "88.88"; } }));
  return (await audit(page)).filter((p) => /^text cut/.test(p));
};
const named = (list, marks) => list.length > 1 && list.every(([, room, mark]) => room >= 0 && mark === marks);
const SIZES = [[1920, 1080], [1920, 940], [1440, 820], [1024, 768], [390, 844], [390, 664]];
const STATIC_DIALOG = /<dialog[\s\S]*?<\/dialog>/g;

{
  eq((HTML.match(/<h1[ >]/g) || []).length, 1, "one h1");
  ok(/<title>Flows — Premium ledger<\/title>/.test(HTML), "the title says Premium ledger");
  ok(/<h1 id="fxTitle">Premium ledger<\/h1>/.test(HTML) && /data-fx-hero/.test(HTML), "the heading and its hero hook");
  ok(/data-flows-page="ledger"/.test(HTML), "the page owns the one-screen shell hook");
  ok(/<tr class="gr"><td aria-hidden="true"><\/td>/.test(HTML), "the first empty header cell of the grid is hidden from a screen reader");
  ok(/<td class="corner" role="columnheader"><span class="visually-hidden">Entry<\/span><\/td>/.test(HTML), "and the corner of the column-head row is a column header named Entry");
  ok(/<table class="sf-t sf-st"[^>]*data-skel="1"[^>]*aria-labelledby="sfSideT"/.test(HTML), "and the skeleton sector table is named by its panel heading");
  const nav = /<aside class="fx-side"[\s\S]*?<\/aside>/.exec(HTML)[0];
  ok(/href="\/flows\/ledger\/"[^>]*aria-current="page"/.test(nav) && nav.includes(">Ledger<"), "the rail names Ledger on its own page");
  ok(/href="\/flows\/ledger\/"/.test(PAGES.marketPage({ username: "test" })) && /href="\/flows\/ledger\/"/.test(PAGES.movesPage({ username: "test" })), "and every other page links it");
  ok(/\/assets\/js\/flows-sfc\.js\?v=\d+/.test(HTML) && /\/assets\/css\/flows-sfc\.css\?v=\d+/.test(HTML), "the controller and the sheet are versioned");
  ok(!/<script[^>]*flows-chart\.js|flows-feeds\.css|flows-rt\.js/.test(HTML), "no chart library, feeds sheet or rail; the bar names the chart library for its answers and loads it with them");
  for (const id of ["sf", "sfStatus", "sfStamp", "sfPeriod", "sfCrumbs", "sfScope", "sfHero", "sfLeanV", "sfLeanVerdict", "sfLeanBar", "sfLeanFig", "sfCells", "sfChecks", "sfCheckLine", "sfNote", "sfTabs", "sfStage", "sfLedger", "sfSide", "sfRead", "sfMatrix", "sfGroups", "sfCellLine", "sfBody", "sfView", "sfReadBox", "sfStrip", "sfInfoDlg", "sfInfoBtn", "sfInfoX"]) ok(new RegExp('id="' + id + '"').test(HTML), "the page carries #" + id);
  eq([...HTML.matchAll(/<span class="hc-k">([^<]*)<\/span>/g)].map((x) => x[1]), [COPY.HERO.cells.held.label, "Net calls bought", "Net puts bought"], "the served skeleton names the three hero cells, and the two nets say bought");
  const text = htmlToText(HTML.replace(/<aside class="fx-side"[\s\S]*?<\/aside>/, "").replace(/<dialog class="ui-pal qb"[\s\S]*?<\/dialog>/, "").replace(/<header[\s\S]*?<\/header>/, ""));
  eq(lintText(text).map((h) => `${h.rule} ${JSON.stringify(h.match)} :: ${h.sentence.slice(0, 80)}`), [], "the served page text passes every copy rule: no unsided, no tape, no sector transfer, nothing leaving, no forecast word, sentences of at most fourteen words");
  const dialog = (HTML.match(STATIC_DIALOG) || []).join(" ");
  for (const line of COPY.INFO) ok(dialog.includes(line.replace(/&/g, "&amp;").replace(/'/g, "&#39;")), "the info dialog carries: " + line.slice(0, 50));
  for (const line of COPY.NOT_BUILT) ok(dialog.includes(line), "and the not-built line: " + line.slice(0, 40));
  ok(dialog.includes(COPY.BALANCING_DEFINITION), "and the definition of the balancing entry");
  ok(HTML.includes(COPY.KEY_LINE) && HTML.includes(COPY.ZERO_LINE), "the key and the zero line are in the served HTML");
  ok(!COLOUR_LITERAL.test(CSS), "the sheet holds no colour literal: tokens only");
  ok(!COLOUR_LITERAL.test(JS.replace(/&#39;/g, "").replace(/\bK\.hue\("white"\)/g, "")), "and neither does the script, which names the kit's tones");
  ok(COLOUR_LITERAL.test(CSS + "\n.x { color: #fff; }") && COLOUR_LITERAL.test(CSS + "\n.x { background: rgb(1, 2, 3); }"), "and the scan catches a planted literal");
  ok(!/(^|[^-\w])transition\b/.test(CSS.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "")), "every transition sits inside no-preference");
  ok(!/\bglobalThis\.|(?<![\w.])window\.[A-Za-z]+\s*=(?!=)/.test(JS.replace(/globalThis\.__LedgerTest/, "")), "no new global");
  ok(!/\/\*|(^|[^:"'`])\/\/\s/.test(CSS + JS), "no comment in the sheet or the script");
  const scrollers = (sheet) => /overflow(-y)?:\s*(auto|scroll)/.test(sheet.replace(/\n\.sf-dlg \{[^}]*\}/, "").replace(/\n\.sf-mat \{ overflow-x: hidden; overflow-y: auto; \}/, "").replace(/\n  \.flows-body\[data-flows-page="ledger"\] \.flows-main \{[^}]*\}/, ""));
  ok(!scrollers(CSS), "the sheet scrolls nothing but the info dialog, which can be taller than a phone, the ledger's own slot and the page's own area, which scroll only where a zoomed or tiny window leaves them less than their content needs");
  ok(scrollers(CSS + "\n.sf-st { overflow-y: auto; }") && scrollers(CSS + "\n.sf-body { overflow: scroll; }"), "and the scan catches a planted scroller elsewhere");
  ok(!/\btape\b/i.test(JS + CSS), "the word tape is nowhere in the controller or the sheet");
  const literals = [...JS.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? m[3])
    .filter((x) => x.split(/\s+/).filter((w) => /^[A-Za-z]{2,}/.test(w)).length >= 2 && !/[<>=;{}[\]#]/.test(x.replace(/\$\{[^}]*\}/g, "")));
  const jsHits = literals.flatMap((s) => lintText(s.replace(/\$\{[^}]*\}/g, "x")).map((h) => `${h.rule} ${JSON.stringify(h.match)} :: ${s.slice(0, 70)}`));
  eq(jsHits, [], "the controller's own sentences pass the copy rules");
  ok(literals.length >= 12, "and there are enough of them for that to mean something: " + literals.length);
}

{
  ok(FLOWS_PAGE_SLUGS.includes("ledger"), "the route table lists the page");
  const rows = flowsPageRows({ currentFlowsUser: async () => ({ username: "u" }), readFlowsSummary: async () => null, isOwner: () => false });
  const row = rows.find((r) => r.id === "flows.pages.ledger");
  const closed = await row.handler({ request: new Request("https://x.test/flows/ledger/"), env: {}, url: new URL("https://x.test/flows/ledger/") }).then(() => null, (e) => e.status);
  eq(closed, 404, "a member does not find the page while FLOWS_LEDGER is unset");
  const res = await row.handler({ request: new Request("https://x.test/flows/ledger/"), env: { FLOWS_LEDGER: "on" }, url: new URL("https://x.test/flows/ledger/") });
  eq(res.status, 200, "and is served it once the switch is on");
  ok((await res.text()).includes('data-flows-page="ledger"'), "and it is the ledger");
  const bare = rows.find((r) => r.id === "flows.pages.ledger.bare");
  eq(bare.path, "/flows/ledger", "the bare path has a redirect row");
  const anon = flowsPageRows({ currentFlowsUser: async () => null, readFlowsSummary: async () => null, isOwner: () => false }).find((r) => r.id === "flows.pages.ledger");
  ok((await (await anon.handler({ request: new Request("https://x.test/flows/ledger/"), env: {}, url: new URL("https://x.test/flows/ledger/") })).text()).includes("login"), "an anonymous visitor is answered with the sign-in page");
}

const T = (() => {
  const sandbox = { globalThis: null, URLSearchParams };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(JS, sandbox);
  const raw = sandbox.__LedgerTest;
  const plain = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "function" ? (...a) => plain(v(...a)) : v]));
})();

{
  ok(T && typeof T.tiltBar === "function", "the page exposes its pure functions only where there is no document");
  const u = (v, S) => (100 * v) / S;
  const over = T.tiltBar(500, 100, 1000, "above");
  eq([over.lo, over.hi, over.mid, over.fill], [u(400, 1000), u(600, 1000), u(500, 1000), { x: 0, width: u(400, 1000) }], "above: the fill runs from the axis to R minus the band, the proven part");
  const under = T.tiltBar(-500, 100, 1000, "below");
  eq([under.fill.x, under.fill.width], [u(-400, 1000), -u(-400, 1000)], "below: from R plus the band to the axis");
  eq(T.tiltBar(50, 200, 1000, "undetermined").fill, null, "within the band: no fill at all");
  eq(T.tiltBar(0, 0, 1000, "at").fill, null, "at share: no fill");
  eq(T.tiltBar(5000, 5000, 1000, "above").hi, 100, "a figure past the scale is held at the edge, never drawn outside");
  eq(T.tiltBar(-5000, 0, 1000, "below").lo, -100, "on the other side too");
  eq(T.nameBar(250, 1000), { x: 0, width: 25, mid: 25 }, "a name's bar is its figure on the same kind of scale");
  eq(T.nameBar(-250, 1000), { x: -25, width: 25, mid: -25 }, "and negative to the left");
  const w = T.arrowWidths([100, 50, 0, 25], 100);
  eq(w, [T.ARROW_MAX, T.ARROW_MAX / 2, 0, T.ARROW_MAX / 4], "arrow widths are one linear scale; a zero amount has no arrow");
  eq(T.arrowWidths([1, 100], 100)[0], T.ARROW_MIN, "a tiny amount keeps a visible arrow");
  eq(T.arrowWidths([5], 0), [0], "no maximum, no arrows");
  const grid = [[true, true, false, false], [false, true, true, false], [true, false, false, true]];
  eq(T.nextCell(grid, 0, 1, "ArrowRight"), null, "right of the last non-blank cell of a row there is nothing, the blanks are skipped and the edge stops it");
  eq(T.nextCell(grid, 0, 0, "ArrowRight"), [0, 1], "right");
  eq(T.nextCell(grid, 0, 1, "ArrowDown"), [1, 1], "down");
  eq(T.nextCell(grid, 1, 1, "ArrowDown"), null, "down into a blank is no move");
  eq(T.nextCell(grid, 1, 2, "ArrowLeft"), [1, 1], "left");
  eq(T.nextCell(grid, 2, 0, "End"), [2, 3], "End goes to the last non-blank cell of the row");
  eq(T.nextCell(grid, 2, 3, "Home"), [2, 0], "Home to the first");
  eq(T.nextCell(grid, 0, 0, "x"), null, "any other key is no move");
  eq(T.nextCell([], 0, 0, "ArrowUp"), null, "an empty grid is no move");
  eq(T.parseHash("#scope=sector%3AEnergy&period=session&w=flow"), { scope: "sector:Energy", period: "session", w: "flow" }, "the address is read");
  eq(T.parseHash(""), { scope: "all", period: null, w: "table" }, "no address is the default view");
  eq(T.parseHash("#period=never&w=sideways"), { scope: "all", period: null, w: "table" }, "an unknown period or view is the default");
  eq(T.hashOf("sector:Index & ETF", "five", "flow"), "#scope=sector%3AIndex+%26+ETF&period=five&w=flow", "the address is written and encoded");
  eq(T.hashOf("all", null, "table"), "", "the default view has no address");
  eq(T.parseHash(T.hashOf("name:BRK.B", "intraday", "flow")), { scope: "name:BRK.B", period: "intraday", w: "flow" }, "and it round-trips");
}

const audit = (page) => page.evaluate(() => {
  const out = [], phone = innerWidth < 900;
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
  const se = document.scrollingElement;
  if (!phone && se.scrollHeight > innerHeight) out.push("page scrolls vertically " + se.scrollHeight + " over " + innerHeight);
  if (se.scrollWidth > innerWidth) out.push("page scrolls sideways " + se.scrollWidth + " over " + innerWidth);
  for (const scroller of [document.querySelector(".flows-main"), document.querySelector(".flows-shell, .flows-body")]) {
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1 && getComputedStyle(scroller).overflowY !== "visible") out.push("a container scrolls: " + scroller.className + " " + scroller.scrollHeight + " over " + scroller.clientHeight);
  }
  for (const host of document.querySelectorAll(".sf-mat, .sf-body, .sf-fl")) {
    if (vis(host) && host.scrollHeight > host.clientHeight + 1) out.push("rows clipped in " + host.id + ": " + host.scrollHeight + " over " + host.clientHeight);
  }
  for (const pop of document.querySelectorAll(".sf-checks")) {
    const r = pop.getBoundingClientRect();
    if (vis(pop) && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push("the checks leave the screen");
  }
  for (const panel of document.querySelectorAll(".sf-panel, .sf-hero, .sf-strip, .sf-checkrow")) {
    if (!vis(panel)) continue;
    const pr = panel.getBoundingClientRect();
    for (const el of panel.querySelectorAll("*")) {
      if (!vis(el) || (el.closest("svg") && el.tagName !== "svg") || el.closest(".visually-hidden, .vh")) continue;
      if (el.closest(".sf-checks") && matchMedia("(max-width:899px)").matches) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > pr.bottom + 1 || r.right > pr.right + 1 || r.left < pr.left - 1 || r.top < pr.top - 1) out.push("outside " + panel.id + ": " + el.tagName + "." + el.className + " by " + Math.round(r.bottom - pr.bottom) + "," + Math.round(r.right - pr.right));
    }
  }
  for (const el of document.querySelectorAll(".sf *")) {
    if (!vis(el) || el.closest("svg") || el.closest(".visually-hidden") || el.closest("dialog") || el.clientWidth <= 4) continue;
    const s = getComputedStyle(el);
    if ((s.overflow !== "visible" || s.textOverflow === "ellipsis") && el.scrollWidth > el.clientWidth && el.textContent.trim() !== "") out.push("text cut: " + el.textContent.trim().slice(0, 40) + " [" + el.scrollWidth + ">" + el.clientWidth + "]");
  }
  return out;
});

const obscured = (page) => page.evaluate(() => {
  const out = [];
  const lift = document.createElement("style");
  lift.textContent = ".sf, .sf * { pointer-events: auto !important; }";
  document.head.append(lift);
  for (const el of document.querySelectorAll(".sf a[href], .sf button, .sf [tabindex='0']")) {
    if (innerWidth < 900) el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    if (el.closest("dialog") || r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
    const d = Math.min(5, r.width / 4, r.height / 4);
    const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + d, r.top + d], [r.right - d, r.top + d], [r.left + d, r.bottom - d], [r.right - d, r.bottom - d]];
    for (const [x, y] of pts) {
      const top = document.elementsFromPoint(x, y)[0];
      if (top && top !== el && !el.contains(top) && !top.contains(el)) { out.push((el.id ? "#" + el.id : el.tagName.toLowerCase()) + "." + String(el.className).split(" ")[0] + " under " + top.tagName.toLowerCase() + "." + String(top.className).split(" ")[0]); break; }
    }
  }
  lift.remove();
  if (innerWidth < 900) scrollTo(0, 0);
  return out;
});

const tableCells = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel + " tbody tr:not(.sub), " + sel + " tfoot tr")].filter((tr) => tr.getClientRects().length > 0).map((tr) => ({
  cls: tr.className, cells: [...tr.children].filter((c) => getComputedStyle(c).display !== "none").map((c) => ({ t: (() => { const k = c.cloneNode(true); k.querySelectorAll(".pf, .visually-hidden").forEach((e) => e.remove()); return k.textContent.trim(); })(), s: c.dataset.s || null, x: c.dataset.x || c.title || null })),
})), selector);

const num = (t) => (t === "~0" || t === "0" || t === "" || t === DASH ? 0 : (t.startsWith(MINUS) ? -1 : 1) * Number(t.replace(MINUS, "").replace(/[,+]/g, "").replace(".", "")));

const browser = await launch();
const world = realisticWorld();
const tight = determinedWorld();
const expected = (w, url) => respondWith(w)(new URL("https://x.test" + url));

{
  for (const [w, h] of SIZES) {
    const m = await mount(browser, w, h);
    const problems = await audit(m.page);
    eq(problems, [], `${w}x${h}: the first paint is one screen, nothing clipped, nothing cut`);
    eq(m.errors, [], `${w}x${h}: no page error and no failed request`);
    {
      const list = await tickers(m.page);
      ok(named(list, 1), `${w}x${h}: every ticker stands beside its mark, whole inside its column: ${JSON.stringify(list.filter(([, room, mark]) => room < 0 || mark !== 1).slice(0, 4))}`);
      const whom = await firms(m.page);
      ok(w >= 1900 ? whom.length > 1 && whom.every(Boolean) : whom.length === 0, `${w}x${h}: and its firm's name where the column holds it whole, and nowhere else (${whom.length})`);
    }
    eq(await obscured(m.page), [], `${w}x${h}: nothing focusable is covered by the Ask dock, the shell bar or anything else (WCAG 2.4.11)`);
    const view = expected(world, "/api/flows/ledger?scope=all");
    eq(await m.page.textContent("#sfStamp"), view.period.label, `${w}x${h}: the stamp is the period label`);
    eq(await m.page.textContent("#sfScope"), view.scope.line, `${w}x${h}: and the scope line`);
    eq(await m.page.$$eval("#sfChecks .sf-chk", (a) => a.map((x) => [x.dataset.id, x.dataset.state])), view.checks.items.map((i) => [i.id, i.state]), `${w}x${h}: seven check chips with the view's states`);
    {
      const states = view.checks.items.map((i) => i.state), count = (x) => states.filter((y) => y === x).length;
      eq(await m.page.textContent("#sfCheckLine"), `${states.length} checks, ${count("pass")} pass, ${count("absent")} not run`, `${w}x${h}: the one-line summary counts the checks by their state`);
    }
    eq(await m.page.$eval("#sfCheckLine", (e) => [e.tagName, e.getAttribute("aria-expanded"), e.getAttribute("aria-controls"), document.getElementById("sfChecks").hidden]), ["BUTTON", "false", "sfChecks", true], `${w}x${h}: the summary line is the button that opens the chips, which are folded`);
    ok(await m.page.$eval("#sfPeriod [data-p=intraday]", (b) => b.getAttribute("aria-pressed") === "true"), `${w}x${h}: Intraday is pressed`);
    eq(await m.page.$$eval("#sfPeriod button", (a) => a.map((b) => b.getAttribute("aria-disabled"))), ["false", "true"], `${w}x${h}: Session is named unavailable`);
    await m.ctx.close();
  }
}

for (const [w, h, within, open] of [[1440, 820, "#sfAllBody", "#sfNamesAll"], [1024, 768, "#sfAllBody", "#sfNamesAll"], [2560, 1440, "#sfPaidList", null], [2560, 1440, "#sfNamesList", null]]) {
  const m = await mount(browser, w, h);
  if (open) { await m.page.click(open); await m.page.waitForSelector(within + " .lx-tb .lx-tr"); await m.page.waitForTimeout(250); }
  const whom = await firms(m.page, within);
  ok(whom.length > 1 && whom.every(Boolean), `${w}x${h}, ${within}: every firm's name shown stands whole (${whom.filter((x) => !x).length} of ${whom.length} cut)`);
  await m.ctx.close();
}

{
  const m = await booked(browser, 1440, 820);
  const view = expected(world, "/api/flows/ledger?scope=all");
  const rows = await tableCells(m.page, ".sf-lt");
  ok(await whole(m.page), "every sector's name stands whole inside its cell");
  ok(drawn(await bars(m.page)), "and every tilt's band, figure and mark stand whole inside its own");
  const L = view.ledger;
  eq(rows.length, 12, "the ledger shows ten entries, net before balancing and the balancing entry");
  eq(rows.map((r) => r.cells[0].t), [...L.rows.slice(0, 10).map((r) => r.short), L.net.label, L.rows[10].label], "row labels in order, net before balancing above the balancing entry");
  eq(await m.page.$$eval(".sf-lt tr.sub", (a) => a.map((r) => [r.cells[0].textContent, r.cells.length])), [[COPY.GROUP_ROWS.side.label, 7]], "the four rows whose side is unknown sit under one sub-heading that names them");
  eq(await m.page.$$eval(".sf-lt tbody tr", (a) => a.map((tr) => (tr.classList.contains("sub") ? "sub" : tr.classList.contains("in") ? "in" : ""))).then((a) => a.slice(4, 10)), ["sub", "in", "in", "in", "in", ""], "and the four rows are indented beneath it");
  const flat = [...L.rows.slice(0, 10), L.net, L.rows[10]];
  rows.forEach((row, i) => row.cells.slice(1).forEach((cell, c) => {
    const want = flat[i].cells[c];
    eq([cell.t, cell.s === "absent" ? "absent" : want.s === "blank" ? null : cell.s], want.s === "blank" ? ["", null] : want.s === "absent" ? [DASH, "absent"] : [want.t, want.s], `ledger r${i + 1} c${c + 1} is the view's text`);
  }));
  const grid = rows.slice(0, 10).concat(rows.slice(11)).map((r) => r.cells.slice(1).map((c) => num(c.t)));
  grid.forEach((r, i) => eq(r.reduce((a, b) => a + b, 0), 0, `the displayed row ${i + 1} adds to zero`));
  for (let c = 0; c < 6; c++) eq(grid.reduce((a, r) => a + r[c], 0), 0, `the displayed column ${c + 1} adds to zero`);
  const net = rows[10].cells.slice(1).map((c) => num(c.t));
  const bal = rows[11].cells.slice(1).map((c) => num(c.t));
  eq(net.map((v, i) => v + bal[i]), [0, 0, 0, 0, 0, 0], "net before balancing and the balancing entry cancel on the page");
  eq(await m.page.$$eval(".sf-lt thead th[colspan]", (a) => a.map((x) => [x.textContent, x.colSpan])), COPY.GROUPS.map((g) => [g.label, 2]), "three column groups above the six columns");
  eq(await m.page.$$eval(".sf-lt thead th[scope=col]", (a) => a.map((x) => x.textContent)), COPY.COLUMN_COPY.map((c) => c.label + c.sub), "the six column heads");
  eq(await m.page.textContent("#sfCap"), L.caption, "the caption states the unit");
  const sect = await tableCells(m.page, ".sf-st");
  eq(sect.length, 14, "thirteen sectors and the total");
  const sideWidth = (page) => page.$eval("#sfSide", (e) => e.clientWidth);
  ok(await sideWidth(m.page) >= 560, "the Sectors panel at 1440x820 is 560 px or wider");
  eq(sect.map((r) => r.cells[0].t), [...view.sectors.rows.map((r) => r.label), "Total"], "sector rows in order, in the full names a panel of 560 px can hold, then the total");
  {
    const t = await booked(browser, 1024, 768);
    ok(await sideWidth(t.page) < 560, "at 1024x768 it is narrower");
    eq((await tableCells(t.page, ".sf-st")).map((r) => r.cells[0].t), [...view.sectors.rows.map((r) => r.short), "Total"], "and the same rows stand in their short names");
    ok(await whole(t.page), "each whole inside its cell");
    ok(drawn(await bars(t.page)), "and so do every tilt's band, figure and mark");
    await t.ctx.close();
  }
  const taker = sect.slice(0, 13).map((r) => num(r.cells[1].t));
  const total = num(sect[13].cells[1].t);
  eq(taker.reduce((a, b) => a + b, 0), total, "the displayed taker net adds to its displayed total");
  ok((await m.page.textContent("#sfSideCap")).startsWith("Plus (+): takers bought. The Ledger shows it as minus"), "the Sectors caption says plus means takers bought and that the Ledger shows it as minus");
  eq(await m.page.$eval("#sfSideCap", (e) => e.scrollWidth <= e.clientWidth + 1 || e.classList.contains("vh")), true, "and the caption is never clipped");
  eq(await m.page.$eval(".sf-lt thead tr.gr > td:first-child", (e) => e.getAttribute("aria-hidden")), "true", "the top-left header cell of the grid is hidden from a screen reader");
  eq(await m.page.$eval(".sf-lt thead td.corner", (e) => [e.getAttribute("role"), e.textContent]), ["columnheader", "Entry"], "the corner cell is a column header named Entry");
  eq(await m.page.$$eval(".sf-lt thead td:not([aria-hidden]):not([role=columnheader])", (a) => a.length), 0, "no header cell of the grid is left without a name");
  eq(await m.page.$eval(".sf-st", (e) => e.getAttribute("aria-labelledby")), "sfSideT", "the Sectors table is named by its panel heading");
  eq(await m.page.textContent("#sfSideT"), "Sectors", "which reads Sectors");
  const drills = await m.page.$$eval(".sf-drill", (a) => a.map((b) => [b.getAttribute("aria-label"), b.textContent]));
  ok(drills.length >= 10 && drills.every(([l, t]) => l.includes(t)), "every drill button's accessible name contains its visible text");
  const spoken = await m.page.$$eval(".sf-lt tbody tr:not(.sub)", (a) => { const tr = a[a.length - 1]; return { th: [tr.querySelector("th").getAttribute("aria-label"), tr.querySelector("th").textContent], cells: [...tr.querySelectorAll("td[aria-label]")].map((c) => [c.getAttribute("aria-label"), c.dataset.x, c.dataset.m]), others: a.slice(0, -1).filter((r) => r.querySelector("th").hasAttribute("aria-label")).length }; });
  eq(spoken.th, ["Balancing entry, defined, not observed", "Balancing entry, defined"], "the balancing row's spoken name says it is not observed, and its visible name is unchanged");
  ok(spoken.cells.length === 6 && spoken.cells.every(([l, x]) => l.startsWith("Balancing entry, defined, not observed, ") && l.endsWith(x)), "and so does each of its cells, ending in the exact figure");
  ok(spoken.cells.every(([, , dm]) => dm.startsWith("Balancing entry, defined · ")), "while the figure line under the grid still reads the visible name");
  eq(spoken.others, 0, "no other row header carries a spoken name of its own");
  await m.ctx.close();
}

{
  const m = await booked(browser, 1440, 820, { world: tight });
  const view = expected(tight, "/api/flows/ledger?scope=all");
  const rows = await m.page.$$eval(".sf-st tbody tr", (a) => a.map((tr) => { const td = tr.querySelector("td.tl"); return td ? { key: tr.dataset.k, v: td.dataset.v || null, fill: td.querySelector(".sf-fo") ? td.querySelector(".sf-fo").getAttribute("class") : null, glyph: (td.querySelector(".vd i") || {}).textContent || null, tv: (td.querySelector(".tv") || {}).textContent || null, x: td.title } : null; }));
  const by = new Map(view.sectors.rows.map((r) => [r.key, r]));
  let over = 0, under = 0, within = 0;
  for (const r of rows) {
    if (!r || !by.get(r.key) || by.get(r.key).tilt.s === "absent") continue;
    const want = by.get(r.key).tilt;
    eq(r.v, want.verdict, `${r.key}: the cell carries its verdict`);
    eq(r.glyph, want.glyph, `${r.key}: and its glyph, so colour is never the only cue`);
    eq(r.tv, want.t, `${r.key}: and its figure`);
    eq(r.fill !== null, want.verdict === "above" || want.verdict === "below", `${r.key}: a fill is drawn only where the verdict is proven`);
    if (want.verdict === "above") { over++; ok(/\bup\b/.test(r.fill), `${r.key}: over takes the up token`); }
    if (want.verdict === "below") { under++; ok(/\bdn\b/.test(r.fill), `${r.key}: under takes the down token`); }
    if (want.verdict === "undetermined") within++;
  }
  ok(over >= 3 && under >= 3, `the determined world proves ${over} over and ${under} under`);
  ok(await m.page.$eval("#sfSide", (e) => e.clientWidth) < 720, "the Sectors panel is in the narrow state, under 720 px");
  const words = await m.page.$$eval(".sf-st tbody tr", (a) => a.map((tr) => { const td = tr.querySelector("td.tl"); const em = td && td.querySelector(".vd em"); return em ? { key: tr.dataset.k, text: td.innerText, display: getComputedStyle(em).display, w: em.getBoundingClientRect().width } : null; }).filter(Boolean));
  const WORD = { above: "Above share", below: "Below share", undetermined: "Within band", at: "At share" };
  const wanted = view.sectors.rows.filter((r) => r.tilt.s !== "absent" && WORD[r.tilt.verdict]);
  ok(words.length === wanted.length && words.length >= 8, `${words.length} sector rows carry a verdict word`);
  for (const w of words) {
    const want = by.get(w.key).tilt;
    ok(w.display !== "none" && w.text.includes(WORD[want.verdict]) && w.w <= 1, `${w.key}: the verdict word ${WORD[want.verdict]} is in the cell's text for a screen reader and takes no room`);
  }
  const geom = await m.page.evaluate(() => [...document.querySelectorAll(".sf-st tbody tr")].map((tr) => { const svg = tr.querySelector("svg.sf-bar"); if (!svg) return null; const f = svg.querySelector(".sf-fo"); const b = svg.querySelector(".sf-bd"); const t = svg.querySelector(".sf-tk"); return { key: tr.dataset.k, fill: f ? [Number(f.getAttribute("x")), Number(f.getAttribute("width"))] : null, band: [Number(b.getAttribute("x")), Number(b.getAttribute("width"))], tick: Number(t.getAttribute("x1")) }; }));
  const S = view.sectors.tiltScale.cents;
  const tl = new Map(view.tilt.rows.map((r) => [r.key, r]));
  for (const g of geom) {
    if (!g) continue;
    const r = tl.get(g.key);
    const u = (v) => Math.max(-100, Math.min(100, (100 * v) / S));
    const close = (a, b) => Math.abs(a - b) < 0.01;
    ok(close(g.tick, u(r.r)), `${g.key}: the tick is at R on the shared scale`);
    ok(close(g.band[0], u(r.r - r.w)) && close(g.band[0] + g.band[1], u(r.r + r.w)), `${g.key}: the outlined band runs from R minus W to R plus W`);
    if (r.verdict === "above") ok(close(g.fill[0], 0) && close(g.fill[1], u(r.r - r.w)), `${g.key}: the proven fill runs from the axis to R minus W`);
    if (r.verdict === "below") ok(close(g.fill[0], u(r.r + r.w)) && close(g.fill[0] + g.fill[1], 0), `${g.key}: and from R plus W to the axis`);
  }
  ok(geom.filter(Boolean).length >= 8, "bars were measured for the weighted sectors");
  const head = await m.page.textContent(".sf-st .h-tilt");
  ok(head.includes(view.sectors.tiltScale.text) && head.includes(view.sectors.tiltScale.unit), "the tilt head prints the one shared scale and its unit");
  const colours = await m.page.evaluate(() => { const probe = (cls) => { const el = document.querySelector(".sf-fo." + cls); return el ? getComputedStyle(el).fill : null; }; const css = getComputedStyle(document.documentElement); return { up: probe("up"), dn: probe("dn"), tokUp: css.getPropertyValue("--up-mark").trim(), tokDn: css.getPropertyValue("--down-mark").trim() }; });
  ok(colours.up && colours.dn && colours.up !== colours.dn, "over and under are drawn in two different colours");
  eq(await audit(m.page), [], "the determined world is also one clean screen");
  await m.ctx.close();
  const wide = await booked(browser, 1920, 1080, { world: tight });
  ok(await wide.page.$eval("#sfSide", (e) => e.clientWidth) >= 720, "the Sectors panel at 1920x1080 is in the wide state");
  const shown = await wide.page.$$eval(".sf-st td.tl .vd em", (a) => a.map((e) => [getComputedStyle(e).display, e.getBoundingClientRect().width]));
  ok(shown.length >= 8 && shown.every(([d, w]) => d !== "none" && w > 1), "where there is room the verdict word is drawn in full");
  await wide.ctx.close();
}

{
  const m = await booked(browser, 1440, 820);
  const v = expected(world, "/api/flows/ledger?scope=all");
  const tt = await m.page.$eval(".sf-st tr.tot td.c-tilt", (e) => ({ title: e.title, text: e.textContent.trim() }));
  eq(tt.title, v.sectors.totals.tilt.x + " · tilts sum to zero", "the sector table's total tilt cell says what it is on hover");
  eq(tt.text, "0", "and still prints 0");
  ok((await m.page.textContent("#sfFoot")).includes("tilts sum to 0") && !/\bbars\b/.test(await m.page.textContent("#sfFoot")), "the foot names the tilts, not bars");
  await m.ctx.close();
}

{
  const m = await booked(browser, 1440, 820);
  await m.page.click('#sfPeriod [data-p="session"]', { force: true });
  const ledgerReads = () => m.asked.filter((u) => u.startsWith("/api/flows/ledger")).length;
  const before = ledgerReads();
  await m.page.waitForTimeout(100);
  eq(ledgerReads(), before, "a period that is not available makes no request");
  ok((await m.page.textContent("#sfNote")).includes("Session of"), "and its reason is shown beside the control");
  await m.page.click("#sfPeriod [data-p=intraday]");
  await m.page.waitForSelector("#sf[data-busy='false']");
  ok(m.asked.some((u) => u.includes("period=intraday")), "an available period is requested");
  await m.page.click('.sf-drill[data-scope="sector:Energy"]');
  await m.page.waitForFunction(() => document.getElementById("sfSideT").textContent === "Names");
  const v = expected(world, "/api/flows/ledger?scope=sector%3AEnergy&period=intraday");
  eq(await m.page.textContent("#sfScope"), v.scope.line, "drilling into a sector shows that sector's scope line");
  eq(await m.page.$$eval("#sfCrumbs > *", (a) => a.map((x) => x.textContent)), ["All sectors", "›", "Energy"], "and a breadcrumb back");
  ok((await m.page.evaluate(() => location.hash)).includes("scope=sector%3AEnergy"), "the address holds the scope");
  eq(await m.page.$$eval("#sfChecks .sf-chk", (a) => a.map((x) => x.dataset.state)), v.checks.items.map((i) => i.state), "the checks are the sector's own");
  eq(await m.page.$$eval("#sfChecks .sf-chk", (a) => a.map((x) => [x.dataset.id, x.title, x.querySelector("span").textContent])), v.checks.items.map((i) => [i.id, i.hover, i.text.replace(/^— · /, "")]), "every check carries its definition as its title and its own finding, or the reason it has none, as its words");
  ok(v.checks.items.some((i) => i.state === "absent" && i.id === "sectors" && i.text === "Not checked: sectors are only summed in the all-sectors view."), "a sector view names the all-sectors view as the only place sectors are summed");
  ok(v.checks.items.some((i) => i.state !== "absent"), "beside checks that ran");
  eq(await m.page.$eval(".sf-nt tr.tot td.c-tilt", (e) => e.title), v.names.total.tilt.x + " · tilts sum to zero", "the names table's total tilt says what it is");
  eq(await audit(m.page), [], "the sector view is one clean screen");
  ok(!(await m.page.textContent("#sfSideCap")).includes("Plus (+)"), "a names table carries no sign key: its tilts are not ask minus bid");
  eq(await m.page.$eval(".sf-nt", (e) => [e.getAttribute("aria-labelledby"), document.getElementById("sfSideT").textContent]), ["sfSideT", "Names"], "the names table is named by its panel heading");
  const names = await tableCells(m.page, ".sf-nt");
  eq(names.map((r) => r.cells[0].t), [...v.names.rows.map((r) => r.label), "Total"], "the names table lists the sector's names then its total");
  const nameTilts = v.names.rows.filter((r) => r.tilt.s !== "absent");
  ok(nameTilts.some((r) => r.tilt.tiltC > 0 && r.tilt.t !== "~0") && nameTilts.some((r) => r.tilt.tiltC < 0), "the sector has names tilted above and below their share");
  eq(await m.page.$$eval(".sf-nt tbody td.tl .tv", (a) => a.map((x) => x.textContent)), nameTilts.map((r) => r.tilt.t), "the names table prints each tilt as the view gives it");
  eq(await m.page.$$eval(".sf-nt tbody td.tl .tv", (a) => a.filter((x) => /^\d/.test(x.textContent)).length), 0, "and no positive tilt in it lacks its plus");
  eq(await m.page.$$eval(".sf-nt thead .h-premium small", (a) => a.map((x) => x.textContent)), [v.names.unit.scaleName], "the Premium header carries its own unit line");
  const first = v.names.rows.find((r) => r.ticker && r.windows);
  await m.page.click(`.sf-drill[data-scope="name:${first.ticker}"]`);
  await m.page.waitForFunction(() => document.getElementById("sfSideT").textContent === "Windows");
  const nv = expected(world, "/api/flows/ledger?scope=name%3A" + first.ticker + "&period=intraday");
  const goneOf = (view) => view.ledger.rows.concat(view.ledger.net).flatMap((r) => r.cells).find((c) => c.s === "absent");
  const lineNow = () => m.page.textContent("#sfCellLine");
  const nameGone = goneOf(nv);
  ok(nameGone !== undefined, "a name's matrix has outside columns the tide cannot fill");
  ok((await lineNow()).startsWith("Outside held: " + nameGone.r), "and the resting line under it says why they are a dash");
  eq((await tableCells(m.page, ".sf-wt")).map((r) => r.cells[0].t), nv.windows.rows.map((r) => r.label), "a name's windows are listed by time in TRT");
  eq(await m.page.$eval(".sf-wt", (e) => [e.getAttribute("aria-labelledby"), document.getElementById("sfSideT").textContent]), ["sfSideT", "Windows"], "the windows table is named by its panel heading");
  ok(nv.windows.rows.every((r) => /^\d\d:\d\d TRT–\d\d:\d\d TRT/.test(r.label) || /^Other \d+ windows$/.test(r.label)), "every time is written in TRT");
  eq(await audit(m.page), [], "and the name view is one clean screen");
  await m.page.click('#sfCrumbs button[data-scope="all"]');
  await m.page.waitForFunction(() => document.getElementById("sfSideT").textContent === "Sectors");
  eq(await m.page.evaluate(() => location.hash), "#period=intraday", "back at all sectors the address holds only the period that was chosen");
  const allGone = goneOf(expected(world, "/api/flows/ledger?scope=all"));
  ok((await lineNow()).startsWith("Outside held: ") === (allGone !== undefined), "the resting line names the outside reason exactly when a cell is a dash");
  await m.page.click('#sfView [data-w="flow"]');
  await m.page.waitForSelector(".sf-fl");
  const fv = expected(world, "/api/flows/ledger?scope=all");
  eq(await m.page.$$eval(".fl-lane[data-id]", (a) => a.map((x) => x.dataset.id)), ["callsAsk", "putsAsk", "callsBid", "putsBid", "noside", "outside"], "the flow view draws the four held-window arrows, the no-side flow and the outside flow");
  eq(await m.page.textContent(".fl-net"), fv.flow.net.line, "and says who paid net");
  const widths = await m.page.$$eval(".fl-ar", (a) => a.map((x) => Number(x.dataset.w)));
  const cents = [...fv.flow.arrows.map((a) => a.cents), fv.flow.noside.cents, Math.abs(fv.flow.outside.cents)];
  const top = Math.max(...cents);
  widths.forEach((w, i) => ok(Math.abs(w - (cents[i] === 0 ? 0 : Math.max(T.ARROW_MIN, (T.ARROW_MAX * cents[i]) / top))) < 0.01, `arrow ${i + 1} is drawn on one linear scale`));
  eq(await audit(m.page), [], "the flow view is one clean screen");
  eq((await m.page.evaluate(() => location.hash)), "#period=intraday&w=flow", "and the address remembers the flow view");
  await m.ctx.close();
  for (const [w, h] of [...SIZES, [360, 740], [320, 568]]) {
    const f = await booked(browser, w, h, { hash: "#w=flow" });
    eq(await audit(f.page), [], `${w}x${h}: the flow view is one clean screen, every figure in full`);
    const labels = await f.page.$$eval(".fl-lab", (a) => a.map((e) => [e.textContent, e.scrollWidth <= e.clientWidth + 1]));
    ok(labels.length === 6 && labels.every(([t, whole]) => whole && /\$\d/.test(t)), `${w}x${h}: all six lane labels show their figure`);
    await f.ctx.close();
  }
  const flow = await booked(browser, 1440, 820, { hash: "#w=flow" });
  await flow.page.waitForSelector(".sf-fl");
  ok(!(await flow.page.textContent("#sfSideCap")).includes("Plus (+)"), "the flow view carries no sign key either: its arrows are not a column");
  await flow.ctx.close();
  const re = await booked(browser, 1440, 820, { hash: "#scope=sector%3AEnergy&period=intraday&w=flow" });
  eq(await re.page.textContent("#sfSideT"), "Names", "a reload opens on the sector named in the address");
  ok(await re.page.$(".sf-fl") !== null, "in the flow view the address names");
  await re.ctx.close();
}

for (const [w, h, tab] of [[320, 568, null], [360, 740, null], [320, 568, "ledger"], [360, 740, "ledger"], [640, 360, "ledger"], [1000, 540, null]]) {
  const m = await mount(browser, w, h);
  if (tab) { await m.page.click(`#sfTabs [data-v="${tab}"]`); await m.page.waitForTimeout(250); }
  const label = `${w}x${h}${tab ? ", the books" : ""}`;
  const r = await m.page.evaluate(() => { const main = document.querySelector(".flows-main"); return { page: document.scrollingElement.scrollWidth - innerWidth, scrolls: main.scrollHeight > main.clientHeight + 1 || document.scrollingElement.scrollHeight > innerHeight + 1, stage: document.getElementById("sfStage").getBoundingClientRect().height, valve: [document.getElementById("sfMatrix").getAttribute("tabindex"), document.getElementById("sfMatrix").getAttribute("role")] }; });
  ok(r.page <= 0, `${label}: nothing scrolls sideways`);
  if (tab || w >= 900) ok(r.stage >= 260, `${label}: the panels keep a height a reader can use (${r.stage})`);
  ok(r.scrolls, `${label}: a window too short for the page scrolls the page's own area, it does not cut the page off`);
  eq(await m.page.evaluate(() => { const out = []; for (const el of document.querySelectorAll(".sf button, .sf [tabindex='0']")) { if (!el.getClientRects().length || el.closest("dialog")) continue; el.scrollIntoView({ block: "nearest" }); const b = el.getBoundingClientRect(); if (b.bottom > innerHeight + 1 || b.top < -1 || b.right > innerWidth + 1 || b.left < -1) out.push(el.id || el.className); } return out; }), [], `${label}: and every control can be scrolled into view`);
  eq((await audit(m.page)).filter((p) => !/^page scrolls vertically|^a container scrolls|^rows clipped in sfMatrix|^outside sfLedger/.test(p)), [], `${label}: with no text cut and nothing outside its panel`);
  if (!tab && w < 900) {
    const names = await m.page.$$eval("#sfNamesList .lx-tb .lx-tr", (a) => a.map((r) => [...r.children].map((c) => [c.dataset.k, Math.round(c.getBoundingClientRect().right)])));
    ok(names.length > 1 && names.every((r) => r.map(([k]) => k).join("") === "tpbn" && r.every(([, x]) => x <= w - 29)), `${label}: every name keeps its premium, its beam and its taker net inside the pane: ${JSON.stringify(names[0])}`);
    const list = await tickers(m.page);
    ok(named(list, w >= 360 ? 1 : 0), `${label}: with its ticker whole, beside its mark where both have room: ${JSON.stringify(list.slice(0, 4))}`);
    ok(lit(await beams(m.page), w >= 360 ? 46 : 32), `${label}: and every beam runs over its whole cell`);
    ok(await m.page.$$eval("#sfNamesList .lx-th .lx-tc", (a) => { const at = a.map((c) => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect(); }).filter((b) => b.width > 0); return at.length === 4 && at.every((b, i) => i === 0 || b.left >= at[i - 1].right + 4); }), `${label}: and no head runs into the next`);
  }
  if (tab && w < 900) {
    const list = await bars(m.page);
    ok(drawn(list), `${label}: every sector's band, figure and mark stand whole inside their cell: ${JSON.stringify(list.slice(0, 3))}`);
    ok(await joined(m.page), `${label}: and the scale's sign stands on the line of its figure`);
  }
  if (tab && w < 900) {
    const t = await booked(browser, w, h, { hash: "#scope=name%3ASYE500" });
    const rows = await lines(t.page);
    ok(rows.length >= 8 && Math.max(...rows) <= 2, `${label}: a window's times and its contract take two lines at most: ${rows.join(" ")}`);
    eq(await filled(t.page), [], `${label}: and four digits fit on either side`);
    await t.ctx.close();
  }
  if (tab || w >= 900) {
    const mat = await m.page.evaluate(() => { const e = document.getElementById("sfMatrix"); return { over: e.scrollHeight > e.clientHeight + 1, tab: e.getAttribute("tabindex"), role: e.getAttribute("role") }; });
    ok(!mat.over || (mat.tab === "0" && mat.role === "region"), `${label}: a ledger slot that has to scroll can be reached and scrolled by keyboard`);
    if (mat.over) {
      await m.page.focus("#sfMatrix");
      await m.page.keyboard.press("PageDown");
      await m.page.waitForTimeout(150);
      ok(await m.page.evaluate(() => document.getElementById("sfMatrix").scrollTop > 0), `${label}: PageDown scrolls it`);
    }
  }
  await m.ctx.close();
}

{
  const m = await booked(browser, 1440, 820);
  const first = await m.page.$eval(".sf-lt td[tabindex='0']", (el) => el.getAttribute("aria-label"));
  ok(/Calls, ask side, Takers held:/.test(first), "the first non-blank cell is the one tab stop of the matrix: " + first);
  const balRow = await m.page.$eval(".sf-lt tbody tr:not(.sub):last-child td.c:not(.b)", (el) => el.dataset.m);
  eq(balRow.startsWith("Balancing entry, defined · "), true, "the figure line of the balancing row reads its visible name");
  await m.page.focus(".sf-lt td[tabindex='0']");
  eq(await m.page.textContent("#sfCellLine"), (await m.page.$eval(".sf-lt td[tabindex='0']", (el) => el.getAttribute("aria-label"))).replace(/^(.*), (Takers|Providers) (held|outside|no side): (.*)$/, (all, r, c, s, x) => `${r} · ${c} ${s}: ${x}`), "focusing a cell prints its exact figure under the matrix");
  await m.page.keyboard.press("ArrowRight");
  ok(/Providers held/.test(await m.page.textContent("#sfCellLine")), "an arrow key moves to the next cell");
  await m.page.keyboard.press("ArrowDown");
  ok(/Calls, bid side/.test(await m.page.textContent("#sfCellLine")), "and down to the next row");
  for (let i = 0; i < 4; i++) await m.page.keyboard.press("ArrowDown");
  ok(/Net before balancing|Balancing entry/.test(await m.page.textContent("#sfCellLine")), "down the column ends on the balancing entry and stops there");
  const x = await m.page.$eval(".sf-lt td.c[data-s='ok']", (el) => el.dataset.x);
  ok(/^[−$0-9,.]+$/.test(x) && x.includes("$"), "the exact figure is dollars and cents: " + x);
  await m.page.hover(".sf-lt tbody tr:nth-child(6) td.c:not(.b)");
  ok((await m.page.textContent("#sfCellLine")).includes("Side unknown"), "hovering a cell prints it too");
  await m.page.mouse.move(5, 5);
  await m.page.focus("#sfInfoBtn");
  await m.page.keyboard.press("Enter");
  ok(await m.page.$eval("#sfInfoDlg", (d) => d.open), "the info button opens the dialog");
  await m.page.keyboard.press("Escape");
  ok(!(await m.page.$eval("#sfInfoDlg", (d) => d.open)), "Escape closes it");
  await m.page.click("#sfCheckLine");
  eq(await m.page.$eval("#sfCheckLine", (e) => [e.getAttribute("aria-expanded"), document.getElementById("sfChecks").hidden]), ["true", false], "the summary opens the seven checks");
  eq(await m.page.$eval('#sfChecks [data-id="rows"] span', (e) => e.textContent), expected(world, "/api/flows/ledger").checks.items[0].text.replace(/^— · /, ""), "and each says what it compared");
  await m.page.keyboard.press("Escape");
  eq(await m.page.evaluate(() => [document.getElementById("sfChecks").hidden, document.activeElement.id]), [true, "sfCheckLine"], "Escape folds them and the summary keeps the focus");
  ok(/pass/.test(await m.page.textContent("#sfCheckLine")), "whose words are the summary");
  const stock = await m.page.$eval('#sfChecks [data-id="stock"]', (b) => [b.dataset.state, getComputedStyle(b).color]);
  eq(stock[0], "absent", "the stock identity is not claimed as a pass");
  await m.page.addScriptTag({ content: AXE });
  const n = await m.page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "rule", values: ["color-contrast", "button-name", "aria-valid-attr-value", "aria-required-children", "aria-required-parent", "th-has-data-cells", "empty-table-header", "td-headers-attr", "scope-attr-valid", "aria-allowed-attr", "label", "tabindex", "svg-img-alt"] }, resultTypes: ["violations"] })).violations.map((v) => v.id + ":" + v.nodes.length));
  eq(n, [], "axe finds no contrast, name, table or aria violation at 1440x820");
  await m.ctx.close();
}

{
  const m = await mount(browser, 390, 844);
  const panels = () => m.page.$$eval(".sf-panel", (a) => a.filter((p) => getComputedStyle(p).display !== "none").map((p) => p.id));
  const heroShown = () => m.page.$eval("#sfHero", (e) => e.getClientRects().length > 0);
  eq(await m.page.$$eval("#sfTabs button", (a) => a.map((b) => [b.dataset.v, b.getAttribute("aria-selected")])), [["balance", "true"], ["ledger", "false"]], "two views, who paid first");
  eq([await heroShown(), await panels()], [true, ["sfPaid", "sfNames"]], "the first view is the hero, the sectors and the names");
  eq(await audit(m.page), [], "with nothing cut and nothing outside its panel");
  ok(lit(await beams(m.page)), "every row draws its beam over its whole width: " + JSON.stringify(await beams(m.page)).slice(0, 200));
  eq(await m.page.textContent("#sfLeanV"), expected(world, "/api/flows/ledger").hero.lean.bar, "and it opens on the share of premium takers bought");
  await m.page.click('#sfTabs [data-v="ledger"]');
  eq([await heroShown(), await panels()], [false, ["sfLedger", "sfSide", "sfRead"]], "the books are the ledger, the sectors and the reading, without the hero");
  eq(await m.page.$$eval("#sfGroups button", (a) => a.map((b) => [b.textContent, b.getAttribute("aria-pressed")])), [["Held", "true"], ["Side unknown", "false"], ["Outside", "false"]], "three column groups, Held pressed");
  const held = await tableCells(m.page, ".sf-lt");
  eq(held.map((r) => r.cells.length), Array(held.length).fill(3), "two columns and a label in the held group");
  eq(held.map((r) => r.cells[0].t), ["Calls, ask side", "Calls, bid side", "Puts, ask side", "Puts, bid side", "Net before balancing", "Balancing entry, defined"], "the held group shows its four entries, net and balancing");
  eq(await audit(m.page), [], "the held group cuts nothing");
  await m.page.click('#sfGroups [data-g="noside"]');
  eq((await tableCells(m.page, ".sf-lt")).map((r) => r.cells[0].t), COPY.ROW_COPY.slice(4, 8).map((r) => r.short).concat(["Net before balancing", "Balancing entry, defined"]), "the side-unknown group shows its four reasons, net and balancing");
  eq(await audit(m.page), [], "and cuts nothing");
  await m.page.click('#sfGroups [data-g="outside"]');
  eq((await tableCells(m.page, ".sf-lt")).length, 4, "the outside group shows two entries, net and balancing");
  eq(await audit(m.page), [], "and neither does it");
  eq(await m.page.$$eval(".sf-st tbody tr", (a) => a.filter((r) => r.getClientRects().length > 0).length), 13, "all thirteen sectors stand on the page, which scrolls");
  eq(await m.page.$eval("#sfAll", (b) => b.hidden), true, "so no button offers the rest");
  await m.page.click("#sfCheckLine");
  eq(await m.page.$eval("#sfChecks", (e) => e.getClientRects().length > 0), true, "the summary opens the checks");
  eq(await audit(m.page), [], "inside the screen");
  await m.ctx.close();
  const t = await mount(browser, 390, 844, { context: { hasTouch: true, isMobile: true } });
  const small = await t.page.evaluate(() => [...document.querySelectorAll(".sf-seg button, .sf-tabs button, #sfInfoBtn, .sf-crumbs button")].filter((el) => el.getBoundingClientRect().width > 0).map((el) => [el.textContent.trim().slice(0, 12), Math.round(el.getBoundingClientRect().height)]).filter(([, h]) => h < 44));
  eq(small, [], "on a coarse pointer every control is at least 44 px tall");
  await t.page.click('#sfTabs [data-v="ledger"]');
  const rowsH = await t.page.$$eval(".sf-st tbody tr", (a) => a.filter((r) => r.getClientRects().length > 0).map((r) => r.getBoundingClientRect().height));
  ok(Math.min(...rowsH) >= 24, "and every sector row, the target of a drill, is at least 24 px: " + Math.round(Math.min(...rowsH)));
  eq(await audit(t.page), [], "the touch layout is one clean screen");
  await t.ctx.close();
}

{
  const none = await mount(browser, 1440, 820, { hash: "#period=five" });
  eq(await none.page.getAttribute("#sf", "data-state"), "unavailable", "five sessions is unavailable");
  ok((await none.page.textContent("#sfNote")).includes("not archived"), "and says why: " + await none.page.textContent("#sfNote"));
  eq(await none.page.$$eval("#sfStrip .sf-sc", (a) => a.slice(0, 3).map((c) => [c.dataset.k, c.dataset.s])), [["windows", "withheld"], ["held", "withheld"], ["tide", "withheld"]], "a period the page does not keep is not a failed read: the strip withholds, it does not alarm");
  eq(await none.page.$eval('#sfStrip [data-k="windows"] .sc-t', (e) => e.textContent), "not available", "and the Windows chip says not available");
  eq(await none.page.$$eval("#sfStrip .sf-sc", (a) => a.filter((c) => c.dataset.s === "unavailable" && c.dataset.k !== "poll").length), 0, "so no chip but the last poll is in the failed state");
  eq(await none.page.$eval("#sfStage", (e) => getComputedStyle(e).display), "none", "with no figures drawn");
  eq(await audit(none.page), [], "the empty state is one clean screen");
  await none.ctx.close();

  const unkept = await mount(browser, 1440, 820, { hash: "#period=session" });
  eq(await unkept.page.getAttribute("#sf", "data-state"), "unavailable", "a session that is not kept is unavailable too");
  eq(await unkept.page.$eval('#sfStrip [data-k="windows"]', (e) => [e.dataset.s, e.querySelector(".sc-t").textContent]), ["withheld", "not available"], "and its Windows chip is withheld, not red");
  await unkept.ctx.close();

  const quiet = await mount(browser, 1440, 820, { world: { ...world, rows: [] } });
  eq(await quiet.page.getAttribute("#sf", "data-state"), "quiet", "a record with no windows is quiet");
  ok((await quiet.page.textContent("#sfNote")).includes("no windows"), "and says so: " + await quiet.page.textContent("#sfNote"));
  await quiet.ctx.close();

  let fail = 500;
  const flaky = await mount(browser, 1440, 820, { respond: (url) => { if (fail) throw new Error("down"); return respondWith(world)(url); }, fail: 500 });
  eq(await flaky.page.getAttribute("#sf", "data-state"), "error", "a refused read is an error state");
  ok((await flaky.page.textContent("#sfNote")).includes("No figures are shown rather than old ones"), "that shows no old figures");
  eq(await flaky.page.$("#sfRetry") !== null, true, "and offers Retry");
  eq(await flaky.page.$eval("#sfCheckLine", (e) => [e.textContent, e.getAttribute("role")]), ["", null], "and leaves no empty button behind");
  eq(await flaky.page.$$eval("#sf [data-s=pending], #sf table, #sf .hr-v, #sf .hc-v b", (a) => a.filter((e) => e.getClientRects().length > 0).length), 0, "and no waiting cell, table or figure is left on the screen: nothing stays pending behind a failed read");
  eq(await audit(flaky.page), [], "and the failed screen is one clean screen");
  const strip = await flaky.page.$$eval("#sfStrip .sf-sc", (a) => a.map((c) => [c.dataset.k, c.dataset.s]));
  eq(strip.slice(0, 3), [["windows", "unavailable"], ["held", "withheld"], ["tide", "withheld"]], "the strip says the windows are unreadable and the held set and tide are withheld");
  eq(await flaky.page.$eval('#sfStrip [data-k="windows"] .sc-t', (e) => e.textContent), "not readable", "and a refused read still says not readable");
  await flaky.ctx.close();

  const gone = await booked(browser, 1440, 820, { input: { breadth: null } });
  const absent = await gone.page.$$eval(".sf-lt td.a", (a) => a.map((x) => [x.textContent.trim(), x.dataset.x]));
  ok(absent.length >= 6 && absent.every(([t, x]) => t === DASH && x && x.length > 5), `without a sector tide the outside cells are a dash with a reason, never zero (${absent.length})`);
  eq(await gone.page.$$eval(".sf-lt tbody tr:not(.sub)", (a) => a.length), 12, "and the rows stay");
  ok((await gone.page.$$eval(".sf-st tbody td.n.a", (a) => a.length)) >= 13, "the sector table marks the outside column absent for every sector");
  const cut = await gone.page.$eval(".sf-lt thead tr:last-child th:nth-child(6)", (e) => e.className);
  ok(/off/.test(cut), "and the unmeasured columns are dimmed in the head");
  eq(await audit(gone.page), [], "and is one clean screen");
  await gone.ctx.close();

  const V = await loadVariant({ file: "shared/flows-sfc.js", transforms: [["balancing[c] = s === 0n ? 0 : safe(-s);", "balancing[c] = s === 0n ? 0 : safe(-s) + 1;"]] }, "page-closure");
  const input = inputFor(world);
  const closed = await mount(browser, 1440, 820, { respond: (url) => V.view.ledgerView({ ...input, scope: V.view.parseScope(url.searchParams.get("scope")) || { kind: "all", key: "all" }, period: url.searchParams.get("period") || null }) });
  eq(await closed.page.getAttribute("#sf", "data-state"), "failed", "a ledger that does not close is a failed page");
  ok(/logged as [0-9a-f]{8}/.test(await closed.page.textContent("#sfNote")), "with the logged hash in words");
  eq(await closed.page.$$eval("#sf table, #sf .hr-v, #sf .hc-v b, #sf .hr-fv, #sf .sf-bar", (a) => a.filter((e) => e.getClientRects().length > 0).length), 0, "and no table, bar or hero figure is on screen, so no figure at all");
  await closed.ctx.close();
}

{
  const m = await booked(browser, 1440, 820);
  await m.page.route("**/api/flows/ledger*", async (route) => {
    const u = new URL(route.request().url());
    const body = respondWith(world)(u);
    if (u.searchParams.get("scope") === "sector:Energy") await new Promise((r) => setTimeout(r, 600));
    route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await m.page.click('.sf-drill[data-scope="sector:Energy"]');
  await m.page.click('.sf-drill[data-scope="sector:Technology"]', { timeout: 500 }).catch(() => {});
  await m.page.evaluate(() => { location.hash = "#scope=sector%3ATechnology"; });
  await m.page.waitForTimeout(1200);
  eq(await m.page.textContent("#sfScope"), expected(world, "/api/flows/ledger?scope=sector%3ATechnology").scope.line, "when two reads overlap, the slower, older one never overwrites the newer");
  await m.ctx.close();
}

{
  const m = await booked(browser, 1440, 820, { context: { forcedColors: "active", reducedMotion: "reduce" } });
  eq(await audit(m.page), [], "forced colours: one clean screen");
  const bars = await m.page.$$eval(".sf-bar .sf-bd", (a) => a.length);
  ok(bars >= 8, "and the bands are drawn");
  await m.ctx.close();
}

const BUMPED = { ...world, rows: world.rows.map((r, i) => (i % 9 === 0 && r.prem ? { ...r, prem: r.prem + 4000, raw: { ...r.raw, prem: String(r.prem + 4000) } } : r)) };
let flipped = false;

const BARE = { ...world, rows: world.rows.map((r) => ({ ...r, askPrem: null, bidPrem: null, raw: { ...r.raw, askPrem: null, bidPrem: null } })) };

const heroCents = (view) => {
  const [callsAsk, putsAsk, callsBid, putsBid] = view.flow.arrows.map((a) => a.cents);
  const A = callsAsk + putsAsk, B = callsBid + putsBid, U = view.flow.noside.cents;
  return { A, B, U, T: A + B + U, callsNet: callsAsk - callsBid, putsNet: putsAsk - putsBid };
};

const heroDom = (page) => page.evaluate(() => {
  const svg = document.getElementById("sfLeanBar");
  const box = svg.getBoundingClientRect();
  const r = (cls) => { const b = svg.querySelector((cls === "tk" ? "." : "rect.bx.") + cls).getBoundingClientRect(); return [b.left - box.left, b.width]; };
  return {
    v: document.getElementById("sfLeanV").textContent, verdict: document.getElementById("sfLeanVerdict").textContent,
    width: box.width, a: r("a"), u: r("u"), b: r("b"), tick: getComputedStyle(svg.querySelector(".tk")).display === "none" ? null : r("tk")[0],
    figs: [...document.querySelectorAll("#sfLeanFig .hr-fv")].map((e) => e.textContent),
    cells: [...document.querySelectorAll("#sfCells .hc")].map((c) => ({ id: c.dataset.id, k: c.querySelector(".hc-k").textContent, v: c.querySelector(".hc-v b").textContent, g: c.querySelector(".hc-v i").textContent, r: c.querySelector(".hc-r").textContent, proof: c.dataset.proof })),
  };
});

{
  const printedPositive = (t) => t !== "$0" && !t.startsWith(MINUS);
  const proofOf = (n, U) => (U === 0 ? (n > 0 ? "up" : n < 0 ? "down" : "even") : printedPositive(moneyOut(n - U, "down")) ? "up" : moneyOut(n + U, "up").startsWith(MINUS) ? "down" : "open");
  const GLYPH_OF = { up: "▲", down: "▼", open: "◇", even: "=" };
  const cases = [["a day with side unknown larger than the stated net", world], ["a day whose sides are mostly stated", tight]];
  for (const [title, w] of cases) {
    const m = await mount(browser, 1440, 820, { world: w });
    const view = expected(w, "/api/flows/ledger?scope=all");
    const { A, B, U, T, callsNet, putsNet } = heroCents(view);
    eq([view.hero.lean.A, view.hero.lean.B, view.hero.lean.U, view.hero.lean.T], [A, B, U, T], `${title}: the hero's totals are the flow view's own arrows`);
    const d = await heroDom(m.page);
    eq(d.v, COPY.HERO.lean.bar(leanBounds(A, B, U).say), `${title}: the interval is A over T rounded down and (A + U) over T rounded up, written so it never contradicts the verdict`);
    const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, msg + ` (${a.toFixed(3)} against ${b.toFixed(3)})`);
    near(d.a[1] / d.width, A / T, 0.002, `${title}: the ask segment is A over T of the bar`);
    near(d.u[1] / d.width, U / T, 0.002, `${title}: the hatched span is U over T`);
    near(d.b[1] / d.width, B / T, 0.002, `${title}: the bid segment is B over T`);
    near(d.u[0] / d.width, A / T, 0.002, `${title}: the hatch starts where the ask ends`);
    near(d.b[0] / d.width, (A + U) / T, 0.002, `${title}: and ends where the bid begins`);
    ok(d.a[1] + d.u[1] + d.b[1] >= d.width - 1 && d.a[1] + d.u[1] + d.b[1] <= d.width + 1, `${title}: the three segments fill the bar and no more`);
    if (d.tick !== null) near(d.tick / d.width, A / (A + B), 0.004, `${title}: the stated-side tick stands at A over A + B`);
    const proven = 2 * A > T ? "paid" : 2 * B > T ? "received" : "open";
    const shown = ["paid", "received"].includes(proven) ? proven : view.hero.lean.verdict.id;
    ok(["paid", "received", "open", "noSides", "lowCoverage", "smallClassified"].includes(shown), `${title}: the verdict is one of the six the copy holds: ${shown}`);
    eq(d.verdict, COPY.HERO.lean.verdict[shown].short, `${title}: the verdict follows whether the interval clears 50%, in the copy's own words`);
    ok(!/\bProven\b/.test(d.verdict), `${title}: and no verdict says proven`);
    eq(d.figs, [moneyShort(A), moneyShort(U), moneyShort(B)], `${title}: the three figures under the bar are A, side unknown and B`);
    eq(d.cells.map((c) => c.v), [moneyShort(T), (callsNet < 0 ? "−" : "+") + moneyShort(Math.abs(callsNet)), (putsNet < 0 ? "−" : "+") + moneyShort(Math.abs(putsNet))], `${title}: the cells are held premium, net calls and net puts in the view's own money`);
    eq(d.cells.map((c) => c.k), ["Held premium", "Net calls bought", "Net puts bought"], `${title}: the hero cells are labelled with whose side the plus is on`);
    eq(d.cells.map((c) => c.k), view.hero.cells.map((c) => c.label), `${title}: and the data view carries the same labels as the served skeleton`);
    eq(d.cells.slice(1).map((c) => [c.proof, c.g]), [callsNet, putsNet].map((n) => [proofOf(n, U), GLYPH_OF[proofOf(n, U)]]), `${title}: a net is proven only when it is larger than side unknown`);
    ok(!/NaN|undefined|null/.test(JSON.stringify(d)), `${title}: no cell prints a null`);
    [callsNet, putsNet].forEach((n, i) => ok(d.cells[i + 1].r.endsWith(`${moneyOut(n - U, "down", { plus: true })} to ${moneyOut(n + U, "up", { plus: true })}`), `${title}: net ${["calls", "puts"][i]} names its outer bound, rounded outward: ${d.cells[i + 1].r}`));
    const sec = await m.page.$$eval(".sf-st tbody td.c-taker", (a) => a.map((td) => td.dataset.proof || null));
    eq(sec, view.sectors.rows.map((r) => (r.windows ? r.proof : null)), `${title}: every sector's taker net carries its own proof, from its own side unknown`);
    ok(view.sectors.rows.every((r) => !r.windows || r.proof === proofOf(r.takerC, r.uC)), `${title}: and the view's proof is the same rule`);
    const marks = await m.page.$$eval(".sf-st tbody td.c-taker", (a) => a.map((td) => ({ proof: td.dataset.proof || null, pf: [...td.querySelectorAll(".pf")].map((e) => e.textContent), say: [...td.querySelectorAll(".visually-hidden")].map((e) => e.textContent) })));
    view.sectors.rows.forEach((r, i) => {
      if (!r.windows) return;
      const k = marks[i];
      if (r.proof === "even") { ok(k.pf.length === 0, `${title} ${r.key}: a net of exactly zero carries no mark`); return; }
      eq(k.pf, [GLYPH_OF[r.proof]], `${title} ${r.key}: every sector row with windows has exactly one state mark, and a decided mark points the way the figure does`);
      ok(k.say.length === 1 && /undecided/.test(k.say[0]) === (r.proof === "open"), `${title} ${r.key}: and it is spoken: ${k.say[0]}`);
      ok(r.proof === "open" || (r.proof === "up") === (r.takerC > 0), `${title} ${r.key}: a triangle's direction is the sign of the net it stands beside`);
    });
    await m.ctx.close();
  }
  const none = await mount(browser, 1440, 820, { world: BARE });
  const nv = expected(BARE, "/api/flows/ledger?scope=all");
  const nd = await heroDom(none.page);
  eq([nv.hero.lean.A, nv.hero.lean.B], [0, 0], "a day with no stated side: nothing is booked to a side");
  eq(nd.v, COPY.HERO.lean.bar("0 to 100%"), "its interval is the whole bar, not a guess");
  eq(nd.tick, null, "it draws no stated-side tick");
  ok(nd.u[1] / nd.width > 0.99, "and the hatch covers the bar");
  eq(nd.verdict, COPY.HERO.lean.verdict.noSides.short, "and says every side is unknown");
  eq(nd.cells.slice(1).map((c) => c.proof), ["open", "open"], "and neither net is proven");
  eq(await audit(none.page), [], "and is one clean screen");
  await none.ctx.close();
}

{
  const m = await mount(browser, 1440, 820);
  const view = expected(world, "/api/flows/ledger?scope=all");
  const chips = await m.page.$$eval("#sfStrip .sf-sc", (a) => a.map((c) => [c.dataset.k, c.dataset.s, c.querySelector(".sc-t").textContent]));
  eq(chips.map((c) => c[0]), ["windows", "held", "tide", "poll"], "the strip names four sources: windows, the held set, the sector tide and the last poll");
  eq(chips[0][2], "as of " + view.period.asOfText, "the windows chip says when the windows are from, in TRT");
  const seen = view.scope.seen, held = view.scope.held;
  eq(chips[1], ["held", seen === null ? "withheld" : seen > held ? "partial" : "fresh", seen !== null && seen > held ? `${held} of ${seen} held` : seen === null ? `${held} held, total not recorded` : `${held} held`], "the held chip says how many of the seen windows are held");
  eq(chips[2][2], "as of " + view.tide.at, "the tide chip carries the tide's own time");
  ok(/^\d\d:\d\d:\d\d TRT$/.test(chips[3][2]) && chips[3][1] === "fresh", "the poll chip is a static TRT stamp to the second, fresh: " + chips[3][2]);
  ok(await m.page.$$eval("#sfStrip .sf-sc", (a) => a.every((c) => c.querySelector("i") && c.querySelector("b").textContent.length > 0)), "every chip carries a glyph and its name, so colour is never the only cue");
  eq(await m.page.evaluate(() => document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest("#sf")).length), 0, "and nothing on the page animates at rest");
  await m.ctx.close();

  const c = await mount(browser, 1440, 820, { clock: "2026-10-23T14:50:00Z", phase: { phase: "rth", endsAt: "2026-10-23T20:00:00Z" }, settle: 200 });
  const poll = () => c.page.$eval('#sfStrip [data-k="poll"]', (e) => [e.dataset.s, e.querySelector(".sc-t").textContent]);
  eq((await poll())[0], "fresh", "the poll chip starts fresh");
  await c.page.route("**/api/flows/now*", (r) => r.abort());
  await c.page.route("**/api/flows/ledger*", (r) => r.abort());
  await c.page.clock.runFor(60000);
  eq((await poll())[0], "fresh", "and is still fresh a minute after the read");
  await c.page.clock.runFor(30000);
  const late = await poll();
  eq(late[0], "stale", "past 75 s with no read it says so");
  ok(late[1].startsWith("late, "), "in words: " + late[1]);
  await c.page.clock.runFor(240000);
  const stopped = await poll();
  eq(stopped[0], "unavailable", "past five minutes it says it stopped");
  ok(stopped[1].startsWith("no reply since "), "in words, and without claiming the data stopped: " + stopped[1]);
  await c.ctx.close();
}

{
  let second = false;
  const respond = (url) => respondWith(second ? BUMPED : world)(url);
  const m = await booked(browser, 1440, 820, { respond, context: { reducedMotion: "no-preference" } });
  eq(await m.page.$$eval(".sf-lt td.chg, .sf-st td.chg, .hc.chg, .hr-f.chg", (a) => a.length), 0, "nothing flashes on the first paint");
  const first = await m.page.$$eval(".sf-lt tbody td.c:not(.b)", (a) => a.map((e) => e.textContent));
  second = true;
  await m.page.click("#sfPeriod [data-p=intraday]");
  await m.page.waitForSelector("#sf[data-busy='false']");
  const next = await m.page.$$eval(".sf-lt tbody td.c:not(.b)", (a) => a.map((e) => [e.textContent, e.classList.contains("chg")]));
  const changed = next.filter(([t], i) => t !== first[i]).length;
  ok(changed > 0 && changed < next.length, "a bigger window changes some of the ledger's figures: " + changed);
  eq(next.filter(([, f]) => f).length, changed, "and the cells that flash are exactly the cells whose text changed");
  await m.page.waitForFunction(() => [...document.querySelectorAll(".sf-lt td.chg")].every((e) => getComputedStyle(e).animationName === "sf-chg"), null, { timeout: 5000 }).catch(() => {});
  eq(await m.page.$$eval(".sf-lt td.chg", (a) => [...new Set(a.map((e) => getComputedStyle(e).animationName))]), ["sf-chg"], "by a paint-only background flash on the cell itself");
  eq(await m.page.$$eval(".sf-lt td.chg", (a) => [...new Set(a.map((e) => getComputedStyle(e, "::before").content + "|" + getComputedStyle(e).position + "|" + getComputedStyle(e).zIndex))]), ["none|static|auto"], "which adds no pseudo-element, no positioning and no stacking context, so a focus ring is never covered by the next cell");
  await m.page.waitForTimeout(2300);
  eq(await m.page.$$eval(".sf-lt td.chg, .sf-st td.chg, .hc.chg, .hr-f.chg", (a) => a.length), 0, "which leaves nothing behind");
  await m.page.focus('.sf-drill[data-scope="sector:Energy"]');
  const markupBefore = await m.page.$eval("#sfBody", (e) => e.innerHTML);
  second = false;
  await m.page.evaluate(() => { location.hash = ""; });
  await m.page.waitForFunction((b) => document.getElementById("sfBody").innerHTML !== b, markupBefore);
  await m.page.waitForTimeout(200);
  eq(await m.page.evaluate(() => document.activeElement && document.activeElement.dataset.scope), "sector:Energy", "a refresh that rebuilds the sector table hands focus back to the button that had it");
  await m.ctx.close();
}

const DEEP = realisticWorld(78, { tickers: 4, perName: 60 });
const BUSIEST = [...new Set(DEEP.rows.map((r) => r.t))].map((t) => [t, DEEP.rows.filter((r) => r.t === t).length]).sort((a, b) => b[1] - a[1])[0][0];
const DEEP_ROWS = respondWith(DEEP)(new URL("https://x.test/api/flows/ledger?scope=name%3A" + BUSIEST)).windows.rows.length;

{
  const crowded = realisticWorld(77, { tickers: 420, perName: 3 });
  const deep = DEEP;
  const rowsIn = (page, sel) => page.$$eval(sel, (a) => a.length);
  const seenIn = (page, sel) => page.$$eval(sel, (a) => a.filter((r) => getComputedStyle(r).display !== "none").length);
  const cutRows = (page) => page.$$eval(".sf-st tbody tr", (a) => a.filter((r) => getComputedStyle(r).display === "none").length);
  const phone = await booked(browser, 390, 664);
  eq(await audit(phone.page), [], "390x664, the books: no text cut and nothing outside its panel");
  ok(await phone.page.$$eval(".sf-drill", (a) => a.length >= 10 && a.every((b) => b.getAttribute("aria-label").includes(b.textContent))), "every drill button's accessible name contains its visible text, for voice control");
  eq(await cutRows(phone.page), 0, "a page that scrolls sets no row aside");
  await phone.ctx.close();
  const desk = await booked(browser, 1000, 540);
  ok(await desk.page.$eval('.sf-drill[data-scope="sector:Communication Services"]', (b) => b.getAttribute("aria-label").includes(b.textContent) && b.getAttribute("aria-label").endsWith("Communication Services")), "a long sector name keeps its full form in its accessible name");
  const hidden = await cutRows(desk.page);
  ok(hidden > 0 && await desk.page.$eval("#sfAll", (b) => !b.hidden && b.textContent === "Show all 13"), `rows that do not fit are set aside (${hidden}) and a button names all 13`);
  eq(await desk.page.$eval(".sf-st tfoot th", (e) => e.textContent), COPY_TOTAL_ALL, "and the total says it counts every row, not only the rows shown");
  await desk.page.click("#sfAll");
  eq(await seenIn(desk.page, "#sfAllBody .sf-st tbody tr"), 13, "the dialog lists all thirteen rows");
  eq(await desk.page.$eval("#sfAllBody .sf-st tfoot th", (e) => e.textContent), "Total", "and its total is the plain total");
  await desk.page.keyboard.press("Escape");
  eq(await desk.page.evaluate(() => document.activeElement && document.activeElement.id), "sfAll", "Escape returns focus to the button");
  await desk.ctx.close();

  const busiest = BUSIEST;
  for (const [w, h] of [[1440, 820], [1024, 768], [390, 844], [390, 664], [360, 740], [320, 568]]) {
    const names = await booked(browser, w, h, { world: crowded, hash: "#scope=sector%3ATechnology" });
    eq(await audit(names.page), [], `${w}x${h}: the ten largest names of a sector are one clean screen`);
    await names.ctx.close();
    const small = await booked(browser, w, h, { hash: "#scope=sector%3AEnergy" });
    ok(/thousands$/.test(await small.page.textContent(".sf-nt .h-premium small")), `${w}x${h}: a sector of small names is counted in thousands`);
    eq(await audit(small.page), [], `${w}x${h}: and its head says so in full`);
    ok(await joined(small.page), `${w}x${h}: with the scale's sign on the line of its figure`);
    await small.ctx.close();
    const win = await booked(browser, w, h, { world: deep, hash: "#scope=name%3A" + busiest });
    const view = expected(deep, "/api/flows/ledger?scope=name%3A" + busiest);
    const total = view.windows.rows.length;
    eq(await audit(win.page), [], `${w}x${h}: a name with ${total} rows of windows is one clean screen`);
    const shown = (await rowsIn(win.page, ".sf-st tbody tr")) - (await cutRows(win.page));
    if (w < 900) { eq([shown, await win.page.$eval("#sfAll", (b) => b.hidden)], [total, true], `${w}x${h}: a page that scrolls shows every window`); await win.ctx.close(); continue; }
    ok(total >= 12 && shown >= 3 && shown < total, `${w}x${h}: ${shown} of ${total} window rows are shown, the rest are behind Show all`);
    ok(await win.page.$eval("#sfAll", (b) => !b.hidden && /^Show all \d+$/.test(b.textContent)), `${w}x${h}: and the button names how many there are`);
    await win.page.click("#sfAll");
    eq(await seenIn(win.page, "#sfAllBody .sf-st tbody tr"), total, `${w}x${h}: and the dialog shows every window`);
    await win.page.keyboard.press("Escape");
    await win.ctx.close();
  }
}

{
  const plants = [
    ["a proven fill drawn to R instead of R minus W", "js", [["if (verdict === \"above\") fill = { x: 0, width: u(c - w) };", "if (verdict === \"above\") fill = { x: 0, width: u(c) };"]], async (page) => { const g = await page.evaluate(() => [...document.querySelectorAll(".sf-st tbody tr")].map((tr) => { const f = tr.querySelector(".sf-fo.up"); const b = tr.querySelector(".sf-bd"); const k = tr.querySelector(".sf-tk"); return f ? [Number(f.getAttribute("width")), Number(k.getAttribute("x1")), Number(b.getAttribute("x"))] : null; }).filter(Boolean)); return g.length > 0 && g.every(([w, tick, lo]) => Math.abs(w - lo) < 0.02); }],
    ["a fill under an undetermined verdict", "js", [["let fill = null;\n    if (verdict === \"above\")", "let fill = verdict === \"undetermined\" ? { x: 0, width: u(c) } : null;\n    if (verdict === \"above\")"]], async (page) => (await page.$$eval("td.tl[data-v=undetermined] .sf-fo", (a) => a.length)) === 0],
    ["the verdict glyph left out of the cell", "js", [["'</span><span class=\"vd\"><i aria-hidden=\"true\">' + esc(cell.glyph) + '</i><em> '", "'</span><span class=\"vd\"><i aria-hidden=\"true\"></i><em> '"]], async (page) => (await page.$$eval("td.tl .vd i", (a) => a.every((x) => x.textContent.length > 0)))],
    ["the names table's premium header with no unit line", "js", [['(ids[i] === "premium" && N.unit ? "<small>" + esc(N.unit.scaleName) + "</small>" : "") + ', ""]], async (page) => { await page.click('.sf-drill[data-scope="sector:Energy"]'); await page.waitForFunction(() => document.getElementById("sfSideT").textContent === "Names"); return (await page.$$eval(".sf-nt thead .h-premium small", (a) => a.length)) === 1; }],
    ["the names table's tilt printed without its plus", "js", [["nameSvg(nameBar(cell.tiltC, scale)) + '<span class=\"tv\">' + esc(cell.t)", "nameSvg(nameBar(cell.tiltC, scale)) + '<span class=\"tv\">' + esc(cell.t.replace(/^\\+/, \"\"))"]], async (page) => { await page.click('.sf-drill[data-scope="sector:Energy"]'); await page.waitForFunction(() => document.getElementById("sfSideT").textContent === "Names"); await page.waitForSelector(".sf-nt tbody td.tl .tv"); const t = await page.$$eval(".sf-nt tbody td.tl .tv", (a) => a.map((x) => x.textContent)); return t.some((x) => x.startsWith("+")) && !t.some((x) => /^\d/.test(x)); }],
    ["an absent figure drawn as a zero", "js", [["const text = absent ? DASH : cell.t;", 'const text = absent ? "0" : cell.t;']], async (page) => (await page.$$eval(".sf-lt td.a", (a) => a.length > 0 && a.every((x) => x.textContent.trim() === "—")))],
    ["net before balancing drawn without its sign flipped", "js", [["const body = L.rows.slice(0, 10).concat([{ ...L.net, always: true }", "const body = L.rows.slice(0, 10).concat([{ ...L.rows[10], label: L.net.label, hover: L.net.hover, always: true }"]], async (page) => { const rows = await page.$$eval(".sf-lt tbody tr", (a) => a.slice(-2).map((r) => [...r.querySelectorAll("td")].map((c) => c.textContent.trim()))); return rows[0].every((t, i) => t === rows[1][i] || (t === "0" && rows[1][i] === "0") || t === rows[1][i].replace("−", "").replace(/^(?!−)/, "−")) && rows[0].some((t, i) => t !== rows[1][i]); }],
    ["the period button loads even when it is unavailable", "js", [["if (period.getAttribute(\"aria-disabled\") === \"true\") { setNote(period.title || \"\"); return; }", "if (false) { return; }"]], async (page, asked) => !asked.some((u) => u.includes("period=session"))],
    ["arrow widths not proportional", "js", [["return cents.map((c) => (max > 0 && c > 0 ? Math.max(ARROW_MIN, (cap * c) / max) : 0));", "return cents.map((c) => (max > 0 && c > 0 ? cap : 0));"]], async (page) => { const w = await page.$$eval(".fl-ar", (a) => a.map((x) => Number(x.dataset.w))); return new Set(w.filter((x) => x > 0)).size > 1; }, "#w=flow"],
    ["the summary that says the checks are folded when they are open", "js", [["attr($(\"sfCheckLine\"), \"aria-expanded\", String(on));", ""]], async (page) => { await page.click("#sfCheckLine"); return page.$eval("#sfCheckLine", (e) => e.getAttribute("aria-expanded") === String(!document.getElementById("sfChecks").hidden)); }],
    ["the sub-heading of the side-unknown rows left blank", "js", [["put(sub, L.groupRows.side.label);", 'put(sub, "");']], async (page) => (await page.$eval("tr.sub td", (e) => e.textContent)) === COPY.GROUP_ROWS.side.label],
    ["rows given padding they cannot fit, so the last ones are cut", "css", [[".sf-t th, .sf-t td { padding: 0 4px;", ".sf-t th, .sf-t td { padding: 12px 4px;"]], async (page) => (await audit(page)).length === 0],
    ["a phone's sector rows measured on a head that is not laid out", "css", [[".flows-body .sf .sf-paid .sf-list .lx-tr.lx-th { height: 0; overflow: hidden; visibility: hidden; }", ".flows-body .sf .sf-paid .sf-list .lx-tr.lx-th { display: none; }"]], async (page) => lit(await beams(page)), "", { w: 390, h: 844, mount: { html: HTML } }],
    ["a small phone's names keep a wide phone's columns", "js", [["(w < 300 ? 32 : w < 420 ? 46 : 72)", "72"], ["min: w < 300 ? 50 : 76", "min: 64"]], async (page) => (await audit(page)).length === 0, "", { w: 320, h: 568, mount: { html: HTML } }],
    ["a ticker beside its mark given the room of a ticker alone", "js", [["min: w < 300 ? 50 : 76", "min: w < 300 ? 50 : 64"]], async (page) => named(await tickers(page), 1), "", { w: 390, h: 844, mount: { html: HTML } }],
    ["a small phone's tilt band cut at the edge of its cell", "css", [["  .sf-st td.tl .tw { flex-wrap: wrap; gap: 2px 6px; }\n", ""]], async (page) => drawn(await bars(page)), "", { w: 320, h: 568 }],
    ["a small phone's contract on three lines", "css", [["  .sf-wt .h-contract { width: 24%; }\n", "  .sf-wt .h-contract { width: 19%; }\n"]], async (page) => Math.max(...await lines(page)) <= 2, "#scope=name%3ASYE500", { w: 320, h: 568 }],
    ["a small phone's window times on three lines", "css", [["  .sf-wt tbody :is(th, td) { font-size: 12px; }\n", ""]], async (page) => Math.max(...await lines(page)) <= 2, "#scope=name%3ASYE500", { w: 320, h: 568 }],
    ["a small phone's window figures with no room for four digits", "css", [["  .sf-wt .h-contract { width: 24%; }\n", "  .sf-wt .h-contract { width: 30%; }\n"]], async (page) => (await filled(page)).length === 0, "#scope=name%3ASYE500", { w: 320, h: 568 }],
    ["a firm's name in a column too narrow for it", "css", [["  :is(.sf-names, .sf-allbody) .lx-tf { display: none; }\n", ""]], async (page) => (await firms(page)).length === 0, "", { mount: { html: HTML } }],
    ["a small phone's window heads cut", "css", [["  .sf-wt thead th { white-space: normal; }\n", ""]], async (page) => (await audit(page)).length === 0, "#scope=name%3A" + BUSIEST, { w: 320, h: 568, mount: { world: DEEP } }],
    ["a small phone's scale parted from its sign", "css", [[" white-space: normal; text-wrap: balance; }", " white-space: normal; }"]], (page) => joined(page), "", { w: 360, h: 740 }],
    ["a small phone's flow figures cut", "css", [["  .sf-fl .fl-lab { white-space: normal; }\n", ""]], async (page) => (await audit(page)).length === 0, "#w=flow", { w: 320, h: 568 }],
    ["the names' unit cut on a phone", "css", [["  .sf-nt th:first-child { width: 26%; }\n  .sf-nt .h-windows { width: 12%; }\n", ""]], async (page) => (await audit(page)).length === 0, "#scope=sector%3AEnergy", { w: 390, h: 844 }],
    ["a small phone's sector figures cut", "css", [["  .sf-st:not(.sf-nt, .sf-wt) :is(.h-taker, .c-taker) { width: 22%; }\n  .sf-st:not(.sf-nt, .sf-wt) :is(.h-outside, .c-outside) { width: 21%; }\n", ""]], async (page) => (await audit(page)).filter((p) => /^text cut/.test(p)).length === 0, "", { w: 320, h: 568 }],
    ["a small phone's row labels kept on one line", "css", [["  .sf-lt tbody th { white-space: normal; line-height: 15px; }\n", ""]], async (page) => (await audit(page)).filter((p) => /^text cut/.test(p)).length === 0, "", { w: 360, h: 740 }],
    ["the row fitter switched off, so a long table is cut silently", "js", [["if (!table || !table.tBodies[0] || host.clientHeight === 0 || small()) {", "if (true) {"]], async (page) => (await audit(page)).length === 0, "#scope=name%3A" + BUSIEST, { mount: { world: DEEP } }],
    ["the total keeps its plain name when rows are set aside", "js", [["label(cut ? WORDS.totalAll : WORDS.total);", "label(WORDS.total);"]], async (page) => (await page.$eval(".sf-st tfoot th", (e) => e.textContent)) === COPY_TOTAL_ALL, "", { w: 1000, h: 540 }],
    ["the dialog holds only the rows that were shown", "js", [["$(\"sfAllBody\").innerHTML = S.sideHtml;", "$(\"sfAllBody\").innerHTML = $(\"sfBody\").innerHTML;"]], async (page) => { await page.click("#sfAll"); return (await page.$$eval("#sfAllBody .sf-st tbody tr", (a) => a.filter((r) => getComputedStyle(r).display !== "none").length)) === DEEP_ROWS; }, "#scope=name%3A" + BUSIEST, { mount: { world: DEEP } }],
    ["the total tilt cell left unlabelled", "js", [['id === "tilt" ? " \u00b7 tilts sum to zero" : ""', '""']], async (page) => (await page.$eval(".sf-st tr.tot td.c-tilt", (e) => e.title)).endsWith("tilts sum to zero")],
    ["an absent check left without its reason", "js", [["put(row.children[2], i.text.replace(/^\u2014 \u00b7 /, \"\"));", "put(row.children[2], i.state === \"absent\" ? \"\" : i.text);"]], async (page) => (await page.$$eval("#sfChecks .sf-chk span", (a) => a.every((x) => x.textContent.length > 0)))],
    ["an old read overwriting a newer one", "js", [["if (seq !== S.seq) return null;\n        freshFrom(res, body);", "freshFrom(res, body);"]], null],
    ["the sheet lets a desk page scroll", "css", [["display: flex; flex-direction: column; height: 100vh; height: 100dvh; padding-bottom: 10px; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; }", "display: flex; flex-direction: column; min-height: 130vh; padding-bottom: 10px; }"]], async (page) => (await audit(page)).length === 0],
    ["the hatched span drawn out to the end of the interval instead of its width", "js", [['at("u", pc(lo), pc(hi - lo));', 'at("u", pc(lo), pc(hi));']], async (page) => { const d = await heroDom(page); const { U, T } = heroCents(expected(world, "/api/flows/ledger?scope=all")); return Math.abs(d.u[1] / d.width - U / T) < 0.002; }, "", { mount: { html: HTML } }],
    ["a stated-side tick drawn when no side is stated", "js", [['tk.style.display = L.tick === null ? "none" : "";', 'tk.style.display = "";']], async (page) => (await heroDom(page)).tick === null, "", { mount: { world: BARE, html: HTML } }],
    ["the last poll never goes late", "js", [["if (age >= late) {", "if (false) {"]], async (page) => { await page.route("**/api/flows/now*", (r) => r.abort()); await page.route("**/api/flows/ledger*", (r) => r.abort()); await page.clock.runFor(100000); return (await page.$eval('#sfStrip [data-k="poll"]', (e) => e.dataset.s)) === "stale"; }, "", { mount: { clock: "2026-10-23T14:50:00Z", phase: { phase: "rth", endsAt: "2026-10-23T20:00:00Z" } } }],
    ["every figure flashes on the first read", "js", [["return put(td, text) && was !== undefined && was !== \"pending\";", "return put(td, text);"], ["const quiet = S.key !== key || first;", "const quiet = false;"]], async (page) => (await page.$$eval(".sf-lt td.chg", (a) => a.length)) === 0],
    ["a new view flashes like a refresh", "js", [["const quiet = S.key !== key || first;", "const quiet = false;"]], async (page) => { await page.click('.sf-drill[data-scope="sector:Energy"]'); await page.waitForFunction(() => document.getElementById("sfSideT").textContent === "Names"); return (await page.$$eval("td.chg", (a) => a.length)) === 0; }],
    ["a see-through strip floats over the panels and takes no clicks", "css", [[".sf-strip { display: flex; align-items: center;", ".sf-strip { position: fixed; right: 12px; bottom: 240px; width: 70%; pointer-events: none; z-index: 4; display: flex; align-items: center;"]], async (page) => (await obscured(page)).length === 0],
    ["the strip floats over the panels and covers what can take focus", "css", [[".sf-strip { display: flex; align-items: center;", ".sf-strip { position: fixed; right: 12px; bottom: 240px; width: 70%; background: var(--mat-opaque); z-index: 4; display: flex; align-items: center;"]], async (page) => (await obscured(page)).length === 0],
    ["the reason left out of the resting line", "js", [["const zero = gone ? WORDS.outsideWhy + gone.r + \" \" + L.zeroLine : L.zeroLine;", "const zero = L.zeroLine;"]], async (page) => (await page.textContent("#sfCellLine")).startsWith("Outside held: "), "#scope=name%3A" + BUSIEST, { mount: { world: DEEP } }],
    ["a rebuilt sector table drops the keyboard's place", "js", [["if (back) back.focus({ preventScroll: true });", ""]], async (page) => { await page.focus('.sf-drill[data-scope="sector:Energy"]'); const before = await page.$eval("#sfBody", (e) => e.innerHTML); flipped = true; await page.evaluate(() => { location.hash = "#period=intraday"; }); await page.waitForFunction((b) => document.getElementById("sfBody").innerHTML !== b, before); await page.waitForTimeout(200); return (await page.evaluate(() => document.activeElement && document.activeElement.dataset.scope)) === "sector:Energy"; }, "", { mount: { respond: (u) => respondWith(flipped ? BUMPED : world)(u) } }],
    ["an undecided sign left silent for a screen reader", "js", [["'</span><span class=\"visually-hidden\">, ' + esc(pf[1].toLowerCase()) + \"</span>\" : \"\") + \"</td>\";", "'</span>' : \"\") + \"</td>\";"]], async (page) => (await page.$$eval(".sf-st td.c-taker .visually-hidden", (a) => a.length)) > 0],
    ["the ledger slot scrolls but tells no keyboard", "js", [['attr(mat, "tabindex", "0");', 'mat.removeAttribute("tabindex");']], async (page) => { await page.setViewportSize({ width: 1000, height: 540 }); await page.waitForTimeout(300); return (await page.$eval("#sfMatrix", (e) => e.scrollHeight > e.clientHeight + 1 && e.getAttribute("tabindex") === "0")); }],
    ["the label column squeezed", "css", [["@media (min-width: 1280.01px) {\n  .sf-lt .gr > td:first-child, .sf-lt .corner { width: 30%; }", "@media (min-width: 1280.01px) {\n  .sf-lt .gr > td:first-child, .sf-lt .corner { width: 6%; }"]], async (page) => (await audit(page)).length === 0],
    ["the sector column squeezed", "css", [[".sf-st th:first-child { width: 25%; }", ".sf-st th:first-child { width: 6%; }"], [".sf-st th:first-child { width: 28%; }", ".sf-st th:first-child { width: 6%; }"], [".sf-st th:first-child { width: 32%; }", ".sf-st th:first-child { width: 6%; }"]], (page) => whole(page)],
    ["the sign key left out of the Sectors caption", "js", [['kind === "all" && !asFlow ? capList.map(', 'false ? capList.map(']], async (page) => (await page.textContent("#sfSideCap")).startsWith("Plus (+)")],
    ["a period that is not kept drawn as an unreadable feed", "js", [['const bad = !d || d.status === "failed";', 'const bad = !d || d.status === "failed" || d.status === "unavailable";']], async (page) => (await page.$eval('#sfStrip [data-k="windows"]', (e) => e.dataset.s)) === "withheld", "#period=five"],
    ["the verdict word removed from the tilt cell on a narrow panel", "css", [["  .sf-st td.tl .vd em { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }", "  .sf-st td.tl .vd em { display: none; }"]], async (page) => { const w = await page.$$eval(".sf-st td.tl .vd em", (a) => a.map((e) => getComputedStyle(e).display)); return w.length > 0 && w.every((d) => d !== "none") && (await page.$$eval(".sf-st td.tl", (a) => a.some((e) => /share|band/i.test(e.innerText)))); }, "", { mount: { world: tight } }],
    ["the balancing row spoken as defined alone", "js", [['      if (say) attr(th, "aria-label", say);\n', ""]], async (page) => (await page.$eval(".sf-lt tbody tr:not(.sub):last-child th", (e) => e.getAttribute("aria-label"))) === "Balancing entry, defined, not observed"],
    ["the balancing row's cells named without the caveat", "js", [["(spoken || rowLabel) + \", \"", "rowLabel + \", \""]], async (page) => (await page.$$eval(".sf-lt tbody tr:not(.sub):last-child td[aria-label]", (a) => a.every((c) => c.getAttribute("aria-label").startsWith("Balancing entry, defined, not observed, "))))],
    ["the drill button named without its visible text", "js", [['WORDS.drill(shown && shown !== label ? shown + ", " + label : label)', "WORDS.drill(label)"]], async (page) => page.$$eval(".sf-drill", (a) => a.length > 0 && a.every((b) => b.getAttribute("aria-label").includes(b.textContent))), "", { w: 1024, h: 768 }],
    ["the sector table left without a name", "js", [['<table class="sf-t sf-st" aria-labelledby="sfSideT"><thead>', '<table class="sf-t sf-st"><thead>']], async (page) => (await page.$eval(".sf-st", (e) => e.getAttribute("aria-labelledby"))) === "sfSideT"],
    ["the taker and outside columns too narrow for figures of one width on the smallest phone", "css", [["  .sf-st:not(.sf-nt, .sf-wt) :is(.h-taker, .c-taker) { width: 22%; }\n  .sf-st:not(.sf-nt, .sf-wt) :is(.h-outside, .c-outside) { width: 21%; }\n", "  .sf-st:not(.sf-nt, .sf-wt) :is(.h-taker, .c-taker, .h-outside, .c-outside) { width: 19%; }\n"]], async (page) => (await audit(page)).every((p) => !p.startsWith("text cut")), "", { w: 320, h: 568 }],
  ];
  for (const [title, kind, transforms, holds, hash, extra] of plants) {
    let js = JS, css = CSS;
    for (const [from, to] of transforms) {
      const target = kind === "js" ? js : css;
      eq(target.split(from).length - 1, 1, `planted build "${title}" applies exactly once`);
      if (kind === "js") js = js.replace(from, () => to); else css = css.replace(from, () => to);
    }
    const m = await mount(browser, (extra && extra.w) || 1440, (extra && extra.h) || 820, { html: BOOKS, js, css, hash: hash || "", settle: 150, ...((extra && extra.mount) || {}) }).catch((error) => { throw new Error(`planted build "${title}" did not load: ${error.message.split("\n")[0]}`); });
    if (holds === null) {
      await m.page.route("**/api/flows/ledger*", async (route) => {
        const u = new URL(route.request().url());
        const body = respondWith(world)(u);
        if (u.searchParams.get("scope") === "sector:Energy") await new Promise((r) => setTimeout(r, 500));
        route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
      });
      await m.page.click('.sf-drill[data-scope="sector:Energy"]');
      await m.page.evaluate(() => { location.hash = "#scope=sector%3ATechnology"; });
      await m.page.waitForTimeout(1000);
      const line = await m.page.textContent("#sfScope");
      ok(line !== expected(world, "/api/flows/ledger?scope=sector%3ATechnology").scope.line, `planted build "${title}" is caught`);
    } else {
      if (title.startsWith("the period button")) { await m.page.click('#sfPeriod [data-p="session"]', { force: true }); await m.page.waitForTimeout(150); }
      ok(!(await holds(m.page, m.asked)), `planted build "${title}" is caught`);
    }
    await m.ctx.close();
  }
}

await browser.close();
console.log(`✓ flows-sfc-render: ${checks} assertions`);
