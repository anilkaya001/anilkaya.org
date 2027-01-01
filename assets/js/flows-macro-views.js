(() => {
  "use strict";

  const U = window.FlowsUI, M = U && U.macro, B = U && U.bench;
  if (!M || !B || !M.kit) return;
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { cell, put } = T, { $, known } = B, { beam, point, f1, clamp } = L, K = M.kit;
  const S = M.state(), MID = " \u00b7 ";
  const LONG = Object.freeze({ Jan: "January", Feb: "February", Mar: "March", Apr: "April", May: "May", Jun: "June", Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December" });
  const monthName = (n) => (known(n) && n >= 1 && n <= 12 ? LONG[F.day("2026-" + String(n).padStart(2, "0") + "-01").slice(0, 3)] : "This month");

  let list = null, span = "days", spanSeg = null;
  function paintList() {
    const host = $("mcInsB");
    B.present(host);
    if (!list) {
      list = B.whole("mcIns", "Instruments", "pick one", (at, fit) => T.table(at, {
        label: "Instruments", key: (r) => (r.band ? "=" + r.band : r.k), get fill() { return fit && !B.flow() ? [22, 34] : null; }, get scroll() { return !fit || B.flow(); }, fit, said: K.said, on: (r) => r.k === S.pick,
        pick: (r) => { if (!fit) B.shut(); S.pick = r.k; K.tabs.set("i", r.k); span = "days"; paint("markets"); K.loadLive(K.needed().filter((p) => p !== "board")); if (B.flow()) $("mcOne").scrollIntoView({ block: "start" }); },
        cols: (w, coarse) => (w < 520 && B.tall(coarse) ? [K.COL.name(112, 1), K.COL.path({ min: 84, lo: 56, w: "84px" }), K.COL.two] : w < 380 ? [K.COL.name(130, 1), K.COL.last, K.COL.day] : [K.COL.name(152, 1.2), K.COL.last, K.COL.day, K.COL.typical({ p: 3 }), K.COL.q1(1), K.COL.rug({ p: 4 }), K.COL.path({ p: 2, min: 70, w: "minmax(70px, 0.7fr)" })]),
      }), () => K.grouped(S.rows, false));
    }
    list.set(K.grouped(S.rows, host.clientWidth < 400));
    B.rest($("mcInsM"), "pick one");
  }

  function barsOf(r) {
    if (r.g === "fx") { const b = S.live.fx[r.k]; return b && b.status === "ok" && b.bars.length > 2 ? { rows: b.bars, at: b.readAt } : null; }
    if (r.k === "BTC") { const c = S.live.crypto; return c && Array.isArray(c.btc5m) && c.btc5m.length > 2 ? { rows: c.btc5m, at: c.readAt } : null; }
    return null;
  }

  function drawOne(r, bars) {
    const days = !bars, v = days ? r.sp : bars.rows.map((b) => b[1]), n = v.length, when = days ? r.dates : bars.rows.map((b) => b[0]);
    const pct = (i) => (i > 0 && known(v[i]) && v[i - 1] ? v[i] / v[i - 1] - 1 : null), show = (x) => K.px(x, r.dp);
    return (el, W, H) => {
      const ks = v.filter(known), lo = Math.min(...ks), hi = Math.max(...ks), tag = Math.max(62, 14 + 5.7 * Math.max(("high " + show(hi)).length, ("low " + show(lo)).length)), x1 = W - tag, low = days && r.typ ? clamp(H * 0.26, 56, 150) : 0, foot = 16, base = H - low - foot;
      const X = (i) => i / (n - 1) * (x1 - 4), Y = (q) => 14 + (hi - q) / ((hi - lo) || 1) * (base - 30), svg = L.svgIn(el, W, H, ""), g = s("g", null, svg);
      if (days) B.months(g, when, X, H - low, x1);
      else { let held = ""; when.forEach((t, i) => { const hh = F.time(t, false).slice(0, 2); if (held && hh !== held && +hh % 3 === 0) { const x = Math.round(X(i)) + 0.5; s("path", { class: "lx-hair", d: `M${x} 0V${base + 12}` }, g); s("text", { class: "lx-tx-3", x: x + 5, y: base + 10, text: hh + ":00" }, g); } held = hh; }); }
      const place = v.map((q, i) => (known(q) ? [X(i), Y(q)] : null)), P = place.filter(Boolean), e = P[P.length - 1], T1 = B.ticks(lo, hi, Math.max(2, Math.floor(base / 80)));
      for (const q of T1.at) { const y = Math.round(Y(q)) + 0.5; s("path", { class: "lx-hair", d: `M0 ${y}H${f1(x1)}` }, g); B.scale(g, y, K.px(q, T1.by >= 1 ? 0 : r.dp), P, base); }
      for (const [q, name] of [[hi, "high"], [lo, "low"]]) if (Math.abs(Y(q) - e[1]) > 13) { s("path", { class: "lx-ref", d: `M${f1(X(v.indexOf(q)))} ${f1(Y(q))}H${f1(x1)}` }, g); s("text", { class: "lx-tx-3", x: x1 + 6, y: f1(Y(q) + 4), text: name + " " + show(q) }, g); }
      B.trace(g, place, { tone: "white", w: 1.7, k: 0.75, base, under: L.fade(svg, "white", 0.13, 0, L.nextId("o")) });
      point(g, e[0], e[1], { tone: "white", r: 2.6 });
      s("text", { class: "bx-n1", x: x1 + 6, y: f1(e[1] + 4), text: show(B.lastOf(v)) }, g);
      let bar = null;
      if (low) {
        const top = H - low + 4, z = v.map((q, i) => { const c = pct(i); return c === null ? null : c / r.typ; }), most = Math.max(1.6, ...z.filter(known).map(Math.abs)), mid = top + 14 + (low - 22) / 2, half = (low - 22) / 2;
        bar = (q) => mid - q / most * half;
        s("rect", { class: "lx-rule-b", x: 0, y: f1(bar(1)), width: f1(x1), height: f1(bar(-1) - bar(1)), "fill-opacity": 0.5 }, g);
        s("text", { class: "lx-tx-3", x: 0, y: top + 6, text: "Daily moves; the band is today\u2019s typical day, \u00b1" + F.pct(r.typ, 2) }, g);
        z.forEach((q, i) => {
          if (q === null) return;
          const on = i === n - 1, x = Math.round(X(i)) + 0.5, w = Math.max(1, Math.min(6, (x1 / n) * 0.55));
          beam(g, `M${x} ${f1(mid)}V${f1(bar(q))}`, { tone: L.toneOf(q), w: on ? w + 0.6 : w, k: on ? 1 : 0, cap: "butt", a: on ? null : 0.62 });
        });
        s("text", { class: "lx-tx-" + (r.day > 0 ? "up" : r.day < 0 ? "down" : "3"), x: x1 + 6, y: f1(clamp(bar(z[n - 1] || 0) + 4, top + 16, H - 4)), text: known(r.z) ? F.px(Math.abs(r.z), 1) + "\u00d7" : "" }, g);
      }
      const cross = s("g", { "aria-hidden": "true" }, svg);
      el.bxAt = {
        keys: when, n, X, near: (x) => Math.round(x / Math.max(1e-6, X(1) - X(0))),
        at(i) {
          cross.replaceChildren();
          if (i === null) { B.read($("mcOneM"), null); return null; }
          const x = Math.round(X(i)) + 0.5, c = pct(i), text = (days ? F.day(when[i]) : F.time(when[i])) + "  " + show(v[i]) + (c === null ? "" : "  " + F.pct(c, 2, true));
          s("path", { class: "lx-rule-r", d: `M${x} 0V${H - (low ? 0 : foot)}` }, cross);
          if (known(v[i])) point(cross, X(i), Y(v[i]), { tone: "white", r: 2.8 });
          B.read($("mcOneM"), text);
          return text;
        },
      };
    };
  }

  let one = null;
  function paintOne() {
    const host = $("mcOneB"), r = S.rows.find((x) => x.k === S.pick) || S.rows.find((x) => !x.none);
    if (!r) return B.absent(host, "No series was read tonight.");
    $("mcOneT").textContent = r.name + (r.g === "eq" || r.g === "bond" || r.g === "cmd" ? " futures" : "");
    B.rest($("mcOneM"), [r.k, r.sub, r.at ? "read " + F.time(r.at) : r.d ? "close of " + F.day(r.d) : ""].filter(Boolean).join(MID));
    B.present(host);
    if (r.none) { one = null; return B.absent(host, r.none); }
    if (!one) {
      const lead = h("div", { class: "bx-one-l" }), plot = h("div", { class: "lx-plot bx-fill" });
      host.replaceChildren(lead, plot);
      one = { lead, plot };
      B.scrub(plot, { label: "Closes and daily moves", keys: () => (plot.bxAt ? plot.bxAt.keys : []), count: () => (plot.bxAt ? plot.bxAt.n : 0), near: (x) => (plot.bxAt ? plot.bxAt.near(x) : null), at: (i) => (plot.bxAt ? plot.bxAt.at(i) : null) });
    }
    const bars = barsOf(r), live = bars && span === "today";
    if (spanSeg) { spanSeg.remove(); spanSeg = null; }
    if (bars) { spanSeg = U.segmented("Span", [{ label: "63 sessions" }, { label: "Today" }], (i) => { span = i ? "today" : "days"; paintOne(); }, live ? 1 : 0); $("mcOne").querySelector(".ui-mod-h").append(spanSeg); }
    const ks = r.sp.filter(known), lo = Math.min(...ks), hi = Math.max(...ks), pos = hi > lo ? (r.last - lo) / (hi - lo) : null;
    const facts = h("div"), rug = h("div", { class: "lx-plot" });
    one.lead.replaceChildren(
      h("p", { class: "bx-big" }, L.fig(r.px, { size: "l", split: true }), h("span", { class: "bx-chg", "data-tone": L.toneOf(r.day) }, known(r.day) ? F.pct(r.day, 2, true) : U.DASH), h("span", { class: "lx-meta" }, r.g === "coin" && r.at ? "24 hours" : "on the day")),
      facts, h("div", { class: "bx-place" }, h("p", { class: "bx-sub" }, h("b", null, "Its 63 closes"), h("span", { class: "lx-meta" }, pos === null ? "" : F.pct(L.shareBelow(ks, r.last), 0) + " at or below")), rug));
    L.facts(facts, [
      { k: "Typical day", v: r.typ ? "\u00b1" + F.pct(r.typ, 2) : null, why: "One standard day of the last 21 sessions" }, { k: "Today against it", v: known(r.z) ? F.px(Math.abs(r.z), 1) + "\u00d7" : null },
      { k: "21 sessions", v: known(r.m1) ? F.pct(r.m1, 1, true) : null, tone: L.toneOf(r.m1) }, { k: "63 sessions", v: known(r.q1) ? F.pct(r.q1, 1, true) : null, tone: L.toneOf(r.q1) },
      { k: "Below its high", v: hi > 0 ? F.pct(1 - r.last / hi, 1) : null, why: "Below the highest of its 63 closes" }, { k: "Volatility", v: known(r.rv) ? F.pct(r.rv, 1) : null, why: "Realised, 21 sessions, a year" },
      known(r.volume) ? { k: "Contracts traded", v: F.num(r.volume), why: "Volume of this contract on the day" } : null,
    ].filter(Boolean));
    facts.classList.add("bx-facts");
    L.rule(rug, { lo, hi, v: r.last, rug: ks, rugTall: 14, tall: 20, tone: "white", k: 0.9, ends: [K.px(lo, r.dp), K.px(hi, r.dp)], label: "Today among 63 closes" });
    one.plot.setAttribute("aria-label", r.name + ", " + r.px + (known(r.day) ? ", " + F.pct(r.day, 2, true) : "") + ". Arrow keys read each " + (live ? "bar." : "session."));
    L.stage(one.plot, drawOne(r, live ? bars : null));
  }

  const GOODS = [["wti", "Crude, WTI"], ["brent", "Crude, Brent"], ["natural-gas", "Natural gas"], ["copper", "Copper"], ["aluminum", "Aluminum"], ["wheat", "Wheat"], ["corn", "Corn"], ["cotton", "Cotton"], ["sugar", "Sugar"], ["coffee", "Coffee"], ["all-commodities", "All commodities"]];
  let goods = null, goodsRows = [];
  function paintGoods() {
    const host = $("mcGdsB"), C = (S.macro && S.macro.commodities) || {};
    const rows = GOODS.map(([k, name]) => {
      const x = C[k];
      if (!x || x.status !== "ok" || !Array.isArray(x.last)) return { k, name, none: K.withheld(x), sp: [], daily: false };
      const sp = K.closes(x), daily = x.interval === "daily";
      return { k, name, daily, sp, px: K.px(x.last[1], x.last[1] >= 1000 ? 0 : 2), ch: known(x.chg1) ? x.chg1 : K.num(x.chgPrev), yr: daily ? K.back(sp, sp.length - 1) : K.back(sp, 12), d: x.last[0], unit: x.unit || "" };
    });
    const day = rows.filter((r) => r.daily), month = rows.filter((r) => !r.daily), at = (own) => { const d = own.find((r) => r.d); return d ? d.d : null; };
    B.present(host);
    goodsRows = [...(day.length ? [{ band: "Spot, by day", note: at(day) ? F.day(at(day)) : "" }, ...day] : []), ...(month.length ? [{ band: "By month", note: at(month) ? LONG[F.day(at(month)).slice(0, 3)] : "" }, ...month] : [])];
    if (!goods) {
      goods = B.whole("mcGds", "Goods", "last price and change", (to, fit) => T.table(to, {
        label: "Goods, last price and change", key: (r) => (r.band ? "=" + r.band : r.k), get fill() { return fit && !B.flow() ? [21, 42] : null; }, get scroll() { return !fit || B.flow(); }, fit,
        cols: () => [
          { k: "t", t: "Name", l: true, min: 104, w: "minmax(104px, 1fr)", f: (n, r) => { put(n, r.name); T.why(n, r.none || (r.unit ? "In " + r.unit : null)); } },
          { k: "px", t: "Last", min: 62, f: (n, r) => { put(n, r.px); T.why(n, r.none || (r.unit ? "In " + r.unit : null)); } },
          { k: "c", t: "Change", min: 56, said: "Against the day or the month before", f: (n, r) => put(n, known(r.ch) ? F.pct(r.ch, 1, true) : null, L.toneOf(r.ch)) },
          { k: "y", t: "63d, year", min: 56, p: 3, said: "Daily series over 63 closes, monthly ones over 12 months", f: (n, r) => put(n, known(r.yr) ? F.pct(r.yr, 1, true) : null) },
          cell.rug((r) => ({ values: r.sp, why: r.none }), { k: "rg", t: "Low to high", min: 72, w: "minmax(72px, 0.8fr)", p: 2, of: "readings" }),
          cell.spark((r) => ({ values: r.sp, tone: L.toneOf(r.ch) }), { k: "sp", t: "Path", min: 60, w: "minmax(60px, 0.6fr)", p: 1 }),
        ],
      }), () => goodsRows);
    }
    goods.set(goodsRows);
    B.rest($("mcGdsM"), C.brentWti && known(C.brentWti.value) ? "Brent less WTI " + F.px(C.brentWti.value, 2) : "");
  }

  const monthAt = (label) => { const m = /^([A-Z][a-z]{2}) (\d{4})$/.exec(K.contract(label)); return m ? Number(m[2]) * 12 + Object.keys(LONG).indexOf(m[1]) : null; };
  function drawContracts(set) {
    return (el, W, H) => {
      const short = (l) => K.contract(l).replace(/^([A-Z][a-z]{2}) 20(\d{2})$/, "$1 \u2019$2"), names = new Map(set.flatMap((c) => c.pts.map((p) => [monthAt(p[1]), p[1]]))), months = [...names.keys()].sort((a, b) => a - b), from = months[0], to = months[months.length - 1];
      const rows = set.map((c) => ({ ...c, rel: c.pts.map((p) => p[2] / c.pts[0][2] - 1) })), all = rows.flatMap((c) => c.rel), lo = Math.min(0, ...all), hi = Math.max(0, ...all), deep = H > 380 ? 26 * (months.length + 1) + 12 : 0, D = H - deep, gl = 38, x1 = W - 62;
      const X = (m) => gl + 3 + (m - from) / Math.max(1, to - from) * (x1 - gl - 6), Y = (v) => 12 + (hi - v) / ((hi - lo) || 1) * (D - 66);
      const svg = L.svgIn(el, W, H, ""), g = s("g", null, svg);
      const t = B.ticks(lo, hi, D > 220 ? 5 : 2);
      for (const v of t.at) { const y = Math.round(Y(v)) + 0.5; s("path", { class: v ? "lx-hair" : "lx-ref", d: `M${gl} ${y}H${f1(x1)}` }, g); s("text", { class: "lx-tx-3", x: gl - 8, y: y + 4, "text-anchor": "end", text: v ? F.pct(v, t.by < 0.01 ? 1 : 0, true) : "0" }, g); }
      let held = -99;
      for (const m of rows[0].pts.map((p) => monthAt(p[1]))) { const x = X(m), first = m === from; if (x - (first ? 0 : 19) < held + 8) continue; held = x + (first ? 38 : 19); s("text", { class: "lx-tx-3", x: f1(x), y: D - 5, "text-anchor": m === from ? "start" : "middle", text: short(names.get(m)) }, g); }
      const ends = rows.map((c, o) => { const v = c.rel[c.rel.length - 1]; return { c, o, v, x: X(monthAt(c.pts[c.pts.length - 1][1])), y: Y(v) + (v < 0 ? 15 : 3) }; }).sort((a, b) => a.x - b.x), columns = [];
      for (const q of ends) { const last = columns[columns.length - 1]; if (last && q.x - last[0].x < 62) last.push(q); else columns.push([q]); }
      for (const q of columns.flatMap((own) => B.spread(own, 28, 13, D - 32))) {
        s("text", { class: "bx-n1", x: f1(q.x + 9), y: f1(q.y), text: F.pct(q.v, 1, true) }, g);
        s("text", { class: "lx-tx-3", x: f1(q.x + 9), y: f1(q.y + 14), text: q.c.name }, g);
      }
      for (const c of rows) {
        const P = c.pts.map((p, j) => [X(monthAt(p[1])), Y(c.rel[j])]);
        beam(g, L.smooth(P), { tone: "white", w: 1.5, k: 0.55 });
        P.forEach((p, j) => (c.pts[j][6] ? s("circle", { class: "bx-open", cx: f1(p[0]), cy: f1(p[1]), r: 2.4 }, g) : point(g, p[0], p[1], { tone: "white", r: 1.9, k: 0.5 })));
      }
      if (deep) {
        const w = (W - 74) / rows.length, line = (j) => D + 24 + j * 26, put2 = (x, y, cls, text) => s("text", { class: cls, x: f1(x), y, "text-anchor": "end", text }, g);
        s("text", { class: "lx-tx-3", x: 0, y: line(0), text: "Contract" }, g);
        months.forEach((m, j) => { s("path", { class: "lx-hair", d: `M0 ${Math.round(line(j) + 8) + 0.5}H${W}` }, g); s("text", { class: "bx-n2", x: 0, y: line(j + 1), text: short(names.get(m)) }, g); });
        rows.forEach((c, i) => {
          const xr = 74 + (i + 1) * w, xp = xr - Math.min(64, w * 0.36);
          put2(xp, line(0), "lx-tx-2", c.name);
          put2(xr, line(0), "lx-tx-3", "open");
          for (const p of c.pts) { const y = line(months.indexOf(monthAt(p[1])) + 1); put2(xp, y, "bx-n1", K.px(p[2], 2)); put2(xr, y, "bx-n2", known(p[5]) ? F.num(p[5]) : U.DASH); }
        });
      }
      const cross = s("g", { "aria-hidden": "true" }, svg);
      el.setAttribute("aria-label", "Futures prices against the first contract. " + rows.map((c) => c.name + ": " + c.pts.map((p) => K.contract(p[1]) + " " + K.px(p[2], 2)).join(", ")).join(". ") + ". Arrow keys read each contract month.");
      el.bxAt = {
        keys: months, n: months.length, near: (x) => months.reduce((a, m, i) => (Math.abs(X(m) - x) < Math.abs(X(months[a]) - x) ? i : a), 0),
        at(i) {
          cross.replaceChildren();
          if (i === null) { B.read($("mcCtrM"), null); return null; }
          const m = months[i], x = Math.round(X(m)) + 0.5, got = rows.map((c) => ({ c, p: c.pts.find((p) => monthAt(p[1]) === m) })).filter((q) => q.p), text = short(names.get(m)) + "  " + got.map((q) => q.c.name + " " + K.px(q.p[2], 2)).join("  ");
          s("path", { class: "lx-rule-r", d: `M${x} 0V${D - 18}` }, cross);
          for (const q of got) point(cross, X(m), Y(q.p[2] / q.c.pts[0][2] - 1), { tone: "white", r: 2.8 });
          B.read($("mcCtrM"), text);
          return text;
        },
      };
    };
  }
  function paintContracts() {
    const host = $("mcCtrB"), C = (S.macro && S.macro.futures && S.macro.futures.curves) || {};
    const set = [["ES", "S&P 500"], ["CL", "Crude oil"], ["ZN", "10-year"]].map(([k, name]) => ({ k, name, x: C[k] })).filter((c) => c.x && c.x.status === "ok" && Array.isArray(c.x.points)).map((c) => ({ ...c, pts: c.x.points.filter((p) => p[2] > 0 && monthAt(p[1]) !== null) })).filter((c) => c.pts.length > 1);
    if (!set.length) return B.absent(host, "Withheld: too few contracts were read.");
    B.present(host);
    let plot = host.querySelector(".lx-plot");
    if (!plot) {
      host.append(plot = h("div", { class: "lx-plot bx-fill" }));
      B.scrub(plot, { label: "Contract months", keys: () => (plot.bxAt ? plot.bxAt.keys : []), count: () => (plot.bxAt ? plot.bxAt.n : 0), near: (x) => (plot.bxAt ? plot.bxAt.near(x) : null), at: (i) => (plot.bxAt ? plot.bxAt.at(i) : null) });
    }
    L.stage(plot, drawContracts(set));
    const days = [...new Set(set.flatMap((c) => c.pts.map((p) => p[3])).filter(Boolean))].sort();
    B.rest($("mcCtrM"), "settled " + [...new Set([days[0], days[days.length - 1]])].map((d) => F.day(d)).join(" to ") + (B.roomy() || B.flow() ? MID + "against the first" : ""));
  }

  let prints = null;
  const NAMES = { ES: "S&P 500", NQ: "Nasdaq-100", RTY: "Russell 2000", YM: "Dow", ZT: "2-year note", ZN: "10-year note", ZB: "Long bond", CL: "Crude oil", NG: "Natural gas", GC: "Gold", SI: "Silver", HG: "Copper", "6E": "Euro", "6J": "Yen" };
  function printRows() {
    const live = S.live.futures && S.live.futures.byProduct && Object.keys(S.live.futures.byProduct).length ? S.live.futures : null, lg = live || (S.macro && S.macro.futures && S.macro.futures.large);
    if (!lg || !lg.byProduct) return { rows: [], lg: null };
    const rows = Object.entries(lg.byProduct).map(([k, b]) => { const side = b.buy[1] + b.sell[1]; return { k, name: NAMES[k] || k, n: b.buy[0] + b.sell[0] + b.none[0] + b.crossed[0], size: side + b.none[1] + b.crossed[1], bought: side ? b.buy[1] / side : null, none: side + b.none[1] ? b.none[1] / (side + b.none[1]) : 0, sides: b }; }).sort((a, b) => b.size - a.size);
    return { rows, lg };
  }
  const printCols = () => [
    { k: "t", t: "Contract", l: true, min: 100, w: "minmax(100px, 1fr)", f: K.nameCell },
    { k: "n", t: "Prints", min: 40, p: 1, f: (n, r) => put(n, F.int(r.n)) },
    { k: "c", t: "Contracts", min: 58, f: (n, r) => put(n, F.num(r.size)) },
    cell.share((r) => ({ v: r.bought, mark: 0.5, text: known(r.bought) ? F.pct(r.bought, 0) : null, why: "No side is stated", said: F.int(r.sides.buy[1]) + " bought, " + F.int(r.sides.sell[1]) + " sold, " + F.int(r.sides.none[1]) + " with no side" }), { k: "b", t: "Bought", min: 96, lo: 76, w: "minmax(96px, 1fr)", said: "Share of the contracts whose side is stated; the tick is half" }),
  ];
  const TICKS = Object.freeze({ YM: 0, ZB: 3, ZN: 3, ZT: 3, NG: 3, SI: 3, HG: 4, "6E": 4, "6J": 6 });
  function printSheet() {
    const { rows, lg } = printRows();
    B.sheet("Large futures prints", lg && lg.window ? B.span(lg.window[0], lg.window[1]) : "", (body) => {
      const t = T.table(body, { label: "Large futures prints by contract", key: (r) => r.k, scroll: true, cols: printCols });
      t.set(rows);
      const top = Array.isArray(lg.top) ? lg.top : [];
      if (top.length) body.append(h("p", { class: "bx-sub bx-gap" }, h("b", null, "The largest single prints")), h("table", { class: "bx-t" }, h("thead", null, h("tr", null, ["Contract", "Time, TRT", "Side", "Contracts", "Price"].map((t2) => h("th", { scope: "col" }, t2)))), h("tbody", null, top.map((p) => h("tr", null, h("th", { scope: "row" }, String(p[1])), h("td", null, F.day(F.trtDay(p[0])) + " " + F.time(p[0], false)), h("td", { "data-tone": p[3] === "buy" ? "up" : p[3] === "sell" ? "down" : null }, p[3] === "buy" ? "bought" : p[3] === "sell" ? "sold" : U.DASH), h("td", null, F.int(p[4])), h("td", null, K.px(p[5], TICKS[p[1]] ?? 2)))))));
    });
  }
  function paintPrints() {
    const host = $("mcPrnB"), { rows, lg } = printRows();
    if (!rows.length) return B.absent(host, K.withheld({ why: "empty" }));
    B.present(host);
    if (!prints) {
      const all = B.more("", printSheet, "All large futures prints");
      $("mcPrn").querySelector(".ui-mod-h").append(all);
      prints = T.table(host, { label: "Large futures prints by contract", key: (r) => r.k, get scroll() { return B.flow(); }, get fill() { return B.flow() ? null : [24, 32]; }, cols: printCols, fit: (shown, n) => { all.textContent = shown < n ? "+" + (n - shown) + " more" : "All"; } });
    }
    prints.set(rows);
    B.rest($("mcPrnM"), lg.window ? [...new Set(lg.window.map((t) => F.day(F.trtDay(t))))].slice(B.roomy() || B.flow() ? 0 : -1).join(" to ") : "");
  }

  function interval(get, o) {
    const min = o.min || 120;
    return {
      min, w: `minmax(${min}px, 1fr)`, ...o,
      f(n, r, c) {
        const d = get(r), off = !d || !known(d.lo), y = Math.round(c.h / 2) + 0.5, X = (v) => 1 + clamp(v, 0, 1) * (c.w - 2);
        T.why(n, off ? "Fewer than 8 years: no share is shown" : "Up in " + d.k + " of " + d.n + " years: " + F.pct(d.lo, 0) + " to " + F.pct(d.hi, 0) + " at 95%");
        T.box(n, c.w, c.h, [c.w, c.h, d && d.lo, d && d.hi, d && d.k].join("|"), (svg) => {
          s("path", { class: "lx-hair", d: `M0 ${y}H${c.w}` }, svg);
          s("path", { class: "lx-rule-r", "stroke-opacity": 0.5, d: `M${Math.round(X(0.5)) + 0.5} ${y - c.h / 2 + 2}V${y + c.h / 2 - 2}` }, svg);
          if (off) return;
          const told = !o.plain && (d.lo > 0.5 || d.hi < 0.5), at = X(d.k / d.n);
          s("path", { d: `M${f1(X(d.lo))} ${y}H${f1(X(d.hi))}M${f1(X(d.lo))} ${y - 4}v8M${f1(X(d.hi))} ${y - 4}v8`, stroke: L.hue(told ? "white" : "flat"), "stroke-width": 1.4, fill: "none" }, svg);
          point(svg, at, y, { tone: told ? (d.lo > 0.5 ? "up" : "down") : "white", r: 3, k: told ? 1 : 0 });
        });
      },
    };
  }
  const FUND = Object.freeze({ SPY: "S&P 500", QQQ: "Nasdaq-100", IWM: "Russell 2000", DIA: "Dow", XLK: "Technology", XLC: "Communication", XLY: "Cyclical", XLP: "Staples", XLV: "Health care", XLF: "Financials", XLI: "Industrials", XLE: "Energy", XLB: "Materials", XLU: "Utilities", XLRE: "Real estate" });
  let season = null, seasonRows = [];
  function paintSeason() {
    const host = $("mcSeaB"), q = S.macro && S.macro.seasonality, a = q && q.funds ? q.funds.this || [] : [], b = q && q.funds ? q.funds.next || [] : [];
    if (!a.length) return B.absent(host, K.withheld(q));
    B.present(host);
    const of = (r) => (r && known(r[2]) ? { n: r[1], k: r[2], lo: r[3], hi: r[4], mean: r[5], ml: r[6], mh: r[7] } : null), next = new Map(b.map((r) => [r[0], r]));
    const rows = a.map((r) => ({ t: r[0], name: FUND[r[0]], n: r[1], a: of(r), b: of(next.get(r[0])) })).sort((x, y) => ((y.a ? y.a.k / y.a.n : -1) - (x.a ? x.a.k / x.a.n : -1)) || (x.t < y.t ? -1 : 1));
    const one = monthName(q.month), two = monthName(q.next), mean = (d) => (d && known(d.mean) ? F.pct(d.mean, 1, true) : null), range = (d) => (d && known(d.ml) ? "Between " + F.pct(d.ml, 1, true) + " and " + F.pct(d.mh, 1, true) + " at 95%" : null);
    seasonTop = Math.max(0.01, ...rows.flatMap((r) => [r.a, r.b]).filter((d) => d && known(d.ml)).flatMap((d) => [Math.abs(d.ml), Math.abs(d.mh)]));
    const wide = B.WIDE.matches, axis = "\u2212" + F.pct(seasonTop, 0) + ", 0, +" + F.pct(seasonTop, 0);
    seasonRows = rows;
    const basis = B.flow() ? "past years, 95% interval" : "first open to last close, past years, 95% interval";
    if (!season) {
      const plot = h("div", { class: "lx-plot mc-luck", role: "img" }), list = h("div", { class: "bx-grow" });
      host.append(plot, list);
      season = { plot, t: B.whole("mcSea", "Seasonality", "first open to last close, past years, 95% interval", (at, fit) => T.table(at, {
      label: "Share of past years in which each fund rose in the month", key: (r) => r.t, href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t), get fill() { return fit && !B.flow() ? [26, 46] : null; }, get scroll() { return !fit || B.flow(); }, fit,
      said: (r) => r.t + (r.a ? ": up in " + r.a.k + " of " + r.a.n + " years in " + one : ": too few years"),
      cols: () => (B.flow() ? [{ ...B.under({ min: 114, kept: true }), lo: 98, w: "114px" }, interval((r) => r.a, { k: "a", t: one + ", 0 to 100%", min: 96, lo: 76 }), { k: "ak", t: "Up", min: 54, f: (n, r) => put(n, r.a ? r.a.k + " of " + r.a.n : null) }]
        : [B.kept(cell.name({ min: 150, fr: 0.5 })), interval((r) => r.a, { k: "a", t: one + ": 0%, coin flip, 100%" }), { k: "ak", t: "Up", min: 54, f: (n, r) => put(n, r.a ? r.a.k + " of " + r.a.n : null) }, wide ? averages((r) => r.a, { k: "aa", t: one + ", average return: " + axis }) : null, { k: "am", t: "Average", min: 52, p: 1, f: (n, r) => { put(n, mean(r.a)); T.why(n, range(r.a)); } },
          interval((r) => r.b, { k: "b", t: two + ": 0%, coin flip, 100%", p: 1 }), { k: "bk", t: "Up", min: 54, p: 1, f: (n, r) => put(n, r.b ? r.b.k + " of " + r.b.n : null) }, wide ? averages((r) => r.b, { k: "ba", t: two + ", average return: " + axis, p: 1 }) : null, { k: "bm", t: "Average", min: 52, p: 1, f: (n, r) => { put(n, mean(r.b)); T.why(n, range(r.b)); } }]),
    }), () => seasonRows, list) };
    }
    const piles = [[one, (r) => r.a], [two, (r) => r.b]].slice(0, B.flow() ? 1 : 2).map(([month, get]) => ({ month, own: rows.filter((r) => get(r)).map((r) => ({ t: r.t, ...get(r) })) })).filter((p) => p.own.length > 2);
    season.plot.hidden = !piles.length;
    if (piles.length) {
      season.plot.setAttribute("aria-label", piles.map((p) => p.month + ", years up: " + p.own.map((r) => r.t + " " + r.k + " of " + r.n).join(", ")).join(". ") + ".");
      L.stage(season.plot, drawLuck(piles));
    }
    season.t.set(rows);
    B.rest($("mcSeaM"), basis);
  }

  const mode = (v) => v.slice().sort((a, b) => v.filter((x) => x === b).length - v.filter((x) => x === a).length || b - a)[0];
  function drawLuck(all) {
    const gap = 32, room = (t) => t.length * 7.3;
    const pile = (p, w) => {
      const n = mode(p.own.map((r) => r.n)), at = (r) => Math.round(r.k / r.n * n), half = Math.max(...p.own.map((r) => Math.abs(at(r) - n / 2))) + (w < 360 ? 1.6 : 3), step = w / 2 / half, apart = Math.max(1, Math.ceil(23 / step)), held = [];
      const put = p.own.slice().sort((a, b) => at(a) - at(b) || (a.t < b.t ? 1 : -1)).map((r) => { const k = at(r); let up = 0; while (held[up] && held[up].some((q) => Math.abs(q.k - k) * step < (room(q.t) + room(r.t)) / 2 + 1)) up++; (held[up] = held[up] || []).push({ k, t: r.t }); return { r, k, up }; });
      return { p, n, half, apart, put, tall: held.length };
    };
    return (el, W, H) => {
      const most = H > 150 ? 15 : 13, lay = (list) => { const w = (W - gap * (list.length - 1)) / list.length; return { w, set: list.map((p) => pile(p, w)) }; }, two = lay(all), { w, set } = two.set.some((q) => q.tall * most > H - 34) ? lay(all.slice(0, 1)) : two;
      const svg = L.svgIn(el, W, H, ""), line = Math.min(most, (H - 34) / Math.max(...set.map((q) => q.tall))), base = Math.round(H - 18) + 0.5;
      set.forEach(({ p, n, half, apart, put }, i) => {
        const g = s("g", null, svg), mid = i * (w + gap) + w / 2, X = (k) => mid + (k - n / 2) / half * (w / 2);
        const due = (k) => p.own.reduce((a, r) => a + Math.exp(-((k / n - 0.5) ** 2) * 2 * r.n) * Math.sqrt(2 * r.n / Math.PI), 0) / n, hill = Array.from({ length: 49 }, (_, j) => { const k = n / 2 + (j / 24 - 1) * half; return [X(k), base - due(k) * apart * line]; });
        s("path", { d: L.smooth(hill) + `L${f1(hill[48][0])} ${base}L${f1(hill[0][0])} ${base}Z`, fill: L.fade(svg, "white", 0.42, 0.04, L.nextId("lk")) }, g);
        beam(g, L.smooth(hill), { tone: "white", w: 1, k: 0, a: 0.34 });
        s("path", { class: "lx-rule-l", d: `M${f1(mid - w / 2)} ${base}H${f1(mid + w / 2)}` }, g);
        s("path", { class: "lx-ref", d: `M${Math.round(mid) + 0.5} 16V${base}` }, g);
        s("text", { class: "lx-tx-1", x: f1(mid - w / 2), y: 10, text: p.month }, g);
        if (!i) s("text", { class: "lx-tx-3", x: f1(mid + w / 2), y: 10, "text-anchor": "end", text: w < 360 ? "light: what coins give" : "the light is what fair coins would give" }, g);
        for (const q of [0.25, 0.5, 0.75]) { const x = X(q * n); if (Math.abs(x - mid) < w / 2 - 14) s("text", { class: "lx-tx-3", x: f1(x), y: H - 3, "text-anchor": "middle", text: q === 0.5 ? "half the years" : F.pct(q, 0) }, g); }
        for (const { r, k, up } of put) {
          const told = r.lo > 0.5 || r.hi < 0.5;
          s("text", { class: told ? "bx-n1" : "lx-tx-1", "data-tone": told ? (r.lo > 0.5 ? "up" : "down") : null, x: f1(X(k)), y: f1(base - 5 - up * line), "text-anchor": "middle", text: r.t }, g);
        }
      });
    };
  }

  function averages(get, o) {
    return {
      min: 120, w: "minmax(120px, 0.8fr)", ...o,
      f(n, r, c) {
        const d = get(r), off = !d || !known(d.ml), top = seasonTop, y = Math.round(c.h / 2) + 0.5, X = (v) => 1 + (clamp(v, -top, top) + top) / (2 * top) * (c.w - 2);
        T.why(n, off ? "Fewer than 8 years: no average is shown" : "Average " + F.pct(d.mean, 1, true) + ", between " + F.pct(d.ml, 1, true) + " and " + F.pct(d.mh, 1, true) + " at 95%");
        T.box(n, c.w, c.h, [c.w, c.h, d && d.ml, d && d.mh, top].join("|"), (svg) => {
          s("path", { class: "lx-hair", d: `M0 ${y}H${c.w}` }, svg);
          s("path", { class: "lx-rule-r", "stroke-opacity": 0.5, d: `M${Math.round(X(0)) + 0.5} ${y - c.h / 2 + 2}V${y + c.h / 2 - 2}` }, svg);
          if (off) return;
          const told = d.ml > 0 || d.mh < 0;
          s("path", { d: `M${f1(X(d.ml))} ${y}H${f1(X(d.mh))}M${f1(X(d.ml))} ${y - 4}v8M${f1(X(d.mh))} ${y - 4}v8`, stroke: L.hue(told ? "white" : "flat"), "stroke-width": 1.4, fill: "none" }, svg);
          point(svg, X(d.mean), y, { tone: told ? L.toneOf(d.ml) : "white", r: 3, k: told ? 1 : 0 });
        });
      },
    };
  }
  let seasonTop = 0.05;
  let odds = null, markets = null;
  function paintOdds() {
    const host = $("mcOddB"), rows = K.dated(K.releases()), O = (S.macro && S.macro.odds) || {}, open = (Array.isArray(O.unmatched) ? O.unmatched : []).filter((x) => known(x.price)), none = rows.length && !rows.some((r) => r.market);
    B.present(host);
    if (!odds) {
      odds = h("div", { class: "bx-list" });
      markets = h("div", { class: "bx-odds" });
      host.append(odds, markets);
      odds.bxT = T.table(odds, { label: "Scheduled releases and their market prices", key: (r) => r.key, scroll: true, cols: (w) => K.whenCols(K.releases(), w) });
    }
    odds.bxT.set(rows);
    const matched = rows.filter((r) => r.market).map((r) => ({ ...r.market, of: r.name })), all = matched.concat(open.map((x) => ({ ...x, of: null })));
    markets.replaceChildren(
      h("p", { class: "bx-sub" }, h("b", null, "Prediction markets"), h("span", { class: "lx-meta" }, none ? "none matches a release above" : "a price, not a forecast")),
      ...(all.length ? all.slice(0, 6).map((x) => {
        const bar = h("div", { class: "lx-plot" }), said = [x.outcome, x.resolves ? "settles " + F.day(F.trtDay(x.resolves)) : null, x.thin ? "thin market" : null, x.resolved ? "resolved" : null].filter(Boolean).join(MID);
        const node = h("div", { class: "bx-market", "data-thin": x.thin ? "1" : null }, h("p", null, h("b", { title: x.question }, x.question), h("span", { class: "lx-meta" }, said)), bar, L.fig(B.chance(x.price), { size: "s" }));
        queueMicrotask(() => L.rule(bar, { lo: 0, hi: 1, v: x.price, from: 0, tone: "white", k: x.thin ? 0 : 0.7, ticks: 20, major: 10, tall: 12, label: x.question + " " + B.chance(x.price) }));
        return node;
      }) : [h("p", { class: "bx-none" }, h("b", null, U.DASH), " No prediction market was read tonight.")]));
    B.rest($("mcOddM"), "times in TRT");
  }

  function luck(n, k) {
    let c = 1, all = 0;
    for (let i = n; i >= k; i--) { all += c; c = c * i / (n - i + 1); }
    return all / 2 ** n;
  }
  const screens = new Map();
  function paintScreen(id, slot) {
    const host = $(id + "B"), q = S.macro && S.macro.seasonality, p = q && q.performers ? q.performers[slot] : null, month = monthName(slot === "this" ? q && q.month : q && q.next);
    $(id + "T").textContent = "Names the feed picked for " + month;
    if (!p || !p.rows || !p.rows.length) return B.absent(host, K.withheld({ why: "empty" }));
    B.present(host);
    if (!screens.has(id)) {
      const list = h("div", { class: "bx-grow" }), foot = h("p", { class: "bx-foot" });
      host.append(list, foot);
      screens.set(id, { foot, t: B.whole(id, "Names the feed picked", month, (at, fit) => T.table(at, {
        label: "Names the feed picked for the month", key: (r) => r[0], href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r[0]), get scroll() { return !fit || B.flow(); }, get fill() { return fit && !B.flow() ? [24, 46] : null; }, fit, said: (r) => r[0] + ": up in " + r[3] + " of " + r[2] + " years",
        cols: (w) => [B.flow() ? { ...B.under({ min: 118 }), lo: 98, w: "118px", by: null, f: (n, r, c) => B.under().f(n, { t: r[0] }, c) } : { ...cell.name({ min: 72, fr: 0.6 }), f: (n, r) => T.cell.name({ firm: w > 420 }).f(n, { t: r[0] }) }, interval((r) => ({ n: r[2], k: r[3], lo: r[4], hi: r[5] }), { k: "a", t: "0%, coin flip, 100%", min: 96, lo: 76, plain: true }), { k: "ak", t: "Up", min: 54, f: (n, r) => put(n, r[3] + " of " + r[2]) }],
      }), () => S.macro.seasonality.performers[slot].rows, list) });
    }
    const own = screens.get(id);
    own.t.set(p.rows);
    const least = p.rows.reduce((a, r) => { const q = luck(r[2], r[3]); return !a || q > a ? q : a; }, 0);
    own.foot.textContent = "Among " + F.int(Math.ceil(p.rows.length / least)) + " names flipping coins, " + p.rows.length + " would do as well.";
    B.rest($(id + "M"), "first " + p.rows.length + " of " + p.tested);
  }

  function paint(view) {
    if (!S.macro) { for (const n of document.querySelectorAll("#mcV-" + view + " .bx-b")) K.blank(n); return; }
    if (view === "markets") { paintList(); paintOne(); paintGoods(); paintContracts(); paintPrints(); }
    else { paintSeason(); paintOdds(); paintScreen("mcScr", "this"); paintScreen("mcNxt", "next"); }
  }

  M.attach({ paint, focus() { const go = document.querySelector("#mcInsB .lx-tr[data-on] .lx-go"); if (go) go.focus({ preventScroll: true }); } });
})();
