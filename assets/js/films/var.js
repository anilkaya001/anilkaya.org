(() => {
  "use strict";

  const T = 160, BURN = 60, K = 3, H = 24, DRAWS = 1000, SEED = 11;
  const TRUE_A = [[0.82, -0.08, -0.30], [0.22, 0.70, 0.00], [0.12, 0.22, 0.74]];
  const TRUE_P = [[0.80, 0, 0], [0.12, 0.55, 0], [0.18, 0.12, 0.50]];
  const two = (v) => Math.round(v * 100) / 100;

  function world(L) {
    const r = L.rng(SEED), rows = [];
    let y = [0, 0, 0];
    for (let t = 0; t < T + BURN; t++) {
      const e = [r.normal(), r.normal(), r.normal()];
      y = y.map((_, i) => TRUE_A[i].reduce((s, a, j) => s + a * y[j] + TRUE_P[i][j] * e[j], 0));
      if (t >= BURN) rows.push(y.map(two));
    }
    return rows;
  }

  function solve(M, R) {
    const n = M.length, a = M.map((row, i) => [...row, ...R[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let i = c + 1; i < n; i++) if (Math.abs(a[i][c]) > Math.abs(a[p][c])) p = i;
      [a[c], a[p]] = [a[p], a[c]];
      for (let i = 0; i < n; i++) {
        if (i === c) continue;
        const f = a[i][c] / a[c][c];
        for (let j = c; j < a[i].length; j++) a[i][j] -= f * a[c][j];
      }
    }
    return a.map((row, i) => row.slice(n).map((v) => v / row[i]));
  }

  function fit(rows) {
    const n = rows.length - 1, X = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], Y = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let t = 1; t <= n; t++) {
      const x = [1, rows[t - 1][0], rows[t - 1][1], rows[t - 1][2]], y = rows[t];
      for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) X[i][j] += x[i] * x[j]; for (let j = 0; j < 3; j++) Y[i][j] += x[i] * y[j]; }
    }
    const B = solve(X, Y), c = B[0], A = [0, 1, 2].map((i) => [1, 2, 3].map((j) => B[j][i])), S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], left = [];
    for (let t = 1; t <= n; t++) {
      const u = rows[t].map((v, i) => v - c[i] - A[i][0] * rows[t - 1][0] - A[i][1] * rows[t - 1][1] - A[i][2] * rows[t - 1][2]);
      left.push(u);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += u[i] * u[j] / (n - 4);
    }
    return { c, A, S, left, P: root(S) };
  }

  function root(S) {
    const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) for (let j = 0; j <= i; j++) {
      let s = S[i][j];
      for (let k = 0; k < j; k++) s -= P[i][k] * P[j][k];
      P[i][j] = i === j ? Math.sqrt(s) : s / P[j][j];
    }
    return P;
  }

  function ripple(A, P) {
    const out = new Float64Array((H + 1) * 9);
    let M = P;
    for (let h = 0; h <= H; h++) {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[h * 9 + i * 3 + j] = M[i][j];
      M = A.map((row) => [0, 1, 2].map((j) => row[0] * M[0][j] + row[1] * M[1][j] + row[2] * M[2][j]));
    }
    return out;
  }

  function shares(R) {
    const out = new Float64Array(H * 9), sum = new Float64Array(9);
    for (let h = 0; h < H; h++) for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) sum[i * 3 + j] += R[h * 9 + i * 3 + j] ** 2;
      const all = sum[i * 3] + sum[i * 3 + 1] + sum[i * 3 + 2];
      for (let j = 0; j < 3; j++) out[h * 9 + i * 3 + j] = sum[i * 3 + j] / all;
    }
    return out;
  }

  function redraw(rows, est, pick) {
    const n = est.left.length, m = [0, 1, 2].map((i) => est.left.reduce((s, u) => s + u[i], 0) / n), out = [rows[0]];
    for (let t = 1; t <= n; t++) {
      const u = est.left[pick(n)], y = out[t - 1];
      out.push([0, 1, 2].map((i) => est.c[i] + est.A[i][0] * y[0] + est.A[i][1] * y[1] + est.A[i][2] * y[2] + u[i] - m[i]));
    }
    const again = fit(out);
    return ripple(again.A, again.P);
  }

  function corr(p, q) {
    const n = p.length, a = p.reduce((s, v) => s + v, 0) / n, b = q.reduce((s, v) => s + v, 0) / n;
    let pq = 0, pp = 0, qq = 0;
    for (let i = 0; i < n; i++) { pq += (p[i] - a) * (q[i] - b); pp += (p[i] - a) ** 2; qq += (q[i] - b) ** 2; }
    return pq / Math.sqrt(pp * qq);
  }
  const echo = (rows, k) => corr(rows.slice(0, rows.length - k).map((y) => y[0]), rows.slice(k).map((y) => y[2]));

  function known(rows, est, i) {
    const y = rows.slice(1).map((v) => v[i]), m = y.reduce((s, v) => s + v, 0) / y.length;
    return 1 - est.left.reduce((s, u) => s + u[i] ** 2, 0) / y.reduce((s, v) => s + (v - m) ** 2, 0);
  }

  function rank(sorted, p) { const at = p * (sorted.length - 1), i = Math.floor(at); return sorted[i] + (at - i) * ((sorted[i + 1] === undefined ? sorted[i] : sorted[i + 1]) - sorted[i]); }

  const PURE = Object.freeze({ T, K, H, DRAWS, SEED, world, fit, ripple, shares, redraw, echo, known, rank });
  if (typeof document === "undefined") { globalThis.__FilmTest = PURE; return; }
})();
