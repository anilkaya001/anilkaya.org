import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { fixedUnitDp, formatScaled } from "../shared/flows-display-round.js";
import { DASH, MINUS, crowdFaults, day, layoutFaults, pct, px, still, tableOf, wordFaults } from "./lib/bench-rig.mjs";
import { BANDS, BARE, HTML, OPEN, SESSION, SESSIONS, WINDOW, at, closesOf, laterBody, openPolitical, politicalWorld } from "./lib/political-world.mjs";

let checks = 0;
const misses = [];
const ok = (c, m) => { checks++; if (!c) misses.push(m); };
const eq = (a, b, m) => { checks++; try { assert.deepEqual(a, b, m); } catch (e) { misses.push(e.message); } };
process.on("exit", () => { if (misses.length) { console.error(misses.join("\n\n") + `\n\n${misses.length} of ${checks} assertions failed`); process.exitCode = 1; } });
const PAGE = "/assets/js/flows-political.js", CSS = "/assets/css/flows-lux-macro.css", MID = " \u00b7 ";
const NEVER = /\b(will|should|buy|sell|accumulat\w+|insider|corrupt\w*|conviction)\b/i;
const W = politicalWorld(), P = W.body, FROM = at(WINDOW.from), TO = at(WINDOW.to);

class Bad {
  constructor() { this.list = []; }
  is(got, want, what) { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) this.list.push(`${what}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 420)); }
  that(cond, what) { checks++; if (!cond) this.list.push(what); }
}
const said = (band) => [...BANDS, OPEN].find((b) => b[0] === band[0])[2], bare = (t) => String(t || "").replace(/[\u25b2\u25bc]/g, "").trim();
const usd = (v) => { const a = Math.abs(v), m = Math.round(a / 1e4) / 100; return (v > 0 ? "+" : v < 0 ? MINUS : "") + formatScaled(a, fixedUnitDp(a >= 1e6 && m !== Math.trunc(m) ? 1 : 0), "$"); };
const net = (row) => (row.boughtHi === null ? null : [row.boughtLo - 2 * row.sold, row.boughtHi - row.sold / 8]);
const RANK = [...W.own.values()].map((q) => q.row).sort((a, b) => b.buys + b.sells - a.buys - a.sells || b.filers - a.filers || (a.t < b.t ? -1 : 1));
const DELAY = (() => { const all = RANK.filter((r) => r.medianLagDays !== null).flatMap((r) => Array(r.buys + r.sells).fill(r.medianLagDays)).sort((a, b) => a - b); return all[Math.ceil(all.length / 2) - 1]; })();
const filed = (t) => W.own.get(t).trades.slice().sort((a, b) => (a.filed < b.filed ? 1 : a.filed > b.filed ? -1 : a.txn < b.txn ? 1 : a.txn > b.txn ? -1 : 0));
const half = (v) => px(v, Number.isInteger(v) ? 0 : 1);
const sayOf = async (page) => (await page.textContent("#plSay .bx-say-t")).replaceAll("\u00a0", " ");

const marksOf = (page, scope) => page.evaluate((q) => {
  const L = window.FlowsUI.lux, root = document.querySelector(q), stop = (svg, fill) => { const m = /url\(#(.+)\)/.exec(fill || ""), g = m && svg.querySelector("#" + CSS.escape(m[1])); return g ? g.querySelector("stop").getAttribute("stop-color") : null; };
  const cells = root.matches(".lx-plot") ? [root] : [...root.querySelectorAll('.lx-tb [data-k="tr"]')];
  return cells.map((c) => c.querySelector("svg")).map((svg) => {
    const dark = svg.querySelector(".pl-dark"), band = dark ? dark.parentNode : svg;
    const paths = [...band.querySelectorAll("path")], tails = paths.filter((p) => /^url\(#/.test(p.getAttribute("fill") || "") && /Z$/.test(p.getAttribute("d"))), tone = (c) => ([L.hue("up"), L.hot("up")].includes(c) ? "up" : [L.hue("down"), L.hot("down")].includes(c) ? "down" : null);
    return {
      w: Number(svg.getAttribute("width")), h: Number(svg.getAttribute("height")), note: [...svg.querySelectorAll("text")].map((t) => t.textContent),
      dark: dark ? ["x", "width", "height"].map((k) => Number(dark.getAttribute(k))) : null,
      tails: tails.map((p) => { const m = /^M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)V([\d.]+)L/.exec(p.getAttribute("d")).slice(1).map(Number), head = paths[paths.indexOf(p) + 1].getAttribute("d"), h = /^M[\d.]+ ([\d.]+)H[\d.]+L([\d.]+) ([\d.]+)Z$/.exec(head).slice(1).map(Number); return { a: m[0], y: m[1] + 0.4, b: m[2], tall: m[4] - m[3], tone: tone(stop(svg, p.getAttribute("fill"))), head: tone(paths[paths.indexOf(p) + 1].getAttribute("fill")), tip: h[1], up: h[2] < h[0] }; }),
    };
  });
}, scope);

function band(bad, t, m, w, mid) {
  const own = W.own.get(t).trades, X = (d) => 2 + (Math.min(TO, Math.max(FROM, at(d))) - FROM) / (TO - FROM) * (w - 9), left = m.tails.slice();
  bad.is(m.tails.length, own.length, t + " has a streak for each filing");
  for (const x of own) {
    const a = X(x.txn), b = Math.max(a + 2, X(x.filed)), tone = x.side === "buy" ? "up" : "down", i = left.findIndex((q) => q.tone === tone && Math.abs(q.a - a) < 0.11 && Math.abs(q.b - b) < 0.11);
    bad.that(i >= 0, `${t}: a streak runs from the day of the trade, ${x.txn}, to the day it was filed, ${x.filed}`);
    if (i < 0) continue;
    const q = left.splice(i, 1)[0];
    bad.is([q.head, q.up, q.y < mid], [tone, tone === "up", tone === "up"], t + " points up and stands over the line where it was bought, down and under where it was sold");
    bad.that(Math.abs(q.tip - q.b) < 0.11, t + "'s head stands on the day of filing");
  }
  bad.that(m.dark && Math.abs(m.dark[0] - (2 + (TO - DELAY - FROM) / (TO - FROM) * (w - 9))) < 0.11 && Math.abs(m.dark[0] + m.dark[1] - w) < 0.2, `the last ${DELAY} days lie in shade: ${m.dark}`);
  const wide = (band) => band[1] === null ? band[0] : (band[0] + band[1]) / 2, big = own.reduce((a, x) => Math.max(a, wide(x.band)), 0), small = own.reduce((a, x) => Math.min(a, wide(x.band)), Infinity);
  if (big > 40 * small && m.tails.length) bad.that(Math.max(...m.tails.map((q) => q.tall)) > Math.min(...m.tails.map((q) => q.tall)), t + "'s larger ranges are thicker");
}

async function trail(o) {
  const bad = new Bad(), rows = await tableOf(o.page, "#plTrB"), marks = await marksOf(o.page, "#plTrB"), left = await o.page.evaluate(() => Number((/^\+(\d+)/.exec(document.querySelector("#plTr .ui-more").textContent) || [0, 0])[1]));
  bad.is([rows.map((r) => r.t.parts.filter(Boolean)[0]), rows.length + left], [RANK.slice(0, rows.length).map((r) => r.t), RANK.length], "stocks by the number of their filings, and the rest counted");
  const top = Math.max(1, ...RANK.flatMap((r) => (net(r) || []).map(Math.abs)));
  const bars = await o.page.$$eval('#plTrB .lx-tb [data-k="net"] svg', (a) => a.map((s) => { const p = [...s.querySelectorAll("path")].find((q) => q.getAttribute("stroke")); return { w: Number(s.getAttribute("width")), d: p ? p.getAttribute("d") : null, ink: p ? p.getAttribute("stroke") : null, title: s.closest(".lx-tc").title }; })), inks = await o.page.evaluate(() => ({ up: window.FlowsUI.lux.hot("up"), down: window.FlowsUI.lux.hot("down") }));
  rows.forEach((r, i) => {
    const q = RANK[i], own = W.own.get(q.t), n = net(q), m = marks[i], bar = bars[i];
    bad.is([r.f.text, r.n ? r.n.text : String(q.buys + q.sells), r.g ? r.g.text : half(q.medianLagDays ?? 0)], [String(q.filers), String(q.buys + q.sells), r.g ? (q.medianLagDays === null ? DASH : half(q.medianLagDays)) : half(q.medianLagDays ?? 0)], q.t + " counts its filers, its filings and their median delay");
    if (r.nt) bad.is(r.nt.text, n ? usd(n[0]) + " to " + usd(n[1]) : DASH, q.t + " prints the least and the most its ranges allow");
    if (!own.trades.length) bad.is([m.tails.length, m.note], [0, [own.read ? "none filed in the window" : `${q.buys} bought, ${q.sells} sold; dates not stored`]], q.t + " says why it has no streak, and how many filings it had");
    else band(bad, q.t, m, m.w, m.h / 2);
    if (!n) { bad.is([bar.d, /No range is stated/.test(bar.title)], [null, true], q.t + " with no range draws none"); return; }
    const sure = !q.openBands, X = (v) => bar.w / 2 + Math.sign(v) * Math.min(1, Math.asinh(Math.abs(v) / 5e3) / Math.asinh(top / 5e3)) * (bar.w / 2 - 3), g = /^M([\d.]+) [\d.]+H([\d.]+)/.exec(bar.d).slice(1).map(Number);
    bad.that(Math.abs(g[0] - X(n[0])) < 0.11 && Math.abs(g[1] - X(n[1])) < 0.11, `${q.t}'s net is drawn from the least to the most: ${g} for ${n.map((v) => X(v).toFixed(1))}`);
    bad.is(bar.ink === inks.up ? "up" : bar.ink === inks.down ? "down" : null, sure && n[0] > 0 ? "up" : sure && n[1] < 0 ? "down" : null, q.t + " is coloured only where every closed range agrees");
    bad.is(/no upper end/.test(bar.title), q.openBands > 0, q.t + " says when a range has no upper end");
  });
  const most = RANK.reduce((a, r) => (!a || r.filers > a.filers ? r : a), null);
  bad.is(await sayOf(o.page), `${most.t} drew ${most.filers} filers; the typical trade was ${px(DELAY, 0)} days old when filed.`, "the sentence names the stock with the most filers and the usual delay");
  bad.is(await o.page.textContent("#plSay .bx-say-r"), `1,126filings, ${day(WINDOW.from)} to ${day(WINDOW.to)}`, "and the window it covers");
  return bad.list;
}

async function pane(o, t) {
  const bad = new Bad(), { page } = o, own = filed(t), q = W.own.get(t).row, rows = await tableOf(page, "#plOneB"), n = q.buys + q.sells;
  const head = await page.evaluate(() => ({ title: document.getElementById("plOneT").textContent, note: document.getElementById("plOneM").textContent, link: document.querySelector("#plOne a.ui-more").getAttribute("href"), more: document.querySelector("#plOne button.ui-more").hidden ? 0 : Number(document.querySelector("#plOne button.ui-more").textContent.replace(/\D/g, "")) }));
  bad.is([head.title, head.link], [t, "/flows/ticker/?t=" + t], "the pane is titled with its stock and leads to its page");
  bad.is(head.note, !own.length ? (W.own.get(t).read ? "None was filed in the window" : "This name's dates are not stored yet") : own.length + (n > own.length ? " of " + n : "") + " filings" + (q.medianLagDays === null ? "" : MID + "median delay " + half(q.medianLagDays) + " days"), t + " counts its filings and says how old they were");
  bad.is(rows.length + head.more, own.length, t + "'s filings are listed, the rest counted");
  const seen = own.map((x) => [x.p[1] + (x.p[3] ? " " + x.p[3] : ""), (x.side === "buy" ? "Bought " : "Sold ") + said(x.band), day(x.txn), day(x.filed), String(at(x.filed) - at(x.txn))]);
  rows.forEach((r) => { const got = [r.w.text, bare(r.d.text), r.a.text, r.b.text, r.g.text], i = seen.findIndex((s) => JSON.stringify(s) === JSON.stringify(got)); bad.that(i >= 0, t + " prints a filing nobody made, or one twice: " + got.join(", ")); if (i >= 0) seen.splice(i, 1); });
  bad.is(rows.map((r) => r.b.text), own.slice(0, rows.length).map((x) => day(x.filed)), "the newest filing first");
  const plot = await page.evaluate(() => { const s = document.querySelector("#plOneB svg.lx-svg"), g = s.querySelector(".pl-dark").parentNode, p = [...s.querySelectorAll("path")].filter((x) => x.getAttribute("fill") === "none" && x.getAttribute("stroke") && !g.contains(x) && (x.getAttribute("d").match(/[LC]/g) || []).length > 20); return { w: Number(s.getAttribute("width")), h: Number(s.getAttribute("height")), low: Number(s.querySelector(".pl-dark").getAttribute("height")), text: [...s.querySelectorAll("text")].map((x) => x.textContent), line: p.length ? p[p.length - 1].getAttribute("d") : null }; });
  const m = (await marksOf(page, "#plOneB .pl-plot"))[0], w = plot.w - 50;
  if (own.length) band(bad, t, m, w, plot.low / 2);
  if (t === BARE) { bad.is([plot.line, plot.text.includes(DASH + "  No stored closes for this name.")], [null, true], t + " says that no close is stored"); return bad.list; }
  const { c } = closesOf(t), X = (d) => 2 + (at(d) - FROM) / (TO - FROM) * (w - 9), pts = plot.line ? [...plot.line.matchAll(/([\d.]+)[ ,]([\d.]+)/g)].map((q) => [Number(q[1]), Number(q[2])]) : [], days = SESSIONS.slice(-c.length).map((d, i) => [d, c[i]]).filter((q) => q[0] >= WINDOW.from);
  bad.is(pts.length, days.length, t + " has a point for each close of the window");
  if (pts.length === days.length) {
    const lo = days.reduce((a, q) => (q[1] < a[1] ? q : a)), hi = days.reduce((a, q) => (q[1] > a[1] ? q : a)), yl = pts[days.indexOf(lo)][1], yh = pts[days.indexOf(hi)][1];
    bad.that(pts.every((q, i) => Math.abs(q[0] - X(days[i][0])) < 0.11), t + "'s closes stand on their own sessions");
    bad.that(yh < yl && pts.every((q, i) => Math.abs(q[1] - (yl + (days[i][1] - lo[1]) / (hi[1] - lo[1]) * (yh - yl))) < 0.12), t + "'s closes are on one straight scale, up for more");
  }
  bad.that(plot.text.includes(px(c[c.length - 1], 2)), "and the last one is printed");
  return bad.list;
}
const LEAD = RANK.reduce((a, r) => (!a || r.filers > a.filers ? r : a), null), FIRST = [LEAD, ...RANK].find((r) => W.own.get(r.t).trades.length > 1).t;
ok(FIRST === LEAD.t && FIRST !== RANK[0].t, "the world's sentence names a stock that is not the first row");
const first = (o) => pane(o, FIRST);

async function newest(o) {
  const bad = new Bad(), rows = await tableOf(o.page, "#plNewB"), want = W.recent.filter((r) => r.t && r.side !== "exchange"), left = await o.page.evaluate(() => { const b = document.querySelector("#plNew .ui-more"); return b.hidden ? 0 : Number(b.textContent.replace(/\D/g, "")); });
  bad.is(rows.length + left, want.length, "every newest filing that names a stock and a side has a row or is counted");
  rows.forEach((r, i) => { const q = want[i]; bad.is([r.t.parts.filter(Boolean)[0], bare(r.d.text), r.w ? r.w.text : q.p[1], r.b.text, r.g.text], [q.t, (q.side === "buy" ? "Bought " : "Sold ") + said(q.band), q.p[1], day(q.filedDate), String(q.delay)], "a newest filing prints its range whole, its filer's initials, its day and its delay"); });
  bad.is(await o.page.textContent("#plNewM"), W.recent.filter((r) => !r.t).length + " others name no stock", "and the filings that name none are counted");
  return bad.list;
}

const browser = await launch(), SIZES = { d: false, w: false, t: true, m: true };
ok(!/<table|undefined/.test(HTML) && ["plTrB", "plOneB", "plNewB"].every((id) => HTML.includes(`id="${id}"`)), "the served page holds its three panes and nothing broken");
const open = (o) => openPolitical(browser, o);

for (const [size, scrolls] of Object.entries(process.env.PLANTS_ONLY ? {} : SIZES)) {
  const o = await open({ size });
  eq(o.errors, [], size + ": no script failed");
  eq(await layoutFaults(o.page, { scrolls }), [], size + ": nothing is cut, nothing overlaps, no pane is empty and every target is reachable");
  eq(await wordFaults(o.page, { never: NEVER }), [], size + ": sentences are short, in TRT, and claim nothing");
  if (size !== "m") { eq(await trail(o), [], size + ": every streak and every range is the filings' own"); eq(await first(o), [], size + ": the first stock's filings against its price"); eq(await newest(o), [], size + ": the newest filings"); }
  eq(o.requests.filter((r) => r.startsWith("/api/flows/") && !/names|now|sky|meta/.test(r)).sort(), size === "m" ? ["/api/flows/political?part=trail"] : ["/api/flows/closes?t=" + FIRST, "/api/flows/political?part=trail"], size + ": it reads its trail once and one name's closes");
  await o.close();
}

if (!process.env.PLANTS_ONLY) { const o = await open({ size: [720, 3000] }); eq(await crowdFaults(o.page), [], "a narrow window with a mouse: two lines never share one line's height"); await o.close(); }

async function choosing(o) {
  const bad = new Bad(), { page } = o, to = RANK[1].t;
  await page.click(`#plTrB .lx-tr:has(.lx-tk:text-is("${to}")) .lx-go`);
  await page.waitForTimeout(300);
  await still(page);
  bad.is(await page.evaluate(() => [location.pathname + location.hash, (document.querySelector("#plTrB [data-on] .lx-tk") || {}).textContent || null]), ["/flows/political/#t=" + to, to], "a row chooses its stock and the address keeps it");
  bad.list.push(...await pane(o, to));
  return bad.list;
}
{ const o = await open(); eq(await choosing(o), [], "a stock is chosen by its row"); await o.close(); }
const KEPT = RANK[5].t, asked = async (o) => pane(o, KEPT);
for (const t of [KEPT, BARE, RANK[4].t, "SYQ110", "SYQ112"]) { const o = await open({ hash: "#t=" + t }); eq(await pane(o, t), [], "an address opens its stock: " + t); await o.close(); }

async function reading(o) {
  const bad = new Bad(), { page } = o, x = filed(FIRST)[0], cell = await page.locator(`#plTrB .lx-tr:has(.lx-tk:text-is("${FIRST}")) [data-k="tr"]`).boundingBox(), m = (await marksOf(page, "#plTrB"))[RANK.findIndex((r) => r.t === FIRST)], X = (d) => 2 + (at(d) - FROM) / (TO - FROM) * (m.w - 9), q = m.tails.find((s) => Math.abs(s.b - X(x.filed)) < 0.2 && Math.abs(s.a - X(x.txn)) < 0.2);
  await page.mouse.move(cell.x + (q.a + q.b) / 2, cell.y + q.y);
  await page.waitForTimeout(80);
  const text = await page.textContent("#plTrM"), twin = W.own.get(FIRST).trades.some((s) => text === `${FIRST}: ${s.side === "buy" ? "bought" : "sold"} ${said(s.band)}, traded ${day(s.txn)}, filed ${day(s.filed)}, ${s.delay} days`);
  bad.that(twin, "the pointer reads a filing whole: " + text);
  return bad.list;
}
{ const o = await open(); eq(await reading(o), [], "a streak under the pointer is read in the pane's line"); await o.close(); }

async function phone(o) {
  const bad = new Bad(), { page } = o;
  bad.is(await page.evaluate(() => { const p = document.getElementById("plTr"); return [p.querySelectorAll(".lx-tb .lx-tr").length, p.lastElementChild.textContent, document.getElementById("plOne").offsetParent === null]; }), [12, "+" + (RANK.length - 12) + " more", true], "a phone's list stops at twelve and ends at its button");
  await page.tap("#plTr > .ui-more");
  await still(page);
  bad.is(await page.$$eval("#bxSheet[open] .lx-tb .lx-tr", (a) => a.length), RANK.length, "which opens every stock");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page.tap(`#plTrB .lx-tr:has(.lx-tk:text-is("${FIRST}"))`);
  await page.waitForTimeout(400);
  await still(page);
  const sheet = await page.evaluate(() => { const d = document.getElementById("bxSheet"); return d && d.open ? [d.querySelector("h2, h3").textContent, d.querySelectorAll(".lx-tb .lx-tr").length, d.querySelectorAll("svg .pl-dark").length, d.querySelector(".bx-foot a").getAttribute("href")] : null; });
  bad.is(sheet, [FIRST, filed(FIRST).length, 1, "/flows/ticker/?t=" + FIRST], "a tap opens the stock's filings over its price, with the way to its page");
  bad.list.push(...await layoutFaults(page, { scrolls: true, focus: 4 }));
  return bad.list;
}
{ const o = await open({ size: "m" }); eq(await phone(o), [], "a phone reads one stock in a sheet"); await o.close(); }

const lines = (page) => page.evaluate(() => ({ say: document.querySelector("#plSay .bx-say-t").textContent, panes: [...document.querySelectorAll("#plV .bx-b")].map((b) => b.textContent.trim()), retry: Boolean(document.getElementById("plRetry")) }));
const three = (t) => Array(3).fill(DASH + " " + t);
async function failed(o) { const bad = new Bad(); bad.is(await lines(o.page), { say: "The disclosures could not be read just now.", panes: three("not read"), retry: true }, "a failed read"); return bad.list; }
async function pending(o) { const bad = new Bad(); bad.is(await lines(o.page), { say: "Tonight's run has not published this yet.", panes: three("nothing to show"), retry: false }, "a night that has not published"); return bad.list; }
const FALLS = [["500", () => ({ httpStatus: 500, body: "{}" })], ["dropped", () => "abort"], ["garbled", () => ({ httpStatus: 200, body: "not json" })]];
for (const [name, answer] of FALLS) { const o = await open({ answer }); eq([await failed(o), o.errors], [[], []], "a read that failed says so and offers Retry (" + name + ")"); await o.close(); }
{ const o = await open({ answer: () => ({ status: "pending" }) }); eq([await pending(o), o.errors], [[], []], "a night that has not published says so"); await o.close(); }
for (const [status, say] of [["quiet", "No filing in the window names a stock."], ["unavailable", "The feed did not answer for the disclosures."]]) { const o = await open({ answer: () => ({ v: 1, status, window: null, session: SESSION, rows: [], newest: [], delay: null }) }); eq([await lines(o.page), o.errors], [{ say, panes: three("nothing to show"), retry: false }, []], "a night that is " + status + " says so"); await o.close(); }
async function unknown(o) { const bad = new Bad(); bad.that(/ drew \d+ filers; no filing states its delay\.$/.test(await sayOf(o.page)), "a delay nobody states is said in words: " + await sayOf(o.page)); bad.is(await o.page.locator("#plTrB .pl-dark").count(), 0, "and nothing is shaded"); return bad.list; }
const UNTOLD = { ...P, delay: null };
{ const o = await open({ answer: () => UNTOLD }); eq([await unknown(o), await wordFaults(o.page), o.errors], [[], [], []], "a window whose filings state no delay"); await o.close(); }
async function retried(patch = {}) {
  const bad = new Bad();
  let n = 0;
  const o = await open({ patch, answer: () => (n++ ? undefined : { httpStatus: 503, body: "{}" }) });
  if (!(await lines(o.page)).retry) { await o.close(); throw new Error("the failed page offers no Retry"); }
  await o.page.click("#plRetry");
  await o.page.waitForTimeout(900);
  bad.is([n, (await lines(o.page)).retry], [2, false], "Retry reads again and goes away");
  if (n === 2) bad.list.push(...await trail(o));
  await o.close();
  return bad.list;
}
eq(await retried(), [], "a failed read is one press from the page");

async function moves(size, patch = {}) {
  let go = null;
  const held = new Promise((done) => { go = done; }), o = await open({ size, patch, ready: false, answer: () => held.then(() => P) });
  const boxes = () => o.page.evaluate(() => ["#fxTitle", "#plSay", "#plTr", "#plOne", "#plNew"].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [q, Math.round(b.left), Math.round(b.top), Math.round(b.width), q === "#plNew" && innerWidth < 900 ? 0 : Math.round(b.height)]; }));
  const was = await boxes();
  go();
  await o.page.waitForTimeout(500);
  await still(o.page);
  const now = await boxes();
  await o.close();
  return now.filter((b, i) => JSON.stringify(b) !== JSON.stringify(was[i])).map((b) => b.join(" "));
}
for (const size of ["d", "w", "m"]) eq(await moves(size), [], size + ": nothing on the page moves when the filings land");

const CLIMBER = RANK[20].t, LATER = laterBody(W, FIRST, CLIMBER);
const thrice = (u, requests) => { const n = requests.filter((r) => r.startsWith("/api/flows/political")).length; return n === 1 ? { httpStatus: 503, body: "{}" } : n === 2 ? undefined : LATER; };
async function held(o, host, arrived, what) {
  const bad = new Bad(), { page } = o, rows = () => page.$$eval(host + " .lx-tb > .lx-tr", (a) => a.map((r) => (r.dataset.gone ? "struck " : "") + (r.querySelector(".lx-tk") || r).textContent));
  await page.evaluate(() => { window.__plAgain = document.getElementById("plRetry"); });
  await page.click("#plRetry");
  await page.waitForSelector(host + " .lx-tb > .lx-tr");
  await still(page);
  await page.evaluate(() => { document.getElementById("plStatus").focus = () => {}; });
  await page.hover(host + " .lx-tb > .lx-tr:nth-child(3)");
  await page.clock.runFor(3000);
  const before = await rows();
  await Promise.all([page.waitForResponse((r) => r.url().includes("/api/flows/political")), page.evaluate(() => window.__plAgain.click())]);
  await page.waitForTimeout(300);
  await still(page);
  bad.is(await rows(), before, what);
  const foot = await page.evaluate(() => document.querySelector("#plTr .ui-more").textContent);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(300);
  await still(page);
  bad.that((await rows())[0].includes(arrived), "the new read came, and shows once the pointer leaves: " + (await rows())[0]);
  return { bad, foot };
}
const filing = async (o) => (await held(o, "#plOneB", day(SESSION), "a new filing leaves the filing under the pointer in place")).bad.list;
const latest = async (o) => (await held(o, "#plNewB", "SYR399", "a new filing leaves the newest filing under the pointer in place")).bad.list;
async function dozen(o) {
  const { bad, foot } = await held(o, "#plTrB", CLIMBER, "a phone holds its twelve, and a name pushed past them is not struck");
  bad.is(foot, "+" + (RANK.length - 12) + " more", "and its foot counts the names it does not paint");
  return bad.list;
}
for (const [size, judge] of [["d", filing], ["d", latest], ["m", dozen]]) { const o = await open({ size, answer: thrice }); eq([await judge(o), o.errors], [[], []], judge.name + ": the order holds under the pointer while a new read comes"); await o.close(); }

const HOLD = { trail: [{}, trail], first: [{}, first], newest: [{}, newest], asked: [{ hash: "#t=" + KEPT }, asked], unknown: [{ answer: () => UNTOLD }, unknown], failed: [{ answer: () => ({ httpStatus: 500, body: "{}" }) }, failed], filing: [{ answer: thrice }, filing], latest: [{ answer: thrice }, latest], dozen: [{ size: "m", answer: thrice }, dozen] };
const PLANTS = [
  ["a streak that ends a fixed way after the trade", HOLD.trail, [["comet(svg, g, X(x[3]), X(x[4]), y, tall,", "comet(svg, g, X(x[3]), X(x[3]) + 40, y, tall,"]]],
  ["a sale drawn as a purchase", HOLD.trail, [["y, tall, L.toneOf(way),", "y, tall, L.toneOf(-way),"]]],
  ["purchases under the line", HOLD.trail, [["const y = mid - way * (", "const y = mid + way * ("]]],
  ["the shade at the wrong end", HOLD.trail, [["x: f1(2 + (b - P.delay - a) / (b - a) * (w - 9)), y: 0,", "x: f1(2 + P.delay / (b - a) * (w - 9)), y: 0,"]]],
  ["the net drawn on a scale of its own", HOLD.trail, [["wide(v, S.top) * (c.w / 2 - 3)", "wide(v, Math.max(Math.abs(r.lo), Math.abs(r.hi))) * (c.w / 2 - 3)"]]],
  ["an open range coloured as if it were closed", HOLD.trail, [["(r.open || r.lo === null ? null : r.lo > 0", "(r.lo === null ? null : r.lo > 0"]]],
  ["the sentence given to the stock with the most filings", HOLD.trail, [["P.rows.reduce((a, r) => (!a || r.f > a.f ? r : a), null)", "P.rows[0]"]]],
  ["dates that are not stored said as none filed", HOLD.trail, [["r.read ? \"none filed in the window\" : F.int(r.b) + \" bought, \" + F.int(r.s) + \" sold; dates not stored\"", "\"none filed in the window\""]]],
  ["a page that opens on another stock than its sentence", HOLD.first, [["[lead(S.P), ...S.P.rows].find((r) => r.x.length > 1)", "S.P.rows.find((r) => r.x.length > 1)"]]],
  ["a range collapsed to its middle", HOLD.first, [["edge(lo - (lo % 1000 === 1 ? 1 : 0)) + \" to \" + edge(hi)", "edge((lo + hi) / 2)"]]],
  ["an open range printed as a figure", HOLD.newest, [["\"over \" + edge(", "edge("]]],
  ["the price a session early", HOLD.first, [["CAL.slice(Math.max(0, i + 1 - n), i + 1)", "CAL.slice(Math.max(0, i - n), i)"]]],
  ["days counted from the filing to the end", HOLD.first, [["const days = (x) => Math.round(at(x[4]) - at(x[3]))", "const days = (x) => Math.round(at(S.P.window.to) - at(x[3]))"]]],
  ["an address that is not read", HOLD.asked, [["S.P.rows.find((r) => r.t === asked) || ", ""]]],
  ["a filing with no side listed as sold", HOLD.newest, [["P.newest.filter((r) => r.side !== null)", "P.newest"]]],
  ["an unstated delay printed as a dash", HOLD.unknown, [["(known(P.delay) ? \"the typical trade was \"", "(true ? \"the typical trade was \""]]],
  ["a failed read worded as unpublished", HOLD.failed, [["S.bad = !r.body;", "S.bad = false;"]]],
  ["filings keyed by their place in the list", HOLD.filing, [["const id = T.numbered(), xs = r.x.map((x) => Object.assign(x.slice(), { plI: id(x.join(\"|\")) }));", "const xs = r.x.map((x, i) => Object.assign(x.slice(), { plI: i }));"]]],
  ["newest filings keyed anew on each read", HOLD.latest, [["key: id([r.t, r.side, r.lo, r.hi, r.txn, r.filed, r.who, r.ch].join(\"|\")) }));", "key: Math.random() + r.t }));"]]],
  ["a phone's list cut to its cap before the table sees it", HOLD.dozen, [["list.set(P.rows, { cap: B.flow() ? FIRST : null });", "list.set(B.flow() ? P.rows.slice(0, FIRST) : P.rows);"]]],
];
for (const [name, [opts, judge], list] of PLANTS) { const o = await open({ ...opts, patch: { [PAGE]: list } }), bad = await judge(o).catch((e) => [String(e)]); await o.close(); ok(bad.length > 0, "PLANTED WRONG BUILD caught: " + name); }
ok((await retried({ [PAGE]: [["function retry() { if (S.pending) return; S.refocus = true; load(); }", "function retry() { if (S.pending) return; S.refocus = true; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a Retry that reads nothing");
ok((await moves("m", { [CSS]: [[".bx-b[data-wait] { min-height: var(--bx-wait, 544px); }", ".bx-b[data-wait] { min-height: 40px; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a phone page that moves when its filings land");
for (const [name, patch, size] of [
  ["a page taller than the screen", { [CSS]: [[".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 100dvh; padding-bottom: 12px; overflow: hidden; }", ".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 130dvh; }"]] }, "d"],
  ["a sentence of fifteen words", { [PAGE]: [["\" days old when filed.\"", "\" days old when it was filed with the clerk of the chamber.\""]] }, "d"],
]) { const o = await open({ size, patch }); ok([...await layoutFaults(o.page, { scrolls: SIZES[size] }), ...await wordFaults(o.page, { never: NEVER })].length > 0, "PLANTED WRONG BUILD caught: " + name); await o.close(); }

await browser.close();
void pct;
if (!misses.length) console.log(`\u2713 flows-political-render: ${checks} assertions: Political at four sizes, every streak, range and close against its own sum of the filings, its choices, its states, its first paint and its held rows, ${PLANTS.length + 4} planted wrong builds caught`);
