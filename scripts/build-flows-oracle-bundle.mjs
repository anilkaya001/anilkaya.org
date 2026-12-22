import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const kit = (file, key, parts) => ({
  out: file,
  contents: parts.map(([name], i) => `import * as M${i} from "./shared/${name}.js";\n`).join("") +
    `const api = Object.freeze({ ${parts.flatMap(([, symbols], i) => symbols.map((s) => `${s}: M${i}.${s}`)).join(", ")} });\n` +
    `const key = ${JSON.stringify(key)};\n` +
    `window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { [key]: api }));\n`,
});

const entry = (file, name, symbols) => kit(file, name === "flows-oracle-live" ? "oracleLive" : "oracleWords", [[name, symbols]]);

export const ORACLE_BUNDLES = Object.freeze([
  entry("assets/js/flows-oracle-live.bundle.js", "flows-oracle-live", ["createLiveState", "detect", "detectName", "LIVE_LINES", "KINDS"]),
  entry("assets/js/flows-oracle-words.bundle.js", "flows-oracle-words", ["STANCE_LINES", "MODEL_IMPLIED", "CONVICTION_WORDS", "callSay", "liveSay", "usd", "usdShort", "pct", "dayLabel", "leanWord", "BUILDING_LINES", "calmLine"]),
  kit("assets/js/flows-bar-kit.bundle.js", "barKit", [
    ["flows-codes", ["CODE_GROUPS", "openCodes", "codeOf", "addressOf"]],
    ["flows-bar-rank", ["BAR", "PICKED", "indexNames", "rankBar", "askRow", "keyOf", "splitKey", "splitColumns", "readRecent", "nextRecent", "recentCookie"]],
    ["flows-bar-next", ["followUps"]],
  ]),
  kit("assets/js/flows-bar-read.bundle.js", "readKit", [
    ["flows-ask-read", ["readQuestion"]],
    ["flows-ask-read-names", ["nameTable"]],
    ["flows-ask-row", ["rowOut", "settle", "optionsOf", "edited", "sayOf", "levelNow", "levelled"]],
  ]),
  kit("assets/js/flows-work-kit.bundle.js", "workKit", [
    ["flows-work", ["WORK", "CHANNELS", "tickerOf", "codeOfCall", "codeOfPane", "paneOfCode", "tenths", "nameIn", "followed", "pressed", "shapeOf", "readLayout", "writeLayout", "workHref", "readyLayout", "readyFor", "typedPanes", "savedName", "readSaved", "writeSaved", "keptWith", "TURNING", "turned", "surePanes", "standIn"]],
    ["flows-tile", ["tile", "beside", "reordered", "enlarged", "weightOf"]],
  ]),
  kit("assets/js/flows-define.bundle.js", "defineKit", [
    ["flows-define", ["DEFS", "COLUMN_KEYS", "PLACES", "keyOfLabel", "keyOf", "askable", "placed", "keyOfWords", "defOf"]],
  ]),
]);

export async function buildOracleBundle(spec) {
  const esbuild = createRequire(path.join(ROOT, "tests", "package.json"))("esbuild");
  const result = await esbuild.build({
    stdin: { contents: spec.contents, resolveDir: ROOT, sourcefile: "oracle-entry.js", loader: "js" },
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
    plugins: [{
      name: "page-ask-split",
      setup(build) {
        build.onResolve({ filter: /flows-tape-stats\.js$/ }, () => ({ path: "flows-tape-stats", namespace: "page" }));
        build.onResolve({ filter: /flows-targets\.js$/ }, (a) => ({ path: path.join(a.resolveDir, a.path), sideEffects: false }));
        build.onLoad({ filter: /.*/, namespace: "page" }, () => ({ contents: "export const askSplit = (row) => window.FlowsUI.F.askSplit(row);", loader: "js" }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let stale = false;
  for (const spec of ORACLE_BUNDLES) {
    const code = await buildOracleBundle(spec);
    const target = path.join(ROOT, spec.out);
    const before = (() => { try { return readFileSync(target, "utf8"); } catch { return null; } })();
    if (process.argv.includes("--check")) {
      if (before !== code) {
        stale = true;
        console.error(`${spec.out} is stale: run node scripts/build-flows-oracle-bundle.mjs`);
      }
    } else {
      writeFileSync(target, code);
      console.log(`${spec.out}: ${code.length} bytes`);
    }
  }
  if (stale) process.exit(1);
}
