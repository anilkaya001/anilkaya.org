import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { launch } from "./lib/browser.mjs";
import { SIZE, build, gate, openPage, pageHtml, places, shifts } from "./lib/bench-world.mjs";
import { wordFaults } from "./lib/bench-rig.mjs";
import { audit, focusAudit } from "./lib/design2-audit.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { overviewPage } from "../shared/flows-pages.js";
import { luxFaults, luxRead, readWith } from "./lib/lux-audit.mjs";
import { TOLD, bodyOf, nightReading, runningReading } from "./lib/market-read-world.mjs";

const PART = /^--part=([12])\/2$/.exec(process.argv[2] || ""), on = (n) => !PART || Number(PART[1]) === n;
if (process.argv[2] && !PART) throw new Error("this suite runs in two parts: --part=1/2, the steps, and --part=2/2, the planted builds");
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"), ONLY = process.env.MR_ONLY ? new RegExp(process.env.MR_ONLY) : null;
const W = build({ seed: 3 }), R = { sector: nightReading(W.last), narrow: nightReading(W.last, TOLD.narrow), quiet: nightReading(W.last, TOLD.quiet), duet: nightReading(W.last, TOLD.duet), funds: nightReading(W.last, TOLD.funds), running: runningReading(W), dated: runningReading(W, TOLD.quiet) };
const FORBIDDEN = /\b(?:will|should|shall|expect|likely|forecast|predict|target|tape|unusual|conviction)\b|vendor|undefined|NaN|\bnull\b/i, READ = "/assets/js/flows-market-read.js";
const clone = (v) => JSON.parse(JSON.stringify(v));
const said = (x) => ({ text: x.text, chips: x.marks.map(([a, b, id]) => [id, x.text.slice(a, b)]) });
const lines = (r) => [...r.points, ...(r.tension ? [{ marks: [], ...r.tension }] : []), ...r.watch].map(said);
const named = (id) => (r) => "/flows/ticker/?t=" + r.facts[id].v.split(/, | and /)[0];
const PLACE = [[/^breadth\.lead/, named("breadth.lead")], [/^groups\.lead/, named("groups.lead")], [/^rates\./, () => "/flows/macro/"], [/^flagged\./, () => "/flows/market/#view=flow"], [/^boards\./, () => "/flows/long/"],
  [/^index\.(?:day|times|since)$/, () => "/flows/ticker/?t=QQQ"], [/^index\.spy/, () => "/flows/ticker/?t=SPY"], [/^index\.(?:small|size)/, () => "/flows/ticker/?t=IWM"], [/^(?:tide|breadth|funds)\./, () => "/flows/market/#view=tide"], [/^sectors\./, () => "/flows/market/#view=sectors"],
  [/^vol\./, () => "/flows/market/#view=volatility"], [/^dealers\./, () => "/flows/ticker/?t=SPY"], [/^calendar\.release/, () => "/flows/events/"], [/^calendar\.report/, named("calendar.report")]];
const placeOf = (id, r) => PLACE.find(([re]) => re.test(id))[1](r);

const browser = await launch(), wrong = [];
let checks = 0;

const look = (page, root) => page.evaluate((sel) => {
  const box = document.querySelector(sel), seen = (n) => Boolean(n) && n.checkVisibility(), said = (t) => t.replace(/\u2060/g, "").replace(/\u00a0/g, " ").replace(/\u2019/g, "'"), one = (q) => { const n = box.querySelector(q); return seen(n) ? said(n.innerText).trim() : null; };
  if (!box) return null;
  const a = box.querySelector(".mr-a"), t = box.querySelector(".mr-t"), words = (n) => { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), r = document.createRange(), out = []; while (w.nextNode()) { r.selectNodeContents(w.currentNode); out.push(...r.getClientRects()); } return out; };
  const cut = (n) => { const b = n.getBoundingClientRect(); return words(n).some((q) => q.top < b.top - 1 || q.bottom > b.bottom + 1 || q.left < b.left - 1 || q.right > b.right + 1); };
  return {
    thesis: t && said(t.textContent), rate: one(".mr-o"), late: one(".mr-b"), words: box.innerText, tags: [...new Set([...box.querySelectorAll("*")].map((n) => n.tagName.toLowerCase()))],
    lines: [...box.querySelectorAll(".mr-x")].map((n) => ({ text: said(n.textContent), chips: [...n.querySelectorAll(".mr-f")].map((c) => [c.dataset.f, said(c.textContent)]) })), leads: [...box.querySelectorAll(".mr-k")].filter(seen).map((k) => k.textContent), foot: [...box.querySelectorAll(".mr-u, .mr-y > .is-on")].filter(seen).map((n) => said(n.innerText)),
    aside: [...box.querySelectorAll(".mr-2")].filter((n) => !seen(n)).map((n) => seen(n.closest(".mr-p").querySelector(".mr-g"))), drawable: box.querySelectorAll(".mr-g").length,
    chips: [...box.querySelectorAll(".mr-f")].filter(seen).map((c) => ({ id: c.dataset.f, href: c.getAttribute("href"), told: said(c.getAttribute("aria-description")), size: ["width", "height"].map((k) => Math.round(c.getBoundingClientRect()[k] * 10) / 10) })),
    pics: [...box.querySelectorAll(".mr-g")].filter(seen).map((g) => { const p = g.querySelector(".mr-plot"), s = p.querySelector("svg"); return { kind: g.dataset.pic, h: p.clientHeight, w: p.clientWidth, drawn: s ? [s.viewBox.baseVal.width, s.viewBox.baseVal.height] : null, says: g.querySelector(".mr-c").textContent }; }),
    whole: a ? { h: a.offsetHeight + (box.querySelector(".mr-y") ? box.querySelector(".mr-y").offsetHeight : 0), room: box.querySelector(".mr").clientHeight, cut: [...a.querySelectorAll(".mr-t, .mr-o > span:last-child, .mr-x, .mr-u")].filter((n) => seen(n) && cut(n)).map((n) => n.textContent.slice(0, 60)) } : null,
  };
}, root);

const lamps = (page, root) => page.evaluate(async (sel) => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), box = document.querySelector(sel), out = [], said = (t) => t.replace(/\u2060/g, "").replace(/\u00a0/g, " ").replace(/\u2019/g, "'"), foot = () => { const n = box.querySelector(".mr-y > .is-on"); return n ? said(n.textContent) : null; };
  const state = (block) => { const g = block.querySelector(".mr-g"), s = g.querySelector("svg"); return { says: said(g.querySelector(".mr-c").textContent), foot: foot(), on: [...block.querySelectorAll(".mr-f.is-lit")].map((c) => c.dataset.f), has: s.classList.contains("has-lit"), marks: [...s.querySelectorAll(".mr-m")].map((m) => ({ ids: m.dataset.f.split(" "), lit: m.classList.contains("is-lit"), texts: [...(m.tagName.toLowerCase() === "text" ? [m] : m.querySelectorAll("text"))].map((x) => said(x.textContent)) })) }; };
  for (const block of box.querySelectorAll(".mr-p")) {
    const g = block.querySelector(".mr-g");
    if (!g || !g.checkVisibility()) continue;
    const rest = state(block), chips = [];
    for (const c of [...block.querySelectorAll(".mr-f")].filter((n) => n.checkVisibility())) { c.focus({ preventScroll: true }); await frames(); chips.push({ id: c.dataset.f, text: said(c.textContent), ...state(block) }); c.blur(); }
    await new Promise((r) => setTimeout(r, 220));
    out.push({ pic: g.dataset.pic, rest, chips, after: state(block) });
  }
  return out;
}, root);

const until = (page, f, arg, ms = 20000) => page.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
const columned = async (page) => { const got = await until(page, () => { const p = document.getElementById("mkRead"); return p && !p.dataset.state && p.dataset.place && p.querySelector(".mr-t"); }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); return got; };
const floored = (page) => until(page, () => { const p = document.getElementById("mkFloor"); return p && !p.dataset.state; }, null, 30000);

function argued(t, g, r, where, { column = false } = {}) {
  const gaps = r.unknown.length, shut = column && gaps > 0 && !g.leads.includes("Not known"), last = g.foot[g.foot.length - 1] || "";
  t(g && g.thesis === r.thesis.text, where + "the reading's sentence stands first, as it was written", g && g.thesis);
  t(g.rate === (r.often ? r.often.text : null), where + "how often it held stands under it, when it was counted", g.rate);
  t(JSON.stringify(g.lines) === JSON.stringify(lines(r)), where + "every line is the stored line and every figure in it is a chip", g.lines.filter((x, i) => JSON.stringify(x) !== JSON.stringify(lines(r)[i])).slice(0, 2));
  t(g.leads.join() === [...(r.tension ? ["Against it"] : []), ...(r.watch.length ? ["Watch"] : []), ...(gaps && !shut ? ["Not known"] : [])].join(), where + "what disagrees, what to watch and what is not known are named", g.leads);
  t(shut ? last.endsWith(gaps === 1 ? " One thing not known." : " " + gaps + " things not known.") : r.unknown.every((u) => g.foot.includes(u.text)), where + "what is not known is said with its reason, or counted at the foot where there is no room", g.foot);
  t(!r.note || last.includes(r.note), where + "the dealer convention stands at the foot", g.foot);
  t(last.includes(r.by === "model" ? " chose what leads; the site wrote every sentence." : "Written from the figures; no model."), where + "and so does who wrote it", g.foot);
  t(g.chips.every((c) => c.href === placeOf(c.id, r)), where + "a chip leads to where its instrument lives", g.chips.filter((c) => c.href !== placeOf(c.id, r)).map((c) => [c.id, c.href]));
  t(g.chips.every((c) => c.told.startsWith(r.facts[c.id].label) && (!r.facts[c.id].note || c.told.includes(r.facts[c.id].note))), where + "and says what it measures, by which yardstick");
  t(g.chips.every((c) => Math.min(...c.size) >= 24), where + "a figure is a target a pointer can hit", g.chips.filter((c) => Math.min(...c.size) < 24).map((c) => [c.id, c.size]));
  t(!FORBIDDEN.test(g.words), where + "in the house's words", FORBIDDEN.exec(g.words));
  const long = [...(r.thesis.also ? [] : [g.thesis]), ...g.lines.map((x) => x.text), ...g.foot].flatMap((x) => x.split(/(?<=[.!?])\s+/)).filter((s) => s.split(/\s+/).length > 14);
  t(long.length === 0, where + "in sentences of fourteen words or fewer", long);
}

function pictured(t, seen, r, where) {
  const shown = Object.values(r.facts).map((f) => f.display), figures = (m) => m.texts.filter((x) => /\d/.test(x)), own = (x) => (x.replace(/SY[A-Z]\d{3}|Nasdaq 100/g, " ").match(/[\u00b1+\u2212]?\$?\d[\d.,:]*[KMB%x]?/g) || []).every((n) => shown.some((d) => d.includes(n)));
  for (const b of seen) for (const c of b.chips) {
    const f = r.facts[c.id], lit = c.marks.filter((m) => m.lit);
    t(lit.length > 0 && c.marks.every((m) => m.lit === m.ids.includes(c.id)) && c.has, where + "a chip lights its own mark and no other", [b.pic, c.id, c.marks.map((m) => [m.ids.join(" "), m.lit])]);
    t(c.on.length > 0 && c.on.every((x) => x === c.id), where + "and is lit itself", [c.id, c.on]);
    t([f.label, f.note].filter(Boolean).some((x) => (c.foot || c.says).toLowerCase().includes(x.toLowerCase())), where + "the page names the figure's yardstick", [c.id, c.foot, c.says]);
    t(c.marks.flatMap(figures).every(own), where + "no picture prints a figure the reading does not hold", c.marks.flatMap(figures).filter((x) => !own(x)));
  }
  t(seen.length > 0 && seen.some((b) => b.chips.some((c) => /\d/.test(c.text) && c.marks.some((m) => m.lit && m.texts.some((x) => x.includes(c.text))))), where + "a figure is printed beside its own mark");
  t(seen.every((b) => b.after.says === b.rest.says && b.after.foot === b.rest.foot && !b.after.has && b.after.on.length === 0 && JSON.stringify(b.after.marks) === JSON.stringify(b.rest.marks)), where + "a picture comes to rest as it was", seen.map((b) => [b.rest.says, b.after.says]));
}

const laws = async (page, t, where, { focus = 16, words = true } = {}) => {
  const bad = [...luxFaults(await page.evaluate(luxRead, readWith()), await page.evaluate(audit)), ...(await page.evaluate(focusAudit, focus)).bad.map((x) => "NO FOCUS RING: " + x), ...(words ? await wordFaults(page) : [])];
  t(bad.length === 0, where + "the design's rules hold", bad.slice(0, 5));
};
const clean = async (page, t, root, where) => {
  await page.evaluate(AXE);
  const v = await page.evaluate(async (sel) => (await window.axe.run(document.querySelector(sel), { rules: { region: { enabled: false } }, resultTypes: ["violations"] })).violations.map((x) => [x.id, x.nodes.slice(0, 2).map((n) => n.target.join(" ") + " " + n.failureSummary.split("\n")[1])]), root);
  t(v.length === 0, where + "axe finds nothing", v);
};

async function column(page, t, v) {
  t(await columned(page) && await page.locator("#mkRead").getAttribute("data-place") === "column", "a desk shows the whole reading beside the Floor");
  argued(t, await look(page, "#mkRead"), v.r, "", { column: true });
  pictured(t, await lamps(page, "#mkRead"), v.r, "");
}

const FITS = [[1440, 900, 3], [1920, 1080, 5], [2560, 1440, 5], [1680, 900, 3], [1440, 820, 2], [1280, 800, 1], [1440, 900, 3]];
const drawnAll = (page) => until(page, () => [...document.querySelectorAll("#mkRead .mr-g")].filter((g) => g.checkVisibility()).every((g) => { const p = g.querySelector(".mr-plot"), s = p.querySelector("svg"); return s && s.viewBox.baseVal.width === p.clientWidth && s.viewBox.baseVal.height === p.clientHeight; }), null, 8000);
async function fitted(page, t) {
  await columned(page);
  await drawnAll(page);
  const first = await look(page, "#mkRead");
  for (const [width, height, least] of FITS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    await drawnAll(page);
    const g = await look(page, "#mkRead"), at = width + " by " + height + ": ";
    t(g.whole && g.whole.h <= g.whole.room + 0.5 && g.whole.cut.length === 0, at + "the whole argument is on the screen, no line cut", g.whole);
    t(g.pics.length >= Math.min(least, g.drawable) && g.pics.every((p) => p.h >= 44 && p.drawn && Math.abs(p.drawn[0] - p.w) < 1 && Math.abs(p.drawn[1] - p.h) < 1), at + "with as many pictures as its height holds, each drawn at its own size", g.pics);
    t(g.lines.length === first.lines.length && g.thesis === first.thesis && g.aside.every(Boolean), at + "a second sentence steps aside only beside its own picture", g.aside);
  }
  t(JSON.stringify(await look(page, "#mkRead")) === JSON.stringify(first), "the first size again is the first column again");
  await page.setViewportSize({ width: 1280, height: 720 });
  t(await until(page, () => document.getElementById("mkRead").dataset.place === "row", null, 4000) && await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.getElementById("mkRead").getBoundingClientRect().height < 100), "a window too low for the argument shows its claim and one fact", await page.locator("#mkRead").getAttribute("data-place"));
}
async function titled(page, t) {
  await columned(page);
  await floored(page);
  const pick = (word) => page.locator("#mkFloorS .ui-seg button", { hasText: new RegExp("^" + word + "$") }).click(), whole = () => page.evaluate(() => { const n = document.getElementById("mkFloorT"); return [n.textContent, n.scrollWidth - n.clientWidth]; });
  for (const width of [1366, 1280, 1200]) {
    await page.setViewportSize({ width, height: 820 });
    await page.waitForTimeout(300);
    for (const basis of ["Flagged", "Session"]) for (const measure of ["Volume", "Net lean", "Premium"]) {
      await pick(basis);
      await pick(measure);
      await page.waitForTimeout(80);
      const g = await whole();
      t(g[1] <= 1, "beside the reading the Floor's own sentence stands whole", [width, basis, measure, ...g]);
    }
  }
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.waitForTimeout(300);
  const [long] = await whole(), late = await page.evaluate(async () => { const n = document.getElementById("mkFloorT"); n.style.letterSpacing = "3px"; document.fonts.dispatchEvent(new Event("loadingdone")); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return [n.textContent, n.scrollWidth - n.clientWidth]; });
  t(late[1] <= 1, "a font that arrives late does not cut it", late);
  const drawn = await page.evaluate((text) => {
    const n = document.getElementById("mkFloorT"), r = document.createRange();
    document.getElementById("mkFloorM").replaceChildren();
    n.style.letterSpacing = "0px";
    n.textContent = text;
    r.selectNodeContents(n);
    const own = r.getBoundingClientRect().width;
    n.style.flex = "99999 1 0px";
    const room = n.clientWidth;
    n.style.flex = "";
    return (room - 3 - own) / text.length + "px";
  }, long);
  await pick("Volume");
  await page.evaluate((space) => { document.getElementById("mkFloorM").replaceChildren(); document.getElementById("mkFloorT").style.letterSpacing = space; }, drawn);
  await pick("Premium");
  const dated = await whole();
  t(dated[1] <= 1, "nor does the date that lands beside it", dated);
}
async function widened(page, t) {
  await columned(page);
  const at = async (width, height) => { await page.setViewportSize({ width, height }); await page.waitForTimeout(300); await drawnAll(page); return page.evaluate(() => [document.querySelector("#mkRead .mk-body").clientHeight, JSON.stringify([...document.querySelectorAll("#mkRead .mr-g")].map((g) => (g.checkVisibility() ? g.querySelector(".mr-plot").clientHeight : 0)))]); };
  const own = [];
  for (const width of [1960, 1680, 1440, 1320, 1210]) { await at(width, 940); own.push([width, ...(await at(width, 900))]); }
  const pair = own.flatMap((a, i) => own.slice(i + 1).filter((b) => b[1] === a[1] && b[2] !== a[2]).map((b) => [a, b]))[0];
  t(Boolean(pair), "two widths of one height hold different pictures, so this step can tell", own);
  if (!pair) return;
  await at(pair[1][0], 900);
  const got = await at(pair[0][0], 900);
  t(got[1] === pair[0][2], "a wider pane is measured again, not only a taller one", [got[1], pair[0][2]]);
}
async function long(page, t) {
  await columned(page);
  await page.setViewportSize({ width: 1200, height: 770 });
  await page.waitForTimeout(400);
  const at = await page.evaluate(() => { const q = document.querySelector("#mkRead .mr").getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
  await page.mouse.move(at[0], at[1]);
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(400);
  const g = await page.evaluate(() => { const b = document.querySelector("#mkRead .mr"), f = b.querySelector(".mr-y"); return { over: b.hasAttribute("data-over"), pics: [...b.querySelectorAll(".mr-g")].filter((n) => n.checkVisibility()).length, foot: f.getBoundingClientRect().bottom <= b.getBoundingClientRect().bottom + 0.5, page: document.documentElement.scrollHeight <= innerHeight + 1, out: [...b.querySelectorAll(".mr-f")].filter((c) => c.checkVisibility()).filter((c) => { const q = c.getBoundingClientRect(), w = b.getBoundingClientRect(); return q.left < w.left || q.right > w.left + b.clientWidth; }).map((c) => c.textContent) }; });
  t(g.over && g.pics === 0 && g.foot && g.page, "the longest argument in the lowest window is read by scrolling its own pane", g);
  t(g.out.length === 0, "and the pane that scrolls cuts no figure at its side", g.out);
}

async function pointed(page, t, v) {
  await columned(page);
  const id = "sectors.turnNet", chip = page.locator('#mkRead .mr-f[data-f="' + id + '"]').first(), block = page.locator("#mkRead .mr-p").first(), state = () => block.evaluate((b) => ({ says: document.querySelector("#mkRead .mr-y > .is-on").textContent, on: [...b.querySelectorAll(".mr-f.is-lit")].map((c) => c.dataset.f), lit: [...b.querySelectorAll(".mr-m.is-lit")].map((m) => m.dataset.f) }));
  const rest = await state();
  await chip.hover();
  const over = await state(), at = await block.evaluate((b, k) => { const m = [...b.querySelectorAll(".mr-m")].filter((n) => n.dataset.f.split(" ").includes(k)).flatMap((n) => [...n.querySelectorAll("circle, path, rect, line")]).map((n) => n.getBoundingClientRect()).filter((q) => q.width + q.height > 0).sort((a, c) => a.width * a.height - c.width * c.height)[0]; return [m.right, (m.top + m.bottom) / 2]; }, id);
  t(over.on.join() === id && over.lit.some((x) => x.split(" ").includes(id)), "a pointer on a chip lights its mark", over);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(260);
  t(JSON.stringify(await state()) === JSON.stringify(rest), "and leaving puts it out", await state());
  await page.mouse.move(at[0], at[1]);
  const back = await state();
  t(back.on.length > 0 && back.lit.some((x) => x.split(" ").some((k) => back.on.includes(k))) && back.says !== rest.says, "a pointer on a mark lights the chip that says it", back);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(260);
  void v;
}

async function followed(page, t) {
  await columned(page);
  const link = page.locator('#mkRead .mr-f[data-f^="tide."]').first();
  await link.focus();
  await page.keyboard.press("Enter");
  t(await until(page, () => document.getElementById("mkT-tide").getAttribute("aria-selected") === "true" && /view=tide/.test(location.hash), null, 4000), "a chip opens the view where its instrument lives", page.url());
  await page.waitForTimeout(120);
  t(await page.evaluate(() => document.activeElement && document.activeElement.id) === "mkT-tide", "and the keyboard goes with it", await page.evaluate(() => document.activeElement && document.activeElement.outerHTML.slice(0, 80)));
}

async function tabbed(page, t, v) {
  await columned(page);
  await page.locator("#mkRead .mr-f").first().focus();
  const walked = [];
  for (let i = 0; i < 40; i++) {
    const now = await page.evaluate(() => { const a = document.activeElement; return a && a.closest("#mkRead") ? (a.dataset.f || a.className) : null; });
    if (now === null) break;
    walked.push(now);
    await page.keyboard.press("Tab");
  }
  const shown = (await look(page, "#mkRead")).chips.map((c) => c.id), all = lines(v.r).flatMap((x) => x.chips.map((c) => c[0]));
  t(walked.length > 4 && walked.join() === shown.join() && shown.every((id) => all.includes(id)), "Tab walks the chips in reading order and no picture stops it", [walked, shown]);
}

async function turned(page, t) {
  await columned(page);
  await page.locator("#mkRead .mr-f").nth(2).focus();
  const at = () => page.evaluate(() => { const a = document.activeElement; return a && a.closest("#mkRead") ? ["mr-row", "mr-open", "mr-f"].find((k) => a.classList.contains(k)) || a.className : null; });
  const to = async (width, place) => { await page.setViewportSize({ width, height: 900 }); await until(page, (p) => document.getElementById("mkRead").dataset.place === p, place, 4000); await page.waitForTimeout(700); return at(); };
  t(await to(1100, "row") === "mr-row", "a pane that changes its form keeps the focus it held, from the column to its line", await at());
  t(await to(1440, "column") === "mr-open", "a pane that changes its form keeps the focus it held, from its line to the column", await at());
  await page.evaluate(() => document.activeElement.blur());
  t(await to(1100, "row") === null && await to(1440, "column") === null, "and it takes no focus it did not hold", await at());
}
async function row(page, t, v) {
  t(await columned(page) && await page.locator("#mkRead").getAttribute("data-place") === "row", "a narrow screen shows the claim and one fact");
  const g = await page.evaluate(() => { const p = document.getElementById("mkRead"), b = p.querySelector("button.mr-row"), q = p.getBoundingClientRect(), f = document.getElementById("mkFloor").getBoundingClientRect(), said = (n) => n.textContent.replace(/\u00a0/g, " ").replace(/\u2019/g, "'"); return { claim: said(b.querySelector(".mr-t")), under: said(b.querySelector(".mr-l")), n: p.querySelectorAll("button, a").length, above: q.bottom <= f.top + 0.5, pops: b.getAttribute("aria-haspopup") }; });
  const p = v.r.points[0];
  t(g.claim === v.r.thesis.text && g.under === (p.cut ? p.text.slice(0, p.cut) : p.text) && g.n === 1 && g.above && g.pops === "dialog", "the reading's sentence and its first fact, above the Floor", g);
}

async function sheet(page, t, v) {
  await columned(page);
  await page.locator("#mkRead .mr-row").focus();
  await page.keyboard.press("Enter");
  t(await until(page, () => document.getElementById("mrSheet") && document.getElementById("mrSheet").open), "one press opens it whole");
  await page.waitForTimeout(300);
  const g = await look(page, "#mrSheet"), wanted = v.r.points.length;
  argued(t, g, v.r, "sheet: ");
  t(g.pics.length >= wanted - 1 && g.pics.every((p) => p.drawn && Math.abs(p.drawn[0] - p.w) < 1), "each point's picture is drawn", g.pics);
  pictured(t, await lamps(page, "#mrSheet"), v.r, "sheet: ");
  const end = await page.evaluate(async () => { const d = document.getElementById("mrSheet"), b = [d, ...d.querySelectorAll("*")].find((n) => n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)); if (b) { b.scrollTop = b.scrollHeight; await new Promise((r) => requestAnimationFrame(r)); } const f = d.querySelector(".is-foot").getBoundingClientRect(), q = d.getBoundingClientRect(); const boxes = [d, ...d.querySelectorAll("*")].filter((n) => !n.closest("svg") && /auto|scroll/.test(getComputedStyle(n).overflowX)); return { foot: f.bottom, end: Math.min(q.bottom, innerHeight), boxes: boxes.length, wide: Math.max(0, ...boxes.map((n) => n.scrollWidth - n.clientWidth)) }; });
  t(end.foot <= end.end + 0.5 && end.boxes > 0 && end.wide <= 0, "and reads to its last line without moving sideways", end);
  await laws(page, t, "sheet: ");
  await clean(page, t, "#mrSheet", "sheet: ");
  await page.keyboard.press("Escape");
  t(await page.evaluate(() => !document.getElementById("mrSheet").open && document.activeElement && document.activeElement.className === "mr-row"), "Escape closes it and gives the line back its focus");
}

async function touched(page, t) {
  await columned(page);
  await page.locator("#mkRead .mr-row").tap();
  await until(page, () => document.getElementById("mrSheet") && document.getElementById("mrSheet").open);
  await page.waitForTimeout(250);
  const chip = page.locator('#mrSheet .mr-f[data-f="sectors.turnNet"]').first();
  await chip.tap();
  await page.waitForTimeout(120);
  const once = await page.evaluate(() => ({ open: document.getElementById("mrSheet").open, hash: location.hash, on: [...document.querySelectorAll("#mrSheet .mr-f.is-lit")].map((c) => c.dataset.f) }));
  t(once.open && !/sectors/.test(once.hash) && once.on.join() === "sectors.turnNet", "a first tap lights the mark and stays", once);
  await chip.tap();
  t(await until(page, () => /view=sectors/.test(location.hash) && !document.getElementById("mrSheet").open && document.getElementById("mkT-sectors").getAttribute("aria-selected") === "true", null, 4000), "a second one goes there, and the sheet is out of the way", page.url());
}

const EMPTY = Object.freeze({ pending: "The first reading comes with tonight's data.", failed: "The reading did not load." });
async function bare(page, t, v) {
  await floored(page);
  t(await until(page, () => document.querySelector("#mkRead .mr-none"), null, 12000), "a pane with no reading says so");
  const g = await page.evaluate(() => { const p = document.getElementById("mkRead"), q = p.getBoundingClientRect(), f = document.getElementById("mkFloor").getBoundingClientRect(); return { says: p.querySelector(".mr-none p").textContent.replace(/\u2019/g, "'"), name: p.querySelector("h2").textContent, acts: [...p.querySelectorAll("button, a")].map((b) => b.textContent), beside: q.right <= f.left + 0.5 || q.bottom <= f.top + 0.5, state: p.dataset.state || null }; }), failed = v.failed;
  t(g.says === (failed ? EMPTY.failed : EMPTY.pending) && g.name === "Market reading" && g.acts.join() === (failed ? "Retry" : "") && g.beside && g.state === null, "in one plain sentence, with a way to ask again only when the read failed", g);
  const moved = (await shifts(page)).filter((q) => q[0] >= 0.0005);
  t(moved.length === 0, "and the page around it did not move", moved);
}
async function healed(page, t, v) {
  const was = await places(page, ["mkHero", "mkStage", "mkFloor", "mkRead"]);
  await page.locator("#mkRead .mr-none button").focus();
  await page.keyboard.press("Enter");
  t(await until(page, () => document.querySelector("#mkRead .mr-none button") && !document.getElementById("mkRead").dataset.state && document.activeElement === document.querySelector("#mkRead .mr-none button"), null, 6000), "a retry that fails again keeps the button and the focus on it", await page.evaluate(() => document.activeElement && document.activeElement.outerHTML.slice(0, 80)));
  v.fail.down = false;
  await page.keyboard.press("Enter");
  t(await until(page, (x) => ((document.querySelector("#mkRead .mr-t") || {}).textContent || "").replace(/\u00a0/g, " ").replace(/\u2019/g, "'") === x, v.r.thesis.text, 6000), "Retry brings the reading");
  t(await page.evaluate(() => document.activeElement && (document.activeElement.classList.contains("mr-open") || document.activeElement.classList.contains("mr-row"))), "the focus stays in the pane", await page.evaluate(() => document.activeElement && document.activeElement.outerHTML.slice(0, 80)));
  t(JSON.stringify(await places(page, ["mkHero", "mkStage", "mkFloor", "mkRead"])) === JSON.stringify(was), "and nothing around it moves");
}

async function opened(page, t, v) {
  await columned(page);
  await page.locator("#mkRead .mr-open").focus();
  await page.keyboard.press("Enter");
  t(await until(page, () => document.getElementById("mrSheet") && document.getElementById("mrSheet").open), "the column opens whole from its own button");
  await page.waitForTimeout(300);
  argued(t, await look(page, "#mrSheet"), v.r, "from the column: ");
  await page.keyboard.press("Escape");
  t(await page.evaluate(() => !document.getElementById("mrSheet").open && document.activeElement && document.activeElement.classList.contains("mr-open")), "Escape gives the button back its focus");
}
async function counted(page, t, v) {
  await columned(page);
  const g = await page.evaluate(() => { const p = document.querySelector("#mkRead .mr-o"), s = p.querySelector(".mr-yr svg"), y = p.querySelector(".mr-yr").getBoundingClientRect(), top = (q) => document.querySelector("#mkRead " + q).getBoundingClientRect(); return { drawn: s && [s.viewBox.baseVal.width, s.viewBox.baseVal.height], box: [p.querySelector(".mr-yr").clientWidth, p.querySelector(".mr-yr").clientHeight], inside: y.left >= top(".mr").left - 0.5 && y.right <= top(".mr").right + 0.5, between: top(".mr-t").bottom <= y.top + 0.5 && p.getBoundingClientRect().bottom <= top(".mr-ps .mr-p").top + 0.5 }; });
  t(g.drawn && Math.abs(g.drawn[0] - g.box[0]) < 1 && Math.abs(g.drawn[1] - g.box[1]) < 1 && g.box[1] === 14 && g.inside && g.between, "the past closes are drawn under the claim, at their own size", g);
  void v;
}
async function behind(page, t, v) {
  await columned(page);
  const g = await look(page, "#mkRead"), row = await page.evaluate(() => { const n = document.querySelector("#mkRead .mr-l"); return n && n.textContent.replace(/\u2019/g, "'"); });
  t(g.late === LATE.text || row === LATE.text, "A NIGHT RUN THAT DID NOT FINISH IS SAID BEFORE THE CLAIM", [g.late, row]);
  void v;
}

async function arrived(page, t, v) {
  await until(page, () => window.FlowsUI && window.FlowsUI.marketRead);
  await floored(page);
  await page.waitForTimeout(400);
  const ids = ["mkHero", "mkStage", "mkFloor", "mkRead"], tall = () => page.evaluate(() => document.getElementById("mkRead").getBoundingClientRect().height), stood = await tall(), was = await places(page, ids), early = (await shifts(page)).length, rest = await page.evaluate(() => document.getElementById("mkRead").innerText.trim());
  t(await page.locator("#mkRead").getAttribute("data-state") === "wait" && rest === "Market reading", "until it comes, the pane rests with its name", rest);
  v.gate.go();
  await columned(page);
  const moved = (await shifts(page)).slice(early).filter((q) => q[0] >= 0.0005);
  t(JSON.stringify(await places(page, ids)) === JSON.stringify(was) && moved.length === 0, "nothing moves when it does", [stood, await tall(), moved]);
}

const lined = (n) => async (page, t, v) => {
  const p = n === null ? null : v.r.points[n], g = await page.evaluate(() => { const l = document.querySelector("#mkRead .mr-l"); return l.checkVisibility() ? l.textContent.replace(/\u00a0/g, " ").replace(/\u2019/g, "'") : null; });
  t(g === (p ? p.text.slice(0, p.cut) : null), "the line takes the first fact its place has room for, whole, and none when no fact fits", g);
};

async function again(page, t, v) {
  await columned(page);
  const asks = () => v.seen.filter((k) => k.startsWith("reading")).length;
  t(asks() === 1, "one request a page", asks());
  await page.clock.fastForward(301000);
  await page.waitForTimeout(200);
  t(asks() === 1, "and none within ten minutes", asks());
  v.over.reading = bodyOf(R.narrow, W.now + 602000);
  await page.clock.fastForward(301000);
  await page.locator("#mkRead .mr-f").first().focus();
  t(await until(page, (x) => ((document.querySelector("#mkRead .mr-t") || {}).textContent || "").replace(/\u00a0/g, " ") === x, R.narrow.thesis.text, 6000) && asks() === 2, "a newer reading takes the column's place", [asks(), await page.locator("#mkRead .mr-t").textContent()]);
  t(await page.evaluate(() => Boolean(document.activeElement && document.activeElement.closest("#mkRead"))), "and a reader inside it is still inside it");
}

const HOSTILE = (() => {
  const r = clone(R.sector);
  r.thesis.text = "Look <img src='data:,' onerror=window.__hit=1> here.";
  r.points[0] = { text: "<b>Bold</b> rose +1.6% <script>window.__hit=2</script>", marks: [[0, 11, "constructor"], [11, 5, "index.day"], [17, 22, "index.day"], [18, 9999, "tide.net"], "x", null], cites: ["index.day", "constructor", "__proto__"], pic: "constructor" };
  r.points[1] = { text: "No marks at all.", cites: ["nothing.here"] };
  r.watch = [{ text: "A name reports soon.", marks: [[2, 6, "calendar.report"]], cites: ["calendar.report"] }];
  r.facts["calendar.report"].v = "javascript:alert(1)";
  r.often = { text: "<i>Held</i> often.", k: 3, n: 9, on: "zz<b>", over: { length: 4 } };
  r.unknown = [{ kinds: ["vol"], text: "<img src=x onerror=window.__hit=3>" }, { kinds: ["tide"] }, null, "x"];
  return r;
})();
async function hostile(page, t) {
  t(await columned(page), "a strange row still draws");
  const g = await look(page, "#mkRead"), hit = await page.evaluate(() => window.__hit);
  t(hit === undefined && !g.tags.some((x) => /^(?:img|script|b|i)$/.test(x)) && g.thesis === HOSTILE.thesis.text && g.rate === HOSTILE.often.text, "WHAT IS STORED IS TEXT AND NEVER MARKUP", [hit, g.tags, g.rate]);
  t(g.lines[0].text === HOSTILE.points[0].text && JSON.stringify(g.lines[0].chips) === '[["index.day","+1.6%"]]', "a mark that is not a figure's is not a chip", g.lines[0]);
  t(g.chips.every((c) => c.href.startsWith("/flows/")), "and no address is taken from a figure", g.chips.map((c) => c.href));
}

const THIN = (() => {
  const r = clone(R.sector), id = "sectors.turnDay", p = r.points.find((x) => x.marks.some((m) => m[2] === id)), [from, to] = p.marks.find((m) => m[2] === id), by = 2 - (to - from), after = (n) => (n >= to ? n + by : n);
  p.text = p.text.slice(0, from) + "9%" + p.text.slice(to);
  p.marks = p.marks.map(([x, y, f]) => [after(x), after(y), f]);
  p.cut = after(p.cut);
  r.facts[id].display = "9%";
  return r;
})();
const LONG = (() => {
  const r = clone(R.sector), more = " The rest of the sentence runs on for as long as a sentence may run here.";
  for (const x of [...r.points, r.tension, ...r.watch]) x.text += more;
  r.unknown = [{ kinds: ["vol"], text: "Volatility: the feed gave no dated series." }, { kinds: ["rates"], text: "Rates and currencies stop at Thursday, Dec 3." }, { kinds: ["groups"], text: "The groups did not arrive for this session." }];
  return r;
})();
const wordy = (n) => { const r = clone(R.duet), [a, b, c] = r.points; r.points = [b, a, c]; for (const p of r.points.slice(0, n)) { p.text += " The rest of the sentence runs on for as long as a sentence may run here."; p.cut = null; } return r; };
const LATE = Object.freeze({ session: W.last, text: "The night run of Monday has not finished. These are Friday's figures." });
const HELD = (() => {
  const bits = (on) => Array.from({ length: 63 }, (_, i) => [0, 1, 2, 3].reduce((n, j) => n * 2 + (on(4 * i + j) ? 1 : 0), 0).toString(16)).join(""), past = (i) => i >= 100 && i < 250, lit = (i) => [118, 160, 161, 233].includes(i);
  return { ...clone(R.sector), often: { k: 4, n: 150, last: "2026-11-11", on: bits(lit), over: bits(past), text: "This held at 4 of the past 150 closes, last on Nov 11." } };
})();
const TOLD_BY = { ...clone(R.sector), by: "model", model: "@cf/x/model" };

const AWAY = "2026-11-02", NOTE = "Calls led the last half hour, by premium.", BRIEF = "The index rose 1.2% on Friday, its largest rise since Oct 1. Option premium closed at its highest since Nov 17.";
const briefOf = (session) => ({ text: BRIEF, llm: false, model: null, guard: null, generatedAt: W.last + "T22:40:00.000Z", fingerprint: session === null ? "v1|0a1b2c3d|m" : "day|" + session + "|0a1b2c3d" });
const liveNote = (text, at = Date.now()) => ({ status: "ok", notes: [{ text, llm: false, at, from: at - 18e5, to: at - 6e4 }] });
const homeRow = (body, status = 200, live = null) => async (route, u) => { if (live && u.pathname === "/api/flows/neuron-live") { await route.fulfill({ contentType: "application/json", body: JSON.stringify(liveNote(live)) }); return true; } if (u.pathname !== "/api/flows/reading") return false; await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }); return true; };
const unfold = async (page) => { await page.waitForSelector("#hmNeuronMore", { timeout: 30000 }); await until(page, () => window.FlowsUI && window.FlowsUI.marketRead); await page.waitForTimeout(500); await page.locator("#hmNeuronMore").focus(); await page.keyboard.press("Enter"); await until(page, () => document.querySelector("dialog.hm-sheet[open]")); await page.waitForTimeout(350); };
async function home(page, t, v) {
  const tile = await page.locator("#hmVerdictT").textContent();
  await unfold(page);
  const open = await page.evaluate(() => { const d = document.querySelector("dialog.hm-sheet[open]"), m = d.querySelector(".mr"), line = d.querySelector(".hm-verdict-line"); return { brief: line && line.checkVisibility() && line.textContent, shown: m && m.checkVisibility(), after: line && m && line.getBoundingClientRect().bottom <= m.getBoundingClientRect().top, wide: m ? [m, ...m.querySelectorAll("*")].filter((n) => n.checkVisibility() && !n.closest("svg") && n.getBoundingClientRect().right > m.parentElement.getBoundingClientRect().right + 0.5).map((n) => n.className).slice(0, 3) : [] }; });
  t(open.shown && open.brief === tile && open.after && open.wide.length === 0, "the brief stays on top and the reading opens behind it", open);
  const own = await page.evaluate(() => { const m = document.querySelector("dialog.hm-sheet[open] .mr"), d = m.parentElement; const c = document.createElement("div"); c.id = "mrLook"; d.insertBefore(c, m); c.append(m); return true; });
  const inside = await look(page, "#mrLook");
  argued(t, inside, v.r, "Home: ");
  t(own && inside.pics.length >= v.r.points.length - 1 && inside.pics.every((p) => p.drawn && Math.abs(p.drawn[0] - p.w) < 1), "Home: each point's picture is drawn once the sheet is open", inside.pics);
  pictured(t, await lamps(page, "#mrLook"), v.r, "Home: ");
  await clean(page, t, "#mrLook", "Home: ");
}
const tileNow = (page) => page.evaluate(() => { const n = document.querySelector("#hmVerdict"), b = n.getBoundingClientRect(), text = n.querySelector(".hm-verdict-text"); return { said: text.checkVisibility() && text.textContent.replace(/\s+/g, " ").trim(), at: [b.left, b.top, b.width, b.height].map(Math.round), home: !n.closest("dialog") }; });
const inSheet = (page) => page.evaluate(() => { const d = document.querySelector("dialog.hm-sheet[open]"), seen = (q) => [...d.querySelectorAll(q)].filter((n) => n.checkVisibility()).map((n) => n.textContent.replace(/\s+/g, " ").trim()).filter(Boolean); return { brief: seen(".hm-verdict-text"), from: seen(".hm-verdict-src"), name: seen(".hm-verdict-by"), claim: seen(".mr-t") }; });
async function told(page, t, v) {
  const was = await tileNow(page);
  await unfold(page);
  const open = await inSheet(page);
  t(open.claim.length === 1 && open.brief.length === 0 && open.from.length === 0 && open.name.length === 1, "THE BRIEF GIVES WAY TO A READING OF ITS OWN SESSION: no sentence of a day is told twice on one screen", open);
  await clean(page, t, "dialog.hm-sheet[open] .mr", "Home: ");
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("dialog.hm-sheet[open]"));
  await page.waitForTimeout(350);
  t(JSON.stringify(await tileNow(page)) === JSON.stringify(was) && was.home && was.said === v.said, "and the tile has its brief again, where it was and as tall", [was, await tileNow(page)]);
}
async function stands(page, t, v) {
  if (v.live) await until(page, () => document.querySelector("#hmVerdict[data-live]"));
  const was = await tileNow(page);
  await unfold(page);
  const open = await inSheet(page);
  t(open.brief.length === 1 && open.brief[0] === was.said && open.from.length === 1 && was.said === (v.live || v.said) && open.claim.length === (v.none ? 0 : 1), "THE BRIEF STANDS beside a reading of another session, a failed one, none, and as a live note", [open, was]);
}
async function homeLaws(page, t) {
  await unfold(page);
  const veil = await page.addStyleTag({ content: ".fx-side, .fx-bar, .fx-tabs, #flowsMain, .orc, .ak-dock { visibility: hidden !important; } dialog.hm-sheet[open] { visibility: visible !important; }" });
  await laws(page, t, "Home: ", { words: false });
  await veil.evaluate((n) => n.remove());
  await page.locator("dialog.hm-sheet[open] .mr-f").first().focus();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  t(await page.evaluate(() => !document.querySelector("dialog.hm-sheet[open]") && document.activeElement && document.activeElement.id === "hmNeuronMore"), "Home: Escape closes the sheet where it was opened", await page.evaluate(() => document.activeElement && document.activeElement.id));
}
async function dated(page, t, v) {
  const g = await look(page, "#mkRead"), old = Object.entries(v.r.facts).filter(([, f]) => f.session && f.session < v.r.session).map(([id]) => id), chip = g.chips.find((c) => old.includes(c.id));
  t(Boolean(v.r.older) && old.length > 0 && g.foot.some((x) => x.toLowerCase().includes(v.r.older.said.toLowerCase())), "a figure of an earlier day is dated at the foot", [v.r.older, g.foot]);
  t(Boolean(chip) && /day's close$/.test(chip.told), "and in its own words", chip && chip.told);
}
async function funded(page, t, v) {
  const g = await look(page, "#mkRead");
  t(g.pics.some((p) => p.kind === "funds") && g.chips.some((c) => c.id === "funds.spySum"), "fund money against the day has its own picture", g.pics.map((p) => p.kind));
  void v;
}

async function homeBare(page, t) {
  await unfold(page);
  t(await page.evaluate(() => { const m = document.querySelector("dialog.hm-sheet[open] .mr"); return !m || !m.checkVisibility(); }), "Home: with no reading the sheet is the brief's alone");
}

const DOWN = () => { const f = { down: true, test: (key) => f.down && /^reading/.test(key) }; return f; };
const market = (id, o, steps) => ({ id, o, steps }), pages = (id, o, steps) => ({ id, home: true, o, steps });
const beside = async (page, t) => { await columned(page); await floored(page); await laws(page, t, ""); await clean(page, t, "#mkRead", ""); };
const STEPS = [
  market("column", { r: R.sector }, [column]), market("column-narrow", { r: R.narrow }, [column]), market("column-quiet", { r: R.quiet }, [column]), market("column-running", { r: R.running }, [column]), market("column-wide", { r: R.sector, size: "wide" }, [column, beside]), market("column-funds", { r: R.funds, size: "wide" }, [column, funded]), market("column-dated", { r: R.dated, size: "wide" }, [column, dated]), market("column-thin", { r: THIN }, [column]), market("column-held", { r: HELD }, [column, counted]), market("column-model", { body: bodyOf(TOLD_BY, W.now, "model"), r: TOLD_BY }, [column]), market("column-late", { body: { ...bodyOf(R.sector, W.now), behind: LATE }, r: R.sector }, [column, behind]), market("row-late", { body: { ...bodyOf(R.sector, W.now), behind: LATE }, r: R.sector, size: "phone" }, [behind]), market("open", { r: R.sector }, [opened]),
  market("laws", { r: R.sector }, [beside]), market("fit", { r: R.sector }, [fitted]), market("long", { r: LONG }, [long]), market("wider", { r: R.sector }, [widened]), market("title", { r: R.sector }, [titled]), market("fit-narrow", { r: R.narrow }, [fitted]), market("pointer", { r: R.sector }, [pointed]), market("follow", { r: R.sector }, [followed]), market("tab", { r: R.sector }, [tabbed]), market("turn", { r: R.sector }, [turned]),
  market("tablet", { r: R.sector, size: "tablet" }, [row, sheet]), market("phone", { r: R.sector, size: "phone" }, [row, sheet]), market("phone-running", { r: R.running, size: "phone" }, [row, sheet]), market("tablet-laws", { r: R.sector, size: "tablet" }, [beside]), market("phone-laws", { r: R.sector, size: "phone" }, [beside]), market("touch", { r: R.sector, size: "phone" }, [touched]),
  market("arrival", { r: R.sector, hold: () => gate(/^reading/) }, [arrived]), market("arrival-phone", { r: R.sector, size: "phone", hold: () => gate(/^reading/) }, [arrived]), market("arrival-phone-long", { r: R.duet, size: "phone", hold: () => gate(/^reading/) }, [arrived, lined(0)]), market("arrival-phone-wordy", { r: wordy(1), size: "phone", hold: () => gate(/^reading/) }, [arrived, lined(1)]), market("arrival-phone-mute", { r: wordy(3), size: "phone", hold: () => gate(/^reading/) }, [arrived, lined(null)]), market("arrival-tablet", { r: R.duet, size: "tablet", hold: () => gate(/^reading/) }, [arrived, lined(0)]), market("column-duet", { r: R.duet }, [column]), market("again", { r: R.sector }, [again]), market("hostile", { r: HOSTILE }, [hostile]),
  market("pending", { body: { v: 1, status: "pending", reading: null } }, [bare]), market("pending-phone", { body: { v: 1, status: "pending", reading: null }, size: "phone" }, [bare]), market("pending-wide", { body: { v: 1, status: "pending", reading: null }, size: "wide" }, [bare]), market("failed", { r: R.sector, fail: DOWN }, [bare, healed]), market("failed-phone", { r: R.sector, size: "phone", fail: DOWN }, [bare, healed]), market("absent", { body: null }, [bare]),
  pages("home", { r: R.sector, size: "desk" }, [home]), pages("home-wide", { r: R.narrow, size: "wide" }, [home]), pages("home-phone", { r: R.sector, size: "phone" }, [home]), ...Object.keys(SIZE).map((size) => pages("home-laws-" + size, { r: R.sector, size }, [homeLaws])),
  pages("home-told", { r: R.sector, brief: R.sector.session }, [told]), pages("home-told-phone", { r: R.sector, brief: R.sector.session, size: "phone" }, [told]), pages("home-told-wide", { r: R.sector, brief: R.sector.session, size: "wide" }, [told]),
  pages("home-apart", { r: R.sector, brief: AWAY }, [stands]), pages("home-apart-older", { r: R.sector, brief: null }, [stands]), pages("home-apart-pending", { body: { v: 1, status: "pending", reading: null }, brief: R.sector.session }, [stands]), pages("home-apart-failed", { body: { error: { code: "store_quota" } }, status: 503, brief: R.sector.session }, [stands]), pages("home-apart-live", { r: R.sector, brief: R.sector.session, live: NOTE }, [stands]),
  pages("home-pending", { body: { v: 1, status: "pending", reading: null } }, [homeBare]), pages("home-failed", { body: { error: { code: "store_quota" } }, status: 503 }, [homeBare]),
];

async function run(job, patch = null) {
  const { r = null, body = r ? bodyOf(r, W.now) : null, size = "desk", hold = null, fail = null, status = 200, brief, live = null } = job.o, bad = [], over = { reading: body }, own = hold ? hold() : null, lost = fail ? fail() : null;
  const t = (ok, why, got) => { checks++; if (!ok && !bad.some((x) => x.startsWith(why))) bad.push(why + (got === undefined ? "" : ": " + (JSON.stringify(got) || String(got)).slice(0, 420))); };
  const v = job.home ? await openHome(browser, { viewport: SIZE[size], design: true, shell: true, read: true, reduced: true, coarse: size === "phone", onRoute: homeRow(body, status, live), patch, ...(brief === undefined ? {} : { summary: briefOf(brief) }) }) : await openPage(browser, W, "/flows/market/", { size, over, hold: own, fail: lost, patch });
  Object.assign(v, { r, over, gate: own, fail: lost, failed: lost !== null || body === null, size, live, said: BRIEF, none: !body || !body.reading });
  try { for (const step of job.steps) await step(v.page, t, v); } catch (e) { bad.push("THREW " + String(e.message).split("\n")[0]); }
  if (v.errors.length) bad.push("PAGE ERROR " + v.errors[0]);
  await v.context.close();
  return bad;
}

const PLANTED = [
  ["a chip one character late", READ, "const f = r.facts[id], text = item.text.slice(a, b);", "const f = r.facts[id], text = item.text.slice(a + 1, b);", { r: R.sector }, [column], /every figure in it is a chip/],
  ["a chip that lights its neighbour", READ, "g.getAttribute(\"data-f\").split(\" \").includes(now.id)", "!g.getAttribute(\"data-f\").split(\" \").includes(now.id)", { r: R.sector }, [column], /lights its own mark/],
  ["a caption that never changes", READ, "name.textContent = id && !still ? yardstick(r, id, W || name.clientWidth || 280) : ART.said(kind);", "name.textContent = ART.said(kind);", { r: R.sector, size: "tablet" }, [sheet], /names the figure's yardstick/],
  ["a foot that never says the yardstick", READ, "tell(id) { for (const p of lines) p.classList.toggle(\"is-on\", p.dataset.y === (id || \"\")); }", "tell() {}", { r: R.sector }, [column], /names the figure's yardstick/],
  ["gaps that are hidden and not counted", "/assets/css/flows-lux-read.css", ".mr[data-less~=\"gaps\"] .mr-gaps { display: inline; }\n", "", { r: LONG }, [column], /counted at the foot/],
  ["a second sentence hidden with nothing in its place", "/assets/css/flows-lux-read.css", ".mr-p:has(> .mr-g:not([hidden])) .mr-2", ".mr-p .mr-2", { r: R.sector }, [fitted], /only beside its own picture/],
  ["a late night run nobody hears of", READ, "const said = r.behind ? h(\"p\", { class: \"mr-b\" }, r.behind) : null;", "const said = null;", { body: { ...bodyOf(R.sector, W.now), behind: LATE }, r: R.sector }, [behind], /SAID BEFORE THE CLAIM/],
  ["a strip that is never drawn", READ, "if (strip) LX.stage(", "if (false) LX.stage(", { r: HELD }, [counted], /drawn under the claim/],
  ["a model that is not named", READ, "r.by === \"model\" ? ", "false ? ", { body: bodyOf(TOLD_BY, W.now, "model"), r: TOLD_BY }, [column], /who wrote it/],
  ["a light left on", READ, "show(on ? on.dataset.f : null); }, LINGER)", "void on; }, LINGER)", { r: R.sector }, [column], /comes to rest/],
  ["a column taller than its pane", READ, "if (a.offsetHeight <= H) break;", "break;", { r: R.sector }, [fitted], /whole argument is on the screen/],
  ["a fit that forgets the width", READ, "size = body.clientWidth + \"x\" + body.clientHeight", "size = \"x\" + body.clientHeight", { r: R.sector }, [widened], /a wider pane/],
  ["a Floor whose sentence the column cuts", "/assets/js/flows-market-floor.js", "kit.say(\"Floor\", told, told && told.replace(/(?:, against|;) .*$/, \".\").replace(/ of \\S+ in (?=flagged )/, \" of \"));", "kit.say(\"Floor\", told);", { r: R.sector }, [titled], /own sentence stands whole/],
  ["a sentence measured before its date", "/assets/js/flows-market.js", "fit($(\"mk\" + id + \"T\")); fit(el); },", "fit(el); },", { r: R.sector }, [titled], /date that lands/],
  ["a sentence measured before its font", "/assets/js/flows-market.js", "  if (document.fonts) document.fonts.addEventListener(\"loadingdone\", refit);\n", "", { r: R.sector }, [titled], /arrives late/],
  ["a scrolling column that cuts its figures", "/assets/css/flows-lux-read.css", "[data-over] { right: -10px; left: -10px; padding-inline: 10px; ", "[data-over] { ", { r: LONG }, [long], /cuts no figure/],
  ["a foot that cannot be reached", "/assets/css/flows-lux-read.css", "overflow: hidden auto;", "overflow: hidden;", { r: LONG }, [long], /scrolling its own pane/],
  ["premium's chip opens the sectors", READ, "tide: \"tide\"", "tide: \"sectors\"", { r: R.sector }, [column], /where its instrument lives/],
  ["a line cut short", "/assets/css/flows-lux-read.css", ".mr-f { margin-inline: -5px; padding: 4px 5px;", ".mr-x { max-height: 1.2em; overflow: hidden; }\n.mr-f { margin-inline: -5px; padding: 4px 5px;", { r: R.sector }, [fitted], /no line cut/],
  ["a sheet that slides sideways", "/assets/css/flows-lux-read.css", "font-variant-numeric: tabular-nums; text-wrap: pretty; }", "font-variant-numeric: tabular-nums; white-space: nowrap; }", { r: R.sector, size: "phone" }, [sheet], /without moving sideways/],
  ["figures too thin to hit", "/assets/css/flows-lux-read.css", "padding: 4px 5px; color", "padding: 0 5px; color", { r: R.sector }, [column], /a pointer can hit/],
  ["a short figure too narrow to hit", "/assets/css/flows-lux-read.css", "padding: 4px 5px; color", "padding: 4px 1px; color", { r: THIN }, [column], /a pointer can hit/],
  ["a first tap that leaves", READ, "if (c.dataset.touch && held !== id) { e.preventDefault(); show(id); }", "void held;", { r: R.sector, size: "phone" }, [touched], /first tap lights/],
  ["a sheet left over the view it opened", READ, "if (page) page.close();\n", "", { r: R.sector, size: "phone" }, [touched], /out of the way/],
  ["a brief told again above a reading of its own session", READ, "r.session === tile.dataset.brief", "false", { r: R.sector, brief: R.sector.session }, [told], /GIVES WAY/],
  ["a brief hidden beside a reading of another session", READ, "r.session === tile.dataset.brief", "true", { r: R.sector, brief: AWAY }, [stands], /THE BRIEF STANDS/],
  ["a live note hidden with the brief it stands in for", "/assets/css/flows-lux-read.css", ".hm-verdict[data-told]:not([data-live], [data-night=\"on\"])", ".hm-verdict[data-told]", { r: R.sector, brief: R.sector.session, live: NOTE }, [stands], /THE BRIEF STANDS/],
  ["a brief taken off the tile as well", "/assets/css/flows-lux-read.css", ".hm-sheet > .hm-verdict[data-told]", ".hm-verdict[data-told]", { r: R.sector, brief: R.sector.session }, [told], /tile has its brief again/],
  ["an empty pane after a failed read", READ, "return read().then((got) => { if (!got) empty(); return got; });", "return read();", { r: R.sector, fail: DOWN }, [bare], /a pane with no reading says so/],
  ["a failed read told as a first night", READ, "none = next ? null : b && b.status === \"pending\" ? \"pending\" : \"failed\";", "none = \"pending\";", { r: R.sector, fail: DOWN }, [bare], /one plain sentence/],
  ["a retry that drops the focus", READ, "kept(!document.activeElement || document.activeElement === document.body);", "", { r: R.sector, fail: DOWN }, [bare, healed], /the focus on it/],
  ["a sentence read as markup", READ, "h(\"p\", { class: \"mr-t\" }, whole(r.thesis.text)), often", "Object.assign(document.createElement(\"p\"), { className: \"mr-t\", innerHTML: r.thesis.text }), often", { r: HOSTILE }, [hostile], /never markup|PAGE ERROR|THREW/i],
  ["a reading asked for every five minutes", READ, "AGAIN = 600000", "AGAIN = 240000", { r: R.sector }, [again], /none within ten minutes/],
  ["a picture as a stop on the way", READ, "tabindex: \"-1\", \"aria-hidden\": \"true\"", "tabindex: \"0\"", { r: R.sector }, [tabbed], /no picture stops it/],
  ["a pane that drops the focus when it changes its form", READ, "      kept(own);\n", "", { r: R.sector }, [turned], /keeps the focus it held/],
  ["a pane that takes the focus at every size", READ, "const n = own && !host.contains(document.activeElement) ?", "const n = !host.contains(document.activeElement) ?", { r: R.sector }, [turned], /no focus it did not hold/],
  ["a pane that grows when the reading lands", "/assets/css/flows-lux-market.css", "clamp(300px, 23.4vw, 460px)", "auto", { r: R.sector, hold: () => gate(/^reading/) }, [arrived], /nothing moves/],
  ["a fact its place has no room for", READ, "return host.offsetHeight <= room + 0.5; });", "return true; });", { r: wordy(1), size: "phone", hold: () => gate(/^reading/) }, [arrived], /nothing moves/],
  ["a line that keeps a fact that does not fit", READ, "line.hidden = !openings(r).some(", "openings(r).some(", { r: wordy(3), size: "phone", hold: () => gate(/^reading/) }, [arrived], /nothing moves/],
  ["a place too small for three lines and their fact", "/assets/css/flows-lux-market.css", ".mr-col { order: -1; min-height: 133px; }", ".mr-col { order: -1; min-height: 114px; }", { r: R.duet, size: "phone", hold: () => gate(/^reading/) }, [arrived, lined(0)], /first fact its place has room for/],
];

try {
  const paths = new Set(Object.values(R).flatMap((r) => lines(r).flatMap((x) => x.chips.map((c) => placeOf(c[0], r)))));
  if (on(1) && !ONLY) {
    const tile = (o) => /<section class="ui-card hm-verdict[^>]*>/.exec(overviewPage({ username: "m", design: true, now: W.now, ...o }))[0], day = briefOf("2026-12-18"), old = briefOf(null);
    assert.deepEqual([/ data-brief="2026-12-18"/.test(tile({ read: true, summary: day })), tile({ read: true, summary: old }), overviewPage({ username: "m", design: true, now: W.now, summary: day }).includes("data-brief")], [true, tile({ summary: old }), false], "the tile names its brief's session only where a reading can stand in for it, and only for a brief of a day"); checks++;
    const own = await pageHtml("/flows/market/"), off = await pageHtml("/flows/market/", { FLOWS_MARKET_READ: "off" }), front = await pageHtml("/flows/"), bare = await pageHtml("/flows/", { FLOWS_MARKET_READ: "off" });
    for (const p of paths) { const u = new URL(p, "https://bench.test"), view = /view=(\w+)/.exec(u.hash); assert.ok((await pageHtml(u.pathname)).length > 1000 && (!view || own.includes('data-panel="' + view[1] + '"')), "a chip's address is a page the site serves: " + p); checks++; }
    assert.ok(own.includes('id="mkRead"') && own.split('data-defer="market-read"').length === 3 && front.split('data-defer="market-read"').length === 3, "the switch puts the pane on Market and the group on both"); checks++;
    assert.ok(!off.includes("mkRead") && !off.includes("market-read") && !bare.includes("market-read"), "and with it off neither page knows the reading"); checks++;
  }
  for (const job of on(1) ? STEPS : []) {
    if (ONLY && !ONLY.test(job.id)) continue;
    const at = Date.now(), bad = await run(job);
    console.log(`${bad.length ? "FAIL" : "ok"} ${job.id} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
    bad.forEach((x) => console.log("  " + x));
    if (bad.length) wrong.push(job.id + ": " + bad[0]);
  }
  let caught = 0;
  for (const [name, file, from, to, o, steps, want] of on(2) ? PLANTED : []) {
    if (ONLY && !ONLY.test("planted " + name)) continue;
    const bad = await run({ o, steps, home: "brief" in o }, { [file]: [[from, to]] });
    if (bad.some((x) => want.test(x))) { caught++; if (ONLY) console.log("caught " + name + "\n  " + bad.join("\n  ")); }
    else { console.log("MISSED " + name + "\n  " + bad.join("\n  ")); wrong.push("PLANTED WRONG BUILD NOT CAUGHT: " + name); }
  }
  assert.deepEqual(wrong, []);
  console.log(`flows-market-read-render: ${checks} checks, ${caught} planted wrong builds caught.`);
} finally { await browser.close(); }
