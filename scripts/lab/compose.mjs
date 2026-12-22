import { strip, walk } from "./markdown.mjs";
import { plainMaths } from "./plain-maths.mjs";

export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const mathsKey = (tex, display) => `${display ? "d" : "i"}:${tex}`;
const NUMBERED = /(\d)[ \u00a0](%|per cent)(?=$|[\s.,;:)\u201d"'\u2019])/g;
const typo = (text) => text.replace(NUMBERED, "$1\u00a0$2");
const OPENS = /^$|[\s([{/\u2013\u2014\u201c\u2018]/, LETTER = /\p{L}/u;
export function curled(list) {
  let tail = "", open = false;
  const single = (next) => {
    const a = tail.at(-1) || "", before = LETTER.test(next[0] || ""), own = /^s(?!\p{L})/u.test(next);
    if (a === "(" && /[\p{L}\p{N}]/u.test(tail.at(-2) || "")) return "'";
    if (OPENS.test(a)) { if (/^\d\d/.test(next)) return "\u2019"; open = true; return "\u2018"; }
    if (own || (/^[DO]$/.test(a) && /^\p{Lu}\p{Ll}/u.test(next))) return "\u2019";
    if (LETTER.test(a) && !LETTER.test(tail.at(-2) || "") && (before || !open)) return "'";
    if (before) return LETTER.test(a) ? "\u2019" : "'";
    if (!open && a !== "s") return "'";
    open = false;
    return "\u2019";
  };
  const one = (node) => {
    if (node.t === "text") {
      let v = "";
      for (let i = 0; i < node.v.length; i++) {
        const c = node.v[i], set = c === '"' ? (OPENS.test(tail.at(-1) || "") ? "\u201c" : "\u201d") : c === "'" ? single(node.v.slice(i + 1, i + 3)) : c;
        v += set; tail = tail.slice(-1) + set;
      }
      return { ...node, v };
    }
    if (node.c) return { ...node, c: node.c.map(one) };
    tail = "xx";
    return node;
  };
  return list.map(one);
}

export class ComposeError extends Error {}

export function composer({ maths = null, refs = new Map(), link = null, eqs = new Map() } = {}) {
  const used = new Set();
  const formula = (tex, display, key) => {
    if (!maths) return `<span class="mx" data-tex="${esc(tex)}">${esc(tex)}</span>`;
    const made = maths.get(mathsKey(tex, display));
    if (!made) throw new ComposeError(`the formula ${tex} is not in maths.json: run node scripts/lab/check.mjs on this course`);
    for (const id of made.glyphs || []) used.add(id);
    const picture = `<svg viewBox="${made.box}" aria-hidden="true" focusable="false">${made.svg}</svg>`;
    if (!display) return `<span class="mx" role="img" aria-label="${esc(made.said)}" style="width:${made.w}em;vertical-align:${made.d}em">${picture}</span>`;
    const n = key ? eqs.get(key) : 0;
    return `<div class="mx mx--d"${n ? ` data-eq="${esc(key)}"` : ""} style="--w:${made.w}em"><span role="img" aria-label="${esc(made.said)}">${picture}</span>${n ? `<span class="mx__n">(${n})</span>` : ""}</div>`;
  };
  const inline = (list) => render(curled(list)), render = (list) => list.map((node) => {
    if (node.t === "text") return esc(typo(node.v));
    if (node.t === "code") return `<code>${esc(node.v)}</code>`;
    if (node.t === "b") return `<strong>${render(node.c)}</strong>`;
    if (node.t === "i") return `<em>${render(node.c)}</em>`;
    if (node.t === "m") return formula(node.tex, false);
    if (node.t === "a") {
      const to = link ? link(node.href, node) : node.href;
      if (!to) return render(node.c);
      return `<a href="${esc(to)}"${/^https:/.test(to) ? ' rel="noopener"' : ""}>${render(node.c)}</a>`;
    }
    if (node.t === "cite") return node.keys.map((key) => {
      const ref = refs.get(key);
      if (!ref) throw new ComposeError(`no reference ${key}`);
      return `<a class="cite" href="${esc(ref.href)}" data-ref="${esc(key)}" rel="noopener" aria-label="Reference ${ref.number}: ${esc(ref.short)}">[${ref.number}]</a>`;
    }).join("");
    if (node.t === "eq") return `<a class="mx-ref" href="#eq-${esc(node.key)}" data-eq="${esc(node.key)}" aria-label="Formula ${eqs.get(node.key)}">(${eqs.get(node.key)})</a>`;
    throw new ComposeError(`no form for ${node.t}`);
  }).join("");

  function blocks(list, depth = 2) {
    let level = depth, out = "";
    for (const node of list) {
      if (node.t === "p") out += `<p>${inline(node.c)}</p>`;
      else if (node.t === "h") { level = node.d + 1; out += `<h${level}>${inline(node.c)}</h${level}>`; }
      else if (node.t === "ul" || node.t === "ol") out += `<${node.t}>${node.items.map((item) => `<li>${inline(item)}</li>`).join("")}</${node.t}>`;
      else if (node.t === "math") out += formula(node.tex, true, node.key);
      else if (node.t === "pre") out += `<pre${node.lang === "python" ? ' class="py"' : ""}><code>${esc(node.v)}</code></pre>`;
      else if (node.t === "table") {
        const cell = (tag, c, k, row) => `<${tag}${tag === "th" ? ` scope="${row ? "row" : "col"}"` : ""}${node.align[k] ? ` class="is-${node.align[k]}"` : ""}>${inline(c)}</${tag}>`;
        out += `<div class="tablewrap"><table><thead><tr>${node.head.map((c, k) => cell(c.length ? "th" : "td", c, k)).join("")}</tr></thead><tbody>${node.rows.map((row) => `<tr>${row.map((c, k) => cell(k === 0 && !node.head[0].length ? "th" : "td", c, k, true)).join("")}</tr>`).join("")}</tbody></table></div>`;
      } else if (node.t === "box") {
        const title = inline(node.title), body = blocks(node.body, Math.min(level + 1, 4));
        if (node.kind === "callout") out += `<div class="callout">${node.title.length ? `<b>${title}</b> ` : ""}${node.body.length === 1 && node.body[0].t === "p" ? inline(node.body[0].c) : body}</div>`;
        else if (node.kind === "lead") out += body.replace(/^<p>/, '<p class="lead">');
        else if (node.kind === "proof" || node.kind === "aside") out += `<details class="bk bk--${node.kind}"><summary>${title}</summary>${body}</details>`;
        else { const h = Math.min(level + 1, 6); out += `<section class="bk bk--${node.kind}"><h${h} class="bk__t">${title}</h${h}>${body}</section>`; }
      } else throw new ComposeError(`no form for ${node.t}`);
    }
    return out;
  }
  const flow = (list) => (list.length === 1 && list[0].t === "p" ? inline(list[0].c) : blocks(list));
  return { inline, blocks, flow, used };
}

const BLOCKS = ["p", "h", "ul", "ol", "math", "pre", "table", "box"];
const words = (list) => list.map((node) => {
  if (node.t === "text" || node.t === "code") return node.v;
  if (node.t === "m") return plainMaths(node.tex);
  if (node.t === "cite" || node.t === "eq") return "";
  return words(node.c || []);
}).join("");
const plainInline = (list) => words(curled(list));
const plainBlocks = (list) => list.map((node) => {
  if (node.t === "p" || node.t === "h") return plainInline(node.c);
  if (node.t === "ul" || node.t === "ol") return node.items.map(plainInline).join(" ");
  if (node.t === "math") return plainMaths(node.tex);
  if (node.t === "pre") return node.v;
  if (node.t === "table") return [node.head, ...node.rows].map((row) => row.map(plainInline).join(" ")).join(" ");
  if (node.t === "box") return `${plainInline(node.title)} ${plainBlocks(node.body)}`;
  return "";
}).join(" ");
export const dressed = (text) => (text ? plainInline([{ t: "text", v: text }]) : text);
export const plain = (value) => typo(strip(Array.isArray(value) && value.length && BLOCKS.includes(value[0].t) ? plainBlocks(value) : plainInline(value || [])));

export function rich(list) {
  let found = false;
  walk(list, (node) => { if (["m", "math", "code", "b", "i", "a", "table", "pre", "ul", "ol", "box"].includes(node.t)) found = true; });
  return found;
}
export function hasMaths(list) {
  let found = false;
  walk(list, (node) => { if (node.t === "m" || node.t === "math") found = true; });
  return found;
}
