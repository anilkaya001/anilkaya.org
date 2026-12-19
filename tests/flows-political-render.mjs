import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import * as L from "../shared/flows-political.js";
import { buildNames, epochDay } from "../shared/flows-identity.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const HTML = PAGES.politicalPage({ username: "test" });
const JS = fs.readFileSync(path.join(ROOT, "assets/js/flows-political.js"), "utf8");
const CSS = fs.readFileSync(path.join(ROOT, "assets/css/flows-political.css"), "utf8");
const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(|(?<![-\w])(?:white|black|red|green|blue|gray|grey|orange|yellow)(?![-\w])/;
const COLOUR_FN = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(/;
const FORBID_WORDS = /\b(unusual|alert|alerts|screen|rare|sigma)\b|\bat (the )?(ask|bid)\b/i;
const forbidden = (t) => FORBID_WORDS.test(t) || /\bNOW\b/.test(t);
const MINUS = "\u2212", DASH = "\u2014";
const DAY = 864e5;

const WIN = 90, ASOF = "2026-10-16", MINF = 3;
const READ_AT = "2026-10-16T21:33:09.239Z";

const row = (t, bought, sold, filers, lag, o = {}) => ({
  t, asset: null, bought, boughtLo: Math.round(bought * 0.45), boughtHi: Math.round(bought * 1.55), sold,
  buys: Math.max(1, Math.round(filers * 1.4)), sells: sold ? Math.max(1, Math.round(filers / 2)) : 0, filers,
  medianLagDays: lag, openBands: 0, openFloor: 0, ownerKnown: 4, selfFiled: 2, freshBuys: filers > 3 ? 1 : 0, ...o,
});
const RAW = [
  row("ALFA", 15441003, 24001.5, 3, 29), row("BRVO", 4389004.5, 855004, 10, 24), row("CLDR", 3671000, 0, 5, 33),
  row("DUNE", 3101000, 0, 4, 18), row("ECHO", 3002000, 0, 3, 41), row("FJRD", 2973000, 0, 1, 60),
  row("GLEN", 834000, 0, 1, 12), row("HALO", 801000, 90000, 2, 22), row("IRIS", 762000, 0, 2, 70),
  row("JUNO", 751000, 0, 2, 25), row("KILO", 742000, 0, 2, 31), row("LIMA", 1170000, 839000, 5, 29),
  row("MIKE", 400000, 300000, 3, 15), row("NOVA", 350000, 50000, 4, 50), row("OSLO", 310000, 0, 3, 8),
  row("PERU", 290000, 0, 1, 90), row("QUAY", 250000, 20000, 2, 120), row("RUBY", 200000, 0, 6, null),
  row("SAGE", 150000, 0, 3, 14), row("TALL", 120000, 0, 2, 9), row("UNIT", 100000, 0, 1, 5),
  row("VEGA", 90000, 0, 3, 36, { openBands: 1, openFloor: 50000 }),
  row("WREN", 200000, 3000000, 2, 27), row("XRAY", 500000, 900000, 4, 33), row("YARD", 300000, 400000, 2, 20),
  row("ZEST", 1000000, 1600000, 3, 45), row("AMBR", 50000, 600000, 1, 10), row("BOLT", 400000, 500000, 3, 12),
  row("SPY", 3000000, 0, 1, 30), row("IWM", 1200000, 0, 2, 15), row("XLE", 100000, 2000000, 1, 40),
];
const WHO = [["Dana Whitfield", "house"], ["Omar Haddad", "senate"], ["Lee Tran", "executive"], ["Priya Raman", "house"]];
const RECENT = Array.from({ length: 24 }, (_, i) => {
  const [who, memberType] = WHO[i % 4];
  const named = i % 2 === 0 || i === 5;
  const side = i % 7 === 3 ? null : i % 3 === 0 ? "sell" : "buy";
  const day = (n) => new Date(Date.parse(ASOF + "T00:00:00Z") - n * DAY).toISOString().slice(0, 10);
  return {
    who, id: "id" + (i % 4), memberType, t: named ? RAW[(i * 3) % 22].t : null, asset: null, executedBy: "self", side,
    txnType: side === "buy" ? "Purchase" : side === "sell" ? "Sale" : "Receive", lo: 1001 + i * 1000, hi: 15000 + i * 5000,
    mid: 8000 + i * 3000, openBand: false, txnDate: day(5 + i), filedDate: day(Math.floor(i / 3)), lagDays: 5 + i - Math.floor(i / 3),
    reporter: who, notes: named ? null : "Treasury Note " + (i + 1) + " [GS]",
  };
});
const PAYLOAD = {
  v: 2, generatedAt: "2026-10-16T21:31:53.908Z", sessionDate: "2026-10-16", readAt: READ_AT,
  carded: ["ALFA", "BRVO", "CLDR", "DUNE"], window: { from: "2026-07-18", to: "2026-10-16", days: WIN },
  source: { route: "recent-trades (date ladder)", pages: 8, pageLimit: 200, paginated: true, windowed: true },
  notes: L.POLITICAL_NOTES,
  buyers: { status: "ok", rows: [], seen: 0, cap: 25, shed: 0 },
  assets: { status: "ok", rows: RAW, seen: RAW.length, cap: 25, shed: 0 },
  clusters: { status: "ok", rows: RAW.filter((r) => r.filers >= MINF), seen: 0, cap: 25, shed: 0, minFilers: MINF, namesSeen: 279 },
  recent: { status: "ok", rows: RECENT, seen: 24, cap: 24, shed: 0 },
  filings: 1322, unusable: 0, latestFiled: ASOF, freshFilings: 8,
  holders: { status: "unavailable", reason: "not requested this run" },
};
const day = (n) => new Date(Date.parse(ASOF + "T00:00:00Z") - n * DAY).toISOString().slice(0, 10);
const CARDS = {
  ALFA: {
    v: 1, ticker: "ALFA", sessionDate: "2026-10-16", conviction: 64, regime: { label: "long", flowLabel: "short" },
    x: { vol: { iv30Pct: 0.4234, iv30: 0.318 } },
    panels: {
      premiumTrack: { status: "ok", rows: [{ d: day(3), p: -4400079 }, { d: day(2), p: 12500000 }, { d: day(1), p: -59700000 }, { d: day(0), p: null }] },
      scoreOverlay: { status: "ok", rows: [{ d: day(60), close: 180 }, { d: day(40), close: 200 }, { d: day(20), close: 210 }, { d: day(1), close: 220 }] },
      surface: { spot: 231 },
      congress: {
        status: "ok", asOf: ASOF,
        trades: [
          { member: "Dana Whitfield", chamber: "house", side: "buy", txnDate: day(50), filedDate: day(20), amountLow: 15001, amountHigh: 50000 },
          { member: "Dana Whitfield", chamber: "house", side: "buy", txnDate: day(30), filedDate: day(10), amountLow: 50001, amountHigh: 100000 },
          { member: "Omar Haddad", chamber: "senate", side: "sell", txnDate: day(25), filedDate: day(8), amountLow: 1001, amountHigh: 15000 },
          { member: "Lee Tran", chamber: "executive", side: "buy", txnDate: day(15), filedDate: day(2), amountLow: 250001, amountHigh: 500000 },
        ],
      },
    },
  },
  BRVO: { v: 1, ticker: "BRVO", sessionDate: "2026-10-15", panels: { premiumTrack: { status: "quiet", rows: [] }, scoreOverlay: { status: "ok", rows: [] }, surface: {} } },
  CLDR: { v: 1, ticker: "CLDR", sessionDate: "2026-10-16", conviction: 51, regime: { label: "short", flowLabel: "long" }, x: { vol: { iv30Pct: 0.9, iv30: 0.5 } }, panels: { premiumTrack: { status: "ok", rows: [{ d: day(1), p: 0 }] }, scoreOverlay: { status: "ok", rows: [] }, surface: { spot: 10 } } },
};

const ESTL = { accF: "Firm accumulating", accM: "Leans accumulating", mix: "Mixed", redM: "Leans reducing" };
const usdT = (v, signed = false) => {
  const a = Math.abs(v);
  const t = [[1e9, 2, "B"], [1e6, 1, "M"], [1e3, 0, "K"]].find((u) => a >= u[0]);
  return (v < 0 ? MINUS : signed && v > 0 ? "+" : "") + "$" + (t ? (a / t[0]).toFixed(t[1]) + t[2] : a.toFixed(0));
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayT = (s) => MON[+s.slice(5, 7) - 1] + " " + +s.slice(8, 10);
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const wdT = (s) => WD[new Date(s + "T00:00:00Z").getUTCDay()] + " " + dayT(s);
const fundsOf = (rows) => rows.filter((r) => L.FUND_TICKERS.includes(r.t));

const expectOf = (r) => {
  const net = r.bought - r.sold, g = r.bought + r.sold;
  const lo = r.boughtLo - 2 * r.sold, hi = r.boughtHi - r.sold / 8;
  const share = g > 0 ? net / g : 0, open = r.openBands > 0;
  const st = !open && lo > 0 ? "accF" : share >= 0.2 ? "accM" : share <= -0.2 ? "redM" : "mix";
  return { r, t: r.t, net, g, lo, hi, share, st, lag: r.medianLagDays, filers: r.filers, fund: L.FUND_TICKERS.includes(r.t) };
};
const EXP = RAW.map(expectOf);
const poolOf = (funds) => EXP.filter((x) => funds || !x.fund);
const TABS = {
  acc: (x) => x.net > 0, red: (x) => x.net < 0, cvg: (x) => x.filers >= MINF,
};
const ORDER = {
  acc: (a, b) => b.net - a.net, red: (a, b) => a.net - b.net, cvg: (a, b) => b.filers - a.filers || b.r.bought - a.r.bought,
};
const rowsFor = (tab, funds = false) => poolOf(funds).filter(TABS[tab]).sort(ORDER[tab]);

const mount = async (browser, w, h, o = {}) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", ...(o.context || {}) });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date("2026-10-16T22:30:00Z"));
  const errors = [];
  const asked = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const cardHits = {};
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/assets/js/flows-political.js" && o.js) return r.fulfill({ contentType: "text/javascript", body: o.js });
    if (u.pathname === "/assets/css/flows-political.css" && o.css) return r.fulfill({ contentType: "text/css", body: o.css });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: "" });
      return r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/")) asked.push(u.pathname + u.search);
    if (u.pathname === "/api/flows/political") {
      if (o.political === "fail") return r.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(o.payload || PAYLOAD), headers: { "X-Payload-Updated": String(Date.parse(READ_AT)) } });
    }
    if (u.pathname === "/api/flows/card") {
      const t = u.searchParams.get("t");
      cardHits[t] = (cardHits[t] || 0) + 1;
      if (o.cardFail && o.cardFail === t && cardHits[t] === 1) return r.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      const c = CARDS[t];
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(c || { status: "absent" }) });
    }
    if (u.pathname === "/api/flows/names" && o.names) return r.fulfill({ contentType: "application/json", body: JSON.stringify(o.names) });
    if (u.pathname.startsWith("/api/")) return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    if (u.pathname === "/flows/logo") return r.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    if (u.pathname === "/flows/ticker/") return r.fulfill({ contentType: "text/html", body: "<title>ticker</title><p>ticker stub</p>" });
    return r.fulfill({ contentType: "text/html; charset=utf-8", body: o.html || HTML });
  });
  await page.goto("https://example.test/flows/political/");
  await page.waitForFunction(() => document.querySelector(".pl-tile") || (document.getElementById("plNote") && !document.getElementById("plNote").hidden), null, { timeout: 15000 });
  await page.waitForTimeout(150);
  return { ctx, page, errors, asked, cardHits };
};

const fit = (page) => page.evaluate(() => {
  const se = document.scrollingElement;
  const inner = (el) => { const r = el.getBoundingClientRect(); return r.width === 0 || (r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5); };
  const dl = document.querySelector("dialog[open]");
  return { v: se.scrollHeight <= innerHeight, h: se.scrollWidth <= innerWidth, dlg: dl ? inner(dl) : true, sh: se.scrollHeight, ih: innerHeight, sw: se.scrollWidth, iw: innerWidth };
});

const clipped = (page) => page.evaluate(() => {
  const out = [];
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
  for (const panel of document.querySelectorAll(".pl-panel")) {
    if (!vis(panel)) continue;
    const pr = panel.getBoundingClientRect();
    for (const el of panel.querySelectorAll("*")) {
      if (!vis(el) || el.closest("svg") && el.tagName !== "svg") continue;
      if (el.closest(".pl-listbox, .pl-map")) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > pr.bottom + 1 || r.right > pr.right + 1 || r.left < pr.left - 1 || r.top < pr.top - 1) out.push(panel.id + ":" + el.className + ":" + Math.round(r.bottom - pr.bottom));
      if ((el.matches(".kv, .pl-tk, .pl-st, .pl-chip, .pl-trow .bd span") && el.scrollWidth > el.clientWidth + 1)) out.push("text " + el.className + ":" + el.textContent.slice(0, 20));
    }
    for (const box of panel.querySelectorAll(".pl-listbox, .pl-map")) {
      if (!vis(box)) continue;
      const br = box.getBoundingClientRect();
      for (const c of box.children) { const r = c.getBoundingClientRect(); if (r.bottom > br.bottom + 1 || r.right > br.right + 1) out.push("child of " + box.id + " " + c.className + " " + Math.round(r.bottom - br.bottom)); }
    }
  }
  for (const el of document.querySelectorAll(".pl-chip, .pl-stamp")) if (vis(el) && el.scrollWidth > el.clientWidth + 1 && !el.matches(".pl-stamp")) out.push("chip " + el.textContent);
  return out;
});

const tilesOf = (page) => page.evaluate(() => {
  const host = document.getElementById("plMap");
  return { W: host.clientWidth, H: host.clientHeight, tiles: Array.from(document.querySelectorAll(".pl-tile"), (b) => {
    const s = b.style;
    const ring = b.querySelector("svg.ring");
    const cs = ring ? ring.querySelectorAll("circle") : [];
    return {
      t: b.dataset.t, cls: b.className.replace("pl-tile", "").trim(), w: parseFloat(s.width), h: parseFloat(s.height), x: parseFloat(s.left), y: parseFloat(s.top),
      aria: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed"), tab: b.tabIndex, text: b.innerText,
      blind: ring ? parseFloat(ring.dataset.blind) : null, dash: cs[1] ? cs[1].getAttribute("stroke-dasharray") : null,
      iv: parseFloat(s.getPropertyValue("--i")),
    };
  }) };
});

const railText = (page) => page.evaluate(() => {
  const g = (sel) => { const e = document.querySelector("#plRail " + sel); return e ? e.innerText : null; };
  const kv = (sel) => Array.from(document.querySelectorAll("#plRail " + sel + " .kv"), (e) => [e.children[0].textContent, e.children[1].textContent]);
  return {
    big: g(".big"), st: g(".pl-st"), why: g(".why"), dollars: kv(".first"), ctx: kv(".ctx"),
    ctxSub: g(".ctx .sub"), ctxHead: g(".ctx h3"), evSub: g(".ev .sub"), evHead: g(".ev h3"), monos: Array.from(document.querySelectorAll("#plRail .pl-mono"), (e) => e.textContent.replace(/\s+/g, " ").trim()),
    open: document.querySelector("#plRail .pl-open") ? document.querySelector("#plRail .pl-open").getAttribute("href") : null,
    breadth: Array.from(document.querySelectorAll("#plRail .kv"), (e) => [e.children[0].textContent, e.children[1].textContent]).filter(([k]) => k === "Buys, last day" || /^Buys filed/.test(k)),
    stNote: g("#plStNote"), svgLabel: document.getElementById("plSvg") ? document.getElementById("plSvg").getAttribute("aria-label") : null,
  };
});

const strip = (page) => page.evaluate(() => {
  const svg = document.querySelector("#plSvg svg");
  if (!svg) return null;
  const vb = svg.viewBox.baseVal;
  const band = svg.querySelector("rect.band");
  return { W: vb.width, H: vb.height, band: band ? { x: parseFloat(band.getAttribute("x")), w: parseFloat(band.getAttribute("width")) } : null,
    tris: Array.from(svg.querySelectorAll("polygon.tri"), (p) => ({ k: p.classList.contains("buy") ? "buy" : "sell", txn: p.dataset.txn, filed: p.dataset.filed, pts: p.getAttribute("points") })) };
});

const settled = (page) => page.waitForFunction(() => { const e = document.querySelector("#plRail .ctx"); return !e || !e.offsetParent || !/appears here/.test(e.innerText); }, null, { timeout: 5000 }).catch(() => {});
const settleCtx = (page, want) => page.waitForFunction((w) => { const e = document.querySelector("#plRail .ctx"); return e && (w ? e.innerText.includes(w) : !/appears here/.test(e.innerText)); }, want || null, { timeout: 5000 });

async function exercise(browser, js, full) {
  const bad = [];
  const chk = (c, m) => { checks++; if (!c) bad.push(m); };
  const { ctx, page, errors, asked, cardHits } = await mount(browser, 1440, 820, { js });
  chk(errors.length === 0, "no page error: " + errors.join("; "));

  const sweep = await page.evaluate((ts) => ts.map((t) => { const r = document.querySelector('.pl-tile[data-t="' + t + '"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), ["ALFA", "BRVO", "CLDR", "DUNE", "ECHO"]);
  for (const [x, y] of sweep) await page.mouse.move(x, y);
  await page.waitForTimeout(450);
  chk(Object.values(cardHits).reduce((a, b) => a + b, 0) <= 2, "sweeping the pointer across five tiles asks for the card it rests on, not one per tile: " + JSON.stringify(cardHits));
  await page.mouse.move(5, 5);

  const stamp = await page.locator("#plStamp").innerText();
  const readTrt = new Date(Date.parse(READ_AT) + 3 * 36e5);
  const want = "As disclosed through " + wdT(ASOF) + " \u00b7 read " + MON[readTrt.getUTCMonth()] + " " + readTrt.getUTCDate() + " " + String(readTrt.getUTCHours()).padStart(2, "0") + ":" + String(readTrt.getUTCMinutes()).padStart(2, "0") + " TRT \u00b7 " + WIN + "-day window";
  chk(stamp.replace(/\s+/g, " ") === want, "the stamp reads the disclosure date and the read time in TRT: " + stamp);

  const counts = await page.evaluate(() => Array.from(document.querySelectorAll("#plTabs button"), (b) => [b.dataset.id, b.querySelector("em").textContent, b.getAttribute("aria-selected")]));
  for (const [id, n] of counts) chk(n === String(rowsFor(id).length), "tab " + id + " counts the funds-hidden rows: " + n + " vs " + rowsFor(id).length);

  for (const tab of ["acc", "red", "cvg"]) {
    await page.click("#plTab-" + tab);
    await page.waitForTimeout(80);
    const expRows = rowsFor(tab);
    const { W, H, tiles } = await tilesOf(page);
    const top = expRows.slice().sort((a, b) => b.g - a.g).slice(0, 18);
    chk(JSON.stringify(tiles.map((t) => t.t).sort()) === JSON.stringify(top.map((t) => t.t).sort()), tab + ": the tiles are the largest disclosed names, funds hidden");
    const sum = top.reduce((s, x) => s + Math.sqrt(x.g), 0);
    for (const t of tiles) {
      const e = EXP.find((x) => x.t === t.t);
      const area = (t.w + 3) * (t.h + 3);
      const wantA = (Math.sqrt(e.g) / sum) * W * H;
      chk(Math.abs(area - wantA) <= wantA * 1e-4 + 0.5, tab + " " + t.t + ": tile area is its share of the square roots of disclosed dollars (" + area.toFixed(1) + " vs " + wantA.toFixed(1) + ")");
      chk(t.cls.split(" ")[0] === e.st, tab + " " + t.t + ": the state class is " + e.st + " not " + t.cls);
      chk(t.aria === t.t + ", " + ESTL[e.st] + ", net " + usdT(e.net, true) + " estimated, " + e.filers + (e.filers === 1 ? " distinct filer" : " distinct filers"), tab + " " + t.t + ": the aria label carries the state, the signed net and the breadth: " + t.aria);
      chk(Math.abs(t.iv - Math.min(1, Math.abs(e.share))) < 0.006, tab + " " + t.t + ": intensity is the midpoint share");
      if (e.lag === null) chk(t.blind === null, t.t + ": no ring without a lag");
      else if (t.blind !== null) {
        const f = Math.min(1, e.lag / WIN);
        chk(Math.abs(t.blind - f) < 6e-5, t.t + ": ring is the median lag over the window, clamped at one (" + t.blind + " vs " + f + ")");
        const c = 2 * Math.PI * 8;
        chk(t.dash === (c * f).toFixed(1) + " " + c.toFixed(1), t.t + ": the ring dash is the circumference times that share: " + t.dash);
      }
      if (e.share <= -0.2 || tab === "red") chk(!/bounds agree|Firm reducing/.test(t.aria), t.t + ": a sale is never firm");
    }
    chk(tiles.filter((t) => t.tab === 0).length === 1 && tiles.filter((t) => t.pressed === "true").length === 1, tab + ": one tab stop, one selected tile");
    chk(!tiles.some((t) => t.cls.includes("redF")), tab + ": no tile is firm reducing");
    const legend = await page.evaluate(() => Array.from(document.querySelectorAll("#plLegend span"), (e) => e.textContent.replace(/\s+/g, " ").trim()));
    const wantLegend = ["accF", "accM", "mix", "redM"].map((k) => { const n = expRows.filter((x) => x.st === k).length; return ESTL[k] + (n ? " " + n : ""); });
    chk(JSON.stringify(legend.slice(0, 4)) === JSON.stringify(wantLegend), tab + ": the legend counts the tab's names in each state and prints no count for an empty state: " + JSON.stringify(legend));
    if (tab === "acc") {
      chk(wantLegend.reduce((n, t) => n + (/ (\d+)$/.test(t) ? +/ (\d+)$/.exec(t)[1] : 0), 0) === expRows.length && expRows.some((x) => x.st === "accF") && expRows.some((x) => x.st !== "accF"), "the legend counts add up to the tab's count and the tab holds firm names beside others");
      chk(((await page.locator("#plFnote").getAttribute("title")) || "").includes("Net purchases by band midpoint, firm or leaning."), "the Accumulating tab's note says it counts firm and leaning names");
    }
  }
  const reducingStates = EXP.filter((x) => x.net < 0 && !x.fund).map((x) => x.st);
  chk(reducingStates.includes("redM") && !reducingStates.includes("accF"), "the fixture holds a name whose high bound is below zero and the page still calls it a lean");
  await page.click("#plTab-acc");

  await page.click('.pl-tile[data-t="LIMA"]');
  await settleCtx(page).catch(() => {});
  let rt = await railText(page);
  const lima = EXP.find((x) => x.t === "LIMA");
  chk(rt.big === "LIMA" && rt.st.replace(/\s+/g, " ").includes("Mixed"), "the rail names the selection and its state");
  chk(JSON.stringify(rt.dollars) === JSON.stringify([["Buys", usdT(lima.r.bought)], ["Range", usdT(lima.r.boughtLo) + "\u2013" + usdT(lima.r.boughtHi)], ["Sells mid", usdT(lima.r.sold)], ["Net mid", usdT(lima.net, true)], ["Net low bound", usdT(lima.lo, true)]]), "disclosed dollars: buys, range, sells, net and the low bound (low = bought low - 2 x sold): " + JSON.stringify(rt.dollars));
  chk(rt.open === "/flows/ticker/?t=LIMA", "the rail opens the ticker page");

  await page.click('.pl-tile[data-t="ALFA"]');
  await page.waitForFunction(() => /Conviction/.test(document.querySelector("#plRail .ctx").innerText) && !/appears here/.test(document.querySelector("#plRail .ctx").innerText), null, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => /64/.test(document.querySelector("#plRail .ctx").innerText), null, { timeout: 3000 }).catch(() => {});
  rt = await railText(page);
  chk(rt.st.replace(/\s+/g, " ").includes("Firm accumulating") && !/bounds agree/i.test(rt.st), "a firm name's rail chip says Firm accumulating: " + rt.st);
  const c = CARDS.ALFA;
  const nb = c.panels.congress.trades.filter((x) => x.side === "buy").sort((a, b) => (a.txnDate < b.txnDate ? 1 : -1))[0];
  const p0 = c.panels.scoreOverlay.rows.filter((r) => r.d <= nb.txnDate).pop().close;
  const since = c.panels.surface.spot / p0 - 1;
  const sinceT = (since > 0 ? "+" : since < 0 ? MINUS : "") + Math.abs(since * 100).toFixed(1) + "%";
  const ctxWant = [["Conviction", "64 /100"], ["IV percentile", "42 \u00b7 IV 31.8%"], ["Dealer \u03b3 book", "Long"], ["Dealer \u03b3 flow", "Short"], ["Premium C\u2212P", MINUS + "$59.7M"], ["Price since", sinceT]];
  chk(JSON.stringify(rt.ctx) === JSON.stringify(ctxWant), "Flows context reads the card: conviction, IV percentile, both dealer gammas, the last net premium and the price since the newest buy: " + JSON.stringify(rt.ctx) + " vs " + JSON.stringify(ctxWant));
  chk(/card Oct 16/.test(rt.ctxHead), "the card date is printed");
  chk(rt.monos.length === 3 && /From the card's disclosure list: 4 filings, 3 filers\. H House 1 \u00b7 S Senate 1 \u00b7 E Exec 1\. \u25b2 buys, \u25bc sales\./.test(rt.evSub), "evidence names filers by initials and splits House, Senate and Executive apart: " + rt.evSub);
  chk(rt.monos.some((m) => /^LT\s?E/.test(m)) && !rt.monos.some((m) => /^LT\s?H/.test(m)), "an executive filer is marked E, never counted as a chamber");
  chk(rt.breadth.length === 1 && rt.breadth[0][0] === "Buys, last day" && (/^\d+ of \d+$/.test(rt.breadth[0][1]) || rt.breadth[0][1] === DASH), "the one-day count of buys is named for what it counts, not by a date: " + JSON.stringify(rt.breadth));
  const filedAll = c.panels.congress.trades.map((x) => Date.parse(x.filedDate + "T00:00:00Z"));
  const filedAgo = Math.round((Date.parse(ASOF + "T00:00:00Z") - Math.max(...filedAll)) / DAY);
  chk((rt.stNote || "").includes("traded in the last 90 d") && (rt.stNote || "").includes("newest filing " + filedAgo + " d before " + dayT(ASOF) + ".") && !/the cut|newest filed/.test(rt.stNote || ""), "the note names its window, the newest filing and the date it counts back from: " + rt.stNote);
  const grp = await page.evaluate(() => { const g = document.querySelector('#plRail .pl-seg.sm[role="group"]'); return g ? { label: g.getAttribute("aria-label"), texts: Array.from(g.querySelectorAll("button"), (b) => b.textContent.trim()) } : null; });
  chk(grp && grp.label === "Traded in the last" && JSON.stringify(grp.texts) === JSON.stringify(["30 d", "90 d"]), "the 30 d and 90 d toggle is named for what it windows: " + JSON.stringify(grp));
  await page.click('#plRail [data-w="30"]');
  const n30 = c.panels.congress.trades.filter((x) => Date.parse(x.txnDate + "T00:00:00Z") >= Date.parse(ASOF + "T00:00:00Z") - 30 * DAY).length;
  const note30 = await page.locator("#plStNote").innerText();
  chk(note30.includes(n30 ? n30 + " of " + c.panels.congress.trades.length + " traded in the last 30 d" : c.panels.congress.trades.length + " traded more than 30 d ago"), "the 30 d window is named in the note: " + note30);
  await page.click('#plRail [data-w="90"]');
  const st = await strip(page);
  chk(st && st.tris.length === 4, "the strip draws every filing in the window");
  if (st) {
    const asMs = Date.parse(ASOF + "T00:00:00Z"), start = asMs - 90 * DAY, end = asMs + DAY * 0.5, Lm = 4, Rm = 6;
    const xs = (d) => Lm + ((d - start) / (end - start)) * (st.W - Lm - Rm);
    const alfa = EXP.find((x) => x.t === "ALFA");
    const bx = Math.max(Lm, xs(asMs - alfa.lag * DAY));
    chk(st.band && Math.abs(st.band.x - bx) < 0.01 && Math.abs(st.band.x + st.band.w - (st.W - Rm)) < 0.01, "the blind window starts median-lag days before the cut and runs to the edge: " + JSON.stringify(st.band) + " vs " + bx);
    const buys = st.tris.filter((t) => t.k === "buy").length;
    chk(buys === 3 && st.tris.length - buys === 1, "buys point up and sales down by the filing's own side");
  }

  await page.click('.pl-tile[data-t="BRVO"]');
  await page.waitForFunction(() => /Not on the card/.test(document.querySelector("#plRail .ctx").innerText), null, { timeout: 5000 }).catch(() => {});
  rt = await railText(page);
  chk(rt.ctx.every(([k, v]) => v === DASH || v.startsWith(DASH + " ")), "a card with no volatility, regime or premium shows a dash for each, never a zero: " + JSON.stringify(rt.ctx));
  chk(/Not on the card: conviction, IV percentile, dealer gamma, net premium\./.test(rt.ctxSub || ""), "and names what the card lacked: " + rt.ctxSub);

  await page.click('.pl-tile[data-t="DUNE"]');
  await page.waitForFunction(() => /No Flows card/.test(document.querySelector("#plRail .ctx").innerText), null, { timeout: 5000 }).catch(() => {});
  rt = await railText(page);
  chk(rt.ctx.every(([, v]) => v === DASH) && /No Flows card/.test(rt.ctxSub), "no card at all: every value is a dash with its reason: " + rt.ctxSub);
  const named = [...new Set(RECENT.filter((r) => r.t && r.t !== "ALFA").map((r) => r.t))];
  const noCard = await page.evaluate((ts) => ts.find((t) => document.querySelector('.pl-tile[data-t="' + t + '"]')), named);
  chk(!!noCard, "a name that the newest filings name has a tile");
  if (noCard) {
    await page.click('.pl-tile[data-t="' + noCard + '"]');
    await page.waitForFunction(() => /No Flows card|Not on the card/.test(document.querySelector("#plRail .ctx").innerText), null, { timeout: 5000 }).catch(() => {});
    rt = await railText(page);
    chk(/newest filings name it\./.test(rt.evSub || "") && /\u25b2 buys, \u25bc sales\.$/.test((rt.evSub || "").trim()), "the key for the chips ends the evidence line when the card has no disclosure list: " + rt.evSub);
  }
  await page.click("#plInfoBtn");
  await page.waitForTimeout(80);
  const infoText = (await page.locator("#plInfoB").innerText()).replace(/\s+/g, " ");
  chk(infoText.includes("Firm accumulating.") && infoText.includes("also counts names that only lean") && !infoText.includes("Bounds agree"), "the info dialog names the firm state once and says the tab also counts leaning names");
  chk(infoText.includes("Side not stated.") && infoText.includes("add nothing to the dollars"), "the info dialog says a filing with no stated side adds nothing to the dollars");
  await page.keyboard.press("Escape");
  chk(/names not in feed|rows/.test(rt.evHead), "evidence says whether names are in the feed");

  chk(asked.filter((a) => a === "/api/flows/political").length === 1, "the political row is read once");
  chk(asked.every((a) => a === "/api/flows/political" || /^\/api\/flows\/card\?t=[A-Z]+$/.test(a)), "no request beyond the political row and one card per name: " + asked.join(","));
  chk(Object.values(cardHits).every((n) => n === 1), "a card is asked once per name and then remembered: " + JSON.stringify(cardHits));

  if (!full) { await ctx.close(); return bad; }

  await page.click("#plTab-cvg");
  await page.focus('.pl-tile[tabindex="0"]');
  const sel0 = await page.evaluate(() => document.activeElement.dataset.t);
  const centre = (t) => page.evaluate((x) => { const b = document.querySelector('.pl-tile[data-t="' + x + '"]'); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, t);
  let prev = await centre(sel0);
  const moved = [];
  for (const [key, axis, sign] of [["ArrowRight", 0, 1], ["ArrowDown", 1, 1], ["ArrowLeft", 0, -1], ["ArrowUp", 1, -1]]) {
    await page.keyboard.press(key);
    const t = await page.evaluate(() => document.activeElement.dataset.t);
    const pr = await page.evaluate(() => document.querySelector('.pl-tile[aria-pressed="true"]').dataset.t);
    const now = await centre(t);
    if (t !== sel0 || moved.length) moved.push(t);
    chk(pr === t, key + ": the focused tile is the selected one");
    chk(t === sel0 || (now[axis] - prev[axis]) * sign > 0, key + ": focus moves that way by geometry (" + sel0 + "->" + t + ")");
    prev = now;
  }
  chk(new Set(moved).size >= 2, "arrow keys visit different tiles");
  const hit = await page.evaluate(() => document.activeElement.dataset.t);
  await Promise.all([page.waitForURL((u) => u.pathname === "/flows/ticker/"), page.keyboard.press("Enter")]).catch(() => bad.push("Enter did not open the ticker page"));
  chk(page.url().endsWith("/flows/ticker/?t=" + hit), "Enter opens the ticker page for the focused tile: " + page.url());
  await ctx.close();
  return bad;
}

const ORACLE_HTML = PAGES.oracleShell(HTML, "on", "political");
const WHISKERS = "Whiskers give the low to high bound.";

const layoutOf = (page) => page.evaluate(() => {
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
  const orb = document.querySelector(".orc-orb");
  const o = orb && vis(orb) ? orb.getBoundingClientRect() : null;
  const under = [];
  if (o) {
    for (const el of document.querySelectorAll(".pl *")) {
      if (el.children.length || !vis(el) || !el.textContent.trim()) continue;
      const r = el.getBoundingClientRect();
      if (r.right > o.left && r.left < o.right && r.bottom > o.top && r.top < o.bottom) under.push(el.className + ":" + el.textContent.trim().slice(0, 24));
    }
  }
  const wide = [];
  for (const el of document.querySelectorAll(".pl-title, .pl-stamp, .pl-chips, .pl-chip, .pl-ph, .pl-seg, .pl-foot, .pl-acts, .pl-rhead, .pl-rc h3, .pl-seg5")) {
    if (vis(el) && el.scrollWidth > el.clientWidth + 1) wide.push(el.className + ":" + el.textContent.trim().slice(0, 24));
  }
  for (const b of document.querySelectorAll(".pl-seg button, .pl-seg5 button")) {
    if (!vis(b)) continue;
    const r = b.getBoundingClientRect(), p = b.parentElement.getBoundingClientRect();
    if (r.left < p.left - 1 || r.right > p.right + 1) wide.push("tab cut:" + b.textContent.trim());
  }
  const fn = document.getElementById("plFnote");
  const pl = document.getElementById("pl");
  return {
    orb: !!o, under, wide, plW: pl.getBoundingClientRect().width,
    switch: vis(document.getElementById("plSeg5")),
    dock: document.body.classList.contains("has-dock-open"),
    fnote: fn && vis(fn) ? { text: fn.textContent, cut: fn.scrollHeight > fn.clientHeight + 1 } : null,
    tiles: document.querySelectorAll("#plMap .pl-tile").length,
  };
});

async function layoutProblems(browser, o = {}) {
  const bad = [];
  const chk = (c, m) => { checks++; if (!c) bad.push(m); };
  const scenes = [
    { w: 1440, h: 820, dock: false, ctx: {} },
    { w: 1440, h: 820, dock: true, ctx: {} },
    { w: 1180, h: 820, dock: false, ctx: {} },
    { w: 1920, h: 1080, dock: true, ctx: {} },
    { w: 390, h: 844, dock: false, ctx: { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ];
  for (const sc of scenes) {
    const tag = sc.w + "x" + sc.h + (sc.dock ? " with the Ask dock open" : "");
    const { ctx, page, errors } = await mount(browser, sc.w, sc.h, { context: sc.ctx, html: ORACLE_HTML, js: o.js, css: o.css });
    await page.waitForFunction(() => document.querySelector(".orc-orb"), null, { timeout: 10000 }).catch(() => bad.push(tag + ": the orb never mounted"));
    if (sc.dock) {
      await page.click("#askDockTab");
      await page.waitForFunction(() => document.body.classList.contains("has-dock-open"), null, { timeout: 5000 }).catch(() => bad.push(tag + ": the dock did not open"));
      await page.waitForTimeout(300);
    }
    let L0 = await layoutOf(page);
    chk(L0.orb, tag + ": the orb is on the page");
    const compact = L0.plW < 900;
    chk(L0.switch === compact, tag + ": the panel switch shows exactly when the page is under 900 px wide (" + Math.round(L0.plW) + " px, switch " + L0.switch + ")");
    const views = compact ? ["stocks", "feed", "detail"] : ["stocks"];
    for (const v of views) {
      if (compact) { await page.click('#plSeg5 [data-v="' + v + '"]'); await page.waitForTimeout(150); }
      const tabs = v === "stocks" ? ["acc", "red", "cvg"] : [null];
      for (const tab of tabs) {
        for (const view of v === "stocks" ? ["map", "list"] : [null]) {
          if (tab) { await page.click("#plTab-" + tab); await page.click('#plViewSeg [data-view="' + view + '"]'); await page.waitForTimeout(120); }
          const label = tag + " " + v + (tab ? " " + tab + " " + view : "");
          await settled(page);
          const L = await layoutOf(page);
          const f = await fit(page);
          chk(f.v && f.h, label + ": the page does not scroll (" + f.sh + " of " + f.ih + ", " + f.sw + " of " + f.iw + ")");
          const cl = await clipped(page);
          chk(cl.length === 0, label + ": nothing clipped or past its panel: " + cl.slice(0, 3).join(", "));
          chk(L.wide.length === 0, label + ": no title, stamp, tab, caption or rail heading is cut: " + L.wide.slice(0, 3).join(", "));
          chk(L.under.length === 0, label + ": nothing the reader needs sits under the orb: " + L.under.join(", "));
          if (L.fnote) {
            chk(!L.fnote.cut, label + ": the caption is shown whole, not cut with an ellipsis: " + L.fnote.text);
            chk(view === "list" ? L.fnote.text.endsWith(WHISKERS) : !/whisker/i.test(L.fnote.text), label + ": the caption names whiskers only where the list draws them: " + L.fnote.text);
          }
          if (view === "map") chk(L.tiles === Math.min(compact ? 12 : 18, rowsFor(tab).length), label + ": " + (compact ? "the compact layout draws at most 12 tiles" : "the wide layout draws at most 18 tiles") + " (" + L.tiles + ")");
        }
      }
    }
    chk(errors.length === 0, tag + ": no page error: " + errors.join("; "));
    await ctx.close();
  }
  return bad;
}

const LAYOUT_MUTANTS = [
  ["the compact layout keyed to the viewport again", "css", "@container pl (max-width: 899.98px) {\n  .pl-title {", "@media (max-width: 899px) {\n  .pl-title {"],
  ["the context reasons printed in the narrow desktop column", "css", ".pl-rc.ctx .kv small.why { display: none; }", ""],
  ["the caption clamped to one short line", "css", "-webkit-line-clamp: 3;", "-webkit-line-clamp: 1; max-width: 6em;"],
  ["the tile cap keyed to the viewport again", "js", "const mobile = () => { const pl = document.getElementById(\"pl\"); return pl ? pl.getBoundingClientRect().width < 900 : matchMedia(\"(max-width:899px)\").matches; };", "const mobile = () => matchMedia(\"(max-width:899px)\").matches;"],
  ["whiskers named under the map", "js", "\" · ranges, not amounts\" : \"Ranges", "\" · ranges, not amounts. Whiskers give the low to high bound.\" : \"Ranges"],
];

const browser = await launch();

{
  const sandbox = { globalThis: null };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(JS, sandbox);
  const T = sandbox.__PoliticalTest;
  ok(T && typeof T.netBounds === "function", "the page exposes its pure functions only where there is no document");
  eq([...T.FUNDS].sort(), [...L.FUND_TICKERS].sort(), "the page's fund list equals the leaf's");
  const rows = [...RAW, { ...RAW[0], boughtLo: null }, { ...RAW[0], sold: undefined }, { ...RAW[1], openBands: 2 }, { t: "Z", bought: 0, boughtLo: 0, boughtHi: 0, sold: 0, openBands: 0 }, { ...RAW[2], bought: 1e9, boughtLo: 9e8, boughtHi: 11e8, sold: 1e8 }];
  for (const r of rows) {
    const a = T.netBounds(r), b = L.netBounds(r);
    eq(a && { mid: a.mid, lo: a.lo, hi: a.hi }, b, "netBounds equals the leaf for " + r.t);
    eq(T.stateOf(r), L.stateOf(r), "stateOf equals the leaf for " + r.t);
    eq(T.weight(r, "usd"), L.treemapWeight(r, "usd"), "weight usd");
    eq(T.weight(r, "fil"), L.treemapWeight(r, "fil"), "weight filers");
  }
  for (const lag of [null, 0, 12, 90, 200, -3]) eq(T.blind(lag, 90), L.blindShare(lag, 90), "blind share for " + lag);
  eq(T.blind(10, null), null, "no window, no share");
  eq(T.stateOf({ bought: 1e6, boughtLo: 5e5, boughtHi: 15e5, sold: 0, openBands: 0 }), "accF", "a clean buy is firm");
  eq(T.stateOf({ bought: 1e6, boughtLo: 5e5, boughtHi: 15e5, sold: 0, openBands: 1 }), "accM", "an open band is never firm");
  eq(T.stateOf({ bought: 10, boughtLo: 5, boughtHi: 15, sold: 1e7, openBands: 0 }), "redM", "no sale is ever firm");
  const tm = T.squarify([{ v: 4 }, { v: 3 }, { v: 2 }, { v: 1 }], 0, 0, 100, 50);
  ok(Math.abs(tm.reduce((s, z) => s + z.w * z.h, 0) - 5000) < 1e-6, "the squarified tiles fill the box exactly");
  for (const z of tm) ok(Math.abs(z.w * z.h - (z.i.v / 10) * 5000) < 1e-6, "each tile's area is its share of the weights");
}

{
  ok(!COLOUR_LITERAL.test(CSS) && !COLOUR_FN.test(JS.replace(/&#39;/g, "")), "neither the sheet nor the script holds a colour literal: tokens only");
  ok(COLOUR_LITERAL.test(CSS + "\n.x { color: #fff; }") && COLOUR_LITERAL.test(CSS + "\n.x { background: rgba(0, 0, 0, 0.5); }"), "and the scan catches a planted literal");
  ok(!/(^|[^-\w])transition\b/.test(CSS.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/, "")), "every transition sits inside no-preference");
  ok(!forbidden(HTML.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<aside class="ak-dock"[\s\S]*?<\/aside>/, "").replace(/<aside class="fx-side"[\s\S]*?<\/aside>/, "")), "no forbidden word in the page's own text");
  ok(forbidden("an unusual screen") && forbidden("a NOW badge") && forbidden("at the ask") && !forbidden("now that it is open"), "and the lint catches planted words and lets the ordinary word through");
  ok(/\/assets\/js\/flows-political\.js\?v=\d+/.test(HTML) && /\/assets\/css\/flows-political\.css\?v=\d+/.test(HTML), "script and sheet are versioned");
  ok(/data-fx-hero/.test(HTML) && (HTML.match(/<h1[ >]/g) || []).length === 1, "one h1");
  ok(/Ranges, not amounts/.test(HTML) && /No party in feed/.test(HTML) && /Not advice/.test(HTML), "the three chips are in the served HTML");
  eq((HTML.match(/party in feed|party not in feed/gi) || []).length, 1, "the party chip is one string at every width, not a long and a short wording");
  ok(!/\bglobalThis\.|(?<![\w.])window\.[A-Za-z]+\s*=(?!=)/.test(JS.replace(/globalThis\.__PoliticalTest/, "")), "no new global");
  ok(!/\bredF\b/.test(JS + CSS) && !/Firm reducing|Reducing \\u00b7 bounds agree/.test(JS), "the code has no firm-reducing state at all");
}

const VIEWPORTS = [[1440, 820, {}], [1024, 768, {}], [390, 844, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
for (const [w, h, extra] of VIEWPORTS) {
  const { ctx, page, errors, asked } = await mount(browser, w, h, { context: extra });
  const phone = w < 900;
  eq(await page.evaluate(() => matchMedia("(pointer:coarse)").matches), phone, w + ": the phone context is a coarse pointer and the others are not");
  const states = [];
  const check = async (label) => {
    await settled(page);
    const f = await fit(page);
    ok(f.v && f.h, w + "x" + h + " " + label + ": the page does not scroll (" + f.sh + " of " + f.ih + ", " + f.sw + " of " + f.iw + ")");
    ok(f.dlg, w + "x" + h + " " + label + ": an open dialog sits inside the viewport");
    const cl = await clipped(page);
    eq(cl, [], w + "x" + h + " " + label + ": nothing clipped or past its panel");
    states.push(label);
  };
  const views = phone ? ["stocks", "feed", "detail"] : ["stocks"];
  for (const v of views) {
    if (phone) { await page.click('#plSeg5 [data-v="' + v + '"]'); await page.waitForTimeout(120); }
    if (v === "stocks") {
      for (const tab of ["acc", "red", "cvg"]) {
        for (const view of ["map", "list"]) {
          await page.click("#plTab-" + tab);
          await page.click('#plViewSeg [data-view="' + view + '"]');
          await page.waitForTimeout(100);
          await check(v + " " + tab + " " + view);
        }
      }
      await page.click('#plViewSeg [data-view="map"]');
      await page.click("#plTab-acc");
      await page.click('#plSizeSeg [data-size="fil"]');
      await page.waitForTimeout(80);
      await check("filers sizing");
      const { W, H, tiles } = await tilesOf(page);
      const rowsAll = rowsFor("acc");
      const cap = phone ? 12 : 18;
      const wf = (x) => x.filers + Math.sqrt(x.g) / 4e3;
      const top = rowsAll.slice().sort((a, b) => b.filers - a.filers || b.g - a.g).slice(0, cap);
      const sum = top.reduce((s, x) => s + wf(x), 0);
      for (const t of tiles) { const e = EXP.find((x) => x.t === t.t); const a = (t.w + 3) * (t.h + 3); ok(Math.abs(a - (wf(e) / sum) * W * H) <= 1e-3 * a + 1e-3, w + " filers sizing: " + t.t + " area follows its filers"); }
      await page.click('#plSizeSeg [data-size="usd"]');
      if (phone) {
        const small = (await tilesOf(page)).tiles.filter((t) => Math.min(t.w, t.h) < 44).map((t) => t.t);
        eq(small, [], "phone tiles are at least 44 px on each side");
      }
      await page.click('#plFundBtn');
      await page.waitForTimeout(80);
      const withFunds = await page.evaluate(() => Array.from(document.querySelectorAll("#plTabs em"), (e) => e.textContent));
      eq(withFunds, ["acc", "red", "cvg"].map((t) => String(rowsFor(t, true).length)), w + ": including funds changes the counts");
      await page.click('#plFundBtn');
      const fundText = await page.locator("#plFundBtn").innerText();
      eq(fundText, fundsOf(RAW).length + " funds hidden \u00b7 Include", "the fund toggle says how many are hidden");
      await page.click("#plAllBtn");
      await page.waitForTimeout(80);
      eq(await page.locator("#plAllG button").count(), rowsFor("acc").length, w + ": Show all lists every name in the tab");
      eq(await page.locator("#plAllT").innerText(), "Accumulating: all " + rowsFor("acc").length + " stocks", "the dialog title");
      await check("show all dialog");
      if (!phone) {
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowDown");
        const f = await page.evaluate(() => document.activeElement.closest("#plAllG") !== null);
        ok(f, "arrows move inside the dialog grid");
      }
      await page.keyboard.press("Escape");
      await page.click("#plInfoBtn");
      await page.waitForTimeout(80);
      const info = await page.locator("#plInfoB").innerText();
      for (const n of [L.POLITICAL_NOTES.unit, L.POLITICAL_NOTES.lag, L.POLITICAL_NOTES.refusals]) ok(info.replace(/\s+/g, " ").includes(n), "the info dialog carries the payload's own honesty note");
      ok(/no name is ever called a firm reduction/.test(info) && /no party field/.test(info), "and says sales are midpoints only and party is not in the feed");
      await check("info dialog");
      await page.keyboard.press("Escape");
    }
    if ((phone && v === "feed") || (!phone && v === "stocks")) {
      const named = RECENT.filter((r) => r.t);
      const shown = await page.locator("#plFeedList .pl-trow").count();
      const rh = phone ? 44 : 36;
      const fits = await page.evaluate((x) => Math.max(4, Math.floor(document.getElementById("plFeedList").clientHeight / x)), rh);
      eq(shown, Math.min(named.length, fits), "the feed shows only filings that name a stock, as many as fit");
      const collide = await page.evaluate(() => Array.from(document.querySelectorAll("#plFeedList .pl-trow"), (row) => {
        const box = (sel) => { const e = row.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
        const a = box(".pl-tk"), b = box(".bd"), c = box(".lg2");
        const bad = [];
        if (a && b && a.right > b.left + 0.5) bad.push("ticker over range");
        if (b && c && b.right > c.left + 0.5) bad.push("range over lag");
        if (c && c.height > parseFloat(getComputedStyle(row.querySelector(".lg2")).fontSize) * 2.4) bad.push("lag wraps");
        return bad.length ? row.dataset.t + ": " + bad.join(", ") : null;
      }).filter(Boolean));
      eq(collide, [], "no row of the newest filings has its ticker, range and lag on top of one another or a lag on two lines");
      eq(await page.locator("#plFeedNote").innerText(), "24 latest \u00b7 " + named.length + " name a stock", "its note counts both");
      await page.click("#plFeedAll");
      await page.waitForTimeout(80);
      eq(await page.locator("#plFeedL li").count(), 24, "the feed dialog lists every filing");
      const unnamed = await page.evaluate(() => Array.from(document.querySelectorAll("#plFeedL li b"), (e) => e.textContent).filter((t) => /Treasury/.test(t)).length);
      eq(unnamed, 24 - named.length, "an unnamed filing shows its asset text");
      await check("feed dialog");
      await page.keyboard.press("Escape");
    }
    await check(v);
  }
  if (phone) {
    const bad = await page.evaluate(() => Array.from(document.querySelectorAll(".pl-seg5 button, .pl-panel button, .pl-open, .pl-ibtn"), (b) => { const r = b.getBoundingClientRect(); return r.width && r.height && Math.min(r.width, r.height) < 43.5 && !b.closest("[hidden]") && getComputedStyle(b).display !== "none" && !b.matches(".pl-tile") ? b.className + ":" + b.textContent.slice(0, 12) + ":" + Math.round(r.height) : null; }).filter(Boolean));
    eq(bad, [], "coarse pointer: every control in view is 44 px");
  }
  eq(errors, [], w + ": no page error");
  eq(asked.filter((a) => !/^\/api\/flows\/(political|card\?t=[A-Z]+)$/.test(a)), [], w + ": no request beyond the political row and cards");
  await ctx.close();
}

{
  const { ctx, page, errors } = await mount(browser, 1440, 820);
  eq(await page.evaluate(() => document.getAnimations().length), 0, "reduced motion: nothing animates");
  await page.click("#plTab-red");
  const reducing = await page.evaluate(() => Array.from(document.querySelectorAll("#plTabs button"), (b) => b.getAttribute("aria-selected")));
  eq(reducing, ["false", "true", "false"], "the Reducing tab is selected");
  await page.focus("#plTab-red");
  await page.keyboard.press("ArrowRight");
  eq(await page.evaluate(() => document.activeElement.dataset.id), "cvg", "ArrowRight moves to Convergence and focuses it");
  await page.keyboard.press("Home");
  eq(await page.evaluate(() => document.activeElement.dataset.id), "acc", "Home returns to Accumulating");
  await page.keyboard.press("End");
  eq(await page.evaluate(() => document.activeElement.dataset.id), "cvg", "End goes to Convergence");
  await page.click("#plTab-acc");
  await page.click('#plViewSeg [data-view="list"]');
  await page.waitForTimeout(100);
  const names = await page.evaluate(() => Array.from(document.querySelectorAll("#plList .pl-row"), (r) => r.dataset.t));
  const nrows = names.length;
  eq(names, rowsFor("acc").slice(0, nrows).map((x) => x.t), "the list is ranked by net, largest first");
  const nums = await page.evaluate(() => Array.from(document.querySelectorAll("#plList .pl-row"), (r) => r.querySelector(".pl-num").innerText.replace(/\s+/g, " ")));
  ok(nums.slice(0, 3).every((t, i) => t.includes(usdT(rowsFor("acc")[i].net, true)) && t.includes(usdT(rowsFor("acc")[i].lo) + " to " + usdT(rowsFor("acc")[i].hi))), "each row prints the signed net and its low to high range: " + nums[0]);
  await page.click('.pl-bh [data-sort="filers"]');
  const byF = await page.evaluate(() => Array.from(document.querySelectorAll("#plList .pl-row"), (r) => r.dataset.t));
  eq(byF.slice(0, nrows - 1), rowsFor("acc").sort(ORDER.cvg).slice(0, nrows - 1).map((x) => x.t), "sorting by filers");
  await page.click('.pl-bh [data-sort="lag"]');
  const byL = await page.evaluate(() => Array.from(document.querySelectorAll("#plList .pl-row"), (r) => r.dataset.t));
  eq(byL.slice(0, nrows - 1), rowsFor("acc").sort((a, b) => (b.lag || 0) - (a.lag || 0) || b.g - a.g).slice(0, nrows - 1).map((x) => x.t), "sorting by still blind");
  await page.click('.pl-bh [data-sort="net"]');
  await page.focus('#plList .pl-row[tabindex="0"]');
  await page.keyboard.press("ArrowDown");
  const sel1 = await page.evaluate(() => document.querySelector('#plList .pl-row[aria-selected="true"]').dataset.t);
  eq(sel1, names[1], "ArrowDown in the list selects the next row");
  await page.keyboard.press("End");
  eq(await page.evaluate(() => document.activeElement.dataset.t), names[nrows - 1], "End goes to the last row");
  await page.keyboard.press("Home");
  eq(await page.evaluate(() => document.activeElement.dataset.t), names[0], "Home to the first");
  await page.click('#plViewSeg [data-view="map"]');
  const visible = await page.evaluate(() => document.querySelector("main").innerText + " " + Array.from(document.querySelectorAll("dialog")).map((d) => d.textContent).join(" "));
  ok(!forbidden(visible), "no forbidden word anywhere on the page");
  const hyphenMinus = await page.evaluate(() => /(^|[\s(])-\$?\d/.test(document.getElementById("pl").innerText));
  ok(!hyphenMinus, "no hyphen stands in for a minus sign");
  eq(errors, [], "no page error");
  await ctx.close();
}

{
  const { ctx, page } = await mount(browser, 1440, 820, { cardFail: "CLDR" });
  await page.click('.pl-tile[data-t="CLDR"]');
  await page.waitForFunction(() => /could not be read/.test(document.querySelector("#plRail .ctx").innerText), null, { timeout: 5000 });
  const failed = await railText(page);
  ok(failed.ctx.every(([, v]) => v === DASH) && /The Flows card for CLDR could not be read \(HTTP 500\)\. The filings are unaffected\./.test(failed.ctxSub), "a failed card read is a stated failure with every value a dash: " + failed.ctxSub);
  eq(await page.locator("#plRail .pl-rc.first .kv").count(), 5, "and the filings half of the rail is untouched");
  await page.click('#plRail [data-retry="CLDR"]');
  await page.waitForFunction(() => /51 \/100/.test(document.querySelector("#plRail .ctx").innerText), null, { timeout: 5000 });
  const again = await railText(page);
  eq(again.ctx[0], ["Conviction", "51 /100"], "Retry reads the card again");
  eq(again.ctx[4], ["Premium C\u2212P", "$0"], "and a premium of exactly zero is printed as zero, not as a dash");
  await ctx.close();
}

{
  const unreadable = await mount(browser, 1440, 820, { political: "fail" });
  const t = await unreadable.page.locator("#plNote").innerText();
  ok(/could not be loaded: HTTP 500/.test(t), "an unreadable payload is a stated failure: " + t);
  eq(await unreadable.page.evaluate(() => document.getElementById("plNote").dataset.empty), "unavailable", "marked unavailable");
  ok(!/Loading/.test(await unreadable.page.locator("main").innerText()), "and nothing still says loading");
  ok((await fit(unreadable.page)).v, "and the page still fits");
  await unreadable.ctx.close();
  const pending = await mount(browser, 1440, 820, { payload: { v: 2, status: "pending" } });
  ok(/No disclosure window has been read yet/.test(await pending.page.locator("#plNote").innerText()), "a pending payload says so");
  await pending.ctx.close();
  const quiet = await mount(browser, 1440, 820, { payload: { ...PAYLOAD, assets: { status: "quiet", rows: [] }, clusters: { status: "quiet", rows: [] } } });
  ok(/held no purchase/.test(await quiet.page.locator("#plNote").innerText()), "an empty window says it held nothing to rank");
  await quiet.ctx.close();
}

{
  const bad = await exercise(browser, undefined, true);
  eq(bad, [], "the page passes the whole exercise: " + bad.slice(0, 3).join(" | "));
}

{
  const bad = await layoutProblems(browser);
  eq(bad, [], "with the orb mounted and the Ask dock open or closed, at 1920, 1440, 1180 and 390 px, the page fits, nothing is cut and nothing sits under the orb: " + bad.slice(0, 3).join(" | "));
  for (const [name, kind, from, to] of LAYOUT_MUTANTS) {
    const src = kind === "css" ? CSS : JS;
    ok(src.split(from).length === 2, "the planted layout build changes the " + kind + " exactly once: " + name);
    const problems = await layoutProblems(browser, kind === "css" ? { css: src.replace(from, to) } : { js: src.replace(from, to) }).catch((e) => ["threw: " + String(e.message).split("\n")[0]]);
    ok(problems.length > 0, "PLANTED WRONG BUILD CAUGHT: " + name + " (" + problems.length + " failures, first: " + problems[0] + ")");
  }
}

const MUTANTS = [
  ["2 x sold replaced by sold", "return { mid: B - S, lo: lo - 2 * S, hi: hi - S / 8 };", "return { mid: B - S, lo: lo - S, hi: hi - S / 8 };"],
  ["sold bound used as the bought bound", "return { mid: B - S, lo: lo - 2 * S, hi: hi - S / 8 };", "return { mid: B - S, lo: lo - 2 * B, hi: hi - S / 8 };"],
  ["the Accumulating tab counts sellers", "{ id: \"acc\", label: \"Accumulating\", f: (x) => x.net > 0,", "{ id: \"acc\", label: \"Accumulating\", f: (x) => x.net < 0,"],
  ["funds counted", "fund: FUNDS.has(String(r.t).toUpperCase()),", "fund: false,"],
  ["low and high bound swapped in the rail", "kv(\"Net low bound\", smoney(x.lo))", "kv(\"Net low bound\", smoney(x.hi))"],
  ["an executive counted as a chamber", "const chOf = (m) => (m === \"senate\" ? \"S\" : m === \"executive\" ? \"E\" : \"H\");", "const chOf = (m) => (m === \"senate\" ? \"S\" : \"H\");"],
  ["tile area linear in dollars", "Math.sqrt(g) / 4e3 : Math.sqrt(g);", "Math.sqrt(g) / 4e3 : g;"],
  ["a missing conviction shown as zero", "cf.conviction === null ? gap(\"not on the card\") : cf.conviction + \" /100\"", "cf.conviction === null ? \"0 /100\" : cf.conviction + \" /100\""],
  ["the read time printed in UTC", "fday(day) + \" \" + F.time(readAt)", "fday(day) + \" \" + new Date(readAt).toISOString().slice(11, 16) + \" UTC\""],
  ["a firm reduction resurrected", "if (share <= -0.2) return \"redM\";", "if (b.hi < 0 && !open) return \"redF\"; if (share <= -0.2) return \"redM\";"],
  ["the ring drawn as the unfiled share's complement", "(c * f).toFixed(1)", "(c * (1 - f)).toFixed(1)"],
  ["the blind window twice as long", "const bx = Math.max(L, xs(asMs - x.lag * DAY));", "const bx = Math.max(L, xs(asMs - x.lag * DAY * 2));"],
  ["Convergence off by one", "f: (x) => x.filers >= minFilers,", "f: (x) => x.filers > minFilers,"],
  ["a hyphen for a minus", "const smoney = (v) => usd(v, true);", "const smoney = (v) => usd(v, true).replace(\"\\u2212\", \"-\");"],
  ["the percentile called a rank", "kv(\"IV percentile\", v[1])", "kv(\"IV rank\", v[1])"],
  ["the firm state named by its old words", "    accF: \"Firm accumulating\",\n    accM", "    accF: \"Accumulating \u00b7 bounds agree\",\n    accM"],
  ["the legend without counts", "(n ? \" \" + n : \"\")", "\"\""],
  ["the Accumulating note back to the old sentence", "acc: \"Net purchases by band midpoint, firm or leaning.\",", "acc: \"Disclosed purchases exceed disclosed sales, by band midpoint.\","],
  ["the evidence chips left without a key", "\". \u25b2 buys, \u25bc sales.</span>\"", "\".</span>\""],
  ["the info dialog without the side-not-stated paragraph", "\"<p><b>Side not stated.</b> Filings with no stated side show \u25c6 and add nothing to the dollars.</p>\" +\n      ", ""],
  ["the one-day count back under a date label", "kv(\"Buys, last day\",", "kv(\"Buys filed \" + (ASOF ? fday(ASOF) : DASH),"],
  ["the note back to the cut", " d before \" + fday(ASOF) + \". \"", " d before the cut. \""],
  ["the toggle's generic name back", "aria-label=\"Traded in the last\"", "aria-label=\"Chart window\""],
  ["every hover asks for a card at once", "if (now) run(); else cardTimer = setTimeout(() => { if (S.sel === t) run(); }, 220);", "run();"],
];
for (const [name, from, to] of MUTANTS) {
  ok(JS.split(from).length === 2, "the planted build changes the module exactly once: " + name);
  const mutated = JS.replace(from, to);
  const problems = await exercise(browser, mutated, false).catch((e) => ["threw: " + String(e.message).split("\n")[0]]);
  ok(problems.length > 0, "PLANTED WRONG BUILD CAUGHT: " + name + " (" + problems.length + " failures, first: " + problems[0] + ")");
}

const LAYER_HTML = PAGES.politicalPage({ username: "test", layers: true });
const LT = RAW.map((r) => r.t);
const lateRows = [
  { t: LT[4], side: "buy", lo: 1001, hi: 15000, txn: "2025-12-30", filed: "2026-01-12", lagS: 8, lagD: 13, over45: false, who: "FE", ch: "H", src: "cg" },
  { t: LT[0], side: "buy", lo: 15001, hi: 50000, txn: "2026-08-17", filed: "2026-10-12", lagS: 38, lagD: 56, over45: true, who: "FA", ch: "H", src: "cg" },
  { t: LT[0], side: "sell", lo: 1001, hi: 15000, txn: "2026-08-20", filed: "2026-10-12", lagS: 36, lagD: 53, over45: true, who: "FB", ch: "S", src: "cg" },
  { t: LT[1], side: "sell", lo: 50001, hi: 100000, txn: "2026-08-21", filed: "2026-10-13", lagS: 37, lagD: 53, over45: true, who: "FC", ch: "H", src: "cg" },
  { t: LT[2], side: "buy", lo: 100001, hi: 250000, txn: "2026-08-24", filed: "2026-10-14", lagS: null, lagD: 51, over45: true, who: "FD", ch: "H", src: "cg" },
];
const lateBy = { [LT[0]]: { n: 2, filers: 2, maxS: 38, medS: 37, who: ["FA", "FB"] }, [LT[1]]: { n: 1, filers: 1, maxS: 37, medS: 37, who: ["FC"] }, [LT[2]]: { n: 1, filers: 1, maxS: null, medS: null, who: ["FD"] }, [LT[4]]: { n: 1, filers: 1, maxS: 8, medS: 8, who: ["FE"] } };
const unusualRows = [
  { id: "u1", t: LT[3], side: "buy", lo: 15001, hi: 50000, txn: "2026-09-09", filed: "2026-09-30", lagS: 15, lagD: 21, over45: false, who: "FA", ch: "H", tags: ["cc", "fp"], r: 0.1, rSpy: 0.04, ex: 0.06 },
  { id: "u2", t: LT[3], side: "sell", lo: 1001, hi: 15000, txn: "2026-09-10", filed: "2026-09-30", lagS: 14, lagD: 20, over45: false, who: "FB", ch: "S", tags: ["other"], r: null, rSpy: null, ex: null },
  { id: "u3", t: LT[1], side: "buy", lo: 50001, hi: 100000, txn: "2026-09-11", filed: "2026-10-01", lagS: 14, lagD: 20, over45: false, who: "FC", ch: "H", tags: ["ul"], r: -0.02, rSpy: 0.03, ex: -0.05 },
];
const unusualBy = { [LT[3]]: { n: 2, tags: ["cc", "fp", "other"], filers: 2 }, [LT[1]]: { n: 1, tags: ["ul"], filers: 1 } };
const LAYERED = {
  ...PAYLOAD,
  late: { status: "ok", window: { from: "2020-01-10", to: ASOF }, rows: lateRows, byT: lateBy },
  unusual: { status: "ok", rows: unusualRows, byT: unusualBy },
  money: { status: "ok", cycle: 2026, asOf: "2026-08-24", byT: { [LT[0]]: { pac: 250000, pacN: 3, pacC: 40, dem: 100000, rep: 120000, other: 30000, lobby: 1500000, emp: 80000, cands: null } } },
  held: { status: "ok", asOf: "2026-08-24", byT: { [LT[0]]: 3 }, portfolios: 6 },
  plan: {},
};
const pctExp = (v) => {
  if (v === null || v === undefined) return "\u2014";
  const c = Math.round(Math.abs(v) * 1000);
  const body = Math.floor(c / 10) + "." + (c % 10) + "%";
  return c === 0 ? body : (v < 0 ? "\u2212" : "+") + body;
};
const settle = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 4000 }).then(() => true, () => false);
const NEWEST_H = "Newest filings, all stocks";
const flagWord = (c) => ({ cc: "Committee tie", fp: "First to trade", ul: "Large trade", other: "Other flag" })[c];
const layerProbe = async (browser, js, o = {}) => {
  const m = await mount(browser, o.w || 1440, o.h || 820, { html: LAYER_HTML, payload: o.payload || LAYERED, js, css: o.css });
  const problems = [];
  const need = (c, msg) => { if (!c && problems.length < 6) problems.push(msg); };
  need((await m.page.locator("#plLayerSeg button").count()) === 4, "the layer switch has four buttons");
  need((await m.page.locator(".pl-bdg").count()) === 0, "no badge before a layer is chosen");
  need((await m.page.locator("#plFeed .pl-ph h2").textContent()) === NEWEST_H, "a fresh open keeps the server's heading");
  await m.page.click('#plLayerSeg [data-layer="late"]');
  await m.page.waitForTimeout(200);
  const late = await m.page.evaluate(() => ({ hash: location.hash, pressed: document.querySelector('#plLayerSeg [aria-pressed="true"]').dataset.layer, badges: [...document.querySelectorAll(".pl-tile[data-t]")].map((t) => [t.dataset.t, (t.querySelector(".pl-bdg") || {}).textContent || null, t.classList.contains("dim")]) }));
  need(late.hash === "#layer=late" && late.pressed === "late", "choosing Late writes the address and presses the button");
  for (const [t, b, dim] of late.badges) {
    const e = lateBy[t];
    need(e ? b === "L " + (e.maxS === null ? "\u2014" : e.maxS) && !dim : b === null && dim, `Late badge on ${t}: ${b} dim ${dim}`);
  }
  const feed = await m.page.evaluate(() => document.getElementById("plFeedL") ? document.getElementById("plFeedL").innerText : "");
  need(lateRows.every((r) => feed.includes(r.t)) || (await m.page.locator("#plFeed").innerText()).includes(lateRows[0].t), "the feed lists the late filings");
  const lf = await m.page.evaluate((t) => {
    const f = document.getElementById("plFeedFoot");
    const r = [...document.querySelectorAll("#plFeedList .pl-lrow")].find((b) => b.dataset.t === t);
    const badges = [...document.querySelectorAll(".pl-bdg")].map((b) => b.title);
    const labels = [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label"));
    const small = r ? r.querySelector(".bd small").textContent : null;
    const lg = r ? r.querySelector(".lg2") : null;
    document.getElementById("plFeedAll").click();
    const dlg = document.getElementById("plFeedL").innerText;
    const sub = document.getElementById("plFeedP").textContent;
    const nulls = [...document.querySelectorAll("#plFeedL li")].filter((li) => /outside the session calendar/.test(li.textContent)).map((li) => li.querySelector("small").textContent);
    document.getElementById("plFeedDlg").close();
    return { foot: f.textContent, small, lgTitle: lg ? lg.title : null, badges, labels, dlg, sub, nulls, head: document.querySelector("#plFeed .pl-ph h2").textContent, aria: [document.getElementById("plFeed").getAttribute("aria-label"), document.getElementById("plFeedList").getAttribute("aria-label")] };
  }, LT[4]);
  need(lf.foot === "Marked late by the feed. Lag counted in exchange sessions from the trade.", "the Late foot says the feed marked them late and how lag is counted: " + lf.foot);
  need(!/45-day/.test(lf.foot + lf.sub + lf.badges.join("|") + lf.labels.join("|")), "no 45-day claim in the foot, the dialog subtitle, a badge title or a label");
  need(lf.small === "Dec 30 2025 \u2192 Jan 12 \u00b7 13 d", "a trade in the year before its filing prints that year on the trade date: " + lf.small);
  need(lf.lgTitle === "Sessions from trade to filing", "the Late lag cell says what its figure counts: " + lf.lgTitle);
  need(lf.dlg.includes("Dec 30 2025 \u2192 Jan 12") && lf.dlg.includes("13 d \u00b7 lag 8 sessions"), "the Late dialog prints the year and both units: " + lf.dlg);
  need(lf.nulls.length > 0 && lf.nulls.every((x) => x.includes("51 d \u00b7 lag outside the session calendar")), "a dialog row with no session count still prints its days: " + JSON.stringify(lf.nulls));
  need(lf.head === "Late filings" && lf.aria[0] === "Late filings" && lf.aria[1] === "Late filings", "Late names its heading and its two labels: " + JSON.stringify([lf.head, lf.aria]));
  const wide = (o.w || 1440) >= 900;
  const spoken = await m.page.evaluate(() => [...document.querySelectorAll(".pl-tile[data-t]")].filter((t) => t.querySelector(".pl-bdg")).map((t) => [t.dataset.t, t.getAttribute("aria-label").split(t.querySelector(".pl-bdg").title).length - 1]));
  need(spoken.length > 0 && spoken.every(([, n]) => n === 1), "a badge sentence is spoken once in a tile's name: " + JSON.stringify(spoken));
  const nullLag = await m.page.evaluate((t) => { const el = document.querySelector('.pl-tile[data-t="' + t + '"]'); const b = el && el.querySelector(".pl-bdg"); return b ? [b.title, el.getAttribute("aria-label")] : null; }, LT[2]);
  need(nullLag && nullLag[0].includes("outside the session calendar") && !/\u2014/.test(nullLag[0]) && !/\u2014/.test(nullLag[1]), "a Late badge with no session count says so in its title and in the tile's spoken name: " + JSON.stringify(nullLag));
  if (wide) {
    const layerCounts = () => m.page.evaluate(() => ({ dim: document.querySelectorAll(".pl-row.dim").length, bdg: document.querySelectorAll(".pl-row .pl-bdg").length }));
    await m.page.click('#plViewSeg [data-view="list"]');
    await settle(m.page, () => document.querySelectorAll(".pl-row .pl-bdg").length > 0);
    const before = await layerCounts();
    need(before.dim > 0 && before.bdg > 0, "the Late layer fades and badges the list rows: " + JSON.stringify(before));
    await m.page.click('.pl-row[data-t="' + LT[3] + '"]');
    await settle(m.page, () => { const r = document.getElementById("plRail"); return !!r && r.textContent.length > 0 && !r.textContent.includes("appears here once it is read"); });
    need((m.cardHits[LT[3]] || 0) > 0, "the selected stock's card was read");
    const after = await layerCounts();
    need(after.dim === before.dim && after.bdg === before.bdg, "a card read keeps the layer's fade and badges on the list: " + JSON.stringify([before, after]));
    const absent = await m.page.evaluate(() => { const b = document.querySelector("#plRail .pl-rc.layer"); return b ? b.textContent : ""; });
    need(absent.includes("Not among the late filings, filed " + dayT("2020-01-10") + " 2020 to " + dayT(ASOF) + ".") && !absent.includes("Nothing in the window"), "a stock the late read does not name says which window was checked: " + absent);
    await m.page.click('#plViewSeg [data-view="map"]');
    await m.page.click('.pl-tile[data-t="' + LT[0] + '"]');
    await settle(m.page, () => { const b = document.querySelector("#plRail .pl-rc.layer"); return !!b && b.textContent.includes("share not read"); });
    const named = await m.page.evaluate(() => { const b = document.querySelector("#plRail .pl-rc.layer"); return { text: b ? b.textContent : "", vals: b ? [...b.querySelectorAll(".kv")].map((k) => k.children[1].textContent.trim()) : [] }; });
    need(named.text.split("share not read").length - 1 === 2, "a filer whose late share was not read says so, for each filer: " + named.text);
    need(named.vals.length > 0 && named.vals.every((v) => v !== "\u2014"), "no value in the Late block is a bare dash: " + JSON.stringify(named.vals));
  }
  await m.page.click('#plLayerSeg [data-layer="unusual"]');
  await m.page.waitForTimeout(200);
  const un = await m.page.evaluate(() => [...document.querySelectorAll(".pl-tile[data-t]")].map((t) => [t.dataset.t, (t.querySelector(".pl-bdg") || {}).textContent || null]));
  for (const [t, b] of un) { const e = unusualBy[t]; need(e ? b === "U " + e.n : b === null, `Unusual badge on ${t}: ${b}`); }
  const unFeed = await m.page.evaluate(() => document.getElementById("plFeedList").textContent);
  const unFoot = await m.page.evaluate(() => document.getElementById("plFeedFoot").textContent);
  for (const r of unusualRows) {
    need(unFeed.includes(pctExp(r.r)) && unFeed.includes(pctExp(r.ex)), `Unusual row ${r.id}: since the trade ${pctExp(r.r)} and against SPY ${pctExp(r.ex)} are printed with their signs`);
  }
  need(unFoot.includes("Measured from the trade date, which no reader knew until the filing."), "the sentence under the Unusual list is printed");
  need(unFoot.startsWith("A flag does not say why anyone traded."), "the foot leads with the no-cause sentence: " + unFoot);
  const ux = await m.page.evaluate(() => {
    const foot = document.getElementById("plFeedFoot");
    const rows = [...document.querySelectorAll("#plFeedList .pl-lrow")].map((r) => {
      const a = r.getBoundingClientRect(), b = r.querySelector(".bd").getBoundingClientRect(), sm = r.querySelector(".bd small");
      return { within: b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5, ws: getComputedStyle(sm).whiteSpace, small: sm.textContent, title: sm.title, lg: r.querySelector(".lg2").textContent, t: r.dataset.t };
    });
    document.getElementById("plFeedAll").click();
    const li = [...document.querySelectorAll("#plFeedL li")].map((x) => x.textContent);
    const hd = [document.querySelector("#plFeed .pl-ph h2").textContent, document.getElementById("plFeed").getAttribute("aria-label"), document.getElementById("plFeedList").getAttribute("aria-label")];
    document.getElementById("plFeedDlg").close();
    return { rows, li, hd, fh: [foot.scrollHeight, foot.clientHeight] };
  });
  need(ux.rows.length > 0 && ux.rows.every((r) => r.within && r.ws === "nowrap"), "every Unusual row's second line stays inside its row on one line: " + JSON.stringify(ux.rows.map((r) => [r.within, r.ws])));
  need(ux.fh[0] <= ux.fh[1] + 1, "the Unusual foot shows its whole sentence: " + ux.fh);
  need(ux.rows.length > 0 && ux.rows.every((r) => r.lg === ""), "no Unusual row ends in a bare letter: " + JSON.stringify(ux.rows.map((r) => r.lg)));
  for (const r of ux.rows) {
    const u = unusualRows.find((x) => x.t === r.t && (r.small.startsWith(pctExp(x.r) + " vs SPY") || x.r === null));
    need(!!u && r.small.startsWith(pctExp(u.r)) && r.small.includes("vs SPY " + pctExp(u.ex)) && /\u00b7 .+/.test(r.small), "the Unusual second line leads with the figures: " + r.small);
    need(u && r.title.includes("since the trade") && r.title.includes("against SPY") && r.title.includes(flagWord(u.tags[0])), "its title holds the whole sentence with the flag words: " + r.title);
  }
  for (const u of unusualRows) {
    const li = ux.li.find((x) => x.startsWith(u.t) && x.includes(pctExp(u.r) + ", against SPY"));
    const found = li;
    need(!!found && found.includes(u.side === "buy" ? "bought" : "sold") && found.includes(flagWord(u.tags[0])), "the Unusual dialog row for " + u.id + " names the side and the flag words: " + (found || "none"));
  }
  need(ux.hd[0] === "Flagged disclosures" && ux.hd[1] === "Flagged disclosures" && ux.hd[2] === "Flagged disclosures", "Unusual names its heading and its two labels: " + JSON.stringify(ux.hd));
  need((await fit(m.page)).v, "no page scroll with Unusual on");
  await m.page.click('#plLayerSeg [data-layer="money"]');
  await m.page.waitForTimeout(200);
  need((await m.page.locator(".pl-bdg").count()) === 0, "Money draws no tile badge");
  const mh = await m.page.evaluate(() => [document.querySelector("#plFeed .pl-ph h2").textContent, document.getElementById("plFeed").getAttribute("aria-label"), document.getElementById("plFeedList").getAttribute("aria-label")]);
  need(mh[0] === NEWEST_H && mh[1] === "Newest filings" && mh[2] === "Newest filings that name a stock", "leaving Unusual for Money restores the newest-filings heading and labels: " + JSON.stringify(mh));
  const rail = await m.page.evaluate(() => {
    const box = document.querySelector("#plRail .pl-rc.layer");
    const segs = [...document.querySelectorAll("#plRail .pl-seg-fill i")];
    return { text: box ? box.textContent : "", bg: segs.map((i) => getComputedStyle(i).backgroundColor), w: segs.map((i) => Math.round(i.getBoundingClientRect().width)), sel: (document.querySelector(".pl-tile[aria-selected=true], .pl-tile.sel") || {}).dataset ? (document.querySelector(".pl-tile[aria-selected=true], .pl-tile.sel") || {}).dataset.t : null };
  });
  const mny = LAYERED.money.byT[LT[0]];
  need(rail.text.includes("Company political money, cycle 2026"), "the Money rail names the cycle");
  need(rail.text.includes("Democratic 40%") && rail.text.includes("Republican 48%") && rail.text.includes("Other 12%"), "the Money rail labels each recipient segment with its share of " + (mny.dem + mny.rep + mny.other));
  need(rail.bg.length === 3 && new Set(rail.bg).size === 1, `the three Money segments are one neutral colour, never a party colour: ${rail.bg}`);
  need(rail.w.length === 3 && (rail.w.every((x) => x === 0) || (rail.w[1] > rail.w[0] && rail.w[0] > rail.w[2])), `and their widths follow the amounts: ${rail.w}`);
  need(rail.text.includes("Company money, not the filers on this page."), "the Money rail says whose money it is");
  need(rail.text.includes("Candidates counted") && /Candidatescounted\u2014/.test(rail.text.replace(/\s/g, "")), "a candidate count the feed did not send is a dash, never zero");
  await m.page.click('#plLayerSeg [data-layer="none"]');
  await m.page.waitForTimeout(200);
  need((await m.page.locator(".pl-bdg").count()) === 0 && (await m.page.locator(".pl-tile.dim").count()) === 0, "None clears every badge and dimming");
  await m.page.click('#plLayerSeg [data-layer="late"]');
  await m.page.waitForTimeout(150);
  await m.page.click('#plLayerSeg [data-layer="none"]');
  await m.page.waitForTimeout(150);
  const nh = await m.page.evaluate(() => [document.querySelector("#plFeed .pl-ph h2").textContent, document.getElementById("plFeed").getAttribute("aria-label"), document.getElementById("plFeedList").getAttribute("aria-label")]);
  need(nh[0] === NEWEST_H && nh[1] === "Newest filings" && nh[2] === "Newest filings that name a stock", "leaving Late for None restores the newest-filings heading and labels: " + JSON.stringify(nh));
  need((await fit(m.page)).v, "no page scroll with a layer on");
  await m.ctx.close();
  return problems;
};
const TRAP = (() => {
  const t = JSON.parse(JSON.stringify(LAYERED));
  t.late.rows[0].who = "Fixture Member Alpha";
  t.late.byT[LT[0]].who = ["Fixture Member Alpha", "FB"];
  t.late.filers = [{ who: "Fixture Member Alpha", ch: "H", late: 7, all: 9, share: 0.7778 }, { who: "FB", ch: "S", late: 1, all: 2, share: 0.5 }];
  t.unusual.rows[0].who = "Fixture Member Beta";
  return t;
})();
const initialsProbe = async (browser, js) => {
  const m = await mount(browser, 1440, 820, { html: LAYER_HTML, payload: TRAP, js });
  const problems = [];
  const need = (c, msg) => { if (!c && problems.length < 6) problems.push(msg); };
  for (const layer of ["late", "unusual"]) {
    await m.page.click(`#plLayerSeg [data-layer="${layer}"]`);
    await m.page.waitForTimeout(200);
    const t = await m.page.evaluate(() => ({ html: document.documentElement.outerHTML, mono: [...document.querySelectorAll(".pl-mono b")].map((b) => b.textContent) }));
    need(!/Fixture Member/.test(t.html), `${layer}: no full name in any text node or attribute`);
    need(t.mono.every((x) => /^[A-Z?]{1,3}$/.test(x)), `${layer}: every filer mark is initials: ${t.mono.join(",")}`);
  }
  await m.ctx.close();
  return problems;
};
const windowProbe = async (browser, js) => {
  const payload = { ...LAYERED, late: { ...LAYERED.late, window: null } };
  const m = await mount(browser, 1440, 820, { html: LAYER_HTML, payload, js });
  const problems = [];
  const need = (c, msg) => { if (!c && problems.length < 6) problems.push(msg); };
  await m.page.click('#plLayerSeg [data-layer="late"]');
  await settle(m.page, () => document.querySelectorAll(".pl-tile .pl-bdg").length > 0);
  await m.page.click('.pl-tile[data-t="' + LT[3] + '"]');
  await settle(m.page, () => { const b = document.querySelector("#plRail .pl-rc.layer"); return !!b && b.textContent.includes("Late filers"); });
  const text = await m.page.evaluate(() => { const b = document.querySelector("#plRail .pl-rc.layer"); return b ? b.textContent : ""; });
  need(text.includes("Nothing in the window qualifies.") && !text.includes("Not among the late filings"), "a late read with no window falls back to the plain sentence: " + text);
  await m.ctx.close();
  return problems;
};
const noLayerProbe = async (browser, js) => {
  const m = await mount(browser, 1440, 820, { html: HTML, payload: LAYERED, js });
  await m.page.evaluate(() => { location.hash = "layer=late"; });
  await m.page.reload();
  await m.page.waitForSelector(".pl-tile");
  await m.page.waitForTimeout(200);
  const r = await m.page.evaluate(() => ({ badges: document.querySelectorAll(".pl-bdg").length, dim: document.querySelectorAll(".pl-tile.dim").length, seg: document.querySelectorAll("#plLayerSeg").length }));
  await m.ctx.close();
  return [r.badges, r.dim, r.seg];
};
{
  const none = await mount(browser, 1440, 820, { html: HTML });
  eq(await none.page.locator("#plLayerSeg, #plPosChip").count(), 0, "a page rendered without layers has no layer switch and no link to Positioning");
  await none.ctx.close();
  const withL = await mount(browser, 1440, 820, { html: LAYER_HTML, payload: LAYERED });
  eq(await withL.page.locator("#plLayerSeg").count(), 1, "a page rendered with layers has the switch");
  ok((await withL.page.locator("#plPosChip").getAttribute("href")) === "/flows/positioning/", "and a link to Positioning");
  await withL.ctx.close();
  for (const [w, h] of [[1920, 1080], [1440, 820], [1024, 768], [390, 844]]) eq(await layerProbe(browser, undefined, { w, h }), [], `THE LAYERS AT ${w}x${h}: badges, the Unusual figures, the Money rail and the page fit`);
  eq(await initialsProbe(browser, undefined), [], "a name the payload should never carry is printed as initials only, in every text node and attribute of both layers");
  eq(await windowProbe(browser, undefined), [], "a late read that names no window answers with the plain sentence");
  eq(await noLayerProbe(browser, undefined), [0, 0, 0], "a page served without layers ignores #layer= in the address");
  eq(await layerProbe(browser, undefined), [], "THE LAYERS: Late and Unusual badge the named stocks and dim the rest, the feed lists the filings, Money adds no badge, None clears, the address follows");
  const wrongBuilds = [
    ["a badge on a stock the layer does not name", "const b = active && layerReady(layerData()) ? badgeFor(el.dataset.t) : null;", "const b = active && layerReady(layerData()) ? (badgeFor(el.dataset.t) || { text: \"L 0\", cls: \"\", title: \"\" }) : null;"],
    ["an unnamed stock left undimmed", "el.classList.toggle(\"dim\", active && layerReady(layerData()) && !b);", "el.classList.toggle(\"dim\", false);"],
    ["a missing lag drawn as zero", "const sessText = (v) => (v === null || v === undefined ? DASH : String(v));", "const sessText = (v) => (v === null || v === undefined ? \"0\" : String(v));"],
    ["the Late badge in days", "text: \"L \" + sessText(e.maxS)", "text: \"L \" + sessText(e.maxS === null ? null : e.maxS * 1.4)"],
    ["the list not re-badged after a card read", "    renderList(rowsOf());\n    layerPass();", "    renderList(rowsOf());"],
    ["the empty Late rail back to the unqualified sentence", "layerReady(d) ? (d.window ? \"Not among the late filings, filed \" + fyr(d.window.from, d.window.to) + \" to \" + fday(d.window.to) + \".\" : LAYER_WHY.quiet) : layerReason(d)", "layerReady(d) ? LAYER_WHY.quiet : layerReason(d)"],
    ["a missing lag spoken as a dash of sessions in the badge title", "title: e.maxS === null ? \"Filed outside the session calendar, marked late by the feed\" : \"Filed \" + e.maxS + \" sessions after the trade, marked late by the feed\" };", "title: \"Filed \" + sessText(e.maxS) + \" sessions after the trade, marked late by the feed\" };"],
    ["a late share not read shown as a bare dash", "DASH + \" share not read\"", "DASH"],
    ["the heading never restored", "if (head) head.textContent = on ? name : \"Newest filings, all stocks\";", "if (head && on) head.textContent = name;"],
    ["the labels never restored", "$(\"plFeed\").setAttribute(\"aria-label\", on ? name : \"Newest filings\");", ""],
    ["the foot back to the 45-day claim", "late: \"Marked late by the feed.\",\n    lag:", "late: \"Filed after the 45-day limit.\",\n    lag:"],
    ["the trade year dropped from a row", "extra = full = fyr(r.txn, r.filed) + ", "extra = full = fday(r.txn) + "],
    ["the lag cell with no title", "(layer === \"late\" ? ' title=\"Sessions from trade to filing\"' : \"\")", "\"\""],
    ["the dialog without days", "(r.lagD === null ? DASH : r.lagD + \" d\") + \" \\u00b7 \" + lagSaid(r.lagS) :", "lagSaid(r.lagS) :"],
    ["the Unusual line back to the long sentence", "extra = pctSigned(r.r) + \" vs SPY \" + pctSigned(r.ex) + \" \\u00b7 \" + flagWords(r);", "extra = flagWords(r) + \" \\u00b7 since the trade \" + pctSigned(r.r) + \" \\u00b7 against SPY \" + pctSigned(r.ex);"],
    ["the old flags sentence", "flags: \"A flag does not say why anyone traded.\",", "flags: \"Flags are the feed's; the page does not judge them.\","],
    ["the bare U back", "\"L \" + sessText(r.lagS) : \"\";", "\"L \" + sessText(r.lagS) : \"U\";"],
    ["the dialog without side and flags", "sideWord(r) + \", \" + flagWords(r) + \", since the trade \"", "\"since the trade \""],
    ["a badge sentence appended on every pass", "      const spoken = el.getAttribute(\"aria-label\") || \"\", add = \". \" + b.title;\n      if (!spoken.endsWith(add)) el.setAttribute(\"aria-label\", spoken + add);", "      el.setAttribute(\"aria-label\", (el.getAttribute(\"aria-label\") || \"\") + \". \" + b.title);"],
    ["the address never written", "if (!quiet) { try { history.replaceState(null, \"\", layer === \"none\" ? location.pathname + location.search : \"#layer=\" + layer); } catch (error) { void error; } }", ""],
  ];
  for (const [name, from, to] of wrongBuilds) {
    ok(JS.split(from).length === 2, "the planted build changes the module exactly once: " + name);
    const problems = await layerProbe(browser, JS.replace(from, to)).catch((e) => ["threw: " + String(e.message).split("\n")[0]]);
    ok(problems.length > 0, "PLANTED WRONG BUILD CAUGHT: " + name + " (first: " + problems[0] + ")");
  }
  {
    const flip = ["the ex sign flipped", "pctSigned(r.ex)", "pctSigned(r.ex === null ? null : -r.ex)"];
    ok(JS.split(flip[1]).length >= 2, "the planted build changes the module: " + flip[0]);
    const problems = await layerProbe(browser, JS.replaceAll(flip[1], flip[2])).catch((e) => ["threw: " + String(e.message).split("\n")[0]]);
    ok(problems.length > 0, "PLANTED WRONG BUILD CAUGHT: " + flip[0] + " (first: " + problems[0] + ")");
    const party = await layerProbe(browser, undefined, { css: fs.readFileSync(path.join(ROOT, "assets/css/flows-political.css"), "utf8") + "\n.pl-seg-fill i:nth-child(1) { background: var(--up-mark); }\n.pl-seg-fill i:nth-child(2) { background: var(--down-mark); }\n" });
    ok(party.length > 0, "PLANTED WRONG BUILD CAUGHT: Money coloured by party (first: " + party[0] + ")");
    const cssNow = fs.readFileSync(path.join(ROOT, "assets/css/flows-political.css"), "utf8");
    const wrapFrom = "color: var(--label-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }";
    ok(cssNow.split(wrapFrom).length === 2, "the planted sheet changes the stylesheet exactly once: the second line allowed to wrap");
    const wrapped = await layerProbe(browser, undefined, { css: cssNow.replace(wrapFrom, "color: var(--label-3); }") }).catch((e) => ["threw: " + String(e.message).split("\n")[0]]);
    ok(wrapped.length > 0, "PLANTED WRONG BUILD CAUGHT: the Unusual second line allowed to wrap (first: " + wrapped[0] + ")");
    const whoFrom = "const whoOf = (v) => (typeof v === \"string\" && /^[A-Z?]{1,3}$/.test(v) ? v : initials(v));";
    ok(JS.split(whoFrom).length === 2, "the planted build changes the module exactly once: names printed as sent");
    const names = await initialsProbe(browser, JS.replace(whoFrom, "const whoOf = (v) => v;"));
    ok(names.length > 0, "PLANTED WRONG BUILD CAUGHT: a full name printed as sent (first: " + names[0] + ")");
    const winFrom = "d.window ? \"Not among the late filings, filed \"";
    ok(JS.split(winFrom).length === 2, "the planted build changes the module exactly once: the window sentence without a window");
    const winBad = await windowProbe(browser, JS.replace(winFrom, "true ? \"Not among the late filings, filed \"")).catch((e) => ["threw: " + String(e.message).split("\n")[0]]);
    ok(winBad.length > 0, "PLANTED WRONG BUILD CAUGHT: the window sentence printed with no window (first: " + winBad[0] + ")");
    const on = "const LAYERS_ON = typeof document !== \"undefined\" && !!document.getElementById(\"plLayerSeg\");";
    ok(JS.split(on).length === 2, "the planted build changes the module exactly once: layers on without the switch");
    const shown = await noLayerProbe(browser, JS.replace(on, "const LAYERS_ON = typeof document !== \"undefined\";")).catch(() => [1, 0, 0]);
    ok(shown[0] > 0 || shown[1] > 0, "PLANTED WRONG BUILD CAUGHT: layers shown with layers false (badges " + shown[0] + ")");
  }
}

{
  const tk = rowsFor("acc").slice(0, 3).map((x) => x.t);
  const at = Date.parse(READ_AT);
  const names = buildNames({ at, session: "2026-10-16", names: tk, updates: new Map(tk.map((t, i) => [t, { nm: "Example Holdings " + (i + 1) + " Corporation", lg: 0, d: epochDay(at) }])) }).payload;
  const html = PAGES.assetShell(PAGES.designShell(HTML, true), true);
  for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
    const m = await mount(browser, w, h, { html, names });
    if (w < 900) await m.page.click('#plSeg5 [data-v="stocks"]');
    await m.page.click('#plViewSeg [data-view="list"]');
    await m.page.waitForFunction(() => [...document.querySelectorAll("#plList .pl-row")].some((r) => r.dataset.co), null, { timeout: 15000 });
    const rows = await m.page.evaluate(() => [...document.querySelectorAll("#plList .pl-row")].map((r) => {
      const k = r.querySelector(".pl-tk"), next = k.nextElementSibling;
      return { t: r.dataset.t, co: r.dataset.co || null, title: r.title, label: r.getAttribute("aria-label"), mark: !!k.querySelector(".ui-logo"), cut: k.scrollWidth > k.clientWidth + 1 || k.getBoundingClientRect().right > next.getBoundingClientRect().left + 0.5 };
    }));
    ok(rows.length >= 3 && rows.every((r) => r.mark && !r.cut), `UNDER THE DESIGN SWITCH at ${w}px each of the ${rows.length} stock rows opens with the asset's mark and its ticker is whole`);
    const one = rows.find((r) => r.t === tk[0]);
    ok(one && one.co === "Example Holdings 1 Corporation" && one.title === one.co && one.label.startsWith(tk[0] + ", " + one.co + ","), `at ${w}px a named stock carries the company's name in its title and spoken label`);
    const cl = await clipped(m.page);
    ok(cl.length === 0, `at ${w}px nothing is clipped with the marks in: ` + cl.slice(0, 3).join(", "));
    ok((await fit(m.page)).h, `at ${w}px no sideways scroll`);
    eq(m.errors, [], `at ${w}px no page error`);
    await m.ctx.close();
  }
}

const FEED_KEY = "Size \u00b7 traded \u2192 filed \u00b7 days to file \u00b7 filer";
const FEED_TAIL = ". Each row: size, traded \u2192 filed, days to file, filer.";
const feedSpan = (() => {
  const d = RECENT.map((r) => r.filedDate).sort();
  return dayT(d[0]) + " to " + dayT(d[d.length - 1]);
})();
const feedSub = (total) => "The " + RECENT.length + " newest disclosures, filed " + feedSpan + (total ? " (" + total + " read in all)" : "") + FEED_TAIL;
const NO_SIDE = RECENT.filter((r) => !r.side).length;
const feedProbe = async (browser, o = {}) => {
  const problems = [];
  const need = (c, msg) => { if (!c && problems.length < 6) problems.push(msg); };
  for (const [w, h, extra] of VIEWPORTS) {
    const tag = w + "x" + h;
    const m = await mount(browser, w, h, { context: extra, js: o.js, css: o.css, payload: o.payload });
    const phone = w < 900;
    if (phone) { await m.page.click('#plSeg5 [data-v="feed"]'); await m.page.waitForTimeout(120); }
    const pre = await m.page.evaluate(() => {
      const f = document.getElementById("plFeedFoot");
      const r = f.getBoundingClientRect();
      return { text: f.textContent, shown: getComputedStyle(f).display !== "none" && r.height > 0 && r.width > 0, glyphs: [...document.querySelectorAll("#plFeedList .gl.mut-t")].map((g) => g.title), labels: [...document.querySelectorAll("#plFeedList .pl-trow")].map((b) => b.getAttribute("aria-label")), lagTitles: [...document.querySelectorAll("#plFeedList .pl-trow:not(.pl-lrow) .lg2")].map((e) => e.title) };
    });
    need(pre.text === FEED_KEY && pre.shown, tag + ": the key under the newest filings is printed and visible: " + JSON.stringify([pre.text, pre.shown]));
    need(pre.labels.length > 0 && !pre.labels.some((l) => /days late/.test(l)) && /\d+ days to file\./.test(pre.labels[0]), tag + ": a row's spoken name calls the trade-to-filing gap days to file: " + JSON.stringify(pre.labels.slice(0, 2)));
    need(pre.lagTitles.length > 0 && pre.lagTitles.every((t) => t === "Days from trade to filing"), tag + ": the lag figure says what it counts: " + JSON.stringify(pre.lagTitles.slice(0, 2)));
    need(pre.glyphs.length > 0 && pre.glyphs.every((t) => t === "Side not stated; not in the dollars"), tag + ": a filing with no stated side says it is not in the dollars: " + JSON.stringify(pre.glyphs));
    await m.page.click("#plFeedAll");
    await m.page.waitForTimeout(120);
    const d = await m.page.evaluate(() => {
      const dlg = document.getElementById("plFeedDlg");
      const t = document.getElementById("plFeedT"), p = document.getElementById("plFeedP");
      const lis = [...document.querySelectorAll("#plFeedL li")];
      return {
        top: dlg.scrollTop, active: document.activeElement.id, title: t.textContent, titleCut: t.getBoundingClientRect().top < dlg.getBoundingClientRect().top - 0.5,
        sub: p.textContent, subShown: getComputedStyle(p).display !== "none" && p.getBoundingClientRect().height > 0,
        unstated: lis.filter((li) => /side not stated/.test(li.textContent)).length,
        unstatedGlyph: lis.filter((li) => /side not stated/.test(li.textContent) && li.firstElementChild.classList.contains("mut-t")).length,
      };
    });
    need(d.top === 0 && d.active === "plFeedT" && !d.titleCut, tag + ": the dialog opens at its top on its title: " + JSON.stringify([d.top, d.active, d.titleCut]));
    need(d.title === "All " + RECENT.length + " newest filings", tag + ": the title is unchanged: " + d.title);
    need(d.sub === feedSub("1,322") && d.subShown, tag + ": the subtitle gives the newest count, the filing span, the total read and the row key, and shows at every size: " + d.sub);
    need(d.unstated === NO_SIDE && d.unstatedGlyph === NO_SIDE, tag + ": exactly the filings with no stated side say so in words: " + d.unstated + " of " + NO_SIDE);
    await m.page.keyboard.press("Tab");
    const tab = await m.page.evaluate(() => document.activeElement.id);
    need(tab === "plFeedX" || tab === "plFeedL", tag + ": Tab leaves the title for the list or Close: " + tab);
    await m.ctx.close();
  }
  for (const filings of [null, 0, "n/a"]) {
    const m = await mount(browser, 1440, 820, { js: o.js, css: o.css, payload: { ...PAYLOAD, filings } });
    await m.page.click("#plFeedAll");
    await m.page.waitForTimeout(100);
    const sub = await m.page.locator("#plFeedP").innerText();
    need(sub === feedSub(null), "filings " + JSON.stringify(filings) + ": no total, no parenthesis and never a zero: " + sub);
    await m.ctx.close();
  }
  {
    const m = await mount(browser, 1440, 820, { js: o.js, css: o.css, payload: { ...PAYLOAD, latestFiled: "2026-10-20" } });
    await m.page.click("#plFeedAll");
    await m.page.waitForTimeout(100);
    const sub = await m.page.locator("#plFeedP").innerText();
    need(sub === feedSub("1,322"), "the span ends on the newest listed filing, not on a later day the payload names: " + sub);
    await m.ctx.close();
  }
  {
    const m = await mount(browser, 1024, 768, { html: LAYER_HTML, payload: LAYERED, js: o.js, css: o.css });
    await m.page.click('#plLayerSeg [data-layer="late"]');
    await m.page.waitForTimeout(200);
    const foot = await m.page.evaluate(() => document.getElementById("plFeedFoot").textContent);
    need(foot !== FEED_KEY, "the Late layer foot is its own sentence: " + foot);
    await m.page.click("#plFeedAll");
    await m.page.waitForTimeout(100);
    const d = await m.page.evaluate(() => ({ top: document.getElementById("plFeedDlg").scrollTop, active: document.activeElement.id, sub: document.getElementById("plFeedP").textContent }));
    need(d.top === 0 && d.active === "plFeedT", "the Late layer's dialog opens on its title: " + JSON.stringify([d.top, d.active]));
    need(!d.sub.includes("Each row:"), "and keeps its own subtitle: " + d.sub);
    const lag = await m.page.evaluate((t) => ({ dlg: document.getElementById("plFeedL").innerText, label: (document.querySelector('#plFeedList .pl-lrow[data-t="' + t + '"]') || { getAttribute: () => "" }).getAttribute("aria-label") }), LT[2]);
    need(lag.dlg.includes("lag outside the session calendar") && !/lag \u2014/.test(lag.dlg) && !/sessions\s*$/m.test(lag.dlg.split("\n").filter((l) => /outside the session calendar/.test(l)).join("\n")), "a late row with no session count says it is outside the calendar: " + lag.dlg);
    need(lag.dlg.includes("lag 38 sessions"), "and a row with a count still reads its sessions");
    need(lag.label.includes("lag outside the session calendar"), "the row's spoken name says it too: " + lag.label);
    await m.ctx.close();
  }
  return problems;
};
{
  eq(await feedProbe(browser), [], "THE NEWEST FILINGS: the key sits under the list at every size, the dialog opens on its title with a subtitle that counts the list and the total read, and a filing with no stated side says so");
  const feedPlants = [
    ["the key under the list left empty", "js", "$(\"plFeedFoot\").textContent = \"Size \u00b7 traded \u2192 filed \u00b7 days to file \u00b7 filer\";", "$(\"plFeedFoot\").textContent = \"\";"],
    ["a missing lag read as a dash of sessions", "js", "esc(layer === \"late\" ? (r.lagD === null ? DASH : r.lagD + \" d\") + \" \\u00b7 \" + lagSaid(r.lagS) : sideWord", "esc(layer === \"late\" ? (r.lagD === null ? DASH : r.lagD + \" d\") + \" \\u00b7 lag \" + sessText(r.lagS) + \" sessions\" : sideWord"],
    ["the lag cell with no title", "js", "<span class=\"lg2\" title=\"Days from trade to filing\">", "<span class=\"lg2\">"],
    ["the base list back to days late", "js", "\" days to file\") + \". \" + act)", "\" days late\") + \". \" + act)"],
    ["the key hidden on a phone", "css", "  #plFeedFoot { display: -webkit-box; }\n", ""],
    ["the subtitle hidden on a phone", "css", "  .pl-tl .ch { display: none; }", "  .pl-tl .ch, #plFeedP { display: none; }"],
    ["the dialog focused on Close at the bottom", "js", "$(\"plFeedDlg\").showModal();\n    feedTop();\n  }\n\n  function feedTop", "$(\"plFeedDlg\").showModal();\n    $(\"plFeedX\").focus();\n  }\n\n  function feedTop"],
    ["the Late dialog focused on Close at the bottom", "js", "      feedTop();\n    };", "      $(\"plFeedX\").focus();\n    };"],
    ["a total printed that the payload does not have", "js", "isNum(P && P.filings) === null || P.filings <= 0 ? \"\" :", "false ? \"\" :"],
    ["the old claim of every disclosure", "js", "\"The \" + recent.length + \" newest disclosures, filed \"", "\"Every disclosure filed \""],
    ["the span ends on the payload's day, not the newest listed", "js", "fday(first) + \" to \" + fday(last)", "fday(first) + \" to \" + fday(ASOF)"],
    ["a filing with no stated side not marked in words", "js", "(r.side === \"buy\" || r.side === \"sell\" ? \"\" : \" \u00b7 side not stated\")", "\"\""],
    ["the glyph's title back to the bare words", "js", "' title=\"Side not stated; not in the dollars\"'", "' title=\"Side not stated\"'"],
  ];
  for (const [name, kind, from, to] of feedPlants) {
    const src = kind === "css" ? CSS : JS;
    ok(src.split(from).length === 2, "the planted build changes the " + kind + " exactly once: " + name);
    const problems = await feedProbe(browser, kind === "css" ? { css: src.replace(from, to) } : { js: src.replace(from, to) }).catch((e) => ["threw: " + String(e.message).split("\n")[0]]);
    ok(problems.length > 0, "PLANTED WRONG BUILD CAUGHT: " + name + " (first: " + problems[0] + ")");
  }
}


await browser.close();
console.log(`✓ flows-political-render: ${checks} assertions — the Political page in Chromium against a synthetic payload of the real shape, no server: no page scroll, no clipped cell and every dialog inside the viewport at 1440x820, 1024x768 and 390x844 in every tab, view and panel; tile areas equal to the square roots of disclosed dollars and to filers; states, rings and bounds equal to independent sums with no firm reduction anywhere; the strip's blind window; Flows context read from the card with dashes and reasons, a failure and a Retry; the keyboard; 44 px targets; reduced motion; the stamp in TRT; the page's pure functions equal to the leaf's; no colour literal, no forbidden word, no hyphen minus; the page with the orb mounted and the Ask dock open or closed at 1920, 1440, 1180 and 390 px, laid out by its own width with nothing cut and nothing under the orb; and ${MUTANTS.length + LAYOUT_MUTANTS.length} planted wrong builds that each fail`);
