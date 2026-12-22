(() => {
  "use strict";

  const U = window.FlowsUI, B = U && U.bench, V = U && U.positioning;
  if (!B || !V) return;
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { put, why, box, cell } = T, { $, known } = B, { beam, point, f1, clamp } = L, K = V.kit;
  const S = V.state(), MID = " \u00b7 ";
  const drill = new Map();
  let fails = null, sold = null, field = null, kin = null, one = null, seeking = false;

  const open = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);
  const tops = () => { const X = S.P.shorts || {}; return { fails: (X.ftd && X.ftd.top) || [], sold: (X.venues && X.venues.top) || [], X }; };
  function choose(t, user) {
    S.one = t;
    K.views.set("t", t);
    paint();
    if (!user) return;
    U.announce(t + " chosen.");
    if (B.flow()) $("poOn").scrollIntoView({ block: "start" });
  }

  function drawField(el, W, H) {
    const rows = tops().fails.filter((r) => r.notional > 0 && r.share > 0), svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), gl = 38, foot = 18, x1 = W - 12;
    const ln = Math.log, xs = rows.map((r) => ln(r.notional)), ys = rows.map((r) => ln(r.share)), ax = Math.min(...xs) - 0.25, bx = Math.max(...xs) + 0.25, ay = Math.min(...ys) - 0.12, by = Math.max(...ys) + 0.16;
    const X = (v) => gl + 8 + (ln(v) - ax) / (bx - ax) * (x1 - gl - 16), Y = (v) => 8 + (by - ln(v)) / (by - ay) * (H - foot - 16), decade = [];
    for (let p = -4; p < 13; p++) for (const m of [1, 2, 5]) decade.push(m * 10 ** p);
    for (const v of decade.filter((q) => ln(q) > ay && ln(q) < by)) { const y = Math.round(Y(v)) + 0.5; s("path", { class: "lx-hair", d: `M${gl} ${y}H${W}` }, g); s("text", { class: "lx-tx-3", x: gl - 8, y: y + 4, "text-anchor": "end", text: F.pct(v, v < 0.01 ? 1 : 0) }, g); }
    let held = -99;
    for (const v of decade.filter((q) => ln(q) > ax && ln(q) < bx)) { const x = Math.round(X(v)) + 0.5; s("path", { class: "lx-hair", d: `M${x} 0V${H - foot}` }, g); if (x - held > 44 && x < W - 16) { held = x; s("text", { class: "lx-tx-3", x, y: H - 4, "text-anchor": "middle", text: F.money(v).replace(/\.0+(?=[KMBT])/, "") }, g); } }
    const off = (d) => (d.r.t === S.one ? 12 : 7), dots = rows.map((r, i) => ({ r, i, x: X(r.notional), y: Y(r.share) })), taken = dots.map((d) => [d.x - 5, d.y - 5, d.x + 5, d.y + 5]), hit = (b, own) => b[0] < gl || b[2] > W || b[1] < 0 || b[3] > H - foot || taken.some((q, k) => k !== own && b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    for (const d of dots.slice().reverse()) { const on = d.r.t === S.one; point(g, d.x, d.y, { tone: "white", r: on ? 3.4 : 2.4, k: on ? 1 : clamp(1 - d.i / rows.length, 0.05, 0.8) }); if (on) s("circle", { class: "po-ring", cx: f1(d.x), cy: f1(d.y), r: 8 }, g); }
    for (const d of dots.slice().sort((a, b) => (b.r.t === S.one) - (a.r.t === S.one) || a.i - b.i)) {
      const said = d.i === 0 ? d.r.t + " " + F.pct(d.r.share, 0) : d.r.t, w = said.length * 7.4, at = [[1, 0], [-1, 0], [0, -1], [0, 1]].map(([sx, sy]) => (sy ? [d.x - w / 2, d.y + sy * 13 - 6, d.x + w / 2, d.y + sy * 13 + 6, "middle"] : [sx > 0 ? d.x + off(d) : d.x - off(d) - w, d.y - 6, sx > 0 ? d.x + off(d) + w : d.x - off(d), d.y + 6, sx > 0 ? "start" : "end"])).find((b) => !hit(b, d.i));
      if (!at) continue;
      taken.push(at.slice(0, 4));
      s("text", { class: d.i === 0 ? "bx-n1" : d.r.t === S.one ? "lx-tx-1" : d.i < 8 ? "lx-tx-2" : "lx-tx-3", x: f1(at[4] === "middle" ? d.x : at[4] === "start" ? at[0] : at[2]), y: f1((at[1] + at[3]) / 2 + 4), "text-anchor": at[4], text: said }, g);
    }
    el.poAt = (px, py) => { let best = null; for (const d of dots) { const q = Math.hypot(d.x - px, d.y - py); if (q < 26 && (!best || q < best.q)) best = { q, d }; } return best ? best.d.r : null; };
  }
  const failSaid = (r) => r.t + ": " + F.num(r.q) + " shares failed, settled " + F.day(r.date) + (known(r.share) ? ", " + F.pct(r.share, 1) + " of a day" : "");

  const bySector = () => ((tops().X.ftd && tops().X.ftd.sectors) || []).filter((r) => known(r.notional)).sort((a, b) => b.notional - a.notional);
  const kinCols = () => [
    { k: "s", t: "Sector", l: true, min: 104, w: "minmax(104px, 0.6fr)", f: (n, r) => put(n, K.short(r.s)) },
    { k: "n", t: "Over 0.5% of a day", said: "Names whose fails passed half a percent of a day's volume, of all read", min: 104, f: (n, r) => put(n, r.heavy + " of " + r.n) },
    cell.share((r) => ({ v: r.notional / bySector()[0].notional, text: F.money(r.notional), said: "Dollars of shares that failed, over every name read" }), { k: "v", t: "Dollars failed", min: 132, w: "minmax(132px, 1fr)", room: 58 }),
  ];
  function paintField() {
    const host = K.ready("poFtB"), rows = tops().fails;
    if (!rows.length) { field = kin = null; return B.absent(host, K.WHY[(S.P.shorts || {}).why] || "No failure to deliver was read."); }
    if (!field) {
      field = h("div", { class: "lx-plot bx-fill ev-hero", tabindex: "0", role: "group" });
      const side = h("div", { class: "po-kin" });
      host.replaceChildren(field, side);
      kin = T.table(side, { label: "Fails by sector, in dollars", key: (r) => r.s, fill: [28, 64], cols: kinCols });
      const at = (e) => { const b = field.getBoundingClientRect(); return field.poAt ? field.poAt(e.clientX - b.left, e.clientY - b.top) : null; };
      field.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; const r = at(e); B.read($("poFtM"), r ? failSaid(r) : null); });
      field.addEventListener("pointerleave", () => B.read($("poFtM"), null));
      field.addEventListener("click", (e) => { const r = at(e); if (r) choose(r.t, true); });
      field.addEventListener("keydown", (e) => {
        const list = tops().fails, i = Math.max(0, list.findIndex((r) => r.t === S.one)), to = e.key === "ArrowRight" || e.key === "ArrowDown" ? i + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : null;
        if (to === null) return;
        e.preventDefault();
        const r = list[clamp(to, 0, list.length - 1)];
        choose(r.t, false);
        U.announce(failSaid(r));
      });
    }
    field.setAttribute("aria-label", "Fails against volume: the " + rows.length + " names with the largest share of a day. " + failSaid(rows[0]) + ". Arrow keys go through them.");
    L.stage(field, drawField);
    kin.set(bySector());
    B.rest($("poFtM"), !B.roomy() ? "dollars across, share of a day up" : "across: dollars failed; up: share of an average day; the " + rows.length + " largest of " + F.int(S.P.shorts.ftd.names));
  }

  const failCols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    { ...B.under({ min: 96 }), lo: 82 },
    { k: "q", t: "Shares", min: 60, lo: 50, f: B.stacked((r) => ({ a: F.num(r.q), b: F.day(r.date) })) },
    { k: "v", t: "Value", min: 58, lo: 50, f: (n, r) => put(n, known(r.notional) ? F.money(r.notional) : null) },
    { k: "p", t: "Of a day", min: 52, lo: 48, f: (n, r) => put(n, F.pct(r.share, 1)) },
  ] : [
    cell.name({ min: 128, fr: 1 }),
    { k: "x", t: "Sector", l: true, min: 92, p: 4, by: (r) => r.sec, first: "asc", f: (n, r) => put(n, r.sec ? K.short(r.sec) : null) },
    { k: "d", t: "Settled", min: 48, p: 2, by: (r) => r.date, f: (n, r) => put(n, F.day(r.date)) },
    { k: "q", t: "Shares", min: 52, by: (r) => r.q, f: (n, r) => put(n, F.num(r.q)) },
    { k: "v", t: "Value", min: 56, p: 1, by: (r) => r.notional, f: (n, r) => { put(n, known(r.notional) ? F.money(r.notional) : null); why(n, known(r.notional) ? "At " + F.px(r.pxC / 100, 2) : "The feed gave no price"); } },
    cell.share((r) => ({ v: r.share / Math.max(...tops().fails.map((q) => q.share)), text: F.pct(r.share, 1), said: "Shares failed over the shares traded on an average day" }), { k: "p", t: "Of a day", said: "Shares failed over an average day's volume", min: 112, w: "minmax(112px, 0.6fr)", by: (r) => r.share, room: 52 }),
  ]);
  const soldCols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    { ...B.under({ min: 110 }), lo: 92 },
    cell.share((r) => ({ v: r.ratio, mark: 0.5, said: "Sold short over volume; the tick is half" }), { k: "p", t: "Last day", min: 108, lo: 92, w: "minmax(108px, 0.8fr)", room: 52 }),
    { k: "a", t: "Ten days", min: 56, lo: 50, f: (n, r) => put(n, known(r.ratio10) ? F.pct(r.ratio10, 0) : null) },
  ] : [
    cell.name({ min: 128, fr: 1 }),
    { k: "x", t: "Sector", l: true, min: 92, p: 4, by: (r) => r.sec, first: "asc", f: (n, r) => put(n, r.sec ? K.short(r.sec) : null) },
    { k: "a", t: "Ten days", said: "Sold short over volume, ten sessions together", min: 54, by: (r) => r.ratio10, f: (n, r) => put(n, known(r.ratio10) ? F.pct(r.ratio10, 1) : null) },
    { k: "c", t: "Change", said: "The last day less the ten days, points", min: 48, p: 1, by: (r) => r.ratio - r.ratio10, f: (n, r) => put(n, known(r.ratio10) ? F.signed((r.ratio - r.ratio10) * 100, 1) : null) },
    cell.share((r) => ({ v: r.ratio, mark: 0.5, text: F.pct(r.ratio, 1), said: "Sold short over volume; the tick is half" }), { k: "p", t: "Last day", said: "Sold short over volume on the last day", min: 128, w: "minmax(128px, 0.8fr)", by: (r) => r.ratio, room: 52 }),
  ]);
  const listOf = (id, label, cols, said, rows) => B.whole(id, label, () => $(id + "M").textContent, (at, fit) => T.table(at, {
    label, key: (r) => r.t, sorts: true, get fill() { return fit && !B.flow() ? [24, 34] : null; }, cols, said, on: (r) => r.t === S.one, href: (r) => open(r.t), get scroll() { return !fit || B.flow(); }, get most() { return fit ? B.few() : undefined; }, fit,
    pick: (r, e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return false; if (!fit) B.shut(); choose(r.t, true); return true; },
  }), rows);

  function paintLists() {
    const { fails: a, sold: b, X } = tops(), first = K.ready("poFnB"), second = K.ready("poSvB");
    B.rest($("poFnM"), a.length ? a.length + " names" + (X.ftd && X.ftd.asOf ? MID + "settled to " + F.day(X.ftd.asOf) : "") : "");
    B.rest($("poSvM"), b.length ? b.length + " names" + (X.venues && X.venues.asOf ? MID + F.day(X.venues.asOf) + (B.flow() ? "" : ", not short interest") : "") : "");
    if (!a.length) { fails = null; B.absent(first, "No failure to deliver was read."); }
    else { if (!fails) fails = listOf("poFn", "Shares that failed to deliver", failCols, failSaid, () => tops().fails); fails.set(a); }
    if (!b.length) { sold = null; B.absent(second, "No short-sale volume was read."); }
    else { if (!sold) sold = listOf("poSv", "Short sales in volume", soldCols, (r) => r.t + ": " + F.pct(r.ratio, 1) + " of volume sold short", () => tops().sold); sold.set(b); }
  }

  function parts(ps) {
    const p = (ps && ps.parts) || {}, x = (k) => (p[k] && p[k].x && p[k].x.ok ? p[k].x : null), a = x("ftd"), b = x("svx"), c = x("ibs");
    return {
      fails: a ? a.rows.filter((r) => known(r[1])).slice().reverse() : [], days: b ? b.days.filter((d) => d[2] > 0).slice().reverse() : [], ins: c ? c.rows : [],
    };
  }
  function drawOne(t, d) {
    return (el, W, H) => {
      const svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), gl = 40, two = d.days.length > 1, low = two ? clamp(H * 0.4, 74, 190) : 0, base = H - low - (two ? 24 : 16);
      if (d.fails.length) {
        const n = d.fails.length, day = (q) => Date.parse(q + "T00:00:00Z") / 864e5, from = day(d.fails[0][0]), span = Math.max(1, day(d.fails[n - 1][0]) - from), step = (W - gl - 46) / (span + 1), X = (i) => gl + (day(d.fails[i][0]) - from + 0.5) * step, top = Math.max(1, ...d.fails.map((r) => r[1])), Y = (v) => 24 + (1 - v / top) * (base - 26), px = d.fails.map((r) => (r[2] > 0 ? r[2] / 100 : null)), ks = px.filter(known), lo = Math.min(...ks), hi = Math.max(...ks), P = (v) => 28 + (hi - v) / ((hi - lo) || 1) * (base - 48);
        for (const v of B.ticks(0, top, 2).at) { const y = Math.round(Y(v)) + 0.5; s("path", { class: v ? "lx-hair" : "lx-ref", d: `M${gl} ${y}H${W - 46}` }, g); s("text", { class: "lx-tx-3", x: gl - 8, y: y + 4, "text-anchor": "end", text: v ? F.num(v) : "0" }, g); }
        s("text", { class: "lx-tx-3", x: gl, y: 9, text: "Shares failed by settlement day; the line is the price" }, g);
        d.fails.forEach((r, i) => beam(g, `M${f1(X(i))} ${f1(base)}V${f1(Math.min(base - 1, Y(r[1])))}`, { tone: "white", w: clamp(step * 0.6, 1.4, 7), k: 0, a: 0.28 + 0.72 * r[1] / top, cap: "butt" }));
        if (ks.length > 1) { const pts = px.map((v, i) => (known(v) ? [X(i), P(v)] : null)), all = B.trace(g, pts, { tone: "flat", w: 1.2, k: 0 }), e = all[all.length - 1]; point(g, e[0], e[1], { tone: "flat", r: 1.8, k: 0 }); s("text", { class: "lx-tx-2", x: W, y: f1(e[1] + 4), "text-anchor": "end", text: F.px(ks[ks.length - 1], 2) }, g); }
        for (const [i, a] of [[0, "start"], [n - 1, "end"]]) s("text", { class: "lx-tx-3", x: f1(a === "start" ? gl : W - 46), y: base + 12, "text-anchor": a, text: F.day(d.fails[i][0]) }, g);
      }
      if (two) {
        const y0 = H - low, n = d.days.length, step = (W - gl - 46) / n, X = (i) => gl + (i + 0.5) * step, v = d.days.map((q) => q[1] / q[2]), lo = Math.min(0.3, ...v) - 0.03, hi = Math.max(0.6, ...v) + 0.03, Y = (q) => y0 + 18 + (hi - q) / (hi - lo) * (low - 36), mean = d.days.reduce((a, q) => a + q[1], 0) / d.days.reduce((a, q) => a + q[2], 0);
        s("text", { class: "lx-tx-3", x: gl, y: y0 + 7, text: "Sold short, share of volume" }, g);
        const half = Math.round(Y(0.5)) + 0.5, m = Math.round(Y(mean)) + 0.5;
        s("path", { class: "lx-ref", d: `M${gl} ${half}H${W - 46}` }, g);
        s("text", { class: "lx-tx-3", x: gl - 8, y: half + 4, "text-anchor": "end", text: "50%" }, g);
        s("path", { class: "lx-hair", d: `M${gl} ${m}H${W - 46}` }, g);
        const all = B.trace(g, v.map((q, i) => [X(i), Y(q)]), { tone: "white", w: 1.5, k: 0.6 }), e = all[n - 1];
        for (const p of all) point(g, p[0], p[1], { tone: "white", r: 1.5, k: 0 });
        point(g, e[0], e[1], { tone: "white", r: 2.4 });
        s("text", { class: "lx-tx-1", x: W, y: f1(e[1] + 4), "text-anchor": "end", text: F.pct(v[n - 1], 0) }, g);
        for (const [i, a] of [[0, "start"], [n - 1, "end"]]) s("text", { class: "lx-tx-3", x: f1(a === "start" ? gl : W - 46), y: H - 3, "text-anchor": a, text: F.day(d.days[i][0]) }, g);
      }
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", t + ": " + (d.fails.length ? d.fails.length + " settlement days with fails, the last " + F.num(d.fails[d.fails.length - 1][1]) + " shares" : "no fails stored") + (two ? "; " + F.pct(d.days[d.days.length - 1][1] / d.days[d.days.length - 1][2], 0) + " of the last day's volume sold short" : "") + ".");
    };
  }

  const has = (d) => !!d && Array.isArray(d.fails) && (d.fails.length > 0 || d.days.length > 1);
  const ask = (t) => { drill.set(t, "wait"); return B.json("/api/flows/positioning?t=" + encodeURIComponent(t)).then((r) => { drill.set(t, r.body ? parts(r.body.ps) : "bad"); }); };
  async function seek(list) {
    seeking = true;
    await ask(list[0]);
    if (!has(drill.get(list[0])) && drill.get(list[0]) !== "bad" && !S.one) await Promise.all(list.slice(1).map(ask));
    seeking = false;
    if (!S.one) S.one = list.find((t) => has(drill.get(t))) || list[0];
    if (S.view === "short") paint();
  }
  function standing(host, t, f, v, none) {
    const { fails: a, sold: b } = tops(), rows = [];
    if (f && known(f.share)) rows.push(["Failed, share of a day", a.map((r) => r.share).filter(known), f.share, 1]);
    if (v) rows.push(["Sold short on the last day", b.map((r) => r.ratio).filter(known), v.ratio, 0]);
    host.className = "bx-stand";
    host.replaceChildren(h("p", { class: "bx-none" }, h("b", { "aria-hidden": "true" }, U.DASH), " " + none + "."), ...rows.map(([name, ks, q, dp]) => {
      const el = h("div", { class: "lx-plot" }), lo = Math.min(...ks), hi = Math.max(...ks);
      queueMicrotask(() => L.rule(el, { lo, hi, v: q, rug: ks, rugTall: 14, tall: 20, tone: "white", k: 0.9, ends: [F.pct(lo, dp), F.pct(hi, dp)], label: t + ", " + F.pct(q, 1) + ", among " + ks.length + " names" }));
      return h("div", { class: "bx-place" }, h("p", { class: "bx-sub" }, h("b", null, name), h("span", { class: "lx-meta" }, "among the " + ks.length + " largest")), el);
    }));
  }

  function paintOne() {
    const host = K.ready("poOnB"), { fails: a, sold: b } = tops(), t = S.one, f = a.find((r) => r.t === t), v = b.find((r) => r.t === t), got = drill.get(t);
    if (!t && seeking) return B.wait(host);
    if (!t) return B.absent(host, "Pick a name to read its history.");
    $("poOnT").textContent = t;
    const head = $("poOn").querySelector(".ui-mod-h"), had = head.querySelector("a.ui-more");
    if (had) had.remove();
    head.append(h("a", { class: "ui-more", href: open(t) }, "Open " + t));
    if (!one) {
      one = { facts: h("div"), plot: h("div", { class: "lx-plot bx-fill" }), note: h("div") };
      host.replaceChildren(one.facts, one.plot, one.note);
    }
    const d = got && got !== "wait" && got !== "bad" ? got : null, last = d && d.fails.length ? d.fails[d.fails.length - 1] : null, days = d ? d.days : [], day = days[days.length - 1], ten = days.length ? days.reduce((q, x) => q + x[1], 0) / days.reduce((q, x) => q + x[2], 0) : null, bought = d ? d.ins.reduce((q, r) => q + (r[1] || 0), 0) : null, gone = d ? d.ins.reduce((q, r) => q + (r[2] || 0), 0) : null;
    const under = a.length ? Math.min(...a.map((r) => r.share).filter(known)) : null, none = got === "bad" ? "Its history could not be read just now" : got === "wait" || !got ? "Reading its history" : "Not read for this name yet";
    L.facts(one.facts, [
      { k: "Failed", v: f ? F.num(f.q) : last ? F.num(last[1]) : null, why: f ? "Settled " + F.day(f.date) : last ? "Settled " + F.day(last[0]) : none },
      { k: "Of a day", v: f && known(f.share) ? F.pct(f.share, 1) : last && under !== null ? "<" + F.pct(under, 1) : null, why: f ? null : last && under !== null ? "Smaller than the " + a.length + " largest" : none },
      { k: "Sold short", v: day ? F.pct(day[1] / day[2], 0) : v ? F.pct(v.ratio, 0) : null, why: day ? "Of volume on " + F.day(day[0]) : v ? null : none },
      { k: "Ten days", v: ten !== null ? F.pct(ten, 0) : v && known(v.ratio10) ? F.pct(v.ratio10, 0) : null, why: ten !== null || v ? null : none },
      { k: "Insiders bought", v: d && d.ins.length ? F.int(bought) : null, why: d && d.ins.length ? "Since " + F.day(d.ins[d.ins.length - 1][0]) : none },
      { k: "Insiders sold", v: d && d.ins.length ? F.int(gone) : null, why: d && d.ins.length ? "Since " + F.day(d.ins[d.ins.length - 1][0]) : none },
    ]);
    one.facts.classList.add("bx-facts", "ev-facts");
    const own = has(d);
    one.plot.hidden = !own;
    one.note.hidden = own;
    if (own) one.note.replaceChildren(); else standing(one.note, t, f, v, none);
    B.rest($("poOnM"), d && d.fails.length ? "fails and price, " + F.day(d.fails[0][0]) + " to " + F.day(last[0]) : f ? "settled " + F.day(f.date) : "");
    if (own) L.stage(one.plot, drawOne(t, d));
    if (got) return;
    ask(t).then(() => { if (S.one === t && S.view === "short") paintOne(); });
  }

  function paint() {
    if (!S.P) { for (const n of document.querySelectorAll("#poV-short .bx-b")) K.blank(n); return; }
    const { fails: a, sold: b } = tops(), asked = K.views.param("t");
    if (!S.one) S.one = asked || null;
    if (!S.one && !seeking) { const list = [...new Set([...a.slice(0, 3), ...b.slice(0, 2)].map((r) => r.t))]; if (list.length) seek(list); }
    paintField();
    paintLists();
    paintOne();
  }

  V.attach({ paint });
})();
