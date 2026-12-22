import assert from "node:assert/strict";
import { open, launch, until, settle } from "./lib/flowlab-world.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const SIZES = [[2560, 1440], [1920, 1080], [1440, 820], [1024, 768], [390, 844]];
const TABS = ["screen", "strikes", "routing", "lit", "groups"];

async function sweep(browser, plant, { first = false, only = null } = {}) {
  const bad = [];
  for (const [w, h] of SIZES) {
    if (only && !only.includes(w)) continue;
    const phone = w < 900;
    for (const tab of TABS) {
      const s = await open(browser, { width: w, height: h, touch: phone, url: "/flows/flowlab/#view=" + tab + "&t=SYX101", mutate: plant ? { "flows-flowlab.css": plant } : {} });
      await until(s.page, () => !document.querySelector(".fl-panel[data-on] .fl-wait"), 50);
      await settle(s.page, 400);
      const r = await s.page.evaluate(() => {
        const de = document.documentElement;
        const panel = document.querySelector(".fl-panel[data-on]");
        const inactive = [...document.querySelectorAll(".fl-panel:not([data-on])")];
        const clipped = [];
        for (const el of panel.querySelectorAll(".fl-mod, .fl-body, .fl-host")) {
          const r = el.getBoundingClientRect();
          for (const c of el.children) {
            if (c.hidden || c.offsetParent === null) continue;
            const q = c.getBoundingClientRect();
            if (q.height > 0 && q.bottom > r.bottom + 1.5) clipped.push((el.id || el.className) + ">" + (c.id || c.className));
          }
        }
        return {
          page: de.scrollHeight - innerHeight, side: de.scrollWidth - innerWidth,
          inertOk: inactive.every((p) => p.hasAttribute("inert") && (getComputedStyle(p).visibility === "hidden" || getComputedStyle(p).display === "none")),
          clipped, cutNotes: [...panel.querySelectorAll(".fl-note")].filter((n) => n.offsetParent !== null && n.scrollHeight > n.clientHeight + 1).map((n) => n.id),
          inner: [...panel.querySelectorAll(".fl-body, .fl-host, .fl-plot")].filter((b) => b.scrollHeight > b.clientHeight + 1 && b.offsetParent !== null).map((b) => b.id || b.className),
          scrollers: [...panel.querySelectorAll("*")].filter((b) => /auto|scroll/.test(getComputedStyle(b).overflowY) && b.scrollHeight > b.clientHeight + 1).map((b) => b.id || b.className),
          lists: [...panel.querySelectorAll(".fl-host")].filter((b) => b.offsetParent !== null).map((b) => ({ id: b.parentElement.id, rows: b.querySelectorAll(".lx-tb .lx-tr").length, more: !!b.closest(".fl-mod").querySelector("[data-all]:not([hidden])") })),
          covered: (() => { const a = panel.getBoundingClientRect(), mods = [...panel.querySelectorAll(".fl-mod")].filter((m) => m.offsetParent !== null).map((m) => m.getBoundingClientRect()); return mods.reduce((n, m) => n + (m.width + 12) * (m.height + 12), 0) / ((a.width + 12) * (a.height + 12)); })(),
          errors: 0,
        };
      });
      const tag = tab + "@" + w + "x" + h;
      if (!phone && r.page > 1) bad.push(tag + " scrolls the page by " + r.page);
      if (r.scrollers.length) bad.push(tag + " scrolls inside " + r.scrollers.join());
      for (const q of r.lists) if (q.rows < 3 || (q.more && q.rows < (phone ? 5 : 3))) bad.push(tag + " lists " + q.rows + " rows in " + q.id);
      if (!phone && r.covered < 0.985) bad.push(tag + " leaves " + Math.round((1 - r.covered) * 100) + "% of its stage without a card");
      if (r.side > 1) bad.push(tag + " scrolls sideways by " + r.side);
      if (!r.inertOk) bad.push(tag + " leaves an inactive panel live");
      if (r.clipped.length) bad.push(tag + " clips " + r.clipped.join());
      if (r.cutNotes.length) bad.push(tag + " cuts the note of " + r.cutNotes.join());
      if (r.inner.length) bad.push(tag + " hides content in " + r.inner.join());
      if (s.log.errors.length) bad.push(tag + " page error " + s.log.errors[0]);
      await s.close();
      if (first && bad.length) return bad;
    }
  }
  return bad;
}

async function keyboard(browser) {
  const bad = [];
  const s = await open(browser, { width: 1440, height: 820 });
  await until(s.page, () => !!document.querySelector("#flScreenB .lx-tr[data-c]"));
  await s.page.focus('.fl-tab[data-view="screen"]');
  await s.page.keyboard.press("ArrowRight");
  await settle(s.page, 200);
  let v = await s.page.evaluate(() => document.querySelector(".fl-panel[data-on]").getAttribute("data-view"));
  if (v !== "strikes") bad.push("ArrowRight went to " + v);
  await s.page.keyboard.press("End");
  await settle(s.page, 200);
  v = await s.page.evaluate(() => document.querySelector(".fl-panel[data-on]").getAttribute("data-view"));
  if (v !== "groups") bad.push("End went to " + v);
  await s.page.keyboard.press("Home");
  await settle(s.page, 200);
  v = await s.page.evaluate(() => document.querySelector(".fl-panel[data-on]").getAttribute("data-view"));
  if (v !== "screen") bad.push("Home went to " + v);
  await s.close();
  return bad;
}

async function showAll(browser) {
  const bad = [];
  const s = await open(browser, { width: 1024, height: 768, url: "/flows/flowlab/#view=lit" });
  await until(s.page, () => !!document.querySelector("#flLitMarketB .lx-tb .lx-tr"));
  await settle(s.page, 400);
  const r = await s.page.evaluate(() => {
    const m = document.getElementById("flLitMarketM");
    return { shown: document.querySelectorAll("#flLitMarketB .lx-tb .lx-tr").length, btn: !!m && !m.hidden, label: m ? m.textContent : "" };
  });
  if (!r.btn) bad.push("this fixture hides no rows, so the whole list is not offered");
  if (r.btn && r.label !== "All 60") bad.push("the button does not say how many there are: " + r.label);
  if (r.shown >= 60) bad.push("the card claims to show all " + r.shown);
  if (r.btn) {
    await s.page.click("#flLitMarketM");
    await settle(s.page, 200);
    const d = await s.page.evaluate(() => ({ open: document.getElementById("flAll").open, rows: document.querySelectorAll("#flAllB .lx-tb .lx-tr").length }));
    if (!d.open || d.rows !== 60) bad.push("the whole list holds " + d.rows + " of 60");
    await s.page.keyboard.press("Escape");
  }
  await s.close();
  return bad;
}

const browser = await launch();
try {
  const a = await sweep(browser, null);
  ok(a.length === 0, "layout: " + a.slice(0, 6).join("; "));
  const k = await keyboard(browser);
  ok(k.length === 0, "keyboard: " + k.join("; "));
  const t = await showAll(browser);
  ok(t.length === 0, "show all: " + t.join("; "));
  const grow = (src) => src + "\n.fl-body { min-height: 2400px; }\n";
  const p1 = await sweep(browser, grow, { first: true });
  ok(p1.length > 0, "planted build 43 (modules taller than the stage) survived");
  const swap = (src, from, to) => { assert.equal(src.split(from).length - 1, 1, "a planted build applies exactly once: " + from); return src.replace(from, () => to); };
  const loose = (src) => swap(src, ".fl-panel { grid-area: 1 / 1;", ".fl-panel { grid-area: auto;");
  const p2 = await sweep(browser, loose, { first: true });
  ok(p2.length > 0, "planted build 44 (panels not stacked) survived");
  const live = (src) => swap(src, "min-width: 0; min-height: 0; visibility: hidden; }", "min-width: 0; min-height: 0; visibility: visible; }");
  const p3 = await sweep(browser, live, { first: true });
  ok(p3.length > 0, "planted build 45 (inactive panels visible) survived");
  const flat = (src) => swap(src, "  .fl-host { flex: none; padding: 0; }\n", "  .fl-host { padding: 0; }\n");
  const p4 = await sweep(browser, flat, { only: [390] });
  ok(p4.some((b) => / lists [0-4] rows in /.test(b)), "planted build 94 (a phone list with no height of its own) survived: " + p4.join("; "));
  const half = (src) => swap(src, "grid-template-columns: minmax(0, 1.72fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1.12fr) minmax(0, 1fr); }", "grid-template-columns: minmax(0, 1.72fr) minmax(0, 1fr) 300px; grid-template-rows: minmax(0, 1.12fr) minmax(0, 1fr); }").replace(".fl-hero { grid-column: 1 / -1; }", ".fl-hero { grid-column: 1 / 3; }");
  const p5 = await sweep(browser, half, { only: [1440] });
  ok(p5.some((b) => / without a card/.test(b)), "planted build 95 (a third of the stage left blank) survived: " + p5.join("; "));
} finally {
  await browser.close();
}
console.log("flows-flowlab-onescreen: " + checks + " checks");
