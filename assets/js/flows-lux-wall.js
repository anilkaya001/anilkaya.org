(() => {
  "use strict";

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const known = (xs) => (Array.isArray(xs) ? xs.filter((v) => num(v) !== null) : []);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const YEAR = Math.sqrt(252), FUNDS = "Funds", LEAD = ["SPY", "QQQ", "IWM", "DIA"], ROW = 24, HEAD = 52, GAP = 14, LEAST = 92;

  function median(xs) {
    const v = known(xs).sort((a, b) => a - b), m = v.length >> 1;
    return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null;
  }

  function columns(u) {
    const out = {}, cols = (u && u.cols) || {}, units = (u && u.units) || {};
    for (const k of Object.keys(cols)) {
      const scale = Array.isArray(units[k]) ? num(units[k][1]) : null;
      if (scale && Array.isArray(cols[k])) out[k] = cols[k].map((v) => (num(v) === null ? null : v / scale));
    }
    return out;
  }

  function groups(u, roster, focus, strips) {
    if (!u || u.status !== "ok" || !Array.isArray(u.t) || !Array.isArray(u.sec)) return [];
    const C = columns(u), at = (k, i) => (C[k] ? num(C[k][i]) : null), by = new Map(), seen = new Set(u.t);
    const put = (name, row) => { if (!by.has(name)) by.set(name, []); by.get(name).push(row); };
    u.t.forEach((t, i) => {
      const iv = at("iv30p", i), chg = at("chg", i);
      put((u.sectors || [])[u.sec[i]] || FUNDS, { t, chg, m: iv !== null && iv > 0 && chg !== null ? chg / (iv / YEAR) : null, cap: at("mcap", i), ed: at("ed", i) });
    });
    const depth = (roster && roster.sessionDate === u.sessionDate && roster.depth) || {}, rows = (focus && focus.status === "ok" && focus.sessionDate === u.sessionDate && focus.rows) || {}, lit = (strips && strips.session === u.sessionDate && Array.isArray(strips.fields) && strips.rows) || {}, ci = strips && Array.isArray(strips.fields) ? strips.fields.indexOf("chg") : -1;
    const day = (t) => (rows[t] ? num(rows[t].chg) : null) ?? (ci >= 0 && Array.isArray(lit[t]) ? num(lit[t][ci]) : null);
    for (const t of Object.keys(depth)) if (!seen.has(t) && /^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)) put(FUNDS, { t, chg: day(t), m: null, cap: null, ed: null });
    const out = [...by].map(([name, list]) => {
      const first = (r) => (name === FUNDS ? (LEAD.indexOf(r.t) + LEAD.length + 1) % (LEAD.length + 1) : 0);
      list.sort((a, b) => (name === FUNDS ? (a.chg === null) - (b.chg === null) : 0) || first(a) - first(b) || (b.cap === null ? -1 : b.cap) - (a.cap === null ? -1 : a.cap) || (a.t < b.t ? -1 : 1));
      const moved = list.filter((r) => r.chg !== null);
      return { name, rows: list, cap: list.reduce((a, r) => a + (r.cap || 0), 0), up: moved.length ? moved.filter((r) => r.chg > 0).length / moved.length : null, mid: median(list.map((r) => r.m)) };
    });
    return out.sort((a, b) => (b.name === FUNDS) - (a.name === FUNDS) || b.cap - a.cap || (a.name < b.name ? -1 : 1));
  }

  function seatOf(u, t) {
    const i = u && u.status === "ok" && Array.isArray(u.t) ? u.t.indexOf(t) : -1, at = (cols) => Object.fromEntries(Object.entries(cols).map(([k, xs]) => [k, num(xs[i])]));
    return i < 0 ? null : { v: 1, ticker: t, status: "ok", lite: true, depth: "universe", sessionDate: u.sessionDate, generatedAt: u.generatedAt, sector: (u.sectors || [])[(u.sec || [])[i]] || null, n: u.n, rank: i + 1, u: at(columns(u)), pct: at(u.pct || {}), why: "pending", gate: null };
  }

  function plan(W, H, all, open) {
    if (open) { const sub = W < 760 ? 1 : Math.max(1, Math.floor((W + 26) / 340)); return { across: sub, cols: [{ span: sub, parts: [{ g: open, sub, rows: Math.ceil(open.rows.length / sub) }] }] }; }
    if (W < 760) return { across: 1, cols: all.map((g) => ({ span: 1, parts: [{ g, sub: 3, rows: 4 }] })) };
    const tall = (g) => HEAD + g.rows.length * ROW, room = Math.floor((W + GAP) / (LEAST + GAP)), rows = Math.max(3, Math.floor((H - HEAD) / ROW)), at = (g) => all.indexOf(g), bins = [];
    for (const g of all.filter((x) => tall(x) <= H).sort((x, y) => tall(y) - tall(x) || at(x) - at(y))) {
      const bin = bins.find((q) => q.h + GAP + tall(g) <= H);
      if (bin) { bin.list.push(g); bin.h += GAP + tall(g); } else bins.push({ list: [g], h: tall(g) });
    }
    const big = all.filter((g) => tall(g) > H).map((g) => ({ g, sub: 1 })), hidden = (q) => q.g.rows.length - q.sub * rows;
    if (bins.length + big.length > room) { const half = Math.max(3, Math.floor(((H - GAP) / 2 - HEAD) / ROW)); return { across: Math.ceil(all.length / 2), cols: all.map((g) => ({ span: 1, parts: [{ g, sub: 1, rows: half }] })) }; }
    for (let left = room - bins.length - big.length; left > 0; left--) {
      const most = big.reduce((x, q) => (hidden(q) > (x ? hidden(x) : 0) ? q : x), null);
      if (!most) break;
      most.sub++;
    }
    const cols = bins.map((q) => ({ at: Math.min(...q.list.map(at)), span: 1, parts: q.list.slice().sort((x, y) => at(x) - at(y)).map((g) => ({ g, sub: 1, rows: g.rows.length })) }))
      .concat(big.map((q) => ({ at: at(q.g), span: q.sub, parts: [{ g: q.g, sub: q.sub, rows }] }))).sort((x, y) => x.at - y.at);
    return { across: cols.reduce((n, c) => n + c.span, 0), cols };
  }

  const shown = (g, p) => { const cap = p.rows * p.sub; return g.rows.length > cap ? { list: g.rows.slice(0, cap - 1), more: g.rows.length - cap + 1 } : { list: g.rows, more: 0 }; };
  const BRIEF = Object.freeze({ "Consumer Cyclical": "Cyclical", "Consumer Defensive": "Defensive", "Financial Services": "Financials", "Communication Services": "Comms", "Basic Materials": "Materials" });
  const lit = (m) => (num(m) === null ? 0.72 : 0.56 + 0.44 * clamp(Math.abs(m) / 1.5, 0, 1));

  const STRIP = Object.freeze([
    { id: "day", col: "chg", label: "Day", zero: true, say: (v, F) => F.pct(v, 2, true), tone: (v) => (v > 0 ? "up" : v < 0 ? "down" : "flat"), lead: "Every line is one name\u2019s change; the bracket is one implied day." },
    { id: "iv", col: "iv30", label: "Implied", unit: "30d", say: (v, F) => F.pct(v, 1), tone: () => "ice", lead: "Thirty-day implied volatility." },
    { id: "rv", col: "rv20", label: "Realised", unit: "21d", say: (v, F) => F.pct(v, 1), lead: "The feed\u2019s realised volatility." },
    { id: "vrp", col: "vrp", label: "IV \u2212 RV", unit: "pts", zero: true, say: (v, F) => F.signed(v * 100, 1), lead: "Implied less realised volatility, in points." },
    { id: "ts", col: "ts", label: "Term", unit: "30d/90d", zero: true, say: (v, F) => F.pct(v, 1, true), lead: "Thirty-day over ninety-day implied volatility, less one." },
    { id: "gex", col: "gexAdv", label: "Dealer \u03b3", unit: "of volume", zero: true, say: (v, F) => F.pct(v, 2, true), tone: (v) => (v < 0 ? "amber" : "ice"), lead: "Dealer gamma per 1% move, over a normal day\u2019s dollar volume." },
    { id: "rvol", col: "rvol", label: "Volume", unit: "of usual", say: (v, F) => F.px(v, 1) + "\u00d7", lead: "Shares traded against the usual day." },
    { id: "si", col: "si", label: "Short", unit: "of float", say: (v, F) => F.pct(v, 1), lead: "Shares sold short, as a share of the float." },
    { id: "rsi", col: "rsi", label: "RSI", unit: "14d", lo: 0, hi: 100, say: (v) => String(Math.round(v)), lead: "The relative strength index." },
  ]);

  function reach(xs, v, k) {
    const s = known(xs).concat(v).sort((a, b) => a - b), q = (p) => s[Math.round((s.length - 1) * p)], a = Math.min(q(0.02), v), b = Math.max(q(0.98), v), pad = (b - a) * 0.02;
    return k ? { lo: Math.min(a - pad, 0), hi: Math.max(b + pad, 0) } : { lo: a - pad, hi: b + pad };
  }

  function cells(card, C, M) {
    const { F, place, placed, quant } = M, u = (card && card.u) || {}, out = [];
    for (const c of STRIP) {
      const v = num(u[c.col]), xs = C[c.col] || [];
      if (v === null || known(xs).length < 20) continue;
      const r = place(xs, v), one = c.id === "day" && num(u.iv30p) !== null && u.iv30p > 0 ? u.iv30p / YEAR : null, n = one === null ? null : Math.abs(v) / one, say = (q) => c.say(q, F);
      out.push({ id: c.id, label: c.label, unit: c.unit || "", fig: say(v), v, tone: c.tone ? c.tone(v) : "white", rug: xs, zero: !!c.zero, k: r ? 0.35 + 0.65 * Math.abs(2 * r.p - 1) : 0.5, ...(c.hi === undefined ? reach(xs, v, c.zero) : { lo: c.lo, hi: c.hi }), refs: [], jaws: one === null ? null : [-one, one],
        note: n === null ? placed(r) : (n < 0.05 ? "<0.1" : F.px(n, 1)) + " implied days", lead: c.lead,
        facts: [n === null ? null : ["Against the screen", placed(r)], ["Median", say(quant(xs, 0.5))], ["Middle half", say(quant(xs, 0.25)) + " to " + say(quant(xs, 0.75))], ["Lowest", say(quant(xs, 0))], ["Highest", say(quant(xs, 1))], ["Names", String(known(xs).length)]].filter(Boolean) });
    }
    return out;
  }

  const DECK = Object.freeze([
    ["Volatility", "implied, 30 days", [["In its own year", "ivp", (v) => Math.round(v) + " of 100", 0, 100], ["Over one day", "dIv1d", (v, F) => F.signed(v * 100, 1)], ["Over one week", "dIv1w", (v, F) => F.signed(v * 100, 1)], ["7d over 30d", "fs", (v, F) => F.pct(v, 1, true)]]],
    ["Size of a move", "of its price", [["Typical day", "sig", (v, F) => "\u00b1" + F.pct(v, 2)], ["True range", "atr", (v, F) => F.pct(v, 1)], ["Implied, 5 sessions", "iv30", (v, F) => "\u00b1" + F.pct(v * Math.sqrt(5 / 252), 1)], ["Implied, 21 sessions", "iv30", (v, F) => "\u00b1" + F.pct(v * Math.sqrt(21 / 252), 1)]]],
    ["Dealers", "of a day\u2019s volume", [["Delta per 1%", "dex", (v, F) => F.pct(v, 0, true)], ["Vanna per 1%", "vanna", (v, F) => F.pct(v, 2, true)], ["Flow delta", "dDelta", (v, F) => F.pct(v, 2, true)]]],
    ["Flow and trend", "this session", [["Premium tilt", "tilt", (v, F) => F.pct(v, 0, true)], ["Less its sector", "secDiv", (v, F) => F.pct(v, 0, true)], ["In its bands", "bb", (v, F) => F.pct(v, 0)], ["Next report", "ed", (v) => Math.round(v) + (Math.round(v) === 1 ? " session" : " sessions")]]],
  ]);

  function deck(card, C, M) {
    const u = (card && card.u) || {}, F = M.F;
    return DECK.map(([title, sub, rows]) => ({ title, sub, rows: rows.map(([k, col, say, lo, hi]) => {
      const v = num(u[col]), xs = C[col] || [];
      if (v === null || known(xs).length < 20) return null;
      const signed = known(xs).some((q) => q < 0), r = M.place(xs, v);
      return { k, v, fig: say(v, F), xs, zero: signed, ...(hi === undefined ? reach(xs, v, signed) : { lo, hi }), said: M.placed(r), k1: r ? 0.35 + 0.65 * Math.abs(2 * r.p - 1) : 0.5 };
    }).filter(Boolean) })).filter((d) => d.rows.length);
  }

  const model = Object.freeze({ amongOf, seatOf, columns, groups, plan, shown, lit, cells, deck, median, FUNDS });
  function amongOf(u, t) {
    const names = u && u.status === "ok" && Array.isArray(u.t) ? u.t : [], C = columns(u), at = names.indexOf(t), col = (k, i) => (C[k] ? num(C[k][i]) : null), list = [];
    names.forEach((n, i) => { const x = col("iv30", i), y = col("rv20", i); if (x > 0 && y > 0) list.push({ t: n, x, y, cap: col("mcap", i) || 0, me: i === at, kin: at >= 0 && i !== at && u.sec[i] === u.sec[at] }); });
    return { list, me: list.find((p) => p.me) || null, sector: at >= 0 ? (u.sectors || [])[u.sec[at]] || FUNDS : null, over: list.length ? list.filter((p) => p.x > p.y).length / list.length : null };
  }

  if (typeof document === "undefined") { globalThis.__WallTest = model; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxWall) return;
  const { h, s, F, DASH } = UI, { rule, toneOf, stage, svgIn, point, f1, f3 } = L, $ = (id) => document.getElementById(id);
  const src = document.querySelector('i[data-defer="wall"][data-css]');
  const styled = new Promise((done) => {
    if (!src) { done(true); return; }
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = src.dataset.css; l.onload = () => done(true); l.onerror = () => done(false);
    document.head.append(l);
  });
  const get = (u) => fetch(u, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const M = { F, place: UI.luxName.model.place, placed: UI.luxName.model.placed, quant: UI.luxName.model.quant };
  const href = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);
  const nameOf = (t) => (UI.asset && UI.asset.name(t)) || "";
  const pct = (v) => (num(v) === null ? DASH : F.pct(v, 2, true));

  async function wall(host, o) {
    const [u, roster, focus, strips] = await Promise.all([get("/api/flows/universe?cols=t,sec,chg,iv30p,mcap,ed"), get("/api/flows/roster"), get("/api/flows/focus"), get("/api/flows/lk?k=strips"), UI.asset ? UI.asset.load().catch(() => null) : null, styled]);
    const all = groups(u, roster, focus, strips), total = all.reduce((a, g) => a + g.rows.length, 0), S = { open: null, all: new Set(), key: "", at: [0, 0] };
    if (!total) return false;
    const day = new Date(u.sessionDate + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    const rest = o.why || total + " names at " + day + "\u2019s close, largest first. Brighter is a larger move.";
    const say = h("p", { class: "lw-say", role: "status" }, rest), back = h("button", { class: "ft-gbtn lw-back", type: "button", hidden: true, onclick: () => drill(null) }, "All sectors"), box = h("div", { class: "lw-box" });
    const tell = (r) => { say.textContent = r ? r.t + (nameOf(r.t) ? " " + nameOf(r.t) : "") + ", " + pct(r.chg) + (r.m === null ? "" : ", " + (Math.abs(r.m) < 0.05 ? "<0.1" : F.px(Math.abs(r.m), 1)) + " implied days") + (r.ed === null ? "" : ", reports in " + r.ed + (r.ed === 1 ? " session" : " sessions")) + "." : S.open ? S.open + ", " + all.find((g) => g.name === S.open).rows.length + " names: value, move in implied days, change." : rest; };
    const retry = o.retry ? h("button", { class: "ft-gbtn", type: "button", onclick: () => location.reload() }, "Retry") : null;
    const tool = document.querySelector("a[data-screen-nav]"), sift = tool && !o.retry ? h("a", { class: "ft-gbtn lw-sift", href: tool.getAttribute("href"), title: "Filter these names by any measure" }, "Screener") : null;
    host.classList.add("lw");
    host.replaceChildren(h("header", { class: "lw-h" }, h("div", { class: "lw-t", id: "ftPickerT", role: "heading", "aria-level": "1" }, o.title), say, retry, back, sift), box);

    const line = (r, named) => { const a = h("a", { class: "lw-r" + (named ? " is-named" : ""), href: href(r.t), tabindex: "-1", "data-tone": r.chg === null ? null : toneOf(r.chg), style: { "--k": f3(lit(r.m)) }, title: [nameOf(r.t), r.chg === null ? "its change is not in the screen" : ""].filter(Boolean).join(", ") || null, "aria-label": r.t + (nameOf(r.t) ? ", " + nameOf(r.t) : "") + ", " + (r.chg === null ? "its change is not in the screen" : pct(r.chg)) }, h("b", null, r.t), named ? h("span", null, nameOf(r.t)) : null, named ? h("em", null, r.cap === null ? "" : F.money(r.cap)) : null, named ? h("em", null, r.m === null ? "" : r.m !== 0 && Math.abs(r.m) < 0.05 ? "<0.1" : F.signed(r.m, 1)) : null, h("i", null, pct(r.chg))); a.lwr = r; return a; };
    function block(p, phone) {
      const g = p.g, cut = S.open || (phone && S.all.has(g.name)) ? { list: g.rows, more: 0 } : shown(g, p), spread = known(g.rows.map((r) => r.m)), plot = spread.length > 5 || !phone ? h("span", { class: "lx-plot lw-m", "aria-hidden": "true" }) : null;
      const whole = !S.open && !cut.more && !S.all.has(g.name), press = whole || S.open ? { role: "heading", "aria-level": "2" } : { type: "button", tabindex: "-1", "aria-label": g.name + ", " + g.rows.length + " names" + (g.up === null ? "" : ", " + F.pct(g.up, 0) + " up") + (cut.more ? ", show them all" : ", show fewer"), onclick: () => (phone ? (S.all.has(g.name) ? S.all.delete(g.name) : S.all.add(g.name), draw(true)) : drill(g.name)) };
      const top = h(whole || S.open ? "div" : "button", { class: "lw-ch", title: g.name, ...press },
        h("b", null, S.open || phone ? g.name : BRIEF[g.name] || g.name), h("i", null, String(g.rows.length)), h("span", { class: "lw-up" }, g.up === null ? "" : F.pct(g.up, 0) + " up"));
      const list = h("div", { class: "lw-rows", style: { "--r": String(p.rows), "--s": String(p.sub) } }, cut.list.map((r) => line(r, !!S.open)), cut.more ? h("button", { class: "lw-more", type: "button", tabindex: "-1", "aria-label": cut.more + " more in " + g.name, onclick: () => (phone ? (S.all.add(g.name), draw(true)) : drill(g.name)) }, "+" + cut.more) : null);
      if (spread.length > 5) requestAnimationFrame(() => rule(plot, { lo: -3, hi: 3, rug: spread.filter((m) => Math.abs(m) <= 3), v: g.mid, tone: toneOf(g.mid), k: 0.7, fill: true, zero: true, refs: [{ v: 0, tall: 4 }] }));
      return h("section", { class: "lw-c", "aria-label": g.name }, top, plot, list);
    }
    function draw(force) {
      const W = box.clientWidth, phone = W < 760, H = window.innerHeight - Math.round(box.getBoundingClientRect().top + window.scrollY) - 10, one = S.open ? all.find((g) => g.name === S.open) : null, p = plan(W, H, all, one), key = [S.open, phone, ...p.cols.map((c) => c.span + ":" + c.parts.map((q) => q.rows).join("+"))].join();
      if (!W || (!force && key === S.key)) return;
      const held = box.contains(document.activeElement);
      S.key = key;
      box.dataset.open = one ? "1" : "0";
      box.style.setProperty("--c", String(p.across));
      box.replaceChildren(...p.cols.map((c) => h("div", { class: "lw-col", style: { "--n": String(c.span) } }, c.parts.map((q) => block(q, phone)))));
      seat(S.at[0], S.at[1], held);
    }
    const lanes = () => [...box.children].map((c) => [...c.querySelectorAll("button.lw-ch, .lw-r, .lw-more")]);
    function seat(c, i, focused) {
      const L2 = lanes(), col = L2[clamp(c, 0, L2.length - 1)];
      if (!col) return;
      for (const n of box.querySelectorAll('[tabindex="0"]')) n.tabIndex = -1;
      const n = col[clamp(i, 0, col.length - 1)];
      S.at = [L2.indexOf(col), col.indexOf(n)];
      n.tabIndex = 0;
      if (focused) n.focus();
    }
    function drill(name) { S.open = name; S.at = [0, 0]; back.hidden = !name; tell(null); draw(true); window.scrollTo(0, 0); const n = box.querySelector('[tabindex="0"]'); if (n) n.focus({ preventScroll: true }); }
    const from = (e) => { const a = e.target instanceof Element ? e.target.closest(".lw-r") : null; return a ? a.lwr : null; };
    box.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") tell(from(e)); });
    box.addEventListener("pointerleave", () => tell(null));
    box.addEventListener("focusin", (e) => { const n = e.target; lanes().forEach((col, c) => { const i = col.indexOf(n); if (i >= 0 && n.tabIndex !== 0) seat(c, i, false); }); tell(from(e)); });
    box.addEventListener("focusout", () => tell(null));
    box.addEventListener("keydown", (e) => {
      const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      if (step) { e.preventDefault(); seat(S.at[0] + step[0], S.at[1] + step[1], true); }
      else if (e.key === "Home" || e.key === "End") { e.preventDefault(); seat(S.at[0], e.key === "Home" ? 0 : 1e6, true); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !host.isConnected || host.hidden || document.querySelector("dialog[open]")) return;
      const t = e.target;
      if (t instanceof Element && t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "Escape" && S.open) { drill(null); return; }
      if (!/^[A-Za-z]$/.test(e.key)) return;
      e.preventDefault();
      UI.shell.openPalette();
      const q = $("fxPalQ");
      if (q) { q.value = e.key.toUpperCase(); q.dispatchEvent(new Event("input")); }
    });
    draw(true);
    if (window.ResizeObserver) new ResizeObserver(() => draw(false)).observe(box);
    window.addEventListener("resize", () => draw(false));
    return true;
  }

  const held = { u: null, with: new Map() };
  const screen = () => held.u || (held.u = get("/api/flows/universe"));
  const seat = (t) => screen().then((u) => seatOf(u, t));
  const panel = (d) => h("article", { class: "ftg-card lw-card", id: "lw-" + d.title.toLowerCase().replace(/\W+/g, "-"), "aria-label": d.title }, h("div", { class: "ftg-ch" }, h("h3", null, d.title), h("span", { class: "ftg-sub" }, d.sub)), h("div", { class: "lw-list", role: "list" }, d.body));

  function measures(d) {
    return panel({ ...d, body: d.rows.map((r) => {
      const plot = h("span", { class: "lx-plot", "aria-hidden": "true" });
      requestAnimationFrame(() => rule(plot, { lo: r.lo, hi: r.hi, rug: r.xs, v: r.v, k: r.k1, fill: true, zero: r.zero, refs: r.zero ? [{ v: 0, tall: 4 }] : [] }));
      return h("span", { class: "lw-q", role: "listitem", title: r.said }, h("span", null, r.k), plot, h("b", null, r.fig), h("span", { class: "visually-hidden" }, ", " + r.said));
    }) });
  }

  async function partners(ticker) {
    if (!held.with.has(ticker)) held.with.set(ticker, get("/api/flows/relations?t=" + encodeURIComponent(ticker)));
    const r = await held.with.get(ticker), list = r && r.status === "ok" && Array.isArray(r.partners) ? r.partners.filter((p) => p && typeof p.t === "string" && num(p.r) !== null) : [];
    return list.length ? panel({ title: "Moves with", sub: "beyond the market", body: list.slice(0, 5).map((p) => h("a", { class: "lw-q", role: "listitem", href: href(p.t) }, h("span", null, p.t), h("span", { class: "lw-bar", "aria-hidden": "true", style: { "--w": f3(clamp(Math.abs(p.r), 0, 1)) } }), h("b", null, F.px(p.r, 2)))) }) : null;
  }

  async function among(el, t) {
    const [u] = await Promise.all([screen(), styled]), A = amongOf(u, t), xs = A.list.flatMap((p) => [p.x, p.y]);
    if (!el.isConnected || el.hidden || el.querySelector(".lw-field") || !A.me || A.list.length < 100) return false;
    const lo = Math.log(M.quant(xs, 0.004)), hi = Math.log(M.quant(xs, 0.996)), day = F.day(u.sessionDate), two = (p) => "implied " + F.pct(p.x, 1) + ", realised " + F.pct(p.y, 1);
    const rest = A.list.length + " names, " + day + ". Options price more than the last month moved for " + F.pct(A.over, 0) + " of them.", told = h("p", { class: "lw-told", role: "status" }, rest), plot = h("div", { class: "lx-plot lw-field" });
    const tell = (p) => { told.textContent = p ? p.t + (nameOf(p.t) ? " " + nameOf(p.t) : "") + ": " + two(p) + "." : rest; };
    let near = () => null;
    el.classList.add("lw-among");
    el.append(h("h3", null, "Implied against realised"), told, plot);
    stage(plot, (host, W, H) => {
      const svg = svgIn(host, W, H, "Implied against realised volatility of " + A.list.length + " names. " + t + ": " + two(A.me) + "."), x0 = 34, y1 = H - 20, X = (v) => x0 + (clamp(Math.log(v), lo, hi) - lo) / (hi - lo) * (W - x0 - 10), Y = (v) => y1 - (clamp(Math.log(v), lo, hi) - lo) / (hi - lo) * (y1 - 12), dots = (list) => list.map((p) => "M" + f1(X(p.x)) + " " + f1(Y(p.y)) + "h.01").join("");
      for (const v of [0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2].filter((q) => Math.log(q) > lo && Math.log(q) < hi)) {
        s("path", { class: "lx-hair", d: "M" + x0 + " " + f1(Y(v)) + "H" + (W - 10) + "M" + f1(X(v)) + " 12V" + y1 }, svg);
        s("text", { class: "lx-tx-3", x: x0 - 6, y: f1(Y(v) + 4), "text-anchor": "end", text: F.pct(v, 0) }, svg);
        s("text", { class: "lx-tx-3", x: f1(X(v)), y: H - 5, "text-anchor": "middle", text: F.pct(v, 0) }, svg);
      }
      s("path", { class: "lw-even", d: "M" + x0 + " " + y1 + "L" + (W - 10) + " 12" }, svg);
      s("text", { class: "lx-tx-3", x: x0 + 8, y: 26, text: "moved more than priced" }, svg);
      s("text", { class: "lx-tx-3", x: W - 18, y: y1 - 10, "text-anchor": "end", text: "priced for more than it moved" }, svg);
      s("path", { class: "lw-dots", d: dots(A.list.filter((p) => !p.kin && !p.me)) }, svg);
      s("path", { class: "lw-dots is-kin", d: dots(A.list.filter((p) => p.kin)) }, svg);
      point(svg, X(A.me.x), Y(A.me.y), { r: 4.5 });
      const taken = [];
      for (const p of [A.me].concat(A.list.filter((q) => q.kin).sort((a, b) => b.cap - a.cap).slice(0, W < 500 ? 5 : 14))) {
        const w = p.t.length * 7.4 + 4, right = X(p.x) + 9 + w < W, a = right ? X(p.x) + 8 : X(p.x) - 8 - w, y = Y(p.y) + 4, box = [a, y - 11, a + w, y + 3];
        if (y < 14 || taken.some((b) => a < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
        taken.push(box);
        s("text", { class: (p.me ? "lx-tx-1" : "lx-tx-2") + " ln-over", x: f1(right ? a : a + w), y: f1(y), "text-anchor": right ? "start" : "end", text: p.t }, svg);
      }
      near = (x, y) => { let best = null, d = 196; for (const p of A.list) { const q = (X(p.x) - x) ** 2 + (Y(p.y) - y) ** 2; if (q < d) { d = q; best = p; } } return best; };
    });
    const under = (e) => { const r = plot.getBoundingClientRect(); return near(e.clientX - r.left, e.clientY - r.top); };
    plot.addEventListener("pointermove", (e) => { const p = under(e); tell(p); plot.style.cursor = p ? "pointer" : ""; });
    plot.addEventListener("pointerleave", () => tell(null));
    plot.addEventListener("click", (e) => { const p = under(e); if (p && !p.me && !matchMedia("(pointer: coarse)").matches) location.assign(href(p.t)); else tell(p); });
    return true;
  }

  async function lite(card, hosts) {
    const [u, more] = await Promise.all([screen(), partners(card.ticker), styled]);
    if (!hosts.strip.isConnected) return false;
    const C = u && u.status === "ok" && u.sessionDate === card.sessionDate ? columns(u) : {};
    const T = UI.luxName.now(card), was = T ? T.was + " \u00b7 " : "";
    const row = cells(card, C, M).map((c) => ({ ...c, was: Boolean(T), note: was + c.note })), list = deck(card, C, M).map(measures).concat(more ? [more] : []);
    UI.luxName.cells(hosts.strip, row, null, "Against every name in the screen");
    hosts.cards.replaceChildren(h("div", { class: "ftg-cards-in", style: { "--n": String(list.length || 1) } }, list));
    return row.length > 0;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxWall: Object.freeze({ wall, lite, among, seat, model }) }));
})();
