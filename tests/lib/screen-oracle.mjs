const away = (num, den) => { const s = num < 0n ? -1n : 1n, a = num * s; return Number(s * ((2n * a + den) / (2n * den))); };

const DEFINED = Object.freeze({
  px: ["px", 1, 2], chg: ["chg", 100, 2], mcap: ["mcap", 1, null], rvol: ["rvol", 1, 1], rsi: ["rsi", 1, 0], bb: ["bb", 100, 0], atr: ["atr", 100, 1], sig: ["sig", 100, 2],
  f2: ["f2", 1, 0], f3: ["f3", 1, 0], adx: ["adx", 1, 0], sma50: ["sma50", 100, 1], iv30: ["iv30", 100, 1], ivp: ["ivp", 1, 0], vrp: ["vrp", 100, 1], rv20: ["rv20", 100, 1],
  dIv1d: ["dIv1d", 100, 1], dIv1w: ["dIv1w", 100, 1], dIv1m: ["dIv1m", 100, 1], ts: ["ts", 100, 1], fs: ["fs", 100, 1], im5: ["im5", 100, 1], im30: ["im30", 100, 1],
  tilt: ["tilt", 100, 0], secDiv: ["secDiv", 100, 0], dDelta: ["dDelta", 100, 2], dGamma: ["dGamma", 10000, 2], dVega: ["dVega", 10000, 2], gexAdv: ["gexAdv", 100, 2], dex: ["dex", 1, 2],
  vanna: ["vanna", 100, 2], ed: ["ed", 1, 0], rd: ["rd", 1, 0], erq: ["erq", 1, 2], si: ["si", 100, 2], ins3m: ["ins3m", 10000, 2],
});

const nearest = (x, dp) => { const s = Math.abs(x) * 10 ** dp, f = Math.floor(s), r = s - f >= 0.5 ? f + 1 : f; return x < 0 ? -r : r; };

export function truthOf(u) {
  const cells = {};
  for (const [k, [from, mul, dp]] of Object.entries(DEFINED)) {
    const col = u.cols[from], unit = u.units[from];
    if (!col || !unit) { cells[k] = null; continue; }
    if (dp === null) { cells[k] = col.map((c) => (c === null ? null : c)); continue; }
    const num = BigInt(mul) * 10n ** BigInt(dp), den = BigInt(Math.round(unit[1]));
    cells[k] = col.map((c) => (c === null ? null : away(BigInt(c) * num, den)));
  }
  const raw = (k, i) => (u.cols[k] && u.cols[k][i] !== null ? u.cols[k][i] / u.units[k][1] : null);
  const derived = (fn, dp) => u.t.map((_, i) => { const v = fn(i); return v === null || !Number.isFinite(v) ? null : nearest(v, dp); });
  const move = (i) => { const c = raw("chg", i), s = raw("sig", i); return c === null || s === null || !(s > 0) ? null : Math.log(1 + c) / s; };
  cells.zd = u.cols.chg && u.cols.sig ? derived(move, 2) : null;
  cells.mv = u.cols.chg && u.cols.sig ? derived((i) => { const m = move(i); return m === null ? null : Math.abs(m); }, 2) : null;
  cells.rvr = u.cols.rv20 && u.cols.sig ? derived((i) => { const r = raw("rv20", i), s = raw("sig", i); return r === null || s === null || !(s > 0) ? null : r / (s * Math.sqrt(252)); }, 2) : null;
  return cells;
}

const PER = Object.freeze(Object.fromEntries([...Object.entries(DEFINED).map(([k, [, , dp]]) => [k, dp === null ? 1e-8 : 10 ** dp]), ["zd", 100], ["mv", 100], ["rvr", 100]]));

export const shareAtOrBelow = (list, v) => { let n = 0, m = 0; for (const x of list) if (x !== null) { n++; if (x <= v) m++; } return m / n; };

const topSet = (list, take, side) => {
  const rows = list.map((v, i) => [v, i]).filter(([v]) => v !== null), out = new Set();
  const beats = (a, b) => (side === "bottom" ? a < b : a > b);
  for (const [v, i] of rows) if (rows.filter(([x]) => beats(x, v)).length < take) out.add(i);
  return out;
};

export function passes(world, f) {
  const { u, cells, rel } = world, n = u.t.length, out = new Set();
  if (f.kind === "range") {
    const col = cells[f.k], per = PER[f.k];
    if (!col) return new Set(u.t.map((_, i) => i));
    for (let i = 0; i < n; i++) {
      if (col[i] === null) continue;
      const v = col[i] / per, e = 1e-7 / per;
      const low = f.lo === null || (f.loOpen ? v > f.lo + e : v >= f.lo - e), high = f.hi === null || (f.hiOpen ? v < f.hi - e : v <= f.hi + e);
      if (low && high) out.add(i);
    }
    return out;
  }
  if (f.kind === "top") {
    const col = cells[f.k];
    if (!col) return new Set(u.t.map((_, i) => i));
    const held = col.filter((v) => v !== null).length;
    let take = f.n || 0;
    if (!f.n) while (take * 100 < f.p * held - 1e-9) take++;
    return topSet(col, Math.max(1, take), f.side);
  }
  if (f.kind === "sector") {
    for (let i = 0; i < n; i++) {
      const s = u.sec[i] === null ? null : u.sectors[u.sec[i]];
      if (f.in ? s !== null && f.in.includes(s) : s === null || !f.out.includes(s)) out.add(i);
    }
    return out;
  }
  if (!rel) return new Set(u.t.map((_, i) => i));
  const me = f.t, at = rel.t.indexOf(me);
  u.t.forEach((t, i) => {
    const b = rel.t.indexOf(t);
    if (t === me) { out.add(i); return; }
    if (at < 0 || b < 0) return;
    const lists = (a, c) => rel.p[a].some((q, j) => j % 2 === 0 && q === c);
    if (lists(at, b) || lists(b, at) || (rel.g[at] >= 0 && rel.g[at] === rel.g[b])) out.add(i);
  });
  return out;
}

export function answer(world, filters) {
  const n = world.u.t.length, sets = filters.map((f) => passes(world, f));
  const every = (skip) => { const out = []; for (let i = 0; i < n; i++) if (sets.every((s, j) => j === skip || s.has(i))) out.push(i); return out; };
  return { sets, pass: every(-1), others: filters.map((_, j) => every(j)) };
}

export function compareBy(world, sort, i, j) {
  for (const { k, d } of sort) {
    const at = (r) => (k === "t" ? world.u.t[r] : k === "sec" ? (world.u.sec[r] === null ? null : world.u.sectors[world.u.sec[r]].toLowerCase()) : world.cells[k] ? world.cells[k][r] : undefined);
    const a = at(i), b = at(j);
    if (a === undefined) continue;
    if (a === null && b === null) continue;
    if (a === null) return 1;
    if (b === null) return -1;
    if (a < b) return d < 0 ? 1 : -1;
    if (a > b) return d < 0 ? -1 : 1;
  }
  return i - j;
}
