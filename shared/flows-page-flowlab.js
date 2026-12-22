import { TITLE, DESCRIPTION, TABS, STATES, PRESET_LABELS, INFO, NOT_BUILT, LABELS, HEADS, RANK_NOTE, DRILL, SESSION_NOTE, clientCopy, drillCopy } from "./flows-flowlab-copy.js";
import { PRESET_IDS } from "./flows-flowlab.js";

export const FLOWLAB_DESCRIPTION = DESCRIPTION;

export const FLOWLAB_STYLES = Object.freeze(["/assets/css/flows-flowlab.css"]);

export const FLOWLAB_SCRIPTS = Object.freeze(["/assets/js/flows-fresh.js", "/assets/js/flows-drill.js", "/assets/js/flows-lux-lab.js", "/assets/js/flows-flowlab.js"]);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const copyScript = (entry = false) => `<script type="application/json" id="flCopy">${JSON.stringify(entry ? drillCopy() : clientCopy()).replace(/</g, "\\u003c")}</script>`;

const mod = (id, title, { meta = "", tools = "", more = false, cls = "", plot = "", foot = true } = {}) => `
      <section class="ui-card ui-mod fl-mod${cls ? " " + cls : ""}" id="${id}" aria-labelledby="${id}T">
        <header class="ui-mod-h"><h2 class="ui-mod-t" id="${id}T">${esc(title)}</h2><span class="lx-meta" id="${id}S">${esc(meta)}</span>${tools || more ? `<span class="fl-right">${tools}${more ? `<button type="button" class="ui-more" id="${id}M" data-all="${id}" aria-haspopup="dialog" hidden>${esc(LABELS.show)}</button>` : ""}</span>` : ""}</header>
        <div class="fl-body" id="${id}B">${plot}</div>${foot ? `
        <p class="fl-note" id="${id}N"></p>` : ""}
      </section>`;

const plot = (id, label) => `<div class="fl-plot lx-plot" id="${id}" tabindex="0" role="group" aria-label="${esc(label)}"></div>`;

const strikeMod = () => mod("flStrikes", "Strike map", { more: true, cls: "fl-hero fl-map", plot: plot("flMap", "Signed contracts by strike and quarter hour. Arrow keys move from cell to cell.") })
  .replace(/(<div class="fl-body" id="flStrikesB">.*?<\/div><\/div>)/, (m) => `<div class="fl-pair">${m}<div class="fl-body" id="flStrikeRailB"><div class="fl-plot lx-plot" id="flRailPlot" role="group" aria-label="Signed contracts by strike for the session, each with its range"></div></div></div>`);

const presets = () => `<label class="fl-sel"><span class="visually-hidden">List</span><select id="flPreset" aria-label="List of contracts">${PRESET_IDS.map((id) => `<option value="${id}">${esc(PRESET_LABELS[id])}</option>`).join("")}</select></label>`;

export function flowlabBody(glyph) {
  const tabs = TABS.map((t, i) => `<button type="button" role="tab" class="fl-tab" id="flTab-${t.id}" data-view="${t.id}" aria-selected="${i === 0 ? "true" : "false"}" aria-controls="flP-${t.id}" tabindex="${i === 0 ? "0" : "-1"}">${esc(t.label)}</button>`).join("");
  const panel = (id, inner) => `
    <div class="fl-panel" id="flP-${id}" role="tabpanel" aria-labelledby="flTab-${id}" data-view="${id}"${id === "screen" ? " data-on" : " inert"}>${inner}
    </div>`;
  return `
  <p class="visually-hidden" id="flStatus" role="status">${esc(STATES.loading)}</p>
  <div class="fl" id="flMain" data-fl data-view="screen">
    <div class="fl-title" data-fx-hero>
      <h1 id="fxTitle">${esc(TITLE)}</h1>
      <div class="fl-tabs" id="flTabs" role="tablist" aria-label="Flow Lab views">${tabs}</div>
      <div class="fl-tools">
        <form class="fl-find" id="flTk" role="search" autocomplete="off"><label class="visually-hidden" for="flT">${esc(LABELS.ticker)}</label><input id="flT" name="t" type="text" inputmode="text" maxlength="10" spellcheck="false" autocapitalize="characters" placeholder="${esc(LABELS.ticker)}" enterkeyhint="go" list="flTL"><datalist id="flTL"></datalist><button type="submit" class="fl-load">Read</button></form>
        <button type="button" class="ui-more" id="flClear" hidden>${esc(LABELS.allNames)}</button>
        <button type="button" class="ui-more" id="flRefresh">${esc(LABELS.refresh)}</button>
        <button type="button" class="lx-ib" id="flInfo" aria-label="How to read this page" title="How to read this page" aria-haspopup="dialog">${glyph("info")}</button>
      </div>
    </div>
    <div class="fl-lead"><p class="fl-say" id="flSay">${esc(STATES.loading)}</p><dl class="fl-facts" id="flFacts"></dl></div>
    <div class="fl-stage" id="flStage" data-view="screen">${panel("screen", `${mod("flScatter", "Every contract", { meta: HEADS.field, cls: "fl-hero", foot: false, plot: plot("flField", "Contracts by premium and by volume over open interest. Arrow keys move from contract to contract, Enter reads one.") })}${mod("flScreen", "Contracts", { tools: presets(), more: true, cls: "fl-list" })}${mod("flPick", "The contract", { tools: `<button type="button" class="ui-more" id="flPrints" aria-haspopup="dialog" hidden>${esc(HEADS.prints)}</button><button type="button" class="ui-more" id="flToStrikes" hidden>${esc(HEADS.strikes)}</button>`, cls: "fl-pick", foot: false })}`)}${panel("strikes", `${strikeMod()}${mod("flRecent", "Premium by expiry", { more: true })}${mod("flGreeks", "Greek flow", { tools: `<span id="flBasis"></span><button type="button" class="ui-more fl-tog" id="flOtm" aria-pressed="false" title="${esc(LABELS.otmSaid)}">${esc(LABELS.otm)}</button>` })}${mod("flLadder", "Price ladder", { more: true })}`)}${panel("routing", `${mod("flRoute", "Exchanges", { more: true, cls: "fl-wide" })}${mod("flCodes", "Trade codes", { more: true, cls: "fl-codes" })}`)}${panel("lit", `${mod("flLitField", "Prints through the day", { cls: "fl-hero", foot: false, plot: plot("flLitPlot", "Lit prints by time and premium. Arrow keys move from print to print.") })}${mod("flLitMarket", LABELS.litMarket, { more: true })}${mod("flLitTicker", LABELS.litTicker, { more: true })}`)}${panel("groups", `${mod("flGroups", "Flow groups", { more: true, cls: "fl-wide" })}${mod("flGroup", "The group", { cls: "fl-group" })}`)}
    </div>
  </div>
  <dialog class="tl-dlg is-wide fl-dlg" id="flAll" aria-labelledby="flAllT"><div class="dg"><h2 id="flAllT"></h2><div class="body" id="flAllB"></div><div class="x"><button type="button" class="link" data-close>${esc(DRILL.close)}</button></div></div></dialog>
  <dialog class="tl-dlg fl-dlg" id="flInfoDlg" aria-labelledby="flInfoT"><div class="dg"><h2 id="flInfoT">How to read this page</h2><div class="body">${[...INFO, RANK_NOTE, ...NOT_BUILT, SESSION_NOTE].map((s) => `<p>${esc(s)}</p>`).join("")}</div><div class="x"><button type="button" class="link" data-close>${esc(DRILL.close)}</button></div></div></dialog>
  ${copyScript()}`;
}
