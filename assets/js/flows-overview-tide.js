(() => {
  "use strict";

  const UI = window.FlowsUI;
  const kit = UI && UI.homeKit;
  if (!kit || UI.homeTide) return;
  const { h, s, F, isNum, DASH } = UI;
  const { hush, usd } = kit;
  const LX = UI.luxHome || null;
  const ADDRESS = "/api/flows/tide-daily";
  const PAD = { l: 4, r: 58, t: 16, b: 18 };
  const SPLIT = 0.56;
  const q = (v) => Math.round(v * 2) / 2;
  const WHY = {
    pending: "The daily ledger has not been written yet. It gains a day at each nightly run.",
    unavailable: "The daily tide could not be read.",
    short: "The ledger holds one session so far. The chart draws from the second.",
  };
  const FOLLOW_NOTE = "A day counts when the net tide and the index's move from that session's open to its close had the same sign. A same-day association, not a forecast.";

  function model(body, running) {
    if (!body || typeof body !== "object" || body.status !== "ok") return { state: body && body.status === "pending" ? "pending" : "unavailable" };
    const cols = Array.isArray(body.cols) ? body.cols : [];
    const iD = cols.indexOf("d"), iN = cols.indexOf("net"), iC = cols.indexOf("close");
    if (iD < 0 || iN < 0) return { state: "unavailable" };
    const days = [];
    for (const r of Array.isArray(body.days) ? body.days : []) {
      if (!Array.isArray(r) || typeof r[iD] !== "string" || isNum(r[iN]) === null) continue;
      days.push({ d: r[iD], net: r[iN], close: iC < 0 ? null : isNum(r[iC]), run: false });
    }
    if (running && typeof running.d === "string" && isNum(running.net) !== null && (!days.length || running.d > days[days.length - 1].d)) {
      days.push({ d: running.d, net: running.net, close: null, run: true });
    }
    if (days.length < 2) return { state: "short" };
    const index = body.index && typeof body.index === "object" && typeof body.index.label === "string" && body.index.label ? body.index : null;
    return { state: "ok", days, index, follow: body.follow && typeof body.follow === "object" ? body.follow : null, closes: days.filter((x) => x.close !== null).length };
  }

  function followSaid(m) {
    const ss = m.follow && m.follow.sameSign;
    if (!m.index || m.closes < 2) return "The index was not read, so the tide is drawn alone.";
    if (LX && ss && isNum(ss.share) !== null && isNum(ss.n) !== null) return m.index.label.split(" ")[0] + " moved with the tide on " + F.pct(ss.share, 0) + " of " + F.int(ss.n) + " days";
    if (m.follow && typeof m.follow.said === "string" && m.follow.said) return m.follow.said + ".";
    const who = "Net tide and " + m.index.label + ": ";
    if (!ss || isNum(ss.k) === null || isNum(ss.n) === null || isNum(ss.share) === null) return who + DASH + " too few days.";
    const band = isNum(ss.lo) !== null && isNum(ss.hi) !== null ? "; 95% interval " + F.pct(ss.lo, 0) + " to " + F.pct(ss.hi, 0) : "";
    return who + "same direction on " + F.int(ss.k) + " of " + F.int(ss.n) + " days (" + F.pct(ss.share, 0) + band + ").";
  }

  const dayY = (d) => F.day(d) + ", " + d.slice(0, 4);

  const daySaid = (m, i) => {
    const x = m.days[i];
    return dayY(x.d) + " · net " + (x.net > 0 ? "+" : "") + usd(x.net) + (x.run ? " (running)" : "") +
      (m.index && m.closes >= 2 ? " · " + m.index.label + " " + (x.close === null ? DASH + " not read" : F.px(x.close, 2)) : "");
  };

  function geometry(m, W, H) {
    const n = m.days.length, x0 = PAD.l, x1 = W - PAD.r, bw = (x1 - x0) / n;
    const two = Boolean(m.index) && m.closes >= 2, top = PAD.t, bottom = H - PAD.b;
    const cut = two ? Math.round(top + (bottom - top) * SPLIT) : top;
    const barTop = two ? cut + 12 : top;
    const closes = m.days.map((x) => x.close).filter((v) => v !== null);
    const cLo = Math.min(...closes), cHi = Math.max(...closes), cPad = (cHi - cLo || Math.abs(cHi) || 1) * 0.06;
    const nets = m.days.map((x) => x.net), nLo = Math.min(0, ...nets), nHi = Math.max(0, ...nets), nSpan = nHi - nLo || 1;
    return {
      n, bw, two, top, cut, barTop, bottom, cLo, cHi, nLo, nHi,
      x: (i) => x0 + (i + 0.5) * bw,
      yc: (v) => cut - 2 - ((v - (cLo - cPad)) / (cHi - cLo + 2 * cPad)) * (cut - 2 - top),
      yn: (v) => barTop + ((nHi - v) / nSpan) * (bottom - barTop),
      at: (px) => Math.max(0, Math.min(n - 1, Math.floor((px - x0) / bw))),
    };
  }

  function draw(plot, m, cur) {
    if (LX) { plot.replaceChildren(); return LX.daily(plot, m, cur, usd); }
    const W = Math.max(160, Math.floor(plot.clientWidth)), H = Math.max(90, Math.floor(plot.clientHeight));
    const g = geometry(m, W, H);
    const svg = s("svg", { class: "hm-td-svg", viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true", focusable: "false" });
    const zero = g.yn(0);
    if (g.two) {
      let d = "", pen = false;
      m.days.forEach((x, i) => {
        if (x.close === null) { pen = false; return; }
        d += (pen ? "L" : "M") + q(g.x(i)) + " " + q(g.yc(x.close));
        pen = true;
      });
      s("path", { class: "hm-td-line", d, fill: "none" }, svg);
      let last = -1;
      m.days.forEach((x, i) => { if (x.close !== null) last = i; });
      s("circle", { class: "hm-td-dot", cx: q(g.x(last)), cy: q(g.yc(m.days[last].close)), r: 2.5 }, svg);
      s("text", { class: "hm-td-v", x: W - PAD.r + 6, y: Math.max(g.top + 4, Math.min(g.cut - 4, g.yc(m.days[last].close))) + 4, text: F.px(m.days[last].close, 2) }, svg);
      s("text", { class: "hm-td-k", x: PAD.l, y: g.top - 5, text: m.index.label }, svg);
      s("text", { class: "hm-td-k", x: PAD.l, y: g.barTop - 3, text: "Net tide by day" }, svg);
    }
    s("line", { class: "hm-td-zero", x1: PAD.l, x2: W - PAD.r, y1: q(zero), y2: q(zero) }, svg);
    const w = Math.max(1, g.bw * 0.72);
    m.days.forEach((x, i) => {
      const y = g.yn(x.net), top = Math.min(y, zero), tall = Math.max(1, Math.abs(y - zero));
      s("rect", { class: "hm-td-bar", "data-tone": x.net > 0 ? "up" : x.net < 0 ? "down" : "flat", "data-run": x.run ? "" : null,
        x: q(g.x(i) - w / 2), y: q(top), width: q(w), height: q(tall) }, svg);
    });
    const roomy = g.bottom - g.barTop >= 26;
    if (g.nHi > 0 && (roomy || g.nHi >= -g.nLo)) s("text", { class: "hm-td-v", x: W - PAD.r + 6, y: g.barTop + 9, text: "+" + usd(g.nHi) }, svg);
    if (g.nLo < 0 && (roomy || -g.nLo > g.nHi)) s("text", { class: "hm-td-v", x: W - PAD.r + 6, y: g.bottom, text: usd(g.nLo) }, svg);
    let lastX = -Infinity, month = "";
    m.days.forEach((x, i) => {
      const mo = x.d.slice(0, 7);
      if (mo === month) return;
      month = mo;
      if (i === 0 || g.x(i) - lastX < 44 || g.x(i) > W - PAD.r - 14) return;
      lastX = g.x(i);
      s("text", { class: "hm-td-t", x: q(g.x(i)), y: H - 4, text: F.day(x.d).split(" ")[0] }, svg);
    });
    if (cur >= 0 && cur < g.n) s("line", { class: "hm-td-cur", x1: q(g.x(cur)), x2: q(g.x(cur)), y1: g.top, y2: g.bottom }, svg);
    plot.replaceChildren(svg);
    return g;
  }

  function mount(host, o = {}) {
    let body = null, failed = false, m = { state: "loading" }, cur = -1, g = null, asked = false;
    const plot = h("div", { class: "hm-td-plot", tabindex: "0", role: "img" });
    const said = h("p", { class: "hm-td-f", "aria-live": "polite", title: FOLLOW_NOTE });
    const wrap = h("div", { class: "hm-td" }, plot, said);
    const running = () => (typeof o.running === "function" ? o.running() : null);
    const caption = () => { said.textContent = cur >= 0 && m.state === "ok" ? daySaid(m, cur) : m.state === "ok" ? followSaid(m) : ""; };
    function paint() {
      if (!asked) return;
      m = failed ? { state: "unavailable" } : body === null ? { state: "loading" } : model(body, running());
      host.dataset.state = m.state;
      if (m.state === "loading") return;
      if (m.state !== "ok") {
        const note = h("div", { class: "hm-td-none" });
        hush(note, m.state === "unavailable" ? "unavailable" : "pending", WHY[m.state], "daily tide", 96);
        if (m.state === "unavailable") note.append(h("button", { type: "button", class: "hm-td-retry", onclick: load }, "Retry"));
        host.replaceChildren(note);
        return;
      }
      if (wrap.parentNode !== host) host.replaceChildren(wrap);
      if (cur >= m.days.length) cur = -1;
      g = plot.clientWidth && plot.clientHeight ? draw(plot, m, cur) : null;
      const first = m.days[0], last = m.days[m.days.length - 1];
      plot.setAttribute("aria-label", "Net tide by day" + (m.index && m.closes >= 2 ? " under " + m.index.label : "") + ", " + m.days.length + " sessions from " +
        dayY(first.d) + " to " + dayY(last.d) + ". Latest: " + daySaid(m, m.days.length - 1) + ". " + followSaid(m) + " Arrow keys read a day.");
      caption();
    }
    function load() {
      asked = true;
      failed = false;
      body = null;
      fetch(ADDRESS, { credentials: "same-origin", headers: { Accept: "application/json" } })
        .then((r) => (r.status === 404 ? { status: "pending" } : r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((b) => { body = b; }, () => { failed = true; })
        .then(() => { paint(); if (typeof o.onState === "function") o.onState(m.state); });
    }
    const point = (i) => { if (m.state !== "ok" || i === cur) return; cur = i; if (plot.clientWidth) g = draw(plot, m, cur); caption(); };
    plot.addEventListener("pointermove", (e) => { if (g) point(g.at(e.clientX - plot.getBoundingClientRect().left)); });
    plot.addEventListener("pointerleave", () => point(-1));
    plot.addEventListener("blur", () => point(-1));
    plot.addEventListener("keydown", (e) => {
      if (m.state !== "ok") return;
      const n = m.days.length, to = { ArrowLeft: cur < 0 ? n - 1 : Math.max(0, cur - 1), ArrowRight: cur < 0 ? n - 1 : Math.min(n - 1, cur + 1), Home: 0, End: n - 1, Escape: -1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      point(to);
    });
    if (typeof ResizeObserver === "function") new ResizeObserver(() => { if (m.state === "ok" && !host.hidden) paint(); }).observe(plot);
    load();
    return { update: paint, state: () => m.state, reload: load };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { homeTide: Object.freeze({ mount, model, followSaid }) }));
})();
