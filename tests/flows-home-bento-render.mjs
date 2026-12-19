import assert from "node:assert/strict";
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
const D2 = "/assets/css/flows-d2.css";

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
      ["the N sized from --s while a rule shrinks the box (the build the owner saw)", { patch: { [NN]: [["inline-size: 70%; block-size: auto; aspect-ratio: 1;", "inline-size: calc(var(--s) * 0.7); block-size: calc(var(--s) * 0.7);"]], [D2]: [["> #hmVerdict .hm-verdict-g { --s: 28px; }", " .hm-verdict-g { --s: 28px; }"]] } }, /past the .* square/],
      ["the bento's orb size losing the cascade to Home's own", { patch: { [D2]: [["> #hmVerdict .hm-verdict-g { --s: 28px; }", " .hm-verdict-g { --s: 28px; }"]] } }, /--s says/],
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
      ["two tiles swapped", { patch: { [D2]: [["> #hmBull { grid-area: 7 / 1 / 8 / 2; }", "> #hmBull { grid-area: 7 / 3 / 8 / 12; }"], ["> #hmBear { grid-area: 7 / 3 / 8 / 12; }", "> #hmBear { grid-area: 7 / 1 / 8 / 2; }"]] } }, /hmBull|hmBear/],
      ["a wrong track", { patch: { [D2]: [["grid-template-columns: minmax(0, 493fr) var(--g) minmax(0, 75fr)", "grid-template-columns: minmax(0, 393fr) var(--g) minmax(0, 75fr)"]] } }, /hmBull right|hmLean right|hmBear left/],
      ["the rows of another grid", { patch: { [D2]: [["minmax(0, 117.7fr) var(--g) minmax(0, 169.7fr)", "minmax(0, 169.7fr) var(--g) minmax(0, 117.7fr)"]] } }, /hmVerdict bottom|hmNews top/],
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

  if (on("fits")) {
    for (const [width, height, fit] of [[1440, 820, "l"], [1024, 768, "m"], [390, 844, "s"]]) {
      const { context, page, errors } = await bento(browser, { viewport: { width, height }, coarse: width < 600 });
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
      if (fit === "l") {
        await page.waitForFunction(() => document.querySelector("#hmNet .nm-svg, #hmNet .nm-empty, #hmNet canvas"), null, { timeout: 15000 }).catch(() => null);
        const caps = await page.evaluate(() => document.querySelectorAll("#hmNet .nm-svg .nm-cap").length);
        const map = await page.evaluate(() => Boolean(document.querySelector("#hmNet .nm-svg")));
        if (map) eq(caps, 4, "1440x820: the network tile draws all four layers, as the picture does");
      }
      if (fit === "s") {
        const pager = await page.evaluate(() => [...document.querySelectorAll("#hmPager button")].map((b) => b.textContent));
        eq(pager, ["Now", "Flow", "Names", "Glance"], "the phone keeps the pager");
        const now = await page.evaluate(() => [...document.querySelectorAll("#hmStage > [data-page]")].filter((e) => !e.inert && getComputedStyle(e).visibility !== "hidden").map((e) => e.id));
        eq(now, ["hmHero", "hmKpis", "hmVerdict", "hmNews"], "its first page is the picture's first column and the Neuron over Headlines");
      }
      eq(errors, [], `${width}x${height}: no page error`);
      await context.close();
    }
  }

  if (on("short")) {
    const RULE = '@container hm (max-height: 359.98px) {\n    .flows-body[data-design="2"] .hm-stage[data-bento] { grid-template-rows: repeat(6, minmax(36px, 1fr)) minmax(44px, 1fr) repeat(5, minmax(36px, 1fr)); overflow: hidden auto; overscroll-behavior: contain; }\n  }';
    const boxes = (page) => page.evaluate(() => {
      const st = document.getElementById("hmStage"), h = (id) => Math.round(document.getElementById(id).getBoundingClientRect().height * 10) / 10;
      const news = document.getElementById("hmNews");
      st.scrollTop = st.scrollHeight;
      const reach = st.getBoundingClientRect().bottom - news.getBoundingClientRect().bottom;
      st.scrollTop = 0;
      return { kpi: ["hmKpiBias", "hmKpiBreadth", "hmKpiPc"].map(h), tiles: ["hmHero", "hmVerdict", "hmNews"].map(h), doc: document.scrollingElement.scrollHeight - innerHeight, scrolls: st.scrollHeight > st.clientHeight + 1, scroller: getComputedStyle(st).overflowY === "auto", reach, fit: st.dataset.fit };
    });
    const faultsOf = (b) => {
      const out = [];
      if (b.fit !== "s") out.push("the fit is " + b.fit);
      if (b.kpi.some((x) => x < 44)) out.push("a reading tile is " + b.kpi.join("/") + " px tall");
      if (b.tiles.some((x) => x < 70)) out.push("a tile is " + b.tiles.join("/") + " px tall");
      if (b.doc > 1) out.push("the document scrolls by " + b.doc);
      if (!b.scrolls) out.push("the stage holds its tiles with no scroll");
      if (!b.scroller) out.push("the stage is not a scroller a wheel, a swipe or a key can move");
      if (Math.abs(b.reach) > 1) out.push("the Headlines tile cannot be scrolled into view, " + b.reach + " px short");
      return out;
    };
    const sizes = [[844, 390], [667, 375], [740, 360]];
    for (const [width, height] of sizes) {
      const { context, page, errors } = await bento(browser, { viewport: { width, height }, coarse: true });
      await settle(page);
      const b = await boxes(page);
      eq(faultsOf(b), [], `${width}x${height}: A SHORT LANDSCAPE PHONE KEEPS EVERY READING TILE LEGIBLE AND SCROLLS THE NOW PAGE INSIDE THE STAGE (${JSON.stringify(b)})`);
      eq(errors, [], `${width}x${height}: no page error`);
      await context.close();
    }
    const heldHeights = {};
    for (const [width, height] of [[375, 667], [320, 568]]) {
      const { context, page } = await bento(browser, { viewport: { width, height }, coarse: true });
      await settle(page);
      const b = await boxes(page);
      ok(!b.scrolls && b.doc <= 0, `${width}x${height}: a portrait phone does not scroll its stage (${JSON.stringify(b)})`);
      heldHeights[width] = b.kpi.join();
      await context.close();
      const { context: c2, page: p2 } = await bento(browser, { viewport: { width, height }, coarse: true, patch: { [D2]: [[RULE, ""]] } });
      await settle(p2);
      eq((await boxes(p2)).kpi.join(), heldHeights[width], `${width}x${height}: and its reading tiles are the height they were without the short-screen rule`);
      await c2.close();
    }
    for (const [title, patch] of [
      ["the short-screen block removed", { [D2]: [[RULE, ""]] }],
      ["the floors set to nothing", { [D2]: [["repeat(6, minmax(36px, 1fr)) minmax(44px, 1fr) repeat(5, minmax(36px, 1fr))", "repeat(12, minmax(0, 1fr))"]] }],
      ["the stage left to clip", { [D2]: [["overflow: hidden auto; overscroll-behavior: contain; }\n  }", "overflow: hidden; overscroll-behavior: contain; }\n  }"]] }],
    ]) {
      const { context, page } = await bento(browser, { viewport: { width: 844, height: 390 }, coarse: true, patch });
      await settle(page);
      const f = faultsOf(await boxes(page));
      ok(f.length > 0, `THE PLANTED WRONG BUILD "${title}" FAILS (${f.join("; ")})`);
      await context.close();
    }
  }

  if (on("tiles")) {
    const NEWS = {
      v: 2, generatedAt: "2026-08-24T21:45:00.000Z", sessionDate: "2026-08-24", readAt: "2026-08-24T21:45:00.000Z", returned: 4, requested: 100, rows: [
        { headline: "A screened name raises its outlook", source: "Daily Ledger", createdAt: "2026-08-24T21:40:00.000Z", createdAtMs: Date.parse("2026-08-24T21:40:00.000Z"), major: true, sentiment: "positive", tickers: ["NVDA"], tags: [] },
        { headline: "Rates hold as the committee meets", source: "Daily Ledger", createdAt: "2026-08-24T21:30:00.000Z", createdAtMs: Date.parse("2026-08-24T21:30:00.000Z"), major: true, sentiment: "neutral", tickers: [], tags: [] },
        { headline: "A company announces a new facility", source: "PR Newswire", createdAt: "2026-08-24T21:20:00.000Z", createdAtMs: Date.parse("2026-08-24T21:20:00.000Z"), major: false, sentiment: "neutral", tickers: [], tags: [] },
        { headline: "SHAREHOLDER ALERT: a law firm announces a class action lawsuit", source: "GlobeNewswire", createdAt: "2026-08-24T21:10:00.000Z", createdAtMs: Date.parse("2026-08-24T21:10:00.000Z"), major: false, sentiment: "negative", tickers: [], tags: [] },
        ...Array.from({ length: 8 }, (_, i) => ({ headline: "SHAREHOLDER ALERT: a law firm files an older class action " + (i + 1), source: "GlobeNewswire", createdAt: new Date(Date.parse("2026-08-24T20:00:00.000Z") - i * 60000).toISOString(), createdAtMs: Date.parse("2026-08-24T20:00:00.000Z") - i * 60000, major: false, sentiment: "neutral", tickers: [], tags: [] })),
      ],
    };
    const { context, page, errors } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { news: NEWS }, rich: false });
    await settle(page);
    await page.waitForFunction(() => document.querySelectorAll("#ccNews .hm-nws-r").length >= 4, null, { timeout: 15000 });
    const news = await page.evaluate(() => [...document.querySelectorAll("#ccNews .hm-nws-r")].map((li) => {
      const t = li.querySelector(".hm-nws-t");
      return { head: li.querySelector(".hm-nws-h").textContent, kind: t.dataset.kind, logo: t.querySelector(".ui-logo") ? t.querySelector(".ui-logo").dataset.t : null, glyph: Boolean(t.querySelector("svg")), img: t.querySelectorAll("img:not(.ui-logo img)").length, hidden: li.hidden };
    }));
    const kindOf = Object.fromEntries(news.map((r) => [r.head, r]));
    eq(kindOf["A screened name raises its outlook"].kind, "mark", "A HEADLINE THAT NAMES A SCREENED ASSET CARRIES THAT ASSET'S MARK");
    eq(kindOf["A screened name raises its outlook"].logo, "NVDA", "the mark is the helper's, for the first screened name");
    eq([kindOf["Rates hold as the committee meets"].kind, kindOf["A company announces a new facility"].kind, kindOf["SHAREHOLDER ALERT: a law firm announces a class action lawsuit"].kind], ["news", "wire", "notice"], "a row that names none gets the drawn glyph of its kind");
    ok(news.filter((r) => r.kind !== "mark").every((r) => r.glyph && !r.logo) && news.every((r) => r.img === 0), "no thumbnail is a photograph");
    ok(news.filter((r) => !r.hidden).length >= 2 && news.filter((r) => !r.hidden).length <= 4, "the fitter decides how many rows show");
    eq(news.length, 8, "the tile keeps eight headlines, as the picture does");
    const nsub = await page.evaluate(() => ({ n: document.querySelectorAll("#ccNews .hm-nws-r:not([hidden])").length, text: document.getElementById("ccNewsSub").textContent, label: document.getElementById("ccNewsSub").getAttribute("aria-label") }));
    eq(nsub.text, nsub.n + " of 12", "and its count says the rows the fitter leaves of the rows stored, not the eight it drew");
    ok(nsub.n < 8 && nsub.label.startsWith(nsub.n + " of 12"), "and its spoken label says the same");
    await page.evaluate(() => document.querySelector("#hmNews > .hm-open").click());
    await page.waitForFunction(() => document.getElementById("ccNewsSub").textContent === "8 of 12", null, { timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.waitForFunction((n) => document.getElementById("ccNewsSub").textContent === n + " of 12", nsub.n, { timeout: 5000 });
    ok(true, "the Show all sheet counts all eight and the tile returns to its own count when it closes");
    const overflow = await page.evaluate(() => { const b = document.getElementById("ccNews"); return b.scrollHeight - b.clientHeight; });
    ok(overflow <= 1, "and no headline row is cut by its tile");
    const kpi = await page.evaluate(() => Object.fromEntries(["hmKpiBias", "hmKpiBreadth", "hmKpiPc"].map((id) => { const b = document.getElementById(id); return [id, { label: b.querySelector(".hm-kpi-k").textContent, value: b.querySelector(".hm-kpi-v").textContent.replace(/\s+/g, " ").trim(), tone: b.querySelector(".hm-kpi-v").dataset.tone, info: b.hasAttribute("data-info") }]; })));
    eq([kpi.hmKpiBias.label, kpi.hmKpiBreadth.label, kpi.hmKpiPc.label], ["Flow bias", "Breadth", "Put/Call"], "the three reading tiles are named as the picture names them");
    const market = await page.evaluate(() => fetch("/api/flows/market").then((r) => r.json()));
    eq(kpi.hmKpiBias.value, (market.premium.tilt < 0 ? "−" : "+") + (Math.abs(market.premium.tilt) * 100).toFixed(1) + "%", "Flow bias is the market payload's premium tilt");
    eq(kpi.hmKpiBias.tone, market.premium.tilt < 0 ? "down" : "up", "toned by its sign");
    ok(kpi.hmKpiBreadth.value.includes(String(market.breadth.bull)) && kpi.hmKpiBreadth.value.includes(String(market.breadth.bear)), "Breadth is the names net bought against net sold");
    ok(/^\d+\.\d\d$/.test(kpi.hmKpiPc.value) || kpi.hmKpiPc.value === "—", "Put/Call is a ratio to two places, or a dash");
    ok(kpi.hmKpiBias.info && kpi.hmKpiBreadth.info && kpi.hmKpiPc.info, "each opens its disclosure");
    const legs = await page.evaluate(() => [...document.querySelectorAll("#hmTideLegs .ui-metric-l")].map((e) => e.textContent.trim()));
    eq(legs, ["Net calls", "Net puts", "0DTE"], "the tide tile keeps its three rows");
    eq(errors, [], "no page error");
    await context.close();
  }

  if (on("tide")) {
    const days = [];
    for (let i = 0, close = 21000; i < 64; i++) {
      const d = new Date(Date.UTC(2026, 4, 4) + i * 864e5 * 1.4), net = Math.round(Math.sin(i * 1.7) * 5e8 + (i % 5 - 2) * 4e7);
      close = Math.round(close * (1 + net / 9e10) * 100) / 100;
      days.push([i === 9 ? null : close, d.toISOString().slice(0, 10), net, Math.round(net * 0.6), Math.round(-net * 0.4)]);
    }
    const uniq = days.filter((r, i) => i === 0 || r[1] !== days[i - 1][1]);
    const BODY = { v: 1, status: "ok", generatedAt: "2026-08-24T21:45:00.000Z", sessionDate: uniq[uniq.length - 1][1], index: { symbol: "NDX", label: "Nasdaq-100" }, cols: ["close", "d", "net", "netCall", "netPut"], days: uniq,
      follow: { basis: "session", n: 62, sameSign: { k: 38, n: 62, share: 0.6129, lo: 0.4885, hi: 0.7244 }, corr: { r: 0.4, n: 62, lo: 0.17, hi: 0.59 }, recent: null, said: "Same direction as the Nasdaq-100 on 38 of 62 days (61%, 49 to 72)" }, followDay: null, counts: { window: 252, held: uniq.length, absent: 0 } };
    const TONES = uniq.map((r) => (r[2] > 0 ? "u" : r[2] < 0 ? "d" : "f")).join("");
    const SAID = "Same direction as the Nasdaq-100 on 38 of 62 days (61%, 49 to 72).";
    const OWN = "Net tide and Nasdaq-100: same direction on 38 of 62 days (61%; 95% interval 49% to 72%).";
    const tide = (page) => page.evaluate(() => ({
      view: document.getElementById("hmHero").dataset.tide, picked: [...document.querySelectorAll("#hmTideSeg [role=tab]")].map((b) => b.textContent + ":" + b.getAttribute("aria-selected")),
      state: document.getElementById("hmTideD").dataset.state || null, bars: document.querySelectorAll("#hmTideD .hm-td-bar").length, tones: [...document.querySelectorAll("#hmTideD .hm-td-bar")].map((b) => b.dataset.tone[0]).join(""),
      line: document.querySelectorAll("#hmTideD .hm-td-line").length, said: (document.querySelector("#hmTideD .hm-td-f") || {}).textContent || null, session: !document.getElementById("hmTide").hidden,
      note: (document.querySelector("#hmTideD .hm-hush") || { getAttribute: () => null }).getAttribute("data-state"),
    }));
    const daily = (state) => (page) => page.waitForFunction((s) => document.getElementById("hmTideD").dataset.state === s, state, { timeout: 15000 });
    {
      const { context, page, errors } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { "tide-daily": BODY } });
      await settle(page);
      await daily("ok")(page);
      await page.waitForTimeout(300);
      const t = await tide(page);
      eq([t.view, t.picked, t.session], ["daily", ["Session:false", "Daily:true"], false], "WHEN THE LEDGER ANSWERS, THE TIDE TILE OPENS ON THE DAILY VIEW");
      eq([t.bars, t.tones, t.line], [uniq.length, TONES, 1], "one bar a held day, toned by its sign, under the index's line, read by column name");
      eq(t.said, SAID, "the line of how closely they move is printed as given, with its n and its interval");
      await page.focus("#hmTideD .hm-td-plot");
      await page.keyboard.press("End");
      const last = uniq[uniq.length - 1];
      const read1 = await page.evaluate(() => document.querySelector("#hmTideD .hm-td-f").textContent);
      ok(read1.includes(String(Number(last[1].slice(8)))) && read1.includes("Nasdaq-100") && /net [+−]\$/.test(read1), "the keyboard reads a day: " + read1);
      ok(read1.includes(", " + last[1].slice(0, 4) + " ·"), "and the day it reads carries its year: " + read1);
      const label = await page.evaluate(() => document.querySelector("#hmTideD .hm-td-plot").getAttribute("aria-label"));
      ok(label.includes(uniq[0][1].slice(0, 4)) && label.includes(last[1].slice(0, 4)) && /from [A-Z][a-z]{2} \d+, \d{4} to [A-Z][a-z]{2} \d+, \d{4}\./.test(label), "THE DAILY CHART'S NAME SAYS WHICH YEARS ITS SESSIONS SPAN: " + label);
      await page.keyboard.press("Escape");
      eq(await page.evaluate(() => document.querySelector("#hmTideD .hm-td-f").textContent), SAID, "and Escape returns the line");
      await page.click("#hmTideSeg [role=tab]:first-of-type");
      await page.waitForTimeout(250);
      const back = await tide(page);
      eq([back.view, back.session], ["session", true], "the session's tide is one press away");
      eq(errors, [], "no page error");
      await context.close();
    }
    for (const [title, body, want] of [
      ["a ledger not written yet", { v: 1, status: "pending" }, "pending"],
      ["a ledger of one day", { ...BODY, days: BODY.days.slice(0, 1) }, "short"],
      ["a body that is not the contract", { v: 1, status: "ok", cols: ["a"], days: [[1]] }, "unavailable"],
    ]) {
      const { context, page } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { "tide-daily": body } });
      await settle(page);
      await daily(want)(page);
      const t = await tide(page);
      eq([t.view, t.session, t.bars], ["session", true, 0], `${title}: the tile stays on the session's tide`);
      await page.click("#hmTideSeg [role=tab]:nth-of-type(2)");
      await page.waitForTimeout(250);
      const shown = await tide(page);
      eq([shown.view, shown.note], ["daily", want === "unavailable" ? "unavailable" : "pending"], `${title}: Daily says so and draws nothing`);
      await context.close();
    }
    {
      const { context, page } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { "tide-daily": { ...BODY, index: null, follow: { ...BODY.follow, sameSign: null } } } });
      await settle(page);
      await daily("ok")(page);
      const t = await tide(page);
      eq([t.bars, t.line, t.said], [uniq.length, 0, "The index was not read, so the tide is drawn alone."], "with no index the tide is drawn alone and says so");
      await context.close();
    }
    {
      const { context, page } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { "tide-daily": { ...BODY, follow: { basis: "session", n: 12, sameSign: null, corr: null, said: null } } } });
      await settle(page);
      await daily("ok")(page);
      eq((await tide(page)).said, "Net tide and Nasdaq-100: — too few days.", "under twenty usable days the line is a dash with its reason");
      await context.close();
    }
    {
      const { context, page } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { "tide-daily": { ...BODY, follow: { ...BODY.follow, said: undefined } } } });
      await settle(page);
      await daily("ok")(page);
      eq((await tide(page)).said, OWN, "a ledger that sends the counts without its sentence gets the page's own, with the count, the share and the interval");
      await context.close();
    }
    {
      const { context, page } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { "tide-daily": BODY }, patch: { "/assets/js/flows-overview-tide.js": [['iN = cols.indexOf("net")', "iN = 4"]] } });
      await settle(page);
      await daily("ok")(page);
      const t = await tide(page);
      ok(t.bars === uniq.length && t.tones !== TONES, "THE PLANTED BUILD THAT READS A COLUMN BY A FIXED PLACE DRAWS OTHER BARS");
      await context.close();
    }
    for (const [title, edits] of [
      ["the range back to month and day", [['dayY(first.d) + " to " + dayY(last.d)', 'F.day(first.d) + " to " + F.day(last.d)']]],
      ["the readout back to month and day", [['return dayY(x.d) + " · net "', 'return F.day(x.d) + " · net "']]],
    ]) {
      const { context, page } = await bento(browser, { viewport: { width: 1672, height: 941 }, overrides: { "tide-daily": BODY }, patch: { "/assets/js/flows-overview-tide.js": edits } });
      await settle(page);
      await daily("ok")(page);
      await page.focus("#hmTideD .hm-td-plot");
      await page.keyboard.press("End");
      const bad = await page.evaluate(([y0, y1]) => {
        const label = document.querySelector("#hmTideD .hm-td-plot").getAttribute("aria-label"), read = document.querySelector("#hmTideD .hm-td-f").textContent;
        return !(label.includes(y0) && label.includes(y1) && /from [A-Z][a-z]{2} \d+, \d{4} to [A-Z][a-z]{2} \d+, \d{4}\./.test(label) && read.includes(", " + y1 + " ·"));
      }, [uniq[0][1].slice(0, 4), uniq[uniq.length - 1][1].slice(0, 4)]);
      ok(bad, `THE PLANTED WRONG BUILD "${title}" FAILS`);
      await context.close();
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
console.log(`✓ flows-home-bento-render: ${checks} assertions — Home under the design switch in the picture's placement at 1672x941, 1920x1080 and 2560x1440 within 1% of the frame, four planted wrong builds, the l, m and s fits, the three reading tiles, headline thumbnails, the daily tide against its contract and the rail hidden at rest, opened from the brand mark, closed by Escape and kept by its pin`);
