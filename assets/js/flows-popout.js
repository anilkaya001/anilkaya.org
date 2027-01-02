(() => {
  "use strict";

  const DASH = "\u2014", RETAKE_MS = 5000, LIVE_CAP = 400;
  const num = (v) => { const x = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN; return Number.isFinite(x) ? x : null; };
  const instant = (v) => { const n = num(v); if (n !== null) return n > 0 ? (n < 1e12 ? n * 1000 : n) : null; const t = typeof v === "string" ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };
  const keyOf = (r) => [r.oc || [r.t, r.cp, r.k, r.exp].join("/"), r.spanStart].join("|");
  const SHORT = { "Consumer Discretionary": "Discretionary", "Communication Services": "Comms", "Information Technology": "Technology", "Consumer Staples": "Staples", "Basic Materials": "Materials", "Financial Services": "Financials", "Consumer Cyclical": "Cyclical", "Consumer Defensive": "Defensive", "No sector in the universe": "No sector", "Sector not read yet": "Sector pending", "The universe could not be read": "Sector unread" };
  const ENDS = { bull: 1, bear: -1 };

  function ways(rows, build) {
    const by = new Map();
    for (const r of rows) if (r && typeof r.t === "string" && r.t.trim()) { const t = r.t.trim().toUpperCase(), a = by.get(t); if (a) a.push(r); else by.set(t, [r]); }
    const out = [];
    for (const [t, own] of by) {
      const m = build(own), label = new Map(m.layers.flat().map((n) => [n.id, n.full || n.label]));
      for (const p of m.paths) out.push({ key: p.key, ids: p.ids, t, sector: label.get(p.ids[0]), side: label.get(p.ids[1]).replace(" \u00b7 ", ", "), end: label.get(p.ids[3]), v: p.v, tone: ENDS[p.lean] || 0 });
    }
    return out.sort((a, b) => b.v - a.v || (a.key < b.key ? -1 : 1));
  }

  function through(list, id, drawn) {
    if (id === null) return list;
    const layer = "sin".indexOf(id.charAt(0)), at = layer < 0 ? 3 : layer;
    if (!id.endsWith(":~")) return list.filter((p) => p.ids[at] === id);
    const seen = new Set(drawn[at].map((n) => n.id));
    return list.filter((p) => !seen.has(p.ids[at]));
  }

  function answer(m, F) {
    const top = m && m.total ? m.layers[0].filter((n) => n.id !== "s:~").sort((a, b) => b.v - a.v)[0] : null;
    if (!top) return null;
    const by = new Map();
    for (const p of m.paths) if (p.ids[0] === top.id && p.ids[2] !== "n:~") by.set(p.ids[2], (by.get(p.ids[2]) || 0) + p.v);
    const lead = [...by].sort((a, b) => b[1] - a[1])[0], bull = top.bull / top.v, name = (top.full || top.label).split(":")[0];
    return [[SHORT[name] || name, 1], [" took "], [F.pct(top.v / m.total, 0), 1], [" of the sided premium, " + (bull >= 0.6 ? "bullish" : bull <= 0.4 ? "bearish" : "mixed")], ...(lead && m.layers[0].length > 1 ? [["; "], [lead[0].slice(2), 1], [" led it."]] : [["."]])];
  }

  function held(rows, t, F) {
    const out = [];
    for (const r of rows) {
      if (!r || typeof r.t !== "string" || r.t.trim().toUpperCase() !== t) continue;
      const prem = num(r.prem), cp = r.cp === "C" || r.cp === "P" ? r.cp : null, sp = cp && prem > 0 ? F.askSplit(r) : null;
      const up = sp ? (cp === "C" ? sp.ask : sp.bid) : 0, down = sp ? (cp === "C" ? sp.bid : sp.ask) : 0, none = prem > 0 ? Math.max(0, prem - up - down) : 0;
      out.push({ key: keyOf(r), t, cp, k: num(r.k), exp: typeof r.exp === "string" && /^\d{4}-\d{2}-\d{2}/.test(r.exp) ? r.exp.slice(0, 10) : null, at: instant(r.spanStart), prem, lean: up + down > 0 ? (up - down) / prem : null, lo: prem > 0 ? (up - down - none) / prem : null, hi: prem > 0 ? (up - down + none) / prem : null });
    }
    return out.sort((a, b) => (b.prem || 0) - (a.prem || 0) || (a.key < b.key ? -1 : 1));
  }

  const pure = Object.freeze({ instant, keyOf, ways, through, answer, held });
  if (typeof document === "undefined") { globalThis.__FlowsPopoutTest = pure; return; }

  const UI = window.FlowsUI, $ = (id) => document.getElementById(id), host = $("pnNetHost");
  if (!host || !UI) return;
  const { h, F } = UI, L = UI.lux, T = UI.luxTable, OWNER = "network-popout";
  const at = { root: $("pn"), say: $("pnSay"), last: $("pnLast"), meta: $("pnMeta"), status: $("pnStatus"), list: $("pnHost"), count: $("pnCount"), clear: $("pnClear"), more: $("pnMore"), box: $("pnList"), body: $("pnBody"), wins: $("pnWins"), wcap: $("pnWinCap"), whost: $("pnWinHost"), wcount: $("pnWinCount"), wmore: $("pnWinMore") };
  const popped = /(?:[#;=])w=[0-9a-f]{16}(?:;|$)/.test(location.hash || "");
  const S = { base: null, live: new Map(), rows: [], sectors: null, unread: false, node: null, want: null, mode: "lean", ways: [], state: "pending" };
  const href = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);
  let beam = null, stop = 0, topped = null;

  function quiet(state, title, why) {
    S.state = state;
    at.root.dataset.state = state;
    at.say.replaceChildren(title);
    at.last.textContent = at.meta.textContent = at.count.textContent = "";
    at.more.hidden = at.clear.hidden = at.wins.hidden = at.wcap.hidden = true;
    at.box.removeAttribute("data-own");
    at.status.textContent = title + " " + why;
    if (table) table.set([]);
    if (beam) beam.take(null, { state, reason: why });
    else host.replaceChildren(h("p", { class: "pw-none", "data-empty": state }, why));
  }

  const cell = T ? T.cell : null;
  const columns = (w) => [
    cell.name({ min: w > 560 ? 170 : 76, fr: w > 560 ? 1.4 : 0.8, firm: w > 560 }),
    w > 420 ? { k: "sc", t: "Sector", l: true, min: 92, w: "minmax(92px, 1fr)", p: 3, by: (r) => r.sector, first: "asc", f(n, r) { const s = String(r.sector || DASH).split(":")[0]; T.put(n, SHORT[s] || s); } } : null,
    { k: "sd", t: "Side", l: true, min: 92, w: "minmax(92px, 0.9fr)", p: 1, by: (r) => r.side, first: "asc", f(n, r) { T.put(n, r.side); } },
    S.mode === "dte" ? { k: "en", t: "Expiry", l: true, min: 70, w: "minmax(70px, 0.7fr)", p: 2, by: (r) => r.end, first: "asc", f(n, r) { T.put(n, r.end); } } : null,
    cell.text((r) => (r.tone > 0 ? "\u25b2 " : r.tone < 0 ? "\u25bc " : "") + F.money(r.v), { k: "v", t: "Premium", min: 68, p: 0, by: (r) => r.v, tone: true }),
    w > 340 ? cell.text((r) => F.pct(r.v / S.sided, 1), { k: "sh", t: "Share", min: 42, p: 4, by: (r) => r.v, said: "Share of the premium with a stated side" }) : null,
  ];
  const said = (r) => r.t + ", " + r.side + ", " + F.money(r.v) + ", " + (r.tone > 0 ? "bullish" : "bearish") + " by convention";
  const tint = (el, r) => { const n = el.querySelector('[data-k="v"]'); if (n) T.attr(n, "data-tone", r.tone > 0 ? "up" : r.tone < 0 ? "down" : null); };
  const table = T ? T.table(at.list, {
    label: "Paths of the flow network", key: (r) => r.key, href: (r) => href(r.t), said: (r) => said(r) + (popped ? ". Shows it in the window that opened this one." : ". Opens its page."), mark: tint, fill: [24, 28], sorts: true,
    pick(r) { if (!popped) return false; choose("n:" + r.t, true); return true; },
    peek(r) { if (beam) beam.look(r ? "n:" + r.t : null); }, cols: columns, count: (n) => at.box.style.setProperty("--n", String(n)),
    fit(shown, total) { const n = total - shown; at.more.hidden = n <= 0; if (n > 0) at.more.textContent = "+" + F.int(n) + (n === 1 ? " more path" : " more paths"); at.count.textContent = total ? F.int(shown) + (shown < total ? " of " + F.int(total) : "") : ""; },
  }) : null;

  const expiry = (exp) => (exp ? F.day(exp) + (S.day && Date.parse(exp) - Date.parse(S.day) > 300 * 864e5 ? " \u2019" + exp.slice(2, 4) : "") : null);
  const contract = (r) => [expiry(r.exp), r.k === null ? DASH : F.strike(r.k) + (r.cp || "")].filter(Boolean).join(" ");
  const wins = T ? T.table(at.whost, {
    label: "Windows of the selected name", key: (r) => r.key, href: (r) => href(r.t), said: (r) => r.t + " " + contract(r) + ", " + F.money(r.prem) + (r.at === null ? "" : ", " + F.time(r.at)), fill: [24, 28], sorts: true,
    cols: () => [
      cell.text((r) => (r.at === null ? null : F.time(r.at, false)), { k: "at", t: "TRT", l: true, min: 36, w: "36px", p: 0, by: (r) => r.at, said: "Start of the window, T\u00fcrkiye time" }),
      cell.text((r) => contract(r), { k: "ct", t: "Contract", l: true, min: 112, w: "minmax(112px, 1.4fr)", p: 0 }),
      cell.range((r) => ({ v: r.lean, lo: r.lo, hi: r.hi, why: "No premium in this window has a stated side" }), { min: 62, w: "minmax(62px, 1fr)", half: 1, p: 1, by: (r) => r.lean, said: "Bullish right, bearish left, by convention; brackets hold the premium with no side" }),
      cell.text((r) => (r.prem === null ? null : F.money(r.prem)), { k: "pr", t: "Premium", min: 60, p: 0, by: (r) => r.prem }),
    ],
    fit(shown, total) { const n = total - shown; at.wcount.textContent = F.int(shown) + (n > 0 ? " of " + F.int(total) : ""); at.wmore.hidden = n <= 0; if (n > 0) { at.wmore.textContent = "+" + F.int(n) + (n === 1 ? " more window" : " more windows"); at.wmore.href = "/flows/now/#l=A:t=" + encodeURIComponent(S.node.slice(2)); } },
  }) : null;

  at.more.addEventListener("click", () => {
    const box = L.sheet({ title: "Every path of the network", meta: F.int(S.ways.length) + " paths, " + F.money(S.sided), wide: true, onClose: () => box.el.remove() }), inner = h("div", { class: "pw-all" });
    box.body.append(inner);
    box.open(at.more);
    T.table(inner, { label: "Every path of the network", key: (r) => r.key, href: (r) => href(r.t), said, mark: tint, scroll: true, sorts: true, cols: columns }).set(S.ways);
  });
  at.clear.addEventListener("click", () => choose(null, true));

  const sectorOf = () => (S.sectors ? (t) => (S.sectors.has(t) ? S.sectors.get(t) : null) : () => undefined);
  function rows() {
    const m = beam && beam.model();
    if (!table || !m) return;
    if (S.node !== topped) { topped = S.node; at.body.scrollTop = 0; }
    const own = through(S.ways, S.node, m.layers), n = S.node === null ? null : m.layers.flat().find((x) => x.id === S.node);
    const who = n && S.node.startsWith("n:") && S.node !== "n:~" ? held(S.rows, S.node.slice(2), F) : [];
    at.box.toggleAttribute("data-own", who.length > 0);
    at.box.style.setProperty("--w", String(Math.min(12, who.length)));
    at.wins.hidden = at.wcap.hidden = !who.length;
    table.set(own);
    wins.set(who);
    at.clear.hidden = S.node === null;
    if (n) at.clear.replaceChildren(h("span", null, h("b", null, SHORT[n.full || n.label] || (n.full || n.label).split(":")[0].replace(" \u00b7 ", ", ")), ", " + F.money(n.v)), UI.glyph("x"));
  }

  function choose(id, own) {
    if (id !== null && beam && !beam.select(id)) { S.want = id; if (!own) return; } else S.want = null;
    if (id === null && beam) beam.select(null);
    const moved = id !== S.node;
    S.node = id;
    rows();
    if (own && moved) tell(id);
  }
  function tell(id) {
    if (!linked || id === null || id.endsWith(":~")) return;
    if (id.startsWith("n:")) K.emit(OWNER, { kind: "ticker", value: id.slice(2), source: "network" });
    else if (id.startsWith("s:")) { const n = beam.model().layers[0].find((x) => x.id === id); if (n) K.emit(OWNER, { kind: "sector", value: n.full || n.label, source: "network" }); }
  }

  function paint() {
    if (!beam || !S.rows.length) return;
    beam.take({ rows: S.rows, sessionDate: S.day }, null);
    const m = beam.model();
    if (!m || !m.total) { quiet("quiet", "No flagged premium has a stated side.", "There is nothing to route in this read."); return; }
    S.sided = m.total;
    S.ways = ways(S.rows, (own) => window.FlowsUI.net.model(own, { out: S.mode, names: 24, groups: 14, session: S.day, sectorOf: sectorOf(), unread: S.unread }));
    const ids = (id) => m.layers.flat().find((n) => n.id === id), kept = S.want || S.node;
    if (kept && ids(kept)) { beam.select(kept); S.node = kept; S.want = null; } else if (S.node && !ids(S.node)) { S.want = S.node; S.node = null; }
    S.state = at.root.dataset.state = "ok";
    rows();
    const words = (parts) => (parts || []).map(([text, strong]) => (strong ? h("b", null, text) : text)), up = m.paths.reduce((s, p) => s + (p.bull || 0), 0), dn = m.paths.reduce((s, p) => s + (p.bear || 0), 0), all = m.flagged, names = new Set(S.rows.filter((r) => r && typeof r.t === "string" && r.t.trim()).map((r) => r.t.trim().toUpperCase())).size;
    at.say.replaceChildren(...words(answer(m, F)));
    at.last.replaceChildren(...words([["Bullish "], [F.pct(up / all, 0) + " to " + F.pct(1 - dn / all, 0), 1], [" of all flagged."]]));
    at.meta.textContent = [F.day(S.day), S.rows.length + " windows", names + (names === 1 ? " name" : " names")].join(" \u00b7 ");
    at.status.textContent = S.rows.length + " flagged windows, " + F.money(m.total) + " with a stated side of " + F.money(all) + (S.base && S.base.readAt ? ", read " + F.when(S.base.readAt, Date.now()) : "") + ".";
  }

  function gather() {
    const kept = S.base ? S.base.rows : [], day = S.base ? S.base.sessionDate || null : null, by = new Map(kept.map((r) => [keyOf(r), r]));
    const dayOf = (r) => { const t = instant(r.spanStart); return t === null ? null : F.etDay(t); };
    const later = [...S.live.values()].map(dayOf).filter((d) => d && (!day || d > day)).sort().pop() || null;
    if (later) by.clear();
    for (const [k, r] of S.live) if (dayOf(r) === (later || day)) { const was = by.get(k); if (!was || (num(r.prem) || 0) > (num(was.prem) || 0)) by.set(k, r); }
    S.day = later || day || (kept.length ? dayOf(kept[0]) : null);
    S.rows = [...by.values()];
  }
  function show() {
    gather();
    if (!S.rows.length) { quiet("empty", "Nothing is flagged in this read.", "A quiet market, not a failure."); return; }
    paint();
  }

  const K = UI.link, linked = Boolean(K && typeof K.join === "function" && typeof K.emit === "function");
  function join() {
    if (!linked) return;
    K.join(OWNER, {
      kinds: ["ticker", "sector"],
      on(sel) {
        if (!sel || (sel.kind !== "ticker" && sel.kind !== "sector") || sel.value === null || sel.value === undefined) return;
        if (sel.kind === "ticker") { choose("n:" + sel.value, false); return; }
        const m = beam.model(), n = m && m.layers[0].find((x) => x.id !== "s:~" && (x.full === sel.value || x.label === sel.value));
        if (n) choose(n.id, false);
      },
    });
  }

  const get = (path) => fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((res) => {
    if (res.status === 401) { location.replace("/flows/"); return null; }
    if (!res.ok) throw Error("HTTP " + res.status);
    const ff = typeof UI.freshFrom === "function" ? UI.freshFrom(res) : null;
    return res.json().then((body) => { if (!body || typeof body !== "object") throw Error("not a payload"); return { body, ff }; });
  });
  function pull() {
    if (document.hidden) return Promise.resolve();
    return get("/api/flows/flowalerts").then((got) => {
      if (!got) return;
      const { body, ff } = got;
      UI.freshness({ ...(ff ? { ff } : {}), readAt: body.readAt, sessionDate: body.sessionDate, generatedAt: body.generatedAt, source: "live:alerts" });
      if (body.status === "pending") { quiet("pending", "Nothing is published yet.", "The windows arrive once the session has begun."); return; }
      if (!Array.isArray(body.rows)) throw Error("no rows in the answer");
      S.base = body;
      show();
    }).catch((error) => { if (S.state === "ok") return; quiet("unavailable", "The network could not be read.", (error && error.message ? error.message : "The request did not complete") + ". The page asks again by itself."); });
  }

  if (!L || !T || typeof UI.defer !== "function") { quiet("unavailable", "This window needs the current design.", "Open it again from Market."); return; }

  const sectors = get("/api/flows/universe?cols=t,sec").then((got) => (got ? got.body : null)).catch(() => null);
  const rt = UI.rt && typeof UI.rt.connect === "function" ? UI.rt.connect({ topics: ["fl"] }) : null;
  if (rt && typeof rt.on === "function") rt.on("fl", (c) => {
    if (!c || !Array.isArray(c.rows)) return;
    for (const r of c.rows) if (r && typeof r.t === "string") { const k = keyOf(r), was = S.live.get(k); if (!was || (num(r.prem) || 0) >= (num(was.prem) || 0)) { S.live.delete(k); S.live.set(k, r); } }
    while (S.live.size > LIVE_CAP) S.live.delete(S.live.keys().next().value);
    if (!stop && S.live.size) stop = setTimeout(() => { stop = 0; if (beam) show(); }, S.state === "ok" ? RETAKE_MS : 0);
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pull(); });
  setInterval(() => { if (S.state !== "ok") pull(); }, 60000);
  if (UI.asset && typeof UI.asset.load === "function") UI.asset.load().catch(() => {});

  UI.defer("net", { when: "now", el: host, label: "The flow network" }).then(() => UI.defer("netbeam", { when: "now", el: host, label: "The flow network" })).then(() => sectors).then((u) => {
    beam = window.FlowsUI.netBeam.mount(host, { on(id, mode) { const turned = mode !== S.mode; S.mode = mode; const moved = id !== S.node; S.node = id; S.want = null; if (turned) paint(); else rows(); if (moved) tell(id); } });
    beam.sectors(u);
    if (u && u.status === "ok" && Array.isArray(u.t) && Array.isArray(u.sec) && Array.isArray(u.sectors)) S.sectors = new Map(u.t.map((t, i) => [String(t).toUpperCase(), Number.isInteger(u.sec[i]) ? u.sectors[u.sec[i]] || null : null]));
    else S.unread = true;
    if (typeof ResizeObserver === "function") new ResizeObserver(() => requestAnimationFrame(() => { const want = S.want || S.node; if (want && beam.model()) { if (beam.select(want)) { S.node = want; S.want = null; } else { S.want = want; S.node = null; } rows(); } })).observe(host);
    return pull();
  }).then(() => {
    join();
    if (typeof UI.heartbeat === "function") UI.heartbeat({ keys: ["alerts"], nightly: ["flowalerts"], page: "network", onChange: (changed) => { if (changed.some((k) => k === "live:alerts" || k === "flowalerts")) pull(); } });
  }).catch((error) => quiet("unavailable", "The network could not be drawn.", (error && error.message ? error.message : "Its script did not load") + "."));

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { popout: Object.freeze({ net: () => beam, chosen: () => S.node, ways: () => S.ways }) }));
})();
