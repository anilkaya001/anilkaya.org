import assert from "node:assert/strict";
import * as B from "../scripts/build-flows-sheets.mjs";
import { launch } from "./lib/browser.mjs";
import { mount, SPECS } from "./lib/page-world.mjs";
import { deskWorld, DESK_QUERY, strategyWorld, STRATEGY_TICKER } from "./lib/design2-world.mjs";
import { NOW } from "./lib/page-answers.mjs";

const part = /^--part=(\d+)\/(\d+)$/.exec(process.argv.find((a) => a.startsWith("--part=")) || "--part=1/1").slice(1).map(Number);
const only = process.env.SHEETS_ONLY ? new RegExp(process.env.SHEETS_ONLY) : null;
const SIZES = [{ id: "desk", width: 1440, height: 900 }, { id: "phone", width: 390, height: 844, touch: true }];
const WORLDS = { desk: ["/flows/desk/" + DESK_QUERY, deskWorld()], strategy: ["/flows/strategy/?t=" + STRATEGY_TICKER, strategyWorld(NOW)] };

const PROBE = () => {
  const names = window.__names || (window.__names = [...getComputedStyle(document.body)].filter((n) => !n.startsWith("--")));
  const out = [], where = [];
  const sides = { "margin-inline-start": "margin-left", "margin-inline-end": "margin-right", "margin-block-start": "margin-top", "margin-block-end": "margin-bottom" };
  const free = (e, n) => n.startsWith("margin-") && String(e.computedStyleMap().get(sides[n] || n)) === "auto";
  const label = (e) => { const p = []; for (let x = e; x && x !== document.documentElement && p.length < 4; x = x.parentElement) p.unshift(x.tagName.toLowerCase() + (x.id ? "#" + x.id : "") + (typeof x.className === "string" && x.className ? "." + x.className.trim().split(/\s+/).slice(0, 3).join(".") : "")); return p.join(" > "); };
  for (const e of [document.documentElement, ...document.querySelectorAll("body, body *")]) {
    if (e.closest("svg") && e.tagName !== "svg" && e.tagName !== "text") continue;
    for (const ps of [null, "::before", "::after", ...(e.tagName === "DIALOG" ? ["::backdrop"] : [])]) {
      const cs = getComputedStyle(e, ps);
      where.push([e, ps]);
      out.push(ps && ps !== "::backdrop" && (cs.content === "none" || cs.content === "normal") ? "none" : names.map((n) => (!ps && free(e, n) ? "auto" : cs.getPropertyValue(n))).join("\u0001"));
    }
  }
  const nth = new Map();
  where.forEach(([e, ps], i) => { if (!nth.has(e)) nth.set(e, {}); nth.get(e)[ps || ""] = i; });
  return { out, at: (e, ps) => { const own = nth.get(e); return own ? own[ps || ""] : undefined; }, box: (i) => where[i], say: (i) => label(where[i][0]) + (where[i][1] || "") };
};

const compare = async ({ probeSrc, css, sheets }) => {
  const probe = (0, eval)("(" + probeSrc + ")");
  const first = [...document.querySelectorAll("head link[rel=stylesheet]")].filter((l) => sheets.includes(l.getAttribute("href").replace(/\?.*$/, "")));
  const turn = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
  const frame = () => new Promise((r) => { const t = setTimeout(r, 200); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
  const written = () => [...document.querySelectorAll("[style]")].map((e) => e.getAttribute("style")).join("\u0001");
  const quiet = () => new Promise((r) => {
    let last = performance.now();
    const t0 = last, seen = new MutationObserver(() => { last = performance.now(); });
    seen.observe(document.body, { childList: true, subtree: true });
    const look = () => { const now = performance.now(); if (now - last > 260 || now - t0 > 5000) { seen.disconnect(); r(); } else setTimeout(look, 40); };
    setTimeout(look, 40);
  });
  const rest = async () => {
    await quiet();
    await turn();
    await Promise.all([...document.fonts].map((f) => f.load().catch(() => null)));
    for (let i = 0, still = 0, last = null; i < 60 && still < 3; i++) { await frame(); await turn(); const now = written(); still = now === last ? still + 1 : 0; last = now; }
  };
  await rest();
  const a = probe(), st = document.createElement("style");
  st.textContent = css;
  first[0].before(st);
  for (const l of first) l.disabled = true;
  await rest();
  const b = probe();
  for (const l of first) l.disabled = false;
  st.disabled = true;
  await rest();
  const again = probe(), names = window.__names, diffs = [], own = [];
  const kept = a.out.map((_, i) => { const [e, ps] = a.box(i), j = b.at(e, ps), k = again.at(e, ps); return j === undefined || k === undefined ? null : [j, k]; });
  const tell = (i, y0) => {
    const x = a.out[i].split("\u0001"), y = String(y0).split("\u0001"), d = [];
    for (let j = 0; j < names.length && d.length < 3; j++) if (x[j] !== y[j]) d.push(`${names[j]}: ${String(x[j]).slice(0, 50)} -> ${String(y[j]).slice(0, 50)}`);
    return a.say(i) + " { " + d.join("; ") + " }";
  };
  for (let i = 0; i < a.out.length; i++) {
    if (!kept[i]) continue;
    const [j, k] = kept[i];
    if (a.out[i] !== again.out[k]) own.push(tell(i, again.out[k]));
    else if (a.out[i] !== b.out[j]) diffs.push(tell(i, b.out[j]));
  }
  return { boxes: a.out.length, sheets: first.length, kept: kept.filter(Boolean).length, same: kept.filter(Boolean).length >= 0.5 * a.out.length, moved: own.length, own: own.slice(0, 6), count: diffs.length, diffs: diffs.slice(0, 6) };
};

const pages = await B.pagesOf(), { files } = await B.buildSheets();
const specOf = (page) => SPECS.find((s) => s.id === page) || SPECS.find((s) => s.id === "about" && page === "doc");
const jobs = [...pages].flatMap(([page, htmls]) => SIZES.map((size) => ({ page, size, html: [...htmls].sort((x, y) => y.length - x.length)[0] })))
  .filter((j, i) => (only ? only.test(j.page + "@" + j.size.id) : i % part[1] === part[0] - 1));
const browser = await launch();
let checks = 0, boxes = 0;
const ok = (x, m) => { assert.ok(x, m); checks++; };

const at = async ({ page: slug, size, html }, css) => {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: !!size.touch, isMobile: !!size.touch, reducedMotion: "reduce" });
  const page = await ctx.newPage(), [url, api] = WORLDS[slug] || [(specOf(slug) || { url: `/flows/${slug}/` }).url, null];
  try {
    await mount(page, html, url, null, api);
    return await page.evaluate(compare, { probeSrc: PROBE.toString(), css, sheets: B.sheetsOf(html) });
  } finally { await ctx.close(); }
};

for (const job of jobs) {
  const said = `${job.page} on the ${job.size.id}`, still = (g) => g.same && g.moved < g.boxes * 0.02 && g.count === 0;
  let got = null;
  for (let i = 0; i < 4 && !(got && still(got)); i++) got = await at(job, files.get(`${B.SHEETS_DIR}/${job.page}.css`));
  ok(got.sheets === B.sheetsOf(job.html).length, `${said}: every source sheet was set aside (${got.sheets})`);
  ok(got.same, `${said}: at least half of the boxes stayed while the page was read (${got.kept} of ${got.boxes})`);
  ok(got.moved < got.boxes * 0.02, `${said}: the page stood still (${got.moved} of ${got.boxes} moved)\n  ${got.own.join("\n  ")}`);
  ok(got.boxes > (/^(login|doc)$/.test(job.page) ? 60 : 300), `${said}: the page was drawn (${got.boxes} boxes)`);
  ok(got.count === 0, `${said}: ${got.count} of ${got.boxes} boxes look different under the page's own sheet\n  ${got.diffs.join("\n  ")}`);
  boxes += got.boxes;
}

if (part[0] === 1 && (!only || only.test("planted"))) {
  const page = "overview", html = [...pages.get(page)].sort((x, y) => y.length - x.length)[0], css = files.get(`${B.SHEETS_DIR}/${page}.css`);
  const without = (re) => { const out = css.replace(re, ""); assert.notEqual(out, css, "a planted sheet differs: " + re); return out; };
  const PLANTS = [
    ["the readings' figures are missing", without(/[^{}]*\.hm-kpi-v(?![\w-])[^{}]*\{[^}]*\}/g)],
    ["the last tenth is missing", css.slice(0, Math.floor(css.length * 0.9))],
    ["the size queries are missing", without(/@container [^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g)],
    ["the tokens of the design are missing", without(/--lx-[\w-]+:[^;}]*[;]/g)],
  ];
  for (const [name, wrong] of PLANTS) { const got = await at({ page, size: SIZES[0], html }, wrong); ok(got.count > 0, `PLANTED WRONG SHEET "${name}" looks the same`); }
}
await browser.close();
console.log(`flows-sheets-render: ${checks} checks, ${jobs.length} pages at a size, ${boxes} boxes compared`);
