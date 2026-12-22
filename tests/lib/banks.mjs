import { readFileSync } from "node:fs";

const ROOT = new URL("../../", import.meta.url);
const disk = (file) => readFileSync(new URL(file, ROOT), "utf8");

export function readBank(name, read = disk) {
  const whole = JSON.parse(read(`assets/data/${name}-bank.json`));
  if (whole.items) return whole;
  const parts = whole.courses.map((id) => JSON.parse(read(`assets/data/${name}-bank/${id}.json`)));
  if (parts.some((part) => part.schemaVersion !== whole.schemaVersion)) throw new Error(`the parts of the ${name} bank are not of one version`);
  return { schemaVersion: whole.schemaVersion, glyphs: Object.assign({}, ...parts.map((part) => part.glyphs || {})), items: parts.flatMap((part) => part.items) };
}
