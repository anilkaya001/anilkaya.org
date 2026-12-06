import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { LOGO_EDGE_PX, LOGO_KIND, NAMES_KEY } from "../shared/flows-identity.js";
import { identitySaid, runIdentity } from "./flows-legs/identity.mjs";
import { fakeIdentityDeps } from "./flows-legs/identity-fake.mjs";
import { DRY_RUN } from "./flows-nightly/flags.mjs";
import { listStored, publish, readStored, retire, targetRefusal } from "./flows-nightly/store.mjs";
import { stats, uw } from "./flows-nightly/vendor.mjs";

export const IDENTITY_RUN_MS = 50 * 60000;

export const IMAGE_TIMEOUT_MS = 12000;

export async function listLogos(list = listStored) {
  const listing = await list([LOGO_KIND]);
  const out = new Map();
  if (listing && listing.keys && typeof listing.keys === "object") for (const key of Object.keys(listing.keys)) out.set(key, null);
  return out;
}

export async function fetchImage(url, maxBytes, fetchImpl = fetch) {
  const response = await fetchImpl(url, { redirect: "follow", headers: { Accept: "image/*" }, signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
  if (!response.ok) return { why: "http-" + response.status };
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { why: "source-large" };
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > maxBytes) return { why: "source-large" };
  return { bytes };
}

export function loadResize(from = new URL("../tests/package.json", import.meta.url)) {
  let sharp;
  try { sharp = createRequire(from)("sharp"); } catch { return null; }
  return async (bytes) => {
    const out = await sharp(bytes, { limitInputPixels: 4096 * 4096, animated: false })
      .rotate()
      .resize(LOGO_EDGE_PX, LOGO_EDGE_PX, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86, alphaQuality: 90, effort: 5 })
      .toBuffer({ resolveWithObject: true });
    return { bytes: new Uint8Array(out.data), type: "image/webp", w: out.info.width, h: out.info.height };
  };
}

function summaryLine(line) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  try { appendFileSync(file, line + "\n"); } catch { return; }
}

async function main() {
  const all = process.argv.includes("--all");
  console.log(DRY_RUN ? "Flows identity (names and logos): DRY RUN (synthetic, no network)" : "Flows identity (names and logos)");
  if (!DRY_RUN) {
    const missing = ["UW_API_KEY", "FLOWS_INGEST_TOKEN"].filter((k) => !process.env[k]);
    if (missing.length) throw new Error(`missing required environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`);
    const refused = targetRefusal();
    if (refused) throw new Error(refused);
  }
  const started = Date.now();
  const deps = DRY_RUN ? fakeIdentityDeps() : {
    uw, fetchImage, resize: loadResize(), listLogos,
    readUniverse: async () => (await readStored("universe")).payload,
    readRoster: async () => (await readStored("roster")).payload,
    readNames: async () => (await readStored(NAMES_KEY)).payload,
    deadline: started + IDENTITY_RUN_MS,
  };
  const out = await runIdentity({ ...deps, all, publish, retire, log: (line) => console.log(line) });
  const line = identitySaid(out);
  (out.status === "failed" || !out.done ? console.warn : console.log)(line);
  if (!DRY_RUN && stats.calls) console.log(`  feed: ${stats.calls} call(s), ${stats.rateLimited} refused for rate, ${stats.retries} retried, ${stats.timedOut} timed out`);
  summaryLine(line);
  if (out.status === "failed" || !out.done) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  main().catch((error) => { console.error(`identity: ${error.message}`); process.exitCode = 1; });
}
