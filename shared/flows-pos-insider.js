import { SECTOR_ORDER, isDay } from "./flows-pos-13f.js";
import { isSession, nextSession } from "./flows-calendar.js";

export const INSIDER_DAYS = 60;
export const INSIDER_UNREAD_SHARE = 0.02;

const COUNTS = [["transactions", "transactions"], ["uniq_insiders", "insiders"], ["volume", "volume"]];

const isCount = (v) => Number.isSafeInteger(v) && v >= 0;

const signedSale = (k, side, v) => k === "volume" && side === "sell" && Number.isSafeInteger(v) && v < 0;

export const sessionOf = (d) => (isSession(d) === false ? nextSession(d) || d : d);

export function rowFault(r) {
  if (!r || typeof r !== "object") return "row";
  const side = r.buy_sell === "buy" || r.buy_sell === "sell" ? r.buy_sell : null;
  if (!side) return "side";
  if (!isDay(r.date)) return side + ".day";
  for (const [k, name] of COUNTS) {
    const v = r[k];
    if (isCount(v) || signedSale(k, side, v)) continue;
    return side + "." + name + (Number.isSafeInteger(v) ? ".negative" : ".type");
  }
  return null;
}

function dayMap(rows) {
  const by = new Map();
  const why = {};
  let bad = 0, read = 0, folded = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    read++;
    const fault = rowFault(r);
    if (fault) { bad++; why[fault] = (why[fault] || 0) + 1; continue; }
    const d = sessionOf(r.date);
    if (d !== r.date) folded++;
    const cell = by.get(d) || { buy: null, sell: null };
    const dates = cell[r.buy_sell] || new Map();
    dates.set(r.date, { tx: r.transactions, ins: r.uniq_insiders, vol: Math.abs(r.volume) });
    cell[r.buy_sell] = dates;
    by.set(d, cell);
  }
  for (const cell of by.values()) {
    for (const side of ["buy", "sell"]) {
      if (!cell[side]) continue;
      let tx = 0, ins = 0, vol = 0;
      for (const c of cell[side].values()) { tx += c.tx; ins += c.ins; vol += c.vol; }
      cell[side] = { tx, ins, vol };
    }
  }
  return { by, bad, read, folded, why };
}

const sorted = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)));

export function insiderFlow(bySector, days = INSIDER_DAYS) {
  const maps = new Map();
  const badWhy = {};
  let bad = 0, read = 0, folded = 0;
  for (const s of SECTOR_ORDER) {
    const rows = bySector && bySector[s];
    if (!Array.isArray(rows)) continue;
    const m = dayMap(rows);
    bad += m.bad;
    read += m.read;
    folded += m.folded;
    for (const [k, n] of Object.entries(m.why)) badWhy[k] = (badWhy[k] || 0) + n;
    if (m.by.size) maps.set(s, m.by);
  }
  const unread = SECTOR_ORDER.filter((s) => !maps.has(s));
  const counts = { unread, bad, read, folded, badWhy: sorted(badWhy) };
  if (read > 0 && bad > INSIDER_UNREAD_SHARE * read) return { status: "unavailable", why: "rows", window: null, sectors: [], ...counts };
  if (!maps.size) return { status: "unavailable", why: "failed", window: null, sectors: [], ...counts };
  const mins = [...maps.values()].map((m) => [...m.keys()].sort()[0]);
  const maxes = [...maps.values()].map((m) => [...m.keys()].sort().pop());
  const from = mins.sort().pop();
  const to = maxes.sort()[0];
  const union = new Set();
  for (const m of maps.values()) for (const d of m.keys()) if (d >= from && d <= to) union.add(d);
  const window = [...union].sort().slice(-days);
  if (!window.length) return { status: "quiet", why: "window", window: null, sectors: [], ...counts };
  const sectors = [];
  for (const s of SECTOR_ORDER) {
    const m = maps.get(s);
    if (!m) continue;
    let buyers = 0, sellers = 0, buyTx = 0, sellTx = 0, buyVol = 0, sellVol = 0, gaps = 0;
    const out = [];
    for (const d of window) {
      const c = m.get(d);
      if (!c) { gaps++; out.push([d, null, null]); continue; }
      const b = c.buy ? c.buy.ins : 0;
      const x = c.sell ? c.sell.ins : 0;
      buyers += b; sellers += x;
      buyTx += c.buy ? c.buy.tx : 0; sellTx += c.sell ? c.sell.tx : 0;
      buyVol += c.buy ? c.buy.vol : 0; sellVol += c.sell ? c.sell.vol : 0;
      out.push([d, b, x]);
    }
    const net = buyers + sellers > 0 ? Math.round(((buyers - sellers) / (buyers + sellers)) * 1e4) / 1e4 : null;
    sectors.push({ s, buyers, sellers, buyTx, sellTx, buyVol, sellVol, net, gaps, days: out });
  }
  return {
    status: unread.length ? "partial" : "ok",
    window: { from: window[0], to: window[window.length - 1], sessions: window.length },
    sectors, ...counts,
  };
}

export function insiderNet(sectors) {
  let buyers = 0, sellers = 0, parts = 0;
  for (const s of Array.isArray(sectors) ? sectors : []) { buyers += s.buyers; sellers += s.sellers; parts++; }
  if (!parts || buyers + sellers === 0) return { net: null, parts };
  return { net: Math.round(((buyers - sellers) / (buyers + sellers)) * 1e4) / 1e4, parts };
}
