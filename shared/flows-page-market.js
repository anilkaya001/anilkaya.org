import { marketReadGroup, marketReadPane } from "./flows-market-mount.js";

export const MARKET_DESCRIPTION = "Where the money in options went today and whether that is unusual: the trading floor, the session's tide inside its year, the sectors, volatility and the largest flow.";

export const MARKET_VIEWS = Object.freeze([
  ["floor", "Floor"], ["tide", "Tide"], ["sectors", "Sectors"], ["volatility", "Volatility"], ["flow", "Flow"],
]);

export const MARKET_MOVED = Object.freeze({
  session: "tide", context: "tide", indices: "sectors", voldesk: "volatility", network: "flow", prints: "flow", extremes: "flow", relations: "flow",
});

export const MARKET_GROUPS = Object.freeze({
  floor: ["/assets/js/flows-market-floor.js"],
  tide: ["/assets/js/flows-market-tide.js"],
  sectors: ["/assets/js/flows-market-sectors.js"],
  volatility: ["/assets/js/flows-market-vol.js"],
  flow: ["/assets/js/flows-net.js", "/assets/js/flows-lux-net.js", "/assets/js/flows-market-flow.js"],
});

export const MARKET_CELLS = Object.freeze(["Net tide", "Cap-weighted", "Breadth", "Put to call", "SPY", "QQQ", "IWM", "Median IV"]);

const pane = (key, title, { seg = "", cls = "", rest = "rows" } = {}) => `
      <section class="ui-card ui-mod mk-pane${cls ? " " + cls : ""}" id="mk${key}" data-state="wait" data-rest="${rest}" aria-labelledby="mk${key}T">
        <header class="ui-mod-h"><h2 class="ui-mod-t" id="mk${key}T">${title}</h2><span class="lx-meta" id="mk${key}M"></span><span class="ui-mod-sp"></span>${seg}</header>
        <div class="mk-body" id="mk${key}B"></div>
      </section>`;

const seg = (key) => `<div class="mk-seg" id="mk${key}S"></div>`;

const PANELS = Object.freeze({
  floor: () => pane("Floor", "Trading floor", { seg: seg("Floor"), rest: "floor" }),
  tide: () => pane("Tide", "Net tide", { seg: seg("Tide"), rest: "plot" }) + pane("Breadth", "Breadth") + pane("Books", "Tide by book") + pane("Funds", "Fund shares created and redeemed") + pane("Names", "Largest net premium", { cls: "is-wide" }),
  sectors: ({ field }) => pane("Sectors", "Net premium by sector", { seg: (field ? '<a class="ui-more" href="/flows/field/">Open the Field</a>' : "") + seg("Sectors"), rest: "plot" }),
  volatility: () => pane("Vol", "Implied against realised", { seg: seg("Vol"), rest: "plot" }) + pane("Term", "Term structure", { rest: "plot" }) + pane("Dear", "Furthest from realised", { seg: seg("Dear") }) + pane("Corr", "Correlation", { seg: seg("Corr") }),
  flow: () => pane("Net", "Flow network", { seg: seg("Net"), rest: "plot" }) + pane("Big", "Largest names") + pane("Win", "Largest windows") + pane("Days", "Against the implied day") + pane("Oi", "Open interest added"),
});

export function marketBody(v, { funds = false, field = false, read = false } = {}) {
  const tabs = MARKET_VIEWS.map(([key, label], i) =>
    `<button type="button" role="tab" id="mkT-${key}" aria-controls="mkP-${key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${key}">${label}</button>`).join("");
  const panels = MARKET_VIEWS.map(([key], i) =>
    `<div class="mk-panel" role="tabpanel" id="mkP-${key}" aria-labelledby="mkT-${key}" data-panel="${key}"${i === 0 ? "" : " hidden"}>${PANELS[key]({ field })}${read && key === "floor" ? marketReadPane() : ""}
    </div>`).join("\n    ");
  const groups = Object.entries(MARKET_GROUPS).flatMap(([key, files]) => files.map((file) => `<i hidden data-defer="mk-${key}" data-src="${v(file)}"></i>`)).join("\n  ");
  return `
  <div class="mk" id="mk"${funds ? ' data-funds="on"' : ""} data-moved="${Object.entries(MARKET_MOVED).map(([from, to]) => from + ":" + to).join(" ")}">
    <div class="mk-top">
      <header class="flows-head mk-head" data-fx-hero>
        <h1 id="fxTitle">Market</h1>
        <p class="mk-meta" id="mkMeta"></p>
      </header>
      <div class="mk-tabs" role="tablist" aria-label="Market views" id="mkTabs">${tabs}</div>
    </div>
    <p class="visually-hidden" id="mktStatus" role="status">Loading the session…</p>
    <section class="mk-hero lx-strip" id="mkHero" aria-label="The market at a glance">${MARKET_CELLS.map((name) => `<span class="lx-st is-wait" aria-hidden="true"><span class="lx-st-h"><span class="lx-st-n">${name}</span></span><span class="lx-plot lx-st-i" data-rest></span></span>`).join("")}</section>
    <div class="mk-stage" id="mkStage" data-view="floor">
    ${panels}
    </div>
  </div>
  ${groups}${read ? "\n  " + marketReadGroup(v) : ""}
`;
}
