(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxMarket) return;
  const { h, s, F, isNum, DASH } = UI;
  const { stage, svgIn, halo, beam, point, pathOf, fade, nextId, fig, rule, spark, spectrum, emission, toneOf, hue, hot, ink, rgba, clamp, f1 } = L;
  const usd = F.unit.of("moneyCompact", { dp: "short" });
  const usdS = F.unit.of("moneyCompact", { dp: "short", signed: true });
  const column = (u, k) => {
    const c = u && u.cols && Array.isArray(u.cols[k]) ? u.cols[k] : null, unit = u && u.units && Array.isArray(u.units[k]) ? u.units[k][1] : 1;
    return c ? c.map((v) => (isNum(v) === null ? null : v / unit)) : [];
  };

  function dial(kind, d) {
    const el = h("span", { class: "lx-plot mk-hc-i", "data-i": kind });
    const draw = {
      path: () => spark(el, d.vals, { tone: toneOf(d.v), w: d.lead ? 1.7 : 1.4, k: d.lead ? 0.9 : 0.6, ref: 0, area: d.lead ? 0.2 : 0.12, r: d.lead ? 2.6 : 2, right: 7, top: 4, bottom: 3, label: d.label }),
      cap: () => rule(el, { lo: -25, hi: 25, v: d.v * 100, from: 0, tone: toneOf(d.v), k: 0.5 + Math.min(0.5, Math.abs(d.v) * 4), ticks: 50, major: 25, tall: 14, label: d.label }),
      parity: () => rule(el, { lo: 0, hi: 2, v: d.v, tone: "white", k: 0.8, refs: [{ v: 1, tall: 12 }], ticks: 40, major: 20, tall: 14, label: d.label }),
      names: () => spectrum(el, column(d.uni, "tilt"), { label: d.label }),
      vols: () => emission(el, column(d.uni, "iv30"), { lo: 0.1, hi: 2, log: true, v: d.v, label: d.label }),
      rank: () => rule(el, { lo: 0, hi: 1, v: d.v, from: 0, tone: "ice", k: 0.6, ticks: 50, major: 25, tall: 14, label: d.label }),
    }[kind];
    return { el, draw };
  }

  function tide(host, v, o) {
    const n = v.t.length, X = o.x;
    const pts = v.t.map((_, i) => ({ i, c: isNum(v.call[i]), p: isNum(v.put[i]) })).filter((q) => q.c !== null && q.p !== null);
    if (pts.length < 2) return null;
    return stage(host, (el, W, H) => {
      const C = window.FlowsUI.chart, wide = W >= 560, gut = wide ? 118 : 94, x1 = W - gut, yT = 12, yB = H - 24;
      const all = pts.flatMap((q) => [q.c, q.p]).concat(0), top = Math.max(...all), low = Math.min(...all), pad = (top - low) * 0.05 || 1;
      const hi = top + pad, lo = low - pad, ox = (i) => (typeof X[i] === "number" ? X[i] : i);
      const px = (i) => (ox(i) - ox(0)) / ((ox(n - 1) - ox(0)) || 1) * x1, py = (q) => yT + (hi - q) / (hi - lo) * (yB - yT);
      const svg = svgIn(el, W, H, o.label);
      let last = -99;
      for (const t of o.ticks || []) {
        const x = (t.v - ox(0)) / ((ox(n - 1) - ox(0)) || 1) * x1;
        if (x < 20 || x > x1 - 14 || x - last < 44) continue;
        last = x;
        s("path", { class: "lx-hair", d: `M${Math.round(x) + 0.5} ${yT}V${yB + 4}` }, svg);
        s("text", { class: "lx-tx-3", x: f1(x), y: H - 7, "text-anchor": "middle", text: t.label }, svg);
      }
      for (const q of C.niceTicks(lo, hi, H > 320 ? 5 : 3)) {
        const y = Math.round(py(q)) + 0.5;
        if (y < yT + 8 || y > yB - 2) continue;
        s("path", { class: q === 0 ? "lx-rule-l" : "lx-hair", d: `M0 ${y}H${x1}` }, svg);
        const hit = pts.some((z, i) => i && px(pts[i - 1].i) < 70 && ["c", "p"].some((w) => { const a = py(pts[i - 1][w]), b = py(z[w]); return Math.min(a, b) < y - 1 && Math.max(a, b) > y - 18; }));
        if (q === 0) s("text", { class: "lx-tx-3", x: x1 - 6, y: y - 5, "text-anchor": "end", text: "0" }, svg);
        else if (!hit) s("text", { class: "lx-tx-3", x: 14, y: y - 5, text: usdS(q) }, svg);
      }
      const quads = { up: "", down: "" }, rays = { up: [], down: [] }, big = Math.max(...pts.map((q) => Math.abs(q.c - q.p))) || 1;
      const P = pts.map((q) => ({ x: px(q.i), c: py(q.c), p: py(q.p), net: q.c - q.p }));
      const poly = (list) => "M" + list.map((q) => f1(q[0]) + " " + f1(q[1])).join("L") + "Z";
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], tone = (z) => (z >= 0 ? "up" : "down");
        if (a.net * b.net >= 0) { quads[tone(a.net + b.net)] += poly([[a.x, a.c], [b.x, b.c], [b.x, b.p], [a.x, a.p]]); continue; }
        const u = a.net / (a.net - b.net), m = [a.x + (b.x - a.x) * u, a.c + (b.c - a.c) * u];
        quads[tone(a.net)] += poly([[a.x, a.c], m, [a.x, a.p]]);
        quads[tone(b.net)] += poly([m, [b.x, b.c], [b.x, b.p]]);
      }
      const defs = svg.querySelector("defs") || s("defs", null, svg);
      for (const tone of ["up", "down"]) {
        if (!quads[tone]) continue;
        const id = nextId("t"), g = s("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: 0, x2: x1, y1: 0, y2: 0 }, defs);
        s("stop", { offset: 0, "stop-color": hue(tone), "stop-opacity": 0.03 }, g);
        s("stop", { offset: 1, "stop-color": hue(tone), "stop-opacity": 0.2 }, g);
        s("path", { d: quads[tone], fill: `url(#${id})` }, svg);
      }
      P.forEach((q, i) => {
        if (i === P.length - 1) return;
        const tone = q.net >= 0 ? "up" : "down", k = Math.min(3, Math.floor(4 * Math.abs(q.net) / big));
        (rays[tone][k] = rays[tone][k] || []).push(`M${f1(q.x)} ${f1(q.c)}V${f1(q.p)}`);
      });
      for (const tone of ["up", "down"]) rays[tone].forEach((d, k) => { if (d) s("path", { d: d.join(""), stroke: hue(tone), "stroke-width": 1, "stroke-opacity": [0.1, 0.18, 0.28, 0.4][k], fill: "none" }, svg); });
      const e = P[P.length - 1], net = pts[pts.length - 1].c - pts[pts.length - 1].p, tn = toneOf(net);
      beam(svg, pathOf(P.map((q) => [q.x, q.c])), { tone: "up", w: 1.7, k: 0.7 });
      beam(svg, pathOf(P.map((q) => [q.x, q.p])), { tone: "down", w: 1.7, k: 0.7 });
      beam(svg, `M${f1(e.x)} ${f1(e.c)}V${f1(e.p)}`, { tone: tn, w: 2.2, k: 1, cap: "butt" });
      point(svg, e.x, e.c, { tone: "up", r: 3, k: 1 });
      point(svg, e.x, e.p, { tone: "down", r: 3, k: 1 });
      const tags = [{ y: e.c, k: "Calls", v: pts[pts.length - 1].c, t: "up" }, { y: e.p, k: "Puts", v: pts[pts.length - 1].p, t: "down" }, { y: (e.c + e.p) / 2, k: "Net", v: net, t: tn, net: true }];
      C.spread(tags, wide ? 38 : 32, yT + 14, yB - 16);
      for (const t of tags) {
        const g = s("g", null, svg);
        s("text", { class: "lx-tx-2", x: x1 + 14, y: f1(t.y - 5), text: t.k }, g);
        s("text", { class: "lx-tag" + (t.net ? " is-net" : ""), "data-tone": t.net ? t.t : null, x: x1 + 14, y: f1(t.y + (t.net ? 13 : 10)), text: usdS(t.v) }, g);
      }
      C.scrub(el, svg, {
        xs: P.map((q) => q.x), top: yT, bottom: yB, label: o.label,
        onMove: (i) => {
          const q = pts[i], w = P[i];
          return {
            parts: [C.part(o.clock(v.t[q.i]), "k"), C.part("Calls", "k"), h("b", { "data-tone": "up" }, usdS(q.c)), C.part("Puts", "k"), h("b", { "data-tone": "down" }, usdS(q.p)), C.part("Net", "k"), h("b", { "data-tone": toneOf(q.c - q.p) }, usdS(q.c - q.p))],
            dots: [{ x: w.x, y: w.c, color: "--up" }, { x: w.x, y: w.p, color: "--down" }],
          };
        },
      });
    });
  }

  function year(host, ledger, live) {
    const cols = ledger && Array.isArray(ledger.cols) ? ledger.cols : [], di = cols.indexOf("d"), ni = cols.indexOf("net");
    const days = ledger && ledger.status === "ok" && Array.isArray(ledger.days) && di >= 0 && ni >= 0 ? ledger.days.map((r) => ({ d: r[di], net: isNum(r[ni]) })).filter((r) => r.net !== null) : [];
    if (days.length < 20) { host.replaceChildren(); host.hidden = true; return; }
    host.hidden = false;
    const past = days[days.length - 1], run = live && isNum(live.net) !== null && live.day && live.day > past.d;
    const rows = run ? days.concat({ d: live.day, net: live.net, run: true }) : days, at = rows[rows.length - 1];
    const under = rows.filter((r) => r.net < at.net).length, over = rows.length - under - 1, sold = under < over;
    const place = (sold ? under : over) + 1, th = place + (place % 100 > 10 && place % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][place % 10] || "th");
    const said = (place === 1 ? "The most " : th + " most ") + (sold ? "sold" : "bought") + " of " + rows.length + " sessions" + (at.run ? ", so far" : "");
    const plot = h("div", { class: "lx-plot mk-yr-p" });
    host.replaceChildren(h("div", { class: "lx-lead mk-yr-h" }, h("span", { class: "lx-lead-k" }, "Net tide by session"), h("b", { class: "mk-yr-s", "data-tone": sold ? "down" : "up" }, said)), plot);
    stage(plot, (el, W, H) => {
      const svg = svgIn(el, W, H, "Net tide at the close of the last " + days.length + " sessions. " + F.day(at.d) + " " + usdS(at.net) + ": " + said + ".");
      const pitch = Math.max(2, (W - 10) / rows.length), shown = rows.slice(-Math.floor((W - 10) / pitch)), bw = pitch >= 6 ? 3 : pitch >= 3 ? 2 : 1;
      const x0 = W - 6 - shown.length * pitch, x = (i) => Math.round(x0 + i * pitch), foot = 16, nets = shown.map((r) => r.net), hi = Math.max(0, ...nets), lo = Math.min(0, ...nets);
      const y = (q) => Math.round(3 + (hi - q) / ((hi - lo) || 1) * (H - foot - 6)) + 0.5, zero = y(0);
      const top = nets.map(Math.abs).sort((a, b) => a - b)[Math.floor(0.98 * (nets.length - 1))] || 1, bins = new Map();
      let month = shown[0].d.slice(0, 7), lastX = -99;
      shown.forEach((r, i) => {
        const k = Math.min(3, Math.floor(4 * Math.min(1, Math.abs(r.net) / top))), key = (r.net >= 0 ? "up" : "down") + k, end = y(r.net);
        if (!r.run) bins.set(key, (bins.get(key) || "") + `M${x(i) + bw / 2} ${zero}V${Math.abs(end - zero) < 1 ? zero + (r.net >= 0 ? -1 : 1) : end}`);
        const mo = r.d.slice(0, 7);
        if (mo === month) return;
        month = mo;
        if (x(i) - lastX < 46 || x(i) > W - 26 || x(i) < 16) return;
        lastX = x(i);
        s("text", { class: "lx-tx-3", x: x(i), y: H - 3, "text-anchor": "middle", text: F.day(r.d).split(" ")[0] }, svg);
      });
      for (const [key, d] of bins) s("path", { d, fill: "none", stroke: key.endsWith("3") ? hot(key.slice(0, -1)) : hue(key.slice(0, -1)), "stroke-width": bw, "stroke-opacity": [0.3, 0.5, 0.74, 1][Number(key.slice(-1))] }, svg);
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, svg);
      s("path", { class: "lx-ref", d: `M0 ${y(at.net)}H${W}` }, svg);
      if (at.run) beam(svg, `M${x(shown.length - 1) + bw / 2} ${zero}V${y(at.net)}`, { tone: toneOf(at.net), w: bw + 1, k: 1, cap: "butt" });
    });
  }

  const SHORT = { "Consumer Cyclical": "Cyclicals", "Consumer Defensive": "Defensives", "Communication Services": "Comms", "Financial Services": "Financials", "Basic Materials": "Materials" };
  function breadth(host, m, uni, impact, day, sectors) {
    const b = m.breadth || {}, p = m.premium || {}, bull = isNum(b.bull), bear = isNum(b.bear), flat = isNum(b.flat), share = isNum(p.topShare);
    const tilts = column(uni, "tilt"), out = [];
    out.push(h("div", { class: "mk-br-n" }, h("span", null, fig(bear === null ? DASH : String(bear), { size: "l", tone: "down" }), " sold"), flat ? h("span", { class: "mk-br-z" }, flat + " level") : null, h("span", null, "bought ", fig(bull === null ? DASH : String(bull), { size: "l", tone: "up" }))));
    const sp = h("div", { class: "lx-plot mk-br-s" });
    out.push(sp);
    const jobs = [() => spectrum(sp, tilts, { label: "Every screened name by net over gross premium, most sold first. " + bear + " sold, " + bull + " bought." })];
    const wide = Math.max(Math.abs(isNum(b.tilt) || 0), Math.abs(isNum(p.tilt) || 0)) > 0.5 ? 1 : 0.5;
    for (const [k, v, note] of [["By names", isNum(b.tilt), "Net bought names less net sold names, over their sum"], ["By dollars", isNum(p.tilt), "Net premium of the bought names less the sold names, over their sum"]]) {
      const el = h("span", { class: "lx-plot mk-br-r" });
      out.push(h("div", { class: "mk-br-w", title: note }, h("span", null, k), el, fig(v === null ? DASH : F.signed(v, 2), { size: "s", tone: v === null ? null : toneOf(v) })));
      jobs.push(() => rule(el, { lo: -wide, hi: wide, v, from: 0, tone: toneOf(v), k: 0.8, ticks: 40, major: 20, tall: 13, label: k + " " + (v === null ? "not measured" : F.signed(v, 3)) }));
    }
    const rows = impact && impact.status === "ok" && Array.isArray(impact.rows) ? impact.rows.filter((r) => r && r.t && isNum(r.netPrem) !== null) : [];
    const ups = rows.filter((r) => r.netPrem > 0).sort((x, y) => y.netPrem - x.netPrem), downs = rows.filter((r) => r.netPrem < 0).sort((x, y) => x.netPrem - y.netPrem);
    if (ups.length || downs.length) {
      const top = Math.max(...rows.map((r) => Math.abs(r.netPrem))), list = h("div", { class: "mk-bf", role: "list", "aria-label": "Names with the largest net premium" });
      const side = (r, tone) => (r ? h("a", { class: "mk-bf-c is-" + tone, role: "listitem", href: "/flows/ticker/?t=" + encodeURIComponent(r.t), "aria-label": r.t + " net premium " + usdS(r.netPrem) },
        h("b", null, r.t), h("i", { "aria-hidden": "true" }, h("em", { "data-tone": tone, style: { width: f1(Math.max(2, Math.abs(r.netPrem) / top * 100)) + "%", "--k": (0.3 + 0.7 * Math.abs(r.netPrem) / top).toFixed(2) } })), h("span", null, usd(Math.abs(r.netPrem)))) : h("span", { class: "mk-bf-c" }));
      for (let i = 0; i < Math.max(ups.length, downs.length); i++) list.append(side(downs[i], "down"), side(ups[i], "up"));
      out.push(h("div", { class: "lx-lead mk-br-h" }, h("span", { class: "lx-lead-k" }, "Largest net premium"), h("span", { class: "lx-lead-r", title: "The five largest names' share of all net premium moved" }, share === null ? (day ? F.day(day) : "") : ["top five ", h("b", null, F.pct(share, 0))])), list);
    }
    const secs = (sectors || []).filter((q) => q && q.name && isNum(q.net) !== null).sort((x, y) => y.net - x.net);
    if (secs.length > 2) {
      const hi = Math.max(0, ...secs.map((q) => q.net)), lo = Math.min(0, ...secs.map((q) => q.net)), span = hi - lo || 1, top = Math.max(hi, -lo) || 1, zero = -lo / span;
      out.push(h("div", { class: "mk-br-x" }, h("div", { class: "lx-lead mk-br-h" }, h("span", { class: "lx-lead-k" }, "Net premium by sector")), h("div", { class: "mk-sc", role: "list", "aria-label": "Net premium by sector" },
        secs.map((q) => h("div", { class: "mk-sc-r", role: "listitem", "data-tone": toneOf(q.net) }, h("span", { title: q.name }, SHORT[q.name] || q.name),
          h("i", { "aria-hidden": "true", style: { "--z": zero.toFixed(4) } }, h("em", { style: { left: f1((q.net < 0 ? (q.net - lo) / span : zero) * 100) + "%", width: f1(Math.max(0.6, Math.abs(q.net) / span * 100)) + "%", "--k": (0.3 + 0.7 * Math.abs(q.net) / top).toFixed(2) } })), h("span", null, usdS(q.net)))))));
    }
    host.replaceChildren(...out);
    for (const j of jobs) j();
  }

  function prints(host, m, uni) {
    const p = m.premium || {}, r = m.pcr || {}, a = m.aggressor || {}, vol = m.vol || {}, two = (v) => (isNum(v) === null ? DASH : v.toFixed(2));
    const pos = isNum(p.netPositive), neg = isNum(p.netNegative), top = Math.max(pos || 0, neg || 0) * 1.08;
    const cells = [
      { k: "Net by name", v: usdS(p.net), t: toneOf(p.net), n: p.priced, i: pos === null || neg === null ? null : (el) => tug(el, neg, pos, top), title: "Net premium summed over names, not the market tide" },
      { k: "Puts per call", v: two(r.volume), n: r.quotedVolume, i: isNum(r.volume) === null ? null : (el) => rule(el, { lo: 0, hi: 2, v: r.volume, tone: "white", k: 0.8, refs: [{ v: 1, tall: 11 }], ticks: 40, major: 20, tall: 15, ends: ["0", "2", "1"], label: "Put contracts per call contract, parity at 1" }), title: "Put contracts per call contract, screened names" },
      { k: "Put $ per call $", v: two(r.premium), n: r.quotedPremium, i: isNum(r.premium) === null ? null : (el) => rule(el, { lo: 0, hi: 2, v: r.premium, tone: "white", k: 0.8, refs: [{ v: 1, tall: 11 }], ticks: 40, major: 20, tall: 15, ends: ["0", "2", "1"], label: "Put premium per call premium, parity at 1" }), title: "Put premium per dollar of call premium, screened names" },
      { k: "Calls lifted", v: F.pct(a.callLift, 1), n: a.quoted, i: isNum(a.callLift) === null ? null : (el) => half(el, a.callLift), title: "Share of sided call volume that traded at the offer" },
      { k: "Puts lifted", v: F.pct(a.putLift, 1), n: a.quoted, i: isNum(a.putLift) === null ? null : (el) => half(el, a.putLift), title: "Share of sided put volume that traded at the offer" },
      { k: "IV 30d, every name", v: F.pct(vol.iv30dMedian, 1), n: vol.iv30dQuoted, i: isNum(vol.iv30dMedian) === null ? null : (el) => emission(el, column(uni, "iv30"), { lo: 0.1, hi: 2, log: true, v: vol.iv30dMedian, ends: [[0.1, "10%"], [0.5, "50%"], [2, "200%"]], label: "30-day implied volatility of every screened name, the median marked" }), title: "Median 30-day implied volatility" },
      { k: "IV rank median", v: F.pct(vol.ivRankMedian, 1), n: vol.ivRankQuoted, i: isNum(vol.ivRankMedian) === null ? null : (el) => rule(el, { lo: 0, hi: 1, v: vol.ivRankMedian, tone: "ice", k: 0.8, refs: [{ v: 0.5, tall: 11 }], ticks: 40, major: 20, tall: 15, ends: ["0", "100%", "50%"], label: "Median IV rank on a scale of 0 to 100%" }), title: "Median IV rank" },
    ];
    const jobs = [];
    host.replaceChildren(h("div", { class: "mk-pr" }, cells.map((c) => {
      const el = h("span", { class: "lx-plot mk-pr-i" }), none = isNum(c.n) === 0;
      if (c.i && !none) jobs.push(() => c.i(el));
      return h("div", { class: "mk-pr-c", title: c.title + (isNum(c.n) ? ", " + c.n + " names measured" : "") }, h("span", { class: "mk-pr-k" }, c.k), fig(none ? DASH : c.v, { size: "m", tone: c.t }), el);
    })));
    for (const j of jobs) j();
  }

  function tug(host, sold, bought, top) {
    stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, usd(sold) + " net premium in names sold against " + usd(bought) + " in names bought"), mid = Math.round(W / 2) + 0.5, y = H - 21;
      s("path", { class: "lx-rule-l", d: `M0 ${H - 13.5}H${W}` }, svg);
      beam(svg, `M${mid - 2} ${y}H${f1(mid - sold / top * W / 2)}`, { tone: "down", w: 3, k: 0.8, cap: "butt" });
      beam(svg, `M${mid + 2} ${y}H${f1(mid + bought / top * W / 2)}`, { tone: "up", w: 3, k: 0.8, cap: "butt" });
      s("path", { class: "lx-rule-r", d: `M${mid} ${y - 7}V${H - 14}` }, svg);
      s("text", { class: "lx-tx-3", x: 0, y: H - 1.5, text: usd(sold) + " sold" }, svg);
      s("text", { class: "lx-tx-3", x: W, y: H - 1.5, "text-anchor": "end", text: usd(bought) }, svg);
    });
  }
  const half = (el, v) => rule(el, { lo: 0.3, hi: 0.7, v, from: 0.5, tone: v >= 0.5 ? "up" : "down", k: 0.8, ticks: 40, major: 20, tall: 15, ends: ["30%", "70%", "50%"], label: "Share at the offer on a scale of 30% to 70%, half marked" });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxMarket: Object.freeze({ dial, tide, year, breadth, prints, column }) }));
  void halo; void fade; void ink; void rgba;
})();
