import { mathjax } from "@mathjax/src/js/mathjax.js";
import { TeX } from "@mathjax/src/js/input/tex.js";
import { SVG } from "@mathjax/src/js/output/svg.js";
import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";
import { SerializedMmlVisitor } from "@mathjax/src/js/core/MmlTree/SerializedMmlVisitor.js";
import { STATE } from "@mathjax/src/js/core/MathItem.js";
import "@mathjax/src/js/util/asyncLoad/esm.js";
import "@mathjax/src/js/input/tex/base/BaseConfiguration.js";
import "@mathjax/src/js/input/tex/ams/AmsConfiguration.js";
import "@mathjax/src/js/input/tex/configmacros/ConfigMacrosConfiguration.js";
import { MathJaxFiraFont } from "@mathjax/mathjax-fira-font/mjs/svg.js";
import speech from "speech-rule-engine";

export const MACROS = Object.freeze({
  E: "\\mathbb{E}", P: "\\mathbb{P}", R: "\\mathbb{R}", N: "\\mathcal{N}",
  Var: "\\operatorname{Var}", Cov: "\\operatorname{Cov}", Corr: "\\operatorname{Corr}",
  plim: "\\operatorname*{plim}", argmin: "\\operatorname*{arg\\,min}", argmax: "\\operatorname*{arg\\,max}",
  tr: "\\operatorname{tr}", rank: "\\operatorname{rank}", diag: "\\operatorname{diag}", sign: "\\operatorname{sign}", se: "\\operatorname{se}", vec: "\\operatorname{vec}",
  indep: "\\mathrel{\\perp\\mkern-10mu\\perp}", iid: "\\mathrel{\\overset{\\text{iid}}{\\sim}}",
  dto: "\\xrightarrow{\\,d\\,}", pto: "\\xrightarrow{\\,p\\,}",
  1: "\\mathbf{1}", ind: ["\\mathbf{1}\\{#1\\}", 1], abs: ["\\left|#1\\right|", 1], norm: ["\\left\\|#1\\right\\|", 1],
});
const SAID = Object.freeze({
  ...MACROS, E: "\\operatorname{expectation}", P: "\\operatorname{probability}", N: "\\operatorname{normal}", R: "\\text{the real numbers}",
  Var: "\\operatorname{variance}", Cov: "\\operatorname{covariance}", Corr: "\\operatorname{correlation}", plim: "\\operatorname{plim}", argmin: "\\operatorname{argmin}", argmax: "\\operatorname{argmax}",
  tr: "\\operatorname{trace}", rank: "\\operatorname{rank}", diag: "\\operatorname{diagonal}", se: "\\operatorname{standard error}",
  indep: "\\text{ is independent of }", iid: "\\text{ independent and identically distributed as }", dto: "\\text{ converges in distribution to }", pto: "\\text{ converges in probability to }",
  1: "\\text{indicator}", ind: ["\\text{indicator of }#1", 1], norm: ["\\text{the norm of }#1", 1], approx: "\\text{ is approximately }", sim: "\\text{ is distributed as }", propto: "\\text{ is proportional to }",
  mid: "\\text{ given }", to: "\\text{ goes to }", rightarrow: "\\text{ goes to }", Rightarrow: "\\text{ implies }", Longrightarrow: "\\text{ implies }", implies: "\\text{ implies }", iff: "\\text{ if and only if }", mapsto: "\\text{ maps to }", in: "\\text{ in }", quad: "\\ ", qquad: "\\ ",
});
export const EM = 1;

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const documentOf = (macros) => mathjax.document("", {
  InputJax: new TeX({ packages: ["base", "ams", "configmacros"], macros: { ...macros }, formatError: (jax, error) => { throw error; } }),
  OutputJax: new SVG({ fontData: MathJaxFiraFont, fontCache: "local", linebreaks: { inline: false } }),
});
const doc = documentOf(MACROS), spoken = documentOf(SAID);
const mathml = new SerializedMmlVisitor();
let voice = null;
const speak = async () => { voice ||= (async () => { await speech.setupEngine({ locale: "en", domain: "clearspeak", style: "Caps_SayCaps", modality: "speech", markup: "none" }); await speech.engineReady(); })(); await voice; };

const round = (x, places = 0) => { const v = Number(x.toFixed(places)); return Object.is(v, -0) ? 0 : v; };
const TOKEN = /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g;
const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

function moved(at, transform) {
  let { x, y, sx, sy } = at;
  for (const m of (transform || "").matchAll(/(translate|scale)\(([^)]*)\)/g)) {
    const [a, b] = m[2].trim().split(/[\s,]+/).map(Number);
    if (m[1] === "translate") { x += a * sx; y += (b || 0) * sy; } else { sx *= a; sy *= b === undefined ? a : b; }
  }
  if (/matrix|rotate|skew/.test(transform || "")) throw new Error(`the transform ${transform} is not known`);
  return { x, y, sx, sy };
}

function flatten(svg, outlines) {
  const stack = [{ x: 0, y: 0, sx: 1, sy: 1 }];
  let out = "", inDefs = false, frames = 0;
  for (const m of svg.matchAll(TOKEN)) {
    const [, close, tag, text, self, words] = m;
    if (tag === "text") { if (!close) throw new Error(`the maths face has no glyph for "${/>([^<]*)</.exec(svg.slice(m.index))?.[1] || "?"}"`); continue; }
    if (words !== undefined) { if (words.trim()) throw new Error(`the maths face has no glyph for "${words.trim()}"`); continue; }
    if (tag === "defs") { inDefs = !close; continue; }
    const a = attrs(text || "");
    if (inDefs) { if (tag === "path" && a.id) outlines.set(a.id.replace(/^MJX-\d+-FIRA-/, "m"), a.d); continue; }
    if (tag === "g") { if (close) stack.pop(); else if (!self) stack.push(moved(stack[stack.length - 1], a.transform === "scale(1,-1)" ? "" : a.transform)); continue; }
    if (tag === "svg") {
      if (close) { frames--; if (frames) { out += "</svg></g>"; stack.pop(); } continue; }
      frames++;
      if (frames > 1) {
        const at = stack[stack.length - 1];
        if (at.sx !== at.sy) throw new Error("a stretched frame inside a stretched frame");
        out += `<g transform="translate(${round(at.x)} ${round(at.y)})${at.sx === 1 ? "" : `scale(${round(at.sx, 3)})`}"><svg${["x", "y", "width", "height", "viewBox"].map((k) => (a[k] === undefined ? "" : ` ${k}="${a[k].split(" ").map((v) => (/^-?[\d.]+$/.test(v) ? round(Number(v), 1) : v)).join(" ")}"`)).join("")}>`;
        stack.push({ x: 0, y: 0, sx: 1, sy: 1 });
      }
      continue;
    }
    if (close) continue;
    const at = moved(stack[stack.length - 1], a.transform);
    if (tag === "use") {
      const id = (a["xlink:href"] || a.href).replace(/^#MJX-\d+-FIRA-/, "m");
      if (!outlines.get(id)) { if (outlines.has(id)) outlines.delete(id); continue; }
      const even = Math.abs(at.sx - at.sy) < 1e-6;
      const x = round(at.x / at.sx), y = round(at.y / at.sy);
      out += `<use href="#${id}"${x ? ` x="${x}"` : ""}${y ? ` y="${y}"` : ""}${at.sx === 1 && at.sy === 1 ? "" : ` transform="scale(${round(at.sx, 3)}${even ? "" : ` ${round(at.sy, 3)}`})"`}/>`;
    } else if (tag === "rect") {
      const x = Number(a.x || 0) * at.sx + at.x, y = Number(a.y || 0) * at.sy + at.y;
      out += `<path d="M${round(x)} ${round(y)}h${round(Number(a.width) * at.sx)}v${round(Number(a.height) * at.sy)}h${-round(Number(a.width) * at.sx)}z"/>`;
    } else if (tag === "path") out += `<path d="${a.d}" transform="translate(${round(at.x)} ${round(at.y)})scale(${round(at.sx, 3)})"/>`;
    else throw new Error(`<${tag}> is not known`);
  }
  return out;
}

const SPOKEN = [[/\bcomma\b/g, ","], [/\b(?:blank|empty(?! set))\b/g, ""], [/\bnormal (?:cap )?(?=(?:Gamma|Delta|Theta|Lambda|Lamda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega)\b)/g, "cap "], [/\b([Ll])amda\b/g, "$1ambda"], [/^(\d+) lines Line 1:/, "$1 lines. Line 1:"], [/\s+(?=Line \d+:)/g, ". "], [/\.\.\s/g, ". "], [/\s+([,.])/g, "$1"], [/\s{2,}/g, " "]];
const words = (text) => text.replace(/[“”"]/g, "").replace(/(?<=\p{L})-(?=\p{L})/gu, " ").replace(/(?<!\p{L})(\p{Lu})(\p{Lu})(?!\p{L})/gu, "$1 $2");
const lined = (tex) => (/\\begin\{(?:\w*matrix|array|cases)\}/.test(tex) ? tex : tex.replace(/\{\}\s*&/g, " ").replace(/(?<!\\)&/g, " "));
export const sayable = (tex) => lined(tex).replace(/\\text(rm|bf|it)?\{([^{}]*)\}/g, (whole, face, inside) => `\\text{${words(inside)}}`).replace(/\s*[.,;]\s*(\\end\{\w+\*?\}\s*)?$/, "$1");
export async function set(tex, display) {
  if (/\\(tag|label|eqref|ref|href|require|color|def|newcommand|renewcommand|let|unicode|class|style|cssId)\b/.test(tex)) throw new Error(`${/\\(tag|label|eqref|ref|href|require|color|def|newcommand|renewcommand|let|unicode|class|style|cssId)\b/.exec(tex)[0]} is not used here: LAB.md names formulas with {#eq:name}`);
  const node = await doc.convertPromise(tex, { display, em: 16, ex: 8, containerWidth: 1e9 });
  const html = adaptor.outerHTML(node);
  const open = /<svg style="vertical-align: (-?[\d.]+)ex;"[^>]*? viewBox="([^"]+)"/.exec(html) || /<svg[^>]*? viewBox="([^"]+)"/.exec(html);
  if (!open) throw new Error("the formula set to nothing");
  const box = (open[2] || open[1]).split(" ").map(Number);
  const outlines = new Map(), inner = flatten(html.slice(html.indexOf("<svg"), html.lastIndexOf("</svg>") + 6), outlines);
  const tree = await spoken.convertPromise(sayable(tex), { display, end: STATE.CONVERT });
  await speak();
  const said = SPOKEN.reduce((text, [from, to]) => text.replace(from, to), speech.toSpeech(mathml.visitTree(tree)).trim());
  const top = Math.floor(box[1]), high = Math.ceil(box[1] + box[3]) - top, wide = Math.ceil(box[0] + box[2]) - Math.floor(box[0]);
  return {
    w: round((wide * EM) / 1000, 3), d: round((-(top + high) * EM) / 1000, 3),
    box: `${Math.floor(box[0])} ${top} ${wide} ${high}`,
    svg: `<g transform="scale(1 -1)">${inner}</g>`, said, outlines,
  };
}
