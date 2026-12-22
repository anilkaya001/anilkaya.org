import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { nameTable } from "../shared/flows-ask-read-names.js";
import { planOfRead } from "../shared/flows-ask-plan.js";
import { readQuestion } from "../shared/flows-ask-read.js";
import { rowOut, settle } from "../shared/flows-ask-row.js";
import { defOf, keyOfWords } from "../shared/flows-define.js";
import * as B from "./lib/bar-world.mjs";

const PART = (() => { const m = /^--part=([12])\/2$/.exec(process.argv.find((a) => a.startsWith("--part")) || ""); return m ? Number(m[1]) : 0; })();
const ONLY = process.env.ROW_ONLY ? new RegExp(process.env.ROW_ONLY) : null, AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const { A } = B, OTHER = B.B, note = [];
let checks = 0;

const bench = (first) => {
  const fails = [], lose = (m) => { fails.push(m); if (first) throw new Error("caught"); };
  return { fails, ok: (c, m) => { checks++; if (!c) lose(m); }, eq: (a, b, m) => { checks++; let same = true; try { assert.deepEqual(a, b); } catch { same = false; } if (!same) lose(m + " (got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b) + ")"); } };
};
const until = (page, f, arg) => page.waitForFunction(f, arg).then(() => true, () => false);
const until2 = async (f, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, 30)); } };

const TABLE = nameTable({ t: B.NAMES.t, nm: B.NAMES.nm }), TODAY = new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10);
const readOf = (q, subject = null) => readQuestion(q, { table: TABLE, today: TODAY, subject, keyOf: keyOfWords, titleOf: (k) => (defOf(k) || {}).title || null });
const KEY = { odds: "odds", name: "name", smile: "smile", vol: "vol", gamma: "gamma", rank: "rank", moves: "moves", tide: "tide", sectors: "sectors", flagged: "flagged", reports: "reports", events: "events", relations: "partners", board: "board", compare: "compare", ledger: "ledger" };

function answers(S, { slow = 0, sentence = null } = {}) {
  S.gone = 0;
  S.ask = async (body, res, { lines }) => {
    let live = true;
    res.on("close", () => { if (!res.writableEnded) { live = false; S.gone++; } });
    const put = lines(), read = readOf(body.question, body.subject), row = rowOut(read), plan = planOfRead(read), views = B.viewsOf(...[...new Set(plan.calls.map((c) => KEY[c.name]).filter(Boolean))].slice(0, 3)), lead = views.slice(0, Math.max(1, read.asks.length)).map((v) => v.line);
    put({ step: "read", row });
    if (slow) await new Promise((r) => setTimeout(r, slow));
    if (!live) return;
    put({ step: "views", views, ran: [], silences: [], lead, row });
    put({ ...B.answerOf(views, { answer: sentence && !body.site ? sentence : lead[0] || "", llm: Boolean(sentence && !body.site) }), row, lead, stop: read.stop ? { ...read.stop, say: read.stop.index + " levels are not stored here. Ask in " + read.stop.fund + " dollars." } : null, views: views.length, site: body.site === true });
    res.end();
  };
}

const chips = (page) => page.evaluate(() => [...document.querySelectorAll("#fxPalR .qb-ch")].map((n) => ({ text: (n.querySelector("s") || n.querySelector(":scope > span:not(.visually-hidden):not(.ui-logo)")).textContent, s: n.dataset.s, press: n.tagName === "BUTTON" })));
const line = async (page) => (await chips(page)).map((c) => (c.s === "assumed" ? "(" + c.text + ")" : c.s === "unread" ? "~" + c.text + "~" : c.text)).join(" \u00b7 ");
const open = async (page) => { await page.keyboard.press("/"); await until(page, () => document.getElementById("fxPal").open); };
const done = (page) => until(page, () => { const s = window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats(); return s && s.state === "done"; });
const ask = async (page, q) => { if (!(await page.evaluate(() => document.getElementById("fxPal").open))) await open(page); await page.fill("#fxPalQ", q); await page.keyboard.press("Control+Enter"); };
const chip = (page, text) => page.locator("#fxPalR button.qb-ch", { hasText: text }).first();
const option = (page, text) => page.locator("#fxPalR .qb-mn [role=option]", { hasText: text }).first();
const Q = "chance " + A + " finishes above 230 by January 15";

async function typed(browser, S, t) {
  answers(S);
  const { page, errors, close } = await B.open(browser, S);
  await open(page);
  await page.keyboard.type(Q + " if the bond market calms");
  t.ok(await until(page, (a) => { const r = document.getElementById("fxPalR"); return r && !r.hidden && r.textContent.includes(a) && r.textContent.includes("above 230"); }, A), "WHILE A QUESTION IS TYPED it is shown as it will be read");
  const got = await chips(page);
  t.eq(got.filter((c) => c.s === "read").map((c) => c.text), [A, "finishes", "above 230", "by Jan 15"], "name, manner, level and day, each a chip in the site's words");
  t.ok(got.some((c) => c.s === "unread" && /if the bond market calms/.test(c.text)), "a condition the site does not hold is struck, not dropped (" + JSON.stringify(got) + ")");
  t.ok(await page.evaluate(() => /not read/.test(document.getElementById("fxPalR").textContent) && getComputedStyle(document.querySelector("#fxPalR s")).textDecorationLine.includes("line-through")), "and said to be not read");
  t.eq([got.filter((c) => c.press).length, S.asks.length], [0, 0], "nothing is pressed or asked before the question is sent");
  await page.fill("#fxPalQ", "tide");
  t.ok(await until(page, () => document.getElementById("fxPalR").hidden || !document.querySelector("#fxPalR .qb-ch")), "one word that is looked up shows no row");
  t.eq(errors, [], "no error");
  await close();
}

async function turned(browser, S, t) {
  answers(S, { sentence: "Options lean the other way." });
  const { page, errors, close } = await B.open(browser, S);
  await ask(page, Q);
  t.ok(await done(page), "the question is answered");
  t.eq(await line(page), [A, "finishes", "above 230", "by Jan 15"].join(" \u00b7 "), "over the row it was read as");
  t.eq(S.asks.map((a) => [a.question, a.site === true]), [[Q, false]], "one request, the planner and the sentence allowed");
  await chip(page, "above 230").click();
  t.ok(await until(page, () => document.querySelector("#fxPalR .qb-mn [role=option]")), "PRESSING THE SIDE opens its choices");
  t.eq(await page.evaluate(() => [...document.querySelectorAll("#fxPalR .qb-mn [role=option]")].map((n) => [n.textContent.trim(), n.getAttribute("aria-selected")])), [["above 230", "true"], ["below 230", "false"]], "the one that stands is marked");
  t.ok(await page.evaluate(() => { const m = document.querySelector("#fxPalR .qb-mn"), r = m.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height - 12); return m.contains(x) && r.right <= innerWidth && r.left >= 0; }), "over everything beside it and inside the window");
  const from = await page.evaluate(() => performance.now());
  await option(page, "below 230").click();
  t.ok(await until(page, () => [...document.querySelectorAll("#fxPalR .qb-ch")].some((n) => n.textContent === "below 230")), "A CHANGE is in the row at once");
  const took = await page.evaluate((x) => performance.now() - x, from);
  await until2(async () => S.asks.length === 2);
  t.ok(await done(page), "and answered");
  t.eq([S.asks[1].site, /below \$?230/.test(S.asks[1].question), readOf(S.asks[1].question).line], [true, true, A + " \u00b7 finishes \u00b7 below 230 \u00b7 by Jan 15"], "by the site alone, from a sentence that reads back to the row (" + S.asks[1].question + ")");
  t.eq(await page.evaluate(() => [document.activeElement.className, document.activeElement.textContent, document.getElementById("fxPalQ").value]), ["qb-ch", "below 230", S.asks[1].question], "the cursor stays on the chip and the field holds the new sentence");
  note.push("a chip changed: the row in " + took.toFixed(0) + " ms on this machine, the press included");
  await chip(page, "below 230").click();
  await page.locator("#fxPalR .qb-lv input").fill("0");
  await page.locator("#fxPalR .qb-lv button").click();
  t.eq(await page.evaluate(() => [document.querySelector("#fxPalR .qb-lv input").getAttribute("aria-invalid"), document.querySelectorAll("#fxPalR .qb-mn").length]), ["true", 1], "a level that is no level is refused where it stands");
  await page.locator("#fxPalR .qb-lv input").fill("245.5");
  await page.keyboard.press("Enter");
  await until2(async () => S.asks.length === 3);
  await done(page);
  t.eq(await line(page), [A, "finishes", "below 245.5", "by Jan 15"].join(" \u00b7 "), "another level is typed in its place");
  await chip(page, "finishes").click();
  await option(page, "touches").click();
  await until2(async () => S.asks.length === 4);
  await done(page);
  t.ok(/touches/.test(await line(page)), "finishes becomes touches (" + (await line(page)) + ")");
  t.eq(errors, [], "no error");
  await close();
}

async function named(browser, S, t) {
  answers(S);
  const { page, errors, close } = await B.open(browser, S);
  await ask(page, Q);
  await done(page);
  await chip(page, A).click();
  t.ok(await until(page, () => document.activeElement && document.activeElement.className === "qb-nf"), "PRESSING THE NAME opens a field for another");
  await page.keyboard.type(OTHER.toLowerCase());
  t.ok(await until(page, (b) => [...document.querySelectorAll("#fxPalR .qb-mn [role=option]")].some((n) => n.textContent.includes(b)), OTHER), "that finds it as it is typed");
  await page.keyboard.press("Enter");
  await until2(async () => S.asks.length === 2);
  t.ok(await done(page), "Enter takes it");
  t.eq(await line(page), [OTHER, "finishes", "above 230", "by Jan 15"].join(" \u00b7 "), "and only the name has changed");
  await chip(page, OTHER).click();
  await until(page, () => document.querySelector("#fxPalR .qb-mn"));
  await page.keyboard.press("Escape");
  t.eq(await page.evaluate(() => [document.querySelectorAll("#fxPalR .qb-mn").length, document.getElementById("fxPal").open, document.activeElement.classList.contains("qb-ch")]), [0, true, true], "ESCAPE closes the choices and not the answer, and gives the chip back");
  await page.keyboard.press("ArrowRight");
  t.eq(await page.evaluate(() => document.activeElement.textContent), "finishes", "the arrow keys walk the row");
  t.eq(errors, [], "no error");
  await close();
}

async function two(browser, S, t) {
  answers(S);
  const { page, errors, close } = await B.open(browser, S);
  await ask(page, "how is the market doing and " + A + " implied volatility");
  await done(page);
  const got = await page.evaluate(() => ({ clauses: [...document.querySelectorAll("#fxPalR .qb-cl")].map((n) => n.textContent), said: [...document.querySelectorAll(".qb-sent p")].map((p) => [p.textContent, getComputedStyle(p).color, getComputedStyle(p).fontSize]) }));
  t.eq(got.clauses.length, 2, "TWO QUESTIONS IN ONE are two rows (" + JSON.stringify(got.clauses) + ")");
  t.ok(got.said.length === 2 && got.said[0][1] === got.said[1][1] && got.said[0][2] === got.said[1][2], "with a line for each, neither smaller than the other (" + JSON.stringify(got.said) + ")");
  await ask(page, "what is vanna");
  await until(page, () => window.FlowsUI.barAsk.stats().q === "what is vanna" && window.FlowsUI.barAsk.stats().state === "done");
  t.ok(await page.evaluate(() => /Vanna/.test(document.getElementById("fxPalR").textContent)), "a term is read as a term");
  t.eq(errors, [], "no error");
  await close();
}

async function struck(browser, S, t) {
  answers(S);
  const { page, errors, close } = await B.open(browser, S);
  await ask(page, A + " revenue growth");
  await done(page);
  const got = await page.evaluate(() => [...document.querySelectorAll(".qb-doors a")].map((a) => [a.getAttribute("href"), a.textContent]));
  t.ok(got.length > 0 && got.some(([href]) => href.includes(A) && /fin/i.test(href)), "A WORD THE SITE DOES NOT READ offers the page that has it (" + JSON.stringify(got) + ")");
  await ask(page, "SPX above 9000 by January 15");
  await until(page, () => window.FlowsUI.barAsk.stats().q.startsWith("SPX") && window.FlowsUI.barAsk.stats().state === "done");
  t.ok(await page.evaluate(() => /SPX/.test(document.querySelector(".qb-sent").textContent) && Boolean(document.querySelector(".qb-doors button"))), "a level of the index is refused in words, with the fund offered in its place (" + (await page.evaluate(() => document.querySelector(".qb-sent").textContent + " / " + document.querySelector(".qb-doors").textContent)) + ")");
  t.eq(errors, [], "no error");
  await close();
}

async function nearest(browser, S, t) {
  const day = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10), say = "The curve of that day did not pass its checks.";
  S.ask = async (body, res, { lines }) => {
    const put = lines(), read = readOf(body.question), row = settle(rowOut(read), [{ kind: "odds", line: "", read: { t: A, dates: [{ e: day, n: 6 }], near: day } }]), views = B.viewsOf("name");
    put({ step: "read", row: rowOut(read) });
    put({ step: "views", views, ran: [], silences: [{ tool: "odds", say }], lead: [say], row });
    put({ ...B.answerOf(views, { answer: "", llm: false }), row, lead: [say], views: 1 });
    res.end();
  };
  const { page, errors, close } = await B.open(browser, S);
  await ask(page, Q);
  await done(page);
  const got = await page.evaluate(() => [document.querySelector(".qb-sent").textContent, [...document.querySelectorAll(".qb-doors button")].map((b) => b.textContent)]);
  t.ok(got[0] === say && got[1].length === 1 && /^Read it for /.test(got[1][0]), "A DAY THAT CANNOT BE READ is said, and the last one that can is offered (" + JSON.stringify(got) + ")");
  await page.locator(".qb-doors button").first().click();
  await until2(async () => S.asks.length === 2);
  t.eq([S.asks[1].site, planOfRead(readOf(S.asks[1].question)).lead[0].when.from], [true, day], "one press asks for it (" + (S.asks[1] || {}).question + ")");
  t.eq(errors, [], "no error");
  await close();
}

async function left(browser, S, t) {
  answers(S, { slow: 4000 });
  const { page, errors, close } = await B.open(browser, S);
  await ask(page, Q);
  await until2(async () => S.asks.length === 1);
  await until(page, () => document.querySelector("#fxPalR button.qb-ch"));
  await page.locator("#fxPalX").click();
  t.ok(await until2(async () => S.gone === 1, 3000), "CLOSING THE SHEET hangs up on a question still being answered (" + S.gone + " of " + S.asks.length + "; " + (await page.evaluate(() => JSON.stringify([document.getElementById("fxPal").open, window.FlowsUI.barAsk && window.FlowsUI.barAsk.stats(), document.querySelectorAll("#fxPalR button.qb-ch").length]))) + ")");
  await ask(page, Q);
  await until2(async () => S.asks.length === 2);
  await ask(page, "is " + A + " vol rich");
  t.ok(await until2(async () => S.gone === 2, 3000), "and so does a newer question");
  t.eq(errors, [], "no error");
  await close();
}

async function names(browser, S, t) {
  let go = null;
  const held = new Promise((r) => { go = r; });
  S.api.names = () => B.NAMES;
  const { page, errors, close } = await B.open(browser, S, { wait: true });
  await page.route("**/api/flows/names**", async (route) => { await held; await route.continue(); });
  await page.evaluate(() => { if (window.FlowsUI.asset && window.FlowsUI.asset.rows) window.__had = window.FlowsUI.asset.rows().size; });
  await open(page);
  await page.waitForSelector('#fxPalL [role="option"]');
  await page.keyboard.type(A.toLowerCase());
  await page.keyboard.press("Enter");
  go();
  t.ok(await until(page, (a) => location.pathname === "/flows/ticker/" && new URLSearchParams(location.search).get("t") === a, A), "ENTER BEFORE THE NAMES ARE IN opens the name when they land and never another row");
  t.eq(errors, [], "no error");
  await close();
}

async function lamp(browser, S, t) {
  const { page, close } = await B.open(browser, S, { path: "/flows/long/" });
  await until(page, () => window.FlowsUI.bar);
  await page.evaluate(() => { window.__lit = []; new MutationObserver(() => window.__lit.push([performance.now(), document.documentElement.classList.contains("qb-alt")])).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] }); });
  await page.keyboard.down("Alt");
  await until(page, () => window.__lit.some((x) => x[1]));
  await page.keyboard.up("Alt");
  await until(page, () => !document.documentElement.classList.contains("qb-alt"));
  const first = () => page.evaluate(() => (window.__lit.find((x) => x[1]) || [null])[0]), from = await page.evaluate(() => { window.__lit.length = 0; return performance.now(); });
  await page.keyboard.down("Alt");
  await until(page, () => window.__lit.some((x) => x[1]));
  const at = await first();
  await page.keyboard.up("Alt");
  t.ok(at !== null && at - from >= 145, "ALT HELD lights the figures only after it has been held (" + (at === null ? "never" : Math.round(at - from) + " ms") + ")");
  t.ok(await until(page, () => !document.documentElement.classList.contains("qb-alt")), "let go, it goes dark");
  await page.evaluate(() => { window.__lit.length = 0; });
  await page.keyboard.down("Alt");
  await page.keyboard.press("x");
  await page.waitForTimeout(400);
  t.eq(await first(), null, "and a chord with Alt never lights it");
  await page.keyboard.up("Alt");
  await close();
}

async function thumb(browser, S, t) {
  answers(S);
  const { page, errors, close } = await B.open(browser, S, { width: 390, height: 844 });
  await page.locator("#fxTabs [data-fx-search]").click();
  await page.waitForSelector('#fxPalL [role="option"]');
  await page.fill("#fxPalQ", Q);
  const send = await page.evaluate(() => { const b = [...document.querySelectorAll("#fxPal button")].filter((n) => /ask/i.test(n.textContent + (n.getAttribute("aria-label") || "")) && n.getBoundingClientRect().height > 0).pop(), r = b && b.getBoundingClientRect(); return r ? [Math.round(r.width), Math.round(r.height), b.className] : null; });
  t.ok(send && send[0] >= 44 && send[1] >= 44, "ON A PHONE the Ask button is a full target (" + JSON.stringify(send) + ")");
  await page.locator("#fxPal ." + send[2].split(" ")[0]).last().click();
  await done(page);
  const got = await page.evaluate(() => { const r = document.querySelector("#fxPalR .qb-chips"), q = document.getElementById("fxPalN").getBoundingClientRect(), b = document.getElementById("fxPalR").getBoundingClientRect(); return { low: Math.min(...[...document.querySelectorAll("#fxPalR button.qb-ch")].map((n) => n.getBoundingClientRect().height)), slides: getComputedStyle(r).overflowX, wide: document.scrollingElement.scrollWidth, above: b.bottom <= q.top + 1, one: new Set([...document.querySelectorAll("#fxPalR .qb-ch")].map((n) => Math.round(n.getBoundingClientRect().top))).size }; });
  t.ok(got.low >= 44 && got.one === 1 && /auto|scroll/.test(got.slides) && got.wide <= 390, "the chips are a full touch high on one line that slides (" + JSON.stringify(got) + ")");
  t.ok(got.above, "and stand over the field, under the thumb");
  const small = await page.evaluate(() => [...document.querySelectorAll("#fxPalA a, #fxPalA button, #fxPalA summary")].map((n) => { const r = n.getBoundingClientRect(); if (!r.width || n.closest("[hidden]")) return null; const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)); return r.height >= 43.5 ? null : [n.className || n.tagName, Math.round(r.width), Math.round(r.height), Math.round(x)]; }).filter(Boolean));
  t.eq(small, [], "every link and button of the answer is a full touch high");
  await page.fill("#fxPalQ", Q + " if the bond market calms");
  t.ok(await until(page, () => document.querySelector("#fxPalR .qb-ch[data-s='unread']")), "a condition is struck here too");
  t.ok(await page.evaluate(() => { const n = document.querySelector("#fxPalR .qb-ch[data-s='unread']").getBoundingClientRect(), all = [...document.querySelectorAll("#fxPalR .qb-ch")]; return n.left >= 0 && n.left < 120 && n.width > 60 && all[0].dataset.s === "unread"; }), "AND WHAT WAS NOT READ STANDS FIRST, where the thumb row begins, never out of sight on the right");
  t.eq(errors, [], "no error");
  await close();
}

async function manners(browser, S, t) {
  answers(S);
  const { page, close } = await B.open(browser, S);
  await ask(page, Q + " if the bond market calms");
  await done(page);
  await chip(page, "above 230").click();
  await until(page, () => document.querySelector("#fxPalR .qb-mn"));
  await page.addScriptTag({ content: AXE });
  const audit = async () => page.evaluate(async () => { const r = await window.axe.run(document.getElementById("fxPal"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] }); return r.violations.map((v) => v.id + " " + v.nodes.slice(0, 2).map((n) => n.target.join(" ") + " " + (n.any[0] ? n.any[0].message : "")).join(" | ")); });
  t.eq(await audit(), [], "ITS MANNERS: no accessibility fault with the choices open");
  await page.keyboard.press("Escape");
  t.eq(await audit(), [], "nor with the row alone");
  t.eq(await page.evaluate(() => { const r = document.getElementById("fxPalR"); return [r.getAttribute("role"), r.getAttribute("aria-label"), [...r.querySelectorAll("button.qb-ch")].every((b) => b.getAttribute("aria-haspopup") === "dialog" && b.getAttribute("aria-expanded") === "false")]; }), ["group", "Read as", true], "a screen reader is told what the row is and what each chip does");
  await page.emulateMedia({ forcedColors: "active" });
  t.ok(await page.evaluate(() => { const s = (q) => getComputedStyle(document.querySelector(q)); return s("#fxPalR button.qb-ch").borderStyle !== "none" && s("#fxPalR s").textDecorationLine.includes("line-through"); }), "in forced colours a chip still has an edge and a struck word its line");
  await close();
}

async function held(browser, S, t) {
  answers(S);
  for (const path of ["/flows/", "/flows/long/", "/flows/events/", "/flows/ticker/?t=" + A]) {
    const { page, close } = await B.open(browser, S, { path });
    const files = await page.evaluate(() => { const own = [...document.querySelectorAll("script[src]")].map((n) => n.src).concat([...document.querySelectorAll('i[data-defer="bar-ask"]')].map((n) => n.dataset.src)); return own.filter((x) => /\/flows-chart\.js/.test(x)).length; });
    t.eq(files, 1, path.replace(A, "a name") + ": THE CHART FILE is named once, by the page or by the bar");
    const n = S.asks.length;
    await page.evaluate((q) => window.FlowsUI.shell.openPalette("") || (window.__q = q), Q);
    await until(page, () => window.FlowsUI.bar);
    await page.evaluate(() => window.FlowsUI.bar.ask(window.__q));
    await until2(async () => S.asks.length === n + 1);
    t.ok(await until(page, () => document.querySelectorAll("#fxPalA .qb-v svg").length > 0), path.replace(A, "a name") + ": and an answer is drawn there");
    await close();
  }
}

const CASES = [["typed", typed], ["turned", turned], ["named", named], ["two", two], ["struck", struck], ["nearest", nearest], ["left", left], ["names", names], ["lamp", lamp], ["thumb", thumb], ["manners", manners], ["held", held]];
const PLANTS = [
  ["a changed chip asks the model", turned, { "flows-bar-ask.js": [["ask(said2, { site: true, row: next2 })", "ask(said2, { row: next2 })"]] }],
  ["a menu that ghosts what is under it takes no press", turned, { "flows-bar.css": [[".qb-mn { position: absolute;", ".qb-mn { pointer-events: none; position: absolute;"]] }],
  ["a struck word is dropped", typed, { "flows-bar-row.js": [["if (c.state === \"unread\") return h(", "if (c.state === \"unread\") return null; if (false) return h("]] }],
  ["Escape in the choices closes the answer", named, { "flows-bar-row.js": [["if (e.key === \"Escape\") { e.preventDefault(); e.stopPropagation(); shut(true); }", "if (e.key === \"Escape\") { UI.shell.closePalette ? UI.shell.closePalette() : dlg.close(); }"]] }],
  ["the cursor is lost with the menu", turned, { "flows-bar-row.js": [["if (at && at.focus) at.focus({ preventScroll: true });\n    if (S.change)", "if (S.change)"]] }],
  ["a closed sheet goes on asking", left, { "flows-bar-ask.js": [["S.seq++; if (S.abort) S.abort.abort(); nn(", "S.seq++; nn("]] }],
  ["chips too low for a thumb", thumb, { "flows-bar.css": [[".qb-ch { min-height: 44px; padding: 0 13px;", ".qb-ch { min-height: 30px; padding: 0 13px;"]] }],
  ["the struck words out of sight on a phone", thumb, { "flows-bar-row.js": [["const first = NARROW.matches && unread,", "const first = false,"]] }],
  ["Alt lights the page at once", lamp, { "flows-bar.js": [["const LAMP_MS = 150;", "const LAMP_MS = 0;"]] }],
  ["the second answer in small print", two, { "flows-bar-ask.css": [[".qb-sent[data-n] p {", ".qb-sent[data-never] p {"]] }],
  ["the readable day is not offered", nearest, { "flows-bar-ask.js": [["(near ? [h(\"button\"", "(false ? [h(\"button\""]] }],
  ["no page for a word it cannot read", struck, { "flows-bar-ask.js": [["      if (hit) put(hit.c, t);\n", ""]] }],
];

const half = PART === 0 ? null : PART, want = half === 2 ? [] : CASES, planted = half === 1 ? [] : PLANTS, browser = await B.browserFor(), lost = [];
try {
  for (const [name, run] of want) {
    if (ONLY && !ONLY.test(name)) continue;
    const S = await B.serve(), t = bench(), from = Date.now();
    try { await run(browser, S, t); } catch (e) { t.fails.push(name + " stopped: " + String(e && e.message || e).split("\n").slice(0, 3).join(" ")); }
    for (const c of browser.contexts()) await c.close();
    if (S.broke) t.fails.push(name + ": the test server broke: " + S.broke.message);
    await S.close();
    console.log("  " + (t.fails.length ? "FAILED" : "passed") + "  " + name + "  " + ((Date.now() - from) / 1000).toFixed(1) + " s");
    for (const f of t.fails) lost.push(name + ": " + f);
  }
  for (const [name, run, patch] of planted) {
    if (ONLY && !ONLY.test("plant") && !ONLY.test(name)) continue;
    const S = await B.serve({ patch }), t = bench(true);
    S.wait = 8000;
    try { await run(browser, S, t); } catch (e) { if (!t.fails.length) t.fails.push("stopped: " + e.message); }
    for (const c of browser.contexts()) await c.close();
    if (S.broke) lost.push("the planted build did not apply: " + name + ": " + S.broke.message);
    if (!t.fails.length) lost.push("PLANTED WRONG BUILD NOT CAUGHT: " + name);
    checks++;
    await S.close();
    console.log("  planted: " + name + " -> " + (t.fails[0] || "not caught").slice(0, 170));
  }
} finally { await browser.close(); }
for (const n of note) console.log("  " + n);
if (lost.length) { console.error(lost.join("\n")); process.exit(1); }
console.log("\u2713 flows-bar-row-render: " + checks + " checks; every question is shown as it was read, each chip changes it without a model, and " + planted.length + " planted wrong builds fail");
