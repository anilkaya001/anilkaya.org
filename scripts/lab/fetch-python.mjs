import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pageLab } from "./python.mjs";

const CORE = Object.freeze({
  "pyodide.js": "c0069107621d5b942a659e737a12e774cc0451feaa2256f475d72e071d844ec7",
  "pyodide.asm.js": "919560652ed3dad3707cb3a394785da1e046fb13dc0defa162058ff230cb7eed",
  "pyodide.asm.wasm": "b7e66a19427a55010ac3367c1b6c64b893f9826f783412945fdf0c3337f3bc94",
  "python_stdlib.zip": "72894522b791858b9d613ac786b951d8b5094035dcf376313ea24a466810f336",
  "pyodide-lock.json": "cd50b49de944c579045e122fe8628b31f9ce446379f032f36c05e273d38766e0",
});
const WANTED = ["numpy", "scipy", "pandas", "statsmodels", "matplotlib"];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

export async function fetchPython(folder) {
  const from = `https://cdn.jsdelivr.net/pyodide/v${pageLab().version}/full/`, dir = path.resolve(folder);
  mkdirSync(dir, { recursive: true });
  const bring = async (name, want) => {
    const at = path.join(dir, name);
    if (existsSync(at) && sha(readFileSync(at)) === want) return 0;
    for (let turn = 1; ; turn++) {
      try {
        const answer = await fetch(from + name);
        if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
        const bytes = Buffer.from(await answer.arrayBuffer()), got = sha(bytes);
        if (got !== want) throw new Error(`${name} is not the file it should be: ${got}`);
        writeFileSync(at, bytes);
        return bytes.length;
      } catch (error) { if (turn === 4) throw error; await new Promise((done) => setTimeout(done, 1500 * turn)); }
    }
  };
  let bytes = 0;
  for (const [name, want] of Object.entries(CORE)) bytes += await bring(name, want);
  const lock = JSON.parse(readFileSync(path.join(dir, "pyodide-lock.json"), "utf8")), need = new Map();
  const seek = (name) => { const row = lock.packages[name]; if (need.has(row.file_name)) return; need.set(row.file_name, row.sha256); row.depends.forEach(seek); };
  WANTED.forEach(seek);
  bytes += (await Promise.all([...need].map(([name, want]) => bring(name, want)))).reduce((sum, n) => sum + n, 0);
  return { dir, files: need.size + Object.keys(CORE).length, bytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  if (!process.argv[2]) { console.log("node scripts/lab/fetch-python.mjs <folder>   brings the lab's own Python there; then LAB_PYTHON=<folder>"); process.exit(2); }
  const got = await fetchPython(process.argv[2]);
  console.log(`${got.files} files stand in ${got.dir}, ${(got.bytes / 1e6).toFixed(0)} MB brought now`);
}
