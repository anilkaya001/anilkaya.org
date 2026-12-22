(() => {
  "use strict";

  const VOLMAP = Object.freeze({
    VERSION: 1,
    Z_MAX: 2.5,
    Z_STEP: 0.25,
    ROWS_MAX: 12,
    DOTS_MAX: 36,
    LEVELS: Object.freeze([
      Object.freeze({ id: "callWall", label: "Call wall" }),
      Object.freeze({ id: "putWall", label: "Put wall" }),
      Object.freeze({ id: "flip", label: "Gamma flip" }),
      Object.freeze({ id: "maxPain", label: "Max pain" }),
    ]),
    HISTORY_MIN: 20,
    CURVE_N: 60,
    SMILE_PAD: 0.08,
    SMILE_MIN: 0.04,
  });

  const VOLMAP_WHY = Object.freeze({
    engine: "This card carries no fitted expiries, so there is no surface to map.",
    rows: "No expiry on this card has a usable at-the-money volatility.",
    companion: "This name's companion record is not available for this session.",
    history: "Too few days of history at this expiry for a percentile.",
    gamma: "The feed returned no dealer gamma by strike and expiry for this name.",
    quoted: "Beyond the strikes that were quoted, so nothing is drawn.",
  });

  const fin = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const pos = (v) => (fin(v) !== null && v > 0 ? v : null);
  const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const okPanel = (p) => (isObj(p) && p.status === "ok" ? p : null);

  function zGrid() {
    const n = Math.round(VOLMAP.Z_MAX / VOLMAP.Z_STEP);
    const out = [];
    for (let j = -n; j <= n; j++) out.push(j * VOLMAP.Z_STEP);
    return out;
  }

  function zOf(strike, forward, sd) {
    const K = pos(strike), F = pos(forward), s = pos(sd);
    return K === null || F === null || s === null ? null : Math.log(K / F) / s;
  }

  function eventExpiry(card, cardX, expiries) {
    const term = okPanel(cardX && cardX.term);
    if (term && isDay(term.eventExpiry)) return term.eventExpiry;
    const event = isObj(card && card.engine) && isObj(card.engine.event) ? card.engine.event : null;
    const date = event && isDay(event.date) ? event.date : null;
    const asOf = isObj(card && card.engine) && isDay(card.engine.asOf) ? card.engine.asOf : null;
    if (date === null || (asOf !== null && date < asOf)) return null;
    const hit = expiries.filter((e) => e >= date).sort()[0];
    return hit === undefined ? null : hit;
  }

  function historyOf(term, expiry) {
    const rows = term && Array.isArray(term.expiries) ? term.expiries : [];
    const hit = rows.find((r) => isObj(r) && r.expiry === expiry);
    if (!hit) return null;
    const samples = fin(hit.samples);
    const band = { min: fin(hit.min), q1: fin(hit.q1), median: fin(hit.median), q3: fin(hit.q3), max: fin(hit.max), samples, pct: null, why: null };
    if (band.min === null || band.max === null || band.q1 === null || band.q3 === null || band.median === null) return null;
    if (samples === null || samples < VOLMAP.HISTORY_MIN) band.why = VOLMAP_WHY.history;
    else band.pct = fin(hit.pct);
    return band;
  }

  function smileOf(e, row, slice, readers) {
    const bands = typeof readers.readBands === "function" ? readers.readBands(e.bands) : [];
    const reach = VOLMAP.Z_MAX + VOLMAP.Z_STEP / 2;
    const quotes = bands.map((b) => ({ strike: b.K, z: zOf(b.K, row.F, row.sd), lo: b.lo, hi: b.hi })).filter((q) => Math.abs(q.z) <= reach);
    if (!quotes.length) return null;
    const curve = [];
    if (slice && row.zq !== null) {
      const from = Math.max(-reach, row.zq[0]), to = Math.min(reach, row.zq[1]);
      for (let i = 0; i <= VOLMAP.CURVE_N; i++) {
        const z = from + ((to - from) * i) / VOLMAP.CURVE_N, iv = fin(readers.sliceVolK(slice, z * row.sd));
        if (iv !== null) curve.push([z, iv]);
      }
    }
    const seen = quotes.map((q) => (q.lo + q.hi) / 2).concat(curve.map((p) => p[1]));
    const lo = Math.min(...seen), hi = Math.max(...seen), pad = Math.max(VOLMAP.SMILE_PAD * (hi - lo), VOLMAP.SMILE_MIN / 2 - (hi - lo) / 2);
    return { quotes, curve, share: slice ? fin(e.smile.fitInTwoSided) : null, two: fin(e.smile.twoSided), kept: bands.length, lo: Math.max(0, lo - pad), hi: hi + pad };
  }

  function rowOf(e, readers, z, term, eventDay) {
    const dte = fin(e.dte), T = pos(e.T), F = pos(isObj(e.forward) ? e.forward.F : null);
    if (!isDay(e.expiry) || dte === null || !(dte > 0) || T === null || F === null) return null;
    const smile = isObj(e.smile) ? e.smile : null;
    const gate = readers.smileGate(smile);
    const slice = gate.sound ? readers.sliceFromSummary(e) : null;
    const fitted = slice ? fin(readers.sliceVolK(slice, 0)) : null;
    const atm = pos(fitted !== null ? fitted : smile ? smile.atmIv : null);
    const sd = atm === null ? null : atm * Math.sqrt(T);
    const kq = smile && Array.isArray(smile.kq) && fin(smile.kq[0]) !== null && fin(smile.kq[1]) !== null && smile.kq[1] > smile.kq[0] ? [smile.kq[0], smile.kq[1]] : null;
    const row = {
      expiry: e.expiry, dte, T, F, state: gate.state, why: gate.why, atm, sd,
      n: smile ? fin(smile.n) : null, fitInSpread: smile ? fin(smile.fitInSpread) : null, rmse: smile ? fin(smile.rmseIvPts) : null,
      kq, zq: kq !== null && sd !== null ? [kq[0] / sd, kq[1] / sd] : null,
      iv: z.map(() => null), inside: z.map(() => false), strike: z.map((v) => (sd === null ? null : F * Math.exp(v * sd))),
      rr25: null, bf25: null, put25: null, call25: null,
      event: eventDay !== null && e.expiry === eventDay, history: historyOf(term, e.expiry),
      lo: sd === null ? null : F * Math.exp(-sd), hi: sd === null ? null : F * Math.exp(sd), smile: null,
    };
    if (sd === null) return row;
    if (smile) row.smile = smileOf(e, row, slice, readers);
    if (slice) {
      for (let j = 0; j < z.length; j++) {
        const k = z[j] * sd;
        const inside = kq !== null && k >= kq[0] - 1e-12 && k <= kq[1] + 1e-12;
        row.inside[j] = inside;
        row.iv[j] = inside ? fin(readers.sliceVolK(slice, k)) : null;
      }
      const m = readers.skewMetrics(slice);
      if (m && isObj(m.strikes) && isObj(m.vols)) {
        const stored = (v, own) => (fin(v) !== null ? v : fin(own));
        row.rr25 = stored(smile.rr25, m.rr25);
        row.bf25 = stored(smile.bf25, m.bf25);
        const mark = (K, vol) => (pos(K) === null || fin(vol) === null ? null : { strike: K, z: Math.log(K / F) / sd, iv: vol });
        row.put25 = mark(m.strikes.put25, m.vols.put25);
        row.call25 = mark(m.strikes.call25, m.vols.call25);
      }
    } else if (gate.state === "flat") {
      const mid = z.indexOf(0);
      row.inside[mid] = true;
      row.iv[mid] = atm;
    }
    return row;
  }

  function levelsOf(card, rows) {
    const levels = isObj(card.engine.levels) ? card.engine.levels : {};
    const out = [];
    for (const def of VOLMAP.LEVELS) {
      const strike = pos(levels[def.id]);
      if (strike === null) continue;
      const z = rows.map((r) => zOf(strike, r.F, r.sd));
      out.push({ id: def.id, label: def.label, strike, z, shown: z.map((v) => v !== null && Math.abs(v) <= VOLMAP.Z_MAX) });
    }
    return out;
  }

  function gammaOf(card, rows) {
    const panel = okPanel(isObj(card.panels) ? card.panels.surface : null);
    if (!panel || !Array.isArray(panel.expiries) || !Array.isArray(panel.strikes) || !Array.isArray(panel.grid)) return { status: "unavailable", why: VOLMAP_WHY.gamma, dots: [], total: 0, peak: null };
    const all = [];
    rows.forEach((r, i) => {
      const col = panel.expiries.indexOf(r.expiry);
      if (col < 0 || r.sd === null) return;
      const net = new Map();
      panel.strikes.forEach((strike, s) => {
        const cells = Array.isArray(panel.grid[s]) ? panel.grid[s] : null;
        const v = cells ? fin(cells[col]) : null;
        const z = zOf(strike, r.F, r.sd);
        if (v === null || v === 0 || z === null || Math.abs(z) >= VOLMAP.Z_MAX + VOLMAP.Z_STEP / 2) return;
        const j = Math.round((z + VOLMAP.Z_MAX) / VOLMAP.Z_STEP);
        const cell = net.get(j) || { v: 0, n: 0 };
        cell.v += v;
        cell.n += 1;
        net.set(j, cell);
      });
      for (const [j, cell] of net) if (cell.v !== 0) all.push({ row: i, col: j, z: (j - Math.round(VOLMAP.Z_MAX / VOLMAP.Z_STEP)) * VOLMAP.Z_STEP, v: cell.v, n: cell.n });
    });
    all.sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.row - b.row || a.col - b.col);
    const dots = all.slice(0, VOLMAP.DOTS_MAX);
    return { status: dots.length ? "ok" : "quiet", why: dots.length ? null : VOLMAP_WHY.gamma, dots, total: all.length, peak: dots.length ? Math.abs(dots[0].v) : null };
  }

  function tilesOf(card, cardX) {
    const cone = okPanel(cardX && cardX.cone), rv = okPanel(cardX && cardX.rv), vrp = okPanel(cardX && cardX.vrp), dyn = okPanel(cardX && cardX.ivDyn);
    const liq = isObj(card.engine.liquidity) ? card.engine.liquidity : null;
    const ahead = vrp && isObj(vrp.exAnte) ? vrp.exAnte : null;
    const absent = cardX ? null : VOLMAP_WHY.companion;
    return [
      { id: "iv30", label: "Implied, 30 days", value: cone ? fin(cone.iv30) : null, unit: "vol", extra: cone ? fin(cone.pct30) : null, extraUnit: "percentile", why: absent },
      { id: "rv21", label: "Realised, 21 sessions", value: rv ? fin(rv.cc21) : null, unit: "vol", extra: null, extraUnit: null, why: absent },
      { id: "premium", label: "Implied less realised", value: ahead ? fin(ahead.vrp) : null, unit: "points", extra: ahead ? fin(ahead.xPct) : null, extraUnit: "percentile", why: absent },
      { id: "volOfVol", label: "Vol of vol", value: dyn ? fin(dyn.volOfVolRel) : null, unit: "vol", extra: null, extraUnit: null, why: absent },
      { id: "halfLife", label: "Half-life", value: dyn ? fin(dyn.halfLife) : null, unit: "sessions", extra: dyn ? fin(dyn.longRun) : null, extraUnit: "vol", why: absent },
      { id: "spotVol", label: "Spot and vol", value: dyn ? fin(dyn.spotVolCorr) : null, unit: "correlation", extra: null, extraUnit: null, why: absent },
      { id: "spread", label: "Option spread", value: liq ? fin(liq.medianRelSpread) : null, unit: "share", extra: null, extraUnit: null, tier: liq && typeof liq.tier === "string" ? liq.tier : null, why: null },
    ];
  }

  function buildVolMap(card, cardX, readers) {
    const engine = isObj(card) && isObj(card.engine) ? card.engine : null;
    const base = { v: VOLMAP.VERSION, ticker: isObj(card) && typeof card.ticker === "string" ? card.ticker : null, asOf: engine && isDay(engine.asOf) ? engine.asOf : null, spot: engine ? pos(engine.spot) : null };
    const list = engine && Array.isArray(engine.expiries) ? engine.expiries.filter(isObj) : [];
    if (!list.length) return { ...base, status: "unavailable", why: VOLMAP_WHY.engine, z: zGrid(), rows: [] };
    const x = isObj(cardX) ? cardX : null;
    const z = zGrid();
    const term = okPanel(x && x.term);
    const eventDay = eventExpiry(card, x, list.map((e) => e.expiry).filter(isDay));
    const every = list.map((e) => rowOf(e, readers, z, term, eventDay)).filter(Boolean).sort((a, b) => a.dte - b.dte || (a.expiry < b.expiry ? -1 : 1));
    const rows = every.slice(0, VOLMAP.ROWS_MAX);
    if (!rows.some((r) => r.atm !== null)) return { ...base, status: "unavailable", why: VOLMAP_WHY.rows, z, rows };
    const drawn = rows.flatMap((r) => r.iv.filter((v) => v !== null));
    const gaps = rows.flatMap((r) => (r.atm === null ? [] : r.iv.filter((v) => v !== null).map((v) => Math.abs(v - r.atm))));
    const checks = isObj(engine.surface) ? engine.surface : null;
    const count = (v) => (Array.isArray(v) ? v.length : null);
    return {
      ...base, status: "ok", why: null, z, rows, more: every.length - rows.length,
      sound: rows.filter((r) => r.state === "sound").length,
      scale: { lo: drawn.length ? Math.min(...drawn) : null, hi: drawn.length ? Math.max(...drawn) : null, gap: gaps.length ? Math.max(...gaps) : null },
      levels: levelsOf(card, rows),
      gamma: gammaOf(card, rows),
      event: { expiry: eventDay, date: isObj(engine.event) && isDay(engine.event.date) ? engine.event.date : null, shown: rows.some((r) => r.event) },
      tiles: tilesOf(card, x),
      checks: checks ? { ok: checks.ok === true, checked: fin(checks.checked), repaired: count(checks.repaired), violations: count(checks.violations), flat: count(checks.flat) } : null,
      companion: x !== null,
    };
  }

  function cellSaid(row, j, z) {
    if (!row || row.sd === null) return null;
    const iv = row.iv[j];
    return { expiry: row.expiry, dte: row.dte, z: z[j], strike: row.strike[j], iv, over: iv === null || row.atm === null ? null : iv - row.atm, why: iv === null ? (row.state === "sound" ? VOLMAP_WHY.quoted : row.why) : null };
  }

  const GEO = Object.freeze({ ROW_MIN: 23, ROW_MAX: 36, ROW_TALL: 72, ROWS_PX: 250, WIDE: Object.freeze([[2000, 1.4], [1500, 1.2]]), GAP: 2, TOP: 22, FOOT: 24, LEFT: 98, LEFT_NARROW: 60, NARROW: 560, RAIL_FROM: 900, RAIL: Object.freeze([150, 104, 96]), RAIL_GAP: 16, PAD: 6, DOT_MIN: 1.8, DOT_MAX: 5.5, TICK_PX: 80, TICKS_MIN: 4, TICKS_MAX: 16, WORD: 76, WORD_W: 62, WORD_GAP: 8, STRIP: Object.freeze([72, 150]), STRIP_OF: 0.24, STRIP_HEAD: 20, STRIP_GAP: 6, COUNT: 340, WHISKER: 2.5, RING_UNDER: 4, RING: 2.4 });
  const HALF = VOLMAP.Z_STEP / 2;
  const SPAN = VOLMAP.Z_MAX + HALF;

  function niceStep(raw) {
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  }

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function layout(m, o) {
    const width = Math.max(240, Math.floor(o.width));
    const view = o.view === "grid" ? "grid" : "cone";
    const narrow = width < GEO.NARROW;
    const rail = width >= GEO.RAIL_FROM;
    const left = narrow ? GEO.LEFT_NARROW : GEO.LEFT;
    const railW = rail ? GEO.RAIL[0] + GEO.RAIL[1] + GEO.RAIL[2] + GEO.RAIL_GAP : 0;
    const x0 = left, x1 = width - GEO.PAD - railW;
    const pw = x1 - x0;
    const usable = m.rows.filter((r) => r.sd !== null);
    let lo = Infinity, hi = -Infinity;
    for (const r of usable) { lo = Math.min(lo, Math.log(r.F) - SPAN * r.sd); hi = Math.max(hi, Math.log(r.F) + SPAN * r.sd); }
    const cone = view === "cone" && usable.length > 0 && hi > lo;
    const xLog = (L) => x0 + ((L - lo) / (hi - lo)) * pw;
    const xOf = (r, z) => (cone ? xLog(Math.log(r.F) + z * r.sd) : x0 + ((z + SPAN) / (2 * SPAN)) * pw);
    const count = Math.max(1, m.rows.length);
    const wide = GEO.WIDE.find(([from]) => width >= from);
    const open = m.rows.some((r) => r.smile);
    const plot = open ? Math.max(GEO.STRIP[0], Math.min(GEO.STRIP[1], Math.round((Number.isFinite(o.tall) ? o.tall : 0) * GEO.STRIP_OF))) : 0;
    const below = open ? GEO.STRIP_HEAD + plot + GEO.STRIP_GAP : 0;
    const room = Number.isFinite(o.tall) ? o.tall - below : null;
    const tall = room !== null && room > GEO.ROWS_PX;
    const rowH = Math.round(Math.max(GEO.ROW_MIN, Math.min(tall ? GEO.ROW_TALL : GEO.ROW_MAX, Math.floor((tall ? room : GEO.ROWS_PX) / count) - GEO.GAP)) * (wide && !tall ? wide[1] : 1));
    const yOf = (i) => GEO.TOP + i * (rowH + GEO.GAP);
    const rows = m.rows.map((r, i) => {
      const y = yOf(i);
      if (r.sd === null) return { y, h: rowH, mid: y + rowH / 2, cells: [], x0: x0, x1: x1, atm: null, sigma: null, put25: null, call25: null };
      return {
        y, h: rowH, mid: y + rowH / 2, cells: m.z.map((z) => [xOf(r, z - HALF), xOf(r, z + HALF)]), x0: xOf(r, -SPAN), x1: xOf(r, SPAN),
        atm: xOf(r, 0), sigma: [xOf(r, -1), xOf(r, 1)], put25: r.put25 && Math.abs(r.put25.z) <= SPAN ? xOf(r, r.put25.z) : null, call25: r.call25 && Math.abs(r.call25.z) <= SPAN ? xOf(r, r.call25.z) : null,
      };
    });
    const levels = (m.levels || []).map((l) => {
      if (cone) {
        const L = Math.log(l.strike);
        const inDomain = L >= lo && L <= hi;
        return { id: l.id, label: l.label, strike: l.strike, side: inDomain ? 0 : L < lo ? -1 : 1, runs: inDomain && rows.length ? [[[xLog(L), rows[0].y], [xLog(L), rows[rows.length - 1].y + rowH]]] : [] };
      }
      const runs = [];
      let run = null;
      m.rows.forEach((r, i) => {
        if (r.sd === null || !l.shown[i]) { run = null; return; }
        if (run === null) { run = []; runs.push(run); }
        const x = xOf(r, l.z[i]);
        run.push([x, rows[i].y], [x, rows[i].y + rowH]);
      });
      return { id: l.id, label: l.label, strike: l.strike, side: 0, runs };
    });
    const peak = m.gamma && m.gamma.peak ? m.gamma.peak : null;
    const dots = peak === null ? [] : m.gamma.dots.map((d) => ({ x: xOf(m.rows[d.row], d.z), y: rows[d.row].mid, r: GEO.DOT_MIN + (GEO.DOT_MAX - GEO.DOT_MIN) * Math.sqrt(Math.abs(d.v) / peak), long: d.v > 0 }));
    const spotX = cone && m.spot !== null && Math.log(m.spot) >= lo && Math.log(m.spot) <= hi ? xLog(Math.log(m.spot)) : null;
    rows.forEach((R, i) => {
      const r = m.rows[i];
      if (r.sd === null) { R.word = { x: (x0 + x1) / 2, anchor: "middle" }; return; }
      if (r.state === "sound") { R.word = null; return; }
      const taken = [[R.atm, R.atm], [R.sigma[0], R.sigma[0]], [R.sigma[1], R.sigma[1]]];
      for (const x of [R.put25, R.call25]) if (x !== null) taken.push([x - 4, x + 4]);
      for (const d of dots) if (d.y === R.mid) taken.push([d.x - d.r, d.x + d.r]);
      for (const l of levels) for (const run of l.runs) for (let k = 0; k + 1 < run.length; k += 2) if (run[k][1] <= R.mid && run[k + 1][1] >= R.mid) taken.push([run[k][0], run[k][0]]);
      if (spotX !== null) taken.push([spotX, spotX]);
      const free = (a, b) => taken.every(([p, q]) => q < a - 2 || p > b + 2);
      const g = GEO.WORD_GAP, w = GEO.WORD_W;
      const places = [
        { fits: R.atm - R.x0 >= GEO.WORD, x: R.x0 + g, anchor: "start", a: R.x0 + g, b: R.x0 + g + w },
        { fits: R.x0 - g - w >= x0, x: R.x0 - g, anchor: "end", a: R.x0 - g - w, b: R.x0 - g },
        { fits: R.x1 - R.atm >= GEO.WORD, x: R.x1 - g, anchor: "end", a: R.x1 - g - w, b: R.x1 - g },
        { fits: R.x1 + GEO.WORD <= x1, x: R.x1 + g, anchor: "start", a: R.x1 + g, b: R.x1 + g + w },
      ].filter((p) => p.fits);
      const at = places.find((p) => free(p.a, p.b)) || places[0] || null;
      R.word = at ? { x: at.x, anchor: at.anchor } : null;
    });
    let ticks;
    if (cone) {
      const pLo = Math.exp(lo), pHi = Math.exp(hi), step = niceStep((pHi - pLo) / Math.max(GEO.TICKS_MIN, Math.min(GEO.TICKS_MAX, Math.floor(pw / GEO.TICK_PX))));
      ticks = [];
      for (let p = Math.ceil(pLo / step) * step; p <= pHi + 1e-9; p += step) ticks.push({ x: xLog(Math.log(p)), value: p, kind: "price", dp: step >= 1 ? 0 : 2 });
    } else ticks = [-2, -1, 0, 1, 2].map((z) => ({ x: x0 + ((z + SPAN) / (2 * SPAN)) * pw, value: z, kind: "sigma" }));
    const foot = GEO.TOP + count * (rowH + GEO.GAP) - GEO.GAP, base = foot + below;
    const strip = open ? { head: foot + GEO.STRIP_HEAD - 6, y0: foot + GEO.STRIP_HEAD, y1: foot + GEO.STRIP_HEAD + plot } : null;
    if (strip) rows.forEach((R, i) => {
      const r = m.rows[i], q = r.smile;
      if (!q) { R.smile = null; return; }
      const Y = (v) => strip.y1 - clamp01((v - q.lo) / (q.hi - q.lo)) * plot;
      const marks = q.quotes.filter((b) => b.hi >= q.lo && b.lo <= q.hi).map((b) => {
        let a = Y(b.lo), c = Y(b.hi);
        const tight = a - c < GEO.RING_UNDER;
        if (a - c < GEO.WHISKER) { const at = (a + c) / 2; a = at + GEO.WHISKER / 2; c = at - GEO.WHISKER / 2; }
        return [xOf(r, b.z), a, c, tight];
      });
      const step = niceStep((q.hi - q.lo) / 2.6), ticks = [];
      for (let v = Math.ceil(q.lo / step - 1e-9) * step; v <= q.hi + 1e-12; v += step) ticks.push([Y(v), v]);
      R.smile = { marks, line: q.curve.map(([z, v]) => [xOf(r, z), Y(v)]), ticks };
    });
    const height = base + GEO.FOOT;
    const railX = rail ? [x1 + GEO.RAIL_GAP, x1 + GEO.RAIL_GAP + GEO.RAIL[0], x1 + GEO.RAIL_GAP + GEO.RAIL[0] + GEO.RAIL[1]] : null;
    return { width, height, rowH, view: cone ? "cone" : "grid", narrow, rail, left, x0, x1, rows, levels, dots, ticks, railX, spot: spotX, domain: cone ? [lo, hi] : null, base, strip };
  }

  function tone(m, row, j) {
    const iv = row.iv[j];
    if (iv === null) return null;
    const { lo, hi, gap } = m.scale;
    const level = hi > lo ? clamp01((iv - lo) / (hi - lo)) : 0.5;
    const over = row.atm === null ? 0 : iv - row.atm;
    return { level, skew: gap > 0 ? clamp01(Math.abs(over) / gap) : 0, sign: over > 0 ? 1 : over < 0 ? -1 : 0 };
  }

  if (typeof document === "undefined") {
    globalThis.__VolMapTest = Object.freeze({ VOLMAP, VOLMAP_WHY, GEO, model: buildVolMap, layout, tone, cellSaid, zGrid, zOf, niceStep });
    return;
  }

  const UI = window.FlowsUI;
  if (!UI) return;
  const { h, s, F, DASH } = UI;
  const MAPS = new WeakMap();
  let SERIAL = 0;
  const WORD = Object.freeze({ sound: "Fitted", flat: "One level", bound: "Kinked fit", thin: "Few quotes", loose: "Loose fit", none: "No fit" });
  const holder = document.querySelector('i[data-defer="volmap"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href) { done(false); return; }
    if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });

  const vol = (v) => (v === null ? DASH : F.pct(v, 1));
  const share = (v) => (v === null ? DASH : F.pct(v, 0));
  const points = (v) => (v === null ? DASH : F.pts(v, 1));
  const sigmas = (z) => (Math.abs(z) < 1e-9 ? "at the forward" : F.signed(z, 2) + " SD");
  const expirySaid = (r) => F.day(r.expiry) + " · " + r.dte + "d";

  function tileFigure(t) {
    if (t.value === null) return DASH;
    if (t.unit === "vol") return F.pct(t.value, 1);
    if (t.unit === "points") return F.pts(t.value, 1) + " pts";
    if (t.unit === "sessions") return F.px(t.value, 1);
    if (t.unit === "correlation") return F.signed(t.value, 2);
    return F.pct(t.value, 1);
  }

  const TILE_NOTE = Object.freeze({ iv30: "annualised", rv21: "close to close", premium: "30-day less 21-session", volOfVol: "annualised", halfLife: "sessions", spotVol: "daily changes", spread: "median" });
  const TILE_SAID = Object.freeze({
    iv30: "The 30-day implied volatility, annualised, and the share of the past year's days at or below it.",
    rv21: "Realised volatility: the standard deviation of the last 21 sessions' close-to-close returns, annualised.",
    premium: "The 30-day implied volatility less the 21-session realised volatility, in volatility points, and the share of the past year at or below it.",
    volOfVol: "How much the 30-day implied volatility itself moves: the standard deviation of its daily log changes over a year, annualised.",
    halfLife: "Sessions for half of a gap between the 30-day implied volatility and its long-run level to close, from its day-to-day persistence over a year.",
    spotVol: "The correlation of daily price changes with daily changes of the 30-day implied volatility over a year.",
    spread: "The median quoted spread of this name's options as a share of the mid, and the liquidity tier it puts the name in.",
  });

  function tileNote(t) {
    if (t.value === null) return t.why || "Not on this name's record.";
    if (t.id === "spread") return TILE_NOTE.spread + (t.tier === null ? "" : " · tier " + t.tier);
    if (t.id === "halfLife") return TILE_NOTE.halfLife + (t.extra === null ? "" : ", toward " + F.pct(t.extra, 1));
    if (t.extra !== null && t.extraUnit === "percentile") return "≥ " + F.pct(t.extra, 0) + " of the year";
    return TILE_NOTE[t.id] || "";
  }

  const restRow = (m, want) => m.rows.find((r) => r.expiry === want && r.sd !== null) || m.rows.find((r) => r.state === "sound" && r.dte >= 7 && r.dte <= 60) || m.rows.find((r) => r.sd !== null) || null;

  function restSaid(m, want) {
    const pick = restRow(m, want);
    if (!pick) return "";
    const move = pick.sd === null ? "" : ", one standard deviation is " + F.px(pick.lo, 2) + " to " + F.px(pick.hi, 2);
    const wings = pick.put25 && pick.call25 ? ", 25Δ put " + vol(pick.put25.iv) + " and call " + vol(pick.call25.iv) : "";
    return expirySaid(pick) + ": at the money " + vol(pick.atm) + move + wings + ".";
  }

  function cellLine(m, i, j) {
    const said = cellSaid(m.rows[i], j, m.z);
    if (!said) return m.rows[i] ? expirySaid(m.rows[i]) + ": " + (m.rows[i].why || VOLMAP_WHY.rows) : "";
    const head = F.day(said.expiry) + " · " + said.dte + "d · strike " + F.px(said.strike, 2) + " (" + sigmas(said.z) + ")";
    if (said.iv === null) return head + " · " + DASH + " " + said.why;
    return head + " · implied " + vol(said.iv) + (said.over === null || Math.abs(said.z) < 1e-9 ? "" : " · " + points(said.over) + " pts against at the money");
  }

  const whole = (v) => Math.floor(100 * v + 1e-6) / 100;
  const insideSaid = (q) => (q.share === null ? null : F.pct(whole(q.share), 0) + " of quotes inside");
  const counted = (r) => (r.smile && r.smile.two !== null ? { n: r.smile.two, share: r.smile.share === null ? null : whole(r.smile.share) } : { n: r.n, share: r.fitInSpread });

  function mount(host, raw) {
    const prev = MAPS.get(host);
    if (prev) prev.destroy();
    const S = prev ? prev.state : { view: null, ink: "level", levels: true, gamma: true, sel: null, hover: null };
    const api = { state: S, model: null, layout: null, want: typeof raw.expiry === "function" ? raw.expiry : null, quotes: raw.card && raw.card.engine ? raw.card.engine.quotes : null, destroy() { S.dead = true; if (api.ro) api.ro.disconnect(); host.removeAttribute("aria-busy"); }, ro: null };
    S.dead = false;
    MAPS.set(host, api);
    host.setAttribute("aria-busy", "true");
    styled.then((ok) => {
      if (S.dead || MAPS.get(host) !== api) return;
      host.removeAttribute("aria-busy");
      host.classList.remove("is-slot");
      if (!ok) { host.replaceChildren(h("p", { class: "vm-unstyled", role: "status" }, "The volatility map could not load its styles. Reload the page to try again.")); return; }
      const Q = window.FlowsQuant;
      const m = api.model = Q && Q.smileGate && Q.sliceFromSummary && Q.sliceVolK && Q.skewMetrics ? buildVolMap(raw.card, raw.cardX, Q) : { status: "unavailable", why: "The smile reader did not load.", rows: [] };
      if (m.status !== "ok") { host.replaceChildren(h("p", { class: "vm-none", role: "note" }, m.why)); return; }
      build(host, api, m);
    });
    return api;
  }

  function build(host, api, m) {
    const S = api.state;
    const svg = s("svg", { class: "vm-svg", role: "img", tabindex: "0", focusable: "true" });
    const desc = h("p", { class: "vm-desc", id: "vmDesc" + ++SERIAL });
    svg.setAttribute("aria-describedby", desc.id);
    const read = h("p", { class: "vm-read", role: "status", "aria-live": "polite" });
    const stage = h("div", { class: "vm-stage" }, svg);
    const wrap = h("div", { class: "vm", "data-ink": S.ink });

    const tiles = h("dl", { class: "vm-tiles" }, m.tiles.map((t) => h("div", { class: "vm-tile", "data-tile": t.id, "data-absent": t.value === null ? "" : null, title: TILE_SAID[t.id] || null },
      h("dt", null, t.label), h("dd", null, h("b", { class: "ui-tnum" }, tileFigure(t)), h("span", null, tileNote(t))))));

    const viewSeg = UI.segmented("Strike axis", [{ label: "Price", title: "Each expiry as wide as its own two and a half standard deviations, on a price axis" }, { label: "Standard deviations", title: "Every expiry on its own standard deviations, so rows compare" }],
      (i) => { S.view = i === 0 ? "cone" : "grid"; S.sel = S.hover = null; paint(); }, 0);
    const inkSeg = UI.segmented("Colour", [{ label: "Level", title: "Implied volatility" }, { label: "Skew", title: "Implied volatility less the expiry's at-the-money volatility" }],
      (i) => { S.ink = i === 0 ? "level" : "skew"; wrap.dataset.ink = S.ink; legend(); }, S.ink === "skew" ? 1 : 0);
    const toggle = (key, label) => {
      const b = h("button", { class: "vm-tog", type: "button", "aria-pressed": String(S[key]) }, label);
      b.addEventListener("click", () => { S[key] = !S[key]; b.setAttribute("aria-pressed", String(S[key])); paint(); });
      return b;
    };
    const levelsBtn = m.levels.length ? toggle("levels", "Levels") : null;
    const gammaBtn = m.gamma.dots.length ? toggle("gamma", "Dealer gamma") : null;
    const keys = h("div", { class: "vm-keys" });
    const bar = h("div", { class: "vm-bar" }, viewSeg, inkSeg, h("div", { class: "vm-togs", role: "group", "aria-label": "Overlays" }, levelsBtn, gammaBtn));

    const table = h("table", { class: "vm-table" },
      h("caption", null, m.ticker + " implied volatility by expiry"),
      h("thead", null, h("tr", null, ["Expiry", "Days", "At the money", "Year percentile", "One standard deviation", "25Δ put", "25Δ call", "Risk reversal", "Butterfly", "Quotes", "In spread", "Fit"].map((t) => h("th", { scope: "col" }, t)))),
      h("tbody", null, m.rows.map((r) => h("tr", null,
        h("th", { scope: "row" }, F.day(r.expiry) + (r.event ? " · earnings" : "")), h("td", null, String(r.dte)), h("td", null, vol(r.atm)),
        h("td", { title: r.history && r.history.why ? r.history.why : null }, r.history && r.history.pct !== null ? share(r.history.pct) : DASH),
        h("td", null, r.sd === null ? DASH : F.px(r.lo, 2) + " to " + F.px(r.hi, 2)),
        h("td", null, r.put25 ? vol(r.put25.iv) : DASH), h("td", null, r.call25 ? vol(r.call25.iv) : DASH),
        h("td", null, r.rr25 === null ? DASH : points(r.rr25)), h("td", null, r.bf25 === null ? DASH : points(r.bf25)),
        h("td", null, counted(r).n === null ? DASH : String(counted(r).n)), h("td", null, counted(r).share === null ? DASH : share(counted(r).share)),
        h("td", { title: r.why || null }, WORD[r.state] || DASH)))));
    const twin = h("details", { class: "vm-twin" }, h("summary", null, "Table"), h("div", { class: "vm-twin-in" }, table));

    const c = m.checks;
    const checked = c && c.checked !== null ? "Arbitrage checks ran on " + c.checked + " strike and calendar pairs: " + (c.violations === 0 ? "none broken" : c.violations + " broken") + (c.repaired ? ", " + c.repaired + " " + (c.repaired === 1 ? "expiry" : "expiries") + " repaired" : "") + (c.flat ? ", " + c.flat + " left as one level" : "") + "." : null;
    const lastDay = m.rows.length ? m.rows[m.rows.length - 1].expiry : null;
    const eventLine = m.event.expiry === null || m.event.shown ? null : lastDay !== null && m.event.expiry < lastDay ? "The expiry holding the report, " + F.day(m.event.expiry) + ", is not mapped." : "The next report falls after the last expiry mapped.";
    const q = api.quotes, at = q && q.basis === "preclose" && q.at ? "Quotes read " + F.day(String(q.at).slice(0, 10)) + " " + F.time(q.at) + ", spot " + F.px(q.px) + "." : null;
    const foot = h("p", { class: "vm-foot" }, [at, checked, eventLine, m.more > 0 ? m.more + " later " + (m.more === 1 ? "expiry is" : "expiries are") + " not mapped." : null].filter(Boolean).join(" "));

    wrap.append(bar, read, stage, keys, tiles, foot, twin, desc);
    host.replaceChildren(wrap);

    const cellOf = (L, x, y) => {
      for (let i = 0; i < L.rows.length; i++) {
        const R = L.rows[i];
        if (y < R.y || y > R.y + R.h || !R.cells.length) continue;
        for (let j = 0; j < R.cells.length; j++) if (x >= R.cells[j][0] && x <= R.cells[j][1]) return [i, j];
      }
      return null;
    };

    function smile(L, i) {
      const g = s("g", { class: "vm-smile" }, svg), r = m.rows[i], R = L.rows[i], q = r && r.smile, P = L.strip;
      if (!r) return;
      if (!q) { s("text", { class: "vm-smile-t", x: L.x0, y: P.head, text: F.day(r.expiry) + " · " + (r.sd === null ? WORD.none.toLowerCase() : "no quote with a bid and an ask") }, g); return; }
      const said = insideSaid(q), cut = q.two !== null && q.kept < q.two && L.x1 - L.x0 >= GEO.COUNT ? " · " + F.num(q.kept) + " of " + F.num(q.two) + " drawn" : "";
      for (const [y, v] of R.smile.ticks) {
        s("path", { class: "vm-smile-g", d: "M" + L.x0 + " " + y + "H" + L.x1 }, g);
        s("text", { class: "vm-smile-v", x: L.left - 10, y: Math.min(P.y1, Math.max(P.y0 + 8, y + 4)), "text-anchor": "end", text: F.pct(v, 0) }, g);
      }
      s("path", { class: "vm-wk", "data-n": R.smile.marks.length, d: R.smile.marks.map(([x, a, b]) => "M" + x + " " + a + "V" + b).join("") }, g);
      if (R.smile.line.length > 1) s("path", { class: "vm-smile-c", d: "M" + R.smile.line.map(([x, y]) => x + " " + y).join("L") }, g);
      const rings = R.smile.marks.filter((k) => k[3]), o = GEO.RING;
      if (rings.length) s("path", { class: "vm-wo", d: rings.map(([x, a, b]) => "M" + (x - o) + " " + (a + b) / 2 + "a" + o + " " + o + " 0 1 0 " + 2 * o + " 0a" + o + " " + o + " 0 1 0 " + -2 * o + " 0").join("") }, g);
      s("text", { class: "vm-smile-t", x: L.x0, y: P.head, text: F.day(r.expiry) + " · " + (said || (WORD[r.state] || WORD.none).toLowerCase() + ", no curve") + cut }, g)
        .append(s("title", { text: F.num(R.smile.marks.length) + " of " + F.num(q.two === null ? q.quotes.length : q.two) + " two-sided quotes drawn, each from bid to ask" }));
    }

    function legend() {
      const lv = m.scale.lo === null ? null : S.ink === "level"
        ? h("span", { class: "vm-key vm-ramp" }, h("i", { "aria-hidden": "true" }), vol(m.scale.lo) + " to " + vol(m.scale.hi))
        : h("span", { class: "vm-key vm-ramp is-skew" }, h("i", { "aria-hidden": "true" }), "below and above at the money, to " + points(m.scale.gap) + " pts");
      const key = (cls, text, title) => h("span", { class: "vm-key " + cls, title: title || null }, h("i", { "aria-hidden": "true" }), text);
      keys.replaceChildren(...[
        lv, m.rows.some((r) => r.smile) ? key("is-quote", "quotes, bid to ask") : null, key("is-sigma", "one standard deviation"), m.rows.some((r) => r.put25) ? key("is-delta", "25Δ strikes") : null,
        S.gamma && m.gamma.dots.some((d) => d.v > 0) ? key("is-long", "dealers long gamma") : null, S.gamma && m.gamma.dots.some((d) => d.v < 0) ? key("is-short", m.gamma.dots.some((d) => d.v > 0) ? "short" : "dealers short gamma") : null,
        ...(S.levels ? m.levels.map((l) => key("is-level", l.label + " " + F.px(l.strike, 2), null)).map((el, i) => { el.dataset.level = m.levels[i].id; return el; }) : []),
        m.event.shown ? key("is-event", "earnings expiry") : null,
      ].filter(Boolean));
    }

    function paint() {
      if (S.dead || !stage.clientWidth) return;
      if (S.view === null) S.view = stage.clientWidth < GEO.NARROW ? "grid" : "cone";
      const L = api.layout = layout(m, { width: stage.clientWidth, view: S.view, tall: UI.lux ? stage.clientHeight - GEO.TOP - GEO.FOOT : null });
      if (!api.seated) { api.seated = true; viewSeg.pick(S.view === "cone" ? 0 : 1); twin.open = !L.rail; }
      svg.setAttribute("viewBox", "0 0 " + L.width + " " + L.height);
      svg.setAttribute("width", L.width);
      svg.setAttribute("height", L.height);
      svg.setAttribute("aria-label", m.ticker + " volatility map: implied volatility by strike and expiry, " + m.rows.length + " expiries, " + (L.view === "cone" ? "on a price axis" : "in standard deviations") + ". Arrow keys read a cell.");
      svg.replaceChildren();
      const g = (cls) => s("g", { class: cls }, svg);
      const gRows = g("vm-rows"), gOver = g("vm-over"), gWord = g("vm-words"), gAxis = g("vm-axis"), gRail = g("vm-rail"), gSel = g("vm-pick");
      m.rows.forEach((r, i) => {
        const R = L.rows[i];
        const label = s("text", { class: "vm-row-t", x: L.left - 10, y: R.mid + 4, "text-anchor": "end", text: L.narrow ? F.day(r.expiry) : expirySaid(r) }, gRows);
        if (r.event) { label.classList.add("is-event"); s("path", { class: "vm-event", d: "M" + (L.left - 4) + " " + R.mid + "l-3 -4l-3 4l3 4z" }, gRows); }
        if (r.sd === null) {
          s("rect", { class: "vm-void", x: L.x0, y: R.y, width: L.x1 - L.x0, height: R.h, rx: 4 }, gRows);
          s("text", { class: "vm-why", x: R.word.x, y: R.mid + 4, "text-anchor": R.word.anchor, text: WORD[r.state] || WORD.none }, gWord).append(s("title", { text: r.why || VOLMAP_WHY.rows }));
          return;
        }
        s("rect", { class: "vm-band", x: R.x0, y: R.y, width: R.x1 - R.x0, height: R.h, rx: 3 }, gRows);
        R.cells.forEach(([a, b], j) => {
          const t = tone(m, r, j);
          if (!t) return;
          s("rect", { class: "vm-c" + (t.sign > 0 ? " is-over" : t.sign < 0 ? " is-under" : ""), x: a, y: R.y, width: Math.max(0.5, b - a + 0.4), height: R.h, "data-i": i, "data-j": j, style: { "--t": String(t.level), "--u": String(t.skew) } }, gRows);
        });
        if (R.word) s("text", { class: "vm-why", x: R.word.x, y: R.mid + 4, "text-anchor": R.word.anchor, text: WORD[r.state] || WORD.none }, gWord).append(s("title", { text: r.why || "" }));
        s("path", { class: "vm-atm", d: "M" + R.atm + " " + R.y + "v" + R.h }, gOver);
        for (const x of R.sigma) s("path", { class: "vm-sigma", d: "M" + x + " " + R.y + "v" + R.h }, gOver);
        for (const x of [R.put25, R.call25]) if (x !== null) s("path", { class: "vm-delta", d: "M" + (x - 3.5) + " " + R.y + "h7l-3.5 5z" }, gOver);
      });
      if (S.levels) for (const l of L.levels) for (const run of l.runs) s("path", { class: "vm-level", "data-level": l.id, d: "M" + run.map((p) => p[0] + " " + p[1]).join("L") }, gOver);
      if (L.spot !== null && L.rows.length) s("path", { class: "vm-spot", d: "M" + L.spot + " " + (L.rows[0].y - 6) + "V" + (L.strip ? L.strip.y1 : L.rows[L.rows.length - 1].y + L.rowH + 4) }, gOver);
      if (S.gamma) for (const d of L.dots) s("circle", { class: "vm-dot " + (d.long ? "is-long" : "is-short"), cx: d.x, cy: d.y, r: d.r }, gOver);
      const base = L.rows.length ? L.base : GEO.TOP, at = S.hover || S.sel;
      if (L.strip) smile(L, at ? at[0] : m.rows.indexOf(restRow(m, api.want ? api.want() : null)));
      for (const t of L.ticks) {
        s("path", { class: "vm-tick", d: "M" + t.x + " " + (base + 3) + "v4" }, gAxis);
        s("text", { class: "vm-tick-t", x: t.x, y: base + 20, "text-anchor": "middle", text: t.kind === "price" ? F.px(t.value, t.dp) : Math.abs(t.value) < 1e-9 ? "ATM" : F.signed(t.value, 0) + " SD" }, gAxis);
      }
      if (L.spot !== null) s("text", { class: "vm-spot-t", x: L.spot, y: GEO.TOP - 10, "text-anchor": "middle", text: "Spot " + F.px(m.spot, 2) }, gAxis);
      if (UI.lux && S.levels && L.levels.length) {
        const spot = gAxis.querySelector(".vm-spot-t"), put = spot ? [{ a: L.spot - 36, b: L.spot + 36, el: spot, edge: "middle" }] : [], wait = [];
        const free = (a, b, but) => a >= 0 && b <= L.width && !put.some((u) => u !== but && a < u.b + 6 && b > u.a - 6);
        for (const l of L.levels) {
          const run = l.runs[0], x = run && run[0] ? run[0][0] : null, t = l.label.replace(/ wall$/i, "").replace(/^Gamma flip$/i, "Flip").replace(/^Max pain$/i, "Pain") + " " + F.px(l.strike, l.strike % 1 ? 2 : 0), w = t.length * 5.6;
          if (x === null) continue;
          const at = [["end", x - 4 - w, x - 4], ["start", x + 4, x + 4 + w]].find((q) => free(q[1], q[2], null));
          if (!at) { wait.push({ l, x, t, w }); continue; }
          const el = s("text", { class: "vm-level-t", "data-level": l.id, x: at[0] === "end" ? at[2] : at[1], y: GEO.TOP - 10, "text-anchor": at[0], text: t }, gAxis);
          put.push({ a: at[1], b: at[2], el, edge: at[0] });
        }
        for (const q of wait) {
          const by = put.map((u) => { const g = q.w + 8; return { u, a: u.edge === "end" ? u.a - g : u.edge === "middle" ? u.a - g / 2 : u.a, b: u.edge === "start" ? u.b + g : u.edge === "middle" ? u.b + g / 2 : u.b }; }).filter((c) => free(c.a, c.b, c.u)).sort((c, d) => Math.abs((c.u.a + c.u.b) / 2 - q.x) - Math.abs((d.u.a + d.u.b) / 2 - q.x))[0];
          if (!by) continue;
          by.u.el.append(s("tspan", { class: "vm-level-t", "data-level": q.l.id, dx: 8, text: q.t }));
          Object.assign(by.u, { a: by.a, b: by.b });
        }
      }
      if (L.rail) {
        const [xa, xr, xf] = L.railX;
        const head = (x, text) => s("text", { class: "vm-head", x, y: GEO.TOP - 10, text }, gRail);
        head(xa, "At the money · past year");
        head(xr, "25Δ risk reversal");
        head(xf, "Quotes · in spread");
        const rrMax = Math.max(0, ...m.rows.map((r) => (r.rr25 === null ? 0 : Math.abs(r.rr25))));
        m.rows.forEach((r, i) => {
          const R = L.rows[i], y = R.mid;
          const band = r.history, w = 78;
          if (r.atm !== null && band) {
            const lo = Math.min(band.min, r.atm), hi = Math.max(band.max, r.atm), sx = (v) => xa + (hi > lo ? ((v - lo) / (hi - lo)) * w : w / 2);
            s("path", { class: "vm-h-line", d: "M" + sx(band.min) + " " + y + "H" + sx(band.max) }, gRail);
            s("rect", { class: "vm-h-box", x: sx(band.q1), y: y - 4, width: Math.max(1, sx(band.q3) - sx(band.q1)), height: 8, rx: 2 }, gRail);
            s("path", { class: "vm-h-mid", d: "M" + sx(band.median) + " " + (y - 5) + "v10" }, gRail);
            s("circle", { class: "vm-h-now", cx: sx(r.atm), cy: y, r: 3.5 }, gRail);
          }
          const pct = band && band.pct !== null ? " · " + share(band.pct) : "";
          s("text", { class: "vm-fig", x: xa + w + 8, y: y + 4, text: vol(r.atm) + pct }, gRail).append(s("title", { text: band && band.why ? band.why : band && band.pct !== null ? "At or above " + share(band.pct) + " of this expiry's past year" : "No history for this expiry" }));
          if (r.rr25 !== null && rrMax > 0) {
            const mid = xr + 26, len = (Math.abs(r.rr25) / rrMax) * 24;
            s("path", { class: "vm-rr-0", d: "M" + mid + " " + (y - 7) + "v14" }, gRail);
            s("rect", { class: "vm-rr " + (r.rr25 >= 0 ? "is-put" : "is-call"), x: r.rr25 >= 0 ? mid : mid - len, y: y - 4, width: Math.max(1, len), height: 8, rx: 2 }, gRail);
          }
          s("text", { class: "vm-fig", x: xr + 58, y: y + 4, text: r.rr25 === null ? DASH : points(r.rr25) }, gRail);
          s("text", { class: "vm-fig", x: xf, y: y + 4, text: counted(r).n === null ? DASH : counted(r).n + (counted(r).share === null ? "" : " · " + share(counted(r).share)) }, gRail);
        });
      }
      if (S.sel) svg.setAttribute("data-esc", "first"); else svg.removeAttribute("data-esc");
      if (at && L.rows[at[0]] && L.rows[at[0]].cells[at[1]]) {
        const [a, b] = L.rows[at[0]].cells[at[1]];
        s("rect", { class: "vm-sel", x: a, y: L.rows[at[0]].y, width: Math.max(2, b - a), height: L.rowH, rx: 2 }, gSel);
        read.textContent = cellLine(m, at[0], at[1]);
      } else read.textContent = restSaid(m, api.want ? api.want() : null);
      legend();
    }

    const pointAt = (e) => {
      const box = svg.getBoundingClientRect(), L = api.layout;
      return L ? cellOf(L, ((e.clientX - box.left) / box.width) * L.width, ((e.clientY - box.top) / box.height) * L.height) : null;
    };
    const same = (a, b) => (a === null) === (b === null) && (a === null || (a[0] === b[0] && a[1] === b[1]));
    svg.addEventListener("pointermove", (e) => { const at = pointAt(e); if (!same(at, S.hover)) { S.hover = at; paint(); } });
    svg.addEventListener("pointerleave", () => { if (S.hover) { S.hover = null; paint(); } });
    svg.addEventListener("click", (e) => { const at = pointAt(e); S.sel = at && S.sel && same(at, S.sel) ? null : at; paint(); });
    svg.addEventListener("keydown", (e) => {
      const rowsOk = m.rows.map((r, i) => (r.sd === null ? -1 : i)).filter((i) => i >= 0);
      if (!rowsOk.length) return;
      const mid = m.z.indexOf(0);
      let [i, j] = S.sel || [rowsOk[0], mid];
      const step = (list, cur, d) => list[Math.max(0, Math.min(list.length - 1, list.indexOf(cur) + d))];
      if (e.key === "ArrowRight") j = Math.min(m.z.length - 1, j + (S.sel ? 1 : 0));
      else if (e.key === "ArrowLeft") j = Math.max(0, j - (S.sel ? 1 : 0));
      else if (e.key === "ArrowDown") i = S.sel ? step(rowsOk, i, 1) : i;
      else if (e.key === "ArrowUp") i = S.sel ? step(rowsOk, i, -1) : i;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = m.z.length - 1;
      else if (e.key === "Escape") { if (S.sel) { e.preventDefault(); e.stopPropagation(); S.sel = null; S.hover = null; paint(); } return; }
      else return;
      e.preventDefault();
      S.hover = null;
      S.sel = [i, j];
      paint();
    });
    const first = m.rows.find((r) => r.sd !== null), last = [...m.rows].reverse().find((r) => r.sd !== null);
    desc.textContent = m.ticker + " implied volatility by strike and expiry as of " + F.day(m.asOf) + ". " + m.sound + " of " + m.rows.length + " expiries carry a fitted curve. At the money runs from " + vol(first.atm) + " at " + first.dte + " days to " + vol(last.atm) + " at " + last.dte + " days. " + (m.rows.some((r) => r.smile) ? "Under the map, one expiry's quotes are drawn from bid to ask. " : "") + "The table below holds every row.";
    paint();
    if (window.ResizeObserver) { api.ro = new ResizeObserver(() => paint()); api.ro.observe(stage); }
    api.repaint = paint;
  }

  const info = () => ({ lead: "The implied volatility the nightly fitted for this name, one row an expiry.", sections: [
    { title: "Reading it", lines: ["Across is the strike. Price lays each expiry as wide as its own two and a half standard deviations; Standard deviations puts every expiry on the same scale.", "One standard deviation is the expiry's at-the-money volatility times the square root of its time.", "Level colours a cell by its implied volatility; Skew by its gap to that expiry's at-the-money volatility."] },
    { title: "What is drawn", lines: ["Only strikes inside the quoted range are coloured. An expiry whose fit fails its checks draws no curve and says why.", "Levels are this card's walls, flip and max pain. Dots are the feed's dealer gamma summed into each cell, the largest " + VOLMAP.DOTS_MAX + " cells, on the feed's convention."] },
    { title: "Not built", lines: ["The change from the previous session: no earlier surface is stored.", "Scenario pricing and export."] }] });

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { volMap: Object.freeze({ ready: styled, mount, info, of: (host) => MAPS.get(host) || null, model: (card, cardX) => buildVolMap(card, cardX, window.FlowsQuant), layout, tone, VOLMAP, GEO }) }));
})();
