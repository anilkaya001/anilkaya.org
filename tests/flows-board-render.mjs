import assert from "node:assert/strict";
import { chromium } from "playwright";
import { signSession } from "../shared/session.js";
import { startWorker, SESSION_SECRET, FLOWS_TEST_USER } from "./worker-server.mjs";
import { boardShift, moved, SHIFT_VIEWS } from "./board-shift.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const TOKEN = "board-token-aaaaaaaa";
const server = await startWorker({ extraVars: [`FLOWS_INGEST_TOKEN:${TOKEN}`] });
const url = (p) => server.baseURL + p;
const token = await signSession(
  { sub: FLOWS_TEST_USER, aud: "flows", epoch: "1", exp: Date.now() + 600000 }, SESSION_SECRET);
const put = (key, bodyObj) => fetch(url("/api/flows/ingest?key=" + encodeURIComponent(key)), {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer " + TOKEN },
  body: JSON.stringify(bodyObj),
});

const TICKERS = ["NVDA", "NVAX", "AAPL", "AMD", "MSFT", "GOOG", "INTC", "TSLA"];
const SECTORS = ["Technology", "Healthcare", "Technology", "Technology", "Technology",
  "Communication Services", "Technology", "Consumer Cyclical"];

const boardRow = (t, i, warm) => ({
  t, r: i + 1, s: 90 - i * 7, cnv: 80 - i * 3,
  px: 100 + i, chg: 0.01, purity: 0.02, sector: SECTORS[i],
  gRegime: i % 2 ? "short" : "long", gFlipDist: -0.1 - i / 100,
  netPrem: (i % 2 ? -1 : 1) * (1e7 - i * 1e5),
  fam: { F: 10, P: 20, D: 30, V: 40, O: 50 },

  edte: 20 + i,

  ...(warm ? { dr: 5 - i, nw: i === 0 } : {}),
});

const board = (side, warm) => ({
  side, generatedAt: new Date().toISOString(), sessionDate: "2026-09-03",
  status: "ok", universe: 264, enriched: 60,
  rows: TICKERS.map((t, i) => boardRow(t, i, warm)),
});

await put("board:long", board("long", true));
await put("board:short", board("short", false));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.context().addCookies([
  { name: "flows_session", value: token, url: server.baseURL }]);

const ROWS = "#flowsBody .bd-row[data-flip]";
const readInfo = async (selector) => {
  await page.click(selector);
  await page.waitForSelector("#fxPop:popover-open");
  const text = await page.$eval("#fxPop", (el) => el.innerText);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#fxPop:popover-open"));
  return text;
};

await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await page.waitForSelector(ROWS);

const uiShape = await page.evaluate(() => {
  const U = window.FlowsUI;
  if (!U) return null;
  return { segmented: typeof U.segmented, infoButton: typeof U.infoButton, gaugeChip: typeof U.gaugeChip, mount: typeof (U.chart && U.chart.mount) };
});
ok(uiShape !== null,
   "window.FlowsUI is defined on /flows/long/ — the board reads it at module scope and every control " +
   "below is downstream of this one fact, so it is asserted first and on its own: an undefined library " +
   "is a missing script tag, while a missing #fbQ could be any of a dozen things");
eq(uiShape && uiShape.segmented, "function", "FlowsUI.segmented is callable — the List | Map switch is built from it");
eq(uiShape && uiShape.infoButton, "function", "FlowsUI.infoButton is callable — every sentence the board used to paint lives behind one");
eq(uiShape && uiShape.gaugeChip, "function", "FlowsUI.gaugeChip is callable — the summary track is built from it");
eq(uiShape && uiShape.mount, "function", "FlowsUI.chart.mount is callable — the board map draws through it");

const controls = await page.evaluate(() => {
  const tools = document.querySelector("#bdTools");
  const q = document.querySelector("#fbQ");
  const s = document.querySelector("#fbSort");
  const c = document.querySelector(".fb-count");
  return {
    tools: !!tools,
    q: !!q, s: !!s, c: !!c,
    inTools: !!(tools && q && s && tools.contains(q) && tools.contains(s)),
    qSize: q ? parseFloat(getComputedStyle(q).fontSize) : 0,
    countHidden: c ? c.hidden : null,
    countRole: c ? c.getAttribute("role") : null,
    options: s ? Array.from(s.options).map((o) => o.value) : null,
  };
});

ok(controls.tools,
   "the board's control row is in the DOM on /flows/long/ — this is the assertion whose absence once let " +
   "~130 lines of finished code ship dead on the two busiest routes in the section");
ok(controls.q, "the ticker filter #fbQ exists");
ok(controls.s, "the order select #fbSort exists");
ok(controls.c, "the match denominator .fb-count exists");
ok(controls.inTools,
   "both controls sit in the card's own wrapping tools row, where a native <select>'s widest option cannot " +
   "set the width of a flex parent — the defect that grew a horizontal scrollbar at 352px when the controls " +
   "were a flex child of the lede. The 320px measurement below is the proof");
ok(controls.qSize >= 13, `the filter's text is at least 13px on a fine pointer, the row size of the type scale (${controls.qSize}px)`);
{
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await touch.addCookies([{ name: "flows_session", value: token, url: server.baseURL }]);
  const phone = await touch.newPage();
  await phone.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  const size = await phone.evaluate(() => { const q = document.getElementById("fbQ"); return q ? parseFloat(getComputedStyle(q).fontSize) : null; });
  ok(size !== null && size >= 16, `and at least 16px on a touch screen, so iOS never zooms into it (${size}px)`);
  await touch.close();
}

eq(controls.countHidden, true,
   "with no filter typed the count is HIDDEN rather than reading “8 of 8” — a count of " +
   "everything against everything teaches the eye to skip the line on the session it matters");
eq(controls.countRole, "status",
   "the count carries role=status, so a filter that narrows to nothing is announced: that is " +
   "the case where no rows remain on screen to notice");

await page.fill("#fbQ", "NV");
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 2, ROWS);

const filtered = await page.evaluate((sel) => ({
  rows: document.querySelectorAll(sel).length,
  count: document.querySelector(".fb-count").textContent,
  hidden: document.querySelector(".fb-count").hidden,
}), ROWS);
eq(filtered.rows, 2, "typing NV leaves exactly the two names that begin NV (NVDA, NVAX)");
eq(filtered.hidden, false, "the count is shown once a filter is set");
ok(/\b2 of 8 names match\b/.test(filtered.count),
   "the count states the POPULATION the two came out of — “" + filtered.count + "”. Two rows " +
   "on their own are the same shape as a board with two names on it, and a list that " +
   "truncates without saying so reads as a population");
ok(filtered.count.includes("“NV”"),
   "the count echoes what was typed, in quotes, so the reader can see the filter that produced it");

await page.fill("#fbQ", "ZZZZ");
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 0, ROWS);
const none = await page.evaluate(() => {
  const msg = document.querySelector('#flowsBody [data-empty="filtered"]');
  return {
    count: document.querySelector(".fb-count").textContent,
    msg: msg ? msg.textContent : null,
    clear: !!(msg && msg.querySelector("button")),
  };
});
ok(/\b0 of 8 names match\b/.test(none.count),
   "a filter matching nothing reads “0 of 8” rather than going blank — the zero is MEASURED " +
   "(eight rows were tested and none matched), which is a different statement from a board " +
   "that published nothing");
ok(none.msg !== null && /No match/.test(none.msg) && none.clear,
   "the empty filter says No match and offers Clear beside it, so a typed filter is not read as an " +
   `outage and the way back is one tap (${none.msg})`);

await page.click('#flowsBody [data-empty="filtered"] button');
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 8, ROWS);
eq(await page.inputValue("#fbQ"), "", "Clear empties the field it answers for");
await page.fill("#fbQ", "ZZZZ");
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 0, ROWS);

const requestsBefore = [];
page.on("request", (r) => { if (/\/api\/flows\//.test(r.url())) requestsBefore.push(r.url()); });
await page.fill("#fbQ", "");
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 8, ROWS);
const restored = await page.evaluate((sel) => ({
  rows: document.querySelectorAll(sel).length,
  hidden: document.querySelector(".fb-count").hidden,
}), ROWS);
eq(restored.rows, 8, "clearing the field brings all eight names back");
eq(restored.hidden, true, "and the count goes silent again with no filter set");
eq(requestsBefore.length, 0,
   "clearing the filter spends NO network call — the rows never left memory, and a filter " +
   "that refetches is a filter that costs the reader a round trip per keystroke");

await page.fill("#fbQ", "HEALTH");
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 1, ROWS);
eq(await page.$eval(ROWS + " .bd-open", (a) => a.textContent), "NVAX",
   "a word of three letters or more also finds a sector — HEALTH leaves the one Healthcare name");
await page.fill("#fbQ", "");
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 8, ROWS);

const warmOptions = controls.options;
ok(warmOptions.includes("dr:desc"),
   "the warm board offers “climb since the previous board” — its rows carry dr");
ok(warmOptions.includes("nw:desc"),
   "and “new to this side first” — its rows carry nw");
ok(warmOptions.includes(""),
   "the published rank is offered, spelled by the empty value the way ?view=list is spelled by absence");

{
  const shape = await page.evaluate((sel) => {
    const rows = [...document.querySelectorAll(sel)];
    const head = [...document.querySelectorAll("#bdHead [role=columnheader]")];
    return {
      head: head.length,
      cells: rows.map((r) => r.querySelectorAll(":scope > [role=cell]").length),
      sectors: rows.map((r) => (r.querySelector(".bd-sg") || { getAttribute: () => null }).getAttribute("aria-label")),
      table: document.querySelector("#bdTable").getAttribute("role"),
      rowgroup: document.querySelector("#flowsBody").getAttribute("role"),
    };
  }, ROWS);
  eq(shape.table, "table", "the board is announced as a table");
  eq(shape.rowgroup, "rowgroup", "and its body as the rowgroup #flowsBody");
  ok(shape.cells.every((n) => n === shape.head),
     `every row has exactly as many cells as the header has columns (${shape.head}) — a row one cell ` +
     "short puts every heading one column off the value beneath it, silently");
  assert.deepEqual(shape.sectors, SECTORS,
    "each row carries its sector as a glyph whose accessible name is the sector itself"); checks++;
}

{
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#bdHead [data-col="siP"]')).display !== "none");
  const align = await page.evaluate(() => {
    const row = document.querySelector("#flowsBody .bd-row[data-flip]");
    const head = (k) => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector(`#bdHead [data-col="${k}"] .bd-hs`).firstChild);
      return range.getBoundingClientRect();
    };
    const cell = (k) => row.querySelector(`[data-col="${k}"]`).getBoundingClientRect();
    const right = ["cnv", "px", "netPrem", "hm", "ivr", "vrpP", "siP"].map((k) => [k, Math.abs(head(k).right - cell(k).right)]);
    const score = Math.abs(head("s").left - row.querySelector('[data-col="s"] .bd-v').getBoundingClientRect().left);
    const g = [...document.querySelectorAll('#flowsBody [data-col="g"] .bd-g')];
    const text = (regime) => [...new Set(g.filter((n) => n.dataset.regime === regime).map((n) => n.textContent))];
    return { right, score, long: text("long"), short: text("short") };
  });
  await page.setViewportSize({ width: 1280, height: 1000 });
  eq(align.right.length, 7, "all seven right-aligned columns are on screen at a desk width to be measured");
  for (const [k, off] of align.right) {
    ok(off <= 1.5,
       `the ${k} heading ends where its figures end (${off.toFixed(1)}px apart): a sort arrow that takes up room ` +
       "beside a right-aligned heading pushes it off the column it names");
  }
  ok(align.score <= 1.5,
     `and Score starts where its figures start (${align.score.toFixed(1)}px apart) rather than centring over a ` +
     "left-aligned column");
  ok(align.long.length === 1 && align.short.length === 1 && align.long[0] !== align.short[0],
     `the gamma regimes differ in their glyph and not only in hue (long ${align.long}, short ${align.short}), ` +
     "so a reader without colour still tells a damping book from an amplifying one");
  ok(/^\+/.test(align.long[0]) && /^\u2212/.test(align.short[0]), "positive gamma for long, a real minus for short");

  const stale = await page.evaluate(() => {
    const b = document.getElementById("bdStale");
    return b ? { kind: b.dataset.stale, inTitle: !!b.closest(".ui-mod-t"), state: b.dataset.state } : null;
  });
  ok(stale && stale.kind === "session" && stale.inTitle && stale.state === "stale",
     `a board whose session is weeks old wears the stale glyph in its title, stamped with WHICH outage it is (${JSON.stringify(stale)})`);
  const staleSaid = await readInfo("#bdStale");
  ok(/2026-09-03 session/.test(staleSaid), `and the glyph opens the sentence naming the aged session (${staleSaid.slice(0, 160)})`);
}

const keptSort = () => page.evaluate(() => { const m = /(?:^|; )fx_sort=([^;]*)/.exec(document.cookie); return m ? m[1] : null; });
{
  const sortState = () => page.evaluate(() => {
    const on = [...document.querySelectorAll("#bdHead [aria-sort]")]
      .filter((h) => h.getAttribute("aria-sort") !== "none").map((h) => h.dataset.col + ":" + h.getAttribute("aria-sort"));
    return { on, first: document.querySelector("#flowsBody .bd-row .bd-open").textContent, sel: document.querySelector("#fbSort").value };
  });
  await page.click('#bdHead [data-col="netPrem"] .bd-hs');
  const byPrem = await sortState();
  assert.deepEqual(byPrem.on, ["netPrem:descending"], "a header click sorts by that column and says so on the header"); checks++;
  eq(byPrem.first, "NVDA", "the largest net premium leads");
  eq(byPrem.sel, "netPrem:desc", "and the order menu follows the header, so the two controls never disagree");
  eq(await keptSort(), "netPrem:desc", "and the reader's choice is kept in a first-party cookie");
  await page.click('#bdHead [data-col="netPrem"] .bd-hs');
  eq((await sortState()).on[0], "netPrem:ascending", "a second click reverses it");
  eq(await keptSort(), "netPrem:asc", "and the cookie follows");
  await page.click('#bdHead [data-col="netPrem"] .bd-hs');
  const back = await sortState();
  eq(await keptSort(), null, "a third click returns to the rank and clears the cookie");
  eq(back.on.length, 0, "a third click returns to the published rank, and no header claims a sort");
  eq(back.first, "NVDA", "with the rank-one name back on top");
  const heads = await page.evaluate(() => [...document.querySelectorAll("#bdHead .bd-hs")].map((b) => ({ say: b.firstChild.textContent, name: b.getAttribute("aria-label"), title: b.getAttribute("title"), col: b.parentNode.dataset.col })));
  ok(heads.length >= 4 && heads.every((x) => x.say && x.name.startsWith(x.say + ", ")), `every sort header is named by the word it shows, then its state (${JSON.stringify(heads.map((x) => x.name))})`);
  ok(heads.every((x) => !/Net call less net put|standard deviation/i.test(x.name)), "and no definition is part of a header's name");
  const prem = heads.find((x) => x.col === "netPrem");
  ok(prem && /Net call less net put/.test(prem.title || ""), "the long definition stays on the header as its title, so it is still its description");
  const premName = () => page.getAttribute('#bdHead [data-col="netPrem"] .bd-hs', "aria-label");
  eq(await premName(), "Premium, activate to sort", "the Premium header at rest says what pressing it does");
  await page.click('#bdHead [data-col="netPrem"] .bd-hs');
  eq(await premName(), "Premium, sorted descending, activate to reverse", "after one press it names the order and the next step");
  await page.click('#bdHead [data-col="netPrem"] .bd-hs');
  eq(await premName(), "Premium, sorted ascending, activate to return to the published rank", "after two it names the other order");
  await page.click('#bdHead [data-col="netPrem"] .bd-hs');
  eq(await premName(), "Premium, activate to sort", "and after three it is back at rest");
  eq(await page.$eval('#fbSort option[value="netPrem:desc"]', (o) => o.textContent), "Premium", "the Order menu calls the same column by the word its header shows");
}

{
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(160);
  const geo = () => page.evaluate(() => ({ sel: document.querySelector("#fbSort").offsetHeight, head: document.querySelector("#bdHead").getBoundingClientRect().top }));
  const adhoc = () => page.evaluate(() => { const o = document.querySelector('#fbSort option[data-adhoc="1"]'); return o ? o.textContent : null; });
  const chosen = () => page.evaluate(() => { const s = document.querySelector("#fbSort"); return s.options[s.selectedIndex].textContent; });
  const before = await geo();
  await page.click('#bdHead [data-col="hm"] .bd-hs');
  eq(await adhoc(), "Move, high to low", "a heading with no curated order names it by its short word, not its tooltip");
  ok((await chosen()).length < 30, "and the chosen order is short enough to keep the toolbar on one row");
  const after = await geo();
  ok(after.sel === before.sel && Math.abs(after.head - before.head) < 1, `so the toolbar does not wrap and the table does not move (${JSON.stringify(before)} then ${JSON.stringify(after)})`);
  await page.click('#bdHead [data-col="px"] .bd-hs');
  eq(await adhoc(), "Day change, high to low", "the Price heading is named for what it sorts by");
  await page.click('#bdHead [data-col="px"] .bd-hs');
  eq(await adhoc(), "Day change, low to high", "and a second press reverses it");
  await page.click('#bdHead [data-col="px"] .bd-hs');
  eq(await adhoc(), null, "and a third removes the temporary order");
  eq(await keptSort(), null, "with nothing kept");
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.waitForTimeout(160);
}

{
  await page.click('#bdHead [data-col="netPrem"] .bd-hs');
  eq(await keptSort(), "netPrem:desc", "the order is kept");
  for (const route of ["/flows/short/", "/flows/long/"]) {
    await page.goto(url(route), { waitUntil: "networkidle" });
    await page.waitForSelector(ROWS);
    eq(await page.$eval("#fbSort", (x) => x.value), "netPrem:desc", route + " opens in the order chosen on the other board");
    ok(/[?&]sort=netPrem&dir=desc/.test(await page.evaluate(() => location.search)), route + " writes it into its address");
  }
  await page.goto(url("/flows/long/?sort=t&dir=asc"), { waitUntil: "networkidle" });
  await page.waitForSelector(ROWS);
  eq(await page.$eval("#fbSort", (x) => x.value), "t:asc", "an address that names an order beats the kept one");
  eq(await keptSort(), "netPrem:desc", "and leaves the kept one alone");
  const setKept = (v) => page.evaluate((x) => { document.cookie = "fx_sort=" + x + "; Path=/flows"; }, v);
  for (const junk of ["dr:desc", ";;", "bogus:asc", "netPrem:sideways"]) {
    await setKept(junk);
    await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
    await page.waitForSelector(ROWS);
    const state = await page.evaluate(() => ({ on: document.querySelectorAll('#bdHead [aria-sort]:not([aria-sort="none"])').length, first: document.querySelector("#flowsBody .bd-row .bd-open").textContent }));
    ok(state.on === 0, "a kept value the board cannot use (" + junk + ") opens on the published rank");
  }
  await page.evaluate(() => { document.cookie = "fx_sort=; Path=/flows; Max-Age=0"; });
  eq(await keptSort(), null, "the cookie is cleared again for what follows");
}

await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
await page.waitForSelector(ROWS);
const coldOptions = await page.evaluate(() => {
  const s = document.querySelector("#fbSort");
  return s ? Array.from(s.options).map((o) => o.value) : null;
});
ok(coldOptions !== null, "the control row is built on /flows/short/ too, not only on long");
ok(!coldOptions.includes("dr:desc"),
   "the cold board does NOT offer the climb order — no row carries dr, and an option that " +
   "silently leaves the board in the published order is a control that lies about having done something");
ok(!coldOptions.includes("nw:desc"), "nor the new-to-this-side order, for the same reason");
ok(coldOptions.includes("s:desc") && coldOptions.includes("t:asc"),
   "the orders the payload CAN produce are still offered — the gate is per option, not a " +
   "blanket refusal to build the select");
eq(warmOptions.length - coldOptions.length, 2,
   "exactly two orders are withheld on a cold memory, so a future column that quietly stops " +
   "being offered fails here rather than disappearing");

await page.selectOption("#fbSort", "t:asc");
await page.waitForFunction(() =>
  document.querySelector("#flowsBody .bd-open") &&
  document.querySelector("#flowsBody .bd-open").textContent === "AAPL");
const ordered = await page.$$eval("#flowsBody .bd-open", (a) => a.map((x) => x.textContent));
const alphabetical = TICKERS.slice().sort();
assert.deepEqual(ordered, alphabetical,
  "choosing “Ticker” actually reorders the list — the select is wired and not merely rendered"); checks++;
eq(await keptSort(), "t:asc", "and that choice is kept too");
await page.evaluate(() => { document.cookie = "fx_sort=; Path=/flows; Max-Age=0"; });

await page.setViewportSize({ width: 320, height: 800 });
await page.waitForTimeout(160);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
ok(overflow <= 1,
   `no horizontal overflow at 320px with the controls present (measured ${overflow}px). This is ` +
   "the measurement the wrapping tools row exists for, and the one that regressed to 352px when the " +
   "controls were a flex child");

await page.setViewportSize({ width: 1280, height: 1000 });

await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await page.waitForSelector(ROWS);
const railFull = await page.evaluate(() => {
  const el = document.querySelector('[data-rail-count="long"]');
  const chip = [...document.querySelectorAll("#bdHero .ui-gchip")].find((c) => /Cleared/.test(c.textContent));
  return { text: el ? el.textContent : null, hidden: el ? el.hidden : null, chip: chip ? chip.querySelector(".ui-chip-v").textContent : null };
});
eq(railFull.text, "8",
   "the rail badge for this side is filled by the page — the nav is served with the slot empty " +
   "and hidden because filling it there would cost a D1 row read per page view for a number the " +
   "page is about to fetch anyway, so the controller holding the payload fills it. This board " +
   "publishes no `cleared`, so 8 here is also the FALLBACK arm");
eq(railFull.hidden, false, "and the slot is shown once it has a measurement in it");
eq(railFull.chip, railFull.text,
   "and the Cleared figure in the summary track is the same number as the badge: one population, one number");

await put("board:long", { side: "long", rows: [], generatedAt: null, status: "pending" });
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await page.waitForSelector(".bd-silent[data-empty]");
const railPending = await page.evaluate(() => {
  const el = document.querySelector('[data-rail-count="long"]');
  const p = document.querySelector(".bd-silent[data-empty]");
  return { text: el ? el.textContent : null, hidden: el ? el.hidden : null, kind: p.getAttribute("data-empty") };
});
const pendingSaid = await readInfo(".bd-silent[data-empty] [data-info]");
eq(railPending.kind, "pending",
   "the absent-row envelope is tagged PENDING — “not published yet” — and not “unavailable”, which means " +
   "“published, and this field is not on it”");
ok(/No board has been published for this side yet/.test(pendingSaid),
   "the pending payload reaches the branch that says no board has been published, read from the silence's " +
   "own disclosure where the sentence now lives");
eq(railPending.hidden, true,
   "the badge stays HIDDEN on a pending board. A pending payload has rows.length 0 by construction, so an " +
   "unguarded String(rows.length) would put a “0” in the rail beside a page saying the pipeline may never " +
   "have published — a confident count of a market nobody measured");
eq(railPending.text, "",
   "and the slot holds no text at all: a hidden element carrying “0” prints that zero the moment " +
   "anything disagrees about `hidden`");

await put("board:short", {
  ...board("short", false), rows: [], deadBand: 1, scored: 130, neutral: 124,
});
await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
await page.waitForSelector('.bd-silent[data-empty="quiet"]');
const railQuiet = await page.evaluate(() => {
  const el = document.querySelector('[data-rail-count="short"]');
  return { text: el ? el.textContent : null, hidden: el ? el.hidden : null };
});
const quietMsg = await readInfo('.bd-silent[data-empty="quiet"] [data-info]');
ok(/130 names were scored/.test(quietMsg),
   "the measured-empty payload reaches the quiet branch, the one silence of the four that is a " +
   "statement about the market rather than about the plumbing");
eq(railQuiet.text, "0",
   "a session that scored 130 names and placed none on this side badges “0”, because here the " +
   "zero IS the reading");
eq(railQuiet.hidden, false,
   "and that zero is VISIBLE: a rail that hides a measured emptiness collapses a quiet session " +
   "into an outage, the same error as the pending case with its sign reversed");

await put("board:long", {
  ...board("long", true), deadBand: 20, scored: 130, neutral: 118,
  cleared: 12, shed: 4,
});
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await page.waitForSelector(ROWS);
const capped = await page.evaluate((sel) => {
  const el = document.querySelector('[data-rail-count="long"]');
  return {
    text: el ? el.textContent : null,
    hidden: el ? el.hidden : null,
    rows: document.querySelectorAll(sel).length,
    status: document.getElementById("flowsStatus").textContent,
  };
}, ROWS);
eq(capped.rows, 8,
   "the page draws the eight rows the payload published, so it really is an excerpt of the " +
   "twelve names that payload says cleared the band");
eq(capped.text, "12",
   "and the rail badges TWELVE, the population the publisher measured, rather than the eight " +
   "this board had room for");
eq(capped.hidden, false, "shown, because there is a measured population behind it");

const said = /\((\d+) of (\d+) shown\)/.exec(capped.status);
ok(said, `the status line states the pool it is an excerpt of at all (${capped.status})`);
eq(said && said[2], capped.text,
   "the population in the sentence and the population in the badge are the SAME number — two elements " +
   "wording one quantity differently is how a reader concludes there are two quantities");
eq(said && said[1], String(capped.rows),
   "while the numerator in that sentence is the rows actually drawn");
const capInfo = await readInfo("#bdMod .ui-mod-h .ui-info");
ok(/Shown\s*8 of 12/.test(capInfo),
   `and the board's disclosure states the same excerpt as a fact, so a sighted reader gets it too (${capInfo.slice(0, 200)})`);
ok(!/95th pct/.test(capInfo) && !/ \u00b7 built /.test(capInfo) && !/inside the \u00b1/.test(capInfo),
   `the board's disclosure does not repeat its status line under Reading (${capInfo.slice(-260)})`);
ok(/Inside the band\s*118 of 130/.test(capInfo) && /Built\s/.test(capInfo) && /Scores are a ranked attention signal/.test(capInfo),
   `while the facts table and the reading sentence stay (${capInfo.slice(0, 400)})`);

await put("board:short", {
  ...board("short", false), rows: [], deadBand: 1, scored: 130, neutral: 130,
  cleared: 0, shed: 0,
});
await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
await page.waitForSelector('.bd-silent[data-empty="quiet"]');
const railZero = await page.evaluate(() => {
  const el = document.querySelector('[data-rail-count="short"]');
  return { text: el ? el.textContent : null, hidden: el ? el.hidden : null };
});
eq(railZero.text, "0",
   "a side that scored 130 names and cleared none of them badges the published “0”");
eq(railZero.hidden, false, "and it is visible, for the reason the fallback arm already gives");

const readSilence = async () => {
  const shape = await page.evaluate(() => {
    const p = document.querySelector(".bd-silent[data-empty]");
    if (!p) return null;
    const use = p.querySelector("svg use");
    const status = document.getElementById("flowsStatus");
    return {
      kind: p.getAttribute("data-empty"),
      glyph: use ? use.getAttribute("href") : null,
      word: (p.querySelector(".ui-silent-t") || {}).textContent || null,
      label: p.getAttribute("aria-label"),
      statusKind: status.getAttribute("data-empty"),
      tableHidden: document.getElementById("bdTable").hidden,
    };
  });
  shape.text = await readInfo(".bd-silent[data-empty] [data-info]");
  return shape;
};
const silences = {};

const waitSilence = () => page.waitForSelector(".bd-silent[data-empty]");

await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
await waitSilence();
silences.quiet = await readSilence();

await put("board:long", { side: "long", rows: [], generatedAt: null, status: "pending" });
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await waitSilence();
silences.pending = await readSilence();

await put("board:long", { side: "long", rows: [], generatedAt: null, status: "pending", reason: "read-failed" });
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await waitSilence();
silences.unreadable = await readSilence();

await put("board:long", { side: "long", generatedAt: new Date().toISOString(),
  sessionDate: "2026-09-03", status: "ok", rows: [] });
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await waitSilence();
silences.unavailable = await readSilence();

await page.route("**/api/flows/board*", (r) => r.abort());
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await waitSilence();
silences.failed = await readSilence();
await page.unroute("**/api/flows/board*");

const abortedAt = errors.findIndex((e) => /net::ERR_FAILED/.test(e));
ok(abortedAt >= 0, "the aborted board fetch was recorded as the request failure it is");
errors.splice(abortedAt, 1);
eq(errors.filter((e) => /net::ERR_FAILED/.test(e)).length, 0,
   "and it failed exactly once — the unroute took, so nothing after it is measured against a dead API");

const FOUR = ["quiet", "pending", "unreadable", "unavailable"];
for (const kind of FOUR) {
  eq(silences[kind].kind, kind, `the ${kind} fixture reaches the ${kind} branch and is tagged as such`);
  eq(silences[kind].statusKind, kind,
     `and the status line carries the same data-empty="${kind}", so the silence is marked where a ` +
     "screen reader is told about it first");
  eq(silences[kind].tableHidden, true,
     `the ${kind} stand-in replaces the table rather than sitting above an empty header row`);
  ok(new RegExp("^" + silences[kind].word + ": ").test(silences[kind].label || ""),
     `the ${kind} stand-in names its state in its accessible name (${silences[kind].label})`);
}
eq(new Set(FOUR.map((k) => silences[k].glyph)).size, 4,
   "the four silences resolve to four different GLYPHS — " + FOUR.map((k) => k + "=" + silences[k].glyph).join("; ") +
   " — so they stay apart with every colour removed: a shape carries no hue");
eq(new Set(FOUR.map((k) => silences[k].word)).size, 4, "and four different words beneath them");
eq(silences.pending.glyph, "#g-pending", "pending is the dotted ring the silence system names (still coming)");
eq(silences.unavailable.glyph, "#g-unavailable", "unavailable is the slashed circle (published, not on it)");
eq(silences.unreadable.glyph, "#g-stop", "unreadable is the crossed circle — the one silence whose remedy is “refresh”");
eq(silences.quiet.glyph, "#g-quiet", "quiet is the minus circle: a reading about the market, not an alarm");
eq(silences.failed.kind, "unreadable",
   "a fetch that did not come back is tagged UNREADABLE — never “unavailable”, which means “published, " +
   "and this field is not on it”, the opposite of what happened");
eq(silences.failed.glyph, silences.unreadable.glyph,
   "and so it wears the SAME glyph as a store read that threw: both are “nothing was read”");
eq(silences.failed.statusKind, "unreadable", "and the status line says so too on the failed fetch");

ok(/has been published for this side yet/.test(silences.pending.text),
   `pending says the board is not published yet, without guessing at a store fault (${silences.pending.text})`);
ok(/could not be read/.test(silences.unreadable.text),
   `unreadable says the store could not be read (${silences.unreadable.text})`);
ok(/no rows and no scored population/.test(silences.unavailable.text),
   `unavailable says what the published payload lacks (${silences.unavailable.text})`);
for (const kind of ["pending", "unreadable", "unavailable"]) {
  ok(!/Either the pipeline|Actions tab/.test(silences[kind].text),
     `the ${kind} sentence no longer hedges across two causes or sends the reader to a CI tab`);
}

await put("board:long", board("long", true));
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await page.waitForSelector(ROWS);
await page.fill("#fbQ", "ZZZZ");
await page.waitForSelector('#flowsBody [data-empty="filtered"]');
const filteredMsg = await page.evaluate(() => {
  const n = document.querySelector('#flowsBody [data-empty="filtered"]');
  return {
    glyph: !!n.querySelector("svg use"),
    silent: !!document.querySelector(".bd-silent[data-empty]:not([hidden])") && !document.getElementById("bdEmpty").hidden,
    statusKind: document.getElementById("flowsStatus").getAttribute("data-empty"),
  };
});
eq(filteredMsg.glyph, false, "the filtered row carries no glyph — it is not one of the four silences");
eq(filteredMsg.silent, false, "and no silence stand-in replaces the board");
eq(filteredMsg.statusKind, null, "and the status line above it carries no silence either");

await put("board:long", {
  ...board("long", true), dispersion: 0.7076, horizonSessions: 10,
  rows: TICKERS.map((t, i) => ({ ...boardRow(t, i, true), hm: i === 0 ? null : 0.0931, hr: 0.0368 })),
});
await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
await page.waitForSelector(ROWS);
const foot = await page.evaluate(() => {
  const rowOf = (t) => [...document.querySelectorAll("#flowsBody .bd-row")]
    .find((r) => r.querySelector(".bd-open").textContent === t);
  const unpriced = rowOf("NVDA").querySelector('[data-col="hm"] .bd-move');
  const priced = rowOf("NVAX").querySelector('[data-col="hm"] .bd-move');
  const g = rowOf("NVAX").querySelector('[data-col="g"] .bd-g');
  const down = document.querySelector('.bd-chg[data-tone="down"], .bd-n[data-tone="down"]');
  return {
    unpriced: {
      text: unpriced.textContent,
      empty: unpriced.getAttribute("data-empty"),
      title: unpriced.getAttribute("title") || "",
      aria: rowOf("NVDA").querySelector(".bd-open").getAttribute("aria-label") || "",
    },
    priced: { text: priced.textContent, title: priced.getAttribute("title") || "" },
    tones: [...document.querySelectorAll('[data-col="g"] .bd-g')].map((n) => n.dataset.tone),
    shortRegimes: document.querySelectorAll('[data-col="g"] .bd-g[data-regime="short"]').length,
    regime: { aria: g.getAttribute("aria-label"), color: getComputedStyle(g).color },
    downColor: down ? getComputedStyle(down).color : null,
    status: document.getElementById("flowsStatus").textContent,
    statusKind: document.getElementById("flowsStatus").getAttribute("data-empty"),
  };
});
eq(foot.unpriced.text, "±—",
   "a row with hm null prints “±—” in the priced-move slot, never “” — an unmeasured move and a " +
   "missing field must not render the same way");
eq(foot.unpriced.empty, "unavailable",
   "and the span is tagged unavailable: the board is published, and this field is not on this row");
ok(/no usable 30-day implied volatility/.test(foot.unpriced.title),
   `the title says why the slot is empty rather than leaving a dash to be guessed at (${foot.unpriced.title})`);
ok(/Priced move unavailable\./.test(foot.unpriced.aria),
   "and the row's accessible name says the same, where before a screen reader heard nothing in that position");
eq(foot.priced.text, "±9.3%", "while a measured move prints as the move");
ok(/over 10 trading sessions/.test(foot.priced.title), "with its horizon in the title");
ok(foot.tones.every((t) => t === "long" || t === "short"),
   `every gamma cell carries the dealer tones long or short and never up or down (${foot.tones.join(",")}): a short ` +
   "gamma regime is a hedging state, not a bearish lean — 36 of 44 tiles on an emitted BULLISH board once ended " +
   "in red “short Γ”");
ok(foot.downColor !== null && foot.regime.color !== foot.downColor,
   `and the short regime is not painted the bearish red (${foot.regime.color} vs ${foot.downColor})`);
eq(foot.shortRegimes, 4, "the regime is still drawn on every short-regime row (4 of 8 here)");
ok(/short gamma/.test(foot.regime.aria), `and named in words for assistive tech (${foot.regime.aria})`);
ok(/spread 0\.71 composite units \(95th pct of \|residual\|, not the score's scale\)/.test(foot.status),
   "the dispersion travels with its unit and its statistic: 0.71 is the 95th percentile of " +
   "|residual| in composite units, printed beside scores like +59 that are 100·tanh of a scaled " +
   `residual (${foot.status})`);
ok(/1 new to this side since the previously published board/.test(foot.status),
   "the warm board's memory clause is unchanged: one name new, against the row count this same line opens with");
eq(foot.statusKind, null, "a board with rows carries no silence mark on its status line");
{
  const info = await readInfo("#bdMod .ui-mod-h .ui-info");
  ok(!/95th pct/.test(info) && !/ \u00b7 built /.test(info) && !/inside the \u00b1/.test(info),
     `a board with a spread keeps the jargon out of its disclosure's Reading (${info.slice(-300)})`);
  ok(/Price: the last price, with today's change beneath; this heading sorts by the change\./.test(info), `and the Columns notes explain the Price heading (${info.slice(-400)})`);
  ok(/Spread\s*0\.71 composite units/.test(info) && /Built\s/.test(info) && /Scores are a ranked attention signal/.test(info),
     `while the Spread row, the Built row and the reading sentence stay (${info.slice(0, 500)})`);
}

{
  const strip = await page.evaluate(() => [...document.querySelectorAll('#flowsBody [data-col="strip"]')]
    .map((c) => ({ text: c.textContent.trim(), svg: !!c.querySelector("svg") })));
  ok(strip.every((c) => c.text === "—" && !c.svg),
     "with no score trace published, every five-session cell is an em dash and no strip is drawn — a strip of " +
     "zero-height bars would read as five flat sessions");
  const head = await page.evaluate(() => {
    const cell = (k) => document.querySelector(`#bdHead [data-col="${k}"]`);
    return {
      vrp: cell("vrpP").querySelector(".ui-state") ? cell("vrpP").querySelector(".ui-state").dataset.state : null,
      si: cell("siP").querySelector(".ui-state") ? cell("siP").querySelector(".ui-state").dataset.state : null,
      vrpCells: [...document.querySelectorAll('#flowsBody [data-col="vrpP"]')].map((c) => c.textContent.trim()),
    };
  });
  eq(head.vrp, "pending",
     "the cross-section columns carry ONE pending glyph in their header while the universe key is not published, " +
     "rather than a glyph in every cell");
  eq(head.si, "pending", "on both of them");
  ok(head.vrpCells.every((t) => t === "—"), "and their cells are em dashes, never zeros");
}

{
  await put("scoretrack", { v: 2, status: "ok", sessionDate: "2026-09-03",
    names: [{ t: "NVDA", s: [5, 20, null, 80, -40, 0] }, { t: "NVAX", s: [10, null, null, null, null, null] }] });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector('#flowsBody [data-col="strip"] svg');
  const bars = await page.evaluate(() => {
    const cell = (t) => [...document.querySelectorAll("#flowsBody .bd-row")].find((r) => r.querySelector(".bd-open").textContent === t)
      .querySelector('[data-col="strip"]');
    const marks = [...cell("NVDA").querySelectorAll("svg rect, svg circle")].map((m) => ({
      tag: m.tagName, cls: m.getAttribute("class") || "", h: Number(m.getAttribute("height") || 0), y: Number(m.getAttribute("y") || m.getAttribute("cy")),
    }));
    return { marks, mid: Number(cell("NVDA").querySelector("line").getAttribute("y1")), label: cell("NVDA").querySelector("[role=img]").getAttribute("aria-label"),
      nvax: cell("NVAX").textContent.trim(), nvaxSvg: !!cell("NVAX").querySelector("svg") };
  });
  const [a, gap, b, c, z] = bars.marks;
  ok(a.tag === "rect" && /up/.test(a.cls) && b.tag === "rect" && /up/.test(b.cls), "two positive sessions are bars above the line");
  ok(Math.abs(b.h / a.h - 4) < 0.05,
     `and their heights keep the scores' own ratio, 80 to 20 is four to one (${(b.h / a.h).toFixed(2)}): a square-root ` +
     "scale would draw it two to one and make a strong session look like a mild one");
  eq(gap.tag, "circle", "a session the name was not scored is a dot on the line, never a zero-height bar");
  ok(/down/.test(c.cls) && c.y >= bars.mid - 0.01, "a negative session hangs below the line");
  ok(/zero/.test(z.cls) && !/up|down/.test(z.cls) && /last/.test(z.cls),
     "and a measured zero is its own neutral mark, neither side's colour — zero belongs to neither side");
  ok(/\+20, not scored, \+80, \u221240, 0/.test(bars.label), `the strip reads the five sessions in words (${bars.label})`);
  ok(bars.nvax === "—" && !bars.nvaxSvg,
     "a name whose last five sessions were all unscored gets an em dash, not a strip of five dots");
  await put("scoretrack", { v: 2, status: "pending", names: [] });
}

{
  await put("board:long", { ...board("long", true), rows: TICKERS.map((t, i) => ({ ...boardRow(t, i, true), hy: i < 3, edte: 3, t: i === 2 ? "GOOGL" : t })) });
  const readFlags = () => page.evaluate(() => [...document.querySelectorAll("#flowsBody .bd-nm-1")].flatMap((line) => {
    const box = line.getBoundingClientRect();
    return [...line.querySelectorAll(".bd-flag")].map((f) => {
      const r = f.getBoundingClientRect();
      const inside = r.left >= box.left - 0.5 && r.right <= box.right + 0.5 && r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5;
      const outside = r.top >= box.bottom - 0.5 || r.left >= box.right - 0.5;
      return { kind: f.dataset.kind, inside, outside };
    });
  }));
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(ROWS);
    const flags = await readFlags();
    ok(flags.length > 0 && flags.every((f) => f.inside || f.outside),
       `at ${width}px every flag beside a ticker is either whole or wrapped out of sight — never cut mid-word (` +
       flags.filter((f) => !f.inside && !f.outside).map((f) => f.kind).join(",") + ")");
    if (width === 390) ok(flags.some((f) => f.kind === "hold" && f.inside), "and the hold mark still fits on a phone, as its glyph");
  }
  await put("board:long", board("long", true));
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(ROWS);
}

await put("board:short", board("short", false));
await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
await page.waitForSelector(ROWS);
const cold = await page.evaluate(() => {
  const chip = document.getElementById("bdMem");
  return {
    status: document.getElementById("flowsStatus").textContent,
    memory: chip ? chip.getAttribute("data-memory") : null,
    value: chip ? chip.querySelector(".ui-chip-v").textContent : null,
  };
});
const coldSaid = await readInfo("#bdMem");
eq(cold.memory, "pre-memory",
   "the cold board marks its New figure with the memory state — the one statement of the missing comparison");
eq(cold.value, "—", "and the figure is an em dash, not a zero: no comparison happened");
ok(/published before the board kept a memory/.test(coldSaid), `with the reason one tap away (${coldSaid.slice(0, 120)})`);
ok(!/no comparison/i.test(cold.status),
   `and the status line does not restate it in a second wording (${cold.status})`);

await put("board:short", { ...board("short", false), rows: [], deadBand: 1, scored: 100, neutral: 3 });
await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
await page.waitForSelector('.bd-silent[data-empty="quiet"]');
const quietSaid = await readInfo('.bd-silent[data-empty="quiet"] [data-info]');
ok(/cleared the ±1 band this session\. 100 names were scored, 3 of them inside the band; the other side may hold the rest\./.test(quietSaid),
   `the quiet sentence states the band, the scored population and the neutral count, each from its own field (${quietSaid})`);
ok(!/quiet session looks like/.test(quietSaid),
   "and characterises the session as nothing — 3 of 100 inside the band is not a quiet session");

await put("board:short", { ...board("short", false), rows: [], scored: 100 });
await page.goto(url("/flows/short/"), { waitUntil: "networkidle" });
await page.waitForSelector('.bd-silent[data-empty="quiet"]');
const quietBare = await readInfo('.bd-silent[data-empty="quiet"] [data-info]');
ok(/cleared the dead band this session\. 100 names were scored; the other side may hold the rest\./.test(quietBare),
   `with no band width and no neutral count published, the sentence names neither (${quietBare})`);
ok(!/all of them|inside the band|±/.test(quietBare),
   "and never fills the neutral count with “all” — an absent field is a silence, not a census");

{
  await put("board:long", board("long", true));
  await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await page.waitForSelector(ROWS);
  const rows = await page.evaluate(() => [...document.querySelectorAll("#flowsBody .bd-row[data-flip]")].map((r) => {
    const open = r.querySelector(".bd-open");
    return {
      t: open.textContent, tag: open.tagName, href: open.getAttribute("href"),
      pop: open.getAttribute("aria-haspopup"), dataT: open.dataset.t || null, anchors: r.querySelectorAll("a").length,
    };
  }));
  ok(rows.length > 0, `the list rendered rows (${rows.length})`);
  for (const o of rows) {
    eq(o.tag, "A", `row ${o.t}: its name is an anchor, not a button that opened a modal`);
    eq(o.href, "/flows/ticker/?t=" + o.t + "&s=signal&from=long",
       `row ${o.t}: links to its own reader, carrying the side (${o.href})`);
    eq(o.pop, null, `row ${o.t}: announces no dialog, because there is none`);
    eq(o.dataT, null, `row ${o.t}: carries no data-t for a delegation to find`);
    eq(o.anchors, 1,
       `row ${o.t}: the row offers ONE link and not two — the whole row is that link's target, so nothing ` +
       "else in it needs to be one");
  }
  const hit = await page.evaluate(() => {
    const r = document.querySelector("#flowsBody .bd-row[data-flip]");
    const b = r.getBoundingClientRect();
    const at = document.elementFromPoint(b.left + b.width * 0.55, b.top + b.height / 2);
    return at && at.closest("a") ? at.closest("a").getAttribute("href") : null;
  });
  ok(hit && /t=NVDA/.test(hit), `a tap anywhere across the row lands on its reader link (${hit})`);
}

{
  await page.goto(url("/flows/long/?view=map"), { waitUntil: "networkidle" });
  await page.waitForSelector(".bd-map-plot svg .tile");
  const map = await page.evaluate(() => ({
    tiles: document.querySelectorAll(".bd-map-plot svg .tile").length,
    tableHidden: document.getElementById("bdTable").hidden,
    selected: [...document.querySelectorAll("#bdMod .ui-seg-i")].map((b) => b.getAttribute("aria-selected")),
    sectors: [...document.querySelectorAll(".bd-map-plot svg .sec")].map((t) => t.textContent),
    viewBox: document.querySelector(".bd-map-plot svg").getAttribute("viewBox"),
    width: Math.round(document.querySelector(".bd-map-plot svg").getBoundingClientRect().width),
    par: document.querySelector(".bd-map-plot svg").getAttribute("preserveAspectRatio"),
  }));
  eq(map.tiles, 8, "?view=map draws one tile per published name");
  eq(map.tableHidden, true, "and hides the list rather than stacking both");
  assert.deepEqual(map.selected, ["false", "true"], "with Map selected in the segmented control"); checks++;
  ok(map.sectors.includes("Technology"), `tiles are grouped under sector headers (${map.sectors.join(", ")})`);
  eq(Number(map.viewBox.split(" ")[2]), map.width,
     "the map's viewBox is its own pixel width, so a tile's area means the same thing at every size");
  eq(map.par, null, "and it never stretches with preserveAspectRatio");
  eq(new Set(map.sectors).size, map.sectors.length,
     `no two sector headers read the same (${map.sectors.join(", ")}): a header shortened to its first word turned ` +
     "Consumer Cyclical and Consumer Defensive into two headers both reading Consumer");
  const tips = (await page.$$eval(".bd-map-plot svg .against", (ps) => ps.map((p) => p.getAttribute("d").match(/-?[\d.]+/g).map(Number))))
    .map((n) => Math.sign(n[5] - n[1]));
  ok(tips.length === 4 && tips.every((d) => d === 1),
     `on the bullish map the four names with premium against the board carry a triangle pointing DOWN, the way that premium leans (${tips})`);

  await page.focus(".bd-map-plot");
  await page.keyboard.press("Home");
  const ro = await page.evaluate(() => ({
    on: document.querySelector(".bd-map-plot .bd-readout").classList.contains("is-on"),
    text: document.querySelector(".bd-map-plot .bd-readout").textContent,
    live: (document.getElementById("fxLive") || {}).textContent || "",
  }));
  ok(ro.on && /NVDA/.test(ro.text), `Home on the focused map reads the rank-one name (${ro.text})`);
  ok(/NVDA/.test(ro.live), "and announces it to assistive tech");
  await page.keyboard.press("ArrowRight");
  ok(/NVAX/.test(await page.$eval(".bd-map-plot .bd-readout", (n) => n.textContent)),
     "ArrowRight walks the tiles in rank order, not in layout order");
  await Promise.all([page.waitForURL(/\/flows\/ticker\/\?t=NVAX/), page.keyboard.press("Enter")]);
  ok(true, "Enter opens that name's reader");

  await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await page.waitForSelector(ROWS);
  await page.click('#bdMod .ui-seg-i:nth-of-type(2)');
  await page.waitForSelector(".bd-map-plot svg .tile");
  ok(/view=map/.test(page.url()), "picking Map writes ?view=map, so the view survives a reload and a shared link");
  await page.fill("#fbQ", "NV");
  await page.waitForFunction(() => document.querySelectorAll(".bd-map-plot svg .tile").length === 2);
  ok(true, "the filter narrows the map exactly as it narrows the list");

  await put("board:short", board("short", false));
  await page.goto(url("/flows/short/?view=map"), { waitUntil: "networkidle" });
  await page.waitForSelector(".bd-map-plot svg .tile");
  const bearTips = (await page.$$eval(".bd-map-plot svg .against", (ps) => ps.map((p) => p.getAttribute("d").match(/-?[\d.]+/g).map(Number))))
    .map((n) => Math.sign(n[5] - n[1]));
  ok(bearTips.length === 4 && bearTips.every((d) => d === -1),
     `and on the bearish map the names carrying BOUGHT premium against it point UP (${bearTips}); one downward mark on ` +
     "both boards read as selling on the board where it meant buying");
}

{
  const NOCARD = "no detail card";
  const noCard = board("long", true);
  noCard.deep = 2;
  noCard.deepRule = "the names furthest from neutral carry a chain and a detail card";
  noCard.rows.forEach((r, i) => { r.dp = i === 1 || i === 2 ? 1 : 0; });
  await put("board:long", noCard);
  const boardJs = await (await fetch(url("/assets/js/flows-board.js"))).text();
  const probe = async (mutate) => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await p.context().addCookies([{ name: "flows_session", value: token, url: server.baseURL }]);
    if (mutate) {
      assert.equal(boardJs.split(mutate[0]).length - 1, 1, "plant target occurs once: " + mutate[0]);
      await p.route("**/assets/js/flows-board.js*", (r) => r.fulfill({ contentType: "text/javascript", body: boardJs.replace(mutate[0], mutate[1]) }));
    }
    await p.goto(url("/flows/long/?view=map"), { waitUntil: "networkidle" });
    await p.waitForSelector(".bd-map-plot svg .tile");
    const read = () => p.evaluate(() => ({ ro: document.querySelector(".bd-map-plot .bd-readout").textContent, k1: document.querySelector(".bd-map-plot .bd-readout .bd-ro-1 .k").textContent, live: (document.getElementById("fxLive") || {}).textContent || "" }));
    await p.click("#bdMod .ui-mod-h .ui-info");
    await p.waitForSelector("#fxPop:popover-open");
    const lead = await p.$eval("#fxPop", (el) => el.innerText);
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => !document.querySelector("#fxPop:popover-open"));
    await p.focus(".bd-map-plot");
    await p.keyboard.press("Home");
    const first = await read();
    await p.keyboard.press("Enter");
    const left = await p.waitForURL(/\/flows\/ticker\//, { timeout: 400 }).then(() => true, () => false);
    const stayed = !left && /\/flows\/long\//.test(p.url());
    await p.keyboard.press("ArrowRight");
    const second = await read();
    let opened = false;
    try { await Promise.all([p.waitForURL(/\/flows\/ticker\/\?t=NVAX/, { timeout: 4000 }), p.keyboard.press("Enter")]); opened = true; } catch { opened = false; }
    await p.close();
    return { first, stayed, second, lead, opened };
  };
  const faults = (o) => {
    const f = [];
    if (!/NVDA/.test(o.first.ro) || !o.first.ro.includes(NOCARD)) f.push("readout of a tile with no card does not say so");
    if (!o.first.live.endsWith(NOCARD)) f.push("announcement of a tile with no card does not end with the clause");
    if (!o.stayed) f.push("Enter on a tile with no card left the page");
    if (!/NVAX/.test(o.second.ro) || o.second.ro.includes(NOCARD) || o.second.live.includes(NOCARD)) f.push("a tile with a card carries the clause");
    if (!o.opened) f.push("Enter on a tile with a card did not open it");
    if (!o.lead.includes("A row with a detail card opens that name") || o.lead.includes("A row opens that name")) f.push("the lead claims every row opens the reader");
    return f;
  };
  const good = await probe();
  assert.deepEqual(faults(good), [], "the map and the lead say which tiles open: " + JSON.stringify(good)); checks++;
  ok(good.first.ro.includes("NVDA") && good.first.ro.includes(NOCARD), `the readout of a name with no card says so (${good.first.ro})`);
  ok(good.first.live.endsWith(", " + NOCARD), `and the announcement ends with it (${good.first.live})`);
  ok(good.stayed, "Enter on that tile opens nothing");
  ok(!good.second.ro.includes(NOCARD) && !good.second.live.includes(NOCARD), "a tile with a card says nothing of the kind");
  ok(good.opened, "Enter on a tile with a card opens its reader");
  ok(good.lead.includes("A row with a detail card opens that name's reader."), `the board's lead no longer claims every row opens the reader (${good.lead})`);
  const plants = [
    ["the readout clause dropped", [`isDeep(row) ? null : "no detail card"`, `null`]],
    ["the announcement clause dropped", [`(isDeep(row) ? "" : ", no detail card")`, `""`]],
    ["the lead reverted", [`A row with a detail card opens that name's reader.`, `A row opens that name's reader.`]],
    ["the clause put on every tile", [`isDeep(row) ? null : "no detail card"`, `"no detail card"`]],
  ];
  for (const [title, m] of plants) ok(faults(await probe(m)).length > 0, "PLANTED WRONG BUILD FAILS: " + title);
  const bare = board("long", true);
  bare.deep = 2;
  bare.rows.forEach((r, i) => { r.dp = i === 1 || i === 2 ? 1 : 0; delete r.sector; });
  await put("board:long", bare);
  const sectorless = await probe();
  ok(sectorless.first.k1 === NOCARD, `a tile with no sector and no card reads the clause alone, with no leading separator (${JSON.stringify(sectorless.first.k1)})`);
  ok(good.first.k1.endsWith(" · " + NOCARD) && good.first.k1.length > NOCARD.length + 3, `and with a sector it still reads sector, separator, clause (${JSON.stringify(good.first.k1)})`);
  const plain = await probe([`[sectorOf(row), isDeep(row) ? null : "no detail card"].filter(Boolean).join(" · ")`, `(sectorOf(row) || "") + (isDeep(row) ? "" : " · no detail card")`]);
  ok(plain.first.k1 !== NOCARD, "PLANTED WRONG BUILD FAILS: the readout clause with a leading separator when there is no sector");
  await put("board:long", board("long", true));
}

{
  await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await page.waitForSelector(ROWS);
  const sides = await page.evaluate(() => {
    const vw = window.innerWidth;
    const all = [...document.querySelectorAll("#flowsBody [data-info], .flows-main [data-info], main [data-info]")]
      .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top > 0 && r.bottom < window.innerHeight; });
    const mid = (b) => { const r = b.getBoundingClientRect(); return r.left + r.width / 2; };
    const left = all.filter((b) => mid(b) < vw / 2).sort((a, b) => mid(a) - mid(b))[0];
    const right = all.filter((b) => mid(b) >= vw / 2).sort((a, b) => mid(b) - mid(a))[0];
    if (left) left.dataset.probe = "left";
    if (right) right.dataset.probe = "right";
    return { left: Boolean(left), right: Boolean(right) };
  });
  ok(sides.left && sides.right, "the board has an info button in each half of the page to open");
  for (const side of ["left", "right"]) {
    await page.click(`[data-probe="${side}"]`);
    await page.waitForSelector("#fxPop:popover-open");
    await page.waitForTimeout(250);
    const g = await page.evaluate((sel) => {
      const t = document.querySelector(sel).getBoundingClientRect(), p = document.getElementById("fxPop").getBoundingClientRect();
      return { tl: t.left, tr: t.right, pl: p.left, pr: p.right, vw: window.innerWidth };
    }, `[data-probe="${side}"]`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#fxPop:popover-open"));
    if (side === "left") {
      ok(g.pl >= g.tl - 2 && g.pr <= g.vw,
         `a disclosure opened from the left half grows rightward from its button (button ${Math.round(g.tl)}px, ` +
         `popover ${Math.round(g.pl)}-${Math.round(g.pr)}px), not back over the sidebar`);
    } else {
      ok(g.pr <= g.tr + 2 && g.pl >= 0,
         `and one opened from the right half grows leftward and stays on screen (button ends ${Math.round(g.tr)}px, ` +
         `popover ${Math.round(g.pl)}-${Math.round(g.pr)}px)`);
    }
  }
}

{
  await put("board:long", board("long", true));
  const lead = (session) => ({ v: 1, status: "ok", sessionDate: session, n: 2, rows: [
    { t: "NVDA", id: "call-debit-spread", structure: "call debit spread", dir: "bull", grade: 3 },
    { t: "AMD", id: "iron-condor", structure: "iron condor", dir: "neutral", grade: 2 },
  ] });
  const ideaRead = () => page.evaluate(() => ({
    shown: document.getElementById("bdTable").dataset.idea,
    marks: [...document.querySelectorAll("#flowsBody .bd-row")].map((r) => {
      const g = r.querySelector(".bd-idea");
      return g ? (r.querySelector('[data-col="t"]') || r).textContent.replace(/\s+/g, " ").trim() + " :: " + g.getAttribute("aria-label") : null;
    }).filter(Boolean),
  }));

  await put("ideas", lead("2026-09-02"));
  await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await page.waitForSelector(ROWS);
  const stale = await ideaRead();
  eq(stale.shown, "0",
     "ideas stamped with another session are not joined: yesterday's lead structure on today's board would sit " +
     "beside a score it was never computed from");

  await put("ideas", lead("2026-09-03"));
  await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await page.waitForSelector(ROWS);
  const same = await ideaRead();
  eq(same.shown, "1", "the idea column appears once the engine's ideas carry the board's own session");
  eq(same.marks.length, 2, `on exactly the two names the engine led with a structure (${same.marks.join(" | ")})`);
  ok(same.marks.some((m) => /NVDA.* :: .*call debit spread/i.test(m)) && same.marks.some((m) => /AMD.* :: .*iron condor/i.test(m)),
     "each drawn as its own structure's payoff glyph, named for a screen reader");
  await put("ideas", { v: 1, status: "quiet", sessionDate: "2026-09-03", n: 0, rows: [] });
}

{
  const uni = (si) => ({ v: 1, status: "ok", sessionDate: "2026-09-03", t: TICKERS,
    cols: { vrp: TICKERS.map((_, i) => 1000 + i) }, units: { vrp: ["vol", 1000] },
    pct: { vrp: TICKERS.map((_, i) => 10 + i * 10), si } });
  const read = () => page.evaluate(() => {
    const shown = (n) => !!n && getComputedStyle(n).display !== "none";
    const right = (n) => n.offsetLeft + n.offsetWidth;
    const row = document.querySelector("#flowsBody .bd-row[data-flip]");
    const head = document.querySelector("#bdHead");
    return {
      si: document.getElementById("bdTable").dataset.si,
      siHead: shown(head.querySelector('[data-col="siP"]')),
      siCells: [...document.querySelectorAll('#flowsBody [data-col="siP"]')].filter(shown).length,
      vrpHead: shown(head.querySelector('[data-col="vrpP"]')),
      tracks: getComputedStyle(row).gridTemplateColumns.split(" ").length,
      visible: [...row.children].filter(shown).length,
      headVisible: [...head.children].filter(shown).length,
      vrpOff: Math.abs(right(head.querySelector('[data-col="vrpP"]')) - right(row.querySelector('[data-col="vrpP"]'))),
    };
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await put("universe", uni(TICKERS.map(() => null)));
  await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.getElementById("bdTable").dataset.si === "0");
  const bare = await read();
  ok(!bare.siHead && bare.siCells === 0 && bare.vrpHead,
     "A CROSS-SECTION COLUMN NO ROW CAN FILL IS NOT DRAWN: with the universe published and short interest covering " +
     "none of this board's names, SI leaves the table rather than printing a column of em dashes, and VRP stays");
  ok(bare.tracks === bare.visible && bare.headVisible === bare.visible && bare.vrpOff <= 1.5,
     `and the grid drops its track with it (${bare.tracks} tracks, ${bare.visible} cells, ${bare.headVisible} headings), ` +
     `so every heading still sits on its own figures (VRP ${bare.vrpOff.toFixed(1)}px apart, measured in layout so a ` +
     "row still gliding into its new place is not read as a misaligned column)");

  await put("universe", uni(TICKERS.map((_, i) => (i === 3 ? 42 : null))));
  await page.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.getElementById("bdTable").dataset.si === "1");
  const one = await read();
  ok(one.siHead && one.siCells === TICKERS.length && one.tracks === one.visible,
     "one name with a reading brings the column back, whole, on every row");
  await page.setViewportSize({ width: 1280, height: 1000 });
}

await put("board:long", board("long", true));
for (const view of SHIFT_VIEWS) {
  const at = `${view.width}px ${view.coarse ? "coarse" : "fine"}`;
  const shot = await boardShift(browser, { baseURL: server.baseURL, cookie: token, route: "/flows/long/", ...view, settled: ROWS });
  eq(shot.pointer, view.coarse ? "coarse" : "fine", `the ${at} context really matches the pointer it is named for`);
  eq(moved(shot, ["bdHero", "bdModT", "bdMod", "bdTools", "bdTable"]).join("; "), "",
     `THE ROWS NEVER MOVE at ${at}: the hero, the module title, the tools row and the table sit where the shell ` +
     "drew them before the board answered, because each reserves the height it fills to");
  ok(shot.cls < 0.02,
     `and the page's layout shift through the whole fill is ${shot.cls.toFixed(4)} at ${at}, under 0.02 ` +
     `(${shot.shifts.map((x) => x.v.toFixed(4) + " " + x.src).join(", ") || "no shift"})`);
}
await put("board:long", { side: "long", rows: [], generatedAt: null, status: "pending" });
for (const view of [SHIFT_VIEWS[0], SHIFT_VIEWS[2], SHIFT_VIEWS[3]]) {
  const at = `${view.width}px`;
  const shot = await boardShift(browser, { baseURL: server.baseURL, cookie: token, route: "/flows/long/", ...view, settled: ".bd-silent[data-empty]" });
  eq(moved(shot, ["bdHero", "bdModT", "bdMod"]).join("; "), "",
     `a pending board fits the same reserve at ${at}: the hero keeps its height empty and the silence takes the table's place without moving the module`);
  ok(shot.cls < 0.02, `and its layout shift is ${shot.cls.toFixed(4)} at ${at}`);
}
await put("board:long", board("long", true));
for (const view of [SHIFT_VIEWS[0], SHIFT_VIEWS[2], SHIFT_VIEWS[3]]) {
  const at = `${view.width}px`;
  const shot = await boardShift(browser, { baseURL: server.baseURL, cookie: token, route: "/flows/long/", ...view, fail: true, settled: '.bd-silent[data-empty="unreadable"]' });
  eq(moved(shot, ["bdHero", "bdModT", "bdMod"]).join("; "), "",
     `a board that could not be read fits the same reserve at ${at}: the failed fetch empties the hero to its skeleton and the silence takes the table's place without moving the module`);
  ok(shot.cls < 0.02, `and its layout shift is ${shot.cls.toFixed(4)} at ${at} ` +
     `(${shot.shifts.map((x) => x.v.toFixed(4) + " " + x.src).join(", ") || "no shift"})`);
}
for (const [width, css, said] of [
  [440, ":root { --gutter: 0px; }", "a 440 px viewport with no gutter"],
  [350, ":root { --gutter: 0px; }", "a 350 px viewport with no gutter"],
  [1440, ".flows-body .flows-main > * { max-width: 300px; }", "a 300 px column at 1440 px"],
]) {
  const shot = await boardShift(browser, { baseURL: server.baseURL, cookie: token, route: "/flows/long/", width, height: 900, settled: ROWS, css });
  eq(moved(shot, ["bdHero", "bdModT", "bdMod", "bdTools", "bdTable"]).join("; "), "",
     `the hero reserve follows the chips' own column, not the viewport: in ${said} the rows still never move`);
  ok(shot.cls < 0.02, `and the layout shift there is ${shot.cls.toFixed(4)} ` +
     `(${shot.shifts.map((x) => x.v.toFixed(4) + " " + x.src).join(", ") || "no shift"})`);
}
{
  await put("board:long", board("long", true));
  const liveStrips = { key: "live:strips", status: "ok", session: "2026-09-04", fields: ["px", "prev", "chg"],
    rows: { NVDA: [131.5, null, null], NVAX: [102, 100, 0.02] }, fresh: { v: 1, readAt: new Date().toISOString(), cadenceS: 300 } };
  const livePage = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  await livePage.context().addCookies([{ name: "flows_session", value: token, url: server.baseURL }]);
  await livePage.route((u) => u.pathname === "/api/flows/lk" && u.searchParams.get("k") === "strips", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(liveStrips) }));
  await livePage.goto(url("/flows/long/"), { waitUntil: "networkidle" });
  await livePage.waitForSelector(".bd-px.is-live");
  const priced = await livePage.$$eval(ROWS, (rows) => Object.fromEntries(rows.map((r) => [
    ((r.querySelector('[data-col="t"] .bd-open, [data-col="t"]') || {}).textContent || "").slice(0, 4),
    { px: r.querySelector(".bd-px").textContent, chg: r.querySelector(".bd-chg").textContent, live: !!r.querySelector(".bd-px.is-live") }])));
  eq(priced.NVDA.px, "131.50", "THE LIVE PRICE REPLACES THE NIGHTLY ONE on a name the live strip prices");
  eq(priced.NVDA.chg, "\u2014",
     "and where the live row has no base (prev and chg null) the change is a dash, never the nightly +1.00% that belongs to the previous " +
     "session: a live-marked price is not printed beside a change from another day");
  eq(priced.NVAX.chg, "+2.00%", "while a live row that carries its change replaces the nightly one");
  ok(priced.NVDA.live && priced.NVAX.live, "both rows are marked live");
  ok(!priced.AAPL.live && priced.AAPL.px === "102.00" && priced.AAPL.chg === "+1.00%",
     "and a name the live strip does not carry keeps its nightly price and change together, unmarked");
  eq(await livePage.$eval("#bdMeta", (el) => el.textContent), "Ranked at the Thu, Sep 3 close · prices live",
     "THE BOARD SAYS WHICH SESSION RANKED IT under its title, and that the prices beside the ranking are live");
  await livePage.close();
}
{
  const many = Array.from({ length: 53 }, (_, i) => ({
    ...boardRow(TICKERS[i % TICKERS.length], i % TICKERS.length, true), t: i < TICKERS.length ? TICKERS[i] : "SYX" + String(100 + i), r: i + 1, s: 95 - i,
  }));
  await put("board:long", { ...board("long", true), rows: many, cleared: 64, scored: 120 });
  for (const [vw, vh] of [[1440, 820], [390, 844]]) {
    const sp = await browser.newPage({ viewport: { width: vw, height: vh } });
    await sp.context().addCookies([{ name: "flows_session", value: token, url: server.baseURL }]);
    await sp.goto(url("/flows/long/"), { waitUntil: "networkidle" });
    await sp.waitForSelector(ROWS);
    await sp.waitForTimeout(300);
    const head = await sp.evaluate(() => {
      const chip = [...document.querySelectorAll("#bdHero .ui-gchip")].find((c) => /Net prem/.test(c.querySelector(".ui-chip-l").innerText));
      const cut = (el) => el.scrollWidth > el.clientWidth + 1;
      const tabs = document.getElementById("fxTabs");
      const tb = tabs && getComputedStyle(tabs).display !== "none" ? tabs.getBoundingClientRect().top : innerHeight;
      return { meta: document.getElementById("bdMeta").textContent, all: document.querySelector(".bd-all").textContent,
        value: chip.querySelector(".ui-chip-v").innerText, label: chip.querySelector(".ui-chip-l").innerText,
        cut: cut(chip.querySelector(".ui-chip-v")) || cut(chip.querySelector(".ui-chip-l")),
        modBottom: document.getElementById("bdMod").getBoundingClientRect().bottom, tabTop: tb };
    });
    eq(head.meta, "Ranked at the Thu, Sep 3 close", `the meta line names the ranking's session at ${vw}`);
    eq(head.all, "Show all 53 of 64", `SHOW ALL SAYS THE BOARD HOLDS 53 OF THE 64 THAT CLEARED, so the Cleared chip and the button agree at ${vw}`);
    ok(!head.cut, `THE NET PREMIUM CHIP PRINTS ITS FIGURE AND LABEL WHOLE at ${vw} (${head.value} ${head.label})`);
    if (vw < 768) {
      eq(head.value + " " + head.label, "+$12M Net prem.", "on a phone it is the compact figure and a short label");
      ok(head.modBottom <= head.tabTop + 1, `and the module ends above the phone tab bar, so no row sits behind it (${head.modBottom} vs ${head.tabTop})`);
    }
    await sp.getByRole("tab", { name: "Map", exact: true }).click();
    await sp.waitForSelector("#bdMap svg.bd-map-svg");
    await sp.waitForTimeout(400);
    const map = await sp.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const svg = r(document.querySelector("#bdMap svg.bd-map-svg")), foot = r(document.querySelector("#bdMap .bd-map-foot")), mod = r(document.getElementById("bdMod"));
      return { svgBottom: svg.bottom, footTop: foot.top, footBottom: foot.bottom, modBottom: mod.bottom };
    });
    ok(map.svgBottom <= map.footTop + 1 && map.footBottom <= map.modBottom + 1,
       `THE BOARD MAP FITS ITS MODULE at ${vw}x${vh}: the tiles end above the legend and the legend inside the card (${JSON.stringify(map)})`);
    if (vw >= 1440) {
      await sp.getByRole("tab", { name: "List", exact: true }).click();
      await sp.waitForSelector("#bdTable:not([hidden])");
      await sp.click(".bd-all");
      await sp.waitForSelector(".bd-dlg[open]");
      const dlg = await sp.evaluate(() => {
        const dt = document.querySelector(".bd-dt"), head = dt.querySelector(".bd-head"), first = dt.querySelector(".bd-body .bd-row");
        return { head: head.getBoundingClientRect().top - dt.getBoundingClientRect().top, first: first.getBoundingClientRect().top - head.getBoundingClientRect().bottom, sw: dt.scrollWidth, cw: dt.clientWidth };
      });
      ok(Math.abs(dlg.head) <= 1, `THE SHOW ALL DIALOG'S COLUMN HEADER SITS AT THE TOP OF ITS SCROLLER, not 56 px down over row 1 (${dlg.head})`);
      ok(dlg.first >= -1, `and row 1 starts below it (${dlg.first})`);
      ok(dlg.sw <= dlg.cw + 1, `and the dialog table has no sideways scroll (${dlg.sw} of ${dlg.cw})`);
      await sp.keyboard.press("Escape");
    }
    await sp.close();
  }
  await put("board:long", board("long", true));
}
for (const route of ["/flows/long/", "/flows/short/"]) {
  for (const [vw, vh] of [[1440, 820], [1024, 768], [390, 844]]) {
    const sp = await browser.newPage({ viewport: { width: vw, height: vh } });
    await sp.context().addCookies([{ name: "flows_session", value: token, url: server.baseURL }]);
    await sp.addInitScript(() => {
      const own = Object.getOwnPropertyDescriptor(Element.prototype, "scrollHeight");
      window.__tableReads = 0;
      Object.defineProperty(Element.prototype, "scrollHeight", { configurable: true, get() { if (this.id === "bdTable") window.__tableReads++; return own.get.call(this); } });
    });
    await sp.goto(url(route), { waitUntil: "networkidle" });
    await sp.waitForSelector(ROWS);
    await sp.waitForTimeout(300);
    const fit = await sp.evaluate(() => {
      const d = document.documentElement;
      const rows = [...document.querySelectorAll("#flowsBody .bd-row[data-flip]")];
      const mod = document.getElementById("bdMod").getBoundingClientRect();
      const all = document.querySelector(".bd-all");
      const table = document.getElementById("bdTable");
      const reads = window.__tableReads;
      const was = rows.map((r) => r.hidden);
      for (const r of rows) r.hidden = false;
      let ref = rows.length;
      while (ref > 3 && table.scrollHeight > table.clientHeight + 1) rows[--ref].hidden = true;
      rows.forEach((r, i) => { r.hidden = was[i]; });
      return { sh: d.scrollHeight, ih: innerHeight, sw: d.scrollWidth, iw: innerWidth, bottom: mod.bottom,
        shown: rows.filter((r) => !r.hidden).length, total: rows.length, all: all && !all.hidden, ref, reads };
    });
    eq(fit.shown, fit.ref, route + " SHOWS EVERY ROW THAT FITS AND NO MORE at " + vw + "x" + vh + ": the count a row-by-row trim finds");
    ok(fit.reads > 0 && fit.reads <= 80, route + " measures the table a handful of times per fit, not once per trimmed row, at " + vw + "x" + vh + " (" + fit.reads + " reads for " + (fit.total - fit.shown) + " rows trimmed)");
    ok(fit.sh <= fit.ih + 1, route + " fits one screen at " + vw + "x" + vh + ": " + fit.sh + " vs " + fit.ih);
    ok(fit.sw <= fit.iw, route + " has no sideways scroll at " + vw);
    ok(fit.bottom <= fit.ih + 1, route + " module ends inside the viewport at " + vw);
    ok(fit.shown >= 1 && (fit.shown === fit.total || fit.all), route + " trims rows only with a Show all button at " + vw);
    if (fit.shown < fit.total) {
      await sp.click(".bd-all");
      await sp.waitForSelector(".bd-dlg[open]");
      const n = await sp.$$eval(".bd-dlg .bd-row[data-flip]", (r) => r.filter((x) => !x.hidden).length);
      eq(n, fit.total, route + " Show all lists every name at " + vw);
      await sp.keyboard.press("Escape");
    }
    await sp.close();
  }
}
{
  const boardJs = await (await fetch(url("/assets/js/flows-board.js"))).text();
  const sortProbe = async (mutate) => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    await p.context().addCookies([{ name: "flows_session", value: token, url: server.baseURL }]);
    if (mutate) {
      assert.equal(boardJs.split(mutate[0]).length - 1, 1, "plant target occurs once: " + mutate[0]);
      await p.route("**/assets/js/flows-board.js*", (r) => r.fulfill({ contentType: "text/javascript", body: boardJs.replace(mutate[0], mutate[1]) }));
    }
    const kept = () => p.evaluate(() => { const m = /(?:^|; )fx_sort=([^;]*)/.exec(document.cookie); return m ? m[1] : null; });
    const sel = () => p.$eval("#fbSort", (x) => x.value);
    const adhoc = () => p.evaluate(() => { const o = document.querySelector('#fbSort option[data-adhoc="1"]'); return o ? o.textContent : null; });
    const hs = (c) => p.click('#bdHead [data-col="' + c + '"] .bd-hs');
    const o = {};
    await p.goto(url("/flows/long/"), { waitUntil: "networkidle" });
    await p.waitForSelector(ROWS);
    await hs("netPrem");
    o.once = await kept();
    await hs("netPrem");
    await hs("netPrem");
    o.cleared = await kept();
    await hs("netPrem");
    await p.goto(url("/flows/short/"), { waitUntil: "networkidle" });
    await p.waitForSelector(ROWS);
    o.cross = await sel();
    await p.goto(url("/flows/long/?sort=t&dir=asc"), { waitUntil: "networkidle" });
    await p.waitForSelector(ROWS);
    o.explicit = await sel();
    await p.evaluate(() => { document.cookie = "fx_sort=; Path=/flows; Max-Age=0"; });
    await p.setViewportSize({ width: 768, height: 1024 });
    await p.goto(url("/flows/long/"), { waitUntil: "networkidle" });
    await p.waitForSelector(ROWS);
    await hs("hm");
    o.move = await adhoc();
    await hs("px");
    o.price = await adhoc();
    await p.close();
    return o;
  };
  const sortFaults = (o) => {
    const f = [];
    if (o.once !== "netPrem:desc") f.push("a chosen order is not kept");
    if (o.cleared !== null) f.push("the rank does not clear the kept order");
    if (o.cross !== "netPrem:desc") f.push("another board does not open in the kept order");
    if (o.explicit !== "t:asc") f.push("an address that names an order does not beat the kept one");
    if (o.move !== "Move, high to low") f.push("the Move heading is not named by its short word: " + o.move);
    if (o.price !== "Day change, high to low") f.push("the Price heading is not named for the change: " + o.price);
    return f;
  };
  const goodSort = await sortProbe();
  assert.deepEqual(sortFaults(goodSort), [], "the kept order and the short order names hold on a fresh browser: " + JSON.stringify(goodSort)); checks++;
  const sortPlants = [
    ["the order is never written to the cookie", [`    try { document.cookie = "fx_sort=" + (st.sortKey ? st.sortKey + ":" + st.sortDir + "; Max-Age=31536000" : "; Max-Age=0") + "; Path=/flows; SameSite=Lax"; } catch (e) { void e; }`, ``]],
    ["the kept order is never read", [`const kept = q.get("sort") ? null : /(?:^|; )fx_sort=(\\w+):(asc|desc)/.exec(document.cookie);`, `const kept = null;`]],
    ["the kept order beats an address that names one", [`const kept = q.get("sort") ? null :`, `const kept =`]],
    ["the rank does not clear the cookie", [`"; Max-Age=0")`, `"; Max-Age=31536000")`]],
    ["the temporary order is named by the tooltip", [`(st.sortKey === "px" ? "Day change" : col.label)`, `(col.title || col.label)`]],
    ["the Price heading keeps the word Price", [`(st.sortKey === "px" ? "Day change" : col.label)`, `col.label`]],
  ];
  for (const [title, m] of sortPlants) ok(sortFaults(await sortProbe(m)).length > 0, "PLANTED WRONG BUILD FAILS: " + title);
}

eq(errors.length, 0,
   "no page error and no console error across both board routes: " + errors.join(" | "));

await browser.close();
await server.stop();

console.log(`✓ flows-board-render: ${checks} assertions — the control row exists at all, the ` +
  `library it depends on is named before its symptoms, a denominator that stays silent until ` +
  `it has something to say, a measured zero match distinguished from an empty board with a Clear ` +
  `beside it, orders withheld exactly when the payload cannot produce them, headers that sort and ` +
  `say so and sit on the edge of the figures they name, a gamma regime told apart without hue, a stale ` +
  `glyph that names its session, a five-session strip drawn to a linear scale with gaps as dots and zero ` +
  `as neither side, flags that are whole or out of sight on a phone, a rail badge that is silent on a pending board, prints its measured zero on a quiet one ` +
  `and its whole POOL on a board the length cap truncated — the same number the sentence and the ` +
  `summary track reconcile against — no overflow at 320px, rows that never move while the board answers at four widths and both pointers, pending or filled, four silences that are four glyphs in ` +
  `greyscale with their sentences one tap away and the Worker's failed read told apart from a ` +
  `never-published side, a priced move that prints its absence, a gamma regime no hue calls ` +
  `bearish, a dispersion that carries its unit, one statement of a cold memory, a quiet sentence ` +
  `that counts and passes no verdict, every row one anchor to that name's reader across its whole ` +
  `width, and a map that tiles every name at its own pixel size, never prints two sector headers alike, ` +
  `points each against-the-board triangle the way its premium leans, reads by keyboard in rank order ` +
  `and follows the filter, and a live price that is never printed beside the previous session's change`);
