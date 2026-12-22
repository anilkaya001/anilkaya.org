import {
  INFO, NOT_BUILT, TITLE, BALANCING_DEFINITION, KEY_LINE, ZERO_LINE, PENDING_LINE, GROUPS, COLUMN_COPY, ROW_COPY, GROUP_ROWS, NET_ROW, CHECKS, SECTOR_HEADERS, SECTOR_SHORT, SECTOR_ORDER, HERO, STRIP, VIEWS, PAID, CHECKS_PENDING,
} from "./flows-sfc-copy.js";

export const LEDGER_DESCRIPTION = "A closed ledger of option premium in held windows: who paid, who received, and where each sector sits against its market-cap share.";

export const LEDGER_STYLES = Object.freeze(["/assets/css/flows-sfc.css"]);

export const LEDGER_SCRIPTS = Object.freeze(["/assets/js/flows-fresh.js", "/assets/js/flows-sfc.js"]);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const para = (list) => list.map((s) => `<p>${esc(s)}</p>`).join("");

const DASH = "—";

const GROUP_OF = Object.freeze(["held", "held", "held", "held", "noside", "noside", "noside", "noside", "outside", "outside"]);

const CELLS_OF = (i) => (i < 4 ? [0, 1] : i < 8 ? [2, 3] : i < 10 ? [4, 5] : [0, 1, 2, 3, 4, 5]);

function matrixSkeleton() {
  const col = (c) => COLUMN_COPY[c];
  const head = `<tr class="gr"><td aria-hidden="true"></td>${GROUPS.map((g) => `<th scope="colgroup" colspan="2" class="g-${g.id}" title="${esc(g.hover)}">${esc(g.label)}</th>`).join("")}</tr>` +
    `<tr><td class="corner" role="columnheader"><span class="visually-hidden">Entry</span></td>${COLUMN_COPY.map((c, k) => `<th scope="col" class="off" data-cg="${GROUPS[k >> 1].id}" title="${esc(c.hover)}"><b>${esc(c.label)}</b><i>${esc(c.sub)}</i></th>`).join("")}</tr>`;
  const rows = [];
  const flat = [...ROW_COPY.slice(0, 10).map((r, i) => ({ r, i, kind: "" })), { r: { ...NET_ROW, short: NET_ROW.label }, i: 10, kind: "net" }, { r: ROW_COPY[10], i: 11, kind: "bal" }];
  let armed = false;
  let group = null;
  for (const { r, i, kind } of flat) {
    if (r.group && r.group !== group) rows.push(`<tr class="sub" aria-hidden="true" data-gr="noside"><td title="${esc(GROUP_ROWS[r.group].hover)}">${esc(GROUP_ROWS[r.group].label)}</td>${COLUMN_COPY.map((c, k) => `<td data-cg="${GROUPS[k >> 1].id}"></td>`).join("")}</tr>`);
    group = r.group || null;
    const shown = CELLS_OF(i > 9 ? 10 : i);
    const cells = COLUMN_COPY.map((c, k) => {
      if (!shown.includes(k)) return `<td class="c b" aria-hidden="true" data-cg="${GROUPS[k >> 1].id}"></td>`;
      const tab = armed ? "-1" : "0";
      armed = true;
      return `<td class="c" data-s="pending" data-cg="${GROUPS[k >> 1].id}" data-x="${esc(PENDING_LINE)}" tabindex="${tab}" aria-label="${esc(r.label + ", " + col(k).label + " " + col(k).sub + ": waiting")}">${DASH}</td>`;
    }).join("");
    rows.push(`<tr class="${[kind, r.group ? "in" : ""].filter(Boolean).join(" ")}" data-i="${i}" data-gr="${i < 10 ? GROUP_OF[i] : "all"}"><th scope="row" title="${esc(r.hover)}">${esc(r.group ? r.short : r.label)}</th>${cells}</tr>`);
  }
  return `<table class="sf-t sf-lt" role="grid" aria-readonly="true" aria-busy="true" data-g="all"><caption class="visually-hidden">Premium ledger. A minus is premium paid and a plus is premium received.</caption><thead>${head}</thead><tbody>${rows.join("")}</tbody></table>`;
}

function sectorsSkeleton() {
  const head = SECTOR_HEADERS.map((h, i) => `<th scope="col" class="h-${h.id}${i ? " r" : ""}" title="${esc(h.hover)}">${esc(h.label)}${h.id === "tilt" ? "<small>&nbsp;</small>" : ""}</th>`).join("");
  const ids = ["taker", "calls", "puts", "noside", "outside"];
  const rows = SECTOR_ORDER.map((k) => `<tr data-k="${esc(k)}" data-pend="1"><th scope="row"><span class="sf-nm">${esc(SECTOR_SHORT[k] || k)}</span></th>${ids.map((id) => `<td class="n c-${id} a" data-s="absent">${DASH}</td>`).join("")}<td class="tl a">${DASH}</td><td class="n c-coverage a">${DASH}</td></tr>`).join("");
  const foot = `<tr class="tot"><th scope="row">Total</th>${ids.map((id) => `<td class="n c-${id} a">${DASH}</td>`).join("")}<td class="n c-tilt a">${DASH}</td><td class="n c-coverage"></td></tr>`;
  return `<table class="sf-t sf-st" data-skel="1" aria-busy="true" aria-labelledby="sfSideT"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody><tfoot>${foot}</tfoot></table>`;
}

function checksSkeleton() {
  return ["rows", "columns", "sides", "sectors", "tilt", "session", "stock"].map((id) => `<li class="sf-chk" data-id="${id}" data-state="pending" title="${esc(CHECKS[id].hover)}"><i aria-hidden="true">○</i><b>${esc(CHECKS[id].label)}</b><span>not read yet</span></li>`).join("");
}

const BEAM = Object.freeze({ h: 74, at: 26, w: 18, glow: 64, edge: 11, scale: 56 });

function beamSkeleton() {
  const y = BEAM.at, mid = y + BEAM.w / 2, top = mid - BEAM.glow / 2;
  const part = (id) => `<rect class="gl ${id}" x="0" y="${top}" width="0" height="${BEAM.glow}"/><rect class="bx ${id}" x="0" y="${y}" width="0" height="${BEAM.w}"/>`;
  const ticks = [0, 25, 50, 75, 100].map((p) => `<line class="sc" x1="${p}%" x2="${p}%" y1="${BEAM.scale - (p % 50 ? 3 : 5)}" y2="${BEAM.scale}"/><text class="sl" x="${p}%" y="${BEAM.scale + 14}" dx="${p === 0 ? 14 : p === 100 ? -14 : 0}" text-anchor="${p === 0 ? "start" : p === 100 ? "end" : "middle"}">${p}${p === 0 || p === 100 ? "%" : ""}</text>`).join("");
  return `<svg class="hr-bar" id="sfLeanBar" width="100%" height="${BEAM.h}" role="img" aria-label="${esc(HERO.lean.pending)}">${part("a")}${part("b")}<rect class="bx u" x="0" y="${y}" width="0" height="${BEAM.w}"/><line class="bk br" x1="0" x2="0" y1="${BEAM.edge}" y2="${BEAM.edge}"/><line class="bk bl" x1="0" x2="0" y1="${BEAM.edge}" y2="${y - 4}"/><line class="bk bh" x1="0" x2="0" y1="${BEAM.edge}" y2="${y - 4}"/><text class="bt lo" x="0" y="${BEAM.edge + 4}"></text><text class="bt hi" x="0" y="${BEAM.edge + 4}"></text><line class="sc" x1="0" x2="100%" y1="${BEAM.scale}" y2="${BEAM.scale}"/>${ticks}<line class="mid" x1="50%" x2="50%" y1="${y - 4}" y2="${BEAM.scale}"/><rect class="tk tg" x="0" y="${y - 3}" width="7" height="${BEAM.w + 6}"/><rect class="tk" x="0" y="${y - 3}" width="2" height="${BEAM.w + 6}"/></svg>`;
}

function heroSkeleton() {
  const fig = (id, label, hover) => `<li class="hr-f" data-id="${id}" title="${esc(hover)}"><span class="hr-fk">${esc(label)}</span><span class="hr-fv">${DASH}</span></li>`;
  const cell = (id, label) => `<div class="hc" data-id="${id}"><span class="hc-k">${esc(label)}</span><span class="hc-v"><i aria-hidden="true"></i><b>${DASH}</b></span><span class="hc-r">&nbsp;</span></div>`;
  return `<section class="sf-hero ui-card" id="sfHero" aria-labelledby="sfLeanT">
      <div class="hr-top">
        <div class="hr-say">
          <h2 class="visually-hidden" id="sfLeanT">${esc(HERO.lean.head + HERO.lean.tail)}</h2>
          <p class="hr-s" id="sfLeanV">${esc(HERO.lean.pending)}</p>
          <p class="hr-vd" id="sfLeanVerdict">&nbsp;</p>
        </div>
        <div class="hr-cells" id="sfCells">${cell("held", HERO.cells.held.label)}${cell("calls", HERO.cells.calls.label)}${cell("puts", HERO.cells.puts.label)}</div>
      </div>
      <ul class="hr-lg" id="sfLeanFig">${fig("ask", HERO.lean.ask, HERO.lean.askHover)}${fig("unknown", HERO.lean.unknown, HERO.lean.unknownHover)}${fig("bid", HERO.lean.bid, HERO.lean.bidHover)}</ul>
      ${beamSkeleton()}
    </section>`;
}

function stripSkeleton() {
  const chip = (c, word) => `<div class="sf-sc" data-s="pending" data-k="${c.id}"><i aria-hidden="true"></i><b>${esc(c.name)}</b><span class="sc-t">${esc(word)}</span></div>`;
  return `<div class="sf-strip" id="sfStrip" role="group" aria-label="${esc(STRIP.label)}">${chip(STRIP.windows, STRIP.windows.pending)}${chip(STRIP.held, STRIP.held.pending)}${chip(STRIP.tide, STRIP.tide.pending)}${chip(STRIP.poll, STRIP.poll.pending)}</div>`;
}

const stops = (kind, list) => list.map(([at, cls]) => `<stop class="${kind}-${cls}" offset="${at}"/>`).join("");

const defs = `<svg class="sf-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><pattern id="sfHatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="hx-bg" width="5" height="5"/><rect class="hx-ink" width="1" height="5"/></pattern>${["a", "b"].map((k) => `<linearGradient id="sfC${k}" x1="0" y1="0" x2="0" y2="1">${stops("c" + k, [[0, 0], [0.38, 1], [0.5, 2], [0.62, 1], [1, 0]])}</linearGradient><linearGradient id="sfG${k}" x1="0" y1="0" x2="0" y2="1">${stops("g" + k, [[0, 0], [0.32, 1], [0.5, 2], [0.68, 1], [1, 0]])}</linearGradient>`).join("")}</defs></svg>`;

export function ledgerBody(glyph, deferred = "", books = false) {
  const tab = (id, label, panels) => `<button type="button" role="tab" aria-selected="${(id === "ledger") === books}" tabindex="${(id === "ledger") === books ? 0 : -1}" aria-controls="${panels}" data-v="${id}">${esc(label)}</button>`;
  return `
  <p class="visually-hidden" id="sfStatus" role="status">Loading the ledger…</p>
  <div class="sf" id="sf" data-state="loading" data-view="${books ? "ledger" : "balance"}" data-names="1">
    ${defs}
    <div class="sf-title" data-fx-hero>
      <h1 id="fxTitle">${esc(TITLE)}</h1>
      <div class="sf-stamp" id="sfStamp"></div>
      <div class="sf-tabs" role="tablist" aria-label="${esc(VIEWS.label)}" id="sfTabs">${tab("balance", VIEWS.paid, "sfHero sfPaid sfNames")}${tab("ledger", VIEWS.books, "sfLedger sfSide sfRead")}</div>
      <div class="sf-seg" role="group" aria-label="Period" id="sfPeriod"><button type="button" data-p="intraday" aria-pressed="false">Intraday</button><button type="button" data-p="session" aria-pressed="false">Session</button></div>
      <button type="button" class="sf-ibtn lx-ib" id="sfInfoBtn" aria-label="How to read this page" aria-haspopup="dialog">${glyph("info")}</button>
    </div>
    <p class="sf-note ui-card" id="sfNote" hidden></p>
    ${heroSkeleton()}
    <div class="sf-ctl">
      <nav class="sf-crumbs" aria-label="Scope" id="sfCrumbs"></nav>
      <p class="sf-scope" id="sfScope"></p>
    </div>
    <div class="sf-stage" id="sfStage">
      <section class="sf-panel sf-paid ui-card" id="sfPaid" aria-labelledby="sfPaidT">
        <div class="sf-ph"><h2 id="sfPaidT">${esc(PAID.sectors)}</h2><span class="sf-cap" id="sfPaidCap" title="${esc(PAID.orderHover)}">${esc(PAID.order)}</span></div>
        <div class="sf-list" id="sfPaidList"></div>
        <div class="sf-fr"><p class="sf-foot" id="sfPaidNone"></p><button type="button" class="ui-more" id="sfPaidAll" data-list="paid" aria-haspopup="dialog" hidden></button></div>
      </section>
      <section class="sf-panel sf-names ui-card" id="sfNames" aria-labelledby="sfNamesT">
        <div class="sf-ph"><h2 id="sfNamesT">${esc(PAID.names)}</h2><span class="sf-cap" id="sfNamesCap"></span></div>
        <div class="sf-list" id="sfNamesList"></div>
        <div class="sf-fr"><p class="sf-foot"></p><button type="button" class="ui-more" id="sfNamesAll" data-list="names" aria-haspopup="dialog" hidden></button></div>
      </section>
      <section class="sf-panel sf-ledger ui-card" id="sfLedger" aria-label="Ledger">
        <div class="sf-ph"><h2>Ledger</h2><span class="sf-cap" id="sfCap"></span><div class="sf-seg sf-groups" role="group" aria-label="Columns" id="sfGroups">${GROUPS.map((g, i) => `<button type="button" data-g="${g.id}" aria-pressed="${i === 0}" title="${esc(g.label)}">${esc(g.short)}</button>`).join("")}</div></div>
        <p class="sf-key" id="sfKey">${esc(KEY_LINE)}</p>
        <div class="sf-mat" id="sfMatrix">${matrixSkeleton()}</div>
        <p class="sf-cell" id="sfCellLine" data-zero="${esc(ZERO_LINE)}">${esc(PENDING_LINE)}</p>
      </section>
      <section class="sf-panel sf-side ui-card" id="sfSide" aria-labelledby="sfSideT">
        <div class="sf-ph"><h2 id="sfSideT">Sectors</h2><span class="sf-cap" id="sfSideCap"></span>
          <div class="sf-seg" role="group" aria-label="View" id="sfView"><button type="button" data-w="table" aria-pressed="true" id="sfViewT">Sectors</button><button type="button" data-w="flow" aria-pressed="false">Flow</button></div>
        </div>
        <div class="sf-body" id="sfBody" data-kind="all">${sectorsSkeleton()}</div>
        <div class="sf-fr"><p class="sf-foot" id="sfFoot"></p><button type="button" class="ui-more" id="sfAll" aria-haspopup="dialog" hidden></button></div>
      </section>
      <section class="sf-panel sf-flowp ui-card" id="sfFlow" aria-labelledby="sfFlowT">
        <div class="sf-ph"><h2 id="sfFlowT">Flow</h2></div>
        <div class="sf-flowb" id="sfFlowBody"></div>
      </section>
      <section class="sf-panel sf-read ui-card" id="sfRead" aria-labelledby="sfReadT">
        <div class="sf-ph"><h2 id="sfReadT">Reading</h2></div>
        <div class="sf-readbox" id="sfReadBox"></div>
        <ul class="sf-proof" id="sfProof" aria-label="Checks"></ul>
      </section>
    </div>
    <footer class="sf-end">
      <div class="sf-checkrow">
        <button type="button" class="sf-checkline ui-more" id="sfCheckLine" aria-expanded="false" aria-controls="sfChecks">${esc(CHECKS_PENDING)}</button>
        <ul class="sf-checks" id="sfChecks" aria-label="Checks" hidden>${checksSkeleton()}</ul>
      </div>
      ${stripSkeleton()}
    </footer>
  </div>
  ${deferred}
  <dialog class="sf-dlg tl-dlg" id="sfInfoDlg" aria-labelledby="sfInfoT"><div class="dg"><h2 id="sfInfoT">How to read this page</h2>
    <div class="body">${para(INFO)}<p>${esc(BALANCING_DEFINITION)}</p><h3>Not built</h3>${para(NOT_BUILT)}</div>
    <div class="x"><button type="button" class="link" id="sfInfoX">Close</button></div></div></dialog>
  <dialog class="sf-dlg tl-dlg is-wide" id="sfAllDlg" aria-labelledby="sfAllT"><div class="dg"><h2 id="sfAllT" tabindex="-1"></h2>
    <div class="body sf-allbody" id="sfAllBody"></div>
    <div class="x"><button type="button" class="link" id="sfAllX">Close</button></div></div></dialog>
`;
}
