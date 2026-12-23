(() => {
  "use strict";
  const UI = window.FlowsUI, kit = UI && UI.barKit;
  if (!UI || !kit || UI.bar) return;
  const { h, s, glyph, num, tone, F, MID } = UI;
  const $ = (id) => document.getElementById(id);
  const dlg = $("fxPal"), input = $("fxPalQ"), list = $("fxPalL"), body = $("fxPalB"), head = $("fxPalN");
  const decl = document.querySelector('i[data-defer="bar"][data-open]');
  if (!dlg || !input || !list || !body || !head || !decl) return;

  const COLS = ["t", "px", "chg", "mcap", "iv30", "ivp", "sig", "ed", "sec"];
  const PHONE = window.matchMedia("(max-width: 767.98px)");
  const TICKER = /^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z]{1,2})?$/;
  const page = document.body.dataset.flowsPage || "overview";
  const desk = () => (page === "work" && window.FlowsUI.work) || null;
  const subjectOf = () => {
    if (desk()) return desk().subject();
    const t = page === "ticker" ? String(new URLSearchParams(location.search).get("t") || "").trim().toUpperCase() : "";
    return TICKER.test(t) && !UI.fixture.refuses(t) ? t : null;
  };

  const S = {
    rows: [], sel: 0, opening: true, question: false, moved: false, mode: "find", asked: false,
    index: kit.indexNames({ t: [], nm: [] }), names: "idle", q: new Map(), session: null, ahead: [], hz: null, live: null, reads: null,
    stands: [], codes: kit.openCodes(decl.dataset.open), recent: kit.readRecent(document.cookie), closes: new Map(), styled: false, cost: 0, peek: null, peekTimer: 0,
  };

  const styles = String(decl.dataset.css || "").split(" ").filter(Boolean).map((href) => new Promise((ok) => {
    if (document.querySelector('link[href="' + href + '"]')) return ok(true);
    const link = h("link", { rel: "stylesheet", href, onload: () => ok(true), onerror: () => ok(false) });
    document.head.append(link);
  }));

  const status = h("p", { class: "visually-hidden", role: "status", id: "fxPalS" });
  const pane = h("aside", { class: "qb-peek", id: "fxPalP", "aria-label": "Preview", hidden: true });
  const foot = h("footer", { class: "qb-foot", id: "fxPalF" });
  const send = h("button", { type: "button", class: "qb-send", id: "fxPalGo", "aria-label": "Ask the Neuron", title: "Ask the Neuron" }, glyph("neuron-s"), h("span", null, "Ask"));
  body.append(pane);
  dlg.append(foot, status);
  $("fxPalX").before(send);

  const context = () => ({ index: S.index, codes: S.codes, recent: S.recent, stands: S.stands, subject: subjectOf(), page, picked: document.body.hasAttribute("data-ask-sel") });

  function decode(body) {
    const u = body && body.units, c = body && body.cols;
    if (!u || !c || !Array.isArray(body.t)) return null;
    const out = new Map(), at = (k, i) => { const x = c[k] ? num(c[k][i]) : null; return x === null || !u[k] ? null : x / u[k][1]; };
    body.t.forEach((t, i) => {
      out.set(t, { px: at("px", i), chg: at("chg", i), mcap: at("mcap", i), iv30: at("iv30", i), ivp: at("ivp", i), sig: at("sig", i), ed: at("ed", i),
        sec: Array.isArray(body.sectors) && Array.isArray(body.sec) && body.sectors[body.sec[i]] || null });
    });
    return out;
  }

  function takeStrips(p) {
    if (!p || p.status !== "ok" || !p.rows || !Array.isArray(p.fields) || typeof p.session !== "string") return;
    if (S.session && p.session <= S.session) return;
    const px = p.fields.indexOf("px"), chg = p.fields.indexOf("chg"), iv = p.fields.indexOf("iv30"), out = new Map();
    for (const t in p.rows) { const r = p.rows[t]; if (Array.isArray(r) && num(r[px]) !== null) out.set(t, { px: num(r[px]), chg: num(r[chg]), iv30: num(r[iv]) }); }
    if (out.size) S.live = { rows: out, session: p.session, at: p.fresh && p.fresh.readAt || null };
  }

  const reindex = () => {
    const rows = UI.asset && typeof UI.asset.rows === "function" ? UI.asset.rows() : null, t = [], nm = [];
    if (rows) rows.forEach((v, k) => { if (!UI.fixture.refuses(k)) { t.push(k); nm.push(v[0]); } });
    for (const k of S.q.keys()) if (!rows || !rows.has(k)) { t.push(k); nm.push(null); }
    const size = S.q.size ? new Map([...S.q].map(([k, v]) => [k, v.mcap])) : null;
    S.index = kit.indexNames({ t, nm }, size);
  };

  const get = (url) => fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  function read() {
    if (S.reads) return S.reads;
    const names = UI.asset ? UI.asset.load().then(() => { S.names = UI.asset.status(); reindex(); again(); }) : Promise.resolve();
    const uni = get("/api/flows/universe?cols=" + COLS.join(",")).then((b) => {
      const got = decode(b);
      if (!got) return null;
      S.q = got;
      S.session = typeof b.sessionDate === "string" ? b.sessionDate.slice(0, 10) : null;
      S.ahead = Array.isArray(b.ahead) ? b.ahead : [];
      S.hz = num(b.hz);
      reindex();
      again();
      return get("/api/flows/lk?k=strips");
    }).then((p) => { if (p) { takeStrips(p); again(); } });
    S.reads = Promise.all([names, uni]).then(() => { if (!S.q.size) S.reads = null; });
    return S.reads;
  }

  const quoteOf = (t) => {
    const streamed = UI.rt && typeof UI.rt.strips === "function" ? UI.rt.strips() : null;
    if (streamed) takeStrips(streamed);
    const night = S.q.get(t) || null, live = S.live && S.live.rows.get(t);
    return live ? { ...night, ...live, iv30: live.iv30 ?? (night ? night.iv30 : null), moved: live.iv30 !== null && night ? num(night.iv30) : null, live: true } : night;
  };

  const kbd = (text, cls) => h("kbd", { class: "qb-key" + (cls ? " " + cls : "") }, text);
  const tile = (name) => h("span", { class: "qb-tile", "aria-hidden": "true" }, glyph(name));
  const markOf = (t, size) => (UI.asset ? UI.asset.mark(t, { size }) : h("span", { class: "qb-tile", "aria-hidden": "true" }, t.slice(0, 2)));

  function nameCells(r) {
    const q = quoteOf(r.t), px = q ? q.px : null, chg = q ? q.chg : null;
    return [markOf(r.t, 28), h("span", { class: "qb-m" }, h("b", null, r.t), h("span", { class: "qb-s" }, r.nm || (r.open ? "Open this name" : ""))),
      h("span", { class: "qb-px", "data-live": q && q.live ? "1" : null, title: px === null && S.q.size ? "No price stored for this name" : null }, px === null ? (S.q.size && !r.open ? UI.DASH : "") : F.px(px)),
      h("span", { class: "qb-chg", "data-tone": tone(chg) }, chg === null ? "" : F.pct(chg, 2, true))];
  }

  function codeCells(r) {
    return [r.t ? markOf(r.t, 28) : tile(r.glyph), h("span", { class: "qb-m" }, r.t ? h("b", null, r.t) : null, h("span", { class: r.t ? "qb-s" : "qb-tt" }, r.title), r.needs ? h("span", { class: "qb-s" }, "type a name") : null), kbd(r.code)];
  }

  const askCells = (r) => {
    const picked = S.opening && r.q === kit.PICKED ? document.body.getAttribute("data-ask-sel-label") : null;
    return [h("span", { class: "nn-app", "aria-hidden": "true" }, glyph("neuron-s")), h("span", { class: "qb-m" }, h("span", { class: "qb-tt" }, S.opening ? r.q : "Ask the Neuron"), S.opening ? (picked ? h("span", { class: "qb-s" }, picked) : null) : h("span", { class: "qb-s qb-q" }, r.q))];
  };

  const standCells = (r) => [h("span", { class: "qb-m" }, h("span", { class: "qb-tt" }, r.title), r.fresh ? h("b", { class: "qb-new" }, h("i", { "aria-hidden": "true" }), r.fresh + " new") : r.n === null || r.n === undefined ? null : h("span", { class: "qb-n" }, F.int(r.n)))];
  const ruleCells = (r) => [tile("sliders"), h("span", { class: "qb-m" }, h("span", { class: "qb-tt" }, "Screen"), h("span", { class: "qb-s qb-q" }, r.q))];

  function rowOf(r, i) {
    const cells = r.kind === "stand" ? standCells(r) : r.kind === "rule" ? ruleCells(r) : r.kind === "name" ? nameCells(r) : r.kind === "code" ? codeCells(r) : askCells(r);
    return h("li", { role: "presentation" }, h(r.href ? "a" : "div", { class: "qb-row", role: "option", id: "fxPo" + i, href: r.href || null, tabindex: "-1", "data-kind": r.kind, "data-i": i, "aria-selected": String(i === S.sel) }, cells));
  }

  const SECTION = { stand: "Standing", recent: "Recent", ask: "Ask" };
  function openingNodes() {
    const groups = new Map(), subject = subjectOf();
    S.rows.forEach((r, i) => { if (!groups.has(r.sec)) groups.set(r.sec, []); groups.get(r.sec).push([r, i]); });
    const title = new Map(kit.CODE_GROUPS.map((g) => [g.id, g.title]));
    const part = ([sec, rows]) => h("li", { class: "qb-g" + (SECTION[sec] ? " is-chips" : ""), role: "presentation", "data-sec": sec },
      h("p", { class: "qb-gt", id: "fxPg-" + sec }, sec === "subject" ? subject : SECTION[sec] || title.get(sec) || sec),
      h("ul", { role: "group", "aria-labelledby": "fxPg-" + sec }, rows.map(([r, i]) => rowOf(r, i))));
    const parts = [...groups], chips = parts.filter(([sec]) => SECTION[sec]), rest = parts.filter(([sec]) => !SECTION[sec]);
    const wide = PHONE.matches ? 2 : UI.clamp(Math.floor((list.clientWidth - 32) / 192), 2, 5);
    if (PHONE.matches) rest.reverse();
    const cols = kit.splitColumns(rest.map(([, rows]) => rows.length + 1.4), wide);
    return [...chips.map(part), ...cols.length ? [h("li", { class: "qb-cols", role: "presentation", style: { "--n": wide } }, cols.map(([a, b]) => h("ul", { role: "presentation" }, rest.slice(a, b).map(part))))] : []];
  }

  const options = () => [...list.querySelectorAll('[role="option"]')];

  function paintSel(quiet) {
    const opts = options();
    opts.forEach((n) => { const on = Number(n.dataset.i) === S.sel; if ((n.getAttribute("aria-selected") === "true") !== on) n.setAttribute("aria-selected", String(on)); });
    const now = opts[S.sel];
    if (now) { input.setAttribute("aria-activedescendant", now.id); if (!quiet) now.scrollIntoView({ block: "nearest" }); }
    else input.removeAttribute("aria-activedescendant");
    head.dataset.nn = S.mode === "find" && S.rows[S.sel] && S.rows[S.sel].kind === "ask" && !S.opening ? "idle" : head.dataset.nn === "think" ? "think" : "idle";
    dlg.toggleAttribute("data-asking", Boolean(S.mode === "find" && !S.opening && S.rows[S.sel] && S.rows[S.sel].kind === "ask"));
    preview();
  }

  function render(keep) {
    if (!S.styled) return;
    const t0 = performance.now(), key = keep && S.rows[S.sel] ? S.rows[S.sel].key : null;
    const got = kit.rankBar(input.value, context()), rule = got.opening ? null : ruleOf(input.value);
    if (rule) { if (/^\s*\?|\?\s*$/.test(input.value)) got.rows.push(rule); else { got.rows.unshift(rule); got.pick = 0; } }
    S.rows = got.rows;
    S.opening = got.opening;
    S.question = got.question;
    const held = key === null ? -1 : S.rows.findIndex((r) => r.key === key);
    S.sel = held >= 0 && S.moved ? held : got.pick;
    dlg.dataset.view = got.opening ? "open" : "list";
    list.replaceChildren(...(got.opening ? openingNodes() : S.rows.map(rowOf).concat(PHONE.matches && S.rows.some((r) => r.kind === "ask") ? [h("li", { class: "qb-own", role: "presentation", "aria-hidden": "true" }, OWN)] : [])));
    if (!keep || !S.moved) list.scrollTop = 0;
    paintSel(!keep || !S.moved);
    paintFoot();
    live();
    S.cost = performance.now() - t0;
    if (!keep) status.textContent = got.opening ? "" : S.rows.length === 1 ? "Enter asks the Neuron." : S.rows.length + " results.";
  }

  const again = () => { if (dlg.open && S.mode === "find") render(true); };

  const STANDS = Boolean(document.querySelector('i[data-defer="standing"]')), RULISH = /\d|\b(?:under|over|above|below|top|bottom|lowest|highest|cheap|cheapest|rich|richest|gainers|losers|insiders?|gamma|percentile|skew|moves with|report)\b/i;
  let engine = null;
  function ruleOf(text) {
    const said = String(text).trim(), K = window.FlowsUI.screenKit;
    if (!STANDS || !/\S\s+\S/.test(said) || !RULISH.test(said)) return null;
    if (!K || !K.standing) { if (!engine) engine = UI.defer("standing-kit", { when: "now" }).then(again); return null; }
    const r = K.standing.readRule(said.replace(/[?\s]+$/, ""));
    return r.ok ? { kind: "rule", key: "=" + r.q, t: null, q: r.q, score: 0, href: "/flows/screen/#q=" + encodeURIComponent(r.q) } : null;
  }

  const seated = (A) => { S.stands = A.state().asks.map((x) => ({ q: x.q, label: x.label, n: x.n, fresh: x.fresh.length, href: A.href(x.q) })); again(); };
  let heard = null;
  function stands() {
    if (!STANDS || (!heard && !/(?:^|;\s*)fn_asks=[1-9]/.test(document.cookie || ""))) return;
    if (!heard) heard = UI.defer("standing", { when: "now" }).then(() => { const A = window.FlowsUI.standing; if (A) A.on(() => seated(A)); return A || null; });
    heard.then((A) => { if (A) A.load().then(() => seated(A)); });
  }

  let rowed = false;
  const reader = () => { rowed = true; return UI.defer("bar-read", { when: "now", el: body, label: "The reading" }).then(() => window.FlowsUI.barRow || null); };
  function live() {
    const asks = S.mode === "find" && !S.opening && (S.question || Boolean(S.rows[S.sel]) && S.rows[S.sel].kind === "ask") && input.value.trim().length > 2, R = window.FlowsUI.barRow;
    if (!R) { if (asks && !rowed) reader().then(live); return; }
    if (S.mode !== "find") return;
    if (asks) R.paint(R.read(input.value), { live: true }); else R.clear();
  }

  function paintFoot() {
    const live = S.live, close = S.session ? F.day(S.session) + " close" : "", stamp = live && live.at ? "Live " + F.time(live.at) + (close ? ", grey at the " + close : "") : close ? "Prices at the " + close : S.reads ? "Prices loading" : "Prices unavailable";
    foot.replaceChildren(h("span", { class: "qb-hints", "aria-hidden": "true" }, kbd("\u21b5"), "open", ...(page === "work" ? [kbd("\u21e7 \u21b5"), "add a pane"] : []), kbd("Tab"), "its functions", kbd("Ctrl \u21b5"), "ask", kbd("Esc"), "close"), h("span", { class: "qb-stamp" }, stamp));
  }

  function spark(c) {
    const W = 268, H = 76, lo = Math.min(...c), hi = Math.max(...c), span = hi - lo || 1;
    const snap = (v) => Math.round(v * 16) / 16, x = (i) => snap(2 + i * (W - 8) / (c.length - 1)), y = (v) => snap(6 + (1 - (v - lo) / span) * (H - 12));
    const d = c.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)).join("");
    const n = s("svg", { class: "qb-spark", viewBox: "0 0 " + W + " " + H, width: W, height: H, role: "img", "aria-label": c.length + " daily closes, from " + F.px(c[0]) + " to " + F.px(c[c.length - 1]) + ", low " + F.px(lo) + ", high " + F.px(hi), "data-tone": tone(c[c.length - 1] - c[0]) });
    s("path", { class: "qb-spark-a", d: d + "L" + x(c.length - 1) + " " + H + "L" + x(0) + " " + H + "Z" }, n);
    s("path", { class: "qb-spark-l", d }, n);
    s("circle", { class: "qb-spark-d", cx: x(c.length - 1), cy: y(c[c.length - 1]), r: 2.6 }, n);
    return n;
  }

  const figure = (label, value, pct, note, shut) => h("div", { class: "qb-fig", "data-shut": shut ? "1" : null }, h("dt", null, label), h("dd", null, value, pct === null || pct === undefined ? null : h("i", { class: "qb-rail", "aria-hidden": "true" }, h("i", { style: { left: UI.clamp(pct, 0, 100) + "%" } })), note ? h("small", null, note) : null));

  function namePane(t) {
    const q = quoteOf(t), nm = S.index.at.has(t) ? S.index.nm[S.index.at.get(t)] : null, c = S.closes.get(t);
    const px = q ? q.px : null, chg = q ? q.chg : null, days = q && q.sig && chg !== null ? Math.log(1 + chg) / q.sig : null;
    const figs = [], shut = Boolean(q && q.live), was = shut && num(q.moved) !== null;
    if (q && num(q.iv30) !== null) figs.push(figure("30-day implied", F.pct(q.iv30, 1), num(q.ivp), [was ? F.pct(q.moved, 1) + " at " + F.day(S.session) : null, num(q.ivp) === null ? null : "above " + F.int(q.ivp) + "% of its year"].filter(Boolean).join(", "), shut && !was));
    if (q && q.iv30 > 0) figs.push(figure("One deviation, 5 sessions", "\u00b1" + F.pct(q.iv30 * Math.sqrt(5 / 252), 1), null, null, shut));
    if (days !== null) figs.push(figure("Move in typical days", F.signed(days, 1), null, null));
    if (q && q.mcap) figs.push(figure("Market value", F.money(q.mcap), null, q.sec, shut));
    const gone = S.live ? F.elapsed(S.session, S.ahead, S.live.session) : 0, due = q && num(q.ed) !== null && gone !== null ? q.ed - gone : null;
    if (due !== null && due >= 0 && S.hz !== null && due <= S.hz) figs.push(figure("Next report", due === 0 ? "this session" : "in " + F.int(due) + (due === 1 ? " session" : " sessions"), null, null));
    return [h("header", { class: "qb-ph" }, markOf(t, 40), h("div", null, h("b", null, t), h("span", null, nm || ""))),
      px === null ? null : h("p", { class: "qb-pp" }, h("b", null, F.px(px)), h("span", { "data-tone": tone(chg) }, chg === null ? "" : F.pct(chg, 2, true))),
      h("div", { class: "qb-ps" }, c && c.c ? spark(c.c) : c && c.why ? h("p", null, c.why) : null, c && c.c ? h("small", null, c.c.length + " closes to " + F.day(c.d)) : null),
      h("dl", { class: "qb-figs" }, figs)];
  }

  const OWN = "Leave out your own positions; a model may read the question.";
  const codePane = (r) => [h("header", { class: "qb-ph" }, tile(r.glyph), h("div", null, h("b", null, r.title), h("span", null, r.needs ? "Type a name after it" : "Opens at once"))), h("p", { class: "qb-says" }, r.says || ""), h("p", { class: "qb-kc" }, kbd(r.code), h("span", null, "opens it from anywhere"))];
  const keepAsking = (q) => {
    const b = h("button", { type: "button", class: "ui-more qb-keep" }, "Keep asking"), said = h("p", { class: "qb-says", role: "status" }, "Asked again after every close, and only the new names are said.");
    b.addEventListener("click", () => {
      b.disabled = true;
      UI.defer("standing", { when: "now" }).then(() => window.FlowsUI.standing.keep(q)).then((r) => { said.textContent = r.ok ? "It stands. The bar lists it from now on." : r.said; b.hidden = r.ok; b.disabled = false; stands(); }, () => { b.disabled = false; });
    });
    return [said, b];
  };
  const rulePane = (r) => [h("header", { class: "qb-ph" }, tile("sliders"), h("div", null, h("b", null, "Screen"), h("span", null, "The names that meet this rule"))), h("p", { class: "qb-says" }, r.q), ...(S.stands.some((x) => x.q === r.q) ? [h("p", { class: "qb-says" }, "It stands already.")] : keepAsking(r.q))];
  const askPane = () => [h("header", { class: "qb-ph" }, h("span", { class: "nn-app is-lg", "aria-hidden": "true" }, glyph("neuron")), h("div", null, h("b", null, "The Neuron"), h("span", null, "Answers with instruments"))),
    h("p", { class: "qb-says" }, "It shows how it read the question, and draws what the site stores."), h("p", { class: "qb-says" }, OWN)];

  function preview() {
    const r = S.rows[S.sel], on = S.mode === "find" && !S.opening && Boolean(r) && !PHONE.matches;
    pane.hidden = !on;
    if (!on) { S.peek = null; return; }
    const id = r.kind === "ask" ? "?" : r.kind === "rule" ? r.key : r.t || "." + r.code;
    if (r.kind === "rule" && S.peek === id) return;
    pane.replaceChildren(...(r.kind === "ask" ? askPane() : r.kind === "rule" ? rulePane(r) : r.t ? namePane(r.t) : codePane(r)).filter(Boolean));
    if (S.peek === id) return;
    S.peek = id;
    clearTimeout(S.peekTimer);
    if (r.t && !r.open && !S.closes.has(r.t)) S.peekTimer = setTimeout(() => closesOf(r.t), 110);
  }

  function closesOf(t) {
    S.closes.set(t, {});
    get("/api/flows/closes?t=" + encodeURIComponent(t)).then((b) => {
      const n = b && b.names && b.names[t];
      S.closes.set(t, n && Array.isArray(n.c) && n.c.length > 1 ? n : { why: b ? "No daily closes stored." : null });
      if (!b) S.closes.delete(t);
      if (S.rows[S.sel] && S.rows[S.sel].t === t) preview();
    });
  }

  const remember = (r) => {
    S.recent = kit.nextRecent(S.recent, r.key);
    document.cookie = kit.recentCookie(S.recent);
  };

  function complete(r) {
    const text = r.kind === "name" ? r.t + " " : r.kind === "code" && r.needs ? r.code + " " : null;
    if (text === null || input.value === text) return false;
    input.value = text;
    S.moved = false;
    render(false);
    return true;
  }

  function follow(href) {
    const to = new URL(href, location.href);
    const same = to.pathname === location.pathname && to.search === location.search && to.hash;
    dlg.close();
    if (same && to.hash === location.hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
    else location.href = to.href;
  }

  const paned = (r) => (r.kind === "code" ? (r.t ? r.t + " " : "") + r.code : r.kind === "name" ? r.t + " PRICE" : input.value.trim());
  function run(r, e) {
    if (!r) return;
    if (desk() && e && e.shiftKey && !e.metaKey && !e.ctrlKey) {
      const text = paned(r);
      dlg.close();
      window.dispatchEvent(new CustomEvent("fx:pane", { detail: { text } }));
      return;
    }
    if (r.kind === "ask") { ask(r.q); return; }
    if (r.needs) { complete(r); input.focus(); return; }
    if (r.kind !== "stand" && r.kind !== "rule") remember(r);
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) { window.open(r.href, "_blank", "noopener"); return; }
    follow(r.href);
  }

  function ask(text) {
    const said = String(text || input.value || "").trim();
    if (!said) { input.focus(); return; }
    input.value = said;
    S.asked = true;
    UI.defer("bar-ask", { when: "now", el: body, label: "The Neuron" }).then(() => { const a = window.FlowsUI.barAsk; if (a) a.ask(said); });
  }

  const ASKED = "#flowsMain, #fxPalA", P = { alt: false, timer: 0, x: 0, y: 0, held: false, n: 0 }, AFTER_MS = 600;
  const define = () => (document.querySelector('i[data-defer="define"]') ? UI.defer("define", { when: "now", el: document.getElementById("flowsMain"), label: "Definitions" }).then(() => window.FlowsUI.define) : Promise.resolve(null));
  const under = (e) => { const D = window.FlowsUI.define; return D ? D.under(e.clientX, e.clientY, e.target) : null; };
  const hold = (on) => document.documentElement.classList.toggle("qb-press", on);
  const typing = (n) => n instanceof Element && Boolean(n.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])"));
  const LAMP_MS = 150;
  let wick = 0;
  const lift = () => { clearTimeout(P.timer); P.timer = 0; hold(false); };

  function gestures() {
    const lamp = () => { P.alt = true; clearTimeout(wick); wick = setTimeout(() => { if (P.alt) define().then((D) => { if (D && P.alt) D.light(true); }); }, LAMP_MS); };
    document.addEventListener("keydown", (e) => {
      if (e.key === "Alt" && !P.alt) { lamp(); return; }
      if (P.alt) { clearTimeout(wick); wick = 0; }
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const at = document.activeElement, on = at && /\d/.test(at.textContent) ? at : at && at.closest("[role=row], tr, li");
      if (!on || on === document.body || !on.closest(ASKED) || !/\d/.test(on.textContent)) return;
      e.preventDefault();
      e.stopPropagation();
      define().then((D) => { if (!D || !D.from(on)) UI.shell.openPalette(); });
    }, true);
    const dark = () => { clearTimeout(wick); if (P.alt) { P.alt = false; if (window.FlowsUI.define) window.FlowsUI.define.light(false); } };
    document.addEventListener("keyup", (e) => { if (e.key === "Alt") dark(); }, true);
    window.addEventListener("blur", dark);
    document.addEventListener("click", (e) => {
      if (P.held) { e.preventDefault(); e.stopPropagation(); return; }
      if (!e.altKey || e.button > 0 || !(e.target instanceof Element) || !e.target.closest(ASKED)) return;
      const [x, y, n] = [e.clientX, e.clientY, e.target];
      e.preventDefault();
      e.stopPropagation();
      define().then((D) => { if (D) D.at(D.under(x, y, n)); });
    }, true);
    document.addEventListener("pointerdown", (e) => {
      P.held = false;
      P.n += 1;
      if (e.pointerType !== "touch" || !e.isPrimary || !(e.target instanceof Element)) return;
      const n = under(e);
      if (!n) return;
      P.x = e.clientX;
      P.y = e.clientY;
      hold(true);
      P.timer = setTimeout(() => { lift(); P.held = window.FlowsUI.define.at(n); if (P.held && navigator.vibrate) navigator.vibrate(8); }, 480);
    }, { passive: true });
    document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && e.altKey !== P.alt) (e.altKey ? lamp : dark)(); if (P.timer && Math.hypot(e.clientX - P.x, e.clientY - P.y) > 9) lift(); }, { passive: true });
    const done = () => { lift(); if (P.held) setTimeout((n) => { if (P.n === n) P.held = false; }, AFTER_MS, P.n); };
    for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, done, { passive: true });
    document.addEventListener("scroll", () => { if (P.timer) lift(); }, { passive: true, capture: true });
    document.addEventListener("contextmenu", (e) => { if (P.timer || P.held) e.preventDefault(); });
    if (window.matchMedia("(pointer: coarse)").matches) define();
  }

  const NAMES_MS = 400;
  let held = null;
  function enter(e) {
    const go = () => { held = null; run(S.rows[S.sel], e); };
    if (S.index.n > 0 || !UI.asset || empty()) { go(); return; }
    if (held) return;
    const text = input.value, open = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey };
    held = Promise.race([S.reads || read(), UI.asset.load(), new Promise((ok) => setTimeout(ok, NAMES_MS))]).then(() => { held = null; if (!dlg.open || S.mode !== "find" || input.value !== text) return; if (!S.moved) render(true); run(S.rows[S.sel], open); });
  }
  const empty = () => input.value.trim() === "";
  const columns = () => S.opening && !PHONE.matches;

  function sideways(dir) {
    const opts = options(), now = opts[S.sel];
    if (!now) return;
    const a = now.getBoundingClientRect(), mid = a.top + a.height / 2;
    let best = null, near = Infinity;
    opts.forEach((n) => {
      const b = n.getBoundingClientRect();
      if (dir > 0 ? b.left < a.right - 4 : b.right > a.left + 4) return;
      const d = Math.abs(b.left - a.left) * 4 + Math.abs(b.top + b.height / 2 - mid);
      if (d < near) { near = d; best = Number(n.dataset.i); }
    });
    if (best !== null) { S.sel = best; S.moved = true; paintSel(); }
  }

  const step = (d) => { S.sel = UI.clamp(S.sel + d, 0, S.rows.length - 1); S.moved = true; paintSel(); };

  function onKey(e) {
    if (e.isComposing) return;
    const up = PHONE.matches ? 1 : -1, blank = input.value === "";
    if (e.key === "Escape" && window.FlowsUI.barRow && window.FlowsUI.barRow.menu()) return;
    if (e.key === "Escape" && !blank) { e.preventDefault(); if (document.querySelector("#fxPop:popover-open")) UI.closeInfo(); else if (!returned()) dlg.close(); return; }
    if (e.key === "Enter") {
      e.preventDefault();
      if (S.mode === "answer") { if (window.FlowsUI.barAsk) window.FlowsUI.barAsk.ask(input.value.trim()); return; }
      if (e.ctrlKey || e.metaKey) { ask(input.value); return; }
      enter(e);
      return;
    }
    if (S.mode !== "find") return;
    if (e.key === "ArrowDown") { e.preventDefault(); step(-up); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(up); }
    else if (e.key === "PageDown") { e.preventDefault(); step(-up * 8); }
    else if (e.key === "PageUp") { e.preventDefault(); step(up * 8); }
    else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && blank && columns()) { e.preventDefault(); sideways(e.key === "ArrowRight" ? 1 : -1); }
    else if (e.key === "Tab" && !e.shiftKey && !blank && S.rows[S.sel] && complete(S.rows[S.sel])) e.preventDefault();
  }

  const returned = () => S.mode === "find" && S.asked && Boolean(window.FlowsUI.barAsk) && window.FlowsUI.barAsk.back();

  function mode(next) {
    S.mode = next;
    dlg.dataset.mode = next;
    list.hidden = next !== "find";
    input.setAttribute("aria-expanded", String(next === "find"));
    foot.hidden = next !== "find";
    if (next === "find") render(false); else { pane.hidden = true; input.removeAttribute("aria-activedescendant"); }
    if (next === "find" && S.opening && window.FlowsUI.barRow) window.FlowsUI.barRow.clear();
  }

  function fit() {
    const vv = window.visualViewport;
    if (!PHONE.matches || !vv) { dlg.style.removeProperty("--qb-h"); dlg.style.removeProperty("--qb-t"); return; }
    dlg.style.setProperty("--qb-h", Math.round(vv.height) + "px");
    dlg.style.setProperty("--qb-t", Math.round(vv.offsetTop) + "px");
  }

  function opened(text) {
    S.moved = false;
    S.recent = kit.readRecent(document.cookie);
    fit();
    read();
    stands();
    if (S.mode !== "find" && text === null) { input.select(); return; }
    if (text === null) input.value = "";
    mode("find");
  }

  input.addEventListener("input", () => { S.moved = false; if (S.mode !== "find") mode("find"); else render(false); });
  input.addEventListener("keydown", onKey);
  send.addEventListener("click", () => ask(input.value));
  list.addEventListener("click", (e) => {
    const li = e.target.closest('[role="option"]');
    if (!li) return;
    const r = S.rows[Number(li.dataset.i)];
    if (e.defaultPrevented || (r.href && (e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0))) { if (r.href && r.kind !== "stand" && r.kind !== "rule") remember(r); return; }
    e.preventDefault();
    run(r);
  });
  list.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || (e.movementX === 0 && e.movementY === 0)) return;
    const li = e.target.closest('[role="option"]');
    if (li && Number(li.dataset.i) !== S.sel) { S.sel = Number(li.dataset.i); S.moved = true; paintSel(true); }
  });
  $("fxPalX").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("cancel", (e) => { if (returned()) e.preventDefault(); });
  dlg.addEventListener("close", () => { UI.closeInfo(); clearTimeout(S.peekTimer); });
  dlg.addEventListener("fx:open", (e) => opened(e.detail ? e.detail.text : null));
  if (window.visualViewport) for (const t of ["resize", "scroll"]) window.visualViewport.addEventListener(t, () => { if (dlg.open) fit(); });
  PHONE.addEventListener("change", () => { fit(); again(); });
  if (page === "ticker" && subjectOf()) { S.recent = kit.nextRecent(S.recent, subjectOf()); document.cookie = kit.recentCookie(S.recent); }

  const bar = Object.freeze({
    open: (text) => UI.shell.openPalette(text),
    ask: (text) => { UI.shell.openPalette(String(text || "")); ask(text); },
    close: () => dlg.close(),
    mode, follow, reader, status: (text) => { status.textContent = text; },
    names: () => S.index, recents: () => [...new Set(S.recent.map((k) => kit.splitKey(k).t).filter(Boolean))], quote: quoteOf, codes: () => S.codes, page, subject: subjectOf,
    stats: () => ({ cost: S.cost, rows: S.rows.length, sel: S.sel, mode: S.mode }),
  });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bar }));
  gestures();
  if (UI.asset) { const has = UI.asset.rows && UI.asset.rows().size; if (has) reindex(); }
  Promise.all(styles).then(() => {
    S.styled = true;
    const sent = dlg.sent;
    input.onkeydown = dlg.sent = null;
    if (!dlg.open) return;
    const typed = input.value;
    opened(typed || null);
    if (sent && typed) onKey(sent);
  });
})();
