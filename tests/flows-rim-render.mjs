import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import * as B from "../scripts/build-flows-glass.mjs";
import * as O from "../shared/flows-optics.js";
import { cornerField } from "../shared/flows-g2.js";
import * as PAGES from "../shared/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://example.test";
const MIME = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".txt": "text/plain" };
const ONLY = process.env.RIM_ONLY ? new RegExp(process.env.RIM_ONLY) : null;
const SHOW = process.env.RIM_SHOW || "";
const on = (name) => !ONLY || ONLY.test(name);
const WANT = (process.env.RIM_ENGINES || "").split(",").filter(Boolean), ran = [];
const started = Date.now();
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };

const CLIENT = "/assets/js/flows-glass.js", GLASS = "/assets/css/flows-lux-glass.css", SEEKS = "assets/css/flows-glass.css";
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const FIELD = O.fieldOf(O.fieldList(O.LAMP));
const SCENE = O.sceneOf(O.LAMP, O.LAMPLIGHT);
const DESK = { width: 1440, height: 820 }, SMALL = { width: 900, height: 640 }, SHORT = { width: 900, height: 260 }, PHONE = { width: 390, height: 844 };
const LOGIN = () => String(PAGES.loginPage());
const BOARD = () => String(PAGES.sidePage({ username: "anilkaya", side: "long" }));
const LOST = () => String(PAGES.notFoundPage());
const HOME = () => String(PAGES.overviewPage({ username: "anilkaya", net: true, design: true }));
const dress = (html, { caveat = true, snow = false } = {}) => {
  let out = PAGES.railShell(PAGES.snowShell(PAGES.designShell(html, true), snow), "fn_rail=pin").replace(/<canvas class="fx-door"[^>]*><\/canvas>/, "");
  if (caveat) out = out.replace('id="fxGround"', 'id="fxGround" data-caveat="ok"');
  return out.replace('id="fxSnow"', 'id="fxSnow" data-govern="off" data-seed="7"');
};

const COUNT = () => {
  const seen = (window.__rim = { contexts: 0, lost: null, order: [], painted: new WeakSet(), puts: 0, glass: -1, early: [] });
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const made = get.call(this, kind, ...rest);
    if (kind === "webgl2" && made) { seen.contexts++; seen.gl = made; }
    return made;
  };
  const put = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function (...rest) {
    if (this.canvas.className === "fx-rim") { seen.puts++; seen.painted.add(this.canvas); }
    return put.apply(this, rest);
  };
  document.addEventListener("DOMContentLoaded", () => new MutationObserver(() => {
    if (document.documentElement.dataset.glass !== "gl" || seen.glass >= 0) return;
    seen.glass = seen.puts;
    for (const host of document.querySelectorAll("[data-gl]")) for (const c of (host.shadowRoot || host).querySelectorAll("canvas.fx-rim")) if (!seen.painted.has(c)) seen.early.push(host.className);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-glass"] }));
};

async function open(browser, html, url, { viewport = DESK, dsf = 1, patch = null, init = null, media = null, opaque = false, wait = "gl" } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, reducedMotion: "reduce", forcedColors: media === "forced" ? "active" : "none" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  if (media === "contrast") await page.emulateMedia({ contrast: "more" });
  if (opaque) await (await ctx.newCDPSession(page)).send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await page.addInitScript(COUNT);
  if (init) await page.addInitScript(init);
  await page.routeWebSocket(/\/api\/rt\/ws/, (ws) => ws.close({ code: 4011, reason: "off" })).catch(() => null);
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) {
      const f = path.join(ROOT, u.pathname);
      if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
      if (patch && patch[u.pathname]) {
        let src = readFileSync(f, "utf8");
        for (const [from, to, times = 1] of patch[u.pathname]) {
          assert.equal(src.split(from).length - 1, times, `a planted build's anchor must occur ${times} time(s) in ${u.pathname}: ${String(from).slice(0, 80)}`);
          src = src.split(from).join(to);
        }
        return route.fulfill({ body: src, contentType: MIME[path.extname(f)] });
      }
      return route.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (u.pathname.startsWith("/api/")) return route.fulfill({ status: u.pathname.startsWith("/api/rt/") ? 404 : 200, contentType: "application/json", body: '{"status":"pending"}' });
    if (u.pathname.startsWith("/flows/")) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto(ORIGIN + url, { waitUntil: "load" });
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }" });
  await page.waitForFunction(() => document.body.dataset.ground === "on" || document.body.dataset.ground === "off", null, { timeout: 15000 }).catch(() => null);
  if (wait === "gl") { await page.waitForFunction(() => document.documentElement.dataset.glass === "gl", null, { timeout: 30000 }); await settle(page); }
  else await page.waitForTimeout(wait);
  return { page, ctx, errors, viewport, dsf };
}

const ask = (page, detail, selector = null) => page.evaluate(({ detail, selector }) => new Promise((done, fail) => {
  const to = selector ? document.querySelector(selector) : document;
  if (!to) { fail(new Error(`no ${selector} to ask`)); return; }
  const late = setTimeout(() => fail(new Error(`the rim did not answer ${detail.t} within 20 s`)), 20000);
  to.addEventListener("rim:told", (ev) => { clearTimeout(late); done(ev.detail); }, { once: true });
  to.dispatchEvent(new CustomEvent("rim:ask", { bubbles: true, detail }));
}), { detail, selector });

async function settle(page) {
  for (let n = 0, last = "", same = 0; n < 60 && same < 3; n++) {
    await page.waitForTimeout(120);
    const s = await ask(page, { t: "stats" });
    const now = JSON.stringify([s.draws, s.reads, s.frames, s.pending, s.lit]);
    same = !s.pending && now === last ? same + 1 : 0;
    last = now;
  }
}

const shot = async (page, clip = null) => B.decodePng(await page.screenshot({ type: "png", ...(clip ? { clip } : {}) }));
const same = (a, b) => a.width === b.width && a.height === b.height && Buffer.compare(a.rgba, b.rgba) === 0;
async function still(page) {
  await page.evaluate(() => (document.fonts && document.fonts.ready ? document.fonts.ready.then(() => null) : null));
  let last = await shot(page);
  for (let n = 0; n < 24; n++) {
    await page.waitForTimeout(250);
    const next = await shot(page);
    if (same(last, next)) return next;
    last = next;
  }
  assert.fail("the page never held still: two screenshots a quarter of a second apart differed for six seconds");
}
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.rgba.length; i += 4) if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2]) n++; return n; };

const surfaceOf = (g) => ({ cx: g.x + g.w / 2, cy: g.y + g.h / 2, hw: g.w / 2, hh: g.h / 2, a: g.a, b: g.b, n: g.n, lens: { t: g.t, w: g.lw, q: 2 }, eta: ETA, alpha: g.alpha, tint: g.tint, sat: g.sat, bright: g.bright });
const ETA = (() => { const n = O.bandIndices(O.LENSES.pane.glass); return [n.r, n.g, n.b]; })();
const word = (px, at) => px[at] + px[at + 1] / 256;

async function readAt(page, selector, x, y, mode) {
  const got = await ask(page, { t: "read", mode, x, y, w: 1, h: 1 }, selector);
  return got.px;
}

const CARD = ".flows-auth__card";

async function optics(page, faults) {
  const first = await ask(page, { t: "read", mode: 1, x: 0, y: 0, w: 1, h: 1 }, CARD), g = first.g, s = surfaceOf(g);
  const reach = g.lw + O.RIM.margin;
  const left = g.x, top = g.y, mid = Math.round(g.y + g.h / 2) + 0.5;
  const corner = await ask(page, { t: "read", mode: 1, x: Math.floor(left) - 1, y: Math.floor(top) - 1, w: 34, h: 34 }, CARD);
  let far = 0, points = 0, leafFar = 0;
  for (let j = 0; j < 34 && points < 260; j++) for (let i = 0; i < 34; i++) {
    const X = Math.floor(left) - 1 + i + 0.5, Y = Math.floor(top) - 1 + j + 0.5;
    const brute = cornerField(g.n, [X - left, Y - top], g.a, g.b);
    if (brute.d > g.lw + 0.5 || brute.d < -0.9) continue;
    const got = word(corner.px, (j * 34 + i) * 4) - 8;
    far = Math.max(far, Math.abs(got - brute.d));
    leafFar = Math.max(leafFar, Math.abs(O.outlineField(X - s.cx, Y - s.cy, s.hw, s.hh, s.a, s.b, s.n, reach)[0] - brute.d));
    points++;
  }
  if (points < 200) faults.push(`only ${points} points of the corner's rim were read`);
  if (far > 0.1) faults.push(`THE SHADER'S DISTANCE is ${far.toFixed(3)} px from the brute-force nearest point of the registered outline somewhere on the corner, over 0.1`);
  if (leafFar > 1e-6) faults.push(`the leaf's distance is ${leafFar} px from the brute force`);

  const lines = [
    ["the left edge", (d) => [left + d, mid]],
    ["the corner diagonal", (d) => { const m = 1 - 2 ** (-1 / g.n); return [left + g.a * m + d * Math.SQRT1_2, top + g.b * m + d * Math.SQRT1_2]; }],
  ];
  let worst = 0, mirror = 0, spreadMiss = 0, read = 0;
  for (const [name, at] of lines) {
    for (let k = 0; k < 50; k++) {
      const d = g.lw * (k + 0.5) / 50, [X, Y] = at(d);
      const truth = O.outlineField(X - s.cx, Y - s.cy, s.hw, s.hh, s.a, s.b, s.n, reach)[0];
      const shifts = [];
      for (let ch = 0; ch < 3; ch++) {
        const px = await readAt(page, CARD, X - 0.5, Y - 0.5, 2 + ch), want = O.rimTerms(truth, s.lens, ETA[ch], g.alpha);
        shifts.push(word(px, 0));
        worst = Math.max(worst, Math.abs(word(px, 0) - want.shift));
        mirror = Math.max(mirror, Math.abs(px[2] / 255 - want.r));
        read++;
      }
      const wantApart = O.rimTerms(truth, s.lens, ETA[2]).shift - O.rimTerms(truth, s.lens, ETA[0]).shift;
      spreadMiss = Math.max(spreadMiss, Math.abs(shifts[2] - shifts[0] - wantApart));
    }
    if (worst > 0.25) faults.push(`THE SHADER'S DISPLACEMENT on ${name} is ${worst.toFixed(3)} px from the leaf's ray somewhere, over 0.25`);
  }
  if (mirror > 2.5 / 255) faults.push(`THE SHADER'S REFLECTANCE is ${(mirror * 255).toFixed(1)} of 255 from the exact Fresnel term somewhere on the rim`);
  if (spreadMiss > 0.05) faults.push(`RED AND BLUE do not part by the leaf's dispersion: off by ${spreadMiss.toFixed(3)} px`);
  let core = 0;
  for (const d of [g.lw, g.lw + 0.5, g.lw + 3, 40]) for (let ch = 0; ch < 3; ch++) { const px = await readAt(page, CARD, left + d - 0.5, mid - 0.5, 2 + ch); core += px[0] + px[1]; }
  if (core !== 0) faults.push("THE FLAT CORE IS DISPLACED: a tap a bevel or more inside the outline answers something");
  let field = 0;
  for (const [X, Y] of [[20.5, 20.5], [g.view[0] / 2, 30.5], [g.view[0] - 40.5, g.view[1] - 30.5], [g.view[0] * 0.2, g.view[1] * 0.6]]) {
    const px = await readAt(page, CARD, X - 0.5, Y - 0.5, 5), want = O.sky(X / g.view[0], Y / g.view[1], FIELD);
    for (let ch = 0; ch < 3; ch++) field = Math.max(field, Math.abs(px[ch] - 255 * O.encode(want[ch])));
  }
  if (field > 1) faults.push(`the shader's ground is ${field.toFixed(2)} code values from the leaf's field`);
  return { g, s, far, worst, mirror, spreadMiss, field, points, read };
}

const GRID = { pitch: 9, wide: 1 };
const CORE_SLACK = 3;

async function hairlines(page) {
  await page.evaluate(({ pitch, wide }) => {
    const w = innerWidth, h = innerHeight, data = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const lit = i % pitch < wide || j % pitch < wide ? 255 : 0, at = (j * w + i) * 4; data[at] = lit; data[at + 1] = lit; data[at + 2] = lit; data[at + 3] = 255; }
    document.dispatchEvent(new CustomEvent("rim:ask", { detail: { t: "lent", k: 0, cols: w, rows: h, data: data.buffer, at: [0, 0, w, h] } }));
  }, GRID);
  await settle(page);
}

const gridBack = (vw, vh) => {
  const texel = (i, j) => { const x = Math.min(vw - 1, Math.max(0, i)), y = Math.min(vh - 1, Math.max(0, j)); return x % GRID.pitch < GRID.wide || y % GRID.pitch < GRID.wide ? 1 : 0; };
  return (x, y) => {
    if (x < 0 || y < 0 || x > vw || y > vh) return O.sky(x / vw, y / vh, FIELD);
    const fx = x - 0.5, fy = y - 0.5, i0 = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i0, ty = fy - j0;
    const v = (texel(i0, j0) * (1 - tx) + texel(i0 + 1, j0) * tx) * (1 - ty) + (texel(i0, j0 + 1) * (1 - tx) + texel(i0 + 1, j0 + 1) * tx) * ty;
    return [v, v, v];
  };
};

async function tilesOf(page, selector) {
  return page.evaluate((selector) => {
    const el = document.querySelector(selector), r = el.getBoundingClientRect(), d = devicePixelRatio;
    return [...(el.shadowRoot || el).querySelectorAll("canvas.fx-rim")].map((c) => {
      const q = c.getBoundingClientRect(), px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      return { x: q.left * d, y: q.top * d, w: c.width, h: c.height, cssW: q.width * d, cssH: q.height * d, dx: q.left - r.left, dy: q.top - r.top, px: Array.from(px) };
    });
  }, selector);
}

function againstLeaf(tiles, s, back, scene) {
  let worst = 0, cover = 0, seen = 0, lit = 0;
  for (const tile of tiles) {
    for (let j = 0; j < tile.h; j++) for (let i = 0; i < tile.w; i++) {
      const want = O.rimPixelAt(Math.round(tile.x) + i, Math.round(tile.y) + j, s, back, scene), at = (j * tile.w + i) * 4;
      cover = Math.max(cover, Math.abs(tile.px[at + 3] / 255 - want[3]));
      if (want[3] < 1) continue;
      seen++;
      for (let c = 0; c < 3; c++) { worst = Math.max(worst, Math.abs(tile.px[at + c] - 255 * want[c])); if (255 * want[c] > 60) lit++; }
    }
  }
  return { worst, cover, seen, lit };
}

const locked = (selector) => {
  const out = [];
  for (const el of document.querySelectorAll(selector || "[data-gl]")) {
    const r = el.getBoundingClientRect(), d = devicePixelRatio, list = [...(el.shadowRoot || el).querySelectorAll("canvas.fx-rim")];
    if (!list.length) { out.push({ name: el.className, off: 99, why: "no canvas" }); continue; }
    let off = 0;
    const x0 = Math.ceil(r.left * d - 1e-3), y0 = Math.ceil(r.top * d - 1e-3), x1 = Math.floor(r.right * d + 1e-3), y1 = Math.floor(r.bottom * d + 1e-3);
    let l = 1e9, t = 1e9, rr = -1e9, b = -1e9;
    for (const c of list) { const q = c.getBoundingClientRect(); l = Math.min(l, q.left * d); t = Math.min(t, q.top * d); rr = Math.max(rr, q.right * d); b = Math.max(b, q.bottom * d); off = Math.max(off, Math.abs(q.left * d - Math.round(q.left * d)), Math.abs(q.top * d - Math.round(q.top * d))); }
    off = Math.max(off, Math.abs(l - x0), Math.abs(t - y0), Math.abs(rr - x1), Math.abs(b - y1));
    out.push({ name: el.className.split(" ").slice(0, 2).join("."), off });
  }
  return out;
};

const contentNear = (reach) => {
  const out = [];
  const hidden = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility !== "visible" || cs.display === "none" || Number(cs.opacity) === 0 || (cs.position === "absolute" && (cs.clipPath !== "none" || cs.clip !== "auto") && e.getBoundingClientRect().width <= 2)) return true; } return false; };
  const pen = document.createElement("canvas").getContext("2d");
  const ink = (node) => {
    const cs = getComputedStyle(node.parentElement), text = node.nodeValue.trim();
    pen.font = cs.font;
    const m = pen.measureText(cs.textTransform === "uppercase" ? text.toUpperCase() : text);
    return [Math.max(0, m.fontBoundingBoxAscent - m.actualBoundingBoxAscent), Math.max(0, m.fontBoundingBoxDescent - m.actualBoundingBoxDescent)];
  };
  let at = 0;
  for (const host of document.querySelectorAll("[data-gl]")) {
    const box = host.getBoundingClientRect(), id = "s" + at++;
    host.setAttribute("data-rim-id", id);
    const near = (r) => r.width > 1.5 && r.height > 1.5 && r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom && (r.left - box.left < reach || box.right - r.right < reach || r.top - box.top < reach || box.bottom - r.bottom < reach);
    const rows = [], flush = [];
    const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (!node.nodeValue.trim() || hidden(node.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      let trim = null;
      for (const r of range.getClientRects()) if (near(r)) { trim = trim || ink(node); rows.push(["text " + node.nodeValue.trim().slice(0, 24), r.left, r.top + trim[0], r.right, r.bottom - trim[1], 0]); }
    }
    for (const el of host.querySelectorAll("a[href], button, input, select, textarea, summary, [role='button'], [role='tab'], svg, img, canvas:not(.fx-rim)")) {
      if (hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (el.tagName === "CANVAS" && [r.left - box.left, r.top - box.top, box.right - r.right, box.bottom - r.bottom].filter((gap) => Math.abs(gap) < 0.75).length >= 3) { flush.push(el.className); continue; }
      if (near(r)) rows.push([el.tagName.toLowerCase() + "." + String(el.getAttribute("class") || "").split(" ")[0], r.left, r.top, r.right, r.bottom, Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.width / 2, r.height / 2)]);
    }
    out.push({ id, name: host.tagName.toLowerCase() + "." + String(host.className).split(" ").slice(0, 2).join("."), rows, flush });
  }
  return out;
};

const ROUND_INSET = 0.26;

async function bevelClear(page) {
  const found = await page.evaluate(contentNear, 24), faults = [];
  let least = Infinity, read = 0, surfaces = 0, scenes = 0;
  for (const host of found) {
    scenes += host.flush.length;
    const got = await ask(page, { t: "read", mode: 1, x: 0, y: 0, w: 1, h: 1 }, `[data-rim-id="${host.id}"]`);
    if (!got.g) continue;
    surfaces++;
    const g = got.g, s = surfaceOf(g), need = g.lw + O.RIM.margin;
    for (const [what, l, t, r, b, round] of host.rows) {
      let d = Infinity;
      const k = round * ROUND_INSET;
      for (const [X, Y] of [[l + k, t + k], [r - k, t + k], [l + k, b - k], [r - k, b - k], [l + round, t], [r - round, t], [l + round, b], [r - round, b], [l, t + round], [l, b - round], [r, t + round], [r, b - round]]) d = Math.min(d, O.outlineField(X - s.cx, Y - s.cy, s.hw, s.hh, s.a, s.b, s.n, 64)[0]);
      read++;
      least = Math.min(least, d - need);
      if (d < need - 0.05) faults.push(`${host.name}: ${what} comes within ${d.toFixed(2)} px of the outline, under the ${g.lw} px bevel and its ${O.RIM.margin} px margin (its box lies ${(l - g.x).toFixed(1)}, ${(t - g.y).toFixed(1)}, ${(g.x + g.w - r).toFixed(1)}, ${(g.y + g.h - b).toFixed(1)} px inside the left, top, right and bottom)`);
    }
  }
  return { faults, least, read, surfaces, scenes };
}

const shadedCensus = (seek) => {
  const body = getComputedStyle(document.body), urlOf = (v) => { const m = /url\("?([^")]+)"?\)/.exec(v || ""); return m ? m[1] : ""; };
  const bar = seek.indexOf("|"), urls = seek.slice(0, bar).split(" ").map((id) => urlOf(body.getPropertyValue("--gl-rim-" + id)));
  const out = { want: 0, lit: 0, bare: [], lens: [], tags: {} };
  for (const el of document.querySelectorAll(seek.slice(bar + 1))) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!urls.includes(urlOf(cs.borderImageSource)) || el.closest("dialog, [popover], .ak-dock-panel, .ft-sheet, .ui-pop, .ui-pal")) continue;
    if (cs.visibility !== "visible" || r.width < 12 || r.height < 12 || r.bottom <= 0 || r.top >= innerHeight) continue;
    if ((cs.backdropFilter || "none") === "none" && cs.isolation !== "isolate") continue;
    out.want++;
    const canvases = (el.shadowRoot || el).querySelectorAll("canvas.fx-rim").length;
    if (el.hasAttribute("data-gl") && canvases > 0 && parseFloat(cs.borderImageWidth) === 0) out.lit++;
    else out.bare.push(el.className.split(" ").slice(0, 2).join("."));
    if (/url\(/.test(cs.backdropFilter || "")) out.lens.push(el.className);
    out.tags[el.tagName.toLowerCase()] = (out.tags[el.tagName.toLowerCase()] || 0) + 1;
  }
  return out;
};

const SEEK = new RegExp(`${B.GLASS_SEEK}: "([^"]+)";`).exec(readFileSync(path.join(ROOT, SEEKS), "utf8"))[1];

const browser = await launch({ args: GL });
try {
  let base = null;
  if (on("optics|hairline|pixels")) {
    const world = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SMALL });
    try {
      const faults = [];
      const o = await optics(world.page, faults);
      eq(faults, [], "THROUGH THE PAGE, THE SHADER IS THE LEAF'S PORT: its distance to the registered superellipse outline is the brute-force nearest point's at 200 points and more of a corner within 0.1 px; its displacement at fifty distances across the bevel on an edge and fifty on the corner diagonal, for red, green and blue, is the leaf's ray within 0.25 px; its reflectance is the exact Fresnel term; red and blue part by the leaf's dispersion; a tap at the bevel's inner edge and beyond answers nothing; and its ground is the leaf's field");
      console.log(`    optics: distance within ${o.far.toFixed(4)} px at ${o.points} corner points; displacement within ${o.worst.toFixed(4)} px over ${o.read} readings; reflectance within ${(o.mirror * 255).toFixed(2)} of 255; dispersion within ${o.spreadMiss.toFixed(4)} px; field within ${o.field.toFixed(2)} code values`);
      const own = O.lensOf("pane", 14);
      ok(o.g.lw === own.w && own.w === 3.5 && o.g.t === own.t && own.t === 16, `the sign-in card wears the pane's lens on its 14 px corner: a 3.5 px bevel, 16 px deep (${o.g.lw}, ${o.g.t})`);
      eq(world.errors, [], "and the page raised no error");

      if (on("pixels")) {
        const tiles = await tilesOf(world.page, CARD), back = (x, y) => O.sky(x / o.g.view[0], y / o.g.view[1], FIELD);
        const m = againstLeaf(tiles, o.s, back, SCENE);
        ok(tiles.length === 4 && m.seen > 3000, `the card's rim is four strips (${tiles.map((t) => t.w + "x" + t.h).join(", ")}), ${m.seen} of their pixels wholly inside the bevel`);
        ok(m.worst <= 2 && m.cover <= 0.26, `EVERY PIXEL OF THE RIM ON THE LIVE GROUND IS THE LEAF'S REFERENCE PIXEL: four taps of refraction through the meniscus, Beer-Lambert tint, exact Fresnel, the three lights and the page mirrored outside the outline, within ${m.worst.toFixed(2)} code values (limit 2), and its coverage within ${m.cover.toFixed(2)} of a pixel`);
        const [near, far] = [tiles[0], tiles[1]].map((t) => { let top = 0; for (let k = 0; k < t.px.length; k += 4) if (t.px[k + 3] === 255) top = Math.max(top, t.px[k + 1]); return top; });
        ok(near >= 48 && near >= 1.2 * far, `the rim is brightest on the lamp's side: ${near} of 255 along the top, ${far} along the foot`);
        const strips = tiles.reduce((sum, t) => sum + t.w * t.h, 0);
        ok(strips < 0.3 * o.g.w * o.g.h, `the four strips are ${strips} px of a ${Math.round(o.g.w * o.g.h)} px card: only the band is drawn`);
      }

      if (on("hairline")) {
        await world.page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
        await world.page.addStyleTag({ content: "* { caret-color: transparent !important; }" });
        const before = await still(world.page);
        await hairlines(world.page);
        const tiles = await tilesOf(world.page, CARD), back = gridBack(world.viewport.width, world.viewport.height);
        const m = againstLeaf(tiles, o.s, back, { lights: SCENE.lights });
        ok(m.worst <= 3, `ON THE HAIRLINE GRID every rim pixel is the leaf's: a grid line crossing the bevel is folded and bent exactly as the reference renders it, within ${m.worst.toFixed(2)} code values over ${m.seen} pixels`);
        const g = o.g, mid = Math.round(g.y + g.h / 2), rowOf = (tile, j) => { const out = []; for (let i = 0; i < Math.round(g.lw); i++) out.push(tile.px[((j - Math.round(tile.y)) * tile.w + i) * 4 + 1]); return out; };
        const leftTile = tiles.find((t) => Math.round(t.x) === Math.floor(g.x) && t.w < 12);
        ok(Boolean(leftTile), "the card has a strip on its left side");
        const centre = (values) => { let sum = 0, at = 0; values.forEach((v, i) => { sum += v; at += v * (i + 0.5); }); return sum ? at / sum : -1; };
        let off = 0, rows = 0, moved = 0;
        for (let j = mid - 20; j < mid + 20; j++) {
          const got = rowOf(leftTile, j), want = [];
          for (let i = 0; i < Math.round(g.lw); i++) want.push(255 * O.rimPixelAt(Math.floor(g.x) + i, j, o.s, back, { lights: SCENE.lights })[1]);
          if (Math.max(...want) < 40) continue;
          rows++;
          off = Math.max(off, Math.abs(centre(got) - centre(want)));
          const plain = [];
          for (let i = 0; i < Math.round(g.lw); i++) plain.push(255 * O.encode(back(Math.floor(g.x) + i + 0.5, j + 0.5)[1]));
          moved = Math.max(moved, Math.abs(centre(got) - centre(plain.map((v) => v + 1e-9))));
        }
        ok(rows >= 8 && off <= 0.1, `a vertical grid line seen through the left bevel sits within ${off.toFixed(3)} px of where the leaf's displacement puts it, on ${rows} rows`);
        ok(moved > 0.3, `and not where it would sit unbent (${moved.toFixed(2)} px away)`);
        const after = await still(world.page);
        const box = await world.page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, CARD);
        let coreMoved = 0;
        let coreSeen = 0;
        const span = [Infinity, Infinity, -Infinity, -Infinity, 0];
        for (let j = Math.ceil(box[1]); j < Math.floor(box[3]); j++) for (let i = Math.ceil(box[0]); i < Math.floor(box[2]); i++) {
          if (O.outlineField(i + 0.5 - o.s.cx, j + 0.5 - o.s.cy, o.s.hw, o.s.hh, o.s.a, o.s.b, o.s.n, g.lw + 3)[0] < g.lw + 1) continue;
          const at = (j * before.width + i) * 4;
          coreSeen++;
          if (before.rgba[at] !== after.rgba[at] || before.rgba[at + 1] !== after.rgba[at + 1] || before.rgba[at + 2] !== after.rgba[at + 2]) {
            coreMoved++;
            span[0] = Math.min(span[0], i); span[1] = Math.min(span[1], j); span[2] = Math.max(span[2], i); span[3] = Math.max(span[3], j);
            for (let ch = 0; ch < 3; ch++) span[4] = Math.max(span[4], Math.abs(before.rgba[at + ch] - after.rgba[at + ch]));
          }
        }
        ok(coreSeen > 0.8 * g.w * g.h, `the core is ${coreSeen} of the card's ${Math.round(g.w * g.h)} pixels`);
        let inked = 0, inner = 0;
        for (const tile of tiles) for (let j = 0; j < tile.h; j++) for (let i = 0; i < tile.w; i++) {
          const d = O.outlineField(tile.x + i + 0.5 - o.s.cx, tile.y + j + 0.5 - o.s.cy, o.s.hw, o.s.hh, o.s.a, o.s.b, o.s.n, g.lw + 3)[0];
          if (d < g.lw + 0.75) continue;
          inner++;
          if (tile.px[(j * tile.w + i) * 4 + 3] !== 0) inked++;
        }
        ok(inner > 500, `the strips reach ${inner} pixels past the bevel`);
        eq(inked, 0, "THE SHADER DRAWS NOTHING IN THE FLAT CORE: every strip pixel more than a bevel inside the outline is fully transparent, on the hairline grid as on the ground");
        ok(span[4] <= CORE_SLACK, `and the page's core is the page's own: feeding the shader a new backdrop moves no core pixel more than ${CORE_SLACK} code values, the compositor's own rounding when a layer is drawn again (${coreMoved} pixels moved, by at most ${span[4]}, within ${span.slice(0, 4).join(", ")} of a card at ${box.map((v) => Math.round(v)).join(", ")})`);
      }
    } finally {
      await world.ctx.close();
    }
  }

  if (on("page")) {
    const world = await open(browser, dress(BOARD()), "/flows/long/");
    try {
      const stats = await ask(world.page, { t: "stats" }), seen = await world.page.evaluate(() => ({ contexts: window.__rim.contexts, glass: window.__rim.glass, puts: window.__rim.puts, early: window.__rim.early }));
      const census = await world.page.evaluate(shadedCensus, SEEK);
      eq([stats.state, stats.made, seen.contexts], ["on", 1, 1], "ON A BOARD the shader runs from ONE WebGL2 context");
      ok(census.want >= 2 && census.lit === census.want && census.bare.length === 0, `THE SHADER IS THE ENGINE: each of the ${census.want} glass surfaces that lie on the ground wears its rim as canvases the shader drew and paints no rim image (${JSON.stringify(census.tags)}; left bare: ${census.bare.join(", ") || "none"})`);
      eq(census.lens, [], "and none of them bends its backdrop through an SVG filter");
      ok(seen.glass > 0 && seen.early.length === 0, `THE ROOT ATTRIBUTE FOLLOWS THE FIRST FRAME: ${seen.glass} strips were painted before it was set, and no surface was handed over with an unpainted strip`);
      const lock = await world.page.evaluate(locked, null);
      ok(lock.length === census.want && lock.every((l) => l.off <= 0.5), `every strip sits on its surface's device pixels (worst ${Math.max(...lock.map((l) => l.off)).toFixed(3)} px)`);
      const idle = await ask(world.page, { t: "stats" });
      await world.page.waitForTimeout(2500);
      const later = await ask(world.page, { t: "stats" });
      eq([later.draws, later.reads, later.frames, later.pending], [idle.draws, idle.reads, idle.frames, false], "NOTHING IS DRAWN AT REST: over 2.5 s the shader draws nothing, reads nothing back, runs no frame and holds no timer");
      console.log(`    board at 1440x820: ${stats.surfaces} surfaces found, ${stats.lit} lit, ${stats.tiles} strips, ${stats.pixels} px (${(stats.pixels * 4 / 1048576).toFixed(2)} MiB of canvas), first frame ${Math.round(stats.first)} ms after start on the software rasteriser, drawing buffer ${stats.buffer.join("x")}`);

      await world.page.setViewportSize({ width: 1180, height: 720 });
      await settle(world.page);
      const resized = await world.page.evaluate(locked, null);
      ok(resized.length >= 2 && resized.every((l) => l.off <= 0.5), `after the window is resized every strip is back on its outline (worst ${Math.max(...resized.map((l) => l.off)).toFixed(3)} px)`);
      const hid = await world.page.evaluate(() => { const el = document.querySelector("[data-gl]"); el.hidden = true; return el.className; });
      await settle(world.page);
      await world.page.evaluate(() => { for (const el of document.querySelectorAll("[hidden][data-gl], [hidden]")) if (el.shadowRoot || el.hasAttribute("data-gl")) el.hidden = false; });
      await settle(world.page);
      const reopened = await world.page.evaluate(locked, null);
      ok(reopened.every((l) => l.off <= 0.5), `a surface closed and opened again (${hid.split(" ")[0]}) has its strips on its outline`);
      eq(world.errors, [], "and the page raised no error");
    } finally {
      await world.ctx.close();
    }
  }

  if (on("scroll")) {
    const world = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SHORT });
    try {
      const census = await world.page.evaluate(shadedCensus, SEEK), room = await world.page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      ok(census.want >= 1 && census.lit === census.want && room > 120, `in a window too short for the sign-in card the page scrolls ${room} px, and ${census.want} surface in its flow wears the shader's rim`);
      const frames = await world.page.evaluate((lockedSrc) => {
        const lockedFn = new Function("return (" + lockedSrc + ")")();
        const out = [];
        for (const top of [37, 121, 80, 9]) {
          window.scrollTo(0, top);
          document.querySelector(".flows-main") && (document.querySelector(".flows-main").scrollTop = top);
          out.push(Math.max(...lockedFn("[data-gl]").map((l) => l.off)));
        }
        return out;
      }, String(locked));
      ok(frames.every((off) => off <= 0.5), `THE GLASS DOES NOT SWIM: read in the same task as each of four scrolls, before any redraw, every strip is still on its surface's outline (worst ${Math.max(...frames).toFixed(3)} px)`);
      await settle(world.page);
      const after = await world.page.evaluate(locked, null);
      ok(after.every((l) => l.off <= 0.5), "and after the redraw too");
    } finally {
      await world.ctx.close();
    }
  }

  if (on("fallback|planted")) {
    const bare = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SMALL, wait: 2500, init: () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return kind === "webgl2" ? null : get.call(this, kind, ...rest); }; } });
    try {
      const s = await ask(bare.page, { t: "stats" });
      base = await still(bare.page);
      eq([s.state, s.why, await bare.page.evaluate(() => document.documentElement.dataset.glass || ""), await bare.page.evaluate(() => document.querySelectorAll("[data-gl]").length)], ["off", "none", "", 0], "WITH NO WEBGL2 (getContext answers null) the shader never starts: no attribute on the root, no surface handed over");
      ok(await bare.page.evaluate((sel) => getComputedStyle(document.querySelector(sel)).borderImageSource.startsWith("url("), CARD), "and the card wears its CSS rim");
    } finally {
      await bare.ctx.close();
    }
  }

  if (on("fallback")) {
    const cases = [
      ["a shader that does not compile", { patch: { [CLIENT]: [["vec2 P = uAt.xy + gl_FragCoord.xy;", "vec2 P = this is not glsl;"]] } }, "compile"],
      ["a shader whose probe answers wrong (the bend points outward)", { patch: { [CLIENT]: [["back(P - e * shift)", "back(P + e * shift)"]] } }, "probe"],
      ["a software rasteriser the page did not accept", { html: dress(LOGIN(), { caveat: false }) }, "soft"],
    ];
    for (const [name, how, why] of cases) {
      const world = await open(browser, how.html || dress(LOGIN()), "/flows/login", { viewport: SMALL, wait: 6000, ...how });
      try {
        const s = await ask(world.page, { t: "stats" }), image = await still(world.page);
        eq([s.state, s.why, await world.page.evaluate(() => document.documentElement.dataset.glass || ""), await world.page.evaluate(() => document.querySelectorAll("[data-gl], canvas.fx-rim").length)], ["off", why, "", 0], `FALLBACK: ${name} leaves the shader off, with its reason`);
        ok(same(image, base), `and the page is pixel for pixel the CSS material (${differ(image, base)} pixels differ)`);
      } finally {
        await world.ctx.close();
      }
    }
    const world = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SMALL });
    try {
      const lit = await still(world.page);
      ok(!same(lit, base), "with the shader on the page is not the CSS material: the rim is drawn");
      await world.page.evaluate(() => { window.__rim.ext = window.__rim.gl.getExtension("WEBGL_lose_context"); window.__rim.ext.loseContext(); });
      await world.page.waitForFunction(() => !document.documentElement.dataset.glass, null, { timeout: 5000 });
      await world.page.waitForTimeout(300);
      const lost = await still(world.page), s = await ask(world.page, { t: "stats" });
      eq([s.state, s.why, await world.page.evaluate(() => document.querySelectorAll("[data-gl], canvas.fx-rim").length)], ["idle", "lost", 0], "FALLBACK: a context lost in mid-session hands every surface back");
      ok(same(lost, base), `and the page is pixel for pixel the CSS material again (${differ(lost, base)} pixels differ)`);
      await world.page.evaluate(() => window.__rim.ext.restoreContext());
      await world.page.waitForFunction(() => document.documentElement.dataset.glass === "gl", null, { timeout: 30000 });
      await settle(world.page);
      const back = await still(world.page);
      ok(same(back, lit), `when the context is restored the shader proves itself again and the rim returns (${differ(back, lit)} pixels differ from before the loss)`);
    } finally {
      await world.ctx.close();
    }
    for (const [name, how] of [["reduced transparency", { opaque: true }], ["more contrast", { media: "contrast" }], ["forced colours", { media: "forced" }]]) {
      const world = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SMALL, wait: 3000, ...how });
      try {
        eq([await world.page.evaluate(() => window.__rim.contexts), await world.page.evaluate(() => document.documentElement.dataset.glass || ""), await world.page.evaluate(() => document.querySelectorAll("[data-gl], canvas.fx-rim").length)], [0, "", 0], `UNDER ${name.toUpperCase()} the shader is never started: no context is asked for`);
      } finally {
        await world.ctx.close();
      }
    }
  }

  if (on("planted")) {
    const LOOSE = [["<= okD;", "<= 99;"], ["<= okShift;", "<= 99;"], ["<= okLit;", "<= 999;"]];
    const opticsFault = async (patch, sheet = null) => {
      const world = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SMALL, patch: { [CLIENT]: patch, ...(sheet ? { [GLASS]: sheet } : {}) } });
      try { const faults = []; await optics(world.page, faults); return faults.join(" ;; "); } finally { await world.ctx.close(); }
    };
    const wrong = [
      ["the superellipse's gauge used as the distance", [...LOOSE, ["vec3 f = foot(q, ab, uCurve.z);\\nreturn vec3(f.x, sg * f.yz);", "vec3 f = foot(q, ab, uCurve.z);\\nreturn vec3(low, sg * f.yz);"]], null, /SHADER'S DISTANCE/],
      ["Schlick's approximation in place of the Fresnel term", [["float r = 0.5 * (rs * rs + rp * rp);", "float r = pow((eta - 1.0) / (eta + 1.0), 2.0) + (1.0 - pow((eta - 1.0) / (eta + 1.0), 2.0)) * pow(1.0 - nz, 5.0);"]], null, /SHADER'S REFLECTANCE/],
      ["one index for all three channels", [["float eta = uEta[ch];", "float eta = uEta[1];"]], null, /RED AND BLUE/],
      ["a displacement that is not zero in the core", [["if (d <= 0.0 || d >= uLens.y) return vec4(0.0);", "if (d <= 0.0) return vec4(0.0);"], ["float u = max(d / uLens.y, 1e-4);", "float u = clamp(d / uLens.y, 1e-4, 0.999);"]], null, /FLAT CORE IS DISPLACED/],
    ];
    for (const [name, patch, sheet, want] of wrong) {
      const got = await opticsFault(patch, sheet);
      ok(want.test(got), `PLANTED WRONG BUILD FAILS: ${name} (${got.slice(0, 160) || "nothing was reported"})`);
    }
    {
      const table = B.lensCss(O.LAMP, O.LAMPLIGHT), fat = table.replace(" 22 16 4 14 16 3.5 22 12 4 ", " 22 16 12 14 16 12 22 12 12 ");
      ok(fat !== table, "the planted 12 px bevel changes the shader's table");
      const world = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SMALL, patch: { [GLASS]: [[table, fat]] } });
      try {
        const g = (await ask(world.page, { t: "read", mode: 1, x: 0, y: 0, w: 1, h: 1 }, CARD)).g;
        const px = await readAt(world.page, CARD, g.x + 6, Math.round(g.y + g.h / 2), 3);
        ok(g.lw === 12 && word(px, 0) > 1 && g.lw > 22 / O.RIM.quarter, `PLANTED WRONG BUILD FAILS: a bevel of 12 px is wider than a quarter of the corner and bends the page ${word(px, 0).toFixed(1)} px at 6.5 px inside the outline, where the registered lens is flat`);
      } finally {
        await world.ctx.close();
      }
    }
    const pageFault = async (name, patch, judge, html = dress(BOARD()), url = "/flows/long/", wait = "gl", viewport = DESK) => {
      const world = await open(browser, html, url, { patch: { [CLIENT]: patch }, wait, viewport });
      try { ok(await judge(world), `PLANTED WRONG BUILD FAILS: ${name}`); } finally { await world.ctx.close(); }
    };
    await pageFault("the SVG lens left as the engine: the shader never starts", [['typeof WebGL2RenderingContext !== "function"', "true"]], async (world) => {
      const census = await world.page.evaluate(shadedCensus, SEEK);
      return census.want >= 2 && census.lit === 0;
    }, dress(BOARD()), "/flows/long/", 3000);
    await pageFault("the probe skipped while the shader bends the wrong way", [['return probe() ? "" : "probe";', 'return "";'], ["back(P - e * shift)", "back(P + e * shift)"]], async (world) => (await ask(world.page, { t: "stats" })).state === "on", dress(LOGIN()), "/flows/login");
    await pageFault("the root attribute set before the first frame", [['      state = "on";\n', '      state = "on";\n      root.dataset.glass = "gl";\n']], async (world) => (await world.page.evaluate(() => window.__rim.glass)) === 0);
    await pageFault("a second context", [["      made++;\n", '      made++;\n      document.createElement("canvas").getContext("webgl2");\n']], async (world) => (await world.page.evaluate(() => window.__rim.contexts)) === 2);
    await pageFault("a frame drawn at rest", [["      else if (!handed) hand();\n    };\n    const all = () => {", "      else if (!handed) hand();\n      setTimeout(() => { for (const rec of known.values()) rec.key = \"\"; all(); }, 50);\n    };\n    const all = () => {"]], async (world) => {
      const a = await ask(world.page, { t: "stats" });
      await world.page.waitForTimeout(1200);
      const b = await ask(world.page, { t: "stats" });
      return b.draws > a.draws && b.frames > a.frames;
    });
    await pageFault("canvases that swim on scroll: every strip in one fixed layer", [["    const hostOf = (rec) => {\n      const el = rec.el;\n", '    const hostOf = (rec) => {\n      const el = rec.el;\n      if (el) { let o = document.getElementById("fxSwim"); if (!o) { o = document.createElement("div"); o.id = "fxSwim"; o.style.cssText = "position:fixed;left:0;top:0;width:0;height:0"; body.append(o); } return o; }\n']], async (world) => {
      const off = await world.page.evaluate(() => {
        window.scrollTo(0, 120);
        let worst = 0;
        for (const el of document.querySelectorAll("[data-gl]")) { const r = el.getBoundingClientRect(); let l = 1e9, t = 1e9; for (const c of document.querySelectorAll("#fxSwim canvas")) { const q = c.getBoundingClientRect(); if (Math.abs(q.left - r.left) < 2 && q.width > r.width - 4) { l = q.left; t = Math.min(t, q.top); } } if (t < 1e8) worst = Math.max(worst, Math.abs(t - r.top)); }
        return worst;
      });
      return off > 100;
    }, dress(LOGIN()), "/flows/login", "gl", SHORT);
  }

  if (on("clear")) {
    const where = [["the sign-in page", LOGIN, "/flows/login", SMALL], ["a board", BOARD, "/flows/long/", DESK], ["the not-found page", LOST, "/flows/zzz/", DESK], ["Home", HOME, "/flows/", DESK], ["Home at 2560x1440", HOME, "/flows/", { width: 2560, height: 1440 }], ["Home on a phone", HOME, "/flows/", PHONE]];
    for (const [name, html, url, viewport] of where) {
      const world = await open(browser, dress(html()), url, { viewport });
      try {
        const got = await bevelClear(world.page);
        ok(got.surfaces >= 1 && got.read >= 1, `${name}: ${got.surfaces} shaded surfaces carry content near their edges (${got.read} boxes read)`);
        eq(got.faults.slice(0, 6), [], `NOTHING SITS UNDER THE BEVEL on ${name}: every line of text, control and mark lies at least the bevel and ${O.RIM.margin} px inside its surface's outline (least clearance beyond that ${got.least.toFixed(2)} px)`);
      } finally {
        await world.ctx.close();
      }
    }
    const world = await open(browser, dress(LOGIN()), "/flows/login", { viewport: SMALL });
    try {
      await world.page.addStyleTag({ content: `${CARD} { padding: 3px !important; }` });
      await settle(world.page);
      const got = await bevelClear(world.page);
      ok(got.faults.length > 0, `PLANTED WRONG BUILD FAILS: a card padded 3 px puts its content under the bevel (${got.faults[0] || "nothing was reported"})`);
    } finally {
      await world.ctx.close();
    }
  }

  if (on("cost")) {
    const raw = readFileSync(path.join(ROOT, CLIENT.slice(1)), "utf8");
    const from = raw.indexOf("  const rimOf = () => {"), to = raw.indexOf("  const shade = () => {");
    ok(from > 0 && to > from, "the client holds the shader's role between its marks");
    for (const [name, viewport, dsf] of [["2560x1440 at scale 1", { width: 2560, height: 1440 }, 1], ["2560x1440 at scale 2", { width: 2560, height: 1440 }, 2], ["390x844 at scale 3", PHONE, 3]]) {
      const world = await open(browser, dress(HOME()), "/flows/", { viewport, dsf });
      try {
        const s = await ask(world.page, { t: "stats" });
        ok(s.state === "on" && s.lit >= 3 && s.buffer[0] <= O.ATLAS.wide + 64, `Home at ${name}: ${s.lit} surfaces lit`);
        ok(s.pixels * 4 <= 24 * 1048576, `the strips hold ${(s.pixels * 4 / 1048576).toFixed(2)} MiB of canvas, the drawing buffer at its largest ${(s.peak * 4 / 1048576).toFixed(2)} MiB`);
        await world.page.waitForTimeout(2600);
        const rest = await ask(world.page, { t: "stats" });
        eq([rest.buffer, rest.draws, rest.reads], [[1, 1], s.draws, s.reads], `Home at ${name}: AT REST THE SHADER HOLDS NO DRAWING BUFFER, and giving it back drew nothing`);
        console.log(`    Home at ${name}: ${s.lit} surfaces, ${s.tiles} strips, ${(s.pixels * 4 / 1048576).toFixed(2)} MiB of strips against ${(viewport.width * viewport.height * dsf * dsf * 4 / 1048576).toFixed(1)} MiB for a full-window canvas, drawing buffer ${(s.peak * 4 / 1048576).toFixed(2)} MiB while a flush runs and none at rest, ${s.draws} draws and ${s.reads} readbacks to the first frame, ${Math.round(s.first)} ms on the software rasteriser`);
      } finally {
        await world.ctx.close();
      }
    }
    console.log(`    the shader's role is ${to - from} B of the client; the fragment shader ${B.shaderText(O.RIM_FRAGMENT).length} B`);
  }
} finally {
  await browser.close();
}

if (on("engines")) {
  const { firefox, webkit } = await import("playwright");
  for (const [name, type] of [["webkit", webkit], ["firefox", firefox]]) {
    let other = null;
    try { other = await type.launch(name === "firefox" ? { firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disabled": false, "webgl.enable-webgl2": true } } : {}); } catch (error) {
      if (WANT.includes(name)) throw error;
      console.log(`    ${name}: no build of it is installed here, so the shader was not run in it in this run`);
      continue;
    }
    try {
      const world = await open(other, dress(LOGIN()), "/flows/login", { viewport: SMALL, wait: 9000 });
      try {
        const s = await ask(world.page, { t: "stats" }), marked = await world.page.evaluate(() => [document.documentElement.dataset.glass || "", document.querySelectorAll("[data-gl]").length]);
        if (s.state === "on") {
          await settle(world.page);
          const faults = [], got = await optics(world.page, faults);
          eq(faults, [], `${name} ${other.version()}: THE SHADER IT RUNS IS THE LEAF'S (distance within ${got.far.toFixed(4)} px, displacement within ${got.worst.toFixed(4)} px, reflectance within ${(got.mirror * 255).toFixed(2)} of 255, dispersion within ${got.spreadMiss.toFixed(4)} px)`);
          eq(world.errors, [], `${name}: no page error`);
          ran.push(`${name} ${other.version()} ran the shader (first frame ${Math.round(s.first)} ms)`);
        } else {
          eq(marked, ["", 0], `${name} ${other.version()}: the shader did not start (${s.why}) and no surface was handed over`);
          ran.push(`${name} ${other.version()} did not start the shader: ${s.why}`);
        }
      } finally {
        await world.ctx.close();
      }
    } finally {
      await other.close();
    }
  }
  console.log(`    other engines: ${ran.join("; ") || "none run"}`);
}
void SHOW;
console.log(`✓ flows-rim-render: ${checks} assertions — the WebGL2 rim through the page: the shader's distance, displacement per channel, reflectance and ground held to the optics leaf, every rim pixel on the live ground and on a hairline grid held to the leaf's reference renderer, the flat core untouched to the pixel, one context, the root attribute after the first frame, nothing drawn at rest, strips locked to their surfaces through scroll, resize and reopening, the fallbacks pixel for pixel the CSS material, and the planted wrong builds that each fail (${Math.round((Date.now() - started) / 1000)} s)`);
