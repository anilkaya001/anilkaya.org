(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxMacro) return;
  const { h, s, F, isNum, DASH } = UI;
  const { stage, svgIn, beam, point, pathOf, smooth, fade, nextId, fig, rule, spark, toneOf, hue, f1 } = L;
  const pct = (v, dp = 2) => (isNum(v) === null ? DASH : F.pct(v, dp, true));
  const plot = (cls, tag = "div") => h(tag, { class: "lx-plot " + cls });
  const TONES = { white: "--white", ice: "--ice", violet: "--s-purple", grey: "--s-gray" };
  const token = (t) => TONES[t] || t;

  function hero(cell, d) {
    let host = cell.querySelector(".mx-hi");
    if (!host) { host = plot("mx-hi", "span"); cell.append(host); }
    if (d.rule) rule(host, { ...d.rule, k: 0.8, tall: 13, label: d.label });
    else spark(host, d.vals || [], { tone: "white", w: 1.3, k: 0.5, endTone: toneOf(d.chg), r: 2, right: 6, top: 5, bottom: 4, label: d.label });
  }

  function rebased(host, series, o) {
    const rows = series.filter((q) => Array.isArray(q.pts) && q.pts.length > 1 && q.pts[0][1] > 0);
    if (!rows.length) { host.replaceChildren(); return null; }
    const days = [...new Set(rows.flatMap((q) => q.pts.map((p) => p[0])))].sort(), at = new Map(days.map((d, i) => [d, i]));
    const lines = rows.map((q) => ({ ...q, p: q.pts.map((p) => [at.get(p[0]), p[1] / q.pts[0][1] - 1]) }));
    const label = o.label + " since " + F.day(days[0]) + ": " + lines.map((q) => q.name + " " + pct(q.p[q.p.length - 1][1], 1)).join(", ");
    return stage(host, (el, W, H) => {
      const C = window.FlowsUI.chart, wide = W >= 420, gut = wide ? 132 : 112, x1 = W - gut, yT = 12, yB = H - 22;
      const all = lines.flatMap((q) => q.p.map((p) => p[1])).concat(0), top = Math.max(...all), low = Math.min(...all), pad = (top - low) * 0.07 || 0.01, hi = top + pad, lo = low - pad;
      const X = (i) => i / (days.length - 1 || 1) * x1, Y = (v) => yT + (hi - v) / (hi - lo) * (yB - yT);
      const svg = svgIn(el, W, H, label);
      let month = days[0].slice(0, 7);
      days.forEach((d, i) => {
        if (d.slice(0, 7) === month) return;
        month = d.slice(0, 7);
        const x = Math.round(X(i)) + 0.5;
        if (x < 24 || x > x1 - 12) return;
        s("path", { class: "lx-hair", d: `M${x} ${yT}V${yB + 4}` }, svg);
        s("text", { class: "lx-tx-3", x, y: H - 6, "text-anchor": "middle", text: F.day(d).split(" ")[0] }, svg);
      });
      for (const q of C.niceTicks(lo, hi, H > 260 ? 5 : 3)) {
        const y = Math.round(Y(q)) + 0.5, zero = Math.abs(q) < 1e-9;
        s("path", { class: zero ? "lx-rule-l" : "lx-hair", d: `M0 ${y}H${x1}` }, svg);
        const hit = lines.some((z) => z.p.some((p, i) => i && X(z.p[i - 1][0]) < 54 && Math.min(Y(z.p[i - 1][1]), Y(p[1])) < y && Math.max(Y(z.p[i - 1][1]), Y(p[1])) > y - 16));
        if (y > yT + 12 && y < yB - 2 && !zero && !hit) s("text", { class: "lx-tx-3", x: 14, y: y - 5, text: F.pct(q, 0, true) }, svg);
      }
      const drawn = [...lines].reverse(), tags = [];
      for (const q of drawn) {
        const P = q.p.map((p) => [X(p[0]), Y(p[1])]), e = P[P.length - 1], d = pathOf(P), v = q.p[q.p.length - 1][1];
        if (q.lead) s("path", { d: d + `L${f1(e[0])} ${f1(Y(0))}L${f1(P[0][0])} ${f1(Y(0))}Z`, fill: fade(svg, token(q.tone), v >= 0 ? 0.14 : 0.01, v >= 0 ? 0.01 : 0.1, nextId("m")) }, svg);
        beam(svg, d, { tone: token(q.tone) === "--white" ? "white" : token(q.tone) === "--ice" ? "ice" : token(q.tone), w: q.lead ? 1.8 : 1.3, k: q.lead ? 0.85 : 0.35 });
        point(svg, e[0], e[1], { tone: token(q.tone) === "--white" ? "white" : token(q.tone), r: q.lead ? 2.8 : 2.2, k: q.lead ? 1 : 0.6 });
        tags.push({ y: e[1], at: e[1], name: wide ? q.name : q.short || q.name, v, tone: token(q.tone) });
      }
      C.spread(tags, 16, yT + 6, yB - 4);
      for (const t of tags) {
        s("path", { d: `M${x1 + 5} ${f1(t.at)}L${x1 + 11} ${f1(t.y)}`, fill: "none", stroke: hue(t.tone), "stroke-opacity": 0.5 }, svg);
        s("text", { class: "lx-tx-2", x: x1 + 15, y: f1(t.y + 4), text: t.name }, svg);
        s("text", { class: "lx-tx-1", x: W - 14, y: f1(t.y + 4), "text-anchor": "end", text: pct(t.v, 1) }, svg);
      }
      C.scrub(el, svg, {
        xs: days.map((d, i) => X(i)), top: yT, bottom: yB, label,
        onMove: (i) => {
          const hits = lines.map((q) => ({ q, p: q.p.find((p) => p[0] === i) || null })).filter((z) => z.p);
          return {
            parts: [C.part(F.day(days[i]), "k"), ...hits.flatMap((z) => [C.part(z.q.short || z.q.name, "k"), h("b", null, pct(z.p[1], 1))])],
            dots: hits.map((z) => ({ x: X(i), y: Y(z.p[1]), color: token(z.q.tone) })),
          };
        },
      });
    });
  }

  const foot = (cells) => h("div", { class: "mx-foot", style: { "--n": cells.length } }, cells.map((c) => h("div", { class: "mx-cell", title: c.title || null },
    h("span", { class: "mx-k" }, c.tone ? h("i", { class: "mx-dot", "aria-hidden": "true", style: { "--c": `var(${token(c.tone)})` } }) : null, c.sh ? [h("span", { class: "mx-kl" }, c.k), h("span", { class: "mx-ks" }, c.sh)] : c.k),
    fig(c.v, { size: "s" }),
    h("span", { class: "mx-c", "data-tone": c.t || null }, c.c, c.n ? h("i", null, c.n) : null))));

  function lines(host, series, o) {
    const p = plot("mx-plot lx-bleed");
    host.replaceChildren(p, foot(o.cells));
    rebased(p, series, o);
  }

  const MAT = { "3month": ["3M", 0.25], "2year": ["2Y", 2], "5year": ["5Y", 5], "7year": ["7Y", 7], "10year": ["10Y", 10], "30year": ["30Y", 30] };
  function rates(host, rows, o) {
    const p = plot("mx-plot lx-bleed");
    host.replaceChildren(p, foot(o.cells));
    const pts = rows.filter((r) => MAT[r[0]] && isNum(r[1]) !== null).map((r) => ({ t: MAT[r[0]][0], m: MAT[r[0]][1], now: r[1], mo: isNum(r[3]), yr: isNum(r[5]), d: r[2], md: r[4], yd: r[6] }));
    if (pts.length < 2) return;
    const label = "Treasury curve: " + pts.map((q) => q.t + " " + F.px(q.now, 2) + "%").join(", ");
    stage(p, (el, W, H) => {
      const C = window.FlowsUI.chart, gut = 66, x0 = 24, x1 = W - gut, yT = 24, yB = H - 24;
      const all = pts.flatMap((q) => [q.now, q.mo, q.yr]).filter((v) => v !== null), top = Math.max(...all), low = Math.min(...all), pad = (top - low) * 0.06 || 0.1, hi = top + pad, lo = low - pad;
      const X = (m) => x0 + (Math.log(m) - Math.log(0.25)) / (Math.log(30) - Math.log(0.25)) * (x1 - x0), Y = (v) => yT + (hi - v) / (hi - lo) * (yB - yT);
      const svg = svgIn(el, W, H, label), line = (k) => pts.filter((q) => q[k] !== null).map((q) => [X(q.m), Y(q[k])]);
      for (const q of pts) {
        s("path", { class: "lx-hair", d: `M${Math.round(X(q.m)) + 0.5} ${yT}V${yB + 4}` }, svg);
        s("text", { class: "lx-tx-3", x: f1(X(q.m)), y: H - 7, "text-anchor": "middle", text: q.t }, svg);
      }
      const N = line("now"), M = line("mo"), A = line("yr"), tags = [];
      if (A.length > 1) {
        const back = [...A].reverse();
        s("path", { d: smooth(N) + "L" + f1(back[0][0]) + " " + f1(back[0][1]) + smooth(back).replace(/^M[^C]*/, "") + "Z", fill: fade(svg, "white", 0.15, 0.01, nextId("y")) }, svg);
        beam(svg, smooth(A), { tone: "--label-3", w: 1.2, k: 0 });
        for (const q of A) s("circle", { cx: f1(q[0]), cy: f1(q[1]), r: 1.8, fill: hue("--label-3") }, svg);
        tags.push({ y: A[A.length - 1][1], text: "1 year", cls: "lx-tx-3" });
      }
      if (M.length > 1) { beam(svg, smooth(M), { tone: "ice", w: 1.2, k: 0.15, dash: "3 4" }); tags.push({ y: M[M.length - 1][1], text: "1 month", cls: "lx-tx-2" }); }
      beam(svg, smooth(N), { tone: "white", w: 1.9, k: 0.95 });
      let last = -99;
      pts.forEach((q, i) => {
        point(svg, N[i][0], N[i][1], { tone: "white", r: 2.6, k: 0.8 });
        if (N[i][0] - last < 30) return;
        last = N[i][0];
        const end = i === pts.length - 1;
        s("text", { class: "lx-tx-1", x: f1(N[i][0] + (end ? 3 : 0)), y: f1(N[i][1] - 11), "text-anchor": end ? "end" : "middle", text: F.px(q.now, 2) }, svg);
      });
      tags.push({ y: N[N.length - 1][1], text: "Now", cls: "lx-tx-1" });
      C.spread(tags, 15, yT, yB);
      for (const t of tags) s("text", { class: t.cls, x: x1 + 12, y: f1(t.y + 4), text: t.text }, svg);
      C.scrub(el, svg, {
        xs: pts.map((q) => X(q.m)), top: yT, bottom: yB, label,
        onMove: (i) => {
          const q = pts[i];
          return {
            parts: [C.part(q.t, "k"), h("b", null, F.px(q.now, 2) + "%"), q.mo === null ? null : C.part(F.day(q.md), "k"), q.mo === null ? null : h("b", null, F.px(q.mo, 2) + "%"), q.yr === null ? null : C.part(F.day(q.yd) + ", " + String(q.yd).slice(0, 4), "k"), q.yr === null ? null : h("b", null, F.px(q.yr, 2) + "%")],
            dots: [["now", "--white"], ["mo", "--ice"], ["yr", "--label-3"]].filter(([k]) => q[k] !== null).map(([k, color]) => ({ x: X(q.m), y: Y(q[k]), color })),
          };
        },
      });
    });
  }

  const heads = (list) => h("div", { class: "mx-r mx-th", "aria-hidden": "true" }, list.map((t) => (t === null ? h("span", { class: "mx-s" }) : Array.isArray(t) ? h("span", { class: "mx-ax" }, t.map((x) => h("i", null, x))) : h("span", null, t))));

  function pairs(host, rows, o) {
    const top = Math.max(...rows.map((r) => Math.abs(isNum(r.dollar) || 0))) || 1, jobs = [];
    host.replaceChildren(h("div", { class: "mx-rows is-fx", role: "list", "aria-label": o.label, style: { "--n": rows.length } }, heads(["", "Last", "Day", ["weaker", "dollar", "stronger"], o.n + " sessions"]),
      rows.map((r) => {
        const v = isNum(r.dollar), w = v === null ? 0 : Math.max(1, Math.abs(v) / top * 50), sp = plot("mx-s", "span");
        if (r.vals && r.vals.length > 1) jobs.push(() => spark(sp, r.vals, { tone: "white", w: 1.2, k: 0.3, endTone: toneOf(r.chg), r: 1.8, top: 5, bottom: 5 }));
        return h("div", { class: "mx-r", role: "listitem", title: r.title || null }, h("b", null, r.k), h("span", { class: "mx-v" }, r.v), h("span", { class: "mx-d", "data-tone": toneOf(r.chg) }, r.c),
          h("span", { class: "mx-b", "aria-hidden": "true" }, v === null ? null : h("i", { style: { left: f1(v < 0 ? 50 - w : 50) + "%", width: f1(w) + "%", "--k": (0.35 + 0.65 * Math.abs(v) / top).toFixed(2) } })), sp);
      })));
    for (const j of jobs) j();
  }

  function goods(host, rows, o) {
    const jobs = [];
    host.replaceChildren(h("div", { class: "mx-rows is-cm", role: "list", "aria-label": o.label, style: { "--n": rows.length } }, heads(["", "Last", "Day", ["low", "high"], null, o.n + " sessions"]),
      rows.map((r) => {
        const v = (r.vals || []).filter((x) => isNum(x) !== null), el = plot("mx-g", "span"), sp = plot("mx-s", "span"), lo = Math.min(...v), hi = Math.max(...v), run = v.length > 1 ? v[v.length - 1] / v[0] - 1 : null;
        if (v.length > 1) jobs.push(() => rule(el, { lo, hi, v: v[v.length - 1], tone: "white", k: 0.8, ticks: 20, major: 10, tall: 13, label: r.k + " in its " + v.length + "-session range" }), () => spark(sp, v, { tone: "white", w: 1.2, k: 0.3, endTone: toneOf(r.chg), r: 1.8, top: 8, bottom: 8 }));
        return h("div", { class: "mx-r", role: "listitem", title: r.title || null }, h("b", null, r.k, r.n ? h("small", null, r.n) : null), h("span", { class: "mx-v" }, r.v), h("span", { class: "mx-d", "data-tone": toneOf(r.chg) }, r.c), el, sp,
          h("span", { class: "mx-w", "data-tone": toneOf(run) }, pct(run, 1)));
      })));
    for (const j of jobs) j();
  }

  function calendar(host, o) {
    const ev = o.events, at = ev.length ? ev[0].at : null, day = at ? F.trtDay(at) : null, now = Date.now(), days = day ? Math.round((Date.parse(day) - Date.parse(F.trtDay(now))) / 864e5) : null;
    const same = ev.filter((e) => e.at === at), rest = ev.filter((e) => e.at !== at), jobs = [], out = [];
    if (at) {
      const when = days === null || days < 0 ? "" : days === 0 ? "today" : days === 1 ? "tomorrow" : "in " + days + " days";
      const line = (e) => h("div", { class: "mx-ev", role: "listitem" }, h("span", null, e.event), e.price ? h("b", { title: e.title || null }, e.price) : null);
      out.push(h("div", { class: "mx-when" }, fig(F.day(day), { size: "m" }), h("span", null, F.time(at)), h("i", null, when)),
        h("div", { class: "mx-evs", role: "list", "aria-label": "Releases at " + F.time(at) + " on " + F.day(day) }, same.map(line), rest.map((e) => h("div", { class: "mx-ev", role: "listitem" }, h("span", null, e.event), h("i", null, F.day(F.trtDay(e.at)))))),
        same.some((e) => e.price) ? null : h("p", { class: "mx-note" }, "No prediction market matches these releases."));
    } else out.push(h("p", { class: "mx-note" }, o.none));
    if (o.market) {
      const el = plot("mx-mk-r"), m = o.market;
      out.push(h("div", { class: "mx-mk" }, h("span", { class: "lx-lead-k" }, "Prediction market"), h("p", { class: "mx-q" }, m.question),
        h("div", { class: "mx-mk-v", title: m.title }, fig(F.pct(m.price, 1), { size: "m" }), h("span", null, m.outcome + (m.resolves ? ", settles " + F.day(F.trtDay(m.resolves)) : ""))), el));
      jobs.push(() => rule(el, { lo: 0, hi: 1, v: m.price, from: 0, tone: "ice", k: 0.7, ticks: 20, major: 10, tall: 12, ends: ["0", "100%", "50%"], label: m.question + " " + m.outcome + " " + F.pct(m.price, 1) }));
    }
    host.replaceChildren(...out.filter(Boolean));
    for (const j of jobs) j();
  }

  const live = (x) => !!x && x.status === "ok";
  const lost = (k, name, x, tone) => ({ k: name, tone, v: DASH, c: "not read", title: name + ": " + k.why(x ? x.why || x.status : "failed") });

  const VIEWS = {
    eq(host, k) {
      const P = (k.macro.futures && k.macro.futures.products) || {};
      const rows = [["ES", "S&P 500", "S&P", "white"], ["NQ", "Nasdaq-100", "Nasdaq", "ice"], ["RTY", "Russell 2000", "Russell", "violet"], ["YM", "Dow", "Dow", "grey"]].map(([id, name, short, tone], i) => ({ name, short, tone, lead: i === 0, x: P[id] }));
      lines(host, rows.filter((r) => live(r.x)).map((r) => ({ ...r, pts: r.x.spark })), {
        label: "Equity index futures, change",
        cells: rows.map((r) => (live(r.x) ? { k: r.name, sh: r.short, tone: r.tone, v: k.px(r.x.last[1], 2), c: pct(r.x.chg1), t: toneOf(r.x.chg1), title: r.name + " futures, " + k.month(r.x.label) + ". Close of " + F.day(r.x.last[0]) + "." } : lost(k, r.name, r.x, r.tone))),
      });
      const n = rows.find((r) => live(r.x));
      k.note("eq", n ? n.x.spark.length + " sessions, rebased" : "");
    },
    rt(host, k) {
      const r = k.macro.rates;
      if (!live(r)) return k.lack(host, r);
      const of = (t) => r.curve.find((c) => c[0] === t), sp = isNum(r.spreads && r.spreads.s2s10);
      const cell = (t, name) => {
        const c = of(t), d = c && isNum(c[3]) !== null ? (c[1] - c[3]) * 100 : null;
        return c ? { k: name, v: F.px(c[1], 2) + "%", c: d === null ? DASH : F.signed(d, 0) + " bp", t: toneOf(d), title: name + " yield, " + F.day(c[2]) + (c[4] ? ". Change from " + F.day(c[4]) + "." : ".") } : lost(k, name, null);
      };
      rates(host, r.curve, { cells: [cell("2year", "2Y"), cell("10year", "10Y"), cell("30year", "30Y"), { k: "2s10s", v: sp === null ? DASH : F.signed(sp, 0) + " bp", c: r.spreads.state || "", title: k.say("rates.state." + (r.spreads.state || "flat")) }] });
      const t = of("10year");
      k.note("rt", t ? (t[2] === k.session ? "" : F.day(t[2]) + ", ") + (t[4] ? "change from " + F.day(t[4]) : "") : "");
    },
    curve(host, k) {
      const r = k.macro.rates;
      if (!live(r)) return k.lack(host, r);
      const legs = [["3month", "3M"], ["2year", "2Y"], ["5year", "5Y"], ["7year", "7Y"], ["10year", "10Y"], ["30year", "30Y"]], bp = (v) => (isNum(v) === null ? DASH : F.signed(v, 0) + " bp");
      rates(host, r.curve, { cells: legs.map(([t, name]) => {
        const c = r.curve.find((q) => q[0] === t), d = c && isNum(c[3]) !== null ? (c[1] - c[3]) * 100 : null;
        return c ? { k: name, v: F.px(c[1], 2) + "%", c: bp(d), t: toneOf(d), title: name + " yield, " + F.day(c[2]) } : lost(k, name, null);
      }).concat({ k: "2s10s", v: bp(r.spreads.s2s10), c: r.spreads.state || "" }, { k: "3m10s", v: bp(r.spreads.s3m10), c: r.fedFunds ? "funds " + F.px(r.fedFunds[0], 2) + "%" : "" }) });
      k.note("curve", "");
    },
    fx(host, k) {
      const F0 = k.macro.fx || {}, N = F0.pairs || {}, B = (k.live && k.live.fx) || {}, br = F0.breadth;
      const rows = ["EURUSD", "USDJPY", "GBPUSD", "USDCHF", "AUDUSD", "USDCAD", "USDCNY", "USDTRY"].map((p) => {
        const n = N[p], b = B[p], ok = live(n), c = ok ? isNum(n.chg1) : null;
        return { k: p, v: live(b) ? k.px(b.rate, k.dp(p)) : ok ? k.px(n.last[1], k.dp(p)) : DASH, c: ok ? pct(c) : "", chg: c, dollar: c === null ? null : p.startsWith("USD") ? c : -c, vals: ok ? k.points(n.spark) : null, title: p + (live(b) && b.at ? ", read " + F.time(b.at) : ok ? ", " + F.day(n.last[0]) : ": " + k.why(n ? n.why || n.status : "failed")) };
      });
      pairs(host, rows, { label: "Currency pairs with the dollar's move over the last day", n: Math.max(...rows.map((r) => (r.vals ? r.vals.length : 0))) });
      k.note("fx", br ? "dollar up on " + br.up + " of " + br.n : "", br ? k.say("fx.breadth", { up: br.up, n: br.n }) + " " + k.say("fx.nodxy") : k.say("fx.breadth.few"));
    },
    cm(host, k) {
      const C = k.macro.commodities || {}, P = (k.macro.futures && k.macro.futures.products) || {};
      const rows = [["WTI crude", C.wti], ["Brent crude", C.brent], ["Natural gas", C["natural-gas"]], ["Gold", P.GC, 1], ["Silver", P.SI, 1], ["Copper", P.HG, 1]].map(([name, x, fut]) => {
        if (!live(x)) return { k: name, v: DASH, c: "", chg: null, vals: null, title: name + ": " + k.why(x ? x.why || x.status : "failed") };
        const c = isNum(x.chg1 !== undefined ? x.chg1 : x.chgPrev);
        return { k: name, n: x.last[0] === k.session ? "" : F.day(x.last[0]), v: k.px(x.last[1], x.last[1] < 10 ? 3 : 2), c: pct(c), chg: c, vals: k.points(x.spark), title: name + (fut ? " futures, " + k.month(x.label) + ". Close of " : ", ") + F.day(x.last[0]) + (x.unit ? ", " + x.unit : "") + "." };
      });
      const n = Math.max(...rows.map((r) => (r.vals ? r.vals.length : 0)));
      goods(host, rows, { label: "Commodities in their range", n });
      const bw = C.brentWti;
      k.note("cm", bw && isNum(bw.value) !== null ? "Brent less WTI " + F.px(bw.value, 2) : "");
    },
    cr(host, k) {
      const N = k.macro.crypto || {}, B = (k.live && k.live.crypto) || {};
      const rows = [["BTC", "Bitcoin", "BTC-USD", "white", 0], ["ETH", "Ether", "ETH-USD", "ice", 0], ["SOL", "Solana", "SOL-USD", "violet", 2]].map(([id, name, pair, tone, dp], i) => ({ name, short: id, tone, dp, lead: i === 0, x: N[id], b: B[pair] }));
      lines(host, rows.filter((r) => live(r.x)).map((r) => ({ ...r, pts: r.x.spark })), {
        label: "Crypto, change",
        cells: rows.map((r) => {
          if (live(r.b)) return { k: r.name, tone: r.tone, v: k.px(r.b.close, r.dp), c: pct(r.b.chg24), t: toneOf(r.b.chg24), n: "24 h", title: r.name + ", read " + F.time(r.b.at) + "." };
          return live(r.x) ? { k: r.name, tone: r.tone, v: k.px(r.x.last[1], r.dp), c: pct(r.x.chg1), t: toneOf(r.x.chg1), title: r.name + ", " + F.day(r.x.last[0]) + (isNum(r.x.rv21) === null ? "." : ". Realised volatility " + F.pct(r.x.rv21, 0) + ", 21 sessions.") } : lost(k, r.name, r.x, r.tone);
        }),
      });
      const n = rows.find((r) => live(r.x));
      k.note("cr", n ? n.x.spark.length + " days, rebased" : "");
    },
    cal(host, k) {
      const odds = k.macro.odds || {}, un = Array.isArray(odds.unmatched) ? odds.unmatched.find((u) => isNum(u.price) !== null) : null;
      calendar(host, {
        events: k.events.slice(0, 8).map((e) => ({ at: e.at, event: e.event, price: e.markets[0] ? F.pct(e.markets[0].price, 0) : null, title: e.markets[0] ? e.markets[0].question : "" })), none: k.say("odds.none"),
        market: un ? { question: un.question, outcome: un.outcome || "Yes", price: un.price, resolves: un.resolves, title: k.say("odds.price", { p: F.pct(un.price, 1) }) + " " + k.say("odds.unmatched") } : null,
      });
      k.note("cal", "");
    },
  };

  function strip(k) {
    const m = k.macro, P = (m.futures && m.futures.products) || {}, C = m.commodities || {}, curve = (m.rates && m.rates.curve) || [], of = (t) => curve.find((r) => r[0] === t), a = of("2year"), b = of("10year");
    const run = (x, at) => (live(x) ? { vals: k.points(x.spark), chg: x.chg1, day: x.last[0], at, label: x.spark.length + " sessions" } : null);
    const gap = (i) => (a && b && isNum(a[i]) !== null && isNum(b[i]) !== null ? (b[i] - a[i]) * 100 : null);
    const ys = b ? [b[1], b[3], b[5]].filter((v) => isNum(v) !== null) : [], gs = [gap(1), gap(3), gap(5)], big = Math.max(50, ...gs.map((v) => Math.abs(v || 0)));
    const fx = k.live && k.live.fx ? k.live.fx.EURUSD : null, bt = k.live && k.live.crypto ? k.live.crypto["BTC-USD"] : null;
    const cells = {
      es: run(P.ES), gc: run(P.GC), wti: run(C.wti), eur: run(m.fx && m.fx.pairs && m.fx.pairs.EURUSD, live(fx) ? fx.at : null), btc: run(m.crypto && m.crypto.BTC, live(bt) ? bt.at : null),
      ty: ys.length ? { day: b[2], label: "10-year yield now, a month ago and a year ago: " + ys.map((v) => F.px(v, 2) + "%").join(", "), rule: { lo: Math.floor(Math.min(...ys) * 2) / 2, hi: Math.ceil(Math.max(...ys) * 2) / 2, v: b[1], refs: [{ v: b[3], tall: 9 }, { v: b[5], tall: 9 }], ticks: 20, major: 10 } } : null,
      sp: gs[0] === null ? null : { day: k.session, label: "2s10s now, a month ago and a year ago: " + gs.filter((v) => v !== null).map((v) => F.signed(v, 0) + " bp").join(", "), rule: { lo: -big * 1.1, hi: big * 1.1, v: gs[0], from: 0, tone: "ice", refs: [{ v: gs[1], tall: 9 }, { v: gs[2], tall: 9 }], ticks: 20, major: 10 } },
    };
    for (const [id, d] of Object.entries(cells)) {
      const cell = document.getElementById("mcH-" + id);
      if (!cell || !d) continue;
      hero(cell, d);
      cell.querySelector(".mc-cs").textContent = d.at ? F.time(d.at) : d.day && d.day !== k.session ? F.day(d.day) : "";
    }
  }

  const paint = (id, host, k) => { if (host && VIEWS[id]) VIEWS[id](host, k); };
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxMacro: Object.freeze({ paint, strip }) }));
})();
