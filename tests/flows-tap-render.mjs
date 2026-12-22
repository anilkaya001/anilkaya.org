import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { launchOptions } from "./lib/browser.mjs";
import { ROOT, openScreen, worldOf } from "./lib/screen-page.mjs";
import { stripFaults, stripRead } from "./lib/shell-audit.mjs";
import { openShell } from "./lib/shell-world.mjs";

const KIT = "/assets/js/flows-lux.js", LUX = "/assets/css/flows-lux.css", RAIL = "/assets/js/flows-screen-rail.js", SOURCE = readFileSync(path.join(ROOT, KIT), "utf8"), WORLD = worldOf({ live: false });
const ONLY = process.env.TAP_ONLY ? new RegExp(process.env.TAP_ONLY) : null;
const SOON = 100;
let checks = 0;

{
  const listed = /const ACROSS = "([^"]+)";/.exec(SOURCE)[1].split(", "), found = [];
  for (const f of readdirSync(path.join(ROOT, "assets/css")).filter((x) => /^flows.*\.css$/.test(x))) {
    for (const m of readFileSync(path.join(ROOT, "assets/css", f), "utf8").matchAll(/([^{}]+)\{[^{}]*?touch-action:\s*([^;}]+)/g)) for (const q of m[1].split(/,(?![^(]*\))/)) found.push([f, q.trim(), m[2].trim()]);
  }
  const own = (q, name) => new RegExp(name.replace(/[.\\]/g, "\\$&") + "(?![\\w-])").test(q), left = [".fld-track input", ".mn-text"];
  const across = found.filter(([, , how]) => how.startsWith("pan-y")), none = found.filter(([, , how]) => how === "none");
  assert.ok(across.length > 12 && none.length > 8, "the sheets are read");
  assert.deepEqual(across.filter(([, q]) => ![...listed, ...left].some((name) => own(q, name))).map((x) => x.join(" ")), [], "every surface that keeps a sideways drag from the browser is held by the kit, but a native slider and words that scroll");
  assert.deepEqual([...listed, ...left].filter((name) => !across.some(([, q]) => own(q, name))), [], "and the kit names none that is gone");
  checks += 3;
}

const nap = (ms) => new Promise((done) => setTimeout(done, ms));
const watch = () => {
  const seen = (window.__seen = { moves: [], clicks: [], cancels: 0 });
  addEventListener("touchmove", (e) => seen.moves.push(e.defaultPrevented), { passive: true });
  addEventListener("pointercancel", () => { seen.cancels++; }, true);
  addEventListener("click", (e) => seen.clicks.push((e.target.closest("[id]") || e.target).id || e.target.className), true);
};
const probe = () => {
  const box = (css, ...kids) => { const el = document.createElement("div"); el.style.cssText = css; el.append(...kids); return el; };
  const strip = box("overflow-x:auto;width:300px;height:60px", box("width:1500px;height:60px")), words = box("overflow-y:auto;height:160px", box("height:1200px")), go = document.createElement("button"), slide = document.createElement("input");
  Object.assign(strip, { id: "tStrip" });
  Object.assign(words, { id: "tWords" });
  Object.assign(go, { id: "tGo", textContent: "Go" });
  Object.assign(slide, { id: "tSlide", type: "range", min: "0", max: "100", value: "50" });
  go.style.cssText = "display:block;width:200px;height:60px";
  slide.style.cssText = "display:block;width:300px;height:44px;margin:0";
  const stage = box("height:330px;background:#222;touch-action:pan-y pinch-zoom", strip, slide, box("height:200px")), kept = box("height:200px;background:#333;touch-action:none", words), all = box("position:fixed;inset:0;z-index:9999;background:#111", stage, kept, go);
  stage.className = "hm-stage";
  stage.lastChild.id = "tFree";
  document.body.append(all);
};

async function open(browser, patch, shell) {
  const files = {};
  for (const [file, pairs] of Object.entries(patch)) {
    files[file] = readFileSync(path.join(ROOT, file), "utf8");
    for (const [from, to] of pairs) { assert.ok(files[file].includes(from), "the plant applies: " + from); files[file] = files[file].replaceAll(from, to); }
  }
  const s = shell ? await openShell(browser, "/flows/long/", { size: shell, patch }) : await openScreen(browser, { world: WORLD, size: [390, 844], touch: true, files }), { page } = s, cdp = await s.ctx.newCDPSession(page);
  await page.evaluate(watch);
  const touch = (type, ...at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
  const drag = async ([x, y], [dx, dy], { steps = 8, gap = 12 } = {}) => {
    const sent = [touch("touchStart", [x, y])];
    for (let i = 1; i <= steps; i++) { await nap(gap); sent.push(touch("touchMove", [x + (dx * i) / steps, y + (dy * i) / steps])); }
    await Promise.all([...sent, touch("touchEnd")]);
  };
  const tap = async (at) => { await touch("touchStart", at); await touch("touchEnd"); await nap(120); };
  const at = (q, fx = 0.5, fy = 0.5) => page.evaluate(([q2, x, y]) => { const r = document.querySelector(q2).getBoundingClientRect(); return [r.left + r.width * x, r.top + r.height * y]; }, [q, fx, fy]);
  const seen = async () => page.evaluate(() => { const now = structuredClone(window.__seen); window.__seen.moves.length = window.__seen.clicks.length = 0; window.__seen.cancels = 0; return now; });
  const until = async (f, arg) => { await page.waitForFunction(f, arg, { timeout: 12000 }); };
  const sheet = async () => { await page.tap("#scMeas"); await until(() => document.getElementById("scSheet").open); await page.evaluate(() => document.querySelector('.sc-m[data-k="chg"]').scrollIntoView({ block: "center" })); await nap(350); await seen(); };
  const surfaces = async () => { await page.evaluate(probe); await nap(400); await seen(); };
  return { s, page, touch, drag, tap, at, seen, until, sheet, surfaces };
}

const ROW = (n) => `#scRows tr[aria-rowindex="${n}"]`;
const opened = (page) => page.evaluate(() => [document.getElementById("scSheet").open, (document.getElementById("scPkT") || {}).textContent]);
const consumed = (got, must, what) => { must(got.moves.length > 0 && got.moves.every(Boolean), `${what}: ${got.moves.filter(Boolean).length} of ${got.moves.length} moves were the page's`); must(got.cancels === 0, `${what}: the browser took the drag`); };

const SHEETS = {
  menu: ["#fxSideBtn", ".fx-side", "nav a", 35],
  popover: ["#fxFresh", ".ui-pop", ".ui-pop-x"],
  dialog: ['.fx-bar .fx-mem[data-member-open="list"]', "#fmList", ".fm-x"],
  neuron: [".orc-orb", ".orc-sheet", ".orc-close"],
  ask: ["#fxTabAsk", ".ak-dock-panel", ".ak-dock-close"],
};
const stands = (q) => { const e = document.querySelector(q), r = e && e.getBoundingClientRect(); return Boolean(r && r.height > 60 && r.top < innerHeight - 60 && e.checkVisibility({ visibilityProperty: true })); };

const pulled = ([opener, host, button, deep]) => async ({ page, drag, tap, at, seen, until }, must) => {
  await page.locator(opener).filter({ visible: true }).first().tap();
  await until(stands, host);
  await nap(400);
  await page.evaluate(() => addEventListener("click", (e) => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true));
  for (const f of stripFaults(await page.evaluate(stripRead, [host, deep]))) must(false, f);
  const [x, y] = await at(`${host} ${button}`);
  await seen();
  await drag([x, y], [0, 240]);
  await nap(500);
  if (!(await page.evaluate(stands, host))) { must(false, "a drag that starts on its button closes it"); return; }
  must((await seen()).clicks.length === 0, "and is taken for a press");
  const [mid, top] = await at(host, 0.5, 0);
  await drag([mid, top + 8], [0, 240]);
  const got = await seen();
  await nap(SOON);
  consumed(got, must, "the drawn bar pulled down");
  if (await page.evaluate(stands, host)) { must(false, "the pull leaves it open"); return; }
  await tap([195, 420]);
  must((await seen()).clicks.length === 1, "the tap after it is not heard");
  await nap(500);
  must(await page.evaluate((q) => { const e = document.querySelector(q); return !e || !e.style.translate; }, host), "it keeps the place it was let go at");
};

const STEPS = {
  async sheet({ page, drag, tap, at, seen, until, sheet }, must) {
    const row = await at(ROW(3)), name = await page.locator(ROW(3) + " .sc-tk").textContent();
    await sheet();
    for (const f of stripFaults(await page.evaluate(stripRead, ["#scSheet"]))) must(false, f);
    await drag(await at(".sc-sh", 0.3), [0, 240]);
    const got = await seen();
    await until(() => !document.getElementById("scSheet").open);
    await nap(SOON);
    await tap(row);
    consumed(got, must, "a sheet flicked shut");
    must((await seen()).clicks.length === 1, "the tap after it is not heard");
    must(JSON.stringify(await opened(page)) === JSON.stringify([true, name]), `the row under it does not open: ${await opened(page)}`);
  },
  async look({ page, drag, tap, at, seen, until }, must) {
    const row = await at(ROW(4)), name = await page.locator(ROW(4) + " .sc-tk").textContent();
    for (const from of ["#scCount", ROW(2)]) {
      if (await page.evaluate(() => document.getElementById("scSheet").open)) { await page.tap("#scSheetX"); await nap(350); }
      await tap(await at(from));
      await until(() => document.getElementById("scSheet").open);
      await nap(350);
      for (const f of stripFaults(await page.evaluate(stripRead, ["#scSheet"]))) must(false, `opened by ${from}: ${f}`);
    }
    await seen();
    await drag(await at(".sc-ph", 0.6), [0, 240]);
    const got = await seen();
    await until(() => !document.getElementById("scSheet").open);
    await nap(SOON);
    await tap(row);
    consumed(got, must, "the quick look flicked away");
    must(JSON.stringify(await opened(page)) === JSON.stringify([true, name]), `the next name does not open: ${await opened(page)}`);
  },
  async canvas({ page, drag, tap, at, seen, until }, must) {
    await page.tap("#scMap");
    await until(() => { const c = document.querySelector(".sc-plot canvas"); return c && c.getBoundingClientRect().height > 100 && c.width > 100; });
    await nap(400);
    await seen();
    await drag(await at(".sc-plot canvas", 0.75, 0.35), [-190, 90]);
    const got = await seen();
    await nap(SOON);
    await tap(await at("#scMap"));
    consumed(got, must, "a box drawn on the scatter");
    must((await seen()).clicks.length === 1, "the tap after it is not heard");
    must(await page.evaluate(() => document.getElementById("scMap").getAttribute("aria-pressed")) === "false", "the button under it does nothing");
  },
  async histogram({ page, drag, tap, at, seen, sheet }, must) {
    await sheet();
    await drag(await at('.sc-m[data-k="chg"] .sc-h', 0.25), [150, 6]);
    const got = await seen();
    await nap(SOON);
    await tap(await at("#scSheetX"));
    consumed(got, must, "a brush across a histogram");
    must((await opened(page))[0] === false, "the cross after it does not close the sheet");
    must(await page.evaluate(() => document.querySelectorAll(".sc-chip").length) === 1, "the brush did not set its filter");
  },
  async updown({ page, drag, at, seen, sheet, until }, must) {
    await sheet();
    const q = '.sc-m[data-k="chg"]', where = () => page.evaluate((css) => { let n = document.querySelector(css); while (n && !(n.scrollHeight > n.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement; n.id = "tList"; return n.scrollTop; }, q);
    for (const busy of [0, 320, 320, 320]) {
      await page.evaluate((css) => document.querySelector(css).scrollIntoView({ block: "center" }), q);
      await nap(200);
      const was = await where(), from = await at(q + " .sc-h"), what = busy ? "on a page that is busy: " : "";
      await seen();
      if (busy) { await page.evaluate((ms) => { setTimeout(() => { const t = performance.now(); while (performance.now() - t < ms); }, 15); }, busy); await nap(25); }
      await drag(from, [8, -200], { steps: 12, gap: 14 });
      const moved = await until((y) => document.getElementById("tList").scrollTop > y + 60, was).then(() => true, () => false);
      await nap(300);
      must((await seen()).moves.every((x) => !x), what + "up and down over a histogram is held as well");
      must(moved, `${what}the list of measures does not scroll under the finger: ${was} to ${await where()}`);
      must(await page.evaluate(() => document.querySelectorAll(".sc-chip").length) === 0, what + "a swipe up over a histogram sets a filter");
    }
  },
  async nudge({ page, touch, at, sheet }, must) {
    await sheet();
    const [x, y] = await at("#scSheetX");
    await touch("touchStart", [x, y]);
    await touch("touchMove", [x + 2, y + 2]);
    await touch("touchEnd");
    await nap(150);
    must((await opened(page))[0] === false, "a tap that trembles is no longer a tap");
  },
  async swipe({ drag, tap, at, seen, surfaces }, must) {
    await surfaces();
    await drag(await at("#tFree", 0.8), [-180, 5]);
    const got = await seen();
    await nap(SOON);
    await tap(await at("#tGo"));
    consumed(got, must, "a sideways swipe on a stage");
    must((await seen()).clicks.join() === "tGo", "the tap after it is not heard");
  },
  async strip({ page, drag, at, seen, surfaces }, must) {
    await surfaces();
    await drag(await at("#tStrip", 0.8), [-200, 3]);
    await nap(300);
    must((await seen()).moves.every((x) => !x) && (await page.evaluate(() => document.getElementById("tStrip").scrollLeft)) > 60, "a strip inside a stage no longer scrolls");
    await drag(await at("#tWords"), [3, -110]);
    await nap(300);
    must((await page.evaluate(() => document.getElementById("tWords").scrollTop)) > 40, "nor do words inside a held surface");
  },
  async slider({ page, drag, at, surfaces }, must) {
    await surfaces();
    const value = () => page.evaluate(() => Number(document.getElementById("tSlide").value));
    await drag(await at("#tSlide"), [90, 2]);
    await nap(200);
    const once = await value();
    await drag(await at("#tSlide", 0.8), [-180, 2]);
    await nap(200);
    must(once > 65 && (await value()) < 35, `a slider follows the finger no more: ${once}, then ${await value()}`);
  },
  async pinch({ touch, at, seen, surfaces }, must) {
    await surfaces();
    const [x, y] = await at("#tFree");
    await touch("touchStart", [x - 20, y]);
    await touch("touchStart", [x - 20, y], [x + 20, y]);
    for (let i = 1; i <= 8; i++) { await touch("touchMove", [x - 20 - i * 12, y], [x + 20 + i * 12, y]); await nap(12); }
    await touch("touchEnd");
    const got = await seen();
    must(got.moves.length > 0 && got.moves.every((m) => !m), `two fingers on a stage are held: ${got.moves.filter(Boolean).length} of ${got.moves.length}`);
  },
  ...Object.fromEntries(Object.entries(SHEETS).map(([name, sheet]) => [name, pulled(sheet)])),
  async short({ page, until }, must) {
    await page.tap("#fxSideBtn");
    await until(stands, ".fx-side");
    await nap(400);
    for (const down of [0, 30]) {
      const at = await page.evaluate((y) => { const list = document.querySelector(".flows-rail"); list.scrollTop = y; return list.scrollTop; }, down);
      must(at === down, `the menu's list does not scroll on a short phone: ${at}`);
      for (const f of stripFaults(await page.evaluate(stripRead, [".fx-side", down ? 20 : 35]))) must(false, `its list ${down} px down: ${f}`);
    }
  },
};

async function run(browser, name, patch = {}) {
  const bad = [], must = (ok, what) => { checks++; if (!ok) bad.push(`${name}: ${what}`); }, h = await open(browser, patch, name === "short" ? [390, 664] : name in SHEETS && "m");
  try { await STEPS[name](h, must); if (!Object.keys(patch).length) must(h.s.errors.length === 0, "the page threw " + h.s.errors[0]); } catch (e) { bad.push(`${name}: broke, ${String(e.message).split("\n")[0]}`); }
  await h.s.ctx.close();
  return bad;
}

const PLANTS = [
  ["the finger's own spot is not held", { [KIT]: [["    holdTouch(on);\n", ""]] }, ["sheet", "look", "canvas", "dialog"]],
  ["no surface is held ahead of the finger", { [KIT]: [[" document.querySelectorAll(ACROSS).forEach(holdTouch);", ""]] }, ["histogram", "swipe"]],
  ["the swipe that scrolls is held too", { [KIT]: [['touch.way = !b && x > y && "none"', 'touch.way = !b && "none"']] }, ["updown"]],
  ["the brush begins on any move sideways", { [RAIL]: [['e.pointerType === "touch" ? Math.abs(e.clientY - drag.y) : 0', "0"]] }, ["updown"]],
  ["two fingers are held", { [KIT]: [['!b && x > y', "x > y"]] }, ["pinch"]],
  ["a slider is held", { [KIT]: [['on.matches("input") ? "" : "auto"', '"auto"']] }, ["slider"]],
  ["a strip that scrolls is held", { [KIT]: [["!/auto|scroll/.test(c.overflow) && el.parentElement", "el.parentElement"]] }, ["strip"]],
  ["the sheets no longer keep the strip under their bar", { [LUX]: [["touch-action: none;", ""]] }, ["menu", "popover", "dialog"]],
  ["the menu's strip lies over its list", { [LUX]: [["z-index: -1; height: 35px;", "z-index: 1; height: 35px;"]] }, ["short"]],
  ["the bar stops the finger", { [LUX]: [[" background: var(--fill-1); pointer-events: none; }", " background: var(--fill-1); }"]] }, ["dialog"]],
  ["a pull may start on a button", { [KIT]: [['!on.closest("button, a, input, select, textarea") && ', ""]] }, ["dialog"]],
];

const browser = await chromium.launch(launchOptions());
try {
  for (const name of Object.keys(STEPS).filter((n) => !ONLY || ONLY.test(n))) assert.deepEqual(await run(browser, name), [], "a quick drag costs no tap");
  for (const [title, patch, steps] of PLANTS) for (const name of steps.filter((n) => !ONLY || ONLY.test(n) || ONLY.test(title))) {
    const bad = await run(browser, name, patch);
    assert.ok(bad.length && !bad.some((x) => /broke/.test(x)), `PLANTED, "${title}" must fail ${name} by its own check: ${bad.join("; ") || "it passed"}`);
    checks++;
  }
} finally { await browser.close(); }
console.log(`✓ flows-tap-render: ${checks} checks, ${Object.keys(STEPS).length} kinds of drag on a phone and ${PLANTS.length} planted builds`);
