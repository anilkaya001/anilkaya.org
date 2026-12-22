import { macroPage } from "../../shared/flows-pages.js";
import { buildMacro } from "../../shared/flows-macro.js";
import { buildLive, BOARD_FUTURES } from "../../shared/flows-macro-live.js";
import { openBench, read, ROOT, still } from "./bench-rig.mjs";

export { ROOT };
export const FX = JSON.parse(read("tests/fixtures-macro.json"));
export const NOW = Date.parse(FX.now);
export const world = (name) => structuredClone({ ...FX.worlds.ok, ...(FX.worlds[name] || {}) });

export function macroPayload(name = "ok", edit = null) {
  const w = world(name);
  if (edit) edit(w);
  return buildMacro(w, { test: true });
}

const at = (day, time) => `2026-${day}T${time}:00Z`;
export const RELEASES = Object.freeze([
  { at: at("10-28", "14:00"), event: "Consumer Confidence Idx", period: "October", prevRaw: "98.4", forecastRaw: null },
  { at: at("10-29", "18:00"), event: "FOMC Interest Rate Decision", period: null, prevRaw: "4.25%", forecastRaw: "4.00%" },
  { at: at("10-30", "12:30"), event: "Consumer Price Index (CPI)", period: "September", prevRaw: "3.1%", forecastRaw: null },
  { at: at("10-30", "12:30"), event: "PCE Price Idx, Y/Y%", period: "September", prevRaw: "2.7%", forecastRaw: null },
  { at: at("10-30", "12:30"), event: "PCE Price Idx, M/M%", period: "September", prevRaw: "-0.2%", forecastRaw: null },
  { at: at("10-30", "12:30"), event: "Personal Income", period: "September", prevRaw: "0.4%", forecastRaw: null },
  { at: at("10-30", "14:00"), event: "New Home Sales", period: "September", prevRaw: "701000", forecastRaw: null },
  { at: at("11-04", "13:30"), event: "Weekly Jobless Claims", period: null, prevRaw: null, forecastRaw: null },
  { at: at("11-06", "13:30"), event: "Nonfarm Payrolls", period: "October", prevRaw: "142000", forecastRaw: null },
]);
export const eventsPayload = (rows = RELEASES) => ({ v: 1, status: "ok", session: "2026-10-27", macro: { rows } });

export function liveBodies(payload, zone = "ok") {
  const live = FX.live[zone], symbols = {};
  for (const p of BOARD_FUTURES) { const x = payload.futures && payload.futures.products ? payload.futures.products[p] : null; if (x && x.sym) symbols[p] = x.sym; }
  const common = { now: NOW, symbols, test: true };
  return { board: buildLive("board", live.board, common), futures: buildLive("futures", live.futures, common), crypto: buildLive("crypto", live.crypto, common), fx: (pair) => buildLive("fx", live.fx, { ...common, pair }) };
}

export const STORED = "/api/flows/macro", LIVE = "/api/flows/macro/now";
export function openMacro(browser, { payload = macroPayload("ok"), events = eventsPayload(), live = false, zone = "ok", hash = "", answer = null, ...o } = {}) {
  const bodies = liveBodies(payload, zone);
  const api = (u, requests) => {
    if (u.pathname === STORED) return answer ? answer(payload, requests) : payload;
    if (u.pathname === "/api/flows/events") return events;
    if (u.pathname === LIVE) { const part = u.searchParams.get("part"); return part === "fx" ? bodies.fx(u.searchParams.get("pair")) : bodies[part]; }
    return undefined;
  };
  return openBench(browser, { html: macroPage({ username: "test", live }), url: "/flows/macro/" + hash, now: NOW, api, ...o });
}

export async function loaded(page, view = null) {
  await page.waitForFunction(() => { const m = window.FlowsUI && window.FlowsUI.macro; return Boolean(m && !m.state().pending); }, null, { timeout: 15000 });
  if (view === "markets" || view === "odds") await page.waitForFunction(() => window.FlowsUI.macro.state().extra, null, { timeout: 15000 });
  await still(page);
}
