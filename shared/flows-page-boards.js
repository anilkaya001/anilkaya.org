export const BOARDS_READS = Object.freeze([
  "board?side=long", "board?side=short", "scoretrack", "universe?cols=t,sec,px,chg,iv30p,ivp,si,vrp,tilt,ed", "lk?k=strips", "board?side=watch", "ideas",
]);

export const MINE_READS = Object.freeze([...BOARDS_READS, "lk?k=strips:series", "flowalerts"]);

export const BOARD_VIEWS = Object.freeze([
  Object.freeze({ key: "long", href: "/flows/long/", tab: "Bullish", title: "Bullish names", description: "Every name whose option flow leans bullish tonight, ranked by score, with what changed since the last session." }),
  Object.freeze({ key: "short", href: "/flows/short/", tab: "Bearish", title: "Bearish names", description: "Every name whose option flow leans bearish tonight, ranked by score, with what changed since the last session." }),
  Object.freeze({ key: "watch", href: "/flows/watch/", tab: "Mine", title: "My names", description: "Your own list on the boards' columns, or a ready list until you keep one." }),
]);

export function boardsBody(v, view) {
  const tabs = BOARD_VIEWS.map((b) =>
    `<a role="tab" id="bdT-${b.key}" href="${b.href}" aria-controls="bdPanel" aria-selected="${b.key === view}" tabindex="${b.key === view ? 0 : -1}" data-view="${b.key}" data-title="Flows \u2014 ${b.title}">${b.tab}</a>`).join("");
  return `
  <div class="bd" id="bd" data-view="${view}">
    <div class="mk-top bd-top">
      <header class="flows-head bd-top-h" data-fx-hero>
        <h1 id="fxTitle">Boards</h1>
        <p class="mk-meta bd-meta" id="bdMeta"></p>
      </header>
      <div class="mk-tabs bd-tabs" role="tablist" aria-label="Boards" id="bdTabs">${tabs}</div>
    </div>
    <p class="visually-hidden" id="bdStatus" role="status">Loading the latest session\u2026</p>
    <div class="bd-panes">
    <p class="bd-lede" id="bdLede"></p>
    <section class="ui-card ui-mod bd-hero" id="bdHero" aria-labelledby="bdHeroT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="bdHeroT">Every scored name</h2><span class="lx-meta" id="bdHeroM"></span><span class="ui-mod-sp"></span></header>
      <div class="bd-hero-b"><div class="lx-plot bd-field" id="bdField"></div><div class="bd-facts" id="bdFacts"></div></div>
    </section>
    <div class="bd-tools" id="bdTools"></div>
    <section class="ui-card ui-mod bd-list" id="bdPanel" role="tabpanel" aria-labelledby="bdT-${view}"><div class="bd-body" id="bdBody" data-state="wait"></div></section>
    </div>
  </div>
  <i hidden data-defer="bd-peek" data-src="${v("/assets/js/flows-boards-peek.js")}"></i>
  <i hidden data-defer="bd-mine" data-src="${v("/assets/js/flows-boards-mine.js")}"></i>
`;
}
