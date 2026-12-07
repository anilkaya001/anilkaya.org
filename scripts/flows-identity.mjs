import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { LOGO_EDGE_PX, LOGO_KIND, NAMES_KEY } from "../shared/flows-identity.js";
import { identitySaid, runIdentity } from "./flows-legs/identity.mjs";
import { FRAME, logoFrame } from "./flows-legs/logo-frame.mjs";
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

const LIMIT = { limitInputPixels: 4096 * 4096, animated: false };

export function svgDensity(width, height, probe = FRAME.probe) {
  const edge = Math.max(Number(width) || 0, Number(height) || 0);
  return edge > 0 ? Math.max(72, Math.min(2400, Math.round((72 * probe) / edge))) : 72;
}

export function loadResize(from = new URL("../tests/package.json", import.meta.url)) {
  let sharp;
  try { sharp = createRequire(from)("sharp"); } catch { return null; }
  return async (bytes, kind) => {
    const svg = kind === "image/svg+xml";
    const meta = svg ? await sharp(bytes, LIMIT).metadata() : null;
    const probe = await sharp(bytes, svg ? { ...LIMIT, density: svgDensity(meta.width, meta.height) } : LIMIT)
      .rotate()
      .resize(FRAME.probe, FRAME.probe, { fit: "inside", withoutEnlargement: !svg })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const raw = { raw: { width: probe.info.width, height: probe.info.height, channels: 4 } };
    const plan = logoFrame(probe.data, probe.info.width, probe.info.height);
    if (plan === null || plan.kind === "blank" || plan.kind === "small") return { why: plan === null ? "blank" : plan.kind };
    const [left, top, width, height] = plan.box;
    const [r, g, b] = plan.tile;
    const ground = { r, g, b, alpha: 1 };
    const cut = await sharp(probe.data, raw).extract({ left, top, width, height }).raw().toBuffer({ resolveWithObject: true });
    const [ox, oy] = plan.offset;
    const square = await sharp(cut.data, { raw: { width: cut.info.width, height: cut.info.height, channels: 4 } })
      .extend({ top: oy, bottom: plan.side - height - oy, left: ox, right: plan.side - width - ox, background: ground })
      .flatten({ background: ground })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const out = await sharp(square.data, { raw: { width: square.info.width, height: square.info.height, channels: square.info.channels } })
      .resize(LOGO_EDGE_PX, LOGO_EDGE_PX, { fit: "fill", kernel: "lanczos3" })
      .webp({ quality: 88, effort: 5 })
      .toBuffer({ resolveWithObject: true });
    return { bytes: new Uint8Array(out.data), type: "image/webp", w: out.info.width, h: out.info.height, framed: true, kind: plan.kind };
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
