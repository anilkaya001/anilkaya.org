(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.fallPast) return;
  const { h, F } = UI, L = UI.lux || null;
  const TRT_MS = 108e5;
  const REC_MS = 10 * 60 * 1000;
  const HORIZONS = Object.freeze([[0, "By the close"], [1, "Next close"], [5, "Fifth close"]]);
  const BANDS = Object.freeze([["all", "All"], ["70", "70s"], ["80", "80s"], ["90", "90+"]]);
  const MEASURES = Object.freeze([["raw", "Raw"], ["beyond", "Beyond"]]);
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const two = (n) => (n < 10 ? "0" : "") + n;
  const int = (v) => (finite(v) ? F.int(v) : UI.DASH);
  const moves = (v) => (finite(v) ? F.signed(v, 2) + "\u00d7" : UI.DASH);
  const pct = (v) => (finite(v) ? F.pct(v, 0) : UI.DASH);
  const plural = (n, one, many) => int(n) + " " + (n === 1 ? one : many);
  const clock = (ms, secs) => {
    if (!finite(ms) || ms <= 0) return UI.DASH;
    const d = new Date(ms + TRT_MS);
    return two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + (secs ? ":" + two(d.getUTCSeconds()) : "");
  };

  const S = { rec: undefined, at: 0, why: "", band: 0, measure: null, again: false };
  const WHYS = Object.freeze({ 404: "It is closed for this account.", 503: "The store did not answer.", shape: "The answer was unreadable." });
  const whyOf = (e) => { const m = e && e.message; return WHYS[m] || (/^\d+$/.test(m) ? "HTTP " + m + "." : "No connection."); };

  function get(url) {
    return fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json().catch(() => Promise.reject(new Error("shape"))) : Promise.reject(new Error(String(r.status)))));
  }

  function msg(text, retry) {
    const p = h("p", { class: "wf-hint", role: "status" }, text);
    if (retry) p.append(" ", h("button", { type: "button", class: "ui-more", onclick: retry }, "Retry"));
    return p;
  }

  function csv(doc) {
    const out = window.FlowsUI;
    if (!doc || doc.status !== "ok" || !out || typeof out.exportCsv !== "function") return;
    const right = (r) => (r === "c" ? "call" : r === "p" ? "put" : null);
    out.exportCsv({
      name: "waterfall",
      asOf: doc.session,
      source: "the Waterfall's rule " + (doc.rule || "fall-v1") + " over the feed's option prints; times in TRT",
      rows: doc.clusters,
      cols: [
        { label: "Session", get: () => doc.session },
        { label: "Ticker", get: (c) => c.t },
        { label: "Right", get: (c) => right(c.r) },
        { label: "Expiry", get: (c) => c.e },
        { label: "Best print's strike", unit: "$", get: (c) => (finite(c.bk) && c.bk > 0 ? c.bk : null) },
        { label: "Score", unit: "of 100", get: (c) => (finite(c.s) ? c.s : null) },
        { label: "Best print's score", unit: "of 100", get: (c) => (finite(c.top) ? c.top : null) },
        { label: "Prints", get: (c) => (finite(c.n) ? c.n : null) },
        { label: "Strikes", get: (c) => (finite(c.ks) ? c.ks : null) },
        { label: "Contracts", get: (c) => (finite(c.ct) ? c.ct : null) },
        { label: "Premium", unit: "$", get: (c) => (finite(c.pc) ? c.pc / 100 : null) },
        { label: "Sweeps", get: (c) => (finite(c.sw) ? c.sw : null) },
        { label: "Best strike's distance", unit: "typical moves", get: (c) => (finite(c.z) ? c.z : null) },
        { label: "Best print's IV less 30-day IV", unit: "points", get: (c) => (finite(c.ivg) ? c.ivg : null) },
        { label: "30-day IV percentile", unit: "of 100", get: (c) => (finite(c.ivp) ? c.ivp : null) },
        { label: "First print", unit: "TRT", get: (c) => (finite(c.first) ? clock(c.first, true) : null) },
        { label: "Strong from", unit: "TRT", get: (c) => (finite(c.ss) ? clock(c.ss, true) : null) },
        { label: "Stock price when strong", unit: "$", get: (c) => (finite(c.ssp) ? c.ssp : null) },
        { label: "Flagged-way move by the close", unit: "typical moves", get: (c) => (c.out && finite(c.out[0]) ? c.out[0] : null) },
        { label: "Flagged-way move to the next close", unit: "typical moves", get: (c) => (c.out && finite(c.out[1]) ? c.out[1] : null) },
        { label: "Flagged-way move to the fifth close", unit: "typical moves", get: (c) => (c.out && finite(c.out[5]) ? c.out[5] : null) },
        { label: "Beyond the market by the close", unit: "typical moves", get: (c) => (c.outB && finite(c.outB[0]) ? c.outB[0] : null) },
        { label: "Beyond the market to the next close", unit: "typical moves", get: (c) => (c.outB && finite(c.outB[1]) ? c.outB[1] : null) },
        { label: "Beyond the market to the fifth close", unit: "typical moves", get: (c) => (c.outB && finite(c.outB[5]) ? c.outB[5] : null) },
        { label: "Last print", unit: "TRT", get: (c) => (finite(c.last) ? clock(c.last, true) : null) },
        { label: "Note", get: (c) => (c.note && c.note.text ? c.note.text : null) },
        { label: "Note by", get: (c) => (c.note ? (c.note.by === "model" ? "Neuron" : "rule") : null) },
      ],
    });
  }

  const range = (ci, f) => (Array.isArray(ci) ? f(ci[0]) + " to " + f(ci[1]) : null);
  const clear = (ci, at) => Array.isArray(ci) && (ci[0] > at || ci[1] < at);
  const measured = (body) => body.cells.some((c) => c && c.beyond && c.beyond.n > 0);

  function cellOf(body, k) {
    const cell = body.cells.find((x) => x.h === k && x.band === BANDS[S.band][0]) || null;
    return cell && MEASURES[S.measure][0] === "beyond" ? cell.beyond || null : cell;
  }

  function rows(body) {
    const t = h("div", { class: "wf-rt", role: "table", "aria-label": "What the stock did after each strong cluster" });
    t.append(h("div", { class: "wf-rr is-h", role: "row" }, ["Since strong", "Went the flagged way", "", "95% range", "Mean move", "Flags"].map((x) => h("span", { role: "columnheader" }, x))));
    for (const [k, label] of HORIZONS) {
      const c = cellOf(body, k), has = !!(c && c.n), hitR = has ? range(c.hitCi, pct) : null, meanR = has ? range(c.meanCi, moves) : null;
      const plot = h("span", { class: "wf-rp lx-plot", role: "cell", title: hitR ? "95% range " + hitR + ", by session" : "No range under two sessions" });
      t.append(h("div", { class: "wf-rr", role: "row", "data-h": String(k) },
        h("span", { role: "rowheader" }, label), plot,
        h("span", { class: "wf-rh" + (has && clear(c.hitCi, 0.5) ? " is-clear" : ""), role: "cell", title: hitR ? "95% range " + hitR : null }, has ? pct(c.hit) : UI.DASH),
        h("span", { class: "wf-rc", role: "cell" }, hitR || UI.DASH),
        h("span", { class: "wf-rm" + (has && clear(c.meanCi, 0) ? " is-clear" : ""), role: "cell", title: meanR ? "95% range " + meanR + " typical moves, by session" : "No range under two sessions" }, has ? moves(c.mean) : UI.DASH),
        h("span", { class: "wf-rn", role: "cell", title: has ? plural(c.g, "session", "sessions") : "No strong cluster measured yet" }, has ? int(c.n) : UI.DASH)));
      if (L) requestAnimationFrame(() => {
        if (!plot.isConnected) return;
        L.rule(plot, { lo: 0, hi: 1, v: has ? c.hit : null, band: has && Array.isArray(c.hitCi) ? c.hitCi : null, k: 0.7, tall: 12, ticks: 20, major: 10, refs: [{ v: 0.5, tall: 7 }], label: has ? pct(c.hit) + (hitR ? ", 95% range " + hitR : "") : "Not measured yet" });
      });
    }
    return t;
  }

  function said(body) {
    if (!body.sessions) return "Nothing is measured yet: each session is read from the closes after it.";
    return plural(body.sessions, "session", "sessions") + " to " + F.day(body.through) + "." + (body.sessions < body.minSessions ? " Under " + body.minSessions + " is a sketch, not a rate." : "");
  }

  const foot = (body) => h("p", { class: "wf-rs", title: MEASURES[S.measure][0] === "beyond" ? "Each move less its beta times the market fund's move" : "Not adjusted for the market's own move" }, said(body));

  function keep(host, had) {
    if (!had) return;
    const t = host.querySelector(".wf-hint .ui-more") || host.querySelector(".wf-hint") || host.querySelector("button");
    if (!t) return;
    if (!t.matches("button")) t.tabIndex = -1;
    t.focus({ preventScroll: true });
  }

  function paint(host, tools) {
    if (!host) return;
    const had = host.contains(document.activeElement);
    if (S.rec === undefined) { host.replaceChildren(msg("Reading the record.")); keep(host, had); return; }
    if (S.rec === null) { host.replaceChildren(msg("The record could not be read." + (S.why ? " " + S.why : "") + (S.again ? " Still failing." : ""), () => record(host, tools, true))); keep(host, had); return; }
    const body = S.rec;
    if (S.measure === null) S.measure = measured(body) ? 1 : 0;
    const table = rows(body), view = host.querySelector(".wf-rv");
    if (view) {
      view.querySelector(".wf-rt").replaceWith(table);
      view.querySelector(".wf-rs").replaceWith(foot(body));
      return;
    }
    const ms = UI.segmented("Measure", MEASURES.map(([, label]) => ({ label })), (i) => { S.measure = i; paint(host, tools); }, S.measure);
    const sw = UI.segmented("Score", BANDS.map(([, label]) => ({ label })), (i) => { S.band = i; paint(host, tools); }, S.band);
    ms.title = "Raw moves, or moves beyond the market's";
    sw.title = "Clusters by score";
    if (tools) tools.replaceChildren(ms, sw);
    host.replaceChildren(h("div", { class: "wf-rv" }, table, foot(body)));
    keep(host, had);
  }

  function record(host, tools, again) {
    if (S.rec && Date.now() - S.at < REC_MS) { paint(host, tools); return; }
    S.rec = undefined;
    S.again = again === true;
    paint(host, tools);
    get("/api/flows/fall-record").then((body) => {
      S.rec = body && Array.isArray(body.cells) && Number.isSafeInteger(body.sessions) ? body : null;
      S.at = Date.now();
      S.why = "";
    }, (e) => { S.rec = null; S.why = whyOf(e); }).then(() => paint(host, tools));
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { fallPast: Object.freeze({ record: (host, tools) => record(host, tools, false), csv }) }));
})();
