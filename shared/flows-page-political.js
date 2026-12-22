import { benchTop, benchSay, benchPane, benchStatus } from "./flows-page-bench.js";

export const POLITICAL_DESCRIPTION = "What members of Congress disclosed trading, how large the stated ranges are, and how old each trade was when it was filed.";

export const POLITICAL_SCRIPTS = Object.freeze(["/assets/js/flows-political.js"]);

const PANES = Object.freeze([["plTr", "Traded, then filed"], ["plOne", "One stock"], ["plNew", "Newest filings"]]);

export function politicalBody({ past = [] } = {}) {
  return `
  <div class="bx" id="pl">
    ${benchTop({ id: "pl", title: "Political" })}
    ${benchSay("pl")}
    <div class="bx-stage"><div class="bx-view" id="plV">
${PANES.map(([id, title]) => benchPane(id, title)).join("\n")}
    </div></div>
    ${benchStatus("pl", "Loading the disclosures\u2026")}
    <i hidden id="plCal" data-past="${past.join(",")}"></i>
  </div>`;
}
