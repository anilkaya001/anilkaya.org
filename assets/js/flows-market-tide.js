(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable, K = UI && UI.marketKit, M = UI && UI.marketModel;
  if (!L || !T || !K || !M) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, pathOf, runs, nextId, toneOf, hue, hot, f1 } = L;
  const { num, usdS, short, weekday } = M;

  function chart(host, b, o) {
    const pts = b.t.map((_, i) => ({ i, c: b.call[i], p: b.put[i], x: b.px ? b.px[i] : null })).filter((q) => num(q.c) !== null && num(q.p) !== null);
    if (pts.length < 2) return false;
    const axis = M.hourTicks(b);
    stage(host, (el, W, H) => {
      const wide = W >= 560, gut = wide ? 117 : 92, x1 = W - gut, foot = 22, price = o.price && o.price.length > 1 ? Math.min(110, Math.round(H * 0.2)) : 0, yT = price + 12, yB = H - foot - 4;
      const flat = pts.flatMap((q) => [q.c, q.p]).concat(0), hi0 = Math.max(...flat), lo0 = Math.min(...flat), pad = (hi0 - lo0) * 0.05 || 1, hi = hi0 + pad, lo = lo0 - pad;
      const X = axis.x, x = (v) => (v - X[0]) / ((X[X.length - 1] - X[0]) || 1) * x1, y = (v) => yT + (hi - v) / (hi - lo) * (yB - yT);
      const svg = svgIn(el, W, H, o.label);
      let last = -99;
      for (const t of axis.ticks) {
        const px = x(t.v);
        if (px < 22 || px > x1 - 16 || px - last < 46) continue;
        last = px;
        s("path", { class: "lx-hair", d: `M${Math.round(px) + 0.5} 0V${yB}` }, svg);
        s("text", { class: "lx-tx-3", x: f1(px), y: H - 8, "text-anchor": "middle", text: t.label }, svg);
      }
      const P = pts.map((q, i) => ({ x: x(X[q.i]), c: y(q.c), p: y(q.p), net: q.c - q.p, gap: i > 0 && q.i !== pts[i - 1].i + 1 }));
      const e = P[P.length - 1], end = pts[pts.length - 1], net = end.c - end.p, tn = toneOf(net);
      const tags = [{ y: e.c, k: "Calls", v: end.c }, { y: e.p, k: "Puts", v: end.p }, { y: (e.c + e.p) / 2, k: "Net", v: net, net: true }];
      M.spread(tags, 40, yT + 12, yB - 14);
      const each = (get) => runs(P.flatMap((q) => (q.gap ? [null, get(q)] : [get(q)]))).filter((run) => run.length > 1);
      for (const v of M.ticks(lo, hi, H > 420 ? 5 : 3)) {
        const gy = Math.round(y(v)) + 0.5;
        if (gy < yT + 6 || gy > yB - 4) continue;
        s("path", { class: v === 0 ? "lx-rule-l" : "lx-hair", d: `M0 ${gy}H${x1}` }, svg);
        const text = v === 0 ? "0" : usdS(v).replace(/\.0(?=\D*$)/, ""), wideText = 14 + 6.2 * text.length;
        const crossed = P.some((q, i) => i && P[i - 1].x < wideText && ["c", "p"].some((k) => Math.min(P[i - 1][k], q[k]) < gy + 1 && Math.max(P[i - 1][k], q[k]) > gy - 16));
        if (!crossed) s("text", { class: "lx-tx-3", x: 14, y: gy - 5, text }, svg);
        else if (tags.every((t) => Math.abs(t.y - gy) > 25)) s("text", { class: "lx-tx-3", x: x1 + 13, y: gy + 3, text }, svg);
      }
      const fill = { up: "", down: "", flat: "" }, rays = { up: [], down: [], flat: [] }, big = Math.max(...P.map((q) => Math.abs(q.net))) || 1, poly = (list) => "M" + list.map((q) => f1(q[0]) + " " + f1(q[1])).join("L") + "Z";
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], z = P[i];
        if (z.gap) continue;
        if (a.net * z.net >= 0) { fill[toneOf(a.net + z.net)] += poly([[a.x, a.c], [z.x, z.c], [z.x, z.p], [a.x, a.p]]); continue; }
        const u = a.net / (a.net - z.net), m = [a.x + (z.x - a.x) * u, a.c + (z.c - a.c) * u];
        fill[toneOf(a.net)] += poly([[a.x, a.c], m, [a.x, a.p]]);
        fill[toneOf(z.net)] += poly([m, [z.x, z.c], [z.x, z.p]]);
      }
      const defs = svg.querySelector("defs") || s("defs", null, svg);
      for (const tone of ["up", "down"]) {
        if (!fill[tone]) continue;
        const id = nextId("t"), g = s("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: 0, x2: x1, y1: 0, y2: 0 }, defs);
        s("stop", { offset: 0, "stop-color": hue(tone), "stop-opacity": 0.03 }, g);
        s("stop", { offset: 1, "stop-color": hue(tone), "stop-opacity": 0.2 }, g);
        s("path", { d: fill[tone], fill: `url(#${id})` }, svg);
      }
      P.forEach((q, i) => { if (i === P.length - 1) return; const tone = toneOf(q.net), k = Math.min(3, Math.floor(4 * Math.abs(q.net) / big)); (rays[tone][k] = rays[tone][k] || []).push(`M${f1(q.x)} ${f1(q.c)}V${f1(q.p)}`); });
      for (const tone of ["up", "down"]) rays[tone].forEach((d, k) => { if (d) s("path", { d: d.join(""), stroke: hue(tone), "stroke-width": 1, "stroke-opacity": [0.1, 0.18, 0.28, 0.4][k], fill: "none" }, svg); });
      for (const run of each((q) => [q.x, q.c])) beam(svg, pathOf(run), { tone: "up", w: 1.7, k: 0.7 });
      for (const run of each((q) => [q.x, q.p])) beam(svg, pathOf(run), { tone: "down", w: 1.7, k: 0.7 });
      beam(svg, `M${f1(e.x)} ${f1(e.c)}V${f1(e.p)}`, { tone: tn, w: 2.2, k: 1, cap: "butt" });
      point(svg, e.x, e.c, { tone: "up", r: 3, k: 1 });
      point(svg, e.x, e.p, { tone: "down", r: 3, k: 1 });
      for (const t of tags) {
        const g = s("g", null, svg);
        s("text", { class: "lx-tx-2", x: x1 + 13, y: f1(t.y - 6), text: t.k }, g);
        s("text", { class: "lx-tag" + (t.net ? " is-net" : ""), "data-tone": t.net ? tn : null, x: x1 + 13, y: f1(t.y + (t.net ? 13 : 9)), text: usdS(t.v) }, g);
      }
      let line = null;
      if (price) {
        const ps = o.price.map((v, i) => [i, num(v)]).filter((q) => q[1] !== null && q[0] < X.length), top = Math.max(...ps.map((q) => q[1])), low = Math.min(...ps.map((q) => q[1])), py = (v) => 14 + (top - v) / ((top - low) || 1) * (price - 26);
        line = new Map(ps.map((q) => [q[0], [x(X[q[0]]), py(q[1])]]));
        const path = [...line.values()], z = path[path.length - 1];
        for (const run of runs(ps.flatMap((q, i) => (i && q[0] !== ps[i - 1][0] + 1 ? [null, line.get(q[0])] : [line.get(q[0])])))) if (run.length > 1) beam(svg, pathOf(run), { tone: "white", w: 1.2, k: 0.25 });
        point(svg, z[0], z[1], { tone: "white", r: 2, k: 0.6 });
        s("text", { class: "lx-tx-2", x: x1 + 13, y: f1(z[1] - 2), text: o.priceName }, svg);
        s("text", { class: "lx-tag", x: x1 + 13, y: f1(z[1] + 13), text: F.px(num(o.last) === null ? ps[ps.length - 1][1] : o.last, 2) }, svg);
        s("path", { class: "lx-hair", d: `M0 ${price + 0.5}H${x1}` }, svg);
      }
      K.trace(el, svg, {
        id: "Tide", label: o.label, xs: P.map((q) => q.x), keys: pts.map((q) => b.t[q.i]), top: 4, bottom: yB,
        at(i) {
          const q = pts[i], w = P[i], at = line && line.get(q.i), v = q.c - q.p;
          return {
            parts: [K.pair("", F.time(b.t[q.i])), K.pair("calls", usdS(q.c), "up"), K.pair("puts", usdS(q.p), "down"), K.pair("net", usdS(v), toneOf(v)), at && o.price ? K.pair(o.priceName, F.px(o.price[q.i], 2)) : null],
            dots: [{ x: w.x, y: w.c, tone: "up" }, { x: w.x, y: w.p, tone: "down" }].concat(at ? [{ x: at[0], y: at[1], tone: "white" }] : []),
          };
        },
      });
    });
    return true;
  }

  function year(host, t) {
    const rows = t.live && t.net !== null ? t.days.concat({ d: t.day, net: t.net, run: true }) : t.days, at = rows[rows.length - 1];
    host.hidden = rows.length < 20;
    if (host.hidden) return;
    stage(host, (el, W, H) => {
      const wide = W >= 560, gut = wide ? 117 : 92, x1 = W - gut, top = 12, foot = 18, svg = svgIn(el, W, H, "Net tide of the last " + rows.length + " sessions, " + F.day(rows[0].d) + " to " + F.day(at.d) + ".");
      const pitch = Math.max(2, (x1 - 14) / rows.length), shown = rows.slice(-Math.floor((x1 - 14) / pitch)), bw = pitch >= 7 ? 4 : pitch >= 4.4 ? 3 : pitch >= 3 ? 2 : 1, x0 = x1 - shown.length * pitch, x = (i) => Math.round(x0 + i * pitch);
      const nets = rows.map((r) => r.net), hi = Math.max(0, ...nets), lo = Math.min(0, ...nets), y = (v) => Math.round(top + (hi - v) / ((hi - lo) || 1) * (H - foot - top)) + 0.5, zero = y(0);
      const strong = nets.map(Math.abs).sort((a, b) => a - b)[Math.floor(0.98 * (nets.length - 1))] || 1, bins = new Map();
      const turns = shown.map((r, i) => [r.d.slice(0, 7), i]).filter((q, i, all) => i && q[0] !== all[i - 1][0]), every = Math.max(1, Math.ceil(44 / Math.max(1, turns.length > 1 ? (x(turns[turns.length - 1][1]) - x(turns[0][1])) / (turns.length - 1) : 99))), named = new Map(turns.filter((q, i) => (turns.length - 1 - i) % every === 0).map((q) => [q[1], q[0]]));
      shown.forEach((r, i) => {
        const k = Math.min(3, Math.floor(4 * Math.min(1, Math.abs(r.net) / strong))), way = toneOf(r.net), key = way + k, end = y(r.net);
        if (!r.run && r !== at && way !== "flat") bins.set(key, (bins.get(key) || "") + `M${x(i) + bw / 2} ${zero}V${Math.abs(end - zero) < 1 ? zero + (r.net >= 0 ? -1 : 1) : end}`);
        if (!named.has(i) || x(i) > x1 - 12 || x(i) < 16) return;
        s("text", { class: "lx-tx-3", x: x(i), y: H - 5, "text-anchor": "middle", text: F.day(r.d).split(" ")[0] }, svg);
      });
      for (const [key, d] of bins) s("path", { d, fill: "none", stroke: key.endsWith("3") ? hot(key.slice(0, -1)) : hue(key.slice(0, -1)), "stroke-width": bw, "stroke-opacity": [0.3, 0.5, 0.74, 1][Number(key.slice(-1))] }, svg);
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${x1 + 34}` }, svg);
      const now = y(at.net), rug = ["", "", "", ""], rx = x1 + 10, rw = 24;
      for (const [gy, c] of L.rugBins(t.past.map((r) => r.net), y)) rug[Math.min(4, c) - 1] += `M${rx} ${gy + 0.5}h${rw}`;
      rug.forEach((d, i) => { if (d) s("path", { class: "lx-rug", "data-n": i + 1, d }, svg); });
      beam(svg, `M${x(shown.length - 1) + bw / 2} ${zero}V${now}`, { tone: toneOf(at.net), w: bw + 1, k: 1, cap: "butt" });
      s("path", { class: "lx-ref", d: `M${x(shown.length - 1) + bw + 2} ${now}H${rx}` }, svg);
      beam(svg, `M${rx - 1} ${now}h${rw + 2}`, { tone: toneOf(at.net), w: 2, k: 1, cap: "butt" });
      const marks = [{ y: now, text: at.run ? "now" : "close", one: true }, { y: y(hi), text: usdS(hi) }, { y: y(lo), text: usdS(lo) }];
      const fixed = marks[0].y;
      for (const q of marks) if (q.one || Math.abs(q.y - fixed) > 13) s("text", { class: q.one ? "lx-tx-1" : "lx-tx-3", x: rx + rw + 6, y: f1(Math.max(9, Math.min(H - foot + 4, q.y + 3.5))), text: q.text }, svg);
      K.trace(el, svg, { id: "Tide", label: "Net tide by session.", xs: shown.map((r, i) => x(i) + bw / 2), keys: shown.map((r) => r.d), top: 2, bottom: H - foot,
        at(i) { const r = shown[i]; return { parts: [K.pair("", weekday(r.d) + ", " + F.day(r.d) + (r.run ? " so far" : "")), K.pair("net", usdS(r.net), toneOf(r.net))], dots: [] }; } });
    });
  }

  const facts = (rows) => h("div", { class: "mk-facts" }, rows.filter(Boolean).map(([k, v, tone]) => h("span", { class: "lx-pair" }, k + " ", h("b", { "data-tone": tone && tone !== "flat" ? tone : null }, v))));

  K.view("tide", (panel, kit) => {
    const { D } = kit, body = kit.body("Tide"), line = h("div", { class: "mk-factrow" }), plot = h("div", { class: "mk-plot lx-bleed" }), ledger = h("div", { class: "mk-year lx-bleed" });
    body.append(line, plot, ledger);
    panel.querySelector("#mkTide").classList.add("is-lead");
    let pick = "market", list = [];

    const books = kit.list(kit.body("Books"), {
      label: "The session's tide by book", key: (r) => r.k, fill: [24, 96],
      cols: (w, coarse) => [
        { k: "t", t: "Book", l: true, lead: true, min: 122, w: "minmax(122px, 1fr)", p: 0, f(n, r) { if (n.mkL === r.k) return; n.mkL = r.k; n.title = r.note; n.replaceChildren(...[n.querySelector(".lx-go"), h("b", { class: "lx-tk" }, r.name)].filter(Boolean)); } },
        T.cell.spark((r) => ({ values: r.b.net, ref: 0, tone: toneOf(r.net) }), { t: "Session", l: true, min: 70, w: "minmax(70px, 1.2fr)", p: coarse ? 1 : 2 }),
        T.cell.text((r) => F.money(r.call, true), { k: "c", t: "Calls", min: 68, p: 3, said: "Net premium in calls: bought less sold" }),
        T.cell.text((r) => F.money(r.put, true), { k: "p", t: "Puts", min: 68, p: 3, said: "Net premium in puts: bought less sold" }),
        T.cell.money((r) => r.net, { k: "net", t: "Net", min: 70, p: 0 }),
      ],
      said: (r) => r.name + ", net " + usdS(r.net) + ". Draw its session.",
      on: (r) => r.k === pick,
      pick(r) { pick = r.k; paint(); if (kit.phone()) panel.scrollIntoView({ block: "start" }); return true; },
    }, { title: "The session's tide by book", word: "more books" });
    const funds = kit.list(kit.body("Funds"), {
      label: "Fund shares created and redeemed", key: (r) => r.t, href: (r) => kit.open(r.t), fill: [24, 40],
      said: (r) => r.t + ", " + F.day(r.day) + ", " + (r.usd === 0 ? "none created or redeemed" : usdS(r.usd) + (r.usd > 0 ? " created" : " redeemed")) + ". Open its page.",
      cols: () => [
        { k: "t", t: "Fund", l: true, lead: true, min: 90, w: "minmax(90px, 0.6fr)", p: 0, f(n, r) { const key = r.t + r.day; if (n.mkL === key) return; n.mkL = key; n.replaceChildren(...[n.querySelector(".lx-go"), h("b", { class: "lx-tk" }, r.t), h("small", { class: "lx-tf" }, r.day ? F.day(r.day) : DASH)].filter(Boolean)); } },
        T.cell.text((r) => F.money(r.usd, true), { k: "u", t: "Created", min: 66, p: 0, said: "Value of the fund's shares created on that day; below zero, redeemed" }),
        T.cell.text((r) => (r.sum === null ? null : F.money(r.sum, true)), { k: "c", t: "20 sessions", min: 68, p: 1, said: "The same, summed over 20 sessions" }),
        T.cell.range((r) => ({ v: r.z, lo: -1, hi: 1, said: r.z === null ? null : F.px(Math.abs(r.z), 1) + " standard deviations " + (r.z < 0 ? "under" : "over") + " its earlier 20-session sums, " + r.n + " of them", why: "Too few earlier sums to place it" }), { k: "z", t: "Against its past", min: 84, w: "minmax(84px, 1fr)", p: 3, half: 3, tone: "white", said: "Its 20-session sum against its earlier ones; brackets are one standard deviation" }),
        T.cell.money((r) => r.net, { k: "net", t: "Options net", min: 68, p: 0, said: "Net premium in the fund's own options in the live session" }),
      ],
    }, { title: "Fund shares created and redeemed", word: "more funds" });
    const sectors = kit.list(kit.body("Breadth"), {
      label: "Breadth by sector", key: (r) => r.name, fill: [24, 40], sorts: true,
      cols: () => [
        { k: "t", t: "Sector", l: true, lead: true, min: 98, w: "minmax(98px, 1fr)", p: 0, f(n, r) { T.put(n, short(r.name)); T.attr(n, "title", r.name); n.style.color = "var(--label-1)"; } },
        T.cell.text((r) => F.int(r.bought), { k: "b", t: "Bought", min: 44, p: 2, by: (r) => r.bought }),
        T.cell.text((r) => F.int(r.sold), { k: "o", t: "Sold", min: 34, p: 2, by: (r) => r.sold }),
        T.cell.share((r) => ({ v: r.share, mark: 0.5, said: r.bought + " of " + (r.bought + r.sold) + " names had positive net premium" }), { t: "Share bought", min: 92, w: "minmax(92px, 1fr)", p: 0 }),
        T.cell.day((r) => r.day, { t: "Day", min: 52, p: 1, said: "The middle name's move on the day" }),
        T.cell.text((r) => (r.iv === null ? null : F.pct(r.iv, 0)), { k: "iv", t: "IV", min: 32, p: 3, by: (r) => r.iv, said: "The middle name's 30-day implied volatility" }),
      ],
    }, { title: "Breadth by sector", word: "more sectors" });
    const crowd = { p: h("div", { class: "lx-plot mk-crowd-p" }), h: h("div", { class: "mk-crowd-l" }), f: h("div", { class: "mk-crowd-l" }) };
    kit.body("Breadth").prepend(h("div", { class: "mk-crowd" }, crowd.h, crowd.p, crowd.f));
    const names = kit.list(kit.body("Names"), {
      label: "Names with the largest net premium", key: (r) => r.t, href: (r) => kit.open(r.t), said: (r) => r.t + ", net premium " + usdS(r.net) + ". Open its page.", fill: [24, 30],
      cols: () => [
        T.cell.name({ min: 150, fr: 1.4 }),
        T.cell.price((r) => r.px, { p: 2 }), T.cell.day((r) => r.chg, { p: 1 }),
        T.cell.range((r) => ({ v: r.net / r.top, said: "Net premium against the largest in this list" }), { t: "", min: 80, w: "minmax(80px, 1fr)", half: 1, p: 3 }),
        T.cell.money((r) => r.net, { p: 0 }),
      ],
    }, { title: "Net premium by name", word: "more names" });

    function nets() {
      const S = M.okFeed(D.strips), P = M.okFeed(D.pulse), out = [];
      if (S && Array.isArray(S.fields) && S.rows) {
        const f = (k) => S.fields.indexOf(k), ni = f("net"), pi = f("px"), ci = f("chg");
        for (const t of Object.keys(S.rows)) { const r = S.rows[t]; if (Array.isArray(r) && num(r[ni]) !== null) out.push({ t, net: r[ni], px: num(r[pi]), chg: num(r[ci]) }); }
      }
      if (out.length >= 20) return { rows: out, day: M.dayOf(S), live: true };
      const q = P && P.netImpact && Array.isArray(P.netImpact.rows) ? P.netImpact.rows : [];
      return { rows: q.filter((r) => r && r.t && num(r.netPrem) !== null).map((r) => ({ t: r.t, net: r.netPrem, px: null, chg: null })), day: P ? P.sessionDate : null, live: false };
    }

    function paint() {
      const t = M.tideNow(D);
      moved();
      if (!t.market) { if (D.live !== undefined || D.pulse !== undefined) { const key = M.unread(D.live) ? "live" : "pulse"; kit.gone(body, key, "The session's tide"); kit.gone(kit.body("Books"), key, "The books"); } impact(); breadth(); return; }
      const all = [["market", "Whole market", "The feed's running total across listed options, after its own filter", t.market], ["zero", "0DTE", "Options that expire today", t.zero], ["week", "This week", "Options that expire inside a week", t.week], ["SPY", "S&P 500 names", "The stocks SPY holds, not SPY's own options", t.held.SPY], ["QQQ", "Nasdaq-100 names", "The stocks QQQ holds, not QQQ's own options", t.held.QQQ], ["IWM", "Russell names", "The stocks IWM holds, not IWM's own options", t.held.IWM], ["DIA", "Dow names", "The stocks DIA holds, not DIA's own options", t.held.DIA]];
      list = all.filter(([, , , b]) => b && b.n >= 2).map(([k, name, note, b]) => ({ k, name, note, b, call: M.lastOf(b.call), put: M.lastOf(b.put), net: M.lastOf(b.net) }));
      const now = list.find((r) => r.k === pick) || list[0];
      if (!now) { for (const id of ["Tide", "Books"]) kit.hush(kit.body(id), id === "Tide" ? "The session has one reading so far" : "No book has a line yet"); return; }
      pick = now.k;
      kit.back(body);
      kit.back(kit.body("Books"));
      books.set(list);
      kit.say("Books", M.booksSaid(list) || "Tide by book");
      const whole = now.k === "market", span = M.known(now.b.net), at = now.b.at;
      kit.say("Tide", whole ? M.tideSaid(t) : now.name + ": net tide is " + usdS(now.net) + ".");
      kit.note("Tide", now.b.day ? F.day(now.b.day) + (at && F.time(at) !== DASH ? ", " + F.time(at) : "") : "", whole ? null : h("button", { type: "button", class: "ui-more mk-back", onclick: () => { pick = "market"; paint(); } }, "Whole market"));
      line.replaceChildren(facts(whole ? [["Session high", usdS(t.hi)], ["low", usdS(t.lo)], t.zero ? ["0DTE", usdS(M.lastOf(t.zero.net)), toneOf(M.lastOf(t.zero.net))] : null, t.prev ? [weekday(t.prev.d) + " close", usdS(t.prev.net), toneOf(t.prev.net)] : null, t.mid === null ? null : [t.past.length > 240 ? "year's median" : "median of " + t.past.length, usdS(t.mid)], t.stand ? ["percentile", M.nth(t.stand.pct) + " of " + t.stand.n] : null]
        : [["Session high", usdS(Math.max(...span))], ["low", usdS(Math.min(...span))]]));
      const twin = t.held.QQQ, own = twin && twin.px && twin.t.length === now.b.t.length && twin.day === now.b.day ? twin.px : null, strip = own ? null : pathFor(D, now.b), Q = M.fund(D, "QQQ");
      chart(plot, now.b, { label: now.name + ": net premium in calls and puts through the session.", price: own || strip, priceName: "QQQ", last: Q.day === now.b.day ? Q.px : null });
      if (whole) year(ledger, t); else ledger.hidden = true;
      impact();
      breadth();
    }

    function moved() {
      const rows = M.created(D), box = kit.body("Funds");
      if (!rows.length) { if (D.regime !== undefined) { if (M.okFeed(D.regime)) kit.hush(box, "The feed returned no fund flows"); else kit.gone(box, "regime", "Fund shares"); } return; }
      kit.back(box);
      funds.set(rows);
      kit.say("Funds", M.createdSaid(rows), "Shares created and redeemed");
    }

    function impact() {
      const n = nets(), top = Math.max(1, ...n.rows.map((r) => Math.abs(r.net))), box = kit.body("Names");
      if (!n.rows.length) { if (D.strips !== undefined && D.pulse !== undefined) kit.gone(box, M.unread(D.strips) ? "strips" : "pulse", "Net premium by name"); return; }
      kit.back(box);
      for (const r of n.rows) r.top = top;
      n.rows.sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
      names.set(n.rows);
      const best = n.rows.filter((r) => r.net > 0)[0], worst = n.rows.filter((r) => r.net < 0)[0];
      kit.say("Names", best && worst ? best.t + " was bought most, " + worst.t + " sold most." : "Largest net premium");
      kit.note("Names", (n.day ? F.day(n.day) : "") + (n.live ? ", " + n.rows.length + " names followed live" : ""));
    }

    function pathFor(D2, b) {
      const Q = M.okFeed(D2.series);
      if (!Q || !Q.cols || !Q.cols.px || !Array.isArray(Q.cols.px.QQQ) || !Array.isArray(Q.t) || M.dayOf(Q) !== b.day) return null;
      const scale = Q.scale ? num(Q.scale.px) || 1 : 1, base = Q.base ? num(Q.base.QQQ) || 0 : 0, at = Q.t.map((x) => Date.parse(x)), out = [];
      for (const t of b.t) { const ms = Date.parse(t); let j = -1; for (let i = 0; i < at.length; i++) if (at[i] <= ms + 6e4) j = i; const v = j < 0 ? null : num(Q.cols.px.QQQ[j]); out.push(v === null ? null : base + v * scale); }
      return M.known(out).length > 3 ? out : null;
    }

    function breadth() {
      const m = M.okFeed(D.market), rows = M.sectorBreadth(D.universe), b = kit.body("Breadth");
      if (!rows.length) { if (D.universe !== undefined) kit.gone(b, "universe", "Breadth"); return; }
      kit.back(b);
      b.style.setProperty("--n", rows.length);
      sectors.set(rows);
      const U = D.universe, tilt = M.column(U, "tilt"), size = M.column(U, "mcap"), big = U.t.map((t, i) => ({ t, v: tilt[i], m: size[i] })).filter((r) => num(r.v) !== null && r.m >= 5e10).sort((a, b) => a.v - b.v), b0 = m && m.breadth;
      const ends = (list) => h("span", { title: "Largest net premium for their own premium, among companies worth over $50B" }, list.flatMap((r) => [h("a", { href: kit.open(r.t) }, r.t), " " + F.pct(r.v, 0, true) + "  "]));
      if (b0) crowd.h.replaceChildren(h("span", null, h("b", { "data-tone": "down" }, F.int(b0.bear)), " sold"), h("span", null, "bought ", h("b", { "data-tone": "up" }, F.int(b0.bull))));
      if (big.length > 12) for (const n of [4, 3, 2]) { crowd.f.replaceChildren(ends(big.slice(0, n)), ends(big.slice(-n).reverse())); if (crowd.f.scrollWidth <= crowd.f.clientWidth) break; }
      L.spectrum(crowd.p, tilt, { label: "Every screened name by net premium over its own premium, most sold first." });
      const told = M.breadthSaid(m, rows);
      kit.say("Breadth", told || "Breadth by sector", told ? told.replace(/;.*$/, ".") : null);
      kit.note("Breadth", D.universe && D.universe.sessionDate ? F.day(D.universe.sessionDate) + " close" : "");
    }

    return { paint(changed) { if (["live", "pulse", "breadth", "daily", "strips", "series", "universe", "market", "regime"].some((k) => changed.has(k))) paint(); }, leave() { kit.read("Tide", null); } };
  });
})();
