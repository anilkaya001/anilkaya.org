import assert from "node:assert/strict";
import http from "node:http";
import { chromium } from "playwright";
import { signSession } from "../shared/session.js";
import { startWorker, SESSION_SECRET, FLOWS_TEST_USER } from "./worker-server.mjs";
import * as BS from "../shared/flows-quant-bs.js";
import * as SMILE from "../shared/flows-quant-smile.js";
import * as WORLD from "../shared/flows-quant-world.js";
import * as QC from "../shared/flows-quant-card.js";
import * as QP from "../scripts/flows-quant-pipeline.mjs";
import { STATE_STRUCTURES } from "../shared/flows-neuron.js";
import { easternDay, prevTradingDay, isTradingDay, shiftDay } from "../shared/flows-freshness.js";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const MINUS = "−";
const DASH = "—";

const flat = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

const SESSION_DAY = prevTradingDay(easternDay(Date.now()));
const DAYS = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const monthlies = (() => {
  const out = [];
  const y0 = Number(SESSION_DAY.slice(0, 4)), m0 = Number(SESSION_DAY.slice(5, 7)) - 1;
  for (let i = 0; i < 8; i++) {
    const first = new Date(Date.UTC(y0, m0 + i, 1));
    const third = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1 + ((5 - first.getUTCDay() + 7) % 7) + 14));
    const day = third.toISOString().slice(0, 10);
    if (isTradingDay(day)) out.push(day);
  }
  return out;
})();
const NEAR = monthlies.find((d) => DAYS(SESSION_DAY, d) >= 21 && DAYS(SESSION_DAY, d) <= 44) || (() => {
  let d = shiftDay(SESSION_DAY, 28);
  while (new Date(d + "T00:00:00Z").getUTCDay() !== 5 || !isTradingDay(d)) d = shiftDay(d, 1);
  return d;
})();
const BROKEN = monthlies.find((d) => d > NEAR);
const FAR = monthlies.find((d) => DAYS(SESSION_DAY, d) >= 84 && d > BROKEN);
const NEAR_DTE = DAYS(SESSION_DAY, NEAR);
const OCC = (d) => d.slice(2).replace(/-/g, "");
const NY = OCC(NEAR);
const FY = OCC(FAR);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NEAR_LABEL = MONTHS[Number(NEAR.slice(5, 7)) - 1] + " " + Number(NEAR.slice(8, 10));
const PREV_DAY = prevTradingDay(SESSION_DAY);
const EARNINGS = shiftDay(NEAR, 20);

const greeks = (d, g, t, v, r) => ({
  delta: String(d), gamma: String(g), theta: String(t), vega: String(v), rho: String(r),
});

const NEAR_CALLS = [

  { option_symbol: `AAA${NY}C00100000`, nbbo_bid: "4.90", nbbo_ask: "5.10",
    implied_volatility: "0.30", volume: "100", open_interest: "500",
    ...greeks(0.55, 0.03, -0.05, 0.12, 0.04) },

  { option_symbol: `AAA${NY}C00110000`, nbbo_bid: "1.90", nbbo_ask: "2.10",
    implied_volatility: "0.28", volume: "80", open_interest: "400",
    ...greeks(0.30, 0.02, -0.04, 0.10, 0.02) },

  { option_symbol: `AAA${NY}C00120000`, nbbo_bid: "0.45", nbbo_ask: "0.55",
    implied_volatility: null, volume: "5", open_interest: "20",
    delta: null, gamma: null, theta: null, vega: null, rho: null },
];

const NEAR_PUTS = [

  { option_symbol: `AAA${NY}P00100000`, nbbo_bid: "4.90", nbbo_ask: "5.10",
    implied_volatility: "0.31", volume: "60", open_interest: "300",
    ...greeks(-0.45, 0.03, -0.05, 0.12, -0.03) },
  { option_symbol: `AAA${NY}P00090000`, nbbo_bid: "1.40", nbbo_ask: "1.60",
    implied_volatility: "0.35", volume: "10", open_interest: "120",
    ...greeks(-0.20, 0.02, -0.03, 0.08, -0.01) },

  { option_symbol: `AAA${NY}P00080000`, nbbo_bid: null, nbbo_ask: "0.10",
    implied_volatility: "0.40", volume: "0", open_interest: "5",
    ...greeks(-0.05, 0.01, -0.01, 0.02, -0.01) },
];

const farCall = (strike) => ({
  option_symbol: "AAA" + FY + "C" + String(strike * 1000).padStart(8, "0"),
  nbbo_bid: "1.00", nbbo_ask: "1.20", implied_volatility: "0.30",
  volume: "1", open_interest: "10", ...greeks(0.5, 0.01, -0.01, 0.05, 0.01),
});
const FAR_CALLS_P1 = Array.from({ length: 500 }, (_, i) => farCall(i + 1));
const FAR_CALLS_P2 = Array.from({ length: 500 }, (_, i) => farCall(i + 501));
const FAR_PUTS = [90, 100, 110].map((k) => ({
  option_symbol: "AAA" + FY + "P" + String(k * 1000).padStart(8, "0"),
  nbbo_bid: "2.00", nbbo_ask: "2.20", implied_volatility: "0.30",
  volume: "1", open_interest: "10", ...greeks(-0.4, 0.01, -0.01, 0.05, -0.01),
}));

const SVI = { a: 0.006, b: 0.06, rho: -0.55, m: 0.02, sigma: 0.12 };
const BBB = (() => {
  const T = NEAR_DTE / 365, F = 102 * Math.exp(0.04 * T), D = Math.exp(-0.04 * T);
  const rng = WORLD.xoshiro128ss("bbb");
  const rows = { C: [], P: [] };
  for (let K = 70; K <= 135 + 1e-9; K += 2.5) {
    const vol = Math.sqrt(SMILE.sviW(SVI, Math.log(K / F)) / (32 / 365));
    for (const type of ["C", "P"]) {
      const price = BS.black76(F, D, K, vol, T, type);
      const half = Math.max(0.01, 0.012 * price);
      const mid = price + (rng.uniform() - 0.5) * half;
      const otm = type === "C" ? K >= 102 : K <= 102;
      const oi = Math.round((otm ? 5000 : 1800) * Math.exp(-Math.abs(Math.log(K / 102)) / 0.1)) + 300;
      rows[type].push({
        option_symbol: "BBB" + NY + type + String(Math.round(K * 1000)).padStart(8, "0"),
        nbbo_bid: String(Math.max(0.01, Math.round((mid - half) * 100) / 100)), nbbo_ask: String(Math.round((mid + half) * 100) / 100 + 0.01),
        implied_volatility: String(vol), open_interest: String(oi), volume: String(Math.round(oi / 7)),
        ...greeks(0.5, 0.01, -0.01, 0.05, 0.01),
      });
    }
  }
  return rows;
})();

const upstreamCalls = [];
const upstream = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  upstreamCalls.push(url.pathname + url.search);
  const m = url.pathname.match(/\/api\/stock\/([^/]+)\//);
  const ticker = m ? decodeURIComponent(m[1]).toUpperCase() : "";
  const send = (status, body) => {
    res.setHeader("Content-Type", "application/json");
    res.writeHead(status);
    res.end(JSON.stringify(body));
  };

  if (url.pathname.endsWith("/stock-state")) {
    if (ticker === "SPY") {
      return send(200, { data: { close: "600.00", prev_close: "598.00",
        market_time: "regular", tape_time: SESSION_DAY + " 18:06:00+00:00" } });
    }
    if (ticker === "AFT") {
      return send(200, { data: { close: "104.00", prev_close: "100.00",
        market_time: "postmarket", tape_time: SESSION_DAY + "T21:30:00Z" } });
    }
    if (ticker === "NOP") {
      return send(200, { data: { close: "102.00", market_time: "regular", tape_time: SESSION_DAY + " 18:06:00+00:00" } });
    }
    const state = { close: "102.00", prev_close: "100.00",
      market_time: "regular", tape_time: SESSION_DAY + " 18:06:00+00:00" };
    return send(200, ticker === "BAR" ? state : { data: state });
  }

  if (url.pathname.includes("/ohlc/")) {
    if (ticker === "AFT") {
      return send(200, { data: [
        { date: SESSION_DAY, market_time: "po", close: "104.00" },
        { date: SESSION_DAY, market_time: "r", close: "101.50" },
        { date: SESSION_DAY, market_time: "pr", close: "99.00" },
        { date: PREV_DAY, market_time: "r", close: "100.00" },
      ] });
    }
    return send(200, { data: [{ date: PREV_DAY, close: "100.00" }] });
  }

  if (url.pathname.endsWith("/info")) {

    return send(200, { data: {
      next_earnings_date: EARNINGS, announce_time: "postmarket",
      issue_type: "Common Stock", beta: "1.50",
    } });
  }

  if (url.pathname.endsWith("/expiry-breakdown")) {
    if (ticker === "ZZZ") return send(200, { data: [] });
    if (ticker === "YYY") return send(500, {});
    return send(200, { data: [
      { expires: NEAR, chains: 5, open_interest: 1320, volume: 250 },
      { expires: BROKEN, chains: 10, open_interest: 400, volume: 5 },
      { expires: FAR, chains: 12223, open_interest: 90000, volume: 40 },
    ] });
  }

  if (url.pathname.endsWith("/option-contracts")) {
    const expiry = url.searchParams.get("expiry");
    const type = url.searchParams.get("option_type");
    const page = Number(url.searchParams.get("page") || "1");
    if (expiry === BROKEN) return send(500, {});
    if (ticker === "BBB" && expiry === NEAR) return send(200, { data: type === "call" ? BBB.C : BBB.P });
    if (expiry === NEAR) {
      return send(200, { data: type === "call" ? NEAR_CALLS : NEAR_PUTS });
    }
    if (expiry === FAR) {
      if (type === "put") return send(200, { data: FAR_PUTS });
      return send(200, { data: page >= 2 ? FAR_CALLS_P2 : FAR_CALLS_P1 });
    }
    return send(200, { data: [] });
  }

  return send(404, {});
});
await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
const upstreamURL = `http://127.0.0.1:${upstream.address().port}`;

const INGEST = "strategy-ingest-token";
const server = await startWorker({
  extraVars: ["UW_API_KEY:test-uw-key", `UW_BASE:${upstreamURL}`, `FLOWS_INGEST_TOKEN:${INGEST}`, "FLOWS_DESIGN:2"],
});
const token = await signSession(
  { sub: FLOWS_TEST_USER, aud: "flows", epoch: "1", exp: Date.now() + 600000 }, SESSION_SECRET);

{
  const GARCH = { status: "ok", omega: 0.045, alpha: 0.05, beta: 0.9, nu: 7, lambda: -0.1, avg21Vol: 24, nextVol: 23,
    sigma2Next: Math.pow(0.23, 2) / 252, persistence: 0.95, grade: 3, why: [], converged: true };
  const closes = (() => { const c = [100]; const rng = WORLD.xoshiro128ss("closes"); for (let i = 0; i < 260; i++) c.push(c[c.length - 1] * Math.exp(0.015 * WORLD.normalDraw(rng))); return c; })();
  const pLaw = QC.compactLaw(QP.garchLaw({ garch: GARCH, ticker: "BBB", sessionDate: SESSION_DAY, closes, rate: 0.04, paths: 2048 }));
  const card = {
    ticker: "BBB", sessionDate: SESSION_DAY, generatedAt: new Date().toISOString(), panels: {},
    engine: {
      v: 1, engine: "q1", asOf: SESSION_DAY, spot: 101.5, atr: 2, rate: { r: 0.04, method: "constant", n: 0 },
      facts: [], state: { state: "pinned", direction: null, confidence: 2, ...STATE_STRUCTURES.pinned.rich },
      levels: { callWall: 105, putWall: 97.5, magnet: 102.5, flip: 100, maxPain: 102.5, atr: 2 }, event: null, pLaw,
      structures: [], ideas: [], noTrade: null,
    },
  };
  const put = await fetch(server.baseURL + "/api/flows/ingest?key=card%3ABBB", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + INGEST }, body: JSON.stringify(card),
  });
  ok(put.ok, `a card with an engine block and a GARCH law is published for BBB (${put.status})`);
}

const browser = await chromium.launch();
try {
  {
    const cookie = { Cookie: "flows_session=" + token };
    const withEngine = await (await fetch(server.baseURL + "/api/flows/strategy?t=AAA&expiry=" + NEAR + "&engine=1",
      { headers: cookie })).json();
    const e = withEngine.engine;
    ok(e && e.status === "ok" && e.spotSource === "stock-state" && e.spot === 102,
       `engine=1 runs the card engine on the expiry just read, priced against the live print (${e && e.status}, ${e && e.spotSource})`);
    ok(e && e.expiries.length === 1 && e.expiries[0].expiry === NEAR && e.expiries[0].smile && e.expiries[0].forward,
       "for that one expiry only, with its smile and its parity forward");
    ok(e && Array.isArray(e.fits) && e.fits.length === 1 && e.fits[0].slice && e.fits[0].forward && Number.isFinite(e.asOfMs) && e.stale === false,
       "and with the full-precision fit, the clock it priced at and the stale flag, which is everything the page needs to price as the Worker does");
    ok(e && Array.isArray(e.structures) && Array.isArray(e.facts) && "noTrade" in e,
       "in the same structure objects the card publishes, so the page reads one shape wherever it came from");
    ok(e && e.lawFrom === null && e.pLaw === null, "and with no card published for the name, no real-world law is invented for it");
    const plain = await (await fetch(server.baseURL + "/api/flows/strategy?t=AAA&expiry=" + NEAR, { headers: cookie })).json();
    ok(!("engine" in plain), "without engine=1 the payload is the feed read it always was");
  }

  {
    const cookie = { Cookie: "flows_session=" + token };
    const read = async (t) => (await fetch(server.baseURL + "/api/flows/strategy?t=" + t, { headers: cookie })).json();
    const enveloped = await read("AAA");
    ok(enveloped.spotSource === "stock-state" && enveloped.spot === 102 && enveloped.tapeTime !== null && enveloped.marketTime === "regular",
       "the context reads the feed's real {data:{...}} stock-state envelope as the live print it holds, with its tape time and session");
    eq(enveloped.asOf, SESSION_DAY, "and dates the session by the print's New York day");
    eq(enveloped.basis.status, "unchecked", "there is no chain in a context read, so its basis says it was not checked");
    eq(enveloped.basis.printSource, "stock-state", "and says what the print is");
    const bare = await read("BAR");
    ok(bare.spotSource === "stock-state" && bare.spot === 102, "a bare body, the shape earlier fixtures used, still reads");
    const after = await read("AFT");
    eq(after.spot, 101.5, "after hours the lab's spot is the regular close, not the 104.00 print");
    eq(after.spotSource, "daily-close", "labelled a close");
    eq(after.basis.printSource, "regular-close", "and named as a regular close in the basis");
    eq(after.asOf, SESSION_DAY, "of the session it belongs to");
  }

  {
    const cookie = { Cookie: "flows_session=" + token };
    const read = async (q) => { const r = await fetch(server.baseURL + "/api/flows/strategy?" + q, { headers: cookie }); return { status: r.status, body: await r.json() }; };
    const none = await read("t=ZZZ"), dead = await read("t=YYY"), book = await read("t=AAA&expiry=" + BROKEN), far = await read("t=AAA&expiry=" + FAR), nop = await read("t=NOP");
    ok(none.status === 200 && none.body.expiryStatus === "quiet" && none.body.expiries.length === 0, "a name that lists no option is a quiet reading (" + none.body.expiryStatus + ")");
    ok(dead.status === 200 && dead.body.expiryStatus === "unreadable" && dead.body.spot === 102, "an expiry list that failed is unreadable, and the price that was read stays (" + dead.body.expiryStatus + ")");
    ok(book.status === 502, "a book the feed fails on is a 502 and never an empty book (" + book.status + ")");
    ok(far.body.callsTruncated === true && far.body.putsTruncated === false && far.body.calls.length === 1000, "a side past the page limit says it is cut, the other side does not");
    eq(nop.body.prevClose, null, "a name with no previous close has none, never its own price");
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await context.addCookies([{ name: "flows_session", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" }]);
    const page = await context.newPage(), pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    const go = async (q) => { await page.goto(server.baseURL + "/flows/strategy/" + q, { waitUntil: "domcontentloaded" }); await page.waitForFunction(() => !/^Reading/.test(document.getElementById("sgStatus").textContent), null, { timeout: 30000 }); };
    const facts = () => page.$$eval("#sgFacts .sg-fact", (n) => Object.fromEntries(n.map((r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent])));
    const usd = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
    await go("?t=BBB");
    const e = (await (await fetch(server.baseURL + "/api/flows/strategy?t=BBB&expiry=" + NEAR + "&engine=1", { headers: { Cookie: "flows_session=" + token } })).json()).engine;
    ok(e && e.status === "ok" && e.lawFrom === "card" && e.structures.length >= 2 && e.ideas.length >= 1, `with a card and its law published, the Worker prices and ranks ${e && e.structures.length} structures on BBB`);
    const idea = e.structures.find((s) => s.id === e.ideas[0]), f = await facts();
    eq(await page.$eval('#sgTiles [aria-checked="true"]', (t) => t.dataset.family), idea.family, `THE PAGE ON THE REAL WORKER opens on the engine's first idea (${idea.family})`);
    eq(JSON.stringify(await page.$$eval("#sgRail .sg-handle", (hs) => hs.map((x) => Number(x.getAttribute("aria-valuenow"))).sort((a, b) => a - b))), JSON.stringify(idea.legs.filter((l) => l.type !== "S").map((l) => l.k).sort((a, b) => a - b)), "with exactly the engine's legs, one handle a strike");
    eq(f["Most it makes"], idea.profitUnbounded ? "no cap" : usd(idea.maxProfit), "the most it makes is the Worker's");
    eq(f["Most it loses"], idea.lossUnbounded ? "no floor" : usd(idea.maxLoss), "and so is the most it loses");
    eq(f.Grade, idea.grade + " of 3", "and its grade");
    ok(flat(await page.textContent("#sgSay")).includes(usd(idea.ev.p)), "and its average, in the first line: " + flat(await page.textContent("#sgSay")));
    await go("?t=ZZZ");
    ok(/ZZZ was read and lists no option expiries/.test(flat(await page.textContent("#sgStatus"))) && await page.getAttribute("#sgStatus", "data-empty") === "quiet", "a name that lists none is said as a reading and not as a failure");
    await go("?t=YYY");
    ok(/YYY: the expiry list did not come back/.test(flat(await page.textContent("#sgStatus"))) && await page.getAttribute("#sgStatus", "data-empty") === "unreadable", "and a list that failed as a failure");
    await go("?t=AAA&expiry=" + BROKEN);
    ok(/did not come back/.test(flat(await page.textContent("#sgStatus"))) && await page.locator("#sgNote .ui-more").count() === 1, "a book that failed names its day and offers Retry: " + flat(await page.textContent("#sgStatus")));
    eq(pageErrors.length, 0, `no uncaught browser error (${pageErrors.join(" | ")})`);
    await context.close();
  }

  console.log(`\u2713 flows-strategy: ${checks} assertions \u2014 the strategy route on the real Worker: the engine run on the expiry just read, the live print, a bare body and the regular close after hours, the three silences (none listed, a list that failed, a book that failed), a side cut at the page limit, no invented previous close; and the page served by that Worker opening on its first idea with its figures. The page itself is held by flows-strategy-render`);
} finally {
  await browser.close();
  await server.stop();
  await new Promise((r) => upstream.close(r));
}
