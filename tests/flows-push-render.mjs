import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { openWaterfall } from "./lib/waterfall-world.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const MODULE = "/assets/js/flows-waterfall-push.js";
const SOURCE = readFileSync(new URL(".." + MODULE, import.meta.url), "utf8");
const KEY = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const OTHER = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const raw = (s) => Array.from(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64"));

const SAID = {
  unsupported: "This browser cannot show notifications from a page.",
  home: "On an iPhone, use Share, then Add to Home Screen. Open the Waterfall from there to turn notifications on.",
  denied: "Notifications are blocked for this site in the browser's settings.",
  off: "Off on this device.",
  on: "On for this device.",
  unavailable: "Notifications cannot be reached right now.",
  closed: "Notifications are not open for this site right now.",
  failOn: "Could not turn on. Try again.",
  failOff: "Could not turn off. Try again.",
  failTest: "The test was not sent. Try again.",
  sent: "A test was sent to this device.",
  later: "A test was sent a moment ago. Try again in a minute.",
};

function stubs() {
  return ({ permission, grant, supported, existing, ios }) => {
    const P = (window.__push = { asked: 0, subscribeCalls: [], unsubscribed: 0, registered: [], permission, grant, sub: null });
    if (ios) Object.defineProperty(navigator, "standalone", { configurable: true, value: ios === "app" });
    if (!supported) {
      try { delete window.PushManager; } catch {}
      window.PushManager = undefined;
      return;
    }
    const mkSub = (endpoint, keyBytes) => ({
      endpoint,
      options: { applicationServerKey: new Uint8Array(keyBytes).buffer },
      toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" } }; },
      async unsubscribe() { P.unsubscribed++; P.sub = null; return true; },
    });
    if (existing) P.sub = mkSub(existing.endpoint, existing.key);
    window.Notification = class { static get permission() { return P.permission; } static async requestPermission() { P.asked++; P.permission = P.grant; return P.permission; } };
    window.PushManager = function PushManager() {};
    const pushManager = {
      async getSubscription() { return P.sub; },
      async subscribe(o) {
        const bytes = Array.from(new Uint8Array(o.applicationServerKey instanceof ArrayBuffer ? o.applicationServerKey : o.applicationServerKey.buffer || []));
        P.subscribeCalls.push({ userVisibleOnly: o.userVisibleOnly, key: typeof o.applicationServerKey === "string" ? o.applicationServerKey : bytes });
        P.sub = mkSub("https://fcm.googleapis.com/fcm/send/fake-" + P.subscribeCalls.length, bytes);
        return P.sub;
      },
    };
    const reg = { pushManager, scope: location.origin + "/flows/" };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      async register(url, o) { P.registered.push([url, o && o.scope]); return reg; },
      async getRegistration() { return P.registered.length || P.sub ? reg : undefined; },
      ready: Promise.resolve(reg),
    } });
  };
}

async function open(browser, { push = true, viewport, init = {}, server: serverIn = {}, served = {} } = {}) {
  const server = { ...serverIn };
  const calls = [];
  const state = { n: server.n ?? 0, testCount: 0 };
  const before = async (page) => {
    await page.addInitScript(stubs(init), { permission: "default", grant: "granted", supported: true, existing: null, ios: null, ...init });
    await page.route("**/api/flows/push**", async (route) => {
      const req = route.request();
      const u = new URL(req.url());
      const body = req.postData() ? JSON.parse(req.postData()) : null;
      calls.push({ method: req.method(), path: u.pathname, body });
      const reply = (status, value, headers = {}) => route.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(value) });
      if (server.down) return reply(503, { error: { code: "push_unavailable", message: "x" } });
      if (server.gone && u.pathname === "/api/flows/push" && req.method() === "GET") return reply(404, { error: { code: "push_off", message: "x" } });
      if (u.pathname === "/api/flows/push" && req.method() === "GET") return reply(200, { v: 1, mode: "owner", key: server.key || KEY, n: state.n });
      if (u.pathname === "/api/flows/push" && req.method() === "POST" && server.abortPost) return route.abort();
      if (u.pathname === "/api/flows/push" && req.method() === "POST") {
        if (server.failPost) return reply(503, { error: { code: "push_unavailable", message: "x" } });
        if (server.refuse) return reply(400, { error: { code: "invalid_subscription", message: "x" } });
        state.n = Math.max(state.n, 1);
        return reply(200, { ok: true, n: state.n });
      }
      if (u.pathname === "/api/flows/push" && req.method() === "DELETE" && server.failDelete) return reply(503, { error: { code: "push_unavailable", message: "x" } });
      if (u.pathname === "/api/flows/push" && req.method() === "DELETE" && server.abortDelete) return route.abort();
      if (u.pathname === "/api/flows/push" && req.method() === "DELETE") { state.n = Math.max(0, state.n - 1); return reply(200, { ok: true, n: state.n }); }
      if (u.pathname === "/api/flows/push/test" && server.failTest) return reply(503, { error: { code: "push_unavailable", message: "x" } });
      if (u.pathname === "/api/flows/push/test") {
        state.testCount++;
        return state.testCount > 1 ? reply(429, { error: { code: "rate_limited", message: "x" } }, { "Retry-After": "50" }) : reply(200, { ok: true, tally: { sent: 1 } });
      }
      return reply(405, { error: { code: "method_not_allowed", message: "x" } });
    });
  };
  const w = await openWaterfall(browser, { push, viewport, before, served });
  return { ...w, calls, server };
}

const msg = (page) => page.$eval("#wfPushMsg", (e) => e.textContent);
const shown = (page) => page.$$eval("#wfPushDlg .x button", (bs) => bs.filter((b) => !b.hidden).map((b) => b.id));
const until = async (page, fn, arg, ms = 5000) => {
  try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; }
};
const openDialog = async (page) => {
  await page.click("#wfPushBtn");
  await until(page, () => { const d = document.getElementById("wfPushDlg"); return d && d.open; });
};
const settled = (page, text) => until(page, (t) => { const e = document.getElementById("wfPushMsg"); return e && e.textContent.startsWith(t); }, text);

const press = async (page, id) => {
  const ready = await page.$eval("#" + id, (b) => !b.hidden && !b.disabled && b.getClientRects().length > 0).catch(() => false);
  if (!ready) throw new Error("#" + id + " cannot be pressed: " + (await msg(page).catch(() => "no dialog")));
  await page.click("#" + id, { timeout: 3000 });
};

const SCENES = [
  ["no bell when the switch does not admit the member", { push: false }, async ({ page }, want) => {
    const html = await page.content();
    want(!(await page.$("#wfPushBtn")) && !(await page.$("#wfPushDlg")) && !html.includes('data-defer="fall-push"'), "OFF: a page the switch does not admit carries no bell, no dialog and no deferred control");
    want(Boolean(await page.$('link[rel="manifest"]')), "and it still installs as an app, as every page does");
  }],
  ["turn on, test, turn off", {}, async ({ page, calls }, want) => {
    const btn = await page.$("#wfPushBtn");
    want(btn && (await btn.getAttribute("aria-haspopup")) === "dialog" && (await btn.getAttribute("aria-label")) === "Notifications", "BELL: a labelled button opens a dialog");
    want(!(await page.evaluate(() => [...document.scripts].some((s) => s.src.includes("flows-waterfall-push.js")))), "and its code is not loaded before it is asked for");
    await openDialog(page);
    await settled(page, SAID.off);
    want((await msg(page)) === SAID.off && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOn", "wfPushX"]), `OFF: this device is off, with Turn on (${await msg(page)} ${await shown(page)})`);
    want(calls.filter((c) => c.method === "GET").length === 1 && calls.every((c) => c.method === "GET"), "reading the state asks once and writes nothing");
    await press(page, "wfPushOn");
    await settled(page, SAID.on);
    const P = await page.evaluate(() => window.__push);
    want(P.asked === 1, "ON: the browser is asked for permission once");
    want(JSON.stringify(P.registered) === JSON.stringify([["/flows/push-sw.js", "/flows/"]]), "the service worker is registered under /flows/ (" + JSON.stringify(P.registered) + ")");
    want(P.subscribeCalls.length === 1 && P.subscribeCalls[0].userVisibleOnly === true && JSON.stringify(P.subscribeCalls[0].key) === JSON.stringify(raw(KEY)), "the push service is given the server's key as bytes, every message shown");
    const post = calls.find((c) => c.method === "POST" && c.path === "/api/flows/push");
    want(post && post.body.endpoint === "https://fcm.googleapis.com/fcm/send/fake-1" && post.body.keys && post.body.keys.auth, "and the subscription is sent to the site");
    want((await msg(page)) === SAID.on && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOff", "wfPushTest", "wfPushX"]), `and the dialog says on, with Turn off and Send a test (${await msg(page)})`);
    await press(page, "wfPushTest");
    await settled(page, SAID.sent);
    want((await msg(page)) === SAID.sent, `TEST: a test is sent (${await msg(page)})`);
    await press(page, "wfPushTest");
    await settled(page, SAID.later);
    want((await msg(page)) === SAID.later, `and a second within a minute says to wait, not that it was sent (${await msg(page)})`);
    await press(page, "wfPushOff");
    await settled(page, SAID.off);
    const del = calls.find((c) => c.method === "DELETE");
    const P2 = await page.evaluate(() => window.__push);
    want(del && del.body && del.body.endpoint === "https://fcm.googleapis.com/fcm/send/fake-1" && P2.unsubscribed === 1 && (await msg(page)) === SAID.off, "OFF AGAIN: the site forgets this device and the browser lets go of it");
    await press(page, "wfPushX");
    want(!(await page.$eval("#wfPushDlg", (d) => d.open)), "Close closes the dialog");
  }],
  ["an iPhone tab", { init: { supported: false, ios: "tab" } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.home);
    want((await msg(page)) === SAID.home && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushX"]), `IPHONE TAB: an iPhone tab, which has no push, is told to add the Waterfall to the Home Screen first (${await msg(page)})`);
    const links = await page.evaluate(() => ({ m: (document.querySelector('link[rel="manifest"]') || {}).href || null, i: (document.querySelector('link[rel="apple-touch-icon"]') || {}).href || null }));
    want(/\/assets\/data\/flows-app\.webmanifest\?v=\d+$/.test(links.m || "") && /\/assets\/img\/flows-icon-180\.png\?v=\d+$/.test(links.i || ""), "and the page carries the app manifest and the touch icon that Add to Home Screen reads (" + JSON.stringify(links) + ")");
    const manifest = await page.evaluate(async (u) => { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch { return null; } }, links.m);
    want(manifest && manifest.display === "standalone" && manifest.scope === "/flows/", "and the manifest it names is served, standalone over /flows/");
  }],
  ["an iPhone Home Screen app", { init: { ios: "app" } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.off);
    want((await msg(page)) === SAID.off && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOn", "wfPushX"]), `IPHONE APP: opened from the Home Screen, the Waterfall can turn notifications on (${await msg(page)})`);
  }],
  ["a browser with no push", { init: { supported: false } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.unsupported);
    want((await msg(page)) === SAID.unsupported && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushX"]), "UNSUPPORTED: a browser with no push says so and offers nothing to press");
  }],
  ["blocked in the settings", { init: { permission: "denied" } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.denied);
    want((await msg(page)) === SAID.denied && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushX"]), "DENIED: blocked in the browser's settings, nothing offered");
  }],
  ["refused at the prompt", { init: { grant: "denied" } }, async ({ page, calls }, want) => {
    await openDialog(page);
    await settled(page, SAID.off);
    await press(page, "wfPushOn");
    await settled(page, SAID.denied);
    const P = await page.evaluate(() => window.__push);
    want((await msg(page)) === SAID.denied && P.subscribeCalls.length === 0 && !calls.some((c) => c.method === "POST"), "REFUSED AT THE PROMPT: nothing is subscribed or sent");
  }],
  ["a server that cannot answer", { server: { down: true } }, async ({ page, server }, want) => {
    await openDialog(page);
    await settled(page, SAID.unavailable);
    want((await msg(page)) === SAID.unavailable && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushRetry", "wfPushX"]), "UNAVAILABLE: a server that cannot answer is said, never shown as off, and a way to try again is offered (" + (await msg(page)) + " " + (await shown(page)) + ")");
    server.down = false;
    await press(page, "wfPushRetry");
    want(await page.evaluate(() => document.activeElement && document.activeElement.id) === "wfPushX", "RETRY: focus moves to Close at once, before the button hides");
    await settled(page, SAID.off);
    want((await msg(page)) === SAID.off && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOn", "wfPushX"]), "and the read is made again and shows this device off (" + (await msg(page)) + ")");
  }],
  ["a route that is closed", { server: { gone: true } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.closed);
    want((await msg(page)) === SAID.closed && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushX"]), "CLOSED: a route that answers it is switched off says so and offers nothing but Close (" + (await msg(page)) + " " + (await shown(page)) + ")");
  }],
  ["a failed test keeps the controls", { init: { permission: "granted", existing: { endpoint: "https://fcm.googleapis.com/fcm/send/old", key: raw(KEY) } }, server: { n: 1, failTest: true } }, async ({ page, server }, want) => {
    await openDialog(page);
    await settled(page, SAID.on);
    await press(page, "wfPushTest");
    await settled(page, SAID.on + " " + SAID.failTest);
    want((await msg(page)) === SAID.on + " " + SAID.failTest && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOff", "wfPushTest", "wfPushX"]), "FAILED TEST: one failed action keeps the controls and names the action (" + (await msg(page)) + " " + (await shown(page)) + ")");
    server.failTest = false;
    await press(page, "wfPushTest");
    await settled(page, SAID.sent);
    want((await msg(page)) === SAID.sent, "and the next try clears the note (" + (await msg(page)) + ")");
  }],
  ["a failed turn on", { server: { failPost: true } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.off);
    await press(page, "wfPushOn");
    await settled(page, SAID.off + " " + SAID.failOn);
    want((await msg(page)) === SAID.off + " " + SAID.failOn && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOn", "wfPushX"]), "FAILED TURN ON: this device is still off, with Turn on, and the line says what failed (" + (await msg(page)) + " " + (await shown(page)) + ")");
  }],
  ["a dropped connection on turn on", { server: { abortPost: true } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.off);
    await press(page, "wfPushOn");
    await settled(page, SAID.off + " " + SAID.failOn);
    want((await msg(page)) === SAID.off + " " + SAID.failOn && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOn", "wfPushX"]), "A DROPPED CONNECTION IS A FAILED ACTION, not a browser refusal (" + (await msg(page)) + ")");
  }],
  ["a refused turn off", { init: { permission: "granted", existing: { endpoint: "https://fcm.googleapis.com/fcm/send/old", key: raw(KEY) } }, server: { n: 1, failDelete: true } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.on);
    await press(page, "wfPushOff");
    await settled(page, SAID.on + " " + SAID.failOff);
    want((await msg(page)) === SAID.on + " " + SAID.failOff && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOff", "wfPushTest", "wfPushX"]), "A 503 ON THE DELETE KEEPS THIS DEVICE ON and says so (" + (await msg(page)) + ")");
  }],
  ["a failed turn off", { init: { permission: "granted", existing: { endpoint: "https://fcm.googleapis.com/fcm/send/old", key: raw(KEY) } }, server: { n: 1, abortDelete: true } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.on);
    await press(page, "wfPushOff");
    await settled(page, SAID.on + " " + SAID.failOff);
    want((await msg(page)) === SAID.on + " " + SAID.failOff && JSON.stringify(await shown(page)) === JSON.stringify(["wfPushOff", "wfPushTest", "wfPushX"]), "FAILED TURN OFF: this device is still on, with its controls, and the line says what failed (" + (await msg(page)) + " " + (await shown(page)) + ")");
  }],
  ["a device already on", { init: { permission: "granted", existing: { endpoint: "https://fcm.googleapis.com/fcm/send/old", key: raw(KEY) } }, server: { n: 2 } }, async ({ page, calls }, want) => {
    await openDialog(page);
    await settled(page, SAID.on);
    want((await msg(page)) === SAID.on + " 1 other device also receives them." && calls.some((c) => c.method === "POST" && c.body.endpoint === "https://fcm.googleapis.com/fcm/send/old"), `KEPT: a device already subscribed with this key is on and is sent again, and the other devices are counted (${await msg(page)})`);
  }],
  ["a device on under an old key", { init: { permission: "granted", existing: { endpoint: "https://fcm.googleapis.com/fcm/send/old", key: raw(OTHER) } } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.off);
    want((await msg(page)) === SAID.off, "NEW KEY: a device subscribed under another key is off");
    await press(page, "wfPushOn");
    await settled(page, SAID.on);
    const P = await page.evaluate(() => window.__push);
    want(P.unsubscribed === 1 && P.subscribeCalls.length === 1 && JSON.stringify(P.subscribeCalls[0].key) === JSON.stringify(raw(KEY)), "and turning it on lets go of the old subscription and makes one under the server's key");
  }],
  ["a phone", { viewport: { width: 390, height: 844 } }, async ({ page }, want) => {
    await openDialog(page);
    await settled(page, SAID.off);
    const fit = await page.evaluate(() => {
      const d = document.getElementById("wfPushDlg").getBoundingClientRect();
      const b = [...document.querySelectorAll("#wfPushDlg .x button")].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect().height);
      return { left: d.left, right: d.right, w: innerWidth, scroll: document.documentElement.scrollWidth, minH: Math.min(...b) };
    });
    want(fit.left >= 0 && fit.right <= fit.w && fit.scroll <= fit.w && fit.minH >= 44, "PHONE: the dialog fits a 390 px screen and its buttons are 44 px tall (" + JSON.stringify(fit) + ")");
  }],
];

async function pageBattery(browser, served = {}) {
  const bad = [];
  for (const [name, o, run] of SCENES) {
    let w = null;
    try {
      w = await open(browser, { ...o, served });
      await run(w, (cond, m) => { if (!cond) bad.push(name + ": " + m); });
      if (w.R.errors.length) bad.push(name + ": page errors " + w.R.errors.join(" | "));
    } catch (e) {
      bad.push(name + ": " + String(e && e.message ? e.message : e).split("\n")[0]);
    } finally {
      if (w) await w.ctx.close();
    }
  }
  return bad;
}

const browser = await chromium.launch();
try {
  deep(await pageBattery(browser), [], "the Waterfall's notifications control turns this device on and off through the browser's push service, sends a test, and says each state it cannot change");
  const PLANTS = [
    { id: "key-sent-as-text", from: "applicationServerKey: unb64u(state.key)", to: "applicationServerKey: state.key" },
    { id: "no-permission-asked", from: "const permission = await Notification.requestPermission();", to: "const permission = \"granted\";" },
    { id: "messages-hidden", from: "userVisibleOnly: true", to: "userVisibleOnly: false" },
    { id: "unsubscribe-skipped", from: "        await sub.unsubscribe();\n      }", to: "      }" },
    { id: "delete-without-endpoint", from: "await api(\"DELETE\", API, { endpoint: sub.endpoint });", to: "await api(\"DELETE\", API, {});" },
    { id: "wait-read-as-sent", from: "if (r && r.status === 429) return set(\"later\");", to: "" },
    { id: "denied-offers-turn-on", from: "if (Notification.permission === \"denied\") return set(\"denied\");", to: "" },
    { id: "old-key-kept", from: "if (sub && !sameKey(sub)) { await sub.unsubscribe(); sub = null; }", to: "" },
    { id: "scope-of-the-page", from: "const SCOPE = \"/flows/\";", to: "const SCOPE = \"/flows/waterfall/\";" },
    { id: "iphone-told-unsupported", from: "if (!supported()) return set(homeScreen() ? \"home\" : \"unsupported\");", to: "if (!supported()) return set(\"unsupported\");" },
    { id: "desktop-told-iphone-steps", from: "const homeScreen = () => typeof navigator !== \"undefined\" && navigator.standalone === false;", to: "const homeScreen = () => true;" },
    { id: "retry-not-offered", from: "    show(\"wfPushRetry\", state.view === \"unavailable\");\n", to: "" },
    { id: "failed-test-hides-controls", from: "set(\"on\", SAID.failTest)", to: "set(\"unavailable\")" },
    { id: "failed-off-hides-controls", from: "set(\"on\", SAID.failOff)", to: "set(\"unavailable\")" },
    { id: "closed-read-as-unavailable", from: "return set(\"closed\");", to: "return set(\"unavailable\");" },
    { id: "dropped-post-read-as-refused", from: "try { r = await api(\"POST\", API, sub.toJSON()); } catch { r = null; }", to: "r = await api(\"POST\", API, sub.toJSON());" },
    { id: "delete-status-ignored", from: "        if (!r.ok) throw new Error(String(r.status));\n", to: "" },
    { id: "failed-on-hides-controls", from: "set(\"off\", SAID.failOn)", to: "set(\"unavailable\")" },
    { id: "unavailable-read-as-off", from: "if (!r || !r.ok || !r.value || typeof r.value.key !== \"string\") return set(\"unavailable\");", to: "if (!r || !r.ok || !r.value || typeof r.value.key !== \"string\") return set(\"off\");" },
  ];
  let killed = 0;
  for (const p of PLANTS) {
    eq(SOURCE.split(p.from).length, 2, `planted ${p.id}: its target is in the served module once`);
    const bad = await pageBattery(browser, { [MODULE]: SOURCE.replace(p.from, p.to) });
    if (process.env.PUSH_SHOW) console.log(p.id + " -> " + (bad[0] || "not caught"));
    const caught = bad.length > 0;
    ok(caught, `planted: ${p.id} is caught by the page battery`);
    if (caught) killed++;
  }
  eq(killed, PLANTS.length, "every planted wrong build of the control fails");
} finally {
  await browser.close();
}

console.log(`flows-push-render: ${checks} checks passed`);
