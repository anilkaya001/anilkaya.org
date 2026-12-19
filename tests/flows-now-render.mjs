import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { ROOT } from "./lib/market-fixtures.mjs";
import { dropKeeper } from "./lib/inert-keeper.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const TOKEN = "0123456789abcdef";
const DASH = "\u2014";
const HTML = PAGES.nowPage({ username: "test" });
const SCRIPT = (HTML.match(/\/assets\/js\/[^"'?\s]*now[^"'?\s]*\.js/) || [""])[0];
ok(SCRIPT && fs.existsSync(path.join(ROOT, SCRIPT)), "nowPage loads its script from /assets/js/: " + SCRIPT);
const T0 = 1767225600;
const ROWS = [
  ["NVDA", "C", 140, "2026-06-19", 4200000, 3400000, 800000],
  ["TSLA", "P", 250, "2026-05-15", 900000, 700000, 200000],
  ["AAPL", "C", 230, "2026-07-17", 3006268, 400000, 2200000],
  ["NVDA", "P", 120, "2026-06-19", 3100000, 500000, 2600000],
  ["SPY", "P", 540, "2026-04-17", 7800000, 6000000, 1800000],
  ["MSFT", "C", 450, "2026-09-18", 2980960, 750000, 750000],
  ["AMD", "P", 160, "2026-05-15", 640000, 100000, 150000],
  ["META", "C", 600, "2026-08-21", 1150000, 1000000, 150000],
  ["QQQ", "C", 480, "2026-04-17", 5300000, 1200000, 4100000],
  ["AMZN", "P", 210, "2026-06-19", 380000, 300000, 80000],
  ["GOOGL", "C", 190, "2026-12-18", 2050000, null, null],
  ["IWM", "P", 220, "2026-05-15", null, 30000, 10000],
].map(([t, cp, k, exp, prem, askPrem, bidPrem], i) => {
  const r = { t, cp, k, exp, spanStart: T0 + i * 1500 + 37 };
  if (prem !== null) r.prem = prem;
  if (askPrem !== null) r.askPrem = askPrem;
  if (bidPrem !== null) r.bidPrem = bidPrem;
  return r;
});
const READ_AT = "2026-12-19T00:49:10.000Z";
const ALERTS = { rows: ROWS, readAt: READ_AT, seen: 200, vendorTruncated: true };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (ms) => { const d = new Date(ms); return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()); };
function leanWord(r) {
  if (!(r.prem > 0)) return DASH;
  const a = r.askPrem >= 0 ? r.askPrem : null;
  const b = r.bidPrem >= 0 ? r.bidPrem : null;
  if (a === null || b === null) return DASH;
  const k = a + b > r.prem ? r.prem / (a + b) : 1;
  const sided = (a + b) * k;
  const share = sided ? (a * k) / sided : null;
  if (share === null) return DASH;
  const whole = (v) => +(v * 100).toFixed(0);
  const at = whole(sided / r.prem) < 50 ? "" : whole(share) >= 65 ? "ask" : whole(share) <= 35 ? "bid" : "";
  if (!at) return whole(sided / r.prem) < 50 ? "Thinly sided" : "Mixed";
  const call = r.cp === "C";
  return (call && at === "ask") || (!call && at === "bid") ? "Bullish" : "Bearish";
}
const NO_SPLIT = "The window carries no premium split into ask and bid, so it has no lean.";
function leanTip(r) {
  if (!(r.prem > 0)) return NO_SPLIT;
  const a = r.askPrem >= 0 ? r.askPrem : null;
  const b = r.bidPrem >= 0 ? r.bidPrem : null;
  if (a === null || b === null) return NO_SPLIT;
  const k = a + b > r.prem ? r.prem / (a + b) : 1;
  const sided = (a + b) * k;
  const whole = (v) => +(v * 100).toFixed(0);
  return whole((a * k) / sided) + "% ask side \u00b7 " + whole(sided / r.prem) + "% sided";
}
const usd = (p) => p >= 1e8 ? "$" + (Math.round(p / 1e5) / 10).toFixed(1) + "M" : p >= 1e6 ? "$" + (Math.round(p / 1e4) / 100).toFixed(2) + "M" : p >= 1e3 ? "$" + Math.round(p / 1e3) + "K" : "$" + Math.round(p);
const expSaid = (iso, now = Date.now()) => {
  const [y, m, d] = iso.split("-").map(Number);
  const here = new Date(now + 3 * 3600e3).getUTCFullYear();
  return MON[m - 1] + " " + d + (y === here ? "" : " " + String(y).slice(2));
};
const SORTED = ROWS.map((r, i) => ({ r, i }))
  .sort((a, b) => ((b.r.prem > 0 ? b.r.prem : -1) - (a.r.prem > 0 ? a.r.prem : -1)) || a.i - b.i)
  .map(({ r }) => ({ key: [r.t, r.cp, r.k, r.exp, r.spanStart].join("|"), t: r.t, lean: leanWord(r), time: hhmm(r.spanStart * 1000 + 3 * 3600e3), utc: hhmm(r.spanStart * 1000), exp: r.exp, prem: r.prem > 0 ? usd(r.prem) : DASH, exact: r.prem > 0 ? "$" + r.prem.toLocaleString("en-US") : "The window carries no premium.", tip: leanTip(r) }));
eq(SORTED.slice(0, 4).map((x) => x.t), ["SPY", "QQQ", "NVDA", "NVDA"], "the fixture's independent sort puts the largest premiums first");
ok(new Set(SORTED.filter((x) => x.prem !== DASH).map((x) => x.prem)).size === SORTED.filter((x) => x.prem !== DASH).length, "every fixture premium reads differently, so one decimal of a million cannot pass");
ok(["$3.01M", "$2.98M"].every((v) => SORTED.some((x) => x.prem === v)), "the two largest calls read $3.01M and $2.98M");
eq(["Thinly sided", "Mixed"].map((w) => ROWS.filter((r) => leanWord(r) === w).length), [1, 1], "the fixture holds one thinly sided and one mixed window");
ok(SORTED.every((x) => x.time !== x.utc), "every fixture window reads differently in TRT and UTC, so a UTC build cannot pass");
const SIZES = [[1440, 820, false], [1024, 768, false], [390, 844, true]];

const browser = await launch();

async function open({ viewport = { width: 1440, height: 820 }, coarse = false, alerts = ALERTS, later = null, alertsStatus = 200, patch = null, hash = "", now = null } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: coarse, isMobile: coarse, reducedMotion: "reduce" });
  if (now !== null) await context.clock.setFixedTime(now);
  await context.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
  let pulls = 0;
  await context.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (await dropKeeper(route, u.pathname, patch)) return;
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = fs.readFileSync(f, "utf8");
        for (const [from, to] of patch[u.pathname]) src = src.replaceAll(from, to);
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/rt/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "rt_off", message: "off" } }) });
    if (u.pathname === "/api/flows/flowalerts") {
      if (alertsStatus !== 200) return route.fulfill({ status: alertsStatus, contentType: "application/json", body: "{}" });
      pulls += 1;
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(pulls > 1 && later ? later : alerts) });
    }
    if (u.pathname.startsWith("/api/flows/")) return route.fulfill({ contentType: "application/json", body: JSON.stringify({ status: "pending", rows: [] }) });
    if (u.pathname === "/peer.html") return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<!doctype html><html lang="en"><title>peer</title></html>' });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: HTML });
    return route.fulfill({ status: 404, body: "" });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("https://example.test/flows/now/" + hash);
  return { context, page, errors };
}

function anchored(patch) {
  for (const [file, edits] of Object.entries(patch)) {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    for (const [from] of edits) ok(src.includes(from), "the planted wrong build's anchor is in " + file + ": " + from.slice(0, 60));
  }
  return patch;
}

const drawn = (page) => page.waitForSelector("#pwHost tbody tr", { timeout: 20000 }).then(() => page.waitForTimeout(400)).then(() => true).catch(() => false);

const layout = (page) => page.evaluate(() => {
  const host = document.getElementById("pwHost");
  const hr = host.getBoundingClientRect();
  const de = document.documentElement;
  const inHost = (r) => r.top >= hr.top - 1 && r.bottom <= hr.bottom + 1 && r.left >= hr.left - 1 && r.right <= hr.right + 1;
  const off = [...document.body.querySelectorAll("*")].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== "hidden" && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1);
  }).filter((e) => !e.closest(".flows-skip, .visually-hidden")).map((e) => e.tagName + (e.id ? "#" + e.id : "")).slice(0, 4);
  const more = host.querySelector(".pw-more");
  const first = host.querySelector("tbody tr");
  const back = [...document.querySelectorAll("a")].find((a) => /Back to Home/i.test(a.textContent));
  return {
    sh: de.scrollHeight, ih: innerHeight, sw: de.scrollWidth, iw: innerWidth, off,
    strays: [...host.querySelectorAll("tr, .pw-more, .pw-empty")].filter((e) => !inHost(e.getBoundingClientRect())).length,
    over: Math.max(host.scrollHeight - host.clientHeight, host.scrollWidth - host.clientWidth),
    gap: more ? hr.bottom - more.getBoundingClientRect().bottom : null, rowH: first ? first.getBoundingClientRect().height : 0,
    heads: [...host.querySelectorAll("thead th")].map((th) => th.textContent.trim()),
    rows: [...host.querySelectorAll("tbody tr")].map((tr) => ({ key: tr.dataset.key, cells: [...tr.cells].map((c) => c.textContent.trim()), titles: [...tr.cells].map((c) => c.title) })),
    count: (document.getElementById("pwCount") || {}).textContent || "", countTitle: (document.getElementById("pwCount") || {}).title || "", status: (document.getElementById("pwStatus") || {}).textContent || "",
    back: back ? back.getAttribute("href") : null,
  };
});

function screenProblems(s, tag) {
  const bad = [];
  if (s.sh > s.ih + 1) bad.push(tag + ": the page scrolls (" + s.sh + " against " + s.ih + ")");
  if (s.sw > s.iw + 1) bad.push(tag + ": the page scrolls sideways (" + s.sw + " against " + s.iw + ")");
  if (s.off.length) bad.push(tag + ": elements leave the screen: " + s.off.join(" "));
  if (s.strays) bad.push(tag + ": " + s.strays + " rows leave the list's module");
  if (s.over > 1) bad.push(tag + ": the list scrolls inside its module");
  return bad;
}

async function paintProblems({ viewport, coarse = false, patch = null, alerts = ALERTS, carried = "Carried 12 of at least 200 seen", read = /^12 flagged windows read (\d{4}-\d{2}-\d{2} )?03:49 TRT(, newest window from \d{4}-\d{2}-\d{2})?, largest premium first\.( Carried 12 of at least 200 seen\.)?$/ }) {
  const bad = [];
  const tag = viewport.width + "x" + viewport.height;
  const { context, page, errors } = await open({ viewport, coarse, patch, alerts });
  try {
    if (!(await drawn(page))) { bad.push(tag + ": no row was drawn from the fixture"); return bad; }
    const s = await layout(page);
    bad.push(...screenProblems(s, tag));
    const n = s.rows.length;
    if (JSON.stringify(s.heads) !== JSON.stringify(["Ticker", "Type", "Strike", "Expiry", "Premium", "Lean", "TRT"])) bad.push(tag + ": the column headings are " + s.heads.join(", ") + ", not Ticker, Type, Strike, Expiry, Premium, Lean, TRT");
    const total = SORTED.length;
    const want = SORTED.slice(0, n);
    if (!n) bad.push(tag + ": no row fits");
    if (JSON.stringify(s.rows.map((r) => r.key)) !== JSON.stringify(want.map((w) => w.key))) bad.push(tag + ": the rows are not the largest premiums first: " + s.rows.map((r) => r.cells[0]).join(" "));
    s.rows.forEach((r, i) => {
      if (r.cells[5] !== want[i].lean) bad.push(tag + ": row " + (i + 1) + " leans " + r.cells[5] + ", not " + want[i].lean);
      if (r.cells[3] !== expSaid(want[i].exp)) bad.push(tag + ": row " + (i + 1) + " expires " + r.cells[3] + ", not " + expSaid(want[i].exp));
      if (r.cells[4] !== want[i].prem) bad.push(tag + ": row " + (i + 1) + " premium reads " + r.cells[4] + ", not " + want[i].prem);
      if (r.titles[4] !== want[i].exact) bad.push(tag + ": row " + (i + 1) + " premium title is " + r.titles[4] + ", not " + want[i].exact);
      if (r.titles[5] !== want[i].tip) bad.push(tag + ": row " + (i + 1) + " lean title is " + r.titles[5] + ", not " + want[i].tip);
      if (r.cells[6] !== want[i].time) bad.push(tag + ": row " + (i + 1) + " shows " + r.cells[6] + ", not TRT " + want[i].time + (r.cells[6] === want[i].utc ? " (it is UTC)" : ""));
    });
    const said = n === total ? total + " windows" : n + " of " + total + " shown";
    if (s.count !== said) bad.push(tag + ": the count says " + s.count + ", not " + said);
    if (s.countTitle !== carried) bad.push(tag + ": the count's title is " + JSON.stringify(s.countTitle) + ", not " + JSON.stringify(carried));
    if (!read.test(s.status)) bad.push(tag + ": the status line is " + JSON.stringify(s.status));
    if (n < total && (s.gap === null || s.gap > s.rowH + 4)) bad.push(tag + ": another row would fit below the " + n + " shown");
    if (s.back !== "/flows/") bad.push(tag + ": Back to Home points to " + s.back);
    if (errors.length) bad.push(tag + ": page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

const tick = (m) => { const a = m && m.s ? Object.values(m.s).find((x) => x && x.kind === "ticker") : null; return a ? a.value : null; };

async function linkProblems() {
  const bad = [];
  const { context, page, errors } = await open({ hash: "#l=w=" + TOKEN });
  try {
    if (!(await drawn(page))) { bad.push("no row was drawn"); return bad; }
    const peer = await context.newPage();
    await peer.goto("https://example.test/peer.html");
    await peer.evaluate((token) => {
      window.__got = [];
      window.__bc = new BroadcastChannel("flows-link:" + token);
      window.__bc.onmessage = (e) => window.__got.push(e.data);
    }, TOKEN);
    const T = "NVDA";
    const expect = await page.evaluate((t) => document.querySelectorAll(`#pwHost tbody tr[data-t="${t}"]`).length, T);
    if (expect !== 2) bad.push("the two " + T + " windows are not both shown: " + expect);
    let lit = 0;
    for (let i = 0; i < 60 && lit !== expect; i++) {
      await peer.evaluate((t) => window.__bc.postMessage({ v: 1, id: "peer0001", s: { A: { kind: "ticker", value: t, source: "peer" } } }), T);
      await page.waitForTimeout(250);
      lit = await page.evaluate((t) => { const sel = [...document.querySelectorAll("#pwHost tbody tr.is-sel")]; return sel.every((tr) => tr.dataset.t === t) ? sel.length : -1; }, T);
    }
    if (lit !== expect) bad.push("a selection of " + T + " from the peer did not highlight its " + expect + " rows: " + lit);
    await page.waitForTimeout(1200);
    const echoed = await peer.evaluate(() => window.__got.length);
    if (echoed) bad.push("the window sent the peer's selection back " + echoed + " time(s)");
    const wait = async (v) => { for (let i = 0; i < 20; i++) { if ((await peer.evaluate(() => window.__got)).some((m) => tick(m) === v)) break; await page.waitForTimeout(250); } await page.waitForTimeout(800); };
    await page.click('#pwHost tbody tr[data-t="SPY"] td:nth-child(2)');
    await wait("SPY");
    await page.focus('#pwHost tbody tr[data-t="QQQ"]');
    await page.keyboard.press("Enter");
    await wait("QQQ");
    const got = (await peer.evaluate(() => window.__got)).map(tick);
    if (got.filter((v) => v === "SPY").length !== 1) bad.push("a click on SPY reached the peer " + got.filter((v) => v === "SPY").length + " times, not once");
    if (got.filter((v) => v === "QQQ").length !== 1) bad.push("Enter on QQQ reached the peer " + got.filter((v) => v === "QQQ").length + " times, not once");
    if (got.length !== 2) bad.push("the window sent the peer more than the two picks: " + JSON.stringify(got));
    if (errors.length) bad.push("page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

const STATES = [
  ["a failed read", { alertsStatus: 500 }, "unavailable", [/Unavailable/, /HTTP 500/]],
  ["an unpublished feed", { alerts: { status: "pending", rows: [] } }, "pending", [/Pending/, /not published/]],
  ["an empty read", { alerts: { rows: [] } }, "empty", [/Nothing flagged/, /quiet market/]],
];

async function stateProblems() {
  const bad = [];
  for (const [name, opts, state, says] of STATES) {
    const { context, page, errors } = await open(opts);
    try {
      const seen = await page.waitForFunction(([st, pats]) => {
        const p = document.querySelector(`#pwHost .pw-empty[data-empty="${st}"]`);
        return Boolean(p && pats.every((s) => new RegExp(s).test(p.textContent)));
      }, [state, says.map((r) => r.source)], { timeout: 15000 }).then(() => true).catch(() => false);
      if (!seen) { bad.push(name + " does not say what it is with its reason: " + (await page.evaluate(() => document.getElementById("pwHost").textContent)).slice(0, 120)); continue; }
      const s = await layout(page);
      if (!says.every((r) => r.test(s.status))) bad.push(name + ": the status line does not carry the reason: " + s.status);
      if (s.count !== DASH) bad.push(name + ": the count shows " + s.count + ", not an em dash");
      if (s.rows.length) bad.push(name + ": rows are drawn");
      bad.push(...screenProblems(s, name));
      if (errors.length) bad.push(name + ": page errors " + errors.join(" | "));
    } finally {
      await context.close();
    }
  }
  return bad;
}

const FIXED = Date.parse("2026-12-19T09:00:00.000Z");
const SAME_DAY = { ...ALERTS, readAt: "2026-01-01T00:49:10.000Z" };
const NEXT_DAY = { ...ALERTS, readAt: "2026-01-02T00:45:00.000Z" };

async function statusProblems(patch = null) {
  const bad = [];
  const cases = [
    ["a read from today", { alerts: ALERTS, now: FIXED }, /^12 flagged windows read 2026-12-19 03:49 TRT, newest window from 2026-01-01, largest premium first\. Carried 12 of at least 200 seen\.$/],
    ["a read from yesterday", { alerts: ALERTS, now: FIXED + 86400e3 }, /^12 flagged windows read 2026-12-19 03:49 TRT, newest window from 2026-01-01, largest premium first\. Carried 12 of at least 200 seen\.$/],
    ["a read and windows of one TRT day, read today", { alerts: SAME_DAY, now: Date.parse("2026-01-01T09:00:00Z") }, /^12 flagged windows read 03:49 TRT, largest premium first\. Carried 12 of at least 200 seen\.$/],
    ["a read and windows of one TRT day, read yesterday", { alerts: SAME_DAY, now: Date.parse("2026-01-01T09:00:00Z") + 86400e3 }, /^12 flagged windows read 2026-01-01 03:49 TRT, largest premium first\. Carried 12 of at least 200 seen\.$/],
    ["a read after TRT midnight over the session's windows", { alerts: NEXT_DAY, now: Date.parse("2026-01-02T09:00:00Z") }, /^12 flagged windows read 2026-01-02 03:45 TRT, newest window from 2026-01-01, largest premium first\. Carried 12 of at least 200 seen\.$/],
    ["a read with no time", { alerts: { rows: ROWS }, now: FIXED }, /^12 flagged windows, largest premium first\.$/],
  ];
  for (const [name, o, re] of cases) {
    const { context, page, errors } = await open({ ...o, patch });
    try {
      if (!(await drawn(page))) { bad.push(name + ": no row was drawn"); continue; }
      const s = await layout(page);
      if (!re.test(s.status)) bad.push(name + ": the status line is " + JSON.stringify(s.status));
      if (errors.length) bad.push(name + ": page errors " + errors.join(" | "));
    } finally {
      await context.close();
    }
  }
  return bad;
}

async function carryProblems(patch = null) {
  const bad = [];
  const cases = [
    ["seen equals carried", { ...ALERTS, seen: 12 }, ""],
    ["seen below carried", { ...ALERTS, seen: 5 }, ""],
    ["no seen count", { rows: ROWS, readAt: READ_AT }, ""],
    ["seen more, read complete", { ...ALERTS, vendorTruncated: false }, "Carried 12 of 200 seen"],
    ["seen more, read cut by the feed", { ...ALERTS, vendorTruncated: false, readTruncated: true }, "Carried 12 of at least 200 seen"],
    ["seen more, feed limit reached", ALERTS, "Carried 12 of at least 200 seen"],
  ];
  for (const [name, alerts, title] of cases) {
    const { context, page, errors } = await open({ alerts, patch });
    try {
      if (!(await drawn(page))) { bad.push(name + ": no row was drawn"); continue; }
      const s = await layout(page);
      if (s.countTitle !== title) bad.push(name + ": the count's title is " + JSON.stringify(s.countTitle) + ", not " + JSON.stringify(title));
      const tailSaid = title ? "largest premium first. " + title + "." : "largest premium first.";
      if (!s.status.endsWith(tailSaid)) bad.push(name + ": the status line is " + JSON.stringify(s.status) + ", which does not end " + JSON.stringify(tailSaid));
      if (errors.length) bad.push(name + ": page errors " + errors.join(" | "));
    } finally {
      await context.close();
    }
  }
  return bad;
}

async function popoverProblems({ viewport, coarse = false, alerts = ALERTS, lead = "Carried 12 of at least 200 seen. Largest premium first.", patch = null }) {
  const bad = [];
  const tag = viewport.width + "x" + viewport.height;
  const { context, page, errors } = await open({ viewport, coarse, alerts, patch });
  try {
    if (!(await drawn(page))) { bad.push(tag + ": no row was drawn"); return bad; }
    const s = await layout(page);
    const total = SORTED.length;
    const shown = s.rows.length;
    if (shown >= total) { bad.push(tag + ": every row fits, so there is no Show all to open"); return bad; }
    const more = await page.evaluate(() => { const m = document.querySelector(".pw-more"); return m ? { text: m.textContent, tag: m.tagName, popup: m.getAttribute("aria-haspopup"), type: m.getAttribute("type") } : null; });
    if (!more) { bad.push(tag + ": no Show all button"); return bad; }
    if (more.tag !== "BUTTON" || more.type !== "button") bad.push(tag + ": Show all is a " + more.tag + " of type " + more.type);
    if (more.popup !== "dialog") bad.push(tag + ": Show all declares aria-haspopup " + more.popup);
    if (more.text !== "Show all +" + (total - shown)) bad.push(tag + ": Show all reads " + JSON.stringify(more.text) + ", not Show all +" + (total - shown));
    await page.click(".pw-more");
    const opened = await page.waitForFunction(() => { const p = document.getElementById("fxPop"); return Boolean(p && p.matches(":popover-open")); }, null, { timeout: 5000 }).then(() => true).catch(() => false);
    if (!opened) { bad.push(tag + ": Show all opens nothing"); return bad; }
    const pop = await page.evaluate(() => {
      const b = document.getElementById("fxPopB");
      const rows = [...b.querySelectorAll("tbody tr")];
      return {
        title: document.getElementById("fxPopT").textContent,
        lead: (b.querySelector(".ui-lead") || {}).textContent || "",
        keys: rows.map((tr) => tr.dataset.key),
        cells: rows.map((tr) => [...tr.cells].map((c) => c.textContent.trim())),
        tabbable: rows.filter((tr) => tr.hasAttribute("tabindex")).length,
        links: b.querySelectorAll("tbody a").length,
        cut: [...b.querySelectorAll("th, td")].filter((c) => c.scrollWidth > c.clientWidth + 0.5).length,
      };
    });
    if (pop.title !== "All " + total + " flagged windows") bad.push(tag + ": the popover title is " + JSON.stringify(pop.title));
    if (pop.lead !== lead) bad.push(tag + ": the popover lead is " + JSON.stringify(pop.lead) + ", not " + JSON.stringify(lead));
    if (JSON.stringify(pop.keys) !== JSON.stringify(SORTED.map((x) => x.key))) bad.push(tag + ": the popover holds " + pop.keys.length + " rows, not all " + total + " largest premium first");
    if (pop.tabbable) bad.push(tag + ": " + pop.tabbable + " popover rows are tab stops");
    if (pop.links !== total) bad.push(tag + ": the popover holds " + pop.links + " ticker links, not " + total);
    if (JSON.stringify(pop.cells.map((c) => c[4])) !== JSON.stringify(SORTED.map((x) => x.prem))) bad.push(tag + ": the popover premiums differ from the list's");
    if (JSON.stringify(pop.cells.map((c) => c[3])) !== JSON.stringify(SORTED.map((x) => expSaid(x.exp)))) bad.push(tag + ": the popover expiries differ from the list's");
    if (JSON.stringify(pop.cells.map((c) => c[5])) !== JSON.stringify(SORTED.map((x) => x.lean))) bad.push(tag + ": the popover lean words differ from the list's");
    if (pop.cut) bad.push(tag + ": " + pop.cut + " popover cells are cut short");
    await page.keyboard.press("Escape");
    const closed = await page.waitForFunction(() => { const p = document.getElementById("fxPop"); return Boolean(p && !p.matches(":popover-open")); }, null, { timeout: 5000 }).then(() => true).catch(() => false);
    if (!closed) bad.push(tag + ": Escape leaves the popover open");
    const back = await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains("pw-more"), null, { timeout: 3000 }).then(() => true).catch(() => false);
    if (!back) bad.push(tag + ": focus does not return to Show all");
    if (errors.length) bad.push(tag + ": page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

const FOCUS_LAST = () => {
  const links = document.querySelectorAll("#pwHost tbody tr a");
  links[links.length - 1].focus();
};
const ringState = () => {
  const host = document.getElementById("pwHost");
  const m = document.activeElement;
  if (!m || !m.classList.contains("pw-more")) return null;
  const cs = getComputedStyle(m);
  const r = m.getBoundingClientRect();
  const h = host.getBoundingClientRect();
  const reach = (cs.outlineStyle === "none" ? 0 : parseFloat(cs.outlineWidth)) + parseFloat(cs.outlineOffset);
  return { visible: m.matches(":focus-visible"), style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), reach, left: r.left - reach - h.left, top: r.top - reach - h.top, right: h.right - (r.right + reach), bottom: h.bottom - (r.bottom + reach) };
};

async function ringProblems({ viewport, coarse = false, patch = null }) {
  const bad = [];
  const tag = viewport.width + "x" + viewport.height;
  const { context, page, errors } = await open({ viewport, coarse, patch });
  try {
    if (!(await drawn(page))) { bad.push(tag + ": no row was drawn"); return bad; }
    await page.evaluate(FOCUS_LAST);
    await page.keyboard.press("Tab");
    const r = await page.evaluate(ringState);
    if (!r) { bad.push(tag + ": Tab from the last row does not reach Show all"); return bad; }
    if (!r.visible) bad.push(tag + ": Show all shows no keyboard focus");
    if (r.style === "none" || !(r.width > 0)) bad.push(tag + ": Show all draws no focus ring");
    for (const side of ["left", "top", "right", "bottom"]) if (r[side] < -0.5) bad.push(tag + ": the focus ring leaves the list's " + side + " edge by " + -r[side] + " px");
    if (errors.length) bad.push(tag + ": page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

const NEW_ROW = { t: "SYA101", cp: "C", k: 100, exp: "2026-06-19", spanStart: T0 + 90000, prem: 9000000, askPrem: 8000000, bidPrem: 500000 };
const NEW_KEY = [NEW_ROW.t, NEW_ROW.cp, NEW_ROW.k, NEW_ROW.exp, NEW_ROW.spanStart].join("|");
const refresh = async (page) => {
  await page.evaluate(() => {
    window.__was = document.querySelector("#pwHost table");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction(() => { const t = document.querySelector("#pwHost table"); return t && t !== window.__was; }, null, { timeout: 8000 });
};

async function refreshProblems({ patch = null } = {}) {
  const bad = [];
  const later = { ...ALERTS, rows: [...ROWS, NEW_ROW] };
  {
    const { context, page, errors } = await open({ viewport: WIDE_SHORT, patch, later });
    try {
      if (!(await drawn(page))) { bad.push("focus: no row was drawn"); return bad; }
      await page.evaluate(FOCUS_LAST);
      await page.keyboard.press("Tab");
      if (!(await page.evaluate(() => document.activeElement.classList.contains("pw-more")))) bad.push("focus: Tab does not reach Show all");
      await refresh(page);
      const s = await page.evaluate(() => ({ on: document.activeElement.classList.contains("pw-more"), attached: document.activeElement.isConnected, first: document.querySelector("#pwHost tbody tr").dataset.key }));
      if (!s.on || !s.attached) bad.push("focus: a refresh while Show all has focus moves it away");
      if (s.first !== NEW_KEY) bad.push("focus: the refresh did not carry the new window");
      if (errors.length) bad.push("focus: page errors " + errors.join(" | "));
    } finally {
      await context.close();
    }
  }
  {
    const { context, page, errors } = await open({ viewport: WIDE_SHORT, patch, later });
    try {
      if (!(await drawn(page))) { bad.push("popover: no row was drawn"); return bad; }
      await page.click(".pw-more");
      await page.waitForFunction(() => { const p = document.getElementById("fxPop"); return Boolean(p && p.matches(":popover-open")); }, null, { timeout: 5000 });
      await refresh(page);
      const s = await page.evaluate(() => {
        const p = document.getElementById("fxPop");
        const m = document.querySelector("#pwHost .pw-more");
        return {
          open: p.matches(":popover-open"), title: document.getElementById("fxPopT").textContent,
          first: (document.querySelector("#fxPopB tbody tr") || {}).dataset ? document.querySelector("#fxPopB tbody tr").dataset.key : null,
          attached: Boolean(m && m.isConnected), expanded: m ? m.getAttribute("aria-expanded") : null, anchor: m ? m.style.getPropertyValue("anchor-name") : null,
        };
      });
      if (!s.open) bad.push("popover: a refresh closes the popover");
      if (!s.attached) bad.push("popover: Show all left the page");
      if (s.expanded !== "true") bad.push("popover: Show all reads aria-expanded " + s.expanded);
      if (s.anchor !== "--ui-anchor") bad.push("popover: the popover lost its anchor (" + s.anchor + ")");
      if (s.title !== "All 13 flagged windows") bad.push("popover: the open list is stale: " + s.title);
      if (s.first !== NEW_KEY) bad.push("popover: the open list does not lead with the new window");
      await page.keyboard.press("Escape");
      const back = await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains("pw-more"), null, { timeout: 3000 }).then(() => true).catch(() => false);
      if (!back) bad.push("popover: focus does not return to Show all after a refresh");
      if (errors.length) bad.push("popover: page errors " + errors.join(" | "));
    } finally {
      await context.close();
    }
  }
  return bad;
}

async function fullProblems() {
  const bad = [];
  const { context, page, errors } = await open({ viewport: { width: 1440, height: 2200 } });
  try {
    if (!(await drawn(page))) { bad.push("no row was drawn"); return bad; }
    const s = await layout(page);
    if (s.rows.length !== SORTED.length) bad.push("only " + s.rows.length + " rows are shown in a tall window");
    if (await page.evaluate(() => Boolean(document.querySelector(".pw-more")))) bad.push("a Show all button stands beside a list that shows everything");
    if (s.count !== SORTED.length + " windows") bad.push("the count reads " + s.count);
    if (errors.length) bad.push("page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

async function tapProblems({ viewport, minWidth, patch = null }) {
  const bad = [];
  const tag = viewport.width + "x" + viewport.height;
  const { context, page, errors } = await open({ viewport, coarse: true, patch });
  try {
    if (!(await drawn(page))) { bad.push(tag + ": no row was drawn"); return bad; }
    const rows = await page.evaluate(() => [...document.querySelectorAll("#pwHost tbody tr")].slice(0, 5).map((tr) => {
      const c = tr.cells[0];
      const a = c.querySelector("a");
      if (!a) return null;
      const l = a.getBoundingClientRect(), cb = c.getBoundingClientRect(), r = tr.getBoundingClientRect();
      return { lh: l.height, lw: l.width, rh: r.height, ch: cb.height, hit: document.elementFromPoint(cb.left + 8, cb.top + cb.height / 2) === a, hitBottom: document.elementFromPoint(cb.left + 8, cb.bottom - 2) === a };
    }));
    if (rows.length < 5 || rows.some((r) => !r)) bad.push(tag + ": fewer than five linked rows");
    rows.filter(Boolean).forEach((r, i) => {
      if (r.lh < 43.5) bad.push(tag + ": row " + (i + 1) + " link is " + r.lh + " px tall");
      if (r.lw < minWidth) bad.push(tag + ": row " + (i + 1) + " link is " + r.lw + " px wide, under " + minWidth);
      if (Math.abs(r.lh - r.rh) > 1) bad.push(tag + ": row " + (i + 1) + " link is " + r.lh + " px in a " + r.rh + " px row");
      if (!r.hit || !r.hitBottom) bad.push(tag + ": the cell's edge is not the link on row " + (i + 1));
    });
    const more = await page.evaluate(() => {
      const b = document.querySelector("#pwHost .pw-more");
      return b ? b.getBoundingClientRect().height : null;
    });
    if (more === null) bad.push(tag + ": no Show all button to measure");
    else if (more < 43.5) bad.push(tag + ": the Show all button is " + more + " px tall");
    if (errors.length) bad.push(tag + ": page errors " + errors.join(" | "));
  } finally {
    await context.close();
  }
  return bad;
}

const WIDE = { width: 1440, height: 820 };
const WIDE_SHORT = { width: 1440, height: 560 };
const MUTANTS = [
  ["the Type column is headed Side again", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [['["Type", "pw-c-s", ""]', '["Side", "pw-c-s", ""]']] }) })],
  ["the rows are sorted smallest premium first", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [["return y.p - x.p;", "return x.p - y.p;"]] }) })],
  ["the lean words are swapped", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [['? "bullish" : "bearish"', '? "bearish" : "bullish"']] }) })],
  ["times are shown in UTC", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [['timeZone: "Europe/Istanbul", hour: "2-digit"', 'timeZone: "UTC", hour: "2-digit"']] }) })],
  ["the status line prints the browser's clock", () => statusProblems(anchored({ [SCRIPT]: [["const at = F.when(a.readAt, far ? null : Date.now());", 'const at = CLOCK.format(Date.now()) + " TRT";']] }))],
  ["the windows' day is never compared with the read's", () => statusProblems(anchored({ [SCRIPT]: [["const far = w > 0 && F.trtDay(w) !== F.trtDay(a.readAt);", "const far = false;"]] }))],
  ["the clause names the read's day", () => statusProblems(anchored({ [SCRIPT]: [['", newest window from " + F.trtDay(w)', '", newest window from " + F.trtDay(a.readAt)']] }))],
  ["the date is dropped when the windows are of another day", () => statusProblems(anchored({ [SCRIPT]: [["F.when(a.readAt, far ? null : Date.now())", "F.when(a.readAt, Date.now())"]] }))],
  ["the premium goes back to one decimal of a million", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [["(i === 2 && n < 100 ? 2 : [0, 0, 1, 1, 1][i])", "[0, 0, 1, 1, 1][i]"]] }) })],
  ["the premium cell carries no exact dollars", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [[': "$" + window.FlowsUI.F.int(w.prem));', ': "");']] }) })],
  ["a mixed window is read as not stated", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [["key: x.side, why };", 'key: "nosd", why };']] }) })],
  ["the lean cell has no title", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [["key: x.side, why };", 'key: x.side, why: "" };'], [': "bearish", why };', ': "bearish", why: "" };']] }) })],
  ["the expiry is written day first", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [["const DAY = (d) => window.FlowsUI.F.day(d.toISOString().slice(0, 10));", 'const DAY = (d) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "short" }).format(d);']] }) })],
  ["the count carries no carried sentence", () => paintProblems({ viewport: WIDE, patch: anchored({ [SCRIPT]: [['" shown", carry);', '" shown", "");']] }) })],
  ["a cut read is called complete", () => carryProblems(anchored({ [SCRIPT]: [['(a.vendorTruncated === true || a.readTruncated === true ? "at least " : "")', '""']] }))],
  ["Show all is not attached to the popover", () => popoverProblems({ viewport: WIDE_SHORT, patch: anchored({ [SCRIPT]: [['more.setAttribute("data-info", window.FlowsUI.info(() => everything(view)));', ""]] }) })],
  ["the popover holds five windows", () => popoverProblems({ viewport: WIDE_SHORT, patch: anchored({ [SCRIPT]: [["for (const w of list) body.appendChild", "for (const w of list.slice(0, 5)) body.appendChild"]] }) })],
  ["the popover lead drops the carried sentence", () => popoverProblems({ viewport: WIDE_SHORT, patch: anchored({ [SCRIPT]: [['lead: (carry ? carry + ". " : "") + "Largest premium first."', 'lead: "Largest premium first."']] }) })],
  ["Show all has no inset focus ring", () => ringProblems({ viewport: WIDE_SHORT, patch: anchored({ "/assets/css/flows-now.css": [[".pw-host .pw-more:focus-visible {\n  outline-offset: -2px;\n}\n", ""]] }) })],
  ["a refresh drops focus from Show all", () => refreshProblems({ patch: anchored({ [SCRIPT]: [["if (hadFocus) more.focus({ preventScroll: true });", ""]] }) })],
  ["a refresh leaves the open popover stale", () => refreshProblems({ patch: anchored({ [SCRIPT]: [["if (popped) window.FlowsUI.openInfo(more);", ""]] }) })],
  ["the popover table is cramped", () => popoverProblems({ viewport: WIDE_SHORT, patch: anchored({ "/assets/css/flows-now.css": [["  table-layout: auto;\n  width: max-content;\n  min-width: 100%;\n", ""], ["#fxPopB .pw-table th {\n  width: auto;\n}\n", ""]] }) })],
  ["the status line drops the carried sentence", () => carryProblems(anchored({ [SCRIPT]: [['+ (carry ? " " + carry + "." : ""));', '+ "");']] }))],
  ["the Show all button is small on a touch screen", () => tapProblems({ viewport: { width: 390, height: 844 }, minWidth: 44, patch: anchored({ "/assets/css/flows-now.css": [["  .pw-more {\n    min-height: 44px;\n    box-sizing: border-box;\n  }\n", ""]] }) })],
  ["the ticker link is small on a touch screen", () => tapProblems({ viewport: { width: 390, height: 844 }, minWidth: 44, patch: anchored({ "/assets/css/flows-now.css": [["    display: block;\n    box-sizing: border-box;\n    width: 100%;\n    padding: 14px 0;", ""]] }) })],
];

try {
  for (const [w, h, coarse] of SIZES) {
    eq(await paintProblems({ viewport: { width: w, height: h }, coarse }), [], `${w}x${h}: THE FLAGGED WINDOWS FILL ONE SCREEN, LARGEST PREMIUM FIRST, LEAN BY CONVENTION, TIMES IN TRT, BACK TO MARKET ON THE NETWORK`);
  }
  eq(await statusProblems(), [], "THE STATUS LINE PRINTS THE PAYLOAD'S READ TIME IN TRT WITH ITS DATE WHEN IT IS NOT TODAY OR WHEN THE NEWEST WINDOW IS FROM ANOTHER TRT DAY, NAMES THAT DAY, AND HAS NO CLAUSE WHEN THE PAYLOAD HAS NONE");
  eq(await carryProblems(), [], "THE COUNT'S TITLE SAYS HOW MANY WINDOWS THE LIST CARRIES OF HOW MANY THE FEED SAW, AND NOTHING WHEN IT CARRIES THEM ALL");
  eq(await popoverProblems({ viewport: WIDE_SHORT }), [], "SHOW ALL OPENS A POPOVER WITH EVERY CARRIED WINDOW, LARGEST PREMIUM FIRST, AND ESCAPE RETURNS TO IT");
  eq(await popoverProblems({ viewport: { width: 390, height: 844 }, coarse: true }), [], "SHOW ALL WORKS THE SAME ON A PHONE");
  eq(await popoverProblems({ viewport: WIDE_SHORT, alerts: { ...ALERTS, seen: 12 }, lead: "Largest premium first." }), [], "THE POPOVER LEAD CARRIES NO SENTENCE WHEN THE LIST HOLDS EVERY WINDOW SEEN");
  eq(await ringProblems({ viewport: WIDE_SHORT }), [], "THE KEYBOARD RING ON SHOW ALL LIES INSIDE THE LIST");
  eq(await ringProblems({ viewport: { width: 390, height: 844 }, coarse: true }), [], "THE KEYBOARD RING ON SHOW ALL LIES INSIDE THE LIST ON A PHONE");
  eq(await refreshProblems(), [], "A REFRESH KEEPS FOCUS ON SHOW ALL AND KEEPS AN OPEN POPOVER ANCHORED AND CURRENT");
  eq(await fullProblems(), [], "A WINDOW TALL ENOUGH FOR EVERY ROW HAS NO SHOW ALL");
  eq(await tapProblems({ viewport: { width: 390, height: 844 }, minWidth: 44 }), [], "THE TICKER LINK IS 44 PX TALL ON A TOUCH SCREEN AT 390 PX");
  eq(await tapProblems({ viewport: { width: 320, height: 844 }, minWidth: 36 }), [], "THE TICKER LINK IS 44 PX TALL ON A TOUCH SCREEN AT 320 PX");
  eq(await linkProblems(), [], "A TICKER FROM THE PEER HIGHLIGHTS ITS ROWS WITH NO ECHO, AND A CLICK OR ENTER ON A ROW REACHES THE PEER ONCE");
  eq(await stateProblems(), [], "A FAILED, AN UNPUBLISHED AND AN EMPTY FEED EACH SAY WHAT THEY ARE WITH THEIR REASON AND NO ZERO COUNT");
  for (const [name, run] of MUTANTS) ok((await run()).length > 0, `PLANTED WRONG BUILD FAILS: ${name}`);
} finally {
  await browser.close();
}

console.log(`flows-now-render: ${checks} checks, the flagged windows painted at 1440x820, 1024x768 and 390x844, linked to a peer window without echo, three feed states, and ${MUTANTS.length} planted wrong builds`);
