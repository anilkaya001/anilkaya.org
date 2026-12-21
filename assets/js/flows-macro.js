(() => {
  "use strict";

  const U = window.FlowsUI, B = U && U.bench, root = document.getElementById("mc");
  if (!root) return;
  const status = document.getElementById("mcStatus");
  if (!B) { if (status) status.textContent = "This page needs the current design."; return; }
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { cell, put } = T, { $, known } = B, { beam, point, f1, clamp } = L;
  const MID = " \u00b7 ", MINUS = "\u2212";
  const LIVE_EVERY_MS = 300000, YEAR = 252, YEAR_COIN = 365, OLD_DAYS = 400;

  const REASONS = {
    unit: "the feed states no unit", zone: "the feed names a zone the site does not read", few: "too few observations", shape: "the feed's body is not in a shape the site reads",
    empty: "the feed returned no rows", dates: "the two legs have different dates", "no-symbols": "no contract is known for this product", failed: "the read failed tonight",
    limited: "the feed's read limit was reached", plan: "the feed plan does not include it", symbol: "the contract symbol could not be read", cap: "the night's call budget was spent", deadline: "the run passed its deadline",
  };
  const withheld = (x) => "Withheld: " + (REASONS[x && (x.why || x.status)] || REASONS.failed) + ".";

  const GROUPS = Object.freeze([["eq", "Equity futures", "Equities"], ["bond", "Treasury futures", "Bonds"], ["fx", "Currencies", "FX"], ["cmd", "Energy and metals", "Goods"], ["coin", "Crypto", "Crypto"]]);
  const FUTURES = Object.freeze([["eq", "ES", "S&P 500", 2], ["eq", "NQ", "Nasdaq-100", 2], ["eq", "RTY", "Russell 2000", 2], ["eq", "YM", "Dow", 0], ["bond", "ZT", "2-year note", 3], ["bond", "ZN", "10-year note", 3], ["bond", "ZB", "Long bond", 3], ["cmd", "CL", "Crude oil", 2], ["cmd", "NG", "Natural gas", 3], ["cmd", "GC", "Gold", 2], ["cmd", "SI", "Silver", 2], ["cmd", "HG", "Copper", 3]]);
  const PAIRS = Object.freeze([["EURUSD", "Euro", 4], ["USDJPY", "Yen", 2], ["GBPUSD", "Sterling", 4], ["USDCHF", "Swiss franc", 4], ["AUDUSD", "Australian dollar", 4], ["USDCAD", "Canadian dollar", 4], ["USDCNY", "Yuan", 2], ["USDTRY", "Lira", 2]]);
  const COINS = Object.freeze([["BTC", "Bitcoin", 0, "BTC-USD"], ["ETH", "Ether", 0, "ETH-USD"], ["SOL", "Solana", 2, "SOL-USD"]]);
  const SAID = Object.freeze({ ES: "the S&P 500", NQ: "the Nasdaq-100", RTY: "the Russell 2000", YM: "the Dow", ZT: "the 2-year note", ZN: "the 10-year note", ZB: "the long bond", CL: "crude oil", NG: "natural gas", GC: "gold", SI: "silver", HG: "copper", EURUSD: "the euro", USDJPY: "the yen", GBPUSD: "sterling", USDCHF: "the Swiss franc", AUDUSD: "the Australian dollar", USDCAD: "the Canadian dollar", USDCNY: "the yuan", USDTRY: "the lira", BTC: "Bitcoin", ETH: "Ether", SOL: "Solana" });
  const TENORS = Object.freeze({ "3month": ["3M", 0.25], "2year": ["2Y", 2], "5year": ["5Y", 5], "7year": ["7Y", 7], "10year": ["10Y", 10], "30year": ["30Y", 30] });
  const SERIES = Object.freeze([["cpi", "Consumer prices"], ["unemployment", "Unemployment"], ["payrolls", "Payrolls"], ["retail-sales", "Retail sales"], ["durables", "Durable goods"], ["gdp", "GDP"], ["gdp-per-capita", "GDP per head"], ["inflation", "Inflation, annual"]]);

  const S = {
    macro: null, events: null, pending: true, bad: false, view: "overview", group: "eq", lead: null, pick: "ES", rows: [], refocus: false,
    live: { board: null, futures: null, crypto: null, fx: {} }, liveOn: root.dataset.live === "on", liveAt: 0, timer: 0, extra: null,
  };

  const num = (v) => (known(v) ? v : null);
  const px = (v, dp) => F.px(v, dp).replace(/^([\u2212-]?)(\d+)/, (m, sign, d) => sign + d.replace(/\B(?=(\d{3})+$)/g, ","));
  const bp = (v) => F.signed(v, 0);
  const contract = (label) => (typeof label === "string" ? label.replace(/^([A-Z][a-z]{2}) (\d{2})$/, "$1 20$2") : "");
  const closes = (x) => (Array.isArray(x && x.spark) ? x.spark.map((p) => (Array.isArray(p) ? num(p[1]) : num(p))) : []);
  const datesOf = (x) => (Array.isArray(x && x.spark) ? x.spark.map((p) => (Array.isArray(p) ? p[0] : "")) : []);
  const back = (v, n) => { const a = v.length - 1 - n; return a >= 0 && v[a] && known(v[v.length - 1]) ? v[v.length - 1] / v[a] - 1 : null; };
  const lack = () => (S.pending ? "" : S.bad ? "The figures could not be read just now." : "Tonight's run has not published this yet.");
  const blank = (host) => { if (S.pending) B.wait(host); else B.absent(host, S.bad ? "not read" : "not published yet"); };

  function row(g, k, name, sub, x, dp, live) {
    if (!x || x.status !== "ok") return { g, k, name, sub, none: withheld(x), sp: [], dates: [], day: null, z: null };
    const sp = closes(x), on = live && known(live.v);
    if (on && sp.length) sp[sp.length - 1] = live.v;
    const day = on && known(live.day) ? live.day : num(x.chg1), typ = x.rv21 > 0 ? x.rv21 / Math.sqrt(g === "coin" ? YEAR_COIN : YEAR) : null;
    return { g, k, name, sub, dp, last: on ? live.v : x.last[1], px: px(on ? live.v : x.last[1], dp), day, typ, z: known(day) && typ ? day / typ : null, m1: back(sp, 21), q1: back(sp, sp.length - 1), rv: num(x.rv21), sp, dates: datesOf(x), d: x.last[0], at: on ? live.at : null, volume: num(x.volume) };
  }

  function collect() {
    const M = S.macro, now = S.live.board, f = (M.futures && M.futures.products) || {}, p = (M.fx && M.fx.pairs) || {}, c = M.crypto || {};
    const fut = (g) => FUTURES.filter((x) => x[0] === g).map(([, k, name, dp]) => row(g, k, name, f[k] ? contract(f[k].label) : "", f[k], dp));
    const fx = PAIRS.map(([k, name, dp]) => { const b = now && now.fx ? now.fx[k] : null; return row("fx", k, name, "", p[k], dp, b && b.status === "ok" ? { v: num(b.rate), at: b.at } : null); });
    const coin = COINS.map(([k, name, dp, pair]) => { const b = now && now.crypto ? now.crypto[pair] : null; return row("coin", k, name, "", c[k], dp, b && b.status === "ok" ? { v: num(b.close), day: num(b.chg24), at: b.at } : null); });
    return [...fut("eq"), ...fut("bond"), ...fx, ...fut("cmd"), ...coin];
  }

  function noteOf(g, rows) {
    const got = rows.filter((r) => known(r.day)), b = S.macro.fx && S.macro.fx.breadth;
    const up = g === "fx" ? (b && b.n ? "dollar up on " + b.up + " of " + b.n + ", lira not counted" : "too few pairs to count the dollar") : got.length ? got.filter((r) => r.day > 0).length + " of " + got.length + " up" : "";
    const live = rows.find((r) => r.at), days = [...new Set(rows.filter((r) => r.d).map((r) => r.d))].sort();
    const when = live ? "read " + F.time(live.at) : days.length ? F.day(days[0]) + (days.length > 1 ? " and " + F.day(days[days.length - 1]) : "") : "";
    return [up, when].filter(Boolean).join(MID);
  }

  const grouped = (rows) => GROUPS.flatMap(([g, title]) => { const own = rows.filter((r) => r.g === g); return own.length ? [{ band: title, note: noteOf(g, own), g }, ...own] : []; });

  function nameCell(n, r, c) {
    const tight = c.w < 176, key = [r.k, r.name, tight ? "" : r.sub].join("|");
    if (n.bxK === key) return;
    n.bxK = key;
    n.replaceChildren(...[n.querySelector(".lx-go"), h("b", { class: "lx-tk bx-code" }, r.k), h("small", { class: "lx-tf" }, r.name + (r.sub && !tight ? MID + r.sub : ""))].filter(Boolean));
  }
  const pctCol = (k, t, get, dp, min, o = {}) => ({ k, t, min, ...o, by: (r) => num(get(r)), f: (n, r) => { const v = get(r); put(n, known(v) ? F.pct(v, dp, true) : null, o.tone ? L.toneOf(v) : undefined); if (r.none) T.why(n, r.none); } });
  const COL = {
    name: (min, fr) => ({ k: "t", t: "Name", l: true, lead: true, min, w: `minmax(${min}px, ${fr}fr)`, f: nameCell }),
    last: { k: "px", t: "Last", min: 72, f: (n, r) => { put(n, r.px); T.why(n, r.none || (r.at ? "Read " + F.time(r.at) : r.d ? "Close of " + F.day(r.d) : null)); } },
    day: pctCol("chg", "Day", (r) => r.day, 2, 56, { tone: true }),
    typical: (o) => cell.implied((r) => ({ v: r.day, im: r.typ, why: r.none || "No typical day yet" }), { k: "z", t: "Typical day", said: "Today's move inside one standard day of the last 21 sessions", unit: "typical day over 21 sessions", min: 76, w: "minmax(76px, 0.5fr)", ...o }),
    m1: (p) => pctCol("m", "21d", (r) => r.m1, 1, 50, { p, said: "Change over 21 closes" }),
    q1: (p) => pctCol("q", "63d", (r) => r.q1, 1, 54, { p, said: "Change over 63 closes" }),
    rug: (o) => cell.rug((r) => ({ values: r.sp, why: r.none }), { k: "rg", t: "Low to high, 63 closes", min: 96, w: "minmax(96px, 0.9fr)", ...o }),
    vol: (p) => ({ k: "v", t: "Vol", said: "Realised volatility of 21 sessions, a year", min: 44, p, f: (n, r) => put(n, known(r.rv) ? F.pct(r.rv, 1) : null) }),
    path: (o) => cell.spark((r) => ({ values: r.sp, tone: L.toneOf(r.day) }), { k: "sp", t: "63 sessions", min: 84, w: "minmax(84px, 0.9fr)", none: "Withheld", ...o }),
    two: { k: "two", t: "Last", min: 78, w: "78px", f: B.stacked((r) => ({ a: r.px, b: known(r.day) ? F.pct(r.day, 2, true) : null, tone: L.toneOf(r.day) })) },
  };
  const said = (r) => r.name + (r.none ? ". " + r.none : ", " + r.px + ", " + (known(r.day) ? F.pct(r.day, 2, true) + " on the day" : "no day change") + (known(r.q1) ? ", " + F.pct(r.q1, 1, true) + " over 63 sessions" : ""));

  let monitor = null, hover = 0;
  function paintMonitor() {
    const host = $("mcMonB");
    if (!S.macro) return blank(host);
    B.present(host);
    if (!monitor) {
      monitor = T.table(host, {
        label: "Markets, last close, day and 63 sessions", key: (r) => (r.band ? "=" + r.band : r.k), fill: [22, 34], get scroll() { return B.flow(); },
        pick: (r) => { open(r.k); }, said, on: (r) => r.k === S.lead,
        peek: (r) => {
          clearTimeout(hover);
          hover = setTimeout(() => { S.lead = r && !r.none ? r.k : null; if (S.lead) S.group = r.g; paintCompare(); }, r ? 60 : 160);
        },
        cols: (w, coarse) => (B.flow() || w < 520
          ? [COL.name(112, 1), COL.path({ t: "63 sessions", min: 84, w: "84px" }), COL.two]
          : [COL.name(150, 1.1), COL.last, COL.day, COL.typical({ p: 1 }), COL.m1(5), COL.q1(4), COL.rug({ p: 3 }), COL.vol(6), COL.path({ p: 2 })]),
      });
    }
    monitor.set(grouped(S.rows));
    B.rest($("mcMonM"), S.rows.filter((r) => !r.none).length + " series");
  }

  let compare = null, five = null, seg = null;
  const feed = (g, short) => {
    const own = S.rows.filter((r) => r.g === g && r.sp.length > 1), long = own.reduce((a, r) => (r.dates.length > a.length ? r.dates : a), []);
    return { label: GROUPS.find((x) => x[0] === g)[1] + " over 63 sessions", dates: long, top: g === "bond" ? "ZN" : null, series: own.map((r) => ({ k: r.k, name: short ? r.k : r.name, v: r.sp })) };
  };
  function paintCompare() {
    const host = $("mcCmpB"), wide = B.WIDE.matches;
    if (!S.macro) return blank(host);
    B.present(host);
    if (wide !== (five !== null) || (!compare && !five)) {
      host.replaceChildren();
      compare = five = seg = null;
      const head = $("mcCmp").querySelector(".ui-mod-h"), held = head.querySelector(".ui-seg");
      if (held) held.remove();
      if (wide) {
        five = GROUPS.map(([g, , short]) => { const plot = h("div", { class: "lx-plot" }), m = h("span", { class: "lx-meta" }); host.append(h("div", { class: "bx-five" }, h("p", { class: "bx-sub" }, h("b", null, short), m), plot)); return [g, B.lines(plot, { label: short, read: m })]; });
        host.classList.add("is-five");
      } else {
        host.classList.remove("is-five");
        const plot = h("div", { class: "lx-plot bx-fill" });
        host.append(plot);
        compare = B.lines(plot, { label: "63 sessions, rebased", read: $("mcCmpM") });
      }
    }
    if (five) { for (const [g, c] of five) { if (c.data !== S.rows) c.set(feed(g, true)); c.hot(S.group === g ? S.lead : null); } return; }
    const at = GROUPS.findIndex((x) => x[0] === S.group);
    if (!seg || seg.dataset.at !== String(at)) {
      const next = U.segmented("Group to compare", GROUPS.map(([, , short]) => ({ label: short })), (i) => { S.group = GROUPS[i][0]; S.lead = null; seg.dataset.at = String(i); paintCompare(); }, at);
      next.dataset.at = String(at);
      if (seg) seg.replaceWith(next); else $("mcCmp").querySelector(".ui-mod-h").append(next);
      seg = next;
    }
    compare.set(feed(S.group, false));
    compare.hot(S.lead);
  }

  function curveData() {
    const r = S.macro && S.macro.rates;
    if (!r || r.status !== "ok" || !Array.isArray(r.curve)) return null;
    const rows = r.curve.filter((c) => TENORS[c[0]] && known(c[1])).map((c) => ({ k: TENORS[c[0]][0], t: TENORS[c[0]][1], v: c[1], d: c[2], m: num(c[3]), md: c[4], y: num(c[5]), yd: c[6] }));
    if (rows.length < 2) return null;
    const at = (k) => rows.find((x) => x.k === k), two = at("2Y"), ten = at("10Y"), gap = (q) => (two && ten && known(two[q]) && known(ten[q]) ? Math.round((ten[q] - two[q]) * 100) : null);
    const first = (q) => { const x = rows.find((c) => c[q]); return x ? x[q] : null; }, old = first("yd");
    return { rows, two, ten, fund: Array.isArray(r.fedFunds) ? num(r.fedFunds[0]) : null, s: { v: r.spreads ? num(r.spreads.s2s10) : null, m: gap("m"), y: gap("y") }, s3: r.spreads ? num(r.spreads.s3m10) : null, day: F.day(first("d")), month: first("md") ? F.day(first("md")) : "a month ago", year: old ? F.day(old).slice(0, 3) + " " + old.slice(0, 4) : "a year ago" };
  }
  const curveSaid = (d) => "Treasury yields on " + d.day + ": " + d.rows.map((r) => r.k + " " + F.px(r.v, 2) + "%").join(", ") + (known(d.s.v) ? ". The 10-year less the 2-year is " + bp(d.s.v) + " basis points" : "") + ".";

  function drawCurve(d, big) {
    return (el, W, H) => {
      const svg = L.svgIn(el, W, H, curveSaid(d)), slim = W < 420, left = slim ? 74 : big ? 104 : 88, right = slim ? 46 : 62, line = big ? 20 : 17;
      const X = (t) => left + Math.sqrt(t / 30) * (W - left - right), strips = big ? [["m", "Since " + d.month + ", bp"], ["y", "Since " + d.year + ", bp"]].filter(([q]) => d.rows.some((r) => known(r[q]))) : [];
      const tall = big ? clamp(H * 0.19, 74, 190) : 0, foot = big ? 24 + strips.length * tall : line * 4 + 4, base = H - foot;
      const all = d.rows.flatMap((r) => [r.v, r.m, r.y]).filter(known).concat(known(d.fund) ? [d.fund] : []), lo = Math.min(...all), hi = Math.max(...all);
      const Y = (v) => (big ? 26 : 12) + (hi - v) / ((hi - lo) || 1) * (base - (big ? 26 : 12) - 12), g = s("g", null, svg);
      const own = (q) => d.rows.filter((r) => known(r[q])).map((r) => [X(r.t), Y(r[q])]);
      const near = (y) => known(d.fund) && Math.abs(y - 4 - Y(d.fund)) < 15;
      for (const v of B.ticks(lo, hi, Math.max(2, Math.floor(base / 90))).at) { const y = Math.round(Y(v)) + 0.5; s("path", { class: "lx-hair", d: `M0 ${y}H${W}` }, g); if (!near(y)) s("text", { class: "lx-tx-3", x: 0, y: y - 4, text: F.px(v, 1) + "%" }, g); }
      for (const r of d.rows) s("path", { class: "lx-hair", d: `M${Math.round(X(r.t)) + 0.5} ${f1(Y(r.v))}V${big ? H : base}` }, g);
      const now = own("v"), path = L.smooth(now);
      s("path", { d: path + `L${f1(now[now.length - 1][0])} ${base}L${f1(now[0][0])} ${base}Z`, fill: L.fade(svg, "white", 0.17, 0, L.nextId("c")) }, g);
      beam(g, L.smooth(own("y")), { tone: "flat", w: 1.1, k: 0 });
      beam(g, L.smooth(own("m")), { tone: "white", w: 1.1, k: 0, a: 0.62, dash: "2 3" });
      if (known(d.fund)) {
        s("path", { class: "lx-ref", d: `M${f1(X(0))} ${f1(Y(d.fund))}L${f1(now[0][0])} ${f1(now[0][1])}` }, g);
        s("circle", { cx: f1(X(0)), cy: f1(Y(d.fund)), r: 3, class: "bx-open" }, g);
        s("text", { class: "lx-tx-3", x: f1(X(0) - 8), y: f1(Y(d.fund) + 4), "text-anchor": "end", text: "Funds " + F.px(d.fund, 2) }, g);
      }
      beam(g, path, { tone: "white", w: 1.9, k: 0.85 });
      if (d.two && d.ten && known(d.s.v)) {
        const x2 = X(2), x10 = X(10), a = Y(d.two.v), b = Y(d.ten.v);
        s("path", { class: "lx-ref", d: `M${f1(x2)} ${f1(a)}H${f1(x10 + 6)}` }, g);
        s("path", { class: "lx-rule-r", d: `M${f1(x10 + 6)} ${f1(a)}V${f1(b)}M${f1(x10 + 3)} ${f1(a)}h6M${f1(x10 + 3)} ${f1(b)}h6` }, g);
        s("text", { class: "bx-n2", x: f1(x10 + 14), y: f1((a + b) / 2 + (Math.abs(a - b) < 14 ? 10 : 4)), text: (slim ? "" : "2s10s ") + bp(d.s.v) + " bp" }, g);
      }
      for (const r of d.rows) point(g, X(r.t), Y(r.v), { tone: "white", r: big ? 2.8 : 2.2, k: 0.7 });
      const end = d.rows[d.rows.length - 1], tags = [["Now", end.v, 1], [d.month, end.m, 3], [d.year, end.y, 3]].filter((t) => known(t[1])).map(([t, v, n], o) => ({ t, n, o, y: Y(v) + 4 }));
      for (const t of B.spread(tags, 13, 10, base - 4)) s("text", { class: "lx-tx-" + t.n, x: f1(X(end.t) + 9), y: f1(t.y), text: slim ? t.t.replace(/ 20(\d{2})$/, " \u2019$1") : t.t }, g);
      if (big) return drawStrips(g, d, strips, { X, W, H, base, tall, Y, right, slim });
      const cells = d.rows.filter((r) => r.k !== "7Y" || X(7) - X(5) > 34), at = (k) => base + 13 + k * line;
      s("path", { class: "lx-hair", d: `M0 ${Math.round(at(0) + 5) + 0.5}H${W}` }, g);
      const put3 = (k, label, get, cls, sum) => {
        s("text", { class: "lx-tx-3", x: 0, y: at(k), text: label }, g);
        for (const r of cells) { const v = get(r); if (v !== null) s("text", { class: cls, x: f1(X(r.t)), y: at(k), "text-anchor": "middle", text: v }, g); }
        if (sum !== null) s("text", { class: cls, x: W, y: at(k), "text-anchor": "end", text: sum }, g);
      };
      const diff = (r, q) => (known(r[q]) ? bp(Math.round((r.v - r[q]) * 100)) : U.DASH), sum = (q) => (known(d.s.v) && known(d.s[q]) ? bp(Math.round(d.s.v) - d.s[q]) : U.DASH);
      put3(0, "", (r) => r.k, "lx-tx-3", "2s10s");
      put3(1, d.day, (r) => F.px(r.v, 2), "bx-n1", known(d.s.v) ? bp(d.s.v) : U.DASH);
      put3(2, "bp, " + d.month, (r) => diff(r, "m"), "bx-n2", sum("m"));
      put3(3, "bp, " + d.year, (r) => diff(r, "y"), "bx-n2", sum("y"));
    };
  }

  function drawStrips(g, d, strips, o) {
    const shown = d.rows.filter((r) => !(o.slim && r.k === "7Y"));
    for (const r of shown) {
      const first = r === d.rows[0], last = r === d.rows[d.rows.length - 1];
      s("text", { class: "bx-n1", x: f1(o.X(r.t) - (first || last ? 9 : 0)), y: f1(o.Y(r.v) - (first ? 6 : 10)), "text-anchor": first || last ? "end" : "middle", text: F.px(r.v, 2) }, g);
      s("text", { class: "lx-tx-2", x: f1(o.X(r.t)), y: o.base + 15, "text-anchor": "middle", text: r.k }, g);
    }
    strips.forEach(([q, title], i) => {
      const top = o.base + 24 + i * o.tall, vs = d.rows.filter((r) => known(r[q])).map((r) => ({ t: r.t, k: r.k, v: Math.round((r.v - r[q]) * 100) })), all = vs.map((x) => x.v).concat(0), lo = Math.min(...all), hi = Math.max(...all), most = Math.max(...all.map(Math.abs)) || 1;
      const Y = (v) => top + 22 + (hi - v) / ((hi - lo) || 1) * (o.tall - 44), zero = Math.round(Y(0)) + 0.5;
      s("path", { class: "lx-hair", d: `M0 ${Math.round(top) + 0.5}H${o.W}` }, g);
      s("text", { class: "lx-tx-3", x: 0, y: top + 14, text: title }, g);
      s("path", { class: "lx-ref", d: `M${f1(o.X(0))} ${zero}H${f1(o.X(30) + 6)}` }, g);
      for (const x of vs) {
        if (x.v) beam(g, `M${f1(o.X(x.t))} ${zero}V${f1(Y(x.v))}`, { tone: "white", w: 3, k: Math.abs(x.v) / most, cap: "butt" });
        if (!(o.slim && x.k === "7Y")) s("text", { class: "bx-n2", x: f1(o.X(x.t)), y: f1(x.v < 0 ? Y(x.v) + 14 : Y(x.v) - 7), "text-anchor": "middle", text: bp(x.v) }, g);
      }
      if (known(d.s.v) && known(d.s[q])) { s("text", { class: "lx-tx-3", x: o.W, y: top + 14, "text-anchor": "end", text: "2s10s" }, g); s("text", { class: "bx-n1", x: o.W, y: top + 31, "text-anchor": "end", text: bp(Math.round(d.s.v) - d.s[q]) }, g); }
    });
  }

  function curveSheet() {
    const d = curveData();
    if (!d) return;
    B.sheet("Treasury curve", d.day, (body) => {
      const cellOf = (v, text) => h("td", null, v === null ? U.DASH : text(v)), pct = (v) => F.px(v, 2) + "%";
      body.append(h("table", { class: "bx-t" }, h("thead", null, h("tr", null, ["Maturity", d.day, d.month, d.year, "bp, month", "bp, year"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", null, d.rows.map((r) => h("tr", null, h("th", { scope: "row" }, r.k), cellOf(r.v, pct), cellOf(r.m, pct), cellOf(r.y, pct), cellOf(known(r.m) ? r.v - r.m : null, (v) => bp(Math.round(v * 100))), cellOf(known(r.y) ? r.v - r.y : null, (v) => bp(Math.round(v * 100))))))),
        h("p", { class: "bx-foot" }, "Each maturity is the feed's own date. A month is 21 sessions, a year 252."));
    });
  }

  function paintCurve(id, big) {
    const host = $(id + "B"), d = S.macro ? curveData() : null;
    if (!d) return S.macro ? B.absent(host, withheld(S.macro.rates)) : blank(host);
    B.present(host);
    let plot = host.querySelector(".lx-plot");
    if (!plot) { plot = h("div", { class: "lx-plot bx-fill" }); host.append(plot); $(id).querySelector(".ui-mod-h").append(B.more("Table", curveSheet, "Treasury curve as a table")); }
    L.stage(plot, drawCurve(d, big));
    B.rest($(id + "M"), d.day + (known(d.s3) ? MID + "3m10s " + bp(d.s3) + " bp" : ""));
  }

  const TIDY = [[/^Conference (?:Bd|Board) - /i, ""], [/\bIdx\b/gi, "index"], [/\bAvg\b/gi, "average"], [/\bEst\b/gi, "estimate"]];
  function tidy(event) {
    let t = String(event || "").trim();
    for (const [re, to] of TIDY) t = t.replace(re, to);
    return t.split(/\s+/).map((w, i) => (i === 0 || w.length < 2 || w === w.toUpperCase() ? w : w[0].toLowerCase() + w.slice(1))).join(" ");
  }
  const RATE = /,?\s*([YMQ]\/[YMQ])%?$/i;
  function priorOf(raw, unit) {
    if (raw === null || raw === undefined || raw === "") return null;
    const m = /^(-?)(\d+(?:\.\d+)?)(%?)$/.exec(String(raw));
    if (!m) return String(raw);
    return (m[1] ? MINUS : "") + (m[3] ? m[2] + "%" : Number(m[2]) >= 10000 ? F.num(Number(m[2])) : m[2]) + (unit ? " " + unit : "");
  }
  function releases() {
    const rows = S.events && S.events.macro && Array.isArray(S.events.macro.rows) ? S.events.macro.rows : [], odds = S.macro && S.macro.odds && Array.isArray(S.macro.odds.events) ? S.macro.odds.events : [];
    const priced = new Map(odds.filter((e) => e.markets && e.markets.length).map((e) => [e.at + "|" + e.event, e.markets[0]])), src = rows.length ? rows : odds, by = new Map();
    for (const r of src) {
      if (!r || !r.at || !r.event) continue;
      const m = RATE.exec(r.event), name = tidy(String(r.event).replace(RATE, "")), key = r.at + "|" + name;
      if (!by.has(key)) by.set(key, { key, at: r.at, day: F.trtDay(r.at), name, period: r.period ? String(r.period).slice(0, 3) : "", prior: [], next: [], market: null });
      const x = by.get(key), unit = m ? m[1].toLowerCase() : "", p = priorOf(r.prevRaw, unit), c = priorOf(r.forecastRaw, unit);
      if (p && !x.prior.includes(p)) x.prior.push(p);
      if (c && !x.next.includes(c)) x.next.push(c);
      x.market = x.market || priced.get(r.at + "|" + r.event) || null;
    }
    return [...by.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }
  const priceSaid = (mk) => (mk.outcome ? mk.outcome + ": " : "") + mk.question + (mk.thin ? " Thin market." : "");
  const whenCols = (rows, w) => {
    const odds = rows.some((r) => r.market), next = rows.some((r) => r.next.length), tight = w < 400, wide = (get) => Math.max(48, ...rows.map((r) => Math.ceil(get(r).length * 6.9)));
    const prior = (r) => (tight ? r.prior.slice(0, 1) : r.prior).join(", ");
    if (B.flow()) return [
      { k: "w", t: "TRT", l: true, min: 46, w: "46px", f: B.stacked((r) => ({ a: F.time(r.at, false), b: F.day(r.day) })) },
      { k: "t", t: "Release", l: true, min: 120, w: "minmax(120px, 1fr)", f: (n, r) => put(n, r.name) },
      odds ? { k: "o", t: "Odds", min: 46, f: (n, r) => { put(n, r.market ? F.pct(r.market.price, 0) + (r.market.thin ? " \u25cb" : "") : null); T.why(n, r.market ? priceSaid(r.market) : "No prediction market matches this release"); } } : null,
      { k: "p", t: "Prior", min: 62, f: B.stacked((r) => ({ a: r.prior[0] || null, b: r.prior[1] || (r.period ? "for " + r.period : "\u2060") })) },
    ].filter(Boolean);
    return [
      { k: "d", t: "Date", l: true, min: 42, f: (n, r, c) => put(n, c.i && r.first === false ? "\u2060" : F.day(r.day)) },
      { k: "h", t: "TRT", l: true, min: 36, f: (n, r) => put(n, F.time(r.at, false)) },
      { k: "t", t: "Release", l: true, min: 120, w: "minmax(120px, 1fr)", f: (n, r) => { put(n, r.name); T.why(n, r.name); } },
      { k: "x", t: "For", min: 26, p: 2, f: (n, r) => put(n, r.period) },
      next ? { k: "c", t: "Expected", min: wide((r) => r.next.join(", ")), p: 1, f: (n, r) => put(n, r.next.join(", ")) } : null,
      { k: "p", t: "Prior", min: wide(prior), f: (n, r) => { put(n, prior(r)); T.why(n, r.prior.join(", ")); } },
      odds ? { k: "o", t: "Odds", min: 46, p: 1, said: "A prediction market's own price, not a forecast", f: (n, r) => { put(n, r.market ? F.pct(r.market.price, 0) + (r.market.thin ? " \u25cb" : "") : null); T.why(n, r.market ? priceSaid(r.market) : "No prediction market matches this release"); } } : null,
    ].filter(Boolean);
  };
  const dated = (rows) => rows.map((r, i) => ({ ...r, first: i === 0 || rows[i - 1].day !== r.day }));
  function releaseSheet() {
    B.sheet("Releases", "times in TRT", (body) => { const t = T.table(body, { label: "Scheduled releases", key: (r) => r.key, scroll: true, cols: (w) => whenCols(releases(), w) }); t.set(dated(releases())); });
  }
  const calendars = new Map();
  function paintReleases(id) {
    const host = $(id + "B"), rows = releases();
    if (!rows.length) return S.macro || S.events ? B.absent(host, "No release is in the calendar.") : blank(host);
    B.present(host);
    if (!calendars.has(id)) {
      const all = B.more("", releaseSheet, "All releases");
      $(id).querySelector(".ui-mod-h").append(all);
      calendars.set(id, T.table(host, { label: "Scheduled releases", key: (r) => r.key, fill: [24, B.WIDE.matches ? 44 : 26], get scroll() { return B.flow(); }, cols: (w) => whenCols(releases(), w), fit: (shown, n) => { all.hidden = shown >= n; all.textContent = "+" + (n - shown) + " more"; } }));
    }
    calendars.get(id).set(dated(rows));
    B.rest($(id + "M"), rows.length + " ahead");
  }

  const SCALE = [[/thousands of persons/i, 1e3, ""], [/millions of dollars/i, 1e6, "$"], [/billions of dollars/i, 1e9, "$"], [/dollars/i, 1, "$"]];
  function economy() {
    const E = (S.macro && S.macro.economy) || {};
    return SERIES.map(([k, name]) => {
      const x = E[k];
      if (!x || x.status !== "ok" || !Array.isArray(x.last)) return { k, name, none: withheld(x), sp: [], age: 0 };
      const sp = closes(x), pt = /percent/i.test(x.unit || ""), per = x.interval === "monthly" ? 12 : x.interval === "quarterly" ? 4 : 1, was = sp[sp.length - 1 - per], sc = SCALE.find(([re]) => re.test(x.unit || "")), v = x.last[1];
      const move = (a, b) => (known(a) && known(b) ? (pt ? a - b : b ? a / b - 1 : null) : null), mo = +String(x.last[0]).slice(5, 7);
      const show = (q) => (pt ? F.px(q, 2) + "%" : sc ? (sc[2] ? F.money(q * sc[1]) : F.num(q * sc[1])) : px(q, 2));
      return {
        k, name, pt, sp, show, dates: datesOf(x), unit: x.unit || "", age: x.ageDays || 0, d: x.last[0], v: show(v),
        ch: move(v, x.prev ? num(x.prev[1]) : null), yr: x.interval === "annual" ? null : move(v, num(was)),
        of: x.interval === "monthly" ? F.day(x.last[0]).slice(0, 3) : x.interval === "quarterly" ? "Q" + Math.ceil(mo / 3) : String(x.last[0]).slice(0, 4),
      };
    });
  }
  const moveSaid = (r, v) => (known(v) ? (r.pt ? F.signed(v, 2) + " pt" : F.pct(v, 1, true)) : null);
  const fresh = () => { const all = economy(); return { rows: all.filter((r) => r.none || r.age <= OLD_DAYS), old: all.filter((r) => !r.none && r.age > OLD_DAYS) }; };
  const econNote = () => { const o = fresh().old; return o.length ? o.map((r) => r.name.split(",")[0] + " was last read for " + r.d.slice(0, 4)).join(", ") + "; left out" : "24 readings each"; };
  const econCols = () => [
    { k: "t", t: "Series", l: true, min: 104, w: "minmax(104px, 1fr)", f: (n, r) => { put(n, r.name); T.why(n, r.none || (r.unit ? "Unit: " + r.unit : null)); } },
    { k: "px", t: "Last", min: 62, f: (n, r) => { put(n, r.v); T.why(n, r.none); } },
    { k: "c", t: "Change", min: 62, said: "Against the reading before it", f: (n, r) => put(n, moveSaid(r, r.ch)) },
    { k: "y", t: "Year", min: 58, p: 1, said: "Against the same reading a year before", f: (n, r) => put(n, moveSaid(r, r.yr)) },
    cell.rug((r) => ({ values: r.sp, why: r.none }), { k: "rg", t: "24 readings", said: "Each reading from the lowest to the highest, the last one lit", min: 84, w: "minmax(84px, 0.8fr)", p: 3, of: "readings" }),
    cell.spark((r) => ({ values: r.sp }), { k: "sp", t: "Path", min: 64, w: "minmax(64px, 0.6fr)", p: 2 }),
    { k: "x", t: "For", min: 34, f: (n, r) => { put(n, r.of); T.why(n, r.d ? "Dated " + F.day(r.d) + ", " + r.age + " days before the session" : null); } },
  ];
  const econs = new Map();
  function yearly(r) { return r.sp.map((v, i) => (i >= 12 && r.sp[i - 12] && known(v) ? v / r.sp[i - 12] - 1 : null)).slice(12); }
  function drawSeries(r, vs, dates, show) {
    return (el, W, H) => {
      const pts = vs.map((v, i) => [i, v]).filter((p) => known(p[1])), svg = L.svgIn(el, W, H, r.name + ", " + pts.length + " readings, last " + show(pts[pts.length - 1][1])), g = s("g", null, svg);
      if (pts.length < 2) return;
      const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), X = (i) => i / (vs.length - 1) * (W - 6), Y = (v) => 14 + (hi - v) / ((hi - lo) || 1) * (H - 46), P = pts.map((p) => [X(p[0]), Y(p[1])]), e = P[P.length - 1], path = L.smooth(P);
      s("path", { d: path + `L${f1(e[0])} ${H - 16}L${f1(P[0][0])} ${H - 16}Z`, fill: L.fade(svg, "white", 0.12, 0, L.nextId("e")) }, g);
      beam(g, path, { tone: "white", w: 1.5, k: 0.55 });
      point(g, e[0], e[1], { tone: "white", r: 2.2 });
      s("path", { class: "lx-hair", d: `M0 ${H - 15.5}H${W}` }, g);
      s("text", { class: "lx-tx-3", x: 0, y: H - 3, text: spanOf(dates[0]) }, g);
      s("text", { class: "lx-tx-3", x: W, y: H - 3, "text-anchor": "end", text: spanOf(dates[dates.length - 1]) }, g);
      s("text", { class: "lx-tx-3", x: 0, y: 9, text: show(hi) }, g);
    };
  }
  const spanOf = (d) => (d ? F.day(d).slice(0, 3) + " " + String(d).slice(0, 4) : "");
  function paintGrid(host, rows) {
    if (!host.classList.contains("is-grid")) host.replaceChildren();
    host.classList.add("is-grid");
    const good = rows.filter((r) => !r.none && r.sp.length > 2);
    host.replaceChildren(...good.map((r, i) => {
      const lead = i === 0 && r.k === "cpi" && r.sp.length > 20, plot = h("div", { class: "lx-plot" }), vs = lead ? yearly(r) : r.sp, last = vs[vs.length - 1];
      const n = h("div", { class: "bx-cell" + (lead ? " is-lead" : "") }, h("p", { class: "bx-sub" }, h("b", null, r.name), h("span", { class: "lx-meta" }, lead ? "year on year, " + r.of : r.of)),
        h("p", { class: "bx-cell-v" }, L.fig(lead ? F.pct(last, 1, true) : r.v, { size: lead ? "l" : "m" }), h("span", { class: "lx-pair" }, h("b", null, moveSaid(r, r.ch) || U.DASH), " on the last"), lead ? h("span", { class: "lx-pair" }, "index ", h("b", null, r.v)) : h("span", { class: "lx-pair" }, h("b", null, moveSaid(r, r.yr) || U.DASH), " a year")), plot);
      queueMicrotask(() => L.stage(plot, drawSeries(r, vs, lead ? r.dates.slice(12) : r.dates, lead ? (v) => F.pct(v, 1, true) : r.show)));
      return n;
    }));
  }
  function paintEconomy(id) {
    const host = $(id + "B");
    if (!S.macro) return blank(host);
    B.present(host);
    B.rest($(id + "M"), econNote());
    if (id === "mcRec" && B.WIDE.matches) { econs.delete(id); return paintGrid(host, fresh().rows); }
    if (host.classList.contains("is-grid")) { host.classList.remove("is-grid"); host.replaceChildren(); econs.delete(id); }
    if (!econs.has(id)) econs.set(id, T.table(host, { label: "Economic series, latest reading and change", key: (r) => r.k, fill: [26, 46], get scroll() { return B.flow(); }, cols: econCols }));
    econs.get(id).set(fresh().rows);
  }

  let bonds = null, bondLines = null;
  function paintBonds() {
    const host = $("mcRfuB");
    if (!S.macro) return blank(host);
    B.present(host);
    if (!bonds) {
      const list = h("div", { class: "bx-list" }), plot = h("div", { class: "lx-plot bx-fill" });
      host.append(plot, list);
      bondLines = B.lines(plot, { label: "Treasury futures, 63 sessions, rebased", read: $("mcRfuM") });
      bonds = T.table(list, { label: "Treasury futures", key: (r) => r.k, get scroll() { return true; }, pick: (r) => { open(r.k); }, said, cols: () => (B.flow() ? [COL.name(112, 1), COL.path({ min: 84, w: "84px" }), COL.two] : [COL.name(130, 1.1), COL.last, COL.day, COL.typical({ p: 1 }), COL.q1(3), COL.rug({ p: 2 }), COL.vol(4)]) });
    }
    const own = S.rows.filter((r) => r.g === "bond");
    bonds.set(own);
    bondLines.set(feed("bond", false));
    B.rest($("mcRfuM"), "63 sessions, rebased");
  }

  function sentence() {
    if (!S.macro) return lack();
    if (S.view === "rates") {
      const d = curveData();
      if (!d || !d.ten || !known(d.ten.m)) return d ? "The 10-year yields " + F.px(d.ten ? d.ten.v : d.rows[0].v, 2) + "%." : "The curve was not read tonight.";
      const c = Math.round((d.ten.v - d.ten.m) * 100), t = known(d.s.v) && known(d.s.m) ? Math.round(d.s.v) - d.s.m : null;
      const first = c === 0 ? "The 10-year is unchanged in a month" : "The 10-year " + (c < 0 ? "fell " : "rose ") + Math.abs(c) + " bp in a month";
      return first + (t === null ? "." : t === 0 ? " and the curve kept its slope." : " and the curve " + (t < 0 ? "flattened" : "steepened") + " by " + Math.abs(t) + ".");
    }
    if (S.view === "markets") {
      const got = S.rows.filter((r) => known(r.q1)).sort((a, b) => a.q1 - b.q1);
      if (got.length < 2) return "Too few series were read tonight.";
      const a = got[0], b = got[got.length - 1], one = (r) => (r.g === "fx" ? r.k : SAID[r.k]);
      return "Over 63 sessions " + one(a) + " moved " + F.pct(a.q1, 1, true) + " and " + one(b) + " " + F.pct(b.q1, 1, true) + ".";
    }
    if (S.view === "odds") {
      const m = S.macro.seasonality, rows = m && m.funds && Array.isArray(m.funds.this) ? m.funds.this.filter((r) => known(r[2])) : [], mo = String(S.macro.sessionDate || S.macro.session || "").slice(0, 10);
      if (!rows.length) return "No season was read tonight.";
      const told = rows.filter((r) => r[3] > 0.5 || r[4] < 0.5).length, name = mo ? F.day(mo).slice(0, 3) : "This month", month = MONTHS[name] || name;
      return told ? "In " + month + ", " + told + " of " + rows.length + " funds " + (told === 1 ? "differs" : "differ") + " from a coin flip." : "In " + month + " no fund's record can be told from a coin flip.";
    }
    const b = S.macro.fx && S.macro.fx.breadth, top = S.rows.filter((r) => known(r.z) && r.k !== "USDTRY").sort((x, y) => Math.abs(y.z) - Math.abs(x.z))[0];
    const dollar = b && b.n ? (b.up === 0 ? "The dollar fell on all " + b.n + " pairs" : b.up === b.n ? "The dollar rose on all " + b.n + " pairs" : "The dollar rose on " + b.up + " of " + b.n + " pairs") : "";
    if (!top) return dollar ? dollar + "." : "Too few series were read tonight.";
    const who = SAID[top.k], tail = Math.abs(top.z) < 1 ? "nothing moved more than its typical day" : top.g === "fx" ? who + " moved most" : who + " moved most, " + F.pct(top.day, 1, true);
    return dollar ? dollar + "; " + tail + "." : tail[0].toUpperCase() + tail.slice(1) + ".";
  }
  const MONTHS = { Jan: "January", Feb: "February", Mar: "March", Apr: "April", May: "May", Jun: "June", Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December" };

  function paintSay() {
    const now = Date.now(), next = releases().find((r) => Date.parse(r.at) > now);
    const again = !S.macro && S.bad && !S.pending ? h("button", { type: "button", class: "ui-more", id: "mcRetry", onclick: retry }, "Retry") : null;
    B.say("mc", sentence(), again || (next ? [h("span", null, "Next"), h("b", null, next.name), h("span", null, F.day(next.day) + " " + F.time(next.at))] : null), !!again);
    $("mcMeta").textContent = S.macro && S.macro.session ? F.day(S.macro.session) + " close" : "";
  }

  function paint() {
    S.rows = S.macro ? collect() : [];
    paintSay();
    if (S.view === "overview") { paintMonitor(); paintCurve("mcCrv", B.WIDE.matches); paintCompare(); paintReleases("mcCal"); paintEconomy("mcEco"); }
    if (S.view === "rates") { paintCurve("mcRcv", true); paintBonds(); paintEconomy("mcRec"); }
    if (S.view === "markets" || S.view === "odds") {
      if (S.extra) S.extra.paint(S.view);
      else for (const n of root.querySelectorAll("#mcV-" + S.view + " .bx-b")) blank(n);
    }
  }

  const FX_OF = { fx: "EURUSD", commod: "CL", commodities: "CL", crypto: "BTC", futures: "ES" };
  const tabs = B.views(root, {
    alias: { fx: "markets", commod: "markets", commodities: "markets", crypto: "markets", futures: "markets", season: "odds", seasonality: "odds" },
    show(to, asked, user) {
      S.view = to;
      if (FX_OF[asked]) S.pick = FX_OF[asked];
      if (to === "markets" || to === "odds") U.defer("macro-views", { when: "now" });
      paint();
      if (user) { loadLive(needed()); status.textContent = root.querySelector('[role="tab"][aria-selected="true"]').textContent; }
    },
  });
  function open(k) { S.pick = k; tabs.set("i", k); tabs.go("markets", true); if (S.extra && S.extra.focus) S.extra.focus(); }

  function needed() {
    if (S.view === "overview") return ["board"];
    if (S.view !== "markets") return [];
    const r = S.rows.find((x) => x.k === S.pick);
    return ["board", "futures"].concat(r && r.g === "fx" ? ["fx"] : r && r.g === "coin" ? ["crypto"] : []);
  }

  async function loadMacro() {
    S.pending = true;
    S.bad = false;
    const [m, e] = await Promise.all([B.json("/api/flows/macro"), S.events ? null : B.json("/api/flows/events")]);
    S.macro = m.body && m.body.v === 1 ? m.body : null;
    S.bad = !m.body || m.body.status === "unreadable";
    if (e) S.events = e.body && e.body.status !== "pending" ? e.body : null;
    S.pending = false;
    paint();
    status.textContent = S.macro ? "Macro board loaded." : lack();
    if (S.refocus) { S.refocus = false; const to = $("mcRetry"); if (to) to.focus(); else { status.tabIndex = -1; status.focus(); } }
  }
  function retry() { if (S.pending) return; S.refocus = true; boot(); }

  async function loadLive(parts) {
    if (!S.liveOn || document.hidden || !S.macro) return;
    for (const part of parts) {
      const r = await B.json("/api/flows/macro/now" + (part === "fx" ? "?part=fx&pair=" + encodeURIComponent(S.pick) : "?part=" + part));
      if (!r.body) continue;
      if (part === "fx") S.live.fx[r.body.pair || S.pick] = r.body; else S.live[part] = r.body;
    }
    S.liveAt = Date.now();
    paint();
  }

  function schedule() {
    clearInterval(S.timer);
    if (S.liveOn) S.timer = setInterval(() => { if (!document.hidden) loadLive(needed()); }, LIVE_EVERY_MS);
  }
  const boot = () => loadMacro().then(() => loadLive(needed())).then(schedule);

  document.addEventListener("visibilitychange", () => { if (!document.hidden && S.liveOn && Date.now() - S.liveAt >= LIVE_EVERY_MS) loadLive(needed()); });
  B.WIDE.addEventListener("change", paint);
  B.PHONE.addEventListener("change", paint);

  window.FlowsUI = Object.freeze({ ...window.FlowsUI, macro: Object.freeze({
    state: () => S, kit: Object.freeze({ GROUPS, SAID, COL, num, px, bp, contract, closes, datesOf, back, withheld, lack, blank, grouped, said, releases, dated, whenCols, moveSaid, economy, priceSaid, needed, loadLive, tabs, MONTHS }),
    attach(extra) { S.extra = extra; if (S.view === "markets" || S.view === "odds") paint(); },
  }) });

  const asked = tabs.param("i");
  if (asked && SAID[asked]) S.pick = asked;
  tabs.start();
  boot();
})();
