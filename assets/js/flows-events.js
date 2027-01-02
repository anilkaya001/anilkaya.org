(() => {
  "use strict";

  const rootOf = (v, top) => Math.sqrt(Math.max(0, Math.min(v, top)) / top);
  function flags(list, x1, rows) {
    const out = [], within = (x, b) => x > b[0] + 0.5 && x < b[1] - 0.5;
    const free = (f, box, r) => !out.some((q) => (q.row === r && box[0] < q.box[1] && box[1] > q.box[0]) || (q.row > r && within(q.x, box)) || (q.row < r && within(f.x, q.box)));
    const at = (f, flip) => { const box = flip ? [f.x - f.w, f.x] : [f.x, f.x + f.w]; if (box[0] < 0 || box[1] > x1) return false; for (let r = 0; r < rows; r++) if (free(f, box, r)) return out.push({ ...f, row: r, box, flip }); return false; };
    for (const f of list) { const flip = f.x + f.w > (f.x1 || x1); if (!at(f, flip)) at(f, !flip); }
    return out;
  }
  function often(list) {
    const n = list.length, k = list.filter((q) => q.ratio > 1).length, by = new Map(), z2 = 1.959964 ** 2;
    if (!n) return null;
    const p = k / n;
    for (const q of list) by.set(q.t, (by.get(q.t) || 0) + (q.ratio > 1 ? 1 : 0) - p);
    const G = by.size, v = G > 1 ? [...by.values()].reduce((a, e) => a + e * e, 0) / (n * n) * G / (G - 1) : 0, m = v > 0 ? Math.min(n, p * (1 - p) / v) : n;
    const d = 1 + z2 / m, mid = (p + z2 / (2 * m)) / d, half = Math.sqrt(z2 * (p * (1 - p) / m + z2 / (4 * m * m))) / d;
    return { n, k, p, names: G, lo: Math.max(0, mid - half), hi: Math.min(1, mid + half) };
  }
  if (typeof document === "undefined") { globalThis.__EventsTest = Object.freeze({ rootOf, flags, often }); return; }

  const U = window.FlowsUI, B = U && U.bench, root = document.getElementById("ev");
  if (!root) return;
  const status = document.getElementById("evStatus");
  if (!B) { if (status) status.textContent = "This page needs the current design."; return; }
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { put } = T, { $, known } = B, { beam, point, f1, f3, clamp } = L;
  const MID = " \u00b7 ", ENOUGH = 6, CAL = ($("evCal").dataset.sessions || "").split(",").filter(Boolean);
  const FUNDS = Object.freeze([["SPY", "white"], ["QQQ", "flat"], ["IWM", "flat"]]);
  const TAGS = Object.freeze(["fomc", "cpi", "payrolls", "pce", "ppi", "gdp", "retail", "ism"]);

  const S = {
    events: null, ahead: null, odds: null, risk: null, riskAt: root.dataset.risk === "on" ? "wait" : "off", pending: true, bad: false,
    view: "ahead", day: null, today: "", model: null, extra: null, refocus: false,
  };
  const lack = () => (S.pending ? "" : S.bad ? "The calendar could not be read just now." : "Tonight's run has not published this yet.");
  const blank = (host) => { if (S.pending) B.wait(host); else B.absent(host, S.bad ? "not read" : "not published yet"); };
  const middle = (v) => L.median(v);

  function reportOf(r, risk, soon) {
    const q = risk.get(r.t) || {}, hist = q.hist || {}, digest = (S.events.history || {})[r.t] || {}, cal = soon.get(r.t) || {};
    const own = S.ahead && S.ahead.reports ? S.ahead.reports[r.t] : null, moves = (q.ev || []).map((e) => e[2]).filter(known);
    const n = known(hist.n) ? hist.n : digest.n, mv = known(hist.mv) ? hist.mv : digest.mv, feed = known(cal.em) ? cal.em : S.risk && S.risk.v >= 2 && known(q.emNow) ? q.emNow : null, priced = known(own) ? own : feed;
    return {
      key: "r" + r.t, type: "report", t: r.t, d: r.d, when: r.when || q.when || cal.when || null, at: q.at || null, in: r.sdte, priced, from: known(own) ? "own" : feed !== null ? "feed" : null,
      past: known(mv) && n >= ENOUGH ? mv : null, n: n || 0, moves, inside: priced !== null && moves.length >= ENOUGH ? moves.filter((m) => Math.abs(m) <= priced).length : null, raw: r, risk: q, hist,
    };
  }

  const pastRows = () => ((S.risk && S.risk.risk && S.risk.risk.rows) || []).flatMap((r) => (r.ev || []).filter((e) => e[1] > 0 && known(e[2])).map((e) => ({ t: r.t, sec: r.sec || null, d: e[0], im: e[1], v: e[2], ratio: Math.abs(e[2]) / e[1] })));
  const past = () => pastRows().map((q) => q.ratio);

  const KIND = [[/^PDUFA date$/i, "PDUFA"], [/^provided update$/i, "update"], [/^data$/i, "data"]];
  function kindSaid(cat) {
    const t = String(cat || "").replace(/\s+/g, " ").trim(), hit = KIND.find(([re]) => re.test(t));
    return hit ? hit[1] : t.split(" ").map((w) => (w === w.toUpperCase() ? w : w[0].toLowerCase() + w.slice(1))).join(" ");
  }
  function fdaRows(E) {
    const seen = new Set(), end = (r) => (r.tgt ? r.tgt.to : "9"), same = (r) => [r.t, r.drug, r.cat, r.tgt && r.tgt.from, r.tgt && r.tgt.to].join("|");
    const rows = ((E.fda && E.fda.rows) || []).filter((r) => { const k = same(r); return !seen.has(k) && seen.add(k); }).map((r) => ({ ...r, key: "f|" + same(r), kind: kindSaid(r.cat), fixed: !!r.tgt && r.tgt.p === "day" }));
    return rows.sort((a, b) => b.fixed - a.fixed || (end(a) < end(b) ? -1 : end(a) > end(b) ? 1 : (b.mcap || 0) - (a.mcap || 0)));
  }

  function build() {
    const E = S.events, days = CAL.filter((d) => d >= E.gateOrigin && d <= E.through).map((d, i) => ({ d, i, gone: d < S.today, releases: [], reports: [], dates: [] }));
    const place = (d) => { const i = days.findIndex((x) => x.d >= d); return typeof d !== "string" || i < 0 || d < days[0].d ? null : days[i]; };
    const risk = new Map(((S.risk && S.risk.risk && S.risk.risk.rows) || []).map((r) => [r.t, r])), soon = new Map();
    for (const x of (E.earningsCalendar && E.earningsCalendar.sessions) || []) for (const k of ["premarket", "afterhours"]) for (const r of (x[k] && x[k].rows) || []) soon.set(r.t, r);
    const reports = (E.rows || []).map((r) => reportOf(r, risk, soon));
    for (const r of reports) { const x = place(r.d); if (x) x.reports.push(r); }
    const calendar = B.releases((E.macro && E.macro.rows) || [], B.markets(S.odds));
    for (const r of calendar) { const x = place(r.session || r.day); if (x) x.releases.push({ ...r, key: "m" + r.key, type: "release" }); }
    const fda = fdaRows(E);
    for (const r of fda) if (r.fixed) { const x = place(r.tgt.from); if (x) x.dates.push({ key: r.key, type: "fda", t: r.t, text: r.kind + (r.drug ? ", " + r.drug : ""), said: r.ind || null }); }
    for (const r of (S.risk && S.risk.issues && S.risk.issues.ipos && S.risk.issues.ipos.rows) || []) { const x = place(r.d); if (x) x.dates.push({ key: "i" + r.t, type: "list", t: r.t, name: r.name, text: r.name, said: r.lo > 0 && r.hi > 0 ? F.px(r.lo, 2) + " to " + F.px(r.hi, 2) : "range not stated" }); }
    for (const x of days) { x.reports.sort((a, b) => (b.priced ?? b.past ?? 0) - (a.priced ?? a.past ?? 0)); x.n = x.releases.length + x.reports.length + x.dates.length; }
    const steps = {}, first = days.length ? CAL.indexOf(days[0].d) : 0;
    for (const [t] of FUNDS) {
      const f = S.ahead && S.ahead.funds ? S.ahead.funds[t] : null;
      steps[t] = ((f && f.days) || []).map(([from, to, until, move]) => { const e = CAL.indexOf(until) - first; return { a: Math.max(0, e - (to - from) + 1), b: Math.min(days.length - 1, e), n: to - from, until, move, on: CAL.includes(until) && e >= 0 && e - (to - from) + 1 < days.length }; }).filter((q) => q.on && q.b >= q.a);
      for (const q of steps[t]) for (let i = q.a; i <= q.b; i++) (days[i].move ||= {})[t] = q;
    }
    const live = steps.SPY.filter((q) => known(q.move) && !days[q.b].gone), most = live.reduce((a, q) => (!a || q.move > a.move ? q : a), null), least = live.reduce((a, q) => (!a || q.move < a.move ? q : a), null);
    const sizes = reports.flatMap((r) => r.moves.map(Math.abs).concat(r.priced ?? [])).sort((a, b) => a - b);
    S.model = { days, reports, calendar, fda, steps, most, least, top: clamp(sizes[Math.floor(sizes.length * 0.96)] || 0.12, 0.08, 0.3), priced: reports.filter((r) => r.priced !== null).length };
    if (!days.some((x) => x.d === S.day)) S.day = (days.find((x) => !x.gone && x.n) || days[0] || {}).d || null;
  }

  const stepSaid = (q) => { const M = S.model; return q.a === q.b ? "on " + F.day(M.days[q.a].d) : "from " + F.day(M.days[q.a].d) + " to " + F.day(M.days[q.b].d); };
  const both = (v, dp = 2) => "\u00b1" + F.pct(v, dp);
  const pricedSaid = (x) => FUNDS.filter(([t]) => x.move && x.move[t] && known(x.move[t].move)).map(([t]) => t + " " + both(x.move[t].move)).join(MID);
  const countSaid = (x) => [[x.releases.length, "release"], [x.reports.length, "report"], [x.dates.length, "other date"]].filter((q) => q[0]).map(([n, w]) => n + " " + w + (n > 1 ? "s" : "")).join(", ");
  const daySaid = (x) => [B.dated(x.d), pricedSaid(x), countSaid(x) || "nothing scheduled"].filter(Boolean).join(MID);

  const some = (list, n) => list.slice(0, n).join(", ") + (list.length > n ? " +" + (list.length - n) : "");

  function lanes(days, X, W, col, wide) {
    const rows = [], out = [];
    for (const x of days) {
      const top = x.releases.slice().sort((a, b) => (TAGS.indexOf(a.tag) + 99) % 99 - (TAGS.indexOf(b.tag) + 99) % 99 || (a.at < b.at ? -1 : 1))[0], bare = x.reports.filter((r) => r.priced === null && r.past === null).map((r) => r.t);
      const text = top ? F.time(top.at, false) + " " + (wide || top.name.length < 24 ? top.name : top.name.split(" ").slice(0, 2).join(" ")) + (x.releases.length > 1 ? " +" + (x.releases.length - 1) : "") : null;
      const all = !wide ? [text].filter(Boolean) : [text, some(x.dates.map((d) => d.t + (d.type === "fda" ? " FDA" : " lists")), 2), bare.length ? some(bare, 3) + " report" : ""].filter(Boolean);
      for (const t of all) {
        const w = t.length * 5.7 + 12, at = X(x.i) - col / 2 + 2, back = at + w > W, box = back ? [at - w, at + 4] : [at, at + w + 6];
        let r = rows.findIndex((row) => row.every((q) => box[1] <= q[0] || box[0] >= q[1]));
        if (r < 0) { r = rows.length; rows.push([]); }
        rows[r].push(box);
        out.push({ at, back, r, t, day: x, main: t === text });
      }
    }
    return { out, n: rows.length };
  }

  function drawHorizon(el, W, H) {
    const M = S.model, D = M.days, n = D.length, slim = W < 560, big = W > 1200, gl = slim ? 28 : 40, foot = slim ? 18 : 34, last = Math.max(-1, ...M.steps.SPY.map((q) => q.b)), gr = last < n - 2 ? 0 : slim ? 28 : 64;
    const col = (W - gl - gr) / n, X = (i) => gl + (i + 0.5) * col, svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), base = H - foot;
    const read = FUNDS.some(([t]) => M.steps[t].length), tall = read ? clamp(H * (slim ? 0.38 : 0.43), 88, 620) : 34, shelf = base - tall, lane = lanes(D, X, W, col, !slim), laneH = lane.n * 15 + 8, floor = shelf - laneH - 10, rows = slim ? 3 : big ? 4 : 3, brow = 18 + rows * 13, roof = brow + 10;
    const chosen = D.find((x) => x.d === S.day), now = D.find((x) => x.d === S.today);
    if (chosen) s("rect", { class: "ev-col", x: f1(X(chosen.i) - col / 2), y: 0, width: f1(col), height: f1(H) }, g);
    const every = FUNDS.flatMap(([t]) => M.steps[t].map((q) => q.move)).filter(known), hi = Math.max(0.01, ...every), Y = (v) => base - v / (hi * 1.06) * (tall - 22);
    if (M.most) {
      const a = X(M.most.a) - col / 2, w = (M.most.b - M.most.a + 1) * col;
      s("rect", { x: f1(a), y: 0, width: f1(w), height: f1(Y(M.most.move)), fill: L.fade(svg, "white", 0, 0.1, L.nextId("ev")) }, g);
    }
    const shown = M.reports.filter((r) => r.moves.length || r.priced !== null || r.past !== null), top = Math.max(0.05, ...shown.flatMap((r) => (slim ? [r.priced, r.past] : r.moves.map(Math.abs).concat([r.priced, r.past]))).filter(known)) * 1.03, Z = (v) => floor - rootOf(v, top) * (floor - roof);
    let held = floor;
    for (const v of [0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5]) { const y = Math.round(Z(v)) + 0.5; if (v > top || (v && held - y < 17)) continue; held = y; s("path", { class: v ? "lx-hair" : "lx-ref", d: `M${gl} ${y}H${W}` }, g); if (v) s("text", { class: "lx-tx-3", x: 0, y: y + 4, text: F.pct(v, 0) }, g); }
    s("text", { class: "lx-tx-3", x: gl, y: 11, text: slim ? "Tick: median past report. Light: priced now." : "Ticks: past report moves, the thick one the median. Light: the move priced now." }, g);
    D.forEach((x, i) => { if (i && x.d.slice(0, 7) !== D[i - 1].d.slice(0, 7)) s("path", { class: "lx-hair", d: `M${Math.round(X(i) - col / 2) + 0.5} ${brow}V${H - foot}` }, g); });
    const marks = [];
    for (const x of D) {
      const own = x.reports.filter((r) => shown.includes(r)), m = own.length, pitch = Math.min(big ? 14 : 9, (col - 5) / Math.max(1, m)), w = slim ? Math.min(9, col - 4) : clamp(pitch - 1.8, 1.7, big ? 9 : 6);
      own.forEach((r, k) => {
        const px = slim ? X(x.i) : X(x.i) + (k - (m - 1) / 2) * pitch, all = r.moves.map(Math.abs), line = (v) => `M${f1(px - w / 2)} ${Math.round(Z(v)) + 0.5}h${f1(w)}`;
        if (slim || !all.length) { if (known(r.past)) s("path", { class: "ev-tick", "stroke-opacity": 0.55, d: line(r.past) }, g); }
        else {
          s("path", { class: "ev-spine", d: `M${f1(px)} ${f1(Z(Math.min(...all)))}V${f1(Z(Math.max(...all, r.priced || 0)))}` }, g);
          all.forEach((v, i) => s("path", { class: "ev-tick", "stroke-opacity": f3(0.3 + 0.5 * (i + 1) / all.length), d: line(v) }, g));
          if (known(r.past)) s("path", { class: "ev-tick is-mid", d: `M${f1(px - w / 2 - 1)} ${f1(Z(r.past))}h${f1(w + 2)}` }, g);
        }
        if (known(r.priced)) point(g, px, Z(r.priced), { tone: "white", r: slim ? 2.2 : 2.6, k: r.past ? clamp((r.priced / r.past - 1) / 2, 0.3, 1) : 0.3 });
        marks.push({ r, w: Math.max(w, 5), x: px, y: known(r.priced) ? Z(r.priced) : Z(Math.max(0, ...(slim ? [r.past || 0] : all.length ? all : [r.past || 0]))), lit: r.priced !== null, k });
      });
    }
    const said = (q) => q.r.t + (q.lit && !slim ? " " + both(q.r.priced, 1) : ""), wanted = marks.filter((q) => q.lit || q.k < (big ? 3 : 1)).sort((a, b) => b.lit - a.lit || (a.lit ? b.x - a.x || b.k - a.k : a.k - b.k || b.x - a.x)).map((q) => ({ ...q, text: said(q), w: said(q).length * 6.3 + 9 }));
    for (const q of flags(wanted, W, rows)) {
      const y = brow - q.row * 13;
      s("path", { class: q.lit ? "ev-pole" : "ev-pole is-low", d: `M${f1(q.x)} ${f1(q.y - (q.lit ? 5 : 3))}V${y - 9}` }, g);
      s("text", { class: q.lit ? "lx-tx-1" : "lx-tx-3", x: f1(q.x + (q.flip ? -4 : 4)), y, "text-anchor": q.flip ? "end" : "start", text: q.text }, g);
    }
    for (const q of lane.out) {
      const y = floor + 18 + q.r * 15;
      s("path", { class: q.main ? "ev-mark" : "ev-mark is-low", d: `M${f1(q.at)} ${f1(y - 8)}v9` }, g);
      s("text", { class: q.day.d === S.day ? "lx-tx-1" : "lx-tx-2", x: f1(q.at + (q.back ? -6 : 6)), y: f1(y), "text-anchor": q.back ? "end" : "start", text: q.t }, g);
    }
    for (const v of read ? B.ticks(0, hi, clamp(Math.round(tall / 80), 3, 6)).at : []) if (v) { const y = Math.round(Y(v)) + 0.5; s("path", { class: "lx-hair", d: `M${gl} ${y}H${W}` }, g); s("text", { class: "lx-tx-3", x: 0, y: y + 4, text: F.pct(v, B.step(hi / clamp(Math.round(tall / 80), 3, 6)) < 0.001 ? 2 : 1) }, g); }
    s("text", { class: "lx-tx-3", x: gl, y: f1(shelf + 10), text: !read ? "The move priced for each session was not read." : slim ? "One session, priced" : "One session, one standard deviation" }, g);
    const lo = Math.min(...M.steps.SPY.map((q) => q.move).filter(known)), peak = Math.max(...M.steps.SPY.map((q) => q.move).filter(known)), tags = [];
    for (const [t, tone] of FUNDS.slice().reverse()) {
      let was = null;
      const lead = t === "SPY", line = M.steps[t];
      if (lead && line.length) {
        const whole = line.filter((q) => known(q.move));
        s("path", { d: whole.map((q) => `M${f1(X(q.a) - col / 2)} ${base}V${f1(Y(q.move))}H${f1(X(q.b) + col / 2)}V${base}Z`).join(""), fill: L.fade(svg, "white", 0.16, 0.01, L.nextId("es")) }, g);
      }
      for (const q of line) {
        if (!known(q.move)) { if (lead) s("text", { class: "lx-tx-3", x: f1(X(q.a) - col / 2 + 3), y: f1(base - 8), text: "not priced" }, g); was = null; continue; }
        const a = X(q.a) - col / 2, b = X(q.b) + col / 2, y = Y(q.move);
        if (was !== null) beam(g, `M${f1(a)} ${f1(was)}V${f1(y)}`, { tone, w: lead ? 1.2 : 1, k: 0, a: lead ? 0.8 : null, cap: "butt" });
        beam(g, `M${f1(a)} ${f1(y)}H${f1(b)}`, { tone, w: lead ? 1.8 : 1, k: lead ? (q.move - lo) / ((peak - lo) || 1) : 0, cap: "butt" });
        was = y;
      }
      const set = [], rank = (q) => (q === M.most ? 0 : q === M.least ? 1 : 2);
      for (const q of lead ? line.filter((o) => known(o.move)).sort((o, p) => rank(o) - rank(p) || o.a - p.a) : []) {
        const a = X(q.a) - col / 2, b = X(q.b) + col / 2, y = Y(q.move), tight = b - a < 36;
        if (tight && rank(q) > 1) continue;
        const above = FUNDS.slice(1).map(([o]) => (M.days[q.a].move || {})[o]).filter((o) => o && known(o.move) && o.move > q.move).map((o) => Y(o.move)), up = !tight && q === M.most && y - Math.max(0, ...above) > 20, low = tight ? Math.max(...line.filter((o) => known(o.move) && o.b >= q.a - 1 && o.a <= q.b + 1).map((o) => Y(o.move))) : y;
        const text = F.pct(q.move, 2) + (q.n > 1 && !slim && b - a > 110 ? " each session" : ""), half = text.length * (slim ? 2.9 : 3.4) + 2, x = clamp((a + b) / 2, gl + 16, W - 16), at = up ? y - 6 : low + 15;
        if (set.some((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.at - at) < 13)) continue;
        set.push({ x, at, half });
        s("text", { class: slim ? (q === M.most ? "lx-tx-1" : "lx-tx-2") : q === M.most ? "bx-n1" : "bx-n2", x: f1(x), y: f1(at), "text-anchor": "middle", text }, g);
      }
      if (line.length) { const e = line[line.length - 1]; if (known(e.move)) tags.push({ t, y: Y(e.move) + 4, v: e.move, o: lead ? 0 : 1, x: X(e.b) + col / 2 }); }
    }
    for (const q of B.spread(tags, 13, shelf, base - 4)) s("text", { class: q.t === "SPY" ? "lx-tx-1" : "lx-tx-3", x: f1(q.x + (slim ? 5 : 7)), y: f1(q.y), text: q.t }, g);
    if (last >= 0 && last < n - 1) s("text", { class: "lx-tx-3", x: f1(W), y: f1(shelf + 10), "text-anchor": "end", text: (slim ? "to " : "last expiry read, ") + F.day(D[last].d) }, g);
    s("path", { class: "lx-ref", d: `M${gl} ${base + 0.5}H${W}` }, g);
    const monthAt = (i) => !i || D[i].d.slice(0, 7) !== D[i - 1].d.slice(0, 7);
    if (slim) {
      const kept = [], rank = (x) => (x.d === S.day ? 0 : monthAt(x.i) && x.i ? 1 : B.weekday(x.d) === "Mon" ? 2 : 9);
      for (const x of D.slice().sort((a, b) => rank(a) - rank(b) || a.i - b.i)) {
        const k = rank(x), at = X(x.i);
        if (k > 2 || kept.some((q) => Math.abs(q - at) < 27)) continue;
        kept.push(at);
        s("text", { class: k ? "lx-tx-3" : "lx-tx-1", x: f1(at), y: H - 4, "text-anchor": "middle", text: k === 1 ? F.day(x.d).slice(0, 3) : String(+x.d.slice(8)) }, g);
      }
    } else D.forEach((x, i) => {
      const on = x.d === S.day, cls = on ? "lx-tx-1" : x === now ? "lx-tx-2" : "lx-tx-3", month = monthAt(i);
      s("text", { class: cls, x: f1(X(i)), y: base + 14, "text-anchor": "middle", text: x === now && col > 34 ? "Today" : B.weekday(x.d) }, g);
      s("text", { class: cls, x: f1(X(i)), y: base + 28, "text-anchor": "middle", text: month && col > 34 ? F.day(x.d) : String(+x.d.slice(8)) }, g);
    });
    el.evCross = s("g", { "aria-hidden": "true" }, svg);
    el.evAt = (x) => (n ? clamp(Math.floor((x - gl) / col), 0, n - 1) : null);
    el.evX = (i) => [X(i) - col / 2, col, H];
    el.evStrip = (x, y) => { if (slim || y < brow || y > floor) return null; const q = marks.reduce((p, m) => (!p || Math.abs(m.x - x) < Math.abs(p.x - x) ? m : p), null); return q && Math.abs(q.x - x) <= Math.max(6, q.w) ? { ...q, top: roof, tall: floor - roof } : null; };
  }

  let hero = null;
  function paintHero() {
    const host = $("evHzB");
    if (!S.model) return blank(host);
    B.present(host);
    if (!S.model.days.length) return B.absent(host, "The sessions ahead are not in the calendar.");
    if (!hero) {
      hero = h("div", { class: "lx-plot bx-fill ev-hero", tabindex: "0", role: "group" });
      host.append(hero);
      const hover = (i, q) => {
        if (!hero.evCross) return;
        hero.evCross.replaceChildren();
        if (i === null) return B.read($("evHzM"), null);
        if (q) {
          s("rect", { class: "ev-over", x: f1(q.x - q.w / 2 - 3), y: f1(q.top), width: f1(q.w + 6), height: f1(q.tall) }, hero.evCross);
          return B.read($("evHzM"), [q.r.t + ", " + B.dated(q.r.d), q.r.priced === null ? "not priced yet" : "priced " + both(q.r.priced, 1), q.r.past === null ? q.r.moves.length + " past reports" : "median past " + both(q.r.past, 1)].join(MID));
        }
        const [x, w, H] = hero.evX(i);
        s("rect", { class: "ev-over", x: f1(x), y: 0, width: f1(w), height: H }, hero.evCross);
        B.read($("evHzM"), daySaid(S.model.days[i]));
      };
      const at = (e) => (hero.evAt ? hero.evAt(e.clientX - hero.getBoundingClientRect().left) : null);
      hero.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; const b = hero.getBoundingClientRect(); hover(at(e), hero.evStrip ? hero.evStrip(e.clientX - b.left, e.clientY - b.top) : null); });
      hero.addEventListener("pointerleave", () => hover(null));
      hero.addEventListener("click", (e) => { const i = at(e); if (i !== null) choose(i, false); });
      hero.addEventListener("keydown", (e) => {
        const M = S.model, i = M.days.findIndex((x) => x.d === S.day), step = (by) => { for (let k = i + by; k >= 0 && k < M.days.length; k += by) if (M.days[k].n) return k; return clamp(i + by, 0, M.days.length - 1); };
        const to = e.key === "ArrowRight" ? step(1) : e.key === "ArrowLeft" ? step(-1) : e.key === "Home" ? 0 : e.key === "End" ? M.days.length - 1 : null;
        if (to === null) return;
        e.preventDefault();
        choose(to, true);
      });
      $("evHz").querySelector(".ui-mod-h").append(B.more("Table", pricedSheet, "Priced moves as a table"));
    }
    const M = S.model;
    hero.setAttribute("aria-label", "The next " + M.days.length + " sessions. " + sentence("ahead") + " Arrow keys choose a day; its events are in the agenda.");
    L.stage(hero, drawHorizon);
    B.rest($("evHzM"), [M.priced + " of " + M.reports.length + " reports priced", S.ahead && S.ahead.session && !B.flow() ? "surfaces of " + F.day(S.ahead.session) : null].filter(Boolean).join(MID));
  }

  function choose(i, keyed) {
    const x = S.model.days[i];
    S.day = x.d;
    tabs.set("d", x.d);
    paintHero();
    paintAgenda();
    if (keyed) U.announce(daySaid(x));
  }

  function moves(get, o) {
    return {
      min: 96, w: "minmax(96px, 1fr)", ...o,
      f(n, r, c) {
        const d = get(r), y = Math.round(c.h / 2) + 0.5, top = S.model ? S.model.top : 0.2, X = (v) => c.w / 2 + clamp(v, -top, top) / top * (c.w / 2 - 3), tall = clamp(c.h * 0.32, 5, 11);
        T.why(n, d ? d.said : null);
        T.box(n, c.w, c.h, [c.w, c.h, top, d && d.market && d.market.price, d && d.im, d && d.v, d && d.past, d && d.moves && d.moves.join()].join("|"), (svg) => {
          if (d && d.market) { s("text", { class: "lx-tx-2", x: c.w, y: f1(c.h / 2 + 4), "text-anchor": "end", text: "odds " + B.marketPx(d.market) }, svg); return; }
          if (!d) return;
          const mid = Math.round(c.w / 2) + 0.5;
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}M${mid} ${y - 3}v6` }, svg);
          (d.moves || []).forEach((m, k) => s("path", { class: "ev-tick", "stroke-opacity": f3(0.34 + 0.4 * (k + 1) / d.moves.length), d: `M${f1(X(m))} ${f1(y - tall + 1)}V${f1(y + tall - 1)}` }, svg));
          if (!(d.moves || []).length && known(d.past)) s("rect", { class: "ev-mid", x: f1(X(-d.past)), y: y - 2, width: f1(X(d.past) - X(-d.past)), height: 4 }, svg);
          if (known(d.im)) s("path", { class: "ev-edge", d: `M${f1(X(-d.im) + 3)} ${f1(y - tall)}h-3v${f1(2 * tall)}h3M${f1(X(d.im) - 3)} ${f1(y - tall)}h3v${f1(2 * tall)}h-3` }, svg);
          if (known(d.v)) { const tone = L.toneOf(d.v); beam(svg, `M${mid} ${y}H${f1(X(d.v))}`, { tone, w: 1.6, k: 0, cap: "butt" }); point(svg, X(d.v), y, { tone, r: 2.8, k: d.k ?? 0.6 }); }
        });
      },
    };
  }
  const ticksSaid = (r) => (r.moves.length ? "Its last " + r.moves.length + " moves are the ticks" + (r.inside === null ? "." : ", " + r.inside + " inside.") : r.past === null ? "Too few past reports." : "The bar is its median past move.");
  const reportSaid = (r) => (r.priced === null ? "No move is priced for this report yet." : "Priced " + both(r.priced, 1) + (r.from === "own" ? ", one standard deviation, from its own surface." : ", the feed's expected move.")) + " " + ticksSaid(r);
  const reportCell = (o) => moves((r) => (r.type === "report" ? { im: r.priced, moves: r.moves, past: r.past, said: reportSaid(r) } : r.market ? { market: r.market, said: B.marketSaid(r.market) } : null), o);

  const WHEN = { premarket: "open", postmarket: "close" };
  function agendaRows(from) {
    const M = S.model, at = Math.max(0, M.days.findIndex((x) => x.d === from)), out = [];
    M.days.slice(at).forEach((x, k) => {
      if (!x.n && k) return;
      out.push({ band: x.d === S.today ? "Today" : B.dated(x.d), key: "=" + x.d, note: x.move && x.move.SPY && known(x.move.SPY.move) ? "SPY " + both(x.move.SPY.move) : "" });
      if (!x.n) out.push({ key: "0" + x.d, type: "none", text: "Nothing is scheduled." });
      out.push(...x.releases, ...x.reports, ...x.dates);
    });
    return out;
  }
  function what(n, r, c) {
    if (r.type === "release" || r.type === "none") { n.classList.add("bx-cut"); put(n, r.name || r.text); T.why(n, r.name || null); return; }
    T.cell.name({ firm: c.w > 96 }).f(n, { t: r.t, name: r.type === "report" ? undefined : r.text }, c);
  }
  const agendaCols = (w) => [
    { k: "h", t: "TRT", l: true, min: 36, f: (n, r) => { put(n, r.type === "release" ? F.time(r.at, false) : r.type === "fda" ? "FDA" : r.type === "list" ? "lists" : r.type === "none" ? "\u2060" : r.at ? F.time(r.at, false) : WHEN[r.when] || null); T.why(n, r.type === "report" && !r.at ? (r.when === "premarket" ? "Before the open" : r.when === "postmarket" ? "After the close" : "The report's time is not stated") : null); } },
    { k: "t", t: "What", l: true, lead: true, min: 120, w: "minmax(120px, 1.15fr)", f: what },
    { k: "p", t: "Prior or \u00b1", said: "A release's prior figure, or the move priced for a report", min: 66, f: (n, r) => { put(n, r.type === "release" ? r.prior[0] || null : r.type === "report" ? (r.priced !== null ? both(r.priced, 1) : r.past !== null ? "past " + F.pct(r.past, 1) : null) : "\u2060"); T.why(n, r.type === "release" ? r.prior.join(", ") || "The feed states no prior figure" : r.type === "report" ? reportSaid(r) : r.said || null);} },
    reportCell({ k: "g", t: "Its last 12 reports", min: w < 380 ? 84 : 110, w: "minmax(" + (w < 380 ? 84 : 110) + "px, 0.85fr)", p: 1 }),
  ];
  const agendaOf = (host, fit) => T.table(host, { label: "Agenda", key: (r) => r.key, href: (r) => (r.t ? "/flows/ticker/?t=" + encodeURIComponent(r.t) : null), said: (r) => (r.t ? r.t + (r.type === "report" ? ", " + reportSaid(r) : ", " + (r.said || "")) : null), get scroll() { return !fit || B.flow(); }, get most() { return fit ? B.few(16) : undefined; }, cols: agendaCols, fit });
  let agenda = null, all = null;
  function agendaSheet() { B.sheet("Agenda", "times in TRT", (body) => agendaOf(body, null).set(agendaRows(S.model.days[0].d))); }
  function paintAgenda() {
    const host = $("evAgB");
    if (!S.model) return blank(host);
    B.present(host);
    if (!agenda) {
      all = B.more("All", agendaSheet, "The whole agenda");
      agenda = agendaOf(host, () => { const seen = new Set(agenda ? agenda.painted.map((r) => r.key) : []), n = agenda ? agenda.live.filter((r) => !r.band && !seen.has(r.key)).length : 0; B.hang($("evAg"), all); all.hidden = !n && B.flow(); all.textContent = n ? "+" + n + " more" : "All"; });
    }
    agenda.set(agendaRows(S.day));
    B.rest($("evAgM"), "from " + F.day(S.day) + ", times in TRT");
  }

  function pricedSheet() {
    const M = S.model;
    B.sheet("Priced for each session", "one standard deviation, from neighbouring expiries", (body) => {
      const cellOf = (t, x) => { const q = x.move && x.move[t]; return h("td", null, q && known(q.move) ? both(q.move) : U.DASH); };
      body.append(h("table", { class: "bx-t" }, h("thead", null, h("tr", null, ["Session", "SPY", "QQQ", "IWM", "Scheduled"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", null, M.days.map((x) => h("tr", null, h("th", { scope: "row" }, B.dated(x.d)), FUNDS.map(([t]) => cellOf(t, x)), h("td", null, countSaid(x) || U.DASH))))),
        h("p", { class: "bx-foot" }, "Two expiries further apart share one figure across the sessions between them."));
    });
  }

  function sentence(view) {
    if (!S.events) return lack();
    const M = S.model, E = S.events;
    if (view === "reports") {
      const p = S.risk && S.risk.risk && S.risk.risk.pooled;
      if (p && known(p.meanLog) && p.n >= 5) return "Past report moves averaged " + F.px(Math.exp(p.meanLog), 2) + " of the implied move, over " + p.n + " names.";
      return M.reports.length ? M.reports.length + " screened names report by " + F.day(E.through) + "." : "No screened name reports in the window.";
    }
    if (view === "reaction") {
      const q = E.earningsCalendar && E.earningsCalendar.reaction, rows = (q && q.rows) || [];
      if (!rows.length) return "No reporter reacted in the last session.";
      const own = rows.filter((r) => known(r[3])), over = own.filter((r) => r[3] > 1).length, base = past(), usual = base.filter((q) => q > 1).length / base.length;
      return over + " of " + own.length + " reporters moved more than implied" + (base.length >= 40 ? "; " + F.pct(usual, 0) + " of past reports did." : ".");
    }
    if (view === "more") {
      const rows = M.fda, fixed = rows.filter((r) => r.fixed && r.tgt.from >= S.today);
      if (!rows.length) return "No FDA date falls in the window.";
      return fixed.length ? fixed.length + " of " + rows.length + " FDA dates name a day; the next is " + F.day(fixed[0].tgt.from) + "." : rows.length + " FDA windows are open and none names a day.";
    }
    if (M.most) return "Options price SPY to move most " + stepSaid(M.most) + ", " + both(M.most.move) + (M.most.a === M.most.b ? "." : " a session.");
    return M.reports.length + " names report and " + M.calendar.length + " releases are due by " + F.day(E.through) + ".";
  }

  function paintSay() {
    const again = !S.events && S.bad && !S.pending ? h("button", { type: "button", class: "ui-more", id: "evRetry", onclick: retry }, "Retry") : null;
    B.say("ev", sentence(S.view), again || (S.model ? B.upNext(S.model.calendar, Date.now()) : null), !!again);
    $("evMeta").textContent = S.events ? F.day(S.events.sessionDate) + " close" : "";
  }

  function paint() {
    S.today = F.etDay(Date.now()) || "";
    if (S.events) build();
    paintSay();
    if (S.view === "ahead") { paintHero(); paintAgenda(); }
    else if (S.extra) S.extra.paint(S.view);
    else for (const n of root.querySelectorAll("#evV-" + S.view + " .bx-b")) { if (S.events) B.wait(n); else blank(n); }
  }

  const tabs = B.views(root, {
    alias: { week: "ahead", macro: "ahead", earn: "reports", risk: "reports", react: "reaction", fda: "more", issues: "more", policy: "more", halts: "more" },
    show(to, asked, user) {
      S.view = to;
      if (to !== "ahead") U.defer("events-views", { when: "now" });
      paint();
      if (user) status.textContent = root.querySelector('[role="tab"][aria-selected="true"]').textContent;
    },
  });

  async function load() {
    S.pending = true;
    S.bad = false;
    const risk = S.riskAt === "off" ? null : B.json("/api/flows/eventrisk"), [e, a] = await Promise.all([B.json("/api/flows/events"), B.json("/api/flows/ahead")]);
    S.events = e.body && Array.isArray(e.body.rows) && e.body.gateOrigin ? e.body : null;
    S.bad = !e.body || e.body.status === "unreadable";
    S.ahead = a.body && a.body.v === 1 ? a.body : null;
    S.pending = false;
    paint();
    status.textContent = S.events ? "Calendar loaded." : lack();
    if (S.refocus) { S.refocus = false; const to = $("evRetry"); if (to) to.focus(); else { status.tabIndex = -1; status.focus(); } }
    const [r, o] = await Promise.all([risk, S.events && root.dataset.odds === "on" ? B.json("/api/flows/macro?part=odds") : null]);
    S.odds = o && o.body ? o.body.odds || null : null;
    if (r) { S.risk = r.body && r.body.v >= 1 ? r.body : null; S.riskAt = S.risk ? "ok" : r.body && r.body.status === "pending" ? "pending" : "bad"; }
    if (S.events && (r || S.odds)) paint();
  }
  function retry() { if (S.pending) return; S.refocus = true; load(); }

  window.FlowsUI = Object.freeze({ ...window.FlowsUI, events: Object.freeze({
    state: () => S, kit: Object.freeze({ ENOUGH, flags, past, pastRows, often, moves, reportCell, reportSaid, both, WHEN, tabs, middle, blank }),
    attach(extra) { S.extra = extra; if (S.view !== "ahead") paint(); },
  }) });

  B.PHONE.addEventListener("change", paint);
  B.WIDE.addEventListener("change", paint);
  const asked = tabs.param("d");
  if (asked && CAL.includes(asked)) S.day = asked;
  if (window.FlowsUI.asset) window.FlowsUI.asset.load();
  tabs.start();
  load();
})();
