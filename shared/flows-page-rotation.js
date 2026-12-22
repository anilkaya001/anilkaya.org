import { benchTop, benchSay, benchPane, benchStatus } from "./flows-page-bench.js";

export const ROTATION_DESCRIPTION = "Twelve funds, each against the others: how far it sits from its own norm, how fast that gap is moving, and how long it has been there.";

export const ROTATION_SCRIPTS = Object.freeze(["/assets/js/flows-rotation.js"]);

export function rotationPageBody() {
  return `
  <div class="bx" id="rt">
    ${benchTop({ id: "rt", title: "Rotation" })}
    ${benchSay("rt")}
    <div class="bx-stage"><div class="bx-view" id="rtV">
${benchPane("rtPl", "Gap and speed")}
${benchPane("rtBa", "Gap from its own norm")}
    </div></div>
    ${benchStatus("rt", "Loading the stored closes\u2026")}
  </div>`;
}
