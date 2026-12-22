import { benchTop, benchSay, benchPane, benchView, benchStatus } from "./flows-page-bench.js";

export const POSITIONING_DESCRIPTION = "How a fixed set of large 13F filers moved between sectors, what insiders did there, and where deliveries fail.";

export const POSITIONING_SCRIPTS = Object.freeze(["/assets/js/flows-pos.js"]);

export const POSITIONING_DEFER = "/assets/js/flows-pos-short.js";

export const POSITIONING_TABS = Object.freeze([["books", "Books"], ["insiders", "Insiders"], ["short", "Short side"]]);

const PANES = Object.freeze({
  books: [["poSl", "Weight in the books"], ["poFi", "Who moved"]],
  insiders: [["poIn", "Bought and sold by filing day"], ["poDo", "Buyers\u2019 share"]],
  short: [["poFt", "Fails against volume"], ["poOn", "One name"], ["poFn", "Failed to deliver"], ["poSv", "Short sales in volume"]],
});

export function positioningBody() {
  return `
  <div class="bx" id="po" data-view="books">
    ${benchTop({ id: "po", title: "Positioning", tabs: POSITIONING_TABS, label: "Positioning views" })}
    ${benchSay("po")}
    <div class="bx-stage">
${POSITIONING_TABS.map(([key], i) => benchView("po", key, PANES[key].map(([id, title]) => benchPane(id, title)), i === 0)).join("\n")}
    </div>
    ${benchStatus("po", "Loading the filings\u2026")}
  </div>`;
}
