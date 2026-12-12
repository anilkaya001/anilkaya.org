import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { commandOf, globMatches, scanSuite, trackedFiles } from "./suite-registry.mjs";

export const EMIT_READER = "tests/lib/nightly-emit.mjs";
export const EMIT_TREES = ["scripts/", "shared/"];
export const SHARED_INPUTS = ["tests/package.json", "tests/package-lock.json"];

const sha = (data) => createHash("sha256").update(data).digest("hex");

export const cachePath = (root, tmp = os.tmpdir()) => path.join(tmp, "flows-result-cache", `${sha(root).slice(0, 12)}.json`);

export const commandFor = (root, suite) => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "tests", "package.json"), "utf8"));
    return commandOf(suite, pkg.scripts || {}) || "";
  } catch {
    return suite.command || "";
  }
};

export function inputsOf(root, suite, tracked = trackedFiles(root)) {
  const command = commandFor(root, suite);
  const got = scanSuite(root, suite, command, tracked);
  const files = new Set(got.scan.files);
  for (const f of tracked) if ((suite.covers || []).some((c) => globMatches(c, f))) files.add(f);
  for (const f of SHARED_INPUTS) files.add(f);
  files.add(`tests/suites/${suite.name}.json`);
  if (files.has(EMIT_READER)) for (const f of tracked) if (EMIT_TREES.some((t) => f.startsWith(t))) files.add(f);
  return [...files].sort();
}

export function keyOf(root, suite, { tracked, env = process.env, version = process.version, read = (f) => fs.readFileSync(path.join(root, f)) } = {}) {
  const h = createHash("sha256");
  h.update(`node ${version}\nsandbox ${env.FLOWS_TEST_SANDBOX === "1"}\ncommand ${commandFor(root, suite)}\n`);
  for (const f of inputsOf(root, suite, tracked)) {
    let part = "missing";
    try { part = sha(read(f)); } catch {}
    h.update(`${f} ${part}\n`);
  }
  return h.digest("hex");
}

export function load(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

export function lookup(table, suite, key) {
  const hit = table[suite.name];
  return !suite.timing && hit && hit.key === key ? hit : null;
}

export function record(file, table, suite, key, { now = Date.now(), head = null } = {}) {
  if (suite.timing) return table;
  const next = { ...table, [suite.name]: { key, at: now, head } };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(next));
  return next;
}

export function passedNames(output) {
  return [...output.matchAll(/^\s*\d+\s+([a-z0-9][a-z0-9-]*)\s+passed\b/gm)].map((m) => m[1]);
}
