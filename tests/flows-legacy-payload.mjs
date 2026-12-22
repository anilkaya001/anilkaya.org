import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, walking } from "./lib/browser.mjs";
import { startWorker, FLOWS_PASSWORD, FLOWS_TEST_USER } from "./worker-server.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = "shot-token-aaaaaaaaaaaaaaaaaaaaaa";
const server = await startWorker({ extraVars: [`FLOWS_INGEST_TOKEN:${TOKEN}`] });
const url = (p) => server.baseURL + p;

const legacyCard = JSON.parse(
  fs.readFileSync(path.join(HERE, "fixtures-flows-v1-card.json"), "utf8"));
legacyCard.generatedAt = new Date().toISOString();
if (legacyCard.v !== 1) throw new Error(`fixture drifted: expected a v1 card, got v${legacyCard.v}`);

const legacyBoard = {
  side: "long", generatedAt: new Date().toISOString(), sessionDate: "2026-08-25",
  status: "ok", universe: 264, enriched: 60,
  rows: [
    { t: "INTC", r: 1, s: 84, cnv: 79, px: 87.26, chg: 0.012, purity: 0.006,
      gRegime: "short", gFlipDist: -0.1087, netPrem: -1.3e7,
      fam: { F: -73, P: -78, D: -69, V: 0, O: 53 } },
    { t: "GOOG", r: 2, s: 65, cnv: 79, px: 344.59, chg: -0.004, purity: 0.031,
      gRegime: "short", gFlipDist: -0.2831, netPrem: 1.1e7,
      fam: { F: 16, P: 53, D: 35, V: 0, O: -22 } },
  ],
};

const post = (key, body) => fetch(url("/api/flows/ingest?key=" + encodeURIComponent(key)), {
  method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + TOKEN },
  body: JSON.stringify(body),
});
await post("board:long", legacyBoard);
await post("card:INTC", legacyCard);
{
  const { signFlowsSession } = await import("../shared/flows-auth.js");
  const { SESSION_SECRET } = await import("./worker-server.mjs");
  const cookie = { Cookie: "flows_session=" + await signFlowsSession(FLOWS_TEST_USER, SESSION_SECRET, 600, "1") };
  const bars = await fetch(url("/api/flows/bars?t=INTC&tf=1d"), { headers: cookie });
  const barsCode = (await bars.json().catch(() => ({}))).error?.code;
  if (bars.status !== 503 || barsCode !== "chain_unconfigured") {
    throw new Error("the price chart's feed read is answered 503 chain_unconfigured in a world with no feed key, " +
      "the one failed load this suite expects: got " + bars.status + " " + barsCode);
  }
  const served = await fetch(url("/api/flows/board?side=long"), { headers: cookie });
  const body = await served.json();
  if (body.rows.length !== 2) throw new Error("the legacy board is served whole");
  if (served.headers.get("x-fresh-session") !== "2026-08-25" || served.headers.get("x-fresh-class") !== "nightly" ||
      !served.headers.get("x-fresh-read-at")) {
    throw new Error("a legacy payload that predates the fresh envelope still gets its X-Fresh-* headers, derived from " +
      "sessionDate and generatedAt: " + JSON.stringify(Object.fromEntries(served.headers)));
  }
}

const browser = await launch(walking());
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const NO_FEED = "/api/flows/bars";
const noFeed = (status, at) => status === 503 && typeof at === "string" && at !== "" && new URL(at).pathname === NO_FEED;
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const at = m.location() && m.location().url;
  if (/status of 503\b/.test(m.text()) && noFeed(503, at)) return;
  errors.push("console: " + m.text() + (at ? " @ " + new URL(at).pathname : ""));
});
page.on("response", (r) => { if (r.status() >= 400 && !noFeed(r.status(), r.url())) errors.push("response: " + r.status() + " " + new URL(r.url()).pathname); });

await page.goto(url("/flows/"), { waitUntil: "networkidle" });
await page.fill("#u", FLOWS_TEST_USER);
await page.fill("#p", FLOWS_PASSWORD);
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle" }), page.click(".flows-submit")]);

const ROW = "#bdBody .lx-tb .lx-tr";
const boardRows = () => page.evaluate(() => [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].map((tr) => {
  const at = (k) => { const c = tr.querySelector('.lx-tc[data-k="' + k + '"]'); return c ? { text: c.innerText.replace(/\s+/g, " ").trim(), title: c.title } : null; }, go = tr.querySelector(".lx-go");
  return { t: tr.querySelector(".lx-tk").textContent, link: go.tagName === "A" ? go.getAttribute("href") : null, aria: go.getAttribute("aria-label"), fm: at("fm"), ag: at("ag"), mv: at("mv"), cells: [...tr.querySelectorAll(".lx-tc")].map((c) => c.innerText.replace(/\s+/g, " ").trim()) };
}));
const boardWords = () => page.evaluate(() => ({ title: document.getElementById("bdHeroT").textContent, status: document.getElementById("bdStatus").textContent, badge: (document.querySelector('[data-rail-count="long"]') || { textContent: "" }).textContent, all: document.getElementById("bd").innerText }));
const boardState = () => page.evaluate(() => { const b = document.getElementById("bdBody"), t = document.getElementById("bdHeroT"); return b ? { at: location.pathname, state: b.dataset.state, says: t && t.textContent, holds: b.innerHTML.slice(0, 300) } : { at: location.pathname, title: document.title }; });
const openBoard = async (query = "") => { await page.goto(url("/flows/long/" + query), { waitUntil: "networkidle" }); await page.waitForSelector(ROW).catch(async () => { const held = await Promise.race([boardState(), new Promise((done) => setTimeout(done, 5000, { page: "gives no answer" }))]); throw new Error("the board draws no row from a legacy payload: " + JSON.stringify({ errors, ...held })); }); };

await openBoard();
const v1Rows = await boardRows();
await page.setViewportSize({ width: 2560, height: 1440 });
await page.waitForSelector('#bdBody .lx-tb [data-k="ag"]');
const v1Wide = await boardRows();
const v1Words = await boardWords();
await page.setViewportSize({ width: 1280, height: 1000 });

await openBoard("?sort=purity&dir=desc&view=map");
const oldLink = { rows: await boardRows(), search: await page.evaluate(() => location.search), sorted: await page.evaluate(() => [...document.querySelectorAll("#bdBody [role=columnheader]")].filter((th) => th.hasAttribute("aria-sort")).length) };

const readFams = () => page.evaluate(() => [...document.querySelectorAll("#m-signal .ft-fam")].map((row) => {
  const v = row.querySelector(".ft-fam-v").textContent.trim();
  const fill = row.querySelector(".ft-fam-f");
  return { k: row.dataset.fam, v: v.startsWith("\u2014") ? "\u2014" : v, note: row.querySelector(".ft-fam-l").textContent,
    gauge: row.querySelector(".ft-fam-t").classList.contains("is-meter"), width: fill ? getComputedStyle(fill).width : "0px" };
}));
const signalNotes = () => page.evaluate(() => {
  const b = document.querySelector("#m-signal .ui-mod-h .ui-info");
  if (!b) return "";
  window.FlowsUI.openInfo(b);
  const t = document.getElementById("fxPop").innerText;
  window.FlowsUI.closeInfo();
  const reasons = [...document.querySelectorAll("#m-signal .ft-fam .ui-state")].map((n) => { window.FlowsUI.openInfo(n); const r = document.getElementById("fxPop").innerText; window.FlowsUI.closeInfo(); return r; }).join("\n");
  return t + "\n" + reasons;
});

await page.goto(url("/flows/ticker/?t=INTC&s=signal&from=long"), { waitUntil: "load" });
await page.waitForFunction(() => document.getElementById("ftStatus") && document.getElementById("ftStatus").textContent !== "Loading the name…");
await page.evaluate(() => { const g = document.getElementById("ftGrid"), l = document.querySelector("#ftDock .ft-dock-a"); if (g && g.hidden && l) { l.click(); window.scrollTo(0, 0); } });
await page.waitForSelector("#m-signal .ft-fam");
const fam = await readFams();

const V_O_NOTE = "volatility and quality readings became";
const QUALITY_NOTE = "not published on this card";
const legacyNote = (await signalNotes()).includes(V_O_NOTE);

const bad = await page.evaluate(() => [...document.querySelectorAll("#m-signal .ft-fam-f")]
  .map((i) => getComputedStyle(i).width).filter((w) => w.startsWith("-")));

const currentCard = JSON.parse(JSON.stringify(legacyCard));
currentCard.v = 2;
currentCard.ticker = "CURR";
currentCard.fam = { F: -73, P: -78, D: -69, V: 59, O: 71 };
currentCard.weights = { F: 2.1, P: 0.9, D: 0.8 };
currentCard.conv = { agreement: 1, breadth: 3, coverage: 1, gate: 1.42 };
const currentBoard = JSON.parse(JSON.stringify(legacyBoard));
currentBoard.v = 2;

currentBoard.rows = [{ ...legacyBoard.rows[0], t: "CURR", fam: currentCard.fam, agr: 2, bth: 3 }];

currentBoard.cleared = 5;
currentBoard.shed = 4;
await post("board:long", currentBoard);
await post("card:CURR", currentCard);

await page.goto(url("/flows/ticker/?t=CURR&s=signal&from=long"), { waitUntil: "load" });
await page.waitForFunction(() => document.getElementById("ftStatus") && document.getElementById("ftStatus").textContent !== "Loading the name…");
await page.evaluate(() => { const g = document.getElementById("ftGrid"), l = document.querySelector("#ftDock .ft-dock-a"); if (g && g.hidden && l) { l.click(); window.scrollTo(0, 0); } });
await page.waitForSelector("#m-signal .ft-fam");
const famV2 = await readFams();
const v2 = (k) => famV2.find((f) => f.k === k);
const px = (w) => parseFloat(w) || 0;

const notesOnV2 = await signalNotes();
const legacyNoteOnV2 = notesOnV2.includes(V_O_NOTE);

const qualityNoteOnV2 = notesOnV2.includes(QUALITY_NOTE);

const withDeep = JSON.parse(JSON.stringify(currentBoard));
withDeep.deep = 1;
withDeep.rows = [
  { ...currentBoard.rows[0], t: "DEEPR", dp: 1, nw: true, dr: null },
  { ...currentBoard.rows[0], t: "FLATR", nw: false, dr: 3 },
];
await post("board:long", withDeep);
await openBoard();
const v2Rows = await boardRows(), v2Words = await boardWords();

const cold = JSON.parse(JSON.stringify(currentBoard));
cold.rows = [{ ...currentBoard.rows[0], t: "COLDR", nw: null, r0: null, dr: null }];
await post("board:long", cold);
await openBoard();
const coldRows = await boardRows();

const assertions = [

  [v2Rows.length === 2 && v2Rows.every((r) => r.link === "/flows/ticker/?t=" + r.t),
   `every row opens its name's own page, stamped or not: each name has one (${v2Rows.map((r) => r.link).join(" ")})`],
  [v2Rows[0].mv && v2Rows[0].mv.text === "New" && v2Rows[1].mv.text === "\u25b23" && /Moved 3 places up/.test(v2Rows[1].mv.title),
   `a board that knows the session before marks a new name and a moved one (${v2Rows.map((r) => r.mv && r.mv.text).join(" ")})`],
  [coldRows.length === 1 && coldRows[0].mv === null,
   "a board with no earlier one to compare draws no mark and no column for one"],
  [fam.find((f) => f.k === "V").v === "—", "V is withheld on a v1 card"],
  [fam.find((f) => f.k === "O").v === "—", "O is withheld on a v1 card"],
  [fam.find((f) => f.k === "F").v === "−73", "F still renders, because its meaning did not change"],
  [legacyNote, "and the card says why, in the V/O note specifically"],
  [bad.length === 0, "no negative bar widths"],
  [v1Rows.every((r) => /Quality not scored, Volatility not scored$/.test(r.fm.title)) && /^Flow \u221273, Positioning \u221278, Path \u221269,/.test(v1Rows[0].fm.title),
   `a v1 board keeps the three measures whose meaning held and withholds the two that moved (${v1Rows[0].fm.title})`],
  [/Quality 71, Volatility 59$/.test(v2Rows[0].fm.title), `a v2 board says all five (${v2Rows[0].fm.title})`],
  [v1Rows.every((r) => !r.cells.some((c) => /^[+\u2212]?0(?:\.0+)?%?$/.test(c))), "and no cell on the v1 board prints a bare zero where a field is absent"],
  [v1Wide[0].ag.text === "79", `a v1 board still prints its agreement on a wide screen (got "${v1Wide[0].ag.text}")`],
  [v1Rows.concat(v1Wide, v2Rows, coldRows).every((r) => !/undefined|null|NaN|purity|conviction/i.test(r.aria + r.cells.join(" "))) && !/undefined|null|NaN|purity|conviction/i.test(v1Words.all + v2Words.all),
   "no row, label or heading names a retired measure or prints a value it was never given"],
  [oldLink.search === "" && oldLink.sorted === 0 && oldLink.rows.map((r) => r.t).join() === "INTC,GOOG",
   `a link that names a retired column opens the board in its published order, marks no heading, and is dropped from the address (${oldLink.rows.map((r) => r.t).join()} "${oldLink.search}")`],

  [v2("V").v === "59" && v2("O").v === "71", "a v2 card publishes both gauges"],
  [v2("V").gauge && v2("O").gauge, "and draws them as gauges, not signed axes"],
  [px(v2("V").width) > 10 && px(v2("O").width) > 10,
    `with real width (V ${v2("V").width}, O ${v2("O").width})`],
  [!legacyNoteOnV2, "and without the V/O legacy explanation, which is a v1 fact"],
  [qualityNoteOnV2,
    "while a field NEWER than this fixture is named as unpublished rather than " +
    "drawn as zero: zero is the best possible reading of both quality axes once " +
    "oriented, so imputing it would reward a name for having no data"],
  [v2("F").v === "−73", "signed axes are unaffected by the version"],

  [v2Words.title === "The strongest 2 of 5 names that lean bullish." && v2Words.badge === "5" && v2Words.status === v2Words.title,
   `the board says how many names past the threshold it could not hold, and the rail counts them all ("${v2Words.title}", ${v2Words.badge})`],
  [errors.length === 0, "no page errors: " + errors.join(" | ")],
];
let failed = 0;
for (const [passed, msg] of assertions) {
  if (!passed) {
    failed++;
    console.error("FAIL: " + msg);
    console.error("  families rendered: " +
      fam.map((f) => `${f.k}=${f.v}(${f.width})`).join(" ") +
      "  |  v2: " + famV2.map((f) => `${f.k}=${f.v}(${f.width})`).join(" "));
  }
}
console.log(failed
  ? `✗ flows-legacy: ${failed} of ${assertions.length} transitional assertions FAILED`
  : `✓ flows-legacy: ${assertions.length} assertions — both sides of the schema boundary — a v1 payload withholds every field whose meaning moved and says why, a v2 payload draws them`);
await browser.close();
await server.stop();
process.exit(failed ? 1 : 0);
