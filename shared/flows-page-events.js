import { benchTop, benchSay, benchPane, benchView, benchStatus } from "./flows-page-bench.js";

export const EVENTS_DESCRIPTION = "What reports next, what is priced for each session ahead, and what else is on the calendar.";

export const EVENTS_SCRIPTS = Object.freeze(["/assets/js/flows-fresh.js", "/assets/js/flows-events.js"]);

export const EVENTS_DEFER = "/assets/js/flows-events-views.js";

export const eventsTabs = (eventrisk) => [["ahead", "Ahead"], ["reports", "Reports"], ["reaction", "Reaction"], eventrisk ? ["more", "More"] : ["more", "FDA"]];

const panes = (eventrisk) => ({
  ahead: [["evHz", "Priced for each session"], ["evAg", "Agenda"]],
  reports: [["evRep", "Reports ahead"], ["evOne", "Report by report"]],
  reaction: [["evRea", "Move against what was implied"], ["evJst", "After the report"], ["evSpl", "How often a report beat its implied move", "bx-wide"]],
  more: [["evFda", "FDA dates"], ...(eventrisk ? [["evIss", "New issues"], ["evPol", "Policy"], ["evHal", "Halts"]] : [])],
});

export function eventsBody({ eventrisk = false, halts = false, odds = false, sessions = [], past = [] } = {}) {
  const tabs = eventsTabs(eventrisk), own = panes(eventrisk);
  return `
  <div class="bx" id="ev" data-risk="${eventrisk ? "on" : "off"}" data-halts="${eventrisk && halts ? "on" : "off"}" data-odds="${odds ? "on" : "off"}" data-view="ahead">
    ${benchTop({ id: "ev", title: "Events", tabs, label: "Event views" })}
    ${benchSay("ev")}
    <div class="bx-stage">
${tabs.map(([key], i) => benchView("ev", key, own[key].map(([id, title, cls]) => benchPane(id, title, { cls, off: id === "evHal" })), i === 0)).join("\n")}
    </div>
    ${benchStatus("ev", "Loading the calendar\u2026")}
    <i hidden id="evCal" data-sessions="${sessions.join(",")}" data-past="${past.slice(-12).join(",")}"></i>
  </div>`;
}
