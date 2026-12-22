(() => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, fixed, signed, pct, math } = L;
  const T = 160, BURN = 60, H = 24, SEED = "var 15";
  const TRUE_A = [[0.83, -0.06, -0.42], [0.30, 0.68, 0], [0.14, 0.20, 0.73]];
  const TRUE_P = [[0.70, 0, 0], [0.10, 0.50, 0], [0.16, 0.10, 0.60]];
  const two = (v) => Math.round(v * 100) / 100;

  const small = (box) => box.small || box.w < 560;
  function whole(v) {
    const n = v.map((x) => Math.floor(x * 100 + 1e-9)), order = [0, 1, 2].sort((a, b) => v[b] * 100 - n[b] - (v[a] * 100 - n[a]) || a - b);
    for (let k = 0, left = 100 - n[0] - n[1] - n[2]; k < left; k++) n[order[k]]++;
    return n.map((x) => x + "%");
  }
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

  function fit(y) {
    const n = y.length / 3 - 1, M = new Float64Array(49), v = new Float64Array(7), c = [0, 0, 0], A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
      P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    v[0] = 1;
    for (let t = 1; t <= n; t++) {
      for (let i = 0; i < 6; i++) v[i + 1] = y[3 * t - 3 + i];
      for (let i = 0; i < 7; i++) for (let j = 0; j <= i; j++) M[i * 7 + j] += v[i] * v[j];
    }
    for (let i = 0; i < 7; i++) for (let j = 0; j <= i; j++) {
      let q = M[i * 7 + j];
      for (let k = 0; k < j; k++) q -= M[i * 7 + k] * M[j * 7 + k];
      M[i * 7 + j] = i === j ? Math.sqrt(q) : q / M[j * 7 + j];
    }
    for (let e = 0; e < 3; e++) {
      const at = (4 + e) * 7, w = [0, 0, 0, 0];
      for (let j = 3; j >= 0; j--) { let q = M[at + j]; for (let k = j + 1; k < 4; k++) q -= w[k] * M[k * 7 + j]; w[j] = q / M[j * 7 + j]; }
      c[e] = w[0];
      for (let j = 0; j < 3; j++) { A[e][j] = w[j + 1]; if (j <= e) P[e][j] = M[at + 4 + j] / Math.sqrt(n - 4); }
    }
    return { c, A, P };
  }
  const next = (q, y, t, i) => q.c[i] + q.A[i][0] * y[3 * t - 3] + q.A[i][1] * y[3 * t - 2] + q.A[i][2] * y[3 * t - 1];
  function left(q, y) {
    const u = new Float64Array(y.length - 3);
    for (let t = 1; 3 * t < y.length; t++) for (let i = 0; i < 3; i++) u[3 * t - 3 + i] = y[3 * t + i] - next(q, y, t, i);
    return u;
  }

  function ripple(A, P) {
    const out = new Float64Array((H + 1) * 9);
    for (let q = 0; q < out.length; q++) {
      const i = Math.floor(q / 3) % 3, j = q % 3, b = (Math.floor(q / 9) - 1) * 9 + j;
      out[q] = b < 0 ? P[i][j] : A[i][0] * out[b] + A[i][1] * out[b + 3] + A[i][2] * out[b + 6];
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

  function redraw(y, q, u, pick) {
    const n = u.length / 3, out = new Float64Array(y.length);
    out.set(y.subarray(0, 3));
    for (let t = 1; t <= n; t++) { const k = 3 * pick(n); for (let i = 0; i < 3; i++) out[3 * t + i] = next(q, out, t, i) + u[k + i]; }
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
  function known(rows, u, i) {
    const y = rows.slice(1).map((v) => v[i]), m = math.mean(y);
    let q = 0;
    for (let k = i; k < u.length; k += 3) q += u[k] ** 2;
    return 1 - q / y.reduce((a, v) => a + (v - m) ** 2, 0);
  }
  const MARKS = [25, 50, 100, 250, 500, 1000], FAN = 39, NAMES = ["output", "prices", "interest rate"], TONE = ["white", "ice", "amber"];

  const make = () => {
    const rows = world(), y = Float64Array.from(rows.flat()), est = fit(y), u = left(est, y), R = ripple(est.A, est.P), S = shares(R),
      fall = Array.from({ length: H + 1 }, (_, h) => R[h * 9 + 2]), low = fall.indexOf(Math.min(...fall));
    const echoes = Array.from({ length: 13 }, (_, k) => echo(rows, k)), best = echoes.indexOf(Math.max(...echoes)), top = Math.max(...y.map(Math.abs));
    let spot = 9;
    for (let t = 9; t < T - 6; t++) if (Math.abs(u[3 * t - 3]) > Math.abs(u[3 * spot - 3])) spot = t;
    const peak = rows.reduce((m, v, t) => (t < T - 14 && v[0] > rows[m][0] ? t : m), 0);
    const pick = L.rng(SEED + " again").int, held = [], fans = [];
    const draws = (n) => { while (held.length < n) held.push(redraw(y, est, u, pick)); return held; };
    const fan = (m) => {
      if (fans[m]) return fans[m];
      const n = MARKS[m], all = draws(n), out = new Float32Array(3 * (H + 1) * FAN), v = new Float64Array(n);
      for (let i = 0; i < 3; i++) for (let h = 0; h <= H; h++) {
        for (let k = 0; k < n; k++) v[k] = all[k][h * 9 + i * 3 + 2];
        v.sort();
        for (let q = 0; q < FAN; q++) out[(i * (H + 1) + h) * FAN + q] = math.quantile(v, (q + 1) / 40, true);
      }
      return (fans[m] = out);
    };
    const agree = () => { const f = fan(5); let h = 1; while (h <= H && f[h * FAN + FAN - 1] < 0) h++; return h - 1; };
    const walls = [0, 1, 2].map((i) => [0, 1, 2].map((j) => Array.from({ length: H }, (_, k) => S[k * 9 + i * 3 + j])));
    return { rows, y, est, u, R, S, walls, low, spot, peak, echoes, best, top, draws, fan, agree, known: [0, 1, 2].map((i) => known(rows, u, i)) };
  };

  const quarters = (n) => n + (n === 1 ? " quarter" : " quarters");
  const thick = (box) => (small(box) ? 0.9 : 1.2), wide = (box) => (box.W > 1440 ? Math.min(1.7, box.W / 1440) : 1);

  function slope(v, h) { return h === 0 ? v[1] - v[0] : h === v.length - 1 ? v[h] - v[h - 1] : (v[h + 1] - v[h - 1]) / 2; }
  function wave(v, u) {
    const h = Math.min(v.length - 2, Math.floor(u)), t = u - h, a = 2 * t ** 3 - 3 * t * t + 1, b = t ** 3 - 2 * t * t + t;
    return a * v[h] + b * slope(v, h) + (1 - a) * v[h + 1] + (t ** 3 - t * t) * slope(v, h + 1);
  }
  function neck(box, most) {
    const lean = box.w * (small(box) ? 0.1 : 0.085), w = box.w - 2 * lean, K = box.h * 0.235 / most;
    return { K, X: (h, i) => box.x + (2 - i) * lean + h / H * w, base: (i) => box.y + box.h * (0.24 + 0.255 * i) };
  }
  const clear = (c, h) => h === H || c.X(H, 2) - c.X(h, 2) > 124;
  function frets(p, box, c, over, k = 1) {
    p.as("fret", { from: null });
    for (let i = 0; i < 3; i++) p.hairline(c.X(0, i), c.base(i), c.X(H, i), c.base(i), { k: 0.24 * k });
    for (let h = 0; h <= H; h += 4) {
      p.hairline(c.X(h, 0), c.base(0), c.X(h, 2), c.base(2), { k: 0.13 * k });
      if (small(box) ? h === 0 || h === 8 || h === H : clear(c, h)) p.label("q" + h, c.X(h, 2), box.foot, h === H ? H + " quarters later" : String(h), { align: h === H ? "r" : "c" });
    }
    NAMES.forEach((n, i) => p.label("n" + i, c.X(H, i), c.base(i) - over(i), small(box) && i === 2 ? "rate" : n, { align: "r", up: true, tone: TONE[i] }));
  }

  const theSeries = {
    id: "series", kind: (s) => "The rate, slid back " + quarters(s.k), hold: 9000,
    start: { show: 1 }, drive: { show: [[200, 0], [2600, 1, "line"]], go: [[3000, 0], [6000, 1]] },
    at(s) { if (s.lag === undefined) s.lag = s.best * s.go; s.k = Math.round(clamp(s.lag, 0, 12)); s.near = clamp(s.held ? 1 : s.go * 1.6, 0, 1); },
    figure: (s) => fixed(s.echoes[s.k], 2),
    say(s) {
      if (s.k === s.best) return `The rate follows output: they fit best ${s.best} quarters apart.`;
      return s.held ? `Here the two correlate ${fixed(s.echoes[s.k], 2)}.` : "Three series of one economy. Slide the rate until it fits.";
    },
    note: () => "Correlation of output with the later rate. Simulated: 160 quarters, three series.",
    lane(s, box, i) {
      const u = ease(s.near);
      return { y: box.y + box.h * mix((i + 0.5) / 3, [0.33, 0.86, 0.33][i], u), K: box.h / 6 * 0.92 / s.top * mix(1, [1.72, 0.74, 1.72][i], u) };
    },
    slots: (box) => (small(box) ? 71 : T - 1),
    place(s, box) { const wide = mix(T - 1, this.slots(box), ease(s.near)); return (t) => box.x + (1 - (T - 1 - t) / wide) * box.w; },
    draw(p, s, box) {
      const X = this.place(s, box), w = thick(box), o = {}, up = this.lane(s, box, 0), rate = this.lane(s, box, 2);
      p.as("between", { from: null });
      for (let t = 0; t < T; t++) {
        const u = Math.min(T - 1, t + s.lag), a = Math.min(T - 2, Math.floor(u)), v = mix(s.rows[a][2], s.rows[a + 1][2], u - a),
          seen = t + s.lag <= T - 1 && X(t) >= box.x ? ease(s.near) ** 3 : 0;
        p.mark(X(t), up.y - s.rows[t][0] * up.K, X(t), rate.y - v * rate.K, (small(box) ? 0.6 : 0.8) * p.z, 0.2 * seen, 0.01 * seen, 0, 0, 0);
      }
      for (let i = 0; i < 3; i++) {
        const { y, K } = this.lane(s, box, i), slid = i === 2 ? s.lag : 0;
        p.as("base" + i).hairline(box.x, y, box.x + box.w, y, { k: 0.12 });
        o.w = w; o.tone = TONE[i];
        p.as("s" + i);
        for (let t = 0; t < T - 1; t++) {
          const x0 = X(t - slid), x1 = X(t + 1 - slid), cut = clamp((box.x - x0) / (x1 - x0), 0, 1), v = mix(s.rows[t][i], s.rows[t + 1][i], cut);
          o.k = t / T > s.show || cut === 1 ? 0 : i === 1 ? mix(0.62, 0.26, s.near) : 0.72;
          p.beam(Math.max(box.x, x0), y - v * K, Math.max(box.x, x1), y - s.rows[t + 1][i] * K, o);
        }
        const beside = i === 2 ? 70 * wide(box) * ease(s.near) : 0, over = box.h * mix(1 / 6, [0.33, 0.13, 0.33][i], ease(s.near)) - (small(box) ? 0 : 4);
        p.label("n" + i, box.x + beside, y - over, small(box) && i === 2 ? "rate" : NAMES[i], { tone: TONE[i] });
      }
      for (const t of small(box) ? (s.near < 0.5 ? [0, 80, 159] : [99, 129, 159]) : [0, 40, 80, 120, 159]) if (X(t) >= box.x - 1) p.label("t" + t, X(t), box.foot, t === 159 ? "quarter 160" : String(t + 1), {
        align: t ? (t === 159 ? "r" : "c") : "l",
      });
      const u = Math.min(s.peak, s.show * (T - 1));
      p.me(X(u), up.y - s.rows[Math.floor(u)][0] * up.K);
    },
    touch: {
      key: "lag", min: 0, max: 12, step: 1, after: 6000, label: "Quarters the rate is slid back", hint: "Slide the rate over output",
      text: (s) => quarters(s.k) + ", correlation " + fixed(s.echoes[s.k], 2),
      at: (s, box) => { const { y, K } = theSeries.lane(s, box, 2); return [theSeries.place(s, box)(T - 1 - s.lag), y - s.rows[T - 1][2] * K]; },
      near: (x, y, s, box) => s.near > 0.9 && y > box.y && y < box.y + box.h * 0.66, of: (x, y, s, box) => theSeries.slots(box) * (1 - (x - box.x) / box.w),
    },
  };

  const theSurprise = {
    id: "surprise", kind: (s) => (s.ride < 1 ? "Output, quarter " + s.t : s.ride < 7 ? "Promised by the quarter before" : "Output's surprise, quarter " + (s.t + 1)), hold: 10500,
    drive: { guess: [[400, 0], [1700, 1, "line"]], ride: [[1700, 0], [6900, 8, "line"]] },
    at(s) {
      if (s.q === undefined) s.q = s.spot;
      s.t = Math.round(clamp(s.q, 1, T - 1)); s.now = s.rows[s.t][0]; s.sum = [s.est.c[0]];
      for (let i = 0; i < 3; i++) s.sum.push(s.sum[i] + s.est.A[0][i] * s.rows[s.t - 1][i]);
      s.miss = s.now - s.sum[3]; s.leg = Math.min(7, Math.floor(s.ride)); s.part = ease(s.ride - s.leg);
    },
    figure: (s) => signed(s.ride >= 7 ? s.miss * s.part : s.leg % 2 ? mix(s.sum[(s.leg - 1) / 2], s.sum[(s.leg + 1) / 2], s.part) : s.leg ? s.sum[s.leg / 2] : s.rows[s.t - 1][0], 2),
    say: (s) => (s.ride < 7 ? "Last quarter's values, weighted, make a forecast." : "The past promised " + fixed(s.sum[3], 2) + ". Output came in at " + fixed(s.now, 2) + "."),
    note: (s) => `A constant of ${signed(s.est.c[0], 2)} and the three parts make the promise. In all, the past explains ${pct(s.known[0])} of output's variance.`,
    stand(s, box) {
      const back = small(box) ? 4 : 6, on = small(box) ? 2 : 4, open = small(box) ? 5 : 3.4, n = back + on + 1, u = box.w / (n - 1 + open + 0.8),
        held = clamp(s.q, 1, T - 1),
        i = Math.floor(held), part = ease(clamp((held - i - 0.3) / 0.4, 0, 1)), q = i + part,
        from = clamp(clamp(s.spot - back, Math.floor(q) + 2 - n, Math.ceil(q) - 1), 0, T - n), seen = [0];
      for (let t = from; t < from + n; t++) { seen.push(s.rows[t][0]); if (t > from) seen.push(next(s.est, s.y, t, 0)); }
      const hi = Math.max(...seen), lo = Math.min(...seen) - 0.25, head = small(box) ? 52 : 64;
      return {
        from, n, u, open, X: (t) => box.x + u * (0.4 + t - from + open * clamp(t - q + 1, 0, 1)), Y: (v) => box.y + head + (hi - v) / (hi - lo) * (box.h - head),
        ring: [box.x + u * (0.4 + q - from + open), mix(s.rows[i][0], s.rows[Math.min(T - 1, i + 1)][0], part)],
        of: (x) => clamp(from + (x - box.x) / u - 0.4 - open, from + 1, from + n - 1),
      };
    },
    draw(p, s, box) {
      const c = this.stand(s, box), r = small(box) ? 2.6 : 3.8, w = thick(box) * 1.15, end = c.from + c.n - 1, o = {}, x0 = c.X(s.t - 1), gap = c.X(s.t) - x0,
        bar = (i) => x0 + gap * (0.17 + 0.29 * i), full = clamp(((gap / c.u - 1) / c.open - 0.75) * 4, 0, 1), wide0 = small(box) ? 6 : 13, came = s.leg === 7 ? s.part : 0;
      p.as("base0").hairline(box.x, c.Y(0), box.x + box.w, c.Y(0), { k: 0.24 });
      p.as("s0"); o.w = w * 0.8;
      for (let t = 0; t < T - 1; t++) {
        o.k = t < c.from || t >= end || t === s.t - 1 ? 0 : t === s.t ? 0.36 * came : 0.36;
        p.beam(c.X(t), c.Y(s.rows[t][0]), c.X(t + 1), c.Y(s.rows[t + 1][0]), o);
      }
      p.as("miss0", { from: null });
      for (let t = c.from + 1; t <= end; t++) {
        const g = c.Y(next(s.est, s.y, t, 0)), me = t === s.t, u = me ? came : clamp(s.guess * 1.6 - (t - c.from) / c.n * 0.6, 0, 1);
        p.beam(c.X(t), g, c.X(t), mix(g, c.Y(s.rows[t][0]), u), { w: (me ? 1.9 : 1) * w, k: me ? 0.96 : 0.34 });
      }
      p.as("ring0", { from: null });
      for (let t = c.from + 1; t <= end; t++) p.ring(c.X(t), c.Y(next(s.est, s.y, t, 0)), r * 1.7 * wide(box), {
        n: 18, w: 0.7, tone: "ice", k: t === s.t ? 0.75 : 0.34 * s.guess,
      });
      p.as("at0", { from: null }); for (let t = c.from; t <= end; t++) p.point(c.X(t), c.Y(s.rows[t][0]), { r, k: t === s.t ? 0.9 * came : 0.55 });
      for (let i = 0; i < 3; i++) {
        const u = s.leg > 2 * i + 1 ? 1 : s.leg === 2 * i + 1 ? s.part : 0, x = bar(i), ya = c.Y(s.sum[i]), yb = c.Y(mix(s.sum[i], s.sum[i + 1], u)),
          size = wide0 * wide(box),
          n = small(box) ? 5 : 8;
        p.as("part" + i, { from: null });
        for (let j = 0; j < n; j++) {
          const at = x + size * (2 * j / (n - 1) - 1);
          p.mark(at, ya, at, yb, (small(box) ? 0.8 : 1) * p.z, u ? 0.5 : 0, u ? 0.05 : 0, 0, L.TONE[TONE[i]], 0);
        }
        p.beam(x - size, yb, x + size, yb, { w: 1, k: u ? 0.9 : 0, tone: TONE[i] });
        p.hairline(x + size, yb, i < 2 ? bar(i + 1) - size : c.X(s.t) - r * 1.7 * wide(box), yb, { k: u === 1 ? 0.4 : 0 });
        const at = x + (i - 1) * Math.max(0, (small(box) ? 50 : 78) * wide(box) - gap * 0.29), row = box.y + (small(box) ? 18 : 28);
        p.label("v" + i, at, row, signed(s.sum[i + 1] - s.sum[i], 2), { up: true, align: "c", fig: true, tone: TONE[i], k: u * full });
        p.label("k" + i, at, row + 4, small(box) ? ["output", "prices", "rate"][i] : ["its own past", "past prices", "past rate"][i], {
          align: "c", tone: TONE[i], k: u * full,
        });
      }
      for (let t = c.from; t <= end; t++) {
        const crowd = t === s.t + 1 && c.u < 56;
        if (small(box) ? t === s.t || t === c.from || (t === end && s.t < end - 1) : !crowd) {
          p.label("t" + t, c.X(t), box.foot, (t === s.t ? "quarter " : "") + (t + 1), { align: "c", hot: t === s.t });
        }
      }
      const stairs = [0, 1, 2].flatMap((i) => [[bar(i), c.Y(s.sum[i])], [bar(i), c.Y(s.sum[i + 1])]]),
        legs = [[x0, c.Y(s.rows[s.t - 1][0])], ...stairs, [c.X(s.t), c.Y(s.sum[3])], [c.X(s.t), c.Y(s.now)]],
        a = legs[s.leg], b = legs[s.leg + 1];
      p.me(mix(a[0], b[0], s.part), mix(a[1], b[1], s.part));
    },
    touch: {
      key: "q", min: 1, max: T - 1, step: 1, after: 7000, label: "Quarter", hint: "Open another quarter", text: (s) => "quarter " + (s.t + 1) + ", surprise " + signed(s.miss, 2),
      at: (s, box) => { const c = theSurprise.stand(s, box); return [c.ring[0], c.Y(c.ring[1])]; }, near: (x, y, s, box) => y > box.y && y < box.y + box.h,
      of: (x, y, s, box) => theSurprise.stand(s, box).of(x),
    },
  };

  const theShock = {
    id: "shock", kind: "Output after one rate surprise", hold: 9500,
    start: { pull: 1 }, drive: { lift: [[500, 0], [1500, 1]], run: [[1600, 0], [6200, H, "line"]] },
    at(s) { s.v = [0, 1, 2].map((i) => Array.from({ length: H + 1 }, (_, h) => s.R[h * 9 + i * 3 + 2] * s.pull)); s.end = s.v[0][s.low]; },
    figure: (s) => {
      let v = 0;
      for (let h = 0; h <= Math.min(H, Math.floor(s.run)); h++) if (Math.abs(s.v[0][h]) > Math.abs(v)) v = s.v[0][h];
      return { text: signed(v, 2), tone: v > 0.004 ? "up" : v < -0.004 ? "down" : "" };
    },
    say(s) {
      if (Math.abs(s.pull) < 0.05) return "No pull, no ripple.";
      return `Pull the rate ${s.pull < 0 ? "down" : "up"} by ${fixed(Math.abs(s.v[2][0]), 2)}. Output is ${s.pull < 0 ? "highest" : "lowest"} ${s.low} quarters later.`;
    },
    note: (s) => (s.held ? "That is " + fixed(Math.abs(s.pull), 1) + " standard deviations. Twice the pull, twice the ripple."
      : "One standard deviation. The order output, prices, rate is an assumption."),
    draw(p, s, box) {
      const c = neck(box, Math.abs(s.R[8]) * 1.02), w = thick(box) * 1.15, gap = small(box) ? 3 : 5.5 * wide(box), run = s.run;
      frets(p, box, c, (i) => 6 + Math.max(0, ...s.v[i].slice(H - 4)) * c.K);
      for (let i = 0; i < 3; i++) {
        const v = s.v[i], base = c.base(i), f = (h) => wave(v, h) * (i === 2 && h === 0 ? s.lift : 1), n = Math.floor((c.X(H, i) - c.X(0, i)) / gap), seg = 159;
        p.as("veil" + i, { from: null });
        for (let j = 0; j <= n; j++) {
          const h = j / n * H, y = f(h) * c.K, on = h <= run;
          p.mark(c.X(h, i), base, c.X(h, i), base - (on ? y : 0), small(box) ? 0.6 : 0.8, on ? 0.06 + 0.7 * Math.abs(y) / (box.h * 0.235) : 0, on ? 0.02 + 0.16 * Math.abs(y) / (box.h * 0.235) : 0, 0, L.TONE[TONE[i]], 0);
        }
        p.as("s" + i);
        for (let j = 0; j < seg; j++) {
          const a = j / seg * H, b = (j + 1) / seg * H, on = a < run;
          p.beam(c.X(a, i), base - (on ? f(a) * c.K : 0), c.X(Math.min(b, Math.max(a, run)), i), base - (on ? f(Math.min(b, run)) * c.K : 0), { tone: TONE[i], w, k: on ? 0.85 : 0 });
        }
        if (s.run > 0 && s.run < H) p.as("front" + i, { from: null }).point(c.X(run, i), base - f(run) * c.K, { r: small(box) ? 2 : 3, tone: TONE[i], k: 0.8 });
        else p.as("front" + i, { from: null }).point(c.X(H, i), base - f(H) * c.K, { r: small(box) ? 2 : 3, tone: TONE[i], k: 0 });
      }
      const x = c.X(0, 2), y0 = c.base(2), y1 = y0 - s.v[2][0] * s.lift * c.K;
      p.as("pluck", { from: null }).beam(x, y0, x, y1, { tone: "amber", w: small(box) ? 1.6 : 2.4, k: 0.95 });
      const low = s.low, on = s.run >= low, tip = c.base(0) - s.end * c.K, above = s.end >= 0 && tip - 26 * wide(box) > box.y;
      p.label("low", c.X(low, 0), tip + (above ? -8 : 8), signed(s.end, 2), { align: "c", up: above, fig: true, k: on ? 1 : 0 });
      if (s.run <= 0) p.me(x, y1); else if (!s.held && s.run < H) p.me(c.X(run, 0), c.base(0) - wave(s.v[0], run) * c.K); else p.me(x, y1);
    },
    touch: {
      key: "pull", min: -1.2, max: 1.2, step: 0.1, after: 6300, label: "Pull the rate", hint: "Pull the string up or down",
      text: (s) => fixed(s.pull, 1) + " standard deviations, output " + signed(s.end, 2),
      at: (s, box) => { const c = neck(box, Math.abs(s.R[8]) * 1.02); return [c.X(0, 2), c.base(2) - s.v[2][0] * c.K]; },
      of: (x, y, s, box) => { const c = neck(box, Math.abs(s.R[8]) * 1.02); return (c.base(2) - y) / c.K / s.R[8]; }
    },
  };

  const theBand = {
    id: "band", kind: (s) => (s.held ? "Output, " + quarters(s.h) + " on" : "Histories re-made and refitted"), hold: 9500,
    drive: { ready: [[0, 25], [5100, 1000]], go: [[700, -1], [1900, 0], [2900, 1], [3700, 2], [4500, 3], [5200, 4], [6000, 5]] },
    at(s) {
      s.n = s.go <= -1 ? 0 : MARKS[clamp(Math.ceil(s.go - 1e-6), 0, 5)];
      s.done = s.go >= 5;
      s.draws(s.n === 1000 ? 1000 : s.ready);
      if (s.q === undefined) s.q = s.low;
      s.h = Math.round(clamp(s.q, 0, H));
      if (!s.done) return;
      const f = s.fan(5);
      s.lo = f[s.h * FAN];
      s.hi = f[s.h * FAN + FAN - 1];
    },
    figure: (s) => (s.held ? { text: signed(s.R[s.h * 9 + 2], 2), tone: s.hi < 0 ? "down" : s.lo > 0 ? "up" : "" } : fixed(s.n)),
    say(s) {
      if (!s.done) return "Redraw the surprises, replay history, refit.";
      return s.held ? `95% of the refits lie between ${fixed(s.lo, 2)} and ${fixed(s.hi, 2)}.` : `For the first ${s.agree()} quarters the whole 95% band stays below zero.`;
    },
    note: (s) => (s.done ? "At each quarter, 25 refits lie between two lines. " : "") + "This is how the method scatters, not where the truth is.",
    draw(p, s, box) {
      const c = neck(box, Math.abs(s.R[8]) * 1.02), a = s.go < 0 ? null : s.fan(clamp(Math.floor(s.go), 0, 5)), b = s.fan(clamp(Math.ceil(s.go), 0, 5)),
        u = s.go < 0 ? ease(s.go + 1) : ease(s.go - Math.floor(s.go)), w = small(box) ? 0.5 : 0.6, fine = small(box) ? 1 : 2;
      frets(p, box, c, (i) => 6 + (Math.max(0, s.R[H * 9 + i * 3 + 2], s.R[(H - 2) * 9 + i * 3 + 2]) + 0.17) * c.K);
      for (let i = 0; i < 3; i++) {
        const line = (q) => Array.from({ length: H + 1 }, (_, h) => { const at = (i * (H + 1) + h) * FAN + q; return mix(a ? a[at] : s.R[h * 9 + i * 3 + 2], b[at], u); });
        p.as("fan" + i, { from: "veil" + i });
        for (let q = 0; q < FAN; q++) {
          const edge = q === 0 || q === FAN - 1, middle = q === 19, near = 1 - Math.abs(q - 19) / 19, k = edge ? 0.55 : middle ? 1.6 : 0.1 + 0.34 * near ** 2,
            v = line(q), Y = (h) => c.base(i) - wave(v, h) * c.K;
          for (let j = 0, x = c.X(0, i), y = Y(0); j < H * fine; j++) {
            const x1 = c.X((j + 1) / fine, i), y1 = Y((j + 1) / fine);
            p.mark(x, y, x1, y1, edge ? w * 1.4 : middle ? w * 1.8 : w, k, edge ? 0.03 : middle ? 0.3 : 0, middle ? 0.7 : 0, L.TONE[TONE[i]], 0);
            x = x1; y = y1;
          }
        }
      }
      if (s.held) {
        const x = c.X(s.h, 0);
        p.as("cut", { from: null }).beam(x, c.base(0) - s.lo * c.K, x, c.base(0) - s.hi * c.K, { w: small(box) ? 1.6 : 2.4, k: 0.8 });
      }
      p.me(c.X(s.h, 0), c.base(0) - s.R[s.h * 9 + 2] * c.K);
    },
    touch: {
      key: "q", min: 0, max: H, step: 1, after: 6000, label: "Quarters after the shock", hint: "Read the band at any quarter",
      text: (s) => quarters(s.h) + " on, " + fixed(s.lo, 2) + " to " + fixed(s.hi, 2),
      at: (s, box) => { const c = neck(box, Math.abs(s.R[8]) * 1.02); return [c.X(s.h, 0), c.base(0) - s.R[s.h * 9 + 2] * c.K]; },
      of: (x, y, s, box) => { const c = neck(box, 1); return (x - c.X(0, 0)) / (c.X(H, 0) - c.X(0, 0)) * H; },
    },
  };

  const theShares = {
    id: "shares", kind: (s) => "Output's error, " + (s.h === 1 ? "one quarter ahead" : s.h + " quarters ahead"), hold: 9500,
    drive: { grow: [[400, 0], [3400, 1, "line"]], go: [[3400, 0], [5600, 1]] },
    at(s) { if (s.q === undefined) s.q = mix(1, 12, s.go); s.h = Math.round(clamp(s.q, 1, H)); s.v = [0, 1, 2].map((j) => s.S[(s.h - 1) * 9 + j]); s.p = whole(s.v); },
    figure: (s) => ({ text: s.p[2], tone: "amber" }),
    say: (s) => (s.h === 1 ? "None of it comes from the rate yet." : "That much of it comes from surprises in the rate."),
    note: (s) => (s.h === 1 ? "The assumed order forbids it for one quarter. "
      : "Its own surprises make " + s.p[0] + ", those in prices " + s.p[1] + ". ") + "Every column adds to 100%.",
    wall(box) {
      const c = neck(box, 1);
      return { X: (h, i) => c.X((h - 1) / (H - 1) * H, i), base: (i) => box.y + box.h * (0.34 + 0.29 * i), tall: Math.min(box.h * 0.215, box.h * 0.29 - 17) };
    },
    draw(p, s, box) {
      const c = this.wall(box), gap = small(box) ? 3 : 5.4 * wide(box), rise = (h) => ease(clamp(s.grow * 1.7 - (h - 1) / (H - 1) * 0.7, 0, 1)),
        n = Math.floor((c.X(H, 0) - c.X(1, 0)) / gap), part = (h, i, j) => wave(s.walls[i][j], h - 1), fine = small(box) ? 1 : 2;
      p.as("fret", { from: null });
      for (let i = 0; i < 3; i++) p.hairline(c.X(1, i), c.base(i), c.X(H, i), c.base(i), { k: 0.3 });
      for (const h of [1, 4, 8, 12, 16, 20, 24]) {
        p.hairline(c.X(h, 0), c.base(0), c.X(h, 2), c.base(2), { k: 0.13 });
        if (small(box) ? h === 1 || (h === 12 && box.w > 300) || h === H : clear(c, h)) {
          p.label("q" + (h === 1 ? 0 : h), c.X(h, 2), box.foot, h === H ? H + " quarters ahead" : String(h), { align: h === H ? "r" : "c" });
        }
      }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        p.as("part" + i + j, { from: "fan" + i });
        for (let q = 0; q <= n; q++) {
          const h = 1 + (H - 1) * q / n, a = (j ? part(h, i, 0) : 0) + (j === 2 ? part(h, i, 1) : 0), b = a + part(h, i, j), up = rise(h), x = c.X(h, i);
          p.mark(x, c.base(i) - a * up * c.tall, x, c.base(i) - b * up * c.tall, (small(box) ? 0.7 : 0.9) * wide(box), i ? 0.24 : 0.42, i ? 0.01 : 0.03, 0, L.TONE[TONE[j]], 0);
        }
      }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
        const pts = [];
        for (let q = fine; q <= H * fine; q++) { const h = q / fine; pts.push([c.X(h, i), c.base(i) - (part(h, i, 0) + (j ? part(h, i, 1) : 0)) * rise(h) * c.tall]); }
        p.as("edge" + i + j, { from: null }).path(pts, { tone: TONE[j], w: small(box) ? 0.8 : 1.1, k: i ? 0.42 : 0.7 });
      }
      NAMES.forEach((name, i) => p.label("n" + i, c.X(H, i), c.base(i) - c.tall - 3, i === 2 ? "in the rate" : "in " + name, { align: "r", up: true, tone: TONE[i] }));
      ["output", "price", "rate"].forEach((name, j) => {
        p.label("k" + j, box.x + (small(box) ? [0, 52, 100] : [0, 126, 240])[j] * wide(box), box.y + 6, small(box) ? name : name + " surprises", { tone: TONE[j] });
      });
      const x = c.X(s.h, 0), y0 = c.base(0), y = y0 - (s.v[0] + s.v[1]) * c.tall;
      p.as("cut", { from: null }).beam(x, y, x, y0 - c.tall, { tone: "amber", w: small(box) ? 1.8 : 2.8, k: 0.95 * clamp(s.grow * 3 - 2, 0, 1) }).beam(x, y0, x, y, { w: 0.7, k: 0.5 });
      p.me(x, y);
    },
    touch: {
      key: "q", min: 1, max: H, step: 1, after: 3600, label: "Quarters ahead", hint: "Look further ahead", text: (s) => quarters(s.h) + " ahead, " + s.p[2],
      at: (s, box) => { const c = theShares.wall(box); return [c.X(s.h, 0), c.base(0) - (s.v[0] + s.v[1]) * c.tall]; },
      near: (x, y, s, box) => { const c = theShares.wall(box); return y > c.base(0) - c.tall && y < c.base(0); },
      of: (x, y, s, box) => { const c = theShares.wall(box); return 1 + (x - c.X(1, 0)) / (c.X(H, 0) - c.X(1, 0)) * (H - 1); }
    },
  };

  const pictures = [theSeries, theSurprise, theShock, theBand, theShares];

  const FILM = { title: "Vector autoregression", poster: 2, make, pictures };
  const PURE = { T, H, SEED, MARKS, FAN, world, fit, left, next, ripple, shares, redraw, echo, known };
  if (typeof document === "undefined") { globalThis.__FilmTest = Object.assign(PURE, FILM); return; }
  L.film("var", FILM);
})();
