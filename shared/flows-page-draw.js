export const DRAW_TITLE = "Draw your view";

export const DRAW_DESCRIPTION = "Move the market's distribution and see the listed structure nearest to your view.";

export const DRAW_SHEET = "/assets/css/flows-view.css";

export const DRAW_SCRIPTS = Object.freeze([
  "/assets/js/flows-quant-view.bundle.js", "/assets/js/flows-lux-payoff.js", "/assets/js/flows-view-kit.js", "/assets/js/flows-view-stage.js", "/assets/js/flows-view-card.js", "/assets/js/flows-view.js",
]);

export const DRAW_GLYPH = '<path d="M3 18.5c4.4 0 5-12.5 9-12.5s4.6 12.5 9 12.5"/><circle cx="12" cy="6" r="2.1" fill="currentColor" stroke="none"/>';

export const DRAW_PRESETS = Object.freeze([
  ["market", "Market", "The market's own distribution"], ["site", "The site's law", "The real-world law on this name's card"],
  ["higher", "Higher", "Half a standard deviation up"], ["lower", "Lower", "Half a standard deviation down"],
  ["quiet", "Quiet", "Seven tenths of the market's width"], ["wild", "Wild", "One and a half times the market's width"],
  ["report", "Big report", "The report moves half as much again as options imply"],
].map(Object.freeze));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const NAME = /^[A-Z][A-Z0-9.-]{0,9}$/;

export const drawName = (name) => (NAME.test(String(name)) ? String(name) : "");

export const drawEarly = (html, name) => (/^[A-Z.-]+$/.test(drawName(name)) ? html.replace("card?t={t}", "card?t=" + drawName(name)) : html);

const grip = (k, name) => `<button type="button" class="vw-h" data-h="${k}" role="slider" aria-orientation="horizontal" aria-label="${name}" aria-valuemin="0" aria-valuemax="1" aria-valuenow="0" hidden><i></i><b></b></button>`;

export function drawBody(glyph, name = "") {
  const t = drawName(name);
  return `
  <div class="vw" id="vwMain" data-state="loading"${t ? ` data-t="${t}"` : ""}>
    <div class="sg-title vw-title" data-fx-hero>
      <h1 id="vwH" data-fx-title>${DRAW_TITLE}</h1>
      <form class="vw-find" id="vwFind" role="search" autocomplete="off" action="/flows/draw/" method="get">
        <span class="vw-logo" id="vwLogo" aria-hidden="true">${glyph("search")}</span>
        <label class="visually-hidden" for="vwName">Name</label>
        <input id="vwName" name="t" type="text" inputmode="latin" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="10" placeholder="Symbol" list="vwNames" value="${t}">
        <datalist id="vwNames"></datalist>
      </form>
      <p class="vw-px" id="vwPx"></p>
      <div class="vw-tools"><button type="button" class="ui-more" id="vwShare">Copy link</button><button type="button" class="lx-ib" id="vwInfo" aria-label="How to read this page" title="How to read this page" aria-haspopup="dialog">${glyph("info")}</button></div>
    </div>
    <div class="vw-lead">
      <p class="vw-sum" id="vwSum">Reading the market's distribution.</p>
      <dl class="vw-facts" id="vwFacts"></dl>
    </div>
    <p class="vw-note" id="vwNote" hidden></p>
    <section class="ui-card ui-mod vw-stage" id="vwStage" aria-labelledby="vwStageT">
      <header class="ui-mod-h" id="vwTop"><h2 class="ui-mod-t" id="vwStageT">Price by expiry</h2><p class="lx-meta vw-say" id="vwSay"><span data-k="market"><i></i>options <b>\u2014</b></span><span data-k="view"><i></i><em>you</em> <b>\u2014</b></span><span data-k="note">eight in ten outcomes</span></p><p class="lx-meta vw-read" id="vwRead" hidden></p>
        <div class="vw-presets" id="vwPresets" role="group" aria-label="Views to try">${DRAW_PRESETS.map(([id, label, title]) => `<button type="button" data-p="${id}" aria-pressed="false" title="${esc(title)}">${esc(label)}</button>`).join("")}</div></header>
      <div class="vw-plot lx-plot" id="vwPlot">
        <canvas id="vwCanvas" role="img" aria-label="The market's distribution"></canvas>
        ${grip(0, "Your 10% price")}${grip(1, "Your middle price")}${grip(2, "Your 90% price")}
      </div>
      <div class="vw-exps" id="vwExps" role="radiogroup" aria-label="Expiry"></div>
    </section>
    <section class="ui-card ui-mod vw-card" id="vwCard" aria-labelledby="vwCardH" aria-busy="true">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="vwCardH">Nearest structure</h2><span class="lx-meta" id="vwAt"></span><span class="vw-right"><a class="ui-more" id="vwLab" href="/flows/strategy/">Open in Strategy</a></span></header>
      <div class="vw-flow" id="vwFlow">
        <div class="vw-main"><p class="vw-name" id="vwTitle">\u2014</p><p class="vw-fit" id="vwFit" hidden><strong>\u2014</strong><span></span></p></div>
        <p class="vw-why" id="vwWhy" hidden></p>
        <ul class="vw-guide" id="vwGuide"></ul>
        <table class="vw-legs" id="vwLegs"><caption class="visually-hidden">Legs at the stored quotes</caption><tbody></tbody></table>
        <p class="vw-off" id="vwUsed" hidden></p>
        <dl class="vw-figs" id="vwFigs"></dl>
        <section class="vw-stake" id="vwStakeBox" aria-labelledby="vwStakeH" hidden><h3 id="vwStakeH">Growth by stake</h3><div class="vw-stake-p lx-plot" id="vwStake"></div><p class="vw-if" id="vwIf"></p></section>
        <div class="vw-others" id="vwOthers"></div>
      </div>
    </section>
    <section class="ui-card ui-mod vw-table" id="vwTable" aria-labelledby="vwTableH">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="vwTableH">Price by price</h2><span class="lx-meta">chance below each price, and what it pays</span></header>
      <div class="vw-rows" id="vwRows"></div>
    </section>
  </div>
  <div id="vwCopy" hidden>
    <p data-k="light">Each light is one outcome in {n} of the drawn curve, green where the structure gains and red where it loses.</p>
    <p data-k="ring">A hollow light is an outcome options price that the drawn curve leaves out.</p>
    <p data-k="line">The pale blue curve is what options priced at this expiry. The white curve is the one you hold.</p>
    <p data-k="hand">Drag the curve to move it, an end to widen or lean it. Scroll or pinch to widen both ends.</p>
    <p data-k="keys">With a grip focused, the arrow keys move it, plus and minus widen, Home returns it.</p>
    <p data-k="ideal">The ideal payoff pays each outcome your odds over the market's. It grows wealth fastest if you are right.</p>
    <p data-k="near">The nearest structure is the listed one of up to four legs that grows closest to that.</p>
    <p data-k="cost">Legs are bought at the ask and sold at the bid of the stored quotes, before fees.</p>
    <p data-k="rank">Structures are ranked at the worse of their quotes and the curve, so a stale quote cannot win.</p>
    <p data-k="stake">The stake is the share of wealth that grows fastest if you are right, held to 25%.</p>
    <p data-k="fit">Of your view is that growth over the most your view could earn.</p>
    <p data-k="not">All of it is arithmetic of the curve you drew. It is not advice.</p>
  </div>`;
}
