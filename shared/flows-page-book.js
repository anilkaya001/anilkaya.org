export const BOOK_DESCRIPTION = "Your own positions as one field of profit and loss: how likely each amount is, and who carries the risk.";

export const BOOK_STYLES = Object.freeze(["/assets/css/flows-book.css"]);

export const BOOK_SCRIPTS = Object.freeze([
  "/assets/js/storage.js", "/assets/js/flows-book-kit.bundle.js", "/assets/js/flows-book-store.js", "/assets/js/flows-book-field.js", "/assets/js/flows-book-list.js", "/assets/js/flows-book-entry.js", "/assets/js/flows-book-sheets.js", "/assets/js/flows-book.js",
]);

export const BOOK_WORKER = "/assets/js/flows-book-worker.bundle.js";

export const BOOK_DEFER = Object.freeze([["book-live", "/assets/js/flows-fresh.js"], ["book-live", "/assets/js/flows-rt.js"], ["book-desk", BOOK_WORKER]]);

export function bookBody(glyph, version = (path) => path) {
  return `
  <header class="flows-head bk-head" data-fx-hero>
    <h1 id="fxTitle">Book</h1>
    <button type="button" class="bk-pick" id="bkPick" aria-haspopup="dialog"><span id="bkName">Main</span>${glyph("chev")}</button>
    <p class="bk-worth" id="bkWorth"><b class="bk-value" id="bkValue">\u2014</b><span class="bk-day" id="bkDay"></span><span class="bk-stamp" id="bkStamp"></span></p>
    <div class="bk-views"><div id="bkMeasure"></div><div id="bkHorizon"></div><button type="button" class="lx-ib" id="bkInfo" aria-label="How this is worked out" aria-haspopup="dialog">${glyph("info")}</button></div>
  </header>
  <div class="bk" id="bk" data-state="loading">
    <form class="bk-entry" id="bkEntry" autocomplete="off">
      <label class="visually-hidden" for="bkQ">Type a position</label>
      <div class="bk-box"><input id="bkQ" type="text" inputmode="text" enterkeyhint="done" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="240" aria-describedby="bkRead" placeholder="10 NVDA Jan 15 200 C 3.45"><button type="button" class="bk-try" id="bkTry" hidden>Try</button><button type="submit" class="bk-add" id="bkAdd" hidden>Add</button><button type="button" class="ui-more" id="bkPaste" aria-haspopup="dialog">Paste a list</button></div>
      <div class="bk-read" id="bkRead" aria-live="polite" hidden></div>
    </form>
    <p class="bk-answer" id="bkAnswer"><span class="bk-wait">\u00a0</span></p>
    <section class="ui-card ui-mod bk-field" id="bkField" aria-labelledby="bkFieldT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="bkFieldT">Profit and loss</h2><p class="bk-said" id="bkSaid"></p><p class="lx-meta bk-law" id="bkLaw"></p></header>
      <div class="lx-plot lx-bleed bk-plot" id="bkPlot"></div>
      <div class="bk-record" id="bkRecord" hidden><p id="bkRecordT"></p><div class="lx-plot" id="bkRecordP" aria-hidden="true"></div></div>
      <div class="bk-under" id="bkUnder"></div>
    </section>
    <section class="ui-card ui-mod bk-trial" id="bkTrial" aria-labelledby="bkTrialT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="bkTrialT"></h2><p class="lx-meta" id="bkTrialM"></p></header>
      <div class="bk-trial-b"><div id="bkTrialB"></div><div class="lx-plot" id="bkTrialP"></div></div>
      <div class="bk-acts"><button type="button" class="lx-btn" data-kind="main" id="bkTrialAdd">Add it</button><button type="button" class="lx-btn" id="bkTrialX">Leave it out</button></div>
    </section>
    <section class="ui-card ui-mod bk-risk" id="bkRisk" aria-labelledby="bkRiskT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="bkRiskT">What moves it</h2><p class="lx-meta" id="bkRiskM"></p></header>
      <div class="bk-risk-b" id="bkRiskB"></div>
    </section>
    <section class="ui-card ui-mod bk-list" id="bkList" aria-labelledby="bkListT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="bkListT">Positions</h2><p class="lx-meta" id="bkListM"></p><p class="bk-ends" id="bkEnds" hidden></p><div class="bk-tools" id="bkTools"></div></header>
      <div class="bk-rows" id="bkRows"></div>
    </section>
    <section class="ui-card ui-mod bk-grid" id="bkGrid" aria-labelledby="bkGridT" hidden>
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="bkGridT">If the market moves</h2><div class="bk-tools" id="bkGridTools"></div></header>
      <div class="bk-grid-b" id="bkGridB"></div>
    </section>
    <p class="visually-hidden" id="bkStatus" role="status"></p>
    <i hidden id="bkWorker" data-src="${version(BOOK_WORKER)}"></i>
${BOOK_DEFER.map(([g, src]) => `    <i hidden data-defer="${g}" data-src="${version(src)}"></i>`).join("\n")}
  </div>
`;
}
