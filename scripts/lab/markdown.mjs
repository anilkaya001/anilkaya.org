const ELSEWHERE = Object.freeze({ eqref: "a formula is named with {#eq:name} and called with [eq:name]", ref: "a formula is called with [eq:name]", label: "a formula is named with {#eq:name}", cite: "a work is cited with [@key]", citep: "a work is cited with [@key]", citet: "a work is cited with [@key]", footnote: "a remark stands in the sentence or in an ::: aside", emph: "slanted words are written *words*", textbf: "bold words are written **words**", textit: "slanted words are written *words*", begin: "a displayed formula stands between two lines of $$", end: "a displayed formula stands between two lines of $$" });
const PUNCT = new Set("\\`*$_[](){}#|<>-.!:~^&'\"+=,;/%@".split(""));
export const BOXES = Object.freeze(["statement", "proof", "example", "pitfall", "practice", "aside"]);
export const OLD_BOXES = Object.freeze(["callout", "lead"]);

const PERCENT = "a % begins a comment in TeX and swallows what follows it: write \\%";
const comment = (tex) => { const m = /(?<!\\)(?:\\\\)*%/.exec(tex); return m ? m.index + m[0].length - 1 : -1; };
export const strip = (text) => text.replace(/\s+/g, " ").trim();

export function splitOutside(text, mark) {
  let tick = 0, maths = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") { i++; continue; }
    if (c === "`") {
      let run = 1;
      while (text[i + run] === "`") run++;
      if (!tick) tick = run; else if (tick === run) tick = 0;
      i += run - 1; continue;
    }
    if (tick) continue;
    if (c === "$") { maths = !maths; continue; }
    if (!maths && text.startsWith(mark, i)) return [text.slice(0, i), text.slice(i + mark.length)];
  }
  return [text, null];
}

export function readInline(rows, say) {
  const src = rows.map((row) => row.s.trim()).join("\n");
  const starts = [];
  let total = 0;
  for (const row of rows) { starts.push([total, row.n]); total += row.s.trim().length + 1; }
  const lineAt = (i) => { let n = starts.length ? starts[0][1] : 0; for (const [from, line] of starts) if (from <= i) n = line; return n; };
  let i = 0;
  const wrong = (at, text) => say(lineAt(at), text);

  function closing(open) {
    let k = open;
    while (k < src.length) {
      if (src[k] === "\\") { k += 2; continue; }
      if (src[k] === "$") return k;
      k++;
    }
    return -1;
  }
  function bracketEnd(from) {
    let depth = 0, tick = false, maths = false;
    for (let k = from; k < src.length; k++) {
      const c = src[k];
      if (c === "\\") { k++; continue; }
      if (c === "`") { tick = !tick; continue; }
      if (tick) continue;
      if (c === "$") { maths = !maths; continue; }
      if (maths) continue;
      if (c === "[") depth++;
      else if (c === "]" && --depth === 0) return k;
    }
    return -1;
  }

  function run(stop, from) {
    const out = [];
    let text = "";
    const flush = () => { if (text) out.push({ t: "text", v: text }); text = ""; };
    while (i < src.length) {
      const c = src[i];
      if (stop && src.startsWith(stop, i) && !(stop === "*" && src[i + 1] === "*") && !/\s/.test(src[i - 1] || " ")) { i += stop.length; flush(); return out; }
      if (c === "\\") {
        const next = src[i + 1];
        if (next === "\n" || next === undefined) { wrong(i, "a backslash ends this line: LAB.md has no forced line break"); i++; continue; }
        if (next === "(" && src.indexOf("\\)", i + 2) > 0) wrong(i, "\\( and \\) are not used here: a formula stands between dollar signs, as in $x$");
        if (PUNCT.has(next)) { text += next; i += 2; continue; }
        const word = /^\\[A-Za-z]+/.exec(src.slice(i)), instead = word && Object.hasOwn(ELSEWHERE, word[0].slice(1)) ? ELSEWHERE[word[0].slice(1)] : null;
        wrong(i, instead ? `${word[0]} is not used here: ${instead}` : `${word ? word[0] : "\\" + next} stands outside a formula: put it between dollar signs`);
        text += src.slice(i, i + (word ? word[0].length : 2)); i += word ? word[0].length : 2; continue;
      }
      if (c === "`") {
        let ticks = 1;
        while (src[i + ticks] === "`") ticks++;
        const fence = "`".repeat(ticks), end = src.indexOf(fence, i + ticks);
        if (end < 0) { wrong(i, "a ` opens code that never closes"); text += fence; i += ticks; continue; }
        flush();
        let code = src.slice(i + ticks, end).replace(/\n/g, " ");
        if (ticks > 1) code = code.replace(/^ (?=.*\S)|(?<=\S.*) $/g, "");
        if (!code.trim()) wrong(i, "empty code between ` signs");
        out.push({ t: "code", v: code }); i = end + ticks; continue;
      }
      if (c === "$") {
        if (src[i + 1] === "$") { wrong(i, "$$ stands on a line of its own, before and after a displayed formula"); i += 2; continue; }
        const end = closing(i + 1), tex = end > 0 ? src.slice(i + 1, end) : "";
        if (end < 0 || /^\s|\s$/.test(tex) || !tex || /\n\s*\n/.test(tex)) {
          wrong(i, end < 0 ? "a $ opens a formula that never closes: write \\$ for dollars" : "a formula touches its dollar signs, as in $x$: write \\$ for dollars");
          text += "$"; i++; continue;
        }
        const swallowed = comment(tex);
        if (swallowed >= 0) wrong(i + 1 + swallowed, PERCENT);
        if (/^[0-9][0-9,.]*[^0-9]*\s[a-z]{3,}\s/.test(tex)) wrong(i, `"$${tex.slice(0, 24)}" reads like money: write \\$ for dollars`);
        flush(); out.push({ t: "m", tex: strip(tex), n: lineAt(i) }); i = end + 1; continue;
      }
      if (src.startsWith("**", i)) {
        if (/\s/.test(src[i + 2] || " ")) { wrong(i, "** opens nothing: bold touches its words, as in **word**"); text += "**"; i += 2; continue; }
        flush(); const at = i; i += 2; out.push({ t: "b", c: run("**", at) }); continue;
      }
      if (c === "*") {
        if (/\s/.test(src[i + 1] || " ")) { wrong(i, "a star that opens nothing: write \\* for a star, × for times"); text += "*"; i++; continue; }
        flush(); const at = i; i += 1; out.push({ t: "i", c: run("*", at) }); continue;
      }
      if (c === "[") {
        const end = bracketEnd(i);
        const inner = end > 0 ? src.slice(i + 1, end) : "", behind = end > 0 ? src.slice(end + 1) : "";
        if (/^\^/.test(inner)) { wrong(i, "a footnote is not part of LAB.md: say it in the sentence, or in an ::: aside"); text += `[${inner}]`; i = end + 1; continue; }
        if (/^@/.test(inner)) {
          const keys = inner.split(/[;,]/).map((part) => part.trim());
          if (keys.some((key) => !/^@[a-z][a-z0-9]*$/.test(key))) wrong(i, `[${inner}] is not a citation: write [@key], or [@one; @two]`);
          flush(); out.push({ t: "cite", keys: keys.map((key) => key.replace(/^@/, "")), n: lineAt(i) }); i = end + 1; continue;
        }
        if (/^eq:/.test(inner)) {
          if (!/^eq:[a-z][a-z0-9-]*$/.test(inner)) wrong(i, `[${inner}] is not the name of a formula: lower-case letters, digits and hyphens after eq:`);
          flush(); out.push({ t: "eq", key: inner.slice(3), n: lineAt(i) }); i = end + 1; continue;
        }
        const link = behind[0] === "(" ? /^\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/.exec(behind) : null;
        if (!link && /^\s*\((?:\/|https?:)/.test(behind)) wrong(i, /^\s/.test(behind) ? "the two halves of a link touch: [words](/lab/…/)" : "a link that never closes: write [words](/lab/…/)");
        if (link && (/^(https?:|\/|#|[a-z][\w-]*\/|www\.)/.test(link[1]) || !link[1] || (/^[a-z][\w.-]{3,}$/i.test(link[1]) && /\p{L}{3}/u.test(inner)))) {
          const href = link[1];
          if (!/^(\/|https:\/\/)/.test(href)) wrong(i, `the link "${href}" must start with / inside the site or with https://`);
          if (!inner.trim()) wrong(i, "a link without words");
          flush();
          const save = i, whole = end + 1 + link[0].length;
          i = save + 1;
          const parts = linkWords(end);
          out.push({ t: "a", href, c: parts, n: lineAt(save) }); i = whole; continue;
        }
        text += c; i++; continue;
      }
      if (src.startsWith("<!--", i)) { const end = src.indexOf("-->", i); wrong(i, "a comment between <!-- and --> would be printed: delete it, a remark for the author stands in the commit"); i = end < 0 ? src.length : end + 3; continue; }
      if (c === "&" && /^&(?:[a-z]{2,8}|#\d{2,5}|#x[\da-f]{2,5});/i.test(src.slice(i))) wrong(i, `${/^&[^;]*;/.exec(src.slice(i))[0]} is HTML and would be printed as it stands: type the character itself`);
      if (c === "!" && src[i + 1] === "[" && bracketEnd(i + 1) > 0 && src[bracketEnd(i + 1) + 1] === "(") { wrong(i, "a picture is not placed with ![ ]: name one with figure: film/picture in the settings, or draw it with python"); i = src.indexOf(")", i) < 0 ? src.length : src.indexOf(")", i) + 1; continue; }
      if (src.startsWith("~~", i)) { wrong(i, "~~ is not part of LAB.md: leave the words out"); i += 2; continue; }
      if (c === "@" && !/[\w@[]/.test(src[i - 1] || " ") && /^@[a-z]{2,}\d{4}[a-z]?(?!\w)/.test(src.slice(i))) wrong(i, `a citation stands in square brackets: [${/^@\w+/.exec(src.slice(i))[0]}]`);
      if (c === "<" && /^<\/?[A-Za-z][^<>]*>/.test(src.slice(i))) {
        const tag = /^<\/?[A-Za-z][^<>]*>/.exec(src.slice(i))[0];
        wrong(i, `raw HTML ${tag}: the text is Markdown only (write \\< for a less-than sign)`);
        text += tag; i += tag.length; continue;
      }
      if (c === "_" && /(^|[\s(])$/.test(src.slice(0, i)) && /^_[^_\s][^_]*_(?=[\s.,;:)]|$)/.test(src.slice(i))) wrong(i, "_words_ are not slanted here: write *words*");
      if (/[\u200b\u200c\u200d\u2060\ufeff\u00ad]/.test(c)) { wrong(i, `an invisible character (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}) stands here: delete it`); i++; continue; }
      text += c === "\n" ? " " : c; i++;
    }
    flush();
    if (stop) wrong(from, `${stop} opens ${stop === "**" ? "bold" : "slanted"} words that never close`);
    return out;
  }
  function linkWords(end) {
    const inner = src.slice(i, end), at = i;
    const rowsHere = inner.split("\n").map((s, k) => ({ s, n: lineAt(at) + k }));
    return readInline(rowsHere, say);
  }
  return run(null, 0);
}

const FENCE = /^\s*(`{3,})\s*(.*?)\s*$/;
const MATHS_LINE = /^\s*\$\$(.*)$/;
const LABEL = /\{#([^}]*)\}\s*$/;
const ITEM = /^(-|\d+\.)\s+(.*)$/;
const NEARLY = Object.freeze([
  [/^\s*[*+•·]\s+(?=\S)/, "an item of a list begins with - and a space"],
  [/^\s*\d{1,2}\)\s+(?=\S)/, "a numbered item is written 1. and not 1)"],
  [/^\s+(?:-|\d+\.)\s+(?=\S)/, "a list stands at the left edge: no space before its - or its number"],
]);
function nearly(row, say) {
  for (const [form, text] of NEARLY) if (form.test(row.s)) { say(row.n, text); return { ...row, s: row.s.replace(form, "") }; }
  return row;
}

export function readFence(lines, at, say) {
  const open = FENCE.exec(lines[at].s);
  const mark = open[1], info = open[2];
  const body = [];
  let k = at + 1;
  for (; k < lines.length; k++) {
    const close = FENCE.exec(lines[k].s);
    if (close && !close[2] && close[1].length >= mark.length) break;
    body.push(lines[k].s);
  }
  if (k >= lines.length) say(lines[at].n, `${mark} opens a block that never closes`);
  while (body.length && !body[0].trim()) body.shift();
  while (body.length && !body[body.length - 1].trim()) body.pop();
  const [lang = "", role = "", ...rest] = info.split(/\s+/);
  if (rest.length) say(lines[at].n, `"${info}" says too much after ${mark}: a language and at most one role`);
  return { node: { t: "pre", lang, role, v: body.join("\n"), n: lines[at].n, from: lines[at].n + 1 }, next: k + 1 };
}

export const isFence = (line) => FENCE.test(line.s);

function readMaths(lines, at, say) {
  const first = MATHS_LINE.exec(lines[at].s)[1].trim();
  let key = null, tex = [], k = at;
  const label = (text, n) => {
    const m = LABEL.exec(text);
    if (!m) return text;
    if (!/^eq:[a-z][a-z0-9-]*$/.test(m[1])) say(n, `{#${m[1]}} is not the name of a formula: write {#eq:name} in lower-case letters`);
    if (key) say(n, "this formula has two names");
    key = m[1].replace(/^eq:/, "");
    return text.slice(0, m.index).trim();
  };
  const rest = label(first, lines[at].n);
  if (rest) {
    const one = /^(.*?)\s*\$\$\s*(\{#[^}]*\})?\s*$/.exec(first);
    if (comment(rest) >= 0) say(lines[at].n, PERCENT);
    if (one) { if (one[2]) label(one[2], lines[at].n); tex = [one[1]]; return { node: { t: "math", tex: strip(tex.join(" ")), key, n: lines[at].n }, next: at + 1 }; }
    tex.push(rest);
  }
  for (k = at + 1; k < lines.length; k++) {
    const s = lines[k].s;
    if (MATHS_LINE.test(s)) {
      const tail = label(MATHS_LINE.exec(s)[1].trim(), lines[k].n);
      if (tail) say(lines[k].n, "nothing stands after the closing $$");
      break;
    }
    if (!s.trim()) { say(lines[k].n, "an empty line inside a displayed formula: close it with $$ first"); break; }
    if (comment(s) >= 0) say(lines[k].n, PERCENT);
    tex.push(s.trim());
  }
  if (k >= lines.length) say(lines[at].n, "$$ opens a displayed formula that never closes");
  const whole = strip(tex.join(" "));
  if (!whole) say(lines[at].n, "an empty formula");
  return { node: { t: "math", tex: whole, key, n: lines[at].n }, next: k + 1 };
}

function cells(row) {
  const text = row.s.trim().replace(/^\|/, "");
  const out = [];
  let rest = text;
  for (;;) {
    const [head, tail] = splitOutside(rest, "|");
    if (tail === null) { if (head.trim()) out.push(head.trim()); break; }
    out.push(head.trim());
    rest = tail;
    if (!rest.trim()) break;
  }
  return out;
}

function readTable(lines, at, say) {
  let k = at;
  const rows = [];
  while (k < lines.length && /^\s*\|/.test(lines[k].s)) rows.push(lines[k++]);
  const node = { t: "table", head: [], align: [], rows: [], n: lines[at].n };
  if (rows.length < 3 || !/^\s*\|[\s:|-]+\|?\s*$/.test(rows[1].s)) { say(lines[at].n, "a table is a head, a line of |---|---| and at least one row"); return { node, next: k }; }
  const head = cells(rows[0]);
  node.align = cells(rows[1]).map((cell) => (/^:-+:$/.test(cell) ? "center" : /-:$/.test(cell) ? "right" : ""));
  if (node.align.length !== head.length) say(rows[1].n, `the head has ${head.length} columns and the line under it ${node.align.length}`);
  node.head = head.map((cell) => readInline([{ s: cell, n: rows[0].n }], say));
  for (const row of rows.slice(2)) {
    const own = cells(row);
    if (own.length !== head.length) say(row.n, `this row has ${own.length === 1 ? "one cell" : `${own.length} cells`}, the head ${head.length}: an empty cell is written | |`);
    while (own.length < head.length) own.push("");
    node.rows.push(own.map((cell) => readInline([{ s: cell, n: row.n }], say)));
  }
  return { node, next: k };
}

function readList(lines, at, say) {
  const ordered = /^\d/.test(lines[at].s.trim());
  const items = [];
  let k = at;
  while (k < lines.length) {
    const m = ITEM.exec(lines[k].s);
    if (!m) break;
    if (/^\d/.test(m[1]) !== ordered) { if (items.length) break; }
    if (/^\[[ xX]?\]/.test(m[2])) say(lines[k].n, "a choice with [ ] or [x] stands only in a question");
    const rows = [{ s: m[2], n: lines[k].n }];
    k++;
    while (k < lines.length && lines[k].s.trim() && !ITEM.test(lines[k].s)) {
      if (/^\s+(-|\d+\.)\s/.test(lines[k].s)) say(lines[k].n, "a list inside a list: LAB.md has one level");
      if (/^(:::|\$\$|\|)/.test(lines[k].s.trim()) || isFence(lines[k])) break;
      rows.push(lines[k++]);
    }
    if (ordered && Number.parseInt(m[1], 10) !== items.length + 1) say(rows[0].n, `item ${m[1]} should be ${items.length + 1}.`);
    items.push(readInline(rows, say));
    let next = k;
    while (next < lines.length && !lines[next].s.trim()) next++;
    if (next > k && next < lines.length && ITEM.test(lines[next].s) && /^\d/.test(lines[next].s) === ordered && (!ordered || Number.parseInt(lines[next].s, 10) === items.length + 1)) k = next;
  }
  return { node: { t: ordered ? "ol" : "ul", items, n: lines[at].n }, next: k };
}

export function readBlocks(lines, say, inside = "") {
  const out = [];
  let k = 0;
  while (k < lines.length) {
    const line = lines[k], s = line.s, t = s.trim();
    if (!t) { k++; continue; }
    if (isFence(line)) { const got = readFence(lines, k, say); out.push(got.node); k = got.next; continue; }
    if (/^:::/.test(t)) {
      const m = /^:::\s*([a-z]+)\s*(.*)$/.exec(t);
      if (!m) { say(line.n, t === ":::" ? "::: closes nothing" : `"${t}" is not a block: write ::: kind Title`); k++; continue; }
      const [, kind, title] = m, body = [];
      let end = k + 1, fence = "";
      for (; end < lines.length; end++) {
        const f = FENCE.exec(lines[end].s);
        if (f) fence = fence ? (!f[2] && f[1].length >= fence.length ? "" : fence) : f[1];
        else if (!fence && lines[end].s.trim() === ":::") break;
        else if (!fence && /^\s*:::\s*[a-z]/.test(lines[end].s)) { say(lines[end].n, `a block opens inside the ${kind} of line ${line.n}: close that one with ::: first`); break; }
        body.push(lines[end]);
      }
      if (end >= lines.length) say(line.n, `::: ${kind} never closes`);
      if (!BOXES.includes(kind) && !OLD_BOXES.includes(kind)) say(line.n, `there is no block "${kind}": ${BOXES.join(", ")}`);
      if (BOXES.includes(kind) && !title.trim()) say(line.n, `::: ${kind} needs a title`);
      const blocks = readBlocks(body, say, kind);
      if (!blocks.length) say(line.n, `::: ${kind} is empty`);
      out.push({ t: "box", kind, old: OLD_BOXES.includes(kind), title: readInline([{ s: title, n: line.n }], say), body: blocks, n: line.n });
      k = end < lines.length && lines[end].s.trim() === ":::" ? end + 1 : end;
      continue;
    }
    if (MATHS_LINE.test(s)) { const got = readMaths(lines, k, say); out.push(got.node); k = got.next; continue; }
    if (/^#/.test(t) && /^#+(\s|$)/.test(t)) {
      const m = /^(#+)\s+(.+?)\s*#*$/.exec(t);
      if (!m || m[1].length < 2 || m[1].length > 3) say(line.n, "a heading is ## or ### and its words");
      if (inside) say(line.n, `a heading inside a ${inside} block`);
      if (m) out.push({ t: "h", d: Math.min(3, Math.max(2, m[1].length)), c: readInline([{ s: m[2], n: line.n }], say), n: line.n });
      k++; continue;
    }
    if (/^\s*\|/.test(s)) { const got = readTable(lines, k, say); out.push(got.node); k = got.next; continue; }
    if (ITEM.test(s)) { const got = readList(lines, k, say); out.push(got.node); k = got.next; continue; }
    if (/^==\s*[a-z]+\s*\|/.test(t)) { say(line.n, "a stage opens with three signs: === type | id | title"); k++; continue; }
    if (/^===/.test(t)) { say(line.n, "=== opens a stage and stands at the start of a line of its own"); k++; continue; }
    if (/^(---|\*\*\*|___)$/.test(t)) { say(line.n, "a rule across the page is not part of LAB.md"); k++; continue; }
    if (/^>/.test(t)) say(line.n, "quotes with > are not part of LAB.md");
    const rows = [];
    while (k < lines.length && lines[k].s.trim() && !isFence(lines[k]) && !/^\s*(:::|\$\$|\|)/.test(lines[k].s) && !/^#{1,6}\s/.test(lines[k].s) && !(rows.length && ITEM.test(lines[k].s))) rows.push(lines[k++]);
    const ruled = rows.find((row, i) => i && /^\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+$/.test(row.s));
    if (ruled) { say(ruled.n, "every row of a table begins and ends with |"); continue; }
    out.push({ t: "p", c: readInline(rows.map((row) => nearly(row, say)), say), n: line.n });
  }
  return out;
}

export function walk(nodes, visit) {
  for (const node of nodes || []) {
    visit(node);
    if (node.t === "table") { node.head.forEach((cell) => walk(cell, visit)); node.rows.forEach((row) => row.forEach((cell) => walk(cell, visit))); }
    else if (node.t === "ul" || node.t === "ol") node.items.forEach((item) => walk(item, visit));
    else if (node.t === "box") { walk(node.title, visit); walk(node.body, visit); }
    else if (node.c) walk(node.c, visit);
  }
}
