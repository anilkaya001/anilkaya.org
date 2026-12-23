import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as STORE from "../server/member-store.js";
import * as ASKS from "../server/asks.js";
import * as ROUTE from "../server/routes/flows-asks.js";
import * as ME from "../server/routes/flows-me.js";
import { STANDING_GROUPS, STANDING_SCRIPT, standingShell } from "../shared/flows-standing-shell.js";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { memberSchemaSql } from "./lib/member-world.mjs";
import { ROOT, openScreen, pageHTML, worldOf } from "./lib/screen-page.mjs";
import { ALICE, KEY, build } from "./lib/standing-battery.mjs";

const schemaSql = memberSchemaSql(), SIZES = { desk: [1440, 900], wide: [2560, 1440], phone: [390, 844] }, ASKING = "/api/me/asks";
const CHEAP = "IV percentile under 5", SHORT = "Dealers short gamma", BOTH = "IV percentile under 10, No report within 21 sessions";
const quiet = console.error;
console.error = () => {};

const NIGHTS = (() => {
  const first = worldOf({ seed: 41, live: false }), u = first.u, n = u.t.length, cut = 5 * u.units.ivp[1];
  const low = u.t.map((_, i) => i).filter((i) => Number.isFinite(u.cols.ivp[i]) && u.cols.ivp[i] < cut), high = u.t.map((_, i) => i).filter((i) => Number.isFinite(u.cols.ivp[i]) && u.cols.ivp[i] > 5 * cut);
  const cells = u.cols.ivp.slice(), came = high.slice(0, 3), left = low.slice(0, 2);
  for (const i of came) cells[i] = Math.round(cut / 2);
  for (const i of left) cells[i] = 6 * cut;
  const session = "2026-08-26", more = (x) => ({ ...x, sessionDate: session });
  const second = { ...first, u: { ...more(u), generatedAt: session + "T21:40:00.000Z", cols: { ...u.cols, ivp: cells } }, x: more(first.x), rel: more(first.rel), prev: u };
  return { first, second, came: came.map((i) => u.t[i]).sort(), left: left.map((i) => u.t[i]).sort(), n, low: low.length };
})();

const served = (w) => ({ universe: w.u, "universe-x": w.x, relations: w.rel });
function account(more = {}) {
  const w = build({ store: STORE, asks: ASKS, route: ROUTE, me: ME }, { schemaSql, payloads: served(NIGHTS.first), env: { MEMBER_STATE_KEY: KEY }, push: () => false, ...more }), calls = [];
  const wire = async (route) => {
    const r = route.request(), u = new URL(r.url()), raw = r.postData() || undefined;
    if (r.method() !== "GET") calls.push([r.method(), u.pathname, raw]);
    if (w.down && r.method() !== "GET") return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const out = await w.call(r.method(), u.pathname, { tag: r.headers()["if-match"], raw, member: ALICE });
    return route.fulfill({ status: out.status, contentType: "application/json", body: out.text });
  };
  const night = (x) => { for (const k of Object.keys(w.payloads)) delete w.payloads[k]; Object.assign(w.payloads, served(x)); };
  const stand = async (...asks) => { const held = await w.call("GET", ASKING), out = await w.call("PUT", ASKING, { tag: held.etag, body: { asks: asks.map((q) => ({ q })) } }); assert.equal(out.status, 200, out.text); };
  return { w, calls, wire, night, stand };
}

const files = (edits) => Object.fromEntries(Object.entries(edits || {}).map(([p, list]) => {
  let src = fs.readFileSync(path.join(ROOT, p), "utf8");
  for (const [from, to] of list) { assert.equal(src.split(from).length, 2, `a planted build targets one place: ${from.slice(0, 80)}`); src = src.replace(from, () => to); }
  return [p, src];
}));
const until = (page, f, arg) => page.waitForFunction(f, arg, { timeout: 15000 });
const settle = (page) => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const hashOf = (q) => "q=" + encodeURIComponent(q);

let browser = null, checks = 0;
async function screener(A, { size = "desk", q = null, edits = null, marked = false, env = { FLOWS_ASKS: "on" }, world = NIGHTS.first } = {}) {
  const ctx = await browser.newContext({ viewport: { width: SIZES[size][0], height: SIZES[size][1] }, reducedMotion: "reduce", hasTouch: size === "phone", isMobile: size === "phone" });
  if (marked) await ctx.addCookies([{ name: "fn_asks", value: "1", domain: "screen.test", path: "/flows", secure: false }]);
  const s = await openScreen(browser, { context: ctx, hash: q === null ? "" : hashOf(q), env, world, files: files(edits), before: (page) => page.route("**/api/me/asks**", A.wire) });
  return { ...s, close: () => ctx.close() };
}
const keep = (page) => page.evaluate(() => { const b = document.getElementById("scKeep"); return b && b.checkVisibility() && !b.disabled ? [b.textContent, b.getAttribute("aria-pressed")] : null; });
const said = (page) => page.evaluate(() => document.getElementById("scSaid").textContent);
const shownRule = (page) => page.evaluate(() => new URLSearchParams(location.hash.slice(1)).get("q"));

async function keeps(t, o) {
  const A = account(), s = await screener(A, o), { page } = s;
  try {
    t(await keep(page) === null, "KEEP: with no filter there is nothing to keep asking", await keep(page));
    await page.fill("#scQ", "iv percentile under 10 and no report within 21 sessions");
    await page.keyboard.press("Enter");
    await until(page, () => { const b = document.getElementById("scKeep"); return b && !b.disabled; });
    t(JSON.stringify(await keep(page)) === '["Keep asking","false"]', "KEEP: a rule can be kept, and says that it does not stand yet", await keep(page));
    await until(page, () => !document.getElementById("scSince").hidden);
    const before = await page.evaluate(() => ["scT", "scRail", "scCount"].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); }));
    await page.click("#scKeep");
    await until(page, () => document.getElementById("scKeep").getAttribute("aria-pressed") === "true");
    await settle(page);
    const sent = A.calls.map(([m, p, b]) => [m, p, JSON.parse(b).asks.map((x) => x.q)]);
    t(JSON.stringify(sent) === JSON.stringify([["PUT", ASKING, [BOTH]]]), "KEEP: what stands is the printed rule and never the sentence", sent);
    t(JSON.stringify(await keep(page)) === '["Asking","true"]' && (await said(page)) === "Asked again after every close.", "KEEP: and it says that it stands", [await keep(page), await said(page)]);
    const after = await page.evaluate(() => ["scT", "scRail", "scCount"].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); }));
    t(JSON.stringify(after) === JSON.stringify(before), "KEEP: nothing on the page moves when it does", [before, after]);
    if (o && o.size === "phone") {
      const over = await page.evaluate(() => { const box = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, a = box(document.getElementById("scSaid")), b = box(document.querySelector(".sc-acts")); return { a, b, w: innerWidth }; });
      t(over.a.b <= over.b.t && over.a.l >= 0 && over.a.r <= over.w && over.a.b - over.a.t < 60, "KEEP: on a phone the answer stands above the bar", over);
      await until(page, () => !document.getElementById("scSaid").checkVisibility());
      t((await said(page)) === "Asked again after every close.", "KEEP: and it leaves by itself");
    }
    t((await s.ctx.cookies()).some((c) => c.name === "fn_asks" && c.value === "1"), "KEEP: the next page knows that something stands");
    await page.evaluate(() => document.querySelector(".sc-chips button.sc-cx, .sc-chips .sc-cx").click());
    await until(page, () => document.getElementById("scKeep").getAttribute("aria-pressed") === "false");
    t((await keep(page))[0] === "Keep asking", "KEEP: another rule is another question", await keep(page));
    await page.goBack();
    await until(page, () => document.getElementById("scKeep").getAttribute("aria-pressed") === "true");
    await page.click("#scKeep");
    await until(page, () => document.getElementById("scKeep").getAttribute("aria-pressed") === "false");
    t((await said(page)) === "No longer asked." && JSON.parse(A.calls.at(-1)[2]).asks.length === 0, "KEEP: one more press stops it", [await said(page), A.calls.at(-1)]);
    A.w.down = true;
    await page.click("#scKeep");
    await until(page, () => !document.getElementById("scKeep").disabled && document.getElementById("scSaid").textContent !== "No longer asked.");
    t((await keep(page))[1] === "false" && (await said(page)) === "Not saved. Try again.", "KEEP: what was not saved is not shown as standing", [await keep(page), await said(page)]);
    t(s.errors.length === 0, "KEEP: no error on the page", s.errors);
  } finally { await s.close(); }
}

async function news(t, o) {
  const A = account();
  await A.stand(CHEAP, SHORT);
  A.night(NIGHTS.second);
  const s = await screener(A, { ...o, q: CHEAP, marked: true, world: NIGHTS.second }), { page } = s;
  try {
    await until(page, () => document.getElementById("scSaid").textContent.length > 0);
    const text = await said(page);
    t(text === `3 new since you last looked: ${NIGHTS.came.join(", ")}.`, "NEWS: the rule that stands says who is new to it", text);
    await until(page, () => window.FlowsUI.standing && window.FlowsUI.standing.state().asks.every((x) => x.q !== "IV percentile under 5" || !x.fresh.length));
    const looked = A.calls.filter(([m]) => m === "POST").map(([, p, b]) => [p, JSON.parse(b)]);
    t(JSON.stringify(looked) === JSON.stringify([[ASKING + "/looked", { session: "2026-08-26", q: CHEAP }]]), "NEWS: seen once, and for that question alone", looked);
    await page.click("#scNamed");
    await until(page, () => document.querySelector(".sc-stand .sq-r"));
    const menu = await page.evaluate(() => { const host = document.querySelector(".sc-stand"), heads = [...host.parentElement.querySelectorAll("h4")].map((x) => x.textContent), rows = [...host.querySelectorAll(".sq-a b")].map((x) => x.textContent); return { heads, rows, first: host.compareDocumentPosition(host.parentElement.querySelector(".sc-row")) === 4 }; });
    t(JSON.stringify(menu) === JSON.stringify({ heads: ["Standing", "Ready to use"], rows: [CHEAP, SHORT], first: true }), "SCREENS: what stands comes before the ready ones", menu);
    await page.click(".sc-stand .sq-r:nth-child(2) .sq-a");
    await until(page, () => new URLSearchParams(location.hash.slice(1)).get("q") === "Dealers short gamma");
    await until(page, () => document.getElementById("scKeep").getAttribute("aria-pressed") === "true");
    t(await page.evaluate(() => !document.querySelector("#fxPop:popover-open")), "SCREENS: one press puts the rule on the page and closes the list");
    t(s.errors.length === 0, "NEWS: no error on the page", s.errors);
  } finally { await s.close(); }
}

const bar = (page) => page.evaluate(() => [...document.querySelectorAll('#fxPalL [role="option"]')].map((n) => ({ kind: n.dataset.kind, sec: n.closest("[data-sec]") ? n.closest("[data-sec]").dataset.sec : null, text: n.textContent.trim(), on: n.getAttribute("aria-selected") === "true" })));
async function sentence(t, o) {
  const A = account();
  await A.stand(CHEAP, SHORT);
  A.night(NIGHTS.second);
  const s = await screener(A, { ...o, marked: true, world: NIGHTS.second }), { page } = s;
  try {
    await page.evaluate(() => { document.cookie = "fx_recent=SYA101; Path=/flows"; });
    await page.keyboard.press("Control+K");
    await page.waitForSelector("#fxPal[open]");
    await until(page, () => document.querySelectorAll('#fxPalL [data-kind="stand"]').length === 2);
    const open = await bar(page), stand = open.filter((r) => r.kind === "stand");
    t(open.slice(0, 2).every((r) => r.sec === "stand") && JSON.stringify(stand.map((r) => r.text)) === JSON.stringify([CHEAP + "3 new", SHORT + stand[1].text.slice(SHORT.length)]) && /^\d+$/.test(stand[1].text.slice(SHORT.length)), "BAR: what stands is listed first, with what is new and otherwise its count", stand);
    t(open.findIndex((r) => r.on) === 2, "BAR: Enter still opens what it opened before", open.findIndex((r) => r.on));
    const over = await page.evaluate(() => { const d = document.getElementById("fxPal"); return [d.scrollWidth - d.clientWidth, [...document.querySelectorAll('#fxPalL [data-kind="stand"]')].map((n) => Math.round(n.getBoundingClientRect().height))]; });
    const near = await page.evaluate(() => { const l = document.querySelector('#fxPalL [data-kind="stand"]').closest(".is-chips"), r = document.createRange(), h = l.querySelector("h1, h2, h3, h4, .qb-gh, [id]") || l.firstElementChild; r.selectNodeContents(h); const a = r.getBoundingClientRect(), b = l.querySelector('[data-kind="stand"]').getBoundingClientRect(); return [h.textContent, a.right, b.left, a.bottom, b.top].map((x) => (typeof x === "number" ? Math.round(x) : x)); });
    t(near[0] === "Standing" && (near[2] - near[1] >= 6 || near[4] >= near[3]), "BAR: the word beside the row keeps clear of it", near);
    t(over[0] <= 0 && over[1].every((x) => x >= (o && o.size === "phone" ? 44 : 32)), "BAR: the row fits, and a finger can hit it", over);
    for (const [text, want] of [["iv percentile under 10 and no report within 21 sessions", BOTH], ["show me tech with iv percentile over 90", "Technology, IV percentile over 90"]]) {
      await page.fill("#fxPalQ", text);
      await until(page, () => document.querySelector('#fxPalL [data-kind="rule"]'));
      const rows = await bar(page), rule = rows.find((r) => r.kind === "rule");
      t(rule.text === "Screen" + want && rule.on && rows[0].kind === "rule", `BAR: a sentence that is a rule is shown as that rule, and is what Enter opens (${text})`, rows.slice(0, 3));
    }
    for (const text of ["iv percentile under 10 and something odd", "what is unusual today", "SYA101", "apple inc", "top"]) {
      await page.fill("#fxPalQ", text);
      await settle(page);
      await page.waitForTimeout(120);
      t(!(await bar(page)).some((r) => r.kind === "rule"), `BAR: a sentence read in part is not a rule (${text})`, (await bar(page)).slice(0, 3));
    }
    await page.fill("#fxPalQ", "dealers short gamma");
    await until(page, () => document.querySelector('#fxPalL [data-kind="rule"]'));
    await page.keyboard.press("Enter");
    await until(page, () => new URLSearchParams(location.hash.slice(1)).get("q") === "Dealers short gamma" && !document.querySelector("#fxPal[open]"));
    t((await shownRule(page)) === SHORT, "BAR: and the Screener opens on it");
    if (!o || o.size !== "phone") {
      await page.keyboard.press("Control+K");
      await page.fill("#fxPalQ", "insiders buying over $1m");
      await until(page, () => document.querySelector("#fxPalP .qb-keep"));
      await page.click("#fxPalP .qb-keep");
      await until(page, () => /It stands/.test(document.getElementById("fxPalP").textContent));
      const kept = JSON.parse(A.calls.at(-1)[2]).asks.map((x) => x.q);
      t(JSON.stringify(kept) === JSON.stringify([CHEAP, SHORT, "Insiders net buying over $1M"]), "BAR: it can be kept from here as well", kept);
    }
    t(!s.asked.concat(A.calls.map((c) => c[1])).some((u) => /\/api\/flows\/ask/.test(u)), "BAR: and no model is asked for any of it");
    t(s.errors.length === 0, "BAR: no error on the page", s.errors);
  } finally { await s.close(); }
}

const tile = (page) => page.evaluate(() => { const n = document.querySelector("#hmVerdict"), b = n.getBoundingClientRect(), m = n.querySelector(".hm-stand"), at = (x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }; return { box: [b.left, b.top, b.width, b.height].map(Math.round), text: at(n.querySelector(".hm-verdict-text")), time: n.querySelector(".hm-verdict-meta time") ? at(n.querySelector(".hm-verdict-meta time")) : null, mark: m && m.checkVisibility() ? [m.textContent, m.getAttribute("href"), m.getAttribute("aria-label")] : null, meta: n.querySelector(".hm-verdict-meta").scrollWidth - n.querySelector(".hm-verdict-meta").clientWidth }; });
async function home(t, { size = "desk", edits = null, fresh = true } = {}) {
  const A = account();
  await A.stand(CHEAP, SHORT);
  if (fresh) A.night(NIGHTS.second);
  let go = null;
  const hold = new Promise((ok) => { go = ok; });
  const patch = edits ? edits : null, v = await openHome(browser, { viewport: { width: SIZES[size][0], height: SIZES[size][1] }, design: true, shell: true, reduced: true, coarse: size === "phone", cookie: "fn_asks=2", mutate: (html) => standingShell(html, true), patch, onRoute: async (route, u) => { if (!u.pathname.startsWith("/api/me/asks")) return false; await hold; await A.wire(route); return true; } });
  try {
    await until(v.page, () => document.querySelector("#hmVerdict .hm-verdict-by") && window.FlowsUI && window.FlowsUI.standing);
    await v.page.waitForTimeout(500);
    const before = await tile(v.page);
    go();
    if (fresh) await until(v.page, () => document.querySelector(".hm-stand")).catch(() => null); else { await until(v.page, () => window.FlowsUI.standing.state().asks.length === 2); await settle(v.page); }
    const after = await tile(v.page);
    if (fresh) t(JSON.stringify(after.mark) === JSON.stringify(["3 new", "/flows/screen/#q=" + encodeURIComponent(CHEAP), `Standing question, ${CHEAP}: 3 new: ${NIGHTS.came.join(", ")}`]), "HOME: what is new stands in the head of the Neuron's tile and opens its rule", after.mark);
    else t(after.mark === null, "HOME: with nothing new it is silent", after.mark);
    t(JSON.stringify([before.box, before.text, before.time]) === JSON.stringify([after.box, after.text, after.time]) && after.meta <= before.meta, "HOME: and nothing in the tile moves", [before, after]);
    t(v.errors.length === 0, "HOME: no error on the page", v.errors);
  } finally { await v.context.close(); }
}

async function shell(t) {
  const off = await pageHTML({ FLOWS_ASKS: "off" }), none = await pageHTML({}), on = await pageHTML({ FLOWS_ASKS: "on" }), own = await pageHTML({ FLOWS_ASKS: "owner" }), alone = await pageHTML({ FLOWS_ASKS: "on", FLOWS_DESIGN: "off" }).catch(() => "");
  t(off === none && own === none && !/\bstanding/.test(none), "SWITCH: off, unset and the owner's own leave a member's page byte for byte as it was");
  const added = on.replace(/\n?<i hidden data-defer="standing[^>]*><\/i>/g, "");
  t(added === none, "SWITCH: on adds three lines that load nothing by themselves", [on.length - none.length]);
  t(on.split(STANDING_SCRIPT).length === 2 && on.split("/assets/js/flows-screen.bundle.js").length === 2 && on.includes('data-defer="standing-store"') && !alone.includes("standing"), "SWITCH: the Screener does not load its own engine twice", STANDING_GROUPS);
  t(standingShell("<p>no bar</p></body>", true) === "<p>no bar</p></body>" && standingShell(on, true) === on, "SWITCH: a page without the bar gets nothing, and nothing is added twice");
}

const RUNS = [["shell", shell, {}], ["keeps", keeps, {}], ["keeps-phone", keeps, { size: "phone" }], ["news", news, {}], ["news-phone", news, { size: "phone" }], ["sentence", sentence, {}], ["sentence-phone", sentence, { size: "phone" }], ["sentence-wide", sentence, { size: "wide" }], ["home", home, {}], ["home-phone", home, { size: "phone" }], ["home-wide", home, { size: "wide" }], ["home-quiet", home, { fresh: false }]];
const SCREEN = "/assets/js/flows-screen.js", BAR = "/assets/js/flows-bar.js", KIT = "/assets/js/flows-bar-kit.bundle.js", OVER = "/assets/js/flows-overview.js", STAND = "/assets/js/flows-standing.js";
const PLANTS = [
  ["the button open for no rule", keeps, SCREEN, [["    keepBox.disabled = !q || keeping;\n", "    keepBox.disabled = keeping;\n"]], /with no filter there is nothing/],
  ["the sentence kept and not the rule", keeps, SCREEN, [['shown.length && ctx.run.applied.every(Boolean) ? K.printQuery(shown) : "")', 'shown.length ? document.getElementById("scQ").value || K.printQuery(shown).toLowerCase() : "")']], /printed rule and never the sentence|THREW/],
  ["shown as standing though it was not saved", keeps, SCREEN, [["return !r.ok ? r.said : had", "if (!r.ok) keepBox.dataset.lie = \"1\"; return had"]], /not saved is not shown/],
  ["news told and never marked as seen", news, SCREEN, [["    A.look(q);\n", ""]], /THREW|seen once/],
  ["every question marked as seen", news, SCREEN, [["    A.look(q);\n", "    A.look();\n"]], /for that question alone/],
  ["the list left open over the page", news, SCREEN, [['if (e.target instanceof Element && e.target.closest("a")) UI.closeInfo();', "void e;"]], /closes the list/],
  ["Enter opens the first question", sentence, KIT, [["findIndex(", "findIndex(()=>!0)&&[].findIndex("]], /Enter still opens|THREW/, true],
  ["a sentence read in part taken as a rule", sentence, BAR, [["return r.ok ? { kind: \"rule\"", "return r.ok || (r.left || []).length ? { kind: \"rule\""], ["q: r.q, score: 0, href: \"/flows/screen/#q=\" + encodeURIComponent(r.q) } : null;", "q: r.q || said, score: 0, href: \"/flows/screen/#q=\" + encodeURIComponent(r.q || said) } : null;"]], /read in part is not a rule/],
  ["the answer in the list's way on a phone", keeps, "/assets/css/flows-lux-screen.css", [['  .sc-said[data-kind="over"] { position: fixed;', '  .sc-said[data-kind="over"] { position: static;']], /nothing on the page moves/, false, { size: "phone" }],
  ["the row's word under its first question", sentence, "/assets/css/flows-bar.css", [[".qb-g.is-chips { display: grid; grid-template-columns: 64px", ".qb-g.is-chips { display: grid; grid-template-columns: 52px"]], /keeps clear of it/],
  ["the mark drawn with nothing new", home, OVER, [["    if (!line || !by) return;", "    if (!by) return; if (!line) { by.after(h(\"a\", { class: \"hm-stand\", href: \"/flows/screen/\" }, \"0 new\")); return; }"]], /it is silent/, false, { fresh: false }],
  ["the mark in the time's way on a narrow tile", home, "/assets/css/flows-lux-home.css", [['.hm-verdict-h:has(.hm-sum-mark:not([hidden])) .hm-stand { order: 1; }', '.hm-verdict-h:has(.hm-sum-mark:not([hidden])) .hm-stand { order: 0; }']], /nothing in the tile moves/],
  ["the name left beside the mark on a phone", home, "/assets/css/flows-lux-home.css", [['.hm-verdict-h:has(.hm-stand) .hm-verdict-by {', '.hm-verdict-h:has(.hm-never) .hm-verdict-by {']], /nothing in the tile moves/, false, { size: "phone" }],
];

const ONLY = process.env.SP_ONLY ? new RegExp(process.env.SP_ONLY) : null, wrong = [];
browser = await launch();
async function run(step, o) {
  const bad = [], t = (ok, why, got) => { checks++; if (!ok) bad.push(why + (got === undefined ? "" : ": " + String(JSON.stringify(got)).slice(0, 420))); };
  try { await step(t, o); } catch (e) { bad.push("THREW " + String(e.message).split("\n")[0]); }
  return bad;
}
try {
  for (const [name, step, o] of RUNS) {
    if (ONLY && !ONLY.test(name)) continue;
    const bad = await run(step, o);
    if (bad.length) wrong.push(...bad.map((x) => name + ": " + x));
    if (ONLY || bad.length) console.log((bad.length ? "RED " : "ok ") + name + bad.map((x) => "\n  " + x).join(""));
  }
  let caught = 0;
  for (const [name, step, file, list, want, loose, o] of PLANTS) {
    if (ONLY && !ONLY.test("planted " + name)) continue;
    let edits = { [file]: list };
    if (loose) {
      const src = fs.readFileSync(path.join(ROOT, file), "utf8"), at = /rows:(\w+),pick:Math\.max\(0,\1\.findIndex\((\w+)=>\2\.sec!=="stand"\)\)/.exec(src);
      assert.ok(at, "the built kit holds the rule that a planted build turns");
      edits = { [file]: [[at[0], `rows:${at[1]},pick:0`]] };
    }
    const bad = await run(step, { ...(o || {}), edits });
    if (bad.some((x) => want.test(x))) { caught++; if (ONLY) console.log("caught " + name + "\n  " + bad.join("\n  ")); } else { console.log("MISSED " + name + "\n  " + bad.join("\n  ")); wrong.push("PLANTED WRONG BUILD NOT CAUGHT: " + name); }
  }
  assert.deepEqual(wrong, [], wrong.length + " of " + checks);
  console.error = quiet;
  console.log(`flows-standing-page-render: ${checks} checks, ${caught} planted wrong builds caught`);
} finally { await browser.close(); }
