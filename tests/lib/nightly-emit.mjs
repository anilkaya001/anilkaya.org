import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { walkImports } from "./suite-registry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const DRY_NOW = "2026-08-24T21:45:00Z";
export const EMIT_MARK = ".emit-complete";

const memo = new Map();
const owned = new Set();
let hooked = false;

export const ENTRY = "scripts/flows-pipeline.mjs";

export function sourceFiles(root = ROOT) {
  const modules = walkImports(root, [ENTRY]).files, out = new Set(modules);
  for (const rel of modules) {
    const at = path.join(root, rel);
    for (const m of readFileSync(at, "utf8").matchAll(/["'`]([\w./-]+\.json)["'`]/g)) {
      for (const f of [path.resolve(path.dirname(at), m[1]), path.join(root, m[1]), path.join(root, "tests", m[1])]) if (existsSync(f)) out.add(path.relative(root, f));
    }
  }
  return [...out].sort();
}

export function sourceFingerprint(root = ROOT) {
  const hash = createHash("sha256");
  for (const file of sourceFiles(root)) hash.update(file + "\0").update(readFileSync(path.join(root, file))).update("\0");
  hash.update(process.version);
  return hash.digest("hex").slice(0, 32);
}

function hook() {
  if (hooked) return;
  hooked = true;
  process.on("exit", () => {
    for (const dir of owned) {
      try { rmSync(dir, { recursive: true, force: true }); } catch {}
    }
  });
}

export function nightlyEmit({ now = DRY_NOW, store = process.env.FLOWS_EMIT_STORE || null, dir = store ? null : process.env.FLOWS_EMIT_DIR || null, root = ROOT } = {}) {
  const key = `${dir || store || ""}\0${now}\0${root}`;
  if (memo.has(key)) return memo.get(key);
  const finger = JSON.stringify({ now, source: sourceFingerprint(root) });
  let target = dir || (store ? path.join(store, createHash("sha256").update(finger).digest("hex").slice(0, 16)) : null);
  if (store && !dir) { mkdirSync(store, { recursive: true }); prune(store); }
  if (!target) {
    target = mkdtempSync(path.join(os.tmpdir(), "flows-emit-"));
    owned.add(target);
    hook();
  }
  const mark = path.join(target, EMIT_MARK);
  const fresh = () => existsSync(mark) && readFileSync(mark, "utf8") === finger;
  const build = () => {
    rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    try {
      execFileSync(process.execPath, [path.join(root, "scripts/flows-pipeline.mjs"), "--dry-run", "--emit", target + path.sep], {
        cwd: root,
        env: { ...process.env, FLOWS_EVENTRISK_NIGHTLY: "off", FLOWS_DRY_NOW: now },
        stdio: ["ignore", "ignore", "pipe"],
        maxBuffer: 64 * 1024 * 1024,
      });
    } catch (error) {
      console.error("the dry-run emitter itself failed, so nothing below is measurable");
      console.error(String(error.stderr || error.message));
      process.exit(1);
    }
    writeFileSync(mark, finger);
  };
  const lock = target + ".lock";
  while (!fresh()) {
    if (!takeLock(lock)) { pause(LOCK_POLL_MS); continue; }
    try { if (!fresh()) build(); } finally { rmSync(lock, { recursive: true, force: true }); }
  }
  memo.set(key, target);
  return target;
}

export const STORE_KEEP_MS = 24 * 60 * 60 * 1000;

export function prune(store, now = Date.now()) {
  if (!existsSync(store)) return 0;
  let gone = 0;
  for (const name of readdirSync(store)) {
    const at = path.join(store, name);
    try { if (!name.endsWith(".lock") && now - statSync(path.join(at, EMIT_MARK)).mtimeMs > STORE_KEEP_MS) { rmSync(at, { recursive: true, force: true }); gone++; } } catch {}
  }
  return gone;
}

export const LOCK_POLL_MS = 200;
export const LOCK_STALE_MS = 10 * 60 * 1000;
const napper = new Int32Array(new SharedArrayBuffer(4));
const pause = (ms) => { Atomics.wait(napper, 0, 0, ms); };

export function takeLock(lock, { now = Date.now(), staleMs = LOCK_STALE_MS } = {}) {
  try {
    mkdirSync(lock);
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  let age = 0;
  try { age = now - statSync(lock).mtimeMs; } catch { return false; }
  if (age > staleMs) {
    try { rmSync(lock, { recursive: true, force: true }); } catch {}
  }
  return false;
}

export function emitFiles(dir) {
  return readdirSync(dir).filter((f) => f !== EMIT_MARK).sort();
}

export function emitRead(dir, key) {
  const file = path.join(dir, "-" + key.replace(":", "-") + ".json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}
