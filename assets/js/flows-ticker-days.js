(() => {
  "use strict";

  const HORIZONS = Object.freeze([1, 5, 10]), GRID = 56, NEAR = 3, WANT = 5, LEAST = 3;
  const GEO = Object.freeze({ TOP: 50, BOTTOM: 10, LEFT: 44, RIGHT: 6, DOT: 3.4, DOT_MOST: 5, HALF: 230, ALONE: 380, FOOT: 17, MONTH: 34, ROOM: 84 });
  const MEASURES = Object.freeze([
    ["r1", "1-session move", "its last session"], ["r5", "5-session move", "its last five sessions"], ["r21", "21-session move", "its last 21 sessions"], ["high", "From its 63-session high", "its distance from the high"],
    ["vol", "21-session volatility", "its volatility"], ["gamma", "Dealer gamma, place in its year", "dealer gamma"], ["premium", "Net premium", "net premium"], ["putcall", "Put to call volume", "put to call volume"],
  ].map(Object.freeze));
  const ORDER = Object.freeze(["r1", "r5", "r21", "vol", "high", "gamma", "premium", "putcall"]), FLOWS = Object.freeze(["gamma", "premium", "putcall"]);

  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const many = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function figure(id, c, input, F) {
    const v = c.state[ORDER.indexOf(id)], H = input.hist, k = H ? H.days.indexOf(c.day) : -1, at = (key) => (k < 0 || !H[key] ? null : H[key][k]);
    if (!fin(v)) return null;
    if (id === "vol") return F.pct(Math.exp(v) * c.typical * Math.sqrt(252), 0);
    if (id === "gamma") return F.pct(v, 0);
    if (id === "premium") return F.money(at("np"), true);
    if (id === "putcall") return F.px(at("pc"), 2);
    return F.pct(Math.expm1(v * c.typical), 1, true);
  }

  function impliedAt(list, n) {
    const l = (list || []).filter((e) => fin(e.sd) && e.sd > 0 && e.sessions > 0).sort((a, b) => a.sessions - b.sessions);
    if (!l.length || !(n > 0)) return null;
    const i = l.findIndex((e) => e.sessions >= n), a = i > 0 ? l[i - 1] : null, b = i < 0 ? l[l.length - 1] : l[i];
    if (!a || b.sessions === n) return b.sd * Math.sqrt(n / b.sessions);
    const u = (n - a.sessions) / (b.sessions - a.sessions);
    return Math.sqrt(a.sd * a.sd * (1 - u) + b.sd * b.sd * u);
  }

  const opening = (list) => list.reduce((b, e, i) => (b < 0 || Math.abs(e.sessions - WANT) < Math.abs(list[b].sessions - WANT) ? i : b), -1);

  function furthest(q) {
    const off = q.today.off;
    let best = null;
    off.forEach((v, j) => { if (fin(v) && (best === null || Math.abs(v) > Math.abs(off[best]))) best = j; });
    return best === null ? null : MEASURES.find((m) => m[0] === ORDER[best]);
  }

  function verdict(q, F) {
    if (q.status === "thin") return { head: "Too few sessions to compare.", lines: [q.eligible + " of the 100 needed have ten sessions after them."] };
    if (q.status === "unread" || !q.today) return { head: "This session cannot be compared.", lines: ["Its last 63 sessions hold a gap or a split."] };
    const day = F.day(q.today.day), typical = "typical day, " + F.pct(Math.expm1(q.typical), 1) + ".";
    if (q.status === "none") { const m = furthest(q); return { head: "No session since " + F.day(q.from) + " is close enough.", lines: m ? ["What sets " + day + " apart: " + m[2] + ".", "Moves at its " + typical] : ["Moves at " + day + "\u2019s " + typical] }; }
    return { head: "The " + many(q.cases.length, "nearest session") + " since " + F.day(q.from) + ".", lines: ["To " + day + ", six or more apart; moves at its " + typical] };
  }

  function finding(q, night, F) {
    if (q.status !== "ok") return null;
    const read = night && night.day === q.today.day && night.read > 0 ? night : null, mine = read && Array.isArray(read.mine) ? read.mine : null;
    const count = !read ? null : read.named === 0 ? "None tonight among " + F.int(read.read) + " names." : F.int(read.named) + " tonight among " + F.int(read.read) + " names" + (mine ? ", this one included." : ".");
    if (mine) return { named: true, up: mine[1] === 1, horizon: mine[0], head: (mine[0] === 1 ? "The session" : "The " + mine[0] + " sessions") + " after ran " + (mine[1] === 1 ? "stronger" : "weaker") + " than an ordinary one.", count, p: "Chance alone does this " + F.pct(mine[2], 2) + " of the time." };
    if (q.finding) return { named: false, head: read ? "A difference by itself, not once " + F.int(read.read) + " names are read together." : "A difference by itself, not yet read against tonight\u2019s other names.", count, p: "Chance alone does this " + F.pct(q.p, 1) + " of the time." };
    return { named: false, head: "No difference this year can show.", count, p: null };
  }

  function density(values, lo, hi, n = GRID) {
    const v = values.slice().sort((a, b) => a - b), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)), at = (q) => v[Math.min(v.length - 1, Math.floor(q * v.length))];
    const iqr = (at(0.75) - at(0.25)) / 1.349, h = 0.9 * Math.min(sd, iqr > 0 ? iqr : sd) * v.length ** -0.2 || 0.1, out = [];
    for (let i = 0; i <= n; i++) { const x = lo + (hi - lo) * i / n; let d = 0; for (const q of v) d += Math.exp(-0.5 * ((x - q) / h) ** 2); out.push([x, d / (v.length * h * Math.sqrt(2 * Math.PI))]); }
    return out;
  }

  function reach(d, v) {
    const k = clamp((v - d[0][0]) / ((d[d.length - 1][0] - d[0][0]) || 1), 0, 1) * (d.length - 1), i = Math.min(d.length - 2, Math.floor(k));
    return d[i][1] + (d[i + 1][1] - d[i][1]) * (k - i);
  }

  function swarm(points, r) {
    const kept = [];
    for (const p of points.map((q, i) => ({ ...q, i })).sort((a, b) => a.y - b.y)) {
      let off = 0;
      while (kept.some((k) => Math.abs(k.off - off) < 1e-9 && Math.abs(k.y - p.y) < 2 * r)) off += 2 * r;
      kept.push({ ...p, off });
    }
    return kept;
  }

  const sessionsShown = (q) => q.cases.map((c) => ({ ...c, counted: true })).concat((q.near || []).filter((c) => !c.counted)).sort((a, b) => a.i - b.i);

  function niceStep(raw) {
    const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  }

  function halves(q, implied, { width, height }) {
    const t = q.typical, move = (v) => Math.expm1(v * t), shown = sessionsShown(q), years = q.year.map((v) => v.map(move)), near = shown.map((c) => c.ahead.map(move));
    const x0 = GEO.LEFT, x1 = width - GEO.RIGHT, y0 = GEO.TOP, y1 = height - GEO.BOTTOM, wide = (x1 - x0) / HORIZONS.length, half = q.cases.length ? Math.min(wide * 0.42, GEO.HALF) : Math.min(wide * 0.7, GEO.ALONE), dot = clamp(Math.min(wide / 70, (y1 - y0) / 140), GEO.DOT, GEO.DOT_MOST);
    const lone = !q.cases.length, jaws = HORIZONS.map((n) => impliedAt(implied, n)), all = [...years.flat(), ...near.flat(), ...jaws.flatMap((v) => (v === null ? [] : [v, -v]))], pad = (Math.max(...all) - Math.min(...all)) * 0.03, lo = Math.min(...all) - pad, hi = Math.max(...all) + pad;
    const y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0), step = niceStep((hi - lo) / Math.max(3, Math.floor((y1 - y0) / 46))), ticks = [];
    for (let k = Math.ceil(lo / step); k <= Math.floor(hi / step); k++) ticks.push(k === 0 ? 0 : k * step);
    const cols = HORIZONS.map((n, j) => {
      const x = x0 + (j + (lone ? 0.2 : 0.5)) * wide, own = years[j], a = Math.min(...own), b = Math.max(...own), d = density(own, a, b), top = Math.max(...d.map((p) => p[1])), sorted = own.slice().sort((p, r) => p - r), m = sorted.length;
      return {
        n, x, half, implied: jaws[j], year: d.map(([v, w]) => [x + (w / top) * half, y(v)]), each: own.map((v) => ({ v, y: y(v), w: (reach(d, v) / top) * half, out: jaws[j] !== null && Math.abs(v) > jaws[j] })), usual: m % 2 ? sorted[m >> 1] : (sorted[(m >> 1) - 1] + sorted[m >> 1]) / 2, middle: q.middle ? move(q.middle[n]) : null,
        dots: swarm(near.map((v, i) => ({ y: y(v[j]), v: v[j], k: i, counted: shown[i].counted, weight: shown[i].counted ? shown[i].weight : null, report: Boolean(shown[i].report && shown[i].report.after <= n) })), dot).map((p) => ({ ...p, x: x - 4.6 - dot - p.off })),
      };
    });
    return { width, height, x0, x1, y0, y1, lo, hi, step, y, ticks, cols, shown, dot };
  }

  function yearLine(list, sd, { width, height }) {
    const floor = height - GEO.FOOT, moves = list.map((w) => w.move), top = Math.max(sd, ...moves), low = Math.min(-sd, ...moves), pad = (top - low) * 0.07, hi = top + pad, lo = low - pad, a = list[0].at, b = list[list.length - 1].at;
    const x = (at) => 1.5 + ((at - a) / Math.max(1, b - a)) * (width - 3), y = (v) => floor - ((v - lo) / (hi - lo)) * floor, runs = [], held = [], months = [];
    let last = null;
    for (const w of list) {
      const r = runs[runs.length - 1], p = held[held.length - 1];
      if (r && w.at === r[r.length - 1].at + 1) r.push(w); else runs.push([w]);
      if (w.report) { if (p && w.at === p[1] + 1) p[1] = w.at; else held.push([w.at, w.at]); }
      const m = w.to.slice(0, 7);
      if (last !== null && m !== last && x(w.at) <= width - 24 && (!months.length || x(w.at) - months[months.length - 1].x >= GEO.MONTH)) months.push({ x: x(w.at), day: w.to });
      last = m;
    }
    return { x, y, floor, hi, lo, runs, held: held.map(([p, q]) => [x(p) - 1.2, x(q) + 1.2]), months, up: y(sd), down: y(-sd), most: list.reduce((p, w) => (w.move > p.move ? w : p)), least: list.reduce((p, w) => (w.move < p.move ? w : p)), beyond: list.filter((w) => Math.abs(w.move) > sd).length };
  }

  const place = (z) => clamp(0.5 + z / 8, 0, 1);
  const sameOdds = (list, p) => { const v = list.map((w) => Math.abs(w.move)).sort((a, b) => a - b), at = (v.length - 1) * p, i = Math.floor(at); return v.length && fin(p) ? v[i] + (at - i) * ((v[i + 1] ?? v[i]) - v[i]) : null; };
  const brief = (c, F) => F.day(c.day) + ": " + c.change.map((v) => F.pct(v, 1, true)).join(", ") + (c.report ? ", report " + F.day(c.report.said) : "");
  const brief1 = (w, F) => F.day(w.from) + " to " + F.day(w.to) + ": " + F.pct(w.move, 1, true) + (w.report ? ", a report inside" : "");
  const spoken = (c, F) => F.day(c.day) + ": " + c.change.map((v, j) => F.pct(v, 1, true) + " after " + many(HORIZONS[j], "session").replace(/^1 session$/, "one session")).join(", ").replace(/, ([^,]*)$/, " and $1") + "." + (c.report ? " It crosses the " + F.day(c.report.said) + " report." : "");
  function berth(G, w, wide, from, to) {
    const x = G.x(w.at), y = G.y(w.move) + (w.move > 0 ? 9 : 1), hit = (a) => G.runs.some((r) => r.some((p, i) => { if (!i) return false; const q = r[i - 1], x0 = G.x(q.at), x1 = G.x(p.at), y0 = G.y(q.move), y1 = G.y(p.move); return x1 > a - 2 && x0 < a + wide + 2 && Math.max(y0, y1) > y - 10 && Math.min(y0, y1) < y + 3; }));
    return [[x + 7, "start", x + 7], [x - 7, "end", x - 7 - wide]].filter((s) => s[2] >= from && s[2] + wide <= to && !hit(s[2])).map((s) => ({ x: s[0], y, anchor: s[1] }))[0] || null;
  }

  const LEFT = Object.freeze({ far: ", too far to count", beside: ", beside a counted one" });
  const aside = (c, F) => F.px(c.far, 2) + " \u00d7 the usual distance" + (c.counted ? "" : LEFT[c.why] || ", not counted");
  const marked = (list, days, reactions, ahead) => list.map((c) => ({ ...c, report: ahead(days, c.i, reactions) }));
  const window1 = (w, sd, F) => F.day(w.from) + " to " + F.day(w.to) + ": " + F.pct(w.move, 1, true) + ", " + (Math.abs(w.move) <= sd ? "inside" : "beyond") + (w.report ? ", with a report." : ".");

  function lack(q, hist, F) {
    const gone = FLOWS.filter((m) => (q.left || []).includes(m));
    if (gone.length < FLOWS.length) return null;
    if (hist && hist.failed) return { text: "Its options history could not be read, so prices alone are compared.", again: true };
    if (hist && hist.off) return { text: "Its options history ends " + F.day(hist.off) + ", so prices alone are compared.", again: false };
    return { text: "No options history is on record, so prices alone are compared.", again: false };
  }

  if (typeof document === "undefined") {
    globalThis.__DaysTest = Object.freeze({ GEO, MEASURES, ORDER, HORIZONS, figure, impliedAt, opening, verdict, finding, density, swarm, halves, furthest, place, spoken, aside, marked, lack, niceStep, sessionsShown, yearLine, window1, berth, sameOdds, brief, brief1 });
    return;
  }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.daysLike) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, pathOf, fade, clip, nextId, f1 } = L;
  const VIEWS = new WeakMap(), KEPT = new Map(), NARROW = window.matchMedia("(max-width: 1023.98px)");
  const holder = document.querySelector('i[data-defer="days"][data-css]'), href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });
  const getJSON = (path) => fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => { if (!r.ok) throw new Error("status " + r.status); return r.json(); });
  const tonightOf = (t) => UI.defer("why").then(() => window.FlowsUI.tickerWhy.relations(t)).then((b) => (b && b.days) || null, () => null);

  function readOf(x, whole) {
    const Q = window.FlowsQuant && window.FlowsQuant.analogue;
    if (!Q || !x.card) return null;
    const input = Q.sessionsOf(x.card, whole && x.hist && !x.hist.failed ? x.hist : null), world = window.FlowsUI.luxSheets && window.FlowsUI.luxSheets.model.world, FQ = window.FlowsQuant;
    const priced = !world || !x.eng ? [] : (x.eng.expiries || []).map((e) => { const w = world(x.eng, e, FQ); return w && fin(w.sdQ) && e.sessions >= LEAST ? { expiry: e.expiry, sessions: e.sessions, sd: w.sdQ, hold: w.q(w.S * (1 + w.sdQ)) - w.q(w.S * (1 - w.sdQ)) } : null; }).filter(Boolean);
    const E = x.cardX && x.cardX.earnings, moved = Q.reactionsOf(input.days, E && E.events), next = E && E.next && fin(E.next.sessions) ? E.next.sessions : null, q = whole ? Q.analogue(input) : null;
    if (q && q.near) { q.near = marked(q.near, input.days, moved, Q.reportAhead); q.cases = marked(q.cases, input.days, moved, Q.reportAhead); }
    return { Q, input, q, priced, reports: moved.map((r) => r.on), next, from: input.days[input.days.length - 1] };
  }

  const inside = (R, e) => R.Q.windowsInside({ ...R.input, reports: R.reports }, { sessions: e.sessions, move: e.sd });
  const windowsAt = (R, e) => R.Q.windowsOf({ ...R.input, reports: R.reports }, e.sessions);
  const sayPriced = (e, w, from) => ["Options price \u00b1" + F.pct(e.sd, 1) + " from " + F.day(from) + " to " + F.day(e.expiry) + ". The year stayed inside " + F.pct(w.share, 0) + " of the time.", "Priced \u00b1" + F.pct(e.sd, 1) + ", " + F.day(from) + " to " + F.day(e.expiry) + "; the year held " + F.pct(w.share, 0) + "."];

  function draw(el, W, H, R, api) {
    const q = R.q, G = api.geo = halves(q, R.priced, { width: W, height: H }), svg = svgIn(el, W, H, api.label);
    const txt = (x, y, t, cls, anchor) => s("text", { class: cls || "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || "start", text: t }, svg);
    s("path", { class: "lx-hair", d: G.ticks.filter((v) => v !== 0).map((v) => "M" + G.x0 + " " + (Math.round(G.y(v)) + 0.5) + "H" + G.x1).join("") }, svg);
    s("path", { class: "lx-rule-l", d: "M" + G.x0 + " " + (Math.round(G.y(0)) + 0.5) + "H" + G.x1 }, svg);
    for (const v of G.ticks) txt(G.x0 - 8, G.y(v) + 4, F.pct(v, G.step < 0.01 ? 1 : 0, v !== 0), v === 0 ? "lx-tx-2" : "lx-tx-3", "end");
    const thin = window.devicePixelRatio >= 1.5 ? 0.5 : 1, rows = (list, x) => list.map((e) => "M" + f1(x) + " " + (Math.floor(e.y / thin) + 0.5) * thin + "h" + f1(Math.max(5, e.w))).join("");
    for (const c of G.cols) {
      s("path", { class: "dy-year", "stroke-width": thin, d: rows(c.each.filter((e) => !e.out), c.x) }, svg);
      s("path", { class: "dy-year is-out", "stroke-width": thin, d: rows(c.each.filter((e) => e.out), c.x) }, svg);
      s("path", { class: "dy-axis", d: "M" + f1(c.x) + " " + f1(G.y0 - 6) + "V" + G.y1 }, svg);
      txt(c.x, 13, "+" + many(c.n, "session"), "lx-tx-1", "middle");
      if (c.middle !== null) txt(c.x - 9, 31, F.pct(c.middle, 1, true), "lx-tx-1", "end");
      txt(c.x + 9, 31, F.pct(c.usual, 1, true), "lx-tx-3");
      if (c.implied !== null) {
        const a = G.y(c.implied), b = G.y(-c.implied), x = c.x + c.half + 8;
        if (c.half >= GEO.ROOM) txt(x + 1, 31, "\u00b1" + F.pct(c.implied, 1), "dy-tx-ice", "end");
        s("path", { class: "dy-jaw", d: "M" + f1(x - 6) + " " + f1(a) + "h6V" + f1(b) + "h-6" }, svg);
      }
      for (const cls of ["dy-under", "dy-usual"]) s("path", { class: cls, d: "M" + f1(c.x) + " " + f1(G.y(c.usual)) + "h" + f1(c.half * 0.92) }, svg);
      if (c.middle !== null) beam(svg, "M" + f1(c.x - c.half * 0.92) + " " + f1(G.y(c.middle)) + "H" + f1(c.x), { w: 1.8, k: 0.8, cap: "butt" });
    }
    const dots = s("g", { class: "dy-dots" }, svg), light = s("g", { class: "dy-lit", "aria-hidden": "true" }, svg);
    for (const c of G.cols) for (const p of c.dots) s("circle", { class: "dy-dot", "data-counted": p.counted ? "1" : "0", "data-report": p.report ? "1" : null, "data-k": p.k, "fill-opacity": p.weight === null ? null : f1(0.3 + 0.7 * p.weight), cx: f1(p.x), cy: f1(p.y), r: f1(G.dot - 0.4) }, dots);
    api.light = () => {
      light.replaceChildren();
      const k = api.hover !== null ? api.hover : api.sel;
      for (const d of dots.children) d.toggleAttribute("data-dim", k !== null && Number(d.dataset.k) !== k);
      if (k === null) { svg.removeAttribute("data-esc"); return; }
      svg.dataset.esc = "first";
      const pts = [[G.x0, G.y(0)]].concat(G.cols.map((c) => { const p = c.dots.find((d) => d.k === k); return [p.x, p.y]; }));
      beam(light, smooth(pts), { w: 1.4, k: 0.55 });
      for (const p of pts.slice(1)) point(light, p[0], p[1], { r: 3.4, k: 1 });
    };
    const at = (e) => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height; let best = null, d = 400; for (const c of G.cols) for (const p of c.dots) { const v = (p.x - x) ** 2 + (p.y - y) ** 2; if (v < d) { d = v; best = p.k; } } return best; };
    svg.addEventListener("pointermove", (e) => api.set(at(e)));
    svg.addEventListener("pointerleave", () => api.set(null));
    svg.addEventListener("click", (e) => api.pick(at(e)));
    if (G.shown.length) {
      svg.tabIndex = 0;
      svg.addEventListener("keydown", (e) => {
        const n = G.shown.length, to = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : null;
        if (e.key === "Escape" && api.sel !== null) { e.preventDefault(); e.stopPropagation(); api.pick(null); return; }
        if (to === null && e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        api.pick(e.key === "Home" ? 0 : e.key === "End" ? n - 1 : clamp(api.sel === null ? (to > 0 ? 0 : n - 1) : api.sel + to, 0, n - 1));
        UI.announce(spoken(G.shown[api.sel], F));
      });
    }
    api.light();
  }

  function drawYear(el, W, H, list, sd, o) {
    const G = yearLine(list, sd, { width: W, height: H }), svg = svgIn(el, W, H, o.label), zero = Math.round(G.y(0)) + 0.5, txt = (x, y, t, cls, anchor) => s("text", { class: cls || "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || "start", text: t }, svg);
    const line = G.runs.map((r) => pathOf(r.map((w) => [G.x(w.at), G.y(w.move)]))).join(""), area = G.runs.map((r) => pathOf(r.map((w) => [G.x(w.at), G.y(w.move)])) + "L" + f1(G.x(r[r.length - 1].at)) + " " + zero + "L" + f1(G.x(r[0].at)) + " " + zero + "Z").join("");
    s("rect", { class: "dy-band", x: 0, y: f1(G.up), width: W, height: f1(G.down - G.up) }, svg);
    s("path", { class: "lx-rule-l", d: "M0 " + zero + "H" + W }, svg);
    s("path", { class: "dy-in", d: line }, svg);
    for (const [a, b, up] of [[0, G.up, true], [G.down, G.floor, false]]) {
      if (b - a < 1) continue;
      const cut = clip(svg, 0, a, W, b - a);
      s("path", { d: area, fill: fade(svg, "white", up ? 0.24 : 0.04, up ? 0.04 : 0.24, nextId("w")), "clip-path": cut }, svg);
      beam(svg, line, { w: 1.4, k: 0.75, clip: cut });
    }
    s("path", { class: "dy-edge", d: "M0 " + f1(G.up) + "H" + W + "M0 " + f1(G.down) + "H" + W }, svg);
    for (const [a, b] of G.held) s("path", { class: "dy-held", d: "M" + f1(Math.max(0, a)) + " " + (G.floor + 1.5) + "H" + f1(Math.min(W, b)) }, svg);
    const inset = o.card ? 14 : 0;
    for (const w of [G.most, G.least]) { const t = F.pct(w.move, 1, true), at = berth(G, w, t.length * 6.1, inset, W - inset); if (at) txt(at.x, at.y, t, "lx-tx-2", at.anchor); }
    if (o.card) { txt(inset, H - 4, F.day(list[0].to).slice(0, 3)); txt(W - inset, H - 4, F.day(list[list.length - 1].to), null, "end"); } else for (const t of G.months) txt(t.x, H - 2, F.day(t.day).slice(0, 3));
    if (!o.tell) return G;
    const mark = s("g", { "aria-hidden": "true" }, svg);
    let cur = null;
    const go = (i) => { cur = i; mark.replaceChildren(); if (i === null) { svg.removeAttribute("data-esc"); o.tell(null); return; } const w = list[i], x = G.x(w.at); svg.dataset.esc = "first"; s("path", { class: "dy-axis", d: "M" + f1(x) + " 0V" + G.floor }, mark); point(mark, x, G.y(w.move), { r: 3, k: 1 }); o.tell(w); };
    const near = (e) => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width; go(list.reduce((b, w, i) => (Math.abs(G.x(w.at) - x) < Math.abs(G.x(list[b].at) - x) ? i : b), 0)); };
    svg.addEventListener("pointermove", near);
    svg.addEventListener("click", near);
    svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") go(null); });
    svg.addEventListener("blur", () => go(null));
    svg.tabIndex = 0;
    svg.addEventListener("keydown", (e) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : null, n = list.length;
      if (e.key === "Escape" && cur !== null) { e.preventDefault(); e.stopPropagation(); go(null); return; }
      if (by === null && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault();
      go(e.key === "Home" ? 0 : e.key === "End" ? n - 1 : clamp(cur === null ? (by > 0 ? 0 : n - 1) : cur + by * (e.shiftKey ? 5 : 1), 0, n - 1));
      UI.announce(window1(list[cur], sd, F));
    });
    return G;
  }

  function sheet(m, x, K) {
    const ticker = x.card.ticker, R = readOf(x, true), prev = VIEWS.get(m), title = "Days like this";
    if (!R) return false;
    if (x.hist && x.hist.loading) { K.frame(m, { title, say: "Reading this name\u2019s year of sessions.", tools: null, body: [] }); return true; }
    const q = R.q, api = { read: R, sel: prev && prev.ticker === ticker ? prev.sel : null, hover: null, geo: null, light: () => {}, ticker, label: "" };
    VIEWS.set(m, api);
    const told = verdict(q, F), key = "days:" + ticker, list = R.priced, keep = list.findIndex((e) => e.expiry === KEPT.get(key));
    let i = keep >= 0 ? keep : opening(list), tonight = null;
    const windows = () => (i < 0 ? null : inside(R, list[i])), headline = () => { const w = windows(); return w && w.share !== null ? sayPriced(list[i], w, R.from) : told.head; };
    const seg = list.length > 1 ? UI.segmented("Expiry", list.slice(0, 8).map((e) => ({ label: F.day(e.expiry), title: many(e.sessions, "session") })), (k) => { i = k; KEPT.set(key, list[k].expiry); figs(); f.rest(headline()); }, i) : null;
    const top = h("div", { class: "dy-top" }), pic = h("div", { class: "lx-plot dy-pic" }), sizes = h("table", null), row = h("div", { class: "dy-three" }), out = h("section", { class: "ls-p dy-what" }), state = h("section", { class: "ls-p dy-state" }), wh = h("header", { class: "ls-ph" }), wpic = h("div", { class: "lx-plot dy-wpic" }), win = h("section", { class: "dy-win", hidden: "" }, h("div", { class: "ls-p dy-win-in" }, wh, wpic)), sub = h("span", null, told.lines.join(" "));
    const reading = (n, long, short, rest) => {
      const on = long !== null && NARROW.matches;
      f.say(NARROW.matches ? null : long);
      if (!on && !n.classList.contains("is-read")) return;
      if (on && !n.classList.contains("is-read")) n.style.minHeight = n.getBoundingClientRect().height + "px";
      if (!on) n.style.minHeight = "";
      n.classList.toggle("is-read", on);
      n.replaceChildren(...(on ? [short] : rest));
    };
    const f = K.frame(m, { title, say: headline(), tools: seg, body: q.year ? [h("div", { class: "ls-c dy-l" }, h("section", { class: "ls-p dy-fill" }, h("header", { class: "ls-ph" }, h("h3", null, told.head.replace(/\.$/, "")), sub), pic, h("div", { class: "visually-hidden" }, sizes), h("p", { class: "ls-key dy-keys" }, key3())), row), h("div", { class: "ls-c dy-r" }, top, win, out, state)]
      : [h("div", { class: "ls-c dy-l is-bare" }, top, win, h("p", { class: "ls-none" }, [told.head].concat(told.lines).join(" ")))] });

    function key3() {
      return [q.cases.length ? h("span", { class: "dy-k is-near" }, h("i", null), q.cases.length + " nearest, brighter when nearer") : null, h("span", { class: "dy-k is-year" }, h("i", null), "all " + q.eligible + " since " + F.day(q.from)), list.length ? h("span", { class: "dy-k is-jaw" }, h("i", null), "priced move, lit beyond") : null, sessionsShown(q).some((c) => !c.counted) ? h("span", { class: "dy-k is-far" }, h("i", null), "near, not counted") : null, sessionsShown(q).some((c) => c.report) ? h("span", { class: "dy-k is-rep" }, h("i", null), "a report fell inside") : null];
    }

    function figs() {
      const w = windows(), e = i < 0 ? null : list[i];
      win.hidden = !e || !w || w.share === null;
      if (win.hidden) { top.replaceChildren(h("p", { class: "ls-none" }, e ? "Fewer closes than this expiry has sessions." : "No fitted expiry on this card, so nothing is priced against its year.")); return; }
      const soon = R.next !== null && R.next <= e.sessions, all = windowsAt(R, e);
      const note = h("span", null, "lit beyond \u00b1" + F.pct(e.sd, 1), w.held ? ", " : null, w.held ? h("i", { class: "dy-rep", "aria-hidden": "true" }) : null, w.held ? "a report inside" : null), rest = [...note.childNodes], even = sameOdds(all, e.hold);
      wh.replaceChildren(h("h3", null, "Every " + e.sessions + "-session window"), note);
      stage(wpic, (el, W, H) => drawYear(el, W, H, all, e.sd, { label: "Every " + e.sessions + "-session move of the year against \u00b1" + F.pct(e.sd, 1) + ": " + w.inside + " of " + w.windows + " inside", tell: (v) => reading(note, v ? window1(v, e.sd, F) : null, v ? brief1(v, F) : null, rest) }));
      top.replaceChildren(h("div", { class: "ls-figs" },
        h("div", null, h("span", null, "Windows inside"), h("b", null, w.inside + " of " + w.windows), h("i", null, F.int(w.separate) + " separate at most")),
        h("div", null, h("span", null, "The year, same odds"), h("b", null, even === null ? DASH : "\u00b1" + F.pct(even, 1)), h("i", null, F.pct(e.hold, 0) + " inside, as priced")),
        h("div", null, h("span", null, "With a report"), h("b", null, w.held ? w.heldInside + " of " + w.held : DASH), h("i", soon ? { class: "dy-soon" } : null, soon ? "one before " + F.day(e.expiry) : w.held ? "stayed inside" : "none in the year"))));
    }

    function table() {
      if (q.status !== "ok") { out.replaceChildren(); return; }
      const g = finding(q, tonight, F);
      out.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "Against an ordinary session"), h("span", null, "how often the nearest did better")),
        h("table", { class: "ls-tb dy-out" }, h("caption", { class: "visually-hidden" }, "How often the nearest sessions beat an ordinary one, and how often chance does"),
          h("thead", null, h("tr", null, [["Sessions on"], ["Did better", "Half is no better and no worse. The grey band is what chance alone fills."], ["Chance alone", "Where nineteen in twenty orders of the same year fall"], ["Separate cases", "What they are worth once shared sessions are counted once"]].map(([t, d]) => h("th", { scope: "col", title: d || null }, t)))),
          h("tbody", null, HORIZONS.map((n, j) => {
            const [a, b] = q.band[j], on = Boolean(g && g.named && g.horizon === n);
            return h("tr", null, h("th", { scope: "row" }, "+" + n),
              h("td", null, h("span", { class: "dy-track", "aria-hidden": "true" }, h("i", { class: "dy-chance", style: { "--a": String(Math.max(0, a)), "--b": String(Math.min(1, b)) } }), h("i", { class: "dy-at", "data-tone": on ? (g.up ? "up" : "down") : null, style: { "--a": String(q.beat[j]) } })), h("b", { "data-tone": on ? (g.up ? "up" : "down") : null }, F.pct(q.beat[j], 0))),
              h("td", { class: "ls-dim" }, F.pct(Math.max(0, a), 0) + " to " + F.pct(Math.min(1, b), 0)), h("td", { class: "ls-dim" }, F.px(q.worth[j], 1)));
          }))),
        h("p", { class: "dy-find", "data-named": g.named ? "1" : null }, h("b", null, g.head), [g.p, g.count].filter(Boolean).map((t) => " " + t).join("")));
    }

    function twin() {
      const pct = (v) => F.pct(Math.expm1(v * q.typical), 1, true);
      sizes.replaceChildren(h("caption", null, "What followed, at the typical day of " + F.day(q.today.day)), h("thead", null, h("tr", null, ["Sessions on", "Middle of the nearest", "Middle of every session", "Options, one standard deviation"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", null, HORIZONS.map((n, j) => { const im = impliedAt(list, n); return h("tr", null, h("th", { scope: "row" }, "+" + n), h("td", null, q.middle ? pct(q.middle[n]) : DASH), h("td", null, pct(q.usual[j])), h("td", null, im === null ? DASH : "\u00b1" + F.pct(im, 1))); })));
    }

    function three() {
      const near = (q.near || []).slice(0, NEAR), shown = sessionsShown(q);
      row.replaceChildren(...near.map((c) => {
        const k = shown.findIndex((d) => d.day === c.day), b = h("button", { type: "button", class: "dy-near", "aria-pressed": String(api.sel === k), "data-counted": c.counted ? "1" : "0" }, h("b", null, F.day(c.day), c.report ? h("em", { title: "The sessions after it cross the " + F.day(c.report.said) + " report" }, "report " + F.day(c.report.said)) : null), h("span", null, aside(c, F)), h("i", null, figure("r1", c, R.input, F) + " that day"));
        b.addEventListener("click", () => api.pick(api.sel === k ? null : k));
        b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") api.set(k); });
        b.addEventListener("pointerleave", () => api.set(null));
        return b;
      }));
    }

    function known() {
      if (!q.today) { state.replaceChildren(); return; }
      const shown = sessionsShown(q), k = api.hover !== null ? api.hover : api.sel !== null ? api.sel : shown.findIndex((c) => c.day === (q.near && q.near[0] ? q.near[0].day : "")), c = k >= 0 ? shown[k] : null, now = { ...q.today, typical: q.typical }, bare = lack(q, x.hist, F);
      state.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "The two days compared"), h("span", null, "known at each close")),
        h("table", { class: "ls-tb" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, "Measure"), h("td", null), h("th", { scope: "col" }, F.day(q.today.day)), h("th", { scope: "col" }, c ? F.day(c.day) : ""))),
          h("tbody", null, MEASURES.filter((M) => !(bare && FLOWS.includes(M[0]))).map(([id, label]) => {
            const j = ORDER.indexOf(id), z = q.today.scaled[j], w = c ? c.scaled[j] : null;
            return h("tr", { title: q.left.includes(id) ? "Left out: on record for too few sessions." : null }, h("th", { scope: "row" }, label), h("td", null, h("span", { class: "dy-track is-state", "aria-hidden": "true" }, fin(w) ? h("i", { class: "dy-then", style: { "--a": String(place(w)) } }) : null, fin(z) ? h("i", { class: "dy-at", style: { "--a": String(place(z)) } }) : null)),
              h("td", null, figure(id, now, R.input, F) || DASH), h("td", { class: "ls-dim" }, (c && figure(id, c, R.input, F)) || DASH));
          }))),
        ...(bare ? [h("p", { class: "ls-key" }, bare.text, bare.again ? h("button", { type: "button", class: "ui-more", onclick: again }, "Retry") : null)] : []));
    }

    function again() {
      getJSON("/api/flows/hist?t=" + encodeURIComponent(ticker)).then((body) => { if (VIEWS.get(m) === api) sheet(m, { ...x, hist: body && body.dd ? body : { status: "absent" } }, K); }, () => UI.announce("The history could not be read."));
    }

    api.set = (k) => { if (k === api.hover) return; api.hover = k; api.show(); };
    api.pick = (k) => { api.sel = k; api.hover = null; api.show(); };
    api.show = () => { api.light(); known(); const k = api.hover !== null ? api.hover : api.sel, shown = sessionsShown(q); reading(sub, k === null ? null : spoken(shown[k], F), k === null ? null : brief(shown[k], F), [told.lines.join(" ")]); [...row.children].forEach((b, n) => b.setAttribute("aria-pressed", String(api.sel !== null && shown[api.sel].day === q.near[n].day))); };
    figs();
    if (q.year) {
      twin();
      api.label = "What followed the " + q.cases.length + " nearest sessions and every session of the year, one, five and ten sessions on";
      table(); three(); known();
      stage(pic, (el, W, H) => draw(el, W, H, R, api));
      tonightOf(ticker).then((d) => { if (VIEWS.get(m) !== api) return; tonight = d; table(); });
    }
    return true;
  }

  function card(x) {
    const R = readOf(x), i = R ? opening(R.priced) : -1, e = i < 0 ? null : R.priced[i], w = e ? inside(R, e) : null;
    if (!w || w.share === null) return null;
    const n = many(e.sessions, "session");
    const all = windowsAt(R, e), even = sameOdds(all, e.hold), draw = (el) => stage(el, (host, W, H) => drawYear(host, W, H, all, e.sd, { card: true, label: "Every " + e.sessions + "-session move of the year against \u00b1" + F.pct(e.sd, 1) + ": " + w.inside + " of " + w.windows + " inside" }));
    return { draw, sub: "the year against " + F.day(e.expiry), fig: F.pct(w.share, 0), unit: "of " + e.sessions + "-session windows inside", cells: [["Priced", "\u00b1" + F.pct(e.sd, 1)], ["The year", even === null ? DASH : "\u00b1" + F.pct(even, 1)], ["On a report", w.held ? w.heldInside + " of " + w.held : DASH]], foot: "Options price \u00b1" + F.pct(e.sd, 1) + " over " + n + "; " + w.inside + " of " + w.windows + " windows stayed inside" };
  }

  const info = () => ({ title: "Days like this", lead: "The sessions most like the last one this past year, and what followed.", sections: [
    { title: "What counts as alike", lines: ["Eight measures, each known at that session\u2019s own close.", "Moves are in typical days: 1.48 times the middle distance from the middle day.", "Distance allows for measures that rise and fall together.", "At most 12 count, at least six sessions apart, none far off."] },
    { title: "Priced against the year", lines: ["The priced move is half the gap between the smile\u2019s 16th and 84th percentiles.", "The same odds: the year\u2019s move that held as often as that smile prices.", "A window is the same number of sessions, close to close."] },
    { title: "How it is judged", lines: ["Every session\u2019s next 1, 5 and 10 are ranked together.", "The year is cut into 30-session blocks and laid out in every order.", "A name is called different only when all names are read together.", "A true drift of 0.6 typical days daily is found once in six.", "One of 1.4 is found four times in ten.", "Read with a whole night\u2019s names, almost never.", "False finds lean against the last month\u2019s trend."] },
    { title: "What it leaves out", lines: ["News and reports, unless a window says it held one.", "It describes the past year and says nothing of the next session."] }] });

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { daysLike: Object.freeze({ ready: styled, sheet, card, info, readOf, of: (m) => VIEWS.get(m) || null, halves, finding, verdict, impliedAt }) }));
})();
