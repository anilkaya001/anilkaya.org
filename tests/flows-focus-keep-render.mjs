import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { ROOT, ORIGIN, pageHtml, serve } from "./lib/chart-page.mjs";

const KERNEL = fs.readFileSync(path.join(ROOT, "assets/js/flows-ui.js"), "utf8");
const KEEP = fs.readFileSync(path.join(ROOT, "assets/js/flows-focus-keep.js"), "utf8");
let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks++;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  checks++;
};

const HELPERS = `
window.T = {
  stage: document.getElementById("stage"),
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  async reset(html) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    await Promise.resolve();
    document.querySelectorAll("body > .bare").forEach((n) => n.remove());
    this.stage.innerHTML = html;
    window.scrollTo(0, 0);
  },
  async bare(html) {
    await this.reset("");
    const w = document.createElement("div");
    w.className = "bare";
    w.innerHTML = html;
    document.body.append(w);
    return w;
  },
  who() {
    const a = document.activeElement;
    if (!a || a === document.body) return null;
    return a.id || a.getAttribute("data-t") || a.getAttribute("aria-label") || (a.textContent || "").trim();
  },
  index() {
    const a = document.activeElement;
    return a && a !== document.body && a.parentElement ? Array.prototype.indexOf.call(a.parentElement.children, a) : -1;
  },
};`;

const patched = (src, edits) => {
  let out = src;
  for (const [from, to] of edits) {
    assert.equal(out.split(from).length, 2, "a planted build anchor must occur once: " + from.slice(0, 70));
    out = out.replace(from, () => to);
  }
  return out;
};

const open = async (browser, { keep = [], kernel = [] } = {}, prime = true) => {
  const ctx = await browser.newContext({ viewport: { width: 700, height: 500 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  await serve(page, pageHtml({ extra: `<script>${HELPERS}</script>` }));
  if (keep.length) await page.route("**/assets/js/flows-focus-keep.js*", (route) => route.fulfill({ contentType: "text/javascript", body: patched(KEEP, keep) }));
  if (kernel.length) await page.route("**/assets/js/flows-ui.js*", (route) => route.fulfill({ contentType: "text/javascript", body: patched(KERNEL, kernel) }));
  await page.goto(ORIGIN + "/chart");
  await page.waitForFunction(() => Boolean(window.FlowsUI && window.T), null, { timeout: 15000 });
  if (prime) {
    await page.evaluate(() => {
      const b = document.createElement("button");
      b.id = "primer";
      b.textContent = "primer";
      T.stage.append(b);
      b.focus();
    });
    await page.waitForFunction(() => document.documentElement.dataset.focusKeep === "on", null, { timeout: 15000 });
  }
  return { ctx, page, errors };
};

const ROW = (list) => list.map((t) => `<button data-t="${t}">${t}</button>`).join("");

const SCENARIOS = {
  lazy: async (page) => {
    const r = await page.evaluate(async () => {
      const count = () => document.querySelectorAll('script[src*="flows-focus-keep.js"]').length;
      return { before: count(), flag: document.documentElement.dataset.focusKeep || null };
    });
    eq(r, { before: 0, flag: null }, "nothing loads the keeper until something takes focus");
    await page.evaluate(() => { const b = document.createElement("button"); b.textContent = "x"; document.body.append(b); b.focus(); const c = document.createElement("button"); c.textContent = "y"; document.body.append(c); c.focus(); });
    await page.waitForFunction(() => document.documentElement.dataset.focusKeep === "on", null, { timeout: 15000 });
    eq(await page.evaluate(() => document.querySelectorAll('script[src*="flows-focus-keep.js"]').length), 1, "the first focus loads the keeper once and a second focus does not load it again");
  },

  byKey: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="byKey">A</button><button data-t="B">B</button><button data-t="C">C</button></div>`);
      const old = T.stage.querySelector('[data-t="B"]');
      old.focus();
      const lst = T.stage.querySelector("#lst");
      lst.innerHTML = '<button data-t="byKey">A</button><button data-t="B">B</button><button data-t="C">C</button>';
      await Promise.resolve();
      return { who: T.who(), fresh: document.activeElement !== old && document.activeElement.isConnected };
    });
    eq(r, { who: "B", fresh: true }, "a rebuilt list gives focus to the new button for the same key");
  },
  keyWithNewText: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="keyWithNewText">A 1.0</button><button data-t="B">B 1.0</button></div>`);
      T.stage.querySelector('[data-t="B"]').focus();
      T.stage.querySelector("#lst").innerHTML = '<button data-t="keyWithNewText">A 2.0</button><button data-t="B">B 2.0 up</button>';
      await Promise.resolve();
      return T.who();
    });
    eq(r, "B", "the key outlives a change of the button's text");
  },
  byLabel: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button aria-label="Open SPY"><i></i></button><button aria-label="Open QQQ"><i></i></button></div>`);
      T.stage.querySelector('[aria-label="Open QQQ"]').focus();
      T.stage.querySelector("#lst").innerHTML = '<button aria-label="Open SPY"><b></b></button><button aria-label="Open QQQ"><b></b></button>';
      await Promise.resolve();
      return T.who();
    });
    eq(r, "Open QQQ", "a button with no key is found again by its accessible name");
  },
  byText: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="box"><button>Retry</button><button>Cancel</button></div>`);
      T.stage.querySelectorAll("button")[0].focus();
      T.stage.querySelector("#box").innerHTML = "<button>Retry</button><button>Cancel</button>";
      await Promise.resolve();
      return T.who();
    });
    eq(r, "Retry", "a button with neither is found again by its text");
  },
  duplicates: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button aria-label="Open">x</button><button aria-label="Open">x</button><button aria-label="Open">x</button></div>`);
      T.stage.querySelectorAll("button")[1].focus();
      T.stage.querySelector("#lst").innerHTML = '<button aria-label="Open">x</button><button aria-label="Open">x</button><button aria-label="Open">x</button>';
      await Promise.resolve();
      return T.index();
    });
    eq(r, 1, "the second of three identical buttons is the one that gets focus back");
  },
  elsewhere: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="a"><button>Close</button></div><div id="b"><button>Close</button></div>`);
      T.stage.querySelector("#a button").focus();
      T.stage.querySelector("#a").innerHTML = "<span>gone</span>";
      await T.wait(700);
      return T.who();
    });
    eq(r, null, "a button of the same name in another container does not take focus");
  },
  removedContainer: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="main"><div id="dlg"><button>Close</button></div><section id="mod"><button>Close</button></section></div>`);
      T.stage.querySelector("#dlg button").focus();
      T.stage.querySelector("#dlg").remove();
      await T.wait(700);
      return T.who();
    });
    eq(r, null, "when the whole container is gone a button of the same name farther up does not take focus");
  },
  noHomeKeyless: async (page) => {
    const r = await page.evaluate(async () => {
      const w = await T.bare('<div class="w"><button>Close</button></div><section class="o"><button>Close</button></section>');
      w.querySelector(".w button").focus();
      w.querySelector(".w").remove();
      await T.wait(700);
      return T.who();
    });
    eq(r, null, "with no container of its own a control with no key is not guessed at");
  },
  noHomeKeyed: async (page) => {
    const r = await page.evaluate(async () => {
      const w = await T.bare('<div class="w"><button data-t="Z">Z</button></div><section class="o"><button data-t="Y">Y</button></section>');
      w.querySelector('[data-t="Z"]').focus();
      w.querySelector(".w").innerHTML = '<button data-t="Z">Z</button>';
      await Promise.resolve();
      return T.who();
    });
    eq(r, "Z", "with no container of its own a control with a key is still found by it");
  },
  mainIsNoHome: async (page) => {
    const r = await page.evaluate(async () => {
      const w = await T.bare('<main id="m"><div class="w"><button>Close</button></div><section><button>Close</button></section></main>');
      w.querySelector(".w button").focus();
      w.querySelector(".w").remove();
      await T.wait(700);
      return T.who();
    });
    eq(r, null, "the page's main region is too wide to count as the container a control sat in");
  },
  dialogClosed: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="host"><div role="dialog"><button>Close</button></div><button>Close</button></div>`);
      T.stage.querySelector('[role="dialog"] button').focus();
      T.stage.querySelector('[role="dialog"]').remove();
      await T.wait(700);
      return T.who();
    });
    eq(r, null, "a dialog that is removed is left to the page and its focus return, and a control of the same name beside it does not take focus");
  },
  dialogRepaint: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="host2"><div role="dialog"><button data-t="Q">Q</button></div></div>`);
      T.stage.querySelector('[data-t="Q"]').focus();
      T.stage.querySelector('[role="dialog"]').innerHTML = '<button data-t="Q">Q</button>';
      await Promise.resolve();
      return T.who();
    });
    eq(r, "Q", "a dialog that stays and repaints its content gets its focus back");
  },
  clickedAway: async (page) => {
    await page.evaluate(async () => { await T.reset('<div id="lst"><button data-t="clickedAway">A</button></div>'); T.stage.querySelector("button").focus(); });
    await page.mouse.click(2, 2);
    const r = await page.evaluate(async () => {
      const lost = T.who();
      T.stage.querySelector("#lst").innerHTML = '<button data-t="clickedAway">A</button>';
      await T.wait(300);
      return [lost, T.who()];
    });
    eq(r, [null, null], "a reader who clicked away does not get focus pulled back when the list repaints");
  },
  blurred: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="blurred">A</button></div>`);
      T.stage.querySelector("button").focus();
      document.activeElement.blur();
      await Promise.resolve();
      await T.wait(100);
      return T.who();
    });
    eq(r, null, "a page that blurs a control on purpose keeps it blurred");
  },
  pageMoves: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="pageMoves">A</button></div><button id="other">Other</button>`);
      T.stage.querySelector("#lst button").focus();
      T.stage.querySelector("#lst").innerHTML = '<button data-t="pageMoves">A</button>';
      document.getElementById("other").focus();
      await T.wait(200);
      return T.who();
    });
    eq(r, "other", "focus the page moved itself is left where the page put it");
  },
  lateRebuild: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="lateRebuild">A</button></div>`);
      T.stage.querySelector("button").focus();
      const lst = T.stage.querySelector("#lst");
      lst.replaceChildren();
      await T.wait(100);
      lst.innerHTML = '<button data-t="lateRebuild">A</button>';
      await T.wait(400);
      return T.who();
    });
    eq(r, "lateRebuild", "a list rebuilt a tenth of a second later still gets its focus back");
  },
  veryLate: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="veryLate">A</button></div>`);
      T.stage.querySelector("button").focus();
      const lst = T.stage.querySelector("#lst");
      lst.replaceChildren();
      await T.wait(1500);
      lst.innerHTML = '<button data-t="veryLate">A</button>';
      await T.wait(800);
      return T.who();
    });
    eq(r, null, "a list rebuilt after a second and a half no longer pulls focus");
  },
  keyStops: async (page) => {
    await page.evaluate(async () => { await T.reset(`<div id="lst"><button data-t="keyStops">A</button></div>`); T.stage.querySelector("button").focus(); window.__lst = T.stage.querySelector("#lst"); window.__lst.replaceChildren(); });
    await page.waitForTimeout(30);
    await page.keyboard.press("Shift");
    await page.evaluate(() => T.wait(80));
    await page.evaluate(() => { window.__lst.innerHTML = '<button data-t="keyStops">A</button>'; });
    await page.waitForTimeout(500);
    eq(await page.evaluate(() => T.who()), null, "a key pressed while the control is gone ends the wait for it");
  },
  loop: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="loop">A</button></div>`);
      const lst = T.stage.querySelector("#lst");
      let n = 0;
      lst.addEventListener("focusin", () => { if (n++ < 60) lst.innerHTML = '<button data-t="loop">A</button>'; });
      lst.querySelector("button").focus();
      await T.wait(1400);
      return n;
    });
    ok(r <= 5, `a page that repaints on every focus is met by at most three repairs a second, saw ${r} focus events`);
  },
  svg: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="plot"><svg width="200" height="80"><g tabindex="0" data-t="X"><circle cx="20" cy="20" r="8"/></g><g tabindex="0" data-t="Y"><circle cx="60" cy="20" r="8"/></g></svg></div>`);
      T.stage.querySelector('g[data-t="Y"]').focus();
      T.stage.querySelector("#plot").innerHTML = '<svg width="200" height="80"><g tabindex="0" data-t="X"><circle cx="30" cy="20" r="8"/></g><g tabindex="0" data-t="Y"><circle cx="70" cy="20" r="8"/></g></svg>';
      await Promise.resolve();
      return T.who();
    });
    eq(r, "Y", "a drawn mark with a tab stop gets its focus back");
  },
  hiddenTwin: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="hiddenTwin">A</button></div>`);
      T.stage.querySelector("button").focus();
      T.stage.querySelector("#lst").innerHTML = '<button data-t="hiddenTwin" style="display:none">A</button>';
      await T.wait(300);
      const only = T.who();
      await T.reset(`<div id="lst"><button data-t="hiddenTwin">A</button></div>`);
      T.stage.querySelector("button").focus();
      T.stage.querySelector("#lst").innerHTML = '<button data-t="hiddenTwin" style="display:none">A</button><button data-t="hiddenTwin">A</button>';
      await Promise.resolve();
      return [only, T.index()];
    });
    eq(r, [null, 1], "a twin that is not shown is passed over for the one that is");
  },
  disabledTwin: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="disabledTwin">A</button></div>`);
      T.stage.querySelector("button").focus();
      T.stage.querySelector("#lst").innerHTML = '<button data-t="disabledTwin" disabled>A</button><button data-t="disabledTwin">A</button>';
      await Promise.resolve();
      return T.index();
    });
    eq(r, 1, "a disabled twin is passed over for the one that can take focus");
  },
  inertTwin: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="lst"><button data-t="inertTwin">A</button></div>`);
      T.stage.querySelector("button").focus();
      T.stage.querySelector("#lst").innerHTML = '<div inert><button data-t="inertTwin">A</button></div><button data-t="inertTwin">A</button>';
      await Promise.resolve();
      const a = document.activeElement;
      return [T.who(), Boolean(a && a.closest("[inert]"))];
    });
    eq(r, ["inertTwin", false], "a twin inside an inert part is passed over for the one outside it");
  },
  inputById: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div id="form"><input id="q" value="spy"><button>Go</button></div>`);
      T.stage.querySelector("#q").focus();
      T.stage.querySelector("#form").innerHTML = '<input id="q" value="spy"><button>Go</button>';
      await Promise.resolve();
      return T.who();
    });
    eq(r, "q", "a text field is found again by its id");
  },
  noScroll: async (page) => {
    const r = await page.evaluate(async () => {
      await T.reset(`<div style="height:2400px"></div><div id="lst"><button data-t="noScroll">A</button></div>`);
      T.stage.querySelector("button").focus();
      window.scrollTo(0, 0);
      T.stage.querySelector("#lst").innerHTML = '<button data-t="noScroll">A</button>';
      await Promise.resolve();
      await T.wait(100);
      return [T.who(), window.scrollY];
    });
    eq(r, ["noScroll", 0], "focus comes back without scrolling the page");
  },
};

const PLANTS = [
  ["a keeper that never listens", { keep: [['on("focusout", lost);', ""]] }, ["byKey"]],
  ["a keeper that forgets the key but keeps the text", { keep: [["const IDENT = /^data-(t|k|id|key|v|view|tab|name|row|ticker|sym|day|pair|sector|side|ex|f)$/;", "const IDENT = /^data-never$/;"]] }, ["keyWithNewText"]],
  ["a keeper that takes the first of identical buttons", { keep: [["return list[Math.min(st.nth, list.length - 1)];", "return list[0];"]] }, ["duplicates"]],
  ["a keeper that searches the whole page", { keep: [["const home = top ? document.getElementById(top) : null;\n    if (top ? !home && pass > 0 : pass !== 0 && pass !== 2) return [];", "const home = null;"]] }, ["elsewhere"]],
  ["a keeper that climbs to a farther container", { keep: [["const top = st.homes[0];\n    const home = top ? document.getElementById(top) : null;", "const top = st.homes[0];\n    const home = st.homes.map((id) => document.getElementById(id)).find(Boolean) || null;"], ["if (top ? !home && pass > 0 : pass !== 0 && pass !== 2) return [];", "if (!home && pass > 2) return [];"]] }, ["removedContainer"]],
  ["a keeper that pulls focus back after a click", { keep: [["if (touched !== since || st.el.isConnected || (a && a !== document.body) || (st.modal && !st.modal.isConnected)) return;", "if (touched !== since || (a && a !== document.body) || (st.modal && !st.modal.isConnected)) return;"]] }, ["clickedAway", "blurred"]],
  ["a keeper that overrides focus the page moved", { keep: [["if (touched !== since || st.el.isConnected || (a && a !== document.body) || (st.modal && !st.modal.isConnected)) return;", "if (touched !== since || st.el.isConnected || (st.modal && !st.modal.isConnected)) return;"]] }, ["pageMoves"]],
  ["a keeper that gives up after the first look", { keep: [["const AGAIN = [16, 60, 140, 300, 600];", "const AGAIN = [];"]] }, ["lateRebuild"]],
  ["a keeper that waits for ever", { keep: [["const AGAIN = [16, 60, 140, 300, 600];", "const AGAIN = [16, 60, 140, 300, 600, 700, 1200, 2400];"]] }, ["veryLate"]],
  ["a keeper that ignores a key pressed meanwhile", { keep: [["if (touched !== since || st.el.isConnected", "if (st.el.isConnected"]] }, ["keyStops"]],
  ["a keeper with no limit on its repairs", { keep: [["if (given.filter((g) => g.k === st.key).length >= CAP) return;", ""]] }, ["loop"]],
  ["a keeper whose limit counts every control together", { keep: [["given.filter((g) => g.k === st.key).length >= CAP", "given.length >= 1"]] }, ["byKey", "lateRebuild"]],
  ["a keeper that focuses what is not shown", { keep: [["!el.disabled && el.getClientRects().length > 0 && !el.closest(\"[inert]\")", "!el.disabled && !el.closest(\"[inert]\")"]] }, ["hiddenTwin"]],
  ["a keeper that focuses a disabled control", { keep: [["!el.disabled && el.getClientRects().length > 0", "el.getClientRects().length > 0"]] }, ["disabledTwin"]],
  ["a keeper that focuses inside an inert part", { keep: [["&& !el.closest(\"[inert]\")", ""]] }, ["inertTwin"]],
  ["a keeper that scrolls to the control", { keep: [["to.focus({ preventScroll: true });", "to.focus();"]] }, ["noScroll"]],
  ["a keeper that takes the main region for a container", { keep: [['p.id && p.localName !== "main"', "p.id"]] }, ["mainIsNoHome"]],
  ["a keeper that guesses without a container", { keep: [["if (top ? !home && pass > 0 : pass !== 0 && pass !== 2) return [];", "if (top && !home && pass > 0) return [];"]] }, ["noHomeKeyless"]],
  ["a keeper that looks past a removed dialog", { keep: [[" || (st.modal && !st.modal.isConnected)", ""]] }, ["dialogClosed"]],
  ["a kernel that loads the keeper on every focus", { kernel: [["{ capture: true, once: true }", "{ capture: true }"]] }, ["lazy"]],
  ["a kernel that loads the keeper at once", { kernel: [["if (keepSrc) onDoc(\"focusin\", () => loadJs(keepSrc.replace(\"flows-ui.js\", \"flows-focus-keep.js\")).catch(() => {}), { capture: true, once: true });", "if (keepSrc) loadJs(keepSrc.replace(\"flows-ui.js\", \"flows-focus-keep.js\")).catch(() => {});"]] }, ["lazy"]],
];

const browser = await chromium.launch();
try {
  const first = await open(browser, {}, false);
  await SCENARIOS.lazy(first.page).catch((e) => { throw new Error(`lazy: ${e.message}`); });
  eq(first.errors, [], "no page error while the keeper loads");
  await first.ctx.close();

  const { ctx, page, errors } = await open(browser);
  for (const [name, run] of Object.entries(SCENARIOS)) {
    if (name !== "lazy") await run(page).catch((e) => { throw new Error(`${name}: ${e.message}`); });
  }
  eq(errors, [], "no page error");
  await ctx.close();

  for (const [name, patches, names] of PLANTS) {
    const planted = await open(browser, patches, !names.includes("lazy"));
    let caught = null;
    for (const scenario of names) {
      try {
        await SCENARIOS[scenario](planted.page);
      } catch (e) {
        caught = `${scenario}: ${String(e.message).split("\n")[0].slice(0, 90)}`;
        break;
      }
    }
    await planted.ctx.close();
    console.log(`  planted ${name}: ${caught || "NOT CAUGHT"}`);
    ok(caught !== null, `THE PLANTED WRONG BUILD "${name}" FAILS`);
  }
  console.log(`flows-focus-keep-render: ${checks} checks passed, ${PLANTS.length} planted wrong builds each failed`);
} finally {
  await browser.close();
}
