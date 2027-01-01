import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { bothChain, syxChain, openDesk, showView, REPO } from "./desk-fixtures.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); checks++; };

const SIZES = [[1440, 900], [1440, 820], [1920, 1080], [2560, 1440], [1366, 650], [1280, 800], [1200, 800], [1180, 740], [1024, 768], [900, 700], [390, 844], [375, 812], [360, 740], [320, 568]];
const payloads = (q) => {
  const calls = /strategy=sc/.test(q), make = calls ? syxChain : bothChain;
  return { SYX101: make("SYX101", { spot: 100 }), SYX102: make("SYX102", { spot: 52.5, start: 30 }), SYX103: make("SYX103", { spot: 812, start: 60 }) };
};
const dear = (q) => ({ ...payloads(q), SYX101: (/strategy=sc/.test(q) ? syxChain : bothChain)("SYX101", { spot: 8120 }) });
const STATES = [
  ["nothing to open on", "?risk=d30", 0],
  ["puts and calls inside the accepted risk", "?t=SYX101,SYX102,SYX103&strategy=both&risk=d30", 1],
  ["a balance on every line", "?t=SYX101,SYX102,SYX103&strategy=both&risk=any&bp=250000", 1],
  ["short calls with a balance", "?t=SYX101,SYX102,SYX103&strategy=sc&risk=any&bp=250000", 1],
];

const measure = () => {
  const de = document.documentElement, wide = innerWidth >= 900, end = Math.max(innerHeight, !wide ? 0 : innerWidth < 1200 ? 760 : 720), bad = [];
  const seen = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== "hidden"; };
  if (wide && de.scrollHeight > end + 1) bad.push(`the page scrolls: ${de.scrollHeight} in ${innerHeight}, where it needs ${end}`);
  if (de.scrollWidth > innerWidth) bad.push(`the page scrolls sideways: ${de.scrollWidth} in ${innerWidth}`);
  const mods = [...document.querySelectorAll(".dk-panel > .ui-mod")].filter(seen);
  for (const m of mods) {
    const r = m.getBoundingClientRect();
    if (r.left < -1 || r.right > innerWidth + 1) bad.push(`${m.id} is wider than the window`);
    if (wide && (r.top < 0 || r.bottom > end + 1)) bad.push(`${m.id} runs past the window's end`);
    if (m.scrollHeight > m.clientHeight + 1) bad.push(`${m.id} hides ${m.scrollHeight - m.clientHeight} px of itself`);
    for (const c of m.querySelectorAll(".ui-mod-h > *, .dk-right > *, svg.ui-chart, .dk-stage svg, .dk-pay svg, .dk-legend, .dk-pairs > div, .dk-row, .dk-row .dk-c, .dk-row > .ui-info, .dk-head, .dk-head > span, .dk-plan, .dk-step, .dk-alt")) {
      if (!seen(c)) continue;
      const q = c.getBoundingClientRect();
      if (q.left < r.left - 1 || q.right > r.right + 1 || q.bottom > r.bottom + 1) bad.push(`${m.id}: ${String(c.className.baseVal === undefined ? c.className : c.className.baseVal || "svg").slice(0, 24)} leaves its pane`);
    }
  }
  for (let i = 0; i < mods.length; i++) for (let j = i + 1; j < mods.length; j++) {
    const a = mods[i].getBoundingClientRect(), b = mods[j].getBoundingClientRect();
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) bad.push(`${mods[i].id} and ${mods[j].id} overlap`);
  }
  for (const n of document.querySelectorAll(".dk-say, .dk-fact dt, .dk-fact dd, .dk-pairs dt, .dk-row .dk-sub, .dk-row .dk-k, .dk-row .dk-meta, .dk-c, .dk-step > *, .dk-plan .ui-metric-l, .dk-plan .ui-metric-v, .dk-head > span, #dkGrid .ui-mod-h > .lx-meta, .dk-rep-l")) {
    if (!seen(n) || n.closest("[hidden]")) continue;
    const s = getComputedStyle(n);
    if (n.scrollWidth > n.clientWidth + 1 && s.overflowX !== "visible") bad.push(`cut: "${n.textContent.slice(0, 40)}"`);
  }
  const strip = document.querySelector(".dk-chips").getBoundingClientRect(), first = document.querySelector(".desk-chip .dk-chip-px");
  if (wide && first && first.getBoundingClientRect().right > strip.right + 1) bad.push(`the list of symbols has ${Math.round(strip.width)} px and does not show its first one`);
  const list = document.getElementById("dkList").getBoundingClientRect(), past = [...document.querySelectorAll("#dkList .dk-row .dk-c, #dkList .dk-row > .ui-info, #dkList .dk-head > span")].filter((c) => seen(c) && c.getBoundingClientRect().right > list.right - 7);
  if (past.length) bad.push(`${past.length} cells run past the list by ${Math.round(Math.max(...past.map((c) => c.getBoundingClientRect().right)) - list.right + 8)} px`);
  for (const row of [...document.querySelectorAll("#dkList .dk-row")].filter(seen).slice(0, 6)) {
    const words = [], walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let t; (t = walk.nextNode());) {
      const p = t.parentElement;
      if (!t.data.trim() || !seen(p) || p.closest("small, .dk-earn-t, .visually-hidden")) continue;
      const g = document.createRange();
      g.selectNodeContents(t);
      for (const q of g.getClientRects()) {
        let [l, r, top, end] = [q.left, q.right, q.top, q.bottom];
        for (let n = p; n && n !== row; n = n.parentElement) if (getComputedStyle(n).overflowX !== "visible" && getComputedStyle(n).display !== "contents") { const c = n.getBoundingClientRect(); l = Math.max(l, c.left); r = Math.min(r, c.right); }
        if (r - l > 1) words.push([l, r, top, end, t.data.trim(), t]);
      }
    }
    for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) {
      const a = words[i], b = words[j];
      if (a[5] !== b[5] && Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1.5 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 4) bad.push(`"${a[4]}" lies over "${b[4]}"`);
    }
  }
  for (const t of document.querySelectorAll(".dk-stage svg text")) {
    const q = t.getBoundingClientRect(), b = t.ownerSVGElement.getBoundingClientRect();
    if (q.width && (q.left < b.left - 1 || q.right > b.right + 1)) bad.push(`"${t.textContent}" leaves the picture`);
  }
  const stage = document.querySelector(".dk-stage").getBoundingClientRect(), plot = document.querySelector(".dk-plot > svg");
  if (plot && Math.abs(plot.getBoundingClientRect().height - stage.height) > 1) bad.push(`the picture is ${Math.round(plot.getBoundingClientRect().height)} px in a stage of ${Math.round(stage.height)}`);
  return { bad: [...new Set(bad)], tall: innerHeight, view: document.getElementById("dkGrid").dataset.view, mods: mods.map((m) => m.id), stage: stage.height, pay: document.getElementById("dkPay").clientHeight, rows: [...document.querySelectorAll("#dkList .dk-row")].filter((r) => !r.hidden).length, total: document.querySelectorAll("#dkList .dk-row").length };
};

const dialogRead = (sel) => {
  const d = document.querySelector(sel), r = d.getBoundingClientRect(), phone = innerWidth < 900;
  const bad = [];
  if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) bad.push("the sheet leaves the window");
  if (Math.abs(r.left + r.width / 2 - innerWidth / 2) > 2) bad.push("the sheet is off centre");
  if (phone && Math.abs(r.bottom - innerHeight) > 2) bad.push("the sheet does not sit on the phone's bottom edge");
  if (!phone && Math.abs(r.top + r.height / 2 - innerHeight / 2) > 2) bad.push("the sheet is off the middle");
  const l = d.querySelector(".dk-all-list");
  if (l && l.scrollWidth > l.clientWidth + 1) bad.push(`the list scrolls sideways: ${l.scrollWidth} in ${l.clientWidth}`);
  const cut = l ? [...l.querySelectorAll(".dk-k, .dk-meta, .dk-c, .dk-sub")].filter((n) => n.getClientRects().length > 0 && getComputedStyle(n).overflowX !== "visible" && n.scrollWidth > n.clientWidth + 1) : [];
  if (cut.length) bad.push(`cut in ${cut.length} places: "${cut[0].textContent.slice(0, 40)}"`);
  return bad;
};

const settled = (page) => page.evaluate(() => Promise.all(document.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null))).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

async function sweep(page, w, { deep = true } = {}) {
  const out = [];
  const first = await page.evaluate(measure);
  out.push(...first.bad);
  if (first.view !== "frontier" || first.mods.join() !== "dkFrontierM,dkReadM,dkLinesM,dkSizingM") out.push(`the page opens on ${first.view} with ${first.mods.join()}`);
  if (first.stage < 170) out.push(`the frontier has ${Math.round(first.stage)} px`);
  if (first.pay < 110) out.push(`the payoff has ${Math.round(first.pay)} px`);
  if (first.total && first.rows < Math.min(first.total, w >= 2000 ? 12 : w >= 1200 && first.tall >= 800 ? 5 : 3)) out.push(`${first.rows} of ${first.total} lines`);
  if (!deep || !first.total) return { bad: out, first };
  if (await page.locator("#dkShowAll").isVisible()) {
    if ((await page.locator("#dkShowAll").textContent()).trim() !== "All " + first.total) out.push("the button does not count every line");
    await page.locator("#dkShowAll").click();
    await page.waitForSelector(".dk-all-dlg[open]");
    await settled(page);
    out.push(...(await page.evaluate(dialogRead, ".dk-all-dlg")).map((x) => "every line: " + x));
    if ((await page.locator(".dk-all-dlg .dk-row").count()) !== first.total) out.push("the sheet does not hold every line");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".dk-all-dlg[open]"));
    if ((await page.evaluate(() => document.activeElement && document.activeElement.id)) !== "dkShowAll") out.push("focus does not return to the button");
  } else if (first.rows < first.total) out.push("lines are hidden with no way to them");
  if (await page.locator("#dkTerms").isVisible()) {
    await page.locator("#dkTerms").click();
    await page.waitForSelector("#dkScDialog[open]");
    await settled(page);
    out.push(...(await page.evaluate(dialogRead, "#dkScDialog")).map((x) => "terms: " + x));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#dkScDialog[open]"));
  }
  return { bad: out, first };
}

const ready = async (page, rows) => {
  if (rows) await page.waitForFunction(() => document.querySelectorAll("#dkList .dk-row").length > 0 && document.querySelectorAll(".desk-chip.is-ok").length === document.querySelectorAll(".desk-chip").length && document.querySelector("#dkPay svg, #dkPay canvas"), null, { timeout: 45000 });
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await page.waitForTimeout(350);
};

const part = /^--part=(\d+)\/(\d+)$/.exec(process.argv.find((a) => a.startsWith("--part=")) || "--part=1/1"), at = Number(part[1]), of = Number(part[2]);
let turn = 0;
const mine = () => turn++ % of === at - 1;

const browser = await chromium.launch();
const errors = [];

try {
  for (const [w, h] of SIZES) {
    for (const [name, query, rows] of STATES) {
      if (!mine()) continue;
      const page = await openDesk(browser, { payloads: payloads(query), query, errors, viewport: { width: w, height: h } });
      await ready(page, rows);
      const { bad, first } = await sweep(page, w);
      eq(bad, [], `${w}x${h}, ${name}: one screen on a desk and one column on a phone, nothing cut, nothing outside its pane (${first.rows} of ${first.total} lines, frontier ${Math.round(first.stage)} px)`);
      await page.close();
    }
  }

  if (mine()) {
    const page = await openDesk(browser, { payloads: payloads(""), query: "?t=SYX101,SYX102&strategy=both&risk=d30", errors, viewport: { width: 1440, height: 900 } });
    await ready(page, 1);
    const names = await page.$$eval("#dkTabs [role=tab]:not([hidden])", (t) => t.map((x) => x.dataset.tab));
    ok(names.join() === "frontier" || names.join() === "frontier,smile", "the desk has one view for the work and, when a smile is published, one for the smile: no tab stands between a reader and the lines or the balance (" + names.join() + ")");
    await page.close();
  }

  if (mine()) {
    const surface = { status: "ok", asOf: "2026-09-29", expiries: ["2026-10-09", "2026-10-23"], rows: [], reason: null };
    const page = await openDesk(browser, { payloads: { SYX101: { ...bothChain("SYX101", { spot: 100 }), ivSurface: { ...surface, status: "thin", reason: "too few quotes" } } }, query: "?t=SYX101&strategy=both&risk=d30", errors, viewport: { width: 1440, height: 900 } });
    await ready(page, 1);
    const tabs = page.locator("#dkTabs");
    ok(await tabs.isVisible(), "a name with a smile to speak of brings the two views");
    await page.locator("#dkT-frontier").focus();
    await page.keyboard.press("ArrowRight");
    eq(await page.evaluate(() => [document.getElementById("dkGrid").dataset.view, document.activeElement.id, location.hash]), ["smile", "dkT-smile", "#view=smile"], "the arrow moves to the smile, focus follows and the address says so");
    eq((await page.evaluate(measure)).mods, ["deskSurface"], "the smile has the stage to itself: the frontier's four panes are gone from it");
    ok(/too few quotes/.test(await page.locator("#dkSmile").textContent()), "a smile that cannot be drawn says why");
    await page.keyboard.press("Home");
    eq(await page.evaluate(() => document.getElementById("dkGrid").dataset.view), "frontier", "Home returns");
    await page.evaluate(() => { location.hash = "#view=nonsense"; });
    await page.waitForFunction(() => document.getElementById("dkGrid").dataset.view === "frontier");
    ok(await page.evaluate(() => [...document.querySelectorAll("#dkTabs [role=tab]")].every((t) => document.getElementById(t.getAttribute("aria-controls")).getAttribute("aria-labelledby") === t.id)), "every tab and panel name each other");
    await showView(page, "smile");
    await page.locator("#deskClear").click();
    await page.waitForFunction(() => document.querySelectorAll(".desk-chip").length === 0, null, { timeout: 8000 });
    eq((await page.evaluate(measure)).view, "frontier", "clearing the desk from the smile falls back to the frontier");
    await page.close();
  }

  if (mine()) {
    const page = await openDesk(browser, { payloads: dear(STATES[3][1]), query: STATES[3][1], errors, viewport: { width: 900, height: 700 } });
    await ready(page, 1);
    eq((await sweep(page, 900)).bad, [], "900x700, a share price of four figures: the first symbol and its price stay in sight");
    await page.close();
  }

  const SRC = (rel) => fs.readFileSync(new URL(rel, REPO), "utf8");
  const BOTH = STATES[2][1], RISK = STATES[1][1], SC = STATES[3][1], three = payloads(RISK);
  const smiling = { ...three, SYX101: { ...three.SYX101, ivSurface: { status: "thin", asOf: "2026-09-29", expiries: [], rows: [], reason: "too few quotes" } } };
  const MUT = [
    ["a list that is never fitted", "assets/js/flows-desk.js", [["while (kept > 1 && over()) rows[--kept].hidden = true;", "void kept;"]], RISK.replace("d30", "any"), [1440, 900]],
    ["a picture that keeps one height whatever its stage", "assets/js/flows-desk.js", [["const H = host.clientHeight || 300;\n    const fronts", "const H = 420;\n    const fronts"]], RISK, [1440, 820]],
    ["a control row that grows", "assets/css/flows-desk.css", [["min-width: 0; min-height: 32px; margin-bottom: 12px; }", "min-width: 0; min-height: 320px; margin-bottom: 12px; }"]], RISK, [1440, 820]],
    ["a plan that is never fitted to a short pane", "assets/js/flows-desk.js", [["if (box.scrollHeight <= box.clientHeight + 1) break; n.hidden = true; }", "break; }"]], BOTH, [1024, 768]],
    ["a line's name cut off beside Sizing", "assets/css/flows-desk.css", [["  .dk-cov { display: none; }\n", ""]], RISK, [1440, 900]],
    ["a balance that keeps every column on a laptop", "assets/css/flows-desk.css", [["@container dk-list (max-width: 905px) {", "@container dk-list (max-width: 5px) {"]], BOTH, [1280, 800]],
    ["a short window that squeezes the desk", "assets/css/flows-desk.css", [["min-height: 720px; ", ""]], BOTH, [1366, 650]],
    ["a short tablet window that squeezes short calls", "assets/css/flows-desk.css", [["  .flows-body[data-flows-page=\"desk\"] .flows-main { min-height: 760px; }\n", ""]], SC, [900, 700]],
    ["a control row that leaves the symbols no room", "assets/css/flows-desk.css", [["  .dk-cap, .dk-terms-v { display: none; }\n", ""]], SC, [1200, 800]],
    ["a caption cut off beside its switch", "assets/css/flows-desk.css", [["  .dk-lim { display: none; }\n", ""]], BOTH, [900, 700]],
    ["a narrow desk whose name box leaves a dear price cut", "assets/css/flows-desk.css", [["  .dk-bar { column-gap: 8px; }\n  .dk .dk-find input { width: 80px; }\n", ""]], SC, [900, 700], dear(SC)],
    ["five facts in one row on the narrowest phone", "assets/css/flows-desk.css", [["  .dk-facts { display: grid; grid-template-columns: repeat(3, auto); justify-content: space-between; gap: 8px 12px; }\n", ""]], SC, [320, 568]],
    ["a ladder left as long as it was drawn", "assets/js/flows-desk.js", [["mods.best.append(ladder(view.pick.r));\n      fitPlan();\n", "mods.best.append(ladder(view.pick.r));\n"]], RISK, [1440, 900]],
    ["a chip's hidden words left to widen the page", "assets/css/flows-desk.css", [[".dk-chipw { position: relative; ", ".dk-chipw { "], [".dk-chips { position: relative; ", ".dk-chips { "]], RISK, [390, 844]],
    ["a chosen line's name that runs off a narrow picture", "assets/js/flows-lux-desk.js", [["fits = spots.filter(inside);", "fits = spots;"]], RISK.replace("d30", "any"), [320, 568]],
    ["the smile left under the frontier", "assets/css/flows-desk.css", [[".dk-grid[data-view=\"frontier\"] > #dkP-smile, .dk-grid[data-view=\"smile\"] > #dkP-frontier { display: none; }\n", ""]], RISK, [1440, 900], smiling],
    ["a phone that keeps the desk's columns", "assets/css/flows-desk.css", [["  .dk-four { grid-template-columns: minmax(0, 1fr); gap: 8px; }\n", "  .dk-four { grid-template-columns: repeat(4, 200px); gap: 8px; }\n"]], RISK, [390, 844]],
    ["a short call's premium laid over its ratio on a phone", "assets/css/flows-desk.css", [["  .dk-list .dk-row[data-strategy=\"sc\"]:not([data-ratio]) .dk-prem { display: block; }\n", "  .dk-list .dk-row[data-strategy=\"sc\"] .dk-prem { display: block; }\n"]], SC, [390, 844]],
    ["short calls that keep every column on a tablet", "assets/css/flows-desk.css", [["  .dk-list.is-sc :is(.dk-row, .dk-head) { grid-template-columns: 20px minmax(92px, 1fr) minmax(138px, 1fr) minmax(146px, 1.1fr) minmax(46px, 0.6fr) minmax(52px, 0.7fr) minmax(62px, 0.8fr) 16px 20px; }\n  .dk-list.is-sc :is(.dk-prem, .dk-collat, .dk-k span, [data-c=\"Premium\"], [data-c=\"Collateral\"]) { display: none; }\n", ""]], SC, [1024, 768]],
    ["a wide sheet on a phone", "assets/css/flows-lux-tools.css", [["{ width: 100vw; max-width: 100vw; margin: auto 0 0; }", "{ width: 1080px; max-width: none; margin: auto; }"]], BOTH, [390, 844]],
    ["terms that open in a corner", "assets/css/flows-lux-tools.css", [["max-height: calc(100dvh - 24px); margin: auto; padding: 0;", "max-height: calc(100dvh - 24px); margin: 0; padding: 0;"]], SC, [1440, 900]],
  ];
  let planted = 0;
  for (const [name, rel, edits, query, [w, h], world] of MUT) {
    let text = SRC(rel);
    for (const [from, to] of edits) {
      eq(text.split(from).length - 1, 1, `the planted build "${name}" applies exactly once`);
      text = text.replace(from, () => to);
    }
    if (!mine()) continue;
    const page = await openDesk(browser, { payloads: world || payloads(query), query, errors: [], viewport: { width: w, height: h },
      before: (p) => p.route(new RegExp("/" + rel.replace(/[.]/g, "\\.") + "(\\?.*)?$"), (r) => r.fulfill({ contentType: rel.endsWith(".css") ? "text/css" : "text/javascript", body: text })) });
    let bad = [];
    try { await ready(page, 1); bad = (await sweep(page, w)).bad; } catch (e) { bad = ["stopped: " + String(e.message).split("\n")[0]]; }
    ok(bad.length > 0, `PLANTED WRONG BUILD IS CAUGHT: ${name}`);
    if (process.env.SHOW) console.log(`  ${name}: ${bad.slice(0, 2).join("; ")}`);
    planted++;
    await page.close();
  }
  eq(errors, [], "no page error");
  console.log(`✓ flows-desk-onescreen${of > 1 ? ` (part ${at} of ${of})` : ""}: ${checks} assertions; ${planted} planted wrong builds here of ${MUT.length}`);
} finally {
  await browser.close();
}
