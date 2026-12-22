import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import * as FLOWS_PAGES from "../shared/flows-pages.js";
import { PRECLOSE } from "../shared/flows-preclose.js";
import { sessionClose } from "../shared/flows-freshness.js";
import { FAKE_PRECLOSE } from "../scripts/flows-nightly/fixtures.mjs";
import * as CALIB from "../scripts/flows-legs/calibration.mjs";
import { CARDED_FUNDS } from "../scripts/flows-legs/preclose.mjs";
import { QUANT_PIPELINE_LINES } from "../scripts/flows-quant-pipeline.mjs";
import { sliceFromSummary } from "../shared/flows-quant-card.js";
import { readBands } from "../shared/flows-quant-bands.js";
import { smileGate } from "../shared/flows-gate.js";
import { DRY_NOW } from "./lib/nightly-emit.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const SHOW = process.env.PCC_SHOW === "1", { INGEST_CAP } = QUANT_PIPELINE_LINES;
const PART = (() => { const m = /^--part=(\d)\/(\d)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : null; })();
const runs = (i) => !PART || (PART[1] === 3 && PART[0] === i);
if (PART && PART[1] !== 3) throw new Error("this suite runs in three parts: --part=1/3, 2/3 or 3/3");

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "flows-pc-cards-"));
process.on("exit", () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {} });

function emit(root, name) {
  const dir = path.join(TMP, name);
  fs.mkdirSync(dir, { recursive: true });
  execFileSync(process.execPath, [path.join(root, "scripts/flows-pipeline.mjs"), "--dry-run", "--emit", dir + path.sep], {
    cwd: root,
    env: { ...process.env, FLOWS_EVENTRISK_NIGHTLY: "off", FLOWS_DRY_NOW: DRY_NOW, FLOWS_PRECLOSE: "cards", FLOWS_CURVE: "on", FLOWS_EXERCISE: "on" },
    stdio: ["ignore", "ignore", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
  return dir;
}

function plantedRoot(name, file, transforms) {
  const root = path.join(TMP, "root-" + name);
  fs.mkdirSync(root);
  for (const sub of ["scripts", "shared"]) fs.cpSync(path.join(ROOT, sub), path.join(root, sub), { recursive: true });
  fs.symlinkSync(path.join(ROOT, "tests"), path.join(root, "tests"));
  const target = path.join(root, file);
  let src = fs.readFileSync(target, "utf8");
  for (const [from, to] of transforms) {
    const n = src.split(from).length - 1;
    if (n !== 1) throw new Error(`a planted build did not apply to ${file}: ${JSON.stringify(from.slice(0, 80))} matched ${n} times`);
    src = src.replace(from, to);
  }
  fs.writeFileSync(target, src);
  return root;
}

const readJson = (dir, file) => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));

function engines(dir) {
  const out = [];
  for (const file of fs.readdirSync(dir).sort()) {
    const m = /^-card-(?!x-)([A-Z0-9.]+)\.json$/.exec(file);
    if (!m) continue;
    const card = readJson(dir, file);
    let eng = card.engine || null;
    if (eng && eng.status === "split") eng = readJson(dir, "-card-x-" + card.ticker + ".json").engine || null;
    out.push({ t: m[1], card, eng });
  }
  return out;
}

const withoutQuotes = (eng) => {
  if (!eng) return eng;
  const { quotes, ...rest } = eng;
  return rest;
};

function cardsFaults(dir) {
  const out = [];
  const say = (c, m) => { if (!c) out.push(m); };
  const meta = readJson(dir, "-meta.json");
  const pc = meta.preclose || null;
  const session = meta.sessionDate;
  const closeMs = sessionClose(session);
  say(pc && pc.mode === "cards", "the run record says the cards were priced in cards mode");
  const all = engines(dir);
  const priced = all.filter((x) => x.eng);
  say(priced.length > 0, "the run carries engine blocks");
  const stamped = priced.filter((x) => x.eng.quotes && (x.eng.quotes.basis === "preclose" || x.eng.quotes.basis === "night"));
  say(stamped.length === priced.length, `EVERY ENGINE BLOCK SAYS WHICH QUOTES PRICED IT (${priced.length - stamped.length} of ${priced.length} say nothing)`);
  const pre = stamped.filter((x) => x.eng.quotes.basis === "preclose");
  const night = stamped.filter((x) => x.eng.quotes.basis === "night");
  say(pre.length > 0 && night.length > 0, "the run holds cards on both sets of quotes");
  const at = new Date(closeMs - FAKE_PRECLOSE.leadMin * 60000).toISOString();
  for (const x of pre) {
    const q = x.eng.quotes;
    say(q.at === at && q.before === FAKE_PRECLOSE.leadMin && Object.keys(q).length === 4, `${x.t}: the stamp names the snapshot's own read time, ${FAKE_PRECLOSE.leadMin} minutes before the close`);
    say(x.eng.spot === q.px, `${x.t}: THE BLOCK IS PRICED AGAINST THE SNAPSHOT'S OWN SPOT, the one its stamp names`);
    if (x.card.zeroGamma !== null && x.card.zeroGamma !== undefined && x.eng.zeroGamma) say(x.card.zeroGamma === x.eng.zeroGamma.px, `${x.t}: the card's own flip comes from the quotes its engine is priced on`);
  }
  for (const x of night) say(PRECLOSE.NIGHT_WHY.includes(x.eng.quotes.why), `${x.t}: a card on the night's quotes says why`);
  const isFund = (x) => x.card.depth === "fund" || x.card.depth === "index";
  const funds = priced.filter(isFund);
  say(funds.length === CARDED_FUNDS.length && funds.every((x) => CARDED_FUNDS.includes(x.t)), `the run prices the twelve carded funds (${funds.length})`);
  say(funds.filter((x) => pre.includes(x)).length >= 6, `THE FUNDS STAND ON THE QUOTES READ BEFORE THE CLOSE WHERE THEY WERE STORED (${funds.filter((x) => pre.includes(x)).length} of ${funds.length})`);
  for (const x of funds.filter((y) => night.includes(y))) say(["absent", "unusable", "thin"].includes(x.eng.quotes.why), `${x.t}: a fund on the night's quotes says what was wrong with the earlier ones`);
  if (pc && pc.cards) {
    say(pc.cards.preclose === pre.length && pc.cards.night === night.length, `THE RUN RECORD COUNTS THE CARDS AS THEY WERE PUBLISHED (${pc.cards.preclose}/${pc.cards.night} against ${pre.length}/${night.length})`);
    for (const why of PRECLOSE.NIGHT_WHY) say(pc.cards.why[why] === night.filter((x) => x.eng.quotes.why === why).length, `the run record counts the night's cards by reason: ${why}`);
    say(pc.names && pre.filter((x) => !isFund(x)).length === pc.names.used - (pc.names.failed || 0), "every name the comparison used is a card on the earlier quotes");
  } else say(false, "the run record carries the cards' count");
  const archive = fs.readdirSync(dir).find((f) => /^-ideas[-:]\d{4}-\d{2}-\d{2}\.json$/.test(f));
  const basisOf = new Map(stamped.map((x) => [x.t, x.eng.quotes.basis]));
  if (archive) {
    const rows = (readJson(dir, archive).rows || []).filter((r) => r && r.trial);
    say(rows.length > 0, "the night's trials are archived");
    for (const r of rows) say(r.trial.quotes === basisOf.get(r.t), `${r.t}: THE ARCHIVED TRIAL KEEPS THE QUOTES IT WAS FILLED AT`);
  } else say(false, "the run archives its trials");
  return out;
}

function curveFaults(dir) {
  const out = [];
  const say = (c, m) => { if (!c) out.push(m); };
  const told = readJson(dir, "-meta.json").curves || null, all = engines(dir).filter((x) => x.eng && Array.isArray(x.eng.expiries));
  const rows = all.flatMap((x) => x.eng.expiries.map((e) => ({ x, e }))).filter(({ e }) => e.smile);
  const names = rows.filter(({ x }) => !["fund", "index"].includes(x.card.depth)), curves = rows.filter(({ e }) => e.smile.method === "curve");
  say(told && told.failed === 0 && told.expiries === names.length && told.curve === names.filter(({ e }) => e.smile.method === "curve" && e.smile.bent !== true).length, `THE RUN RECORD COUNTS THE CURVES AS THEY WERE PUBLISHED, and a slice with a bent wing as none (${told && told.curve} of ${told && told.expiries} against ${names.length})`);
  say(curves.length >= 10 && curves.every(({ e }) => { const s = sliceFromSummary(e); return s && s.method === "curve" && smileGate(e.smile).sound; }), `each published curve is read back as a curve and passes the gate (${curves.length})`);
  say(told && told.quoted > 0 && told.inside[2] >= 0.9, "the median expiry with twenty two-sided quotes or more has nine in ten of them inside");
  say(all.every(({ eng }) => eng.assumptions.early === "priced"), "every card says its quotes were read less the right to exercise early");
  say(rows.every(({ e }) => e.bands === undefined || readBands(e.bands).length > 0) && rows.filter(({ e }) => e.bands).length > 0.8 * rows.length, "the quotes each curve is drawn beside are on the card");
  for (const x of all) say(fs.statSync(path.join(dir, "-card-" + x.t + ".json")).size <= INGEST_CAP, `${x.t}: the card fits the door`);
  return out;
}

function recordFaults(C) {
  const out = [];
  const say = (c, m) => { if (!c) out.push(m); };
  const block = (quotes) => ({
    spot: 100, ideas: ["S1"], ...(quotes ? { quotes } : {}),
    structures: [{ id: "S1", family: "long-call", expiry: "2026-12-18", dte: 9, price: { fill: 2.5, mid: 2.4, natural: 2.6 }, prob: {}, ev: {}, legs: [{ type: "C", k: 105, side: 1, qty: 1, expiry: "2026-12-18" }] }],
  });
  const pre = C.ideaRecord(block({ basis: "preclose", at: "2026-12-08T20:45:00.000Z", px: 100, before: 15 }), "SYX001");
  const night = C.ideaRecord(block({ basis: "night", why: "thin" }), "SYX001");
  const none = C.ideaRecord(block(null), "SYX001");
  say(pre && pre.quotes === "preclose", "a trial priced before the close says so");
  say(night && night.quotes === "night", "a trial priced on the night's quotes says so");
  say(none && !("quotes" in none), "a block with no stamp leaves the trial as it always was");
  say(C.ideaRecord(block({ basis: "later" }), "SYX001") && !("quotes" in C.ideaRecord(block({ basis: "later" }), "SYX001")), "and a basis it does not know is not copied");
  return out;
}

let CARDS = null;
if (runs(0)) {
  eq(recordFaults(CALIB), [], "the trial record keeps its quote basis");
  const CALIB_PATH = "scripts/flows-legs/calibration.mjs";
  for (const [title, transforms] of [
    ["the trial drops its basis", [["    ...(block.quotes && (block.quotes.basis === \"preclose\" || block.quotes.basis === \"night\") ? { quotes: block.quotes.basis } : {}),\n", ""]]],
    ["any basis copied", [["block.quotes && (block.quotes.basis === \"preclose\" || block.quotes.basis === \"night\")", "block.quotes"]]],
  ]) {
    const found = recordFaults(await loadMutated(CALIB_PATH, transforms));
    if (SHOW) console.log(`  ${title}: ${found[0] || "none"}`);
    ok(found.length > 0, `PLANTED, the trial record: ${title}; the record's battery fails it`);
  }
  CARDS = emit(ROOT, "cards");
  const faults = cardsFaults(CARDS);
  if (faults.length) console.log(faults.slice(0, 12).join("\n"));
  eq(faults, [], "the cards-mode run prices each card on the earlier quotes where it can and says which quotes every card stands on");
  eq(curveFaults(CARDS), [], "and with the quoted curves and early exercise on, as the workflow sets them, each card carries the curves the run record counts");
}

const PLANTS = [
  ["the card stage keeps the night's block in cards mode", "scripts/flows-nightly/sections/cards.mjs",
    [["let picked = pickEngine({ mode: quoteMode, night, pre, stamp: earlyStamp, why: nightWhy });", "let picked = pickEngine({ mode: \"shadow\", night, pre, stamp: earlyStamp, why: nightWhy });"]]],
  ["the funds' blocks left unstamped", "scripts/flows-nightly/sections/focus.mjs",
    [["return QP.attachEngine(card, stamp ? stamp(block, held) : block);", "return QP.attachEngine(card, block);"]]],
];
for (const [i, [title, file, transforms]] of PLANTS.entries()) {
  if (!runs(i + 1)) continue;
  const dir = emit(plantedRoot(title.replace(/[^a-z]+/gi, "-"), file, transforms), "planted-" + title.replace(/[^a-z]+/gi, "-"));
  const found = cardsFaults(dir);
  if (SHOW) console.log(`  ${title}: ${found.length} failed; first: ${found[0] || "none"}`);
  ok(found.length > 0, `PLANTED, the nightly: ${title}; the cards-mode battery fails it`);
}

if (runs(0)) {
  const pricedCards = engines(CARDS).filter((x) => x.eng && Array.isArray(x.eng.ideas) && x.eng.ideas.length);
  const preCard = pricedCards.find((x) => x.eng.quotes && x.eng.quotes.basis === "preclose");
  const thinCard = pricedCards.find((x) => x.eng.quotes && x.eng.quotes.basis === "night" && x.eng.quotes.why === "thin");
  ok(preCard && thinCard, "the run holds a priced card on each basis to read on the page");
  const shadowCard = { t: thinCard.t, card: { ...thinCard.card, engine: withoutQuotes(thinCard.eng) }, eng: withoutQuotes(thinCard.eng) };
  const trt = (iso) => { const d = new Date(Date.parse(iso) + 3 * 3600000); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
  const dated = (iso) => new Date(Date.parse(iso)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const WANT = [
    [preCard, `read ${dated(preCard.eng.quotes.at)} ${trt(preCard.eng.quotes.at)} TRT · ${preCard.eng.quotes.before} min before the close · spot ${preCard.eng.quotes.px.toFixed(2)}`],
    [thinCard, "read after the close · under half of its contracts were quoted before the close"],
    [shadowCard, "read after the close"],
  ];

  const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain" };
  const SRC_PATH = "/assets/js/flows-ticker.js";
  const SRC = fs.readFileSync(path.join(ROOT, SRC_PATH), "utf8");
  const NOW = Date.parse("2026-08-25T12:00:00Z");
  const PAGE_HTML = FLOWS_PAGES.tickerPage({ username: "test", now: NOW });
  const browser = await chromium.launch();

  async function quotesFact(x, src = null) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    const body = { card: x.card, "card-x": { status: "absent" }, hist: { status: "absent" }, tape: { status: "pending" }, events: { status: "pending", rows: [] },
      summary: { status: "quiet", scope: x.t, summary: null, ideas: [], tier: "priced", code: null, why: "x" } };
    await page.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.pathname === SRC_PATH && src) return route.fulfill({ contentType: "text/javascript", body: src });
      if (u.pathname.startsWith("/assets/")) {
        const f = path.join(ROOT, u.pathname);
        if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
        return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
      }
      if (u.pathname.startsWith("/api/flows/")) {
        const key = u.pathname.slice("/api/flows/".length);
        return route.fulfill({ contentType: "application/json", body: JSON.stringify(body[key] === undefined ? { status: "pending" } : body[key]) });
      }
      if (u.pathname.startsWith("/flows/ticker")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: PAGE_HTML });
      return route.fulfill({ status: 404, body: "" });
    });
    await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" }));
    await page.goto("https://example.test/flows/ticker/?t=" + x.t);
    const button = page.locator(".ft-idea[data-structure] [data-info]").first();
    await button.waitFor({ state: "attached", timeout: 20000 });
    await button.evaluate((b) => b.click());
    await page.waitForFunction(() => [...document.querySelectorAll("#fxPopB dl dt")].some((dt) => dt.textContent === "Price"), null, { timeout: 10000 });
    const said = await page.evaluate(() => {
      const dt = [...document.querySelectorAll("#fxPopB dl dt")].find((d) => d.textContent === "Quotes");
      return dt && dt.nextElementSibling ? dt.nextElementSibling.textContent : null;
    });
    await ctx.close();
    return { said, errors };
}

const pageFaults = async (src = null) => {
  const out = [];
  for (const [x, want] of WANT) {
    const got = await quotesFact(x, src);
    if (got.errors.length) out.push(`${x.t}: the page threw ${got.errors[0]}`);
    if (got.said !== want) out.push(`${x.t}: the idea's details say "${got.said}" where they should say "${want}"`);
  }
  return out;
};

eq(await pageFaults(), [], "EACH IDEA'S DETAILS SAY WHEN ITS QUOTES WERE READ, in TRT, and against what price; a card on the night's quotes says why");
const replace = (from, to) => {
  const n = SRC.split(from).length - 1;
  if (n !== 1) throw new Error(`a planted page build did not apply: ${from} matched ${n} times`);
  return SRC.replace(from, to);
};
for (const [title, src] of [
  ["the stamp never read", replace("const q = eng && eng.quotes;", "const q = null;")],
  ["the read time printed in UTC", replace("\" \" + F.time(q.at)", "\" \" + String(q.at).slice(11, 16)")],
  ["the day of the read left out", replace("F.day(String(q.at).slice(0, 10)) + \" \" + F.time(q.at)", "F.time(q.at)")],
  ["the reason left out", replace("return \"read after the close\" + SEP + NIGHT_SAID[q.why];", "return \"read after the close\";")],
]) {
  const found = await pageFaults(src);
  if (SHOW) console.log(`  ${title}: ${found[0] || "none"}`);
  ok(found.length > 0, `PLANTED, the page: ${title}; the page check fails it`);
}
await browser.close();
}

console.log(`flows-preclose-cards${PART ? " part " + (PART[0] + 1) + "/3" : ""}: ${checks} checks` + (runs(0) ? ", the cards-mode run held, four planted page builds and two planted trial records each failed" : "") + (PART && PART[0] > 0 ? ", the planted nightly failed" : "") + (!PART ? ", and both planted nightlies failed" : ""));
