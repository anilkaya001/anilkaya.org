import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { applyTransforms } from "./truth/mutants.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SRC = "assets/js/flows-bars-ind.js";
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures-indicators.json"), "utf8"));

let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const plain = (v) => JSON.parse(JSON.stringify(v));

function hook(transforms = []) {
  const source = applyTransforms(fs.readFileSync(path.join(ROOT, SRC), "utf8"), transforms, SRC);
  const ctx = vm.createContext({});
  vm.runInContext(source, ctx, { filename: SRC });
  if (!ctx.__FlowsBarsIndTest) throw new Error("the engine bound no test hook where there is no document");
  return ctx.__FlowsBarsIndTest;
}

const close = (a, b) => (a === null || b === null ? a === b : typeof a === "number" && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));
const line = (got, want) => Array.isArray(got) && got.length === want.length && want.every((v, i) => close(got[i] === undefined ? NaN : got[i], v));
const words = (s) => s.trim().split(/\s+/).length;

function battery(K) {
  const bad = [];
  let rules = 0;
  const rule = (name, fn) => { rules++; let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };

  rule("the defaults are the reference's parameters", () => Object.keys(FX.params).length === K.LIST.length && K.LIST.every((s) => JSON.stringify(s.params.map((p) => p.def)) === JSON.stringify(FX.params[s.id])));
  for (const W of FX.worlds) {
    for (const id of Object.keys(FX.params)) {
      rule(`${id} is the numpy reference on ${W.id}`, () => {
        const r = K.compute(id, W.bars, W.bars.day), want = W.want[id];
        const got = Object.assign({}, r.lines, r.bars || {});
        const names = Object.keys(want).filter((k) => k !== "gaps");
        return names.length === Object.keys(got).length && names.every((k) => line(got[k], want[k])) && (!("gaps" in want) || r.gaps === want.gaps);
      });
    }
  }

  rule("a mean of three, and none while the window holds a missing value", () => line(K.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]) && line(K.sma([1, null, 3, 4, 5], 2), [null, null, null, 3.5, 4.5]));
  rule("the exponential mean starts from the mean of its first bars and weighs by two over n plus one", () => line(K.ema([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]));
  rule("Wilder's mean weighs by one over n", () => line(K.rma([1, 2, 3, 4], 2), [null, 1.5, 2.25, 3.125]));
  rule("a recursive mean starts at the first value and ends at the first gap after it", () => line(K.ema([null, 1, 2, 3], 2), [null, null, 1.5, 2.5]) && line(K.ema([1, 2, null, 4, 5], 2), [null, 1.5, null, null, null]));
  rule("the bands are population standard deviations either side of the mean", () => { const r = K.bollinger([1, 2, 3, 4], 2, 2); return line(r.mid, [null, 1.5, 2.5, 3.5]) && line(r.upper, [null, 2.5, 3.5, 4.5]) && line(r.lower, [null, 0.5, 1.5, 2.5]); });
  rule("relative strength by hand: 50, 75, 37.5", () => line(K.rsi([10, 11, 10, 11, 10], 2), [null, null, 50, 75, 37.5]));
  rule("relative strength is 100 with no loss and 50 with no move", () => line(K.rsi([1, 2, 3, 4], 2), [null, null, 100, 100]) && line(K.rsi([5, 5, 5, 5], 2), [null, null, 50, 50]));
  rule("the true range reaches back to the previous close, and the first bar is its own range", () => line(K.trueRange([10, 15, 11], [9, 14, 8], [9.5, 14.5, 9]), [1, 5.5, 6.5]));
  rule("the average true range is Wilder's mean of it", () => line(K.atr([10, 15, 11], [9, 14, 8], [9.5, 14.5, 9], 2), [null, 3.25, 4.875]));
  rule("the stochastic is the close's place in the window's range, and nothing where the range is flat", () => {
    const r = K.stochastic([2, 4, 6], [1, 2, 4], [1.5, 3, 6], 2, 1, 1), flat = K.stochastic([3, 3, 3], [3, 3, 3], [3, 3, 3], 2, 1, 1);
    return line(r.k, [null, 200 / 3, 100]) && line(r.d, [null, 200 / 3, 100]) && line(flat.k, [null, null, null]);
  });
  rule("the stochastic's signal is the mean of its smoothed line", () => { const r = K.stochastic([2, 4, 6, 8], [1, 2, 4, 6], [1.5, 3, 6, 7], 2, 1, 2); return line(r.k, [null, 200 / 3, 100, 75]) && line(r.d, [null, null, 250 / 3, 87.5]); });
  rule("on-balance volume adds on an up close, takes off on a down close and counts a bar with no volume", () => { const r = K.obv([1, 2, 2, 1, 3, 2], [10, 20, 30, null, 50, 5]); return line(r.line, [0, 20, 20, 20, 70, 65]) && r.gaps === 1; });
  rule("the volume-weighted price is typical price by volume and starts again each session", () => line(K.vwap([2, 4, 6, 8], [0, 2, 4, 6], [1, 3, 5, 7], [1, 3, 2, 2], [0, 0, 1, 1]), [1, 2.5, 5, 6]));
  rule("a session with no volume yet has no volume-weighted price", () => line(K.vwap([2, 4, 6], [0, 2, 4], [1, 3, 5], [null, 0, 2], [0, 0, 0]), [null, null, 5]));
  rule("the convergence line is the fast mean less the slow one, its signal the mean of that line", () => {
    const c = [1, 2, 3, 4, 5, 6, 7, 8], r = K.macd(c, 2, 3, 2), a = K.ema(c, 2), b = K.ema(c, 3);
    const want = c.map((_, i) => (a[i] === null || b[i] === null ? null : a[i] - b[i]));
    return line(r.line, want) && line(r.signal, K.ema(want, 2)) && r.hist[2] === null && close(r.hist[3], want[3] - K.ema(want, 2)[3]) && want[2] !== null && Math.abs(want[2] - 0.5) < 1e-12;
  });

  rule("parameters are whole bars inside their limits, defaults where nothing usable is given", () => JSON.stringify(K.clean("sma", [50.4])) === "[50]" && JSON.stringify(K.clean("sma", [1])) === "[2]" && JSON.stringify(K.clean("sma", [9999])) === "[400]" && JSON.stringify(K.clean("sma", ["x"])) === "[20]" && JSON.stringify(K.clean("sma")) === "[20]" && JSON.stringify(K.clean("sma", [""])) === "[20]" && JSON.stringify(K.clean("sma", [null])) === "[20]" && K.clean("zzz", [1]) === null);
  rule("the band width moves in halves", () => JSON.stringify(K.clean("bb", [20, 2.3])) === "[20,2.5]" && JSON.stringify(K.clean("bb", [20, 0.1])) === "[20,0.5]" && JSON.stringify(K.clean("bb", [20, 9])) === "[20,5]");
  rule("the fast mean is always the shorter one", () => JSON.stringify(K.clean("macd", [30, 26, 9])) === "[30,31,9]" && JSON.stringify(K.clean("macd", [12, 12, 9])) === "[12,13,9]" && JSON.stringify(K.clean("macd", [200, 400, 9])) === "[200,400,9]");
  rule("a title names the indicator and its numbers", () => K.title("sma", [50]) === "SMA 50" && K.title("macd", [12, 26, 9]) === "MACD 12, 26, 9" && K.title("vwap", []) === "VWAP" && K.title("zzz", []) === "");
  rule("the chosen set travels as text and comes back the same", () => {
    const text = "sma:20,sma:50,rsi:14,macd:12-26-9,bb:20-2.5,vwap", list = K.decode(text);
    return K.encode(list) === text && list.length === 6 && JSON.stringify(plain(list[4])) === JSON.stringify({ id: "bb", params: [20, 2.5] });
  });
  rule("a hostile or repeated entry is dropped, and at most eight are kept", () => {
    const list = K.decode("sma:20,sma:20,<script>,zzz:1,rsi:abc,ema:5-5-5-5-5,obv:,sma:21,sma:22,sma:23,sma:24,sma:25,sma:26,sma:27,sma:28");
    return K.MAX === 8 && list.length === 8 && list.every((it) => K.byId(it.id)) && K.encode(list) === "sma:20,sma:21,sma:22,sma:23,sma:24,sma:25,sma:26,sma:27" && K.decode(null).length === 0 && K.decode(undefined).length === 0 && K.decode("").length === 0;
  });
  rule("a second one of a kind is offered with numbers not yet on the chart, and nothing when there is no other", () => {
    const j = (v) => JSON.stringify(v), sma = (n) => ({ id: "sma", params: [n] });
    return j(K.next("sma", [])) === "[20]" && j(K.next("sma", [sma(20)])) === "[50]" && j(K.next("sma", [sma(20), sma(50)])) === "[100]" && j(K.next("sma", [sma(50)])) === "[20]" && j(K.next("bb", [{ id: "bb", params: [20, 2] }])) === "[50,2]"
      && j(K.next("macd", [{ id: "macd", params: [12, 26, 9] }])) === "[5,35,5]" && K.next("vwap", [{ id: "vwap", params: [] }]) === null && j(K.next("vwap", [])) === "[]" && K.next("zzz", []) === null
      && K.next("sma", [20, 50, 100, 200, 10, 5, 30, 9].map(sma)) === null;
  });
  rule("a parameter given to compute is the one used", () => line(K.compute("sma", { c: [1, 2, 3, 4, 5] }, [], [3]).lines.sma, [null, null, 2, 3, 4]) && K.compute("zzz", { c: [] }, []) === null);
  rule("each indicator says what it is in one short sentence that carries its own numbers", () => K.LIST.every((s) => { const p = s.params.map((x) => x.def), said = s.say(p); return typeof said === "string" && words(said) <= 16 && /\.$/.test(said) && !/\b(will|should|expect|likely|predict|forecast)\b/i.test(said) && (s.id === "obv" || s.id === "vwap" || p.every((v, i) => i > 1 || said.includes(String(v)))); }));
  rule("ids are unique and each has a pane", () => new Set(K.LIST.map((s) => s.id)).size === K.LIST.length && K.LIST.every((s) => (s.pane === "price" || s.pane === "own") && Object.isFrozen(s) && Object.isFrozen(s.params)));
  return Object.assign(bad, { rules });
}

const KIT = hook();
const passed = battery(KIT);
eq([...passed], [], "the engine passes every rule: nine indicators on four reference worlds, the hand-worked cases, parameters and the text form");
checks += passed.rules - 1;

eq(FX.provenance.generator, "tests/gen-indicators-fixtures.py", "the reference names its generator");
eq(FX.provenance.generatorSha256, createHash("sha256").update(fs.readFileSync(path.join(HERE, "gen-indicators-fixtures.py"))).digest("hex"), "and was written by the generator as committed");
ok(/synthetic/.test(FX.source) && /not vendor data/.test(FX.source) && /synthetic, not vendor data/.test(FX.provenance.nature), "and says its bars are invented");
ok(FX.worlds.length === 4 && FX.worlds.some((w) => w.bars.c.length === 1) && FX.worlds.some((w) => w.bars.v.includes(null)) && FX.worlds.some((w) => w.bars.c.length < 34), "the reference holds a long world, a short one, one with flat bars and missing volume, and a single bar");

const src = fs.readFileSync(path.join(ROOT, SRC), "utf8");
ok(/^\(\(\) => \{\n {2}"use strict";/.test(src) && !/\/\/|\/\*/.test(src.replace(/"[^"\n]*"|`[^`]*`|\/\^[^\n]*?\$\/\.exec/g, "")), "the engine is a strict closure with no comment");
ok(!/\.toFixed\(|toLocaleString|Intl\./.test(src) && !/localStorage|sessionStorage|fetch\(|document\.cookie/.test(src), "it rounds nothing for display, stores nothing and reads no network");

const PLANTS = [
  ["the exponential mean seeded from the first close alone", ["if (i - start === n - 1) { prev = sum / n; out[i] = prev; }", "if (i - start === n - 1) { prev = src[start]; out[i] = prev; }"]],
  ["the exponential weight taken as one over n", ["const ema = (src, n) => seeded(src, n, 2 / (n + 1));", "const ema = (src, n) => seeded(src, n, 1 / n);"]],
  ["Wilder's mean given the exponential weight", ["const rma = (src, n) => seeded(src, n, 1 / n);", "const rma = (src, n) => seeded(src, n, 2 / (n + 1));"]],
  ["a recursive mean that runs on across a gap", ["if (!num(src[i])) return out.fill(null, i);\n      if (i - start < n) {", "if (!num(src[i])) continue;\n      if (i - start < n) {"]],
  ["a sample standard deviation in the bands", ["const sd = Math.sqrt(ss / n);", "const sd = Math.sqrt(ss / (n - 1));"]],
  ["relative strength read as 100 where nothing moved", ["out[i] = l[i] === 0 ? (g[i] === 0 ? 50 : 100)", "out[i] = l[i] === 0 ? 100"]],
  ["relative strength from simple means of gains and losses", ["const g = rma(up, n), l = rma(down, n);", "const g = sma(up, n), l = sma(down, n);"]],
  ["a true range that ignores the previous close", ["out[i] = Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1]));", "out[i] = high[i] - low[i];"]],
  ["an average true range by a simple mean", ["const atr = (high, low, close, n) => rma(trueRange(high, low, close), n);", "const atr = (high, low, close, n) => sma(trueRange(high, low, close), n);"]],
  ["a stochastic that reads a flat range as zero", ["if (ok && hi > lo) raw[i] = (100 * (close[i] - lo)) / (hi - lo);", "if (ok) raw[i] = hi > lo ? (100 * (close[i] - lo)) / (hi - lo) : 0;"]],
  ["a stochastic signal taken from the raw line", ["return { k, d: sma(k, smoothD) };", "return { k, d: sma(raw, smoothD) };"]],
  ["on-balance volume that does not count a bar with no volume", ["else gaps += 1;", "else gaps += 0;"]],
  ["on-balance volume that adds on a flat close", ["sum += close[i] > close[i - 1] ? volume[i] : close[i] < close[i - 1] ? -volume[i] : 0;", "sum += close[i] >= close[i - 1] ? volume[i] : -volume[i];"]],
  ["a volume-weighted price that never starts again", ["if (day[i] !== at) { at = day[i]; pv = 0; vol = 0; }", "if (at === null) { at = day[i]; pv = 0; vol = 0; }"]],
  ["a volume-weighted price on the close alone", ["pv += ((high[i] + low[i] + close[i]) / 3) * volume[i];", "pv += close[i] * volume[i];"]],
  ["a convergence signal by a simple mean", ["const sig = ema(line, signal);", "const sig = sma(line, signal);"]],
  ["a convergence line the wrong way round", ["line[i] = a[i] - b[i];", "line[i] = b[i] - a[i];"]],
  ["a mean that reads a missing value as zero", ["for (let j = i - n + 1; j <= i; j++) { if (!num(src[j])) { ok = false; break; } sum += src[j]; }", "for (let j = i - n + 1; j <= i; j++) { if (num(src[j])) sum += src[j]; }"]],
  ["parameters taken as given, outside their limits", ["return Math.min(p.max, Math.max(p.min, Math.round(v / p.step) * p.step));", "return v;"]],
  ["a fast mean allowed to be the longer one", ["if (id === \"macd\" && out[0] >= out[1]) {", "if (id === \"macd\" && out[0] > 9999) {"]],
  ["a repeated entry kept twice", ["if (seen.has(k)) continue;", "if (seen.has(\"\")) continue;"]],
  ["no cap on how many are kept", ["if (out.length >= MAX) break;", "if (out.length >= 99) break;"]],
  ["a second one offered with the numbers already on the chart", ["for (const params of tries) if (!have.has(keyOf({ id, params }))) return params;", "for (const params of tries) if (params) return params;"]],
  ["a parameter handed to compute and ignored", ["const p = clean(id, raw === undefined ? spec.params.map((x) => x.def) : raw);", "const p = spec.params.map((x) => x.def);"]],
];
const seenPlant = new Set();
for (const [name, ...transforms] of PLANTS) {
  assert.ok(!seenPlant.has(name), "a planted build is listed once: " + name);
  seenPlant.add(name);
  let failed;
  try { failed = battery(hook(transforms)); } catch (e) { assert.fail(`PLANTED WRONG BUILD FAILS BY A RULE, NOT BY A CRASH: ${name} (${e.message})`); }
  assert.ok(failed.length > 0, `PLANTED WRONG BUILD FAILS: ${name} (nothing was reported)`);
  planted++;
}

console.log(`✓ flows-bars-ind: ${checks} assertions, ${planted} planted wrong builds each failed`);
