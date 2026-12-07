import { pathFor } from "../../shared/flows-vendor-ops.js";
import {
  LOGO_KIND, LOGO_SOURCE_MAX_BYTES, LOGO_STORED_MAX_BYTES, LOGO_TYPES, NAMES_KEY, SOURCE_TYPES,
  buildNames, displayName, dueNames, epochDay, logoKey, logoRow, logoUrlOk, namesIndex, sniffImage, tickersOf,
} from "../../shared/flows-identity.js";
import { LOGO_SOURCES, logoSourceOf } from "./logo-sources.mjs";

export const IDENTITY_LANES = 4;

export const IDENTITY_MAX_NAMES = 1200;

export const IDENTITY_CALLS_PER_NAME = 2;

export const IDENTITY_MAX_CALLS = IDENTITY_MAX_NAMES * IDENTITY_CALLS_PER_NAME;

export const IDENTITY_RETIRE_MAX = 60;

export const IDENTITY_DONE_SHARE = 0.9;

export const IDENTITY_SAVE_EVERY = 200;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const field = (body, key) => {
  const d = isObj(body) && isObj(body.data) ? body.data : body;
  return isObj(d) && typeof d[key] === "string" ? d[key] : null;
};

export function rosterNames(roster) {
  return isObj(roster) && isObj(roster.depth) ? Object.keys(roster.depth) : [];
}

export async function readLogo(url, { fetchImage, resize }) {
  let got;
  try { got = await fetchImage(url, LOGO_SOURCE_MAX_BYTES); } catch { return { why: "fetch" }; }
  if (!got || !(got.bytes instanceof Uint8Array)) return { why: got && got.why ? got.why : "fetch" };
  if (got.bytes.length > LOGO_SOURCE_MAX_BYTES) return { why: "source-large" };
  const kind = sniffImage(got.bytes);
  if (kind === null || !SOURCE_TYPES.includes(kind)) return { why: "not-image" };
  if (typeof resize === "function") {
    let out;
    try { out = await resize(got.bytes, kind); } catch { return { why: "resize" }; }
    if (!out || !(out.bytes instanceof Uint8Array)) return { why: out && typeof out.why === "string" && /^[a-z-]{1,24}$/.test(out.why) ? out.why : "resize" };
    return { bytes: out.bytes, type: out.type, w: out.w, h: out.h, framed: out.framed === true };
  }
  if (!LOGO_TYPES.includes(kind)) return { why: "no-resizer" };
  if (got.bytes.length > LOGO_STORED_MAX_BYTES) return { why: "no-resizer" };
  return { bytes: got.bytes, type: kind, w: null, h: null, framed: false };
}

export async function readName(ticker, { uw, fetchImage, resize, publish, now, budget, session, fixture = false, sources = LOGO_SOURCES }) {
  budget.calls++;
  const info = await uw(pathFor("info", { ticker }));
  let profile = null;
  budget.calls++;
  try { profile = await uw(pathFor("profile", { ticker })); } catch (error) { if (error && error.fixtureLeak) throw error; profile = null; }
  const { name, src } = displayName({ profile: field(profile, "name"), info: field(info, "full_name") });
  const entry = { nm: name, src, lg: 0, d: epochDay(now()), logo: "none", fr: 0, from: null, drop: false };
  const own = logoSourceOf(ticker, sources);
  const url = own ? logoUrlOk(own.url) : logoUrlOk(field(info, "logo"));
  if (own) { entry.from = "own"; entry.drop = own.why === "wrong"; } else entry.from = "feed";
  if (url === null) { entry.logo = own || field(info, "logo") ? "bad-url" : "none"; return entry; }
  const got = await readLogo(url, { fetchImage, resize });
  if (!got.bytes) { entry.logo = got.why; return entry; }
  const made = logoRow({ ticker, at: now(), session, type: got.type, w: got.w, h: got.h, bytes: got.bytes, fixture });
  if (!made.ok) { entry.logo = made.why; return entry; }
  await publish(logoKey(ticker), made.row);
  entry.lg = made.row.ver;
  entry.logo = "stored";
  entry.bytes = made.row.n;
  entry.fr = got.framed ? 1 : 0;
  return entry;
}

export async function runIdentity({
  now = () => Date.now(), uw, fetchImage, resize = null, readUniverse, readRoster = null, readNames, listLogos = null, publish, retire = null,
  log = () => {}, cap = IDENTITY_MAX_NAMES, lanes = IDENTITY_LANES, fixture = false, deadline = null, all = false, sources = LOGO_SOURCES,
} = {}) {
  const startedAt = now();
  const universe = await readUniverse();
  const roster = typeof readRoster === "function" ? await readRoster().catch(() => null) : null;
  const names = tickersOf(isObj(universe) ? universe.t : [], rosterNames(roster));
  if (!names.length) return { status: "failed", why: "the stored universe could not be read" };
  const session = isObj(universe) && typeof universe.sessionDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(universe.sessionDate)
    ? universe.sessionDate : new Date(startedAt).toISOString().slice(0, 10);

  let priorPayload = null;
  try { priorPayload = await readNames(); } catch { priorPayload = null; }
  const prior = namesIndex(priorPayload);
  const today = epochDay(now());
  const plan = all
    ? { due: names.slice(0, Math.max(0, cap)), waiting: Math.max(0, names.length - cap), never: names.filter((t) => !prior.has(t)).length }
    : dueNames({ names, index: prior, today, cap });
  const out = {
    status: "read", names: names.length, held: names.length - plan.due.length - plan.waiting, todo: plan.due.length, waiting: plan.waiting,
    named: 0, stored: 0, framed: 0, logoBytes: 0, calls: 0, failed: 0, late: 0, retired: 0, logo: {}, src: {}, own: {}, first: [], resizer: typeof resize === "function",
  };
  const updates = new Map();
  const budget = { calls: 0 };
  const expired = () => deadline !== null && now() >= deadline;
  const save = async () => {
    const built = buildNames({ at: now(), session, names, prior, updates, fixture });
    if (!built.ok) throw new Error(built.why === "budget" ? `the names payload is ${built.bytes} bytes, over its budget` : `the names payload could not be built (${built.why})`);
    await publish(NAMES_KEY, built.payload);
    return built;
  };

  let next = 0, sinceSave = 0, saving = Promise.resolve();
  const lane = async () => {
    for (;;) {
      const i = next++;
      if (i >= plan.due.length) return;
      if (expired() || budget.calls + IDENTITY_CALLS_PER_NAME > IDENTITY_MAX_CALLS) { out.late++; continue; }
      const ticker = plan.due[i];
      try {
        const entry = await readName(ticker, { uw, fetchImage, resize, publish, now, budget, session, fixture, sources });
        const old = prior.get(ticker);
        if (entry.lg === 0 && old && old.lg > 0 && entry.logo !== "none" && !entry.drop) { entry.lg = old.lg; entry.fr = old.fr === 1 ? 1 : 0; }
        updates.set(ticker, { nm: entry.nm !== null ? entry.nm : (old ? old.nm : null), lg: entry.lg, d: entry.d, fr: entry.fr });
        if (entry.nm !== null) out.named++;
        if (entry.logo === "stored") { out.stored++; out.logoBytes += entry.bytes; if (entry.fr === 1) out.framed++; }
        if (entry.from === "own") out.own[entry.logo] = (out.own[entry.logo] || 0) + 1;
        out.logo[entry.logo] = (out.logo[entry.logo] || 0) + 1;
        if (entry.src) out.src[entry.src] = (out.src[entry.src] || 0) + 1;
      } catch (error) {
        if (error && error.fixtureLeak) throw error;
        out.failed++;
        if (out.first.length < 3) out.first.push(String(error && error.message ? error.message : error).slice(0, 120));
      }
      if (++sinceSave >= IDENTITY_SAVE_EVERY) {
        sinceSave = 0;
        saving = saving.then(save).catch((error) => { if (error && error.fixtureLeak) throw error; });
        await saving;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(lanes, plan.due.length || 1)) }, lane));
  await saving;
  out.calls = budget.calls;

  const built = await save();
  out.bytes = built.bytes;
  out.counts = built.payload.counts;

  if (retire && typeof listLogos === "function") {
    let listed = null;
    try { listed = await listLogos(); } catch { listed = null; }
    const wanted = new Set(names.map(logoKey));
    const stale = (listed instanceof Map ? [...listed.keys()] : []).filter((key) => key.startsWith(LOGO_KIND + ":") && !wanted.has(key)).sort().slice(0, IDENTITY_RETIRE_MAX);
    for (const key of stale) {
      let gone = null;
      try { gone = await retire(key); } catch { gone = null; }
      if (gone && gone.ok) out.retired++;
    }
  }
  out.ms = now() - startedAt;
  const read = out.todo - out.failed - out.late;
  out.done = out.todo === 0 || read / out.todo >= IDENTITY_DONE_SHARE;
  log(`  identity: ${out.todo} name(s) due of ${out.names}, ${out.held} held, ${out.waiting} left for the next run`);
  return out;
}

const tally = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k, n]) => `${k} ${n}`).join(", ");

export function identitySaid(out) {
  if (out.status === "failed") return `identity: FAILED — ${out.why}`;
  return `identity: ${out.todo} of ${out.names} name(s) read (${out.held} held, ${out.waiting} waiting), ${out.named} named` +
    (Object.keys(out.src).length ? ` (${tally(out.src)})` : "") + `, ${out.stored} logo(s) stored in ${out.logoBytes} bytes` +
    (Object.keys(out.logo).length ? ` (${tally(out.logo)})` : "") + `, ${out.failed} failed, ${out.late} left at the deadline, ` +
    `${out.calls} feed call(s) in ${Math.round(out.ms / 1000)} s; ${out.framed} framed to fill their box` +
    (Object.keys(out.own).length ? `, the site's own sources ${tally(out.own)}` : "") +
    `; the list holds ${out.counts.named} name(s) and ${out.counts.logos} logo(s) (${out.counts.framed || 0} framed) for ${out.names}` +
    (out.resizer ? "" : "; no resizer was loaded, so only small web images were kept") +
    (out.retired ? `, ${out.retired} retired` : "") + (out.first.length ? ` — first failure: ${out.first[0]}` : "");
}
