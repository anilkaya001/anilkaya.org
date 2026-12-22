export const QP_LINES = Object.freeze({
  TOL: 1e-7,
  MAX_IT: 60,
  STEP: 0.995,
  START: 1,
  SLACK: 0.1,
  PIVOT: 1e-15,
  BARRED: 1e64,
  SHORT: 1e-10,
});

export const QP_WHY = Object.freeze({
  input: "the programme has no variables, or a figure in it is not finite",
  singular: "the normal equations lost their positive pivot",
  stalled: "the steps became too short to go on",
  iterations: "the iteration limit was reached before the tolerance",
});

export function bandCholesky(A, n, p) {
  const w = p + 1;
  for (let i = 0; i < n; i++) {
    const ri = i * w + p - i, lo = i > p ? i - p : 0;
    const start = A[ri + i];
    for (let j = lo; j <= i; j++) {
      const rj = j * w + p - j, from = lo > j - p ? lo : j - p;
      let s = A[ri + j];
      for (let k = from; k < j; k++) s -= A[ri + k] * A[rj + k];
      if (j < i) A[ri + j] = s / A[rj + j];
      else {
        if (!(start > 0) || !Number.isFinite(s)) return false;
        A[ri + i] = s > QP_LINES.PIVOT * start ? Math.sqrt(s) : QP_LINES.BARRED;
      }
    }
  }
  return true;
}

export function bandSolve(L, n, p, b) {
  const w = p + 1;
  for (let i = 0; i < n; i++) {
    const ri = i * w + p - i, lo = i > p ? i - p : 0;
    let s = b[i];
    for (let k = lo; k < i; k++) s -= L[ri + k] * b[k];
    b[i] = s / L[ri + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    const ri = i * w + p - i, lo = i > p ? i - p : 0;
    const v = b[i] / L[ri + i];
    b[i] = v;
    for (let k = lo; k < i; k++) b[k] -= L[ri + k] * v;
  }
  return b;
}

export function rowStore(capacity = 256, width = 4) {
  let ptr = new Int32Array(capacity + 1), idx = new Int32Array(capacity * width), val = new Float64Array(capacity * width);
  let rhs = new Float64Array(capacity), cost = new Float64Array(capacity);
  let m = 0, nz = 0, span = 0;
  const wider = (from, size) => { const to = new from.constructor(size); to.set(from); return to; };
  return {
    add(ix, vx, count, bound, price) {
      if (m + 1 > rhs.length) { const c = 2 * rhs.length + 1; ptr = wider(ptr, c + 1); rhs = wider(rhs, c); cost = wider(cost, c); }
      if (nz + count > val.length) { const c = 2 * val.length + count; idx = wider(idx, c); val = wider(val, c); }
      let lo = Infinity, hi = -Infinity;
      for (let e = 0; e < count; e++) {
        idx[nz + e] = ix[e];
        val[nz + e] = vx[e];
        if (ix[e] < lo) lo = ix[e];
        if (ix[e] > hi) hi = ix[e];
      }
      if (hi - lo > span) span = hi - lo;
      nz += count;
      rhs[m] = bound;
      cost[m] = price;
      m++;
      ptr[m] = nz;
    },
    cut(count) { m = count; nz = ptr[count]; },
    get rows() { return { m, ptr, idx, val, rhs, cost, span }; },
  };
}

function rowsTimes(R, y, out) {
  for (let r = 0; r < R.m; r++) {
    let s = 0;
    for (let e = R.ptr[r]; e < R.ptr[r + 1]; e++) s += R.val[e] * y[R.idx[e]];
    out[r] = s;
  }
}

function addTransposed(R, x, sign, out) {
  for (let r = 0; r < R.m; r++) {
    const v = sign * x[r];
    for (let e = R.ptr[r]; e < R.ptr[r + 1]; e++) out[R.idx[e]] += R.val[e] * v;
  }
}

function bandTimes(H, n, p, y, out) {
  const w = p + 1;
  out.fill(0);
  for (let i = 0; i < n; i++) {
    const ri = i * w + p - i, lo = i > p ? i - p : 0;
    let s = H[ri + i] * y[i];
    for (let j = lo; j < i; j++) { const v = H[ri + j]; s += v * y[j]; out[j] += v * y[i]; }
    out[i] += s;
  }
}

function addGram(R, d, M, p) {
  const w = p + 1;
  for (let r = 0; r < R.m; r++) {
    const dr = d[r];
    for (let a = R.ptr[r]; a < R.ptr[r + 1]; a++) {
      const i = R.idx[a], va = dr * R.val[a];
      for (let b = R.ptr[r]; b < R.ptr[r + 1]; b++) { const j = R.idx[b]; if (j <= i) M[i * w + p + j - i] += va * R.val[b]; }
    }
  }
}

function usable({ n, p, H, g, rows, start }) {
  if (!(n > 0) || !(p >= rows.span) || H.length < n * (p + 1) || g.length < n) return false;
  for (let i = 0; i < n * (p + 1); i++) if (!Number.isFinite(H[i])) return false;
  for (let i = 0; i < n; i++) if (!Number.isFinite(g[i]) || (start && !Number.isFinite(start[i]))) return false;
  for (let r = 0; r < rows.m; r++) if (!Number.isFinite(rows.rhs[r]) || !(rows.cost[r] > 0) || !Number.isFinite(rows.cost[r])) return false;
  for (let e = 0; e < rows.ptr[rows.m]; e++) if (!Number.isFinite(rows.val[e])) return false;
  return true;
}

export function solveQp({ n, p, H, g, rows, start = null, tol = QP_LINES.TOL, maxIt = QP_LINES.MAX_IT }) {
  const fail = (why, iterations = 0) => ({ ok: false, why, y: null, iterations });
  if (!usable({ n, p, H, g, rows, start })) return fail("input");
  const m = rows.m, { rhs, cost } = rows, col = () => new Float64Array(m), vec = () => new Float64Array(n);
  const y = start ? Float64Array.from(start) : vec();
  const s = col(), l = col(), t = col(), v = col(), Ay = col(), Ad = col(), d = col(), c = col(), off = col();
  const ds = col(), dl = col(), dt = col();
  const M = new Float64Array(n * (p + 1)), rd = vec(), dy = vec();
  rowsTimes(rows, y, Ay);
  for (let r = 0; r < m; r++) {
    const slack = Ay[r] - rhs[r];
    s[r] = Math.max(slack, QP_LINES.SLACK);
    l[r] = Math.min(QP_LINES.START / s[r], 0.5 * cost[r]);
    v[r] = cost[r] - l[r];
    t[r] = Math.max(s[r] - slack, QP_LINES.SLACK * QP_LINES.START / v[r]);
  }
  const measure = () => {
    bandTimes(H, n, p, y, rd);
    let gap = 0, primal = 0, dual = 0, scale = 1;
    for (let i = 0; i < n; i++) { scale = Math.max(scale, Math.abs(rd[i]), Math.abs(g[i])); rd[i] -= g[i]; }
    addTransposed(rows, l, -1, rd);
    for (let r = 0; r < m; r++) {
      off[r] = Ay[r] + t[r] - rhs[r] - s[r];
      primal = Math.max(primal, Math.abs(off[r]));
      gap += l[r] * s[r] + v[r] * t[r];
    }
    for (let i = 0; i < n; i++) dual = Math.max(dual, Math.abs(rd[i]));
    return { mu: m ? gap / (2 * m) : 0, primal, dual: dual / scale };
  };
  const aim = (bend, centre) => {
    for (let i = 0; i < n; i++) dy[i] = -rd[i];
    for (let r = 0; r < m; r++) {
      const under = (centre - bend * ds[r] * dl[r]) / l[r], over = (centre + bend * dt[r] * dl[r]) / v[r];
      c[r] = (under - s[r] - off[r] - over + t[r]) * d[r];
    }
    addTransposed(rows, c, 1, dy);
    bandSolve(M, n, p, dy);
    rowsTimes(rows, dy, Ad);
    for (let r = 0; r < m; r++) {
      const nl = c[r] - d[r] * Ad[r];
      dt[r] = (centre + bend * dt[r] * dl[r]) / v[r] - t[r] + t[r] / v[r] * nl;
      ds[r] = Ad[r] + dt[r] + off[r];
      dl[r] = nl;
    }
  };
  const reach = () => {
    let a = 1;
    for (let r = 0; r < m; r++) {
      if (ds[r] < 0) a = Math.min(a, -s[r] / ds[r]);
      if (dt[r] < 0) a = Math.min(a, -t[r] / dt[r]);
      if (dl[r] < 0) a = Math.min(a, -l[r] / dl[r]);
      else if (dl[r] > 0) a = Math.min(a, v[r] / dl[r]);
    }
    return a;
  };
  const met = (q) => q.mu <= tol && q.primal <= tol && q.dual <= tol;
  let q = measure(), it = 0, short = 0;
  for (; it < maxIt && !met(q); it++) {
    M.set(H.subarray(0, M.length));
    for (let r = 0; r < m; r++) d[r] = 1 / (s[r] / l[r] + t[r] / v[r]);
    addGram(rows, d, M, p);
    if (!bandCholesky(M, n, p)) return fail("singular", it);
    aim(0, 0);
    const free = reach();
    let gap = 0;
    for (let r = 0; r < m; r++) gap += (l[r] + free * dl[r]) * (s[r] + free * ds[r]) + (v[r] - free * dl[r]) * (t[r] + free * dt[r]);
    const left = q.mu > 0 && m ? Math.max(0, gap / (2 * m)) / q.mu : 0;
    aim(free * free, left * left * left * q.mu);
    const a = m ? Math.min(1, QP_LINES.STEP * reach()) : 1;
    for (let i = 0; i < n; i++) y[i] += a * dy[i];
    for (let r = 0; r < m; r++) {
      s[r] += a * ds[r];
      t[r] += a * dt[r];
      l[r] += a * dl[r];
      v[r] -= a * dl[r];
      Ay[r] += a * Ad[r];
    }
    q = measure();
    short = a < QP_LINES.SHORT ? short + 1 : 0;
    if (short > 2) return fail("stalled", it + 1);
  }
  return met(q) ? { ok: true, why: null, y, price: l, short: t, iterations: it, mu: q.mu, primal: q.primal, dual: q.dual } : fail("iterations", it);
}
