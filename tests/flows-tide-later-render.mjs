import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { openMarket } from "./lib/market-fixtures.mjs";
import { liveEntry, phaseView } from "../shared/flows-live-worker.js";
import { phaseAt } from "../shared/flows-freshness.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const ROOT = path.resolve(import.meta.dirname, "..");
const HOME = "/assets/js/flows-overview.js";
const MARKET = "/assets/js/flows-market.js";
const SRC = { [HOME]: fs.readFileSync(path.join(ROOT, HOME), "utf8"), [MARKET]: fs.readFileSync(path.join(ROOT, MARKET), "utf8") };

const S = "2026-08-24";
const PRIOR = "2026-08-21";
const NOW = Date.parse("2026-08-25T02:00:00Z");
const MIN = 60000;
const pad = (n) => String(n).padStart(2, "0");
const etStamp = (day, m) => day + "T" + pad(Math.floor(m / 60)) + ":" + pad(m % 60) + ":00-04:00";
const utcOf = (day, m) => new Date(Date.parse(etStamp(day, m))).toISOString();
const steps = (from, to) => { const out = []; for (let m = from; m <= to; m += 5) out.push(m); return out; };
const ramp = (n, end) => Array.from({ length: n }, (_, i) => Math.round((end * (i + 1)) / n));

function liveMarket(day, from, to, { readAt } = {}) {
  const mins = steps(from, to);
  const ncp = ramp(mins.length, 7e6), npp = ramp(mins.length, 2e6);
  return {
    status: "ok", session: day, fresh: { readAt: readAt || utcOf(day, to + 11) },
    tide: { status: "ok", date: day, t: mins.map((m) => utcOf(day, m)), ncp, npp, net: ncp.map((c, i) => c - npp[i]) },
  };
}

function nightly(day, from, to, { bare = 0 } = {}) {
  const mins = steps(from, to);
  const call = ramp(mins.length, 1e6), put = ramp(mins.length, 4e6);
  const points = mins.map((m, i) => (i >= mins.length - bare
    ? { t: etStamp(day, m), callPrem: null, putPrem: null, vol: 1000 + i }
    : { t: etStamp(day, m), callPrem: call[i], putPrem: put[i], vol: 1000 + i }));
  const last = points.filter((p) => p.callPrem !== null).pop();
  if (last) { last.callPrem = 1e6; last.putPrem = 4e6; }
  return { v: 2, status: "ok", sessionDate: day, generatedAt: utcOf(day, 16 * 60 + 50), readAt: utcOf(day, 16 * 60 + 50),
    tide: { status: "ok", seen: points.length, cap: 480, shed: 0, points } };
}

function breadth(day, zeroDay, from, to) {
  const mins = steps(from, to).map((m) => m + 4);
  const net = ramp(mins.length, 2e6);
  const zero = { status: "ok", t: mins.map((m) => utcOf(S, m)), net };
  if (zeroDay) zero.date = zeroDay;
  return { status: "ok", session: day, fresh: { readAt: utcOf(S, to + 12) }, dte: { zero } };
}

function envOf(u, bodies) {
  const want = String(u.searchParams.get("k") || "").split(",").filter(Boolean);
  const entry = (k) => {
    const p = bodies[k];
    if (!p) return { status: "pending", fresh: { state: "pending", reason: "unpublished", klass: "market" } };
    const at = Date.parse(p.fresh.readAt);
    return { status: "ok", payload: p, updatedAt: at, fresh: liveEntry({ readAt: at, session: p.session, cadenceS: 300, klass: "market", source: "live:" + k }, at, NOW, null) };
  };
  if (want.length === 1) return bodies[want[0]] || { status: "pending" };
  return { serverNow: NOW, phase: phaseView(phaseAt(NOW, null)), keys: Object.fromEntries(want.map((k) => [k, entry(k)])) };
}

const routes = (world) => async (route, u) => {
  if (u.pathname === "/api/flows/pulse") { await route.fulfill({ contentType: "application/json", body: JSON.stringify(world.pulse) }); return true; }
  if (u.pathname === "/api/flows/lk") { await route.fulfill({ contentType: "application/json", body: JSON.stringify(envOf(u, world.live)) }); return true; }
  return false;
};

const OPEN = 9 * 60 + 30;
const WORLDS = {
  later: { pulse: nightly(S, 7 * 60 + 30, 16 * 60 + 10), live: { market: liveMarket(S, OPEN, 15 * 60 + 55), breadth: breadth(S, S, OPEN, 15 * 60 + 55) } },
  liveLater: { pulse: nightly(S, 7 * 60 + 30, 16 * 60 + 10), live: { market: liveMarket(S, OPEN, 16 * 60 + 15), breadth: breadth(S, S, OPEN, 15 * 60 + 55) } },
  tie: { pulse: nightly(S, 7 * 60 + 30, 16 * 60 + 10), live: { market: liveMarket(S, OPEN, 16 * 60 + 10), breadth: breadth(S, S, OPEN, 15 * 60 + 55) } },
  bare: { pulse: nightly(S, 7 * 60 + 30, 16 * 60 + 10, { bare: 4 }), live: { market: liveMarket(S, OPEN, 15 * 60 + 55), breadth: breadth(S, S, OPEN, 15 * 60 + 55) } },
  otherZero: { pulse: nightly(S, 7 * 60 + 30, 16 * 60 + 10), live: { market: liveMarket(S, OPEN, 15 * 60 + 55), breadth: breadth(PRIOR, null, OPEN, 15 * 60 + 55) } },
  olderLive: { pulse: nightly(S, 7 * 60 + 30, 15 * 60 + 30), live: { market: liveMarket(PRIOR, OPEN, 16 * 60 + 15), breadth: breadth(PRIOR, PRIOR, OPEN, 15 * 60 + 55) } },
};
const NIGHT_NET = /^[−-]\$3\.0M$/;
const LIVE_NET = /^\+\$5\.0M$/;

async function homeRead(browser, world, patch) {
  const { context, page, errors } = await openHome(browser, { onRoute: routes(world), clock: NOW, patch });
  try {
    await page.waitForSelector("#hmTideState .hm-pill:not([data-state=pending])", { timeout: 20000 });
    await page.waitForSelector("#hmTide svg[role=img]", { timeout: 20000 });
    const hero = await page.evaluate(() => ({
      value: document.getElementById("hmTideV").dataset.value || document.getElementById("hmTideV").textContent.trim(),
      legs: Array.from(document.querySelectorAll("#hmTideLegs .ui-metric .ui-metric-v"), (v) => v.textContent.trim()),
      legend: (document.querySelector("#hmTide .ui-legend, #hmTide [class*=legend]") || {}).textContent || "",
    }));
    await page.evaluate(() => {
      const pop = document.getElementById("fxPop");
      if (pop && pop.matches(":popover-open")) pop.hidePopover();
      document.querySelector("#hmTideState .hm-pill").click();
    });
    await page.waitForFunction(() => { const b = document.getElementById("fxPopB"); return b && b.querySelector(":scope > dl > dt"); }, null, { timeout: 10000 });
    hero.pop = await page.evaluate(() => {
      const body = document.getElementById("fxPopB");
      const facts = {};
      for (const dt of body.querySelectorAll(":scope > dl > dt")) facts[dt.textContent.trim()] = dt.nextElementSibling ? dt.nextElementSibling.textContent.trim() : "";
      const lead = body.querySelector(":scope > .ui-lead");
      return { facts, lead: lead ? lead.textContent.trim() : "" };
    });
    hero.errors = errors.slice();
    return hero;
  } finally {
    await context.close();
  }
}

async function marketRead(browser, world, patch) {
  const { context, page, errors } = await openMarket(browser, { onRoute: routes(world), clock: NOW, patch, hash: "#view=tide" });
  try {
    await page.waitForFunction(() => Array.from(document.querySelectorAll("#mkTideLegs .ui-metric")).some((m) => /Net/.test(m.textContent)), null, { timeout: 20000 });
    const read = await page.evaluate(() => {
      const m = Array.from(document.querySelectorAll("#mkTideLegs .ui-metric")).find((x) => x.querySelector(".ui-metric-l") && x.querySelector(".ui-metric-l").textContent.trim() === "Net");
      return { net: m ? m.querySelector(".ui-metric-v").textContent.trim() : null };
    });
    read.errors = errors.slice();
    return read;
  } finally {
    await context.close();
  }
}

async function homeSuite(browser, patch, first = false) {
  const found = [];
  const steps = [
    async () => {
      const a = await homeRead(browser, WORLDS.later, patch);
      if (!NIGHT_NET.test(a.value)) found.push(`Home's hero is the nightly's net when the nightly runs later (${a.value})`);
      if (!(a.pop.facts.Source === "pulse" && a.pop.facts.Points === "105")) found.push(`the disclosure names the nightly and its 105 points (${JSON.stringify(a.pop.facts)})`);
      if (a.pop.lead !== "The nightly record of this session; it runs later than the live read.") found.push(`the disclosure says the nightly runs later (${a.pop.lead})`);
      if (!(a.legs[2] === "+$2.0M" && /0DTE/.test(a.legend))) found.push(`the nightly tide keeps the 0DTE line of its own session (${a.legs[2]}, ${a.legend})`);
      return a;
    },
    async () => {
      const b = await homeRead(browser, WORLDS.liveLater, patch);
      if (!(LIVE_NET.test(b.value) && b.pop.facts.Source === "live:market")) found.push(`the live series wins when it runs later (${b.value}, ${b.pop.facts.Source})`);
      return b;
    },
    async () => {
      const c = await homeRead(browser, WORLDS.tie, patch);
      if (!(LIVE_NET.test(c.value) && c.pop.facts.Source === "live:market")) found.push(`a tie keeps the live series (${c.value}, ${c.pop.facts.Source})`);
      return c;
    },
    async () => {
      const d = await homeRead(browser, WORLDS.bare, patch);
      if (!LIVE_NET.test(d.value)) found.push(`a nightly whose last points carry no net ends at its last net, before the live series (${d.value})`);
      return d;
    },
    async () => {
      const e = await homeRead(browser, WORLDS.otherZero, patch);
      if (!(NIGHT_NET.test(e.value) && e.legs[2] === "\u2014" && !/0DTE/.test(e.legend))) found.push(`the nightly tide borrows no 0DTE line of another session (${e.value}, ${e.legs[2]}, ${e.legend})`);
      return e;
    },
    async () => {
      const f = await homeRead(browser, WORLDS.olderLive, patch);
      if (!(NIGHT_NET.test(f.value) && f.pop.facts.Source === "pulse")) found.push(`a live series of an older session never displaces the nightly (${f.value}, ${f.pop.facts.Source})`);
      return f;
    },
  ];
  for (const step of steps) {
    const r = await step();
    if (r.errors.length) found.push(`Home throws nothing (${r.errors.join("; ")})`);
    if (first && found.length) break;
  }
  return found;
}

async function marketSuite(browser, patch, first = false) {
  const found = [];
  const steps = [
    [WORLDS.later, NIGHT_NET, "Market's tide is the nightly's when the nightly runs later"],
    [WORLDS.liveLater, LIVE_NET, "Market keeps the live series when it runs later"],
    [WORLDS.tie, LIVE_NET, "Market keeps the live series on a tie"],
    [WORLDS.bare, LIVE_NET, "Market ends a nightly at its last net"],
  ];
  for (const [world, want, what] of steps) {
    const r = await marketRead(browser, world, patch);
    if (!want.test(r.net || "")) found.push(`${what} (${r.net})`);
    if (r.errors.length) found.push(`Market throws nothing (${r.errors.join("; ")})`);
    if (first && found.length) break;
  }
  return found;
}

const browser = await launch();
try {
  const home = await homeSuite(browser, null);
  eq(home, [], "HOME TAKES, OF TWO TIDE SERIES OF ONE SESSION, THE ONE WHOSE LAST POINT IS LATER, keeps a tie and an older session as they were, and draws the 0DTE line of the session it shows");
  const market = await marketSuite(browser, null);
  eq(market, [], "MARKET'S TIDE TAKES THE SAME SERIES BY THE SAME RULE");

  const PLANTS = [
    ["Home takes the live series first whatever it reaches", HOME, "const tide = both ? laterOf(l, p) : [l, p]", "const tide = [l, p]", homeSuite],
    ["Home takes the nightly whenever both are of one session", HOME, "const tide = both ? laterOf(l, p) :", "const tide = both ? p :", homeSuite],
    ["Home gives a tie to the nightly", HOME, "return eb !== null && (ea === null || eb > ea) ? b : a;", "return eb !== null && (ea === null || eb >= ea) ? b : a;", homeSuite],
    ["Home ends a series at its last stamp, net or none", HOME, "      if (isNum(net[i]) === null) continue;\n", "", homeSuite],
    ["the nightly tide on Home never draws a 0DTE line", HOME, "const fits = (z, f) => (tide.live ? same(z.date) : Boolean(tide.session) && (z.date || (f && f.session) || null) === tide.session);", "const fits = (z) => tide.live && same(z.date);", homeSuite],
    ["the nightly tide on Home borrows a 0DTE line of another session", HOME, "const fits = (z, f) => (tide.live ? same(z.date) : Boolean(tide.session) && (z.date || (f && f.session) || null) === tide.session);", "const fits = (z) => same(z.date);", homeSuite],
    ["Home's disclosure says no live read is newer when the nightly runs later", HOME, "tide.over = both && tide === p;", "tide.over = false;", homeSuite],
    ["Market takes the live series first whatever it reaches", MARKET, "      if (nightFirst) series(\"Market\", pv, pulseSrc, pulseDay, min);\n", "", marketSuite],
    ["Market gives a tie to the nightly", MARKET, "return eb !== null && (ea === null || eb > ea) ? b : a;", "return eb !== null && (ea === null || eb >= ea) ? b : a;", marketSuite],
    ["Market ends a series at its last stamp, net or none", MARKET, "      if (isNum(net[i]) === null) continue;\n", "", marketSuite],
  ];
  let planted = 0;
  for (const [title, file, from, to, run] of PLANTS) {
    ok(SRC[file].split(from).length === 2, `the planted build "${title}" anchors once on the served module`);
    const found = (await run(browser, { [file]: [[from, to]] }, true))[0] || null;
    ok(found !== null, `THE PLANTED WRONG BUILD "${title}" FAILS: ${found || "NOT CAUGHT"}`);
    if (process.env.TIDE_SHOW === "1") console.log(`  ${title}: ${found}`);
    planted++;
  }
  console.log(`flows-tide-later-render: ${checks} checks, ${planted} planted wrong builds each failed`);
} finally {
  await browser.close();
}
