import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const LEDGER_BUNDLE_ENTRY = "shared/flows-ledger-browser.js";

export const LEDGER_BUNDLE_OUT = "assets/js/flows-ledger.bundle.js";

export const SCREEN_BUNDLE_ENTRY = "shared/flows-screen-browser.js";

export const SCREEN_BUNDLE_OUT = "assets/js/flows-screen.bundle.js";

export const BOOK_BUNDLES = Object.freeze([["shared/flows-book-browser.js", "assets/js/flows-book-kit.bundle.js"], ["shared/flows-book-worker-browser.js", "assets/js/flows-book-worker.bundle.js"], ["shared/flows-book-put-browser.js", "assets/js/flows-book-put.bundle.js"]]);

export const KIT_BUNDLES = Object.freeze([[LEDGER_BUNDLE_ENTRY, LEDGER_BUNDLE_OUT], [SCREEN_BUNDLE_ENTRY, SCREEN_BUNDLE_OUT], ...BOOK_BUNDLES]);

export async function buildKitBundle(entry) {
  const esbuild = createRequire(path.join(ROOT, "tests", "package.json"))("esbuild");
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, entry)],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2020",
    charset: "utf8",
    legalComments: "none",
    treeShaking: true,
    minify: true,
    pure: ["Object.freeze"],
    banner: { js: "\"use strict\";" },
    logLevel: "silent",
  });
  return result.outputFiles[0].text;
}

export const buildLedgerBundle = () => buildKitBundle(LEDGER_BUNDLE_ENTRY);

export const buildScreenBundle = () => buildKitBundle(SCREEN_BUNDLE_ENTRY);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let stale = false;
  for (const [entry, out] of KIT_BUNDLES) {
    const code = await buildKitBundle(entry), target = path.join(ROOT, out);
    const before = (() => { try { return readFileSync(target, "utf8"); } catch { return null; } })();
    if (process.argv.includes("--check")) {
      if (before === code) console.log(`${out} is current (${code.length} bytes)`);
      else { console.error(`${out} is stale: run node scripts/build-flows-ledger-bundle.mjs`); stale = true; }
    } else {
      writeFileSync(target, code);
      console.log(`${out}: ${code.length} bytes${before === code ? ", unchanged" : ""}`);
    }
  }
  if (stale) process.exit(1);
}
