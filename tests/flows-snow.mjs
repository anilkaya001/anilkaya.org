import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "assets/js/flows-snow-worker.js"), "utf8"), BOOT = readFileSync(path.join(ROOT, "assets/js/flows-snow.js"), "utf8");
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const BOUND = Object.freeze({ flakes: 340, alpha: 0.32, radius: 1.81, coverage: 0.0006, fps: 31, step: 0.05 });

function world(source, { raf = true } = {}) {
  const posted = [], queue = [], clock = { t: 1000 }, made = [];
  class Ctx {
    constructor(canvas) { this.canvas = canvas; this.globalAlpha = 1; this.draws = []; this.clears = 0; }
    createRadialGradient() { return { addColorStop() { } }; }
    setTransform(a) { this.k = a; }
    fillRect() { }
    clearRect() { this.clears++; this.draws.length = 0; }
    drawImage(img, x, y, w) { this.draws.push({ img, x: x + w / 2, y: y + w / 2, w, a: this.globalAlpha }); }
  }
  class Canvas { constructor(w, h) { this.width = w; this.height = h; this.ctx = null; made.push(this); } getContext() { return (this.ctx ||= new Ctx(this)); } }
  let handler = null;
  const self = { postMessage: (m) => posted.push(m), addEventListener: (type, f) => { if (type === "message") handler = f; } };
  if (raf) self.requestAnimationFrame = (f) => { queue.push(f); return queue.length; };
  const box = { self, OffscreenCanvas: Canvas, performance: { now: () => clock.t }, setTimeout: (f) => { queue.push(() => f()); return 0; } };
  vm.createContext(box);
  vm.runInContext(source, box);
  const main = new Canvas(300, 150);
  const api = {
    posted, clock, main, queue, draws: () => main.ctx.draws, send: (m) => handler({ data: m }),
    init: (w = 1440, h = 820, extra = {}) => api.send({ t: "init", canvas: main, w, h, dpr: 2, snow: [245, 245, 247], seed: 7, govern: false, ...extra }),
    tick: (ms) => { clock.t += ms; for (const f of queue.splice(0)) f(clock.t); },
    frames: (count, ms = 16.7) => { for (let i = 0; i < count; i++) api.tick(ms); },
    stats: (extra = {}) => { api.send({ t: "stats", ...extra }); return posted.filter((m) => m.t === "stats").pop(); },
  };
  return api;
}
const going = (src, o = {}) => { const W = world(src, o); W.init(o.w, o.h, o.extra); W.send({ t: "run", on: true }); return W; };

const CHECKS = {
  density(src) {
    const bad = [];
    for (const [w, h] of [[390, 844], [1024, 768], [1440, 820], [1920, 1080], [2560, 1440], [320, 400], [3840, 2160]]) {
      const s = going(src, { w, h }).stats(), want = Math.max(32, Math.min(BOUND.flakes, Math.round((w * h) / 9000)));
      if (s.n !== want) bad.push(`${w}x${h}: ${s.n} flakes, expected ${want}`);
      if (s.px[0] * s.px[1] > 2200000 * 1.01) bad.push(`${w}x${h}: a canvas of ${s.px.join("x")} pixels`);
    }
    return bad;
  },
  bounds(src) {
    const bad = [], W = going(src);
    let area = 0, seen = 0;
    for (let f = 0; f < 240; f++) {
      W.tick(33.4);
      const d = W.draws();
      if (!d.length) continue;
      seen++;
      area = Math.max(area, d.reduce((s, q) => s + Math.PI * q.w * q.w / 4, 0) / (1440 * 820));
      if (d.some((q) => q.a > BOUND.alpha)) { bad.push("a flake brighter than a ground may be"); break; }
      if (d.some((q) => q.w / 2 > BOUND.radius)) { bad.push("a flake wider than a ground may hold"); break; }
      if (d.some((q) => q.x < -15 || q.x > 1455 || q.y < -15 || q.y > 836)) { bad.push("a flake left the scene"); break; }
    }
    if (seen < 200) bad.push(`only ${seen} frames were drawn`);
    if (area > BOUND.coverage) bad.push(`flakes cover ${(area * 100).toFixed(3)} per cent of the window`);
    const s = W.stats();
    if (!s.level.every((a, i) => !i || a > s.level[i - 1])) bad.push("the near flakes are not the brighter ones");
    return bad;
  },
  falls(src) {
    const bad = [], W = going(src);
    W.frames(4, 33.4);
    const a = W.stats({ all: true });
    W.frames(30, 33.4);
    const b = W.stats({ all: true }), dt = 30 * 0.0334;
    const still = a.y.filter((y, i) => b.y[i] > y && b.y[i] - y < 36 * 1.16 * dt + 1).length;
    if (still < a.n * 0.9) bad.push(`${still} of ${a.n} flakes fell, none faster than its bound`);
    const small = [], large = [];
    a.y.forEach((y, i) => { if (b.y[i] > y) (i < a.n / 3 ? small : i > a.n * 2 / 3 ? large : []).push(b.y[i] - y); });
    const mean = (v) => v.reduce((s, q) => s + q, 0) / v.length;
    if (!(mean(large) > 1.5 * mean(small))) bad.push("a near flake does not fall faster than a far one");
    return bad;
  },
  pace(src) {
    const bad = [], W = going(src);
    W.frames(600, 1000 / 60);
    const fps = W.stats().frames / 10;
    if (fps > BOUND.fps || fps < 25) bad.push(`${fps.toFixed(1)} frames a second on a 60 Hz display`);
    const V = going(src);
    V.frames(4, 33.4);
    const a = V.stats({ all: true });
    V.tick(5000);
    const b = V.stats({ all: true }), jumped = a.y.filter((y, i) => b.y[i] - y > 36 * 1.16 * BOUND.step + 0.1).length;
    if (jumped) bad.push(`${jumped} flakes jumped after a pause of five seconds`);
    return bad;
  },
  governor(src) {
    const bad = [], W = going(src, { extra: { govern: true } }), n = W.stats().n;
    W.frames(95, 60);
    const half = W.stats();
    if (half.n !== Math.max(32, n >> 1) || half.stopped) bad.push(`a slow window left ${half.n} of ${n} flakes`);
    W.frames(95, 60);
    if (!W.stats().stopped || !W.posted.some((m) => m.t === "stop" && m.why === "slow")) bad.push("a second slow window did not stop the snow");
    W.send({ t: "run", on: true, fresh: true });
    if (!W.stats().running) bad.push("the switch does not start it again");
    const V = going(src, { extra: { govern: true } });
    for (let i = 0; i < 300; i++) V.tick(i % 3 ? 16 : 400);
    if (V.stats().stopped || V.stats().n !== n) bad.push("pauses were counted as slow frames");
    const U = going(src);
    U.frames(300, 60);
    if (U.stats().stopped) bad.push("a scene with no governor was governed");
    return bad;
  },
  still(src) {
    const bad = [], W = world(src);
    W.init(1440, 820, { still: true });
    W.send({ t: "run", on: true });
    W.frames(30);
    if (W.stats().running || W.draws().length) bad.push("a still scene moves");
    const V = going(src);
    V.frames(10, 33.4);
    V.send({ t: "run", on: false });
    const at = V.stats().frames;
    V.frames(60, 33.4);
    if (V.stats().frames !== at || V.draws().length) bad.push("a hidden page keeps drawing");
    return bad;
  },
  wind(src) {
    const bad = [], W = going(src);
    let top = 0, prev = null, jerk = 0;
    for (let i = 0; i < 2400; i++) { W.tick(33.4); const v = W.stats().wind; top = Math.max(top, Math.abs(v)); if (prev !== null) jerk = Math.max(jerk, Math.abs(v - prev)); prev = v; }
    if (top < 35 || top > 86) bad.push(`the strongest wind of eighty seconds is ${top.toFixed(1)} px a second`);
    if (jerk > 6) bad.push(`the wind steps by ${jerk.toFixed(1)}`);
    return bad;
  },
  wake(src) {
    const bad = [], drift = (move) => {
      const W = going(src);
      W.frames(4, 33.4);
      const a = W.stats({ all: true });
      for (let i = 0; i < 12; i++) { if (move) W.send({ t: "ptr", x: 400 + 30 * i, y: 400 }); W.tick(33.4); }
      return { a, b: W.stats({ all: true }) };
    };
    const calm = drift(false), windy = drift(true);
    let near = 0, far = 0;
    calm.b.x.forEach((q, i) => { const d = Math.abs(windy.b.x[i] - q), at = Math.abs(calm.a.y[i] - 400) < 90 && calm.a.x[i] > 380 && calm.a.x[i] < 760; if (at) near = Math.max(near, d); else if (Math.abs(calm.a.y[i] - 400) > 200) far = Math.max(far, d); });
    if (near < 2) bad.push("a passing mouse moves nothing");
    if (far > 0.01) bad.push("a passing mouse stirs the whole sky");
    return bad;
  },
  seeded(src) {
    const run = (seed) => { const W = going(src, { extra: { seed } }); W.frames(60, 33.4); return W.stats({ all: true }).x.map((v) => Math.round(v * 100)).join(); };
    return [run(7) === run(7) ? null : "one seed gives two scenes", run(7) !== run(8) ? null : "two seeds give one scene"].filter(Boolean);
  },
  resize(src) {
    const bad = [], W = going(src);
    W.frames(10, 33.4);
    const keep = W.stats({ all: true });
    W.send({ t: "size", w: 1440, h: 820, dpr: 2 });
    if (W.stats({ all: true }).x.join() !== keep.x.join()) bad.push("an unchanged size scatters the snow again");
    W.send({ t: "size", w: 390, h: 844, dpr: 3 });
    W.frames(3, 33.4);
    const s = W.stats();
    if (s.n !== 37 || s.w !== 390 || W.draws().some((d) => d.x > 410)) bad.push("a new size is not taken");
    return bad;
  },
  loop(src) {
    const a = src.indexOf("  function frame(now) {"), body = src.slice(a, src.indexOf("  function run(on, fresh) {"));
    const hit = /\bnew [A-Z]|\[[^\]]*,|=>|\{ [a-z]+:|\.(?:map|filter|slice|push|concat|split|join)\(/.exec(body.replace(/say\(\{ t: "live" \}\)/, ""));
    return hit ? ["the frame loop allocates: " + hit[0]] : [];
  },
};

const swap = (src, a, b) => { assert.equal(src.split(a).length, 2, "a planted build's anchor must occur exactly once: " + a.slice(0, 60)); return src.replace(a, () => b); };
const PLANTS = [
  ["no ceiling on the count", "density", (s) => swap(s, "Math.max(L.MIN, Math.min(L.MAX, Math.round((w * h) / L.AREA)))", "Math.max(L.MIN, Math.round((w * h) / 2000))")],
  ["a canvas at the device's own scale", "density", (s) => swap(s, "Math.min(1, Math.sqrt(L.MAX_PIXELS / Math.max(1, w * h)))", "2")],
  ["a flake brighter than its bound", "bounds", (s) => swap(s, "A_NEAR: 0.31", "A_NEAR: 0.6")],
  ["a flake as wide as a crystal", "bounds", (s) => swap(s, "R_NEAR: 1.8", "R_NEAR: 6")],
  ["flakes that are not wrapped", "bounds", (s) => swap(s, "if (py > H + m) { py = -m; px = rand() * W; }", "")],
  ["one speed for every depth", "falls", (s) => swap(s, "(L.V_FAR + (L.V_NEAR - L.V_FAR) * z)", "L.V_FAR")],
  ["no cap on the frame rate", "pace", (s) => swap(s, "    if (lastDraw >= 0 && now - lastDraw < L.FRAME_MS - L.FRAME_SLACK_MS) { skipped++; return; }\n", "")],
  ["a step as long as the gap", "pace", (s) => swap(s, "Math.min(L.MAX_DT, (now - lastDraw) / 1000)", "((now - lastDraw) / 1000)")],
  ["a governor that never stops", "governor", (s) => swap(s, "if (strikes >= L.STRIKES) {", "if (strikes >= 99) {")],
  ["a governor that counts pauses", "governor", (s) => swap(s, "if (!governed || gap > L.PAUSE_MS)", "if (!governed)")],
  ["a governor with no switch", "governor", (s) => swap(s, "if (!governed || gap > L.PAUSE_MS)", "if (gap > L.PAUSE_MS)")],
  ["a still scene that moves", "still", (s) => swap(s, "!stopped && !still && ctx !== null", "!stopped && ctx !== null")],
  ["flakes left on a stopped page", "still", (s) => swap(s, "if (!running && ctx) ctx.clearRect(0, 0, W, H);", "")],
  ["no gusts", "wind", (s) => swap(s, " + gustAmp * gu * gu", "")],
  ["a gust with an edge", "wind", (s) => swap(s, "Math.sin(((t - gustAt) / gustDur) * Math.PI) : 0", "1 : 0")],
  ["a mouse that stirs the whole sky", "wake", (s) => swap(s, "if (q < r2) {", "if (q < r2 * 400) {")],
  ["a mouse unfelt", "wake", (s) => swap(s, "WAKE_PULL: 0.55", "WAKE_PULL: 0")],
  ["a clock for a seed", "seeded", (s) => swap(s, "state = (Number(m.seed) | 0) || 1;", "state = (Math.random() * 4294967296) | 0;")],
  ["snow scattered on every resize", "resize", (s) => swap(s, "if (!same || !n) scatter(countFor(w, h));", "scatter(countFor(w, h));")],
  ["an allocation in the frame loop", "loop", (s) => swap(s, "    ctx.globalAlpha = 1;\n    frames++;", "    ctx.globalAlpha = 1;\n    const spare = [1, 2];\n    frames += spare.length ? 1 : 0;")],
];
for (const [name, check] of Object.entries(CHECKS)) { const bad = check(SOURCE); ok(!bad.length, name + ": " + bad.join("; ")); }
for (const [name, check, plant] of PLANTS) ok(CHECKS[check](plant(SOURCE)).length > 0, `PLANTED: ${name} fails the ${check} check`);
ok(CHECKS.pace(SOURCE.replace("requestAnimationFrame === \"function\"", "requestAnimationFrame === \"none\"")).length === 0, "a worker without animation frames keeps the same pace");
{
  const heard = [], drawn = [], port = { kept: [], hear: (m) => heard.push(m), postMessage: (m) => port.kept.push(m) }, frames = [];
  const pen = () => ({ createRadialGradient: () => ({ addColorStop() { } }), setTransform() { }, fillRect() { }, clearRect() { drawn.length = 0; }, drawImage() { drawn.push(1); } });
  const canvas = { width: 0, height: 0, getContext: pen }, box = { document: { getElementById: (id) => (id === "fxSnow" ? { scene: port } : null), createElement: () => ({ getContext: pen }) }, performance: { now: () => 0 }, setTimeout() { } };
  box.self = { requestAnimationFrame: (f) => frames.push(f), addEventListener() { throw new Error("a scene in the page must not listen to the window"); }, postMessage() { throw new Error("nor post to it"); } };
  port.postMessage({ t: "init", canvas, w: 390, h: 844, dpr: 3, snow: [245, 245, 247], seed: 7 });
  port.postMessage({ t: "run", on: true });
  vm.createContext(box);
  vm.runInContext(SOURCE, box);
  for (let i = 1; i < 6; i++) for (const f of frames.splice(0)) f(i * 40);
  port.postMessage({ t: "stats" });
  const s = heard.filter((m) => m.t === "stats").pop();
  ok(heard.some((m) => m.t === "live") && s.running && s.n === 37 && drawn.length === 37 && canvas.width === 390, "loaded into a page, the scene draws there: what was said before it loaded is heard, and it talks to the page side alone");
}
ok(/^\(\(\) => \{\n  "use strict";/.test(SOURCE) && /^\(\(\) => \{\n  "use strict";/.test(BOOT), "both scripts are strict and declare nothing at the top level");
for (const q of ["prefers-reduced-motion: reduce", "prefers-reduced-transparency: reduce", "prefers-contrast: more", "forced-colors: active"]) ok(BOOT.includes(q), "the page side reads " + q);
ok(/fx_snow=/.test(BOOT) && /Path=\/flows/.test(BOOT) && /pointerType === "mouse"/.test(BOOT) && /passive: true/.test(BOOT), "the choice is a first-party cookie, only a mouse stirs the flakes, and the listener is passive");
ok(Buffer.byteLength(SOURCE) + Buffer.byteLength(BOOT) < 12800, "the snow costs under 12.5 KiB of script");
console.log(`\u2713 flows-snow: ${checks} assertions \u2014 snow as a ground: flakes by the window's area, dim, small and behind the page, thirty frames a second with a clamped step, a wind that gusts without an edge, a mouse felt only where it passes, stopped when slow, hidden or unwanted, ${PLANTS.length} planted wrong builds caught`);
