import { loadMutated, applyTransforms, ROOT } from "./truth/mutants.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadWorker, pinClock, quiet } from "./lib/ff-u-mount.mjs";
import { GROUP_NAMES, OPEN, runGroups } from "./lib/ff-b-archive-battery.mjs";
import { MUTANTS } from "./lib/ff-b-archive-plants.mjs";
import * as realArchive from "../shared/ff-archive.js";
import * as realStore from "../server/ff-store.js";
import * as realOps from "../server/ops.js";

const TARGETS = { archive: "shared/ff-archive.js", storeMod: "server/ff-store.js", ops: "server/ops.js", worker: "worker.js" };
const SALT = { n: 0 };

const real = () => ({ archive: realArchive, storeMod: realStore, ops: realOps, load: () => loadWorker() });

async function planted(m) {
  const M = real();
  const loaded = await loadMutated(TARGETS[m.target], m.transforms, { salt: ++SALT.n });
  if (m.target === "worker") M.load = async () => loaded.default;
  else M[m.target] = loaded;
  return M;
}

const log = quiet();
const clock = pinClock(OPEN);
const out = [];
let exit = 0;
const loose = [];
process.on("unhandledRejection", (reason) => { loose.push(String(reason && reason.message ? reason.message : reason)); });
const settle = () => new Promise((resolve) => setImmediate(resolve));
try {
  const r = await runGroups(real(), GROUP_NAMES, clock, log);
  await settle();
  if (loose.length) r.ok("runner", false, "a promise was left unhandled: " + loose.splice(0).join("; "));
  if (r.fails.length) {
    for (const f of r.fails.slice(0, 40)) out.push("  FAIL [" + f.group + "] " + f.msg);
    out.push(`ff-b-archive: ${r.fails.length} of ${r.checks} checks failed on the real modules`);
    exit = 1;
  } else {
    out.push(`ff-b-archive: ${r.checks} checks hold on the real modules`);
    const stale = [];
    const survivors = [];
    for (const m of MUTANTS) {
      try {
        applyTransforms(readFileSync(path.join(ROOT, TARGETS[m.target]), "utf8"), m.transforms, TARGETS[m.target]);
      } catch (error) {
        stale.push(m.name + ": " + (error && error.message));
        continue;
      }
      let caught = false;
      try {
        const res = await runGroups(await planted(m), m.groups, clock, log);
        await settle();
        caught = res.fails.length > 0 || loose.splice(0).length > 0;
      } catch (error) {
        stale.push(m.name + ": did not load: " + (error && error.message));
        continue;
      }
      if (!caught) survivors.push(m.name);
    }
    for (const s of stale) out.push("  STALE " + s);
    for (const s of survivors) out.push("  SURVIVED " + s);
    if (stale.length || survivors.length) exit = 1;
    out.push(`ff-b-archive: ${MUTANTS.length - stale.length - survivors.length} of ${MUTANTS.length} planted wrong builds fail`);
  }
} finally {
  clock.restore();
  log.restore();
}
console.log(out.join("\n"));
process.exit(exit);
