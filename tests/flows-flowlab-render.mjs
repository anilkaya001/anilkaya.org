import assert from "node:assert/strict";
import { FX, SESSION, CONTRACT, open, launch, until, settle, landed, memberBody, nightlyBodies } from "./lib/flowlab-world.mjs";
import { HttpError } from "../server/http.js";
import { HEADS, LABELS, NOTES, STATES } from "../shared/flows-flowlab-copy.js";

const W = FX.worlds.normal;
const SCENE_JS = "flows-lux-lab.js";
const tagged = (e, kind, extra = {}) => Object.assign(e, { cause: { kind, status: null, bytes: null, cap: null, ms: 7, ...extra } });
const status503 = () => tagged(Object.assign(new HttpError(502, "chain_upstream", "x"), { upstream: 503 }), "status", { status: 503 });
const tooBig = () => tagged(new HttpError(502, "chain_too_large", "x"), "too_large", { bytes: 2283112 });
const readOf = (cls, extra = {}) => ({ op: "strike-flow-intraday", class: cls, status: null, bytes: null, cap: 4194304, ms: 9, ...extra });
const trtHM = (ms) => { const d = new Date(ms + 3 * 3600000); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const FLOWLAB_JS = "flows-flowlab.js", FLOWLAB_CSS = "flows-flowlab.css";
const DRILL_JS = "flows-drill.js";

const CHECKS = {};
const ROWS = "#flScreenB .lx-tb .lx-tr[data-c]";
const rowsIn = (page) => until(page, () => !!document.querySelector("#flScreenB .lx-tb .lx-tr[data-c]"));

CHECKS["screen-order"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, width: 1920, height: 1080 });
  await rowsIn(s.page);
  const body = await memberBody("/api/flows/flowlab/screen?preset=premium", W);
  const rows = body.x.rows;
  const key = { "": (r) => r.premC, voi: (r) => r.ratios.voi, name: (r) => r.ratios.nameShare, ask: (r) => r.ratios.askLo, sweep: (r) => r.ratios.sweepShare, prem: (r) => r.premC };
  await settle(s.page, 400);
  for (const k of Object.keys(key)) {
    if (k) {
      const there = await s.page.evaluate((id) => { const b = document.querySelector('#flScreenB .lx-th [data-k="' + id + '"] button'); if (b) b.click(); return !!b; }, k);
      if (!there) { bad.push("the list has no " + k + " column to sort by"); continue; }
      await settle(s.page, 200);
      const said = await s.page.evaluate((id) => document.querySelector('#flScreenB .lx-th [data-k="' + id + '"]').getAttribute("aria-sort"), k);
      if (said !== "descending") bad.push(k + " is sorted " + said);
    }
    const got = await s.page.evaluate((q) => [...document.querySelectorAll(q)].map((r) => r.getAttribute("data-c")), ROWS);
    const have = rows.filter((r) => typeof key[k](r) === "number").sort((a, b) => key[k](b) - key[k](a) || b.premC - a.premC || (a.c < b.c ? -1 : 1));
    const lack = rows.filter((r) => typeof key[k](r) !== "number").sort((a, b) => b.premC - a.premC || (a.c < b.c ? -1 : 1));
    const want = have.concat(lack).map((r) => r.c);
    if (JSON.stringify(got) !== JSON.stringify(want)) bad.push("order by " + (k || "nothing pressed") + ": " + got.join() + " not " + want.join());
  }
  if (s.log.errors.length) bad.push("page errors " + s.log.errors[0]);
  await s.close();
  return bad;
};

CHECKS["ask-range"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate });
  await rowsIn(s.page);
  await settle(s.page, 300);
  const body = await memberBody("/api/flows/flowlab/screen?preset=premium", W);
  const got = await s.page.evaluate((q) => Object.fromEntries([...document.querySelectorAll(q)].map((r) => [r.getAttribute("data-c"), (r.querySelector('.lx-tc[data-k="ask"]') || {}).textContent || "none"])), ROWS);
  for (const r of body.x.rows) {
    const x = r.ratios;
    if (x.askLo === null || x.askHi === null) { if (got[r.c] !== "—") bad.push("unbounded ask of " + r.c + " printed as " + got[r.c]); continue; }
    const lo = Math.floor(Number((x.askLo * 100).toFixed(6)));
    const hi = Math.ceil(Number((x.askHi * 100).toFixed(6)));
    const want = lo === hi ? lo + "%" : lo + "–" + hi + "%";
    if (got[r.c] !== want) bad.push("ask range " + r.c + " " + got[r.c] + " not " + want);
  }
  await s.close();
  return bad;
};

CHECKS["null-ratio"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate });
  await rowsIn(s.page);
  await settle(s.page, 300);
  const body = await memberBody("/api/flows/flowlab/screen?preset=premium", W);
  const nulls = body.x.rows.filter((r) => r.ratios.voi === null).map((r) => r.c);
  if (!nulls.length) bad.push("fixture has no null ratio");
  const got = await s.page.evaluate((list) => list.map((c) => { const n = document.querySelector('#flScreenB .lx-tr[data-c="' + c + '"] .lx-tc[data-k="voi"]'); return n ? { t: n.textContent, title: n.title } : {}; }), nulls);
  got.forEach((q, i) => { if (q.t !== "—") bad.push("null ratio of " + nulls[i] + " printed as " + q.t); if (!q.title) bad.push("the dash of " + nulls[i] + " has no reason"); });
  await s.close();
  return bad;
};

CHECKS["failed-state"] = async (browser, mutate) => {
  const bad = [];
  const none = { "nightly:screen": { body: { status: "pending" } } };
  const s = await open(browser, { mutate, failing: ["screen"], responses: none });
  await until(s.page, () => !document.querySelector("#flScreenB .fl-wait"));
  await settle(s.page, 200);
  const r = await s.page.evaluate((q) => ({ chip: !!document.querySelector('#flScreenB .fl-state[data-code="failed"] .ds-st'), field: !!document.querySelector('#flScatterB .fl-state[data-code="failed"]'), rows: document.querySelectorAll(q).length, lead: document.getElementById("flSay").textContent }), ROWS);
  if (!r.chip || !r.field) bad.push("a failed read shows no state: " + JSON.stringify(r));
  if (r.rows) bad.push("a failed read still draws rows");
  if (r.lead !== STATES.failed) bad.push("the sentence of a failed read is " + r.lead);
  await s.close();
  return bad;
};

CHECKS["stored-screen"] = async (browser, mutate) => {
  const bad = [];
  const kept = (await nightlyBodies(W))["flowlab-screen"].presets.premium.rows;
  if (!kept || !kept.length) bad.push("fixture stores no screen");
  for (const [name, world, failing, word] of [["failed", W, ["screen"], STATES.failed], ["empty", W, [], "no rows"]]) {
    const s = await open(browser, { mutate, world, failing, responses: failing.length ? {} : { screen: { body: { why: "empty", asOf: "2026-10-23T19:45:00.000Z" } } } });
    await rowsIn(s.page);
    await until(s.page, () => !!document.querySelector('#flScreenB .fl-state-top[data-code="stored"]'), 20);
    const r = await s.page.evaluate((q) => ({ rows: document.querySelectorAll(q).length, top: (document.querySelector('#flScreenB .fl-state-top[data-code="stored"]') || {}).textContent || "", n: document.getElementById("flScreenS").textContent, field: document.querySelectorAll("#flField .fl-dot").length }), ROWS);
    if (r.rows !== kept.length || r.n !== String(kept.length)) bad.push(name + ": the stored screen has " + r.rows + " rows and says " + r.n + ", not " + kept.length);
    if (!r.top.includes("Oct 23") || !r.top.includes(word)) bad.push(name + ": stored rows do not say what they are and why: " + r.top);
    if (!r.field) bad.push(name + ": the field is empty over stored rows");
    await s.close();
  }
  return bad;
};

CHECKS["stored-late"] = async (browser, mutate) => {
  const bad = [];
  const kept = (await nightlyBodies(W))["flowlab-screen"].presets.premium.rows;
  let free = () => {};
  const held = new Promise((res) => { free = res; });
  const s = await open(browser, { mutate, failing: ["screen"], extraRoutes: async (route, u) => {
    if (u.pathname === "/api/flows/flowlab/screen") setTimeout(free, 200);
    if (u.search.includes("k=screen")) await held;
    return false;
  } });
  await rowsIn(s.page);
  const r = await s.page.evaluate((q) => ({ rows: document.querySelectorAll(q).length, top: (document.querySelector('#flScreenB .fl-state-top[data-code="stored"]') || {}).textContent || "" }), ROWS);
  if (r.rows !== kept.length || !r.top.includes("Oct 23")) bad.push("a stored list that arrives after the live read has failed is not drawn: " + JSON.stringify(r));
  await s.close();
  return bad;
};

CHECKS["hash"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate });
  await rowsIn(s.page);
  await s.page.evaluate(() => document.querySelector('.fl-tab[data-view="strikes"]').click());
  await settle(s.page, 200);
  const h = await s.page.evaluate(() => location.hash);
  if (!/view=strikes/.test(h)) bad.push("tab not written to the address: " + h);
  await s.close();
  for (const [view, on, t0] of [["strikes", "strikes", "SYX101"], ["greeks", "strikes", "SYX101"], ["ladders", "strikes", "SYX101"], ["relations", "screen", ""], ["groups", "groups", ""]]) {
    const t = await open(browser, { mutate, url: "/flows/flowlab/#view=" + view + (t0 ? "&t=" + t0 : "") });
    await until(t.page, () => !document.querySelector(".fl-panel[data-on] .fl-wait"));
    const v = await t.page.evaluate(() => ({ input: document.getElementById("flT").value, on: document.querySelector(".fl-panel[data-on]").getAttribute("data-view"), tab: document.querySelector('.fl-tab[aria-selected="true"]').getAttribute("data-view") }));
    if (v.input !== t0 || v.on !== on || v.tab !== on) bad.push("#view=" + view + " opens " + JSON.stringify(v));
    await t.close();
  }
  return bad;
};

CHECKS["drill-focus"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate });
  await rowsIn(s.page);
  await settle(s.page, 300);
  const second = await s.page.evaluate((q) => { const r = document.querySelectorAll(q)[1]; r.querySelector(".lx-go").focus(); return r.getAttribute("data-c"); }, ROWS);
  await s.page.keyboard.press("Enter");
  await settle(s.page, 200);
  const one = await s.page.evaluate((q) => ({ open: !!document.querySelector(".dr-sheet[open]"), on: [...document.querySelectorAll(q)].filter((r) => r.hasAttribute("data-on")).map((r) => r.getAttribute("data-c")), pick: document.getElementById("flPickT").textContent }), ROWS);
  if (one.open || one.on.join() !== second || !/^SYX202 Nov 13 45 call$/.test(one.pick)) bad.push("a first press does not choose the row: " + JSON.stringify(one));
  await s.page.evaluate((q) => document.querySelector(q + " .lx-go").focus(), ROWS);
  const first = await s.page.evaluate(() => document.activeElement.closest(".lx-tr").getAttribute("data-c"));
  await s.page.keyboard.press("Enter");
  await settle(s.page, 200);
  await s.page.keyboard.press("Enter");
  await until(s.page, () => !!document.querySelector(".dr-sheet[open] tbody tr"));
  const title = await s.page.evaluate(() => document.getElementById("drT").textContent);
  if (!/^SYX101 Nov 20 120 Call$/.test(title)) bad.push("sheet title " + title);
  const trap = await s.page.evaluate(() => document.querySelector(".dr-sheet").contains(document.activeElement));
  if (!trap) bad.push("focus not inside the sheet");
  await s.page.keyboard.press("Escape");
  await settle(s.page, 200);
  const back = await s.page.evaluate(() => ({ open: !!document.querySelector(".dr-sheet[open]"), c: (document.activeElement.closest(".lx-tr") || document.body).getAttribute("data-c") }));
  if (back.open) bad.push("Escape left the sheet open");
  if (back.c !== first) bad.push("focus did not return to " + first + ", it is on " + back.c);
  await s.page.click("#flPrints");
  if (!(await until(s.page, () => !!document.querySelector(".dr-sheet[open]"), 20))) bad.push("Prints does not open the chosen contract");
  await s.close();
  return bad;
};

CHECKS["drill-prints"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=screen&c=" + CONTRACT });
  await until(s.page, () => !!document.querySelector(".dr-sheet[open] tbody tr"));
  const core = await memberBody("/api/flows/flowlab/contract?c=" + CONTRACT, W);
  const list = core.x.prints.x.list;
  const got = await s.page.evaluate(() => [...document.querySelectorAll(".dr-sheet tbody tr")].map((r) => ({ canceled: r.classList.contains("is-canceled"), side: !!r.querySelector(".ds-sg"), t: r.cells[0].textContent })));
  if (got.length !== list.length) bad.push("print rows " + got.length + " not " + list.length);
  list.forEach((p, i) => {
    if (!got[i]) return;
    if (p.canceled && (!got[i].canceled || got[i].side)) bad.push("canceled print " + i + " shown as live " + JSON.stringify(got[i]));
    if (!p.canceled && !got[i].side) bad.push("live print " + i + " has no side");
  });
  if (!list.some((p) => p.canceled)) bad.push("fixture has no canceled print");
  await s.close();
  return bad;
};

CHECKS["drill-tabs"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=screen&c=" + CONTRACT });
  await until(s.page, () => !!document.querySelector(".dr-sheet[open] tbody tr"));
  await s.page.focus('.dr-sheet [data-view="prints"]');
  await s.page.keyboard.press("ArrowRight");
  await until(s.page, () => document.querySelector('.dr-sheet [data-view="minutes"]').getAttribute("aria-selected") === "true");
  await until(s.page, () => !!document.querySelector(".dr-sheet svg path.ln"));
  const sel = await s.page.evaluate(() => [...document.querySelectorAll(".dr-sheet [role=tab]")].filter((b) => b.getAttribute("aria-selected") === "true").length);
  if (sel !== 1) bad.push("selected tabs " + sel);
  for (const k of ["profile", "alerts", "structure", "routing"]) {
    await s.page.evaluate((t) => document.querySelector('.dr-sheet [data-view="' + t + '"]').click(), k);
    await until(s.page, () => !document.querySelector(".dr-sheet .fl-wait"));
    const txt = await s.page.evaluate(() => document.querySelector(".dr-b").textContent);
    if (!txt.trim()) bad.push(k + " tab is empty");
    if (/\bNaN\b|\bundefined\b|\bnull\b|\[object/.test(txt)) bad.push(k + " tab prints a raw value: " + txt.slice(0, 80));
  }
  await s.close();
  return bad;
};

CHECKS["screen-lean"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate });
  await rowsIn(s.page);
  await settle(s.page, 300);
  const body = await memberBody("/api/flows/flowlab/screen?preset=premium", W);
  const got = await s.page.evaluate((q) => Object.fromEntries([...document.querySelectorAll(q)].map((r) => { const c = r.querySelector('.lx-tc[data-k="ask"]'), m = c && c.querySelector("path.pt"); return [r.getAttribute("data-c"), { mark: m ? m.getAttribute("class") : "none", title: c ? c.title : "" }]; })), ROWS);
  const field = await s.page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#flField .fl-dot")].map((g) => [g.getAttribute("data-c"), g.firstElementChild.getAttribute("class")])));
  const undecided = body.x.rows.filter((r) => r.ratios.lean === 0);
  if (!undecided.length) bad.push("fixture has no undecided row");
  for (const r of body.x.rows) {
    const lean = r.ratios.lean, g = got[r.c] || {};
    const want = lean === null ? "none" : lean === 0 ? "pt hol" : lean === 1 ? "pt up" : "pt dn";
    const word = lean === null ? "" : lean === 0 ? STATES["lean-undecided"] : lean === 1 ? LABELS.up : LABELS.down;
    if (g.mark !== want) bad.push("lean of " + r.c + " drawn " + g.mark + " not " + want);
    if (!g.title || !g.title.startsWith(word)) bad.push("lean of " + r.c + " says " + g.title);
    const dot = lean === null ? "pt fl" : want;
    if (field[r.c] !== undefined && field[r.c] !== dot) bad.push("the field draws " + r.c + " as " + field[r.c] + " not " + dot);
  }
  if (!Object.keys(field).length) bad.push("the field draws nothing");
  await s.close();
  return bad;
};

CHECKS["field"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate });
  await rowsIn(s.page);
  await settle(s.page, 400);
  const rows = (await memberBody("/api/flows/flowlab/screen?preset=premium", W)).x.rows;
  const shown = rows.filter((r) => r.premC > 0 && (r.ratios.voi > 0 || (r.oi === 0 && r.vol > 0)));
  const at = await s.page.evaluate(() => { const box = document.getElementById("flField").getBoundingClientRect(); return { dots: Object.fromEntries([...document.querySelectorAll("#flField .fl-dot")].map((g) => { const b = g.getBoundingClientRect(); return [g.getAttribute("data-c"), { x: b.left + b.width / 2 - box.left, y: b.top + b.height / 2 - box.top }]; })), text: [...document.querySelectorAll("#flField svg text")].map((t) => t.textContent) }; });
  const under = await s.page.evaluate(() => { const box = (n) => n.getBoundingClientRect(), ticks = [...document.querySelectorAll("#flField svg text.lx-tx-3[x='0']")].map(box), tags = [...document.querySelectorAll("#flField .fl-tag")]; return { ticks: ticks.length, tags: tags.length, over: tags.filter((n) => { const b = box(n); return ticks.some((t) => b.left < t.right - 0.5 && t.left + 0.5 < b.right && b.top < t.bottom - 2 && t.top + 2 < b.bottom); }).map((n) => n.textContent) }; });
  if (!under.ticks || !under.tags || under.over.length) bad.push("the field names " + under.tags + " contracts over " + under.ticks + " figures, these on a figure: " + under.over.join("|"));
  if (Object.keys(at.dots).sort().join() !== shown.map((r) => r.c).sort().join()) bad.push("the field draws " + Object.keys(at.dots).join() + " not " + shown.map((r) => r.c).join());
  const near = (a, b) => Math.abs(a - b) <= 3;
  for (const a of shown) for (const b of shown) {
    const p = at.dots[a.c], q = at.dots[b.c];
    if (!p || !q || a === b) continue;
    if (a.premC > b.premC && !(p.y < q.y + 3)) bad.push(a.c + " has more premium than " + b.c + " and stands lower");
    if (a.ratios.voi !== null && b.ratios.voi !== null && a.ratios.voi > b.ratios.voi && !(p.x > q.x - 3)) bad.push(a.c + " turned over more than " + b.c + " and stands left of it");
    if (a.ratios.voi === null && b.ratios.voi !== null && !(p.x > q.x)) bad.push("a contract with nothing open stands among those with open interest");
  }
  const ratios = shown.filter((r) => r.ratios.voi !== null).sort((a, b) => a.ratios.voi - b.ratios.voi), [l, h] = [ratios[0], ratios[ratios.length - 1]], lg = Math.log10;
  for (const r of ratios) {
    const want = at.dots[l.c].x + ((lg(r.ratios.voi) - lg(l.ratios.voi)) / (lg(h.ratios.voi) - lg(l.ratios.voi))) * (at.dots[h.c].x - at.dots[l.c].x);
    if (!near(at.dots[r.c].x, want)) bad.push(r.c + " stands at " + at.dots[r.c].x + " not " + want + " on a logarithmic axis");
  }
  const prem = shown.slice().sort((a, b) => a.premC - b.premC), [low, top] = [prem[0], prem[prem.length - 1]];
  for (const r of prem) {
    const want = at.dots[low.c].y + ((lg(r.premC) - lg(low.premC)) / (lg(top.premC) - lg(low.premC))) * (at.dots[top.c].y - at.dots[low.c].y);
    if (!near(at.dots[r.c].y, want)) bad.push(r.c + " stands at the height " + at.dots[r.c].y + " not " + want + " by its premium");
  }
  const cents = (t) => { const m = /^\$([\d.]+)([KMB]?)$/.exec(t); return m ? Number(m[1]) * { "": 1, K: 1e3, M: 1e6, B: 1e9 }[m[2]] * 100 : null; };
  const lines = await s.page.evaluate(() => [...document.querySelectorAll("#flField svg text.lx-tx-3[x='0']")].map((t) => [t.textContent, Number(t.getAttribute("y")) + 4]));
  const axis = lines.map(([t, y]) => [cents(t), y]).filter(([v]) => v > 0).sort((a, b) => a[0] - b[0]), [foot, head] = [axis[0], axis[axis.length - 1]];
  if (axis.length < 2 || !(foot[1] - head[1] > 40)) bad.push("the field's axis has no two premiums to read a height by: " + JSON.stringify(lines));
  else for (const r of prem) {
    const want = foot[1] + ((lg(r.premC) - lg(foot[0])) / (lg(head[0]) - lg(foot[0]))) * (head[1] - foot[1]);
    if (!near(at.dots[r.c].y, want)) bad.push(r.c + " stands at the height " + at.dots[r.c].y.toFixed(1) + " where its axis has its premium at " + want.toFixed(1));
  }
  const past = rows.filter((r) => r.oi !== null && r.vol !== null && r.vol > r.oi).length;
  for (const want of [rows.length - past + " " + HEADS.within, past + " " + HEADS.past]) if (!at.text.includes(want)) bad.push("the field does not count " + want + ": " + at.text.join("|"));
  await s.page.focus("#flField");
  await s.page.keyboard.press("Home");
  const left = shown.slice().sort((a, b) => at.dots[a.c].x - at.dots[b.c].x)[0];
  const read = await s.page.evaluate(() => document.getElementById("flScatterS").textContent);
  if (!read.startsWith(left.t + " ") || !read.includes(String(left.k))) bad.push("Home reads " + read + " not " + left.c);
  await s.page.keyboard.press("Enter");
  await settle(s.page, 200);
  const pick = await s.page.evaluate(() => document.getElementById("flPickT").textContent);
  if (!pick.startsWith(left.t + " ") || !pick.includes(String(left.k))) bad.push("Enter on the field chooses " + pick);
  await s.page.evaluate(() => document.getElementById("flField").blur());
  await s.page.hover(ROWS + ":nth-child(2)");
  await settle(s.page, 100);
  const over = await s.page.evaluate((q) => { const r = document.querySelectorAll(q)[1]; return [document.getElementById("flScatterS").textContent, r.querySelector(".lx-tk").textContent]; }, ROWS);
  if (!over[0].startsWith(over[1] + " ")) bad.push("a row under the pointer is not read in the field: " + over[0]);
  if (s.log.errors.length) bad.push("page errors " + s.log.errors[0]);
  await s.close();
  return bad;
};

CHECKS["strike-cells"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=strikes&t=SYX101" });
  await until(s.page, () => !!document.querySelector("#flMap .fl-cells rect"));
  await settle(s.page, 300);
  const body = await memberBody("/api/flows/flowlab/name?t=SYX101&view=strikes", W);
  const map = body.x.map.x;
  let und = 0;
  let filled = 0;
  map.cells.forEach((line, i) => line.forEach((v, j) => { if (v === null || v === 0) return; if (map.decided[i][j]) filled++; else und++; }));
  const r = await s.page.evaluate(() => {
    const rects = [...document.querySelectorAll("#flMap .fl-cells rect")];
    return { und: rects.filter((q) => q.getAttribute("class") === "und" && !q.hasAttribute("fill")).length, filled: rects.filter((q) => q.hasAttribute("fill-opacity")).length, all: rects.length };
  });
  if (und === 0 || filled === 0) bad.push("fixture lacks decided or undecided cells");
  if (r.und !== und) bad.push("undecided cells drawn without colour " + r.und + " not " + und);
  if (r.filled !== filled) bad.push("coloured cells " + r.filled + " not " + filled);
  if (r.all !== und + filled) bad.push("the map draws " + r.all + " cells where " + (und + filled) + " have a reading");
  const note = await s.page.evaluate(() => document.getElementById("flStrikesN").textContent);
  if (!note.includes(NOTES.strikeCell) || !note.includes(NOTES.strikeMap)) bad.push("the map does not say what a cell holds: " + note);
  if (!note.includes(NOTES.strikeVoid) || note.includes(NOTES.strikeLater)) bad.push("a read at the last bucket says later hours are unread: " + note);
  await s.close();
  return bad;
};

CHECKS["strike-later"] = async (browser, mutate) => {
  const bad = [];
  const earlier = Date.parse("2026-10-23T15:25:00Z");
  const body = await memberBody("/api/flows/flowlab/name?t=SYX101&view=strikes", W, earlier);
  for (const [width, height] of [[1440, 820], [1024, 768], [390, 844]]) {
    const s = await open(browser, { mutate, width, height, url: "/flows/flowlab/#view=strikes&t=SYX101", responses: { "name:strikes": { body } } });
    await until(s.page, () => !!document.querySelector("#flMap .fl-cells rect"));
    await settle(s.page, 300);
    const r = await s.page.evaluate(() => { const n = document.getElementById("flStrikesN"); return { text: n.textContent, clipped: n.scrollHeight > n.clientHeight + 1, stamp: document.getElementById("flStrikesS").textContent }; });
    if (!r.text.includes(NOTES.strikeLater)) bad.push(width + ": an earlier read does not say later quarter hours are unread: " + r.text);
    if (r.text.includes(NOTES.strikeVoid + " ") || r.text.split(NOTES.strikeVoid).length > 2) bad.push(width + ": both blank-cell sentences printed: " + r.text);
    if (!r.text.includes(NOTES.strikeMap) || !r.text.includes(NOTES.strikeCell)) bad.push(width + ": the map note lost its sentences: " + r.text);
    if (r.clipped) bad.push(width + ": the map note is cut off by its box");
    if (!r.stamp.includes(trtHM(earlier))) bad.push(width + ": the module stamp does not read the earlier read time " + trtHM(earlier) + ": " + r.stamp);
    await s.close();
  }
  return bad;
};

CHECKS["strike-rail"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, height: 900, url: "/flows/flowlab/#view=strikes&t=SYX101" });
  await until(s.page, () => document.querySelectorAll("#flStrikeRailB g.fl-rail").length > 0);
  await settle(s.page, 300);
  const body = await memberBody("/api/flows/flowlab/name?t=SYX101&view=strikes", W);
  const rail = body.x.rail.x.strikes;
  const got = await s.page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#flStrikeRailB g.fl-rail")].map((g) => [g.getAttribute("data-k"), { dir: g.getAttribute("data-dir"), mark: (g.querySelector("path.pt") || {}).getAttribute ? g.querySelector("path.pt").getAttribute("class") : null }])));
  for (const q of rail) {
    const want = q.net === null ? "none" : !q.decided ? "und" : q.net > 0 ? "up" : q.net < 0 ? "down" : "flat";
    const g = got[String(q.k)];
    if (!g) { bad.push("strike " + q.k + " not drawn"); continue; }
    if (g.dir !== want) bad.push("strike " + q.k + " drawn " + g.dir + " not " + want);
    const mark = want === "und" ? "pt hol" : want === "up" ? "pt up" : want === "down" ? "pt dn" : null;
    if (mark && g.mark !== mark) bad.push("strike " + q.k + " mark " + g.mark + " not " + mark);
  }
  if (!rail.some((q) => q.decided === false)) bad.push("fixture has no undecided strike");
  await s.close();
  return bad;
};

CHECKS["strike-classes"] = async (browser, mutate) => {
  const bad = [];
  const world = { ...W, "strike-flow-intraday": () => { throw status503(); } };
  const s = await open(browser, { mutate, world, url: "/flows/flowlab/#view=strikes&t=SYX101" });
  await until(s.page, () => !document.querySelector("#flStrikesB .fl-wait") && !document.querySelector("#flStrikeRailB .fl-wait"));
  await settle(s.page, 300);
  const r = await s.page.evaluate(() => ({ map: (document.querySelector("#flStrikesB .fl-state") || {}).getAttribute ? document.querySelector("#flStrikesB .fl-state").getAttribute("data-code") : null, text: document.getElementById("flStrikesB").textContent, rail: document.querySelectorAll("#flStrikeRailB g.fl-rail").length }));
  if (r.map !== "status_5xx" || !r.text.includes("status 503")) bad.push("a failed minute read names its class and status, not a bare failure: " + r.map + ": " + r.text.slice(0, 80));
  if (!r.rail) bad.push("the day's rail is lost with the minutes");
  await s.close();
  const t = await open(browser, { mutate, url: "/flows/flowlab/#view=strikes&t=SYX101", responses: { "name:strikes": { status: 502, body: { error: { code: "chain_upstream", message: "x" }, read: readOf("status_5xx", { status: 503 }) } } } });
  await until(t.page, () => !document.querySelector("#flStrikesB .fl-wait"));
  await settle(t.page, 200);
  const u = await t.page.evaluate(() => ({ code: (document.querySelector("#flStrikesB .fl-state") || {}).getAttribute ? document.querySelector("#flStrikesB .fl-state").getAttribute("data-code") : null, text: document.getElementById("flStrikesB").textContent }));
  if (u.code !== "status_5xx" || !u.text.includes("status 503")) bad.push("a 502 with its read names the class and status: " + u.code + " " + u.text.slice(0, 80));
  await t.close();
  return bad;
};

CHECKS["recent-net"] = async (browser, mutate) => {
  const bad = [];
  const rows = W["flow-per-expiry"].map((q, i) => (i === 1 ? { ...q, call_premium: "1.00" } : q));
  const world = { ...W, "flow-per-expiry": rows };
  const s = await open(browser, { mutate, world, width: 1440, height: 1200, url: "/flows/flowlab/#view=strikes&t=SYX101" });
  await until(s.page, () => !!document.querySelector("#flRecentB .lx-tr[data-e]"));
  await settle(s.page, 200);
  const body = await memberBody("/api/flows/flowlab/name?t=SYX101&view=recent", world);
  const got = await s.page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#flRecentB .lx-tr[data-e]")].map((r) => { const c = r.querySelector(".c-net"); return [r.getAttribute("data-e"), { dir: c.getAttribute("data-dir"), sg: !!c.querySelector("path.pt"), text: c.textContent, title: c.getAttribute("title") || "" }]; })));
  const nul = body.x.rows.find((q) => q.netC === null);
  if (!nul) bad.push("fixture has no row without a net");
  for (const q of body.x.rows) {
    const g = got[q.e];
    if (!g) { bad.push("expiry " + q.e + " is not listed"); continue; }
    if (q.netC === null) {
      if (g.dir !== "none" || g.sg || g.text !== "—" || !g.title) bad.push("a row with no net draws " + JSON.stringify(g));
      continue;
    }
    const want = !q.decided ? "und" : q.netC > 0 ? "up" : "down";
    if (g.dir !== want) bad.push("expiry " + q.e + " drawn " + g.dir + " not " + want);
    if (q.loC !== q.hiC && !g.text.includes("±")) bad.push("expiry " + q.e + " net is not a range: " + g.text);
  }
  const note = await s.page.evaluate(() => document.getElementById("flRecentN").textContent);
  if (!note.includes(NOTES.premiumNet) || !/Sided share \d+% of premium/.test(note)) bad.push("the expiry note does not define the net and its sided share: " + note);
  await s.close();
  return bad;
};

CHECKS["greek-after-failure"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=strikes&t=SYX101", responses: { "name:recent": { status: 502, body: { error: { code: "chain_upstream", message: "x" }, read: { ...readOf("status_5xx", { status: 503 }), op: "flow-per-expiry" } } } } });
  await until(s.page, () => !document.querySelector("#flRecentB .fl-wait") && !document.querySelector("#flGreeksB .fl-wait"));
  await settle(s.page, 300);
  const r = await s.page.evaluate(() => ({ code: (document.querySelector("#flGreeksB .fl-state") || {}).getAttribute ? document.querySelector("#flGreeksB .fl-state").getAttribute("data-code") : null, text: document.getElementById("flGreeks").textContent }));
  if (r.code !== "status_5xx") bad.push("Greek flow after a failed expiry read shows " + r.code);
  if (/Choose a ticker/.test(r.text)) bad.push("Greek flow asks for a ticker that is chosen");
  await s.close();
  return bad;
};

CHECKS["greek-no-expiry"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=strikes&t=SYX101", responses: { "name:recent": { body: { why: "empty", asOf: "2026-10-23T22:25:00.000Z" } } } });
  await until(s.page, () => !document.querySelector("#flRecentB .fl-wait") && !document.querySelector("#flGreeksB .fl-wait"));
  await settle(s.page, 300);
  const r = await s.page.evaluate(() => ({ text: document.getElementById("flGreeksB").textContent, stamp: document.getElementById("flGreeksS").textContent }));
  if (!r.text.includes(NOTES.greekNone)) bad.push("Greek flow with no expiry does not say so in its own words: " + r.text);
  if (/feed returned no rows/.test(r.text)) bad.push("Greek flow claims the feed returned no rows for a read never made: " + r.text);
  if (r.stamp !== "") bad.push("Greek flow carries a read stamp borrowed from another read: " + r.stamp);
  await s.close();
  return bad;
};

CHECKS["greek-ticks"] = async (browser, mutate) => {
  const bad = [];
  const base = Date.UTC(2026, 9, 23, 13, 30);
  const rows = W["greek-flow-expiry"].data.map((q, i) => ({ ...q, timestamp: new Date(base + (i < 30 ? i : 30 + (i - 30) * 40) * 60000).toISOString().replace(".000", "") }));
  const world = { ...W, "greek-flow-expiry": { data: rows } };
  const s = await open(browser, { mutate, world, width: 1920, height: 1080, url: "/flows/flowlab/#view=strikes&t=SYX101" });
  await until(s.page, () => !!document.querySelector("#flGreeksB svg text.tick"));
  await settle(s.page, 300);
  const body = await memberBody("/api/flows/flowlab/name?t=SYX101&view=greek&exp=2026-11-20", world);
  const t0 = body.x.t[0];
  const t1 = body.x.t[body.x.t.length - 1];
  const r = await s.page.evaluate(() => {
    const svg = document.querySelector("#flGreeksB svg"), box = svg.getBoundingClientRect();
    const line = svg.querySelector("path.ln.a").getBBox();
    return { x0: line.x, x1: line.x + line.width, ticks: [...svg.querySelectorAll("text.tick")].map((q) => { const b = q.getBoundingClientRect(); return { x: Number(q.getAttribute("x")), left: b.left - box.left, right: b.right - box.left, text: q.textContent }; }) };
  });
  if (r.ticks.length < 3) bad.push("fewer than three time ticks");
  const clock = (q) => q.text.replace(" TRT", ""), ends = [r.ticks[0], r.ticks[r.ticks.length - 1]];
  if (clock(ends[0]) !== trtHM(t0) || clock(ends[1]) !== trtHM(t1)) bad.push("the ends read " + ends.map((q) => q.text).join(" and ") + " not " + trtHM(t0) + " and " + trtHM(t1));
  if (!(ends[1].left <= r.x1 + 1 && ends[1].right >= r.x1 - 1)) bad.push("the last label does not stand under the last reading");
  for (const q of r.ticks.slice(1, -1)) {
    const at = t0 + ((q.x - r.x0) / (r.x1 - r.x0)) * (t1 - t0);
    if (![-4, -3, -2, -1, 0, 1, 2, 3, 4].some((d) => trtHM(at + d * 30000) === clock(q))) bad.push("tick " + q.text + " stands where the time is " + trtHM(at));
  }
  for (let i = 1; i < r.ticks.length; i++) if (r.ticks[i].left < r.ticks[i - 1].right) bad.push("time ticks overlap: " + r.ticks[i - 1].text + " " + r.ticks[i].text);
  await s.close();
  return bad;
};

CHECKS["levels-halves"] = async (browser, mutate) => {
  const bad = [];
  const world = { ...W, "darkpool-levels": () => { throw status503(); } };
  const s = await open(browser, { mutate, world, url: "/flows/flowlab/#view=strikes&t=SYX101" });
  await until(s.page, () => !!document.querySelector("#flLadderB svg"));
  await settle(s.page, 300);
  const note = await s.page.evaluate(() => document.getElementById("flLadderN").textContent);
  if (!note.includes("Stock levels: The feed answered with an error, status 503.")) bad.push("a failed stock half is not named: " + note);
  if (/Option levels:/.test(note)) bad.push("the read option half is named as failed: " + note);
  await s.close();
  return bad;
};

CHECKS["routing-codes"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=routing" });
  await until(s.page, () => !!document.querySelector("#flRouteB .lx-tr[data-t]"));
  await settle(s.page, 200);
  const r = await s.page.evaluate(() => ({ codes: document.getElementById("flCodes").offsetParent !== null, title: document.getElementById("flRouteT").textContent, names: [...document.querySelectorAll("#flRouteB .lx-tr[data-t]")].map((x) => x.getAttribute("data-t")) }));
  if (r.codes) bad.push("with no ticker an empty card of trade codes stands beside the matrix");
  const all = (await nightlyBodies(W))["flowlab-venues"].tickers.slice().sort((a, b) => b.total - a.total).map((q) => q.t);
  if (r.names.join() !== all.join()) bad.push("the matrix lists " + r.names.join() + " not " + all.join());
  const t = await open(browser, { mutate, url: "/flows/flowlab/#view=routing&t=SYX101" });
  await until(t.page, () => !!document.querySelector("#flCodesB .lx-tr[data-code]"));
  const q = await t.page.evaluate(() => ({ shown: document.getElementById("flCodes").offsetParent !== null, codes: [...document.querySelectorAll("#flCodesB .lx-tr[data-code]")].map((x) => x.getAttribute("data-code")), venues: [...document.querySelectorAll("#flRouteB .lx-tr[data-x]")].map((x) => x.getAttribute("data-x")) }));
  if (!q.codes.length || !q.shown) bad.push("a ticker's codes are not drawn");
  if (!q.venues.length) bad.push("a ticker's exchanges are not drawn");
  const asked = t.log.requests.filter((u) => u.startsWith("/api/flows/flowlab/"));
  if (asked.some((u) => u.includes("nightly?k=venues"))) bad.push("a ticker's routing still reads the whole universe: " + asked.join());
  if (asked.filter((u) => u.startsWith("/api/flows/flowlab/venues?t=SYX101")).length !== 1) bad.push("one read serves exchanges and codes: " + asked.join());
  await s.close();
  await t.close();
  return bad;
};

CHECKS["lit-title"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=lit" });
  await until(s.page, () => !!document.querySelector("#flLitMarketB .lx-tb .lx-tr"));
  const r = await s.page.evaluate(() => ({ title: document.getElementById("flLitMarketT").textContent, note: document.getElementById("flLitMarketN").textContent }));
  if (r.title !== LABELS.litMarket) bad.push("lit title " + r.title);
  if (!/newest/.test(r.note) || !/\$500K/.test(r.note)) bad.push("lit note does not say what was read: " + r.note);
  if (!r.note.includes("across all names")) bad.push("lit note does not say the read covers all names: " + r.note);
  await s.page.fill("#flT", "SYX101");
  await s.page.press("#flT", "Enter");
  await until(s.page, () => !!document.querySelector("#flLitTickerB .lx-tb .lx-tr"));
  const t = await s.page.evaluate(() => ({ side: document.getElementById("flLitTickerT").textContent, main: document.getElementById("flLitMarketT").textContent }));
  if (t.side !== "Newest prints for this ticker") bad.push("side lit title " + t.side);
  if (t.main !== LABELS.litMarket || !/all names/.test(t.main)) bad.push("main lit title with a ticker set " + t.main);
  await s.close();
  return bad;
};

CHECKS["banners"] = async (browser, mutate) => {
  const bad = [];
  const body = await memberBody("/api/flows/flowlab/lit", W);
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=lit", responses: { lit: { status: 200, headers: { "X-Fresh-State": "stale", "X-Fresh-Reason": "too_large", "X-Chain-Age": "600" }, body } } });
  await until(s.page, () => !!document.querySelector("#flLitMarketB .lx-tb .lx-tr"));
  const r = await s.page.evaluate(() => (document.querySelector('#flLitMarketB .fl-state-top[data-code="kept"]') || {}).textContent || "");
  if (!r.includes("The latest read failed") || !r.includes(STATES.too_large)) bad.push("a kept copy does not say why: " + r);
  await s.close();
  const nightly = await nightlyBodies(W);
  const t = await open(browser, { mutate, nightly, held: { groups: "chain_upstream" }, url: "/flows/flowlab/#view=groups" });
  await until(t.page, () => document.querySelectorAll("#flGroupsB .lx-tr[data-g]").length > 19);
  const q = await t.page.evaluate(() => (document.querySelector('#flGroupsB .fl-state-top[data-code="earlier"]') || {}).textContent || "");
  if (!q.includes("From the Oct 23 session") || !q.includes(STATES.failed)) bad.push("an earlier copy is not named: " + q);
  await t.close();
  return bad;
};

CHECKS["drill-classes"] = async (browser, mutate) => {
  const bad = [];
  const world = { ...W, "contract-intraday": () => { throw tooBig(); }, "multi-leg": { data: W["multi-leg"].data.map((q) => ({ ...q, strikes: ["999"] })) } };
  const s = await open(browser, { mutate, world, url: "/flows/flowlab/#view=screen&c=" + CONTRACT });
  await until(s.page, () => !!document.querySelector(".dr-sheet[open] tbody tr"));
  await s.page.evaluate(() => document.querySelector('.dr-sheet [data-view="minutes"]').click());
  await until(s.page, () => !document.querySelector(".dr-sheet .fl-wait"));
  const m = await s.page.evaluate(() => ({ code: (document.querySelector(".dr-b .fl-state") || {}).getAttribute ? document.querySelector(".dr-b .fl-state").getAttribute("data-code") : null, text: document.querySelector(".dr-b").textContent }));
  if (m.code !== "too_large" || !m.text.includes(STATES.too_large)) bad.push("a drill part past its cap reads " + m.code + ": " + m.text.slice(0, 80));
  await s.page.evaluate(() => document.querySelector('.dr-sheet [data-view="structure"]').click());
  await until(s.page, () => !document.querySelector(".dr-sheet .fl-wait"));
  const t = await s.page.evaluate(() => document.querySelector(".dr-b").textContent);
  const n = W["multi-leg"].data.length;
  if (!t.includes("None of the " + n + " packages read matched this contract.")) bad.push("an empty structure does not count the packages read: " + t.slice(0, 80));
  await s.close();
  return bad;
};

CHECKS["drill-profile"] = async (browser, mutate) => {
  const bad = [], x = (await memberBody("/api/flows/flowlab/contract?c=" + CONTRACT, W)).x.profile.x;
  const s = await open(browser, { mutate, width: 1440, height: 900, url: "/flows/flowlab/#view=screen&c=" + CONTRACT });
  await until(s.page, () => !!document.querySelector(".dr-sheet[open] tbody tr"));
  await s.page.evaluate(() => document.querySelector('.dr-sheet [data-view="profile"]').click());
  await until(s.page, () => !!document.querySelector(".dr-sheet svg rect.bar"));
  await settle(s.page, 300);
  const cents = (c) => "$" + (c / 100).toFixed(2), said = new Set(x.levels.map((q) => cents(q.px)));
  const got = await s.page.evaluate(() => ({ axis: [...document.querySelectorAll(".dr-b svg text")].map((n) => n.textContent), note: document.querySelector(".dr-n").textContent }));
  if (got.axis.length < 2 || !got.axis.every((t) => said.has(t)) || new Set(got.axis).size !== got.axis.length) bad.push("the profile's prices read " + got.axis.join(" "));
  if (got.note !== "Point of control " + cents(x.poc) + ". Volume-weighted price " + cents(x.vwapC) + ". Value area " + cents(x.valueArea.lo) + " to " + cents(x.valueArea.hi) + ".") bad.push("the profile's note reads " + got.note);
  await s.close();
  return bad;
};

CHECKS["drill-minutes"] = async (browser, mutate) => {
  const bad = [];
  const BASE = "Cumulative ask side minus bid side, in contracts.";
  const core = await memberBody("/api/flows/flowlab/contract?c=" + CONTRACT, W);
  const list = core.x.minutes.x.list;
  const cum = core.x.minutes.x.cum;
  const last = list.length - 1;
  for (const [width, height] of [[1440, 820], [390, 844]]) {
    const s = await open(browser, { mutate, width, height, url: "/flows/flowlab/#view=screen&c=" + CONTRACT });
    await until(s.page, () => !!document.querySelector(".dr-sheet[open] tbody tr"));
    await s.page.evaluate(() => document.querySelector('.dr-sheet [data-view="minutes"]').click());
    await until(s.page, () => !!document.querySelector(".dr-sheet svg path.ln"));
    await settle(s.page, 300);
    const tag = width + ": ";
    const note = () => s.page.evaluate(() => document.querySelector(".dr-n").textContent);
    const want = (i) => s.page.evaluate(([q, c]) => { const F = window.FlowsUI.F; return [F.time(q.m), "net " + F.num(c, true), "ask " + F.num(q.va), "bid " + F.num(q.vb), "mid " + F.num(q.vm)]; }, [list[i], cum[i]]);
    const holds = async (i, label) => {
      const n = await note();
      const w = await want(i);
      for (const part of w) if (!n.includes(part)) bad.push(tag + label + ": the readout lacks " + part + ": " + n);
      return n;
    };
    const rest = await note();
    if (rest !== BASE) bad.push(tag + "resting note " + rest);
    if (/no unit|Relative shape/.test(rest)) bad.push(tag + "the minutes note still says there is no unit");
    const q = await s.page.evaluate(() => { const v = document.querySelector(".dr-b svg"); return { tab: v.getAttribute("tabindex"), role: v.getAttribute("role"), label: v.getAttribute("aria-label") }; });
    if (q.tab !== "0" || q.role !== "group" || !/Arrow keys/.test(q.label)) bad.push(tag + "the chart is not a focusable group that names its keys: " + JSON.stringify(q));
    await s.page.evaluate(() => document.querySelector(".dr-b svg").focus());
    const focused = await s.page.evaluate(() => document.activeElement === document.querySelector(".dr-b svg"));
    if (!focused) { bad.push(tag + "the chart cannot take focus"); await s.close(); continue; }
    const ring = await s.page.evaluate(() => getComputedStyle(document.querySelector(".dr-b svg")).outlineOffset);
    if (ring !== "-2px") bad.push(tag + "the chart's focus ring is drawn outside its box, where the clip of the module cuts it: " + ring);
    await holds(last, "focus");
    const lineOn = () => s.page.evaluate(() => { const l = document.querySelector(".dr-b svg line[visibility]"); return l ? l.getAttribute("visibility") : null; });
    if ((await lineOn()) !== "visible") bad.push(tag + "no crosshair on focus");
    await s.page.keyboard.press("ArrowLeft");
    await holds(last - 1, "ArrowLeft");
    await s.page.keyboard.press("Home");
    await holds(0, "Home");
    if (!(await note()).includes("net " + await s.page.evaluate((c) => window.FlowsUI.F.num(c, true), cum[0]))) bad.push(tag + "Home is not the first minute");
    await s.page.keyboard.press("End");
    await holds(last, "End");
    await s.page.keyboard.press("PageUp");
    await holds(Math.max(0, last - 30), "PageUp");
    await s.page.evaluate(() => document.querySelector(".dr-b svg").blur());
    if ((await note()) !== BASE) bad.push(tag + "blur did not restore the note");
    if ((await lineOn()) !== "hidden") bad.push(tag + "blur left the crosshair on");
    const geo = await s.page.evaluate(() => { const v = document.querySelector(".dr-b svg"); const r = v.getBoundingClientRect(); return { left: r.left, top: r.top, W: Number(v.getAttribute("width")), H: Number(v.getAttribute("height")) }; });
    const L = 52, R = 10;
    const t0 = list[0].m, t1 = list[last].m;
    const nearest = (cx) => { const t = t0 + ((cx - geo.left - L) / Math.max(1, geo.W - L - R)) * (t1 - t0); let k = 0; list.forEach((e, i) => { if (Math.abs(e.m - t) < Math.abs(list[k].m - t)) k = i; }); return k; };
    const cx = geo.left + L + 0.5 * (geo.W - L - R);
    await s.page.mouse.move(cx, geo.top + geo.H / 2);
    await holds(nearest(cx), "pointer");
    if (nearest(cx) === last || nearest(cx) === 0) bad.push(tag + "the pointer position did not pick an inner minute");
    await s.page.mouse.move(geo.left + geo.W / 2, geo.top - 40);
    await settle(s.page, 50);
    if ((await note()) !== BASE) bad.push(tag + "leaving the chart did not restore the note");
    const ax = await s.page.evaluate(() => {
      const v = document.querySelector(".dr-b svg");
      const H = Number(v.getAttribute("height"));
      const zero = [...v.querySelectorAll("line.axis")].find((l) => l.getAttribute("y1") === l.getAttribute("y2"));
      const zy = zero ? Number(zero.getAttribute("y1")) : null;
      const zl = [...v.querySelectorAll("text")].find((t) => t.textContent === "0");
      const ticks = [...v.querySelectorAll("text")].filter((t) => Number(t.getAttribute("y")) === H - 6).map((t) => { const b = t.getBoundingClientRect(); return { x: Number(t.getAttribute("x")), text: t.textContent, left: b.left, right: b.right }; });
      return { zy, zly: zl ? Number(zl.getAttribute("y")) : null, ticks, W: Number(v.getAttribute("width")) };
    });
    if (ax.zly === null || ax.zy === null || Math.abs(ax.zly - ax.zy) > 6) bad.push(tag + "no 0 label at the zero line: " + JSON.stringify([ax.zy, ax.zly]));
    const inner = ax.ticks.filter((t) => t.x > L + 1 && t.x < ax.W - R - 1);
    if (ax.ticks.length < 3 || inner.length < 1) bad.push(tag + "no hourly ticks between the end labels: " + JSON.stringify(ax.ticks.map((t) => t.text)));
    const sorted = ax.ticks.slice().sort((a, b) => a.left - b.left);
    sorted.forEach((t, i) => { if (i && t.left < sorted[i - 1].right) bad.push(tag + "tick labels overlap: " + sorted[i - 1].text + " " + t.text); });
    inner.forEach((t) => { if (!/^\d\d:00$/.test(t.text)) bad.push(tag + "a tick is not on the hour: " + t.text); });
    const expect = [];
    for (let t = Math.ceil(t0 / 3600000) * 3600000; t < t1; t += ax.W < 520 ? 7200000 : 3600000) {
      const x = L + ((t - t0) / Math.max(1, t1 - t0)) * (ax.W - L - R);
      if (x > L + 56 && x < ax.W - R - 56) expect.push(trtHM(t));
    }
    if (expect.length < (width === 390 ? 1 : 4)) bad.push(tag + "the fixture does not span enough hours: " + expect.join());
    if (inner.map((t) => t.text).join() !== expect.join()) bad.push(tag + "hour ticks " + inner.map((t) => t.text).join() + " not " + expect.join());
    await s.close();
  }
  return bad;
};

CHECKS["screen-foot"] = async (browser, mutate) => {
  const bad = [];
  for (const [width, height] of [[1440, 820], [390, 844]]) {
    const s = await open(browser, { mutate, width, height, touch: width < 900 });
    await rowsIn(s.page);
    await settle(s.page, 200);
    const r = await s.page.evaluate(() => { const n = document.getElementById("flScreenN"); return { text: n.textContent, clipped: n.scrollHeight > n.clientHeight + 1, seen: n.offsetParent !== null }; });
    const tag = width + ": ";
    if (!r.seen || r.text.split(STATES["min-volume"]).length !== 2) bad.push(tag + "the volume floor is not said once: " + r.text);
    if (!/By convention/.test(r.text)) bad.push(tag + "the convention is missing: " + r.text);
    if (/contracts with 200 or more contracts/.test(r.text)) bad.push(tag + "the repeated-word sentence is back");
    if (r.clipped) bad.push(tag + "the foot is cut off by its box");
    await s.close();
  }
  return bad;
};

CHECKS["groups"] = async (browser, mutate) => {
  const bad = [];
  const nightly = await nightlyBodies(W);
  nightly["flowlab-groups"].groups.uranium = { status: "plan" };
  const listed = () => document.querySelectorAll("#flGroupsB .lx-tr[data-g]").length === 25;
  const s = await open(browser, { mutate, nightly, height: 900, url: "/flows/flowlab/#view=groups" });
  await until(s.page, listed);
  const r = await s.page.evaluate(() => ({ n: document.querySelectorAll("#flGroupsB .lx-tr[data-g]").length, last: [...document.querySelectorAll("#flGroupsB .lx-tr[data-g]")].pop().getAttribute("data-g"), u: (() => { const t = document.querySelector('#flGroupsB .lx-tr[data-g="uranium"]'); return t ? { chip: !!t.querySelector(".ds-st"), figure: !!t.querySelector('[data-k="net"] .lx-tv'), text: t.textContent, name: t.querySelector(".lx-go").getAttribute("aria-label"), title: t.querySelector('[data-k="g"]').title } : null; })() }));
  if (r.n !== 25) bad.push("groups listed " + r.n);
  if (r.last !== "uranium") bad.push("a group with no reading is ranked among the others, before " + r.last);
  if (!r.u || !r.u.chip || r.u.figure) bad.push("a refused group shows a figure or no state: " + JSON.stringify(r.u));
  if (r.u && /\$0|0\.00|NaN/.test(r.u.text)) bad.push("a refused group prints a zero");
  if (r.u && (!/Not covered/.test(r.u.text) || r.u.name !== "Uranium, Not covered")) bad.push("a refused group is not named as not covered: " + JSON.stringify(r.u));
  if (r.u && /plan/i.test(r.u.text + " " + r.u.name + " " + r.u.title)) bad.push("a refused group names a plan: " + JSON.stringify(r.u));
  if (s.log.errors.length) bad.push("page errors " + s.log.errors[0]);
  await s.close();
  const t = await open(browser, { mutate, height: 900, url: "/flows/flowlab/#view=groups" });
  await until(t.page, listed);
  await settle(t.page, 300);
  const q = await t.page.evaluate(() => {
    const L = window.FlowsUI.lux, side = [L.hue("up"), L.hot("up"), L.hue("down"), L.hot("down")];
    const drawn = [...document.querySelectorAll("#flP-groups svg *")].filter((e) => side.includes(e.getAttribute("stroke")) || side.includes(e.getAttribute("fill")) || /\bpt (up|dn)\b/.test(e.getAttribute("class") || "")).length;
    return { read: document.getElementById("flGroupsS").textContent, drawn, marks: document.querySelectorAll('#flGroupsB [data-k="net"] svg path').length, note: document.getElementById("flGroupsN").textContent };
  });
  if (!/^Read from the feed at \d\d:\d\d TRT\./.test(q.read)) bad.push("groups do not open with the reading line: " + q.read);
  if (q.drawn) bad.push("a group draws a direction from a net with no sided share (" + q.drawn + ")");
  if (q.marks < 25) bad.push("the group nets are not drawn: " + q.marks);
  if (!q.note.includes(NOTES.groupSided)) bad.push("the groups note does not say no sided share is sent: " + q.note);
  await t.page.evaluate(() => document.querySelector('#flGroupsB .lx-tr[data-g="mag7"] .lx-go').click());
  await settle(t.page, 200);
  const asked = t.log.requests.filter((u) => u.startsWith("/api/flows/flowlab/group?"));
  if (asked.length) bad.push("a group was read before its dialog opened");
  if ((await t.page.evaluate(() => document.getElementById("flGroupT").textContent)) !== "Mag 7") bad.push("a pressed group is not the one read beside the list");
  await t.page.click("#flMinutes");
  await until(t.page, () => !!document.querySelector("#flAllB svg path.ln"));
  const read = () => ({ open: document.getElementById("flAll").open, title: document.getElementById("flAllT").textContent, note: document.querySelector("#flAllB .fl-note").textContent, label: document.querySelector("#flAllB svg").getAttribute("aria-label"), a: !!document.querySelector("#flAllB path.ln.a"), b: !!document.querySelector("#flAllB path.ln.b"), ends: [...document.querySelectorAll("#flAllB .fl-end")].map((e) => e.textContent).sort().join() });
  const k = await t.page.evaluate(read);
  if (!k.open || k.title !== "Mag 7") bad.push("the group dialog does not open: " + JSON.stringify(k));
  if (/\.:/.test(k.note) || !/as the feed sends it: [+\u2212-]?\$/.test(k.note)) bad.push("the group note's figure is not a clean sentence: " + k.note);
  if (!k.a || !k.b || k.ends !== "delta,vega") bad.push("the two lines are not drawn and named at their ends: " + JSON.stringify(k));
  if (!/delta flow and vega flow/.test(k.label)) bad.push("the chart label names one series only: " + k.label);
  await t.close();
  const one = await open(browser, { mutate, height: 900, url: "/flows/flowlab/#view=groups", extraRoutes: async (route, u) => {
    if (u.pathname !== "/api/flows/flowlab/group") return false;
    const body = await memberBody(u.pathname + u.search, W);
    body.x.rel.dirVega = null;
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  } });
  await until(one.page, listed);
  await settle(one.page, 200);
  await one.page.click("#flMinutes");
  const drawn = await until(one.page, () => !!document.querySelector("#flAllB svg path.ln"));
  if (!drawn) bad.push("the one-line group chart was not drawn");
  const lone = await one.page.evaluate(read);
  if (!lone.a || lone.b || lone.ends !== "delta") bad.push("the fixture with no vega series does not draw one line: " + JSON.stringify(lone));
  if (!/delta flow/.test(lone.label) || /vega/.test(lone.label)) bad.push("the chart label names a line that is not drawn: " + lone.label);
  await one.close();
  return bad;
};

CHECKS["preset-counts"] = async (browser, mutate) => {
  const bad = [];
  const count = (page) => page.evaluate(() => document.getElementById("flScreenS").textContent);
  const must = async (page, want, what) => { if (!(await until(page, "document.getElementById('flScreenS').textContent === " + JSON.stringify(want)))) bad.push(what + " reads " + JSON.stringify(await count(page)) + " not " + JSON.stringify(want)); };
  let release = () => {};
  const gate = new Promise((res) => { release = res; });
  const w = await open(browser, { mutate, extraRoutes: async (route, u) => { if (u.pathname === "/api/flows/flowlab/screen" || u.search.includes("k=screen")) await gate; return false; } });
  await until(w.page, () => document.querySelectorAll("#flPreset option").length > 1);
  const born = await count(w.page);
  if (born !== "") bad.push("the list prints '" + born + "' before its read lands");
  release();
  await w.close();
  const e = await open(browser, { mutate, world: FX.worlds.empty });
  await must(e.page, "none", "an empty read");
  const second = await e.page.evaluate(() => { const q = document.getElementById("flPreset"); q.selectedIndex = 1; q.dispatchEvent(new Event("change")); return q.value; });
  await settle(e.page, 300);
  await must(e.page, "none", "the second list's empty read");
  if (!e.log.requests.some((u) => u.includes("screen?preset=" + second))) bad.push("choosing " + second + " asks for nothing");
  if (!(await e.page.evaluate(() => location.hash)).includes("p=" + second)) bad.push("the chosen list is not in the address");
  await e.close();
  const f = await open(browser, { mutate, failing: ["screen"], responses: { "nightly:screen": { body: { status: "pending" } } } });
  await must(f.page, "—", "a failed read");
  await f.close();
  const n = await open(browser, { mutate });
  const body = await memberBody("/api/flows/flowlab/screen?preset=premium", W);
  await must(n.page, String(body.x.n), "a normal read");
  await n.close();
  return bad;
};

CHECKS["dialog-width"] = async (browser, mutate) => {
  const bad = [];
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const s = await open(browser, { mutate, width, height, touch: width < 900 });
    await until(s.page, () => !!document.getElementById("flInfo"));
    await s.page.evaluate(() => document.getElementById("flInfo").click());
    await until(s.page, () => document.getElementById("flInfoDlg").open);
    const look = async (id) => {
      await landed(s.page, id);
      return s.page.evaluate((q) => { const d = document.getElementById(q), b = d.getBoundingClientRect(), t = d.querySelector(".body"), cs = getComputedStyle(t); return { w: b.width, l: b.left, r: b.right, t: b.top, b: b.bottom, iw: document.documentElement.clientWidth, ih: innerHeight, held: t.scrollHeight <= t.clientHeight + 1 || /auto|scroll/.test(cs.overflowY), under: t.getBoundingClientRect().bottom - b.bottom }; }, id);
    };
    const phone = width < 900, r = await look("flInfoDlg"), want = phone ? width : 720;
    const stands = (q) => q.t >= (phone ? 23.5 : 11.5) && q.held && q.under <= 0.5 && (phone ? Math.abs(q.b - q.ih) <= 1 : q.l >= 11.5 && q.r <= q.iw - 11.5 && q.b <= q.ih - 11.5);
    if (Math.abs(r.w - want) > 1) bad.push("info dialog at " + width + " is " + r.w + " wide, not " + want);
    if (!stands(r)) bad.push("info dialog at " + width + " does not stand where a dialog of its size stands: " + JSON.stringify(r));
    await s.page.evaluate(() => document.getElementById("flInfoDlg").close());
    await s.page.evaluate(() => document.querySelector('.fl-tab[data-view="groups"]').click());
    await until(s.page, () => !!document.getElementById("flMinutes"));
    await s.page.evaluate(() => document.getElementById("flMinutes").click());
    if (!(await until(s.page, () => document.getElementById("flAll").open && !!document.querySelector("#flAllB svg path.ln")))) bad.push("the group dialog at " + width + " draws no line");
    const g = await look("flAll"), wide = phone ? width : 1080;
    if (Math.abs(g.w - wide) > 1) bad.push("group dialog at " + width + " is not " + wide + " wide: " + JSON.stringify(g));
    if (!stands(g)) bad.push("group dialog at " + width + " does not stand where a dialog of its size stands: " + JSON.stringify(g));
    await s.close();
  }
  return bad;
};

CHECKS["phone-column"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, width: 390, height: 844, touch: true });
  await rowsIn(s.page);
  await settle(s.page, 300);
  const r = await s.page.evaluate((q) => {
    const mods = [...document.querySelectorAll(".fl-panel[data-on] .fl-mod")].map((m) => { const b = m.getBoundingClientRect(); return { id: m.id, l: b.left, r: b.right, t: b.top, b: b.bottom }; });
    const own = (e, x, y) => { const at = document.elementFromPoint(x, y); return y > innerHeight - 60 || (!!at && (at === e || e.contains(at))); };
    const small = [...document.querySelectorAll(".fl button, .fl select, .fl input, .fl .lx-go")].filter((e) => e.offsetParent !== null && !e.closest(".lx-th") && e.getAttribute("aria-selected") !== "true").map((e) => { const b = e.getBoundingClientRect(), row = e.closest(".lx-tb .lx-tr"), y = b.top + b.height / 2, x = b.left + b.width / 2; return { id: e.id || e.className, h: row ? row.getBoundingClientRect().height : b.height, wide: own(e, x, y - 21) && own(e, x, y + 21) }; }).filter((e) => e.h < 43.5 && !e.wide);
    return { mods, small, rows: document.querySelectorAll(q).length };
  }, ROWS);
  if (r.mods.map((m) => m.id).join() !== "flScatter,flScreen,flPick") bad.push("the phone shows " + r.mods.map((m) => m.id).join());
  r.mods.forEach((m, i) => { if (m.l < 15 || m.r > 375 || (i && m.t < r.mods[i - 1].b + 7)) bad.push(m.id + " does not stand in one column: " + JSON.stringify(m)); });
  if (r.rows !== 5) bad.push("the phone lists " + r.rows + " of 5 contracts");
  if (r.small.length) bad.push("controls too small for a finger: " + JSON.stringify(r.small.slice(0, 4)));
  await s.close();
  return bad;
};

CHECKS["opens-on-a-name"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate, url: "/flows/flowlab/#view=strikes" });
  await until(s.page, () => !!document.querySelector("#flMap .fl-cells rect"));
  const r = await s.page.evaluate(() => ({ field: document.getElementById("flT").value, hash: location.hash, lead: document.getElementById("flSay").textContent, stamp: document.getElementById("flStrikesS").textContent }));
  const asked = s.log.requests.filter((u) => u.includes("/flowlab/name?"));
  if (!asked.length || asked.some((u) => !u.includes("t=SYX101&"))) bad.push("Strikes with no ticker reads " + asked.join());
  if (!r.stamp.startsWith("SYX101") || !r.lead.startsWith("SYX101 ")) bad.push("the name it opened on is not said: " + JSON.stringify(r));
  if (r.field !== "" || /t=/.test(r.hash.replace("view=strikes", ""))) bad.push("a name the reader did not type stands in the field or the address: " + JSON.stringify(r));
  await s.close();
  return bad;
};

CHECKS["ticker-field"] = async (browser, mutate) => {
  const bad = [];
  const s = await open(browser, { mutate });
  await rowsIn(s.page);
  await s.page.fill("#flT", "bad ticker!");
  await s.page.press("#flT", "Enter");
  await settle(s.page, 200);
  const r = await s.page.evaluate(() => ({ h: location.hash, say: document.getElementById("flStatus").textContent }));
  if (/t=/.test(r.h)) bad.push("a bad ticker reached the address: " + r.h);
  if (!/Unknown ticker/.test(r.say)) bad.push("no spoken refusal");
  await s.close();
  return bad;
};

const MUTANTS = [
  [75, "screen-lean", FLOWLAB_JS, 'else if (lean === 0) s("path", { class: "pt hol",', 'else if (lean === 0) s("path", { class: "pt up",'],
  [76, "strike-cells", SCENE_JS, "if (map.decided[i][j] !== true) {", "if (false) {"],
  [77, "strike-cells", SCENE_JS, "          if (!known(v) || v === 0) return;\n", "          if (!known(v)) return;\n"],
  [78, "strike-rail", SCENE_JS, '!q.decided ? "und" : q.net > 0 ? "up"', 'q.net > 0 ? "up"'],
  [79, "strike-classes", FLOWLAB_JS, "    if (read && CLASSES[read.class]) return { error: CLASSES[read.class], read, body: null };\n    if (code && ERRS[code]) return { error: ERRS[code], read, body: null };", ""],
  [80, "strike-classes", FLOWLAB_JS, "    if (p.read && CLASSES[p.read.class]) return CLASSES[p.read.class];", ""],
  [81, "recent-net", FLOWLAB_JS, "    if (num(r.netC) === null) {", "    if (false) {"],
  [82, "greek-after-failure", FLOWLAB_JS, "    say(\"flGreeks\", blockOf(DATA[key]));\n    note(\"flGreeks\", h(\"span\", null, NOTES.greekNeeds));", "    say(\"flGreeks\", emptyBlock(STATES[\"choose-ticker\"]));"],
  [83, "greek-ticks", SCENE_JS, "for (const t of inner) s(\"text\", { class: \"lx-tx-3 tick\", x: f1(X(t)),", "for (const t of inner) s(\"text\", { class: \"lx-tx-3 tick\", x: f1(x0 + ((inner.indexOf(t) + 1) / (inner.length + 1)) * (x1 - x0)),"],
  [84, "levels-halves", FLOWLAB_JS, "    const notes = [halfLine(\"Option levels\", reads.options), halfLine(\"Stock levels\", reads.stock),", "    const notes = ["],
  [85, "routing-codes", "flows-flowlab.css", ".fl:not([data-one]) .fl-codes, .fl-panel[data-alone]", ".fl-panel[data-alone]"],
  [86, "hash", FLOWLAB_JS, "    const v = OLD[q.get(\"view\")] || q.get(\"view\");", "    const v = q.get(\"view\");"],
  [87, "banners", FLOWLAB_JS, "    else if (rec.stale) top.push(topBlock(\"kept\", fill(STATES.kept, { TRT: at }) + reasonText(rec.stale)));\n", "\n"],
  [88, "banners", FLOWLAB_JS, " : topBlock(\"earlier\", fill(STATES.earlier, { date: sessionOf(rec.body) }) + reasonText(rec.held)));", " : topBlock(\"stored\", fill(STATES.stored, { date: sessionOf(rec.body) })));"],
  [91, "groups", FLOWLAB_JS, "{ tone: \"white\", w: 2.4, k: Math.abs(v) / max(), cap: \"butt\" }", "{ tone: v > 0 ? \"up\" : \"down\", w: 2.4, k: Math.abs(v) / max(), cap: \"butt\" }"],
  [113, "groups", SCENE_JS, "{ tone: \"white\", w: Math.min(3, cw * 0.3), k: Math.abs(q) / max, cap: \"butt\" }", "{ tone: q > 0 ? \"up\" : \"down\", w: Math.min(3, cw * 0.3), k: Math.abs(q) / max, cap: \"butt\" }"],
  [92, "groups", FLOWLAB_JS, "    meta(\"flGroups\", groupLine(rec));", "    meta(\"flGroups\", \"\");"],
  [33, "screen-order", FLOWLAB_JS, "have.sort((a, b) => (rankValue(b, k) - rankValue(a, k))", "have.sort((a, b) => (rankValue(a, k) - rankValue(b, k))"],
  [114, "screen-order", FLOWLAB_JS, "by: (r) => num(r.ratios.voi), f: ratioCell }", "by: (r) => -num(r.ratios.voi), f: ratioCell }"],
  [34, "ask-range", FLOWLAB_JS, "Math.ceil(x.askHi * 100 - 1e-9)", "Math.floor(x.askHi * 100 - 1e-9)"],
  [35, "null-ratio", FLOWLAB_JS, 'put(slim(n, "is-ratio"), x.voi === null ? DASH : times(x.voi));', 'put(slim(n, "is-ratio"), times(x.voi || 0));'],
  [36, "failed-state", FLOWLAB_JS, "    const kept = held && held.body && held.body.presets && held.body.presets[S.preset];\n", "    const kept = { rows: [{ c: \"SYX101261120C00120000\", t: \"SYX101\", e: \"2026-11-20\", k: 120, cp: \"c\", premC: 1, vol: 1, oi: 1, flags: {}, ratios: { voi: 1, askLo: null, askHi: null, lean: null } }] };\n"],
  [115, "stored-screen", FLOWLAB_JS, "if (v.stored && live && why(live)) slotOf(id)", "if (false) slotOf(id)"],
  [116, "stored-late", FLOWLAB_JS, "    if (why(res)) await nightly(\"screen\");\n", ""],
  [39, "groups", FLOWLAB_JS, 'state = e ? groupState(e.status) : "failed";', 'state = e && e.status === "failed" ? "failed" : null;'],
  [40, "hash", FLOWLAB_JS, "function writeHash() {", "function writeHash() { return;"],
  [124, "phone-column", "flows-lux.css", '.lx-ib::after { content: ""; position: absolute; inset: -10px; }', '.lx-ib::after { content: ""; position: absolute; inset: 0; }'],
  [41, "phone-column", FLOWLAB_CSS, "  .fl-host { flex: none; padding: 0; }\n", "  .fl-host { padding: 0; }\n"],
  [100, "greek-no-expiry", FLOWLAB_JS, "    if (why(DATA[key]) === \"quiet\") { say(\"flGreeks\", emptyBlock(NOTES.greekNone)); return; }\n", ""],
  [93, "preset-counts", FLOWLAB_JS, 'meta(id, why(live) === "quiet" ? "none" : DASH);', 'meta(id, DASH);'],
  [94, "dialog-width", "flows-lux-tools.css", "dialog.tl-dlg { width: min(720px, calc(100vw - 24px)); ", "dialog.tl-dlg { "],
  [95, "groups", FLOWLAB_JS, 'NOTES.groupNet.replace(/\\.$/, "")', 'NOTES.groupNet'],
  [96, "groups", FLOWLAB_JS, '{ name: "vega", tone: "ice", dash: "4 3", v: x.rel.dirVega }', '{ name: "", tone: "ice", dash: "4 3", v: x.rel.dirVega }'],
  [97, "groups", FLOWLAB_JS, 'label: titleCase(g) + " " + named + ", relative shape only"', 'label: titleCase(g) + " delta flow, relative shape only"'],
  [98, "preset-counts", FLOWLAB_JS, '    meta("flScreen", "");\n    lead("screen", [STATES.loading], []);', '    meta("flScreen", "0");\n    lead("screen", [STATES.loading], []);'],
  [99, "groups", FLOWLAB_JS, 'label: titleCase(g) + " " + named + ", relative shape only"', 'label: titleCase(g) + " delta flow and vega flow, relative shape only"'],
  [101, "strike-later", FLOWLAB_JS, "Date.parse(rec.body.asOf) < map.buckets[map.buckets.length - 1] ? NOTES.strikeLater", "Date.parse(rec.body.asOf) > map.buckets[map.buckets.length - 1] ? NOTES.strikeLater"],
  [102, "strike-cells", FLOWLAB_JS, ", h(\"span\", null, Date.parse(rec.body.asOf) < map.buckets[map.buckets.length - 1] ? NOTES.strikeLater : NOTES.strikeVoid)", ""],
  [109, "screen-foot", FLOWLAB_JS, 'const parts = [STATES["min-volume"], " ", COPY.convention || ""];', 'const parts = [STATES["min-volume"]];'],
  [110, "screen-foot", FLOWLAB_JS, 'const parts = [STATES["min-volume"], " ",', 'const parts = ["The feed returns contracts with 200 or more contracts only.", " ",'],
  [111, "strike-later", "flows-flowlab.css", ".fl-note { flex: none; ", ".fl-note { flex: none; max-height: 16px; overflow: hidden; "],
  [117, "field", FLOWLAB_JS, ".concat(fresh.map((r) => ({ r, x: xs.hi })))", ""],
  [118, "field", FLOWLAB_JS, "({ id: r.c, x, y: r.premC,", "({ id: r.c, x, y: r.oi || 1,"],
  [119, "field", FLOWLAB_JS, "left: F.int(rows.length - past)", "left: F.int(rows.length)"],
  [120, "field", SCENE_JS, "const to = { ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1, PageUp: from + 10, PageDown: from - 10, Home: 0,", "const to = { ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1, PageUp: from + 10, PageDown: from - 10, Home: 1,"],
  [121, "field", SCENE_JS, "      select(id) { if (S.sel === id) return; S.sel = id; mark(); },\n      look,\n", "      select(id) { if (S.sel === id) return; S.sel = id; mark(); },\n"],
  [122, "opens-on-a-name", FLOWLAB_JS, "    if (S.auto) return S.auto;\n    await nightly(\"screen\");", "    return \"\";\n    await nightly(\"screen\");"],
  [123, "drill-focus", FLOWLAB_JS, "pick: (r) => { if (S.sel === r.c || NARROW.matches) openContract(r.c); else select(r.c); }", "pick: (r) => { openContract(r.c); }"],
  [89, "drill-classes", DRILL_JS, "    if (p.ok === false) return { st: partState(p) || \"failed\", vars: varsOf(p) };", "    if (p.ok === false) return { st: p.why === \"empty\" ? \"quiet\" : p.why === \"plan\" ? \"plan\" : \"unshaped\" };"],
  [90, "drill-classes", DRILL_JS, "fill(d.noStructure, { n: F.num(res.body.x.searched) })", "d.noStructure"],
  [37, "drill-focus", DRILL_JS, "if (dlg.showModal && !dlg.open) dlg.showModal();\n      select(\"prints\");", "dlg.setAttribute(\"open\", \"\");\n      select(\"prints\");"],
  [38, "drill-prints", DRILL_JS, "p.canceled ? d.cancelled : sgn(p.side)", "sgn(p.side)"],
  [103, "drill-minutes", DRILL_JS, "net \" + F.num(x.cum[i], true)", "net \" + F.num(x.cum[i + 1], true)"],
  [104, "drill-minutes", DRILL_JS, "\" \\u00b7 net \" + F.num(x.cum[i], true)", "\"\""],
  [125, "drill-profile", DRILL_JS, "text: price(q.px), \"text-anchor\"", "text: money(q.px), \"text-anchor\""],
  [105, "drill-minutes", DRILL_JS, "W < 520 ? 7200000 : 3600000)", "W < 520 ? 7200000 : 36000000)"],
  [106, "drill-minutes", DRILL_JS, "    note(\"Cumulative ask side minus bid side, in contracts.\");\n  }", "    note(\"Cumulative ask side minus bid side contracts. \" + ((copy().states || {})[\"no-unit\"] || \"\"));\n  }"],
  [107, "drill-minutes", DRILL_JS, "role: \"group\", tabindex: \"0\", ", "role: \"group\", "],
  [108, "drill-minutes", DRILL_JS, "      s(\"text\", { x: 4, y: py(0) + 4, text: \"0\" }, svg);\n", ""],
  [112, "drill-minutes", "flows-flowlab.css", ".dr-b svg:focus-visible { outline: var(--focus-ring); outline-offset: -2px; }\n", ""],
  [42, "ticker-field", FLOWLAB_JS, 'if (v && !TICKER_RE.test(v)) { $("flStatus").textContent = "Unknown ticker"; $("flT").setAttribute("aria-invalid", "true"); return false; }', ""],
];

const ONLY = process.env.FLOWLAB_ONLY ? new RegExp(process.env.FLOWLAB_ONLY) : null;
const browser = await launch();
try {
  for (const name of Object.keys(CHECKS)) {
    if (ONLY && !ONLY.test(name)) continue;
    const bad = await CHECKS[name](browser, {});
    if (ONLY && bad.length) console.log(name + ": " + bad.join("; "));
    else ok(bad.length === 0, name + ": " + bad.join("; "));
  }
  for (const [n, check, file, from, to] of MUTANTS) {
    if (ONLY && !ONLY.test(String(n)) && !ONLY.test(check + "!")) continue;
    const parts = {};
    const pairs = Array.isArray(from) ? from : [[from, to]];
    parts[file] = (src) => {
      let out = src;
      for (const [a, b] of pairs) {
        const at = out.split(a).length - 1;
        if (at !== 1) throw new Error("planted build " + n + " matches " + at + " times");
        out = out.replace(a, () => b);
      }
      return out;
    };
    const bad = await CHECKS[check](browser, parts).catch((e) => ["threw " + e.message]);
    ok(bad.length > 0, "planted build " + n + " survived " + check);
  }
} finally {
  await browser.close();
}
console.log("flows-flowlab-render: " + checks + " checks");
