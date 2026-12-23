import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PAGE = 12000;

export const tokens = (chars) => Math.round(chars / 4);

export function outline(source) {
  const out = [], lines = source.split("\n");
  let fence = false, at = 0;
  for (const line of lines) {
    if (/^(?:```|~~~)/.test(line)) fence = !fence;
    const hit = fence ? null : /^(#{1,4}) (.+)$/.exec(line);
    if (hit) out.push({ depth: hit[1].length, title: hit[2].trim(), from: at });
    at += line.length + 1;
  }
  return out.map((h, i) => {
    const next = out.slice(i + 1).find((n) => n.depth <= h.depth);
    return { ...h, to: next ? next.from : source.length };
  });
}

export function section(source, wanted, from = 0) {
  const heads = outline(source), word = wanted.toLowerCase();
  const hit = heads.find((h) => h.title.toLowerCase() === word) || heads.find((h) => h.title.toLowerCase().includes(word));
  if (!hit) return null;
  const whole = source.slice(hit.from, hit.to).trimEnd(), part = whole.slice(from, from + PAGE);
  const left = whole.length - from - part.length;
  return { title: hit.title, text: part, left, next: left > 0 ? from + part.length : null };
}

export function find(source, word, most = 20) {
  const heads = outline(source), out = [], needle = word.toLowerCase();
  let at = 0;
  for (const line of source.split("\n")) {
    const i = line.toLowerCase().indexOf(needle);
    if (i >= 0) {
      const head = heads.filter((h) => h.from <= at).pop();
      out.push(`${head ? head.title : "top"}: ${i > 90 ? "…" : ""}${line.slice(Math.max(0, i - 90), i + 130).trim()}`);
    }
    at += line.length + 1;
  }
  return out.length > most ? [...out.slice(0, most), `(${out.length - most} more)`] : out;
}

export function documents(root = ROOT) {
  const top = readdirSync(root).filter((f) => f.endsWith(".md")).map((f) => f);
  const docs = readdirSync(path.join(root, "docs"), { recursive: true }).map(String).filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`);
  return [...top, ...docs].map((f) => ({ file: f, size: statSync(path.join(root, f)).size })).sort((a, b) => a.size - b.size);
}

export function pick(list, name) {
  const word = name.toLowerCase().replace(/\.md$/, "");
  const base = (f) => path.basename(f, ".md").toLowerCase();
  return list.find((d) => d.file.toLowerCase() === name.toLowerCase()) || list.find((d) => base(d.file) === word) || list.find((d) => base(d.file).includes(word)) || null;
}

function main() {
  const args = process.argv.slice(2), at = args.indexOf("--find"), from = args.indexOf("--from");
  const word = at >= 0 ? args.splice(at, 2)[1] : null;
  const start = from >= 0 ? Number(args.splice(args.indexOf("--from"), 2)[1]) || 0 : 0;
  const list = documents();
  if (!args.length && !word) {
    for (const d of list) console.log(`${String(tokens(d.size)).padStart(7)} tokens  ${d.file}`);
    return;
  }
  if (!args.length) {
    for (const d of list.filter((x) => x.size < 400000)) for (const line of find(readFileSync(path.join(ROOT, d.file), "utf8"), word, 3)) console.log(`${d.file} > ${line}`.slice(0, 260));
    return;
  }
  const doc = pick(list, args[0]);
  if (!doc) { console.error(`no document is called ${args[0]}`); process.exitCode = 1; return; }
  const source = readFileSync(path.join(ROOT, doc.file), "utf8");
  if (word) { console.log(find(source, word).join("\n") || "not found"); return; }
  if (args.length < 2) {
    console.log(`${doc.file}, ${tokens(doc.size)} tokens. One section: node scripts/dev/doc.mjs ${args[0]} "<heading>"`);
    for (const h of outline(source)) if (h.depth > 1 && h.depth < 4) console.log(`${"  ".repeat(h.depth - 2)}${h.title.slice(0, 100)} (${tokens(h.to - h.from)})`);
    return;
  }
  const got = section(source, args.slice(1).join(" "), start);
  if (!got) { console.error(`${doc.file} has no heading like "${args.slice(1).join(" ")}"`); process.exitCode = 1; return; }
  console.log(got.text);
  if (got.next !== null) console.log(`\n(${got.left} characters left: add --from ${got.next})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
