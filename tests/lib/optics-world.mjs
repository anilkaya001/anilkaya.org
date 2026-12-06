import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, fieldAt, tileOf, GLASS_LENSES, GLASS_RIMS } from "../../scripts/build-flows-glass.mjs";
import { SLABS, bend, rimPixel, sceneOf, slabIndex } from "../../shared/flows-optics.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
export const ORIGIN = "https://example.test";
export const VERSION = fs.readFileSync(path.join(ROOT, "assets/version.txt"), "utf8").trim();
export const SHEETS = Object.freeze(["base.css", "flows.css", "flows-d2.css", "flows-g2.css", "flows-glass.css"]);
export const GLASS_SHEET = "/assets/css/flows-glass.css";
export const LENS_FILE = "/assets/img/flows-glass.svg";
export const CODE = Object.freeze({ width: 420, height: 320 });
export const PROBE = Object.freeze({ left: 60, top: 50 });

export const lensOf = (id) => GLASS_LENSES.find((s) => s.id === id);
export const rimOf = (id) => GLASS_RIMS.find((s) => s.id === id);

const RIG_CSS = `
html, body { margin: 0; height: 100%; }
.flows-body::before { content: none; }
#stage { position: absolute; left: 0; top: 0; width: ${CODE.width}px; height: ${CODE.height}px; overflow: hidden; background: #000; }
#stage[data-back="lines-x"] { background: #000 repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 24px); }
#stage[data-back="lines-y"] { background: #000 repeating-linear-gradient(180deg, #fff 0 1px, transparent 1px 24px); }
#stage[data-back="flat"] { background: rgb(23, 28, 45); }
#code { position: absolute; left: 0; top: 0; display: none; }
#stage[data-back="code"] #code { display: block; }
#probe { position: absolute; left: ${PROBE.left}px; top: ${PROBE.top}px; box-sizing: border-box; padding: 0; margin: 0; border: 0; background: none; box-shadow: none; transition: none; }
`;

export function rigHtml({ refract = true, attrs = "" } = {}) {
  const links = SHEETS.map((f) => `<link rel="stylesheet" href="/assets/css/${f}?v=${VERSION}">`).join("\n");
  return `<!doctype html><html lang="en"${refract ? ' data-refract="1"' : ""}><head><meta charset="utf-8">\n${links}\n<style>${RIG_CSS}</style></head><body class="flows-body" data-design="2"${attrs}><div id="stage" data-back="code"><canvas id="code" width="${CODE.width}" height="${CODE.height}"></canvas><div id="probe"></div></div></body></html>`;
}

const paintCode = (dsf) => {
  const cv = document.getElementById("code");
  cv.style.width = cv.width + "px";
  cv.style.height = cv.height + "px";
  cv.width *= dsf;
  cv.height *= dsf;
  const cx = cv.getContext("2d");
  const im = cx.createImageData(cv.width, cv.height);
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
    const at = (y * cv.width + x) * 4;
    im.data[at] = x & 255; im.data[at + 1] = y & 255; im.data[at + 2] = 128; im.data[at + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
};

export async function openRig(browser, { dsf = 1, patch = null, refract = true, media = null, viewport = { width: CODE.width, height: CODE.height } } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: dsf, reducedMotion: "reduce" });
  const page = await context.newPage();
  const requests = [];
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    requests.push(u.pathname);
    if (u.pathname === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: rigHtml({ refract }) });
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = fs.readFileSync(f, "utf8");
        for (const edit of patch[u.pathname]) {
          if (typeof edit === "function") { src = edit(src); continue; }
          const [from, to] = edit;
          if (!src.includes(from)) throw new Error("optics-world: planted build anchor missing: " + String(from).slice(0, 80));
          src = src.replaceAll(from, to);
        }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    return route.fulfill({ status: 404, body: "" });
  });
  if (media) await page.emulateMedia(media);
  await page.goto(ORIGIN + "/");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(paintCode, dsf);
  return { context, page, requests, dsf };
}

export async function setProbe(page, { width, height, radius = 0, style = "", back = "code", phase = null }) {
  await page.evaluate(({ width, height, radius, style, back, phase }) => {
    const stage = document.getElementById("stage");
    stage.dataset.back = back;
    stage.style.backgroundPosition = phase ? `${phase[0]}px ${phase[1]}px` : "";
    const el = document.getElementById("probe");
    el.setAttribute("style", `width:${width}px;height:${height}px;corner-shape:superellipse(1.6);border-radius:${radius * 1.3}px;${style}`);
  }, { width, height, radius, style, back, phase });
}

export async function settle(page, ms = 120) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(ms);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

export async function shoot(page, { width, height, pad = 0 }) {
  const png = await page.screenshot({ clip: { x: PROBE.left - pad, y: PROBE.top - pad, width: width + 2 * pad, height: height + 2 * pad }, type: "png", animations: "disabled" });
  return decodePng(png);
}

export const tokenValue = (page, name) => page.evaluate((n) => getComputedStyle(document.body).getPropertyValue(n).trim(), name);

export const lensUrlOf = (value) => { const m = /url\("?([^")]+)"?\)/.exec(value || ""); return m ? m[1] : null; };

export function expectedBend(surface, width, height, x, y) {
  const { slab } = tileOf(surface);
  const f = fieldAt(surface, x, y, width, height);
  if (f.d <= 0 || f.d >= slab.w) return { d: f.d, v: [0, 0] };
  return { d: f.d, v: bend(f.d, f.e, slab, slabIndex(slab)) };
}

const wrap = (v) => ((v + 128) & 255) - 128;

export function readShift(image, dsf, ix, iy) {
  const at = (iy * image.width + ix) * 4;
  return [wrap(image.rgba[at] - ((PROBE.left * dsf + ix) & 255)) / dsf, wrap(image.rgba[at + 1] - ((PROBE.top * dsf + iy) & 255)) / dsf];
}

export const LENS_CLEAR = Math.SQRT1_2;

export function lensField(image, surface, { width, height, dsf = 1 }) {
  const rows = [];
  const { box } = tileOf(surface);
  for (let iy = 0; iy < height * dsf; iy++) for (let ix = 0; ix < width * dsf; ix++) {
    const x = (ix + 0.5) / dsf, y = (iy + 0.5) / dsf;
    const want = expectedBend(surface, width, height, x, y);
    const straight = (x >= box && x <= width - box) || (y >= box && y <= height - box) || surface.sides === "top";
    if (want.d < (straight ? 0.5 / dsf - 1e-9 : LENS_CLEAR)) continue;
    const got = readShift(image, dsf, ix, iy);
    rows.push({ x, y, d: want.d, straight, want: want.v, got, miss: Math.max(Math.abs(got[0] - want.v[0]), Math.abs(got[1] - want.v[1])) });
  }
  return rows;
}

export function expectedRim(surface, width, height, x, y, scene = sceneOf()) {
  const slab = SLABS[surface.slab];
  const f = fieldAt(surface, x, y, width, height);
  if (f.d <= 0 || f.d >= slab.w) return [0, 0, 0];
  return rimPixel(f.d, f.e, slab, scene).premultiplied.map((v) => 255 * v);
}

export function rimAverage(surface, width, height, px, py, dsf, samples = 4, scene = sceneOf()) {
  const sum = [0, 0, 0];
  const slab = SLABS[surface.slab];
  for (let v = 0; v < samples; v++) for (let u = 0; u < samples; u++) {
    const f = fieldAt(surface, (px + (u + 0.5) / samples) / dsf, (py + (v + 0.5) / samples) / dsf, width, height);
    if (f.d <= 0 || f.d >= slab.w) continue;
    const lin = rimPixel(f.d, f.e, slab, scene).linear;
    sum[0] += lin[0]; sum[1] += lin[1]; sum[2] += lin[2];
  }
  return sum.map((c) => c / (samples * samples));
}

export const pixelAt = (image, ix, iy) => { const at = (iy * image.width + ix) * 4; return [image.rgba[at], image.rgba[at + 1], image.rgba[at + 2]]; };

export const census = ({ rims, lenses, scale }) => {
  const body = getComputedStyle(document.body);
  const urlOf = (value) => { const m = /url\("?([^")]+)"?\)/.exec(value || ""); return m ? m[1] : ""; };
  const rimBy = new Map(rims.map((id) => [urlOf(body.getPropertyValue("--gl-rim-" + id)), id]));
  rimBy.delete("");
  const px = (value) => { const m = /^(-?[\d.]+)px$/.exec(String(value).trim()); return m ? Number(m[1]) : null; };
  const colour = (token) => { const probe = document.createElement("i"); probe.style.cssText = `position:absolute;visibility:hidden;background:var(${token})`; document.body.append(probe); const c = getComputedStyle(probe).backgroundColor; probe.remove(); return c; };
  const materials = { pane: colour("--mat-regular"), chrome: colour("--mat-chrome"), float: colour("--mat-thick"), knob: colour("--glass-knob"), control: colour("--glass-ctl") };
  const name = (el, pseudo) => (el.id ? "#" + el.id : el.tagName.toLowerCase()) + (el.classList.length ? "." + [...el.classList].slice(0, 3).join(".") : "") + (pseudo || "");
  const out = { rimmed: [], bare: [], lensed: [], tokens: rimBy.size };
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("svg")) continue;
    for (const pseudo of [null, "::before", "::after"]) {
      const s = getComputedStyle(el, pseudo);
      if (pseudo && (s.content === "none" || s.content === "normal")) continue;
      if (s.display === "none" || s.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (!pseudo && (r.width < 4 || r.height < 4)) continue;
      const w = pseudo ? px(s.width) : r.width, h = pseudo ? px(s.height) : r.height;
      const shape = s.getPropertyValue("corner-shape") || "";
      const top = px(s.borderTopLeftRadius);
      const pill = /superellipse\(1\.6\)/.test(shape) ? "0" : /superellipse\(1\.25\)/.test(shape) ? "1" : top === 0 ? "0" : "2";
      const radius = top === null ? null : pill === "0" ? Math.round(top / scale * 1000) / 1000 : top;
      const source = s.borderImageSource;
      const filter = s.backdropFilter || s.webkitBackdropFilter || "";
      const lens = /flows-glass\.svg[^#"]*#([\w-]+)/.exec(filter);
      const material = Object.keys(materials).find((k) => materials[k] === s.backgroundColor) || null;
      if (source && source !== "none") out.rimmed.push({ el: name(el, pseudo), rim: rimBy.get(urlOf(source)) || "", radius, pill, w, h, width: s.borderImageWidth, material });
      else if (material) out.bare.push({ el: name(el, pseudo), material, radius, pill, w, h, blur: filter !== "none" && filter !== "" });
      if (lens) out.lensed.push({ el: name(el, pseudo), lens: lens[1], radius, pill, w, h, known: lenses.includes(lens[1]) });
    }
  }
  return out;
};

export function censusFaults(found, { bareOk = [] } = {}) {
  const faults = [];
  if (found.tokens !== GLASS_RIMS.length) faults.push(`the page resolves ${found.tokens} rim tokens, not ${GLASS_RIMS.length}`);
  for (const r of found.rimmed) {
    const surface = rimOf(r.rim);
    if (!surface) { faults.push(`${r.el}: a border image that is no registered rim`); continue; }
    const { size } = tileOf(surface);
    if (surface.sides === "all" && r.pill !== "0") faults.push(`${r.el}: the ${r.rim} rim on an outline that is not a corner role`);
    if (surface.sides === "all" && Math.abs((r.radius ?? -1) - surface.radius) > 0.01) faults.push(`${r.el}: the ${r.rim} rim, cut for a ${surface.radius}px radius, on a ${r.radius}px radius`);
    if (surface.sides === "top" && (r.radius ?? 0) !== 0) faults.push(`${r.el}: the ${r.rim} rim on a rounded box`);
    if (surface.sides === "all" && r.w !== null && r.h !== null && Math.min(r.w, r.h) < 2 * size) faults.push(`${r.el}: ${Math.round(r.w)}x${Math.round(r.h)} is smaller than two ${size}px tiles of the ${r.rim} rim`);
    if (r.material && r.material !== surface.slab) faults.push(`${r.el}: the ${r.rim} rim on the ${r.material} material`);
  }
  for (const b of found.bare) {
    if (bareOk.some((re) => re.test(b.el))) continue;
    const wanted = GLASS_RIMS.find((s) => s.slab === b.material && s.sides === "all" && b.pill === "0" && Math.abs((b.radius ?? -1) - s.radius) < 0.01);
    if (wanted) faults.push(`${b.el}: ${b.material} glass at a ${b.radius}px radius draws no ${wanted.id} rim`);
  }
  for (const l of found.lensed) {
    const surface = lensOf(l.lens);
    if (!surface) { faults.push(`${l.el}: a lens that is not registered (${l.lens})`); continue; }
    const { size } = tileOf(surface);
    if (surface.sides === "all" && Math.abs((l.radius ?? -1) - surface.radius) > 0.01) faults.push(`${l.el}: the ${l.lens} lens, cut for a ${surface.radius}px radius, on a ${l.radius}px radius`);
    if (surface.sides === "all" && l.w !== null && l.h !== null && Math.min(l.w, l.h) < 2 * size) faults.push(`${l.el}: ${Math.round(l.w)}x${Math.round(l.h)} is smaller than two ${size}px tiles of the ${l.lens} lens`);
  }
  return faults;
}
