import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const TABLE = read("assets/js/flows-lux-table.js"), UI = read("assets/js/flows-ui.js"), LUX = read("assets/js/flows-lux.js");
const CSS = ["base", "flows", "flows-d2", "flows-lux"].map((n) => read(`assets/css/${n}.css`)).join("\n").replace(/url\([^)]*\)/g, "none");
let checks = 0;
const WASH = 8, FACE = "GoogleSans-latin.woff2";
const planted = (text, patch) => { let t = text; for (const [a, b] of patch) { assert.equal(t.split(a).length, 2, "anchor once: " + a.slice(0, 80)); t = t.replace(a, b); } return t; };
const pureOf = (patch = []) => { const ctx = { globalThis: {} }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(planted(TABLE, patch), ctx); return ctx.__LuxTableTest; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function judgePure(T) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); }, r = rng(11);
  for (let k = 0; k < 400; k++) {
    const cols = Array.from({ length: 2 + Math.floor(8 * r()) }, (_, i) => ({ k: "c" + i, p: i === 0 ? 0 : Math.floor(5 * r()), min: 20 + Math.floor(90 * r()) })), W = 40 + Math.floor(900 * r());
    const order = cols.map((c, i) => [c.p, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((q) => q[1]), must = cols.filter((c) => c.p === 0).length;
    let n = cols.length;
    const width = (m) => order.slice(0, m).reduce((s, i) => s + cols[i].min, 0) + 12 * (m - 1);
    while (n > must && width(n) > W) n--;
    const want = new Set(order.slice(0, n));
    t(T.fitColumns(cols, W).map((c) => c.k).join() === cols.filter((c, i) => want.has(i)).map((c) => c.k).join(), "columns leave by priority, the last first, and only when they do not fit");
  }
  for (let k = 0; k < 400; k++) {
    const cols = Array.from({ length: 2 + Math.floor(5 * r()) }, (_, i) => { const min = 40 + Math.floor(90 * r()), lo = r() < 0.7 ? min - Math.floor(30 * r()) : 0; return { k: "c" + i, p: i < 2 ? 0 : Math.floor(3 * r()), min, lo, w: `minmax(${min}px, 1fr)` }; }), W = 90 + Math.floor(500 * r()), gap = r() < 0.5 ? 8 : 12;
    const got = T.fitColumns(cols, W, gap), at = got.map((g) => cols.find((c) => c.k === g.k)), sum = (list, of) => list.reduce((a, c) => a + of(c) + gap, -gap), least = (c) => c.lo || c.min, full = sum(at, (c) => c.min), low = sum(at, least);
    t(got.every((g, i) => g.min <= at[i].min && g.min >= least(at[i])), "a column gives up to its least width and no further");
    t(low > W || sum(got, (c) => c.min) <= W, "what is missing is taken where it can be given, and the row fits");
    t(full > W || got.every((g, i) => g.min === at[i].min), "with room for all, no column gives");
    const over = full - W, give = full - low;
    t(full <= W || low > W || got.every((g, i) => Math.abs((at[i].min - g.min) - (at[i].min - least(at[i])) * over / give) < 1.0001), "each gives its part, by what it has to give");
    t(got.every((g) => g.w === `minmax(${g.min}px, 1fr)`), "and its track is as wide as it says");
    t(cols.every((c) => got.some((g) => g.k === c.k) || (c.p > 0 && sum(at.concat(c), (q) => q.min) > W) || cols.some((d) => (d.p < c.p || (d.p === c.p && d.k < c.k)) && !got.some((g) => g.k === d.k))), "none leaves that fits at its full width");
    t(at.every((c) => !c.p) || full <= W, "no column is squeezed to keep one that may leave");
  }
  for (let H = 30; H < 700; H += 7) for (const row of [22, 24, 44]) {
    let n = 1;
    while (18 + (n + 1) * row - 1 <= H) n++;
    t(T.rowsThatFit(H, 18, row, 999) === n && T.rowsThatFit(H, 18, row, 3) === Math.min(3, n), "as many rows as the box holds and no more");
  }
  for (let n = 1; n < 40; n++) { const h = T.rowHeight(500, 18, n, 22, 40); t(h >= 22 && h <= 40 && (h === 22 || 18 + n * h <= 500) && (h === 40 || 18 + n * (h + 1) > 500), "rows grow to fill the box inside their bounds"); }
  t(T.rowHeight(280, 18, 37, 24, 30) === 26 && T.rowHeight(280, 18, 10, 24, 30) === 26 && T.rowHeight(280, 18, 11, 24, 30) === 26 && T.rowHeight(30, 18, 37, 24, 30) === 24, "a list longer than its box still ends at the edge of the box");
  for (let k = 0; k < 120; k++) {
    const rows = Array.from({ length: 30 }, (_, i) => ({ i, v: r() < 0.2 ? null : Math.round(6 * r()), s: "abcde"[Math.floor(5 * r())] })), was = JSON.stringify(rows);
    for (const first of ["asc", "desc"]) {
      const out = T.sortRows(rows, (q) => q.v, first), known = out.filter((q) => q.v !== null), none = out.slice(known.length), up = first === "asc" ? 1 : -1;
      t(out.length === 30 && none.every((q) => q.v === null) && none.every((q, i) => !i || none[i - 1].i < q.i), "absent figures stay last, whichever way the column runs");
      t(known.every((q, i) => !i || up * (q.v - known[i - 1].v) > 0 || (q.v === known[i - 1].v && q.i > known[i - 1].i)), "in order, and equal rows keep their own order");
      const words = T.sortRows(rows, (q) => q.s, first);
      t(words.every((q, i) => !i || (first === "asc" ? q.s >= words[i - 1].s : q.s <= words[i - 1].s)), "words sort as words");
    }
    t(JSON.stringify(rows) === was, "the rows handed in are not reordered");
  }
  for (const [was, now, read, gone, want] of [["abcd", "axycbd", -1, "", "abcd"], ["ab", "xab", -1, "", "ab"], ["ab", "bza", -1, "", "abz"], ["cba", "abc", -1, "", "cba"], ["", "pq", -1, "", "pq"], ["ab", "aklbm", -1, "", "abm"], ["abcd", "abxcd", 1, "", "abxcd"], ["abcd", "xabcd", 1, "", "abcd"], ["abc", "ac", 0, "b", "abc"], ["abc", "ac", 0, "", "ac"], ["abc", "acz", 0, "b", "abcz"], ["Pabc", "PcbaNd", 1, "", "PabcNd"], ["PabNc", "PbaQeNc", 1, "", "PabQeNc"]]) {
    t(T.holdOrder([...was], [...now], (c) => gone.includes(c), read, (c) => c !== c.toLowerCase()).join("") === want, "held rows keep their places, a new row shows only below the one read: " + now + " over " + was + " at " + read);
  }
  const count = T.numbered();
  t([count("a"), count("a"), count("b"), count("a")].join() === "a#0,a#1,b#0,a#2", "two rows that say the same are two rows");
  for (const w of [72, 96, 140]) {
    const c = (w - 1) / 2, a = T.impliedDay(w, 0.02, 0.02), b = T.impliedDay(w, -0.01, 0.02), d = T.impliedDay(w, 0.09, 0.02);
    t(Math.abs(a.at - a.hi) < 1e-9 && Math.abs(a.hi - (c + c / 2)) < 1e-9 && a.past === false, "one implied day stands on the bracket");
    t(Math.abs(b.at - (c - c / 4)) < 1e-9 && b.z === -0.5, "half of one stands halfway to it, on its own side");
    t(d.at === w - 2 && d.past === true, "beyond two it stays inside the cell and says so");
    const p = T.impliedPast(w, 0.1, -0.05, 0.2);
    t(Math.abs(p.im - (c - 1) / 2) < 1e-9 && Math.abs(p.past - (c - 1) / 4) < 1e-9, "the implied and the past move share one scale, either sign");
  }
  t([[null, 0.02], [0.01, null], [0.01, 0], [NaN, 0.02]].every(([v, im]) => T.impliedDay(90, v, im) === null) && T.impliedPast(90, null, 0.1, 0.2) === null && T.impliedPast(90, 0.1, null, 0.2).past === null, "an absent input draws nothing");
  for (const [name, want] of [["The Quill Companies Inc", "Quill"], ["Orbel International Inc", "Orbel"], ["Vantor Technologies, Inc. Class A Common Stock", "Vantor"], ["Hale & Company", "Hale"], ["Hale and Company", "Hale"], ["Hale Rand", "Hale Rand"], ["Hale & Hale", "Hale & Hale"], ["Norrin Semiconductors N.V.", "Norrin"], ["Teal Holdings plc American Depositary Shares", "Teal"], ["3Q Company", "3Q Company"], ["International Reeds Co", "International Reeds"], ["", ""], [null, ""]])
    t(T.plainName(name) === want && T.plainName(want) === want, "a company goes by its plain name: " + want);
  return bad;
}

const browser = await launch();
const NAMES = Array.from({ length: 40 }, (_, i) => "SYT" + String(100 + i));
const rowsOf = (seed) => { const r = rng(seed); return NAMES.map((t, i) => ({ t, px: 20 + 400 * r(), chg: i === 5 ? null : 0.06 * (r() - 0.5), im: i === 7 ? null : 0.012 + 0.02 * r(), net: i === 6 ? null : Math.round(9e6 * (r() - 0.5)), s: Math.round(200 * (r() - 0.5)), cl: i === 8 ? [] : Array.from({ length: 42 }, () => r()), q: i === 9 ? null : r() })); };
const pct = (v) => { if (v === null) return "\u2014"; const q = (Math.round(Math.abs(v) * 1e4 + 1e-7) / 100).toFixed(2); return (Number(q) === 0 ? "" : v < 0 ? "\u2212" : "+") + q + "%"; };
const namesOn = (page) => () => page.evaluate(() => [...document.querySelectorAll(".lx-tk")].map((e) => e.textContent).join());
const struck = (page) => page.evaluate(() => [...document.querySelectorAll(".lx-tb > .lx-tr[data-gone] .lx-tk")].map((e) => e.textContent).join());
const best = (list) => list.map((q, i) => [q.t, q.net, i]).sort((a, b) => (a[1] === null) - (b[1] === null) || b[1] - a[1] || a[2] - b[2]).map((q) => q[0]);
const turnedOf = (list) => list.map((q) => ({ ...q, net: q.net === null ? null : -q.net }));
const SORT_NET = '[role=columnheader][data-k="net"] button';

async function mount(o = {}) {
  const context = await browser.newContext({ viewport: { width: o.touch ? 390 : 1280, height: 800 }, hasTouch: !!o.touch, isMobile: !!o.touch, reducedMotion: o.calm ? "reduce" : "no-preference" }), page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (o.late) await page.route("https://late.test/late.woff2", async (route) => { await o.late; await route.fulfill({ path: path.join(ROOT, "assets/fonts/" + FACE), contentType: "font/woff2", headers: { "Access-Control-Allow-Origin": "*" } }); });
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}${o.late ? '@font-face{font-family:"Late";src:url(https://late.test/late.woff2)}body{--font-text:"Late",monospace!important;font-family:"Late",monospace!important}' : ""}</style><body class="flows-body" data-design="2" data-lux="1"><main id="flowsMain" style="padding:20px"><div id="host" style="width:${o.w || 900}px;height:${o.h || 420}px"></div></main></body>`, { waitUntil: o.late ? "domcontentloaded" : "load" });
  for (const text of [UI, LUX, planted(TABLE, o.patch || [])]) await page.addScriptTag({ content: text });
  if (o.css) await page.evaluate((css) => { document.querySelector("style").textContent = css; }, planted(CSS, o.css));
  if (o.served) await page.evaluate((served) => { let at = false; const read = (k) => (t) => (at && served[t] ? served[t][k] : null); window.FlowsUI = Object.freeze({ ...window.FlowsUI, asset: { name: read(0), short: read(1), mark: () => null, load: () => Promise.resolve().then(() => { at = true; }) } }); }, o.served);
  await page.evaluate(([rows, how]) => {
    const { table, cell: C } = window.FlowsUI.luxTable;
    window.said = [];
    window.picked = 0;
    window.T = table(document.getElementById("host"), {
      label: "Rows", sorts: true, key: (r) => r.t, href: how.button ? null : (r) => "#" + r.t, said: (r) => "Open " + r.t, scroll: !!how.scroll, fill: how.fill || null, peek: (r) => window.said.push(r ? r.t : null), pick: how.pick ? () => { window.picked++; if (window.next) window.T.set(window.next); return how.pick !== "no"; } : null, hold: how.hold === "fn" ? () => window.holding : how.hold === "off" ? false : undefined, note: how.note ? document.body.appendChild(Object.assign(document.createElement("span"), { id: "since" })) : undefined, count: (n) => { window.counted = n; }, fit: (n, all) => { window.fitted = [n, all]; },
      cols: [{ ...C.rank(), p: 5 }, how.lead ? { ...C.name({ min: how.lead }), w: how.lead + "px" } : C.name({ min: 130 }), C.spark((r) => ({ values: r.cl, tone: r.chg >= 0 ? "up" : "down" }), { p: 3 }), C.price(), C.day(), C.implied((r) => ({ v: r.chg, im: r.im }), { p: 2 }), C.money((r) => r.net, { p: 1 }), C.share((r) => ({ v: r.q }), { k: "q", t: "Rank", p: 4, l: true, room: 26 }), C.score()].concat(how.probe ? [{ k: "d", t: "Above", min: 24, f: (n, r, c) => { n.textContent = c.above ? c.above.t : ""; } }] : []),
    });
    window.T.set(rows);
  }, [o.rows || rowsOf(3), { scroll: o.scroll, fill: o.fill, pick: o.pick, button: o.button, hold: o.hold, note: o.note, lead: o.lead, probe: o.probe }]);
  return { page, context, errors };
}

const BLOCKS = ["widths", "marks", "hold", "fill", "acts", "keys", "departed", "shifted", "seats", "cramped", "cap", "lever", "newcomers", "glide", "bands", "lettering", "evil", "served"];

async function judgePage({ patch, css, first } = {}) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); }, rows = rowsOf(3), o = { patch, css };
  const blocks = {
    widths: async () => {
      for (const [w, h, touch] of [[1100, 420, false], [620, 300, false], [430, 500, false], [342, 420, true]]) {
        const { page, context, errors } = await mount({ ...o, w, h, touch });
        const got = await page.evaluate(() => {
          const host = document.getElementById("host").getBoundingClientRect(), root = document.querySelector(".lx-table"), head = [...root.querySelectorAll("[role=columnheader]")], body = [...root.querySelectorAll(".lx-tb > [role=row]")], R = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; };
          return { sorts: [...root.querySelectorAll(".lx-ts")].map((e) => e.getBoundingClientRect().height), role: root.getAttribute("role"), label: root.getAttribute("aria-label"), groups: root.querySelectorAll("[role=rowgroup]").length, heads: head.map((e) => [e.dataset.k, e.textContent, ...R(e)]), n: body.length, host: [host.left, host.right, host.top, host.bottom],
            rows: body.map((e) => ({ box: R(e), over: e.scrollWidth - e.clientWidth, go: e.querySelector(".lx-go").getAttribute("aria-label"), href: e.querySelector(".lx-go").getAttribute("href"), hit: R(e.querySelector(".lx-go")), cells: [...e.querySelectorAll("[role=cell]")].map((c) => [c.dataset.k, c.textContent, ...R(c), c.scrollWidth - c.clientWidth, c.querySelector("svg") ? c.querySelector("svg").getBoundingClientRect().left : null, c.querySelector("svg") ? c.querySelector("svg").getBoundingClientRect().width - Number(c.querySelector("svg").getAttribute("width")) : null]) })), shown: window.T.shown };
        });
        const T = pureOf(), meant = T.fitColumns([{ k: "i", p: 5, min: 18 }, { k: "t", min: 130 }, { k: "sp", p: 3, min: 72 }, { k: "px", min: 56 }, { k: "chg", min: 54 }, { k: "z", p: 2, min: 72 }, { k: "net", p: 1, min: 72 }, { k: "q", p: 4, min: 76 }, { k: "s", min: 40 }], w).map((c) => c.k);
        const rh = touch ? 44 : 24;
        t(got.role === "table" && got.label === "Rows" && got.groups === 2, "a table to a screen reader");
        t(got.heads.map((c) => c[0]).join() === meant.join(), `${w}: the columns that fit, in their order`);
        t(got.sorts.length > 2 && got.sorts.every((x) => x >= 23.5), `${w}: a heading that sorts is 24 pixels tall or more`);
        t(got.n === T.rowsThatFit(h, 24, rh, 40) && got.shown === got.n, `${w}: the rows that fit (${got.n})`);
        t(got.rows.every((q) => q.box[3] <= got.host[3] + 1 && q.over <= WASH && q.box[1] <= got.host[1] + 0.5), `${w}: nothing leaves the box`);
        t(got.rows.every((q) => q.cells.every((c, j) => Math.abs(c[2] - got.heads[j][2]) < 0.6 && Math.abs(c[3] - got.heads[j][3]) < 0.6)), `${w}: every cell stands under its heading`);
        t(got.rows.every((q) => q.cells.every((c) => c[7] === null || c[7] >= c[2] - 0.6)), `${w}: no picture starts left of its column`);
        const squeezed = got.rows.flatMap((q, i) => q.cells.filter((c) => c[8] !== null && (c[8] > 0.6 || c[8] < -4)).map((c) => `${rows[i].t} ${c[0]} ${c[1]} by ${c[8].toFixed(1)} of ${(c[3] - c[2]).toFixed(1)}`));
        t(!squeezed.length, `${w}: a picture is shown as wide as it was drawn, and gives a figure of three signs four pixels at most (${squeezed.slice(0, 3).join("; ")})`);
        t(got.rows.every((q) => Math.abs(q.box[3] - q.box[2] - rh) < 0.6 && q.hit[3] - q.hit[2] >= (touch ? 43.5 : 23.5) && Math.abs(q.hit[0] - q.box[0] + WASH) < 0.6 && Math.abs(q.hit[1] - q.box[1] - WASH) < 0.6), `${w}: one row height, and the whole row is the target`);
        got.rows.forEach((q, i) => {
          const r = rows[i], cell = Object.fromEntries(q.cells.map((c) => [c[0], c[1]]));
          t(q.go === "Open " + r.t && q.href === "#" + r.t && cell.t.includes(r.t), "each row names and opens its own name");
          t(cell.px === r.px.toFixed(2) && cell.chg === pct(r.chg), "price and change are the row's: " + cell.chg + " " + pct(r.chg));
          t(cell.s === (r.s === 0 ? "0" : (r.s < 0 ? "\u2212" : "+") + Math.abs(r.s)), "so is the score");
          if (cell.net !== undefined) t(r.net === null ? cell.net === "\u2014" : cell.net.startsWith(r.net < 0 ? "\u2212$" : "+$"), "an absent figure is a dash and a sum keeps its sign");
          if (cell.sp !== undefined && !r.cl.length) t(cell.sp === "\u2014", "a name with no closes draws no line");
        });
        t(!errors.length, "no error: " + errors.slice(0, 2).join(" "));
        await context.close();
      }
    },
    marks: async () => {
      const { page, context } = await mount({ ...o, w: 1100, h: 420 });
      const marks = await page.evaluate(() => [...document.querySelectorAll('.lx-tb [data-k="z"]')].map((c) => { const svg = c.querySelector("svg"), ps = [...svg.querySelectorAll("path")].map((p) => p.getAttribute("d")); return { w: Number(svg.getAttribute("width")), ps, title: c.title, text: c.textContent }; }));
      marks.forEach((m, i) => {
        const r = rows[i];
        if (r.chg === null || r.im === null) { t(m.text === "\u2014" && m.ps.length === 0 && m.title.length > 8, "no implied day without both figures, and the reason"); return; }
        const c = (m.w - 1) / 2, x = Math.max(1, Math.min(m.w - 2, c + r.chg / r.im * c / 2)), at = Number(/^M([\d.]+)/.exec(m.ps[m.ps.length - (Math.abs(r.chg / r.im) > 2 ? 2 : 1)])[1]);
        t(Math.abs(at - x) < 0.11, "today stands where its share of the implied day puts it");
        t(m.title.includes((Math.round(Math.abs(r.chg / r.im) * 10 + 1e-9) / 10).toFixed(1)), "and the cell says it in words");
      });
      await page.evaluate(() => { window.muts = []; new MutationObserver((l) => l.forEach((m) => { const e = m.target.nodeType === 3 ? m.target.parentElement : m.target; const c = e && e.closest("[role=cell]"); window.muts.push(c ? c.closest("[role=row]").querySelector(".lx-tk").textContent + ":" + c.dataset.k : e.className || e.tagName); })).observe(document.querySelector(".lx-tb"), { subtree: true, childList: true, characterData: true, attributes: true }); });
      const same = rows.map((r) => ({ ...r }));
      await page.evaluate((x) => window.T.set(x), same);
      t((await page.evaluate(() => new Promise((q) => setTimeout(() => q(window.muts.length), 60)))) === 0, "the same rows write nothing");
      const bare = () => page.evaluate(() => { const c = [...document.querySelectorAll(".lx-tb > .lx-tr")].find((e) => e.querySelector(".lx-tk").textContent === "SYT108").querySelector('[data-k="sp"]'); return [c.textContent, c.title, c.querySelectorAll("svg").length].join("|"); });
      t((await bare()) === "\u2014|No closes for this name|0", "a name with no closes keeps its dash and its reason, repaint after repaint: " + (await bare()));
      await page.waitForTimeout(2600);
      const next = rows.map((r, i) => (i === 3 ? { ...r, px: r.px + 1 } : { ...r }));
      await page.evaluate((x) => window.T.set(x), next);
      const seen = await page.evaluate(() => new Promise((q) => setTimeout(() => q([...new Set(window.muts)]), 60)));
      t(seen.length === 1 && seen[0] === "SYT103:px", "a new price writes its own cell alone: " + seen.join(", "));
      t((await page.evaluate(() => document.querySelectorAll("[data-chg]").length)) === 1, "and that cell lights once");
      await page.waitForTimeout(1300);
      t((await page.evaluate(() => document.querySelectorAll("[data-chg]").length)) === 0, "then rests");
      await page.evaluate((x) => window.T.set(x), rows.map((r, i) => (i === 8 ? { ...r, cl: rows[0].cl } : r)));
      t((await bare()) === "||1", "closes that arrive take the dash and the reason away: " + (await bare()));

      await page.focus(".lx-go");
      for (const [key, want] of [["ArrowDown", 1], ["ArrowDown", 2], ["ArrowUp", 1], ["End", -1], ["Home", 0]]) { await page.keyboard.press(key); t(await page.evaluate((k) => { const all = [...document.querySelectorAll(".lx-go")]; return document.activeElement === all[k < 0 ? all.length + k : k]; }, want), key + " moves between rows"); }
      t((await page.evaluate(() => { const c = getComputedStyle(document.activeElement); return c.outlineStyle !== "none" && parseFloat(c.outlineWidth) >= 2; })), "the row in focus shows it");
      t((await page.evaluate(() => window.said.slice(-1)[0])) === "SYT100", "and is the row the page previews");
      const order = async () => page.evaluate(() => ({ t: [...document.querySelectorAll(".lx-tk")].map((e) => e.textContent), s: [...document.querySelectorAll("[role=columnheader]")].map((e) => [e.dataset.k, e.getAttribute("aria-sort")]).filter((q) => q[1]), f: document.activeElement.closest("[role=columnheader]") ? document.activeElement.closest("[role=columnheader]").dataset.k : null }));
      const reported = () => page.evaluate(() => window.T.rows.map((r) => r.t).join());
      const by = (way) => rows.map((r, i) => [r.t, r.net, i]).sort((a, b) => (a[1] === null) - (b[1] === null) || (way === "asc" ? a[1] - b[1] : b[1] - a[1]) || a[2] - b[2]).map((q) => q[0]);
      for (const [say, want] of [["descending", by("desc")], ["ascending", by("asc")], [null, NAMES]]) {
        await page.click(SORT_NET);
        const q = await order();
        t(q.t.join() === want.slice(0, q.t.length).join() && (say ? q.s.join() === "net," + say : !q.s.length) && q.f === "net", "a heading sorts the whole list, " + (say || "then lets go") + ", and keeps the focus");
        t((await reported()) === want.join(), "and the table reports every row in the order it shows them, " + (say || "as handed in"));
      }
      await page.evaluate(() => { document.getElementById("host").style.width = "430px"; });
      await page.waitForFunction(() => document.querySelectorAll("[role=columnheader]").length < 6, null, { timeout: 5000 }).catch(() => {});
      t((await page.evaluate(() => document.querySelectorAll("[role=columnheader]").length < 6 && [...document.querySelectorAll(".lx-tb > *")].every((e) => e.scrollWidth <= e.clientWidth + 8))), "a narrower box drops columns, not figures");
      await context.close();
    },
    hold: async () => {
      const { page, context } = await mount({ ...o, w: 1100, h: 420 }), names = namesOn(page);
      await page.click(SORT_NET);
      await page.waitForTimeout(2600);
      const was = await names(), turned = turnedOf(rows);
      await page.hover(".lx-tb > .lx-tr:nth-child(4)");
      await page.evaluate((x) => window.T.set(x), turned);
      t((await names()) === was && (await page.evaluate(() => document.querySelector('.lx-tb [data-k="net"]').textContent[0])) === "\u2212", "rows keep their places while the pointer rests on them, and their figures still turn");
      const line = was.split(","), [one, two] = line, guest = { ...turned[0], t: "SYZ900", net: 1e12 }, stood = () => page.evaluate(() => { const e = document.querySelector(".lx-tb > .lx-tr:nth-child(4)"), r = document.createRange(); r.selectNodeContents(document.querySelector('.lx-th .lx-tc[data-k="t"]').firstChild); const b = r.getBoundingClientRect(); return [e.querySelector(".lx-tk").textContent, e.getBoundingClientRect().top, document.querySelector(".lx-th").getBoundingClientRect().height, b.left, b.top, b.width].join(" "); }), seat = await stood();
      const since = () => page.evaluate(() => { const n = document.querySelector(".lx-since"); return n && n.textContent ? [n.textContent, n.closest(".lx-tc").dataset.k, n.title].join("|") : ""; });
      t((await since()) === "" && (await page.evaluate(() => [...document.querySelectorAll(".lx-since")].every((n) => getComputedStyle(n).display === "none"))), "with nothing waiting, the heading says nothing");
      await page.evaluate((x) => window.T.set(x), turned.flatMap((q) => (q.t === one ? [q, guest] : [q])));
      t((await names()) === was && (await stood()) === seat, "a row that would join above the pointer waits for it to leave, so nothing moves under it: " + seat + " then " + (await stood()));
      t((await since()) === "1 new|t|", "and the heading of the names says one waits: " + (await since()));
      await page.evaluate((x) => window.T.set(x), turned.flatMap((q) => (q.t === two ? [] : q.t === one ? [q, guest] : [q])));
      t((await since()) === "1 new|t|" && (await struck(page)) === two && (await stood()) === seat, "with one waiting and one gone, the heading counts the one not seen and the other is struck: " + (await since()) + " / " + (await struck(page)));
      await page.evaluate((x) => window.T.set(x), turned.filter((q) => q.t !== two));
      t((await since()) === "" && (await struck(page)) === two, "and a row that only left adds no words: " + (await since()));
      t((await names()) === was && (await stood()) === seat && (await page.evaluate((x) => [...document.querySelectorAll(".lx-tb > .lx-tr[data-gone]")].map((e) => e.querySelector(".lx-tk").textContent + "|" + e.getAttribute("aria-description") + "|" + (e.querySelector("[data-lead]") ? getComputedStyle(e.querySelector("[data-lead]")).textDecorationLine : "no lead")).join() === x, two + "|Left the list; held while you read|line-through")), "a row that leaves holds its place, struck through, until the pointer does");
      await page.evaluate((x) => window.T.set(x), turned);
      await page.mouse.move(2, 2);
      await page.waitForTimeout(120);
      const now = await names();
      t(now !== was && now === best(turned).slice(0, now.split(",").length).join() && (await struck(page)) === "", "and take the new order when it leaves");
      t((await since()) === "", "with the words gone: " + (await since()));
      await page.hover(".lx-tb > .lx-tr:nth-child(2)");
      const [p, q] = (await names()).split(",");
      await page.evaluate((x) => window.T.set(x), Array.from({ length: 9 }, (_, i) => ({ ...rows[i], t: i === 0 ? p : i === 1 ? q : "SYZ" + (900 + i), net: 1e6 * i })));
      t((await names()) === ["SYZ908", "SYZ907", "SYZ906", "SYZ905", "SYZ904", "SYZ903", "SYZ902", q, p].join(), "another list is another order, pointer or no");
      await context.close();
      const apart = await mount({ ...o, w: 430, h: 420, note: true });
      await apart.page.waitForTimeout(2600);
      await apart.page.hover(".lx-tb > .lx-tr:nth-child(4)");
      await apart.page.evaluate((x) => window.T.set(x), [{ ...rows[0], t: "SYZ900" }].concat(rows));
      t((await apart.page.evaluate(() => document.getElementById("since").textContent + "|" + document.querySelectorAll(".lx-th .lx-since").length)) === "1 new|0", "a page that gives its own place for the words has them there");
      await apart.context.close();
    },
    fill: async () => {
      const few = rows.slice(0, 8), { page, context } = await mount({ ...o, w: 1100, h: 420, rows: few, fill: [22, 40], pick: true }), names = namesOn(page);
      const height = () => page.evaluate(() => document.querySelector(".lx-table").style.getPropertyValue("--lx-row"));
      const size = async (side, px) => { await page.evaluate(([k, v]) => { document.getElementById("host").style[k] = v + "px"; }, [side, px]); await page.waitForTimeout(150); };
      await page.click(SORT_NET);
      await page.waitForTimeout(2600);
      const line = (await names()).split(","), nets = few.map((q) => q.net).filter((v) => v !== null).sort((a, b) => b - a), guest = { ...few[0], t: "SYZ901", net: (nets[3] + nets[4]) / 2 }, joined = [...line.slice(0, 4), "SYZ901", ...line.slice(4)];
      await page.hover(".lx-tb > .lx-tr:nth-child(2)", { position: { x: 100, y: 8 } });
      await page.evaluate((x) => window.T.set(x), few.concat(guest));
      t((await names()) === joined.join(), "a row that joins below the one read shows in its place: " + (await names()));
      const gone = line[5], less = few.filter((q) => q.t !== gone).concat(guest), tall = await height();
      await page.evaluate((x) => window.T.set(x), less);
      const held = await page.evaluate(() => ({ shown: window.T.shown, fitted: window.fitted, counted: window.counted, painted: window.T.painted.map((r) => r.t).join(), live: window.T.live.map((r) => r.t).join(), rows: window.T.rows.map((r) => r.t).join() }));
      const left = joined.filter((x) => x !== gone);
      t((await names()) === joined.join() && (await struck(page)) === gone, "and a row that leaves holds its place");
      t(held.shown === left.length && held.painted === left.join() && held.fitted.join() === [left.length, less.length].join(), "a row that left is not counted: " + held.shown + " of " + held.fitted.join());
      t(held.live === best(less).join() && held.rows === joined.join(), "the table reports what it shows, and the data without what left");
      t(held.counted === joined.length, "the box is sized for every row it shows, the one that left too: " + held.counted);
      await size("width", 430);
      t((await names()) === joined.join() && (await struck(page)) === gone, "and a box that changes its columns keeps it, struck");
      await size("width", 1100);
      await page.setViewportSize({ width: 1280, height: 700 });
      await size("height", 340);
      t((await height()) !== tall && (await struck(page)) === gone && (await names()) === joined.join(), "but a window that changes its shape fits them again, struck row and all: " + (await height()));
      await page.setViewportSize({ width: 1280, height: 800 });
      await size("height", 420);
      await size("height", 300);
      const cut = await names();
      t((await height()) === tall && cut.split(",").length < joined.length && joined.join().startsWith(cut), "rows keep their height while they are held: " + tall + " then " + (await height()));
      await size("height", 420);
      await page.keyboard.press("Escape");
      const sunk = less.map((q) => (q.t === line[0] ? { ...q, net: -1e12 } : q));
      await page.evaluate((x) => window.T.set(x), sunk);
      t((await names()) === best(sunk).join() && (await struck(page)) === "", "Escape pressed elsewhere lets the new order in, pointer or no");
      await page.mouse.move(2, 2);
      await size("height", 200);
      t((await height()) !== tall, "and with nothing struck the rows fit their box again: " + (await height()));
      await size("height", 420);
      await page.waitForTimeout(1600);
      await page.hover(".lx-tb > .lx-tr:nth-child(2)");
      const turned = turnedOf(less);
      await page.evaluate((x) => { window.next = x; }, turned);
      await page.click(".lx-tb > .lx-tr:nth-child(2) .lx-go");
      t((await names()) === best(turned).join(), "a press on a row takes the order its own refresh brings: " + (await names()));
      await context.close();
    },
    acts: async () => {
      const { page, context } = await mount({ ...o, w: 1100, h: 420 }), names = namesOn(page);
      await page.evaluate(() => { const pick = Object.assign(document.createElement("select"), { id: "pick" }); pick.append(new Option("alpha"), new Option("beta")); document.body.append(Object.assign(document.createElement("button"), { id: "out", textContent: "Elsewhere" }), Object.assign(document.createElement("input"), { id: "q" }), pick); history.pushState({}, ""); });
      await page.click(SORT_NET);
      await page.waitForTimeout(2600);
      const was = await names(), turned = turnedOf(rows), top = best(turned).slice(0, was.split(",").length).join();
      await page.hover(".lx-tb > .lx-tr:nth-child(4)");
      const set = (list) => page.evaluate((x) => window.T.set(x), list);
      const holds = async () => { await set(turned); const kept = (await names()) === was; await set(rows); return kept; };
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press("x");
      await page.keyboard.press("ArrowDown");
      t(await holds(), "a letter, or an arrow that scrolls the page, releases nothing");
      await page.focus("#out");
      await page.keyboard.press("x");
      await page.keyboard.press("Control+ArrowDown");
      t(await holds(), "nor a letter, or a key held with Control, on a control elsewhere");
      await page.click(".lx-tb > .lx-tr:nth-child(4) .lx-go", { modifiers: ["Control"] });
      t(await holds(), "nor a row opened in another tab");
      await page.evaluate(() => document.getElementById("out").click());
      t(await holds(), "nor a press no hand made");
      for (const [why, act] of [["an arrow on a control elsewhere", async () => { await page.focus("#out"); await page.keyboard.press("ArrowDown"); }], ["Escape in the table", async () => { await page.focus(".lx-tb > .lx-tr:nth-child(6) .lx-go"); await page.keyboard.press("Escape"); }], ["a search typed elsewhere", async () => { await page.focus("#q"); await page.keyboard.type("a"); }], ["a choice made in a list elsewhere", async () => { await page.focus("#pick"); await page.keyboard.press("b"); }], ["a step back in history", () => page.evaluate(() => new Promise((q) => { addEventListener("popstate", () => q(), { once: true }); history.back(); }))]]) {
        await page.waitForTimeout(1600);
        await act();
        await set(rows);
        await set(turned);
        t((await names()) === top, why + " releases them, after a repaint of the old rows too");
        await set(rows);
      }
      await page.hover(".lx-tb > .lx-tr:nth-child(4)");
      await page.waitForTimeout(1600);
      await set(rows);
      const firm = await names();
      await page.evaluate(() => window.T.release());
      await set(rows);
      await page.waitForTimeout(100);
      await set(turned);
      t((await names()) === top && firm !== top, "a release by the page carries to the rows that follow it");
      await page.waitForTimeout(1600);
      await set(rows);
      t((await names()) === top, "and runs out");
      await context.close();
    },
    keys: async () => {
      const { page, context } = await mount({ ...o, w: 1100, h: 420 }), names = namesOn(page);
      await page.click(SORT_NET);
      await page.waitForTimeout(2600);
      const was = await names(), turned = turnedOf(rows), top = best(turned).slice(0, was.split(",").length).join();
      await page.mouse.move(2, 2);
      await page.focus(".lx-tb > .lx-tr:nth-child(3) .lx-go");
      await page.keyboard.press("ArrowDown");
      await page.evaluate((x) => window.T.set(x), turned);
      t((await names()) === was, "a row in keyboard focus holds the order, no pointer needed");
      const lower = { ...turned[0], t: "SYZ900", net: (turned.find((q) => q.t === was.split(",")[5]).net + turned.find((q) => q.t === was.split(",")[6]).net) / 2 };
      await page.evaluate((x) => window.T.set(x), turned.concat(lower));
      t((await names()).split(",").slice(0, 8).join() === was.split(",").slice(0, 7).concat("SYZ900").join(), "a row that joins below the one in focus takes its place: " + (await names()));
      await page.mouse.move(4, 4);
      await page.evaluate((x) => window.T.set(x), turned);
      t((await names()) === top, "and the mouse, used elsewhere, lets it go");
      await context.close();
    },
    departed: async () => {
      const few = rows.slice(0, 8), { page, context } = await mount({ ...o, w: 1100, h: 420, rows: few, pick: true, button: true, probe: true }), names = namesOn(page);
      await page.waitForTimeout(2600);
      const line = (await names()).split(","), less = few.filter((q) => q.t !== line[4]), back = less.slice().reverse();
      await page.hover(".lx-tb > .lx-tr:nth-child(2)");
      await page.evaluate((x) => window.T.set(x), less);
      await page.evaluate((x) => { window.next = x; }, back);
      t((await page.evaluate(() => [...document.querySelectorAll(".lx-tb .lx-go[aria-disabled=true]")].map((e) => e.closest(".lx-tr").querySelector(".lx-tk").textContent).join())) === line[4], "a row that left says it cannot be pressed");
      const ranks = () => page.evaluate(() => [...document.querySelectorAll('.lx-tb [data-k="i"]')].map((e) => e.textContent).join(" "));
      t((await ranks()) === "1 2 3 4 \u2014 5 6 7", "a row that left has no rank, and those under it close up: " + (await ranks()));
      const at = await page.locator(".lx-tb > .lx-tr:nth-child(5)").boundingBox();
      await page.mouse.click(at.x + 100, at.y + at.height / 2);
      t((await page.evaluate(() => window.picked)) === 0, "and pressing it picks nothing");
      t((await page.evaluate(() => window.said.slice(-1)[0])) === null, "nor previews it");
      await page.evaluate((x) => window.T.set(x), back);
      t((await names()) === line.join(), "nor releases the rows");
      const looks = () => page.evaluate(() => [...document.querySelectorAll(".lx-tb > .lx-tr")].map((e) => [e.querySelector(".lx-tk").textContent, e.title, [...e.querySelectorAll(":scope > .lx-tc")].map((c) => (c.hasAttribute("data-lead") ? "L" : "") + getComputedStyle(c).opacity).join(" ")].join("|")));
      const dim = (await looks()).find((q) => q.startsWith(line[4] + "|")), [, why, cells] = dim.split("|"), rest = (await looks()).filter((q) => q !== dim);
      t(why === "Left the list; held while you read" && cells.split(" ").every((q) => q === (q.startsWith("L") ? "L1" : "0.4")) && cells.split(" ").some((q) => q.startsWith("L")) && rest.every((q) => q.split("|")[1] === "" && !q.includes("0.4")), "a row that left is dimmed past its name and says why, and no other is: " + dim);
      await page.evaluate((x) => window.T.set(x), few);
      const whole = (await looks()).find((q) => q.startsWith(line[4] + "|")).split("|");
      t(whole[1] === "" && !whole[2].includes("0.4") && (await struck(page)) === "", "and one that comes back is whole again");
      await page.evaluate((x) => window.T.set(x), less);
      const gone = await page.locator(".lx-tb > .lx-tr:nth-child(5)").boundingBox();
      await page.mouse.click(gone.x + 100, gone.y + gone.height / 2);
      await page.evaluate(([x, y]) => { window.T.set(x); window.T.set(y); }, [few, back]);
      t((await names()) === line.join(), "a press on a row that has since come back releases nothing either: " + (await names()));
      await page.evaluate((x) => window.T.set(x), few);
      await page.hover(".lx-tb > .lx-tr:nth-child(4)");
      await page.evaluate((x) => window.T.set(x), [rows[8], ...few.filter((q) => q.t !== line[1])]);
      const swapped = [await ranks(), await page.evaluate(() => document.querySelector(".lx-since").textContent), await page.evaluate(() => [...document.querySelectorAll('.lx-tb [data-k="d"]')].map((e) => e.textContent).join(" "))];
      t((await names()) === line.join() && swapped[0] === "2 \u2014 3 4 5 6 7 8" && swapped[1] === "1 new", "a held row's rank is where it stands now, not where it is drawn: " + swapped.join(" | "));
      t(swapped[2] === ["", ...line.slice(0, 7)].join(" "), "and a cell can still tell what is drawn above it: " + swapped[2]);
      await context.close();
      const many = Array.from({ length: 130 }, (_, i) => ({ ...rows[i % 40], t: "SYT" + (200 + i) })), deep = await mount({ ...o, w: 1100, h: 420, rows: many });
      await deep.page.waitForTimeout(2600);
      await deep.page.hover(".lx-tb > .lx-tr:nth-child(3)");
      await deep.page.evaluate((x) => window.T.set(x), [...many.slice(0, 2), ...many.slice(3, 121), many[2], ...many.slice(121)]);
      const far = await deep.page.evaluate(() => { const c = document.querySelector('.lx-tb > .lx-tr:nth-child(3) [data-k="i"]'); return [c.textContent, getComputedStyle(c).overflowX]; });
      t(far[0] === "121" && far[1] === "visible", "a rank that runs to three figures is not cut: " + far.join(" "));
      await deep.context.close();
      const short = await mount({ ...o, w: 1100, h: 144 });
      await short.page.waitForTimeout(2600);
      await short.page.hover(".lx-tb > .lx-tr:nth-child(2)");
      const missed = await short.page.evaluate((x) => { try { window.T.set(x); } catch (error) { return error.message; } return ""; }, rows.filter((q, i) => i !== 30));
      t(!missed && !short.errors.length && (await struck(short.page)) === "" && (await short.page.locator(".lx-tb > .lx-tr").count()) === 5, "a row that left from below the fold is not missed: " + missed);
      await short.context.close();
      for (const pick of [true, "no"]) {
        const link = await mount({ ...o, w: 1100, h: 420, rows: few, pick });
        await link.page.waitForTimeout(2600);
        const seats = (await namesOn(link.page)()).split(",");
        await link.page.hover(".lx-tb > .lx-tr:nth-child(2)");
        await link.page.evaluate((x) => window.T.set(x), few.filter((q) => q.t !== seats[4]));
        const box = await link.page.locator(".lx-tb > .lx-tr:nth-child(5)").boundingBox();
        await link.page.mouse.click(box.x + 100, box.y + box.height / 2);
        await link.page.waitForTimeout(60);
        const got = await link.page.evaluate(() => window.picked + " " + location.hash);
        t(got === (pick === "no" ? "1 #" + seats[4] : "1 "), pick === "no" ? "a link row that left keeps its link: " + got : "a link row that left is handed to the page, which takes it: " + got);
        await link.context.close();
      }
    },
    shifted: async () => {
      const under = (word, list) => [{ t: "=" + word, band: word }, ...list];
      const up = rows.slice(0, 4).map((q) => ({ ...q, chg: 0.011 })), down = rows.slice(4, 8).map((q) => ({ ...q, chg: -0.012 }));
      const { page, context } = await mount({ ...o, w: 1100, h: 420, rows: [...under("Up most", up), ...under("Down most", down)] });
      const read = () => page.evaluate(() => [...document.querySelectorAll(".lx-tb > *")].map((e) => (e.classList.contains("lx-band") ? "[" + e.querySelector("b").textContent + "]" : e.querySelector(".lx-tk").textContent + (e.hasAttribute("data-gone") ? "(" + e.title + "|" + e.getAttribute("aria-description") + ")" : ""))).join(" "));
      const days = () => page.evaluate(() => [...document.querySelectorAll('.lx-tb [data-k="chg"]')].map((e) => e.textContent));
      const third = () => page.evaluate(() => { const e = document.querySelector(".lx-tb > :nth-child(3)"); return e.querySelector(".lx-tk").textContent + "@" + Math.round(e.getBoundingClientRect().top); });
      await page.waitForTimeout(2600);
      await page.hover(".lx-tb > :nth-child(3)");
      const seat = await third(), [a, b, c, d] = up.map((q) => q.t), tail = down.map((q) => q.t).join(" "), said = "Left this group; held while you read";
      await page.evaluate((x) => window.T.set(x), [...under("Up most", up.slice(1)), ...under("Down most", [{ ...up[0], chg: -0.034 }, ...down])]);
      const figures = await days();
      t((await read()) === `[Up most] ${a}(${said}|${said}) ${b} ${c} ${d} [Down most] ${a} ${tail}` && (await third()) === seat, "a row that crossed to another group is struck where it was, says so, and stands under its new heading: " + (await read()));
      t(figures[0] === pct(0.011) && figures[4] === pct(-0.034), "the struck one keeps the figure it had there and the new one has today's: " + figures[0] + " " + figures[4]);
      t(!(await page.evaluate(() => document.querySelector(".lx-since").textContent)), "and no words, for nothing is unseen");
      await page.evaluate((x) => window.T.set(x), [...under("Up most", up.slice(1)), ...under("Down most", [{ ...up[0], chg: -0.034 }, ...down.slice(1)])]);
      t((await read()).includes(`${down[0].t}(Left the list; held while you read|Left the list; held while you read)`), "one that left the list says that instead: " + (await read()));
      await page.mouse.move(2, 2);
      await page.waitForTimeout(120);
      t((await read()) === `[Up most] ${b} ${c} ${d} [Down most] ${a} ${down.slice(1).map((q) => q.t).join(" ")}`, "and the list is laid afresh when the pointer leaves: " + (await read()));
      await context.close();
      const late = await mount({ ...o, w: 1100, h: 420, rows: under("Up most", up) });
      await late.page.waitForTimeout(2600);
      await late.page.hover(".lx-tb > :nth-child(2)");
      const order = () => late.page.evaluate(() => [...document.querySelectorAll(".lx-tb > *")].map((e) => (e.classList.contains("lx-band") ? "[" + e.querySelector("b").textContent + "]" : e.querySelector(".lx-tk").textContent)).join(" "));
      await late.page.evaluate((x) => window.T.set(x), [...under("Up most", [up[1], up[2], up[3], up[0]]), ...under("Down most", down.slice(0, 2))]);
      t((await order()) === `[Up most] ${a} ${b} ${c} ${d} [Down most] ${down[0].t} ${down[1].t}`, "a new heading goes below the whole group being read, not into it: " + (await order()));
      await late.context.close();
    },
    seats: async () => {
      const all = rows.slice(0, 10), { page, context } = await mount({ ...o, w: 1100, h: 420, rows: all.slice(0, 6) }), names = namesOn(page);
      await page.waitForTimeout(2600);
      await page.hover(".lx-tb > .lx-tr:nth-child(2)");
      const line = (await names()).split(","), fresh = turnedOf(all), lost = (list) => list.filter((q) => q.t !== line[5]).slice(0, 6);
      await page.evaluate(([x, y]) => window.T.set(x, { all: y }), [lost(fresh), fresh]);
      const painted = () => page.evaluate(() => window.T.painted.map((r) => r.t).join());
      const net = () => page.evaluate((name) => [...document.querySelectorAll(".lx-tb > .lx-tr")].find((e) => e.querySelector(".lx-tk").textContent === name).querySelector('[data-k="net"]').textContent[0], line[5]);
      t((await names()) === [...line.slice(0, 5), fresh[6].t, line[5]].join() && (await struck(page)) === "", "a name that lost its seat stays as it was, and is not struck: " + (await names()));
      t((await net()) === (all[5].net > 0 ? "\u2212" : "+"), "with today's figure: " + (await net()));
      const own = await page.evaluate((name) => [...document.querySelectorAll(".lx-tb > .lx-tr")].find((e) => e.querySelector(".lx-tk").textContent === name).querySelector('[data-k="i"]').textContent, line[5]);
      t(own === "\u2014", "and no rank, having no seat: " + own);
      t((await painted()) === [...line.slice(0, 5), fresh[6].t].join(), "and is not counted with the seated: " + (await painted()));
      const without = fresh.filter((q) => q.t !== line[2]);
      await page.evaluate(([x, y]) => window.T.set(x, { all: y }), [without.filter((q) => q.t !== line[5]).slice(0, 6), without]);
      t((await struck(page)) === line[2] && (await page.evaluate((name) => [...document.querySelectorAll(".lx-tb > .lx-tr[data-gone]")].every((e) => e.title === "Left the list; held while you read"), line[2])), "one that left the data is struck: " + (await struck(page)));
      await context.close();
    },
    cramped: async () => {
      const { page, context } = await mount({ ...o, w: 1100, h: 420, lead: 44 }), join = [{ ...rows[0], t: "SYZ900" }].concat(rows);
      const look = () => page.evaluate(() => {
        const head = [...document.querySelectorAll(".lx-th .lx-tc")], cell = head.find((e) => e.dataset.k === "t"), n = cell.querySelector(".lx-since"), label = cell.querySelector(".lx-ts"), box = n && n.textContent ? n.getBoundingClientRect() : null;
        return { at: head.map((e) => Math.round(e.getBoundingClientRect().left) + ":" + Math.round(e.getBoundingClientRect().width)).join(), word: n ? n.textContent : "", cut: box ? n.scrollWidth - n.clientWidth : 0, seen: box ? box.width : 0, ink: box ? getComputedStyle(n).color : "", label: getComputedStyle(label).color, name: cell.getAttribute("aria-label") };
      });
      await page.waitForTimeout(2600);
      await page.hover(".lx-tb > .lx-tr:nth-child(4)");
      const was = await look();
      await page.evaluate((x) => window.T.set(x), join);
      const got = await look(), clear = "rgba(0, 0, 0, 0)";
      t(got.word === "1 new" && got.cut <= 0 && got.seen > 20 && got.at === was.at, "in a narrow column the words are whole and no heading moves: " + JSON.stringify(got));
      t(got.label === clear && got.ink !== clear, "they stand where the label stood, which steps aside: " + got.label + " " + got.ink);
      t(got.name === "Name", "and the column keeps its name for a screen reader: " + got.name);
      await page.mouse.move(2, 2);
      await page.waitForTimeout(120);
      const after = await look();
      t(after.word === "" && after.label === was.label && after.label !== clear, "the label is back when the words go: " + after.label);
      await context.close();
      const roomy = await mount({ ...o, w: 1100, h: 420 });
      await roomy.page.waitForTimeout(2600);
      await roomy.page.hover(".lx-tb > .lx-tr:nth-child(4)");
      await roomy.page.evaluate((x) => window.T.set(x), join);
      t(await roomy.page.evaluate((none) => { const cell = document.querySelector('.lx-th .lx-tc[data-k="t"]'), n = cell.querySelector(".lx-since"); return getComputedStyle(cell.querySelector(".lx-ts")).color !== none && n.textContent === "1 new" && n.scrollWidth <= n.clientWidth; }, "rgba(0, 0, 0, 0)"), "with room beside the label, both are read");
      await roomy.context.close();
    },
    cap: async () => {
      const { page, context } = await mount({ ...o, w: 1100, h: 420 }), names = namesOn(page), turned = turnedOf(rows), top = (list) => best(list).slice(0, 6).join();
      await page.evaluate((x) => window.T.set(x, { cap: 6 }), rows);
      await page.click(SORT_NET);
      await page.waitForTimeout(2600);
      t((await names()) === top(rows), "a list kept short shows the top of the whole list in its order: " + (await names()));
      await page.hover(".lx-tb > .lx-tr:nth-child(2)");
      await page.evaluate((x) => window.T.set(x, { cap: 6 }), turned);
      t((await names()) === top(rows) && (await struck(page)) === "", "a row that falls past the cut keeps its place and is not called gone");
      await page.mouse.move(2, 2);
      await page.waitForTimeout(150);
      t((await names()) === top(turned), "and the new top takes over when the pointer leaves");
      await context.close();
    },
    lever: async () => {
      const turned = turnedOf(rows);
      for (const hold of ["fn", "off"]) {
        const { page, context } = await mount({ ...o, w: 1100, h: 420, hold }), names = namesOn(page);
        await page.evaluate(() => { window.holding = true; });
        await page.click(SORT_NET);
        await page.waitForTimeout(2600);
        const was = await names(), top = best(turned).slice(0, was.split(",").length).join();
        await page.hover(".lx-tb > .lx-tr:nth-child(2)");
        if (hold === "fn") {
          await page.evaluate((x) => window.T.set(x), turned);
          t((await names()) === was, "a table that may hold does");
        }
        await page.evaluate((x) => { window.holding = false; window.T.set(x); }, turned);
        t((await names()) === top && (await struck(page)) === "", "one told not to hold takes the order as it comes, pointer or no: " + hold);
        await context.close();
      }
    },
    newcomers: async () => {
      const few = rows.slice(0, 8), { page, context } = await mount({ ...o, w: 1100, h: 420, rows: few, fill: [22, 48] }), names = namesOn(page);
      const height = () => page.evaluate(() => document.querySelector(".lx-table").style.getPropertyValue("--lx-row"));
      await page.waitForTimeout(2600);
      await page.hover(".lx-tb > .lx-tr:nth-child(2)");
      const tall = await height();
      await page.evaluate((x) => window.T.set(x), Array.from({ length: 30 }, (_, i) => ({ ...rows[9], t: "SYZ" + (100 + i) })).concat(few));
      t((await names()) === few.map((q) => q.t).join(), "however many rows join above, none that is held moves: " + (await names()));
      t((await height()) === tall, "nor does any grow or shrink: " + tall + " then " + (await height()));
      await context.close();
    },
    glide: async () => {
      for (const calm of [false, true]) {
        const { page, context } = await mount({ ...o, w: 1100, h: 420, calm }), at = () => page.evaluate(() => [...document.querySelectorAll(".lx-tb > .lx-tr")].map((e) => { const a = e.getAnimations().find((q) => q.effect.getKeyframes().some((k) => k.translate !== undefined)), f = a ? a.effect.getKeyframes()[0].translate.split(" ") : []; return { t: e.querySelector(".lx-tk").textContent, top: e.offsetTop, kept: e.held === true, from: a ? parseFloat(f[1] || "0") : 0, ms: a ? a.effect.getTiming().duration : 0 }; }));
        await page.evaluate(() => { for (const e of document.querySelectorAll(".lx-tb > .lx-tr")) e.held = true; });
        const was = new Map((await at()).map((q) => [q.t, q.top]));
        await page.evaluate(() => document.querySelector('[role=columnheader][data-k="net"] button').click());
        const now = await at(), both = now.filter((q) => was.has(q.t)), moved = both.filter((q) => was.get(q.t) !== q.top);
        t(both.length >= 4 && moved.length >= 3 && both.every((q) => q.kept) && now.some((q) => !q.kept), "a sort keeps the rows it still shows");
        t(calm ? now.every((q) => q.ms === 0) : now.every((q) => (was.has(q.t) && was.get(q.t) !== q.top ? q.ms === 320 && Math.abs(q.from - Math.max(-420, Math.min(420, was.get(q.t) - q.top))) < 0.51 : q.ms === 0)), calm ? "no row travels for a reader who asked for stillness" : "each row that moved travels from its old place to its new one, and no other");
        await page.waitForTimeout(420);
        await page.evaluate((x) => window.T.set(x), rows.map((q) => ({ ...q, px: q.px + 1 })));
        t((await at()).every((q) => q.ms === 0), "a refresh in the same order moves nothing");
        const before = await at(), gone = before[0].t;
        await page.evaluate((x) => window.T.set(x), rows.filter((q) => q.t !== gone).map((q) => ({ ...q, px: q.px + 1 })));
        const after = await at(), rose = after.filter((q) => before.some((b) => b.t === q.t && b.top !== q.top));
        t(rose.length >= 3 && rose.every((q) => (calm ? q.ms === 0 : q.ms === 320)), calm ? "no row travels when one leaves, for a reader who asked for stillness" : "rows below one that leaves glide into its place");
        await context.close();
      }
    },
    bands: async () => {
      const plain = rows.slice(0, 9), banded = plain.flatMap((r, i) => (i === 3 || i === 6 ? [{ t: "band" + i, band: "Part " + i, note: "of three" }, r] : [r]));
      for (const [h, want] of [[96, 3], [120, 3], [144, 5], [168, 6], [192, 7], [216, 7], [240, 9], [600, 11]]) {
        const { page, context } = await mount({ ...o, w: 900, h, rows: banded });
        const got = await page.evaluate(() => [...document.querySelectorAll(".lx-tb > [role=row]")].map((e) => e.classList.contains("lx-band")));
        t(got.length === want && !(got[got.length - 1] && want < banded.length), `a list that is cut never ends on a heading: ${h} holds ${got.length}`);
        await context.close();
      }
    },
    lettering: async () => {
      let arrive;
      const named = [["SYT100", "Applied Harbor Instruments"], ["SYT101", "Orla Harbor Lights"]].map(([t2, name]) => ({ t: t2, name, px: 1, chg: 0, im: 0.01, net: 0, s: 0, cl: [1, 2], q: 0.5 })), { page, context } = await mount({ ...o, w: 980, rows: named, calm: true, late: new Promise((go) => { arrive = go; }) });
      const say = () => page.evaluate(() => [...document.querySelectorAll(".lx-tf")].map((e) => e.textContent).join("|")), before = await say();
      arrive();
      await page.waitForFunction(() => document.fonts.check('13px "Late"') && [...document.fonts].some((f) => f.status === "loaded"), null, { timeout: 5000 }).catch(() => null);
      await page.waitForTimeout(200);
      const after = await say(), whole = await page.evaluate(() => [...document.querySelectorAll(".lx-tf")].every((e) => e.scrollWidth <= e.clientWidth + 1));
      t(before !== after && before === "Applied Harbor|Orla Harbor" && after === "Applied Harbor|Orla Harbor Lights" && whole, "a name cut in the first letters is measured again in the page's own: " + before + ", then " + after);
      await context.close();
    },
    evil: async () => {
      const evil = [{ t: "SYT100", name: "<img src=x onerror=window.evil=1>", px: 1, chg: 0, im: 0.01, net: 0, s: 0, cl: [1, 2], q: 0.5 }], { page, context } = await mount({ ...o, w: 900, rows: evil, calm: true });
      t((await page.evaluate(() => !window.evil && document.querySelector(".lx-tf").textContent.startsWith("<img") && !document.querySelector(".lx-tb img"))), "a name is text, never markup");
      t((await page.evaluate(() => { const c = document.querySelector('[data-k="px"]'); c.dataset.chg = "a"; return getComputedStyle(c).animationName; })) === "none", "nothing moves when the reader asked for stillness");
      await context.close();
    },
    served: async () => {
      const row = { px: 1, chg: 0, im: 0.01, net: 0, s: 0, cl: [1, 2], q: 0.5 }, { page, context } = await mount({ ...o, w: 1220, rows: [{ t: "SYT100", ...row }, { t: "SYT101", name: "Orbel International Inc", ...row }, { t: "SYT102", ...row }, { t: "SYT103", ...row }, { t: "SYT104", ...row }, { t: "SYT105", ...row }], served: { SYT104: ["Orbel N.V. Semiconductors", "Orbel N.V. Semiconductors"], SYT105: ["Applied Harbor Instruments", "Applied Harbor Instruments"], SYT100: ["Vale Group, Inc.", "Vale Group"], SYT101: ["Orbel Inc.", "Orbel Works"], SYT103: ["Orla Harbor Semiconductors, Inc.", "Orla Harbor Semiconductors"] }, calm: true });
      const names = () => page.evaluate(() => [...document.querySelectorAll(".lx-tf")].map((e) => e.textContent).join("|")), wide = "Vale Group|Orbel||Orla Harbor Semiconductors|Orbel N.V. Semiconductors|Applied Harbor Instruments";
      const at = async (w, want) => { await page.evaluate((x) => { document.getElementById("host").style.width = x + "px"; }, w); await page.waitForFunction((x) => [...document.querySelectorAll(".lx-tf")].map((e) => e.textContent).join("|") === x, want, { timeout: 4000 }).catch(() => {}); return names(); };
      await page.waitForFunction(() => document.querySelector(".lx-tf").textContent).catch(() => {});
      t((await names()) === wide, "a name the list serves is printed as it is served, a row's own is made plain, and an unknown one is left out");
      const fits = () => page.evaluate(() => {
        const e = [...document.querySelectorAll(".lx-tf")][5], held = e.textContent, probe = document.createElement("span"), long = (x) => { probe.textContent = x; return probe.getBoundingClientRect().width; };
        e.textContent = "Applied Harbor Instruments ".repeat(4).trim();
        const room = e.getBoundingClientRect().width;
        e.textContent = held;
        Object.assign(probe.style, { position: "absolute", whiteSpace: "nowrap", font: getComputedStyle(e).font, letterSpacing: getComputedStyle(e).letterSpacing });
        document.body.append(probe);
        const words = held && "Applied Harbor Instruments".split(" ");
        let n = words.length;
        while (n > 2 && long(words.slice(0, n).join(" ")) > room + 0.05) n--;
        probe.remove();
        return words.slice(0, n).join(" ");
      });
      const tight = await at(430, "Vale Group|Orbel||Orla Harbor|Orbel|" + await (async () => { await page.evaluate(() => { document.getElementById("host").style.width = "430px"; }); await page.waitForTimeout(300); return fits(); })()), last = tight.split("|").pop();
      t(tight.startsWith("Vale Group|Orbel||Orla Harbor|Orbel|") && (await page.evaluate(() => [...document.querySelectorAll(".lx-tf")].slice(0, 5).every((e) => e.scrollWidth <= e.clientWidth))), "where the served name would be cut its plain form stands instead, whole: " + tight);
      t(last === (await fits()) && last !== "Applied Harbor Instruments", "a name with no plainer form is cut between its words, and not to one loose word: " + last);
      t((await at(1220, wide)) === wide, "and the served name returns with the room");
      t((await page.evaluate(() => window.FlowsUI.luxTable.firm("SYT100") + "|" + window.FlowsUI.luxTable.firm("SYT102"))) === "Vale Group|", "and a page that asks reads the same name");
      await context.close();
    },
  };
  assert.deepEqual(Object.keys(blocks), BLOCKS, "every block is named");
  for (const name of first ? [first] : BLOCKS) {
    try { await blocks[name](); } catch (error) { if (!patch || !bad.length) throw error; }
    if (patch && bad.length) break;
  }
  return bad;
}

const PURE = [
  ["columns dropped from the front", [["(cols[a].p || 0) - (cols[b].p || 0) || a - b", "(cols[b].p || 0) - (cols[a].p || 0) || a - b"]]],
  ["the gap forgotten", [["const need = (cols[i].min || 0) + gap;", "const need = cols[i].min || 0;"]]],
  ["a column that may leave kept by squeezing the others", [["const need = (cols[i].min || 0) + gap;", "const need = least(cols[i]) + gap;"]]],
  ["the least width forgotten", [["least = (c) => c.lo || c.min || 0", "least = (c) => c.min || 0"]]],
  ["a new heading let into the middle of a group", [["if (opens(k)) while (to < out.length && !opens(out[to])) to++;", ""]]],
  ["a column squeezed past its least width", [["Math.min(1, over / give)", "1.4 * over / give"]]],
  ["a track that keeps its old width", [["w: c.w ? c.w.replace(c.min + \"px\", min + \"px\") : c.w", "w: c.w"]]],
  ["one row too many", [["Math.floor((height - head + 1) / row)", "Math.ceil((height - head + 1) / row)"]]],
  ["an absent figure sorted as zero", [["if (x || y) return x && y ? a[2] - b[2] : x ? 1 : -1;", ""]]],
  ["an absent figure first when the column turns", [["x ? 1 : -1;", "(x ? 1 : -1) * up;"]]],
  ["ties in the wrong order", [["return d ? d * up : a[2] - b[2];", "return d ? d * up : b[2] - a[2];"]]],
  ["the bracket at half its distance", [["u = c / lim, z = v / im;", "u = c / (2 * lim), z = v / im;"], ["lo: c - u, hi: c + u", "lo: c - c / lim, hi: c + c / lim"]]],
  ["a missing implied move read as zero", [["if (!known(v) || !known(im) || im <= 0) return null;", "if (!known(v)) return null;"]]],
  ["a past fall drawn as nothing", [["x(Math.abs(past))", "x(past)"]]],
  ["a joining row placed above the one read", [["if (to <= floor) continue;", ""]]],
  ["two rows that say the same taken for one", [["seen.set(text, n + 1);", "seen.set(text, 0);"]]],
];
const PAGE = [
  ["every cell rewritten on each set", [["if (was === t) return;", ""]], "marks"],
  ["a light on every write", [["if (was === undefined || was === DASH || t === DASH || held < HOLD_MS) return;", ""]], "marks"],
  ["a light that stays", [["node.lxT = setTimeout(() => { delete node.dataset.chg; }", "node.lxT = setTimeout(() => {}"]], "marks"],
  ["a link over its own cell only", [['h(to ? "a" : "button", { class: "lx-go", href: to', 'h(to ? "a" : "button", { class: "lx-go", style: { position: "static" }, href: to']]],
  ["a heading that loses the focus", [["if (again) again.focus();", ""]], "marks"],
  ["a sort of the shown rows alone", [["const [seq, ids, place] = inOrder(), hh = head.offsetHeight", "const all = rows; if (order.key) rows = rows.slice(0, painted.length); const [seq, ids, place] = inOrder(); rows = all; const hh = head.offsetHeight"]], "marks"],
  ["the marker on the wrong side", [["at: clamp(c + z * u, 1, w - 2)", "at: clamp(c - z * u, 1, w - 2)"]], "marks"],
  ["no words for an absent implied day", [['d.why || "No implied volatility for this name"', '""']], "marks"],
  ["the arrow keys unheard", [['go.addEventListener("keydown", (e) => step(e, go));', ""]], "marks"],
  ["a served name cut a second time", [["n.lxF = firm(n.dataset.t);", "n.lxF = plainName(firm(n.dataset.t));"]], "served"],
  ["a name cut where its plain form fits", [["for (const n of over(long)) n.textContent = plainName(n.lxF);", ""]], "served"],
  ["the plain form kept where there is room", [["for (const n of over(long)) n.textContent = plainName(n.lxF);", "for (const n of long) n.textContent = plainName(n.lxF);"]], "served"],
  ["a name cut inside a word", [["for (let pass = 0; pass < 5 && open.length; pass++) {", "for (let pass = 0; pass < 0; pass++) {"]], "served"],
  ["names left as the first letters cut them", [['document.fonts.addEventListener("loadingdone", lettered, { once: true })', "void 0"], ['if (document.fonts.status === "loading") document.fonts.ready.then(lettered);', 'if (false) void 0;']], "lettering"],
  ["columns that never adapt", [["const key = next.map((c) => c.k + \":\" + (c.w || c.min) + \":\" + (c.t || \"\")).join(\"|\")", "const key = \"one\""]], "marks"],
  ["rows that move under the pointer", [['(over || (keyed && Boolean(body.querySelector(":focus-visible"))))', "false"]], "hold"],
  ["a dash wiped by the next paint", [["n.lxK = null; put(n, null)", "n.lxK = null; n.replaceChildren(); put(n, null)"]], "marks"],
  ["a reason that outlives the closes it was for", [["why(n, null);", ""]], "marks"],
  ["no word of rows that wait", [["since.textContent = word;", "void 0;"]], "hold"],
  ["words that stay when nothing waits", [["if (since.textContent !== word) since.textContent = word;", "if (word) since.textContent = word;"]], "hold"],
  ["rows that wait never counted", [["!have.has(o.key(r))", "false"]], "hold"],
  ["a row that left not struck", [['attr(m.el, "data-gone", reason ? "1" : null);', ""]], "hold"],
  ["a page's own place for the words unused", [["since = o.note || h(", "since = h("]], "hold"],
  ["an empty note that takes room", [], "hold", [['.flows-body[data-lux="1"] .lx-since:empty { display: none; }', ""]]],
  ["a joining row placed above the pointer", [["if (to <= floor) continue;", ""]], "hold"],
  ["a leaving row gone at once", [["holdOrder(held, keys, (k) => at.has(k) || made.has(k), reading(), ", "holdOrder(held, keys, () => false, reading(), "]], "hold"],
  ["a control press that releases nothing", [['return acted.key === null && !acted.left && t.closest(PRESS) !== null;', "return false;"]], "fill"],
  ["a press on a row that left releasing the rows", [["!acted.left && ", ""]], "departed"],
  ["a press judged by how its row stands later", [["!acted.left && ", 't.closest(".lx-tr[data-gone]") === null && ']], "departed"],
  ["a button row that left pressed", [["(to || !gone(m)) && o.pick(m.r, e) === true", "o.pick(m.r, e) === true"]], "departed"],
  ["a link row that left kept from its page", [["(to || !gone(m))", "!gone(m)"]], "departed"],
  ["a link the page took followed all the same", [["o.pick(m.r, e) === true) e.preventDefault();", "o.pick(m.r, e) === true) void 0;"]], "departed"],
  ["a row that left without its reason", [['attr(m.el, "title", reason);', 'attr(m.el, "data-why", reason);']], "departed"],
  ["a reason kept by a row that came back", [["if (reason !== (m.reason || null))", "if (reason)"]], "departed"],
  ["a row that left left bright", [], "departed", [[".lx-tr[data-gone] > .lx-tc:not([data-lead])", ".lx-tr[data-gone] > .lx-none"]]],
  ["a row that left previewed", [["o.peek(gone(m) ? null : m.r, el)", "o.peek(m.r, el)"]], "departed"],
  ["a row that left not said to be shut", [['if (m.go && m.go.tagName === "BUTTON") attr(m.go, "aria-disabled", reason ? "true" : null);', ""]], "departed"],
  ["a row that left ranked with the rest", [["i: reason || at === undefined ? -1 : at", "i"]], "departed"],
  ["a rank that counts the rows drawn, not the live order", [["at = place ? place.get(k) : i;", "at = i - shown.slice(0, i).filter((q) => lost && lost.has(q)).length;"]], "departed"],
  ["a cell that cannot see the row above", [["above: i ? list[i - 1] : null", "above: null"]], "departed"],
  ["an unseated row ranked as nothing known", [["reason || at === undefined ? -1 : at", "reason ? -1 : at"]], "seats"],
  ["a new heading let into the group being read", [["reading(), (k) => row(k).band !== undefined);", "reading());"]], "shifted"],
  ["a long rank cut to its first figures", [], "departed", [["text-align: right; overflow: visible; }", "text-align: right; }"]]],
  ["a row missed from below the fold", [["(k) => at.has(k) || made.has(k), reading()", "() => true, reading()"]], "departed"],
  ["a row that crossed kept under its old heading", [['return group === null ? k : group + "\\u0000" + k;', "return k;"]], "shifted"],
  ["a row that crossed said to have left the list", [["there.has(o.key(made.get(k).r)) ? SHIFTED : LEFT", "LEFT"]], "shifted"],
  ["a name that lost its seat struck", [["if (hold && every) grouped(every, o.key).forEach((k, i) => { if (!at.has(k)) more.set(k, every[i]); });", ""]], "seats"],
  ["a name that lost its seat counted with the seated", [[" && !idle.has(shown[i])", ""]], "seats"],
  ["words cut in a narrow column", [['if (word && since.scrollWidth > since.clientWidth) since.parentNode.classList.add("is-cramped");', ""]], "cramped"],
  ["words left in line beside a hidden label", [], "cramped", [[".lx-th .lx-tc.is-cramped > .lx-since { position: absolute;", ".lx-th .lx-tc.is-cramped > .lx-since { position: static;"]]],
  ["a heading that loses its name to the words", [['"aria-label": c.t || null, ', ""]], "cramped"],
  ["a press elsewhere that releases nothing", [["!body.contains(t) || ", ""]], "acts"],
  ["a typed search that releases nothing", [['"input", ', ""]], "acts"],
  ["a step back that releases nothing", [[', "popstate"', ""]], "acts"],
  ["a press no hand made releasing", [["!e.isTrusted || ", ""]], "acts"],
  ["a release by the page used up at once", [["if (performance.now() - freed < ASK_MS) return true;", ""]], "acts"],
  ["a release used up by the first repaint", [["if (asked()) held = null;", "if (asked()) { held = null; acted = { at: -Infinity, node: null, key: null }; }"]], "acts"],
  ["Escape kept inside the table", [[" || (acted.key !== null && VIEW.test(acted.key))", ""]], "acts"],
  ["an arrow that scrolls the page releasing", [[" || e.target === document.body", ""]], "acts"],
  ["any letter releasing", [["!WORK.test(key) || ", ""]], "acts"],
  ["a key held with Control releasing", [["(mod || !WORK", "(!WORK"]], "acts"],
  ["a row opened in another tab releasing", [[' || (e.type === "click" && (e.ctrlKey || e.metaKey || e.shiftKey))', ""]], "acts"],
  ["keyboard focus unheard", [['(over || (keyed && Boolean(body.querySelector(":focus-visible"))))', "over"]], "keys"],
  ["a mouse that never takes over from the keyboard", [['for (const type of ["pointerdown", "pointermove"])', "for (const type of [])"]], "keys"],
  ["the row in focus not taken for the one read", [['(keyed && el.querySelector(":focus-visible"))', "false"]], "keys"],
  ["a cap that cuts the data", [["rows = Array.isArray(next) ? next : [];", "rows = Array.isArray(next) ? next.slice(0, how.cap || Infinity) : [];"]], "cap"],
  ["a table told not to hold that holds", [["const still = () => may() && born", "const still = () => born"]], "lever"],
  ["a table asked at each set that is asked once", [['(typeof o.hold === "function" ? o.hold() : o.hold) !== false', "o.hold !== false"]], "lever"],
  ["newcomers that end the hold", [["!same || same * 2 < held.length", "!same || same * 2 < keys.length || same * 2 < held.length"]], "newcomers"],
  ["a column change that drops the struck rows", [['root.style.setProperty("--cols", cols.map((c) => c.w || c.min + "px").join(" "));', 'root.style.setProperty("--cols", cols.map((c) => c.w || c.min + "px").join(" ")); for (const m of made.values()) m.el.remove(); made.clear();']], "fill"],
  ["a box sized for the data, not the rows shown", [["o.count(Math.min(cut, seq.length))", "o.count(Math.min(cut, rows.length))"]], "fill"],
  ["rows sized for the data, not the rows shown", [["hh, Math.min(seq.length, cut), fill[0]", "hh, Math.min(rows.length, cut), fill[0]"]], "fill"],
  ["struck rows that never clear", [["held = keys; lost = null; idle = null; waiting = 0; return [now, keys, null];", "held = keys; return [now, keys, null];"]], "fill"],
  ["a row that left counted with the rest", [["painted = lost ? list.filter((r, i) => !lost.has(shown[i]) && !idle.has(shown[i])) : list;", "painted = list;"]], "fill"],
  ["a row that left unmarked", [["if (lead) lead.dataset.lead = \"\";", ""]], "hold"],
  ["rows that grow while held", [["if (!(lost && sized === view)) {", "if (true) {"]], "fill"],
  ["rows that never fit a window of a new shape", [["!(lost && sized === view)", "!lost"]], "fill"],
  ["rows that jump when one leaves", [["let last = -1, moved = at.size !== want.length || at.size !== made.size;", "let last = -1, moved = false;"]], "glide"],
  ["rows that jump to their new place", [["if (from) glide(shown, from, H);", ""]], "glide"],
  ["rows that travel for a reader who asked for stillness", [["if (CALM.matches || !made.size) return null;", "if (!made.size) return null;"]], "glide"],
  ["rows that start on the wrong side", [["was - m.el.offsetTop", "m.el.offsetTop - was"]], "glide"],
  ["rows that start where the others left a gap", [["const keep = new Set(shown), from = places(shown);", "const keep = new Set(shown);"], ["      list.forEach((r, i) => {\n        const k = shown[i];", "      const from = places(shown);\n      list.forEach((r, i) => {\n        const k = shown[i];"]], "glide"],
  ["every row built again on a sort", [["const fresh = key !== sig;", "const fresh = key !== sig || mark !== said;"]], "glide"],
  ["an order never taken back", [["if (over) { over = false; ask(); }", ""]], "hold"],
  ["another list in the old one's order", [["!same || same * 2 < held.length - (lost ? lost.size : 0)", "!hold"]], "hold"],
  ["a ruler wider than its column", [["const w = Math.max(16, c.w - Math.max(ROOM, o.room || 0))", "const w = Math.max(16, c.w - (o.room || ROOM))"]]],
  ["rows reported in the order they were handed in", [["get rows() { return last || sorted(); }", "get rows() { return rows; }"]], "marks"],
  ["a list cut at a heading", [["while (n > 1 && n < seq.length && seq[n - 1].band !== undefined) n--;", ""]], "bands"],
];

for (const [, patch] of [...PURE, ...PAGE]) planted(TABLE, patch);
for (const [, , , css] of PAGE) if (css) planted(CSS, css);
for (const [name, , first] of PAGE) assert.ok(!first || BLOCKS.includes(first), "a block by that name: " + name);
try {
  assert.deepEqual(judgePure(pureOf()), [], "the table's arithmetic");
  assert.deepEqual(await judgePage(), [], "the table on a page");
  const alive = PURE.filter(([, patch]) => !judgePure(pureOf(patch)).length).map((p) => p[0]);
  const work = PAGE.slice(), broke = [];
  await Promise.all([0, 1, 2].map(async () => { while (work.length) { const [name, patch, first, css] = work.shift(); const got = await judgePage({ patch, css, first }).catch((error) => { broke.push(name + ": " + String(error.message).split("\n")[0]); return null; }); if (got && !got.length) alive.push(name); } }));
  assert.deepEqual(alive, [], "planted wrong builds that passed");
  assert.deepEqual(broke, [], "planted wrong builds that broke a check's block without failing a check");
  console.log(`\u2713 flows-lux-table: ${checks} assertions \u2014 one table for every list: the columns and rows its box holds, one target a row, a write only where a figure changed, the day's move inside its implied day, rows held still under a reader, ${PURE.length + PAGE.length} planted wrong builds caught`);
} finally {
  await browser.close();
}
