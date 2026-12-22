import assert from "node:assert/strict";
import * as BENCH from "./lib/bench-world.mjs";
import { launch, open, settle, waitOracle, harnessHtml } from "./lib/oracle-world.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const HOME_BODY = `
<header class="flows-head hm-head" data-fx-hero><h1 id="fxTitle">Session</h1></header>
<p class="visually-hidden" id="flowsStatus" role="status"></p>
<div id="stub-focus"><button id="before" type="button">A control behind the sheet</button></div>`;
const PENDING_TOP = { v: 1, session: "2026-10-16", generatedAt: null, items: [], status: "pending" };
const EMPTY_TOP = { v: 1, session: "2026-10-16", generatedAt: "2026-10-16T21:52:00Z", items: [], status: "ok" };
const homeHtml = () => harnessHtml({ slug: "overview", body: HOME_BODY, active: "overview" });

async function boot(browser, o = {}) {
  const w = await open(browser, { url: "/flows/", slug: "overview", html: homeHtml(), records: {}, ...o });
  await waitOracle(w.page);
  await settle(w.page, 600);
  const read = () => w.page.evaluate(() => { const el = document.getElementById("orcHome"); return !el || el.dataset.state !== "idle"; });
  for (let i = 0; i < 40 && !(await read()); i++) await settle(w.page, 200);
  return w;
}

async function sheetText(page) {
  await page.click("#fxOracle .orc-orb");
  await settle(page, 400);
  const text = await page.evaluate(() => {
    const s = document.querySelector("#fxOracle .orc-sheet");
    const sec = (label) => { const n = s.querySelector(`[aria-label="${label}"]`); return n ? n.textContent : null; };
    return { now: s.querySelector(".orc-sub").textContent, live: sec("Right now"), top: sec("Strongest calls") };
  });
  await page.keyboard.press("Escape");
  await settle(page, 300);
  return text;
}

const browser = await launch();
try {
  {
    const w = await boot(browser, { topBody: PENDING_TOP });
    const home = await w.page.evaluate(() => { const el = document.getElementById("orcHome"); return { state: el.dataset.state, text: el.textContent }; });
    eq(home.state, "absent", "AN ORACLE RANKING THAT IS STILL PENDING IS RESTING ON HOME, not a ranking with nothing in it");
    ok(/Resting\. No view is published yet\./.test(home.text), `and Home says no view is published (${home.text})`);
    ok(!/clears the bar/.test(home.text), "never that no call cleared the bar, which claims an evaluation that never ran");
    const sheet = await sheetText(w.page);
    ok(/Neuron is resting\. No view is published yet\./.test(sheet.top), `the sheet's strongest calls say the same (${sheet.top})`);
    ok(!/tonight/.test(sheet.top + home.text), "and nothing says tonight");
    eq(w.state.oracle, "ok", "the route answered 200, so the resting state comes from the body's own pending status");
    await w.close();
  }

  {
    const w = await boot(browser, { topBody: EMPTY_TOP });
    const home = await w.page.evaluate(() => { const el = document.getElementById("orcHome"); return { state: el.dataset.state, text: el.textContent }; });
    eq(home.state, "ok", "A PUBLISHED RANKING WITH NO ITEM IS A REAL EVALUATION");
    ok(/No call clears the bar for the Oct 16 session\./.test(home.text), `and it names the session it was made for, not tonight (${home.text})`);
    const sheet = await sheetText(w.page);
    ok(/No call clears the bar for the Oct 16 session\./.test(sheet.top), `in the sheet too (${sheet.top})`);
    await w.close();
  }

  {
    const w = await boot(browser, { topBody: EMPTY_TOP, rt: false, time: "2026-10-14T15:30:00Z" });
    const sheet = await sheetText(w.page);
    eq(sheet.now, "Not watching flow on this page", "IN THE REGULAR SESSION WITH NO FLOW STREAM ON HOME, THE LINE UNDER THE TITLE SAYS SO");
    eq(sheet.live, null, "in that one line, with no block of excuses under it");
    await w.close();
  }

  {
    const w = await boot(browser, { topBody: EMPTY_TOP, rt: false, time: "2026-10-14T15:30:00Z", url: "/flows/rotation/", slug: "rotation", html: harnessHtml({ slug: "rotation", body: HOME_BODY, active: "rotation" }) });
    const sheet = await sheetText(w.page);
    eq([sheet.now, sheet.live], ["Not watching flow on this page", null], "ON A PAGE THAT STREAMS NO FLOW IT SAYS THE SAME, ONCE");
    await w.close();
  }

  {
    const w = await boot(browser, { topBody: EMPTY_TOP, rt: false, time: "2026-10-17T15:30:00Z" });
    const sheet = await sheetText(w.page);
    eq([sheet.now, sheet.live], ["The session is closed", null], "ON A SATURDAY IT SAYS THE SESSION IS CLOSED");
    await w.close();
  }

  {
    const w = await open(browser, { url: "/flows/unusual/", topBody: EMPTY_TOP, records: {}, time: "2026-10-14T15:30:00Z" });
    await waitOracle(w.page);
    await w.page.evaluate(() => { window.__flState = { state: "stale" }; });
    await settle(w.page, 400);
    const sheet = await sheetText(w.page);
    eq(sheet.now, "The flow feed is not live", "ON THE FLOW PAGE, WHICH STREAMS FLOW, A FEED THAT IS NOT LIVE IS SAID AS SUCH");
    await w.page.evaluate(() => { window.__flState = { state: "live" }; });
    await settle(w.page, 400);
    const live = await sheetText(w.page);
    eq([live.now, live.live], ["Watching flow live, nothing past its bar", null], "and a live feed is watched, said once");
    await w.close();
  }

  const boards = BENCH.build({ seed: 4 });
  for (const size of ["wide", "desk", "phone"]) {
    for (const side of ["long", "short"]) {
      const v = await BENCH.openPage(browser, boards, `/flows/${side}/`, { size, env: { FLOWS_ORACLE: "on" } });
      await v.page.waitForFunction(() => document.querySelector("#bdBody").dataset.state === "ready" && document.querySelectorAll("#bdBody .lx-tb .lx-tr").length >= 3 && document.querySelector("#fxOracle .orc-orb"), null, { timeout: 20000 });
      await v.page.waitForTimeout(900);
      const g = await v.page.evaluate(() => {
        const orb = document.querySelector("#fxOracle .orc-orb").getBoundingClientRect();
        const hit = (b) => b.bottom > orb.top && b.top < orb.bottom && b.right > orb.left && b.left < orb.right;
        const cells = [...document.querySelectorAll("#bdBody .lx-tb .lx-tr .lx-tc")].filter((c) => c.offsetWidth > 0 && c.textContent.trim());
        return { rows: document.querySelectorAll("#bdBody .lx-tb .lx-tr").length, orb: Math.round(orb.width), covered: cells.filter((c) => hit(c.getBoundingClientRect())).map((c) => c.textContent.trim().slice(0, 16)) };
      });
      ok(g.rows >= 3 && g.orb >= 40, `the ${side} board draws its rows and the orb at ${size} (${g.rows}, ${g.orb})`);
      eq(g.covered, [], `THE ORB COVERS NO FIGURE OF A VISIBLE BOARD ROW at ${size} on ${side}`);
      await v.done();
    }
  }
} finally {
  await browser.close();
}

console.log(`flows-oracle-home-render: ${checks} checks passed`);
