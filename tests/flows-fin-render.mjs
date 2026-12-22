import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://fin.test";
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const SCRIPT = "/assets/js/flows-ticker-fin.js";
const NOW = Date.parse("2026-12-05T12:00:00Z");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const M = 1e6;
const DAYS = ["2026-09-30", "2026-06-30", "2026-03-31", "2025-12-31", "2025-09-30", "2025-06-30", "2025-03-31", "2024-12-31"];
const REV = [1200, 1100, 1000, 950, 1000, 900, 880, 860];
const GP = [480, 440, 400, 380, 400, 360, 352, 344];
const OI = [120, 110, 90, 76, 100, 81, null, 68];
const NI = [60, 55, -20, 38, 50, 40, 35, 30];
const EBITDA = [180, 160, 140, 120, 150, 130, 120, 110];
const OCF = [200, 150, 100, 50, 120, 90, 80, 70];
const CAPEX = [40, -30, 20, 10, 25, 20, 18, 15];
const scaled = (v) => (v === null ? null : v * M);
const part = (x) => ({ at: Date.parse("2026-12-03T05:00:00Z"), rv: 1, x });

function cardX(over = {}) {
  const parts = {
    info: part({ ok: true, name: "Synthetic Example Holdings", sector: "Technology", issueType: "Common Stock", mcap: 12400 * M, beta: 1.1, desc: "An invented company." }),
    profile: part({ ok: true, name: "Synthetic Example Holdings", sector: "TECHNOLOGY", industry: "SOFTWARE - APPLICATION", exchange: "NYSE", country: "USA", currency: "USD",
      desc: "Synthetic Example Holdings makes <img src=x onerror=alert(1)> invented software for tests. A second sentence that is not printed.",
      mcap: 12500 * M, shares: 100 * M, pe: 24.56, peg: 1.5, beta: 1.234, hi52: 150, lo52: 50, target: 132 }),
    financials: part({ ok: true, currency: "USD", newest: DAYS[0],
      q: { inc: DAYS.map((d, i) => ({ d, rev: scaled(REV[i]), gp: scaled(GP[i]), oi: scaled(OI[i]), ni: scaled(NI[i]), ebitda: scaled(EBITDA[i]) })),
        bal: [{ d: DAYS[0], cash: 300 * M, debt: 900 * M, eq: 1500 * M, ta: 4000 * M, tl: 2500 * M, ca: 900 * M, cl: 600 * M, sh: 100 * M }],
        cf: DAYS.map((d, i) => ({ d, ocf: scaled(OCF[i]), capex: scaled(CAPEX[i]) })) },
      a: { inc: [], bal: [], cf: [] },
      eps: [{ d: "2026-12-31", rd: null, rep: null, est: 1.3 }, { d: "2026-09-30", rd: "2026-11-03", rep: 1.2, est: 1 }, { d: "2026-06-30", rd: "2026-08-04", rep: 0.9, est: 1 },
        { d: "2026-03-31", rd: "2026-05-05", rep: 1.1, est: 1.1 }, { d: "2025-12-31", rd: "2026-02-03", rep: 1.05, est: 0.9 }, { d: "2025-09-30", rd: "2025-11-04", rep: 0.8, est: 0.7 }] }),
    breakdown: part({ ok: true, date: DAYS[0], groups: [{ g: "product", total: 3000 * M, n: 8, rows: [{ m: "SubscriptionsMember", v: 900 * M }, { m: "us-gaapOperatingSegmentsMember / syxCloudServicesMember", v: 600 * M }, { m: "syxDevicesMember", v: 420 * M }, { m: "OneTimeSalesMember", v: 300 * M }, { m: "Licensing", v: 180 * M }, { m: "syxEuropeMember", v: 150 * M }] }] }),
    estimates: part({ ok: true, rows: [] }),
    analysts: part({ ok: true, newest: "2026-12-01T14:00:00.000Z", rows: [
      { ts: "2026-12-01T14:00:00.000Z", firm: "Alpha Research", action: "upgraded", rec: "buy", target: 150 },
      { ts: "2026-11-20T14:00:00.000Z", firm: "<b>Beta</b> Securities", action: "maintained", rec: "hold", target: 120.5 },
      { ts: "2026-11-01T14:00:00.000Z", firm: "Alpha Research", action: "maintained", rec: "hold", target: 140 },
      { ts: "2026-10-10T14:00:00.000Z", firm: "Gamma Capital", action: "downgraded", rec: "sell", target: null },
      { ts: "2026-06-01T14:00:00.000Z", firm: "Delta Partners", action: "maintained", rec: "buy", target: 160 }] }),
    ownership: part({ ok: true, rv: 2, n: 3, so: 100 * M, reportDate: DAYS[0], units: 25 * M, change: -0.5 * M, changeKnown: 2, up: 1, down: 1,
      top: [{ n: "Synthetic Index Trust", u: 12 * M, dU: 1.5 * M }, { n: "Example Asset Management", u: 8 * M, dU: -2 * M }, { n: "Sample Capital", u: 5 * M, dU: null }] }),
  };
  return { v: 1, ticker: "SYX101", sessionDate: "2026-12-04", dx: { v: 1, status: "ok", parts: { ...parts, ...over } } };
}

const html = (width) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Financials</title>
<link rel="stylesheet" href="/assets/css/base.css"><link rel="stylesheet" href="/assets/css/flows.css">
</head><body class="flows-body"><main id="flowsMain" style="padding:16px"><h1>Financials</h1><div id="box" style="width:${width}px"><h2>Module</h2><div id="host"></div></div></main>
<i hidden data-defer="fin" data-src="${SCRIPT}" data-css="/assets/css/flows-ticker-fin.css" id="ftFin"></i>
<script src="/assets/js/flows-ui.js"></script><script src="${SCRIPT}"></script></body></html>`;

async function open(browser, { width = 1320, patch = null } = {}) {
  const context = await browser.newContext({ viewport: { width: Math.max(390, width + 48), height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.fulfill({ status: 404, body: "" });
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: html(width) });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    const file = path.join(ROOT, url.pathname);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: "" });
    let body = fs.readFileSync(file);
    if (patch && url.pathname === SCRIPT) {
      const src = body.toString("utf8");
      ok(src.split(patch[0]).length === 2, `the planted build's target occurs exactly once: ${patch[0].slice(0, 60)}`);
      body = Buffer.from(src.replace(patch[0], patch[1]));
    }
    return route.fulfill({ contentType: MIME[path.extname(file)] || "application/octet-stream", body });
  });
  await page.goto(ORIGIN + "/", { waitUntil: "load" });
  await page.waitForFunction(() => window.FlowsUI && window.FlowsUI.financials && document.querySelector('link[href*="flows-ticker-fin.css"]') && [...document.styleSheets].some((s) => s.href && s.href.includes("flows-ticker-fin.css")));
  return { page, errors, close: () => context.close() };
}

const mount = (page, raw) => page.evaluate((r) => { const host = document.getElementById("host"); host.className = "is-slot"; window.FlowsUI.financials.mount(host, r); return host.dataset.state; }, raw);

const read = (page) => page.evaluate(() => {
  const host = document.getElementById("host");
  const t = (sel) => { const n = host.querySelector(sel); return n ? n.textContent.replace(/\s+/g, " ").trim() : null; };
  const k = (b, key) => t(`[data-b="${b}"] [data-k="${key}"] .fin-kv`);
  const sub = (b, key) => t(`[data-b="${b}"] [data-k="${key}"] .fin-ks, [data-b="${b}"] [data-k="${key}"] .fin-d`);
  const bars = (key) => [...host.querySelectorAll(`[data-k="${key}"] rect`)].map((r) => ({ cls: r.getAttribute("class"), y: +r.getAttribute("y"), h: +r.getAttribute("height"), v: r.dataset.v === undefined ? null : +r.dataset.v }));
  const zero = (key) => { const z = host.querySelector(`[data-k="${key}"] .fin-zero`); return z ? +z.getAttribute("y1") : null; };
  return {
    text: host.textContent,
    imgs: host.querySelectorAll("img, b, script").length,
    states: Object.fromEntries([...host.querySelectorAll(".fin-b")].map((b) => [b.dataset.b, b.dataset.state || "ok"])),
    none: Object.fromEntries([...host.querySelectorAll(".fin-b[data-state=none]")].map((b) => [b.dataset.b, b.querySelector(".fin-na").textContent.replace(/\s+/g, " ").trim()])),
    restTitle: t('[data-b="rest"] h3'), held: (host.querySelector(".fin") || { dataset: {} }).dataset.held || null,
    name: t(".fin-idn strong"), meta: t(".fin-idn span"), desc: t(".fin-desc"),
    mcap: k("val", "mcap"), pe: k("val", "pe"), peg: k("val", "peg"), beta: k("val", "beta"), target: k("val", "target"), gap: sub("val", "target"),
    at: (host.querySelector(".fin-rgm") || { style: { getPropertyValue: () => null } }).style.getPropertyValue("--at"), rangeSub: sub("val", "range"),
    period: t('[data-b="q"] .fin-p'),
    rev: k("q", "rev"), revYoy: sub("q", "rev"), ni: k("q", "ni"), niYoy: sub("q", "ni"), margins: t('[data-k="margins"] .fin-mgl'),
    oiBars: bars("oi"), niBars: bars("ni"), niZero: zero("ni"),
    cashW: [...host.querySelectorAll(".fin-hbt i")].map((i) => i.style.getPropertyValue("--w")), net: t('[data-k="net"]'), balV: [...host.querySelectorAll(".fin-hbv")].map((n) => n.textContent),
    ocf: k("cf", "ocf"), capex: k("cf", "capex"), fcf: k("cf", "fcf"), cfPeriod: t('[data-b="cf"] .fin-p'),
    tree: [...host.querySelectorAll(".fin-seg-t")].map((t) => [t.querySelector(".fin-hbl").textContent, t.querySelector(".fin-hbv").textContent, t.querySelector(".fin-hbt i").style.getPropertyValue("--w"), [...t.querySelectorAll(".fin-kids span")].map((k) => k.textContent)]),
    treeNote: t('[data-k="tree"] .fin-tx'), stacks: host.querySelectorAll('[data-b="seg"] .fin-stack').length,
    seg: [...host.querySelectorAll(".fin-leg:not([data-k]) li")].map((li) => [...li.querySelectorAll("span")].map((s) => s.textContent)), segTitle: t('[data-b="seg"] h3'),
    alt: [...host.querySelectorAll('.fin-leg[data-k="alt"] li')].map((li) => [...li.querySelectorAll("span")].map((s) => s.textContent)), segNote: t('[data-k="seg-note"]'), also: t('[data-k="also"]'),
    grow: [...host.querySelectorAll('[data-b="seg"] .fin-stack i')].map((i) => +i.style.flexGrow),
    beats: k("eps", "beats"), last: k("eps", "last"), lastSub: sub("eps", "last"), next: t('[data-b="eps"] [data-k="next"]'),
    dots: { rep: host.querySelectorAll('[data-k="eps-q"] .fin-rep').length, est: host.querySelectorAll('[data-k="eps-q"] .fin-est').length, up: host.querySelectorAll('[data-k="eps-q"] .fin-rep[data-tone="up"]').length, down: host.querySelectorAll('[data-k="eps-q"] .fin-rep[data-tone="down"]').length },
    counts: t(".fin-recl"), actions: [...host.querySelectorAll('[data-b="an"] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent)),
    holders: [...host.querySelectorAll('[data-b="own"] tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent)),
    heads: [...host.querySelectorAll("h3")].map((n) => n.textContent),
  };
});

const layout = (page) => page.evaluate(() => {
  const host = document.getElementById("host");
  const wide = (n) => n.scrollWidth > n.clientWidth + 1;
  const box = host.getBoundingClientRect();
  return {
    page: document.documentElement.scrollWidth > window.innerWidth,
    blocks: [...host.querySelectorAll(".fin-b")].filter((b) => { const r = b.getBoundingClientRect(); return r.right > box.right + 1 || r.left < box.left - 2; }).map((b) => b.dataset.b),
    cut: [...host.querySelectorAll(".fin-kv, .fin-kl, .fin-h h3, .fin-p, .fin-hbv, .fin-rgn")].filter(wide).map((n) => n.className + ":" + n.textContent),
    columns: new Set([...host.querySelectorAll(".fin-b")].map((b) => Math.round(b.getBoundingClientRect().left))).size,
    rows: new Set([...host.querySelectorAll(".fin-b")].map((b) => Math.round(b.getBoundingClientRect().top))).size,
    height: Math.round(host.querySelector(".fin").getBoundingClientRect().height),
    svgs: [...host.querySelectorAll("svg.fin-svg")].filter((s) => { const r = s.getBoundingClientRect(); return r.width < 40 || r.height < 12 || s.getAttribute("preserveAspectRatio"); }).length,
  };
});

const browser = await launch();
try {
  const PAGES = await import(path.join(ROOT, "shared/flows-pages.js"));
  const on = PAGES.FLOWS_PAGES.tickerPage({ username: "test", design: true }), off = PAGES.FLOWS_PAGES.tickerPage({ username: "test" });
  ok(/<i hidden data-defer="fin" data-src="\/assets\/js\/flows-ticker-fin\.js\?v=\d+" data-css="\/assets\/css\/flows-ticker-fin\.css\?v=\d+" id="ftFin"><\/i>/.test(on), "under the design switch the ticker page declares the financials group with its own sheet");
  ok(!off.includes("flows-ticker-fin") && !off.includes("ftFin"), "and with the switch off the page names neither the group nor its files");
  const client = fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker.js"), "utf8");
  ok(client.includes('.concat(document.getElementById("ftFin") ? [["m-fin", "Financials"]] : [])') && /if \(isIndex\(card\) \|\| !UI\.defer \|\| !\$\("ftFin"\)\) return;\s+const host = FIN\.host/.test(client) && client.includes('"m-fin": "Not for index funds and funds: they file no company statements."'), "the dock lists Financials, and the module is built, only on a page that declares the group");

  const world = await open(browser);
  const { page } = world;
  eq(await mount(page, { ticker: "SYX101", cardX: cardX(), spot: 110, now: NOW }), "ok", "a companion record with every part mounts the module");
  const r = await read(page);
  eq(r.heads, ["Company", "Valuation", "Quarters", "Balance", "Cash flow", "Revenue by product", "Earnings per share", "Analysts", "Largest holders"], "nine blocks, in reading order");
  eq([r.name, r.meta], ["Synthetic Example Holdings", "NYSE · Technology · Software - Application"], "the company's name, exchange, sector and industry, shouted labels set in title case");
  eq(r.desc, "Synthetic Example Holdings makes <img src=x onerror=alert(1)> invented software for tests.", "one sentence of the description, written as text");
  eq(r.imgs, 0, "and no third-party string becomes an element");
  eq([r.mcap, r.pe, r.peg, r.beta, r.target, r.gap], ["$12.5B", "24.6×", "1.50", "1.23", "$132.00", "+20.0% vs last"], "the valuation line: the profile's figures, and the target against the last price (132 / 110 - 1)");
  eq([r.at, r.rangeSub], ["60%", "Last $110.00"], "the last price stands 60% of the way from the 52-week low of 50 to the high of 150");
  eq(r.period, "Quarter ended Sep 30, 2026 · USD", "the quarters carry their period and currency");
  eq([r.rev, r.revYoy, r.ni, r.niYoy], ["$1.20B", "+20.0% on the year", "$60.0M", "+20.0% on the year"], "the latest quarter, against the quarter that ended a year earlier (1,200 against 1,000; 60 against 50), not the one before it");
  eq(r.margins, "Gross 40.0%Operating 10.0%Net 5.0%", "margins are the quarter's profit over its revenue");
  eq([r.oiBars.filter((b) => /fin-gap/.test(b.cls)).length, r.oiBars.filter((b) => /fin-bar/.test(b.cls)).length], [1, 7], "a quarter the feed did not state is a dashed outline and never a bar of zero");
  const neg = r.niBars.filter((b) => /is-neg/.test(b.cls)), pos = r.niBars.filter((b) => !/is-neg/.test(b.cls));
  ok(neg.length === 1 && neg[0].v === -20 * M && r.niZero !== null && Math.abs(neg[0].y - r.niZero) < 0.26 && pos.every((b) => Math.abs(b.y + b.h - r.niZero) < 0.26), "a loss hangs below the zero line and every profit stands on it, to the eighth of a unit the frame is drawn on");
  const tall = r.niBars.find((b) => b.v === 60 * M), small = r.niBars.find((b) => b.v === 30 * M);
  ok(Math.abs(tall.h / small.h - 2) < 0.02 && Math.abs(tall.h / neg[0].h - 3) < 0.03, "bar heights are the figures on one scale (60 is twice 30 and three times the loss of 20)");
  eq([r.balV, r.cashW, r.net], [["$300M", "$900M", "$1.50B"], ["20%", "60%", "100%"], "Net debt $600M"], "cash, debt and equity on one scale, and debt less cash");
  eq([r.ocf, r.capex, r.fcf, r.cfPeriod], ["$500M", "$100M", "$400M", "Four quarters to Sep 30, 2026 · USD"], "cash flow over four quarters: operating 500, capital spending 100 whatever its sign in the feed, free 400");
  eq([r.segTitle, r.seg, r.grow], ["Revenue by product", [["Cloud Services", "50%", "$600M"], ["Devices", "35%", "$420M"], ["Licensing", "15%", "$180M"]], [500, 350, 150]],
    "THE QUARTER'S REVENUE OF $1,200M IS SPLIT ONCE: of the ways the filing cuts it, the finest whose lines add to the statement's own figure is the bar, with taxonomy member names set in plain words");
  eq([r.also, r.alt, r.segNote], ["The same revenue, filed another way", [["Subscriptions", "75%", "$900M"], ["One Time Sales", "25%", "$300M"], ["Europe", "13%", "$150M"]], "2 more lines are not listed."],
    "the lines of the other cuts stand under it as shares of the same revenue, never as further parts of the bar, and the lines the record does not hold are counted");

  const lines = (list, n = list.length) => part({ ok: true, date: DAYS[0], groups: [{ g: "segments", total: list.reduce((a, q) => a + q[1], 0) * M, n, rows: list.map(([m, v]) => ({ m, v: v * M })) }] });
  const seen = async (b, over = {}) => { await mount(page, { ticker: "SYX101", cardX: cardX({ breakdown: b, ...over }), spot: 110, now: NOW }); return read(page); };
  const open3 = await seen(lines([["Alpha", 700], ["Beta", 360]]));
  eq([open3.segTitle, open3.stacks, open3.seg, open3.segNote], ["Revenue by segment", 0, [["Alpha", "58%", "$700M"], ["Beta", "30%", "$360M"]], "Shares of the quarter\u2019s revenue. Lines can overlap."], "lines that add to no revenue figure are shares of the quarter's revenue with no bar of a whole");
  const long = await seen(lines([["Alpha", 2600], ["Beta", 1500]]));
  eq([long.stacks, long.seg, long.segNote], [0, [["Alpha", "", "$2.60B"], ["Beta", "", "$1.50B"]], "No revenue figure of the same period to take shares of."], "a line larger than the quarter it is dated to has no share, and the block says why");
  const year = REV.slice(0, 4).reduce((a, v) => a + v, 0), annual = await seen(lines([["Alpha", year - 1000], ["Beta", 1000]]));
  eq([annual.stacks, annual.seg], [1, [["Alpha", "76%", "$3.25B"], ["Beta", "24%", "$1.00B"]]], "a filing that cuts four quarters is read against their sum");
  const alone = await seen(lines([["Alpha", 700], ["Beta", 500]]), { financials: { at: NOW, rv: 1, shed: 1 } });
  eq([alone.stacks, alone.seg.map((q) => q[1])], [0, ["", ""]], "with no statement held there is no share of anything");
  eq([r.beats, r.last, r.lastSub, r.next], ["3 of 5", "$1.20", "against $1.00 estimated", "Not reported yet, Dec '26: $1.30 estimated"], "earnings per share: three beats among the five quarters with both figures, the last report, and the quarter not reported yet");
  eq(r.dots, { rep: 5, est: 6, up: 3, down: 1 }, "one mark a figure: five reported, six estimated, three above and one below their estimate");
  eq(r.counts, "Buy 1Hold 1Sell 13 firms, 90 days", "the latest rating of each firm inside 90 days of now: an older rating of the same firm and a rating 187 days old are not counted");
  eq(r.actions.slice(0, 2), [["Dec 1", "Alpha Research", "upgraded to buy", "$150"], ["Nov 20", "<b>Beta</b> Securities", "maintained hold", "$120.50"]], "the latest actions, a firm's name as text");
  eq(r.actions[3], ["Oct 10", "Gamma Capital", "downgraded to sell", "—"], "an action with no target prints a dash");
  eq(r.holders, [["Synthetic Index Trust", "12.0M", "12.0%", "+1.50M"], ["Example Asset Management", "8.00M", "8.0%", "−2.00M"], ["Sample Capital", "5.00M", "5.0%", "—"]], "holders: shares, their part of the shares outstanding, and the change where one is stated");
  ok(!/NaN|undefined|null|\[object/.test(r.text), "nothing prints a missing value as a word");

  eq(await page.evaluate(() => ["syxUniformRentalAndFacilityServicesSegme", "syxFirstAidAndSafetyServicesSegmentMembe", "syxFirstAidAndSafetyServicesMember", "syxHomeSe"].map((n) => window.FlowsUI.financials.segName(n))),
    ["Uniform Rental and Facility Services", "First Aid and Safety Services Segment", "First Aid and Safety Services", "Home Se"], "a member name the record cut at forty characters loses the broken word and nothing else");

  eq(await page.evaluate(() => ["BLACKROCK, INC.", "VANGUARD PORTFOLIO MANAGEMEN", "Fmr", "Price T Rowe Associates /md/", "Primecap Management Co//", "Pital World Investors", "Bank Of Ameri Corp", "Jpmorgan Chase & Co", "Mirae Asset Global Etfs Hold", "Synthetic Index Trust", "<b>Fil</b>"].map((n) => window.FlowsUI.financials.holderName(n))),
    ["Blackrock, Inc.", "Vanguard Portfolio Management", "FMR", "Price T Rowe Associates", "Primecap Management Co", "Capital World Investors", "Bank of America Corp", "JPMorgan Chase & Co", "Mirae Asset Global ETFs Hold", "Synthetic Index Trust", "<b>Fil</b>"], "a holder's name is set as a person would write it, a filing suffix dropped and the letters the feed loses put back, and any other name left alone");
  eq(await page.evaluate(() => ["aaplIPhoneMember", "googYouTubeAdvertisingRevenueMember"].map((n) => window.FlowsUI.financials.segName(n))), ["iPhone", "YouTube Advertising Revenue"], "and a product keeps its own spelling");

  const nested = part({ ok: true, date: DAYS[0], groups: [{ g: "product", total: 1250 * M, n: 6, rows: [
    { m: "us-gaapOperatingSegmentsMember / syxCloudServicesMember", v: 500 * M }, { m: "us-gaapOperatingSegmentsMember / syxHostingMember / syxCloudServicesMember", v: 300 * M },
    { m: "syxProductsandServicesMember", v: 250 * M }, { m: "us-gaapOperatingSegmentsMember / syxSupportMember / syxCloudServicesMember", v: 200 * M }] }] });
  await mount(page, { ticker: "SYX101", cardX: cardX({ breakdown: nested }), spot: 110, now: NOW });
  const n = await read(page);
  eq([n.tree, n.stacks, n.seg], [[["Cloud Services", "$500M", "100%", ["Hosting 60%", "Support 40%"]], ["Products and Services", "$250M", "50%", []]], 0, []],
    "WHERE THE FEED LISTS A SEGMENT AND ITS PARTS TOGETHER, the parts stand under their segment as a share of it, the segments are bars on one scale, and no share of a whole that would count the parts twice is drawn");
  eq(n.treeNote, "Parts are a share of their segment. 2 more lines are not listed.", "and the lines the record does not hold are counted");

  for (const width of [2440, 1320, 760, 346]) {
    await page.evaluate((w) => { document.getElementById("box").style.width = w + "px"; }, width);
    await page.setViewportSize({ width: Math.max(390, width + 48), height: 900 });
    const l = await layout(page);
    eq([l.page, l.blocks, l.cut, l.svgs], [false, [], [], 0], `at a module width of ${width}px nothing leaves the module, no figure or label is cut and no chart is stretched or collapsed`);
    eq([l.columns, l.rows], width >= 1500 ? [6, 3] : width >= 1000 ? [4, 4] : width >= 640 ? [2, 6] : [1, 9], `and the nine blocks stand in ${width >= 1500 ? "three rows" : width >= 1000 ? "four rows" : width >= 640 ? "two columns" : "one column"}`);
    if (width >= 1500) ok(l.height <= 640, `AT THE WIDTH OF A 2560 PX SCREEN THE WHOLE MODULE IS ${l.height} PX TALL, inside the 658 px an open module has on a 2560x1440 screen, so nothing of it is behind a scroll`);
  }

  eq(await mount(page, { ticker: "SYX101", cardX: { status: "pending", loading: true }, spot: 110, now: NOW }), "pending", "while the companion record is on its way the module says pending");
  ok(/not published yet/.test((await read(page)).text.replace(/\s+/g, " ")) || await page.evaluate(() => document.querySelector("#host .ui-silent") !== null), "with the standard silent state");
  eq(await mount(page, { ticker: "SYX901", cardX: { v: 1, ticker: "SYX901" }, spot: 50, fund: true, now: NOW }), "quiet", "a fund, which stores no company filings, is quiet and draws no empty frame");
  eq(await page.evaluate(() => document.querySelectorAll("#host .fin-b").length), 0, "with no block");

  const shed = { at: NOW, rv: 1, shed: 1 };
  await mount(page, { ticker: "SYX101", cardX: cardX({ financials: shed, analysts: part({ ok: false, reason: "empty" }), ownership: undefined, breakdown: part({ ok: false, reason: "type:value" }) }), spot: null, now: NOW });
  const s = await read(page);
  eq(s.none, { seg: "—The feed's answer could not be read.", an: "—The feed lists none for this name.", own: "—Not read yet.", rest: "—Left out of tonight's record to keep it within its size." },
  "a part that failed, came back empty or was never read is a dash with that reason in its own block, and the blocks that share one reason are one row that says it once");
  eq([s.restTitle, s.held, s.states.q, s.states.bal, s.states.cf, s.states.eps], ["Quarters · Balance · Cash flow · Earnings per share", "3", undefined, undefined, undefined, undefined], "that row names the blocks it stands for, and they are not drawn again above it");
  eq([s.states.id, s.states.val, s.mcap, s.target, s.gap, s.rangeSub], ["ok", "ok", "$12.5B", "$132.00", "No last price is held.", "No last price is held."], "while the parts that are held still draw, and a figure that needs the last price says it has none");
  ok(!/\$0|NaN|undefined|null/.test(s.text), "and no absent figure is printed as a zero");
  const listed = Object.fromEntries(["profile", "financials", "breakdown", "estimates", "analysts", "ownership"].map((k) => [k, shed]));
  for (const width of [2440, 1320, 760, 346]) {
    await page.evaluate((w) => { document.getElementById("box").style.width = w + "px"; }, width);
    await page.setViewportSize({ width: Math.max(390, width + 48), height: 900 });
    await mount(page, { ticker: "SYX101", cardX: cardX(listed), spot: 110, now: NOW });
    const a = await read(page), l = await layout(page);
    eq([a.states, a.restTitle, a.held, a.mcap, l.page, l.blocks, l.cut], [{ id: "ok", val: "ok", rest: "none" }, "Quarters · Balance · Cash flow · Revenue by segment · Earnings per share · Analysts · Largest holders", "0", "$12.4B", false, [], []],
      `a name whose listing alone is held, at ${width}px: the company and what is known of its valuation, then one row for the seven blocks left out, nothing cut and nothing outside the module`);
  }
  await mount(page, { ticker: "SYX101", cardX: cardX(Object.fromEntries(["info", "profile", "financials", "breakdown", "estimates", "analysts", "ownership"].map((k) => [k, shed]))), spot: 110, now: NOW });
  const g = await read(page);
  eq([g.states, g.none], [{ all: "none" }, { all: "—Left out of tonight's record to keep it within its size." }], "a name whose every part was left out says so once, in one block across the module, and not once a block");
  eq(await page.evaluate(() => { const b = document.querySelector("#host .fin-all"), f = document.querySelector("#host .fin"); return Math.round(b.getBoundingClientRect().width) >= Math.round(f.getBoundingClientRect().width); }), true, "and that block is as wide as the module");
  await mount(page, { ticker: "SYX101", cardX: cardX({ profile: shed }), spot: 110, now: NOW });
  const v = await read(page);
  eq([v.states.val, v.mcap, v.pe, v.peg, v.target, v.gap, v.rangeSub, await page.evaluate(() => [...document.querySelectorAll('#host [data-b="val"] .fin-na')].map((n) => n.textContent.replace(/\s+/g, " ").trim()))],
    ["ok", "$12.4B", "—", "—", "—", null, null, ["—Left out of tonight's record to keep it within its size."]], "figures of one block that are absent for one reason carry that reason once, under the block, while the held ones still print");
  eq(world.errors, [], "no page error");
  await world.close();

  const PLANTED = [
    ["free cash flow adds capital spending", ["o !== null && c !== null ? o - Math.abs(c) : null", "o !== null && c !== null ? o + Math.abs(c) : null"], (x) => x.fcf === "$400M"],
    ["a quarter the feed did not state drawn as zero", ["values: asc.map((r) => num(r[k])), latest: a,", "values: asc.map((r) => num(r[k]) || 0), latest: a,"], (x) => x.oiBars.filter((b) => /fin-gap/.test(b.cls)).length === 1],
    ["growth against the previous quarter", ["const ya = yearAgo(inc, 0);", "const ya = inc[1] || null;"], (x) => x.revYoy === "+20.0% on the year"],
    ["a segment's parts counted beside it in one whole", ["if (split || !list.some((r) => r.up)) return", "if (list.length) return"], "nested"],
    ["shares of the sum of every cut of the revenue", ["|| r.v > of * 1.0002 ? null : r.v / of;", "|| r.v > of * 1.0002 ? null : r.v / g.total;"], (x) => x.seg[0][1] === "50%" && x.alt[0][1] === "75%"],
    ["the coarsest cut taken for the split", ["|| n > best.n)) best = { n, m };", "|| n < best.n)) best = { n, m };"], (x) => x.seg.length === 3],
    ["a near sum taken for the whole", ["<= 2e-4 &&", "<= 2e-1 &&"], (x) => x.seg.map((q) => q[0]).join() === "Cloud Services,Devices,Licensing"],
    ["a part left out read as an empty answer", ["if (p.shed) return { x: null, why: WHY.shed, at };", "if (p.shed) return { x: { ok: true }, why: null, at };"], null],
  ];
  for (const [name, patch, holds] of PLANTED) {
    const w = await open(browser, { patch });
    let good;
    if (holds === "nested") { await mount(w.page, { ticker: "SYX101", cardX: cardX({ breakdown: nested }), spot: 110, now: NOW }); const x = await read(w.page); good = x.tree.length === 2 && x.stacks === 0; }
    else if (holds) { await mount(w.page, { ticker: "SYX101", cardX: cardX(), spot: 110, now: NOW }); good = holds(await read(w.page)); }
    else { await mount(w.page, { ticker: "SYX101", cardX: cardX({ financials: shed }), spot: 110, now: NOW }); good = /Left out of tonight/.test((await read(w.page)).none.rest || ""); }
    ok(!good, `PLANTED WRONG BUILD FAILS: ${name}`);
    await w.close();
  }
  {
    const ticker = fs.readFileSync(path.join(ROOT, "assets/js/flows-ticker.js"), "utf8");
    const label = (/UI\.defer\("fin", \{[^}]*label: "([^"]*)"/.exec(ticker) || [])[1];
    eq(label, "The financials module", "the page asks for the Financials group under a singular name, so no sentence says the financials is");
    const failing = async (name) => {
      const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
      const page = await ctx.newPage();
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== ORIGIN) return route.fulfill({ status: 404, body: "" });
        if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fail</title></head><body class="flows-body"><main id="flowsMain"><div id="host"><p>placeholder</p></div></main><i hidden data-defer="fin" data-src="/assets/js/missing-fin.js"></i><script src="/assets/js/flows-ui.js"></script></body></html>` });
        const file = path.join(ROOT, url.pathname);
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: "" });
        return route.fulfill({ contentType: MIME[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
      });
      await page.goto(ORIGIN + "/", { waitUntil: "load" });
      await page.evaluate((l) => { window.FlowsUI.defer("fin", { when: "now", el: document.getElementById("host"), label: l }); }, name);
      await page.waitForSelector("#host .ui-defer button");
      const said = await page.evaluate(() => document.querySelector("#host .ui-defer").textContent);
      await ctx.close();
      return said;
    };
    eq(await failing(label), "The financials module is unavailable: its script did not load.Retry", "a Financials script that does not load says so in a sentence that agrees with its subject");
    ok(/financials is unavailable/.test(await failing("The financials")), "while the plural label it replaced would have read the financials is, which the same probe can see");
  }
} finally {
  await browser.close();
}
console.log(`✓ flows-fin-render: ${checks} assertions — the Financials module of a name's page: declared only under the design switch, nine blocks from the stored companion record, every printed figure against the fixture's own arithmetic, bars on one scale with losses under the zero line and unstated quarters as outlines, third-party text as text, four module widths from a phone to a 2560 px screen with nothing cut, segments that nest drawn under their segment and never added to it, the pending, fund, left-out, failed, empty and unread states as a dash with its reason, and eight planted wrong builds`);
