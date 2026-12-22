const away = (num, den) => { const s = num < 0n ? -1n : 1n, a = num * s; return Number(s * ((2n * a + den) / (2n * den))); };

const DEFINED = Object.freeze({
  px: ["px", 1, 2], chg: ["chg", 100, 2], mcap: ["mcap", 1, null], rvol: ["rvol", 1, 1], rsi: ["rsi", 1, 0], bb: ["bb", 100, 0], atr: ["atr", 100, 1], sig: ["sig", 100, 2],
  f2: ["f2", 1, 0], f3: ["f3", 1, 0], adx: ["adx", 1, 0], sma50: ["sma50", 100, 1], iv30: ["iv30", 100, 1], ivp: ["ivp", 1, 0], vrp: ["vrp", 100, 1], rv20: ["rv20", 100, 1],
  dIv1d: ["dIv1d", 100, 1], dIv1w: ["dIv1w", 100, 1], dIv1m: ["dIv1m", 100, 1], ts: ["ts", 100, 1], fs: ["fs", 100, 1], im5: ["im5", 100, 1], im30: ["im30", 100, 1],
  tilt: ["tilt", 100, 0], secDiv: ["secDiv", 100, 0], dDelta: ["dDelta", 100, 2], dGamma: ["dGamma", 10000, 2], dVega: ["dVega", 10000, 2], gexAdv: ["gexAdv", 100, 2], dex: ["dex", 1, 2],
  vanna: ["vanna", 100, 2], ed: ["ed", 1, 0], rd: ["rd", 1, 0], erq: ["erq", 1, 2], si: ["si", 100, 2], ins3m: ["ins3m", 10000, 2],
  ivr: ["ivr", 1, 0], skew: ["skew", 100, 1], vov: ["vov", 100, 0], spr: ["spr", 100, 1], ovr: ["ovr", 1, 2], oi: ["oi", 1, -2], own: ["own", 1, 2],
});

const nearest = (x, dp) => { const s = Math.abs(x) * 10 ** dp, f = Math.floor(s), r = s - f >= 0.5 ? f + 1 : f; return x < 0 ? -r : r; };

export function truthOf(u) {
  const cells = {};
  for (const [k, [from, mul, dp]] of Object.entries(DEFINED)) {
    const col = u.cols[from], unit = u.units[from];
    if (!col || !unit) { cells[k] = null; continue; }
    if (dp === null) { cells[k] = col.map((c) => (c === null ? null : c)); continue; }
    const num = BigInt(mul) * 10n ** BigInt(Math.max(0, dp)), den = BigInt(Math.round(unit[1])) * 10n ** BigInt(Math.max(0, -dp));
    cells[k] = col.map((c) => (c === null ? null : away(BigInt(c) * num, den)));
  }
  const raw = (k, i) => (u.cols[k] && u.cols[k][i] !== null ? u.cols[k][i] / u.units[k][1] : null);
  const derived = (fn, dp) => u.t.map((_, i) => { const v = fn(i); return v === null || !Number.isFinite(v) ? null : nearest(v, dp); });
  const move = (i) => { const c = raw("chg", i), s = raw("sig", i); return c === null || s === null || !(s > 0) ? null : Math.log(1 + c) / s; };
  cells.zd = u.cols.chg && u.cols.sig ? derived(move, 2) : null;
  cells.mv = u.cols.chg && u.cols.sig ? derived((i) => { const m = move(i); return m === null ? null : Math.abs(m); }, 2) : null;
  cells.rvr = u.cols.rv20 && u.cols.sig ? derived((i) => { const r = raw("rv20", i), s = raw("sig", i); return r === null || s === null || !(s > 0) ? null : r / (s * Math.sqrt(252)); }, 2) : null;
  cells.insd = u.cols.ins3m && u.cols.mcap ? u.t.map((_, i) => { const s = u.cols.ins3m[i], c = u.cols.mcap[i]; return s === null || c === null || !(c > 0) ? null : Math.fround(away(BigInt(s) * BigInt(c), BigInt(Math.round(u.units.ins3m[1] * u.units.mcap[1] * 1e4)))); }) : null;
  return cells;
}

export function joinedBy(u, x) {
  if (!x || x.sessionDate !== u.sessionDate) return u;
  const cols = { ...u.cols }, units = { ...u.units };
  for (const k of Object.keys(x.cols)) { units[k] = x.units[k]; cols[k] = u.t.map((t) => { const at = x.t.indexOf(t); return at < 0 ? null : x.cols[k][at]; }); }
  return { ...u, cols, units };
}

const PER = Object.freeze(Object.fromEntries([...Object.entries(DEFINED).map(([k, [, , dp]]) => [k, dp === null ? 1e-8 : 10 ** dp]), ["zd", 100], ["mv", 100], ["rvr", 100], ["insd", 1e-4]]));

export const placeIn = (list, v) => { const held = list.filter((x) => x !== null); return (held.filter((x) => x < v).length + held.filter((x) => x === v).length / 2) / held.length; };

export const medianOf = (list) => { const s = list.filter((x) => x !== null).sort((a, b) => a - b), h = s.length / 2; return !s.length ? null : Number.isInteger(h) ? (s[h - 1] + s[h]) / 2 : s[Math.floor(h)]; };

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
      if (col[i] === null) {
        if (f.k === "ed" && f.lo !== null && f.loOpen && f.hi === null && cells.rd && cells.rd[i] !== null && cells.rd[i] <= 40) out.add(i);
        continue;
      }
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
  const strength = (b) => { let r = null; for (const [x, y] of [[at, b], [b, at]]) rel.p[x].forEach((q, j) => { if (j % 2 === 0 && q === y) r = rel.p[x][j + 1]; }); return r; };
  const five = at < 0 ? [] : u.t.map((t, i) => [t, i]).filter(([t]) => t !== me && rel.t.includes(t)).map(([t, i]) => ({ t, i, r: strength(rel.t.indexOf(t)) })).filter((x) => x.r !== null).sort((a, b) => b.r - a.r || a.i - b.i).slice(0, 5).map((x) => x.t);
  u.t.forEach((t, i) => {
    const b = rel.t.indexOf(t);
    if (t === me) { out.add(i); return; }
    if (at < 0 || b < 0) return;
    if (five.includes(t) || (rel.g[at] >= 0 && rel.g[at] === rel.g[b])) out.add(i);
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

export function nearly(world, filters, sort, share = answer(world, filters).pass.length ? 0.1 : 1) {
  const { u, cells } = world, sets = filters.map((f) => passes(world, f)), out = [];
  for (let i = 0; i < u.t.length; i++) {
    const lost = filters.map((_, j) => j).filter((j) => !sets[j].has(i)), f = filters[lost[0]], col = lost.length === 1 && f.k ? cells[f.k] : null;
    if (!col || col[i] === null) continue;
    const per = PER[f.k], e = 1e-7 / per, short = (q) => (f.kind === "top" ? f.side !== "bottom" : f.lo !== null && !(f.loOpen ? col[q] / per > f.lo + e : col[q] / per >= f.lo - e)), over = (q) => (f.kind === "top" ? f.side === "bottom" : f.hi !== null && !(f.hiOpen ? col[q] / per < f.hi - e : col[q] / per <= f.hi + e));
    const low = short(i), between = u.t.filter((_, q) => col[q] !== null && !sets[lost[0]].has(q) && (low ? short(q) && col[q] > col[i] : over(q) && col[q] < col[i])).length;
    const far = (between + col.filter((v) => v === col[i]).length / 2) / col.filter((v) => v !== null).length;
    if (far <= share) out.push({ i, j: lost[0], between, far });
  }
  return out.sort((a, b) => a.far - b.far || compareBy(world, sort, a.i, b.i));
}

export function changed(now, was, filters) {
  const measured = filters.filter((f) => f.k), near = filters.some((f) => f.kind === "near");
  if (near) return { why: "near" };
  if (measured.some((f) => [now, was].some((w) => !w.cells[f.k] || w.cells[f.k].every((v) => v === null)))) return { why: "measure" };
  const state = (w, t) => {
    const i = w.u.t.indexOf(t);
    if (i < 0) return "gone";
    const lost = filters.filter((f) => !passes(w, f).has(i));
    return !lost.length ? "in" : lost.every((f) => f.k && w.cells[f.k][i] === null) ? "unknown" : "out";
  };
  const out = { why: null, came: [], left: [], blind: [] };
  for (const t of [...now.u.t, ...was.u.t.filter((x) => !now.u.t.includes(x))]) {
    const a = state(now, t), b = state(was, t);
    if ((a === "in") === (b === "in")) continue;
    if (a === "unknown" || b === "unknown") out.blind.push(t); else (a === "in" ? out.came : out.left).push(t);
  }
  return out;
}
