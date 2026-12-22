import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BOX, FAVICON, PEN, SHEETS, TALL, faviconSvg, markPath, markUri, run, written } from "../scripts/build-mark.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (x, m) => { assert.ok(x, m); checks++; };

const cdf = (z) => {
  if (z < -8) return 0;
  if (z > 8) return 1;
  let term = z, sum = z;
  for (let k = 1; k < 200 && Math.abs(term) > 1e-17; k++) { term *= -(z * z) / (2 * k); const add = term / (2 * k + 1); sum += add; }
  return 0.5 + sum / Math.sqrt(2 * Math.PI);
};
const heading = (pen, s) => ((pen.start + pen.turns.reduce((a, t) => a + t.by * cdf((s - t.at) / t.spread), 0)) * Math.PI) / 180;
const oracle = (pen, n = 3000) => {
  const d = pen.length / n, out = [[0, 0]];
  for (let i = 0; i < n; i++) {
    const a = heading(pen, i * d), m = heading(pen, (i + 0.5) * d), b = heading(pen, (i + 1) * d), [x, y] = out[i];
    out.push([x + (d * (Math.cos(a) + 4 * Math.cos(m) + Math.cos(b))) / 6, y - (d * (Math.sin(a) + 4 * Math.sin(m) + Math.sin(b))) / 6]);
  }
  const xs = out.map((p) => p[0]), ys = out.map((p) => p[1]), lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)], k = TALL / (hi[1] - lo[1]);
  return { k, pts: out.map(([x, y]) => [BOX / 2 + (x - (lo[0] + hi[0]) / 2) * k, BOX / 2 + (y - (lo[1] + hi[1]) / 2) * k]) };
};
const sampled = (d) => {
  const v = d.replace("M", "").replace("C", " ").trim().split(/\s+/).map(Number), out = [];
  assert.ok(v.length % 6 === 2 && v.every(Number.isFinite), "a path of one move and whole cubics");
  for (let i = 2, p = v.slice(0, 2); i < v.length; i += 6) {
    const q = v.slice(i, i + 6);
    for (let j = 0; j <= 96; j++) { const u = j / 96, w = 1 - u; out.push([0, 1].map((c) => w ** 3 * p[c] + 3 * w * w * u * q[c] + 3 * w * u * u * q[2 + c] + u ** 3 * q[4 + c])); }
    p = q.slice(4);
  }
  return out;
};
const furthest = (a, b) => Math.max(...a.map(([x, y]) => Math.sqrt(Math.min(...b.map(([u, w]) => (x - u) ** 2 + (y - w) ** 2)))));

const judge = (pen, d) => {
  const true_ = oracle(pen), path_ = sampled(d), problems = [];
  if (furthest(path_, true_.pts) > 0.045 || furthest(true_.pts.filter((_, i) => i % 6 === 0), path_) > 0.06) problems.push("the path leaves its curve");
  const n = 1200, h = Array.from({ length: n + 1 }, (_, i) => heading(pen, (pen.length * i) / n)), bend = h.slice(1).map((v, i) => (v - h[i]) / ((pen.length * true_.k) / n));
  const signs = bend.map((b) => (Math.abs(b) < 0.02 ? 0 : Math.sign(b))).filter(Boolean).filter((s, i, a) => s !== a[i - 1]);
  if (signs.join() !== "1,-1,1") problems.push("not two bowls and one waist: " + signs.join());
  const tight = 1 / Math.max(...bend.map(Math.abs));
  if (tight < 1.05) problems.push("a bend tighter than its own stroke: radius " + tight.toFixed(2));
  const xs = true_.pts.map((p) => p[0]), left = (from, to) => Math.min(...true_.pts.slice(Math.round(from * 3000), Math.round(to * 3000)).map((p) => p[0]));
  if (left(0.45, 1) >= left(0, 0.45)) problems.push("the lower bowl does not stand under the upper one");
  if (true_.pts.at(-1)[0] !== Math.max(...xs)) problems.push("the last stroke does not reach furthest");
  return problems;
};

assert.deepEqual(judge(PEN, markPath()), []);
checks += 5;
const spots = run();
ok(spots.length === 9 && spots.every((p) => p.every(Number.isInteger)), "nine places for the light");

const held = (text) => [...text.matchAll(/--eps:\s*(url\("[^"]*"\))/g)].map((m) => m[1]);
const sheets = SHEETS.filter((f) => existsSync(path.join(ROOT, f)) && held(readFileSync(path.join(ROOT, f), "utf8")).length);
ok(sheets.length >= 1 && !held(readFileSync(path.join(ROOT, "assets/css/flows-lux.css"), "utf8")).length, "the mark is stated once for the pages that share base.css");
for (const f of sheets) { const h = held(readFileSync(path.join(ROOT, f), "utf8")); ok(h.length === 1 && h[0] === markUri(), f + " carries the mark as stated"); }
const lux = readFileSync(path.join(ROOT, "assets/css/flows-lux.css"), "utf8"), frames = lux.match(/@keyframes lx-eps \{([\s\S]*?)\n\}/)[1];
spots.forEach(([x, y]) => ok(frames.includes(`background-position: ${x}% ${y}%`), `the light passes ${x}% ${y}% of the stroke`));
const icon = readFileSync(path.join(ROOT, FAVICON), "utf8");
ok(icon === faviconSvg() && icon.includes(markPath()) && !/<(rect|text|circle|image)\b/.test(icon), "the favicon is the curve alone, no box and no font");
ok(/stroke:#101218/.test(icon) && /prefers-color-scheme:dark\)\{path\{stroke:#fff/.test(icon), "and it is dark on a light tab strip, light on a dark one");
ok([...written().entries()].every(([f, text]) => text === readFileSync(path.join(ROOT, f), "utf8")), "nothing is stale");
const own = lux.split("\n").filter((l) => /^\.flows-body\[data-lux="1"\] :is\(#fxSideBtn, \.fx-mark/.test(l) && !l.includes("::before"));
ok(own.length === 1 && /background: none; box-shadow: none;/.test(own[0]), "the bar's button draws no tile");

const wrong = [
  ["a waist with a corner", { ...PEN, turns: [PEN.turns[0], { ...PEN.turns[1], spread: 0.5 }, PEN.turns[2]] }],
  ["a waist that turns the other way", { ...PEN, turns: [PEN.turns[0], { ...PEN.turns[1], by: 184 }, PEN.turns[2]] }],
  ["a letter that leans back", { ...PEN, turns: [PEN.turns[0], { ...PEN.turns[1], by: -140 }, PEN.turns[2]] }],
  ["a tail that curls in", { ...PEN, length: 60 }],
];
for (const [name, pen] of wrong) ok(judge(pen, markPath(pen)).length > 0, "planted and caught: " + name);
ok(judge(PEN, markPath(PEN, 5)).length > 0, "planted and caught: too few pieces");
ok(judge(PEN, markPath(wrong[2][1])).length > 0, "planted and caught: the path of another pen");
console.log(`✓ mark: ${checks} checks. An ε whose pen turns by three normal curves, one path in ${sheets.length === 1 ? "one sheet" : sheets.length + " sheets"} and the favicon, no box; 6 planted wrong builds caught`);
