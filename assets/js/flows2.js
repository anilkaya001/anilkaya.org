(() => {
  "use strict";
  const DASH = "—";
  const SVG = "http://www.w3.org/2000/svg";
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const sumOr = (a, b) => (num(a) === null || num(b) === null ? null : a + b);
  const tidePath = (points) => {
    const out = [];
    for (const p of Array.isArray(points) ? points : []) {
      const c = num(p && p.callPrem), q = num(p && p.putPrem), at = p && typeof p.t === "string" ? Date.parse(p.t) : NaN;
      if (c === null || q === null || !Number.isFinite(at)) continue;
      out.push({ at, v: c - q });
    }
    return out.sort((a, b) => a.at - b.at);
  };
  const topAlerts = (rows, n) => (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.t === "string" && num(r.prem) !== null && r.prem > 0).slice().sort((a, b) => b.prem - a.prem).slice(0, n);
  const sectorRows = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.sector === "string" && r.status === "ok" && num(r.net) !== null).slice().sort((a, b) => b.net - a.net);
  const nextEvents = (rows, n) => (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.t === "string" && /^\d{4}-\d{2}-\d{2}$/.test(String(r.d))).slice().sort((a, b) => (a.d === b.d ? (a.t < b.t ? -1 : 1) : a.d < b.d ? -1 : 1)).slice(0, n);

  const F = window.FlowsUI.F;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const sv = (tag, attrs, text) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
  const money = (v, signed) => (num(v) === null ? DASH : F.money(v, Boolean(signed)));
  const pct = (v, dp, signed) => (num(v) === null ? DASH : F.pct(v, dp, Boolean(signed)));
  const nm = (v) => (num(v) === null ? DASH : v);
  const tone = (v) => (num(v) === null || v === 0 ? "" : v > 0 ? " f2-up" : " f2-down");
  const SIDE_SAID = { ask: "Ask side", bid: "Bid side", mixed: "Mixed", thin: "Few sided" };
  const sideOf = (r) => SIDE_SAID[F.askShare([r]).side] || "Unsided";
  const tickerHref = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);

  const state = { done: 0, bad: new Set() };
  const PANES = {};

  function say(host, text, retry) {
    host.replaceChildren();
    const box = el("div", "f2-empty");
    box.append(el("span", "", text));
    if (retry) { const b = el("button", "f2-retry", "Retry"); b.type = "button"; b.addEventListener("click", retry); box.append(b); }
    host.append(box);
  }

  async function read(path) {
    const res = await fetch(path, { credentials: "same-origin" });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }

  function pane(ids, path, draw) {
    const hosts = ids.map((id) => $("f2" + id));
    const run = async () => {
      hosts.forEach((h) => say(h, "Loading…"));
      let body;
      try { body = await read(path); state.bad.delete(path); } catch { state.bad.add(path); hosts.forEach((h) => say(h, "This could not be read. Try again.", run)); settle(); return; }
      if (!body || body.status === "pending") hosts.forEach((h) => say(h, "Not published yet for this session."));
      else draw(body, hosts);
      fit();
      settle();
    };
    PANES[path] = run;
    return run();
  }

  const report = () => { if (!$("f2").dataset.ready) return; $("f2Status").textContent = state.bad.size ? "The session is shown; some panels could not be read." : "The session is shown."; };

  function settle() {
    state.done++;
    if (state.done >= Object.keys(PANES).length) {
      $("f2").dataset.ready = "1";
      report();
    }
  }

  function fit() {
    for (const s of document.querySelectorAll("#f2 .f2-ps")) s.title = s.textContent;
    for (const box of document.querySelectorAll("#f2 .f2-rows")) {
      const rows = [...box.children];
      box.hidden = false;
      rows.forEach((r) => { r.hidden = false; });
      const more = box.parentElement.querySelector(":scope > .f2-more");
      if (more) more.remove();
      if (box.offsetParent === null) continue;
      const head = rows[0] && rows[0].classList.contains("f2-rh") ? 1 : 0;
      const all = Number(box.dataset.of) || rows.length - head;
      let shown = rows.length;
      while (shown > 1 && box.scrollHeight > box.clientHeight + 1) rows[--shown].hidden = true;
      if (head && shown <= head) { box.hidden = true; box.after(el("div", "f2-note f2-more", "Showing 0 of " + all)); continue; }
      if (shown < rows.length || all > shown - head) {
        const note = el("div", "f2-note f2-more", `Showing ${shown - head} of ${all}`);
        box.after(note);
        while (shown > 1 && box.scrollHeight > box.clientHeight + 1) { rows[--shown].hidden = true; note.textContent = `Showing ${shown - head} of ${all}`; }
        if (head && shown <= head) { box.hidden = true; note.textContent = "Showing 0 of " + all; }
      }
    }
  }
  let fitRaf = 0;
  const refit = () => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(fit); };

  const stat = (k, v, cls) => { const d = el("div"); d.append(el("dt", "", k), el("dd", cls || "", v)); return d; };

  function drawMarket(m, [hero, vol]) {
    const s = m.session || {};
    const st = s.stocks || {}, fu = s.funds || null;
    const calls = fu ? sumOr(st.calls, fu.calls) : num(st.calls), puts = fu ? sumOr(st.puts, fu.puts) : num(st.puts);
    hero.replaceChildren();
    hero.append(el("div", "f2-hero", money(s.total)));
    const dl = el("dl", "f2-stats");
    dl.append(stat("Calls, gross", money(calls)), stat("Puts, gross", money(puts)),
      stat("Net by name", money(m.premium && m.premium.net, true), tone(m.premium && m.premium.net).trim()),
      stat("Leaning up / down", m.breadth && num(m.breadth.bull) !== null && num(m.breadth.bear) !== null ? m.breadth.bull + " / " + m.breadth.bear : DASH),
      stat("Put to call, premium", m.pcr && num(m.pcr.premium) !== null ? F.px(m.pcr.premium, 2) : DASH));
    hero.append(dl);
    hero.append(el("div", "f2-note", fu ? `Gross: ${nm(st.n)} names, ${nm(fu.n)} of ${nm(fu.of)} funds and index options. Net: ${nm(m.premium && m.premium.priced)} names only.` : `${num(st.n) === null ? DASH : st.n} screened names; funds not read`));
    if (typeof m.sessionDate === "string") { const b = document.createElement("b"); b.textContent = F.day(m.sessionDate); $("f2Stamp").replaceChildren("Session ", b, m.generatedAt ? " · written " + (F.stamp(m.generatedAt) || DASH) : ""); }
    VOL.market = m.vol || {};
    paintVol(vol);
  }

  const VOL = { market: null, regime: null };
  const SHAPE_SAID = { contango: "Rising", backwardation: "Inverted", flat: "Flat" };
  function paintVol(host) {
    if (!host || !VOL.market) return;
    const v = VOL.market;
    host.replaceChildren();
    const top = el("div", "f2-vtop");
    const a = el("div", "f2-big", pct(v.iv30dMedian, 1)); a.append(el("small", "", "median 30-day implied"));
    const b = el("div", "f2-big", pct(v.ivRankMedian, 0)); b.append(el("small", "", "median IV rank"));
    top.append(a, b);
    host.append(top);
    const r = VOL.regime;
    const by = r && r.volCurve && r.volCurve.byIndex ? r.volCurve.byIndex : null;
    const rows = by ? ["SPY", "QQQ", "IWM"].filter((k) => by[k] && by[k].status === "ok" && Array.isArray(by[k].iv) && Array.isArray(by[k].tenors)) : [];
    if (rows.length) {
      const box = el("div", "f2-rows");
      const head = el("div", "f2-row c4v f2-rh");
      head.append(el("span", "", "Index"), el("span", "n", "IV 30d"), el("span", "n", "RV 21d"), el("span", "n", "Term"));
      box.append(head);
      for (const k of rows) {
        const x = by[k], i = x.tenors.indexOf(30);
        const row = el("div", "f2-row c4v");
        const name = el("b", "", k);
        row.append(name, el("span", "n", pct(i < 0 ? null : x.iv[i], 1)), el("span", "n", pct(x.rv20, 1)), el("span", "n m", SHAPE_SAID[x.shape] || DASH));
        box.append(row);
      }
      host.append(box);
    }
    const ic = r && r.impliedCorrelation && r.impliedCorrelation.byIndex ? r.impliedCorrelation.byIndex : {};
    const rho = ["SPY", "QQQ"].filter((k) => ic[k] && ic[k].status === "ok" && num(ic[k].rho) !== null).map((k) => `${k} ${F.px(ic[k].rho, 2)}`);
    const quoted = num(v.iv30dQuoted) === null ? DASH + " names quoted" : `${v.iv30dQuoted} names quoted`;
    host.append(el("div", "f2-note", rho.length ? `Implied correlation ${rho.join(" · ")}` : quoted));
  }

  function drawTide(p, [host]) {
    const t = p.tide;
    if (!t || t.status !== "ok") return say(host, "The tide was not published for this session.");
    const pts = tidePath(t.points);
    if (pts.length < 2) return say(host, "Too few readings to draw the tide.");
    host.replaceChildren();
    const last = pts[pts.length - 1];
    const head = el("div", "f2-big" + tone(last.v), money(last.v, true)); head.append(el("small", "", "net, through " + F.time(last.at)));
    const plot = el("div", "f2-plot");
    host.append(head, plot);
    const draw = () => {
      plot.replaceChildren();
      const W = plot.clientWidth, H = plot.clientHeight;
      if (W < 60 || H < 40) return;
      const lo = Math.min(0, ...pts.map((q) => q.v)), hi = Math.max(0, ...pts.map((q) => q.v));
      const span = hi - lo || 1, t0 = pts[0].at, t1 = last.at;
      const X = (at) => 48 + ((at - t0) / (t1 - t0)) * (W - 50), Y = (v) => 6 + ((hi - v) / span) * (H - 24);
      const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Net premium through the session, ending at ${money(last.v, true)}` });
      svg.append(sv("line", { class: "f2-zero", x1: 46, x2: W, y1: Y(0), y2: Y(0) }));
      for (const v of new Set([hi, lo, 0])) if (v === 0 || Math.abs(Y(v) - Y(0)) >= 12) svg.append(sv("text", { class: "f2-tick", x: 0, y: Y(v) + 4 }, v === 0 ? "0" : money(v, false)));
      svg.append(sv("polyline", { class: "f2-line", points: pts.map((q) => Math.round(X(q.at) * 10) / 10 + "," + Math.round(Y(q.v) * 10) / 10).join(" ") }));
      svg.append(sv("text", { class: "f2-tick", x: 2, y: H - 2 }, F.time(t0)), sv("text", { class: "f2-tick", x: W - 2, y: H - 2, "text-anchor": "end" }, F.time(t1)));
      plot.append(svg);
    };
    draw();
    new ResizeObserver(draw).observe(plot);
  }

  function drawSectors(r, [host]) {
    VOL.regime = r;
    paintVol($("f2vol"));
    const rows = r.sectors && r.sectors.status === "ok" ? sectorRows(r.sectors.rows) : [];
    if (!rows.length) return say(host, "Sector premium was not published for this session.");
    const max = Math.max(...rows.map((x) => Math.abs(x.net))) || 1;
    const box = el("div", "f2-rows");
    for (const x of rows) {
      const row = el("div", "f2-row c3");
      const bar = el("div", "f2-bar"), fill = el("i", x.net >= 0 ? "u" : "d");
      fill.style.width = Math.round((Math.abs(x.net) / max) * 500) / 10 + "%";
      bar.append(fill);
      row.append(el("span", "", x.sector), bar, el("span", "n" + tone(x.net), money(x.net, true)));
      box.append(row);
    }
    host.replaceChildren(box);
  }

  function drawAlerts(a, [host]) {
    const rows = topAlerts(a.rows, 7);
    if (!rows.length) return say(host, "No alert has been published for this session.");
    const box = el("div", "f2-rows");
    for (const r of rows) {
      const row = el("a", "f2-row c4");
      row.href = tickerHref(r.t);
      const what = (r.cp === "C" ? "Call" : r.cp === "P" ? "Put" : "Option") + (num(r.k) !== null ? " " + F.strike(r.k) : "") + (typeof r.exp === "string" ? " · " + F.day(r.exp) : "");
      row.append(el("b", "", r.t), el("span", "m", what), el("span", "m", sideOf(r)), el("span", "n", money(r.prem)));
      box.append(row);
    }
    host.replaceChildren(box);
  }

  function drawMovers(m, [host]) {
    const side = (title, rows) => {
      const d = el("div"); d.append(el("h3", "", title));
      const box = el("div", "f2-rows");
      for (const r of (Array.isArray(rows) ? rows : []).filter((x) => x && typeof x.t === "string" && num(x.chg) !== null).slice(0, 5)) {
        const row = el("a", "f2-row c2"); row.href = tickerHref(r.t);
        row.append(el("b", "", r.t), el("span", "n" + tone(r.chg), pct(r.chg, 1, true)));
        box.append(row);
      }
      if (!box.childElementCount) box.append(el("div", "f2-row c2 m", DASH + " none ranked"));
      d.append(box);
      return d;
    };
    const two = el("div", "f2-two");
    two.append(side("Risers", m.risers), side("Fallers", m.fallers));
    host.replaceChildren(two);
  }

  function drawText(rows, host, empty) {
    if (!rows.length) return say(host, empty);
    const box = el("div", "f2-rows");
    for (const r of rows) { const row = el("div", "f2-row txt"); row.append(el("span", "", r)); box.append(row); }
    host.replaceChildren(box);
  }

  const DIR_SAID = { bull: ["Bullish", " f2-up"], bear: ["Bearish", " f2-down"], neutral: ["Neutral", ""] };
  function drawIdeas(body, [host]) {
    const all = (body.status === "ok" && Array.isArray(body.rows) ? body.rows : [])
      .filter((r) => r && typeof r.t === "string" && typeof r.structure === "string")
      .map((r, i) => ({ r, i })).sort((a, b) => (num(b.r.grade) ?? -1) - (num(a.r.grade) ?? -1) || a.i - b.i).map((x) => x.r), rows = all.slice(0, 8);
    if (!rows.length) return say(host, "The engine cleared no structure for this session.");
    const box = el("div", "f2-rows");
    box.dataset.of = all.length;
    for (const r of rows) {
      const row = el("a", "f2-row c4i");
      row.href = tickerHref(r.t);
      const d = DIR_SAID[r.dir] || [DASH, ""];
      row.append(el("b", "", r.t), el("span", "", r.structure), el("span", "m" + d[1], d[0]), el("span", "n m", num(r.grade) === null ? DASH : "Grade " + r.grade));
      box.append(row);
    }
    host.replaceChildren(box);
  }

  const NEWS_TABS = { ideas: ["Ideas", "Best grade first, then by name"], news: ["News", "Latest headlines"] };
  $("f2newsS").textContent = NEWS_TABS.ideas[1];
  for (const b of $("f2NewsTabs").querySelectorAll("button")) b.addEventListener("click", () => {
    const p = b.dataset.p;
    for (const x of $("f2NewsTabs").querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
    $("f2ideas").hidden = p !== "ideas";
    $("f2news").hidden = p !== "news";
    $("f2newsT").textContent = NEWS_TABS[p][0];
    $("f2newsS").textContent = NEWS_TABS[p][1];
    fit();
  });

  function drawNews(n, [host]) {
    const rows = (Array.isArray(n.rows) ? n.rows : []).filter((r) => r && typeof r.headline === "string" && r.headline).slice(0, 5);
    if (!rows.length) return say(host, "No headline has been published.");
    const box = el("div", "f2-rows");
    for (const r of rows) {
      const row = el("div", "f2-row txt");
      const s = el("span", "", r.headline);
      row.append(s);
      row.title = (r.source ? r.source + " · " : "") + (r.createdAt ? F.when(r.createdAt, Date.now()) : "");
      box.append(row);
    }
    host.replaceChildren(box);
  }

  function drawNext(e, [host]) {
    const all = nextEvents(e.rows, Infinity), rows = all.slice(0, 7);
    if (!rows.length) return say(host, "No report is dated in the window ahead.");
    const box = el("div", "f2-rows");
    box.dataset.of = all.length;
    const priced = pricedReports(e);
    for (const r of rows) {
      const row = el("a", "f2-row c3"); row.href = tickerHref(r.t);
      const em = priced.get(r.t + " " + r.d);
      row.append(el("b", "", r.t), el("span", "m", F.day(r.d)), el("span", "n", em === undefined ? DASH : "±" + pct(em, 1)));
      box.append(row);
    }
    host.replaceChildren(box);
    $("f2nextS").textContent = "Date and the move priced for the report";
  }

  function pricedReports(e) {
    const out = new Map(), cal = (e && e.earningsCalendar) || {};
    const put = (part, day) => { for (const r of part && Array.isArray(part.rows) ? part.rows : []) if (r && num(r.em) !== null && r.em > 0) out.set(r.t + " " + (r.d || day), r.em); };
    put(cal.tonight, e && e.sessionDate);
    for (const s of Array.isArray(cal.sessions) ? cal.sessions : []) if (s) { put(s.premarket, s.date); put(s.afterhours, s.date); }
    return out;
  }

  for (const b of $("f2Seg").querySelectorAll("button")) b.addEventListener("click", () => {
    $("f2Grid").dataset.view = b.dataset.v;
    for (const x of $("f2Seg").querySelectorAll("button")) x.setAttribute("aria-selected", String(x === b));
    fit();
  });
  window.addEventListener("resize", refit);

  const LV = { rows: null, state: "idle" };
  const LV_SPAN = 0.15;
  const GAMMA_SAID = { long: "Long", short: "Short" };
  const levelRows = (boards) => {
    const seen = new Set(), out = [];
    for (const b of boards) for (const r of b && Array.isArray(b.rows) ? b.rows : []) {
      if (!r || typeof r.t !== "string" || seen.has(r.t)) continue;
      seen.add(r.t);
      out.push({ t: r.t, px: num(r.px), s: num(r.s), d: num(r.gFlipDist), g: r.gRegime === "long" || r.gRegime === "short" ? r.gRegime : null, im: num(r.im) });
    }
    return out;
  };
  const median = (xs) => { const a = xs.slice().sort((x, y) => x - y), n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; };
  const crossSaid = (r) => (r.px === null || r.d === null ? DASH : F.px(r.px * (1 + r.d), 2) + " (" + distSaid(r.d) + ")");
  const distSaid = (d) => (Math.abs(d) < 0.0005 ? "at price" : F.pct(d, 1, true));
  const moveSaid = (r) => (r.im === null ? DASH : "±" + F.pct(r.im, 1));

  function levelList(host, rows, cells, head, empty) {
    if (!rows.length) return say(host, empty);
    const box = el("div", "f2-rows");
    const hd = el("div", "f2-row c5l f2-rh");
    hd.append(...head.map((x, i) => el("span", i ? "n" : "", x)));
    box.append(hd);
    for (const r of rows) {
      const row = el("a", "f2-row c5l");
      row.href = tickerHref(r.t);
      const c = cells(r);
      row.append(el("b", "", r.t), ...c.map((x) => el("span", "n" + (x[1] || ""), x[0])));
      box.append(row);
    }
    host.replaceChildren(box);
  }

  function drawLevelMap(host, rows) {
    const pts = rows.filter((r) => r.d !== null && r.s !== null);
    if (!pts.length) return say(host, "No board name carries a crossing for this session.");
    const out = pts.filter((r) => Math.abs(r.d) > LV_SPAN).length;
    const key = el("div", "f2-lkey");
    const sw = (g, text) => { const i = el("span", "f2-lsw"); i.dataset.g = g; const w = el("span", "", text); const box = el("span", "f2-lki"); box.append(i, w); return box; };
    key.append(sw("long", "Dealers long gamma"), sw("short", "Dealers short gamma"), el("span", "f2-lki m", out ? `${out} beyond ±${F.pct(LV_SPAN, 0)}, drawn at the edge` : "Across: crossing against price. Up: score."));
    host.replaceChildren(key);
    const cs = getComputedStyle(host), padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const W = Math.max(280, Math.floor(host.clientWidth - padX)), H = Math.max(180, Math.floor(host.clientHeight - padY) - key.offsetHeight - 2), L = 40, R = 12, T = 14, B = 34;
    const x = (d) => L + ((Math.max(-LV_SPAN, Math.min(LV_SPAN, d)) + LV_SPAN) / (2 * LV_SPAN)) * (W - L - R);
    const y = (v) => T + ((100 - Math.max(-100, Math.min(100, v))) / 200) * (H - T - B);
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("width", String(W));
    svg.setAttribute("height", String(H));
    svg.setAttribute("class", "f2-lsvg");
    svg.setAttribute("role", "img");
    const mk = (tag, at, text) => { const n = document.createElementNS(SVG, tag); for (const k in at) n.setAttribute(k, at[k]); if (text !== undefined) n.textContent = text; svg.append(n); return n; };
    for (const d of [-0.1, -0.05, 0, 0.05, 0.1]) {
      mk("line", { x1: x(d), x2: x(d), y1: T, y2: H - B, class: d === 0 ? "f2-lzero" : "f2-lgrid" });
      mk("text", { x: x(d), y: H - B + 14, "text-anchor": "middle", class: "f2-ltick" }, d === 0 ? "At price" : F.pct(d, 0, true));
    }
    for (const v of [100, 50, 0, -50, -100]) {
      mk("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? "f2-lzero" : "f2-lgrid" });
      mk("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end", class: "f2-ltick" }, F.num(v, true, 0));
    }
    mk("text", { x: L, y: H - 4, class: "f2-ltick" }, "Crossing below price");
    mk("text", { x: W - R, y: H - 4, "text-anchor": "end", class: "f2-ltick" }, "Crossing above price");
    const near = new Set(pts.slice().sort((a, b) => Math.abs(a.d) - Math.abs(b.d)).slice(0, 6).map((r) => r.t));
    for (const r of pts) {
      const c = mk("circle", { cx: UIx(x(r.d)), cy: UIx(y(r.s)), r: near.has(r.t) ? 5 : 3.5, class: "f2-ldot", "data-g": r.g || "none", "data-t": r.t });
      const tip = document.createElementNS(SVG, "title");
      tip.textContent = `${r.t}: crossing ${crossSaid(r)}, score ${F.num(r.s, true, 0)}, dealer gamma ${r.g ? GAMMA_SAID[r.g].toLowerCase() : "not stated"}`;
      c.append(tip);
    }
    const placed = [];
    for (const r of pts.filter((q) => near.has(q.t)).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))) {
      const w = r.t.length * 7.4 + 4, cx = x(r.d), cy = y(r.s);
      const spots = [[cx + 8, cy + 4, "start"], [cx - 8, cy + 4, "end"], [cx + 8, cy - 8, "start"], [cx + 8, cy + 16, "start"], [cx - 8, cy - 8, "end"], [cx - 8, cy + 16, "end"]];
      for (const [lx, ly, anchor] of spots) {
        const box = { x0: anchor === "start" ? lx : lx - w, x1: anchor === "start" ? lx + w : lx, y0: ly - 11, y1: ly + 3 };
        if (box.x0 < L || box.x1 > W - R || box.y0 < T || box.y1 > H - B) continue;
        if (placed.some((b) => box.x0 < b.x1 && b.x0 < box.x1 && box.y0 < b.y1 && b.y0 < box.y1)) continue;
        placed.push(box);
        mk("text", { x: UIx(lx), y: UIx(ly), "text-anchor": anchor, class: "f2-llab" }, r.t);
        break;
      }
    }
    const longN = pts.filter((r) => r.g === "long").length, shortN = pts.filter((r) => r.g === "short").length;
    svg.setAttribute("aria-label", `${pts.length} board names by distance from price to their strike-sum crossing and by score; ${longN} with dealers long gamma, ${shortN} short.`);
    host.prepend(svg);
  }
  const UIx = (v) => String(Math.round(v * 10) / 10);

  function drawLevels() {
    const rows = LV.rows;
    const withD = rows.filter((r) => r.d !== null);
    const st = $("f2lst");
    st.replaceChildren();
    const longN = rows.filter((r) => r.g === "long").length, shortN = rows.filter((r) => r.g === "short").length;
    const a = el("div", "f2-big", `${longN} / ${shortN}`); a.append(el("small", "", "long / short"));
    const med = median(withD.map((r) => Math.abs(r.d)));
    const b = el("div", "f2-big", med === null ? DASH : F.pct(med, 1)); b.append(el("small", "", "median distance to the crossing"));
    const inside = withD.filter((r) => r.im !== null && Math.abs(r.d) < r.im).length;
    st.append(a, b, el("div", "f2-note", `${withD.length} of ${rows.length} board names carry a crossing; ${inside} sit inside their 30-day move`));
    levelList($("f2lnear"), withD.slice().sort((x, y) => Math.abs(x.d) - Math.abs(y.d) || (x.t < y.t ? -1 : 1)).slice(0, 12),
      (r) => [[r.px === null ? DASH : F.px(r.px, 2)], [crossSaid(r)], [r.g ? GAMMA_SAID[r.g] : DASH, r.g === "short" ? " f2-warn" : ""], [moveSaid(r)]],
      ["Name", "Price", "Crossing", "Gamma", "Move"], "No board name carries a crossing for this session.");
    levelList($("f2lshort"), rows.filter((r) => r.g === "short" && r.im !== null).sort((x, y) => y.im - x.im || (x.t < y.t ? -1 : 1)).slice(0, 12),
      (r) => [[r.px === null ? DASH : F.px(r.px, 2)], [crossSaid(r)], [r.s === null ? DASH : F.num(r.s, true, 0), tone(r.s)], [moveSaid(r)]],
      ["Name", "Price", "Crossing", "Score", "Move"], "No board name has dealers short gamma this session.");
    fit();
    $("f2lmap").replaceChildren();
    drawLevelMap($("f2lmap"), rows);
  }

  async function loadLevels() {
    if (LV.state === "loading" || LV.state === "ok") { if (LV.rows) drawLevels(); return; }
    LV.state = "loading";
    const hosts = ["f2lmap", "f2lst", "f2lnear", "f2lshort"].map($);
    hosts.forEach((h) => say(h, "Loading…"));
    try {
      const boards = await Promise.all([read("/api/flows/board?side=long"), read("/api/flows/board?side=short")]);
      state.bad.delete("levels");
      report();
      if (boards.every((b) => !b || b.status === "pending")) { LV.state = "idle"; hosts.forEach((h) => say(h, "Not published yet for this session.")); return; }
      LV.rows = levelRows(boards);
      LV.state = "ok";
      drawLevels();
    } catch {
      LV.state = "idle";
      state.bad.add("levels");
      report();
      hosts.forEach((h) => say(h, "This could not be read. Try again.", loadLevels));
    }
  }

  function setView(view, write) {
    const lv = view === "levels";
    $("f2Lv").hidden = !lv;
    $("f2Grid").hidden = lv;
    $("f2Seg").hidden = lv;
    $("fxTitle").textContent = lv ? "Levels" : "Now";
    for (const b of $("f2Views").querySelectorAll("button")) b.setAttribute("aria-selected", String(b.dataset.view === view));
    if (write) history.replaceState(null, "", lv ? "#view=levels" : location.pathname + location.search);
    if (lv) loadLevels(); else fit();
  }
  for (const b of $("f2Views").querySelectorAll("button")) b.addEventListener("click", () => setView(b.dataset.view, true));
  const fromHash = () => setView(/(^|[#&])view=levels(&|$)/.test(location.hash) ? "levels" : "now", false);
  window.addEventListener("resize", () => { if (LV.rows && !$("f2Lv").hidden) requestAnimationFrame(() => drawLevelMap($("f2lmap"), LV.rows)); });
  window.addEventListener("hashchange", fromHash);
  if (location.hash) fromHash();

  pane(["hero", "vol"], "/api/flows/market", drawMarket);
  pane(["tide"], "/api/flows/pulse", drawTide);
  pane(["map"], "/api/flows/regime", drawSectors);
  pane(["sig"], "/api/flows/flowalerts", drawAlerts);
  pane(["mov"], "/api/flows/movers", drawMovers);
  pane(["brief"], "/api/flows/brief", (b, [host]) => drawText(((b.today && b.today.facts) || []).map((f) => f && f.say).filter((x) => typeof x === "string" && x).slice(0, 5), host, "The brief holds no fact for this session."));
  pane(["news"], "/api/flows/news", drawNews);
  pane(["ideas"], "/api/flows/ideas", drawIdeas);
  pane(["next"], "/api/flows/events", drawNext);
})();
