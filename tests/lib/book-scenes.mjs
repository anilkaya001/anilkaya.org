import { drawnPair, recordSaid, tailSaid, usd, usdTo } from "../../shared/flows-book-say.js";
import { FAR, HELD, ORIGIN, X, bookOf, cursor, endsShown, figures, fits, livePrices, moves, option, order, pause, picture, reach, record, steady, reference, rows, shares, tableOf, widest, words } from "./book-steps.mjs";
import { AT, MIN, NOW, STRIPS, docs, freshHead, open, openBooks } from "./book-page.mjs";
import { ALICE } from "./member-world.mjs";
import { strategyWorld } from "./design2-world.mjs";
import { FLOWS_PAGES, assetShell, designShell } from "../../shared/flows-pages.js";
import { bookShell } from "../../shared/flows-book-shell.js";

const POSITIONS = HELD();
const prices = (list) => livePrices(list);
const refer = async (x, list, more = {}) => { const p = prices(list); return { ...(await reference(x.world, list, { prices: p, ...more })), prices: p }; };
const type = async (page, text) => { await page.click("#bkQ"); await page.fill("#bkQ", text); };
const reading = async (page, kind) => { await page.waitForFunction((k) => { const r = document.getElementById("bkRead"); return !r.hidden && r.dataset.kind === k; }, kind, { timeout: 20000 }); return words(page, "#bkRead"); };
const worth = (ref) => usdTo(ref.sheet.value, widest(ref.sheet.rows).value);
const shut = (page) => page.waitForFunction(() => !document.getElementById("bkSheet").open);
const held = (page) => page.evaluate(() => { const S = window.FlowsUI.bookStore.state(); return { place: S.place, version: S.version, books: S.doc ? S.doc.books.map((b) => [b.n, b.p.length]) : null, at: S.doc ? S.doc.at : null }; });
const account = async (x) => (await x.world.send("GET", "/api/me/books")).json;

export const NAMED = /SY[A-Z]\d{3}/;
export function privacy(L, x, typed = []) {
  const { must } = L, asked = x.calls.filter((c) => NAMED.test(c.url) || typed.some((t) => c.url.includes(encodeURIComponent(t))));
  must(asked.length === 0, `No name in an address (${asked.map((c) => c.url).slice(0, 4)})`);
  const told = x.calls.filter((c) => c.body && NAMED.test(c.body) && !(c.m === "POST" && /^\/api\/flows\/book\/(?:pack|quotes)$/.test(c.url)) && !(c.m === "PUT" && c.url === "/api/me/books"));
  must(told.length === 0, `No name sent anywhere but for its stored figures and to the account copy (${told.map((c) => c.m + " " + c.url)})`);
  const asks = x.calls.filter((c) => c.m === "POST" && c.url.startsWith("/api/flows/book/")).map((c) => JSON.parse(c.body)), bare = (t) => typeof t === "string" && /^[A-Z][A-Z0-9.]{0,9}$/.test(t);
  must(asks.every((b) => Object.keys(b).join() === "t" && (Array.isArray(b.t) ? b.t.every(bare) : bare(b.t))), `Its figures are asked for by name alone, never with a size, a strike or a price (${JSON.stringify(asks)})`);
  must(!x.calls.some((c) => c.out || /\/(?:ask|summary|dossier|logo)/.test(c.url)), "Nothing leaves the site and no model is asked");
  must(!x.logs.some((t) => NAMED.test(t)), "No name in the console");
  must(x.errors.length === 0, `No page error (${x.errors.slice(0, 2)})`);
}

const busyless = (page, law, day) => page.waitForFunction(([w, d]) => document.getElementById("bkLaw").textContent.startsWith(w) && document.getElementById("bk").dataset.busy === "" && document.getElementById("bkAnswer").textContent.replace(/\u00a0/g, " ").includes(d), [law, day], { timeout: 45000 });

const WHOLE = {
  async head(L, x) { L.same([await words(x.page, "#bkName"), await words(x.page, "#bkStamp"), await words(x.page, "#bkListM"), await words(x.page, "#bkRiskM")], ["Main", "Close Dec 18, 2 of 3 at 23:16 TRT", "4, in your account, encrypted", "No margin, no advice"], "Its name, the time of its prices, where it is kept and what it is not"); L.same(await x.page.evaluate(() => ["data-ask-sel", "data-ask-sel-label"].map((k) => document.body.getAttribute(k)).concat(location.search)), [null, null, ""], "A question asked from this page takes no position with it"); },
  steady, figures, rows, order, picture, record, cursor, moves,
  async fits(L, x) {
    const { must, same } = L, f = await fits(L, x.page); same([f.x, f.y, f.over, f.cut], [0, 0, 0, []], "One screen at 1440 by 900 with nothing cut");
    await pause(x.page, 700);
    same(await x.page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").map((a) => [a.animationName || a.transitionProperty, a.effect.target.className, a.effect.pseudoElement].join(" "))), [], "Nothing moves at rest");
  },
  async reading(L, x) {
    const { same } = L, { page } = x;
    await page.click("#bkMeasure button:nth-of-type(2)"); await page.click("#bkHorizon button:nth-of-type(1)");
    await busyless(page, "Market-implied", "Dec 29");
    same(await page.evaluate(() => location.hash), "#by=options&days=5", "The reading and the reach are in the address, nothing else");
    const other = await refer(x, POSITIONS, { measure: "options", horizon: 5 });
    await figures(L, x, other); await rows(L, x, other); await picture(L, x, other);
    await page.click("#bkMeasure button:nth-of-type(1)"); await page.click("#bkHorizon button:nth-of-type(3)");
    await busyless(page, "Model-implied", "Jan 22");
    same(await page.evaluate(() => location.hash), "", "And leave it again");
  },
  async row(L, x, ref) {
    const { must, same } = L, { page } = x;
    await page.focus(".bk-scroll .lx-go"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.getElementById("bkSheet").open);
    same([await words(page, "#bkSheetT"), await page.$$eval(".bk-legs tbody th", (all) => all.map((n) => n.textContent))], ["Short 5 SYC302 Jan 8 60/55 put spread", ["\u22125 Jan 8 60 put", "+5 Jan 8 55 put"]], "A row opens on its legs");
    const facts = Object.fromEntries(await page.$$eval(".bk-f", (all) => all.map((n) => [n.firstChild.textContent, [...n.children].slice(1).map((c) => c.textContent)]))), r1 = ref.sheet.rows[1];
    same([facts["Profit so far"][1], facts.Theta[1], facts.Value], ["took in $600", "to Tuesday", [usd(r1.value), "SYC302 60.50 at 23:16 TRT"]], "With what was paid, when time passes and the price it stands on");
    same(facts.Today[0], usd(r1.day, true), "And what today did");
    same([facts["It can lose"], facts["It can make"]], [["At most \u2212$1,900", "at expiry"], ["At most +$600", "at expiry"]], "And the most it can lose and make: the spread's width less the credit, and the credit");
    await page.waitForFunction(() => document.querySelectorAll(".bk-legs thead th").length === 6, null, { timeout: 15000 }).catch(() => {});
    same([await page.$$eval(".bk-legs thead th", (all) => all.map((n) => n.textContent)), await page.$$eval(".bk-legs tbody tr", (all) => all.map((n) => [...n.querySelectorAll(".bk-q-c")].map((c) => c.textContent)))], [["Leg", "Volatility", "Model", "Bid", "Ask", "Value"], [["2.10", "2.30"], ["0.60", "0.70"]]], "The market's bid and ask stand beside the model's value");
    must((await words(page, ".bk-marks")).includes("Bid and ask of Dec 18, 23:41 TRT, SYC302 at 60.10. Closing there costs $850, $75 over the middle."), `With their day, their price and what closing there costs (${await words(page, ".bk-marks")})`);
    await page.keyboard.press("Escape"); await shut(page);
    must(await page.evaluate(() => document.activeElement.classList.contains("lx-go")), "Escape gives the focus back to the row");
  },
  async quick(L, x) {
    const { same } = L, { page } = x;
    await page.focus(".bk-scroll .lx-go"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.getElementById("bkSheet").open);
    same(await page.evaluate(async () => {
      const d = document.getElementById("bkSheet"), next = document.querySelectorAll(".bk-scroll .lx-go")[1];
      d.close(); next.click();
      await new Promise((done) => setTimeout(done, 150));
      return [d.open, Boolean(d.querySelector(".bk-acts .lx-btn")), d.contains(document.activeElement)];
    }), [true, true, true], "A row opened in the moment another closes stands there whole, with the focus");
    await page.keyboard.press("Escape"); await shut(page);
  },
  async change(L, x) {
    const { must, same } = L, { page } = x, stored = async () => openBooks((await account(x)).books).doc.books[0].p;
    await page.focus(".bk-scroll .lx-go"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.getElementById("bkSheet").open);
    await page.click("#bkSheet .bk-acts .lx-btn:has-text('Edit')"); await shut(page);
    await page.waitForFunction(() => document.getElementById("bkQ").value !== "");
    same([await page.inputValue("#bkQ"), await page.evaluate(() => document.activeElement.id)], ["-5 SYC302 2027-01-08 55/60 P spread @1.2", "bkQ"], "Edit writes the position as a line and leaves the reader in it");
    await type(page, "-6 SYC302 Jan 8 60/55 put spread 1.3");
    await reading(page, "ok"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelectorAll(".bk-scroll .lx-tr:not(.lx-th)")[1]?.querySelector("[data-k=q]").textContent === "\u22126", null, { timeout: 30000 });
    let doc = await stored();
    same([doc.length, doc[1].n, doc[1].e, doc[1].t], [4, -6, 1.3, "SYC302"], "An edit keeps its place and reaches the account");
    await x.settled();
    await page.click(".bk-scroll .lx-tr:nth-child(1) .lx-go"); await page.waitForFunction(() => document.getElementById("bkSheet").open);
    await page.click("#bkSheet .bk-acts .lx-btn:has-text('Remove')"); await shut(page);
    must(await page.waitForFunction(() => { const r = document.getElementById("bkRead"); return !r.hidden && r.dataset.kind === "note" && r.textContent.startsWith("Long 10 SYB201 Jan 15 145 calls removed."); }, null, { timeout: 20000 }).catch(() => null), "A removal says what went");
    same((await stored()).length, 3, "And it is gone from the account");
    await page.click("#bkRead .bk-near:has-text('Undo')");
    await page.waitForFunction(() => window.FlowsUI.bookStore.state().doc.books[0].p.length === 4);
    doc = await stored();
    same([doc.length, doc[0].t, doc[0].n], [4, "SYB201", 10], "Undo puts it back where it was");
  },
};
export async function whole(L, browser, { steps = Object.keys(WHOLE), ...o } = {}) {
  const x = await open(browser, { member: bookOf(POSITIONS), ...o });
  try {
    await x.settled();
    const ref = await refer(x, POSITIONS);
    for (const k of steps) await WHOLE[k](L, x, ref);
    privacy(L, x);
  } finally { await x.close(); }
}

export async function priced(L, browser, o = {}) {
  const { same } = L, list = POSITIONS.map((p, i) => (i === 3 ? { ...p, e: 9.5 } : p)), x = await open(browser, { member: bookOf(list), hash: "#by=options&days=5", ...o });
  try {
    await x.settled();
    same(await x.page.$$eval("#bkMeasure [aria-selected=true], #bkHorizon [aria-selected=true]", (all) => all.map((n) => (n.querySelector(".bk-long") || n).textContent)), ["Option prices", "Week"], "An address opens on its reading and its reach");
    const ref = await refer(x, list, { measure: "options", horizon: 5 });
    await figures(L, x, ref); await rows(L, x, ref); await picture(L, x, ref);
    await x.page.click("#bkMeasure button:nth-of-type(1)"); await busyless(x.page, "Model-implied", "Dec 29");
    same(await x.page.evaluate(() => location.hash), "#days=5", "Only what differs from the start is in the address");
    privacy(L, x);
  } finally { await x.close(); }
}

export async function ends(L, browser, o = {}) {
  const { must, same } = L, list = [POSITIONS[0], POSITIONS[1], POSITIONS[2], option("SYD403", -1, "C", 250, FAR, 9.5)], x = await open(browser, { member: bookOf(list), ...o }), { page } = x, whole = [["At expiry it can lose", "At most \u2212$29,150"], ["At expiry it can make", "No limit"]];
  const clear = () => page.evaluate(() => { const h = document.getElementById("bkEnds").parentNode, r = [...h.children].filter((n) => n.offsetWidth).map((n) => n.getBoundingClientRect()); return [h.scrollWidth - h.clientWidth, r.every((a, i) => i === 0 || a.left >= r[i - 1].right - 0.5), document.getElementById("bkListM").scrollWidth <= document.getElementById("bkListM").clientWidth]; });
  try {
    await x.settled();
    same([await endsShown(page), await clear()], [whole, [0, true, true]], "The book's own two ends: the call sold is covered by the shares of another line, and each name is taken at its own worst");
    const sheet = async (n) => { await page.click(`.bk-scroll .lx-tr:nth-child(${n}) .lx-go`); await page.waitForFunction(() => document.getElementById("bkSheet").open); const facts = Object.fromEntries(await page.$$eval("#bkSheet .bk-f", (all) => all.map((n1) => [n1.firstChild.textContent, [...n1.children].slice(1).map((c) => c.textContent)]))); await page.keyboard.press("Escape"); await shut(page); return [facts["It can lose"], facts["It can make"]]; };
    same([await sheet(1), await sheet(3), await sheet(4)], [[["At most \u2212$5,200", "at expiry"], ["No limit", "at expiry"]], [["At most \u2212$23,000"], ["No limit"]], [["No limit", "at expiry"], ["At most +$950", "at expiry"]]], "A bought call, shares, and the call sold: alone it loses without a limit");
    await page.waitForFunction(() => document.querySelector(".bk-past") && document.querySelector(".bk-past").textContent.trim() !== "", null, { timeout: 60000 }).catch(() => {});
    const past = async () => page.$eval(".bk-past", (n) => (n.offsetHeight ? n.textContent : null)), said = "The range knows only this past. The next can be worse.";
    same(await past(), null, "At 1440 by 900 the range's last sentence would take the picture's room");
    must((await page.$eval(".bk-slice .bk-lead small", (n) => n.title)).endsWith(said), "It ends the note the range carries");
    await page.setViewportSize({ width: 1920, height: 1080 }); await pause(page, 500);
    same([await past(), (await fits(L, page)).cut, await endsShown(page)], [said, [], whole], "On a larger screen it stands under the range, with nothing cut");
    await page.setViewportSize({ width: 1024, height: 768 }); await pause(page, 500);
    same([await endsShown(page), await clear()], [whole, [0, true, true]], "A tablet has room for the two ends beside its figures");
    await page.click("#bkTools .ui-seg button:nth-of-type(2)"); await pause(page, 300);
    same([await endsShown(page), await clear()], [[], [0, true, true]], "And leaves them out where the moves of the market take the line");
    await page.setViewportSize({ width: 390, height: 844 }); await pause(page, 500);
    same([(await page.$$eval("#bkRiskB .bk-greeks > *", (all) => all.map((n) => n.textContent))).slice(-4), await endsShown(page), await past()], [whole.flat(), [], null], "A phone has them under what moves the book, and no fourth line under the worst twentieth");
    await page.click(".bk-card:nth-of-type(3) summary"); await page.waitForFunction(() => document.querySelector(".bk-card[open] .bk-f"));
    same(await page.$$eval(".bk-card[open] .bk-f b", (all) => { const parts = []; for (const b of all) { const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); for (let t = walk.nextNode(); t; t = walk.nextNode()) for (const m of t.data.matchAll(/[\u2212+]?\$[\d,.]+/g)) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); parts.push([m[0], new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size]); } } return [parts.some(([v]) => v === "\u2212$23,000"), parts.filter(([, n]) => n > 1)]; }), [true, []], "And no amount of a row is broken across two lines, its sign on one and its figure on the next");
    await page.click("#bkInfo"); await page.waitForFunction((t) => document.body.innerText.includes(t), said, { timeout: 5000 }).catch(() => {});
    must(await page.evaluate((t) => document.body.innerText.includes(t), said), "There the sentence ends the note on the ranges");
    privacy(L, x);
  } finally { await x.close(); }
}

export async function hedged(L, browser, o = {}) {
  const { must } = L, list = [shares("SYD403", 100, 240), option("SYD403", 1, "P", 300, FAR, 60.5)], x = await open(browser, { member: bookOf(list), ...o });
  try {
    await x.settled();
    const ref = await refer(x, list), D = ref.field, off = D.tail.parts[1].es / D.tail.es;
    must(off < -2, `A put that takes nearly all of a share's loss (${off})`);
    await figures(L, x, ref, { brief: true }); await rows(L, x, ref); privacy(L, x);
  } finally { await x.close(); }
}

export async function bought(L, browser, o = {}) {
  const list = [option("SYB201", 10, "C", 140, X, 7), option("SYB201", 10, "P", 140, X, 6)], x = await open(browser, { member: bookOf(list), ...o });
  try {
    await x.settled();
    const ref = await refer(x, list);
    L.must(ref.more.record.list.some((d) => d.got > 4 * Math.abs(d.cut)), "A book that a large move pays many times its line");
    await record(L, x, ref); privacy(L, x);
  } finally { await x.close(); }
}

export async function typing(L, browser, { short = false, ...o } = {}) {
  const { must, same } = L, x = await open(browser, o), { page } = x;
  try {
    await x.settled();
    same([await words(page, "#bkName"), await words(page, "#bkListM"), await page.evaluate(() => document.activeElement.id)], ["Example", "An example from Dec 18. Type a position to start your own.", "bkQ"], "An empty book opens on a marked example with the line ready");
    const shown = (await x.world.send("GET", "/api/flows/book/example")).json, example = openBooks(shown.book).doc.books[0].p;
    await figures(L, x, await refer(x, example)); await rows(L, x, await refer(x, example));
    await page.click(".bk-scroll .lx-go"); await page.waitForFunction(() => document.getElementById("bkSheet").open);
    same(await page.$$eval("#bkSheet .bk-acts .lx-btn", (all) => all.length), 0, "An example cannot be edited");
    await page.click("#bkSheet .lx-x"); await shut(page);
    if (short) return;

    await type(page, "10 SYB201 Jan 15");
    same(await reading(page, "bad"), "Which strike?", "What is missing is asked for");
    must(await page.$eval("#bkAdd", (n) => n.hidden), "Nothing to add yet");
    await type(page, "10 SYB201 Jan 15 145 C 520");
    await page.waitForFunction(() => document.querySelector("#bkRead .bk-near"), null, { timeout: 15000 }).catch(() => {});
    same(await page.$$eval("#bkRead .bk-near", (all) => all.map((n) => n.textContent)), ["5.20 a share?"], "The price of a lot is doubted");
    await page.click("#bkRead .bk-near", { timeout: 3000 }).catch(() => {});
    same(await reading(page, "ok"), "Long 10 SYB201 Jan 15 145 callspaid $5,200Opened today", "And read as a share's once the reader says so");
    await type(page, "10 SYB201 Jan 14 145 C 5.20");
    must(/^Jan 14 is not a listed expiry\./.test(await reading(page, "date")), "A date that is not listed is not moved");
    same(await page.$$eval("#bkRead .bk-near", (all) => all.map((n) => n.textContent)), ["Jan 8", "Jan 15"], "The two nearest are offered");
    await page.click("#bkRead .bk-near:nth-of-type(2)");
    same(await reading(page, "ok"), "Long 10 SYB201 Jan 15 145 callspaid $5,200Opened today", "The reading before it is kept, and whether it was opened today");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.getElementById("bk").dataset.state === "book", null, { timeout: 30000 });
    same([await words(page, "#bkName"), await page.inputValue("#bkQ"), await page.evaluate(() => document.activeElement.id)], ["Main", "", "bkQ"], "Enter keeps it, clears the line and leaves it ready");
    await x.settled();
    same([(await account(x)).books, (await held(page)).place, await words(page, "#bkListM")], [null, "device", "1, kept on this device"], "It stays on the device");
    const one = [option("SYB201", 10, "C", 145, X, 5.2)], alone1 = await refer(x, one);
    await figures(L, x, alone1); await rows(L, x, alone1); await picture(L, x, alone1);
    await type(page, "-5 SYC302 8 60/55 put spread 1.20");
    must((await reading(page, "ok")).includes("Took Jan 8, the nearest listed expiry."), "A bare day says which expiry it took");
    await page.keyboard.press("Enter");
    must((await reading(page, "note")).includes("added. Took Jan 8, the nearest listed expiry."), "And says so again once kept");

    await page.focus("#bkQ");
    await page.evaluate(() => { const d = new DataTransfer(); d.setData("text", "100 SYD403 230\n2 SYD403 Feb 19 250 C\n3 SYD403 Feb 12 240 P 5\nhello there\n1 SYZ999 Jan 15 10 C"); const e = new Event("paste", { bubbles: true, cancelable: true }); Object.defineProperty(e, "clipboardData", { value: d }); document.getElementById("bkQ").dispatchEvent(e); });
    await page.waitForFunction(() => /not read\./.test(document.querySelector(".bk-sum")?.textContent || ""), null, { timeout: 20000 });
    same(await words(page, ".bk-sum"), "2 read, 3 not read.", "A pasted list is read line by line");
    const lost = await page.$$eval(".bk-p[data-bad]", (all) => all.map((n) => [n.firstChild.textContent, n.lastChild.firstChild.textContent]));
    same(lost, [["3 SYD403 Feb 12 240 P 5", "Feb 12 is not a listed expiry."], ["hello there", lost[1][1]], ["1 SYZ999 Jan 15 10 C", "SYZ999 is not covered here."]], "What could not be read is kept with its reason");
    await page.click(".bk-foot .lx-btn[data-kind=main]"); await shut(page);
    await page.waitForFunction(() => window.FlowsUI.bookStore.state().doc.books[0].p.length === 4);
    same(await words(page, "#bkPaste"), "3 not read", "And stays within reach");
    await page.click("#bkPaste"); await page.waitForFunction(() => document.querySelector(".bk-area")?.value.includes("SYZ999"));
    must(await page.evaluate(() => { const n = document.querySelector(".bk-area"), b = n.closest(".lx-sheet-b"); n.focus({ focusVisible: true }); const s = getComputedStyle(n), out = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth); return parseFloat(s.outlineWidth) >= 1.5 && n.getBoundingClientRect().top - out >= b.getBoundingClientRect().top - 0.5; }), "The ring of the box is whole, inside the sheet that scrolls");
    await page.fill(".bk-area", "1 SYB201 Jan 15 250 C 345");
    await page.waitForFunction(() => [...document.querySelectorAll(".bk-pl .bk-near")].some((n) => n.textContent.endsWith("a share?")), null, { timeout: 15000 }).catch(() => {});
    same(await page.$$eval(".bk-pl .bk-near", (all) => all.map((n) => n.textContent)), ["3.45 a share?"], "A price no option can have is doubted in a list too");
    await page.click(".bk-pl .bk-near", { timeout: 3000 }).catch(() => {});
    await page.waitForFunction(() => document.querySelector(".bk-pl .bk-p") && !document.querySelector(".bk-pl .bk-near"), null, { timeout: 15000 }).catch(() => {});
    same(await page.$$eval(".bk-pl .bk-p", (all) => all.map((n) => [...n.children].map((c) => c.textContent))), [["Long 1 SYB201 Jan 15 250 call", "paid $345"]], "And read as a share's once pressed");
    await page.keyboard.press("Escape"); await shut(page);
    await x.settled();
    const mine = await page.evaluate(() => window.FlowsUI.bookStore.state().doc.books[0].p), ref = await refer(x, mine);
    await figures(L, x, ref); await rows(L, x, ref);

    const again = await x.visit(); await x.settled(again);
    same([(await held(again)).books, await words(again, "#bkName")], [[["Main", 4]], "Main"], "The device keeps it across a visit");
    await again.close();
    privacy(L, x, ["Jan 14 145", "hello there"]);
  } finally { await x.close(); }
}

export async function shelves(L, browser, o = {}) {
  const { must, same } = L, x = await open(browser, { member: null, ...o }), { page } = x;
  const books = async () => page.$$eval(".bk-b-pick", (all) => all.map((n) => [n.firstChild.textContent, n.lastChild.textContent, n.getAttribute("aria-pressed")]));
  const sheet = async () => { await page.click("#bkPick"); await page.waitForFunction(() => document.getElementById("bkSheet").open && document.querySelector(".bk-b-pick")); };
  const put = (name) => page.fill(".bk-b-edit .bk-in", name).then(() => page.keyboard.press("Enter"));
  try {
    await x.settled();
    await page.evaluate((p) => window.FlowsUI.bookStore.edit((d) => window.FlowsUI.bookKit.putPosition(d, p)), POSITIONS[0]);
    await sheet();
    same(await books(), [["Main", "1 position, 1 leg", "true"]], "One book to begin with");
    same(await page.$$eval(".bk-home p", (all) => all.map((n) => n.textContent)), ["Kept only in this browser. Clearing this site's data deletes it.", "We send the names, never the sizes, to our server to fetch their figures.", "No position reaches our data feed, an AI model or a log."], "Where it is kept and what is sent is said, and nothing of a database that holds no copy");
    await put("main"); await page.waitForFunction(() => document.querySelector(".bk-fault").textContent);
    same(await words(page, ".bk-fault"), "Another book has that name.", "Two books cannot share a name");
    await put("Hedges <b>"); await page.waitForFunction(() => document.querySelectorAll(".bk-b-pick").length === 2);
    same(await books(), [["Main", "1 position, 1 leg", "false"], ["Hedges b", "Empty", "true"]], "A new book is opened, its name printed as text");
    for (const n of ["A", "B", "C"]) { await put(n); await page.waitForFunction((k) => [...document.querySelectorAll(".bk-b-pick b")].some((b) => b.textContent === k), n); }
    same([(await books()).length, await page.$$eval(".bk-b-edit", (all) => all.length)], [5, 0], "Five at most");
    await page.click(".bk-b:nth-child(5) .lx-btn:has-text('Delete')"); await page.click(".bk-b:nth-child(5) .lx-btn:has-text('Delete it?')");
    await page.waitForFunction(() => document.querySelectorAll(".bk-b-pick").length === 4);
    await page.click(".bk-b:nth-child(1) .bk-b-pick"); await shut(page);
    await page.waitForFunction(() => document.getElementById("bk").dataset.state === "book");
    same((await held(page)).at, 0, "A press opens a book");
    await sheet();
    await page.click(".bk-home .ui-seg button:nth-of-type(2)");
    await page.waitForFunction(() => window.FlowsUI.bookStore.state().place === "account", null, { timeout: 20000 });
    const kept = await account(x), local = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    same([openBooks(kept.books).doc.books.map((b) => b.n), kept.version], [["Main", "Hedges b", "A", "B"], 1], "The account copy holds every book");
    must(!/SYB201|Hedges/.test(local), "And the device keeps none of it");
    must(!/SYB201|Hedges/.test(JSON.stringify(x.world.rowOf("alice") || {}, (k, v) => (v instanceof Uint8Array ? Buffer.from(v).toString("latin1") : v))), "Nor can the stored row be read");
    must(((home) => home.includes("Kept encrypted in your account.") && home.includes("restore history for up to 30 days"))(await words(page, ".bk-home")), "The page says so, and how long a deleted copy lasts");
    await page.waitForFunction(() => document.querySelector(".bk-home .ui-seg button:nth-of-type(2)")?.getAttribute("aria-selected") === "true");
    await page.click(".bk-home .ui-seg button:nth-of-type(1)");
    await page.waitForFunction(() => window.FlowsUI.bookStore.state().place === "device", null, { timeout: 20000 });
    same([(await account(x)).books, (await held(page)).books.length], [null, 4], "Moving back leaves nothing in the account");
    await page.waitForFunction(() => document.querySelector(".bk-home .ui-seg button:nth-of-type(1)")?.getAttribute("aria-selected") === "true");
    await page.click(".bk-home .ui-seg button:nth-of-type(2)");
    await page.waitForFunction(() => window.FlowsUI.bookStore.state().place === "account", null, { timeout: 20000 });
    await page.waitForFunction(() => document.querySelector(".bk-home .ui-seg button:nth-of-type(2)")?.getAttribute("aria-selected") === "true");
    must((await account(x)).books !== null, "Moved again, to be deleted there");
    await page.click(".bk-home .lx-btn:has-text('Delete every book')"); await page.click(".bk-home .lx-btn:has-text('Delete all of them?')");
    await page.waitForFunction(() => window.FlowsUI.bookStore.state().doc === null);
    same([(await account(x)).books, x.world.rowOf(ALICE) || null], [null, null], "Delete means deleted, in the account");
    must(!/SYB201|Hedges/.test(await page.evaluate(() => JSON.stringify({ ...localStorage }))), "And on the device");
    await page.keyboard.press("Escape"); await shut(page); await x.settled();
    same(await words(page, "#bkName"), "Example", "And the example comes back");
    privacy(L, x);
  } finally { await x.close(); }
  const y = await open(browser, { ...o, key: false });
  try { await y.settled(); await y.page.click("#bkPick"); await y.page.waitForFunction(() => document.querySelector(".bk-home")); same(await y.page.$$eval(".bk-home .ui-seg", (all) => all.length), 0, "Without a key the account is not offered"); } finally { await y.close(); }
}

export async function odd(L, browser, o = {}) {
  const { must, same } = L, list = [option("SYE504", 3, "P", 90, X, 4), option("SYB201", 1, "P", 130, AT, 2), option("SYF605", 1, "C", 20, X, 1), option("SYB201", 2, "C", 145, X, 5)], x = await open(browser, { member: bookOf(list), ...o }), { page } = x;
  try {
    await x.settled();
    const got = await tableOf(page), ref = await refer(x, list);
    same([got[2].t.endsWith("130 put, expired"), got[3].t.endsWith("20 call, no stored prices"), got[2].value, got[2].odds, got[3].value], [true, true, "$0", "settled", "\u2014"], "An expired leg stands at what it paid, and a name without a card says so in its row");
    same(got[0].value, worth(ref), "The whole holds the one and leaves out the other");
    same(await words(page, "#bkListM"), "4, 3 valued, in your account, encrypted", "And the list says how many of its rows have a value");
    await figures(L, x, ref); await rows(L, x, ref); await picture(L, x, ref);
    await page.click(".bk-scroll .lx-tr:nth-child(1) .lx-go"); await page.waitForFunction(() => document.querySelector(".bk-marks"));
    same(await words(page, ".bk-marks"), "One volatility for this expiry; its curve is withheld.", "A withheld fit is named where it is used");
    await page.keyboard.press("Escape"); await shut(page);
    await page.click(".bk-scroll .lx-tr:nth-child(3) .lx-go"); await page.waitForFunction(() => document.querySelector(".bk-idle"));
    same(await words(page, ".bk-idle"), "No stored prices for this name. It is left out of every figure.", "The reason stands in its sheet");
    await page.keyboard.press("Escape"); await shut(page);
    privacy(L, x);
  } finally { await x.close(); }
}

export async function crowd(L, browser, o = {}) {
  const { must, same } = L, names = ["SYB201", "SYC302", "SYD403", "SYE504", "SPY"], at = { SYB201: 140, SYC302: 60, SYD403: 240, SYE504: 90, SPY: 700 };
  const list = Array.from({ length: 50 }, (_, i) => { const t = names[i % 5], k = at[t], w = k * 0.02 * (1 + (i % 4)); return { t, f: "iron condor", n: 1 + (i % 3), e: -0.8, legs: [[1, "P", k - 2 * w], [-1, "P", k - w], [-1, "C", k + w], [1, "C", k + 2 * w]].map(([q, y, v]) => ({ q, y, k: Math.round(v * 100) / 100, x: i % 2 ? X : "2027-01-08" })) }; });
  const x = await open(browser, { member: bookOf(list), ...o }), { page } = x;
  try {
    await x.settled(page, 90000);
    same([await words(page, "#bkListM"), (await tableOf(page)).length], ["50, in your account, encrypted", 51], "Two hundred legs in fifty rows");
    await figures(L, x, await refer(x, list), { brief: true });
    const f = await fits(L, page); same([f.x, f.y, f.over, f.cut], [0, 0, 0, []], "Still one screen");
    must(await page.evaluate(() => { const b = document.querySelector(".bk-scroll"); return b.scrollHeight > b.clientHeight + 200 && b.clientHeight > 180; }), "The rows scroll inside their own pane");
    await type(page, "1 SYB201 Jan 15 145 C 5"); await reading(page, "ok"); await page.keyboard.press("Enter");
    same(await reading(page, "bad"), "A book holds 200 legs.", "And no more than that");
  } finally { await x.close(); }
}

export async function race(L, browser, o = {}) {
  const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), ...o }), { page } = x;
  const elsewhere = async (books) => { const now = await account(x); return x.world.send("PUT", "/api/me/books", { tag: `"b${now.version}"`, body: { books } }); };
  const kept = async () => openBooks((await account(x)).books).doc.books[0].p.map((p) => p.t + p.n);
  const removeRow = async (n) => { await page.click(`.bk-scroll .lx-tr:nth-child(${n}) .lx-go`); await page.waitForFunction(() => document.getElementById("bkSheet").open); await page.click("#bkSheet .bk-acts .lx-btn:has-text('Remove')"); await shut(page); };
  try {
    await x.settled();
    same((await elsewhere(bookOf(POSITIONS.slice(1)))).status, 200, "Another tab takes the first position away");
    await removeRow(2);
    must((await reading(page, "note")).startsWith("Short 5 SYC302"), "This tab removes the one it shows");
    same(await kept(), ["SYD403100", "SYD4032"], "And that one goes, not the one now in its place");
    await elsewhere(bookOf([...POSITIONS.slice(2), option("SYE504", 1, "P", 90, X, 4)]));
    await page.click("#bkRead .bk-near:has-text('Undo')");
    same(await reading(page, "bad"), "It changed in another tab. Look again.", "Undo does not write over what another tab did");
    same(await kept(), ["SYD403100", "SYD4032", "SYE5041"], "The other tab's work stands");
    await page.waitForFunction(() => document.querySelectorAll(".bk-scroll .lx-tb .lx-tr").length === 3, null, { timeout: 30000 });
    await page.click(".bk-scroll .lx-tr:nth-child(3) .lx-go"); await page.waitForFunction(() => document.getElementById("bkSheet").open);
    await page.click("#bkSheet .bk-acts .lx-btn:has-text('Edit')"); await shut(page);
    await page.waitForFunction(() => document.activeElement.id === "bkQ" && document.getElementById("bkQ").value !== "", null, { timeout: 10000 });
    await elsewhere(bookOf(POSITIONS.slice(2)));
    await page.keyboard.press("Enter");
    same(await reading(page, "bad"), "It changed in another tab. Look again.", "An edit of a position that is gone is not guessed at");
    same(await kept(), ["SYD403100", "SYD4032"], "Nothing was written");
    same(await page.inputValue("#bkQ"), "+1 SYE504 2027-01-15 90 P @4", "The line keeps what was typed");
  } finally { await x.close(); }
}

const STAYS = async (L, browser, small, o) => {
  const { same } = L, x = await open(browser, { key: false, ...(small ? { size: [390, 844], touch: true } : {}), ...o }), { page } = x;
  const within = small ? ".bk-card[open]" : "#bkSheet";
  const legs = () => page.$$eval(`${within} .bk-legs tbody th`, (all) => all.map((n) => n.textContent));
  const stands = async (list) => {
    await page.evaluate(([id, v]) => { window.IEWTStorage.setFlowsBooks(id, v); window.dispatchEvent(new StorageEvent("storage", { key: null })); }, [ALICE, bookOf(list)]);
    await page.waitForFunction((n) => document.querySelectorAll(".bk-scroll .lx-tb .lx-tr:not([data-gone]), .bk-card").length === n, list.length, { timeout: 30000 });
    await x.settled();
  };
  const whose = () => page.$eval(".bk-of select", (n) => n.selectedOptions[0].textContent);
  try {
    await x.settled();
    await stands(POSITIONS);
    let moved = null;
    if (small) { await page.selectOption(".bk-of select", "2"); moved = await whose(); }
    if (small) await page.tap(".bk-card:has-text('SYC302') summary"); else await page.click(".bk-scroll .lx-tr:has-text('SYC302') .lx-go");
    await page.waitForSelector(`${within} .bk-legs`);
    const chosen = await legs();
    await stands(POSITIONS.slice(1));
    same([await legs(), chosen.length], [chosen, 2], "Another tab takes an earlier position away, and what stood open is still that position");
    if (small) same([await whose(), moved.startsWith("SYD403 ")], [moved, true], "And the moves shown are still of the position chosen");
    await stands(POSITIONS.slice(2));
    if (small) same(await page.$$eval(".bk-card[open]", (all) => all.length), 0, "Its own position gone, no other card stands open in its place");
    else same(await page.waitForFunction(() => !document.getElementById("bkSheet").open, null, { timeout: 8000 }).then(() => true, () => false), true, "Its own position gone, the sheet shuts");
  } finally { await x.close(); }
};

const DROPS = async (L, browser, o) => {
  let answer = () => {};
  const { same } = L, x = await open(browser, { member: bookOf([...POSITIONS, POSITIONS[1]]), ...o }), { page } = x, twin = ".bk-scroll .lx-tr:has-text('SYC302')";
  const rows = () => page.$$eval(".bk-scroll .lx-tb .lx-tr", (all) => [all.length, all.filter((n) => n.dataset.gone).length]);
  try {
    await x.settled();
    same(await rows(), [5, 0], "Two equal positions are held, each in a row of its own");
    await pause(page, 2600);
    x.hold["/api/me/books"] = new Promise((r) => { answer = r; });
    await page.click(`${twin} .lx-go`); await page.waitForFunction(() => document.getElementById("bkSheet").open);
    await page.click("#bkSheet .bk-acts .lx-btn:has-text('Remove')"); await shut(page);
    await page.mouse.move(0, 0); await page.hover(twin);
    await pause(page, 1800);
    same(await page.$$eval(".bk-scroll .lx-tr:hover", (all) => all.length), 1, "The account answers late, with the pointer on the row being removed");
    answer();
    await page.waitForFunction(() => document.querySelectorAll(".bk-scroll .lx-tb .lx-tr:not([data-gone])").length === 4, null, { timeout: 15000 }).catch(() => {});
    await x.settled();
    same(await rows(), [4, 0], "The row the reader removed is not held there struck");
  } finally { answer(); await x.close(); }
};

export async function identity(L, browser, { only = [false, true], drop = true, ...o } = {}) { for (const small of only) await STAYS(L, browser, small, o); if (drop) await DROPS(L, browser, o); }

const TROUBLE = {
  async pack(L, browser, o) {
    const { same } = L, x = await open(browser, { member: bookOf(POSITIONS), block: { fail: { "/api/flows/book/pack": 503 } }, ...o });
    try {
      await x.page.waitForSelector(".bk-hush .lx-btn", { timeout: 30000 });
      same(await words(x.page, ".bk-hush p"), "The stored prices did not load.", "A pack that fails says so");
      same(await x.page.$$eval("#bk button", (all) => all.filter((n) => n.getClientRects().length && !(n.textContent.trim() || n.getAttribute("aria-label"))).length), 0, "No button is without a name while there are no figures");
      x.fail = {}; await x.page.click(".bk-hush .lx-btn"); await x.settled();
      same([(await tableOf(x.page)).length, await x.page.$$eval("#bkPlot canvas", (all) => all.length), await x.page.$$eval(".bk-hush", (all) => all.length)], [5, 1, 0], "Trying again draws the book");
    } finally { await x.close(); }
  },
  async books(L, browser, o) {
    const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), block: { fail: { "/api/me/books": 503 } }, ...o });
    try {
      await x.page.waitForSelector(".bk-hush .lx-btn", { timeout: 30000 });
      must(await words(x.page, "#bkName") !== "Main" && !(await tableOf(x.page)).length, "Books that did not load are not an empty book");
      x.fail = {}; await x.page.click(".bk-hush .lx-btn"); await x.settled();
      same(await words(x.page, "#bkName"), "Main", "Trying again opens them");
    } finally { await x.close(); }
  },
  async none(L, browser, o) {
    const { same } = L, x = await open(browser, { stored: docs({ ideas: { rows: [] } }), ...o });
    try { await x.page.waitForSelector(".bk-hush", { timeout: 30000 }); same([await words(x.page, ".bk-hush p"), await x.page.evaluate(() => document.activeElement.id)], ["No example tonight. Type a position to begin.", "bkQ"], "No example is said, with the line ready"); } finally { await x.close(); }
  },
  async refused(L, browser, o) { await alone(L, browser, "refused", o); },
  async lost(L, browser, o) { await alone(L, browser, "lost", o); },
  async storage(L, browser, o) {
    const { same } = L, x = await open(browser, { block: { storage: true }, ...o });
    try { await x.settled(); await type(x.page, "10 SYB201 Jan 15 145 C 5.20"); await reading(x.page, "ok"); await x.page.keyboard.press("Enter"); same(await reading(x.page, "bad"), "This browser does not keep data for the site.", "A browser that keeps nothing says so"); await x.settled(); same((await tableOf(x.page)).length, 2, "And the book is still drawn"); } finally { await x.close(); }
  },
  async close(L, browser, o) {
    const { same } = L, x = await open(browser, { member: bookOf(POSITIONS), strips: null, ...o });
    try { await x.settled(); const ref = await reference(x.world, POSITIONS, {}); same([await words(x.page, "#bkStamp"), await words(x.page, "#bkValue")], ["Close Dec 18", worth(ref)], "Without a live price the close is used and named"); } finally { await x.close(); }
  },
  async unread(L, browser, o) {
    const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), spoil: true, ...o }), { page } = x;
    try {
      await page.waitForSelector(".bk-hush .lx-btn", { timeout: 30000 });
      same(await words(page, ".bk-hush p"), "The copy in your account could not be read.", "A copy that cannot be opened is said");
      await type(page, "1 SYB201 Jan 15 145 C 5"); await reading(page, "ok"); await page.keyboard.press("Enter");
      same(await reading(page, "bad"), "Your account copy could not be read.", "And nothing is written over it");
      must(x.world.rowOf(ALICE), "The sealed row is still there");
      await page.keyboard.press("Escape"); await page.click("#bkPick"); await page.waitForFunction(() => document.getElementById("bkSheet").open);
      same(await page.$$eval("#bkSheet .lx-sheet-b button", (all) => all.map((n) => n.textContent)), ["Try again", "Delete it"], "Two ways on, both the reader's");
      await page.click("#bkSheet .lx-sheet-b button:has-text('Delete it')"); await page.click("#bkSheet .lx-sheet-b button:has-text('Delete the account copy?')");
      await x.settled();
      same([await words(page, "#bkName"), x.world.rowOf(ALICE) || null], ["Example", null], "Deleting it starts over");
    } finally { await x.close(); }
  },
};
async function alone(L, browser, noWorker, o) {
  const { must } = L, { ms = 60000, ...rest } = o, x = await open(browser, { member: bookOf(POSITIONS), noWorker, ...rest });
  try { await x.settled(x.page, ms); await figures(L, x, await refer(x, POSITIONS)); must(x.errors.length === 0, `No page error without a worker (${x.errors.slice(0, 2)})`); } finally { await x.close(); }
}
export async function still(L, browser, o = {}) {
  const { must, same } = L, seen = [];
  for (const motion of [false, true]) {
    const x = await open(browser, { member: bookOf(POSITIONS), motion, ...o });
    try {
      await x.settled(); await pause(x.page, 900);
      seen.push(await x.page.evaluate(async () => {
        const own = window.requestAnimationFrame, asked = [];
        window.requestAnimationFrame = (f) => { asked.push(String(new Error().stack).split("\n").map((l) => (/([\w.-]+\.js)\S*?:(\d+):(\d+)/.exec(l) || []).slice(1).join(":")).filter(Boolean).slice(0, 3).join(" < ")); return own(f); };
        await new Promise((r) => { setTimeout(r, 1500); });
        const cv = document.querySelector("#bkPlot canvas"), d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
        let sum = 2166136261;
        for (let i = 0; i < d.length; i++) sum = Math.imul(sum ^ d[i], 16777619);
        return { asked, running: document.getAnimations().filter((a) => a.playState === "running").length, sum: sum >>> 0, lit: d.some((v) => v > 0) };
      }));
      privacy(L, x);
    } finally { await x.close(); }
  }
  must(seen.every((s) => s.lit), "The picture is drawn");
  const rim = browser.browserType().name() === "webkit" ? /^flows-glass\.js/ : null;
  same(seen.map((s) => [s.asked.filter((from) => !(rim && rim.test(from))), s.running]), [[[], 0], [[], 0]], "Nothing moves once it has settled, with motion or without");
  same(seen[0].sum, seen[1].sum, "And both readers see the same picture");
}

export async function live(L, browser, o = {}) {
  let line; const gate = new Promise((r) => { line = r; });
  const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), strips: null, rail: true, hold: { "/assets/js/flows-rt.js": gate }, ...o }), { page } = x;
  const value = (want) => page.waitForFunction((w) => document.getElementById("bkValue").textContent === w, want, { timeout: 20000 }).then(() => true, () => false);
  const quiet = () => page.evaluate(() => document.getElementById("bk").dataset.busy === "");
  try {
    await x.settled();
    const first = await reference(x.world, POSITIONS, {}), answer = await words(page, "#bkAnswer");
    const quotes = { SPY: 703.5, SYB201: 140.4, SYC302: 60.1, SYD403: 240.2 }, marked = await reference(x.world, POSITIONS, { prices: quotes });
    const moved = { ...quotes, SYB201: 152, SPY: 716 }, at = NOW + 20000, far = await reference(x.world, POSITIONS, { prices: moved, now: at });
    same([await words(page, "#bkValue"), await words(page, "#bkStamp")], [worth(first), "Close Dec 18"], "Before the live line answers the close stands");
    line();
    for (let i = 0; i < 100 && !x.rail; i++) await pause(page, 200);
    must(!!x.rail, "The page asks the live line for prices");
    same(x.calls.filter((c) => c.m === "WS" && c.url.includes("?")).map((c) => c.url), ["/api/rt/ws?k=px"], "It joins the line of prices every member has, and names no name");
    x.rail.hello(quotes, NOW);
    must(await value(worth(marked)), `A live price values the book at once (${await words(page, "#bkValue")} for ${worth(marked)})`);
    same(await words(page, "#bkStamp"), "Prices of 23:17 TRT", "With the time the newest of them was quoted");
    same([await words(page, "#bkAnswer"), await quiet()], [answer, true], "A small move does not draw new paths");
    await page.evaluate((v) => { window.__bookAt = v; }, at);
    x.rail.tick(moved, at);
    must(await value(worth(far)), `A large one values it too (${await words(page, "#bkValue")} for ${worth(far)})`);
    await page.waitForFunction((was) => document.getElementById("bkAnswer").textContent !== was && document.getElementById("bk").dataset.busy === "", answer, { timeout: 45000 }).catch(() => {});
    await figures(L, x, far); await picture(L, x, far);
    must(x.calls.filter((c) => c.url.startsWith("/api/flows/book/pack")).length === 1, "Without asking for the stored figures again");
    privacy(L, x);
  } finally { line(); await x.close(); }
}

export async function trouble(L, browser, { only = Object.keys(TROUBLE), ...o } = {}) { for (const k of only) await TROUBLE[k](L, browser, o); }

const settledValue = (page, want, ms = 20000) => page.waitForFunction((w) => document.getElementById("bkValue").textContent === w, want, { timeout: ms }).then(() => true, () => false);
const notes = (page) => page.$$eval(".bk-scroll .lx-tb .lx-tr", (all) => all.map((r) => [r.querySelector(".lx-tk").textContent, r.querySelector(".bk-model").textContent]));
const unlive = async (L, page, what) => L.must(!/\blive\b/i.test(await page.evaluate(() => [".bk-head", "#bk"].map((q) => document.querySelector(q).innerText).join(" "))), `The page does not call a price live by itself (${what})`);
const AGES = {
  async stale(L, browser, o) {
    const { same } = L, x = await open(browser, { member: bookOf(POSITIONS), head: freshHead({ state: "stale" }), ...o });
    try { await x.settled(); same([await words(x.page, "#bkStamp"), await words(x.page, "#bkValue"), await notes(x.page)], ["Close Dec 18", worth(await reference(x.world, POSITIONS, {})), POSITIONS.map((p, i) => [p.t, i === 3 ? "model" : ""])], "Prices past their time are not used, and nothing says they are"); await unlive(L, x.page, "stale"); } finally { await x.close(); }
  },
  async weekend(L, browser, o) {
    const { must, same } = L, now = Date.parse("2026-12-19T15:00:00Z"), read = "2026-12-18T21:00:00Z", strips = { ...STRIPS, session: "2026-12-18", fresh: { ...STRIPS.fresh, readAt: read, session: "2026-12-18" } };
    const x = await open(browser, { member: bookOf(POSITIONS), now, strips, head: freshHead({ state: "closed", readAt: read, session: "2026-12-18", liveUntil: 0, staleAt: now + 86400000 }), ...o });
    try {
      await x.settled();
      const ref = { ...(await reference(x.world, POSITIONS, { now, prices: livePrices(POSITIONS, strips) })), today: "2026-12-19" };
      same([await words(x.page, "#bkStamp"), await words(x.page, "#bkValue")], ["Close Dec 18, 2 of 3 at 00:00 TRT", worth(ref)], "On a Saturday the last prices are used with their time");
      must((await words(x.page, "#bkDay")).endsWith("Friday"), `And the change is Friday's (${await words(x.page, "#bkDay")})`);
      await figures(L, x, ref); await unlive(L, x.page, "weekend");
    } finally { await x.close(); }
  },
  async late(L, browser, o) {
    const { same } = L, strips = { ...STRIPS, fields: [...STRIPS.fields, "qa"], rows: { SPY: [...STRIPS.rows.SPY, 4], SYB201: [...STRIPS.rows.SYB201, 5], SYC302: [...STRIPS.rows.SYC302, 900] } };
    const x = await open(browser, { member: bookOf(POSITIONS), strips, ...o });
    try {
      await x.settled();
      same([await words(x.page, "#bkStamp"), await notes(x.page)], ["Close Dec 18, 2 of 3 at 23:15 TRT", [["SYB201", ""], ["SYC302", "23:01 TRT"], ["SYD403", "Dec 18"], ["SYD403", "model, Dec 18"]]], "A price older than the rest says its own time in its own row");
      await unlive(L, x.page, "late");
    } finally { await x.close(); }
  },
  async later(L, browser, o) {
    const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), head: freshHead({ liveUntil: NOW + 1000, staleAt: NOW + 3000 }), ...o }), { page } = x;
    try {
      await x.settled();
      same(await words(page, "#bkStamp"), "Close Dec 18, 2 of 3 at 23:16 TRT", "While they are in time the prices stand");
      await pause(page, 2000);
      const at = NOW + 4 * MIN, ref = await reference(x.world, POSITIONS, { now: at });
      await page.evaluate((v) => { window.__bookAt = v; }, at);
      must(await settledValue(page, worth(ref)), `Once their time has passed the close comes back by itself (${await words(page, "#bkValue")} for ${worth(ref)})`);
      same(await words(page, "#bkStamp"), "Close Dec 18", "And the stamp with it");
    } finally { await x.close(); }
  },
  async nightly(L, browser, o) {
    let beat; const gate = new Promise((r) => { beat = r; }), now = Date.parse("2026-12-21T22:30:00Z");
    const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), now, strips: null, hold: { "/api/flows/now": gate }, ...o }), { page } = x;
    try {
      await x.settled();
      same(await words(page, "#bkStamp"), "Close Dec 18", "The page opens on the session that is stored");
      for (const [id, doc] of Object.entries(docs({}, "2026-12-21"))) x.world.f.put(id, doc);
      x.beat = { keys: { meta: { session: "2026-12-21" } } };
      beat();
      const fresh = await reference(x.world, POSITIONS, { now });
      must(fresh.pack.session === "2026-12-21" && await settledValue(page, worth(fresh), 30000), `A newer night is read while the page is open (${await words(page, "#bkValue")} for ${worth(fresh)})`);
      await x.settled();
      same(await words(page, "#bkStamp"), "Close Dec 21", "With its date");
      await figures(L, x, fresh);
    } finally { beat(); await x.close(); }
  },
};
export async function ages(L, browser, { only = Object.keys(AGES), ...o } = {}) { for (const k of only) await AGES[k](L, browser, o); }

export async function attempt(L, browser, o = {}) {
  const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), ...o }), { page } = x, more = option("SYB201", 5, "P", 135, "2027-01-08", 2.2);
  const filled = () => page.evaluate(() => [...document.querySelectorAll(".bk button")].filter((b) => b.offsetParent && (b.matches(".bk-add") || b.dataset.kind === "main")).map((b) => b.textContent));
  const table = () => page.$$eval("#bkTrialB tbody tr", (all) => all.map((r) => [...r.children].map((c) => c.textContent)));
  try {
    await x.settled();
    const own = await refer(x, POSITIONS), both = await refer(x, [...POSITIONS, more]), before = [await words(page, "#bkAnswer"), await words(page, "#bkValue"), (await tableOf(page)).length];
    await type(page, "5 SYB201 Jan 8 135 P 2.2"); await reading(page, "ok");
    same(await filled(), ["Add"], "One thing to press");
    await page.click("#bkTry");
    await page.waitForFunction(() => document.getElementById("bk").dataset.trial === "1" && document.getElementById("bk").dataset.busy === "", null, { timeout: 45000 });
    const pair = (f) => drawnPair(f(own), f(both)), day = "Jan 22", M = await page.evaluate(([a, b]) => [a, b].map((v) => window.FlowsUI.F.money(v, true)), [own.sheet.greeks.market, both.sheet.greeks.market]);
    same(await table(), [[`One time in twenty, ${day}`, ...pair((r) => -r.field.tail.var)], ["That twentieth, on average", ...pair((r) => -r.field.tail.es)], ["One standard deviation, a session", ...pair((r) => r.field.drivers.sd).map((t) => t.replace("+", "\u00b1 "))], ["Delta as SPY", ...M], ["Vega a point", ...[own, both].map((r) => usd(r.sheet.greeks.vega, true))], ["Theta to Tuesday", ...[own, both].map((r) => usd(r.sheet.theta.sum, true))]], "A line tried stands beside the book without it, on the same paths");
    same([await words(page, "#bkTrialT"), await words(page, "#bkTrialM"), await filled()], ["Long 5 SYB201 Jan 8 135 puts", "paid $1,100", ["Add it"]], "Named, with what it costs, and still one thing to press");
    must((await words(page, "#bkAnswer")).startsWith("With it: "), `The answer speaks of the book with it (${await words(page, "#bkAnswer")})`);
    must((await page.$$eval("#bkPlot .bk-ghost", (all) => all.length)) === 3 && !(await page.$$eval("#bkTrial *", (all) => all.map((n) => n.textContent).join(" "))).match(/best|better|rank|should/i), "The book without it is drawn behind, and nothing is recommended");
    same((await tableOf(page)).length, before[2], "Nothing is kept yet");
    await page.click("#bkTrialX");
    await page.waitForFunction(() => document.getElementById("bk").dataset.trial === "");
    same([await words(page, "#bkAnswer"), await words(page, "#bkValue"), openBooks((await account(x)).books).doc.books[0].p.length], [before[0], before[1], 4], "Left out, everything is as it was");
    await page.click("#bkTry");
    await page.waitForFunction(() => document.getElementById("bk").dataset.trial === "1" && document.getElementById("bk").dataset.busy === "", null, { timeout: 45000 });
    await page.click("#bkTrialAdd");
    await page.waitForFunction(() => document.querySelectorAll(".bk-scroll .lx-tb .lx-tr").length === 5, null, { timeout: 30000 });
    await x.settled();
    same([openBooks((await account(x)).books).doc.books[0].p.length, await page.evaluate(() => document.getElementById("bk").dataset.trial)], [5, ""], "Kept, it is a position like the others");
    await figures(L, x, both);
    privacy(L, x);
  } finally { await x.close(); }
}

const LARGE = () => [option("SYB201", 1400, "C", 145, X, 5.2), { t: "SYC302", f: "vertical", n: -9000, e: 1.2, legs: [{ q: 1, y: "P", k: 60, x: "2027-01-08" }, { q: -1, y: "P", k: 55, x: "2027-01-08" }] }, shares("SYD403", 6000, 230), option("SYD403", -300, "C", 250, FAR, 9), option("SYB201", 2500, "P", 125, X, 1.1)];
const cutFigures = (page) => page.evaluate(() => { const bad = [], span = document.createRange(); for (const c of document.querySelectorAll(".bk-total .lx-tc, .bk-scroll .lx-tb .lx-tc")) { const head = c.closest(".lx-th") ? 4 : 0; if (["t", "tail"].includes(c.dataset.k) || !c.textContent.trim() || !c.getBoundingClientRect().width) continue; span.selectNodeContents(c); const t = span.getBoundingClientRect(), b = c.getBoundingClientRect(); if (t.left < b.left - 1 - head || t.right > b.right + 1 + head || b.right > innerWidth) bad.push(c.dataset.k + ":" + c.textContent); } return bad; });
const LARGE_HEADS = ["Position", "Qty", "Value", "Profit so far", "Share of the tail", "Chance of profit", "Delta", "Theta"];
const headsOf = (page) => page.$$eval(".bk-total .lx-th .lx-tc", (n) => n.filter((c) => c.getBoundingClientRect().width > 0).map((c) => c.textContent.trim()));
export async function large(L, browser, { sizes: list = [[1440, 900], [1024, 768], [390, 844]], ...o } = {}) {
  const { must, same } = L, all = LARGE(), SAID = LARGE_HEADS;
  for (const [w, h] of list) {
    const x = await open(browser, { member: bookOf(all), size: [w, h], touch: w < 640, ...o }), { page } = x;
    try {
      await x.settled();
      const ref = await refer(x, all), heads = () => headsOf(page), moved = await page.evaluate(([list, day]) => list.map((m) => window.FlowsUI.F.pct(Math.expm1(m * day), 1, true)), [ref.grid.moves.filter((m) => m !== 0), ref.grid.day]);
      const G = ref.sheet.greeks, theta = usd(ref.sheet.theta.sum, true);
      must((await words(page, ".bk-greeks")).includes("Theta to Tuesday" + theta), `Theta of the whole at ${w} (${theta} in ${await words(page, ".bk-greeks")})`);
      must(Math.abs(G.dollars) > 1e6, "A book of more than a million");
      if (w < 640) {
        const got = await page.$$eval(".bk-moved li", (n) => n.map((li) => [li.firstChild.textContent, li.lastChild.textContent, li.getBoundingClientRect().right <= innerWidth && li.lastChild.scrollWidth <= li.lastChild.clientWidth + 1]));
        const money = await page.evaluate((list) => list.map((v) => window.FlowsUI.F.money(v, true, Math.abs(v) >= 1e4 && Math.abs(v) < 1e6 ? 0 : undefined)), ref.grid.total.filter((v, j) => ref.grid.moves[j] !== 0));
        same(got, moved.map((t, j) => [t, money[j], true]), "Every move of the market is a row on a phone, none off the side");
        same(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, "And nothing runs off the page");
        continue;
      }
      const first = await heads(), f = await fits(L, page);
      same([f.x, f.y, f.over, f.cut], [0, 0, 0, []], `One screen at ${w} by ${h}, no figure cut by its pane`);
      must(SAID.every((t) => first.includes(t)), `Every figure has its column at ${w} (${first})`);
      same(await cutFigures(page), [], `And none is cut at ${w}`);
      if (w > 1200) {
        await rows(L, x, ref);
        const D = ref.field, off = D.tail.parts.slice().sort((a, b) => a.es - b.es)[0], v = off.es / D.tail.es;
        must(v < -0.02, `A position of this book offsets its tail (${v})`);
        await page.click(`.bk-scroll .lx-tr:nth-child(${off.i + 1}) .lx-go`); await page.waitForFunction(() => document.getElementById("bkSheet").open);
        same(await page.$$eval(".bk-f", (all) => all.map((n) => [n.firstChild.textContent, n.children[1].textContent]).find(([t]) => t === "Share of the tail")[1]), tailSaid(v), "Its own sheet says so in the row's words");
        await page.keyboard.press("Escape"); await shut(page);
      }
      if (w < 1200) { await page.click("#bkTools .ui-seg button:nth-of-type(2)"); await page.waitForFunction(() => document.querySelectorAll(".bk-total .lx-th .lx-tc[data-k^=m]").length === 6, null, { timeout: 8000 }).catch(() => {}); }
      const seen = await heads();
      must(moved.every((t) => seen.includes(t)), `Every move of the market has its column at ${w} (${seen})`);
      same(x.errors, [], `No page error at ${w}`);
      same(await cutFigures(page), [], `Whole, at ${w}`);
      await rowsMoves(L, page, ref, w);
    } finally { await x.close(); }
  }
}
async function rowsMoves(L, page, ref, w) {
  const got = await tableOf(page), said = await page.evaluate((list) => list.map((v) => window.FlowsUI.F.money(v, true, Math.abs(v) >= 1e4 && Math.abs(v) < 1e6 ? 0 : undefined)), ref.grid.total);
  L.same([0, 1, 2, 4, 5, 6].map((j) => got[0]["m" + j]), [0, 1, 2, 4, 5, 6].map((j) => said[j]), `With the book's own figures at ${w}`);
}

const GOOGLE_FIRST = '--font-text: "Google Sans", system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;';
export async function late(L, browser, { mutate = {}, ...o } = {}) {
  const { must, same } = L;
  let guessed = 0;
  const x = await open(browser, { member: bookOf(LARGE()), size: [1440, 900], hold: { "/assets/fonts/GoogleSans-latin.woff2": new Promise((r) => setTimeout(r, 3000)) }, mutate: { "/assets/css/flows.css": (b) => { guessed = b.split(GOOGLE_FIRST).length - 1; return b.replace(GOOGLE_FIRST, '--font-text: "Google Sans", monospace;'); }, ...mutate }, ...o }), { page } = x;
  try {
    await x.settled();
    await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
    await page.waitForTimeout(400);
    must(guessed === 1, "A wide face stands in while the book's own face is late");
    const first = await headsOf(page);
    must(LARGE_HEADS.every((t) => first.includes(t)), `A face that arrives late costs no figure its column (${first})`);
    same(await cutFigures(page), [], "And none is cut once it has come");
    same(x.errors, [], "No page error with a late face");
  } finally { await x.close(); }
}

export async function today(L, browser, o = {}) {
  const { must, same } = L, D = "2026-12-21", list = [option("SYB201", -2, "P", 145, D, 4), option("SYB201", 3, "C", 140, D, 2), shares("SYD403", 100, 230)], x = await open(browser, { member: bookOf(list), ...o }), { page } = x;
  try {
    await x.settled();
    const ref = await refer(x, list), row = (i) => ref.sheet.rows.find((r) => r.i === i), got = await page.$$eval(".bk-scroll .lx-tb .lx-tr", (all) => all.map((r) => (r.querySelector(".bk-watch") || { textContent: "" }).textContent));
    same(got, ["expires today, in the money", "expires today", ""], "An option on its last day says so in its row, sold or bought");
    must(row(0).value < -2 * 100 * 2 && row(1).value > 3 * 100 * 3, `And is worth more than exercising it pays until the close (${row(0).value.toFixed(1)}, ${row(1).value.toFixed(1)})`);
    await figures(L, x, ref); await rows(L, x, ref); await picture(L, x, ref);
    await page.click(".bk-scroll .lx-tr:nth-child(1) .lx-go"); await page.waitForFunction(() => document.getElementById("bkSheet").open);
    same(await page.$$eval(".bk-watches li", (all) => all.map((n) => n.textContent)), ["Expires at today's close. It pays $2.00 a share at this price."], "Its sheet says when and what it pays");
    await page.keyboard.press("Escape"); await shut(page);
    privacy(L, x);
  } finally { await x.close(); }
}

export async function phone(L, browser, o = {}) {
  const { must, same } = L, x = await open(browser, { member: bookOf(POSITIONS), size: [390, 844], touch: true, ...o }), { page } = x;
  try {
    await x.settled();
    const ref = await refer(x, POSITIONS), units = widest([]).value;
    await figures(L, x, ref, { size: 390 });
    const named = await page.$$eval("#bkPlot svg text", (all) => all.map((n) => { const r = n.getBoundingClientRect(); return [n.textContent, n.getAttribute("class"), r.left, r.right, r.top, r.bottom]; })), dated = named.filter(([t]) => /^SY[A-Z]\d{3} |^\d (?:expiries|dates)/.test(t)), plot = await page.$eval("#bkPlot", (n) => { const r = n.getBoundingClientRect(); return [r.left, r.right]; });
    must(dated.some(([t, c]) => t === "SYC302 report" && c.includes("bk-amber")), `A dotted line on a phone is named, a report first of all (${dated.map(([t]) => t)})`);
    must(dated.every(([, , l, r]) => l >= plot[0] - 1 && r <= plot[1] + 1) && dated.every((a, i) => dated.every((b, j) => i >= j || a[3] <= b[2] || b[3] <= a[2] || a[5] <= b[4] || b[5] <= a[4])), `Inside the picture and clear of each other (${JSON.stringify(dated)})`);
    const order = await page.evaluate(() => ["bkEntry", "bkAnswer", "bkField", "bkList", "bkRisk", "bkGrid"].map((i) => document.getElementById(i).getBoundingClientRect().top));
    must(order.every((v, i) => i === 0 || v > order[i - 1]), `The line, the answer, the picture, the rows, the risk, the moves (${order.map(Math.round)})`);
    const bar = await page.evaluate(() => { const b = document.querySelector(".fx-tabs"); return b ? b.getBoundingClientRect().top : innerHeight; }), first = await page.$eval(".bk-card summary", (n) => n.getBoundingClientRect().bottom);
    must(first < bar, `The first row stands above the tab bar (${Math.round(first)} of ${Math.round(bar)})`);
    same(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, "Nothing runs off the side");
    must((await page.$$eval("#bkUnder .ui-seg button, .bk-box, .bk-card summary, #bkPick, #bkInfo", (all) => all.map((n) => { const r = n.getBoundingClientRect(); return [n.textContent.slice(0, 12), Math.round(r.height)]; }))).every(([, v]) => v >= 24), "Controls can be touched");
    same(await page.$$eval(".bk-card-v b", (all) => all.map((n) => n.lastChild.textContent)), ref.sheet.rows.map((r) => usdTo(r.value, widest([r]).value)), "Each row has its value");
    must((await page.$$eval(".bk-card-v", (all) => all.map((n) => n.getBoundingClientRect().right))).every((v) => v <= 390), "Inside the screen");
    same(await page.$$eval(".bk-card-v .bk-model", (all) => all.map((n) => n.textContent)), ["Dec 18", "model, Dec 18"], "And the date of a price that is not today's");
    await page.tap(".bk-card summary"); await page.waitForSelector(".bk-card[open] .bk-fs");
    must((await words(page, ".bk-card[open]")).includes("+10 Jan 15 145 call"), "A row opens in place");
    const total = await page.evaluate((list) => list.map((v) => window.FlowsUI.F.money(v, true, Math.abs(v) >= 1e4 && Math.abs(v) < 1e6 ? 0 : undefined)), ref.grid.total);
    same(await page.$$eval(".bk-moved li", (all) => all.map((n) => [n.lastChild.textContent, n.getBoundingClientRect().right <= innerWidth])), [0, 1, 2, 4, 5, 6].map((j) => [total[j], true]), "The moves of the market are rows, whole");
    await page.selectOption(".bk-of select", "1");
    const one = await page.evaluate((list) => list.map((v) => (Math.abs(v) < 0.5 ? "$0" : window.FlowsUI.F.money(v, true, Math.abs(v) >= 1e4 && Math.abs(v) < 1e6 ? 0 : undefined))), ref.grid.rows[1].v);
    same(await page.$$eval(".bk-moved li b", (all) => all.map((n) => n.textContent)), [0, 1, 2, 4, 5, 6].map((j) => one[j]), "Of the whole book or of one position");
    same(await page.$$eval("#bkRiskB .bk-dates li", (all) => all.map((n) => n.textContent)), ["Dec 30SYC302 ex-dividend", "Jan 4SYD403 ex-dividend, estimated", "Jan 6SYC302 report", "Jan 8SYC302 expiry", "Jan 15SYB201 expiry", "Feb 19SYD403 expiry"], "Dates ahead are said with the risk");
    await record(L, x, ref);
    const box = await page.$eval("#bkPlot", (n) => { n.scrollIntoView({ block: "center" }); const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    await page.touchscreen.tap(box[0] + box[2] * 0.55, box[1] + box[3] * 0.7); await pause(page, 200);
    must(/^\d+(?:\.\d)?%below/.test(await words(page, "#bkSaid")), `A tap reads a chance (${await words(page, "#bkSaid")})`);
    same(units, 1, "No unit without a row");
    await reach(L, page);
    privacy(L, x);
  } finally { await x.close(); }
}

const SIZES = [[2560, 1440], [1920, 1080], [1440, 820], [1280, 800], [1024, 768]];
export async function sizes(L, browser, { list = SIZES, ...o } = {}) {
  const { same, must } = L, x = await open(browser, { member: bookOf(POSITIONS), size: list[0], ...o }), { page } = x;
  try {
    await x.settled();
    for (const [w, h] of list) {
      await page.setViewportSize({ width: w, height: h }); await pause(page, 500);
      const f = await fits(L, page); same([f.x, f.y, f.over, f.cut], [0, 0, 0, []], `One screen at ${w} by ${h}, nothing cut`);
      must(await page.evaluate(() => { const a = document.getElementById("bkField").getBoundingClientRect(), b = document.getElementById("bk").getBoundingClientRect(); return a.height > 0.36 * innerHeight && b.bottom <= innerHeight; }), `The picture leads at ${w} by ${h}`);
    }
    for (const w of [390, 320]) { await page.setViewportSize({ width: w, height: 844 }); await pause(page, 500); same(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, `Nothing runs off the side at ${w}`); }
    await page.setViewportSize({ width: list[0][0], height: list[0][1] }); await pause(page, 500);
    same([await page.evaluate(() => [".bk-total .lx-table", ".bk-scroll .lx-table", ".bk-card"].map((q) => document.querySelectorAll(q).length)), (await tableOf(page)).length], [[1, 1, 0], POSITIONS.length + 1], "Wide again after a phone's width, one table of each and every position once");
  } finally { await x.close(); }
}

export { ORIGIN, FAR, shares };

const PUT_AT = Date.parse("2026-08-24T15:00:00Z");
export async function entries(L, browser, o = {}) {
  const { must, same } = L, api = strategyWorld(PUT_AT), T = "SYX101", dressed = (html, slug) => bookShell(assetShell(designShell(html, true), true), slug, true);
  const engine = api("strategy", new URL(`${ORIGIN}/x?t=${T}&expiry=2026-10-16`)).engine;
  {
    const x = await open(browser, { ...o, now: PUT_AT, path: `/flows/strategy/?t=${T}`, page: dressed(FLOWS_PAGES.strategyPage({ username: ALICE }), "strategy"), api }), { page } = x;
    try {
      const button = page.locator(".bk-put").first();
      await button.waitFor({ state: "visible", timeout: 45000 });
      must(!x.calls.some((c) => c.url.startsWith("/api/me/")) && !(await page.evaluate(() => !!window.IEWTStorage || !!window.FlowsUI.bookStore)), "The page asks for nothing of the Book before the press");
      await button.click();
      await page.waitForFunction(() => document.querySelector(".bk-put").textContent === "It is in your Book", null, { timeout: 30000 });
      const doc = (await held(page)), one = await page.evaluate(() => window.FlowsUI.bookStore.state().doc.books[0].p[0]);
      same([doc.place, doc.books, one.t], ["device", [["Main", 1]], T], "A structure from Strategy is kept in the open book");
      const said = await words(page, "#sgFacts .sg-fact"), lot = /^(Costs|Pays you)\$([\d,.]+)$/.exec(said);
      must(lot && one.e !== null && Math.abs(one.e * 100 - (lot[1] === "Costs" ? 1 : -1) * Number(lot[2].replace(/,/g, ""))) <= 0.5, `Its price is a share's and not a lot's (${one.e} a share, the page ${said})`);
      must(one.legs.length > 0 && one.legs.every((l) => l.y === "S" || (l.k > 0 && /^2026-\d\d-\d\d$/.test(l.x))) && one.e !== null && Number.isFinite(one.e), `With its legs, dates and price (${JSON.stringify(one)})`);
      privacy(L, { ...x, calls: x.calls.filter((c) => !c.url.startsWith("/api/flows/strategy")) });
      const book = await x.visit("", "/flows/book/");
      await book.waitForFunction(() => document.getElementById("bk").dataset.state === "book", null, { timeout: 30000 });
      await book.waitForFunction(() => document.querySelectorAll(".bk-scroll .lx-tb .lx-tr").length === 1, null, { timeout: 30000 });
      const row = await words(book, ".bk-scroll .lx-tb .lx-tr");
      must(row.includes(T), `And stands in the Book (${row})`);
    } finally { await x.close(); }
  }
  {
    const st = engine.structures.find((s) => engine.ideas.includes(s.id) || engine.ideas.some((i) => i.id === s.id)) || engine.structures[0];
    const card = { schemaVersion: 1, ticker: T, sessionDate: "2026-08-21", generatedAt: "2026-08-21T21:45:00Z", depth: "board", engine, panels: {}, levels: null };
    const x = await open(browser, { ...o, now: PUT_AT, path: `/flows/ticker/?t=${T}`, page: dressed(FLOWS_PAGES.tickerPage({ username: ALICE, now: PUT_AT }), "ticker"), api: (r) => (r === "card" ? card : null) }), { page } = x;
    try {
      const button = page.locator(".bk-put").first();
      await button.waitFor({ state: "attached", timeout: 45000 });
      const id = await button.evaluate((n) => n.closest("[data-structure]").dataset.structure), was = engine.structures.find((s) => s.id === id) || st;
      await button.evaluate((n) => n.click());
      await page.waitForFunction(() => [...document.querySelectorAll(".bk-put")].some((n) => n.textContent === "It is in your Book"), null, { timeout: 30000 });
      const one = await page.evaluate(() => window.FlowsUI.bookStore.state().doc.books[0].p[0]);
      const mid = was.legs.reduce((a, l) => a + (l.side < 0 ? -1 : 1) * (l.qty || 1) * l.mid, 0);
      same([one.t, one.legs.length, Math.round(one.n * one.e * 1e4) / 1e4], [T, was.legs.length, Math.round(mid * 1e4) / 1e4], "An idea on a name's page is kept with the price it was shown at");
      must(x.errors.length === 0, `No page error (${x.errors.slice(0, 2)})`);
    } finally { await x.close(); }
  }
  same(bookShell("<html></html>", "strategy", true), "<html></html>", "A page without the kernel is left as it was");
  const plain = String(FLOWS_PAGES.strategyPage({ username: ALICE }));
  same([bookShell(plain, "strategy", false) === plain, bookShell(plain, "market", true) === plain, bookShell(bookShell(plain, "strategy", true), "strategy", true) === bookShell(plain, "strategy", true)], [true, true, true], "And so is a page with the Book off, another page, and one done twice");
}
