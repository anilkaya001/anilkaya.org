import { faultsOf, GUTTER, MODULES, wideRead } from "./wide-audit.mjs";
import { openScreen, worldOf, freshHeaders } from "./screen-page.mjs";
import { truthOf, answer, compareBy, shareAtOrBelow } from "./screen-oracle.mjs";
import { parseQuery, printFilter, printQuery } from "../../shared/flows-screen-query.js";
import { KIN, MEASURES, MEASURE_AT, measureOf } from "../../shared/flows-screen-measures.js";
import { NAMED_SCREENS } from "../../shared/flows-screen-named.js";
import * as ENGINE from "../../shared/flows-screen.js";

export const WORLD = worldOf();
export const TRUTH = { u: WORLD.u, rel: WORLD.rel, cells: truthOf(WORLD.u) };
const S = ENGINE.openScreen(WORLD.u);
const LINKS = ENGINE.linkScreen(S, WORLD.rel);
const TICKERS = new Set(WORLD.u.t);
const OPEN = MEASURES.filter((m) => TRUTH.cells[m.k] && TRUTH.cells[m.k].some((v) => v !== null));
const MINUS = "\u2212", DASH = "\u2014";
const DESK = [1440, 900], WIDE = [2560, 1440], PHONE = [390, 844];

export const filtersOf = (text) => parseQuery(text, { tickers: TICKERS }).filters;
const CAP = [{ k: "mcap", d: -1 }];
export const namesOf = (text, sort = CAP) => answer(TRUTH, filtersOf(text)).pass.slice().sort((i, j) => compareBy(TRUTH, sort, i, j)).map((i) => WORLD.u.t[i]);

const digits = (cell, dp) => { const s = String(Math.abs(cell)).padStart(dp + 1, "0"); return dp ? s.slice(0, -dp) + "." + s.slice(-dp) : s; };
const sig3 = (n, d) => { const v = n / d, dp = v >= 99.95 ? 0 : v >= 9.995 ? 1 : 2; return (Math.floor(v * 10 ** dp + 0.5 + 1e-9) / 10 ** dp).toFixed(dp); };
export function said(k, cell) {
  if (cell === null) return DASH;
  const m = measureOf(k);
  if (m.kind === "cap") { const v = cell * 1e8; return v >= 1e12 ? sig3(v, 1e12) + "T" : v >= 1e9 ? sig3(v, 1e9) + "B" : v >= 1e8 ? v / 1e6 + "M" : "<$50M"; }
  return (cell < 0 ? MINUS : m.signed && cell > 0 ? "+" : "") + digits(cell, m.dp);
}
const TAIL = { usd: "", cap: "", pct: "%", vol: "%", adv: "%", pts: " pts", tpts: " pts", bp: " bp", advx: "\u00d7", x: "\u00d7", rx: "\u00d7", pctl: "", idx: "", sess: "", days: "", tday: "" };
const whole = (k, cell) => { const m = measureOf(k), text = said(k, cell); return cell === null ? DASH : m.kind === "cap" ? (text[0] === "<" ? text : "$" + text) : text + TAIL[m.kind]; };

let open = null;
export const failedSoFar = () => (open ? open.bad : []);
const book = () => { const bad = [], count = { n: 0 }; const must = (c, m) => { count.n++; if (!c) bad.push(m); return c; }; const same = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); return must(x === y, `${m}: ${x.slice(0, 160)} is not ${y.slice(0, 160)}`); }; return (open = { bad, count, must, same }); };

const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll("#scRows tr")].filter((r) => r._i >= 0).sort((a, b) => a.getAttribute("aria-rowindex") - b.getAttribute("aria-rowindex")).map((r) => ({
  at: Number(r.getAttribute("aria-rowindex")) - 2, t: r.querySelector(".sc-tk").textContent, href: r.querySelector(".sc-tk").getAttribute("href"), on: r.getAttribute("aria-selected") === "true",
  cells: Object.fromEntries([...r.children].filter((c) => c.dataset.k).map((c) => [c.dataset.k, c.textContent])), tone: Object.fromEntries([...r.children].filter((c) => c.dataset.k).map((c) => [c.dataset.k, c.dataset.tone || ""])),
  p: Object.fromEntries([...r.children].filter((c) => c.dataset.k).map((c) => [c.dataset.k, Number(c.style.getPropertyValue("--p"))])),
  nm: (r.querySelector(".c-nm, .sc-co") || {}).textContent, sec: (r.querySelector(".c-sec") || {}).textContent, live: r.querySelector(".c-live") ? r.querySelector(".c-live").innerText.replace(/\s+/g, " ").trim() : null, tall: r.getBoundingClientRect().height,
})));
const stateOf = (page) => page.evaluate(() => ({
  count: document.getElementById("scCount").innerText.replace(/\s+/g, " ").trim(), hash: (() => { try { return decodeURIComponent(location.hash.replace(/\+/g, " ")); } catch { return location.hash; } })(), hist: history.length, words: document.getElementById("scQ").value, said: document.getElementById("scSaid").textContent,
  chips: [...document.querySelectorAll(".sc-chip")].map((c) => ({ text: c.querySelector(".sc-ct").firstChild.data, more: c.querySelector("small").textContent, draft: c.hasAttribute("data-draft"), off: c.hasAttribute("data-off"), why: c.querySelector(".sc-ct").title })),
  sug: [...document.querySelectorAll("#scSug li")].map((l) => l.firstChild.textContent), focus: document.activeElement.id || document.activeElement.className, active: document.getElementById("scT").getAttribute("aria-activedescendant"),
  heads: [...document.querySelectorAll("#scHead th")].map((t) => { const b = t.querySelector("[data-k]"), n = t.querySelector("sup"); return { k: b ? b.dataset.k : "live", text: t.innerText.replace(/\s+/g, " ").trim(), sort: t.getAttribute("aria-sort"), nth: n ? n.textContent : null }; }),
  peek: (document.getElementById("scPkT") || {}).textContent, sheet: document.getElementById("scSheet").open, rows: document.getElementById("scT").getAttribute("aria-rowcount"),
}));
export const patience = { ms: 15000 };
const until = async (page, f, arg, label, bad) => { try { await page.waitForFunction(f, arg, { timeout: patience.ms }); return true; } catch { bad.push("never came: " + label); return false; } };
const counted = (page, n, bad, label = "the count " + n) => until(page, (want) => document.querySelector("#scCount b").textContent === String(want), n, label, bad);
const quiet = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0)))));
const hostOf = (page, k) => page.evaluate((k2) => { const el = document.querySelector(`.sc-m[data-k="${k2}"]`); el.scrollIntoView({ block: "center" }); const r = el.querySelector(".sc-h").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width - 10, h: r.height }; }, k);

const barsOf = async (page, k) => { await hostOf(page, k); await quiet(page); await page.waitForTimeout(40); await quiet(page); return page.evaluate((k2) => {
  const c = document.querySelector(`.sc-m[data-k="${k2}"] canvas`), g = c.getContext("2d"), px = g.getImageData(0, 0, c.width, c.height).data, dpr = c.width / c.getBoundingClientRect().width, out = [];
  for (let x = 0; x < c.width; x++) {
    let top = -1, bright = -1;
    for (let y = 0; y < c.height; y++) {
      const at = 4 * (y * c.width + x);
      if (px[at + 3] < 8) continue;
      if (top < 0) top = y;
      if (bright < 0 && px[at + 2] - px[at] > 30) bright = y;
    }
    out.push([top < 0 ? 0 : (c.height - top) / dpr, bright < 0 ? 0 : (c.height - bright) / dpr]);
  }
  return { out, w: c.getBoundingClientRect().width, h: c.getBoundingClientRect().height, dpr };
}, k); };

function drawnAs(got, k, text) {
  const run = ENGINE.runScreen(S, filtersOf(text), undefined, LINKS), col = ENGINE.columnOf(S, k), bins = col.axis.count, w = got.w - 10, tall = got.h - 2, wrong = [];
  const peak = Math.max(col.peak, col.missing > col.peak ? 0 : col.missing), reach = (v) => (v ? Math.max(1.5, Math.sqrt(v / peak) * tall) : 0);
  const band = filtersOf(text).findIndex((f) => f.k === k), lim = band >= 0 ? run.bounds[band] : null;
  for (let b = 0; b < bins; b++) {
    const x = Math.floor(((b + 0.45) * w * got.dpr) / bins), [all, on] = got.out[x], first = b ? col.axis.starts[b] : -Infinity, last = b < bins - 1 ? col.axis.starts[b + 1] - 1 : Infinity;
    if (lim && !(first >= lim.lo && last <= lim.hi)) { if (last < lim.lo || first > lim.hi) if (on > 0.6) wrong.push(`bin ${b} is bright outside the band`); continue; }
    const here = run.counts[col.at * ENGINE.STRIDE + b];
    if (Math.abs(all - reach(col.all[b])) > 1.1) wrong.push(`bin ${b} stands ${all.toFixed(1)}, not ${reach(col.all[b]).toFixed(1)}`);
    if (here && Math.abs(on - reach(here)) > 1.1) wrong.push(`bin ${b} is bright to ${on.toFixed(1)}, not ${reach(here).toFixed(1)}`);
    if (!here && on > 0.6) wrong.push(`bin ${b} is bright though nothing passes`);
  }
  return wrong;
}

const spoken = (page) => page.evaluate(() => { const bad = []; for (const n of document.querySelectorAll("#sc *")) for (const c of n.childNodes) if (c.nodeType === 3 && /\b(?:null|undefined|NaN)\b|\[object/.test(c.data)) bad.push(n.className + ": " + c.data.slice(0, 40)); return bad; });
const finish = async (b, s, opts = {}) => { b.same(s.errors, [], "no page error"); if (!opts.silent) b.same(await spoken(s.page).catch(() => []), [], "no null, undefined or NaN is printed"); await s.ctx.close(); return b; };

async function rest(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: WIDE }), { page } = s;
  await page.waitForFunction(() => document.querySelector("#scRows .c-nm") && document.querySelector("#scRows .c-nm").textContent, null, { timeout: patience.ms }).catch(() => b.bad.push("no company name was written"));
  const st = await stateOf(page), rows = await rowsOf(page), want = namesOf("");
  b.same(st.count, `${WORLD.u.n} names`, "at rest every name is counted");
  b.same(st.rows, String(WORLD.u.n + 1), "the grid says how many rows it holds");
  b.same(rows.slice(0, 20).map((r) => r.t), want.slice(0, 20), "at rest the largest names lead");
  b.must(rows.length < 60, `only the rows near the view are in the page, not ${rows.length}`);
  b.same([...new Set(rows.map((r) => r.tall))], [32], "a row is 32 px tall");
  for (const r of rows.slice(0, 14)) {
    const i = WORLD.u.t.indexOf(r.t);
    for (const [k, text] of Object.entries(r.cells)) b.same(text, said(k, TRUTH.cells[k][i]), `${r.t} prints its ${k}`);
    for (const [k, p] of Object.entries(r.p)) if (k !== "px" && TRUTH.cells[k][i] !== null) b.must(Math.abs(p - shareAtOrBelow(TRUTH.cells[k], TRUTH.cells[k][i])) < 0.0051, `${r.t}'s ${k} bar is its percentile, not ${p}`);
    b.same(r.nm, WORLD.names.nm[i], `${r.t} carries its company's name`);
    const v = TRUTH.cells.chg[i];
    b.same(r.tone.chg, v > 0 ? "up" : v < 0 ? "down" : "", `${r.t}'s day has the tone of its sign`);
    b.same(r.href, "/flows/ticker/?t=" + r.t, `${r.t} links to its page`);
  }
  b.same(st.heads.slice(0, 5).map((h) => h.k), ["t", "nm", "sec", "px", "chg"], "the columns start with the name, company, sector, price and change");
  b.same(st.heads.filter((h) => h.sort).map((h) => [h.k, h.sort]), [["mcap", "descending"]], "the sorted column says so");
  const rail = await page.evaluate(() => ({
    shown: [...document.querySelectorAll(".sc-m")].filter((m) => !m.hidden).map((m) => m.dataset.k),
    thumbs: [...document.querySelectorAll(".sc-m:not([hidden]) [role=slider]")].map((t) => [t.getAttribute("aria-label"), t.getAttribute("aria-valuetext"), Number(t.getAttribute("aria-valuemin")) < Number(t.getAttribute("aria-valuemax"))]),
    groups: [...document.querySelectorAll(".sc-gt")].map((g) => g.textContent).slice(0, 7),
  }));
  b.same(rail.shown, OPEN.map((m) => m.k), "the rail shows every measure the run published and hides the ones it shed");
  await page.setViewportSize({ width: DESK[0], height: DESK[1] });
  await quiet(page);
  const tall = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".sc-m")].map((m) => m.getBoundingClientRect().height)));
  b.must(tall <= 44, `a measure's row is ${tall} px, past 44`);
  b.same(rail.groups, ["Sector", "Price", "Volatility", "Flow", "Dealers", "Events", "Ownership"], "the groups stand in the order of the brief");
  b.same(rail.thumbs, OPEN.flatMap((m) => [[`${m.label}, from`, "no lower limit", true], [`${m.label}, to`, "no upper limit", true]]), "each histogram is two sliders with names, limits and words");
  for (const k of ["chg", "px", "ivp", "rsi"]) b.same(drawnAs(await barsOf(page, k), k, ""), [], `the ${k} histogram draws the counts of all names`);
  const pane = await page.evaluate(() => [...document.querySelectorAll(".sc-scr")].map((x) => [x.firstChild.firstChild.data, x.querySelector("em").textContent, x.querySelector("small").textContent, x.querySelector("code").textContent]));
  b.same(pane, NAMED_SCREENS.map((n) => [n.name, String(namesOf(n.q).length), n.why, n.q]), "the pane lists the named screens with their counts and their words");
  return finish(b, s);
}

async function brush(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK, before: (p) => p.addInitScript(() => { const f = CanvasRenderingContext2D.prototype.clearRect; window.__clears = new Map(); addEventListener("pointerdown", (e) => { window.__mouse = e.pointerId; }, true); CanvasRenderingContext2D.prototype.clearRect = function (...a) { const m = this.canvas.closest && this.canvas.closest(".sc-m"); if (m) window.__clears.set(m.dataset.k, (window.__clears.get(m.dataset.k) || 0) + 1); return f.apply(this, a); }; }) }), { page } = s;
  const first = await stateOf(page), h = await hostOf(page, "atr");
  let y = h.y + 10;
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
    const n = namesOf(text).length;
    b.must(n > 0 && n < WORLD.u.n, "the drag cuts the set");
    b.same(mid.count, `${n} of ${WORLD.u.n} names`, "the count answers while the button is still down");
    b.same((await rowsOf(page)).slice(0, 12).map((r) => r.t), namesOf(text).slice(0, 12), "so does the table");
    for (const k of ["atr", "sig", "chg", "ivp"]) b.same(drawnAs(await barsOf(page, k), k, text), [], `so does the ${k} histogram, under every other filter`);
    const sel = await page.evaluate(() => { const m = document.querySelector('.sc-m[data-k="atr"]'), r = m.querySelector(".sc-sel").getBoundingClientRect(); return [r.left, r.right, m.querySelector(".sc-mu").textContent]; });
    b.must(Math.abs(sel[0] - (h.x + h.w * 0.35)) < 5 && Math.abs(sel[1] - (h.x + h.w * 0.6)) < 5, `the band stands where the pointer went, not at ${sel.slice(0, 2).map(Math.round)}`);
    b.must(mid.chips[0].text.endsWith(sel[2]), `the row prints the range its chip prints: ${sel[2]}`);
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
  b.same(end.chips.map((c) => c.more), ["+" + (WORLD.u.n - namesOf(end.chips[0].text).length)], "the chip says how many more pass without it");

  const f0 = filtersOf(end.chips[0].text)[0];
  await page.mouse.move(h.x + h.w * 0.5, y);
  await page.mouse.down();
  await page.mouse.move(h.x + h.w * 0.6, y, { steps: 4 });
  await page.mouse.up();
  await quiet(page);
  const f1 = filtersOf((await stateOf(page)).chips[0].text)[0], at = (v) => ENGINE.columnOf(S, "atr").axis && v;
  b.must(at(f1.lo) > f0.lo && f1.hi > f0.hi, "a drag inside the band moves both limits");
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
  b.same(two.count, `${namesOf(both).length} of ${WORLD.u.n} names`, "two filters cut together");
  b.same(filtersOf(two.chips[1].text)[0].lo, null, "a band that starts at the edge has no lower limit");
  b.same(two.chips.map((c) => c.more), answer(TRUTH, filtersOf(both)).others.map((x) => (x.length > namesOf(both).length ? "+" + (x.length - namesOf(both).length) : "")), "each chip says what it alone cuts");
  const again = await hostOf(page, "atr");
  await page.mouse.dblclick(again.x + again.w * 0.5, again.y + 10);
  await quiet(page);
  b.same((await stateOf(page)).chips.map((c) => c.text), [two.chips[1].text], "a double click clears a histogram's filter");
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
  const low = await read();
  b.same([low.role, low.name, low.text], ["slider", `${OPEN[1].label}, from`, "no lower limit"], "Tab reaches the lower slider");
  b.must(low.ring !== "none", "and it is seen");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await quiet(page);
  const moved = await read(), st = await stateOf(page), f = st.chips[0] ? filtersOf(st.chips[0].text)[0] : null;
  b.must(f && f.k === OPEN[1].k && f.lo !== null && f.hi === null, "the arrows set a lower limit");
  if (f) {
    b.same(moved.now, f.lo, "the slider says the limit it stands on");
    b.same(st.count, `${namesOf(st.chips[0].text).length} of ${WORLD.u.n} names`, "and the count follows");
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
  b.same(sec.count, `${namesOf("Energy or Utilities").length} of ${WORLD.u.n} names`, "two sectors add");
  b.same(await page.evaluate(() => [...document.querySelectorAll('.sc-sec[aria-pressed="true"]')].map((x) => x.dataset.s).sort()), ["Energy", "Utilities"], "and stand pressed");
  await page.click('.sc-sec[data-s="Energy"]');
  await page.click('.sc-sec[data-s="Utilities"]');
  await quiet(page);
  b.same((await stateOf(page)).chips, [], "pressing them again clears the filter");
  return finish(b, s);
}

async function words(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s;
  await page.keyboard.press("/");
  const blank = await stateOf(page);
  b.same([blank.focus, blank.sug], ["scQ", NAMED_SCREENS.map((x) => x.q)], "the slash key goes to the words, and an empty box offers the named screens' own");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await quiet(page);
  const lent = await stateOf(page);
  b.same([lent.words, lent.count, lent.hash, lent.sug], [NAMED_SCREENS[0].q, `${namesOf(NAMED_SCREENS[0].q).length} of ${WORLD.u.n} names`, "", []], "one that is picked is typed and previewed, and nothing is kept yet");
  await page.keyboard.press("Escape");
  b.same((await stateOf(page)).words, "", "Escape lets it go");
  await page.keyboard.type("iv rank under 40, no report in 21, energy or tech");
  await quiet(page);
  const typing = await stateOf(page), text = "IV percentile under 40, No report within 21 sessions, Energy or Technology";
  b.same(typing.chips.map((c) => [c.text, c.draft]), filtersOf(text).map((f) => [printFilter(f), true]), "the words show as drafts while they are typed");
  b.same(typing.count, `${namesOf(text).length} of ${WORLD.u.n} names`, "and the count previews them");
  b.same(typing.hash, "", "the address waits");
  b.same(typing.said, "IV rank is read as the one-year percentile.", "a reading that is not the word's own is said");
  await page.keyboard.press("Enter");
  await quiet(page);
  const kept = await stateOf(page);
  b.same([kept.words, kept.chips.map((c) => [c.text, c.draft]), kept.hash], ["", filtersOf(text).map((f) => [printFilter(f), false]), "#q=" + text], "Enter keeps them");
  b.same(kept.focus, "scQ", "and stays for the next words");
  await page.keyboard.type("banana, si over 2");
  await page.keyboard.press("Enter");
  await quiet(page);
  const odd = await stateOf(page);
  b.same([odd.words, odd.said, odd.chips.length], ["banana", "\u201cbanana\u201d is not understood.", 4], "what it does not know is named and left in the box, and the rest applies");
  b.same(odd.count, `${namesOf(text + ", short interest over 2%").length} of ${WORLD.u.n} names`, "with the right count");
  await page.keyboard.press("Escape");
  b.same((await stateOf(page)).words, "", "Escape empties the box");
  await page.keyboard.type("iv p");
  await quiet(page);
  const offer = await stateOf(page);
  b.must(offer.sug.some((x) => /IV percentile/i.test(x)), `an unfinished word is completed: ${offer.sug}`);
  b.same(offer.said, "", "and is not called unknown while it can still be finished");
  await page.keyboard.press("ArrowDown");
  b.same(await page.evaluate(() => { const id = document.getElementById("scQ").getAttribute("aria-activedescendant"), n = id && document.getElementById(id); return n ? n.getAttribute("aria-selected") : null; }), "true", "the arrow picks one for a screen reader too");
  await page.keyboard.press("Enter");
  b.must(/^iv percentile $/i.test((await stateOf(page)).words), "Enter takes it into the box");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  const lone = WORLD.u.t[40];
  await page.keyboard.type(lone.toLowerCase());
  await quiet(page);
  await page.keyboard.press("Enter");
  await until(page, (t) => (document.getElementById("scPkT") || {}).textContent === t, lone, "the peek of a typed ticker", b.bad);
  await page.click(".sc-chip .sc-ct");
  await quiet(page);
  const edit = await stateOf(page);
  b.same([edit.words, edit.focus, edit.chips.filter((c) => c.draft).length], ["IV percentile under 40", "scQ", 1], "a chip opens in words to be changed");
  await page.keyboard.type("iv percentile over 60");
  await page.keyboard.press("Enter");
  await quiet(page);
  b.must((await stateOf(page)).chips.some((c) => c.text === "IV percentile over 60"), "and comes back changed");
  const before = (await stateOf(page)).chips.length;
  await page.click(".sc-chip .sc-cx");
  await quiet(page);
  const cut = await stateOf(page);
  b.same([cut.chips.length, cut.focus], [before - 1, "sc-cx"], "its cross removes it, and the focus waits on the next cross");
  await page.click(".sc-clear");
  await quiet(page);
  const bare = await stateOf(page);
  b.same([bare.count, bare.focus], [`${WORLD.u.n} names`, "scQ"], "Clear removes every one and leaves the box ready");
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
  b.same((await stateOf(page)).count, `0 of ${WORLD.u.n} names`, "a filter no name passes");
  await page.focus("#scNone button");
  await page.keyboard.press("Enter");
  await quiet(page);
  const again = await stateOf(page);
  b.same([again.count, again.focus], [`${WORLD.u.n} names`, "scT"], "the way back offered in its place gives the focus to the names");
  await page.focus("#scQ");
  await page.keyboard.type("price over 1, market cap over 1b, iv percentile under 99, rsi over 1, true range under 90%, typical day under 90%, relative volume over 0.01, 30-day iv under 900%");
  await page.keyboard.press("Enter");
  await quiet(page);
  await page.keyboard.type("short interest under 90%");
  await page.keyboard.press("Enter");
  await quiet(page);
  await until(page, () => document.getElementById("scChips").dataset.more, null, "the strip saying there is more", b.bad);
  const long = await page.evaluate(() => { const strip = document.getElementById("scChips"), v = strip.getBoundingClientRect(), l = [...strip.querySelectorAll(".sc-chip")], r = l[l.length - 1].getBoundingClientRect(), c = document.querySelector(".sc-clear"), q = c.getBoundingClientRect(); return [l.length, strip.scrollWidth > strip.clientWidth, strip.dataset.more, r.left >= v.left && r.right <= v.right, document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2) === c]; });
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
  await page.click(head("ivp"));
  await same([{ k: "ivp", d: -1 }], "a header sorts, high first, ties by size, absent last");
  b.same((await stateOf(page)).heads.filter((h) => h.sort).map((h) => [h.k, h.sort]), [["ivp", "descending"]], "and says which way");
  await page.click(head("ivp"));
  await same([{ k: "ivp", d: 1 }], "again turns it round");
  await page.click(head("sec"));
  await same([{ k: "sec", d: 1 }], "text sorts from A");
  await page.click(head("chg"), { modifiers: ["Shift"] });
  await same([{ k: "sec", d: 1 }, { k: "chg", d: -1 }], "shift adds a second key");
  b.same((await stateOf(page)).heads.filter((h) => h.nth).map((h) => [h.k, h.nth]), [["sec", "1"], ["chg", "2"]], "and both are numbered");
  await page.click('.sc-m[data-k="erq"] .sc-mn');
  await same([{ k: "erq", d: -1 }], "a measure's name sorts by it");
  const st = await stateOf(page);
  b.must(st.heads.some((h) => h.k === "erq"), "and adds its column");
  b.same(st.hash, "#sort=erq:-1&cols=ivp,erq", "the address holds the sort and the columns");
  await page.click(head("t"));
  await same([{ k: "t", d: 1 }], "tickers sort from A");
  await page.hover("#scHead th:has([data-k=erq])");
  await page.click("#scHead th:has([data-k=erq]) .sc-off");
  await quiet(page);
  b.same((await stateOf(page)).hash, "#sort=t:1&cols=ivp", "a column's cross takes it away");
  await page.focus("#scT");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await quiet(page);
  b.same((await stateOf(page)).heads.filter((h) => h.sort).map((h) => h.k), ["nm"], "the headers answer the arrows and Enter");
  return finish(b, s);
}

async function address(browser, o) {
  const b = book(), hash = "q=Energy+or+Healthcare,+IV+percentile+under+70&sort=si:-1,mcap:1&cols=si,rvol&x=vrp&y=ivp", s = await openScreen(browser, { ...o, world: WORLD, size: [1920, 1080], hash }), { page } = s;
  await until(page, () => document.getElementById("scMapC"), null, "the scatter of the address", b.bad);
  const text = "Healthcare or Energy, IV percentile under 70", sort = [{ k: "si", d: -1 }, { k: "mcap", d: 1 }], first = await stateOf(page);
  b.same(first.count, `${namesOf(text).length} of ${WORLD.u.n} names`, "an address opens its filters");
  b.same((await rowsOf(page)).slice(0, 10).map((r) => r.t), namesOf(text, sort).slice(0, 10), "its sort");
  b.must(["si", "rvol"].every((k) => first.heads.some((h) => h.k === k)), "its columns");
  b.same(await page.evaluate(() => [document.getElementById("scAxX").value, document.getElementById("scAxY").value]), ["vrp", "ivp"], "and its scatter");
  await page.click(".sc-chip .sc-cx");
  await quiet(page);
  await page.click('#scHead [data-k="px"]');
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
  b.same((await stateOf(direct.page)).count, `${namesOf("Utilities").length} of ${WORLD.u.n} names`, "an address wins over the cookie");
  await direct.page.close();
  const odd = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=%E0%A4%A,over+nine&sort=__proto__:1,constructor:-1&cols=toString,si,si&x=hasOwnProperty&y=ivp", cookie: "%E0%A4%A" });
  b.same([(await stateOf(odd.page)).count, odd.errors], [`${WORLD.u.n} names`, []], "a broken address and a broken cookie open the page at rest");
  await odd.ctx.close();
  return finish(b, s);
}

async function table(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK }), { page } = s, want = namesOf("");
  await page.focus("#scT");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await quiet(page);
  let st = await stateOf(page), rows = await rowsOf(page);
  b.same(rows.filter((r) => r.on).map((r) => r.t), [want[2]], "the arrows move a row at a time");
  b.same(await page.evaluate(() => { const n = document.getElementById(document.getElementById("scT").getAttribute("aria-activedescendant")); return n ? [n.getAttribute("aria-selected"), n.querySelector(".sc-tk").textContent] : null; }), ["true", want[2]], "and a screen reader is told which");
  b.same(st.peek, want[2], "the peek follows");
  await page.keyboard.press("End");
  await quiet(page);
  await quiet(page);
  rows = await rowsOf(page);
  b.same(rows.slice(-3).map((r) => [r.at, r.t]), want.slice(-3).map((t, i) => [want.length - 3 + i, t]), "End reaches the last row");
  b.must(rows.length < 60, "with only the near rows in the page");
  const seen = await page.evaluate(() => { const r = document.querySelector('#scRows tr[aria-selected="true"]').getBoundingClientRect(), c = document.getElementById("scRows").getBoundingClientRect(); return r.top >= c.top - 1 && r.bottom <= c.bottom + 1; });
  b.must(seen, "and shows it");
  const inOrder = () => { const l = [...document.querySelectorAll("#scRows tr")].filter((r) => r._i >= 0).map((r) => Number(r.getAttribute("aria-rowindex"))); return l.every((v, i) => !i || v > l[i - 1]); };
  await page.evaluate(() => { document.getElementById("scRows").scrollTop = 1800; });
  await quiet(page);
  await until(page, inOrder, null, "the rows after a scroll in the order read aloud", b.bad);
  rows = await rowsOf(page);
  b.same(rows.map((r) => r.t), want.slice(rows[0].at, rows[0].at + rows.length), "a scroll lands on the right rows");
  b.must(rows[0].at * 32 <= 1800 && rows[rows.length - 1].at * 32 >= 1800 + 600, "and fills the view");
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

const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const pcOf = (k, i) => Math.round(100 * shareAtOrBelow(TRUTH.cells[k], TRUTH.cells[k][i]));
const lower = (list) => (list.length ? list.sort((x, y) => x - y)[Math.ceil(list.length / 2) - 1] : null);
const LEAN = (() => {
  const world = worldOf({ seed: 31, n: 300 }), { u } = world, at = u.sectors.indexOf("Energy");
  ["si", "rvol", "ivp", "gexAdv", "dex"].forEach((k, j) => { const top = Math.max(...u.cols[k].filter((v) => v !== null)); u.t.forEach((_, i) => { if (u.sec[i] === at && i % (j + 3)) u.cols[k][i] = top - (i % 7); }); });
  return { world, truth: { u, rel: world.rel, cells: truthOf(u) } };
})();
function findingsOf(text, truth = TRUTH) {
  const { cells } = truth, stands = (k, i) => Math.round(100 * shareAtOrBelow(cells[k], cells[k][i])), filters = filtersOf(text), set = answer(truth, filters).pass, held = new Set(filters.flatMap((f) => (f.k ? [f.k, ...KIN[f.k]] : []))), all = [], out = [], seen = new Set();
  for (const m of OPEN) {
    const col = cells[m.k], every = col.filter((v) => v !== null), mine = set.filter((i) => col[i] !== null), N = every.length, n = mine.length;
    if (n < 8 || held.has(m.k)) continue;
    const mid = (v) => every.filter((x) => x < v).length + (every.filter((x) => x === v).length + 1) / 2, mean = (N + 1) / 2, spread = every.reduce((a, v) => a + (mid(v) - mean) ** 2, 0) / N;
    const z = n < N && spread ? (mine.reduce((a, i) => a + mid(col[i]), 0) / n - mean) / Math.sqrt((spread / n) * ((N - n) / (N - 1))) : 0, at = lower(mine.map((i) => stands(m.k, i)));
    if (Math.abs(z) >= 4 && Math.abs(at - 50) >= 12) all.push({ k: m.k, z: Math.abs(z), text: `${m.label} ${at > 50 ? "high" : "low"} median ${nth(at)}` });
  }
  for (const f of all.sort((x, y) => y.z - x.z)) { if (seen.has(f.k) || out.length === 3) continue; out.push(f.text); for (const k of [f.k, ...KIN[f.k]]) seen.add(k); }
  return out;
}
const toldOf = (page) => page.evaluate(() => [...document.querySelectorAll("#scPeek .sc-same .sc-sm, #scPeek .sc-same .sc-pn")].map((x) => (x.children.length ? [...x.children].map((y) => y.textContent).join(" ") : x.textContent)));
const NOTHING = "No other measure stands out.";
const firstLine = (page) => page.evaluate(() => Math.round(2 * document.querySelector("#scPeek .sc-p").getBoundingClientRect().top) / 2);

async function peek(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name), filter = "Technology or Energy or Healthcare, IV percentile under 80", want = namesOf(filter);
  let stood = null;
  if (wants("name") || wants("still")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=" + encodeURIComponent(filter) }), { page } = s;
    await page.waitForFunction(() => document.querySelector("#scPkT"), null, { timeout: patience.ms });
    stood = await firstLine(page);
    if (wants("still")) {
      const many = new Set(), still = [], kinds = new Set();
      for (const text of ["market cap under 2B", "IV percentile under 20", filter]) {
        await page.evaluate((q) => { location.hash = "q=" + encodeURIComponent(q); }, text);
        await counted(page, namesOf(text).length, b.bad);
        await quiet(page);
        const found = findingsOf(text);
        many.add(found.length);
        b.same(await toldOf(page), found.length ? found : [NOTHING], `what else is true of ${text}`);
        b.same(await firstLine(page), stood, `the lines stand where they stood under ${text}`);
      }
      b.must(many.has(0) && many.size > 1, `sets with and without a finding were read, not ${[...many]}`);
      await page.focus("#scT");
      await page.keyboard.press("ArrowDown");
      await until(page, () => document.querySelector("#scPeek .sc-pm > .sc-pn"), null, "a word on the live price", b.bad);
      await page.keyboard.press("Home");
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press("ArrowDown");
        await quiet(page);
        still.push(await firstLine(page));
        kinds.add(await page.evaluate(() => `${document.querySelectorAll(".sc-kb").length ? "with" : "without"} partners, ${document.querySelector(".sc-live") ? "live" : "not live"}`));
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
    const s = await openScreen(browser, { ...o, world: LEAN.world, size: DESK, hash: "q=Energy", before: (p) => p.addInitScript(() => { window.requestIdleCallback = () => 0; }), answers: { "/api/flows/relations": later } }), { page } = s;
    b.same(found.length, 3, "the leaning set has three findings");
    b.same(await toldOf(page), found, "the three strongest are told, and none that repeats another");
    if (stood !== null) b.same(await firstLine(page), stood, "in the room that none would take");
    b.must(!s.asked.includes("/api/flows/relations"), "related names are not asked for before they are needed");
    await page.focus("#scT");
    await page.keyboard.press("ArrowDown");
    await until(page, () => /Loading related names/.test((document.querySelector(".sc-kin") || {}).textContent), null, "the word that related names are loading", b.bad);
    const early = await firstLine(page);
    b.must(s.asked.includes("/api/flows/relations") && Boolean(release), "opening a name asks for its related names");
    if (release) release();
    await until(page, () => document.querySelector(".sc-kin") && !/Loading/.test(document.querySelector(".sc-kin").textContent), null, "the related names", b.bad);
    b.same(await firstLine(page), early, "and their arrival moves nothing");
    await finish(b, s);
  }
  return b;
}

async function looked(b, page, filter, want) {
  const { pass, sets } = answer(TRUTH, filtersOf(filter));
  const lines = () => page.evaluate(() => [...document.querySelectorAll("#scPeek .sc-p")].map((p) => ({ n: p.querySelector(".n").textContent, v: p.querySelector(".v").textContent, dot: p.querySelector(".dt").hidden ? null : Number(p.querySelector(".dt").style.getPropertyValue("--p")), set: p.querySelector(".md").hidden ? null : Number(p.querySelector(".md").style.getPropertyValue("--p")), gone: p.hasAttribute("data-gone"), why: p.title, said: p.querySelector(".visually-hidden").textContent, tr: p.querySelector(".tr").getBoundingClientRect().width })));
  const spot = (pc) => Math.min(1, Math.max(0, (pc - 5) / 90));
  const valued = (k) => pass.filter((i) => TRUTH.cells[k][i] !== null), middle = (k) => lower(valued(k).map((i) => pcOf(k, i)));
  const group = await lines();
  b.same(group.map((l) => l.n), OPEN.map((m) => m.label), "the pane holds every measure");
  b.same(group.map((l) => l.v), OPEN.map((m) => whole(m.k, lower(valued(m.k).map((i) => TRUTH.cells[m.k][i])))), "for a set each reads the median of its names");
  b.same(group.map((l) => l.said), OPEN.map((m) => `, the set's median, ${nth(middle(m.k))} percentile`), "and says where that median stands");
  b.must(group.every((l, i) => Math.abs(l.set - spot(middle(OPEN[i].k))) < 0.002 && l.dot === null), "and marks it on the track");
  await page.focus("#scT");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
  await quiet(page);
  const t = want[3], i = WORLD.u.t.indexOf(t), one = await lines();
  b.same((await stateOf(page)).peek, t, "the row in focus fills the pane");
  OPEN.forEach((m, at) => {
    const v = TRUTH.cells[m.k][i];
    if (m.k === "ed") b.must(v === null || one[at].v.startsWith(said("ed", v)), "the next report is counted in sessions"); else b.same(one[at].v, whole(m.k, v), `${t}'s ${m.k}`);
    if (v === null) b.must(one[at].gone && one[at].dot === null && one[at].why !== m.def, `${m.k} is absent with its reason and no dot`);
    else b.must(Math.abs(one[at].dot - spot(pcOf(m.k, i))) < 0.002, `${m.k}'s dot stands at its percentile, not at ${one[at].dot}`);
  });
  b.must(one.every((l) => l.tr > 40), "each measure has a track");
  await until(page, () => document.querySelector(".sc-kin") && !/Loading/.test(document.querySelector(".sc-kin").textContent), null, "the related names", b.bad);
  const kin = await page.evaluate(() => [...document.querySelectorAll(".sc-kb")].map((k) => [k.firstChild.textContent, k.lastChild.textContent]));
  const at = WORLD.rel.t.indexOf(t), mine = new Map();
  WORLD.rel.p.forEach((l, a) => { for (let q = 0; q < l.length; q += 2) { const c = l[q], r = l[q + 1]; if (a === at || c === at) { const other = a === at ? c : a; if (!mine.has(other) || a === at) mine.set(other, Math.max(r, mine.get(other) || 0)); } } });
  b.must(kin.length === Math.min(5, mine.size) && kin.every(([k]) => mine.has(WORLD.rel.t.indexOf(k))), `the strongest related names, not ${kin}`);
  b.must(kin.every(([, r], q) => !q || Number(r) <= Number(kin[q - 1][1])), "strongest first");
  b.same(await page.evaluate(() => document.querySelector(".sc-open").getAttribute("href")), "/flows/ticker/?t=" + t, "Open goes to the name's page");
  const bare = want.findIndex((x, q) => q > 3 && ["im30", "rd"].every((k) => TRUTH.cells[k][WORLD.u.t.indexOf(x)] === null)), REASONS = { im30: "the feed gave no value", rd: "no report with a stated hour" };
  await page.focus("#scT");
  for (let q = 3; q < bare; q++) await page.keyboard.press("ArrowDown");
  await quiet(page);
  const two = await lines();
  b.same((await stateOf(page)).peek, want[bare], "a name that lacks two figures");
  for (const [k, reason] of Object.entries(REASONS)) { const l = two[OPEN.findIndex((m) => m.k === k)]; b.same([l.v, l.gone, l.dot, l.why, l.said], [DASH, true, null, reason, ", " + reason], `its ${k} is a dash with the reason`); }
  const out = WORLD.u.t.find((x) => !want.includes(x));
  await page.fill("#scQ", out);
  await page.keyboard.press("Enter");
  await until(page, (x) => document.getElementById("scPkT").textContent === x, out, "a name outside the set", b.bad);
  const lost = await page.evaluate(() => (document.querySelector(".sc-lost") || {}).textContent || ""), j = WORLD.u.t.indexOf(out);
  b.same(lost, "Fails " + filtersOf(filter).filter((_, q) => !sets[q].has(j)).map(printFilter).join("; "), "a name outside the set says which filters it fails");
}

async function scatter(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=IV+percentile+under+80" }), { page } = s;
  await page.click("#scMap");
  if (!(await until(page, () => document.getElementById("scMapC") && document.getElementById("scMapC").width > 300, null, "the scatter", b.bad))) return finish(b, s);
  await quiet(page);
  const about = () => page.evaluate(() => { const c = document.getElementById("scMapC"), r = c.getBoundingClientRect(); return { label: c.getAttribute("aria-label"), box: [r.left, r.top, r.width, r.height], said: document.querySelector(".sc-ms-n").textContent }; });
  const a = await about(), pass = answer(TRUTH, filtersOf("IV percentile under 80")).pass, both = pass.filter((i) => TRUTH.cells.vrp[i] !== null && TRUTH.cells.ivp[i] !== null);
  const rank = (k) => { const v = both.map((i) => TRUTH.cells[k][i]); return v.map((x) => v.filter((y) => y < x).length + (v.filter((y) => y === x).length + 1) / 2); };
  const x = rank("vrp"), y = rank("ivp"), m = (both.length + 1) / 2, dot = (p, q) => p.reduce((c, v, i) => c + (v - m) * (q[i] - m), 0), rho = dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y));
  const text = (Math.round(Math.abs(rho) * 100) / 100).toFixed(2), sign = text === "0.00" ? "" : rho < 0 ? MINUS : "+";
  b.must(a.label.startsWith(`${both.length} names, IV less realised along the foot and IV percentile up the side.`), `the picture is described: ${a.label.slice(0, 80)}`);
  b.must(a.said.startsWith(`correlation ${sign}${text}`), `the rank correlation is ${sign}${text}, not ${a.said}`);
  const [L, T, W, H] = a.box, cx = ENGINE.columnOf(S, "vrp"), cy = ENGINE.columnOf(S, "ivp"), { placeOf } = await import("../../shared/flows-screen-bins.js");
  const spot = (i) => [52 + placeOf(cx.axis, TRUTH.cells.vrp[i]) * (W - 66), 8 + (1 - placeOf(cy.axis, TRUTH.cells.ivp[i])) * (H - 34)];
  const inked = await page.evaluate((list) => { const c = document.getElementById("scMapC"), g = c.getContext("2d"), d = c.width / c.getBoundingClientRect().width; return list.map(([px, py]) => { const im = g.getImageData(Math.round((px - 5) * d), Math.round((py - 5) * d), Math.round(10 * d), Math.round(10 * d)).data; let n = 0; for (let i = 0; i < im.length; i += 4) if (im[i + 3] > 120 && im[i + 2] > im[i] + 40) n++; return n; }); }, both.slice(0, 60).map(spot));
  b.must(inked.filter((n) => n > 4).length >= 57, `each passing name stands at its two values: ${inked.filter((n) => n > 4).length} of 60 do`);
  await page.mouse.move(L + 52 + (W - 66) * 0.3, T + 8 + (H - 34) * 0.25);
  await page.mouse.down();
  await page.mouse.move(L + 52 + (W - 66) * 0.6, T + 8 + (H - 34) * 0.6, { steps: 4 });
  await page.mouse.move(L + 52 + (W - 66) * 0.7, T + 8 + (H - 34) * 0.75, { steps: 4 });
  await page.mouse.up();
  await quiet(page);
  const st = await stateOf(page), f = filtersOf(st.chips.map((c) => c.text).join(", "));
  b.same(f.map((g) => g.k).sort(), ["ivp", "vrp"], "a box filters both measures");
  b.same(st.count, `${namesOf(st.chips.map((c) => c.text).join(", ")).length} of ${WORLD.u.n} names`, "and the count is the box's");
  const iv = f.find((g) => g.k === "ivp"), pr = f.find((g) => g.k === "vrp"), near = (g, col, lo, hi, u) => Math.abs(placeOf(col.axis, g.lo * u) - lo) < 0.03 && Math.abs(placeOf(col.axis, g.hi * u) - hi) < 0.03;
  b.must(iv && pr && near(iv, cy, 0.25, 0.75, 1) && near(pr, cx, 0.3, 0.7, 10), "with the limits the box was drawn to");
  b.must(/x=vrp&y=ivp/.test(st.hash), "the address holds the axes");
  await page.selectOption("#scAxX", "si");
  await quiet(page);
  b.must((await about()).label.includes("Short interest along the foot"), "an axis can be changed");
  await page.selectOption("#scAxY", "si");
  await quiet(page);
  b.must((await about()).label.includes("IV percentile along the foot and Short interest up the side"), "naming the other axis's measure turns the picture round, never a measure against itself");
  await page.selectOption("#scAxY", "ivp");
  await quiet(page);
  await page.selectOption("#scAxX", "vrp");
  await page.mouse.dblclick(L + 52 + (W - 66) * 0.5, T + 8 + (H - 34) * 0.12);
  await quiet(page);
  b.same((await stateOf(page)).chips, [], "a double click clears both");
  await page.click("#scMap");
  await quiet(page);
  b.must(await page.evaluate(() => document.getElementById("scMapP").hidden) && !/x=/.test((await stateOf(page)).hash), "the button puts it away");
  return finish(b, s);
}

async function menus(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=Energy&sort=si:-1" }), { page } = s;
  const clip = await s.ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "https://screen.test" }).then(() => true, () => false);
  const open = () => page.evaluate(() => { const p = document.getElementById("fxPop"); return Boolean(p) && p.matches(":popover-open"); });
  const rows = () => page.evaluate(() => [...document.querySelectorAll("#fxPop .sc-row")].map((r) => [r.querySelector("b").textContent, r.querySelector("em") ? r.querySelector("em").textContent : null]));
  const held = () => page.evaluate(() => navigator.clipboard.readText());
  await page.click("#scNamed");
  await quiet(page);
  b.same(await rows(), NAMED_SCREENS.map((x) => [x.name, String(namesOf(x.q).length)]), "Screens lists each named screen with its count");
  await page.click("#scNamed");
  await quiet(page);
  b.same(await open(), false, "its button closes it again");
  await page.click("#scNamed");
  await page.click("#fxPop .sc-row >> nth=5");
  await counted(page, namesOf(NAMED_SCREENS[5].q).length, b.bad, "the named screen that was picked");
  b.same((await stateOf(page)).chips.map((c) => c.text), filtersOf(NAMED_SCREENS[5].q).map(printFilter), "and its words are the filters");
  b.must(!(await open()), "and the menu is away");
  await page.goBack();
  await counted(page, namesOf("Energy").length, b.bad, "the screen before it");
  const copy = async (at) => { await page.click("#scCopy"); await page.click(`#fxPop .sc-row >> nth=${at}`); await quiet(page); return held(); };
  if (clip) {
    b.same(await copy(0), await page.evaluate(() => location.href), "Copy gives the address");
    b.same(await copy(1), namesOf("Energy", [{ k: "si", d: -1 }]).join(", "), "the tickers in the table's order");
    b.same(await copy(2), "Energy", "and the question in words");
  }
  await page.click(".sc-id .ui-info");
  await quiet(page);
  b.must((await open()) && (await page.evaluate(() => document.getElementById("fxPop").textContent)).includes("Grey bars are every name"), "the info button says how to read it");
  await page.keyboard.press("Escape");
  await quiet(page);
  b.must(!(await open()) && /^ui-info/.test((await stateOf(page)).focus), "Escape closes it and gives the focus back");
  await page.keyboard.press("Control+K");
  await page.keyboard.type("scre");
  await quiet(page);
  const found = () => page.evaluate(() => [...document.querySelectorAll("#fxPalL [role=option]")].slice(0, 1).map((r) => [r.querySelector("b").textContent, r.querySelector("span").textContent]));
  b.same(await found(), [["Screener", "Page"]], "the site's search finds this page by name");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("polit");
  await page.keyboard.press("Enter");
  await page.waitForURL(/political/, { timeout: patience.ms }).catch(() => null);
  b.same(s.left, ["/flows/political/"], "and Enter opens the page it found");
  return finish(b, s, { silent: true });
}

async function phone(browser, o) {
  const b = book(), s = await openScreen(browser, { ...o, world: WORLD, size: PHONE, touch: true }), { page } = s, cdp = await s.ctx.newCDPSession(page);
  const finger = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const drag = async (from, to, end = true) => { await finger("touchStart", ...from); for (let i = 1; i <= 8; i++) { await finger("touchMove", from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await page.waitForTimeout(12); } if (end) await finger("touchEnd"); };
  const rows = await rowsOf(page), st = await stateOf(page);
  b.must(rows.slice(0, 5).every((r) => r.tall === 56), "a row is 56 px tall");
  b.same(st.heads.map((h) => h.k), ["t", "mcap", "chg"], "a row holds the name, the sort measure and the change");
  b.must(rows.slice(0, 5).every((r) => r.nm && r.cells.mcap && r.cells.chg), "with its company under the ticker");
  b.must(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), "nothing scrolls but the list");
  const small = await page.evaluate(() => [...document.querySelectorAll("#sc button, #sc a, #sc [role=slider]")].filter((e) => e.offsetWidth && !e.closest("dialog") && !e.closest("td") && !e.closest(".sc-rail")).map((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || x > innerWidth || y > innerHeight) return null; let up = 0, down = 0; while (up < 22 && e.contains(document.elementFromPoint(x, y - up - 1))) up++; while (down < 22 && e.contains(document.elementFromPoint(x, y + down + 1))) down++; return up + down < 40 ? `${e.id || e.className} ${up + down}` : null; }).filter(Boolean));
  b.same(small, [], "every control is tall enough for a thumb");
  await page.tap("#scSort");
  await page.waitForSelector(".sc-menu .sc-row", { timeout: patience.ms });
  await page.locator(".sc-row", { hasText: "Short interest" }).tap();
  await quiet(page);
  b.same((await stateOf(page)).heads.map((h) => h.k), ["t", "si", "chg"], "Sort changes the measure a row shows");
  b.same((await rowsOf(page)).slice(0, 8).map((r) => r.t), namesOf("", [{ k: "si", d: -1 }]).slice(0, 8), "and the order");
  await page.waitForTimeout(400);
  await page.tap("#scMeas");
  await quiet(page);
  const h = await hostOf(page, "chg");
  await drag([h.x + 4, h.y + 18], [h.x + h.w * 0.5, h.y + 20], false);
  await quiet(page);
  const mid = await page.evaluate(() => [document.getElementById("scSheet").open, document.getElementById("scSheetC").textContent]), now = await stateOf(page);
  b.must(mid[0] && now.chips.length === 1 && filtersOf(now.chips[0].text)[0].lo !== null, "a thumb drags a handle");
  if (now.chips.length) b.same(mid[1], `${namesOf(now.chips[0].text).length} of ${WORLD.u.n} names`, "the sheet's count follows while the thumb is down");
  b.same(now.hash, "#sort=si:-1&cols=si", "the address waits for the thumb to lift");
  await finger("touchEnd");
  await quiet(page);
  b.must(/q=Up at least/.test((await stateOf(page)).hash), "then holds it");
  const wide = await page.evaluate(() => { const t = document.querySelector('.sc-m[data-k="chg"] .sc-th').getBoundingClientRect(); return [t.width, t.height]; });
  b.must(wide[0] >= 44 && wide[1] >= 44, `a handle is ${wide.map(Math.round)} px, not a thumb wide`);
  await page.waitForTimeout(300);
  await drag([120, 90], [120, 330]);
  await until(page, () => !document.getElementById("scSheet").open, null, "a pull closes the sheet", b.bad);
  await quiet(page);
  b.must(await page.evaluate(() => document.getElementById("scRail").contains(document.getElementById("scMs"))), "and the histograms go home");
  await page.locator('#scRows tr[aria-rowindex="3"]').tap();
  await quiet(page);
  const p = await stateOf(page);
  b.same([p.sheet, p.peek], [true, namesOf(now.chips[0].text, [{ k: "si", d: -1 }])[1]], "a tap on a row peeks at it");
  b.same(s.left, [], "without leaving the page");
  await page.tap("#scSheetX");
  await quiet(page);
  b.same((await stateOf(page)).sheet, false, "the cross closes it");
  await finish(b, s);
  const next = await openScreen(browser, { ...o, world: WORLD, size: PHONE, touch: true, hash: "q=IV+percentile+under+60,+Energy" }), two = next.page;
  const after = async (what) => { await what.tap(); await quiet(two); const v = await stateOf(two); return [v.chips.length, v.focus === "scQ"]; };
  b.same([await after(two.locator(".sc-chip .sc-cx").first()), await after(two.locator(".sc-chip .sc-cx").first())], [[1, false], [0, false]], "removing a filter opens no keyboard");
  const second = two.locator(".sc-pill").nth(1), told = await second.locator("small").textContent();
  await second.tap();
  await quiet(two);
  b.same((await stateOf(two)).count, `${told} of ${WORLD.u.n} names`, "a tap opens the screen under the thumb, with the count it promised");
  b.same(await after(two.locator(".sc-clear")), [0, false], "nor does Clear open one");
  await two.tap("#scMap");
  await until(two, () => document.querySelectorAll(".sc-sl small").length === 2, null, "the scatter's menus", b.bad);
  b.same(await two.evaluate(() => [...document.querySelectorAll(".sc-sl")].map((e) => { const l = e.querySelector("small"), a = l.getBoundingClientRect(), c = e.getBoundingClientRect(); return [l.textContent, a.width > 0 && a.top >= c.top && a.bottom < c.top + c.height * 0.55, e.querySelector("select").id]; })), [["Up", true, "scAxY"], ["Across", true, "scAxX"]], "each menu of the scatter says which way it runs");
  return finish(b, next);
}

async function states(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name), J = (body, status = 200, headers = {}) => ({ status, contentType: "application/json", headers, body: JSON.stringify(body) });
  const say = async (answers, extra = {}) => { const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, answers, ...extra }); await quiet(s.page); return s; };
  const none = (page) => page.evaluate(() => [document.getElementById("sc").dataset.state, document.getElementById("scNone").innerText.replace(/\s+/g, " ").trim(), document.getElementById("scNone").hidden]);
  const probe = WORLD.rel.t[3], only = `${namesOf("Energy").length} of ${WORLD.u.n} names`;
  if (wants("pending")) {
    const s = await say({ "/api/flows/universe": () => J({ status: "pending" }) });
    b.same(await none(s.page), ["pending", "The nightly universe has not been written yet.", false], "a night not written yet says so");
    await finish(b, s);
  }
  if (wants("failed")) {
    const s = await say({ "/api/flows/universe": (u, n) => (n === 1 ? J({}, 503) : null) || J(WORLD.u) });
    b.same(await none(s.page), ["failed", "The nightly universe did not load. Retry", false], "a failed read says so and offers another");
    if (await s.page.locator("#scNone button").count()) await s.page.click("#scNone button");
    await counted(s.page, WORLD.u.n, b.bad, "the names after Retry");
    await finish(b, s);
  }
  if (wants("empty")) {
    const s = await say({ "/api/flows/universe": () => J({ v: 1, status: "unavailable", n: 0, t: [], sectors: [], sec: [], units: {}, cols: {}, counts: {} }) });
    b.same((await none(s.page))[1], "The nightly universe holds no names.", "an empty universe says so");
    await finish(b, s);
  }
  if (wants("relations")) {
    let s = await say({ "/api/flows/relations": () => J({}, 503) }, { hash: `q=Moves+with+${probe},+Energy` });
    await s.page.waitForFunction(() => /did not load/.test((document.querySelector(".sc-chip .sc-ct") || {}).title || ""), null, { timeout: patience.ms }).catch(() => b.bad.push("a filter that cannot apply never says why"));
    const st = await stateOf(s.page);
    b.same(st.chips.map((c) => c.off), [true, false], "a filter whose data did not load is struck out");
    b.same(st.count, only, "and cuts nothing");
    await s.page.focus("#scT");
    await s.page.keyboard.press("ArrowDown");
    await quiet(s.page);
    b.same(await s.page.evaluate(() => (document.querySelector(".sc-kin .sc-pn") || {}).textContent || ""), "Related names did not load.", "and a name's quick look says so");
    await finish(b, s);
    s = await say({}, { hash: `q=Moves+with+${probe}` });
    await counted(s.page, namesOf(`Moves with ${probe}`).length, b.bad, "the names that move with one");
    await finish(b, s);
  }
  if (wants("shed")) {
    const s = await say({}, { hash: "q=ADX+over+20,+Energy" }), st = await stateOf(s.page);
    b.must(st.chips[0].off && /not published/.test(st.chips[0].why) && st.count === only, "a measure the run shed is struck out with its reason");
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

async function live(browser, o, { pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name), wide = { ...o, world: WORLD, size: [1920, 1080] }, F = WORLD.strips.rows, J = (body, state) => ({ contentType: "application/json", headers: freshHeaders(state), body: JSON.stringify(body) });
  let s;
  if (wants("live")) {
    s = await openScreen(browser, wide);
    await until(s.page, () => document.querySelector("#scHead .c-live"), null, "the live column", b.bad);
    const st = await stateOf(s.page), rows = await rowsOf(s.page);
    b.must(st.heads.some((h) => h.k === "live" && h.text === "Live 21:41 TRT"), `live prices are labelled with their time: ${(st.heads.find((h) => h.k === "live") || {}).text}`);
    for (const r of rows.slice(0, 12)) {
      const q = F[r.t], pct = q ? (Math.round(Math.abs(q[1]) * 1e4) / 100).toFixed(2) + "%" : "";
      b.same(r.live, q ? `${q[0].toFixed(2)} ${/[1-9]/.test(pct) ? (q[1] < 0 ? MINUS : "+") : ""}${pct}` : DASH, `${r.t}'s live price`);
      b.same(r.cells.px, said("px", TRUTH.cells.px[WORLD.u.t.indexOf(r.t)]), `${r.t}'s close stays the nightly's`);
    }
    await finish(b, s);
  }
  if (wants("closed")) {
    s = await openScreen(browser, { ...wide, answers: { "/api/flows/lk": () => J(WORLD.strips, "closed") } });
    await until(s.page, () => document.querySelector("#scHead .c-live"), null, "the closed session's column", b.bad);
    b.must((await stateOf(s.page)).heads.some((h) => h.k === "live" && h.text === "Latest Aug 25"), "a closed session is not called live");
    await finish(b, s);
  }
  if (wants("none")) for (const [why, body, state] of [["stale", WORLD.strips, "stale"], ["of the nightly's own session", { ...WORLD.strips, session: WORLD.u.sessionDate }, "live"], ["pending", { status: "pending" }, "pending"]]) {
    s = await openScreen(browser, { ...wide, answers: { "/api/flows/lk": () => J(body, state) } });
    for (let i = 0; i < patience.ms / 100 && !s.asked.some((x) => x.startsWith("/api/flows/lk")); i++) await s.page.waitForTimeout(100);
    b.must(s.asked.some((x) => x.startsWith("/api/flows/lk")), `the ${why} row was asked for`);
    await s.page.waitForTimeout(250);
    b.must(!(await stateOf(s.page)).heads.some((h) => h.k === "live"), `a ${why} row makes no column`);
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

const CLIP_OK = ".c-nm, .sc-co, .sc-stamp, .sc-said, .sc-pt p, .sc-sug small, .sc-mu, .sc-sl select, .sc-ms-n, .sc-act span, .fx-bar *, .fx-side *, .ak-dock *, #fxPop *";
async function fit(browser, o, { sizes = [[2560, 1440], [1920, 1080], [1440, 820], [1024, 768], [390, 844]], designs = [false, true] } = {}) {
  const b = book();
  for (const design of designs) for (const size of sizes) for (const hash of ["", "q=IV+percentile+under+50,+Energy+or+Technology+or+Healthcare,+Short+interest+over+1%25&cols=erq,rvol&x=vrp&y=ivp"]) {
    const small = size[0] < 768, s = await openScreen(browser, { ...o, world: WORLD, size, hash, design, touch: small }), { page } = s, name = `${size.join("x")}${design ? ", design 2" : ""}${hash ? ", filtered" : ""}`;
    await page.waitForTimeout(250);
    if (!hash) { await page.evaluate(() => { document.getElementById("scT").focus(); }); await page.keyboard.press("ArrowDown"); await quiet(page); }
    const look = () => page.evaluate(([ok, wide]) => {
      const out = [], doc = document.documentElement, sc = document.getElementById("sc").getBoundingClientRect(), vis = (e) => e.offsetWidth && e.offsetHeight && getComputedStyle(e).visibility !== "hidden";
      if (doc.scrollHeight > innerHeight + 1) out.push(`the page scrolls: ${doc.scrollHeight} of ${innerHeight}`);
      if (doc.scrollWidth > innerWidth + 1) out.push(`the page is ${doc.scrollWidth} wide`);
      if (sc.bottom > innerHeight + 1 || sc.right > innerWidth + 1) out.push("the instrument leaves the screen");
      for (const e of document.querySelectorAll("#sc *")) {
        if (!vis(e) || !(e instanceof HTMLElement) || e.closest("dialog:not([open])") || e.closest(".visually-hidden")) continue;
        const c = getComputedStyle(e), leaf = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
        if (leaf && !e.matches(ok) && c.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1) out.push(`cut: ${e.className || e.tagName} "${e.textContent.slice(0, 26)}" ${e.scrollWidth} in ${e.clientWidth}`);
        if (leaf && c.overflowY === "hidden" && e.clientHeight > 1 && e.scrollHeight > e.clientHeight) out.push(`cut below: ${e.className || e.tagName} "${e.textContent.slice(0, 26)}" ${e.scrollHeight} in ${e.clientHeight}`);
        if (leaf && c.textOverflow === "ellipsis" && e.matches(".sc-mn, .sc-mu") && e.scrollWidth > e.clientWidth) out.push(`cut name: ${e.textContent}`);
      }
      for (const x of document.querySelectorAll(".sc-x")) {
        const l = [...x.children].map((t) => [t.textContent, t.getBoundingClientRect()]).filter(([, r]) => r.width);
        l.forEach(([t, r], i) => { if (i && r.left < l[i - 1][1].right + 2) out.push(`${x.closest(".sc-m").dataset.k}: ${l[i - 1][0]} touches ${t}`); });
      }
      const pane = (id) => { const e = document.getElementById(id); return vis(e) ? e.getBoundingClientRect() : null; }, R = pane("scRail"), M = pane("scMain"), P = pane("scPeek");
      if (R && M && R.right > M.left) out.push("the rail runs over the table");
      if (P && M && M.right > P.left) out.push("the table runs under the peek");
      const cells = [...document.querySelectorAll('#scRows tr[aria-rowindex="3"] td')].map((t) => t.getBoundingClientRect()), heads = [...document.querySelectorAll("#scHead th")].map((t) => t.getBoundingClientRect());
      cells.forEach((c, i) => { if (heads[i] && (Math.abs(c.left - heads[i].left) > 1 || Math.abs(c.right - heads[i].right) > 1)) out.push(`column ${i} is not under its header`); });
      const body = document.getElementById("scRows");
      if (cells.length && cells[cells.length - 1].right > M.right + 1 && !(wide && body.scrollWidth > body.clientWidth)) out.push("the last column is cut");
      const line = [...document.querySelectorAll("#scLine > *, .sc-top > *")].filter(vis).map((e) => [e.id || e.className, e.getBoundingClientRect()]);
      for (let i = 0; i < line.length; i++) for (let j = i + 1; j < line.length; j++) { const [p, x] = line[i], [q, y] = line[j]; if (x.width && y.width && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1 && innerWidth >= 768) out.push(`${p} runs over ${q}`); }
      const strip = document.getElementById("scChips"), edge = strip.getBoundingClientRect();
      if ([...strip.querySelectorAll("button")].some((e) => vis(e) && e.getBoundingClientRect().right > edge.right + 1) && !(/auto|scroll/.test(getComputedStyle(strip).overflowX) && /r/.test(strip.dataset.more || ""))) out.push("filters are cut where nothing scrolls or says so");
      const bar = document.querySelector(".sc-acts").getBoundingClientRect();
      if (M && bar.top < M.bottom - 1 && bar.bottom > M.top + 1) out.push("the bar lies over the names");
      for (const [e, card] of [["#scMs", R], ["#scRows", M], ["#scPeek .sc-pl", P]]) { const inner = card && document.querySelector(e); if (inner && vis(inner) && inner.getBoundingClientRect().bottom > card.bottom - 3.5) out.push(`${e} runs under the rim`); }
      return [...new Set(out)].slice(0, 8);
    }, [CLIP_OK, Boolean(hash)]);
    b.same(await look(), [], name);
    if (size[0] >= 2000) b.same(faultsOf(await page.evaluate(wideRead, { modules: MODULES, gutter: GUTTER })), [], `${name}: the site's audit of a wide screen finds nothing`);
    const beside = () => page.evaluate(() => { const m = document.querySelector(".flows-main"), c = getComputedStyle(m), room = m.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), on = Boolean(document.getElementById("scPeek").offsetWidth); return [on, innerWidth >= 1360 && room >= 1040, Math.round(room)]; });
    const [on, due, room] = await beside();
    b.must(on === due, `${name}: the peek stands beside the table only where there is room, ${room} px`);
    if (!small) b.same(await page.evaluate(() => [getComputedStyle(document.getElementById("sc")).containerName, getComputedStyle(document.querySelector(".flows-main")).containerName]), ["screen", "none"], `${name}: the frame that changes size is the one asked for room, since WebKit does not ask again when only a container's padding changes`);
    if (hash && size[0] >= 1200) {
      await page.evaluate(() => document.body.classList.add("has-dock-open"));
      await until(page, () => { const e = document.getElementById("scChips"), p = document.getElementById("scPeek"), room = document.getElementById("sc").offsetWidth; return /r/.test(e.dataset.more || "") === e.scrollLeft < e.scrollWidth - e.clientWidth - 1 && Boolean(p.offsetWidth) === (innerWidth >= 1360 && room >= 1040); }, null, `${name}: the page making room for the dock`, b.bad);
      await quiet(page);
      b.same(await look(), [], `${name}, with the dock open`);
      const [on2, due2, left] = await beside();
      b.must(on2 === due2 && left < room, `${name}: with the dock open the page keeps to the ${left} px it has`);
      await page.evaluate(() => { location.hash = "q=IV+percentile+under+50"; });
      await counted(page, namesOf("IV percentile under 50").length, b.bad, `${name}: a changed address`);
      await quiet(page);
      const slim = await page.evaluate(() => { const r = document.getElementById("scRows"); return [r.scrollWidth <= r.clientWidth, [...document.querySelectorAll("#scHead [data-k]")].map((h) => h.dataset.k)]; });
      b.must(slim[0] && ["t", "ivp", "mcap"].every((k) => slim[1].includes(k)), `${name}: the filtered and the sorted measure stand whole beside the dock, not ${slim}`);
      if (!due2) { await page.focus("#scT"); await page.keyboard.press("ArrowDown"); await page.keyboard.press(" "); await quiet(page); b.must((await stateOf(page)).sheet, `${name}: Space then peeks in a sheet`); }
    }
    b.same(s.errors, [], `${name}: no page error`);
    await s.ctx.close();
  }
  return b;
}

async function small(browser, o) {
  const b = book(), n = WORLD.u.n, low = namesOf("IV percentile under 60").length, up = namesOf("IV percentile under 60, change over 0").length;
  for (const [size, hash, count, heads, stamp] of [
    [[360, 640], "q=IV+percentile+under+60,+change+over+0", `${up} of ${n}`, ["t", "mcap", "chg"], "Aug 24"],
    [[600, 960], "q=IV+percentile+under+60", `${low} of ${n} names`, ["t", "mcap", "ivp", "iv30", "chg"], "Close of Aug 24"],
    [[667, 375], "", `${n} names`, ["t", "mcap", "iv30", "ivp", "vrp", "chg"], "Close of Aug 24"],
  ]) {
    const s = await openScreen(browser, { ...o, world: WORLD, size, touch: true, hash }), { page } = s, name = size.join("x");
    const v = await page.evaluate(() => {
      const at = (x) => document.querySelector(x).getBoundingClientRect(), stamp = document.getElementById("scStamp"), main = document.querySelector(".flows-main"), ths = [...document.querySelectorAll("#scHead th")];
      return {
        count: document.getElementById("scCount").innerText.replace(/\s+/g, " ").trim(), stamp: stamp.innerText.trim(), whole: stamp.scrollWidth <= stamp.clientWidth, apart: at(".sc-id").right <= at("#scCount").left,
        heads: ths.map((t) => t.querySelector("[data-k]").dataset.k), bare: ths.slice(1).filter((t) => { const u = t.querySelector("small"); return !u || !u.offsetHeight || !u.textContent; }).length, inside: ths[ths.length - 1].getBoundingClientRect().right <= at("#scMain").right,
        rows: Math.floor(document.getElementById("scRows").clientHeight / 56), still: document.documentElement.scrollHeight <= innerHeight, more: main.scrollHeight > main.clientHeight + 1,
      };
    });
    b.same([v.count, v.stamp, v.whole, v.apart], [count, stamp, true, true], `${name}: the title, the date and the count stand whole beside each other`);
    b.same([v.heads, v.bare, v.inside], [heads, 0, true], `${name}: as many measures as there is room for, each with its unit`);
    b.must(v.rows >= 3 && v.still, `${name}: ${v.rows} rows in view and the document still`);
    b.same(v.more, size[1] < 520, `${name}: the page scrolls inside itself only on a short screen`);
    await finish(b, s);
  }
  return b;
}

async function access(browser, o, { axe, pick = null } = {}) {
  const b = book(), wants = (name) => !pick || pick.includes(name);
  const audit = async (page, where, skip = []) => {
    if (!axe) return;
    await page.evaluate(axe);
    const found = await page.evaluate((off) => window.axe.run(document.getElementById("flowsMain") || document.body, { rules: Object.fromEntries(off.map((r) => [r, { enabled: false }])), resultTypes: ["violations"] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(", ")}`)), skip);
    b.same(found, [], `axe finds nothing ${where}`);
  };
  if (wants("axe")) for (const [size, touch] of [[DESK, false], [PHONE, true]]) {
    const s = await openScreen(browser, { ...o, world: WORLD, size, touch, design: false, hash: "q=IV+percentile+under+50,+Energy" }), { page } = s;
    await page.waitForTimeout(500);
    await audit(page, `at ${size.join("x")}`);
    if (touch) { await page.tap("#scMeas"); await page.waitForTimeout(300); await audit(page, "in the measures sheet"); await page.tap("#scSheetX"); await page.locator('#scRows tr[aria-rowindex="2"]').tap(); await page.waitForTimeout(300); await audit(page, "in the peek sheet"); }
    else { await page.focus("#scT"); await page.keyboard.press("ArrowDown"); await quiet(page); await audit(page, "with a name in focus"); }
    b.same(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length), 0, "nothing moves under reduced motion");
    await finish(b, s);
  }
  if (wants("keys")) {
    const s = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=IV+percentile+under+50&x=vrp&y=ivp" }), { page } = s;
    await until(page, () => document.getElementById("scMapC"), null, "the scatter", b.bad);
    const rings = [];
    await page.focus("#scQ");
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press("Tab");
      const r = await page.evaluate(() => { const e = document.activeElement; if (!e || !e.closest("#sc")) return null; const c = getComputedStyle(e); return [e.id || e.className, c.outlineStyle !== "none" || /inset|0px 0px 0px/.test(c.boxShadow) || e.matches(".sc-t"), e.getAttribute("aria-label") || e.textContent.trim() || e.title]; });
      if (r) rings.push(r);
    }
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
    const f = await openScreen(browser, { ...o, world: WORLD, size: DESK, hash: "q=IV+percentile+under+50&x=vrp&y=ivp", scheme: { forcedColors: "active" } });
    await until(f.page, () => document.getElementById("scMapC") && document.getElementById("scMapC").width > 300, null, "the scatter in forced colours", b.bad);
    await f.page.focus("#scT");
    await f.page.keyboard.press("ArrowDown");
    await barsOf(f.page, "ivp");
    const seen = await f.page.evaluate(() => { const c = document.querySelector('.sc-m[data-k="ivp"] canvas'), px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) ink++; const back = (e) => getComputedStyle(e).backgroundColor, root = getComputedStyle(document.body).backgroundColor; return { ink, dot: back(document.querySelector(".sc-p .dt:not([hidden])")) !== root, hand: getComputedStyle(document.querySelector('.sc-m[data-on] .sc-th'), "::before").backgroundColor !== root, row: getComputedStyle(document.querySelector('#scRows tr[aria-selected="true"]')).outlineStyle }; });
    b.must(seen.ink > 200 && seen.dot && seen.hand && seen.row === "solid", `forced colours keep the bars, the dots, the handles and the row in focus: ${JSON.stringify(seen)}`);
    await finish(b, f);
  }
  return b;
}

export const SCENARIOS = Object.freeze({ rest, brush, thumbs, words, sorting, address, table, peek, scatter, menus, phone, states, live, hostile, fit, small, access });
export { MEASURE_AT, OPEN };
