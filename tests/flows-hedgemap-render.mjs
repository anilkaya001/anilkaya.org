import assert from "node:assert/strict";
import vm from "node:vm";
import { launch } from "./lib/browser.mjs";
import { inventedBook, inventedHedge } from "./lib/hedge-book.mjs";
import { DAY0, T, emitted, file, openName } from "./lib/name-page.mjs";
import { bsmGreeks } from "../shared/flows-quant-bs.js";
import { closeUtcMs } from "../shared/flows-quant-time.js";

const SCRIPT = "/assets/js/flows-ticker-hedge.js", PURE = file(SCRIPT);
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const near = (a, b, e) => Math.abs(a - b) <= e;
const load = (src) => { const ctx = { Math, Number, Array, Object, String }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.__HedgeTest; };
const once = (src, from, to) => { assert.equal(src.split(from).length, 2, "a planted build did not apply: " + from); return src.replace(from, () => to); };

const card = emitted("card-" + T), SPOT = card.engine.spot, Q = inventedHedge(SPOT, DAY0), BOOK = inventedBook(SPOT, DAY0);
const day = (d) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);
const deltaAt = (S, i) => { const gone = (closeUtcMs(Q.days[i]) - closeUtcMs(DAY0)) / (365 * 86400000); return BOOK.reduce((a, c) => (c.T - gone <= 1e-9 ? a : a + (c.type === "C" ? 1 : -1) * 100 * c.oi * bsmGreeks({ S, K: c.K, r: 0.04, q: 0, sigma: c.sigma, T: c.T - gone, type: c.type }).delta), 0); };
const flat = (v) => ({ ...Q, g: Q.g.map((r, i) => r.map(() => v(i))) });

function battery(M) {
  const bad = [], rule = (name, pass) => { let on = false; try { on = pass() === true; } catch { on = false; } if (!on) bad.push(name); };
  rule("a whole map reads; a cut, empty or older one does not", () => M.readable(Q) && ![null, { ...Q, v: 2 }, { ...Q, g: Q.g.slice(1) }, { ...Q, unit: 0 }, { ...Q, g: Q.g.map((r) => r.slice(1)) }, { ...Q, g: Q.g.map((r) => r.map(() => null)) }].some(M.readable));
  rule("SHARES DEALERS TRADE are the book's change of delta with its sign turned, up and down, now and later", () => [0, 5, 12].every((i) => [0.92, 0.96, 1.04, 1.09].every((k) => { const want = -(deltaAt(SPOT * k, i) - deltaAt(SPOT, i)), got = M.sharesTo(Q, i, SPOT * k), size = Math.max(Math.abs(want), 2000); return near(got, want, 0.05 * size + 900); })));
  rule("long gamma sells a rally and buys a dip; short gamma does the reverse", () => { const l = flat(() => 500), s = flat(() => -500), up = SPOT * 1.03, dn = SPOT * 0.97; return M.sharesTo(l, 0, up) < 0 && M.sharesTo(l, 0, dn) > 0 && M.sharesTo(s, 0, up) > 0 && M.sharesTo(s, 0, dn) < 0; });
  rule("no move, no trade; beyond the map, no figure", () => M.sharesTo(Q, 0, SPOT) === 0 && M.moneyTo(Q, 0, SPOT * 3) === null && M.gammaAt(Q, 0, SPOT / 3) === null);
  rule("dollars are the shares at the price reached", () => near(M.moneyTo(Q, 0, SPOT * 1.05), M.sharesTo(Q, 0, SPOT * 1.05) * SPOT * 1.05, 1));
  rule("a constant gamma trades one unit for each percent", () => near(M.moneyTo(flat(() => 999), 0, SPOT * 1.01), -999 * Q.unit * 1.0, 0.02 * 999 * Q.unit));
  rule("the turn stands where the sign changes", () => { const row = Array.from({ length: 41 }, (_, j) => (j - 25.5) * 10), q = { ...Q, g: Q.g.map(() => row) }, f = M.flipsOf(q, 0); return f.length === 1 && near(f[0], M.priceAt(q, 25.5), 1e-9) && M.flipsOf(flat(() => 5), 0).length === 0; });
  rule("the cone grows with the root of time", () => { const [a, b] = M.coneAt(Q, 4), [, c] = M.coneAt(Q, 16); return near(Math.log(b / SPOT), 0.32 * Math.sqrt(4 / 252), 1e-9) && near(a * b, SPOT * SPOT, 1e-6) && near(Math.log(c / SPOT), 2 * Math.log(b / SPOT), 1e-9); });
  rule("the sentence says the sign, its turn and its day", () => M.headline(flat(() => -400), day) === "Short gamma here: hedges push with the move." && M.headline(flat(() => 400), day) === "Long gamma here: hedges lean against the move." && M.headline(flat(() => 5), day) === "Close to balance here: hedges add little either way." && M.headline(flat((i) => (i < 4 ? -300 : 300)), day) === "Short gamma here now, long after the " + day(Q.days[4]) + " close.");
  rule("a sign that only fades is not called a turn", () => M.turnOf(flat((i) => (i < 4 ? -300 : 4))) === null);
  rule("amber is short, ice is long, and between them the light goes out", () => { const st = M.stopsOf(Array.from({ length: 41 }, (_, j) => (j < 20 ? -400 : 400))); return st[0][1] === "ice" && st[st.length - 1][1] === "amber" && st.filter((x) => x[2] === 0).length === 2 && st.every((x, i) => !i || x[0] >= st[i - 1][0]); });
  rule("strength follows the size of the gamma", () => { const a = (v) => M.stopsOf(Array(41).fill(v))[0][2]; return a(0) === 0 && a(100) < a(400) && a(400) < a(999) && a(-400) === a(400); });
  rule("the table runs from the highest price down and stays on the map", () => { const t = M.targets(Q, [{ label: "Call wall", px: SPOT * 1.02 }, { label: "Far", px: SPOT * 4 }]); return t.every((r, i) => !i || r[1] < t[i - 1][1]) && t.some((r) => r[0] === "Call wall") && !t.some((r) => r[0] === "Far") && near(t.find((r) => r[0] === "+1 SD day")[1], SPOT * Math.exp(0.32 / Math.sqrt(252)), 1e-9); });
  rule("a typical day is read only where it is measured", () => M.volumeOf({ panels: { variation: { status: "ok", inputs: { adv: 5 } } } }) === 5 && M.volumeOf({ panels: { variation: { status: "unavailable", inputs: { adv: 5 } } } }) === null && M.volumeOf({}) === null);
  return bad;
}
const bad = battery(load(PURE));
assert.deepEqual(bad, [], "the page's model fails: " + bad.join("; "));
checks += 14;
for (const [name, from, to] of [
  ["dealers trade with their delta", "return sum === 0 ? 0 : -sum;", "return sum;"],
  ["a fall counted as a rise", "dir = up ? 1 : -1", "dir = 1"],
  ["shares off by a lot", "return LOT * gammaAt(q, i, x) / x;", "return gammaAt(q, i, x) / x;"],
  ["today's book for every session", "row = q.g[i];\n    return (row[a]", "row = q.g[0];\n    return (row[a]"],
  ["dollars at the old price", "n * price;", "n * q.spot;"],
  ["prices beyond the map answered", "if (!inside(q, price)) return null;\n    const to", "const to"],
  ["the cone grows with time itself", "Math.sqrt(i / YEAR); return", "(i / YEAR); return"],
  ["a fade called a turn", "Math.abs(v) < EVEN ? 0 :", ""],
  ["colours swapped", 'v < 0 ? "amber" : "ice"), n', 'v < 0 ? "ice" : "amber"), n'],
  ["no dark between the signs", "if (k && v * was < 0)", "if (false)"],
  ["the flip read at the nearest step", "last + row[last] / (row[last] - v)", "last"],
  ["an unmeasured volume used", 'V.status === "ok" ? V.inputs', "V ? V.inputs"],
]) { assert.ok(battery(load(once(PURE, from, to))).length, "a wrong build passed: " + name); planted++; }

const SHEET = "#m-hedgemap", DOCK = '.ft-dock-b[data-mod="m-hedgemap"]';
const withMap = JSON.parse(JSON.stringify(card)), without = JSON.parse(JSON.stringify(card));
withMap.engine.hedge = Q;
delete without.engine.hedge;
const said = (w) => w.page.evaluate((s) => document.querySelector(s + " .ls-say").textContent, SHEET);
const look = () => {
  const m = document.getElementById("m-hedgemap"), svg = m.querySelector(".hm-pic svg"), box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
  const texts = [...svg.querySelectorAll("text")].filter((t) => t.textContent).map((t) => ({ t: t.textContent, ...box(t) })), pic = box(svg), hits = [];
  texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => { if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 3 && b.t < a.b - 3) hits.push(a.t + " / " + b.t); }));
  return { cols: svg.querySelectorAll(".hm-col").length, flips: svg.querySelectorAll(".hm-flip").length, hits, out: texts.filter((t) => t.l < pic.l - 1 || t.r > pic.r + 1).map((t) => t.t), rows: [...m.querySelectorAll(".hm-tb tbody tr")].map((r) => [...r.children].map((c) => c.textContent)), exp: [...m.querySelectorAll(".hm-exp")].map((b) => ({ t: b.textContent, h: b.getBoundingClientRect().height })), wide: document.documentElement.scrollWidth - innerWidth, pic, body: box(m), words: m.innerText };
};
const browser = await launch();
try {
  const run = async (size) => {
    const w = await openName(browser, { size, api: (r) => (r === "card" ? { body: withMap } : null) });
    assert.ok(await w.until((s) => Boolean(document.querySelector(s)), DOCK), size + ": the dock offers the map");
    await w.page.evaluate((s) => document.querySelector(s).click(), DOCK);
    assert.ok(await w.until((s) => Boolean(document.querySelector(s + " .hm-col")), SHEET), size + ": the map is drawn");
    await w.run(600, 150);
    const g = await w.page.evaluate(look);
    ok(g.cols === 16 && g.flips >= 16, size + ": sixteen columns, each with its turn (" + g.flips + ")");
    ok(!g.hits.length && !g.out.length, size + ": no word in the picture meets another or leaves it (" + g.hits.concat(g.out).join("; ") + ")");
    ok(g.wide <= 0, size + ": the page keeps its width");
    ok(g.rows.length >= 6 && g.rows.every((r) => /^[+\u2212]\$/.test(r[2]) && /%$/.test(r[3])), size + ": every row signs its dollars and says its share of a day");
    ok(g.exp.length === 2 && g.exp[0].t.startsWith("Aug 28") && (size !== "phone" || g.exp.every((e) => e.h >= 44)), size + ": both near expiries are named and can be pressed");
    ok(/Priced (at \d\d:\d\d, )?with the stock at [\d,.]+\.|Priced at \d\d:\d\d, with the stock at [\d,.]+\./.test(g.words) && /Positions of Aug 24, held still/.test(g.words), size + ": the map says whose price and whose positions it stands on");
    ok(!/undefined|NaN|null|tape/i.test(g.words), size + ": nothing unread is printed");
    const before = g.rows[0][2];
    await w.page.evaluate((s) => document.querySelector(s + " .hm-exp:last-child").click(), SHEET);
    const later = await w.page.evaluate(look);
    ok(later.rows[0][2] !== before && /after Sep 4, if price goes to/.test(later.words), size + ": pressing an expiry moves the table to the session after it");
    await w.page.evaluate((s) => document.querySelector(s + " .hm-pic svg").focus(), SHEET);
    await w.page.keyboard.press("ArrowUp");
    const line = await said(w);
    ok(/^After Sep 4, to [\d.]+: dealers (buy|sell) \$[\d.]+[KMB]?, [\d.]+% of a day\.$/.test(line) && line.split(/\s+/).length <= 14, size + ": the arrow keys read a price in one sentence (" + line + ")");
    await w.page.keyboard.press("Escape");
    ok(/gamma here|balance here/.test(await said(w)) && await w.page.evaluate((s) => Boolean(document.querySelector(s + " .hm-col")), SHEET), size + ": Escape first lets the point go and keeps the sheet");
    assert.deepEqual(w.errors, [], size + ": no error on the page");
    await w.close();
  };
  await Promise.all(["desk", "phone"].map(run));
  await Promise.all(["wide", "tablet"].map(run));
  const w = await openName(browser, { api: (r) => (r === "card" ? { body: without } : null) });
  await w.until(() => Boolean(document.querySelector('.ft-dock-b[data-mod="m-hedge"]')));
  await w.run(400, 100);
  const state = await w.page.evaluate((s) => { const b = document.querySelector(s); return b ? { off: b.disabled || b.getAttribute("aria-disabled") === "true", why: b.title || b.textContent } : { off: true, why: "" }; }, DOCK);
  ok(state.off && !(await w.page.evaluate(() => document.getElementById("m-hedgemap"))), "a card without a map draws none: " + state.why);
  assert.deepEqual(w.errors, [], "and raises no error");
  await w.close();
} finally { await browser.close(); }
console.log(`flows-hedgemap-render: ${checks} checks, ${planted} wrong builds caught`);
