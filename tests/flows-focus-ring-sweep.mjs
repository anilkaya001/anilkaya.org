import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import { SHIPPED, FLOWS_GONE, SETTLED, FREEZE, htmlAt, extra, memberPage, mount, dropEmit, specs } from "./lib/sweep-world.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ONLY = process.env.RING_SWEEP_ONLY ? new RegExp(process.env.RING_SWEEP_ONLY) : null;
const PLANTS_ONLY = process.env.RING_SWEEP_PLANTS === "1";
const REPORT = process.env.REPORT_ONLY === "1";
const CUT_LIMIT = 0.5;
const STOPS = 90;

let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks++;
};

const RING = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const again = Boolean(window.__ringFirst) && window.__ringFirst === el;
  const sig = (n) => {
    const out = [];
    for (let p = n, i = 0; p && p !== document.body && i < 7; p = p.parentElement, i++) {
      const s = getComputedStyle(p);
      out.push([s.boxShadow, s.borderTopColor, s.borderBottomColor, s.borderLeftColor, s.borderRightColor, s.backgroundColor, s.outlineStyle, s.textDecorationLine].join("|"));
    }
    for (const d of Array.from(n.querySelectorAll("*")).slice(0, 12)) {
      const s = getComputedStyle(d);
      out.push([s.stroke, s.strokeWidth, s.fill, s.backgroundColor, s.boxShadow].join("|"));
    }
    return out.join("||");
  };
  const prev = window.__ringPrev;
  const prevSig = prev && prev.el !== el ? prev.sig : null;
  const nowSig = prev && prev.el !== el ? sig(prev.el) : null;
  if (!window.__ringFirst) window.__ringFirst = el;
  const name = (n) => (n.id ? "#" + n.id : n.tagName.toLowerCase() + (typeof n.className === "string" && n.className.trim() ? "." + n.className.trim().split(/\s+/).slice(0, 2).join(".") : ""));
  const cs = getComputedStyle(el);
  const w = parseFloat(cs.outlineWidth) || 0;
  const o = parseFloat(cs.outlineOffset) || 0;
  const r = el.getBoundingClientRect();
  const id = name(el);
  const seen = r.width > 0 && r.height > 0;
  const own = sig(el);
  window.__ringPrev = { el, sig: own };
  const strip = el.closest(".ftg-xchips");
  const xo = strip ? strip.scrollWidth > strip.clientWidth + 1 : null;
  if (cs.outlineStyle === "none" || w === 0) return { id, seen, again, none: true, worst: 0, hid: 0, xo, by: "", side: "", own, prevSig, nowSig };
  const out = w + o;
  const box = { l: r.left - out, t: r.top - out, r: r.right + out, b: r.bottom + out };
  const clip = { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity };
  const by = { l: "page", t: "page", r: "page", b: "page" };
  let child = el;
  let free = cs.position === "absolute";
  if (cs.position !== "fixed") {
    for (let p = el.parentElement; p; child = p, p = p.parentElement) {
      const s = getComputedStyle(p);
      const cpos = getComputedStyle(child).position;
      if (cpos === "fixed") break;
      if (cpos === "absolute") free = true;
      if (free && (s.position !== "static" || s.transform !== "none")) free = false;
      else if (free) continue;
      const q = p.getBoundingClientRect();
      const l = q.left + p.clientLeft;
      const t = q.top + p.clientTop;
      if (s.overflowX !== "visible") {
        if (l > clip.l) { clip.l = l; by.l = name(p); }
        if (l + p.clientWidth < clip.r) { clip.r = l + p.clientWidth; by.r = name(p); }
      }
      if (s.overflowY !== "visible") {
        if (t > clip.t) { clip.t = t; by.t = name(p); }
        if (t + p.clientHeight < clip.b) { clip.b = t + p.clientHeight; by.b = name(p); }
      }
    }
  }
  const cut = { l: Math.max(0, clip.l - box.l), t: Math.max(0, clip.t - box.t), r: Math.max(0, box.r - clip.r), b: Math.max(0, box.b - clip.b) };
  const worst = Math.max(cut.l, cut.t, cut.r, cut.b);
  const side = worst === cut.l ? "l" : worst === cut.t ? "t" : worst === cut.r ? "r" : "b";
  const hid = Math.max(0, clip.l - r.left, clip.t - r.top, r.right - clip.r, r.bottom - clip.b);
  return { id, seen, again, none: false, worst, hid, xo, by: by[side], side, own, prevSig, nowSig };
};

let browser;

async function sweep(spec, patch = null, early = false, view = { width: 1440, height: 820 }) {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const raw = await ctx.newPage();
  const page = memberPage(raw);
  try {
    const { pathname, search } = new URL(spec.url, "https://example.test");
    const first = await htmlAt(SHIPPED, pathname, search);
    await mount(page, first ? first.text : "", spec.url, patch, extra);
    await raw.addStyleTag({ content: FREEZE });
    await raw.waitForFunction(SETTLED, null, { timeout: 60000 });
    const stops = [];
    let wrapped = false;
    for (let i = 0; i < STOPS; i++) {
      await raw.keyboard.press("Tab");
      await raw.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const r = await raw.evaluate(RING).catch(() => null);
      if (!r || r.again) { wrapped = true; break; }
      const last = stops[stops.length - 1];
      if (last && last.none && r.prevSig !== null) last.indicated = r.nowSig !== last.own;
      stops.push(r);
      if (early && !r.none && r.seen && r.worst > CUT_LIMIT) break;
    }
    return { stops, wrapped };
  } finally {
    await ctx.close().catch(() => {});
  }
}

const CHIP = /ftg-xchip/;
const chipsOf = (stops) => stops.filter((s) => CHIP.test(s.id) && s.seen && s.xo === true);
const chipHidOf = (stops) => chipsOf(stops).filter((s) => s.hid > CUT_LIMIT);
const cutOf = (stops) => stops.filter((s) => !s.none && s.seen && s.worst > CUT_LIMIT);
const bareOf = (stops) => stops.filter((s) => s.none && s.seen && s.indicated === false && !NATIVE.test(s.id));
const NATIVE = /^video$/;
const said = (list) => list.slice(0, 6).map((s) => `${s.id} (${s.side || "no ring"} ${s.worst ? s.worst.toFixed(1) + "px by " + s.by : ""})`).join("; ");

const results = [];
const ROWS = '.lx-go:focus-visible { outline: var(--focus-ring); outline-offset: -2px; }';
const ROOM = " margin-inline: -10px; padding-inline: 10px;";
const PLANTS = [
  ["the list on Flagged now leaves no room at its sides", "now", false, { "/assets/css/flows-lux-own.css": [[ROOM, ""]] }],
  ["a heading on Flow network keeps the outside ring", "network", false, { "/assets/css/flows-lux-own.css": [['.pw-host .lx-ts:focus-visible { outline-offset: -2px; }', ".pw-host .lx-ts:focus-visible { outline-offset: 2px; }"]] }],
  ["the shared table's rows keep the outside ring on Flagged now", "now", false, { "/assets/css/flows-lux.css": [[ROWS, ROWS.replace("-2px", "3px")]] }],
  ["the shared table's rows keep the outside ring on Flow network", "network", false, { "/assets/css/flows-lux.css": [[ROWS, ROWS.replace("-2px", "3px")]] }],
  ["the legs on Strategy leave no room at their side", "strategy", false, { "/assets/css/flows-strategy.css": [["margin: 4px -4px 0; padding: 0 4px; overflow: hidden; }", "margin: 4px 0 0; padding: 0; overflow: hidden; }"]] }],
  ["the symbol field on the desk draws no ring", "desk", true, { "/assets/css/flows-desk.css": [[".dk-find:has(input:focus-visible) { outline: var(--focus-ring); outline-offset: 0; }", ""]] }],
  ["a heading on the boards keeps the outside ring", "long", false, { "/assets/css/flows-lux-board.css": [['.flows-body[data-lux="1"] .bd-body .lx-ts:focus-visible { outline-offset: 0; }', ""]] }],
  ["a row's own button on the boards keeps the outside ring", "long", false, { "/assets/css/flows-lux-board.css": [[".bd-more:focus-visible { outline: var(--focus-ring); outline-offset: -2px;", ".bd-more:focus-visible { outline: var(--focus-ring); outline-offset: 3px;"]] }],
  ["Moves sector rows keep the outside ring", "moves#view=sectors", false, { "/assets/css/flows-moves.css": [[".mv-srow:focus-visible { outline: var(--focus-ring); outline-offset: -2px; }", ".mv-srow:focus-visible { outline: var(--focus-ring); outline-offset: 3px; }"]] }],
  ["the Market drawings keep the outside ring", "market#view=tide", false, { "/assets/css/flows-lux-market.css": [['.mk [role="group"]:focus-visible { outline: var(--focus-ring); outline-offset: -2px;', '.mk [role="group"]:focus-visible { outline: var(--focus-ring); outline-offset: 3px;']] }],
  ["the Market glance cells keep the outside ring", "market", false, { "/assets/css/flows-lux-market.css": [[".lx-st:focus-visible { outline: var(--focus-ring); outline-offset: -3px;", ".lx-st:focus-visible { outline: var(--focus-ring); outline-offset: 3px;"]] }],
  ["Ledger drill buttons keep the outside ring", "ledger#view=books", false, { "/assets/css/flows-sfc.css": [[".sf th .sf-drill:focus-visible { outline-offset: -2px; }", ""]] }],
  ["Strategy strip tiles keep the outside ring", "strategy", false, { "/assets/css/flows-strategy.css": [[".sg .sg-tile:focus-visible { outline: var(--focus-ring); outline-offset: -2px; }", ".sg .sg-tile:focus-visible { outline: var(--focus-ring); outline-offset: 3px; }"]] }],
  ["the ticker expiry chips keep the outside ring", "ticker", false, { "/assets/css/flows-ticker.css": [[".ftg-xchips .ftg-xchip:focus-visible { outline-offset: -2px; }\n.ftg-xchips .ftg-xchip[aria-pressed=\"true\"]:focus-visible { outline-offset: -4px; }", ""]] }],
  ["a half hidden expiry chip stays half hidden on a phone", "ticker", false, { "/assets/js/flows-ticker-glance.js": [['onfocus: (e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })', "onfocus: () => {}"]] }, { width: 390, height: 844 }, true],
  ["the ticker cards draw an invalid outline", "ticker", true, { "/assets/css/flows-d2.css": [[".ftg-mk, .ftg-xt):focus-visible { outline: var(--focus-ring);", ".ftg-mk, .ftg-xt):focus-visible { outline: 2px solid var(--focus-ring);"]] }],
];

const VIEWS = ["moves#view=sectors", "ledger#view=books", "market#view=tide", "market#view=sectors", "market#view=volatility", "market#view=flow"];
const pageAt = (page) => {
  const [id, view] = page.split("#");
  const spec = specs.find((s) => s.id === id);
  assert.ok(spec, "the sweep names an unknown page: " + id);
  return view ? { ...spec, id: page, url: spec.url + "#" + view } : spec;
};
const jobs = [];
for (const spec of specs.concat(VIEWS.map(pageAt))) if (!PLANTS_ONLY && (!ONLY || ONLY.test(spec.id))) jobs.push({ spec });
if (!ONLY || PLANTS_ONLY) {
  for (const [name, id, bare, patch, view, chip] of PLANTS) {
    jobs.push({ spec: pageAt(id), view, plant: { name, bare, patch, chip: Boolean(chip) } });
  }
}
if (!ONLY || PLANTS_ONLY) jobs.push({ spec: specs.find((s) => s.id === "ticker"), view: { width: 390, height: 844 }, chip: true });
let next = 0;
const lane = async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    const { stops, wrapped } = await sweep(job.spec, job.plant ? job.plant.patch : null, Boolean(job.plant) && !job.plant.bare && !job.plant.chip, job.view);
    results.push({ ...job, stops, wrapped });
  }
};

browser = await launch();
try {
  for (const [name, , , patch] of PLANTS) {
    for (const [file, edits] of Object.entries(patch)) {
      const src = readFileSync(path.join(ROOT, file), "utf8");
      for (const [from] of edits) ok(src.includes(from), `PLANTED BUILD ANCHOR IS MISSING: ${name}`);
    }
  }
  await Promise.all([lane(), lane()]);
  for (const { spec, stops, wrapped, plant, chip } of results) {
    const tag = spec.id;
    const cut = cutOf(stops);
    const bare = bareOf(stops);
    if (REPORT && plant) {
      console.log(`planted, ${(plant.chip ? chipHidOf(stops) : cut.concat(bare)).length ? "caught" : "NOT CAUGHT"}: ${plant.name}`);
      continue;
    }
    if (chip) {
      ok(chipsOf(stops).length > 0, `${tag}: no overflowing expiry chip took focus on a phone`);
      ok(chipHidOf(stops).length === 0, `${tag}: ${chipHidOf(stops).length} focused expiry chips are left partly hidden in their strip`);
      continue;
    }
    if (plant && plant.chip) {
      ok(chipHidOf(stops).length > 0, `PLANTED WRONG BUILD IS CAUGHT BY THE RING SWEEP: ${plant.name}`);
      continue;
    }
    if (plant) {
      ok(cut.length + bare.length > 0, `PLANTED WRONG BUILD IS CAUGHT BY THE RING SWEEP: ${plant.name}`);
      continue;
    }
    if (REPORT) {
      console.log(tag, "stops", stops.length, "cut", cut.length, "bare", bare.length, said(cut), "|", bare.slice(0, 12).map((b) => b.id).join(" "));
      continue;
    }
    ok(wrapped, `${tag}: reached the ${STOPS}-stop cap before focus wrapped`);
    ok(stops.length >= 3, `${tag}: only ${stops.length} keyboard stops were reached`);
    ok(cut.length === 0, `${tag}: ${cut.length} focus rings are cut by an ancestor: ${said(cut)}`);
    ok(bare.length === 0, `${tag}: ${bare.length} stops show no focus indicator: ${said(bare)}`);
  }
  console.log(`flows-focus-ring-sweep: ${checks} checks, ${results.filter((r) => !r.plant && !r.chip).length} page sweeps, ${results.filter((r) => r.plant).length} planted wrong builds`);
} finally {
  await browser.close();
  dropEmit();
}
