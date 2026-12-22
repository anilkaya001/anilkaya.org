import { usableSnap } from "./flows-preclose.js";
import { sessionClose } from "./flows-freshness.js";

const TAIL = 15;
const num = (v) => typeof v === "number" && Number.isFinite(v);
const tagOf = (day) => day.slice(2, 4) + day.slice(5, 7) + day.slice(8, 10);

export const optionRoot = (ticker) => String(ticker).toUpperCase().replace(/[^A-Z0-9]/g, "");

export function optionSymbol(ticker, expiry, type, strike) {
  return optionRoot(ticker) + tagOf(expiry) + type + String(Math.round(strike * 1000)).padStart(8, "0");
}

export function quotesOf(body, { ticker, expiry, allowFixture = false } = {}) {
  const sessionDate = body && typeof body.sessionDate === "string" ? body.sessionDate : null;
  const base = { ticker, expiry, sessionDate };
  if (!body) return { status: "absent", ...base };
  const read = usableSnap(body, { ticker, sessionDate, closeMs: sessionDate ? sessionClose(sessionDate) : NaN, allowFixture });
  if (!read.ok) return { status: "unusable", ...base, why: read.why };
  const root = optionRoot(ticker), tag = tagOf(expiry), rows = [], counts = {};
  let other = 0;
  for (const row of body.q) {
    const sym = Array.isArray(row) && typeof row[0] === "string" ? row[0] : "";
    if (sym.length <= TAIL || !num(row[1]) || !num(row[2])) continue;
    const from = sym.length - TAIL, day = sym.slice(from, from + 6), type = sym[from + 6], strike = Number(sym.slice(from + 7)) / 1000;
    if (sym.slice(0, from) !== root) { if (day === tag) other++; continue; }
    if ((type !== "C" && type !== "P") || !(strike > 0)) continue;
    const key = "20" + day.slice(0, 2) + "-" + day.slice(2, 4) + "-" + day.slice(4, 6);
    counts[key] = (counts[key] || 0) + 1;
    if (day === tag) rows.push([strike, type, row[1], row[2]]);
  }
  rows.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
  const expiries = Object.keys(counts).sort().map((day) => [day, counts[day]]);
  return { status: rows.length ? "ok" : "none", ...base, root, generatedAt: body.generatedAt, px: body.px, other, expiries, rows };
}
