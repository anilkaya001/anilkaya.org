(() => {
  "use strict";

  const known = (v) => typeof v === "number" && Number.isFinite(v);
  const clampTo = (v, a, b) => Math.max(a, Math.min(b, v));

  function step(x) {
    if (!(x > 0)) return 1;
    const p = 10 ** Math.floor(Math.log10(x)), m = x / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  function ticks(lo, hi, n) {
    const by = step((hi - lo) / n), at = [];
    for (let i = Math.ceil(lo / by - 1e-9); i * by <= hi + by * 1e-9; i++) at.push(i === 0 ? 0 : i * by);
    return { by, at };
  }

  function spread(tags, gap, top, floor) {
    const t = tags.slice().sort((a, b) => a.y - b.y || (a.o || 0) - (b.o || 0));
    if (!t.length) return t;
    t[0].y = Math.max(top, t[0].y);
    for (let i = 1; i < t.length; i++) t[i].y = Math.max(t[i].y, t[i - 1].y + gap);
    if (t[t.length - 1].y > floor) for (let i = t.length - 1; i >= 0; i--) t[i].y = Math.min(t[i].y, floor - gap * (t.length - 1 - i));
    return t;
  }

  function rebase(v) {
    const b = v.find(known);
    return v.map((x) => (known(x) && b ? x / b - 1 : null));
  }

  function curved(pts) {
    const n = pts.length, at = (p) => (Math.round(p[0] * 10) / 10) + " " + (Math.round(p[1] * 10) / 10);
    if (n < 2) return "";
    if (n === 2) return "M" + at(pts[0]) + "L" + at(pts[1]);
    let d = "M" + at(pts[0]);
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const l = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3;
      const d1 = l(p0, p1), d2 = l(p1, p2), d3 = l(p2, p3);
      const c1 = [0, 1].map((k) => (i === 0 ? p1[k] : (d1 * d1 * p2[k] - d2 * d2 * p0[k] + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1[k]) / (3 * d1 * (d1 + d2))));
      const c2 = [0, 1].map((k) => (i === n - 2 ? p2[k] : (d3 * d3 * p1[k] - d2 * d2 * p3[k] + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2[k]) / (3 * d3 * (d3 + d2))));
      d += "C" + at(c1) + " " + at(c2) + " " + at(p2);
    }
    return d;
  }

  const pure = Object.freeze({ step, ticks, spread, rebase, curved });
  if (typeof document === "undefined") { globalThis.__BenchTest = pure; return; }

  const U = window.FlowsUI, L = U && U.lux, T = U && U.luxTable;
  if (!L || !T || U.bench) return;
  const { h, s, F, DASH } = U, { beam, point, pathOf, smooth, runs, svgIn, stage, f1 } = L;
  const PHONE = matchMedia("(max-width: 899.98px)"), WIDE = matchMedia("(min-width: 2000px)");
  const $ = (id) => document.getElementById(id);

  async function json(url) {
    try {
      const r = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
      return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : null };
    } catch { return { ok: false, status: 0, body: null }; }
  }

  function views(root, o = {}) {
    const tabs = [...root.querySelectorAll('[role="tab"][data-v]')], names = tabs.map((t) => t.dataset.v), panels = [...root.querySelectorAll('[role="tabpanel"][data-v]')];
    const params = () => new URLSearchParams(location.hash.replace(/^#/, "")), real = (v) => (names.includes(v) ? v : (o.alias || {})[v] || null);
    let at = null;
    function go(asked, user) {
      const to = real(asked) || names[0];
      if (to !== at) {
        at = to;
        root.dataset.view = to;
        for (const t of tabs) { const on = t.dataset.v === to; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
        for (const p of panels) p.hidden = p.dataset.v !== to;
      }
      if (user) { const q = params(); q.set("view", to); history.replaceState(null, "", "#" + q); }
      if (o.show) o.show(to, asked, user === true);
    }
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => go(t.dataset.v, true));
      t.addEventListener("keydown", (e) => {
        const j = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
        if (j === null) return;
        e.preventDefault();
        go(names[j], true);
        tabs[j].focus();
      });
    });
    addEventListener("hashchange", () => { const v = params().get("view"); if (v && real(v)) go(v, false); });
    return { go, start: () => go(params().get("view") || "", false), get at() { return at; }, param: (k) => params().get(k), set(k, v) { const q = params(); if (v) q.set(k, v); else q.delete(k); history.replaceState(null, "", "#" + q); } };
  }

  let dlg = null;
  function sheet(title, note, fill) {
    if (!dlg) {
      const x = h("button", { type: "button", class: "lx-ib", "aria-label": "Close", onclick: () => dlg.close() }, U.glyph("x"));
      dlg = h("dialog", { class: "bx-sheet", "aria-labelledby": "bxSheetT" }, h("header", { class: "ui-mod-h" }, h("h2", { class: "ui-mod-t", id: "bxSheetT" }), h("span", { class: "lx-meta" }), h("span", { class: "ui-mod-sp" }), x), h("div", { class: "bx-sheet-b", tabindex: "0", role: "region", "aria-labelledby": "bxSheetT" }));
      dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
      ($("flowsMain") || document.body).append(dlg);
    }
    const body = dlg.lastChild;
    dlg.querySelector("h2").textContent = title;
    dlg.querySelector(".lx-meta").textContent = note || "";
    body.replaceChildren();
    if (!dlg.open) dlg.showModal();
    body.scrollTop = 0;
    fill(body);
    return dlg;
  }

  const span = (a, b) => (a && b ? F.day(F.trtDay(a)) + " " + F.time(a, false) + " to " + F.day(F.trtDay(b)) + " " + F.time(b) : "");
  const more = (text, onclick, label) => h("button", { type: "button", class: "ui-more", "aria-haspopup": "dialog", "aria-label": label || null, onclick }, text);
  const shut = () => { if (dlg && dlg.open) dlg.close(); };
  function whole(id, title, note, make, rows, host) {
    const go = more("", () => sheet(title, typeof note === "function" ? note() : note, (body) => make(body, null).set(rows())));
    const pane = $(id);
    go.hidden = true;
    if (pane.bxMore) pane.bxMore.remove();
    pane.bxMore = go;
    pane.querySelector(".ui-mod-h").append(go);
    return make(host || $(id + "B"), (shown, n) => { go.hidden = shown >= n; go.textContent = "+" + (n - shown) + " more"; go.setAttribute("aria-label", n - shown + " more: " + title); });
  }

  function say(id, text, right, again) {
    const box = $(id + "Say");
    if (!box) return;
    box.classList.toggle("is-again", !!again);
    box.firstChild.textContent = text ? text.replace(/\b([A-Z][a-z]{2}) (\d{1,2})\b/g, "$1\u00a0$2") : "\u2060";
    box.lastChild.replaceChildren(...(Array.isArray(right) ? right : right ? [right] : []));
  }

  function rest(node, text) { if (!node) return; node.bxRest = text || ""; node.title = node.bxRest; if (!node.bxRead) node.textContent = node.bxRest; }
  function read(node, text) { if (!node) return; node.bxRead = text || ""; node.textContent = node.bxRead || node.bxRest || ""; if (node.bxRead) node.dataset.read = "1"; else delete node.dataset.read; }

  function absent(host, text, retry) {
    delete host.dataset.wait;
    host.replaceChildren(h("p", { class: "bx-none" }, h("b", { "aria-hidden": "true" }, DASH), " ", text, retry ? " " : null, retry ? h("button", { type: "button", class: "ui-more", onclick: retry }, "Retry") : null));
  }
  const present = (host) => { delete host.dataset.wait; const n = host.querySelector(":scope > .bx-none"); if (n) n.remove(); };
  const wait = (host) => { present(host); host.dataset.wait = "1"; };

  function scrub(host, o) {
    let at = null;
    const set = (i, keyed) => {
      const n = o.count(), to = i === null || !n ? null : clampTo(i, 0, n - 1);
      if (to === at) return;
      at = to;
      const said = o.at(at);
      if (keyed && said) U.announce(said);
    };
    const from = (e) => set(o.near(e.clientX - host.getBoundingClientRect().left), false);
    host.classList.add("bx-scrub");
    host.tabIndex = 0;
    host.setAttribute("role", "group");
    host.setAttribute("aria-label", o.label);
    host.addEventListener("pointermove", from);
    host.addEventListener("pointerdown", from);
    host.addEventListener("pointerleave", () => set(null, false));
    host.addEventListener("pointercancel", () => set(null, false));
    host.addEventListener("blur", () => set(null, false));
    host.addEventListener("keydown", (e) => {
      const n = o.count(), i = at === null ? n - 1 : at;
      const to = e.key === "ArrowRight" ? i + (at === null ? 0 : 1) : e.key === "ArrowLeft" ? i - (at === null ? 0 : 1) : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : e.key === "Escape" ? null : undefined;
      if (to === undefined) return;
      e.preventDefault();
      set(to, true);
    });
    return { clear: () => set(null, false), get at() { return at; } };
  }

  function months(svg, dates, X, H, x1) {
    let held = "", last = -99;
    dates.forEach((d, i) => {
      const m = String(d).slice(0, 7);
      if (m === held) return;
      const x = Math.round(X(i)) + 0.5;
      if (held && x < x1 - 14 && x - last > 30) {
        s("path", { class: "lx-hair", d: `M${x} 0V${H - 2}` }, svg);
        s("text", { class: "lx-tx-3", x: x + 5, y: H - 4, text: F.day(d).slice(0, 3) }, svg);
        last = x;
      }
      held = m;
    });
  }

  function scale(g, y, text, pts, H) {
    const wide = text.length * 6 + 8, hit = (at) => pts.some((p, i) => { const q = pts[i + 1]; if (p[0] > wide) return false; return Math.abs(p[1] - at + 4) < 9 || (q && (p[1] - at + 4) * (q[1] - at + 4) < 0); });
    const at = [y - 4, y + 12].find((v) => v > 9 && v < H && !hit(v));
    if (at !== undefined) s("text", { class: "lx-tx-3", x: 0, y: f1(at), text }, g);
  }

  function trace(g, pts, o) {
    const path = o.curve ? smooth : pathOf;
    for (const part of runs(pts)) {
      const a = part[0], z = part[part.length - 1], d = path(part);
      if (part.length < 2) { point(g, a[0], a[1], { tone: o.tone, r: 0.9, k: 0 }); continue; }
      if (o.under) s("path", { d: d + `L${f1(z[0])} ${o.base}L${f1(a[0])} ${o.base}Z`, fill: o.under }, g);
      beam(g, d, o);
    }
    return pts.filter(Boolean);
  }

  const lastOf = (v) => { for (let i = v.length - 1; i >= 0; i--) if (known(v[i])) return v[i]; return null; };

  function lines(host, o = {}) {
    let d = null, lead = null, P = null, cross = null;
    const pct = (v) => F.pct(v, 1, true), node = o.read || null;
    const parts = () => (d ? d.series.map((x) => ({ ...x, r: d.raw ? x.v : rebase(x.v) })).filter((x) => x.r.filter(known).length > 1) : []);
    const show = (v) => (d.raw ? d.raw(v) : pct(v));
    const own = stage(host, draw);
    function draw(el, W, H) {
      P = null;
      cross = null;
      const S = parts();
      if (!S.length) return;
      const n = Math.max(...S.map((x) => x.r.length)), ends = S.map((x) => lastOf(x.r)), wide = Math.max(...S.map((x) => x.name.length)) * 5.7, num = Math.max(...ends.map((v) => show(v).length)) * 6.2;
      const tag = Math.min(W * 0.46, 14 + wide + 8 + num), x1 = W - tag, foot = 15, all = S.flatMap((x) => x.r.filter(known)).concat(d.raw ? [] : 0);
      const lo = Math.min(...all), hi = Math.max(...all), X = (i) => i / (n - 1) * (x1 - 4), Y = (v) => 9 + (hi - v) / ((hi - lo) || 1) * (H - foot - 16);
      const svg = svgIn(el, W, H, ""), g = s("g", null, svg);
      months(g, d.dates, X, H, x1);
      const place = (x) => x.r.map((v, i) => (known(v) ? [X(i + n - x.r.length), Y(v)] : null)), at = (x) => place(x).filter(Boolean);
      const t = ticks(lo, hi, Math.max(2, Math.floor(H / 74)));
      for (const v of t.at) {
        const y = Math.round(Y(v)) + 0.5;
        s("path", { class: v === 0 && !d.raw ? "lx-ref" : "lx-hair", d: `M0 ${y}H${f1(x1)}` }, g);
        if (v !== 0 || d.raw) for (const q of [d.raw ? d.raw(v) : F.pct(v, t.by < 0.01 ? 1 : 0, true)]) scale(g, y, q, S.flatMap(at), H - foot);
      }
      const top = lead && S.some((x) => x.k === lead) ? lead : d.top || S[0].k;
      for (const x of S.filter((q) => q.k !== top)) trace(g, place(x), { tone: "flat", w: 1.1, k: 0 });
      const Pt = trace(g, place(S.find((q) => q.k === top)), { tone: "white", w: 1.5, k: 0.7 }), e = Pt[Pt.length - 1];
      point(g, e[0], e[1], { tone: "white", r: 2.2 });
      for (const q of spread(S.map((x, i) => ({ k: x.k, name: x.name, v: ends[i], y0: Y(ends[i]), y: Y(ends[i]), o: i })), 14, 8, H - foot - 4)) {
        const on = q.k === top;
        s("path", { class: "lx-hair", d: `M${f1(x1 + 1)} ${f1(q.y0)}L${f1(x1 + 9)} ${f1(q.y)}` }, g);
        s("text", { class: on ? "lx-tx-1" : "lx-tx-3", x: f1(x1 + 12), y: f1(q.y + 4), text: q.name }, g);
        s("text", { class: on ? "lx-tx-1" : "lx-tx-2", x: W, y: f1(q.y + 4), "text-anchor": "end", text: show(q.v) }, g);
      }
      host.setAttribute("aria-label", (d.label || "Lines") + ": " + S.map((x, i) => x.name + " " + show(ends[i])).join(", ") + ". Arrow keys read each session.");
      cross = s("g", { "aria-hidden": "true" }, svg);
      P = { S, n, X, Y, H, foot, top, W, x1 };
    }
    function mark(i) {
      if (!P || !cross) return null;
      cross.replaceChildren();
      if (i === null) { read(node, null); return null; }
      const x = Math.round(P.X(i)) + 0.5, val = (q) => q.r[i - (P.n - q.r.length)];
      s("path", { class: "lx-rule-r", d: `M${x} 0V${P.H - P.foot}` }, cross);
      const said = P.S.filter((q) => (P.S.length <= 4 || q.k === P.top) && known(val(q)));
      for (const q of said) point(cross, P.X(i), P.Y(val(q)), { tone: "white", r: q.k === P.top ? 2.6 : 1.8, k: q.k === P.top ? 0.8 : 0 });
      const text = F.day(String(d.dates[i]).slice(0, 10)) + "  " + said.map((q) => q.name + " " + show(val(q))).join("  ");
      read(node, text);
      return text;
    }
    const hand = scrub(host, { label: o.label || "Chart", count: () => (P ? P.n : 0), near: (x) => (P ? Math.round(x / Math.max(1e-6, P.X(1) - P.X(0))) : null), at: mark });
    return {
      set(next) { d = next; hand.clear(); own.set(draw); },
      hot(k) { if (lead === k) return; lead = k; hand.clear(); own.set(draw); },
      get data() { return d; },
    };
  }

  const tall = (coarse) => coarse || flow();
  function headScale(host, key, sig, draw) {
    const c = host.querySelector('.lx-th [data-k="' + key + '"]'), w = c ? c.clientWidth : 0;
    if (!w || c.bxSig === w + "|" + sig) return;
    c.bxSig = w + "|" + sig;
    const svg = s("svg", { class: "lx-mk", width: w, height: 14, viewBox: "0 0 " + w + " 14", "aria-hidden": "true", focusable: "false" });
    draw(svg, w);
    c.replaceChildren(svg);
  }
  function stacked(get) {
    return (n, r) => {
      const d = get(r) || {};
      if (!n.bxA) { n.bxA = h("b"); n.bxB = h("small"); n.replaceChildren(n.bxA, n.bxB); n.classList.add("is-two"); if (n.classList.contains("is-l")) n.classList.add("is-first"); }
      T.put(n.bxA, d.a);
      n.bxB.hidden = d.b === "";
      T.put(n.bxB, d.b, d.tone);
    };
  }

  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekday = (d) => DAYS[new Date(d + "T00:00:00Z").getUTCDay()];
  const dated = (d) => weekday(d) + " " + F.day(d);

  const TIDY = [[/^Conference (?:Bd|Board) - /i, ""], [/\bIdx\b/gi, "index"], [/\bAvg\b/gi, "average"], [/\bEst\b/gi, "estimate"]], RATE = /,?\s*([YMQ]\/[YMQ])%?$/i;
  function tidy(event) {
    let t = String(event || "").trim();
    for (const [re, to] of TIDY) t = t.replace(re, to);
    return t.split(/\s+/).map((w, i) => (i === 0 || w.length < 2 || w === w.toUpperCase() ? w : w[0].toLowerCase() + w.slice(1))).join(" ");
  }
  function reading(raw, unit) {
    if (raw === null || raw === undefined || raw === "") return null;
    const m = /^(-?)(\d+(?:\.\d+)?)(%?)$/.exec(String(raw));
    if (!m) return String(raw);
    return (m[1] ? "\u2212" : "") + (m[3] ? m[2] + "%" : Number(m[2]) >= 10000 ? F.num(Number(m[2])) : m[2]) + (unit ? " " + unit : "");
  }
  function releases(rows, priced) {
    const by = new Map();
    for (const r of rows || []) {
      if (!r || !r.at || !r.event) continue;
      const m = RATE.exec(r.event), name = tidy(String(r.event).replace(RATE, "")), key = r.at + "|" + name;
      if (!by.has(key)) by.set(key, { key, at: r.at, day: F.trtDay(r.at), session: r.day || null, name, tag: r.tag || null, period: r.period ? String(r.period).slice(0, 3) : "", prior: [], next: [], market: null });
      const x = by.get(key), unit = m ? m[1].toLowerCase() : "", p = reading(r.prevRaw, unit), c = reading(r.forecastRaw, unit);
      if (p && !x.prior.includes(p)) x.prior.push(p);
      if (c && !x.next.includes(c)) x.next.push(c);
      x.tag = x.tag || r.tag || null;
      if (priced) x.market = x.market || priced.get(r.at + "|" + r.event) || null;
    }
    return [...by.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }
  const markets = (odds) => new Map((odds && Array.isArray(odds.events) ? odds.events : []).filter((e) => e.markets && e.markets.length).map((e) => [e.at + "|" + e.event, e.markets[0]]));
  const marketSaid = (m) => (m.outcome ? m.outcome + ": " : "") + m.question + (m.thin ? " Thin market." : "");
  const marketPx = (m) => F.pct(m.price, 0) + (m.thin ? " \u25cb" : "");
  const upNext = (rows, now) => { const n = rows.find((r) => Date.parse(r.at) > now); return n ? [h("span", null, "Next"), h("b", null, n.name), h("span", null, F.day(n.day) + " " + F.time(n.at))] : null; };

  const flow = () => PHONE.matches;
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bench: Object.freeze({ ...pure, $, known, json, views, sheet, shut, more, whole, span, say, rest, read, absent, present, wait, scrub, months, scale, trace, lastOf, lines, stacked, tall, headScale, weekday, dated, releases, markets, marketSaid, marketPx, upNext, flow, PHONE, WIDE }) }));
})();
