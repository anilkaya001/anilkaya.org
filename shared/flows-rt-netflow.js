import { centsOf } from "./flows-sides.js";
import { easternDay } from "./flows-freshness.js";

export const NETFLOW_LIMITS = Object.freeze({
  namesMax: 140,
  staleMs: 120000,
  pendingMax: 400,
});

export const NETFLOW_FIELDS = Object.freeze(["t", "at", "ncp", "npp", "net", "ncv", "npv"]);

const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;

const upper = (v) => (typeof v === "string" ? v.trim().toUpperCase() : "");

const count = (v) => (Number.isSafeInteger(v) ? v : null);

export function netFlowOf(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const t = upper(payload.ticker);
  if (!TICKER_RE.test(t)) return null;
  const at = payload.time;
  if (!Number.isSafeInteger(at) || at <= 0) return null;
  const ncp = centsOf(payload.net_call_prem, { signed: true });
  const npp = centsOf(payload.net_put_prem, { signed: true });
  if (!ncp || !npp) return null;
  const net = ncp.cents - npp.cents;
  if (!Number.isSafeInteger(net)) return null;
  return [t, at, ncp.cents, npp.cents, net, count(payload.net_call_vol), count(payload.net_put_vol)];
}

export function shapeNetFlow(batch, { at, session }) {
  const latest = new Map();
  let unshaped = 0, refused = 0, read = 0;
  for (const payload of Array.isArray(batch) ? batch : []) {
    read++;
    const row = netFlowOf(payload);
    if (!row) { unshaped++; continue; }
    if (typeof session === "string" && easternDay(row[1]) !== session) { refused++; continue; }
    const held = latest.get(row[0]);
    if (!held || row[1] >= held[1]) latest.set(row[0], row);
  }
  const items = [...latest.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  let vendorAt = null;
  for (const r of items) if (vendorAt === null || r[1] > vendorAt) vendorAt = r[1];
  return { k: "nf", readAt: at, items, vendorAt, meta: { read, unshaped, refused, via: "socket", cols: NETFLOW_FIELDS }, full: {}, answered: true };
}
