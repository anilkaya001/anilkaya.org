import { FIELD_VERSION, buildField, fieldBytes } from "../../shared/flows-field-layout.js";

export const FIELD_MAP_KEY = "field-map";

const whole = (p) => Boolean(p) && typeof p === "object" && p.status === "ok";
const share = (v) => (v === null || v === undefined ? "none" : (v * 100).toFixed(1) + "%");

export async function runFieldMap({ sessionDate, relations = null, universe = null, readPrior, publish } = {}) {
  const hold = (why) => ({ state: "held", payload: null, line: "  field-map: " + why + ", so the stored map stands" });
  if (!whole(universe)) return hold("no universe tonight");
  const read = await readPrior();
  if (!read || (read.failed && !read.absent)) return hold("the stored map could not be read");
  const prior = whole(read.payload) && read.payload.v === FIELD_VERSION ? read.payload : null;
  if (prior && prior.sessionDate >= sessionDate) return hold("this night's map is already stored");
  if (prior && !whole(relations)) return hold("no relations tonight");
  const payload = buildField({ relations: whole(relations) ? relations : null, universe, prior });
  if (payload.status !== "ok") return hold(payload.reason);
  await publish(FIELD_MAP_KEY, payload);
  const w = payload.truth.wide, n = payload.night;
  return {
    state: "published", payload,
    line: "  field-map: " + payload.n + " names, " + fieldBytes(payload) + " bytes, partners near " + share(w.near) + " (the largest " + share(w.top) + "), " + w.met + " of " + payload.truth.apart + " opposites close, " + (n ? "moved " + share(n.wide.mid) + " of the width at the middle and " + share(n.wide.far) + " at the far end since " + n.from : "drawn afresh"),
  };
}
