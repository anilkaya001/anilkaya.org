import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { openHome } from "./lib/home-fixtures.mjs";

let checks = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  checks++;
};

const RING = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const name = (n) => (n.id ? "#" + n.id : n.tagName.toLowerCase() + (typeof n.className === "string" && n.className.trim() ? "." + n.className.trim().split(/\s+/).slice(0, 2).join(".") : ""));
  const cs = getComputedStyle(el);
  const w = parseFloat(cs.outlineWidth) || 0;
  const o = parseFloat(cs.outlineOffset) || 0;
  const r = el.getBoundingClientRect();
  const id = name(el);
  const seen = r.width > 0 && r.height > 0;
  if (cs.outlineStyle === "none" || w === 0) return { id, seen, none: true, worst: 0, by: "" };
  const out = w + o;
  const box = { l: r.left - out, t: r.top - out, r: r.right + out, b: r.bottom + out };
  const clip = { l: 0, t: 0, r: document.documentElement.clientWidth, b: document.documentElement.clientHeight };
  const by = { l: "viewport", t: "viewport", r: "viewport", b: "viewport" };
  let child = el;
  let free = cs.position === "absolute";
  if (cs.position === "fixed") return finish();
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
  return finish();
  function finish() {
    const cut = { l: Math.max(0, clip.l - box.l), t: Math.max(0, clip.t - box.t), r: Math.max(0, box.r - clip.r), b: Math.max(0, box.b - clip.b) };
    const worst = Math.max(cut.l, cut.t, cut.r, cut.b);
    const side = worst === cut.l ? "l" : worst === cut.t ? "t" : worst === cut.r ? "r" : "b";
    return { id, seen, none: false, worst, by: by[side], side };
  }
};

const STOPS = 140;

async function settled(page) {
  await page.waitForFunction(() => new Promise((done) => {
    const count = () => document.querySelectorAll("a[href], button, [tabindex]").length + ":" + document.querySelectorAll(".hm-stage .lx-go").length;
    let last = count();
    let still = 0;
    const tick = () => {
      const now = count();
      if (now === last) still++;
      else { last = now; still = 0; }
      if (still >= 30 && document.querySelector(".hm-stage .lx-go")) done(true);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), null, { timeout: 40000 });
}

async function sweep(browser, { w, h, pin = false, patch = null }) {
  const { page, context } = await openHome(browser, { viewport: { width: w, height: h }, rich: true, design: true, cookie: pin ? "fn_rail=pin" : "", patch });
  await settled(page);
  const stops = [];
  let wrapped = false;
  for (let i = 0; i < STOPS; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(RING);
    if (!r) { wrapped = true; break; }
    stops.push(r);
    if (stops.length > 30 && r.id === stops[0].id) { wrapped = true; break; }
  }
  await context.close();
  return { stops, wrapped };
}

async function skip(browser, { w, h, patch = null, coarse = false }) {
  const { page, context } = await openHome(browser, { viewport: { width: w, height: h }, rich: true, design: true, patch, coarse });
  await settled(page);
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => document.activeElement && document.activeElement.className);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === "flowsMain");
  const ring = await page.evaluate(RING);
  await context.close();
  return { first, ring };
}

const VIEWS = [
  { w: 1440, h: 820 },
  { w: 1440, h: 820, pin: true },
  { w: 1024, h: 768 },
  { w: 2560, h: 1440 },
];

const PLANTS = [
  ["the Home tiles keep the outside ring", { "/assets/css/flows-lux.css": [['.flows-body[data-lux="1"] .hm-stage :focus-visible { outline-offset: -2px; }', '.flows-body[data-lux="1"] .hm-stage :focus-visible { outline-offset: 3px; }'], [".lx-go:focus-visible { outline: var(--focus-ring); outline-offset: -2px; }", ".lx-go:focus-visible { outline: var(--focus-ring); outline-offset: 3px; }"]] }, { w: 1440, h: 820 }, "sweep"],
  ["the sidebar links keep the outside ring", { "/assets/css/flows.css": [[".flows-rail a:focus-visible { outline-offset: -2px; }", ""]] }, { w: 1440, h: 820, pin: true }, "sweep"],
  ["the skip link target keeps the outside ring", { "/assets/css/flows.css": [[".flows-main:focus-visible { outline-offset: -3px; }", ""]] }, { w: 1440, h: 820 }, "skip"],
];

const browser = await launch();
try {
  const results = await Promise.all(VIEWS.map((v) => sweep(browser, v)));
  VIEWS.forEach((v, i) => {
    const { stops, wrapped } = results[i];
    const tag = `${v.w}x${v.h}${v.pin ? " with the rail pinned" : ""}`;
    ok(wrapped, `${tag}: reached the ${STOPS}-stop cap before focus wrapped`);
    ok(stops.length >= 30, `${tag}: only ${stops.length} keyboard stops were reached`);
    ok(stops.some((s) => /lx-go/.test(s.id)), `${tag}: no Home list row took focus`);
    ok(!v.pin || stops.filter((s) => /^a(\.|$)/.test(s.id)).length >= 12, `${tag}: the pinned rail's links took no focus`);
    const bad = stops.filter((s) => !s.none && s.seen && s.worst > 0.5);
    ok(bad.length === 0, `${tag}: ${bad.length} focus rings are cut by an ancestor: ` + bad.slice(0, 6).map((s) => `${s.id} (${s.side} ${s.worst.toFixed(1)}px by ${s.by})`).join("; "));
  });

  for (const v of [{ w: 1440, h: 820 }, { w: 1024, h: 768 }, { w: 390, h: 844, coarse: true }]) {
    const { first, ring } = await skip(browser, v);
    const tag = `${v.w}x${v.h}`;
    ok(/flows-skip/.test(first || ""), `${tag}: the first Tab stop is not the skip link (${first})`);
    ok(ring && !ring.none, `${tag}: the content region shows no ring after the skip link`);
    ok(ring.worst <= 0.5, `${tag}: the content region's ring is cut by ${ring.by}: ${ring.worst.toFixed(1)}px on side ${ring.side}`);
  }

  for (const [name, patch, v, kind] of PLANTS) {
    let caught = false;
    if (kind === "sweep") {
      const { stops } = await sweep(browser, { ...v, patch });
      caught = stops.some((s) => !s.none && s.seen && s.worst > 0.5);
    } else {
      const { ring } = await skip(browser, { ...v, patch });
      caught = Boolean(ring) && !ring.none && ring.worst > 0.5;
    }
    ok(caught, `PLANTED WRONG BUILD IS CAUGHT BY THE RING SWEEP: ${name}`);
  }
} finally {
  await browser.close();
}
console.log(`flows-focus-ring-render: ${checks} checks, ${VIEWS.length} Home sweeps, the skip link at three sizes and ${PLANTS.length} planted wrong builds`);
