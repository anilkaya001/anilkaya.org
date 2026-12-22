import { HORIZON_SESSIONS } from "./flows-horizon.js";
import { MEASURES, SCREEN_GROUPS, SECTORS } from "./flows-screen-measures.js";

export const SCREEN_DESCRIPTION = "Every name and every stored measure on one screen. Drag across a histogram or type the question.";

export const SCREEN_SCRIPTS = Object.freeze([
  "/assets/js/flows-screen.bundle.js", "/assets/js/flows-screen-rail.js", "/assets/js/flows-screen-table.js", "/assets/js/flows-screen-peek.js", "/assets/js/flows-screen.js",
]);

export const SCREEN_DEFER = Object.freeze([["screen-map", "/assets/js/flows-screen-scatter.js"], ["screen-live", "/assets/js/flows-fresh.js"], ["screen-file", "/assets/js/flows-export.js"]]);

export const SCREEN_FOLD = "event";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const OFTEN_SHED = new Set(["adx", "sma50", "dIv1m", "dGamma"]);

const SHORT = Object.freeze({ vol: "Vol", own: "Owners" });

const thumb = (m, side) => `<span class="sc-th" role="slider" tabindex="-1" data-side="${side}" aria-label="${esc(m.label)}, ${side === "lo" ? "from" : "to"}" aria-valuemin="0" aria-valuemax="1" aria-valuenow="${side === "lo" ? 0 : 1}" aria-disabled="true"></span>`;

const row = (m) => `
      <div class="sc-m" data-k="${m.k}"${OFTEN_SHED.has(m.k) ? " hidden" : ""}${m.late ? " data-late" : ""}>
        <button type="button" class="sc-mn" tabindex="-1" title="${esc([m.def, m.note].filter(Boolean).join(" "))}">${esc(m.label)}</button>
        <span class="sc-mu">${esc(m.sub)}</span>
        <div class="sc-h"><canvas aria-hidden="true"></canvas><i class="sc-sel" hidden></i>${thumb(m, "lo")}${thumb(m, "hi")}</div>
        <div class="sc-x" aria-hidden="true"></div>
      </div>`;

const sectors = `
      <div class="sc-g" id="scG-sector" data-g="sector"><h2 class="sc-gt">Sector</h2>
      <div class="sc-secs" id="scSecs">${SECTORS.map(([name, short]) =>
    `<button type="button" class="sc-sec" data-s="${esc(name)}" aria-pressed="false" tabindex="-1"><span class="n">${esc(short)}</span><span class="c"></span></button>`).join("")}</div></div>`;

const clockwork = `<span class="ui-seg sc-on" role="group" aria-label="Prices of" hidden><button type="button" data-on="close" aria-pressed="true">Close</button><button type="button" data-on="live" aria-pressed="false">Live</button></span>`;

const group = ([g, name]) => `
      <div class="sc-g" id="scG-${g}" data-g="${g}"><h2 class="sc-gt">${esc(name)}${g === "price" ? clockwork : ""}</h2>${MEASURES.filter((m) => m.g === g).map(row).join("")}
      </div>`;

const fold = SCREEN_GROUPS.findIndex(([g]) => g === SCREEN_FOLD);
const columns = [sectors + SCREEN_GROUPS.slice(0, fold).map(group).join(""), SCREEN_GROUPS.slice(fold).map(group).join("")];

const index = SCREEN_GROUPS.map(([g, name], i) =>
  `<button type="button" class="sc-gi" data-g="${g}"${i ? "" : ' aria-current="true"'}${SHORT[g] ? ` aria-label="${esc(name)}"` : ""}>${esc(SHORT[g] || name)}</button>`).join("");

export function screenBody(glyph, version = (path) => path) {
  return `
  <div class="sc" id="sc" data-state="loading">
    <header class="sc-top" data-fx-hero>
      <div class="sc-id"><h1 id="fxTitle">Screener</h1><p class="sc-stamp" id="scStamp"></p></div>
      <div class="sc-ask" role="search" id="scAsk">
        <div class="sc-box">${glyph("search")}<input id="scQ" type="text" inputmode="search" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="400" role="combobox" aria-label="Describe the names you want" aria-expanded="false" aria-controls="scSug" aria-autocomplete="list" aria-describedby="scSaid" placeholder="iv percentile under 20, no report in ${HORIZON_SESSIONS}, tech"><kbd aria-hidden="true">/</kbd><button type="button" class="sc-x-b" id="scQx" aria-label="Clear the words" hidden>${glyph("x")}</button></div>
        <ul class="ui-exp-m sc-sug" id="scSug" role="listbox" aria-label="Suggestions" hidden></ul>
      </div>
      <div class="sc-tally"><button type="button" class="sc-count" id="scCount" title="The set, measure by measure"><b>\u2014</b> <span>names</span></button><button type="button" class="sc-since" id="scSince" aria-haspopup="dialog" hidden>Since the night before</button></div>
      <button type="button" class="lx-btn sc-named" id="scNamed" aria-haspopup="dialog">Screens</button>
    </header>
    <div class="sc-line" id="scLine">
      <div class="sc-chips" id="scChips" role="group" aria-label="Active filters"></div>
      <p class="sc-said" id="scSaid" role="status"></p>
      <div class="sc-acts">
        <button type="button" class="sc-act" id="scMeas" aria-haspopup="dialog">${glyph("sliders")}<span>Measures</span></button>
        <button type="button" class="sc-act" id="scSort" aria-haspopup="dialog">${glyph("levels")}<span>Sort</span></button>
        <button type="button" class="sc-act" id="scMap" aria-pressed="false" aria-controls="scMapP">${glyph("quad")}<span>Scatter</span></button>
        <button type="button" class="sc-act" id="scCopy" aria-haspopup="dialog">${glyph("stack")}<span>Export</span></button>
      </div>
    </div>
    <div class="sc-body">
      <section class="ui-card sc-rail" id="scRail" aria-label="Measures">
        <div class="sc-idx" id="scIdx" role="group" aria-label="Jump to a group">${index}</div>
        <div class="sc-ms" id="scMs"><div class="sc-mc">${columns.map((c) => `<div>${c}
        </div>`).join("")}</div></div>
      </section>
      <section class="ui-card sc-main" id="scMain" aria-label="Names">
        <table class="sc-t" id="scT" role="grid" aria-label="Names that pass every filter" tabindex="0"><thead role="rowgroup"><tr role="row" id="scHead"></tr></thead><tbody role="rowgroup" id="scRows"></tbody></table>
        <div class="sc-none" id="scNone" data-state="loading"><p>Loading the nightly universe\u2026</p></div>
      </section>
      <aside class="ui-card sc-side" id="scSide" aria-label="The picture and the name in focus">
        <div class="sc-map" id="scMapP"></div>
        <div class="sc-peek" id="scPeek"></div>
      </aside>
    </div>
    <p class="visually-hidden" id="scStatus" role="status"></p>
    <dialog class="ui-card sc-sheet" id="scSheet" aria-labelledby="scSheetT" tabindex="-1"><div class="sc-gr" aria-hidden="true"></div><header class="sc-sh"><h2 id="scSheetT"></h2><span class="sc-shc" id="scSheetC"></span><button type="button" class="fx-iconbtn" id="scSheetX" aria-label="Close">${glyph("x")}</button></header><div class="sc-shb" id="scSheetB"></div></dialog>
${SCREEN_DEFER.map(([g, src]) => `    <i hidden data-defer="${g}" data-src="${version(src)}"></i>`).join("\n")}
  </div>
`;
}
