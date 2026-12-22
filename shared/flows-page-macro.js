import { benchTop, benchSay, benchPane, benchView, benchStatus } from "./flows-page-bench.js";

export const MACRO_DESCRIPTION = "Rates, currencies, commodities, crypto and futures beside the equity option flow, with prediction-market prices for scheduled releases and seasonality shown with its sample.";

export const MACRO_STYLES = Object.freeze([]);

export const MACRO_SCRIPTS = Object.freeze(["/assets/js/flows-fresh.js", "/assets/js/flows-macro.js"]);

export const MACRO_DEFER = "/assets/js/flows-macro-views.js";

export const MACRO_TABS = Object.freeze([["overview", "Overview"], ["rates", "Rates"], ["markets", "Markets"], ["odds", "Odds and seasons"]]);

export const MACRO_PANES = Object.freeze({
  overview: [["mcMon", "Monitor"], ["mcCrv", "Treasury curve"], ["mcCmp", "63 sessions, rebased"], ["mcCal", "Releases"], ["mcEco", "Economy", "bx-wide"]],
  rates: [["mcRcv", "Curve and what moved it"], ["mcRfu", "Treasury futures"], ["mcRec", "Economy"]],
  markets: [["mcIns", "Instruments"], ["mcOne", "Instrument"], ["mcGds", "Goods, spot and by month"], ["mcCtr", "Contract curve"], ["mcPrn", "Large futures prints"]],
  odds: [["mcSea", "Share of years a fund rose"], ["mcOdd", "Releases and their market prices"], ["mcScr", "Names the feed picked"], ["mcNxt", "Names the feed picked", "bx-wide"]],
});

export function macroBody({ live = false } = {}) {
  const views = MACRO_TABS.map(([key], i) => benchView("mc", key, MACRO_PANES[key].map(([id, title, cls]) => benchPane(id, title, { cls })), i === 0));
  return `
  <div class="bx" id="mc" data-live="${live ? "on" : "off"}" data-view="overview">
    ${benchTop({ id: "mc", title: "Macro", tabs: MACRO_TABS, label: "Macro views" })}
    ${benchSay("mc")}
    <div class="bx-stage">
${views.join("\n")}
    </div>
    ${benchStatus("mc", "Loading the macro board\u2026")}
  </div>`;
}
