import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { ROOT, NAME, DAYS, GONE, card, quotes, truth, world, settled, after, state } from "./lib/view-world.mjs";
import { VIEW, presetView, viewPdf, viewCdf, ratioAt } from "../shared/flows-quant-view.js";
import { audit, focusAudit } from "./lib/design2-audit.mjs";
import { STRATEGY_TICKER, strategyWorld } from "./lib/design2-world.mjs";
import { FLOWS_PAGES, designShell } from "../shared/flows-pages.js";
import { optionSymbol } from "../shared/flows-quotes.js";

const AXE = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const NAMES = [["open", "hand", "look", "keys"], ["sad", "fit", "lab"], ["plants-a"], ["plants-b"]], argv = process.argv.join(" "), one = /--part=(\d)\/(\d)(?=\s|$)/.exec(argv), some = /--only=([\w,-]+)/.exec(argv);
if (one) assert.ok(Number(one[2]) === NAMES.length && one[1] >= 1 && one[1] <= NAMES.length, `the parts are 1/${NAMES.length} to ${NAMES.length}/${NAMES.length}`);
const RUNS = some ? some[1].split(",") : one ? NAMES[one[1] - 1] : NAMES.flat(), runs = (name) => RUNS.includes(name);
const picked = (flag) => { const a = process.argv.find((v) => v.startsWith(flag + "=")); return new RegExp(a ? a.slice(flag.length + 1) : "."); }, sized = (rows) => rows.filter(([w, h]) => picked("--size").test(`${w}x${h}`));
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const clean = (faults, m) => { assert.deepEqual(faults, [], m); checks++; };
const MINUS = "\u2212", DASH = "\u2014";
const px = (v) => v.toFixed(2), pct = (v) => Math.round(v * 100) + "%";
const odds = (v) => (v >= 0.995 && v < 1 ? ">99%" : v > 0 && v < 0.005 ? "<1%" : pct(v));
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const texts = (page) => page.evaluate(() => {
  const t = (id) => document.getElementById(id).textContent, all = (sel) => [...document.querySelectorAll(sel)];
  return {
    state: document.getElementById("vwMain").dataset.state, sum: t("vwSum"), say: all("#vwSay dd").map((d) => d.textContent), at: t("vwAt"), title: t("vwTitle"), fit: document.querySelector("#vwFit strong").textContent, why: t("vwWhy"),
    guide: all("#vwGuide li").map((l) => l.textContent), legs: all("#vwLegs li").map((l) => [l.dataset.side, l.children[1].textContent, l.children[2].textContent]),
    figs: Object.fromEntries(all("#vwFigs > div").map((d) => [d.querySelector("dt").textContent, [d.querySelector("dd span").textContent, d.querySelector("dd small").textContent, d.dataset.tone || ""]])),
    others: all("#vwOthers .vw-other").map((b) => [b.querySelector("b").textContent, b.querySelector("small").textContent, b.querySelector("strong").textContent]),
    lab: document.getElementById("vwLab").hidden ? null : document.getElementById("vwLab").getAttribute("href"), chips: all("#vwExps button").map((b) => [b.dataset.e, b.getAttribute("aria-checked"), b.textContent]),
    pressed: all("#vwPresets [aria-pressed=true]").map((b) => b.dataset.p), off: all("#vwPresets button").filter((b) => b.disabled).map((b) => b.dataset.p), presets: all("#vwPresets button").map((b) => b.dataset.p),
    grips: all(".vw-h").map((b) => ({ text: b.querySelector("b").textContent, now: Number(b.getAttribute("aria-valuenow")), said: b.getAttribute("aria-valuetext"), name: b.getAttribute("aria-label"), hidden: b.hidden })),
    strip: [...document.getElementById("vwStrip").children].map((e) => e.textContent), px: t("vwPx"), url: location.search, canvas: document.getElementById("vwCanvas").getAttribute("aria-label"), offText: document.getElementById("vwOff") ? t("vwOff") : null,
  };
});
const pay = (legs, cost, S) => legs.reduce((v, l) => v + l.qty * (l.type === "C" ? Math.max(S - l.K, 0) : Math.max(l.K - S, 0)), 0) * 100 - cost;
const whole = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "") + "$" + Math.abs(v).toLocaleString("en-US");
const usd = (v, signed) => (v < 0 ? MINUS : signed && v > 0 ? "+" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US"), exact = (v) => "$" + (v < 1000 ? v.toFixed(2) : Math.round(v).toLocaleString("en-US"));
const cdfAt = (law, S) => law.cdf(Math.log(S / law.F));

function sentence(market, mine) {
  const L = Math.log, up = (p) => L(p[2] / p[1]), low = (p) => L(p[1] / p[0]), move = mine[1] / market[1] - 1, width = L(mine[2] / mine[0]) / L(market[2] / market[0]) - 1, lean = L((up(mine) / up(market)) / (low(mine) / low(market)));
  const bits = [];
  if (Math.abs(move) >= 5e-4) bits.push((Math.abs(move) * 100).toFixed(1) + "% " + (move > 0 ? "higher" : "lower"));
  if (Math.abs(width) >= 5e-3) bits.push(Math.round(Math.abs(width) * 100) + "% " + (width > 0 ? "wider" : "narrower"));
  if (Math.abs(lean) >= Math.log(1.06)) bits.push(lean > 0 ? "leaning up" : "leaning down");
  return bits.length ? "Your view: " + bits.join(", ") : "The market's own view";
}

async function readsAs(page, want, label) {
  const d = await texts(page), out = [], miss = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${label}: ${what} ${JSON.stringify(a)} against ${JSON.stringify(b)}`); };
  miss("market range", d.say[0], px(want.market[0]) + " to " + px(want.market[2]));
  miss("your range", d.say[1], px(want.prices[0]) + " to " + px(want.prices[2]));
  miss("handles", d.grips.map((g) => g.text), want.prices.map(px));
  miss("sentence", d.sum, sentence(want.market, want.prices));
  const best = want.cards[0];
  if (!best) { miss("title with no structure", d.title, DASH); miss("lab link with no structure", d.lab, null); return out; }
  const legs = best.legs, cost = legs.reduce((v, l) => v + l.qty * (l.qty > 0 ? l.ask : l.bid), 0) * 100, ks = [0.01, ...legs.map((l) => l.K).sort((a, b) => a - b), 1e6], pays = ks.map((k) => pay(legs, cost, k)), worst = Math.min(...pays), top = pays[pays.length - 1] > pays[pays.length - 2] + 1 ? null : Math.max(...pays);
  miss("structure", d.title, best.name);
  miss("legs", d.legs, legs.map((l) => [l.qty > 0 ? "buy" : "sell", (l.qty > 0 ? "+" : MINUS) + Math.abs(l.qty) + (l.type === "C" ? " call " : " put ") + String(l.K), px(l.qty > 0 ? l.ask : l.bid)]));
  miss("fit", d.fit, pct(best.fit));
  miss("cost", d.figs[cost >= 0 ? "Debit" : "Credit"], [usd(Math.abs(cost)), "", ""]);
  miss("worst loss", d.figs["Worst loss"], [usd(worst, true), "", "down"]);
  miss("best gain", d.figs["Best gain"], top === null ? ["No cap", "", ""] : [usd(top, true), "", "up"]);
  const evens = (d.figs.Breakevens || d.figs.Breakeven)[0].split(", ").map(Number);
  if (evens.some((b) => Math.abs(pay(legs, cost, b)) > 0.51 * legs.length)) out.push(`${label}: a printed breakeven does not break even`);
  const grid = Array.from({ length: 60001 }, (_, i) => want.law.F * Math.exp(want.law.lo * 2.4 + (want.law.hi - want.law.lo) * 2.4 * i / 60000));
  const chance = (cdf) => { let v = pay(legs, cost, 0.01) > 0 ? cdf(grid[0]) : 0; for (let i = 1; i < grid.length; i++) if (pay(legs, cost, (grid[i] + grid[i - 1]) / 2) > 0) v += cdf(grid[i]) - cdf(grid[i - 1]); return v + (pays[pays.length - 1] > 0 ? 1 - cdf(grid[grid.length - 1]) : 0); };
  const mine = chance((S) => viewCdf(want.law, want.view, Math.log(S / want.law.F))), theirs = chance((S) => cdfAt(want.law, S)), said = d.figs["Chance of profit"];
  if (!near(Number(said[0].replace("%", "")), mine * 100, 0.75) || !near(Number(said[1].replace(/\D/g, "")), theirs * 100, 0.75)) out.push(`${label}: chance ${said} against ${mine} and ${theirs}`);
  miss("stake", d.figs["Growth-best stake"], [pct(Math.min(best.share, VIEW.SHARE_CAP)), (best.share > VIEW.SHARE_CAP ? "capped" : "arithmetic") + ", not advice", ""]);
  miss("runners-up", d.others.map((o) => [o[0], o[2]]), want.cards.slice(1).map((c) => [c.name, pct(c.fit)]));
  const link = new URL(d.lab, "https://example.test").searchParams;
  miss("lab link", [link.get("view"), link.get("t"), link.get("s"), link.get("expiry"), link.get("legs")], ["lab", NAME, "custom", want.row.expiry, legs.map((l) => NAME + want.row.expiry.slice(2).replace(/-/g, "") + l.type + String(Math.round(l.K * 1000)).padStart(8, "0") + "@" + l.qty).join(",")]);
  return out;
}

async function drawnAs(page, want, label) {
  const got = await page.evaluate(() => {
    const s = window.FlowsUI.view.stage, L = s.layout, at = [], hues = [];
    for (let k = 1; k < 20; k++) { const x = L.W * k / 20; at.push([s.priceAt(x), L.base - s.at(s.market, x), L.base - s.at(s.yours, x)]); }
    const lit = (x, y) => { const p = s.pixel(x, y); return [p[0] * p[3] / 255, p[1] * p[3] / 255, p[2] * p[3] / 255]; };
    for (let k = 8; k < L.W - 8; k += 6) { const m = s.at(s.market, k), y = s.at(s.yours, k); if (Math.abs(m - y) > 26) hues.push([m < y ? "less" : "more", lit(k, m + (y - m) * (m < y ? 0.22 : 0.78))]); }
    const line = [0.3, 0.5, 0.7].map((k) => { const x = L.W * k + 3, y = s.at(s.yours, x), sum = (p) => p[0] + p[1] + p[2]; return [sum(lit(x, y)), sum(lit(x, y + 60))]; });
    return { at, hues, line, span: s.span, base: L.base, top: L.top };
  });
  const out = [], q = (S) => want.law.pdf(Math.log(S / want.law.F)) / S, p = (S) => viewPdf(want.law, want.view, Math.log(S / want.law.F)) / S, scale = got.at.reduce((v, [S, m]) => (q(S) > v[0] ? [q(S), m / q(S)] : v), [0, 0])[1];
  for (const [S, m, y] of got.at) { if (!near(m, q(S) * scale, 2.2)) out.push(`${label}: the glass stands ${m.toFixed(1)} px at ${S.toFixed(2)}, its density says ${(q(S) * scale).toFixed(1)}`); if (!near(y, p(S) * scale, 2.2)) out.push(`${label}: the light stands ${y.toFixed(1)} px at ${S.toFixed(2)}, your density says ${(p(S) * scale).toFixed(1)}`); }
  for (const [side, [r, , b]] of got.hues) if (side === "more" ? !(b > r + 3) : !(r > b)) out.push(`${label}: where you think ${side} likely the gap is lit ${r.toFixed(0)} red and ${b.toFixed(0)} blue`);
  for (const [on, off] of got.line) if (!(on > off + 150)) out.push(`${label}: your line is not brighter than the glass under it (${on.toFixed(0)}, ${off.toFixed(0)})`);
  return out;
}

const labelsClear = (page, label) => page.evaluate((name) => {
  const s = window.FlowsUI.view.stage, L = s.layout, all = s.labels, out = [];
  all.forEach((a, i) => {
    if (a.a < 0 || a.b > L.W || a.c < 0 || a.d > L.H) out.push(`${name}: "${a.text}" leaves the stage`);
    if (a.text[0] === "+" && a.c < L.base + (L.phone ? 36 : 40) - 1) out.push(`${name}: "${a.text}" stands in the row of the axis`);
    if (a.c > L.base + (L.phone ? 36 : 40) - 1) for (const [line, ys] of [["structure", s.pay], ["ideal payoff", s.ideal]]) {
      const under = Array.from({ length: Math.ceil((a.b - a.a) / 2) }, (_, k) => s.at(ys, a.a + 2 * k)).filter((y) => y > a.c + 3 && y < a.d - 3).length * 2 / (a.b - a.a);
      if (under > 0.25) out.push(`${name}: the ${line} runs through "${a.text}"`);
    }
    for (const b of all.slice(i + 1)) if (Math.min(a.b, b.b) - Math.max(a.a, b.a) > 1 && Math.min(a.d, b.d) - Math.max(a.c, b.c) > 3) out.push(`${name}: "${a.text}" lies on "${b.text}"`);
  });
  if (!all.length) out.push(name + ": no label was drawn");
  return out;
}, label);

const fits = async (page, label, { scrolls = false } = {}) => {
  const a = await page.evaluate(audit), out = [];
  if (a.h1 !== 1) out.push(`${label}: ${a.h1} h1`);
  if (a.sw > a.iw) out.push(`${label}: ${a.sw - a.iw} px of sideways scroll`);
  if (!scrolls && a.sh > a.ih) out.push(`${label}: the page scrolls ${a.sh - a.ih} px`);
  for (const c of a.clipped) out.push(`${label}: ${c}`);
  for (const s of a.small) out.push(`${label}: small target ${s}`);
  out.push(...(await page.evaluate(() => ["vwLegs", "vwFigs", "vwOthers", "vwIn"].map((id) => document.getElementById(id)).filter((e) => e.getClientRects().length && e.scrollHeight - e.clientHeight > 1).map((e) => e.id + " spills " + (e.scrollHeight - e.clientHeight) + " px onto the row under it"))).map((m) => `${label}: ${m}`));
  const card = await page.evaluate(() => { const c = document.getElementById("vwFlow"), e = document.getElementById("vwEnd").getBoundingClientRect(), s = document.getElementById("vwStage").getBoundingClientRect(); return [getComputedStyle(c).overflowY === "auto" ? c.scrollHeight - c.clientHeight : 0, e.bottom - s.bottom]; });
  if (card[0] > 1) out.push(`${label}: the card hides ${card[0]} px`);
  if (card[1] > 1) out.push(`${label}: the presets leave the stage by ${card[1]} px`);
  return out;
};

async function headFaults(page, phone) {
  const row = await page.evaluate(() => [...document.querySelectorAll(".vw-head > h1, .vw-head > form, .vw-head > nav")].map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.y + r.height / 2); }));
  return (phone ? Math.abs(row[0] - row[2]) < 6 && row[1] > row[0] + 30 : Math.max(...row) - Math.min(...row) < 6) ? [] : [`the title, the name and the switch stand at ${row}`];
}

const towers = (page) => page.evaluate(() => new Promise((done) => {
  const s = window.FlowsUI.view.stage, L = s.layout, plot = document.getElementById("vwPlot"), real = performance.now.bind(performance);
  let late = 0, most = 0, n = 0;
  performance.now = () => real() + 40 * late++;
  const tick = () => {
    most = Math.max(most, (L.top - Math.min(...s.yours)) / (L.base - L.top));
    if (n < 24) for (let k = 0; k < 4; k++) plot.dispatchEvent(new WheelEvent("wheel", { deltaY: n % 6 < 3 ? -60 : 60, bubbles: true, cancelable: true }));
    if (++n < 28) requestAnimationFrame(tick); else { performance.now = real; done(most > 0.08 ? [`the curve stands ${Math.round(most * 100)}% above its place while the search is slow`] : []); }
  };
  requestAnimationFrame(tick);
}));

async function drag(page, h, dx, { steps = 8, from = null } = {}) {
  const [x, y] = from || await page.evaluate((k) => { const r = document.querySelector(`.vw-h[data-h="${k}"] i`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, h);
  const was = await state(page);
  await page.mouse.move(x, y); await page.mouse.down();
  for (let k = 1; k <= steps; k++) await page.mouse.move(x + dx * k / steps, y);
  await page.waitForFunction(() => !window.FlowsUI.view.state().busy, null, { timeout: 15000 });
  const want = await page.evaluate(([px0, d]) => { const s = window.FlowsUI.view.stage, r = document.getElementById("vwPlot").getBoundingClientRect(); return [s.priceAt(px0 - r.x), s.priceAt(px0 - r.x + d)]; }, [x, dx]);
  await after(page, () => page.mouse.up());
  return { was, now: await state(page), want };
}
async function stirs(page) {
  await page.evaluate(() => { window.__stirs = []; new MutationObserver((l) => window.__stirs.push(...l.map((m) => m.attributeName + " of " + (m.target.id || m.target.className)))).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden", "inert", "class", "open", "data-on", "aria-hidden", "aria-selected"] }); });
  await drag(page, 1, 50, { steps: 10 });
  const seen = await page.evaluate(() => window.__stirs);
  return [...new Set(seen)].filter((m) => seen.filter((x) => x === m).length > 2).map((m) => "a drag keeps writing " + m);
}
async function dragFaults(page, first = false) {
  const out = [], miss = (m) => { if (first) throw new Error(m); out.push(m); };
  const mid = await drag(page, 1, 90);
  if (!near(mid.now.prices[1], mid.was.prices[1] * mid.want[1] / mid.want[0], 0.03)) miss(`the middle handle went to ${mid.now.prices[1]}, the pointer to ${mid.want[1]}`);
  if (!near(mid.now.view.sL, mid.was.view.sL, 1e-9) || !near(mid.now.view.sR, mid.was.view.sR, 1e-9)) miss("moving the curve changed its width");
  if (mid.now.preset !== null || (await texts(page)).pressed.length) miss("a preset stays pressed after a drag");
  const low = await drag(page, 0, -40);
  if (!near(low.now.prices[0], low.want[1], 0.05)) miss(`the 10% handle went to ${low.now.prices[0]}, the pointer to ${low.want[1]}`);
  if (!near(low.now.prices[1], low.was.prices[1], 0.02) || !near(low.now.prices[2], low.was.prices[2], 0.02)) miss(`the 10% handle moved the others: ${low.was.prices} to ${low.now.prices}`);
  const high = await drag(page, 2, 40);
  if (!near(high.now.prices[2], high.want[1], 0.05)) miss(`the 90% handle went to ${high.now.prices[2]}, the pointer to ${high.want[1]}`);
  if (!near(high.now.prices[0], high.was.prices[0], 0.02) || !near(high.now.prices[1], high.was.prices[1], 0.02)) miss(`the 90% handle moved the others: ${high.was.prices} to ${high.now.prices}`);
  const box = await page.evaluate(() => { const r = document.getElementById("vwPlot").getBoundingClientRect(), s = window.FlowsUI.view.stage; return [r.x + s.layout.W * 0.86, r.y + s.layout.top + 20]; });
  const whole = await drag(page, 1, -70, { from: box });
  if (!near(Math.log(whole.now.prices[1] / whole.was.prices[1]), Math.log(whole.want[1] / whole.want[0]), 2e-3) || !near(whole.now.view.sR, whole.was.view.sR, 1e-9)) miss("a drag away from the handles does not move the whole curve");
  const q = new URLSearchParams((await texts(page)).url), p = (q.get("p") || "").split(",").map(Number);
  if (q.get("t") !== NAME || q.get("e") !== DAYS.month || p.length !== 3 || p.some((v, i) => !near(v, whole.now.prices[i], 0.0051))) miss(`the address holds ${q} after the drags`);
  return out;
}

async function keyFaults(page, first = false) {
  const out = [], miss = (m) => { if (first) throw new Error(m); out.push(m); }, sd = truth(DAYS.month).law.sd, step = Math.exp(0.02 * sd);
  await page.focus('.vw-h[data-h="1"]');
  let was = await state(page);
  const press = async (key) => { await after(page, () => page.keyboard.press(key)); const now = await state(page), pair = [was, now]; was = now; return pair; };
  let [a, b] = await press("ArrowRight");
  if (!near(b.prices[1] / a.prices[1], step, 1e-6)) miss(`one arrow moves the middle by ${b.prices[1] / a.prices[1]}, not ${step}`);
  const d = await texts(page);
  d.grips.forEach((g, i) => { if (g.now !== Math.round(b.prices[i] * 100) / 100 || g.said !== px(b.prices[i]) + ", the market's is " + px(b.market[i])) miss(`handle ${i} says ${g.now}, "${g.said}"`); });
  [a, b] = await press("Shift+ArrowLeft");
  if (!near(b.prices[1] / a.prices[1], step ** -5, 1e-6)) miss("Shift and an arrow is not five steps back");
  [a, b] = await press("PageUp");
  if (!near(b.prices[1] / a.prices[1], step ** 10, 1e-6)) miss("Page Up is not ten steps");
  [a, b] = await press("+");
  if (!near(b.view.sL / a.view.sL, 1.04, 1e-6) || !near(b.view.sR / a.view.sR, 1.04, 1e-6)) miss("plus does not widen both ends by 4%");
  [a, b] = await press("-");
  if (!near(b.view.sL * 1.04, a.view.sL, 1e-6)) miss("minus does not undo plus");
  await page.focus('.vw-h[data-h="0"]');
  [a, b] = await press("ArrowLeft");
  if (!near(b.prices[0] / a.prices[0], 1 / step, 2e-4) || !near(b.prices[2], a.prices[2], 0.01)) miss("an arrow on the 10% handle does not move it alone");
  [a, b] = await press("Home");
  if (!near(b.prices[0], b.market[0], 0.01)) miss("Home does not return a handle to the market's own price");
  const spoken = await page.evaluate(() => [...document.querySelectorAll('[role="status"], [aria-live]')].map((e) => e.textContent).join("|"));
  if (!spoken.includes(b.cards[0].name)) miss("the nearest structure is not announced after a key");
  return out;
}

const W = await world();
const served = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const swap = (file, pairs) => { let s = served(file); for (const [a, b] of pairs) { const n = s.split(a).length - 1; assert.equal(n, 1, `PLANT: ${JSON.stringify(a.slice(0, 70))} is in ${file} ${n} times`); s = s.replace(a, () => b); } return { ["/" + file]: s }; };

if (runs("open")) {
  const m = await W.open({ search: "" });
  clean(m.errors, "OPENING: no page error");
  const reads = m.asked.filter((a) => !/^(names|meta|now|lk)\b/.test(a));
  eq([reads.slice(0, 3).sort(), ...reads.slice(3)], [["board?side=long", "board?side=short", "ideas"], "card?t=" + NAME, "quotes?t=" + NAME + "&exp=" + DAYS.month], "with no name it opens on the strongest idea of the night, reading its card once and one expiry's quotes");
  const want = truth(DAYS.month), d = await texts(m.page);
  eq(d.chips.map((c) => c[0]), Object.values(DAYS).filter((x) => !GONE.includes(x)), "CHIPS: an expiry of today and a kinked curve are not offered");
  eq(d.chips.filter((c) => c[1] === "true").map((c) => c[0]), [DAYS.month], "and it opens on the monthly expiry nearest thirty days");
  eq(d.chips.map((c) => c[2]), ["Dec 3110d", "Jan 1525d", "Feb 1960d"], "each chip with its day and the days to it");
  eq([d.pressed, d.off], [["site"], ["report"]], "the site's own law is drawn first, and no report falls before this expiry");
  clean(await readsAs(m.page, want, "site law"), "NUMBERS: ranges, handles, structure, legs, money, chances, runners-up and lab link are the leaf's and add up from the legs");
  clean(await drawnAs(m.page, want, "site law"), "PICTURE: both curves stand at their densities, ice where you think more likely, amber where less");
  clean(await labelsClear(m.page, "site law"), "LABELS: none lies on another and none leaves the stage");
  eq([d.at, d.px], ["at stored quotes, 23:38 TRT", "100.40at 23:38 TRT, Dec 18"], "the quotes' and the price's own time are said in TRT");
  ok(d.canvas.includes(px(want.market[0])) && d.canvas.includes(want.cards[0].name), "the canvas has a sentence for a screen reader");
  eq([d.url, (await state(m.page)).user], [`?t=${NAME}&e=${DAYS.month}`, false], "ADDRESS: name and expiry, and no prices until the reader acts");
  ok((await m.page.context().cookies()).some((c) => c.name === "fx_name" && c.value === NAME && c.path === "/flows"), "the name is kept in a first-party cookie for the next visit");
  for (const id of ["market", "higher", "lower", "quiet", "wild"]) {
    await after(m.page, () => m.page.click(`#vwPresets [data-p="${id}"]`));
    const t = truth(DAYS.month, id);
    clean(await readsAs(m.page, t, id), `PRESET ${id}: the leaf's view and its structure`);
    clean(await labelsClear(m.page, id), `PRESET ${id}: labels clear`);
    eq((await texts(m.page)).pressed, [id], `PRESET ${id}: is the one pressed`);
    if (id === "market") {
      const e = await texts(m.page);
      eq([e.why, e.guide.length, Object.keys(e.figs)[0], e.strip[0]], ["Your view is the market's.", 3, "Market-implied by", "Your view is the market's."], "with the market's own view it says how to draw and what the market implies");
      const law = t.law, up = 1 - cdfAt(law, 110.44), above = 1 - cdfAt(law, 105);
      eq([e.figs["Up 10% or more"][0], e.figs["Above the call wall, 105"][0], e.figs["One standard deviation"][0]], [pct(up), pct(above), "\u00b1" + (law.sd * 100).toFixed(1) + "%"], "from its own law");
    } else clean(await drawnAs(m.page, t, id), `PRESET ${id}: drawn at its densities`);
  }
  await after(m.page, () => m.page.click(`#vwExps [data-e="${DAYS.late}"]`));
  clean(await readsAs(m.page, truth(DAYS.late, "wild"), "late, wild"), "EXPIRY: another expiry keeps the preset and asks its own quotes");
  ok(m.asked.includes(`quotes?t=${NAME}&exp=${DAYS.late}`) && m.asked.filter((a) => a.startsWith("card")).length === 1, "with one more read and no second card");
  await after(m.page, () => m.page.click('#vwPresets [data-p="report"]'));
  clean(await readsAs(m.page, truth(DAYS.late, "report"), "report"), "PRESET report: the report's implied variance, half as much again");
  await after(m.page, () => m.page.click("#vwOthers button"));
  const listed = truth(DAYS.late, "report").cards, o = await texts(m.page);
  eq([o.title, o.fit, o.others.map((c) => [c[0], c[2]])], [listed[1].name, pct(listed[1].fit), listed.filter((c, i) => i !== 1).map((c) => [c.name, pct(c.fit)])], "RUNNER-UP: a tap puts it in the card and the winner among the others");
  await m.ctx.close();
}

if (runs("hand")) {
  const m = await W.open();
  clean(await dragFaults(m.page), "POINTER: the middle moves the curve, an end moves alone, the curve can be taken anywhere, and the address follows");
  clean(await stirs(m.page), "and it writes nothing the page's ground listens for, so nothing else is measured on every frame");
  const s = await state(m.page);
  await after(m.page, () => m.page.click(`#vwExps [data-e="${DAYS.late}"]`));
  const law = truth(DAYS.late).law, was = truth(DAYS.month).law, now = await state(m.page);
  ok(near((now.view.c - law.m) / law.sd, (s.view.c - was.m) / was.sd, 1e-6) && near(now.view.sL, s.view.sL, 1e-6) && near(now.view.sR, s.view.sR, 1e-6), "EXPIRY: a drawn view is carried over in standard deviations");
  const shared = await texts(m.page), n = await W.open({ search: shared.url });
  const there = await texts(n.page);
  eq([there.grips.map((g) => g.text), there.title, there.fit, there.legs], [shared.grips.map((g) => g.text), shared.title, shared.fit, shared.legs], "SHARED ADDRESS: opens on the same three prices and the same structure");
  await n.ctx.close();
  await after(m.page, () => m.page.goBack());
  eq((await state(m.page)).expiry, DAYS.month, "BACK returns to the expiry before");
  clean(m.errors, "no page error through all of it");
  await m.ctx.close();
}

if (runs("look")) {
  const m = await W.open({ motion: "no-preference" });
  await after(m.page, () => m.page.click('#vwPresets [data-p="higher"]'));
  const flat = (await state(m.page)).view;
  await after(m.page, async () => { const b = await m.page.locator("#vwPlot").boundingBox(); await m.page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.4); await m.page.mouse.wheel(0, 60); });
  const w = (await state(m.page)).view;
  ok(near(w.sL / flat.sL, 1.1411, 1e-3) && near(w.sR / flat.sR, 1.1411, 1e-3) && near(w.c, flat.c, 1e-12), `WHEEL: 60 px widens both ends alike by 14% and leaves the middle (${w.sL / flat.sL}, ${w.sR / flat.sR})`);
  await m.page.mouse.move(5, 5);
  const idle = await m.page.evaluate(async () => { let n = 0; const on = CanvasRenderingContext2D.prototype, was = on.clearRect; on.clearRect = function (...a) { n++; return was.apply(this, a); }; await new Promise((r) => setTimeout(r, 700)); on.clearRect = was; return [n, window.FlowsUI.view.state().busy]; });
  eq(idle, [0, false], "AT REST: nothing is drawn");
  const box = await m.page.locator("#vwPlot").boundingBox();
  await m.page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.8);
  const h = await m.page.evaluate(() => [document.getElementById("vwRead").textContent, window.FlowsUI.view.state().hover]), v = await state(m.page), lawM = truth(DAYS.month).law, x = Math.log(h[1] / lawM.F);
  eq(h[0], px(h[1]) + "Below it: market-implied " + odds(lawM.cdf(x)) + ", yours " + odds(viewCdf(lawM, v.view, x)) + whole(Math.round(pay(v.cards[0].legs, v.cards[0].cost, h[1]))), "HOVER: the price, both chances below it and the structure's result, in the title's place");
  clean(m.errors, "nor here");
  await m.ctx.close();
  const slow = await W.open();
  clean(await towers(slow.page), "SLOW SEARCH: the curve keeps its place in the frames that skip the search");
  await slow.ctx.close();
}

if (runs("keys")) {
  const k = await W.open();
  clean(await keyFaults(k.page), "KEYBOARD: arrows, Shift, Page keys, plus, minus and Home work each handle, and it is spoken");
  clean((await k.page.evaluate(focusAudit, 40)).bad, "every control shows its focus");
  await k.page.click("#vwTable");
  const rows = await k.page.evaluate(() => [...document.querySelectorAll("#vwRows tbody tr")].map((r) => [...r.children].map((c) => c.textContent))), c = await state(k.page), lawK = truth(DAYS.month).law;
  ok(rows.length >= 8 && rows.every(([p, a, b, r, z]) => { const S = Number(p), y = Math.log(S / lawK.F); return a === odds(lawK.cdf(y)) && b === odds(viewCdf(lawK, c.view, y)) && r === px(ratioAt(lawK, c.view, y)) + "\u00d7" && z === whole(Math.round(pay(c.cards[0].legs, c.cards[0].cost, S))); }), "TABLE: the canvas has a twin in figures, each worked again here");
  await k.page.keyboard.press("Escape");
  await k.page.click("#vwShare");
  await k.page.waitForFunction(() => document.getElementById("vwShare").textContent === "Copied");
  const copied = await k.page.evaluate(() => navigator.clipboard.readText());
  ok(copied === "https://example.test/flows/strategy/" + (await texts(k.page)).url && /[?&]p=/.test(copied), "COPY LINK: puts the address with the three prices on the clipboard");
  await k.ctx.close();
}

if (runs("sad")) {
  const none = { quotes: (u) => ({ status: "absent", ticker: NAME, expiry: u.searchParams.get("exp"), rows: [], expiries: [] }) };
  const m = await W.open({ api: none }), want = truth(DAYS.month, "site", { sketch: true });
  clean(await readsAs(m.page, want, "no quotes"), "NO QUOTES: the structure is found on the curve itself");
  eq((await texts(m.page)).at, "on the curve, before costs", "and the card says so where the quotes' time would stand");
  ok((await m.page.getAttribute("#vwAt", "title")) === `No quotes are stored for ${NAME}.`, "with the reason");
  eq((await texts(m.page)).strip[1], "Costs " + usd(want.cards[0].cost) + " on the curve", "and so does the line under the structure's name on a phone");
  await m.ctx.close();
  const old = await W.open({ api: { quotes: (u) => ({ ...quotes(u.searchParams.get("exp")), sessionDate: "2026-12-17" }) } });
  eq([(await texts(old.page)).at, await old.page.getAttribute("#vwAt", "title")], ["on the curve, before costs", "The stored quotes are of another session."], "QUOTES OF ANOTHER SESSION are not used");
  await old.ctx.close();
  const kinked = await W.open({ api: { card: () => card({ kinked: true }) } }), k = await texts(kinked.page);
  eq([k.state, k.offText.startsWith("No sound curve for " + NAME), k.grips.every((g) => g.hidden)], ["off", true, true], "UNSOUND CURVES: a name with none says so and draws nothing");
  await kinked.ctx.close();
  const far = await W.open({ search: "?t=ZZZ", api: {} }), f = await texts(far.page);
  eq([f.state, /No curve for ZZZ/.test(f.offText), await far.page.locator('#vwOff a[href*="view=lab"]').count(), await far.page.locator("#vwCard").isVisible()], ["off", true, 1, false], "A NAME WITHOUT A CARD says so, offers the lab and hides the empty card");
  await far.page.fill("#vwName", NAME.toLowerCase());
  await far.page.keyboard.press("Enter");
  await settled(far.page);
  await far.page.waitForFunction((t) => window.FlowsUI.view.state().t === t && window.FlowsUI.view.state().ready, NAME);
  eq((await texts(far.page)).url, `?t=${NAME}&e=${DAYS.month}`, "SEARCH: a typed name opens, in capitals, and the address follows");
  await far.ctx.close();
  let fails = 1;
  const down = await W.open({ api: { card: () => (fails-- > 0 ? { status: 503, body: {} } : undefined) } }), g = await texts(down.page);
  eq([g.state, /could not be read/.test(g.offText)], ["off", true], "A FAILED READ says so");
  await down.page.click("#vwOff button");
  await down.page.waitForFunction(() => window.FlowsUI.view.state().ready);
  eq([(await texts(down.page)).state, await down.page.locator("#vwOff").count()], ["ok", 0], "and Retry reads it again");
  await down.ctx.close();
  const poor = await W.open({ api: { quotes: (u) => quotes(u.searchParams.get("exp"), { wide: 60 }) } }), p = await texts(poor.page);
  eq([p.title, p.why, p.lab], [DASH, "After costs, nothing listed gains on this view.", null], "WIDE QUOTES: when nothing pays for its costs no structure is named");
  await poor.ctx.close();
  const bare = await W.open({ api: { card: () => card({ law: false }) } }), b = await texts(bare.page);
  eq([b.pressed, b.off.sort()], [["higher"], ["report", "site"]], "NO STORED LAW: opens on Higher and the site's law cannot be pressed");
  await bare.ctx.close();
}

if (runs("fit")) {
  for (const [w, h] of sized([[2560, 1440], [1920, 1080], [1440, 900], [1024, 768]])) {
    const m = await W.open({ width: w, height: h });
    clean(await fits(m.page, `${w}x${h}`), `${w}x${h}: one screen, nothing clipped, no small target, the card shows all of itself`);
    for (const id of ["quiet", "wild", "lower", "market"]) { await after(m.page, () => m.page.click(`#vwPresets [data-p="${id}"]`)); clean([...await fits(m.page, `${w}x${h} ${id}`), ...await labelsClear(m.page, `${w}x${h} ${id}`)], `${w}x${h}: and with the ${id} view`); }
    if (w === 2560) ok(await m.page.locator("#vwIn table").isVisible() && await m.page.locator("#vwIn tbody tr").count() >= 6, "2560x1440: the table stands in the card");
    await m.ctx.close();
  }
  for (const [w, h] of sized([[390, 844], [360, 640], [320, 568]])) {
    const m = await W.open({ width: w, height: h, touch: true, dpr: 2 });
    clean(await fits(m.page, `${w}x${h}`, { scrolls: true }), `PHONE ${w}x${h}: no sideways scroll, nothing clipped`);
    clean(await labelsClear(m.page, `${w}x${h}`), `PHONE ${w}x${h}: labels clear`);
    const seen = await m.page.evaluate(() => { const bar = document.getElementById("fxTabs"), low = bar && bar.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight, in1 = (id) => document.getElementById(id).getBoundingClientRect().bottom <= low + 0.5; return { strip: in1("vwStrip"), presets: in1("vwPresets"), exps: in1("vwExps"), tall: [...document.querySelectorAll("#vwPresets button, #vwExps button, .vw-views a, #vwFind, .vw-acts > *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).length }; });
    if (h >= 844) eq(seen, { strip: true, presets: true, exps: true, tall: 0 }, `PHONE ${w}x${h}: the curve, the structure's name, cost and fit, presets and expiries are all above the tab bar, each target 44 px tall`);
    const d = await texts(m.page), t = truth(DAYS.month);
    eq(d.strip, [t.cards[0].name, "Costs " + usd(t.cards[0].cost), pct(t.cards[0].fit)], `PHONE ${w}x${h}: the strip names the structure, its cost and its fit`);
    if (w === 390) {
      const cdp = await m.ctx.newCDPSession(m.page), at = await m.page.evaluate(() => { const r = document.querySelector('.vw-h[data-h="1"] i').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), was = await state(m.page);
      const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      await after(m.page, async () => { await touch("touchStart", [at]); for (let k = 1; k <= 8; k++) await touch("touchMove", [[at[0] + 6 * k, at[1]]]); await touch("touchEnd", []); });
      const now = await state(m.page);
      ok(now.prices[1] > was.prices[1] * 1.02 && now.user, "PHONE: a thumb on the middle handle moves the curve");
      await after(m.page, async () => { await touch("touchStart", [[120, 420], [260, 420]]); for (let k = 1; k <= 6; k++) await touch("touchMove", [[120 - 8 * k, 420], [260 + 8 * k, 420]]); await touch("touchEnd", []); });
      ok((await state(m.page)).view.sL > now.view.sL * 1.2, "PHONE: a pinch widens it");
    }
    for (const id of ["quiet", "wild", "lower"]) { await after(m.page, () => m.page.click(`#vwPresets [data-p="${id}"]`)); clean([...await fits(m.page, `${w}x${h} ${id}`, { scrolls: true }), ...await labelsClear(m.page, `${w}x${h} ${id}`)], `PHONE ${w}x${h}: and with the ${id} view`); }
    await m.ctx.close();
  }
  for (const [w, h, touch] of sized([[1440, 900, false], [1024, 768, false], [390, 844, true]])) {
    const m = await W.open({ width: w, height: h, touch, page: { design: false } });
    clean([...await fits(m.page, `${w}x${h}, the design switched off`, { scrolls: touch }), ...await labelsClear(m.page, `${w}x${h}`)], `${w}x${h}: and it stands as well where the new design is switched off`);
    clean(await headFaults(m.page, touch), `${w}x${h}: its title, name and switch stand on ${touch ? "two rows" : "one row"} there too`);
    await m.ctx.close();
  }
  const still = await W.open();
  const jump = await still.page.evaluate(() => new Promise((done) => { document.querySelector('[data-p="higher"]').click(); requestAnimationFrame(() => requestAnimationFrame(() => done(window.FlowsUI.view.state().view.c))); }));
  ok(near(jump, presetView(truth(DAYS.month).law, "higher").c, 1e-9), "REDUCED MOTION: a preset is there on the next frame");
  await still.page.evaluate(AXE);
  const axe = await still.page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"], runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } })).violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")));
  clean(axe, "AXE finds nothing on the page");
  await still.ctx.close();
  const plain = await W.open({ forced: "active" });
  const ink = await plain.page.evaluate(() => { const s = window.FlowsUI.view.stage, L = s.layout, probe = document.createElement("i"); document.body.append(probe); const sys = (c) => { probe.style.color = c; return getComputedStyle(probe).color.match(/\d+/g).slice(0, 3).map(Number); }; const x = L.W * 0.4, y = s.at(s.yours, x); const near = [-1, 0, 1].map((d) => s.pixel(x, y + d)).sort((a, b) => b[3] - a[3])[0]; return { line: near, want: sys("Highlight"), gap: s.pixel(x, y + 12)[3] }; });
  ok(ink.line[3] > 200 && ink.want.every((v, i) => Math.abs(v - ink.line[i]) < 12) && ink.gap === 0, `FORCED COLOURS: your curve is a plain line in the system's highlight and nothing glows (${JSON.stringify(ink)})`);
  await plain.ctx.close();
}

if (runs("lab")) {
  const now = Date.parse("2026-08-24T15:25:00Z"), feed = strategyWorld(now), day = "2026-09-18", legs = [["P", 90, -1], ["P", 100, 1], ["C", 110, 1]];
  const from = await W.open(), href = await from.page.evaluate(([t, e, l]) => window.FlowsUI.viewKit.labHref(t, e, l), [STRATEGY_TICKER, day, legs.map(([type, K, qty]) => ({ sym: optionSymbol(STRATEGY_TICKER, day, type, K), qty }))]);
  await from.ctx.close();
  const m = await W.open({ html: designShell(FLOWS_PAGES.strategyPage({ username: "test" }), true), search: href.slice("/flows/strategy/".length), now, settle: false, api: { strategy: (u) => feed("strategy", u) || undefined } });
  await m.page.waitForFunction(() => document.querySelector("#sgPayoffM [data-slot='Max loss'] .ui-metric-v") && document.querySelector("#sgLegsM") && !/^Reading/.test(document.getElementById("sgStatus").textContent), null, { timeout: 30000 });
  const got = await m.page.evaluate(() => ({ kept: new URLSearchParams(location.search).get("legs"), legs: document.getElementById("sgLegsM").innerText.replace(/\s+/g, " "), draw: document.getElementById("vwToDraw").getAttribute("href") }));
  eq([got.kept, got.draw], [new URLSearchParams(href.split("?")[1]).get("legs"), "/flows/strategy/?t=" + STRATEGY_TICKER], "LAB: the link opens the lab on the same legs, and the lab's switch leads back to Draw with the name");
  const book = feed("strategy", new URL(`https://x.test/?t=${STRATEGY_TICKER}&expiry=${day}`)), quote = ([type, K, qty]) => { const r = (type === "C" ? book.calls : book.puts).find((x) => x.k === K); return qty * (qty > 0 ? r.ask : r.bid); };
  ok(["Sell 90 put", "Buy 100 put", "Buy 110 call"].every((t) => got.legs.includes(t)) && got.legs.includes("Natural " + exact(legs.reduce((v, l) => v + quote(l), 0) * 100)), `LAB: three legs on their own sides, and its natural price is what Draw prints, each leg at the quote it crosses (${got.legs.slice(0, 90)})`);
  clean(m.errors, "LAB: no page error");
  await m.ctx.close();
}

if (runs("plants-a") || runs("plants-b")) {
  const VIEWJS = "assets/js/flows-view.js", KIT = "assets/js/flows-view-kit.js", STAGE = "assets/js/flows-view-stage.js", CARD = "assets/js/flows-view-card.js", CSS = "assets/css/flows-view.css";
  const opened = async (page) => [...await readsAs(page, truth(DAYS.month), "plant"), ...await labelsClear(page, "plant")], picture = (page) => drawnAs(page, truth(DAYS.month), "plant");
  const chips = async (page) => { const c = (await texts(page)).chips.map((x) => x[0]); return c.filter((x) => GONE.includes(x)).map((x) => x + " is offered"); };
  const preset = (id, day = DAYS.month) => async (page) => { await after(page, () => page.click(`#vwPresets [data-p="${id}"]`)); return [...await readsAs(page, truth(day, id), id), ...await labelsClear(page, id)]; };
  const share = async (page) => { await after(page, () => page.click('#vwPresets [data-p="lower"]')); const q = new URLSearchParams((await texts(page)).url); return q.get("p") && q.get("e") ? [] : ["the address loses the view"]; };
  const sketch = async (page) => ((await texts(page)).at === "on the curve, before costs" ? [] : ["the card does not say it has no quotes"]);
  const squeezed = async (page) => { await after(page, () => page.click('#vwPresets [data-p="quiet"]')); return [...await fits(page, "plant", { scrolls: true }), ...await labelsClear(page, "plant")]; };
  const PLANTS = [
    ["a slow frame lets the curve leave the stage", VIEWJS, [["st.dirty = false; } else peaks(); busy = true; }", "st.dirty = false; } busy = true; }"]], towers],
    ["an expiry of today is offered", VIEWJS, [["if (!(days >= 1) ||", "if (!(days >= 0) ||"]], chips],
    ["a kinked curve is offered", VIEWJS, [["!V.smileGate(row.smile).sound || ", ""]], chips],
    ["the runner-up is printed as the winner", VIEWJS, [["const card = () => (st.out && st.out.cards[st.pick]) || null;", "const card = () => (st.out && (st.out.cards[1] || st.out.cards[0])) || null;"], ["pick: st.pick, span: st.goal", "pick: Math.min(1, st.out.cards.length - 1), span: st.goal"]], opened],
    ["a bought leg shows its bid", CARD, [["h(\"span\", null, F.px(l.qty > 0 ? l.ask : l.bid))", "h(\"span\", null, F.px(l.qty > 0 ? l.bid : l.ask))"]], opened],
    ["the two chances are swapped", CARD, [["K.odds(card.chance.view), null, \"market-implied \" + K.odds(card.chance.market)", "K.odds(card.chance.market), null, \"market-implied \" + K.odds(card.chance.view)"]], opened],
    ["the stake is not capped", CARD, [["F.pct(Math.min(card.share, cap), 0), null", "F.pct(card.share, 0), null"]], preset("higher")],
    ["the lab link drops the sold side", KIT, [["l.sym + \"@\" + l.qty", "l.sym + \"@\" + Math.abs(l.qty)"]], opened],
    ["the two curves are swapped", VIEWJS, [["stage.market[i] = L.base - a;", "stage.market[i] = L.base - b;"], ["stage.yours[i] = L.base - b;", "stage.yours[i] = L.base - a;"]], picture],
    ["densities are drawn per log price", VIEWJS, [["let a = Math.max(0, law.pdf(x)) / S[i] * tall * m", "let a = Math.max(0, law.pdf(x)) / law.F * tall * m"]], picture],
    ["ice and amber are swapped", STAGE, [["ice: [\"--ice\", \"--num-ice-b\"], amber: [\"--warn\"]", "ice: [\"--warn\"], amber: [\"--num-ice-b\"]"]], picture],
    ["your line does not glow over the glass", STAGE, [["line(g, yours, ink(P.light, 1), 1.7);", ""], ["line(g, yours, ink(P.ice, 0.85), 3);", ""], ["glow(halo.yours, 0.5);", ""]], picture],
    ["axis labels are not spread", STAGE, [["for (const m of spread(on, L.phone ? 8 : 12, L.pad, L.W - L.pad)) {", "for (const m of on.map((o) => ({ ...o, at: o.x }))) {"]], opened],
    ["an end drags the whole curve", VIEWJS, [["whole: i < 0 || i === 1 };", "whole: true };"]], dragFaults],
    ["the 10% handle moves the 90% price", VIEWJS, [["const i = grip ? Number(grip.dataset.h)", "const i = grip ? 2 - Number(grip.dataset.h)"]], dragFaults],
    ["every frame hides what is hidden", VIEWJS, [["if (wide.hidden === roomy.matches) wide.hidden = !roomy.matches;", "wide.hidden = !roomy.matches;"]], stirs],
    ["a drag is not written to the address", VIEWJS, [["p: st.user ? V.pricesOf", "p: st.user && st.preset ? V.pricesOf"]], dragFaults],
    ["a preset is not written to the address", VIEWJS, [["if (to) { mine(); go(to, id, 0); }", "if (to) go(to, id, 0);"]], share],
    ["Page Up moves one step", VIEWJS, [["PageUp: 10, PageDown: -10", "PageUp: 1, PageDown: -1"]], keyFaults],
    ["Home goes to the last price", VIEWJS, [["moveHandle(i, st.market[i]);", "moveHandle(i, st.card.engine.spot);"]], keyFaults],
    ["a handle does not say the market's price", VIEWJS, [["own + \", the market's is \" + F.px(st.market[i])", "own"]], keyFaults],
    ["nothing says the quotes are missing", VIEWJS, [["put(el, \"on the curve, before costs\");", "put(el, \"at stored quotes\");"]], sketch, { api: { quotes: () => ({ status: "absent", rows: [], expiries: [] }) } }],
    ["the sentence calls wider narrower", VIEWJS, [["(d.width > 0 ? \" wider\" : \" narrower\")", "(d.width < 0 ? \" wider\" : \" narrower\")"]], opened],
    ["the page scrolls on a desk", CSS, [["height: 100dvh; min-height: 620px;", "height: 108dvh; min-height: 620px;"]], (page) => fits(page, "plant")],
    ["the header leans on the new design's sheet", CSS, [[".flows-body .flows-head.vw-head { display: flex; align-items: center; gap: 14px; padding: 0 0 10px; }", ""]], (page) => headFaults(page, false), { page: { design: false } }],
    ["the card is cut at 1024 by 768", CSS, [["@media (min-width: 900px) and (max-height: 859px) {", "@media (min-width: 9000px) {"]], (page) => fits(page, "plant"), { width: 1024, height: 768 }],
    ["the legs lie on the figures", CSS, [[".vw-flow > * { flex: none; }", ""]], squeezed, { width: 1024, height: 768 }],
    ["the best gain is written on the axis", VIEWJS, [["under(hi, 13), (hump - hi) / (over - floor) * room > 22 ? 0 : over", "0"]], squeezed, { width: 390, height: 844, touch: true }],
    ["a figure stands on the ideal line", STAGE, [["if (free(mid, y, half, [idealY])) return [mid, y];", "return [mid, y];"]], preset("quiet")],
    ["the phone row runs off the side", CSS, [[".vw-presets { justify-content: flex-start; padding: 0 8px; overflow-x: auto; scrollbar-width: none; }", ".vw-stage { overflow: visible; } .vw-presets { justify-content: flex-start; padding: 0 8px; }"]], (page) => fits(page, "plant", { scrolls: true }), { width: 390, height: 844, touch: true }],
  ];
  const half = Math.ceil(PLANTS.length / 2), mine = [...(runs("plants-a") ? PLANTS.slice(0, half) : []), ...(runs("plants-b") ? PLANTS.slice(half) : [])];
  for (const [name, file, pairs, judge, o = {}] of mine.filter(([n]) => picked("--plant").test(n))) {
    const m = await W.open({ ...o, files: swap(file, pairs), settle: false });
    let faults;
    try { await settled(m.page); faults = await judge(m.page, true); } catch (e) { faults = [String(e.message).split("\n")[0]]; }
    ok(faults.length > 0, `PLANTED WRONG BUILD "${name}" must fail its check`);
    await m.ctx.close();
  }
  if (runs("plants-a")) {
    const m = await W.open();
    clean([...await opened(m.page), ...await picture(m.page), ...await chips(m.page), ...await share(m.page)], "and the page as it is passes the checks they are judged by; the drag, key and size checks are proved on it by the other parts");
    await m.ctx.close();
  }
}

await W.browser.close();
console.log(`flows-view-render ${RUNS.join(", ")}: ${checks} checks passed`);
