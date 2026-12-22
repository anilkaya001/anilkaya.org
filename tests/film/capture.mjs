import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch } from "../lib/browser.mjs";
import { FPS, SCENES, STAGE, WIDTH } from "./storyboard.mjs";

const ease = (u) => { const x = Math.max(0, Math.min(1, u)); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
const nameOf = (i) => `f${String(i + 1).padStart(5, "0")}.jpg`;

const DRESS = () => {
  if (document.getElementById("filmCursor")) return;
  const css = document.createElement("style"), dot = document.createElement("div");
  css.textContent = `#filmCursor{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;z-index:2147483646;border-radius:50%;background:rgba(255,255,255,.92);box-shadow:0 0 0 7px rgba(255,255,255,.14),0 0 26px rgba(255,255,255,.45);pointer-events:none;padding:0;border:0;overflow:visible}
#filmCursor[data-down]{box-shadow:0 0 0 13px rgba(255,255,255,.2),0 0 34px rgba(255,255,255,.6)}`;
  document.head.append(css);
  dot.id = "filmCursor"; dot.setAttribute("aria-hidden", "true"); dot.popover = "manual";
  document.body.append(dot);
  dot.showPopover();
};

const STEP = ({ ms, x, y, down }) => {
  for (const a of document.getAnimations()) {
    try {
      if (!a.filmed) { if (a.playState === "finished" || a.playState === "idle") continue; a.filmed = true; a.pause(); }
      const end = a.effect.getComputedTiming().endTime, next = Number(a.currentTime || 0) + ms;
      if (Number.isFinite(end) && next >= end) a.finish(); else a.currentTime = next;
    } catch {}
  }
  const dot = document.getElementById("filmCursor");
  if (!dot) return;
  const layers = document.querySelectorAll(":modal, :popover-open").length;
  if (document.body.filmLayers !== layers) { document.body.filmLayers = layers; dot.hidePopover(); dot.showPopover(); }
  dot.style.transform = `translate(${x}px, ${y}px)`;
  dot.toggleAttribute("data-down", down);
};

const PLACE = ({ sel, text, nth }) => {
  const re = text ? new RegExp(text, "i") : null;
  const all = [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest("[inert]") && (!re || re.test((e.getAttribute("aria-label") || "") + " " + e.textContent.trim())));
  const e = all[nth || 0];
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return [r.x, r.y, r.width, r.height];
};

async function pointAt(page, where) {
  if (Array.isArray(where)) return where;
  for (let i = 0; i < 25; i++) {
    const box = await page.evaluate(PLACE, { sel: where.on, text: where.text || null, nth: where.nth || 0 });
    if (box && box[2] > 0) return [box[0] + box[2] * (where.u ?? 0.5), box[1] + box[3] * (where.v ?? 0.5)];
    await page.clock.runFor(100);
  }
  throw new Error("the film finds nothing at " + where.on + (where.text ? " " + where.text : ""));
}

async function shoot(browser, scene, dir, log, { limit = 0, every = 1 }) {
  const phone = Boolean(scene.phone), size = phone ? [390, 844] : [WIDTH, STAGE], shown = scene.cursor !== false && !phone;
  const { openShell } = await import("../lib/shell-world.mjs");
  const world = scene.open ? await scene.open(browser, size) : await openShell(browser, scene.url, { size, motion: true, api: scene.api || null });
  const { page } = world, frames = Math.min(limit || Infinity, Math.round(scene.seconds * FPS));
  const shots = path.join(dir, scene.id);
  await rm(shots, { recursive: true, force: true });
  await mkdir(shots, { recursive: true });
  try {
    await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load().catch(() => null))).then(() => true));
    if (scene.ready) await page.waitForFunction(scene.ready, null, { timeout: 30000 });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    for (let i = 0; i < 40; i++) await page.clock.runFor(100);
    if (scene.before) await scene.before(page);
    if (shown) await page.evaluate(DRESS);
    let at = scene.from ? await pointAt(page, scene.from) : [WIDTH * 0.5, STAGE * 0.62], from = at, to = at, t0 = 0, t1 = 0, down = false, spent = 0;
    const list = (scene.act || []).map((a) => ({ ...a }));
    for (let i = 0; i < frames; i++) {
      const t = i / FPS;
      while (list.length && list[0].t <= t + 1e-6) {
        const a = list.shift();
        if (a.go) { from = at; to = await pointAt(page, a.go); t0 = t; t1 = t + (a.for || 0.7); }
        if (a.press) { await page.mouse.move(...at); await page.mouse.down(); down = true; }
        if (a.lift) { await page.mouse.up(); down = false; }
        if (a.key) await page.keyboard.press(a.key);
        if (a.run) await a.run(page);
      }
      const u = t1 > t0 ? ease((t - t0) / (t1 - t0)) : 1;
      at = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
      if (shown) await page.mouse.move(at[0], at[1]);
      const due = Math.round((i + 1) * 1000 / FPS * (scene.speed || 1)), ms = due - spent;
      spent = due;
      await page.clock.runFor(ms);
      await page.evaluate(STEP, { ms, x: at[0], y: at[1], down });
      if (i % every === 0) await page.screenshot({ path: path.join(shots, nameOf(i)), type: "jpeg", quality: 92, animations: "allow", caret: "hide", scale: "css" });
    }
    log(`${scene.id}: ${frames} frames`);
    return { id: scene.id, frames, phone };
  } finally {
    await (world.ctx || page.context()).close();
  }
}

export async function captureScenes({ outDir, only = null, limit = 0, every = 1, log = console.log } = {}) {
  if (!outDir) throw new Error("captureScenes needs outDir");
  const root = path.resolve(outDir), file = path.join(root, "manifest.json");
  await mkdir(root, { recursive: true });
  const held = await readFile(file, "utf8").then(JSON.parse, () => ({ scenes: [] }));
  const browser = await launch(), scenes = new Map(held.scenes.map((s) => [s.id, s])), faults = [];
  try {
    for (const scene of SCENES) {
      if (scene.card || scene.parts || (only && !only.includes(scene.id))) continue;
      const shot = await shoot(browser, scene, root, log, { limit, every }).catch((e) => { faults.push(scene.id + ": " + String(e.message).split("\n")[0]); log(faults.at(-1)); return null; });
      if (!shot) { scenes.delete(scene.id); continue; }
      scenes.set(scene.id, shot);
      await writeFile(file, JSON.stringify({ fps: FPS, width: WIDTH, height: STAGE, scenes: SCENES.map((s) => scenes.get(s.id)).filter(Boolean) }, null, 1) + "\n");
    }
  } finally { await browser.close(); }
  if (faults.length) throw new Error("the film is not whole: " + faults.join("; "));
  return JSON.parse(await readFile(file, "utf8"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
  if (!arg("out")) { console.error("node tests/film/capture.mjs --out <dir> [--only home,name] [--limit 12] [--every 12]"); process.exit(2); }
  await captureScenes({ outDir: arg("out"), only: arg("only") ? arg("only").split(",") : null, limit: Number(arg("limit") || 0), every: Number(arg("every") || 1) });
}
