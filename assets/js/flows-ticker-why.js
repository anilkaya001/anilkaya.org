(() => {
  "use strict";

  const WHY = Object.freeze({ OTHERS: 3, SHOWN: 12, FULL: 0.01, SLACK_MS: 20 * 60 * 1000, AGAIN_MS: 5 * 60 * 1000, RAIL_MS: 2500 });
  const fin = (v) => typeof v === "number" && Number.isFinite(v);

  function reliability(shared, K, k) {
    const c = fin(shared) ? shared : 0, now = c + (1 - c) / k;
    return k >= K || !(now > 0) ? 1 : (c + (1 - c) / K) / now;
  }

  function splitMove(view, { move, market, others = null } = {}) {
    if (!view || !fin(view.beta) || !fin(move) || !fin(market) || move <= -1 || market <= -1) return null;
    const r = Math.log1p(move), m = view.beta * Math.log1p(market), listed = Array.isArray(view.others) ? view.others : [], members = [];
    for (const [t, b] of listed) {
      const v = others ? others(t) : null;
      if (fin(v) && v > -1 && fin(b)) members.push({ t, move: v, after: Math.log1p(v) - b * Math.log1p(market) });
    }
    const K = listed.length, k = members.length, fitted = view.by !== undefined, alone = fitted && !view.by;
    const grouped = Boolean(view.by) && fin(view.loading) && k >= WHY.OTHERS;
    const q = grouped ? reliability(view.shared, K, k) : 1, mean = grouped ? members.reduce((a, x) => a + x.after, 0) / k : null;
    const g = grouped ? view.loading * q * mean : 0, own = r - m - g, print = Math.abs(r) > 1e-9 ? move / r : 1;
    const left = view.share ? 1 - view.share.market : 0, held = left > 0 ? Math.min(0.99, view.share.group / left) : 0;
    const typical = (grouped || alone) && fin(view.typical) && view.typical > 0 ? view.typical * Math.sqrt((1 - held * q) / (1 - held)) : null;
    return {
      move, market, beta: view.beta, loading: grouped ? view.loading * q : null, mean, priced: k, of: K, members,
      parts: [{ id: "market", v: m * print }].concat(grouped ? [{ id: "group", v: g * print }] : [], [{ id: grouped || alone ? "own" : "rest", v: own * print }]),
      missing: grouped || alone ? null : fitted ? "few" : "unfitted",
      typical, times: typical ? own / typical : null,
    };
  }

  function unitsOf(v, dp, F) {
    const m = /^(\d+)(?:\.(\d+))?%$/.exec(F.pct(Math.abs(v), dp));
    return m ? (v < 0 ? -1 : 1) * Number(m[1] + (m[2] || "")) : 0;
  }

  function footed(values, total, dp, F) {
    const scale = 10 ** (dp + 2), out = values.map((v) => Math.floor(v * scale + 1e-9));
    const left = unitsOf(total, dp, F) - out.reduce((a, b) => a + b, 0);
    values.map((v, i) => [v * scale - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, Math.max(0, left)).forEach(([, i]) => { out[i]++; });
    return out.map((v) => (v === 0 ? 0 : v / scale));
  }

  function changeOf(strips, t) {
    const row = strips && strips.rows && strips.rows[t], at = strips && Array.isArray(strips.fields) ? (k) => strips.fields.indexOf(k) : null;
    if (!Array.isArray(row) || !at) return null;
    const px = row[at("px")], prev = row[at("prev")], chg = row[at("chg")];
    return fin(px) && fin(prev) && prev > 0 ? px / prev - 1 : fin(chg) ? chg : null;
  }

  function choose({ ticker, read, point, strips, cardDay }) {
    if (!read || !point) return null;
    const view = read.split || (fin(read.beta) ? { beta: read.beta } : null);
    if (!view) return null;
    const fund = view.market ? view.market.t : (read.basis && read.basis.market) || "SPY", own = fin(point.px) && fin(point.prev) && point.prev > 0 ? point.px / point.prev - 1 : null;
    const late = point.live && strips && strips.fresh && Date.parse(point.readAt) - Date.parse(strips.fresh.readAt) > WHY.SLACK_MS;
    const wide = late ? null : changeOf(strips, fund), today = fin(wide) ? strips.session : null, shown = point.live ? today : point.day || cardDay;
    const mine = today !== null && shown === today && fin(own) ? own : today !== null ? changeOf(strips, ticker) : null;
    const now = fin(mine) ? { day: today, live: true, at: strips.fresh ? strips.fresh.readAt : null, move: mine, market: wide, others: (t) => changeOf(strips, t) } : null;
    const last = view.others ? new Map(view.others.map((o) => [o[0], o[2]])) : null;
    const night = last && fin(view.last) ? { day: view.day, live: false, at: null, move: view.day === shown && fin(own) ? own : Math.expm1(view.last), market: Math.expm1(view.market.last), others: (t) => (fin(last.get(t)) ? Math.expm1(last.get(t)) : null) } : null;
    const pick = night && night.day === shown ? night : now && (now.day === shown || !night || now.day > night.day) ? now : night;
    return pick ? { view, fund, ...pick, named: pick.day !== shown } : null;
  }

  const soft = (label) => (typeof label !== "string" || !label ? null : /[A-Z]{2}/.test(label) ? label : label.toLowerCase());
  const NAMES = Object.freeze({ market: "market", own: "own", rest: "rest" });
  const SHORT = Object.freeze({
    semiconductors: "chips", technology: "tech", "financial services": "finance", "consumer cyclical": "consumer", "consumer defensive": "staples", "communication services": "media",
    healthcare: "health", industrials: "industry", "basic materials": "materials", "drug manufacturers": "drugs", "aerospace & defense": "defense", biotechnology: "biotech",
    "internet content & information": "internet", "medical devices": "devices", "metals funds": "metals", "oil & gas integrated": "oil & gas",
  });

  function wordings(split, label, day, F) {
    const cut = footed(split.parts.map((p) => p.v), split.move, 1, F);
    const say = (group) => { const s = split.parts.map((p, i) => (p.id === "group" ? group : NAMES[p.id]) + " " + F.pct(cut[i], 1, true)).join(", "); return (day ? day + ": " + s : s[0].toUpperCase() + s.slice(1)); };
    return split.parts.length === 3 && label ? [...new Set([label, SHORT[label] || label, "group"])].map(say) : [say("group")];
  }

  function waterfall(parts) {
    let at = 0;
    const steps = parts.map((p) => { const from = at; at += p.v; return [from, at]; }), all = [0, ...steps.flat()], lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
    const place = (v) => (v - lo) / span;
    return { zero: place(0), steps: steps.map(([a, b]) => [place(Math.min(a, b)), place(Math.max(a, b))]), total: [place(Math.min(0, at)), place(Math.max(0, at))] };
  }

  const made = (split, fund, F) => split.parts.map((p) => (p.id === "market" ? "Beta " + F.px(split.beta, 2) + ", " + fund + " " + F.pct(split.market, 2, true)
    : p.id === "group" ? "Loading " + F.px(split.loading, 2) + ", others beyond the market " + F.pct(Math.expm1(split.mean), 2, true)
      : split.times === null ? null : F.px(Math.abs(split.times), 1) + " times its usual day"));

  function told(split, view, ticker, F) {
    const out = [], label = soft(view.label);
    if (split.missing === "few") out.push("Only " + split.priced + " of its " + split.of + " group names are priced now.");
    if (split.missing === "unfitted") out.push("The group's part appears after the next nightly run.");
    if (split.missing === null && !view.by) out.push(ticker + " follows no group closely enough to split further.");
    if (view.by === "industry" || view.by === "sector") out.push("It belongs to no group, so " + (view.by === "industry" ? "its line of business, " : "its sector, ") + label + ", stands in.");
    return out;
  }

  if (typeof document === "undefined") {
    globalThis.__WhyTest = Object.freeze({ WHY, reliability, splitMove, unitsOf, footed, changeOf, choose, wordings, waterfall, made, told, soft });
    return;
  }

  const UI = window.FlowsUI;
  if (!UI) return;
  const { h, s, F, tone } = UI;
  const holder = document.querySelector('i[data-defer="why"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href) { done(false); return; }
    if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });
  const READS = new Map();
  const getJSON = (path) => fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => { if (!r.ok) throw new Error("status " + r.status); return r.json(); });
  function relations(ticker, again) {
    if (again || !READS.has(ticker)) READS.set(ticker, getJSON("/api/flows/relations?t=" + encodeURIComponent(ticker)).catch((e) => { READS.delete(ticker); throw e; }));
    return READS.get(ticker);
  }

  function bars(split) {
    const W = 9, H = 20, mid = H / 2, full = Math.max(WHY.FULL, ...split.parts.map((p) => Math.abs(p.v)));
    const svg = s("svg", { class: "wy-bars", viewBox: "0 0 " + (W * split.parts.length + 2) + " " + H, width: W * split.parts.length + 2, height: H, "aria-hidden": "true" });
    split.parts.forEach((p, i) => {
      const len = Math.max(1, (Math.abs(p.v) / full) * (mid - 1));
      s("rect", { class: "wy-bar", "data-tone": tone(p.v), x: 2 + i * W, y: p.v >= 0 ? mid - len : mid, width: W - 3, height: len, rx: 1 }, svg);
    });
    s("line", { class: "wy-zero", x1: 0, x2: W * split.parts.length + 2, y1: mid, y2: mid }, svg);
    return svg;
  }

  function panel(state, ticker) {
    const { split, view } = state, dp = 2, cut = footed(split.parts.map((p) => p.v), split.move, dp, F), fall = waterfall(split.parts), label = view.label || (view.by ? "Its group" : null);
    const name = (id) => (id === "market" ? "Market" : id === "group" ? label : id === "own" ? "Its own" : "The rest");
    const row = (text, note, [a, b], v, cls) => h("div", { class: "wy-row" + (cls || "") }, h("dt", null, text), h("dd", null,
      h("span", { class: "wy-track", "aria-hidden": "true", style: "--z:" + fall.zero }, h("i", { "data-tone": tone(v), style: "--a:" + a + ";--b:" + b })), h("b", { class: "ui-tnum" }, F.pct(v, dp, true))), note ? h("dd", { class: "wy-how ui-tnum" }, note) : null);
    const how = made(split, state.fund, F), list = h("dl", { class: "wy-fall" }, split.parts.map((p, i) => row(name(p.id), how[i], fall.steps[i], cut[i])), row(ticker, null, fall.total, split.move, " is-total"));
    const says = told(split, view, ticker, F).join(" "), node = h("div", { class: "wy-pop" }, list, says ? h("p", null, says) : null);

    if (view.share) {
      const shares = [["market", "market", view.share.market], ["group", soft(label), view.share.group], ["own", "its own", view.share.own]].filter((x) => x[0] !== "group" || view.by);
      node.append(h("h4", null, "What usually moves it"), h("div", { class: "wy-share", "aria-hidden": "true" }, shares.map((x) => h("i", { "data-part": x[0], style: "--v:" + Math.max(0, x[2]) }))),
        h("ul", { class: "wy-keys" }, shares.map((x) => h("li", null, h("i", { "data-part": x[0], "aria-hidden": "true" }), x[1], h("b", { class: "ui-tnum" }, F.pct(x[2], 0))))));
    }
    const members = split.members.slice().sort((a, b) => Math.abs(b.move) - Math.abs(a.move) || (a.t < b.t ? -1 : 1)), over = members.length - WHY.SHOWN;
    if (members.length) node.append(h("h4", null, (label || "Group") + ": " + split.priced + " of " + split.of + " others " + (state.live ? "priced" : "read")),
      h("ul", { class: "wy-names" }, members.slice(0, WHY.SHOWN).map((m) => h("li", null, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(m.t) }, h("span", null, m.t), h("b", { class: "ui-tnum", "data-tone": tone(m.move) }, F.pct(m.move, 1, true)))))),
      over > 0 ? h("p", { class: "wy-more" }, "The largest moves; " + over + " more are counted.") : "");
    const lab = document.getElementById("m-movelab");
    node.append(h("p", { class: "wy-go" }, h("a", { href: "/flows/market/#view=relations" }, "All groups"), lab ? h("a", { href: "#m-movelab" }, "Move lab") : null));
    node.addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest('a[href^="#"]')) UI.closeInfo(); });
    return node;
  }

  function mount(slot, raw) {
    const prev = slot.__why, ticker = raw.card.ticker, api = { dead: false, state: null, read: null, strips: null };
    if (prev) prev.stop();
    slot.__why = api;
    let asked = 0, waiting = null, shown = null, size = null, off = null;
    const say = (text, retry) => {
      const was = slot.firstElementChild;
      shown = null;
      api.state = null;
      if (was && was.classList.contains("is-quiet") && was.textContent === text) return;
      slot.replaceChildren(retry ? h("button", { class: "wy-line is-quiet", type: "button", onclick: () => { asked = 0; load(); } }, text) : h("p", { class: "wy-line is-quiet" }, text));
    };
    const strips = () => { const held = UI.rt && UI.rt.strips ? UI.rt.strips() : null; return held || api.strips; };

    function ask() {
      if (waiting || Date.now() - asked < WHY.AGAIN_MS) return;
      const go = () => { waiting = null; if (api.dead || (UI.rt && UI.rt.strips && UI.rt.strips())) { if (!api.dead) paint(); return; } asked = Date.now(); getJSON("/api/flows/lk?k=strips").then((b) => { api.strips = b && b.rows ? b : null; if (!api.dead) paint(); }).catch(() => { if (!api.dead) paint(true); }); };
      const railed = UI.rt && UI.rt.transport && UI.rt.transport() !== "off";
      waiting = setTimeout(go, railed && !asked ? WHY.RAIL_MS : 0);
    }

    function fit() {
      const b = slot.firstElementChild, t = b && b.querySelector(".wy-t");
      if (!t || !shown) return;
      for (const text of shown.concat("Why it moved")) { t.textContent = text; if (b.scrollWidth <= slot.clientWidth + 0.5) break; }
    }

    function paint(failed) {
      const read = api.read;
      if (!read) return;
      if (!read.split && !fin(read.beta)) { say(read.status === "pending" ? "The market's part appears after tonight's run." : "Its market split needs 120 sessions on record."); return; }
      const point = raw.point(), body = strips(), got = choose({ ticker, read, point, strips: body, cardDay: raw.card.sessionDate });
      const wantLive = point.live || (got ? got.named : !read.split);
      if (wantLive && (!body || (point.live && got && !got.live))) ask();
      if (!got) {
        if (failed) say("The split could not be read. Try again.", true);
        else if (!waiting && asked) say("No split: no market price for this session.");
        return;
      }
      const split = splitMove(got.view, got);
      if (!split) { say("No split: no change to split."); return; }
      api.state = { ...got, split };
      const words = wordings(split, soft(got.view.label), got.named ? F.day(got.day) : null, F), label = "Why " + ticker + " moved " + F.pct(split.move, 2, true) + " on " + F.day(got.day) + ". " + words[0] + ".";
      let b = slot.firstElementChild;
      if (!b || b.tagName !== "BUTTON" || b.classList.contains("is-quiet")) {
        b = h("button", { class: "wy-line", type: "button", "aria-haspopup": "dialog", "aria-expanded": "false" }, bars(split), h("span", { class: "wy-t" }));
        b.addEventListener("click", () => { const st = slot.__why.state; if (st) UI.openInfo(b, { title: "Why " + ticker + " moved", asOf: F.day(st.day) + (st.live && st.at ? ", " + F.time(st.at) : ""), node: panel(st, ticker) }); });
        slot.replaceChildren(b);
      } else b.replaceChild(bars(split), b.firstChild);
      if (b.getAttribute("aria-label") !== label) b.setAttribute("aria-label", label);
      if (!shown || shown.join() !== words.join()) { shown = words; fit(); }
    }

    function load(again) {
      relations(ticker, again).then((body) => { if (api.dead) return; api.read = body; if (body && body.status === "market") { slot.hidden = true; return; } paint(); }).catch(() => { if (!api.dead) say("The split could not be read. Try again.", true); });
    }

    api.update = () => { if (!api.dead) paint(); };
    api.stop = () => { api.dead = true; clearTimeout(waiting); if (size) size.disconnect(); if (typeof off === "function") off(); };
    styled.then((ok) => {
      if (api.dead || !ok) return;
      size = new ResizeObserver(fit);
      size.observe(slot);
      if (UI.rt && UI.rt.on) off = UI.rt.on("px", api.update);
      load(prev && prev.read && prev.read.sessionDate !== raw.card.sessionDate);
    });
    return api;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { tickerWhy: Object.freeze({ mount, relations, ready: styled, choose, splitMove, footed, wordings, waterfall }) }));
})();
