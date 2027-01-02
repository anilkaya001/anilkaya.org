import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { chromium } from "playwright";
import * as W from "./lib/waterfall-world.mjs";
import { audit } from "./lib/design2-audit.mjs";
import { dialogFaults, dialogRead } from "./lib/shell-audit.mjs";
import { bootUI } from "./lib/ui-boot.mjs";
import { FALL_RULE, FALL_FUNNEL, flagged } from "../shared/flows-fall.js";
import { noteFacts, noteOf, notesSent, fillNote } from "../shared/flows-fall-note.js";
import { fixedHalfUp } from "../shared/flows-display-round.js";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const SRC = fs.readFileSync(path.join(W.ROOT, "assets/js/flows-waterfall.js"), "utf8");
const SERVED = "/assets/js/flows-waterfall.js";
const PART = (() => {
  const a = process.argv.find((x) => x.startsWith("--part="));
  const m = a ? /^--part=(\d+)\/(\d+)$/.exec(a) : null;
  return m ? { i: Number(m[1]), n: Number(m[2]) } : { i: 1, n: 1 };
})();
assert.ok(PART.n >= 1 && PART.i >= 1 && PART.i <= PART.n, "a part is i/n with 1 <= i <= n");

{
  const box = {};
  vm.runInNewContext(SRC, { globalThis: box, Math, Number, JSON, Date, Object, Array, String, Set, Map });
  const T = box.__WaterfallTest;
  const plain = (x) => JSON.parse(JSON.stringify(x));
  ok(T, "the page script exposes its pure half where there is no document");
  eq(T.FLAG_AT, FALL_RULE.flagAt, "the page's flag line is the rule's");
  eq(T.STRONG_AT, FALL_RULE.strongAt, "the page's strong line is the rule's");
  eq(plain(T.COMPONENTS.map((c) => [c.key, c.w])), Object.entries(FALL_RULE.weights), "the page's components and weights are the rule's, in the rule's order");
  eq(plain(T.FUNNEL.map(([k]) => k)), [...FALL_FUNNEL], "the page names every gate of the funnel, in the rule's order");
  const all = T.partsOf({ c: [100, 50, 60, 40, 20] });
  ok(Math.abs(all.reduce((s, p) => s + p.points, 0) - (100 * 0.3 + 50 * 0.25 + 60 * 0.15 + 40 * 0.2 + 20 * 0.1)) < 1e-9, "with every component present the segments add to the weighted mean");
  const missing = T.partsOf({ c: [100, 50, 60, null, 20] });
  ok(missing[3].points === null && missing[3].weight === null, "a component the print cannot supply is left out, never a zero");
  ok(Math.abs(missing.reduce((s, p) => s + (p.points || 0), 0) - (100 * 0.3 + 50 * 0.25 + 60 * 0.15 + 20 * 0.1) / 0.8) < 1e-9, "and the other weights are scaled up to the components present");
  eq(T.clock(Date.UTC(2026, 8, 30, 14, 5, 9)), "17:05:09", "the clock prints TRT, UTC plus three hours, to the second");
  eq(T.clock(null), "—", "and a missing time is a dash");
  const f = T.funnelOf({ funnel: { small: 10, pass: 3, fund: 2, bogus: 99 } });
  eq(f.read, 15, "the funnel's read is the sum of its gates and never counts a key it does not know");
  ok(T.funnelOf({}) === null, "no funnel is no funnel, never zeros");
  const UIF = bootUI().F;
  const ratioText = T.ratioWith(UIF);
  const lagText = T.lagWith(UIF);
  eq(ratioText(600, 100), "6.0×", "volume against open interest is a ratio, through the house formatter");
  eq(ratioText(1234567, 100), "12,346×", "a large ratio is grouped and whole");
  eq(ratioText(600, 0), "—", "and a ratio over no open interest is a dash");
  eq(lagText(420), "0.4 s", "lag under ten seconds keeps a decimal");
  eq(lagText(12500), "13 s", "and above it is whole seconds, half away from zero");
  eq(T.median([5, 1, 3]), 3, "the median of an odd count");
  eq(T.median([]), null, "no samples is no median");
}

const LATE = W.T0 + 420 * 2500 + 1000;

function peersSaid(c) {
  if (!c || !Number.isSafeInteger(c.pk) || c.pk < 1 || !Number.isSafeInteger(c.pf) || !Array.isArray(c.pn) || c.pn.length !== c.pf) return null;
  const side = c.r === "c" ? "calls" : "puts";
  const line = FALL_RULE.flagAt + " or more";
  if (c.pf === 0) {
    if (c.oxf === 1) return null;
    return c.pk === 1 ? "The name that moves most with " + c.t + " beyond the market has no " + side + " scored " + line + "." : "None of the " + c.pk + " names that move most with " + c.t + " beyond the market has " + side + " scored " + line + ".";
  }
  if (c.pk === 1) return "The name that moves most with " + c.t + " beyond the market, " + c.pn[0] + ", also has " + side + " scored " + line + ".";
  return (c.oxf === 1 ? "At least " : "") + c.pf + " of the " + c.pk + " names that move most with " + c.t + " beyond the market also " + (c.pf === 1 ? "has " : "have ") + side + " scored " + line + ": " + c.pn.join(", ") + ".";
}

function world() {
  const s = W.session();
  s.book.setContext(W.context({ fda: W.fdaBlock(), rel: W.relBlock() }));
  const lead = s.book.add(W.printOf({ id: "known-0", t: W.NAMES[6], at: LATE - 300000, right: "c", strike: 112, spot: 100, oi: 300, size: 250, price: 1.2, vol: 600, dte: 9, delta: 0.2, bid: 1.1, ask: 1.2, iv: 0.5 }));
  ok(lead.row && !flagged(lead.row), `a smaller print five minutes earlier opens the known cluster without flagging it (${lead.row && lead.row.s})`);
  const known = W.printOf({ id: "known-1", t: W.NAMES[6], at: LATE, right: "c", strike: 110, spot: 100, oi: 300, size: 3000, price: 1.2, vol: 3600, dte: 9, delta: 0.35, sweep: true, bid: 1.1, ask: 1.2, iv: 0.55 });
  const out = s.book.add(known);
  ok(out.row && flagged(out.row) && out.row.c[3] === null, `the known print is flagged with no reach, its name carries no market value (${out.row && out.row.s})`);
  const headline = s.book.headline({ ts: LATE + 120000, tickers: [W.NAMES[6]], headline: "<b>Bold</b> claim & more" });
  ok(headline === 1, "a headline for the known name is kept");
  const between = s.book.meta().clusters.slice(0, 4).find((c) => Number.isFinite(c.ss) && c.ss > c.first + 120000 && c.t !== W.NAMES[6] && c.t !== W.NAMES[2]);
  ok(between, "one of the strongest clusters turned strong well after its first print");
  ok(s.book.headline({ ts: Math.floor((between.first + between.ss) / 2), tickers: [between.t], headline: "A headline between" }) === 1, "and a headline on its name comes between its first print and its strong line");
  s.book.hear(LATE + 600000, 1);
  const rows = [...s.rows, out.row];
  const built = s.book.meta();
  const floored = built.clusters.slice(0, 6).find((c) => c.ox > 0 && c.t !== W.NAMES[6]);
  ok(floored, "one of the first clusters has other expiries, to be shown as counted from a full book");
  const wave = built.clusters.slice(0, 4).find((c) => c !== floored && c.pf > 0 && c.t !== W.NAMES[6]);
  const top = built.clusters.slice(0, 4);
  ok(wave && floored.pk > 0 && floored.pf === 0 && top.some((c) => c !== floored && c.pk > 0 && c.pf === 0), "the first clusters hold one with flagged peers and one none of whose peers is flagged, both counted from a full book, and one none of whose peers is flagged from a whole count");
  const meta = { ...built, clusters: built.clusters.map((c) => (c === floored || c === wave ? { ...c, oxf: 1 } : c)) };
  return { rows, meta: { ...meta, notes: notesFor(meta, rows) }, book: s.book };
}

const MODEL_RAW = "{{ticker}} {{right}} prints drew {{premium}} in {{prints}} prints, bought on the ask side. The prints alone do not show whether the buyer holds the stock.";

function notesFor(meta, rows) {
  const strong = meta.clusters.filter((c) => c.s >= FALL_RULE.strongAt).slice(0, 3);
  ok(strong.length === 3, `the synthetic session has strong clusters to note (${strong.length})`);
  return notesSent(strong.map((c, i) => {
    const facts = noteFacts(c, rows, { ctx: W.context(), session: W.DAY });
    const said = i === 0 ? { by: "model", raw: MODEL_RAW, text: fillNote(MODEL_RAW, facts), modelName: "Test model", guard: null } : null;
    return noteOf(facts, said, LATE + (3 - i) * 60000, null);
  }));
}

const FDA_WITHIN = "The FDA calendar dates a drug catalyst for " + W.NAMES[6] + " within this expiry's life (dated Oct 6).";
const FDA_OVERLAP = "The FDA calendar's window for a drug catalyst for " + W.NAMES[2] + ", Oct 1 to Dec 31, overlaps this expiry's life; the calendar does not say whether it falls before the expiry or after.";
const fdaChip = (page, id) => page.evaluate((id) => {
  const li = document.querySelector('#wfList .wf-r[data-id="' + id + '"]');
  const c = li && li.querySelector(".wf-sw.is-fda");
  return { row: !!li, chip: c ? c.textContent : null, title: c ? c.title : null, label: li ? li.querySelector(".wf-rb").getAttribute("aria-label") : "" };
}, id);
const newsLate = (c) => (c && c.na && Number.isFinite(c.na.ts) && Number.isFinite(c.ss) && c.na.ts > c.ss ? Math.max(0, Math.round((c.na.ts - c.ss) / 60000)) : null);
const newsTitle = (c) => (newsLate(c) === null ? null : "A headline on " + c.t + " came " + newsLate(c) + " min after this cluster turned strong, " + c.na.min + " min after its first print.");
const detailText = (page) => page.evaluate(() => [...document.querySelectorAll("#wfDetail .wf-notes p")].map((p) => p.textContent));

const withNote = (meta, note) => ({ ...meta, notes: [note, ...(meta.notes || [])].sort((a, b) => b.at - a.at) });

const expectSegments = (c) => {
  const w = Object.values(FALL_RULE.weights);
  let sum = 0;
  c.forEach((v, i) => { if (Number.isFinite(v)) sum += w[i]; });
  return c.map((v, i) => (Number.isFinite(v) ? (w[i] * v) / sum : 0));
};

const tiles = (page) => page.evaluate(() => Object.fromEntries(["wfRead", "wfPass", "wfFlag", "wfStrong", "wfClu", "wfLag"].map((id) => { const e = document.getElementById(id), h = e.querySelector(".visually-hidden"); return [id, { text: e.textContent, title: e.title, hidden: h ? h.textContent.trim() : null }]; })));
const dashesSay = (t, sentence) => Object.values(t).every((x) => x.text === "\u2014 " + sentence && x.title === sentence && x.hidden === sentence);

async function read(page) {
  return page.evaluate(() => {
    const list = document.getElementById("wfList");
    const lb = list.getBoundingClientRect();
    const rows = [...list.querySelectorAll(".wf-r")].map((li) => {
      const r = li.getBoundingClientRect();
      return {
        id: li.dataset.id, isNew: li.classList.contains("is-new"), top: r.top, bottom: r.bottom,
        t: li.querySelector(".wf-t").textContent, pm: li.querySelector(".wf-pm").textContent, s: li.querySelector(".wf-sv").textContent,
        lv: li.querySelector(".wf-lv").textContent, side: li.querySelector(".wf-side").textContent,
        segs: [...li.querySelectorAll(".wf-bar i")].map((i) => parseFloat(i.style.width)),
      };
    });
    const txt = (id) => document.getElementById(id).textContent;
    return { rows, listBottom: lb.bottom, foot: txt("wfFoot"), read: txt("wfRead"), pass: txt("wfPass"), flag: txt("wfFlag"), strong: txt("wfStrong"), clu: txt("wfClu"), lag: txt("wfLag"), stamp: txt("wfStampT"), empty: document.getElementById("wfEmpty").hidden ? "" : txt("wfEmpty"), held: document.getElementById("wfHeld").hidden ? "" : txt("wfResume") };
  });
}


async function battery(browser, served = {}) {
  const bad = [];
  const want = (c, name) => { if (!c && !bad.includes(name)) bad.push(name); };
  const w = world();
  const live = await W.openWaterfall(browser, { rows: w.rows, meta: w.meta, served });
  const { page, R } = live;
  const tap = async (sel) => { try { await page.click(sel, { timeout: 2500 }); return true; } catch { return false; } };
  const fill = async (sel, text) => { try { await page.fill(sel, text, { timeout: 2500 }); return true; } catch { return false; } };
  await page.waitForFunction(() => document.querySelectorAll("#wfList .wf-r").length > 0, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  let v = await read(page);
  const pcOf = Object.fromEntries(w.rows.map((r) => [r.id, r.pc]));
  const pms = await page.evaluate((m) => Object.fromEntries(Object.entries(m).map(([id, pc]) => [id, window.FlowsUI.F.money(pc / 100)])), pcOf);
  const flaggedRows = w.rows.filter((r) => r.s >= FALL_RULE.flagAt).sort((a, b) => b.ts - a.ts || (a.id < b.id ? -1 : 1));
  want(v.rows.length > 0 && v.rows.every((r, i) => r.id === flaggedRows[i].id), "order");
  want(v.rows.every((r) => r.bottom <= v.listBottom + 0.5), "fit");
  want(v.foot.includes("Showing " + v.rows.length + " of " + flaggedRows.length), "showing");
  for (const r of v.rows) {
    const row = w.rows.find((x) => x.id === r.id);
    const exp = expectSegments(row.c);
    want(r.segs.length === 5 && r.segs.every((x, i) => Math.abs(x - exp[i]) < 0.01), "segments");
    want(r.s === String(row.s) && r.lv === (row.s >= FALL_RULE.strongAt ? "Strong" : "Flag"), "level");
    want(r.pm === pms[r.id] && /^\$/.test(r.pm), "premium");
    want(r.side.includes(row.r === "c" ? "Call" : "Put"), "side");
  }
  const fun = w.meta.funnel;
  const read_ = Object.values(fun).reduce((s, n) => s + n, 0);
  const lv = w.meta.levels;
  const n = (x) => x.toLocaleString("en-US");
  want(v.read === n(read_), "strip");
  want(v.pass.startsWith(n(fun.pass) + " · $"), "strip");
  want(v.flag.startsWith(n(lv.flag.n + lv.strong.n) + " · "), "strip");
  want(v.strong.startsWith(n(lv.strong.n) + " · "), "strip");

  const shown = await page.evaluate(() => [...document.querySelectorAll("#wfNotes .wf-nn")].map((b) => ({ t: b.querySelector(".wf-nnh b").textContent, text: b.querySelector(".wf-nnt").textContent, model: b.classList.contains("is-model"), label: b.getAttribute("aria-label") })));
  const wnotes = w.meta.notes;
  want(shown.length >= 1 && shown.every((x, i) => x.text === wnotes[i].text && x.t === wnotes[i].t), "notes");
  want(shown.length >= 2 && wnotes.some((n) => n.by === "model") && wnotes.some((n) => n.by === "rule"), "notes");
  want(shown.every((x, i) => x.model === (wnotes[i].by === "model") && /Model wording/.test(x.label) === (wnotes[i].by === "model") && /rule's figures/.test(x.label) === (wnotes[i].by === "rule")), "notes");
  want(shown.every((x, i) => x.label.includes(wnotes[i].text)), "notes");
  want(await tap("#wfNotes .wf-nn"), "notes");
  await page.waitForTimeout(200);
  const opened = await page.evaluate(() => ({ title: document.getElementById("wfCardT").textContent, prints: !document.getElementById("wfPrints").hidden, note: (document.querySelector("#wfDetail .wf-dnnt") || {}).textContent || "" }));
  want(opened.title === wnotes[0].t + " " + (wnotes[0].r === "c" ? "calls" : "puts") && !opened.prints && opened.note.length > 0 && wnotes[0].text.startsWith(opened.note), "notes");
  await fill("#wfFind", "");
  await tap("#wfRight .ui-seg-i:nth-of-type(1)");
  await W.settle(page);
  await tap("#wfView .ui-seg-i:nth-of-type(1)");
  await W.settle(page);
  const listed = w.meta.clusters.filter((c) => Number.isFinite(c.s));
  const drawn = await page.evaluate(() => ({ keys: [...document.querySelectorAll("#wfClusters .lx-tb .lx-tr")].length, foot: document.getElementById("wfFoot").textContent, title: document.getElementById("wfCardT").textContent, on: document.querySelectorAll("#wfClusters .lx-tr[data-on]").length, fits: (() => { const h = document.getElementById("wfClusters").getBoundingClientRect(); return [...document.querySelectorAll("#wfClusters .lx-tb .lx-tr")].every((r) => r.getBoundingClientRect().bottom <= h.bottom + 0.5); })() }));
  want(drawn.keys > 3 && drawn.fits && drawn.foot.includes("Showing " + drawn.keys + " of " + listed.length), "clusters");
  want(drawn.on === 1 && drawn.title === listed[0].t + " " + (listed[0].r === "c" ? "calls" : "puts"), "clusters");
  const scene = await page.evaluate(() => ({ gates: [...document.querySelectorAll("#wfScene .wf-n")].map((t) => t.textContent), names: [...document.querySelectorAll("#wfScene [data-ck]")].map((m) => m.dataset.ck), say: document.getElementById("wfSay").textContent, days: document.querySelectorAll(".wf-day").length }));
  const left = [];
  FALL_FUNNEL.reduce((sum, k) => { if (k !== "pass") sum -= fun[k] || 0; left.push([k, sum]); return sum; }, Object.values(fun).reduce((s, x) => s + x, 0));
  const rest = (k) => n(left.find(([q]) => q === k)[1]);
  want(JSON.stringify(scene.gates) === JSON.stringify([n(read_), rest("extended"), rest("fund"), rest("small"), rest("not-bought"), rest("not-otm"), rest("tenor"), rest("seasoned"), n(fun.pass), n(lv.flag.n + lv.strong.n), n(lv.strong.n)]), "cascade");
  want(scene.names.length > 0 && JSON.stringify([...scene.names].sort()) === JSON.stringify(listed.filter((c) => c.s >= FALL_RULE.strongAt).map((c) => c.ck).sort()), "lights");
  const strongs = listed.filter((c) => c.s >= FALL_RULE.strongAt).length;
  want(scene.say === n(read_) + " prints read so far; " + n(fun.pass) + " passed and " + n(strongs) + (strongs === 1 ? " cluster" : " clusters") + " scored strong.", "sentence");
  want(await tap("#wfFoot .wf-more"), "clusters");
  await page.waitForSelector("dialog.wf-every[open] .lx-tb .lx-tr", { timeout: 4000 }).catch(() => {});
  const ROWS = "dialog.wf-every .lx-tb .lx-tr";
  const cl = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((r) => [r.querySelector(".lx-tk").textContent, (r.querySelector('[data-k="z"]') || {}).textContent, r.querySelector('[data-k="side"]').textContent, r.querySelector('[data-k="sc"] .lx-tv').textContent, r.querySelector('[data-k="pc"]').textContent, r.querySelector(".lx-go").getAttribute("aria-label")]), ROWS);
  const cMoney = await page.evaluate((xs) => xs.map((v) => window.FlowsUI.F.money(v / 100)), listed.map((c) => c.pc));
  want(cl.length === listed.length && cl.every(([t, , side, score, pc], i) => t === listed[i].t && side.includes(listed[i].r === "c" ? "Call" : "Put") && score === String(listed[i].s) && pc === cMoney[i]), "clusters");
  want(wnotes.every((n) => { const i = listed.findIndex((c) => c.ck === n.ck); return i >= 0 && cl[i] && cl[i][5].endsWith("Neuron note: " + n.text); }) && cl.filter((r) => / Neuron note: /.test(r[5])).length === wnotes.length, "notes");
  const cf = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((b) => { const c = b.querySelector(".wf-sw.is-fda"); return c ? [c.textContent, c.title] : null; }), ROWS);
  const cfWant = (c) => (c.fd === 1 && c.t === W.NAMES[6] ? FDA_WITHIN : c.fd === 2 && c.t === W.NAMES[2] ? FDA_OVERLAP : null);
  const cn = await page.evaluate(() => [...document.querySelectorAll("dialog.wf-every .lx-tb .lx-tr")].map((b) => { const c = b.querySelector(".wf-sw.is-news"); return c ? [c.textContent, c.title] : null; }));
  want(cn.length > 0 && cn.some((x) => x) && listed.some((c, i) => i < cn.length && c.na && newsLate(c) === null) && cn.every((x, i) => listed[i] && (newsTitle(listed[i]) === null ? x === null : x && x[0] === "News" && x[1] === newsTitle(listed[i]))), "news");
  want(cf.length > 0 && cf.some((x) => x) && cf.every((x, i) => listed[i] && (cfWant(listed[i]) === null ? x === null : x && x[0] === "FDA" && x[1] === cfWant(listed[i]))), "fda");
  const cm = await page.evaluate(() => [...document.querySelectorAll("dialog.wf-every .lx-tb .lx-tr")].map((b) => { const c = b.querySelector(".wf-sw.is-more"); return c ? [c.textContent, c.title, b.querySelector(".lx-go").getAttribute("aria-label")] : null; }));
  const moreMoney = await page.evaluate((xs) => xs.map((c) => window.FlowsUI.F.money(c.oxp / 100)), listed.slice(0, cm.length));
  const moreWant = (c, i) => (c.ox > 0 ? ["+" + c.ox + " exp", (c.oxf === 1 ? "At least " : "") + c.ox + (c.ox === 1 ? " other expiry" : " other expiries") + " of " + c.t + " " + (c.r === "c" ? "calls" : "puts") + " also scored " + FALL_RULE.flagAt + " or more, " + (c.oxf === 1 ? "at least " : "") + moreMoney[i] + " of premium."] : null);
  want(cm.length > 0 && cm.some((x) => x) && cm.some((x) => !x) && cm.every((x, i) => { const m = listed[i] && moreWant(listed[i], i); return !listed[i] ? false : m === null ? x === null : x && x[0] === m[0] && x[1] === m[1] && x[2].includes(m[1]); }), "more");
  const cp = await page.evaluate(() => [...document.querySelectorAll("dialog.wf-every .lx-tb .lx-tr")].map((b) => { const c = b.querySelector(".wf-sw.is-peer"); return [c ? c.textContent : null, c ? c.title : null, b.querySelector(".lx-go").getAttribute("aria-label")]; }));
  want(cp.length > 0 && cp.some((x, i) => listed[i] && listed[i].pf > 0) && cp.some((x, i) => listed[i] && listed[i].pf === 0 && peersSaid(listed[i])) && cp.some((x, i) => listed[i] && listed[i].pf === 0 && listed[i].pk > 0 && !peersSaid(listed[i])) && cp.every((x, i) => {
    const c = listed[i];
    if (!c) return false;
    const said = peersSaid(c);
    const chip = said && c.pf > 0 ? (c.oxf === 1 ? "\u2265" : "") + c.pf + "/" + c.pk + " peers" : null;
    return x[0] === chip && (chip === null || x[1] === said) && (said ? x[2].includes(said) : !/move most with/.test(x[2]));
  }), "peers");
  const reachOfRow = (c) => (Number.isFinite(c.z) ? (c.z > 0 && fixedHalfUp(c.z, 1) === "0.0" ? "<0.1" : fixedHalfUp(c.z, 1)) + "\u00d7" : "\u2014");
  want(cl.length > 0 && cl.some((x, i) => Number.isFinite(listed[i].z)) && cl.some((x, i) => !Number.isFinite(listed[i].z)) && cl.every((x, i) => x[1] === reachOfRow(listed[i])), "norms");
  await page.keyboard.press("Escape");
  const funnel = await page.evaluate(() => [...document.querySelectorAll("#wfFunnel .wf-fr")].map((r) => [r.querySelector(".wf-fl").textContent, r.querySelectorAll(".n")[0].textContent]));
  want(funnel.length === FALL_FUNNEL.length, "funnel");
  want(funnel.reduce((s, [, x]) => s + Number(x.replaceAll(",", "")), 0) === read_, "funnel");
  want(FALL_FUNNEL.every((k, i) => funnel[i] && Number(funnel[i][1].replaceAll(",", "")) === fun[k]), "funnel");
  await tap("#wfView .ui-seg-i:nth-of-type(2)");
  await W.settle(page);

  want(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#wfLevel .ui-seg-i")].map((b) => b.textContent))) === JSON.stringify(["Flag " + FALL_RULE.flagAt + "+", "Strong " + FALL_RULE.strongAt + "+"]), "filters");
  await tap("#wfLevel .ui-seg-i:nth-of-type(2)");
  await W.settle(page);
  v = await read(page);
  want(v.rows.length > 0 && v.rows.every((r) => Number(r.s) >= FALL_RULE.strongAt), "filters");
  want(v.foot.includes("of " + flaggedRows.filter((r) => r.s >= FALL_RULE.strongAt).length), "filters");
  await tap("#wfLevel .ui-seg-i:nth-of-type(1)");
  await W.settle(page);
  v = await read(page);
  want(v.rows.length > 0 && v.rows.every((r) => Number(r.s) >= FALL_RULE.flagAt), "filters");
  await tap("#wfRight .ui-seg-i:nth-of-type(3)");
  await W.settle(page);
  v = await read(page);
  want(v.rows.length > 0 && v.rows.every((r) => r.side.includes("Put")), "filters");
  await tap("#wfRight .ui-seg-i:nth-of-type(1)");
  await W.settle(page);
  await fill("#wfFind", W.NAMES[6].toLowerCase());
  await page.waitForTimeout(150);
  v = await read(page);
  want(v.rows.length > 0 && v.rows.every((r) => r.t === W.NAMES[6]), "filters");
  await fill("#wfFind", "");
  await page.waitForTimeout(150);

  const tools = await page.evaluate(() => [...document.querySelectorAll(".wf-ibtn")].map((b) => [b.id, b.getAttribute("aria-label"), b.getAttribute("title")]));
  want(tools.length >= 1 && tools.every(([, name, title]) => !!name && title === name), "icons");
  await page.click("#wfInfoBtn");
  const lead = await page.evaluate(() => [...document.querySelectorAll("#wfInfoB p")].map((p) => p.textContent));
  want(lead[0].includes("from 0 to 100.") && lead[0].includes("Flag from " + FALL_RULE.flagAt + ", strong from " + FALL_RULE.strongAt + ".") && lead[0].split(" ").length < 45 && !lead.slice(1).some((t) => t.includes("Flag from ")), "info");
  const parts = await page.evaluate(() => [...document.querySelectorAll("#wfInfoB > *")].map((e) => [e.tagName, e.textContent]));
  const after = (h) => { const i = parts.findIndex(([tag, t]) => tag === "H3" && t === h); return i >= 0 && parts[i + 1] && parts[i + 1][0] === "P" ? parts[i + 1][1] : ""; };
  const words = (t) => t.split(/\s+/).filter(Boolean).length;
  const plainLead = (t) => t.length > 0 && words(t) < 45 && !/[|\u00f7\u221a]|ln\(|beta|R squared|absolute deviation/.test(t);
  const infoText = parts.map(([, t]) => t).join(" ");
  want(plainLead(after("Against the name's own past")) && plainLead(after("The record")), "info");
  want(parts.filter(([tag]) => tag === "P").every(([, t]) => words(t) <= 100), "info");
  want(["1.4826", "nine in ten", "clustered by session", "beta"].every((k) => infoText.includes(k)), "info");
  await page.keyboard.press("Escape");
  want(await tap(`#wfList .wf-rb[data-id="known-1"]`), "detail");
  await page.waitForTimeout(150);
  const comps = await page.evaluate(() => [...document.querySelectorAll("#wfDetail .wf-comp")].map((c) => [c.querySelector(".wf-ch").textContent, c.querySelector(".wf-cw").textContent, c.querySelector(".wf-cv").textContent]));
  const known = w.rows.find((r) => r.id === "known-1");
  const ws = Object.values(FALL_RULE.weights).map((x) => Math.round(x * 100));
  const present = ws.reduce((s, x, i) => s + (Number.isFinite(known.c[i]) ? x : 0), 0);
  want(comps.length === 5 && comps.every(([, wt, val], i) => (known.c[i] === null ? wt === "out" && val === "—" : wt === Math.round((100 * ws[i]) / present) + "%" && val === String(known.c[i]))), "detail");
  const askSel = () => page.evaluate(() => ({ sel: document.body.getAttribute("data-ask-sel"), label: document.body.getAttribute("data-ask-sel-label") }));
  const askLabel = (r) => page.evaluate((x) => x.t + " " + (x.r === "c" ? "calls" : "puts") + " · " + window.FlowsUI.F.day(x.e), r);
  const ks = await askSel();
  want(typeof known.ck === "string" && ks.sel === known.ck && ks.label === await askLabel(known), "asksel");
  const factsOf = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#wfDetail .wf-fact")].map((f) => { const k = f.querySelector("i").textContent; return [k, f.textContent.slice(k.length + 1)]; })));
  const reachText = (z) => fixedHalfUp(z, 1) + " typical moves";
  const gapText = (g) => (g < 0 ? "\u2212" : "+") + fixedHalfUp(Math.abs(g), 1) + " pts";
  const fk = await factsOf();
  want(Number.isFinite(known.z) && known.z > 0 && fk["Distance"] === reachText(known.z) && Number.isFinite(known.ivg) && fk["IV vs 30-day"] === gapText(known.ivg) && Number.isFinite(known.ivp) && fk["IV percentile"] === String(known.ivp), "norms");
  const notes = await page.evaluate(() => ({ html: document.getElementById("wfDetail").innerHTML, text: document.getElementById("wfDetail").textContent }));
  want(notes.text.includes("<b>Bold</b> claim & more") && !/<b>Bold<\/b>/.test(notes.html), "text");
  const kc = w.meta.clusters.find((c) => c.ck === known.ck);
  const kMoney = kc ? await page.evaluate((v) => window.FlowsUI.F.money(v / 100), kc.oxp) : null;
  const kMore = kc && kc.ox === 0 ? "No other expiry of " + kc.t + " calls has scored " + FALL_RULE.flagAt + " or more." : kc ? kc.ox + (kc.ox === 1 ? " other expiry" : " other expiries") + " of " + kc.t + " calls also scored " + FALL_RULE.flagAt + " or more, " + kMoney + " of premium." : null;
  want(kc && kc.oxf === 0 && (await detailText(page)).some((t) => t.startsWith("Cluster: ") && t.includes(" TRT. " + kMore)), "more");
  const kPeers = kc ? peersSaid(kc) : null;
  want(kc && kPeers && (await detailText(page)).some((t) => t.startsWith("Cluster: ") && t.endsWith(" TRT. " + kMore + " " + kPeers)), "peers");
  want(kc && newsLate(kc) !== null && (await detailText(page)).some((t) => t.endsWith(" It came " + newsLate(kc) + " min after the cluster turned strong.")), "news");
  const kf = await fdaChip(page, "known-1");
  want(kf.chip === "FDA" && kf.title === FDA_WITHIN && kf.label.includes("an FDA catalyst dated within its life") && (await detailText(page)).includes(FDA_WITHIN), "fda");

  await page.mouse.move(2, 2);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.waitForTimeout(100);
  R.now = LATE + 2000;
  const fresh = W.printOf({ id: "late-1", t: W.NAMES[2], at: LATE + 1600, right: "p", strike: 80, spot: 100, oi: 200, size: 2400, price: 1.5, vol: 3000, dte: 16, delta: -0.4, sweep: true, bid: 1.4, ask: 1.5, iv: 0.5, tags: ["ask_side", "bearish"] });
  const added = w.book.add(fresh);
  ok(added.row && flagged(added.row), "the late print is flagged by the rule");
  const hostile = { ...wnotes[0], ck: added.row.ck, t: added.row.t, r: added.row.r, e: added.row.e, at: LATE + 600000, by: "rule", text: "<b>Bold</b> note on " + added.row.t + ".", model: null };
  R.send(R.delta([added.row], withNote({ ...w.book.meta(), notes: wnotes }, hostile)));
  await page.waitForTimeout(500);
  v = await read(page);
  want(v.rows[0] && v.rows[0].id === "late-1" && v.rows[0].isNew, "arrival");
  const said = await page.evaluate(() => ({ status: document.getElementById("wfStatus").textContent, html: document.getElementById("wfNotes").innerHTML, first: (document.querySelector("#wfNotes .wf-nnt") || {}).textContent || "" }));
  want(said.status.startsWith("Neuron note on " + added.row.t), "announce");
  want(said.first === hostile.text && !/<b>Bold<\/b>/.test(said.html), "text");
  want(v.lag === "0.4 s", "lag");
  const lagTile = (await tiles(page)).wfLag;
  want(lagTile.hidden === null && lagTile.text === "0.4 s" && lagTile.title.startsWith("Median over the last "), "dash");
  if (await tap(`#wfList .wf-rb[data-id="late-1"]`)) {
    await page.waitForTimeout(150);
    const ls = await askSel();
    want(ls.sel === added.row.ck && ls.label === await askLabel(added.row) && ls.sel !== ks.sel, "asksel");
    const fb = await factsOf();
    const why = await page.evaluate(() => [...document.querySelectorAll("#wfDetail .wf-fact")].filter((f) => f.textContent.endsWith("—") && f.title).map((f) => f.querySelector("i").textContent));
    const lf = await fdaChip(page, "late-1");
    want(added.row.fd === 2 && lf.chip === "FDA" && lf.title === FDA_OVERLAP && lf.label.includes("an FDA window overlapping its life") && (await detailText(page)).includes(FDA_OVERLAP), "fda");
    want(added.row.z === null && added.row.ivp === null && fb["Distance"] === "—" && fb["IV vs 30-day"] === "—" && fb["IV percentile"] === "—" && ["Distance", "IV vs 30-day", "IV percentile"].every((k) => why.includes(k)), "norms");
  } else want(false, "norms");
  await page.evaluate(() => { const el = document.getElementById("wfDetail").firstElementChild; if (el) el.dataset.kept = "1"; });

  want(!(await page.$("#wfFreeze")), "freeze");
  await page.hover("#wfList", { timeout: 6000 }).catch(() => want(false, "freeze"));
  const stood = await page.evaluate(() => { const r = document.querySelector("#wfList .wf-r"); return r ? r.getBoundingClientRect().top : NaN; });
  const floor = await page.evaluate(() => document.getElementById("wfList").getBoundingClientRect().bottom);
  R.now = LATE + 5000;
  const frozen = W.printOf({ id: "late-2", t: W.NAMES[3], at: LATE + 4500, right: "c", strike: 120, spot: 100, oi: 150, size: 2000, price: 0.9, vol: 2600, dte: 9, delta: 0.3, sweep: true, bid: 0.8, ask: 0.9, iv: 0.5 });
  const held = w.book.add(frozen);
  R.send(R.delta([held.row], w.book.meta()));
  await page.waitForTimeout(500);
  v = await read(page);
  want(v.rows[0] && v.rows[0].id === "late-1" && /1 new print/.test(v.held), "freeze");
  const notice = await page.evaluate(() => { const box = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : { top: NaN, right: NaN, bottom: NaN, left: NaN }; }, b = box("#wfResume"), seen = (q) => { const e = document.querySelector(q); return e ? getComputedStyle(e).visibility : null; }; return { top: b.top, right: b.right, list: box("#wfList").bottom, all: box("#wfFoot .wf-more").left, cols: seen("#wfMain .wf-cols"), foot: seen("#wfFoot"), said: seen("#wfFoot > span") }; });
  want(v.rows[0] && Math.abs(v.rows[0].top - stood) < 0.5 && Math.abs(notice.list - floor) < 0.5 && notice.top >= notice.list - 0.5 && notice.right <= notice.all + 0.5 && notice.cols === "visible" && notice.foot === "visible" && notice.said === "hidden", "stands");
  await page.hover("#wfResume", { timeout: 2500 }).catch(() => want(false, "reach"));
  await page.waitForTimeout(400);
  v = await read(page);
  want(v.rows[0] && v.rows[0].id === "late-1" && / print · Show$/.test(v.held), "reach");
  await page.click("#wfResume", { timeout: 2500 }).catch(() => want(false, "reach"));
  await page.waitForTimeout(100);
  v = await read(page);
  want(v.rows[0] && v.rows[0].id === "late-2" && !v.held, "reach");
  await page.mouse.move(2, 2);
  await page.waitForTimeout(300);
  v = await read(page);
  want(v.rows[0] && v.rows[0].id === "late-2" && !v.held, "freeze");
  want(await page.evaluate(() => ["#wfFoot", "#wfFoot > span"].every((q) => { const e = document.querySelector(q); return Boolean(e) && getComputedStyle(e).visibility === "visible"; })), "stands");
  want(await page.evaluate(() => { const el = document.getElementById("wfDetail").firstElementChild; return !!el && el.dataset.kept === "1"; }), "still");
  const cf2 = await fdaChip(page, "late-2");
  want(held.row && held.row.fd === 0 && cf2.row && cf2.chip === null && !/FDA/.test(cf2.label), "fda");
  try { await page.focus(`#wfList .wf-rb[data-id="late-2"]`, { timeout: 2500 }); await page.keyboard.press("ArrowDown"); } catch { want(false, "keys"); }
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.dataset.id);
  want(focused === "late-1", "keys");
  let nth = 0;
  const arrive = async () => {
    nth += 1;
    R.now = LATE + 5000 + nth * 1000;
    const id = "more-" + nth, extra = w.book.add(W.printOf({ id, t: W.NAMES[[1, 2, 3, 5, 6, 7][nth % 6]], at: R.now - 500, right: "c", strike: 120 + nth, spot: 100, oi: 150, size: 2000, price: 0.9, vol: 2600, dte: 9, delta: 0.3, sweep: true, bid: 0.8, ask: 0.9, iv: 0.5 }));
    want(extra.row && extra.row.s >= FALL_RULE.flagAt, "arrival");
    R.send(R.delta([extra.row], w.book.meta()));
    await page.waitForTimeout(450);
    return id;
  };
  const top = async () => { v = await read(page); return v.rows[0] ? v.rows[0].id : null; };
  const over = (sel) => page.hover(sel, { timeout: 2500 }).then(() => true, () => false);
  const away = async () => { await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await page.mouse.move(2, 2); await page.waitForTimeout(450); };
  await away();
  await over("#wfList");
  const gone = await arrive();
  want((await top()) !== gone && /new print/.test(v.held), "leave");
  await away();
  want((await top()) === gone && !v.held, "leave");
  await over("#wfList");
  const graced = await arrive(), title = await page.evaluate(() => { const b = document.querySelector("#wfMain .wf-ph h2").getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  await page.mouse.move(title.x, title.y);
  await page.waitForTimeout(60);
  await over("#wfResume");
  await page.waitForTimeout(400);
  want((await top()) !== graced && /new print/.test(v.held), "grace");
  await away();
  await over("#wfList");
  const onFoot = await arrive();
  want(await over("#wfFoot .wf-more"), "foot");
  await page.waitForTimeout(450);
  want((await top()) !== onFoot && /new print/.test(v.held), "foot");
  await away();
  const kept = await page.evaluate(() => { window.__all = document.querySelector("#wfFoot .wf-more"); return window.__all ? window.__all.textContent : null; });
  await arrive();
  want(kept !== null && await page.evaluate((was) => window.__all === document.querySelector("#wfFoot .wf-more") && window.__all.textContent !== was, kept), "footer");
  await away();
  await over("#wfList");
  const inAll = await arrive();
  await page.click("#wfFoot .wf-more", { timeout: 2500 }).catch(() => want(false, "all"));
  want(await page.waitForSelector(`dialog.wf-all[open] [data-id="${inAll}"]`, { timeout: 2500 }).then(() => true, () => false), "all");
  await page.keyboard.press("Escape");
  await away();
  await page.focus('#wfList .wf-rb[tabindex="0"]', { timeout: 2500 }).catch(() => want(false, "keyboard"));
  const typed = await arrive();
  want((await top()) !== typed && /new print/.test(v.held), "keyboard");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(100);
  want(await page.evaluate(() => document.activeElement && document.activeElement.id) === "wfResume", "keyboard");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  want((await top()) === typed && !v.held && await page.evaluate((id) => !!document.activeElement && document.activeElement.dataset.id === id, typed), "keyboard");
  const again = await arrive();
  want((await top()) === typed && /new print/.test(v.held), "keyboard");
  await page.focus("#wfFind", { timeout: 2500 }).catch(() => want(false, "keyboard"));
  await page.waitForTimeout(200);
  want((await top()) === again && !v.held, "keyboard");
  await away();
  await page.setViewportSize({ width: 480, height: 800 });
  await page.waitForTimeout(500);
  await over("#wfList .wf-rb");
  await arrive();
  const low = await page.evaluate(() => {
    const box = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : { top: NaN, right: NaN, bottom: NaN, left: NaN }; }, n = box("#wfResume"), all = box("#wfFoot .wf-more");
    return { shown: !document.getElementById("wfHeld").hidden, below: n.top >= box("#wfList").bottom - 0.5, beside: n.right <= all.left + 0.5 || n.left >= all.right - 0.5 };
  });
  want(low.shown && low.below && low.beside, "low");
  want(R.errors.length === 0, "errors");
  await live.ctx.close();

  const closed = await W.openWaterfall(browser, { rows: [], meta: { ...w.meta, funnel: undefined, levels: undefined, clusters: [] }, state: "closed", served });
  await closed.page.waitForTimeout(800);
  v = await read(closed.page);
  want(/^Market closed/.test(v.stamp) && /market is closed/i.test(v.empty), "closed");
  want((await closed.page.evaluate(() => document.getElementById("wfDetail").textContent)) === v.empty, "closed");
  want((await tiles(closed.page)).wfRead.hidden === "No print read yet.", "dash");
  await closed.ctx.close();

  const quiet = await W.openWaterfall(browser, { rows: [], meta: w.meta, served });
  await quiet.page.waitForFunction(() => !document.getElementById("wfClusters").hidden && document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length > 0, null, { timeout: 8000 }).catch(() => want(false, "quiet"));
  try { await quiet.page.click("#wfView .ui-seg-i:nth-of-type(2)", { timeout: 9000 }); } catch { want(false, "quiet"); }
  await W.settle(quiet.page);
  v = await read(quiet.page);
  want(v.empty === "No print has scored " + FALL_RULE.flagAt + " yet. " + n(fun.pass) + " passed every gate.", "quiet");
  want((await quiet.page.evaluate(() => document.getElementById("wfDetail").textContent)) === v.empty, "quiet");
  const qt = await tiles(quiet.page);
  const LAGWHY = "Timed only on prints that arrive while this page is open.";
  want(qt.wfRead.hidden === null && /^[\d,]+$/.test(qt.wfRead.text) && qt.wfRead.title !== "" && qt.wfLag.text === "\u2014 " + LAGWHY && qt.wfLag.title === LAGWHY && qt.wfLag.hidden === LAGWHY, "dash");
  await quiet.ctx.close();

  const off = await W.openWaterfall(browser, { rail: true, served });
  await off.page.waitForTimeout(1500);
  v = await read(off.page);
  want(/not open to this account/.test(v.empty), "off");
  want((await off.page.evaluate(() => document.getElementById("wfDetail").textContent)) === v.empty, "off");
  want(dashesSay(await tiles(off.page), "The live rail is not open to this account."), "dash");
  await off.ctx.close();

  const linked = await W.openWaterfall(browser, { rows: w.rows, meta: w.meta, served, hash: "#ck=" + encodeURIComponent(known.ck) });
  await linked.page.waitForFunction(() => document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length > 0, null, { timeout: 15000 }).catch(() => {});
  await linked.page.waitForTimeout(300);
  const card = () => linked.page.evaluate(() => ({ title: document.getElementById("wfCardT").textContent, ask: document.body.getAttribute("data-ask-sel"), prints: !document.getElementById("wfPrints").hidden, names: [...document.querySelectorAll("#wfList .wf-r .wf-t")].map((n) => n.textContent), sides: [...document.querySelectorAll("#wfList .wf-r .wf-side")].map((n) => n.textContent), sel: (document.querySelector("#wfList .wf-r.is-sel") || { dataset: {} }).dataset.id || null }));
  let lk = await card();
  want(lk.title === known.t + " calls" && lk.ask === known.ck && !lk.prints, "link");
  try { await linked.page.click("#wfCardH .wf-go button", { timeout: 9000 }); } catch { want(false, "link"); }
  await W.settle(linked.page);
  lk = await card();
  const members = new Set(w.rows.filter((r) => r.ck === known.ck && r.s >= FALL_RULE.flagAt).map((r) => r.id));
  want(lk.prints && lk.names.length > 0 && lk.names.every((t) => t === known.t) && lk.sides.every((x) => x.includes("Call")) && members.has(lk.sel), "link");
  await linked.ctx.close();

  const f = world(), pad = await W.openWaterfall(browser, { viewport: { width: 1024, height: 768 }, rows: f.rows, meta: f.meta, served, touch: true });
  await pad.page.waitForFunction(() => document.querySelectorAll("#wfList .wf-r").length > 0, null, { timeout: 15000 }).catch(() => {});
  await pad.page.waitForTimeout(300);
  const print = async (id, later) => {
    pad.R.now = LATE + later + 500;
    const add = f.book.add(W.printOf({ id, t: W.NAMES[3], at: LATE + later, right: "c", strike: 120, spot: 100, oi: 150, size: 2000, price: 0.9, vol: 2600, dte: 9, delta: 0.3, sweep: true, bid: 0.8, ask: 0.9, iv: 0.5 }));
    pad.R.send(pad.R.delta([add.row], f.book.meta()));
    await pad.page.waitForTimeout(500);
  };
  const seen = () => pad.page.evaluate(() => ({ top: (document.querySelector("#wfList .wf-rb") || { dataset: {} }).dataset.id, said: !document.getElementById("wfHeld").hidden }));
  const finger = await pad.page.evaluate(() => { document.getElementById("wfList").scrollIntoView({ block: "center", behavior: "instant" }); const r = document.querySelector("#wfList .wf-rb").getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height / 2 }; });
  const cdp = await pad.ctx.newCDPSession(pad.page);
  const stayed = (await seen()).top;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
  await print("touch-1", 1500);
  const under = await seen();
  want(under.top === stayed && !under.said, "finger");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await pad.page.waitForTimeout(500);
  want((await seen()).top === "touch-1", "tap");
  await print("touch-2", 2500);
  want((await seen()).top === "touch-2", "tap");
  want(pad.R.errors.length === 0, "errors");
  await pad.ctx.close();

  {
    const g = world(), desk = await W.openWaterfall(browser, { rows: g.rows, meta: g.meta, served, reduced: true });
    await desk.page.waitForFunction(() => document.querySelectorAll("#wfClusters .lx-tb .lx-tr").length > 0, null, { timeout: 15000 }).catch(() => {});
    const view = async (k) => { await desk.page.evaluate((i) => document.querySelector("#wfView .ui-seg-i:nth-of-type(" + i + ")").click(), k); await desk.page.waitForTimeout(300); };
    const footRest = async () => { await desk.page.mouse.move(2, 2); await desk.page.waitForTimeout(400); await desk.page.hover("#wfFoot"); };
    const arrive = async (id, later) => {
      desk.R.now = LATE + later + 500;
      const add = g.book.add(W.printOf({ id, t: W.NAMES[3], at: LATE + later, right: "c", strike: 120, spot: 100, oi: 150, size: 2000, price: 0.9, vol: 2600, dte: 9, delta: 0.3, sweep: true, bid: 0.8, ask: 0.9, iv: 0.5 }));
      desk.R.send(desk.R.delta([add.row], g.book.meta()));
      await desk.page.waitForTimeout(500);
    };
    const shown = () => desk.page.evaluate(() => ({ top: (document.querySelector("#wfList .wf-rb") || { dataset: {} }).dataset.id, said: !document.getElementById("wfHeld").hidden }));
    await view(1);
    await footRest();
    await arrive("view-1", 1500);
    await view(2);
    const after = await shown();
    want(after.top === "view-1" && !after.said, "view");
    await footRest();
    await arrive("view-2", 2500);
    const held = await shown();
    await view(1);
    want(held.said && held.top === "view-1" && !(await shown()).said, "view");
    await desk.ctx.close();
  }
  return bad;
}

const PLANTS = [
  { id: "oldest-first", why: "order", t: [["    return rows.filter((r) => keep(r, S.filter));", "    return rows.filter((r) => keep(r, S.filter)).reverse();"]] },
  { id: "detail-keeps-the-instruction", why: "closed", t: [["empty.hidden ? \"Choose a print", "true ? \"Choose a print"]] },
  { id: "flag-line-moved", why: "showing", t: [["  const FLAG_AT = 55;", "  const FLAG_AT = 60;"]] },
  { id: "all-passed-option-kept", why: "filters", t: [["[\"Flag \" + FLAG_AT + \"+\", \"Strong \" + STRONG_AT + \"+\"], 0, (i) => { S.filter.level = [\"flag\", \"strong\"][i];", "[\"All passed\", \"Flag \" + FLAG_AT + \"+\", \"Strong \" + STRONG_AT + \"+\"], 0, (i) => { S.filter.level = [\"flag\", \"flag\", \"strong\"][i];"]] },
  { id: "empty-line-denies-the-gates", why: "quiet", t: [["return n ? \"No print has scored \"", "return false ? \"No print has scored \""]] },
  { id: "scale-after-the-formulas", why: "info", t: [["scaled up.\"),", "scaled up. Flag from \" + FLAG_AT + \", strong from \" + STRONG_AT + \".\"),"], ["It scores each print that passes every gate from 0 to 100. Flag from \" + FLAG_AT + \", strong from \" + STRONG_AT + \". ", ""]] },
  { id: "strong-line-moved", why: "filters", t: [["  const STRONG_AT = 70;", "  const STRONG_AT = 75;"]] },
  { id: "weights-not-rescaled", why: "segments", t: [["points: v === null || !(wsum > 0) ? null : (w * v) / wsum };", "points: v === null || !(wsum > 0) ? null : (w * v) / 100 };"]] },
  { id: "rows-past-the-panel", why: "fit", t: [["const room = Math.max(1, Math.floor((list.clientHeight + 0.5) / rowHeight(list, \"--wf-row\", 40)));", "const room = Math.max(1, Math.ceil(list.clientHeight / rowHeight(list, \"--wf-row\", 40)) + 1);"]] },
  { id: "detail-rebuilt-on-every-delta", why: "still", t: [["    const key = \"p\" + JSON.stringify(", "    const key = \"p\" + Math.random() + JSON.stringify("]] },
  { id: "freeze-ignored", why: "freeze", t: [["    if (on && !S.held) { S.held = S.data; S.arrived = 0; }", "    if (false) { S.held = S.data; S.arrived = 0; }"]] },
  { id: "notice-out-of-reach", why: "reach", t: [["const reach = [list, heldBox, foot];", "const reach = [list, foot];"]] },
  { id: "footer-releases", why: "foot", t: [["const reach = [list, heldBox, foot];", "const reach = [list, heldBox];"]] },
  { id: "pointer-never-released", why: "leave", t: [["lapse = setTimeout(release, REACH_MS); });", "});"]] },
  { id: "no-grace-between", why: "grace", t: [["REACH_MS = 180;", "REACH_MS = 0;"]] },
  { id: "footer-rebuilt-every-time", why: "footer", t: [["    if (kids.length !== foot.childElementCount || kids.some((k, i) => foot.children[i] !== k)) foot.replaceChildren(...kids);", "    foot.replaceChildren(...kids.map((k) => k.cloneNode(true)));"]] },
  { id: "focus-lost-after-show", why: "keyboard", t: [["      if (first) { first.focus(); roving(); }\n", ""]] },
  { id: "focus-never-holds", why: "keyboard", t: [["      node.addEventListener(\"focusin\", (e) => { if (e.target.matches(\":focus-visible\")) enter(e); });\n", ""]] },
  { id: "focus-never-lets-go", why: "keyboard", t: [["      node.addEventListener(\"focusout\", (e) => { if (!within(e.relatedTarget)) release(); });\n", ""]] },
  { id: "a-tap-that-holds-for-good", why: "tap", t: [["(e) => { if (e.target.matches(\":focus-visible\")) enter(e); });", "enter);"]] },
  { id: "a-finger-that-brings-up-the-notice", why: "finger", t: [["S.finger = e.pointerType === \"touch\";", "S.finger = false;"]] },
  { id: "all-built-from-the-held-rows", why: "all", t: [["for (const r of visibleRows(S.data)) ol.append(rowEl(r));", "for (const r of visibleRows()) ol.append(rowEl(r));"]] },
  { id: "notice-that-shows-nothing", why: "reach", t: [["      const keys = e.detail === 0;\n      release();\n", "      const keys = e.detail === 0;\n"]] },
  { id: "arrivals-unmarked", why: "arrival", t: [["        S.born.set(r.id, at);\n", ""]] },
  { id: "lag-reversed", why: "lag", t: [["S.lag.push(change.at - r.ts);", "S.lag.push(r.ts - change.at);"]] },
  { id: "side-filter-ignored", why: "filters", t: [["    if (f.right && row.r !== f.right) return false;\n", ""]] },
  { id: "sentence-counts-the-flagged", why: "sentence", t: [["b((made ? F.int(made) : \"no\")", "b((made ? F.int(lv.flag.n) : \"no\")"]] },
  { id: "every-cluster-lit", why: "lights", t: [["cascade: cascadeOf(src), clusters: src.clusters.filter((c) => c.s >= STRONG_AT), none })", "cascade: cascadeOf(src), clusters: src.clusters.slice(1).filter((c) => c.s >= STRONG_AT), none })"]] },
  { id: "funnel-gate-dropped", why: "funnel", t: [["    [\"duplicate\", \"Seen before\"],\n", ""]] },
  { id: "flagged-without-strong", why: "strip", t: [["{ n: lv.flag.n + lv.strong.n, pc: lv.flag.pc + lv.strong.pc }", "{ n: lv.flag.n, pc: lv.flag.pc }"]] },
  { id: "headline-as-markup", why: "text", t: [["const note = (t) => { const n = el(\"p\", \"\", t); n.title = t; return n; };", "const note = (t) => { const n = el(\"p\", \"\"); n.innerHTML = t; n.title = t; return n; };"]] },
  { id: "rail-off-silent", why: "off", t: [["railOff() ? \"The live rail is not open to this account.\" : ", ""]] },
  { id: "closed-read-as-live", why: "closed", t: [[": fr && fr.state === \"closed\" ? \"closed\"", ": fr && fr.state === \"closed\" ? \"live\""]] },
  { id: "notes-not-painted", why: "notes", t: [["    paintNotes(src);\n", ""]] },
  { id: "note-left-off-the-card", why: "notes", t: [["    const nn = seen;\n", "    const nn = null;\n"]] },
  { id: "notes-oldest-first", why: "notes", t: [["    return all.filter((n) => n && typeof n.ck === \"string\"", "    return all.slice().reverse().filter((n) => n && typeof n.ck === \"string\""]] },
  { id: "note-as-markup", why: "text", t: [["    b.append(h, el(\"span\", \"wf-nnt\", n.text));", "    const tt = el(\"span\", \"wf-nnt\"); tt.innerHTML = n.text; b.append(h, tt);"]] },
  { id: "new-note-silent", why: "announce", t: [["      if (S.primed) fresh.push(n);", "      if (false) fresh.push(n);"]] },
  { id: "rule-wording-called-model", why: "notes", t: [["const byText = (n) => (n.by === \"model\" ? \"Model wording\"", "const byText = (n) => (n.by !== \"never\" ? \"Model wording\""]] },
  { id: "link-ignored", why: "link", t: [["  S.want = hashCluster();\n  window.addEventListener", "  window.addEventListener"]] },
  { id: "distance-as-a-percent", why: "norms", t: [["  const movesOf = (z) => (finite(z) && z >= 0.05 ? F.px(z, 1) + \" typical moves\" : null);", "  const movesOf = (z) => (finite(z) && z >= 0.05 ? F.px(z * 100, 1) + \" typical moves\" : null);"]] },
  { id: "volatility-gap-unsigned", why: "norms", t: [["finite(row.ivg) ? F.signed(row.ivg, 1) + \" pts\" : null", "finite(row.ivg) ? F.px(Math.abs(row.ivg), 1) + \" pts\" : null"]] },
  { id: "norms-zero-for-a-name-without", why: "norms", t: [["factLine(\"Distance\", distanceOf(row.z),", "factLine(\"Distance\", distanceOf(row.z) || \"0.0 typical moves\","]] },
  { id: "percentile-left-off", why: "norms", t: [["finite(row.ivp) ? F.int(row.ivp) : null", "null"]] },
  { id: "cluster-reach-from-the-score", why: "norms", t: [["num(\"z\", \"Out\", 40, 6, (r) => r.z,", "num(\"z\", \"Out\", 40, 6, (r) => r.s / 10,"]] },
  { id: "news-chip-for-a-headline-before-strong", why: "news", t: [["return after && finite(c.ss) && after.ts > c.ss ? Math.max(0, Math.round((after.ts - c.ss) / 60000)) : null;", "return after ? Math.max(0, Math.round((after.ts - (finite(c.ss) ? Math.min(c.ss, after.ts) : after.ts)) / 60000)) : null;"]] },
  { id: "news-chip-left-off", why: "news", t: [["[fdaChip(c), newsChip(c), othersChip(c),", "[fdaChip(c), othersChip(c),"]] },
  { id: "news-minutes-from-the-first-print", why: "news", t: [["\" min after this cluster turned strong, \" + c.na.min", "\" min after this cluster turned strong, \" + late"]] },
  { id: "news-sentence-left-off-the-detail", why: "news", t: [["    return b + a + (late === null ? \"\" : \" It came \" + late + \" min after the cluster turned strong.\");", "    return b + a;"]] },
  { id: "fda-chip-for-a-clear-name", why: "fda", t: [["    if (x.fd === 1) return \"The FDA calendar dates", "    if (x.fd === 1 || x.fd === 0) return \"The FDA calendar dates"]] },
  { id: "fda-overlap-said-as-within", why: "fda", t: [["    if (x.fd === 2) return \"The FDA calendar's window", "    if (x.fd === 2) return \"The FDA calendar dates a drug catalyst for \" + x.t + \" within this expiry's life.\";\n    if (x.fd === 9) return \"The FDA calendar's window"]] },
  { id: "fda-left-off-the-detail", why: "fda", t: [["    if (fda) notes.append(note(fda));\n", ""]] },
  { id: "fda-left-off-the-cluster-rows", why: "fda", t: [["[fdaChip(c), newsChip(c),", "[newsChip(c),"]] },
  { id: "fda-days-unformatted", why: "fda", t: [["return w ? (w.length === 1 ? F.day(w[0]) : F.day(w[0]) + \" to \" + F.day(w[1])) : null;", "return w ? w.join(\" to \") : null;"]] },
  { id: "selection-not-marked-for-the-dock", why: "asksel", t: [["    markAsk(src, view);\n", ""]] },
  { id: "first-selection-marked-for-good", why: "asksel", t: [["    if (!b || ck === S.asked) return;", "    if (!b || S.asked !== null) return;"]] },
  { id: "other-expiries-chip-left-off", why: "more", t: [["newsChip(c), othersChip(c), peersChip(c)", "newsChip(c), peersChip(c)"]] },
  { id: "other-expiries-floor-unsaid-on-the-page", why: "more", t: [["    const floor = c.oxf === 1 ? \"at least \" : \"\";", "    const floor = \"\";"]] },
  { id: "peers-chip-on-a-cluster-none-of-whose-peers-is-flagged", why: "peers", t: [["    if (!said || !(c.pf > 0)) return null;", "    if (!said) return null;"]] },
  { id: "peers-chip-left-off", why: "peers", t: [["othersChip(c), peersChip(c), againChip(c)]", "othersChip(c), againChip(c)]"]] },
  { id: "peers-floor-unsaid-on-the-page", why: "peers", t: [["    return (c.oxf === 1 ? \"At least \" : \"\") + F.int(c.pf)", "    return F.int(c.pf)"]] },
  { id: "none-said-from-a-full-book-on-the-page", why: "peers", t: [["    if (c.pf === 0) return c.oxf === 1 ? null : c.pk === 1", "    if (c.pf === 0) return c.pk === 1"]] },
  { id: "peers-left-off-the-detail", why: "peers", t: [[" + (othersText(c) ? \" \" + othersText(c) : \"\") + (peersText(c) ? \" \" + peersText(c) : \"\")));", " + (othersText(c) ? \" \" + othersText(c) : \"\")));"]] },
  { id: "other-expiries-left-off-the-detail", why: "more", t: [[" + \" TRT.\" + (othersText(c) ? \" \" + othersText(c) : \"\") + (peersText(c)", " + \" TRT.\" + (peersText(c)"]] },
  { id: "other-expiries-premium-in-cents", why: "more", t: [["floor + moneyOf(c.oxp) + \" of premium.\"", "floor + F.int(c.oxp) + \" of premium.\""]] },
  { id: "info-formulas-first", why: "info", t: [["p(\"Each print is set against the name's nightly record. The score does not use it. Distance says", "p(\"|ln(strike \u00f7 spot)| \u00f7 (typical daily move \u00d7 \u221asessions). Distance says"]] },
  { id: "info-record-one-block", why: "info", t: [["p(\"The record shows what the stock did after each strong cluster. A move counts when it went the way the buyers bet: up for calls bought, down for puts bought. It is read at that session's close, the next close and the fifth.\"),\n        ", ""]] },
  { id: "info-convention-dropped", why: "info", t: [["R squared held at nine in ten at most", "R squared held at its cap"]] },
  { id: "strip-reason-fixed", why: "dash", t: [["e.title = dash ? why : title || \"\"; };", "e.title = dash ? \"Not read yet\" : title || \"\"; };"]] },
  { id: "strip-reason-hover-only", why: "dash", t: [["if (dash) e.append(el(\"span\", \"visually-hidden\", \" \" + why)); ", ""]] },
  { id: "strip-lag-reason-dropped", why: "dash", t: [["d ? \"Timed only on prints that arrive while this page is open.\" : waiting());", "undefined);"]] },
  { id: "keys-dead", why: "keys", t: [["      if (e.key !== \"ArrowDown\" && e.key !== \"ArrowUp\" && e.key !== \"Home\" && e.key !== \"End\") return;", "      return;"]] },
  { id: "pointer-on-the-footer-holds-the-prints-from-the-clusters-view", why: "view", t: [["    const enter = (e) => { if (prints.hidden) return; ", "    const enter = (e) => { "]] },
  { id: "held-notice-shown-over-the-clusters", why: "view", t: [["!S.arrived || prints.hidden;", "!S.arrived;"]] },
];

const only = process.env.WF_PLANT ? new RegExp(process.env.WF_PLANT) : null;
const mine = PLANTS.filter((p, k) => k % PART.n === PART.i - 1 && (!only || only.test(p.id)));
const still = (page) => page.evaluate(() => Promise.all(document.getAnimations({ subtree: true }).filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

const cardFaults = async (page) => [...dialogFaults(await page.evaluate(dialogRead)), ...(await page.evaluate(() => [...document.querySelectorAll("#wfCardH *")].filter((e) => getComputedStyle(e).overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1).map((e) => "ITS HEAD CUTS " + e.textContent)))];

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
try {
  if (!only) eq(await battery(browser), [], "THE SHIPPED PAGE passes every probe: order, fit, count, segments, levels, premium, side, strip, notes, funnel, filters, detail, text, fda, news, arrival, announce, lag, freeze, stands, reach, keys, leave, grace, foot, footer, all, keyboard, low, closed, off, link, finger, tap and view");

  for (const [width, height] of PART.i === 1 && !only ? [[1440, 820], [1024, 768], [390, 844], [320, 640]] : []) {
    const w = world();
    const o = await W.openWaterfall(browser, { viewport: { width, height }, rows: w.rows, meta: w.meta });
    await o.page.waitForFunction(() => document.querySelectorAll("#wfList .wf-r").length > 0, null, { timeout: 15000 });
    await o.page.waitForTimeout(400);
    const a = await o.page.evaluate(audit, null);
    eq(a.h1, 1, `one heading at ${width}x${height}`);
    ok(a.sw <= a.iw + 1, `nothing runs sideways at ${width}x${height} (${a.sw} in ${a.iw})`);
    if (width >= 1200) ok(a.sh <= a.ih + 1, `no page scroll at ${width}x${height} (${a.sh} in ${a.ih})`);
    eq(a.clipped, [], `nothing cut at ${width}x${height}`);
    eq(a.small, [], `no target under 24 px at ${width}x${height}`);
    const tall = await o.page.evaluate(() => { const h = document.getElementById("wfScene"), r = h.getBoundingClientRect(); return { tall: h.dataset.tall, gates: h.querySelectorAll(".wf-n").length, seen: r.height > 200, out: [...h.querySelectorAll("text")].filter((t) => { const q = t.getBoundingClientRect(); return q.left < r.left - 0.5 || q.right > r.right + 0.5 || q.bottom > r.bottom + 0.5; }).map((t) => t.textContent) }; });
    eq([tall.tall, tall.gates, tall.seen, tall.out], [width < 900 ? "1" : "0", 11, true, []], `eleven gates are drawn inside the picture, falling down the screen on a phone, at ${width}x${height}`);
    if (width < 900) {
      await o.page.click("#wfList .wf-rb");
      await o.page.waitForSelector("#wfCardDlg[open] .wf-comp", { timeout: 4000 });
      await still(o.page);
      const card = await o.page.evaluate(() => { const r = document.getElementById("wfCardDlg").getBoundingClientRect(); return { inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 && Math.abs(r.bottom - innerHeight) < 1.5, comps: document.querySelectorAll("#wfCardDlg .wf-comp").length }; });
      eq(card, { inside: true, comps: 5 }, `a tap on a print opens its card from the bottom at ${width}x${height}`);
      eq(await cardFaults(o.page), [], `its title stands on the line of its cross and nothing beside it is cut at ${width}x${height}`);
      await o.page.click("#wfCardX");
      ok(await o.page.waitForFunction(() => document.getElementById("wfCard").parentElement.id === "wf", null, { timeout: 4000 }).then(() => true, () => false), "and closing it puts the card back");
    }
    eq(o.R.errors, [], `no page error at ${width}x${height}`);
    await o.ctx.close();
  }

  if (PART.i === 1 && !only) {
    const css = fs.readFileSync(path.join(W.ROOT, "assets/css/flows-waterfall.css"), "utf8"), rule = "#wfCardIn > .wf-card { display: flex; padding: 0;", w = world();
    ok(css.split(rule).length === 2, "the planted sheet changes one rule");
    const o = await W.openWaterfall(browser, { viewport: { width: 390, height: 844 }, rows: w.rows, meta: w.meta, served: { "/assets/css/flows-waterfall.css": css.replace(rule, "#wfCardIn > .wf-card { display: flex;") } });
    await o.page.waitForFunction(() => document.querySelectorAll("#wfList .wf-r").length > 0, null, { timeout: 15000 });
    await o.page.click("#wfList .wf-rb");
    await o.page.waitForSelector("#wfCardDlg[open] .wf-comp", { timeout: 4000 });
    await still(o.page);
    ok((await cardFaults(o.page)).length > 0, "PLANTED: a card that keeps its own padding inside the sheet must fail");
    await o.ctx.close();
    const held = ".wf-held { position: absolute; z-index: 2; left: var(--d2-px, 14px); bottom: 10px; }", said = ".wf-main:has(> .wf-held:not([hidden])) > .wf-foot > span { visibility: hidden; }";
    ok(css.split(held).length === 2 && css.split(said).length === 2, "the planted sheets change the held notice");
    const sheet = (from, to) => battery(browser, { "/assets/css/flows-waterfall.css": css.replace(from, to) });
    ok((await sheet(held, ".wf-held { flex: none; }")).includes("stands"), "PLANTED: a held notice that takes height and pushes the list must fail");
    ok((await sheet(held, ".wf-held { position: absolute; z-index: 2; right: var(--d2-px, 14px); bottom: 10px; }")).includes("low"), "PLANTED: a held notice over the All button must fail");
    ok((await sheet(said, "")).includes("stands"), "PLANTED: a held notice written over the footer's words must fail");
  }

  if (PART.i === 1) {
    const w = world();
    const o = await W.openWaterfall(browser, { viewport: { width: 390, height: 844 }, rows: w.rows, meta: w.meta, touch: true });
    await o.page.waitForFunction(() => document.querySelectorAll("#wfList .wf-r").length > 0, null, { timeout: 15000 });
    const h = await o.page.evaluate(() => {
      const reach = (b) => { const a = getComputedStyle(b, "::after"); return Math.round(Math.max(b.getBoundingClientRect().height, a.content !== "none" && a.position === "absolute" && a.pointerEvents !== "none" ? parseFloat(a.height) || 0 : 0)); };
      return ["#wfView", "#wfLevel", "#wfRight"].map((s) => [...document.querySelectorAll(s + " .ui-seg-i")].map(reach));
    });
    ok(h.every((r) => r.length > 0 && r.every((x) => x >= 44)), "a coarse pointer: a finger reaches the view switch and the filters over 44 px (" + JSON.stringify(h) + ")");
    await o.ctx.close();
  }

  if (PART.i === 1) {
    const w = world();
    const o = await W.openWaterfall(browser, { rows: w.rows, meta: w.meta, reduced: true });
    await o.page.waitForTimeout(600);
    o.R.now = LATE + 2000;
    const add = w.book.add(W.printOf({ id: "late-r", t: W.NAMES[2], at: LATE + 1600, right: "p", strike: 80, spot: 100, oi: 200, size: 2400, price: 1.5, vol: 3000, dte: 16, delta: -0.4, sweep: true, bid: 1.4, ask: 1.5, tags: ["ask_side", "bearish"] }));
    o.R.send(o.R.delta([add.row], w.book.meta()));
    await o.page.waitForTimeout(400);
    const anim = await o.page.evaluate(() => document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest("#wfList")).length);
    eq(anim, 0, "under reduced motion an arriving print does not move");
    ok(await o.page.evaluate(() => document.querySelector('#wfList .wf-r[data-id="late-r"]').classList.contains("is-new")), "and it is still marked as new");
    await o.ctx.close();
  }

  const missed = [];
  for (const p of mine) {
    let body = SRC;
    for (const [a, b] of p.t) {
      assert.equal(body.split(a).length, 2, `planted ${p.id}: its anchor is in the page script exactly once`);
      body = body.replace(a, b);
    }
    const bad = await battery(browser, { [SERVED]: body }).catch((e) => ["threw: " + String(e && e.message).split("\n")[0]]);
    checks++;
    if (!bad.includes(p.why)) missed.push(`${p.id} slips past the ${p.why} probe (failed: ${bad.join(", ") || "none"})`);
  }
  eq(missed, [], "EVERY PLANTED WRONG BUILD is caught by its own probe");
} finally {
  await browser.close();
}

console.log(`✓ flows-waterfall-render${PART.n > 1 ? " part " + PART.i + "/" + PART.n : ""}: ${checks} checks — the Waterfall page in Chromium against a synthetic session scored by the real rule and played over a scripted rail: the page's lines, weights and gates equal to the rule's, newest first, rows fitted to the panel with none cut, every score bar's segments equal to its components rescaled over those present, levels, premiums and sides, the strip and the funnel conserved, the Neuron's notes newest first with their wording named, opening their cluster and its card, marked on the cluster rows, a new one announced and printed as text, the level, side and ticker filters, the detail's weights with a missing component left out, each print's distance in typical moves, its volatility against the name's 30-day and the IV percentile, with a dash and its reason for a name the nightly universe does not carry, the cluster rows' best strike, a hostile headline printed as text, an arriving print on top and marked, the lag behind the print, a pointer holding the list and counting arrivals, All listing them, a finger holding it without a notice and letting go after the tap, arrow keys, the closed and rail-off states, the eleven ledges of the cascade equal to the funnel's running remainder and the flagged and strong counts, a light for each strong cluster and no other, the answer sentence, one screen on a desk and nothing cut or sideways at four sizes, the phone's card from the bottom, reduced motion, and ${mine.length} of the ${PLANTS.length} planted wrong builds that each fail`);
