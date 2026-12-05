(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI) return;
  const { h, F } = UI;
  const DASH = UI.DASH, MINUS = UI.MINUS || "−";
  const SVGNS = "http://www.w3.org/2000/svg";
  const MOUNTS = new WeakMap();

  const LAYERS = Object.freeze({
    A: { name: "Active together", lead: "Flagged premium per ten minutes, whatever its direction." },
    L: { name: "Lean together", lead: "Net bullish premium per ten minutes: calls on the ask side and puts on the bid side minus the reverse, by convention." },
    P: { name: "Beyond the market", lead: "Active together once the day's shared flow burst is removed from both names." },
  });
  const CHANCE = 0.06;
  const DAILY = Object.freeze({ path: "/api/flows/relations", name: "Daily moves", lead: "Daily moves beyond the market.", flow: Object.freeze({ A: "Flow: active", L: "Flow: lean", P: "Flow: beyond" }) });
  const DAILY_RING = 18;
  const DAILY_VIEWS = Object.freeze([["groups", "Groups"], ["pairs", "Pairs"], ["cross", "Across sectors"]]);
  const DEF = Object.freeze({ binMin: 10, names: 12, minBins: 20, minActive: 4, minWindows: 40, minCorr: 0.3, minOthers: 4 });
  const isNum = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const money = (v) => F.money(v);
  const SIGNS = { "-1": MINUS, "1": "+", "0": "" }, TONES = { "-1": "neg", "1": "pos", "0": "flat" };
  const sgn = (r, dp) => SIGNS[Math.sign(r)] + Math.abs(r).toFixed(dp === undefined ? 2 : dp);

  function pearson(x, y) {
    const n = x.length;
    if (n < 3) return null;
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
    mx /= n; my /= n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
    if (!(sxx > 0) || !(syy > 0)) return null;
    return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  }
  function residual(x, f) {
    const n = x.length;
    let mx = 0, mf = 0;
    for (let i = 0; i < n; i++) { mx += x[i]; mf += f[i]; }
    mx /= n; mf /= n;
    let sxf = 0, sff = 0;
    for (let i = 0; i < n; i++) { const a = f[i] - mf; sxf += (x[i] - mx) * a; sff += a * a; }
    const b = sff > 0 ? sxf / sff : 0;
    return x.map((v, i) => v - mx - b * (f[i] - mf));
  }
  function partial(x, y, f) {
    if (x.length < 4) return null;
    return pearson(residual(x, f), residual(y, f));
  }
  function standardise(x) {
    const n = x.length;
    let m = 0;
    for (const v of x) m += v;
    m /= n;
    let ss = 0;
    for (const v of x) ss += (v - m) * (v - m);
    const sd = Math.sqrt(ss / n);
    return x.map((v) => (sd > 0 ? (v - m) / sd : 0));
  }
  function fisher(r, n, k = 0) {
    if (r === null || n - k < 4) return null;
    const rr = Math.max(-0.999999, Math.min(0.999999, r));
    const z = Math.atanh(rr), se = 1 / Math.sqrt(n - k - 3);
    return [Math.tanh(z - 1.959963984540054 * se), Math.tanh(z + 1.959963984540054 * se)];
  }

  function model(rows, o = {}) {
    const P = Object.assign({}, DEF, o);
    const parts = [];
    let windows = 0, t0 = Infinity, t1 = -Infinity;
    for (const r of Array.isArray(rows) ? rows : []) {
      const t = r && typeof r.t === "string" && r.t.trim() ? r.t.trim().toUpperCase() : null;
      const prem = isNum(r && r.prem);
      const at = Date.parse((r && (r.spanStart || r.firstAt)) || "");
      if (!t || prem === null || prem <= 0 || !Number.isFinite(at)) continue;
      windows++;
      const sp = r.cp === "C" || r.cp === "P" ? F.askSplit(r) : null;
      const lean = sp ? (r.cp === "C" ? sp.ask - sp.bid : sp.bid - sp.ask) : 0;
      parts.push({ t, at, prem, lean });
      if (at < t0) t0 = at;
      if (at > t1) t1 = at;
    }
    const base = { layers: LAYERS, params: P, windows, bins: 0, names: [], pairs: { A: [], L: [], P: [] }, status: "ok", reason: null };
    if (!windows) return Object.assign(base, { status: "quiet", reason: "No flagged window carries a premium and a time." });
    const binMs = P.binMin * 60000;
    const b0 = Math.floor(t0 / binMs), B = Math.floor(t1 / binMs) - b0 + 1;
    base.bins = B;
    base.from = t0;
    base.to = t1;
    const ser = new Map();
    for (const p of parts) {
      let s = ser.get(p.t);
      if (!s) ser.set(p.t, s = { t: p.t, A: new Array(B).fill(0), L: new Array(B).fill(0), prem: 0, active: new Set() });
      const b = Math.floor(p.at / binMs) - b0;
      s.A[b] += p.prem;
      s.L[b] += p.lean;
      s.prem += p.prem;
      s.active.add(b);
    }
    const cand = [...ser.values()].filter((s) => s.active.size >= P.minActive).sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1)).slice(0, P.names);
    base.names = cand.map((s) => ({ t: s.t, prem: s.prem, active: s.active.size }));
    base.series = cand;
    if (windows < P.minWindows || B < P.minBins || cand.length < 3) {
      return Object.assign(base, { status: "thin", reason: windows + " flagged windows over " + B + " ten-minute bins on " + cand.length + " names with at least " + P.minActive + " active bins; relations need " + P.minWindows + " windows, " + P.minBins + " bins and 3 names." });
    }
    const half = Math.floor(B / 2);
    const zs = cand.map((s) => standardise(s.A));
    const sum = new Array(B).fill(0);
    for (const z of zs) for (let b = 0; b < B; b++) sum[b] += z[b];
    base.pReason = cand.length - 2 < P.minOthers ? "Beyond the market needs at least " + (P.minOthers + 2) + " names, so that the other names can stand for the market." : null;
    for (const L of ["A", "L", "P"]) {
      const cond = L === "P";
      if (cond && base.pReason) continue;
      const key = cond ? "A" : L;
      const corr = cond ? (x, y, f) => partial(x, y, f) : (x, y) => pearson(x, y);
      for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
        const x = cand[i][key], y = cand[j][key];
        const factor = cond ? sum.map((v, b) => v - zs[i][b] - zs[j][b]) : null;
        const r = corr(x, y, factor);
        const ci = fisher(r, B, cond ? 1 : 0);
        const r1 = corr(x.slice(0, half), y.slice(0, half), cond ? factor.slice(0, half) : null), r2 = corr(x.slice(half), y.slice(half), cond ? factor.slice(half) : null);
        const sameSign = r1 !== null && r2 !== null && Math.sign(r1) === Math.sign(r) && Math.sign(r2) === Math.sign(r);
        const passed = r !== null && ci !== null && (ci[0] > 0 || ci[1] < 0) && Math.abs(r) >= P.minCorr;
        base.pairs[L].push({ a: cand[i].t, b: cand[j].t, r, lo: ci ? ci[0] : null, hi: ci ? ci[1] : null, n: B, r1, r2, passed, stable: passed && sameSign });
      }
      base.pairs[L].sort((p, q) => (q.stable - p.stable) || (q.passed - p.passed) || (Math.abs(q.r || 0) - Math.abs(p.r || 0)) || (p.a + p.b < q.a + q.b ? -1 : 1));
    }
    return base;
  }

  function daily(p) {
    if (!p || p.v !== 1 || !Array.isArray(p.t)) return { status: "pending", reason: null };
    if (p.status !== "ok") return { status: "thin", reason: typeof p.reason === "string" ? p.reason : null };
    const b = p.basis || {}, names = p.t, at = new Map(names.map((t, i) => [t, i]));
    const sector = (i) => (Number.isInteger(p.sec[i]) && p.sec[i] >= 0 ? p.sectors[p.sec[i]] || null : null);
    const partners = (i) => {
      const flat = Array.isArray(p.p[i]) ? p.p[i] : [], out = [];
      for (let k = 0; k + 1 < flat.length; k += 2) out.push({ t: names[flat[k]], i: flat[k], r: flat[k + 1] / 100 });
      return out;
    };
    const wide = (x) => ({ a: names[x[0]], b: names[x[1]], r: x[2] / 100, lo: x[3] / 100, hi: x[4] / 100, r1: x[5] / 100, r2: x[6] / 100, n: x[7] });
    const groups = (Array.isArray(p.groups) ? p.groups : []).map((g, k) => {
      const set = new Set(g.m), seen = new Set(), edges = [];
      for (const i of g.m) for (const q of partners(i)) {
        const lo = Math.min(i, q.i), hi = Math.max(i, q.i), id = lo + ":" + hi;
        if (!set.has(q.i) || seen.has(id)) continue;
        seen.add(id);
        edges.push({ a: names[lo], b: names[hi], r: q.r });
      }
      return { k, size: g.m.length, r: g.r / 100, sector: g.sec >= 0 ? p.sectors[g.sec] || null : null, members: g.m.map((i) => names[i]), edges };
    });
    const of = (t, f, none) => (at.has(t) ? f(at.get(t)) : none);
    return {
      status: "ok", reason: null, sessionDate: p.sessionDate || null, window: b.window, to: b.to, market: b.market, names: names.length, tested: b.tested, held: b.held,
      groups, grouped: groups.reduce((n, g) => n + g.size, 0),
      groupOf: (t) => of(t, (i) => p.g[i], -1), sectorOf: (t) => of(t, sector, null), partnersOf: (t) => of(t, partners, []),
      pairs: (Array.isArray(p.pairs) ? p.pairs : []).map(wide), cross: (Array.isArray(p.cross) ? p.cross : []).map(wide),
    };
  }

  const svg = (tag, attrs, ...kids) => {
    const n = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k]);
    for (const c of kids.flat(2)) if (c !== null && c !== undefined) n.append(c instanceof Node ? c : String(c));
    return n;
  };

  function sectorOf(u) {
    const map = new Map();
    if (u && u.status === "ok" && Array.isArray(u.t) && Array.isArray(u.sec) && Array.isArray(u.sectors)) {
      u.t.forEach((t, i) => map.set(String(t).toUpperCase(), Number.isInteger(u.sec[i]) ? u.sectors[u.sec[i]] || null : null));
      map.ok = true;
    }
    return map;
  }

  function mount(host, opts = {}) {
    if (!host) return null;
    const prev = MOUNTS.get(host);
    if (prev) prev.destroy();
    const secs = sectorOf(opts.universe);
    const withDaily = opts.daily === true;
    let layer = withDaily ? "D" : "A", M = null, st = { state: "pending", reason: "Reading the flagged windows." }, read = null, session = null, sel = null, pane = "ring", W = 0, H = 0, dead = false;
    let dm = null, dst = { state: "pending", reason: null }, dview = "groups", dgroup = 0, dsel = null, quiet = "";
    const stats = h("p", { class: "rl-stats" });
    const readEl = h("p", { class: "rl-read", role: "status", "aria-live": "polite", "aria-atomic": "true" });
    const layerSeg = h("div", { class: "rl-seg", role: "group", "aria-label": "Which relation" },
      (withDaily ? ["D"] : []).concat(Object.keys(LAYERS)).map((k) => h("button", { type: "button", "data-l": k, "aria-pressed": String(k === layer), onclick: () => { layer = k; paint(); } }, k === "D" ? DAILY.name : withDaily ? DAILY.flow[k] : LAYERS[k].name)));
    const paneSeg = h("div", { class: "rl-seg rl-panes", role: "group", "aria-label": "Ring or pairs" },
      ["ring", "pairs"].map((k) => h("button", { type: "button", "data-p": k, "aria-pressed": String(k === pane), onclick: () => { pane = k; paint(); } }, k === "ring" ? "Ring" : withDaily ? "List" : "Pairs")));
    const ringBox = h("div", { class: "rl-ring" });
    const listBox = h("div", { class: "rl-list" });
    const body = h("div", { class: "rl-body" }, ringBox, listBox);
    const note = h("p", { class: "rl-note" });
    const dlg = h("dialog", { class: "nm-dlg", "aria-labelledby": "rlDlgT" });
    const wrap = h("div", { class: "rl", "data-state": "pending" }, h("div", { class: "rl-bar" }, layerSeg, paneSeg, stats), readEl, body, note, dlg);
    host.replaceChildren(wrap);

    const secName = (t) => (secs.ok ? secs.get(t) || "No sector" : "Sector unread");
    const rLine = (p) => p.a + " and " + p.b + ": r " + sgn(p.r) + ", 95% interval " + sgn(p.lo) + " to " + sgn(p.hi) + " over " + p.n + " bins; first half " + (p.r1 === null ? DASH : sgn(p.r1)) + ", second half " + (p.r2 === null ? DASH : sgn(p.r2));

    function pairsList() {
      const all = M.pairs[layer];
      const shown = all.filter((p) => p.stable);
      return { all, shown };
    }

    function ringDraw() {
      const names = M.names.map((n) => n.t);
      const order = names.slice().sort((a, b) => (secName(a) < secName(b) ? -1 : secName(a) > secName(b) ? 1 : M.names.find((n) => n.t === b).prem - M.names.find((n) => n.t === a).prem));
      const w = Math.max(200, ringBox.clientWidth || W), hh = Math.max(200, ringBox.clientHeight || H);
      const cx = w / 2, cy = hh / 2, rx = Math.max(40, w / 2 - 96), ry = Math.max(40, hh / 2 - 56);
      const pos = new Map();
      order.forEach((t, i) => { const a = -Math.PI / 2 + (i / order.length) * Math.PI * 2; pos.set(t, { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), a }); });
      const s = svg("svg", { class: "rl-svg", width: w, height: hh, viewBox: "0 0 " + w + " " + hh, role: "group", "aria-label": "Names that moved together, on a ring grouped by sector. Only pairs whose interval excludes zero and holds in both halves are drawn." });
      const { shown } = pairsList();
      const lit = (p) => !sel || p.a === sel || p.b === sel;
      for (const p of shown) {
        const A = pos.get(p.a), B = pos.get(p.b);
        s.append(svg("path", { d: "M" + A.x + " " + A.y + " Q" + cx + " " + cy + " " + B.x + " " + B.y, fill: "none", class: "rl-edge " + TONES[Math.sign(p.r)] + (lit(p) ? "" : " off"), "stroke-width": (1 + 4 * Math.abs(p.r)).toFixed(2) },
          svg("title", null, rLine(p))));
      }
      for (const t of order) {
        const q = pos.get(t), right = Math.cos(q.a) >= 0;
        const g = svg("g", { class: "rl-node" + (sel === t ? " is-sel" : ""), role: "button", tabindex: "0", "aria-pressed": String(sel === t), "data-t": t, "aria-label": t + ", " + secName(t) + ", " + money(M.names.find((n) => n.t === t).prem) + " flagged" },
          svg("circle", { cx: q.x, cy: q.y, r: 7, class: "rl-dot" }),
          svg("text", { x: q.x + (Math.abs(Math.cos(q.a)) < 0.2 ? 0 : right ? 12 : -12), y: q.y + (Math.sin(q.a) > 0.3 ? 22 : Math.sin(q.a) < -0.3 ? -12 : 4), "text-anchor": Math.abs(Math.cos(q.a)) < 0.2 ? "middle" : right ? "start" : "end", class: "rl-lb" }, t),
          svg("text", { x: q.x + (Math.abs(Math.cos(q.a)) < 0.2 ? 0 : right ? 12 : -12), y: q.y + (Math.sin(q.a) > 0.3 ? 34 : Math.sin(q.a) < -0.3 ? -24 : 16), "text-anchor": Math.abs(Math.cos(q.a)) < 0.2 ? "middle" : right ? "start" : "end", class: "rl-sc" }, secName(t)),
          svg("title", null, t + " (" + secName(t) + "): " + money(M.names.find((n) => n.t === t).prem) + " flagged"));
        s.append(g);
      }
      ringBox.replaceChildren(s);
    }

    function listDraw() {
      const { all, shown } = pairsList();
      const cap = Math.max(3, Math.floor(((listBox.clientHeight || H) - 64) / 36));
      const rows = (sel ? shown.filter((p) => p.a === sel || p.b === sel) : shown);
      const top = rows.slice(0, cap);
      const head = h("div", { class: "rl-lh" }, shown.length ? shown.length + plural(shown.length, " pair passes", " pairs pass") + ", of " + all.length + " tested" : "None of " + all.length + " tested pairs pass", sel ? h("button", { type: "button", class: "nm-link", onclick: () => { sel = null; paint(); } }, "Clear " + sel) : null);
      const li = top.map((p) => h("button", { type: "button", class: "rl-pair", onclick: () => { sel = sel === p.a ? p.b : p.a; paint(); }, "aria-label": rLine(p) },
        h("span", { class: "rl-pn" }, p.a + " ↔ " + p.b), h("span", { class: "rl-ps", title: secName(p.a) + " / " + secName(p.b) }, secName(p.a) + (secName(p.a) === secName(p.b) ? "" : " / " + secName(p.b))),
        h("span", { class: "rl-pr " + TONES[Math.sign(p.r)] }, sgn(p.r)), h("span", { class: "rl-pi" }, "[" + sgn(p.lo) + ", " + sgn(p.hi) + "]")));
      const more = rows.length > top.length ? h("button", { type: "button", class: "nm-link", "aria-haspopup": "dialog", onclick: () => full(rows) }, "Show all " + rows.length) : null;
      const none = !rows.length ? h("p", { class: "rl-none" }, shown.length ? sel + " has no tested pair in this layer." : "No pair has an interval clear of zero that holds in both halves of the session. That is a statement about this read, not about the market.") : null;
      listBox.replaceChildren(...[head, h("div", { class: "rl-pairs" }, li), none, more].filter(Boolean));
    }
    const plural = (k, one, many) => (k === 1 ? one : many);

    function full(rows) {
      dlg.replaceChildren(h("div", { class: "nm-dg" }, h("h3", { id: "rlDlgT" }, LAYERS[layer].name + ": " + rows.length + plural(rows.length, " pair passes", " pairs pass") + ", of " + M.pairs[layer].length + " tested"),
        h("p", null, "Pearson r over " + M.bins + " ten-minute bins, its 95% Fisher interval, and r in each half of the window. Only pairs whose interval excludes zero and holds in both halves are listed."),
        h("div", { class: "nm-dtw" }, h("table", { class: "nm-tbl" },
          h("thead", null, h("tr", null, ["Pair", "Sectors", "r", "95% interval", "First half", "Second half"].map((c, i) => h("th", { scope: "col", class: i > 1 ? "c-num" : null }, c)))),
          h("tbody", null, rows.map((p) => h("tr", null, h("th", { scope: "row" }, p.a + " ↔ " + p.b), h("td", null, secName(p.a) + " / " + secName(p.b)), h("td", { class: "c-num" }, sgn(p.r)), h("td", { class: "c-num" }, sgn(p.lo) + " to " + sgn(p.hi)), h("td", { class: "c-num" }, p.r1 === null ? DASH : sgn(p.r1)), h("td", { class: "c-num" }, p.r2 === null ? DASH : sgn(p.r2))))))),
        h("div", { class: "nm-dx" }, h("button", { type: "button", class: "nm-link", onclick: () => dlg.close() }, "Close"))));
      if (typeof dlg.showModal === "function") dlg.showModal();
    }

    const groupName = (g) => g.members.slice(0, 2).join(" \u00B7 ") + (g.size > 2 ? " +" + (g.size - 2) : "");
    const groupSaid = (g) => g.members.slice(0, 2).join(", ") + (g.size > 2 ? " and " + (g.size - 2) + " more" : "") + ": average " + F.px(g.r, 2) + " over " + dm.window + " sessions.";
    const ringRoom = (w, hh) => (hh < 250 || w < 380 ? 12 : DAILY_RING);
    let ringShown = 0;
    const pairSaid = (p) => p.a + " and " + p.b + ": " + F.px(p.r, 2) + ", 95% interval " + F.px(p.lo, 2) + " to " + F.px(p.hi, 2) + " over " + p.n + " sessions; first half " + F.px(p.r1, 2) + ", second half " + F.px(p.r2, 2);

    function ringDaily(g) {
      const w = Math.max(200, ringBox.clientWidth || W), hh = Math.max(160, ringBox.clientHeight || H);
      const shown = g.members.slice(0, ringRoom(w, hh)), set = new Set(shown);
      ringShown = shown.length;
      const cx = w / 2, cy = hh / 2, rx = Math.max(40, w / 2 - 64), ry = Math.max(40, hh / 2 - 40);
      const pos = new Map();
      shown.forEach((t, i) => { const a = -Math.PI / 2 + (i / shown.length) * Math.PI * 2; pos.set(t, { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), a }); });
      const s = svg("svg", { class: "rl-svg", width: w, height: hh, viewBox: "0 0 " + w + " " + hh, role: "group", "aria-label": "The group led by " + g.members[0] + ": " + g.size + " names that moved together. A line joins a name to one of its five strongest partners." });
      for (const e of g.edges) {
        if (!set.has(e.a) || !set.has(e.b)) continue;
        const A = pos.get(e.a), B = pos.get(e.b);
        const gap = Math.abs(A.a - B.a), pull = 1 - Math.min(gap, Math.PI * 2 - gap) / Math.PI;
        const qx = cx + ((A.x + B.x) / 2 - cx) * pull, qy = cy + ((A.y + B.y) / 2 - cy) * pull;
        s.append(svg("path", { d: "M" + A.x + " " + A.y + " Q" + qx + " " + qy + " " + B.x + " " + B.y, fill: "none", class: "rl-edge rl-chord pos" + (!dsel ? "" : e.a === dsel || e.b === dsel ? " on" : " off"), "data-a": e.a, "data-b": e.b, "stroke-width": String(1 + 3 * e.r) },
          svg("title", null, e.a + " and " + e.b + ": " + F.px(e.r, 2))));
      }
      for (const t of shown) {
        const q = pos.get(t), right = Math.cos(q.a) >= 0, mid = Math.abs(Math.cos(q.a)) < 0.2, sc = dm.sectorOf(t);
        s.append(svg("g", { class: "rl-node" + (dsel === t ? " is-sel" : ""), role: "button", tabindex: "0", "aria-pressed": String(dsel === t), "data-t": t, "aria-label": t + (sc ? ", " + sc : "") },
          svg("circle", { cx: q.x, cy: q.y, r: 22, class: "rl-hit" }),
          svg("circle", { cx: q.x, cy: q.y, r: 7, class: "rl-dot" }),
          svg("text", { x: q.x + (mid ? 0 : right ? 12 : -12), y: q.y + (Math.sin(q.a) > 0.3 ? 22 : Math.sin(q.a) < -0.3 ? -12 : 4), "text-anchor": mid ? "middle" : right ? "start" : "end", class: "rl-lb" }, t),
          svg("title", null, t + (sc ? " (" + sc + ")" : ""))));
      }
      ringBox.replaceChildren(s);
    }

    function fullDaily(title, lead, head, rows) {
      dlg.replaceChildren(h("div", { class: "nm-dg" }, h("h3", { id: "rlDlgT" }, title), h("p", null, lead),
        h("div", { class: "nm-dtw" }, h("table", { class: "nm-tbl" },
          h("thead", null, h("tr", null, head.map((c, i) => h("th", { scope: "col", class: i > 1 ? "c-num" : null }, c)))),
          h("tbody", null, rows.map((cells) => h("tr", null, cells.map((c, i) => (i === 0 ? h("th", { scope: "row" }, c) : h("td", { class: i > 1 ? "c-num" : null }, c)))))))),
        h("div", { class: "nm-dx" }, h("button", { type: "button", class: "nm-link", onclick: () => dlg.close() }, "Close"))));
      if (typeof dlg.showModal === "function") dlg.showModal();
    }

    function listDaily() {
      const cap = Math.max(3, Math.floor(((listBox.clientHeight || H) - 104) / 36));
      const sub = h("div", { class: "rl-seg rl-sub", role: "group", "aria-label": "What to list" },
        DAILY_VIEWS.map(([k, name]) => h("button", { type: "button", "data-v": k, "aria-pressed": String(k === dview), onclick: () => { dview = k; paint(); } }, name)));
      let head = "", rows = [], more = null, none = null;
      if (dview === "groups") {
        const all = dm.groups, top = all.slice(0, cap);
        head = all.length + plural(all.length, " group", " groups") + " of " + dm.grouped + " names";
        rows = top.map((g) => h("button", { type: "button", class: "rl-pair rl-grp", "aria-pressed": String(g.k === dgroup), "data-g": String(g.k), onclick: () => { dgroup = g.k; dsel = null; paint(); }, "aria-label": groupSaid(g) },
          h("span", { class: "rl-pn" }, groupName(g)), h("span", { class: "rl-ps", title: g.sector || "Mixed sectors" }, g.sector || "Mixed sectors"),
          h("span", { class: "rl-pr pos" }, F.px(g.r, 2)), h("span", { class: "rl-pi" }, g.size + " names")));
        if (all.length > top.length) more = h("button", { type: "button", class: "nm-link", "aria-haspopup": "dialog", onclick: () => fullDaily(all.length + " groups", "Names merged while their average correlation beyond the market stayed at 0.5 or more, over " + dm.window + " sessions to " + F.day(dm.to) + ".",
          ["Group", "Sector", "Names", "Average", "Members"], all.map((g) => [groupName(g), g.sector || "Mixed", String(g.size), F.px(g.r, 2), g.members.join(", ")])) }, "Show all " + all.length);
        if (!all.length) none = "No group tonight: no three names averaged 0.5 or more together.";
      } else {
        const all = dview === "pairs" ? dm.pairs : dm.cross, top = all.slice(0, cap);
        head = dview === "pairs" ? "Strongest of " + F.int(dm.held) + " held pairs" : "Strongest held pairs across sectors";
        rows = top.map((p) => h("button", { type: "button", class: "rl-pair", onclick: () => { const k = dm.groupOf(p.a); if (k >= 0) dgroup = k; dsel = p.a; paint(); }, "aria-label": pairSaid(p) },
          h("span", { class: "rl-pn" }, p.a + " \u2194 " + p.b), h("span", { class: "rl-ps" }, (dm.sectorOf(p.a) || "No sector") + (dm.sectorOf(p.a) === dm.sectorOf(p.b) ? "" : " / " + (dm.sectorOf(p.b) || "No sector"))),
          h("span", { class: "rl-pr pos" }, F.px(p.r, 2)), h("span", { class: "rl-pi" }, "[" + F.px(p.lo, 2) + ", " + F.px(p.hi, 2) + "]")));
        if (all.length > top.length) more = h("button", { type: "button", class: "nm-link", "aria-haspopup": "dialog", onclick: () => fullDaily(head, "Rank correlation of daily moves beyond the market over " + dm.window + " sessions, its 95% interval, and the same in each half of the window.",
          ["Pair", "Sectors", "Correlation", "95% interval", "First half", "Second half"], all.map((p) => [p.a + " \u2194 " + p.b, (dm.sectorOf(p.a) || "No sector") + " / " + (dm.sectorOf(p.b) || "No sector"), F.px(p.r, 2), F.px(p.lo, 2) + " to " + F.px(p.hi, 2), F.px(p.r1, 2), F.px(p.r2, 2)])) }, "Show all " + all.length);
        if (!all.length) none = dview === "pairs" ? "No pair is held tonight." : "No held pair crosses sectors tonight.";
      }
      listBox.replaceChildren(...[sub, h("div", { class: "rl-lh" }, head), h("div", { class: "rl-pairs" }, rows), none ? h("p", { class: "rl-none" }, none) : null, more].filter(Boolean));
    }

    function paintDaily() {
      if (dst.state !== "ok" || !dm) {
        const kind = dst.state === "pending" ? "pending" : dst.state === "thin" ? "quiet" : "unavailable";
        silent(kind, dst.state === "pending" ? "The nightly writes this after the close." : (dst.state === "thin" ? "Not enough history tonight" : "Unavailable") + (dst.reason ? ": " + dst.reason : "."));
        return;
      }
      wrap.dataset.state = "ok";
      readEl.style.display = "";
      const g = dm.groups[dgroup] || dm.groups[0] || null;
      if (g) ringDaily(g);
      else ringBox.replaceChildren(h("p", { class: "nm-empty", "data-empty": "quiet", role: "status" }, "No group tonight."));
      listDaily();
      stats.textContent = F.int(dm.names) + " names \u00B7 " + dm.window + " sessions to " + F.day(dm.to) + " \u00B7 " + dm.groups.length + plural(dm.groups.length, " group", " groups");
      stats.title = stats.textContent;
      if (dsel) {
        const near = dm.partnersOf(dsel), sc = dm.sectorOf(dsel);
        readEl.replaceChildren(dsel + (sc ? " (" + sc + ")" : "") + (near.length ? " moves with " + near.map((q) => q.t + " " + F.px(q.r, 2)).join(", ") + ". " : " has no held partner. "),
          h("a", { class: "nm-link rl-open", href: "/flows/ticker/?t=" + encodeURIComponent(dsel) }, "Open " + dsel));
      } else readEl.textContent = g ? groupSaid(g) + (g.size > ringShown ? " The ring shows " + ringShown + "." : "") : DAILY.lead;
      note.textContent = DAILY.lead + " 5% false discovery rate over " + F.int(dm.tested) + " pairs. Not a forecast.";
    }

    function silent(kind, text) {
      wrap.dataset.state = kind;
      ringBox.replaceChildren(h("p", { class: "nm-empty", "data-empty": kind, role: "status" }, text));
      listBox.replaceChildren();
      stats.textContent = "";
      readEl.textContent = "";
      readEl.style.display = "none";
      note.textContent = "";
    }

    function paint() {
      for (const b of layerSeg.children) b.setAttribute("aria-pressed", String(b.dataset.l === layer));
      for (const b of paneSeg.children) b.setAttribute("aria-pressed", String(b.dataset.p === pane));
      wrap.dataset.pane = pane;
      if (layer === "D") { paintDaily(); return; }
      if (!M) {
        if (withDaily) silent(st.state === "ok" ? "quiet" : st.state === "pending" ? "pending" : "unavailable", st.state === "ok" ? "Not enough to relate: " + quiet : (st.state === "pending" ? "Reading: " : "Unavailable: ") + (st.reason || ""));
        return;
      }
      wrap.dataset.state = "ok";
      readEl.style.display = "";
      const held = layer === "P" && M.pReason;
      if (held) {
        ringBox.replaceChildren(h("p", { class: "nm-empty", "data-empty": "quiet", role: "status" }, M.pReason));
        listBox.replaceChildren();
      } else {
        ringDraw();
        listDraw();
      }
      const { shown } = pairsList();
      stats.textContent = M.windows + " windows · " + M.bins + " bins · " + M.names.length + " names" + (read ? " · read " + F.time(read) : "") + (session ? " · session " + F.day(session) : "");
      readEl.textContent = held ? M.pReason : (sel ? sel + " (" + secName(sel) + "): " + (shown.filter((p) => p.a === sel || p.b === sel).map((p) => (p.a === sel ? p.b : p.a) + " " + sgn(p.r)).join(", ") || "no tested pair") + ". "
        : LAYERS[layer].lead + " ") + shown.length + " of " + M.pairs[layer].length + " pairs pass.";
      const total = M.pairs[layer].length, chance = Math.round(total * CHANCE);
      note.textContent = (layer === "P" ? "This removes the day's shared flow burst, not stock-price moves. Price-residual layers need daily closes, which the site does not store. " : "") + "Descriptive, from flagged windows only: a name with no window in a bin counts as zero, and windows arrive in bursts, so the interval is narrower than the truth. Each pair is tested alone at 95%. Flow arrives in bursts, so unrelated names pass about 6 times in 100, not 5: " + (chance < 1 ? "fewer than one of these " + total + " is expected to pass by chance alone, on average" : "on average about " + chance + " of these " + total + " would pass by chance alone") + ". Not a forecast.";
    }

    function rebuild() {
      if (dead) return;
      W = host.clientWidth; H = host.clientHeight;
      if (st.state !== "ok") { M = null; if (layer === "D") return; silent(st.state === "pending" ? "pending" : "unavailable", (st.state === "pending" ? "Reading: " : "Unavailable: ") + (st.reason || "")); return; }
      M = model(rowsNow);
      if (M.status !== "ok") { const k = M; M = null; quiet = k.reason; if (layer === "D") return; silent("quiet", "Not enough to relate: " + k.reason); return; }
      if (sel && !M.names.some((n) => n.t === sel)) sel = null;
      if (layer !== "D") paint();
    }
    let rowsNow = [];

    wrap.addEventListener("click", (ev) => {
      const g = ev.target.closest && ev.target.closest(".rl-node");
      if (!g) return;
      if (layer === "D") dsel = dsel === g.dataset.t ? null : g.dataset.t;
      else sel = sel === g.dataset.t ? null : g.dataset.t;
      paint();
    });
    wrap.addEventListener("keydown", (ev) => {
      const g = ev.target.closest && ev.target.closest(".rl-node");
      if (!g || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      if (layer === "D") dsel = dsel === g.dataset.t ? null : g.dataset.t;
      else sel = sel === g.dataset.t ? null : g.dataset.t;
      paint();
      const a = ringBox.querySelector('.rl-node[data-t="' + g.dataset.t + '"]');
      if (a) a.focus();
    });
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (M || (layer === "D" && dm)) paint(); }) : null;
    if (ro) { ro.observe(host); ro.observe(ringBox); }

    const api = {
      take(alerts, state) {
        const ok = Boolean(alerts && Array.isArray(alerts.rows));
        st = ok ? { state: "ok" } : state || { state: "pending", reason: "Reading the flagged windows." };
        rowsNow = ok ? alerts.rows : [];
        session = ok && typeof alerts.sessionDate === "string" ? alerts.sessionDate : null;
        read = ok && typeof alerts.readAt === "string" ? alerts.readAt : null;
        rebuild();
      },
      daily(payload, state) {
        const m = payload && typeof payload === "object" ? daily(payload) : null;
        dm = m && m.status === "ok" ? m : null;
        dst = dm ? { state: "ok", reason: null } : m ? { state: m.status, reason: m.reason } : state || { state: "pending", reason: null };
        if (dm && !(dgroup < dm.groups.length)) dgroup = 0;
        if (dm && dsel && dm.groupOf(dsel) !== dgroup) dsel = null;
        if (layer === "D") paint();
      },
      dailyModel: () => dm,
      group(k) { if (dm && k >= 0 && k < dm.groups.length) { dgroup = k; dsel = null; paint(); } return dgroup; },
      list(k) { if (DAILY_VIEWS.some((v) => v[0] === k)) { dview = k; paint(); } return dview; },
      layer(k) { if (LAYERS[k] || (k === "D" && withDaily)) { layer = k; paint(); } return layer; },
      select(t) { sel = t; paint(); },
      pane(k) { if (k === "ring" || k === "pairs") { pane = k; paint(); } return pane; },
      model: () => M,
      destroy() { dead = true; if (ro) ro.disconnect(); MOUNTS.delete(host); host.replaceChildren(); },
    };
    MOUNTS.set(host, api);
    if (withDaily) {
      paint();
      fetch(DAILY.path, { credentials: "same-origin", headers: { Accept: "application/json" } })
        .then((r) => (r.status === 404 ? { status: "pending" } : r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
        .then((p) => { if (!dead) api.daily(p); }, (e) => { if (!dead) api.daily(null, { state: "unavailable", reason: e && e.message ? e.message : String(e) }); });
    } else silent("pending", "Reading: the flagged windows.");
    return api;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, {
    relations: Object.freeze({ mount, model, daily, pearson, partial, fisher, LAYERS, DAILY, of: (el) => MOUNTS.get(el) || null }),
  }));
})();
