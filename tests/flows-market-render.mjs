import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { build, openPage, SECTORS, gate, turns, portrait, parted, places, shifts, cutRings } from "./lib/bench-world.mjs";
import { luxRead, readWith, luxFaults, settled } from "./lib/lux-audit.mjs";
import { audit, focusAudit } from "./lib/design2-audit.mjs";

const ONLY = process.env.MK_ONLY ? new RegExp(process.env.MK_ONLY) : null, MINUS = "\u2212", VIEWS = ["floor", "tide", "sectors", "volatility", "flow"];
const MOVED = { session: "tide", context: "tide", indices: "sectors", voldesk: "volatility", network: "flow", prints: "flow", extremes: "flow" };
const W = build({ seed: 3 }), T = W.truth, names = [...T.name.values()], alerts = W.body.flowalerts.rows, END = (list) => list[list.length - 1], sum = (list) => list.reduce((a, b) => a + b, 0);
const CROWDED = { universe: { ...W.body.universe, sec: W.body.universe.sec.map(() => 0) } };
const NICE = { "Consumer Cyclical": "Cyclicals", "Consumer Defensive": "Defensives", "Communication Services": "Communications", "Financial Services": "Financials", "Basic Materials": "Materials", "Real Estate": "Real estate", Healthcare: "Health care" }, nice = (s) => NICE[s] || s;
const amount = (text) => { const m = /([+\u2212]?)\$?([\d.,]+)([KMB]?)/.exec(String(text).trim()); return m ? (m[1] === MINUS ? -1 : 1) * Number(m[2].replace(/,/g, "")) * ({ K: 1e3, M: 1e6, B: 1e9 }[m[3]] || 1) : null; };
const close = (text, v) => { const m = /([+\u2212]?)\$?([\d,]+)(?:\.(\d+))?([KMB]?)/.exec(String(text).trim()); if (!m) return false; const unit = { K: 1e3, M: 1e6, B: 1e9 }[m[4]] || 1, got = (m[1] === MINUS ? -1 : 1) * Number(m[2].replace(/,/g, "") + "." + (m[3] || "0")) * unit; return Math.abs(got - v) <= 0.5001 * unit / 10 ** (m[3] || "").length; };
const trt = (iso) => { const d = new Date(Date.parse(iso) + 3 * 36e5); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
const nth = (n) => n + (Math.floor(n / 10) % 10 === 1 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"), words = (s) => s.split(/\s+/).filter(Boolean).length;
const FORBIDDEN = /\b(?:will|should|shall|expect|likely|forecast|predict|target|tape|unusual|conviction)\b|vendor|undefined|NaN|\bnull\b/i;

const browser = await launch();
let checks = 0;
const ready = (page, key) => page.waitForFunction((k) => { const p = document.getElementById("mkP-" + k); return p && !p.hidden && [...p.querySelectorAll(".mk-pane")].every((n) => getComputedStyle(n).display === "none" || !n.dataset.state) && [...document.querySelectorAll("#mkHero .lx-st-v")].every((n) => n.textContent); }, key, { timeout: 45000 });
const walk = async (page, key) => { await page.locator("#mkTabs [aria-selected=true]").focus(); for (let i = 0; i < 5 && await page.locator("#mkT-" + key).getAttribute("aria-selected") !== "true"; i++) await page.keyboard.press("ArrowRight"); await ready(page, key); };
const files = async (page) => page.asked.map((p) => (/flows-(?:market|net|lux-net)[a-z-]*\.js/.exec(p) || [""])[0]).filter(Boolean);
const tableOf = (page, host) => page.evaluate((id) => [...document.querySelectorAll("#" + id + " .lx-tb .lx-tr")].map((tr) => ({ name: (tr.querySelector(".lx-tk") || { textContent: "" }).textContent, href: (tr.querySelector("a.lx-go") || {}).href || null, cells: Object.fromEntries([...tr.querySelectorAll(".lx-tc")].map((c) => [c.dataset.k, c.innerText.replace(/\s+/g, " ").trim()])), tones: Object.fromEntries([...tr.querySelectorAll(".lx-tc")].map((c) => [c.dataset.k, c.dataset.tone || null])) })), host);
const titleOf = (page, id) => page.locator("#mk" + id + "T").textContent();

const sentences = async (page, t) => {
  const g = await page.evaluate(() => [...document.querySelectorAll(".mk-panel:not([hidden]) .mk-pane")].filter((n) => getComputedStyle(n).display !== "none").map((n) => n.querySelector(".ui-mod-t").textContent));
  t(g.length > 0 && g.every((x) => words(x) <= 14 && !FORBIDDEN.test(x)), "every pane says its answer in the house's words", g);
};

async function frame(page, t, v) {
  const g = await page.evaluate(() => ({ h1: [...document.querySelectorAll("h1")].map((n) => n.textContent), tabs: [...document.querySelectorAll("#mkTabs [role=tab]")].map((n) => [n.textContent, n.getAttribute("aria-selected"), n.getAttribute("aria-controls")]), sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth, meta: document.getElementById("mkMeta").textContent }));
  t(g.h1.join() === "Market" && g.tabs.map((x) => x[0]).join() === "Floor,Tide,Sectors,Volatility,Flow" && g.tabs.filter((x) => x[1] === "true").length === 1, "one heading, five views, one of them selected", g.tabs);
  t(g.sw <= g.iw && (v.size === "phone" || g.sh <= g.ih + 1), "the page keeps to one screen on a desk and never moves sideways", [g.sh, g.ih, g.sw]);
  t(g.meta === "Tue, Dec 8 so far \u00b7 " + names.length + " names", "the head names the running session", g.meta);
}

async function read(page, t) {
  const g = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#mkHero .lx-st")].map((n) => [n.dataset.k, { v: n.querySelector(".lx-st-v").textContent, tone: n.querySelector(".lx-st-v").dataset.tone || null, l: n.querySelector(".lx-st-l").textContent, r: n.querySelector(".lx-st-r").textContent, say: n.getAttribute("aria-label"), drawn: Boolean(n.querySelector(".lx-st-i svg, .lx-st-i canvas")), href: n.getAttribute("href") }])));
  const net = END(T.tide.net), below = T.days.filter((d) => d[3] < net).length, bull = names.filter((q) => q.tilt > 0).length;
  t(Object.keys(g).join() === "tide,cap,breadth,pcr,SPY,QQQ,IWM,iv" && Object.values(g).every((c) => c.drawn && c.say && !FORBIDDEN.test(c.say)), "eight readings, each with its picture and its name", Object.entries(g).filter(([, c]) => !c.drawn).map(([k]) => k));
  t(close(g.tide.v, net) && g.tide.tone === (net > 0 ? "up" : "down") && g.tide.l === nth(Math.max(1, Math.min(99, Math.round(100 * below / 252)))) + " percentile", "the tide is the session's last reading, placed in its year", g.tide);
  t(g.breadth.v === Math.round(100 * bull / names.length) + "%" && g.breadth.l.startsWith(bull + " bought"), "breadth is the share of names bought", g.breadth);
  for (const k of ["SPY", "QQQ", "IWM"]) { const q = T.live.get(k); t(close(g[k].v, q.net) && g[k].l === q.px.toFixed(2) && g[k].href === "/flows/ticker/?t=" + k, "a fund's cell is its own options' net premium and its own price", [k, g[k], q.net]); }
}

const healed = (page) => page.waitForFunction(() => document.querySelectorAll("#mkHero .lx-st-i svg").length >= 6 && !document.querySelector("#mk .mk-again"), null, { timeout: 15000 }).then(() => page.waitForTimeout(400), () => null);
const drawnFloor = (page) => page.evaluate(() => { const cv = document.querySelector("#mkFloor canvas"); if (!cv || !cv.width || getComputedStyle(cv).visibility === "hidden") return 0; const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 30) n++; return n / (cv.width * cv.height); });

async function floor(page, t, v) {
  t(await drawnFloor(page) > 0.05, "the floor is drawn", await drawnFloor(page));
  const rows = await tableOf(page, "mkFloorB"), live = W.live.funds.rows, own = rows.filter((r) => live[r.name] && live[r.name].cp !== undefined);
  t(rows.length >= (v.size === "phone" ? 8 : 10) && rows.every((r, i) => !i || amount(rows[i - 1].cells.pr) >= amount(r.cells.pr) * 0.994), "the classes run from the largest premium", rows.slice(0, 5).map((r) => [r.name, r.cells.pr]));
  t(own.length > 2 && own.every((r) => close(r.cells.pr, live[r.name].cp + live[r.name].pp)), "a fund's class is the session's own premium", own.map((r) => [r.name, r.cells.pr]));
  t(rows.filter((r) => /\d+%$/.test(r.cells.br || "")).length > 3 && Math.abs(sum(rows.map((r) => Number((/^(\d+)%$/.exec(r.cells.br) || [0, 0])[1]))) - 100) <= 8, "the shares are shares of one whole", rows.map((r) => r.cells.br));
}

async function flagged(page, t) {
  const pick = page.locator("#mkFloorS .ui-seg button", { hasText: /^Flagged$/ });
  await pick.click();
  await page.waitForFunction(() => /flagged/.test(document.getElementById("mkFloorT").textContent), null, { timeout: 8000 }).catch(() => null);
  const rows = await tableOf(page, "mkFloorB"), of = (test) => sum(alerts.filter(test).map((a) => a.prem)), at = (n) => rows.find((r) => r.name === n), sector = (s) => of((a) => T.name.has(a.t) && T.name.get(a.t).sector === s), total = of(() => true);
  t(close((/of (\$\S+)/.exec(await titleOf(page, "Floor")) || [])[1] || "", total), "the title says how much was flagged in all", await titleOf(page, "Floor"));
  t(at("SPY") && close(at("SPY").cells.pr, of((a) => a.t === "SPY")) && at("SPX") && close(at("SPX").cells.pr, of((a) => a.t === "SPXW" || a.t === "SPX")), "a flagged class adds its own windows, and a weekly root counts under its parent", [at("SPY") && at("SPY").cells.pr, at("SPX") && at("SPX").cells.pr]);
  t(SECTORS.every((s) => { const r = at(nice(s)); return !r || close(r.cells.pr, sector(s)); }) && SECTORS.filter((s) => at(nice(s))).length >= 5, "a sector adds the windows of its names");
  t(/basis=flagged/.test(page.url()), "the choice of premium stands in the address", page.url());
  const lead = rows.findIndex((r) => SECTORS.some((s) => nice(s) === r.name)), kids = [];
  for (let j = lead + 1; j < rows.length && T.name.has(rows[j].name); j++) kids.push(rows[j]);
  t(page.viewportSize().width < 1280 || (kids.length > 1 && kids.every((r, i) => nice(T.name.get(r.name).sector) === rows[lead].name && close(r.cells.pr, of((a) => a.t === r.name)) && (!i || amount(kids[i - 1].cells.pr) >= amount(r.cells.pr) * 0.994))), "with room to spare the largest sector opens on its largest names", [rows[lead] && rows[lead].name, kids.map((r) => [r.name, r.cells.pr])]);
}

async function opened(page, t) {
  const row = page.locator("#mkFloorB .lx-tb .lx-tr").filter({ has: page.locator(".lx-tk", { hasText: /^Technology$/ }) }).first(), before = (await tableOf(page, "mkFloorB")).length;
  await row.locator(".lx-go").click();
  const rows = await tableOf(page, "mkFloorB"), i = rows.findIndex((r) => r.name === "Technology"), kids = [];
  for (let j = i + 1; j < rows.length && T.name.has(rows[j].name); j++) kids.push(rows[j]);
  t(kids.length > 0 && kids.every((r) => T.name.get(r.name).sector === "Technology" && r.href.endsWith("/flows/ticker/?t=" + r.name)), "a press on a class shows its names, each a way to its page", [before, rows.length, kids.map((r) => r.name)]);
  t(/Technology/.test(await page.locator("#mkFloor .mk-read").innerText()), "the chosen class is read in the title's place");
  await row.locator(".lx-go").click();
  t((await tableOf(page, "mkFloorB")).every((r) => !T.name.has(r.name)), "a second press folds them away");
}

async function measured(page, t) {
  await page.locator("#mkFloorS .ui-seg button", { hasText: /^Net lean$/ }).click();
  t(/lean/.test(await titleOf(page, "Floor")), "the title answers the measure that was chosen", await titleOf(page, "Floor"));
  await page.locator("#mkFloorS .ui-seg button", { hasText: /^Volume$/ }).click();
  t(/contracts/.test(await titleOf(page, "Floor")) && await drawnFloor(page) > 0.05, "and the floor follows it");
}

async function tide(page, t, v) {
  const net = END(T.tide.net), title = await titleOf(page, "Tide"), tags = await page.evaluate(() => [...document.querySelectorAll("#mkTide .lx-tag")].map((n) => [n.previousElementSibling.textContent, n.textContent]));
  t(close((/is (\S+) so far/.exec(title) || [])[1] || "", net), "the title is the session's tide so far", title);
  const by = Object.fromEntries(tags);
  t(close(by.Calls || "", END(T.tide.call)) && close(by.Puts || "", END(T.tide.put)) && close(by.Net || "", net), "the lines end at calls, puts and their difference", tags);
  const end = await page.evaluate(() => { const own = document.querySelector("#mkTide .mk-plot svg"), y = (k) => { const n = [...own.querySelectorAll(".lx-tx-2")].find((x) => x.textContent === k); return Number(n.nextElementSibling.getAttribute("y")); }; return { c: y("Calls"), p: y("Puts"), w: own.viewBox.baseVal.width, right: Math.max(...[...own.querySelectorAll(".lx-tag")].map((x) => x.getBBox().x + x.getBBox().width)), bars: document.querySelectorAll("#mkTide .mk-year svg path").length }; });
  t((END(T.tide.call) > END(T.tide.put)) === (end.c < end.p), "the larger leg stands higher", end);
  t(end.right <= end.w - 6 && end.bars > 6, "the labels keep clear of the pane's edge and the year stands under the session", end);
  if (v.size === "phone") return;
  await page.locator("#mkTide .mk-plot").focus();
  await page.keyboard.press("ArrowLeft");
  const last = (await page.locator("#mkTide .mk-read").innerText()).replace(/\s+/g, " "), n = T.tide.t.length - 1;
  t(last.includes(trt(T.tide.t[n])) && close((/net\s*(\S+)/.exec(last) || [])[1] || "", net), "the arrow keys read the last minute first", last);
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
  const then = (await page.locator("#mkTide .mk-read").innerText()).replace(/\s+/g, " ");
  t(then.includes(trt(T.tide.t[n - 5])) && close((/calls\s*(\S+?M?)(?:puts|\s|$)/.exec(then) || [])[1] || "", T.tide.call[n - 5]) && close((/puts\s*(\S+)/.exec(then) || [])[1] || "", T.tide.put[n - 5]), "a step back is one stored reading", then);
  await page.keyboard.press("Escape");
  t(await page.locator("#mkTide .mk-read").count() === 0, "Escape gives the title back");
}

async function held(page, t) {
  await page.locator("#mkTide .mk-plot").focus();
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  const seen = () => page.evaluate(() => [[...document.querySelectorAll("#mkTide .mk-plot .mk-xh")].filter((g) => g.style.display !== "none").length, (document.querySelector("#mkTide .mk-read") || {}).textContent || ""]);
  const was = await seen();
  await page.evaluate(() => { const h = document.querySelector("#mkTide .mk-plot"); h.querySelector("svg").dataset.old = "1"; const box = [h.clientWidth - 3, h.clientHeight - 3]; h.style.flex = "none"; h.style.width = box[0] + "px"; h.style.height = box[1] + "px"; });
  await page.waitForFunction(() => !document.querySelector("#mkTide .mk-plot svg[data-old]"), null, { timeout: 8000 }).catch(() => null);
  const now = await seen();
  t(was[0] === 1 && Boolean(was[1]) && now[0] === 1 && now[1] === was[1], "a redraw keeps the crosshair and its words", [was, now]);
  const read = () => page.evaluate(() => (document.querySelector("#mkTide .mk-read") || {}).textContent || "");
  const narrow = async (w) => {
    await page.evaluate((w) => { const h = document.querySelector("#mkTide .mk-year"); h.querySelector("svg").dataset.old = "1"; const tall = h.clientHeight; h.style.flex = "none"; h.style.height = tall + "px"; h.style.width = w + "px"; }, w);
    await page.waitForFunction(() => !document.querySelector("#mkTide .mk-year svg[data-old]"), null, { timeout: 8000 }).catch(() => null);
  };
  await narrow(430);
  await page.locator("#mkTide .mk-year").focus();
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  const day = await read(), shown = await page.locator("#mkTide .mk-year svg").getAttribute("aria-label");
  await narrow(424);
  const after = await read();
  t(Boolean(day) && after === day, "a redraw keeps the crosshair on its day when the window shifts", [day, after, shown]);
  await page.evaluate(() => { const h = document.querySelector("#mkTide .mk-year"); h.style.flex = h.style.width = h.style.height = ""; });
}

async function books(page, t) {
  const rows = await tableOf(page, "mkBooksB"), zero = END(W.live.breadth.dte.zero.net);
  t(rows[0].name === "Whole market" && close(rows[0].cells.net, END(T.tide.net)) && close((rows.find((r) => r.name === "0DTE") || { cells: {} }).cells.net || "", zero), "each book ends at its own tide", rows.map((r) => [r.name, r.cells.net]));
  await page.locator("#mkBooksB .lx-tb .lx-tr").filter({ has: page.locator(".lx-tk", { hasText: /^0DTE$/ }) }).locator(".lx-go").click();
  t(close((/is (\S+)\.$/.exec(await titleOf(page, "Tide")) || [])[1] || "", zero), "a press on a book draws that book", await titleOf(page, "Tide"));
  await page.locator("#mkTide .mk-back").click();
  t(/so far/.test(await titleOf(page, "Tide")), "and one press returns to the whole market");
  const own = await tableOf(page, "mkBreadthB"), g = own[0], s = names.filter((q) => nice(q.sector) === g.cells.t);
  t(own.length >= 8 && Number(g.cells.b) === s.filter((q) => q.tilt > 0).length && Number(g.cells.o) === s.filter((q) => q.tilt < 0).length, "a sector's breadth counts its names", g);
}

async function sectors(page, t, v) {
  const rows = await tableOf(page, "mkSectorsB"), own = SECTORS.map((s) => [nice(s), END(W.live.breadth.sectors.rows[s].net)]).sort((a, b) => b[1] - a[1]), grid = rows.filter((r) => own.some((o) => o[0] === r.name));
  t(grid.map((r) => r.name).join() === own.map((o) => o[0]).join() && grid.every((r, i) => close(r.cells.net, own[i][1])), "sectors run from the most bought to the most sold, each at its own net", grid.map((r) => [r.name, r.cells.net]));
  const title = await titleOf(page, "Sectors");
  t(title.includes(own[0][0]) && title.includes(own[own.length - 1][0]) || /^Every sector/.test(title), "the title names both ends", title);
  const pick = own[3][0];
  await page.locator("#mkSectorsB .mk-sec-t .lx-tb .lx-tr").filter({ has: page.locator(".lx-tk", { hasText: new RegExp("^" + pick + "$") }) }).locator(".lx-go").click();
  const head = await page.evaluate(() => [document.querySelector(".mk-sec-h h3").textContent, document.querySelector(".mk-sec-h b").textContent, [...document.querySelectorAll(".mk-sec-n .lx-tk")].map((n) => n.textContent)]);
  t(nice(head[0]) === pick && close(head[1], own[3][1]) && head[2].length > 0 && head[2].every((x) => nice(T.name.get(x).sector) === pick), "a press on a sector lists its own names beside the lines", head);
  if (v.size === "phone") return;
  await page.locator("#mkSectorsS button", { hasText: "For their size" }).click();
  const next = (await tableOf(page, "mkSectorsB")).filter((r) => own.some((o) => o[0] === r.name)).map((r) => Number((/([+\u2212]?[\d.]+)%/.exec(r.cells.sv) || [0, "NaN"])[1].replace(MINUS, "-")));
  t(next.every((x, i) => !i || !Number.isFinite(x) || next[i - 1] >= x - 0.051), "for their size ranks by the share of the sector's own premium", next);
}

async function counted(page, t, v) {
  await page.locator("#mkSectorsB .mk-sec-t .lx-tb .lx-tr").filter({ has: page.locator(".lx-tk", { hasText: /^Technology$/ }) }).locator(".lx-go").click();
  await page.waitForTimeout(300);
  const read = () => page.evaluate(() => { const host = document.querySelector(".mk-sec-n"), more = host.querySelector(".mk-more"); return { names: host.querySelectorAll(".lx-tb .lx-tk").length, more: more && !more.hidden ? Number((/^\+(\d+) /.exec(more.textContent) || [0, "NaN"])[1]) : 0 }; });
  const first = await read();
  t(first.names > 0 && first.more > 0, "a long sector names the rest of its names", first);
  await page.locator(".mk-sec-n .mk-more")[v.size === "phone" ? "tap" : "click"]();
  await page.waitForTimeout(400);
  if (v.size === "phone") {
    const now = await read();
    t(now.names === first.names + first.more && !now.more, "the foot counts names, not the heading between them", [first, now]);
    return;
  }
  const whole = await page.evaluate(() => { const d = document.querySelector("dialog.lx-sheet[open]"); return { names: d.querySelectorAll(".lx-tb .lx-tk").length, said: d.querySelector(".lx-sheet-h .lx-meta").textContent }; });
  t(whole.names === first.names + first.more, "the foot counts names, not the heading between them", [first, whole]);
  t(whole.said === whole.names + " rows", "the sheet says how many names it lists", whole);
}

async function volatility(page, t) {
  const cheap = names.filter((q) => q.iv30 < q.rv20).length, dear = names.filter((q) => q.iv30 > q.rv20).length, title = await titleOf(page, "Vol");
  t(new RegExp("\\b" + Math.max(cheap, dear) + " of " + names.length + "\\b").test(title), "the title counts the names on the larger side", [title, cheap, dear]);
  const big = names.filter((q) => q.mcap >= 5e10).sort((a, b) => b.iv30 / b.rv20 - a.iv30 / a.rv20), rows = await tableOf(page, "mkDearB");
  t(rows.length > 3 && rows.slice(0, 4).every((r, i) => r.name === big[i].t && r.cells.iv === Math.round(big[i].iv30 * 100) + "%"), "the dearest name leads the list", rows.slice(0, 4).map((r) => r.name));
  await page.locator("#mkDearS button", { hasText: "Cheap" }).click();
  t((await tableOf(page, "mkDearB"))[0].name === big[big.length - 1].t && /cheapest/.test(await titleOf(page, "Dear")), "the other side is one press away");
  const term = await tableOf(page, "mkTermB");
  t(term.map((r) => r.name).join() === "SPY,QQQ,IWM,DIA" && term[0].cells.iv === "13.5%", "the index curves carry their live 30-day level", term.map((r) => [r.name, r.cells.iv]));
}

async function scattered(page, t) {
  await page.locator("#mkVol .mk-plot").focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  const seen = () => page.evaluate(() => [[...document.querySelectorAll("#mkVol .mk-plot .mk-xh")].filter((g) => g.style.display !== "none").length, (document.querySelector("#mkVol .mk-read") || {}).textContent || ""]);
  const was = await seen();
  await page.evaluate(() => { const h = document.querySelector("#mkVol .mk-plot"); h.querySelector("svg").dataset.old = "1"; const tall = h.clientHeight; h.style.flex = "none"; h.style.height = tall + "px"; h.style.width = (h.clientWidth - 5) + "px"; });
  await page.waitForFunction(() => !document.querySelector("#mkVol .mk-plot svg[data-old]"), null, { timeout: 8000 }).catch(() => null);
  const now = await seen();
  t(was[0] === 1 && Boolean(was[1]) && now[0] === 1 && now[1] === was[1], "a redraw keeps the name being read and its ring", [was, now]);
  await page.evaluate(() => { const h = document.querySelector("#mkVol .mk-plot"); h.style.flex = ""; h.style.height = ""; h.style.width = ""; });
  await page.keyboard.press("Escape");
}

async function flow(page, t) {
  const by = new Map();
  for (const a of alerts) { const k = a.t === "SPXW" ? "SPX" : a.t; by.set(k, (by.get(k) || 0) + a.prem); }
  const lead = [...by].sort((a, b) => b[1] - a[1]), big = await tableOf(page, "mkBigB"), win = await tableOf(page, "mkWinB");
  t(big.slice(0, 5).every((r, i) => r.name === lead[i][0] && close(r.cells.pr, lead[i][1])), "the largest names add every flagged window of theirs", big.slice(0, 3).map((r) => [r.name, r.cells.pr]));
  t(win.slice(0, 5).every((r, i) => close(r.cells.pr, alerts[i].prem) && r.cells.at === trt(alerts[i].spanStart)), "the largest windows carry their premium and their minute", win.slice(0, 3).map((r) => r.cells));
  const zs = [...T.live].filter(([k]) => T.name.has(k)).map(([k, q]) => [k, q.chg / (q.iv30p / Math.sqrt(252))]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])), days = await tableOf(page, "mkDaysB");
  t(T.name.has(days[0].name) && Math.abs(Number(days[0].cells.zx.replace("\u00d7", "")) - Math.abs(zs[0][1])) < 0.051, "moves run by the size of the implied day", [days[0], zs[0]]);
  t(await page.locator("#mkNet .nb-tag").count() >= 8 && (await page.locator("#mkNet canvas").count()) > 0, "the network names its nodes");
}

async function regrown(page, t) {
  const read = () => page.evaluate(() => [...document.querySelectorAll("#mkWinB .lx-tb .lx-tr")].map((tr) => ({ id: tr.querySelector(".lx-go").getAttribute("aria-label").split(",")[0], pr: tr.querySelector('[data-k="pr"]').textContent, gone: tr.hasAttribute("data-gone") })));
  await page.clock.runFor(4000);
  const box = await page.locator("#mkWinB .lx-tb .lx-tr").nth(1).boundingBox();
  await page.mouse.move(box.x + 30, box.y + box.height / 2, { steps: 4 });
  await page.clock.runFor(300);
  const was = await read(), kept = alerts.slice(), j = was.length - 2, prem = alerts[2].prem + 1;
  alerts[j] = { ...alerts[j], prem, askPrem: Math.round(prem * 0.6), bidPrem: Math.round(prem * 0.2) };
  alerts.sort((a, b) => b.prem - a.prem);
  await page.clock.runFor(61000);
  await page.waitForTimeout(800);
  await page.clock.runFor(1000);
  const now = await read();
  alerts.splice(0, alerts.length, ...kept);
  t(j > 2 && new Set(now.map((x) => x.id)).size === now.length, "every flagged window is listed once after the feed updates", now.map((x) => x.id));
  t(now.every((x) => !x.gone), "and none is struck through for changing places", now.filter((x) => x.gone));
  t(now.map((x) => x.id).join() === was.map((x) => x.id).join() && close(now[j].pr, prem), "the rows being read keep their places and show the new figure", [j, now[j], prem]);
}

async function capped(page, t) {
  const seen = () => page.evaluate(() => ["mkBigB", "mkWinB", "mkDaysB", "mkOiB"].map((id) => { const host = document.getElementById(id), more = host.querySelector(".mk-more"); return { id, rows: host.querySelectorAll(".lx-tb .lx-tr").length, more: more && !more.hidden ? more.textContent : "" }; }));
  const first = await seen(), left = (x) => Number((/^\+(\d+) /.exec(x.more) || [0, 0])[1]);
  t(first.every((x) => x.rows > 0 && x.rows <= 6) && first.filter((x) => left(x) > 0).length >= 3, "a phone shows the first six of each list and names the rest", first);
  for (const x of first) if (x.more) await page.locator("#" + x.id + " .mk-more").tap();
  await page.waitForTimeout(120);
  const after = await seen();
  t(after.every((x, i) => x.rows === first[i].rows + left(first[i]) && !x.more), "a tap on the rest shows every row", after);
}

async function based(page, t) {
  const seen = await page.evaluate(() => [...document.querySelectorAll("#mkFloorS .ui-seg button")].map((n) => { const b = n.getBoundingClientRect(); return [n.textContent, Math.round(b.width), Math.round(b.height), b.left >= 0 && b.right <= innerWidth]; })), was = await titleOf(page, "Floor");
  t(seen.map((x) => x[0]).join() === "Flagged,Session,Premium,Volume,Net lean" && seen.every((x) => x[1] >= 44 && x[2] >= 43 && x[3]), "on a phone both of the Floor's switches stand in sight, a thumb wide", seen);
  await page.locator("#mkFloorS .ui-seg button", { hasText: /^Flagged$/ }).tap();
  await page.waitForTimeout(400);
  const now = await titleOf(page, "Floor");
  t(/flagged/.test(now) && now !== was, "one tap turns the Floor to the flagged windows", now);
}

async function backed(page, t) {
  await page.locator("#mkBooksB .lx-tb .lx-tr").filter({ has: page.locator(".lx-tk", { hasText: /^0DTE$/ }) }).locator(".lx-go").click();
  await page.evaluate(() => { document.querySelector("#mkTide .ui-mod-h").style.maxWidth = "250px"; dispatchEvent(new Event("resize")); });
  await page.waitForTimeout(500);
  const g = await page.evaluate(() => { const n = document.querySelector("#mkTide .lx-meta"), way = n.querySelector(".mk-back"); return [n.scrollWidth > n.clientWidth, getComputedStyle(way).visibility]; });
  t(g[0] && g[1] === "visible", "a note that holds the way back stays in sight however narrow its pane", g);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
async function shares(page, t) {
  const rows = await tableOf(page, "mkFundsB"), by = W.body.regime.fundFlows.byEtf, day = (d) => MONTHS[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8));
  t(rows.map((r) => r.name).join() === "SPY,QQQ,IWM" && rows.every((r) => close(r.cells.u, by[r.name].changeUsd) && (!r.cells.c || close(r.cells.c, by[r.name].cum20Usd)) && close(r.cells.net, T.live.get(r.name).net)), "what was created in each fund stands beside its own options' premium", rows.map((r) => r.cells));
  t(rows.every((r) => r.cells.t.endsWith(day(by[r.name].date))), "each fund carries the day its shares were counted", rows.map((r) => r.cells.t));
  t(rows.every((r) => !r.tones.u && !r.tones.c) && await titleOf(page, "Funds") === "$6.02B of SPY was redeemed, $3.43B of IWM created.", "created is not a direction, so it takes no colour, and the title says the largest two", await titleOf(page, "Funds"));
}

async function scale(page, t) {
  const g = await page.evaluate(() => { const n = document.getElementById("mkCorr"), svg = n.querySelector(".mk-corr svg"), ends = [...svg.querySelectorAll("text")].map((x) => x.getBBox()); return { seen: n.getClientRects().length > 0, v: [...svg.querySelectorAll(".lx-tx-1")].map((x) => x.textContent), say: svg.getAttribute("aria-label"), l: Math.min(...ends.map((b) => b.x)), r: Math.max(...ends.map((b) => b.x + b.width)), w: svg.viewBox.baseVal.width, tags: [...svg.querySelectorAll("text")].filter((x) => x.childElementCount).map((x) => x.getBBox()).sort((a, b) => a.x - b.x).map((b) => [b.x, b.x + b.width]) }; }), title = await titleOf(page, "Corr");
  t(g.seen && g.v.join() === "0.25,0.39,0.51" && /Nasdaq-100/.test(title), "correlation is one scale at every size, implied against realised, and names its index", [g.v, title]);
  t(g.l >= -0.5 && g.r <= g.w + 0.5 && g.tags.every((b, i) => !i || b[0] >= g.tags[i - 1][1] - 0.5), "its labels stand inside the pane and clear of each other", [g.l, g.r, g.w, g.tags]);
}

const laws = async (page, t) => {
  await settled(page, { tries: 8, gap: 250 });
  const seen = await page.evaluate(luxRead, readWith()), base = await page.evaluate(audit), focus = await page.evaluate(focusAudit, 14), bad = luxFaults(seen, base).concat(focus.bad.map((x) => "NO FOCUS RING: " + x));
  t(bad.length === 0, "the design's rules hold", bad.slice(0, 4));
  const cut = await cutRings(page, "#mk");
  t(cut.length === 0, "a focus ring is drawn whole inside its pane", cut.slice(0, 4));
};

async function moved(page, t) {
  for (const [from, to] of Object.entries(MOVED)) {
    await page.evaluate((x) => { location.hash = "#view=" + x; }, from);
    await page.waitForFunction((x) => document.getElementById("mkT-" + x).getAttribute("aria-selected") === "true", to, { timeout: 3000 }).catch(() => null);
    t(await page.locator("#mkT-" + to).getAttribute("aria-selected") === "true", "an old address opens the view that took its place", from);
    await page.evaluate(() => { location.hash = "#view=floor"; });
  }
}

async function outward(page, t) {
  const went = page.waitForRequest((r) => new URL(r.url()).pathname === "/flows/field/", { timeout: 6000 }).then(() => true, () => false);
  await page.evaluate(() => { location.hash = "#view=relations"; });
  t(await went, "the address that showed how names relate opens the Field");
}

async function sparing(page, t) {
  const first = await files(page);
  t(first.includes("flows-market-floor.js") && !first.some((f) => /-(?:tide|sectors|vol|flow)\.js|-net\.js/.test(f)), "a view's own code is read when the view is asked for", first);
  await walk(page, "volatility");
  t((await files(page)).includes("flows-market-vol.js"), "and is read then", await files(page));
}

async function walked(page, t) {
  await page.locator("#mkT-floor").focus();
  await page.keyboard.press("ArrowRight");
  t(await page.evaluate(() => document.activeElement.id) === "mkT-tide" && /view=tide/.test(page.url()), "the arrow keys walk the views and the address follows", page.url());
  await page.keyboard.press("End");
  t(await page.evaluate(() => document.activeElement.id) === "mkT-flow", "End reaches the last");
}

const FAILS = { on: true };
const quiet = (state, sentence, retry) => async (page, t) => {
  await page.waitForFunction((x) => document.getElementById("mkFloorT").textContent === x, sentence, { timeout: 15000 }).catch(() => null);
  const g = await page.evaluate(() => ({ title: document.getElementById("mkFloorT").textContent, state: document.getElementById("mkFloor").dataset.state, cells: [...document.querySelectorAll("#mkHero .lx-st")].map((n) => [n.querySelector(".lx-st-v").textContent, n.querySelector(".lx-st-l").textContent, "rest" in n.querySelector(".lx-st-i").dataset]), again: [...document.querySelectorAll(".mk-again")].filter((n) => n.getClientRects().length).length, rows: document.querySelectorAll("#mkFloorB .lx-tb .lx-tr").length }));
  t(g.title === sentence && g.state === state && g.rows === 0, "a pane with nothing to draw says why in its title", g);
  t(g.cells.length === 8 && g.cells.every((c) => c[2] && !/\d/.test(c[0])) && g.cells.filter((c) => c[1]).length <= 1, "the strip rests, and says its reason once", g.cells);
  t(g.again === (retry ? 1 : 0), "one way to ask again, and only after a failure", g.again);
};
const askedAgain = async (page, t) => {
  FAILS.on = false;
  await page.locator("#mkFloor .mk-again").click();
  await ready(page, "floor").catch(() => null);
  await healed(page);
  FAILS.on = true;
  const lit = await drawnFloor(page), scales = await page.locator("#mkHero .lx-st-i svg").count();
  t(lit > 0.05 && scales >= 6, "asking once heals the whole page", [lit, scales]);
};
const arrived = async (page, t, v) => {
  await page.waitForFunction(() => document.querySelectorAll("#mkHero .lx-st").length === 8 && window.FlowsUI && window.FlowsUI.marketModel, null, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  const ids = ["mkHero", "mkStage", "mkFloor", "mkFloorB"], was = await places(page, ids);
  v.gate.go();
  await ready(page, "floor");
  await page.waitForTimeout(500);
  const now = await places(page, ids), moved = (await shifts(page)).filter((q) => q[0] >= 0.0005);
  t(JSON.stringify(now) === JSON.stringify(was), "the page keeps its places when the figures arrive", [was, now]);
  t(moved.length === 0, "nothing shifts on the way", moved);
};
const FIRST = new Map(), either = (id, back) => async (page, t, v) => {
  const order = await v.gate.release(page);
  await ready(page, id);
  await page.waitForTimeout(1200);
  const now = await portrait(page, "#mk");
  t(order.length >= 6 && now.marks.length > 6, "the page asked for its reads and drew", [order, now.marks.length]);
  if (!back) { FIRST.set(id, now); return; }
  const gap = parted(FIRST.get(id), now);
  t(gap === null, "the view ends the same whichever read lands last", gap);
};
const inTurn = (id, back) => ({ id: "order-" + id + (back ? "-back" : ""), hash: "#view=" + id, view: id, o: () => ({ size: "wide", hold: turns(back), wait: false }), steps: [either(id, back)] });
const each = (size, keys = VIEWS) => async (page, t, v) => { for (const key of keys) { if (key !== "floor") await walk(page, key); await frame(page, t, v); await sentences(page, t); await laws(page, t); } };
const roomy = async (page, t) => {
  const seen = await page.evaluate(() => {
    const bench = window.FlowsUI.floor.bench, T = [1, 0.4, 0.05, 0.002], out = [];
    const world = (tops) => { const groups = [["stocks", 7], ["index", 6], ["other", 5], ["etf", 11]].map(([id, n], r) => ({ id, tiles: Array.from({ length: n }, (_, i) => ({ id: id + i, group: id, label: id + i, basis: "session", vals: { premium: 1e9 * tops[r] * (1 - i / (2 * n)) }, share: 0.1 })) })); return { groups, tiles: groups.flatMap((g) => g.tiles), total: 1e9 }; };
    for (const [w, h] of [[640, 320], [700, 600], [825, 840], [1032, 1060], [1032, 1200], [1700, 1200]]) for (const a of T) for (const b of T) for (const c of T) for (const d of T) {
      if (Math.max(a, b, c, d) < 1) continue;
      const g = bench(world([a, b, c, d]), null, "premium", w, h, "linear");
      if (g.kind !== "bench") { out.push({ w, h, flat: true }); continue; }
      out.push({ w, h, tops: [a, b, c, d].join(), part: Math.max(...g.tiles.map((x) => x.by - x.py)) / h, into: Math.max(...g.z.slice(1).map((z, i) => g.cam(0, 0, g.line[i]).y + 18 - Math.min(...g.tiles.filter((x) => x.z === z).map((x) => x.py)))) });
    }
    const drawn = out.filter((x) => !x.flat), low = drawn.reduce((m, x) => (x.part < m.part ? x : m)), over = drawn.reduce((m, x) => (x.into > m.into ? x : m));
    return { drawn: drawn.length, flat: [...new Set(out.filter((x) => x.flat).map((x) => x.w + "x" + x.h))], low, over };
  });
  t(seen.drawn > 700 && seen.low.part > 0.09, "a row that hardly traded takes no height from the others", seen);
  t(seen.over.into < 1, "no block of the Floor stands in the headings of the row behind it", seen.over);
};
const refitted = async (page, t) => {
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.waitForTimeout(400);
  const seen = [];
  for (const i of [1, 0, 1]) {
    await page.locator("#mkSectorsS button").nth(i).click();
    await page.waitForTimeout(120);
    seen.push(await page.evaluate(() => { const e = document.getElementById("mkSectorsM"), cut = e.scrollWidth > e.clientWidth + 1; return { room: document.getElementById("mkSectorsT").textContent.length < 30, whole: !cut && e.style.visibility !== "hidden", away: e.style.visibility === "hidden" && Boolean(e.title) }; }));
  }
  t(seen.every((x) => (x.room ? x.whole : x.whole || x.away)) && seen.some((x) => !x.room), "a note is fitted again when the sentence beside it changes", seen);
};
const STEPS = [
  { id: "desk", o: {}, steps: [each("desk")] },
  { id: "wide", o: { size: "wide" }, steps: [each("wide")] },
  { id: "tablet", o: { size: "tablet" }, steps: [each("tablet")] },
  { id: "phone", o: { size: "phone" }, steps: [each("phone")] },
  { id: "floor", o: {}, steps: [read, floor, measured, async (page) => { await page.locator("#mkFloorS .ui-seg button", { hasText: /^Premium$/ }).click(); }, flagged, opened] },
  { id: "tide", hash: "#view=tide", view: "tide", o: {}, steps: [tide, held, books, shares, backed] },
  { id: "sectors", hash: "#view=sectors", view: "sectors", o: {}, steps: [sectors] },
  ...["desk", "phone"].map((size) => ({ id: "counted-" + size, hash: "#view=sectors", view: "sectors", o: { size, over: CROWDED }, steps: [counted] })),
  { id: "roomy", o: { size: "wide" }, steps: [roomy] },
  { id: "refitted", hash: "#view=sectors", view: "sectors", o: { size: "tablet" }, steps: [refitted] },
  { id: "volatility", hash: "#view=volatility", view: "volatility", o: {}, steps: [volatility, scattered, scale] },
  ...["wide", "phone"].map((size) => ({ id: "scale-" + size, hash: "#view=volatility", view: "volatility", o: { size }, steps: [scale] })),
  { id: "flow", hash: "#view=flow", view: "flow", o: {}, steps: [flow] },
  { id: "regrown", hash: "#view=flow", view: "flow", o: {}, steps: [regrown] },
  { id: "phone-floor", o: { size: "phone" }, steps: [read, floor, based] },
  { id: "phone-tide", hash: "#view=tide", view: "tide", o: { size: "phone" }, steps: [tide, shares] },
  { id: "phone-flow", hash: "#view=flow", view: "flow", o: { size: "phone" }, steps: [capped] },
  { id: "addresses", o: {}, steps: [sparing, moved, walked, outward] },
  { id: "arrival", o: () => ({ hold: gate(/./), wait: false }), steps: [arrived] },
  { id: "arrival-phone", o: () => ({ size: "phone", hold: gate(/./), wait: false }), steps: [arrived] },
  ...[false, true].flatMap((back) => VIEWS.map((id) => inTurn(id, back))),
  { id: "loading", o: { hold: /./, wait: false }, steps: [quiet("wait", "Trading floor", false)] },
  { id: "pending", o: { over: Object.fromEntries(["market", "pulse", "regime", "universe", "tide-daily", "flowalerts", "voldesk", "lk:market", "lk:breadth", "lk:vol", "lk:strips", "lk:strips:series", "lk:funds"].map((k) => [k, null])), wait: false }, steps: [quiet("quiet", "No class has a figure yet.", false)] },
  { id: "failed", o: { fail: { test: () => FAILS.on }, wait: false }, steps: [quiet("quiet", "The flagged windows could not be read.", true), askedAgain] },
];

async function run(job, patch) {
  const { wait, ...o } = (typeof job.o === "function" ? job.o() : job.o) || {}, v = await openPage(browser, W, "/flows/market/" + (job.hash || ""), { ...o, patch }), bad = [];
  v.gate = o.hold;
  v.size = o.size || "desk";
  const t = (ok, why, got) => { checks++; if (!ok && !bad.some((x) => x.startsWith(why))) bad.push(why + (got === undefined ? "" : ": " + JSON.stringify(got).slice(0, 320))); };
  try { if (wait !== false) await ready(v.page, job.view || "floor"); for (const step of job.steps) await step(v.page, t, v); } catch (e) { bad.push("THREW " + String(e.message).split("\n")[0]); }
  if (v.errors.length) bad.push("PAGE ERROR " + v.errors[0]);
  await v.done();
  return bad;
}

const A = "/assets/js/flows-market", PLANTED = [
  ["a redraw that drops the crosshair", A + ".js", "if (j < 0) clear(); else showAt(j);", "", "#view=tide", "tide", [held], /keeps the crosshair/],
  ["a redraw that keeps the place, not the day", A + ".js", [["host.mkKey = o.keys[i];", "host.mkKey = i;"], ["const j = o.keys.indexOf(had); if (j < 0) clear(); else showAt(j);", "showAt(Math.min(had, o.xs.length - 1));"]], null, "#view=tide", "tide", [held], /on its day/],
  ["a floor that is never attached", A + "-floor.js", "    body.append(plot, side);\n", "", "", "floor", [floor], /the floor is drawn/],
  ["flagged and session premium the same", A + "-floor.js", "model3 = make(S.basis);", 'model3 = make("session");', "", "floor", [flagged], /how much was flagged/],
  ["a class that keeps its names to itself", A + "-floor.js", "S.sel = S.sel === r.id ? null : r.id; S.chose = true; refresh(); return true; },\n      peek", "S.chose = true; refresh(); return true; },\n      peek", "", "floor", [flagged, opened], /shows its names/],
  ["a flagged floor that leaves its room empty", A + "-floor.js", "(seats = seatsOf()) - list.length", "0", "", "floor", [flagged], /opens on its largest names/],
  ["IWM's cell read from QQQ", A + "-model.js", "const f = fund(D, T);", 'const f = fund(D, T === "IWM" ? "QQQ" : T);', "", "floor", [read], /its own options/],
  ["calls and puts under each other's name", A + "-tide.js", '[{ y: e.c, k: "Calls", v: end.c }, { y: e.p, k: "Puts", v: end.p }', '[{ y: e.p, k: "Calls", v: end.c }, { y: e.c, k: "Puts", v: end.p }', "#view=tide", "tide", [tide], /larger leg stands higher/],
  ["a crosshair three readings late", A + "-tide.js", "const q = pts[i], w = P[i]", "const q = pts[Math.max(0, i - 3)], w = P[i]", "#view=tide", "tide", [tide], /arrow keys read/],
  ["a figure against the pane's edge", A + "-tide.js", "const wide = W >= 560, gut = wide ? 117 : 92, x1 = W - gut, foot = 22", "const wide = W >= 560, gut = wide ? 74 : 60, x1 = W - gut, foot = 22", "#view=tide", "tide", [tide], /clear of the pane's edge/],
  ["the dearest list upside down", A + "-vol.js", "(side ? a.ratio - b.ratio : b.ratio - a.ratio)", "(side ? b.ratio - a.ratio : a.ratio - b.ratio)", "#view=volatility", "volatility", [volatility], /dearest name leads/],
  ["a redraw that drops the name being read", A + "-vol.js", "if (host.mkHeld) show(pos.has(host.mkHeld) ? pos.get(host.mkHeld).r : null);", "", "#view=volatility", "volatility", [scattered], /keeps the name being read/],
  ["windows without their minute", A + "-flow.js", "(r.at ? F.time(r.at, false) : null)", "(r.at ? F.time(Date.parse(r.at) + 36e5, false) : null)", "#view=flow", "flow", [flow], /premium and their minute/],
  ["a window known by its place in the list", A + "-flow.js", 'k: id([r.t, r.oc || [r.cp, r.k, r.exp].join("/"), r.spanStart || r.rule || ""].join("|")),', 'k: r.oc + "|" + r.spanStart + "|" + A.rows.indexOf(r),', "#view=flow", "flow", [regrown], /listed once/],
  ["a report counted without the live session", A + "-vol.js", "if (night || day !== aged) {", "if (night) {", "#view=volatility", "volatility", [either("volatility", true)], /whichever read lands last/, () => ({ size: "wide", hold: turns(true), wait: false })],
  ["a focus ring cut at the foot of a list", "/assets/css/flows-lux-market.css", ".mk-more:focus-visible { outline-offset: -2px; }", ".mk-more:focus-visible { outline-offset: 2px; }", "#view=flow", "flow", [laws], /ring is drawn whole/],
  ["a quiet row that flattens the whole Floor", A + "-floor.js", "- HEAD + LOOSE) / high", "- HEAD) / high", "", "floor", [roomy], /takes no height/, { size: "wide" }],
  ["blocks as tall as they like", A + "-floor.js", "(foot - cam(0, 0, line[i]).y - HEAD + LOOSE) / high", "1", "", "floor", [roomy], /in the headings/, { size: "wide" }],
  ["a bench with no room for its blocks", A + "-floor.js", "if (tall * at < LOW) return flat();", "", "", "floor", [roomy], /takes no height/, { size: "wide" }],
  ["a note that keeps the fit of the last sentence", A + ".js", 'fit(el); fit($("mk" + id + "M")); },', "fit(el); },", "#view=sectors", "sectors", [refitted], /fitted again/, { size: "tablet" }],
  ["a note hidden with the way back it holds", A + ".js", "cut && !(way && way.offsetWidth)", "cut", "#view=tide", "tide", [backed], /holds the way back/],
  ["a switch the phone cannot see", "/assets/css/flows-lux-market.css", "  #mkFloorS > .ui-seg { flex: 2 1 0; }", "  #mkFloorS > .ui-seg:first-child { display: none; }", "", "floor", [based], /both of the Floor's switches/, { size: "phone" }],
  ["a month's shares under the day's heading", A + "-tide.js", "F.money(r.usd, true), { k: \"u\"", "F.money(r.sum, true), { k: \"u\"", "#view=tide", "tide", [shares], /beside its own options/],
  ["correlation labels over each other", A + "-vol.js", "      tags.forEach((t, i) => { t.at = Math.max(t.at, i ? tags[i - 1].at + tags[i - 1].w + gap : x0); });\n      for (let i = tags.length - 1, lim = x1; i >= 0; i--) { tags[i].at = Math.max(x0, Math.min(tags[i].at, lim - tags[i].w)); lim = tags[i].at - gap; }", "", "#view=volatility", "volatility", [scale], /inside the pane/, { size: "wide" }],
  ["old addresses forgotten", A + ".js", "return MOVED.get(word) || word;", "return word;", "", "floor", [moved], /old address/],
  ["relations kept on a page that no longer draws them", A + ".js", 'if (word === "relations") {', 'if (word === "relation") {', "", "floor", [outward], /opens the Field/],
  ["a failure with no way back", A + ".js", "      head.append(again);\n", "", "", "floor", [quiet("quiet", "The flagged windows could not be read.", true)], /one way to ask again/, { fail: /./, wait: false }],
  ["a way back that asks for the floor's feeds alone", A + ".js", "return Promise.all([...lost.filter((k) => NIGHT[k]).map((k) => need(k, true)), air.length ? live(air) : null]);", "void air; return Promise.all(lost.filter((k) => k === \"alerts\" || k === \"universe\").map((k) => need(k, true)));", "", "floor", [quiet("quiet", "The flagged windows could not be read.", true), askedAgain], /heals the whole page/, { fail: { test: () => FAILS.on }, wait: false }],
  ["a pane that never leaves its rest", A + "-floor.js", "      kit.back(body);\n", "", "", "floor", [floor], /the floor is drawn/, { wait: false, settle: 6000 }],
  ["a phone list that draws every row at once", A + ".js", "{ cap: PHONE.matches && !own.all ? o.few : null, all: own.every }", "{ cap: null, all: own.every }", "#view=flow", "flow", [capped], /names the rest/, { size: "phone" }],
  ["a tap on the rest that keeps the cap", A + ".js", "if (PHONE.matches) { own.all = true; fill(); return; }", "if (PHONE.matches) { fill(); return; }", "#view=flow", "flow", [capped], /shows every row/, { size: "phone" }],
  ["a foot that counts the heading between the names", A + ".js", "const rest = named(own.rows) - named(t.painted);", "const rest = own.rows.length - shown;", "#view=sectors", "sectors", [counted], /counts names, not the heading/, { size: "phone", over: CROWDED }],
  ["a sheet that counts the heading as a row", A + ".js", 'named(own.rows) + " rows"', 'own.rows.length + " rows"', "#view=sectors", "sectors", [counted], /says how many names/, { over: CROWDED }],
];

try {
  for (const job of STEPS) {
    if (ONLY && !ONLY.test(job.id)) continue;
    const at = Date.now(), bad = await run(job);
    console.log(`${bad.length ? "FAIL" : "ok"} ${job.id} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
    if (ONLY) bad.forEach((x) => console.log("  " + x));
    else assert.deepEqual(bad, [], job.id);
  }
  let caught = 0;
  for (const [name, file, from, to, hash, view, steps, want, o] of PLANTED) {
    if (ONLY && !ONLY.test("planted " + name)) continue;
    const { settle, ...rest } = (typeof o === "function" ? o() : o) || {}, own = settle ? [async (page) => page.waitForTimeout(settle), ...steps] : steps, bad = await run({ hash, view, steps: own, o: rest }, { [file]: Array.isArray(from) ? from : [[from, to]] });
    if (ONLY) console.log((bad.some((x) => want.test(x)) ? "caught " : "MISSED ") + name + "\n  " + bad.join("\n  "));
    else assert.ok(bad.some((x) => want.test(x)), "PLANTED WRONG BUILD NOT CAUGHT: " + name + " \u2014 " + JSON.stringify(bad));
    caught++;
  }
  console.log(`flows-market-render: ${checks} checks, ${caught} planted wrong builds caught.`);
} finally { await browser.close(); }
