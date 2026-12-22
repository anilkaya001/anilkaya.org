import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import { G2_ROLES, cornerField, cornerTerms, exponentOf, pathFloor, shapeCss, unitCorner } from "../shared/flows-g2.js";
import { FIELD, LENSES, LIGHTING, RIM, RIM_FRAGMENT, RIM_PROBE, RIM_VERTEX, SLABS, ambient, bandIndices, bend, decode, encode, fieldList, lamp, lensOf, peak, rimPixel, rimProbe, sceneOf, slabFrost, slabIndex, slabTint } from "../shared/flows-optics.js";
import * as OPTICS from "../shared/flows-optics.js";
import * as PAGES from "../shared/flows-pages.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const G2_OUT = "assets/css/flows-g2.css";
export const G2_DESIGN = "assets/css/flows-d2.css";
export const G2_PREFIX = '.flows-body[data-design="2"]';
export const G2_FINAL = '[data-lux="1"]';
export const G2_SCOPE = `@scope (${G2_PREFIX}) to (svg > *)`;
export const G2_TIER1 = "(corner-shape: superellipse(2))";
export const G2_TIER2 = "(not (corner-shape: superellipse(2))) and (clip-path: shape(from 0 min(1px, 50%), curve to 1px 0 with 0 0 / 0 0, hline to calc(100% - 1px), close))";

export const G2_CIRCLES = Object.freeze([]);

export const G2_PILL_HEIGHTS = Object.freeze([
  Object.freeze({ selector: ".fn-fresh", min: "32px" }),
  Object.freeze({ selector: ".ui-calib", min: "24px" }),
  Object.freeze({ selector: ".ft-v-meta .ui-capsule", height: "24px" }),
  Object.freeze({ selector: '.flows-body[data-design="2"] .fx-bar .ui-fresh', min: "44px", ctx: Object.freeze(["@media (max-width: 599.98px)"]) }),
]);

export const G2_OWN_CLIP = Object.freeze([".tl-pop-t", ".ftg-ft", ".ft-gchart"]);

export const G2_TIGHT = Object.freeze([]);

const num = (n) => String(Number(n.toFixed(6)));
const n4 = (n) => String(Number(n.toFixed(4)));
const fold = (box, k) => `min(${n4(box * k)}px, ${n4(50 * k)}%)`;
const folded = (bx, by, u) => Object.freeze({ x: fold(bx, 1), y: fold(by, 1), xm: fold(bx, u.m), ym: fold(by, u.m), x2: fold(bx, 2 * u.m), y2: fold(by, 2 * u.m), xp: fold(bx, u.p), yp: fold(by, u.p) });

const PILL_VALUE = /^(?:var\(--r-pill\)|9{2,}px|100vmax|100vh|1e\dpx)$/;
const ZERO_VALUE = /^0(?:px|%|em|rem)?$/;
const KEYWORD = /^(?:inherit|unset|revert|revert-layer)$/;
const INITIAL = /^initial$/;
const SKIP_AT = /^@(?:view-transition|keyframes|font-face|property|position-try|counter-style|page|font-feature-values)\b/;
const GROUP_AT = /^@(?:media|supports|container|layer|scope|starting-style)\b/;
const OLD_TIER = /^@supports\s*\(\s*corner-shape\b/;
const ENGINE_PART = /::-(?:webkit|moz|ms)-/;
const OUTSIDE = Object.freeze(["inset", "inset-inline", "inset-block", "top", "right", "bottom", "left", "margin", "margin-inline", "margin-block", "margin-top", "margin-right", "margin-bottom", "margin-left"]);

function scan(text, from, stops) {
  let depth = 0, quote = null;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === "(" || ch === "[") { depth++; continue; }
    if (ch === ")" || ch === "]") { depth--; continue; }
    if (depth === 0 && stops.includes(ch)) return i;
  }
  return -1;
}

function splitTop(text, sep) {
  const out = [];
  let at = 0;
  for (;;) {
    const i = scan(text, at, [sep]);
    if (i < 0) { out.push(text.slice(at)); return out.map((s) => s.trim()).filter(Boolean); }
    out.push(text.slice(at, i));
    at = i + 1;
  }
}

function blockEnd(text, open) {
  let depth = 0, quote = null;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth === 0) return i; }
  }
  throw new Error("build-flows-glass: a block that never closes");
}

export function parseRules(text, file, spread = true) {
  const rules = [];
  const walk = (from, to, ctx) => {
    let at = from;
    while (at < to) {
      const open = scan(text, at, ["{", ";"]);
      if (open < 0 || open >= to) return;
      if (text[open] === ";") { at = open + 1; continue; }
      const prelude = text.slice(at, open).trim().replace(/\s+/g, " ");
      const close = blockEnd(text, open);
      if (prelude.startsWith("@")) {
        if (GROUP_AT.test(prelude)) walk(open + 1, close, [...ctx, prelude]);
        else if (!SKIP_AT.test(prelude)) throw new Error(`build-flows-glass: ${file} has an at-rule this generator does not know: ${prelude.slice(0, 60)}`);
      } else {
        const body = text.slice(open + 1, close);
        if (scan(body, 0, ["{"]) >= 0) throw new Error(`build-flows-glass: ${file} nests a rule inside ${prelude.slice(0, 60)}, which the mirror cannot follow`);
        const decls = new Map();
        for (const d of splitTop(body, ";")) {
          const colon = d.indexOf(":");
          if (colon < 0) continue;
          decls.set(d.slice(0, colon).trim().toLowerCase(), d.slice(colon + 1).trim().replace(/\s+/g, " "));
        }
        const selectors = splitTop(prelude, ",").filter((s) => !ENGINE_PART.test(s)).flatMap((s) => (spread ? spreadIs(s) : [s]));
        if (selectors.length) rules.push({ file, ctx, selectors, decls });
      }
      at = close + 1;
    }
  };
  walk(0, text.length, []);
  return rules;
}

const INSIDE = /^(?:0|auto|\+?(?:\d+\.?\d*|\.\d+)(?:px|%|em|rem)?)$/;
const reaches = (prop, value) => {
  const v = important(value)[0];
  if (/(?:^|[\s(,])-(?:\d|\.\d|var\()/.test(v)) return true;
  return !prop.startsWith("margin") && splitTop(v, " ").some((word) => !INSIDE.test(word));
};

const firstCompound = (sel) => {
  let depth = 0;
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (depth === 0 && /[\s>+~]/.test(ch)) return sel.slice(0, i);
  }
  return sel;
};

const closeOf = (text, open) => {
  let depth = 0, quote = null;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") { depth--; if (depth === 0) return i; }
  }
  throw new Error("build-flows-glass: an unclosed bracket in " + text);
};

const NAME = /(?:[\w-]|[^\x00-\x7f]|\\.)*/y;
const nameEnd = (text, from) => { NAME.lastIndex = from; NAME.exec(text); return NAME.lastIndex; };

const lastCompoundAt = (sel) => {
  let depth = 0, at = 0, quote = null;
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (depth === 0 && /[\s>+~]/.test(ch)) at = i + 1;
  }
  return at;
};

const heavier = (x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2];

export function specificity(sel) {
  let a = 0, b = 0, c = 0, i = 0;
  while (i < sel.length) {
    const ch = sel[i];
    if (ch === "#") { a++; i = nameEnd(sel, i + 1); }
    else if (ch === ".") { b++; i = nameEnd(sel, i + 1); }
    else if (ch === "[") { b++; i = closeOf(sel, i) + 1; }
    else if (ch === ":") {
      const element = sel[i + 1] === ":";
      const start = i + (element ? 2 : 1), end = nameEnd(sel, start);
      const name = sel.slice(start, end).toLowerCase();
      let inner = null, next = end;
      if (sel[end] === "(") { const close = closeOf(sel, end); inner = sel.slice(end + 1, close); next = close + 1; }
      if (element || /^(?:before|after|first-line|first-letter)$/.test(name)) c++;
      else if (name === "is" || name === "not" || name === "has") {
        const most = splitTop(inner || "", ",").map(specificity).sort(heavier).pop() || [0, 0, 0];
        a += most[0]; b += most[1]; c += most[2];
      } else if (name !== "where") b++;
      i = next;
    }
    else if (/[a-zA-Z_\\]/.test(ch) || ch > "\x7f" || (ch === "-" && /[a-zA-Z_-]/.test(sel[i + 1] || ""))) { c++; i = Math.max(i + 1, nameEnd(sel, i)); }
    else i++;
  }
  return [a, b, c];
}

export function spreadIs(sel, exact = true) {
  const at = lastCompoundAt(sel);
  const last = sel.slice(at);
  if (!last.startsWith(":is(")) return [sel];
  const close = closeOf(last, 3);
  const tail = last.slice(close + 1);
  if (/[.#]/.test(tail.replace(/\[[^\]]*\]|\([^)]*\)/g, ""))) return [sel];
  const list = splitTop(last.slice(4, close), ",");
  if (list.length < 2) return [sel];
  if (exact && new Set(list.map((item) => specificity(item).join())).size > 1) return [sel];
  const lead = sel.slice(0, at);
  return list.flatMap((item) => spreadIs(lead + (lastCompoundAt(item) > 0 ? `:is(${item})` : item) + tail, exact));
}

export const cutList = (selectors) => [...new Set(selectors.flatMap((sel) => spreadIs(sel, false)).map(scopeSelector))];

export function nestSelector(sel) {
  if (sel.startsWith(G2_PREFIX)) return "&" + G2_PREFIX + sel.slice(G2_PREFIX.length);
  const first = firstCompound(sel);
  if (/^(?:html|:root)(?![\w-])/.test(first)) throw new Error("build-flows-glass: a radius on a root selector cannot be mirrored under the body: " + sel);
  if (/^body(?![\w-])/.test(first)) return "body&" + first.slice(4) + sel.slice(first.length);
  if (/(?:^|[^\w-])\.flows-body(?![\w-])/.test(first)) return "&" + sel;
  return sel;
}

const important = (value) => {
  const m = /\s*!important$/i.exec(value);
  return m ? [value.slice(0, m.index).trim(), " !important"] : [value, ""];
};

const LENGTH = /^(?:-?\d*\.?\d+(?:px|rem|em)|var\(--[\w-]+(?:\s*,\s*[^()]+)?\)|calc\(.+\))$/;

function radiusOf(value) {
  const [v, bang] = important(value);
  if (KEYWORD.test(v)) return { kind: "inherit", bang };
  if (INITIAL.test(v) || ZERO_VALUE.test(v)) return { kind: "zero", bang };
  const parts = splitTop(v, " ");
  if (v.includes("/") || parts.length > 1) {
    if (v.includes("/")) return { kind: "own", bang };
    const [a, b = a, c = a, d = b] = parts;
    if ([a, b, c, d].every((x) => x === a)) return radiusOf(a + bang);
    return { kind: "corners", corners: [a, b, c, d], bang };
  }
  if (PILL_VALUE.test(v)) return { kind: "pill", bang };
  const pct = /^(-?\d*\.?\d+)%$/.exec(v);
  if (pct && Number(pct[1]) >= 50) return { kind: "round", value: v, bang };
  return { kind: "corner", value: v, bang };
}

function sheetOrder(root, pages) {
  const dir = path.join(root, "assets/css");
  const all = readdirSync(dir).filter((f) => f.endsWith(".css") && (f === "base.css" || f.startsWith("flows")) && "assets/css/" + f !== G2_OUT && "assets/css/" + f !== GLASS_OUT && !f.startsWith("flows-lux")).sort();
  const before = new Map(all.map((f) => [f, new Set()]));
  for (const html of pages) {
    const seen = [...html.matchAll(/<link rel="stylesheet" href="\/assets\/css\/([\w.-]+\.css)\?v=\d+"/g)].map((m) => m[1]).filter((f) => before.has(f));
    for (let i = 1; i < seen.length; i++) for (let j = 0; j < i; j++) if (seen[j] !== seen[i]) before.get(seen[i]).add(seen[j]);
  }
  const linked = new Set([...before].filter(([f, set]) => set.size || [...before.values()].some((s) => s.has(f))).map(([f]) => f));
  const design = path.basename(G2_DESIGN);
  const rank = (f) => (f === design ? 2 : linked.has(f) ? 0 : 1);
  const out = [];
  const left = new Set(all);
  while (left.size) {
    const ready = [...left].filter((f) => [...before.get(f)].every((g) => !left.has(g))).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    if (!ready.length) throw new Error("build-flows-glass: the pages link their sheets in orders that contradict each other: " + [...left].join(", "));
    out.push(ready[0]);
    left.delete(ready[0]);
  }
  return out;
}

export const G2_RING_INSIDE = "-2px";

export function scopeSelector(sel) {
  if (sel.startsWith(G2_PREFIX + " ")) return sel.slice(G2_PREFIX.length + 1);
  if (sel.startsWith(G2_PREFIX)) return `:where(:scope):is(${G2_PREFIX})` + sel.slice(G2_PREFIX.length);
  const first = firstCompound(sel);
  if (/^(?:html|:root)(?![\w-])/.test(first)) throw new Error("build-flows-glass: a radius on a root selector cannot be mirrored under the body: " + sel);
  if (/^body(?![\w-])/.test(first)) return "body:where(:scope)" + first.slice(4) + sel.slice(first.length);
  if (/(?:^|[^\w-])\.flows-body(?![\w-])/.test(first)) return ":where(:scope)" + sel;
  return sel;
}

const PX = /^(\d*\.?\d+)px$/;
const TOKEN = /^var\((--[\w-]+)(?:\s*,\s*[^()]+)?\)$/;

export function outerShadow(value, definitions, seen = new Set()) {
  for (const layer of splitTop(important(value)[0], ",")) {
    const token = /^var\((--[\w-]+)\)$/.exec(layer);
    if (token) {
      if (seen.has(token[1])) continue;
      seen.add(token[1]);
      for (const defined of definitions.get(token[1]) || []) if (outerShadow(defined, definitions, seen)) return true;
      continue;
    }
    if (layer === "none" || /(?:^|\s)inset(?:\s|$)/.test(layer)) continue;
    return true;
  }
  return false;
}

export async function buildGlass({ root = ROOT, circles = G2_CIRCLES, heights = G2_PILL_HEIGHTS, ownClip = G2_OWN_CLIP, tight = G2_TIGHT } = {}) {
  const pages = [];
  for (const [name, fn] of Object.entries(PAGES.FLOWS_PAGES)) {
    if (typeof fn !== "function" || !/Page$/.test(name)) continue;
    for (const args of [{ side: "long" }, { page: "wires" }]) {
      try { pages.push(String(fn({ username: "g2", owner: true, research: true, scenes: true, net: true, shadow: true, voldesk: true, layers: true, ticker: "AAPL", ...args }))); } catch { continue; }
    }
  }
  const files = sheetOrder(root, pages);
  const read = (f) => parseRules(readFileSync(path.join(root, "assets/css", f), "utf8"), f);
  const boxes = new Map();
  if (existsSync(path.join(root, "assets/css/flows-lux.css"))) for (const r of read("flows-lux.css")) if (!r.ctx.length && r.selectors.includes(".flows-body" + G2_FINAL)) for (const [prop, value] of r.decls) if (/^--lx-r(?:-|$)/.test(prop)) boxes.set(value, `var(${prop})`);
  const boxed = (r) => {
    if (!r.decls.has("border-radius") || r.ctx.some((c) => OLD_TIER.test(c))) return false;
    const [value] = important(r.decls.get("border-radius"));
    return boxes.has(value) || /var\(--lx-r[-)]/.test(value) || r.decls.has("corner-shape");
  };
  const final = (r) => r.selectors.every((s) => s.includes(G2_FINAL)) || boxed(r);
  const parsed = files.flatMap(read), rules = parsed.filter((r) => !final(r));
  const finals = [...parsed.filter(final), ...readdirSync(path.join(root, "assets/css")).filter((f) => /^flows-lux[\w-]*\.css$/.test(f)).sort().flatMap(read)];

  const bySelector = new Map();
  for (const r of rules) for (const s of r.selectors) { if (!bySelector.has(s)) bySelector.set(s, []); bySelector.get(s).push(r); }
  const pillSelectors = new Set();
  for (const r of rules) {
    if (!r.decls.has("border-radius") || r.ctx.some((c) => OLD_TIER.test(c))) continue;
    if (radiusOf(r.decls.get("border-radius")).kind === "pill") for (const s of r.selectors) pillSelectors.add(s);
  }
  const square = (s) => {
    if (circles.includes(s)) return true;
    for (const r of bySelector.get(s) || []) {
      const d = r.decls;
      if (/^1(?:\s*\/\s*1)?$/.test(d.get("aspect-ratio") || "")) return true;
      const w = d.get("width") || d.get("inline-size"), h = d.get("height") || d.get("block-size");
      if (w && h && w === h && LENGTH.test(important(w)[0])) return true;
    }
    return false;
  };
  const roundSelectors = new Set([...pillSelectors].filter(square));
  const aliases = (s) => {
    if (!s.startsWith(G2_PREFIX + " ")) return [s];
    const rest = s.slice(G2_PREFIX.length + 1);
    const list = /^:is\((.*)\)$/.exec(rest);
    return list ? splitTop(list[1], ",") : [rest];
  };
  const isPill = (s) => aliases(s).some((a) => pillSelectors.has(a) && !roundSelectors.has(a));
  const recut = new Set();
  for (const r of rules) {
    if (r.file !== path.basename(G2_DESIGN) || r.ctx.length || !r.decls.has("border-radius")) continue;
    if (!["corner", "zero", "round"].includes(radiusOf(r.decls.get("border-radius")).kind)) continue;
    for (const s of r.selectors) if (s.startsWith(G2_PREFIX + " ")) for (const a of aliases(s)) recut.add(a);
  }

  const definitions = new Map();
  for (const r of rules) for (const [prop, value] of r.decls) if (prop.startsWith("--")) { if (!definitions.has(prop)) definitions.set(prop, new Set()); definitions.get(prop).add(important(value)[0]); }
  const sites = new Map();
  for (const r of rules) for (const [prop, value] of r.decls) if (prop.startsWith("--")) { if (!sites.has(prop)) sites.set(prop, []); sites.get(prop).push({ design: r.file === path.basename(G2_DESIGN), open: r.ctx.length === 0, selectors: r.selectors, value: important(value)[0] }); }
  const ROOTED = /^(?::root|html|body|\.flows-body)(?:\[[^\]]*\])*$/;
  const settle = (name, seen) => {
    const all = sites.get(name) || [];
    const mine = all.filter((site) => site.design && site.open);
    if (!mine.length) return null;
    const values = new Set(mine.map((site) => known(site.value, seen)));
    if (values.size !== 1 || values.has(null)) return null;
    const reach = new Set(mine.flatMap((site) => site.selectors.flatMap((sel) => (sel === G2_PREFIX ? ["*root*"] : aliases(sel)))));
    const held = all.every((site) => site.design || site.selectors.every((sel) => (ROOTED.test(sel) ? reach.has("*root*") : reach.has(sel))));
    return held ? [...values][0] : null;
  };
  function known(value, seen = new Set()) {
    const literal = PX.exec(value);
    if (literal) return Number(literal[1]);
    const less = /^calc\((var\(--[\w-]+\)) - (\d*\.?\d+)px\)$/.exec(value);
    if (less) { const from = known(less[1], seen); return from === null ? null : from - Number(less[2]); }
    const token = TOKEN.exec(value);
    if (!token || !definitions.has(token[1]) || seen.has(token[1])) return null;
    const next = new Set([...seen, token[1]]);
    if (definitions.get(token[1]).size === 1) return known([...definitions.get(token[1])][0], next);
    return settle(token[1], next);
  }

  const corner = G2_ROLES.pane, capsule = G2_ROLES.pill;
  const cu = unitCorner(exponentOf(corner.k)), pu = unitCorner(exponentOf(capsule.k));
  const floor = pathFloor(corner), pillFloor = 2 * pathFloor(capsule);
  const shapes = new Map();
  const shapeVar = (name, make) => { if (!shapes.has(name)) shapes.set(name, make()); return `var(${name})`; };
  const cornerShape = (px) => shapeVar(`--g2-s${Math.round(px * corner.scale * 100)}`, () => shapeCss(folded(px * corner.scale, px * corner.rise, cu)));
  const pillShape = (px) => shapeVar(`--g2-p${Math.round(px * 100)}`, () => shapeCss(folded(px / 2 * capsule.scale, px / 2 * capsule.rise, pu)));
  const ring = (on, bang) => `--g2-f: ${on ? G2_RING_INSIDE : "initial"}${bang};`;
  const d1 = (shape, radius, bang) => `corner-shape: ${shape}${bang}; border-radius: ${radius}${bang};`;
  const d2 = (radius, clip, on, bang) => `border-radius: ${radius}${bang}; --g2-k: ${clip === "none" ? "initial" : clip}${bang}; ${ring(on, bang)}`;
  const scaled = (value) => { const px = known(value); return px === null ? `calc(${value} * ${num(corner.scale)})` : `${n4(px * corner.scale)}px`; };
  const boxOf = (value) => `min(calc(${value} * ${num(corner.scale)}), 50%)`;

  const report = { files, radius: 0, zero: 0, pill: 0, round: 0, corners: 0, own: 0, inherit: 0, final: 0, restated: 0, arcs: 0, tight: 0, paths: 0, loose: 0, cornerArcs: 0, pillArcs: 0, pillPaths: 0, pillLoose: 0, pillPlain: 0, heights: 0, clips: 0, rings: 0, reach: 0, lifted: 0, floor, pillFloor, unclipped: new Set(ownClip), pillSelectors: [...pillSelectors].filter((s) => !roundSelectors.has(s)).sort(), roundSelectors: [...roundSelectors].sort(), unmeasured: [], skipped: [], shapes: [] };

  const sized = new Map();
  const lengthOf = (r, props) => {
    for (const prop of props) {
      if (!r.decls.has(prop)) continue;
      const value = important(r.decls.get(prop))[0];
      if (LENGTH.test(value)) return value;
      if (/^(?:auto|0)$/.test(value)) return "0px";
    }
    return null;
  };
  const note = (keys, rec) => { for (const key of keys) { if (!sized.has(key)) sized.set(key, []); sized.get(key).push(rec); } };
  for (const r of rules) {
    if (r.ctx.some((c) => OLD_TIER.test(c))) continue;
    const h = lengthOf(r, ["height", "block-size"]), n = lengthOf(r, ["min-height", "min-block-size"]);
    if (h === null && n === null) continue;
    for (const s of r.selectors) note(new Set([s, ...aliases(s)]), { ctx: r.ctx, key: r.ctx.join(" "), h, n });
  }
  for (const entry of heights) note([entry.selector, ...aliases(entry.selector)], { ctx: entry.ctx || [], key: (entry.ctx || []).join(" "), h: entry.height || null, n: entry.min || null });
  const lookup = (s, field, key) => {
    let same = null, open = null;
    for (const name of new Set([s, ...aliases(s)])) for (const rec of sized.get(name) || []) {
      if (rec[field] === null) continue;
      if (rec.key === key) same = rec[field];
      else if (rec.key === "") open = rec[field];
    }
    return same ?? open;
  };
  const tallest = (h, n) => {
    const live = [h, n].filter((v) => v !== null && v !== "0px");
    if (!live.length) return null;
    const px = live.map((v) => known(v));
    if (px.every((v) => v !== null)) return { px: Math.max(...px), expr: null };
    return { px: null, expr: live.length === 1 ? live[0] : `max(${live[0]}, ${live[1]})` };
  };
  const pillBody = (tall, bang) => {
    if (tall.px !== null) {
      const bx = tall.px / 2 * capsule.scale, by = tall.px / 2 * capsule.rise;
      if (tall.px < pillFloor) { report.pillArcs++; return d2(`${n4(bx * pu.hug)}px / ${n4(by * pu.hug)}px`, "none", false, bang); }
      report.pillPaths++;
      return d2(`${fold(bx, pu.hug)} / ${fold(by, pu.hug)}`, pillShape(tall.px), true, bang);
    }
    report.pillLoose++;
    const bx = `min(calc(${tall.expr} / 2 * ${num(capsule.scale)}), 50%)`, by = `min(calc(${tall.expr} / 2 * ${num(capsule.rise)}), 50%)`;
    return d2(`calc(${bx} * ${num(pu.hug)}) / calc(${by} * ${num(pu.hug)})`, shapeCss(cornerTerms(bx, by, num(pu.m), num(pu.p))), true, bang);
  };

  const flat = new Set();
  for (const r of rules) {
    if (r.file !== path.basename(G2_DESIGN) || r.ctx.length || !r.decls.has("box-shadow") || outerShadow(r.decls.get("box-shadow"), definitions)) continue;
    for (const s of r.selectors) if (s.startsWith(G2_PREFIX + " ")) for (const a of aliases(s)) flat.add(a);
  }
  const t1 = [], t2 = [], x2 = [];
  const cut = new Set();
  const emit = (target, ctx, selectors, body) => { target.push({ ctx, selectors, body }); if (target === t2 && /--g2-k: (?!initial)/.test(body)) for (const sel of selectors) cut.add(sel); };
  const missing = new Set();
  const stated = (s) => [...new Set([s, ...aliases(s)])].some((name) => (sized.get(name) || []).some((rec) => tallest(rec.h, rec.n)));
  const pillRules = (r, selectors, bang, source = null) => {
    const groups = new Map();
    const plain = [];
    for (const s of selectors) {
      const key = r.ctx.join(" ");
      const tall = tallest(lengthOf(r, ["height", "block-size"]) ?? lookup(s, "h", key), lengthOf(r, ["min-height", "min-block-size"]) ?? lookup(s, "n", key));
      if (!tall) { if (!recut.has(s) && !stated(s)) missing.add(s); else if (source !== null) plain.push(s); continue; }
      const id = JSON.stringify(tall);
      if (!groups.has(id)) groups.set(id, { tall, list: [] });
      groups.get(id).list.push(s);
    }
    if (plain.length) { emit(t2, r.ctx, plain, d2(source, "none", false, bang)); report.pillPlain += plain.length; }
    for (const { tall, list } of groups.values()) emit(t2, r.ctx, list, pillBody(tall, bang));
    if (r.ctx.length) return;
    const elsewhere = new Map();
    for (const s of selectors) for (const name of new Set([s, ...aliases(s)])) for (const rec of sized.get(name) || []) if (rec.key !== "" && !elsewhere.has(rec.key + "\n" + s)) elsewhere.set(rec.key + "\n" + s, { s, rec });
    for (const { s, rec } of elsewhere.values()) {
      const tall = tallest(lookup(s, "h", rec.key), lookup(s, "n", rec.key));
      if (tall) emit(t2, rec.ctx, [s], pillBody(tall, bang));
    }
  };

  for (const r of rules) {
    if (r.ctx.some((c) => OLD_TIER.test(c))) { if (r.decls.has("border-radius")) report.skipped.push(r.selectors.join(", ")); continue; }
    const sels = r.selectors;
    let capped = [];
    if (r.decls.has("border-radius")) {
      const v = radiusOf(r.decls.get("border-radius"));
      const source = important(r.decls.get("border-radius"))[0];
      if (v.kind === "pill") {
        const round = sels.filter((s) => roundSelectors.has(s)), pill = sels.filter((s) => !roundSelectors.has(s));
        if (round.length) { emit(t1, r.ctx, round, d1("round", source, v.bang)); emit(t2, r.ctx, round, d2(source, "none", false, v.bang)); report.round += round.length; }
        if (pill.length) {
          emit(t1, r.ctx, pill, d1(`superellipse(${num(capsule.k)})`, `${n4(999 * capsule.scale)}px / ${n4(999 * capsule.rise)}px`, v.bang));
          pillRules(r, pill, v.bang, source);
          capped = pill;
          report.pill += pill.length;
        }
      } else if (v.kind === "round") { emit(t1, r.ctx, sels, d1("round", source, v.bang)); emit(t2, r.ctx, sels, d2(source, "none", false, v.bang)); report.round += sels.length; }
      else if (v.kind === "corner") {
        emit(t1, r.ctx, sels, d1(`superellipse(${num(corner.k)})`, scaled(v.value), v.bang));
        const px = known(v.value);
        if (px === null) { const box = boxOf(v.value); emit(t2, r.ctx, sels, d2(`calc(${box} * ${num(cu.hug)})`, shapeCss(cornerTerms(box, box, num(cu.m), num(cu.p))), true, v.bang)); report.loose += sels.length; }
        else if (px < floor) {
          const own = lengthOf(r, ["height", "block-size"]);
          const groups = new Map();
          for (const s of sels) {
            const stated = tight.find((t) => t.selector === s);
            const tall = stated ? known(stated.height) : own === null ? null : known(own);
            const box = tall !== null && tall > 0 ? Math.min(px * corner.scale, tall / 2) : px * corner.scale;
            if (box < px * corner.scale) report.tight++;
            const arc = `${n4(box * cu.hug)}px`;
            if (!groups.has(arc)) groups.set(arc, []);
            groups.get(arc).push(s);
          }
          for (const [arc, list] of groups) emit(t2, r.ctx, list, d2(arc, "none", false, v.bang));
          report.arcs += sels.length;
        }
        else { emit(t2, r.ctx, sels, d2(fold(px * corner.scale, cu.hug), cornerShape(px), true, v.bang)); report.paths += sels.length; }
        report.radius += sels.length;
      } else if (v.kind === "zero") { emit(t1, r.ctx, sels, d1("round", "0px", v.bang)); emit(t2, r.ctx, sels, d2("0px", "none", false, v.bang)); report.zero += sels.length; }
      else if (v.kind === "inherit") { emit(t1, r.ctx, sels, d1(source, source, v.bang)); emit(t2, r.ctx, sels, d2(source, "none", false, v.bang)); report.inherit += sels.length; }
      else if (v.kind === "corners") {
        const wide = v.corners.map((c) => (ZERO_VALUE.test(c) ? "0px" : scaled(c)));
        emit(t1, r.ctx, sels, d1(`superellipse(${num(corner.k)})`, wide.join(" "), v.bang));
        const sizes = v.corners.map((c) => (ZERO_VALUE.test(c) ? 0 : known(c)));
        if (sizes.every((px) => px !== null && px < floor)) {
          emit(t2, r.ctx, sels, d2(sizes.map((px) => (px === 0 ? "0px" : `${n4(px * corner.scale * cu.hug)}px`)).join(" "), "none", false, v.bang));
          report.cornerArcs += sels.length;
        } else {
          const terms = v.corners.map((c) => { if (ZERO_VALUE.test(c)) return cornerTerms("0px", "0px", num(cu.m), num(cu.p)); const px = known(c); return px === null ? cornerTerms(boxOf(c), boxOf(c), num(cu.m), num(cu.p)) : folded(px * corner.scale, px * corner.rise, cu); });
          const hug = v.corners.map((c) => { if (ZERO_VALUE.test(c)) return "0px"; const px = known(c); return px === null ? `calc(${boxOf(c)} * ${num(cu.hug)})` : fold(px * corner.scale, cu.hug); });
          emit(t2, r.ctx, sels, d2(hug.join(" "), shapeCss(terms), true, v.bang));
        }
        report.corners += sels.length;
      } else { emit(t1, r.ctx, sels, d1("round", source, v.bang)); emit(t2, r.ctx, sels, d2(source, "none", false, v.bang)); report.own += sels.length; }
    }
    const still = (a) => pillSelectors.has(a) && !roundSelectors.has(a) && !(r.file === path.basename(G2_DESIGN) && recut.has(a));
    const recuts = r.decls.has("border-radius") && radiusOf(r.decls.get("border-radius")).kind !== "pill";
    const tall = recuts ? [] : sels.filter((s) => aliases(s).some(still) && !capped.includes(s));
    if (tall.length && (lengthOf(r, ["height", "block-size"]) !== null || lengthOf(r, ["min-height", "min-block-size"]) !== null)) {
      const narrowed = tall.map((s) => {
        if (!s.startsWith(G2_PREFIX + " ")) return s;
        const kept = aliases(s).filter(still);
        return kept.length === aliases(s).length ? s : `${G2_PREFIX} :is(${kept.join(", ")})`;
      });
      pillRules(r, narrowed, "");
      report.heights += tall.length;
    }
    const reach = sels.filter((s) => /::(?:before|after)$/.test(s));
    if (reach.length && OUTSIDE.some((prop) => r.decls.has(prop) && reaches(prop, r.decls.get(prop)))) {
      const hosts = [...new Set(reach.map((s) => s.replace(/::(?:before|after)$/, "")))].filter((s) => s && !/[\s>+~]$/.test(s));
      if (hosts.length) { emit(x2, r.ctx, hosts, "--g2-k: initial !important; --g2-f: initial !important;"); report.reach += hosts.length; for (const h of hosts) report.unclipped.add(h); }
    }
    if (r.decls.has("box-shadow") && outerShadow(r.decls.get("box-shadow"), definitions)) {
      const lifted = sels.filter((s) => r.file === path.basename(G2_DESIGN) || !flat.has(s.replace(/^\.flows-body\s+/, "")));
      if (lifted.length) emit(x2, r.ctx, lifted, "--g2-k: initial !important; --g2-f: initial !important;");
      report.lifted += lifted.length;
      for (const s of lifted) report.unclipped.add(s);
    }
    if (r.decls.has("clip-path")) {
      const [value] = important(r.decls.get("clip-path"));
      if (value === "none") throw new Error(`build-flows-glass: ${r.file}: ${sels.join(", ")} clears a clip path, which the path tier cannot tell from one it must keep`);
      emit(x2, r.ctx, sels, `clip-path: ${value} !important;`);
      report.clips += sels.length;
    }
    if (r.decls.has("outline-offset")) {
      const [value, bang] = important(r.decls.get("outline-offset"));
      if (!ZERO_VALUE.test(value) && !LENGTH.test(value)) throw new Error(`build-flows-glass: ${r.file}: an outline-offset the mirror cannot read as a length: ${sels.join(", ")} { outline-offset: ${value} }`);
      emit(t2, r.ctx, sels, `--g2-o: ${ZERO_VALUE.test(value) ? "0px" : value}${bang};`);
      report.rings += sels.length;
    }
  }
  for (const entry of heights) {
    const key = (entry.ctx || []).join(" ");
    const tall = tallest(entry.height || lookup(entry.selector, "h", key), entry.min || lookup(entry.selector, "n", key));
    if (tall) emit(t2, entry.ctx || [], [entry.selector], pillBody(tall, ""));
  }
  for (const s of ownClip) emit(x2, [], [s], "--g2-k: initial !important; --g2-f: initial !important;");
  const layer = (r) => (r.file === "flows-lux.css" ? 1 : /^flows-lux[\w-]*\.css$/.test(r.file) ? 2 : r.selectors.every((s) => s.includes(G2_FINAL)) ? 3 : 0);
  const finalShape = (r, value) => {
    if (r.decls.has("corner-shape")) return important(r.decls.get("corner-shape"))[0];
    const { kind } = radiusOf(value);
    return kind === "inherit" ? value : kind === "zero" || kind === "round" ? "round" : `superellipse(${num((kind === "pill" ? capsule : corner).k)})`;
  };
  const last = [...finals].sort((a, b) => layer(a) - layer(b)).filter((r) => !r.ctx.some((c) => OLD_TIER.test(c)));
  const settled = new Set();
  for (const r of last) {
    if (!r.decls.has("border-radius")) continue;
    const [stated, bang] = important(r.decls.get("border-radius")), value = boxes.get(stated) || stated;
    emit(t1, r.ctx, r.selectors, d1(finalShape(r, value), value, bang));
    emit(t2, r.ctx, r.selectors, d2(value, "none", false, bang));
    report.restated += r.selectors.length;
    for (const sel of r.selectors) settled.add(r.ctx.join(" ") + "\n" + sel);
  }
  report.final = settled.size;
  for (const r of last) {
    const ring = r.decls.has("outline-offset") ? important(r.decls.get("outline-offset"))[0] : null;
    if (ring !== null && (ZERO_VALUE.test(ring) || LENGTH.test(ring))) emit(t2, r.ctx, r.selectors, `--g2-o: ${ZERO_VALUE.test(ring) ? "0px" : ring};`);
  }
  report.unmeasured = [...missing].sort();
  report.unclipped = [...report.unclipped].sort();
  report.shapes = [...shapes.keys()];
  report.cut = [...cut].sort();

  const print = (list, indent, place) => {
    const lines = [];
    let open = [];
    const pad = () => indent + "  ".repeat(open.length);
    for (const item of list) {
      let same = 0;
      while (same < open.length && same < item.ctx.length && open[same] === item.ctx[same]) same++;
      while (open.length > same) { open = open.slice(0, -1); lines.push(pad() + "}"); }
      while (open.length < item.ctx.length) { lines.push(pad() + item.ctx[open.length] + " {"); open = [...open, item.ctx[open.length]]; }
      lines.push(pad() + item.selectors.map(place).join(", ") + " { " + item.body + " }");
    }
    while (open.length) { open = open.slice(0, -1); lines.push(pad() + "}"); }
    return lines;
  };

  const css = [
    '@property --g2-k { syntax: "*"; inherits: false; }',
    '@property --g2-f { syntax: "*"; inherits: false; }',
    '@property --g2-o { syntax: "<length>"; inherits: false; initial-value: 0px; }',
    "",
    `@supports ${G2_TIER1} {`,
    `  ${G2_PREFIX} {`,
    ...print(t1, "    ", nestSelector),
    "  }",
    "}",
    "",
    `@supports ${G2_TIER2} {`,
    `  ${G2_PREFIX} {`,
    `    ${[...shapes].map(([name, text]) => `${name}: ${text};`).join(" ")}`,
    ...print(t2, "    ", nestSelector),
    ...print(x2, "    ", nestSelector),
    "  }",
    `  ${G2_SCOPE} {`,
    `    ${cutList(report.cut).join(", ")} { clip-path: var(--g2-k); }`,
    "    :focus-visible { outline-offset: var(--g2-f, var(--g2-o)) !important; }",
    "  }",
    "}",
    "",
  ].join("\n");
  return { css, report };
}

export const GLASS_OUT = "assets/css/flows-glass.css";
export const GLASS_LENS = "assets/img/flows-glass.svg";
export const GLASS_SHELL = "assets/css/flows.css";
export const GLASS_SCALE = 2;
export const GLASS_PALETTE_SPREAD = 5;
export const GLASS_SAMPLES = 4;
export const GLASS_PALETTE_SLACK = 4;
export const GLASS_RIM_TIERS = "(corner-shape: superellipse(2)) or (clip-path: shape(from 0 min(1px, 50%), curve to 1px 0 with 0 0 / 0 0, hline to calc(100% - 1px), close))";
export const GLASS_DROP = "@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)";
export const GLASS_REFRACT = ':root:where([data-refract="1"]) ' + G2_PREFIX;

const SURFACE = (id, slab, radius, sides = "all") => Object.freeze({ id, slab, radius, sides });

export const GLASS_RIMS = Object.freeze([
  SURFACE("pane-22", "pane", 22),
  SURFACE("pane-14", "pane", 14),
  SURFACE("chrome-22", "chrome", 22),
  SURFACE("chrome-top", "chrome", 0, "top"),
  SURFACE("float-22", "float", 22),
  SURFACE("knob-6", "knob", 6),
  SURFACE("knob-8", "knob", 8),
  SURFACE("control-10", "control", 10),
]);

export const GLASS_LENSES = Object.freeze([
  SURFACE("knob-6", "knob", 6),
  SURFACE("knob-8", "knob", 8),
  SURFACE("float-22", "float", 22),
  SURFACE("chrome-top", "chrome", 0, "top"),
]);

export const GLASS_RADII = Object.freeze({ "--r-sm": 10, "--r-md": 14, "--r-lg": 22 });

export const GLASS_SHADED = Object.freeze(["pane-22", "pane-14", "chrome-22"]);
export const GLASS_SHADER_ON = ':root[data-glass="gl"]';
export const GLASS_SEEK = "--gl-seek";
export const GLASS_LENSED = "--gl-lens";
export const GLASS_LENS_VERSION = 1;

const plain = (v) => { const out = String(Number(Number(v).toFixed(6))); if (!/^-?\d+(\.\d+)?$/.test(out)) throw new Error("build-flows-glass: a number a stylesheet cannot carry as plain digits: " + v); return out; };

export function seekOf(design, ids = GLASS_SHADED) {
  const found = [];
  const rule = /^\s*([^{}@]+?)\s*\{([^{}]*)\}\s*$/;
  for (const line of design.split("\n")) {
    const m = rule.exec(line);
    if (!m) continue;
    const rim = /border-image:\s*var\(--gl-rim-([a-z0-9-]+)\s*,/.exec(m[2]);
    if (!rim || !ids.includes(rim[1])) continue;
    for (const sel of splitTop(m[1], ",")) {
      if (!sel.startsWith(G2_PREFIX + " ")) throw new Error("build-flows-glass: a rim rule outside the design prefix cannot be found by the shader: " + sel);
      const bare = sel.slice(G2_PREFIX.length + 1).replace(/"/g, "'");
      if (/::/.test(bare) || /[\\|]/.test(bare)) continue;
      if (!found.includes(bare)) found.push(bare);
    }
  }
  if (!found.length) throw new Error("build-flows-glass: the design sheet hands no surface a rim the shader takes");
  return found.join(", ");
}

export function lensList(field = FIELD, lighting = LIGHTING) {
  const role = G2_ROLES.pane, scene = sceneOf(field, lighting), probe = rimProbe();
  const surfaces = GLASS_SHADED.map((id) => { const s = GLASS_RIMS.find((r) => r.id === id); if (!s) throw new Error("build-flows-glass: no rim " + id); return s; });
  const glass = lensOf(surfaces[0].slab, surfaces[0].radius).glass;
  if (surfaces.some((s) => lensOf(s.slab, s.radius).glass !== glass) || LENSES.pane.glass !== glass) throw new Error("build-flows-glass: the shader's surfaces are not one glass");
  if (scene.lights.length !== 3 || field.base.length !== 4 || field.emitters.length !== 3) throw new Error("build-flows-glass: the shader is written for four ambient stops, three emitters and three lights");
  const eta = bandIndices(glass);
  return [
    GLASS_LENS_VERSION, role.scale, role.rise, role.k, RIM.quarter, eta.r, eta.g, eta.b,
    surfaces.length, ...surfaces.flatMap((s) => { const l = lensOf(s.slab, s.radius); return [s.radius, l.t, l.w]; }),
    ...scene.lights.flatMap((l) => [...l.at, l.size, ...l.colour.map((c) => c * l.radiance)]),
    RIM_PROBE.w, RIM_PROBE.h, RIM_PROBE.a, RIM_PROBE.k, RIM_PROBE.t, RIM_PROBE.lens, RIM_PROBE.row, RIM_PROBE.cells, ...RIM_PROBE.corner,
    ...probe.bar, RIM_PROBE.slack.shift, RIM_PROBE.slack.d, RIM_PROBE.slack.lit, probe.corner,
    ...probe.shifts.flatMap((three, i) => [...three, probe.lit[i]]),
  ];
}

export const lensCss = (field = FIELD, lighting = LIGHTING) => lensList(field, lighting).map(plain).join(" ");

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
}

const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };

function filterRows(width, height, bytes, bpp) {
  const stride = width * bpp;
  const out = Buffer.alloc((stride + 1) * height);
  const line = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const at = y * stride;
    let bestType = 0, bestSum = Infinity;
    const best = Buffer.alloc(stride);
    for (let type = 0; type < 5; type++) {
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? bytes[at + i - bpp] : 0, b = y ? bytes[at - stride + i] : 0, c = y && i >= bpp ? bytes[at - stride + i - bpp] : 0;
        const predicted = type === 0 ? 0 : type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : paeth(a, b, c);
        const v = (bytes[at + i] - predicted) & 255;
        line[i] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) { bestSum = sum; bestType = type; line.copy(best); }
    }
    out[y * (stride + 1)] = bestType;
    best.copy(out, y * (stride + 1) + 1);
  }
  return out;
}

const PNG_HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function encodePng({ width, height, colourType, bytes, palette = null }) {
  const bpp = colourType === 3 ? 1 : colourType === 2 ? 3 : 4;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colourType;
  const parts = [PNG_HEAD, chunk("IHDR", ihdr)];
  if (palette) {
    parts.push(chunk("PLTE", Buffer.from(palette.flatMap((p) => [p[0], p[1], p[2]]))));
    parts.push(chunk("tRNS", Buffer.from(palette.map((p) => p[3]))));
  }
  parts.push(chunk("IDAT", deflateSync(filterRows(width, height, bytes, bpp), { level: 9 })), chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}

export function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(PNG_HEAD)) throw new Error("build-flows-glass: not a png");
  let at = 8, width = 0, height = 0, colourType = 0, plte = null, trns = null;
  const data = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at), type = buf.toString("latin1", at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") { width = body.readUInt32BE(0); height = body.readUInt32BE(4); colourType = body[9]; }
    else if (type === "PLTE") plte = body;
    else if (type === "tRNS") trns = body;
    else if (type === "IDAT") data.push(body);
    at += 12 + len;
  }
  const bpp = colourType === 3 ? 1 : colourType === 2 ? 3 : 4, stride = width * bpp;
  const raw = inflateSync(Buffer.concat(data));
  const bytes = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const type = raw[y * (stride + 1)], from = y * (stride + 1) + 1, to = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? bytes[to + i - bpp] : 0, b = y ? bytes[to - stride + i] : 0, c = y && i >= bpp ? bytes[to - stride + i - bpp] : 0;
      const predicted = type === 0 ? 0 : type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : paeth(a, b, c);
      bytes[to + i] = (raw[from + i] + predicted) & 255;
    }
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (colourType === 3) { const k = bytes[i]; rgba[i * 4] = plte[k * 3]; rgba[i * 4 + 1] = plte[k * 3 + 1]; rgba[i * 4 + 2] = plte[k * 3 + 2]; rgba[i * 4 + 3] = trns && k < trns.length ? trns[k] : 255; }
    else if (colourType === 2) { rgba[i * 4] = bytes[i * 3]; rgba[i * 4 + 1] = bytes[i * 3 + 1]; rgba[i * 4 + 2] = bytes[i * 3 + 2]; rgba[i * 4 + 3] = 255; }
    else bytes.copy(rgba, i * 4, i * 4, i * 4 + 4);
  }
  return { width, height, rgba };
}

const PNG_URI = /data:image\/png;base64,([A-Za-z0-9+/=]+)/g;

export function pixelsOf(text) {
  return text.replace(PNG_URI, (m, b64) => {
    const { width, height, rgba } = decodePng(Buffer.from(b64, "base64"));
    return `png(${width}x${height}:${createHash("sha256").update(rgba).digest("hex")})`;
  });
}

const CORNER_N = exponentOf(G2_ROLES.pane.k);
const CORNER_SCALE = G2_ROLES.pane.scale;

export function tileOf(surface) {
  const slab = SLABS[surface.slab];
  if (!slab) throw new Error("build-flows-glass: no slab for " + surface.id);
  const box = surface.radius * CORNER_SCALE;
  return Object.freeze({ slab, box, size: Math.ceil(Math.max(box, slab.w) - 1e-9) });
}

const GRIDS = new Map();

export function cornerGrid(box, size, res, beyond = false) {
  const id = `${box}|${size}|${res}|${beyond}`;
  if (GRIDS.has(id)) return GRIDS.get(id);
  const n = size * res;
  const d = new Float64Array(n * n), ex = new Float64Array(n * n), ey = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / res, y = (j + 0.5) / res, at = j * n + i;
    if (!beyond && box > 0 && x < box && y < box && ((box - x) / box) ** CORNER_N + ((box - y) / box) ** CORNER_N > 1) { d[at] = -1; continue; }
    const f = cornerField(CORNER_N, [x, y], box, box);
    d[at] = f.d; ex[at] = f.e[0]; ey[at] = f.e[1];
  }
  const grid = { n, res, d, ex, ey };
  GRIDS.set(id, grid);
  return grid;
}

export function fieldAt(surface, x, y, width, height) {
  const { box } = tileOf(surface);
  if (surface.sides === "top") return { d: y, e: [0, -1] };
  const fx = x > width / 2, fy = y > height / 2;
  const f = cornerField(CORNER_N, [fx ? width - x : x, fy ? height - y : y], Math.min(box, width / 2), Math.min(box, height / 2));
  return { d: f.d, e: [fx ? -f.e[0] : f.e[0], fy ? -f.e[1] : f.e[1]] };
}

function sampler(surface, res) {
  const { box, size } = tileOf(surface);
  if (surface.sides === "top") return { cssW: 1, cssH: size, at: (i, j) => ({ d: (j + 0.5) / res, ex: 0, ey: -1 }) };
  const grid = cornerGrid(box, size, res);
  const n = grid.n, side = 2 * n + res;
  const out = { d: 0, ex: 0, ey: 0 };
  const at = (i, j) => {
    const fx = i >= n + res, fy = j >= n + res;
    const mx = i >= n && !fx, my = j >= n && !fy;
    if (mx && my) { out.d = size; out.ex = 0; out.ey = 0; return out; }
    const u = fx ? side - 1 - i : i, v = fy ? side - 1 - j : j;
    if (mx) { out.d = (v + 0.5) / res; out.ex = 0; out.ey = fy ? 1 : -1; return out; }
    if (my) { out.d = (u + 0.5) / res; out.ex = fx ? 1 : -1; out.ey = 0; return out; }
    const k = v * n + u;
    out.d = grid.d[k]; out.ex = fx ? -grid.ex[k] : grid.ex[k]; out.ey = fy ? -grid.ey[k] : grid.ey[k];
    return out;
  };
  return { cssW: 2 * size + 1, cssH: 2 * size + 1, at };
}

export function quantise(colours, spread = GLASS_PALETTE_SPREAD, limit = 255) {
  const span = (box) => {
    let widest = 0, axis = 0;
    for (let c = 0; c < 3; c++) {
      let lo = Infinity, hi = -Infinity;
      for (const k of box) { const v = colours[k * 3 + c]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (hi - lo > widest) { widest = hi - lo; axis = c; }
    }
    return { widest, axis };
  };
  const boxes = [{ items: Array.from({ length: colours.length / 3 }, (_, k) => k) }];
  Object.assign(boxes[0], span(boxes[0].items));
  while (boxes.length < limit) {
    let pick = -1;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].widest > spread && boxes[i].items.length > 1 && (pick < 0 || boxes[i].widest > boxes[pick].widest)) pick = i;
    if (pick < 0) break;
    const box = boxes[pick];
    const sorted = box.items.slice().sort((x, y) => colours[x * 3 + box.axis] - colours[y * 3 + box.axis] || x - y);
    const lo = colours[sorted[0] * 3 + box.axis], hi = colours[sorted[sorted.length - 1] * 3 + box.axis];
    const cut = (lo + hi) / 2;
    let at = sorted.findIndex((k) => colours[k * 3 + box.axis] > cut);
    if (at <= 0) at = sorted.length >> 1;
    const left = { items: sorted.slice(0, at) }, right = { items: sorted.slice(at) };
    Object.assign(left, span(left.items));
    Object.assign(right, span(right.items));
    boxes.splice(pick, 1, left, right);
  }
  return boxes.map((box) => {
    const mean = [0, 0, 0];
    for (const k of box.items) for (let c = 0; c < 3; c++) mean[c] += colours[k * 3 + c];
    return { items: box.items, mean: mean.map((v) => v / box.items.length) };
  });
}

export function rimImage(surface, scene = sceneOf(FIELD, LIGHTING), { scale = GLASS_SCALE, samples = GLASS_SAMPLES } = {}) {
  const { slab, size } = tileOf(surface);
  const field = sampler(surface, scale * samples);
  const { cssW, cssH } = field;
  const width = cssW * scale, height = cssH * scale;
  const where = [], colours = [];
  const e = [0, 0];
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const sum = [0, 0, 0];
    for (let v = 0; v < samples; v++) for (let u = 0; u < samples; u++) {
      const f = field.at(i * samples + u, j * samples + v);
      if (f.d <= 0 || f.d >= slab.w) continue;
      e[0] = f.ex; e[1] = f.ey;
      const p = rimPixel(f.d, e, slab, scene).linear;
      sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2];
    }
    const n = samples * samples;
    const pre = sum.map((c) => 255 * encode(c / n));
    if (Math.round(Math.max(pre[0], pre[1], pre[2])) === 0) continue;
    where.push(j * width + i);
    colours.push(pre[0], pre[1], pre[2]);
  }
  const boxes = quantise(colours).map((box) => {
    const alpha = Math.max(1, Math.round(Math.max(box.mean[0], box.mean[1], box.mean[2])));
    return { items: box.items, entry: [...box.mean.map((c) => Math.min(255, Math.round(255 * c / alpha))), alpha] };
  }).sort((x, y) => x.entry[3] - y.entry[3] || x.entry[0] - y.entry[0] || x.entry[1] - y.entry[1] || x.entry[2] - y.entry[2] || x.items[0] - y.items[0]);
  const palette = [[0, 0, 0, 0], ...boxes.map((box) => box.entry)];
  const bytes = Buffer.alloc(width * height);
  let worst = 0;
  boxes.forEach((box, k) => {
    const p = box.entry;
    for (const item of box.items) {
      bytes[where[item]] = k + 1;
      for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(colours[item * 3 + c] - p[c] * p[3] / 255));
    }
  });
  if (worst > GLASS_PALETTE_SLACK) throw new Error(`build-flows-glass: ${surface.id}: the palette moves a pixel by ${worst.toFixed(2)} code values, over ${GLASS_PALETTE_SLACK}`);
  return { width, height, cssW, cssH, size, scale, palette, bytes, worst, png: encodePng({ width, height, colourType: 3, bytes, palette }) };
}

const round = (v, digits) => Number(v.toFixed(digits));

export function lensScale(surface) {
  const { slab } = tileOf(surface);
  return round(2.1 * peak(slab, slabIndex(slab)).size, 3);
}

const lensByte = (v, scale) => Math.max(0, Math.min(255, Math.round(127.5 + 255 * v / scale)));

export function lensTile(surface, part, { index = slabIndex(SLABS[surface.slab]), sign = 1 } = {}) {
  const { slab, size, box } = tileOf(surface);
  const scale = lensScale(surface);
  const band = Math.ceil(slab.w - 1e-9);
  const corner = part.length === 2;
  const [width, height] = corner ? [size, size] : part === "top" || part === "bottom" ? [1, band] : [band, 1];
  const grid = corner ? cornerGrid(box, size, 1, true) : null;
  const bytes = Buffer.alloc(width * height * 3, 128);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    let d, e;
    if (part === "top") { d = j + 0.5; e = [0, -1]; }
    else if (part === "bottom") { d = height - j - 0.5; e = [0, 1]; }
    else if (part === "left") { d = i + 0.5; e = [-1, 0]; }
    else if (part === "right") { d = width - i - 0.5; e = [1, 0]; }
    else {
      const fx = part[1] === "r", fy = part[0] === "b";
      const k = (fy ? size - 1 - j : j) * size + (fx ? size - 1 - i : i);
      d = grid.d[k];
      e = [fx ? -grid.ex[k] : grid.ex[k], fy ? -grid.ey[k] : grid.ey[k]];
    }
    if (d === 0 || Math.abs(d) >= slab.w) continue;
    const v = bend(Math.abs(d), e, slab, index);
    const at = (j * width + i) * 3;
    bytes[at] = lensByte(sign * v[0], scale);
    bytes[at + 1] = lensByte(sign * v[1], scale);
  }
  return { width, height, bytes, png: encodePng({ width, height, colourType: 2, bytes }) };
}

const pngUri = (png) => "data:image/png;base64," + png.toString("base64");

const attributeUri = (svg) => "data:image/svg+xml," + encodeURIComponent(svg).replace(/%2F/g, "/").replace(/%3D/g, "=").replace(/%2B/g, "+").replace(/%3A/g, ":").replace(/%3B/g, ";").replace(/%2C/g, ",");

export function lensMapSvg(surface, { stretch = false, ...how } = {}) {
  const { slab, size } = tileOf(surface);
  const band = Math.ceil(slab.w - 1e-9);
  const img = (part, attrs) => `<image href="${pngUri(lensTile(surface, part, how).png)}" ${attrs}/>`;
  const far = (x, y, inner) => `<svg${x ? ' x="100%"' : ""}${y ? ' y="100%"' : ""} overflow="visible">${inner}</svg>`;
  const parts = ['<rect width="100%" height="100%" fill="rgb(128,128,128)"/>', img("top", `width="100%" height="${band}" preserveAspectRatio="none"`)];
  if (surface.sides !== "top") {
    parts.push(
      far(false, true, img("bottom", `y="-${band}" width="100%" height="${band}" preserveAspectRatio="none"`)),
      img("left", `width="${band}" height="100%" preserveAspectRatio="none"`),
      far(true, false, img("right", `x="-${band}" width="${band}" height="100%" preserveAspectRatio="none"`)),
      img("tl", `width="${size}" height="${size}"`),
      far(true, false, img("tr", `x="-${size}" width="${size}" height="${size}"`)),
      far(false, true, img("bl", `y="-${size}" width="${size}" height="${size}"`)),
      far(true, true, img("br", `x="-${size}" y="-${size}" width="${size}" height="${size}"`)),
    );
  }
  const frame = stretch ? ` viewBox="0 0 ${4 * size} ${4 * size}" preserveAspectRatio="none"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"${frame}>${parts.join("")}</svg>`;
}

export function lensFilter(surface, how = {}) {
  return `<filter id="${surface.id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feFlood flood-color="rgb(128,128,128)" result="n"/><feImage href="${attributeUri(lensMapSvg(surface, how))}" preserveAspectRatio="none" result="i"/><feMerge result="m"><feMergeNode in="n"/><feMergeNode in="i"/></feMerge><feDisplacementMap in="SourceGraphic" in2="m" scale="${lensScale(surface)}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
}

export const lensSheet = (filters) => `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0">${filters.join("")}</svg>\n`;

export const GLASS_GROUND = "--gl-ground";
export const GLASS_FIELD = "--gl-field";
export const GLASS_EAVE = "--gl-eave";
export const GLASS_YARD = "--gl-yard";
export const GLASS_ROOM = "--gl-room";
export const GLASS_RISE = "--gl-rise";
export const GLASS_DESIGN = "assets/css/flows-d2.css";

export const GROUND_RINGS = Object.freeze([0, 0.04, 0.08, 0.12, 0.16, 0.2, 0.25, 0.3, 0.36, 0.43, 0.52, 0.63, 0.78, 1, 1.35, 1.9, 2.8]);
export const GROUND_BANDS = 16;

export function groundModel(field = FIELD) {
  const code = (lin) => lin.map((v) => 255 * encode(v));
  const base = [];
  for (let k = 0; k <= GROUND_BANDS; k++) base.push({ at: k / GROUND_BANDS, rgb: code(ambient(k / GROUND_BANDS, field)).map((v) => round(v, 2)) });
  const pools = field.emitters.map((e) => {
    const under = ambient(Math.min(1, Math.max(0, e.y)), field), back = code(under), last = GROUND_RINGS.length - 1;
    const wanted = (ring) => { const f = field.flux * e.power * lamp((ring * ring) / (field.height * field.height)); return code(under.map((v, c) => v + f * decode(e.rgb[c] / 255))); };
    const peakWant = wanted(0), most = Math.max(e.power, ...peakWant.map((v, c) => 1.02 * (v - back[c]) / (255 - back[c])));
    const rgb = peakWant.map((v, c) => Math.min(255, Math.max(0, Math.round(back[c] + (v - back[c]) / most))));
    const stops = GROUND_RINGS.map((ring, k) => {
      const want = wanted(ring);
      let up = 0, down = 0;
      for (let c = 0; c < 3; c++) { up += (want[c] - back[c]) * (rgb[c] - back[c]); down += (rgb[c] - back[c]) ** 2; }
      return { at: ring, alpha: k === last ? 0 : round(Math.max(0, up / down), 4) };
    });
    return { x: e.x, y: e.y, rx: e.rx, ry: e.ry, rgb, stops };
  });
  return { base, pools };
}

export function modelAt(model, u, v) {
  const b = model.base;
  let i = 1;
  while (i < b.length - 1 && v > b[i].at) i++;
  const k = Math.min(1, Math.max(0, (v - b[i - 1].at) / (b[i].at - b[i - 1].at)));
  let out = b[i - 1].rgb.map((x, c) => x + (b[i].rgb[c] - x) * k);
  for (const p of [...model.pools].reverse()) {
    const ring = Math.hypot((u - p.x) / p.rx, (v - p.y) / p.ry), s = p.stops;
    let n = 1;
    while (n < s.length - 1 && ring > s[n].at) n++;
    const alpha = ring >= s[s.length - 1].at ? s[s.length - 1].alpha : s[n - 1].alpha + (s[n].alpha - s[n - 1].alpha) * (ring - s[n - 1].at) / (s[n].at - s[n - 1].at);
    out = out.map((x, c) => x * (1 - alpha) + p.rgb[c] * alpha);
  }
  return out;
}

export function groundCss(field = FIELD) {
  const pct = (v) => String(round(v * 100, 4)) + "%";
  const { base, pools } = groundModel(field);
  const rings = pools.map((p) => `radial-gradient(${pct(p.rx)} ${pct(p.ry)} at ${pct(p.x)} ${pct(p.y)}, ${p.stops.map((s) => `rgba(${p.rgb.join(", ")}, ${s.alpha}) ${pct(s.at)}`).join(", ")})`);
  return [...rings, `linear-gradient(180deg, ${base.map((s) => `rgb(${s.rgb.join(", ")}) ${pct(s.at)}`).join(", ")})`].join(", ");
}

export const fieldCss = (field = FIELD) => fieldList(field).map(String).join(" ");

export const GROUND_OUT = "assets/css/ground.css";
export const GROUND_CANVAS = "body > .fx-ground";

export const SITE_PREFIX = "body:not(.flows-body)";
const SITE_SURFACE = (rim, slab, radius, shade, selectors) => Object.freeze({ rim, slab, radius, shade, selectors: Object.freeze(selectors) });
export const SITE_GLASS = Object.freeze([
  SITE_SURFACE("pane-22", "pane", 22, true, [".today", ".path-card", ".model-card", ".project-card", ".review-app", ".review-brief", ".placement-app", ".project-workbench", ".course-head", ".course-nav"]),
  SITE_SURFACE("pane-22", "pane", 22, false, [".method-grid", ".review-explainer ol", ".stage__guide"]),
  SITE_SURFACE("pane-14", "pane", 14, true, [".account", ".dashboard-review", ".today__project", ".post-empty"]),
  SITE_SURFACE("pane-14", "pane", 14, false, [".skill-course", ".placement-bands li", ".stage__work .cell", ".stage__work .quiz"]),
  SITE_SURFACE("control-10", "control", 10, false, [".skill-chip", ".global-search", ".course-search", ".session-control", ".project-task label"]),
]);
export const SITE_CLEAR = Object.freeze([".project-workbench__bar", ".project-workbench .cell__bar", ".stage__work .cell__bar", ".stage__guide .callout"]);
export const SITE_LINKS = Object.freeze([".model-card", ".project-card", ".dashboard-review", ".today__project"]);
export const SITE_LIFT = Object.freeze([".model-card", ".project-card", ".path-card", ".dashboard-review", ".today__project"]);
export const SITE_STATUS = Object.freeze([
  Object.freeze({ selector: '.model-card[data-status="in-progress"]', ring: "color-mix(in srgb, var(--gold-harvest) 42%, transparent)" }),
  Object.freeze({ selector: '.model-card[data-status="completed"]', ring: "color-mix(in srgb, #7fd17f 30%, transparent)" }),
]);
export const SITE_HOVER_RING = "color-mix(in srgb, var(--gold-harvest) 45%, transparent)";
export const SITE_SLAB_TOKENS = Object.freeze({ pane: "--site-pane", control: "--site-ctl" });
export const SITE_SLAB_PLAIN = Object.freeze({ pane: "--bg-elev", control: "--bg-deep" });

const siteList = (selectors) => `${SITE_PREFIX} :is(${selectors.join(", ")})`;
const siteOf = (pick) => SITE_GLASS.filter(pick).flatMap((s) => s.selectors);

export function siteGlassCss({ tint, frost, rims, lens, sep }) {
  const corner = G2_ROLES.pane, cu = unitCorner(exponentOf(corner.k)), floor = pathFloor(corner);
  const radii = [...new Set(SITE_GLASS.map((s) => s.radius))];
  const at = (radius) => siteOf((s) => s.radius === radius);
  const slabs = [...new Set(SITE_GLASS.map((s) => s.slab))];
  const shaded = siteOf((s) => s.shade);
  if (shaded.some((sel) => !SITE_GLASS.find((s) => s.selectors.includes(sel) && GLASS_SHADED.includes(s.rim)))) throw new Error("build-flows-glass: a site surface the shader seeks has a rim the shader does not take");
  for (const s of SITE_GLASS) if (!rims[s.rim]) throw new Error("build-flows-glass: the site asks for a rim the build did not cut: " + s.rim);
  const clipped = radii.filter((r) => r >= floor);
  const edge = `inset 0 0 0 1px color-mix(in srgb, var(--site-sep) 60%, transparent)`;
  const lines = [
    `${SITE_PREFIX} {`,
    `  --site-sep: ${sep};`,
    ...slabs.map((slab) => `  ${SITE_SLAB_TOKENS[slab]}: ${tint[slab]};`),
    ...slabs.map((slab) => `  --site-frost-${slab}: ${frost[slab]};`),
    `  ${GLASS_LENSED}: ${lens};`,
    `  ${GLASS_SEEK}: "${GLASS_SHADED.join(" ")}|${shaded.join(", ")}";`,
    "}",
    ...slabs.map((slab) => `${siteList(siteOf((s) => s.slab === slab))} { background: var(${SITE_SLAB_TOKENS[slab]}, var(${SITE_SLAB_PLAIN[slab]})); -webkit-backdrop-filter: var(--site-frost-${slab}, none); backdrop-filter: var(--site-frost-${slab}, none); }`),
    `${siteList(SITE_CLEAR)} { background: transparent; }`,
    ...radii.map((r) => `${siteList(at(r))} { border-radius: ${r}px; }`),
    `@supports ${G2_TIER1} {`,
    ...radii.map((r) => `  ${siteList(at(r))} { corner-shape: superellipse(${num(corner.k)}); border-radius: ${n4(r * corner.scale)}px; }`),
    "}",
    `@supports ${G2_TIER2} {`,
    ...radii.map((r) => (r >= floor
      ? `  ${siteList(at(r))} { border-radius: ${fold(r * corner.scale, cu.hug)}; clip-path: ${shapeCss(folded(r * corner.scale, r * corner.rise, cu))}; }`
      : `  ${siteList(at(r))} { border-radius: ${n4(r * corner.scale * cu.hug)}px; }`)),
    `  ${siteList(SITE_LINKS.filter((sel) => clipped.some((r) => at(r).includes(sel))))}:focus-visible { outline-offset: ${G2_RING_INSIDE}; }`,
    "}",
    `@supports ${GLASS_RIM_TIERS} {`,
    `  ${SITE_PREFIX} {`,
    `    --site-edge: ${edge};`,
    ...SITE_GLASS.map((s) => s.rim).filter((id, i, all) => all.indexOf(id) === i).concat(GLASS_SHADED).filter((id, i, all) => all.indexOf(id) === i).map((id) => `    --gl-rim-${id}: ${rims[id]};`),
    "  }",
    ...[...new Set(SITE_GLASS.map((s) => s.rim))].map((id) => `  ${siteList(siteOf((s) => s.rim === id))} { border-image: var(--gl-rim-${id}, none); box-shadow: var(--site-edge, none); }`),
    ...SITE_STATUS.map((st) => `  ${SITE_PREFIX} ${st.selector} { box-shadow: inset 0 0 0 1px ${st.ring}, var(--site-edge, none); }`),
    `  ${siteList(SITE_LIFT)}:hover { box-shadow: inset 0 0 0 1px ${SITE_HOVER_RING}, var(--site-edge, none); }`,
    "}",
    `${GLASS_SHADER_ON} ${SITE_PREFIX} [data-gl] { border-image-width: 0 !important; }`,
    `${GLASS_DROP} {`,
    `  ${SITE_PREFIX} { ${[...slabs.map((slab) => SITE_SLAB_TOKENS[slab]), ...slabs.map((slab) => `--site-frost-${slab}`), "--site-edge", GLASS_LENSED, GLASS_SEEK, ...GLASS_SHADED.map((id) => `--gl-rim-${id}`), ...SITE_GLASS.map((s) => `--gl-rim-${s.rim}`)].filter((n, i, all) => all.indexOf(n) === i).map((n) => `${n}: initial;`).join(" ")} }`,
    "}",
  ];
  return lines;
}

export const siteGroundCss = (field = FIELD, glass = []) => [
  ":root {",
  `  --ground: ${groundCss(field)};`,
  `  ${GLASS_FIELD}: ${fieldCss(field)};`,
  "}",
  `${GROUND_CANVAS} { position: fixed; left: 0; top: 0; z-index: -2; width: 100%; height: 100%; height: 100lvh; max-width: none; pointer-events: none; opacity: 0; transition: opacity var(--dur-fade-slow, 600ms) linear; }`,
  `body[data-ground="on"] > .fx-ground { opacity: 1; }`,
  `${GLASS_DROP} {`,
  `  :root { --ground: var(--ground-base); ${GLASS_FIELD}: initial; }`,
  `  ${GROUND_CANVAS} { display: none; }`,
  "}",
  ...glass,
  "",
].join("\n");

export const GLASS_ROOT = `:root:has(> ${G2_PREFIX})`;
export const GLASS_POOLS = Object.freeze(["--aur-1", "--aur-2", "--aur-3"]);

export function poolCss(field = FIELD) {
  if (field.emitters.length !== GLASS_POOLS.length) throw new Error(`build-flows-glass: the orb reads ${GLASS_POOLS.length} pools and the field has ${field.emitters.length}`);
  return field.emitters.map((e, i) => `${GLASS_POOLS[i]}: rgba(${e.rgb.join(", ")}, ${e.power});`).join(" ");
}

export const GLASS_CLIENT = "assets/js/flows-glass.js";
export const GLASS_MIRROR = Object.freeze(["decode", "encode", "linear", "hash", "lamp", "threshold", "encodeTable", "codeOf", "ambient", "twinkle", "fieldOf", "gridOf", "layout", "painter", "eaveGrid", "lookOf", "sprig", "hung", "eaveScene", "yardOf", "yardScene", "cover", "eavePainter", "stripsOf", "atlasOf", "fieldUniforms"]);
export const GLASS_TABLES = Object.freeze(["ATLAS"]);
export const GLASS_SHADER = Object.freeze({ RIM_VS: "RIM_VERTEX", RIM_FS: "RIM_FRAGMENT" });

export const shaderText = (source) => source.split("\n").map((line) => line.trim()).filter(Boolean).join("\n") + "\n";
export const GLASS_CLIENT_OPEN = '(() => {\n  "use strict";\n';
export const GLASS_CLIENT_ROLES = '  if (typeof document === "undefined") {\n';

export function mirrorOf(names = GLASS_MIRROR, from = OPTICS) {
  const parts = [`const ENCODE_STEPS = ${from.ENCODE_STEPS};`];
  for (const name of GLASS_TABLES) parts.push(`const ${name} = ${JSON.stringify(from[name])};`);
  for (const [as, name] of Object.entries(GLASS_SHADER)) {
    if (typeof from[name] !== "string") throw new Error(`build-flows-glass: ${name} is not a shader source of the optics leaf`);
    parts.push(`const ${as} = ${JSON.stringify(shaderText(from[name]))};`);
  }
  for (const name of names) {
    if (typeof from[name] !== "function") throw new Error(`build-flows-glass: ${name} is not a function of the optics leaf, so the client cannot mirror it`);
    const src = String(from[name]);
    parts.push(/^function\s/.test(src) ? src : `const ${name} = ${src};`);
  }
  return parts.join("\n").split("\n").map((line) => (line ? "  " + line : line)).join("\n") + "\n";
}

export function clientWith(text, mirror = mirrorOf()) {
  const at = text.indexOf(GLASS_CLIENT_ROLES);
  if (!text.startsWith(GLASS_CLIENT_OPEN) || at < 0 || text.indexOf(GLASS_CLIENT_ROLES, at + 1) >= 0) throw new Error(`build-flows-glass: ${GLASS_CLIENT} must open with its strict wrapper and hold its two roles once`);
  return GLASS_CLIENT_OPEN + mirror + text.slice(at);
}

const tokenOf = (css, name) => {
  const m = new RegExp(`(?:^|[\\s;{])${name}:\\s*([^;]+);`).exec(css);
  if (!m) throw new Error(`build-flows-glass: ${GLASS_SHELL} has no ${name}`);
  return m[1].replace(/\s+/g, " ").trim();
};

const alphaOf = (value) => {
  const m = /rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)/.exec(value);
  if (!m) throw new Error("build-flows-glass: no alpha in " + value);
  return Number(m[1]);
};

export const GLASS_TINTS = Object.freeze({ thin: "--mat-thin", chrome: "--mat-chrome", pane: "--mat-regular", float: "--mat-thick", knob: "--glass-knob", control: "--glass-ctl" });
export const GLASS_TINT_SLACK = 0.005;

export function buildOptics({ root = ROOT, field = FIELD, lighting = LIGHTING } = {}) {
  const shell = readFileSync(path.join(root, GLASS_SHELL), "utf8");
  const version = readFileSync(path.join(root, "assets/version.txt"), "utf8").trim();
  const design = readFileSync(path.join(root, GLASS_DESIGN), "utf8");
  if (/--snow-ground\s*:/.test(shell) || !design.includes(`${G2_PREFIX} { --ground: var(${GLASS_GROUND}); }`)) throw new Error(`build-flows-glass: the design sheet must paint the generated ground, ${G2_PREFIX} { --ground: var(${GLASS_GROUND}); }, and the shell must not declare a second one`);
  if (fieldList(field).some((v) => !Number.isFinite(v) || /e/.test(String(v)))) throw new Error("build-flows-glass: the field's list holds a number a stylesheet cannot carry as plain digits");
  for (const [token, px] of Object.entries(GLASS_RADII)) {
    if (tokenOf(shell, token) !== px + "px") throw new Error(`build-flows-glass: ${token} is ${tokenOf(shell, token)}, the glass tiles were cut for ${px}px`);
  }
  const tints = {};
  for (const [slab, token] of Object.entries(GLASS_TINTS)) {
    const sheet = alphaOf(tokenOf(shell, token)), model = slabTint(SLABS[slab]);
    if (Math.abs(sheet - model) > GLASS_TINT_SLACK) throw new Error(`build-flows-glass: ${token} is ${sheet}, the ${slab} slab absorbs ${model.toFixed(4)}`);
    tints[slab] = { token, sheet, model };
  }
  const regular = tokenOf(shell, "--mat-blur"), thick = tokenOf(shell, "--mat-blur-thick"), clear = tokenOf(shell, "--glass-lens");
  const frostOf = (slab, like) => {
    if (!/^blur\([\d.]+px\)/.test(like)) throw new Error("build-flows-glass: a material filter that does not start with its blur: " + like);
    return like.replace(/^blur\([\d.]+px\)/, `blur(${round(slabFrost(SLABS[slab]), 2)}px)`);
  };
  const frost = { thin: frostOf("thin", regular), chrome: frostOf("chrome", regular), pane: frostOf("pane", regular), float: frostOf("float", thick), knob: frostOf("knob", clear), control: frostOf("control", clear) };
  if (frost.pane !== regular) throw new Error(`build-flows-glass: --mat-blur is ${regular}, the pane slab scatters ${frost.pane}`);

  const scene = sceneOf(field, lighting);
  const rims = GLASS_RIMS.map((surface) => ({ surface, image: rimImage(surface, scene) }));
  const svg = lensSheet(GLASS_LENSES.map((surface) => lensFilter(surface)));
  const lensUrl = (id) => `url("/${GLASS_LENS}?v=${version}#${id}")`;
  const names = [];
  const decl = (name, value) => { if (!names.includes(name)) names.push(name); return `  ${name}: ${value};`; };
  const rimValue = ({ surface, image }) => {
    const slice = image.size * image.scale;
    return surface.sides === "top"
      ? `url("${pngUri(image.png)}") ${slice} 0 0 0 / ${image.size}px 0 0 0`
      : `url("${pngUri(image.png)}") ${slice} / ${image.size}px`;
  };
  const kept = [];
  const point = (name, value) => { if (!kept.includes(name)) kept.push(name); return `  ${name}: ${value};`; };
  const css = [
    `${G2_PREFIX} {`,
    ...Object.entries(frost).map(([slab, value]) => decl(`--gl-frost-${slab}`, value)),
    ...GLASS_LENSES.map((s) => decl(`--gl-back-${s.id}`, `var(--gl-frost-${s.slab})`)),
    decl(GLASS_GROUND, groundCss(field)),
    decl(GLASS_FIELD, fieldCss(field)),
    decl(GLASS_EAVE, field.garland.band + "px"),
    decl(GLASS_YARD, field.yard.band + "px"),
    decl(GLASS_ROOM, field.yard.room + "px"),
    decl(GLASS_RISE, field.garland.rise + "s"),
    decl(GLASS_LENSED, lensCss(field, lighting)),
    decl(GLASS_SEEK, `"${GLASS_SHADED.join(" ")}|${seekOf(design)}"`),
    point("--mat-blur-thick", "var(--gl-frost-float)"),
    point("--glass-lens", "var(--gl-frost-knob)"),
    "}",
    `${GLASS_REFRACT} {`,
    ...GLASS_LENSES.map((s) => decl(`--gl-back-${s.id}`, `var(--gl-frost-${s.slab}) ${lensUrl(s.id)}`)),
    "}",
    `${GLASS_ROOT} { ${poolCss(field)} }`,
    `${GLASS_SHADER_ON} ${G2_PREFIX} [data-gl] { border-image-width: 0 !important; }`,
    `@supports ${GLASS_RIM_TIERS} {`,
    `  ${G2_PREFIX} {`,
    "  " + decl("--gl-edge", "inset 0 0 0 1px color-mix(in srgb, var(--sep) 60%, transparent)"),
    ...rims.map((r) => "  " + decl(`--gl-rim-${r.surface.id}`, rimValue(r))),
    "  " + point("--mat-edge", "var(--gl-edge)"),
    "  " + point("--glass-chrome-edge", "inset 0 0 0 0.5px var(--sep)"),
    "  " + point("--glass-knob-edge", "0 0 0 0.5px color-mix(in srgb, var(--sep-strong) 71%, transparent), 0 4px 12px -4px var(--scrim)"),
    "  " + point("--glass-sheen", "linear-gradient(transparent, transparent)"),
    "  }",
    "}",
    `${GLASS_DROP} {`,
    `  ${G2_PREFIX}, ${GLASS_REFRACT} { ${names.map((n) => `${n}: initial;`).join(" ")} ${kept.map((n) => `${n}: inherit;`).join(" ")} }`,
    `  ${GLASS_ROOT} { ${GLASS_POOLS.map((n) => `${n}: transparent;`).join(" ")} }`,
    "}",
    "",
  ].join("\n");
  const report = {
    version, tints, frost, names, kept,
    rims: rims.map((r) => ({ id: r.surface.id, px: `${r.image.width}x${r.image.height}`, bytes: r.image.png.length, palette: r.image.palette.length, worst: r.image.worst })),
    lenses: GLASS_LENSES.map((s) => ({ id: s.id, scale: lensScale(s) })),
    ground: { bytes: groundCss(field).length, numbers: fieldList(field).length },
    shader: { numbers: lensList(field, lighting).length, seek: seekOf(design), vertex: shaderText(RIM_VERTEX).length, fragment: shaderText(RIM_FRAGMENT).length },
  };
  const site = siteGroundCss(field, siteGlassCss({
    tint: { pane: tokenOf(shell, GLASS_TINTS.pane), control: tokenOf(shell, GLASS_TINTS.control) },
    frost, lens: lensCss(field, lighting), sep: tokenOf(shell, "--sep"),
    rims: Object.fromEntries(rims.map((r) => [r.surface.id, rimValue(r)])),
  }));
  report.site = { bytes: site.length, surfaces: SITE_GLASS.reduce((n, s) => n + s.selectors.length, 0), shaded: SITE_GLASS.filter((s) => s.shade).reduce((n, s) => n + s.selectors.length, 0) };
  return { css, svg, site, report };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { css, report } = await buildGlass();
  const optics = buildOptics();
  const read = (file) => { try { return readFileSync(path.join(ROOT, file), "utf8"); } catch { return null; } };
  const before = read(G2_OUT);
  if (report.unmeasured.length) {
    console.error(`${G2_OUT}: ${report.unmeasured.length} pill selectors have no height the mirror can read; add each to G2_PILL_HEIGHTS or G2_CIRCLES:\n  ${report.unmeasured.join("\n  ")}`);
    process.exit(1);
  }
  const made = [[GLASS_OUT, optics.css], [GLASS_LENS, optics.svg], [GROUND_OUT, optics.site]];
  const clientBefore = read(GLASS_CLIENT), client = clientBefore === null ? null : clientWith(clientBefore);
  if (process.argv.includes("--check")) {
    if (before !== css) { console.error(`${G2_OUT} is stale: run node scripts/build-flows-glass.mjs`); process.exit(1); }
    if (client === null || client !== clientBefore) { console.error(`${GLASS_CLIENT} is stale: its copy of the leaf's ground functions differs from the leaf; run node scripts/build-flows-glass.mjs`); process.exit(1); }
    for (const [file, text] of made) {
      const kept = read(file);
      if (kept === null || pixelsOf(kept) !== pixelsOf(text)) { console.error(`${file} is stale: run node scripts/build-flows-glass.mjs`); process.exit(1); }
    }
    console.log(`${G2_OUT} is current (${css.length} bytes); ${made.map(([file, text]) => `${file} is current (${text.length} bytes)`).join("; ")}`);
  } else {
    writeFileSync(path.join(ROOT, G2_OUT), css);
    console.log(`${G2_OUT}: ${css.length} bytes${before === css ? ", unchanged" : ""}; ${report.radius} corner (${report.paths} on the path, ${report.arcs} on the hugging arc under ${report.floor.toFixed(2)} px, ${report.loose} with a radius only the page knows), ${report.pill} pill (${report.pillPaths} rules on the path, ${report.pillArcs} on the arc under ${report.pillFloor.toFixed(1)} px of height, ${report.pillLoose} with a height only the page knows, ${report.pillPlain} with none stated), ${report.round} round, ${report.zero} zero, ${report.inherit} inherit, ${report.corners} four-corner and ${report.own} own selectors mirrored from ${report.files.length} sheets; ${report.shapes.length} path shapes; ${report.clips} clip paths and ${report.rings} focus ring offsets kept; ${report.reach} hosts of a part that reaches outside and ${report.lifted} selectors with an outer shadow left unclipped`);
    for (const [file, text] of made) {
      const kept = read(file);
      const same = kept !== null && pixelsOf(kept) === pixelsOf(text);
      if (!same) writeFileSync(path.join(ROOT, file), text);
      console.log(`${file}: ${(same ? kept : text).length} bytes${same ? ", unchanged" : ""}`);
    }
    console.log(`rims: ${optics.report.rims.map((r) => `${r.id} ${r.px} ${r.bytes} B, ${r.palette} colours, worst ${r.worst.toFixed(2)}`).join("; ")}`);
    console.log(`lenses: ${optics.report.lenses.map((l) => `${l.id} scale ${l.scale}`).join("; ")}`);
    console.log(`ground: first paint as ${optics.report.ground.bytes} B of gradients; the field's table as ${optics.report.ground.numbers} numbers`);
    console.log(`site: ${optics.report.site.surfaces} glass surfaces on the site's own pages, ${optics.report.site.shaded} of them sought by the shader; ${optics.report.site.bytes} B of ground and glass`);
    console.log(`shader: ${optics.report.shader.numbers} numbers; fragment ${optics.report.shader.fragment} B, vertex ${optics.report.shader.vertex} B; seeks ${optics.report.shader.seek}`);
    if (client !== null && client !== clientBefore) writeFileSync(path.join(ROOT, GLASS_CLIENT), client);
    console.log(`${GLASS_CLIENT}: ${client === null ? "missing" : `${client.length} bytes${client === clientBefore ? ", unchanged" : ""}; ${GLASS_MIRROR.length} functions mirrored from the leaf`}`);
  }
}
