import * as BS from "../../shared/flows-quant-bs.js";
import { bookRows, runCardEngine, QUANT_CARD_VERSION } from "../../shared/flows-quant-card.js";
import { engineBlock, optionSymbol, syxChain } from "../desk-fixtures.mjs";

const DAY = 86400000;
const RATE = 0.04;

export const STRATEGY_TICKER = "SYX101";
export const STRATEGY_EXPIRIES = Object.freeze(["2026-08-28", "2026-09-04", "2026-09-18", "2026-10-16", "2026-11-20", "2026-12-18"]);
export const DESK_QUERY = "?t=SYX101,SYX102,SYX103&strategy=cc";

const smileVol = (k) => Math.max(0.12, 0.3 - 0.14 * k + 0.5 * k * k);
const cents = (x) => Math.round(x * 100) / 100;

export function strategyBook({ ticker, spot, asOf, expiry }) {
  const years = Math.max(1, Math.round((Date.parse(expiry) - Date.parse(asOf)) / DAY)) / 365;
  const forward = spot * Math.exp(RATE * years), discount = Math.exp(-RATE * years);
  const rows = { C: [], P: [] };
  for (let strike = spot * 0.7; strike <= spot * 1.3 + 1e-9; strike += 2.5) {
    const K = Math.round(strike / 2.5) * 2.5;
    const vol = smileVol(Math.log(K / forward));
    for (const type of ["C", "P"]) {
      const price = BS.black76(forward, discount, K, vol, years, type);
      const half = Math.max(0.01, 0.012 * price);
      const g = BS.bsmGreeks({ S: spot, K, r: RATE, sigma: vol, T: years, type });
      const otm = type === "C" ? K >= spot : K <= spot;
      const oi = Math.round((otm ? 5000 : 1800) * Math.exp(-Math.abs(Math.log(K / spot)) / 0.1)) + 300;
      rows[type].push({
        sym: optionSymbol(ticker, expiry, type, K), k: K,
        bid: Math.max(0.01, cents(price - half)), ask: cents(price + half) + 0.01, iv: vol,
        dl: g.delta, gm: g.gamma, th: g.perUnit.thetaPerCalendarDay, vg: g.perUnit.vegaPerVolPoint, rh: g.rho / 100,
        vol: Math.round(oi / 7), oi,
      });
    }
  }
  return rows;
}

export function strategyWorld(now, { ticker = STRATEGY_TICKER, spot = 100.4, asOf = "2026-08-24" } = {}) {
  const stamp = new Date(now).toISOString();
  const block = engineBlock(ticker, asOf, 100);
  const context = {
    mode: "context", ticker, spot, asOf, spotSource: "stock-state",
    basis: { status: "unchecked", spot, printSpot: spot, printSource: "stock-state", printNote: "live print, regular session", impliedSpot: null, offMarket: 0 },
    marketTime: "regular", tapeTime: stamp, prevClose: 99.1,
    expiries: STRATEGY_EXPIRIES.map((expiry, i) => ({ expiry, chains: 50, oi: 42000 - 4000 * i, volume: 9000 - 900 * i })),
    expiryStatus: "ok", expiryDate: null, expirySource: "breakdown", beta: 1.18,
    index: { symbol: "SPY", spot: 548.2, tapeTime: stamp },
    earnings: { date: "2026-10-22", announceTime: "postmarket", issueType: "Common Stock" },
    generatedAt: stamp,
  };
  const books = new Map();
  const book = (expiry) => {
    if (books.has(expiry)) return books.get(expiry);
    const { C: calls, P: puts } = strategyBook({ ticker, spot, asOf, expiry });
    const out = runCardEngine({
      ticker, asOfMs: now, spot, expiries: [{ expiry, rows: bookRows(calls, puts, ticker) }],
      rate: block.rate, facts: block.facts, state: block.state, pLaw: block.pLaw, levels: null, event: null, atr: null, fits: true, stale: false,
    });
    const body = {
      mode: "expiry", ticker, expiry, calls, puts, callsTruncated: false, putsTruncated: false, pageSize: 500, pagesPerType: 4,
      ivBasis: "median 0.3000 reads as a fraction", missingGreeks: 0, offExpiry: 0,
      engine: { status: "ok", v: QUANT_CARD_VERSION, cardSession: asOf, lawFrom: "card", ...out, spotSource: "stock-state" },
      generatedAt: stamp,
    };
    books.set(expiry, body);
    return body;
  };
  return (route, u) => {
    if (route !== "strategy" || String(u.searchParams.get("t") || "").toUpperCase() !== ticker) return null;
    const expiry = u.searchParams.get("expiry");
    if (!expiry) return context;
    return STRATEGY_EXPIRIES.includes(expiry) ? book(expiry) : null;
  };
}

export function deskWorld(asOf = "2026-08-24") {
  const expiries = ["2026-08-28", "2026-09-04", "2026-09-18", "2026-10-16"];
  const payloads = {
    SYX101: syxChain("SYX101", { spot: 100, asOf, expiries }),
    SYX102: syxChain("SYX102", { spot: 52.4, start: 30, asOf, expiries, facts: [{ id: "carry.implied", v: 0.08, u: "frac", g: 3 }] }),
    SYX103: syxChain("SYX103", { spot: 227.3, start: 190, asOf, expiries }),
  };
  return (route, u) => (route === "chain" ? payloads[String(u.searchParams.get("t") || "").toUpperCase()] || null : null);
}
