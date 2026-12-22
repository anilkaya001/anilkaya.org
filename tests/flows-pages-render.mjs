import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { ROUTES, openShell } from "./lib/shell-world.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASELINE_FILE = path.join(HERE, "fixtures-pages-render-baseline.json");
const UPDATE = process.env.PAGES_RENDER_UPDATE === "1";
const ONLY = process.env.PAGES_RENDER_ONLY ? new RegExp(process.env.PAGES_RENDER_ONLY) : null;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const WIDTHS = [320, 390, 1440];
const SPECS = ROUTES;
ok(SPECS.length >= 24 && new Set(SPECS.map((s) => s.id)).size === SPECS.length, `every page of the route table is in the list once (${SPECS.length})`);

const RULES = {
  contrast: ["color-contrast"],
  names: ["button-name", "link-name", "input-button-name", "label", "select-name", "aria-input-field-name", "image-alt", "aria-command-name", "aria-toggle-field-name"],
  structure: ["page-has-heading-one", "heading-order", "empty-heading", "duplicate-id-aria", "aria-valid-attr", "aria-valid-attr-value", "aria-allowed-attr", "aria-required-attr", "aria-roles", "html-has-lang", "document-title"],
};

const measure = () => {
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(e);
    return cs.visibility !== "hidden" && cs.display !== "none";
  };
  const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")];
  const shown = heads.filter(visible);
  let skipped = 0;
  let prev = 0;
  for (const h of shown) {
    const level = Number(h.tagName[1]);
    if (prev && level > prev + 1) skipped++;
    prev = level;
  }
  const interactive = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link]")]
    .filter((e) => visible(e) && !e.closest("[inert]") && !e.closest(".visually-hidden") && !e.disabled);
  const hit = (e) => {
    const own = e.getBoundingClientRect();
    if (own.width >= 44 && own.height >= 44) return own;
    let r = own;
    const mine = (i, j) => { const at = document.elementFromPoint(i, j); return Boolean(at && (e.contains(at) || at.contains(e) && at.closest("label"))); }, open = () => mine(r.left + r.width / 2, r.top + r.height / 2);
    if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth || !open()) { e.scrollIntoView({ block: "center", inline: "center" }); r = e.getBoundingClientRect(); }
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!open()) return own;
    const far = (dx, dy) => { let k = 0; while (k < 22 && mine(x + dx * (k + 1), y + dy * (k + 1))) k++; return k; };
    return { width: Math.max(own.width, far(-1, 0) + far(1, 0) + 1), height: Math.max(own.height, far(0, -1) + far(0, 1) + 1) };
  };
  const ownSmall = interactive.filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width < 44 || r.height < 44;
  });
  const ownTiny = interactive.filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width < 24 || r.height < 24;
  });
  const small = interactive.filter((e) => {
    const r = hit(e);
    return r.width < 44 || r.height < 44;
  });
  const tiny = interactive.filter((e) => {
    const r = hit(e);
    return r.width < 24 || r.height < 24;
  });
  const describe = (e) => {
    const r = e.getBoundingClientRect();
    const cls = typeof e.className === "string" ? e.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".") : "";
    const label = (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${cls ? "." + cls : ""} ${Math.round(r.width)}x${Math.round(r.height)} "${label}"`;
  };
  return {
    tinyAt: tiny.slice(0, 12).map(describe),
    smallAt: small.slice(0, 24).map(describe),
    h1: heads.filter((h) => h.tagName === "H1").length,
    h1Visible: shown.filter((h) => h.tagName === "H1").length,
    skippedLevels: skipped,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    targets: interactive.length,
    targetsUnder44: small.length,
    targetsUnder24: tiny.length,
    ownUnder44: ownSmall.length,
    ownUnder24: ownTiny.length,
    nodes: document.getElementsByTagName("*").length,
  };
};

async function axeCounts(page) {
  await page.evaluate(AXE);
  const result = await page.evaluate(async (rules) => {
    const all = [...new Set(Object.values(rules).flat())];
    const run = await window.axe.run(document, { runOnly: { type: "rule", values: all }, resultTypes: ["violations"] });
    return run.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes.slice(0, 2).map((n) => n.target.join(" ")) }));
  }, RULES);
  const byRule = Object.fromEntries(result.map((v) => [v.id, v.nodes]));
  const sum = (ids) => ids.reduce((t, id) => t + (byRule[id] || 0), 0);
  return {
    contrast: sum(RULES.contrast),
    names: sum(RULES.names),
    structure: sum(RULES.structure),
    detail: result,
  };
}

async function dockState(page, width) {
  const tab = page.locator("#askDockTab");
  if (!(await tab.count())) return { present: false };
  const tabShown = await tab.isVisible();
  const before = await page.evaluate(() => {
    const panel = document.getElementById("askDockPanel");
    return { role: panel.getAttribute("role"), hidden: panel.hidden, modal: panel.getAttribute("aria-modal") };
  });
  if (tabShown) await tab.click();
  else {
    await page.evaluate(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
    await page.keyboard.press("?");
  }
  await page.waitForTimeout(500);
  const open = await page.evaluate(() => {
    const panel = document.getElementById("askDockPanel");
    const dock = document.getElementById("askDock");
    const inertIds = ["flowsMain", "fxSide", "fxBar", "fxTabs"].filter((id) => { const n = document.getElementById(id); return n && n.inert; });
    const focusable = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex='-1'])")]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && !e.disabled && !panel.contains(e) && !e.closest("[inert]") && getComputedStyle(e).visibility !== "hidden";
      });
    const a = document.activeElement;
    return {
      role: panel.getAttribute("role"), modal: panel.getAttribute("aria-modal"), hidden: panel.hidden, isOpen: dock.classList.contains("is-open"),
      expanded: document.getElementById("askDockTab").getAttribute("aria-expanded"), inertIds, tabbableBehind: focusable.length,
      focusInside: !!a && panel.contains(a), label: panel.getAttribute("aria-label"),
    };
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const closed = await page.evaluate(() => {
    const panel = document.getElementById("askDockPanel");
    return { hidden: panel.hidden, inert: ["flowsMain", "fxSide", "fxBar", "fxTabs"].some((id) => { const n = document.getElementById(id); return n && n.inert; }),
      focusOnTab: document.activeElement === document.getElementById("askDockTab") };
  });
  return { present: true, tabShown, width, before, open, closed };
}

const RATCHET = ["contrast", "names", "structure", "overflowPx", "targetsUnder24"];
const baseline = existsSync(BASELINE_FILE) ? JSON.parse(readFileSync(BASELINE_FILE, "utf8")) : {};
const measured = {};
const failures = [];
const notes = [];

const browser = await chromium.launch();
const started = Date.now();
try {
  for (const spec of SPECS) {
    for (const width of WIDTHS) {
      if (ONLY && !ONLY.test(`${spec.id}@${width}`)) continue;
      const coarse = width < 600;
      const key = `${spec.id}@${width}`;
      let ctx = null;
      try {
        const world = await openShell(browser, spec.url, { size: [width, coarse ? 844 : 900], user: "anilkaya" });
        const { page, asked, errors } = world;
        ctx = world.ctx;
        const m = await page.evaluate(measure);
        const a = await axeCounts(page);
        const dock = spec.open ? { present: false } : await dockState(page, width);
        measured[key] = { ...m, overflowPx: Math.max(0, m.overflowX), contrast: a.contrast, names: a.names, structure: a.structure, requests: asked.length, coarse };

        const label = `${spec.id} at ${width}px`;
        eq(m.h1, 1, `${label}: exactly one h1`);
        eq(m.skippedLevels, 0, `${label}: visible headings skip no level`);
        eq(errors.length, 0, `${label}: no uncaught page errors ${errors.join(" | ")}`);
        if (!spec.open) {
          ok(dock.present, `${label}: the Ask dock is on the page`);
          if (dock.present) {
            const narrow = width < 1200;
            eq(dock.before.hidden, true, `${label}: the dock starts closed`);
            eq(dock.open.isOpen && dock.open.expanded === "true" && dock.open.hidden === false, true, `${label}: the dock opens (${dock.tabShown ? "tab" : "? key, the only opener below 768px"}) and the tab says so`);
            eq(dock.open.role, narrow ? "dialog" : "complementary", `${label}: the open dock is a ${narrow ? "dialog" : "complementary landmark"}`);
            eq(dock.open.modal, narrow ? "true" : null, `${label}: aria-modal exactly when it is a dialog`);
            ok(!!dock.open.label, `${label}: the dock has an accessible name`);
            if (narrow) {
              eq(dock.open.tabbableBehind, 0, `${label}: nothing outside the open dialog can take focus`);
              ok(dock.open.inertIds.includes("flowsMain"), `${label}: the main region is inert behind the dialog`);
              eq(dock.open.focusInside, true, `${label}: focus moved into the dialog`);
            } else {
              eq(dock.open.inertIds.length, 0, `${label}: the page stays usable beside the side panel`);
            }
            eq(dock.closed.hidden, true, `${label}: Escape closes the dock`);
            eq(dock.closed.inert, false, `${label}: closing releases the inert regions`);
            if (dock.tabShown) eq(dock.closed.focusOnTab, true, `${label}: focus returns to the Ask tab`);
          }
        }

        const base = baseline[key];
        if (!UPDATE) {
          if (!base) failures.push(`${key}: no baseline entry; run PAGES_RENDER_UPDATE=1 node flows-pages-render.mjs`);
          else {
            const metrics = coarse ? [...RATCHET, "targetsUnder44"] : RATCHET;
            for (const metric of metrics) {
              const now = measured[key][metric];
              const where = metric === "targetsUnder24" ? measured[key].tinyAt : metric === "targetsUnder44" ? measured[key].smallAt : a.detail.filter((v) => (RULES[metric] || []).includes(v.id)).map((v) => ({ id: v.id, sample: v.sample }));
              if (process.env.PAGES_RENDER_DEBUG === "1" && (metric === "targetsUnder24" || metric === "targetsUnder44")) console.log(`${key} ${metric} ${now}: ${JSON.stringify(where)}`);
              if (now > base[metric]) failures.push(`${key}: ${metric} ${now} is over its baseline ${base[metric]} ${JSON.stringify(where)}`);
              else if (now < base[metric]) notes.push(`${key}: ${metric} ${now} is under its baseline ${base[metric]}; lower it with PAGES_RENDER_UPDATE=1`);
            }
          }
        }
      } catch (error) {
        failures.push(`${spec.id}@${width}: ${String(error && error.message || error).slice(0, 400)}`);
      } finally {
        if (ctx) await ctx.close();
      }
    }
  }
} finally {
  await browser.close();
}

if (process.env.PAGES_RENDER_DUMP) writeFileSync(process.env.PAGES_RENDER_DUMP, JSON.stringify(measured));
if (UPDATE && ONLY) {
  console.error("PAGES_RENDER_UPDATE rewrites the whole baseline and cannot be combined with PAGES_RENDER_ONLY");
  process.exit(1);
}
if (UPDATE) {
  const next = {};
  for (const [key, m] of Object.entries(measured)) {
    next[key] = { contrast: m.contrast, names: m.names, structure: m.structure, overflowPx: m.overflowPx, targetsUnder24: m.targetsUnder24, ...(m.coarse ? { targetsUnder44: m.targetsUnder44 } : {}) };
  }
  writeFileSync(BASELINE_FILE, JSON.stringify(next, null, 1) + "\n");
  console.log(`baseline written for ${Object.keys(next).length} page and width pairs`);
} else {
  if (!ONLY) {
    ok(Object.keys(measured).length === SPECS.length * WIDTHS.length, `every page rendered at every width (${Object.keys(measured).length})`);
    const extra = Object.keys(baseline).filter((k) => !(k in measured));
    ok(extra.length === 0, `the baseline names no page that was not rendered: ${extra.join(", ")}`);
  }
}

const summary = process.env.GITHUB_STEP_SUMMARY;
if (summary) {
  const rows = Object.entries(measured).map(([key, m]) => `| ${key} | ${m.h1} | ${m.skippedLevels} | ${m.overflowX} | ${m.contrast} | ${m.names} | ${m.structure} | ${m.targets} | ${m.targetsUnder44} | ${m.targetsUnder24} | ${m.nodes} |`);
  appendFileSync(summary, [
    "### flows-pages-render",
    "",
    "| page@width | h1 | skipped levels | overflow px | contrast | unnamed | structure | targets | under 44 | under 24 | nodes |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n"));
}

for (const n of notes) console.log("  improved: " + n);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`✓ flows-pages-render: ${checks} checks — ${SPECS.length} pages at ${WIDTHS.join("/")} px against the dry-run emit (${Math.round((Date.now() - started) / 1000)} s): one h1, no skipped heading level, no page error, the dock a dialog with focus and inert behind it when narrow and a landmark beside the page when wide, and the counts of contrast failures, unnamed controls, structure failures, overflow pixels and small touch targets held at their committed baseline`);
