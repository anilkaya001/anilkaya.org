import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launch } from "./lib/browser.mjs";
import { FRI, MON, drawn, luxHomeWorld, openLuxHome } from "./lib/lux-home-world.mjs";
import { luxFaults, luxRead, readWith, settled } from "./lib/lux-audit.mjs";
import { audit, focusAudit } from "./lib/design2-audit.mjs";

const PARTS = [["sheets", "brief"], ["figures", "linked", "states", "fit"], ["planted"]], PART = /^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || "");
if (PART && (Number(PART[2]) !== PARTS.length || !PARTS[Number(PART[1]) - 1])) throw new Error(`this suite runs in ${PARTS.length} parts: --part=1/${PARTS.length} to ${PARTS.length}/${PARTS.length}`);
assert.deepStrictEqual([...readFileSync(new URL(import.meta.url), "utf8").matchAll(/\bif \(on\("(\w+)"\)\)/g)].map((m) => m[1]).sort(), PARTS.flat().sort(), "every block of this suite belongs to one of its parts");
const ONLY = process.env.HOME_ONLY ? new RegExp(process.env.HOME_ONLY) : null, spent = { name: null, at: 0 };
const lap = (name) => { if (spent.name) console.log("  " + spent.name + ", " + ((Date.now() - spent.at) / 1000).toFixed(1) + " s"); spent.name = name; spent.at = Date.now(); };
const on = (name) => { const mine = (!PART || PARTS[Number(PART[1]) - 1].includes(name)) && (!ONLY || ONLY.test(name)); if (mine) lap(name); return mine; };
const PAINT = "/assets/js/flows-lux-home.js", PAGE = "/assets/js/flows-overview.js", SHEET = "/assets/css/flows-lux-home.css", B = '.flows-body[data-lux="1"]';
let checks = 0;
const eq = (a, b, m) => { checks++; assert.deepStrictEqual(a, b, m); };
const ok = (c, m) => { checks++; assert.ok(c, m); };
const known = (v) => typeof v === "number" && Number.isFinite(v);
const WORLD = luxHomeWorld({ off: ["SPY1"] });
const DESK = { viewport: { width: 1672, height: 941 } };

function wanted({ night, live }) {
  const strips = live.strips, field = (t, k) => { const r = strips.rows[t], i = strips.fields.indexOf(k); return r && known(r[i]) ? r[i] : null; };
  const side = (key) => { const p = night["board?side=" + key]; return p.rows.slice().sort((a, b) => a.r - b.r).map((r) => { const on2 = Boolean(strips.rows[r.t]); return { t: r.t, live: on2, px: field(r.t, "px") ?? r.px, chg: field(r.t, "chg") ?? r.chg, net: field(r.t, "net") ?? r.netPrem, s: r.s, rank: known(field(r.t, "ivRank")) ? field(r.t, "ivRank") / 100 : r.ivr }; }); };
  const groups = night.focus.groups, group = (id) => groups.find((g) => g.id === id).tickers, lead = [...new Set([...group("mag7"), ...group("ndx10")])];
  const track = night.scoretrack, points = track.names.filter((n) => n.d1 && known(n.last) && known(n.d1.v)).map((n) => ({ t: n.t, was: n.last - n.d1.v, now: n.last, flip: n.d1.cross === "flipped" }));
  const last = (a) => a.filter(known).pop() ?? null, tide = live.market.tide, led = night["tide-daily"], iN = led.cols.indexOf("net"), nets = led.days.map((r) => r[iN]).filter(known), now = last(tide.net);
  const now0 = track.sessions.length - 1, scored = track.names.filter((n) => known(n.last) && n.lastAt === now0), ev = night.events, inside = night["board?side=watch"].rows.slice().sort((a, b) => a.r - b.r).map((r) => ({ t: r.t, s: r.s, word: "inside" })), held = new Set(inside.map((r) => r.t));
  const priced = new Map(), cal = ev.earningsCalendar;
  for (const [day, part] of [[ev.sessionDate, cal.tonight], ...cal.sessions.flatMap((s) => [[s.date, s.premarket], [s.date, s.afterhours]])]) for (const r of (part && part.rows) || []) if (known(r.em) && r.em > 0) priced.set(r.t + "@" + (r.d || day), r.em);
  const reports = ev.rows.filter((r) => r.d >= MON).map((r) => ({ t: r.t, d: r.d, em: priced.get(r.t + "@" + r.d) ?? null, im: r.im, mv: ev.history[r.t] && known(ev.history[r.t].mv) ? ev.history[r.t].mv : null })), days = [...new Set(reports.map((r) => r.d))].sort();
  return {
    boards: { hmBull: side("long"), hmBear: side("short") }, cleared: { hmBull: night["board?side=long"].cleared ?? night["board?side=long"].rows.length, hmBear: night["board?side=short"].cleared ?? night["board?side=short"].rows.length },
    leaders: lead.map((t) => ({ t, px: field(t, "px"), chg: field(t, "chg"), net: field(t, "net"), iv: field(t, "iv30"), rank: known(field(t, "ivRank")) ? field(t, "ivRank") / 100 : null })),
    metals: groups.filter((g) => g.kind === "metal").map((g) => ({ label: g.label, t: g.lead, px: field(g.lead, "px"), chg: field(g.lead, "chg") })),
    funds: ["SPY", "QQQ", "IWM"].map((t) => ({ t, px: field(t, "px"), chg: field(t, "chg") })), strip: night["macro?part=strip"].strip,
    sectors: Object.entries(live.breadth.sectors.rows).map(([name, r]) => ({ name, etf: r.etf, v: r.status === "ok" ? last(r.net) : null, run: r.net.filter(known), day: (live.market.sectors.rows.find((q) => q.etf === r.etf) || { chg: null }).chg })).sort((a, b) => (b.v ?? -Infinity) - (a.v ?? -Infinity)),
    ratios: night["sector-premium"].sectors.map((r) => ({ etf: r.etf, v: r.leanRatio })), vol: live.vol.index, points, flips: points.filter((p) => p.flip).sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was)), crossings: track.change.crossings,
    reports: days.flatMap((d) => { const of = reports.filter((r) => r.d === d); return of.filter((r) => r.em !== null).sort((a, b) => b.em - a.em).concat(of.filter((r) => r.em === null)); }), scores: scored.map((n) => n.last), near: inside.concat(scored.filter((n) => !held.has(n.t)).sort((a, b) => Math.abs(a.last) - Math.abs(b.last)).map((n) => ({ t: n.t, s: n.last, word: "just past" }))),
    tide: { now, call: last(tide.ncp), put: last(tide.npp), below: nets.filter((v) => v < now).length / nets.length, prev: nets[nets.length - 1], share: led.follow.sameSign.share, index: led.index.symbol, zero: last(live.breadth.dte.zero.net), cap: live.breadth.cap.value },
  };
}

const judge = (page, want) => page.evaluate((w) => {
  const bad = [], t = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); }, F = FlowsUI.F, $ = (id) => document.getElementById(id), num = (v) => typeof v === "number" && Number.isFinite(v);
  const usd = F.unit.of("moneyCompact", { dp: "short", signed: true }), DASH = "\u2014", said = (v, f) => (num(v) ? f(v) : DASH), pct = (v) => F.pct(v, 2, true);
  const table = (id) => [...document.querySelectorAll(`#${id}B .lx-tb .lx-tr`)].map((r) => ({ go: r.querySelector("a").getAttribute("href"), cells: Object.fromEntries([...r.querySelectorAll(".lx-tc")].map((c) => [c.dataset.k, { text: (c.querySelector(".lx-tk") || c).textContent, tone: c.dataset.tone || null, old: c.hasAttribute("data-old") }])) }));
  const tone = (v) => (!num(v) || v === 0 ? null : v > 0 ? "up" : "down");
  for (const id of ["hmBull", "hmBear"]) {
    const rows = table(id), list = w.boards[id];
    t(rows.length > 5, id + " shows its rows");
    rows.forEach((r, i) => {
      const q = list[i], c = r.cells;
      t(c.t.text === q.t && c.i.text === String(i + 1) && r.go.includes("?t=" + q.t + "&"), `${id} row ${i + 1} is ${c.t.text}, not ${q.t} by rank`);
      t(c.px.text === said(q.px, (v) => F.px(v)) && c.chg.text === said(q.chg, pct) && c.net.text === said(q.net, (v) => F.money(v, true)), `${q.t} on ${id} reads ${c.px.text} ${c.chg.text} ${c.net.text} where the ${q.live ? "live" : "board's"} row has ${q.px} ${q.chg} ${q.net}`);
      t(c.s.text === FlowsUI.fmtSigned(q.s) && c.s.tone === tone(q.s), `${q.t} scores ${c.s.text}, not ${q.s}`);
      t([c.px, c.chg, c.net].every((x) => x.old === !q.live), `${q.t} on ${id} ${q.live ? "is live and drawn as Friday's" : "is Friday's and drawn as live"}`);
      t(q.live ? c.chg.tone === tone(q.chg) : true, `${q.t} moved ${q.chg} and is toned ${c.chg.tone}`);
    });
    const m = $(id + "M");
    t([...m.querySelectorAll(".hx-w > *")].map((e) => e.textContent).reverse().join() === w.cleared[id] + " names,Fri" && m.getAttribute("aria-label").endsWith(", " + w.cleared[id] + " names, Fri"), `${id}'s heading says ${m.getAttribute("aria-label")}`);
  }
  table("hmLeaders").forEach((r, i) => { const q = w.leaders[i], c = r.cells; t(c.t.text === q.t && c.px.text === said(q.px, (v) => F.px(v)) && c.chg.text === said(q.chg, pct) && c.net.text === said(q.net, (v) => F.money(v, true)) && c.iv.text === said(q.iv, (v) => F.pct(v, 1)), `leader ${i + 1} reads ${c.t.text} ${c.px.text} ${c.chg.text} ${c.net.text} ${c.iv.text} for ${JSON.stringify(q)}`); });
  document.querySelectorAll("#hmMetalsB .hx-mt").forEach((a, i) => { const q = w.metals[i]; t(a.dataset.t === q.t && a.querySelector("b").textContent === q.label && a.querySelector(".hx-mt-v").textContent === said(q.px, (v) => F.px(v)) && a.querySelector(".hx-mt-c").textContent === said(q.chg, pct), `${q.label} reads ${a.textContent}`); });
  t(document.querySelectorAll("#hmMetalsB .hx-mt").length === w.metals.length, "three metals");

  const strip = new Map([...document.querySelectorAll("#hmStrip .hx-m")].map((a) => [a.dataset.k, { v: a.querySelector(".hx-m-v").textContent, c: a.querySelector(".hx-m-c").textContent, tone: a.querySelector(".hx-m-c").dataset.tone || null }]));
  for (const q of w.funds) t(strip.get(q.t) && strip.get(q.t).v === F.px(q.px) && strip.get(q.t).c === said(q.chg, pct), `${q.t} in the strip reads ${JSON.stringify(strip.get(q.t))}`);
  for (const q of w.strip) if (strip.has(q.k)) {
    const s = strip.get(q.k), v = q.k === "10Y" ? q.v.toFixed(2) + "%" : q.k === "2s10s" ? (q.v < 0 ? "\u2212" : "+") + Math.abs(Math.round(q.v)) + " bp" : null, plain = Number(s.v.replace(/[,%]/g, ""));
    t(v ? s.v === v : Math.abs(plain - q.v) <= (Math.abs(q.v) >= 1000 ? 0.5 : q.k === "NG" ? 0.0005 : /USD$/.test(q.k) ? 0.00005 : 0.005) + 1e-9, `${q.k} in the strip reads ${s.v} for ${q.v}`);
    if (!v) t(s.c === pct(q.chg) && s.tone === tone(q.chg), `${q.k} in the strip moved ${s.c} for ${q.chg}`);
    if (q.k === "10Y") t(s.c.startsWith((q.v < q.was ? "\u2212" : "+") + Math.abs(Math.round((q.v - q.was) * 100)) + " bp") && s.tone === null, `the ten-year's month reads ${s.c}`);
  }

  const bars = [...document.querySelectorAll("#hmLeanB svg > g")].map((g) => ({ name: g.querySelector("title").textContent, run: [...g.querySelector("path").getAttribute("d").matchAll(/L[\d.-]+ ([\d.-]+)/g)].map((m) => Number(m[1])).slice(0, -1), text: [...g.querySelectorAll("text:not([data-fund])")].map((x) => x.textContent), fund: (g.querySelector("[data-fund]") || g.querySelector("title")).textContent })), base = Number(/M\d+ ([\d.]+)H/.exec(document.querySelector("#hmLeanB svg > .lx-rule-l").getAttribute("d"))[1]);
  t(bars.length === w.sectors.length && bars.every((b, i) => b.name.startsWith(w.sectors[i].name + " (" + w.sectors[i].etf + "): " + usd(w.sectors[i].v))), "sectors run from the most bought to the most sold, each with its own dollars: " + bars.map((b) => b.name).join("; "));
  const per = Math.max(...bars.flatMap((b) => b.run.map((y) => Math.abs(base - y)))) / Math.max(...w.sectors.flatMap((r) => r.run.map(Math.abs)));
  t(bars.every((b, i) => b.run.length === w.sectors[i].run.length && b.run.every((y, j) => Math.abs((base - y) - w.sectors[i].run[j] * per) <= 1.2)), "a sector's session is not its dollars, read by read, on one scale from the waterline");
  t(bars.every((b, i) => [1, 2].some((dp) => b.fund === said(w.sectors[i].day, (v) => (Math.abs(v) < 0.5 * 10 ** -(dp + 2) ? "flat" : F.pct(v, dp, true))))), "a sector's fund moved otherwise: " + bars.map((b) => b.fund).join(" "));
  t(bars.every((b, i) => Math.abs(Number(b.text[1].replace("\u2212", "-").replace("+", "")) - w.sectors[i].v / 1e6) <= 0.51), "a sector's figure is not its millions");

  const spy = w.vol.SPY, vh = document.querySelector("#hmVolB .hx-vol-h").textContent;
  t(vh.startsWith(F.pct(spy.v30, 1)) && vh.includes("RV " + F.pct(spy.rv, 1)), `volatility reads ${vh} for ${spy.v30} and ${spy.rv}`);
  const scr = document.querySelector("#hmVolB .hx-vol-p").hxScrub, days = [1, 5, 7, 14, 30, 60, 90, 180, 365], vols = ["SPY", "QQQ", "IWM"].filter((k) => w.vol[k] && w.vol[k].status === "ok");
  t(scr.n === days.length && days.every((d, i) => { const q = scr.at(i), text = q.nodes.map((n) => n.textContent); return text[0] === (d === 365 ? "1y" : d + "d") && vols.every((k, j) => text[j + 1] === k + " " + F.pct(w.vol[k]["v" + d], 1)); }), "the curves read out other figures than the three funds' tenors");
  const all = vols.flatMap((k) => days.map((d) => w.vol[k]["v" + d])), hi = Math.max(...all), lo = Math.min(...all), dots = days.map((d, i) => scr.at(i).dots.map((q) => q.y)), top = Math.min(...dots.flat()), foot = Math.max(...dots.flat());
  t(days.every((d, i) => vols.every((k, j) => Math.abs(dots[i][j] - (top + (hi - w.vol[k]["v" + d]) / (hi - lo) * (foot - top))) < 0.6)), "a curve leaves its scale");

  const plot = document.querySelector("#hmChgB .hx-field"), W = plot.clientWidth, H = plot.clientHeight, lights = [...plot.querySelectorAll("svg > g")].filter((g) => g.querySelector("title")).map((g) => ({ said: g.querySelector("title").textContent, x: Number(g.querySelector("circle:last-of-type").getAttribute("cx")), y: Number(g.querySelector("circle:last-of-type").getAttribute("cy")) }));
  t(lights.length === w.flips.length && w.flips.every((p) => lights.some((l) => l.said === `${p.t} ${FlowsUI.fmtSigned(p.was)} to ${FlowsUI.fmtSigned(p.now)}` && Math.abs(l.x - (p.was + 100) / 200 * W) < 2.5 && Math.abs(l.y - (1 - (p.now + 100) / 200) * H) < 2.5)), "a name that changed side is not lit at its score before, across, and its score now, up: " + JSON.stringify(lights));
  t(plot.querySelectorAll(".hx-calm").length === 1 && plot.querySelector(".hx-calm").getAttribute("d").split("M").length - 1 === w.points.length - w.flips.length, "every other name is a quiet point");
  t($("hmChgM").getAttribute("aria-label").includes(", " + w.crossings.flipped + " names, Fri"), "What changed counts " + $("hmChgM").getAttribute("aria-label"));

  table("hmEvents").forEach((r, i) => { const q = w.reports[i], c = r.cells; t(c.t.text === q.t && c.v.text === (q.em !== null ? "\u00b1" + F.pct(q.em, 1) : q.mv !== null ? "past " + F.pct(q.mv, 1) : DASH) && c.v.old === (q.em === null) && (i && w.reports[i - 1].d === q.d ? c.d.text === "\u2060" : c.d.text === F.day(q.d)), `report ${i + 1} reads ${c.d.text} ${c.t.text} ${c.v.text} for ${q.d} ${q.t} ${q.em} ${q.mv}`); });
  const heaps = [...document.querySelectorAll("#hmWatchB .hx-near-p svg path")].filter((p) => p.getAttribute("stroke-opacity") === "0.72").map((p) => ({ n: p.getAttribute("d").split("M").length - 1, x: [...p.getAttribute("d").matchAll(/M([\d.]+) /g)].map((m) => Number(m[1])) })), half = document.querySelector("#hmWatchB .hx-near-p").clientWidth / 2;
  t(heaps.reduce((s, h) => s + h.n, 0) === w.scores.length, "the line of scores does not hold every score once");
  t(heaps.reduce((s, h) => s + h.x.filter((x) => x < half - 1).length, 0) === w.scores.filter((v) => v < 0).length, "a score stands on the wrong side of zero");
  document.querySelectorAll("#hmWatchB .hx-near-r").forEach((a, i) => { const q = w.near[i], got = [a.querySelector("b").textContent, a.querySelector("small").textContent, a.lastElementChild.textContent].join(" "); t(got === [q.t, q.word, FlowsUI.fmtSigned(q.s)].join(" "), `${got} stands where ${q.t} ${q.word} ${q.s} is next`); });
  t(document.querySelectorAll("#hmWatchB .hx-near-r").length > 1, "the nearest names stand under the line");

  const f = Object.fromEntries([...document.querySelectorAll("#hmTideF .lx-fact-k")].map((k) => [k.textContent, k.nextElementSibling.textContent])), T = w.tide, nth = (n) => n + { one: "st", two: "nd", few: "rd", other: "th" }[new Intl.PluralRules("en", { type: "ordinal" }).select(n)];
  t($("hmTideV").textContent === usd(T.now) && $("hmTideV").dataset.tone === tone(T.now), `the tide reads ${$("hmTideV").textContent} for ${T.now}`);
  t(f.Percentile === nth(Math.max(1, Math.round(100 * T.below))) && f.Fri === usd(T.prev) && f["0DTE"] === usd(T.zero) && f["Cap-weighted"] === F.pct(T.cap, 1, true) && f[T.index + " agrees"] === F.pct(T.share, 0), "the tide's facts read " + JSON.stringify(f) + " for " + JSON.stringify(T));
  const ends = [...document.querySelectorAll("#hmTide svg text")].map((x) => x.textContent);
  t(["net " + usd(T.now), "calls " + usd(T.call), "puts " + usd(T.put)].every((q) => ends.includes(q)), "the lines end at " + ends.join(", "));
  t($("fxTitle").textContent === "Today" && $("ccMetaDate").textContent === "Monday, Aug 24", "the page is dated " + $("ccMetaDate").textContent);
  return bad;
}, want);

const ranksOf = (w) => {
  const bad = [], F = FlowsUI.F, rows = (id, k) => [...document.querySelectorAll(`#${id}B .lx-tb .lx-tr`)].map((r) => [r.querySelector(".lx-tk").textContent, (r.querySelector(`[data-k="${k}"]`) || { textContent: null }).textContent]), said = (v) => (typeof v === "number" && Number.isFinite(v) ? F.pct(v, 0) : "\u2014");
  for (const [id, k, list] of [["hmBull", "iv", w.boards.hmBull], ["hmBear", "iv", w.boards.hmBear], ["hmLeaders", "ir", w.leaders]]) {
    const got = rows(id, k);
    if (got.length < 5) bad.push(id + " shows " + got.length + " rows");
    got.forEach(([t, text], i) => { if (t !== list[i].t || text !== said(list[i].rank)) bad.push(`${t} on ${id} ranks ${text}, not ${said(list[i].rank)}`); });
  }
  return bad;
};

const sheetOf = async (browser, [opener, id], size, patch = null) => {
  const w = await openLuxHome(browser, WORLD, { ...size, patch }), bad = [], { page } = w;
  await drawn(page).catch(() => null);
  await settled(page);
  const shot = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#hmStage > :is([data-page], .hm-ph)")].map((e, i) => { const b = e.getBoundingClientRect(); return [e.classList.contains("hm-ph") ? "held" : e.id, [i, ...[b.x, b.y, b.width, b.height].map(Math.round)]]; }))), at = await shot();
  await page.evaluate(([sel, mod]) => { window.__tile = document.getElementById(mod); const b = document.querySelector(sel); b.focus(); b.click(); }, [opener, id]);
  await page.waitForSelector("dialog[open]", { timeout: 5000 });
  await settled(page);
  const up = await shot(), inside = await page.evaluate(() => { const d = document.querySelector("dialog[open]"), b = d.getBoundingClientRect(); return { same: d.contains(window.__tile), focus: d.contains(document.activeElement), named: Boolean((document.getElementById(d.getAttribute("aria-labelledby")) || { textContent: "" }).textContent.trim()), fits: b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 }; });
  if (!inside.same) bad.push("the sheet holds a copy of the tile");
  if (!inside.focus) bad.push("the focus stays behind the sheet");
  if (!inside.named) bad.push("the sheet has no name");
  if (!inside.fits) bad.push("the sheet leaves the screen");
  if (!size.coarse && String(up.held) !== String(at[id])) bad.push(`the place of ${id} is ${up.held}, not ${at[id]}`);
  for (const k of Object.keys(at)) if (k !== id && String(up[k]) !== String(at[k])) bad.push(`${k} moves to ${up[k]} behind the sheet, from ${at[k]}`);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 5000 });
  await settled(page);
  const back = await shot();
  for (const k of new Set([...Object.keys(at), ...Object.keys(back)])) if (String(back[k]) !== String(at[k])) bad.push(`${k} is at ${back[k]} after the sheet, not ${at[k]}`);
  if (!await page.evaluate((sel) => document.activeElement === document.querySelector(sel), opener)) bad.push("the focus does not return to its button");
  bad.push(...w.errors);
  await w.context.close();
  return bad;
};

const browser = await launch();
try {
  const WANT = wanted(WORLD);
  if (on("figures")) {
    ok(WANT.boards.hmBull.some((r) => r.live) && WANT.boards.hmBull.some((r) => !r.live), "the world mixes names read live with names read on Friday");
    const near = WANT.reports.slice(0, 5);
    ok(near.some((r) => r.em !== null) && near.some((r) => r.em === null && r.mv !== null), "and reports with a price beside reports with only a past");
    const { page, context, errors } = await openLuxHome(browser, WORLD, DESK);
    await drawn(page);
    await settled(page);
    eq(await judge(page, WANT), [], "EVERY FIGURE ON HOME IS ITS PAYLOAD'S: boards, leaders, metals, the strip, sectors, volatility, what changed, reporting, nearly in and the tide, each live figure live and each older one grey");
    await page.click("#hmLeanS [role=tab]:nth-of-type(2)");
    await page.waitForTimeout(200);
    const ratio = await page.evaluate(() => [...document.querySelectorAll("#hmLeanB svg g title")].map((x) => x.textContent));
    const first = WANT.ratios.filter((r) => known(r.v)).sort((a, b) => b.v - a.v)[0];
    ok(ratio[0].includes("(" + first.etf + ")") && ratio[0].endsWith((first.v < 0 ? "\u2212" : "+") + (Math.abs(first.v) * 100).toFixed(1) + "%") && await page.evaluate(() => document.getElementById("hmLeanM").textContent.includes("Fri")), "the ratio is the nightly funds' own, dated Friday: " + ratio[0]);
    eq(errors, [], "no page error");
    await context.close();
    const big = await openLuxHome(browser, WORLD, { viewport: { width: 2560, height: 1440 } });
    await drawn(big.page);
    await settled(big.page);
    eq(await big.page.evaluate(ranksOf, WANT), [], "AN IV RANK IS READ WHERE ITS OWN ROW'S PRICE IS: live beside a live price, Friday's beside Friday's");
    eq(big.errors, [], "no page error at 2560");
    await big.context.close();
  }
  if (on("sheets")) {
    const { page, context, errors } = await openLuxHome(browser, WORLD, DESK);
    await drawn(page);
    await settled(page);
    await page.click("#hmChgT button");
    await page.waitForSelector("dialog[open] .hx-flips .lx-tr a", { timeout: 5000 });
    const flips = await page.evaluate(() => [...document.querySelectorAll("dialog[open] .hx-flips .lx-tb .lx-tr")].map((r) => ["t", "was", "s"].map((k) => { const c = r.querySelector(`[data-k="${k}"]`); return k === "t" ? c.querySelector(".lx-tk").textContent : c.textContent; }).join(" ")));
    const sign = (v) => (v < 0 ? "\u2212" + -v : v > 0 ? "+" + v : "0");
    eq(flips, WANT.flips.map((p) => `${p.t} ${sign(p.was)} ${sign(p.now)}`), "WHAT CHANGED OPENS ON EVERY NAME THAT CHANGED SIDE, from and to, the furthest first");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"));
    eq(await page.evaluate(() => [document.activeElement.closest("#hmChgT") !== null, document.querySelector("#hmChgB .hx-flips") === null]), [true, true], "Escape returns the picture to its tile and the focus to its title");
    await page.click("#hmLeadersT button");
    await page.waitForSelector("dialog[open] #hmLeadersB .lx-band", { timeout: 5000 });
    const lead = await page.evaluate(() => ({ bands: [...document.querySelectorAll("dialog[open] .lx-band b")].map((b) => b.textContent), names: [...document.querySelectorAll("dialog[open] #hmLeadersB .lx-tr .lx-tk")].map((b) => b.textContent) }));
    eq([lead.bands, lead.names], [["Mag 7", "NDX 10"], WANT.leaders.map((r) => r.t)], "the leaders' sheet holds both groups and each name once");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"));
    await page.focus("#hmTide");
    await page.keyboard.press("End");
    const read = await page.evaluate(() => ({ text: [...document.querySelectorAll("#hmHeroR > *")].map((e) => e.textContent), live: document.getElementById("hmHeroR").getAttribute("aria-live"), title: document.querySelector("#hmHeroT").getClientRects().length }));
    ok(/^\d\d:\d\d$/.test(read.text[0]) && read.text[1].startsWith("net ") && read.live === "polite" && read.title === 0, "the keyboard reads the tide out in the title's place " + JSON.stringify(read));
    await page.keyboard.press("Escape");
    eq(await page.evaluate(() => [document.getElementById("hmHeroR").textContent, document.querySelector("#hmHeroT").getClientRects().length > 0]), ["", true], "and Escape gives the title back");
    const spot = await page.evaluate(() => { const g = document.querySelector("#hmChgB svg > g circle:last-of-type").getBoundingClientRect(); return [g.left + g.width / 2, g.top + g.height / 2]; });
    await page.mouse.move(...spot);
    const lit = await page.evaluate(() => [...document.querySelectorAll("#hmChgR > *")].map((e) => e.textContent));
    ok(WANT.flips.some((p) => lit[0] === p.t && lit[1] === sign(p.was) && lit[2] === "to " + sign(p.now)), "pointing at a light names it, from and to: " + lit.join(" "));
    eq(errors, [], "no page error");
    await context.close();
    const OPENERS = [["#hmNewsT button", "hmNews"], ["#hmLeadersT button", "hmLeaders"], ["#hmChgT button", "hmChg"], ["#hmVerdict .hm-more", "hmVerdict"], ["#hmNet .lx-ib", "hmNet"]], HAND = { viewport: { width: 390, height: 844 }, coarse: true };
    for (const o of OPENERS) eq(await sheetOf(browser, o, DESK), [], `${o[1]}: THE SHEET HOLDS THE TILE ITSELF, KEEPS ITS PLACE, TAKES THE FOCUS AND GIVES BOTH BACK`);
    for (const o of [OPENERS[0], OPENERS[3]]) eq(await sheetOf(browser, o, HAND), [], `${o[1]}: and so on a phone`);
    for (const [title, edits, want] of [
      ["a sheet that forgets where it was opened", [["if (from && from.isConnected && from !== document.body) from.focus({ preventScroll: true });", ""]], /the focus does not return/],
      ["a tile that leaves no place", [["ph.style.gridArea = getComputedStyle(mod).gridArea;", ""]], /the place of hmLeaders/],
      ["a tile returned to the end of the page", [["ph.replaceWith(mod);", "ph.remove(); mod.parentNode && $(\"hmStage\").append(mod);"]], /after the sheet/],
    ]) {
      const bad = await sheetOf(browser, OPENERS[1], DESK, { [PAGE]: edits });
      ok(bad.some((q) => want.test(q)), `PLANTED WRONG BUILD FAILS: ${title} (${bad.slice(0, 2).join(" | ") || "nothing found"})`);
    }
  }
  const linkedOf = async (patch = null) => {
    const w = await openLuxHome(browser, WORLD, { ...DESK, patch }), { page } = w, bad = [];
    await drawn(page);
    await settled(page);
    const seen = () => page.evaluate(() => { const rows = [...document.querySelectorAll("#hmStage :is(.lx-tb .lx-tr, .hx-near-r, .hx-mt)")], name = (r) => (r.querySelector(".lx-tk") || r.querySelector("b")).textContent, lit = rows.filter((r) => r.hasAttribute("data-lit")); return { lit: lit.map((r) => r.dataset.t || name(r)), all: rows.map((r) => r.dataset.t || name(r)), ring: document.querySelectorAll("#hmChgB .hx-cross circle").length, read: [...document.querySelectorAll("#hmChgR > *")].map((e) => e.textContent).join(" ") }; });
    const q = WANT.boards.hmBull.slice(0, 5).find((r) => WANT.points.some((p) => p.t === r.t)), p = WANT.points.find((x) => x.t === q.t), sign = (v) => (v < 0 ? "\u2212" + -v : v > 0 ? "+" + v : "0");
    const one = page.locator("#hmBullB .lx-tr", { has: page.locator(".lx-tk", { hasText: new RegExp("^" + q.t + "$") }) });
    await one.hover();
    let s = await seen();
    if (!s.lit.length || s.lit.some((t) => t !== q.t) || s.lit.length !== s.all.filter((t) => t === q.t).length) bad.push(`pointing at ${q.t} lights ${s.lit.join(" ") || "nothing"}`);
    if (s.ring !== 1 || s.read !== `${q.t} ${sign(p.was)} to ${sign(p.now)}`) bad.push(`and What changed reads "${s.read}" with ${s.ring} ring`);
    await page.mouse.move(2, 2);
    s = await seen();
    if (s.lit.length || s.ring) bad.push("a name stays lit after the pointer has left: " + s.lit.join(" "));
    await one.locator("a").first().focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    s = await seen();
    if (!s.lit.includes(q.t)) bad.push("the keyboard lights nothing");
    bad.push(...w.errors);
    await w.context.close();
    return bad;
  };
  const redrawnOf = async (patch) => {
    const w = await openLuxHome(browser, WORLD, { ...DESK, patch }), { page } = w, bad = [];
    await drawn(page);
    await settled(page);
    const again = async (sel) => {
      await page.evaluate((q) => { const h = document.querySelector(q); h.querySelector("svg").dataset.old = "1"; const box = [h.clientWidth - 3, h.clientHeight - 3]; h.style.flex = "none"; h.style.width = box[0] + "px"; h.style.height = box[1] + "px"; }, sel);
      await page.waitForFunction((q) => !document.querySelector(q + " svg[data-old]"), sel);
    };
    await page.focus("#hmTide");
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowLeft");
    const read = () => page.evaluate(() => ({ cross: document.querySelectorAll("#hmTide .hx-cross").length, said: document.getElementById("hmHeroR").textContent, live: document.getElementById("hmHeroR").getAttribute("aria-live") }));
    const was = await read();
    await again("#hmTide");
    const now = await read();
    if (was.cross !== 1 || !was.said) bad.push("no crosshair to keep " + JSON.stringify(was));
    if (now.cross !== 1 || now.said !== was.said) bad.push("a redraw loses the crosshair " + JSON.stringify(now));
    if (now.live !== "off") bad.push("a redraw reads the value out again");
    const narrow = async (sel, px) => {
      await page.evaluate(([q, w]) => { const h = document.querySelector(q); h.querySelector("svg").dataset.old = "1"; const tall = h.clientHeight; h.style.flex = "none"; h.style.height = tall + "px"; h.style.width = w + "px"; }, [sel, px]);
      await page.waitForFunction((q) => !document.querySelector(q + " svg[data-old]"), sel);
    };
    const dayRead = () => page.evaluate(() => [document.querySelectorAll("#hmTideD .hx-cross").length, document.getElementById("hmHeroR").textContent]);
    if (!await page.locator("#hmTideD svg").isVisible()) await page.locator("#hmTideSeg button", { hasText: "Daily" }).click();
    await page.waitForSelector("#hmTideD svg");
    await narrow("#hmTideD", 430);
    await page.focus("#hmTideD");
    for (const k of ["End", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(k);
    const day = await dayRead();
    await narrow("#hmTideD", 424);
    const moved = await dayRead();
    if (day[0] !== 1 || !day[1]) bad.push("no day to keep " + JSON.stringify(day));
    if (moved[0] !== 1 || moved[1] !== day[1]) bad.push("a redraw puts the crosshair on another day " + JSON.stringify([day, moved]));
    await page.keyboard.press("Home");
    await narrow("#hmTideD", 380);
    const left = await dayRead();
    if (left[0] !== 0 || left[1]) bad.push("a day that has left the chart is still read " + JSON.stringify(left));
    const spot = await page.evaluate(() => { const g = document.querySelector("#hmChgB svg > g circle:last-of-type").getBoundingClientRect(); return [g.left + g.width / 2, g.top + g.height / 2]; });
    await page.mouse.move(...spot);
    const aimed = () => page.evaluate(() => [document.querySelectorAll("#hmChgB .hx-cross").length, Boolean(document.querySelector("#hmChgB .hx-field[data-on]")), (document.getElementById("hmChgR") || {}).textContent || ""]);
    const held = await aimed();
    await again("#hmChgB .hx-field");
    const still = await aimed();
    if (held[0] !== 1 || !held[1]) bad.push("no name to keep " + JSON.stringify(held));
    if (JSON.stringify(still) !== JSON.stringify(held)) bad.push("a redraw drops the name under the pointer " + JSON.stringify([held, still]));
    bad.push(...w.errors);
    await w.context.close();
    return bad;
  };
  if (on("linked")) {
    eq(await redrawnOf(), [], "A REDRAW KEEPS WHAT THE READER IS READING: the crosshair and its words, and the name under the pointer, said once");
    for (const [title, edits, want] of [
      ["a redraw that drops the crosshair", [["host.addEventListener(\"lx-paint\", () => { if (at >= 0) show(host.hxScrub.keys.indexOf(key), true); });", ""]], /loses the crosshair/],
      ["a redraw that reads the value out again", [["show(host.hxScrub.keys.indexOf(key), true)", "show(host.hxScrub.keys.indexOf(key))"]], /reads the value out again/],
      ["a redraw that keeps the place, not the day", [["key = i < 0 ? null : g.keys[i];", "key = i < 0 ? null : i;"], ["show(host.hxScrub.keys.indexOf(key), true)", "show(Math.min(key, host.hxScrub.n - 1), true)"]], /another day/],
      ["a redraw that forgets the name under the pointer", [["host.addEventListener(\"lx-paint\", () => { if (!on) return;", "host.addEventListener(\"lx-paint\", () => { if (on) return;"]], /drops the name/],
    ]) {
      const bad = await redrawnOf({ [PAINT]: edits });
      ok(bad.some((q) => want.test(q)), `PLANTED WRONG BUILD FAILS: ${title} (${bad.slice(0, 2).join(" | ") || "nothing found"})`);
    }
    eq(await linkedOf(), [], "A NAME POINTED AT IN ONE PANE IS LIT IN EVERY OTHER, by the pointer and by the keyboard, and goes out with it");
    for (const [title, edits, want] of [
      ["a light that stays on", [['st.addEventListener("pointerleave", () => light(null));', ""]], /stays lit/],
      ["one pane that does not hear the others", [["if (field && field.hxLit && from !== \"field\") field.hxLit(t);", ""]], /What changed reads/],
      ["every row lit for one name", [["t !== null && rowName(r) === t", "t !== null"]], /lights/],
    ]) {
      const bad = await linkedOf({ [PAINT]: edits });
      ok(bad.some((q) => want.test(q)), `PLANTED WRONG BUILD FAILS: ${title} (${bad.slice(0, 2).join(" | ") || "nothing found"})`);
    }
  }
  const idle = (page) => page.evaluate(() => [...document.querySelectorAll("#hmStage > .hx")].filter((e) => e.id !== "hmNet" && e.querySelector(".hx-none") && [...e.querySelectorAll(".ui-seg")].some((q) => q.checkVisibility())).map((e) => e.id));
  if (on("states")) {
    const WORDS = /could not be read|not published yet|is empty this session|not on this payload/;
    const panes = (page) => page.evaluate(() => [...document.querySelectorAll("#hmStage > .hx")].filter((e) => e.id !== "hmNet").map((e) => [e.id, e.innerText.replace(/\s+/g, " ")]));
    const wait = await openLuxHome(browser, WORLD, { ...DESK, mode: "hang" });
    await wait.page.waitForTimeout(1500);
    eq((await panes(wait.page)).filter(([, x]) => WORDS.test(x)).map(([id]) => id), [], "WHILE THE READS ARE OUT NO PANE SAYS THAT ONE FAILED");
    await wait.context.close();
    for (const [mode, word] of [["fail", "could not be read"], ["pending", "is not published yet"]]) {
      const w = await openLuxHome(browser, WORLD, { ...DESK, mode });
      await w.page.waitForFunction((x) => [...document.querySelectorAll("#hmStage > .hx")].every((e) => e.id === "hmNet" || e.innerText.includes(x)), word, { timeout: 20000 }).catch(() => null);
      const list = await panes(w.page), quiet = list.filter(([, x]) => !x.includes(word)).map(([id]) => id);
      eq(quiet, [], `${mode}: every pane says in words that it ${word}`);
      eq(await idle(w.page), [], `${mode}: and offers nothing to switch between`);
      ok(await w.page.evaluate(() => [...document.querySelectorAll("#hmStage .hx-none")].every((n) => n.textContent.startsWith("\u2014 ") && n.textContent.split(/\s+/).length <= 9 && n.getAttribute("role") === "note")), `${mode}: a dash and its reason in eight words`);
      ok(await w.page.evaluate((m) => (m === "fail") === Boolean(document.querySelector("#hmHead .hx-again")), mode), `${mode}: ${mode === "fail" ? "a failed page offers to read again" : "an unwritten one does not"}`);
      eq(w.errors, [], `${mode}: no page error`);
      await w.context.close();
    }
  }
  const AUDITED = [["1440x900", 1440, 900], ["2560x1440", 2560, 1440], ["1280x800", 1280, 800], ["1024x768", 1024, 768], ["820x1180", 820, 1180, true], ["768x1024", 768, 1024, true], ["360 now", 360, 740, true, "#page=now"], ["390 now", 390, 844, true, "#page=now"], ["390 flow", 390, 844, true, "#page=flow"], ["390 names", 390, 844, true, "#page=names"], ["390 glance", 390, 844, true, "#page=glance"], ["320 names", 320, 568, true, "#page=names"]];
  const auditOf = async ([, width, height, coarse, hash], extra = {}) => {
    const w = await openLuxHome(browser, WORLD, { viewport: { width, height }, coarse: Boolean(coarse), hash: hash || "", ...extra });
    await drawn(w.page).catch(() => null);
    await settled(w.page);
    const bad = luxFaults(await w.page.evaluate(luxRead, readWith()), await w.page.evaluate(audit)), focus = await w.page.evaluate(focusAudit, 18);
    bad.push(...focus.bad.map((q) => "NO FOCUS RING: " + q));
    bad.push(...await w.page.evaluate(() => [...document.querySelectorAll("#hmStage .lx-tb .lx-tr")].filter((r) => r.checkVisibility({ visibilityProperty: true })).map((r) => [r, r.getBoundingClientRect().right, (() => { let far = 0; const walk = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), q = document.createRange(); while (walk.nextNode()) { q.selectNodeContents(walk.currentNode); far = Math.max(far, q.getBoundingClientRect().right); } return far; })()]).filter(([, edge, last]) => last > edge + 1).map(([r, edge, last]) => "A ROW RUNS " + Math.round(last - edge) + " PX PAST ITS TABLE: " + r.closest(".hx").id + " " + r.textContent.slice(0, 40))));
    bad.push(...await w.page.evaluate(() => { const st = document.getElementById("hm"); return [...st.querySelectorAll(".hx-to, .hx .lx-meta, .hm-more, .hx .lx-ib")].filter((e) => e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).pointerEvents !== "none").map((e) => { if (st.scrollHeight > st.clientHeight + 1) e.scrollIntoView({ block: "center", inline: "nearest" }); const b = e.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return hit === e || e.contains(hit) ? null : "NOT UNDER THE POINTER: " + (e.closest("section") || e).id + " " + e.className; }).filter(Boolean); }));
    bad.push(...await w.page.evaluate(() => {
      const net = document.getElementById("hmNet"), codes = [...document.querySelectorAll("#hmLeanB svg g > text.lx-tx-3")].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => [e.textContent, e.getBoundingClientRect()]), out = [];
      if (net && net.checkVisibility({ visibilityProperty: true }) && net.querySelectorAll(".nb-tag").length < 8) out.push("THE NETWORK IS EMPTY");
      for (let i = 1; i < codes.length; i++) if (Math.abs(codes[i][1].top - codes[i - 1][1].top) < 2 && codes[i][1].left - codes[i - 1][1].right < 0.5) out.push("SECTOR CODES TOUCH: " + codes[i - 1][0] + codes[i][0]);
      return out;
    }));
    if (coarse) bad.push(...await w.page.evaluate(() => {
      const st = document.getElementById("hm"), small = [];
      for (const e of st.querySelectorAll("a, button")) {
        if (!e.checkVisibility({ visibilityProperty: true }) || e.closest("[inert]") || getComputedStyle(e).pointerEvents === "none" || e.matches(".nb-tag, .ui-seg *, .hx-m, .hx-mt, .hm-kpi")) continue;
        if (st.scrollHeight > st.clientHeight + 1) e.scrollIntoView({ block: "center", inline: "nearest" });
        const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, holds = (dy) => { const hit = document.elementFromPoint(x, y + dy); return Boolean(hit) && (hit === e || e.contains(hit)); }, reach = (way) => { let n = 0; while (n < 30 && holds(way * (n + 1))) n++; return n; };
        if (b.width < 2 || y < 0 || y > innerHeight) continue;
        const tall = 1 + reach(-1) + reach(1);
        if (tall < 40) small.push("UNDER A FINGER: " + (e.id || e.className) + " answers over " + tall + " px");
      }
      return small;
    }));
    eq(w.errors, [], "no page error");
    await w.context.close();
    return bad;
  };
  if (on("fit")) for (const row of AUDITED) eq(await auditOf(row), [], `${row[0]}: NOTHING CUT, NOTHING OVER ANYTHING, EVERY SIZE ON THE SCALE, EVERY TARGET IN REACH, NO EMPTY PANE`);

  const BRIEFS = {
    example: "Technology's option flow went the other way. The Nasdaq 100 rose 1.6% on Friday, with 76% of stocks up and median implied volatility down 1.9 points. Technology carried 38% of the sectors' net premium, bearish, while its stocks rose 2.7%. Next is PCE inflation, Wednesday at 16:30 TRT.",
    longest: "Communication Services' option flow went the other way. The Nasdaq 100 fell 2.9% on Wednesday, its largest fall since Aug 14, though 58% of stocks rose and median implied volatility fell 1.9 points. Communication Services carried 38% of the sectors' net premium, bearish, while its stocks rose 2.7%. Net option premium closed at \u2212$1.43B, against the index; the two agree on 77% of days. SYA101 leads 114 reports before the next open, with \u00b118.4% priced.",
    bare: "The S&P 500 fell 0.8% on Tuesday, with 61% of stocks down. Net option premium closed at \u2212$252.6M.",
    short: "A quiet close. The S&P 500 closed Monday little changed.",
    solo: "The boards of the session hold 151 scored names, 82 of them leaning bullish and 68 leaning bearish, while the live record held 180 of 506 flagged windows across 61 reads.",
  };
  const BRIEF_SIZES = [["1440x900", 1440, 900], ["2560x1440", 2560, 1440], ["1920x1080", 1920, 1080], ["1024x768", 1024, 768], ["1366x641", 1366, 641], ["390", 390, 844, true, "#page=now"], ["360", 360, 740, true, "#page=now"], ["320", 320, 568, true, "#page=now"]];
  const briefFaults = (page, text) => page.evaluate(async (said) => {
    const bad = [], box = document.getElementById("hmVerdict"), t = document.getElementById("hmVerdictT"), wrap = box.querySelector(".hm-verdict-text"), cut = /^(.+?[.!?])(\s+[A-Z(\u2212+\-\d])/.exec(said), head = cut ? cut[1] : said, more = cut ? said.slice(head.length).trim() : "";
    const frames = async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); };
    let rest = box.querySelector(".hm-verdict-rest");
    if (!rest) wrap.append(" ", rest = FlowsUI.h("span", { class: "hm-verdict-rest" }));
    t.textContent = head;
    if (more) rest.textContent = more; else rest.remove();
    await frames();
    const plain = (x) => x.replace(/\u2060/g, "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim(), rects = (e) => { const q = document.createRange(), out = [], walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim() && n.parentElement.checkVisibility()) { q.selectNodeContents(n); out.push(...q.getClientRects()); } return out; };
    if (plain(wrap.textContent) !== said) bad.push("THE STORED WORDS CHANGED: " + plain(wrap.textContent).slice(0, 80));
    const clip = wrap.getBoundingClientRect().bottom, foot = box.getBoundingClientRect().bottom, all = rects(wrap), seen = all.filter((r) => r.top < clip - 2 && r.height > 1), low = Math.max(...seen.map((r) => r.bottom));
    const clamped = [wrap, t, rest].filter((e) => e.isConnected && getComputedStyle(e).webkitLineClamp !== "none" && e.scrollHeight > e.clientHeight + 1), after = [t, ...rest.children].filter((e) => e.isConnected && e.checkVisibility() && getComputedStyle(e, "::after").content.includes("\u2026")), whole = !clamped.length && all.length === seen.length && [...rest.children].every((e) => !e.hidden);
    if (!whole && !clamped.length && !after.length) bad.push("CUT WITHOUT A MARK");
    if (whole && after.length) bad.push("A MARK WITH NOTHING BEHIND IT");
    if (!clamped.length && low > clip + 1) bad.push("A LINE IS SLICED");
    if (clip > foot - 4) bad.push("THE WORDS TOUCH THE EDGE");
    if (whole === box.hasAttribute("data-more")) bad.push("THE TILE DOES NOT KNOW WHAT IT HOLDS BACK");
    if (more && head.length <= 64) {
      const own = rects(t), next = rects(rest);
      if (Number(getComputedStyle(t).fontWeight) < 450 || (next.length && Math.min(...next.map((r) => r.top)) < Math.max(...own.map((r) => r.bottom)) - 4)) bad.push("THE HEADLINE DOES NOT STAND ALONE");
    } else if (Number(getComputedStyle(t).fontWeight) > 400) bad.push("A PARAGRAPH SET AS A HEADLINE");
    if (said.includes("\u2212$")) {
      const held = wrap.style.width, node = [...rest.querySelectorAll("span"), rest].flatMap((e) => [...e.childNodes]).find((n) => n.nodeType === 3 && n.data.includes("\u2212")), at = node.data.indexOf("\u2212"), end = node.data.indexOf("$", at) + 1, q = document.createRange(), split = [];
      for (const p of rest.children) p.hidden = false;
      rest.style.display = "block";
      for (let w = 120; w <= 330; w += 5) { rest.style.width = w + "px"; q.setStart(node, at); q.setEnd(node, end); if (new Set([...q.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size > 1) split.push(w); }
      rest.style.width = ""; rest.style.display = ""; wrap.style.width = held;
      if (split.length) bad.push("A LINE BREAKS BETWEEN THE MINUS AND THE DOLLAR at " + split.join());
    }
    return bad;
  }, text);
  const daysOf = (page) => page.evaluate(() => [...document.querySelectorAll("#hmKpis .hm-kpi")].map((k) => { const d = k.querySelector(".hx-day"), b = d && d.checkVisibility() && d.getBoundingClientRect(), v = k.querySelector(".hm-kpi-v").getBoundingClientRect(), p = k.querySelector(".hm-kpi-i").getBoundingClientRect(), on = (q) => b.left < q.right - 0.5 && q.left < b.right - 0.5 && b.top + 2 < q.bottom && q.top < b.bottom - 2; return k.id + " " + (!k.dataset.session ? (b && b.width ? "SAYS A DAY" : "today") : !b || !b.width ? "HAS NO DAY" : on(v) || on(p) ? "HAS ITS DAY OVER ITS FIGURE" : d.textContent); }));
  if (on("brief")) {
    for (const [name, width, height, coarse, hash] of BRIEF_SIZES) {
      const w = await openLuxHome(browser, WORLD, { viewport: { width, height }, coarse: Boolean(coarse), hash: hash || "" });
      await drawn(w.page).catch(() => null);
      await settled(w.page);
      eq(await daysOf(w.page), ["hmKpiBias Fri", "hmKpiBreadth Fri", "hmKpiPc today"], `${name}: a reading of an earlier day says which day, and today's says nothing`);
      for (const [k, text] of Object.entries(BRIEFS)) eq(await briefFaults(w.page, text), [], `${name}, ${k}: THE BRIEF STANDS UNDER ITS HEADLINE AND IS NEVER CUT WITHOUT A MARK`);
      if (name === "390" || name === "1440x900") {
        await briefFaults(w.page, BRIEFS.longest);
        await w.page.click("#hmVerdict .hm-verdict-text");
        await w.page.waitForSelector("dialog[open] #hmVerdict", { timeout: 5000 });
        await settled(w.page);
        eq(await w.page.evaluate(() => { const b = document.querySelector("dialog[open] #hmVerdict"); return [b.querySelector(".hm-verdict-text").innerText.replace(/\u2060/g, "").replace(/\s+/g, " ").trim(), b.querySelectorAll("[data-etc], [hidden].hx-s").length, b.hasAttribute("data-cut")]; }), [BRIEFS.longest, 0, false], `${name}: a press on the words opens all of them`);
        await w.page.keyboard.press("Escape");
        await w.page.waitForFunction(() => !document.querySelector("dialog[open]"));
        await settled(w.page);
        ok(await w.page.evaluate(() => document.getElementById("hmVerdict").hasAttribute("data-more")), `${name}: and the tile is cut to its size again`);
      }
      eq(w.errors, [], `${name}: no page error`);
      await w.context.close();
    }
  }

  if (on("planted")) {
    for (const [title, edits, want] of [
      ["Friday's figure drawn as today's", [["old: past && !live", "old: false"]], /drawn as live/],
      ["every figure drawn as Friday's", [["old: past && !live", "old: past"]], /drawn as Friday's/],
      ["the board's own figure where a live one is held", [["chg: live && v.chg !== null ? v.chg : isNum(r.chg)", "chg: isNum(r.chg)"]], /on hmBull reads|on hmBear reads/],
      ["the net of the calls alone", [['net: live && v.net !== null ? v.net : isNum(r.netPrem)', 'net: live && v.net !== null ? v.ncp ?? 0 : isNum(r.netPrem)']], /on hmB\w+ reads/],
      ["a sector under the wrong sky", [["v === null ? null : o.zero - v * o.per", "v === null ? null : o.zero + v * o.per"]], /one scale from the waterline/],
      ["one fund's move under every sector", [["day: funds.get(r && r.etf) ?? null", "day: funds.get(\"XLK\") ?? null"]], /fund moved otherwise/],
      ["a fund's fall drawn as nothing", [["v === null ? DASH : Math.abs(v) < 0.5", "v === null ? DASH : v < 0.5"]], /fund moved otherwise/],
      ["sectors in the order they arrive", [[".sort((x, y) => (y.v ?? -Infinity) - (x.v ?? -Infinity))", ""]], /from the most bought/],
      ["volatility of the week called the month's", [["iv = (top.p.find((p) => p[0] === 30) || top.p[0])[1]", "iv = (top.p.find((p) => p[0] === 7) || top.p[0])[1]"]], /volatility reads/],
      ["the field with its axes changed over", [["point(g, X(p.was), Y(p.now)", "point(g, X(p.now), Y(p.was)"]], /is not lit at its score before/],
      ["the past move printed as the implied one", [['(r.em !== null ? "\\u00b1" + F.pct(r.em, 1) : ', '(r.em !== null ? "\\u00b1" + F.pct(r.mv ?? r.em * 0.8, 1) : ']], /report \d+ reads/],
      ["a past move that does not say so", [['"past " + F.pct(r.mv, dp)', '"\\u00b1" + F.pct(r.mv, dp)']], /report \d+ reads/],
      ["the feed's 30-day move beside a report", [['em: null, at: null, ...own.get(r.t + " " + r.d)', 'at: null, em: r.im']], /report \d+ reads/],
      ["a date on every row", [['put(n, r.first ? when(r.d) : "\\u2060")', "put(n, when(r.d))"]], /report \d+ reads/],
      ["scores dropped from the line", [["for (const v of scores) bins", "for (const v of scores.slice(3)) bins"]], /every score once/],
      ["zero counted as sold", [["bins[clamp(Math.floor((v + 100) / 200 * n), 0, n - 1)]++", "bins[clamp(Math.ceil((v + 100) / 200 * n) - 1, 0, n - 1)]++"]], /wrong side of zero/],
      ["calls less nothing", [["const net = lastOf(t.net), past", "const net = lastOf(t.call), past"]], /the tide reads/],
      ["the day lost from the heading", [["meta(id, counted(K.poolCount(p) ?? ranked.length, \"name\", \"names\"), day(p.sessionDate));", "meta(id, counted(K.poolCount(p) ?? ranked.length, \"name\", \"names\"));"]], /heading says/],
      ["a yield's month in percent", [['F.signed(Math.round((m.v - m.was) * 100)) + " bp in a month"', 'F.signed(Math.round((m.v - m.was) * 10)) + " bp in a month"']], /ten-year's month/],
    ]) {
      const w = await openLuxHome(browser, WORLD, { ...DESK, patch: { [PAINT]: edits } });
      await drawn(w.page);
      await settled(w.page);
      const bad = await judge(w.page, WANT);
      ok(bad.some((q) => want.test(q)), `PLANTED WRONG BUILD FAILS: ${title} (${bad.slice(0, 2).join(" | ") || "nothing found"})`);
      await w.context.close();
    }
    const still = await openLuxHome(browser, WORLD, { viewport: { width: 2560, height: 1440 }, patch: { [PAINT]: [["ivr: (live ? rankOf(String(r.t)) : null) ?? isNum(r.ivr)", "ivr: isNum(r.ivr)"]] } });
    await drawn(still.page);
    await settled(still.page);
    const ranks = await still.page.evaluate(ranksOf, WANT);
    ok(ranks.some((q) => /on hmB\w+ ranks/.test(q)), `PLANTED WRONG BUILD FAILS: Friday's rank beside a live price (${ranks.slice(0, 2).join(" | ") || "nothing found"})`);
    await still.context.close();
    const none = await openLuxHome(browser, WORLD, { ...DESK, mode: "fail", patch: { [PAINT]: [['    $("hmLeanS").hidden = !live && !night.length;\n', ""]] } });
    await none.page.waitForFunction(() => document.querySelector("#hmLean .hx-none"), null, { timeout: 20000 });
    eq(await idle(none.page), ["hmLean"], "PLANTED WRONG BUILD FAILS: a switch over a pane that could not be read");
    await none.context.close();
    for (const [title, size, patch, text, want] of [
      ["sentences left out without a word", 2, { [PAINT]: [["mark(n ? parts[n - 1] : line); }", "}"]] }, "longest", /CUT WITHOUT A MARK/],
      ["words that run under the edge", 0, { [PAINT]: [["const fits = () => wrap.scrollHeight <= wrap.clientHeight + 1;", "const fits = () => true;"]] }, "longest", /CUT WITHOUT A MARK/],
      ["a headline lost in its paragraph", 0, { [PAINT]: [["lead = parts.length > 0 && line.textContent.trim().length <= LEAD_MOST", "lead = false"]] }, "example", /DOES NOT STAND ALONE/],
      ["a minus parted from its dollars", 5, { [PAINT]: [['.replace(/\\u2212(?=[$\\u20ac\\u00a3])/g, "\\u2212\\u2060")', ""]] }, "longest", /BETWEEN THE MINUS/],
    ]) {
      const [, width, height, coarse, hash] = BRIEF_SIZES[size], w = await openLuxHome(browser, WORLD, { viewport: { width, height }, coarse: Boolean(coarse), hash: hash || "", patch });
      await drawn(w.page).catch(() => null);
      await settled(w.page);
      const bad = await briefFaults(w.page, BRIEFS[text]);
      ok(bad.some((q) => want.test(q)), `PLANTED WRONG BUILD FAILS: ${title} (${bad.slice(0, 2).join(" | ") || "nothing found"})`);
      await w.context.close();
    }
    const dayless = await openLuxHome(browser, WORLD, { viewport: { width: 1024, height: 768 }, patch: { [SHEET]: [[`${B} .hm-stage[data-bento] .hm-kpi-x { position: absolute; right: 12px; bottom: 6px; grid-area: auto; }`, `${B} .hm-stage[data-bento] .hm-kpi-x { display: none; }`]] } });
    await drawn(dayless.page).catch(() => null);
    await settled(dayless.page);
    ok((await daysOf(dayless.page)).some((q) => q.includes("HAS NO DAY")), "PLANTED WRONG BUILD FAILS: a short tile that drops its day");
    await dayless.context.close();
    for (const [title, row, patch, want] of [
      ["a ticker column that does not measure its names", AUDITED[0], { [PAINT]: [["const widen = (cols, px) => cols.map((c) => { const need = c.own ? ", "const widen = (cols, px) => cols.map((c) => { const need = false ? "]] }, /CUT/],
      ["a title under its own table", AUDITED[0], { [SHEET]: [[".hx.is-t > .ui-mod-h { position: relative; z-index: 3;", ".hx.is-t > .ui-mod-h { position: relative; z-index: 0;"]] }, /NOT UNDER THE POINTER/],
      ["rows of a desk under a finger", AUDITED.find((r) => r[0] === "390 names"), { [SHEET]: [[`  ${B} .hm-stage[data-bento], ${B} .hm-sheet[open] { --hx-row: 44px; }\n`, ""], ["--hm-fit: s; --hx-row: 44px;", "--hm-fit: s; --hx-row: 26px;"]] }, /UNDER A FINGER|TEXT OVER|UNDER 24px/],
      ["a portrait tablet with no room for the network", AUDITED.find((r) => r[0] === "768x1024"), { "/assets/js/flows-overview.js": [["BEAM_H = 112", "BEAM_H = 190"]] }, /THE NETWORK IS EMPTY/],
      ["codes in the place of names on a portrait tablet", AUDITED.find((r) => r[0] === "768x1024"), { [PAINT]: [["(W - 28) / rows.length < 26 ? 12.4 : Infinity) ? ladder", "Infinity) ? ladder"]] }, /SECTOR CODES TOUCH/],
      ["a report's figure past the edge of its tile", AUDITED.find((r) => r[0] === "1280x800"), { [PAINT]: [["(EV.only ? 180 : 160)", "158"]] }, /CUT|PAST/],
      ["a type size of its own", AUDITED[0], { [SHEET]: [["font: 500 15px / 16px var(--font-text); letter-spacing: -0.01em;", "font: 500 16.6px / 16px var(--font-text); letter-spacing: -0.01em;"]] }, /OFF THE TYPE SCALE/],
    ]) {
      const bad = await auditOf(row, { patch });
      ok(bad.some((q) => want.test(q)), `PLANTED WRONG BUILD FAILS: ${title} (${bad.slice(0, 2).join(" | ") || "nothing found"})`);
    }
  }
  lap(null);
} finally {
  await browser.close();
}
console.log(PART ? `\u2713 flows-lux-home-render, part ${PART[1]} of ${PART[2]}: ${checks} assertions: ${PARTS[Number(PART[1]) - 1].join(", ")}` : `\u2713 flows-lux-home-render: ${checks} assertions: every figure on Home against its payload on a Monday that mixes live reads with ${FRI}'s boards (${MON}), the sheets, the readings, loading, failed and unwritten pages, the market brief at eight sizes, twelve sizes under the design's audit and names linked across the panes, a redraw that keeps what is being read and forty-two planted wrong builds`);
