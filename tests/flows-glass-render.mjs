import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { openShell } from "./lib/shell-world.mjs";
import { settle, applyMode, clearMode, measureText, low } from "./lib/glass-world.mjs";

const LUX = "/assets/css/flows-lux.css";
const PAGES = [["home", "/flows/"], ["board", "/flows/long/"], ["market", "/flows/market/"], ["name", "/flows/ticker/?t=NVDA"], ["moves", "/flows/moves/"]];
const MODES = ["reduced-transparency", "contrast-more", "forced"];
const INKS = ["--label-1", "--label-2", "--label-3"];
const MORE = 7;

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const material = () => {
  const drawn = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && s.visibility !== "hidden" && Number(s.opacity) > 0; };
  const say = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + [...e.classList].slice(0, 2).map((c) => "." + c).join("");
  const blur = new Set();
  for (const e of document.body.querySelectorAll("*")) {
    if (e instanceof SVGElement || !drawn(e)) continue;
    for (const p of [null, "::before", "::after"]) {
      const s = getComputedStyle(e, p), f = s.backdropFilter || s.webkitBackdropFilter;
      if (f && f !== "none" && (!p || s.content !== "none")) blur.add(say(e) + (p || "") + " " + f.slice(0, 60));
    }
  }
  const sky = [...document.body.children].filter((e) => e.matches(".fx-sky, .fx-ground, .fx-eave, .fx-yard, .fx-snow") && getComputedStyle(e).display !== "none").map(say);
  return { blur: [...blur], sky };
};

const sheet = () => {
  const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const alpha = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return cx.getImageData(0, 0, 1, 1).data[3] / 255; };
  const d = document.querySelector("dialog[open]");
  return d ? { alpha: alpha(getComputedStyle(d).backgroundColor), blur: getComputedStyle(d).backdropFilter || "none" } : null;
};

const inks = (names) => {
  const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const at = (...fills) => { cx.clearRect(0, 0, 1, 1); for (const f of fills) { cx.fillStyle = f; cx.fillRect(0, 0, 1, 1); } const d = cx.getImageData(0, 0, 1, 1).data; return 0.2126 * lin(d[0]) + 0.7152 * lin(d[1]) + 0.0722 * lin(d[2]); };
  const el = document.createElement("i");
  document.body.append(el);
  const colour = (v) => { el.style.color = `var(${v})`; return getComputedStyle(el).color; };
  const out = names.map((n) => { const g = at(colour("--surface-1")), t = at(colour("--surface-1"), colour(n)); return (Math.max(g, t) + 0.05) / (Math.min(g, t) + 0.05); });
  el.remove();
  return out;
};

async function faults(browser, [name, url], { patch = null, modes = ["default", ...MODES], text = true } = {}) {
  const bad = [], { ctx, page, errors } = await openShell(browser, url, { patch, size: [1440, 820] });
  let runs = 0;
  try {
    await settle(page);
    for (const mode of modes) {
      await applyMode(page, mode);
      if (text) {
        const got = await measureText(page, { scrollSteps: 0 });
        runs += got.length;
        if (got.length < 40) bad.push(`${name}, ${mode}: only ${got.length} runs of text were found`);
        bad.push(...low(got).map((l) => `${name}, ${mode}: ${l}`));
      }
      if (mode !== "default") {
        const m = await page.evaluate(material);
        for (const b of m.blur) bad.push(`${name}, ${mode}: ${b} still blurs what is behind it`);
        for (const s of m.sky) bad.push(`${name}, ${mode}: ${s} is still drawn`);
        await page.locator("#fxSearch").click();
        await page.waitForTimeout(350);
        const d = await page.evaluate(sheet);
        if (!d) bad.push(`${name}, ${mode}: the search did not open`);
        else if (d.alpha < 1 || d.blur !== "none") bad.push(`${name}, ${mode}: the open sheet shows the page through (alpha ${d.alpha.toFixed(2)}, ${d.blur})`);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(250);
      }
      if (mode === "contrast-more" || mode === "reduced-transparency") {
        const r = await page.evaluate(inks, INKS);
        r.forEach((v, i) => { if (v < MORE) bad.push(`${name}, ${mode}: ${INKS[i]} reads at ${v.toFixed(1)}:1 on a pane, under ${MORE}:1`); });
      }
      await clearMode(page, mode);
    }
    for (const e of errors) bad.push(`${name}: ${e}`);
  } finally { await ctx.close(); }
  return { bad, runs };
}

const WRONG = [
  ["a third ink too faint to read", { modes: ["default"] }, { [LUX]: [["--label-3: rgba(224, 230, 243, 0.54);", "--label-3: rgba(224, 230, 243, 0.30);"]] }, /:1 \(needs/],
  ["the inks are not raised for a reader who asks for contrast", { modes: ["contrast-more"], text: false }, { [LUX]: [["--label-2: var(--lx-ink-2); --label-3: var(--lx-ink-3);", ""]] }, /--label-3 reads at/],
  ["a sheet keeps its glass with transparency off", { modes: ["reduced-transparency"], text: false }, { [LUX]: [["{ background: var(--surface-2); -webkit-backdrop-filter: none; backdrop-filter: none; }", "{}"], ["--lx-float: var(--surface-2); ", ""], ["--mat-thick: var(--surface-2); ", ""]] }, /shows the page through/],
  ["the sky is drawn when more contrast is asked", { modes: ["contrast-more"], text: false }, { [LUX]: [['@media (prefers-contrast: more) {\n .flows-body[data-lux="1"] > .fx-sky { display: none; }\n}', ""]] }, /fx-sky is still drawn/],
  ["the chrome keeps its blur in forced colours", { modes: ["forced"], text: false }, { [LUX]: [["--mat-blur: none; --mat-blur-thick: none;", ""]] }, /still blurs/],
];

const only = new RegExp(process.env.GLASS_ONLY || ".");
const found = [], missed = [];
const browser = await launch();
try {
  for (const p of PAGES.filter((x) => only.test(x[0]))) {
    const { bad, runs } = await faults(browser, p);
    found.push(...bad);
    checks++;
    console.log(`  ${p[0]}: ${runs} runs of text in four display modes, ${bad.length} faults`);
  }
  if (only.test("planted")) for (const [title, opts, patch, want] of WRONG) {
    const { bad } = await faults(browser, ["moves", "/flows/moves/"], { patch, ...opts });
    const hit = bad.find((b) => want.test(b));
    checks++;
    if (hit) console.log(`  planted, ${title}: ${hit.slice(0, 150)}`);
    else missed.push(`${title} (${bad.slice(0, 3).join(" | ") || "nothing failed"})`);
  }
} finally { await browser.close(); }
ok(found.length === 0, "text reads over its own pixels in every display mode, and a reader who asks for no glass gets none\n  " + found.slice(0, 40).join("\n  "));
ok(missed.length === 0, "EVERY PLANTED WRONG BUILD IS CAUGHT\n  " + missed.join("\n  "));
console.log(`✓ flows-glass-render: ${checks} checks: text at 4.5:1 over its own pixels with and without glass on five pages, opaque sheets, no blur and no sky where a reader asks for none, inks at ${MORE}:1 for a reader who asks for contrast; ${WRONG.length} planted wrong builds caught`);
