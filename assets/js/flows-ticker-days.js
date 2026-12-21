(() => {
  "use strict";

  const SPAN = 10;
  const HORIZONS = Object.freeze([1, 5, 10]);
  const GEO = Object.freeze({ TOP: 18, BOTTOM: 22, LEFT: 34, RIGHT: 46, LINE: 44, FOOT: 14, STEM: 4 });
  const MEASURES = Object.freeze([
    ["r1", "1-session move", "its last session", "Compared in typical days."],
    ["r5", "5-session move", "its last 5 sessions", "Compared in typical days."],
    ["r21", "21-session move", "its last 21 sessions", "Compared in typical days."],
    ["high", "From its high", "its distance from the high", "From the 63-session high, compared in typical days."],
    ["vol", "Volatility", "its volatility", "The last 21 sessions, annualised, compared with the typical day."],
    ["gamma", "Dealer gamma rank", "dealer gamma", "The share of its year at or below it, on the feed's convention."],
    ["premium", "Net premium", "net premium", "Calls less puts, compared with the year's usual size."],
    ["putcall", "Put to call", "put to call volume", "Volume, compared in deviations from the year's middle."],
    ["interest", "Open interest change", "the change in open interest", "On the session, compared in deviations from the year's middle."],
  ].map(Object.freeze));
  const ORDER = Object.freeze(["r1", "r5", "r21", "vol", "high", "gamma", "premium", "putcall", "interest"]);

  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const many = (n, word) => n + " " + word + (n === 1 ? "" : "s");

  function unpacked(series, n) {
    if (!series || !Array.isArray(series.x) || series.x.length !== n) return null;
    const k = fin(series.s) ? series.s : 0, f = k >= 0 ? 10 ** k : 1 / 10 ** -k;
    return series.x.map((v) => (fin(v) ? v * f : null));
  }

  function inputOf(card, hist) {
    const context = card && card.panels && card.panels.context, rows = context && Array.isArray(context.candles) ? context.candles.filter((k) => Array.isArray(k) && isDay(k[0]) && fin(k[4])) : [];
    const out = { days: rows.map((k) => k[0]), closes: rows.map((k) => k[4]), breaks: (context && Array.isArray(context.breaks) ? context.breaks : []).map((b) => b && b.date).filter(isDay), hist: null };
    if (!hist || !isDay(hist.d0) || !Array.isArray(hist.dd)) return out;
    const t0 = Date.parse(hist.d0 + "T00:00:00Z"), n = hist.dd.length, V = hist.volume || {}, G = hist.gex || {};
    out.hist = { days: hist.dd.map((d) => new Date(t0 + d * 864e5).toISOString().slice(0, 10)), g: unpacked(G.g, n), np: unpacked(V.np, n), pc: unpacked(V.pc, n), oi: unpacked(V.oi, n) };
    return out;
  }

  function figure(id, c, input, F) {
    const v = c.state[ORDER.indexOf(id)], H = input.hist, i = input.days.indexOf(c.day), at = (key, day) => { const k = H && H[key] ? H.days.indexOf(day) : -1; return k < 0 ? null : H[key][k]; };
    if (!fin(v)) return null;
    if (id === "vol") return F.pct(Math.exp(v) * c.typical * Math.sqrt(252), 0);
    if (id === "gamma") return F.pct(v, 0);
    if (id === "premium") return F.money(at("np", c.day), true);
    if (id === "putcall") return F.px(at("pc", c.day), 2);
    if (id === "interest") return F.pct(at("oi", c.day) / at("oi", input.days[i - 1]) - 1, 1, true);
    return F.pct(Math.expm1(v * c.typical), 1, true);
  }

  const least = (q) => Math.floor(Math.min(...q.worth) + 1e-9);

  function apart(q) {
    let best = null;
    q.today.scaled.forEach((v, j) => { if (fin(v) && (best === null || Math.abs(v) > Math.abs(q.today.scaled[best]))) best = j; });
    return best === null ? null : MEASURES.find((m) => m[0] === ORDER[best]);
  }

  function story(q, F) {
    if (q.status === "thin") return { head: "Too few sessions to compare.", lines: [q.eligible + " of the 100 needed have ten sessions after them."] };
    if (q.status === "unread" || !q.today) return { head: "This session cannot be compared.", lines: ["Its last 63 sessions hold a gap or a split."] };
    const now = F.day(q.today.day);
    if (q.status === "none") {
      const m = apart(q), near = q.cases.reduce((a, c) => (a === null || c.far < a.far ? c : a), null);
      return { head: "No close match since " + F.day(q.from) + ".", lines: [
        near ? "The nearest, " + F.day(near.day) + ", is " + F.pct(near.far, 0) + " of an ordinary distance away." : "Every session is further off than an ordinary one.",
        m ? "What sets " + now + " apart: " + m[2] + "." : null].filter(Boolean) };
    }
    const found = many(q.cases.length, "session") + " since " + F.day(q.from) + " looked like " + now + ".", worth = "They count as " + many(least(q), "separate case") + ".";
    if (!q.finding) return { head: "No different from any other day.", lines: [found, worth] };
    const n = q.finding.horizon, j = HORIZONS.indexOf(n);
    return { head: "The " + (n === 1 ? "session" : n + " sessions") + " after ran " + (q.finding.up ? "stronger" : "weaker") + " than usual.", lines: [
      found, "They did better than " + F.pct(q.beat[j], 0) + " of ordinary sessions.", worth + " Chance alone does this " + F.pct(q.p, 1) + " of the time."] };
  }

  function niceStep(raw) {
    const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
    return (m <= 1.5 ? 1 : m <= 3.2 ? 2 : m <= 7 ? 5 : 10) * p;
  }

  const tail = (path) => path.slice(path.length - 1 - 2 * SPAN);

  function layout(q, { width, height }) {
    const x0 = GEO.LEFT, x1 = width - GEO.RIGHT, y0 = GEO.TOP, y1 = height - GEO.BOTTOM, mid = (x0 + x1) / 2, step = (x1 - x0) / (2 * SPAN);
    const cases = q.cases.map((c) => tail(c.path)), now = q.today.path.slice(-1 - SPAN), fan = q.fan.map((b) => b.slice(-1 - SPAN));
    let lo = 0, hi = 0;
    for (const v of [...cases.flat(), ...now, ...fan.flat()]) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const pad = Math.max(0.5, (hi - lo) * 0.04);
    lo -= pad;
    hi += pad;
    const x = (k) => mid + k * step, y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
    let gap = niceStep((hi - lo) / Math.max(2, Math.floor((y1 - y0) / 44)));
    while (Math.floor(hi / gap) - Math.ceil(lo / gap) < 2) gap = niceStep(gap * 0.45);
    const ticks = [];
    for (let k = Math.ceil(lo / gap); k <= Math.floor(hi / gap); k++) ticks.push(k === 0 ? 0 : k * gap);
    const line = (path, from) => path.map((v, i) => [x(from + i), y(v)]);
    const ends = q.middle ? [{ id: "middle", v: q.middle[SPAN] }, { id: "usual", v: fan[2][SPAN] }].map((e) => ({ ...e, y: y(e.v) })) : [];
    if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 13) {
      const c = (ends[0].y + ends[1].y) / 2, up = ends[0].y <= ends[1].y ? 0 : 1;
      ends[up].at = c - 6.5;
      ends[1 - up].at = c + 6.5;
    }
    return {
      width, height, x0, x1, y0, y1, mid, step, lo, hi, x, y, ticks,
      bands: [[0, 4], [1, 3]].map(([a, b]) => line(fan[a], 0).concat(line(fan[b], 0).reverse())),
      usual: line(fan[2], 0), now: line(now, -SPAN), cases: cases.map((p) => line(p, -SPAN)), middle: q.middle ? line(q.middle, 0) : null,
      ends: ends.map((e) => ({ ...e, at: Math.min(y1 - 4, Math.max(y0 + 6, e.at === undefined ? e.y : e.at)) })),
    };
  }

  function timeline(q, input, width) {
    const first = input.days.indexOf(q.from), last = input.days.indexOf(q.today.day), x0 = GEO.LEFT, x1 = width - GEO.RIGHT;
    const x = (i) => x0 + ((i - first) / Math.max(1, last - first)) * (x1 - x0), base = GEO.LINE - GEO.FOOT, months = [];
    for (let i = Math.max(first, 1); i <= last; i++) if (input.days[i].slice(0, 7) !== input.days[i - 1].slice(0, 7)) months.push({ x: x(i), day: input.days[i] });
    const room = (x1 - x0) / Math.max(1, months.length), every = Math.max(1, Math.ceil(26 / room));
    return { x0, x1, base, width, x, today: x(last), months: months.filter((_, k) => k % every === 0 && months[k].x < x1 - 14), marks: q.cases.map((c) => ({ x: x(c.i), h: GEO.STEM + c.weight * (base - GEO.STEM - 4) })) };
  }

  const place = (z) => Math.min(1, Math.max(0, 0.5 + z / 8));

  if (typeof document === "undefined") {
    globalThis.__DaysTest = Object.freeze({ GEO, SPAN, MEASURES, ORDER, inputOf, figure, story, layout, timeline, apart, place, niceStep });
    return;
  }

  const UI = window.FlowsUI;
  if (!UI) return;
  const { h, s, F, DASH } = UI;
  const VIEWS = new WeakMap();
  let SERIAL = 0;
  const holder = document.querySelector('i[data-defer="days"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href) { done(false); return; }
    if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });

  const points = (list) => list.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");

  function mount(host, raw) {
    const prev = VIEWS.get(host);
    if (prev) prev.destroy();
    const S = { sel: null, hover: null, dead: false }, api = { state: S, read: null, input: null, ro: null, destroy() { S.dead = true; if (api.ro) api.ro.disconnect(); host.removeAttribute("aria-busy"); } };
    VIEWS.set(host, api);
    host.setAttribute("aria-busy", "true");
    styled.then((ok) => {
      if (S.dead || VIEWS.get(host) !== api) return;
      host.removeAttribute("aria-busy");
      host.classList.remove("is-slot");
      const say = (text) => host.replaceChildren(h("p", { class: "dy-none", role: "status" }, text));
      if (!ok) { say("This module could not load its styles. Reload the page to try again."); return; }
      const Q = window.FlowsQuant && window.FlowsQuant.analogue;
      if (!Q) { say("The session reader did not load. Reload the page to try again."); return; }
      if (raw.hist && raw.hist.loading) { say("Reading this name's year of sessions."); return; }
      api.input = inputOf(raw.card, raw.hist);
      api.read = Q.analogue(api.input);
      build(host, api);
    });
    return api;
  }

  function build(host, api) {
    const q = api.read, S = api.state, told = story(q, F), wrap = h("div", { class: "dy", "data-state": q.status, "data-finding": q.finding ? (q.finding.up ? "up" : "down") : null });
    wrap.append(h("div", { class: "dy-head" }, h("p", { class: "dy-find" }, told.head), h("p", { class: "dy-sub" }, told.lines.join(" "))));
    host.replaceChildren(wrap);
    if (!q.today) return;
    const cases = q.cases, near = cases.reduce((a, c, i) => (a < 0 || c.far < cases[a].far ? i : a), -1), nowDay = F.day(q.today.day);

    const desc = h("p", { class: "dy-desc", id: "dyDesc" + ++SERIAL });
    const svg = s("svg", { class: "dy-svg", role: "img", "aria-describedby": desc.id });
    const stage = h("div", { class: "dy-stage" }, svg);
    const strip = s("svg", { class: "dy-strip", "aria-hidden": "true" });
    const line = h("div", cases.length ? { class: "dy-line", role: "slider", tabindex: "0", "aria-label": "Sessions like " + nowDay, "aria-valuemin": "1", "aria-valuemax": String(cases.length) } : { class: "dy-line" }, strip);
    const key = (cls, text) => h("span", { class: "dy-key " + cls }, h("i", { "aria-hidden": "true" }), text);
    const hotKey = cases.length ? key("is-hot", "") : null;
    const keys = h("div", { class: "dy-keys" }, key("is-now", nowDay), hotKey, cases.length ? key("is-case", "sessions like it, brighter when nearer") : null, q.middle ? key("is-middle", "their middle") : null, key("is-usual", "middle of every session"), key("is-band", "half and 8 in 10 of every session"));

    const read = h("p", { class: "dy-read" }), now = { ...q.today, typical: q.typical }, percent = (v) => F.pct(Math.expm1(v * q.typical), 1, true);
    const then = h("th", { scope: "col", class: "dy-then" });
    const lack = q.left.length === 4 ? "Price measures only: this name has no option history on record." : null;
    const cells = MEASURES.filter((m) => !(lack && q.left.includes(m[0]))).map(([id, label, , note]) => {
      const j = ORDER.indexOf(id), z = q.today.scaled[j];
      const mark = h("i", { class: "dy-at", hidden: "" }), was = h("td", { class: "ui-tnum" });
      const row = h("tr", { title: q.left.includes(id) ? "Left out: not on record for enough sessions." : note }, h("th", { scope: "row" }, label),
        h("td", { class: "dy-gauge" }, h("span", { class: "dy-track", "aria-hidden": "true" }, fin(z) ? h("i", { class: "dy-now", style: "--p:" + place(z).toFixed(4) }) : null, mark)),
        h("td", { class: "ui-tnum dy-v" }, figure(id, now, api.input, F) || DASH), was);
      return { row, mark, was, j, id };
    });
    const state = h("table", { class: "dy-state" }, h("caption", null, "What was known at each close"),
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "Known at the close"), h("td", null), h("th", { scope: "col" }, nowDay), then)), h("tbody", null, cells.map((c) => c.row)));

    const out = q.beat ? h("table", { class: "dy-out" }, h("caption", null, "How the next sessions compared with ordinary ones"),
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "Next"), h("th", { scope: "col", colspan: "2" }, "Beat an ordinary session"), h("th", { scope: "col" }, "Middle"), h("th", { scope: "col" }, "Usual"))),
      h("tbody", null, HORIZONS.map((n, j) => {
        const [a, b] = q.band[j], off = q.beat[j] < a || q.beat[j] > b;
        return h("tr", { title: "Worth " + F.px(q.worth[j], 1) + " separate cases. Chance alone stays between " + F.pct(a, 0) + " and " + F.pct(b, 0) + "." }, h("th", { scope: "row" }, String(n)),
          h("td", { class: "ui-tnum dy-v" }, F.pct(q.beat[j], 0)),
          h("td", { class: "dy-gauge" }, h("span", { class: "dy-track is-beat", "aria-hidden": "true" }, h("i", { class: "dy-chance", style: "--p:" + Math.max(0, a).toFixed(4) + ";--q:" + Math.min(1, b).toFixed(4) }), h("i", { class: "dy-dot", "data-tone": off ? (q.beat[j] > 0.5 ? "up" : "down") : null, style: "--p:" + q.beat[j].toFixed(4) }))),
          h("td", { class: "ui-tnum" }, percent(q.middle[n])), h("td", { class: "ui-tnum" }, percent(q.usual[j])));
      }))) : null;

    const twin = cases.length ? h("details", { class: "dy-twin" }, h("summary", null, "Table"), h("div", { class: "dy-twin-in" }, h("table", { class: "dy-table" },
      h("caption", null, "Sessions like " + nowDay + " and what followed"),
      h("thead", null, h("tr", null, ["Session", "Distance", "Next 1", "Next 5", "Next 10"].map((t) => h("th", { scope: "col" }, t)))),
      h("tbody", null, cases.map((c) => h("tr", null, h("th", { scope: "row" }, F.day(c.day)), h("td", null, F.pct(c.far, 0)), c.change.map((v, j) => h("td", null, F.pct(v, 1, true) + " · " + F.signed(c.ahead[j], 1))))))))) : null;
    wrap.append(h("div", { class: "dy-main" }, h("div", { class: "dy-fig" }, stage, line, cases.length ? read : null, keys), h("div", { class: "dy-side" }, out, state, lack ? h("p", { class: "dy-note" }, lack) : null, twin)), desc);
    desc.textContent = told.head + " " + told.lines.join(" ") + (q.beat ? " " + HORIZONS.map((n, j) => "Over " + many(n, "session") + " they beat an ordinary one " + F.pct(q.beat[j], 0) + " of the time.").join(" ") : "");

    let L = null, T = null, gHot = null;
    const shown = () => (S.hover !== null ? S.hover : S.sel !== null ? S.sel : near);
    const caseSaid = (c) => F.day(c.day) + ": " + F.pct(c.far, 0) + " of an ordinary distance. The next 1, 5 and 10 sessions moved " + c.change.map((v) => F.pct(v, 1, true)).join(", ").replace(/, ([^,]*)$/, " and $1") + ".";

    function light() {
      const i = shown(), c = i >= 0 ? cases[i] : null;
      if (S.sel !== null) line.setAttribute("data-esc", "first"); else line.removeAttribute("data-esc");
      then.textContent = c ? F.day(c.day) : "";
      if (hotKey) hotKey.lastChild.textContent = c ? F.day(c.day) : "";
      for (const m of cells) {
        const z = c ? c.scaled[m.j] : null;
        m.was.textContent = c ? figure(m.id, c, api.input, F) || DASH : "";
        m.mark.hidden = !fin(z);
        if (fin(z)) m.mark.style.setProperty("--p", place(z).toFixed(4));
      }
      read.textContent = c ? caseSaid(c) : "";
      if (c) { line.setAttribute("aria-valuenow", String(i + 1)); line.setAttribute("aria-valuetext", caseSaid(c)); }
      if (!L) return;
      gHot.replaceChildren();
      if (c) {
        s("polyline", { class: "dy-hot", points: points(L.cases[i]) }, gHot);
        for (const n of HORIZONS) { const p = L.cases[i][SPAN + n]; s("circle", { class: "dy-hot-at", cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 2.6 }, gHot); }
      }
      strip.querySelectorAll(".dy-mark").forEach((n, k) => n.classList.toggle("is-hot", k === i));
    }

    function paint() {
      const w = Math.round(stage.clientWidth), ht = Math.round(stage.clientHeight);
      if (!w || !ht) return;
      L = api.layout = layout(q, { width: w, height: ht });
      svg.setAttribute("viewBox", "0 0 " + w + " " + ht);
      svg.setAttribute("width", w);
      svg.setAttribute("height", ht);
      svg.replaceChildren();
      const g = (cls) => s("g", { class: cls }, svg);
      const back = g("dy-g-back"), light0 = g("dy-g-case"), over = g("dy-g-over");
      for (const v of L.ticks) {
        s("line", { class: v === 0 ? "dy-zero" : "dy-grid", x1: L.x0, x2: L.x1, y1: L.y(v).toFixed(1), y2: L.y(v).toFixed(1) }, back);
        s("text", { class: "dy-tick", x: L.x0 - 6, y: L.y(v) + 3.5, "text-anchor": "end", text: v === 0 ? "0" : F.signed(v, Number.isInteger(v) ? 0 : 1) }, back);
      }
      L.bands.forEach((b, i) => s("polygon", { class: "dy-band", "data-band": i, points: points(b) }, back));
      for (const n of HORIZONS) {
        s("line", { class: "dy-step", x1: L.x(n).toFixed(1), x2: L.x(n).toFixed(1), y1: L.y0, y2: L.y1 }, back);
        if (n > 1 || L.step > 32) s("text", { class: "dy-tick", x: n === SPAN ? L.x1 + 30 : L.x(n), y: L.y1 + 15, "text-anchor": n === SPAN ? "end" : "middle", text: "+" + (n === SPAN ? many(n, "session") : n) }, back);
      }
      s("text", { class: "dy-tick", x: L.x0, y: L.y1 + 15, text: SPAN + " sessions before" }, back);
      s("line", { class: "dy-mid", x1: L.mid.toFixed(1), x2: L.mid.toFixed(1), y1: L.y0 - 4, y2: L.y1 }, back);
      s("text", { class: "dy-tick is-mid", x: L.mid, y: L.y1 + 15, "text-anchor": "middle", text: nowDay }, back);
      s("text", { class: "dy-tick", x: L.x0, y: 11, text: "Typical days from the close, " + F.pct(Math.expm1(q.typical), 1) + " each" }, back);
      L.cases.forEach((p, i) => {
        const near = cases[i].weight;
        s("polyline", { class: "dy-was", points: points(p.slice(0, SPAN + 1)), style: "--w:" + near.toFixed(3) }, light0);
        for (const cls of ["dy-glow", "dy-path"]) s("polyline", { class: cls, points: points(p.slice(SPAN)), style: "--w:" + near.toFixed(3) }, light0);
      });
      gHot = s("g", { class: "dy-g-hot" }, over);
      s("polyline", { class: "dy-usual", points: points(L.usual) }, over);
      if (L.middle) for (const cls of ["dy-case", "dy-middle"]) s("polyline", { class: cls, points: points(L.middle) }, over);
      s("polyline", { class: "dy-today", points: points(L.now) }, over);
      s("circle", { class: "dy-dot0", cx: L.mid.toFixed(1), cy: L.y(0).toFixed(1), r: 4 }, over);
      for (const e of L.ends) s("text", { class: "dy-end is-" + e.id, x: L.x1 + 6, y: e.at + 3.5, text: F.signed(e.v, 1) }, over);

      const lw = Math.round(line.clientWidth);
      T = api.line = timeline(q, api.input, lw);
      strip.setAttribute("viewBox", "0 0 " + lw + " " + GEO.LINE);
      strip.setAttribute("width", lw);
      strip.setAttribute("height", GEO.LINE);
      strip.replaceChildren();
      s("line", { class: "dy-base", x1: T.x0, x2: T.x1, y1: T.base, y2: T.base }, strip);
      for (const m of T.months) s("text", { class: "dy-tick", x: m.x, y: GEO.LINE - 2, text: F.day(m.day).slice(0, 3) }, strip);
      T.marks.forEach((m, i) => s("line", { class: "dy-mark", x1: m.x.toFixed(1), x2: m.x.toFixed(1), y1: T.base, y2: (T.base - m.h).toFixed(1), style: "--w:" + cases[i].weight.toFixed(3) }, strip));
      s("circle", { class: "dy-dot0", cx: T.today.toFixed(1), cy: T.base, r: 3.5 }, strip);
      light();
    }

    const set = (i) => { if (i !== S.hover) { S.hover = i; light(); } };
    const nearestMark = (e) => { const x = e.clientX - line.getBoundingClientRect().left; let best = 0; T.marks.forEach((m, i) => { if (Math.abs(m.x - x) < Math.abs(T.marks[best].x - x)) best = i; }); return best; };
    const nearestPath = (e) => {
      const box = svg.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, k = Math.max(0, Math.min(2 * SPAN, (x - L.x0) / L.step)), a = Math.floor(k), t = k - a;
      let best = null, d = 18;
      L.cases.forEach((p, i) => { const v = p[a][1] + t * ((p[a + 1] || p[a])[1] - p[a][1]); if (Math.abs(v - y) < d) { d = Math.abs(v - y); best = i; } });
      return best;
    };
    if (cases.length) {
      line.addEventListener("pointermove", (e) => { if (T) set(nearestMark(e)); });
      line.addEventListener("pointerleave", () => set(null));
      line.addEventListener("click", (e) => { if (T) { S.sel = nearestMark(e); light(); } });
      svg.addEventListener("pointermove", (e) => { if (L) set(nearestPath(e)); });
      svg.addEventListener("pointerleave", () => set(null));
      svg.addEventListener("click", (e) => { if (L) { S.sel = nearestPath(e); light(); } });
      line.addEventListener("keydown", (e) => {
        const at = S.sel === null ? near : S.sel, last = cases.length - 1;
        const to = e.key === "ArrowRight" || e.key === "ArrowUp" ? Math.min(last, at + 1) : e.key === "ArrowLeft" || e.key === "ArrowDown" ? Math.max(0, at - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
        if (e.key === "Escape" && S.sel !== null) { e.preventDefault(); e.stopPropagation(); S.sel = S.hover = null; light(); return; }
        if (to === null) return;
        e.preventDefault();
        S.hover = null;
        S.sel = to;
        light();
      });
    }
    api.select = (i) => { S.sel = i; light(); };
    api.ro = new ResizeObserver(() => paint());
    api.ro.observe(stage);
    paint();
  }

  const info = () => ({ lead: "What this name did after the sessions most like its last one.", sections: [
    { title: "What counts as alike", lines: ["Nine measures, each known at that session's own close.", "Moves are compared in typical days, the middle size of a day this past year.", "Distance allows for measures that rise and fall together.", "A case is nearer than two ordinary sessions are to each other."] },
    { title: "How it is judged", lines: ["Every session's next 1, 5 and 10 are ranked together.", "The year is shuffled in blocks 2,000 times to see what chance does.", "A difference is named only beyond the 5% line, over all three.", "About one name in twenty crosses that line by chance."] },
    { title: "What it leaves out", lines: ["News, reports, and anything before the year on record.", "It describes the past year and says nothing of the next session."] }] });

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { daysLike: Object.freeze({ ready: styled, mount, info, of: (host) => VIEWS.get(host) || null, inputOf, story, layout, timeline }) }));
})();
