(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.fallPast) return;
  const { h, F } = UI;
  const DASH = "—";
  const TRT_MS = 108e5;
  const DAYS = Object.freeze(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
  const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const two = (n) => (n < 10 ? "0" : "") + n;
  const $ = (id) => document.getElementById(id);

  const holder = document.querySelector('i[data-defer="fall-past"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const ready = new Promise((ok) => {
    if (!href || document.querySelector('link[href="' + href + '"]')) { ok(); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: ok, onerror: ok }));
  });

  const clock = (ms, secs) => {
    if (!finite(ms) || ms <= 0) return DASH;
    const d = new Date(ms + TRT_MS);
    return two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + (secs ? ":" + two(d.getUTCSeconds()) : "");
  };
  const dayOf = (s) => {
    const m = DAY_RE.exec(typeof s === "string" ? s : "");
    return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  };
  const daySaid = (s) => {
    const d = dayOf(s);
    return d ? DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] : DASH;
  };
  const money = (cents) => (finite(cents) ? F.money(cents / 100) : DASH);
  const int = (v) => (finite(v) ? F.int(v) : DASH);
  const strike = (v) => {
    const k = F.strike(v);
    return k === DASH ? DASH : "$" + k;
  };
  const plural = (n, one, many) => int(n) + " " + (n === 1 ? one : many);

  const S = { days: null, sel: null, docs: new Map(), why: null, busy: null };

  function get(url) {
    return fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  }

  function msg(text, retry) {
    const p = h("p", { class: "wf-pmsg", role: "status" }, text);
    if (retry) p.append(" ", h("button", { type: "button", class: "link", onclick: retry }, "Retry"));
    return p;
  }

  function sessionList() {
    const ol = h("ol", { class: "wf-pdays", "aria-label": "Kept sessions" });
    S.days.forEach((d) => {
      const on = d.session === S.sel;
      const b = h("button", { type: "button", class: "wf-pday", "aria-current": on ? "true" : null, tabindex: on ? "0" : "-1", "data-day": d.session },
        h("b", null, daySaid(d.session)), h("span", null, d.n ? plural(d.n, "strong cluster", "strong clusters") : "No strong cluster"));
      b.addEventListener("click", () => pick(d.session));
      ol.append(h("li", null, b));
    });
    ol.addEventListener("keydown", (e) => {
      if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      const btns = [...ol.querySelectorAll(".wf-pday")];
      const at = btns.indexOf(document.activeElement);
      if (at < 0) return;
      e.preventDefault();
      const fwd = e.key === "ArrowDown" || e.key === "ArrowRight";
      const to = e.key === "Home" ? 0 : e.key === "End" ? btns.length - 1 : Math.max(0, Math.min(btns.length - 1, at + (fwd ? 1 : -1)));
      btns.forEach((b, i) => { b.tabIndex = i === to ? 0 : -1; });
      btns[to].focus();
    });
    return ol;
  }

  function clusterItem(c) {
    const name = c.t + " " + (c.r === "c" ? "calls" : "puts");
    const head = h("div", { class: "wf-pch" },
      h("b", { class: "wf-pct" }, name),
      h("span", { class: "wf-pce" }, F.day(c.e) + (finite(c.top) ? " · " + strike(c.top) : "")),
      h("span", { class: "wf-pcs", title: "Scored " + int(c.s) + " of 100 by the rule" }, int(c.s)));
    const figs = [
      plural(c.n, "print", "prints"),
      finite(c.ks) ? plural(c.ks, "strike", "strikes") : null,
      finite(c.ct) ? plural(c.ct, "contract", "contracts") : null,
      money(c.pc),
      finite(c.sw) && c.sw > 0 ? plural(c.sw, "sweep", "sweeps") : null,
      finite(c.z) && c.z >= 0.05 ? F.px(c.z, 1) + " typical moves out" : null,
      finite(c.ivg) && Math.abs(c.ivg) >= 0.05 ? F.signed(c.ivg, 1) + " pts vs 30-day IV" : null,
      "first " + clock(c.first) + ", strong " + clock(c.ss) + " TRT",
    ].filter(Boolean).join(" · ");
    const li = h("li", { class: "wf-pc" + (c.r === "c" ? " is-call" : " is-put") }, head, h("p", { class: "wf-pcf" }, figs));
    if (c.note && typeof c.note.text === "string" && c.note.text) {
      li.append(h("p", { class: "wf-pcn" }, h("span", { class: "wf-pcb" }, c.note.by === "model" ? "Neuron" : "Rule"), c.note.text));
    }
    return li;
  }

  function sessionView() {
    const doc = S.docs.get(S.sel);
    if (doc === undefined) return msg("Reading " + daySaid(S.sel) + "…");
    if (doc === null) return msg("This session could not be read.", () => { S.docs.delete(S.sel); pick(S.sel); });
    if (doc.status === "absent") return msg("The Waterfall kept no record of this session.");
    if (doc.status === "unavailable") return msg("This session's record could not be read.");
    const clusters = Array.isArray(doc.clusters) ? doc.clusters : [];
    const strong = doc.levels && doc.levels.strong;
    const flag = doc.levels && doc.levels.flag;
    const sum = [
      daySaid(doc.session),
      strong ? plural(strong.n, "strong cluster", "strong clusters") + ", " + money(strong.pc) : null,
      flag ? int(flag.n) + " flagged, " + money(flag.pc) : null,
      "kept " + clock(Date.parse(doc.writtenAt)) + " TRT",
    ].filter(Boolean).join(" · ");
    const box = h("div", { class: "wf-pview" }, h("p", { class: "wf-psum" }, sum));
    if (!clusters.length) box.append(msg("No cluster scored strong in this session."));
    else box.append(h("ol", { class: "wf-pcl", "aria-label": "Strong clusters of " + daySaid(doc.session) }, clusters.map(clusterItem)));
    if (finite(doc.cut) && doc.cut > 0) box.append(h("p", { class: "wf-pcut" }, plural(doc.cut, "weaker cluster was", "weaker clusters were") + " not kept."));
    return box;
  }

  function paint() {
    const body = $("wfPastB");
    const csv = $("wfPastCsv");
    if (!body) return;
    const doc = S.sel ? S.docs.get(S.sel) : null;
    if (csv) csv.disabled = !(doc && doc.status === "ok" && Array.isArray(doc.clusters) && doc.clusters.length);
    if (S.days === null) { body.replaceChildren(S.why ? msg("The kept sessions could not be read.", load) : msg("Reading the kept sessions…")); return; }
    if (!S.days.length) { body.replaceChildren(msg("No session is kept yet. The Waterfall keeps each session five minutes after its close.")); return; }
    const focusDay = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.day : null;
    body.replaceChildren(h("div", { class: "wf-pgrid" }, sessionList(), sessionView()));
    if (focusDay) {
      const back = body.querySelector('.wf-pday[data-day="' + focusDay + '"]');
      if (back) back.focus();
    }
  }

  function pick(day) {
    S.sel = day;
    if (!S.docs.has(day)) {
      S.busy = day;
      get("/api/flows/fall-day?d=" + encodeURIComponent(day)).then((doc) => { S.docs.set(day, doc); }, () => { S.docs.set(day, null); })
        .then(() => { if (S.busy === day) S.busy = null; paint(); });
    }
    paint();
  }

  function load() {
    S.why = null;
    S.days = null;
    paint();
    get("/api/flows/fall-days").then((body) => {
      S.days = body && Array.isArray(body.days) ? body.days.filter((d) => d && DAY_RE.test(d.session)) : [];
      if (S.days.length) pick(S.sel && S.days.some((d) => d.session === S.sel) ? S.sel : S.days[0].session);
      else paint();
    }, () => { S.why = "failed"; paint(); });
  }

  function exportCsv() {
    const doc = S.sel ? S.docs.get(S.sel) : null;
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
        { label: "Top strike", unit: "$", get: (c) => (finite(c.top) ? c.top : null) },
        { label: "Score", unit: "of 100", get: (c) => (finite(c.s) ? c.s : null) },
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
        { label: "Last print", unit: "TRT", get: (c) => (finite(c.last) ? clock(c.last, true) : null) },
        { label: "Note", get: (c) => (c.note && c.note.text ? c.note.text : null) },
        { label: "Note by", get: (c) => (c.note ? (c.note.by === "model" ? "Neuron" : "rule") : null) },
      ],
    });
  }

  let wired = false;
  function open() {
    const dlg = $("wfPastDlg");
    if (!dlg) return;
    if (!wired) {
      wired = true;
      $("wfPastX").addEventListener("click", () => dlg.close());
      $("wfPastCsv").addEventListener("click", exportCsv);
    }
    dlg.setAttribute("aria-busy", "true");
    ready.then(() => {
      dlg.removeAttribute("aria-busy");
      if (!dlg.open) dlg.showModal();
      if (S.days === null || S.why) load(); else paint();
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { fallPast: Object.freeze({ open }) }));
})();
