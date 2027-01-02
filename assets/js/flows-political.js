(() => {
  "use strict";

  const DAY = 864e5, SMALL = 1e3, LARGE = 5e6, FIRST = 12;
  const known = (v) => typeof v === "number" && Number.isFinite(v);
  const at = (d) => Date.parse(d + "T00:00:00Z") / DAY;

  function lanes(spans, most) {
    const ends = [], out = [], order = spans.map((q, i) => i).sort((a, b) => spans[a][0] - spans[b][0] || spans[b][1] - spans[a][1]);
    for (const i of order) {
      let k = ends.findIndex((end) => end <= spans[i][0]);
      if (k < 0) { if (ends.length < most) { k = ends.length; ends.push(0); } else k = ends.indexOf(Math.min(...ends)); }
      ends[k] = Math.max(ends[k] || 0, spans[i][1]);
      out[i] = k;
    }
    return { at: out, n: ends.length };
  }
  const heft = (lo, hi) => { const m = known(lo) && known(hi) ? (lo + hi) / 2 : known(lo) ? lo : known(hi) ? hi : null; return m === null ? 0 : Math.max(0, Math.min(1, Math.log(Math.max(SMALL, m) / SMALL) / Math.log(LARGE / SMALL))); };
  const wide = (v, top) => Math.sign(v) * Math.min(1, Math.asinh(Math.abs(v) / 5e3) / Math.asinh(top / 5e3));

  const pure = Object.freeze({ lanes, heft, wide });
  if (typeof document === "undefined") { globalThis.__PoliticalTest = pure; return; }

  const U = window.FlowsUI, B = U && U.bench, root = document.getElementById("pl");
  if (!root) return;
  const status = document.getElementById("plStatus");
  if (!B) { if (status) status.textContent = "This page needs the current design."; return; }
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { put, why, box, cell } = T, { $ } = B, { point, f1, f3, clamp } = L, MID = " \u00b7 ";
  const CAL = ($("plCal").dataset.past || "").split(",").filter(Boolean);
  const S = { P: null, pending: true, bad: false, one: null, own: false, refocus: false, top: 1 };
  const closes = new Map();

  const lack = () => (S.pending ? "" : S.bad ? "The disclosures could not be read just now." : S.P && S.P.status === "unavailable" ? "The feed did not answer for the disclosures." : "Tonight's run has not published this yet.");
  const edge = (v) => (Math.abs(v) >= 1e6 ? F.money(v, false, Number.isInteger(Math.round(v / 1e4) / 100) ? 0 : 1) : F.money(v, false, 0));
  const net = (v) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + edge(Math.abs(v));
  const range = (lo, hi) => (known(lo) && known(hi) ? edge(lo - (lo % 1000 === 1 ? 1 : 0)) + " to " + edge(hi) : known(lo) ? "over " + edge(lo - (lo % 1000 === 1 ? 1 : 0)) : known(hi) ? "up to " + edge(hi) : null);
  const HOUSE = Object.freeze({ H: "House", S: "Senate", X: "Executive" });
  const days = (x) => Math.round(at(x[4]) - at(x[3])), did = (v) => (v > 0 ? "bought" : "sold");
  const way = (v) => h("i", { class: "pl-way", "data-tone": L.toneOf(v), "aria-hidden": "true" }, v > 0 ? "\u25b2" : "\u25bc");
  function sided(n, side, lo, hi) {
    const k = [side, lo, hi].join("|");
    if (n.plK === k) return;
    n.plK = k;
    n.classList.add("is-two", "is-first");
    n.replaceChildren(h("b", null, way(side), side > 0 ? "Bought" : "Sold"), h("small", null, range(lo, hi) || "amount not stated"));
  }
  const tradeSaid = (t, x) => t + ": " + did(x[0]) + " " + (range(x[1], x[2]) || "an unstated amount") + ", traded " + F.day(x[3]) + ", filed " + F.day(x[4]) + ", " + days(x) + " days";
  const netSaid = (r) => (r.lo === null ? "No range is stated" : "Bought less sold: " + net(r.lo) + " to " + net(r.hi) + ", from the ranges stated" + (r.open ? "; " + r.open + (r.open > 1 ? " have" : " has") + " no upper end" : ""));
  const sideOf = (r) => (r.open || r.lo === null ? null : r.lo > 0 ? "up" : r.hi < 0 ? "down" : null);
  const rowSaid = (r) => r.t + ": " + (r.b + r.s) + " filings by " + r.f + ", " + netSaid(r).toLowerCase();

  function comet(svg, g, x0, x1, y, tall, tone, on) {
    const id = L.nextId("pl"), defs = svg.querySelector("defs") || s("defs", null, svg), grad = s("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: f1(x0), y1: 0, x2: f1(Math.max(x0 + 1, x1)), y2: 0 }, defs), e = Math.max(x0 + 2, x1);
    for (const [o, a] of [[0, on ? 0.16 : 0.05], [0.7, on ? 0.6 : 0.34], [1, on ? 1 : 0.82]]) s("stop", { offset: o, "stop-color": L.hue(tone), "stop-opacity": a }, grad);
    s("path", { d: `M${f1(x0)} ${f1(y - 0.4)}L${f1(e)} ${f1(y - tall / 2)}V${f1(y + tall / 2)}L${f1(x0)} ${f1(y + 0.4)}Z`, fill: `url(#${id})` }, g);
    const r = 2.1 + tall * 0.24, up = tone === "up" ? -1 : 1;
    s("path", { d: `M${f1(e - r)} ${f1(y - up * r * 0.7)}H${f1(e + r)}L${f1(e)} ${f1(y + up * r)}Z`, fill: on ? L.hot(tone) : L.hue(tone) }, g);
  }
  function streaks(svg, w, H, xs, o) {
    const P = S.P, a = at(o.from || P.window.from), b = at(P.window.to), X = (d) => 2 + clamp((at(d) - a) / (b - a), 0, 1) * (w - 9), hits = [], mid = H / 2, g = s("g", null, svg), room = H / 2 - (H > 60 ? 6 : 4.5);
    if (P.delay) s("rect", { class: "pl-dark", x: f1(2 + (b - P.delay - a) / (b - a) * (w - 9)), y: 0, width: f1(P.delay / (b - a) * (w - 9) + 7), height: H }, g);
    if (xs.length) s("path", { class: "lx-hair", d: `M0 ${Math.round(mid) + 0.5}H${w}` }, g);
    for (const way of [1, -1]) {
      const own = xs.filter((x) => x[0] === way), spans = own.map((x) => [X(x[3]), Math.max(X(x[3]) + 6, X(x[4]) + 5)]), fit = Math.max(1, Math.floor(room / 3.4)), lane = lanes(spans, fit), pitch = Math.min(H > 60 ? 13 : 5, room / Math.max(1, lane.n));
      own.map((x, i) => ({ x, i })).sort((p, q) => heft(p.x[1], p.x[2]) - heft(q.x[1], q.x[2])).forEach(({ x, i }) => {
        const y = mid - way * (pitch * (lane.at[i] + 0.55) + 1), tall = Math.min(pitch * 1.25, 1.3 + heft(x[1], x[2]) * (H > 60 ? 11 : 6));
        comet(svg, g, X(x[3]), X(x[4]), y, tall, L.toneOf(way), heft(x[1], x[2]) > 0.55 || o.on);
        hits.push({ x, a: X(x[3]), b: X(x[4]), y });
      });
    }
    return { hits, X };
  }
  const nearest = (hits, x, y) => { let best = null; for (const q of hits || []) { const dx = x < q.a - 3 ? q.a - 3 - x : x > q.b + 6 ? x - q.b - 6 : 0, d = Math.hypot(dx, (q.y - y) * 1.4); if (d < 14 && (!best || d < best.d)) best = { d, q }; } return best ? best.q : null; };

  const trailCell = (o) => ({
    k: "tr", t: "", min: 190, w: "minmax(190px, 1fr)", ...o,
    f(n, r, c) {
      box(n, c.w, c.h, [c.w, c.h, S.P.window.to, r.t, r.x.length].join("|"), (svg) => {
        n.plHit = streaks(svg, c.w, c.h, r.x, {}).hits;
        if (!r.x.length) s("text", { class: "lx-tx-3", x: 4, y: f1(c.h / 2 + 4), text: r.read ? "none filed in the window" : F.int(r.b) + " bought, " + F.int(r.s) + " sold; dates not stored" }, svg);
      });
    },
  });
  const netCell = (o) => ({
    k: "net", t: "Net, as ranges", said: "Bought less sold: the least and the most the stated ranges allow", min: 96, w: "minmax(96px, 0.16fr)", ...o, by: (r) => r.mid,
    f(n, r, c) {
      why(n, netSaid(r));
      box(n, c.w, c.h, [c.w, c.h, r.lo, r.hi, r.open, S.top].join("|"), (svg) => {
        const X = (v) => c.w / 2 + wide(v, S.top) * (c.w / 2 - 3), y = Math.round(c.h / 2) + 0.5, tone = sideOf(r), ink = tone ? L.hot(tone) : "var(--label-2)";
        s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}M${Math.round(c.w / 2) + 0.5} ${y - 6}v12` }, svg);
        if (r.lo === null) return;
        s("path", { d: `M${f1(X(r.lo))} ${y}H${f1(X(r.hi))}M${f1(X(r.lo))} ${y - 4}v8M${f1(X(r.hi))} ${y - 4}v8`, stroke: ink, "stroke-width": tone ? 1.8 : 1.3, fill: "none" }, svg);
      });
    },
  });
  const cols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    B.under({ min: w < 320 ? 84 : 100, fr: 0.01 }), trailCell({ min: 140, lo: 108, w: "minmax(140px, 1fr)" }), { k: "f", t: "Filers", min: 34, by: (r) => r.f, f: (n, r) => put(n, F.int(r.f)) },
  ] : [
    cell.name({ min: 150, fr: 0.26 }), trailCell({ min: w > 1100 ? 520 : w > 760 ? 400 : 240 }), netCell(),
    { k: "nt", t: "Least to most", l: false, min: 128, p: 3, by: (r) => r.hi, f: (n, r) => put(n, r.lo === null ? null : net(r.lo) + " to " + net(r.hi)) },
    { k: "f", t: "Filers", said: "People who disclosed a trade", min: 38, by: (r) => r.f, f: (n, r) => put(n, F.int(r.f)) },
    { k: "n", t: "Filings", min: 40, p: 1, by: (r) => r.b + r.s, f: (n, r) => put(n, F.int(r.b + r.s)) },
    { k: "g", t: "Delay, days", said: "The median of its filings, from the trade to the filing", min: 58, p: 2, by: (r) => r.g, f: (n, r) => put(n, known(r.g) ? F.px(r.g, Number.isInteger(r.g) ? 0 : 1) : null) },
  ]);

  function axis(host) {
    const w = S.P.window;
    B.headScale(host, "tr", w.from + w.to, (svg, W) => {
      const a = at(w.from), b = at(w.to), X = (d) => 2 + (d - a) / (b - a) * (W - 9);
      for (let i = 0, m = w.from.slice(0, 7); i < 8; i++) { const next = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 10); m = next.slice(0, 7); const x = X(at(next)); if (x > W - 72) break; s("path", { class: "lx-rule-m", d: `M${Math.round(x) + 0.5} 8v6` }, svg); s("text", { class: "lx-tx-3", x: f1(x + 4), y: 11, text: F.day(next).slice(0, 3) }, svg); }
      s("text", { class: "lx-tx-3", x: W, y: 11, "text-anchor": "end", text: F.day(w.to) }, svg);
    });
  }

  let list = null, all = null, one = null, fresh = null, newest = [];
  const tableOf = (host, fit) => T.table(host, {
    label: "Stocks members traded, with each trade from the day it was made to the day it was filed", key: (r) => r.t, sorts: true, get fill() { return fit && !B.flow() ? [26, 44] : null; }, cols, said: rowSaid, on: (r) => !B.flow() && r.t === S.one, href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t),
    get scroll() { return !fit || B.flow(); }, pick(r, e) { if (e.metaKey || e.ctrlKey || e.shiftKey) return false; choose(r.t); return true; }, fit(shown, n) { axis(host); if (fit) fit(shown, n); },
  });
  function choose(t) {
    S.one = t;
    S.own = true;
    history.replaceState(null, "", "#t=" + encodeURIComponent(t));
    if (B.flow()) return openOne(t);
    list.paint();
    paintOne();
    U.announce(rowSaid(S.P.rows.find((r) => r.t === t)));
  }
  function hover(host) {
    const go = (e) => {
      const tr = e.target.closest ? e.target.closest(".lx-tb > .lx-tr") : null, c = tr ? tr.querySelector('.lx-tc[data-k="tr"]') : null, q = c && c.plHit ? (() => { const b = c.getBoundingClientRect(); return nearest(c.plHit, e.clientX - b.left, e.clientY - b.top); })() : null;
      B.read($("plTrM"), q ? tradeSaid(tr.plT, q.x) : null);
    };
    host.addEventListener("pointermove", go);
    host.addEventListener("pointerleave", () => B.read($("plTrM"), null));
  }
  function paintTrail() {
    const host = $("plTrB"), P = S.P;
    B.present(host);
    if (!list) {
      all = B.more("All", () => B.sheet("Traded, then filed", F.day(P.window.from) + " to " + F.day(P.window.to), (body) => tableOf(body, null).set(S.P.rows)), "Every stock");
      list = tableOf(host, (shown) => { const rest = S.P.rows.length - shown; B.hang($("plTr"), all); all.hidden = rest <= 0 && B.flow(); all.textContent = rest > 0 ? "+" + rest + " more" : "All"; for (const [i, el] of [...host.querySelectorAll(".lx-tb > .lx-tr")].entries()) { const go = el.querySelector(".lx-go"), m = go && /[?&]t=([^&]+)/.exec(go.getAttribute("href")); el.plT = m ? decodeURIComponent(m[1]) : String(i); } });
      hover(host);
    }
    list.set(B.flow() ? P.rows.slice(0, FIRST) : P.rows);
    B.rest($("plTrM"), B.flow() ? "bright when filed" : "dim when traded, bright when filed" + (known(P.delay) ? MID + "shaded: the last " + F.px(P.delay, 0) + " days, mostly unfiled" : ""));
  }

  const pastDates = (n, end) => { const i = CAL.lastIndexOf(end); return i < 0 ? null : CAL.slice(Math.max(0, i + 1 - n), i + 1); };
  function drawOne(r) {
    return (el, W, H) => {
      const svg = L.svgIn(el, W, H, ""), got = closes.get(r.t), q = got && got !== "wait" && got !== "bad" ? got : null, dates = q ? pastDates(q.c.length, q.d) : null, foot = 15, low = clamp(H * 0.42, 56, 150), top = H - low - foot, tag = 50;
      const P = S.P, a = at(P.window.from), b = at(P.window.to), g0 = s("g", { transform: `translate(0 ${f1(top + 4)})` }, svg), band = streaks(g0, W - tag, low, r.x, { on: true }), X = band.X, g = s("g", null, svg);
      if (dates && dates.length > 2) {
        const c = q.c.slice(-dates.length), pts = c.map((v, i) => [X(dates[i]), v]).filter((p, i) => at(dates[i]) >= a), lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), Y = (v) => 12 + (hi - v) / ((hi - lo) || 1) * (top - 26), line = pts.map((p) => [p[0], Y(p[1])]), e = line[line.length - 1];
        const t = B.ticks(lo, hi, 2);
        for (const v of t.at) { const y = Math.round(Y(v)) + 0.5; s("path", { class: "lx-hair", d: `M0 ${y}H${W - tag}` }, g); B.scale(g, y, F.px(v, t.by >= 1 ? 0 : 2), line, top); }
        B.trace(g, line, { tone: "white", w: 1.5, k: 0.6, base: top, under: L.fade(svg, "white", 0.1, 0, L.nextId("p")) });
        point(g, e[0], e[1], { tone: "white", r: 2.2 });
        s("text", { class: "lx-tx-1", x: W, y: f1(e[1] + 4), "text-anchor": "end", text: F.px(c[c.length - 1], 2) }, g);
        el.plY = (d) => { let i = -1; dates.forEach((x, k) => { if (x <= d) i = k; }); return i < 0 ? null : [Y(c[i]), c[i]]; };
      } else { el.plY = () => null; s("text", { class: "lx-tx-3", x: 0, y: f1(top / 2), text: got === "wait" || !got ? "" : "\u2014  No stored closes for this name." }, g); }
      for (let i = 0, m = P.window.from.slice(0, 7); i < 8; i++) { const next = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 10); m = next.slice(0, 7); const x = X(next); if (at(next) >= b) break; s("path", { class: "lx-hair", d: `M${Math.round(x) + 0.5} 0V${H - foot}` }, g); if (x < W - tag - 20) s("text", { class: "lx-tx-3", x: f1(x + 4), y: H - 3, text: F.day(next).slice(0, 3) }, g); }
      const cross = s("g", { "aria-hidden": "true" }, svg);
      el.plAt = (x, y) => {
        const hit = y > top ? nearest(band.hits, x, y - top - 4) : null;
        cross.replaceChildren();
        if (!hit) return null;
        const p = el.plY(hit.x[3]), z = el.plY(hit.x[4]);
        for (const [d, v] of [[hit.x[3], p], [hit.x[4], z]]) { const px = Math.round(X(d)) + 0.5; s("path", { class: "lx-rule-r", d: `M${px} ${f1(v ? v[0] : 0)}V${H - foot}` }, cross); if (v) point(cross, px, v[0], { tone: "white", r: 2.6, k: d === hit.x[4] ? 0.9 : 0 }); }
        return tradeSaid(r.t, hit.x) + (p && z ? "; the price went " + F.pct(z[1] / p[1] - 1, 1, true) + " between" : "");
      };
    };
  }
  const oneCols = (w, coarse) => (w < 420 && B.tall(coarse) ? [
    { k: "w", t: "Filer", l: true, min: 40, f: (n, x) => { put(n, x[5]); why(n, x[6] ? HOUSE[x[6]] : null); } },
    { k: "d", t: "Traded for", l: true, min: 104, w: "minmax(104px, 1fr)", f: (n, x) => sided(n, x[0], x[1], x[2]) },
    { k: "a", t: "Traded", min: 46, f: (n, x) => put(n, F.day(x[3])) },
    { k: "b", t: "Filed", min: 46, f: (n, x) => put(n, F.day(x[4])) },
    { k: "g", t: "Days", min: 30, f: (n, x) => put(n, F.int(days(x))) },
  ] : [
    { k: "w", t: "Filer", l: true, min: 58, w: "minmax(58px, 0.5fr)", f: (n, x) => { put(n, x[5] + (x[6] ? " " + (w < 380 ? x[6] : HOUSE[x[6]] || "") : "")); why(n, x[6] ? HOUSE[x[6]] : "The chamber is not stated"); } },
    { k: "d", t: "Traded for", l: true, min: 146, w: "minmax(146px, 1fr)", f(n, x) { const k = x.join("|"); if (n.plK === k) return; n.plK = k; n.replaceChildren(way(x[0]), h("b", { class: "pl-did" }, x[0] > 0 ? "Bought" : "Sold"), " " + (range(x[1], x[2]) || "amount not stated")); } },
    { k: "a", t: "Traded", min: 44, f: (n, x) => put(n, F.day(x[3])) },
    { k: "b", t: "Filed", min: 44, f: (n, x) => put(n, F.day(x[4])) },
    { k: "g", t: "Days", min: 32, f: (n, x) => put(n, F.int(days(x))) },
  ]);
  function onePane(host, sheet) {
    const plot = h("div", { class: "lx-plot pl-plot" }), rows = h("div", { class: "pl-rows" }), note = h("p", { class: "lx-meta pl-read" }, "\u2060");
    host.append(plot, sheet ? note : "", rows);
    const read = sheet ? note : $("plOneM"), go = sheet ? null : B.more("", () => openOne(S.one), "All of its filings");
    const table = T.table(rows, { label: "Its filings in the window", key: (x) => x.plI, cols: oneCols, get scroll() { return !!sheet || B.flow(); }, fill: null, fit(shown, n) { if (go) { go.hidden = shown >= n; go.textContent = "+" + (n - shown) + " more"; } } });
    if (go) $("plOne").querySelector(".ui-mod-h").append(go);
    const move = (e) => { const b = plot.getBoundingClientRect(); B.read(read, plot.plAt ? plot.plAt(e.clientX - b.left, e.clientY - b.top) : null); };
    plot.addEventListener("pointermove", move);
    plot.addEventListener("pointerdown", move);
    plot.addEventListener("pointerleave", () => B.read(read, null));
    return {
      plot, set(r) {
        plot.setAttribute("role", "img");
        plot.setAttribute("aria-label", rowSaid(r) + ". Its closes over the window, with each trade from the day it was made to the day it was filed.");
        L.stage(plot, drawOne(r));
        const id = T.numbered(), xs = r.x.map((x) => Object.assign(x.slice(), { plI: id(x.join("|")) }));
        rows.hidden = !xs.length;
        table.set(xs);
        read.plCut = r.cut;
        B.rest(read, r.x.length ? r.x.length + (r.cut ? " of " + (r.b + r.s) : "") + " filings" + (known(r.g) ? MID + "median delay " + F.px(r.g, Number.isInteger(r.g) ? 0 : 1) + " days" : "") : r.read ? "None was filed in the window" : "This name's dates are not stored yet");
      },
    };
  }
  function askCloses(t, then) {
    const got = closes.get(t);
    if (got) return;
    closes.set(t, "wait");
    B.json("/api/flows/closes?t=" + encodeURIComponent(t)).then((r) => { const v = r.body && r.body.names ? r.body.names[t] : null; closes.set(t, v && Array.isArray(v.c) ? v : "bad"); then(); });
  }
  function paintOne() {
    const r = S.P.rows.find((x) => x.t === S.one), host = $("plOneB");
    B.present(host);
    if (B.PHONE.matches) return;
    if (!r) return B.absent(host, "Pick a stock to read its filings.");
    if (!one) one = onePane(host, false);
    $("plOneT").textContent = r.t;
    const head = $("plOne").querySelector(".ui-mod-h"), had = head.querySelector("a.ui-more");
    if (had) had.remove();
    head.append(h("a", { class: "ui-more", href: "/flows/ticker/?t=" + encodeURIComponent(r.t) }, "Open " + r.t));
    one.set(r);
    askCloses(r.t, () => { if (S.one === r.t && one) one.set(r); });
  }
  function openOne(t) {
    const r = S.P.rows.find((x) => x.t === t);
    B.sheet(t, netSaid(r).replace("Bought less sold: ", "net "), (body) => { const p = onePane(body, true); p.set(r); body.append(h("p", { class: "bx-foot" }, h("a", { class: "ui-more", href: "/flows/ticker/?t=" + encodeURIComponent(t) }, "Open " + t))); askCloses(t, () => { if (p.plot.isConnected) p.set(r); }); });
  }

  const newCols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    { ...B.under({ min: 92 }), lo: 82 },
    { k: "d", t: "Traded for", l: true, min: 110, lo: 98, w: "minmax(110px, 0.6fr)", f: (n, r) => sided(n, r.side, r.lo, r.hi) },
    { k: "g", t: "Days", min: 40, lo: 32, f: (n, r) => put(n, known(r.lag) ? F.int(r.lag) : null) },
    { k: "b", t: "Filed", min: 48, lo: 44, p: 1, f: (n, r) => put(n, r.filed ? F.day(r.filed) : null) },
  ] : [
    cell.name({ min: 78, fr: 0.5, firm: w > 620 }),
    { k: "d", t: "Traded for", l: true, min: 146, w: "minmax(146px, 1fr)", f(n, r) { const k = [r.t, r.side, r.lo, r.hi].join("|"); if (n.plK === k) return; n.plK = k; n.replaceChildren(way(r.side), h("b", { class: "pl-did" }, r.side > 0 ? "Bought" : "Sold"), " " + (range(r.lo, r.hi) || "amount not stated")); } },
    { k: "w", t: "Filer", l: true, min: 34, p: 1, f: (n, r) => { put(n, r.who); why(n, r.ch ? HOUSE[r.ch] : null); } },
    { k: "b", t: "Filed", min: 44, f: (n, r) => put(n, r.filed ? F.day(r.filed) : null) },
    { k: "g", t: "Days", min: 32, f: (n, r) => put(n, known(r.lag) ? F.int(r.lag) : null) },
  ]);
  function paintNew() {
    const P = S.P, host = $("plNewB"), id = T.numbered(), rows = P.newest.filter((r) => r.side !== null).map((r) => ({ ...r, key: id([r.t, r.side, r.lo, r.hi, r.txn, r.filed, r.who, r.ch].join("|")) }));
    if (!rows.length) { fresh = null; return B.absent(host, "None of the newest filings names a stock."); }
    B.present(host);
    newest = rows;
    if (!fresh) fresh = B.whole("plNew", "Newest filings", "filings that name a stock", (at, fit) => T.table(at, { label: "Newest filings that name a stock", key: (r) => r.key, get fill() { return fit && !B.flow() ? [24, 34] : null; }, cols: newCols, href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t), get scroll() { return !fit || B.flow(); }, fit, said: (r) => r.t + ", " + did(r.side) + " " + (range(r.lo, r.hi) || "") + ", filed " + F.day(r.filed) }), () => newest);
    fresh.set(rows);
    B.rest($("plNewM"), P.unlisted ? P.unlisted + " others name no stock" : "to " + F.day(P.latest));
  }

  const lead = (P) => P.rows.reduce((a, r) => (!a || r.f > a.f ? r : a), null);
  function sentence() {
    const P = S.P;
    if (!P || P.status !== "ok") return P && P.status === "quiet" ? "No filing in the window names a stock." : lack();
    const top = lead(P);
    return top ? top.t + " drew " + F.int(top.f) + (top.f === 1 ? " filer; " : " filers; ") + (known(P.delay) ? "the typical trade was " + F.px(P.delay, 0) + " days old when filed." : "no filing states its delay.") : "No filing in the window names a stock.";
  }
  function paint() {
    const ok = S.P && S.P.status === "ok" && S.P.rows.length, again = !S.P && S.bad && !S.pending ? h("button", { type: "button", class: "ui-more", id: "plRetry", onclick: retry }, "Retry") : null;
    B.say("pl", sentence(), again || (ok ? [h("b", null, F.int(S.P.filings)), h("span", null, "filings, " + F.day(S.P.window.from) + " to " + F.day(S.P.window.to))] : null), !!again);
    $("plMeta").textContent = S.P && S.P.session ? F.day(S.P.session) + " close" : "";
    if (!ok) { list = one = fresh = null; for (const id of ["plTrB", "plOneB", "plNewB"]) { const n = $(id); if (S.pending) B.wait(n); else B.absent(n, S.bad ? "not read" : "nothing to show"); } return; }
    S.top = Math.max(1, ...S.P.rows.flatMap((r) => [Math.abs(r.lo || 0), Math.abs(r.hi || 0)]));
    if (!S.P.rows.some((r) => r.t === S.one)) { const asked = new URLSearchParams(location.hash.slice(1)).get("t"); S.one = (S.P.rows.find((r) => r.t === asked) || [lead(S.P), ...S.P.rows].find((r) => r.x.length > 1) || S.P.rows[0]).t; }
    paintTrail();
    paintOne();
    paintNew();
  }
  async function load() {
    S.pending = true;
    S.bad = false;
    const r = await B.json("/api/flows/political?part=trail");
    S.P = r.body && r.body.v === 1 ? r.body : r.body && r.body.status ? { status: r.body.status, rows: [] } : null;
    S.bad = !r.body;
    S.pending = false;
    paint();
    status.textContent = S.P ? "Disclosures loaded." : lack();
    if (S.refocus) { S.refocus = false; const to = $("plRetry"); if (to) to.focus(); else { status.tabIndex = -1; status.focus(); } }
  }
  function retry() { if (S.pending) return; S.refocus = true; load(); }

  B.PHONE.addEventListener("change", paint);
  if (window.FlowsUI.asset) window.FlowsUI.asset.load();
  paint();
  load();
})();
