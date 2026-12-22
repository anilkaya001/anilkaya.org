import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export const PEN = Object.freeze({
  start: 138,
  length: 45,
  turns: Object.freeze([
    Object.freeze({ by: 222, at: 9.4, spread: 4.6 }),
    Object.freeze({ by: -184, at: 20.4, spread: 1.55 }),
    Object.freeze({ by: 220, at: 33, spread: 6 }),
  ]),
});
export const BOX = 24;
export const TALL = 18;
export const KNOTS = 11;
export const SHEETS = Object.freeze(["assets/css/base.css", "assets/css/flows-lux.css", "assets/css/site.css"]);
export const FAVICON = "assets/img/favicon.svg";

const STEPS = 4096;
const RAD = Math.PI / 180;

const density = (z) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

export function trace(pen = PEN, steps = STEPS) {
  const ds = pen.length / steps, start = pen.turns.map((t) => tail(-t.at / t.spread));
  const x = new Float64Array(steps + 1), y = new Float64Array(steps + 1), h = new Float64Array(steps + 1);
  const turned = Float64Array.from(start);
  const heading = () => (pen.start + pen.turns.reduce((sum, t, i) => sum + t.by * turned[i], 0)) * RAD;
  h[0] = heading();
  for (let i = 1; i <= steps; i++) {
    const s = (i - 0.5) * ds;
    for (let k = 0; k < turned.length; k++) turned[k] += (density((s - pen.turns[k].at) / pen.turns[k].spread) * ds) / pen.turns[k].spread;
    h[i] = heading();
    const mid = 0.5 * (h[i - 1] + h[i]);
    x[i] = x[i - 1] + ds * Math.cos(mid);
    y[i] = y[i - 1] - ds * Math.sin(mid);
  }
  return { x, y, h };
}

function tail(z) {
  let sum = 0;
  const lo = -9, n = 2000, d = (z - lo) / n;
  if (z <= lo) return 0;
  for (let i = 0; i < n; i++) sum += density(lo + (i + 0.5) * d) * d;
  return sum;
}

export function placed(pen = PEN) {
  const t = trace(pen);
  const minX = Math.min(...t.x), maxX = Math.max(...t.x), minY = Math.min(...t.y), maxY = Math.max(...t.y);
  const k = TALL / (maxY - minY);
  const at = (i) => [BOX / 2 + (t.x[i] - (minX + maxX) / 2) * k, BOX / 2 + (t.y[i] - (minY + maxY) / 2) * k];
  return { at, heading: (i) => t.h[i], steps: t.x.length - 1, unit: (pen.length / (t.x.length - 1)) * k };
}

const cut = (v) => String(Number(v.toFixed(2)));

export function markPath(pen = PEN, knots = KNOTS) {
  const p = placed(pen), out = [];
  for (let j = 0; j < knots; j++) {
    const a = Math.round((p.steps * j) / knots), b = Math.round((p.steps * (j + 1)) / knots);
    const [x0, y0] = p.at(a), [x1, y1] = p.at(b), ha = p.heading(a), hb = p.heading(b);
    const arc = (b - a) * p.unit, turn = Math.abs(hb - ha), reach = turn > 1e-3 ? ((arc / turn) * 4 * Math.tan(turn / 4)) / 3 : arc / 3;
    if (j === 0) out.push(`M${cut(x0)} ${cut(y0)}C`);
    out.push(`${j ? " " : ""}${cut(x0 + reach * Math.cos(ha))} ${cut(y0 - reach * Math.sin(ha))} ${cut(x1 - reach * Math.cos(hb))} ${cut(y1 + reach * Math.sin(hb))} ${cut(x1)} ${cut(y1)}`);
  }
  return out.join("");
}

const STROKE = "fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round'";

export function markUri() {
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${BOX} ${BOX}'%3E%3Cpath ${STROKE} d='${markPath()}'/%3E%3C/svg%3E")`;
}

export function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 20 20" role="img" aria-label="Anıl Kaya">
  <style>path{fill:none;stroke:#101218;stroke-width:2.5;stroke-linecap:round}@media (prefers-color-scheme:dark){path{stroke:#fff}}</style>
  <path d="${markPath()}"/>
</svg>
`;
}

export function run(count = 9, size = 0.7) {
  const p = placed(), out = [];
  for (let j = 0; j < count; j++) {
    const [x, y] = p.at(Math.round((p.steps * j) / (count - 1)));
    out.push([(x / BOX - size / 2) / (1 - size), (y / BOX - size / 2) / (1 - size)].map((v) => Math.round(v * 100)));
  }
  return out;
}

const HELD = /--eps:\s*url\("[^"]*"\)/g;

export function written(root = ROOT) {
  const out = new Map([[FAVICON, faviconSvg()]]);
  for (const file of SHEETS) {
    const at = path.join(root, file);
    if (!existsSync(at)) continue;
    const text = readFileSync(at, "utf8");
    if (text.match(HELD)) out.set(file, text.replace(HELD, () => `--eps: ${markUri()}`));
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stale = [];
  for (const [file, text] of written()) {
    const at = path.join(ROOT, file);
    if (existsSync(at) && readFileSync(at, "utf8") === text) continue;
    stale.push(file);
    if (!process.argv.includes("--check")) writeFileSync(at, text);
  }
  if (process.argv.includes("--check") && stale.length) { console.error("build-mark: stale " + stale.join(", ") + "; run node scripts/build-mark.mjs"); process.exit(1); }
  console.log(stale.length ? "build-mark: wrote " + stale.join(", ") : "build-mark: every file carries the mark as stated");
}
