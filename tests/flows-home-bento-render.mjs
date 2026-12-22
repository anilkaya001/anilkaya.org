import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as PAGES from "../shared/flows-pages.js";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";

const ONLY = process.env.BENTO_ONLY ? new RegExp(process.env.BENTO_ONLY) : null;
const on = (name) => !ONLY || ONLY.test(name);
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };

const FRAME = [1672, 941];
const PICTURE = {
  hmHero: [13, 105, 593, 406],
  hmKpiBias: [14, 416, 205, 486],
  hmKpiBreadth: [215, 416, 399, 486],
  hmKpiPc: [409, 416, 594, 486],
  hmVerdict: [605, 105, 981, 223],
  hmNews: [605, 233, 981, 486],
  hmNet: [993, 105, 1660, 486],
  hmBull: [13, 499, 506, 724],
  hmBear: [517, 499, 1041, 724],
  hmLeaders: [1052, 499, 1660, 724],
  hmLean: [13, 737, 508, 910],
  hmMetals: [518, 737, 738, 910],
  hmVol: [749, 737, 966, 910],
  hmChg: [977, 737, 1212, 910],
  hmEvents: [1223, 737, 1450, 910],
  hmWatch: [1460, 737, 1660, 910],
};
const ORDER = ["hmHero", "hmKpis", "hmVerdict", "hmNews", "hmNet", "hmBull", "hmBear", "hmLeaders", "hmLean", "hmMetals", "hmVol", "hmChg", "hmEvents", "hmWatch"];
const SIZES = [[1672, 941], [1920, 1080], [2560, 1440]];
const TOL = 0.01;
const EDGES = ["left", "top", "right", "bottom"];
const HOME = "/assets/css/flows-lux-home.css", PAINT = "/assets/js/flows-lux-home.js";

const settle = async (page) => {
  await page.waitForFunction(() => Boolean(document.getElementById("hmStage") && document.getElementById("hmStage").dataset.fit), null, { timeout: 15000 });
  await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready.then(() => null) : null));
  await page.waitForTimeout(700);
};

const read = (page) => page.evaluate((ids) => {
  const W = innerWidth, H = innerHeight, rects = {};
  for (const id of ids) {
    const e = document.getElementById(id);
    const b = e && e.getClientRects().length ? e.getBoundingClientRect() : null;
    rects[id] = b ? [b.left / W, b.top / H, b.right / W, b.bottom / H] : null;
  }
  const stage = document.getElementById("hmStage");
  return {
    rects, fit: stage.dataset.fit,
    kids: [...stage.children].filter((e) => e.tagName !== "I" && getComputedStyle(e).display !== "none").map((e) => e.id),
    scroll: [document.documentElement.scrollWidth - W, document.documentElement.scrollHeight - H],
  };
}, Object.keys(PICTURE));

function faults(m) {
  const out = [];
  if (JSON.stringify(m.kids) !== JSON.stringify(ORDER)) out.push("the stage holds " + m.kids.join(" "));
  for (const [id, box] of Object.entries(PICTURE)) {
    const got = m.rects[id];
    if (!got) { out.push(id + " is not drawn"); continue; }
    box.forEach((px, i) => {
      const want = px / FRAME[i % 2], off = got[i] - want;
      if (Math.abs(off) > TOL) out.push(`${id} ${EDGES[i]} is ${(got[i] * 100).toFixed(2)}% of the frame where the picture has ${(want * 100).toFixed(2)}%`);
    });
  }
  return out;
}

const bento = (browser, o = {}) => openHome(browser, { shell: true, design: true, reduced: true, ...o });

if (on("static")) {
  const plain = String(PAGES.overviewPage({ username: "test", net: true }));
  eq(String(PAGES.overviewPage({ username: "test", net: true, design: false })), plain, "with design false the page function returns the page it always did");
  eq(String(PAGES.overviewPage({ username: "test", net: true, design: "2" })), plain, "only the boolean true asks for the bento");
  ok(plain.includes('id="hmAlerts"') && plain.includes('id="ccVerdict"'), "the current Home keeps its Alerts tile and its chip row");
  const page = String(PAGES.overviewPage({ username: "test", net: true, design: true }));
  ok(!page.includes('id="hmAlerts"') && !page.includes('id="ccVerdict"'), "THE BENTO CARRIES NO ALERTS TILE AND NO CHIP ROW");
  const at = ORDER.map((id) => page.indexOf(` id="${id}"`));
  ok(at.every((i) => i > 0) && at.every((i, k) => k === 0 || i > at[k - 1]), "the tiles are written in the picture's reading order");
  eq(["hmKpiBias", "hmKpiBreadth", "hmKpiPc"].map((id) => page.split(` id="${id}"`).length - 1), [1, 1, 1], "three reading tiles, each once");
  ok(page.includes('<h1 id="fxTitle">') && page.indexOf('<h1 id="fxTitle">') < page.indexOf('id="flowsMain"'), "the page title is in the top bar");
  eq(page.split("<h1").length - 1, 1, "one h1");
  const at2 = (iso, summary = null) => String(PAGES.overviewPage({ username: "test", summary, net: true, design: true, now: Date.parse(iso) }));
  for (const [iso, word] of [["2026-12-21T18:00:00Z", "Today"], ["2026-12-21T22:30:00Z", "Today"], ["2026-12-21T12:00:00Z", "Last session"], ["2026-12-20T18:00:00Z", "Last session"], ["2026-11-26T18:00:00Z", "Last session"], ["2026-11-27T17:59:00Z", "Today"]])
    ok(at2(iso).includes(`<h1 id="fxTitle">${word}</h1>`), `at ${iso} the served title says ${word}, the word the page will keep`);
  const said = at2("2026-12-21T22:30:00Z", { text: "The 2026-12-18 session scored 151 names. The largest window expires 2027-12-17, not 2026-13-01.", llm: false, generatedAt: "2026-12-21T19:45:00.000Z" });
  ok(said.includes("The Dec 18 session scored 151 names.") && said.includes("expires Dec 17, 2027, not 2026-13-01.") && />Dec 21 22:45 TRT<\/time>/.test(said), "THE SERVED NOTE WRITES ITS DAYS IN WORDS, a day of another year with its year, and leaves what is no date alone");
  const designed = PAGES.designShell(page, true);
  eq(PAGES.railShell(page, "fn_rail=pin"), page, "a page outside the design is left alone by the rail shell");
  const rest = PAGES.railShell(designed, "");
  eq(rest.split('id="fxPin"').length - 1, 1, "the rail's head gains one pin");
  ok(rest.includes('aria-pressed="false"') && !rest.includes('data-rail="pin"'), "with no cookie the rail is served at rest");
  eq(PAGES.railShell(rest, "fn_rail=pin"), rest, "applying the rail shell twice changes nothing");
  for (const [cookie, pinned] of [["fn_rail=pin", true], ["a=1; fn_rail=pin", true], ["fn_rail=pin ; b=2", true], ["xfn_rail=pin", false], ["fn_rail=pinned", false], ["fn_rail=", false], ["fn_rail=PIN", false], [null, false], ["fx_side=1", false]]) {
    const served = PAGES.railShell(designed, cookie);
    eq([served.includes(' data-rail="pin"'), served.includes('id="fxPin" aria-pressed="true"')], [pinned, pinned], `the cookie ${JSON.stringify(cookie)} ${pinned ? "serves the rail pinned" : "leaves the rail at rest"}`);
  }
  const lonely = PAGES.designShell(String(PAGES.loginPage()), true);
  eq(PAGES.railShell(lonely, "fn_rail=pin"), lonely, "a page with no rail is left alone");
}

const browser = await launch();
try {
  if (on("place")) {
    for (const [width, height] of SIZES) {
      const { context, page, errors } = await bento(browser, { viewport: { width, height } });
      await settle(page);
      const m = await read(page);
      eq(faults(m), [], `${width}x${height}: EVERY TILE IS WITHIN 1% OF THE FRAME OF THE PICTURE'S PLACEMENT`);
      ok(m.scroll[0] <= 0 && m.scroll[1] <= 0, `${width}x${height}: one screen, no page scroll (${m.scroll})`);
      const cut = await page.evaluate(() => [...document.querySelectorAll("#hmStage > section, #hmStage .hm-kpi")].filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && (b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5);
      }).map((e) => e.id));
      eq(cut, [], `${width}x${height}: no tile leaves the window`);
      eq(errors, [], `${width}x${height}: no page error`);
      await context.close();
    }
  }

  if (on("orb")) {
    const NN = "/assets/css/flows-nn.css";
    const orbs = (page) => page.evaluate(() => [...document.querySelectorAll(".nn-orb")].filter((o) => o.getClientRects().length).map((o) => {
      const r = o.getBoundingClientRect();
      const g = o.querySelector(":scope > .ui-g");
      const b = g ? g.getBoundingClientRect() : null;
      const s = parseFloat(getComputedStyle(o).getPropertyValue("--s"));
      return { id: o.closest("[id]") ? o.closest("[id]").id : null, w: r.width, h: r.height, s, glyph: b && { w: b.width, h: b.height, dx: b.left + b.width / 2 - (r.left + r.width / 2), dy: b.top + b.height / 2 - (r.top + r.height / 2) } };
    }));
    const orbFaults = (list) => {
      const out = [];
      for (const o of list) {
        if (!o.glyph) { out.push(o.id + ": no glyph"); continue; }
        const lim = o.w * Math.SQRT1_2 + 0.5;
        if (o.glyph.w > lim || o.glyph.h > lim) out.push(`${o.id}: the N is ${o.glyph.w.toFixed(1)} by ${o.glyph.h.toFixed(1)} px in a ${o.w.toFixed(1)} px circle, past the ${lim.toFixed(1)} px square that fits inside it`);
        if (Math.abs(o.glyph.dx) > 0.5 || Math.abs(o.glyph.dy) > 0.5) out.push(`${o.id}: the N is off the circle's centre by ${o.glyph.dx.toFixed(1)}, ${o.glyph.dy.toFixed(1)} px`);
        if (Math.abs(o.s - o.w) > 0.5 || Math.abs(o.w - o.h) > 0.5) out.push(`${o.id}: the orb's --s says ${o.s} px but its box is ${o.w.toFixed(1)} by ${o.h.toFixed(1)} px`);
      }
      return out;
    };
    for (const [width, height] of [...SIZES, [1440, 820]]) {
      const { context, page } = await bento(browser, { viewport: { width, height } });
      await settle(page);
      const list = await orbs(page);
      ok(list.some((o) => o.id === "hmVerdict"), `${width}x${height}: the Neuron card carries its orb`);
      eq(orbFaults(list), [], `${width}x${height}: EVERY NEURON ORB HOLDS ITS N WHOLE: the glyph inside the square that fits the circle, on its centre, and the orb's size the one it is drawn at`);
      await context.close();
    }
    const builds = [
      ["the N's height left to the SVG's default", { patch: { [NN]: [["inline-size: 70%; block-size: auto; aspect-ratio: 1;", "inline-size: 70%; block-size: 70%;"]] } }, /past the .* square|off the circle's centre/],
      ["the N sized from --s while a rule shrinks the box (the build the owner saw)", { patch: { [NN]: [["inline-size: 70%; block-size: auto; aspect-ratio: 1;", "inline-size: calc(var(--s) * 0.7); block-size: calc(var(--s) * 0.7);"]], [HOME]: [["> #hmVerdict .hm-verdict-g { --s: 22px; grid-area: g; margin-top: 7px; }", "> #hmVerdict .hm-verdict-g { --s: 44px; width: 22px; height: 22px; grid-area: g; margin-top: 4px; }"]] } }, /past the .* square/],
      ["the bento's orb drawn at a size its --s does not say", { patch: { [HOME]: [["> #hmVerdict .hm-verdict-g { --s: 22px; grid-area: g; margin-top: 7px; }", "> #hmVerdict .hm-verdict-g { --s: 30px; width: 22px; height: 22px; grid-area: g; margin-top: 7px; }"]] } }, /--s says/],
      ["the N off the circle's centre", { patch: { [NN]: [["inline-size: 70%; block-size: auto; aspect-ratio: 1;", "inline-size: 70%; block-size: auto; aspect-ratio: 1; left: 3px;"]] } }, /off the circle's centre/],
    ];
    for (const [title, opts, want] of builds) {
      const { context, page } = await bento(browser, { viewport: { width: 1920, height: 1080 }, ...opts });
      await settle(page);
      const found = orbFaults(await orbs(page));
      ok(found.some((f) => want.test(f)), `THE PLANTED BUILD "${title}" FAILS THE ORB CHECK (${found.slice(0, 2).join("; ") || "nothing found"})`);
      await context.close();
    }
  }

  if (on("planted")) {
    const size = { width: 1672, height: 941 };
    const builds = [
      ["two tiles swapped", { patch: { [HOME]: [["> #hmBull { grid-area: 7 / 1 / 8 / 2; }", "> #hmBull { grid-area: 7 / 3 / 8 / 12; }"], ["> #hmBear { grid-area: 7 / 3 / 8 / 12; }", "> #hmBear { grid-area: 7 / 1 / 8 / 2; }"]] } }, /hmBull|hmBear/],
      ["a wrong track", { patch: { [HOME]: [["grid-template-columns: minmax(0, 493fr) var(--g) minmax(0, 75fr)", "grid-template-columns: minmax(0, 393fr) var(--g) minmax(0, 75fr)"]] } }, /hmBull right|hmLean right|hmBear left/],
      ["the rows of another grid", { patch: { [HOME]: [["minmax(0, 117.7fr) var(--g) minmax(0, 169.7fr)", "minmax(0, 169.7fr) var(--g) minmax(0, 117.7fr)"]] } }, /hmVerdict bottom|hmNews top/],
      ["the strip of markets a line too tall", { patch: { [HOME]: [["height: calc(11.16vh - var(--bar-h) - var(--safe-t) - var(--sp-2)); min-height: 36px;", "height: calc(13.9vh - var(--bar-h) - var(--safe-t) - var(--sp-2)); min-height: 36px;"]] } }, /hmHero top/],
      ["a tile left on the page", { mutate: (html) => html.replace('<div class="hm-kpis"', () => '<section class="ui-mod ui-card hm-mod" id="hmAlerts" data-page="flow"><header class="ui-mod-h"><h2 class="ui-mod-t">Alerts</h2></header><div class="hm-body" id="ccAlerts"></div></section><div class="hm-kpis"') }, /the stage holds/],
    ];
    for (const [title, opts, want] of builds) {
      const { context, page } = await bento(browser, { viewport: size, ...opts });
      await settle(page);
      const found = faults(await read(page));
      ok(found.some((f) => want.test(f)), `THE PLANTED BUILD "${title}" FAILS THE PLACEMENT CHECK (${found.slice(0, 2).join("; ") || "nothing found"})`);
      await context.close();
    }
  }

  const shown = (page) => page.evaluate(() => [...document.querySelectorAll("#hmStage > [data-page]")].filter((e) => !e.inert && getComputedStyle(e).visibility !== "hidden").map((e) => e.id));

  if (on("fits")) {
    for (const [width, height, fit] of [[1440, 900, "xl"], [1440, 820, "l"], [1366, 641, "l"], [1024, 768, "l"], [820, 1180, "m"], [390, 844, "s"], [320, 568, "s"]]) {
      const { context, page, errors } = await bento(browser, { viewport: { width, height }, coarse: width < 1000 });
      await settle(page);
      const m = await read(page);
      eq(m.fit, fit, `${width}x${height}: the ${fit} fit`);
      ok(m.scroll[0] <= 0 && m.scroll[1] <= 0, `${width}x${height}: no page scroll (${m.scroll})`);
      eq(m.kids, ORDER, `${width}x${height}: the same tiles in the same order`);
      const lost = await page.evaluate(() => [...document.querySelectorAll("#hmStage > [data-page]")].filter((e) => {
        if (e.inert || getComputedStyle(e).visibility === "hidden") return false;
        const b = e.getBoundingClientRect(), s = document.getElementById("hmStage").getBoundingClientRect();
        return b.width < 40 || b.height < 24 || b.left < s.left - 1 || b.right > s.right + 1 || b.top < s.top - 1 || b.bottom > s.bottom + 1;
      }).map((e) => e.id));
      eq(lost, [], `${width}x${height}: every shown tile has a box inside the stage`);
      const cross = await page.evaluate(() => { const b = [...document.querySelectorAll("#hmStage > [data-page]")].filter((e) => !e.inert && getComputedStyle(e).visibility !== "hidden").map((e) => [e.id, e.getBoundingClientRect()]); return b.flatMap(([x, p], i) => b.slice(i + 1).filter(([, q]) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.5).map(([y]) => x + "/" + y)); });
      eq(cross, [], `${width}x${height}: no tile lies on another`);
      if (fit !== "s") {
        eq(await shown(page), ORDER, `${width}x${height}: every tile on one screen`);
        await page.waitForFunction(() => document.querySelectorAll("#hmNet .nb-tag").length > 6, null, { timeout: 20000 });
        const net = await page.evaluate(() => ({ caps: document.querySelectorAll("#hmNet .nb-caps span").length, layers: new Set([...document.querySelectorAll("#hmNet .nb-tag")].map((b) => b.dataset.i)).size }));
        eq([net.caps, net.layers], [4, 4], `${width}x${height}: the network draws its four layers, as the picture does`);
      } else {
        eq(await page.evaluate(() => [...document.querySelectorAll("#hmPager button")].map((b) => b.textContent)), ["Now", "Flow", "Names", "Glance"], "the phone keeps the pager");
        const foot = await page.evaluate(() => { const p = document.getElementById("hmPager").getBoundingClientRect(), s = document.getElementById("hmStage").getBoundingClientRect(), box = document.getElementById("hm").getBoundingClientRect(); return { under: Math.abs(p.bottom - box.bottom) <= 1.5 && (p.top >= s.bottom - 1 || s.bottom > box.bottom), tall: Math.min(...[...document.querySelectorAll("#hmPager button")].map((b) => b.getBoundingClientRect().height)) }; });
        ok(foot.under && foot.tall >= 40, `${width}x${height}: the pager stands under the page, by the thumb (${JSON.stringify(foot)})`);
        const want = { now: ["hmHero", "hmKpis", "hmVerdict", "hmNews"], flow: ["hmNet", "hmLean"], names: ["hmBull", "hmBear", "hmLeaders"], glance: ["hmMetals", "hmVol", "hmChg", "hmEvents", "hmWatch"] };
        const seen = {};
        for (const k of Object.keys(want)) {
          await page.tap(`#hmPager button[data-page="${k}"]`);
          await page.waitForFunction((x) => document.getElementById("hmStage").dataset.page === x, k);
          seen[k] = await shown(page);
          const box = await page.evaluate(() => { const s = document.getElementById("hmStage").getBoundingClientRect(), b = [...document.querySelectorAll("#hmStage > [data-page]")].filter((e) => !e.inert && getComputedStyle(e).visibility !== "hidden").map((e) => e.getBoundingClientRect()); return { top: Math.min(...b.map((q) => q.top)) - s.top, foot: s.bottom - Math.max(...b.map((q) => q.bottom)), out: b.some((q) => q.left < s.left - 1 || q.right > s.right + 1) }; });
          ok(Math.abs(box.top) <= 1 && Math.abs(box.foot) <= 1 && !box.out, `${width}x${height}: the ${k} page fills the stage from top to foot (${JSON.stringify(box)})`);
        }
        eq(seen, want, `${width}x${height}: four pages, each tile on one of them`);
      }
      eq(errors, [], `${width}x${height}: no page error`);
      await context.close();
    }
  }

  if (on("short")) {
    const RULE = '  .flows-body[data-lux="1"] .hm-stage[data-bento] { min-height: 300px; }\n', FLOW = '  .flows-body[data-lux="1"] .hm-stage[data-bento] { flex: 1 0 auto; }\n', BAR = 'position: sticky; bottom: 0; z-index: 3;';
    const boxes = (page) => page.evaluate(() => {
      const st = document.getElementById("hmStage"), hm = document.getElementById("hm"), h = (id) => Math.round(document.getElementById(id).getBoundingClientRect().height * 10) / 10;
      const pager = () => { const p = document.getElementById("hmPager").getBoundingClientRect(), b = hm.getBoundingClientRect(); return Math.abs(p.bottom - b.bottom) <= 1.5; };
      const first = pager(), news = document.getElementById("hmNews"), top0 = news.getBoundingClientRect().top;
      hm.scrollTop = hm.scrollHeight;
      const p = document.getElementById("hmPager").getBoundingClientRect(), reach = p.top - st.getBoundingClientRect().bottom, moved = top0 - news.getBoundingClientRect().top, last = pager();
      hm.scrollTop = 0;
      return { fit: st.dataset.fit, kpi: ["hmKpiBias", "hmKpiBreadth", "hmKpiPc"].map(h), tiles: ["hmHero", "hmVerdict", "hmNews"].map(h), doc: document.scrollingElement.scrollHeight - innerHeight, scrolls: hm.scrollHeight > hm.clientHeight + 1, reach, moved, held: first && last };
    });
    const faultsOf = (b, scrolls) => {
      const out = [];
      if (b.fit !== "s") out.push("the fit is " + b.fit);
      if (b.kpi.some((x) => x < 44)) out.push("a reading tile is " + b.kpi.join("/") + " px tall");
      if (b.tiles.some((x) => x < 78)) out.push("a tile is " + b.tiles.join("/") + " px tall");
      if (b.doc > 1) out.push("the document scrolls by " + b.doc);
      if (b.scrolls !== scrolls) out.push(scrolls ? "the page does not scroll" : "the page scrolls");
      if (!b.held) out.push("the pager leaves the foot of the page");
      if (b.reach < -1) out.push("the last tile stops " + Math.round(-b.reach) + " px under the pager");
      return out;
    };
    for (const [width, height, scrolls] of [[844, 390, true], [667, 375, true], [740, 360, true], [390, 844, false], [375, 667, false], [320, 568, true]]) {
      const { context, page, errors } = await bento(browser, { viewport: { width, height }, coarse: true });
      await settle(page);
      const b = await boxes(page);
      eq(faultsOf(b, scrolls), [], `${width}x${height}: A SHORT PHONE KEEPS EVERY TILE LEGIBLE, SCROLLS UNDER ITS PAGER AND NOTHING ELSE MOVES (${JSON.stringify(b)})`);
      eq(errors, [], `${width}x${height}: no page error`);
      await context.close();
    }
    for (const [title, patch] of [
      ["the floor under a page on its side removed", { [HOME]: [[RULE, '  .flows-body[data-lux="1"] .hm-stage[data-bento] { min-height: 0; }\n']] }],
      ["the stage free to shrink", { [HOME]: [[FLOW, '  .flows-body[data-lux="1"] .hm-stage[data-bento] { flex: 1 1 0; min-height: 0 !important; }\n']] }],
      ["the pager left to scroll away", { [HOME]: [[BAR, "position: static;"]] }],
    ]) {
      const { context, page } = await bento(browser, { viewport: { width: 844, height: 390 }, coarse: true, patch });
      await settle(page);
      const f = faultsOf(await boxes(page), true);
      ok(f.length > 0, `THE PLANTED WRONG BUILD "${title}" FAILS (${f.join("; ")})`);
      await context.close();
    }
  }

  if (on("tiles")) {
    const at = (iso) => ({ createdAt: iso, createdAtMs: Date.parse(iso) });
    const NEWS = {
      v: 2, generatedAt: "2026-08-24T21:45:00.000Z", sessionDate: "2026-08-24", readAt: "2026-08-24T21:45:00.000Z", returned: 4, requested: 100, rows: [
        { headline: "NVIDIA raises its outlook", source: "Daily Ledger", ...at("2026-08-24T21:40:00.000Z"), major: true, sentiment: "positive", tickers: ["NVDA"], tags: [] },
        { headline: "Treasury yields hold as the committee meets", source: "Daily Ledger", ...at("2026-08-24T21:30:00.000Z"), major: true, sentiment: "neutral", tickers: ["NVDA"], tags: [] },
        { headline: "A company announces a new facility", source: "PR Newswire", ...at("2026-08-24T21:20:00.000Z"), major: false, sentiment: "neutral", tickers: [], tags: [] },
        { headline: "SHAREHOLDER ALERT: a law firm announces a class action lawsuit", source: "GlobeNewswire", ...at("2026-08-24T21:10:00.000Z"), major: false, sentiment: "negative", tickers: [], tags: [] },
        ...Array.from({ length: 8 }, (_, i) => ({ headline: `Notice ${i + 1}: a law firm files an older class action`, source: "GlobeNewswire", ...at(new Date(Date.parse("2026-08-24T20:00:00.000Z") - i * 60000).toISOString()), major: false, sentiment: "neutral", tickers: [], tags: [] })),
      ],
    };
    const { context, page, errors } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { news: NEWS, names: { v: 1, status: "ok", t: ["NVDA"], nm: ["NVIDIA Corporation"], sn: ["NVIDIA"], lg: [0] } }, rich: false });
    await settle(page);
    await page.waitForFunction(() => document.querySelectorAll("#hmNewsB li").length >= 3 && document.querySelector("#hmNewsB li .ui-logo"), null, { timeout: 15000 });
    const rows = () => page.evaluate(() => [...document.querySelectorAll("#hmNewsB li")].map((li) => ({ head: li.querySelector(".hx-n-h").title, kind: li.dataset.kind, logo: li.querySelector(".ui-logo[data-t]") ? li.querySelector(".ui-logo").dataset.t : null, sign: li.querySelector(".ui-logo[data-topic]") ? li.querySelector(".ui-logo").dataset.topic : null, word: (li.querySelector(".hx-n-s") || {}).textContent || null, img: li.querySelectorAll("img:not(.ui-logo img)").length, link: li.firstElementChild.getAttribute("href") })));
    const news = await rows();
    eq(news.slice(0, -1).map((r) => r.head), NEWS.rows.slice(0, news.length - 1).map((r) => r.headline), "the tile's headlines are the stored ones, the newest first");
    ok(NEWS.rows.findIndex((r) => r.headline === news[news.length - 1].head) >= news.length - 1, "and the last line holds the next one that is whole on it");
    eq([news[0].kind, news[0].logo, news[0].link], ["newsroom", "NVDA", "/flows/ticker/?t=NVDA&s=signal&from=overview"], "A HEADLINE THAT NAMES AN ASSET CARRIES THAT ASSET'S MARK and opens its page");
    ok(news[1].sign === "economy" && news.slice(1).every((r) => r.logo === null && r.sign !== null && r.link === null) && news.every((r) => r.img === 0), "a row that names none carries the sign of its subject, whatever the feed tagged it with, and no row a photograph " + JSON.stringify(news));
    const count = () => page.evaluate(() => document.getElementById("hmNewsM").textContent.trim());
    ok(news.length >= 4 && news.length < 12, `the tile holds as many rows as it has room for (${news.length})`);
    eq(await count(), news.length + " of 12", "and its count says the rows it shows of the rows stored");
    const over = await page.evaluate(() => { const b = document.getElementById("hmNewsB"), u = b.querySelector("ul"); return u.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom; });
    ok(over <= 1, "and no headline is cut by its tile");
    await page.click("#hmNewsT button");
    await page.waitForFunction(() => document.querySelectorAll("dialog[open] #hmNewsB li").length === 12, null, { timeout: 5000 });
    const all = await rows();
    eq([await count(), all.map((r) => r.kind).join()], ["12", "newsroom,newsroom,wire" + ",notice".repeat(9)], "the sheet holds all twelve and says what each row is");
    eq([...new Set(all.map((r) => r.kind + ":" + r.word))], ["newsroom:NVDA", "newsroom:Economy", "wire:release", "notice:notice"], "in a word beside the headline: its asset, its subject, or that it is a release or a notice");
    await page.keyboard.press("Escape");
    await page.waitForFunction((n) => !document.querySelector("dialog[open]") && document.querySelectorAll("#hmNewsB li").length === n, news.length, { timeout: 5000 });
    eq(await count(), news.length + " of 12", "Escape returns the tile and its own count");
    eq(await page.evaluate(() => document.activeElement.closest("#hmNewsT") !== null), true, "and the focus to the title that opened it");

    const kpis = (p = page) => p.evaluate(() => Object.fromEntries(["hmKpiBias", "hmKpiBreadth", "hmKpiPc"].map((id) => { const b = document.getElementById(id), v = b.querySelector(".hm-kpi-v"), x = b.querySelector(".hm-kpi-x"); return [id, { label: b.querySelector(".hm-kpi-k").textContent, value: (v.querySelector(".hm-v-full") || v).textContent.replace(/\s+/g, " ").trim(), tone: v.dataset.tone || null, info: b.hasAttribute("data-info"), words: [...x.children].filter((c) => getComputedStyle(c).display !== "none").map((c) => c.textContent), drawn: b.querySelectorAll(".hm-kpi-i svg, .hm-kpi-i canvas").length, cut: [...b.querySelectorAll(".hm-kpi-k, .hm-kpi-v")].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") }]; })));
    const market = await page.evaluate(() => fetch("/api/flows/market").then((r) => r.json())), kpi = await kpis();
    eq([kpi.hmKpiBias.label, kpi.hmKpiBreadth.label, kpi.hmKpiPc.label], ["Flow bias", "Breadth", "Put/Call"], "the three reading tiles are named as the picture names them");
    eq(kpi.hmKpiBias.value, (market.premium.tilt < 0 ? "−" : "+") + (Math.abs(market.premium.tilt) * 100).toFixed(1) + "%", "Flow bias is the market payload's premium tilt");
    eq(kpi.hmKpiBias.tone, market.premium.tilt < 0 ? "down" : "up", "toned by its sign");
    ok(kpi.hmKpiBreadth.value.replace(/\s/g, "").startsWith(market.breadth.bull + "/" + market.breadth.bear), "Breadth is the names net bought against net sold: " + kpi.hmKpiBreadth.value);
    eq(kpi.hmKpiBreadth.words[0], Math.round(100 * market.breadth.bull / (market.breadth.bull + market.breadth.bear)) + "% bought", "and says their share in words");
    ok(/^\d+\.\d\d$/.test(kpi.hmKpiPc.value) && kpi.hmKpiPc.tone !== "up" && kpi.hmKpiPc.tone !== "down", "Put/Call is a ratio to two places in plain ink, since no side of it is good");
    ok(Object.values(kpi).every((k) => k.info && k.drawn === 1 && !k.cut && k.words.length === 2), "each opens its definition, draws one picture, says two things under it and cuts neither its name nor its figure " + JSON.stringify(kpi));
    await page.click("#hmKpiPc");
    ok(await page.evaluate(() => { const p = document.getElementById("fxPop"); return Boolean(p && !p.hidden && p.getClientRects().length && /put/i.test(p.textContent)); }), "pressing one opens its definition");
    await page.keyboard.press("Escape");
    eq(errors, [], "no page error");
    await context.close();

    const words = async (patch) => {
      const w = await bento(browser, { viewport: { width: 1440, height: 900 }, patch, overrides: { market: { ...market, sessionDate: "2026-08-19" } } });
      await settle(w.page);
      await w.page.waitForTimeout(400);
      const got = await w.page.evaluate(() => { const l = document.querySelector("#hmKpiBreadth .hm-kpi-l"), k = l.querySelector(".hm-kpi-k"), r = document.createRange(); r.selectNodeContents(k); return { whole: r.getBoundingClientRect().right <= l.getBoundingClientRect().right + 0.5, day: [...document.querySelectorAll("#hmKpiBreadth .hx-day")].some((e) => getComputedStyle(e).display !== "none" && e.textContent) }; });
      await w.context.close();
      return got;
    };
    eq(await words(null), { whole: true, day: true }, "A FIGURE OF ANOTHER DAY SAYS ITS DAY AND LEAVES ITS TITLE WHOLE");
    const back = await words({ [HOME]: [['.hm-kpi-s { display: none; }', '.hm-kpi-s { display: inline; color: var(--label-3); font: var(--lx-f-micro); }'], ['.hm-kpi-l { grid-area: l; display: flex; flex-wrap: wrap; gap: 0 6px; min-width: 0; height: 16px; overflow: hidden;', '.hm-kpi-l { grid-area: l; display: flex; flex-direction: row-reverse; justify-content: flex-end; gap: 0 30px; min-width: 0; height: 16px; overflow: hidden;']] });
    ok(!back.whole, "THE PLANTED BUILD WITH THE DAY BACK IN THE TITLE'S LINE CUTS THE TITLE");
  }

  if (on("tide")) {
    const pulse = JSON.parse(readFileSync(new URL("../scripts/render-preview.fixtures.json", import.meta.url), "utf8")).overview.pulse, SESSION = pulse.sessionDate;
    const days = [];
    for (let d = new Date(SESSION + "T12:00:00Z"), i = 0; days.length < 64; d = new Date(d - 864e5), i++) if (d.getUTCDay() % 6) days.unshift([days.length === 9 ? null : 20000 + Math.round(900 * Math.sin(i / 9)) + i, d.toISOString().slice(0, 10), days.length ? Math.round(Math.sin(i * 1.7) * 5e8 + (i % 5 - 2) * 4e7) : 987654321, 0, 0]);
    const old = days.map((r) => [r[0], r[1].replace(/^2026-0[5-6]/, (m) => "2025-1" + (m.slice(-1) === "5" ? "1" : "2")), r[2], r[3], r[4]]).sort((a, b) => (a[1] < b[1] ? -1 : 1));
    const BODY = { v: 1, status: "ok", generatedAt: "2026-08-24T21:45:00.000Z", sessionDate: SESSION, index: { symbol: "NDX", label: "Nasdaq-100" }, cols: ["close", "d", "net", "netCall", "netPut"], days: old,
      follow: { basis: "session", n: 62, sameSign: { k: 38, n: 62, share: 0.6129, lo: 0.4885, hi: 0.7244 }, corr: { r: 0.4, n: 62, lo: 0.17, hi: 0.59 }, recent: null, said: "Same direction as the Nasdaq-100 on 38 of 62 days (61%, 49 to 72)" }, followDay: null, counts: { window: 252, held: old.length, absent: 0 } };
    const CLOSED = Date.parse(SESSION + "T22:30:00Z"), size = { viewport: { width: 1672, height: 941 }, clock: CLOSED };
    const facts = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#hmTideF .lx-fact-k")].map((k) => [k.textContent, k.nextElementSibling.textContent])));
    const tide = (page) => page.evaluate(() => ({ view: document.getElementById("hmHero").dataset.tide, picked: [...document.querySelectorAll("#hmTideSeg [role=tab]")].map((b) => b.textContent + ":" + b.getAttribute("aria-selected")), session: document.getElementById("hmTide").getClientRects().length > 0, daily: document.getElementById("hmTideD").getClientRects().length > 0, note: (document.querySelector("#hmTideD .hx-none") || { textContent: null }).textContent, net: document.getElementById("hmTideV").textContent }));
    const money = (page, list) => page.evaluate((vs) => { const f = FlowsUI.F.unit.of("moneyCompact", { dp: "short", signed: true }); return vs.map((v) => f(v)); }, list);
    const day = (d) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8)) + (d.slice(0, 4) === SESSION.slice(0, 4) ? "" : ", " + d.slice(0, 4));
    const nth = (n) => n + { one: "st", two: "nd", few: "rd", other: "th" }[new Intl.PluralRules("en", { type: "ordinal" }).select(n)];
    const netOf = (p) => p.points.filter((q) => typeof q.callPrem === "number" && typeof q.putPrem === "number").map((q) => q.callPrem - q.putPrem).pop() ?? null;
    const open = async (over, patch = null) => { const w = await bento(browser, { ...size, overrides: { "tide-daily": over }, patch }); await settle(w.page); await w.page.waitForFunction(() => document.getElementById("hmTideV").textContent !== "\u2014", null, { timeout: 15000 }); await w.page.waitForTimeout(300); return w; };

    const judge = async (page) => {
      const bad = [], t = (c, m) => { if (!c) bad.push(m); }, live = await page.evaluate(() => fetch("/api/flows/pulse").then((r) => r.json()).then((p) => p.tide || p)), now = netOf(live), past = old.filter((r) => r[1] < SESSION).map((r) => r[2]), f = await facts(page);
      const below = past.filter((v) => v < now).length / past.length, sorted = past.slice().sort((a, b) => a - b), m = past.length >> 1, med = past.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2, prev = old.filter((r) => r[1] < SESSION).pop(), [tNow, tPrev, tMed] = await money(page, [now, prev[2], med]);
      const read = await tide(page);
      t(read.net === tNow, `the figure ${read.net} is not the last read ${tNow}`);
      t(f.Percentile === nth(Math.max(1, Math.round(100 * below))), `the percentile says ${f.Percentile} where ${nth(Math.max(1, Math.round(100 * below)))} is counted`);
      t(f.Median === tMed, `the median says ${f.Median}, not ${tMed}`);
      t(Object.entries(f).some(([k, v]) => !["Percentile", "Median", "0DTE", "Cap-weighted", "NDX agrees"].includes(k) && v === tPrev), "the session before is not named with its net " + JSON.stringify(f));
      t(f["NDX agrees"] === "61%", "the share of days the ledger's own index agreed is " + JSON.stringify(f));
      await page.focus("#hmTideD");
      await page.keyboard.press("End");
      const lines = [], want = await money(page, old.map((r) => r[2]));
      for (let i = 0; i < old.length; i++) { lines.unshift(await page.evaluate(() => [...document.querySelectorAll("#hmHeroR > *")].map((e) => e.textContent).join(" | "))); await page.keyboard.press("ArrowLeft"); }
      await page.keyboard.press("Escape");
      const wrong = lines.findIndex((l, i) => !l.startsWith(day(old[i][1]) + " | net " + want[i]) || (old[i][0] === null ? /NDX|QQQ/.test(l) : !l.endsWith("NDX " + old[i][0].toLocaleString("en-US"))));
      t(wrong < 0, `the keyboard reads "${lines[wrong]}" for ${old[Math.max(0, wrong)]}`);
      const drawn = await page.evaluate(() => { const svg = document.querySelector("#hmTideD svg"), zero = Number(/V?([\d.]+)H/.exec([...svg.querySelectorAll(".lx-rule-l")].pop().getAttribute("d").replace(/^M\S+ /, "V"))[1]), segs = []; for (const p of svg.querySelectorAll("path[stroke-opacity]")) for (const g of p.getAttribute("d").matchAll(/M([\d.]+) ([\d.]+)V([\d.]+)/g)) if (p.getAttribute("fill") === "none" && Number(g[2]) === zero && !p.closest(".hx-cross")) segs.push({ x: Number(g[1]), up: zero - Number(g[3]), tone: p.getAttribute("stroke") }); return segs.sort((a, b) => a.x - b.x); });
      const top = Math.max(...old.map((r) => Math.abs(r[2]))), per = Math.max(...drawn.map((q) => Math.abs(q.up))) / top;
      t(drawn.length === old.length && drawn.every((q, i) => Math.abs(q.up - old[i][2] * per) <= 1.6 && (Math.abs(old[i][2] * per) < 1 || Math.sign(q.up) === Math.sign(old[i][2]))), `a bar is not its day's net on one scale (${drawn.length} bars of ${old.length} days)`);
      const tones = new Map(drawn.map((q) => [q.up > 0, null]));
      t([true, false].every((side) => tones.has(side)) && drawn.every((q) => drawn.filter((z) => z.up > 0 !== q.up > 0).every((z) => z.tone !== q.tone)), "days bought and days sold do not share a colour");
      return bad;
    };
    {
      const w = await open(BODY), first = await tide(w.page);
      eq([first.view, first.picked, first.session, first.daily], ["daily", ["Session:false", "Daily:true"], false, true], "WITH THE SESSION CLOSED AND THE LEDGER HELD, THE TIDE OPENS ON ITS YEAR");
      eq(await judge(w.page), [], "THE TIDE'S FACTS AND ITS YEAR ARE THE LEDGER'S: place, median, the session before, how often its index agreed, every day's net and the index's close by keyboard, every bar on one scale");
      ok(/Net tide of the last \d+ sessions/.test(await w.page.evaluate(() => document.querySelector("#hmTideD svg").getAttribute("aria-label"))), "the drawing says what it holds");
      await w.page.click("#hmTideSeg [role=tab]:first-of-type");
      await w.page.waitForTimeout(250);
      const back = await tide(w.page);
      eq([back.view, back.session, back.daily], ["session", true, false], "the session is one press away");
      eq(w.errors, [], "no page error");
      await w.context.close();
    }
    for (const [title, body, note] of [
      ["a ledger not written yet", { v: 1, status: "pending" }, "\u2014 The daily tide is not published yet."],
      ["a ledger of one day", { ...BODY, days: BODY.days.slice(0, 1) }, "\u2014 The daily tide is not on this payload."],
      ["a body that is not the contract", { v: 1, status: "ok", cols: ["a"], days: [[1]] }, "\u2014 The daily tide is not on this payload."],
    ]) {
      const w = await open(body);
      if ((await tide(w.page)).view === "session") await w.page.click("#hmTideSeg [role=tab]:nth-of-type(2)");
      await w.page.waitForTimeout(250);
      const shown = await tide(w.page), f = await facts(w.page);
      eq([shown.view, shown.note], ["daily", note], `${title}: Daily says so and draws nothing`);
      ok(shown.net !== "\u2014" && f["NDX agrees"] === (title.includes("one day") ? "61%" : undefined) && (title.includes("one day") || f.Percentile === "\u2014"), `${title}: the figure stands and the place in the year is a dash ${JSON.stringify(f)}`);
      await w.context.close();
    }
    {
      const w = await open({ ...BODY, cols: ["d", "net"], days: old.map((r) => [r[1], r[2]]), index: null, follow: { ...BODY.follow, sameSign: null } });
      await w.page.focus("#hmTideD");
      await w.page.keyboard.press("End");
      eq([await w.page.evaluate(() => document.getElementById("hmHeroR").children.length), Object.keys(await facts(w.page)).filter((k) => k.endsWith("agrees"))], [2, []], "without the index the year is the tide alone and claims nothing about one");
      await w.context.close();
    }
    for (const [title, edits, want] of [
      ["the fund's name on the index's closes", [['shown[i].close === null ? null : says(indexName(), ', 'shown[i].close === null ? null : says("QQQ", ']], /the keyboard reads/],
      ["a column read by its place", [['iN = at("net")', "iN = 3"]], /the median|the keyboard/],
      ["a year left off an old day", [['h("time", null, dated(shown[i].d))', 'h("time", null, F.day(shown[i].d))']], /the keyboard reads/],
      ["today counted in its own year", [["TD.led.rows.filter((r) => !t.session || r.d < t.session)", "TD.led.rows"]], /the session before|percentile/],
      ["the first session taken for the one before", [["prev = past[past.length - 1] || null", "prev = past[0] || null"]], /the session before/],
      ["the mean for the median", [["v: usdS(median(nets))", "v: usdS(nets.reduce((a, b) => a + b, 0) / nets.length)"]], /the median/],
      ["the share above for the share below", [["Math.round(100 * place.below)", "Math.round(100 * (1 - place.below))"]], /the percentile/],
      ["bars by size without their sign", [["const Y = (v) => top + (hi - v) / ((hi - lo) || 1) * (bottom - top), zero", "const Y = (v) => top + (hi - Math.abs(v)) / ((hi - lo) || 1) * (bottom - top), zero"]], /a bar is not/],
    ]) {
      const w = await open(BODY, { [PAINT]: edits });
      const bad = await judge(w.page);
      ok(bad.some((b) => want.test(b)), `THE PLANTED WRONG BUILD "${title}" FAILS (${bad.slice(0, 2).join("; ") || "nothing found"})`);
      await w.context.close();
    }
  }

  if (on("rail")) {
    const rail = (page) => page.evaluate(() => {
      const s = document.getElementById("fxSide").getBoundingClientRect(), b = document.getElementById("fxSideBtn"), a = document.activeElement;
      return {
        left: Math.round(s.left), right: Math.round(s.right), exp: b.getAttribute("aria-expanded"), peek: document.body.classList.contains("is-side-peek"), inert: document.getElementById("flowsMain").inert,
        act: a ? a.id || a.tagName : null, inRail: Boolean(a && a.closest("#fxSide")), pin: document.body.dataset.rail || null, pressed: document.getElementById("fxPin").getAttribute("aria-pressed"),
        main: Math.round(document.getElementById("flowsMain").getBoundingClientRect().left), nav: document.querySelectorAll("#fxSide nav[aria-label]").length, cookie: document.cookie,
      };
    });
    const still = (page) => page.waitForTimeout(450);
    {
      const { context, page, errors } = await bento(browser, { viewport: { width: 1440, height: 820 } });
      await settle(page);
      const rest = await rail(page);
      ok(rest.right <= 0 && rest.exp === "false" && rest.main < 40 && rest.pin === null, "AT REST THE RAIL IS OFF THE PAGE AND THE PAGE HAS THE WHOLE WIDTH " + JSON.stringify(rest));
      ok(rest.nav >= 1, "it stays a navigation landmark");
      await page.focus("#fxSideBtn");
      await page.keyboard.press("Enter");
      await still(page);
      const open = await rail(page);
      ok(open.left >= 0 && open.right > 200 && open.exp === "true" && open.inert && open.inRail && !open.peek, "the brand mark opens it, focus goes into it and the page behind is inert " + JSON.stringify(open));
      await page.keyboard.press("Escape");
      await still(page);
      const shut = await rail(page);
      ok(shut.right <= 0 && shut.exp === "false" && shut.act === "fxSideBtn" && !shut.inert, "ESCAPE CLOSES IT AND RETURNS FOCUS TO THE BRAND MARK " + JSON.stringify(shut));
      await page.mouse.move(700, 400);
      await page.hover("#fxSideBtn");
      await page.waitForTimeout(700);
      const peek = await rail(page);
      ok(peek.left >= 0 && peek.peek && !peek.inert && peek.exp === "true", "resting the pointer on the mark shows it without taking the page " + JSON.stringify(peek));
      await page.mouse.move(900, 500);
      await page.waitForTimeout(900);
      ok((await rail(page)).right <= 0, "and it leaves when the pointer does");
      await page.mouse.move(1, 400);
      await page.waitForTimeout(700);
      ok((await rail(page)).left >= 0, "the left edge shows it too");
      await page.mouse.move(900, 500);
      await page.waitForTimeout(900);
      await page.click("#fxSideBtn");
      await still(page);
      await page.click("#fxPin");
      await still(page);
      const pinned = await rail(page);
      ok(pinned.pin === "pin" && pinned.pressed === "true" && /(?:^|; )fn_rail=pin(?:;|$)/.test(pinned.cookie) && pinned.left >= 0 && pinned.main >= pinned.right - 2 && !pinned.inert, "THE PIN KEEPS IT OPEN IN THE PAGE'S OWN LAYOUT AND WRITES THE COOKIE " + JSON.stringify(pinned));
      await page.click("#fxPin");
      await still(page);
      const freed = await rail(page);
      ok(freed.pin === null && freed.pressed === "false" && !/fn_rail=pin/.test(freed.cookie) && freed.right <= 0 && freed.main < 40, "pressing it again releases the rail and clears the cookie " + JSON.stringify(freed));
      eq(errors, [], "no page error");
      await context.close();
    }
    {
      const { context, page } = await bento(browser, { viewport: { width: 1440, height: 820 }, cookie: "fn_rail=pin" });
      const first = await rail(page);
      ok(first.pin === "pin" && first.left >= 0 && first.main >= first.right - 2, "a pinned rail is in the served page, before any script " + JSON.stringify(first));
      await settle(page);
      const m = await read(page);
      eq([m.fit, m.kids, m.scroll.map((v) => v <= 0)], ["l", ORDER, [true, true]], "and the bento re-flows beside it with no scroll");
      await context.close();
    }
    {
      const { context, page } = await bento(browser, { viewport: { width: 390, height: 844 }, coarse: true });
      await settle(page);
      await page.click("#fxSideBtn");
      await still(page);
      const open = await rail(page);
      ok(open.left >= 0 && open.exp === "true" && open.inert, "a phone opens the same rail from the same mark");
      eq(await page.evaluate(() => getComputedStyle(document.getElementById("fxPin")).display), "none", "and offers no pin, since a phone has no room to keep it open");
      await context.close();
    }
    {
      const { context, page } = await bento(browser, { viewport: { width: 1440, height: 820 }, patch: { "/assets/js/flows-ui.js": [['const rest = () => body.dataset.design === "2" && body.dataset.rail !== "pin";', "const rest = () => false;"]] } });
      await settle(page);
      await page.click("#fxSideBtn");
      await still(page);
      const got = await rail(page);
      ok(!(got.left >= 0 && got.exp === "true" && got.inRail), "THE PLANTED KERNEL THAT TREATS THE RAIL AS PINNED CANNOT OPEN IT");
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`✓ flows-home-bento-render: ${checks} assertions: Home in the owner's placement at 1672x941, 1920x1080 and 2560x1440 within 1% of the frame, seven sizes from 320 to 1440 with every tile whole, a short phone under its pager, the headlines and the three reading tiles against their payloads, the tide's facts and its year against the ledger by keyboard and by bar, the rail, and twenty-two planted wrong builds`);
