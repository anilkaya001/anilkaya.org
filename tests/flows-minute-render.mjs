import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { installClock } from "./lib/virtual-clock.mjs";
import { bootModules } from "./lib/ui-boot.mjs";
import { world } from "./lib/minute-world.mjs";
import { nightView } from "./lib/night-world.mjs";
import * as PAGES from "../shared/flows-pages.js";

let checks = 0;
const W = world(), LIST = W.names.slice(0, 6);
const MODEL = bootModules(["flows-ui.js", "flows-minute-model.js"]).window.FlowsUI.minuteModel;
const one = MODEL.model({ ...W, card: null }, W.now).one;
const WANT = MODEL.model({ ...W, card: W.cardOf(one), list: LIST }, W.now);
const IDS = WANT.scenes.map((s) => s.id);
const NIGHT = nightView({ at: W.now - 36e5, until: W.now + 432e5 }, W.now);
const BODIES = { "lk?k=market": W.live, "lk?k=strips": W.strips, "lk?k=vol": W.vol, flowalerts: W.alerts, "tide-daily": W.ledger, "universe?cols=chg,iv30p,rd,t": W.universe, events: W.events, "card?t=SPY": W.spy, ["card?t=" + one]: W.cardOf(one), pulse: { status: "pending" } };
const SIZES = { small: [320, 568], phone: [390, 844], side: [844, 390], desk: [1440, 900], wide: [2560, 1440] };
const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

const advance = (page, ms) => page.evaluate((t) => window.__vc.advance(t, 48), ms);

const browser = await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function home(o = {}) {
  const asks = [], [width, height] = SIZES[o.size || "phone"];
  const own = await openHome(browser, { viewport: { width, height }, design: true, net: false, clock: W.now, reduced: !!o.reduced, hash: o.hash || "", patch: o.patch || null, onRoute: async (route, u) => {
    const key = u.pathname.replace("/api/flows/", "") + decodeURIComponent(u.search);
    if (u.pathname.startsWith("/assets/js/flows-minute") || u.pathname.endsWith("/flows-light.js")) asks.push(u.pathname.split("/").pop());
    if (u.pathname === "/api/me/state") { asks.push("me"); await json(route, { watchlist: LIST }); return true; }
    if (o.night && key === "neuron-live") { await json(route, { v: 1, mode: "model", status: "pending", session: null, notes: [], sent: 0, night: NIGHT }); return true; }
    if (o.minute !== false && BODIES[key] !== undefined && asks.includes("flows-minute.js")) { asks.push(key); await json(route, BODIES[key]); return true; }
    return false;
  } });
  await own.page.waitForFunction(() => document.readyState === "complete" && !!document.querySelector("[data-minute]"));
  return { ...own, asks };
}
const loaded = (page) => page.evaluate(() => window.FlowsUI.defer("minute", { when: "now" }).then(() => { window.FlowsUI.minute.accept(true); }));
const shown = (page) => page.waitForFunction(() => { const d = document.querySelector(".mn"); return d && d.dataset.state === "on"; }, null, { timeout: 60000 });
const reach = ([tile, night]) => {
  const meta = document.querySelector("#hmVerdict .hm-verdict-meta");
  const seen = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility === "visible", bad = [];
  const b = [...document.querySelectorAll("[data-minute]")].find(seen);
  if (!b) return ["no control plays the day"];
  const home = tile ? document.getElementById("hmVerdict") : document.getElementById("hmHead"), r = b.getBoundingClientRect(), z = home.getBoundingClientRect();
  if (!home.contains(b)) bad.push("the control stands in the wrong place");
  if (r.left < z.left || r.right > z.right + 0.5 || r.top < z.top - 0.5 || r.bottom > z.bottom + 0.5) bad.push("the control leaves its place");
  if (r.top < 0 || r.bottom > innerHeight) bad.push("the control is off the screen");
  const press = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
  if (!press || press.closest("[data-minute]") !== b) bad.push("a press on the control does not reach it");
  if (b.textContent !== "Play the day") bad.push("the control does not say what it plays");
  const near = [...home.querySelectorAll("h1, time, .hm-live, .hm-mark, .hm-verdict-by, .hm-verdict-g, .hm-more")].filter((e) => seen(e) && !b.contains(e));
  for (const e of near) { const q = e.getBoundingClientRect(); if (q.width > 1 && Math.min(q.right, r.right) - Math.max(q.left, r.left) > -3 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 0) bad.push("the control meets " + (e.id || e.className || e.tagName.toLowerCase())); }
  if (document.getElementById("fxTitle").getBoundingClientRect().top < 0) bad.push("the title is pushed off the screen");
  const date = document.querySelector("#hmHead .hm-meta"), chip = meta.querySelector(".is-night");
  if (date && date.scrollWidth > date.clientWidth + 1) bad.push("the control cuts the date");
  if (Boolean(chip) !== night || (night && !/^Overnight \u00b7 10 names$/.test(chip.textContent))) bad.push(night ? "the page does not say that it reads the night" : "an overnight mark stands by day");
  if (chip && (chip.scrollWidth > chip.clientWidth + 1 || chip.getBoundingClientRect().right > meta.getBoundingClientRect().right + 1)) bad.push("the control cuts the overnight mark");
  const old = meta.querySelector(".hm-sum-mark"), glyph = old && old.querySelector(".ui-g");
  if (!old || seen(old) === night) bad.push(night ? "the night wears the mark of an older summary" : "the page does not say that its summary is older than the boards");
  if (tile) for (const e of meta.children) if (seen(e) && getComputedStyle(e).position !== "absolute" && (e.getBoundingClientRect().width < 12 || e.getBoundingClientRect().right > meta.getBoundingClientRect().right + 1 || (e.tagName === "TIME" && e.scrollWidth > e.clientWidth + 1))) bad.push("the control cuts " + (e === old ? "the mark of an older summary" : e.className || e.tagName.toLowerCase()));
  if (tile && !night && glyph) { const q = glyph.getBoundingClientRect(); if (q.width < 9 || Math.min(q.right, r.right) - Math.max(q.left, r.left) > 0) bad.push("the mark of an older summary lies under the control"); }
  return bad;
};
const press = async (page) => { await page.evaluate(() => [...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length).focus()); await page.keyboard.press("Enter"); await shown(page); };
const seek = (page, i, ms) => page.evaluate(([a, b]) => window.FlowsUI.minute.seek(a, b), [i, ms]);
const state = (page) => page.evaluate(() => { const d = document.querySelector(".mn"); return d ? { scene: d.dataset.scene, paused: d.dataset.paused, open: d.open } : null; });

const gesture = (page, x, y, ...by) => page.evaluate(([x0, y0, moves]) => {
  const d = document.querySelector(".mn"), send = (type, dy) => d.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, cancelable: true, clientX: x0, clientY: y0 + dy, button: 0, buttons: type === "pointerup" ? 0 : 1 }));
  send("pointerdown", 0);
  for (const dy of moves) send("pointermove", dy);
  send("pointerup", moves.length ? moves[moves.length - 1] : 0);
}, [x, y, by]);

const STEPS = {
  async corner(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const night of [true, false]) {
      const { page, context, errors } = await home({ ...o, night });
      if (night) await page.waitForSelector("#hmVerdict[data-night='on']", { timeout: 15000 });
      await page.waitForSelector("#hmVerdict .hm-sum-mark", { state: "attached", timeout: 15000 });
      for (const [w, h] of o.patch ? [[390, 844], [320, 568]] : [[390, 844], [360, 740], [320, 568], [768, 1024], [820, 1180], [900, 700], [1024, 768], [1440, 900]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(400);
        for (const f of await page.evaluate(reach, [w < 900, night])) t(false, `${w}x${h}${night ? ", overnight" : ""}: ${f}`);
        checks++;
      }
      t(!errors.length, (night ? "overnight, " : "") + "no error: " + errors.slice(0, 2).join(" "));
      await context.close();
    }
    return bad;
  },
  async opening(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    const { page, context, asks, errors } = await home(o);
    t((await page.evaluate(() => [...document.querySelectorAll("[data-minute]")].filter((b) => b.getClientRects().length).length)) === 1, "one control is shown at a time");
    t(asks.filter((a) => /minute|light/.test(a)).join() === "flows-minute-boot.js", "nothing of the story is asked for before it is played");
    await loaded(page);
    await press(page);
    await page.evaluate(() => window.FlowsUI.minute.seek(0, 9000));
    const at = await page.evaluate(() => { const d = document.querySelector(".mn"), r = d.getBoundingClientRect(); return { modal: d.matches(":modal"), inside: d.contains(document.activeElement), box: [r.left, r.top, r.width, r.height], bars: d.querySelectorAll(".mn-bar").length, names: [...d.querySelectorAll("button")].every((b) => b.getAttribute("aria-label")), small: [...d.querySelectorAll(".mn-b, .mn-go")].filter((b) => b.getClientRects().length).map((b) => { const q = b.getBoundingClientRect(); return Math.min(q.width, q.height); }) }; });
    t(at.modal && at.inside, "it is modal and holds the focus");
    t(at.box.join() === [0, 0, ...SIZES.phone].join(), "it covers the window");
    t(at.bars === IDS.length && at.names, "one bar a scene, every control named");
    t(at.small.length === 4 && Math.min(...at.small) >= 44, "touch targets of 44 px");
    for (let i = 0; i < IDS.length; i++) {
      const got = await page.evaluate(([n]) => { window.FlowsUI.minute.seek(n, 8600); const d = document.querySelector(".mn"), q = (c) => d.querySelector(c); return { scene: d.dataset.scene, fig: q(".mn-fig").textContent, say: q(".mn-line").textContent, note: q(".mn-note").textContent, said: q("[role=status]").textContent, go: q(".mn-go").getAttribute("href") }; }, [i]), s = WANT.scenes[i];
      t(got.scene === s.id && got.fig === MODEL.figureText(s.figure) && got.say.replace(/\u2060/g, "") === s.say && got.note.replace(/\u2060/g, "") === s.note && got.go === s.href, s.id + ": the page says what the model wrote");
      t(got.said.includes(s.say), s.id + ": and tells a screen reader once");
    }
    await page.keyboard.press("Escape");
    const after = await page.evaluate(() => ({ gone: !document.querySelector(".mn"), back: document.activeElement && document.activeElement.hasAttribute("data-minute") }));
    t(after.gone && after.back, "Escape closes it and gives the focus back");
    const known = new Set(["me", "flows-minute-boot.js", "flows-light.js", "flows-minute-model.js", "flows-minute-art.js", "flows-minute.js", ...Object.keys(BODIES)]);
    t(asks.every((a) => known.has(a)) && asks.filter((a) => a.startsWith("card?")).length === 2, "it reads the stored rows and two cards");
    t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
    await context.close();
    return bad;
  },
  async playing(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    const { page, context } = await home(o);
    await loaded(page);
    await installClock(page);
    await press(page);
    await advance(page, 700);
    const early = await page.textContent(".mn-fig"), full = MODEL.figureText(WANT.scenes[0].figure), pts = WANT.scenes[0].tide.pts;
    t(early !== full && pts.some((p) => MODEL.figureText({ ...WANT.scenes[0].figure, v: p.net }) === early), "the figure runs with the light through the session's own readings");
    await advance(page, 2600);
    t((await page.textContent(".mn-fig")) === full, "and stops at the last one");
    const shownAt = (c) => page.evaluate((q) => Number(getComputedStyle(document.querySelector(q)).opacity), c);
    t((await page.evaluate(() => document.querySelector(".mn-say").dataset.said)) === "0", "the sentence waits for the picture it speaks of");
    await advance(page, 3000);
    t((await page.evaluate(() => document.querySelector(".mn-say").dataset.said)) === "1", "and is said when it stands");
    await advance(page, 3400);
    t((await state(page)).scene === IDS[1], "the next picture follows by itself");
    await page.keyboard.press(" ");
    const w0 = await page.evaluate(() => document.querySelectorAll(".mn-bar i")[1].style.transform);
    await advance(page, 6000);
    t((await state(page)).scene === IDS[1] && (await page.evaluate(() => document.querySelectorAll(".mn-bar i")[1].style.transform)) === w0, "Space stops the time");
    await page.keyboard.press(" ");
    await page.keyboard.press("ArrowRight");
    t((await state(page)).scene === IDS[2], "the right arrow goes on");
    await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft");
    t((await state(page)).scene === IDS[0], "the left arrow goes back, and not past the first");
    const [w, h] = SIZES.phone;
    await gesture(page, w * 0.8, h * 0.6);
    t((await state(page)).scene === IDS[1], "a tap on the right goes on");
    await gesture(page, w * 0.1, h * 0.6);
    t((await state(page)).scene === IDS[0], "a tap on the left goes back");
    await page.evaluate((n) => window.FlowsUI.minute.seek(n, 8000), IDS.indexOf("moves"));
    await page.evaluate(() => document.querySelector(".mn-b.is-pause").click());
    await page.mouse.move(w * 0.5, h * 0.8);
    await page.mouse.down();
    await page.waitForFunction(() => document.querySelector(".mn").dataset.held === "1", null, { timeout: 8000, polling: 40 }).catch(() => null);
    const held = await page.evaluate(() => { const r = document.querySelector(".mn-read"); return { on: document.querySelector(".mn").dataset.held, text: r.hidden ? null : r.textContent }; });
    t(held.on === "1" && /^SY[A-Z]\d{3} [+\u2212]?<?[\d.]+%, <?[\d.]+ implied days$/.test(held.text || ""), "held, the picture stands and a finger reads the mark beneath it: " + held.text);
    await page.mouse.up();
    t((await state(page)).scene === "moves", "and letting go does not turn the page");
    await page.evaluate((n) => window.FlowsUI.minute.seek(n, 10), IDS.length);
    await page.evaluate(() => { document.querySelector(".mn-b.is-pause").click(); });
    await advance(page, 4000);
    t((await page.evaluate(() => window.__vc.pending())) === 0, "at the end nothing runs");
    t((await shownAt(".mn-last")) >= 0 && (await page.evaluate(() => !document.querySelector(".mn-last").hidden && document.querySelector(".mn-ask").getAttribute("href") === "/flows/ask/")), "the Neuron and a second play are offered");
    await gesture(page, w * 0.5, h * 0.3, 60, 140);
    t((await state(page)) === null, "a swipe down closes it");
    await advance(page, 400);
    t((await page.evaluate(() => window.__vc.pending())) <= 1, "and stops its clock");
    await context.close();
    return bad;
  },
  async still(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    const { page, context } = await home({ ...o, reduced: true, hash: "#play=3" });
    await shown(page);
    t((await state(page)).scene === IDS[2], "an address opens it at a picture");
    await installClock(page);
    const before = await page.evaluate(() => window.FlowsUI.minute.state().i);
    await advance(page, 12000);
    t((await page.evaluate(() => window.FlowsUI.minute.state().i)) === before, "with reduced motion no picture turns by itself");
    const shot = (await page.screenshot({ clip: { x: 0, y: 380, width: 390, height: 360 } })).toString("base64");
    const blank = await page.evaluate(async (b) => { const img = new Image(); img.src = "data:image/png;base64," + b; await img.decode(); const two = document.createElement("canvas"); two.width = 195; two.height = 180; const g = two.getContext("2d"); g.drawImage(img, 0, 0, 195, 180); return [...g.getImageData(0, 0, 195, 180).data].filter((v, i) => i % 4 === 1 && v > 60).length; }, shot);
    t(blank > 60, "and the finished picture stands, " + blank + " lit cells");
    await page.click(".mn-b.is-text");
    const text = await page.evaluate(() => ({ rows: [...document.querySelectorAll(".mn-text-r")].map((r) => [r.getAttribute("href"), r.querySelector("b").textContent, r.querySelector("p").textContent.replace(/\u2060/g, "")]), open: !document.querySelector(".mn-text").hidden, pressed: document.querySelector(".mn-b.is-text").getAttribute("aria-pressed") }));
    t(text.open && text.pressed === "true" && JSON.stringify(text.rows) === JSON.stringify(WANT.scenes.map((s) => [s.href, MODEL.figureText(s.figure), s.say + " " + s.note])), "the whole story reads as a list of links");
    await page.keyboard.press("Escape");
    t((await page.evaluate(() => location.hash)) === "", "closing clears the address");
    await context.close();
    return bad;
  },
  async fit(o) {
    const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
    for (const size of o.sizes || Object.keys(SIZES)) {
      const { page, context } = await home({ ...o, size });
      await loaded(page);
      await press(page);
      for (const [i, id] of [...IDS.entries(), [IDS.length, "end"]]) {
        const r = await seek(page, i, 8900);
        const got = await page.evaluate(async () => {
          await new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q)));
          const box = (e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom, (e.textContent || "").slice(0, 24)]; }, d = document.querySelector(".mn"), W = innerWidth, H = innerHeight;
          const held = [...d.querySelectorAll(".mn-tag")].filter((e) => !e.dataset.gone), tags = held.filter((e) => e.classList.contains("is-on")).map(box), words = d.querySelector(".mn-say"), last = words.hidden ? null : [...words.children].map(box).reduce((a, b) => (b[3] > a ? b[3] : a), 0), go = d.querySelector(".mn-go").hidden ? null : box(d.querySelector(".mn-go"));
          const out = tags.filter((q) => q[0] < 3 || q[2] > W - 3 || q[1] < 40 || q[3] > H - 3).map((q) => q[4]), hits = [];
          tags.forEach((a, k) => tags.slice(k + 1).forEach((b) => { if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 2) hits.push(a[4] + " / " + b[4]); }));
          const wide = last === null ? 0 : Math.max(...[...words.children].map((e) => e.scrollWidth - e.clientWidth)), under = go ? tags.filter((q) => q[3] > go[1] + 6 && q[0] < go[2] && q[2] > go[0]).map((q) => q[4]) : [];
          const cover = last === null || W > H && H < 520 ? [] : tags.filter((q) => q[1] < last - 1).map((q) => q[4]);
          return { n: [tags.length, held.length], out, hits, last, wide, under, cover, scroll: document.documentElement.scrollWidth > W };
        });
        t(got.n[0] === got.n[1] && (id === "end" || got.n[0] > 1), `${size} ${id}: its labels stand (${got.n.join(" of ")})`);
        t(!got.out.length, `${size} ${id}: a label leaves the window: ${got.out.slice(0, 3).join(", ")}`);
        t(!got.hits.length, `${size} ${id}: labels meet: ${got.hits.slice(0, 3).join(", ")}`);
        t(!got.under.length && !got.cover.length, `${size} ${id}: a label covers words: ${[...got.under, ...got.cover].slice(0, 3).join(", ")}`);
        t(got.wide <= 1 && !got.scroll, `${size} ${id}: no sentence runs out of its line`);
        if (id !== "end" && size !== "side") t(r.box[1] >= got.last - 2, `${size} ${id}: the picture stays under the words (${Math.round(r.box[1])} against ${Math.round(got.last)})`);
        t(r.box[0] >= 0 && r.box[2] <= SIZES[size][0] && r.box[3] <= SIZES[size][1], `${size} ${id}: every mark is inside the window`);
      }
      await context.close();
    }
    return bad;
  },
};

const plant = process.env.MN_PLANT ? new RegExp(process.env.MN_PLANT) : null, only = process.env.MN_ONLY ? process.env.MN_ONLY.split(",") : null;
try {
  {
    const count = (html) => (html.match(/data-minute/g) || []).length;
    assert.equal(count(PAGES.overviewPage({ username: "t", design: true, summary: { text: "The day closed. It was quiet." } })), 2, "a control in the title line and one in the Neuron's tile"); checks++;
    assert.equal(count(PAGES.overviewPage({ username: "t", design: true })), 2, "and both where no summary is written yet"); checks++;
    assert.equal(count(PAGES.overviewPage({ username: "t" })), 0, "and none on the other"); checks++;
  }
  const names = only || (plant ? [] : Object.keys(STEPS));
  const lanes = async (n, work) => { await Promise.all(Array.from({ length: n }, async () => { while (work.length) await work.shift()(); })); };
  const found = {};
  await lanes(2, names.map((n) => async () => { found[n] = await STEPS[n]({}); }));
  for (const n of names) assert.deepEqual(found[n], [], n);
  const F = "/assets/js/flows-minute.js", A = "/assets/js/flows-minute-art.js", B = "/assets/js/flows-minute-boot.js";
  const HOME_CSS = "/assets/css/flows-lux-home.css";
  const PLANTS = only ? [] : [
    ["the control of a phone under its tile", "corner", { [HOME_CSS]: [["grid-area: play; position: relative;", "position: absolute; top: 100%;"]] }],
    ["an overnight mark cut by the control", "corner", { [HOME_CSS]: [["@container nv (max-width: 399.98px) {", "@container nv (max-width: 99.98px) {"]] }],
    ["the mark of an older summary squeezed away", "corner", { [HOME_CSS]: [[".hm-verdict-meta .hm-mark { flex: none; }", ".hm-verdict-meta .hm-mark { flex: 0 9 auto; min-width: 0; padding: 0; }"], ["@container nv (max-width: 331.98px) {", "@container nv (max-width: 9.98px) {"]] }],
    ["no control on a phone", "corner", { [HOME_CSS]: [[".hm-play.is-tile { grid-area: play; position: relative; display: inline-flex;", ".hm-play.is-tile { grid-area: play; position: relative; display: none;"]] }],
    ["the focus lost on closing", "opening", { [F]: [["S.el.dlg.close();", ""], ["if (S.back && S.back.isConnected && S.back.focus) S.back.focus();", ""]] }],
    ["a dialog that is not modal", "opening", { [F]: [["S.el.dlg.showModal();", "S.el.dlg.show();"]] }],
    ["the sentence of the scene before", "opening", { [F]: [["el.say.textContent = tied(sc.say);", "el.say.textContent = tied(S.old || sc.say); S.old = sc.say;"]] }],
    ["the story loaded with the page", "opening", { [B]: [["const asks = /^#play", "UI.defer(\"minute\", { when: \"now\" }); const asks = /^#play"]] }],
    ["a pause that does not stop the time", "playing", { [F]: [["if (!S.held && !S.paused) {", "if (!S.held) {"]] }],
    ["a clock that runs on at the end", "playing", { [F]: [["if (!Number.isFinite(T) && !S.moving) return;", ""]] }],
    ["the sentence before its picture", "playing", { [F]: [["at >= (S.plate.say || 0)", "at >= 0"]] }],
    ["a count that is not the session's", "playing", { [A]: [["return pts[i].net; } }", "return pts[pts.length - 1].net * u; } }"]] }],
    ["pictures that turn under reduced motion", "still", { [F]: [["if (REDUCED.matches || !S.light.live) { still(); return; }", ""]] }],
    ["names on top of each other", "fit", { [A]: [["return ok; });", "return true; });"]] }],
    ["two reports on one line", "fit", { [A]: [["Math.abs(q.y - ty) < LINE)) ty -= LINE;", "false)) ty -= LINE;"]] }],
    ["the past month over the year's end", "fit", { [A]: [["Math.abs(a - b) >= LINE ? b :", "true ? b :"]] }],
    ["a pile that climbs into the words", "fit", { [A]: [[", ...full.values()));", "));"]] }],
  ].filter(([title]) => !plant || plant.test(title));
  for (const [name, , patch] of PLANTS) for (const [file, edits] of Object.entries(patch)) for (const [from] of edits) assert.ok(readFileSync(new URL(".." + file, import.meta.url), "utf8").includes(from), `the planted build "${name}" no longer applies to ${file}: ${from}`);
  const alive = [];
  await lanes(2, PLANTS.map(([name, step, patch]) => async () => { const bad = await STEPS[step]({ patch, sizes: ["phone"] }).catch((e) => [String(e.message)]); if (!bad.length) alive.push(name); }));
  assert.deepEqual(alive, [], "planted wrong builds that passed");
  console.log(`\u2713 flows-minute-render: ${checks} assertions \u2014 the day in a minute opens on one press, tells what the model wrote, stops, turns and reads under a finger, and keeps every label clear at five sizes, ${PLANTS.length} planted wrong builds caught`);
} finally {
  await browser.close();
}
