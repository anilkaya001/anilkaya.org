(() => {
  "use strict";

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const ok = (p) => (p && p.status === "ok" ? p : null);
  const LOT = 100;

  function payAt(st, x) {
    const cost = st.price ? num(st.price.fill) : null;
    if (cost === null) return null;
    return LOT * (st.legs.reduce((a, l) => a + l.side * (l.qty || 1) * (l.type === "S" ? x : l.type === "C" ? Math.max(0, x - l.k) : Math.max(0, l.k - x)), 0) - cost);
  }
  const spans = (st) => new Set((st.legs || []).filter((l) => l.type !== "S").map((l) => l.expiry)).size > 1;

  function gridOf(st, day, dv) {
    const g = st.grid;
    if (!g || !Array.isArray(g.spot) || !Array.isArray(g.days) || !Array.isArray(g.vol) || !Array.isArray(g.pnl)) return [];
    const v = g.vol.findIndex((q) => Math.abs(q - dv) < 1e-9);
    if (v < 0 || day < 0 || day >= g.days.length) return [];
    return g.spot.map((x, i) => [x, num(g.pnl[i] && g.pnl[i][v] ? g.pnl[i][v][day] : null)]).filter((p) => num(p[0]) !== null && p[1] !== null).sort((a, b) => a[0] - b[0]);
  }

  function atOf(pts, x) {
    if (!pts.length || x < pts[0][0] || x > pts[pts.length - 1][0]) return null;
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) || 1); }
    return pts[pts.length - 1][1];
  }

  function expiryLine(st, lo, hi) {
    if (!spans(st) && st.price && num(st.price.fill) !== null) {
      const xs = [lo, hi].concat(st.legs.filter((l) => l.type !== "S").map((l) => l.k), (st.breakevens || []).filter((b) => num(b) !== null)).filter((x) => x >= lo && x <= hi);
      return [...new Set(xs)].sort((a, b) => a - b).map((x) => [x, payAt(st, x)]);
    }
    const g = gridOf(st, (st.grid && st.grid.days ? st.grid.days.length : 0) - 1, 0).filter((p) => p[0] >= lo && p[0] <= hi);
    for (const b of st.breakevens || []) if (num(b) !== null && b > lo && b < hi) g.push([b, 0]);
    return g.sort((a, b) => a[0] - b[0]);
  }

  function runs(line, lo, hi) {
    const cuts = [lo];
    for (let i = 1; i < line.length; i++) {
      const [a, ya] = line[i - 1], [b, yb] = line[i];
      if (ya * yb < 0) cuts.push(a + (b - a) * ya / (ya - yb));
      else if (yb === 0 && b > lo && b < hi) cuts.push(b);
    }
    cuts.push(hi);
    const xs = [...new Set(cuts)].sort((a, b) => a - b), out = [];
    for (let i = 1; i < xs.length; i++) {
      const v = atOf(line, (xs[i - 1] + xs[i]) / 2), up = v === null ? null : v > 0;
      const last = out[out.length - 1];
      if (last && last.up === up) last.b = xs[i]; else out.push({ a: xs[i - 1], b: xs[i], up });
    }
    return out;
  }

  function world(eng, e, FQ) {
    if (!FQ || !e || !e.smile || !e.forward || typeof FQ.smileGate !== "function" || typeof FQ.sliceFromSummary !== "function") return null;
    const gate = FQ.smileGate(e.smile), S = num(eng.spot);
    if (!(gate.sound || gate.state === "flat") || !(S > 0)) return null;
    const sl = FQ.sliceFromSummary(e);
    if (!sl) return null;
    const law = eng.pLaw ? FQ.lawAtSessions(eng.pLaw, { sessions: e.sessions, forwardOverSpot: sl.F / S, S }) : null;
    const q = (v) => FQ.riskNeutralCdf(sl, v), p = law ? (v) => FQ.lawIntervalsProb(law, [[0, v]]) : null;
    const solve = (fn, u) => { let lo = S * 0.05, hi = S * 4; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (fn(m) < u) lo = m; else hi = m; } return (lo + hi) / 2; };
    const qq = (u) => { const v = num(FQ.riskNeutralQuantile(sl, u)); return v === null ? solve(q, u) : v; }, pq = p ? (u) => solve(p, u) : null;
    const cells = (lo, hi, n) => {
      const dx = (hi - lo) / n, out = [];
      let qa = q(lo), pa = p ? p(lo) : null;
      for (let i = 0; i < n; i++) { const b = lo + (i + 1) * dx, qb = q(b), pb = p ? p(b) : null; out.push([lo + (i + 0.5) * dx, Math.max(0, qb - qa) / dx, p ? Math.max(0, pb - pa) / dx : null]); qa = qb; pa = pb; }
      return out;
    };
    const half = (f) => (f ? (f(0.8413) - f(0.1587)) / 2 / S : null);
    return { S, F: sl.F, e, q, p, qq, pq, cells, sdQ: half(qq), sdP: half(pq), flat: gate.state === "flat" };
  }

  function odds(w, levels, at) {
    const S = w.S, rows = [];
    const add = (id, label, x) => { if (num(x) === null || !(x > 0) || Math.abs(x / S - 1) < 0.002 || rows.some((r) => Math.abs(r.x / x - 1) < 0.002)) return; const above = x > S, Q = above ? 1 - w.q(x) : w.q(x), P = w.p ? (above ? 1 - w.p(x) : w.p(x)) : null; rows.push({ id, label, x, above, q: Q, p: P, gap: P === null ? null : P - Q, pay: at ? at(x) : null }); };
    for (const l of levels) add(l.id, l.label, l.px);
    add("u1", "+1 SD", w.qq(0.8413)); add("d1", "\u22121 SD", w.qq(0.1587)); add("u2", "+2 SD", w.qq(0.9772)); add("d2", "\u22122 SD", w.qq(0.0228));
    return rows.sort((a, b) => b.x - a.x);
  }

  const since = (al, clock) => { const m = al && al.complete === false ? num(al.coverFromM) : null, t = m === null || !(m > 0) ? "" : clock(m); return t ? " since " + t + " TRT" : ""; };
  const asked = (d) => (num(d.a) === null || (num(d.b) !== null && d.a + d.b < 0.005) ? null : d.a);
  function leanOf(d) {
    const a = num(d.a), b = num(d.b);
    if (a === null || a + (b || 0) < 0.5) return 0;
    const ask = a / (a + (b || 0));
    const side = ask >= 0.65 ? 1 : ask <= 0.35 ? -1 : 0;
    return side * (d.cp === "P" ? -1 : 1);
  }

  function calm(v, n) {
    let a = v.slice();
    for (let k = 0; k < n; k++) a = a.map((x, i) => (x === null ? null : (a[Math.max(0, i - 1)] + 2 * x + a[Math.min(a.length - 1, i + 1)]) / 4));
    return a;
  }

  function movesOf(closes, breaks, span) {
    const list = (Array.isArray(closes) ? closes : []).filter((r) => Array.isArray(r) && /^\d{4}-\d{2}-\d{2}/.test(String(r[0])) && num(r[1]) > 0).map((r) => ({ d: r[0].slice(0, 10), c: r[1] })).sort((a, b) => (a.d < b.d ? -1 : 1));
    const cut = new Set(breaks || []), n = span || 1, joined = list.map((q, i) => { if (!i) return false; const p = list[i - 1], gap = (Date.parse(q.d) - Date.parse(p.d)) / 864e5; return !cut.has(p.d) && !cut.has(q.d) && gap >= 1 && gap <= 4; }), out = [];
    for (let i = Math.max(n, list.length - 252); i < list.length; i++) if (joined.slice(i - n + 1, i + 1).every(Boolean)) out.push({ d: list[i].d, r: Math.log(list[i].c / list[i - n].c) });
    return out;
  }

  function beyond(k) {
    const n = 240, w = 9 / n;
    let a = 0;
    for (let i = 0; i <= n; i++) { const z = k + i * w; a += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.exp(-z * z / 2); }
    return 2 * a * w / 3 / Math.sqrt(2 * Math.PI);
  }

  function pile(xs, step) {
    const tall = new Map();
    return xs.map((x) => { const col = Math.round(x / step), lvl = tall.get(col) || 0; tall.set(col, lvl + 1); return { col, lvl }; });
  }

  function reacted(events, dates) {
    const out = new Set();
    for (const e of Array.isArray(events) ? events : []) {
      const w = String(e[1] || "").toLowerCase(), late = /post|after/.test(w), at = late ? dates.find((d) => d > e[0]) : /pre|before/.test(w) ? dates.find((d) => d >= e[0]) : null;
      if (at) out.add(at);
    }
    return out;
  }

  const BOUGHT = new Set(["side:ca", "side:pb"]);
  function river(net, o) {
    const cols = net.columns, most = Math.max(...cols.map((c) => c.nodes.length)), k = (o.H - o.top - o.gap * (most - 1)) / net.total, pos = new Map(), bands = [];
    cols.forEach((c, j) => {
      const tall = net.total * k + o.gap * (c.nodes.length - 1);
      let y = o.top + (o.H - o.top - tall) / 2;
      for (const n of c.nodes) { const up = net.parts.filter((p) => p.nodes[c.index] === n.id && BOUGHT.has(p.nodes[0])).reduce((a, p) => a + p.v, 0); pos.set(n.id, { x: o.xs[j], y, h: n.v * k, up: up * k, col: j }); y += n.v * k + o.gap; }
    });
    for (let j = 0; j + 1 < cols.length; j++) {
      const A = cols[j], B = cols[j + 1], flow = new Map();
      for (const p of net.parts) { const key = p.nodes[A.index] + "|" + p.nodes[B.index] + "|" + (BOUGHT.has(p.nodes[0]) ? 1 : -1); (flow.get(key) || flow.set(key, { v: 0, parts: [] }).get(key)).parts.push(p); flow.get(key).v += p.v; }
      const ya = new Map(), yb = new Map();
      for (const a of A.nodes) { let y = pos.get(a.id).y; for (const t of [1, -1]) for (const b of B.nodes) { const f = flow.get(a.id + "|" + b.id + "|" + t); if (f) { ya.set(f, y); y += f.v * k; } } }
      for (const b of B.nodes) { let y = pos.get(b.id).y; for (const t of [1, -1]) for (const a of A.nodes) { const f = flow.get(a.id + "|" + b.id + "|" + t); if (f) { yb.set(f, y); y += f.v * k; } } }
      for (const [key, f] of flow) { const [a, b, t] = key.split("|"); bands.push({ a, b, up: t === "1", v: f.v, parts: f.parts, ya: ya.get(f), yb: yb.get(f), h: f.v * k, xa: o.xs[j] + o.bar, xb: o.xs[j + 1] }); }
    }
    return { pos, bands, k };
  }

  function profileOf(card) {
    const lv = card && card.panels ? ok(card.panels.levels) : null, z = lv && lv.zeroGamma, p = z && z.profile;
    if (!p || !Array.isArray(p.x) || !Array.isArray(p.g)) return null;
    const pts = p.x.map((v, i) => [num(v), num(p.g[i])]).filter((q) => q[0] > 0 && q[1] !== null).sort((a, b) => a[0] - b[0]);
    return pts.length < 5 ? null : { pts, spot: num(lv.spot) > 0 ? lv.spot : null, flip: num(z.px) > 0 ? z.px : null };
  }

  function signs(pts) {
    const out = [];
    let from = pts[0][0], sg = Math.sign(pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const [xa, a] = pts[i - 1], [xb, b] = pts[i];
      if (Math.sign(b) === sg) continue;
      const at = b === a ? (xa + xb) / 2 : xa - a * (xb - xa) / (b - a);
      out.push({ lo: from, hi: at, sign: sg });
      from = at;
      sg = Math.sign(b);
    }
    out.push({ lo: from, hi: pts[pts.length - 1][0], sign: sg });
    return out.filter((r) => r.sign !== 0 && r.hi > r.lo);
  }

  function shorter(t) {
    const parts = String(t).replace(/\.$/, "").split(/(; |\. )/), out = [String(t)];
    for (let n = parts.length - 2; n > 0; n -= 2) out.push(parts.slice(0, n).join("") + ".");
    return out;
  }

  const model = Object.freeze({ shorter, profileOf, signs, movesOf, beyond, pile, reacted, river, calm, payAt, gridOf, atOf, expiryLine, runs, world, odds, leanOf, spans });
  if (typeof document === "undefined") { globalThis.__SheetsTest = model; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxSheets) return;
  const { h, s, F, DASH, MINUS } = UI;
  const { stage, svgIn, beam, point, smooth, pathOf, fade, clip, nextId, hue, toneOf, clamp, f1, f3 } = L;
  const DOT = " \u00b7 ";
  const phone = matchMedia("(max-width: 767.98px)");
  const put = (n, t) => { if (n.textContent !== t) n.textContent = t; };

  const holder = document.querySelector('i[data-defer="sheets"][data-css]'), href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: done, onerror: done }));
  });

  const lot = (v, sg) => F.int(v, sg).replace(/^([+\u2212]?<?)(?=\d)/, "$1$$");
  const odd = (v) => (num(v) === null ? DASH : v >= 0.995 ? ">99%" : v < 0.005 ? "<1%" : F.pct(v, 0));
  const word = (t) => { const x = String(t || "").replace(/-/g, " ").trim(); return x ? x[0].toUpperCase() + x.slice(1) : DASH; };
  const strike = F.strike;
  const legs = (st) => (st.legs || []).map((l) => (l.side > 0 ? "+" : l.side < 0 ? MINUS : "") + (l.qty > 1 ? l.qty + "\u00d7" : "") + (l.type === "S" ? "stock" : strike(l.k) + l.type)).join(" ");
  const txt = (svg, x, y, t, cls, anchor) => s("text", { class: cls || "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || "start", text: t }, svg);

  function ticks(lo, hi, n) {
    const raw = (hi - lo) / Math.max(1, n), mag = 10 ** Math.floor(Math.log10(raw)), r = raw / mag, step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag, out = [];
    for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * step; k++) out.push(Math.round(k * step * 1e8) / 1e8);
    return out;
  }

  function frame(m, o) {
    const was = m.querySelector(".ls-h .ui-info") || m.querySelector(".ui-mod-h .ui-info"), forms = (t) => (Array.isArray(t) ? t : shorter(t)), say = h("p", { class: "ls-say" }, forms(o.say || "")[0]);
    const body = h("div", { class: "ls-b", "data-sheet": m.id.slice(2) }, o.body);
    m.classList.add("ls");
    m.replaceChildren(h("header", { class: "ls-h" }, h("h2", { class: "ui-mod-t ls-t", id: m.id + "-t" }, o.title), say, h("span", { class: "ls-tools", "data-wide": o.tools ? "1" : null }, o.tools || null, was)), body);
    const seg = o.tools && o.tools.classList && o.tools.classList.contains("ui-seg") ? o.tools : null, on = seg && seg.querySelector('[aria-selected="true"]');
    if (on) requestAnimationFrame(() => { seg.scrollLeft = on.offsetLeft - (seg.clientWidth - on.offsetWidth) / 2; });
    let said = o.say || "";
    const fit = () => {
      const all = forms(said);
      for (const t of phone.matches ? all.slice(0, 1) : all) { put(say, t); if (phone.matches || say.scrollWidth <= say.clientWidth) break; }
      if (say.textContent === all[0]) say.removeAttribute("title"); else say.title = all[0];
    };
    new ResizeObserver(fit).observe(say);
    return { body, info: (b) => m.querySelector(".ls-tools").append(b), say: (t) => { said = t || o.say || ""; say.toggleAttribute("data-on", !!t); fit(); }, rest: (t) => { o.say = said = t; say.removeAttribute("data-on"); fit(); } };
  }
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayName = (iso) => { const t = Date.parse(iso + "T00:00:00Z"); return Number.isFinite(t) ? DAYS[new Date(t).getUTCDay()] : "The session"; };
  function whole(el) {
    new ResizeObserver(() => {
      if (phone.matches) { el.style.maxHeight = ""; return; }
      const t = el.querySelector("tbody"), r = t && t.rows[0], room = el.parentElement ? el.parentElement.clientHeight : 0;
      if (!r || !room) return;
      const top = t.offsetTop, one = r.offsetHeight || 24, fits = Math.max(1, Math.floor((room - top - (el.offsetTop - el.parentElement.offsetTop)) / one));
      const want = fits >= t.rows.length ? "" : top + fits * one + "px";
      if (el.style.maxHeight !== want) el.style.maxHeight = want;
    }).observe(el.parentElement || el);
    return el;
  }
  const pane = (title, sub, ...kids) => h("section", { class: "ls-p" }, h("header", { class: "ls-ph" }, h("h3", null, title), sub ? h("span", null, sub) : null), kids);
  const facts = (rows) => h("dl", { class: "ls-f" }, rows.filter((r) => r && r[1] !== null && r[1] !== undefined).map(([k, v, t]) => h("div", null, h("dt", null, k), h("dd", { "data-tone": t || null }, v))));
  const none = (why) => h("p", { class: "ls-none" }, why);

  function scrub(svg, o) {
    const W = Number(svg.getAttribute("width")), g = s("g", { class: "ls-x", "aria-hidden": "true" }, svg);
    let at = null;
    const go = (i) => {
      if (i === at) return;
      at = i;
      g.replaceChildren();
      if (i === null) svg.removeAttribute("data-esc"); else { svg.dataset.esc = "first"; o.draw(g, i); }
      o.say(i === null ? null : o.read(i));
    };
    const near = (e) => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width; let b = 0; for (let i = 1; i < o.n; i++) if (Math.abs(o.x(i) - x) < Math.abs(o.x(b) - x)) b = i; go(b); };
    svg.addEventListener("pointermove", near);
    svg.addEventListener("pointerdown", near);
    svg.addEventListener("pointerleave", () => go(null));
    svg.tabIndex = 0;
    svg.addEventListener("blur", () => go(null));
    svg.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : null;
      if (d === null && e.key !== "Home" && e.key !== "End" && !(e.key === "Escape" && at !== null)) return;
      e.preventDefault();
      if (e.key === "Escape") { e.stopPropagation(); go(null); return; }
      go(e.key === "Home" ? 0 : e.key === "End" ? o.n - 1 : clamp((at === null ? o.start || 0 : at) + (at === null ? 0 : d * (e.shiftKey ? 10 : 1)), 0, o.n - 1));
      UI.announce(o.read(at));
    });
  }

  const HELD = { "liq.spread": "wide quotes", "liq.oi": "thin open interest", "liq.not-tight": "spread over 5%", "liq.slippage": "slippage", "liq.one-sided": "a one-sided quote", "edge.small": "edge small against cost", "edge.none": "no edge figure", "edge.sign-flips": "edge depends on the model", "fit.in-spread": "curve misses some quotes", "fit.out-of-spread": "curve misses its quotes", "fit.one-sided": "quotes on one side only", "fit.essvi-interp": "curve interpolated", "event.smooth-slice": "report not priced apart", "event.few-moves": "few past reports", "event.q-equals-p": "no report history", "garch.ljung-box": "history model fits loosely", "model.none": "no real-world law", "card.stale": "an older card", "risk.undefined": "loss not capped" };
  const heldBy = (codes) => [...new Set((codes || []).map((c) => HELD[c] || (c.startsWith("fit.withheld") ? "curve withheld" : null)).filter(Boolean))].join(", ");
  const KEPT = new Map();
  const LEVELS = [["call_wall", "Call wall", "--lvl-call"], ["put_wall", "Put wall", "--lvl-put"], ["gamma_flip", "Flip", "--lvl-flip"], ["max_pain", "Max pain", "--lvl-pain"]];
  const levelsOf = (x) => LEVELS.map(([id, label, token]) => ({ id, label, token, px: x.levels[id] ? num(x.levels[id].px) : null })).filter((l) => l.px !== null);

  const ASIDE = {
    "ev.none-positive": (n) => "Stand aside: none of " + n + " priced structures has a positive expected result.",
    "grade.none": (n) => "Stand aside: " + n + " structures priced, none graded well enough.",
    "risk.undefined-only": () => "Stand aside: only structures with unlimited risk cleared the bar.",
    "model.none": () => "Stand aside: no structure on this card could be priced.",
    "candidates.none": () => "Stand aside: no structure fits this card\u2019s expiries.",
  };

  function whisker(st, top) {
    const el = h("span", { class: "lx-plot ls-wh", "aria-hidden": "true" }), ev = st.ev || {}, b = Array.isArray(ev.pBand) ? ev.pBand : null;
    stage(el, (host, W, H) => {
      const svg = svgIn(host, W, H), X = (v) => 3 + (clamp(v, -top, top) + top) / (2 * top) * (W - 6), y = Math.round(H / 2) + 0.5, p = num(ev.p);
      s("path", { class: "lx-rule-l", d: `M${f1(X(0))} 3V${H - 3}` }, svg);
      if (b && num(b[0]) !== null && num(b[2]) !== null) s("path", { class: "ls-wh-l", d: `M${f1(X(b[0]))} ${y}H${f1(X(b[2]))}` }, svg);
      if (p !== null) point(svg, X(p), y, { tone: toneOf(p), r: 2.4, k: 0.8 });
    });
    return el;
  }

  function ideas(m, x) {
    const eng = x.eng;
    if (!eng || !eng.structures.length) return false;
    const lead = new Map(x.ideas.filter((i) => i.st).map((i) => [i.st.id, i])), rest = eng.structures.filter((q) => !lead.has(q.id)).sort((a, b) => ((b.ev && num(b.ev.p)) ?? -1e9) - ((a.ev && num(a.ev.p)) ?? -1e9));
    const list = [...lead.values()].map((i) => i.st).concat(rest), key = x.card.ticker, n = num(eng.priced) ?? eng.structures.length;
    let cur = list.find((q) => q.id === KEPT.get(key)) || list[0];
    const top = Math.max(1, ...list.flatMap((q) => [q.ev && num(q.ev.p), ...(q.ev && Array.isArray(q.ev.pBand) ? q.ev.pBand : [])]).filter((v) => num(v) !== null).map(Math.abs));
    const why = eng.noTrade && !lead.size ? (ASIDE[eng.noTrade.code] || (() => "Stand aside: no structure cleared the bar."))(n) : lead.size + " of " + n + " priced structures cleared the bar.";
    const rows = list.map((q) => {
      const p = q.prob || {}, g = x.grade(q, lead.get(q.id) ? lead.get(q.id).n : null), i = lead.get(q.id);
      const cash = q.price && num(q.price.fill) !== null ? -q.price.fill * LOT : null;
      const tr = h("tr", { "data-id": q.id, "data-lead": i ? "1" : null, onclick: () => pick(q) },
        h("th", { scope: "row" }, h("button", { class: "ls-pick", type: "button", "aria-pressed": "false" }, h("b", null, word(q.family)), h("span", null, legs(q)))),
        h("td", null, F.day(q.expiry), h("i", null, q.dte + "d")),
        h("td", { "data-tone": toneOf(cash) }, lot(cash, true)),
        h("td", null, q.profitUnbounded ? "no limit" : lot(q.maxProfit, true)), h("td", null, q.lossUnbounded ? "no limit" : lot(q.maxLoss)),
        h("td", { class: "ls-ice" }, odd(p.popQ)), h("td", null, odd(p.popP)),
        h("td", { class: "ls-ev" }, whisker(q, top), h("b", { "data-tone": toneOf(q.ev && num(q.ev.p)) }, lot(q.ev && q.ev.p, true))),
        h("td", { class: "ls-gr" }, h("span", { role: "img", "aria-label": g === null ? "Not graded" : "Grade " + g + " of 3", "data-g": g === null ? "0" : String(g) }, h("i"), h("i"), h("i"))));
      return tr;
    });
    const table = h("table", { class: "ls-tb ls-st" }, h("thead", null, h("tr", null, [["Structure"], ["Expiry"], ["Cash", "Per lot of 100, at the fill price"], ["Max gain"], ["Max loss"], ["Implied", "Chance of profit on the fitted curve"], ["Real", "Chance of profit under the real-world law"], ["Expected", "Real-world expected result with its error band"], ["Grade"]].map(([t, d]) => h("th", { scope: "col", title: d || null }, t)))), h("tbody", null, rows));
    const more = h("div", { class: "ls-more" }), pic = h("div", { class: "lx-plot ls-pay" }), scen = h("div", { class: "ls-scen" }), pays = h("div", { class: "ls-scen" }), head = h("header", { class: "ls-ph" });
    const f = frame(m, { title: "Ideas", say: why, tools: h("span", { class: "ls-at" }, "Quotes " + x.quotes), body: [h("div", { class: "ls-c" }, table, more, scen, pays), h("section", { class: "ls-p" }, head, pic)] });
    function pick(q) { cur = q; KEPT.set(key, q.id); paint(); }
    function paint() {
      for (const tr of rows) { const on = tr.dataset.id === cur.id; tr.toggleAttribute("data-on", on); tr.querySelector(".ls-pick").setAttribute("aria-pressed", String(on)); }
      const gk = cur.greeks || {}, t = cur.tail || {}, tq = cur.prob && Array.isArray(cur.prob.touchShortQ) ? cur.prob.touchShortQ.filter((v) => num(v) !== null) : [];
      const held = heldBy(cur.gradeWhy);
      more.replaceChildren(facts([["Breaks even", (cur.breakevens || []).map((b) => F.px(b)).join(", ") || null], ["Capital", cur.capital ? lot(cur.capital.value) : null], ["Worst 5%", num(t.cvar5P) === null ? null : lot(t.cvar5P)], ["Short strike touched", tq.length ? tq.map(odd).join(", ") + " implied" : null],
        ["Delta", num(gk.delta$) === null ? null : lot(gk.delta$, true)], ["Gamma per 1%", num(gk.gamma$1pct) === null ? null : lot(gk.gamma$1pct, true)], ["Vega per point", num(gk.vegaPt) === null ? null : lot(gk.vegaPt, true)], ["Time per day", num(gk.thetaDay) === null ? null : lot(gk.thetaDay, true)]]),
        held ? h("p", { class: "ls-why" }, "Grade held back: ", h("b", null, held), ".") : "");
      const pq = cur.prob || {};
      head.replaceChildren(h("h3", null, word(cur.family)), h("span", null, legs(cur) + DOT + F.day(cur.expiry)), h("span", { class: "ls-odd" }, "Chance of profit", h("b", { "data-tone": "ice" }, odd(pq.popQ)), " implied", h("b", null, odd(pq.popP)), " real world"));
      payoff(pic, x, cur, f.say);
      const heat = scenario(scen, cur, x);
      payTable(pays, cur, x);
      pays.toggleAttribute("data-extra", heat);
    }
    paint();
    return true;
  }

  function payTable(host, st, x) {
    const eng = x.eng, w = world(eng, (eng.expiries || []).find((e) => e.expiry === st.expiry), window.FlowsQuant);
    if (!w) { host.replaceChildren(); return; }
    const line = expiryLine(st, w.S * 0.2, w.S * 3), at = (v) => atOf(line, v);
    const rows = odds(w, (st.breakevens || []).map((b, i) => ({ id: "be" + i, label: "break-even", px: b })).concat(levelsOf(x)), at).filter((r) => r.pay !== null).map((r) => (/^be\d+$/.test(r.id) ? { ...r, pay: 0 } : r)), here = at(w.S);
    if (rows.length < 3) { host.replaceChildren(); return; }
    const top = Math.max(1, ...rows.map((r) => Math.abs(r.pay)));
    const row = (name, px, pay, q, p, on) => h("tr", { "data-on": on ? "1" : null }, h("th", { scope: "row" }, name), h("td", null, F.px(px)), h("td", { class: "ls-ice" }, q), h("td", null, p), h("td", { "data-tone": toneOf(pay) }, bar(pay, top, toneOf(pay)), lot(pay, true)));
    const all = rows.map((r) => [r.x, row((r.above ? "Above " : "Below ") + (r.id.length > 2 ? r.label.toLowerCase() : r.label), r.x, r.pay, F.pct(r.q, 1), r.p === null ? DASH : F.pct(r.p, 1))]);
    if (here !== null) all.push([w.S, row("Spot", w.S, here, "", "", true)]);
    host.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "What each price pays"), h("span", null, "one lot at expiry")),
      h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, ["Finish", "Price", "Implied", "Real", "Result there"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, all.sort((a, b) => b[0] - a[0]).map((r) => r[1]))));
  }

  function payoff(host, x, st, say) {
    const eng = x.eng, S = num(eng.spot), w = world(eng, (eng.expiries || []).find((e) => e.expiry === st.expiry), window.FlowsQuant);
    stage(host, (el, W, H) => {
      const ks = st.legs.filter((l) => l.type !== "S").map((l) => l.k), be = (st.breakevens || []).filter((b) => num(b) !== null);
      let lo = Math.min(...ks, ...be, S), hi = Math.max(...ks, ...be, S);
      if (w) { lo = Math.min(lo, w.qq(0.015)); hi = Math.max(hi, w.qq(0.985)); }
      const pad = Math.max((hi - lo) * 0.05, S * 0.02);
      lo = Math.max(S * 0.02, lo - pad); hi += pad;
      const line = expiryLine(st, lo, hi), now = gridOf(st, 0, 0).filter((p) => p[0] >= lo && p[0] <= hi);
      const vs = line.concat(now).map((p) => p[1]), top = Math.max(0, ...vs), bot = Math.min(0, ...vs), x1 = W - 58, y0 = 14, y1 = H - 30, base = H - 24;
      const X = (v) => 10 + (v - lo) / (hi - lo) * (x1 - 10), Y = (v) => y0 + (top - v) / ((top - bot) || 1) * (y1 - y0);
      const svg = svgIn(el, W, H, word(st.family) + ": profit and loss at expiry against price, over the implied and real-world odds of each price");
      if (!line.length) { txt(svg, W / 2, H / 2, "No expiry curve was stored for this structure.", "lx-tx-3", "middle"); return; }
      const parts = runs(line, lo, hi);
      if (w) {
        const cells = w.cells(lo, hi, 72), peak = Math.max(...cells.map((c) => Math.max(c[1], c[2] || 0))) || 1, D = (v) => base - v / peak * (y1 - y0) * 0.62;
        const dq = smooth(cells.map((c) => [X(c[0]), D(c[1])]));
        for (const r of parts) s("path", { d: dq + `L${f1(X(cells[cells.length - 1][0]))} ${base}L${f1(X(cells[0][0]))} ${base}Z`, fill: fade(svg, r.up === null ? "flat" : r.up ? "up" : "down", 0.34, 0.05, nextId("d")), "clip-path": clip(svg, X(r.a), 0, X(r.b) - X(r.a), H) }, svg);
        if (w.p) { const pv = calm(cells.map((c) => c[2]), 3); s("path", { d: smooth(cells.map((c, i) => [X(c[0]), D(pv[i])])), class: "ls-real" }, svg); }
        beam(svg, dq, { tone: "ice", w: 1.1, k: 0.15 });
      }
      s("path", { class: "lx-rule-l", d: `M10 ${base + 0.5}H${x1}` }, svg);
      const zero = Math.round(Y(0)) + 0.5;
      s("path", { class: "lx-ref", d: `M10 ${zero}H${x1}` }, svg);
      if (now.length > 2) s("path", { d: smooth(now.map((p) => [X(p[0]), Y(p[1])])), class: "ls-now" }, svg);
      const d = pathOf(line.map((p) => [X(p[0]), Y(p[1])]));
      for (const [t, a, b] of [["up", 0, zero], ["down", zero, H]]) beam(svg, d, { tone: t, w: 1.8, k: 0.75, clip: clip(svg, 0, a, W, b - a) });
      const right = [];
      for (const v of [top, 0, bot]) { const y = Y(v) + 4; if (right.every((q) => Math.abs(q - y) > 13)) { right.push(y); txt(svg, W - 6, y, v === 0 ? "0" : lot(v, true), v === 0 ? "lx-tx-3" : "lx-tx-2", "end"); } }
      if (now.length > 2) { const e = now[now.length - 1], y = Y(e[1]) + 4; if (right.every((q) => Math.abs(q - y) > 13)) txt(svg, W - 6, y, "today", "lx-tx-3", "end"); }
      const used = [], label = (v, t, cls) => { const hw = t.length * 3.1, px = clamp(X(v), 10 + hw, x1 - hw); if (used.some(([a, b]) => px - hw < b + 6 && px + hw > a - 6)) return; used.push([px - hw, px + hw]); txt(svg, px, H - 8, t, cls, "middle"); };
      s("path", { class: "ls-spot", d: `M${f1(X(S))} ${y0 - 6}V${base}` }, svg);
      label(S, F.px(S), "lx-tx-1");
      for (const b of be) { s("path", { class: "ls-be", d: `M${f1(X(b))} ${zero - 4}V${base}` }, svg); label(b, F.px(b), "lx-tx-2"); }
      for (const t of ticks(lo, hi, W / 90)) if (t > lo && t < hi) label(t, strike(t), "lx-tx-3");
      const N = 121, at = (i) => lo + (hi - lo) * i / (N - 1);
      scrub(svg, { n: N, x: (i) => X(at(i)), start: Math.round((S - lo) / (hi - lo) * (N - 1)), say,
        draw: (g, i) => { const v = at(i), a = atOf(line, v), b = atOf(now, v); s("path", { class: "ls-cross", d: `M${f1(X(v))} ${y0 - 6}V${base}` }, g); if (a !== null) point(g, X(v), Y(a), { tone: toneOf(a), r: 3, k: 1 }); if (b !== null) point(g, X(v), Y(b), { r: 2, k: 0.4 }); },
        read: (i) => { const v = at(i), a = atOf(line, v), b = atOf(now, v); return "At " + F.px(v) + ": " + lot(a, true) + " at expiry" + (b === null ? "" : ", " + lot(b, true) + " today") + (w ? ". Below it " + odd(w.q(v)) + " implied" + (w.p ? ", " + odd(w.p(v)) + " real world" : "") : "") + "."; } });
    });
  }

  function scenario(host, st, x) {
    const g = st.grid;
    if (!g || !Array.isArray(g.days) || !Array.isArray(g.vol)) { host.replaceChildren(); return false; }
    let dv = KEPT.has("vol") ? KEPT.get("vol") : 0;
    if (!g.vol.some((v) => Math.abs(v - dv) < 1e-9)) dv = 0;
    const vols = g.vol.slice().sort((a, b) => a - b), S = num(x.eng.spot);
    const seg = UI.segmented("Volatility", vols.map((v) => ({ label: Math.abs(v) < 1e-9 ? "As quoted" : F.signed(v * 100) + " vol pts" })), (i) => { KEPT.set("vol", vols[i]); scenario(host, st, x); }, vols.findIndex((v) => Math.abs(v - dv) < 1e-9));
    const cols = g.days.map((d, j) => ({ t: j === 0 ? "Today" : j === g.days.length - 1 ? "Expiry" : "Day " + d, v: new Map(gridOf(st, j, dv)) })), all = [...cols[0].v.keys()];
    const want = phone.matches ? 5 : 9, near = all.filter((v, i) => i === 0 || Math.abs(v / all[i - 1] - 1) > 0.012), step = Math.max(1, Math.ceil(near.length / want)), spots = near.filter((_, i) => (near.length - 1 - i) % step === 0);
    const top = Math.max(1, ...cols.flatMap((c) => spots.map((v) => Math.abs(c.v.get(v) || 0))));
    host.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "What it is worth"), h("span", null, "one lot"), seg),
      h("table", { class: "ls-heat" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, "Price"), spots.map((v) => h("th", { scope: "col", "data-on": Math.abs(v / S - 1) < 0.001 ? "1" : null }, F.px(v, v < 20 ? 2 : 0), h("i", null, F.pct(v / S - 1, 0, true)))))),
        h("tbody", null, cols.map((c) => h("tr", null, h("th", { scope: "row" }, c.t), spots.map((v) => { const q = num(c.v.get(v)); return h("td", { "data-tone": toneOf(q), style: q === null ? null : { "--a": f3(0.03 + 0.24 * Math.min(1, Math.abs(q) / top)) } }, lot(q, true)); }))))));
    return true;
  }

  function worlds(m, x) {
    const eng = x.eng, FQ = window.FlowsQuant;
    if (!eng) return false;
    const list = (eng.expiries || []).filter((e) => world(eng, e, FQ));
    if (!list.length) return false;
    const want = KEPT.get("exp:" + x.card.ticker) || x.expiry, at = list.findIndex((e) => e.expiry === want), near = at >= 0 ? at : list.reduce((b, e, i) => (Math.abs(e.sessions - 10) < Math.abs(list[b].sessions - 10) ? i : b), 0);
    let i = near;
    const seg = UI.segmented("Expiry", list.map((e) => ({ label: F.day(e.expiry), title: e.dte + " days" })), (k) => { i = k; KEPT.set("exp:" + x.card.ticker, list[k].expiry); paint(); }, i);
    const pic = h("div", { class: "lx-plot ls-world" }), top = h("div", { class: "ls-c" }), every = h("div", { class: "lx-plot ls-every" }), side = h("div", { class: "ls-c ls-wc" }, top, list.length > 2 ? h("section", { class: "ls-p ls-fill" }, h("header", { class: "ls-ph" }, h("h3", null, "Every expiry"), h("span", null, "one standard deviation, each world")), every) : null);
    const wide = list.map((e) => { const w = world(eng, e, FQ); return { e, q: w.sdQ, p: w.sdP }; });
    const f = frame(m, { title: "Two worlds", say: "Options against the name\u2019s own history. Quotes " + x.quotes.split(" \u00b7 ")[0] + ".", tools: seg, body: [pic, side] });
    function paint() {
      const w = world(eng, list[i], FQ), lv = levelsOf(x), rows = odds(w, lv), gap = w.sdP ? w.sdQ / w.sdP - 1 : null;
      top.replaceChildren(h("div", { class: "ls-figs" },
        h("div", null, h("span", null, "Options imply"), h("b", { "data-tone": "ice" }, "\u00b1" + F.pct(w.sdQ, 1)), h("i", null, list[i].sessions + (list[i].sessions === 1 ? " session" : " sessions"))),
        h("div", null, h("span", null, "History implies"), h("b", null, w.sdP === null ? DASH : "\u00b1" + F.pct(w.sdP, 1)), h("i", null, w.sdP === null ? "no real-world law on this card" : "GARCH, not yet calibrated")),
        h("div", null, h("span", null, "Options against history"), h("b", null, gap === null ? DASH : F.pct(gap, 0, true)), h("i", null, gap === null ? "" : gap < 0 ? "narrower than history" : "wider than history"))),
      h("table", { class: "ls-tb ls-odds" }, h("caption", { class: "visually-hidden" }, "Chance of finishing beyond each level"), h("thead", null, h("tr", null, ["Finish", "Price", "Implied", "Real", "Gap, points"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", null, rows.map((r) => h("tr", { "data-side": r.above ? "up" : "down" }, h("th", { scope: "row" }, (r.above ? "Above " : "Below ") + (r.id.length > 2 ? r.label.toLowerCase() : r.label)), h("td", null, F.px(r.x)), h("td", { class: "ls-ice" }, F.pct(r.q, 1)), h("td", null, r.p === null ? DASH : F.pct(r.p, 1)), h("td", { class: "ls-gap" }, r.gap === null ? DASH : h("span", { style: { "--w": f3(Math.min(1, Math.abs(r.gap) / 0.12)) }, "data-s": r.gap > 0 ? "more" : "less" }), r.gap === null ? null : F.signed(r.gap * 100, 1)))))));
      stage(pic, (el, W, H) => {
        const lo = Math.min(w.qq(0.004), w.pq ? w.pq(0.006) : Infinity), hi = Math.max(w.qq(0.996), w.pq ? w.pq(0.994) : 0), base = H - 40, top = 16, x0 = 6, xe = W - 6;
        const cells = w.cells(lo, hi, 96), peak = Math.max(...cells.map((c) => Math.max(c[1], c[2] || 0))) || 1, X = (v) => x0 + (v - lo) / (hi - lo) * (xe - x0), Y = (v) => base - v / peak * (base - top);
        const svg = svgIn(el, W, H, "The implied and the real-world distribution of " + x.card.ticker + " at " + F.day(list[i].expiry)), q = cells.map((c) => [X(c[0]), Y(c[1])]), dq = smooth(q), end = `L${f1(q[q.length - 1][0])} ${base}L${f1(q[0][0])} ${base}Z`;
        const grid = ticks(lo, hi, W / 110).filter((t) => t > lo && t < hi);
        s("path", { class: "lx-hair", d: grid.map((t) => `M${Math.round(X(t)) + 0.5} ${top}V${base}`).join("") }, svg);
        s("path", { d: dq + end, fill: fade(svg, "ice", 0.3, 0.03, nextId("q")) }, svg);
        if (w.p) {
          const pv = calm(cells.map((c) => c[2]), 4), p = cells.map((c, k) => [X(c[0]), Y(pv[k])]), dp = smooth(p);
          s("path", { d: dp + `L${f1(p[p.length - 1][0])} ${base}L${f1(p[0][0])} ${base}Z`, fill: fade(svg, "amber", 0.2, 0.05, nextId("p")), mask: null }, svg);
          s("path", { d: dq + end, fill: hue("--lx-void"), "fill-opacity": 0.72 }, svg);
          s("path", { d: dq + end, fill: fade(svg, "ice", 0.34, 0.04, nextId("q")) }, svg);
          beam(svg, dp, { w: 1.3, k: 0.25 });
        }
        beam(svg, dq, { tone: "ice", w: 1.7, k: 0.8 });
        s("path", { class: "lx-rule-l", d: `M${x0} ${base + 0.5}H${xe}` }, svg);
        s("path", { class: "ls-spot", d: `M${f1(X(w.S))} ${top - 6}V${base}` }, svg);
        const used = [], place = (v, t, cls, y, tone) => { const hw = t.length * 3.1, px = clamp(X(v), x0 + hw, xe - hw); if (used.some((u) => u.y === y && px - hw < u.b + 8 && px + hw > u.a - 8)) return false; used.push({ a: px - hw, b: px + hw, y }); const n = txt(svg, px, y, t, cls, "middle"); if (tone) n.setAttribute("style", "fill:var(" + tone + ")"); return true; };
        place(w.S, F.px(w.S), "lx-tx-1", H - 24);
        const told = lv.filter((q) => q.px > lo && q.px < hi).map((l) => ({ l, said: [H - 24, H - 9].some((y) => place(l.px, l.label.replace(" wall", "").replace("Max pain", "Pain") + " " + strike(l.px), "lx-tx-3", y, l.token)) }));
        for (const { l } of told.sort((a, b) => a.said - b.said)) s("path", { d: `M${f1(X(l.px))} ${base - 9}V${base}`, stroke: `var(${l.token})`, "stroke-width": 2 }, svg);
        for (const t of grid) place(t, strike(t), "lx-tx-3", H - 9);
        const side = (fn, tone, t, v) => { const xv = fn(v), c = cells.reduce((a, b) => (Math.abs(b[0] - xv) < Math.abs(a[0] - xv) ? b : a)); const n = txt(svg, X(c[0]) + 10, Y(tone === "ice" ? c[1] : c[2]) - 6, t, "lx-tx-2"); n.setAttribute("style", "fill:var(" + (tone === "ice" ? "--ice-hot" : "--label-1") + ")"); };
        const wide = w.sdP !== null && w.sdP > w.sdQ;
        side(w.qq, "ice", "implied", wide ? 0.72 : 0.9);
        if (w.pq) side(w.pq, "white", "history", wide ? 0.9 : 0.72);
        const N = 121, px = (k) => lo + (hi - lo) * k / (N - 1);
        scrub(svg, { n: N, x: (k) => X(px(k)), start: Math.round((w.S - lo) / (hi - lo) * (N - 1)), say: f.say,
          draw: (g, k) => { const v = px(k), c = cells.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a)); s("path", { class: "ls-cross", d: `M${f1(X(v))} ${top - 6}V${base}` }, g); point(g, X(v), Y(c[1]), { tone: "ice", r: 3, k: 1 }); if (c[2] !== null) point(g, X(v), Y(c[2]), { r: 2.4, k: 0.6 }); },
          read: (k) => { const v = px(k), a = w.q(v), b = w.p ? w.p(v) : null; return "Below " + F.px(v) + ": " + F.pct(a, 1) + " implied" + (b === null ? "" : ", " + F.pct(b, 1) + " real world, " + F.signed((b - a) * 100, 1) + " points") + "."; } });
      });
    }
    stage(every, (el, W, H) => {
      const vs = wide.flatMap((r) => [r.q, r.p]).filter((v) => num(v) !== null), hi = Math.max(...vs) * 1.08, x1 = W - 44, y1 = H - 20, far = Math.sqrt(Math.max(...wide.map((r) => r.e.dte))), close = Math.sqrt(Math.min(...wide.map((r) => r.e.dte))), X = (d) => 8 + (Math.sqrt(d) - close) / ((far - close) || 1) * (x1 - 16), Y = (v) => 8 + (hi - v) / hi * (y1 - 8);
      const svg = svgIn(el, W, H, "One standard deviation by expiry, implied and historical"), Q = wide.map((r) => [X(r.e.dte), Y(r.q)]), P = wide.map((r) => (r.p === null ? null : [X(r.e.dte), Y(r.p)]));
      const marks = ticks(0, hi, 3).filter((v) => v > 0);
      s("path", { class: "lx-hair", d: marks.map((v) => `M0 ${Math.round(Y(v)) + 0.5}H${x1}`).join("") }, svg);
      for (const v of marks) txt(svg, W - 6, Y(v) + 4, F.pct(v, 0), "lx-tx-3", "end");
      for (const r of wide) if (r.p !== null) s("path", { d: `M${f1(X(r.e.dte))} ${f1(Y(r.q))}V${f1(Y(r.p))}`, stroke: hue(r.p > r.q ? "amber" : "ice"), "stroke-opacity": 0.55, "stroke-width": 2 }, svg);
      if (P.every(Boolean)) beam(svg, smooth(P), { w: 1.2, k: 0.2 });
      beam(svg, smooth(Q), { tone: "ice", w: 1.6, k: 0.6 });
      const cur = wide[i];
      point(svg, X(cur.e.dte), Y(cur.q), { tone: "ice", r: 3, k: 1 }); if (cur.p !== null) point(svg, X(cur.e.dte), Y(cur.p), { r: 3, k: 0.9 });
      const used = [];
      for (const r of [cur, wide[wide.length - 1], ...wide]) { const t = F.day(r.e.expiry), hw = t.length * 3, px = clamp(X(r.e.dte), hw, x1 - hw); if (used.some(([a, b]) => px - hw < b + 8 && px + hw > a - 8)) continue; used.push([px - hw, px + hw]); txt(svg, px, H - 4, t, r === cur ? "lx-tx-1" : "lx-tx-3", "middle"); }
      scrub(svg, { n: wide.length, x: (k) => X(wide[k].e.dte), start: i, say: f.say, draw: (g, k) => s("path", { class: "ls-cross", d: `M${f1(X(wide[k].e.dte))} 4V${y1}` }, g), read: (k) => F.day(wide[k].e.expiry) + ": \u00b1" + F.pct(wide[k].q, 1) + " implied" + (wide[k].p === null ? "" : ", \u00b1" + F.pct(wide[k].p, 1) + " from history") + "." });
      svg.addEventListener("click", (e) => { const r = svg.getBoundingClientRect(), at = (e.clientX - r.left) * W / r.width; let b = 0; wide.forEach((q, k) => { if (Math.abs(X(q.e.dte) - at) < Math.abs(X(wide[b].e.dte) - at)) b = k; }); if (b !== i) seg.pick(b); });
    });
    m.lsExpiry = (iso) => { const k = list.findIndex((e) => e.expiry === iso); if (k >= 0 && k !== i) seg.pick(k); };
    paint();
    return true;
  }

  function byExpiry(P) {
    const rows = [["deltaExposure", "Delta"], ["vanna", "Vanna"], ["charm", "Charm"]].map(([k, t]) => { const p = ok(P[k]), r = p && Array.isArray(p.rows) ? p.rows.filter((q) => num(q.dealer) !== null) : []; return { t, r, all: r.reduce((a, q) => a + Math.abs(q.dealer), 0) }; }).filter((q) => q.r.length > 2 && q.all > 0);
    if (!rows.length) return null;
    const days = [...new Set(rows.flatMap((q) => q.r.map((c) => c.expiry)))].sort(), pic = h("div", { class: "lx-plot ls-where" });
    stage(pic, (el, W, H) => {
      const svg = svgIn(el, W, H, "Dealer delta, vanna and charm by expiry"), x0 = 46, col = (W - x0) / days.length, y1 = H - 18, one = y1 / rows.length, peak = Math.max(...rows.flatMap((q) => q.r.map((c) => Math.abs(c.dealer) / q.all)));
      rows.forEach((q, j) => {
        const neg = q.r.some((c) => c.dealer < 0), pos = q.r.some((c) => c.dealer > 0), mid = one * j + (pos && neg ? one / 2 : pos ? one - 8 : 8), k = (pos && neg ? one / 2 - 5 : one - 18) / peak, big = q.r.reduce((a, b) => (Math.abs(b.dealer) > Math.abs(a.dealer) ? b : a));
        txt(svg, 0, one * (j + 0.5) + 4, q.t, "lx-tx-2");
        s("path", { class: "lx-rule-l", d: `M${x0} ${Math.round(mid) + 0.5}H${W}` }, svg);
        for (const c of q.r) { const v = c.dealer / q.all, i = days.indexOf(c.expiry), hgt = Math.max(1, Math.abs(v) * k), w = Math.min(26, col * 0.56), cx = x0 + col * (i + 0.5); s("rect", { x: f1(cx - w / 2), y: f1(v > 0 ? mid - hgt : mid), width: f1(w), height: f1(hgt), rx: 1.5, class: "ls-wb", "data-top": c === big ? "1" : null }, svg); if (c === big) txt(svg, cx + w / 2 + 5, v > 0 ? mid - 5 : mid + 13, F.pct(Math.abs(v), 0), "lx-tx-1"); }
      });
      const n = Math.max(1, Math.ceil(44 / col));
      days.forEach((d, i) => { if (i % n === 0) txt(svg, x0 + col * (i + 0.5), H - 4, F.day(d), "lx-tx-3", "middle"); });
    });
    return pic;
  }

  function hedging(m, x) {
    const V = ok(x.card.panels.variation), G = V && V.grid && Array.isArray(V.grid.cells) ? V.grid : null, gp = ok(x.cardX.gexPath);
    if (!V) return false;
    const ch = V.channels || {}, I = V.inputs || {}, adv = num(I.adv), sh = V.variance && V.variance.shares ? V.variance.shares : null;
    const got = [["Overnight, by time alone", ch.charm && num(ch.charm.hedge)], ["Price up one SD", ch.gamma && num(ch.gamma.perSigma) !== null ? -ch.gamma.perSigma : null], ["Volatility up one SD", ch.vanna && num(ch.vanna.perSigma) !== null ? -ch.vanna.perSigma : null]];
    const top = adv ? Math.max(0.05, ...got.map((g) => (num(g[1]) === null ? 0 : Math.abs(g[1]) / adv))) : 0.05;
    const bars = got.map(([k, v]) => { const plot = h("span", { class: "lx-plot ls-share", "aria-hidden": "true" }); if (num(v) !== null && adv) L.rule(plot, { lo: -top * 1.05, hi: top * 1.05, v: v / adv, from: 0, tone: toneOf(v), k: 0.8, rug: [], refs: [{ v: 0, tall: 8 }], tall: 12 }); return h("div", { class: "ls-hr" }, h("span", null, k), h("b", { "data-tone": toneOf(v) }, F.money(v, true)), plot, h("i", null, num(v) === null ? "not measured" : adv ? F.pct(Math.abs(v) / adv, 1) + " of a typical day\u2019s volume" : "")); });
    const split = sh ? [["Price", num(sh.gamma)], ["Volatility", num(sh.vanna)], ["Moving together", num(sh.cross)]].filter((r) => r[1] !== null) : [], big = Math.max(1, ...split.map((r) => Math.abs(r[1])));
    const pic = h("div", { class: "lx-plot ls-hedge" }), clock = h("div", { class: "lx-plot ls-clock" });
    const where = byExpiry(x.card.panels);
    const f = frame(m, { title: "Hedging grid", say: "What dealers would trade by the next close to stay hedged.", tools: null, body: [
      h("div", { class: "ls-c ls-hc" }, G ? pic : none("No scenario grid: it needs the open-interest book."), where ? h("section", { class: "ls-p" }, h("header", { class: "ls-ph" }, h("h3", null, "Where the book sits"), h("span", null, "share by expiry; dealers long calls, short puts")), where) : null),
      h("div", { class: "ls-c" }, h("div", { class: "ls-hrs" }, bars),
        split.length ? pane("What moves it", "share of the variance", h("div", { class: "ls-split" }, split.map(([k, v]) => h("div", null, h("span", null, k), h("i", { "data-s": toneOf(v), style: { "--w": f3(Math.abs(v) / big) } }), h("b", null, F.pct(v, 0, true)))))) : null,
        gp && Array.isArray(gp.g) ? pane("Through the session", "gamma per 1%, the feed\u2019s minute read", clock) : null)] });
    if (G) stage(pic, (el, W, H) => {
      const rs = G.rows.map((r, i) => ({ ...r, i })).sort((a, b) => a.price - b.price), vals = G.cells.flat().filter(Boolean).map((c) => num(c.flow)).filter((v) => v !== null), hi = Math.max(0, ...vals), lo = Math.min(0, ...vals), y0 = 22, y1 = H - 34, x0 = 14, x1 = W - 118;
      const X = (v) => x0 + (v - rs[0].price) / (rs[rs.length - 1].price - rs[0].price) * (x1 - x0), Y = (v) => y0 + (hi - v) / ((hi - lo) || 1) * (y1 - y0), zero = Math.round(Y(0)) + 0.5;
      const svg = svgIn(el, W, H, "Dealer hedging by the next close against price, for three levels of volatility");
      s("rect", { x: 0, y: 0, width: x1, height: f1(zero), fill: fade(svg, "up", 0.07, 0, nextId("h")) }, svg);
      s("rect", { x: 0, y: f1(zero), width: x1, height: f1(y1 - zero), fill: fade(svg, "down", 0, 0.07, nextId("h")) }, svg);
      s("path", { class: "lx-hair", d: rs.map((r) => `M${Math.round(X(r.price)) + 0.5} ${y0 - 8}V${y1}`).join("") }, svg);
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${x1}` }, svg);
      const ends = [];
      const bandOf = (c, j) => rs.map((r) => [r, G.cells[r.i] && G.cells[r.i][j] ? num(G.cells[r.i][j].flow) : null]).filter((p) => p[1] !== null).map(([r, v]) => [X(r.price), Y(v)]);
      const by = G.cols.map((c, j) => ({ c, pts: bandOf(c, j) })).filter((b) => b.pts.length > 1).sort((a, b) => a.c.kV - b.c.kV);
      if (by.length > 1) { const a = by[0].pts, b = by[by.length - 1].pts.slice().reverse(); s("path", { d: smooth(a) + "L" + smooth(b).slice(1) + "Z", fill: hue("ice"), "fill-opacity": 0.075 }, svg); }
      G.cols.forEach((c, j) => {
        const pts = rs.map((r) => [r, G.cells[r.i] && G.cells[r.i][j] ? num(G.cells[r.i][j].flow) : null]).filter((p) => p[1] !== null).map(([r, v]) => [X(r.price), Y(v)]);
        if (pts.length < 2) return;
        const mid = c.kV === 0;
        beam(svg, smooth(pts), { tone: mid ? "white" : "ice", w: mid ? 1.9 : 1.4, k: mid ? 0.8 : c.kV > 0 ? 0.55 : 0, a: mid ? 1 : c.kV > 0 ? 0.95 : 0.6 });
        if (mid) for (const p of pts) point(svg, p[0], p[1], { r: 2, k: 0.4 });
        ends.push({ y: pts[pts.length - 1][1], t: "vol " + F.pct(c.vol, 1), c: mid ? "lx-tx-1" : "lx-tx-2" });
      });
      const high = by.length ? by.map((b) => b.pts).reduce((a, b) => (b[0][1] < a[0][1] ? b : a)) : null, falls = high ? high[0][1] < high[high.length - 1][1] : true;
      txt(svg, falls ? x1 - 8 : 8, 14, "Dealers buy", "lx-tx-3", falls ? "end" : "start"); txt(svg, falls ? 8 : x1 - 8, y1 - 6, "Dealers sell", "lx-tx-3", falls ? "start" : "end");
      ends.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14);
      for (const e of ends) txt(svg, x1 + 8, e.y + 4, e.t, e.c);
      const say = (v) => F.money(v, true) + (adv ? DOT + F.pct(Math.abs(v) / adv, 0) : "");
      for (const v of ticks(lo, hi, 4)) if (v !== 0 && ends.every((e) => Math.abs(e.y - Y(v)) > 14)) txt(svg, x1 + 8, Y(v) + 4, F.money(v, true));
      const col = (x1 - x0) / Math.max(1, rs.length - 1);
      for (const r of rs) { if (col < 62 && Math.abs(r.kS) === 1) continue; const px = clamp(X(r.price), x0 + 16, x1 - 16); txt(svg, px, H - 18, F.px(r.price), r.kS === 0 ? "lx-tx-1" : "lx-tx-2", "middle"); txt(svg, px, H - 5, r.kS === 0 ? "last close" : F.signed(r.kS) + " SD", "lx-tx-3", "middle"); }
      const N = rs.length;
      scrub(svg, { n: N, x: (i) => X(rs[i].price), start: Math.floor(N / 2), say: f.say, draw: (g, i) => { s("path", { class: "ls-cross", d: `M${f1(X(rs[i].price))} ${y0 - 8}V${y1}` }, g); G.cols.forEach((c, j) => { const v = G.cells[rs[i].i] && G.cells[rs[i].i][j] ? num(G.cells[rs[i].i][j].flow) : null; if (v !== null) point(g, X(rs[i].price), Y(v), { tone: toneOf(v), r: 3, k: 0.9 }); }); },
        read: (i) => "At " + F.px(rs[i].price) + ": " + G.cols.map((c, j) => { const v = G.cells[rs[i].i] && G.cells[rs[i].i][j] ? num(G.cells[rs[i].i][j].flow) : null; return (v === null ? DASH : say(v)) + " at vol " + F.pct(c.vol, 0); }).join(", ") + "." });
    });
    if (gp && Array.isArray(gp.g)) stage(clock, (el, W, H) => {
      const g = gp.g.map(num), fl = Array.isArray(gp.f) ? gp.f.map(num) : [], all = g.concat(fl).filter((v) => v !== null).concat(0), hi = Math.max(...all), lo = Math.min(...all), X = (i) => i / (gp.m.length - 1) * (W - 64), Y = (v) => 8 + (hi - v) / ((hi - lo) || 1) * (H - 30);
      const svg = svgIn(el, W, H, "Dealer gamma through the session: the book and the day\u2019s flow"), o = F.open(x.card.sessionDate);
      s("path", { class: "lx-rule-l", d: `M0 ${Math.round(Y(0)) + 0.5}H${W - 64}` }, svg);
      const ends = [];
      for (const [vs, tone, t] of [[g, "ice", "book"], [fl, "amber", "flow"]]) { const pts = vs.map((v, i) => (v === null ? null : [X(i), Y(v)])).filter(Boolean); if (pts.length < 2) continue; beam(svg, pathOf(pts), { tone, w: 1.4, k: 0.45 }); point(svg, ...pts[pts.length - 1], { tone, r: 2.2, k: 0.9 }); ends.push({ y: pts[pts.length - 1][1] + 4, t: t + " " + F.money(vs.filter((v) => v !== null).pop(), true) }); }
      ends.sort((a, b) => a.y - b.y); if (ends.length > 1) ends[1].y = Math.max(ends[1].y, ends[0].y + 13);
      for (const e of ends) txt(svg, W - 58, e.y, e.t.split(" ")[1], "lx-tx-1");
      for (const e of ends) txt(svg, W - 58, e.y + (ends.length > 1 && Math.abs(ends[0].y - ends[1].y) < 26 ? 0 : 12), Math.abs(ends[0].y - (ends[1] || { y: 99 }).y) < 26 ? "" : e.t.split(" ")[0]);
      for (const mm of [0, 120, 240, 389]) { const i = gp.m.findIndex((q) => q >= mm); if (i >= 0 && o !== null) txt(svg, X(i), H - 5, F.tick(o + mm), "lx-tx-3", mm === 0 ? "start" : mm === 389 ? "end" : "middle"); }
    });
    return true;
  }

  const right = (cp) => h("span", { class: "ls-cp", "data-cp": cp, "aria-label": cp === "C" ? "Call" : "Put" }, cp);
  const contract = (k, cp, day) => h("th", { scope: "row" }, h("b", null, strike(k)), right(cp), h("i", null, F.day(day)));
  const bar = (v, top, tone) =>  h("span", { class: "ls-bar", style: { "--w": top ? f3(Math.min(1, Math.abs(v) / top)) : "0" }, "data-tone": tone || null, "aria-hidden": "true" });

  const sc = (table) => { const el = h("div", { class: "ls-sc" }, table); requestAnimationFrame(() => whole(el)); return el; };

  function tape(m, x) {
    const P = x.card.panels, tc = ok(P.topContracts), oi = ok(P.oiDeltas), dp = ok(P.darkpool), al = ok(x.cardX.alerts), dl = ok(x.cardX.dpLevels);
    if (!tc && !oi && !dp && !al) return false;
    const panes = [], o = F.open(x.card.sessionDate), clockOf = (mm) => (o === null ? DASH : F.tick(o + mm));
    if (tc && Array.isArray(tc.rows) && tc.rows.length) {
      const rows = tc.rows.filter((r) => num(r.vol) !== null), top = Math.max(...rows.map((r) => r.vol));
      panes.push(pane("Busiest contracts", rows.length + " of " + F.int(tc.total || rows.length), sc(h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, ["Contract", "Volume", "Open", "Vol/OI", "IV", "Ask less bid"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", null, rows.map((r) => h("tr", null, contract(r.k, r.cp, r.expiry), h("td", null, bar(r.vol, top), F.num(r.vol)), h("td", null, num(r.oi) === null ? DASH : F.num(r.oi)), h("td", null, num(r.oi) > 0 ? F.px(r.vol / r.oi, r.vol / r.oi < 10 ? 1 : 0) + "\u00d7" : DASH), num(r.iv) === null || r.iv > 5 ? h("td", { class: "ls-dim" }, String(r.expiry) <= String(x.card.sessionDate) ? "expired" : DASH) : h("td", { class: "ls-ice" }, F.pct(r.iv, 0)), h("td", { "data-tone": toneOf(r.aggr) }, num(r.aggr) === null ? DASH : F.num(r.aggr, true)))))))));
    }
    if (oi && Array.isArray(oi.rows) && oi.rows.length) {
      const rows = oi.rows.filter((r) => r && num(r.diff) !== null), top = Math.max(1, ...rows.map((r) => Math.abs(r.diff)));
      panes.push(pane("Open interest, one day", rows.length + " largest changes", sc(h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, ["Contract", "Change", "Now", "Days up"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", null, rows.map((r) => h("tr", null, contract(r.k, r.cp, r.exp), h("td", { "data-tone": toneOf(r.diff) }, bar(r.diff, top, toneOf(r.diff)), F.num(r.diff, true)), h("td", null, num(r.currOi) === null ? DASH : F.num(r.currOi)), h("td", null, num(r.oiUpDays) === null ? DASH : String(r.oiUpDays)))))))));
    }
    let say = () => {};
    if (al && Array.isArray(al.dots) && al.dots.length) {
      const pic = h("div", { class: "lx-plot ls-dots" }), dots = al.dots.filter((d) => num(d.p) !== null && num(d.m) !== null).sort((a, b) => b.p - a.p);
      const tellOf = (d) => strike(d.k) + d.cp + " " + F.day(d.e) + ", " + F.money(d.p) + " at " + clockOf(d.m) + " TRT, " + (asked(d) === null ? "side not stated" : F.pct(asked(d), 0) + " on the ask side") + (d.sw ? ", a sweep" : "") + ".";
      panes.push(pane("Flagged windows", "the " + dots.length + " largest of " + F.int(al.n) + since(al, clockOf) + DOT + F.money(al.prem) + " in all", pic));
      stage(pic, (el, W, H) => {
        const top = dots[0].p, low = dots[dots.length - 1].p, x1 = W - 8, y1 = H - 18, first = Math.max(0, Math.min(...dots.map((d) => d.m)) - 6), lastM = 390;
        const X = (v) => 8 + (v - first) / (lastM - first) * (x1 - 60), Y = (v) => 14 + (Math.log(top) - Math.log(v)) / ((Math.log(top) - Math.log(low)) || 1) * (y1 - 34), R = (v) => 2.5 + 9 * Math.sqrt(v / top);
        const svg = svgIn(el, W, H, "Flagged windows by time and premium"), marks = ticks(first, lastM, 4).filter((v) => v >= first && v <= lastM);
        s("path", { class: "lx-hair", d: marks.map((v) => `M${Math.round(X(v)) + 0.5} 0V${y1}`).join("") }, svg);
        for (const v of marks) txt(svg, X(v), H - 4, clockOf(v), "lx-tx-3", "middle");
        const taken = [], order = dots.slice().sort((a, b) => a.m - b.m);
        for (const d of dots.slice().reverse()) { const t = leanOf(d), tone = t > 0 ? "up" : t < 0 ? "down" : "flat"; s("circle", { cx: f1(X(d.m)), cy: f1(Y(d.p)), r: f1(R(d.p)), fill: hue(tone), "fill-opacity": 0.22, stroke: hue(tone), "stroke-opacity": 0.9, "stroke-width": 1 }, svg); }
        for (const d of dots) { const t = strike(d.k) + d.cp + " " + F.money(d.p), w = t.length * 6, lx = X(d.m) + R(d.p) + 4 + w > W ? X(d.m) - R(d.p) - 4 - w : X(d.m) + R(d.p) + 4, y = Y(d.p) + 4; if (taken.length > 7 || lx < 0) continue; const b = [lx, y - 10, lx + w, y + 3]; if (taken.some((q) => b[0] < q[2] + 4 && b[2] > q[0] - 4 && b[1] < q[3] + 1 && b[3] > q[1] - 1) || dots.some((q) => q !== d && X(q.m) + R(q.p) > b[0] && X(q.m) - R(q.p) < b[2] && Y(q.p) + R(q.p) > b[1] && Y(q.p) - R(q.p) < b[3])) continue; taken.push(b); txt(svg, lx, y, t, "lx-tx-2"); }
        scrub(svg, { n: order.length, x: (i) => X(order[i].m), say: (t) => say(t), read: (i) => tellOf(order[i]), draw: (g, i) => { const d = order[i]; s("circle", { cx: f1(X(d.m)), cy: f1(Y(d.p)), r: f1(R(d.p) + 3), fill: "none", stroke: hue("--label-1"), "stroke-width": 1.4 }, g); } });
      });
    }
    if (dl || (dp && dp.rows && dp.rows.length)) {
      const rows = dp ? dp.rows.filter((r) => num(r.prem) !== null && r.canceled !== true) : [], prof = dl ? (dl.profile || []).filter((q) => num(q.px) !== null).sort((a, b) => b.px - a.px) : [], pic = h("div", { class: "lx-plot ls-shelf" });
      const list = rows.length ? sc(h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, ["Print", "Price", "Size"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, rows.slice(0, 12).map((r) => h("tr", null, h("th", { scope: "row" }, h("b", null, F.money(r.prem)), h("i", null, F.time(r.at, false))), h("td", null, F.px(r.px)), h("td", null, F.num(r.size))))))) : null;
      panes.push(pane("Off exchange", dl && num(dl.darkShare) !== null ? F.pct(dl.darkShare, 0) + " of the volume near spot" : rows.length + " largest prints", h("div", { class: prof.length > 3 || rows.length > 2 ? "ls-two" : "ls-one" }, prof.length > 3 || rows.length > 2 ? pic : null, list)));
      if (prof.length <= 3 && rows.length > 2) stage(pic, (el, W, H) => {
        const at = rows.map((r) => ({ r, t: Date.parse(r.at) })).filter((q) => Number.isFinite(q.t) && num(q.r.px) > 0), ps = at.map((q) => q.r.px), ts = at.map((q) => q.t), x1 = W - 52, y1 = H - 18, big = Math.max(...at.map((q) => q.r.prem));
        let lo = Math.min(...ps), hi = Math.max(...ps), a = Math.min(...ts), b = Math.max(...ts);
        const pad = Math.max((hi - lo) * 0.18, hi * 0.0004), gap = Math.max((b - a) * 0.06, 6e4);
        lo -= pad; hi += pad; a -= gap; b += gap;
        const X = (t) => 6 + (t - a) / (b - a) * (x1 - 12), Y = (v) => 6 + (hi - v) / (hi - lo) * (y1 - 10), R = (v) => 2.5 + 13 * Math.sqrt(v / big), svg = svgIn(el, W, H, "The largest off-exchange prints by time and price"), order = at.slice().sort((p, q) => p.t - q.t);
        const marks = ticks(lo, hi, 4).filter((v) => v > lo && v < hi);
        s("path", { class: "lx-hair", d: marks.map((v) => `M0 ${Math.round(Y(v)) + 0.5}H${x1}`).join("") }, svg);
        for (const v of marks) txt(svg, W, Y(v) + 4, F.px(v), "lx-tx-3", "end");
        for (const k of [0, 0.5, 1]) { const t = a + gap + (b - a - 2 * gap) * k; txt(svg, X(t), H - 4, F.time(new Date(t).toISOString(), false), "lx-tx-3", k === 0 ? "start" : k === 1 ? "end" : "middle"); }
        for (const q of at) s("circle", { cx: f1(X(q.t)), cy: f1(Y(q.r.px)), r: f1(R(q.r.prem)), fill: hue("white"), "fill-opacity": 0.16, stroke: hue("white"), "stroke-opacity": 0.8, "stroke-width": 1 }, svg);
        scrub(svg, { n: order.length, x: (i) => X(order[i].t), say: (t) => say(t), draw: (g, i) => { const q = order[i]; s("circle", { cx: f1(X(q.t)), cy: f1(Y(q.r.px)), r: f1(R(q.r.prem) + 3), fill: "none", stroke: hue("--label-1"), "stroke-width": 1.4 }, g); }, read: (i) => { const q = order[i].r; return F.money(q.prem) + " at " + F.px(q.px) + ", " + F.time(q.at, false) + " TRT, " + F.num(q.size) + " shares."; } });
      });
      if (prof.length > 3) stage(pic, (el, W, H) => {
        const top = Math.max(...prof.map((q) => (num(q.dark) || 0) + (num(q.lit) || 0))) || 1, hi = prof[0].px, lo = prof[prof.length - 1].px, y1 = H - 8, X = (v) => 52 + v / top * (W - 56), Y = (v) => 8 + (hi - v) / ((hi - lo) || 1) * (y1 - 8), shelf = new Set((dl.shelves || []).map((q) => q.px)), th = clamp((y1 - 8) / prof.length * 0.7, 2, 8);
        const svg = svgIn(el, W, H, "Off-exchange and exchange volume by price"), used = [];
        for (const q of prof) { const dk = num(q.dark) || 0, lt = num(q.lit) || 0, y = Y(q.px); if (lt) s("rect", { x: f1(X(dk)), y: f1(y - th / 2), width: f1(Math.max(1, X(dk + lt) - X(dk))), height: f1(th), class: "ls-lit" }, svg); s("rect", { x: 52, y: f1(y - th / 2), width: f1(Math.max(1, X(dk) - 52)), height: f1(th), class: shelf.has(q.px) ? "ls-dark is-shelf" : "ls-dark" }, svg); }
        for (const q of prof.slice().sort((a, b) => (shelf.has(b.px) ? 1 : 0) - (shelf.has(a.px) ? 1 : 0))) { const y = Y(q.px) + 4; if (used.some((u) => Math.abs(u - y) < 13) || y > H - 2) continue; used.push(y); txt(svg, 46, y, F.px(q.px), shelf.has(q.px) ? "lx-tx-1" : "lx-tx-3", "end"); }
        const S = num(dl.spot); if (S !== null && S < hi && S > lo) s("path", { class: "ls-spot", d: `M50 ${f1(Y(S))}H${W}` }, svg);
      });
    }
    const f = frame(m, { title: "Prints", say: "Where " + dayName(x.card.sessionDate) + "\u2019s contracts, premium and stock changed hands.", tools: null, body: panes });
    say = f.say;
    return true;
  }

  function movelab(m, x) {
    const ML = window.FlowsUI.moveLab;
    if (!ML || !ML.read) return false;
    const T = x.card.ticker, input = ML.inputOf({ card: x.card, cardX: x.cardX, spot: x.spot, closes: x.closes }), days = movesOf(input.closes, input.breaks, 1), S = num(x.spot);
    if (days.length < 60 || !(S > 0)) return false;
    const pm = ok(x.card.panels.pricedMove), span = pm && num(pm.sessions) > 1 && num(pm.impliedMove) !== null ? pm.sessions : null, far = span ? movesOf(input.closes, input.breaks, span).map((q) => Math.abs(q.r)) : [];
    const E = x.cardX.earnings, hot = reacted(E && E.events, days.map((q) => q.d)), last = days[days.length - 1];
    const pic = h("div", { class: "lx-plot ls-days" }), figs = h("div", { class: "ls-figs" }), tab = h("section", { class: "ls-p" }), year = h("section", { class: "ls-p" }), kin = h("section", { class: "ls-p" });
    const f = frame(m, { title: "Move lab", say: "Each dot is a day of the past year, from the last price.", tools: null, body: [pic, h("div", { class: "ls-c" }, figs, tab, year, kin)] });
    let row = null, lost = false, rel = null;
    const signed = (v) => F.pct(v, Math.abs(v) < 0.1 ? 1 : 0, true);
    const price = (v) => F.px(v, S < 20 ? 2 : S < 1000 ? 1 : 0);

    function draw() {
      const M = row ? ML.model(input, row) : { ladder: [], sig: null, why: lost ? "The nightly universe could not be read." : "Reading the typical day\u2026", report: ML.model(input, { why: "" }).report, implied: ML.model(input, { why: "" }).implied }, sig = M.sig, rp = M.report || {};
      figs.replaceChildren(
        h("div", null, h("span", null, "Typical day"), h("b", null, sig === null ? DASH : "\u00b1" + F.pct(sig, 2)), h("i", null, sig === null ? "" : "\u00b1$" + F.px(S * sig, 2))),
        h("div", null, h("span", null, span ? "Options, " + span + " sessions" : "Options"), h("b", { "data-tone": "ice" }, span ? "\u00b1" + F.pct(pm.impliedMove, 1) : DASH), h("i", null, span && num(pm.impliedLow) !== null ? price(pm.impliedLow) + " to " + price(pm.impliedHigh) : "not priced")),
        h("div", null, h("span", null, rp.state === "reacted" ? "Reported" : "Next report"), h("b", { "data-tone": rp.date || rp.state === "reacted" ? "amber" : null }, rp.state === "reacted" ? (rp.age === 0 ? "today" : "1 day ago") : rp.date ? F.day(rp.date) : DASH), h("i", null, rp.state === "reacted" ? "" : rp.date ? [num(rp.sessions) === null ? null : rp.sessions + " sessions", rp.confirmed === null || rp.confirmed === undefined ? null : rp.confirmed ? "confirmed" : "estimated"].filter(Boolean).join(", ") : "none on record")));
      const cells = M.ladder.map((q) => { const c = q.count, how = c.how || "", one = /1 in (\d+) sessions/.exec(how), iv = /interval 1 in (\d+) to 1 in (\d+)/.exec(how), law = 252 * beyond(q.k); return h("tr", null, h("th", { scope: "row" }, h("b", null, q.k + "\u00d7"), h("i", null, "\u00b1" + F.pct(q.move, 1))), h("td", { "data-tone": "up" }, price(q.up)), h("td", { "data-tone": "down" }, price(q.down)), h("td", null, c.hits === undefined ? DASH : String(c.hits)), h("td", { class: "ls-dim" }, law >= 1 ? F.int(law) : law >= 0.1 ? F.px(law, 1) : "<0.1"), h("td", null, c.hits === undefined ? DASH : /rarer/.test(how) ? "under 1 in 250" : one ? "1 in " + one[1] : DASH, iv ? h("i", null, iv[1] + "\u2013" + iv[2]) : null)); });
      tab.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "How far, how often"), h("span", null, "days of the last 252")),
        cells.length ? h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, [["Size"], ["Rise to"], ["Fall to"], ["Days"], ["Normal", "Days a normal law with the same typical day would give"], ["One in", "With its 95% interval"]].map(([t, d]) => h("th", { scope: "col", title: d || null }, t)))), h("tbody", null, cells)) : h("p", { class: "ls-none" }, M.why, lost ? h("button", { type: "button", class: "ui-more", onclick: () => load() }, "Retry") : null));
      if (span && far.length > 60) {
        const at = far.filter((v) => v <= pm.impliedMove).length / far.length, plot = h("span", { class: "lx-plot ls-share", "aria-hidden": "true" });
        L.rule(plot, { lo: 0, hi: Math.max(...far, pm.impliedMove) * 1.02, v: pm.impliedMove, rug: far, tone: "ice", k: 0.9, fill: true });
        year.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "Is it priced"), h("span", null, "the year\u2019s " + span + "-session moves")), plot, h("p", { class: "ls-key" }, "The priced move is larger than ", h("b", null, F.pct(at, 0)), " of them."));
      } else year.replaceChildren();
      drawKin();
      stage(pic, (el, W, H) => {
        const top = sig ? Math.max(4.35 * sig, ...days.map((q) => Math.abs(q.r) * 1.04)) : Math.max(...days.map((q) => Math.abs(q.r))) * 1.05, lim = sig ? Math.min(top, 5.4 * sig) : top, near = days.slice().sort((a, b) => Math.abs(a.r) - Math.abs(b.r)), y0 = sig ? 34 : 8, base = H - 44, mid = W / 2, X = (r) => mid + clamp(r, -lim, lim) / lim * (mid - 12);
        let step = clamp(W / 38, 11, 26), laid;
        do { step -= 0.5; laid = pile(near.map((q) => X(q.r) - mid), step); } while (step > 4 && Math.max(...laid.map((p) => p.lvl)) + 1.5 > (base - y0) / step);
        const R = step / 2 - Math.max(0.5, step * 0.08), svg = svgIn(el, W, H, "Daily moves of the past year at the price each would give"), at = near.map((q, i) => ({ q, x: mid + laid[i].col * step, y: base - (laid[i].lvl + 0.5) * step - 2 }));
        if (sig) {
          for (const k of [1, 2, 3, 4]) for (const t of [1, -1]) { const px = X(t * k * sig); if (k * sig > lim) continue; s("path", { class: "lx-hair", d: `M${Math.round(px) + 0.5} ${y0 - 6}V${base}` }, svg); txt(svg, px, 13, F.signed(t * k) + "\u00d7", "lx-tx-2", "middle"); if (W > 560 || k % 2 === 0) { txt(svg, px, base + 17, price(S * Math.exp(t * k * sig)), "lx-tx-2", "middle"); txt(svg, px, base + 31, signed(Math.expm1(t * k * sig)), "lx-tx-3", "middle"); } }
          const bin = step / (mid - 12) * lim, curve = Array.from({ length: 97 }, (_, i) => { const z = -4 + i / 12, days252 = days.length * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * bin / sig; return [X(z * sig), base - 2 - days252 * step]; });
          s("path", { d: smooth(curve), class: "ls-law" }, svg);
          const lip = curve[55]; if (W > 560) txt(svg, lip[0] + 12, lip[1] - 7, "a normal law", "lx-tx-3");
        }
        s("path", { class: "ls-spot", d: `M${f1(mid)} ${y0 - 6}V${base}` }, svg);
        txt(svg, mid, base + 17, F.px(S), "lx-tx-1", "middle");
        s("path", { class: "lx-rule-l", d: `M0 ${base + 0.5}H${W}` }, svg);
        for (const p of at) { const z = sig ? Math.abs(p.q.r) / sig : 1, tone = toneOf(p.q.r); s("circle", { cx: f1(p.x), cy: f1(p.y), r: f1(R), class: "ls-day", "data-tone": z >= 1 ? tone : null, "data-far": z >= 2 ? "1" : null, "data-hot": hot.has(p.q.d) ? "1" : null }, svg); }
        const im = input.implied && num(input.implied.low) !== null && num(input.implied.high) !== null ? [Math.log(input.implied.low / S), Math.log(input.implied.high / S)] : null;
        if (im) { const a = f1(X(im[0])), b = f1(X(im[1])), y = base - 2; s("path", { class: "ls-jaw", d: `M${a} ${y}v-15m0 0h5M${a} ${y}h5M${b} ${y}v-15m0 0h-5M${b} ${y}h-5` }, svg); }
        const now = at.find((p) => p.q === last); point(svg, now.x, now.y, { r: R, k: 1 });
        const used = im ? im.map((v) => [X(v) - 6, base - 18, X(v) + 6, base]) : [], tag = (p, cls) => { const t = F.day(p.q.d) + " " + F.pct(p.q.r, 1, true), w = t.length * 6, side = p.x > mid ? -1 : 1; for (const [dx, dy] of [[0, -R - 7], [side * (w / 2 + R + 4), 4], [0, -R - 22]]) { const cx = clamp(p.x + dx, w / 2 + 2, W - w / 2 - 2), y = p.y + dy, b = [cx - w / 2, y - 11, cx + w / 2, y + 3]; if (b[1] < y0 || used.some((u) => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]) || at.some((q) => q !== p && q.x + R > b[0] && q.x - R < b[2] && q.y + R > b[1] && q.y - R < b[3])) continue; used.push(b); txt(svg, cx, y, t, cls, "middle"); return; } };
        const order = at.slice().sort((a, b) => a.q.r - b.q.r);
        tag(now, "lx-tx-1");
        for (const p of [order[0], order[order.length - 1], order[1], order[order.length - 2]]) if (p !== now) tag(p, "lx-tx-2");
        scrub(svg, { n: order.length, x: (i) => order[i].x, start: order.indexOf(now), say: f.say, draw: (g, i) => { s("circle", { cx: f1(order[i].x), cy: f1(order[i].y), r: f1(R + 2.5), fill: "none", stroke: hue("--label-1"), "stroke-width": 1.4 }, g); },
          read: (i) => { const q = order[i].q; return F.day(q.d) + ": " + F.pct(Math.expm1(q.r), 2, true) + (sig ? ", " + F.px(Math.abs(q.r) / sig, 1) + " typical days" : "") + (hot.has(q.d) ? ", after a report" : "") + ". From here " + F.px(S * Math.exp(q.r)) + "."; } });
      });
    }

    function drawKin() {
      const v = rel && rel.status === "ok" ? rel : null, basis = (rel && rel.basis) || {}, why = { pending: "The nightly writes this after the close.", absent: "Too little history: 120 of 126 sessions are needed.", market: "This is the market fund itself.", thin: "Too little history tonight.", failed: "The nightly relations could not be read." };
      kin.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "Moves with"), h("span", null, v ? "beyond the market, " + basis.window + " sessions" : "")),
        !rel ? h("p", { class: "ls-none" }, "Reading\u2026") : !v ? h("p", { class: "ls-none" }, why[rel.status] || why.failed, rel.status === "failed" ? h("button", { type: "button", class: "ui-more", onclick: () => { rel = null; drawKin(); readKin(); } }, "Retry") : null)
          : v.partners.length ? h("ul", { class: "ls-kin" }, v.partners.map((q) => h("li", null, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(q.t) }, q.t), h("i", { "aria-hidden": "true", style: { "--w": f3(Math.max(0, Math.min(1, q.r))) } }), h("b", null, F.px(q.r, 2))))) : h("p", { class: "ls-none" }, "No name moves with it beyond the market."),
        ...(v ? [h("p", { class: "ls-key" }, "Beta ", h("b", null, F.px(v.beta, 2)), " to " + basis.market + ", which explains ", h("b", null, F.pct(v.r2, 0)), " of its days.")] : []));
    }
    const readKin = () => ML.read.related(T).then((v) => { rel = v && typeof v.status === "string" ? v : { status: "failed" }; }, () => { rel = { status: "failed" }; }).then(() => { if (m.contains(kin)) drawKin(); });
    const load = () => { lost = false; draw(); ML.read.universe().then((u) => { row = ML.rowOf(u, T); }, () => { lost = true; }).then(() => { if (m.contains(pic)) draw(); }); };
    readKin();
    load();
    return true;
  }

  function network(m, x) {
    const N = window.FlowsUI.flowNet, X = x.cardX, vc = x.card.panels.volContext;
    if (!N || !X.alerts) return false;
    const net = N.model(X.alerts, { session: x.card.sessionDate, spot: x.spot, term: vc && vc.term && Array.isArray(vc.term.rows) ? vc.term.rows : null, iv30: num(vc && vc.iv30) });
    if (net.state !== "ok" && net.state !== "thin") { frame(m, { title: "Flow network", say: net.reason, tools: null, body: [] }); return true; }
    const name = new Map(net.columns.flatMap((c) => c.nodes.map((n) => [n.id, n]))), money = (v) => F.money(v), share = (n) => (n.pct === 0 ? "<1%" : n.pct + "%");
    const pic = h("div", { class: "lx-plot ls-net" }), dots = X.alerts.dots.filter((d) => num(d.p) > 0).sort((a, b) => b.p - a.p), o = F.open(x.card.sessionDate);
    const info = UI.infoButton("the flow network", () => ({ title: "Flow network", lead: "Where the flagged premium went: side, expiry, strike and flags of the same windows.", notes: ["Green is premium that gains if the stock rises: calls on the ask side and puts on the bid side. Red is the reverse. This is a convention.", "Premium with no stated side is left out" + (net.excluded.noSidePrem > 0 ? ": " + money(net.excluded.noSidePrem) + " here." : "."), "Near the money is within a quarter of a standard deviation to the window\u2019s own expiry."] }));
    const at = h("span", { class: "ls-at" }, net.windows + " largest of " + F.int(net.n === null ? net.windows : net.n) + " windows" + since(X.alerts, (v) => (o === null ? "" : F.tick(o + v))) + (net.cover === null ? "" : DOT + F.pct(net.cover, 0) + " of their premium"));
    const cols = net.columns.map((c) => c.title), top = net.paths[0].v;
    const paths = pane("Largest paths", "of " + net.paths.length, sc(h("table", { class: "ls-tb ls-path" }, h("thead", null, h("tr", null, cols.concat("Premium").map((t) => h("th", { scope: "col" }, t === "Strike against spot" ? "Strike" : t)))), h("tbody", null, net.paths.map((p) => { const up = BOUGHT.has(p.ids[0]) ? "up" : "down"; return h("tr", null, p.ids.map((id, i) => h(i ? "td" : "th", { scope: i ? null : "row" }, i ? name.get(id).label : h("b", { "data-tone": up }, name.get(id).label))), h("td", null, bar(p.v, top, up), money(p.v))); })))));
    const lab = document.getElementById("fxFlowlab"), osi = (d) => x.card.ticker + d.e.slice(2, 4) + d.e.slice(5, 7) + d.e.slice(8, 10) + d.cp + String(Math.round(d.k * 1000)).padStart(8, "0");
    const open = (d) => { const c = osi(d), go = () => window.FlowsUI.drill && window.FlowsUI.drill.open({ c }); if (window.FlowsUI.drill) go(); else UI.defer("drill").then(go); };
    const wins = pane("Largest windows", lab ? "open one for its prints" : "", sc(h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, ["Contract", "Time", "Ask side", "Flags", "Premium"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, dots.map((d) => { const t = leanOf(d), tone = t > 0 ? "up" : t < 0 ? "down" : null, head = contract(d.k, d.cp, d.e); if (lab && /^\d{4}-\d{2}-\d{2}$/.test(String(d.e))) { const b = h("button", { type: "button", class: "ls-open" }, ...head.childNodes); b.addEventListener("click", () => open(d)); head.replaceChildren(b); } return h("tr", null, head, h("td", null, o === null || num(d.m) === null ? DASH : F.tick(o + d.m)), h("td", { "data-tone": tone, title: asked(d) === null ? "The feed gave these prints no side" : null }, asked(d) === null ? DASH : F.pct(asked(d), 0)), h("td", { class: "ls-dim" }, [d.sw ? "sweep" : null, d.op ? "opening" : null].filter(Boolean).join(", ") || DASH), h("td", null, bar(d.p, dots[0].p, tone), money(d.p))); })))));
    const f = frame(m, { title: "Flow network", say: "Where the flagged premium went.", tools: at, body: [net.state === "ok" ? pic : null, h("div", { class: "ls-two ls-nets" }, paths, wins)] });
    f.info(info);
    if (net.state === "thin") return true;
    let sel = net.columns[0].nodes.slice().sort((a, b) => b.v - a.v)[0].id;
    const saidOf = (id) => { const r = N.readout(net, id), best = r.others.map((q) => q.rows[0] && [q.rows[0].label, q.rows[0].v / r.v]).filter(Boolean); return r.label.replace(" \u00b7 ", ", ") + ": " + money(r.v) + ", " + share(name.get(id)) + " of the premium. Most: " + best.map(([t, v]) => t.toLowerCase().replace(" \u00b7 ", ", ") + " " + F.pct(v, 0)).join("; ") + "."; };
    stage(pic, (el, W, H) => {
      const btns = new Map(), narrow = W < 640;
      el.toggleAttribute("data-list", narrow);
      if (narrow) {
        el.replaceChildren(...net.columns.map((c) => h("section", { class: "ls-nl" }, h("h4", null, c.title), c.nodes.map((n) => { const up = net.parts.filter((p) => p.nodes[c.index] === n.id && BOUGHT.has(p.nodes[0])).reduce((a, p) => a + p.v, 0), big = Math.max(...c.nodes.map((q) => q.v)); return h("div", null, h("span", null, n.label), h("i", { "aria-hidden": "true", style: { "--w": f3(n.v / big), "--u": f3(up / n.v) } }), h("b", null, money(n.v)), h("em", null, share(n))); }))));
        return;
      }
      const label = 148, xs = net.columns.map((c, j) => Math.round(j * (W - label - 12) / Math.max(1, net.columns.length - 1))), g = river(net, { H: H - 6, top: 30, gap: 16, xs, bar: 7 });
      const svg = svgIn(el, W, H, "Flagged premium by side, expiry, strike and flags"), base = s("g", null, svg), lit = s("g", null, svg);
      net.columns.forEach((c, j) => txt(svg, xs[j], 12, c.title, "lx-tx-3"));
      const ribbon = (b, dy, hh) => { const c = (b.xb - b.xa) * 0.45, y1 = b.ya + dy, y2 = b.yb + dy; return `M${f1(b.xa)} ${f1(y1)}C${f1(b.xa + c)} ${f1(y1)} ${f1(b.xb - c)} ${f1(y2)} ${f1(b.xb)} ${f1(y2)}v${f1(hh)}C${f1(b.xb - c)} ${f1(y2 + hh)} ${f1(b.xa + c)} ${f1(y1 + hh)} ${f1(b.xa)} ${f1(y1 + hh)}Z`; };
      for (const b of g.bands) s("path", { d: ribbon(b, 0, Math.max(0.6, b.h)), class: "ls-band", "data-tone": b.up ? "up" : "down" }, base);
      const ys = net.columns.map((c) => { const at = c.nodes.map((n) => { const p = g.pos.get(n.id); return p.y + p.h / 2; }); for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + 32); const over = at.length ? at[at.length - 1] - (H - 16) : 0; if (over > 0) for (let i = at.length - 1; i >= 0; i--) at[i] = Math.min(at[i] - (i === at.length - 1 ? over : 0), i === at.length - 1 ? Infinity : at[i + 1] - 32); return at; });
      net.columns.forEach((c, j) => c.nodes.forEach((n, i) => {
        const p = g.pos.get(n.id);
        for (const [t, a, b] of [["up", p.y, p.y + p.up], ["down", p.y + p.up, p.y + p.h]]) if (b - a > 0.4) s("rect", { x: p.x, y: f1(a), width: 7, height: f1(b - a), class: "ls-node", "data-tone": t }, svg);
        const b = h("button", { type: "button", class: "ls-nb", "aria-pressed": "false", "aria-label": c.title + ", " + n.label + ": " + money(n.v) + ", " + share(n), style: { left: p.x + 13 + "px", top: ys[j][i] - 16 + "px" } }, h("b", null, n.label), h("span", null, money(n.v), h("em", null, share(n))));
        b.addEventListener("click", () => pick(n.id)); b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") light(n.id); }); b.addEventListener("pointerleave", () => light(sel)); b.addEventListener("focus", () => pick(n.id));
        b.addEventListener("keydown", (e) => { const to = e.key === "ArrowDown" ? c.nodes[i + 1] : e.key === "ArrowUp" ? c.nodes[i - 1] : e.key === "ArrowRight" ? (net.columns[j + 1] || { nodes: [] }).nodes[0] : e.key === "ArrowLeft" ? (net.columns[j - 1] || { nodes: [] }).nodes[0] : null; if (to) { e.preventDefault(); btns.get(to.id).focus(); } });
        btns.set(n.id, b); el.append(b);
      }));
      function light(id) {
        lit.replaceChildren();
        for (const b of g.bands) { const v = b.parts.filter((p) => p.nodes.includes(id)).reduce((a, p) => a + p.v, 0); if (v > 0) s("path", { d: ribbon(b, 0, Math.max(0.8, v * g.k)), class: "ls-band is-on", "data-tone": b.up ? "up" : "down" }, lit); }
        for (const [k, b] of btns) { b.setAttribute("aria-pressed", String(k === id)); }
        f.say(saidOf(id));
      }
      function pick(id) { sel = id; light(id); }
      light(sel);
    });
    return true;
  }

  function gamma(card, ticker) {
    const pr = profileOf(card), pic = h("div", { class: "lx-plot ls-gvp" }), side = h("aside", { class: "ls-c ls-gvs" }), say = h("p", { class: "ls-say" }), el = h("div", { class: "ls-gv" }, say, pic, side);
    if (!pr || pr.spot === null) return { el, has: false, key: "", repaint() {} };
    let kept = null, apply = () => {};
    const S = pr.spot, at = (v) => atOf(pr.pts, v), here = at(S), all = window.FlowsUI.luxName && window.FlowsUI.luxName.total ? num(window.FlowsUI.luxName.total()) : null, lo = pr.pts[0][0], hi = pr.pts[pr.pts.length - 1][0], zones = signs(pr.pts);
    const c = card.panels.context || {}, keys = Array.isArray(c.candleKeys) ? c.candleKeys : ["date", "open", "high", "low", "close", "volume"], di = keys.indexOf("date"), ci = keys.indexOf("close"), vi = keys.indexOf("volume");
    const bars = (Array.isArray(c.candles) ? c.candles : []).filter((r) => Array.isArray(r) && num(r[ci]) > 0).map((r) => ({ d: r[di], c: r[ci], v: num(r[vi]) })), day = bars.slice(-20).filter((r) => r.v > 0).map((r) => r.c * r.v).sort((a, b) => a - b), vary = ok(card.panels.variation), adv = num(vary && vary.inputs && vary.inputs.adv) ?? (day.length > 4 ? (day[(day.length - 1) >> 1] + day[day.length >> 1]) / 2 : null);
    let n = 15;
    while (n < Math.min(120, bars.length) && bars[bars.length - n - 1].c >= lo && bars[bars.length - n - 1].c <= hi) n++;
    const shown = bars.slice(-n), book = card.panels.levels && card.panels.levels.book ? card.panels.levels.book : {}, kinds = new Map(((card.panels.levels || {}).levels || []).map((l) => [l.kind, l.px]));
    const lines = [["Call wall", num(book.callWall) ?? num(kinds.get("call_wall")), "--lvl-call"], ["Put wall", num(book.putWall) ?? num(kinds.get("put_wall")), "--lvl-put"], ["Flip", pr.flip, "--lvl-flip"], ["Max pain", num(kinds.get("max_pain")), "--lvl-pain"]].filter((l) => l[1] !== null && l[1] > lo && l[1] < hi);
    const three = window.FlowsUI.luxName ? window.FlowsUI.luxName.model.reads(card, all) : { list: [], split: false }, own = three.list.filter((r) => r[0] !== "curve").map((r) => r[0] + " " + F.money(r[1], true)).join(", ");
    const rest = here === null ? "Dealer gamma by price." : three.split ? "The reads of this book disagree on its sign." : here < 0 ? "Short gamma here: hedges push with the move." : "Long gamma here: hedges lean against the move.";
    const tell = (t) => { put(say, t || rest); say.toggleAttribute("data-on", !!t); };
    const gone = (v) => F.pct(v / S - 1, 1, true), rows = lines.map(([t, v]) => [t, v]).concat([0.9, 0.95, 1.05, 1.1].map((k) => [F.pct(k - 1, 0, true), S * k])).filter(([, v]) => v >= lo && v <= hi).concat([["Spot", S]]).sort((a, b) => b[1] - a[1]), top = Math.max(1, ...rows.map((r) => Math.abs(at(r[1]) || 0)));
    side.replaceChildren(h("div", { class: "ls-figs" },
      h("div", null, h("span", null, "At spot, per 1%"), h("b", { "data-tone": here === null ? null : here < 0 ? "amber" : "ice" }, F.money(here, true)), h("i", { "data-tone": three.split ? "amber" : null }, own || (here === null ? "spot is outside the grid" : here < 0 ? "short gamma" : "long gamma"))),
      h("div", null, h("span", null, "Of a typical day"), h("b", null, adv && here !== null ? F.pct(Math.abs(here) / adv, 2) : DASH), h("i", null, here === null ? "spot is outside the grid" : adv ? F.money(adv) + " of stock, median of 20" : "no volume held")),
      h("div", null, h("span", null, "Flip"), h("b", null, pr.flip === null ? DASH : F.px(pr.flip)), h("i", null, pr.flip === null ? "no sign change held" : gone(pr.flip) + " from spot"))),
    h("section", { class: "ls-p" }, h("header", { class: "ls-ph" }, h("h3", null, "At each level"), h("span", null, "dealer gamma per 1%")),
      h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, ["Level", "Price", "From spot", "Gamma"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, rows.map(([t, v]) => { const g = at(v); return h("tr", { "data-on": t === "Spot" ? "1" : null, "data-step": t.endsWith("%") ? "1" : null }, h("th", { scope: "row" }, t), h("td", null, F.px(v)), h("td", { class: "ls-dim" }, t === "Spot" ? "" : gone(v)), h("td", { class: g < 0 ? "ls-amb" : "ls-ice" }, bar(g, top, g < 0 ? "amber" : "ice"), F.money(g, true))); })))),
    h("p", { class: "ls-key" }, "Dealers long calls and short puts, the feed\u2019s convention."));
    tell(null);
    stage(pic, (host, W, H) => {
      const y0 = 22, y1 = H - 22, xr = W - 84, xs = Math.round(xr * 0.58), xg = xs + 20, big = Math.max(...pr.pts.map((q) => Math.abs(q[1]))) || 1, gLo = Math.min(0, ...pr.pts.map((q) => q[1])), gHi = Math.max(0, ...pr.pts.map((q) => q[1]));
      const Y = (v) => y0 + (hi - v) / (hi - lo) * (y1 - y0), G = (g) => xg + (g - gLo) / ((gHi - gLo) || big) * (xr - xg - 8), X = (i) => 4 + i / Math.max(1, shown.length - 1) * (xs - 12), svg = svgIn(host, W, H, ticker + " dealer gamma by price" + (shown.length ? " beside the last " + shown.length + " closes" : ", no closes held"));
      for (const z of zones) s("rect", { x: 0, y: f1(Y(z.hi)), width: xr, height: f1(Y(z.lo) - Y(z.hi)), fill: hue(z.sign < 0 ? "amber" : "ice"), "fill-opacity": 0.045 }, svg);
      const grid = ticks(lo, hi, (y1 - y0) / 52).filter((v) => v > lo && v < hi);
      s("path", { class: "lx-hair", d: grid.map((v) => `M0 ${Math.round(Y(v)) + 0.5}H${xr}`).join("") }, svg);
      const used = [Y(S)], free = (y) => !used.some((u) => Math.abs(u - y) < 12.9);
      const seat = (y) => [y].concat(used.flatMap((u) => [u - 13, u + 13])).filter((v) => free(v) && Math.abs(v - y) < 20 && v > y0 - 6 && v < y1 + 6).sort((p, q) => Math.abs(p - y) - Math.abs(q - y))[0];
      const put2 = (y, t, cls, tone) => { const at = tone ? seat(y) : free(y) ? y : undefined; if (at === undefined) return; used.push(at); const q = txt(svg, xr + 8, at + 4, t, cls); if (tone) q.setAttribute("style", "fill:var(" + tone + ")"); };
      for (const [t, v, token] of lines) s("path", { d: `M0 ${Math.round(Y(v)) + 0.5}H${xr}`, stroke: `var(${token})`, "stroke-width": 1, "stroke-opacity": 0.75, "stroke-dasharray": t === "Max pain" ? "4 3" : null }, svg);
      for (const [t, v, token] of lines) put2(Y(v), t.replace(" wall", "").replace("Max pain", "Pain") + " " + strike(v), "lx-tx-2", token);
      for (const v of grid) put2(Y(v), F.px(v, v < 20 ? 2 : 0), "lx-tx-3");
      const P = shown.map((r, i) => [X(i), Y(clamp(r.c, lo, hi))]);
      if (P.length) {
        s("path", { d: pathOf(P) + `L${f1(P[P.length - 1][0])} ${y1}L${f1(P[0][0])} ${y1}Z`, fill: fade(svg, "white", 0.1, 0, nextId("c")) }, svg);
        beam(svg, pathOf(P), { w: 1.5, k: 0.5 });
        point(svg, ...P[P.length - 1], { r: 2.4, k: 1 });
        txt(svg, 4, H - 5, F.day(shown[0].d)); txt(svg, xs - 8, H - 5, F.day(shown[shown.length - 1].d), "lx-tx-3", "end");
      }
      txt(svg, 4, 13, P.length ? P.length + " closes" : "No closes held");
      const z0 = Math.round(G(0)) + 0.5, line = pr.pts.map((q) => [G(q[1]), Y(q[0])]), d = pathOf(line);
      s("path", { class: "lx-rule-l", d: `M${z0} ${y0}V${y1}` }, svg);
      for (const [tone, a, b] of [["amber", 0, z0], ["ice", z0, W]]) { const cp = clip(svg, a, 0, b - a, H); s("path", { d: d + `L${z0} ${f1(line[line.length - 1][1])}L${z0} ${f1(line[0][1])}Z`, fill: hue(tone), "fill-opacity": 0.14, "clip-path": cp }, svg); beam(svg, d, { tone, w: 1.8, k: 0.7, clip: cp }); }
      txt(svg, xg, 13, "Gamma per 1%");
      for (const g of [gLo, 0, gHi]) if (g === 0 || Math.abs(G(g) - z0) > 54) txt(svg, clamp(G(g), xg, xr - 4), H - 5, g === 0 ? "0" : F.money(g, true), "lx-tx-3", g === 0 ? "middle" : g < 0 ? "start" : "end");
      s("path", { class: "ls-spot", d: `M0 ${f1(Y(S))}H${xr}` }, svg);
      if (here !== null) point(svg, G(here), Y(S), { tone: here < 0 ? "amber" : "ice", r: 3.4, k: 1 });
      txt(svg, xr + 8, Y(S) + 4, F.px(S), "lx-tx-1");
      const N = 121, px = (i) => hi - (hi - lo) * i / (N - 1), g = s("g", { "aria-hidden": "true" }, svg);
      let cur = null;
      const go = (i) => { cur = i; kept = i === null ? null : px(i); g.replaceChildren(); if (i === null) { svg.removeAttribute("data-esc"); tell(null); return; } svg.dataset.esc = "first"; const v = px(i), q = at(v); s("path", { class: "ls-cross", d: `M0 ${f1(Y(v))}H${xr}` }, g); if (q !== null) point(g, G(q), Y(v), { tone: q < 0 ? "amber" : "ice", r: 3, k: 1 }); tell("At " + F.px(v) + ", " + gone(v) + ": " + (q < 0 ? "short" : "long") + ", " + F.money(q, true) + " per 1%."); };
      const near = (e) => { const r = svg.getBoundingClientRect(), y = (e.clientY - r.top) * H / r.height; go(y < y0 || y > y1 ? null : Math.round((y - y0) / (y1 - y0) * (N - 1))); };
      svg.addEventListener("pointermove", near); svg.addEventListener("pointerdown", near); svg.addEventListener("pointerleave", () => go(null)); svg.addEventListener("blur", () => queueMicrotask(() => { if (svg.isConnected) go(null); }));
      svg.tabIndex = 0;
      svg.addEventListener("keydown", (e) => { const k = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : null; if (k === null && !(e.key === "Escape" && cur !== null)) return; e.preventDefault(); if (e.key === "Escape") { e.stopPropagation(); go(null); return; } go(clamp((cur === null ? Math.round((hi - S) / (hi - lo) * (N - 1)) : cur) + (cur === null ? 0 : k * (e.shiftKey ? 10 : 1)), 0, N - 1)); UI.announce(say.textContent); });
      apply = () => { if (kept === null) return; if (kept < lo || kept > hi) { kept = null; return; } go(Math.round((hi - kept) / (hi - lo) * (N - 1))); };
      apply();
    });
    return { el, has: true, key: JSON.stringify([pr, all, shown.map((r) => [r.d, r.c]), lines, adv, three]), repaint() {}, reading: () => kept, read(v) { kept = v; apply(); } };
  }

  const skin = (m) => { m.classList.add("ls", "is-skin"); return true; };
  const LAZY = { "m-movelab": ["movelab", "Move lab"], "m-network": ["network", "Flow network"], "m-days": ["days", "Days like this", () => window.FlowsUI.daysLike.ready], "m-hedgemap": ["hedgemap", "Hedging map", () => window.FlowsUI.hedgeMap.ready] };
  const days = (m, x) => window.FlowsUI.daysLike.sheet(m, x, { frame });
  const hedgemap = (m, x) => window.FlowsUI.hedgeMap.sheet(m, x, { frame });
  const PAINT = { "m-news": skin, "m-volmap": skin, "m-fin": skin, "m-private": skin, "m-movelab": movelab, "m-days": days, "m-hedgemap": hedgemap, "m-network": network, "m-ideas": ideas, "m-worlds": worlds, "m-hedge": hedging, "m-tape": tape };
  function paint(id, m, x) {
    const fn = PAINT[id], lazy = LAZY[id];
    if (!fn || !m || !x.card || !x.card.panels && fn !== skin) return Promise.resolve(false);
    const slot = lazy ? h("div", { class: "ls-load" }, h("p", { class: "ls-wait" }, "Loading this view.")) : null, group = lazy ? UI.defer(lazy[0], { when: "now", el: slot, label: lazy[1] }) : null;
    if (group) {
      const late = setTimeout(() => styled.then(() => { if (!m.hasAttribute("data-dressing")) return; frame(m, { title: lazy[1], say: "", tools: null, body: [slot] }); m.removeAttribute("data-dressing"); }), 240);
      group.then(() => clearTimeout(late));
    }
    return Promise.all([styled, group]).then(() => (lazy && lazy[2] ? lazy[2]() : true)).then((dressed) => { if (!m.isConnected && !m.parentNode) return false; if (!dressed) { frame(m, { title: lazy[1], say: "", tools: null, body: [h("p", { class: "ls-none" }, "The styles of this view could not be read.")] }); return true; } try { return fn(m, x) !== false; } catch (e) { console.error("flows-lux-sheets: " + id + " failed", e); return false; } });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxSheets: Object.freeze({ gamma, paint, has: (id) => Object.prototype.hasOwnProperty.call(PAINT, id), model }) }));
})();
