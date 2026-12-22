import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { launch } from "./lib/browser.mjs";
import { SIZE, build, gate, openPage, pageHtml, places, shifts } from "./lib/bench-world.mjs";
import { wordFaults } from "./lib/bench-rig.mjs";
import { audit, focusAudit } from "./lib/design2-audit.mjs";
import { openHome } from "./lib/home-fixtures.mjs";
import { luxFaults, luxRead, readWith } from "./lib/lux-audit.mjs";
import { TOLD, bodyOf, nightReading, runningReading } from "./lib/market-read-world.mjs";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"), ONLY = process.env.MR_ONLY ? new RegExp(process.env.MR_ONLY) : null;
const W = build({ seed: 3 }), R = { sector: nightReading(W.last), narrow: nightReading(W.last, TOLD.narrow), quiet: nightReading(W.last, TOLD.quiet), funds: nightReading(W.last, TOLD.funds), running: runningReading(W) };
const FORBIDDEN = /\b(?:will|should|shall|expect|likely|forecast|predict|target|tape|unusual|conviction)\b|vendor|undefined|NaN|\bnull\b/i, READ = "/assets/js/flows-market-read.js";
const clone = (v) => JSON.parse(JSON.stringify(v));
const said = (x) => ({ text: x.text, chips: x.marks.map(([a, b, id]) => [id, x.text.slice(a, b)]) });
const lines = (r) => [...r.points, ...(r.tension && !r.tension.none ? [r.tension] : []), ...r.watch].map(said);
const report = (r) => r.facts["calendar.report"].v;
const PLACE = [[/^index\.(?:day|times|since)$/, () => "/flows/ticker/?t=QQQ"], [/^index\.spy/, () => "/flows/ticker/?t=SPY"], [/^index\.(?:small|size)/, () => "/flows/ticker/?t=IWM"], [/^(?:tide|breadth|funds)\./, () => "/flows/market/#view=tide"], [/^sectors\./, () => "/flows/market/#view=sectors"],
  [/^vol\./, () => "/flows/market/#view=volatility"], [/^dealers\./, () => "/flows/ticker/?t=SPY"], [/^calendar\.release/, () => "/flows/events/"], [/^calendar\.report/, (r) => "/flows/ticker/?t=" + report(r)]];
const placeOf = (id, r) => PLACE.find(([re]) => re.test(id))[1](r);

const browser = await launch();
let checks = 0;

const look = (page, root) => page.evaluate((sel) => {
  const box = document.querySelector(sel), seen = (n) => Boolean(n) && n.checkVisibility(), said = (t) => t.replace(/\u2060/g, "").replace(/\u00a0/g, " "), bare = (n) => { const c = n.cloneNode(true); c.querySelectorAll(".mr-k").forEach((k) => k.remove()); return said(c.textContent).trim(); };
  if (!box) return null;
  const a = box.querySelector(".mr-a"), t = box.querySelector(".mr-t"), words = (n) => { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), r = document.createRange(), out = []; while (w.nextNode()) { r.selectNodeContents(w.currentNode); out.push(...r.getClientRects()); } return out; };
  const cut = (n) => { const b = n.getBoundingClientRect(); return words(n).some((q) => q.top < b.top - 1 || q.bottom > b.bottom + 1 || q.left < b.left - 1 || q.right > b.right + 1); };
  return {
    thesis: t && said(t.textContent), words: box.innerText, tags: [...new Set([...box.querySelectorAll("*")].map((n) => n.tagName.toLowerCase()))],
    lines: [...box.querySelectorAll(".mr-x")].map((n) => ({ text: bare(n), chips: [...n.querySelectorAll(".mr-f")].map((c) => [c.dataset.f, said(c.textContent)]) })), leads: [...box.querySelectorAll(".mr-x .mr-k")].map((k) => k.textContent), foot: [...box.querySelectorAll(".mr-u")].filter(seen).map((n) => said(n.textContent)),
    chips: [...box.querySelectorAll(".mr-f")].map((c) => ({ id: c.dataset.f, href: c.getAttribute("href"), told: c.getAttribute("aria-description"), size: ["width", "height"].map((k) => Math.round(c.getBoundingClientRect()[k] * 10) / 10) })),
    pics: [...box.querySelectorAll(".mr-g")].filter(seen).map((g) => { const p = g.querySelector(".mr-plot"), s = p.querySelector("svg"); return { kind: g.dataset.pic, h: p.clientHeight, w: p.clientWidth, drawn: s ? [s.viewBox.baseVal.width, s.viewBox.baseVal.height] : null, says: g.querySelector(".mr-c").textContent }; }),
    whole: a ? { h: a.offsetHeight, room: box.querySelector(".mr").clientHeight, cut: [...a.querySelectorAll(".mr-t, .mr-x, .mr-u")].filter((n) => seen(n) && cut(n)).map((n) => n.textContent.slice(0, 60)) } : null,
  };
}, root);

const lamps = (page, root) => page.evaluate(async (sel) => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), box = document.querySelector(sel), out = [], said = (t) => t.replace(/\u2060/g, "").replace(/\u00a0/g, " ");
  const state = (block) => { const g = block.querySelector(".mr-g"), s = g.querySelector("svg"); return { says: said(g.querySelector(".mr-c").textContent), on: [...block.querySelectorAll(".mr-f.is-lit")].map((c) => c.dataset.f), has: s.classList.contains("has-lit"), marks: [...s.querySelectorAll(".mr-m")].map((m) => ({ ids: m.dataset.f.split(" "), lit: m.classList.contains("is-lit"), texts: [...(m.tagName.toLowerCase() === "text" ? [m] : m.querySelectorAll("text"))].map((x) => said(x.textContent)) })) }; };
  for (const block of box.querySelectorAll(".mr-p")) {
    const g = block.querySelector(".mr-g");
    if (!g || !g.checkVisibility()) continue;
    const rest = state(block), chips = [];
    for (const c of block.querySelectorAll(".mr-f")) { c.focus({ preventScroll: true }); await frames(); chips.push({ id: c.dataset.f, text: said(c.textContent), ...state(block) }); c.blur(); }
    await new Promise((r) => setTimeout(r, 220));
    out.push({ pic: g.dataset.pic, rest, chips, after: state(block) });
  }
  return out;
}, root);

const until = (page, f, arg, ms = 20000) => page.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
const columned = async (page) => { const got = await until(page, () => { const p = document.getElementById("mkRead"); return p && !p.dataset.state && p.dataset.place && p.querySelector(".mr-t"); }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); return got; };
const floored = (page) => until(page, () => { const p = document.getElementById("mkFloor"); return p && !p.dataset.state; }, null, 30000);

function argued(t, g, r, where) {
  t(g && g.thesis === r.thesis.text, where + "the reading's sentence stands first, as it was written", g && g.thesis);
  t(JSON.stringify(g.lines) === JSON.stringify(lines(r)), where + "every line is the stored line and every figure in it is a chip", g.lines.filter((x, i) => JSON.stringify(x) !== JSON.stringify(lines(r)[i])).slice(0, 2));
  t(g.leads.join() === [...(r.tension && !r.tension.none ? ["Against it"] : []), ...(r.watch.length ? ["Watch"] : [])].join(), where + "what disagrees and what to watch are named", g.leads);
  t(r.unknown.every((u) => g.foot.some((x) => x.includes(u.title + ": " + u.reason + "."))) && (r.unknown.length > 0) === g.foot.some((x) => x.startsWith("Not known")), where + "what is not known is said with its reason", g.foot);
  t(Boolean(r.tension && r.tension.none) === g.foot.some((x) => x.trim() === "Nothing else measured here disagrees with that."), where + "and a day nothing disagrees with says so", g.foot);
  t(!r.note || g.foot[g.foot.length - 1].includes(r.note), where + "the dealer convention stands at the foot", g.foot);
  t(g.chips.every((c) => c.href === placeOf(c.id, r)), where + "a chip leads to where its instrument lives", g.chips.filter((c) => c.href !== placeOf(c.id, r)).map((c) => [c.id, c.href]));
  t(g.chips.every((c) => c.told.startsWith(r.facts[c.id].label) && (!r.facts[c.id].note || c.told.includes(r.facts[c.id].note))), where + "and says what it measures, by which yardstick");
  t(g.chips.every((c) => Math.min(...c.size) >= 24), where + "a figure is a target a pointer can hit", g.chips.filter((c) => Math.min(...c.size) < 24).map((c) => [c.id, c.size]));
  t(!FORBIDDEN.test(g.words), where + "in the house's words", FORBIDDEN.exec(g.words));
  const long = [g.thesis, ...g.lines.map((x) => x.text), ...g.foot].flatMap((x) => x.split(/(?<=[.!?])\s+/)).filter((s) => s.split(/\s+/).length > 14);
  t(long.length === 0, where + "in sentences of fourteen words or fewer", long);
}

function pictured(t, seen, r, where) {
  const shown = Object.values(r.facts).map((f) => f.display), figures = (m) => m.texts.filter((x) => /\d/.test(x)), own = (x) => (x.replace(/SY[A-Z]\d{3}|Nasdaq 100/g, " ").match(/[\u00b1+\u2212]?\$?\d[\d.,:]*[KMB%x]?/g) || []).every((n) => shown.some((d) => d.includes(n)));
  for (const b of seen) for (const c of b.chips) {
    const f = r.facts[c.id], lit = c.marks.filter((m) => m.lit);
    t(lit.length > 0 && c.marks.every((m) => m.lit === m.ids.includes(c.id)) && c.has, where + "a chip lights its own mark and no other", [b.pic, c.id, c.marks.map((m) => [m.ids.join(" "), m.lit])]);
    t(c.on.length > 0 && c.on.every((x) => x === c.id), where + "and is lit itself", [c.id, c.on]);
    t([f.label, f.note].filter(Boolean).some((x) => c.says.toLowerCase().includes(x.toLowerCase())), where + "the caption names the figure's yardstick", [c.id, c.says]);
    t(c.marks.flatMap(figures).every(own), where + "no picture prints a figure the reading does not hold", c.marks.flatMap(figures).filter((x) => !own(x)));
  }
  t(seen.length > 0 && seen.some((b) => b.chips.some((c) => /\d/.test(c.text) && c.marks.some((m) => m.lit && m.texts.some((x) => x.includes(c.text))))), where + "a figure is printed beside its own mark");
  t(seen.every((b) => b.after.says === b.rest.says && !b.after.has && b.after.on.length === 0 && JSON.stringify(b.after.marks) === JSON.stringify(b.rest.marks)), where + "a picture comes to rest as it was", seen.map((b) => [b.rest.says, b.after.says]));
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
  argued(t, await look(page, "#mkRead"), v.r, "");
  pictured(t, await lamps(page, "#mkRead"), v.r, "");
}

const FITS = [[1440, 900, 2], [1920, 1080, 4], [2560, 1440, 4], [1680, 900, 2], [1280, 800, 0], [1440, 900, 2]];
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
    t(g.pics.length >= least && g.pics.every((p) => p.h >= 44 && p.drawn && Math.abs(p.drawn[0] - p.w) < 1 && Math.abs(p.drawn[1] - p.h) < 1), at + "with as many pictures as its height holds, each drawn at its own size", g.pics);
    t(g.lines.length === first.lines.length && g.thesis === first.thesis, at + "a picture gives way before a sentence does");
  }
  t(JSON.stringify(await look(page, "#mkRead")) === JSON.stringify(first), "the first size again is the first column again");
  await page.setViewportSize({ width: 1280, height: 720 });
  t(await until(page, () => document.getElementById("mkRead").dataset.place === "row", null, 4000) && await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.getElementById("mkRead").getBoundingClientRect().height < 80), "a window too low for the argument shows its one line", await page.locator("#mkRead").getAttribute("data-place"));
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
  const seen = [];
  await page.setViewportSize({ width: 1210, height: 900 });
  await page.waitForTimeout(300);
  await drawnAll(page);
  for (const height of [900, 940, 900]) { await page.setViewportSize({ width: 1960, height }); await page.waitForTimeout(300); await drawnAll(page); seen.push(JSON.stringify((await look(page, "#mkRead")).pics)); }
  t(seen[0] === seen[2], "a wider pane is measured again, not only a taller one", [seen[0], seen[2]]);
}
async function long(page, t) {
  await columned(page);
  await page.setViewportSize({ width: 1200, height: 770 });
  await page.waitForTimeout(400);
  const at = await page.evaluate(() => { const q = document.querySelector("#mkRead .mr").getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
  await page.mouse.move(at[0], at[1]);
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(400);
  const g = await page.evaluate(() => { const b = document.querySelector("#mkRead .mr"), f = b.querySelector(".is-foot"); return { over: b.hasAttribute("data-over"), pics: [...b.querySelectorAll(".mr-g")].filter((n) => n.checkVisibility()).length, foot: f.getBoundingClientRect().bottom <= b.getBoundingClientRect().bottom + 0.5, page: document.documentElement.scrollHeight <= innerHeight + 1, out: [...b.querySelectorAll(".mr-f")].filter((c) => { const q = c.getBoundingClientRect(), w = b.getBoundingClientRect(); return q.left < w.left || q.right > w.left + b.clientWidth; }).map((c) => c.textContent) }; });
  t(g.over && g.pics === 0 && g.foot && g.page, "the longest argument in the lowest window is read by scrolling its own pane", g);
  t(g.out.length === 0, "and the pane that scrolls cuts no figure at its side", g.out);
}

async function pointed(page, t, v) {
  await columned(page);
  const id = "sectors.turnNet", chip = page.locator('#mkRead .mr-f[data-f="' + id + '"]').first(), block = page.locator("#mkRead .mr-p").first(), state = () => block.evaluate((b) => ({ says: b.querySelector(".mr-c").textContent, on: [...b.querySelectorAll(".mr-f.is-lit")].map((c) => c.dataset.f), lit: [...b.querySelectorAll(".mr-m.is-lit")].map((m) => m.dataset.f) }));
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
  t(walked.join() === lines(v.r).flatMap((x) => x.chips.map((c) => c[0])).join(), "Tab walks the chips in reading order and no picture stops it", walked);
}

async function turned(page, t) {
  await columned(page);
  await page.locator("#mkRead .mr-f").nth(2).focus();
  const at = () => page.evaluate(() => { const a = document.activeElement; return a && a.closest("#mkRead") ? a.className.split(" ")[0] : null; });
  const to = async (width, place) => { await page.setViewportSize({ width, height: 900 }); await until(page, (p) => document.getElementById("mkRead").dataset.place === p, place, 4000); await page.waitForTimeout(700); return at(); };
  t(await to(1100, "row") === "mr-row", "a pane that changes its form keeps the focus it held, from the column to its line", await at());
  t(await to(1440, "column") === "mr-f", "a pane that changes its form keeps the focus it held, from its line to the column", await at());
  await page.evaluate(() => document.activeElement.blur());
  t(await to(1100, "row") === null && await to(1440, "column") === null, "and it takes no focus it did not hold", await at());
}
async function row(page, t, v) {
  t(await columned(page) && await page.locator("#mkRead").getAttribute("data-place") === "row", "a narrow screen shows one line");
  const g = await page.evaluate(() => { const p = document.getElementById("mkRead"), b = p.querySelector("button.mr-row"), q = p.getBoundingClientRect(), f = document.getElementById("mkFloor").getBoundingClientRect(); return { text: b && b.innerText.trim(), n: p.querySelectorAll("button, a").length, h: q.height, above: q.bottom <= f.top + 0.5, pops: b && b.getAttribute("aria-haspopup") }; });
  t(g.text === v.r.thesis.text && g.n === 1 && g.above && g.pops === "dialog", "the reading's sentence, above the Floor", g);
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
  const end = await page.evaluate(async () => { const d = document.getElementById("mrSheet"), b = [d, ...d.querySelectorAll("*")].find((n) => n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)); if (b) { b.scrollTop = b.scrollHeight; await new Promise((r) => requestAnimationFrame(r)); } const f = d.querySelector(".is-foot").getBoundingClientRect(), q = d.getBoundingClientRect(); return { foot: f.bottom, end: Math.min(q.bottom, innerHeight), wide: Math.max(...[...d.querySelectorAll(".lx-sheet-b, .mr, .mr-a")].map((n) => n.scrollWidth - n.clientWidth)) }; });
  t(end.foot <= end.end + 0.5 && end.wide <= 0, "and reads to its last line without moving sideways", end);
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

async function gone(page, t) {
  await floored(page);
  await until(page, () => !document.getElementById("mkRead"), null, 12000);
  const g = await page.evaluate(() => { const p = document.getElementById("mkRead"), f = document.getElementById("mkFloor").getBoundingClientRect(), s = document.getElementById("mkP-floor").getBoundingClientRect(); return { pane: Boolean(p), wide: Math.round(s.width - f.width) }; });
  t(!g.pane && g.wide === 0, "with no reading the Floor has the page to itself", g);
}

async function arrived(page, t, v) {
  await until(page, () => window.FlowsUI && window.FlowsUI.marketRead);
  await floored(page);
  await page.waitForTimeout(400);
  const ids = ["mkHero", "mkStage", "mkFloor", "mkRead"], tall = () => page.evaluate(() => document.getElementById("mkRead").getBoundingClientRect().height), stood = await tall(), was = await places(page, ids), rest = await page.evaluate(() => document.getElementById("mkRead").innerText.trim());
  t(await page.locator("#mkRead").getAttribute("data-state") === "wait" && rest === "Market reading", "until it comes, the pane rests with its name", rest);
  v.gate.go();
  await columned(page);
  const moved = (await shifts(page)).filter((q) => q[0] >= 0.0005);
  t(JSON.stringify(await places(page, ids)) === JSON.stringify(was) && moved.length === 0, "nothing moves when it does", [stood, await tall(), moved]);
}

async function again(page, t, v) {
  await columned(page);
  const asks = () => v.seen.filter((k) => k.startsWith("reading")).length;
  t(asks() === 1, "one request a page", asks());
  await page.clock.fastForward(301000);
  await page.waitForTimeout(200);
  t(asks() === 1, "and none within ten minutes", asks());
  v.over.reading = bodyOf(R.narrow, W.now + 602000);
  await page.clock.fastForward(301000);
  t(await until(page, (x) => (document.querySelector("#mkRead .mr-t") || {}).textContent === x, R.narrow.thesis.text, 6000) && asks() === 2, "a newer reading takes the column's place", [asks(), await page.locator("#mkRead .mr-t").textContent()]);
}

const HOSTILE = (() => {
  const r = clone(R.sector);
  r.thesis.text = "Look <img src='data:,' onerror=window.__hit=1> here.";
  r.points[0] = { text: "<b>Bold</b> rose +1.6% <script>window.__hit=2</script>", marks: [[0, 11, "constructor"], [11, 5, "index.day"], [17, 22, "index.day"], [18, 9999, "tide.net"], "x", null], cites: ["index.day", "constructor", "__proto__"], pic: "constructor" };
  r.points[1] = { text: "No marks at all.", cites: ["nothing.here"] };
  r.watch = [{ text: "A name reports soon.", marks: [[2, 6, "calendar.report"]], cites: ["calendar.report"] }];
  r.facts["calendar.report"].v = "javascript:alert(1)";
  return r;
})();
async function hostile(page, t) {
  t(await columned(page), "a strange row still draws");
  const g = await look(page, "#mkRead"), hit = await page.evaluate(() => window.__hit);
  t(hit === undefined && !g.tags.some((x) => /^(?:img|script|b)$/.test(x)) && g.thesis === HOSTILE.thesis.text, "WHAT IS STORED IS TEXT AND NEVER MARKUP", [hit, g.tags]);
  t(g.lines[0].text === HOSTILE.points[0].text && JSON.stringify(g.lines[0].chips) === '[["index.day","+1.6%"]]', "a mark that is not a figure's is not a chip", g.lines[0]);
  t(g.chips.every((c) => c.href.startsWith("/flows/")), "and no address is taken from a figure", g.chips.map((c) => c.href));
}

const THIN = (() => {
  const r = clone(R.sector), id = "sectors.turnShare", p = r.points.find((x) => x.marks.some((m) => m[2] === id)), at = p.marks.find((m) => m[2] === id)[0], back = (n) => (n > at ? n - 1 : n);
  p.text = p.text.slice(0, at) + p.text.slice(at + 1);
  p.marks = p.marks.map(([a, b, f]) => [back(a), back(b), f]);
  r.facts[id].display = r.facts[id].display.slice(1);
  return r;
})();
const LONG = (() => {
  const r = clone(R.sector), more = " The rest of the sentence runs on for as long as a sentence may run here.";
  for (const x of [...r.points, r.tension, ...r.watch]) x.text += more;
  r.unknown = [{ kind: "vol", title: "Volatility", reason: "the feed gave no dated series" }, { kind: "rates", title: "Rates, dollar and crude", reason: "their series stop at Thursday, Dec 3" }, { kind: "groups", title: "Groups", reason: "the groups did not arrive for this session" }];
  return r;
})();

const homeRow = (body, status = 200) => async (route, u) => { if (u.pathname !== "/api/flows/reading") return false; await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }); return true; };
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
  const g = await look(page, "#mkRead"), id = "funds.spySum", chip = g.chips.find((c) => c.id === id);
  t(g.pics.some((p) => p.kind === "funds") && Boolean(chip), "fund money against the day has its own picture", g.pics.map((p) => p.kind));
  t(Boolean(v.r.older) && g.foot.some((x) => x.toLowerCase().startsWith(v.r.older.said.toLowerCase())), "a figure of an earlier day is dated at the foot", [v.r.older, g.foot]);
  t(Boolean(chip) && /day\u2019s close$/.test(chip.told), "and in its own words", chip && chip.told);
}

async function homeBare(page, t) {
  await unfold(page);
  t(await page.evaluate(() => { const m = document.querySelector("dialog.hm-sheet[open] .mr"); return !m || !m.checkVisibility(); }), "Home: with no reading the sheet is the brief's alone");
}

const market = (id, o, steps) => ({ id, o, steps }), pages = (id, o, steps) => ({ id, home: true, o, steps });
const beside = async (page, t) => { await columned(page); await floored(page); await laws(page, t, ""); await clean(page, t, "#mkRead", ""); };
const STEPS = [
  market("column", { r: R.sector }, [column]), market("column-narrow", { r: R.narrow }, [column]), market("column-quiet", { r: R.quiet }, [column]), market("column-running", { r: R.running }, [column]), market("column-wide", { r: R.sector, size: "wide" }, [column, beside]), market("column-funds", { r: R.funds, size: "wide" }, [column, dated]), market("column-thin", { r: THIN }, [column]),
  market("laws", { r: R.sector }, [beside]), market("fit", { r: R.sector }, [fitted]), market("long", { r: LONG }, [long]), market("wider", { r: R.sector }, [widened]), market("title", { r: R.sector }, [titled]), market("fit-narrow", { r: R.narrow }, [fitted]), market("pointer", { r: R.sector }, [pointed]), market("follow", { r: R.sector }, [followed]), market("tab", { r: R.sector }, [tabbed]), market("turn", { r: R.sector }, [turned]),
  market("tablet", { r: R.sector, size: "tablet" }, [row, sheet]), market("phone", { r: R.sector, size: "phone" }, [row, sheet]), market("phone-running", { r: R.running, size: "phone" }, [row, sheet]), market("tablet-laws", { r: R.sector, size: "tablet" }, [beside]), market("phone-laws", { r: R.sector, size: "phone" }, [beside]), market("touch", { r: R.sector, size: "phone" }, [touched]),
  market("arrival", { r: R.sector, hold: () => gate(/^reading/) }, [arrived]), market("arrival-phone", { r: R.sector, size: "phone", hold: () => gate(/^reading/) }, [arrived]), market("again", { r: R.sector }, [again]), market("hostile", { r: HOSTILE }, [hostile]),
  market("pending", { body: { v: 1, status: "pending", reading: null } }, [gone]), market("failed", { r: R.sector, fail: /^reading/ }, [gone]), market("absent", { body: null }, [gone]),
  pages("home", { r: R.sector, size: "desk" }, [home]), pages("home-wide", { r: R.narrow, size: "wide" }, [home]), pages("home-phone", { r: R.sector, size: "phone" }, [home]), ...Object.keys(SIZE).map((size) => pages("home-laws-" + size, { r: R.sector, size }, [homeLaws])),
  pages("home-pending", { body: { v: 1, status: "pending", reading: null } }, [homeBare]), pages("home-failed", { body: { error: { code: "store_quota" } }, status: 503 }, [homeBare]),
];

async function run(job, patch = null) {
  const { r = null, body = r ? bodyOf(r, W.now) : null, size = "desk", hold = null, fail = null, status = 200 } = job.o, bad = [], over = { reading: body }, own = hold ? hold() : null;
  const t = (ok, why, got) => { checks++; if (!ok && !bad.some((x) => x.startsWith(why))) bad.push(why + (got === undefined ? "" : ": " + (JSON.stringify(got) || String(got)).slice(0, 420))); };
  const v = job.home ? await openHome(browser, { viewport: SIZE[size], design: true, shell: true, read: true, reduced: true, coarse: size === "phone", onRoute: homeRow(body, status), patch }) : await openPage(browser, W, "/flows/market/", { size, over, hold: own, fail, patch });
  Object.assign(v, { r, over, gate: own, size });
  try { for (const step of job.steps) await step(v.page, t, v); } catch (e) { bad.push("THREW " + String(e.message).split("\n")[0]); }
  if (v.errors.length) bad.push("PAGE ERROR " + v.errors[0]);
  await v.context.close();
  return bad;
}

const PLANTED = [
  ["a chip one character late", READ, "const f = r.facts[id], text = item.text.slice(a, b);", "const f = r.facts[id], text = item.text.slice(a + 1, b);", { r: R.sector }, [column], /every figure in it is a chip/],
  ["a chip that lights its neighbour", READ, "g.getAttribute(\"data-f\").split(\" \").includes(now.id)", "!g.getAttribute(\"data-f\").split(\" \").includes(now.id)", { r: R.sector }, [column], /lights its own mark/],
  ["a caption that never changes", READ, "name.textContent = id ? yardstick(r, id, W || name.clientWidth || 280) : ART.said(pic.rest);", "name.textContent = ART.said(pic.rest);", { r: R.sector }, [column], /caption names/],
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
  ["figures too thin to hit", "/assets/css/flows-lux-read.css", "padding: 4px 5px; color", "padding: 0 5px; color", { r: R.sector }, [column], /a pointer can hit/],
  ["a short figure too narrow to hit", "/assets/css/flows-lux-read.css", "padding: 4px 5px; color", "padding: 4px; color", { r: THIN }, [column], /a pointer can hit/],
  ["a first tap that leaves", READ, "if (c.dataset.touch && held !== id) { e.preventDefault(); show(id); }", "void held;", { r: R.sector, size: "phone" }, [touched], /first tap lights/],
  ["a sheet left over the view it opened", READ, "if (page) page.close();\n", "", { r: R.sector, size: "phone" }, [touched], /out of the way/],
  ["an empty pane after a failed read", READ, "if (!got) host.remove();", "", { r: R.sector, fail: /^reading/ }, [gone], /the page to itself/],
  ["a sentence read as markup", READ, "h(\"p\", { class: \"mr-t\" }, whole(r.thesis.text)), h(\"ol\"", "Object.assign(document.createElement(\"p\"), { className: \"mr-t\", innerHTML: r.thesis.text }), h(\"ol\"", { r: HOSTILE }, [hostile], /never markup|PAGE ERROR|THREW/i],
  ["a reading asked for every five minutes", READ, "AGAIN = 600000", "AGAIN = 240000", { r: R.sector }, [again], /none within ten minutes/],
  ["a picture as a stop on the way", READ, "tabindex: \"-1\", \"aria-hidden\": \"true\"", "tabindex: \"0\"", { r: R.sector }, [tabbed], /no picture stops it/],
  ["a pane that drops the focus when it changes its form", READ, "if (own && was !== place)", "if (false)", { r: R.sector }, [turned], /keeps the focus it held/],
  ["a pane that takes the focus at every size", READ, "if (own && was !== place)", "if (was !== place)", { r: R.sector }, [turned], /no focus it did not hold/],
  ["a pane that grows when the reading lands", "/assets/css/flows-lux-market.css", "clamp(300px, 23.4vw, 460px)", "auto", { r: R.sector, hold: () => gate(/^reading/) }, [arrived], /nothing moves/],
];

try {
  const paths = new Set(Object.values(R).flatMap((r) => lines(r).flatMap((x) => x.chips.map((c) => placeOf(c[0], r)))));
  if (!ONLY) {
    const own = await pageHtml("/flows/market/"), off = await pageHtml("/flows/market/", { FLOWS_MARKET_READ: "off" }), front = await pageHtml("/flows/"), bare = await pageHtml("/flows/", { FLOWS_MARKET_READ: "off" });
    for (const p of paths) { const u = new URL(p, "https://bench.test"), view = /view=(\w+)/.exec(u.hash); assert.ok((await pageHtml(u.pathname)).length > 1000 && (!view || own.includes('data-panel="' + view[1] + '"')), "a chip's address is a page the site serves: " + p); checks++; }
    assert.ok(own.includes('id="mkRead"') && own.split('data-defer="market-read"').length === 3 && front.split('data-defer="market-read"').length === 3, "the switch puts the pane on Market and the group on both"); checks++;
    assert.ok(!off.includes("mkRead") && !off.includes("market-read") && !bare.includes("market-read"), "and with it off neither page knows the reading"); checks++;
  }
  for (const job of STEPS) {
    if (ONLY && !ONLY.test(job.id)) continue;
    const at = Date.now(), bad = await run(job);
    console.log(`${bad.length ? "FAIL" : "ok"} ${job.id} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
    if (ONLY) bad.forEach((x) => console.log("  " + x));
    else assert.deepEqual(bad, [], job.id);
  }
  let caught = 0;
  for (const [name, file, from, to, o, steps, want] of PLANTED) {
    if (ONLY && !ONLY.test("planted " + name)) continue;
    const bad = await run({ o, steps }, { [file]: [[from, to]] });
    if (ONLY) console.log((bad.some((x) => want.test(x)) ? "caught " : "MISSED ") + name + "\n  " + bad.join("\n  "));
    else assert.ok(bad.some((x) => want.test(x)), "PLANTED WRONG BUILD NOT CAUGHT: " + name + " \u2014 " + JSON.stringify(bad));
    caught++;
  }
  console.log(`flows-market-read-render: ${checks} checks, ${caught} planted wrong builds caught.`);
} finally { await browser.close(); }
