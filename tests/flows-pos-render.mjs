import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { DASH, MINUS, crowdFaults, day, layoutFaults, money, num, pct, px, signed, still, tableOf, wordFaults } from "./lib/bench-rig.mjs";
import { HTML, QUARTER, SECTORS, SESSION, SHORT, openPos, posWorld, record } from "./lib/pos-world.mjs";

let checks = 0;
const misses = [];
const ok = (c, m) => { checks++; if (!c) misses.push(m); };
const eq = (a, b, m) => { checks++; try { assert.deepEqual(a, b, m); } catch (e) { misses.push(e.message); } };
process.on("exit", () => { if (misses.length) { console.error(misses.join("\n\n") + `\n\n${misses.length} of ${checks} assertions failed`); process.exitCode = 1; } });
const PAGE = "/assets/js/flows-pos.js", SIDE = "/assets/js/flows-pos-short.js", HELP = "/assets/js/flows-lux-macro.js", CSS = "/assets/css/flows-lux-macro.css";
const NEVER = /\b(will|should|accumulat\w+|smart money|conviction|squeeze)\b/i, VIEWS = ["books", "insiders", "short"], MID = " \u00b7 ";
const W = posWorld(), LATE = 10;

class Bad {
  constructor() { this.list = []; }
  is(got, want, what) { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) this.list.push(`${what}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 420)); }
  that(cond, what) { checks++; if (!cond) this.list.push(what); }
}
const int = (v) => px(v, 0), tone = (v) => (v > 0 ? "up" : v < 0 ? "down" : null), add = (list, k) => list.reduce((a, r) => a + (r[k] || 0), 0);
const sayOf = async (page) => (await page.textContent("#poSay .bx-say-t")).replaceAll("\u00a0", " ");
const NAMES = { "ASTERWOOD CAPITAL MANAGEMENT LLC": "Asterwood", "DUNMORE & CO": "Dunmore", "EASTFOLD ASSET MANAGEMENT LTD": "Eastfold", "GRANTHAM VALE CORP /MD/": "Grantham Vale", "HOLLOWAY INVESTMENT MANAGEMENT INC": "Holloway", "QUARRY BANK N.A": "Quarry Bank", "VANTREE GLOBAL INC": "Vantree Global", "VANTREE CAPITAL INC": "Vantree", "YARROW & SONS LLC": "Yarrow & Sons" };

const books = Object.entries(W.filerLedger).filter(([, e]) => e.qs[0] === QUARTER.now && e.qs[1] === QUARTER.prior).map(([key, e]) => {
  const w = [0, 1].map((q) => { const own = SECTORS.map((_, i) => add(e.rows.filter((r) => r[0] === i && r[1] === q), 2)), all = own.reduce((a, b) => a + b, 0); return own.map((v) => 100 * v / all); });
  const d = w[0].map((v, i) => v - w[1][i]), now = e.rows.filter((r) => r[1] === 0);
  return { key, raw: e.n, filed: e.f, w, d, moved: d.reduce((a, v) => a + Math.abs(v), 0) / 2, value: add(now, 2), net: SECTORS.map((_, i) => { const r = now.filter((x) => x[0] === i); return add(r, 3) ? (add(r, 4) - add(r, 5)) / add(r, 3) : null; }), breadth: (add(now, 4) - add(now, 5)) / add(now, 3) };
}).sort((a, b) => b.moved - a.moved);
const order = W.rotation.sectors.slice().sort((a, b) => b.wNow - a.wNow);
const partOf = (list, key) => (list || []).find((r) => r.s === key) || null;

async function booksOf(o, key = null) {
  const bad = new Bad(), who = books.find((b) => b.key === key) || null, rows = await tableOf(o.page, "#poSlB .po-rows"), at = (r) => SECTORS.indexOf(r.s);
  bad.is(rows.map((r) => r.s.parts[0] || r.s.text), order.map((r) => SHORT[r.s]), "eleven sectors by their weight in the mean book");
  if (rows.length !== 11) return bad.list;
  const svgs = await o.page.$$eval("#poSlB .po-rows .lx-tr:not(.lx-th)", (list) => list.map((r) => ({ dots: [...r.querySelectorAll('[data-k="each"] .po-dot')].map((c) => [Number(c.getAttribute("cx")), c.dataset.tone || null]), w: Number((r.querySelector('[data-k="each"] svg') || { getAttribute: () => 0 }).getAttribute("width")), ins: [...r.querySelectorAll('[data-k="ins"] text')].map((t) => t.textContent), ring: r.querySelectorAll('[data-k="each"] .po-ring').length })));
  const one = (c) => (c.parts.length && c.parts[0] ? c.parts[0] : c.text), two = (c) => c.parts[1], extreme = (n, way) => books.reduce((a, b) => (way * b.d[n] > way * a.d[n] ? b : a)), called = await o.page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#poFiB .po-name")].map((e) => [e.closest(".lx-tc").title.split(", filed")[0], e.textContent])));
  order.forEach((q, i) => {
    const r = rows[i], n = at(q), now = who ? who.w[0][n] : q.wNow, d = who ? who.d[n] : q.dW, breadth = who ? who.net[n] : q.breadth, ven = partOf(W.shorts.venues.sectors, q.s), ins = partOf(W.insiders.sectors, q.s), f = partOf(W.shorts.ftd.sectors, q.s);
    bad.is([one(r.w), r.d.text, r.d.tone], [px(now, 2), signed(d, 2), tone(Number(d.toFixed(9)))], SHORT[q.s] + " prints its weight and its change");
    if (r.m) {
      bad.is([two(r.s), two(r.w)], [books.filter((b) => b.d[n] > 0).length + " of " + books.length + " filers up", "from " + px(who ? who.w[1][n] : q.wPrior, 2)], SHORT[q.s] + "'s second line counts the filers and says the weight it came from");
      const ends = [extreme(n, 1), extreme(n, -1)];
      r.m.parts.forEach((t, k) => bad.that(t.startsWith(signed(ends[k].d[n], 2) + " ") && (!called[ends[k].raw] || t.endsWith(" " + called[ends[k].raw])), SHORT[q.s] + " names who raised it most and who cut it most: " + t));
      bad.is([r.v.parts[1] || "", r.f.parts[1]], [ven ? ven.n + " name" + (ven.n > 1 ? "s" : "") : "", f.n + " names"], SHORT[q.s] + " counts the names under its short side");
    }
    if (r.b) bad.is(r.b.text, breadth === null ? DASH : pct(breadth, 1, true), SHORT[q.s] + "'s positions raised less cut");
    if (r.v) bad.is(r.v.text, ven ? pct(ven.ratio, 0) : DASH, SHORT[q.s] + "'s short sales, or a dash where no name was read");
    if (r.f) bad.is(r.f.text, money(f.notional), SHORT[q.s] + "'s fails in dollars");
    bad.is(svgs[i].ins, [int(ins.sellers), int(ins.buyers), ...(r.m ? [pct(ins.buyers / (ins.buyers + ins.sellers), 0) + " buyers"] : [])], SHORT[q.s] + "'s insiders, sold then bought");
    const own = books.map((b) => b.d[n]).sort((a, b) => a - b), dots = svgs[i].dots.slice().sort((a, b) => a[0] - b[0]), most = Math.max(1, ...books.flatMap((b) => b.d.map(Math.abs))), half = svgs[i].w / 2, X = (v) => half + Math.sign(v) * Math.sqrt(Math.abs(v) / most) * (half - 5);
    bad.is(dots.length, books.length, SHORT[q.s] + " has a dot for each filer");
    if (dots.length === own.length) bad.that(dots.every((p, k) => Math.abs(p[0] - X(own[k])) < 0.12 && p[1] === (tone(own[k]) || "flat")), SHORT[q.s] + "'s dots stand at each filer's own change");
    bad.is(svgs[i].ring, who ? 1 : 0, "only a chosen filer is ringed");
  });
  const slope = await o.page.evaluate(() => { const s = document.querySelector(".po-slope svg.lx-svg"); return { from: [...s.querySelectorAll('circle[r="1.7"]')].map((c) => Number(c.getAttribute("cy"))), text: [...s.querySelectorAll("text")].map((t) => t.textContent) }; });
  const was = order.map((q) => (who ? who.w[1][at(q)] : q.wPrior)).filter((v) => v > 0.2).sort((a, b) => b - a), ys = slope.from.slice().sort((a, b) => a - b), hi = Math.log(was[0]), lo = Math.log(was[was.length - 1]), y0 = ys[0], y1 = ys[was.length - 1];
  bad.that(was.every((v, i) => Math.abs(ys[i] - (y0 + (hi - Math.log(v)) / (hi - lo) * (y1 - y0))) < 0.6), "the lines start at the earlier weights, on a scale of ratios");
  bad.that([day(QUARTER.prior), day(QUARTER.now)].every((t) => slope.text.includes(t)), "between two dated quarter ends");
  const into = order.reduce((a, r) => (r.dW > a.dW ? r : a)), out = order.reduce((a, r) => (r.dW < a.dW ? r : a)), count = (r, up) => books.filter((b) => (up ? b.d[at(r)] > 0 : b.d[at(r)] < 0)).length;
  if (!who) bad.is(await sayOf(o.page), `${SHORT[into.s]} gained weight in ${count(into, true)} of ${books.length} large books; ${SHORT[out.s]} lost it in ${count(out, false)}.`, "the sentence counts the books that moved each way");
  else { const hiI = who.d.indexOf(Math.max(...who.d)), loI = who.d.indexOf(Math.min(...who.d)); bad.that((await sayOf(o.page)).endsWith(` moved ${signed(who.d[hiI], 2)} points into ${SHORT[SECTORS[hiI]]}, ${signed(who.d[loI], 2)} in ${SHORT[SECTORS[loI]]}.`), "the sentence names what the chosen filer moved: " + await sayOf(o.page)); }
  bad.is(await o.page.textContent("#poSay .bx-say-r"), `Holdings of${day(QUARTER.now)}filed by ${day(books.map((b) => b.filed).sort().pop())}`, "the quarter and the last filing are dated");
  return bad.list;
}

async function crew(o) {
  const bad = new Bad(), rows = await tableOf(o.page, "#poFiB"), left = await o.page.evaluate(() => { const b = document.querySelector("#poFi .ui-more"); return !b || b.hidden ? 0 : Number(b.textContent.replace(/\D/g, "")); });
  bad.is(rows.length + left, books.length, "every filer with both quarters has a row or is counted");
  rows.forEach((r, i) => {
    const b = books[i], hi = b.d.indexOf(Math.max(...b.d)), lo = b.d.indexOf(Math.min(...b.d));
    bad.is([r.m.text, r.v ? r.v.text : money(b.value)], [px(b.moved, 1), money(b.value)], "the filers stand by how far their book moved");
    if (NAMES[b.raw]) bad.is(r.t.parts[r.t.parts.length - 1], NAMES[b.raw], "a filer is called what it is called");
    if (r.b) bad.is([r.b.text, r.b.tone], [pct(b.breadth, 0, true), tone(b.breadth)], "positions raised less cut");
    if (r.hi) bad.is([r.hi.text, r.lo.text], [signed(b.d[hi], 2) + " " + SHORT[SECTORS[hi]], signed(b.d[lo], 2) + " " + SHORT[SECTORS[lo]]], "the sectors it moved into and out of");
  });
  bad.that(rows.some((r) => /^Vantree( Global)?$/.test(r.t.parts[r.t.parts.length - 1])) || rows.length < 20, "two filers of one name stay apart");
  return bad.list;
}

const flows = (() => {
  const rows = W.insiders.sectors.map((r) => ({ name: SHORT[r.s], days: r.days, buyers: r.buyers, sellers: r.sellers })).sort((a, b) => b.buyers / (b.buyers + b.sellers) - a.buyers / (a.buyers + a.sellers));
  const all = { name: "All eleven", days: rows[0].days.map((d, i) => [d[0], rows.reduce((a, r) => a + (r.days[i][1] || 0), 0), rows.reduce((a, r) => a + (r.days[i][2] || 0), 0)]), buyers: rows.reduce((a, r) => a + r.buyers, 0), sellers: rows.reduce((a, r) => a + r.sellers, 0) };
  return [all, ...rows];
})();
async function insiders(o) {
  const bad = new Bad(), rows = await tableOf(o.page, "#poInB"), marks = await o.page.$$eval("#poInB .lx-tb .lx-tr", (list) => list.map((r) => ({ bars: [...r.querySelectorAll('[data-k="p"] path[stroke]')].reduce((a, p) => a + (p.getAttribute("d").match(/M/g) || []).length, 0), gaps: [...r.querySelectorAll('[data-k="p"] path.lx-hair')].filter((p) => /v6$/.test(p.getAttribute("d"))).length })));
  bad.is(rows.map((r) => r.s.text), flows.map((r) => r.name), "all eleven, then the sectors by buyers' share");
  rows.forEach((r, i) => {
    const q = flows[i];
    bad.is([r.x.text, r.b.text, r.h ? r.h.text : pct(q.buyers / (q.buyers + q.sellers), 0)], [int(q.sellers), int(q.buyers), pct(q.buyers / (q.buyers + q.sellers), 0)], q.name + " counts who sold, who bought and the buyers' share");
    bad.is(marks[i], { bars: q.days.filter((d) => d[1]).length + q.days.filter((d) => d[2]).length, gaps: q.days.filter((d) => d[1] === null).length }, q.name + " draws each filing day, and a day with no row as a gap");
  });
  const text = await o.page.$$eval("#poDoB svg.lx-svg text", (a) => a.map((t) => t.textContent)), part = (list) => pct(add(list, 1) / (add(list, 1) + add(list, 2)), 0);
  for (const q of flows) { const i = text.indexOf(q.name); bad.is([i > 0, text[i + 1]], [true, part(q.days.slice(-LATE))], q.name + "'s share over the last " + LATE + " days"); bad.that(text.includes(part(q.days.slice(0, -LATE))), q.name + "'s share before them"); }
  const more = flows.slice(1).filter((r) => r.buyers > r.sellers).map((r) => r.name);
  bad.is(await sayOf(o.page), `Insider buyers outnumber sellers in ${more.length} of 11 sectors${more.length <= 2 ? ": " + more.join(" and ") : ""}.`, "the sentence counts the sectors where buyers lead");
  await o.page.focus("#poInB .po-days");
  await o.page.keyboard.press("End");
  const last = flows[0].days[57];
  bad.is(await o.page.textContent("#poInM"), `Fri ${day(last[0])}, all eleven: ${last[1]} bought, ${last[2]} sold`, "the arrow keys read a day in the pane's line");
  return bad.list;
}

const FIRST = "SYV201", fails = W.shorts.ftd.top, sold = W.shorts.venues.top;
async function named(o, t, blank = false) {
  const bad = new Bad(), got = await o.page.evaluate(() => ({ title: document.getElementById("poOnT").textContent, note: document.getElementById("poOnM").textContent, link: document.querySelector("#poOn a.ui-more").getAttribute("href"), facts: [...document.querySelectorAll("#poOnB .lx-fact-v")].map((e) => e.textContent), none: (document.querySelector("#poOnB .bx-none") || { textContent: "" }).textContent, bars: [...document.querySelectorAll("#poOnB svg.lx-svg path")].filter((p) => /^M[\d.]+ [\d.]+V[\d.]+$/.test(p.getAttribute("d")) && p.checkVisibility() && !(p.getAttribute("class") || "").includes("halo") && p.getAttribute("stroke")).length, rules: document.querySelectorAll("#poOnB .bx-place svg").length }));
  const f = fails.find((r) => r.t === t), v = sold.find((r) => r.t === t), ps = record(t).ps;
  bad.is([got.title, got.link], [t, "/flows/ticker/?t=" + t], "the pane is titled with its name and leads to its page");
  if (blank) { bad.is([got.none, got.bars, got.rules], [DASH + " Not read for this name yet.", 0, (f ? 1 : 0) + (v ? 1 : 0)], t + " has no stored history: it says so, and is placed among the forty"); bad.is(got.facts, [num(f.q), pct(f.share, 1), DASH, DASH, DASH, DASH], "what is not read is a dash"); return bad.list; }
  const rows = ps.parts.ftd.x.rows, days = ps.parts.svx.x.days, own = ps.parts.ibs.x.rows, s = v || null;
  bad.is(got.facts, [num(f ? f.q : rows[0][1]), f ? pct(f.share, 1) : "<" + pct(Math.min(...fails.map((r) => r.share)), 1), pct(days[0][1] / days[0][2], 0), pct(add(days, 1) / add(days, 2), 0), int(add(own, 1)), int(add(own, 2))], t + "'s last fail, its share of a day or the least a listed name has, its short sales pooled over ten days, its insiders");
  bad.is(got.note, `fails and price, ${day(rows[rows.length - 1][0])} to ${day(rows[0][0])}`, "with the span it covers");
  bad.is(got.bars, rows.length, "a bar for each settlement day");
  void s;
  return bad.list;
}
async function short(o) {
  const bad = new Bad(), S = await o.page.evaluate(() => { const s = document.querySelector("#poFtB svg.lx-svg"), n = (e, k) => Number(e.getAttribute(k)); return { h: n(s, "height"), text: [...s.querySelectorAll("text")].map((t) => ({ s: t.textContent, x: n(t, "x"), y: n(t, "y"), a: t.getAttribute("text-anchor") })), dots: [...s.querySelectorAll("circle")].filter((c) => !/lx-halo|po-ring/.test(c.getAttribute("class") || "") && n(c, "r") >= 2.4 && n(c, "r") <= 3.4).map((c) => [n(c, "cx"), n(c, "cy")]) }; });
  const usd = (t) => Number(t.slice(1, -1)) * { K: 1e3, M: 1e6, B: 1e9 }[t.slice(-1)], across = S.text.filter((t) => t.y === S.h - 4).map((t) => [Math.log(usd(t.s)), t.x]), up = S.text.filter((t) => t.x === 30 && /%$/.test(t.s)).map((t) => [Math.log(Number(t.s.slice(0, -1)) / 100), t.y - 4]);
  bad.that(across.length >= 3 && up.length >= 2, "both scales are labelled");
  if (across.length < 2 || up.length < 2) return bad.list;
  const line = (list) => { const a = list[0], b = list[list.length - 1], k = (b[1] - a[1]) / (b[0] - a[0]); return (v) => a[1] + (Math.log(v) - a[0]) * k; }, X = line(across), Y = line(up), drawn = fails.filter((r) => r.notional > 0);
  bad.is(S.dots.length, drawn.length, "a light for each name whose fail has a price");
  bad.that(S.text.some((t) => t.s === `${fails[0].t} ${pct(fails[0].share, 0)}`), "the name the sentence tells of carries its share in the field: " + S.text.map((t) => t.s).filter((t) => t.startsWith(fails[0].t)).join());
  bad.that(drawn.every((r) => S.dots.some((d) => Math.abs(d[0] - X(r.notional)) < 1.6 && Math.abs(d[1] - Y(r.share)) < 1.6)), "each at its dollars and its share of a day, on scales of ratios");
  if (await o.page.evaluate(() => innerWidth >= 2000)) bad.is((await tableOf(o.page, "#poFtB .po-kin")).map((r) => [r.s.text, r.n.text, r.v.text]), W.shorts.ftd.sectors.slice().sort((x, y) => y.notional - x.notional).map((q) => [SHORT[q.s], `${q.heavy} of ${q.n}`, money(q.notional)]), "the sectors by the dollars that failed, over every name read");
  const a = await tableOf(o.page, "#poFnB"), b = await tableOf(o.page, "#poSvB");
  a.forEach((r, i) => { const q = fails[i]; bad.is([r.t.parts.filter(Boolean)[0], r.q.text, r.v ? r.v.text : 0, r.p.text], [q.t, num(q.q), r.v ? (q.notional === null ? DASH : money(q.notional)) : 0, pct(q.share, 1)], "a fail prints its shares, its value or a dash, and its share of a day"); if (r.x) bad.is(r.x.text, q.sec ? SHORT[q.sec] : DASH, q.t + "'s sector"); });
  b.forEach((r, i) => { const q = sold[i]; bad.is([r.t.parts.filter(Boolean)[0], r.a.text, r.c ? r.c.text : 0, r.p.text], [q.t, q.ratio10 === null ? DASH : pct(q.ratio10, 1), r.c ? (q.ratio10 === null ? DASH : signed((q.ratio - q.ratio10) * 100, 1)) : 0, pct(q.ratio, 1)], "a short sale prints ten days, the change and the last day"); });
  bad.is(await sayOf(o.page), `Fails in ${fails[0].t} reached ${pct(fails[0].share, 0)} of a day's volume, the most of 794 names.`, "the sentence names the largest fail");
  bad.list.push(...await named(o, FIRST));
  return bad.list;
}

const browser = await launch(), SIZES = { d: false, w: false, t: true, m: true }, JUDGE = { books: booksOf, insiders, short };
ok(["books", "insiders", "short"].every((t) => HTML.includes(`id="poT-${t}"`)) && !/<script[^>]+flows-pos-short/.test(HTML) && /data-defer="pos-short" data-src="[^"]*flows-pos-short\.js\?v=/.test(HTML), "three views, the short side in a deferred group");
const settled = async (o, view) => { if (view === "short") { await o.page.waitForFunction(() => /^SY/.test(document.getElementById("poOnT").textContent) && !/Reading/.test(document.getElementById("poOnB").textContent), null, { timeout: 15000 }); } await still(o.page); return o; };

for (const [size, scrolls] of Object.entries(process.env.PLANTS_ONLY ? {} : SIZES)) for (const view of VIEWS) {
  const o = await settled(await openPos(browser, { size, hash: "#view=" + view }), view);
  eq(o.errors, [], size + " " + view + ": no script failed");
  eq(await layoutFaults(o.page, { scrolls }), [], `${size} ${view}: nothing is cut, nothing overlaps, no pane is empty and every target is reachable`);
  eq(await wordFaults(o.page, { never: NEVER }), [], `${size} ${view}: sentences are short, in TRT, and claim nothing`);
  if (size === "d" || size === "w") { eq(await JUDGE[view](o), [], `${size} ${view}: every figure is the stored filing's`); if (view === "books") eq(await crew(o), [], size + ": the filers are listed whole"); }
  await o.close();
}
if (!process.env.PLANTS_ONLY) for (const view of VIEWS) { const o = await settled(await openPos(browser, { size: [720, 3000], hash: "#view=" + view }), view); eq(await crowdFaults(o.page), [], `a narrow window with a mouse, ${view}: two lines never share one line's height`); await o.close(); }

async function choosing(o) {
  const bad = new Bad(), { page } = o, pick = books[2];
  await page.click("#poFiB .lx-tb .lx-tr:nth-child(3) .lx-go");
  await still(page);
  bad.list.push(...await booksOf(o, pick.key));
  bad.is(await page.evaluate(() => [location.hash, document.querySelectorAll("#poFiB [data-on]").length]), ["#who=" + pick.key, 1], "the address keeps the filer and its row is marked");
  await page.click('#poSl .ui-more:text-is("All filers")');
  await still(page);
  bad.list.push(...await booksOf(o));
  bad.is(await page.evaluate(() => location.hash), "", "and all filers are one press back");
  return bad.list;
}
{ const o = await openPos(browser); eq(await choosing(o), [], "a filer is chosen and let go"); await o.close(); }
{ const o = await openPos(browser, { hash: "#who=" + books[7].key }); eq(await booksOf(o, books[7].key), [], "an address opens a filer's own book"); await o.close(); }
async function picks(o) {
  const bad = new Bad(), { page } = o;
  await page.click(`#poFnB .lx-tr:has(.lx-tk:text-is("SYP101")) .lx-go`);
  await page.waitForTimeout(400);
  bad.list.push(...await named(o, "SYP101", true));
  await page.click(`#poFnB .lx-tr:has(.lx-tk:text-is("SYP105")) .lx-go`);
  await page.waitForTimeout(400);
  bad.list.push(...await named(o, "SYP105"));
  bad.is(await page.evaluate(() => location.hash), "#view=short&t=SYP105", "the address keeps the name");
  await page.focus("#poFtB .ev-hero");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  bad.list.push(...await named(o, "SYP106"));
  return bad.list;
}
{ const o = await settled(await openPos(browser, { hash: "#view=short" }), "short"); eq(await picks(o), [], "a name is chosen by row and by key"); eq(o.requests.filter((r) => r.startsWith("/api/flows/positioning?")).length, 5 + 2, "a name's record is read once, and the first look asks for five at most"); await o.close(); }
{ const o = await settled(await openPos(browser, { hash: "#view=short&t=SYP107" }), "short"); eq([...await named(o, "SYP107"), o.requests.filter((r) => r.startsWith("/api/flows/positioning?")).join()], ["/api/flows/positioning?t=SYP107"], "an address opens its name and reads no other"); await o.close(); }
async function phone(o) {
  const bad = new Bad(), { page } = o, last = await page.evaluate(() => { const p = document.getElementById("poFn"), b = p.lastElementChild; return [b.className, b.textContent, p.querySelectorAll(".lx-tb .lx-tr").length]; });
  bad.is(last, ["ui-more", "+28 more", 12], "a phone's list stops at twelve and ends at its button");
  await page.tap("#poFn > .ui-more");
  bad.is(await page.$$eval("#bxSheet[open] .lx-tb .lx-tr", (a) => a.length), 40, "which opens all forty");
  await page.keyboard.press("Tab");
  bad.list.push(...await layoutFaults(page, { scrolls: true, focus: 4 }));
  return bad.list;
}
{ const o = await settled(await openPos(browser, { size: "m", hash: "#view=short" }), "short"); eq(await phone(o), [], "a phone opens the whole list in a sheet"); await o.close(); }
for (const [hash, view] of [["#view=rotation", "books"], ["#view=filings", "books"], ["#view=ftd", "short"], ["#view=nothing", "books"]]) { const o = await openPos(browser, { hash }); eq(await o.page.evaluate(() => document.querySelector('#poTabs [aria-selected="true"]').dataset.v), view, "an address kept from before opens its view: " + hash); await o.close(); }

const lines = (page) => page.evaluate(() => ({ say: document.querySelector("#poSay .bx-say-t").textContent, panes: [...document.querySelectorAll(".bx-view:not([hidden]) .bx-b")].map((b) => b.textContent.trim()), retry: Boolean(document.getElementById("poRetry")) }));
const FAILED = { say: "The filings could not be read just now.", retry: true }, PENDING = { say: "The first read lands after tonight's run.", retry: false }, whole = (said) => (t) => (t ? undefined : said());
async function failed(o) { const got = await lines(o.page), n = got.panes.length; return JSON.stringify(got) === JSON.stringify({ say: FAILED.say, panes: Array(n).fill(DASH + " not read"), retry: true }) ? [] : [JSON.stringify(got)]; }
async function unpublished(o) { const got = await lines(o.page), n = got.panes.length; return JSON.stringify(got) === JSON.stringify({ say: PENDING.say, panes: Array(n).fill(DASH + " not published yet"), retry: false }) ? [] : [JSON.stringify(got)]; }
for (const view of VIEWS) {
  for (const [name, said] of [["500", () => ({ httpStatus: 500, body: "{}" })], ["dropped", () => "abort"], ["garbled", () => ({ httpStatus: 200, body: "not json" })]]) { const o = await openPos(browser, { hash: "#view=" + view, answer: whole(said) }); eq([await failed(o), o.errors], [[], []], view + ": a read that failed says so and offers Retry (" + name + ")"); await o.close(); }
  const o = await openPos(browser, { hash: "#view=" + view, answer: whole(() => ({ status: "pending" })) }); eq([await unpublished(o), o.errors], [[], []], view + ": a night that has not published says so"); await o.close();
}
const without = (change) => { const w = posWorld(); change(w); return w; };
for (const [name, view, change, want] of [
  ["no filer with two quarters", "books", (w) => { w.rotation = { status: "pending", why: "unread", quarter: null, sectors: [] }; w.filerLedger = {}; }, ["No filer has both quarters on file yet.", [DASH + " Not read yet; names are read in rotation.", DASH + " Nothing to compare yet."]]],
  ["the feed silent on insiders", "insiders", (w) => { w.insiders = { status: "unavailable", why: "failed", window: null, sectors: [] }; }, ["No insider row was read tonight.", [DASH + " The feed did not answer tonight.", DASH + " Nothing to compare yet."]]],
  ["a plan without the short side", "short", (w) => { w.shorts = { status: "unavailable", why: "plan", ftd: { names: 0, sectors: [], top: [] }, venues: { sectors: [], top: [] } }; }, ["No failure to deliver was read tonight.", [DASH + " The site's data plan does not include this.", DASH + " Pick a name to read its history.", DASH + " No failure to deliver was read.", DASH + " No short-sale volume was read."]]],
]) { const o = await openPos(browser, { hash: "#view=" + view, world: without(change) }), got = await lines(o.page); eq([got.say, got.panes, o.errors], [...want, []], name + " is said in words"); await o.close(); }
async function retried(patch = {}) {
  const bad = new Bad();
  let n = 0;
  const o = await openPos(browser, { patch, answer: (t) => (t ? undefined : n++ ? undefined : { httpStatus: 503, body: "{}" }) });
  await o.page.click("#poRetry");
  await o.page.waitForTimeout(900);
  bad.is([n, (await lines(o.page)).retry], [2, false], "Retry reads again and goes away");
  if (n === 2) bad.list.push(...await booksOf(o));
  await o.close();
  return bad.list;
}
eq(await retried(), [], "a failed read is one press from the page");

async function moves(view, size, patch = {}) {
  let go = null;
  const held = new Promise((done) => { go = done; }), body = posWorld();
  const o = await openPos(browser, { size, patch, hash: "#view=" + view, ready: false, answer: (t) => (t ? undefined : held.then(() => body)) });
  const boxes = () => o.page.evaluate(() => [...document.querySelectorAll("#poTabs, #poSay, .bx-view:not([hidden]) .bx-p")].map((e) => { const b = e.getBoundingClientRect(); return [e.id, Math.round(b.left), Math.round(b.top), innerWidth < 900 ? 0 : Math.round(b.width), innerWidth < 900 ? 0 : Math.round(b.height)]; }));
  const was = await boxes();
  go();
  await o.page.waitForTimeout(700);
  await settled(o, view);
  const now = await boxes(), first = innerSame(size, was, now);
  await o.close();
  return first;
}
const innerSame = (size, was, now) => (size === "m" ? now.slice(0, 3).filter((b, i) => JSON.stringify(b) !== JSON.stringify(was[i])) : now.filter((b, i) => JSON.stringify(b) !== JSON.stringify(was[i]))).map((b) => b.join(" "));
for (const view of VIEWS) for (const size of ["d", "m"]) eq(await moves(view, size), [], `${size} ${view}: nothing on the first screen moves when the filings land`);

const HOLD = { books: ["books", booksOf], crew: ["books", crew], insiders: ["insiders", insiders], short: ["short", short], room: ["short", short, "", undefined, "w"] };
const PLANTS = [
  ["a filer that has only an older quarter counted", HOLD.crew, { [PAGE]: [["|| e.qs[0] !== quarter.now || e.qs[1] !== quarter.prior) return null;", ") return null;"]] }],
  ["weights as a share of the largest sector", ["books", (o) => booksOf(o, books[7].key), "#who=" + books[7].key], { [PAGE]: [["const w = v.map((x, q) => x.map((y) => 100 * y / sum[q]))", "const w = v.map((x) => x.map((y) => 100 * y / Math.max(...x)))"]] }],
  ["filers' changes on a straight scale", HOLD.books, { [PAGE]: [["Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / top))", "Math.sign(v) * Math.min(1, Math.abs(v) / top)"]] }],
  ["how far a book moved, counted twice", HOLD.crew, { [PAGE]: [["d.reduce((a, x) => a + Math.abs(x), 0) / 2", "d.reduce((a, x) => a + Math.abs(x), 0)"]] }],
  ["bought and sold swapped", HOLD.books, { [PAGE]: [["\"text-anchor\": \"end\", text: F.int(q.sellers) }, svg);", "\"text-anchor\": \"end\", text: F.int(q.buyers) }, svg);"]] }],
  ["a sector nobody read printed as zero", HOLD.books, { [PAGE]: [["put(n.lxS, d ? d.text : null, o.tone", "put(n.lxS, d ? d.text : \"0%\", o.tone"]] }],
  ["a day with no row drawn as a quiet one", HOLD.insiders, { [PAGE]: [["if (d[1] === null) { s(\"path\", { class: \"lx-hair\", d: `M${x} ${y - 3}v6` }, svg); return; }", ""]] }],
  ["the last days compared with the whole", HOLD.insiders, { [PAGE]: [["was: part(days.slice(0, -late))", "was: part(days)"]] }],
  ["buyers over sellers for buyers over both", HOLD.insiders, { [PAGE]: [["v: r.buyers + r.sellers ? r.buyers / (r.buyers + r.sellers) : null", "v: r.sellers ? r.buyers / r.sellers : null"]] }],
  ["fails placed by shares and not by dollars", HOLD.short, { [SIDE]: [["xs = rows.map((r) => ln(r.notional))", "xs = rows.map((r) => ln(r.q))"], ["x: X(r.notional), y: Y(r.share)", "x: X(r.q), y: Y(r.share)"]] }],
  ["the last day alone for ten days", HOLD.short, { [SIDE]: [["ten = days.length ? days.reduce((q, x) => q + x[1], 0) / days.reduce((q, x) => q + x[2], 0) : null", "ten = days.length ? day[1] / day[2] : null"]] }],
  ["the first name kept though nothing is stored for it", HOLD.short, { [SIDE]: [["S.one = list.find((t) => has(drill.get(t))) || list[0];", "S.one = list[0];"]] }],
  ["a fail with no price valued at zero", HOLD.short, { [SIDE]: [["put(n, known(r.notional) ? F.money(r.notional) : null); why(n,", "put(n, F.money(r.notional || 0)); why(n,"]] }],
  ["a name under the list given the list's largest share", HOLD.short, { [SIDE]: [["Math.min(...a.map((r) => r.share).filter(known))", "Math.max(...a.map((r) => r.share).filter(known))"]] }],
  ["the sentence's own name left unmarked in the field", HOLD.short, { [SIDE]: [["const said = d.i === 0 ? d.r.t + \" \" + F.pct(d.r.share, 0) : d.r.t,", "const said = d.r.t,"]] }],
  ["sectors in the order they were stored", HOLD.room, { [SIDE]: [[".sort((a, b) => b.notional - a.notional)", ""]] }],
  ["a failed read worded as unpublished", ["books", failed, "", whole(() => ({ httpStatus: 500, body: "{}" }))], { [PAGE]: [["S.bad = !r.body;", "S.bad = false;"]] }],
  ["an unpublished night worded as a failure", ["books", unpublished, "", whole(() => ({ status: "pending" }))], { [PAGE]: [["S.bad = !r.body;", "S.bad = !S.P;"]] }],
];
for (const [name, [view, judge, hash, answer, size], patch] of PLANTS) { const o = await openPos(browser, { size: size || "d", hash: hash || "#view=" + view, patch, answer }); let bad; try { await settled(o, view); bad = await judge(o); } catch (e) { bad = [String(e)]; } await o.close(); ok(bad.length > 0, "PLANTED WRONG BUILD caught: " + name); }
ok((await retried({ [PAGE]: [["function retry() { if (S.pending) return; S.refocus = true; load(); }", "function retry() { if (S.pending) return; S.refocus = true; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a Retry that reads nothing");
ok((await moves("books", "d", { [PAGE]: [["status.textContent = S.P ? \"Filings loaded.\" : lack();", "status.textContent = S.P ? \"Filings loaded.\" : lack(); root.style.paddingTop = \"20px\";"]] })).length > 0, "PLANTED WRONG BUILD caught: a page that moves when its filings land");
for (const [name, patch, size, view] of [
  ["a page taller than the screen", { [CSS]: [[".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 100dvh; padding-bottom: 12px; overflow: hidden; }", ".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 130dvh; }"]] }, "d", "books"],
  ["names written over each other", { [SIDE]: [[".find((b) => !hit(b, d.i));", "[0];"]] }, "d", "short"],
  ["a phone row wider than its pane", { [PAGE]: [["beamsCell({ min: w < 560 ? 90 : 150, lo: 56 }),", "beamsCell({ min: 190 }),"]] }, "m", "insiders"],
]) { const o = await settled(await openPos(browser, { size, patch, hash: "#view=" + view }), view); ok([...await layoutFaults(o.page, { scrolls: SIZES[size] }), ...await wordFaults(o.page, { never: NEVER })].length > 0, "PLANTED WRONG BUILD caught: " + name); await o.close(); }

await browser.close();
void HELP; void MID; void MINUS; void SESSION;
if (!misses.length) console.log(`\u2713 flows-pos-render: ${checks} assertions: Positioning's three views at four sizes, every figure against its own sum of the stored filings, its choices, its states and its first paint, ${PLANTS.length + 5} planted wrong builds caught`);
