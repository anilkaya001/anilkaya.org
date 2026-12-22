import { READY } from "./flows-work.js";

export const WORK_TITLE = "Workspace";

export const WORK_DESCRIPTION = "One screen of linked panes, laid out by codes or by a sentence.";

export const WORK_SHEETS = Object.freeze(["/assets/css/flows-bar.css", "/assets/css/flows-bar-ask.css", "/assets/css/flows-bar-views.css", "/assets/css/flows-lux-work.css"]);

export const WORK_SCRIPTS = Object.freeze(["/assets/js/flows-fresh.js", "/assets/js/flows-rt.js", "/assets/js/flows-bar-views.js", "/assets/js/flows-work-kit.bundle.js", "/assets/js/flows-work.js", "/assets/js/flows-work-say.js"]);

export const WORK_GLYPH = '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M12.6 4.5v15M12.6 12h7.9M3.5 14.6h9.1"/>';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function workBody(glyph) {
  return `
  <div class="wk" id="wkMain" data-state="loading">
    <div class="sg-title wk-title" data-fx-hero>
      <h1 id="wkH" data-fx-title>Workspace</h1>
      <div class="wk-rail"><div class="wk-ready" id="wkReady" role="group" aria-label="Ready layouts">${READY.map((r) => `<button type="button" data-id="${r.id}" aria-pressed="false" title="${esc(r.question)}">${esc(r.title)}</button>`).join("")}</div><div class="wk-tools"><button type="button" class="ui-more" id="wkKeep" aria-haspopup="dialog">Saved</button><button type="button" class="ui-more" id="wkShare">Copy link</button><button type="button" class="lx-ib" id="wkInfo" aria-label="How to use this page" title="How to use this page" aria-haspopup="dialog">${glyph("info")}</button></div></div>
    </div>
    <div class="wk-lead">
      <p class="wk-sum" id="wkSum">Reading the layout.</p>
      <div class="wk-names" id="wkNames" role="group" aria-label="Linked names"></div>
    </div>
    <section class="ui-card wk-slab" id="wkSlab" aria-labelledby="wkH">
      <ol class="wk-stage" id="wkStage" aria-label="Panes"></ol>
      <form class="wk-say" id="wkSay" autocomplete="off" role="search">
        <label class="visually-hidden" for="wkQ">Code or sentence</label>
        <span class="wk-pr" aria-hidden="true"></span>
        <input id="wkQ" name="q" type="text" maxlength="400" enterkeyhint="go" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="A code or a sentence: NVDA GEX, or NVDA into earnings">
        <ul class="wk-heard" id="wkHeard" aria-label="Understood"></ul>
        <kbd class="wk-key" aria-hidden="true">Enter</kbd>
      </form>
    </section>
  </div>
  <template id="wkCopy">
    <h3>Panes</h3>
    <p>Type a code and press Enter: NVDA GEX, SPY ODDS 700 JAN, RANK RICH TECHNOLOGY, RATES.</p>
    <p>A sentence lays out the whole screen: NVDA into earnings, or where is volatility dear.</p>
    <h3>Linked names</h3>
    <p>Panes with the same letter follow one name. Press a name in a list and they change.</p>
    <p>A strike or an expiry pressed in one pane travels to the others of its letter.</p>
    <h3>On a phone</h3>
    <p>Swipe a pane's header to change its name. The three dots hold the rest.</p>
    <h3>Keys</h3>
    <dl><dt>1 to 9</dt><dd>Go to a pane</dd><dt>Arrows</dt><dd>Go to the pane beside</dd><dt>Alt and arrows</dt><dd>Move the pane</dd><dt>+ and &minus;</dt><dd>Larger, smaller</dd><dt>Enter</dt><dd>One pane alone; Escape returns</dd><dt>Alt T</dt><dd>The pane as a table</dd><dt>Alt L</dt><dd>Change its letter</dd><dt>Delete</dt><dd>Close the pane</dd><dt>?</dt><dd>Ask about the pane</dd></dl>
    <h3>The address</h3>
    <p>The layout is in the address after #, as codes. Copy it and the same screen opens.</p>
    <p>Saved layouts stay on this device.</p>
  </template>`;
}
