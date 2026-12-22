import { existsSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { Worker } from "node:worker_threads";
import { ROOT, readText } from "./files.mjs";

export const LIMIT_S = 40;
export class NoPython extends Error {}
export function home() {
  const dir = process.env.LAB_PYTHON;
  const how = "Set LAB_PYTHON to a folder that holds the full Pyodide 0.26.4 distribution (pyodide.js, pyodide-lock.json and the wheels of numpy, scipy, pandas, statsmodels and matplotlib). It is the Python the lab's pages load.";
  if (!dir) throw new NoPython(`LAB_PYTHON is not set. ${how}`);
  if (!existsSync(path.join(dir, "pyodide.js"))) throw new NoPython(`LAB_PYTHON=${dir} has no pyodide.js. ${how}`);
  return path.resolve(dir);
}

let lab = null;
export function pageLab() {
  if (lab) return lab;
  const context = { window: {}, console };
  vm.createContext(context);
  vm.runInContext(readText(path.join(ROOT, "assets/js/lab-core.js")), context, { filename: "lab-core.js" });
  lab = context.window.Lab;
  return lab;
}

export function interpreter({ limit = LIMIT_S } = {}) {
  const dir = home(), { setup, packagesFor } = pageLab();
  let worker = null, ready = null, buffer = null, next = 0, waiting = new Map(), versions = "";
  const start = () => {
    buffer = new SharedArrayBuffer(1);
    worker = new Worker(new URL("./python-worker.mjs", import.meta.url), { workerData: { home: dir, setup: { ...setup }, interrupt: buffer } });
    worker.unref();
    ready = new Promise((resolve, reject) => {
      worker.on("message", (m) => { if (m.ready) { versions = m.versions; resolve(); return; } const done = waiting.get(m.id); waiting.delete(m.id); if (done) done(m); });
      worker.on("error", (error) => { reject(error); for (const done of waiting.values()) done({ ok: false, error: String(error.message || error), out: "", figs: [], ms: 0 }); waiting.clear(); });
    });
  };
  const has = (code) => { const packages = packagesFor(code); return ["np", ...(packages.includes("pandas") ? ["pd"] : []), ...(packages.includes("matplotlib") ? ["plt", "matplotlib"] : [])]; };
  async function send(job) {
    if (!worker) start();
    worker.ref();
    await ready;
    const id = ++next;
    const result = await new Promise((resolve) => {
      const soft = setTimeout(() => { new Uint8Array(buffer)[0] = 2; }, limit * 1000);
      const hard = setTimeout(async () => {
        waiting.delete(id);
        const old = worker; worker = null; ready = null;
        await old.terminate();
        resolve({ ok: false, late: true, error: `it ran longer than ${limit} s`, out: "", figs: [], ms: limit * 1000 });
      }, limit * 1000 + 4000);
      waiting.set(id, (m) => { clearTimeout(soft); clearTimeout(hard); if (/KeyboardInterrupt/.test(m.error || "")) resolve({ ...m, late: true, error: `it ran longer than ${limit} s` }); else resolve(m); });
      worker.postMessage({ ...job, id });
    });
    if (worker) worker.unref();
    return result;
  }
  return {
    run: (space, code, more = {}) => send({ space, code, has: has(more.with ? `${more.with}\n${code}` : code), ...more }),
    drop: (space) => send({ space, drop: true }),
    versions: async () => { if (!worker) start(); worker.ref(); await ready; return versions; },
    end: async () => { if (worker) await worker.terminate(); worker = null; },
  };
}
