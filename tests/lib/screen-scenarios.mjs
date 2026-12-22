import { faultsOf, GUTTER, MODULES, wideRead } from "./wide-audit.mjs";
import { openScreen, worldOf, freshHeaders } from "./screen-page.mjs";
import { truthOf, answer, changed, compareBy, joinedBy, medianOf, placeIn } from "./screen-oracle.mjs";
import { parseQuery, printFilter, printQuery } from "../../shared/flows-screen-query.js";
import { KIN, MEASURES, MEASURE_AT, SCREEN_GROUPS, measureOf } from "../../shared/flows-screen-measures.js";
import { NAMED_SCREENS } from "../../shared/flows-screen-named.js";
import { placeOf } from "../../shared/flows-screen-bins.js";
import * as ENGINE from "../../shared/flows-screen.js";

export const WORLD = worldOf();
const U = joinedBy(WORLD.u, WORLD.x);
export const TRUTH = { u: U, rel: WORLD.rel, cells: truthOf(U) };
const BEFORE = { u: WORLD.prev, rel: null, cells: truthOf(WORLD.prev) };
const S = ENGINE.openScreen(U);
const LINKS = ENGINE.linkScreen(S, WORLD.rel);
const TICKERS = new Set(U.t);
const OPEN = SCREEN_GROUPS.flatMap(([g]) => MEASURES.filter((m) => m.g === g && TRUTH.cells[m.k] && TRUTH.cells[m.k].some((v) => v !== null)));
const MINUS = "\u2212", DASH = "\u2014";
const DESK = [1440, 900], WIDE = [2560, 1440], PHONE = [390, 844];
const N = U.n;

export const filtersOf = (text) => parseQuery(text, { tickers: TICKERS }).filters;
const CAP = [{ k: "mcap", d: -1 }];
export const namesOf = (text, sort = CAP, truth = TRUTH) => answer(truth, filtersOf(text)).pass.slice().sort((i, j) => compareBy(truth, sort, i, j)).map((i) => truth.u.t[i]);

const upHalf = (num, den) => (2n * num + den) / (2n * den);
function big(v) {
  const at = [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]].find(([u]) => v >= u * 0.9995) || [1, ""], q = v / at[0], dp = at[0] === 1 ? 0 : q >= 99.95 ? 0 : q >= 9.995 || at[1] === "K" ? 1 : 2;
  const scale = 10n ** BigInt(dp), n = upHalf(BigInt(Math.round(v)) * scale, BigInt(at[0])), s = String(n).padStart(dp + 1, "0");
  return (dp ? s.slice(0, -dp) + "." + s.slice(-dp) : s) + at[1];
}
const TAIL = { usd: "", cap: "", cash: "", count: "", pct: "%", vol: "%", adv: "%", pts: " pts", tpts: " pts", bp: " bp", advx: "\u00d7", x: "\u00d7", rx: "\u00d7", pctl: "", idx: "", sess: "", days: "", tday: "", uday: "" };
export function said(k, cell) {
  if (cell === null) return DASH;
  const m = measureOf(k), twice = BigInt(Math.round(Math.abs(cell) * 2)), sign = cell < 0 ? MINUS : m.signed && cell > 0 ? "+" : "";
  if (m.kind === "cap") return cell > 0 ? "$" + big(cell * 1e8) : "<$50M";
  if (m.kind === "cash") return (cell ? sign : "") + "$" + big(Math.abs(cell) * 1e4);
  if (m.kind === "count") return big(Math.abs(cell) * 100);
  const n = upHalf(twice, 2n), s = String(n).padStart(m.dp + 1, "0"), text = m.dp ? s.slice(0, -m.dp) + "." + s.slice(-m.dp) : s;
  return (n ? sign : "") + text + TAIL[m.kind];
}
const dayOf = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const cellText = (k, cell) => (k === "ed" && cell >= 1 && cell <= U.ahead.length ? `${cell}, ${dayOf(U.ahead[cell - 1])}` : said(k, cell));
const place = (share) => `above ${Math.min(99, Math.round(100 * share))}% of names`;

let open = null;
export const failedSoFar = () => (open ? open.bad : []);
const book = () => { const bad = [], count = { n: 0 }; const must = (c, m) => { count.n++; if (!c) bad.push(m); return c; }; const same = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); return must(x === y, `${m}: ${String(x).slice(0, 200)} is not ${String(y).slice(0, 200)}`); }; return (open = { bad, count, must, same }); };

const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll("#scRows tr")].filter((r) => r._i >= 0).sort((a, b) => a.getAttribute("aria-rowindex") - b.getAttribute("aria-rowindex")).map((r) => ({
  at: Number(r.getAttribute("aria-rowindex")) - 2, t: r.querySelector(".sc-tk").textContent, href: r.querySelector(".sc-tk").getAttribute("href"), on: r.getAttribute("aria-selected") === "true",
  cells: Object.fromEntries([...r.children].filter((c) => c.dataset.k).map((c) => [c.dataset.k, c.textContent])), tone: Object.fromEntries([...r.children].filter((c) => c.dataset.k).map((c) => [c.dataset.k, c.dataset.tone || ""])),
  p: Object.fromEntries([...r.children].filter((c) => c.dataset.k).map((c) => [c.dataset.k, Number(c.style.getPropertyValue("--p"))])),
  nm: (r.querySelector(".c-nm, .sc-co") || {}).textContent, live: r.querySelector(".c-live") ? r.querySelector(".c-live").innerText.replace(/\s+/g, " ").trim() : null, tall: r.getBoundingClientRect().height,
})));
const stateOf = (page) => page.evaluate(() => ({
  count: document.getElementById("scCount").innerText.replace(/\s+/g, " ").trim(), hash: (() => { try { return decodeURIComponent(location.hash.replace(/\+/g, " ")); } catch { return location.hash; } })(), hist: history.length, words: document.getElementById("scQ").value, said: document.getElementById("scSaid").textContent,
  chips: [...document.querySelectorAll(".sc-chip")].map((c) => ({ text: c.querySelector(".sc-ct").firstChild.data, more: c.querySelector("small").textContent, draft: c.hasAttribute("data-draft"), off: c.hasAttribute("data-off"), why: c.querySelector(".sc-ct").title })),
  sug: [...document.querySelectorAll("#scSug li")].map((l) => l.firstChild.textContent), focus: document.activeElement.id || document.activeElement.className, active: document.getElementById("scT").getAttribute("aria-activedescendant"),
  heads: [...document.querySelectorAll("#scHead th")].map((t) => { const b = t.querySelector("[data-k]"), n = t.querySelector("sup"); return { k: b ? b.dataset.k : "live", text: t.innerText.replace(/\s+/g, " ").trim(), sort: t.getAttribute("aria-sort"), nth: n ? n.textContent : null }; }),
  peek: (document.getElementById("scPkT") || {}).textContent, sheet: document.getElementById("scSheet").open, rows: document.getElementById("scT").getAttribute("aria-rowcount"), stamp: document.getElementById("scStamp").textContent,
  since: document.getElementById("scSince").hidden ? null : document.getElementById("scSince").textContent,
}));
export const patience = { ms: 15000 };
const until = async (page, f, arg, label, bad) => { try { await page.waitForFunction(f, arg, { timeout: patience.ms }); return true; } catch { bad.push("never came: " + label); return false; } };
const counted = (page, n, bad, label = "the count " + n) => until(page, (want) => document.querySelector("#scCount b").textContent === String(want), n, label, bad);
const quiet = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0)))));
const hostOf = (page, k) => page.evaluate((k2) => { const el = document.querySelector(`.sc-m[data-k="${k2}"]`); el.scrollIntoView({ block: "center" }); const r = el.querySelector(".sc-h").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width - 10, h: r.height }; }, k);
const go = async (page, text) => { await page.evaluate((q) => { location.hash = "q=" + encodeURIComponent(q); }, text); };

const barsOf = async (page, k) => { await hostOf(page, k); await quiet(page); await page.waitForTimeout(60); await quiet(page); return page.evaluate((k2) => {
  const c = document.querySelector(`.sc-m[data-k="${k2}"] canvas`), g = c.getContext("2d"), px = g.getImageData(0, 0, c.width, c.height).data, dpr = c.width / c.getBoundingClientRect().width, out = [];
  const probe = document.createElement("canvas").getContext("2d"), alpha = (name) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = getComputedStyle(document.getElementById("sc")).getPropertyValue(name).trim(); probe.fillRect(0, 0, 1, 1); return probe.getImageData(0, 0, 1, 1).data[3]; };
  const all = alpha("--sc-all"), lit = alpha("--sc-lit"), edge = (Math.max(all, alpha("--sc-out") + all) + lit) / 2;
  for (let x = 0; x < c.width; x++) {
    let top = -1, bright = -1;
    for (let y = 0; y < c.height; y++) {
      const a = px[4 * (y * c.width + x) + 3];
      if (a < 6) continue;
      if (top < 0) top = y;
      if (bright < 0 && a > edge) bright = y;
    }
    out.push([top < 0 ? 0 : (c.height - top) / dpr, bright < 0 ? 0 : (c.height - bright) / dpr]);
  }
  return { out, w: c.getBoundingClientRect().width, h: c.getBoundingClientRect().height, dpr, tones: [all, lit, edge] };
}, k); };

function drawnAs(got, k, text) {
  const run = ENGINE.runScreen(S, filtersOf(text), undefined, LINKS), col = ENGINE.columnOf(S, k), bins = col.axis.count, w = got.w - 10, tall = got.h - 2, wrong = [];
  const peak = Math.max(col.peak, col.missing > col.peak ? 0 : col.missing), reach = (v) => (v ? Math.max(1.5, Math.sqrt(v / peak) * tall) : 0), part = (all, here) => (here ? Math.max(1, (reach(all) * here) / all) : 0);
  const band = filtersOf(text).findIndex((f) => f.k === k), lim = band >= 0 ? run.bounds[band] : null, plain = !text;
  for (let b = 0; b < bins; b++) {
    const x = Math.floor(((b + 0.45) * w * got.dpr) / bins), [all, on] = got.out[x], first = b ? col.axis.starts[b] : -Infinity, last = b < bins - 1 ? col.axis.starts[b + 1] - 1 : Infinity;
    if (Math.abs(all - reach(col.all[b])) > 1.1) wrong.push(`bin ${b} stands ${all.toFixed(1)}, not ${reach(col.all[b]).toFixed(1)}`);
    if (lim && !(first >= lim.lo && last <= lim.hi)) { if ((last < lim.lo || first > lim.hi) && on > 0.6) wrong.push(`bin ${b} is bright outside the band`); continue; }
    const here = plain ? 0 : run.counts[col.at * ENGINE.STRIDE + b];
    if (Math.abs(on - part(col.all[b], here)) > 1.1) wrong.push(`bin ${b} is bright to ${on.toFixed(1)}, not ${part(col.all[b], here).toFixed(1)}, for ${here} of ${col.all[b]}`);
  }
  return wrong.slice(0, 6);
}

const spoken = (page) => page.evaluate(() => { const bad = []; for (const n of document.querySelectorAll("#sc *, #fxPop *")) for (const c of n.childNodes) if (c.nodeType === 3 && /\b(?:null|undefined|NaN)\b|\[object/.test(c.data)) bad.push(n.className + ": " + c.data.slice(0, 40)); return bad; });
const finish = async (b, s, opts = {}) => { b.same(s.errors, [], "no page error"); if (!opts.silent) b.same(await spoken(s.page).catch(() => []), [], "no null, undefined or NaN is printed"); await s.ctx.close(); return b; };
const asked = (s, path) => s.asked.filter((x) => x.split("?")[0] === path).length;

async function rest(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: WIDE }), { page } = s;
  await page.waitForFunction(() => document.querySelector("#scRows .c-nm") && document.querySelector("#scRows .c-nm").textContent, null, { timeout: patience.ms }).catch(() => b.bad.push("no company name was written"));
  const st = await stateOf(page), rows = await rowsOf(page), want = namesOf("");
  b.same(st.count, `${N} names`, "at rest every name is counted");
  b.same(st.since, null, "and nothing is said about the night before, because nothing was asked");
  b.same(st.rows, String(N + 1), "the grid says how many rows it holds");
  b.same(rows.slice(0, 20).map((r) => r.t), want.slice(0, 20), "at rest the largest names lead");
  b.must(rows.length < 80, `only the rows near the view are in the page, not ${rows.length}`);
  b.same([...new Set(rows.map((r) => r.tall))], [30], "a row is 30 px tall on a wide screen");
  for (const r of rows.slice(0, 14)) {
    const i = U.t.indexOf(r.t);
    for (const [k, text] of Object.entries(r.cells)) b.same(text, cellText(k, TRUTH.cells[k][i]), `${r.t} prints its ${k}`);
    for (const [k, p] of Object.entries(r.p)) if (k !== "px" && TRUTH.cells[k][i] !== null) b.must(Math.abs(p - placeIn(TRUTH.cells[k], TRUTH.cells[k][i])) < 0.0051, `${r.t}'s ${k} line is its place, not ${p}`);
    b.must(r.nm && WORLD.names.nm[i].startsWith(r.nm.split(" ")[0]), `${r.t} carries its company's name, not ${r.nm}`);
    const v = TRUTH.cells.chg[i];
    b.same(r.tone.chg, v > 0 ? "up" : v < 0 ? "down" : "", `${r.t}'s day has the tone of its sign`);
    b.same(r.href, "/flows/ticker/?t=" + r.t, `${r.t} links to its page`);
  }
  b.same(st.heads.filter((h) => !["nm", "sec", "live"].includes(h.k)).slice(0, 7).map((h) => h.k), ["t", "iv30", "ivp", "vrp", "tilt", "chg", "mcap"], "the columns lead with volatility, then the tilt, the day and the size");
  b.same(st.heads.find((h) => h.k === "chg").text, "Day, Aug 24", "the day's column names its session");
  b.same(st.heads.filter((h) => h.sort).map((h) => [h.k, h.sort]), [["mcap", "descending"]], "the sorted column says so");
  const rail = await page.evaluate(() => ({
    shown: [...document.querySelectorAll(".sc-m")].filter((m) => !m.hidden).map((m) => m.dataset.k),
    thumbs: [...document.querySelectorAll(".sc-m:not([hidden]) [role=slider]")].map((t) => [t.getAttribute("aria-label"), t.getAttribute("aria-valuetext"), Number(t.getAttribute("aria-valuemin")) < Number(t.getAttribute("aria-valuemax"))]),
    groups: [...document.querySelectorAll("#scMs .sc-gt")].map((g) => g.firstChild.data), seen: [...document.querySelectorAll("#scMs .sc-m")].filter((m) => { const r = m.getBoundingClientRect(), c = document.getElementById("scMs").getBoundingClientRect(); return !m.hidden && r.top >= c.top - 1 && r.bottom <= c.bottom + 1; }).length,
  }));
  b.same(rail.shown, OPEN.map((m) => m.k), "the rail shows every measure the two tables hold and hides the ones the run shed");
  b.must(rail.seen >= OPEN.length - 2, `a wide screen shows the measures without a scroll: ${rail.seen} of ${OPEN.length}`);
  b.same(rail.groups, ["Sector", ...SCREEN_GROUPS.map((g) => g[1])], "the groups stand in one order, volatility first");
  b.same(SCREEN_GROUPS.map((g) => g[1]), ["Volatility", "Flow", "Dealers", "Events", "Price", "Ownership", "Trading"], "the order a reader learns once");
  b.same(rail.thumbs, OPEN.flatMap((m) => [[`${m.label}, from`, "no lower limit", true], [`${m.label}, to`, "no upper limit", true]]), "each histogram is two sliders with names, limits and words");
  for (const k of ["chg", "px", "ivp", "rsi", "spr"]) b.same(drawnAs(await barsOf(page, k), k, ""), [], `the ${k} histogram draws the counts of all names in grey`);
  const pane = await page.evaluate(() => [...document.querySelectorAll("#scPeek .sc-scr")].map((x) => [x.querySelector("span").textContent, x.querySelector("em").textContent, x.querySelector("small").textContent, x.title]));
  b.same(pane, NAMED_SCREENS.map((n) => [n.name, String(namesOf(n.q).length), n.why, n.q]), "the pane lists the named screens with their counts and their words");
  b.same(await page.evaluate(() => document.querySelectorAll("#scPeek .sc-pl:not(.sc-rest):not([hidden]) .sc-p").length), 0, "and no list of medians, which would say the same of every name");
  await page.setViewportSize({ width: DESK[0], height: DESK[1] });
  await until(page, () => document.querySelector("#scRows tr").getBoundingClientRect().height === 28, null, "28 px rows on a desk", b.bad);
  const tall = await page.evaluate(() => [Math.max(...[...document.querySelectorAll(".sc-m")].map((m) => m.getBoundingClientRect().height)), Math.max(...[...document.querySelectorAll(".sc-sec")].map((m) => m.getBoundingClientRect().height))]);
  b.same(tall, [40, 24], "a measure takes 40 px and a sector 24");
  b.same([asked(s, "/api/flows/universe-prev"), asked(s, "/api/flows/universe-x"), asked(s, "/api/flows/universe")], [0, 1, 1], "at rest the night before is not read, and the two tables once each");
  return finish(b, s);
}

async function brush(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK, before: (p) => p.addInitScript(() => { const f = CanvasRenderingContext2D.prototype.clearRect; window.__clears = new Map(); addEventListener("pointerdown", (e) => { window.__mouse = e.pointerId; }, true); CanvasRenderingContext2D.prototype.clearRect = function (...a) { const m = this.canvas.closest && this.canvas.closest(".sc-m"); if (m) window.__clears.set(m.dataset.k, (window.__clears.get(m.dataset.k) || 0) + 1); return f.apply(this, a); }; }) }), { page } = s;
  const first = await stateOf(page), h = await hostOf(page, "atr");
  let y = h.y + 10;
  const col = ENGINE.columnOf(S, "atr"), bins = col.axis.count;
  for (const bin of [Math.floor(bins * 0.3), Math.floor(bins * 0.5)]) {
    await page.mouse.move(h.x + (h.w * (bin + 0.5)) / bins, y);
    const lit = await page.evaluate(() => document.querySelector('.sc-m[data-k="atr"] .sc-mu').textContent), from = said("atr", col.axis.starts[bin]).slice(0, -1), to = said("atr", col.axis.starts[bin + 1] - 1);
    b.must(lit.startsWith(`${col.all[bin]} of ${col.all[bin]} at ${from}`) && lit.endsWith(to), `a pointer on a bar reads that bar out: ${lit}, for ${col.all[bin]} from ${from} to ${to}`);
  }
  await page.mouse.move(h.x + h.w * 0.5, y);
  await page.mouse.down();
  await page.mouse.move(h.x + h.w * 0.5 + 1, y);
  await page.mouse.up();
  await quiet(page);
  b.same((await stateOf(page)).chips, [], "a press without a drag sets nothing");
  await page.mouse.move(h.x + h.w * 0.35, y);
  await page.mouse.down();
  await page.mouse.move(h.x + h.w * 0.5, y, { steps: 3 });
  await page.mouse.move(h.x + h.w * 0.6, y, { steps: 3 });
  await quiet(page);
  const mid = await stateOf(page), text = mid.chips.map((c) => c.text).join(", ");
  b.same(mid.chips.length, 1, "a drag across a histogram makes one filter");
  if (mid.chips.length) {
    const names = namesOf(text), n = names.length, none = TRUTH.cells.atr.filter((v) => v === null).length;
    b.must(n > 0 && n < N, "the drag cuts the set");
    b.same(mid.count, `${n} of ${N} names`, "the count answers while the button is still down");
    b.same((await rowsOf(page)).slice(0, 12).map((r) => r.t), names.slice(0, 12), "so does the table");
    for (const k of ["atr", "sig", "chg", "ivp", "spr"]) b.same(drawnAs(await barsOf(page, k), k, text), [], `so does the ${k} histogram, each bar lit to its true share`);
    const sel = await page.evaluate(() => { const m = document.querySelector('.sc-m[data-k="atr"]'), r = m.querySelector(".sc-sel").getBoundingClientRect(); return [r.left, r.right, m.querySelector(".sc-mu").textContent]; });
    b.must(Math.abs(sel[0] - (h.x + h.w * 0.35)) < 5 && Math.abs(sel[1] - (h.x + h.w * 0.6)) < 5, `the band stands where the pointer went, not at ${sel.slice(0, 2).map(Math.round)}`);
    const [range, tail] = sel[2].split(/, (?=\d+ blank)/);
    b.must(text.endsWith(range), `the row prints the range its chip prints: ${range}`);
    b.same(tail, none ? `${none} blank` : undefined, "and how many names it leaves out for want of a value");
  }
  b.same([mid.hash, mid.hist], [first.hash, first.hist], "the address waits for the release");
  await page.evaluate(() => window.__clears.clear());
  await page.evaluate(([x, w, y2]) => { const el = document.querySelector('.sc-m[data-k="atr"] .sc-h'), id = window.__mouse; for (let i = 0; i < 6; i++) el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: id, pointerType: "mouse", clientX: x + w * (0.61 + i / 100), clientY: y2 })); }, [h.x, h.w, y]);
  await quiet(page);
  const clears = await page.evaluate(() => [...window.__clears.values()]);
  b.must(clears.length > 5 && clears.every((c) => c === 1), `six moves in one task repaint each histogram once, not ${Math.max(0, ...clears)} times`);
  await page.mouse.up();
  await quiet(page);
  Object.assign(h, await hostOf(page, "atr"));
  y = h.y + 10;
  const end = await stateOf(page);
  b.same(end.hash, "#q=" + printQuery(filtersOf(end.chips[0] ? end.chips[0].text : "")), "the release writes the words to the address");
  b.same(end.hist, first.hist + 1, "as one step of history");
  b.same(end.chips.map((c) => c.more), ["+" + (N - namesOf(end.chips[0].text).length)], "the chip says how many more pass without it");

  const f0 = filtersOf(end.chips[0].text)[0];
  await page.mouse.move(h.x + h.w * 0.5, y);
  await page.mouse.down();
  await page.mouse.move(h.x + h.w * 0.6, y, { steps: 4 });
  await page.mouse.up();
  await quiet(page);
  const f1 = filtersOf((await stateOf(page)).chips[0].text)[0];
  b.must(f1.lo > f0.lo && f1.hi > f0.hi, "a drag inside the band moves both limits");
  const box = await page.evaluate(() => { const r = document.querySelector('.sc-m[data-k="atr"] [data-side="lo"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.move(...box);
  await page.mouse.down();
  await page.mouse.move(box[0] - h.w * 0.2, box[1], { steps: 4 });
  await page.mouse.up();
  await quiet(page);
  const f2 = filtersOf((await stateOf(page)).chips[0].text)[0];
  b.must(f2.lo < f1.lo && f2.hi === f1.hi, "a drag on a handle moves that limit alone");
  await page.mouse.move(h.x + h.w * 0.9, y);
  await page.mouse.down();
  await page.mouse.move(h.x + h.w * 0.7, y, { steps: 3 });
  await page.evaluate(() => document.querySelector('.sc-m[data-k="atr"] .sc-h').dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: window.__mouse, pointerType: "mouse" })));
  await page.mouse.up();
  await quiet(page);
  b.same(filtersOf((await stateOf(page)).chips[0].text)[0], f2, "a cancelled drag puts the old limits back");
  const g = await hostOf(page, "si");
  await page.mouse.move(g.x + 1, g.y + 10);
  await page.mouse.down();
  await page.mouse.move(g.x + g.w * 0.4, g.y + 10, { steps: 4 });
  await page.mouse.up();
  await quiet(page);
  const two = await stateOf(page), both = two.chips.map((c) => c.text).join(", ");
  b.same(two.count, `${namesOf(both).length} of ${N} names`, "two filters cut together");
  b.same(filtersOf(two.chips[1].text)[0].lo, null, "a band that starts at the edge has no lower limit");
  b.same(two.chips.map((c) => c.more), answer(TRUTH, filtersOf(both)).others.map((x) => (x.length > namesOf(both).length ? "+" + (x.length - namesOf(both).length) : "")), "each chip says what it alone cuts");
  const again = await hostOf(page, "atr");
  await page.mouse.dblclick(again.x + again.w * 0.5, again.y + 10);
  await quiet(page);
  b.same((await stateOf(page)).chips.map((c) => c.text), [two.chips[1].text], "a double click clears a histogram's filter");
  const gone = await hostOf(page, "rd"), miss = TRUTH.cells.rd.filter((v) => v === null).length;
  await page.mouse.move(gone.x + gone.w + 7, gone.y + 12);
  await quiet(page);
  const none = await page.evaluate(() => document.querySelector('.sc-m[data-k="rd"] .sc-mu').textContent);
  b.must(none.startsWith(`${miss} names have no value, `), `the outlined bar reads the names without a value: ${none}`);
  b.must(await page.evaluate(() => { const c = document.querySelector('.sc-m[data-k="rd"] canvas'), d = c.width / c.getBoundingClientRect().width, px = c.getContext("2d").getImageData(Math.floor(c.width - 6 * d), 0, Math.ceil(6 * d), c.height).data; let ink = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 20) ink++; return ink > 12; }), "and stands at the right of its histogram");
  return finish(b, s);
}

async function thumbs(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s;
  const read = () => page.evaluate(() => { const e = document.activeElement; return { role: e.getAttribute("role"), name: e.getAttribute("aria-label") || e.textContent, now: Number(e.getAttribute("aria-valuenow")), text: e.getAttribute("aria-valuetext"), k: e.closest(".sc-m") ? e.closest(".sc-m").dataset.k : null, ring: getComputedStyle(e).outlineStyle }; });
  await page.focus('.sc-mn[tabindex="0"]');
  await page.keyboard.press("ArrowDown");
  const second = await read();
  b.same(second.k, OPEN[1].k, "the arrows walk the measures");
  b.same(await page.evaluate(() => document.querySelectorAll('.sc-m [tabindex="0"]').length), 3, "one measure at a time holds the tab stops: its name and its two sliders");
  await page.keyboard.press("Tab");
  const low = await read(), was = (await stateOf(page)).hist;
  b.same([low.role, low.name, low.text], ["slider", `${OPEN[1].label}, from`, "no lower limit"], "Tab reaches the lower slider");
  b.must(low.ring !== "none", "and it is seen");
  await page.evaluate(() => { window.__at = []; addEventListener("keydown", () => window.__at.push(Date.now()), true); });
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await quiet(page);
  const late = await page.evaluate(() => window.__at.filter((t, i, l) => i && t - l[i - 1] > 900).length);
  const moved = await read(), st = await stateOf(page), f = st.chips[0] ? filtersOf(st.chips[0].text)[0] : null;
  b.must(f && f.k === OPEN[1].k && f.lo !== null && f.hi === null, "the arrows set a lower limit");
  b.must(st.hist - was >= 1 && st.hist - was <= 1 + late, `six presses in a row are one step of history, not ${st.hist - was} with ${late} pauses`);
  b.must(st.chips[0] && st.hash === "#q=" + printQuery(filtersOf(st.chips[0].text)) && (await s.ctx.cookies()).some((c) => c.name === "fx_screen" && c.value.length > 4), `and the address and the next visit keep them: ${st.hash}`);
  if (f) {
    b.same(moved.now, f.lo, "the slider says the limit it stands on");
    b.same(st.count, `${namesOf(st.chips[0].text).length} of ${N} names`, "and the count follows");
  }
  await page.keyboard.press("Tab");
  await page.keyboard.press("PageDown");
  await quiet(page);
  const g = filtersOf((await stateOf(page)).chips[0].text)[0];
  b.must(g.lo === f.lo && g.hi !== null && g.hi >= g.lo, "the upper slider sets the other limit");
  await page.keyboard.press("End");
  await quiet(page);
  b.same(filtersOf((await stateOf(page)).chips[0].text)[0].hi, null, "End lifts it");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Escape");
  await quiet(page);
  b.same((await stateOf(page)).chips, [], "Escape lifts a limit");
  await page.click('.sc-sec[data-s="Energy"]');
  await page.click('.sc-sec[data-s="Utilities"]');
  await quiet(page);
  const sec = await stateOf(page);
  b.same(sec.count, `${namesOf("Energy or Utilities").length} of ${N} names`, "two sectors add");
  b.same(await page.evaluate(() => [...document.querySelectorAll('.sc-sec[aria-pressed="true"]')].map((x) => x.dataset.s).sort()), ["Energy", "Utilities"], "and stand pressed");
  await page.click('.sc-sec[data-s="Energy"]');
  await page.click('.sc-sec[data-s="Utilities"]');
  await quiet(page);
  b.same((await stateOf(page)).chips, [], "pressing them again clears the filter");
  return finish(b, s);
}

async function words(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s, box = () => page.evaluate(() => document.getElementById("scQ").value);
  await page.keyboard.press("/");
  const blank = await stateOf(page);
  b.same([blank.focus, blank.sug], ["scQ", NAMED_SCREENS.map((x) => x.q)], "the slash key goes to the words, and an empty box offers the named screens' own");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await quiet(page);
  const lent = await stateOf(page);
  b.same([lent.words, lent.count, lent.hash, lent.sug], [NAMED_SCREENS[0].q, `${namesOf(NAMED_SCREENS[0].q).length} of ${N} names`, "", []], "one that is picked is typed and previewed, and nothing is kept yet");
  await page.keyboard.press("Escape");
  b.same(await box(), "", "Escape lets it go");
  await page.keyboard.type("iv percentile under 40, no report in 21, energy or tech or utilities");
  await quiet(page);
  const typing = await stateOf(page), text = "IV percentile under 40, No report within 21 sessions, Energy or Technology or Utilities", undated = outUndated(text);
  b.same(typing.chips.map((c) => [c.text, c.draft]), filtersOf(text).map((f) => [printFilter(f), true]), "the words show as drafts while they are typed");
  b.same(typing.count, `${namesOf(text).length} of ${N} names`, "and the count previews them");
  b.same(typing.hash, "", "the address waits");
  await page.keyboard.press("Enter");
  await quiet(page);
  const kept = await stateOf(page);
  b.same([kept.words, kept.chips.map((c) => [c.text, c.draft]), kept.hash], ["", filtersOf(text).map((f) => [printFilter(f), false]), "#q=" + text], "Enter keeps them");
  b.same(kept.focus, "scQ", "and stays for the next words");
  b.must(undated > 0 && kept.chips[1].more.endsWith(`, ${undated} undated`), `the chip says how many of the names it leaves out have no date: ${kept.chips[1].more}, for ${undated}`);
  await page.keyboard.type("banana, si over 2");
  await page.keyboard.press("Enter");
  await quiet(page);
  const odd = await stateOf(page);
  b.same([odd.words, odd.said, odd.chips.length], ["banana", "\u201cbanana\u201d is not understood.", 4], "what it does not know is named and left in the box, and the rest applies");
  b.same(odd.count, `${namesOf(text + ", short interest over 2%").length} of ${N} names`, "with the right count");
  await page.keyboard.press("Escape");
  b.same(await box(), "", "Escape empties the box");
  for (const [typed2, say] of [["volatility under 30", "Say 30-day IV or realised volatility."], ["volume over 2x", "Say relative volume or option volume."], ["not dealers short gamma", ""]]) {
    await page.keyboard.type(typed2);
    await quiet(page);
    const drafts = (await stateOf(page)).chips.filter((c) => c.draft);
    b.same(drafts, [], `${typed2}: a clause it cannot read whole sets nothing while it is typed`);
    await page.keyboard.press("Enter");
    await quiet(page);
    const st = await stateOf(page);
    b.must(st.chips.length === 4 && st.said.startsWith("\u201c") && st.said.endsWith(say) && st.words === typed2, `nor after Enter, and it says so: ${st.said}`);
    await page.keyboard.press("Escape");
    if (await box()) await page.keyboard.press("Escape");
  }
  await page.keyboard.type("iv p");
  await quiet(page);
  const offer = await stateOf(page);
  b.must(offer.sug.some((x) => /IV percentile/i.test(x)), `an unfinished word is completed: ${offer.sug}`);
  b.same(offer.said, "", "and is not called unknown while it can still be finished");
  await page.keyboard.press("ArrowDown");
  b.same(await page.evaluate(() => { const id = document.getElementById("scQ").getAttribute("aria-activedescendant"), n = id && document.getElementById(id); return n ? n.getAttribute("aria-selected") : null; }), "true", "the arrow picks one for a screen reader too");
  await page.keyboard.press("Enter");
  b.must(/^iv percentile $/i.test(await box()), "Enter takes it into the box");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  const lone = U.t[40];
  await page.keyboard.type(lone.toLowerCase());
  await quiet(page);
  await page.keyboard.press("Enter");
  await until(page, (t) => (document.getElementById("scPkT") || {}).textContent === t, lone, "the peek of a typed ticker", b.bad);
  const firm = WORLD.names.nm.find((n) => /^Quill /.test(n)), called = U.t.filter((t, i) => WORLD.names.nm[i].startsWith(firm.slice(0, 8)));
  await page.focus("#scQ");
  await page.keyboard.type(firm.slice(0, 8).toLowerCase());
  await quiet(page);
  b.same((await stateOf(page)).sug, called.slice(0, 3), "a company is found by its name");
  await page.keyboard.press("Enter");
  await until(page, (t) => (document.getElementById("scPkT") || {}).textContent === t, called[0], "the peek of a typed company", b.bad);
  await page.click(".sc-chip .sc-ct");
  await quiet(page);
  const edit = await stateOf(page);
  b.same([edit.words, edit.focus, edit.chips.filter((c) => c.draft).length], ["IV percentile under 40", "scQ", 1], "a chip opens in words to be changed");
  await page.keyboard.type("iv percentile over 60");
  await page.keyboard.press("Enter");
  await quiet(page);
  b.must((await stateOf(page)).chips.some((c) => c.text === "IV percentile over 60"), "and comes back changed");
  await page.click('.sc-chip[data-id="ivp"] .sc-ct');
  await quiet(page);
  for (let i = 0; i < 2 && (await box()); i++) await page.keyboard.press("Escape");
  await quiet(page);
  const undone = await stateOf(page);
  b.must(undone.chips.some((c) => c.text === "IV percentile over 60" && !c.draft) && !undone.words, "Escape gives up the change and the chip stands as it stood");
  const before = undone.chips.length;
  await page.click(".sc-chip .sc-cx");
  await quiet(page);
  const cut = await stateOf(page);
  b.same([cut.chips.length, cut.focus], [before - 1, "sc-cx"], "its cross removes it, and the focus waits on the next cross");
  await page.click(".sc-clear");
  await quiet(page);
  const bare = await stateOf(page);
  b.same([bare.count, bare.focus], [`${N} names`, "scQ"], "Clear removes every one and leaves the box ready");
  await page.keyboard.type('<img src=x onerror="window.__hit=1">');
  await page.keyboard.press("Enter");
  await quiet(page);
  b.same(await page.evaluate(() => [window.__hit === undefined, document.querySelectorAll("#sc img[src=x]").length]), [true, 0], "markup typed in the box stays text");
  await page.keyboard.press("Escape");
  await page.keyboard.type("energy");
  await page.keyboard.press("Enter");
  await quiet(page);
  await page.focus(".sc-chip .sc-cx");
  await page.keyboard.press("Enter");
  await quiet(page);
  const last = await stateOf(page);
  b.same([last.chips.length, last.focus], [0, "scQ"], "the last filter removed by key leaves the focus in the box");
  await page.keyboard.type("change over 900%");
  await page.keyboard.press("Enter");
  await quiet(page);
  b.same((await stateOf(page)).count, `0 of ${N} names`, "a filter no name passes");
  await page.focus("#scNone button");
  await page.keyboard.press("Enter");
  await quiet(page);
  const again = await stateOf(page);
  b.same([again.count, again.focus], [`${N} names`, "scT"], "the way back offered in its place gives the focus to the names");
  await page.focus("#scQ");
  await page.keyboard.type("price over 1, market cap over 1b, iv percentile under 99, rsi over 1, true range under 90%, typical day under 90%, relative volume over 0.01, 30-day iv under 900%");
  await page.keyboard.press("Enter");
  await quiet(page);
  await page.keyboard.type("short interest under 90%");
  await page.keyboard.press("Enter");
  await quiet(page);
  await until(page, () => document.getElementById("scChips").dataset.more, null, "the strip saying there is more", b.bad);
  const long = await page.evaluate(() => { const strip = document.getElementById("scChips"), v = strip.getBoundingClientRect(), l = [...strip.querySelectorAll(".sc-chip")], r = l[l.length - 1].getBoundingClientRect(), c = document.querySelector(".sc-clear"), q = c.getBoundingClientRect(); return [l.length, strip.scrollWidth > strip.clientWidth, strip.dataset.more, r.left >= v.left && r.right <= v.right + 1, document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2) === c]; });
  b.same(long, [9, true, "l", true, true], "more filters than fit scroll, with the newest in view and Clear beside them");
  await page.mouse.move(...(await page.evaluate(() => { const r = document.getElementById("scChips").getBoundingClientRect(); return [r.left + 60, r.top + r.height / 2]; })));
  await page.mouse.wheel(0, -4000);
  await until(page, () => document.getElementById("scChips").dataset.more === "r", null, "the wheel bringing the first filter back", b.bad);
  return finish(b, s);
}

async function sorting(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: [1920, 1080] }), { page } = s;
  const head = (k) => `#scHead [data-k="${k}"]`;
  const same = async (sort, m) => { await quiet(page); b.same((await rowsOf(page)).slice(0, 25).map((r) => r.t), namesOf("", sort).slice(0, 25), m); };
  await until(page, () => document.querySelector('#scHead [data-k="nm"]'), null, "the company column", b.bad);
  await page.click(head("ivp"));
  await same([{ k: "ivp", d: -1 }], "a header sorts, high first, ties by size, absent last");
  b.same((await stateOf(page)).heads.filter((h) => h.sort).map((h) => [h.k, h.sort]), [["ivp", "descending"]], "and says which way");
  await page.click(head("ivp"));
  await same([{ k: "ivp", d: 1 }], "again turns it round");
  await page.click(head("t"));
  await same([{ k: "t", d: 1 }], "text sorts from A");
  await page.click(head("vrp"), { modifiers: ["Shift"] });
  await same([{ k: "t", d: 1 }, { k: "vrp", d: -1 }], "shift adds a second key");
  b.same((await stateOf(page)).heads.filter((h) => h.nth).map((h) => [h.k, h.nth]).sort(), [["t", "1"], ["vrp", "2"]], "and both are numbered");
  await page.click('.sc-m[data-k="erq"] .sc-mn');
  await same([{ k: "erq", d: -1 }], "a measure's name sorts by it");
  const st = await stateOf(page);
  b.must(st.heads.some((h) => h.k === "erq"), "and adds its column");
  b.same(st.hash, "#sort=erq:-1&cols=ivp,vrp,erq", "the address holds the sort and the columns");
  await page.click('.sc-m[data-k="spr"] .sc-mn');
  await same([{ k: "spr", d: 1 }], "the option spread sorts from the tightest");
  await page.click(head("t"));
  await same([{ k: "t", d: 1 }], "tickers sort from A");
  await page.hover("#scHead th:has([data-k=erq])");
  await page.click("#scHead th:has([data-k=erq]) .sc-off");
  await quiet(page);
  b.same((await stateOf(page)).hash, "#sort=t:1&cols=ivp,vrp,spr", "a column's cross takes it away");
  await page.focus("#scT");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await quiet(page);
  b.same((await stateOf(page)).heads.filter((h) => h.sort).map((h) => h.k), ["nm"], "the headers answer the arrows and Enter");
  return finish(b, s);
}

async function address(browser, o) {
  const b = book(), hash = "q=Energy+or+Healthcare,+IV+percentile+under+70&sort=si:-1,mcap:1&cols=si,rvol&x=si&y=ivp", s = await openScreen(browser, { ...o, world: WORLD, size: [1920, 1080], hash }), { page } = s;
  await until(page, () => document.getElementById("scMapC"), null, "the scatter of the address", b.bad);
  await quiet(page);
  const text = "Healthcare or Energy, IV percentile under 70", sort = [{ k: "si", d: -1 }, { k: "mcap", d: 1 }], first = await stateOf(page);
  b.same(first.count, `${namesOf(text).length} of ${N} names`, "an address opens its filters");
  b.same((await rowsOf(page)).slice(0, 10).map((r) => r.t), namesOf(text, sort).slice(0, 10), "its sort");
  b.must(["si", "rvol"].every((k) => first.heads.some((h) => h.k === k)), "its columns");
  b.same(await page.evaluate(() => [document.getElementById("scAxX").value, document.getElementById("scAxY").value]), ["si", "ivp"], "and its scatter");
  await page.click(".sc-chip .sc-cx");
  await quiet(page);
  await page.click('#scHead [data-k="chg"]');
  await quiet(page);
  const third = await stateOf(page);
  await page.goBack();
  await quiet(page);
  await quiet(page);
  b.same(await page.evaluate(() => location.pathname), "/flows/screen/", "Back stays on the page");
  b.same((await stateOf(page)).count, third.count, "Back undoes one step, the sort");
  b.same((await rowsOf(page)).slice(0, 10).map((r) => r.t), namesOf("IV percentile under 70", sort).slice(0, 10), "to the order before it");
  await page.goBack();
  await counted(page, namesOf(text).length, b.bad, "the first screen after Back");
  await page.goForward();
  await counted(page, namesOf("IV percentile under 70").length, b.bad, "the next one after Forward");
  const jar = (await s.ctx.cookies()).find((c) => c.name === "fx_screen");
  b.must(jar && jar.path === "/flows" && /IV\+percentile/.test(decodeURIComponent(jar.value)), "a first-party cookie under /flows holds the last screen");
  const later = await openScreen(browser, { ...o, world: WORLD, size: DESK, context: s.ctx }), then = await stateOf(later.page);
  b.must(then.chips.length > 0 && then.hash.includes("IV percentile"), "a bare visit opens the last screen and writes its address");
  await later.page.close();
  const direct = await openScreen(browser, { ...o, world: WORLD, size: DESK, context: s.ctx, hash: "q=Utilities" });
  b.same((await stateOf(direct.page)).count, `${namesOf("Utilities").length} of ${N} names`, "an address wins over the cookie");
  await direct.page.close();
  const odd = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=%E0%A4%A,over+nine&sort=__proto__:1,constructor:-1&cols=toString,si,si&x=hasOwnProperty&y=ivp&on=maybe", cookie: "%E0%A4%A" });
  b.same([(await stateOf(odd.page)).count, odd.errors], [`${N} names`, []], "a broken address and a broken cookie open the page at rest");
  await odd.ctx.close();
  return finish(b, s);
}

async function table(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s, want = namesOf(""), tall = 28;
  await page.focus("#scT");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await quiet(page);
  const st = await stateOf(page);
  let rows = await rowsOf(page);
  b.same(rows.filter((r) => r.on).map((r) => r.t), [want[2]], "the arrows move a row at a time");
  b.same(await page.evaluate(() => { const n = document.getElementById(document.getElementById("scT").getAttribute("aria-activedescendant")); return n ? [n.getAttribute("aria-selected"), n.querySelector(".sc-tk").textContent] : null; }), ["true", want[2]], "and a screen reader is told which");
  b.same(st.peek, want[2], "the peek follows");
  await page.keyboard.press("End");
  await quiet(page);
  await quiet(page);
  rows = await rowsOf(page);
  b.same(rows.slice(-3).map((r) => [r.at, r.t]), want.slice(-3).map((t, i) => [want.length - 3 + i, t]), "End reaches the last row");
  b.must(rows.length < 60, "with only the near rows in the page");
  b.must(await page.evaluate(() => { const r = document.querySelector('#scRows tr[aria-selected="true"]').getBoundingClientRect(), c = document.getElementById("scRows").getBoundingClientRect(); return r.top >= c.top - 1 && r.bottom <= c.bottom + 1; }), "and shows it");
  const inOrder = () => { const l = [...document.querySelectorAll("#scRows tr")].filter((r) => r._i >= 0).map((r) => Number(r.getAttribute("aria-rowindex"))); return l.every((v, i) => !i || v > l[i - 1]); };
  await page.evaluate(() => { document.getElementById("scRows").scrollTop = 1800; });
  await quiet(page);
  await until(page, inOrder, null, "the rows after a scroll in the order read aloud", b.bad);
  rows = await rowsOf(page);
  b.same(rows.map((r) => r.t), want.slice(rows[0].at, rows[0].at + rows.length), "a scroll lands on the right rows");
  b.must(rows[0].at * tall <= 1800 && rows[rows.length - 1].at * tall >= 1800 + 600, "and fills the view");
  await page.evaluate(() => { document.getElementById("scRows").scrollTop = 2120; });
  await quiet(page);
  b.must(await until(page, inOrder, null, "the page's order", b.bad), "once still, the page's order is the order read aloud");
  await page.keyboard.press("Home");
  await quiet(page);
  await page.keyboard.press("ArrowDown");
  await quiet(page);
  await page.keyboard.press("Escape");
  await quiet(page);
  b.same((await rowsOf(page)).filter((r) => r.on).length, 0, "Escape lets the row go");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/flows\/ticker\//, { timeout: patience.ms }).catch(() => null);
  b.same(s.left, ["/flows/ticker/?t=" + want[0]], "Enter opens the name's page");
  return finish(b, s, { silent: true });
}

const LEAN = (() => {
  const world = worldOf({ seed: 31, n: 300 }), { u } = world, at = u.sectors.indexOf("Energy");
  ["si", "rvol", "ivp", "gexAdv", "dex"].forEach((k, j) => { const top = Math.max(...u.cols[k].filter((v) => v !== null)); u.t.forEach((_, i) => { if (u.sec[i] === at && i % (j + 3)) u.cols[k][i] = top - (i % 7); }); });
  const all = joinedBy(u, world.x);
  return { world, truth: { u: all, rel: world.rel, cells: truthOf(all) } };
})();
function findingsOf(text, truth = TRUTH) {
  const { cells } = truth, filters = filtersOf(text), set = answer(truth, filters).pass, held = new Set(filters.flatMap((f) => (f.k ? [f.k, ...KIN[f.k]] : []))), all = [], out = [], seen = new Set();
  for (const m of OPEN) {
    const col = cells[m.k], every = col.filter((v) => v !== null), mine = set.filter((i) => col[i] !== null), total = every.length, n = mine.length;
    if (n < 8 || held.has(m.k)) continue;
    const mid = (v) => every.filter((x) => x < v).length + (every.filter((x) => x === v).length + 1) / 2, mean = (total + 1) / 2, spread = every.reduce((a, v) => a + (mid(v) - mean) ** 2, 0) / total;
    const z = n < total && spread ? (mine.reduce((a, i) => a + mid(col[i]), 0) / n - mean) / Math.sqrt((spread / n) * ((total - n) / (total - 1))) : 0, middle = medianOf(mine.map((i) => col[i])), at = placeIn(col, middle);
    if (Math.abs(z) >= 4 && Math.abs(at - 0.5) >= 0.12) all.push({ k: m.k, z: Math.abs(z), text: `${m.label} ${said(m.k, middle)} ${place(at)}` });
  }
  for (const f of all.sort((x, y) => y.z - x.z)) { if (seen.has(f.k) || out.length === 3) continue; out.push(f.text); for (const k of [f.k, ...KIN[f.k]]) seen.add(k); }
  return out;
}
const middleText = (k, set, truth = TRUTH) => { const v = medianOf(set.map((i) => truth.cells[k][i])); return [said(k, v), placeIn(truth.cells[k], v)]; };
const toldOf = (page) => page.evaluate(() => [...document.querySelectorAll("#scPeek .sc-same .sc-sm")].map((x) => [...x.children].map((y) => y.textContent).join(" ")));
const firstLine = (page) => page.evaluate(() => Math.round(2 * document.querySelector("#scPeek .sc-pl:not(.sc-rest) .sc-p").getBoundingClientRect().top) / 2);

async function peek(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name), filter = "Technology or Energy or Healthcare, IV percentile under 80", want = namesOf(filter);
  if (wants("name") || wants("still")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=" + encodeURIComponent(filter) }), { page } = s;
    await page.waitForFunction(() => document.querySelector("#scPkT"), null, { timeout: patience.ms });
    if (wants("still")) {
      const many = new Set(), still = [], kinds = new Set();
      for (const text of ["market cap under 2B", "IV percentile under 20", filter]) {
        await go(page, text);
        await counted(page, namesOf(text).length, b.bad);
        await quiet(page);
        const found = findingsOf(text);
        many.add(found.length);
        b.same(await toldOf(page), found, `what else is true of ${text}, the value first and its place in words`);
        b.same(await page.evaluate(() => document.querySelector("#scPeek .sc-same h3").textContent), found.length ? "Where they stand apart" : "No other measure stands out.", `and a set with nothing to say says that`);
        b.must(await page.evaluate(() => { const a = document.querySelector("#scPeek .sc-same").lastElementChild.getBoundingClientRect().bottom, c = document.querySelector("#scPeek .sc-pl:not(.sc-rest)").getBoundingClientRect().top; return c - a < 16; }), `no hole stands between what is said and the lines under ${text}`);
      }
      b.must(many.has(0) && many.size > 1, `sets with and without a finding were read, not ${[...many]}`);
      await go(page, "");
      await counted(page, TICKERS.size, b.bad);
      const own = await hostOf(page, "iv30"), tops = [], found = [];
      await page.mouse.move(own.x + own.w * 0.985, own.y + 12);
      await page.mouse.down();
      for (let i = 8; i >= 1; i--) { await page.mouse.move(own.x + own.w * (0.02 + i / 10), own.y + 12); await quiet(page); tops.push(await firstLine(page)); found.push((await toldOf(page)).length); }
      b.must(Math.max(...found) > 0 && found[7] === 0, `the drag passes from sets that stand apart to sets that do not: ${found}`);
      b.must(tops.every((v, i) => !i || v >= tops[i - 1]), `while a limit is dragged the lines never jump back up: ${tops}`);
      await page.mouse.up();
      await go(page, filter);
      await counted(page, want.length, b.bad);
      await quiet(page);
      await page.focus("#scT");
      await page.keyboard.press("ArrowDown");
      await until(page, () => document.querySelector("#scPeek .sc-ph .sc-lv"), null, "a word on the live price", b.bad);
      await until(page, () => !/Loading/.test(document.querySelector("#scPeek .sc-pm").textContent), null, "the related names", b.bad);
      await page.keyboard.press("Home");
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press("ArrowDown");
        await quiet(page);
        still.push(await firstLine(page));
        kinds.add(await page.evaluate(() => `${document.querySelectorAll(".sc-kb").length ? "with" : "without"} partners, ${/No live price/.test(document.querySelector("#scPeek .sc-ph").textContent) ? "not live" : "live"}`));
      }
      b.must(kinds.size > 2, `names of several kinds were walked, not ${[...kinds]}`);
      b.same([...new Set(still)].length, 1, `the lines stay put from name to name, not ${[...new Set(still)]}`);
      await page.keyboard.press("Escape");
      await quiet(page);
    }
    if (wants("name")) await looked(b, page, filter, want);
    await finish(b, s);
  }
  if (wants("sheet")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: [1024, 768] }), { page } = s, all = namesOf("");
    b.must(await page.evaluate(() => !document.getElementById("scPeek").offsetWidth), "under a wide screen the pane is away");
    await page.focus("#scT");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press(" ");
    await quiet(page);
    let v = await stateOf(page);
    b.same([v.sheet, v.peek, v.focus], [true, all[0], "scSheet"], "Space peeks in a sheet that takes the focus");
    await page.keyboard.press("ArrowDown");
    await quiet(page);
    b.same((await stateOf(page)).peek, all[1], "the arrows walk the rows while it is open");
    await page.keyboard.press("Escape");
    await quiet(page);
    v = await stateOf(page);
    b.same([v.sheet, v.focus], [false, "scT"], "Escape closes it and gives the focus back");
    await finish(b, s);
  }
  if (wants("late")) {
    let release = null;
    const found = findingsOf("Energy", LEAN.truth), later = () => new Promise((done) => { release = () => done({ contentType: "application/json", body: JSON.stringify(LEAN.world.rel) }); });
    const s = await openScreen(browser, { ...o, world: LEAN.world, size: DESK, hash: "q=Energy", answers: { "/api/flows/relations": later } }), { page } = s;
    b.same(found.length, 3, "the leaning set has three findings");
    b.same(await toldOf(page), found, "the three strongest are told, and none that repeats another");
    await page.focus("#scT");
    await page.keyboard.press("ArrowDown");
    await until(page, () => /Loading related names/.test(document.querySelector("#scPeek .sc-pm").textContent), null, "the word that related names are loading", b.bad);
    const early = await firstLine(page);
    b.must(s.asked.includes("/api/flows/relations") && Boolean(release), "a name's related names were asked for");
    if (release) release();
    await until(page, () => !/Loading/.test(document.querySelector("#scPeek .sc-pm").textContent), null, "the related names", b.bad);
    b.same(await firstLine(page), early, "and their arrival moves nothing");
    await finish(b, s);
  }
  return b;
}

async function looked(b, page, filter, want) {
  const { pass, sets } = answer(TRUTH, filtersOf(filter));
  const lines = () => page.evaluate(() => [...document.querySelectorAll("#scPeek .sc-pl:not(.sc-rest) .sc-p")].map((p) => ({ n: p.querySelector(".n").textContent, v: p.querySelector(".v").textContent, dot: p.querySelector(".dt").hidden ? null : Number(p.querySelector(".dt").style.getPropertyValue("--p")), set: p.querySelector(".md").hidden ? null : Number(p.querySelector(".md").style.getPropertyValue("--p")), gone: p.hasAttribute("data-gone"), why: p.title, said: p.querySelector(".visually-hidden").textContent, tr: p.querySelector(".tr").getBoundingClientRect().width })));
  const middle = (k) => medianOf(pass.map((i) => TRUTH.cells[k][i])), stands = (k, v) => placeIn(TRUTH.cells[k], v);
  const group = await lines();
  b.same(group.map((l) => l.n), OPEN.map((m) => m.label), "the pane holds every measure, in the rail's order");
  b.same(group.map((l) => l.v), OPEN.map((m) => said(m.k, middle(m.k))), "for a set each reads the median of its names, the mean of the two in the middle when they are even");
  b.same(group.map((l) => l.said), OPEN.map((m) => `, the median of the set, ${place(stands(m.k, middle(m.k)))}`), "and says where that median stands, in full words");
  b.must(group.every((l, i) => Math.abs(l.set - stands(OPEN[i].k, middle(OPEN[i].k))) < 0.002 && l.dot === null), "and marks it on the track");
  await page.focus("#scT");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  await quiet(page);
  const t = want[3], i = U.t.indexOf(t), one = await lines();
  b.same((await stateOf(page)).peek, t, "the row in focus fills the pane");
  OPEN.forEach((m, at) => {
    const v = TRUTH.cells[m.k][i];
    b.same(one[at].v, cellText(m.k, v), `${t}'s ${m.k}`);
    if (v === null) b.must(one[at].gone && one[at].dot === null && one[at].said.length > 8, `${m.k} is absent with its reason and no dot`);
    else b.must(Math.abs(one[at].dot - stands(m.k, v)) < 0.002 && one[at].why.toLowerCase().startsWith(place(stands(m.k, v))), `${m.k}'s light stands at its place, not at ${one[at].dot}: ${one[at].why.slice(0, 40)}`);
  });
  b.must(one.every((l) => l.tr > 40), "each measure has a track");
  const marks = await page.evaluate(() => [...document.querySelectorAll("#scPeek .sc-pl:not(.sc-rest) .sc-p")].flatMap((p) => {
    const box = p.getBoundingClientRect(), of = (e) => (e && !e.hidden ? e.getBoundingClientRect() : null), dot = of(p.querySelector(".dt")), bar = of(p.querySelector(".md")), words = document.createRange(), n = p.querySelector(".n"), pen = document.createElement("canvas").getContext("2d");
    words.selectNodeContents(n);
    pen.font = getComputedStyle(n).font;
    const w = words.getBoundingClientRect(), m = pen.measureText(n.textContent), base = w.bottom - m.fontBoundingBoxDescent + m.actualBoundingBoxDescent, out = [];
    if (dot && (dot.left < box.left - 0.1 || dot.right > box.right + 0.1)) out.push(`${n.textContent}: its light is cut at the end of the track`);
    for (const [r, what] of [[dot, "light"], [bar, "set's bar"]]) if (r && r.left < w.right && r.right > w.left && r.top < base && r.bottom > w.top) out.push(`${n.textContent}: the ${what} runs into the words`);
    return out;
  }));
  b.same(marks, [], "every light is whole and no mark lies on a measure's name");
  await until(page, () => !/Loading/.test(document.querySelector("#scPeek .sc-pm").textContent), null, "the related names", b.bad);
  const kin = await page.evaluate(() => [...document.querySelectorAll(".sc-kb")].map((k) => [k.firstChild.textContent, k.lastChild.textContent]));
  const at = WORLD.rel.t.indexOf(t), mine = new Map();
  WORLD.rel.p.forEach((l, a) => { for (let q = 0; q < l.length; q += 2) { const c = l[q], r = l[q + 1]; if (a === at || c === at) { const other = a === at ? c : a; if (!mine.has(other) || a === at) mine.set(other, Math.max(r, mine.get(other) || 0)); } } });
  b.must(kin.length === Math.min(4, mine.size) && kin.every(([k]) => mine.has(WORLD.rel.t.indexOf(k))), `the strongest related names, not ${kin}`);
  b.must(kin.every(([, r], q) => !q || Number(r) <= Number(kin[q - 1][1])), "strongest first");
  b.same(await page.evaluate(() => document.querySelector("#scPeek .sc-do a").getAttribute("href")), "/flows/ticker/?t=" + t, "Open goes to the name's page");
  const bare = want.findIndex((x, q) => q > 3 && ["im30", "rd"].every((k) => TRUTH.cells[k][U.t.indexOf(x)] === null)), REASONS = { im30: "the feed gave no value", rd: "no dated report on record" };
  if (b.must(bare > 3, "the test world holds a name that lacks two figures")) {
    await page.focus("#scT");
    for (let q = 3; q < bare; q++) await page.keyboard.press("ArrowDown");
    await quiet(page);
    const two = await lines();
    b.same((await stateOf(page)).peek, want[bare], "a name that lacks two figures");
    for (const [k, reason] of Object.entries(REASONS)) { const l = two[OPEN.findIndex((m) => m.k === k)]; b.same([l.v, l.gone, l.dot, l.why.toLowerCase().startsWith(reason), l.said], [DASH, true, null, true, ", " + reason], `its ${k} is a dash with the reason`); }
  }
  const undated = want.findIndex((x, q) => q > Math.max(3, bare) && TRUTH.cells.ed[U.t.indexOf(x)] === null);
  if (b.must(undated > 0, "the test world holds a name with no next report")) {
    await page.focus("#scT");
    for (let q = Math.max(3, bare); q < undated; q++) await page.keyboard.press("ArrowDown");
    await quiet(page);
    const line = (await lines())[OPEN.findIndex((m) => m.k === "ed")], last = TRUTH.cells.rd[U.t.indexOf(want[undated])];
    b.same([line.v, line.said], [DASH, last === null ? ", no report date" : `, no next date yet, reported ${last} sessions ago`], "a missing next report says what is known");
  }
  const out = U.t.find((x) => !want.includes(x));
  await page.fill("#scQ", out);
  await page.keyboard.press("Enter");
  await until(page, (x) => document.getElementById("scPkT").textContent === x, out, "a name outside the set", b.bad);
  const lost = await page.evaluate(() => (document.querySelector(".sc-lost") || {}).textContent || ""), j = U.t.indexOf(out);
  b.same(lost, "Fails " + filtersOf(filter).filter((_, q) => !sets[q].has(j)).map(printFilter).join("; "), "a name outside the set says which filters it fails");
}

export const outUndated = (text) => { const list = filtersOf(text), { others, sets } = answer(TRUTH, list), j = list.findIndex((f) => f.k === "ed"); return others[j].filter((i) => !sets[j].has(i) && TRUTH.cells.ed[i] === null).length; };
const spread = (t) => { let v = 2166136261; for (const c of t) v = Math.imul(v ^ c.charCodeAt(0), 16777619); return ((v >>> 0) % 1000) / 1000 - 0.5; };
const lightsOf = (page, spots) => page.evaluate((list) => { const c = document.getElementById("scMapC"), g = c.getContext("2d"), d = c.width / c.getBoundingClientRect().width; return list.map(([px, py]) => { const im = g.getImageData(Math.round((px - 1.5) * d), Math.round((py - 1.5) * d), Math.max(1, Math.round(3 * d)), Math.max(1, Math.round(3 * d))).data; let top = 0; for (let i = 3; i < im.length; i += 4) top = Math.max(top, im[i]); return top; }); }, spots);

async function scatter(browser, o) {
  const b = book(), text = "IV percentile under 60", s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s;
  if (!(await until(page, () => document.getElementById("scMapC") && document.getElementById("scMapC").width > 300, null, "the scatter at rest, with nothing pressed", b.bad))) return finish(b, s);
  await quiet(page);
  const about = () => page.evaluate(() => { const c = document.getElementById("scMapC"), r = c.getBoundingClientRect(); return { label: c.getAttribute("aria-label"), box: [r.left, r.top, r.width, r.height], said: document.querySelector(".sc-ms-n").textContent }; });
  const seen = (list) => list.filter((i) => TRUTH.cells.vrp[i] !== null && TRUTH.cells.ivp[i] !== null), all = seen(U.t.map((_, i) => i)), pass = answer(TRUTH, filtersOf(text)).pass, both = seen(pass);
  let a = await about();
  const [L, T, W, H] = a.box, cx = ENGINE.columnOf(S, "ivp"), cy = ENGINE.columnOf(S, "vrp"), at = (k, i) => TRUTH.cells[k][i] + 0.7 * spread(U.t[i] + k);
  const spot = (i) => [50 + placeOf(cx.axis, at("ivp", i)) * (W - 64), 22 + (1 - placeOf(cy.axis, at("vrp", i))) * (H - 46)];
  b.must(a.label.startsWith(`${all.length} names, IV percentile along the foot and IV less realised up the side.`), `the picture is described: ${a.label.slice(0, 90)}`);
  b.must(a.box[1] + a.box[3] / 2 < 450 && a.box[2] > 400, "and stands at the top of the right pane");
  const calm = await lightsOf(page, all.map(spot));
  b.must(calm.filter((v) => v > 60).length > all.length * 0.98, `each name is a light at its two values: ${calm.filter((v) => v > 60).length} of ${all.length}`);
  await go(page, text);
  await counted(page, pass.length, b.bad);
  await quiet(page);
  a = await about();
  const rank = (k) => { const v = both.map((i) => TRUTH.cells[k][i]); return v.map((x) => v.filter((y) => y < x).length + (v.filter((y) => y === x).length + 1) / 2); };
  const x = rank("ivp"), y = rank("vrp"), m = (both.length + 1) / 2, dot = (p, q) => p.reduce((c, v, i) => c + (v - m) * (q[i] - m), 0), rho = dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y));
  const told = (Math.round(Math.abs(rho) * 100) / 100).toFixed(2), sign = told === "0.00" ? "" : rho < 0 ? MINUS : "+";
  b.must(a.label.includes(` Rank correlation ${sign}${told}, ${both.length} names.`), `the rank correlation is ${sign}${told}, not ${a.label}`);
  const menus = await page.evaluate(() => [...document.querySelectorAll(".sc-sl")].map((e) => { const s = e.querySelector("select"), c = getComputedStyle(s); return [e.querySelectorAll("svg").length, c.backgroundImage.split("gradient(").length - 1, Math.round(s.getBoundingClientRect().width - s.clientWidth)]; }));
  b.same(menus, [[0, 2, 0], [0, 2, 0]], "each axis menu carries one arrow, the kit's own");
  const far = (i, list) => { const [p, q] = spot(i); return list.every((j) => { const [r, v] = spot(j); return Math.hypot(p - r, q - v) > 16; }); }, dim = all.filter((i) => !pass.includes(i));
  const on = await lightsOf(page, both.filter((i) => far(i, dim)).slice(0, 40).map(spot)), offs = await lightsOf(page, dim.filter((i) => far(i, both)).slice(0, 40).map(spot)), mean = (l) => l.reduce((p, v) => p + v, 0) / l.length;
  b.must(on.length > 5 && offs.length > 5 && mean(on) > 1.6 * mean(offs), `a filter lights the names that pass and dims the rest: ${mean(on).toFixed(0)} over ${mean(offs).toFixed(0)}`);
  await go(page, "RSI over 0");
  await counted(page, namesOf("RSI over 0").length, b.bad);
  const h = await hostOf(page, "ivp"), before = await lightsOf(page, all.slice(0, 60).map(spot));
  await page.mouse.move(h.x + h.w * 0.02, h.y + 14);
  await quiet(page);
  const bar = await lightsOf(page, all.slice(0, 60).map(spot)), dims = bar.filter((v, i) => v < before[i] - 30).length;
  b.must(dims > 20, `a pointer on a bar lights its names in the scatter and dims the rest: ${dims} of 60 dimmed`);
  await page.mouse.move(L + 50 + (W - 64) * 0.3, T + 22 + (H - 46) * 0.25);
  await page.mouse.down();
  await page.mouse.move(L + 50 + (W - 64) * 0.6, T + 22 + (H - 46) * 0.6, { steps: 4 });
  await page.mouse.move(L + 50 + (W - 64) * 0.7, T + 22 + (H - 46) * 0.75, { steps: 4 });
  await page.mouse.up();
  await quiet(page);
  const st = await stateOf(page), box = filtersOf(st.chips.map((c) => c.text).join(", ")).filter((g) => g.k !== "rsi");
  b.same(box.map((g) => g.k).sort(), ["ivp", "vrp"], "a box filters both measures");
  b.same(st.count, `${namesOf(st.chips.map((c) => c.text).join(", ")).length} of ${N} names`, "and the count is the box's");
  const iv = box.find((g) => g.k === "ivp"), pr = box.find((g) => g.k === "vrp"), near = (g, col, lo, hi, u) => Math.abs(placeOf(col.axis, g.lo * u) - lo) < 0.035 && Math.abs(placeOf(col.axis, g.hi * u) - hi) < 0.035;
  b.must(iv && pr && near(iv, cx, 0.3, 0.7, 1) && near(pr, cy, 0.25, 0.75, 10), "with the limits the box was drawn to");
  const lone = both.concat(all).find((i) => namesOf(st.chips.map((c) => c.text).join(", ")).includes(U.t[i]) && far(i, all.filter((j) => j !== i)));
  if (b.must(lone !== undefined, "the box holds a light that stands alone")) {
    const [p, q] = spot(lone);
    await page.mouse.move(L + p, T + q);
    await quiet(page);
    b.same((await about()).said, `${U.t[lone]} ${said("vrp", TRUTH.cells.vrp[lone])}, ${said("ivp", TRUTH.cells.ivp[lone])}`, "a pointer on a light reads it in the title's own line");
    await page.mouse.down();
    await page.mouse.up();
    await quiet(page);
    b.same((await stateOf(page)).peek, U.t[lone], "a press opens its quick look under it");
  }
  await page.selectOption("#scAxX", "si");
  await quiet(page);
  b.must((await about()).label.includes("Short interest along the foot"), "an axis can be changed");
  b.must(/x=si&y=vrp/.test((await stateOf(page)).hash), "and the address holds the axes");
  await page.selectOption("#scAxY", "si");
  await quiet(page);
  b.must((await about()).label.includes("IV less realised along the foot and Short interest up the side"), "naming the other axis's measure turns the picture round, never a measure against itself");
  await page.selectOption("#scAxY", "ivp");
  await page.selectOption("#scAxX", "vrp");
  await page.selectOption("#scAxX", "ivp");
  await quiet(page);
  b.must(!/x=/.test((await stateOf(page)).hash), "the two it opens on need no words in the address");
  await page.mouse.dblclick(L + 50 + (W - 64) * 0.5, T + 22 + (H - 46) * 0.04);
  await quiet(page);
  b.same((await stateOf(page)).chips.map((c) => c.text), ["RSI over 0"], "a double click clears both");
  await finish(b, s);
  const n = await openScreen(browser, { ...o, world: WORLD, size: [1024, 768] }), two = n.page;
  b.must(await two.evaluate(() => document.getElementById("scMapP").hidden && document.getElementById("scMap").offsetWidth > 0), "a narrower screen keeps it behind a button");
  await two.click("#scMap");
  await until(two, () => document.getElementById("scMapC") && document.getElementById("scMapC").width > 300, null, "the scatter over the names", b.bad);
  b.same([(await stateOf(two)).hash, await two.getAttribute("#scMap", "aria-pressed")], ["#map=1", "true"], "which a link carries");
  await two.reload();
  await until(two, () => document.getElementById("scMapC") && document.getElementById("scMapC").width > 300, null, "the scatter a link asks for", b.bad);
  await two.click("#scMap");
  await quiet(two);
  b.must(await two.evaluate(() => document.getElementById("scMapP").hidden) && !/map=/.test((await stateOf(two)).hash), "the button puts it away");
  return finish(b, n);
}

async function menus(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK, env: { FLOWS_MEMBER_STATE: "on" }, hash: "q=Energy&sort=si:-1" }), { page } = s;
  const clip = await s.ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "https://screen.test" }).then(() => true, () => false);
  const open2 = () => page.evaluate(() => { const p = document.getElementById("fxPop"); return Boolean(p) && p.matches(":popover-open"); });
  const rows = () => page.evaluate(() => [...document.querySelectorAll("#fxPop .sc-row")].map((r) => [r.querySelector("b").textContent, r.querySelector("em") ? r.querySelector("em").textContent : null]));
  const held = () => page.evaluate(() => navigator.clipboard.readText());
  await page.click("#scNamed");
  await quiet(page);
  b.same(await rows(), NAMED_SCREENS.map((x) => [x.name, String(namesOf(x.q).length)]), "Screens lists each named screen with its count");
  await page.click("#scNamed");
  await quiet(page);
  b.same(await open2(), false, "its button closes it again");
  await page.click("#scNamed");
  await page.click("#fxPop .sc-row >> nth=5");
  await counted(page, namesOf(NAMED_SCREENS[5].q).length, b.bad, "the named screen that was picked");
  b.same((await stateOf(page)).chips.map((c) => c.text), filtersOf(NAMED_SCREENS[5].q).map(printFilter), "and its words are the filters");
  b.must(!(await open2()), "and the menu is away");
  await page.goBack();
  await counted(page, namesOf("Energy").length, b.bad, "the screen before it");
  const copy = async (at) => { await page.click("#scCopy"); await page.click(`#fxPop .sc-row >> nth=${at}`); await quiet(page); return held(); };
  if (clip) {
    b.same(await copy(0), await page.evaluate(() => location.href), "Export copies the address");
    b.same((await stateOf(page)).said, "The link is copied.", "and says so");
    b.same(await copy(1), namesOf("Energy", [{ k: "si", d: -1 }]).join(", "), "the tickers in the table's order");
    b.same(await copy(2), "Energy", "and the question in words");
  }
  await page.click("#scCopy");
  await quiet(page);
  b.same((await rows()).map((r) => r[0]).slice(-2), ["Add these to My list", "Save a file"], "a set can be kept in My list or saved");
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: patience.ms }).catch(() => null), page.click("#fxPop .sc-row >> nth=-1")]);
  if (b.must(file, "Save a file saves one")) {
    const saved = await file.createReadStream().then((r) => new Promise((done, bad) => { const all = []; r.on("data", (d) => all.push(d)).on("end", () => done(Buffer.concat(all).toString("utf8"))).on("error", bad); })), lines = saved.replace(/^\ufeff/, "").split("\r\n"), list = namesOf("Energy", [{ k: "si", d: -1 }]);
    b.must(/^Ticker,/.test(lines[0]) && !/Price|Close|IV|Market cap/i.test(lines[0]), `it holds the tickers and the site's own measures alone: ${lines[0]}`);
    b.same(lines.slice(1, 4).map((l) => l.split(",")[0]), list.slice(0, 3), "in the table's order");
  }
  await page.click(".sc-id .ui-info");
  await quiet(page);
  b.must((await open2()) && (await page.evaluate(() => document.getElementById("fxPop").textContent)).includes("Grey is every name"), "the info button says how to read it");
  await page.keyboard.press("Escape");
  await quiet(page);
  b.must(!(await open2()) && /^ui-info/.test((await stateOf(page)).focus), "Escape closes it and gives the focus back");
  return finish(b, s);
}

async function phone(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: PHONE, touch: true }), { page } = s, cdp = await s.ctx.newCDPSession(page);
  const finger = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const drag = async (from, to, end = true) => { await finger("touchStart", ...from); for (let i = 1; i <= 8; i++) { await finger("touchMove", from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await page.waitForTimeout(12); } if (end) await finger("touchEnd"); };
  const rows = await rowsOf(page), st = await stateOf(page);
  b.same([...new Set(rows.slice(0, 5).map((r) => r.tall))], [52], "a row is 52 px tall");
  b.same(st.heads.map((h) => h.k), ["t", "mcap", "chg"], "a row holds the name, the sort measure and the change");
  b.must(rows.slice(0, 5).every((r) => r.nm && r.cells.mcap && r.cells.chg), "with its company under the ticker");
  b.must(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), "nothing scrolls but the list");
  b.same(await page.evaluate(() => { const c = document.getElementById("scChips").getBoundingClientRect(); return [...document.querySelectorAll(".sc-pill")].filter((p) => { const r = p.getBoundingClientRect(); return r.right <= innerWidth && r.top >= c.top; }).length > 0 && [...document.querySelectorAll("#sc p")].filter((p) => p.offsetWidth && /Drag across/.test(p.textContent)).length === 0; }), true, "the first screen offers named screens, not a word about dragging");
  const small = await page.evaluate(() => [...document.querySelectorAll("#sc button, #sc a, #sc [role=slider]")].filter((e) => e.offsetWidth && !e.closest("dialog") && !e.closest("td") && !e.closest(".sc-rail")).map((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || x > innerWidth || y > innerHeight) return null; let up = 0, down = 0; while (up < 22 && e.contains(document.elementFromPoint(x, y - up - 1))) up++; while (down < 22 && e.contains(document.elementFromPoint(x, y + down + 1))) down++; return up + down < 40 ? `${e.id || e.className} ${up + down}` : null; }).filter(Boolean));
  b.same(small, [], "every control is tall enough for a thumb");
  await page.tap("#scSort");
  await page.waitForSelector(".sc-menu .sc-row", { timeout: patience.ms });
  await page.locator(".sc-row", { hasText: "Short interest" }).tap();
  await quiet(page);
  b.same((await stateOf(page)).heads.map((h) => h.k), ["t", "si", "chg"], "Sort changes the measure a row shows");
  await page.waitForTimeout(400);
  await page.tap("#scSort");
  await page.waitForSelector(".sc-menu .sc-row", { timeout: patience.ms });
  await page.locator(".sc-row", { has: page.locator("b", { hasText: /^Price$/ }) }).tap();
  await quiet(page);
  b.same([(await stateOf(page)).heads.map((h) => h.k), (await rowsOf(page))[0].t], [["t", "px", "chg"], namesOf("", [{ k: "px", d: -1 }])[0]], "sorted by price, a row shows the price");
  await page.goBack();
  await quiet(page);
  b.same((await rowsOf(page)).slice(0, 8).map((r) => r.t), namesOf("", [{ k: "si", d: -1 }]).slice(0, 8), "and the order");
  await page.waitForTimeout(400);
  const long = await page.evaluate(() => history.length);
  await page.tap("#scMeas");
  await quiet(page);
  const h = await hostOf(page, "chg");
  await drag([h.x + 4, h.y + 18], [h.x + h.w * 0.5, h.y + 20], false);
  await quiet(page);
  const mid = await page.evaluate(() => [document.getElementById("scSheet").open, document.getElementById("scSheetC").textContent]), now = await stateOf(page);
  b.must(mid[0] && now.chips.length === 1 && filtersOf(now.chips[0].text)[0].lo !== null, "a thumb drags a handle");
  if (now.chips.length) b.same(mid[1], `${namesOf(now.chips[0].text).length} of ${N} names`, "the sheet's count follows while the thumb is down");
  b.same(now.hash, "#sort=si:-1&cols=si", "the address waits for the thumb to lift");
  await finger("touchEnd");
  await quiet(page);
  b.must(/q=Up at least/.test((await stateOf(page)).hash), "then holds it");
  const wide = await page.evaluate(() => { const t = document.querySelector('.sc-m[data-k="chg"] .sc-th').getBoundingClientRect(); return [t.width, t.height]; });
  b.must(wide[0] >= 44 && wide[1] >= 44, `a handle is ${wide.map(Math.round)} px, not a thumb wide`);
  b.must(await page.evaluate(() => Boolean(document.querySelector("#scSheet .sc-on button"))), "the sheet carries the same switch of prices");
  await page.goBack();
  await until(page, () => !document.getElementById("scSheet").open, null, "Back closing the sheet", b.bad);
  await quiet(page);
  const back = await stateOf(page);
  b.same([back.chips.length, /q=Up at least/.test(back.hash), s.left], [1, true, []], "and keeping what was set in it, on the same page");
  b.same((await page.evaluate(() => history.length)) - long, 0, "as one step of history, in the place of the step undone before it");
  b.must(await page.evaluate(() => document.getElementById("scRail").contains(document.getElementById("scMs"))), "and the histograms go home");
  await page.waitForTimeout(600);
  await page.tap("#scMeas");
  await until(page, () => document.getElementById("scSheet").open, null, "the sheet opening a second time", b.bad);
  await page.waitForTimeout(400);
  const grip = await page.evaluate(() => { const r = document.querySelector("#scSheet .sc-sh").getBoundingClientRect(); return [r.left + 60, r.top + r.height / 2]; });
  await page.evaluate(() => { const at = performance.now(), log = (window.__heard = []); for (const k of ["pointerdown", "pointerup", "pointercancel", "click", "close", "popstate"]) addEventListener(k, (e) => log.push([Math.round(performance.now() - at), k, e.target.id || String(e.target.className || "") || e.target.tagName || "page", document.getElementById("scSheet").open].join(" ")), true); });
  await drag(grip, [grip[0], grip[1] + 240]);
  await until(page, () => !document.getElementById("scSheet").open, null, "a pull closes the sheet", b.bad);
  await until(page, () => window.__heard.some((x) => / popstate /.test(x)), null, "and takes its own step of history back", b.bad);
  await page.waitForTimeout(100);
  await quiet(page);
  await page.locator('#scRows tr[aria-rowindex="3"]').tap();
  await quiet(page);
  const p = await stateOf(page);
  b.same([p.sheet, p.peek], [true, namesOf(now.chips[0].text, [{ k: "si", d: -1 }])[1]], "a tap on a row peeks at it" + (p.sheet ? "" : `, and the page heard ${JSON.stringify(await page.evaluate(() => window.__heard))}`));
  b.same(s.left, [], "without leaving the page");
  const kin = page.locator("#scSheet .sc-do .sc-link", { hasText: "Names that move with it" });
  b.same(await page.evaluate(() => [...document.querySelectorAll("#scSheet .sc-do :is(a, button), #scSheet .sc-kb")].filter((e) => e.offsetWidth && e.getBoundingClientRect().height < 44).map((e) => `${e.textContent} ${Math.round(e.getBoundingClientRect().height)}`)), [], "every way on from a name's quick look is a thumb tall");
  if (await kin.count()) {
    await kin.tap();
    await quiet(page);
    const added = await page.evaluate(() => [document.getElementById("scSheetC").textContent, document.querySelectorAll(".sc-chip").length]);
    b.same(added, ["", 2], "a filter added from the sheet prints no count over the price");
  }
  await page.tap("#scSheetX");
  await quiet(page);
  b.same((await stateOf(page)).sheet, false, "the cross closes it");
  await finish(b, s);
  const next = await openScreen(browser, { ...o, world: WORLD, size: PHONE, touch: true, hash: "q=IV+percentile+under+60,+Energy" }), two = next.page;
  const after = async (what) => { await what.tap(); await quiet(two); const v = await stateOf(two); return [v.chips.length, v.focus === "scQ"]; };
  b.same([await after(two.locator(".sc-chip .sc-cx").first()), await after(two.locator(".sc-chip .sc-cx").first())], [[1, false], [0, false]], "removing a filter opens no keyboard");
  const second = two.locator(".sc-pill").nth(1), promised = await second.locator("small").textContent();
  await second.tap();
  await quiet(two);
  b.same((await stateOf(two)).count, `${promised} of ${N} names`, "a tap opens the screen under the thumb, with the count it promised");
  b.same(await after(two.locator(".sc-clear")), [0, false], "nor does Clear open one");
  await two.tap("#scMap");
  await until(two, () => document.querySelectorAll(".sc-sl small").length === 2, null, "the scatter's menus", b.bad);
  b.same(await two.evaluate(() => [...document.querySelectorAll(".sc-sl")].map((e) => { const l = e.querySelector("small"), a = l.getBoundingClientRect(), c = e.getBoundingClientRect(); return [l.textContent, a.width > 0 && a.top >= c.top && a.bottom < c.top + c.height * 0.55, e.querySelector("select").id]; })), [["Up", true, "scAxY"], ["Across", true, "scAxX"]], "each menu of the scatter says which way it runs");
  b.same(await two.evaluate(() => [...document.querySelectorAll(".sc-sl select")].filter((e) => { const c = getComputedStyle(e), pad = parseFloat(c.paddingTop), mid = pad + (e.clientHeight - pad) / 2, at = c.backgroundPositionY.split(",").map((y) => (/%$/.test(y.trim()) ? ((e.clientHeight - 4) * parseFloat(y)) / 100 : parseFloat(y)) + 2); return at.some((y) => Math.abs(y - mid) > 1.5); }).map((e) => e.id)), [], "and its arrow stands on the line of its words");
  const asked2 = await openScreen(browser, { ...o, world: WORLD, size: PHONE, touch: true, hash: FILTERED });
  await until(asked2.page, () => !document.getElementById("scSince").hidden, null, "the line on who came and who left, on a phone", b.bad);
  b.same(await asked2.page.evaluate(() => ["#sc .sc-id .ui-info", "#scSince"].map((q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return r.width >= 40 && r.height >= 44 && [0.2, 0.5, 0.8].every((k) => e.contains(document.elementFromPoint(r.left + r.width * k, r.top + r.height / 2))); })), [true, true], "with a question standing, the help and the line on who left can both be pressed");
  await finish(b, asked2);
  return finish(b, next);
}

const WORDY = (() => {
  const like = ["ALL", "A", "BE", "HAS", "ARE", "IT", "ON"], to = new Map(like.map((t, i) => [U.t[i * 3 + 1], t])), change = (list) => list.map((t) => to.get(t) || t);
  return { ...WORLD, u: { ...WORLD.u, t: change(WORLD.u.t) }, rel: { ...WORLD.rel, t: change(WORLD.rel.t) }, names: { ...WORLD.names, t: change(WORLD.names.t) }, x: { ...WORLD.x, t: change(WORLD.x.t) }, prev: { ...WORLD.prev, t: change(WORLD.prev.t) }, like: like.filter((t) => change(WORLD.rel.t).includes(t)) };
})();

async function doors(browser, o) {
  const b = book(), text = "IV percentile under 60, Energy or Technology", want = `${namesOf(text).length} of ${N} names`, hash = "q=" + encodeURIComponent(text);
  let release = null;
  const early = await openScreen(browser, { ...o, world: WORLD, size: DESK, wait: false, answers: { "/api/flows/universe": () => new Promise((done) => { release = () => done({ contentType: "application/json", body: JSON.stringify(WORLD.u) }); }) } }), one = early.page;
  await one.waitForSelector("#scQ");
  await one.focus("#scQ");
  await one.keyboard.type("iv percentile under 60, energy or tech");
  await one.click("#scCount");
  await one.focus("#scQ");
  for (let i = 0; i < 50 && !release; i++) await one.waitForTimeout(100);
  release();
  await counted(one, namesOf(text).length, b.bad, "the names of words typed while the page loaded");
  b.same([(await stateOf(one)).words, (await stateOf(one)).chips.map((c) => c.draft)], ["", [false, false]], "left behind while the page loads, they are entered as they are on a loaded one");
  await finish(b, early);

  const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash }), { page } = s, whole = async (m) => { await quiet(page); const st = await stateOf(page), said2 = printQuery(filtersOf(st.chips.filter((c) => !c.draft).map((c) => c.text).join(", "))); b.same([st.hash, st.count], [said2 ? "#q=" + said2 : "", said2 ? `${namesOf(said2).length} of ${N} names` : `${N} names`], m); return st; };
  await page.click(".sc-chip .sc-ct");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await page.click("#scStamp");
  b.same((await whole("a chip emptied and left: the address and the count say what the screen shows")).chips.length, 1, "and the filter is gone");
  await go(page, text);
  await counted(page, namesOf(text).length, b.bad);
  await page.focus("#scQ");
  await page.keyboard.type("rsi over 50");
  await quiet(page);
  await page.click("#scQx");
  b.same((await whole("the cross in the box drops the words")).words, "", "and nothing of them is kept");
  await page.keyboard.type("rsi over 50");
  await quiet(page);
  await page.click('.sc-chip[data-id="ivp"] .sc-cx');
  b.same((await whole("a chip's cross works at the first press, with words still in the box")).chips.map((c) => c.text), ["Energy or Technology", "RSI over 50"], "and the words are kept");
  await page.focus("#scQ");
  await page.keyboard.type("price over 20");
  await page.click("#scStamp");
  b.same((await whole("words left behind become filters")).chips.length, 3, "one more");
  for (const k of ["rsi", "erq", "si"]) await page.click(`.sc-m[data-k="${k}"] .sc-mn`);
  await quiet(page);
  b.must(/sort=si:-1&cols=rsi,erq,si/.test((await stateOf(page)).hash), "measures sorted by are pinned as columns");
  await page.locator("#scNamed").click();
  await page.click("#fxPop .sc-row >> nth=2");
  await quiet(page);
  b.must(!/cols=/.test((await stateOf(page)).hash), "a named screen starts with its own columns");
  await page.click(".sc-clear");
  await quiet(page);
  b.same((await stateOf(page)).hash, "", "and Clear leaves no filter, no sort and no column behind");
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("no")) } }); });
  await page.click("#scCopy");
  await page.click("#fxPop .sc-row >> nth=0");
  await until(page, () => /refused to copy/.test(document.getElementById("scSaid").textContent), null, "the word that the browser refused to copy", b.bad);
  b.same(await page.evaluate(() => document.getElementById("scCopy").hasAttribute("data-done")), false, "and the button does not say it is done");
  await page.evaluate(() => { document.getElementById("scRows").scrollTop = 1400; });
  await quiet(page);
  await page.locator('#scRows tr[aria-rowindex="60"] .c-m').first().click();
  await quiet(page);
  const at = await page.evaluate(() => [document.getElementById("scRows").scrollTop, document.getElementById("scPkT").textContent]);
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/flows\/ticker\//, { timeout: patience.ms }).catch(() => null);
  await page.goBack();
  await until(page, (t) => (document.getElementById("scPkT") || {}).textContent === t, at[1], "the name in focus after Back", b.bad);
  b.same(await page.evaluate(() => document.getElementById("scRows").scrollTop), at[0], "and the list stands where it stood");
  await finish(b, s, { silent: true });

  b.must(WORDY.like.length > 3, "the test world holds names that are words");
  const w = await openScreen(browser, { ...o, world: WORDY, size: DESK }), three = w.page;
  for (const t of WORDY.like.slice(0, 4)) {
    await three.focus("#scQ");
    await three.keyboard.type(t.toLowerCase());
    await quiet(three);
    await three.keyboard.press("Enter");
    await until(three, (x) => (document.getElementById("scPkT") || {}).textContent === x, t, `the quick look of ${t}`, b.bad);
  }
  await go(three, `Moves with ${WORDY.like[0]}`);
  await until(three, () => document.querySelectorAll(".sc-chip").length === 1, null, "the filter on a name that is a word", b.bad);
  await three.reload();
  await until(three, () => document.querySelectorAll(".sc-chip").length === 1, null, "the same after a reload", b.bad);
  b.same([(await stateOf(three)).words, (await stateOf(three)).hash], ["", `#q=Moves with ${WORDY.like[0]}`], "a link that names it is read whole");
  await finish(b, w);

  const odd = await openScreen(browser, { ...o, world: WORLD, size: [1024, 768], hash: "x=sma50&y=ivp&map=1" }), four = odd.page;
  await until(four, () => document.getElementById("scMapC") && document.getElementById("scMapC").width > 300, null, "the scatter of a link", b.bad);
  b.same(await four.evaluate(() => [document.getElementById("scAxX").value, document.getElementById("scAxY").value]), ["ivp", "vrp"], "a link to a measure not published tonight opens the two the picture starts with");
  await four.click("#scCount");
  await quiet(four);
  const pane = await four.evaluate(() => [document.getElementById("scSheet").open, document.getElementById("scPkT").textContent]);
  b.must(pane[0] && pane[1].length > 0, `where the pane is away the count opens it: ${pane}`);
  await finish(b, odd);
  const down = await openScreen(browser, { ...o, world: WORLD, size: [1024, 768], answers: { "/api/flows/universe": () => J({}, 503) } });
  await down.page.click("#scMap");
  await down.page.click("#scSort", { force: true, timeout: 800 }).catch(() => null);
  await quiet(down.page);
  return finish(b, down);
}

const J = (body, status = 200, headers = {}) => ({ status, contentType: "application/json", headers, body: JSON.stringify(body) });

async function nearby(browser, o, { sizes = [[1440, 820], [1024, 768], PHONE, WIDE] } = {}) {
  const b = book();
  for (const size of sizes) for (const q of ["Report within 5 sessions, IV percentile under 50", "Energy, RSI over 95"]) {
    const hand = size[0] < 900, s = await openScreen(browser, { ...o, size, touch: hand, hash: "q=" + encodeURIComponent(q) }), { page } = s, name = `${size.join("x")}, ${q}`, many = namesOf(q).length;
    await until(page, () => { const e = document.querySelector(".sc-near"); return e && !e.hidden && e.querySelector("tbody tr:not([hidden]) td").textContent; }, null, `${name}: the names one filter short`, b.bad);
    await quiet(page);
    const got = await page.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, h: r.height }; }, near = document.querySelector(".sc-near"), rows = [...near.querySelectorAll("tbody tr:not([hidden])")], list = [...document.querySelectorAll("#scRows tr")].filter((r) => r._i >= 0), none = document.getElementById("scNone"), probe = document.createElement("i");
      probe.style.color = "var(--warn)";
      near.append(probe);
      const warn = getComputedStyle(probe).color, short = rows.map((r) => r.querySelector("[data-miss]") || r.querySelector(".sc-co"));
      probe.remove();
      return {
        rows: rows.map(box), head: box(near.querySelector("h2")), panel: box(document.getElementById("scMain")), last: list.length ? Math.max(...list.map((r) => box(r).b)) : null, none: none.hidden ? null : box(none), words: none.hidden ? null : Math.max(...[...none.children].map((e) => box(e).b)),
        cells: [...rows[0].children].map((e) => [box(e).x, box(e).r]), heads: [...document.querySelectorAll("#scHead th")].map((e) => [box(e).x, box(e).r]), warned: short.every((e) => e && getComputedStyle(e).color === warn), plain: rows.every((r) => [...r.querySelectorAll("td.c-m:not([data-miss])")].every((e) => getComputedStyle(e).color !== warn)),
      };
    });
    b.must(got.rows.length >= 2 && got.rows.every((r, i) => !i || Math.abs(r.y - got.rows[i - 1].b) < 0.6) && got.rows.every((r) => r.h > 27 && r.b <= got.panel.b + 0.6), `${name}: they stand row under row inside the panel`);
    b.must(got.head.y >= (many ? got.last : got.words) - 0.6 && got.head.b <= got.rows[0].y + 0.6 && (many ? got.none === null : got.none.b <= got.head.y + 0.6), `${name}: under their heading, which stands clear of what is above it: ${JSON.stringify([got.last, got.none, got.head])}`);
    b.must(got.cells.length === got.heads.length && got.cells.every(([x, r], i) => Math.abs(x - got.heads[i][0]) < 1 && Math.abs(r - got.heads[i][1]) < 1), `${name}: in the columns of the list`);
    b.must(got.warned && got.plain, `${name}: with the figure that misses, and no other, in amber`);
    await finish(b, s);
  }
  return b;
}

async function states(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name);
  const say = async (answers, extra = {}) => { const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, answers, ...extra }); await quiet(s.page); return s; };
  const none = (page) => page.evaluate(() => [document.getElementById("sc").dataset.state, document.getElementById("scNone").innerText.replace(/\s+/g, " ").trim(), document.getElementById("scNone").hidden]);
  const probe = WORLD.rel.t[3], only = `${namesOf("Energy").length} of ${N} names`;
  if (wants("pending")) {
    const s = await say({ "/api/flows/universe": () => J({ status: "pending" }) });
    b.same(await none(s.page), ["pending", "The nightly universe has not been written yet.", false], "a night not written yet says so");
    await finish(b, s);
  }
  if (wants("failed")) {
    const s = await say({ "/api/flows/universe": (u, n) => (n === 1 ? J({}, 503) : null) || J(WORLD.u) });
    b.same(await none(s.page), ["failed", "The nightly universe did not load. Retry", false], "a failed read says so and offers another");
    if (await s.page.locator("#scNone button").count()) await s.page.click("#scNone button");
    await counted(s.page, N, b.bad, "the names after Retry");
    await finish(b, s);
  }
  if (wants("empty")) {
    const s = await say({ "/api/flows/universe": () => J({ v: 1, status: "unavailable", n: 0, t: [], sectors: [], sec: [], units: {}, cols: {}, counts: {} }) });
    b.same((await none(s.page))[1], "The nightly universe holds no names.", "an empty universe says so");
    await finish(b, s);
  }
  if (wants("relations")) {
    let s = await say({ "/api/flows/relations": (u, n) => (n === 1 ? J({}, 503) : J(WORLD.rel)) }, { hash: `q=Moves+with+${probe},+Energy` });
    await until(s.page, () => /Related names did not load/.test(document.getElementById("scSaid").textContent), null, "the word that related names did not load", b.bad);
    const st = await stateOf(s.page);
    b.same(st.chips.map((c) => c.off), [true, false], "a filter whose data did not load is struck out");
    b.same(st.count, only, "and cuts nothing");
    await s.page.focus("#scT");
    await s.page.keyboard.press("ArrowDown");
    await quiet(s.page);
    b.must(await s.page.evaluate(() => /Related names did not load\./.test(document.querySelector("#scPeek .sc-pm").textContent)), "and a name's quick look says so");
    await s.page.click("#scSaid .sc-link");
    const both = `Moves with ${probe}, Energy`;
    await counted(s.page, namesOf(both).length, b.bad, "the names after Retry");
    b.same((await stateOf(s.page)).chips.map((c) => c.off), [false, false], "and the filter stands");
    await finish(b, s);
    s = await say({}, { hash: `q=Moves+with+${probe}` });
    await counted(s.page, namesOf(`Moves with ${probe}`).length, b.bad, "the names that move with one");
    const chip = (await stateOf(s.page)).chips[0].text;
    b.must(chip.includes(probe) && /group|closest/.test(chip), `the filter says what it keeps: ${chip}`);
    await finish(b, s);
  }
  if (wants("shed")) {
    const s = await say({}, { hash: "q=ADX+over+20,+Energy" }), st = await stateOf(s.page);
    b.must(st.chips[0].off && /ADX was not published tonight, so its filter is not applied\./.test(st.said) && st.count === only, `a measure the run shed is struck out with its reason: ${st.said}`);
    await finish(b, s);
  }
  if (wants("unnamed")) {
    const s = await say({ "/api/flows/names": () => J({}, 503) });
    await s.page.waitForFunction(() => !document.querySelector("#scHead .c-nm"), null, { timeout: patience.ms }).catch(() => b.bad.push("the company column stays though no name can be read"));
    await finish(b, s);
  }
  if (wants("nobody")) {
    const empty = "IV percentile under 5, Energy, Up more than 6%, Short interest over 25%", s = await say({}, { hash: "q=" + encodeURIComponent(empty) });
    const ans = answer(TRUTH, filtersOf(empty)), best = Math.max(...ans.others.map((x) => x.length)), got = await none(s.page);
    b.same(ans.pass.length, 0, "the test's own screen is empty");
    b.must(got[1].startsWith("No name passes every filter.") && got[1].endsWith(best ? `, ${best} ${best === 1 ? "does" : "do"}` : "Clear every filter"), `an empty set names the filter that costs most: ${got[1]}`);
    b.same(await s.page.evaluate(() => [...document.querySelectorAll("#scPeek .sc-sm b")].map((x) => Number(x.textContent))), ans.sets.map((x) => x.size), "and the pane says what each leaves alone");
    await finish(b, s);
  }
  return b;
}

const sinceText = (text) => { const c = changed(TRUTH, BEFORE, filtersOf(text)); return c.why ? c : { ...c, line: (c.came.length || c.left.length ? `${c.came.length}\u00a0came\u00a0in, ${c.left.length}\u00a0left since\u00a0Aug\u00a021` : "No change since Aug 21") + (c.blind.length ? `, ${c.blind.length} unknown` : "") }; };

async function since(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name), PREV = "/api/flows/universe-prev";
  if (wants("asked")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s, text = "IV percentile under 40, Up at least 0.5%", want = sinceText(text), named = NAMED_SCREENS.find((x) => x.id === "cheap");
    await page.focus("#scQ");
    await page.keyboard.type(text);
    const began = Date.now();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(700);
    b.same([asked(s, PREV), (await stateOf(page)).since], [0, null], "a screen just opened does not ask for the night before");
    await until(page, () => !document.getElementById("scSince").hidden, null, "the line under the count", b.bad);
    b.must(Date.now() - began >= 1900, "it waits for two seconds of the same question");
    const st = await stateOf(page);
    b.same([st.since, asked(s, PREV)], [want.line, 1], "then says who came and who left, from one read");
    await page.click("#scSince");
    await quiet(page);
    const listed = await page.evaluate(() => { const out = {}; let at = ""; for (const e of document.querySelector("#fxPop .sc-menu").children) { if (e.tagName === "H4") at = e.textContent; else if (e.classList.contains("sc-who")) out[at] = [...e.children].map((x) => x.textContent); } return out; });
    b.same(listed, Object.fromEntries([["Came in", want.came], ["Left", want.left], ["Unknown", want.blind]].filter((x) => x[1].length)), "a press names them");
    b.must(want.came.length > 1 && want.left.length > 1 && want.blind.length > 0, "the two nights differ in every way there is");
    const first = want.came[0];
    await page.click("#fxPop .sc-who button");
    await until(page, (t) => (document.getElementById("scPkT") || {}).textContent === t, first, "the quick look of a name that came in", b.bad);
    await page.click("#scNamed");
    await until(page, () => document.querySelectorAll("#fxPop .sc-row small").length > 8, null, "the changes in the menu", b.bad);
    b.must(await page.evaluate(() => { const p = document.getElementById("fxPop"); return p.scrollHeight <= p.clientHeight + 1; }), "every named screen stands in the menu with its change, and nothing is left to scroll to");
    const told = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#fxPop .sc-row")].map((r) => [r.querySelector("b").textContent, [...r.querySelectorAll("small")].map((x) => x.textContent)])));
    for (const x of NAMED_SCREENS) { const c = sinceText(x.q); b.same(told[x.name], [x.why, ...(c.why ? [] : [c.line])], `${x.name}: its reason and the same line in the menu`); }
    await page.click("#fxPop .sc-row >> nth=0");
    await counted(page, namesOf(named.q).length, b.bad);
    await until(page, (t) => document.getElementById("scSince").textContent === t, sinceText(named.q).line, "the named screen's own line", b.bad);
    await finish(b, s);
  }
  if (wants("missing")) for (const [text, line] of [["Option spread under 10%", "Option spread was not kept on Aug 21"], [`Moves with ${WORLD.rel.t[3]}`, "Names that move together have no read of Aug 21"]]) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=" + encodeURIComponent(text) });
    await until(s.page, () => !document.getElementById("scSince").hidden, null, `a word on ${text}`, b.bad);
    b.same((await stateOf(s.page)).since, line, "a measure missing on either night says so, and no change is made up");
    await finish(b, s);
  }
  if (wants("none")) for (const [why, answer2] of [["was not kept", () => J({}, 404)], ["is the same night", () => J({ ...WORLD.prev, sessionDate: U.sessionDate })]]) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=" + encodeURIComponent(NAMED_SCREENS[0].q), answers: { [PREV]: answer2 } });
    for (let i = 0; i < 40 && !asked(s, PREV); i++) await s.page.waitForTimeout(100);
    await s.page.waitForTimeout(200);
    b.same([asked(s, PREV), (await stateOf(s.page)).since], [1, null], `a night before that ${why} leaves nothing to say`);
    await finish(b, s);
  }
  return b;
}

async function extras(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name), X = "/api/flows/universe-x", text = "Option spread under 8%, Energy or Technology", hash = "q=" + encodeURIComponent(text), only = `${namesOf("Energy or Technology").length} of ${N} names`;
  const late = (page) => page.evaluate(() => [...document.querySelectorAll(".sc-m[data-late]")].map((m) => [m.dataset.k, m.hidden, m.dataset.late]));
  const LATE = MEASURES.filter((m) => m.late).map((m) => m.k).sort();
  if (wants("slow")) {
    let release = null;
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash, late: false, answers: { [X]: () => new Promise((done) => { release = () => done(J(WORLD.x)); }) } }), { page } = s;
    for (let i = 0; i < 50 && !release; i++) await page.waitForTimeout(100);
    const st = await stateOf(page);
    b.same([st.count, st.chips.map((c) => c.off), st.said], [only, [true, false], "Option spread is loading."], "a measure still on its way is struck out and says it is loading");
    b.same((await late(page)).sort(), LATE.map((k) => [k, false, "wait"]), "its room is kept in the rail");
    const stood = await page.evaluate(() => [...document.querySelectorAll(".sc-m")].filter((m) => !m.hidden).map((m) => m.offsetTop));
    release();
    await counted(page, namesOf(text).length, b.bad, "the names once it has come");
    await quiet(page);
    const then = await stateOf(page);
    b.same([then.chips.map((c) => c.off), then.said], [[false, false], ""], "then the filter applies and the word goes");
    b.same(await page.evaluate(() => [...document.querySelectorAll(".sc-m")].filter((m) => !m.hidden).map((m) => m.offsetTop)), stood, "and nothing in the rail moves");
    b.same(s.asked.filter((x) => /universe/.test(x)).slice(0, 2), ["/api/flows/universe", X], "the second table is read after the first");
    await finish(b, s);
  }
  if (wants("failed")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash, answers: { [X]: (u, n) => (n === 1 ? J({}, 503) : J(WORLD.x)) } }), { page } = s;
    await until(page, () => /did not load/.test(document.getElementById("scSaid").textContent), null, "the word that it did not load", b.bad);
    const st = await stateOf(page);
    b.same([st.count, st.said], [only, "Option spread did not load, so its filter is not applied.Retry"], "a table that failed says what that costs");
    b.same((await late(page)).map((x) => x[1]), LATE.map(() => true), "and its histograms are away");
    await page.click("#scSaid .sc-link");
    await counted(page, namesOf(text).length, b.bad, "the names after Retry");
    b.same((await late(page)).map((x) => x[1]), LATE.map(() => false), "and the histograms are back");
    await finish(b, s);
  }
  if (wants("other")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash, answers: { [X]: () => J({ ...WORLD.x, sessionDate: "2026-08-21" }) } });
    await until(s.page, () => /was not published tonight/.test(document.getElementById("scSaid").textContent), null, "the word on a table of another night", b.bad);
    b.same((await stateOf(s.page)).count, only, "a table of another night is never joined to this one");
    await finish(b, s);
  }
  if (wants("tight")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s, tight = NAMED_SCREENS.find((x) => x.id === "tight"), want = namesOf(tight.q, [{ k: "spr", d: 1 }]);
    await page.locator("#scPeek .sc-scr", { hasText: tight.name }).click();
    await counted(page, want.length, b.bad, "cheap to its year and tight");
    await quiet(page);
    const rows = await rowsOf(page);
    b.must(want.length > 2, "the test world holds some");
    b.same(rows.slice(0, 12).map((r) => r.t), want.slice(0, 12), "its names, from the tightest");
    for (const r of rows.slice(0, 6)) b.same(r.cells.spr, said("spr", TRUTH.cells.spr[U.t.indexOf(r.t)]), `${r.t}'s spread`);
    b.same((await stateOf(page)).peek, tight.name, "and the pane carries its name");
    await finish(b, s);
  }
  return b;
}

const LIVE = (() => {
  const F = WORLD.strips.rows, at = U.t.map((_, i) => i).filter((i) => F[U.t[i]]), cols = Object.fromEntries(Object.entries(U.cols).map(([k, list]) => [k, at.map((i) => list[i])]));
  cols.px = at.map((i) => Math.round(F[U.t[i]][0] * U.units.px[1]));
  cols.chg = at.map((i) => Math.round(F[U.t[i]][1] * U.units.chg[1]));
  cols.rd = at.map((i) => (U.cols.ed[i] === 0 ? 1 : U.cols.rd[i] === null ? null : U.cols.rd[i] + 1));
  cols.ed = at.map((i) => (U.cols.ed[i] === null || U.cols.ed[i] < 1 ? null : U.cols.ed[i] - 1));
  const u = { ...U, n: at.length, t: at.map((i) => U.t[i]), sec: at.map((i) => U.sec[i]), cols };
  return { u, rel: WORLD.rel, cells: truthOf(u) };
})();

async function live(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name), wide = { ...o, world: WORLD, size: [1920, 1080] }, F = WORLD.strips.rows, K = (body, state, more = {}) => J(body, 200, { ...freshHeaders(state), ...more });
  const shown = (page) => page.evaluate(() => { const g = document.querySelector("#scG-price .sc-on"); return g.hidden ? null : [...g.querySelectorAll("button")].map((x) => [x.textContent, x.getAttribute("aria-pressed")]); });
  let s;
  if (wants("live")) {
    s = await openScreen(browser, wide);
    const { page } = s;
    await until(page, () => !document.querySelector("#scG-price .sc-on").hidden, null, "the switch of prices", b.bad);
    b.same(await shown(page), [["Close", "true"], ["Live", "false"]], "a page opens on the close, and offers the live prices");
    const text = "Up at least 0.5%", rest2 = await stateOf(page);
    b.must(/^Aug 24 close/.test(rest2.stamp), `the close is dated: ${rest2.stamp}`);
    await go(page, text);
    await counted(page, namesOf(text).length, b.bad, "the names that closed up");
    b.same((await stateOf(page)).chips[0].text, "Up at least 0.5%, Aug 24", "a filter on the day names its session");
    await page.click('#scG-price .sc-on [data-on="live"]');
    const want = namesOf(text, CAP, LIVE), n = LIVE.u.n;
    await counted(page, want.length, b.bad, "the live names that are up");
    await quiet(page);
    const st = await stateOf(page), rows = await rowsOf(page);
    b.same(st.count, `${want.length} of ${n} live names`, "on Live only names with a live quote can pass, and the count says so");
    b.same([st.chips[0].text, st.hash, st.since], ["Up at least 0.5%, live", "#q=Up at least 0.5%&on=live", null], "the filter and the address say live, and no change is told");
    b.must(/^Live, 21:41 TRT$/.test(st.stamp), `the stamp says when it was read: ${st.stamp}`);
    b.same(st.heads.find((h) => h.k === "chg").text, "Day, live", "the column says live, not a date");
    b.same(rows.slice(0, 12).map((r) => r.t), want.slice(0, 12), "the names are the live ones");
    for (const r of rows.slice(0, 8)) b.same(r.cells.chg, said("chg", LIVE.cells.chg[LIVE.u.t.indexOf(r.t)]), `${r.t}'s live change, and no close beside it`);
    b.must(rows.slice(0, 12).every((r) => F[r.t]), "every row has a live quote");
    await page.click('#scG-price .sc-on [data-on="close"]');
    await counted(page, namesOf(text).length, b.bad, "the close again");
    b.same((await stateOf(page)).hash, "#q=Up at least 0.5%", "on the close nothing has changed");
    await page.goBack();
    await counted(page, want.length, b.bad, "Back to the live prices");
    await finish(b, s);
  }
  if (wants("closed")) {
    s = await openScreen(browser, { ...wide, hash: "on=live", answers: { "/api/flows/lk": () => K(WORLD.strips, "closed") } });
    await until(s.page, () => /live names/.test(document.getElementById("scCount").textContent) || /25/.test(document.getElementById("scStamp").textContent), null, "the later session's prices", b.bad);
    b.must(!/TRT/.test((await stateOf(s.page)).stamp), `a closed session is not given a running clock: ${(await stateOf(s.page)).stamp}`);
    await finish(b, s);
  }
  if (wants("stops")) {
    let n = 0;
    s = await openScreen(browser, { ...wide, hash: "q=Up+at+least+0.5%25&on=live", answers: { "/api/flows/lk": () => (n++ ? K({ status: "pending" }, "pending") : K(WORLD.strips, "live", { "X-Fresh-Stale-At": new Date(Date.now() + 6000).toISOString() })) } });
    await counted(s.page, namesOf("Up at least 0.5%", CAP, LIVE).length, b.bad, "the live names of a link");
    await until(s.page, () => /This is the close\./.test(document.getElementById("scSaid").textContent), null, "the word that live prices stopped", b.bad);
    await counted(s.page, namesOf("Up at least 0.5%").length, b.bad, "the close in their place");
    b.same([await shown(s.page), (await stateOf(s.page)).hash], [null, "#q=Up at least 0.5%"], "the switch is away and the address no longer says live");
    await finish(b, s);
  }
  if (wants("none")) for (const [why, body, state] of [["stale", WORLD.strips, "stale"], ["of the nightly's own session", { ...WORLD.strips, session: U.sessionDate }, "live"], ["pending", { status: "pending" }, "pending"]]) {
    s = await openScreen(browser, { ...wide, hash: "on=live", answers: { "/api/flows/lk": () => K(body, state) } });
    await until(s.page, () => /No live prices now\. This is the close\./.test(document.getElementById("scSaid").textContent), null, `the word on a ${why} row`, b.bad);
    b.same([await shown(s.page), (await stateOf(s.page)).count, (await stateOf(s.page)).heads.some((h) => h.k === "live")], [null, `${N} names`, false], `a ${why} row makes no switch, no column and no live name`);
    await finish(b, s);
  }
  return b;
}

async function hostile(browser, o) {
  const b = book(), bad = '<img src=x onerror="window.__hit=1">\u202egnp', world = { ...WORLD, names: { ...WORLD.names, nm: WORLD.names.nm.map(() => bad) } }, s = await openScreen(browser, { ...o, world, size: DESK }), { page } = s;
  await until(page, () => /<img/.test((document.querySelector("#scRows .c-nm") || {}).textContent || ""), null, "the hostile names", b.bad);
  await page.focus("#scT");
  await page.keyboard.press("ArrowDown");
  await quiet(page);
  b.same(await page.evaluate(() => [window.__hit === undefined, document.querySelectorAll("#sc img[src=x]").length]), [true, 0], "a company's name is written as text");
  return finish(b, s);
}

const CLIP_OK = ".c-nm, .sc-co, .sc-stamp, .sc-said, .sc-pt p, .sc-sug small, .sc-ms-n, .fx-bar *, .fx-side *, .ak-dock *, #fxPop *, .sc-sl select";
const FILTERED = "q=IV+percentile+under+50,+Energy+or+Technology+or+Healthcare,+Short+interest+over+1%25&cols=erq,rvol&x=si&y=ivp";
async function fit(browser, o, { sizes = [[2560, 1440], [1920, 1080], [1440, 820], [1280, 800], [1024, 768], [390, 844]] } = {}) {
  const b = book();
  for (const size of sizes) for (const hash of ["", FILTERED]) {
    const small = size[0] < 900, s = await openScreen(browser, { ...o, world: WORLD, size, hash, touch: small }), { page } = s, name = `${size.join("x")}${hash ? ", filtered" : ""}`;
    await page.waitForTimeout(250);
    if (!hash && size[0] >= 2000) {
      const spare = await page.evaluate(() => { const l = document.querySelector("#scPeek .sc-rest").getBoundingClientRect(), last = document.querySelector("#scPeek .sc-rest").lastElementChild.getBoundingClientRect(); return Math.round(l.bottom - last.bottom); });
      b.must(spare >= 0 && spare < 64, `${name}: at rest the screens fill their pane, with ${spare} px to spare`);
    }
    if (!hash) { await page.evaluate(() => { document.getElementById("scT").focus(); }); await page.keyboard.press("ArrowDown"); await quiet(page); }
    const look = () => page.evaluate(([ok, wide]) => {
      const out = [], doc = document.documentElement, sc = document.getElementById("sc").getBoundingClientRect(), vis = (e) => e.offsetWidth && e.offsetHeight && getComputedStyle(e).visibility !== "hidden";
      if (doc.scrollHeight > innerHeight + 1) out.push(`the page scrolls: ${doc.scrollHeight} of ${innerHeight}`);
      if (doc.scrollWidth > innerWidth + 1) out.push(`the page is ${doc.scrollWidth} wide`);
      if (sc.bottom > innerHeight + 1 || sc.right > innerWidth + 1) out.push("the instrument leaves the screen");
      for (const e of document.querySelectorAll("#sc *")) {
        if (!vis(e) || !(e instanceof HTMLElement) || e.closest("dialog:not([open])") || e.closest(".visually-hidden")) continue;
        const c = getComputedStyle(e), leaf = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
        if (leaf && !e.matches(ok) && c.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1) out.push(`cut: ${e.className || e.tagName} "${e.textContent.slice(0, 34)}" ${e.scrollWidth} in ${e.clientWidth}`);
        if (leaf && c.overflowY === "hidden" && e.clientHeight > 1 && e.scrollHeight > e.clientHeight + 1) out.push(`cut below: ${e.className || e.tagName} "${e.textContent.slice(0, 26)}" ${e.scrollHeight} in ${e.clientHeight}`);
      }
      for (const x of document.querySelectorAll(".sc-x")) {
        const l = [...x.children].map((t) => [t.textContent, t.getBoundingClientRect()]).filter(([, r]) => r.width);
        l.forEach(([t, r], i) => { if (i && r.left < l[i - 1][1].right + 2) out.push(`${x.closest(".sc-m").dataset.k}: ${l[i - 1][0]} touches ${t}`); });
      }
      const pane = (id) => { const e = document.getElementById(id); return vis(e) ? e.getBoundingClientRect() : null; }, R = pane("scRail"), M = pane("scMain"), P = pane("scSide");
      if (R && M && R.right > M.left) out.push("the rail runs over the table");
      if (P && M && M.right > P.left) out.push("the table runs under the picture");
      const cells = [...document.querySelectorAll('#scRows tr[aria-rowindex="3"] td')].map((t) => t.getBoundingClientRect()), heads = [...document.querySelectorAll("#scHead th")].map((t) => t.getBoundingClientRect());
      cells.forEach((c, i) => { if (heads[i] && (Math.abs(c.left - heads[i].left) > 1 || Math.abs(c.right - heads[i].right) > 1)) out.push(`column ${i} is not under its header`); });
      const body = document.getElementById("scRows");
      if (cells.length && cells[cells.length - 1].right > M.right + 1 && !(wide && body.scrollWidth > body.clientWidth)) out.push("the last column is cut");
      const line = [...document.querySelectorAll("#scLine > *, .sc-top > *")].filter(vis).map((e) => [e.id || e.className, e.getBoundingClientRect()]);
      for (let i = 0; i < line.length; i++) for (let j = i + 1; j < line.length; j++) { const [p, x] = line[i], [q, y] = line[j]; if (x.width && y.width && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1 && innerWidth >= 900) out.push(`${p} runs over ${q}`); }
      const strip = document.getElementById("scChips"), edge = strip.getBoundingClientRect();
      if ([...strip.querySelectorAll("button")].some((e) => vis(e) && e.getBoundingClientRect().right > edge.right + 1) && !(/auto|scroll/.test(getComputedStyle(strip).overflowX) && /r/.test(strip.dataset.more || ""))) out.push("filters are cut where nothing scrolls or says so");
      const bar = document.querySelector(".sc-acts").getBoundingClientRect();
      if (M && bar.top < M.bottom - 1 && bar.bottom > M.top + 1) out.push("the bar lies over the names");
      for (const [e, card] of [["#scMs", R], ["#scRows", M], ["#scPeek .sc-pl:not([hidden])", P]]) { const inner = card && document.querySelector(e); if (inner && vis(inner) && inner.getBoundingClientRect().bottom > card.bottom + 0.5) out.push(`${e} runs under the rim`); }
      const top = document.querySelector(".sc-top").getBoundingClientRect(), site = document.querySelector(".fx-bar");
      if (site && innerWidth >= 1200) for (const e of site.querySelectorAll("button, a, #fxFresh")) { const r = e.getBoundingClientRect(); if (r.width && r.left < top.right - 1 && r.right > top.left + 1 && r.top < top.bottom && r.bottom > top.top) out.push(`the title row runs over ${e.id || e.className || e.textContent.slice(0, 20)}`); }
      return [...new Set(out)].slice(0, 8);
    }, [CLIP_OK, Boolean(hash)]);
    b.same(await look(), [], name);
    if (size[0] >= 2000) b.same(faultsOf(await page.evaluate(wideRead, { modules: MODULES, gutter: GUTTER })), [], `${name}: the site's audit of a wide screen finds nothing`);
    const beside = () => page.evaluate(() => Boolean(document.getElementById("scSide").offsetWidth));
    b.same(await beside(), size[0] >= 1200, `${name}: the picture and the quick look stand beside the names from 1200 px`);
    if (size[0] >= 1200) {
      const lines = await page.evaluate(() => { const l = document.querySelector("#scPeek .sc-pl:not(.sc-rest)"), end = l.getBoundingClientRect().bottom - 16, all = [...l.querySelectorAll(".sc-p")]; return { all: all.length, seen: all.filter((e) => e.getBoundingClientRect().bottom <= end).map((e) => e.closest(".sc-pg").dataset.g) }; });
      b.must(["vol", "flow", "deal"].every((g) => lines.seen.includes(g)), `${name}: volatility, flow and dealers are read together without a scroll, not ${[...new Set(lines.seen)].join()} in ${lines.seen.length} lines`);
      if (size[0] >= 2000) b.same(lines.seen.length, lines.all, `${name}: a wide screen shows every measure of the pane at once`);
    }
    if (hash && size[0] >= 1200) {
      await page.evaluate(() => { document.body.classList.add("has-dock-open"); document.querySelector("#fxFresh .fx-fresh-l").textContent = "Closed \u00b7 Aug 25"; });
      const due = size[0] >= 1900;
      await until(page, (want) => Boolean(document.getElementById("scSide").offsetWidth) === want, due, `${name}: the page making room for the dock`, b.bad);
      await page.waitForTimeout(300);
      await quiet(page);
      b.same(await look(), [], `${name}, with the dock open`);
      await go(page, "IV percentile under 50");
      await counted(page, namesOf("IV percentile under 50").length, b.bad, `${name}: a changed address`);
      await quiet(page);
      const slim = await page.evaluate(() => { const r = document.getElementById("scRows"); return [r.scrollWidth <= r.clientWidth, [...document.querySelectorAll("#scHead [data-k]")].map((h) => h.dataset.k)]; });
      b.must(slim[0] && ["t", "ivp", "mcap"].every((k) => slim[1].includes(k)), `${name}: the filtered and the sorted measure stand whole beside the dock, not ${slim}`);
      if (!due) {
        b.must(await page.evaluate(() => document.getElementById("scMap").offsetWidth > 0), `${name}: the scatter then waits behind its button`);
        await page.focus("#scT");
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press(" ");
        await quiet(page);
        b.must((await stateOf(page)).sheet, `${name}: and Space peeks in a sheet`);
      }
    }
    b.same(s.errors, [], `${name}: no page error`);
    await s.ctx.close();
  }
  return b;
}

async function small(browser, o) {
  const b = book(), low = namesOf("IV percentile under 60").length, up = namesOf("IV percentile under 60, change over 0").length;
  for (const [size, hash, count, heads] of [
    [[360, 640], "q=IV+percentile+under+60,+change+over+0", `${up} of ${N}`, ["t", "ivp", "chg"]],
    [[600, 960], "q=IV+percentile+under+60", `${low} of ${N} names`, null],
    [[667, 375], "", `${N} names`, null],
  ]) {
    const s = await openScreen(browser, { ...o, world: WORLD, size, touch: true, hash }), { page } = s, name = size.join("x");
    const v = await page.evaluate(() => {
      const at = (x) => document.querySelector(x).getBoundingClientRect(), stamp = document.getElementById("scStamp"), main = document.querySelector(".flows-main"), ths = [...document.querySelectorAll("#scHead th")], body = document.getElementById("scRows");
      return {
        count: document.getElementById("scCount").innerText.replace(/\s+/g, " ").trim(), stamp: stamp.textContent, whole: stamp.scrollWidth <= stamp.clientWidth, apart: at(".sc-id").right <= at("#scCount").left && at("#scCount").right <= at("#scNamed").left,
        heads: ths.map((t) => t.querySelector("[data-k]").dataset.k), inside: ths[ths.length - 1].getBoundingClientRect().right <= at("#scMain").right, idle: body.clientWidth - ths.reduce((a, t) => a + (t.classList.contains("c-name") ? 0 : t.getBoundingClientRect().width), 0),
        rows: Math.floor(body.clientHeight / 52), still: document.documentElement.scrollHeight <= innerHeight, more: main.scrollHeight > main.clientHeight + 1,
      };
    });
    b.same([v.count, v.stamp, v.whole, v.apart], [count, "Aug 24 close", true, true], `${name}: the date, the count and the screens stand whole beside each other`);
    b.must(v.inside && (heads ? JSON.stringify(v.heads) === JSON.stringify(heads) : v.heads.length > 4 && v.idle < 420), `${name}: as many measures as there is room for: ${v.heads}, with ${Math.round(v.idle)} px for the name`);
    b.must(v.rows >= 3 && v.still, `${name}: ${v.rows} rows in view and the document still`);
    b.same(v.more, size[1] < 520, `${name}: the page scrolls inside itself only on a short screen`);
    await finish(b, s);
  }
  return b;
}

async function access(browser, o, { axe, pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name);
  const audit = async (page, where) => {
    if (!axe) return;
    await page.evaluate(axe);
    const found = await page.evaluate(() => window.axe.run(document.getElementById("flowsMain") || document.body, { resultTypes: ["violations"] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(", ")}`)));
    b.same(found, [], `axe finds nothing ${where}`);
  };
  if (wants("axe")) for (const [size, touch] of [[DESK, false], [PHONE, true]]) {
    const s = await openScreen(browser, { ...o, world: WORLD, size, touch, hash: "q=IV+percentile+under+50,+Energy" }), { page } = s;
    await page.waitForTimeout(500);
    await audit(page, `at ${size.join("x")}`);
    if (touch) { await page.tap("#scMeas"); await page.waitForTimeout(300); await audit(page, "in the measures sheet"); await page.tap("#scSheetX"); await page.waitForTimeout(200); await page.locator('#scRows tr[aria-rowindex="2"]').tap(); await page.waitForTimeout(300); await audit(page, "in the peek sheet"); }
    else { await page.focus("#scT"); await page.keyboard.press("ArrowDown"); await quiet(page); await audit(page, "with a name in focus"); }
    b.same(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length), 0, "nothing moves under reduced motion");
    await finish(b, s);
  }
  if (wants("touch")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: [1024, 768], touch: true, hash: "q=IV+percentile+under+50,+Energy" }), { page } = s;
    await until(page, () => !document.getElementById("scSince").hidden, null, "the line on who came and left", b.bad);
    const small2 = await page.evaluate(() => [...document.querySelectorAll("#sc button, #sc a, #sc [role=slider], #sc select")].filter((e) => e.offsetWidth && !e.closest("dialog") && !e.closest("td") && !e.closest("thead")).map((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; const host = e.closest("#scMs"), box = host && host.getBoundingClientRect(); if (box && (r.top < box.top || r.bottom > box.bottom)) return null; if (x < 0 || x > innerWidth || y < 0 || y > innerHeight || !e.contains(document.elementFromPoint(x, y))) return null; let up = 0, down = 0; while (up < 22 && e.contains(document.elementFromPoint(x, y - up - 1))) up++; while (down < 22 && e.contains(document.elementFromPoint(x, y + down + 1))) down++; return up + down < 38 ? `${e.id || e.className} ${up + down}` : null; }).filter(Boolean));
    b.same([...new Set(small2)].slice(0, 8), [], "on a touch screen of any width a control is tall enough for a thumb");
    await finish(b, s);
  }
  if (wants("keys")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=IV+percentile+under+50" }), { page } = s;
    await until(page, () => document.getElementById("scMapC"), null, "the scatter", b.bad);
    const rings = [], cut = [];
    await page.focus("#scQ");
    for (let i = 0; i < 26; i++) {
      await page.keyboard.press("Tab");
      const r = await page.evaluate(() => { const e = document.activeElement; if (!e || !e.closest("#sc")) return null; const c = getComputedStyle(e); return [e.id || e.className, c.outlineStyle !== "none" || /inset|0px 0px 0px/.test(c.boxShadow) || e.matches(".sc-t"), e.getAttribute("aria-label") || e.textContent.trim() || e.title]; });
      if (r) rings.push(r);
      const lost = await page.evaluate(() => {
        const e = document.activeElement, c = getComputedStyle(e), reach = c.outlineStyle === "none" ? 0 : parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset), r = e.getBoundingClientRect();
        if (!e.closest("#sc") || c.position === "absolute") return null;
        for (let p = e.parentElement; p && p.id !== "sc"; p = p.parentElement) {
          const s = getComputedStyle(p), q = p.getBoundingClientRect();
          if (s.overflowY !== "visible" && Math.max(q.top - r.top + reach, r.bottom + reach - q.bottom) > 0.9) return `${e.id || e.className} by ${p.id || p.className || p.tagName}`;
          if (s.position === "absolute") return null;
        }
        return null;
      });
      if (lost) cut.push(lost);
    }
    b.same([...new Set(cut)], [], "no focus ring is cut by the panel it stands in");
    const still = await openScreen(browser, { ...o, world: WORLD, size: WIDE });
    await still.page.focus("#scQ");
    await still.page.keyboard.press("Tab");
    b.same(await still.page.evaluate(() => {
      const bad = new Set();
      for (const e of document.querySelectorAll("#scSide button, #scSide [tabindex='0']")) {
        e.focus();
        const c = getComputedStyle(e), r = e.getBoundingClientRect();
        if (!r.width || document.activeElement !== e) continue;
        if (!e.matches(":focus-visible") || c.outlineStyle === "none") { bad.add(`${e.className} shows none`); continue; }
        const reach = parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset);
        for (let p = e.parentElement; p && p.id !== "sc"; p = p.parentElement) {
          const s = getComputedStyle(p), q = p.getBoundingClientRect();
          if (s.overflowY !== "visible" && Math.max(q.top - r.top + reach, r.bottom + reach - q.bottom, q.left - r.left + reach, r.right + reach - q.right) > 0.9) bad.add(`${e.className} by ${p.id || p.className}`);
        }
      }
      return [...bad];
    }), [], "nor any in the pane at rest");
    await still.ctx.close();
    b.must(rings.length > 12, `the keyboard reaches the page's parts: ${rings.length}`);
    b.same(rings.filter((r) => !r[1]).map((r) => r[0]), [], "each control shows its focus");
    b.same(rings.filter((r) => !r[2]).map((r) => r[0]), [], "and has a name");
    const ring = () => page.evaluate(() => { const c = getComputedStyle(document.getElementById("scT")), r = document.querySelector('#scRows tr[aria-selected="true"]'); return [c.outlineStyle, c.outlineOffset, Boolean(r) && getComputedStyle(r).boxShadow !== "none"]; });
    await page.focus("#scT");
    b.same(await ring(), ["solid", "-2px", false], "the table's ring stands inside its panel, where nothing cuts it");
    await page.keyboard.press("ArrowDown");
    await quiet(page);
    b.same([(await ring())[0], (await ring())[2]], ["none", true], "and the row carries the focus once one is chosen");
    b.must(await page.evaluate(() => { const t = document.getElementById("scT"); return t.tagName === "TABLE" && t.getAttribute("role") === "grid" && t.querySelectorAll("thead th[scope=col]").length > 5; }), "the table is a table");
    await until(page, () => /names pass\./.test(document.getElementById("scStatus").textContent), null, "the count said aloud", b.bad);
    await finish(b, s);
  }
  if (wants("forced")) {
    const f = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=IV+percentile+under+50", scheme: { forcedColors: "active" } });
    await until(f.page, () => document.getElementById("scMapC") && document.getElementById("scMapC").width > 300, null, "the scatter in forced colours", b.bad);
    await f.page.focus("#scT");
    await f.page.keyboard.press("ArrowDown");
    await barsOf(f.page, "ivp");
    const seen = await f.page.evaluate(() => { const c = document.querySelector('.sc-m[data-k="ivp"] canvas'), px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, probe = document.createElement("i"); probe.style.cssText = "position:fixed;background-color:Canvas"; document.body.append(probe); const ground = getComputedStyle(probe).backgroundColor.match(/[\d.]+/g).map(Number); let ink = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200 && Math.abs(px[i] - ground[0]) + Math.abs(px[i + 1] - ground[1]) + Math.abs(px[i + 2] - ground[2]) > 120) ink++; const back = (e) => getComputedStyle(e).backgroundColor, root = getComputedStyle(document.body).backgroundColor; return { ink, dot: back(document.querySelector(".sc-p .dt:not([hidden])")) !== root, hand: getComputedStyle(document.querySelector('.sc-m[data-on] .sc-th'), "::before").backgroundColor !== root, row: getComputedStyle(document.querySelector('#scRows tr[aria-selected="true"]')).outlineStyle }; });
    b.must(seen.ink > 200 && seen.dot && seen.hand && seen.row === "solid", `forced colours keep the bars, the lights, the handles and the row in focus: ${JSON.stringify(seen)}`);
    await finish(b, f);
  }
  return b;
}

export const SCENARIOS = Object.freeze({ rest, brush, thumbs, words, doors, sorting, address, table, peek, scatter, menus, phone, states, since, extras, live, hostile, nearby, fit, small, access });
export { LEAN, LIVE, MEASURE_AT, OPEN, WORDY, cellText, findingsOf, middleText, place, sinceText };
