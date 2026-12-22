(() => {
  "use strict";

  const MINUS = "−", DASH = "—";
  const HALF = 100;
  const ARROW_MAX = 20;
  const ARROW_COMPACT = 9;
  const ARROW_MIN = 1.5;
  const GLYPH = { pass: "✓", fail: "✕", absent: "○" };
  const WORDS = {
    loading: "Loading the ledger…",
    retry: "Retry",
    failed: (clock) => "The record was unreadable at " + clock + ". No figures are shown rather than old ones.",
    view: { all: "Sectors", sector: "Names", name: "Windows" },
    drill: (label) => "Open " + label,
    summary: (n, pass, fail, absent) => n + " checks, " + pass + " pass" + (fail ? ", " + fail + " fail" : "") + (absent ? ", " + absent + " not run" : ""),
    scaleHead: (text, unit) => unit + ", ±" + text,
    namesHead: ["Name", "Win.", "Premium", "Calls", "Puts", "Cap share", "Tilt"],
    windowsHead: ["Window (TRT)", "Contract", "Premium", "Ask side", "Bid side"],
    total: "Total",
    totalAll: "Total, all rows",
    showAll: (n) => "Show all " + n,
    heldBand: "Held windows",
    unseen: ", not observed",
    sideBand: "Side unknown",
    outBand: "Outside held windows",
    buyers: "Buyers",
    sellers: "Sellers",
    noside: "held",
    outside: "outside",
    outsideWhy: "Outside held: ",
    held: "held",
    valve: "Ledger, scrollable",
    keyShort: "Minus (−) means paid. Plus (+) means received.",
    sideKey: "Plus (+): takers bought. The Ledger shows it as minus (−).",
    leanNone: "Waiting for the first held window.",
    by: { all: "by tilt, exposure against market-cap share", sector: "by premium", name: "by premium" },
    names: (n, shown) => (shown < n ? "largest " + shown + " of " + grouped(n) + " by premium" : grouped(n) + " names by premium"),
    none: (list) => "No held windows: " + list + ".",
    openSession: (label) => "Open the " + label,
    paidHead: { all: "Sector", sector: "Name", name: "Contract" },
    beamHead: "Paid, side unknown, received",
    beamShort: "Paid, received",
    beamSaid: "Each beam is all of that row's premium. Its thickness is the premium.",
    netHead: "Taker net",
    rangeHead: "Range",
    netSaid: "Premium paid less received, with its range for any split of the unknown.",
    tiltHead: "Tilt",
    tiltSaid: "Delta-dollars against the sector's market-cap share, with its band.",
    premiumHead: "Premium",
    windows: (n) => n + (n === 1 ? " window" : " windows"),
    range: (a, b) => a + " to " + b,
    known: "every side known",
    fails: (n, all) => n + " of " + all + " checks " + (n === 1 ? "fails." : "fail."),
    rowSaid: (r) => r.label + ": " + r.premium + " held, taker net " + r.net + ", range " + r.from + " to " + r.to,
    tickNote: "The tick assumes unknown premium splits the same way.",
    nameBand: "Names carry no determination band, so no verdict.",
    group: { held: "Held", noside: "Side unknown", outside: "Outside" },
    proof: { up: ["▲", "Sign holds for any split"], down: ["▼", "Sign holds for any split"], open: ["◇", "Sign undecided: side unknown is as large"], even: ["=", "Net is zero"] },
    strip: {
      held: (h, t) => (t === null ? h + " held, total not recorded" : t > h ? h + " of " + grouped(t) : h + " held"),
      tide: (at) => (at ? "as of " + at : "no sector tide"),
      windows: (at) => (at ? "as of " + at : "no window time"),
      unreadable: "not readable",
      notKept: "not available",
      quiet: "no held windows",
      pending: "not read yet",
      pollOk: (at) => at,
      pollLate: (at) => "late, " + at,
      pollNone: (at) => "no reply since " + at,
      pollPaused: (at) => "paused, " + at,
      pollOffline: (at) => "offline, last " + at,
      pollClosed: (at) => "closed, " + at,
    },
  };

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const grouped = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const esc = (s) => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const pad2 = (n) => String(n).padStart(2, "0");

  function tiltBar(c, w, scale, verdict) {
    const u = (v) => Math.max(-HALF, Math.min(HALF, (HALF * v) / scale));
    const lo = u(c - w);
    const hi = u(c + w);
    const mid = u(c);
    let fill = null;
    if (verdict === "above") fill = { x: 0, width: u(c - w) };
    else if (verdict === "below") fill = { x: u(c + w), width: -u(c + w) };
    return { lo, hi, mid, fill };
  }

  function nameBar(c, scale) {
    const m = Math.max(-HALF, Math.min(HALF, (HALF * c) / scale));
    return { x: Math.min(0, m), width: Math.abs(m), mid: m };
  }

  function beamOf(r, top, width, cap) {
    if (!(r.T > 0) || !(top > 0)) return null;
    const share = Math.min(1, r.T / top);
    return { a: width * r.lo, b: width * r.hi, half: width / 2, thick: Math.max(1.5, cap * share), k: 0.35 + 0.65 * Math.sqrt(share) };
  }

  function endOf(frac, low) {
    if (low) return frac < 0.06 ? { anchor: "start", dx: 6 } : { anchor: "end", dx: -6 };
    return frac > 0.94 ? { anchor: "end", dx: -6 } : { anchor: "start", dx: 6 };
  }

  function arrowWidths(cents, max, cap = ARROW_MAX) {
    return cents.map((c) => (max > 0 && c > 0 ? Math.max(ARROW_MIN, (cap * c) / max) : 0));
  }

  function nextCell(grid, r, c, key) {
    const rows = grid.length;
    if (!rows) return null;
    const cols = grid[0].length;
    if (key === "Home" || key === "End") {
      for (let k = key === "Home" ? 0 : cols - 1; k >= 0 && k < cols; k += key === "Home" ? 1 : -1) if (grid[r][k]) return [r, k];
      return null;
    }
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[key];
    if (!step) return null;
    let i = r + step[0], j = c + step[1];
    while (i >= 0 && i < rows && j >= 0 && j < cols) {
      if (grid[i][j]) return [i, j];
      i += step[0];
      j += step[1];
    }
    return null;
  }

  function parseHash(hash) {
    const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
    const period = p.get("period");
    return { scope: p.get("scope") || "all", period: period === "intraday" || period === "session" || period === "five" ? period : null, w: p.get("w") === "flow" ? "flow" : "table" };
  }

  function hashOf(scope, period, w) {
    const p = new URLSearchParams();
    if (scope && scope !== "all") p.set("scope", scope);
    if (period) p.set("period", period);
    if (w === "flow") p.set("w", "flow");
    const text = p.toString();
    return text ? "#" + text : "";
  }

  if (typeof document === "undefined") {
    globalThis.__LedgerTest = Object.freeze({ tiltBar, nameBar, beamOf, endOf, arrowWidths, nextCell, parseHash, hashOf, HALF, ARROW_MAX, ARROW_MIN });
    return;
  }

  const UI = window.FlowsUI;
  const root = document.getElementById("sf");
  if (!UI || !root) return;
  const $ = (id) => document.getElementById(id);
  const { h, s } = UI, K = UI.lux || null, TB = UI.luxTable || null;
  const small = () => matchMedia("(max-width:899px)").matches;
  const short = () => matchMedia("(max-width:899px) and (max-height:720px)").matches;
  const clockOf = (ms) => {
    const d = new Date(ms + 3 * 3600 * 1000);
    return pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes()) + " TRT";
  };

  const S = { scope: "all", period: null, w: "table", group: "held", tab: root.dataset.view === "ledger" ? "ledger" : "balance", data: null, seq: 0, beat: null, ff: null, recv: null, recvAt: 0, shownAt: Date.now(), cad: 60000, key: null, live: false, updated: null, cell: null };

  function readHash() {
    const h = parseHash(location.hash);
    S.scope = h.scope;
    S.period = h.period;
    S.w = h.w;
    if (/[#&]view=books(&|$)/.test(location.hash)) S.tab = "ledger";
  }

  function writeHash() {
    const next = hashOf(S.scope, S.period, S.w), q = new URLSearchParams(location.search);
    if (S.tab === "ledger") q.set("v", "books");
    else q.delete("v");
    const search = q.toString() ? "?" + q.toString() : "";
    if (next !== (location.hash || "") || search !== location.search) history.replaceState(null, "", location.pathname + search + next);
  }

  const say = (text) => { const el = $("sfStatus"); if (el.textContent !== text) el.textContent = text; };

  const put = (el, text) => {
    if (el.textContent === text) return false;
    el.textContent = text;
    return true;
  };

  const geo = (n, d = 2) => n.toFixed(d);

  const attr = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };

  const data = (el, key, value) => { if (el.dataset[key] !== value) el.dataset[key] = value; };

  const fits = new Map();

  let watch = null;

  function spills(el) {
    const cs = getComputedStyle(el);
    const room = el.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    const range = document.createRange();
    range.selectNodeContents(el);
    return room > 0 && range.getBoundingClientRect().width > room + 0.01;
  }

  function settle(el, fit) {
    let i = 0;
    el.classList.remove("vh");
    put(el, fit.steps[0]);
    while (i < fit.steps.length - 1 && spills(el)) put(el, fit.steps[++i]);
    if (fit.hide && spills(el)) el.classList.add("vh");
  }

  function fitText(el, steps, hide = false) {
    const list = steps.filter((s, i) => typeof s === "string" && s !== "" && steps.indexOf(s) === i);
    const fit = { steps: list.length ? list : [""], hide };
    if (watch && !fits.has(el)) watch.observe(el);
    fits.set(el, fit);
    settle(el, fit);
  }

  const refit = () => { for (const [el, fit] of fits) if (el.isConnected && el.dataset.on === undefined) settle(el, fit); };

  const capSteps = (text) => {
    const bare = String(text).replace(/\s*Hover for exact\.$/, "");
    const unit = bare.replace(/,\s*so totals foot\.$/, "");
    const steps = [text, bare, unit, unit.replace(/,\s*to\s+\S+$/, "")];
    return matchMedia("(hover: none)").matches ? steps.slice(1) : steps;
  };

  const firstSentence = (text) => String(text).replace(/(\.)\s.*$/, "$1");

  const footSteps = (text) => {
    const parts = String(text).split(" · ");
    const steps = [];
    for (let k = parts.length; k > 0; k--) steps.push(parts.slice(0, k).join(" · "));
    steps.push(firstSentence(steps[steps.length - 1]));
    return steps;
  };

  const cssVar = (el, name, value) => { if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value); };

  const setHidden = (el, on) => { if (el.hidden !== on) el.hidden = on; };

  const liveApi = () => {
    const api = window.FlowsUI && window.FlowsUI.ledgerLive;
    return api || null;
  };

  const html = (el, markup) => {
    if (el.__h === markup) return false;
    const api = S.live ? liveApi() : null;
    if (api) {
      if (api.morph(el, markup) < 0) return false;
    } else {
      el.innerHTML = markup;
    }
    el.__h = markup;
    return true;
  };

  let flashTimer = 0;
  const flashing = new Set();
  function flash(el) {
    el.classList.add("chg");
    flashing.add(el);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { for (const e of flashing) e.classList.remove("chg"); flashing.clear(); }, 2000);
  }

  function numTd(cell, id, proof) {
    const cls = "n c-" + id;
    if (!cell || cell.s === "blank") return '<td class="' + cls + '"></td>';
    if (cell.s === "absent") return '<td class="' + cls + ' a" data-s="absent" title="' + esc(cell.r) + '"><span aria-hidden="true">' + DASH + '</span><span class="visually-hidden">' + esc(cell.r) + "</span></td>";
    const pf = proof && WORDS.proof[proof] ? WORDS.proof[proof] : null;
    return '<td class="' + cls + '" data-s="' + cell.s + '"' + (pf ? ' data-proof="' + proof + '"' : "") + ' title="' + esc(cell.x + (pf ? " · " + pf[1] : id === "tilt" ? " · tilts sum to zero" : "")) + '">' + esc(cell.t) + (pf && proof !== "even" ? '<span class="pf" aria-hidden="true">' + pf[0] + '</span><span class="visually-hidden">, ' + esc(pf[1].toLowerCase()) + "</span>" : "") + "</td>";
  }

  const compact = () => small() || $("sfSide").clientWidth < 560;

  function setCell(td, cell, rowLabel, col, spoken) {
    if (cell.s === "blank") return false;
    const absent = cell.s === "absent";
    const text = absent ? DASH : cell.t;
    const x = absent ? cell.r : cell.x;
    const was = td.dataset.s;
    td.classList.toggle("a", absent);
    data(td, "s", cell.s);
    data(td, "x", x);
    data(td, "m", rowLabel + " · " + col.label + " " + col.sub);
    attr(td, "aria-label", (spoken || rowLabel) + ", " + col.label + " " + col.sub + (absent ? ": absent. " : ": ") + x);
    return put(td, text) && was !== undefined && was !== "pending";
  }

  function paintGroups() {
    const host = $("sfGroups");
    if (!host.firstElementChild) host.innerHTML = Object.keys(WORDS.group).map((id) => '<button type="button" data-g="' + id + '" aria-pressed="false">' + WORDS.group[id] + "</button>").join("");
    for (const b of host.children) attr(b, "aria-pressed", String(b.dataset.g === S.group));
  }

  function armGrid(table) {
    let armed = false;
    for (const td of table.querySelectorAll("tbody td.c")) {
      const on = !armed && !td.classList.contains("b") && td.getClientRects().length > 0;
      const want = on ? 0 : -1;
      if (td.tabIndex !== want) td.tabIndex = want;
      if (on) armed = true;
    }
  }

  function paintLedger(d, quiet) {
    const L = d.ledger;
    fitText($("sfCap"), capSteps(L.caption));
    fitText($("sfKey"), [L.keyLine, WORDS.keyShort]);
    const line = $("sfCellLine");
    const gone = L.rows.concat(L.net).flatMap((r) => r.cells).find((c) => c.s === "absent");
    const zero = gone ? WORDS.outsideWhy + gone.r + " " + L.zeroLine : L.zeroLine;
    data(line, "zero", zero);
    fits.set(line, { steps: [zero, firstSentence(zero)], hide: false });
    if (!line.dataset.on) settle(line, fits.get(line));
    paintGroups();
    const table = $("sfMatrix").querySelector("table.sf-lt");
    table.removeAttribute("aria-busy");
    data(table, "g", small() ? S.group : "all");
    const heads = table.querySelectorAll("thead tr:last-child th");
    L.columns.forEach((col, c) => {
      const th = heads[c];
      th.classList.toggle("off", !col.measured);
      attr(th, "title", col.hover);
      put(th.firstElementChild, col.label);
      put(th.lastElementChild, col.sub);
    });
    const body = L.rows.slice(0, 10).concat([{ ...L.net, always: true }, { ...L.rows[10], always: true }]);
    const trs = table.querySelectorAll("tbody tr:not(.sub)");
    body.forEach((row, i) => {
      const th = trs[i].firstElementChild;
      const say = row.id === "r11" ? row.label + WORDS.unseen : null;
      if (say) attr(th, "aria-label", say);
      put(th, row.group ? row.short : row.label);
      attr(th, "title", row.hover);
      const tds = trs[i].querySelectorAll("td");
      row.cells.forEach((cell, c) => { if (setCell(tds[c], cell, row.label, L.columns[c], say) && !quiet) flash(tds[c]); });
    });
    for (const sub of table.querySelectorAll("tr.sub td:first-child")) { attr(sub, "title", L.groupRows.side.hover); put(sub, L.groupRows.side.label); }
    if (S.cell && S.cell.isConnected && line.dataset.on && S.cell.dataset.m) put(line, S.cell.dataset.m + ": " + S.cell.dataset.x);
    armGrid(table);
  }

  function wireGrid(table) {
    const line = $("sfCellLine");
    const cells = () => [...table.querySelectorAll("tbody tr:not(.sub)")].filter((tr) => tr.getClientRects().length > 0).map((tr) => [...tr.querySelectorAll("td")]);
    const show = (td) => {
      if (!td) { S.cell = null; delete line.dataset.on; if (S.data && S.data.status === "ok") settle(line, fits.get(line) || { steps: [line.dataset.zero || ""], hide: false }); return; }
      S.cell = td;
      data(line, "on", "1");
      put(line, td.dataset.m + ": " + td.dataset.x);
    };
    const live = (td) => td && td.dataset.m && !td.classList.contains("b");
    table.addEventListener("pointerover", (e) => { const td = e.target.closest("td.c"); if (live(td)) show(td); });
    table.addEventListener("pointerleave", () => { if (!table.contains(document.activeElement)) show(null); });
    table.addEventListener("click", (e) => { const td = e.target.closest("td.c"); if (live(td)) show(td); });
    table.addEventListener("focusin", (e) => { const td = e.target.closest("td.c"); if (td) show(td); });
    table.addEventListener("focusout", (e) => { if (!table.contains(e.relatedTarget)) show(null); });
    table.addEventListener("keydown", (e) => {
      const td = e.target.closest("td.c");
      if (!td) return;
      const tds = cells();
      const grid = tds.map((row) => row.map((x) => !x.classList.contains("b")));
      const r = tds.findIndex((row) => row.includes(td));
      const c = tds[r].indexOf(td);
      const to = nextCell(grid, r, c, e.key);
      if (!to) return;
      e.preventDefault();
      td.tabIndex = -1;
      const next = tds[to[0]][to[1]];
      next.tabIndex = 0;
      next.focus();
    });
  }

  function barSvg(b, verdict) {
    const fill = b.fill ? '<rect class="sf-fo ' + (verdict === "above" ? "up" : "dn") + '" x="' + geo(b.fill.x) + '" y="4" width="' + geo(b.fill.width) + '" height="8"/>' : "";
    return '<svg class="sf-bar" viewBox="-' + HALF + ' 0 ' + 2 * HALF + ' 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + fill +
      '<rect class="sf-bd" x="' + geo(Math.min(b.lo, b.hi)) + '" y="3" width="' + geo(Math.abs(b.hi - b.lo)) + '" height="10"/><line class="sf-ax" x1="0" x2="0" y1="0" y2="16"/><line class="sf-tk" x1="' + geo(b.mid) + '" x2="' + geo(b.mid) + '" y1="1" y2="15"/></svg>';
  }

  function nameSvg(b) {
    return '<svg class="sf-bar" viewBox="-' + HALF + ' 0 ' + 2 * HALF + ' 16" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="sf-fo nt" x="' + geo(b.x) + '" y="4" width="' + geo(b.width) + '" height="8"/><line class="sf-ax" x1="0" x2="0" y1="0" y2="16"/></svg>';
  }

  function tiltTd(cell, scale) {
    if (!cell || cell.s === "absent") {
      const why = cell ? cell.r : "";
      return '<td class="tl a" data-s="absent" title="' + esc(why) + '"><span aria-hidden="true">' + DASH + '</span><span class="visually-hidden">' + esc(why) + "</span></td>";
    }
    if (scale && num(cell.tiltC) !== null && num(cell.bandC) !== null) {
      return '<td class="tl" data-v="' + esc(cell.verdict) + '" title="' + esc(cell.x) + '"><div class="tw">' + barSvg(tiltBar(cell.tiltC, cell.bandC, scale, cell.verdict), cell.verdict) + '<span class="tv">' + esc(cell.t) + '</span><span class="vd"><i aria-hidden="true">' + esc(cell.glyph) + '</i><em> ' + esc(cell.word) + "</em></span></div></td>";
    }
    if (scale && num(cell.tiltC) !== null) return '<td class="tl" data-v="name" title="' + esc(cell.x) + '"><div class="tw">' + nameSvg(nameBar(cell.tiltC, scale)) + '<span class="tv">' + esc(cell.t) + "</span></div></td>";
    return '<td class="tl a" title="' + esc(cell.x) + '">' + esc(cell.t) + "</td>";
  }

  const drillBtn = (scope, label, shown) => '<button type="button" class="sf-drill" data-scope="' + esc(scope) + '" aria-label="' + esc(WORDS.drill(shown && shown !== label ? shown + ", " + label : label)) + '">' + esc(shown || label) + "</button>";

  function sectorsHtml(T) {
    const scale = T.tiltScale ? T.tiltScale.cents : null;
    const head = T.headers.map((h, i) => '<th scope="col" class="h-' + h.id + (i ? " r" : "") + '" title="' + esc(h.hover) + '">' + esc(h.label) + (h.id === "tilt" && T.tiltScale ? "<small>" + esc(WORDS.scaleHead(T.tiltScale.text, T.tiltScale.unit)) + "</small>" : "") + "</th>").join("");
    const rows = T.rows.map((r) => '<tr data-k="' + esc(r.key) + '" data-n="' + r.windows + '"' + (r.windows ? ' data-scope="sector:' + esc(r.key) + '"' : "") + (r.selected ? ' aria-current="true"' : "") + '><th scope="row">' +
      (r.windows ? drillBtn("sector:" + r.key, r.label, compact() ? r.short : r.label) : '<span class="sf-nm">' + esc(compact() ? r.short : r.label) + "</span>") + "</th>" +
      numTd(r.taker, "taker", r.proof) + numTd(r.calls, "calls") + numTd(r.puts, "puts") + numTd(r.noside, "noside") + numTd(r.outside, "outside") + tiltTd(r.tilt, scale) + numTd(r.coverage, "coverage") + "</tr>").join("");
    const t = T.totals;
    const foot = '<tr class="tot"><th scope="row">' + WORDS.total + "</th>" + numTd(t.taker, "taker") + numTd(t.calls, "calls") + numTd(t.puts, "puts") + numTd(t.noside, "noside") + numTd(t.outside, "outside") + numTd(t.tilt, "tilt") + '<td class="n c-coverage"></td></tr>';
    return '<table class="sf-t sf-st" aria-labelledby="sfSideT"><thead><tr>' + head + "</tr></thead><tbody>" + rows + "</tbody><tfoot>" + foot + "</tfoot></table>";
  }

  function namesHtml(N) {
    const scale = N.tiltScale ? N.tiltScale.cents : null;
    const ids = ["name", "windows", "premium", "calls", "puts", "weight", "tilt"];
    const head = WORDS.namesHead.map((h, i) => '<th scope="col" class="h-' + ids[i] + (i ? " r" : "") + '"' + (ids[i] === "windows" ? ' title="Flagged windows"' : "") + ">" + esc(h) + (ids[i] === "premium" && N.unit ? "<small>" + esc(N.unit.scaleName) + "</small>" : "") + (ids[i] === "tilt" && N.tiltScale ? "<small>" + esc(WORDS.scaleHead(N.tiltScale.text, N.tiltScale.unit)) + "</small>" : "") + "</th>").join("");
    const rows = N.rows.map((r) => '<tr' + (r.ticker && r.windows ? ' data-scope="name:' + esc(r.ticker) + '"' : "") + '><th scope="row">' + (r.ticker && r.windows ? drillBtn("name:" + r.ticker, r.label) : '<span class="sf-nm">' + esc(r.label) + "</span>") + "</th>" +
      '<td class="n c-windows">' + (r.windows || "") + "</td>" + numTd(r.premium, "premium") + numTd(r.calls, "calls") + numTd(r.puts, "puts") + numTd(r.weight, "weight") + tiltTd(r.tilt, scale) + "</tr>").join("");
    const t = N.total;
    const foot = '<tr class="tot"><th scope="row">' + WORDS.total + '</th><td class="n c-windows">' + t.windows + "</td>" + numTd(t.premium, "premium") + numTd(t.calls, "calls") + numTd(t.puts, "puts") + '<td class="n c-weight"></td>' + numTd(t.tilt, "tilt") + "</tr>";
    return '<table class="sf-t sf-st sf-nt" aria-labelledby="sfSideT"><thead><tr>' + head + "</tr></thead><tbody>" + rows + "</tbody><tfoot>" + foot + "</tfoot></table>";
  }

  function windowsHtml(W) {
    const ids = ["time", "contract", "premium", "ask", "bid"];
    const head = WORDS.windowsHead.map((h, i) => '<th scope="col" class="h-' + ids[i] + (i > 1 ? " r" : "") + '">' + esc(h) + "</th>").join("");
    const rows = W.rows.map((r) => '<tr><th scope="row">' + esc(r.label) + '</th><td class="ct">' + esc(r.contract) + "</td>" + numTd(r.premium, "premium") + numTd(r.ask, "ask") + numTd(r.bid, "bid") + "</tr>").join("");
    return '<table class="sf-t sf-st sf-wt" aria-labelledby="sfSideT"><thead><tr>' + head + "</tr></thead><tbody>" + rows + "</tbody></table>";
  }

  function lane(a, width) {
    const dir = a.from === "TK" ? "r" : "l";
    return '<div class="fl-lane ' + dir + '" data-id="' + a.id + '" title="' + esc(a.exact) + '"><span class="fl-lab">' + esc(a.label) + " <b>" + esc(a.text) + '</b></span><span class="fl-ar" data-w="' + geo(width) + '"></span></div>';
  }

  const ends = (left, right) => '<span class="fl-ends">' + esc(left) + " left, " + esc(right) + " right</span>";

  function flowHtml(F) {
    const cents = [...F.arrows.map((a) => a.cents), F.noside.cents, F.outside.cents === null ? 0 : Math.abs(F.outside.cents)];
    const max = Math.max(0, ...cents);
    const w = arrowWidths(cents, max, short() ? ARROW_COMPACT : ARROW_MAX);
    const held = F.arrows.map((a, i) => lane(a, w[i])).join("");
    const side = '<div class="fl-lane r" data-id="noside" title="' + esc(F.noside.exact) + '"><span class="fl-lab">' + esc(F.noside.line) + '</span><span class="fl-ar" data-w="' + geo(w[4]) + '"></span></div>';
    const out = F.outside.s === "absent"
      ? '<div class="fl-lane gone" data-id="outside"><span class="fl-lab">' + esc(F.outside.line) + "</span></div>"
      : '<div class="fl-lane ' + (F.outside.cents >= 0 ? "r" : "l") + ' dashed" data-id="outside" title="' + esc(F.outside.exact) + '"><span class="fl-lab">' + esc(F.outside.line) + '</span><span class="fl-ar" data-w="' + geo(w[5]) + '"></span></div>';
    const node = (name, sub, cls) => '<div class="fl-node ' + cls + '"><b>' + esc(name) + "</b><i>" + esc(sub) + "</i></div>";
    return '<div class="sf-fl">' +
      '<section class="fl-band" data-b="held"><h3>' + WORDS.heldBand + ends(F.takers, F.providers) + '</h3><div class="fl-grid">' + node(F.takers, WORDS.held, "l") + '<div class="fl-lanes">' + held + "</div>" + node(F.providers, WORDS.held, "r") + '</div><p class="fl-net">' + esc(F.net.line) + "</p></section>" +
      '<section class="fl-band" data-b="side"><h3>' + WORDS.sideBand + ends(WORDS.buyers, WORDS.sellers) + '</h3><div class="fl-grid">' + node(WORDS.buyers, WORDS.noside, "l") + '<div class="fl-lanes">' + side + "</div>" + node(WORDS.sellers, WORDS.noside, "r") + "</div></section>" +
      '<section class="fl-band" data-b="out"><h3>' + WORDS.outBand + ends(F.takers, F.providers) + '</h3><div class="fl-grid">' + node(F.takers, WORDS.outside, "l") + '<div class="fl-lanes">' + out + "</div>" + node(F.providers, WORDS.outside, "r") + "</div></section></div>";
  }

  function snap(host) {
    const m = new Map();
    host.querySelectorAll("tbody tr").forEach((tr, r) => {
      const k = tr.dataset.k || tr.dataset.scope || r;
      tr.querySelectorAll("td").forEach((td, c) => m.set(k + "|" + c, td.textContent));
    });
    return m;
  }

  function paintSide(d, quiet) {
    const kind = d.scope.kind;
    const name = WORDS.view[kind];
    put($("sfSideT"), name);
    put($("sfViewT"), name);
    const tab = document.querySelector('#sfTabs [data-v="side"]');
    if (tab) put(tab, name);
    attr($("sfSide"), "aria-label", name);
    for (const b of $("sfView").querySelectorAll("button")) attr(b, "aria-pressed", String(b.dataset.w === S.w));
    const body = $("sfBody");
    let markup, cap, foot;
    const asFlow = S.w === "flow" && !WALL.matches;
    html($("sfFlowBody"), WALL.matches ? flowHtml(d.flow) : "");
    for (const el of $("sfFlowBody").querySelectorAll("[data-w]")) cssVar(el, "--w", el.dataset.w + "px");
    if (asFlow) { markup = flowHtml(d.flow); cap = ""; foot = ""; }
    else if (kind === "all") { markup = sectorsHtml(d.sectors); cap = d.sectors.caption; foot = d.tilt.status === "ok" ? d.tilt.footer : d.tilt.reason; }
    else if (kind === "sector") { markup = namesHtml(d.names); cap = d.names.caption; foot = d.names.footer || ""; }
    else { markup = windowsHtml(d.windows); cap = d.windows.caption; foot = ""; }
    S.compact = compact();
    const sideKey = (asFlow ? "flow" : kind) + "|" + d.scope.key;
    const before = !quiet && body.dataset.key === sideKey && !body.querySelector("[data-skel]") ? snap(body) : null;
    S.sideHtml = asFlow ? null : markup;
    data(body, "key", sideKey);
    const held = document.activeElement && body.contains(document.activeElement) && document.activeElement.classList.contains("sf-drill") ? document.activeElement.dataset.scope : null;
    if (html(body, markup)) {
      for (const el of body.querySelectorAll("[data-w]")) cssVar(el, "--w", el.dataset.w + "px");
      if (held !== null) { const back = [...body.querySelectorAll(".sf-drill")].find((b) => b.dataset.scope === held); if (back) back.focus({ preventScroll: true }); }
      if (before) {
        const now = snap(body);
        body.querySelectorAll("tbody tr").forEach((tr, r) => {
          const k = tr.dataset.k || tr.dataset.scope || r;
          tr.querySelectorAll("td").forEach((td, c) => { const was = before.get(k + "|" + c); if (was !== undefined && was !== now.get(k + "|" + c)) flash(td); });
        });
      }
    }
    const capList = cap ? capSteps(cap) : [""];
    fitText($("sfSideCap"), kind === "all" && !asFlow ? capList.map((s) => WORDS.sideKey + " " + s).concat(WORDS.sideKey, firstSentence(WORDS.sideKey), capList.slice(-1)) : capList);
    fitText($("sfFoot"), footSteps(foot), true);
    data(body, "kind", asFlow ? "flow" : kind);
    const sideTable = body.querySelector("table.sf-st");
    if (sideTable && sideTable.tBodies[0]) cssVar(body, "--n", String(sideTable.tBodies[0].rows.length));
    fit();
  }

  function fit() {
    const host = $("sfBody");
    const all = $("sfAll");
    const table = host.querySelector("table.sf-st");
    S.fitKey = null;
    if (!table || !table.tBodies[0] || host.clientHeight === 0 || small()) {
      if (table && table.tBodies[0]) for (const r of table.tBodies[0].rows) r.classList.remove("cut");
      setHidden(all, true);
      return;
    }
    put(all, WORDS.showAll(table.tBodies[0].rows.length));
    setHidden(all, false);
    const rows = [...table.tBodies[0].rows];
    const foot = table.tFoot && table.tFoot.rows[0];
    const label = (t) => { if (foot) put(foot.cells[0], t); };
    const show = (k) => { rows.forEach((r, i) => r.classList.toggle("cut", i >= k)); cssVar(host, "--n", String(k)); };
    const over = () => table.getBoundingClientRect().height > host.getBoundingClientRect().height + 0.01;
    show(rows.length);
    let k = rows.length;
    let tight = over();
    if (tight) {
      label(WORDS.totalAll);
      tight = over();
    }
    if (tight) {
      let lo = Math.min(3, rows.length);
      let hi = rows.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        show(mid);
        if (over()) hi = mid - 1; else lo = mid;
      }
      k = lo;
      show(k);
    }
    const cut = rows.length - k;
    label(cut ? WORDS.totalAll : WORDS.total);
    setHidden(all, cut === 0);
    S.fitKey = host.clientHeight + "x" + host.clientWidth;
  }

  function paintRead(d) {
    const line = (t, cls) => "<li" + (cls ? ' data-state="' + cls + '"' : "") + ">" + esc(t) + "</li>";
    html($("sfReadBox"), '<ul class="rd-l">' + d.reading.map((t) => line(t)).join("") + "</ul>" + '<div class="rd-m"><p title="' + esc(d.stock.memo.exact) + '">' + esc(d.stock.memo.text) + "</p><p>" + esc(d.stock.notBuilt) + "</p></div>");
    html($("sfProof"), d.checks.items.map((i) => line(GLYPH[i.state] + " " + i.text.replace(/^— · /, ""), i.state)).join(""));
  }

  function sayInto(el, text) {
    if (el.textContent === text) return;
    el.replaceChildren(...String(text).split(/((?:over |under )?\d[\d.]*(?:% )?(?: to (?:over |under )?\d[\d.]*)?%)/).filter(Boolean).map((t) => (/%$/.test(t) ? h("b", null, t) : t)));
  }

  function paintHero(d, quiet) {
    const L = d.hero.lean, bar = $("sfLeanBar"), lo = L.frac.lo, hi = L.frac.hi;
    sayInto($("sfLeanV"), L.bar || WORDS.leanNone);
    put($("sfLeanVerdict"), L.verdict.text);
    attr($("sfLeanVerdict"), "title", L.verdict.long);
    const pc = (f) => geo(100 * f, 3) + "%";
    const at = (cls, x, w) => { for (const r of bar.querySelectorAll("rect." + cls)) { attr(r, "x", x); attr(r, "width", w); } };
    at("a", "0%", pc(lo));
    at("u", pc(lo), pc(hi - lo));
    at("b", pc(hi), pc(1 - hi));
    const ln = (cls, x1, x2) => { const l = bar.querySelector("." + cls); attr(l, "x1", x1); attr(l, "x2", x2); };
    ln("br", pc(lo), pc(hi));
    ln("bl", pc(lo), pc(lo));
    ln("bh", pc(hi), pc(hi));
    const ends = (L.bounds || "").split("–");
    for (const [cls, frac, low, text] of [["lo", lo, true, ends.length === 2 ? ends[0] + "%" : ""], ["hi", hi, false, ends[ends.length - 1]]]) {
      const t = bar.querySelector("text." + cls), e = endOf(frac, low);
      attr(t, "x", pc(frac));
      attr(t, "dx", String(e.dx));
      attr(t, "text-anchor", e.anchor);
      put(t, text);
    }
    for (const tk of bar.querySelectorAll(".tk")) {
      tk.style.display = L.tick === null ? "none" : "";
      if (L.tick !== null) attr(tk, "x", pc(L.frac.share));
    }
    attr(bar, "aria-label", (L.bar || WORDS.leanNone) + " " + L.verdict.text + " " + L.tickLine + (L.tick === null ? "" : " " + WORDS.tickNote));
    data(bar, "s", "ok");
    cssVar($("sfLeanFig"), "--u", geo(100 * (lo + hi) / 2, 2));
    $("sfLeanFig").querySelectorAll(".hr-f").forEach((li, i) => {
      const p = L.parts[i];
      if (put(li.querySelector(".hr-fv"), p.text) && !quiet && li.dataset.s === "ok") flash(li);
      data(li, "s", "ok");
      attr(li.querySelector(".hr-fv"), "title", p.exact);
    });
    $("sfCells").querySelectorAll(".hc").forEach((el, i) => {
      const c = d.hero.cells[i];
      if (put(el.querySelector(".hc-v b"), c.text) && !quiet && el.dataset.s === "ok") flash(el);
      put(el.querySelector(".hc-v i"), c.glyph);
      fitText(el.querySelector(".hc-r"), [c.line1, c.line1.replace(/^Range /, "")], true);
      data(el, "s", "ok");
      data(el, "proof", c.proof || "");
      attr(el, "title", c.why ? c.exact + ". " + c.why : c.exact + ". " + c.line2);
    });
  }

  function ray(svg, x0, x1, y, w, side, k) {
    if (x1 - x0 < 0.4) return;
    const x = K.f1(x0), width = K.f1(x1 - x0), glow = w + 24;
    s("rect", { class: "lx-halo", x, width, y: K.f1(y - glow / 2), height: K.f1(glow), fill: "url(#sfG" + side + ")", opacity: K.f3(0.35 + 0.65 * k) }, svg);
    if (w >= 3) s("rect", { x, width, y: K.f1(y - w / 2), height: K.f1(w), fill: "url(#sfC" + side + ")" }, svg);
    else s("path", { d: "M" + x + " " + K.f1(y) + "h" + width, stroke: K.hot(side === "a" ? "ice" : "amber"), "stroke-width": K.f1(w), "stroke-opacity": K.f3(0.55 + 0.45 * k), fill: "none" }, svg);
  }

  function drawBeam(n, r, c, top, cap) {
    const g = beamOf(r, top, c.w, cap);
    TB.why(n, r.exact);
    TB.box(n, c.w, c.h, g ? [c.w, c.h, r.A, r.U, r.T, top, cap].join("|") : "none" + c.w, (svg) => {
      if (!g) return;
      const y = Math.round(c.h / 2);
      s("path", { class: "sf-half", d: "M" + (Math.round(g.half) + 0.5) + " 0V" + c.h }, svg);
      ray(svg, 0, g.a, y, g.thick, "a", g.k);
      ray(svg, g.b, c.w, y, g.thick, "b", g.k);
      if (g.b - g.a < 0.4) return;
      if (g.thick < 4) s("path", { class: "sf-dim", d: "M" + K.f1(g.a) + " " + (y + 0.5) + "H" + K.f1(g.b) }, svg);
      else s("rect", { class: "sf-unk", x: K.f1(g.a), y: K.f1(y - g.thick / 2), width: K.f1(g.b - g.a), height: K.f1(g.thick) }, svg);
    });
  }

  function twoLines(n, first, second, glyph = "") {
    if (!n.sfA) {
      n.sfG = h("i", { "aria-hidden": "true" });
      n.sfA = h("span");
      n.sfB = h("small");
      n.classList.add("sf-two");
      n.append(h("b", null, n.sfG, n.sfA), n.sfB);
    }
    put(n.sfG, glyph);
    TB.put(n.sfA, first);
    put(n.sfB, second);
  }

  const signOf = { up: "holds", down: "holds", even: "holds", open: "open" };
  const rangeOf = (r) => (r.U === 0 ? WORDS.known : WORDS.range(r.from, r.to));
  function netCell(n, r, two) {
    twoLines(n, r.net, two ? rangeOf(r) : "", r.proof === "even" ? "" : r.glyph);
    data(n, "sign", signOf[r.proof] || "open");
    TB.why(n, WORDS.range(r.from, r.to) + ". " + (WORDS.proof[r.proof] || WORDS.proof.open)[1]);
  }

  function tiltCell(n, r, c, scale) {
    const t = r.tilt;
    n.hidden = r.kind === "name";
    if (n.hidden) return;
    if (!n.sfT) { n.sfT = h("span", { class: "sf-tv" }); n.append(n.sfT); }
    TB.put(n.sfT, t ? t.text : null);
    TB.why(n, t ? t.exact : "No market-cap weight");
    data(n, "v", t ? t.verdict : "none");
    const w = Math.max(20, c.w - 74);
    TB.box(n, w, c.h, t && scale ? [w, c.h, t.c, t.band, scale].join("|") : "none" + w, (svg) => {
      const y = Math.round(c.h / 2) + 0.5, x = (v) => ((v + HALF) / (2 * HALF)) * (w - 1) + 0.5;
      s("path", { class: "lx-hair", d: "M" + (Math.round(x(0)) + 0.5) + " " + (y - 7) + "v14" }, svg);
      if (!t || !scale) return;
      const g = tiltBar(t.c, t.band, scale, t.verdict), tone = t.verdict === "above" ? "up" : t.verdict === "below" ? "down" : "flat";
      if (g.fill && g.fill.width > 0) s("rect", { x: K.f1(x(g.fill.x)), y: y - 3, width: K.f1(x(g.fill.x + g.fill.width) - x(g.fill.x)), height: 6, fill: K.hue(tone), "fill-opacity": 0.75 }, svg);
      s("path", { class: "sf-band", d: "M" + K.f1(x(g.lo)) + " " + y + "H" + K.f1(x(g.hi)) }, svg);
      s("path", { d: "M" + K.f1(x(g.mid)) + " " + (y - 5) + "v10", stroke: tone === "flat" ? K.hue("white") : K.hot(tone), "stroke-width": 1.8, fill: "none" }, svg);
    });
  }

  const LISTS = {};
  const P = { kind: "all", top: 0, scale: null, rows: [], names: [], flat: false };
  const listKey = (r) => r.kind + "|" + r.key;
  const net = (r) => r.A - r.B;
  const labelOf = (r, w) => (w < 152 && r.short ? r.short : r.label);
  const timesOf = (sub) => { const [a, b] = String(sub).split("–"); return !b || a === b ? a : a.replace(/ TRT$/, "") + "–" + b; };
  const contractOf = (label) => { const m = /^(\d{4})(-\d\d-\d\d) (.+)([CP])$/.exec(label); return m ? m[3] + (m[4] === "C" ? " call, " : " put, ") + UI.F.day(m[1] + m[2]) + " " + m[1] : label; };
  const subOf = (r) => r.premium + " · " + (r.kind === "window" ? timesOf(r.sub) : WORDS.windows(r.windows));

  const tradedName = TB ? TB.cell.name({ firm: true }) : null;
  function oneLine(n, r, c) {
    data(n, "in", r.kind === "name" && P.kind === "all" ? "1" : "0");
    if (r.kind === "name") { tradedName.f(n, r, c); return; }
    twoLines(n, r.kind === "window" ? contractOf(r.label) : r.label, r.kind === "window" ? timesOf(r.sub) : "");
  }

  const mainCols = (w) => [
    { k: "r", t: WORDS.paidHead[P.kind], l: true, lead: true, min: P.flat ? 190 : 132, w: P.flat ? "minmax(190px, 0.6fr)" : "minmax(132px, 0.5fr)", f: (n, r, c) => (P.flat ? oneLine(n, r, c) : twoLines(n, r.kind === "window" ? contractOf(r.label) : labelOf(r, c.w), subOf(r))) },
    P.flat ? { k: "p", t: WORDS.premiumHead, by: (r) => r.T, min: 68, w: "68px", f: (n, r) => TB.put(n, r.premium) } : null,
    { k: "b", t: WORDS.beamHead, said: WORDS.beamSaid, l: true, by: P.flat ? null : (r) => r.T, min: 60, w: "minmax(60px, 1.7fr)", f: (n, r, c) => drawBeam(n, r, { w: c.w, h: small() ? 26 : c.h }, P.top, small() ? 13 : Math.min(16, c.h - 14)) },
    { k: "n", t: WORDS.netHead, said: WORDS.netSaid, by: net, min: P.flat ? 84 : 136, w: P.flat ? "84px" : "136px", f: (n, r) => netCell(n, r, !P.flat) },
    P.flat ? { k: "g", t: WORDS.rangeHead, said: WORDS.netSaid, min: 140, w: "140px", f: (n, r) => TB.put(n, rangeOf(r)) } : null,
    P.kind === "all" && w > 640 ? { k: "tl", t: WORDS.tiltHead, said: WORDS.tiltSaid, by: (r) => (r.tilt ? r.tilt.c : null), min: 150, p: 2, w: "150px", f: (n, r, c) => tiltCell(n, r, c, P.scale) } : null,
  ].filter(Boolean);
  const slim = (w) => (w < 300 ? 40 : w < 420 ? 48 : 72);
  const nameCols = (w) => [
    TB.cell.name({ min: w < 300 ? 50 : 76, fr: 0.9, firm: w > 420, mark: w >= 300 }),
    { k: "p", t: WORDS.premiumHead, by: (r) => r.T, min: 60, w: "60px", f: (n, r) => TB.put(n, r.premium) },
    { k: "b", t: w < 420 ? WORDS.beamShort : WORDS.beamHead, said: WORDS.beamSaid, l: true, min: slim(w), w: "minmax(" + slim(w) + "px, 1.3fr)", f: (n, r, c) => drawBeam(n, r, c, P.topName, 9) },
    { k: "n", t: WORDS.netHead, said: WORDS.netSaid, by: net, min: 82, w: "82px", f: (n, r) => netCell(n, r, false) },
  ];
  const WALL = matchMedia("(min-width: 2000px) and (min-height: 1180px)");

  function treeOf(rows, names, each) {
    return rows.flatMap((r) => [r, ...names.filter((n) => n.sub === r.key).slice(0, each)]);
  }

  const scopeOf = (r) => (r.kind === "name" ? "name:" + r.key : r.kind === "window" ? null : "sector:" + r.key);

  function listOn(id, host, cols, more) {
    const held = LISTS[id];
    if (held) return held;
    const o = { label: id === "paid" ? WORDS.view.all : WORDS.view.sector, key: listKey, cols, sorts: true, said: WORDS.rowSaid, pick: (r) => { const to = scopeOf(r); if (to) go({ scope: to }); }, fit: (n, all) => { setHidden(more, n >= (LISTS[id].total || all)); put(more, WORDS.showAll(LISTS[id].total || all)); } };
    LISTS[id] = { o, host, total: 0 };
    LISTS[id].table = TB.table(host, o);
    return LISTS[id];
  }

  function setList(L, rows, most, fill) {
    const calm = small();
    L.total = rows.length;
    L.o.scroll = calm;
    L.o.fill = calm ? null : fill;
    if (calm) L.table.root.style.removeProperty("--lx-row");
    const was = L.host.matches(":hover") && L.table.rows.length ? new Map(L.table.rows.map((r, i) => [listKey(r), i])) : null;
    const order = was && rows.every((r) => was.has(listKey(r))) ? rows.slice().sort((a, b) => was.get(listKey(a)) - was.get(listKey(b))) : rows;
    L.table.set(calm ? order.slice(0, most) : order);
  }

  function paintPaid(d) {
    if (!TB || !K || !d.paid) return;
    const kind = d.scope.kind;
    P.kind = kind;
    P.top = d.paid.top;
    P.scale = d.paid.tiltScale || null;
    P.names = d.paid.names.map((r) => ({ ...r, t: r.key }));
    P.rows = d.paid.rows.map((r) => (r.kind === "name" ? { ...r, t: r.key } : r));
    P.topName = P.names.length ? P.names[0].T : 0;
    put($("sfPaidT"), WORDS.view[kind]);
    put($("sfPaidCap"), WORDS.by[small() ? "sector" : kind]);
    if (small() && kind === "all") P.rows = P.rows.slice().sort((a, b) => b.T - a.T);
    data(root, "names", P.names.length ? "1" : "0");
    put($("sfPaidNone"), d.paid.empty.length ? WORDS.none(d.paid.empty.join(", ")) : "");
    put($("sfNamesCap"), P.names.length ? WORDS.names(d.paid.of, P.names.length) : "");
    const tree = kind === "all" && WALL.matches && P.names.length > 0;
    P.flat = tree || (kind !== "all" && !small());
    setList(listOn("paid", $("sfPaidList"), mainCols, $("sfPaidAll")), tree ? treeOf(P.rows, P.names, 4) : P.rows, 24, P.flat ? [24, 34] : [32, 84]);
    if (P.names.length) setList(listOn("names", $("sfNamesList"), nameCols, $("sfNamesAll")), P.names, 12, [24, 30]);
  }

  function openList(id) {
    P.flat = id === "paid" && P.kind !== "all" && !small();
    const rows = id === "names" ? P.names : P.rows, body = $("sfAllBody"), host = h("div", { class: "tl-scroll sf-list" });
    put($("sfAllT"), id === "names" ? WORDS.view.sector : WORDS.view[P.kind]);
    body.replaceChildren(host);
    data(body, "kind", id);
    $("sfAllDlg").showModal();
    TB.table(host, { label: $("sfAllT").textContent, key: listKey, cols: id === "names" ? nameCols : mainCols, said: WORDS.rowSaid, sorts: true, scroll: true, pick: (r) => { const to = scopeOf(r); if (to) { $("sfAllDlg").close(); go({ scope: to }); } } }).set(rows);
    S.opener = id === "names" ? "sfNamesAll" : "sfPaidAll";
    $("sfAllT").focus();
  }

  function paintChecks(d) {
    const items = d.checks.items, host = $("sfChecks");
    for (const i of items) {
      const row = host.querySelector('[data-id="' + i.id + '"]');
      if (!row) continue;
      data(row, "state", i.state);
      attr(row, "title", i.hover);
      put(row.children[0], GLYPH[i.state]);
      put(row.children[1], i.label);
      put(row.children[2], i.text.replace(/^— · /, ""));
    }
    S.checks = items;
    S.head = d.checks.head;
    checkLine();
  }

  function valve() {
    const mat = $("sfMatrix");
    const over = mat.getClientRects().length > 0 && mat.scrollHeight > mat.clientHeight + 1;
    if (over) {
      attr(mat, "tabindex", "0");
      attr(mat, "role", "region");
      attr(mat, "aria-label", WORDS.valve);
    } else {
      mat.removeAttribute("tabindex");
      mat.removeAttribute("role");
      mat.removeAttribute("aria-label");
    }
  }

  function checkLine() {
    const items = S.checks || [], failing = items.find((i) => i.state === "fail"), count = (x) => items.filter((i) => i.state === x).length;
    const line = $("sfCheckLine");
    put(line, items.length ? (failing ? WORDS.fails(count("fail"), items.length) + " " + failing.text : WORDS.summary(items.length, count("pass"), count("fail"), count("absent"))) : "");
    data(line, "state", failing ? "fail" : "ok");
    if (S.head) attr(line, "title", S.head.hover);
    setHidden(line, items.length === 0);
    if (!items.length) openChecks(false);
  }

  function openChecks(on) {
    setHidden($("sfChecks"), !on);
    attr($("sfCheckLine"), "aria-expanded", String(on));
  }

  const stampSteps = (label) => {
    const steps = [label, label.replace(/^(Intraday · |Session of )/, "")];
    steps.push(steps[1].replace(/^provisional · /, "").replace(/ · complete$/, ""));
    return steps;
  };

  function paintHead(d) {
    const p = d.period;
    fitText($("sfStamp"), stampSteps(p.label || ""));
    for (const b of $("sfPeriod").querySelectorAll("button")) {
      const info = d.periods.find((x) => x.id === b.dataset.p);
      attr(b, "aria-pressed", String(b.dataset.p === p.id));
      attr(b, "aria-disabled", String(!(info && info.ok)));
      if (info && !info.ok && info.reason) attr(b, "title", info.reason); else b.removeAttribute("title");
    }
    const crumbs = d.scope && d.scope.crumbs ? d.scope.crumbs : [{ label: "All sectors", key: "all" }];
    html($("sfCrumbs"), crumbs.map((c, i) => (i === crumbs.length - 1 ? '<span aria-current="page">' + esc(c.label) + "</span>" : '<button type="button" data-scope="' + esc(c.key) + '">' + esc(c.label) + "</button>")).join('<i aria-hidden="true">›</i>'));
    put($("sfScope"), d.scope && d.scope.line ? d.scope.line : "");
  }

  function setNote(text, act) {
    const note = $("sfNote");
    note.hidden = !text;
    note.replaceChildren(text ? h("span", null, text) : "", ...(text && act ? [h("button", { type: "button", class: "ui-more", id: act.id }, act.text)] : []));
  }

  const clockSec = (ms) => {
    const d = new Date(ms + 3 * 3600 * 1000);
    return pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes()) + ":" + pad2(d.getUTCSeconds()) + " TRT";
  };

  const BEAT_DEADLINE_MS = 8000, STOP_MS = 300000;

  function chip(k, state, text) {
    const c = $("sfStrip").querySelector('[data-k="' + k + '"]');
    data(c, "s", state);
    fitText(c.querySelector(".sc-t"), [text, text.replace(/^as of /, ""), text.replace(/^as of /, "").replace(/ TRT$/, "")]);
  }

  let pollTimer = 0;

  const lateAfter = () => 2 * S.cad + BEAT_DEADLINE_MS;

  function noteRecv(serverMs) {
    const t = num(serverMs) !== null ? serverMs : Date.now();
    S.recv = S.recv === null ? t : Math.max(S.recv, t);
    S.recvAt = Date.now();
  }

  function polled(serverMs, cadenceMs) {
    noteRecv(serverMs);
    if (num(cadenceMs) !== null && cadenceMs > 0) S.cad = cadenceMs;
    paintPoll();
  }

  function paintPoll() {
    clearTimeout(pollTimer);
    if (S.recv === null) { chip("poll", "pending", WORDS.strip.pending); return; }
    const at = clockSec(S.recv);
    if (S.ff && S.ff.state === "closed") { chip("poll", "closed", WORDS.strip.pollClosed(at)); return; }
    if (document.hidden) { chip("poll", "held", WORDS.strip.pollPaused(at)); return; }
    if (navigator.onLine === false) { chip("poll", "unavailable", WORDS.strip.pollOffline(at)); return; }
    const age = Date.now() - Math.max(S.recvAt, S.shownAt);
    const late = lateAfter();
    if (age >= Math.max(STOP_MS, late)) { chip("poll", "unavailable", WORDS.strip.pollNone(at)); return; }
    if (age >= late) {
      chip("poll", "stale", WORDS.strip.pollLate(at));
      pollTimer = setTimeout(paintPoll, Math.max(STOP_MS, late) - age);
      return;
    }
    chip("poll", "fresh", WORDS.strip.pollOk(at));
    pollTimer = setTimeout(paintPoll, late - age);
  }

  function paintStrip() {
    const d = S.data;
    const st = S.ff ? S.ff.state : "fresh";
    if (!d || d.status !== "ok") {
      const bad = !d || d.status === "failed";
      const off = d && d.status === "unavailable";
      chip("windows", bad ? "unavailable" : off ? "withheld" : "quiet", bad ? WORDS.strip.unreadable : off ? WORDS.strip.notKept : WORDS.strip.quiet);
      chip("held", "withheld", DASH);
      chip("tide", "withheld", DASH);
    } else {
      chip("windows", st, WORDS.strip.windows(d.period.asOfText));
      const h = d.scope.held, t = d.scope.seen;
      chip("held", t === null ? "withheld" : t > h ? "partial" : "fresh", WORDS.strip.held(h, t));
      chip("tide", d.tide.at === null ? "withheld" : d.checks.failed.includes("session") ? "stale" : "fresh", WORDS.strip.tide(d.tide.at));
    }
    paintPoll();
  }

  function paint(d, live = false, first = false) {
    const key = d.scope && d.period ? d.scope.key + "|" + d.period.id : null;
    const quiet = S.key !== key || first;
    S.key = key;
    S.data = d;
    if (!live) noteRecv(d.serverNow);
    data(root, "state", d.status);
    if (d.status === "ok" && !S.painted) {
      S.painted = true;
      root.dataset.ent = "1";
      setTimeout(() => { delete root.dataset.ent; }, 400);
    }
    paintHead(d);
    if (d.status !== "ok") {
      S.checks = d.checks ? d.checks.items : [];
      checkLine();
      const other = d.periods.find((x) => x.id === "session" && x.ok && x.id !== d.period.id);
      setNote(d.why || "", other ? { id: "sfOther", text: WORDS.openSession(other.label.replace(/ · .*$/, "").replace(/^Session/, "session")) } : null);
      say(d.why || "");
      paintStrip();
      return;
    }
    setNote("");
    paintChecks(d);
    paintHero(d, quiet);
    paintPaid(d);
    paintLedger(d, quiet);
    paintSide(d, quiet);
    paintRead(d);
    paintStrip();
    valve();
    if (!live) say(d.scope.line);
  }

  function freshFrom(res, body) {
    const upd = Number(res.headers.get("X-Payload-Updated")) || null;
    if (upd) S.updated = upd;
    const f = typeof UI.freshFrom === "function" ? UI.freshFrom(res) : null;
    S.ff = f && f.state ? f : null;
    if (f && f.session) UI.freshness({ ...f.forFreshness(), updatedAt: upd, generatedAt: body && body.period ? body.period.asOf : undefined });
  }

  function load(o = {}) {
    const lv = liveApi();
    if (S.live && lv && lv.active(S.period)) {
      if (o.fresh) return lv.reload("changed").then(() => S.data);
      lv.repaint();
      return Promise.resolve(S.data);
    }
    const seq = ++S.seq;
    root.dataset.busy = "true";
    const q = new URLSearchParams();
    q.set("scope", S.scope);
    if (S.period) q.set("period", S.period);
    if (o.v) q.set("v", String(o.v));
    return fetch("/api/flows/ledger?" + q.toString(), { credentials: "same-origin", headers: { Accept: "application/json" } }).then((res) => {
      if (res.status === 401) { location.replace("/flows/"); return null; }
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json().then((body) => {
        if (!body || typeof body !== "object" || !Array.isArray(body.periods)) throw new Error("not a ledger");
        if (seq !== S.seq) return null;
        freshFrom(res, body);
        paint(body);
        return body;
      });
    }).catch(() => {
      if (seq !== S.seq) return null;
      root.dataset.state = "error";
      S.data = null;
      S.checks = [];
      checkLine();
      setNote(WORDS.failed(clockOf(Date.now())), { id: "sfRetry", text: WORDS.retry });
      say(WORDS.failed(clockOf(Date.now())));
      paintStrip();
      return null;
    }).then((v) => { if (seq === S.seq) root.dataset.busy = "false"; return v; });
  }

  function go(next) {
    if (Object.hasOwn(next, "scope")) S.scope = next.scope;
    if (Object.hasOwn(next, "period")) S.period = next.period;
    if (Object.hasOwn(next, "w")) S.w = next.w;
    writeHash();
    return load();
  }

  function setTab(tab) {
    S.tab = tab;
    root.dataset.view = tab;
    for (const b of $("sfTabs").querySelectorAll("button")) {
      attr(b, "aria-selected", String(b.dataset.v === tab));
      attr(b, "tabindex", b.dataset.v === tab ? "0" : "-1");
    }
    writeHash();
    refit();
    valve();
    if (S.data && S.data.status === "ok") fit();
    armGrid($("sfMatrix").querySelector("table.sf-lt"));
    for (const id of Object.keys(LISTS)) LISTS[id].table.ask();
  }

  root.addEventListener("click", (e) => {
    const t = e.target;
    const period = t.closest("#sfPeriod button");
    if (period) {
      if (period.getAttribute("aria-disabled") === "true") { setNote(period.title || ""); return; }
      setNote("");
      go({ period: period.dataset.p });
      return;
    }
    const scope = t.closest("[data-scope]");
    if (scope && root.contains(scope)) { go({ scope: scope.dataset.scope }); return; }
    const view = t.closest("#sfView button");
    if (view) { go({ w: view.dataset.w }); return; }
    const group = t.closest("#sfGroups button");
    if (group) {
      S.group = group.dataset.g;
      paintGroups();
      const table = $("sfMatrix").querySelector("table.sf-lt");
      table.dataset.g = small() ? S.group : "all";
      armGrid(table);
      return;
    }
    const tab = t.closest("#sfTabs button");
    if (tab) { setTab(tab.dataset.v); return; }
    if (t.closest("#sfRetry")) { load(); return; }
    if (t.closest("#sfOther")) { go({ period: "session" }); return; }
    const list = t.closest("[data-list]");
    if (list) { openList(list.dataset.list); return; }
    if (t.closest("#sfInfoBtn")) { $("sfInfoDlg").showModal(); return; }
    if (t.closest("#sfInfoX")) { $("sfInfoDlg").close(); return; }
    if (t.closest("#sfCheckLine")) openChecks($("sfChecks").hidden);
  });

  document.addEventListener("click", (e) => { if (!$("sfChecks").hidden && !e.target.closest(".sf-checkrow")) openChecks(false); });
  document.querySelector(".sf-checkrow").addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || $("sfChecks").hidden) return;
    e.stopPropagation();
    openChecks(false);
    $("sfCheckLine").focus();
  });

  $("sfInfoDlg").addEventListener("click", (e) => { if (e.target === $("sfInfoDlg")) $("sfInfoDlg").close(); });
  $("sfInfoX").addEventListener("click", () => $("sfInfoDlg").close());

  $("sfAll").addEventListener("click", () => {
    if (!S.sideHtml) return;
    S.opener = "sfAll";
    data($("sfAllBody"), "kind", "books");
    $("sfAllT").textContent = $("sfSideT").textContent;
    $("sfAllBody").innerHTML = S.sideHtml;
    for (const el of $("sfAllBody").querySelectorAll("[data-w]")) el.style.setProperty("--w", el.dataset.w + "px");
    $("sfAllDlg").showModal();
  });
  $("sfAllDlg").addEventListener("click", (e) => {
    if (e.target === $("sfAllDlg") || e.target.closest("#sfAllX")) { $("sfAllDlg").close(); return; }
    const scope = e.target.closest("[data-scope]");
    if (scope) { $("sfAllDlg").close(); go({ scope: scope.dataset.scope }); }
  });
  $("sfAllDlg").addEventListener("close", () => { const back = S.opener && $(S.opener); if (back && !back.hidden) back.focus(); });

  if (typeof ResizeObserver === "function") {
    let queued = false;
    watch = new ResizeObserver(() => {
      refit();
      valve();
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const host = $("sfBody");
        if (S.data && S.data.status === "ok" && S.compact !== compact()) { paintSide(S.data, true); return; }
        if (S.sideHtml && host.clientHeight + "x" + host.clientWidth !== S.fitKey) fit();
      });
    });
    watch.observe($("sfBody"));
    watch.observe($("sfMatrix"));
    for (const el of fits.keys()) watch.observe(el);
  }

  WALL.addEventListener("change", () => { if (S.data && S.data.status === "ok") { paintPaid(S.data); paintSide(S.data, true); } });

  if (document.fonts) {
    document.fonts.addEventListener("loadingdone", refit);
    document.fonts.ready.then(refit);
  }

  addEventListener("hashchange", () => {
    const before = hashOf(S.scope, S.period, S.w);
    readHash();
    if (hashOf(S.scope, S.period, S.w) !== before) load();
  });

  matchMedia("(max-width:899px)").addEventListener("change", () => {
    const table = $("sfMatrix").querySelector("table.sf-lt");
    table.dataset.g = small() ? S.group : "all";
    armGrid(table);
    if (S.data && S.data.status === "ok") { paintLedger(S.data, true); paintSide(S.data, true); paintPaid(S.data); }
  });

  wireGrid($("sfMatrix").querySelector("table.sf-lt"));

  $("sfTabs").addEventListener("keydown", (e) => {
    const tabs = [...$("sfTabs").querySelectorAll("button")];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const to = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i + tabs.length - 1) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(tabs[to].dataset.v);
    tabs[to].focus();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) S.shownAt = Date.now();
    paintPoll();
  });
  addEventListener("online", paintPoll);
  addEventListener("offline", paintPoll);

  const stamp = (body) => {
    const keys = body && body.keys ? body.keys : {};
    const v = Math.max(0, ...["alerts", "breadth", "flowalerts"].map((k) => (keys[k] && Number(keys[k].updatedAt)) || 0));
    return v > 0 ? v : null;
  };

  const bridge = {
    state: () => ({ scope: S.scope, period: S.period, w: S.w, group: S.group }),
    paint: (view, first) => { paint(view, true, first); },
    painted: () => S.data !== null && S.data.status === "ok",
    setLive: (on) => { S.live = on; },
    server: () => { S.live = false; return load(); },
    updated: () => S.updated,
    serverReadAt: () => {
      const at = S.data && S.data.period && S.data.period.asOf ? Date.parse(S.data.period.asOf) : NaN;
      return Number.isFinite(at) ? at : null;
    },
    say,
  };

  function goLive() {
    if (!document.querySelector('i[data-defer="ledger-live"]') || typeof UI.defer !== "function") return;
    UI.defer("ledger-live").then(() => {
      const api = liveApi();
      if (api) api.attach(bridge);
    });
  }

  readHash();
  setTab(S.tab);
  say(WORDS.loading);
  load().then((body) => {
    if (body && body.status === "ok") goLive();
    if (typeof UI.heartbeat !== "function") return;
    S.beat = UI.heartbeat({
      keys: ["alerts", "breadth"], nightly: ["flowalerts"], page: "ledger",
      onBeat: (b) => {
        polled(b && b.body ? b.body.serverNow : null, typeof UI.heartbeatInterval === "function" ? UI.heartbeatInterval(b && b.body && b.body.phase ? b.body.phase.phase : null, "ledger", false) : null);
        const api = liveApi();
        if (api) api.beat(b);
      },
      onChange: (changed, fresh, beat) => { S.updated = stamp(beat); load({ fresh: true, v: S.updated }); },
    });
    return body;
  });
})();
