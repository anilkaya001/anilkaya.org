(() => {
  "use strict";

  const ORDER = Object.freeze(["Basic Materials", "Communication Services", "Consumer Cyclical", "Consumer Defensive", "Energy", "Financial Services", "Healthcare", "Industrials", "Real Estate", "Technology", "Utilities"]);
  const SHORT = Object.freeze({ "Basic Materials": "Materials", "Communication Services": "Communication", "Consumer Cyclical": "Cyclical", "Consumer Defensive": "Defensive", "Financial Services": "Financials", Healthcare: "Health care", "Real Estate": "Real estate" });
  const WHY = Object.freeze({ failed: "The feed did not answer tonight.", plan: "The site's data plan does not include this.", unread: "Not read yet; names are read in rotation.", rows: "Too many of the feed's rows could not be read, so it is withheld.", window: "Outside the session calendar." });
  const LATE = 10, FEW = 5;
  const known = (v) => typeof v === "number" && Number.isFinite(v);
  const short = (s) => SHORT[s] || s;

  function book(e, quarter) {
    if (!e || !quarter || !Array.isArray(e.qs) || e.qs[0] !== quarter.now || e.qs[1] !== quarter.prior) return null;
    const v = [0, 1].map((q) => ORDER.map((s, i) => (e.rows || []).reduce((a, r) => a + (r[0] === i && r[1] === q ? r[2] : 0), 0))), sum = v.map((x) => x.reduce((a, b) => a + b, 0));
    if (!(sum[0] > 0 && sum[1] > 0)) return null;
    const w = v.map((x, q) => x.map((y) => 100 * y / sum[q])), d = w[0].map((x, i) => x - w[1][i]), now = (e.rows || []).filter((r) => r[1] === 0), add = (k, i) => now.reduce((a, r) => a + (i === undefined || r[0] === i ? r[k] : 0), 0), net = (i) => (add(3, i) > 0 ? (add(4, i) - add(5, i)) / add(3, i) : null);
    return { w, d, value: sum[0], moved: d.reduce((a, x) => a + Math.abs(x), 0) / 2, breadth: net(), net: ORDER.map((x, i) => net(i)) };
  }

  const CASED = Object.freeze({ BLACKROCK: "BlackRock", JPMORGAN: "JPMorgan", ALLIANCEBERNSTEIN: "AllianceBernstein", CLEARBRIDGE: "ClearBridge", AQR: "AQR", UBS: "UBS", GMO: "GMO", TCI: "TCI", BNY: "BNY", TIAA: "TIAA", OF: "of", AND: "and" });
  const ALIAS = Object.freeze([[/^CAPITAL RESEARCH GLOBAL\b.*/i, "Capital Research"], [/^PRICE T\.? ROWE\b.*/i, "T. Rowe Price"], [/^FMR\b.*/i, "Fidelity, FMR"]]);
  const LEGAL = /[\s,]+(?:INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LLC|L\.?L\.?C|LP|L\.P|LLP|LTD|LIMITED(?: PARTNERSHIP)?|AG|PLC|S\.?A|N\.?V|N\.?A|GROUP|INTERNATIONAL|& TECHNOLOGIES)\.?$/i;
  const KIND = /\s+(?:MANAGEMENT|INVESTORS|ADVISORS|ADVISERS|ASSOCIATES|INVESTMENTS)$/i, FIELD = /\s+(?:ASSET|CAPITAL|INVESTMENT|PORTFOLIO|FUND)$/i;
  function filer(raw) {
    const t = String(raw || "").replace(/\s*\/[^/]*\/\s*$/, "").replace(/\s+/g, " ").trim(), hit = ALIAS.find(([re]) => re.test(t));
    if (hit) return [hit[1], hit[1]];
    let n = t;
    for (let i = 0; i < 4; i++) { const cut = n.replace(LEGAL, "").replace(/[\s,&]+$/, ""); if (cut === n || cut.length < 3) break; n = cut; }
    const word = (w) => CASED[w.toUpperCase()] || (w !== w.toUpperCase() || w.length < 2 ? w : w[0] + w.slice(1).toLowerCase());
    const full = n.split(" ").map(word).join(" ").replace(KIND, ""), cut = full.replace(FIELD, "");
    return [cut.length >= 3 ? cut : full, full];
  }
  function named(raws) {
    const all = raws.map(filer), times = new Map();
    for (const [a] of all) times.set(a, (times.get(a) || 0) + 1);
    return all.map(([a, b]) => (times.get(a) > 1 ? b : a));
  }

  function swarm(xs, r, half) {
    const put = [], order = xs.map((x, i) => i).sort((a, b) => xs[a] - xs[b]);
    for (const i of order) {
      const near = put.filter((q) => Math.abs(q.x - xs[i]) < 2 * r + 0.4);
      let y = 0;
      for (let k = 0; k < 80; k++) {
        y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (r * 0.9);
        if (Math.abs(y) > half) { y = 0; break; }
        if (near.every((q) => Math.hypot(q.x - xs[i], q.y - y) >= 2 * r + 0.4)) break;
      }
      put.push({ i, x: xs[i], y });
    }
    const out = [];
    for (const q of put) out[q.i] = q.y;
    return out;
  }

  function shares(days, late) {
    const add = (rows, k) => rows.reduce((a, r) => a + (known(r[k]) ? r[k] : 0), 0), part = (rows) => { const b = add(rows, 1), x = add(rows, 2); return { b, x, v: b + x > 0 ? b / (b + x) : null }; };
    return { was: part(days.slice(0, -late)), now: part(days.slice(-late)) };
  }

  const pure = Object.freeze({ ORDER, SHORT, WHY, book, filer, named, swarm, shares, short });
  if (typeof document === "undefined") { globalThis.__PositioningTest = pure; return; }

  const U = window.FlowsUI, B = U && U.bench, root = document.getElementById("po");
  if (!root) return;
  const status = document.getElementById("poStatus");
  if (!B) { if (status) status.textContent = "This page needs the current design."; return; }
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { put, why, box, cell } = T, { $ } = B, { beam, point, f1, f3, clamp } = L, MID = " \u00b7 ";

  const S = { P: null, pending: true, bad: false, view: "books", model: null, who: null, hot: null, one: null, own: false, refocus: false };
  const lack = () => (S.pending ? "" : S.bad ? "The filings could not be read just now." : "The first read lands after tonight's run.");
  const blank = (host) => { if (S.pending) B.wait(host); else B.absent(host, S.bad ? "not read" : "not published yet"); };
  const ready = (id) => { const n = $(id); B.present(n); return n; };
  const pt = (v) => F.signed(v, 2), wt = (v) => F.px(v, 2), many = (n, w) => F.int(n) + " " + w + (n === 1 ? "" : "s");

  function build() {
    const P = S.P, R = P.rotation || {}, q = R.quarter, by = (list) => new Map((list || []).map((r) => [r.s, r])), held = [];
    for (const [key, e] of Object.entries(P.filerLedger || {})) { const b = book(e, q); if (b) held.push({ key, raw: e.n, filed: e.f || null, ...b }); }
    named(held.map((f) => f.raw)).forEach((n, i) => { held[i].name = n; });
    const ins = by(P.insiders && P.insiders.sectors), sho = P.shorts || {}, ven = by(sho.venues && sho.venues.sectors), ftd = by(sho.ftd && sho.ftd.sectors);
    const sectors = (R.sectors || []).map((r) => {
      const i = ORDER.indexOf(r.s), own = held.map((f) => f.d[i]), v = ven.get(r.s), n = ins.get(r.s);
      return { key: r.s, i, name: short(r.s), s: r.s, now: r.wNow, was: r.wPrior, d: r.dW, breadth: r.breadth, own, up: own.filter((x) => x > 0).length, down: own.filter((x) => x < 0).length, ins: n || null, ven: v && known(v.ratio) ? v : null, ftd: ftd.get(r.s) || null };
    }).sort((a, b) => b.now - a.now);
    held.sort((a, b) => b.moved - a.moved);
    const most = Math.max(1, ...held.flatMap((f) => f.d.map(Math.abs)));
    S.model = { sectors, filers: held, quarter: q, most, big: Math.max(0.01, ...sectors.map((r) => Math.abs(r.d))), people: Math.max(1, ...sectors.flatMap((r) => (r.ins ? [r.ins.buyers, r.ins.sellers] : []))), filed: held.map((f) => f.filed).filter(Boolean).sort().pop() || null };
    if (S.who && !held.some((f) => f.key === S.who)) S.who = null;
  }

  const whoIs = () => (S.who && S.model ? S.model.filers.find((f) => f.key === S.who) || null : null);
  const nowOf = (r) => { const w = whoIs(); return w ? w.w[0][r.i] : r.now; }, wasOf = (r) => { const w = whoIs(); return w ? w.w[1][r.i] : r.was; }, moveOf = (r) => { const w = whoIs(); return w ? w.d[r.i] : r.d; };

  const join = (g, x, q) => s("path", { class: "lx-hair", d: `M${f1(x - 3)} ${f1(q.y0)}L${f1(x - 10)} ${f1(q.y - 4)}` }, g);
  function drawSlope(el, W, H) {
    const M = S.model, rows = M.sectors, phone = B.flow(), who = whoIs(), svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), at = new Map();
    if (!phone) for (const n of el.parentNode.querySelectorAll(".lx-tb > .lx-tr")) at.set(n.poS, n.offsetTop + n.offsetHeight / 2 - el.offsetTop);
    const all = rows.flatMap((r) => [wasOf(r), nowOf(r)]).filter((v) => v > 0), hi = Math.log(Math.max(...all) * 1.02), lo = Math.log(Math.max(0.15, Math.min(...all) * 0.97)), top = 30, base = H - 14;
    const Y = (v) => top + (hi - clamp(Math.log(Math.max(v, 1e-3)), lo, hi)) / ((hi - lo) || 1) * (base - top), x0 = 48, x1 = phone ? W - 150 : W - clamp(W * 0.3, 64, 170), big = Math.max(0.01, ...rows.map((r) => Math.abs(moveOf(r))));
    for (const [x, d, a] of [[x0, M.quarter.prior, "start"], [x1, M.quarter.now, phone ? "start" : "middle"]]) {
      s("path", { class: "lx-hair", d: `M${Math.round(x) + 0.5} 20V${H - 4}` }, g);
      s("text", { class: "lx-tx-3", x: f1(a === "start" ? x - (x === x0 ? 0 : 4) : x), y: 11, "text-anchor": a, text: F.day(d) }, g);
    }
    for (const r of rows.slice().sort((a, b) => Math.abs(moveOf(a)) - Math.abs(moveOf(b)))) {
      const d = moveOf(r), k = Math.abs(d) / big, y0 = Y(wasOf(r)), y1 = Y(nowOf(r)), tone = L.toneOf(d), hot = S.hot === r.s, dim = S.hot !== null && !hot, y2 = at.get(r.s);
      if (y2 !== undefined) s("path", { class: hot ? "lx-rule-r" : "po-lead", d: `M${f1(x1)} ${f1(y1)}C${f1(x1 + (W - x1) * 0.5)} ${f1(y1)} ${f1(x1 + (W - x1) * 0.45)} ${f1(y2)} ${W} ${f1(y2)}` }, g);
      beam(g, `M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}`, { tone: k < 0.12 && !hot ? "flat" : tone, w: 1 + 1.4 * k + (hot ? 0.6 : 0), k: dim ? 0 : hot ? 1 : k < 0.2 ? 0 : k, a: dim ? 0.3 : 0.55 + 0.45 * k });
      s("circle", { cx: f1(x0), cy: f1(y0), r: 1.7, fill: L.hue("flat") }, g);
      point(g, x1, y1, { tone, r: 2 + k, k: dim ? 0 : 0.25 + 0.75 * k });
    }
    for (const q of B.spread(rows.map((r, i) => ({ r, y: Y(wasOf(r)) + 4, y0: Y(wasOf(r)), o: i })), 13, 32, H - 4)) {
      join(g, x0, q);
      s("text", { class: S.hot === q.r.s ? "lx-tx-1" : "lx-tx-3", x: x0 - 13, y: f1(q.y), "text-anchor": "end", text: wt(wasOf(q.r)) }, g);
    }
    if (phone) for (const q of B.spread(rows.map((r, i) => ({ r, y: Y(nowOf(r)) + 4, y0: Y(nowOf(r)), o: i })), 15, 32, H - 4)) {
      s("path", { class: "lx-hair", d: `M${f1(x1 + 5)} ${f1(q.y0)}L${f1(x1 + 13)} ${f1(q.y - 4)}` }, g);
      s("text", { class: "lx-tx-1", x: f1(x1 + 17), y: f1(q.y), text: q.r.name }, g);
      s("text", { class: "lx-tx-2", x: W, y: f1(q.y), "text-anchor": "end", text: wt(nowOf(q.r)) }, g);
    }
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", (who ? who.name : "The mean of " + M.filers.length + " books") + ", " + F.day(M.quarter.prior) + " to " + F.day(M.quarter.now) + ": " + rows.map((r) => r.name + " " + wt(wasOf(r)) + " to " + wt(nowOf(r)) + " percent").join(", ") + ".");
  }

  const root2 = (v, top) => Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / top));
  const DOTS = Object.freeze([5, 4.4, 3.8, 3.4, 3, 2.6, 2.2, 1.9, 1.6, 1.3]);
  let dots = null;
  function dotSize(w, H) {
    const M = S.model, key = [w, H, M.quarter.now, M.filers.length, M.most].join("|");
    if (dots && dots.key === key) return dots.r;
    const rows = M.sectors.map((r) => r.own.map((v) => w / 2 + root2(v, M.most) * (w / 2 - 5))), room = H / 2 - 5, most = Math.max(3, H / 22);
    dots = { key, r: DOTS.find((q) => q <= most && rows.every((xs) => Math.max(...swarm(xs, q, 1e3).map(Math.abs)) + q <= room)) || 1.2 };
    return dots.r;
  }
  const stripCell = (o) => ({
    k: "each", t: "", said: "Each filer's own change in weight, points", min: 118, w: "minmax(118px, 1fr)", ...o,
    f(n, r, c) {
      const M = S.model, who = whoIs(), dots = r.own;
      why(n, r.up + " of " + dots.length + " filers hold more of their book here, " + r.down + " less");
      box(n, c.w, c.h, [c.w, c.h, S.who || "", M.quarter.now, dots.length].join("|"), (svg) => {
        const X = (v) => c.w / 2 + root2(v, M.most) * (c.w / 2 - 5), y = Math.round(c.h / 2) + 0.5, xs = dots.map(X), mean = moveOf(r), r0 = dotSize(c.w, c.h), off = swarm(xs, r0, c.h / 2 - 5 - r0);
        s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}` }, svg);
        s("path", { class: "lx-ref", d: `M${Math.round(c.w / 2) + 0.5} 3V${c.h - 3}` }, svg);
        dots.forEach((v, i) => s("circle", { class: "po-dot", "data-tone": L.toneOf(v), cx: f1(xs[i]), cy: f1(y + off[i]), r: r0 }, svg));
        const x = X(mean), tall = Math.min(c.h > 80 ? 24 : 14, c.h * 0.3);
        beam(svg, `M${f1(x)} ${f1(y - tall)}V${f1(y + tall)}`, { tone: L.toneOf(mean), w: 2, k: 0.9, cap: "butt" });
        if (who) { const i = M.filers.indexOf(who); s("circle", { class: "po-ring", cx: f1(xs[i]), cy: f1(y + off[i]), r: r0 + 2.4 }, svg); }
      });
    },
  });
  const pairCell = (o = {}) => ({
    k: "ins", t: "Insiders: sold, bought", said: "Insiders who sold and who bought over the window, counted once a filing day", min: 104, w: "minmax(104px, 0.7fr)", ...o, by: (r) => (r.ins ? r.ins.net : null),
    f(n, r, c) {
      const q = r.ins, top = S.model.people;
      why(n, q ? F.int(q.buyers) + " bought and " + F.int(q.sellers) + " sold, counted once a filing day" : "No insider row was read");
      box(n, c.w, c.h, q ? [c.w, c.h, q.buyers, q.sellers, top].join("|") : "none" + c.w, (svg) => {
        const mid = Math.round(c.w / 2) + 0.5, both = q ? q.buyers + q.sellers : 0, noted = !!o.note && c.h > 80 && both > 0, y = Math.round(c.h / 2) + (noted ? 2.5 : c.h > 34 ? 8.5 : 5.5), thick = c.h > 80 ? 4 : 2.4, len = (v) => Math.sqrt(v / top) * (c.w / 2 - 1);
        if (!q) { s("text", { class: "lx-tx-3", x: c.w, y: f1(c.h / 2 + 4), "text-anchor": "end", text: U.DASH }, svg); return; }
        s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}M${mid} ${y - 4}v8` }, svg);
        beam(svg, `M${mid - 1} ${y}h${f1(-len(q.sellers))}`, { tone: "down", w: thick, k: q.sellers >= q.buyers ? 0.6 : 0, cap: "butt" });
        beam(svg, `M${mid + 1} ${y}h${f1(len(q.buyers))}`, { tone: "up", w: thick, k: q.buyers > q.sellers ? 0.9 : 0, cap: "butt" });
        s("text", { class: q.sellers >= q.buyers ? "lx-tx-1" : "lx-tx-2", x: f1(mid - 7), y: y - 8, "text-anchor": "end", text: F.int(q.sellers) }, svg);
        s("text", { class: q.buyers > q.sellers ? "lx-tx-1" : "lx-tx-2", x: f1(mid + 7), y: y - 8, text: F.int(q.buyers) }, svg);
        if (noted) s("text", { class: "lx-tx-3", x: f1(mid), y: y + 19, "text-anchor": "middle", text: F.pct(q.buyers / both, 0) + " buyers" }, svg);
      });
    },
  });
  const amongCell = (get, o) => ({
    min: 90, w: "minmax(90px, 0.42fr)", ...o, by: (r) => { const d = get(r); return d ? d.v : null; },
    f(n, r, c) {
      const d = get(r), vs = S.model.sectors.map(get).filter((x) => x && !x.thin).map((x) => x.v);
      if (!n.lxS) { n.lxS = h("span", { class: "lx-tv" }); n.append(n.lxS); n.classList.add("is-pair"); if (o.note) { n.poN = h("small", { class: "po-note" }); n.classList.add("is-noted"); n.append(n.poN); } }
      put(n.lxS, d ? d.text : null, o.tone && d ? L.toneOf(d.v) : undefined);
      if (n.poN) n.poN.textContent = d ? d.note : "";
      why(n, d ? d.said : o.none);
      const w = Math.max(16, c.w - (o.note ? 80 : 52)), up = clamp(Math.round(c.h * 0.13), 6, 15), y = Math.round(c.h / 2 + up * 0.5) + 2.5;
      box(n, w, c.h, d ? [w, c.h, d.v, vs.join()].join("|") : "none" + w, (svg) => {
        if (!d) return;
        const lo = Math.min(...vs, d.v), hi = Math.max(...vs, d.v), X = (v) => 1 + (v - lo) / ((hi - lo) || 1) * (w - 3);
        s("path", { class: "lx-rule-l", d: `M0 ${y}H${w}` }, svg);
        for (const v of vs) s("path", { class: "lx-rule-m", d: `M${Math.round(X(v)) + 0.5} ${y}v${-up}` }, svg);
        beam(svg, `M${Math.round(X(d.v)) + 0.5} ${y}v${-Math.round(up * 1.8)}`, { tone: "white", w: 2, k: d.thin ? 0 : 0.8, cap: "butt", a: d.thin ? 0.5 : null });
      });
    },
  });
  const raised = (r) => { const w = whoIs(), v = w ? w.net[r.i] : r.breadth; return known(v) ? { v, text: F.pct(v, 1, true), said: "Positions raised less positions cut, over positions held" } : null; };
  const soldShort = (r) => (r.ven ? { v: r.ven.ratio, text: F.pct(r.ven.ratio, 0), note: many(r.ven.n, "name"), thin: r.ven.n < FEW, said: F.pct(r.ven.ratio, 1) + " of volume was sold short, over " + many(r.ven.n, "name") + (r.ven.n < FEW ? ": too few to rank" : "") } : null);
  const failed = (r) => (r.ftd && known(r.ftd.notional) ? { v: r.ftd.notional, text: F.money(r.ftd.notional), note: many(r.ftd.n, "name"), said: r.ftd.heavy + " of " + r.ftd.n + " names failed over half a percent of a day" } : null);

  const extreme = (r, way) => S.model.filers.reduce((a, f) => (!a || way * f.d[r.i] > way * a.d[r.i] ? f : a), null);
  const pickOf = (r, way) => { const f = extreme(r, way); return f ? pt(f.d[r.i]) + " " + f.name : null; };
  const movers = B.stacked((r) => ({ a: pickOf(r, 1), b: pickOf(r, -1) }));
  const roomCols = () => [
    { k: "s", t: "Sector", l: true, lead: true, min: 128, w: "minmax(128px, 0.4fr)", by: (r) => r.name, first: "asc", f: B.stacked((r) => ({ a: r.name, b: r.up + " of " + r.own.length + " filers up" })) },
    { k: "w", t: "Weight, %", min: 72, by: nowOf, f: B.stacked((r) => ({ a: wt(nowOf(r)), b: "from " + wt(wasOf(r)) })) },
    { k: "d", t: "Change", said: "Change in weight between the two quarter ends, points", min: 54, by: moveOf, f: (n, r) => put(n, pt(moveOf(r)), L.toneOf(moveOf(r))) },
    stripCell(),
    { k: "m", t: "Raised it most, cut it most", l: true, min: 176, w: "minmax(176px, 0.5fr)", f(n, r) { movers(n, r); why(n, "Raised it most: " + pickOf(r, 1) + ". Cut it most: " + pickOf(r, -1)); } },
    { k: "b", t: "Net raised", said: "Positions raised less cut, over positions held", min: 62, by: (r) => (raised(r) || { v: null }).v, f: (n, r) => { const q = raised(r); put(n, q ? q.text : null, q ? L.toneOf(q.v) : undefined); why(n, q ? q.said : "It holds no position here"); } },
    pairCell({ note: true }),
    amongCell(soldShort, { k: "v", t: "Sold short", said: "Short sales as a share of volume; not short interest", none: "No name of this sector was read", note: true, min: 132, w: "minmax(132px, 0.42fr)" }),
    amongCell(failed, { k: "f", t: "Failed", said: "Dollars of shares that failed to deliver", none: "No fail was read", note: true, min: 132, w: "minmax(132px, 0.42fr)" }),
  ];
  const bookCols = (w, coarse) => (w > 1040 && B.WIDE.matches ? roomCols() : w < 560 && B.tall(coarse) ? [
    { k: "s", t: "Sector", l: true, min: 104, lo: 96, w: "minmax(104px, 1fr)", f: B.stacked((r) => ({ a: r.name, b: wt(wasOf(r)) + " \u2192 " + wt(nowOf(r)) })) },
    { k: "d", t: "Change", min: 46, f: (n, r) => put(n, pt(moveOf(r)), L.toneOf(moveOf(r))) },
    { k: "i", t: "Insiders, net", said: "Bought less sold, over both", min: 66, p: 1, f: B.stacked((r) => ({ a: r.ins && known(r.ins.net) ? F.pct(r.ins.net, 0, true) : null, b: r.ins ? "of " + F.int(r.ins.buyers + r.ins.sellers) : "\u2060" })) },
    { k: "v", t: "Sold short", min: 58, f: B.stacked((r) => ({ a: r.ven ? F.pct(r.ven.ratio, 0) : null, b: r.ven ? many(r.ven.n, "name") : "\u2060" })) },
  ] : [
    { k: "s", t: "Sector", l: true, lead: true, min: 104, w: "minmax(104px, 0.5fr)", by: (r) => r.name, first: "asc", f: (n, r) => put(n, r.name) },
    { k: "w", t: "Weight, %", min: 52, by: nowOf, f: (n, r) => put(n, wt(nowOf(r))) },
    { k: "d", t: "Change", said: "Change in weight between the two quarter ends, points", min: 50, by: moveOf, f: (n, r) => put(n, pt(moveOf(r)), L.toneOf(moveOf(r))) },
    stripCell(),
    amongCell(raised, { k: "b", t: "Net raised", said: "Positions raised less cut, over positions held", p: 3, none: "It holds no position here", tone: true }),
    pairCell({ p: 1 }),
    amongCell(soldShort, { k: "v", t: "Sold short", said: "Short sales as a share of volume; not short interest", p: 2, none: "No name of this sector was read" }),
    amongCell(failed, { k: "f", t: "Failed", said: "Dollars of shares that failed to deliver", p: 5, none: "No fail was read", min: 96 }),
  ]);

  function headScale(host) {
    const M = S.model;
    B.headScale(host, "each", M.most + "|" + M.filers.length, (svg, w) => {
      const X = (v) => w / 2 + root2(v, M.most) * (w / 2 - 5), at = [-4, -1, 0, 1, 4].filter((v) => Math.abs(v) < M.most);
      let end = -9;
      for (const v of at) { const t = v ? F.signed(v, 0) : "0", x = X(v); if (x - 8 < end) continue; end = x + 10; s("text", { class: "lx-tx-3", x: f1(x), y: 11, "text-anchor": "middle", text: t }, svg); }
    });
  }

  let books = null, crew = null, clear = null;
  function paintBooks() {
    const host = $("poSlB");
    if (!S.P) { blank(host); return blank($("poFiB")); }
    const M = S.model, R = S.P.rotation || {}, who = whoIs();
    if (!M.sectors.length || !M.quarter) { books = crew = null; B.absent(host, WHY[R.why] || "No filer has both quarters on file."); B.absent($("poFiB"), "Nothing to compare yet."); return; }
    ready("poSlB");
    ready("poFiB");
    if (!books) {
      const slope = h("div", { class: "lx-plot po-slope" }), rows = h("div", { class: "po-rows" });
      host.replaceChildren(h("div", { class: "po-books" }, slope, rows));
      let stage = null;
      const table = T.table(rows, {
        label: "Eleven sectors: weight, each filer's change, insiders and short sales", key: (r) => r.key, sorts: true, get fill() { return B.flow() ? null : [36, 120]; }, get scroll() { return B.flow(); }, cols: bookCols, on: (r) => r.s === S.hot,
        mark: (el, r) => { el.poS = r.s; }, peek: (r) => { const to = r ? r.s : null; if (to === S.hot) return; S.hot = to; if (stage) stage.redraw(); },
        fit: () => { headScale(rows); if (stage) stage.redraw(); }, sorted: () => { if (stage) stage.redraw(); },
      });
      books = { table, slope, draw() { table.set(S.model.sectors); stage = L.stage(slope, drawSlope); } };
      clear = h("button", { type: "button", class: "ui-more", hidden: true, onclick: () => pickFiler(null, true) }, "All filers");
      $("poSl").querySelector(".ui-mod-h").append(clear);
    }
    $("poSlT").textContent = who ? who.name : "Weight in the books";
    clear.hidden = !who;
    B.rest($("poSlM"), who ? "points of its own book" + (who.filed ? ", filed " + F.day(who.filed) : "") : B.flow() ? "mean of " + M.filers.length + " filers" : "a dot is one of " + M.filers.length + " filers, its change in points" + MID + "prices move weights too");
    books.draw();
    if (!crew) crew = B.whole("poFi", "Who moved", "pick one", (at, fit) => T.table(at, {
      label: "Filers by how far their book moved", key: (r) => r.key, sorts: true, sort: "m", get fill() { return fit && !B.flow() ? [24, 36] : null; }, cols: crewCols, on: (r) => r.key === S.who, said: crewSaid, get scroll() { return !fit || B.flow(); }, get most() { return fit ? B.few() : undefined; },
      pick: (r) => { if (!fit) B.shut(); return pickFiler(S.who === r.key ? null : r.key, true); }, fit,
    }), () => S.model.filers);
    crew.set(M.filers);
    B.rest($("poFiM"), M.filers.length + " filers, pick one");
  }
  function pickFiler(key, user) {
    S.who = key;
    views.set("who", key);
    paintSay();
    paintBooks();
    if (!user) return;
    U.announce(key ? sentence("books") : "All filers.");
    if (B.flow()) $("poSl").scrollIntoView({ block: "start" });
  }

  const ends = (f) => { const hi = f.d.indexOf(Math.max(...f.d)), lo = f.d.indexOf(Math.min(...f.d)); return { hi, lo }; };
  const crewSaid = (f) => { const e = ends(f); return f.name + ", moved " + F.px(f.moved, 1) + " points: " + short(ORDER[e.hi]) + " " + pt(f.d[e.hi]) + ", " + short(ORDER[e.lo]) + " " + pt(f.d[e.lo]); };
  const elevenCell = (o) => ({
    k: "x", t: "Eleven sectors", said: "Its change in each sector, largest sector first", min: 96, lo: 80, w: "minmax(96px, 0.9fr)", ...o,
    f(n, r, c) {
      const M = S.model;
      why(n, M.sectors.map((q) => q.name + " " + pt(r.d[q.i])).join(", "));
      box(n, c.w, c.h, [c.w, c.h, M.most].join("|"), (svg) => {
        const step = (c.w - 4) / 11, y = Math.round(c.h / 2) + 0.5, tall = c.h / 2 - 2;
        s("path", { class: "lx-hair", d: `M0 ${y}H${c.w}` }, svg);
        M.sectors.forEach((q, i) => { const v = r.d[q.i], x = Math.round(2 + (i + 0.5) * step) + 0.5, k = Math.abs(root2(v, M.most)); s("path", { d: `M${x} ${y}V${f1(y - Math.sign(v) * Math.max(1, k * tall))}`, stroke: L.hue(L.toneOf(v)), "stroke-width": f1(Math.min(4, step * 0.4)), "stroke-opacity": f3(0.35 + 0.65 * k), fill: "none" }, svg); });
      });
    },
  });
  const endCell = (which, t, p) => ({ k: which, t, l: true, min: 142, p, by: (f) => f.d[ends(f)[which]], first: which === "lo" ? "asc" : "desc", f: (n, f) => { const i = ends(f)[which]; if (n.poK === f.key) return; n.poK = f.key; n.replaceChildren(h("b", { class: "po-pt", "data-tone": L.toneOf(f.d[i]) }, pt(f.d[i])), " " + short(ORDER[i])); } });
  const crewCols = (w) => [
    { k: "t", t: "Filer", l: true, lead: true, min: w < 420 ? 118 : 134, lo: 108, w: "minmax(" + (w < 420 ? 118 : 134) + "px, 1fr)", by: (f) => f.name, first: "asc", f(n, f) { if (n.poK === f.key) return; n.poK = f.key; n.replaceChildren(...[n.querySelector(".lx-go"), h("b", { class: "po-name" }, f.name)].filter(Boolean)); why(n, f.raw + (f.filed ? ", filed " + F.day(f.filed) : "")); } },
    { k: "m", t: "Moved", said: "Half the sum of its eleven changes, points of its book", min: 42, by: (f) => f.moved, f: (n, f) => put(n, F.px(f.moved, 1)) },
    elevenCell(),
    endCell("hi", "Most into", 3), endCell("lo", "Most out of", 4),
    { k: "b", t: "Net raised", said: "Positions raised less cut, over positions held", min: 58, p: 2, by: (f) => f.breadth, f: (n, f) => put(n, known(f.breadth) ? F.pct(f.breadth, 0, true) : null, L.toneOf(f.breadth)) },
    { k: "v", t: "Book", said: "Shares with a sector, at the quarter's end", min: 48, p: 1, by: (f) => f.value, f: (n, f) => put(n, F.money(f.value)) },
  ];

  const flowsOf = () => {
    const I = S.P.insiders || {}, rows = (I.sectors || []).map((r) => ({ key: r.s, name: short(r.s), days: r.days, buyers: r.buyers, sellers: r.sellers, ...shares(r.days, LATE) }));
    if (!rows.length) return null;
    const days = rows[0].days.map((d) => d[0]), sum = days.map((d, i) => [d, rows.reduce((a, r) => a + (r.days[i][1] || 0), 0), rows.reduce((a, r) => a + (r.days[i][2] || 0), 0)]);
    rows.sort((a, b) => b.buyers / (b.buyers + b.sellers || 1) - a.buyers / (a.buyers + a.sellers || 1));
    const top = Math.max(1, ...rows.flatMap((r) => r.days.flatMap((d) => [d[1] || 0, d[2] || 0])));
    return { rows, days, top, all: { key: "all", name: "All eleven", all: true, days: sum, buyers: sum.reduce((a, d) => a + d[1], 0), sellers: sum.reduce((a, d) => a + d[2], 0), top: Math.max(1, ...sum.flatMap((d) => [d[1], d[2]])), ...shares(sum, LATE) } };
  };
  const beamsCell = (o) => ({
    k: "p", t: "", w: "minmax(" + o.min + "px, 1fr)", ...o,
    f(n, r, c) {
      const top = r.top || S.flows.top;
      box(n, c.w, c.h, [c.w, c.h, top, r.key, r.buyers, r.sellers].join("|"), (svg) => {
        const N = r.days.length, step = c.w / N, y = Math.round(c.h * 0.5) + 0.5, up = y - 2, dn = c.h - y - 2, wide = clamp(step * 0.46, 1, 7), by = { up: ["", "", ""], down: ["", "", ""] };
        r.days.forEach((d, i) => {
          const x = f1((i + 0.5) * step);
          if (d[1] === null) { s("path", { class: "lx-hair", d: `M${x} ${y - 3}v6` }, svg); return; }
          for (const [k, v, side] of [["up", d[1], up], ["down", d[2], dn]]) if (v) { const q = Math.sqrt(v / top); by[k][q > 0.66 ? 2 : q > 0.33 ? 1 : 0] += `M${x} ${y}V${f1(y - (k === "up" ? 1 : -1) * Math.max(1, q * side))}`; }
        });
        s("path", { class: "lx-hair", d: `M0 ${y}H${c.w}` }, svg);
        for (const k of ["up", "down"]) by[k].forEach((d, i) => { if (d) s("path", { d, stroke: i === 2 ? L.hot(k) : L.hue(k), "stroke-width": f1(wide), "stroke-opacity": [0.42, 0.68, 1][i], fill: "none" }, svg); });
      });
    },
  });
  const insCols = (w, coarse) => [
    { k: "s", t: "Sector", l: true, min: w < 560 ? 98 : 104, lo: 94, f: (n, r) => { put(n, r.name); n.classList.toggle("po-all", !!r.all); } },
    beamsCell({ min: w < 560 ? 90 : 150, lo: 56 }),
    { k: "x", t: "Sold", min: 46, lo: 40, f: (n, r) => put(n, F.int(r.sellers)) },
    { k: "b", t: "Bought", min: 42, f: (n, r) => put(n, F.int(r.buyers)) },
    cell.share((r) => ({ v: r.buyers + r.sellers ? r.buyers / (r.buyers + r.sellers) : null, mark: 0.5, said: "Buyers over buyers and sellers, counted once a filing day; the tick is half" }), { k: "h", t: "Buyers", said: "Buyers' share of insiders who traded", min: 112, w: "112px", room: 52, p: coarse ? 9 : 1 }),
  ];

  let table = null, cross = null;
  function paintInsiders() {
    const host = $("poInB"), side = $("poDoB");
    if (!S.P) { blank(host); return blank(side); }
    S.flows = flowsOf();
    if (!S.flows) { table = null; const I = S.P.insiders || {}; B.absent(host, WHY[I.why] || "No insider row was read."); B.absent(side, "Nothing to compare yet."); return; }
    ready("poInB");
    ready("poDoB");
    const Q = S.flows, W = S.P.insiders.window;
    if (!table) {
      const wrap = h("div", { class: "po-days" }), hand = h("div", { class: "po-hand" });
      cross = h("i", { class: "po-cross", hidden: true, "aria-hidden": "true" });
      host.replaceChildren(wrap);
      const col = () => { const c = wrap.querySelector('.lx-th [data-k="p"]'); return c ? { x: c.offsetLeft, w: c.clientWidth } : null; };
      table = T.table(wrap, { label: "Insiders who bought and sold by filing day", key: (r) => r.key, get fill() { return B.flow() ? null : [30, 110]; }, get scroll() { return B.flow(); }, cols: insCols, fit: () => dayScale(wrap) });
      wrap.append(cross, hand);
      const rowAt = (y) => { let hit = null; for (const el of wrap.querySelectorAll(".lx-tb > .lx-tr")) if (y >= el.offsetTop && y < el.offsetTop + el.offsetHeight) hit = el; return hit ? [...wrap.querySelectorAll(".lx-tb > .lx-tr")].indexOf(hit) : 0; };
      let row = 0;
      wrap.addEventListener("pointermove", (e) => { row = rowAt(e.clientY - wrap.getBoundingClientRect().top); }, true);
      B.scrub(wrap, {
        label: "Filing days, " + F.day(W.from) + " to " + F.day(W.to) + ". Arrow keys read each day.", keys: () => S.flows.days, count: () => S.flows.days.length,
        near: (x) => { const c = col(); return c ? Math.floor((x - c.x) / c.w * S.flows.days.length) : null; },
        at(i) {
          const c = col();
          cross.hidden = i === null || !c;
          if (i === null) { B.read($("poInM"), null); row = 0; return null; }
          if (c) { cross.style.left = f1(c.x + (i + 0.5) / S.flows.days.length * c.w) + "px"; }
          const r = table.rows[row] || S.flows.all, d = r.days[i], text = B.dated(d[0]) + ", " + (r.all ? "all eleven" : r.name) + ": " + (d[1] === null ? "no row" : d[1] + " bought, " + d[2] + " sold");
          B.read($("poInM"), text);
          return text;
        },
      });
    }
    table.set([Q.all, ...Q.rows]);
    B.rest($("poInM"), F.day(W.from) + " to " + F.day(W.to) + (B.flow() ? "" : MID + "one insider can count on several days"));
    let plot = side.querySelector(".lx-plot");
    if (!plot) side.append(plot = h("div", { class: "lx-plot bx-fill" }));
    L.stage(plot, drawShares);
    B.rest($("poDoM"), "the last " + LATE + " days against the " + (Q.days.length - LATE) + " before");
  }
  function dayScale(host) {
    const D = S.flows.days;
    B.headScale(host, "p", D[0] + D.length, (svg, w) => { let held = D[0].slice(0, 7); D.forEach((d, i) => { if (d.slice(0, 7) === held) return; held = d.slice(0, 7); s("text", { class: "lx-tx-3", x: f1(i / D.length * w), y: 11, text: F.day(d).slice(0, 3) }, svg); }); });
  }
  function clearOf(pairs, y, x0, x1) {
    for (const text of ["as many bought as sold", "even"]) for (const t of [0.5, 0.35, 0.65, 0.25, 0.75, 0.2, 0.8]) for (const dy of [-5, 13]) {
      const half = text.length * 2.8, x = x0 + t * (x1 - x0), a = x - half, b = x + half, up = y + dy - 12, dn = y + dy + 5;
      if (a < x0 + 6 || b > x1 - 6) continue;
      if (pairs.every(([p, q]) => { const at = (v) => p + (v - x0) / (x1 - x0) * (q - p), lo = Math.min(at(a), at(b)), hi = Math.max(at(a), at(b)); return hi < up || lo > dn; })) return { x, y: y + dy, text };
    }
    return null;
  }
  function drawShares(el, W, H) {
    const Q = S.flows, rows = [Q.all, ...Q.rows].filter((r) => r.was.v !== null && r.now.v !== null), svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), ends = rows.flatMap((r) => [r.was.v, r.now.v]), top = Math.max(0.52, ...ends), low = Math.min(...ends), x0 = 42, x1 = W - clamp(W * 0.42, 132, 150), Y = (v) => 34 + (top - v) / ((top - low) || 1) * (H - 62), big = Math.max(0.01, ...rows.map((r) => Math.abs(r.now.v - r.was.v)));
    for (const [x, t, a] of [[x0, "Before", "start"], [x1, "Last " + LATE + " days", "middle"]]) { s("path", { class: "lx-hair", d: `M${Math.round(x) + 0.5} 20V${H - 6}` }, g); s("text", { class: "lx-tx-3", x: f1(x), y: 11, "text-anchor": a, text: t }, g); }
    s("path", { class: "lx-ref", d: `M${x0} ${Math.round(Y(0.5)) + 0.5}H${f1(x1)}` }, g);
    const lane = clearOf(rows.map((r) => [Y(r.was.v), Y(r.now.v)]), Y(0.5), x0, x1);
    if (lane) s("text", { class: "lx-tx-3", x: f1(lane.x), y: f1(lane.y), "text-anchor": "middle", text: lane.text }, g);
    for (const r of rows.slice().sort((a, b) => Math.abs(a.now.v - a.was.v) - Math.abs(b.now.v - b.was.v))) {
      const d = r.now.v - r.was.v, k = Math.abs(d) / big, tone = r.all ? "white" : L.toneOf(d);
      beam(g, `M${x0} ${f1(Y(r.was.v))}L${f1(x1)} ${f1(Y(r.now.v))}`, { tone: k < 0.15 && !r.all ? "flat" : tone, w: r.all ? 2.2 : 1 + 1.2 * k, k: r.all ? 0.7 : k < 0.2 ? 0 : k, a: 0.55 + 0.45 * (r.all ? 1 : k), dash: r.all ? "5 4" : null });
      point(g, x1, Y(r.now.v), { tone, r: 2 + k, k: 0.25 + 0.75 * k });
    }
    for (const q of B.spread(rows.map((r, i) => ({ r, y: Y(r.was.v) + 4, y0: Y(r.was.v), o: i })), 13, 32, H - 4)) {
      join(g, x0, q);
      s("text", { class: "lx-tx-3", x: x0 - 13, y: f1(q.y), "text-anchor": "end", text: F.pct(q.r.was.v, 0) }, g);
    }
    for (const q of B.spread(rows.map((r, i) => ({ r, y0: Y(r.now.v), y: Y(r.now.v) + 4, o: i })), 15, 32, H - 4)) {
      s("path", { class: "lx-hair", d: `M${f1(x1 + 5)} ${f1(q.y0)}L${f1(x1 + 12)} ${f1(q.y - 4)}` }, g);
      s("text", { class: q.r.all ? "lx-tx-1" : "lx-tx-2", x: f1(x1 + 16), y: f1(q.y), text: q.r.name }, g);
      s("text", { class: "lx-tx-1", x: W, y: f1(q.y), "text-anchor": "end", text: F.pct(q.r.now.v, 0) }, g);
    }
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "Buyers' share of insiders, before and over the last " + LATE + " filing days: " + rows.map((r) => r.name + " " + F.pct(r.was.v, 0) + " to " + F.pct(r.now.v, 0)).join(", ") + ".");
  }

  function sentence(view) {
    if (!S.P) return lack();
    const M = S.model;
    if (view === "books") {
      const who = whoIs(), rows = M.sectors;
      if (!rows.length) return "No filer has both quarters on file yet.";
      if (who) { const e = ends(who); return who.name + " moved " + pt(who.d[e.hi]) + " points into " + short(ORDER[e.hi]) + ", " + pt(who.d[e.lo]) + " in " + short(ORDER[e.lo]) + "."; }
      const up = rows.reduce((a, r) => (r.d > a.d ? r : a)), down = rows.reduce((a, r) => (r.d < a.d ? r : a)), n = M.filers.length;
      return up.name + " gained weight in " + up.up + " of " + n + " large books; " + down.name + " lost it in " + down.down + ".";
    }
    if (view === "insiders") {
      const Q = flowsOf();
      if (!Q) return "No insider row was read tonight.";
      const more = Q.rows.filter((r) => r.buyers > r.sellers).map((r) => r.name);
      return more.length ? "Insider buyers outnumber sellers in " + more.length + " of " + Q.rows.length + " sectors" + (more.length <= 2 ? ": " + more.join(" and ") : "") + "." : "Insider sellers outnumber buyers in every sector.";
    }
    const top = S.P.shorts && S.P.shorts.ftd && (S.P.shorts.ftd.top || [])[0];
    return top ? "Fails in " + top.t + " reached " + F.pct(top.share, 0) + " of a day's volume, the most of " + F.int(S.P.shorts.ftd.names) + " names." : "No failure to deliver was read tonight.";
  }
  function sayRight() {
    if (!S.P) return null;
    const M = S.model, X = S.P.shorts || {};
    if (S.view === "books") return M.quarter ? [h("span", null, "Holdings of"), h("b", null, F.day(M.quarter.now)), h("span", null, M.filed ? "filed by " + F.day(M.filed) : "")] : null;
    if (S.view === "insiders") return S.P.insiders && S.P.insiders.window ? [h("span", null, "Filed to"), h("b", null, F.day(S.P.insiders.window.to))] : null;
    return X.ftd && X.ftd.asOf ? [h("span", null, "Fails settled to"), h("b", null, F.day(X.ftd.asOf)), h("span", null, X.venues && X.venues.asOf ? "short sales of " + F.day(X.venues.asOf) : "")] : null;
  }
  function paintSay() {
    const again = !S.P && S.bad && !S.pending ? h("button", { type: "button", class: "ui-more", id: "poRetry", onclick: retry }, "Retry") : null;
    B.say("po", sentence(S.view), again || sayRight(), !!again);
    $("poMeta").textContent = S.P ? F.day(S.P.sessionDate) + " close" : "";
  }

  function paint() {
    if (S.P) build();
    paintSay();
    if (S.view === "books") paintBooks();
    else if (S.view === "insiders") paintInsiders();
    else if (S.extra) S.extra.paint();
    else for (const n of root.querySelectorAll("#poV-short .bx-b")) blank(n);
  }

  const views = B.views(root, {
    alias: { rotation: "books", filings: "books", insider: "insiders", ftd: "short", venues: "short" },
    show(to, asked, user) {
      S.view = to;
      if (to === "short") U.defer("pos-short", { when: "now" });
      paint();
      if (user) status.textContent = root.querySelector('[role="tab"][aria-selected="true"]').textContent;
    },
  });

  async function load() {
    S.pending = true;
    S.bad = false;
    const r = await B.json("/api/flows/positioning");
    S.P = r.body && r.body.v === 1 ? r.body : null;
    S.bad = !r.body;
    S.pending = false;
    const asked = views.param("who");
    if (S.P && asked && S.who === null) S.who = asked;
    paint();
    status.textContent = S.P ? "Filings loaded." : lack();
    if (S.refocus) { S.refocus = false; const to = $("poRetry"); if (to) to.focus(); else { status.tabIndex = -1; status.focus(); } }
  }
  function retry() { if (S.pending) return; S.refocus = true; load(); }

  window.FlowsUI = Object.freeze({ ...window.FlowsUI, positioning: Object.freeze({ state: () => S, kit: Object.freeze({ short, many, blank, ready, views, WHY }), attach(extra) { S.extra = extra; if (S.view === "short") paint(); } }) });

  B.PHONE.addEventListener("change", paint);
  B.WIDE.addEventListener("change", paint);
  if (window.FlowsUI.asset) window.FlowsUI.asset.load();
  views.start();
  load();
})();
