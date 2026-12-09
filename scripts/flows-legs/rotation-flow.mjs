import { pathFor } from "../../shared/flows-vendor-ops.js";
import { ROTATION_FUNDS } from "../../shared/flows-rotation.js";
import { ROTATION_FLOW_DAYS, ROTATION_FLOW_KEY, buildRotationFlow, flowProblems } from "../../shared/flows-rotation-flow.js";

export const ROTATION_FLOW_CALLS = ROTATION_FUNDS.length;

export const flowParams = () => ({ limit: ROTATION_FLOW_DAYS });

const leak = (error) => !!(error && error.fixtureLeak);

export async function runRotationFlow({ uw, sessionDate, generatedAt = null, publish, stop = () => false, fixture = false } = {}) {
  const reads = new Map();
  const out = { calls: 0, failed: 0, late: 0 };
  for (const f of ROTATION_FUNDS) {
    if (stop()) { out.late++; continue; }
    out.calls++;
    try {
      reads.set(f.t, { ok: true, body: await uw(pathFor("options-volume", { ticker: f.t }), flowParams()) });
    } catch (error) {
      if (leak(error)) throw error;
      out.failed++;
      reads.set(f.t, { ok: false });
    }
  }
  const payload = buildRotationFlow({ sessionDate, generatedAt, reads });
  if (fixture) payload.fixture = true;
  const held = Object.values(payload.read).filter((r) => r === "ok").length;
  const tail = `${held} of ${ROTATION_FUNDS.length} fund(s) read, ${payload.d.length} session(s) through ${payload.d.length ? payload.d[payload.d.length - 1] : "none"}` +
    (out.failed ? `, ${out.failed} read(s) failed` : "") + (out.late ? `, ${out.late} left at the deadline` : "");
  const problems = flowProblems(payload);
  if (problems.length) return { state: "refused", payload: null, out, line: `  rotation-flow: the built payload fails its own check (${problems.slice(0, 3).join(", ")}) — the stored row stands` };
  if (payload.status !== "ok") return { state: "thin", payload: null, out, line: `  rotation-flow: ${tail}; too few funds hold 200 sessions — the stored row stands` };
  await publish(ROTATION_FLOW_KEY, payload);
  return { state: "published", payload, out, line: `  rotation-flow: ${tail}` };
}
