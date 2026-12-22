(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.chart || UI.tickerVol) return;

  const C = UI.chart;
  const tickerVol = (kit) => {
    const { $, DASH, F, MINUS, OK, RAMP_OPACITY, SEP, ST, STATE, T, breaksOf, cap, clamp, cssVar, curveOf, dashKey, day, engineOf, fadeG, freshNote, fx, h, heightFor, info, isoOk, ivRankOf, keyOf, leadOf, legend, metric, mets, mod, num, okOf, panelSt, reasonOf, richnessBand, s, sgn, stOf, tone, viewer, volPts, vwSt, xSt } = kit;
    const pts1 = (v) => (num(v) === null ? DASH : F.pts(v));
    const TENOR_TICKS = [[7, "1w"], [30, "1m"], [91, "3m"], [182, "6m"], [365, "1y"], [730, "2y"]];

    function coneChart(host, card, cone, rv) {
      const T = (cone.tenors || []).filter((t) => num(t.days) !== null && num(t.iv) !== null);
      const rvBy = new Map((rv && rv.status === "ok" ? rv.cone || [] : []).filter((r) => num(r.ivDays) !== null).map((r) => [r.ivDays, r]));
      const nn = (a) => a.filter((v) => num(v) !== null);
      const core = nn(T.flatMap((t) => [t.q1, t.q3, t.iv]).concat([...rvBy.values()].flatMap((r) => [r.p10, r.p90, r.now])));
      const c0 = Math.min(...core), c1 = Math.max(...core), r = Math.max(c1 - c0, 0.02) / 2;
      const lo = Math.max(Math.min(c0, ...nn(T.map((t) => t.min))), c0 - r), hi = Math.min(Math.max(c1, ...nn(T.map((t) => t.max))), c1 + r);
      const pad = (hi - lo) * 0.08 || 0.01, y0 = Math.max(0, lo - pad), y1 = hi + pad;
      return C.mount(host, (el, w, animate) => {
        const H = heightFor([280, 300, 320], w);
        const top = 16, bot = 24, left = 36, right = 12;
        const sx = (d) => Math.sqrt(d);
        const x = C.lin(sx(T[0].days), sx(T[T.length - 1].days), left + 10, w - right - 10);
        const y = C.lin(y0, y1, H - bot, top);
        const yc = (v) => y(clamp(v, y0, y1));
        const svg = C.svgRoot(el, w, H, animate, card.ticker + " implied volatility against its own year, by tenor, with the realized cone behind");
        for (const t of C.niceTicks(y0, y1, 3)) s("text", { x: 0, y: y(t) + 4, text: Math.round(t * 100) + "%" }, svg);
        s("line", { x1: left, x2: w - right, y1: H - bot, y2: H - bot, class: "base" }, svg);
        const rvPts = T.map((t) => [t, rvBy.get(t.days)]).filter(([, r]) => r && num(r.p10) !== null && num(r.p90) !== null);
        if (rvPts.length > 1) {
          const up = rvPts.map(([t, r]) => [x(sx(t.days)), y(r.p90)]), dn = rvPts.map(([t, r]) => [x(sx(t.days)), y(r.p10)]);
          s("path", { d: C.pathOf(up) + dn.slice().reverse().map((p) => "L" + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("") + "Z", fill: cssVar("--s-gray"), "fill-opacity": 0.14, class: "fade" }, svg);
          const nowPts = rvPts.filter(([, r]) => num(r.now) !== null).map(([t, r]) => [x(sx(t.days)), y(r.now)]);
          if (nowPts.length > 1) s("path", { d: C.monoPath(nowPts), class: "ln draw", stroke: cssVar("--s-gray"), "stroke-dasharray": null, pathLength: 1, style: { "--delay": "200ms" } }, svg);
        }
        const accent = cssVar("--accent");
        T.forEach((t, i) => {
          const cx = x(sx(t.days));
          const g = fadeG(i * 50, svg);
          if (num(t.min) !== null && num(t.max) !== null) s("rect", { x: cx - 1.5, y: yc(t.max), width: 3, height: Math.max(1, yc(t.min) - yc(t.max)), rx: 1.5, fill: cssVar("--fill-2") }, g);
          for (const [v, yy, d] of [[num(t.max) !== null && t.max > y1, top, 1], [num(t.min) !== null && t.min < y0, H - bot, -1]]) if (v) s("path", { d: "M" + (cx - 4) + " " + (yy + 4 * d) + "l4 " + -4 * d + "l4 " + 4 * d, class: "ft-off" }, g);
          if (num(t.q1) !== null && num(t.q3) !== null) s("rect", { x: cx - 6, y: y(t.q3), width: 12, height: Math.max(2, y(t.q1) - y(t.q3)), rx: 4, fill: cssVar("--fill-1") }, g);
          if (num(t.median) !== null) s("line", { x1: cx - 6, x2: cx + 6, y1: y(t.median), y2: y(t.median), stroke: cssVar("--label-2"), "stroke-width": 1.5 }, g);
          const dot = s("circle", { cx, cy: y(t.iv), r: 4.5, fill: t.lowSample ? "none" : accent, stroke: accent, "stroke-width": 1.5, class: "ring" }, g);
          if (t.lowSample) dot.setAttribute("stroke-width", "2");
        });
        const ivPath = T.map((t) => [x(sx(t.days)), y(t.iv)]);
        s("path", { d: C.monoPath(ivPath), class: "ln draw", stroke: accent, "stroke-opacity": 0.55, pathLength: 1 }, svg);
        for (const t of T) s("text", { x: x(sx(t.days)), y: H - 6, text: t.days < 30 ? t.days + "d" : t.days < 365 ? Math.round(t.days / 30) + "m" : "1y", "text-anchor": "middle" }, svg);
        C.scrub(el, svg, { xs: T.map((t) => x(sx(t.days))), top, bottom: H - bot, label: "Implied volatility cone",
          onMove: (i) => { const t = T[i], r = rvBy.get(t.days); return { dots: [{ x: x(sx(t.days)), y: y(t.iv), color: "--accent" }], parts: [C.part(t.days + "d", "k"), h("b", null, F.pct(t.iv)), C.part("pct " + (num(t.pct) === null ? DASH : Math.round(t.pct * 100)), "k"), C.part(F.pct(t.min, 0) + "–" + F.pct(t.max, 0), "k"), r && num(r.now) !== null ? C.part("RV " + F.pct(r.now), "k") : null] }; } });
      });
    }

    function smileSeries(card) {
      const eng = engineOf(card);
      const FQ = window.FlowsQuant;
      const ks = [];
      for (let i = -20; i <= 20; i++) ks.push(+Math.log1p(i * 0.0125).toFixed(5));
      if (eng && FQ && typeof FQ.sliceVolK === "function") {
        const ex = eng.expiries.filter((e) => e.smile && e.forward && curveOf(e).sound);
        const pick = [];
        for (const want of [14, 45, 120]) { const c = ex.filter((e) => !pick.includes(e)).sort((a, b) => Math.abs(a.dte - want) - Math.abs(b.dte - want))[0]; if (c) pick.push(c); }
        pick.sort((a, b) => a.dte - b.dte);
        const series = pick.map((e) => { const sl = FQ.sliceFromSummary(e); return { e, values: ks.map((k) => (sl ? FQ.sliceVolK(sl, k) : null)) }; });
        if (series.some((sr) => sr.values.some((v) => num(v) !== null))) return { x: ks, series, source: "engine" };
      }
      const sf = (card.panels || {}).ivSurface;
      if (!sf || sf.status !== "ok") return null;
      const within = (m) => Math.abs(m) <= 0.3 + 1e-9;
      const rows = sf.rows.map((m, r) => ({ m, r })).filter((o) => within(o.m)).sort((a, b) => a.m - b.m);
      const ex = sf.expiries.map((e, j) => ({ ...e, j })).filter((e) => e.days >= 7 && rows.filter((o) => num(sf.iv[o.r] && sf.iv[o.r][e.j]) !== null).length >= 4);
      const pick = [];
      for (const want of [14, 45, 120]) { const c = ex.filter((e) => !pick.includes(e)).sort((a, b) => Math.abs(a.days - want) - Math.abs(b.days - want))[0]; if (c) pick.push(c); }
      pick.sort((a, b) => a.days - b.days);
      if (!pick.length) return null;
      return { x: rows.map((o) => o.m), series: pick.map((e) => ({ e: { expiry: e.expiry, dte: e.days }, values: rows.map((o) => num(sf.iv[o.r][e.j])) })), source: "surface" };
    }

    function buildVol(card) {
      const P = card.panels || {};
      const pm = okOf(P.pricedMove) || {};
      const X = STATE.cardX || {};
      const cone = okOf(X.cone), rv = okOf(X.rv);
      const term = okOf(X.term), skew = okOf(X.skew);
      const vrp = okOf(X.vrp);
      const vc = okOf(P.volContext);
      const sk = okOf(P.skewTerm);
      const g = P.context && okOf(P.context.garch);
      const termRows = term ? term.expiries.filter((r) => num(r.dte) !== null && num(r.iv) !== null && r.dte > 0).map((r) => ({ d: r.dte, v: r.iv, e: r.expiry, f: num(r.fwd), ev: r.eventFirst || r.event, kink: r.kink, pct: r.pct }))
        : vc && vc.term && vc.term.status === "ok" ? vc.term.rows.filter((r) => num(r.dte) !== null && num(r.vol) !== null && r.dte > 0).map((r) => ({ d: r.dte, v: r.vol, e: r.expiry, f: null, m: r.impliedMovePerc }))
          : sk && Array.isArray(sk.points) ? sk.points.filter((p) => num(p.atmIv) !== null && p.days > 0).map((p) => ({ d: p.days, v: p.atmIv, e: p.expiry, f: null })) : [];
      termRows.sort((a, b) => a.d - b.d);
      const smile = smileSeries(card);
      const ivRows = vc && vc.ivRank && vc.ivRank.status === "ok" ? vc.ivRank.rows.filter((r) => isoOk(r.date) && num(r.vol) !== null).sort((a, b) => (a.date < b.date ? -1 : 1)) : [];
      const sf = okOf(P.ivSurface);
      const views = [
        { label: "Cone", st: cone ? OK : xSt(X.cone, "implied-volatility cone"), name: "Volatility cone", draw: (host) => ({ handle: coneChart(host, card, cone, rv),
          legend: [keyOf("--accent", "dot", "Today"), keyOf("--fill-1", "", "Year's middle"), keyOf("--s-gray", "", "Realized cone")] }) },
        { label: "Term", st: termRows.length > 1 ? OK : term ? ST("quiet", "Fewer than two expiries carried an implied volatility.") : panelSt(card, "volContext", "term structure"), name: "Term structure", draw: (host) => {
          const fwd = termRows.some((r) => r.f !== null);
          const evRow = termRows.find((r) => r.ev);
          return { handle: C.line(host, { x: termRows.map((r) => r.d), xType: "number", xScale: "sqrt", xTicks: TENOR_TICKS.map(([v, l]) => ({ v, label: l })),
            series: [{ values: termRows.map((r) => r.v), color: "--accent", area: true, label: "IV", format: (v) => F.pct(v) }].concat(fwd ? [{ values: termRows.map((r) => r.f), color: "--s-purple", dash: true, label: "Forward", format: (v) => F.pct(v) }] : []),
            refs: num(pm.rv30) !== null ? [{ y: pm.rv30, color: "--s-gray", dash: true }] : [], markers: evRow ? [{ x: evRow.d, y: evRow.v, shape: "dia", color: "--lvl-flip", r: 4.5 }] : [],
            yFormat: (v) => F.pct(v, 0), height: [280, 300, 320], label: card.ticker + " implied volatility by days to expiry",
            readout: (i) => [C.part(day(termRows[i].e) + SEP + termRows[i].d + "d", "k"), h("b", null, F.pct(termRows[i].v)), termRows[i].f !== null ? C.part("fwd " + F.pct(termRows[i].f), "k") : null,
              num(termRows[i].m) !== null ? C.part("±" + F.pct(termRows[i].m) + " move", "k") : null, termRows[i].ev ? C.part("Earnings", null, "warn") : null] }),
            legend: [keyOf("--accent", "ln", "Implied"), fwd ? dashKey("--s-purple", "Forward") : null, num(pm.rv30) !== null ? dashKey("--s-gray", "Realized 30d") : null, evRow ? keyOf("--lvl-flip", "dia", "Earnings") : null] };
        } },
        { label: "Skew", st: skew && skew.series && Array.isArray(skew.series.d) ? OK : xSt(X.skew, "risk-reversal history"), name: "Skew", draw: (host) => {
          const S2 = skew.series;
          return { handle: C.line(host, { x: S2.d, series: [{ values: S2.rr25, color: "--accent", label: "RR25", format: (v) => pts1(v) }].concat(Array.isArray(S2.rr10) ? [{ values: S2.rr10, color: "--s-orange", label: "RR10", format: (v) => pts1(v) }] : []),
            zero: true, yFormat: (v) => pts1(v), height: [280, 300, 320], label: card.ticker + " 25 and 10 delta risk reversals (put volatility minus call volatility), " + skew.expiry }),
            legend: [keyOf("--accent", "ln", "25Δ"), Array.isArray(S2.rr10) ? keyOf("--s-orange", "ln", "10Δ") : null] };
        } },
        { label: "Smile", st: smile ? OK : panelSt(card, "ivSurface", "volatility surface"), name: "Smile", draw: (host) => {
          const cols = ["--s-teal", "--accent", "--s-purple"];
          const xl = (m) => (Math.abs(m) < 1e-9 ? "ATM" : sgn(m) + Math.round(Math.abs(Math.expm1(m)) * 100) + "%");
          return { handle: C.line(host, { x: smile.x, xType: "number", series: smile.series.map((sr, i) => ({ values: sr.values, color: cols[i], label: sr.e.dte + "d", format: (v) => F.pct(v) })),
            xTicks: [-0.2, -0.1, 0, 0.1, 0.2].map((p) => ({ v: Math.log1p(p), label: p === 0 ? "ATM" : sgn(p) + Math.round(Math.abs(p) * 100) + "%" })), yFormat: (v) => F.pct(v, 0), height: [280, 300, 320], label: card.ticker + " implied volatility smile by strike against the forward", xFormat: xl }),
            legend: smile.series.map((sr, i) => keyOf(cols[i], "ln", sr.e.dte + "d")) };
        } },
        { label: "Surface", st: sf ? OK : panelSt(card, "ivSurface", "volatility surface"), name: "Surface", draw: (host) => {
          const rows = sf.rows.map((m, r) => ({ m, r })).sort((a, b) => b.m - a.m);
          const xl = (m) => (Math.abs(m) < 1e-9 ? "ATM" : sgn(m) + Math.round(Math.abs(Math.expm1(m)) * 100) + "%");
          const ivs = sf.iv.flat().filter((v) => num(v) !== null && v > 0);
          const lo = ivs.length ? Math.min(...ivs) : 0, hi = ivs.length ? Math.max(...ivs) : 0.01;
          const floor = lo - Math.max(hi - lo, 0.005) * 0.08;
          const grid = rows.map((o) => (sf.iv[o.r] || []).map((v) => (num(v) !== null && v > 0 ? v - floor : null)));
          return { handle: C.heatmap(host, { rows: rows.map((o) => o.m), cols: sf.expiries.map((e) => e.days + "d"), grid, cap: hi - floor, palette: "gamma",
            rowFormat: xl, colFormat: String, highlightRow: rows.findIndex((o) => Math.abs(o.m) < 1e-9), format: (v) => F.pct(v + floor), cellH: 14,
            label: card.ticker + " implied volatility by moneyness and expiry, shaded from " + F.pct(lo) + " to " + F.pct(hi) }),
            legend: [h("span", { class: "ui-key ft-ramp", role: "img", "aria-label": "Shade from " + F.pct(lo) + " to " + F.pct(hi) + " implied volatility" },
              h("span", { class: "ft-ramp-s", "aria-hidden": "true" }, RAMP_OPACITY.map((a) => h("i", { style: { "--c": cssVar("--g-long"), opacity: String(a) } }))), F.pct(lo, 0) + " – " + F.pct(hi, 0) + " IV"),
              keyOf("--label-4", "void", "Not quoted")] };
        } },
        { label: "History", st: ivRows.length > 4 ? OK : vc && vc.ivRank ? stOf(vc.ivRank, "implied volatility history") : panelSt(card, "volContext", "implied volatility history"), name: "Volatility history", draw: (host) => {
          const gm = new Map(), em = new Map();
          if (g && Array.isArray(g.dates)) g.dates.forEach((d, i) => { if (Array.isArray(g.condVol) && num(g.condVol[i]) !== null) gm.set(d, g.condVol[i] / 100); if (Array.isArray(g.ewma) && num(g.ewma[i]) !== null) em.set(d, g.ewma[i] / 100); });
          const series = [{ values: ivRows.map((r) => r.vol), color: "--accent", label: "IV", format: (v) => F.pct(v) }];
          if (gm.size) series.push({ values: ivRows.map((r) => (gm.has(r.date) ? gm.get(r.date) : null)), color: "--label-2", label: "GARCH", format: (v) => F.pct(v) });
          if (em.size) series.push({ values: ivRows.map((r) => (em.has(r.date) ? em.get(r.date) : null)), color: "--s-gray", dash: true, label: "EWMA", format: (v) => F.pct(v) });
          const refs = [num(pm.rv30) !== null ? { y: pm.rv30, color: "--s-teal", dash: true } : null].filter(Boolean);
          return { handle: C.line(host, { x: ivRows.map((r) => r.date), series, refs, yFormat: (v) => F.pct(v, 0), height: [280, 300, 320], label: card.ticker + " implied volatility against the GARCH conditional volatility and its EWMA reference" }),
            legend: [keyOf("--accent", "ln", "Implied 30d"), gm.size ? keyOf("--label-2", "ln", "GARCH vol") : null, em.size ? dashKey("--s-gray", "EWMA(0.94)") : null, refs.length ? dashKey("--s-teal", "RV 30d " + F.pct(pm.rv30)) : null] };
        } },
      ];
      const vw = viewer("Volatility view", views);
      const st = vwSt(vw);
      const iv30 = cone ? cone.iv30 : num(pm.iv30);
      const vrpV = vrp && vrp.exAnte ? vrp.exAnte.vrp : num(pm.vrp);
      const rr = skew ? skew.rr25 : sk ? sk.skew : null;
      const slope = cone ? cone.slope30_90 : null;
      const rk = ivRankOf(card);
      const cut = P.ivSurface && P.ivSurface.coverage && P.ivSurface.coverage.truncated ? "The feed returned " + P.ivSurface.coverage.rowsReturned + " chain rows, the cap, so this surface may be an arbitrary subset of the book and far wings may be missing; " + P.ivSurface.coverage.filter + "." : null;
      mod({ id: "m-vol", title: "Volatility", span: [12, 6], st, seg: vw.seg, views: vw.views, index: 6, body: [
        mets([
          metric("IV 30d", F.pct(iv30), { sub: cone && num(cone.pct30) !== null ? "pct " + Math.round(cone.pct30 * 100) : num(pm.ivMomentum) !== null ? F.pts(pm.ivMomentum) + " pts 1d" : null, state: num(iv30) === null ? ST("unavailable", "No 30-day implied volatility on the card.") : null }),
          metric("IV rank", rk.v === null ? DASH : String(Math.round(rk.v * 100)), { sub: "of 100", state: rk.v === null ? rk.st : null }),
          metric("Premium", pts1(vrpV), { unit: "pts", tone: num(vrpV) === null ? null : vrpV > 0 ? "short" : vrpV < 0 ? "long" : null, sub: vrp && num(vrp.hitRate) !== null ? "won " + F.pct(vrp.hitRate, 0) : pm.richness ? pm.richness : null, state: num(vrpV) === null ? ST("unavailable", "No realized volatility to compare.") : null }),
          metric("Skew", pts1(rr), { unit: num(rr) === null ? null : "pts", sub: skew && num(skew.z) !== null ? "z " + F.signed(skew.z, 1) : sk && sk.skewBasis ? sk.skewBasis.days + "d put − call" : null,
            state: num(rr) === null ? ST(sk ? "quiet" : "unavailable", sk && sk.skewReason ? "The wing-to-wing skew is not published: " + sk.skewReason + "." : "No skew reading on the card.") : null }),
          metric("Term", slope === null ? DASH : F.pct(slope, 1, true), { sub: slope === null ? null : slope > 0 ? "Inverted" : slope < 0 ? "Contango" : "Flat", tone: slope === null ? null : slope > 0 ? "short" : null, state: slope === null ? xSt(X.cone, "term slope") : null }),
        ], { min: 88 }), vw.box, vw.leg],
        info: () => ({
          title: "Volatility", state: st.state === "ok" ? null : st.state, asOf: pm.asOf || null, lead: leadOf(vc) || leadOf(P.pricedMove),
          facts: [["IV 30d", F.pct(iv30)], ["RV 30d", F.pct(pm.rv30)], ["Premium (ex-ante)", vrp && vrp.exAnte ? pts1(vrp.exAnte.vrp) + " pts, z " + F.signed(vrp.exAnte.z, 2) : num(pm.vrp) !== null ? pts1(pm.vrp) + " pts" : null],
            ["Premium ex-event", vrp && vrp.exAnte ? pts1(vrp.exAnte.vrpExEvent) + " pts" : null], ["Seller won", vrp ? F.pct(vrp.hitRate, 0) + " of " + vrp.n + " overlapping windows" + (num(vrp.nEff) !== null && Array.isArray(vrp.hitCi) && num(vrp.hitCi[0]) !== null && num(vrp.hitCi[1]) !== null ? ", about " + vrp.nEff + " independent (80% range " + F.pct(vrp.hitCi[0], 0) + " to " + F.pct(vrp.hitCi[1], 0) + ")" : "") : null],
            ["Band", richnessBand(pm) || DASH], ["Cone view", cone ? (cone.view || DASH) + " (" + F.signed(cone.richCheap * 100, 1) + ")" : null], ["IV rank", rk.v === null ? null : Math.round(rk.v * 100) + " of 100: where today sits between its 1-year low and high"],
            ["RR25 (put − call)", skew ? pts1(skew.rr25) + " pts, z " + F.signed(skew.z, 2) + " (" + (skew.zBasis || "raw") + "), 5-day change " + pts1(skew.mom5) : null], ["RR10 (put − call)", skew && num(skew.rr10) !== null ? pts1(skew.rr10) + " pts" : null],
            ["Crash ratio", skew && num(skew.crash) !== null ? skew.crash.toFixed(2) + " (median " + (num(skew.crashMedian) === null ? DASH : skew.crashMedian.toFixed(2)) + ")" : null],
            ["Skew (put − call)", sk && num(sk.skew) !== null ? F.pts(sk.skew) + " pts" + SEP + (sk.skewBasis ? sk.skewBasis.days + "d" : "") : null], ["Term (far − near)", sk && num(sk.term) !== null ? F.pts(sk.term) + " pts" : null],
            ...(sk ? skewTermRead(sk).facts : []), ["Steepest cell", sf ? surfaceRead(sf).steepest : null],
            ["IV half-life", X.ivDyn && X.ivDyn.status === "ok" && num(X.ivDyn.halfLife) !== null ? X.ivDyn.halfLife.toFixed(1) + " sessions (" + X.ivDyn.view + ")" : null],
            ["Vol of vol", X.ivDyn && X.ivDyn.status === "ok" ? F.pct(X.ivDyn.volOfVolRel, 0) : null], ["Spot–vol correlation", X.ivDyn && X.ivDyn.status === "ok" && num(X.ivDyn.spotVolCorr) !== null ? X.ivDyn.spotVolCorr.toFixed(2) : null],
            ["Feed anomaly", X.anomaly && X.anomaly.status === "ok" ? X.anomaly.view + " (" + F.signed(X.anomaly.score, 1) + ")" + (X.anomaly.vote === -1 ? ", disagrees with ours" : X.anomaly.vote === 1 ? ", agrees" : "") : null],
            ["Feed character", X.character && X.character.status === "ok" ? X.character.character + ", Hurst " + fx(X.character.hurst, 2) : null],
            ...garchFacts(card)],
          sections: [{ title: "Cone", lines: [cone ? "Each tenor's dot is today's implied volatility; the bar is its year's range and the box its middle half. The grey band behind is the realized-volatility cone at the matching window (10th to 90th percentile over two years)." : reasonOf(views[0].st), freshNote(X.cone)] },
            { title: "Term", lines: [term && term.eventKink ? "The first expiry spanning the earnings day carries a premium of " + F.pts(term.eventKink.premium) + " percentile points over its neighbours." : null, term && term.eventMove && num(term.eventMove.sd) !== null ? "The implied earnings move is ±" + F.pct(term.eventMove.sd) + " (one sd)." : null, sk && sk.termReason] },
            { title: "Skew", lines: (sk ? skewTermRead(sk).lines : []).concat([sk && sk.relation, skew ? "The 25-delta risk reversal (put minus call) is read on the fixed " + skew.expiry + " expiry, so its maturity shrinks along the series; the z is maturity-adjusted." : reasonOf(views[2].st)]) },
            { title: "Surface", lines: [sf ? surfaceRead(sf).lead : reasonOf(views[4].st), cut] },
            { title: "Smile", lines: [smile ? (smile.source === "engine" ? "Smiles are the engine's own fitted curves per expiry." : "Smiles are the chain's measured points per expiry.") : reasonOf(views[3].st), P.ivSurface && P.ivSurface.ivBasis ? "IV basis: " + P.ivSurface.ivBasis : null,
              cut] },
            { title: "History", lines: ["Implied is the 30-day at-the-money volatility; beside it the GARCH conditional volatility for the same day and, dashed, an EWMA reference on the same returns.", vc && vc.note] },
            garchSection(card)],
        }) });
      vw.start();
    }

    function garchFacts(card) {
      const ctx = (card.panels || {}).context;
      const g = ctx && okOf(ctx.garch);
      if (!g) return [];
      const skewt = g.dist === "skewt";
      const pctv = (v) => (num(v) === null ? null : v.toFixed(1) + "%");
      const fixed = (v, dp) => (num(v) === null ? null : v.toFixed(dp));
      return [["GARCH vol last session", pctv(g.lastVol)], ["GARCH vol next session", skewt ? pctv(g.nextVol) : null], ["GARCH vol long run", pctv(g.longRunVol)],
        ["Tail shape ν", skewt ? fixed(g.nu, 1) : null], ["Skew λ", skewt && num(g.lambda) !== null ? F.signed(g.lambda, 2) : null],
        ["α + β", fixed(g.persistence, 3)], ["α", fixed(g.alpha, 3)], ["β", fixed(g.beta, 3)], ["ω", fixed(g.omega, 4)]];
    }
    function garchSection(card) {
      const ctx = (card.panels || {}).context;
      const g = ctx && ctx.garch;
      if (!g) return { title: "GARCH", lines: [reasonOf(panelSt(card, "context", "price context"))] };
      if (g.status !== "ok") return { title: "GARCH", lines: [cap(g.reason || "The volatility model was not fitted on this card.")] };
      const skewt = g.dist === "skewt";
      return { title: skewt ? "GARCH(1,1), Hansen skewed t" : "GARCH(1,1), fitted before the skewed t", lines: [
        skewt ? "The model fits this name's own daily returns with Hansen's skewed t density: ν is the tail shape and λ the skew, which a year of returns pins to about one decimal." : "This fit predates the skewed-t density, so no tail shape, skew or next-session figure is read from it.",
        "Fitted by " + (g.method || "maximum likelihood") + " on " + g.n + " daily returns, winsorised at " + (num(g.cap) !== null && num(g.robustSd) > 0 ? Math.round(g.cap / g.robustSd) : 6) + " robust standard deviations (" + (g.capped || 0) + " capped" + (g.masked ? ", " + g.masked + " masked" : "") + ").",
        skewt ? "The next-session cell is the recursion's own state one step ahead: the model's variance for tomorrow, not a price forecast." : null,
        "The dashed reference is the RiskMetrics EWMA at 0.94 on the same returns; where the two paths agree, the long-run cell is a measurement rather than an artefact of the fit.",
      ].concat(breaksOf(ctx)) };
    }

    const vol1 = (v) => (num(v) === null ? DASH : (v * 100).toFixed(1) + "%");
    function surfaceRead(sf) {
      const rows = sf.rows || [], cols = sf.expiries || [], skM = sf.skew || [];
      let peak = null;
      for (let i = 0; i < rows.length; i++) for (let j = 0; j < cols.length; j++) {
        const v = num(Array.isArray(skM[i]) ? skM[i][j] : null);
        if (v !== null && (peak === null || Math.abs(v) > Math.abs(peak.s))) peak = { s: v, i, j };
      }
      const step = num(sf.step);
      const dp = step !== null && step < 0.01 ? 3 : 2;
      const band = (m) => { const t = Number(m).toFixed(dp); return /^-0\.?0*$/.test(t) ? t.slice(1) : t.replace(/^-/, MINUS); };
      const cell = peak ? band(rows[peak.i]) + " · " + String((cols[peak.j] && (cols[peak.j].expiry || cols[peak.j])) || DASH).slice(5) : null;
      const fresh = num(sf.fresh), placed = num(sf.placed);
      const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
      const lead = peak === null ? "No cell on this surface carries a measured distance from its own expiry's at-the-money level, so the grid shows where this book is listed and nothing about how far off the level it is quoted."
        : peak.s === 0 ? "Every quote on this surface sits exactly on its own expiry's at-the-money level: a measured flat smile across " + plural(rows.length, "band", "bands") + " and " + plural(cols.length, "expiry", "expiries") + ", not an absence of readings."
          : "The steepest quote on this surface is " + volPts(peak.s) + " volatility points " + (peak.s > 0 ? "above" : "below") + " its own expiry's at-the-money level, at " + cell + "." +
            (fresh === null || placed === null ? " How many of these cells traded today is not published." : " " + fresh + " of " + placed + " placed cells are prints from today.");
      return { lead, steepest: peak ? volPts(peak.s) + " pts · " + cell : null };
    }
    function skewTermRead(sk) {
      const skew = num(sk.skew), sb = sk.skewBasis || null, term = num(sk.term), tb = sk.termBasis || null;
      const lines = [];
      lines.push(skew === null || !sb ? "The wing-to-wing skew is not published for this name. The reason it was withheld is stated below, verbatim, rather than replaced by a zero — a symmetric smile is a real and notable reading, and this is not one."
        : "Skew " + volPts(skew) + " volatility points at " + (num(sb.days) === null ? "an unstated tenor" : sb.days + " days") + " (" + sb.expiry + "): " + (skew > 0 ? "the put wing is bid over the call wing." : skew < 0 ? "the call wing is bid over the put wing." : "both wings are quoted at the same volatility."));
      lines.push(term === null || !tb ? "The term difference is not published for this name. The reason it was withheld is stated below, verbatim."
        : "Term " + volPts(term) + " volatility points from " + tb.nearDays + " days to " + tb.farDays + " days: " + (term < 0 ? "the front is bid over the back — " : term > 0 ? "the back is bid over the front — " : "front and back are quoted at the same level — ") +
          "at-the-money volatility " + vol1(tb.nearAtm) + " at " + tb.near + " against " + vol1(tb.farAtm) + " at " + tb.far + ".");
      if (skew === null && sk.skewReason) lines.push("The wing-to-wing skew is not published: " + String(sk.skewReason).replace(/\.$/, "") + ".");
      if (term === null && sk.termReason) lines.push("The term difference is not published: " + String(sk.termReason).replace(/\.$/, "") + ".");
      const silence = (key) => (key in sk ? (sk[key] === null ? "quiet" : "withheld") : "unavailable");
      const atm = num(sk.atmIv), band = num(sk.atmBand);
      const facts = [
        ["At-the-money level", atm !== null ? vol1(atm) + (sk.atmExpiry ? " at " + sk.atmExpiry : "") : DASH + " " + silence("atmIv") + ": " + (sk.atmReason || (silence("atmIv") === "withheld" ? "the at-the-money level on this card is not a number, so it is withheld rather than printed as one" : "this card's chain panel carries no at-the-money level and no reason for it"))],
        ["Moneyness band", band !== null ? "±" + band.toFixed(2) + " ln(K/S)" : DASH + " " + silence("atmBand") + ": the band a quote must sit inside to be counted at the money is this surface's own constant, and this card does not state it, so the level cannot be read against the window it was taken from"],
      ];
      return { lines, facts };
    }
    return buildVol;
  };

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { tickerVol }));
})();
