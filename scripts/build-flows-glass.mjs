import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import { G2_ROLES, G2_ROUND, cornerField, cornerTerms, exponentOf, pathFloor, roleTable, shapeCss, unitCorner } from "../shared/flows-g2.js";
import { FIELD, LIGHTING, SLABS, bend, encode, peak, rimPixel, sceneOf, slabFrost, slabIndex, slabTint } from "../shared/flows-optics.js";
import * as PAGES from "../shared/flows-pages.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const G2_OUT = "assets/css/flows-g2.css";
export const G2_DESIGN = "assets/css/flows-d2.css";
export const G2_PREFIX = '.flows-body[data-design="2"]';
export const G2_SCOPE = `@scope (${G2_PREFIX}) to (svg > *)`;
export const G2_TIER1 = "(corner-shape: superellipse(2))";
export const G2_TIER2 = "(not (corner-shape: superellipse(2))) and (clip-path: shape(from 0 min(1px, 50%), curve to 1px 0 with 0 0 / 0 0, hline to calc(100% - 1px), close))";

export const G2_CIRCLES = Object.freeze([]);

export const G2_PILL_HEIGHTS = Object.freeze([
  Object.freeze({ selector: ".fn-fresh", min: "32px" }),
  Object.freeze({ selector: ".ui-calib", min: "24px" }),
  Object.freeze({ selector: '.flows-body[data-design="2"] .fx-bar .ui-fresh', min: "44px", ctx: Object.freeze(["@media (max-width: 599.98px)"]) }),
]);

export const G2_OWN_CLIP = Object.freeze([".mk-mt", ".mk-mt-b", ".mk-mt-d", ".mk-mt-f", ".mk-mt-u", ".mk-track", ".tl-pop-t", ".vd-bar", ".ftg-ft", ".ft-gchart"]);

const PILL_VALUE = /^(?:var\(--r-pill\)|9{2,}px|100vmax|100vh|1e\dpx)$/;
const ZERO_VALUE = /^0(?:px|%|em|rem)?$/;
const KEYWORD = /^(?:inherit|unset|revert|revert-layer)$/;
const INITIAL = /^initial$/;
const SKIP_AT = /^@(?:keyframes|font-face|property|position-try|counter-style|page|font-feature-values)\b/;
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

export function parseRules(text, file) {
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
        const selectors = splitTop(prelude, ",").filter((s) => !ENGINE_PART.test(s));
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

const lastCompound = (sel) => {
  let depth = 0, from = 0;
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (depth === 0 && /[\s>+~]/.test(ch)) from = i + 1;
  }
  return sel.slice(from);
};

const topLevel = (text) => {
  let depth = 0, out = "";
  for (const ch of text) {
    if (ch === "(" || ch === "[") { depth++; out += depth === 1 ? ch : " "; }
    else if (ch === ")" || ch === "]") { depth--; out += depth === 0 ? ch : " "; }
    else out += depth === 0 ? ch : " ";
  }
  return out;
};

export function entriesOf(selector) {
  const subject = lastCompound(selector);
  const at = topLevel(subject).indexOf("::");
  const head = at < 0 ? subject : subject.slice(0, at);
  const part = at < 0 ? "" : (/^::[\w-]+/.exec(subject.slice(at)) || [""])[0];
  const one = (complex, exact) => {
    const top = topLevel(lastCompound(complex));
    const cls = /\.[\w-]+/.exec(top);
    if (cls) return cls[0] + part;
    const id = /#[\w-]+/.exec(top);
    if (id) return `:where(${id[0]})${part}`;
    return `:where(${exact.startsWith(G2_PREFIX + " ") ? exact.slice(G2_PREFIX.length + 1) : exact})${part}`;
  };
  const list = /^:(?:is|where)\(/.exec(head);
  if (list && blockEndParen(head, list[0].length - 1) === head.length - 1) {
    const left = selector.slice(0, selector.length - subject.length);
    return [...new Set(splitTop(head.slice(list[0].length, -1), ",").map((arg) => one(arg, lastCompound(arg) === arg ? left + arg : arg)))];
  }
  return [one(head, at < 0 ? selector : selector.slice(0, selector.length - (subject.length - at)))];
}

function blockEndParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") { depth--; if (depth === 0) return i; }
  }
  throw new Error("build-flows-glass: an unclosed parenthesis in " + text);
}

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

const poly = (c, q = "var(--g2-q)") => {
  const term = (n, tail) => (n === 0 ? "" : ` ${n < 0 ? "-" : "+"} ${Number(Math.abs(n).toFixed(6))}${tail}`);
  return `calc(${Number(c[0].toFixed(6))}${term(c[1], ` * ${q}`)}${term(c[2], ` * ${q} * ${q}`)})`;
};

function sheetOrder(root, pages) {
  const dir = path.join(root, "assets/css");
  const all = readdirSync(dir).filter((f) => f.endsWith(".css") && (f === "base.css" || f.startsWith("flows")) && "assets/css/" + f !== G2_OUT && "assets/css/" + f !== GLASS_OUT).sort();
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

export async function buildGlass({ root = ROOT, circles = G2_CIRCLES, heights = G2_PILL_HEIGHTS, ownClip = G2_OWN_CLIP, direct = false, literal = false, gate = false, floorAt = null, clipPills = true } = {}) {
  const pages = [];
  for (const [name, fn] of Object.entries(PAGES.FLOWS_PAGES)) {
    if (typeof fn !== "function" || !/Page$/.test(name)) continue;
    for (const args of [{ side: "long" }, { page: "wires" }]) {
      try { pages.push(String(fn({ username: "g2", owner: true, research: true, scenes: true, net: true, shadow: true, voldesk: true, layers: true, ticker: "AAPL", ...args }))); } catch { continue; }
    }
  }
  const files = sheetOrder(root, pages);
  const rules = files.flatMap((f) => parseRules(readFileSync(path.join(root, "assets/css", f), "utf8"), f));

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
  const measured = new Set(heights.map((h) => h.selector));
  const design = path.basename(G2_DESIGN);
  for (const r of rules) {
    if (r.file !== design || r.ctx.length || !r.decls.has("border-radius")) continue;
    if (!["corner", "zero", "round"].includes(radiusOf(r.decls.get("border-radius")).kind)) continue;
    for (const s of r.selectors) if (s.startsWith(G2_PREFIX + " ")) for (const a of aliases(s)) measured.add(a);
  }

  const report = { files, radius: 0, zero: 0, pill: 0, round: 0, corners: 0, own: 0, inherit: 0, heights: 0, clips: 0, rings: 0, reach: 0, arcs: 0, keys: [], unclipped: new Set(ownClip), pillSelectors: [...pillSelectors].filter((s) => !roundSelectors.has(s)).sort(), roundSelectors: [...roundSelectors].sort(), unmeasured: [], skipped: [] };
  const stream = [];
  const tier1 = [], tier2 = [];
  const keys = new Set();
  const emit = (target, ctx, selectors, body) => target.push({ ctx, selectors, body });
  const keyed = (selectors) => { for (const s of selectors) for (const k of entriesOf(s)) keys.add(k); };
  const t = roleTable();
  const corner = G2_ROLES.pane;
  const cu = unitCorner(exponentOf(corner.k));
  const num = (n) => String(Number(n.toFixed(6)));
  const floor = floorAt === null ? pathFloor(corner) : floorAt;

  const tokens = new Map();
  for (const r of rules) for (const [prop, value] of r.decls) if (/^--r-[\w-]+$/.test(prop)) { if (!tokens.has(prop)) tokens.set(prop, new Set()); tokens.get(prop).add(value); }
  const known = (value, resolve = literal) => {
    const lit = /^(\d*\.?\d+)px$/.exec(value);
    if (lit) return Number(lit[1]);
    const tok = /^var\((--r-[\w-]+)\)$/.exec(value);
    if (!resolve || !tok || !tokens.has(tok[1]) || tokens.get(tok[1]).size !== 1) return null;
    const only = /^(\d*\.?\d+)px$/.exec([...tokens.get(tok[1])][0]);
    return only ? Number(only[1]) : null;
  };
  const pillRole = G2_ROLES.pill;
  const d1 = (shape, radius, bang) => `corner-shape: ${shape}${bang}; border-radius: ${radius}${bang};`;
  const scaled1 = (value) => { const px = known(value); return px === null ? `calc(${value} * ${num(corner.scale)})` : `${num(px * corner.scale)}px`; };
  for (const r of rules) {
    if (r.ctx.some((c) => OLD_TIER.test(c))) { if (r.decls.has("border-radius")) report.skipped.push(r.selectors.join(", ")); continue; }
    const sels = r.selectors;
    if (r.decls.has("border-radius")) {
      const v = radiusOf(r.decls.get("border-radius"));
      if (direct) {
        const source = important(r.decls.get("border-radius"))[0];
        if (v.kind === "pill") {
          const round = sels.filter((s) => roundSelectors.has(s)), pill = sels.filter((s) => !roundSelectors.has(s));
          if (round.length) emit(tier1, r.ctx, round, d1("round", source, v.bang));
          if (pill.length) emit(tier1, r.ctx, pill, d1(`superellipse(${num(pillRole.k)})`, `${num(999 * pillRole.scale)}px / ${num(999 * pillRole.rise)}px`, v.bang));
        } else if (v.kind === "round") emit(tier1, r.ctx, sels, d1("round", source, v.bang));
        else if (v.kind === "corner") emit(tier1, r.ctx, sels, d1(`superellipse(${num(corner.k)})`, scaled1(v.value), v.bang));
        else if (v.kind === "zero") emit(tier1, r.ctx, sels, d1("round", "0px", v.bang));
        else if (v.kind === "inherit") emit(tier1, r.ctx, sels, d1(source, source, v.bang));
        else if (v.kind === "own") emit(tier1, r.ctx, sels, d1("round", source, v.bang));
      }
      const set = (q, value, on) => `--g2-r: ${value}${v.bang}; --g2-q: ${q}${v.bang}; --g2-t: ${on ? "" : "initial"}${v.bang};`;
      if (v.kind === "pill") {
        const round = sels.filter((s) => roundSelectors.has(s)), pill = sels.filter((s) => !roundSelectors.has(s));
        keyed(sels);
        if (round.length) { emit(stream, r.ctx, round, set(G2_ROUND.index, "999px", false)); report.round += round.length; }
        if (pill.length) { emit(stream, r.ctx, pill, set(G2_ROLES.pill.index, "999px", clipPills)); report.pill += pill.length; }
      } else if (v.kind === "round") { keyed(sels); emit(stream, r.ctx, sels, set(G2_ROUND.index, v.value, false)); report.round += sels.length; }
      else if (v.kind === "corner") {
        const px = floorAt === null ? known(v.value, false) : known(v.value, true);
        const arc = px !== null && px < floor;
        keyed(sels);
        emit(stream, r.ctx, sels, set(corner.index, v.value, !arc));
        report.radius += sels.length;
        if (arc) report.arcs += sels.length;
      }
      else if (v.kind === "zero") { emit(stream, r.ctx, sels, set(corner.index, "0px", false)); report.zero += sels.length; }
      else if (v.kind === "inherit") { keyed(sels); emit(stream, r.ctx, sels, `--g2-r: inherit${v.bang}; --g2-q: inherit${v.bang}; --g2-t: inherit${v.bang}; --g2-h: inherit${v.bang}; --g2-n: inherit${v.bang};`); report.inherit += sels.length; }
      else if (v.kind === "corners") {
        emit(stream, r.ctx, sels, set(corner.index, "0px", false));
        const scaled = v.corners.map((c) => (ZERO_VALUE.test(c) ? "0px" : `calc(${c} * ${num(corner.scale)})`));
        emit(tier1, r.ctx, sels, direct ? d1(`superellipse(${num(corner.k)})`, scaled.join(" "), v.bang) : `corner-shape: superellipse(${num(corner.k)}) !important; border-radius: ${scaled.join(" ")} !important;`);
        const terms = scaled.map((c) => (c === "0px" ? cornerTerms("0px", "0px", num(cu.m), num(cu.p)) : cornerTerms(`min(${c}, 50%)`, `min(${c}, 50%)`, num(cu.m), num(cu.p))));
        const hug = scaled.map((c) => (c === "0px" ? "0px" : `calc(min(${c}, 50%) * ${num(cu.hug)})`));
        emit(tier2, r.ctx, sels, `border-radius: ${hug.join(" ")} !important; clip-path: ${shapeCss(terms)} !important;`);
        report.corners += sels.length;
      } else { emit(stream, r.ctx, sels, set(corner.index, "0px", false)); if (!direct) emit(tier1, r.ctx, sels, `border-radius: ${important(r.decls.get("border-radius"))[0]} !important;`); emit(tier2, r.ctx, sels, `border-radius: ${important(r.decls.get("border-radius"))[0]} !important;`); report.own += sels.length; }
    }
    const pills = sels.filter((s) => aliases(s).some((a) => pillSelectors.has(a) && !roundSelectors.has(a)));
    if (pills.length) {
      const parts = [];
      for (const [prop, name] of [["height", "--g2-h"], ["block-size", "--g2-h"], ["min-height", "--g2-n"], ["min-block-size", "--g2-n"]]) {
        if (!r.decls.has(prop)) continue;
        const [value, bang] = important(r.decls.get(prop));
        if (LENGTH.test(value)) parts.push(`${name}: ${value}${bang};`);
        else if (/^(?:auto|0)$/.test(value)) parts.push(`${name}: 0px${bang};`);
      }
      if (parts.length) { emit(stream, r.ctx, pills, parts.join(" ")); report.heights += pills.length; for (const s of pills) for (const a of aliases(s)) measured.add(a); }
    }
    const reach = sels.filter((s) => /::(?:before|after)$/.test(s));
    if (reach.length && OUTSIDE.some((prop) => r.decls.has(prop) && reaches(prop, r.decls.get(prop)))) {
      const hosts = [...new Set(reach.map((s) => s.replace(/::(?:before|after)$/, "")))].filter((s) => s && !/[\s>+~]$/.test(s));
      if (hosts.length) { emit(stream, r.ctx, hosts, "--g2-t: initial !important;"); report.reach += hosts.length; for (const h of hosts) report.unclipped.add(h); }
    }
    if (r.decls.has("clip-path")) {
      const [value, bang] = important(r.decls.get("clip-path"));
      emit(stream, r.ctx, sels, `--g2-c: ${value === "none" ? "initial" : value}${bang};`);
      report.clips += sels.length;
    }
    if (r.decls.has("outline-offset")) {
      const [value, bang] = important(r.decls.get("outline-offset"));
      if (!ZERO_VALUE.test(value) && !LENGTH.test(value)) throw new Error(`build-flows-glass: ${r.file}: an outline-offset the mirror cannot read as a length: ${sels.join(", ")} { outline-offset: ${value} }`);
      emit(stream, r.ctx, sels, `--g2-o: ${ZERO_VALUE.test(value) ? "0px" : value}${bang};`);
      report.rings += sels.length;
    }
  }
  for (const h of heights) emit(stream, h.ctx || [], [h.selector], [h.height ? `--g2-h: ${h.height};` : "", h.min ? `--g2-n: ${h.min};` : ""].filter(Boolean).join(" "));
  for (const s of ownClip) emit(stream, [], [s], "--g2-t: initial !important;");
  report.unmeasured = report.pillSelectors.filter((s) => !measured.has(s));
  report.unclipped = [...report.unclipped].sort();
  report.keys = [...keys].sort();

  const print = (list, indent) => {
    const lines = [];
    let open = [];
    const pad = () => indent + "  ".repeat(open.length);
    for (const item of list) {
      let same = 0;
      while (same < open.length && same < item.ctx.length && open[same] === item.ctx[same]) same++;
      while (open.length > same) { open = open.slice(0, -1); lines.push(pad() + "}"); }
      while (open.length < item.ctx.length) { lines.push(pad() + item.ctx[open.length] + " {"); open = [...open, item.ctx[open.length]]; }
      lines.push(pad() + item.selectors.map(nestSelector).join(", ") + " { " + item.body + " }");
    }
    while (open.length) { open = open.slice(0, -1); lines.push(pad() + "}"); }
    return lines;
  };

  const K = poly(t.k), S = poly(t.scale), V = poly(t.rise), M = poly(t.m), P = poly(t.p), HUG = poly(t.hug);
  const PILL = poly([0, 2, -1]);
  const rounded = report.keys.join(", ");
  const shape = shapeCss(cornerTerms("var(--g2-x)", "var(--g2-y)", "var(--g2-m)", "var(--g2-p)"));
  const css = [
    '@property --g2-r { syntax: "<length-percentage>"; inherits: false; initial-value: 0px; }',
    '@property --g2-q { syntax: "<number>"; inherits: false; initial-value: 0; }',
    '@property --g2-h { syntax: "<length>"; inherits: false; initial-value: 0px; }',
    '@property --g2-n { syntax: "<length>"; inherits: false; initial-value: 0px; }',
    '@property --g2-t { syntax: "*"; inherits: false; }',
    '@property --g2-c { syntax: "*"; inherits: false; }',
    '@property --g2-s { syntax: "*"; inherits: false; }',
    '@property --g2-o { syntax: "<length>"; inherits: false; initial-value: 0px; }',
    '@property --g2-f { syntax: "*"; inherits: false; }',
    '@property --g2-b { syntax: "*"; inherits: false; }',
    '@property --g2-e { syntax: "<length-percentage>"; inherits: false; initial-value: 0px; }',
    '@property --g2-x { syntax: "<length-percentage>"; inherits: false; initial-value: 0px; }',
    '@property --g2-y { syntax: "<length-percentage>"; inherits: false; initial-value: 0px; }',
    '@property --g2-m { syntax: "<number>"; inherits: false; initial-value: 0; }',
    '@property --g2-p { syntax: "<number>"; inherits: false; initial-value: 0; }',
    "",
    ...(gate ? [`@supports ${G2_TIER2} {`] : []),
    `${G2_PREFIX} {`,
    ...print(stream, "  "),
    "}",
    ...(gate ? ["}"] : []),
    "",
    `@supports ${G2_TIER1} {`,
    ...(direct ? [] : [
    `  ${G2_SCOPE} {`,
    `    ${rounded} { corner-shape: superellipse(${K}) !important; border-radius: calc(var(--g2-r) * ${S}) / calc(var(--g2-r) * ${V}) !important; }`,
    "  }"]),
    ...(tier1.length ? [`  ${G2_PREFIX} {`, ...print(tier1, "    "), "  }"] : []),
    "}",
    "",
    `@supports ${G2_TIER2} {`,
    `  ${G2_SCOPE} {`,
    `    ${rounded} {`,
    `      --g2-e: var(--g2-t) min(var(--g2-r), calc(max(var(--g2-h), var(--g2-n)) / 2 + (1 - ${PILL}) * 99999px));`,
    `      --g2-x: var(--g2-t) min(calc(var(--g2-e) * ${S}), 50%);`,
    `      --g2-y: var(--g2-t) min(calc(var(--g2-e) * ${V}), 50%);`,
    `      --g2-m: var(--g2-t) ${M};`,
    `      --g2-p: var(--g2-t) ${P};`,
    `      --g2-s: var(--g2-t) ${shape};`,
    `      --g2-b: var(--g2-t) calc(var(--g2-x) * ${HUG}) / calc(var(--g2-y) * ${HUG});`,
    "      --g2-f: var(--g2-t) -2px;",
    "      border-radius: var(--g2-b, var(--g2-r)) !important;",
    "      clip-path: var(--g2-c, var(--g2-s, none)) !important;",
    "    }",
    "    :focus-visible { outline-offset: var(--g2-f, var(--g2-o)) !important; }",
    "  }",
    ...(tier2.length ? [`  ${G2_PREFIX} {`, ...print(tier2, "    "), "  }"] : []),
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

export function groundCss(field = FIELD) {
  const pct = (v) => String(round(v * 100, 4)) + "%";
  const hex = (rgb) => "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");
  const pools = field.emitters.map((e) => `radial-gradient(${pct(e.rx)} ${pct(e.ry)} at ${pct(e.x)} ${pct(e.y)}, rgba(${e.rgb.join(", ")}, ${e.power}), transparent ${pct(e.reach)})`);
  const base = `linear-gradient(180deg, ${field.base.map((s) => `${hex(s.rgb)} ${pct(s.at)}`).join(", ")})`;
  return [...pools, base].join(", ");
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
  const painted = tokenOf(shell, "--snow-ground");
  if (painted !== groundCss(field)) throw new Error(`build-flows-glass: the ground the shell paints is not the field's table:\n  sheet ${painted}\n  table ${groundCss(field)}`);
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
    point("--mat-blur-thick", "var(--gl-frost-float)"),
    point("--glass-lens", "var(--gl-frost-knob)"),
    "}",
    `${GLASS_REFRACT} {`,
    ...GLASS_LENSES.map((s) => decl(`--gl-back-${s.id}`, `var(--gl-frost-${s.slab}) ${lensUrl(s.id)}`)),
    "}",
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
    "}",
    "",
  ].join("\n");
  const report = {
    version, tints, frost, names, kept,
    rims: rims.map((r) => ({ id: r.surface.id, px: `${r.image.width}x${r.image.height}`, bytes: r.image.png.length, palette: r.image.palette.length, worst: r.image.worst })),
    lenses: GLASS_LENSES.map((s) => ({ id: s.id, scale: lensScale(s) })),
  };
  return { css, svg, report };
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
  const made = [[GLASS_OUT, optics.css], [GLASS_LENS, optics.svg]];
  if (process.argv.includes("--check")) {
    if (before !== css) { console.error(`${G2_OUT} is stale: run node scripts/build-flows-glass.mjs`); process.exit(1); }
    for (const [file, text] of made) {
      const kept = read(file);
      if (kept === null || pixelsOf(kept) !== pixelsOf(text)) { console.error(`${file} is stale: run node scripts/build-flows-glass.mjs`); process.exit(1); }
    }
    console.log(`${G2_OUT} is current (${css.length} bytes); ${made.map(([file, text]) => `${file} is current (${text.length} bytes)`).join("; ")}`);
  } else {
    writeFileSync(path.join(ROOT, G2_OUT), css);
    console.log(`${G2_OUT}: ${css.length} bytes${before === css ? ", unchanged" : ""}; ${report.radius} corner (${report.arcs} under the path floor), ${report.pill} pill, ${report.round} round, ${report.zero} zero, ${report.inherit} inherit, ${report.corners} four-corner and ${report.own} own selectors mirrored from ${report.files.length} sheets; ${report.heights} pill heights; ${report.clips} clip paths and ${report.rings} focus ring offsets kept; ${report.keys.filter((k) => k.startsWith(".")).length} class keys and ${report.keys.filter((k) => !k.startsWith(".")).length} whole selectors under the tier rule; ${report.reach} hosts of a part that reaches outside left unclipped`);
    for (const [file, text] of made) {
      const kept = read(file);
      const same = kept !== null && pixelsOf(kept) === pixelsOf(text);
      if (!same) writeFileSync(path.join(ROOT, file), text);
      console.log(`${file}: ${(same ? kept : text).length} bytes${same ? ", unchanged" : ""}`);
    }
    console.log(`rims: ${optics.report.rims.map((r) => `${r.id} ${r.px} ${r.bytes} B, ${r.palette} colours, worst ${r.worst.toFixed(2)}`).join("; ")}`);
    console.log(`lenses: ${optics.report.lenses.map((l) => `${l.id} scale ${l.scale}`).join("; ")}`);
  }
}
