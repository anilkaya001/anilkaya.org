(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable, K = UI && UI.marketKit, M = UI && UI.marketModel;
  if (!L || !T || !K || !M) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, runs, toneOf, f1, ink, rgba } = L;
  const { num, usdS, short, times } = M;
  const FUNDS = ["SPY", "QQQ", "IWM", "DIA"], INDEX = "Index funds";
  const listed = (all) => (all.length > 1 ? all.slice(0, -1).join(", ") + " and " + all[all.length - 1] : all.join(""));
  const ETF = Object.freeze({ Technology: "XLK", "Consumer Cyclical": "XLY", "Consumer Defensive": "XLP", "Communication Services": "XLC", "Financial Services": "XLF", Healthcare: "XLV", Industrials: "XLI", Energy: "XLE", "Basic Materials": "XLB", Utilities: "XLU", "Real Estate": "XLRE" });

  function rowsOf(D) {
    const B = M.okFeed(D.breadth), R = M.okFeed(D.regime), F0 = M.okFeed(D.funds), S = M.okFeed(D.series), P = M.okFeed(D.strips), Q = M.okFeed(D.live);
    const moved = new Map(((Q && Q.sectors && Q.sectors.rows) || []).map((r) => [r.etf, num(r.chg)]));
    const out = [], day = M.dayOf(B) || (R ? R.sessionDate : null);
    const night = new Map(((R && R.sectors && R.sectors.rows) || []).filter((r) => r && r.status === "ok").map((r) => [r.sector, r]));
    const classes = F0 && F0.sweep && F0.sweep.session === day && F0.sweep.classes ? F0.sweep.classes : {};
    const live = B && B.sectors && B.sectors.rows ? B.sectors : null;
    const names = live ? Object.keys(live.rows) : [...night.keys()];
    for (const name of names) {
      const l = live && live.rows[name] && live.rows[name].status === "ok" ? live.rows[name] : null, n = night.get(name), c = classes["stock:" + name];
      let t = null, net = null;
      if (l) { t = live.t; net = M.nums(l.net); }
      else if (!live && n && n.path && Array.isArray(n.path.pts)) { const t0 = Date.parse(n.path.t0); t = n.path.pts.map((q) => new Date(t0 + q[0] * 6e4).toISOString()); net = n.path.pts.map((q) => num(q[1])); }
      if (!net || M.known(net).length < 2) continue;
      out.push({ name, t, net, last: M.lastOf(net), prem: c ? c.cp + c.pp : null, top: c && Array.isArray(c.top) ? c.top : [], then: n && n.date && day && n.date < day ? num(n.net) : null, thenDay: n ? n.date : null });
    }
    if (S && S.cols && S.cols.net && Array.isArray(S.t) && M.dayOf(S) === day) {
      const k = S.scale ? num(S.scale.net) || 1 : 1, who = FUNDS.filter((f) => M.known(M.nums(S.cols.net[f] || [])).length), net = S.t.map((_, j) => { let sum = 0, any = false; for (const f of who) { const v = S.cols.net[f] ? num(S.cols.net[f][j]) : null; if (v !== null) { sum += v * k; any = true; } } return any ? sum : null; });
      const f = P && Array.isArray(P.fields) ? P.fields : [], cp = f.indexOf("cp"), pp = f.indexOf("pp"), held = P && P.rows ? FUNDS.map((t) => P.rows[t]).filter((r) => Array.isArray(r) && num(r[cp]) !== null && num(r[pp]) !== null) : [];
      if (M.known(net).length > 1) out.push({ name: INDEX, funds: true, who: listed(who), t: S.t, net, last: M.lastOf(net), prem: held.length ? held.reduce((a, r) => a + r[cp] + r[pp], 0) : null, top: [], then: null, thenDay: null });
    }
    const by = new Map(M.sectorBreadth(D.universe).map((b) => [b.name, b]));
    for (const r of out) { r.size = r.prem ? r.last / r.prem : null; r.b = by.get(r.name) || null; r.etf = r.funds ? "SPY" : ETF[r.name] || null; r.day = moved.has(r.etf) ? moved.get(r.etf) : null; r.mins = r.t.map((x) => F.axis(x, day)); r.step = M.median(r.mins.slice(1).map((m, i) => (m === null || r.mins[i] === null ? null : m - r.mins[i])).filter((v) => v > 0)); }
    return { rows: out, day, at: M.readAt(B), live: Boolean(live) };
  }

  function said(rows, mode) {
    const own = rows.filter((r) => !r.funds), of = (r) => (mode === "size" ? r.size : r.last), list = own.filter((r) => of(r) !== null).sort((a, b) => of(b) - of(a));
    if (list.length < 2) return null;
    const up = list[0], down = list[list.length - 1], full = (r) => short(r.name), size = mode === "size", put = (r) => (size ? F.pct(of(r), 1, true) : usdS(of(r))), many = (r) => /s$/.test(full(r)), was = (r) => (many(r) ? " were" : " was"), most = (r) => (size ? " most for " + (many(r) ? "their" : "its") + " size, " : " most, ");
    if (of(up) <= 0) return "Every sector was sold; " + full(down) + most(down) + put(down) + ".";
    if (of(down) >= 0) return "Every sector was bought; " + full(up) + most(up) + put(up) + ".";
    return full(down) + was(down) + " sold" + most(down) + put(down) + "; " + full(up) + " bought most, " + put(up) + ".";
  }

  const steps = (net) => net.map((v, i) => { if (num(v) === null) return null; for (let j = i - 1; j >= 0; j--) if (num(net[j]) !== null) return v - net[j]; return v; });

  function lines(host, model, o) {
    const { rows } = model, all = rows.filter((r) => r.mins.every((m) => m !== null)), mode = o.mode, of = (r, v) => (mode === "size" ? (r.prem ? v / r.prem : null) : v);
    stage(host, (el, W, H) => {
      const at = o.span(), x0 = at ? at[0] : 0, x1 = at ? at[1] : W - 104, foot = 20, yT = 10, yB = H - foot, svg = svgIn(el, W, H, o.label);
      const mLo = Math.min(...all.map((r) => r.mins[0])), mHi = Math.max(...all.map((r) => r.mins[r.mins.length - 1])), x = (m) => x0 + (m - mLo) / ((mHi - mLo) || 1) * (x1 - x0);
      const vals = all.flatMap((r) => r.net.map((v) => (num(v) === null ? null : of(r, v)))).filter((v) => num(v) !== null).concat(0), hi0 = Math.max(...vals), lo0 = Math.min(...vals), pad = (hi0 - lo0) * 0.05 || 1, hi = hi0 + pad, lo = lo0 - pad, y = (v) => yT + (hi - v) / (hi - lo) * (yB - yT);
      const say = (v) => (mode === "size" ? F.pct(v, 0, true) : usdS(v).replace(/\.0(?=\D*$)/, ""));
      let last = -99;
      for (let m = Math.ceil(mLo / 60) * 60; m <= mHi; m += 60) {
        const px = x(m);
        if (px < x0 + 14 || px - last < 46) continue;
        last = px;
        s("path", { class: "lx-hair", d: `M${Math.round(px) + 0.5} ${yT}V${yB}` }, svg);
        s("text", { class: "lx-tx-3", x: f1(px), y: H - 6, "text-anchor": "middle", text: F.tick(m) }, svg);
      }
      const marks = [];
      for (const v of M.ticks(lo, hi, H > 420 ? 6 : 4)) {
        const gy = Math.round(y(v)) + 0.5;
        if (gy < yT + 4 || gy > yB - 4) continue;
        s("path", { class: v === 0 ? "lx-rule-l" : "lx-hair", d: `M${x0} ${gy}H${x1}` }, svg);
        if (x0 > 60) s("text", { class: "lx-tx-3", x: x0 - 10, y: gy + 3.5, "text-anchor": "end", text: v === 0 ? "0" : say(v) }, svg);
        else if (v !== 0) marks.push([gy, say(v)]);
      }
      const big = Math.max(...all.map((r) => Math.abs(of(r, r.last) || 0))) || 1, tags = [];
      for (const r of all.slice().sort((a, b) => Math.abs(of(a, a.last) || 0) - Math.abs(of(b, b.last) || 0))) {
        const pts = r.net.map((v, i) => { const u = num(v) === null ? null : num(of(r, v)); return u === null ? null : [x(r.mins[i]), y(u)]; }), seen = pts.filter(Boolean);
        if (seen.length < 2) continue;
        const v = of(r, r.last), k = Math.abs(v) / big, on = o.on === r.name, tone = r.funds ? "white" : toneOf(v), e = seen[seen.length - 1];
        for (const run of runs(pts)) if (run.length > 1) beam(svg, smooth(run), { tone, w: on ? 2.4 : r.funds ? 1.3 : 1.1 + 0.8 * k, k: on ? 1 : 0.12 + 0.75 * k, a: on ? null : f1(0.45 + 0.5 * k), dash: r.funds ? "1 4" : null });
        point(svg, e[0], e[1], { tone, r: on ? 3 : 2, k: on ? 1 : k });
        tags.push({ r, y0: e[1], y: e[1], x: e[0], tone, on });
      }
      for (const [gy, text] of marks) s("text", { class: "lx-tx-3 mk-in", x: x0 + 12, y: gy - 5, text }, svg);
      M.spread(tags, Math.min(15, (yB - yT) / Math.max(1, tags.length)), yT + 6, yB - 4);
      for (const t of tags) {
        s("path", { d: `M${f1(t.x + 5)} ${f1(t.y0)}L${f1(x1 + 12)} ${f1(t.y)}`, fill: "none", stroke: L.hue(t.tone), "stroke-width": 1, "stroke-opacity": t.on ? 0.9 : 0.42 }, svg);
        const g = s("g", { class: "mk-sec-tag", "data-on": t.on ? "1" : null }, svg);
        s("text", { class: t.on ? "lx-tx-1" : "lx-tx-2", x: f1(x1 + 15), y: f1(t.y + 3.5), text: short(t.r.name) }, g);
        g.addEventListener("click", () => o.pick(t.r.name));
      }
      const own = all.find((r) => r.name === o.on) || all[0], xs = own.mins.map(x);
      K.trace(el, svg, { id: "Sectors", label: o.label, xs, keys: own.mins, top: yT, bottom: yB, off: () => o.cross(null),
        at(i) {
          const m = own.mins[i], here = all.filter((r) => !r.funds).map((r) => { let j = r.mins.length - 1; while (j > 0 && r.mins[j] > m) j--; return { r, v: num(r.net[j]) === null ? null : of(r, r.net[j]) }; }).filter((q) => q.v !== null).sort((a, b) => b.v - a.v);
          o.cross(xs[i]);
          const mine = here.find((q) => q.r === own), up = here[0], down = here[here.length - 1];
          return { parts: [K.pair("", F.tick(m) + " TRT"), mine ? K.pair(short(own.name), say(mine.v), toneOf(mine.v)) : null, up && up !== mine ? K.pair(short(up.r.name), say(up.v), toneOf(up.v)) : null, down && down !== mine && down !== up ? K.pair(short(down.r.name), say(down.v), toneOf(down.v)) : null], dots: mine ? [{ x: xs[i], y: y(mine.v), tone: toneOf(mine.v) }] : [] };
        } });
    });
  }

  function heat(node, r, c, o) {
    const key = [c.w, c.h, r.name, r.last, r.net.length, o.top, o.lo, o.hi].join("|");
    if (node.mkH === key) return;
    node.mkH = key;
    const dpr = Math.min(3, window.devicePixelRatio || 1), hh = c.coarse ? 18 : Math.max(10, c.h - 7), cv = h("canvas", { class: "mk-heat", width: Math.round(c.w * dpr), height: Math.round(hh * dpr), style: { width: c.w + "px", height: hh + "px" }, "aria-hidden": "true" }), g = cv.getContext("2d");
    node.replaceChildren(cv);
    if (!g || r.mins.some((m) => m === null)) return;
    const up = ink("--up"), down = ink("--down"), upHot = ink("--up-hot"), downHot = ink("--down-hot"), half = cv.height / 2, X = (m) => (m - o.lo) / ((o.hi - o.lo) || 1) * cv.width, d = steps(r.net);
    r.mins.forEach((m, i) => {
      if (d[i] === null) return;
      const from = i ? X(r.mins[i - 1]) : X(m) - (r.mins.length > 1 ? X(r.mins[1]) - X(m) : 4), a = Math.max(0, from), w = Math.max(1, X(m) - a - Math.max(1, dpr * 0.75)), k = Math.min(1, Math.sqrt(Math.abs(d[i]) / o.top));
      if (X(m) <= 0) return;
      const bought = d[i] >= 0, tall = Math.max(dpr, (0.3 + 0.7 * k) * (half - dpr / 2));
      g.fillStyle = rgba(bought ? up : down, 0.05 + 0.1 * k);
      g.fillRect(a, bought ? 0 : half + dpr / 2, w, half - dpr / 2);
      g.fillStyle = rgba(k > 0.86 ? (bought ? upHot : downHot) : bought ? up : down, 0.16 + 0.84 * k * k);
      g.fillRect(a, bought ? half - dpr / 2 - tall : half + dpr / 2, w, tall);
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { marketSectors: Object.freeze({ rowsOf, said, steps }) }));

  K.view("sectors", (panel, kit) => {
    const { D } = kit, S = { on: null, mode: "usd" }, body = kit.body("Sectors");
    body.classList.add("mk-sec");
    const plot = h("div", { class: "lx-plot mk-sec-l" }), card = h("div", { class: "mk-sec-c" }), grid = h("div", { class: "mk-sec-t" }), cross = h("i", { class: "mk-sec-x", hidden: "" });
    grid.append(cross);
    body.append(plot, card, grid);
    panel.querySelector("#mkSectors").classList.add("is-lead");
    let model = null, scale = { lo: 0, hi: 1, top: 1 };

    const table = kit.list(grid, {
      label: "Net premium by sector", key: (r) => r.name, fill: [23, 34], sorts: true,
      on: (r) => r.name === S.on, said: (r) => short(r.name) + ", net premium " + usdS(r.last) + ". Show its names.",
      pick(r) { choose(r.name); if (kit.phone()) card.scrollIntoView({ block: "nearest", behavior: "smooth" }); return true; },
      cols(w, coarse) {
        const wide = w >= 1800, slim = w < 700;
        return [
          { k: "t", t: "Sector", l: true, lead: true, min: slim ? 110 : 106, lo: 92, w: slim ? "110px" : "106px", p: 0, f(n, r) { if (n.mkL === r.name) return; n.mkL = r.name; n.replaceChildren(...[n.querySelector(".lx-go"), h("b", { class: "lx-tk" }, short(r.name))].filter(Boolean)); n.title = (r.funds ? r.who + ", their own options" : r.name) + (r.step ? ". One cell is " + times(r.step, "minute") + "." : ""); } },
          { k: "heat", t: coarse || slim ? "Session" : "Net premium added through the session", l: true, min: 90, lo: 72, w: "minmax(90px, 1fr)", p: 0, f: (n, r, c) => heat(n, r, c, scale) },
          T.cell.money((r) => r.last, { k: "net", t: "Net tide", min: 80, lo: 74, w: "80px", p: 0, said: "The feed's own running total, after its filter" }),
          T.cell.range((r) => ({ v: r.size, why: "No premium total for this sector", said: "Net tide over all premium traded in the sector" }), { k: "sz", t: "Of its premium", min: 96, w: wide ? "150px" : "96px", p: 2, half: 0.25 }),
          T.cell.text((r) => (r.size === null ? null : F.pct(r.size, 1, true)), { k: "sv", t: "", min: 44, w: "44px", p: 1, by: (r) => r.size, tone: true }),
          T.cell.money((r) => r.then, { k: "then", t: model && model.then ? model.then : "Before", min: 64, w: "64px", p: 3, said: "The sector's net at the previous close" }),
          wide ? T.cell.bar((r) => ({ v: r.prem === null ? null : r.prem / model.most, text: r.prem === null ? null : F.money(r.prem), said: "All premium traded in the sector" }), { k: "pr", t: "Premium", min: 150, w: "150px", room: 62, p: 6 }) : null,
          { k: "dy", t: "ETF day", min: 56, w: "56px", p: 4, by: (r) => r.day, said: "The sector fund's move today", f(n, r) { T.put(n, r.day === null ? null : F.pct(r.day, 2, true), toneOf(r.day)); T.why(n, r.day === null ? "No price for its fund" : r.etf); } },
          T.cell.text((r) => (r.b ? F.pct(r.b.share, 0) : "\u2060"), { k: "bt", t: model && model.night ? model.night + " bought" : "Bought", min: 62, w: "62px", p: 5, by: (r) => (r.b ? r.b.share : null), said: "Share of the sector's names with positive net premium at the last close" }),
          wide ? T.cell.text((r) => (r.b && r.b.iv !== null ? F.pct(r.b.iv, 0) : "\u2060"), { k: "iv", t: "IV", min: 34, w: "34px", p: 7, by: (r) => (r.b ? r.b.iv : null) }) : null,
        ];
      },
    }, { title: "Net premium by sector", word: "more sectors" });

    const span = () => { const c = table.root.querySelector('.lx-th [data-k="heat"]'); if (!c || !c.offsetWidth || kit.phone()) return null; const a = plot.getBoundingClientRect(), b = c.getBoundingClientRect(); return [b.left - a.left, b.right - a.left]; };
    const mark = (x) => { cross.hidden = x === null; if (x !== null) cross.style.left = Math.round(x) + "px"; };

    const head = h("header", { class: "mk-sec-h" }), sp = h("div", { class: "lx-plot mk-sec-s" }), lead = h("div", { class: "mk-crowd-l" }), who = h("div", { class: "mk-body mk-sec-n" });
    card.append(head, lead, sp, who);
    const names = kit.list(who, {
      label: "The sector's names", key: (r) => r.t || r.band, href: (r) => kit.open(r.t), said: (r) => r.t + (r.net === null ? "" : ", net premium " + usdS(r.net)) + ". Open its page.", fill: [24, 28],
      cols: (w) => [
        T.cell.name({ min: 88, fr: 1.4 }),
        T.cell.price((r) => r.px, { p: 5 }), T.cell.day((r) => r.chg, { p: 3 }),
        w > 620 ? T.cell.text((r) => (r.iv === null ? "\u2060" : F.pct(r.iv, 0)), { k: "iv", t: "IV", min: 34, p: 6, by: (r) => r.iv }) : null,
        T.cell.text((r) => (r.prem === null ? "\u2060" : F.money(r.prem)), { k: "pr", t: "Premium", min: 58, p: 2, by: (r) => r.prem }),
        T.cell.range((r) => ({ v: r.lean, lo: r.lo, hi: r.hi, why: "No side was stated for this name" }), { t: "Lean", min: 64, w: "minmax(64px, 0.8fr)", half: 0.5, p: 1, said: "Net premium over the name's own premium; the brackets hold the premium with no stated side" }),
        { k: "net", t: "Net", min: 66, p: 0, by: (r) => r.net, f(n, r) { T.put(n, r.net === null ? "\u2060" : usdS(r.net), toneOf(r.net)); } },
      ],
    }, { title: "The sector's names", word: "more names", few: 8 });

    function members(r) {
      const U = M.okFeed(D.universe), P = M.okFeed(D.strips), f = P && Array.isArray(P.fields) ? P.fields : [], at = (t, k) => (P && P.rows && Array.isArray(P.rows[t]) && f.indexOf(k) >= 0 ? num(P.rows[t][f.indexOf(k)]) : null);
      const col = {}, all = new Map(), live = [], seen = new Set();
      if (U && Array.isArray(U.t)) { for (const k of ["px", "chg", "iv30", "tilt", "mcap"]) col[k] = M.column(U, k); U.t.forEach((t, i) => { if (U.sectors[U.sec[i]] === r.name) all.set(t, { t, px: col.px[i], chg: col.chg[i], iv: col.iv30[i], tilt: col.tilt[i], mcap: col.mcap[i] }); }); }
      const add = (t, net, prem, open) => { const u = all.get(t) || {}, px = at(t, "px"); seen.add(t); live.push({ t, net, prem, lean: prem ? net / prem : null, lo: prem && open ? (net - open) / prem : null, hi: prem && open ? (net + open) / prem : null, px: px === null ? num(u.px) : px, chg: at(t, "chg") === null ? num(u.chg) : at(t, "chg"), iv: at(t, "iv30") === null ? num(u.iv) : at(t, "iv30") }); };
      for (const t of r.funds ? FUNDS : all.keys()) { const net = at(t, "net"), cp = at(t, "cp"), pp = at(t, "pp"), bull = at(t, "bull"), bear = at(t, "bear"); if (net !== null && cp !== null && pp !== null) add(t, net, cp + pp, bull === null || bear === null ? 0 : Math.max(0, cp + pp - bull - bear)); }
      for (const [t, prem, net, sided] of r.top) if (!seen.has(t) && num(prem) && num(net) !== null) add(t, net, prem, num(sided) === null ? 0 : Math.max(0, prem - sided));
      live.sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
      const rest = [...all.values()].filter((u) => !seen.has(u.t) && num(u.tilt) !== null).sort((a, b) => (b.mcap || 0) - (a.mcap || 0)).map((u) => ({ t: u.t, net: null, prem: null, lean: u.tilt, lo: null, hi: null, px: u.px, chg: u.chg, iv: u.iv }));
      return { live, rest, tilts: [...all.values()].map((u) => u.tilt).filter((v) => num(v) !== null), day: U ? U.sessionDate : null };
    }

    function detail() {
      const r = model.rows.find((q) => q.name === S.on);
      if (!r) return;
      const m = members(r), when = m.day && m.day !== model.day ? M.weekday(m.day) : null;
      head.replaceChildren(h("h3", null, r.funds ? r.who : r.name), h("b", { "data-tone": toneOf(r.last) }, usdS(r.last)));
      lead.hidden = sp.hidden = m.tilts.length < 5 || (!kit.phone() && card.clientHeight < 250);
      if (!sp.hidden) {
        lead.replaceChildren(h("span", null, h("b", { "data-tone": "down" }, F.int(r.b.sold)), " sold"), h("span", null, times(m.tilts.length, "name") + (when ? ", " + when : "")), h("span", null, "bought ", h("b", { "data-tone": "up" }, F.int(r.b.bought))));
        L.spectrum(sp, m.tilts, { label: short(r.name) + ": every name by net premium over its own premium, most sold first." });
      }
      names.set(m.rest.length ? m.live.concat([{ band: when ? "The rest, at the last close" : "The rest" }], m.rest) : m.live);
    }

    function choose(name) { S.on = name; table.paint(); draw(); detail(); }
    function draw() { lines(plot, model, { mode: S.mode, on: S.on, label: "Net premium of each sector through the session.", span, pick: choose, cross: mark }); }

    kit.seg("Sectors", "Measure", [{ label: "Dollars" }, { label: "For their size", title: "Net premium over the premium traded in each sector" }], (i) => { S.mode = i ? "size" : "usd"; arrange(); });

    function arrange() {
      const of = (r) => (S.mode === "size" ? r.size : r.last);
      const own = model.rows.filter((r) => !r.funds).sort((a, b) => (of(b) === null ? -Infinity : of(b)) - (of(a) === null ? -Infinity : of(a)));
      table.set(own.concat(model.rows.filter((r) => r.funds)));
      kit.say("Sectors", said(model.rows, S.mode) || "Net premium by sector");
      draw();
    }

    function paint() {
      const next = rowsOf(D);
      if (!next.rows.filter((r) => !r.funds).length) { if (D.breadth !== undefined && D.regime !== undefined) kit.gone(body, M.unread(D.breadth) ? "breadth" : "regime", "The sectors' tide"); return; }
      kit.back(body);
      model = next;
      model.most = Math.max(1, ...model.rows.map((r) => r.prem || 0));
      const before = model.rows.find((r) => r.thenDay && r.then !== null), moves = model.rows.filter((r) => !r.funds).flatMap((r) => steps(r.net).slice(1)).filter((v) => num(v) !== null).map(Math.abs).sort((a, b) => a - b);
      model.then = before ? M.weekday(before.thenDay) : null;
      model.night = D.universe && D.universe.sessionDate !== model.day ? M.weekday(D.universe.sessionDate) : null;
      scale = { lo: Math.min(...model.rows.map((r) => r.mins[0])), hi: Math.max(...model.rows.map((r) => r.mins[r.mins.length - 1])), top: moves[Math.floor(0.985 * (moves.length - 1))] || 1 };
      if (!S.on || !model.rows.some((r) => r.name === S.on)) S.on = model.rows.filter((r) => !r.funds).sort((a, b) => Math.abs(b.last) - Math.abs(a.last))[0].name;
      const stamp = (model.day ? F.day(model.day) : "") + (model.at && F.time(model.at) !== DASH ? ", " + F.time(model.at) : model.live ? "" : " close");
      kit.note("Sectors", [stamp + "; the feed's tide, not the Floor's count of every sided print", stamp + "; the feed's tide", stamp]);
      arrange();
      detail();
    }

    if (window.ResizeObserver) new ResizeObserver(() => { if (model) requestAnimationFrame(draw); }).observe(grid);
    kit.need("funds");
    return { paint(changed) { if (["breadth", "regime", "funds", "series", "strips", "universe", "live"].some((k) => changed.has(k))) paint(); }, leave() { kit.read("Sectors", null); mark(null); } };
  });
})();
