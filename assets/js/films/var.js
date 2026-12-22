(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, fixed, signed, pct, math } = L;
  const T = 160, BURN = 60, H = 24, DRAWS = 1000, SEED = "var 15";
  const TRUE_A = [[0.83, -0.06, -0.42], [0.30, 0.68, 0], [0.14, 0.20, 0.73]];
  const TRUE_P = [[0.70, 0, 0], [0.10, 0.50, 0], [0.16, 0.10, 0.60]];
  const two = (v) => Math.round(v * 100) / 100;

  function world() {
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
    const a = math.mean(p), b = math.mean(q);
    let pq = 0, pp = 0, qq = 0;
    for (let i = 0; i < p.length; i++) { pq += (p[i] - a) * (q[i] - b); pp += (p[i] - a) ** 2; qq += (q[i] - b) ** 2; }
    return pq / Math.sqrt(pp * qq);
  }
  const echo = (rows, k) => corr(rows.slice(0, rows.length - k).map((y) => y[0]), rows.slice(k).map((y) => y[2]));
  function known(rows, est, i) {
    const y = rows.slice(1).map((v) => v[i]), m = math.mean(y);
    return 1 - est.left.reduce((s, u) => s + u[i] ** 2, 0) / y.reduce((s, v) => s + (v - m) ** 2, 0);
  }
  const MARKS = [25, 50, 100, 250, 500, 1000], FAN = 39, NAMES = ["output", "prices", "interest rate"], TONE = ["white", "ice", "amber"];

  const make = () => {
    const rows = world(), est = fit(rows), R = ripple(est.A, est.P), S = shares(R), fall = Array.from({ length: H + 1 }, (_, h) => R[h * 9 + 2]), low = fall.indexOf(Math.min(...fall)), high = fall.indexOf(Math.max(...fall));
    const echoes = Array.from({ length: 13 }, (_, k) => echo(rows, k)), best = echoes.indexOf(Math.max(...echoes)), top = Math.max(...rows.flat().map(Math.abs));
    const r = L.rng(SEED + " again"), held = [], fans = [];
    const draws = (n) => { while (held.length < n) held.push(redraw(rows, est, r.int)); return held; };
    const fan = (m) => {
      if (fans[m]) return fans[m];
      const all = draws(MARKS[m]).slice(0, MARKS[m]), out = new Float32Array(3 * (H + 1) * FAN);
      for (let i = 0; i < 3; i++) for (let h = 0; h <= H; h++) { const v = math.sorted(all.map((d) => d[h * 9 + i * 3 + 2])); for (let q = 0; q < FAN; q++) out[(i * (H + 1) + h) * FAN + q] = math.quantile(v, (q + 1) / 40, true); }
      return (fans[m] = out);
    };
    const under = (n) => draws(n).slice(0, n).filter((d) => d[low * 9 + 2] < 0).length;
    const agree = () => { const f = fan(MARKS.length - 1); let h = 1; while (h <= H && f[h * FAN + FAN - 1] < 0) h++; return h - 1; };
    return { rows, est, R, S, low, high, echoes, best, top, draws, fan, under, agree, known: [0, 1, 2].map((i) => known(rows, est, i)), guess0: (t, i) => est.c[i] + est.A[i][0] * rows[t - 1][0] + est.A[i][1] * rows[t - 1][1] + est.A[i][2] * rows[t - 1][2] };
  };

  const row = (box, i) => box.y + box.h * (i + 0.5) / 3;
  const thick = (box) => (box.phone ? 0.9 : box.W > 2000 ? 1.8 : 1.2);
  const names = (p, box, x = box.x, dy = 0) => NAMES.forEach((n, i) => p.label("n" + i, x, row(box, i) - box.h / 6 + (box.phone ? 6 : 10) + dy, n, { tone: TONE[i], hot: true }));
  const W = 13, SPOT = (s) => { let best = 6; for (let t = 6; t < T - 6; t++) if (Math.abs(s.est.left[t - 1][0]) > Math.abs(s.est.left[best - 1][0])) best = t; return best; };

  function slope(v, h) { return h === 0 ? v[1] - v[0] : h === v.length - 1 ? v[h] - v[h - 1] : (v[h + 1] - v[h - 1]) / 2; }
  function wave(v, u) { const h = Math.min(v.length - 2, Math.floor(u)), t = u - h, a = 2 * t ** 3 - 3 * t * t + 1, b = t ** 3 - 2 * t * t + t; return a * v[h] + b * slope(v, h) + (1 - a) * v[h + 1] + (t ** 3 - t * t) * slope(v, h + 1); }
  function neck(box, most) {
    const lean = box.w * (box.phone ? 0.1 : 0.085), w = box.w - 2 * lean, K = box.h * 0.27 / most;
    return { K, X: (h, i) => box.x + (2 - i) * lean + h / H * w, base: (i) => box.y + box.h * (0.25 + 0.285 * i) };
  }
  function frets(p, box, c, k = 1) {
    p.as("fret", { from: null });
    for (let i = 0; i < 3; i++) p.hairline(c.X(0, i), c.base(i), c.X(H, i), c.base(i), { k: 0.24 * k });
    for (let h = 0; h <= H; h += 4) { p.hairline(c.X(h, 0), c.base(0), c.X(h, 2), c.base(2), { k: 0.13 * k }); if (!box.phone || h % 8 === 0) p.label("q" + h, c.X(h, 2), box.foot, h === H ? H + " quarters later" : String(h), { align: h === H ? "r" : "c" }); }
    NAMES.forEach((n, i) => p.label("n" + i, c.X(H, i), c.base(i) + 7, n, { align: "r", tone: TONE[i], hot: true }));
  }

  const pictures = [
    {
      id: "series", kind: (s) => "The rate, slid back " + s.k + (s.k === 1 ? " quarter" : " quarters"), hold: 9000,
      start: { show: 1 }, drive: { show: [[200, 0], [2600, 1, "line"]], go: [[3000, 0], [6000, 1]] },
      at(s) { if (s.lag === undefined) s.lag = s.best * s.go; s.k = Math.round(clamp(s.lag, 0, 12)); s.near = clamp(s.held ? 1 : s.go * 1.6, 0, 1); },
      figure: (s) => fixed(s.echoes[s.k], 2),
      say: (s) => (s.held && s.k !== s.best ? "Here the two correlate " + fixed(s.echoes[s.k], 2) + "." : "The rate follows output: they fit best " + s.best + " quarters apart."),
      note: () => "Correlation of output with the later rate. Simulated: 160 quarters, three series.",
      draw(p, s, box) {
        const X = (t) => box.x + t / (T - 1) * box.w, K = box.h / 6 * 0.92 / s.top, w = thick(box), o = {};
        for (let i = 0; i < 3; i++) {
          p.as("base" + i).hairline(box.x, row(box, i), box.x + box.w, row(box, i), { k: 0.12 });
          const slid = i === 2 ? s.lag : 0, up = i === 2 ? (row(box, 0) - row(box, 2)) * ease(s.near) : 0;
          o.w = w; o.tone = TONE[i];
          p.as("s" + i);
          for (let t = 0; t < T - 1; t++) { const x0 = X(t - slid), x1 = X(t + 1 - slid); o.k = t / T > s.show || x1 < box.x - 1 ? 0 : i === 1 ? mix(0.62, 0.26, s.near) : 0.72; p.beam(Math.max(box.x, x0), row(box, i) + up - s.rows[t][i] * K, Math.max(box.x, x1), row(box, i) + up - s.rows[t + 1][i] * K, o); }
          p.label("n" + i, i === 2 ? box.x + 90 * ease(s.near) : box.x, row(box, i) + up - box.h / 6 + (box.phone ? 2 : 6), NAMES[i], { tone: TONE[i], hot: true });
        }
        for (const t of box.phone ? [0, 80, 159] : [0, 40, 80, 120, 159]) p.label("t" + t, X(t), box.foot, t === 159 ? "quarter 160" : String(t + 1), { align: t ? (t === 159 ? "r" : "c") : "l" });
        const at = s.peak || (s.peak = s.rows.reduce((m, y, t) => (t < T - 14 && y[0] > s.rows[m][0] ? t : m), 0)), u = Math.min(at, s.show * (T - 1)), v = s.rows[Math.floor(u)][0];
        p.me(X(u), row(box, 0) - v * K);
      },
      touch: { key: "lag", min: 0, max: 12, step: 1, after: 6000, label: "Quarters the rate is slid back", hint: "Slide the rate over output", text: (s) => s.k + " quarters, correlation " + fixed(s.echoes[s.k], 2), at: (s, box) => [box.x + (T - 1 - s.lag) / (T - 1) * box.w, row(box, 0) - s.rows[T - 1][2] * box.h / 6 * 0.92 / s.top], near: (x, y, s, box) => Math.abs(y - row(box, 0)) < box.h / 7 && s.near > 0.9, of: (x, y, s, box) => (T - 1) * (1 - (x - box.x) / box.w) },
    },
    {
      id: "surprise", kind: (s) => "Output's surprise, quarter " + (s.t + 1), hold: 9500,
      drive: { zoom: [[0, 0], [1500, 1]], guess: [[1500, 0], [3300, 1, "line"]], miss: [[3200, 0], [4600, 1]] },
      at(s) { const t = SPOT(s); s.from = clamp(t - 6, 1, T - W - 1); if (s.q === undefined) s.q = t; s.t = Math.round(clamp(s.q, s.from + 1, s.from + W - 1)); s.u = s.est.left[s.t - 1][0]; s.g = s.guess0(s.t, 0); },
      figure: (s) => ({ text: signed(s.u, 2), tone: "amber" }),
      say: (s) => "Last quarter's three values promised " + fixed(s.g, 2) + ". Output came in at " + fixed(s.rows[s.t][0], 2) + ".",
      note: (s) => "Over the whole sample the past explains " + pct(s.known[0]) + " of output's variance. The rest arrives as surprises.",
      draw(p, s, box) {
        const X = (t) => box.x + (t - s.from + 0.4) / (W - 0.2) * box.w, K = box.h / 6 * 0.92 / s.top, w = thick(box) * 1.2, y = (t, i) => row(box, i) - s.rows[t][i] * K, r = box.phone ? 2.2 : box.W > 2000 ? 4.6 : 3.3, o = {};
        for (let i = 0; i < 3; i++) {
          p.as("base" + i).hairline(box.x, row(box, i), box.x + box.w, row(box, i), { k: 0.12 });
          p.as("s" + i); o.w = w * 0.8; o.tone = TONE[i];
          for (let t = 0; t < T - 1; t++) { const on = t >= s.from && t < s.from + W - 1; o.k = on ? 0.3 : 0; p.beam(on ? X(t) : X(t < s.from ? s.from : s.from + W - 1), on ? y(t, i) : y(t < s.from ? s.from : s.from + W - 1, i), on ? X(t + 1) : X(t < s.from ? s.from : s.from + W - 1), on ? y(t + 1, i) : y(t < s.from ? s.from : s.from + W - 1, i), o); }
          p.as("at" + i, { from: "s" + i }); for (let t = s.from; t < s.from + W; t++) p.point(X(t), y(t, i), { r, tone: TONE[i], k: 0.75 });
          p.as("miss" + i, { from: null }); for (let t = s.from + 1; t < s.from + W; t++) { const g = row(box, i) - s.guess0(t, i) * K, u = clamp(s.miss * 1.7 - (t - s.from) * 0.05, 0, 1); p.beam(X(t), g, X(t), mix(g, y(t, i), ease(u)), { tone: "amber", w: box.phone ? 1.5 : 2.2, k: t === s.t ? 0.85 : 0.42 }); }
          p.as("ring" + i, { from: null }); for (let t = s.from + 1; t < s.from + W; t++) { const on = (t - s.from) / W <= s.guess; p.ring(X(t), row(box, i) - s.guess0(t, i) * K, r * 1.5, { n: 12, w: 0.7, k: on ? 0.4 : 0, tone: "flat" }); }
        }
        names(p, box);
        for (let t = s.from; t < s.from + W; t += box.phone ? 4 : 2) p.label("t" + (t - s.from), X(t), box.foot, t === s.from ? "quarter " + (t + 1) : String(t + 1), { align: t === s.from ? "l" : "c" });
        const gx = X(s.t), gy = row(box, 0) - s.g * K, all = [0, 1, 2].map((i) => Math.abs(s.est.A[0][i] * s.rows[s.t - 1][i])), most = Math.max(...all, 1e-9);
        p.as("past", { from: null }); for (let i = 0; i < 3; i++) p.beam(X(s.t - 1), y(s.t - 1, i), mix(X(s.t - 1), gx, clamp(s.guess * 1.4, 0, 1)), mix(y(s.t - 1, i), gy, clamp(s.guess * 1.4, 0, 1)), { tone: TONE[i], w: box.phone ? 0.8 : 1.1, k: 0.24 + 0.5 * all[i] / most });
        p.me(gx, y(s.t, 0));
      },
      touch: { key: "q", min: 1, max: T, step: 1, after: 3400, label: "Quarter", hint: "Try another quarter", text: (s) => "quarter " + (s.t + 1) + ", surprise " + signed(s.u, 2), at: (s, box) => [box.x + (s.t - s.from + 0.4) / (W - 0.2) * box.w, row(box, 0) - s.rows[s.t][0] * box.h / 6 * 0.92 / s.top], of: (x, y, s, box) => s.from + (x - box.x) / box.w * (W - 0.2) - 0.4 },
    },
    {
      id: "shock", kind: "Output after one rate surprise", hold: 9500,
      start: { pull: 1 }, drive: { lift: [[500, 0], [1500, 1]], run: [[1600, 0], [6200, H, "line"]] },
      at(s) { s.v = [0, 1, 2].map((i) => Array.from({ length: H + 1 }, (_, h) => s.R[h * 9 + i * 3 + 2] * s.pull)); s.end = s.v[0][s.low]; },
      figure: (s) => { let v = 0; for (let h = 0; h <= Math.min(H, Math.floor(s.run)); h++) if (Math.abs(s.v[0][h]) > Math.abs(v)) v = s.v[0][h]; return { text: signed(v, 2), tone: v > 0.004 ? "up" : v < -0.004 ? "down" : "" }; },
      say: (s) => "Pull the rate " + (s.pull < 0 ? "down" : "up") + " by " + fixed(Math.abs(s.v[2][0]), 2) + ". Output is " + (s.pull < 0 ? "highest " : "lowest ") + s.low + " quarters later.",
      note: (s) => (s.held ? "That is " + fixed(Math.abs(s.pull), 1) + " standard deviations. Twice the pull, twice the ripple." : "One standard deviation. The order output, prices, rate is an assumption."),
      draw(p, s, box) {
        const c = neck(box, Math.abs(s.R[8]) * 1.02), w = thick(box) * 1.15, gap = box.phone ? 3 : box.W > 2000 ? 8 : 5.5, run = s.run;
        frets(p, box, c);
        for (let i = 0; i < 3; i++) {
          const v = s.v[i], base = c.base(i), f = (h) => wave(v, h) * (i === 2 && h === 0 ? s.lift : 1), n = Math.floor((c.X(H, i) - c.X(0, i)) / gap), seg = 159;
          p.as("veil" + i, { from: null });
          for (let j = 0; j <= n; j++) { const h = j / n * H, y = f(h) * c.K, on = h <= run; p.mark(c.X(h, i), base, c.X(h, i), base - (on ? y : 0), box.phone ? 0.6 : 0.8, on ? 0.06 + 0.7 * Math.abs(y) / (box.h * 0.27) : 0, on ? 0.02 + 0.16 * Math.abs(y) / (box.h * 0.27) : 0, 0, L.TONE[TONE[i]], 0); }
          p.as("s" + i);
          for (let j = 0; j < seg; j++) { const a = j / seg * H, b = (j + 1) / seg * H, on = a < run; p.beam(c.X(a, i), base - (on ? f(a) * c.K : 0), c.X(Math.min(b, Math.max(a, run)), i), base - (on ? f(Math.min(b, run)) * c.K : 0), { tone: TONE[i], w, k: on ? 0.85 : 0 }); }
          if (s.run > 0 && s.run < H) p.as("front" + i, { from: null }).point(c.X(run, i), base - f(run) * c.K, { r: box.phone ? 2 : 3, tone: TONE[i], k: 0.8 });
          else p.as("front" + i, { from: null }).point(c.X(H, i), base - f(H) * c.K, { r: box.phone ? 2 : 3, tone: TONE[i], k: 0 });
        }
        const x = c.X(0, 2), y0 = c.base(2), y1 = y0 - s.v[2][0] * s.lift * c.K;
        p.as("pluck", { from: null }).beam(x, y0, x, y1, { tone: "amber", w: box.phone ? 1.6 : 2.4, k: 0.95 });
        const low = s.low, on = s.run >= low;
        p.label("low", c.X(low, 0), c.base(0) - s.end * c.K + (s.end < 0 ? 8 : -8), signed(s.end, 2), { align: "c", up: s.end >= 0, fig: true, k: on ? 1 : 0 });
        if (s.run <= 0) p.me(x, y1); else if (!s.held && s.run < H) p.me(c.X(run, 0), c.base(0) - wave(s.v[0], run) * c.K); else p.me(x, y1);
      },
      touch: { key: "pull", min: -1.6, max: 1.6, step: 0.1, after: 6300, label: "Pull the rate", hint: "Pull the string up or down", text: (s) => fixed(s.pull, 1) + " standard deviations, output " + signed(s.end, 2), at: (s, box) => { const c = neck(box, Math.abs(s.R[8]) * 1.02); return [c.X(0, 2), c.base(2) - s.v[2][0] * c.K]; }, of: (x, y, s, box) => { const c = neck(box, Math.abs(s.R[8]) * 1.02); return (c.base(2) - y) / c.K / s.R[8]; } },
    },
    {
      id: "band", kind: (s) => (s.held ? "Output, " + s.h + (s.h === 1 ? " quarter on" : " quarters on") : "Histories re-made from the same surprises"), hold: 9500,
      drive: { go: [[700, -1], [1900, 0], [2900, 1], [3700, 2], [4500, 3], [5200, 4], [6000, 5]] },
      at(s) { s.m = clamp(Math.floor(s.go + 1e-6), -1, 5); s.n = s.m < 0 ? 0 : MARKS[s.m]; if (s.q === undefined) s.q = s.low; s.h = Math.round(clamp(s.q, 0, H)); const f = s.fan(5); s.lo = f[s.h * FAN]; s.hi = f[s.h * FAN + FAN - 1]; },
      figure: (s) => (s.held ? { text: signed(s.R[s.h * 9 + 2], 2), tone: s.hi < 0 ? "down" : s.lo > 0 ? "up" : "" } : fixed(s.n)),
      say: (s) => (s.held ? "95% of the refits lie between " + fixed(s.lo, 2) + " and " + fixed(s.hi, 2) + "." : "For " + s.agree() + " quarters, 95% of the refits agree that output is lower."),
      note: () => "Between two neighbouring lines lie 25 refits. They show how the method scatters, not where the truth is.",
      draw(p, s, box) {
        const c = neck(box, Math.abs(s.R[8]) * 1.02), a = s.go < 0 ? null : s.fan(clamp(Math.floor(s.go), 0, 5)), b = s.fan(clamp(Math.ceil(s.go), 0, 5)), u = s.go < 0 ? ease(s.go + 1) : ease(s.go - Math.floor(s.go)), w = box.phone ? 0.5 : 0.6;
        frets(p, box, c);
        for (let i = 0; i < 3; i++) {
          const v = (h, q) => { const at = (i * (H + 1) + h) * FAN + q; return mix(a ? a[at] : s.R[h * 9 + i * 3 + 2], b[at], u); };
          p.as("fan" + i, { from: "veil" + i });
          for (let q = 0; q < FAN; q++) { const edge = q === 0 || q === FAN - 1, k = edge ? 0.62 : 0.24 + 0.2 * (1 - Math.abs(q - 19) / 19); for (let h = 0; h < H; h++) p.mark(c.X(h, i), c.base(i) - v(h, q) * c.K, c.X(h + 1, i), c.base(i) - v(h + 1, q) * c.K, edge ? w * 1.5 : w, k, edge ? 0.03 : 0, 0, L.TONE[TONE[i]], 0); }
        }
        if (s.held) { const x = c.X(s.h, 0); p.as("cut", { from: null }).beam(x, c.base(0) - s.lo * c.K, x, c.base(0) - s.hi * c.K, { w: box.phone ? 1.6 : 2.4, k: 0.8 }); }
        p.me(c.X(s.h, 0), c.base(0) - s.R[s.h * 9 + 2] * c.K);
      },
      touch: { key: "q", min: 0, max: H, step: 1, after: 6000, label: "Quarters after the shock", hint: "Read the band at any quarter", text: (s) => s.h + " quarters on, " + fixed(s.lo, 2) + " to " + fixed(s.hi, 2), at: (s, box) => { const c = neck(box, Math.abs(s.R[8]) * 1.02); return [c.X(s.h, 0), c.base(0) - s.R[s.h * 9 + 2] * c.K]; }, of: (x, y, s, box) => { const c = neck(box, 1); return (x - c.X(0, 0)) / (c.X(H, 0) - c.X(0, 0)) * H; } },
    },
    {
      id: "shares", kind: "Rate surprises in output's future", hold: 9500,
      drive: { grow: [[400, 0], [3400, 1, "line"]], go: [[3400, 0], [5600, 1]] },
      at(s) { if (s.q === undefined) s.q = mix(1, 12, s.go); s.h = Math.round(clamp(s.q, 1, H)); s.v = [0, 1, 2].map((j) => s.S[(s.h - 1) * 9 + j]); },
      figure: (s) => ({ text: pct(s.v[2]), tone: "amber" }),
      say: (s) => (s.h === 1 ? "One quarter ahead" : s.h + " quarters ahead") + ", that much of output's forecast error comes from rate surprises.",
      note: (s) => "Its own surprises make " + pct(s.v[0]) + ", those of prices " + pct(s.v[1]) + ". Every column adds to 100%.",
      draw(p, s, box) {
        const m = box.phone ? 3 : 7, pitch = box.w / H, H3 = box.h / 3, top = (i) => box.y + i * H3 + (box.phone ? 20 : 26), tall = H3 - (box.phone ? 26 : 34), w = box.phone ? 1 : box.W > 2000 ? 2.6 : 1.5;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          p.as("part" + i + j, { from: "fan" + i });
          for (let h = 0; h < H; h++) {
            const v = s.S.subarray(h * 9 + i * 3, h * 9 + i * 3 + 3), a = j ? v[0] + (j === 2 ? v[1] : 0) : 0, b = a + v[j], up = ease(clamp(s.grow * 1.6 - h * 0.025, 0, 1)), on = h + 1 === s.h && i === 0;
            for (let q = 0; q < m; q++) { const x = box.x + pitch * (h + 0.12 + 0.76 * (q + 0.5) / m), y0 = top(i) + tall * (1 - a * up), y1 = top(i) + tall * (1 - b * up); p.mark(x, y0, x, y1, w * 0.5, on ? 1.1 : j === 2 ? 0.5 : j ? 0.34 : 0.3, on ? 0.12 : 0.02, 0, L.TONE[TONE[j]], 0); }
          }
        }
        NAMES.forEach((n, i) => p.label("n" + i, box.x, top(i) - (box.phone ? 3 : 5), (i === 0 ? "output" : n) + "'" + (i === 1 ? "" : "s") + " future", { up: true, hot: true }));
        [["output surprises", "white"], ["price surprises", "ice"], ["rate surprises", "amber"]].forEach(([n, tone], j) => p.label("k" + j, box.x + box.w - (box.phone ? [206, 118, 0][j] : [330, 170, 0][j]), top(0) - (box.phone ? 3 : 5), box.phone ? ["output", "prices", "rate"][j] : n, { up: true, align: "r", tone }));
        for (const h of box.phone ? [1, 12, 24] : [1, 4, 8, 12, 16, 20, 24]) p.label("h" + h, box.x + pitch * (h - 0.5), box.foot, h === 24 ? "24 quarters ahead" : String(h), { align: h === 24 ? "r" : "c" });
        const x = box.x + pitch * (s.h - 0.5), y = top(0) + tall * (1 - (s.v[0] + s.v[1]) * ease(clamp(s.grow * 1.6 - (s.h - 1) * 0.025, 0, 1)));
        p.me(x, y);
      },
      touch: { key: "q", min: 1, max: H, step: 1, after: 3600, label: "Quarters ahead", hint: "Look further ahead", text: (s) => s.h + " quarters ahead, " + pct(s.v[2]), at: (s, box) => { const H3 = box.h / 3; return [box.x + box.w / H * (s.h - 0.5), box.y + (box.phone ? 20 : 26) + (H3 - (box.phone ? 26 : 34)) * (1 - s.v[0] - s.v[1])]; }, near: (x, y, s, box) => y > box.y && y < box.y + box.h, of: (x, y, s, box) => (x - box.x) / box.w * H + 0.5 },
    },
  ];

  const FILM = { title: "Vector autoregression", poster: 2, make, pictures };
  const PURE = { T, H, DRAWS, SEED, MARKS, world, fit, ripple, shares, redraw, echo, known };
  if (typeof document === "undefined") globalThis.__FilmTest = Object.assign(PURE, FILM); else L.film("var", FILM);
})();
