import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
const HERE = Boolean(process.env.SP), TREE = HERE ? path.join(process.env.SP, process.env.TREE || "l-first") : path.resolve(import.meta.dirname, ".."), [kind, ...args] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(path.join(TREE, file)).href);
if (HERE) { process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(process.env.SP, "pw"); await (await import(path.join(process.env.SP, "ov/slot.mjs"))).slot({ wait: 1800, name: `first ${kind}` }); }
const { launch } = await load("tests/lib/browser.mjs"), { loadSources } = await load("scripts/lab/load.mjs"), { patched } = await load("scripts/lab/figure.mjs");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain" };
const browser = await launch(), { sources } = loadSources();
const picked = (names) => sources.courses.filter((one) => names === "every" || names.split(",").includes(one.id)).flatMap((course) => course.modules.flatMap((m) => m.stages).map((stage, i) => ({ course: course.id, stage, i, entry: course.first?.stages[stage.id] })));
const at = (one, k, end) => readFileSync(path.join(TREE, `assets/data/courses/${one.course}/first/${one.entry.file}-${one.entry.sheets[k][0]}.${end}`), "utf8");
const own = ({ entry }) => ({ title: entry.title || "", keys: entry.keys || [], x: entry.x || "", y: entry.y || "" });
const items = (one, k) => { const rest = at(one, k, "svg"), all = one.entry.frames ? JSON.parse(at(one, k, "json")) : { at: [], said: [], pics: [] }; return [{ where: "", item: { ...own(one), svg: rest } }, ...all.at.map(([j, v], i) => { const p = one.stage.params[j]; return { where: `${p.name} = ${v}`, end: v === p.min || Math.abs(v - (p.min + Math.floor((p.max - p.min) / p.step + 1e-9) * p.step)) < 1e-9, item: { ...own(one), ...(all.said[i] ? { title: "", keys: [], x: "", y: "", ...all.said[i] } : {}), svg: patched(rest, all.pics[i]) } }; })]; };
async function bare(width, dpr = 1) {
  const page = await (await browser.newContext({ viewport: { width, height: 1100 }, deviceScaleFactor: dpr })).newPage();
  await page.route("**/*", (route) => { const url = new URL(route.request().url()), file = path.join(TREE, url.pathname); return url.origin === "https://lab.test" && existsSync(file) && url.pathname !== "/" ? route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: readFileSync(file) }) : route.fulfill({ status: 200, contentType: "text/html", body: '<!doctype html><link rel="stylesheet" href="/assets/css/site.css"><link rel="stylesheet" href="/assets/css/site-course.css"><body style="margin:0;background:#07080b"><div style="padding:40px 60px"><div id="a"></div></div><script src="/assets/js/lab-core.js"></script>' }); });
  await page.goto("https://lab.test/"); await page.evaluate(() => document.fonts.ready);
  return page;
}
const pack = (name, body) => {
  if (HERE) { const to = path.join(process.env.SP, "ov/lab/first/work/look"); mkdirSync(to, { recursive: true }); writeFileSync(path.join(to, name), body); return; }
  const text = Buffer.from(body).toString("base64");
  console.log(`LOOK-BEGIN ${name} ${createHash("sha256").update(text).digest("hex")} ${Math.ceil(text.length / 4000)}`);
  for (let i = 0; i < text.length; i += 4000) console.log(`LOOK ${text.slice(i, i + 4000)}`);
  console.log(`LOOK-END ${name}`);
};
const KINDS = {
  async gallery(size, names, per = "20", which = "rest") {
    const W = { m: { code: 358, interactive: 358 }, d: { code: 493, interactive: 914 }, s: { code: 493, interactive: 914 }, w: { code: 887, interactive: 1682 } }[size], place = (one) => (one.stage.type === "code" ? { m: 0, d: 1, s: 1, w: 2 } : { m: 0, d: 1, s: 2, w: 3 })[size], list = [];
    for (const one of picked(names)) if (one.entry?.file) for (const { where, end, item } of items(one, place(one))) if (which === "rest" ? !where : where && (which === "all" || end)) list.push([`${one.stage.id} ${where}`, W[one.stage.type], JSON.stringify(item)]);
    const page = await bare(size === "m" ? 1950 : 2500);
    for (let n = 0; n * per < list.length; n++) {
      await page.evaluate((list) => { const all = document.querySelector("#a"); all.parentElement.style.padding = "12px"; all.style.cssText = "display:flex;flex-wrap:wrap;gap:22px 24px"; all.replaceChildren(); for (const [id, w, item] of list) { const cell = document.createElement("div"), name = document.createElement("div"), host = document.createElement("div"); cell.style.cssText = `width:${w}px;outline:1px solid #23262e;outline-offset:6px`; name.textContent = id; name.style.cssText = "font:11px/16px monospace;color:#8dbbff;margin-bottom:6px"; cell.append(name, host); all.append(cell); window.Lab.renderFigs(host, [item], { still: true }); } }, list.slice(n * per, (n + 1) * per));
      await page.waitForTimeout(150);
      pack(`gallery-${size}-${which}-${names.replace(/,/g, "+")}-${n + 1}.jpg`, await page.screenshot({ fullPage: true, type: "jpeg", quality: 84 }));
    }
    console.log(`${list.length} figures`);
  },
  async pages(size, names, from = "0", most = "20", kindOf = "all") {
    const SIZES = { m: [390, 844], d: [1440, 900], w: [2560, 1440], l: [844, 390], t: [820, 1180], s: [1440, 780], x: [1920, 940], y: [1366, 657] }, [w, h] = SIZES[size], touch = w < 900;
    const list = picked(names).filter((one) => one.entry && (kindOf === "all" || (kindOf === "figure" ? one.entry.file : one.stage.type === kindOf))).slice(Number(from), Number(from) + Number(most));
    for (const { course, stage, i } of list) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
      await context.route("**/*", (route) => { const url = new URL(route.request().url()); if (url.origin !== "https://lab.test") return route.abort(); if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"user":null}' }); const file = path.join(TREE, decodeURIComponent(url.pathname).replace(/\/$/, "/index.html")); return existsSync(file) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: readFileSync(file) }) : route.fulfill({ status: 404, body: "none" }); });
      await context.addInitScript(() => { window.loadPyodide = () => new Promise(() => {}); });
      const page = await context.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message));
      try {
        await page.goto(`https://lab.test/lab/course.html?m=${course}#s${i}`, { waitUntil: "load" });
        await page.waitForFunction((n) => document.querySelector("#cPos")?.textContent.trim().startsWith(n), `${i + 1} /`, { timeout: 20000 });
        await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(450);
        pack(`page-${size}-${stage.id}.jpg`, await page.screenshot({ type: "jpeg", quality: 82, fullPage: size === "m" && stage.type === "code" }));
        if (errors.length) console.log(stage.id, "ERRORS", errors.join(" | "));
      } catch (e) { console.log(stage.id, "FAILED", String(e.message).split("\n")[0], errors.join(" | ")); }
      await context.close();
    }
    console.log(`${list.length} pages`);
  },
  async forms(names, most = "200") {
    const page = await bare(1320, 2), rows = [];
    for (const one of picked(names).filter((one) => one.entry?.file).slice(0, Number(most))) for (const [k, w] of [[0, 358], [one.entry.sheets.length - 1, one.entry.sheets.at(-1)[0]]]) {
      const svg = at(one, k, "svg");
      await page.evaluate(([item, w]) => { const host = document.querySelector("#a"); host.style.width = w + "px"; window.Lab.renderFigs(host, [item], { still: true }); }, [JSON.stringify({ title: "", keys: [], x: "", y: "", svg }), w]);
      const png = await page.locator("#a svg").screenshot(), sizes = await page.evaluate(async (text) => { const img = new Image(); img.src = "data:image/png;base64," + text; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").drawImage(img, 0, 0); const as = (q) => new Promise((go) => c.toBlob((b) => go(b.size), "image/webp", q)); return { lossless: await as(1), q90: await as(0.9), q75: await as(0.75), wide: img.width }; }, png.toString("base64"));
      rows.push({ id: one.stage.id, k: k && 2, svg: svg.length, gz: gzipSync(svg, { level: 6 }).length, br: brotliCompressSync(svg, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length, png: png.length, ...sizes });
    }
    const q = (v, p) => [...v].sort((a, b) => a - b)[Math.floor(p * (v.length - 1))];
    for (const [k, what] of [[0, "phone, 358 px at 2 device pixels"], [2, "the widest sheet at 2 device pixels"]]) { const mine = rows.filter((r) => r.k === k); console.log(`FORMS ${what}: ${mine.length} figures`); for (const f of ["svg", "gz", "br", "lossless", "q90", "q75"]) { const v = mine.map((r) => r[f]); console.log(`FORMS   ${f.padEnd(9)} mean ${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}  median ${q(v, 0.5)}  p90 ${q(v, 0.9)}  max ${Math.max(...v)}`); } console.log(`FORMS   WebP smaller than the compressed SVG: ${mine.filter((r) => Math.min(r.lossless, r.q90, r.q75) < r.br).map((r) => r.id).join(" ") || "never"}`); }
    pack("forms.json", JSON.stringify(rows));
  },
  async examine(names) {
    const page = await bare(1900), WIDTHS = { code: [358, 493, 887], interactive: [358, 914, 914, 1682] }, NAMES = { code: ["phone", "desk", "wide"], interactive: ["phone", "desk", "low", "wide"] }, found = [];
    const look = (item, w, k) => page.evaluate(([item, w, k]) => {
      const host = document.querySelector("#a"); host.style.width = w + "px"; window.Lab.renderFigs(host, [item], { still: true });
      const svg = host.querySelector("svg"), own = svg.getBoundingClientRect(), out = [], room = k ? 24 : 16, says = (node) => node.textContent.trim().slice(0, 40);
      const texts = [...svg.querySelectorAll("text")].filter((node) => node.textContent.trim()).map((node) => ({ node, r: node.getBoundingClientRect(), size: parseFloat(getComputedStyle(node).fontSize) * own.width / svg.viewBox.baseVal.width }));
      for (const { node, r, size } of texts) {
        if (r.left < own.left - room) out.push(`"${says(node)}" runs ${Math.round(own.left - r.left)} px past the left edge`);
        if (r.right > own.right + room) out.push(`"${says(node)}" runs ${Math.round(r.right - own.right)} px past the right edge`);
        if (r.top < own.top - 8) out.push(`"${says(node)}" stands ${Math.round(own.top - r.top)} px above the figure`);
        if (r.bottom > own.bottom + 8) out.push(`"${says(node)}" stands ${Math.round(r.bottom - own.bottom)} px below the figure`);
        if (size < 9.5) out.push(`"${says(node)}" is ${size.toFixed(1)} px high`);
      }
      for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i].r, b = texts[j].r, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 2 && h > 3.5 && w * h > 0.06 * Math.min(a.width * a.height, b.width * b.height)) out.push(`"${says(texts[i].node)}" and "${says(texts[j].node)}" stand on each other by ${Math.round(w)} by ${Math.round(h)} px`);
      }
      const lines = [...svg.querySelectorAll("path, use")].filter((node) => !node.closest("defs, clipPath, marker") && !/stroke-opacity:\s*\.?0?\.085/.test((node.getAttribute("style") || "") + (node.parentElement.getAttribute("style") || ""))), dots = [];
      const inner = texts.filter(({ node, r }) => !/^[\u2212-]?[\d.,\s%]+$/.test(says(node)) && r.top > own.top + 24 && r.bottom < own.bottom - 30 && r.left > own.left + 20);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const node of lines) {
        const r = node.getBoundingClientRect(); if (r.width || r.height) { x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); y0 = Math.min(y0, r.top); y1 = Math.max(y1, r.bottom); }
        if (!inner.length || !node.getTotalLength) continue;
        const total = node.getTotalLength(), ctm = node.getScreenCTM(), steps = Math.min(1500, Math.ceil(total / 3)), painted = getComputedStyle(node), seen = painted.stroke !== "none" && parseFloat(painted.strokeOpacity) * parseFloat(painted.opacity) > 0.25;
        if (seen && total) for (let i = 0; i <= steps; i++) { const p = node.getPointAtLength(total * i / steps); dots.push([p.x * ctm.a + p.y * ctm.c + ctm.e, p.x * ctm.b + p.y * ctm.d + ctm.f]); }
      }
      for (const { node, r } of inner) { const n = dots.filter(([x, y]) => x > r.left + 2 && x < r.right - 2 && y > r.top + 4 && y < r.bottom - 4).length; if (n > 2) out.push(`"${says(node)}" lies on a line (${n} points under it)`); }
      const cap = host.querySelector(".plot__cap"), keys = host.querySelectorAll(".plot__key");
      if (keys.length > 6) out.push(`${keys.length} names in the legend`);
      if (cap && !k && cap.getBoundingClientRect().height > 130) out.push(`the caption is ${Math.round(cap.getBoundingClientRect().height)} px high on a phone`);
      if (lines.length < 2) out.push(`only ${lines.length} thing is drawn`);
      return { out, marks: lines.length, texts: texts.length, keys: keys.length, title: !!host.querySelector(".plot__title"), h: Math.round(own.height), used: [Math.round(100 * (x1 - x0) / own.width), Math.round(100 * (y1 - y0) / own.height)] };
    }, [JSON.stringify(item), w, k]);
    for (const one of picked(names).filter((one) => one.entry?.file)) for (let k = 0; k < one.entry.sheets.length; k++) {
      let first = null;
      for (const { where, item } of items(one, k)) {
        const got = await look(item, WIDTHS[one.stage.type][k], k), fresh = first ? got.out.filter((text) => !first.out.includes(text)) : got.out;
        if (!first || fresh.length) found.push({ course: one.course, id: one.stage.id, file: path.relative(TREE, one.stage.file), line: one.stage.n, type: one.stage.type, at: NAMES[one.stage.type][k], where, ...got, out: fresh });
        first ||= got;
      }
    }
    pack(`examined-${names.replace(/,/g, "+")}.json`, JSON.stringify(found));
    const bad = found.filter((row) => row.out.length);
    console.log(`EXAMINED ${new Set(found.map((row) => row.id)).size} lessons, ${bad.length} pictures with something to look at in ${new Set(bad.map((row) => row.id)).size} lessons`);
  },
};
const words = [kind, ...args];
while (words.length) { const n = words.indexOf("+"), [what, ...rest] = words.splice(0, n < 0 ? words.length : n); await KINDS[what](...rest); if (words[0] === "+") words.shift(); }
await browser.close();
