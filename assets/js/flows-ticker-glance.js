(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.F || !UI.h || !UI.s) return;
  const { F, h, s } = UI;
  const DASH = UI.DASH, MINUS = UI.MINUS, MID = " " + UI.MID + " ";
  const DEALER_CLAUSE = "on the feed's convention (dealers long calls, short puts)";
  const LIVE_GAMMA = Object.freeze({ cover: 0.8, minCells: 3, ratioLo: 0.5, ratioHi: 2 });
  const RANGES = { "1M": 20, "3M": 63, "6M": 126, "1Y": 252 };
  const CARD_W = 184, CARD_H = 66, CARD_TALL = 170, CHART_TALL = 1100, TALL_CARDS = ["volatility", "flow", "positioning", "earnings"];
  const WIDE = typeof document !== "undefined" && Boolean(document.body) && document.body.dataset.design === "2";
  const FWD = 20;
  const RAIL_PLOT_MIN = 236;
  const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const numOr = (...vs) => { for (const v of vs) if (num(v) !== null) return v; return null; };
  const isoOk = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d);
  const okOf = (p) => (p && p.status === "ok" ? p : null);
  const GSIGN = { "-1": UI.MINUS, "1": "+", "0": "" };
  const sgn = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "");
  const tone = (v) => (num(v) === null || v === 0 ? "flat" : v > 0 ? "up" : "down");
  const volPts = (v) => (num(v) === null ? DASH : F.signed(v * 100, 1));
  const f1 = (v) => String(Math.round(v * 10) / 10);
  const CHAR_W = 6;
  const textW = (t) => String(t).length * CHAR_W;
  function wrapWords(text, maxW) {
    const per = Math.max(6, Math.floor(maxW / CHAR_W));
    const lines = [];
    let cur = "";
    for (const w of String(text).split(/\s+/).filter(Boolean)) {
      if (!cur) cur = w;
      else if ((cur + " " + w).length <= per) cur += " " + w;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function textLines(g, x, y, text, maxW, cls) {
    const lines = wrapWords(text, maxW);
    const y0 = y - (lines.length - 1) * 6;
    lines.forEach((t, i) => s("text", { x, y: y0 + i * 12, "text-anchor": "middle", class: cls, text: t }, g));
    return lines.length;
  }
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
  let uid = 0;

  const EVIDENCE = {
    flip: /^options\.(engine\.level\.(flip|strikeSumCrossing)|state$)/,
    walls: /^options\.engine\.level\.(callWall|putWall|maxPain|magnet)/,
    gamma: /^options\.engine\.(gex|dealer|hedge)\.|^options\.engine\.level\.flowPeak/,
    cone: /^options\.engine\.(move\.(?!event)|iv\.cm|carry)/,
    event: /^options\.engine\.(move\.event|event\.)|^(events|earnings)\./,
    signal: /^(options\.(score|conviction|fam)|signal\.)/,
    volatility: /^options\.engine\.(iv|vrp|skew|term|rv|garch)\./,
    flow: /^(flow\.|options\.flow)/,
    positioning: /^positioning\./,
    earnings: /^options\.engine\.(move\.event|event\.)|^(events|earnings)\./,
    range: /^(price|context|peers)\./,
  };
  const MARK_ORDER = ["flip", "event", "gamma", "walls", "cone"];
  const normId = (id) => String(id || "").replace(/^dossier:[^/]*\//, "");
  const citeId = (c) => (typeof c === "string" ? c : c && typeof c.id === "string" ? c.id : "");

  function claimsOf(reading, given) {
    if (Array.isArray(given)) return given.slice(0, 6).map((c, i) => ({ id: String(c.id || i + 1), cites: (c.cites || []).map(citeId).map(normId).filter(Boolean) }));
    const sec = reading && reading.sections;
    if (!sec || typeof sec !== "object") return [];
    const items = [sec.now].concat(sec.drivers || [], sec.tensions || [], sec.watch || []).filter((x) => x && Array.isArray(x.cites) && x.cites.length);
    return items.slice(0, 4).map((x, i) => ({ id: String(i + 1), cites: x.cites.map(citeId).map(normId).filter(Boolean) }));
  }
  function evidence(claims) {
    const by = {};
    for (const k of Object.keys(EVIDENCE)) by[k] = claims.filter((c) => c.cites.some((id) => EVIDENCE[k].test(id))).map((c) => c.id);
    const mark = {};
    for (const c of claims) {
      const layer = MARK_ORDER.find((k) => by[k].includes(c.id));
      if (layer) mark[c.id] = layer;
    }
    return { by, mark };
  }

  function candles(card) {
    const c = card && card.panels && card.panels.context;
    if (!c || !Array.isArray(c.candles)) return [];
    const keys = Array.isArray(c.candleKeys) ? c.candleKeys : ["date", "open", "high", "low", "close", "volume"];
    const ix = (k) => keys.indexOf(k);
    return c.candles.filter((r) => Array.isArray(r) && isoOk(r[ix("date")]) && num(r[ix("close")]) !== null)
      .map((r) => ({ d: r[ix("date")], c: r[ix("close")], h: r[ix("high")], l: r[ix("low")] })).sort((a, b) => (a.d < b.d ? -1 : 1));
  }
  function spotOf(card) {
    const P = (card && card.panels) || {};
    const pick = (p) => (p && p.status === "ok" ? num(p.spot) : null);
    const c = candles(card);
    return numOr(pick(P.pricedMove), pick(P.levels), pick(P.gamma), card.engine && card.engine.spot, c.length ? c[c.length - 1].c : null, card.u && card.u.px);
  }
  function levelsOf(card) {
    const L = okOf(card.panels && card.panels.levels);
    const out = {};
    if (L && Array.isArray(L.levels)) {
      for (const l of L.levels) {
        if (!l || num(l.px) === null) continue;
        const kind = l.kind === "zero_gamma" ? "gamma_flip" : l.kind;
        if (kind === "gamma_flip" && out.gamma_flip && l.kind !== "zero_gamma") continue;
        out[kind] = { kind, px: l.px };
      }
    }
    if (!out.gamma_flip && num(card.gammaFlip) !== null) out.gamma_flip = { kind: "gamma_flip", px: card.gammaFlip };
    if (!out.gamma_flip && num(card.zeroGamma) !== null) out.gamma_flip = { kind: "gamma_flip", px: card.zeroGamma };
    return out;
  }
  const LEVEL_NAMES = { call_wall: "Call wall", put_wall: "Put wall", max_pain: "Max pain", gamma_flip: "Flip" };
  const LEVEL_KINDS = [["call_wall", "Call"], ["max_pain", "Pain"], ["put_wall", "Put"], ["gamma_flip", "Flip"]];

  function cluster(wants, gap, lo, hi) {
    const place = (c) => { c.top = clamp(c.sum / c.n - (c.n - 1) * gap / 2, lo, Math.max(lo, hi - (c.n - 1) * gap)); };
    const cl = wants.map((w, i) => ({ w, i })).sort((a, b) => a.w - b.w || a.i - b.i).map((o) => ({ idx: [o.i], sum: o.w, n: 1 }));
    cl.forEach(place);
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < cl.length - 1; i++) {
        const a = cl[i], b = cl[i + 1];
        if (a.top + a.n * gap > b.top + 1e-9) {
          const m = { idx: a.idx.concat(b.idx), sum: a.sum + b.sum, n: a.n + b.n };
          place(m);
          cl.splice(i, 2, m);
          again = true;
          break;
        }
      }
    }
    const out = new Array(wants.length);
    for (const c of cl) c.idx.forEach((ix, j) => { out[ix] = c.top + j * gap; });
    return out;
  }

  function stepsFor(tE) {
    const st = [];
    let done = tE === null;
    for (let k = 0; k <= FWD; k++) {
      if (!done && k > tE) { st.push([tE, false], [tE, true]); done = true; }
      st.push([k, tE !== null && k > tE]);
    }
    if (!done) st.push([tE, false], [tE, true]);
    return st;
  }
  function bandOf(S, hi, lo, Hs) {
    if (S === null || !(S > 0) || num(hi) === null || num(lo) === null || !(hi > 0) || !(lo > 0)) return null;
    const up = Math.log(hi / S), dn = Math.log(S / lo);
    return { dUp: up * up / Hs, dDn: dn * dn / Hs, up, dn };
  }
  const SD_OVER_MEAN_ABS = Math.sqrt(Math.PI / 2);
  const EVENT_WHY_SHORT = Object.freeze({ far: "expiries far apart", noisy: "within quote noise", "no-premium": "none in the options" });
  const MIN_REPORTS = 4;
  const KEEP_REPORTS = 12;
  function eventSdQ(E, term) {
    const sd = term && term.eventMove && num(term.eventMove.sd) !== null && term.eventMove.sd > 0 ? term.eventMove.sd : null;
    if (sd !== null) return sd;
    const em = E && E.impliedNext && num(E.impliedNext.em) !== null && E.impliedNext.em > 0 ? E.impliedNext.em : null;
    return em === null ? null : em * SD_OVER_MEAN_ABS;
  }
  function eventSdP(E, pb) {
    if (!pb) return { sd: null, n: 0, why: null };
    const rows = E && Array.isArray(E.events) ? E.events.filter((r) => Array.isArray(r) && isoOk(r[0]) && num(r[3]) !== null && r[3] > -1).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-KEEP_REPORTS) : [];
    if (rows.length < MIN_REPORTS) return { sd: null, n: rows.length, why: "Fewer than " + MIN_REPORTS + " past reports carry a one-day move, so the real-world band takes no step." };
    const second = rows.reduce((a, r) => a + Math.log1p(r[3]) ** 2, 0) / rows.length;
    const extra = Math.max(0, second - (pb.dUp + pb.dDn) / 2);
    if (!(extra > 0)) return { sd: null, n: rows.length, why: "Past reports moved no more than an ordinary day, so the real-world band takes no step." };
    return { sd: Math.sqrt(extra), n: rows.length, why: null };
  }
  function coneOf(S, b, jump, tE) {
    const J = num(jump) === null ? 0 : jump;
    return stepsFor(tE).map(([hh, ev]) => {
      const sUp = Math.sqrt(hh * b.dUp + (ev ? J * J : 0)), sDn = Math.sqrt(hh * b.dDn + (ev ? J * J : 0));
      return { h: hh, up: S * Math.exp(sUp), lo: S * Math.exp(-sDn), sUp, sDn };
    });
  }

  function termRows(card, X) {
    const P = card.panels || {};
    const term = okOf(X.term), vc = okOf(P.volContext), sk = okOf(P.skewTerm);
    const lists = [
      term && Array.isArray(term.expiries) ? term.expiries.filter((r) => num(r.dte) !== null && num(r.iv) !== null && r.dte > 0).map((r) => ({ d: r.dte, v: r.iv })) : [],
      vc && vc.term && vc.term.status === "ok" && Array.isArray(vc.term.rows) ? vc.term.rows.filter((r) => num(r.dte) !== null && num(r.vol) !== null && r.dte > 0).map((r) => ({ d: r.dte, v: r.vol })) : [],
      sk && Array.isArray(sk.points) ? sk.points.filter((p) => num(p.atmIv) !== null && p.days > 0).map((p) => ({ d: p.days, v: p.atmIv })) : [],
    ];
    const rows = lists.find((l) => l.length > 1) || [];
    return rows.slice().sort((a, b) => a.d - b.d);
  }
  const NO_CLOCK = { start: null, end: null, exact: false, at: () => null };
  const pathClock = (path) => { const q = window.FlowsQuant; return q && typeof q.pathClock === "function" ? q.pathClock(path) : NO_CLOCK; };
  function flowSeries(card, x) {
    const tp = x.tape && x.tape.prem && x.tape.prem.status === "ok" && Array.isArray(x.tape.prem.t) && x.tape.prem.t.length > 1 ? x.tape.prem : null;
    if (tp) {
      return { p: tp.net.map(num), t0: F.time(tp.t[0], false), t1: F.time(tp.t[tp.t.length - 1]), net: num(tp.net[tp.net.length - 1]), nd: Array.isArray(tp.nd) ? num(tp.nd[tp.nd.length - 1]) : null };
    }
    const path = okOf((card.panels || {}).path);
    if (path && Array.isArray(path.series)) {
      const ser = path.series.filter(Array.isArray);
      const ck = pathClock(path);
      return { p: ser.map((r) => num(r[1])), t0: ck.start === null ? null : F.time(ck.start, false), t1: ck.end === null ? null : F.time(ck.end), net: num(path.netPremium), nd: num(path.netDelta) };
    }
    return null;
  }

  const quant = () => {
    const q = window.FlowsQuant;
    return q && typeof q.sliceFromSummary === "function" && typeof q.sliceVolK === "function" && typeof q.skewMetrics === "function" && typeof q.smileGate === "function" ? q : null;
  };
  const MSTATE = { curve: ["fit", "QUOTED CURVE"], "svi-af": ["fit", "SVI, ARB-FREE"], essvi: ["fit", "ESSVI"], "essvi-interp": ["fit", "ESSVI, INTERPOLATED"], svi: ["fit", "FITTED SVI"], "svi-repaired": ["repaired", "SVI, REPAIRED"], ssvi: ["fit", "FITTED SSVI"], mixture: ["fit", "FITTED MIXTURE"], flat: ["none", "NO FIT"] };
  const QUOTE_SPAN = [0.4, 1.8];
  const HELD = { bound: "KINKED FIT", thin: "FEW QUOTES", loose: "LOOSE FIT", flat: "NO FIT", none: "NO FIT" };
  const fitSaid = (r) => (r.state === "none" ? r.label.toLowerCase() : "fitted");

  const dayMs = (d) => Date.parse(String(d).slice(0, 10) + "T12:00:00Z");
  const daysBetween = (a, b) => Math.round((dayMs(b) - dayMs(a)) / 86400000);
  function sessionsBetween(a, b) {
    let k = 0;
    const d = new Date(dayMs(a)), e = dayMs(b);
    while (d.getTime() < e) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) k++; }
    return k;
  }
  const measuredGrid = (a) => Array.isArray(a) && a.some((r) => Array.isArray(r) && r.some((v) => num(v) !== null));

  function liveColumn(row, strikes, basis, gs) {
    if (!gs || !(gs.expiries instanceof Map) || basis !== "book" || !row.gamma) return null;
    const col = gs.expiries.get(row.expiry);
    if (!col) return { why: "the feed has sent no live row for this expiry yet" };
    let had = 0, hit = 0, sumL = 0, sumN = 0, at = null;
    const gamma = strikes.map((K, i) => {
      const v = K === null ? null : col.get(K);
      const lv = v && num(v.oi) !== null ? v.oi : null;
      if (row.gamma[i] !== null) {
        had++;
        if (lv !== null) { hit++; sumL += Math.abs(lv); sumN += Math.abs(row.gamma[i]); }
      }
      if (lv !== null && num(v.at) !== null && (at === null || v.at > at)) at = v.at;
      return lv;
    });
    if (had < LIVE_GAMMA.minCells || hit < LIVE_GAMMA.cover * had) return { why: "the live read covers " + hit + " of the card's " + had + " strikes so far" };
    const r = sumN > 0 ? sumL / sumN : null;
    if (r === null || r < LIVE_GAMMA.ratioLo || r > LIVE_GAMMA.ratioHi) return { why: "its scale is " + (r === null ? DASH : F.num(r, false, 2)) + " times the nightly book's, outside one half to two", r };
    return { gamma, at, n: hit, of: had, r };
  }

  function expiryModel(card, q, gs) {
    const P = (card && card.panels) || {};
    const eng = card && card.engine && Array.isArray(card.engine.expiries) ? card.engine.expiries.filter((e) => e && isoOk(e.expiry)) : [];
    const sf = okOf(P.surface);
    const grid = sf && Array.isArray(sf.strikes) && sf.strikes.length && Array.isArray(sf.expiries) ? sf : null;
    const asOf = card && isoOk(card.sessionDate) ? card.sessionDate.slice(0, 10) : grid && isoOk(grid.asOf) ? grid.asOf.slice(0, 10) : null;
    const book = grid && grid.oi && measuredGrid(grid.oi.gamma) ? grid.oi.gamma : null;
    const traded = grid && measuredGrid(grid.grid) ? grid.grid : null;
    const cells = book || traded;
    const basis = book ? "book" : traded ? "traded" : null;
    const strikes = grid ? grid.strikes.map(num) : [];
    const why = {};
    if (!grid) why.gamma = P.surface && P.surface.reason ? String(P.surface.reason) : "The card carries no gamma by strike and expiry.";
    else if (!basis) why.gamma = "No strike and expiry pair carried gamma.";
    if (!eng.length) why.smile = "The card carries no fitted smile.";
    else if (!q) why.smile = "The smile reader did not load.";
    const byDate = new Map(eng.map((e) => [e.expiry.slice(0, 10), e]));
    const gridDates = grid ? grid.expiries.map((d) => String(d).slice(0, 10)) : [];
    const dates = [...new Set(gridDates.filter(isoOk).concat(eng.map((e) => e.expiry.slice(0, 10))))].sort();
    const ivs = okOf(P.ivSurface);
    const rows = [];
    dates.forEach((d) => {
      const gj = gridDates.indexOf(d);
      const e = byDate.get(d) || null;
      const sm = e && e.smile && typeof e.smile === "object" ? e.smile : null;
      const gate = sm && q ? q.smileGate(sm) : null;
      const held = gate && !gate.sound ? HELD[gate.state] || HELD.none : null;
      const kind = sm && sm.method === "curve" && sm.bent === true ? sm.base : sm && sm.method, st = held ? ["none", held] : MSTATE[kind] || ["none", "NO FIT"];
      const dte = e && num(e.dte) !== null ? e.dte : asOf ? daysBetween(asOf, d) : null;
      if (dte === null || dte <= 0) return;
      const sessions = e && num(e.sessions) !== null ? e.sessions : asOf ? sessionsBetween(asOf, d) : null;
      const T = e && num(e.T) > 0 ? e.T : null;
      const atm = sm && num(sm.atmIv) > 0 ? sm.atmIv : null;
      const bands = q && e && typeof q.readBands === "function" ? q.readBands(e.bands) : [];
      const quotes = bands.map((b) => [b.K, (b.lo + b.hi) / 2]);
      if (!bands.length && ivs && Array.isArray(ivs.expiries) && Array.isArray(ivs.strike) && Array.isArray(ivs.iv)) {
        const c = ivs.expiries.findIndex((x) => x && String(x.expiry).slice(0, 10) === d);
        if (c >= 0) ivs.iv.forEach((r, ri) => { const v = num(r && r[c]), K = num(ivs.strike[ri] && ivs.strike[ri][c]); if (v !== null && v > 0 && K !== null) quotes.push([K, v]); });
      }
      rows.push({
        j: rows.length, col: gj, expiry: d, dte, sessions, T, atm, F: e && e.forward ? num(e.forward.F) : null, method: sm ? sm.method : null, shape: sm ? sm.base || sm.method : null, q: sm && sm.q && typeof sm.q === "object" ? sm.q : null, state: st[0], label: st[1], gate: gate ? gate.state : null, sound: !!(gate && gate.sound), held: st[0] === "none" ? st[1].toLowerCase() : null, heldWhy: gate && !gate.sound ? gate.why : null,
        slice: q && e && st[0] !== "none" ? q.sliceFromSummary(e) : null,
        sd: atm !== null && T !== null ? atm * Math.sqrt(T) : null,
        gamma: cells && gj >= 0 ? strikes.map((_, i) => num(cells[i] && cells[i][gj])) : null,
        quotes, bands, share: sm && sm.twoSided > 0 ? num(sm.fitInTwoSided) : null, two: sm ? num(sm.twoSided) : null, eng: sm ? { rr25: num(sm.rr25), bf25: num(sm.bf25), rmse: num(sm.rmseIvPts), n: num(sm.n), minG: sm.checks ? num(sm.checks.minG) : null } : null,
      });
    });
    let liveAt = null;
    for (const r of rows) {
      const lc = liveColumn(r, strikes, basis, gs);
      if (!lc) continue;
      if (lc.gamma) {
        r.gamma = lc.gamma;
        r.live = { at: lc.at, n: lc.n, of: lc.of, r: lc.r };
        if (lc.at !== null && (liveAt === null || lc.at > liveAt)) liveAt = lc.at;
      } else r.liveWhy = lc.why;
    }
    const mags = [];
    for (const r of rows) if (r.gamma) for (const g of r.gamma) if (g !== null && g !== 0) mags.push(Math.abs(g));
    mags.sort((a, b) => a - b);
    const cap = mags.length ? mags[Math.min(mags.length - 1, Math.round(0.98 * (mags.length - 1)))] : null;
    return { rows, strikes, basis, cap, why, asOf, q, liveAt, spot: spotOf(card || {}), levels: levelsOf(card || {}) };
  }
  const MONTH = typeof document !== "undefined" && document.querySelector('i[data-layer="odds"]') ? 30 : null;
  const monthOut = (rows) => {
    const list = MONTH === null ? [] : rows.filter((r) => r.sound === true && r.dte >= 7 && r.dte <= 60 && Number.isFinite(r.sessions) && Array.isArray(r.gamma) && r.gamma.some((g) => Number.isFinite(g) && g !== 0));
    return list.length ? list.reduce((a, b) => (Math.abs(b.sessions - MONTH) < Math.abs(a.sessions - MONTH) ? b : a)).expiry : null;
  };
  const defaultExpiry = (rows) => {
    const month = monthOut(rows);
    if (month) return month;
    const q = quant();
    const r = q && typeof q.openingExpiry === "function" ? q.openingExpiry(rows) : rows.find((x) => x.dte >= 7) || rows[rows.length - 1];
    return r ? r.expiry : null;
  };
  function skewOf(row, q) {
    if (!row || row.state === "none" || !row.slice || !q) return null;
    if (row.sk !== undefined) return row.sk;
    let k = null;
    try { k = q.skewMetrics(row.slice); } catch (e) { k = null; }
    const atm = (() => { try { return num(q.sliceVolK(row.slice, 0)); } catch (e) { return null; } })();
    row.sk = k && k.strikes ? { Kp: k.strikes.put25, Kc: k.strikes.call25, ivp: k.vols.put25, ivc: k.vols.call25, rr: k.rr25, bf: k.bf25, atm } : null;
    return row.sk;
  }
  function smileAt(row, q, K) {
    if (!row || row.state === "none" || !row.slice || !q || !(row.F > 0) || !(K > 0)) return null;
    try { return num(q.sliceVolK(row.slice, Math.log(K / row.F))); } catch (e) { return null; }
  }
  const nearestStrike = (xp, K) => {
    let b = -1;
    xp.strikes.forEach((k, i) => { if (k !== null && (b < 0 || Math.abs(k - K) < Math.abs(xp.strikes[b] - K))) b = i; });
    return b;
  };

  function reportOf(card, E) {
    const u = (card && card.u) || {};
    const g = card && card.gate && isoOk(card.gate.earnings) ? card.gate.earnings : null;
    const nx = E && E.next && isoOk(E.next.d) ? E.next : null;
    const sess = nx && num(nx.sessions) !== null ? nx.sessions : num(u.ed);
    const d = nx ? nx.d : g;
    if (d === null && sess === null) return null;
    return { d, sessions: sess, history: !!E, src: nx ? "card" : g ? "gate" : "screen" };
  }

  function model(card, range, x) {
    x = x && typeof x === "object" ? x : {};
    const P = (card && card.panels) || {};
    const X = x.cardX && typeof x.cardX === "object" ? x.cardX : {};
    const why = {};
    const N = RANGES[range] || RANGES["1M"];
    const S = spotOf(card || {});
    const hist = candles(card).slice(-(N + 1)).map((r) => ({ d: r.d, c: r.c }));
    if (hist.length && S !== null && hist[hist.length - 1].d === card.sessionDate) hist[hist.length - 1].c = S;
    if (hist.length < 2 || S === null) why.price = "The card carries no price history.";
    const pm = okOf(P.pricedMove) || {};
    if (!okOf(P.pricedMove)) why.q = "The card carries no priced move, so there is no cone.";
    const Hs = num(pm.sessions) || 10;
    const qb = bandOf(S, pm.impliedHigh, pm.impliedLow, Hs);
    const pb = bandOf(S, pm.realizedHigh, pm.realizedLow, Hs);
    if (okOf(P.pricedMove) && !qb) why.q = "The priced move carries no implied range.";
    if (okOf(P.pricedMove) && !pb) why.p = "The priced move carries no realised range.";
    const E = X.earnings && (X.earnings.status === "ok" || X.earnings.status === "thin") ? X.earnings : null;
    const nx = E && E.next && isoOk(E.next.d) && num(E.next.sessions) !== null && E.next.sessions >= 1 && E.next.sessions <= FWD ? E.next : null;
    const term = okOf(X.term);
    const em = eventSdQ(E, term);
    const eventP = eventSdP(E, pb);
    let event = null;
    if (nx) {
      const w = String(nx.when || "");
      const tE = Math.min(FWD, nx.sessions + (/post|after|amc|close/i.test(w) ? 0.5 : /pre|before|bmo|open/i.test(w) ? -0.5 : 0));
      event = { d: nx.d, sessions: nx.sessions, h: tE, when: /post|after|amc|close/i.test(w) ? "after the close" : /pre|before|bmo|open/i.test(w) ? "before the open" : null, q: em, p: eventP.sd, n: eventP.n };
      if (eventP.sd === null) why.eventP = eventP.why;
    } else {
      const rp = reportOf(card, E);
      why.event = rp && rp.sessions !== null && rp.sessions > FWD ? "The next report is " + plural(rp.sessions, "session") + " away, past the month shown."
        : rp ? "A report is " + (rp.sessions === null ? "due" : plural(rp.sessions, "session") + " away") + (rp.d ? " on " + F.day(rp.d) : "") + "; the card holds no report calendar to step the bands with."
        : E ? "No report inside the next " + FWD + " sessions." : "The card carries no earnings calendar for this name.";
    }
    const tE = event ? event.h : null;
    const q = qb ? coneOf(S, qb, event ? event.q : null, tE) : null;
    const p = pb ? coneOf(S, pb, event ? event.p : null, tE) : null;
    const end = (c) => (c ? (c[c.length - 1].sUp + c[c.length - 1].sDn) / 2 : null);
    const lv = levelsOf(card || {});
    const levels = LEVEL_KINDS.map(([kind, label]) => (lv[kind] && S !== null && Math.abs(lv[kind].px / S - 1) <= 0.12 ? { kind, label, px: lv[kind].px } : null)).filter(Boolean);
    for (const [kind, label] of LEVEL_KINDS) if (!lv[kind] || (S !== null && Math.abs(lv[kind].px / S - 1) > 0.12)) why[kind] = lv[kind] ? label + " is more than 12% from spot." : "The card carries no " + label.toLowerCase() + " level.";
    const xp = expiryModel(card || {}, quant(), x.gs || null);
    const sel = x.expiry && xp.rows.some((r) => r.expiry === x.expiry) ? x.expiry : defaultExpiry(xp.rows);
    const vals = hist.map((r) => r.c).concat(S === null ? [] : [S], levels.map((l) => l.px));
    for (const c of [q, p]) if (c) { const e = c[c.length - 1]; if (Math.abs(Math.log(e.up / S)) < 0.25 && Math.abs(Math.log(S / e.lo)) < 0.25) vals.push(e.up, e.lo); }
    if (S !== null) for (const r of xp.rows) if (r.sd !== null && r.sd < 0.25 && r.sessions !== null && r.sessions <= FWD) vals.push(S * Math.exp(r.sd), S * Math.exp(-r.sd));
    let y0 = vals.length ? Math.min(...vals) : 0, y1 = vals.length ? Math.max(...vals) : 1;
    const pad = (y1 - y0) * 0.06 || (S || 1) * 0.01;
    y0 -= pad; y1 += pad;
    const last = num(x.last) > 0 ? x.last : null;
    if (x.dom) { y0 = Math.min(y0, x.dom[0]); y1 = Math.max(y1, x.dom[1]); }
    if (last !== null && (last < y0 || last > y1)) { const lp = (y1 - y0) * 0.06; y0 = Math.min(y0, last - lp); y1 = Math.max(y1, last + lp); }
    const axis = x.cdl && x.axis && num(x.axis.top) !== null && num(x.axis.bottom) !== null && x.axis.bottom > x.axis.top ? x.axis : null;
    if (x.cdl) { const rd = railDomain(S, xp.rows.find((r) => r.expiry === sel) || null, xp); if (rd) { y0 = rd[0]; y1 = rd[1]; } }
    const reg = card.regime || {};
    const gp = okOf(P.gamma);
    const bars = gp && Array.isArray(gp.bars) ? gp.bars.filter((b) => b && num(b.k) !== null && num(b.g) !== null && b.k >= y0 && b.k <= y1).sort((a, b) => a.k - b.k).map((b) => ({ k: b.k, g: b.g })) : [];
    if (!bars.length) why.gamma = gp ? "No strike carried gamma inside the drawn range." : "The card carries no gamma by strike.";
    const book = numOr(reg.bookGamma, reg.netGamma);
    const so = okOf(P.scoreOverlay);
    const byDay = new Map();
    if (so && Array.isArray(so.rows)) for (const r of so.rows) if (isoOk(r.d) && num(r.score) !== null) byDay.set(r.d, r.score);
    if (isoOk(card.sessionDate) && num(card.score) !== null && !byDay.has(card.sessionDate)) byDay.set(card.sessionDate, card.score);
    const scoreRows = hist.map((r) => ({ d: r.d, v: byDay.has(r.d) ? byDay.get(r.d) : null }));
    const hasScore = scoreRows.some((r) => r.v !== null);
    if (!hasScore) why.score = "The card carries no score history for these sessions.";
    return { range: RANGES[range] ? range : "1M", N: hist.length - 1, F: FWD, S, hist, Hs, q, p, qEnd: end(q), pEnd: end(p), event, levels, y0, y1, bars, book, bookSide: reg.label === "short" ? "short" : reg.label === "long" ? "long" : null,
      flipSide: reg.crossingSide || null, score: { rows: scoreRows, has: hasScore }, why, ticker: card.ticker, sessionDate: card.sessionDate, xp, sel, last, cdl: !!x.cdl, axis };
  }

  function railDomain(S, row, xp) {
    if (!(num(S) > 0)) return null;
    const sd = row && num(row.sd) > 0 ? row.sd : null;
    const k = sd === null ? 0.15 : clamp(2.25 * sd, 0.04, 0.45);
    let lo = -k, hi = k;
    if (row && Array.isArray(row.gamma) && xp && Array.isArray(xp.strikes)) {
      let mx = 0;
      xp.strikes.forEach((K, i) => { const g = row.gamma[i]; if (num(K) > 0 && num(g) !== null) mx = Math.max(mx, Math.abs(g)); });
      const cap = sd === null ? 0.3 : clamp(4 * sd, 0.08, 0.6);
      if (mx > 0) xp.strikes.forEach((K, i) => {
        const g = row.gamma[i];
        if (!(num(K) > 0) || num(g) === null || Math.abs(g) < 0.15 * mx) return;
        const z = Math.log(K / S);
        if (Math.abs(z) <= cap) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
      });
    }
    const pad = (hi - lo) * 0.05;
    return [S * Math.exp(lo - pad), S * Math.exp(hi + pad)];
  }

  function layout(m, W, H) {
    const narrow = W < 520;
    const cdl = !!m.cdl, ax = cdl ? m.axis : null;
    const rows = m.xp ? m.xp.rows : [];
    const gW = clamp(Math.round(W * 0.15), 80, 150), sW = clamp(Math.round(W * 0.2), 104, 230), RG = 8, LW = 64;
    const railW = LW + gW + sW + 2 * RG + 6;
    const rail = rows.length > 0 && !narrow && W - railW - 44 >= (window.FlowsUI.lux ? 196 : RAIL_PLOT_MIN);
    const stack = rows.length > 0 && !rail;
    const phone = narrow || stack;
    const hasProf = !phone && !rail && !cdl && m.bars.length > 0;
    const profW = hasProf ? clamp(Math.round(W * 0.1), 56, 128) : 0;
    const labelW = phone || rail || cdl ? 0 : 80;
    const XL = narrow ? 6 : 44;
    const XR = Math.round(W - (rail ? railW : phone ? 8 : (hasProf ? profW + 14 : 0) + labelW + 8));
    const nb = Math.max(1, m.N);
    const ffrac = Math.max(FWD / (nb + FWD), 0.3);
    const XT = XL + (XR - XL) * (1 - ffrac);
    const top = ax ? ax.top : rail ? 26 : 8;
    const RA = cdl ? 58 : 0;
    const strip = !narrow && !cdl && m.score.has;
    const sh = strip ? clamp(Math.round(H * 0.2), 44, 90) : 0;
    const plotB = ax ? (num(ax.foot) !== null && ax.foot > ax.top ? ax.foot : ax.bottom) : H - 18 - (strip ? sh : 0) - 6 - (rail && !strip ? 12 : 0);
    const y = (v) => top + (m.y1 - v) * (plotB - top) / (m.y1 - m.y0);
    const xb = (i) => XL + (XT - XL) * i / nb;
    const xf = (t) => XT + (XR - XT) * t / FWD;
    const clampY = (v) => clamp(v, top, plotB);
    const poly = (c, k) => c.map((o) => [xf(o.h), clampY(y(o[k]))]);
    const out = { phone, narrow, stack, W, H, XL, XR, XT, top, plotB, profW, labelW, y, xb, xf, strip, hasProf, rail: null, cdl, cw: rail ? XR + LW : W,
      footH: ax && num(ax.footH) > 0 ? ax.footH : 22, frame: ax && num(ax.frame) !== null ? ax.frame : Math.max(0, top - 26) };
    if (rail) { const g0 = XR + LW + RG, g1 = g0 + gW, s0 = g1 + RG, s1 = W - 6 - RA; out.rail = { lx: XR + 10, g0, g1, s0, s1, gW, sW: s1 - s0, ra: cdl ? W - RA : null, rw: RA }; }
    if (m.q && !cdl) out.q = { up: poly(m.q, "up"), lo: poly(m.q, "lo") };
    if (m.p && !cdl) out.p = { up: poly(m.p, "up"), lo: poly(m.p, "lo") };
    const gap = 14;
    const items = m.levels.map((l) => ({ kind: l.kind, text: l.label + " " + F.px(l.px), px: l.px })).concat(m.S === null ? [] : [{ kind: "spot", text: (m.last ? "Last " : "Spot ") + F.px(m.last || m.S), px: m.last || m.S }]);
    const lab = phone || cdl ? [] : items;
    const ys = cluster(lab.map((l) => y(l.px) + 3.5), gap, top + 8, plotB);
    out.labels = lab.map((l, i) => ({ kind: l.kind, text: l.text, want: y(l.px) + 3.5, y: ys[i], ly1: y(l.px), ly2: ys[i] - 4 }));
    out.levelY = Object.fromEntries(items.map((l) => [l.kind, y(l.px)]));
    if (hasProf) {
      const mx = Math.max(...m.bars.map((b) => Math.abs(b.g)));
      let pitch = Infinity;
      for (let i = 1; i < m.bars.length; i++) pitch = Math.min(pitch, Math.abs(y(m.bars[i].k) - y(m.bars[i - 1].k)));
      const th = clamp(pitch * 0.8, 1.5, 6);
      out.profX = XR + 12;
      out.bars = m.bars.map((b) => ({ k: b.k, g: b.g, y: y(b.k) - th / 2, h: th, w: Math.abs(b.g) / mx * profW * 0.95 })).filter((b) => b.y >= top + 26);
    } else out.bars = [];
    if (strip) {
      const stripTop = plotB + 36, bottom = H - 6;
      const mid = (stripTop + bottom) / 2, half = (bottom - stripTop) / 2;
      const mxs = Math.max(30, ...m.score.rows.map((r) => (r.v === null ? 0 : Math.abs(r.v))));
      const k = (half - 2) / mxs;
      const bw = clamp((XT - XL) / nb * 0.5, 1.5, 8);
      out.score = { mid, k, bw, capY: plotB + 30, bars: m.score.rows.map((r, i) => (r.v === null ? null : { i, x: xb(i) - bw / 2, y: r.v >= 0 ? mid - r.v * k : mid, h: Math.max(1, Math.abs(r.v) * k), v: r.v })) };
    }
    out.xs = m.hist.map((_, i) => xb(i)).concat(Array.from({ length: FWD }, (_, i) => xf(i + 1)));
    return out;
  }

  function calendar() {
    const el = document.getElementById("ftCal");
    const list = el && typeof el.dataset.sessions === "string" ? el.dataset.sessions.split(",").filter(isoOk) : [];
    return list;
  }
  function dateAt(m, t) {
    const last = m.hist.length ? m.hist[m.hist.length - 1].d : null;
    if (!last) return null;
    const from = last.slice(0, 10);
    const cal = calendar();
    const known = cal.length && cal[0] <= from ? cal.filter((x) => x > from) : [];
    const ahead = Math.min(t, known.length);
    if (ahead === t && t > 0) return known[t - 1];
    const d = new Date((ahead > 0 ? known[ahead - 1] : from) + "T12:00:00Z");
    for (let k = ahead; k < t;) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) k++; }
    return d.toISOString().slice(0, 10);
  }

  function readout(m, i) {
    const n = m.hist.length;
    if (i < 0 || i >= n + FWD) return "";
    if (i < n) {
      const r = m.hist[i], prev = i > 0 ? m.hist[i - 1].c : null, sc = m.score.rows[i] ? m.score.rows[i].v : null;
      return [F.day(r.d), F.px(r.c), prev ? F.pct(r.c / prev - 1, 2, true) : null, sc === null ? null : "score " + F.signed(sc)].filter(Boolean).join(MID);
    }
    const t = i - n + 1;
    const at = (cone, k) => { if (!cone) return null; let r = cone[0]; for (const o of cone) if (o.h <= t) r = o; return r[k]; };
    const parts = ["+" + plural(t, "session") + " (" + F.day(dateAt(m, t)) + ")"];
    if (m.q) parts.push("Q " + F.px(at(m.q, "lo")) + " " + String.fromCharCode(8211) + " " + F.px(at(m.q, "up")));
    if (m.p) parts.push("P " + F.px(at(m.p, "lo")) + " " + String.fromCharCode(8211) + " " + F.px(at(m.p, "up")));
    if (m.event && Math.abs(m.event.sessions - t) < 1) parts.push("report " + F.day(m.event.d));
    return parts.join(MID);
  }

  function describe(m) {
    const T = m.ticker;
    const out = [];
    if (m.why.price) out.push(T + " price: " + m.why.price);
    else out.push(T + " price over the last " + m.N + " sessions, closing at " + F.px(m.S) + " on " + F.day(m.hist[m.hist.length - 1].d) + ", and the next " + FWD + " sessions.");
    out.push(m.q ? "Options price a range of plus or minus " + F.pct(m.qEnd, 1) + " by session " + FWD + "." : "Options cone: " + m.why.q);
    out.push(m.p ? "The real-world model gives plus or minus " + F.pct(m.pEnd, 1) + "." : "Real-world cone: " + (m.why.p || m.why.q));
    out.push(m.event ? "A report on " + F.day(m.event.d) + (m.event.when ? ", " + m.event.when : "") + " steps " + (m.event.q === null ? (m.event.p === null ? "no band" : "the real-world band") : m.event.p === null ? "the options band" : "both bands") + (m.event.q !== null ? ": options price a one-sigma report move of " + F.pct(m.event.q, 1) : "") + (m.event.p !== null ? ", past reports moved plus or minus " + F.pct(m.event.p, 1) + " beyond an ordinary day (last " + m.event.n + " reports)" : "") + "." + (m.event.p === null && m.why.eventP ? " " + m.why.eventP : "") : m.why.event);
    const lv = m.levels.map((l) => LEVEL_NAMES[l.kind] + " " + F.px(l.px));
    out.push(lv.length ? "Levels: " + lv.join(", ") + "." : "No levels near spot on this card.");
    if (m.xp.rows.length) out.push(railDescribe(m, m.xp.rows.find((r) => r.expiry === m.sel) || null) + (m.cdl ? "" : " Click an expiry tick under the forward axis, or focus one and use the arrow keys, to move the cursor."));
    else out.push("Strike rail: " + (m.xp.why.gamma || m.xp.why.smile || "the card carries no expiries") + ".");
    if (!m.xp.rows.length && !m.cdl) out.push(m.bars.length ? "Dealer gamma by strike is on the right edge: long bars to the right in blue, short bars hatched in orange" + (m.book !== null ? ", book " + F.money(m.book, true) + " per 1%" : "") + ", " + DEALER_CLAUSE + "." : "Dealer gamma by strike: " + m.why.gamma);
    const last = m.score.rows.length ? m.score.rows[m.score.rows.length - 1].v : null;
    out.push(m.score.has ? "Flows score by session under the price" + (last !== null ? ", today " + F.signed(last) : "") + "." : "Flows score: " + m.why.score);
    out.push("Use the left and right arrow keys to move through sessions.");
    return (m.cdl ? out.slice(4, -2) : out).join(" ");
  }

  function ivRank(card) {
    const pm = (card.panels || {}).pricedMove;
    if (!pm || pm.status !== "ok" || num(pm.ivRank) === null || pm.ivRank < 0 || pm.ivRank > 1) return null;
    return pm.ivRank;
  }
  function scoreChange(card) {
    const so = okOf((card.panels || {}).scoreOverlay);
    const rows = so && Array.isArray(so.rows) ? so.rows : [];
    const ix = [];
    rows.forEach((r, i) => { if (num(r && r.score) !== null) ix.push(i); });
    if (ix.length < 2) return null;
    const a = ix[ix.length - 1], b = ix[ix.length - 2];
    return { v: rows[a].score - rows[b].score, gap: a - b };
  }
  const FAMS = [["F", "Flow", true], ["P", "Positioning", true], ["D", "Path", true], ["V", "Volatility", false], ["O", "Quality", false]];
  const famOf = (card, k) => ((k === "V" || k === "O") && (num(card.v) === null ? 1 : card.v) < 2 ? null : num((card.fam || {})[k]));
  const fig = (text, t) => ({ text, tone: t || "flat" });

  function cards(card, x) {
    x = x && typeof x === "object" ? x : {};
    const P = card.panels || {};
    const X = x.cardX && typeof x.cardX === "object" ? x.cardX : {};
    const pm = okOf(P.pricedMove) || {};
    const out = [];

    const score = num(card.score), conv = num(card.conviction);
    const chg = scoreChange(card);
    out.push({ id: "signal", title: "Signal", sub: conv === null ? (score === null ? "" : "no agreement") : "agreement " + conv,
      fig: score === null ? fig(DASH) : fig(F.signed(score), tone(score)), unit: score === null ? "" : "score" + (chg ? ", " + F.signed(chg.v) + " in " + plural(chg.gap, "session") : ""),
      rows: FAMS.map(([k, label, signed]) => { const v = famOf(card, k); return { k: label, v, signed, text: v === null ? DASH : F.num(v, signed) }; }),
      foot: score === null ? "Scored for board names only." : "Volatility is not in the score", missing: score === null });

    const cone = okOf(X.cone), vrp = okOf(X.vrp), skew = okOf(X.skew), sk = okOf(P.skewTerm);
    const iv30 = cone ? numOr(cone.iv30, pm.iv30) : num(pm.iv30);
    const rk = ivRank(card);
    const rows = termRows(card, X);
    const prem = vrp && vrp.exAnte ? vrp.exAnte.vrp : num(pm.vrp);
    const rr = skew ? skew.rr25 : sk ? sk.skew : null;
    const dir = rows.length > 1 ? (rows[rows.length - 1].v > rows[0].v ? "upward term" : rows[rows.length - 1].v < rows[0].v ? "downward term" : "flat term") : null;
    out.push({ id: "volatility", title: "Volatility", sub: "1y IV rank " + (rk === null ? DASH : Math.round(rk * 100)),
      fig: iv30 === null ? fig(DASH) : fig(F.pct(iv30, 1)), unit: iv30 === null ? "" : "IV, 30 days", term: rows, iv30,
      foot: iv30 === null ? "No 30-day implied volatility on the card." : "Over realised " + (num(prem) === null ? DASH : volPts(prem) + " pts") + MID + "skew " + (num(rr) === null ? DASH : volPts(rr)) + MID + (dir || "term " + DASH), missing: iv30 === null,
      parts: { prem: num(prem), skew: num(rr), dir } });

    const fs = flowSeries(card, x);
    const nope = okOf(X.nope);
    const net = fs ? fs.net : null;
    out.push({ id: "flow", title: "Flow", sub: "this session", fig: net === null ? fig(DASH) : fig(F.money(net, true), tone(net)), unit: net === null ? "" : "net premium", series: fs,
      foot: net === null ? "No session flow on the card." : "Net delta " + (fs.nd === null ? DASH : F.num(fs.nd, true)) + MID + "NOPE " + (nope ? F.pct(nope.close, 1, true) : DASH), missing: net === null, parts: { nd: fs ? fs.nd : null, nope: nope ? num(nope.close) : null } });

    const sh = okOf(X.short), svv = sh && okOf(sh.volume), si = sh && sh.interest && num(sh.interest.si) !== null ? sh.interest : null, bo = sh && okOf(sh.borrow);
    const ins = X.insiders && (X.insiders.status === "ok" || X.insiders.status === "quiet") ? X.insiders : null;
    const insV = ins && ins.status === "ok" && num(ins.net90) !== null ? ins.net90 : null;
    const svPath = svv && Array.isArray(svv.path) ? svv.path.filter((r) => isoOk(r[0]) && num(r[1]) !== null).slice(-20) : [];
    const ratio = svv ? num(svv.ratio) : null;
    out.push({ id: "positioning", title: "Positioning", sub: "short volume", fig: ratio === null ? fig(DASH) : fig(F.pct(ratio, 0)), unit: ratio === null ? "" : num(svv.z) === null ? "" : "z " + F.signed(svv.z, 1), path: svPath, mean: svv ? num(svv.mean60) : null,
      foot: ratio === null ? "No short-volume history on this name." : "Float " + (si ? F.pct(si.si, 1) : DASH) + MID + "borrow " + (bo ? F.pct(bo.fee, 2) : DASH) + MID + "insiders " + (insV === null ? DASH : F.money(insV, true)), missing: ratio === null,
      parts: { float: si ? num(si.si) : null, borrow: bo ? num(bo.fee) : null, insiders: insV } });

    const E = X.earnings && (X.earnings.status === "ok" || X.earnings.status === "thin") ? X.earnings : null;
    const nx = E && E.next && isoOk(E.next.d) ? E.next : null;
    const term = okOf(X.term);
    const em = E && E.impliedNext && num(E.impliedNext.em) !== null ? E.impliedNext.em : term && term.eventMove && num(term.eventMove.sd) !== null ? term.eventMove.sd : null;
    const evs = E && Array.isArray(E.events) ? E.events.filter((r) => Array.isArray(r) && isoOk(r[0])).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-8).map((r) => ({ d: r[0], em: num(r[2]), mv: num(r[3]) })) : [];
    const beat = evs.filter((r) => r.mv !== null && r.em !== null && r.em > 0 && Math.abs(r.mv) > r.em).length;
    const absMv = evs.filter((r) => r.mv !== null).map((r) => Math.abs(r.mv)).sort((a, c) => a - c);
    const realised = absMv.length ? (absMv.length % 2 ? absMv[(absMv.length - 1) / 2] : (absMv[absMv.length / 2 - 1] + absMv[absMv.length / 2]) / 2) : null;
    const emWhy = em === null ? (term && term.earnings && nx && term.earnings.date !== nx.d ? "read for " + F.day(term.earnings.date) + " only" : term && term.silent && EVENT_WHY_SHORT[term.silent.eventMove]) || "not on card" : "";
    const both = evs.filter((r) => r.mv !== null && r.em !== null && r.em > 0).length;
    const rp = nx ? null : reportOf(card, E);
    const w = nx ? String(nx.when || "") : "";
    out.push({ id: "earnings", title: "Earnings", sub: /post|after|amc|close/i.test(w) ? "after close" : /pre|before|bmo|open/i.test(w) ? "before open" : nx ? (nx.confirmed ? "confirmed" : "estimated") : "",
      fig: nx ? fig(F.day(nx.d), "warn") : rp ? fig(rp.d ? F.day(rp.d) : rp.sessions + "d", "warn") : fig(DASH), unit: nx ? (num(nx.sessions) === null ? "" : "in " + plural(nx.sessions, "session")) : rp && rp.sessions !== null ? "in " + plural(rp.sessions, "session") : "", events: evs, next: em, bars: evs,
      foot: !nx ? (rp ? "Report " + (rp.d ? "date" : "timing") + " from the nightly screen; no report history on the card." : E ? "No upcoming report on the calendar." : card && (card.depth === "fund" || card.depth === "index") ? "Not applicable to " + (card.depth === "index" ? "an index" : "a fund") + ": it has no earnings." : "Not on the card: no report history for this name.") : "Priced " + (em === null ? DASH + (emWhy ? " " + emWhy : "") : "±" + F.pct(em, 1)) + MID + "realised " + (realised !== null ? "±" + F.pct(realised, 1) : DASH) + MID + (both ? beat + " of " + both + " beat it" : DASH + " beat it"),
      missing: !nx && !rp, parts: { priced: em, realised, beat, of: both, silent: em === null && emWhy !== "not on card" && term && term.silent ? term.silent.eventMove || null : null, why: emWhy } });

    const ctx = okOf(P.context) || {};
    const yr = candles(card).slice(-252);
    const S = spotOf(card);
    const lo = yr.length ? Math.min(...yr.map((r) => r.c)) : null, hi = yr.length ? Math.max(...yr.map((r) => r.c)) : null;
    const pos = num(ctx.week52Pos) !== null ? ctx.week52Pos : hi !== null && hi > lo && S !== null ? (S - lo) / (hi - lo) : null;
    const r63 = yr.length > 63 ? yr[yr.length - 1].c / yr[yr.length - 64].c - 1 : null;
    const cg = okOf(P.congress);
    out.push({ id: "range", title: "Range", sub: "52 weeks", fig: pos === null ? fig(DASH) : fig(F.pct(pos, 0)), unit: pos === null ? "" : "of the way to the high", lo, hi, pos, closes: yr.map((r) => r.c),
      chips: [["1W", num(ctx.r5)], ["1M", num(ctx.r21)], ["3M", r63]].map(([l, v]) => ({ k: l, v, text: v === null ? DASH : F.pct(v, 1, true), tone: tone(v) })),
      foot: pos === null ? "No 52-week range on the card." : "Congress " + (cg ? plural(cg.buys || 0, "buy") + MID + plural(cg.sells || 0, "sell") : card && (card.depth === "fund" || card.depth === "index") ? "n/a for funds" : "not on card") + (card.sector ? MID + card.sector : ""), missing: pos === null, parts: { congress: cg ? [cg.buys || 0, cg.sells || 0] : null } });
    return out;
  }

  const niceTicks = (a, b, n) => {
    const raw = (b - a) / n, mag = 10 ** Math.floor(Math.log10(raw)), r = raw / mag;
    const step = (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * mag;
    const t = [];
    for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) t.push(+v.toFixed(6));
    return t;
  };
  const poly = (pts) => pts.map((p) => f1(p[0]) + "," + f1(p[1])).join(" ");
  const path = (pts) => "M" + pts.map((p) => f1(p[0]) + "," + f1(p[1])).join("L");
  const cls = (n) => ({ class: n });
  const MARK_STEP = 24, MARK_CLEAR = 6;
  const MARK_TONE = { 1: "ftg-mk-1", 2: "ftg-mk-2", 3: "ftg-mk-3", 4: "ftg-mk-4" };

  function emit(id, source) {
    document.dispatchEvent(new CustomEvent("ft:focus", { bubbles: true, detail: { id, source } }));
  }

  function drawChart(m, W, H, st) {
    const L = layout(m, W, H);
    const svg = s("svg", { class: "ftg-svg", width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img", tabindex: L.cdl ? -1 : 0, "aria-label": L.cdl ? m.ticker + " dealer gamma by strike and the smile for the chosen expiry, on the price chart's scale" : m.ticker + " price, the priced range and the real-world range, with levels and dealer gamma", focusable: L.cdl ? "false" : "true" });
    const id = "ftg" + ++uid;
    const defs = s("defs", null, svg);
    const pg = s("linearGradient", { id: id + "p", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    s("stop", { offset: 0, class: "ftg-st-px", "stop-opacity": 0.16 }, pg);
    s("stop", { offset: 1, class: "ftg-st-px", "stop-opacity": 0 }, pg);
    const qg = s("linearGradient", { id: id + "q", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    s("stop", { offset: 0, class: "ftg-st-q", "stop-opacity": 0.04 }, qg);
    s("stop", { offset: 1, class: "ftg-st-q", "stop-opacity": 0.22 }, qg);
    const hx = s("pattern", { id: id + "h", width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    s("rect", { width: 2, height: 4, class: "ftg-hatch" }, hx);
    const { XL, XR, XT, top, plotB, y, xb, xf } = L;
    if (!L.cdl) s("rect", { x: XT, y: top, width: XR - XT, height: plotB - top, class: "ftg-fwd" }, svg);
    const ticks = niceTicks(m.y0, m.y1, L.narrow ? 4 : L.cdl ? Math.max(4, Math.floor((plotB - top) / 44)) : 6).filter((v) => v > m.y0 && v < m.y1);
    s("path", { d: ticks.map((v) => (L.cdl ? (L.rail ? "M" + (L.rail.g0 - 4) + "," + f1(y(v)) + "H" + L.rail.s1 : "") : "M" + XL + "," + f1(y(v)) + "H" + (L.rail ? XR + 6 + "M" + (L.rail.g0 - 4) + "," + f1(y(v)) + "H" + L.rail.s1 : XR))).join(""), class: "ftg-grid" }, svg);
    if (!L.narrow && !L.cdl) for (const v of ticks) s("text", { x: XL - 6, y: y(v) + 3.5, "text-anchor": "end", class: "ftg-tx", text: F.px(v, v % 1 ? 2 : 0) }, svg);
    if (L.cdl && L.rail) {
      const R = L.rail, dp = m.y1 < 1 ? 4 : 2, nn = m.hist.length;
      const spotIn = m.S !== null && m.S >= m.y0 && m.S <= m.y1, ys = spotIn ? y(m.S) : null;
      s("path", { d: "M" + (R.ra + 0.5) + "," + f1(L.frame) + "V" + f1(plotB) + "M" + (R.g0 - 4) + "," + (Math.round(plotB) + 0.5) + "H" + W, class: "ftg-rframe" }, svg);
      for (const v of ticks) if (ys === null || Math.abs(y(v) - ys) >= 13) s("text", { x: R.ra + 6, y: y(v) + 3.5, class: "ftg-tx ftg-rax", text: F.px(v, dp) }, svg);
      if (spotIn) {
        const g = s("g", { class: "ftg-ptag " + (nn > 1 && m.hist[nn - 1].c < m.hist[nn - 2].c ? "is-down" : "is-up"), transform: "translate(0," + f1(ys) + ")" }, svg);
        s("rect", { x: R.ra + 1, y: -8, width: R.rw - 2, height: 16, rx: 2 }, g);
        s("text", { x: R.ra + 6, y: 3.5, class: "ftg-tx", text: F.px(m.S, dp) }, g);
      }
    }
    const layer = (name, extra) => s("g", Object.assign({ "data-layer": name }, extra || null), svg);

    const cone = layer("cone");
    if (L.q) {
      s("polygon", { points: poly(L.q.up.concat(L.q.lo.slice().reverse())), fill: "url(#" + id + "q)" }, cone);
      s("polyline", { points: poly(L.q.up), class: "ftg-q" }, cone);
      s("polyline", { points: poly(L.q.lo), class: "ftg-q" }, cone);
    }
    if (L.p) {
      s("polyline", { points: poly(L.p.up), class: "ftg-p" }, cone);
      s("polyline", { points: poly(L.p.lo), class: "ftg-p" }, cone);
    }
    if (L.q || L.p) s("line", { x1: XT, x2: L.rail ? XR + 6 : XR, y1: y(m.S), y2: y(m.S), class: "ftg-spotline" }, cone);
    if (L.q && !L.rail) {
      const qy = L.q.up[L.q.up.length - 1][1];
      const crowd = m.event && !L.phone && xf(m.event.h) - XT <= 210 && XR - xf(m.event.h) < 300;
      s("text", { x: XR - 4, y: qy - 6 >= top + 10 && !crowd ? qy - 6 : qy + 14, "text-anchor": "end", class: "ftg-tx ftg-q-tx", text: "Q ±" + F.pct(m.qEnd, 1) }, cone);
    }
    if (L.p && !L.rail) s("text", { x: XR - 4, y: clamp(L.p.lo[L.p.lo.length - 1][1] + 14, top + 10, plotB - 4), "text-anchor": "end", class: "ftg-tx ftg-p-tx", text: "P ±" + F.pct(m.pEnd, 1) }, cone);

    let evLeft = false;
    if (m.event && !L.cdl) {
      const ex = xf(m.event.h);
      const ev = layer("event");
      s("line", { x1: ex, x2: ex, y1: top + 16, y2: plotB, class: "ftg-ev" }, ev);
      const right = ex - XT > 210 || XR - (ex + 16) < 200;
      evLeft = right && !L.phone;
      const ax = right ? ex - 8 : ex + 16, anchor = right ? "end" : "start";
      if (L.phone) s("text", { x: clamp(ex, XL + 16, XR - 16), y: plotB + 14, "text-anchor": "middle", class: "ftg-tx ftg-ev-tx", text: F.day(m.event.d) }, ev);
      else {
        s("text", { x: ax, y: top + 10, "text-anchor": anchor, class: "ftg-tx ftg-ev-tx", text: "Report " + F.day(m.event.d) + (m.event.when ? ", " + m.event.when : "") }, ev);
        const t2 = s("text", { x: ax, y: top + 23, "text-anchor": anchor, class: "ftg-tx ftg-ev-sub" }, ev);
        if (m.event.q !== null) s("tspan", { class: "ftg-q-tx", text: "Q ±" + F.pct(m.event.q, 1) }, t2);
        const brief = right ? false : XR - ax < 260;
        if (m.event.q !== null && m.event.p !== null) t2.append(brief ? " " + UI.MID + " " : " priced " + UI.MID + " ");
        if (m.event.p !== null) s("tspan", { class: "ftg-p-tx", text: "P ±" + F.pct(m.event.p, 1) }, t2);
        if (m.event.p !== null && !brief) t2.append(" realised");
      }
    }

    const byKind = Object.fromEntries(m.levels.map((l) => [l.kind, l]));
    for (const [kind] of LEVEL_KINDS) {
      const l = byKind[kind];
      if (!l || l.px < m.y0 || l.px > m.y1) continue;
      const g = layer(kind === "gamma_flip" ? "flip" : "walls");
      if (!L.cdl) s("line", { x1: XT, x2: L.rail ? XR + 6 : XR + 10, y1: y(l.px), y2: y(l.px), class: "ftg-lv ftg-lv-" + kind }, g);
      if (L.rail) s("line", { x1: L.rail.g0 - 4, x2: L.rail.s1, y1: y(l.px), y2: y(l.px), class: "ftg-lv ftg-lv-" + kind }, g);
      const lab = L.labels.find((o) => o.kind === kind);
      if (lab) {
        const lx = L.rail ? L.rail.lx : XR + (L.hasProf ? L.profW + 14 : 0) + 12;
        s("line", { x1: lx - 11, x2: lx - 3, y1: lab.ly1, y2: lab.ly2, class: "ftg-lead ftg-lv-" + kind }, g);
        s("text", { x: lx, y: lab.y, class: "ftg-tx ftg-lt ftg-lv-" + kind, text: lab.text }, g);
      }
    }
    if (!L.cdl && byKind.gamma_flip && (m.flipSide === "short_below" || m.flipSide === "long_below")) {
      const g = s("g", { class: "ftg-tag", "data-layer": "flip" }, svg);
      const txt = (m.flipSide === "short_below" ? "Below " : "Above ") + F.px(byKind.gamma_flip.px) + ", hedging adds to moves";
      const tw = txt.length * 6 + 20, tx = clamp(XT + 8, XL, XR - tw), ty = clamp(y(byKind.gamma_flip.px) - 30, top, plotB - 22);
      s("rect", { x: tx, y: ty, width: tw, height: 22, rx: 6, class: "ftg-tag-r" }, g);
      s("text", { x: tx + 10, y: ty + 15, class: "ftg-tx ftg-tag-t", text: txt }, g);
    }
    const spot = L.labels.find((o) => o.kind === "spot");
    if (spot) {
      const lx = L.rail ? L.rail.lx : XR + (L.hasProf ? L.profW + 14 : 0) + 12;
      const g = s("g", { "data-layer": "spot" }, svg);
      s("line", { x1: lx - 11, x2: lx - 3, y1: spot.ly1, y2: spot.ly2, class: "ftg-lead ftg-lv-spot" }, g);
      s("text", { x: lx, y: spot.y, class: "ftg-tx ftg-lt ftg-lv-spot", text: spot.text }, g);
    }
    if (L.phone && !L.cdl && byKind.gamma_flip) {
      const fl = byKind.gamma_flip;
      s("text", { x: XR - 2, y: y(fl.px) - 5, "text-anchor": "end", class: "ftg-tx ftg-lt ftg-lv-gamma_flip", "data-layer": "flip", text: "Flip " + F.px(fl.px) }, svg);
    }

    if (L.hasProf) {
      const g = layer("gamma");
      s("text", { x: L.profX + 4, y: top + 4, class: "ftg-tx ftg-gh", text: "Dealer γ by strike" }, g);
      s("text", { x: L.profX + 4, y: top + 17, class: "ftg-tx ftg-gv", "data-side": m.bookSide || "flat", text: m.book === null ? DASH : F.money(m.book, true) + " per 1%" }, g);
      s("line", { x1: L.profX, x2: L.profX, y1: top + 22, y2: plotB, class: "ftg-axis" }, g);
      for (const b of L.bars) s("rect", { x: L.profX + 1, y: b.y, width: Math.max(1, b.w), height: b.h, class: b.g > 0 ? "ftg-gl" : "ftg-gs", fill: b.g > 0 ? null : "url(#" + id + "h)" }, g);
    }

    const G = { rail: layer("gamma"), cur: layer("cursor"), ticks: layer("xticks") };
    const selRow = () => m.xp.rows.find((r) => r.expiry === m.sel) || null;
    const info = L.rail ? paintRail(G, L, m, selRow(), "url(#" + id + "h)", st.pick) : null;
    const sc = L.score;
    if (sc) {
      const g = layer("score");
      s("text", { x: XL + 2, y: sc.capY, class: "ftg-tx ftg-cap", text: "Flows score, by session" }, g);
      s("line", { x1: XL, x2: XT + 4, y1: sc.mid, y2: sc.mid, class: "ftg-axis" }, g);
      sc.bars.forEach((b, i) => { if (b) s("rect", { x: b.x, y: b.y, width: L.score.bw, height: b.h, class: (b.v >= 0 ? "ftg-sp" : "ftg-sn") + (i === sc.bars.length - 1 ? " is-today" : "") }, g); });
      const last = sc.bars[sc.bars.length - 1];
      if (last) s("text", { x: XT + 10, y: sc.mid + 4, class: "ftg-tx ftg-sv", "data-tone": tone(last.v), text: F.signed(last.v) }, g);
    }

    const pts = L.cdl ? [] : m.hist.map((r, i) => [xb(i), y(r.c)]);
    if (pts.length > 1) {
      s("path", { d: path(pts) + "L" + f1(XT) + "," + f1(plotB) + "L" + f1(XL) + "," + f1(plotB) + "Z", fill: "url(#" + id + "p)" }, svg);
      s("path", { d: path(pts), class: "ftg-halo" }, svg);
      s("path", { d: path(pts), class: "ftg-px" }, svg);
    }
    if (!L.cdl) s("line", { x1: XT, x2: XT, y1: top, y2: plotB, class: "ftg-today" }, svg);
    if (m.S !== null && !L.cdl) {
      s("circle", { cx: XT, cy: y(m.S), r: 9, class: "ftg-dot-halo" }, svg);
      s("circle", { cx: XT, cy: y(m.S), r: 3.8, class: "ftg-dot" }, svg);
    }
    if (m.hist.length > 1 && !L.cdl) {
      const n = m.hist.length - 1, ay = plotB + 14;
      const back = [[0, "start"], [Math.round(n / 2), "middle"]];
      for (const [i, a] of back) if (i > 0 || a === "start") s("text", { x: i === 0 ? XL : xb(i), y: ay, "text-anchor": a, class: "ftg-tx", text: F.day(m.hist[i].d) }, svg);
      s("text", { x: XT, y: ay, "text-anchor": "middle", class: "ftg-tx ftg-today-tx", text: F.day(m.hist[n].d) }, svg);
      if (!L.phone && !L.rail) s("text", { x: xf(FWD / 2), y: ay, "text-anchor": "middle", class: "ftg-tx", text: F.day(dateAt(m, FWD / 2)) }, svg);
      if ((!L.phone || !m.event) && !L.rail) s("text", { x: XR, y: ay, "text-anchor": "end", class: "ftg-tx", text: F.day(dateAt(m, FWD)) }, svg);
    }

    if (st.claims.length) {
      const ev = st.ev;
      const seen = {};
      const anchor = {
        flip: () => [XT + (XR - XT) * 0.6, L.phone && !L.cdl && L.levelY.gamma_flip !== undefined ? Math.min(L.levelY.gamma_flip + 16, plotB - 9) : L.levelY.gamma_flip],
        event: () => (m.event ? [xf(m.event.h), top + 6] : null),
        gamma: () => (L.rail ? [L.rail.g1 - 12, top + 16] : L.hasProf ? [Math.min(W - 12, L.profX + L.profW + 8), top + 34] : null),
        walls: () => { const k = ["call_wall", "put_wall", "max_pain"].find((q) => L.levelY[q] !== undefined); return k ? [XT + (XR - XT) * 0.8, L.levelY[k] - 12] : null; },
        cone: () => (L.q ? [XR - 16, clamp(L.q.up[L.q.up.length - 1][1] - 12, top + 8, plotB)] : null),
      };
      for (const c of st.claims) {
        const layerName = ev.mark[c.id];
        if (L.cdl && layerName !== "gamma") continue;
        const at = layerName && anchor[layerName] ? anchor[layerName]() : null;
        if (!at || at[1] === undefined) continue;
        const j = seen[layerName] = (seen[layerName] || 0) + 1;
        const away = layerName === "event" && evLeft;
        const x = away ? at[0] + MARK_CLEAR + (j - 1) * MARK_STEP : at[0] - (j - 1) * MARK_STEP, yy = at[1];
        const g = s("g", { class: "ftg-mk " + MARK_TONE[c.id], "data-layer": "mark", "data-mark": c.id, tabindex: 0, role: "img", "aria-label": "Claim " + c.id + " rests on this part of the chart" }, svg);
        s("circle", { cx: x, cy: yy, r: 22, class: "ftg-mk-hit" }, g);
        s("circle", { cx: x, cy: yy, r: 17, class: "ftg-mk-halo" }, g);
        s("circle", { cx: x, cy: yy, r: 9, class: "ftg-mk-c" }, g);
        s("text", { x, y: yy + 3.8, "text-anchor": "middle", class: "ftg-mk-t", text: c.id }, g);
        g.addEventListener("mouseenter", () => emit(c.id, "mark"));
        g.addEventListener("mouseleave", () => emit(null, "mark"));
        g.addEventListener("focus", () => emit(c.id, "mark"));
        g.addEventListener("blur", () => emit(null, "mark"));
      }
    }
    const cross = s("g", { class: "ftg-cross", hidden: "", "aria-hidden": "true" }, svg);
    s("line", { x1: 0, x2: 0, y1: top, y2: plotB, class: "ftg-cross-l" }, cross);
    const dot = s("circle", { r: 4, class: "ftg-cross-d" }, cross);
    const rl = L.rail ? s("line", { x1: L.cdl ? L.rail.g0 - 4 : XT, x2: L.cdl ? L.rail.ra : L.rail.s1, y1: 0, y2: 0, class: "ftg-cross-l ftg-cross-h", hidden: "" }, svg) : null;
    const rlt = L.cdl && L.rail ? s("g", { class: "ftg-xtag", hidden: "" }, svg) : null;
    if (rlt) { for (let i = 0; i < 2; i++) s("rect", { x: L.rail.ra + 1, y: -8, width: L.rail.rw - 2, height: 16, rx: 2 }, rlt); s("text", { x: L.rail.ra + 6, y: 3.5, class: "ftg-tx" }, rlt); }
    return { svg, L, cross, dot, G, rail: info, rl, rlt, selRow, repaint: () => (L.rail ? paintRail(G, L, m, selRow(), "url(#" + id + "h)", st.pick) : null) };
  }

  const gammaWord = (xp, v) => (xp.basis === "traded" ? F.num(v) : F.money(v));
  const fmtPct = (v) => F.pct(v, 0);

  function domainOf(row, q, m) {
    const sk = skewOf(row, q);
    const pts = [];
    if (row.state !== "none" && row.slice && q) for (let a = 0; a <= 72; a++) { const K = m.y0 + (m.y1 - m.y0) * a / 72; pts.push([K, smileAt(row, q, K)]); }
    const vs = pts.map((p) => p[1]).filter((v) => v !== null);
    if (!vs.length) {
      const c = row.atm;
      const qv = row.quotes.filter((p) => p[0] >= m.y0 && p[0] <= m.y1 && (c === null || (p[1] >= c * QUOTE_SPAN[0] && p[1] <= c * QUOTE_SPAN[1]))).map((p) => p[1]);
      if (c === null && !qv.length) return { pts, sk, lo: null, hi: null };
      const a = Math.min(...qv, c === null ? Infinity : c - 0.08), b = Math.max(...qv, c === null ? -Infinity : c + 0.08);
      return { pts, sk, lo: Math.max(0, Math.floor(a / 0.05) * 0.05), hi: Math.max(Math.ceil(b / 0.05) * 0.05, Math.floor(a / 0.05) * 0.05 + 0.1) };
    }
    const base = row.atm !== null ? row.atm : vs.slice().sort((a, b) => a - b)[Math.floor(vs.length / 2)];
    let lo = Math.min(...vs), hi = Math.max(...vs);
    hi = Math.min(hi, Math.max(base * 1.8, sk ? Math.max(sk.ivp, sk.ivc) * 1.15 : 0));
    lo = Math.floor((lo - 0.005) / 0.05) * 0.05;
    hi = Math.ceil((hi + 0.005) / 0.05) * 0.05;
    if (hi - lo < 0.1) hi = lo + 0.1;
    return { pts, sk, lo: Math.max(0, lo), hi };
  }
  const WHISKER = 2.5, RING = Object.freeze({ under: 4, r: 2.4 });
  const ringAt = ([x, y], r = RING.r) => "M" + f1(x - r) + "," + f1(y) + "a" + r + "," + r + " 0 1,0 " + 2 * r + ",0a" + r + "," + r + " 0 1,0 " + -2 * r + ",0";
  function whiskers(row, dm, lo, hi, at, [put, spot]) {
    let n = 0, d = "", rings = "";
    const ends = [];
    for (const b of row.bands || []) {
      if (!(b.K >= lo && b.K <= hi) || b.hi < dm.lo || b.lo > dm.hi) continue;
      let p = at(Math.max(b.lo, dm.lo)), r = at(Math.min(b.hi, dm.hi));
      if (Math.abs(r - p) < RING.under) rings += ringAt(spot(b.K, (p + r) / 2));
      if (Math.abs(r - p) < WHISKER) { const c = (p + r) / 2, side = r < p ? -1 : 1; p = c - side * WHISKER / 2; r = c + side * WHISKER / 2; }
      d += put(b.K, f1(p), f1(r));
      ends.push([b.K, Math.min(p, r), Math.max(p, r)]);
      n++;
    }
    return { n, d, ends, rings };
  }
  const insideSaid = (r) => (r.state === "none" || !r.slice || !(r.bands || []).length || r.share === null ? null : F.pct(Math.floor(100 * r.share + 1e-6) / 100, 0) + " of quotes inside");
  const segmentsOf = (pts) => pts.slice(1).map(([x, y], i) => [Math.min(x, pts[i][0]) - 5, Math.min(y, pts[i][1]) - 3, Math.max(x, pts[i][0]) + 5, Math.max(y, pts[i][1]) + 3]);
  const widthOf = (t) => (UI.luxName ? UI.luxName.wide(t) : textW(t)) + 2;
  function roomFor(said, [x0, y0, x1, y1], shut) {
    const cut = said.indexOf(" "), n = said.slice(0, cut), sized = (lines) => ({ lines, w: Math.max(...lines.map((t) => widthOf(t))), h: 12 * lines.length });
    const full = [[said], [n, said.slice(cut + 1)]].map(sized), short = [[n + " inside"], [n, "inside"]].map(sized);
    const free = (a) => shut.every((b) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3]);
    for (const forms of [full, short]) for (let y = y0; y + 12 <= y1; y += 4) for (const { lines, w, h } of forms) {
      if (w > x1 - x0 || y + h > y1) continue;
      for (const [anchor, x, a] of [["end", x1, x1 - w - 2], ["start", x0, x0], ["middle", (x0 + x1) / 2, (x0 + x1 - w) / 2 - 1]]) if (free([a, y, a + w + 2, y + h])) return { lines, x, y: y + 10, anchor };
    }
    return null;
  }
  function sayInside(row, n, at, into) {
    if (!at) return;
    const el = s("text", { x: at.x, y: at.y, "text-anchor": at.anchor, class: "ftg-tx ftg-cap ftg-in" }, into), cut = at.lines[0].indexOf("%") + 1;
    s("tspan", { class: "ftg-in-n", text: at.lines[0].slice(0, cut) }, el);
    if (at.lines[0].length > cut) s("tspan", { text: at.lines[0].slice(cut) }, el);
    if (at.lines[1]) s("tspan", { x: at.x, dy: 12, text: at.lines[1] }, el);
    s("title", { text: quotesSaid(row, n) }, el);
  }
  function sayInHead(row, n, said, beside, el) {
    const cut = said.indexOf(" "), word = "Smile" + MID, wide = widthOf(word + said.slice(0, cut) + " inside");
    el.textContent = word;
    el.classList.add("ftg-in");
    el.setAttribute("x", f1(Math.max(+el.getAttribute("x"), +beside.getAttribute("x") + (widthOf(beside.textContent) + wide) / 2 + 8)));
    s("tspan", { class: "ftg-in-n", text: said.slice(0, cut) }, el);
    s("tspan", { text: " inside" }, el);
    s("title", { text: quotesSaid(row, n) }, el);
  }
  const insideLine = (r) => (insideSaid(r) ? "The curve passes inside " + insideSaid(r).replace(" of quotes inside", "") + " of its " + F.num(r.two) + " two-sided quotes." : "");
  const upright = (X) => [(K, a, b) => "M" + f1(X(K)) + "," + a + "V" + b, (K, c) => [X(K), c]];
  const level = (Y) => [(K, a, b) => "M" + a + "," + f1(Y(K)) + "H" + b, (K, c) => [c, Y(K)]];
  const quotesSaid = (r, n) => F.num(n) + " of " + F.num(r.two) + " two-sided quotes drawn, each from bid to ask";
  function ivTicks(lo, hi, n) {
    const span = hi - lo;
    const step = span / 0.05 > n * 2 ? 0.2 : span / 0.05 > n ? 0.1 : 0.05;
    const t = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) t.push(+v.toFixed(4));
    return t;
  }

  function expiryTicks(G, L, m, sel, pick) {
    G.ticks.replaceChildren();
    const rows = m.xp.rows.filter((r) => r.sessions !== null && r.sessions >= 0 && r.sessions <= FWD);
    if (!rows.length) return;
    const ay = L.plotB + 14;
    const wOf = (e) => e.w || String(+e.r.expiry.slice(8, 10)).length * 6 + 6;
    const ents = rows.map((r) => ({ r, x: L.xf(r.sessions), on: r.expiry === sel }));
    const kept = [];
    const obstacles = [{ x: L.XT, w: 48 }];
    const fits = (e) => kept.concat(obstacles).every((k) => Math.abs(k.x - e.x) >= (wOf(k) + wOf(e)) / 2 + 2);
    for (const e of ents.filter((o) => o.on)) kept.push(e);
    for (const e of [ents[ents.length - 1]].concat(ents)) if (!kept.includes(e) && fits(e)) kept.push(e);
    const mons = new Set(rows.map((r) => MON3[+r.expiry.slice(5, 7) - 1]));
    s("text", { x: L.xf(FWD / 2), y: ay + 12, "text-anchor": "middle", class: "ftg-tx ftg-cap ftg-xt-cap", text: "expiry day " + UI.MID + " " + [...mons].join("-") }, G.ticks);
    ents.forEach((e, i) => {
      const prev = ents[i - 1] ? e.x - ents[i - 1].x : Infinity, next = ents[i + 1] ? ents[i + 1].x - e.x : Infinity;
      const wd = clamp(Math.min(prev, next) - 1, 14, 30);
      const g = s("g", { class: "ftg-xt" + (e.on ? " ftg-xt-on" : ""), role: "radio", "aria-checked": String(e.on), tabindex: e.on ? 0 : -1, "data-expiry": e.r.expiry,
        "aria-label": "Expiry " + F.day(e.r.expiry) + ", " + e.r.dte + " days, " + fitSaid(e.r) }, G.ticks);
      s("rect", { x: e.x - wd / 2, y: L.plotB - 2, width: wd, height: 22, class: "ftg-xt-hit" }, g);
      s("line", { x1: e.x, x2: e.x, y1: L.plotB, y2: L.plotB + (e.on ? 7 : 4), class: "ftg-xt-l" }, g);
      if (kept.includes(e)) s("text", { x: e.x, y: ay, "text-anchor": "middle", class: "ftg-tx ftg-xt-t", text: String(+e.r.expiry.slice(8, 10)) }, g);
      g.addEventListener("click", () => pick(e.r.expiry));
      g.addEventListener("keydown", (ev) => {
        const d = ev.key === "ArrowRight" || ev.key === "ArrowUp" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowDown" ? -1 : ev.key === "Home" ? -99 : ev.key === "End" ? 99 : 0;
        if (d) { ev.preventDefault(); ev.stopPropagation(); const at = clamp(i + d, 0, ents.length - 1); pick(ents[at].r.expiry, true); }
        else if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(e.r.expiry, true); }
      });
    });
    G.ticks.setAttribute("role", "radiogroup");
    G.ticks.setAttribute("aria-label", "Expiry cursor, click a tick or use the arrow keys");
  }

  function paintRail(G, L, m, row, pat, pick) {
    for (const g of [G.rail, G.cur]) g.replaceChildren();
    if (L.cdl) G.ticks.replaceChildren(); else expiryTicks(G, L, m, row ? row.expiry : null, pick);
    const R = L.rail;
    if (!R || !row) return null;
    const { top, plotB, y } = L;
    const xty = L.cdl ? plotB + L.footH / 2 + 4 : plotB + 12;
    const xp = m.xp, q = xp.q, S = m.S;
    const cx = row.sessions === null ? L.XR : L.xf(clamp(row.sessions, 0, FWD));
    const far = row.sessions !== null && row.sessions > FWD;
    const out = { cx, far, up: null, dn: null };
    if (!L.cdl) s("line", { x1: cx, x2: cx, y1: top, y2: plotB, class: "ftg-xc" }, G.cur);
    const gHead = (R.gW >= 120 ? "Gamma by strike" : "Gamma") + MID + F.day(row.expiry);
    const sHead = (row.state === "none" && row.quotes.length ? "Quotes" : "Smile") + MID + F.day(row.expiry), meet = (textW(gHead) + textW(sHead)) / 2 + 8 > (R.s0 + R.s1 - R.g0 - R.g1) / 2;
    const gEl = s("text", { x: (R.g0 + R.g1) / 2, y: top - 12, "text-anchor": "middle", class: "ftg-tx ftg-cap ftg-rh", "data-live": row.live ? "1" : null, text: row.live && textW(gHead + MID + "live") <= R.gW ? gHead + MID + "live" : meet ? "Gamma" : gHead }, G.rail);
    const sEl = s("text", { x: (R.s0 + R.s1) / 2, y: top - 12, "text-anchor": "middle", class: "ftg-tx ftg-cap ftg-rh", text: sHead }, G.rail);
    if (row.sd !== null && S !== null) {
      const up = S * Math.exp(row.sd), dn = S * Math.exp(-row.sd);
      out.up = up; out.dn = dn;
      const yu = clamp(y(up), top, plotB), yd = clamp(y(dn), top, plotB);
      s("rect", { x: R.g0 - 4, y: yu, width: R.s1 - R.g0 + 4, height: Math.max(0, yd - yu), class: "ftg-sig" }, G.rail);
      for (const yy of [yu, yd]) s("line", { x1: L.cdl ? R.g0 - 4 : cx, x2: R.s1, y1: yy, y2: yy, class: "ftg-sig-l" }, G.cur);
      if (UI.lux && L.cdl) for (const [yy, lab, out] of [[yu, "+1 SD", -5], [yd, MINUS + "1 SD", 13]]) if (yy > top + 14 && yy < plotB - 14) s("text", { x: R.g0 - 3, y: yy + (m.levels.some((l) => { const d = (y(l.px) - yy) * Math.sign(out); return d > 1 && d < 17; }) ? 8 - out : out), class: "ftg-tx", text: lab }, G.cur);
      if (!L.cdl) for (const [v, yy, lab] of [[up, yu, "+1 SD " + F.px(up)], [dn, yd, MINUS + "1 SD " + F.px(dn)]]) {
        s("circle", { cx, cy: yy, r: 3.4, class: "ftg-xd" }, G.cur);
        s("text", { x: cx - 7, y: v === up ? yy + 12 : yy - 5, "text-anchor": "end", class: "ftg-tx ftg-sig-t", text: lab }, G.cur);
      }
    }
    if (far && !L.cdl) s("text", { x: cx - 4, y: top - 12, "text-anchor": "end", class: "ftg-tx ftg-cap", text: F.day(row.expiry) + " is past the month" }, G.cur);
    const cxg = (R.g0 + R.g1) / 2;
    s("line", { x1: cxg, x2: cxg, y1: top, y2: plotB, class: "ftg-axis" }, G.rail);
    const vis = [];
    xp.strikes.forEach((K, i) => { if (K !== null && K >= m.y0 && K <= m.y1) vis.push(i); });
    let mx = 0;
    for (const i of vis) { const g = row.gamma ? row.gamma[i] : null; if (g !== null && g !== undefined) mx = Math.max(mx, Math.abs(g)); }
    let pitch = Infinity;
    for (let a = 1; a < vis.length; a++) pitch = Math.min(pitch, Math.abs(y(xp.strikes[vis[a]]) - y(xp.strikes[vis[a - 1]])));
    const LX = UI.lux, th = LX ? clamp(pitch * 0.5, 2, 7) : clamp(pitch * 0.78, 1.5, 7), half = R.gW / 2 - 6;
    let gEdge = R.g1;
    if (!row.gamma || !vis.length || mx === 0) textLines(G.rail, cxg, (top + plotB) / 2, row.gamma ? "No gamma here" : DASH + " no gamma", R.gW - 4, "ftg-tx ftg-cap");
    else {
      for (const i of vis) {
        const K = xp.strikes[i], g = row.gamma[i], yy = y(K) - th / 2;
        if (g === null) { s("rect", { x: cxg - 3.5, y: yy, width: 7, height: th, class: "ftg-gn", "data-k": K }, G.rail); continue; }
        const wd = Math.abs(g) / mx * half;
        s("rect", { x: g >= 0 ? cxg : cxg - wd, y: yy, width: Math.max(1, wd), height: th, class: g >= 0 ? "ftg-gl" : "ftg-gs", fill: g >= 0 ? null : pat, "data-k": K }, G.rail);
        if (LX && wd > 3) UI.lux.point(G.rail, g >= 0 ? cxg + wd : cxg - wd, y(K), { tone: g >= 0 ? "ice" : "amber", r: 1.5, k: wd / half });
      }
      const gw = gammaWord(xp, mx);
      if (2 * textW("+" + gw) + 16 <= R.gW) {
        s("text", { x: R.g0, y: xty, class: "ftg-tx ftg-xt-t", text: MINUS + gw }, G.rail);
        s("text", { x: R.g1, y: xty, "text-anchor": "end", class: "ftg-tx ftg-xt-t", text: "+" + gw }, G.rail);
      } else {
        s("text", { x: cxg, y: xty, "text-anchor": "middle", class: "ftg-tx ftg-xt-t", text: "±" + gw }, G.rail);
        gEdge = cxg + textW("±" + gw) / 2;
      }
    }
    const dm = domainOf(row, q, m);
    const mid = (R.s0 + R.s1) / 2;
    if (dm.lo === null) {
      textLines(G.rail, mid, (top + plotB) / 2, xp.why.smile || "No smile at this expiry", R.sW - 8, "ftg-tx ftg-cap");
    } else {
      const sx = (v) => clamp(R.s0 + 6 + (v - dm.lo) / (dm.hi - dm.lo) * (R.sW - 12), R.s0, R.s1);
      const ticks = ivTicks(dm.lo, dm.hi, Math.max(2, Math.floor(R.sW / 38)));
      s("path", { d: ticks.map((v) => "M" + f1(sx(v)) + "," + top + "V" + plotB).join(""), class: "ftg-grid" }, G.rail);
      for (const v of ticks) {
        const t = fmtPct(v), half = textW(t) / 2;
        if (sx(v) - half < gEdge + 6 || sx(v) + half > R.s1 + 2) continue;
        s("text", { x: sx(v), y: xty, "text-anchor": "middle", class: "ftg-tx ftg-xt-t", text: t }, G.rail);
      }
      const run = dm.pts.filter((p) => p[1] !== null), said = insideSaid(row);
      const wk = whiskers(row, dm, m.y0, m.y1, sx, level(y));
      if (wk.n) s("path", { d: wk.d, class: "ftg-wk", "data-n": wk.n }, G.rail);
      if (LX && run.length > 1) for (const [w, a] of [[9, 0.05], [5, 0.09], [3, 0.16]]) s("polyline", { points: poly(run.map((p) => [sx(p[1]), y(p[0])])), class: "lx-halo", fill: "none", stroke: UI.lux.hue("white"), "stroke-width": w, "stroke-opacity": a, "stroke-linejoin": "round" }, G.rail);
      if (run.length > 1) s("polyline", { points: poly(run.map((p) => [sx(p[1]), y(p[0])])), class: "ftg-sm" }, G.rail);
      else if (row.atm !== null) {
        const ax = sx(row.atm), head = "ATM " + F.pct(row.atm, 1), tag = row.state === "none" ? row.held : null;
        s("line", { x1: ax, x2: ax, y1: top, y2: plotB, class: "ftg-nf" }, G.rail);
        const roomR = R.s1 - ax - 4, roomL = ax - R.s0 - 4, room = Math.max(roomR, roomL);
        const one = tag ? head + ", " + tag : head;
        const lines = room >= textW(one) ? [one] : tag && room >= Math.max(textW(head), textW(tag)) ? [head, tag] : [head];
        const wd = Math.max(...lines.map(textW));
        const start = roomR >= wd || (roomL < wd && roomR >= roomL);
        const tx = start ? Math.min(ax + 4, R.s1 - wd) : Math.max(ax - 4, R.s0 + wd);
        lines.forEach((t, i) => s("text", { x: tx, y: top + 12 + i * 12, "text-anchor": start ? "start" : "end", class: "ftg-tx ftg-nf-t", text: t }, G.rail));
      }
      if (wk.rings) s("path", { d: wk.rings, class: "ftg-wo" }, G.rail);
      if (!wk.n) for (const [K, v] of row.quotes) if (K >= m.y0 && K <= m.y1 && v >= dm.lo && v <= dm.hi) s("circle", { cx: sx(v), cy: y(K), r: 2.3, class: "ftg-qd" }, G.rail);
      const sk = dm.sk, shut = segmentsOf(run.map((p) => [sx(p[1]), y(p[0])])).concat(wk.ends.map(([K, a, b]) => [a - 3, y(K) - 2, b + 3, y(K) + 2]));
      const past = (x, yy, dir) => wk.ends.filter(([K]) => Math.abs(y(K) - yy) < 7).reduce((v, [, a, b]) => (dir > 0 ? Math.max(v, b + 4) : Math.min(v, a - 4)), x + dir * 8);
      if (sk) for (const [K, v, cls, lab, left] of [[sk.Kp, sk.ivp, "ftg-d25p", "25Δp", true], [sk.Kc, sk.ivc, "ftg-d25c", "25Δc", false]]) {
        if (!(K >= m.y0 && K <= m.y1) || v === null) continue;
        const px = sx(v), room = left ? px - R.s0 : R.s1 - px;
        s("circle", { cx: px, cy: y(K), r: 4.2, class: cls, "data-delta": lab }, G.rail);
        const toLeft = left ? room >= 40 : room < 40, dir = toLeft ? -1 : 1, wide = textW(lab), far = past(px, y(K), dir), tx = far + dir * wide >= R.s0 && far + dir * wide <= R.s1 ? far : px + dir * 8;
        s("text", { x: tx, y: y(K) + 3.5, "text-anchor": toLeft ? "end" : "start", class: "ftg-tx " + cls + "-t", text: lab }, G.rail);
        shut.push([Math.min(px, tx, tx + dir * wide) - 4, y(K) - 9, Math.max(px, tx, tx + dir * wide) + 4, y(K) + 7]);
      }
      const at = said && roomFor(said, [R.s0 + 4, top + 2, R.s1 - 2, plotB - 4], shut.concat([S, out.up, out.dn, ...m.levels.map((l) => l.px)].filter((v) => v !== null && v >= m.y0 && v <= m.y1).map((v) => [R.s0, y(v) - 2, R.s1, y(v) + 2])));
      if (at) sayInside(row, wk.n, at, G.rail);
      else if (said) sayInHead(row, wk.n, said, gEl, sEl);
      if (S !== null && S >= m.y0 && S <= m.y1) {
        const v = smileAt(row, q, S);
        if (v !== null && v >= dm.lo && v <= dm.hi) s("circle", { cx: sx(v), cy: y(S), r: 4, class: "ftg-sp-r" }, G.rail);
      }
    }
    if (S !== null && S >= m.y0 && S <= m.y1) s("line", { x1: R.g0 - 4, x2: L.cdl ? R.ra : R.s1, y1: y(S), y2: y(S), class: "ftg-spotline ftg-rail-spot" }, G.rail);
    return out;
  }

  function railParts(m, row, K) {
    const xp = m.xp, q = xp.q;
    const i = nearestStrike(xp, K);
    const iv = smileAt(row, q, K);
    const g = i >= 0 && row.gamma ? row.gamma[i] : null;
    const ks = xp.strikes.filter((v) => num(v) !== null).sort((a, b) => a - b), gaps = [];
    for (let j = 1; j < ks.length; j++) if (ks[j] > ks[j - 1]) gaps.push(ks[j] - ks[j - 1]);
    gaps.sort((a, b) => a - b);
    const step = gaps.length ? gaps[gaps.length >> 1] : null, near = i >= 0 && step !== null && Math.abs(K - xp.strikes[i]) <= 1.5 * step;
    const parts = ["Strike " + F.px(K), iv !== null ? "IV " + F.pct(iv, 1) : "IV " + DASH];
    if (m.S !== null) parts.push(F.pct(K / m.S - 1, 1, true) + " from spot");
    if (i >= 0 && row.gamma && !near) parts.push("gamma " + DASH + ", no strike near");
    else if (i >= 0 && row.gamma) parts.push("gamma " + (g === null ? DASH + (row.live ? " (not in the live read)" : " (not returned)") : GSIGN[Math.sign(g)] + gammaWord(xp, Math.abs(g)) + (row.live ? " live" : "")) + " at the " + F.px(xp.strikes[i], xp.strikes[i] % 1 ? 1 : 0) + " strike");
    return parts;
  }

  function railDescribe(m, row) {
    if (!row) return "";
    const xp = m.xp, q = xp.q, sk = skewOf(row, q);
    const out = ["Strike rail for the " + F.day(row.expiry) + " expiry, " + row.dte + " days, " + fitSaid(row) + "."];
    if (row.sd !== null && m.S !== null) out.push("The priced one-sigma range is " + F.px(m.S * Math.exp(-row.sd)) + " to " + F.px(m.S * Math.exp(row.sd)) + ".");
    if (insideLine(row)) out.push(insideLine(row));
    if (sk) out.push("The 25-delta put sits at " + F.px(sk.Kp) + " at " + F.pct(sk.ivp, 1) + " and the call at " + F.px(sk.Kc) + " at " + F.pct(sk.ivc, 1) + ", risk reversal (put minus call) " + volPts(sk.rr) + " vol points.");
    else out.push(row.state === "none" ? (row.heldWhy || "No curve was fitted at this expiry.") + (row.atm !== null ? " At-the-money level " + F.pct(row.atm, 1) + "." : "") : xp.why.smile || "");
    out.push(!row.gamma ? "Gamma by strike: " + (xp.why.gamma || "none for this expiry") + "."
      : row.live ? "Dealer gamma by strike for this expiry is the feed's live book at " + F.time(row.live.at) + ", " + row.live.n + " of the card's " + row.live.of + " strikes, drawn beside it " + DEALER_CLAUSE + "."
        : "Dealer gamma by strike for this expiry is drawn beside it " + DEALER_CLAUSE + (row.liveWhy ? ", from the nightly book: live gamma is not drawn because " + row.liveWhy : "") + ".");
    return out.join(" ");
  }

  function strikeView(m, row) {
    const xp = m.xp, dom = domainOf(row, xp.q, m), said = insideSaid(row);
    const inside = (svg, o) => sayInside(row, o.n, o.head && o.head + widthOf(said) + 14 <= o.end ? { lines: [said], x: o.end, y: 11, anchor: "end" } : roomFor(said, o.box, segmentsOf(o.run).concat(o.shut)), svg);
    return { quoted: (X, Y) => whiskers(row, dom, m.y0, m.y1, Y, upright(X)), inside: said ? inside : null, row, dom, lo: m.y0, hi: m.y1, spot: m.S, marks: m.levels, strikes: xp.strikes, axis: niceTicks(m.y0, m.y1, 4), traded: xp.basis === "traded", ticks: dom.lo === null ? [] : ivTicks(dom.lo, dom.hi, 3), day: F.day(row.expiry), say: [railParts(m, row).join(MID), insideLine(row)].filter(Boolean).join(". "), why: xp.why, word: (v) => (xp.basis === "traded" ? F.num(v) : F.money(v, true)) };
  }

  function miniRail(m, row, W, o) {
    o = o || {};
    const xp = m.xp, q = xp.q, S = m.S;
    const box = h("div", { class: "ftg-mini" });
    if (!row) return box;
        const lo = m.y0, hi = m.y1, PL = 8, PR = 8, wd = W - PL - PR;
    const X = (K) => PL + (K - lo) / (hi - lo) * wd;
    const vis = [];
    xp.strikes.forEach((K, i) => { if (K !== null && K >= lo && K <= hi) vis.push(i); });
    let mx = 0;
    for (const i of vis) { const g = row.gamma ? row.gamma[i] : null; if (g !== null && g !== undefined) mx = Math.max(mx, Math.abs(g)); }
    let pitch = Infinity;
    for (let a = 1; a < vis.length; a++) pitch = Math.min(pitch, Math.abs(X(xp.strikes[vis[a]]) - X(xp.strikes[vis[a - 1]])));
    const th = clamp(pitch * 0.78, 1.5, 9);
    const gh = o.gh || 84, gz = 14 + (gh - 28) / 2, gs = (gh - 28) / 2;
    const gv = s("svg", { class: "ftg-msvg", viewBox: "0 0 " + W + " " + gh, width: "100%", height: gh, role: "img", "aria-label": "Gamma by strike for the " + F.day(row.expiry) + " expiry" });
    const hid = "ftgmh" + ++uid;
    s("rect", { width: 2, height: 4, class: "ftg-hatch" }, s("pattern", { id: hid, width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, s("defs", null, gv)));
    s("text", { x: PL, y: 10, class: "ftg-tx ftg-cap", text: o.titles === false ? "Gamma by strike, " + (xp.basis === "traded" ? "traded" : "$ per 1% move") : "Gamma by strike" + MID + F.day(row.expiry) }, gv);
    s("line", { x1: PL, x2: W - PR, y1: gz, y2: gz, class: "ftg-axis" }, gv);
    if (!row.gamma || !vis.length || mx === 0) s("text", { x: W / 2, y: gh / 2 + 4, "text-anchor": "middle", class: "ftg-tx ftg-cap", text: row.gamma ? "No gamma here" : DASH + " no gamma" }, gv);
    else {
      for (const i of vis) {
        const K = xp.strikes[i], g = row.gamma[i];
        if (g === null) { s("rect", { x: X(K) - th / 2, y: gz - 3.5, width: th, height: 7, class: "ftg-gn" }, gv); continue; }
        const hh = Math.max(1, Math.abs(g) / mx * gs);
        s("rect", { x: X(K) - th / 2, y: g >= 0 ? gz - hh : gz, width: th, height: hh, class: g >= 0 ? "ftg-gl" : "ftg-gs", fill: g >= 0 ? null : "url(#" + hid + ")" }, gv);
      }
      s("text", { x: PL, y: gh - 3, class: "ftg-tx ftg-xt-t", text: "±" + gammaWord(xp, mx) }, gv);
    }
    if (S !== null) s("line", { x1: X(S), x2: X(S), y1: 14, y2: gh - 14, class: "ftg-spotline" }, gv);
    const sh = o.sh || 118, ST = o.titles === false ? 8 : 18, SB = sh - 16;
    const sv = s("svg", { class: "ftg-msvg", viewBox: "0 0 " + W + " " + sh, width: "100%", height: sh, role: "img", "aria-label": "Volatility smile for the " + F.day(row.expiry) + " expiry" });
    const head = (row.state === "none" && row.quotes.length ? "Quotes" : "Smile") + MID + F.day(row.expiry) + (row.state === "none" && row.held ? MID + row.held : ""), said = insideSaid(row);
    if (o.titles !== false) s("text", { x: PL, y: 10, class: "ftg-tx ftg-cap", text: head }, sv);
    const dm = domainOf(row, q, m);
    if (dm.lo === null) s("text", { x: W / 2, y: sh / 2, "text-anchor": "middle", class: "ftg-tx ftg-cap", text: xp.why.smile || "No smile at this expiry" }, sv);
    else {
      const Y = (v) => SB - (v - dm.lo) / (dm.hi - dm.lo) * (SB - ST);
      if (row.sd !== null && S !== null) s("rect", { x: X(S * Math.exp(-row.sd)), y: ST, width: Math.max(0, X(S * Math.exp(row.sd)) - X(S * Math.exp(-row.sd))), height: SB - ST, class: "ftg-sig" }, sv);
      const ticks = ivTicks(dm.lo, dm.hi, 3);
      s("path", { d: ticks.map((v) => "M" + PL + "," + f1(Y(v)) + "H" + (W - PR)).join(""), class: "ftg-grid" }, sv);
      for (const v of ticks) s("text", { x: PL + 2, y: Y(v) - 2 > (o.titles === false ? 9 : 20) ? Y(v) - 2 : Y(v) + 10, class: "ftg-tx ftg-xt-t", text: fmtPct(v) }, sv);
      const run = dm.pts.filter((p) => p[1] !== null), wk = whiskers(row, dm, lo, hi, Y, upright(X));
      if (wk.n) s("path", { d: wk.d, class: "ftg-wk", "data-n": wk.n }, sv);
      if (run.length > 1) s("polyline", { points: poly(run.map((p) => [X(p[0]), clamp(Y(p[1]), ST, SB)])), class: "ftg-sm" }, sv);
      else if (row.atm !== null) s("line", { x1: PL, x2: W - PR, y1: Y(row.atm), y2: Y(row.atm), class: "ftg-nf" }, sv);
      if (wk.rings) s("path", { d: wk.rings, class: "ftg-wo" }, sv);
      if (!wk.n) for (const [K, v] of row.quotes) if (K >= lo && K <= hi && v >= dm.lo && v <= dm.hi) s("circle", { cx: X(K), cy: Y(v), r: 2.3, class: "ftg-qd" }, sv);
      if (said) {
        const inHead = o.titles !== false && textW(head) + textW(said) <= wd;
        const shut = segmentsOf(run.map((p) => [X(p[0]), clamp(Y(p[1]), ST, SB)])).concat(wk.ends.map(([K, a, b]) => [X(K) - 2, a - 3, X(K) + 2, b + 3]), S !== null ? [[X(S) - 2, ST, X(S) + 2, SB]] : []);
        sayInside(row, wk.n, inHead ? { lines: [said], x: W - PR, y: 10, anchor: "end" } : roomFor(said, [PL + 34, ST, W - PR, SB - 2], shut), sv);
      }
      if (dm.sk) for (const [K, v, cls] of [[dm.sk.Kp, dm.sk.ivp, "ftg-d25p"], [dm.sk.Kc, dm.sk.ivc, "ftg-d25c"]]) if (K >= lo && K <= hi && v >= dm.lo && v <= dm.hi) s("circle", { cx: X(K), cy: Y(v), r: 4, class: cls }, sv);
      if (S !== null) s("line", { x1: X(S), x2: X(S), y1: ST, y2: SB, class: "ftg-spotline" }, sv);
      s("text", { x: PL, y: sh - 3, class: "ftg-tx ftg-xt-t", text: F.px(lo, 0) }, sv);
      s("text", { x: W - PR, y: sh - 3, "text-anchor": "end", class: "ftg-tx ftg-xt-t", text: F.px(hi, 0) }, sv);
    }
    box.append(...(o.titles === false ? [sv, gv] : [gv, sv]));
    return box;
  }

  function legend(m, L) {
    const sw = (inner, w, hh) => { const e = s("svg", { width: w || 18, height: hh || 10, "aria-hidden": "true" }); inner(e); return e; };
    const items = [];
    const add = (svgEl, text, title) => items.push(h("span", { class: "ftg-key", title }, svgEl, text));
    const miss = (t) => items.push(h("span", { class: "ftg-miss" }, t));
    if (!L.cdl) {
      add(sw((e) => s("line", { x1: 0, y1: 4, x2: 18, y2: 4, class: "ftg-px" }, e), 18, 8), "Price");
      if (m.q) add(sw((e) => s("rect", { x: 0.5, y: 0.5, width: 17, height: 9, rx: 2, class: "ftg-sw-q" }, e)), "Q · options", "Q: the range the options market prices");
      else miss("Q: " + m.why.q);
      if (m.p) add(sw((e) => s("line", { x1: 0, y1: 4, x2: 18, y2: 4, class: "ftg-p" }, e), 18, 8), "P · model", "P: the range the site's real-world model gives");
      else if (m.q) miss("P: " + (m.why.p || m.why.q));
    }
    if (m.levels.some((l) => l.kind === "gamma_flip")) add(sw((e) => s("line", { x1: 0, y1: 4, x2: 18, y2: 4, class: "ftg-lv ftg-lv-gamma_flip" }, e), 18, 8), "Flip");
    if (m.levels.some((l) => l.kind === "call_wall" || l.kind === "put_wall")) add(sw((e) => { s("line", { x1: 0, y1: 2, x2: 18, y2: 2, class: "ftg-lv ftg-lv-call_wall" }, e); s("line", { x1: 0, y1: 6, x2: 18, y2: 6, class: "ftg-lv ftg-lv-put_wall" }, e); }, 18, 8), "Walls", "The call wall and the put wall");
    if (!m.levels.length) miss("Levels: none near spot on this card.");
    if (L.rail) {
      add(sw((e) => s("rect", { x: 0.5, y: 0.5, width: 17, height: 9, rx: 2, class: "ftg-sig" }, e)), "±1 SD", "One standard deviation to the chosen expiry, from its at-the-money volatility");
      if (m.xp.rows.some((r) => r.state !== "none")) add(sw((e) => { s("circle", { cx: 5, cy: 5, r: 3.6, class: "ftg-d25p" }, e); s("circle", { cx: 14, cy: 5, r: 3.6, class: "ftg-d25c" }, e); }), "25Δ", "The 25-delta put and call strikes of the chosen expiry");
    }
    if ((m.bars.length && !L.phone && !L.rail) || ((L.rail || L.stack) && m.xp.basis)) add(sw((e) => { s("rect", { x: 0, y: 1, width: 8, height: 8, class: "ftg-gl" }, e); s("rect", { x: 10, y: 1, width: 8, height: 8, class: "ftg-gs ftg-gs-sw" }, e); }), "Long/short γ", "Dealer gamma by strike: long, then short (hatched)");
    else if (L.rail ? !m.xp.basis : !m.bars.length) miss("Dealer γ: " + (L.rail ? m.xp.why.gamma : m.why.gamma));
    if (!m.score.has && !L.cdl) miss("Score: " + m.why.score);
    if (m.why.event && m.q && !L.cdl) miss(m.why.event);
    return items;
  }

  function cardSvg(label, W, H) {
    return s("svg", { class: "ftg-csvg", viewBox: "0 0 " + W + " " + H, width: "100%", height: H, role: "img", "aria-label": label });
  }
  function termLabel(rows) {
    if (rows.length < 2) return "";
    const a = rows[0], b = rows[rows.length - 1];
    return "Term structure " + (b.v > a.v ? "rising" : b.v < a.v ? "falling" : "flat") + " from " + F.pct(a.v, 1) + " at " + a.d + " days to " + F.pct(b.v, 1) + " at " + b.d + " days";
  }
  function cardChart(c, W = CARD_W, H = CARD_H) {
    if (c.id === "signal") {
      const box = h("div", { class: "ftg-fams" });
      for (const r of c.rows) {
        const f = r.v === null ? 0 : clamp(Math.abs(r.v), 0, 100) / 100;
        const bar = h("i", { class: "ftg-fb", "data-tone": r.signed ? tone(r.v) : "meter", style: { left: (r.signed ? (r.v < 0 ? 50 - f * 50 : 50) : 0) + "%", width: (r.signed ? f * 50 : f * 100) + "%" } });
        box.append(h("div", { class: "ftg-fam", "data-fam": r.k, "data-empty": r.v === null ? "1" : null }, h("span", { class: "ftg-fk" }, r.k), h("span", { class: "ftg-ft" + (r.signed ? " is-signed" : "") }, r.v === null ? null : bar), h("span", { class: "ftg-fv", "data-tone": r.signed ? tone(r.v) : "flat" }, r.text)));
      }
      return box;
    }
    if (c.id === "volatility") {
      const rows = c.term;
      if (rows.length < 2) return null;
      const svg = cardSvg(termLabel(rows), W, H);
      const l0 = Math.log(rows[0].d), l1 = Math.log(rows[rows.length - 1].d);
      const vs = rows.map((r) => r.v), lo = Math.min(...vs), span = Math.max(Math.max(...vs) - lo, 0.01);
      const tx = (d) => 10 + (l1 === l0 ? 0.5 : (Math.log(d) - l0) / (l1 - l0)) * (W - 20), ty = (v) => H - 14 - (v - lo) / span * (H - 26);
      s("line", { x1: 6, x2: W - 6, y1: H - 12, y2: H - 12, class: "ftg-base" }, svg);
      s("polyline", { points: poly(rows.map((r) => [tx(r.d), ty(r.v)])), class: "ftg-term" }, svg);
      let at = rows[0];
      for (const r of rows) if (Math.abs(r.d - 30) < Math.abs(at.d - 30)) at = r;
      for (const r of rows) s("circle", { cx: f1(tx(r.d)), cy: f1(ty(r.v)), r: r === at ? 3.6 : 2.4, class: r === at ? "ftg-term-d is-atm" : "ftg-term-d" }, svg);
      s("text", { x: tx(at.d), y: ty(at.v) - 7, "text-anchor": "middle", class: "ftg-ct ftg-ct-b", text: F.pct(at.v, 1).replace("%", "") }, svg);
      s("text", { x: 10, y: H - 1, class: "ftg-ct", text: rows[0].d + "d" }, svg);
      if (at !== rows[0] && at !== rows[rows.length - 1]) s("text", { x: tx(at.d), y: H - 1, "text-anchor": "middle", class: "ftg-ct", text: at.d + "d" }, svg);
      s("text", { x: W - 6, y: H - 1, "text-anchor": "end", class: "ftg-ct", text: rows[rows.length - 1].d + "d" }, svg);
      return svg;
    }
    if (c.id === "flow") {
      const ps = c.series ? c.series.p.map((v, i) => [v, i]).filter((r) => r[0] !== null) : [];
      if (ps.length < 2) return null;
      const svg = cardSvg("Cumulative net premium through the session, ending at " + F.money(c.series.net, true), W, H);
      const n = c.series.p.length - 1, vs = ps.map((r) => r[0]), hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), span = Math.max(hi - lo, 1e-9);
      const fx = (i) => 4 + i * (W - 8) / n, fy = (v) => 8 + (hi - v) / span * (H - 22);
      const line = ps.map((r) => [fx(r[1]), fy(r[0])]), zero = fy(0), id = "ftgf" + ++uid;
      const defs = s("defs", null, svg);
      s("rect", { x: 0, y: 0, width: W, height: zero }, s("clipPath", { id: id + "a" }, defs));
      s("rect", { x: 0, y: zero, width: W, height: H - zero }, s("clipPath", { id: id + "b" }, defs));
      const area = "M" + f1(line[0][0]) + "," + f1(zero) + "L" + line.map((p) => f1(p[0]) + "," + f1(p[1])).join("L") + "L" + f1(line[line.length - 1][0]) + "," + f1(zero) + "Z";
      s("path", { d: area, class: "ftg-fa ftg-up", "clip-path": "url(#" + id + "a)" }, svg);
      s("path", { d: area, class: "ftg-fa ftg-down", "clip-path": "url(#" + id + "b)" }, svg);
      s("polyline", { points: poly(line), class: "ftg-fl ftg-up", "clip-path": "url(#" + id + "a)" }, svg);
      s("polyline", { points: poly(line), class: "ftg-fl ftg-down", "clip-path": "url(#" + id + "b)" }, svg);
      s("line", { x1: 4, x2: W - 4, y1: f1(zero), y2: f1(zero), class: "ftg-zero" }, svg);
      if (c.series.t0) s("text", { x: 4, y: H - 1, class: "ftg-ct", text: c.series.t0 }, svg);
      if (c.series.t1) s("text", { x: W - 4, y: H - 1, "text-anchor": "end", class: "ftg-ct", text: c.series.t1 }, svg);
      return svg;
    }
    if (c.id === "positioning") {
      const vals = c.path.map((r) => r[1]);
      if (vals.length < 2) return null;
      const svg = cardSvg("Short volume over " + vals.length + " sessions, ending at " + F.pct(vals[vals.length - 1], 0) + (c.mean !== null ? " against a 60-day mean of " + F.pct(c.mean, 0) : ""), W, H);
      const all = vals.concat(c.mean === null ? [] : [c.mean]), lo = Math.min(...all), span = Math.max(Math.max(...all) - lo, 0.01);
      const sx = (i) => 4 + i * (W - 12) / (vals.length - 1), sy = (v) => H - 14 - (v - lo) / span * (H - 26);
      if (c.mean !== null) {
        s("line", { x1: 4, x2: W - 4, y1: f1(sy(c.mean)), y2: f1(sy(c.mean)), class: "ftg-mean" }, svg);
        s("text", { x: 4, y: H - 1, class: "ftg-ct", text: "60-day mean " + F.pct(c.mean, 0) }, svg);
      }
      s("polyline", { points: poly(vals.map((v, i) => [sx(i), sy(v)])), class: "ftg-pos" }, svg);
      s("circle", { cx: f1(sx(vals.length - 1)), cy: f1(sy(vals[vals.length - 1])), r: 3.4, class: "ftg-pos-d" }, svg);
      return svg;
    }
    if (c.id === "earnings") {
      const rows = c.bars;
      if (!rows.length) return null;
      const svg = cardSvg("The last " + rows.length + " report moves against what options priced" + (c.next !== null ? "; options price plus or minus " + F.pct(c.next, 1) + " for the next" : ""), W, H);
      const mx = Math.max(0.005, ...rows.map((r) => Math.abs(r.mv || 0)), ...rows.map((r) => r.em || 0), c.next || 0) * 1.1;
      const slot = (W - 8) / 9, x0 = 4 + (9 - rows.length - 1) * slot, bar = W === CARD_W ? 12 : Math.round(Math.min(26, slot * 0.61)), base = H - 12, tall = H - 22;
      s("line", { x1: 4, x2: W - 4, y1: base, y2: base, class: "ftg-base" }, svg);
      rows.forEach((r, i) => {
        const x = x0 + i * slot + (slot - bar) / 2;
        if (r.mv !== null) { const hh = Math.max(1.5, Math.abs(r.mv) / mx * tall); s("rect", { x: f1(x), y: f1(base - hh), width: bar, height: f1(hh), rx: 2, class: "ftg-eb " + (r.mv >= 0 ? "ftg-up" : "ftg-down") }, svg); }
        if (r.em !== null) s("rect", { x: f1(x), y: f1(base - r.em / mx * tall - 1), width: bar, height: 2, class: "ftg-priced" }, svg);
      });
      if (c.next !== null) { const hh = c.next / mx * tall; s("rect", { x: f1(x0 + rows.length * slot + (slot - bar) / 2), y: f1(base - hh), width: bar, height: f1(hh), rx: 2, class: "ftg-next" }, svg); }
      s("text", { x: 4, y: H - 1, class: "ftg-ct", text: "Last " + rows.length + " reports" }, svg);
      if (c.next !== null) s("text", { x: W - 4, y: H - 1, "text-anchor": "end", class: "ftg-ct ftg-ev-tx", text: "Next" }, svg);
      return svg;
    }
    if (c.pos === null) return null;
    const svg = s("svg", { class: "ftg-csvg", viewBox: "0 0 " + W + " 40", width: "100%", height: 40, role: "img", "aria-label": "Price is " + Math.round(c.pos * 100) + " percent of the way from the 52-week low of " + F.px(c.lo) + " to the high of " + F.px(c.hi) });
    const p = clamp(c.pos, 0, 1);
    s("rect", { x: 4, y: 8, width: W - 8, height: 6, rx: 3, class: "ftg-rail" }, svg);
    s("rect", { x: 4, y: 8, width: f1((W - 8) * p), height: 6, rx: 3, class: "ftg-rail-f" }, svg);
    s("line", { x1: f1(4 + (W - 8) * p), x2: f1(4 + (W - 8) * p), y1: 3, y2: 19, class: "ftg-rail-m" }, svg);
    s("text", { x: 4, y: 32, class: "ftg-ct", text: F.px(c.lo) }, svg);
    s("text", { x: W - 4, y: 32, "text-anchor": "end", class: "ftg-ct", text: F.px(c.hi) }, svg);
    return svg;
  }

  function fitCard(el) {
    el.removeAttribute("data-fit");
    const sub = el.querySelector(".ftg-sub");
    if (sub) { sub.hidden = false; sub.hidden = sub.clientWidth > 0 && sub.scrollWidth > sub.clientWidth + 1; }
    const fams = [...el.querySelectorAll(".ftg-fam")];
    for (const f of fams) f.hidden = false;
    const over = () => el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1;
    if (!over()) return;
    el.dataset.fit = "1";
    if (!over()) return;
    const order = fams.filter((f) => f.dataset.empty === "1").concat(fams.filter((f) => f.dataset.empty !== "1").reverse());
    for (const f of order) {
      if (fams.filter((x) => !x.hidden).length <= 2) break;
      f.hidden = true;
      if (!over()) return;
    }
    for (const step of ["2", "3", "4"]) {
      el.dataset.fit = step;
      if (!over()) return;
    }
  }
  function fitCards(grid) {
    for (const el of grid.querySelectorAll(".ftg-card")) fitCard(el);
  }

  function cardEl(c, own, kept) {
    const id = kept || "ftgc-" + c.id;
    const LX = UI.luxName && UI.luxName.card(c, own);
    const body = LX ? LX.body : cardChart(c);
    const footParts = c.foot;
    const el = h("section", { class: "ftg-card", id, "data-card": c.id, tabindex: 0, "aria-labelledby": id + "-t", "aria-describedby": id + "-d", "data-missing": c.missing ? "1" : null },
      h("div", { class: "ftg-ch" }, h("h3", { id: id + "-t" }, c.title), h("span", { class: "ftg-sub" }, c.sub), h("span", { class: "ftg-badges" })),
      h("div", { class: "ftg-fig" }, h("span", { class: "ftg-f", "data-tone": c.fig.tone }, c.fig.text), h("span", { class: "ftg-u", title: c.unit || null }, c.unit)),
      body ? h("div", { class: "ftg-cb", "data-tall": WIDE && TALL_CARDS.includes(c.id) ? "" : null }, body) : null,
      LX ? LX.parts : null,
      !LX && c.chips ? h("div", { class: "ftg-chips" }, c.chips.map((k) => h("span", { class: "ftg-chip", "data-tone": k.tone }, h("span", { class: "ftg-ck" }, k.k), " " + k.text))) : null,
      h("p", { class: "ftg-foot", title: typeof footParts === "string" ? footParts : null }, footParts),
      h("span", { class: "visually-hidden", id: id + "-d" }, c.title + ", " + c.sub + ". " + c.fig.text + " " + c.unit + ". " + footParts));
    const on = () => { const ids = (el.getAttribute("data-claims") || "").split(" ").filter(Boolean); if (ids.length) emit(ids[0], "card"); };
    const off = () => { if ((el.getAttribute("data-claims") || "").trim()) emit(null, "card"); };
    el.addEventListener("mouseenter", on);
    el.addEventListener("mouseleave", off);
    el.addEventListener("focus", on);
    el.addEventListener("blur", off);
    return el;
  }

  const DRAWN = new WeakMap();
  const inputsOf = (c, own) => [JSON.stringify(c), own.card, own.x.cardX];
  const holds = (el, inputs) => { const was = DRAWN.get(el); return Boolean(was) && was.every((v, i) => v === inputs[i]); };
  function redraw(el, c, own) {
    const next = cardEl(c, own, el.id);
    el.dataset.still = "1";
    if (next.dataset.missing) el.dataset.missing = next.dataset.missing; else delete el.dataset.missing;
    el.replaceChildren(...next.childNodes);
  }
  function keep(grid, list, own) {
    const want = new Set(list.map((c) => c.id)), held = new Map(), made = new Set(), drawn = [];
    for (const el of [...grid.children]) if (want.has(el.dataset.card) && !held.has(el.dataset.card)) held.set(el.dataset.card, el); else el.remove();
    let at = grid.firstChild;
    for (const c of list) {
      const inputs = inputsOf(c, own);
      let el = held.get(c.id);
      held.delete(c.id);
      if (!el) { el = cardEl(c, own); made.add(el); }
      else if (!holds(el, inputs)) { redraw(el, c, own); drawn.push(el); }
      DRAWN.set(el, inputs);
      if (el === at) { at = at.nextSibling; continue; }
      if (!made.has(el)) { el.dataset.still = "1"; delete el.dataset.lit; }
      grid.insertBefore(el, at);
    }
    return { made, drawn };
  }

  function mount(card, hosts, opts) {
    const st = { card, opts: Object.assign({}, opts), x: {}, range: RANGES[opts && opts.range] ? opts.range : "1M", claims: [], ev: evidence([]), m: null, chart: null, raf: 0, fit: 0, cur: null, dead: false, expiry: opts && typeof opts.expiry === "string" ? opts.expiry : null, pick: null, cdl: { on: false, axis: null }, cdlRaf: 0 };
    if (opts && (opts.cardX || opts.tape)) st.x = { cardX: opts.cardX, tape: opts.tape };
    const chartHost = hosts && hosts.chart, cardsHost = hosts && hosts.cards;
    const root = h("div", { class: "ftg-chart" });
    const svgBox = h("div", { class: "ftg-box" });
    const legendEl = h("div", { class: "ftg-legend" });
    const readEl = h("div", { class: "ftg-readout", "aria-live": "polite" });
    const descEl = h("p", { class: "visually-hidden", id: "ftg-d" + ++uid });
    const railBox = h("div", { class: "ftg-railbox" });
    const cdlHost = h("div", { class: "ftg-cdl", hidden: "" });
    svgBox.append(cdlHost);
    const lrow = h("div", { class: "ftg-lrow" }, legendEl, readEl);
    const readRail = (K) => {
      const said = [F.day(st.chart.selRow().expiry)].concat(railParts(st.m, st.chart.selRow(), K)).map((t, i) => (i ? MID : "") + t);
      if (said.join("") !== readEl.textContent) readEl.replaceChildren(...said.map((t) => h("span", null, t)));
    };
    const ruleAt = (c, y, K) => {
      c.rl.removeAttribute("hidden");
      c.rl.setAttribute("y1", y);
      c.rl.setAttribute("y2", y);
      if (c.rlt) { c.rlt.removeAttribute("hidden"); c.rlt.setAttribute("transform", "translate(0," + y + ")"); c.rlt.lastChild.textContent = F.px(K, st.m.y1 < 1 ? 4 : 2); }
      readRail(K);
    };
    const crossAt = (px) => {
      const c = st.chart;
      if (st.dead || !c || !c.L.cdl || !c.rl || st.railHover || !st.m) return;
      const on = typeof px === "number" && isFinite(px) && px >= st.m.y0 && px <= st.m.y1;
      if (!on) {
        c.rl.setAttribute("hidden", "");
        if (c.rlt) c.rlt.setAttribute("hidden", "");
        if (st.linked) { st.linked = false; readEl.textContent = ""; }
        return;
      }
      ruleAt(c, c.L.y(px), px);
      st.linkedPx = px;
      st.linked = true;
    };
    const railAt = (c, y) => {
      c.cross.setAttribute("hidden", "");
      st.railHover = true;
      st.railY = y;
      ruleAt(c, y, st.m.y1 - (y - c.L.top) * (st.m.y1 - st.m.y0) / (c.L.plotB - c.L.top));
    };
    root.append(svgBox, railBox, lrow, descEl);
    if (chartHost) { chartHost.classList.add("ftg-host"); chartHost.replaceChildren(root); }
    const grid = h("div", { class: "ftg-cards-in" });
    if (cardsHost) { cardsHost.classList.add("ftg-host"); cardsHost.replaceChildren(grid); }

    const apply = () => {
      const reading = st.claims.length > 0;
      for (const host of [root, grid]) {
        for (const n of host.querySelectorAll("[data-ftg-state]")) n.removeAttribute("data-ftg-state");
        for (const n of host.querySelectorAll("[data-layer],[data-card]")) {
          if (!reading) { n.removeAttribute("data-claims"); continue; }
          const k = n.getAttribute("data-layer") || n.getAttribute("data-card");
          const ids = k === "mark" ? [n.getAttribute("data-mark")] : k === "spot" || k === "cursor" || k === "xticks" ? null : st.ev.by[k] || [];
          if (ids === null) n.removeAttribute("data-claims"); else n.setAttribute("data-claims", ids.join(" "));
        }
        for (const n of host.querySelectorAll(".ftg-badges")) {
          const ids = (n.parentNode.parentNode.getAttribute("data-claims") || "").split(" ").filter(Boolean);
          n.replaceChildren(...ids.map((i) => h("span", { class: "ftg-badge " + MARK_TONE[i] }, i)));
        }
      }
    };
    const setClaims = () => {
      st.claims = st.opts.reading || st.opts.claims ? claimsOf(st.opts.reading, st.opts.claims) : [];
      st.ev = evidence(st.claims);
    };
    const focus = (e) => {
      if (!st.claims.length) return;
      const id = e.detail && e.detail.id ? String(e.detail.id) : null;
      for (const n of [].concat([...root.querySelectorAll("[data-claims]")], [...grid.querySelectorAll("[data-claims]")])) {
        if (id === null) n.removeAttribute("data-ftg-state");
        else n.setAttribute("data-ftg-state", (n.getAttribute("data-claims") || "").split(" ").includes(id) ? "hot" : "dim");
      }
      root.setAttribute("data-ftg-hot", id || "");
    };
    document.addEventListener("ft:focus", focus);

    const showCross = (i) => {
      const c = st.chart;
      if (!c) return;
      st.cur = i === null ? null : clamp(i, 0, c.L.xs.length - 1);
      st.curDay = st.cur === null ? null : st.cur < st.m.hist.length ? st.m.hist[st.cur].d : st.cur - st.m.hist.length + 1;
      if (st.cur === null) { c.cross.setAttribute("hidden", ""); readEl.textContent = ""; return; }
      const xx = c.L.xs[st.cur], n = st.m.hist.length;
      const v = st.cur < n ? st.m.hist[st.cur].c : st.m.S;
      c.cross.removeAttribute("hidden");
      c.cross.firstChild.setAttribute("x1", xx);
      c.cross.firstChild.setAttribute("x2", xx);
      c.dot.setAttribute("cx", xx);
      c.dot.setAttribute("cy", c.L.y(v === null ? st.m.y0 : v));
      c.dot.toggleAttribute("hidden", st.cur >= n);
      const said = readout(st.m, st.cur);
      if (said !== readEl.textContent) readEl.textContent = said;
    };
    const indexOfDay = (k) => { if (typeof k === "number") return st.m.hist.length - 1 + k; const j = st.m.hist.findIndex((r) => r.d === k); return j < 0 ? null : j; };
    const nearest = (px) => { const xs = st.chart.L.xs; let b = 0; for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - px) < Math.abs(xs[b] - px)) b = i; return b; };

    const emitExpiry = (iso, source) => document.dispatchEvent(new CustomEvent("ft:expiry", { bubbles: true, detail: { expiry: iso, source } }));
    const chipRow = () => h("div", { class: "ftg-xchips", role: "group", "aria-label": st.saidAs || "Expiry" }, st.m.xp.rows.map((r) => h("button", { class: "ftg-xchip", type: "button", title: st.because ? st.because[r.expiry] : null, "aria-pressed": String(r.expiry === st.expiry), "data-expiry": r.expiry, onclick: () => st.pick(r.expiry, false), onfocus: (e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }) }, F.day(r.expiry), h("i", null, st.said ? st.said[r.expiry] || UI.DASH : r.dte + "d"))));
    const paintStack = () => {
      const c = st.chart, was = railBox.querySelector(".ftg-xchips"), left = was ? was.scrollLeft : null;
      railBox.replaceChildren();
      if (!c || !(c.L.stack || c.L.cdl) || !st.m.xp.rows.length) return;
      const row = chipRow(), on = row.querySelector('[aria-pressed="true"]');
      railBox.append(row);
      if (on) requestAnimationFrame(() => {
        if (row.scrollWidth <= row.clientWidth) return;
        const a = on.offsetLeft - row.firstChild.offsetLeft, room = row.clientWidth - 40;
        row.scrollLeft = left === null ? a - (room - on.offsetWidth) / 2 : clamp(left, a + on.offsetWidth - room, a);
      });
      if (c.L.stack) railBox.append(UI.luxName ? UI.luxName.strikes(strikeView(st.m, c.selRow()), () => { if (st.hook && st.hook.placed && st.cdl.on) st.hook.placed(); }) : miniRail(st.m, c.selRow(), Math.max(200, st.W)));
    };
    const EASE_OUT = "cubic-bezier(0.2, 0.8, 0.2, 1)";
    const animateRail = (svg, prevX) => {
      if (!svg || typeof svg.animate !== "function" || (UI.reduced && UI.reduced())) return;
      const cur = svg.querySelector("line.ftg-xc");
      const at = cur ? +cur.getAttribute("x1") : null;
      if (cur && prevX !== null && at !== null && Math.abs(prevX - at) > 0.5) cur.animate([{ transform: "translateX(" + (prevX - at) + "px)" }, { transform: "translateX(0px)" }], { duration: 340, easing: EASE_OUT });
      const axis = svg.querySelector('[data-layer="gamma"] line.ftg-axis');
      if (axis) {
        const ox = axis.getAttribute("x1") + "px 0px";
        svg.querySelectorAll('[data-layer="gamma"] rect[data-k]').forEach((b, i) => {
          b.style.transformOrigin = ox;
          b.animate([{ transform: "scaleX(0.12)", opacity: 0.35 }, { transform: "scaleX(1)", opacity: 1 }], { duration: 380, delay: Math.min(i * 7, 200), easing: EASE_OUT, fill: "backwards" });
        });
      }
      const band = svg.querySelector("rect.ftg-sig");
      if (band) band.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: EASE_OUT });
    };
    const repaintRail = (refocus) => {
      const c = st.chart;
      if (!c || !st.m) return;
      st.m.sel = st.expiry;
      const prevLine = c.svg.querySelector("line.ftg-xc");
      const prevX = prevLine ? +prevLine.getAttribute("x1") : null;
      c.repaint();
      animateRail(c.svg, prevX);
      descEl.textContent = describe(st.m) + (st.hook ? st.hook.said() : "");
      paintStack();
      if (refocus) { const on = c.svg.querySelector('.ftg-xt[aria-checked="true"]'); if (on) on.focus({ preventScroll: true }); }
    };
    const setExpiry = (iso, source, refocus) => {
      if (!st.m || !st.m.xp.rows.some((r) => r.expiry === iso) || (iso === st.expiry && !refocus)) return;
      const changed = iso !== st.expiry;
      st.expiry = iso;
      repaintRail(refocus);
      if (changed && source) emitExpiry(iso, source);
    };
    st.pick = (iso, refocus) => setExpiry(iso, "chart", refocus);
    const onExpiry = (e) => { const d = e.detail || {}; if (d.source !== "chart" && typeof d.expiry === "string" && d.expiry !== st.expiry) setExpiry(d.expiry, null, false); };
    document.addEventListener("ft:expiry", onExpiry);
    const onOdds = (e) => {
      st.said = (e.detail && e.detail.said) || null;
      st.because = (st.said && e.detail.because) || null;
      st.saidAs = st.said && e.detail.label ? e.detail.label + ", by expiry" : null;
      for (const g of railBox.querySelectorAll(".ftg-xchips")) g.setAttribute("aria-label", st.saidAs || "Expiry");
      for (const b of railBox.querySelectorAll(".ftg-xchip")) { const r = st.m.xp.rows.find((x) => x.expiry === b.dataset.expiry); if (r) b.querySelector("i").textContent = st.said ? st.said[r.expiry] || UI.DASH : r.dte + "d"; if (st.because && st.because[b.dataset.expiry]) b.title = st.because[b.dataset.expiry]; else b.removeAttribute("title"); }
    };
    document.addEventListener("ft:odds", onOdds);

    const paintChart = () => {
      if (st.dead || !chartHost || chartHost.hidden) return;
      const W = Math.max(200, Math.floor(chartHost.clientWidth || root.clientWidth || 600));
      const gs = st.hook && typeof st.hook.gamma === "function" ? st.hook.gamma() : null;
      st.m = model(st.card, st.range, Object.assign({}, st.x, { expiry: st.expiry, gs }, st.cdl.on ? { cdl: true, axis: st.cdl.axis } : st.hook && st.hook.input()));
      st.expiry = st.m.sel;
      legendEl.replaceChildren(...legend(st.m, layout(st.m, W, 400)));
      if (st.cdl.on && st.m.xp.rows.length && !railBox.querySelector(".ftg-xchips")) railBox.replaceChildren(chipRow());
      const room = chartHost.clientHeight - (root.offsetHeight - svgBox.offsetHeight);
      const fit = matchMedia(window.FlowsUI.lux ? "(min-width: 900px)" : "(min-width: 1100px)").matches && room >= 250;
      const Hh = fit ? clamp(Math.floor(room) - (window.FlowsUI.lux ? 6 : 20), 230, WIDE ? CHART_TALL : 640) : W < 520 ? (st.cdl.on ? clamp(Math.round(W * 0.95), 300, 420) : clamp(Math.round(W * 0.54), 170, 260)) : clamp(Math.min(Math.round(W * 0.396), matchMedia("(min-width: 900px)").matches && room > 99 ? ~~room - 20 : 520), 200, 520);
      st.W = W;
      st.H = Hh;
      const had = st.cur === null ? null : st.curDay;
      const c = drawChart(st.m, W, Hh, st);
      st.chart = c;
      const old = svgBox.querySelector(":scope > svg.ftg-svg");
      if (old) old.replaceWith(c.svg); else svgBox.append(c.svg);
      root.classList.toggle("is-cdl", st.cdl.on);
      root.insertBefore(lrow, W < 520 ? railBox : descEl);
      cdlHost.hidden = !st.cdl.on;
      if (st.cdl.on) { cdlHost.style.width = c.L.cw + "px"; cdlHost.style.height = Hh + "px"; }
      lrow.style.maxWidth = st.cdl.on && c.L.rail ? W - c.L.cw - 8 + "px" : "";
      if (!st.entered) { st.entered = true; animateRail(c.svg, null); }
      paintStack();
      legendEl.replaceChildren(...legend(st.m, c.L));
      descEl.textContent = describe(st.m) + (st.hook ? st.hook.said() : "");
      c.svg.setAttribute("aria-describedby", descEl.id);
      if (!c.L.cdl) c.svg.addEventListener("keydown", (e) => {
        const n = c.L.xs.length;
        const to = e.key === "ArrowRight" ? (st.cur === null ? st.m.hist.length - 1 : st.cur + 1) : e.key === "ArrowLeft" ? (st.cur === null ? st.m.hist.length - 1 : st.cur - 1) : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : e.key === "Escape" ? null : undefined;
        if (to === undefined) return;
        e.preventDefault();
        showCross(to);
      });
      if (!c.L.cdl) {
        c.svg.addEventListener("focus", () => { if (st.cur === null) showCross(st.m.hist.length - 1); });
        c.svg.addEventListener("blur", () => { if (c === st.chart) showCross(null); });
      }
      const point = (e) => {
        const r = c.svg.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
        if (e.pointerType === "mouse" && c.L.rail && px >= c.L.XR && py >= c.L.top && py <= c.L.plotB) { railAt(c, py); return; }
        st.railHover = false;
        if (c.rl) c.rl.setAttribute("hidden", "");
        if (c.rlt) c.rlt.setAttribute("hidden", "");
        if (c.L.cdl) { readEl.textContent = ""; return; }
        showCross(nearest(px));
      };
      c.svg.addEventListener("pointermove", point);
      c.svg.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") point(e); });
      c.svg.addEventListener("pointerleave", (e) => { if (e.pointerType !== "mouse") return; st.railHover = false; if (c.rl) c.rl.setAttribute("hidden", ""); if (c.rlt) c.rlt.setAttribute("hidden", ""); if (c.L.cdl) readEl.textContent = ""; showCross(null); });
      apply();
      if (had !== null && !c.L.cdl) showCross(indexOfDay(had));
      if (st.railHover && c.rl) railAt(c, Math.min(c.L.plotB, Math.max(c.L.top, st.railY)));
      else if (st.linked && c.L.cdl && c.rl) crossAt(st.linkedPx);
      if (st.hook && !st.cdl.on) st.hook.drawn();
      else if (st.hook && st.hook.placed) st.hook.placed();
    };
    const paintCards = () => {
      if (st.dead || !cardsHost) return;
      const LN = UI.luxName, own = { card: st.card, x: st.x }, list = LN ? LN.deck(cards(st.card, st.x), st.card, st.x, matchMedia("(min-width: 2000px) and (min-height: 1100px)").matches ? 8 : 6) : cards(st.card, st.x);
      if (LN) grid.style.setProperty("--n", String(list.length));
      const { drawn } = keep(grid, list, own);
      if (WIDE && !LN) grid.querySelectorAll(".ftg-card").forEach((el, i) => {
        const box = el.querySelector(".ftg-cb"), svg = box && box.querySelector("svg");
        if (!svg) return;
        const w = Math.max(CARD_W, Math.floor(box.clientWidth)), t = box.hasAttribute("data-tall") ? Math.min(CARD_TALL, Math.max(CARD_H, Math.floor(box.clientHeight) - 2)) : CARD_H;
        if (w + "x" + t !== (box.dataset.size || CARD_W + "x" + CARD_H)) { box.dataset.size = w + "x" + t; box.replaceChildren(cardChart(list[i], w, t)); }
      });
      apply();
      fitCards(grid);
      if (st.hook) st.hook.cards();
      if (UI.lux) for (const el of drawn) UI.lux.settle(el);
    };
    const paintAll = () => { paintChart(); paintCards(); };
    setClaims();
    paintAll();
    let ro = null;
    if (chartHost && typeof ResizeObserver === "function") {
      let last = chartHost.clientWidth;
      ro = new ResizeObserver(() => {
        const w = chartHost.clientWidth;
        if (w === last) return;
        last = w;
        cancelAnimationFrame(st.raf);
        st.raf = requestAnimationFrame(paintChart);
      });
      ro.observe(chartHost);
    }
    let rc = null;
    if (cardsHost && typeof ResizeObserver === "function") {
      let size = "";
      rc = new ResizeObserver(() => {
        const k = cardsHost.clientWidth + "x" + cardsHost.clientHeight;
        if (k === size) return;
        size = k;
        cancelAnimationFrame(st.fit);
        st.fit = requestAnimationFrame(() => { if (st.dead) return; if (WIDE) paintCards(); else fitCards(grid); });
      });
      rc.observe(cardsHost);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!st.dead) fitCards(grid); });
    return {
      setRange(r) { if (RANGES[r] && r !== st.range) { st.range = r; paintChart(); } },
      setExpiry(iso) { setExpiry(iso, "api", false); },
      expiry() { return st.expiry; },
      candles(on) {
        const want = Boolean(on);
        if (want !== st.cdl.on) { st.cdl.on = want; if (!want) st.cdl.axis = null; railBox.replaceChildren(); paintChart(); }
        return cdlHost;
      },
      axis(a) {
        const k = ["top", "bottom", "foot", "footH", "frame"];
        const next = a && typeof a === "object" && typeof a.top === "number" && typeof a.bottom === "number" && isFinite(a.top) && isFinite(a.bottom) && a.bottom > a.top
          ? { top: a.top, bottom: a.bottom, foot: num(a.foot), footH: num(a.footH), frame: num(a.frame) } : null;
        const prev = st.cdl.axis;
        if (prev === next || (prev && next && k.every((q) => prev[q] === next[q]))) return;
        st.cdl.axis = next;
        if (!st.cdl.on || st.dead) return;
        cancelAnimationFrame(st.cdlRaf);
        st.cdlRaf = requestAnimationFrame(() => { st.cdlRaf = 0; if (!st.dead) paintChart(); });
      },
      cross: (px) => crossAt(px),
      attach(hook) { st.hook = hook; return { st, root, grid, desc: descEl, paintChart, paintCards, setClaims }; },
      update(next) {
        if (st.hook && next && st.hook.update(next)) return;
        if (next && typeof next === "object") {
          for (const k of ["reading", "summary", "claims"]) if (k in next) st.opts[k] = next[k];
          if (typeof next.expiry === "string") st.expiry = next.expiry;
          if ("cardX" in next) st.x = Object.assign({}, st.x, { cardX: next.cardX });
          if ("tape" in next) st.x = Object.assign({}, st.x, { tape: next.tape });
          if (next.card) st.card = next.card;
        }
        setClaims();
        paintAll();
      },
      destroy() {
        st.dead = true;
        document.removeEventListener("ft:focus", focus);
        document.removeEventListener("ft:expiry", onExpiry);
        document.removeEventListener("ft:odds", onOdds);
        if (ro) ro.disconnect();
        if (rc) rc.disconnect();
        cancelAnimationFrame(st.raf);
        cancelAnimationFrame(st.fit);
        cancelAnimationFrame(st.cdlRaf);
        root.remove();
        grid.remove();
      },
    };
  }

  const glance = Object.freeze({ mount, model: Object.assign(model, { layout, cluster, cards, readout, describe, claims: claimsOf, evidence, evidenceOf: (layer) => EVIDENCE[layer] || null, stepsFor, expiries: expiryModel, liveColumn, LIVE_GAMMA, levels: levelsOf, defaultExpiry, skew: skewOf, smileAt, railReading: (m, row, K) => railParts(m, row, K).join(MID), miniRail, strikeView, quant, pathClock }) });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { tickerGlance: glance }));
})();
