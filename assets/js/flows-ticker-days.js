(() => {
  "use strict";

  const HORIZONS = Object.freeze([1, 5, 10]), GRID = 56, NEAR = 3, WANT = 5, LEAST = 3;
  const GEO = Object.freeze({ TOP: 34, BOTTOM: 10, LEFT: 44, RIGHT: 6, DOT: 3.4 });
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
    let best = null;
    q.today.scaled.forEach((v, j) => { if (fin(v) && (best === null || Math.abs(v) > Math.abs(q.today.scaled[best]))) best = j; });
    return best === null ? null : MEASURES.find((m) => m[0] === ORDER[best]);
  }

  function verdict(q, F) {
    if (q.status === "thin") return { head: "Too few sessions to compare.", lines: [q.eligible + " of the 100 needed have ten sessions after them."] };
    if (q.status === "unread" || !q.today) return { head: "This session cannot be compared.", lines: ["Its last 63 sessions hold a gap or a split."] };
    const day = F.day(q.today.day);
    if (q.status === "none") { const m = furthest(q); return { head: "No session since " + F.day(q.from) + " is close enough.", lines: [m ? "What sets " + day + " apart: " + m[2] + "." : null].filter(Boolean) }; }
    return { head: "The " + many(q.cases.length, "nearest session") + " since " + F.day(q.from) + ".", lines: ["They count as " + many(Math.floor(Math.min(...q.worth) + 1e-9), "separate case") + "."] };
  }

  function finding(q, tonight, F) {
    if (q.status !== "ok") return null;
    const mine = tonight && Array.isArray(tonight.mine) ? tonight.mine : null, count = !tonight ? null : tonight.named === 0 ? "None of tonight\u2019s " + tonight.read + " names carries one." : tonight.named + " of tonight\u2019s " + tonight.read + " names carr" + (tonight.named === 1 ? "ies" : "y") + " one" + (mine ? ", this one among them." : ".");
    if (mine) return { named: true, up: mine[1] === 1, horizon: mine[0], head: (mine[0] === 1 ? "The session" : "The " + mine[0] + " sessions") + " after ran " + (mine[1] === 1 ? "stronger" : "weaker") + " than an ordinary one.", count, p: "Chance alone does this " + F.pct(mine[2], 2) + " of the time." };
    if (q.finding && tonight) return { named: false, head: "Not once " + tonight.read + " names are read together.", count, p: "By itself it would be: " + F.pct(q.p, 1) + " by chance." };
    return { named: false, head: "No difference this year can show.", count, p: null };
  }

  function density(values, lo, hi, n = GRID) {
    const v = values.slice().sort((a, b) => a - b), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)), at = (q) => v[Math.min(v.length - 1, Math.floor(q * v.length))];
    const iqr = (at(0.75) - at(0.25)) / 1.349, h = 0.9 * Math.min(sd, iqr > 0 ? iqr : sd) * v.length ** -0.2 || 0.1, out = [];
    for (let i = 0; i <= n; i++) { const x = lo + (hi - lo) * i / n; let d = 0; for (const q of v) d += Math.exp(-0.5 * ((x - q) / h) ** 2); out.push([x, d / (v.length * h * Math.sqrt(2 * Math.PI))]); }
    return out;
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
    const x0 = GEO.LEFT, x1 = width - GEO.RIGHT, y0 = GEO.TOP, y1 = height - GEO.BOTTOM, wide = (x1 - x0) / HORIZONS.length, half = Math.min(wide * 0.42, 150);
    const jaws = HORIZONS.map((n) => impliedAt(implied, n)), all = [...years.flat(), ...near.flat(), ...jaws.flatMap((v) => (v === null ? [] : [v, -v]))], pad = (Math.max(...all) - Math.min(...all)) * 0.03, lo = Math.min(...all) - pad, hi = Math.max(...all) + pad;
    const y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0), step = niceStep((hi - lo) / Math.max(3, Math.floor((y1 - y0) / 46))), ticks = [];
    for (let k = Math.ceil(lo / step); k <= Math.floor(hi / step); k++) ticks.push(k === 0 ? 0 : k * step);
    const cols = HORIZONS.map((n, j) => {
      const x = x0 + (j + 0.5) * wide, own = years[j], a = Math.min(...own), b = Math.max(...own), d = density(own, a, b), top = Math.max(...d.map((p) => p[1])), sorted = own.slice().sort((p, r) => p - r), m = sorted.length;
      return {
        n, x, half, implied: jaws[j], year: d.map(([v, w]) => [x + (w / top) * half, y(v)]), usual: m % 2 ? sorted[m >> 1] : (sorted[(m >> 1) - 1] + sorted[m >> 1]) / 2, middle: q.middle ? move(q.middle[n]) : null,
        dots: swarm(near.map((v, i) => ({ y: y(v[j]), v: v[j], k: i, counted: shown[i].counted })), GEO.DOT).map((p) => ({ ...p, x: x - 8 - p.off })),
      };
    });
    return { width, height, x0, x1, y0, y1, lo, hi, step, y, ticks, cols, shown };
  }

  const place = (z) => clamp(0.5 + z / 8, 0, 1);
  const spoken = (c, F) => F.day(c.day) + ": " + c.change.map((v, j) => F.pct(v, 1, true) + " after " + many(HORIZONS[j], "session").replace(/^1 session$/, "one session")).join(", ").replace(/, ([^,]*)$/, " and $1") + ".";
  const aside = (c, F) => F.px(c.far, 2) + " of an ordinary distance" + (c.counted ? "" : ", too far to count");

  function lack(q, hist, F) {
    const gone = FLOWS.filter((m) => (q.left || []).includes(m));
    if (gone.length < FLOWS.length) return null;
    if (hist && hist.failed) return { text: "Its options history could not be read, so prices alone are compared.", again: true };
    if (hist && hist.off) return { text: "Its options history ends " + F.day(hist.off) + ", so prices alone are compared.", again: false };
    return { text: "No options history is on record, so prices alone are compared.", again: false };
  }

  if (typeof document === "undefined") {
    globalThis.__DaysTest = Object.freeze({ GEO, MEASURES, ORDER, HORIZONS, figure, impliedAt, opening, verdict, finding, density, swarm, halves, furthest, place, spoken, aside, lack, niceStep, sessionsShown });
    return;
  }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.daysLike) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, fade, nextId, hue, toneOf, f1 } = L;
  const VIEWS = new WeakMap(), KEPT = new Map();
  const holder = document.querySelector('i[data-defer="days"][data-css]'), href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: done, onerror: done }));
  });
  const getJSON = (path) => fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => { if (!r.ok) throw new Error("status " + r.status); return r.json(); });
  const tonightOf = (t) => UI.defer("why").then(() => window.FlowsUI.tickerWhy.relations(t)).then((b) => (b && b.days) || null, () => null);

  function readOf(x) {
    const Q = window.FlowsQuant && window.FlowsQuant.analogue;
    if (!Q || !x.card) return null;
    const input = Q.sessionsOf(x.card, x.hist && !x.hist.failed ? x.hist : null), world = window.FlowsUI.luxSheets && window.FlowsUI.luxSheets.model.world, FQ = window.FlowsQuant;
    const priced = !world || !x.eng ? [] : (x.eng.expiries || []).map((e) => { const w = world(x.eng, e, FQ); return w && fin(w.sdQ) && e.sessions >= LEAST ? { expiry: e.expiry, sessions: e.sessions, sd: w.sdQ } : null; }).filter(Boolean);
    const E = x.cardX && x.cardX.earnings, reports = Q.reactionDays(input.days, E && E.events), next = E && E.next && fin(E.next.sessions) ? E.next.sessions : null;
    return { Q, input, q: Q.analogue(input), priced, reports, next };
  }

  const inside = (R, e) => R.Q.windowsInside({ ...R.input, reports: R.reports }, { sessions: e.sessions, move: e.sd });
  const sayPriced = (e, w) => "Options price \u00b1" + F.pct(e.sd, 1) + " to " + F.day(e.expiry) + ". The year stayed inside " + F.pct(w.share, 0) + " of the time.";

  function draw(el, W, H, R, api) {
    const q = R.q, G = api.geo = halves(q, R.priced, { width: W, height: H }), svg = svgIn(el, W, H, api.label);
    const txt = (x, y, t, cls, anchor) => s("text", { class: cls || "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || "start", text: t }, svg);
    s("path", { class: "lx-hair", d: G.ticks.filter((v) => v !== 0).map((v) => "M" + G.x0 + " " + (Math.round(G.y(v)) + 0.5) + "H" + G.x1).join("") }, svg);
    s("path", { class: "lx-rule-l", d: "M" + G.x0 + " " + (Math.round(G.y(0)) + 0.5) + "H" + G.x1 }, svg);
    for (const v of G.ticks) txt(G.x0 - 8, G.y(v) + 4, F.pct(v, G.step < 0.01 ? 1 : 0, v !== 0), v === 0 ? "lx-tx-2" : "lx-tx-3", "end");
    const grey = fade(svg, "white", 0.2, 0.07, nextId("d"));
    for (const c of G.cols) {
      const first = c.year[0], end = c.year[c.year.length - 1];
      s("path", { class: "dy-year", d: smooth(c.year) + "L" + f1(c.x) + " " + f1(end[1]) + "L" + f1(c.x) + " " + f1(first[1]) + "Z", fill: grey }, svg);
      s("path", { class: "dy-axis", d: "M" + f1(c.x) + " " + f1(G.y0 - 6) + "V" + G.y1 }, svg);
      txt(c.x, 13, "+" + many(c.n, "session"), "lx-tx-1", "middle");
      if (c.implied !== null) {
        const a = G.y(c.implied), b = G.y(-c.implied), x = c.x + c.half + 8;
        s("path", { class: "dy-jaw", d: "M" + f1(x - 6) + " " + f1(a) + "h6V" + f1(b) + "h-6" }, svg);
      }
      s("path", { class: "dy-usual", d: "M" + f1(c.x) + " " + f1(G.y(c.usual)) + "h" + f1(c.half * 0.92) }, svg);
      if (c.middle !== null) beam(svg, "M" + f1(c.x - c.half * 0.92) + " " + f1(G.y(c.middle)) + "H" + f1(c.x), { w: 1.8, k: 0.8, cap: "butt" });
    }
    const dots = s("g", { class: "dy-dots" }, svg), light = s("g", { class: "dy-lit", "aria-hidden": "true" }, svg);
    for (const c of G.cols) for (const p of c.dots) s("circle", { class: "dy-dot", "data-counted": p.counted ? "1" : "0", "data-k": p.k, cx: f1(p.x), cy: f1(p.y), r: GEO.DOT - 0.4 }, dots);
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

  function sheet(m, x, K) {
    const ticker = x.card.ticker, R = readOf(x), prev = VIEWS.get(m), title = "Days like this";
    if (!R) return false;
    if (x.hist && x.hist.loading) { K.frame(m, { title, say: "Reading this name\u2019s year of sessions.", tools: null, body: [] }); return true; }
    const q = R.q, api = { read: R, sel: prev && prev.ticker === ticker ? prev.sel : null, hover: null, geo: null, light: () => {}, ticker, label: "" };
    VIEWS.set(m, api);
    const told = verdict(q, F), key = "days:" + ticker, list = R.priced, keep = list.findIndex((e) => e.expiry === KEPT.get(key));
    let i = keep >= 0 ? keep : opening(list), tonight = null;
    const windows = () => (i < 0 ? null : inside(R, list[i])), headline = () => { const w = windows(); return w && w.share !== null ? sayPriced(list[i], w) : told.head; };
    const seg = list.length > 1 ? UI.segmented("Expiry", list.slice(0, 8).map((e) => ({ label: F.day(e.expiry), title: many(e.sessions, "session") })), (k) => { i = k; KEPT.set(key, list[k].expiry); figs(); f.say(null); }, i) : null;
    const top = h("div", { class: "dy-top" }), pic = h("div", { class: "lx-plot dy-pic" }), row = h("div", { class: "dy-three" }), out = h("section", { class: "ls-p" }), state = h("section", { class: "ls-p dy-state" });
    const f = K.frame(m, { title, say: headline(), tools: seg, body: q.year ? [h("div", { class: "ls-c dy-l" }, h("section", { class: "ls-p dy-fill" }, h("header", { class: "ls-ph" }, h("h3", null, told.head.replace(/\.$/, "")), h("span", null, told.lines.join(" "))), pic, h("p", { class: "ls-key dy-keys" }, key3())), row), h("div", { class: "ls-c dy-r" }, top, out, state)]
      : [h("div", { class: "ls-c dy-l" }, top, h("p", { class: "ls-none" }, [told.head].concat(told.lines).join(" ")))] });

    function key3() {
      return [q.cases.length ? h("span", { class: "dy-k is-near" }, h("i", null), many(q.cases.length, "nearest session")) : null, h("span", { class: "dy-k is-year" }, h("i", null), "all " + q.eligible + " since " + F.day(q.from)), list.length ? h("span", { class: "dy-k is-jaw" }, h("i", null), "options, one standard deviation") : null, (q.near || []).some((c) => !c.counted) ? h("span", { class: "dy-k is-far" }, h("i", null), "too far to count") : null];
    }

    function figs() {
      const w = windows(), e = i < 0 ? null : list[i];
      if (!e || !w || w.share === null) { top.replaceChildren(h("p", { class: "ls-none" }, e ? "Fewer closes than this expiry has sessions." : "No fitted expiry on this card, so nothing is priced against its year.")); return; }
      const soon = R.next !== null && R.next <= e.sessions;
      top.replaceChildren(h("div", { class: "ls-figs" },
        h("div", null, h("span", null, "Options price"), h("b", { "data-tone": "ice" }, "\u00b1" + F.pct(e.sd, 1)), h("i", null, "to " + F.day(e.expiry) + ", " + many(e.sessions, "session"))),
        h("div", null, h("span", null, "The year stayed inside"), h("b", null, F.pct(w.share, 0)), h("i", null, w.inside + " of " + w.windows + " windows")),
        h("div", null, h("span", null, "Separate windows"), h("b", null, String(w.separate)), h("i", null, "the others overlap them"))),
      h("p", { class: "ls-key" }, soon ? h("b", { class: "dy-soon" }, "A report falls before " + F.day(e.expiry) + ". ") : null, "One standard deviation should hold about 68%. ", w.held ? many(w.held, "window") + " held a report; " + w.heldInside + " of them stayed inside." : "No window of the year held a report."));
    }

    function table() {
      if (q.status !== "ok") { out.replaceChildren(); return; }
      const g = finding(q, tonight, F), pct = (v) => F.pct(Math.expm1(v * q.typical), 1, true);
      out.replaceChildren(h("header", { class: "ls-ph" }, h("h3", null, "What followed"), h("span", null, "at today\u2019s typical day, " + F.pct(Math.expm1(q.typical), 1))),
        h("table", { class: "ls-tb dy-out" }, h("caption", { class: "visually-hidden" }, "What followed the nearest sessions, against every session"),
          h("thead", null, h("tr", null, [["Sessions"], ["Beat an ordinary session", "Half is no better and no worse. The grey band is what chance alone fills."], ["Nearest", "The middle of the nearest sessions"], ["Every", "The middle of every session"], ["Options", "One standard deviation"]].map(([t, d]) => h("th", { scope: "col", title: d || null }, t)))),
          h("tbody", null, HORIZONS.map((n, j) => {
            const [a, b] = q.band[j], on = Boolean(g && g.named && g.horizon === n), im = impliedAt(list, n);
            return h("tr", { title: "Worth " + F.px(q.worth[j], 1) + " separate cases. Chance alone stays between " + F.pct(a, 0) + " and " + F.pct(b, 0) + "." }, h("th", { scope: "row" }, "+" + n),
              h("td", null, h("span", { class: "dy-track", "aria-hidden": "true" }, h("i", { class: "dy-chance", style: { "--a": String(Math.max(0, a)), "--b": String(Math.min(1, b)) } }), h("i", { class: "dy-at", "data-tone": on ? (g.up ? "up" : "down") : null, style: { "--a": String(q.beat[j]) } })), h("b", { "data-tone": on ? (g.up ? "up" : "down") : null }, F.pct(q.beat[j], 0))),
              h("td", null, pct(q.middle[n])), h("td", { class: "ls-dim" }, pct(q.usual[j])), h("td", { class: "ls-ice" }, im === null ? DASH : "\u00b1" + F.pct(im, 1)));
          }))),
        h("p", { class: "dy-find", "data-named": g.named ? "1" : null }, h("b", null, g.head), [g.p, g.count].filter(Boolean).map((t) => " " + t).join("")));
    }

    function three() {
      const near = (q.near || []).slice(0, NEAR), shown = sessionsShown(q);
      row.replaceChildren(...near.map((c) => {
        const k = shown.findIndex((d) => d.day === c.day), b = h("button", { type: "button", class: "dy-near", "aria-pressed": String(api.sel === k), "data-counted": c.counted ? "1" : "0" }, h("b", null, F.day(c.day)), h("span", null, aside(c, F)), h("i", null, figure("r1", c, R.input, F) + " that day"));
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
        ...(bare ? [h("p", { class: "ls-key" }, bare.text, bare.again ? h("button", { type: "button", class: "ui-btn", onclick: again }, "Retry") : null)] : []));
    }

    function again() {
      getJSON("/api/flows/hist?t=" + encodeURIComponent(ticker)).then((body) => { if (VIEWS.get(m) === api) sheet(m, { ...x, hist: body && body.dd ? body : { status: "absent" } }, K); }, () => UI.announce("The history could not be read."));
    }

    api.set = (k) => { if (k === api.hover) return; api.hover = k; api.show(); };
    api.pick = (k) => { api.sel = k; api.hover = null; api.show(); };
    api.show = () => { api.light(); known(); const k = api.hover !== null ? api.hover : api.sel, shown = sessionsShown(q); f.say(k === null ? null : spoken(shown[k], F)); [...row.children].forEach((b, n) => b.setAttribute("aria-pressed", String(api.sel !== null && shown[api.sel].day === q.near[n].day))); };
    figs();
    if (q.year) {
      api.label = "What followed the " + q.cases.length + " nearest sessions and every session of the year, one, five and ten sessions on";
      table(); three(); known();
      stage(pic, (el, W, H) => draw(el, W, H, R, api));
      tonightOf(ticker).then((d) => { if (VIEWS.get(m) !== api) return; tonight = d; table(); });
    }
    return true;
  }

  const info = () => ({ title: "Days like this", lead: "The sessions of the past year most like the last one, and what followed them.", sections: [
    { title: "What counts as alike", lines: ["Eight measures, each known at that session\u2019s own close.", "Moves are in typical days: 1.48 times the middle distance from the middle day.", "Distance allows for measures that rise and fall together.", "At most 12 count, at least six sessions apart, none far off."] },
    { title: "How it is judged", lines: ["Every session\u2019s next 1, 5 and 10 are ranked together.", "The year is cut in five and laid out in every order.", "A name is called different only when all names are read together.", "What it can miss is large: in invented years, a drift of 0.6 typical days a day was found in one name of six, one of 1.4 in four of ten.", "False finds lean against the last month\u2019s trend."] },
    { title: "What it leaves out", lines: ["News and reports, unless a window says it held one.", "It describes the past year and says nothing of the next session."] }] });

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { daysLike: Object.freeze({ ready: styled, sheet, info, readOf, of: (m) => VIEWS.get(m) || null, halves, finding, verdict, impliedAt }) }));
})();
