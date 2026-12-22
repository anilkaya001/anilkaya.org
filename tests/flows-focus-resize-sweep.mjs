import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { SHIPPED, SETTLED, FREEZE, htmlAt, extra, memberPage, mount, dropEmit, specs } from "./lib/sweep-world.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ONLY = process.env.FOCUS_RESIZE_ONLY ? new RegExp(process.env.FOCUS_RESIZE_ONLY) : null;
const PLANTS_ONLY = process.env.FOCUS_RESIZE_PLANTS === "1";
const REPORT = process.env.REPORT_ONLY === "1";
const PICKS = 8;
const WAIT_REBUILD = 3000;
const WAIT_FOCUS = 2500;

const VIEWS = [
  { tag: "desk", width: 1440, height: 820, drop: 80 },
  { tag: "phone", width: 390, height: 844, drop: 30 },
];
const DROPS = { desk: { market: 230 } };
const COMBOS = VIEWS.map((view) => ({ view, name: view.tag }));
const part = (process.argv.find((a) => a.startsWith("--part=")) || "").slice(7);
const chosen = part ? [COMBOS[Number(part.split("/")[0]) - 1]] : COMBOS;
assert.ok(chosen.every(Boolean), "an unknown part: " + part);

const REBUILDS = {
  desk: ["desk", "flowlab", "market", "moves", "network", "now", "overview", "strategy", "ticker"],
  phone: ["desk", "flowlab", "market", "moves", "network", "now", "rotation", "strategy", "ticker"],
};

let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks++;
};

const COLLECT = () => {
  const SEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  const shown = (el) => {
    if (el.closest("[inert]")) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none";
  };
  const seen = new Map();
  const out = [];
  for (const el of document.querySelectorAll(SEL)) {
    if (!shown(el)) continue;
    const ds = Object.entries(el.dataset || {}).filter(([k]) => /^(t|id|k|key|v|view|tab|name|row|ticker|sym)$/i.test(k)).map(([k, v]) => k + "=" + v).join(",");
    const base = [el.tagName.toLowerCase(), el.id || "", ds, (el.getAttribute("aria-label") || "").slice(0, 40), (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 28)].join("|");
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    const parent = el.parentElement;
    const cls = parent ? String(parent.className && parent.className.baseVal !== undefined ? parent.className.baseVal : parent.className).trim().split(/\s+/).slice(0, 2).join(".") : "";
    out.push({ el, sig: base + "#" + n, where: parent ? (parent.id ? "#" + parent.id : parent.tagName.toLowerCase() + "." + cls) : "" });
  }
  window.__cand = out;
  return out.map((o) => ({ sig: o.sig, where: o.where }));
};

let browser;

async function resize(raw, width, height) {
  await raw.setViewportSize({ width, height });
  await raw.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await raw.waitForFunction(SETTLED, null, { timeout: 30000 });
}

async function sweep(spec, combo, patch = null) {
  const { view } = combo, drop = (DROPS[view.tag] || {})[spec.id] || view.drop;
  const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const raw = await ctx.newPage();
  const page = memberPage(raw);
  const rec = { id: spec.id, n: 0, replaced: 0, tested: 0, kept: 0, kin: 0, untouched: 0, lost: [], wrong: [], errors: [] };
  raw.on("pageerror", (e) => rec.errors.push(String(e).slice(0, 120)));
  try {
    const [pathname, search = ""] = spec.url.split("?");
    const first = await htmlAt(SHIPPED, pathname, search ? "?" + search : "");
    await mount(page, first ? first.text : "", spec.url, patch, extra);
    await raw.addStyleTag({ content: FREEZE });
    await raw.waitForFunction(SETTLED, null, { timeout: 60000 });
    await raw.evaluate(() => {
      const first = document.querySelector("a[href], button:not([disabled]), input:not([disabled])");
      if (first) first.focus({ preventScroll: true });
    });
    rec.kernel = await raw.evaluate(() => Boolean(window.FlowsUI));
    if (rec.kernel) await raw.waitForFunction(() => document.documentElement.dataset.focusKeep === "on", null, { timeout: 15000 });
    const before = await raw.evaluate(COLLECT);
    rec.n = before.length;
    if (!rec.kernel) return rec;
    await resize(raw, view.width - drop, view.height);
    if (REBUILDS[view.tag].includes(spec.id)) {
      await raw.waitForFunction(() => window.__cand.some((o) => !o.el.isConnected), null, { timeout: WAIT_REBUILD }).catch(() => {});
      await raw.waitForFunction(SETTLED, null, { timeout: 30000 });
    }
    const gone = await raw.evaluate(() => window.__cand.filter((o) => !o.el.isConnected).map((o) => ({ sig: o.sig, where: o.where })));
    rec.replaced = gone.length;
    await resize(raw, view.width, view.height);
    const groups = new Map();
    for (const g of gone) {
      if (!groups.has(g.where)) groups.set(g.where, []);
      groups.get(g.where).push(g.sig);
    }
    const picks = [];
    for (const [, sigs] of groups) {
      picks.push(sigs[0]);
      if (sigs.length > 2) picks.push(sigs[Math.floor(sigs.length / 2)]);
    }
    for (const sig of picks.slice(0, PICKS)) {
      const list = await raw.evaluate(COLLECT);
      if (!list.some((o) => o.sig === sig)) { rec.untouched++; continue; }
      const focused = await raw.evaluate((s) => {
        const o = window.__cand.find((x) => x.sig === s);
        if (!o) return false;
        o.el.focus({ preventScroll: true });
        window.__first = o.el;
        return document.activeElement === o.el;
      }, sig);
      if (!focused) { rec.untouched++; continue; }
      await raw.setViewportSize({ width: view.width - drop, height: view.height });
      const rebuilt = await raw.waitForFunction(() => !window.__first.isConnected, null, { timeout: WAIT_REBUILD }).then(() => true, () => false);
      if (!rebuilt) { rec.untouched++; await resize(raw, view.width, view.height); continue; }
      await raw.waitForFunction(() => document.activeElement && document.activeElement !== document.body, null, { timeout: WAIT_FOCUS }).catch(() => {});
      await raw.waitForFunction(SETTLED, null, { timeout: 30000 });
      const state = await raw.evaluate(() => {
        const a = document.activeElement;
        return { body: !a || a === document.body, name: a && a.tagName ? a.tagName.toLowerCase() + (a.id ? "#" + a.id : "") + ":" + (a.getAttribute("aria-label") || a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30) : "" };
      });
      rec.tested++;
      if (state.body) rec.lost.push(sig);
      else {
        await raw.evaluate(COLLECT);
        const now = await raw.evaluate((s) => {
          const a = document.activeElement;
          const o = window.__cand.find((x) => x.el === a);
          if (o && o.sig === s) return { same: true };
          const twin = window.__cand.find((x) => x.sig === s);
          const near = (from, to) => { let n = from; for (let i = 0; i < 3 && n; i++, n = n.parentElement) if (n === to) return true; return false; };
          if (twin && twin.el !== a && (near(twin.el, a) || near(a, twin.el))) return { kin: true };
          return { sig: o ? o.sig : null };
        }, sig);
        if (now.same) rec.kept++;
        else if (now.kin) { rec.kept++; rec.kin++; }
        else rec.wrong.push(sig + " -> " + (now.sig || state.name));
      }
      await resize(raw, view.width, view.height);
    }
  } catch (error) {
    rec.errors.push(String(error.message || error).slice(0, 200));
  } finally {
    await ctx.close().catch(() => {});
  }
  return rec;
}

const PLANTS = [
  ["a keeper that never repairs a lost focus", ["flowlab", "overview"], { "/assets/js/flows-focus-keep.js": [['on("focusout", lost);', ""]] }],
];

const jobs = [];
if (!PLANTS_ONLY) for (const combo of chosen) for (const spec of specs) if (!ONLY || ONLY.test(spec.id)) jobs.push({ spec, combo });
const planted = [];
if (!ONLY && (PLANTS_ONLY || chosen.some((c) => c.name === "desk"))) {
  const combo = COMBOS.find((c) => c.name === "desk");
  for (const [name, ids, patch] of PLANTS) for (const id of ids) planted.push({ spec: specs.find((s) => s.id === id), combo, name, patch });
}

browser = await chromium.launch();
const results = [];
let next = 0;
const lane = async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    results.push({ ...job, rec: await sweep(job.spec, job.combo) });
  }
};
const plantResults = [];
let nextPlant = 0;
const plantLane = async () => {
  while (nextPlant < planted.length) {
    const job = planted[nextPlant++];
    plantResults.push({ ...job, rec: await sweep(job.spec, job.combo, job.patch) });
  }
};
try {
  for (const [name, , patch] of PLANTS) {
    for (const [file, edits] of Object.entries(patch)) {
      const src = readFileSync(path.join(ROOT, file), "utf8");
      for (const [from] of edits) ok(src.split(from).length === 2, `PLANTED BUILD ANCHOR IS MISSING OR REPEATED: ${name}`);
    }
  }
  await Promise.all([lane(), lane(), plantLane()]);
  for (const { spec, combo, rec } of results.sort((a, b) => (a.combo.name + a.spec.id).localeCompare(b.combo.name + b.spec.id))) {
    const tag = `${spec.id} (${combo.name})`;
    if (REPORT) {
      console.log(tag, `focusables ${rec.n}, replaced ${rec.replaced}, tested ${rec.tested}, kept ${rec.kept}, kin ${rec.kin}, untouched ${rec.untouched}, lost ${rec.lost.length}, wrong ${rec.wrong.length}`, rec.lost.slice(0, 4).join(" ; "), rec.wrong.slice(0, 3).join(" ; "));
      continue;
    }
    ok(rec.errors.length === 0, `${tag}: page errors ${rec.errors.join(" / ")}`);
    ok(rec.n >= 3, `${tag}: only ${rec.n} focusable controls were found`);
    ok(rec.lost.length === 0, `${tag}: focus fell to the page after a resize for ${rec.lost.length} of ${rec.tested} controls: ${rec.lost.slice(0, 4).join(" ; ")}`);
    ok(rec.wrong.length === 0, `${tag}: focus was put on another control after a resize: ${rec.wrong.slice(0, 3).join(" ; ")}`);
    const floor = REBUILDS[combo.name].includes(spec.id) ? 1 : 0;
    ok(rec.tested >= floor, `${tag}: the resize rebuilt no control that could be tested (${rec.tested} tested, ${rec.untouched} not rebuilt); the page no longer repaints on a resize, so update REBUILDS`);
  }
  const byPlant = new Map();
  for (const { name, rec } of plantResults) {
    if (!byPlant.has(name)) byPlant.set(name, 0);
    byPlant.set(name, byPlant.get(name) + rec.lost.length + rec.wrong.length);
  }
  for (const [name, n] of byPlant) ok(n > 0, `PLANTED WRONG BUILD IS CAUGHT BY THE FOCUS RESIZE SWEEP: ${name}`);
  console.log(`flows-focus-resize-sweep: ${checks} checks, ${results.length} page sweeps in ${chosen.map((c) => c.name).join(" and ")}, ${byPlant.size} planted wrong builds`);
} finally {
  await browser.close();
  dropEmit();
}
