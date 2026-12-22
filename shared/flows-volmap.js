export const VOLMAP = Object.freeze({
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

export const VOLMAP_WHY = Object.freeze({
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

export function zGrid() {
  const n = Math.round(VOLMAP.Z_MAX / VOLMAP.Z_STEP);
  const out = [];
  for (let j = -n; j <= n; j++) out.push(j * VOLMAP.Z_STEP);
  return out;
}

export function zOf(strike, forward, sd) {
  const K = pos(strike), F = pos(forward), s = pos(sd);
  return K === null || F === null || s === null ? null : Math.log(K / F) / s;
}

export function eventExpiry(card, cardX, expiries) {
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

export function buildVolMap(card, cardX, readers) {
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

export function cellSaid(row, j, z) {
  if (!row || row.sd === null) return null;
  const iv = row.iv[j];
  return { expiry: row.expiry, dte: row.dte, z: z[j], strike: row.strike[j], iv, over: iv === null || row.atm === null ? null : iv - row.atm, why: iv === null ? (row.state === "sound" ? VOLMAP_WHY.quoted : row.why) : null };
}
