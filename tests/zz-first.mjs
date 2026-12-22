import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
const [list, ...flags] = process.argv.slice(2), from = Date.now();
const { fetchPython } = await import("../scripts/lab/fetch-python.mjs");
const got = await fetchPython(path.join(process.env.RUNNER_TEMP || "/tmp", "lab-python"));
process.env.LAB_PYTHON = got.dir;
console.log(`python: ${got.files} files, ${(got.bytes / 1e6).toFixed(0)} MB in ${((Date.now() - from) / 1000).toFixed(0)} s`);
const { makeCourse } = await import("../scripts/lab/first.mjs"), { ROOT } = await import("../scripts/lab/files.mjs");
for (const course of list.split(",")) {
  const since = Date.now(), wrong = await makeCourse(course, { all: flags.includes("--all") });
  const files = {}, dir = `assets/data/courses/${course}/first`;
  files[`courses/${course}/first.json`] = readFileSync(path.join(ROOT, `courses/${course}/first.json`), "utf8");
  if (existsSync(path.join(ROOT, dir))) for (const name of readdirSync(path.join(ROOT, dir)).sort()) files[`${dir}/${name}`] = readFileSync(path.join(ROOT, dir, name), "utf8");
  const text = JSON.stringify(files), pack = brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: text.length } }).toString("base64");
  console.log(`pack: ${course} ${Object.keys(files).length} files, ${text.length} bytes, ${pack.length} characters, faults ${wrong}`);
  console.log(`FIRST-BEGIN ${course} ${createHash("sha256").update(pack).digest("hex")} ${Math.ceil(pack.length / 180)}`);
  for (let i = 0; i < pack.length; i += 180) console.log(`FIRST ${pack.slice(i, i + 180)}`);
  console.log(`FIRST-END ${course}`);
  console.log(`${course}: ${((Date.now() - since) / 1000).toFixed(0)} s in all`);
}
