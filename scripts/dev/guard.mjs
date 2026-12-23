import path from "node:path";
import { fileURLToPath } from "node:url";

export const GIANTS = Object.freeze(["docs/index.md", "docs/file-map.md", "docs/modules.json", "docs/map-2026-10-05.md"]);
export const LONG = Object.freeze(["docs/handbook.md", "DEPLOY.md", "docs/programme-2026-12.md", "docs/flows-design-system.md", "docs/archive/handoff-2026-12.md"]);

const WRITES = /(?:^|;)\s*(?:insert|update|delete|drop|alter|create|replace|truncate)\b/i;
const NETWORK = ["curl", "wget", "http", "node", "deno", "bun", "python", "python3"];
const SECRET = /\$\{?\w*(?:TOKEN|SECRET|PASSWORD|PASS|API_KEY|PRIVATE_KEY)\b(?!:\+)/;
const NAMED = /(?:TOKEN|SECRET|PASSWORD|PASS|API_KEY|PRIVATE_KEY)$/;

export function parts(command) {
  const out = [];
  let word = "", words = [], quote = null, open = false, aside = false;
  const endWord = () => { if (open) { if (aside) aside = false; else words.push(word); } word = ""; open = false; };
  const endPart = (join) => { endWord(); if (words.length) out.push({ words, join }); words = []; };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === "\"" && i + 1 < command.length) word += command[++i];
      else word += c;
      continue;
    }
    if (c === "'" || c === "\"") { quote = c; open = true; continue; }
    if (c === "\\" && i + 1 < command.length) { word += command[++i]; open = true; continue; }
    if (c === "<" && command[i + 1] === "<") {
      const tag = /^<<-?\s*(["']?)([\w-]+)\1/.exec(command.slice(i));
      if (tag) {
        const stop = new RegExp(`\\n\\s*${tag[2]}\\s*(?:\\n|$)`).exec(command.slice(i));
        const line = command.indexOf("\n", i);
        const body = stop ? i + stop.index : command.length;
        command = command.slice(0, i) + command.slice(i + tag[0].length, line < 0 ? command.length : line) + "\n" + (stop ? command.slice(body + stop[0].length) : "");
        i--;
        continue;
      }
    }
    if (c === "&" && command[i + 1] === ">") continue;
    if (c === ">" || c === "<") {
      if (/^\d+$/.test(word)) { word = ""; open = false; }
      endWord();
      while (command[i + 1] === ">" || command[i + 1] === "<") i++;
      if (command[i + 1] === "&") { i++; while (/[\d-]/.test(command[i + 1] || "")) i++; } else aside = true;
      continue;
    }
    if (c === "\n" || c === ";" || c === "&" || c === "|" || c === "(" || c === ")") {
      endPart(c === "|" && command[i + 1] !== "|" && command[i - 1] !== "|" ? "pipe" : "end");
      continue;
    }
    if (/\s/.test(c)) { endWord(); continue; }
    word += c;
    open = true;
  }
  endPart("end");
  return out;
}

const bare = (words) => {
  let i = 0;
  while (i < words.length && (/^[A-Za-z_]\w*=/.test(words[i]) || ["time", "nohup", "sudo", "env", "command", "exec", "do", "then", "else", "{", "!"].includes(words[i]))) i++;
  if (words[i] === "timeout") { i++; while (i < words.length && /^(?:-|\d)/.test(words[i])) i++; }
  return words.slice(i);
};

const endsWith = (word, files) => files.find((f) => word === f || word.endsWith(`/${f}`)) || null;

function judgeGit(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) i += args[i] === "-C" || args[i] === "-c" ? 2 : 1;
  const verb = args[i], rest = args.slice(i + 1);
  if (verb === "stash" && !["list", "show"].includes(rest[0])) return "One stash is shared by every worktree. Commit to a branch instead, or copy the work to claude/wip/<branch>.";
  if (verb !== "push") return null;
  const plain = rest.filter((w) => !w.startsWith("-")), targets = plain.slice(1).map((ref) => ref.replace(/^\+/, "").split(":").pop().replace(/^refs\/heads\//, ""));
  if (targets.includes("main")) return "Nothing is pushed to main. Open a pull request: .claude/skills/ship/SKILL.md.";
  if (rest.includes("--force") || rest.includes("-f") || plain.slice(1).some((ref) => ref.startsWith("+"))) return "Use --force-with-lease=<branch>:<sha you saw>, and only on a branch you cut yourself.";
  return null;
}

export function judge(tool, input = {}, { feed = null } = {}) {
  if (tool === "Read") {
    const file = endsWith(String(input.file_path || ""), [...GIANTS, ...LONG]);
    if (!file || Number(input.limit) > 0) return null;
    return GIANTS.includes(file) ? `${file} is generated and holds hundreds of thousands of tokens. Ask it instead: node scripts/dev/where.mjs <file or words>.` : `${file} is long. Read one section: node scripts/dev/doc.mjs ${path.basename(file, ".md")} "<heading>".`;
  }
  if (tool !== "Bash") return null;
  const command = String(input.command || "");
  for (const { words, join } of parts(command)) {
    if (words.some((w) => /\$\{?UW_API_KEY\b/.test(w)) || (words.includes("printenv") && words.includes("UW_API_KEY"))) return "The feed's key is never read.";
    if (words.length === 1 && ["env", "printenv"].includes(words[0]) && join !== "pipe") return "That prints every secret. Names only: env | cut -d= -f1.";
    const run = bare(words), [name, ...args] = run[0] === "npx" ? run.slice(1) : run;
    if (!name) continue;
    const tool0 = path.basename(name);
    if (feed && NETWORK.includes(tool0) && args.some((a) => a.includes(feed))) return "The feed's API is never called from here.";
    if (join !== "pipe" && ((["echo", "printf"].includes(tool0) && args.some((a) => SECRET.test(a))) || (tool0 === "printenv" && args.some((a) => NAMED.test(a))))) return "A secret is never printed. Ask whether it is set: [ -n \"$NAME\" ] && echo set.";
    if (["cat", "bat", "less", "more"].includes(tool0) && join !== "pipe") {
      const file = args.map((a) => endsWith(a, [...GIANTS, ...LONG])).find(Boolean);
      if (file) return `${file} is too long to print. node scripts/dev/doc.mjs <document> "<heading>" prints a section, node scripts/dev/where.mjs <file or words> answers from the file map.`;
    }
    if (tool0 === "gh" && ["pr", "issue", "repo", "search", "release", "label"].includes(args[0])) return "Only REST works here: gh api repos/anilkaya001/anilkaya.org/... (pulls, commits/<sha>/check-runs, actions/runs).";
    if (tool0 === "git") { const why = judgeGit(args); if (why) return why; }
    if (args.includes("d1") && args.includes("execute") && args.includes("--remote") && args.some((a) => /^--file\b/.test(a) || WRITES.test(a))) return "The production database is only read, never written by hand.";
    if (tool0 === "wrangler" && args[0] === "deploy" && !args.includes("--dry-run") && !args.some((a) => /staging/.test(a))) return "Deploy with node scripts/dev/ship.mjs deploy: it checks the hour, the checks and the live site.";
  }
  return null;
}

async function main() {
  let body = "";
  for await (const chunk of process.stdin) body += chunk;
  let call;
  try { call = JSON.parse(body); } catch { return; }
  const { VENDOR_BASE_DEFAULT } = await import("../../shared/flows-vendor-core.js");
  const why = judge(call.tool_name, call.tool_input || {}, { feed: new URL(VENDOR_BASE_DEFAULT).hostname.split(".").slice(-2).join(".") });
  if (why) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: why } }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
