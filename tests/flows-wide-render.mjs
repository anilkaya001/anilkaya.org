import assert from "node:assert/strict";
import * as PAGES from "../shared/flows-pages.js";
import { chromium } from "playwright";
import { SPECS, mount, dropEmit } from "./lib/page-world.mjs";
import { audit } from "./lib/design2-audit.mjs";
import { COVER, EMPTY, GUTTER, MODULES, faultsOf, wideRead } from "./lib/wide-audit.mjs";

const ONLY = process.env.WIDE_ONLY ? new RegExp(process.env.WIDE_ONLY) : null;
const on = (name) => !ONLY || ONLY.test(name);
const started = Date.now();
let checks = 0;
const REPORT = process.env.WIDE_REPORT === "1";
const ok = (cond, msg) => { checks++; if (REPORT) { if (!cond) console.log("  FAIL " + msg.slice(0, 260)); return; } assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; if (REPORT) { try { assert.deepStrictEqual(a, b); } catch { console.log("  FAIL " + msg.slice(0, 120) + "\n    " + JSON.stringify(a).slice(0, 1500)); } return; } assert.deepStrictEqual(a, b, msg); };

const WIDE = [2560, 1440], DESK = [1440, 820];
const ARGS = { username: "anilkaya", owner: true, research: true, scenes: true, net: true, design: true };
const MARKET_TABS = ["floor", "session", "tide", "sectors", "indices", "voldesk", "network", "extremes", "relations", "prints", "context"];
const PENDING = Object.freeze({});

const DRAWN = Object.freeze({ ticker: ".ftg-cb .lx-plot > svg", overview: ".hx-b svg" });

const spec = (id) => SPECS.find((s) => s.id === id);
const render = (s) => PAGES.designShell(String(PAGES[s.fn]({ ...ARGS, ...(s.args || {}) })), true);

async function open(browser, s, [width, height], { hash = "", patch = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await mount(page, render(s), s.url + hash, patch, null);
  await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready.then(() => null) : null));
  if (DRAWN[s.id]) await page.waitForFunction((sel) => document.querySelectorAll(sel).length >= 3, DRAWN[s.id], { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(900);
  return { ctx, page, errors };
}

function screenFaults(m, errors) {
  const bad = [];
  if (m.design !== "2") bad.push("no data-design on the body");
  if (m.sw > m.iw) bad.push(`horizontal scroll of ${m.sw - m.iw} px`);
  if (m.sh > m.ih + 1) bad.push(`page scroll of ${m.sh - m.ih} px`);
  if (m.clipped.length) bad.push(`clipped: ${m.clipped.slice(0, 3).join(" | ")}`);
  if (errors.length) bad.push(`page error: ${errors[0]}`);
  return bad;
}

async function judge(browser, s, { hash = "", patch = null, desk = true } = {}) {
  const wide = await open(browser, s, WIDE, { hash, patch });
  try {
    let m = await wide.page.evaluate(audit);
    for (let n = 0; n < 5 && m.clipped.length; n++) { await wide.page.waitForTimeout(250); m = await wide.page.evaluate(audit); }
    const read = await wide.page.evaluate(wideRead, { modules: MODULES, gutter: GUTTER });
    let was = null;
    if (desk) {
      const small = await open(browser, s, DESK, { hash });
      try { was = await small.page.evaluate(wideRead, { modules: MODULES, gutter: GUTTER }); } finally { await small.ctx.close(); }
    }
    return { faults: [...screenFaults(m, wide.errors), ...faultsOf(read, was)], read, was };
  } finally {
    await wide.ctx.close();
  }
}

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
try {
  const seen = { lists: 0, charts: 0, pages: 0 };
  const tally = (got) => { seen.pages++; seen.lists += got.read.lists.filter((l) => l.rows > 0).length; seen.charts += got.read.charts.length; };
  if (on("home")) {
    const got = await judge(browser, spec("overview"));
    tally(got);
    eq(got.faults, [], `HOME AT 2560x1440 holds one screen and spends it: no scroll, nothing cut, modules over ${COVER * 100}% of the content area (${(got.read.cover * 100).toFixed(1)}%), no list cut with room for another row or shorter than at 1440x820, no chart leaving more than ${EMPTY * 100}% of its box empty`);
    const rows = Object.fromEntries(got.read.lists.map((l) => [l.id, l.rows])), small = Object.fromEntries(got.was.lists.map((l) => [l.id, l.rows]));
    ok(rows.hmBull > small.hmBull && rows.hmBear > small.hmBear, `the boards show more rows than at 1440x820 (${rows.hmBull} and ${rows.hmBear} against ${small.hmBull} and ${small.hmBear})`);
    ok(!("hmAlerts" in rows), "and Home carries no Alerts tile under the switch");
    ok(rows.hmNews >= 3, `Headlines is a list at this size (${rows.hmNews} rows under the lead)`);
  }
  if (on("ticker")) {
    const got = await judge(browser, spec("ticker"));
    tally(got);
    eq(got.faults, [], `A NAME'S PAGE AT 2560x1440 holds one screen and spends it (modules over ${(got.read.cover * 100).toFixed(1)}% of the content area)`);
    const cards = got.read.charts.filter((c) => c.id.startsWith("#ftgc-"));
    ok(cards.length >= 3 && cards.every((c) => c.fill > 0.99), `the glance cards' charts are drawn at their own size (${cards.map((c) => c.w + "x" + c.h).join(", ")})`);
  }
  const held = [];
  for (const tab of MARKET_TABS) {
    if (!on("market") && !on("market-" + tab)) continue;
    const got = await judge(browser, spec("market"), { hash: "#view=" + tab });
    tally(got);
    if (PENDING[tab]) {
      ok(got.faults.length > 0, `Market's ${tab} tab is listed as pending (${PENDING[tab]}) and passes: take it off the list`);
      held.push(`${tab}: ${got.faults[0]}`);
      continue;
    }
    eq(got.faults, [], `MARKET'S ${tab.toUpperCase()} TAB AT 2560x1440 holds one screen and spends it (modules over ${(got.read.cover * 100).toFixed(1)}% of the content area)`);
  }
  if (held.length) console.log("    pending at 2560x1440, held to still fail:\n      " + held.join("\n      "));
  if (!ONLY) ok(seen.pages === 2 + MARKET_TABS.length && seen.lists >= 10 && seen.charts >= 20, `${seen.pages} screens were read: ${seen.lists} lists and ${seen.charts} charts`);

  if (on("planted")) {
    const LUX = "/assets/css/flows-lux.css", HOOK = '.flows-body[data-lux="1"] .lx-halo { pointer-events: none; }';
    const wrong = [
      ["a centred 1440 column", "ticker", "", { [LUX]: [[HOOK, HOOK + ' .flows-body[data-lux="1"][data-flows-page="ticker"] .flows-main > * { max-width: 1440px !important; margin-inline: auto !important; }']] }, /MODULES COVER/],
      ["a list cut at the 1440 row count", "overview", "", { "/assets/js/flows-lux-table.js": [["rowsThatFit(H, hh, rh, sorted.length));", "rowsThatFit(H, hh, rh, sorted.length), 6);"]] }, /A LIST SHOWS \d+ OF \d+/],
      ["a strip of markets left out of the room it takes", "overview", "", { "/assets/js/flows-lux-home.js": [["  function strip() {", "  function strip() { $(\"hmStrip\").style.visibility = \"hidden\"; return;"]] }, /AN EMPTY BAND/],
      ["a picture drawn for a box narrower than its own", "ticker", "", { "/assets/js/flows-lux.js": [["paint(host, W, H);", "paint(host, Math.round(W * 0.6), H);"]] }, /A CHART LEAVES \d+% OF ITS BOX EMPTY/],
      ["a chart held at its old height", "overview", "", { "/assets/css/flows-lux-home.css": [[".hx-vol-p { flex: 1; min-height: 0; }", ".hx-vol-p { flex: none; height: 90px; }"]] }, /A CHART'S MODULE IS \d+% EMPTY/],
    ];
    for (const [name, id, hash, patch, want] of wrong.filter(([title]) => !process.env.WIDE_PLANT || title.includes(process.env.WIDE_PLANT))) {
      const got = await judge(browser, spec(id), { hash, patch, desk: false });
      ok(got.faults.some((f) => want.test(f)), `PLANTED WRONG BUILD FAILS: ${name} (${got.faults.find((f) => want.test(f)) || got.faults[0] || "nothing was reported"})`);
    }
  }
} finally {
  await browser.close();
  dropEmit();
}
console.log(`✓ flows-wide-render: ${checks} assertions — Home, a name's page and every Market tab at 2560x1440 from the dry-run emit: one screen with no scroll and nothing cut, modules over nine tenths of the content area, no list cut with room for another row or shorter than at 1440x820, no chart leaving more than 15% of its box empty, and the planted wrong builds that each fail (${Math.round((Date.now() - started) / 1000)} s)`);
