import { strip, walk } from "./markdown.mjs";
import { plainMaths } from "./plain-maths.mjs";

export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const mathsKey = (tex, display) => `${display ? "d" : "i"}:${tex}`;
const NUMBERED = /(\d)[ \u00a0](%|per cent)(?=$|[\s.,;:)\u201d"'\u2019])/g;
const typo = (text) => text.replace(NUMBERED, "$1\u00a0$2");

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
  const inline = (list) => list.map((node) => {
    if (node.t === "text") return esc(typo(node.v));
    if (node.t === "code") return `<code>${esc(node.v)}</code>`;
    if (node.t === "b") return `<strong>${inline(node.c)}</strong>`;
    if (node.t === "i") return `<em>${inline(node.c)}</em>`;
    if (node.t === "m") return formula(node.tex, false);
    if (node.t === "a") {
      const to = link ? link(node.href, node) : node.href;
      if (!to) return inline(node.c);
      return `<a href="${esc(to)}"${/^https:/.test(to) ? ' rel="noopener"' : ""}>${inline(node.c)}</a>`;
    }
    if (node.t === "cite") return node.keys.map((key) => {
      const ref = refs.get(key);
      if (!ref) throw new ComposeError(`no reference ${key}`);
      return `<a class="cite" href="${esc(ref.href)}" data-ref="${esc(key)}" rel="noopener" aria-label="Reference ${ref.number}: ${esc(ref.short)}">[${ref.number}]</a>`;
    }).join("");
    if (node.t === "eq") return `<a class="mx-ref" href="#eq-${esc(node.key)}" data-eq="${esc(node.key)}" aria-label="Formula ${eqs.get(node.key)}">(${eqs.get(node.key)})</a>`;
    throw new ComposeError(`no form for ${node.t}`);
  }).join("");

  function blocks(list, depth = 2, inPara = null) {
    let level = depth, out = "";
    for (const node of list) {
      if (node.t === "p") out += inPara ? `<p>${inline(node.c)}</p>` : `<p>${inline(node.c)}</p>`;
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
  const flow = (list, open = "<p>") => {
    if (!list.length) return "";
    const whole = blocks(list);
    return whole.startsWith("<p>") && whole.endsWith("</p>") ? whole.slice(3, -4).replaceAll("</p><p>", `</p>${open}`) : `</p>${whole}${open}`;
  };
  return { inline, blocks, flow, used };
}

export const plainInline = (list) => list.map((node) => {
  if (node.t === "text" || node.t === "code") return node.v;
  if (node.t === "m") return plainMaths(node.tex);
  if (node.t === "cite" || node.t === "eq") return "";
  return plainInline(node.c || []);
}).join("");

export function plainBlocks(list) {
  return list.map((node) => {
    if (node.t === "p" || node.t === "h") return plainInline(node.c);
    if (node.t === "ul" || node.t === "ol") return node.items.map(plainInline).join(" ");
    if (node.t === "math") return plainMaths(node.tex);
    if (node.t === "pre") return node.v;
    if (node.t === "table") return [node.head, ...node.rows].map((row) => row.map(plainInline).join(" ")).join(" ");
    if (node.t === "box") return `${plainInline(node.title)} ${plainBlocks(node.body)}`;
    return "";
  }).join(" ");
}
export const plain = (value) => strip(Array.isArray(value) && value.length && ["p", "h", "ul", "ol", "math", "pre", "table", "box"].includes(value[0].t) ? plainBlocks(value) : plainInline(value || []));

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
