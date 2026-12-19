import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { SPECS, NOW, mount, dropEmit } from "./lib/page-world.mjs";
import { createRouter } from "../server/router.js";
import { flowsPageRows, FLOWS_GONE } from "../server/routes/flows-pages.js";
import * as D2W from "./lib/design2-world.mjs";
import * as MW from "./lib/macro-world.mjs";
import * as RF from "./lib/rotation-fixture.mjs";
import * as MRW from "./lib/member-render-world.mjs";
import { rotationBody } from "../server/routes/flows-rotation.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ONLY = process.env.RING_SWEEP_ONLY ? new RegExp(process.env.RING_SWEEP_ONLY) : null;
const PLANTS_ONLY = process.env.RING_SWEEP_PLANTS === "1";
const REPORT = process.env.REPORT_ONLY === "1";
const CUT_LIMIT = 0.5;
const STOPS = 90;
const OWNER = "anilkaya";

let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks++;
};

const vars = (() => {
  const text = readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
  const block = text.slice(text.indexOf("[vars]") + 6).split(/\n\[/)[0];
  const out = {};
  for (const line of block.split("\n")) {
    const m = /^([A-Z][A-Z0-9_]*)\s*=\s*"([^"]*)"/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
})();
const DESIGNS = [
  { tag: "current design", env: { ...vars, FLOWS_SNOW: "off", FLOWS_RT_MODE: "off", FLOWS_DESIGN: "off" } },
  { tag: "design 2", env: { ...vars, FLOWS_SNOW: "off", FLOWS_RT_MODE: "off", FLOWS_DESIGN: "2" } },
];

const macroOn = (e, owner) => e.FLOWS_MACRO === "on" || (e.FLOWS_MACRO === "owner" && owner === true);
const table = createRouter(flowsPageRows({
  currentFlowsUser: async (request) => {
    const who = request.headers.get("X-Test-User");
    return who ? { username: who } : null;
  },
  readFlowsSummary: async () => null,
  isOwner: (e, username) => username === OWNER,
  macroOn,
}));
const PUBLIC = /^\/flows\/(login|about|glossary)\/?$/;

async function htmlAt(env, pathname, search) {
  const url = new URL(pathname + search, "https://anilkaya.test");
  const res = await table.handle({
    request: new Request(url, { headers: PUBLIC.test(pathname) ? {} : { "X-Test-User": OWNER } }),
    url,
    env,
    ctx: {},
  });
  return res ? { status: res.status, text: await res.text() } : null;
}

const strategy = D2W.strategyWorld(NOW, { ticker: "NVDA", asOf: "2026-08-24" });
const desk = D2W.deskWorld();
const macroBody = MW.macroPayload("ok");
const macroLive = MW.liveBodies(macroBody, "ok");
const rotation = (() => {
  const series = RF.rotationSeries({ drift: { GLD: 0.002, COPX: -0.002 } });
  const cards = new Map(Object.entries(series).map(([t, s]) => [t, RF.rotationCard(s)]));
  return rotationBody(cards, RF.rotationFlow({ tilt: { GLD: 0.04, COPX: -0.04 } }));
})();
const extra = (r, u) => {
  const a = strategy(r, u) || desk(r, u);
  if (a) return a;
  if (r === "macro") return macroBody;
  if (r === "macro/now") {
    const part = u.searchParams.get("part");
    return part === "fx" ? macroLive.fx(u.searchParams.get("pair")) : macroLive[part] || null;
  }
  if (r === "rotation") return rotation;
  return null;
};
const memberUniverse = ["NVDA", "AAPL", "MSFT", "TSLA", "SPY", "QQQ", "AMZN", "META", "GOOGL", "AMD"];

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

const SETTLED = () => new Promise((done) => {
  const count = () => document.getElementsByTagName("*").length + ":" + document.body.innerText.length;
  let last = count();
  let still = 0;
  const tick = () => {
    const now = count();
    if (now === last) still++;
    else { last = now; still = 0; }
    if (still >= 12) done(true);
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

const FREEZE = "*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; } html { scroll-behavior: auto !important; }";

let browser;
const specs = SPECS.filter((s) => !Object.keys(FLOWS_GONE).includes(s.id));

async function sweep(spec, design, patch = null, early = false, view = { width: 1440, height: 820 }) {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const raw = await ctx.newPage();
  const me = MRW.fakeMe({ member: OWNER, universe: memberUniverse });
  const page = new Proxy(raw, {
    get(target, key) {
      if (key === "route") {
        return (pattern, handler) => target.route(pattern, (route, request) => {
          if (new URL(request.url()).pathname.startsWith("/api/me/")) return MRW.handleMe(route, me);
          return handler(route, request);
        });
      }
      const value = target[key];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  try {
    const [pathname, search = ""] = spec.url.split("?");
    const first = await htmlAt(design.env, pathname, search ? "?" + search : "");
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
const PLANTS = [
  ["Rotation rows keep the outside ring", "rotation", 0, false, { "/assets/css/flows-rotation.css": [[".rt .rt-rows :focus-visible { outline-offset: -2px; }", ""]] }],
  ["Flows 2 rows keep the outside ring", "flows2", 0, false, { "/assets/css/flows2.css": [[".f2 .f2-rows :focus-visible { outline-offset: -2px; }", ""]] }],
  ["Events week pills keep the outside ring", "events", 1, false, { "/assets/css/flows-feeds.css": [["#evWeek :focus-visible { outline-offset: -2px; }", ""]] }],
  ["Political list rows and chart buttons keep the outside ring", "political", 0, false, { "/assets/css/flows-political.css": [["#plFeedList :focus-visible, .pl .pl-rc.chart button:focus-visible { outline-offset: -2px; }", ""]] }],
  ["Moves list rows keep the outside ring", "moves", 0, false, { "/assets/css/flows-moves.css": [[".mv #mvNow :focus-visible, .mv #mvApart :focus-visible { outline-offset: -2px; }", ""]] }],
  ["the Market Floor tool buttons keep the outside ring", "market", 0, false, { "/assets/css/flows-market.css": [["#mkFloor .mk-fl-tb:focus-visible { outline-offset: -2px; }", ""]] }],
  ["the first Market Floor tool button keeps its negative margin", "market", 0, false, { "/assets/css/flows-market.css": [["#mkFloor .mk-fl-tb:first-child, #mkFloor .mk-fl-sc { margin-left: 0; padding-left: 4px; }", ""]] }],
  ["the Market Floor scale button keeps its negative right margin at the legend's right edge", "market", 0, false, { "/assets/css/flows-market.css": [["#mkFloor .mk-fl-sc { margin-right: 0; padding-right: 4px; }", "#mkFloor .mk-fl-sc { margin-left: auto; }"]] }],
  ["the board header sort buttons keep the outside ring", "long", 0, false, { "/assets/css/flows-boards.css": [[".bd-mod > .bd-table .bd-hs:focus-visible { outline-offset: 1px; }", ""]] }],
  ["Ledger drill buttons keep the outside ring", "ledger", 1, false, { "/assets/css/flows-sfc.css": [[".sf th .sf-drill:focus-visible { outline-offset: -2px; }", ""]] }],
  ["Flow Lab presets keep the outside ring", "flowlab", 0, false, { "/assets/css/flows-flowlab.css": [["#flPresetB :focus-visible, #flRank :focus-visible { outline-offset: -2px; }", ""]] }],
  ["Strategy strip tiles keep the outside ring", "strategy", 1, false, { "/assets/css/flows-tools.css": [[".tl-strip :is(.tl-tile, .tl-chip):focus-visible { outline-offset: -2px; }\n.tl-strip :is(.tl-tile, .tl-chip).is-on:focus-visible { outline-offset: -4px; }", ""]] }],
  ["the ticker expiry chips keep the outside ring", "ticker", 0, false, { "/assets/css/flows-ticker.css": [[".ftg-xchips .ftg-xchip:focus-visible { outline-offset: -2px; }\n.ftg-xchips .ftg-xchip[aria-pressed=\"true\"]:focus-visible { outline-offset: -4px; }", ""]] }],
  ["a half hidden expiry chip is not scrolled into view", "ticker", 0, false, { "/assets/js/flows-ticker-glance.js": [['onfocus: (e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })', "onfocus: () => {}"]] }],
  ["a half hidden expiry chip stays half hidden on a phone", "ticker", 0, false, { "/assets/js/flows-ticker-glance.js": [['onfocus: (e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })', "onfocus: () => {}"]] }, { width: 390, height: 844 }, true],
  ["the ticker cards draw an invalid outline", "ticker", 0, true, { "/assets/css/flows-ticker.css": [[".ftg-svg:focus-visible, .ftg-card:focus-visible, .ftg-mk:focus-visible { outline: var(--focus-ring);", ".ftg-svg:focus-visible, .ftg-card:focus-visible, .ftg-mk:focus-visible { outline: 2px solid var(--focus-ring);"]] }],
];

const jobs = [];
for (const spec of specs) for (const design of DESIGNS) if (!PLANTS_ONLY && (!ONLY || ONLY.test(spec.id + "@" + design.tag))) jobs.push({ spec, design });
if (!ONLY || PLANTS_ONLY) {
  for (const [name, id, d, bare, patch, view, chip] of PLANTS) {
    const spec = specs.find((s) => s.id === id);
    assert.ok(spec, "planted build names an unknown page: " + id);
    jobs.push({ spec, design: DESIGNS[d], view, plant: { name, bare, patch, chip: Boolean(chip) } });
  }
}
if (!ONLY || PLANTS_ONLY) jobs.push({ spec: specs.find((s) => s.id === "ticker"), design: DESIGNS[0], view: { width: 390, height: 844 }, chip: true });
let next = 0;
const lane = async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    const { stops, wrapped } = await sweep(job.spec, job.design, job.plant ? job.plant.patch : null, Boolean(job.plant) && !job.plant.bare && !job.plant.chip, job.view);
    results.push({ ...job, stops, wrapped });
  }
};

browser = await launch();
try {
  for (const [name, , , , patch] of PLANTS) {
    for (const [file, edits] of Object.entries(patch)) {
      const src = readFileSync(path.join(ROOT, file), "utf8");
      for (const [from] of edits) ok(src.includes(from), `PLANTED BUILD ANCHOR IS MISSING: ${name}`);
    }
  }
  await Promise.all([lane(), lane()]);
  for (const { spec, design, stops, wrapped, plant, chip } of results) {
    const tag = `${spec.id} ${design.tag}`;
    const cut = cutOf(stops);
    const bare = bareOf(stops);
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
