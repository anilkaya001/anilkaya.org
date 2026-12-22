(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxHome) return;
  const { h, s, F, isNum, DASH, fmtSigned } = UI;
  const { stage, svgIn, beam, point, smooth, fig, rule, spark, spectrum, toneOf, hue, hot, clamp, f1, f3, fade, nextId } = L;
  const pct1 = (v) => F.pct(v, 1, true);
  const roomy = () => window.innerWidth >= 2000 && window.innerHeight >= 1100;

  function face(mod, key) {
    let f = mod.querySelector(":scope > .lx-face");
    if (!f) {
      f = h("div", { class: "lx-face" });
      mod.insertBefore(f, mod.querySelector(":scope > .hm-body"));
      mod.dataset.face = key;
    }
    return f;
  }
  function plain(mod) {
    const f = mod && mod.querySelector(":scope > .lx-face");
    if (f) { f.remove(); delete mod.dataset.face; }
  }

  function dial(button, key) {
    let d = button.querySelector(":scope > .lx-plot");
    if (!d) { d = h("span", { class: "lx-plot hm-kpi-i", "data-kpi-i": key }); button.append(d); }
    return d;
  }

  function kpis(o) {
    const bias = document.getElementById("hmKpiBias"), br = document.getElementById("hmKpiBreadth"), pc = document.getElementById("hmKpiPc");
    if (bias && o.bias !== null) {
      const v = o.bias * 100;
      rule(dial(bias, "bias"), { lo: -25, hi: 25, v, from: 0, tone: toneOf(v), k: 0.4 + Math.min(0.6, Math.abs(v) / 15), ticks: 50, major: 25, tall: 14,
        ends: roomy() ? ["\u221225%", "+25%", "0"] : null, label: "Flow bias on a scale of 25% a side" });
    }
    if (br && Array.isArray(o.tilt) && o.tilt.some((x) => isNum(x) !== null)) {
      spectrum(dial(br, "breadth"), o.tilt, { label: "Every screened name by net over gross premium, most sold first" });
    }
    if (pc && o.pc && isNum(o.pc.now) !== null) {
      const { now, mean, sd } = o.pc;
      const band = isNum(mean) !== null && isNum(sd) !== null ? [mean - sd, mean + sd] : null;
      rule(dial(pc, "pc"), { lo: 0.4, hi: 1.2, v: now, tone: isNum(mean) === null ? "white" : now < mean ? "up" : "down", k: 0.8, band, refs: band ? [{ v: mean, tall: 7 }] : [],
        ticks: 40, major: 10, tall: 14, ends: roomy() ? ["0.4", "1.2", "year mean", mean] : null, label: "Put to call volume against the year's mean and one standard deviation" });
    }
  }

  const headRow = (words, cls) => h("div", { class: "lx-th " + cls, "aria-hidden": "true" }, words.map((w) => h("span", null, w)));

  const track = (host, values, up, label) => spark(host, values, { tone: "white", w: 1.15, k: 0.3, endTone: up ? "up" : "down", r: 1.8, right: 4, top: 4, bottom: 4, label });

  function sectors(mod, rows) {
    const f = face(mod, "lean");
    f.replaceChildren();
    const host = h("div", { class: "lx-plot hm-emit" });
    f.append(host);
    const known = rows.filter((r) => r.v !== null);
    const label = "Sector lean. " + known.map((r) => r.name + " " + r.said).join(", ") + ".";
    stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, label), n = rows.length, pitch = W / n;
      const hi = Math.max(0, ...known.map((r) => r.v)), lo = Math.min(0, ...known.map((r) => r.v)), top = Math.max(hi, -lo) || 1;
      const lab = 16, y0 = 15, y1 = H - lab - 14, zero = y0 + (hi / ((hi - lo) || 1)) * (y1 - y0), per = (y1 - y0) / ((hi - lo) || 1);
      const wide = pitch >= 62, bw = Math.min(wide ? 34 : 20, pitch * 0.62);
      s("path", { class: "lx-hair", d: `M0 ${f1(zero)}H${W}` }, svg);
      rows.forEach((r, i) => {
        const cx = pitch * (i + 0.5), g = s("g", null, svg);
        s("title", { text: r.title }, g);
        s("rect", { x: f1(i * pitch), y: 0, width: f1(pitch), height: H, fill: "transparent" }, g);
        s("text", { class: "lx-tx-2", x: f1(cx), y: H - 3, "text-anchor": "middle", text: wide ? r.name : r.etf }, g);
        if (r.v === null) { s("text", { class: "lx-tx-3", x: f1(cx), y: f1(zero - 6), "text-anchor": "middle", text: DASH }, g); return; }
        const tone = toneOf(r.v), y = zero - r.v * per, k = Math.abs(r.v) / top, up = r.v >= 0;
        if (Math.abs(y - zero) > 1.5) {
          const id = nextId("s"), defs = svg.querySelector("defs") || s("defs", null, svg);
          const lg = s("linearGradient", { id, x1: 0, x2: 0, y1: up ? 1 : 0, y2: up ? 0 : 1 }, defs);
          s("stop", { offset: 0, "stop-color": hue(tone), "stop-opacity": 0.03 }, lg);
          s("stop", { offset: 1, "stop-color": hue(tone), "stop-opacity": f3(0.16 + 0.34 * k) }, lg);
          s("rect", { x: f1(cx - bw / 2), y: f1(Math.min(y, zero)), width: f1(bw), height: f1(Math.abs(y - zero)), fill: `url(#${id})` }, g);
        }
        beam(g, `M${f1(cx - bw / 2)} ${f1(y)}H${f1(cx + bw / 2)}`, { tone, w: 1.6, k: 0.25 + 0.75 * k, cap: "butt" });
        s("text", { class: "lx-tx-" + (tone === "flat" ? "2" : tone), x: f1(cx), y: f1(up ? y - 6 : y + 13), "text-anchor": "middle", text: r.short }, g);
      });
    });
  }

  const TENORS = [["v1", 1], ["v5", 5], ["v7", 7], ["v14", 14], ["v30", 30], ["v60", 60], ["v90", 90], ["v180", 180], ["v365", 365]];
  function vol(mod, live, night) {
    const idx = live && live.index && typeof live.index === "object" ? live.index : null;
    const nightly = night && night.volCurve && night.volCurve.byIndex ? night.volCurve.byIndex : null;
    const read = (t) => {
      const a = idx && idx[t] && idx[t].status === "ok" ? TENORS.map(([k, d]) => [d, isNum(idx[t][k])]) : null;
      const b = nightly && nightly[t] && nightly[t].status === "ok" ? nightly[t].tenors.map((d, i) => [d, isNum(nightly[t].iv[i])]) : null;
      return (a || b || []).filter((p) => p[1] !== null);
    };
    const rows = [["SPY", "white", 1], ["QQQ", "ice", 0.4], ["IWM", "amber", 0.4]].map(([t, tone, k]) => ({ t, tone, k, p: read(t) })).filter((r) => r.p.length > 2);
    if (!mod || !rows.length) { plain(mod); return; }
    const lead = rows[0], iv = (lead.p.find((p) => p[0] === 30) || lead.p[0])[1];
    const rv = idx && idx[lead.t] ? isNum(idx[lead.t].rv) : nightly && nightly[lead.t] ? isNum(nightly[lead.t].rv20) : null;
    const f = face(mod, "vol");
    f.replaceChildren(
      h("div", { class: "lx-lead" }, fig(F.pct(iv, 1), { size: "m" }), h("span", { class: "lx-lead-k", title: lead.t + " implied volatility over the next 30 days" }, lead.t + " 30d"),
        rv === null ? null : h("span", { class: "lx-lead-r", title: lead.t + " realised volatility over the last month" }, "RV ", h("b", null, F.pct(rv, 1)))));
    const host = h("div", { class: "lx-plot lx-bleed hm-term" });
    f.append(host);
    stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, rows.map((r) => r.t + " implied volatility from " + F.pct(r.p[0][1], 1) + " at " + r.p[0][0] + " day to " + F.pct(r.p[r.p.length - 1][1], 1) + " at a year").join("; "));
      const all = rows.flatMap((r) => r.p.map((p) => p[1])), lo = Math.min(...all), hi = Math.max(...all);
      const x0 = 14, x1 = W - 40, y0 = 8, y1 = H - 20;
      const X = (d) => x0 + (Math.log(d + 2) - Math.log(3)) / (Math.log(367) - Math.log(3)) * (x1 - x0);
      const Y = (v) => y1 - (v - lo) / ((hi - lo) || 1) * (y1 - y0);
      for (const [d, t] of [[1, "1d"], [7, "7"], [30, "30"], [90, "90"], [365, "1y"]]) {
        s("path", { class: "lx-hair", d: `M${Math.round(X(d)) + 0.5} ${y0}V${H - 15}` }, svg);
        s("text", { class: "lx-tx-3", x: f1(X(d)), y: H - 4, "text-anchor": "middle", text: t }, svg);
      }
      const ends = rows.map((r) => ({ r, y: Y(r.p[r.p.length - 1][1]) })).sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 12) ends[i].y = ends[i - 1].y + 12;
      for (const r of rows.slice().reverse()) {
        beam(svg, smooth(r.p.map((p) => [X(p[0]), Y(p[1])])), { tone: r.tone, w: r.k > 0.5 ? 1.6 : 1.1, k: r.k * 0.7 });
        if (r.k > 0.5) { const at = r.p.find((p) => p[0] === 30); if (at) point(svg, X(at[0]), Y(at[1]), { tone: "white", r: 2.2 }); }
      }
      for (const e of ends) s("text", { class: e.r.k > 0.5 ? "lx-tx-1" : "lx-tx-2", x: x1 + 6, y: f1(e.y + 3.5), text: e.r.t }, svg);
    });
  }

  function changed(mod, track) {
    const names = track && Array.isArray(track.names) ? track.names : [];
    const c = track && track.change && typeof track.change === "object" ? track.change : null;
    const pts = names.filter((n) => n && n.d1 && isNum(n.d1.v) !== null && isNum(n.last) !== null).map((n) => ({ t: n.t, now: n.last, was: n.last - n.d1.v, x: n.d1.cross || null }));
    if (!mod || !c || !pts.length) { plain(mod); return; }
    const cr = c.crossings || {};
    const f = face(mod, "chg");
    const row = (v, k) => h("span", { class: "lx-pair" }, h("b", null, isNum(v) === null ? DASH : String(v)), " " + k);
    const host = h("div", { class: "lx-plot hm-field" });
    f.replaceChildren(h("div", { class: "hm-field-id" }, fig(String(isNum(cr.flipped) === null ? DASH : cr.flipped), { size: "l" }), h("span", { class: "lx-lead-k" }, "changed side"),
      h("span", { class: "hm-field-s" }, row(cr.cleared, "cleared"), row(cr.faded, "faded"), row(c.moved, "moved"))), host);
    stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, pts.length + " names by score, the previous session across and this session up. " + (isNum(cr.flipped) || 0) + " changed side.");
      const m = 1, X = (v) => m + (v + 100) / 200 * (W - 2 * m), Y = (v) => H - m - (v + 100) / 200 * (H - 2 * m);
      const zx = Math.round(X(0)) + 0.5, zy = Math.round(Y(0)) + 0.5;
      s("rect", { class: "hm-field-q", x: 0.5, y: 0.5, width: zx - 0.5, height: zy - 0.5 }, svg);
      s("rect", { class: "hm-field-q", x: zx, y: zy, width: W - zx - 0.5, height: H - zy - 0.5 }, svg);
      s("path", { class: "lx-rule-l", d: `M0 ${zy}H${W}M${zx} 0V${H}` }, svg);
      s("path", { class: "lx-ref", d: `M0 ${H}L${W} 0` }, svg);
      for (const p of pts.filter((q) => q.x !== "flipped")) s("circle", { class: "hm-field-d", cx: f1(X(p.was)), cy: f1(Y(p.now)), r: 1.1 }, svg);
      for (const p of pts.filter((q) => q.x === "flipped")) {
        const tone = p.now > 0 ? "up" : "down";
        const g = s("g", null, svg);
        s("title", { text: p.t + " " + fmtSigned(p.was) + " to " + fmtSigned(p.now) }, g);
        point(g, X(p.was), Y(p.now), { tone, r: 1.3, k: clamp(Math.abs(p.now - p.was) / 140, 0.15, 1) });
      }
    });
  }

  function pricedReports(events) {
    const out = new Map(), cal = (events && events.earningsCalendar) || {};
    const put = (part, day) => { for (const r of part && Array.isArray(part.rows) ? part.rows : []) if (r && isNum(r.em) !== null && r.em > 0) out.set(r.t + " " + (r.d || day), r.em); };
    put(cal.tonight, events && events.sessionDate);
    for (const day of Array.isArray(cal.sessions) ? cal.sessions : []) if (day) { put(day.premarket, day.date); put(day.afterhours, day.date); }
    return out;
  }

  function reporting(mod, events, today) {
    const priced = pricedReports(events);
    const rows = events && Array.isArray(events.rows) ? events.rows.filter((r) => r && r.t).map((r) => ({ t: r.t, d: r.d, em: priced.get(r.t + " " + r.d) ?? null })) : [];
    if (!mod || !rows.length) { plain(mod); return; }
    const f = face(mod, "events"), top = Math.max(0.01, ...rows.slice(0, 12).map((r) => r.em || 0));
    const list = h("div", { class: "hm-ap", role: "list", "aria-label": "Next reports with the move priced for each" });
    f.replaceChildren(list);
    let day = "";
    rows.slice(0, 14).forEach((r) => {
      const said = r.d === today ? "Today" : F.day(r.d), first = said !== day;
      day = said;
      const w = r.em === null ? 0 : clamp(r.em / top, 0.04, 1) * 100;
      list.append(h("a", { class: "hm-ap-r", role: "listitem", href: "/flows/ticker/?t=" + encodeURIComponent(r.t), "aria-label": r.t + " reports " + said + (r.em === null ? ", no move priced for the report yet" : ", options price " + F.pct(r.em, 1) + " either way") },
        h("span", { class: "hm-ap-d" }, first ? said : ""), h("b", { class: "hm-ap-t" }, r.t),
        h("span", { class: "hm-ap-b", "aria-hidden": "true" }, h("i", { style: { width: f1(w) + "%", "--k": f3(0.25 + 0.75 * (r.em || 0) / top) } })),
        h("span", { class: "hm-ap-v", title: r.em === null ? "Priced from five sessions before the report" : null }, r.em === null ? "\u2014" : "\u00b1" + F.pct(r.em, 1))));
    });
  }

  const FAMS = [["F", "Flow", true], ["P", "Positioning", true], ["D", "Path", true], ["O", "Quality", false], ["V", "Volatility", false]];
  function near(mod, watch, markOf) {
    const rows = watch && Array.isArray(watch.rows) ? watch.rows.filter((r) => r && r.t) : [];
    if (!mod || !rows.length || !rows[0].fam) { plain(mod); return; }
    const r = rows[0], f = face(mod, "near");
    const bars = L.fam(FAMS.map(([k, name, signed]) => { const v = isNum(r.fam[k]); return { k: name, v, signed, text: v === null ? DASH : signed ? fmtSigned(v) : String(v) }; }), "What pulls " + r.t + " each way");
    f.replaceChildren(h("a", { class: "hm-near-h", href: "/flows/ticker/?t=" + encodeURIComponent(r.t), title: "Score " + fmtSigned(r.s) + ", agreement " + (isNum(r.cnv) === null ? DASH : Math.round(r.cnv)) },
      markOf ? markOf(r.t) : null, h("b", null, r.t), h("span", { class: "hm-near-s" }, "score ", h("b", null, fmtSigned(r.s)))), bars);
  }

  function daily(plot, m, cur, usd) {
    const W = Math.max(160, Math.floor(plot.clientWidth)), H = Math.max(80, Math.floor(plot.clientHeight));
    const two = Boolean(m.index) && m.closes >= 2, wide = W - 78 >= 3 * m.days.length, pitch = wide ? Math.floor((W - 78) / m.days.length) : Math.max(2, Math.floor((W - 4) / m.days.length));
    const shown = m.days.slice(-Math.floor((W - 4) / pitch)), off = m.days.length - shown.length, n = shown.length, bw = pitch > 3 ? 2 : 1;
    const x0 = wide ? W - 78 - pitch * n : Math.max(2, Math.floor((W - pitch * n) / 2));
    const x = (i) => x0 + i * pitch, foot = 19, top = 24, bottom = H - foot;
    const cut = two ? Math.round(top + (bottom - top) * 0.6) : top, barTop = two ? cut + 6 : top;
    const nets = shown.map((d) => d.net), hi = Math.max(0, ...nets), lo = Math.min(0, ...nets), span = hi - lo || 1;
    const yn = (v) => Math.round(barTop + (hi - v) / span * (bottom - barTop)) + 0.5;
    const svg = svgIn(plot, W, H, ""), zero = yn(0);
    svg.setAttribute("aria-hidden", "true");
    let month = "", lastX = -99;
    shown.forEach((d, i) => {
      const mo = d.d.slice(0, 7);
      if (mo === month) return;
      const first = month === "";
      month = mo;
      if (first || x(i) - lastX < 46 || x(i) > W - 30 || x(i) < 24) return;
      lastX = x(i);
      s("path", { class: "lx-hair", d: `M${x(i) + 0.5} ${top - 6}V${bottom + 3}` }, svg);
      s("text", { class: "lx-tx-3", x: x(i), y: H - 6, "text-anchor": "middle", text: F.day(d.d).split(" ")[0] }, svg);
    });
    const peak = [...nets].map(Math.abs).sort((a, b) => a - b)[Math.floor(0.98 * (n - 1))] || 1;
    const bins = new Map();
    shown.forEach((d, i) => {
      const k = Math.min(3, Math.floor(4 * Math.min(1, Math.abs(d.net) / peak))), key = (d.net >= 0 ? "up" : "down") + k;
      const y = yn(d.net);
      bins.set(key, (bins.get(key) || "") + `M${x(i) + bw / 2} ${zero}V${Math.abs(y - zero) < 1 ? zero + (d.net >= 0 ? -1 : 1) : y}`);
    });
    for (const [key, d] of bins) {
      const tone = key.slice(0, -1), k = Number(key.slice(-1));
      s("path", { d, fill: "none", stroke: k === 3 ? hot(tone) : hue(tone), "stroke-width": bw, "stroke-opacity": [0.36, 0.56, 0.8, 1][k] }, svg);
    }
    s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, svg);
    const last = shown[n - 1];
    if (last.run) beam(svg, `M${x(n - 1) + bw / 2} ${zero}V${yn(last.net)}`, { tone: toneOf(last.net), w: bw + 1, k: 1, cap: "butt" });
    if (bottom - barTop > 58) {
      s("text", { class: "lx-tx-3", x: 14, y: barTop + 9, text: "+" + usd(hi) }, svg);
      s("text", { class: "lx-tx-3", x: 14, y: bottom - 1, text: usd(lo) }, svg);
    }
    if (two) {
      const cs = shown.map((d) => d.close).filter((v) => v !== null), a = Math.min(...cs), b = Math.max(...cs);
      const yc = (v) => cut - 8 - (v - a) / ((b - a) || 1) * (cut - 8 - top);
      const pts = shown.map((d, i) => [x(i) + bw / 2, d.close]).filter((p) => p[1] !== null).map((p) => [p[0], yc(p[1])]);
      const d = L.pathOf(pts), e = pts[pts.length - 1];
      s("path", { d: d + `L${f1(e[0])} ${cut}L${f1(pts[0][0])} ${cut}Z`, fill: fade(svg, "white", 0.09, 0, nextId("d")) }, svg);
      beam(svg, d, { tone: "white", w: 1.5, k: 0.6 });
      point(svg, e[0], e[1], { tone: "white", r: 2.4, k: 1 });
      const close = shown.filter((q) => q.close !== null).pop().close, end = !wide;
      const near = pts.filter((q) => q[0] > W - 86).map((q) => q[1]), over = Math.min(...near) - 8, under = Math.max(...near) + 15;
      const name = m.index.label.split(" ")[0] + " close";
      if (end) {
        const g = s("text", { class: "lx-tx-1", x: W - 14, y: f1(over > 28 ? over : under), "text-anchor": "end" }, svg);
        s("tspan", { class: "lx-tx-2", text: name + " " }, g);
        s("tspan", { text: F.px(close, 2) }, g);
      } else {
        s("text", { class: "lx-tx-3", x: f1(e[0] + 9), y: f1(e[1] - 3), text: name }, svg);
        s("text", { class: "lx-tx-1", x: f1(e[0] + 9), y: f1(e[1] + 11), text: F.px(close, 2) }, svg);
      }
    }
    const at = cur - off;
    if (at >= 0 && at < n) s("path", { class: "lx-rule-r", d: `M${x(at) + bw / 2} ${top - 6}V${bottom}` }, svg);
    return { n: m.days.length, at: (px) => clamp(off + Math.floor((px - x0) / pitch), off, m.days.length - 1) };
  }

  function split(mod, rows, floor) {
    if (!mod) return;
    const sum = { up: 0, down: 0, flat: 0 };
    for (const r of Array.isArray(rows) ? rows : []) {
      const x = r && (r.cp === "C" || r.cp === "P") ? F.askSplit(r) : null;
      if (!x) continue;
      sum.up += r.cp === "C" ? x.ask : x.bid;
      sum.down += r.cp === "C" ? x.bid : x.ask;
      sum.flat += x.none;
    }
    const all = sum.up + sum.down + sum.flat;
    if (!(all > 0)) { plain(mod); return; }
    const top = Math.max(sum.up, sum.down, sum.flat);
    face(mod, "net").replaceChildren(
      h("div", { class: "lx-lead" }, fig((floor ? "\u2265" : "") + F.money(all), { size: "m" }), h("span", { class: "lx-lead-k" }, "flagged premium")),
      h("div", { class: "lx-fam is-split", role: "list", "aria-label": "Flagged premium by lean" }, [["Bullish", "up"], ["Bearish", "down"], ["No side", "flat"]].map(([k, tone]) => h("span", { class: "lx-fam-r", role: "listitem" },
        h("span", { class: "lx-fam-k" }, k),
        h("span", { class: "lx-fam-b", "aria-hidden": "true" }, h("i", { "data-tone": tone, style: { left: "0", width: f1(Math.max(1, 100 * sum[tone] / top)) + "%", "--k": tone === "flat" ? "0.4" : f3(0.4 + 0.6 * sum[tone] / top) } })),
        h("span", { class: "lx-fam-v" }, F.money(sum[tone]))))));
  }

  const LINE = ["SPY", "QQQ", "IWM", "GLD", "SLV"];
  function line(rowsOf) {
    const hm = document.getElementById("hm");
    if (!hm) return;
    let bar = document.getElementById("hmIdx");
    if (!bar) {
      bar = h("nav", { class: "hm-idx", id: "hmIdx", "aria-label": "Index and metal funds" });
      const st = document.getElementById("hmStage");
      hm.insertBefore(bar, document.getElementById("hmPager") || st);
    }
    const rows = rowsOf(LINE).filter((v) => v.px !== null);
    const key = rows.map((v) => v.t).join();
    if (bar.dataset.key !== key) {
      bar.dataset.key = key;
      bar.replaceChildren(...rows.map((v) => h("a", { class: "hm-idx-i", href: "/flows/ticker/?t=" + v.t, "data-line": v.t },
        h("b", { class: "hm-idx-t" }, v.t), h("span", { class: "hm-idx-p" }), h("span", { class: "hm-idx-c" }), h("span", { class: "hm-idx-s lx-plot" }), h("span", { class: "hm-idx-m" }))));
    }
    for (const v of rows) {
      const a = bar.querySelector('[data-line="' + v.t + '"]'), p = a.children[1], c = a.children[2], sp = a.children[3];
      p.textContent = F.px(v.px);
      c.textContent = pct1(v.chg);
      c.dataset.tone = toneOf(v.chg);
      a.children[4].replaceChildren(...[v.net === null ? null : ["net ", F.money(v.net, true)], v.iv30 === null ? null : ["IV ", F.pct(v.iv30, 1)]].filter(Boolean).map(([k, t]) => h("span", null, k, h("b", null, t))));
      a.setAttribute("aria-label", v.t + " " + F.px(v.px) + ", " + pct1(v.chg) + " on the day");
      if (v.spark && v.spark.length > 1) spark(sp, v.spark, { tone: "white", w: 1.2, k: 0.35, ref: v.intraday ? v.prev : null, endTone: toneOf(v.chg), r: 1.9, top: 5, bottom: 5 });
    }
  }

  const ISO = /\b20\d\d-\d\d-\d\d\b/g;
  function dated(box) {
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const t = n.data.replace(ISO, (d) => F.day(d));
      if (t !== n.data) n.data = t;
    }
  }
  const verdict = document.getElementById("hmVerdict");
  if (verdict) {
    dated(verdict);
    new MutationObserver(() => dated(verdict)).observe(verdict, { childList: true, characterData: true, subtree: true });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxHome: Object.freeze({ daily, kpis, sectors, vol, changed, reporting, near, split, line, track, headRow, fig, plain, roomy }) }));
})();
