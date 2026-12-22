import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bootLux } from "./lib/lux-boot.mjs";
import { HERO_MIN, SCALE } from "./lib/lux-audit.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const PREFIX = '.flows-body[data-lux="1"]';
const SHEETS = fs.readdirSync(path.join(ROOT, "assets/css")).filter((f) => /^flows-lux(?:-[a-z0-9]+)?\.css$/.test(f) && f !== "flows-lux-glass.css").sort();
const CORE = read("assets/css/flows-lux.css");
const tokenBlock = (css) => { const at = css.indexOf(PREFIX + " {"), end = css.indexOf("\n}", at); return { at, end, text: css.slice(at, end) }; };
const tokensOf = (css) => new Map([...tokenBlock(css).text.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]));
const TOKENS = tokensOf(CORE);

const rgba = (v) => {
  const x = /^#([0-9a-f]{6})$/i.exec(v);
  if (x) return [0, 2, 4].map((i) => parseInt(x[1].slice(i, i + 2), 16)).concat(1);
  const m = /^rgba?\(([^)]+)\)$/.exec(v);
  return m ? m[1].split(/[\s,/]+/).filter(Boolean).map(Number).concat(1).slice(0, 4) : null;
};
const colour = (name, tokens = TOKENS, depth = 0) => {
  const v = tokens.get(name);
  const ref = /^var\((--[\w-]+)\)$/.exec(v || "");
  return ref && depth < 6 ? colour(ref[1], tokens, depth + 1) : v ? rgba(v) : null;
};
const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
const light = (c) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export function tokenFaults(css) {
  const bad = [], tokens = tokensOf(css), at = (n) => colour(n, tokens);
  const base = at("--lx-void"), grounds = { void: base, pane: over(at("--lx-pane"), base), raised: over(at("--lx-pane-2"), base) };
  for (const ink of ["--label-1", "--label-2", "--label-3", "--white", "--ice", "--up", "--down", "--warn", "--s-blue", "--s-orange", "--s-purple", "--s-teal", "--s-yellow", "--s-gray", "--g-long-ink", "--g-short-ink", "--lvl-flip", "--lvl-call", "--lvl-put", "--lvl-pain"]) {
    const c = at(ink);
    if (!c) { bad.push(ink + " is not a colour"); continue; }
    for (const [name, g] of Object.entries(grounds)) if (contrast(over(c, g), g) < 4.5) bad.push(`${ink} on the ${name} reads at ${contrast(over(c, g), g).toFixed(2)}:1`);
  }
  const plain = at("--label-1"), quiet = at("--label-2"), faint = at("--label-3"), L = (c) => light(over(c, grounds.pane));
  if (!(L(plain) > 1.4 * L(quiet) && L(quiet) > 1.3 * L(faint))) bad.push("the three inks are not three steps");
  for (const [k, v] of tokens) {
    if (!/^--(?:lx-f|d2-h|d2-stamp|d2-r[ow]|t-)/.test(k)) continue;
    const m = /(\d*\.?\d+)px/.exec(v), w = /^\s*(\d{3})\s/.exec(v);
    if (m && !SCALE.includes(Number(m[1])) && Number(m[1]) < HERO_MIN) bad.push(`${k} is ${m[1]}px, off the scale`);
    if (w && ![400, 450, 500].includes(Number(w[1]))) bad.push(`${k} is weight ${w[1]}`);
  }
  for (const [k, r] of [["--lx-r", 14], ["--lx-r-ctl", 8], ["--lx-r-cell", 6]]) if (Math.abs(parseFloat(tokens.get(k)) - 1.3 * r) > 1e-9) bad.push(`${k} is ${tokens.get(k)}, not the corner box of ${r}px`);
  return bad;
}

const LENGTH = /(\d*\.?\d+)px/;
export function scan(css, core = false) {
  const out = { colour: [], size: [], radius: [], important: [], comment: [] };
  const { at, end } = core ? tokenBlock(css) : { at: -1, end: -1 };
  const body = core ? css.slice(0, at) + css.slice(at, end).replace(/[^\n]/g, " ") + css.slice(end) : css;
  if (/\/\*/.test(body)) out.comment.push("a comment");
  body.split("\n").forEach((line, i) => {
    const say = (what) => `${i + 1}: ${what}`;
    if (core && line.startsWith(":root:has(")) return;
    for (const m of line.replace(/url\([^)]*\)/g, "").matchAll(/#[0-9a-f]{3,8}\b(?![\w-]*[^;{}]*\{)|\b(?:rgb|hsl|lab|lch|oklab|oklch)a?\([^)]*\)/gi)) out.colour.push(say(m[0]));
    for (const m of line.matchAll(/(?:^|[;{\s])(font|font-size):\s*([^;}]+)/g)) {
      const px = LENGTH.exec(m[2]);
      if (px && !/clamp|min\(|max\(|calc/.test(m[2]) && !SCALE.includes(Number(px[1])) && Number(px[1]) !== 0 && Number(px[1]) < HERO_MIN) out.size.push(say(px[1] + "px"));
    }
    for (const m of line.matchAll(/(?:^|[;{\s])border-radius:\s*([^;}]+)/g)) {
      const v = m[1].trim();
      if (/^(?:0|inherit|50%|999px|var\(--lx-r(?:-ctl|-cell)?\)|[123](?:\.\d+)?px|var\(--lx-r\) var\(--lx-r\) 0 0)$/.test(v)) continue;
      out.radius.push(say(v));
    }
    if (/!important/.test(line)) out.important.push(say("!important"));
  });
  return out;
}

const HELD = JSON.parse(read("tests/fixtures-lux-ratchet.json"));

export function kitFaults(patches = []) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); };
  const { lux, host } = bootLux(patches), r = rng(7), num = (s) => Number(s), near = (a, b, e = 0.051) => Math.abs(a - b) <= e;

  for (let k = 0; k < 240; k++) {
    const n = 3 + Math.floor(12 * r());
    let x = 0;
    const pts = Array.from({ length: n }, () => [Math.round(10 * (x += 4 + 20 * r())) / 10, Math.round(10 * (k % 3 === 0 ? 50 * Math.floor(4 * r()) : 200 * r())) / 10]);
    const d = lux.smooth(pts), nums = d.match(/-?\d+(?:\.\d+)?/g).map(num), start = [nums[0], nums[1]], seg = [];
    for (let i = 2; i < nums.length; i += 6) seg.push(nums.slice(i, i + 6));
    t(seg.length === n - 1 && near(start[0], pts[0][0]) && near(start[1], pts[0][1]) && seg.every((q, i) => near(q[4], pts[i + 1][0]) && near(q[5], pts[i + 1][1])), "the smooth line passes through every observation");
    const h = pts.slice(1).map((p, i) => p[0] - pts[i][0]), sec = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / h[i]);
    const pchip = pts.map((_, i) => {
      if (i === 0) return sec[0];
      if (i === n - 1) return sec[n - 2];
      if (Math.sign(sec[i - 1]) !== Math.sign(sec[i]) || sec[i] === 0) return 0;
      const w0 = h[i - 1] + 2 * h[i], w1 = 2 * h[i - 1] + h[i];
      return 1 / ((w0 / sec[i - 1] + w1 / sec[i]) / (w0 + w1));
    });
    t(seg.every((q, i) => near(q[0], pts[i][0] + h[i] / 3) && near(q[2], pts[i + 1][0] - h[i] / 3) && near(q[1], pts[i][1] + pchip[i] * h[i] / 3, 0.06) && near(q[3], pts[i + 1][1] - pchip[i + 1] * h[i] / 3, 0.06)), "each piece is the shape-preserving cubic of its two observations");
    let from = start, slope = null;
    for (const q of seg) {
      const lo = Math.min(from[1], q[5]) - 0.12, hi = Math.max(from[1], q[5]) + 0.12;
      for (let u = 0.05; u < 1; u += 0.05) {
        const v = 1 - u, y = v * v * v * from[1] + 3 * v * v * u * q[1] + 3 * v * u * u * q[3] + u * u * u * q[5];
        t(y >= lo && y <= hi, "the smooth line never leaves the range of the two observations it joins");
      }
      const out = (q[1] - from[1]) / (q[0] - from[0]);
      if (slope !== null) t(Math.abs(slope - out) < 0.2 + 0.06 * Math.abs(out), "the smooth line has one slope where two pieces meet");
      slope = (q[5] - q[3]) / (q[4] - q[2]);
      from = [q[4], q[5]];
    }
  }
  t(lux.smooth([[0, 0], [10, 5]]) === lux.pathOf([[0, 0], [10, 5]]) && lux.smooth([]) === "", "two observations are joined by a straight line and none by nothing");

  for (let k = 0; k < 200; k++) {
    const pts = Array.from({ length: Math.floor(14 * r()) }, (_, i) => (r() < 0.3 ? null : [i, i]));
    const want = pts.map((p) => (p ? String(p[0]) : " ")).join(",").split(" ").map((x) => x.replace(/^,|,$/g, "")).filter(Boolean);
    t(JSON.stringify(lux.runs(pts).map((q) => q.map((p) => p[0]).join())) === JSON.stringify(want), "a missing observation ends a run and the next one starts another");
  }

  for (let k = 0; k < 160; k++) {
    const vals = Array.from({ length: Math.floor(30 * r()) }, () => (r() < 0.15 ? [null, undefined, NaN, "3"][Math.floor(4 * r())] : Math.round(20 * (r() - 0.5)))), kept = vals.map((v) => (v === "3" ? 3 : v)).filter((v) => typeof v === "number" && Number.isFinite(v));
    const v = Math.round(20 * (r() - 0.5)), sorted = [...kept].sort((a, b) => a - b), m = sorted.length;
    t(lux.shareBelow(vals, v) === (m ? sorted.filter((q) => q <= v).length / m : null), "the place among the known values, ties included, and none without any");
    t(lux.median(vals) === (m ? (sorted[Math.ceil(m / 2) - 1] + sorted[Math.floor(m / 2)]) / 2 : null), "the median of the known values");
    const bins = lux.rugBins(vals, (q) => 10 + 3.4 * q);
    t([...bins.values()].reduce((a, b) => a + b, 0) === m && [...bins.keys()].every((px) => Number.isInteger(px)) && kept.every((q) => bins.has(Math.round(10 + 3.4 * q))), "every known observation stands on the pixel its value falls on, once");
  }
  t(lux.shareBelow([1, 2], null) === null && lux.shareBelow(null, 1) === null, "no value and no history give no place");
  t(["up", "down", "flat", "flat", "flat"].join() === [0.01, -3, 0, null, NaN].map(lux.toneOf).join(), "a tone is the sign, and nothing else has one");

  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let k = 0; k < 60; k++) {
    const vals = Array.from({ length: 2 + Math.floor(50 * r()) }, () => Math.floor(4096 * r())), text = vals.map((v) => B64[v >> 6] + B64[v & 63]).join("");
    const back = lux.unpack(text);
    t(back.length === vals.length && back.every((v, i) => Math.abs(v * 4095 - vals[i]) < 1e-9), "a packed series comes back to the last step");
  }
  t([null, "", "AB", "ABC", "AB!C", 7].every((x) => lux.unpack(x).length === 0), "a series that is not one gives nothing");

  for (const [text, want] of [["\u2212$252.6M", ["\u2212", "$", null, "M"]], ["+1.73%", ["+", null, null, "%"]], ["8.09", [null, null, null, null]], ["0.7\u00d7", [null, null, null, "\u00d7"]], ["\u2014", [null, null, null, null]], ["$1,204.55", [null, "$", null, null]]]) {
    const n = lux.fig(text), part = (c) => { const e = n.querySelector("." + c); return e ? e.textContent : null; };
    t(n.textContent === text, "a figure is printed whole, whatever is set smaller");
    t(part("lx-fig-s") === want[0] && part("lx-fig-c") === want[1] && part("lx-fig-u") === want[3], "sign, currency and unit are the small parts");
  }
  t(lux.fig("12.50", { split: true }).querySelector(".lx-fig-d").textContent === ".50" && lux.fig("no call", {}).kids.length === 1, "decimals step back when asked, and words are left alone");

  const xs = (d, re = /M(-?[\d.]+)/g) => [...d.matchAll(re)].map((m) => num(m[1]));
  for (let k = 0; k < 120; k++) {
    const W = 60 + Math.floor(500 * r()), H = 18 + Math.floor(30 * r()), lo = -Math.round(100 * r()) - 1, hi = Math.round(100 * r()) + 1, v = lo + (hi - lo) * (1.4 * r() - 0.2), el = host(W, H);
    const rug = Array.from({ length: 80 }, () => (r() < 0.1 ? null : lo + (hi - lo) * (1.2 * r() - 0.1)));
    lux.rule(el, { lo, hi, v, rug, tone: "up", band: [lo + (hi - lo) * 0.2, lo + (hi - lo) * 0.6], refs: [{ v: lo + (hi - lo) * 0.5, text: "median" }, { v: null, text: "gone" }], ends: ["a", "b"], label: "said" });
    const x = (q) => 1 + (Math.min(hi, Math.max(lo, q)) - lo) / (hi - lo) * (W - 2), marks = el.all(".lx-rug"), inside = rug.filter((q) => q !== null && q >= lo && q <= hi);
    const counted = marks.reduce((a, m) => a + xs(m.getAttribute("d")).length * (num(m.getAttribute("data-n")) < 4 ? num(m.getAttribute("data-n")) : 0), 0), top = marks.find((m) => m.getAttribute("data-n") === "4");
    t(top ? counted < inside.length : counted === inside.length, "the rug holds each observation inside the scale and none outside it");
    t(marks.every((m) => xs(m.getAttribute("d")).every((px) => inside.some((q) => Math.abs(Math.round(x(q)) + 0.5 - px) < 1e-6))), "a graduation stands where its observation does");
    const today = el.all("path").filter((p) => p.getAttribute("stroke") === "--up-hot"), at = today.length ? xs(today[0].getAttribute("d"))[0] : NaN;
    t(today.length === 1 && near(at, x(v)), "today is lit at its own place, and held to the ends");
    const band = el.all("rect")[0], ref = el.all(".lx-rule-r");
    t(near(num(band.getAttribute("x")), x(lo + (hi - lo) * 0.2)) && near(num(band.getAttribute("width")), x(lo + (hi - lo) * 0.6) - x(lo + (hi - lo) * 0.2), 0.11), "the band spans its two values");
    t(ref.length === 1 && near(xs(ref[0].getAttribute("d"))[0], x(lo + (hi - lo) * 0.5)), "a reference stands at its value, and one without a value is not drawn");
    t(el.all("svg")[0].getAttribute("aria-label") === "said" && el.all("svg")[0].getAttribute("role") === "img", "a named picture says its name");
  }
  { const el = host(200, 20); lux.rule(el, { lo: 0, hi: 10, v: null, ticks: 10 }); t(el.all("path").every((p) => !/hot/.test(p.getAttribute("stroke") || "")) && el.all(".lx-rule-l").length === 1, "with no value the scale stands and nothing is lit"); }
  for (const [v, ref, want] of [[52, 50, "end"], [48, 50, "start"], [90, 50, "middle"]]) {
    const el = host(202, 40);
    lux.rule(el, { lo: 0, hi: 100, v, tall: 16, refs: [{ v: ref, tall: 11, text: "00:00" }] });
    const word = el.all("text")[0], x = num(word.getAttribute("x")), mark = 1 + v * 2, wide = 5 * 5.6, l = want === "end" ? x - wide : want === "start" ? x : x - wide / 2;
    t(word.getAttribute("text-anchor") === want && (l + wide < mark - 2 || l > mark + 2), "a reference's word stands clear of the lit mark, on the side it comes from");
  }

  for (let k = 0; k < 120; k++) {
    const n = 4 + Math.floor(20 * r()), W = 80 + Math.floor(300 * r()), H = 16 + Math.floor(40 * r()), vals = Array.from({ length: n }, () => (r() < 0.25 ? null : Math.round(1000 * r()) / 10)), known = vals.map((v, i) => [i, v]).filter((p) => p[1] !== null), el = host(W, H);
    if (known.length < 2) continue;
    lux.spark(el, vals, { tone: "up", label: "series" });
    const line = el.all("path").find((p) => p.getAttribute("stroke") === "--up-hot"), lo = Math.min(...known.map((p) => p[1])), hi = Math.max(...known.map((p) => p[1])), span = hi - lo < 1e-9 ? 2 : hi - lo, top = hi - lo < 1e-9 ? hi + 1 : hi;
    const X = (i) => i / (n - 1) * (W - 5), Y = (v) => 4 + (top - v) / span * (H - 8);
    const runs = vals.map((v, i) => (v === null ? " " : i)).join(",").split(" ").map((q) => q.split(",").filter(Boolean).map(num)).filter((q) => q.length), long = runs.filter((q) => q.length > 1);
    t(long.length === (line ? (line.getAttribute("d").match(/M/g) || []).length : 0), "a gap in the series is a gap in the line");
    if (line) t(long.every((q, i) => near(xs(line.getAttribute("d"))[i], X(q[0]))), "each piece starts at its own session");
    const end = el.all("circle").filter((c) => c.getAttribute("fill") === "--up-hot"), last = known[known.length - 1], tip = end.find((c) => c.getAttribute("r") === "1.9");
    t(tip && near(num(tip.getAttribute("cx")), X(last[0])) && near(num(tip.getAttribute("cy")), Y(last[1])), "the lit end is the last known observation");
    t(end.length === 1 + runs.filter((q) => q.length === 1 && q !== runs[runs.length - 1]).length, "an observation that stands alone is a dot");
  }
  { const el = host(100, 20); lux.spark(el, [5, null, null]); t(el.all("path").length === 0 && el.all("circle").length === 0, "one observation is not a series"); }

  for (let k = 0; k < 40; k++) {
    const vals = Array.from({ length: 1 + Math.floor(300 * r()) }, () => (r() < 0.05 ? null : Math.round(200 * (r() - 0.45)))), known = vals.filter((v) => v !== null).sort((a, b) => a - b), W = 40 + Math.floor(300 * r()), el = host(W, 40);
    lux.spectrum(el, vals, { label: "all" });
    const calls = el.all("canvas")[0].ctx ? el.all("canvas")[0].ctx.calls : [];
    if (!known.length) { t(calls.length === 0, "no values, no light"); continue; }
    const zero = calls[calls.length - 1], bars = calls.slice(0, -1), neg = known.filter((v) => v < 0).length;
    t(near(zero.x, Math.round(neg / known.length * W), 1.01), "the hairline parts the falls from the rises at their true share");
    t(bars.every((b, i) => !i || b.x > bars[i - 1].x) && bars.every((b) => b.y >= 0 && b.y + b.h <= 40.01 && b.a > 0 && b.a <= 1.0001), "every value has its line, in order and inside the strip");
  }
  { const el = host(120, 40); lux.facts(el, [{ k: "Volume", v: "1.2M" }, null, { k: "None", v: null, why: "Not stored" }]); const b = el.all("b"); t(b.length === 2 && b[0].textContent === "1.2M" && b[1].textContent === "\u2014" && b[1].getAttribute("title") === "Not stored", "an absent fact is a dash with its reason"); }
  return bad;
}

eq(tokenFaults(CORE), [], "THE TOKENS: every ink reads at 4.5:1 on the ground, a pane and a raised pane, the three inks are three steps, type is on the scale, corners are the registered boxes");
for (const [title, from, to] of [
  ["a third ink too faint", "--label-3: rgba(224, 230, 243, 0.54)", "--label-3: rgba(224, 230, 243, 0.44)"],
  ["a green too dark for text", "--lx-up: #3ddc9a", "--lx-up: #1c6b4a"],
  ["a figure size of its own", "--lx-f-l: 400 28px", "--lx-f-l: 400 26px"],
  ["a bold title", "--lx-f-title: 500 13px", "--lx-f-title: 700 13px"],
  ["a plain radius where the superellipse needs its box", "--lx-r: 18.2px", "--lx-r: 14px"],
  ["two inks one step apart", "--label-2: rgba(224, 230, 243, 0.68)", "--label-2: rgba(224, 230, 243, 0.57)"],
]) {
  assert.equal(CORE.split(from).length, 2, "anchor: " + from);
  ok(tokenFaults(CORE.replace(from, to)).length > 0, "PLANTED WRONG TOKENS FAIL: " + title);
}

const counts = Object.fromEntries(SHEETS.map((f) => { const s = scan(read("assets/css/" + f), f === "flows-lux.css"); return [f, Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.length]))]; }));
if (process.argv.includes("--write")) { fs.writeFileSync(path.join(ROOT, "tests/fixtures-lux-ratchet.json"), JSON.stringify(counts, null, 1) + "\n"); console.log("written", JSON.stringify(counts)); process.exit(0); }
for (const f of SHEETS) {
  const s = scan(read("assets/css/" + f), f === "flows-lux.css"), held = HELD[f] || {};
  for (const k of Object.keys(s)) ok(s[k].length <= (held[k] || 0), `${f}: ${s[k].length} ${k} faults, ${held[k] || 0} allowed: ${s[k].slice(0, 6).join(" | ")}`);
}
for (const f of Object.keys(HELD)) {
  ok(SHEETS.includes(f), `${f} left the design, so its row leaves the ratchet`);
  for (const [k, n] of Object.entries(HELD[f])) ok(counts[f][k] === n, `${f}: ${k} fell to ${counts[f][k]}: lower the ratchet with --write`);
}
for (const [title, css, k] of [
  ["a colour literal", `${PREFIX} .a { color: #fff; }`, "colour"], ["an rgba() in a shadow", `${PREFIX} .a { box-shadow: 0 0 2px rgba(0, 0, 0, 0.4); }`, "colour"], ["an oklch()", `${PREFIX} .a { color: oklch(0.7 0.1 30); }`, "colour"],
  ["fourteen pixels", `${PREFIX} .a { font-size: 14px; }`, "size"], ["a shorthand off the scale", `${PREFIX} .a { font: 500 12.5px / 1 var(--font-text); }`, "size"], ["a radius of its own", `${PREFIX} .a { border-radius: 12px; }`, "radius"],
  ["an important", `${PREFIX} .a { margin: 0 !important; }`, "important"], ["a comment", "/* why */", "comment"],
]) ok(scan(css)[k].length === 1, "THE SCAN SEES " + title);
for (const css of [`${PREFIX} #ftGChart .a { margin: 0; }`, `${PREFIX} .a { font-size: 13px; border-radius: var(--lx-r-ctl); background: url("data:image/svg+xml,%23fff"); }`, `${PREFIX} .a { font: 400 56px / 1 var(--font-text); }`, `${PREFIX} .a { font-size: 0; }`]) eq(Object.values(scan(css)).flat(), [], "and leaves a clean rule alone: " + css.slice(PREFIX.length, 70));

const twice = (text) => { const seen = new Map(); for (const m of text.matchAll(/^ {2}(?:async )?function (\w+)\(/gm)) seen.set(m[1], (seen.get(m[1]) || 0) + 1); return [...seen].filter(([, n]) => n > 1).map(([k]) => k); };
for (const f of fs.readdirSync(path.join(ROOT, "assets/js")).filter((n) => /^flows-lux(?:-[a-z]+)?\.js$/.test(n))) eq(twice(read("assets/js/" + f)), [], `${f}: NO NAME IS DECLARED TWICE: the later declaration wins in silence, which is what two branches that each add one leave behind`);
ok(twice("  function sheet(o) {\n  }\n\n  function sheet(host, W, H) {\n  }\n").join() === "sheet", "PLANTED WRONG KIT FAILS: a sheet of glass and a sheet of paper under one name");

eq(kitFaults(), [], "THE KIT: the smooth line, runs, rugs, places, figures, rules, small series, the spectrum and facts, against independent arithmetic");
const WRONG = [
  ["a reference's word under the lit mark", [["aside = at !== null && r.text &&", "aside = false && r.text &&"]]],
  ["slopes averaged, so the line overshoots", [["t[i] = (a + b) / (a / m[i - 1] + b / m[i]);", "t[i] = (m[i - 1] + m[i]) * 1.6;"]]],
  ["a turning point keeps a slope", [["if (m[i - 1] * m[i] <= 0) t[i] = 0;", "if (m[i - 1] * m[i] <= 0) t[i] = (m[i - 1] + m[i]) / 2;"]]],
  ["control points at half the gap", [["const k = dx[i] / 3;", "const k = dx[i] / 2.2;"]]],
  ["a gap bridged", [["if (!p) { on = null; continue; }", "if (!p) continue;"]]],
  ["a gap drawn as zero", [["const parts = runs(seen.map((v, i) => (v === null ? null : [X(i), Y(v)])))", "const parts = runs(seen.map((v, i) => [X(i), Y(v || 0)]))"]]],
  ["the end at today when today is unknown", [["const d = long.map(draw).join(\"\"), last = parts[parts.length - 1], e = last[last.length - 1];", "const d = long.map(draw).join(\"\"), last = parts[parts.length - 1], e = [X(seen.length - 1), last[last.length - 1][1]];"]]],
  ["ties left out of a place", [["all.filter((q) => q <= at).length", "all.filter((q) => q < at).length"]]],
  ["the lower of two middles", [["(v[m - 1] + v[m]) / 2", "v[m - 1]"]]],
  ["observations beyond the scale piled on its ends", [["known(o.rug).filter((v) => v >= lo && v <= hi)", "known(o.rug)"]]],
  ["today free to leave the scale", [["const x = (v) => pad + (clamp(v, lo, hi) - lo) / ((hi - lo) || 1) * (W - 2 * pad);", "const x = (v) => pad + (v - lo) / ((hi - lo) || 1) * (W - 2 * pad);"]]],
  ["a scale that runs from the wall, not the pad", [["* (W - 2 * pad);\n      const foot", "* W;\n      const foot"]]],
  ["a missing reference drawn at the low end", [["if (isNum(r.v) === null) continue;", ""]]],
  ["a missing value lit", [["if (isNum(o.v) !== null) {\n        const px = x(o.v), tone", "if (true) {\n        const px = x(o.v), tone"]]],
  ["figures sent as text joined instead of added", [["const v = known(values).sort((a, b) => a - b), m = v.length >> 1;", "const v = (values || []).filter((q) => isNum(q) !== null).sort((a, b) => a - b), m = v.length >> 1;"]]],
  ["zero read as a rise", [["isNum(v) === null || v === 0 ? \"flat\"", "isNum(v) === null ? \"flat\""]]],
  ["a packed series on 4096 steps", [["out.push((a * 64 + b) / 4095);", "out.push((a * 64 + b) / 4096);"]]],
  ["a broken series read to its break", [["if (a < 0 || b < 0) return [];", "if (a < 0 || b < 0) return out;"]]],
  ["the unit lost", [["m[4] ? h(\"i\", { class: \"lx-fig-u\" }, m[4]) : null);", "null);"]]],
  ["the hairline in the middle whatever the shares", [["const zero = v.findIndex((x) => x >= 0), split = zero < 0 ? n : zero;", "const zero = v.findIndex((x) => x >= 0), split = n / 2;"]]],
  ["an absent fact left blank", [["r.v === null || r.v === undefined ? UI.DASH : r.v", "r.v"]]],
];
for (const [title, patch] of WRONG) {
  let bad;
  try { bad = kitFaults(patch); } catch (error) { if (/mutant anchor/.test(error.message)) throw error; bad = [String(error.message)]; }
  ok(bad.length > 0, "PLANTED WRONG KIT FAILS: " + title);
}
console.log(`✓ flows-lux: ${checks} assertions: the design's tokens, its sheets' ratchet and its drawing kit against independent arithmetic; ${WRONG.length} planted wrong kits, 6 token sets and 8 rules caught`);
