import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import { STANDING_GROUPS } from "../shared/flows-standing-shell.js";
import * as STORE from "../server/member-store.js";
import * as ASKS from "../server/asks.js";
import * as ROUTE from "../server/routes/flows-asks.js";
import * as ME from "../server/routes/flows-me.js";
import { memberSchemaSql } from "./lib/member-world.mjs";
import { ALICE, KEY, build, universeWith } from "./lib/standing-battery.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const NIGHT_ONE = [["SYA100", 5], ["SYB101", 8], ["SYC102", 40], ["SYD103", 70]];
const NIGHT_TWO = [["SYA100", 5], ["SYB101", 40], ["SYC102", 4], ["SYE104", 3], ["SYD103", 70]];
const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Questions</title>
<link rel="stylesheet" href="/assets/css/base.css"><link rel="stylesheet" href="/assets/css/flows.css"><link rel="stylesheet" href="/assets/css/flows-standing.css"></head>
<body class="flows-body" data-flows-page="bare"><main id="flowsMain"><h1>Questions</h1><section id="host" aria-label="Standing questions"></section></main>
${STANDING_GROUPS.map(([name, src]) => `<i hidden data-defer="${name}" data-src="${src}"></i>`).join("")}
<script src="/assets/js/flows-ui.js" defer></script><script src="/assets/js/flows-standing.js" defer></script></body></html>`;
const quiet = console.error;
console.error = () => {};
const browser = await launch(), schemaSql = memberSchemaSql();

async function open({ server = true, mutate = {}, viewport = { width: 1100, height: 700 }, touch = false, fail = null, block = false, off = false } = {}) {
  const w = build({ store: STORE, asks: ASKS, route: ROUTE, me: ME }, { schemaSql, payloads: { universe: universeWith("2026-08-24", NIGHT_ONE) }, env: { MEMBER_STATE_KEY: server ? KEY : "", ...(off ? { FLOWS_ASKS: "off" } : {}) }, push: () => server });
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch }), errors = [], calls = [], state = { fail };
  if (block) await ctx.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }); });
  const wire = async (page) => {
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route("**/*", async (route) => {
      const r = route.request(), u = new URL(r.url());
      if (u.pathname.startsWith("/assets/")) {
        const f = path.join(ROOT, u.pathname);
        if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
        const body = fs.readFileSync(f, mutate[u.pathname] ? "utf8" : null);
        return route.fulfill({ contentType: MIME[path.extname(f)] || "application/octet-stream", body: mutate[u.pathname] ? mutate[u.pathname](body) : body });
      }
      if (u.pathname.startsWith("/api/me/asks")) {
        calls.push(r.method() + " " + u.pathname);
        if (state.fail && (r.method() !== "GET" || state.fail === 401)) return route.fulfill({ status: state.fail, contentType: "application/json", body: '{"error":{"code":"x"}}' });
        const out = await w.call(r.method(), u.pathname, { tag: r.headers()["if-match"], raw: r.postData() || undefined, member: ALICE });
        return route.fulfill({ status: out.status, contentType: "application/json", body: out.text });
      }
      if (u.pathname === "/api/flows/universe") { calls.push("UNI " + u.search); return route.fulfill({ contentType: "application/json", body: JSON.stringify(w.payloads.universe) }); }
      if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
      return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });
  };
  const visit = async () => {
    const page = await ctx.newPage();
    await wire(page);
    await page.goto("https://example.test/flows/", { waitUntil: "load" });
    await page.waitForFunction(() => window.FlowsUI && window.FlowsUI.standing);
    await page.evaluate(() => { window.__m = window.FlowsUI.standing.mount(document.getElementById("host"), { empty: "Nothing asked yet." }); return window.FlowsUI.standing.load(); });
    return page;
  };
  return { w, ctx, errors, calls, state, visit, page: await visit(), close: () => ctx.close() };
}

const rows = (page) => page.$$eval(".sq-r", (all) => all.map((r) => ({ label: r.querySelector("b").textContent, said: [...r.querySelectorAll(".sq-n")].map((x) => x.textContent).join("|"), fresh: (r.querySelector(".sq-f") || {}).textContent || null, href: r.querySelector("a").getAttribute("href") })));
const keep = (page, q, o) => page.evaluate(([q, o]) => window.FlowsUI.standing.keep(q, o), [q, o || {}]);
const cookie = async (x) => ((await x.ctx.cookies("https://example.test/flows/")).find((c) => c.name === "fn_asks") || {}).value || null;
const status = (page) => page.$eval(".sq-s", (n) => n.textContent);

async function battery(mutate = {}) {
  const bad = [];
  let n = 0;
  const same = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${m} (${JSON.stringify(a)} is not ${JSON.stringify(b)})`); };
  const must = (c, m) => { n++; if (!c) bad.push(m); };
  for (const server of [false, true]) {
    const at = server ? "ACCOUNT" : "DEVICE", x = await open({ server, mutate });
    try {
      same([await rows(x.page), await status(x.page), await cookie(x)], [[], "Nothing asked yet.", null], `${at}: nothing asked, nothing drawn, no mark in the cookie`);
      const kept = await keep(x.page, "IV percentile under 10", { name: "Cheap <b>to</b> its year" });
      same([kept.ok, kept.said], [true, server ? "" : "Kept on this device."], `${at}: a question is kept and says where`);
      same(await rows(x.page), [{ label: "Cheap b to /b its year", said: "2 names", fresh: null, href: "/flows/screen/#q=IV%20percentile%20under%2010" }], `${at}: answered at once, its name printed as text`);
      same(await cookie(x), "1", `${at}: the next page knows there is something to read`);
      if (!server) must(x.calls.some((c) => c === "UNI ?cols=t,ivp"), `DEVICE: only the columns its rules need are read (${x.calls.join(" ")})`);
      const bad1 = await keep(x.page, "what is hot");
      must(bad1.ok === false && bad1.said === "Part of this could not be read.", `${at}: a rule that cannot be read says so (${bad1.said})`);
      x.w.payloads.universe = universeWith("2026-08-25", NIGHT_TWO);
      const next = await x.visit();
      same(await rows(next), [{ label: "Cheap b to /b its year", said: "3 names", fresh: "2 new: SYC102, SYE104", href: "/flows/screen/#q=IV%20percentile%20under%2010" }], `${at}: after the next close it says who is new`);
      same(await next.evaluate(() => window.FlowsUI.standing.line()), { q: "IV percentile under 10", href: "/flows/screen/#q=IV%20percentile%20under%2010", label: "Cheap b to /b its year", text: "2 new: SYC102, SYE104", more: 0 }, `${at}: and gives Home one line`);
      await next.evaluate(() => window.FlowsUI.standing.look());
      same((await rows(next)).map((r) => [r.fresh, r.said]), [[null, "3 names"]], `${at}: seen, nothing is new`);
      const third = await x.visit();
      same((await rows(third)).map((r) => r.fresh), [null], `${at}: and stays seen on the next page`);
      await keep(third, "Insiders net buying");
      const both = await rows(third);
      same(both.map((r) => r.said), ["3 names", "The last record lacks a figure this rule needs."], `${at}: a measure missing tonight is said for its own question`);
      await third.locator(".sq-more").first().click();
      must(await third.evaluate(() => document.activeElement.classList.contains("sq-name")), `${at}: Edit opens on the name`);
      await third.keyboard.press("Control+A");
      await third.keyboard.type("Quiet names");
      await third.keyboard.press("Enter");
      await third.waitForFunction(() => document.querySelector(".sq-r b").textContent === "Quiet names", null, { timeout: 4000 }).catch(() => null);
      same((await rows(third))[0].label, "Quiet names", `${at}: renamed from the keyboard`);
      await third.locator(".sq-more").first().click();
      await third.getByRole("button", { name: "Stop asking" }).first().click();
      await third.waitForFunction(() => document.querySelectorAll(".sq-r").length === 1, null, { timeout: 4000 }).catch(() => null);
      same((await rows(third)).map((r) => r.label), ["Insiders net buying"], `${at}: one press stops a question`);
      await third.evaluate(() => window.FlowsUI.standing.drop("Insiders net buying"));
      same([await rows(third), await cookie(x)], [[], null], `${at}: with none left the mark goes too`);
      same(x.errors, [], `${at}: no error on the page`);
    } finally { await x.close(); }
  }
  {
    const x = await open({ mutate });
    try {
      await keep(x.page, "IV percentile under 10");
      const other = await x.visit();
      await keep(other, "IV percentile over 60");
      const late = await keep(x.page, "Dealers short gamma");
      same([late.ok, (await rows(x.page)).map((r) => r.label)], [true, ["IV percentile under 10", "IV percentile over 60", "Dealers short gamma"]], "TWO TABS: a change made elsewhere is read first and both survive");
      const before = x.calls.length;
      const [a, b] = await Promise.all([keep(x.page, "Up on the day"), keep(x.page, "Down on the day")]);
      must(a.ok && b.ok && (await rows(x.page)).length === 5, `TWO PRESSES: run one after the other (${x.calls.slice(before).join(", ")})`);
      x.state.fail = 500;
      const lost = await keep(x.page, "Moved more than 2 typical days");
      same([lost.ok, lost.said, (await rows(x.page)).length], [false, "Not saved. Try again.", 5], "FAILED: nothing is shown as kept that was not");
      const box = await x.page.locator(".sq-more").first().boundingBox();
      must(box.width >= 24 && box.height >= 24, `TARGET: 24 px (${Math.round(box.width)}x${Math.round(box.height)})`);
    } finally { await x.close(); }
  }
  {
    const x = await open({ server: false, block: true, mutate });
    try { const r = await keep(x.page, "IV percentile under 10"); same([r.ok, r.said], [false, "This browser does not keep data for the site."], "BLOCKED: a browser that keeps nothing is said"); } finally { await x.close(); }
  }
  {
    const x = await open({ off: true, mutate });
    try { same([await rows(x.page), await x.page.evaluate(() => window.FlowsUI.standing.state().mode), await cookie(x)], [[], "off", null], "OFF: nothing is drawn"); } finally { await x.close(); }
  }
  {
    const x = await open({ fail: 401, mutate });
    try { same(await status(x.page), "Your session has ended. Sign in again.", "SIGNED OUT: said in place"); } finally { await x.close(); }
  }
  {
    const x = await open({ viewport: { width: 390, height: 800 }, touch: true, mutate });
    try {
      await keep(x.page, "IV percentile under 10, No report within 21 sessions, Dealers short gamma");
      await x.page.locator(".sq-more").first().tap();
      const m = await x.page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll(".sq-r a, .sq-r button, .sq-r input")].filter((n) => { const b = n.getBoundingClientRect(); return b.width && b.height < 43.5; }).map((n) => n.className + " " + n.getBoundingClientRect().height), size: getComputedStyle(document.querySelector(".sq-name")).fontSize }));
      must(m.over <= 0, `PHONE: no sideways scroll (${m.over})`);
      same([m.small, m.size], [[], "16px"], "PHONE: 44 px targets and a 16 px field");
    } finally { await x.close(); }
  }
  return { bad, n };
}

const real = await battery();
assert.deepEqual(real.bad, [], `${real.bad.length} of ${real.n}`);
const FILE = "/assets/js/flows-standing.js";
const PLANTS = [
  ["seen but never kept", [["    keepDevice(S.doc);\n    show(S.doc.map((x, i) => ({ ...K.viewAsk", "    show(S.doc.map((x, i) => ({ ...K.viewAsk"]]],
  ["the other tab overwritten", [["if (r.status === 412) { await load(true); continue; }", "if (r.status === 412) { S.version += 1; continue; }"]]],
  ["a failure shown as kept", [["return { ok: false, said: r.json && r.json.said ? r.json.said :", "show([...S.asks, S.asks[0]]); return { ok: false, said: r.json && r.json.said ? r.json.said :"]]],
  ["storage refused in silence", [["return saved ? { ok: true, said: SAID.device } : { ok: false, said: SAID.blocked };", "return { ok: true, said: SAID.device };"]]],
  ["the whole record read", [["\"?cols=\" + list.join(\",\")", "\"\""]]],
  ["the mark never cleared", [["=; Path=/flows; Max-Age=0; SameSite=Lax", "=1; Path=/flows; Max-Age=60; SameSite=Lax"]]],
  ["two presses at once", [["const next = queue.then(async () => {", "const next = Promise.resolve().then(async () => {"], ["for (let left = 2; left > 0; left--) {", "for (let left = 1; left > 0; left--) {"]]],
];
let killed = 0;
for (const [id, transforms] of PLANTS) {
  const mutate = { [FILE]: (src) => transforms.reduce((s, [from, to]) => { assert.equal(s.split(from).length, 2, `planted ${id}: applies once`); return s.replace(from, () => to); }, src) };
  const got = await battery(mutate).catch((e) => ({ bad: ["threw " + e.message] }));
  assert.ok(got.bad.length > 0, `planted: ${id} passes every check`);
  killed++;
}
await browser.close();
console.error = quiet;
console.log(`✓ flows-standing-render: ${real.n} assertions, ${killed} planted wrong builds caught`);
