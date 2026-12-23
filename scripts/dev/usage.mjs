import { readFileSync, readdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PRICE = Object.freeze({ input: 4, write: 8, read: 0.2, output: 20 });
export const MISS = 60000;

const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : 0);
const sizeOf = (content) => (typeof content === "string" ? content.length : (content || []).reduce((n, c) => n + (c && c.type === "text" ? c.text.length : 0), 0));

export function measure(lines, caps = [4000, 8000, 12000, 16000]) {
  const calls = new Map(), uses = new Map(), results = [];
  let first = null, last = null;
  for (const line of lines) {
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (row.timestamp) { first ||= row.timestamp; last = row.timestamp; }
    const m = row.message || {};
    if (row.type === "assistant" && m.id && m.usage) calls.set(m.id, m.usage);
    for (const part of Array.isArray(m.content) ? m.content : []) {
      if (part.type === "tool_use") uses.set(part.id, part.name);
      if (part.type === "tool_result") results.push({ tool: uses.get(part.tool_use_id) || "unknown", chars: sizeOf(part.content), error: part.is_error === true });
    }
  }
  const sum = (key) => [...calls.values()].reduce((n, u) => n + (u[key] || 0), 0);
  const tokens = { input: sum("input_tokens"), write: sum("cache_creation_input_tokens"), read: sum("cache_read_input_tokens"), output: sum("output_tokens") };
  const cost = Object.fromEntries(Object.entries(tokens).map(([k, n]) => [k, (n / 1e6) * PRICE[k]]));
  const total = Object.values(cost).reduce((a, b) => a + b, 0);
  const context = [...calls.values()].map((u) => (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0));
  const misses = [...calls.values()].map((u) => u.cache_creation_input_tokens || 0).filter((n) => n > MISS);
  const chars = results.reduce((n, r) => n + r.chars, 0), sizes = results.map((r) => r.chars).sort((a, b) => b - a);
  const tools = new Map();
  for (const r of results) { const t = tools.get(r.tool) || { calls: 0, chars: 0, errors: 0 }; t.calls++; t.chars += r.chars; t.errors += r.error ? 1 : 0; tools.set(r.tool, t); }
  return {
    first, last, calls: calls.size, tokens, cost, total,
    share: Object.fromEntries(Object.entries(cost).map(([k, n]) => [k, total ? n / total : 0])),
    context: { median: median(context), most: context.length ? Math.max(...context) : 0 },
    misses: { count: misses.length, tokens: misses.reduce((a, b) => a + b, 0) },
    results: { count: results.length, chars, median: median(sizes), topTenth: chars ? sizes.slice(0, Math.ceil(sizes.length / 10)).reduce((a, b) => a + b, 0) / chars : 0 },
    capped: Object.fromEntries(caps.map((cap) => [cap, chars ? sizes.reduce((n, s) => n + Math.max(0, s - cap), 0) / chars : 0])),
    tools: [...tools].map(([tool, t]) => ({ tool, ...t })).sort((a, b) => b.chars - a.chars),
  };
}

export function newest(root = path.join(os.homedir(), ".claude", "projects")) {
  let best = null;
  for (const f of readdirSync(root, { recursive: true }).map(String).filter((n) => n.endsWith(".jsonl") && !n.includes("subagents"))) {
    const file = path.join(root, f), at = statSync(file).mtimeMs;
    if (!best || at > best.at) best = { file, at };
  }
  return best && best.file;
}

const pct = (x) => `${(100 * x).toFixed(0)}%`;
const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}k`);

export function report(m) {
  return [
    `${m.calls} model calls from ${m.first} to ${m.last}`,
    `context per call: median ${k(m.context.median)}, most ${k(m.context.most)} tokens`,
    `cost at list price: $${m.total.toFixed(2)}: re-reading ${pct(m.share.read)}, writing the cache ${pct(m.share.write)}, output ${pct(m.share.output)}`,
    `cache misses over ${k(MISS)}: ${m.misses.count}, ${k(m.misses.tokens)} tokens written again`,
    `tool results: ${m.results.count}, ${k(m.results.chars / 4)} tokens, the largest tenth holds ${pct(m.results.topTenth)}`,
    `cut by an output cap: ${Object.entries(m.capped).map(([cap, s]) => `${Number(cap) / 1000}k characters ${pct(s)}`).join(", ")}`,
    ...m.tools.slice(0, 6).map((t) => `  ${t.tool}: ${t.calls} calls, ${k(t.chars / 4)} tokens, ${t.errors} errors`),
  ].join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] || newest();
  if (!file) { console.error("no transcript found"); process.exitCode = 1; } else console.log(report(measure(readFileSync(file, "utf8").split("\n"))));
}
