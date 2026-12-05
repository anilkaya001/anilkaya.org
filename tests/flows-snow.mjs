import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "assets/js/flows-snow-worker.js"), "utf8");
const BOOT = readFileSync(path.join(ROOT, "assets/js/flows-snow.js"), "utf8");
const started = Date.now();
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepStrictEqual(a, b, msg); };

const BOUND = Object.freeze({ flakes: 340, alpha: 0.65, radius: 2.6, coverage: 0.003, heroes: 9, heroAlpha: 0.5, fps: 31, dtPx: 4, capMax: 9 * 1.28 + 0.01, ledges: 96 });
const PAD_TOP = 14, SILL_TOP = 28, DRAPE = 0.8727;

function world(source, { raf = true } = {}) {
  const posted = [], queue = [], clock = { t: 1000 }, made = [];
  class Grad { addColorStop() { } }
  class Path { constructor() { this.pts = []; } moveTo(x, y) { this.pts.push([x, y]); } lineTo(x, y) { this.pts.push([x, y]); } quadraticCurveTo(a, b, x, y) { this.pts.push([a, b], [x, y]); } closePath() { } }
  class Ctx {
    constructor(canvas) { this.canvas = canvas; this.globalAlpha = 1; this.m = [1, 0, 0, 1, 0, 0]; this.draws = []; this.clears = 0; this.pts = []; this.fills = 0; this.paths = []; this.ops = 0; }
    createRadialGradient() { return new Grad(); }
    createLinearGradient() { return new Grad(); }
    setTransform(a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; }
    translate() { } rotate() { } save() { } restore() { }
    beginPath() { this.cur = []; }
    moveTo(x, y) { this.pts.push([x, y]); } lineTo(x, y) { this.pts.push([x, y]); } quadraticCurveTo(a, b, x, y) { this.pts.push([a, b], [x, y]); }
    closePath() { } stroke() { } arc() { }
    clip(p) { if (p) this.paths.push(p); }
    fill(p) { this.fills++; if (p) this.paths.push(p); }
    fillRect() { this.ops++; }
    clearRect() { this.clears++; this.draws.length = 0; }
    drawImage(img, x, y, w, h) { this.draws.push({ img, x, y, w, h, a: this.globalAlpha, m: this.m }); }
  }
  class Canvas {
    constructor(w, h) { this.width = w; this.height = h; this.ctx = null; made.push(this); }
    getContext() { return (this.ctx ||= new Ctx(this)); }
  }
  let handler = null;
  const self = { postMessage: (m) => posted.push(m), addEventListener: (type, f) => { if (type === "message") handler = f; } };
  if (raf) self.requestAnimationFrame = (f) => { queue.push(f); return queue.length; };
  const box = { self, OffscreenCanvas: Canvas, Path2D: Path, performance: { now: () => clock.t }, setTimeout: (f) => { queue.push(() => f()); return 0; } };
  vm.createContext(box);
  vm.runInContext(source, box);
  const main = new Canvas(300, 150);
  made.length = 0;
  const api = {
    posted, clock, main, made, queue,
    send: (m) => handler({ data: m }),
    init: (w = 1440, h = 820, extra = {}) => api.send({ t: "init", canvas: main, w, h, dpr: 2, snow: [245, 245, 247], cool: [158, 203, 255], dark: [7, 9, 14], padTop: PAD_TOP, sillTop: SILL_TOP, drape: DRAPE, seed: 7, govern: false, ...extra }),
    tick: (ms) => { clock.t += ms; const q = queue.splice(0); for (const f of q) f(clock.t); },
    frames: (count, ms = 16.7) => { for (let i = 0; i < count; i++) api.tick(ms); },
    stats: () => { api.send({ t: "stats" }); return posted.filter((m) => m.t === "stats").pop(); },
    cap: () => new Canvas(300, 150),
    sprites: () => ({ dot: made.find((c) => c.width === 48), glint: made.find((c) => c.width === 32), crystals: made.filter((c) => c.width === 64) }),
  };
  return api;
}

const pane = (id, x, y, w, h, r, extra = {}) => ({ id, kind: "cap", fixed: false, x, y, w, h, r, cw: w, ch: PAD_TOP + Math.ceil(r * (1 - Math.cos(DRAPE))) + 9, ...extra });

const CHECKS = {
  density(src) {
    const bad = [];
    for (const [w, h] of [[390, 844], [1024, 768], [1440, 820], [1920, 1080], [2560, 1440], [320, 400], [3840, 2160]]) {
      const W = world(src);
      W.init(w, h);
      const s = W.stats(), want = Math.max(48, Math.min(BOUND.flakes, Math.round((w * h) / 4200)));
      if (s.n !== want) bad.push(`${w}x${h}: ${s.n} flakes, expected ${want}`);
      if (s.n > BOUND.flakes) bad.push(`${w}x${h}: ${s.n} flakes is over the bound of ${BOUND.flakes}`);
      if (s.near !== Math.round(s.n * 0.4)) bad.push(`${w}x${h}: ${s.near} near flakes of ${s.n}`);
      if (s.heroes > BOUND.heroes || s.heroes < 3) bad.push(`${w}x${h}: ${s.heroes} crystals`);
      if (s.px[0] * s.px[1] > 2200000 * 1.01) bad.push(`${w}x${h}: a canvas of ${s.px.join("x")} pixels`);
    }
    return bad;
  },
  bounds(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    W.send({ t: "run", on: true });
    W.frames(240);
    const { dot, crystals } = W.sprites();
    const draws = W.main.ctx.draws, dots = draws.filter((d) => d.img === dot), heroes = draws.filter((d) => crystals.includes(d.img));
    if (!dots.length || !heroes.length) bad.push(`drew ${dots.length} flakes and ${heroes.length} crystals`);
    const a = Math.max(...dots.map((d) => d.a)), r = Math.max(...dots.map((d) => d.w / 2));
    if (a > BOUND.alpha) bad.push(`a flake at alpha ${a.toFixed(3)}, over ${BOUND.alpha}`);
    if (r > BOUND.radius + 2.4) bad.push(`a flake of radius ${r.toFixed(2)}`);
    const small = dots.filter((d) => d.w <= 2 * BOUND.radius + 0.01);
    if (Math.max(...small.map((d) => d.w / 2)) > BOUND.radius + 0.01) bad.push("a falling flake wider than its bound");
    const area = small.reduce((sum, d) => sum + Math.PI * (d.w / 2) * (d.w / 2), 0) / (1440 * 820);
    if (area > BOUND.coverage) bad.push(`flakes cover ${(area * 100).toFixed(3)} per cent of the viewport`);
    if (Math.max(...heroes.map((d) => d.a)) > BOUND.heroAlpha + 1e-6) bad.push("a crystal above its alpha bound");
    if (dots.some((d) => d.x < -40 || d.x > 1440 + 40 || d.y < -80 || d.y > 820 + 40)) bad.push("a flake left the scene");
    return bad;
  },
  pace(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    W.send({ t: "run", on: true });
    W.frames(600, 1000 / 60);
    const s = W.stats(), fps = s.frames / 10;
    if (fps > BOUND.fps) bad.push(`${fps.toFixed(1)} frames a second on a 60 Hz display`);
    if (fps < 25) bad.push(`only ${fps.toFixed(1)} frames a second on a 60 Hz display`);
    const V = world(src);
    V.init(1440, 820);
    V.send({ t: "run", on: true });
    V.frames(4);
    const { dot } = V.sprites(), before = V.main.ctx.draws.filter((d) => d.img === dot).map((d) => [d.x + d.w / 2, d.y + d.h / 2, d.w]);
    V.tick(5000);
    const after = V.main.ctx.draws.filter((d) => d.img === dot).map((d) => [d.x + d.w / 2, d.y + d.h / 2, d.w]);
    let far = 0;
    for (let i = 0; i < Math.min(before.length, after.length); i++) if (before[i][2] === after[i][2] && after[i][1] - before[i][1] > BOUND.dtPx + 0.5) far++;
    if (far > before.length * 0.2) bad.push(`${far} flakes jumped more than ${BOUND.dtPx} px after a five second gap`);
    return bad;
  },
  occlusion(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    W.send({ t: "ledges", y: 0, list: [pane(1, 200, 200, 1000, 500, 18)] });
    W.send({ t: "run", on: true });
    const { dot } = W.sprites();
    let inside = 0, dim = 0, full = 0;
    const s0 = W.stats(), levels = s0.level;
    for (let f = 0; f < 200; f++) {
      W.tick(33.4);
      for (const d of W.main.ctx.draws) {
        if (d.img !== dot || d.w > 2 * BOUND.radius + 0.01) continue;
        const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
        if (cx < 230 || cx > 1170 || cy < 230 || cy > 670) continue;
        inside++;
        if (levels.some((l) => Math.abs(d.a - l * 0.55) < 1e-4)) dim++;
        else if (levels.some((l) => Math.abs(d.a - l) < 1e-4)) full++;
      }
    }
    const s = W.stats();
    if (!inside) bad.push("no flake was drawn in front of the pane");
    if (full) bad.push(`${full} flakes were drawn at full strength over the pane`);
    if (dim !== inside - full) bad.push("a flake over the pane has an alpha that is neither rule's");
    if (!s.culled) bad.push("no far flake was held behind the pane");
    const far = s.n - s.near, cut = levels.filter((_, b) => s.start[b + 1] <= far).map((l) => l * 0.55);
    let farDrawn = 0;
    for (const d of W.main.ctx.draws) {
      if (d.img !== dot || d.w > 2 * BOUND.radius + 0.01) continue;
      const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
      if (cx > 230 && cx < 1170 && cy > 230 && cy < 670 && cut.some((l) => Math.abs(d.a - l) < 1e-4)) farDrawn++;
    }
    if (farDrawn) bad.push(`${farDrawn} far flakes were drawn inside the pane`);
    return bad;
  },
  landing(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    const off = W.cap();
    W.send({ t: "ledges", y: 0, list: [{ ...pane(1, 0, 400, 1440, 300, 18), cap: off }, pane(2, 0, 5000, 1440, 300, 18)] });
    W.send({ t: "run", on: true });
    W.frames(3000, 33.4);
    const s = W.stats(), top = s.caps.find((c) => c.id === 1), below = s.caps.find((c) => c.id === 2);
    if (!s.landed) bad.push("nothing landed on a ledge across the whole width");
    if (top.over) bad.push(`${top.over} cells stand above the cap's own limit`);
    if (top.hi > BOUND.capMax) bad.push(`a cap ${top.hi.toFixed(2)} px high`);
    if (below.on) bad.push("a ledge below the viewport is treated as on screen");
    const crossings = s.n * (100 * 30) / (820 / 30);
    if (s.landed > crossings * 0.02) bad.push(`${s.landed} landings in 100 s is more than a share of the flakes that crossed`);
    if (off.ctx.fills < 1) bad.push("the cap was never drawn");
    return bad;
  },
  shape(src) {
    const bad = [];
    for (const [w, h, r] of [[1000, 400, 18], [230, 36, 10], [60, 30, 15], [150, 70, 12], [1440, 600, 0], [300, 120, 28], [700, 44, 22]]) {
      const W = world(src);
      W.init(1440, 820);
      const off = W.cap(), it = { ...pane(1, 100, 300, w, h, r), cap: off };
      W.send({ t: "ledges", y: 0, list: [it] });
      W.send({ t: "freeze", on: true, fill: 1 });
      const s = W.stats(), cap = s.caps[0];
      const top = Math.max(3.5, Math.min(9, w / 28)) * (h < 80 ? 0.6 : 1);
      if (cap.top > top * 1.28 + 0.01 || cap.top < top * 0.99) bad.push(`${w}x${h}: the cap peaks at ${cap.top.toFixed(2)} for a height of ${top.toFixed(2)}`);
      if (cap.over) bad.push(`${w}x${h}: a full cap exceeds its limit`);
      if (cap.px[0] !== w * 2 || cap.px[1] !== it.ch * 2) bad.push(`${w}x${h}: a canvas of ${cap.px.join("x")}`);
      const pts = [...off.ctx.pts, ...off.ctx.paths.flatMap((p) => p.pts)];
      if (pts.length < 8) bad.push(`${w}x${h}: the cap has no outline`);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      if (Math.min(...xs) < -0.01 || Math.max(...xs) > w + 0.01) bad.push(`${w}x${h}: the outline runs from ${Math.min(...xs).toFixed(2)} to ${Math.max(...xs).toFixed(2)}, outside its ${w} px canvas`);
      if (Math.min(...ys) < -0.01 || Math.max(...ys) > it.ch + 0.01) bad.push(`${w}x${h}: the outline runs from ${Math.min(...ys).toFixed(2)} to ${Math.max(...ys).toFixed(2)}, outside its ${it.ch} px canvas`);
      const crest = Math.min(...ys);
      if (PAD_TOP - crest > top * 1.28 + 0.6) bad.push(`${w}x${h}: the crest stands ${(PAD_TOP - crest).toFixed(2)} px over the pane`);
      const ends = off.ctx.paths[off.ctx.paths.length - 1].pts;
      const first = ends[0], firstRise = (PAD_TOP + r * (1 - Math.cos(DRAPE))) - first[1];
      if (firstRise > 1.4) bad.push(`${w}x${h}: the cap starts ${firstRise.toFixed(2)} px thick at its end`);
    }
    return bad;
  },
  sill(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    const off = W.cap();
    W.send({ t: "ledges", y: 0, list: [{ id: 9, kind: "sill", fixed: true, x: 0, y: 818, w: 1440, h: 30, r: 0, cw: 1440, ch: 30, cap: off }] });
    W.send({ t: "freeze", on: true, fill: 1 });
    const pts = off.ctx.paths[off.ctx.paths.length - 1].pts, ys = pts.map((p) => p[1]);
    const mid = pts[Math.floor(pts.length / 4)], edge = pts[0];
    if (Math.min(...ys) < 0) bad.push("the sill leaves its canvas");
    if (SILL_TOP - edge[1] < 15) bad.push(`the corner mound is ${(SILL_TOP - edge[1]).toFixed(1)} px`);
    if (SILL_TOP - mid[1] > 8) bad.push(`the middle of the sill is ${(SILL_TOP - mid[1]).toFixed(1)} px`);
    return bad;
  },
  governor(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820, { govern: true });
    W.send({ t: "run", on: true });
    const n0 = W.stats().n;
    W.frames(95, 60);
    const n1 = W.stats().n;
    if (n1 !== Math.max(48, n0 >> 1)) bad.push(`after a slow window ${n1} flakes, expected half of ${n0}`);
    W.frames(95, 60);
    const s = W.stats();
    if (!s.stopped || s.running) bad.push("a second slow window did not stop the scene");
    if (!W.posted.some((m) => m.t === "stop" && m.why === "slow")) bad.push("the page was not told the scene stopped");
    W.send({ t: "run", on: true });
    if (W.stats().running) bad.push("a stopped scene started again without a fresh request");
    W.send({ t: "run", on: true, fresh: true });
    if (!W.stats().running) bad.push("a fresh request did not restart it");
    const P = world(src);
    P.init(1440, 820, { govern: true });
    P.send({ t: "run", on: true });
    const p0 = P.stats().n;
    for (let i = 0; i < 200; i++) P.tick(i % 2 ? 300 : 16.7);
    if (P.stats().n !== p0 || P.stats().stopped) bad.push("pauses were counted as slow frames");
    const G = world(src);
    G.init(1440, 820, { govern: false });
    G.send({ t: "run", on: true });
    G.frames(300, 60);
    if (G.stats().stopped || G.stats().n !== p0) bad.push("the governor ran with its switch off");
    return bad;
  },
  still(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820, { still: true });
    const off = W.cap();
    W.send({ t: "ledges", y: 0, list: [{ ...pane(1, 100, 300, 600, 300, 18), cap: off }] });
    W.send({ t: "run", on: true, still: true });
    W.frames(30);
    const s = W.stats();
    if (s.running || s.frames) bad.push(`a still scene ran ${s.frames} frames`);
    if (!off.ctx.fills) bad.push("a still scene drew no cap");
    if (!W.posted.some((m) => m.t === "live")) bad.push("a still scene never said it was ready");
    if (W.main.ctx.draws.length) bad.push("a still scene drew flakes");
    return bad;
  },
  limits(src) {
    const bad = [];
    const W = world(src);
    W.send({ t: "size", w: 100, h: 100 });
    W.send({ t: "run", on: true });
    W.send({ t: "ledges", list: [] });
    W.send({ t: "nonsense" });
    if (W.posted.length) bad.push("a message before init was answered");
    W.init(1440, 820);
    const list = [];
    for (let i = 0; i < 140; i++) list.push(pane(i + 1, 10 * i, 100 + i, 80, 40, 6));
    W.send({ t: "ledges", y: 0, list });
    const s = W.stats();
    if (s.caps.length > BOUND.ledges) bad.push(`${s.caps.length} ledges kept`);
    W.send({ t: "ledges", y: 0, list: list.slice(0, 3) });
    if (W.stats().caps.length !== 3) bad.push("ledges that left the page were kept");
    return bad;
  },
  deterministic(src) {
    const bad = [];
    const run = (seed) => {
      const W = world(src);
      W.init(1440, 820, { seed });
      W.send({ t: "ledges", y: 0, list: [pane(1, 100, 300, 600, 300, 18)] });
      W.send({ t: "run", on: true });
      W.frames(120, 33.4);
      return W.main.ctx.draws.map((d) => d.x.toFixed(3) + "," + d.y.toFixed(3)).join(";");
    };
    if (run(7) !== run(7)) bad.push("the same seed drew two different scenes");
    if (run(7) === run(8)) bad.push("two seeds drew the same scene");
    return bad;
  },
  scroll(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    W.send({ t: "ledges", y: 0, list: [pane(1, 100, 1500, 600, 300, 18), pane(2, 100, 300, 600, 300, 18, { fixed: true })] });
    let s = W.stats();
    if (s.caps.find((c) => c.id === 1).on || !s.caps.find((c) => c.id === 2).on) bad.push("a ledge below the fold counts as on screen before any scroll");
    W.send({ t: "scroll", y: 1000 });
    s = W.stats();
    if (!s.caps.find((c) => c.id === 1).on) bad.push("a scroll did not bring a document ledge on screen");
    if (!s.caps.find((c) => c.id === 2).on) bad.push("a scroll moved a fixed ledge");
    return bad;
  },
  wake(src) {
    const bad = [];
    const pull = (move) => {
      const W = world(src);
      W.init(1440, 820);
      W.send({ t: "run", on: true });
      W.frames(4, 33.4);
      const { dot } = W.sprites();
      for (let f = 0; f < 30; f++) {
        if (move) W.send({ t: "ptr", x: 300 + f * 12, y: 400 });
        W.tick(33.4);
      }
      return W.main.ctx.draws.filter((d) => d.img === dot).map((d) => d.x + d.w / 2);
    };
    const calm = pull(false), stirred = pull(true);
    let shifted = 0, back = 0;
    for (let i = 0; i < calm.length; i++) { if (stirred[i] - calm[i] > 1.5) shifted++; if (stirred[i] - calm[i] < -1.5) back++; }
    if (shifted < 3) bad.push(`a mouse moving right carried ${shifted} flakes with it`);
    if (back > shifted) bad.push("flakes moved against the mouse");
    if (shifted > calm.length * 0.6) bad.push(`a mouse stirred ${shifted} of ${calm.length} flakes, not only those near it`);
    return bad;
  },
  gust(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    W.send({ t: "ledges", y: 0, list: [pane(1, 100, 300, 1200, 300, 18)] });
    W.send({ t: "run", on: true });
    let peak = 0, low = Infinity;
    for (let f = 0; f < 4200; f++) {
      W.tick(33.4);
      if (f % 15 === 0) { const s = W.stats(); peak = Math.max(peak, Math.abs(s.wind)); low = Math.min(low, s.caps[0].hi); if (s.caps[0].over) bad.push("a cap above its limit in a gust"); }
    }
    const s = W.stats();
    if (peak < 34) bad.push(`the wind never rose past ${peak.toFixed(1)} px a second in 140 s`);
    if (peak > 100) bad.push(`a gust of ${peak.toFixed(1)} px a second`);
    if (!s.shed) bad.push("a gust took no snow off the ledge");
    if (s.drifts > 96) bad.push(`${s.drifts} drifting grains`);
    if (!(low > 0)) bad.push("a gust emptied the cap");
    return bad;
  },
  glint(src) {
    const bad = [];
    const W = world(src);
    W.init(1440, 820);
    W.send({ t: "ledges", y: 0, list: [pane(1, 100, 300, 1200, 300, 18), pane(2, 100, 20, 600, 40, 10, { fixed: true })] });
    W.send({ t: "run", on: true });
    const { glint } = W.sprites();
    let seen = 0, most = 0;
    for (let f = 0; f < 600; f++) {
      W.tick(33.4);
      const g = W.main.ctx.draws.filter((d) => d.img === glint);
      most = Math.max(most, g.length);
      for (const d of g) {
        seen++;
        const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
        if (d.a > 0.9 + 1e-6) bad.push("a glint above its alpha bound");
        if (cx < 96 || cx > 1304 || cy < 300 - 12 || cy > 300 + 8) { bad.push(`a glint at ${cx.toFixed(0)},${cy.toFixed(0)}, off the page ledge`); break; }
      }
      if (bad.length) break;
    }
    if (!seen) bad.push("no glint in twenty seconds");
    if (most > 20) bad.push(`${most} glints at once`);
    return bad;
  },
  frameLoop(src) {
    const bad = [];
    const from = src.indexOf("  function frame(now) {"), to = src.indexOf("  function settle() {");
    if (from < 0 || to < from) return ["the frame function was not found"];
    const body = src.slice(from, to);
    for (const [re, what] of [[/\bnew\s+[A-Z]/, "a constructor"], [/=>/, "a closure"], [/\.(map|filter|slice|concat|push|forEach)\(/, "an array method"], [/`/, "a template string"], [/=\s*\[/, "an array literal"]]) if (re.test(body)) bad.push(`the frame loop holds ${what}`);
    if ((body.match(/postMessage/g) || []).length !== 1) bad.push("the frame loop posts more than its one ready message");
    return bad;
  },
};

for (const [name, run] of Object.entries(CHECKS)) eq(run(SOURCE), [], `the engine passes ${name}`);

const swap = (src, a, b) => {
  const parts = src.split(a);
  assert.equal(parts.length, 2, `a planted build's anchor must occur exactly once: ${a.slice(0, 60)}`);
  return parts.join(b);
};
const PLANTS = [
  ["no cap on the frame rate", "pace", (s) => swap(s, "    if (lastDraw >= 0 && now - lastDraw < L.FRAME_MS - L.FRAME_SLACK_MS) { skipped++; return; }\n", "")],
  ["a step as long as the gap", "pace", (s) => swap(s, "Math.min(L.MAX_DT, (now - lastDraw) / 1000)", "((now - lastDraw) / 1000)")],
  ["a deposit past the cap's limit", "landing", (s) => swap(swap(s, "const add = Math.min(room, L.DEPOSIT * d[i] * 0.5);", "const add = 4;"), "      if (room <= 0.05 || hash(i * 7919 + lands++) > L.LAND) return false;\n", "")],
  ["every crossing lands", "landing", (s) => swap(s, " || hash(i * 7919 + lands++) > L.LAND", "")],
  ["far flakes drawn over a pane", "occlusion", (s) => swap(s, "if (over) { if (i < far) culled++; continue; }", "if (over && i >= far) continue;")],
  ["near flakes at full strength over a pane", "occlusion", (s) => swap(s, "OVER_PANE: 0.55", "OVER_PANE: 1")],
  ["a governor that never stops the scene", "governor", (s) => swap(s, "if (strikes >= L.STRIKES) {", "if (strikes >= 99) {")],
  ["a governor that counts pauses", "governor", (s) => swap(s, "if (!governed || gap > L.PAUSE_MS) { sum = 0; cnt = 0; return; }", "if (!governed) { sum = 0; cnt = 0; return; }")],
  ["a governor with no switch", "governor", (s) => swap(s, "if (!governed || gap > L.PAUSE_MS)", "if (gap > L.PAUSE_MS)")],
  ["a still scene that animates", "still", (s) => swap(s, "!stopped && !still && !frozen", "!stopped && !frozen")],
  ["no ceiling on the flake count", "density", (s) => swap(s, "Math.max(L.MIN, Math.min(L.MAX, Math.round((w * h) / L.AREA_PER_FLAKE)))", "Math.max(L.MIN, Math.round((w * h) / 900))")],
  ["a cap as thick at its ends as in the middle", "shape", (s) => swap(s, "(L.CAP_END + (top - L.CAP_END) * rise) * bulge", "top * bulge")],
  ["a full cap on a small control", "shape", (s) => swap(s, "(g.ht < L.CAP_SMALL_H ? L.CAP_SMALL : 1)", "1")],
  ["no limit on ledges", "limits", (s) => swap(s, "if (ledges.size >= L.LEDGES && !ledges.has(it.id)) continue;", "")],
  ["ledges kept after they leave", "limits", (s) => swap(s, "for (const id of [...ledges.keys()]) if (!seen.has(id)) ledges.delete(id);", "")],
  ["a flake brighter than its bound", "bounds", (s) => swap(s, "A_NEAR: 0.62", "A_NEAR: 0.95")],
  ["an allocation in the frame loop", "frameLoop", (s) => swap(s, "    ctx.clearRect(0, 0, W, H);\n    culled = 0;\n", "    ctx.clearRect(0, 0, W, H);\n    culled = [].length;\n    const spare = [W, H];\n")],
  ["a clock for a seed", "deterministic", (s) => swap(s, "state = (Number(m.seed) | 0) || 1;", "state = (Math.random() * 4294967296) | 0;")],
  ["a scroll that moves fixed ledges", "scroll", (s) => swap(s, "g.vy = g.fixed ? g.y : g.y - scrollY;", "g.vy = g.y - scrollY;")],
  ["a mouse that stirs the whole sky", "wake", (s) => swap(s, "if (q < r2) {", "if (q < r2 * 400) {")],
  ["a gust that sheds nothing", "gust", (s) => swap(s, "const lose = gust ? Math.min(0.5, L.ERODE * dt * (Math.abs(wind) / L.GUST_SHED)) : 0;", "const lose = 0;")],
  ["glints on the chrome", "glint", (s) => swap(s, 'if (!g || g.fixed || g.kind === "sill") continue;', 'if (!g || g.kind === "sill") continue;')],
  ["a sill as high in the middle as at the corners", "sill", (s) => swap(s, "g.max[c] = top + (L.SILL_CORNER - top) * corner;", "g.max[c] = L.SILL_CORNER;")],
];
for (const [name, check, plant] of PLANTS) {
  const out = CHECKS[check](plant(SOURCE));
  if (process.env.SNOW_SHOW) console.log(`  ${name} -> ${out.slice(0, 2).join(" | ")}`);
  ok(out.length > 0, `PLANTED: ${name} fails the ${check} check`);
}

{
  ok(/^\(\(\) => \{\n  "use strict";/.test(SOURCE) && /^\(\(\) => \{\n  "use strict";/.test(BOOT), "both scripts are strict and declare nothing at the top level");
  for (const [name, src] of [["worker", SOURCE], ["boot", BOOT]]) {
    ok(!/#[0-9a-fA-F]{3,8}\b/.test(src) && !/rgba?\(\s*\d/.test(src), `the ${name} script holds no colour value: every ink is read from the page's tokens`);
    ok(!/localStorage|sessionStorage|indexedDB/.test(src), `the ${name} script keeps nothing in browser storage`);
    ok(!/\bfetch\(|XMLHttpRequest|WebSocket|importScripts/.test(src), `the ${name} script makes no request`);
  }
  ok(/prefers-reduced-motion: reduce/.test(BOOT) && /prefers-reduced-transparency: reduce/.test(BOOT) && /prefers-contrast: more/.test(BOOT) && /forced-colors: active/.test(BOOT), "the boot script reads the four preferences that quiet the scene");
  ok(/fx_snow=/.test(BOOT) && /Path=\/flows/.test(BOOT), "the reader's choice is a first-party cookie on the Flows path");
  ok(/pointerType === "mouse"/.test(BOOT), "only a mouse stirs the flakes");
  ok(/\{ passive: true \}/.test(BOOT), "scroll and pointer listeners are passive");
}

console.log(`✓ flows-snow: ${checks} assertions — the snow engine in a bare context: flake counts by viewport, the bounds on alpha, size and coverage, thirty frames a second with a clamped step, far flakes held behind panes and near ones dimmed over them, landings that never lift a cap past its limit, cap and sill outlines inside their canvases for seven pane shapes, the governor, the still scene, message limits, a seeded scene, scroll, the mouse's wake, gusts that shed snow, glints, an allocation-free frame loop, and ${PLANTS.length} planted wrong builds that each fail (${Date.now() - started} ms)`);
