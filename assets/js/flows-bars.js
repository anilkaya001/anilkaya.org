(() => {
  "use strict";

  const SIZES = Object.freeze([["5m", "5m"], ["15m", "15m"], ["1h", "1h"], ["4h", "4h"], ["1d", "1D"], ["1w", "1W"]]);
  const SECONDS = Object.freeze({ "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400, "1w": 604800 });
  const SAID = Object.freeze({ "5m": "5 minute bars", "15m": "15 minute bars", "1h": "1 hour bars", "4h": "4 hour bars", "1d": "daily bars", "1w": "weekly bars" });
  const LUX = Boolean(typeof window === "object" && window.FlowsUI && window.FlowsUI.lux);
  const GEO = Object.freeze({ AXIS: LUX ? 78 : 62, FOOT: 22, PANE: 96, PANES: 0.55, SLIM: 40, KEEP: 110, VOL: 0.18, PAD: 0.06, MIN: 20, OPEN: 130, RIGHT: 3, BODY: 0.68, THIN: 3, TICK: 64, ROW: 34, GAP: 44, ROWS: 200, BACK: 26, WEEKS: 14, SLOT: 18, WEEK: 24, NEAR: 1.9, FAR: 2.5, WIDE: 900, WAIT: 600, LOST: 8000 });
  const SESSION = 14400;
  const DAY = 86400;
  const TRT = 10800;
  const MON = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
  const DEFAULTS = "sma:20,sma:50";
  const LEVELS = Object.freeze({ call_wall: "--lvl-call", put_wall: "--lvl-put", max_pain: "--lvl-pain", gamma_flip: "--lvl-flip" });
  const PALETTE = Object.freeze(["--s-blue", "--s-orange", "--s-purple", "--s-teal", "--s-yellow", "--accent-soft", "--side-bid", "--s-gray"]);
  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const two = (n) => (n < 10 ? "0" : "") + n;

  function shown(p, ext) {
    const intraday = p.unit === "bar" && Array.isArray(p.m);
    const keep = [];
    for (let i = 0; i < p.n; i++) if (!intraday || ext || p.m[i] === 0 || p.m[i] === 3) keep.push(i);
    const col = (a) => keep.map((i) => a[i]);
    return { unit: p.unit, n: keep.length, t: col(p.t), o: col(p.o), h: col(p.h), l: col(p.l), c: col(p.c), v: col(p.vol), m: intraday ? col(p.m) : null, hidden: p.n - keep.length };
  }

  const sessionKeys = (b) => b.t.map((t, i) => (b.unit === "day" ? i : Math.floor((t - SESSION) / DAY)));

  function clampView(v, n, pad) {
    const most = n + (pad === undefined ? GEO.RIGHT : pad);
    const span = Math.min(Math.max(v.to - v.from, Math.min(GEO.MIN, most)), most);
    let from = v.from;
    if (from + span > most) from = most - span;
    if (from < 0) from = 0;
    return { from, to: from + span };
  }
  const openView = (n, span) => clampView({ from: n - (span || GEO.OPEN), to: n + GEO.RIGHT }, n);
  const openSpan = (width, unit) => Math.max(40, Math.min(GEO.OPEN, Math.floor(width / (unit === "bar" ? 5.6 : 4.6))));
  const zoomView = (v, n, factor, at, pad) => clampView({ from: at - (at - v.from) * factor, to: at + (v.to - at) * factor }, n, pad);
  const panView = (v, n, by, pad) => clampView({ from: v.from + by, to: v.to + by }, n, pad);
  function aheadView(n, slots, width, weekly) {
    const by = width >= GEO.WIDE ? GEO.FAR : GEO.NEAR;
    const back = Math.max(Math.round(by * slots), weekly ? GEO.WEEKS : GEO.BACK, Math.ceil(width / (weekly ? GEO.WEEK : GEO.SLOT)) - slots);
    return { from: n - Math.min(n, back), to: n + slots };
  }

  function layout(width, height, own, top, axis) {
    const W = Math.max(260, Math.floor(width)), H = Math.max(180, Math.floor(height));
    const body = H - GEO.FOOT;
    const fit = Math.min(own, Math.max(0, Math.floor((body - GEO.KEEP) / GEO.SLIM)));
    const each = fit > 0 ? Math.max(GEO.SLIM, Math.min(GEO.PANE, Math.floor(Math.min(body * GEO.PANES, body - GEO.KEEP) / fit))) : 0;
    const priceH = body - fit * each;
    const volH = Math.round(priceH * GEO.VOL);
    const panes = [];
    for (let k = 0; k < fit; k++) panes.push({ y0: priceH + k * each, y1: priceH + (k + 1) * each });
    return { W, H, x0: 0, x1: W - (axis || GEO.AXIS), price: { y0: top > 6 ? top : 6, y1: priceH - volH - 4 }, vol: { y0: priceH - volH, y1: priceH }, panes, dropped: own - fit, foot: { y0: body, y1: H } };
  }

  function domain(b, i0, i1, lines) {
    let lo = Infinity, hi = -Infinity;
    for (let i = i0; i < i1; i++) { if (b.l[i] < lo) lo = b.l[i]; if (b.h[i] > hi) hi = b.h[i]; }
    for (const line of lines) for (let i = i0; i < i1; i++) { const v = line[i]; if (fin(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
    if (!(hi >= lo)) return null;
    const pad = hi > lo ? (hi - lo) * GEO.PAD : Math.abs(hi) * 0.01 || 1;
    return [lo - pad, hi + pad];
  }

  function ticks(lo, hi, want) {
    const span = hi - lo;
    if (!(span > 0) || !(want >= 1)) return { step: null, dp: 0, values: [] };
    const raw = span / want, mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    const step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
    let dp = 0;
    while (dp < 6 && Math.abs(step * Math.pow(10, dp) - Math.round(step * Math.pow(10, dp))) > 1e-9) dp++;
    const values = [];
    for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k++) values.push(k * step);
    return { step, dp, values };
  }

  function ranks(b, weekly) {
    const out = new Array(b.n);
    const week = (k) => Math.floor((k + 3) / 7);
    let p = null;
    for (let i = 0; i < b.n; i++) {
      const at = b.unit === "day" ? b.t[i] : b.t[i] - SESSION;
      const d = new Date(at * 1000);
      const a = { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), k: Math.floor(at / DAY) };
      let r, label;
      if (b.unit === "bar" && (!p || a.k !== p.k)) { r = p && a.y !== p.y ? 0 : p && a.m !== p.m ? 1 : 2; label = MON[a.m] + " " + a.d; }
      else if (p && a.y !== p.y) { r = 0; label = String(a.y); }
      else if (p && a.m !== p.m) { r = 1; label = MON[a.m]; }
      else if (b.unit === "bar") {
        const min = Math.floor(((((b.t[i] + TRT) % DAY) + DAY) % DAY) / 60);
        r = min % 180 === 0 ? 3 : min % 60 === 0 ? 4 : 5;
        label = r < 5 ? two(Math.floor(min / 60)) + ":00" : "";
      } else { r = !p || weekly || week(a.k) !== week(p.k) ? 2 : 3; label = String(a.d); }
      out[i] = { r, label, start: b.unit === "bar" && (!p || a.k !== p.k) };
      p = a;
    }
    return out;
  }

  function timeTicks(rk, view, px, room) {
    const a = Math.max(0, Math.floor(view.from)), z = Math.min(rk.length, Math.ceil(view.to));
    let level = 0;
    for (let L = 4; L >= 0; L--) {
      let n = 0;
      for (let i = a; i < z; i++) if (rk[i].r <= L) n++;
      if (n <= room) { level = L; break; }
    }
    const marks = (L) => { let n = 0; for (let i = a; i < z; i++) if (rk[i].r <= L) n++; return n; };
    while (level < 4 && marks(level) < 2) level++;
    const out = [];
    const far = (x) => out.every((t) => Math.abs(t.x - x) >= GEO.GAP);
    for (let r = 0; r <= level; r++) {
      for (let i = a; i < z; i++) {
        if (rk[i].r !== r) continue;
        const x = (i + 0.5 - view.from) * px;
        if (far(x)) out.push({ i, x, label: rk[i].label, strong: r <= 2 && (r <= 1 || rk[i].start) });
      }
    }
    return out.sort((s, t) => s.i - t.i);
  }

  function reading(b, i) {
    if (!(Number.isInteger(i) && i >= 0 && i < b.n)) return null;
    const prev = i > 0 ? b.c[i - 1] : null;
    return { i, t: b.t[i], o: b.o[i], h: b.h[i], l: b.l[i], c: b.c[i], v: b.v[i], chg: prev === null ? null : b.c[i] - prev, pct: prev === null ? null : b.c[i] / prev - 1, up: b.c[i] >= b.o[i] };
  }

  function segments(line, i0, i1, X, Y, cut) {
    const out = [];
    let cur = null;
    for (let i = Math.max(0, i0 - 1); i < Math.min(line.length, i1 + 1); i++) {
      if (!fin(line[i])) { cur = null; continue; }
      if (!cur || (cut && cut(i))) { cur = []; out.push(cur); }
      cur.push([X(i), Y(line[i])]);
    }
    return out;
  }

  const levelsOf = (list) => (Array.isArray(list) ? list : []).filter((l) => l && Object.prototype.hasOwnProperty.call(LEVELS, l.kind) && fin(l.px) && l.px > 0 && typeof l.label === "string").map((l) => ({ kind: l.kind, label: l.label, px: l.px }));

  function frame(b, view, L, inds, rk, levels, ydom, fit) {
    const span = view.to - view.from, px = (L.x1 - L.x0) / span;
    const i0 = Math.max(0, Math.floor(view.from)), i1 = Math.min(b.n, Math.ceil(view.to));
    const X = (i) => L.x0 + (i + 0.5 - view.from) * px;
    const over = inds.filter((it) => it.spec.pane === "price" && it.data);
    const own = inds.filter((it) => it.spec.pane === "own" && it.data).slice(0, L.panes.length);
    const dom = ydom && ydom[1] > ydom[0] ? ydom : fit ? fit(domain(b, i0, i1, [])) : domain(b, i0, i1, over.flatMap((it) => Object.values(it.data.lines)));
    if (!dom) return null;
    const Y = (v) => L.price.y0 + ((dom[1] - v) / (dom[1] - dom[0])) * (L.price.y1 - L.price.y0);
    const w = Math.max(1, Math.floor(px * GEO.BODY)), thin = px < GEO.THIN;
    const candles = [], vol = [], sessions = [], ext = [];
    let vmax = 0;
    for (let i = i0; i < i1; i++) if (fin(b.v[i]) && b.v[i] > vmax) vmax = b.v[i];
    const volH = L.vol.y1 - L.vol.y0 - 2;
    let run = null;
    for (let i = i0; i < i1; i++) {
      const x = X(i), up = b.c[i] >= b.o[i];
      candles.push({ i, x, o: Y(b.o[i]), h: Y(b.h[i]), l: Y(b.l[i]), c: Y(b.c[i]), up });
      if (fin(b.v[i]) && vmax > 0) { const hh = (b.v[i] / vmax) * volH; vol.push({ i, x, y: L.vol.y1 - hh, h: hh, up }); }
      if (rk[i].start && i > 0) sessions.push(x - px / 2);
      const outside = !!b.m && (b.m[i] === 1 || b.m[i] === 2);
      if (outside) { if (run) run[1] = x + px / 2; else { run = [x - px / 2, x + px / 2]; ext.push(run); } } else run = null;
    }
    const price = ticks(dom[0], dom[1], Math.max(2, Math.floor((L.price.y1 - L.price.y0) / GEO.ROW)));
    const dp = Math.max(price.dp, dom[1] < 1 ? 4 : 2);
    const last = b.n ? { v: b.c[b.n - 1], y: Y(b.c[b.n - 1]), up: b.n > 1 ? b.c[b.n - 1] >= b.c[b.n - 2] : true } : null;
    const overlays = over.map((it) => {
      const segs = {};
      for (const k of Object.keys(it.data.lines)) segs[k] = segments(it.data.lines[k], i0, i1, X, Y, it.spec.intraday ? (i) => rk[i].start : null);
      return { key: it.key, color: it.color, segs, band: it.spec.id === "bb" };
    });
    const panes = own.map((it, k) => {
      const P = L.panes[k], lines = Object.values(it.data.lines).concat(Object.values(it.data.bars || {}));
      let lo = Infinity, hi = -Infinity;
      for (const line of lines) for (let i = i0; i < i1; i++) { const v = line[i]; if (fin(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
      const empty = !(hi >= lo);
      if (it.spec.range) { lo = it.spec.range[0]; hi = it.spec.range[1]; }
      else if (!empty) { const pad = hi > lo ? (hi - lo) * 0.08 : Math.abs(hi) * 0.05 || 1; lo -= pad; hi += pad; if (it.data.bars) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); } }
      const top = P.y0 + 16, bot = P.y1 - 4;
      const PY = (v) => top + ((hi - v) / (hi - lo)) * (bot - top);
      const segs = {}, hist = [];
      if (!empty) {
        for (const name of Object.keys(it.data.lines)) segs[name] = segments(it.data.lines[name], i0, i1, X, PY);
        for (const name of Object.keys(it.data.bars || {})) for (let i = i0; i < i1; i++) { const v = it.data.bars[name][i]; if (fin(v)) hist.push({ i, x: X(i), y0: PY(0), y1: PY(v), up: v >= 0 }); }
      }
      return { key: it.key, color: it.color, y0: P.y0, y1: P.y1, lo, hi, empty, segs, hist, band: !empty && it.spec.band ? it.spec.band.map((v) => ({ v, y: PY(v) })) : [], zero: !empty && it.data.bars ? PY(0) : null };
    });
    return {
      i0, i1, px, w, thin, dom, dp, candles, vol, vmax, sessions, ext, overlays, panes, last,
      levels: levelsOf(levels).map((l) => ({ kind: l.kind, label: l.label, px: l.px, y: Y(l.px) })).filter((l) => l.y >= L.price.y0 && l.y <= L.price.y1),
      yTicks: price.values.map((v) => ({ v, y: Y(v) })).filter((t) => t.y >= L.price.y0 - 1 && t.y <= L.price.y1 + 1),
      xTicks: timeTicks(rk, view, px, Math.max(2, Math.floor((L.x1 - L.x0) / GEO.TICK))).map((t) => ({ i: t.i, x: L.x0 + t.x, label: t.label, strong: t.strong })),
    };
  }

  function stackTags(tags, top, bottom) {
    const list = tags.slice().sort((a, b) => a.y - b.y || (a.last ? 1 : 0) - (b.last ? 1 : 0)), half = (q) => (q.last ? 11 : 8), pin = Math.max(0, list.findIndex((q) => q.last));
    if (!list.length) return list;
    list[pin].at = Math.max(top + half(list[pin]), Math.min(bottom - half(list[pin]), list[pin].y));
    for (let i = pin - 1; i >= 0; i--) list[i].at = Math.min(list[i].y, list[i + 1].at - half(list[i]) - half(list[i + 1]));
    for (let i = pin + 1; i < list.length; i++) list[i].at = Math.max(list[i].y, list[i - 1].at + half(list[i]) + half(list[i - 1]));
    for (let i = 0, lim = top; i < list.length; i++) { list[i].at = Math.max(list[i].at, lim + half(list[i])); lim = list[i].at + half(list[i]); }
    for (let i = list.length - 1, lim = bottom; i >= 0; i--) { list[i].at = Math.min(list[i].at, lim - half(list[i])); lim = list[i].at - half(list[i]); }
    return list;
  }

  const barAt = (view, L, n, x) => Math.min(n - 1, Math.max(0, Math.floor(view.from + ((x - L.x0) / (L.x1 - L.x0)) * (view.to - view.from))));

  function prefOf(raw, decode) {
    const text = typeof raw === "string" ? raw : "";
    const parts = text.split("|");
    return { tf: SIZES.some(([k]) => k === parts[0]) ? parts[0] : "1d", ext: parts[1] === "1", list: decode(text ? parts[2] || "" : DEFAULTS), pick: /^(0|[a-z]{2,12})$/.test(parts[3] || "") ? parts[3] : null };
  }
  const prefText = (tf, ext, list, encode, pick) => [tf, ext ? "1" : "0", encode(list)].concat(pick || []).join("|");

  const pure = Object.freeze({ SIZES, SAID, SECONDS, GEO, DEFAULTS, PALETTE, LEVELS, levelsOf, shown, sessionKeys, clampView, openView, openSpan, aheadView, zoomView, panView, layout, domain, ticks, ranks, timeTicks, reading, segments, frame, stackTags, barAt, prefOf, prefText });

  if (typeof document === "undefined") { globalThis.__FlowsBarsTest = pure; return; }
  const UI = window.FlowsUI;
  if (!UI || !UI.barsInd) return;
  const { h, F } = UI, IND = UI.barsInd;
  let serial = 0;
  const MOUNTS = new WeakMap();
  const holder = document.querySelector('i[data-defer="bars"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: done, onerror: done }));
  });

  const LAYERS = [...document.querySelectorAll("i[data-defer][data-layer]")].map(({ dataset: d }) => ({ name: d.layer, label: d.label || d.layer, group: d.defer, sizes: (d.sizes || "").split(" ").filter(Boolean), lost: d.lost || "The picture did not load." }));
  const chosen = (S) => (S.pick === "0" ? null : LAYERS.find((l) => l.name === S.pick) || LAYERS[0] || null);
  const suits = (l, tf) => !l.sizes.length || l.sizes.includes(tf);

  const WHY = Object.freeze({
    off: "The price chart is off.",
    busy: "Too many market data reads in the last minute. Try again shortly.",
    late: "The feed did not answer in time.",
    feed: "The feed's answer could not be used.",
    read: "The chart could not be read.",
    hours: "Every bar the feed returned is outside regular hours. Turn Extended hours on to see them.",
    none: "The feed returned no bars.",
  });

  function readPref() {
    let raw = "";
    try { const m = /(?:^|; )fx_bars=([^;]*)/.exec(document.cookie || ""); raw = m ? decodeURIComponent(m[1]) : ""; } catch (e) { raw = ""; }
    return prefOf(raw, IND.decode);
  }
  function writePref(S) {
    try { document.cookie = "fx_bars=" + encodeURIComponent(prefText(S.tf, S.ext, S.list, IND.encode, S.pick)) + "; Path=/flows; Max-Age=31536000; SameSite=Lax"; } catch (e) { void e; }
  }

  function mount(host, opts) {
    const ticker = String((opts && opts.ticker) || "");
    const id = "fb" + ++serial;
    const pref = readPref();
    const barHost = opts && opts.bar && opts.bar.nodeType === 1 ? opts.bar : null;
    const onScale = opts && typeof opts.onScale === "function" ? opts.onScale : null;
    const onCross = opts && typeof opts.onCross === "function" ? opts.onCross : null;
    const padTop = opts && Number.isFinite(opts.top) ? Math.max(6, Math.min(60, Math.round(opts.top))) : 6;
    const S = { levels: levelsOf(opts && opts.levels), tf: pref.tf, ext: pref.ext, list: pref.list, pick: pref.pick, raw: null, b: null, t: null, far: null, rk: null, inds: [], view: null, home: true, ydom: null, crossPx: null, cur: "crosshair", cross: null, keyed: false, L: null, fr: null, span: 0, seq: 0, asked: 0, dead: false, queued: false, failed: null, font: "11px sans-serif", styled: false };
    const width = () => (S.L ? S.L.x1 - S.L.x0 : Math.max(200, plot.clientWidth - GEO.AXIS));
    const beyond = () => !!S.far && S.far.t.length > 0;
    const openView = (n) => (beyond() ? aheadView(n, S.far.t.length, width(), S.tf === "1w") : pure.openView(n, S.span));
    const pad = () => (beyond() ? 0 : GEO.RIGHT);
    const pan = (v, by) => { S.home = false; return panView(v, S.t.length, by, pad()); };
    const zoom = (v, f, at) => { S.home = false; return zoomView(v, S.t.length, f, at, pad()); };
    const fitted = () => { if (S.b) { S.home = true; S.ydom = null; S.view = openView(S.b.n); paint(); } };
    const held = LUX && opts && opts.held && opts.held.n > 0 ? opts.held : null;
    const cache = new Map();
    const pts = new Map();
    let drag = null, timer = null, told = null, axis = null, lay = null;
    function tell(a) {
      const key = a ? [a.lo, a.hi, a.top, a.bottom, a.foot, a.frame].join(",") : "";
      if (key === told) return;
      told = key;
      axis = a;
      if (onScale) try { onScale(a); } catch (e) { console.error("flows-bars: scale listener failed", e); }
    }

    const seg = UI.segmented("Bar size", SIZES.map(([k, label]) => ({ label, title: SAID[k] })), (i) => setTf(SIZES[i][0]), Math.max(0, SIZES.findIndex(([k]) => k === S.tf)));
    const extBtn = h("button", { class: "ft-gbtn fb-ext", type: "button", "aria-pressed": String(S.ext), title: "Pre-market and after-hours bars", onclick: () => { S.ext = !S.ext; extBtn.setAttribute("aria-pressed", String(S.ext)); writePref(S); if (S.raw) rebuild(true); } }, "Extended hours");
    const fitBtn = h("button", { class: "ft-gbtn fb-fit", type: "button", hidden: "", title: "Back to the latest bars with the price scale fitted to them", onclick: fitted }, "Fit chart");
    const slots = LAYERS.map(() => h("span", { class: "fb-about" }));
    const picks = LAYERS.map((l) => h("button", { class: "ft-gbtn fb-pick", type: "button", "data-layer": l.name, "aria-pressed": "false", onclick: () => flip(l) }, l.label));
    const group = LAYERS.length ? [h("span", { class: "fb-picks", role: "group", "aria-label": "Pictures over the chart" }, ...picks.flatMap((b, k) => [b, slots[k]]))] : [];
    const indN = h("b", { class: "fb-n" });
    const indBtn = h("button", { class: "ft-gbtn", type: "button", "aria-haspopup": "dialog", onclick: () => openInd(null) }, "Indicators", indN);
    const dataBtn = h("button", { class: "ft-gbtn", type: "button", "aria-haspopup": "dialog", onclick: openData }, "Data");
    const read = h("div", { class: "fb-read" });
    const legend = h("div", { class: "fb-legend" });
    const HINT = "Arrow keys move across bars, Shift moves ten. Plus and minus zoom, zero resets, Home and End jump, Escape clears. Drag to move the chart, drag the price scale to stretch it, double-click to fit.";
    const hint = h("span", { class: "visually-hidden", id: id + "h" }, HINT);
    const canvas = h("canvas", { class: "fb-canvas", tabindex: "0", role: "img", "aria-describedby": id + "h" });
    const stateEl = h("div", { class: "fb-state", hidden: true });
    const over = h("div", { class: "fb-over" }, read, legend);
    const plot = h("div", { class: "fb-plot" }, canvas, over, stateEl);
    const note = h("p", { class: "fb-note" });
    const indDlg = h("dialog", { class: "fb-dlg", "aria-labelledby": id + "it" });
    const dataDlg = h("dialog", { class: "fb-dlg", "aria-labelledby": id + "dt" });
    const root = h("div", { class: "fb", "data-tf": S.tf }, barHost ? null : h("div", { class: "fb-bar" }, seg, extBtn, h("span", { class: "fb-sp" }), fitBtn, ...group, indBtn, dataBtn), plot, note, hint, indDlg, dataDlg);
    if (barHost) barHost.replaceChildren(seg, extBtn, fitBtn, ...group, indBtn, dataBtn);
    host.replaceChildren(root);
    const ctx = canvas.getContext("2d");

    const px2 = (v) => F.px(v, S.fr ? S.fr.dp : 2);
    const dayText = (t) => { const d = new Date(t * 1000); return MON[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear(); };
    const timeText = (t) => (S.b && S.b.unit === "day" ? dayText(t) : F.stamp(t * 1000) || UI.DASH);
    const valueText = (it, v) => (!fin(v) ? UI.DASH : it.spec.id === "obv" ? F.num(v, true) : it.spec.range ? F.px(v, 1) : px2(v));

    function showState(state, reason, retry) {
      const had = stateEl.contains(document.activeElement);
      stateEl.replaceChildren(UI.silent({ state, reason }, "Price chart", 200), h("p", { class: "fb-why" }, reason), retry ? h("button", { class: "ft-gbtn", type: "button", onclick: () => { cache.delete(S.tf); load(); } }, "Retry") : "");
      stateEl.hidden = false;
      if (had) (stateEl.querySelector("button.ft-gbtn") || stateEl.querySelector("button")).focus();
      canvas.hidden = true;
      tell(null);
      over.hidden = true;
      read.textContent = "";
      if (state !== "pending" && opts && opts.onNone) opts.onNone(stateEl);
    }
    function hideState() { const had = stateEl.contains(document.activeElement); stateEl.hidden = true; stateEl.replaceChildren(); canvas.hidden = false; over.hidden = false; if (had) canvas.focus(); }

    function fail(status, body) {
      const code = body && body.error && body.error.code;
      const why = status === 404 && code === "bars_off" ? WHY.off : status === 429 ? WHY.busy : status === 504 || code === "chain_timeout" ? WHY.late : status === 502 || status === 503 ? WHY.feed : WHY.read;
      S.failed = why;
      if (S.b && S.raw && S.raw.tf === S.tf) { chrome(); return; }
      S.raw = null; S.b = null;
      showState("unavailable", why, status !== 404);
      chrome();
    }

    function load() {
      const seq = ++S.seq, tf = S.tf;
      const hit = cache.get(tf);
      if (hit && Date.now() - hit.at < 60000) { S.failed = null; take(hit.p, false); return; }
      if (!S.b || !S.raw || S.raw.tf !== tf) { if (held && held.tf === tf) take(held, false); else showState("pending", "Reading the bars."); }
      S.asked = Date.now();
      fetch("/api/flows/bars?t=" + encodeURIComponent(ticker) + "&tf=" + tf, { headers: { Accept: "application/json" } })
        .then((r) => r.json().then((j) => ({ r, j }), () => ({ r, j: null })))
        .then(({ r, j }) => {
          if (seq !== S.seq || S.dead) return;
          if (!r.ok) { fail(r.status, j); return; }
          if (!j || j.v !== 1 || j.tf !== tf || !Array.isArray(j.t)) { fail(0, null); return; }
          cache.set(tf, { at: Date.now(), p: j });
          S.failed = null;
          take(j, !!(S.raw && S.raw.tf === tf));
        })
        .catch(() => { if (seq === S.seq && !S.dead) fail(0, null); });
    }

    function take(p, refresh) {
      const before = S.b ? S.b.n : 0, edge = !S.home && !!(S.view && S.b && S.view.to >= S.t.length + pad() - 0.5);
      S.raw = p;
      if (p.status !== "ok" || !(p.n > 0)) { S.b = null; showState("quiet", p.why || WHY.none); chrome(); return; }
      rebuild(!refresh);
      if (refresh && edge && S.b && S.b.n > before) { S.view = pan(S.view, S.b.n - before); paint(); }
    }

    function rebuild(reset) {
      S.b = shown(S.raw, S.ext);
      if (!S.b.n) { showState("quiet", WHY.hours); chrome(); return; }
      ahead();
      S.rk = ranks({ unit: S.b.unit, n: S.t.length, t: S.t }, S.tf === "1w");
      const day = sessionKeys(S.b);
      S.inds = S.list.map((it, k) => {
        const spec = IND.byId(it.id), skip = !!spec.intraday && S.b.unit !== "bar";
        return { it, spec, key: IND.keyOf(it), color: PALETTE[k % PALETTE.length], skip, data: skip ? null : IND.compute(it.id, S.b, day, it.params) };
      });
      if (LUX && (reset || !S.view)) S.span = 0;
      if (reset || !S.view) S.home = true;
      S.view = S.home ? openView(S.b.n) : clampView(S.view, S.t.length, pad());
      if (reset) { S.cross = null; S.keyed = false; }
      hideState();
      chrome();
      size();
      paint();
    }

    function ahead() {
      const l = chosen(S), on = l && suits(l, S.tf) ? l : null, was = lay;
      if (on && !on.met) bring(on);
      lay = (on && on.lay) || null;
      if (was && was !== lay) was.off();
      S.far = lay ? lay.ahead() : null;
      S.t = S.far ? S.b.t.concat(S.far.t) : S.b.t;
      root.toggleAttribute("data-ahead", beyond());
      hint.textContent = HINT + (beyond() && lay.hint ? " " + lay.hint : "");
      mark();
    }

    function bring(l) {
      const late = setTimeout(() => { if (!l.lay && !S.dead) { l.why = l.lost; mark(); chrome(); } }, GEO.LOST);
      for (const el of document.querySelectorAll('i[data-defer="' + l.group + '"]')) document.head.append(Object.assign(document.createElement("link"), { rel: "preload", as: "script", href: el.dataset.src }));
      l.met = UI.defer(l.group, { when: "now" }).then(() => window.FlowsUI[l.name].attach({ S, opts: opts || {}, plot, canvas, redo, paint, reach: width })).then((made) => {
        if (S.dead) { made.destroy(); return; }
        l.lay = made; l.why = null;
        slots[LAYERS.indexOf(l)].replaceChildren(made.info);
        redo();
      }).catch((e) => { console.error("flows-bars: a picture failed", e); l.why = l.lost; mark(); }).finally(() => clearTimeout(late));
      return l.met;
    }

    const missing = (l) => l.why || (l.lay && suits(l, S.tf) ? l.lay.why() : null);
    function mark() {
      const on = chosen(S);
      LAYERS.forEach((l, k) => {
        const b = picks[k], why = !suits(l, S.tf) ? "Daily and weekly sizes only." : missing(l), live = l === on && !!S.far && !why;
        b.setAttribute("aria-pressed", String(live));
        if (why) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled");
        b.title = why || (l !== on ? "Show the " : l.lay ? "Hide the " : "Loading the ") + l.label.toLowerCase();
      });
    }

    function flip(l) {
      const k = LAYERS.indexOf(l), b = picks[k], more = slots[k].querySelector("button");
      if (b.getAttribute("aria-disabled") === "true") { if (more) more.click(); else UI.announce(b.title); return; }
      S.pick = l === chosen(S) ? "0" : l === LAYERS[0] ? null : l.name;
      writePref(S);
      S.home = true; S.ydom = null; S.cross = null;
      redo();
    }

    const redo = () => { if (S.b && !S.dead) rebuild(false); };

    function setTf(tf) {
      if (tf === S.tf && S.raw) return;
      S.tf = tf;
      root.dataset.tf = tf;
      S.view = null; S.ydom = null; S.cross = null; S.keyed = false;
      writePref(S);
      mark();
      load();
    }

    function setList(list, reset) {
      S.list = list.slice(0, IND.MAX);
      writePref(S);
      if (S.raw && S.raw.status === "ok") rebuild(reset === true); else chrome();
    }

    function about() {
      const p = S.raw, bits = [];
      if (!p || p.status !== "ok" || !S.b) return bits;
      bits.push(S.b.n + " " + (S.b.n === 1 ? "bar" : "bars"), "read " + (F.time(p.asOf) || UI.DASH));
      if (S.b.hidden) bits.push(S.b.hidden + " outside regular hours hidden");
      if (p.counts && p.counts.noVolume) bits.push(p.counts.noVolume + " with no volume");
      if (p.counts && p.counts.dropped) bits.push(p.counts.dropped + " unreadable, left out");
      if (p.truncated) bits.push("older bars exist");
      bits.push("split adjustment not stated");
      return bits;
    }

    const lacking = () => { const l = chosen(S); return (l && missing(l)) || null; };

    function chrome() {
      const intraday = !S.raw || S.raw.unit === "bar";
      extBtn.hidden = !intraday;
      indN.textContent = S.list.length ? String(S.list.length) : "";
      legend.replaceChildren(...S.list.map((it, k) => {
        const spec = IND.byId(it.id), title = IND.title(it.id, it.params), off = !!spec.intraday && !!S.b && S.b.unit !== "bar";
        const hid = !off && spec.pane === "own" && S.L && S.inds.filter((x) => x.spec.pane === "own" && x.data).slice(S.L.panes.length).some((x) => x.it === it);
        return h("span", { class: "fb-chip" + (off || hid ? " is-off" : ""), "data-k": IND.keyOf(it), style: { "--c": "var(" + PALETTE[k % PALETTE.length] + ")" } },
          h("i", { class: "fb-sw", "aria-hidden": "true" }),
          h("button", { class: "fb-chip-b", type: "button", title: spec.say(it.params), onclick: () => openInd(k) }, title),
          h("b", { class: "fb-chip-v" }, off ? "intraday only" : hid ? "no room" : ""),
          h("button", { class: "fb-x", type: "button", "aria-label": "Remove " + title, onclick: () => setList(S.list.filter((_, j) => j !== k)) }, "×"));
      }));
      const lack = lacking();
      if (lack) legend.append(h("span", { class: "fb-lack" }, chosen(S).label + ": " + lack.charAt(0).toLowerCase() + lack.slice(1)));
      const bits = LUX ? [] : about();
      if (S.failed && S.b) bits.unshift("Last read failed: " + S.failed);
      note.textContent = bits.join(" · ");
      note.title = note.textContent;
    }

    function size() {
      const r = plot.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return false;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const own = S.inds.filter((x) => x.spec.pane === "own" && x.data).length;
      const dropped = S.L ? S.L.dropped : 0;
      S.L = layout(r.width, r.height, own, padTop + (S.far && S.far.top ? S.far.top(r.width) : r.width < 600 && lacking() ? 18 : 0), S.far ? S.far.axis(r.width) : 0);
      S.off = r.top - host.getBoundingClientRect().top;
      const W = Math.round(S.L.W * dpr), H = Math.round(S.L.H * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; S.font = "11px " + (getComputedStyle(canvas).fontFamily || "sans-serif"); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (S.L.dropped !== dropped) chrome();
      return true;
    }

    function paint() {
      if (S.queued || S.dead) return;
      S.queued = true;
      requestAnimationFrame(() => { S.queued = false; if (!S.dead) draw(); });
    }

    function edgeTags(fr, L, bottom) {
      const list = fr.levels.map((lv) => ({ y: lv.y, px: lv.px, k: lv.label, v: F.px(lv.px, fr.dp), c: UI.cssVar(LEVELS[lv.kind]) }));
      if (fr.last && fr.last.y >= L.price.y0 && fr.last.y <= L.vol.y1) list.push({ y: fr.last.y, px: fr.last.v, last: true, up: fr.last.up, v: F.px(fr.last.v, fr.dp) });
      return stackTags(S.G ? lay.tags(list, S.G) : list, S.G ? lay.foot(S.G).top : 0, bottom);
    }

    function drawTags(list, L, C, font) {
      ctx.font = font; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      for (const q of list) {
        const x = L.x1 + 10, tone = q.last ? UI.cssVar(q.up ? "--up" : "--down") : q.c;
        if (q.p) { ctx.textAlign = "right"; ctx.fillStyle = q.pin ? C.ink : C.soft; ctx.fillText(q.p, L.W - 1, q.at + 0.5); ctx.textAlign = "left"; }
        ctx.strokeStyle = tone; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(L.x1, Math.round(q.y) + 0.5); ctx.lineTo(x - 3, Math.round(q.at) + 0.5); ctx.stroke(); ctx.globalAlpha = 1;
        if (q.last) {
          const w = ctx.measureText(q.v).width + 12;
          ctx.fillStyle = UI.cssVar(q.up ? "--up-hot" : "--down-hot");
          ctx.shadowColor = tone; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.roundRect(x - 3, Math.round(q.at) - 9, w, 18, 5); ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = UI.cssVar("--on-accent"); ctx.fillText(q.v, x + 3, q.at + 0.5);
          continue;
        }
        ctx.fillStyle = C.faint; ctx.fillText(q.k, x, q.at + 0.5);
        const w = ctx.measureText(q.k + " ").width;
        ctx.fillStyle = tone; ctx.fillText(q.v, x + w, q.at + 0.5);
      }
    }

    function draw() {
      if (!S.b || !S.view || !S.styled || canvas.hidden || !size()) return;
      const L = S.L, b = S.b;
      if (LUX && !S.span) S.span = openSpan(L.x1 - L.x0, b.unit);
      const home = openView(b.n);
      if (S.home) S.view = home;
      const fr = frame(b, S.view, L, S.inds, S.rk, S.levels, S.ydom, S.far && S.far.fit);
      S.fr = fr;
      ctx.clearRect(0, 0, L.W, L.H);
      tell(fr ? { lo: fr.dom[0], hi: fr.dom[1], top: S.off + L.price.y0, bottom: S.off + L.price.y1, foot: S.off + L.foot.y0, footH: GEO.FOOT, frame: S.off } : null);
      const away = S.ydom !== null || Math.abs(home.from - S.view.from) > 0.5 || Math.abs(home.to - S.view.to) > 0.5;
      if (fitBtn.hidden === away) fitBtn.hidden = !away;
      S.G = null;
      if (!fr) return;
      const C = { ink: UI.cssVar("--label-1"), soft: UI.cssVar("--label-2"), faint: UI.cssVar("--label-3"), sep: UI.cssVar("--sep"), strong: UI.cssVar("--sep-strong"), up: UI.cssVar("--up-mark"), down: UI.cssVar("--down-mark"), upFill: UI.cssVar("--up-fill"), downFill: UI.cssVar("--down-fill"), ground: UI.cssVar("--surface-1") };
      const font = S.font;
      const bottom = L.foot.y0, now = L.x0 + (b.n - S.view.from) * fr.px, upTo = beyond() ? Math.max(L.x0, Math.min(L.x1, now)) : L.x1;
      const G = S.far ? { L, fr, C, font, n: b.n, end: S.t.length, now, bottom, X: (i) => L.x0 + (i + 0.5 - S.view.from) * fr.px, Y: (v) => L.price.y0 + ((fr.dom[1] - v) / (fr.dom[1] - fr.dom[0])) * (L.price.y1 - L.price.y0), V: (y) => fr.dom[1] - ((y - L.price.y0) / (L.price.y1 - L.price.y0)) * (fr.dom[1] - fr.dom[0]) } : null;
      S.G = G;
      const line = (x0, y0, x1, y1, color, dash) => { ctx.beginPath(); ctx.setLineDash(dash || []); ctx.strokeStyle = color; ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); };
      const path = (segs, color, width) => { ctx.beginPath(); ctx.lineWidth = width || 1.4; ctx.strokeStyle = color; ctx.lineJoin = "round"; for (const s of segs) s.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.lineWidth = 1; };
      const plate = (x, y, w, h, fill) => { for (const c of [C.ground, fill]) { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, LUX ? 5 : 0); ctx.fill(); } };
      const tag = (text, y, fill, ink, more) => { ctx.font = font; plate(L.x1 + 1, y - 9, L.W - L.x1 - 1, 18, fill); ctx.fillStyle = ink; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(text, L.x1 + (LUX ? 10 : 6), y + 0.5); if (more) { ctx.textAlign = "right"; ctx.fillText(more, L.W - 1, y + 0.5); } };
      ctx.save();
      ctx.beginPath(); ctx.rect(L.x0, 0, L.x1 - L.x0, bottom); ctx.clip();
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.05; ctx.fillStyle = C.ink;
      for (const [a, z] of fr.ext) ctx.fillRect(a, 0, z - a, L.vol.y1);
      ctx.globalAlpha = 1;
      for (const t of fr.yTicks) line(L.x0, Math.round(t.y) + 0.5, upTo, Math.round(t.y) + 0.5, C.sep);
      if (G) lay.under(ctx, G);
      for (const t of fr.xTicks) if (t.i < b.n) line(Math.round(t.x) + 0.5, 0, Math.round(t.x) + 0.5, bottom, C.sep);
      if (!LUX) for (const x of fr.sessions) line(Math.round(x) + 0.5, 0, Math.round(x) + 0.5, bottom, C.strong, [2, 3]);
      const vw = Math.max(1, fr.w);
      if (LUX) ctx.globalAlpha = 0.8;
      for (const v of fr.vol) { ctx.fillStyle = v.up ? C.upFill : C.downFill; ctx.fillRect(Math.round(v.x - vw / 2), v.y, vw, v.h); }
      for (const o of fr.overlays) {
        const color = UI.cssVar(o.color);
        if (o.band && o.segs.upper && o.segs.lower) {
          ctx.globalAlpha = 0.08; ctx.fillStyle = color;
          o.segs.upper.forEach((up, j) => { const lo = o.segs.lower[j]; if (!lo) return; ctx.beginPath(); up.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); for (let k = lo.length - 1; k >= 0; k--) ctx.lineTo(lo[k][0], lo[k][1]); ctx.closePath(); ctx.fill(); });
          ctx.globalAlpha = 1;
        }
        if (LUX) { ctx.globalAlpha = 0.85; ctx.shadowColor = color; ctx.shadowBlur = 7; }
        for (const k of Object.keys(o.segs)) path(o.segs[k], color, o.band && k !== "mid" ? 1 : LUX ? 1.2 : 1.4);
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      }
      if (LUX) ctx.globalAlpha = 1;
      const bars = fr.candles.length;
      let nth = 0;
      for (const c of fr.candles) {
        const color = c.up ? C.up : C.down, x = Math.round(c.x) + 0.5;
        if (LUX) {
          const age = bars > 1 ? nth++ / (bars - 1) : 1;
          ctx.globalAlpha = 0.5 + 0.5 * age * age;
          ctx.shadowColor = color;
          ctx.shadowBlur = age > 0.86 ? 10 * (age - 0.86) / 0.14 : 0;
        }
        line(x, c.h, x, c.l, color);
        if (!fr.thin) { ctx.fillStyle = color; const top = Math.min(c.o, c.c); ctx.fillRect(Math.round(c.x - fr.w / 2), top, fr.w, Math.max(1, Math.abs(c.c - c.o))); }
      }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      if (fr.last && fr.last.y >= L.price.y0 && fr.last.y <= L.vol.y1) line(L.x0, Math.round(fr.last.y) + 0.5, upTo, Math.round(fr.last.y) + 0.5, fr.last.up ? C.up : C.down, LUX ? [1, 3] : [3, 3]);
      ctx.font = font; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      let beside = null;
      if (LUX) {
        for (const [a, z, alpha] of [[L.x0, upTo, 0.6], [upTo, L.x1, 0.42]]) if (z > a) { ctx.globalAlpha = alpha; for (const lv of fr.levels) line(a, Math.round(lv.y) + 0.5, z, Math.round(lv.y) + 0.5, UI.cssVar(LEVELS[lv.kind]), [1, 4]); }
        ctx.globalAlpha = 1;
      }
      else for (const lv of fr.levels.slice().sort((p, q) => p.y - q.y)) {
        const color = UI.cssVar(LEVELS[lv.kind]), y = Math.round(lv.y) + 0.5, text = lv.label + " " + F.px(lv.px, fr.dp);
        const x = beside && y - beside.y < 13 ? beside.x - beside.w - 12 : L.x1 - 6;
        line(L.x0, y, L.x1, y, color, [6, 4]);
        ctx.lineWidth = 3; ctx.strokeStyle = C.ground; ctx.strokeText(text, x, y - 2); ctx.lineWidth = 1;
        ctx.fillStyle = color; ctx.fillText(text, x, y - 2);
        beside = { y, x, w: ctx.measureText(text).width };
      }
      for (const P of fr.panes) {
        const color = UI.cssVar(P.color);
        for (const g of P.band) line(L.x0, Math.round(g.y) + 0.5, L.x1, Math.round(g.y) + 0.5, C.strong, [2, 3]);
        if (P.zero !== null) line(L.x0, Math.round(P.zero) + 0.5, L.x1, Math.round(P.zero) + 0.5, C.sep);
        for (const q of P.hist) { ctx.fillStyle = q.up ? C.upFill : C.downFill; ctx.fillRect(Math.round(q.x - vw / 2), Math.min(q.y0, q.y1), vw, Math.max(1, Math.abs(q.y1 - q.y0))); }
        const names = Object.keys(P.segs);
        names.forEach((k, j) => path(P.segs[k], j ? C.soft : color, 1.3));
      }
      ctx.restore();
      if (!LUX) { line(L.x1 + 0.5, 0, L.x1 + 0.5, bottom, C.sep); line(0, bottom + 0.5, L.W, bottom + 0.5, C.sep); }
      const at = S.cross && S.cross.i >= fr.i0 && S.cross.i < Math.min(S.t.length, Math.ceil(S.view.to)) ? S.cross.i : null;
      if (G) lay.over(ctx, G, at);
      const aim = at !== null && !S.keyed && S.cross.y !== null && S.cross.y >= L.price.y0 && S.cross.y <= L.price.y1 ? S.cross.y : null;
      const tags = LUX ? edgeTags(fr, L, bottom) : [];
      ctx.font = font; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillStyle = C.soft;
      if (LUX) ctx.fillStyle = C.faint;
      const foot = G ? lay.foot(G) : null;
      let date = null;
      if (at !== null) {
        const text = b.unit === "day" ? dayText(S.t[at]) : F.time(b.t[at] * 1000, false) || "", w = ctx.measureText(text).width + 12;
        date = { text, w, x: Math.min(L.x1 - w / 2, Math.max(w / 2, Math.round(L.x0 + (at + 0.5 - S.view.from) * fr.px) + 0.5)) };
      }
      const bare = (x, label) => !date || Math.abs(x - date.x) > (date.w + ctx.measureText(label).width) / 2 + 4;
      for (const t of fr.yTicks) if (!(foot && t.y < foot.top) && !tags.some((q) => Math.abs(q.at - t.y) < 14) && (aim === null || Math.abs(aim - t.y) > 15)) ctx.fillText(F.px(t.v, fr.dp), L.x1 + (LUX ? 10 : 6), t.y + 0.5);
      ctx.textAlign = "center";
      if (foot && foot.shown) { const x = Math.min(L.x1 - 14, foot.x); ctx.fillStyle = C.ink; if (bare(x, foot.text)) ctx.fillText(foot.text, x, bottom + GEO.FOOT / 2 + 1); }
      for (const t of fr.xTicks) {
        const x = Math.min(L.x1 - 14, Math.max(14, t.x));
        if ((foot && foot.shown && Math.abs(t.x - foot.x) <= GEO.GAP) || !bare(x, t.label)) continue;
        ctx.fillStyle = LUX ? (t.strong ? C.soft : C.faint) : t.strong ? C.ink : C.soft; ctx.fillText(t.label, x, bottom + GEO.FOOT / 2 + 1);
      }
      const shownAt = at === null ? b.n - 1 : at;
      for (const P of fr.panes) {
        const it = S.inds.find((x) => x.key === P.key);
        line(0, P.y0 + 0.5, L.W, P.y0 + 0.5, C.sep);
        ctx.textAlign = "left"; ctx.fillStyle = C.soft; ctx.font = font;
        ctx.fillText(IND.title(it.it.id, it.it.params) + (P.empty ? "  not enough bars" : ""), 6, P.y0 + 9);
        if (P.band.length) for (const g of P.band) ctx.fillText(F.px(g.v, 0), L.x1 + 6, g.y + 0.5);
        else if (!P.empty) { ctx.fillText(F.px(P.hi, 2), L.x1 + 6, P.y0 + 20); ctx.fillText(F.px(P.lo, 2), L.x1 + 6, P.y1 - 8); }
      }
      if (LUX) drawTags(aim === null ? tags : tags.filter((q) => Math.abs(q.at - aim) > 16), L, C, font);
      else if (fr.last && fr.last.y >= L.price.y0 && fr.last.y <= L.vol.y1) tag(F.px(fr.last.v, fr.dp), fr.last.y, fr.last.up ? C.up : C.down, C.ground);
      let cp = null;
      if (at !== null) {
        const x = Math.round(L.x0 + (at + 0.5 - S.view.from) * fr.px) + 0.5;
        const low = G && at >= b.n ? G.low : 0;
        line(x, G ? L.price.y0 : 0, x, low ? L.price.y1 : bottom, C.soft, [4, 4]);
        if (low) line(x, low, x, bottom, C.soft, [4, 4]);
        if (aim !== null) {
          const v = fr.dom[1] - ((S.cross.y - L.price.y0) / (L.price.y1 - L.price.y0)) * (fr.dom[1] - fr.dom[0]);
          cp = v;
          line(L.x0, Math.round(S.cross.y) + 0.5, L.x1, Math.round(S.cross.y) + 0.5, C.soft, [4, 4]);
          tag(F.px(v, fr.dp), S.cross.y, C.soft, C.ground, G ? lay.chance(v) : "");
        }
        ctx.font = font;
        plate(date.x - date.w / 2, bottom + 2, date.w, GEO.FOOT - 4, C.soft);
        ctx.fillStyle = C.ground; ctx.textAlign = "center"; ctx.fillText(date.text, date.x, bottom + GEO.FOOT / 2 + 1);
      }
      readout(shownAt, at);
      if (cp !== S.crossPx) { S.crossPx = cp; if (onCross) try { onCross(cp); } catch (e) { console.error("flows-bars: cross listener failed", e); } }
    }

    function said(i) {
      const r = reading(S.b, i);
      if (!r) return "";
      return timeText(r.t) + ": open " + px2(r.o) + ", high " + px2(r.h) + ", low " + px2(r.l) + ", close " + px2(r.c) + (r.pct === null ? "" : ", " + F.pct(r.pct, 2, true) + " on the bar before") + (fin(r.v) ? ", volume " + F.num(r.v) : ", no volume stated") + ".";
    }

    function readout(shownAt, at) {
      const own = S.G ? lay.read(at) : null, i = Math.min(S.b.n - 1, shownAt), r = reading(S.b, i), had = read.contains(document.activeElement);
      if (!r) { read.textContent = ""; return; }
      const cell = (k, v, wide) => h("span", { class: "fb-ohlc" + (wide ? " fb-wide" : "") }, h("i", null, k), v);
      if (own) read.replaceChildren(...own);
      else read.replaceChildren(
        h("span", { class: "fb-t" }, timeText(r.t)),
        cell("O", px2(r.o), true), cell("H", px2(r.h), true), cell("L", px2(r.l), true), cell("C", px2(r.c)),
        h("span", { class: "fb-chg", "data-tone": r.chg === null ? null : r.chg > 0 ? "up" : r.chg < 0 ? "down" : null, title: "Against the bar before" }, r.chg === null ? UI.DASH : F.signed(r.chg, S.fr ? S.fr.dp : 2) + " (" + F.pct(r.pct, 2, true) + ")"),
        h("span", { class: "fb-ohlc fb-vol", title: fin(r.v) ? null : "The feed states no volume for this bar" }, h("i", null, "Vol"), fin(r.v) ? F.num(r.v) : UI.DASH));
      if (had) (read.querySelector("button") || canvas).focus({ preventScroll: true });
      for (const chip of legend.children) {
        const it = S.inds.find((x) => x.key === chip.dataset.k), cellV = chip.querySelector(".fb-chip-v");
        if (!it || !it.data || chip.classList.contains("is-off")) continue;
        const names = Object.keys(it.data.lines), first = names.length === 3 && it.spec.id === "bb" ? ["upper", "lower"] : names.slice(0, 2);
        cellV.textContent = first.map((k) => valueText(it, it.data.lines[k][i])).join(" / ");
      }
      canvas.setAttribute("aria-label", "Price chart of " + ticker + ", " + SAID[S.tf] + ", " + S.b.n + " bars from " + timeText(S.b.t[0]) + " to " + timeText(S.b.t[S.b.n - 1]) + ". " + said(S.b.n - 1) + (S.far ? " " + lay.say() : ""));
    }

    function move(i, keyed) {
      const n = S.b.n, j = Math.min(n - 1, Math.max(0, i));
      S.cross = { i: j, y: null };
      S.keyed = keyed;
      if (j < S.view.from) S.view = pan(S.view, j - S.view.from);
      else if (j + 1 > S.view.to - 1) S.view = pan(S.view, j + 2 - S.view.to);
      if (keyed) UI.announce(said(j));
      paint();
    }

    function onKey(e) {
      if (!S.b || !S.view) return;
      if (S.far && S.G && lay.key(e)) { e.preventDefault(); return; }
      const n = S.b.n, cur = S.cross ? S.cross.i : Math.min(n - 1, Math.ceil(S.view.to) - 1);
      const mid = S.cross ? S.cross.i + 0.5 : (S.view.from + S.view.to) / 2;
      if (e.key === "ArrowLeft") move(S.cross ? cur - (e.shiftKey ? 10 : 1) : cur, true);
      else if (e.key === "ArrowRight") move(S.cross ? cur + (e.shiftKey ? 10 : 1) : cur, true);
      else if (e.key === "Home") move(0, true);
      else if (e.key === "End") move(n - 1, true);
      else if (e.key === "+" || e.key === "=") { S.view = zoom(S.view, 0.8, mid); paint(); }
      else if (e.key === "-" || e.key === "_") { S.view = zoom(S.view, 1.25, mid); paint(); }
      else if (e.key === "0") fitted();
      else if (e.key === "Escape" && S.cross) { S.cross = null; S.keyed = false; paint(); }
      else return;
      e.preventDefault();
    }

    const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const onPriceAxis = (p) => !!S.L && p.x > S.L.x1 && p.y >= S.L.price.y0 && p.y <= S.L.price.y1;
    const cursor = (c) => { if (S.cur !== c) { S.cur = c; canvas.style.cursor = c === "crosshair" ? "" : c; } };
    function onDown(e) {
      if (!S.b || !S.view || !S.L) return;
      const p = local(e);
      pts.set(e.pointerId, p);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { void err; }
      const all = [...pts.values()], mouse = e.pointerType === "mouse";
      drag = { view: S.view, x: all[0].x, y: all[0].y, moved: false, gap: all.length > 1 ? Math.abs(all[1].x - all[0].x) : 0, mid: all.length > 1 ? (all[0].x + all[1].x) / 2 : all[0].x,
        dom: S.fr ? S.fr.dom.slice() : null, axis: all.length === 1 && onPriceAxis(p), mouse, vert: S.ydom !== null, free: !mouse && all.length === 1 && !!S.G && lay.holds(p) };
      if (mouse) cursor(drag.axis ? "ns-resize" : "grabbing");
    }
    function onMove(e) {
      if (!S.b || !S.view || !S.L) return;
      const p = local(e), per = (S.L.x1 - S.L.x0) / (S.view.to - S.view.from), cross = () => { S.cross = p.x <= S.L.x1 ? { i: barAt(S.view, S.L, S.t.length, p.x), y: p.y } : null; S.keyed = false; paint(); };
      if (pts.has(e.pointerId) && drag) {
        pts.set(e.pointerId, p);
        const all = [...pts.values()];
        if (all.length > 1 && drag.gap > 8) {
          const gap = Math.max(8, Math.abs(all[1].x - all[0].x)), span = drag.view.to - drag.view.from;
          S.view = zoom(drag.view, drag.gap / gap, drag.view.from + ((drag.mid - S.L.x0) / (S.L.x1 - S.L.x0)) * span);
          drag.moved = true;
        } else {
          const dx = all[0].x - drag.x, dy = all[0].y - drag.y;
          if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
          if (drag.moved && drag.free) { cross(); return; }
          if (drag.moved && drag.axis && drag.dom) {
            const f = Math.exp(Math.max(-3, Math.min(3, dy * 0.006))), mid = (drag.dom[0] + drag.dom[1]) / 2, half = ((drag.dom[1] - drag.dom[0]) / 2) * f;
            S.ydom = [mid - half, mid + half];
          } else if (drag.moved) {
            S.view = pan(drag.view, -dx / ((S.L.x1 - S.L.x0) / (drag.view.to - drag.view.from)));
            if (drag.mouse && drag.dom && (drag.vert || Math.abs(dy) > 12)) {
              drag.vert = true;
              const k = (drag.dom[1] - drag.dom[0]) / Math.max(1, S.L.price.y1 - S.L.price.y0);
              S.ydom = [drag.dom[0] + dy * k, drag.dom[1] + dy * k];
            }
          }
        }
        if (drag.moved) { S.cross = null; paint(); }
        return;
      }
      if (e.pointerType === "mouse") cursor(onPriceAxis(p) ? "ns-resize" : "crosshair");
      if (e.pointerType === "mouse" && per > 0) cross();
    }
    function onUp(e) {
      const had = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      const cut = e.type === "pointercancel", tapped = !cut && drag && !drag.moved && had && S.b && S.L, own = tapped && !!S.G && lay.holds(had);
      if (cut && drag && drag.free && S.cross) { S.cross = null; paint(); }
      if (tapped && e.pointerType !== "mouse") { S.cross = own ? null : { i: barAt(S.view, S.L, S.t.length, had.x), y: had.y }; S.keyed = false; paint(); }
      if (own) lay.tap(had);
      if (!pts.size) { if (drag && drag.mouse) cursor("crosshair"); drag = null; }
      else { const all = [...pts.values()]; drag = { view: S.view, x: all[0].x, moved: true, gap: 0, mid: all[0].x }; }
    }
    function onWheel(e) {
      if (!S.b || !S.view || !S.L) return;
      e.preventDefault();
      const span = S.view.to - S.view.from, per = (S.L.x1 - S.L.x0) / span;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) S.view = pan(S.view, e.deltaX / per);
      else S.view = zoom(S.view, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), S.view.from + ((local(e).x - S.L.x0) / (S.L.x1 - S.L.x0)) * span);
      paint();
    }
    const onLeave = (e) => { if (e.pointerType === "mouse" && !S.keyed && S.cross) { S.cross = null; paint(); } };

    function dialog(dlg, titleId, title, body) {
      dlg.replaceChildren(h("div", { class: "fb-dlg-h" }, h("h3", { id: titleId }, title), h("button", { class: "ft-gbtn", type: "button", onclick: () => dlg.close() }, "Done")), body);
      if (!dlg.open) dlg.showModal();
    }

    function openInd(focusK) {
      const full = S.list.length >= IND.MAX;
      const rows = S.list.map((it, k) => {
        const spec = IND.byId(it.id);
        return h("div", { class: "fb-row", "data-k": String(k) },
          h("i", { class: "fb-sw", "aria-hidden": "true", style: { "--c": "var(" + PALETTE[k % PALETTE.length] + ")" } }),
          h("div", { class: "fb-row-t" }, h("b", null, spec.name), h("span", null, spec.say(it.params))),
          spec.params.map((p, j) => h("label", { class: "fb-field", for: id + "p" + k + "-" + j }, h("span", null, p.label),
            h("input", { id: id + "p" + k + "-" + j, type: "number", inputmode: "decimal", min: String(p.min), max: String(p.max), step: String(p.step), value: String(it.params[j]), onchange: (e) => {
              const next = it.params.slice();
              next[j] = e.target.value;
              const params = IND.clean(it.id, next), cand = { id: it.id, params };
              if (S.list.some((x, q) => q !== k && IND.keyOf(x) === IND.keyOf(cand))) { e.target.value = String(it.params[j]); return; }
              setList(S.list.map((x, q) => (q === k ? cand : x)));
              openInd(null);
              const again = document.getElementById(id + "p" + k + "-" + j);
              if (again) again.focus();
            } }))),
          h("button", { class: "ft-gbtn", type: "button", "aria-label": "Remove " + IND.title(it.id, it.params), onclick: () => { setList(S.list.filter((_, q) => q !== k)); openInd(null); } }, "Remove"));
      });
      const adds = IND.LIST.map((spec) => {
        const params = IND.next(spec.id, S.list);
        return h("div", { class: "fb-row" },
          h("div", { class: "fb-row-t" }, h("b", null, spec.name), h("span", null, spec.say(params || []) + (spec.intraday ? " Intraday sizes only." : ""))),
          h("button", { class: "ft-gbtn", type: "button", disabled: full || !params || null, title: full ? "Eight at most" : !params ? "Already on the chart" : null, "aria-label": "Add " + spec.name, onclick: () => { setList(S.list.concat([{ id: spec.id, params }])); openInd(S.list.length - 1); } }, "Add"));
      });
      dialog(indDlg, id + "it", "Indicators", h("div", { class: "fb-dlg-b" },
        h("h4", null, "On the chart"), rows.length ? rows : h("p", { class: "fb-none" }, "None yet."),
        h("h4", null, "Add" + (full ? " (eight at most)" : "")), adds));
      if (focusK !== null) { const first = document.getElementById(id + "p" + focusK + "-0"); if (first) first.focus(); }
    }

    function openData() {
      if (!S.b || !S.view) return;
      const b = S.b, to = Math.min(b.n, Math.ceil(S.view.to)), from = Math.max(0, Math.floor(S.view.from), to - GEO.ROWS), rows = [];
      for (let i = to - 1; i >= from; i--) rows.push(h("tr", null, h("th", { scope: "row" }, timeText(b.t[i])), h("td", null, px2(b.o[i])), h("td", null, px2(b.h[i])), h("td", null, px2(b.l[i])), h("td", null, px2(b.c[i])), h("td", null, fin(b.v[i]) ? F.num(b.v[i]) : UI.DASH)));
      dialog(dataDlg, id + "dt", ticker + ", " + SAID[S.tf], h("div", { class: "fb-dlg-b" }, S.far ? lay.table() : null,
        h("p", { class: "fb-none" }, "The " + rows.length + " bars in view, newest first" + (b.unit === "day" ? "." : ", times in TRT."), LUX ? h("br") : null, LUX ? about().join(" · ") : null),
        h("table", { class: "fb-table" }, h("thead", null, h("tr", null, ["Time", "Open", "High", "Low", "Close", "Volume"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, rows))));
    }

    const backdrop = (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); };
    indDlg.addEventListener("click", backdrop);
    dataDlg.addEventListener("click", backdrop);
    canvas.addEventListener("keydown", onKey);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("dblclick", fitted);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    const ro = new ResizeObserver(() => { if (S.b && !canvas.hidden) paint(); });
    ro.observe(plot);
    const running = () => (S.raw.unit === "bar" ? Date.now() / 1000 - S.raw.t[S.raw.n - 1] < SECONDS[S.raw.tf] + 1800 : UI.freshness.market().open);
    const fresh = () => {
      if (S.dead || document.visibilityState !== "visible" || !S.raw || !S.raw.n || !plot.getClientRects().length || legend.contains(document.activeElement)) return;
      if (Date.now() - S.asked < Math.min(300, Math.max(60, SECONDS[S.raw.tf] / 5)) * 1000 || !running()) return;
      cache.delete(S.raw.tf);
      load();
    };
    timer = setInterval(fresh, 30000);
    document.addEventListener("visibilitychange", fresh);

    const first = chosen(S), soon = first && suits(first, S.tf) ? Promise.race([bring(first), new Promise((done) => setTimeout(done, GEO.WAIT))]) : null;
    Promise.all([styled, soon]).then(() => { S.styled = true; if (S.b) paint(); });
    mark();
    chrome();
    load();

    const api = Object.freeze({
      repaint: () => { if (S.b) paint(); },
      setTf,
      scene: () => S.fr,
      scale: () => axis,
      layer: () => lay,
      state: () => ({ levels: S.levels.length, tf: S.tf, ext: S.ext, list: S.list.map((it) => IND.keyOf(it)), n: S.b ? S.b.n : 0, view: S.view ? { from: S.view.from, to: S.view.to } : null, cross: S.cross ? S.cross.i : null, ydom: S.ydom ? S.ydom.slice() : null, layout: S.L, failed: S.failed }),
      destroy: () => {
        S.dead = true;
        for (const l of LAYERS) { if (l.lay) l.lay.destroy(); l.lay = l.met = null; }
        clearInterval(timer);
        ro.disconnect();
        document.removeEventListener("visibilitychange", fresh);
        if (indDlg.open) indDlg.close();
        if (dataDlg.open) dataDlg.close();
        if (barHost) barHost.replaceChildren();
        MOUNTS.delete(host);
        host.replaceChildren();
      },
    });
    MOUNTS.set(host, api);
    return api;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { bars: Object.freeze({ mount, of: (el) => MOUNTS.get(el) || null, pure }) }));
})();
