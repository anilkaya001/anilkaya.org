(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable, K = UI && UI.marketKit, M = UI && UI.marketModel;
  if (!L || !T || !K || !M) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, nextId, f1, f3, ink, rgba, hot, hue } = L;
  const { num, times } = M;
  const FUNDS = ["SPY", "QQQ", "IWM", "DIA"], LARGE = 5e10, HALF = Math.log(2) * 1.5;
  const TENORS = [["v1", 1], ["v5", 5], ["v7", 7], ["v14", 14], ["v30", 30], ["v60", 60], ["v90", 90], ["v180", 180], ["v365", 365]];
  const pct = (v, dp = 0) => F.pct(v, dp), pts = (v) => (num(v) === null ? null : F.signed(v * 100, 1)), times2 = (v) => F.px(v, 2) + "\u00d7";

  function cloudOf(D) {
    const U = M.okFeed(D.universe), N = M.okFeed(D.voldesk);
    if (!U || !Array.isArray(U.t)) return null;
    const c = {};
    for (const k of ["iv30", "rv20", "ivp", "dIv1d", "vrpPost", "mcap", "ed"]) c[k] = M.column(U, k);
    const at = (k, i) => num(c[k][i]), rows = [], S = M.okFeed(D.strips), hz = F.horizon(U.hz) ? U.hz : null, gone = F.elapsed(U.sessionDate, U.ahead || [], M.dayOf(S) || U.sessionDate);
    U.t.forEach((t, i) => {
      const iv = at("iv30", i), rv = at("rv20", i), ed = at("ed", i), left = ed === null || gone === null || ed < gone ? null : ed - gone;
      if (iv > 0 && rv > 0) rows.push({ t, iv, rv, ratio: iv / rv, ivp: at("ivp", i), d1: at("dIv1d", i), post: at("vrpPost", i), mcap: at("mcap", i), ed, left, soon: hz !== null && left !== null && left <= hz });
    });
    const funds = FUNDS.map((t) => { const st = N && N.ivrv && N.ivrv[t] ? N.ivrv[t].stats : null; return st && num(st.iv) > 0 && num(st.rv) > 0 ? { t, fund: true, iv: st.iv, rv: st.rv, ratio: st.iv / st.rv, ivp: null, d1: null, post: null, mcap: null, ed: null, left: null, soon: false } : null; }).filter(Boolean);
    return { rows, funds, day: U.sessionDate, hz, dear: rows.filter((r) => r.iv > r.rv).length, cheap: rows.filter((r) => r.iv < r.rv).length, iv: M.median(rows.map((r) => r.iv)), rv: M.median(rows.map((r) => r.rv)) };
  }

  const cloudSaid = (m) => {
    if (!m || !m.rows.length) return null;
    const n = m.rows.length, below = m.cheap >= m.dear;
    return "Implied sits " + (below ? "below" : "above") + " the last month's realised in " + F.int(below ? m.cheap : m.dear) + " of " + F.int(n) + " names.";
  };

  function curvesOf(D) {
    const V = M.okFeed(D.vol), N = M.okFeed(D.voldesk);
    return FUNDS.map((t) => {
      const l = V && V.index && V.index[t] && V.index[t].status === "ok" ? V.index[t] : null, f = N && N.term && N.term.funds && N.term.funds[t] && N.term.funds[t].status === "ok" ? N.term.funds[t] : null, st = (N && N.ivrv && N.ivrv[t] && N.ivrv[t].stats) || {};
      const live = l ? TENORS.map(([k, d]) => [d, num(l[k])]).filter((p) => p[1] > 0) : [], night = f && Array.isArray(f.points) ? f.points.filter((p) => num(p[0]) > 0 && num(p[1]) > 0) : [];
      const now = live.length > 2, iv30 = now && num(l.v30) ? l.v30 : f ? num(f.iv30) : null, iv90 = now && num(l.v90) ? l.v90 : f ? num(f.iv90) : null, lo = num(st.ivLow), hi = num(st.ivHigh);
      return { t, now, pts: now ? live : night, before: now ? night : [], day: now ? l.date : f ? f.asOf : null, was: now && f ? num(f.iv30) : null, wasDay: f ? f.asOf : null, iv30, iv90, lo, hi, place: iv30 !== null && lo !== null && hi !== null && hi > lo ? Math.max(0, Math.min(1, (iv30 - lo) / (hi - lo))) : null, rv: l && num(l.rv) ? l.rv : num(st.rv) };
    }).filter((c) => c.pts.length > 2);
  }

  const curveSaid = (cs) => {
    const c = cs.find((x) => x.t === "SPY") || cs[0];
    if (!c || c.iv30 === null || c.iv90 === null) return null;
    const d = c.iv90 - c.iv30;
    return c.t + "'s curve " + (Math.abs(d) < 0.0025 ? "is flat" : d > 0 ? "slopes up" : "slopes down") + ": " + pct(c.iv30, 1) + " at 30 days, " + pct(c.iv90, 1) + " at 90.";
  };

  function cloud(host, m, o) {
    const all = m.rows.concat(m.funds), order = all.slice().sort((a, b) => a.ratio - b.ratio), pos = new Map();
    let mark = () => {};
    stage(host, (el, W, H) => {
      const small = W < 560, left = small ? 44 : 52, right = 12, top = 8, foot = 34, base = H - foot, ih = base - top, iw = W - left - right, LO = 0.1, oct = Math.min(ih / Math.log2(1.3 / LO), iw / Math.log2(2.2 / LO)), HI = LO * Math.pow(2, ih / oct), XHI = LO * Math.pow(2, iw / oct);
      const past = (r) => [r.rv < LO ? -1 : r.rv > XHI ? 1 : 0, r.iv < LO ? 1 : r.iv > HI ? -1 : 0], off = all.filter((r) => past(r).some(Boolean)), low = (k) => off.some((r) => r[k] < LO);
      const X = (v) => left + Math.log2(Math.max(LO, Math.min(XHI, v)) / LO) * oct, Y = (v) => base - Math.log2(Math.max(LO, Math.min(HI, v)) / LO) * oct;
      const dpr = Math.min(3, window.devicePixelRatio || 1), cv = h("canvas", { class: "lx-cv mk-cloud", width: Math.round(W * dpr), height: Math.round(H * dpr), "aria-hidden": "true" }), g = cv.getContext("2d");
      const under = svgIn(el, W, H, ""), defs = s("defs", null, under), clip = nextId("v");
      s("rect", { x: left, y: top, width: iw, height: ih }, s("clipPath", { id: clip }, defs));
      el.append(cv);
      const svg = svgIn(el, W, H, cloudSaid(m));
      for (const v of [0.1, 0.2, 0.4, 0.8, 1.6, 3.2]) {
        if (v <= XHI) { const px = Math.round(X(v)) + 0.5; s("path", { class: "lx-hair", d: `M${px} ${top}V${base}` }, under); s("text", { class: "lx-tx-3", x: px, y: H - 6, "text-anchor": v === LO ? "start" : "middle", text: (v === LO && low("rv") ? "\u2264" : "") + pct(v) }, under); }
        if (v <= HI) { const py = Math.round(Y(v)) + 0.5; s("path", { class: "lx-hair", d: `M${left} ${py}H${W - right}` }, under); s("text", { class: "lx-tx-3", x: left - 14, y: py + 3.5, "text-anchor": "end", text: (v === LO && low("iv") ? "\u2264" : "") + pct(v) }, under); }
      }
      const line = (k) => { const x0 = Math.max(LO, LO / k), x1 = Math.min(XHI, HI / k); return x1 > x0 ? [X(x0), base - Math.log2(x0 * k / LO) * oct, X(x1), base - Math.log2(x1 * k / LO) * oct] : null; };
      for (const [k, text] of [[2, "twice"], [0.5, "half"]]) {
        const q = line(k);
        if (!q) continue;
        s("path", { class: "lx-ref", d: `M${f1(q[0])} ${f1(q[1])}L${f1(q[2])} ${f1(q[3])}` }, under);
        if (!small) s("text", { class: "lx-tx-3", x: f1(Math.min(W - right - 4, q[2] + 6)), y: f1(q[3] + 11), "text-anchor": q[2] + 40 > W - right ? "end" : "start", text }, under);
      }
      const d = line(1);
      beam(under, `M${f1(d[0])} ${f1(d[1])}L${f1(d[2])} ${f1(d[3])}`, { tone: "white", w: 1.1, k: 0.35, a: 0.75 });
      const tight = d[2] + 40 > W;
      s("text", { class: "lx-tx-2", x: f1(tight ? d[2] - 18 : d[2] + 6), y: f1(d[3] + 11), "text-anchor": tight ? "end" : "start", text: "equal" }, under);

      const rug = (vals, at, d2) => { const by = ["", "", "", ""]; for (const [px, c] of L.rugBins(vals, at)) by[Math.min(4, c) - 1] += d2(px); by.forEach((path, i) => { if (path) s("path", { class: "lx-rug", "data-n": i + 1, d: path }, under); }); };
      rug(m.rows.map((r) => r.iv), Y, (py) => `M${left - 10} ${py + 0.5}h8`);
      rug(m.rows.map((r) => r.rv), X, (px) => `M${px + 0.5} ${base + 2}v8`);
      beam(under, `M${left - 11} ${f1(Y(m.iv))}h11`, { tone: "white", w: 1.8, k: 0.8, cap: "butt" });
      beam(under, `M${f1(X(m.rv))} ${base}v11`, { tone: "white", w: 1.8, k: 0.8, cap: "butt" });

      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const ice = ink("--ice"), lit = ink("--ice-hot"), white = ink("--white-hot"), glow = (c) => { const q = h("canvas", { width: 64, height: 64 }), t = q.getContext("2d"), r = t.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, rgba(c, 0.55)); r.addColorStop(0.35, rgba(c, 0.16)); r.addColorStop(1, rgba(c, 0)); t.fillStyle = r; t.fillRect(0, 0, 64, 64); return q; };
        const halo = glow(ice), haloW = glow(white), cap = Math.max(...m.rows.map((r) => r.mcap || 0)) || 1, grow = small ? 0.75 : W > 1200 ? 1.35 : 1;
        for (const r of all.slice().sort((a, b) => (a.fund ? 1 : 0) - (b.fund ? 1 : 0) || Math.abs(Math.log(a.ratio)) - Math.abs(Math.log(b.ratio)))) {
          const x = X(r.rv), y = Y(r.iv), k = Math.min(1, Math.abs(Math.log(r.ratio)) / 0.9), rad = (r.fund ? 3 : 1.35 + 3.2 * Math.sqrt((r.mcap || 0) / cap)) * grow, hr = rad * (r.fund ? 5 : 3 + 3 * k), soon = r.soon, [dx, dy] = past(r);
          pos.set(r.t, { x, y, rad, r });
          if (dx || dy) {
            const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, sx = x - 3 * ux, sy = y - 3 * uy;
            g.beginPath(); g.moveTo(sx + 4 * ux, sy + 4 * uy); g.lineTo(sx - 2 * ux - 3 * uy, sy - 2 * uy + 3 * ux); g.lineTo(sx - 2 * ux + 3 * uy, sy - 2 * uy - 3 * ux); g.closePath();
            g.fillStyle = rgba(r.fund ? white : ice, 0.75); g.fill();
            continue;
          }
          g.globalAlpha = r.fund ? 0.9 : 0.12 + 0.75 * k;
          g.drawImage(r.fund ? haloW : halo, x - hr, y - hr, hr * 2, hr * 2);
          g.globalAlpha = 1;
          g.beginPath();
          g.arc(x, y, soon ? rad + 0.8 : rad, 0, 6.2832);
          if (soon) { g.lineWidth = 1.1; g.strokeStyle = rgba(lit, 0.45 + 0.55 * k); g.stroke(); }
          else { g.fillStyle = r.fund ? rgba(white, 1) : rgba(k > 0.55 ? lit : ice, 0.32 + 0.68 * k); g.fill(); }
        }
      }

      const boxes = [], count = (n, word, over) => {
        const x = over ? left + 10 : W - right - 8, y = over ? top + 28 : base - 26, w = 34 + 6.2 * word.length, q = s("text", { class: "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": over ? "start" : "end" }, svg);
        s("tspan", { class: "lx-tx-1 mk-n", text: F.int(n) }, q);
        s("tspan", { dx: 5, text: word }, q);
        boxes.push([over ? x : x - w, y - 12, over ? x + w : x, y + 4]);
      };
      count(m.dear, "dearer", true);
      count(m.cheap, "cheaper", false);
      s("text", { class: "lx-tx-3", x: left + 10, y: top + 11, text: "Implied, next 30 days" }, svg);
      s("text", { class: "lx-tx-3", x: W - right - 8, y: base - 9, "text-anchor": "end", text: "Realised, last 20 sessions" }, svg);
      boxes.push([left, top, left + 130, top + 16], [W - right - 150, base - 22, W - right, base]);
      const hit = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) || b[0] < left || b[2] > W - right || b[1] < top || b[3] > base;
      const bigs = m.rows.filter((r) => r.mcap >= LARGE), far = bigs.slice().sort((a, b) => Math.abs(Math.log(b.ratio)) - Math.abs(Math.log(a.ratio))), mega = bigs.slice().sort((a, b) => b.mcap - a.mcap), pickN = small ? 7 : W > 1200 ? 34 : 18, want = [], lights = [...pos.values()];
      for (let i = 0; want.length < 4 * pickN && i < bigs.length; i++) for (const r of [mega[i], far[i]]) if (r && !want.includes(r)) want.push(r);
      const lit = (b, own) => lights.reduce((n, q) => n + (q !== own && q.x > b[0] - 2 && q.x < b[2] + 2 && q.y > b[1] - 1 && q.y < b[3] + 2 ? 1 : 0), 0);
      const WAYS = [[0.8, 0.6], [0.5, 0.87], [0.95, 0.3], [-0.87, -0.5], [-0.6, -0.8], [0, 1], [-0.95, 0.3], [0, -1]], apart = (p, w) => {
        for (let d = 20; d <= 92; d += 12) for (const [ax, ay] of WAYS) {
          const ex = p.x + ax * d, ey = p.y + ay * d, x = ax > 0.3 ? ex + 3 : ax < -0.3 ? ex - w - 3 : ex - w / 2, y = ay > 0.8 ? ey + 11 : ay < -0.7 ? ey - 3 : ey + 4, b = [x - 1, y - 10, x + w + 1, y + 2];
          const way = [0.35, 0.5, 0.65, 0.8, 0.95].map((t) => [p.x + ax * d * t, p.y + ay * d * t]);
          if (!hit(b) && !lit(b, p) && !boxes.some((q) => way.some(([u, v]) => u > q[0] && u < q[2] && v > q[1] && v < q[3]))) return [x, y, 0, `M${f1(p.x + ax * (p.rad + 2))} ${f1(p.y + ay * (p.rad + 2))}L${f1(ex)} ${f1(ey)}`, way];
        }
        return null;
      };
      let left2 = pickN;
      for (const r of m.funds.concat(want)) {
        const p = pos.get(r.t);
        if (!p || (!r.fund && left2 <= 0)) continue;
        const w = 7.4 * r.t.length, gap = p.rad + 4, spots = [[p.x + gap, p.y + 4, 0], [p.x - gap - w, p.y + 4, 0], [p.x - w / 2, p.y - gap - 2, 0], [p.x - w / 2, p.y + gap + 10, 0]];
        const open = spots.map((q) => [q[0], q[1], lit([q[0] - 1, q[1] - 10, q[0] + w + 1, q[1] + 2], p)]).filter(([x, y]) => !hit([x - 1, y - 10, x + w + 1, y + 2])).sort((a, b) => a[2] - b[2]), near = open[0] && open[0][2] <= (r.fund ? 9 : small ? 2 : 0) ? open[0] : null;
        const spot = near || (!small && mega.indexOf(r) < 10 ? apart(p, w) : null);
        if (!spot) continue;
        if (!r.fund) left2 -= 1;
        if (spot[3]) { s("path", { class: "mk-lead", d: spot[3] }, svg); for (const [u, v] of spot[4]) boxes.push([u - 2, v - 2, u + 2, v + 2]); }
        boxes.push([spot[0] - 1, spot[1] - 10, spot[0] + w + 1, spot[1] + 2], [p.x - 3, p.y - 3, p.x + 3, p.y + 3]);
        s("text", { class: (r.fund ? "lx-tx-1" : "lx-tx-2") + " mk-over", x: f1(spot[0]), y: f1(spot[1]), text: r.t }, svg);
        p.named = true;
      }

      const ring = s("g", { class: "mk-xh", "aria-hidden": "true" }, svg);
      ring.style.display = "none";
      const rc = s("circle", { r: 7, fill: "none", stroke: hot("white"), "stroke-width": 1.2 }, ring), hair = s("path", { class: "mk-xl", d: "" }, ring), tag = s("text", { class: "lx-tx-1" }, ring);
      mark = (t) => {
        const p = t ? pos.get(t) : null;
        host.mkHeld = p ? t : null;
        ring.style.display = p ? "" : "none";
        if (!p) return null;
        rc.setAttribute("cx", f1(p.x)); rc.setAttribute("cy", f1(p.y)); rc.setAttribute("r", f1(p.rad + 4));
        hair.setAttribute("d", `M${left} ${f1(p.y)}H${f1(p.x - p.rad - 5)}M${f1(p.x)} ${f1(p.y + p.rad + 5)}V${base}`);
        const end = p.x + 60 > W - right;
        tag.setAttribute("x", f1(end ? p.x - p.rad - 8 : p.x + p.rad + 8)); tag.setAttribute("y", f1(p.y - 7)); tag.setAttribute("text-anchor", end ? "end" : "start"); tag.textContent = p.named ? "" : t;
        return p.r;
      };

      if (el.mkTrace) el.mkTrace.abort();
      const ctl = new AbortController(), on = { signal: ctl.signal };
      el.mkTrace = ctl;
      el.tabIndex = 0;
      el.setAttribute("role", "group");
      el.setAttribute("aria-roledescription", "chart");
      el.setAttribute("aria-label", "Implied against realised volatility. Use the arrow keys to read names, dearest to cheapest, and Enter to open one.");
      let at = null, frame = 0;
      const show = (r, aloud) => { at = r; o.read(mark(r ? r.t : null), aloud); };
      const near = (e) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, d2 = 32 * 32; for (const p of pos.values()) { const q = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (q < d2) { d2 = q; best = p.r; } } return best; };
      el.addEventListener("pointermove", (e) => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => show(near(e))); }, on);
      el.addEventListener("pointerleave", (e) => { cancelAnimationFrame(frame); if (e.pointerType !== "touch") show(null); }, on);
      el.addEventListener("click", (e) => { const r = near(e); if (r && e.pointerType !== "touch" && !K.phone()) location.assign(K.open(r.t)); else show(r); }, on);
      el.addEventListener("blur", () => show(null), on);
      el.addEventListener("keydown", (e) => {
        const i = at ? order.indexOf(at) : -1, to = e.key === "ArrowDown" || e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowUp" || e.key === "ArrowRight" ? i + 1 : e.key === "Home" ? order.length - 1 : e.key === "End" ? 0 : null;
        if (e.key === "Escape" && at) { e.stopPropagation(); show(null); return; }
        if (e.key === "Enter" && at) { location.assign(K.open(at.t)); return; }
        if (to === null) return;
        e.preventDefault();
        show(order[i < 0 ? order.length - 1 : Math.max(0, Math.min(order.length - 1, to))], true);
      }, on);
      if (host.mkHeld) show(pos.has(host.mkHeld) ? pos.get(host.mkHeld).r : null);
    });
    return { mark: (t) => mark(t) };
  }

  function curves(host, cs) {
    stage(host, (el, W, H) => {
      const gut = 58, x0 = 34, x1 = W - gut, foot = 18, top = 8, base = H - foot, svg = svgIn(el, W, H, "Implied volatility by days to expiry for the index funds.");
      const every = cs.flatMap((c) => c.pts.concat(c.before)).filter((p) => p[0] <= 400), lo = Math.min(...every.map((p) => p[1])), hi = Math.max(...every.map((p) => p[1])), pad = (hi - lo) * 0.08 || 0.01, a = Math.log(Math.max(1, Math.min(...every.map((p) => p[0])))), b = Math.log(Math.max(...every.map((p) => p[0])));
      const x = (d) => x0 + (Math.log(d) - a) / ((b - a) || 1) * (x1 - x0), y = (v) => base - (v - lo + pad) / (hi - lo + 2 * pad) * (base - top);
      for (const v of M.ticks(lo, hi, H > 260 ? 5 : 3)) { const gy = Math.round(y(v)) + 0.5; s("path", { class: "lx-hair", d: `M${x0} ${gy}H${x1}` }, svg); s("text", { class: "lx-tx-3", x: 0, y: gy + 3.5, text: pct(v) }, svg); }
      for (const d of [1, 7, 30, 90, 180, 365]) { const px = x(d); if (px < x0 - 1 || px > x1 + 1 || (d === 180 && x(365) - px < 46)) continue; s("path", { class: d === 30 ? "lx-ref" : "lx-hair", d: `M${Math.round(px) + 0.5} ${top}V${base}` }, svg); s("text", { class: "lx-tx-3", x: f1(Math.max(x0 + 4, px)), y: H - 4, "text-anchor": "middle", text: d === 365 ? "1 year" : d + "d" }, svg); }
      const tags = [], id = nextId("w"), defs = s("defs", null, svg);
      s("rect", { x: x0, y: 0, width: x1 - x0 + 4, height: base }, s("clipPath", { id }, defs));
      const url = `url(#${id})`;
      for (const c of cs.slice().reverse()) {
        const P = c.pts.filter((p) => p[0] <= 400).map((p) => [x(p[0]), y(p[1])]), B = c.before.filter((p) => p[0] <= 400).map((p) => [x(p[0]), y(p[1])]), lead = c.t === "SPY", e = P[P.length - 1];
        if (B.length > 2) s("path", { d: smooth(B), fill: "none", "clip-path": url, stroke: hue("flat"), "stroke-width": 1, "stroke-opacity": 0.8, "stroke-dasharray": "1 3", "stroke-linecap": "round" }, svg);
        beam(svg, smooth(P), { tone: lead ? "white" : "ice", w: lead ? 1.8 : 1.3, k: lead ? 0.8 : c.now ? 0.45 : 0.12, a: c.now ? null : 0.6 });
        const q = c.iv30 === null ? null : [x(30), y(c.iv30)];
        if (q) point(svg, q[0], q[1], { tone: lead ? "white" : "ice", r: 2.4, k: lead ? 0.9 : 0.5 });
        tags.push({ t: c.t, y: e[1], y0: e[1], lead, now: c.now });
      }
      M.spread(tags, 14, top + 8, base - 2);
      for (const t of tags) s("text", { class: t.lead ? "lx-tx-1" : "lx-tx-2", x: x1 + 12, y: f1(t.y + 4), text: t.t }, svg);
      const days = [...new Set(cs.flatMap((c) => c.pts.map((p) => p[0])).filter((d) => d <= 400))].sort((p, q) => p - q);
      const read = (c, d) => { let i = 0; while (i < c.pts.length - 1 && c.pts[i + 1][0] <= d) i++; const p = c.pts[i], q = c.pts[i + 1]; if (!p || p[0] > d) return null; return q && d > p[0] ? p[1] + (q[1] - p[1]) * (Math.log(d) - Math.log(p[0])) / (Math.log(q[0]) - Math.log(p[0])) : p[0] === d || !q ? p[1] : null; };
      K.trace(el, svg, { id: "Term", label: "Implied volatility by days to expiry.", xs: days.map(x), keys: days, top, bottom: base,
        at(i) { const d = days[i], vs = cs.map((c) => ({ c, v: read(c, d) })).filter((q) => q.v !== null); return { parts: [K.pair("", times(d, "day"))].concat(vs.map((q) => K.pair(q.c.t, pct(q.v, 1)))), dots: vs.map((q) => ({ x: x(d), y: y(q.v), tone: q.c.t === "SPY" ? "white" : "ice" })) }; } });
    });
  }

  function matrixOf(D, key) {
    const N = M.okFeed(D.voldesk), X = N && N.matrix, own = X && X[key] && X[key].status === "ok" ? X[key].cells : null, all = X && Array.isArray(X.tickers) ? X.tickers : [];
    if (!own) return null;
    const at = new Map();
    let k = 0;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const c = own[k++]; if (Array.isArray(c) && num(c[0]) !== null) { at.set(i + ":" + j, c[0]); } }
    const kept = all.map((t, i) => [t, i, all.filter((_, j) => j !== i && at.has(Math.min(i, j) + ":" + Math.max(i, j))).length]).filter((q) => q[2] >= Math.max(3, (all.length - 1) / 2));
    return kept.length < 4 ? null : { t: kept.map((q) => q[0]), v: kept.map((p, i) => kept.map((q, j) => (i === j ? null : at.has(Math.min(p[1], q[1]) + ":" + Math.max(p[1], q[1])) ? at.get(Math.min(p[1], q[1]) + ":" + Math.max(p[1], q[1])) : null))), missing: all.length - kept.length };
  }

  function shifts(D) {
    const a = matrixOf(D, "3M"), b = matrixOf(D, "1Y"), out = [];
    if (!a || !b) return out;
    a.t.forEach((t, i) => a.t.slice(0, i).forEach((q, j) => {
      const p = b.t.indexOf(t), r = b.t.indexOf(q), now = a.v[i][j], year = p < 0 || r < 0 ? null : b.v[p][r];
      if (now !== null && year !== null) out.push({ k: q + t, a: q, b: t, now, year });
    }));
    return out.sort((x, y) => Math.abs(y.now - y.year) - Math.abs(x.now - x.year));
  }

  const moved = (q) => {
    if (num(q.implied) === null || num(q.realized21) === null) return null;
    const d = q.realized21 - q.implied;
    return Math.abs(d) < 0.02 ? "The Nasdaq-100 moved together as its options imply." : "The Nasdaq-100 moved together " + (d > 0 ? "more" : "less") + " than its options imply.";
  };

  function together(host, q) {
    const marks = [["implied, 30 days", q.implied, "white"], ["realised, 21 sessions", q.realized21, "ice"], ["63 sessions", q.realized63, "ice"]].filter((r) => num(r[1]) !== null).map(([k, v, tone], i) => ({ k, few: k.replace(/, 30 days$|^realised, /, ""), v, tone, i }));
    if (marks.length < 2) { host.hidden = true; return; }
    host.hidden = false;
    stage(host, (el, W, H) => {
      const lo = Math.min(0, ...marks.map((r) => r.v)), x0 = 6, x1 = W - 6, x = (v) => x0 + (v - lo) / (1 - lo) * (x1 - x0), y = Math.round(H * 0.56) + 0.5, svg = svgIn(el, W, H, "Correlation between the Nasdaq-100's members: " + marks.map((r) => r.k + " " + F.px(r.v, 2)).join(", ") + ".");
      s("path", { class: "lx-rule-l", d: `M${x0} ${y}H${x1}` }, svg);
      for (const v of [0, 0.25, 0.5, 0.75, 1]) { const px = Math.round(x(v)) + 0.5; s("path", { class: "lx-rule-l", d: `M${px} ${y}v5` }, svg); s("text", { class: "lx-tx-3", x: px, y: y + 17, "text-anchor": v === 0 && lo === 0 ? "start" : v === 1 ? "end" : "middle", text: v === 0 ? "0" : v === 1 ? "1" : F.px(v, 2) }, svg); }
      const a = marks.find((r) => r.tone === "white"), b = marks.find((r) => r.tone === "ice");
      if (a && b) beam(svg, `M${f1(x(a.v))} ${y}H${f1(x(b.v))}`, { tone: "ice", w: 1.6, k: 0.6, cap: "butt" });
      const small = W < 430, gap = 10, tags = marks.map((r) => { const say = small ? r.few : r.k; return { ...r, say, w: 5.9 * (say.length + 5) + 2 }; }).sort((p, q2) => p.v - q2.v);
      tags.forEach((t, i) => { const px = x(t.v); t.at = i === 0 ? px - t.w + 8 : px - 2; });
      tags.forEach((t, i) => { t.at = Math.max(t.at, i ? tags[i - 1].at + tags[i - 1].w + gap : x0); });
      for (let i = tags.length - 1, lim = x1; i >= 0; i--) { tags[i].at = Math.max(x0, Math.min(tags[i].at, lim - tags[i].w)); lim = tags[i].at - gap; }
      for (const t of tags) {
        const px = Math.round(x(t.v)) + 0.5, first = t.i < 2;
        beam(svg, `M${px} ${y}V${y - (first ? 13 : 8)}`, { tone: t.tone, w: first ? 2 : 1.4, k: first ? 1 : 0.4, cap: "butt" });
        const g = s("text", { class: "lx-tx-3", x: f1(t.at), y: y - 19 }, svg);
        s("tspan", { text: t.say + " " }, g);
        s("tspan", { class: "lx-tx-1", text: F.px(t.v, 2) }, g);
      }
    });
  }

  function matrix(host, m) {
    stage(host, (el, W, H) => {
      const n = m.t.length, left = 40, foot = 18, c = Math.min(46, Math.floor((W - left) / (n - 1)), Math.floor((H - foot) / (n - 1))), svg = svgIn(el, W, H, "Correlation of daily moves between " + m.t.join(", ") + ".");
      for (let i = 1; i < n; i++) {
        s("text", { class: "lx-tx-2", x: left - 8, y: f1((i - 1) * c + c / 2 + 4), "text-anchor": "end", text: m.t[i] }, svg);
        for (let j = 0; j < i; j++) {
          const v = m.v[i][j], x = left + j * c, y = (i - 1) * c;
          if (v === null) continue;
          s("rect", { x: x + 1, y: y + 1, width: c - 2, height: c - 2, rx: 3, fill: v > 0 ? hue("ice") : "none", "fill-opacity": v > 0 ? f3(0.04 + 0.46 * v * v) : null, stroke: v > 0 ? "none" : hue("ice"), "stroke-opacity": v > 0 ? null : f3(0.15 + 0.6 * Math.abs(v)) }, svg);
          if (c >= 26) s("text", { class: "mk-cell-t", x: f1(x + c / 2), y: f1(y + c / 2 + 4), "text-anchor": "middle", text: F.signed(v, 2).replace(/^\+/, "").replace(/0\./, ".") }, svg);
        }
      }
      for (let j = 0; j < n - 1; j++) s("text", { class: "lx-tx-2", x: f1(left + j * c + c / 2), y: (n - 1) * c + 14, "text-anchor": "middle", text: m.t[j] }, svg);
    });
  }

  K.view("volatility", (panel, kit) => {
    const { D } = kit;
    panel.querySelector("#mkVol").classList.add("is-lead");
    const plot = h("div", { class: "mk-plot mk-vol" }), body = kit.body("Vol");
    body.append(plot);
    let drawn = null, side = 0, months = 0;

    const read = (r, aloud) => {
      if (!r) { kit.read("Vol", null); return; }
      const parts = [kit.pair("", r.t), kit.pair("implied", pct(r.iv)), kit.pair("realised", pct(r.rv)), kit.pair("ratio", times2(r.ratio)), r.ivp === null ? null : kit.pair("of its year", M.nth(r.ivp)), r.left === null ? null : kit.pair("report", r.left ? "in " + times(r.left, "session") : "today")];
      if (kit.phone()) parts.push(h("a", { class: "ui-more", href: kit.open(r.t) }, "Open"));
      kit.read("Vol", parts);
      if (aloud) UI.announce(r.t + ", implied " + pct(r.iv) + ", realised " + pct(r.rv));
    };

    const tbody = kit.body("Term"), lines = h("div", { class: "mk-plot" }), tgrid = h("div", { class: "mk-term-t" });
    tbody.append(lines, tgrid);
    const who = T.cell.name({ firm: false });
    const funds = kit.list(tgrid, {
      label: "Index funds, implied volatility", key: (r) => r.t, href: (r) => kit.open(r.t), said: (r) => r.t + ", 30-day implied " + pct(r.iv30, 1) + ". Open its page.", fill: [24, 30],
      cols: () => [
        { ...who, min: 84, w: "minmax(84px, 1fr)", f(n, r, c) { who.f(n, r, c); const say = r.held ? M.weekday(r.day) : ""; T.why(n, r.held ? "From the " + F.day(r.day) + " close" : null); if (n.mkL === say) return; n.mkL = say; const old = n.querySelector(".lx-tf"); if (old) old.remove(); if (say) n.append(h("small", { class: "lx-tf" }, say)); } },
        T.cell.text((r) => (r.iv30 === null ? null : pct(r.iv30, 1)), { k: "iv", t: "30 days", min: 46, by: (r) => r.iv30 }),
        T.cell.text((r) => (r.was === null ? null : pts(r.iv30 - r.was)), { k: "d", t: "Change", min: 46, p: 2, by: (r) => r.was, said: "Points since the last close", why: (r) => (r.was === null ? "No live curve for this fund" : null) }),
        T.cell.share((r) => ({ v: r.place, text: "\u2060", why: "No year of history", said: r.lo === null || r.hi === null ? null : "Between " + pct(r.lo, 1) + " and " + pct(r.hi, 1) + " over a year" }), { k: "yr", t: "In its year", l: true, min: 80, w: "minmax(80px, 1fr)", room: 0, p: 1 }),
        T.cell.text((r) => (r.iv90 === null || r.iv30 === null ? null : pts(r.iv90 - r.iv30)), { k: "sl", t: "90 less 30", min: 58, p: 1 }),
        T.cell.text((r) => (r.rv === null ? null : pct(r.rv, 1)), { k: "rv", t: "Realised", min: 52, p: 1, said: "Last 20 sessions, a year's rate" }),
      ],
    }, { title: "Index funds", word: "more funds" });

    const large = kit.list(kit.body("Dear"), {
      label: "Implied against realised, by name", key: (r) => r.t, href: (r) => kit.open(r.t), said: (r) => r.t + ", implied " + pct(r.iv) + " against " + pct(r.rv) + " realised. Open its page.", fill: [24, 28],
      peek: (r) => { if (!drawn) return; const at = drawn.mark(r ? r.t : null); read(r ? at : null); },
      cols: (w, coarse) => [
        T.cell.name({ min: w > 640 ? 160 : w > 600 ? 138 : coarse ? 96 : 76, fr: w > 600 || coarse ? 1.2 : 0.5, firm: w > 600 || coarse }),
        T.cell.text((r) => pct(r.iv), { k: "iv", t: "Implied", min: 46, by: (r) => r.iv }),
        T.cell.text((r) => pct(r.rv), { k: "rv", t: "Realised", min: 52, p: 1, by: (r) => r.rv }),
        T.cell.range((r) => ({ v: Math.log(r.ratio), said: times2(r.ratio) + " the last month's realised" }), { k: "ra", t: "Ratio", min: 70, w: "minmax(70px, 1fr)", half: HALF, tone: "ice", p: 2 }),
        T.cell.text((r) => times2(r.ratio), { k: "rx", t: "", min: 42, by: (r) => r.ratio }),
        T.cell.text((r) => (r.d1 === null ? null : pts(r.d1)), { k: "d1", t: "Day", min: 40, p: 5, by: (r) => r.d1, said: "Change in implied volatility at the last close, points" }),
        T.cell.share((r) => ({ v: r.ivp === null ? null : r.ivp / 100, text: r.ivp === null ? undefined : String(r.ivp), why: "No year of history" }), { k: "yr", t: "In its year", l: true, min: 78, w: "minmax(78px, 0.9fr)", room: 26, p: 4 }),
        T.cell.text((r) => (r.left === null ? null : r.left ? String(r.left) : "today"), { k: "ed", t: "Report, ses.", min: 60, p: 3, by: (r) => r.left, first: "asc", said: "Trading sessions to the next report", why: (r) => (r.left === null ? "No report date" : times(r.left, "trading session") + " to its report") }),
        w > 700 ? T.cell.text((r) => (r.post === null ? null : pts(r.post)), { k: "po", t: "Last month", min: 62, p: 6, by: (r) => r.post, said: "Implied a month ago less the volatility that followed, points" }) : null,
      ],
    }, { title: "Implied against realised", word: "more names", few: 10 });

    const corr = kit.body("Corr"), scale = h("div", { class: "mk-corr" }), cplot = h("div", { class: "mk-plot" });
    corr.append(scale, cplot);
    const turned = kit.list(corr, {
      label: "Pairs whose correlation moved most", key: (r) => r.k, fill: [23, 28],
      cols: () => [
        { k: "t", t: "Furthest from their year", l: true, lead: true, min: 120, lo: 98, w: "minmax(120px, 1fr)", f(n, r) { if (n.mkL === r.k) return; n.mkL = r.k; n.replaceChildren(h("b", { class: "lx-tk" }, r.a), h("small", { class: "lx-tf" }, "with " + r.b)); } },
        T.cell.text((r) => F.px(r.now, 2).replace("-", "\u2212"), { k: "q", t: "3 months", min: 54, lo: 50, by: (r) => r.now }),
        T.cell.text((r) => F.px(r.year, 2).replace("-", "\u2212"), { k: "y", t: "1 year", min: 46, lo: 40, by: (r) => r.year }),
        T.cell.text((r) => F.signed(r.now - r.year, 2), { k: "c", t: "Change", min: 50, lo: 46, by: (r) => r.now - r.year }),
      ],
    }, { title: "Pairs furthest from their year", word: "more pairs", few: 5 });
    kit.seg("Corr", "Window", ["3 months", "1 year"], (i) => { months = i; pairs(); });
    kit.seg("Dear", "Side", ["Dear", "Cheap"], (i) => { side = i; ranks(); });

    function ranks() {
      const m = cloudOf(D);
      if (!m) { kit.gone(kit.body("Dear"), "universe", "The names"); return; }
      kit.back(kit.body("Dear"));
      const rows = m.rows.filter((r) => r.mcap >= LARGE).sort((a, b) => (side ? a.ratio - b.ratio : b.ratio - a.ratio)), top = rows[0];
      kit.say("Dear", top ? top.t + " is " + (side ? "cheapest" : "dearest") + ": " + pct(top.iv) + " implied, " + pct(top.rv) + " realised." : "Implied against realised", top ? top.t + " is " + (side ? "cheapest." : "dearest.") : null);
      kit.note("Dear", rows.length + " names over $50B");
      large.set(rows);
    }

    function pairs() {
      const N = M.okFeed(D.voldesk), m = matrixOf(D, months ? "1Y" : "3M"), q = N && N.site ? N.site : {};
      if (!m && num(q.implied) === null) { kit.gone(corr, "voldesk", "Correlations"); if (N) kit.hush(corr, "Too few pairs were returned", "voldesk"); return; }
      kit.back(corr);
      kit.say("Corr", moved(q) || "Correlation of daily moves", moved(q) ? "Nasdaq-100: " + (q.realized21 > q.implied ? "more" : "less") + " correlated than implied." : null, "Correlation, implied and realised");
      together(scale, q);
      if (m) matrix(cplot, m);
      turned.set(m ? shifts(D) : []);
    }

    function paintCloud() {
      const m = cloudOf(D);
      if (!m || !m.rows.length) { kit.gone(body, "universe", "Implied and realised volatility"); return; }
      kit.back(body);
      kit.say("Vol", cloudSaid(m));
      const close = m.day ? F.day(m.day) + " close" : "Last close", rings = m.hz === null ? "" : "; rings report within " + times(m.hz, "session");
      kit.note("Vol", [close + ", medians " + pct(m.iv, 1) + " and " + pct(m.rv, 1) + rings, close + rings, close]);
      drawn = cloud(plot, m, { read });
    }

    function paintTerm() {
      const cs = curvesOf(D);
      if (!cs.length) { if (D.vol !== undefined && D.voldesk !== undefined) kit.gone(tbody, M.unread(D.voldesk) ? "voldesk" : "vol", "The index curves"); return; }
      kit.back(tbody);
      const c = cs[0];
      kit.say("Term", curveSaid(cs) || "Implied volatility by expiry");
      kit.note("Term", c.now ? F.day(c.day) + (c.wasDay ? "; dotted, " + M.weekday(c.wasDay) : "") : c.day ? F.day(c.day) + " close" : "");
      curves(lines, cs);
      funds.set(cs.map((q) => ({ ...q, held: c.now && !q.now })));
    }

    kit.need("voldesk");
    let aged = null;
    return {
      paint(changed) {
        const night = changed.has("universe") || changed.has("voldesk"), day = M.dayOf(M.okFeed(D.strips));
        if (night || day !== aged) { aged = day; paintCloud(); ranks(); }
        if (night) pairs();
        if (changed.has("vol") || changed.has("voldesk")) paintTerm();
      },
      leave() { kit.read("Vol", null); kit.read("Term", null); if (drawn) drawn.mark(null); },
    };
  });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { marketVol: Object.freeze({ cloudOf, cloudSaid, curvesOf, curveSaid, matrixOf, shifts, moved }) }));
})();
