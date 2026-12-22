const MARKET_SWITCH = "FLOWS_MARKET_READ";
const MODES = Object.freeze(["model", "rule"]);

export function marketMode(env) {
  const raw = String((env && env[MARKET_SWITCH]) ?? "").trim().toLowerCase();
  return MODES.includes(raw) ? raw : "off";
}

const MARKET_READ_FILES = Object.freeze(["/assets/js/flows-market-art.js", "/assets/js/flows-market-read.js"]);
const MARKET_READ_SHEET = "/assets/css/flows-lux-read.css";

export const marketReadGroup = (v) => MARKET_READ_FILES.map((file, i) => `<i hidden data-defer="market-read" data-src="${v(file)}"${i ? "" : ` data-css="${v(MARKET_READ_SHEET)}" id="mrGroup"`}></i>`).join("\n  ");

export const marketReadPane = () => `
      <section class="ui-card ui-mod mk-pane mr-col" id="mkRead" data-state="wait" data-rest="rows" aria-labelledby="mkReadT">
        <header class="ui-mod-h"><h2 class="ui-mod-t" id="mkReadT">Market reading</h2><span class="lx-meta" id="mkReadM"></span></header>
        <div class="mk-body" id="mkReadB"></div>
      </section>`;
