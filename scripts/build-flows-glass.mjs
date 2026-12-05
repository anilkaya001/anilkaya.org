import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { G2_ROLES, G2_ROUND, cornerTerms, exponentOf, pathFloor, roleTable, shapeCss, unitCorner } from "../shared/flows-g2.js";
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
  const all = readdirSync(dir).filter((f) => f.endsWith(".css") && (f === "base.css" || f.startsWith("flows")) && "assets/css/" + f !== G2_OUT).sort();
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

export async function buildGlass({ root = ROOT, circles = G2_CIRCLES, heights = G2_PILL_HEIGHTS, ownClip = G2_OWN_CLIP } = {}) {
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
  const floor = pathFloor(corner);

  for (const r of rules) {
    if (r.ctx.some((c) => OLD_TIER.test(c))) { if (r.decls.has("border-radius")) report.skipped.push(r.selectors.join(", ")); continue; }
    const sels = r.selectors;
    if (r.decls.has("border-radius")) {
      const v = radiusOf(r.decls.get("border-radius"));
      const set = (q, value, on) => `--g2-r: ${value}${v.bang}; --g2-q: ${q}${v.bang}; --g2-t: ${on ? "" : "initial"}${v.bang};`;
      if (v.kind === "pill") {
        const round = sels.filter((s) => roundSelectors.has(s)), pill = sels.filter((s) => !roundSelectors.has(s));
        keyed(sels);
        if (round.length) { emit(stream, r.ctx, round, set(G2_ROUND.index, "999px", false)); report.round += round.length; }
        if (pill.length) { emit(stream, r.ctx, pill, set(G2_ROLES.pill.index, "999px", true)); report.pill += pill.length; }
      } else if (v.kind === "round") { keyed(sels); emit(stream, r.ctx, sels, set(G2_ROUND.index, v.value, false)); report.round += sels.length; }
      else if (v.kind === "corner") {
        const literal = /^(\d*\.?\d+)px$/.exec(v.value);
        const arc = Boolean(literal) && Number(literal[1]) < floor;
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
        emit(tier1, r.ctx, sels, `corner-shape: superellipse(${num(corner.k)}) !important; border-radius: ${scaled.join(" ")} !important;`);
        const terms = scaled.map((c) => (c === "0px" ? cornerTerms("0px", "0px", num(cu.m), num(cu.p)) : cornerTerms(`min(${c}, 50%)`, `min(${c}, 50%)`, num(cu.m), num(cu.p))));
        const hug = scaled.map((c) => (c === "0px" ? "0px" : `calc(min(${c}, 50%) * ${num(cu.hug)})`));
        emit(tier2, r.ctx, sels, `border-radius: ${hug.join(" ")} !important; clip-path: ${shapeCss(terms)} !important;`);
        report.corners += sels.length;
      } else { emit(stream, r.ctx, sels, set(corner.index, "0px", false)); emit(tier1, r.ctx, sels, `border-radius: ${important(r.decls.get("border-radius"))[0]} !important;`); emit(tier2, r.ctx, sels, `border-radius: ${important(r.decls.get("border-radius"))[0]} !important;`); report.own += sels.length; }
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
    `${G2_PREFIX} {`,
    ...print(stream, "  "),
    "}",
    "",
    `@supports ${G2_TIER1} {`,
    `  ${G2_SCOPE} {`,
    `    ${rounded} { corner-shape: superellipse(${K}) !important; border-radius: calc(var(--g2-r) * ${S}) / calc(var(--g2-r) * ${V}) !important; }`,
    "  }",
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { css, report } = await buildGlass();
  const target = path.join(ROOT, G2_OUT);
  const before = (() => { try { return readFileSync(target, "utf8"); } catch { return null; } })();
  if (report.unmeasured.length) {
    console.error(`${G2_OUT}: ${report.unmeasured.length} pill selectors have no height the mirror can read; add each to G2_PILL_HEIGHTS or G2_CIRCLES:\n  ${report.unmeasured.join("\n  ")}`);
    process.exit(1);
  }
  if (process.argv.includes("--check")) {
    if (before !== css) { console.error(`${G2_OUT} is stale: run node scripts/build-flows-glass.mjs`); process.exit(1); }
    console.log(`${G2_OUT} is current (${css.length} bytes)`);
  } else {
    writeFileSync(target, css);
    console.log(`${G2_OUT}: ${css.length} bytes${before === css ? ", unchanged" : ""}; ${report.radius} corner (${report.arcs} under the path floor), ${report.pill} pill, ${report.round} round, ${report.zero} zero, ${report.inherit} inherit, ${report.corners} four-corner and ${report.own} own selectors mirrored from ${report.files.length} sheets; ${report.heights} pill heights; ${report.clips} clip paths and ${report.rings} focus ring offsets kept; ${report.keys.filter((k) => k.startsWith(".")).length} class keys and ${report.keys.filter((k) => !k.startsWith(".")).length} whole selectors under the tier rule; ${report.reach} hosts of a part that reaches outside left unclipped`);
  }
}
