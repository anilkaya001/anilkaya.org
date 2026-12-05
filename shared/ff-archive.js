import { BUDGET } from "./ff-contract.js";
import { addSessions, isSession } from "./ff-session.js";
import { sessionClose, sessionOpen } from "./flows-freshness.js";

const A = BUDGET.archive;
const MINUTE = 60000;

export const ARCHIVE = Object.freeze({
  table: A.table,
  switchScope: A.switch.split(":")[0],
  switchTarget: A.switch.split(":")[1],
  slotMs: A.slotMinutes * MINUTE,
  slotPrefix: "q",
  closeSlot: "close",
  bodyMax: A.bytesPerRowMax,
  sessionsKept: A.sessionsKept,
  armAfterSessions: A.armAfterSessions,
  closeAfterMs: A.closeAfterMin * MINUTE,
  closeWindowMs: A.closeWindowMin * MINUTE,
  sources: Object.freeze({ strips: "live:strips", breadth: "live:breadth", alerts: "live:alerts" }),
  statusChecked: Object.freeze(["strips"]),
});

export const ARCHIVE_SOURCES = Object.freeze(Object.keys(ARCHIVE.sources));

const pad2 = (n) => (n < 10 ? "0" : "") + n;

export const slotLabel = (index) => (Number.isInteger(index) && index >= 0 && index < 100 ? ARCHIVE.slotPrefix + pad2(index) : null);

export function sessionBounds(session, clock = null) {
  if (!isSession(session)) return null;
  const open = sessionOpen(session);
  const close = sessionClose(session, clock);
  return Number.isFinite(open) && Number.isFinite(close) && close > open ? { session, open, close } : null;
}

export function slotOf(readAt, bounds) {
  if (!bounds || !Number.isFinite(readAt) || readAt < bounds.open || readAt >= bounds.close) return null;
  return slotLabel(Math.floor((readAt - bounds.open) / ARCHIVE.slotMs));
}

export const slotCount = (bounds) => (bounds ? Math.ceil((bounds.close - bounds.open) / ARCHIVE.slotMs) : 0);

export const rowsExpected = (bounds) => (bounds ? slotCount(bounds) + ARCHIVE_SOURCES.length : 0);

export function closeDue(at, bounds) {
  if (!bounds || !Number.isFinite(at)) return false;
  const from = bounds.close + ARCHIVE.closeAfterMs;
  return at >= from && at < from + ARCHIVE.closeWindowMs;
}

export const pruneBefore = (session) => (isSession(session) ? addSessions(session, 1 - ARCHIVE.sessionsKept) : null);

const SLOT_RE = /^q(\d{2})$/;

const parsed = (body) => {
  if (body && typeof body === "object") return body;
  if (typeof body !== "string") return null;
  try {
    const value = JSON.parse(body);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

const readAtOf = (payload) => {
  const text = payload && payload.fresh && typeof payload.fresh.readAt === "string" ? payload.fresh.readAt : null;
  const ms = text ? Date.parse(text) : NaN;
  return Number.isFinite(ms) ? ms : null;
};

export function stripSnapshots(rows) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || row.src !== "strips") continue;
    const match = typeof row.slot === "string" ? SLOT_RE.exec(row.slot) : null;
    if (!match && row.slot !== ARCHIVE.closeSlot) continue;
    const payload = parsed(row.body);
    const fields = payload && Array.isArray(payload.fields) ? payload.fields : null;
    const names = payload && payload.rows && typeof payload.rows === "object" && !Array.isArray(payload.rows) ? payload.rows : null;
    out.push({
      slot: row.slot, order: match ? Number(match[1]) : Infinity, session: typeof row.session === "string" ? row.session : null,
      readAt: readAtOf(payload), fields, rows: names, readable: Boolean(fields && names),
    });
  }
  return out.sort((a, b) => a.order - b.order);
}

export function stripSeries(rows, field) {
  const snaps = stripSnapshots(rows);
  const names = new Set();
  for (const snap of snaps) if (snap.readable) for (const ticker of Object.keys(snap.rows)) names.add(ticker);
  const values = {};
  for (const ticker of [...names].sort()) {
    values[ticker] = snaps.map((snap) => {
      if (!snap.readable) return null;
      const at = snap.fields.indexOf(field);
      const row = snap.rows[ticker];
      const v = at >= 0 && Array.isArray(row) ? row[at] : null;
      return typeof v === "number" && Number.isFinite(v) ? v : null;
    });
  }
  return { field, slots: snaps.map((s) => s.slot), readAt: snaps.map((s) => s.readAt), unreadable: snaps.filter((s) => !s.readable).map((s) => s.slot), values };
}

export function stripBlocks(series) {
  const blocks = {};
  const n = series && Array.isArray(series.slots) ? series.slots.length : 0;
  for (const [ticker, column] of Object.entries(series && series.values ? series.values : {})) {
    const out = [];
    for (let i = 1; i < n; i++) {
      const a = column[i - 1];
      const b = column[i];
      const from = series.readAt[i - 1];
      const to = series.readAt[i];
      const timed = from !== null && to !== null && to > from;
      out.push({
        from: series.slots[i - 1], to: series.slots[i], minutes: timed ? (to - from) / MINUTE : null,
        delta: a !== null && b !== null && timed ? b - a : null,
      });
    }
    blocks[ticker] = out;
  }
  return blocks;
}
