import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-light.js"), "utf8");
const UI_SRC = fs.readFileSync(path.join(ROOT, "assets/js/flows-ui.js"), "utf8");
const TOKENS = { "--white": [200, 210, 230], "--up": [40, 200, 140], "--down": [240, 90, 80], "--ice": [120, 170, 250], "--warn": [250, 170, 80], "--label-3": [120, 125, 140], "--label-2": [190, 195, 205], "--lx-void": [0, 0, 0] };
const css = ":root{" + Object.entries(TOKENS).map(([k, v]) => `${k}:rgb(${v.join(",")})`).join(";") + ";--white-hot:rgb(255,255,255);--up-hot:rgb(255,255,255);--down-hot:rgb(255,255,255);--ice-hot:rgb(255,255,255);--amber-hot:rgb(255,255,255)}";
let checks = 0;
const LAMP = 15, REACH = LAMP * 4.4, W = 300, H = 220;

const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const enc = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function lampBySum(along, across, len, h) {
  const n = 4000, a = along - len, dt = len / n;
  let s = 0;
  for (let i = 0; i < n; i++) { const t = a + (i + 0.5) * dt; s += (1 + (across * across + t * t) / (h * h)) ** -1.5; }
  return s * dt / h;
}
const wide = (f, d, x) => f.e * f.hw * lampBySum(x, d, f.len, LAMP) * step(REACH, REACH * 0.55, Math.hypot(Math.max(-x, x - f.len, 0), d)) * 0.05;
const near = (f, d, x) => f.e * 0.06 * lampBySum(x, d, f.len, 2.2 + f.hw) * step(f.hw + 7, f.hw + 3, Math.hypot(Math.max(-x, x - f.len, 0), d));
const expected = (f, d, x) => { const ink = lin(TOKENS["--white"][1]); return enc(1 - Math.exp(-ink * (wide(f, d, x) + near(f, d, x)))); };

const browser = await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function open(patch) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><style>${css}body{margin:0}</style><body class="flows-body"><canvas id="c"></canvas></body>`);
  let text = SRC;
  if (patch) { assert.equal(text.split(patch[0]).length, 2, "anchor once: " + patch[0]); text = text.replace(patch[0], patch[1]); }
  await page.addScriptTag({ content: UI_SRC });
  await page.addScriptTag({ content: text });
  await page.evaluate(([w, h]) => {
    const UI = window.FlowsUI, cv = document.getElementById("c");
    const L = UI.light(cv, { n: 64, accept: true, keep: true });
    L.resize(w, h, 1);
    L.room[2] = 0;
    const st = (f) => [f.x, f.y, f.x + f.len, f.y, f.hw, f.k, f.e, UI.light.TONE[f.tone || "white"]];
    window.shoot = (list, t = 1e6, moving = false) => {
      L.rest(0);
      list.forEach((f, i) => L.put(i, f.from ? st(f.from) : st(f), st(f), f.d || 0, f.dur || 0.001, f.curl || 0, f.heat || 0, f.heat || 0));
      const drawn = L.draw(t, moving);
      const two = document.createElement("canvas"); two.width = w; two.height = h;
      const g = two.getContext("2d", { willReadFrequently: true });
      g.drawImage(cv, 0, 0);
      return { drawn, px: Array.from(g.getImageData(0, 0, w, h).data).filter((_, i) => i % 4 === 1) };
    };
    window.kind = { live: L.live, deep: L.deep() };
  }, [W, H]);
  return page;
}

const F = { x: 90, y: 110, len: 120, hw: 1, k: 0, e: 9 };
const at = (px, x, y) => px[y * W + x];
const mean = (px, x, y) => (at(px, x, y) + at(px, x + 1, y) + at(px, x, y - 1) + at(px, x + 1, y - 1)) / 4;

async function judge(page) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); };
  const shoot = (list, time, moving) => page.evaluate(([l, a, b]) => window.shoot(l, a, b), [list, time === undefined ? 1e6 : time, !!moving]);
  {
    const { px } = await shoot([F]);
    let worst = 0;
    for (const x of [100, 150, 200, 230, 250]) for (const d of [12, 16, 22, 30, 40, 52]) for (const s of [-1, 1]) {
      const y = 110 + s * d, want = expected(F, Math.abs(y + 0.5 - 110), x + 0.5 - 90);
      worst = Math.max(worst, Math.abs(at(px, x, y) - want));
    }
    t(worst <= 2.6, `the light a filament casts is the sum of its points' light on a wall behind it (${worst.toFixed(2)} code values off)`);
    t(at(px, 150, 110 - 60) < 24 && at(px, 4, 4) <= 2, "and it ends");
  }
  {
    const lit = { ...F, k: 0.9, e: 3 }, one = await shoot([lit]), halves = await shoot([{ ...lit, len: 60 }, { ...lit, x: 150, len: 60 }]), shares = await shoot([1, 2, 3].map(() => ({ ...lit, k: 0.3, e: 1 })));
    const off = (a, b) => a.px.reduce((m, v, i) => Math.max(m, Math.abs(v - b.px[i])), 0);
    t(off(one, halves) <= 4, `two filaments end to end are one filament, with no joint (${off(one, halves)})`);
    t(off(one, shares) <= 4, `three that share one mark carry its light exactly (${off(one, shares)})`);
    const core = mean(one.px, 150, 110), ink = lin(TOKENS["--white"][1]);
    t(core >= enc(1 - Math.exp(-ink * 0.9)) - 2, "the core shows the light it is given");
    const cross = await shoot([lit, { ...lit, y: 110.0001 }]), sum = mean(cross.px, 150, 110), a = lin(core);
    t(Math.abs(sum - enc(1 - (1 - a) ** 2)) <= 4, "light on light adds before it is encoded");
  }
  {
    const point = { x: 150, y: 110, len: 0, hw: 3, k: 2, e: 0 }, { px } = await shoot([point]);
    const lit = []; for (let y = 100; y < 120; y++) for (let x = 140; x < 160; x++) if (at(px, x, y) > 100) lit.push(Math.hypot(x + 0.5 - 150, y + 0.5 - 110));
    t(lit.length >= 24 && lit.length <= 34 && Math.max(...lit) < 3.6, `a point is a disc of its radius (${lit.length} pixels)`);
  }
  {
    const to = { x: 210, y: 60, len: 0, hw: 3, k: 2, e: 0 }, from = { ...to, x: 60, y: 160 }, u = 0.3, p = u * u * u * (u * (6 * u - 15) + 10);
    const { px } = await shoot([{ ...to, from, d: 0, dur: 1 }], u, false);
    let sx = 0, sy = 0, s = 0;
    px.forEach((v, i) => { if (v > 60) { sx += v * (i % W + 0.5); sy += v * (Math.floor(i / W) + 0.5); s += v; } });
    t(s > 0 && Math.abs(sx / s - (60 + 150 * p)) < 0.8 && Math.abs(sy / s - (160 - 100 * p)) < 0.8, "a mark on its way is where the quintic says");
    const still = await shoot([{ ...to, from, d: 0.2, dur: 1 }], 1.2, false), fresh = await shoot([to]);
    t(still.px.every((v, i) => Math.abs(v - fresh.px[i]) <= 1), "and when it arrives the picture is the picture");
    const fast = await shoot([{ ...to, from, d: 0, dur: 0.4 }], 0.2, true), sharp = await shoot([{ ...to, from, d: 0, dur: 0.4 }], 0.2, false);
    const energy = (r) => r.px.reduce((q, v) => q + lin(v), 0), peak = (r) => Math.max(...r.px);
    t(peak(fast) < peak(sharp) - 10 && fast.px.filter((v) => v > 20).length > 1.6 * sharp.px.filter((v) => v > 20).length, "a fast mark is a streak, longer and dimmer");
    t(energy(fast) > 0.55 * energy(sharp) && energy(fast) < 1.6 * energy(sharp), "that holds about the light it had at rest");
  }
  return bad;
}

try {
  const page = await open();
  assert.deepEqual(await page.evaluate(() => window.kind.live), true, "WebGL2 draws here");
  assert.deepEqual(await judge(page), [], "the filament light");
  await page.close();
  const PLANTS = [
    ["the lamp falls with the distance and not its cube", "- s0 / sqrt(a2 + s0 * s0)) / a2;", "- s0 / sqrt(a2 + s0 * s0));"],
    ["light added after it is encoded", "gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);\n      pass(R.core", "gl.blendFunc(gl.ONE, gl.ONE);\n      pass(R.core"],
    ["a round end at every joint", "mix(disc, butt, smoothstep(0.0, 0.03, len / hw))", "disc"],
    ["a linear walk in place of the quintic", "x = clamp(x, 0.0, 1.0); return x * x * x * (x * (6.0 * x - 15.0) + 10.0); }\nvec4 at", "x = clamp(x, 0.0, 1.0); return x; }\nvec4 at"],
    ["a streak as bright as the mark", "power *= full / (full + s); ", ""],
    ["no streak at all", "if (s > 0.6) { a -= v;", "if (s > 1e6) { a -= v;"],
    ["a glow twice as strong", "vC * e * 0.05", "vC * e * 0.1"],
  ];
  const alive = [];
  await Promise.all(PLANTS.map(async ([name, from, to]) => { const p = await open([from, to]); const found = await judge(p).catch((e) => [String(e.message)]); if (!found.length) alive.push(name); await p.close(); }));
  assert.deepEqual(alive, [], "planted wrong builds that passed");
  console.log(`\u2713 flows-light: ${checks} assertions \u2014 every mark is a filament whose light is the closed form of its points' light on the wall, checked against a sum of four thousand points, ${PLANTS.length} planted wrong builds caught`);
} finally {
  await browser.close();
}
