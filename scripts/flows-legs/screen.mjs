import { EXTRAS_BYTES, EXTRAS_KEY, PREVIOUS_KEY, buildExtras, previousOf } from "../../shared/flows-screen-night.js";

export async function keepUniverse({ read, publish, sessionDate, log = (line) => console.log(line), warn = (line) => console.warn(line) }) {
  try {
    const got = await read("universe");
    if (!got || got.failed) {
      warn(`  universe-prev: the stored universe could not be read (HTTP ${(got && got.status) || 0}); the kept one stands`);
      return "unread";
    }
    const { keep, why } = previousOf(got.payload, sessionDate);
    if (!keep) {
      log(`  universe-prev: ${why}; the kept one stands`);
      return "stands";
    }
    await publish(PREVIOUS_KEY, keep);
    log(`  universe-prev: the universe of ${keep.sessionDate} is kept, ${keep.t.length} name(s)`);
    return "kept";
  } catch (error) {
    if (error && error.fixtureLeak) throw error;
    warn(`  universe-prev: ${error.message}; tonight's universe is written regardless`);
    return "failed";
  }
}

export async function runExtras({ sessionDate, generatedAt, names, stored, publish, always = false }) {
  const payload = buildExtras({ sessionDate, generatedAt, names, stored }), bytes = Buffer.byteLength(JSON.stringify(payload));
  const line = `  universe-x: ${payload.n} of ${payload.of} name(s), ${Object.entries(payload.counts).map(([k, n]) => k + " " + n).join(", ")}, ${bytes} bytes`;
  if (bytes > EXTRAS_BYTES) throw new Error(`${bytes} bytes is over the ${EXTRAS_BYTES} it may weigh`);
  if (payload.status !== "ok" && !always) return { state: "thin", payload, bytes, line: line + "; too few to write, the stored row stands" };
  await publish(EXTRAS_KEY, payload);
  return { state: "published", payload, bytes, line };
}
