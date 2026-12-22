import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SHEETS_DIR = "assets/css/pages";
export const SHEETS_BUDGET = Object.freeze({ short: 2 });

const isName = (c) => /[\w-]/.test(c) || c > "\u007f";

function quoted(text, i) {
  const q = text[i];
  for (i++; i < text.length && text[i] !== q; i++) if (text[i] === "\\") i++;
  return i + 1;
}

function closeOf(text, i, open, shut) {
  let depth = 0;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") i++;
    else if (c === '"' || c === "'") i = quoted(text, i) - 1;
    else if (c === open) depth++;
    else if (c === shut && --depth === 0) return i;
  }
  throw new Error("build-flows-sheets: an unclosed " + open);
}

export function splitTop(text, sep = ",") {
  const out = [];
  let from = 0, depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") i++;
    else if (c === '"' || c === "'") i = quoted(text, i) - 1;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === sep && depth === 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  out.push(text.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}

export function parseSheet(text) {
  const src = text.replace(/\/\*[^]*?\*\//g, "");
  const block = (i, end) => {
    const nodes = [];
    let from = i, depth = 0;
    while (i < end) {
      const c = src[i];
      if (c === "\\") { i += 2; continue; }
      if (c === '"' || c === "'") { i = quoted(src, i); continue; }
      if (c === "(") { depth++; i++; continue; }
      if (c === ")") { depth--; i++; continue; }
      if (depth > 0) { i++; continue; }
      if (c === ";" ) {
        const s = src.slice(from, i).trim();
        if (s) nodes.push(s.startsWith("@") ? { t: "say", text: s } : declOf(s));
        from = ++i;
        continue;
      }
      if (c === "{") {
        const head = src.slice(from, i).trim(), shut = closeOf(src, i, "{", "}");
        if (/^--[\w-]+\s*:/.test(head)) { i = shut + 1; continue; }
        if (head.startsWith("@")) {
          const m = /^@([\w-]+)\s*([^]*)$/.exec(head);
          nodes.push({ t: "at", name: m[1].toLowerCase(), prelude: m[2].trim(), body: block(i + 1, shut) });
        } else nodes.push({ t: "rule", sel: head, body: block(i + 1, shut) });
        from = i = shut + 1;
        continue;
      }
      i++;
    }
    const s = src.slice(from, end).trim();
    if (s) nodes.push(s.startsWith("@") ? { t: "say", text: s } : declOf(s));
    return nodes;
  };
  return block(0, src.length);
}

function declOf(s) {
  const at = s.indexOf(":");
  if (at < 1) throw new Error("build-flows-sheets: not a declaration: " + s.slice(0, 80));
  const prop = s.slice(0, at).trim();
  return { t: "decl", prop: prop.startsWith("--") ? prop : prop.toLowerCase(), value: s.slice(at + 1).trim() };
}

export function printSheet(nodes) {
  return nodes.map((n) => n.t === "decl" ? n.prop + ":" + n.value + ";" : n.t === "say" ? n.text + ";" : n.t === "rule" ? n.sel + "{" + printSheet(n.body) + "}\n" : "@" + n.name + (n.prelude ? " " + n.prelude : "") + "{" + printSheet(n.body) + "}\n").join("");
}

const camel = (name) => name.replace(/-([a-z])/g, (m, c) => c.toUpperCase());

export const PASSING = /const ACROSS = "[^"]*";/;

export function vocabularyOf(texts, { page = "", fixed = {} } = {}) {
  const words = new Set(), prefixes = new Set(), suffixes = new Set(), props = new Set(), propPrefixes = new Set();
  for (const raw of texts) {
    const text = raw.replace(PASSING, "");
    for (const m of text.matchAll(/[A-Za-z_][\w-]*/g)) { words.add(m[0]); if (m[0].length > 2 && m[0].endsWith("-")) prefixes.add(m[0]); }
    for (const m of text.matchAll(/([A-Za-z_][\w-]*)(?:["'`]\s*\+|\$\{)/g)) prefixes.add(m[1]);
    for (const m of text.matchAll(/(?:["'`]|\})(-[\w-]+)/g)) if (m[1].length > 1) suffixes.add(m[1]);
    for (const m of text.matchAll(/--[\w-]*/g)) if (m[0].length > 2) props.add(m[0]);
    for (const m of text.matchAll(/(--[\w-]*)(?:["'`]\s*\+|\$\{)/g)) propPrefixes.add(m[1]);
  }
  const long = [...prefixes].filter((p) => p.length > SHEETS_BUDGET.short || p.endsWith("-"));
  const short = [...prefixes].filter((p) => p.length <= SHEETS_BUDGET.short && !p.endsWith("-"));
  const ends = [...suffixes];
  const memo = new Map();
  const known = (name) => {
    if (words.has(name)) return true;
    let hit = memo.get(name);
    if (hit === undefined) {
      hit = long.some((p) => name.length > p.length && name.startsWith(p)) || short.some((p) => name.length > p.length && name.startsWith(p) && /^[\dA-Z]/.test(name.slice(p.length))) || ends.some((e) => name.length > e.length && name.endsWith(e));
      memo.set(name, hit);
    }
    return hit;
  };
  const attribute = (inner) => {
    const m = /^\s*([\w-]+)\s*(?:([~|^$*]?=)\s*("[^"]*"|'[^']*'|[^\s\]]+)\s*[isIS]?)?\s*$/.exec(inner);
    if (!m) return true;
    const name = m[1].toLowerCase(), value = m[3] === undefined ? null : m[3].replace(/^["']|["']$/g, "");
    if (Object.hasOwn(fixed, name)) return value === null || m[2] !== "=" || value === fixed[name];
    if (name === "data-flows-page" && m[2] === "=") return value === page;
    if (!name.startsWith("data-")) return true;
    return words.has(name) || words.has(camel(name.slice(5))) || known(name);
  };
  return { words, props, propPrefixes: [...propPrefixes], known, attribute, fixed };
}

const constant = (inner, vocab) => {
  const m = /^\[\s*([\w-]+)\s*(?:=\s*["']?([^"'\]]*)["']?\s*)?\]$/.exec(inner.trim());
  return !!m && Object.hasOwn(vocab.fixed, m[1]) && (m[2] === undefined || m[2] === vocab.fixed[m[1]]);
};

export function canMatch(selector, vocab) {
  const s = selector;
  let i = 0, body = false;
  const name = (from) => { let j = from; while (j < s.length && (s[j] === "\\" || isName(s[j]))) j += s[j] === "\\" ? 2 : 1; return [s.slice(from, j).replace(/\\(.)/g, "$1"), j]; };
  while (i < s.length) {
    const c = s[i];
    if (c === "." || c === "#") {
      const [n, j] = name(i + 1);
      if (n === "flows-body") body = true;
      if (!vocab.known(n)) return false;
      i = j;
    } else if (c === "[") {
      const j = closeOf(s, i, "[", "]");
      if (!vocab.attribute(s.slice(i + 1, j))) return false;
      i = j + 1;
    } else if (c === ":") {
      const element = s[i + 1] === ":", [n, j] = name(i + (element ? 2 : 1));
      if (s[j] !== "(") { i = j; continue; }
      const k = closeOf(s, j, "(", ")"), inner = s.slice(j + 1, k), pseudo = n.toLowerCase();
      if (!element) {
        if (pseudo === "not" && body && splitTop(inner).some((x) => constant(x, vocab))) return false;
        if (/^(is|where|matches|-webkit-any|-moz-any)$/.test(pseudo) && !splitTop(inner).some((x) => canMatch(x, vocab))) return false;
        if (pseudo === "has" && !splitTop(inner).some((x) => canMatch(x.replace(/^[>+~]\s*/, ""), vocab))) return false;
      }
      i = k + 1;
    } else if (isName(c)) {
      const [n, j] = name(i);
      if (n === "body") body = true;
      i = j;
    } else { if (/[\s>+~]/.test(c)) body = false; i++; }
  }
  return true;
}

const FRESH = /(?:shape|color-mix|oklch|oklab|sibling-index|if|attr|round|mod|rem|light-dark)\(|corner-|superellipse|-webkit-|-moz-/;

export function purge(nodes, vocab) {
  const walk = (list) => {
    const out = [];
    for (const n of list) {
      if (n.t === "rule") {
        const kept = splitTop(n.sel).filter((x) => canMatch(x, vocab));
        if (!kept.length) continue;
        const inside = walk(n.body);
        if (inside.length) out.push({ t: "rule", sel: kept.join(","), body: inside });
      } else if (n.t === "at" && /^(media|supports|container|layer|scope|starting-style)$/.test(n.name)) {
        const inside = walk(n.body);
        if (inside.length) out.push({ ...n, body: inside });
      } else out.push(n);
    }
    return out;
  };
  return walk(nodes);
}

export function settle(nodes) {
  const last = new Map();
  let at = 0;
  const visit = (list, where, f) => {
    for (const n of list) {
      if (n.t === "rule") { f(n, where + "|" + n.sel); visit(n.body, where + "|" + n.sel, f); }
      else if (n.t === "at" && n.name !== "keyframes" && n.name !== "font-face" && n.name !== "property") visit(n.body, where + "|@" + n.name + " " + n.prelude, f);
    }
  };
  visit(nodes, "", (n, key) => { for (const d of n.body) if (d.t === "decl") last.set(key + "|" + d.prop + (/!\s*important$/.test(d.value) ? "!" : ""), { at: at++, fresh: FRESH.test(d.value), text: d.value }); });
  at = 0;
  let dropped = 0;
  visit(nodes, "", (n, key) => {
    n.body = n.body.filter((d) => {
      if (d.t !== "decl") return true;
      const end = last.get(key + "|" + d.prop + (/!\s*important$/.test(d.value) ? "!" : "")), mine = at++;
      if (end.at === mine || (end.fresh && end.text !== d.value)) return true;
      dropped++;
      return false;
    });
  });
  const clean = (list) => list.filter((n) => { if (n.t !== "rule" && !(n.t === "at" && /^(media|supports|container|layer|scope|starting-style)$/.test(n.name))) return true; n.body = clean(n.body); return n.body.length > 0; });
  return { nodes: clean(nodes), dropped };
}

export function namesIn(nodes) {
  const out = new Set();
  const visit = (xs) => { for (const n of xs) {
    if (n.t === "decl") { for (const m of n.value.matchAll(/--[\w-]+/g)) out.add(m[0]); if (/^(-webkit-)?animation(-name)?$/.test(n.prop)) for (const w of n.value.split(/[\s,]+/)) out.add(w); }
    else if (n.t !== "say") { for (const m of (n.prelude || "").matchAll(/--[\w-]+/g)) out.add(m[0]); visit(n.body); }
  } };
  visit(nodes);
  return out;
}

export function sweepNames(nodes, vocab) {
  let list = nodes;
  for (;;) {
    const uses = new Set(vocab.props), frames = new Set();
    const note = (text) => { for (const m of text.matchAll(/--[\w-]+/g)) uses.add(m[0]); };
    const visit = (xs) => { for (const n of xs) {
      if (n.t === "decl") { note(n.value); if (/^(-webkit-)?animation(-name)?$/.test(n.prop) || n.prop.startsWith("--")) for (const w of n.value.split(/[\s,]+/)) frames.add(w); }
      else if (n.t === "say") note(n.text);
      else { if (n.t === "at" && n.name !== "property") note(n.prelude); if (n.t === "rule") note(n.sel); visit(n.body); }
    } };
    visit(list);
    const used = (prop) => uses.has(prop) || vocab.propPrefixes.some((p) => p.length > 2 && prop.startsWith(p));
    let cut = 0;
    const walk = (xs) => xs.filter((n) => {
      if (n.t === "decl") { if (n.prop.startsWith("--") && !used(n.prop)) { cut++; return false; } return true; }
      if (n.t === "at" && n.name === "property") { if (!used(n.prelude.trim())) { cut++; return false; } return true; }
      if (n.t === "at" && /keyframes$/.test(n.name)) { const id = n.prelude.trim(); if (!frames.has(id) && !vocab.words.has(id)) { cut++; return false; } return true; }
      if (n.t === "say") return true;
      if (n.t === "at" && n.name === "font-face") return true;
      const had = n.body.length;
      n.body = walk(n.body);
      if (had && !n.body.length) { cut++; return false; }
      return true;
    });
    list = walk(list);
    if (!cut) return list;
  }
}

export function compile(texts, vocab) {
  const all = texts.flatMap(parseSheet);
  const held = purge(all, vocab), { nodes, dropped } = settle(held);
  return { text: printSheet(sweepNames(nodes, vocab)), dropped };
}

export function scriptsOf(root, html) {
  const seen = new Set(), queue = [];
  const add = (p) => { const f = p.replace(/\?.*$/, ""); if (!seen.has(f) && existsSync(path.join(root, f))) { seen.add(f); queue.push(f); } };
  for (const m of html.matchAll(/\/assets\/js\/[\w.-]+\.js/g)) add(m[0]);
  while (queue.length) {
    const text = readFileSync(path.join(root, queue.shift()), "utf8");
    for (const m of text.matchAll(/(?:\/assets\/js\/)?((?:flows|storage|nav)[\w.-]*\.js)\b/g)) add("/assets/js/" + m[1]);
  }
  return [...seen].sort();
}

export function lateSheetsOf(root, texts, eager) {
  const out = new Set();
  for (const text of texts) for (const m of text.matchAll(/(?:\/assets\/css\/)?((?:flows|base|lab)[\w-]*\.css)\b/g)) { const f = "/assets/css/" + m[1]; if (!eager.includes(f) && existsSync(path.join(root, f))) out.add(f); }
  return [...out].sort();
}

const LINK = /<link rel="stylesheet" href="(\/assets\/css\/[\w./-]+\.css)\?v=\d+">\n?/g;
export const sheetsOf = (html) => [...html.matchAll(LINK)].map((m) => m[1]);

const SAID = Object.freeze({ text: "A first sentence. A second sentence.", generatedAt: "2026-12-21T21:45:00.000Z" });
const PICK = Object.freeze({ t: "SPY", r: 1, text: "A first sentence. A second sentence.", why: "leader" });
export const SUMMARIES = Object.freeze([
  null,
  Object.freeze({ ...SAID, llm: false, guard: "" }),
  Object.freeze({ ...SAID, llm: true, model: "@cf/a/b" }),
  Object.freeze({ ...SAID, llm: true, model: "@cf/a/b", night: Object.freeze({ status: "ok", session: "2026-12-21", built: 1, at: 1, until: 8.64e15, lead: 0, picks: Object.freeze([
    Object.freeze({ ...PICK, side: "long", llm: true, modelName: "B", nw: true }), Object.freeze({ ...PICK, side: "long", llm: false, why: "climber", dr: 2 }),
    Object.freeze({ ...PICK, side: "short", llm: false, dr: -2 }), Object.freeze({ ...PICK, side: "short", llm: false, dr: 0 }),
  ]) }) }),
]);

export async function pagesOf(root = ROOT) {
  const { flowsPageRows } = await import(path.join(root, "server/routes/flows-pages.js"));
  const { FLOWS_PAGES, notFoundPage, designPageOf, designShell } = await import(path.join(root, "shared/flows-pages.js"));
  const vars = { ...Object.fromEntries([...readFileSync(path.join(root, "wrangler.toml"), "utf8").matchAll(/^(FLOWS_[A-Z0-9_]+) = "([^"]*)"/gm)].map((m) => [m[1], m[2]])), FLOWS_SHEETS: "" };
  const open = { ...vars, FLOWS_DESIGN: "2" };
  for (const k of Object.keys(open)) if (open[k] === "owner" || open[k] === "off") open[k] = "on";
  const out = new Map();
  for (const env of [{ ...vars, FLOWS_DESIGN: "2" }, open]) for (const owner of [false, true]) for (const user of [true, false]) for (const summary of user ? SUMMARIES : [null]) {
    const rows = flowsPageRows({ currentFlowsUser: async () => (user ? { username: "u" } : null), readFlowsSummary: async () => summary, isOwner: () => owner, scenesOn: () => true, voldeskOn: () => true, macroOn: () => true, macroLiveOn: () => true, now: () => Date.UTC(2026, 11, 22, 15) });
    for (const row of rows) {
      if (!row.path.endsWith("/") || (summary && row.path !== "/flows/")) continue;
      for (const query of ["", "?v=books", "?t=SPY"]) {
        const url = new URL("https://example.test" + row.path + query);
        if (query === "?t=SPY" && row.path !== "/flows/ticker/" && row.path !== "/flows/strategy/") continue;
        let html;
        try { html = await (await row.handler({ request: new Request(url), url, env, session: null, ctx: {} })).text(); } catch { continue; }
        const page = designPageOf(html);
        if (page && sheetsOf(html).length) { if (!out.has(page)) out.set(page, new Set()); out.get(page).add(html); }
      }
    }
  }
  const lost = designShell(notFoundPage(), true), refused = designShell(FLOWS_PAGES.loginPage({ error: "x" }), true);
  for (const html of [lost, refused]) { const page = designPageOf(html); if (page && sheetsOf(html).length) { if (!out.has(page)) out.set(page, new Set()); out.get(page).add(html); } }
  return new Map([...out].map(([page, set]) => [page, [...set]]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

export const FIXED = Object.freeze({ "data-design": "2", "data-lux": "1" });

export async function buildSheets(root = ROOT, minify = null) {
  const esbuild = minify ? null : createRequire(path.join(root, "tests/package.json"))("esbuild");
  const small = minify || ((css) => esbuild.transformSync(css, { loader: "css", minify: true, target: "esnext", legalComments: "none", logLevel: "silent" }).code);
  const files = new Map(), notes = [];
  for (const [page, htmls] of await pagesOf(root)) {
    const lists = new Set(htmls.map((html) => sheetsOf(html).join(" ")));
    if (lists.size !== 1) throw new Error(`build-flows-sheets: ${page} is served with ${lists.size} different lists of sheets`);
    const sheets = [...lists][0].split(" "), scripts = scriptsOf(root, htmls.join("\n"));
    const said = [...htmls, ...scripts.map((f) => readFileSync(path.join(root, f), "utf8"))], late = lateSheetsOf(root, said, sheets);
    const vocab = vocabularyOf(said, { page, fixed: FIXED });
    for (const f of late) for (const n of namesIn(parseSheet(readFileSync(path.join(root, f), "utf8")))) (n.startsWith("--") ? vocab.props : vocab.words).add(n);
    const texts = sheets.map((f) => readFileSync(path.join(root, f), "utf8"));
    const { text, dropped } = compile(texts, vocab), css = small(text).trimEnd() + "\n";
    files.set(`${SHEETS_DIR}/${page}.css`, css);
    notes.push({ page, sheets, late, scripts: scripts.length, from: texts.reduce((s, x) => s + Buffer.byteLength(x), 0), to: Buffer.byteLength(css), dropped });
  }
  return { files, notes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check"), { files, notes } = await buildSheets();
  const dir = path.join(ROOT, SHEETS_DIR), have = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".css")).map((f) => SHEETS_DIR + "/" + f) : [];
  const stale = [];
  if (!check) mkdirSync(dir, { recursive: true });
  for (const [name, css] of files) {
    const f = path.join(ROOT, name), same = existsSync(f) && readFileSync(f, "utf8") === css;
    if (!same) { stale.push(name); if (!check) writeFileSync(f, css); }
  }
  for (const f of have) if (!files.has(f)) { stale.push(f); if (!check) unlinkSync(path.join(ROOT, f)); }
  if (process.argv.includes("--list")) for (const n of notes) console.log(`${n.page.padEnd(12)} ${String(n.sheets.length).padStart(2)} sheets ${(n.from / 1024).toFixed(0).padStart(4)} KB -> ${(n.to / 1024).toFixed(0).padStart(4)} KB, ${n.scripts} scripts, ${n.dropped} overridden`);
  const total = notes.reduce((s, n) => s + n.to, 0);
  if (check && stale.length) { console.error("build-flows-sheets: stale: " + stale.join(", ") + "; run node scripts/build-flows-sheets.mjs"); process.exit(1); }
  console.log(`build-flows-sheets: ${files.size} page sheets, ${(total / 1024).toFixed(0)} KB in all${stale.length ? ", " + stale.length + (check ? " stale" : " written") : ", current"}`);
}
