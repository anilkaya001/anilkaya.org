(async () => {
  "use strict";

  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  if (!L) return;
  const { clamp, mix, math, fixed, signed, pct } = L;

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const monthOf = (d) => MONTHS[Number(d.slice(5, 7)) - 1] + " " + d.slice(0, 4), dayOf = (d) => Number(d.slice(8)) + " " + monthOf(d);
  const level = (v) => pct(v, v > 0.99 ? 1 : 0), many = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  const share = (p) => { const v = 100 * p; return fixed(v, v < 0.095 ? 2 : v >= 10 || Math.abs(v - Math.round(v)) < 0.02 ? 0 : 1) + "%"; };

  function parse(text) {
    const rows = text.trim().split(/\r?\n/).map((row) => row.split(",")), head = rows.shift(), out = { date: rows.map((row) => row[0]) };
    head.slice(1).forEach((name, j) => { out[name] = Float64Array.from(rows, (row) => Number(row[j + 1])); });
    return out;
  }
  const growth = (v, k, scale) => Float64Array.from({ length: v.length - k }, (_, i) => scale * Math.log(v[i + k] / v[i]));
  function normalOut(p) {
    let lo = -9, hi = 9;
    for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; if (math.cdf(m) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function robust(cols, y) {
    const f = math.fit(cols, y), k = cols.length, n = y.length, meat = Array.from({ length: k }, () => new Float64Array(k)), se = [];
    for (let t = 0; t < n; t++) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) meat[i][j] += f.res[t] ** 2 * cols[i][t] * cols[j][t];
    for (let i = 0; i < k; i++) { let v = 0; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) v += f.inv[i][a] * meat[a][b] * f.inv[b][i]; se.push(Math.sqrt(v * n / (n - k))); }
    const m = math.mean(y);
    let total = 0;
    for (const v of y) total += (v - m) ** 2;
    return { b: f.b, se, r2: 1 - f.ssr / total, res: f.res };
  }

  const FROM = 96, AHEAD = 12;
  function macroOf(d) {
    const cpi = d.cpi_index, n = cpi.length, over = [null], swing = [0];
    for (let k = 1; k <= 12; k++) { over.push(growth(cpi, k, 1200 / k)); swing.push(math.sd(over[k])); }
    const y = over[1], m = y.length, miss = { model: [], mean: [], last: [] };
    for (let h = 0; h < AHEAD; h++) for (const k of Object.keys(miss)) miss[k].push([]);
    for (let o = FROM; o < m; o++) {
      const past = y.subarray(0, o), e = math.line(past.subarray(0, o - 1), past.subarray(1)), avg = math.mean(past);
      let f = past[o - 1];
      for (let h = 0; h < AHEAD && o + h < m; h++) { f = e.a + e.b * f; miss.model[h].push(y[o + h] - f); miss.mean[h].push(y[o + h] - avg); miss.last[h].push(y[o + h] - past[o - 1]); }
    }
    const typical = (list) => list.map((v) => Math.sqrt(math.mean(v.map((q) => q * q)))), rmse = { model: typical(miss.model), mean: typical(miss.mean), last: typical(miss.last) };
    const own = math.line(y.subarray(0, m - 1), y.subarray(1)), centre = [], sd = [];
    for (let h = 0, f = y[m - 1], v = 0; h < AHEAD; h++) { f = own.a + own.b * f; v += own.b ** (2 * h); centre.push(f); sd.push(Math.sqrt(own.s2 * v)); }
    return { date: d.date, cpi, output: d.industrial_production_index, rate: d.federal_funds_rate, n, over, swing, y, miss, rmse, own, centre, sd, most: Math.max(...miss.model.flat().map(Math.abs)) };
  }

  const LOOK = 60;
  function fxOf(d) {
    const rate = d.usd_per_eur, r = growth(rate, 1, 1), n = r.length, vol = new Map();
    for (let w = 10; w <= 120; w += 5) { const v = new Float64Array(n + 1).fill(NaN); for (let t = w; t <= n; t++) v[t] = math.sd(r.subarray(t - w, t)); vol.set(w, v); }
    const own = vol.get(LOOK), z = new Float64Array(n).fill(NaN);
    for (let t = LOOK; t < n; t++) z[t] = r[t] / own[t];
    const tested = Array.from({ length: n - LOOK }, (_, i) => i + LOOK), worst = tested.reduce((a, t) => (z[t] < z[a] ? t : a), LOOK);
    return { date: d.date, price: rate, r, n, vol, own, z, tested, worst, lo: Math.min(...rate), hi: Math.max(...rate), most: Math.max(...r.map(Math.abs)) };
  }

  const WINDOW = 36;
  function factorsOf(d) {
    const p = d.portfolio_excess, m = d.mkt_rf, n = p.length, one = new Float64Array(n).fill(1), kept = [1], market = [1];
    for (let t = 0; t < n; t++) { kept.push(kept[t] * (1 + p[t])); market.push(market[t] * (1 + m[t])); }
    const capm = robust([one, m], p), three = robust([one, m, d.smb, d.hml], p), roll = [];
    for (let t = WINDOW; t <= n; t++) { const cut = (v) => v.subarray(t - WINDOW, t); roll.push(math.fit([cut(one), cut(m), cut(d.smb), cut(d.hml)], cut(p)).b); }
    let far = 0;
    for (let t = 1; t < n; t++) if (Math.abs(m[t]) > Math.abs(m[far])) far = t;
    let apart = 0;
    for (let t = 1; t <= n; t++) if (Math.log(kept[t] / market[t]) > Math.log(kept[apart] / market[apart])) apart = t;
    return { date: d.date, p, m, n, kept, market, capm, three, roll, far, apart };
  }
  const left = (s, b) => math.sd(s.p.map((v, t) => v - b * s.m[t]));

  const across = (box, n) => (i) => box.x + i / (n - 1) * box.w;
  const place = (box, n) => (x) => clamp(Math.round((x - box.x) / box.w * (n - 1)), 0, n - 1);
  const lane = (y, h, lo, hi) => (v) => y + h - (v - lo) / (hi - lo) * h;
  function seat(line, other, X, Y, foot, want, half) {
    const step = X(1) - X(0), reach = Math.ceil(half / step), base = Y(1);
    let best = null;
    for (let i = reach + 2; i < line.length - reach - 2; i++) {
      let top = Infinity, low = -Infinity;
      for (let j = i - reach; j <= i + reach; j++) { const y = Y(line[j]); top = Math.min(top, y); low = Math.max(low, y); }
      for (const up of [true, false]) {
        const a = up ? top - 22 : low + 6, b = a + 16;
        if (b > foot) continue;
        let over = Infinity, under = Infinity;
        for (let j = i - reach - 1; j <= i + reach; j++) { const y = j < i - reach ? base : Y(other[j]); if (y < b) over = Math.min(over, a - y); if (y > a) under = Math.min(under, y - b); }
        const score = Math.min(over, under, 26) - 0.6 * Math.abs(Y(line[i]) - (up ? b : a)) - 0.03 * step * Math.abs(i - want);
        if (!best || score > best.score) best = { i, y: up ? b : a, up, score };
      }
    }
    return best;
  }
  function lanes(box) { const each = box.h / 3, room = box.phone ? 20 : 26; return { top: (j) => box.y + j * each, Y: (j, v) => lane(box.y + j * each + room, each - room - (j < 2 ? 14 : 4), Math.min(...v), Math.max(...v)) }; }
  function years(p, box, date, X, every, of = (i) => i) {
    date.forEach((d, i) => {
      if (i && date[i - 1].slice(0, 4) === d.slice(0, 4)) return;
      const y = Number(d.slice(0, 4));
      if ((y - Number(date[0].slice(0, 4))) % (box.w < 560 ? every[1] : every[0])) return;
      p.label("y" + y, X(of(i)), box.foot, String(y), { align: i ? "c" : "l", quiet: true });
    });
  }
  function tag(p, name, X, Y, v, i, text, o = {}) {
    const from = Math.max(0, i - 9), edge = X(i) > (X(0) + X(v.length - 1)) / 2;
    let sum = 0;
    for (let j = from; j <= i; j++) sum += v[j];
    const under = edge ? sum / (i - from + 1) > v[i] + 1e-12 : v[Math.min(v.length - 1, i + 9)] > v[i];
    p.label(name, X(i) + (edge ? -8 : 8), Y(v[i]) + (under ? 16 : -16), text, { align: edge ? "r" : "l", up: !under, hot: true, ...o });
  }
  function grasp(p, box, x0, x1, y, text) {
    p.as("grasp", { from: null }).beam(x0, y, x1, y, { w: 1, k: 0.75 }).beam(x0, y - 6, x0, y + 6, { w: 1, k: 0.75 }).beam(x1, y - 6, x1, y + 6, { w: 1, k: 0.75 });
    p.label("grasp", x0 - 14, y, text, { align: "r", mid: true, hot: true });
  }

  const macro = {
    title: "Macro forecasting desk", poster: "growth",
    pictures: [
      {
        id: "three", kind: "Consumer prices", enter: 900, hold: 8200, after: 900,
        drive: { t: [[500, 0], [5200, 179, "line"]] },
        at(s) { s.i = clamp(Math.round(s.t), 0, s.n - 1); },
        figure: (s) => fixed(s.cpi[s.i], 1),
        say: (s) => `Consumer prices in ${monthOf(s.date[s.i])}. Output ${fixed(s.output[s.i], 1)}, policy rate ${fixed(s.rate[s.i], 2)}%.`,
        note: "Three monthly series on one clock: two indexes and one rate.",
        draw(p, s, box) {
          const X = across(box, s.n), rows = lanes(box), seen = s.held ? s.n - 1 : s.t;
          [["cpi", s.cpi, "consumer prices, index"], ["out", s.output, "industrial output, index"], ["rate", s.rate, "policy rate, percent"]].forEach(([name, v, word], j) => {
            const Y = rows.Y(j, v);
            p.as(name, { from: null }).path(Array.from(v, (q, i) => [X(i), Y(q)]), { upto: seen / (s.n - 1), w: j ? 0.9 : 1.2, k: j ? 0.62 : 0.86, glow: j ? 0.1 : 0.2 });
            if (j) p.as("read" + j, { from: null }).point(X(s.i), Y(v[s.i]), { r: 3, k: 0.95 });
            else p.me(X(s.i), Y(v[s.i]));
            p.label(name, box.x, rows.top(j) - 4, word, { quiet: true });
            tag(p, name + "v", X, Y, v, s.i, fixed(v[s.i], j === 2 ? 2 : 1));
          });
          p.as("now", { from: null }).hairline(X(s.i), box.y, X(s.i), box.y + box.h, { k: 0.08 });
          years(p, box, s.date, X, [2, 5]);
        },
        touch: { key: "t", min: 0, max: 179, step: 1, after: 5600, label: "Month", hint: "Take any month", at: (s, box) => [across(box, s.n)(s.i), lanes(box).Y(0, s.cpi)(s.cpi[s.i])], of: (x, y, s, box) => place(box, s.n)(x), near: () => true, text: (s) => `${monthOf(s.date[s.i])}, prices ${fixed(s.cpi[s.i], 1)}` },
      },
      {
        id: "growth", kind: "Swing of inflation, points", enter: 1200, hold: 8600, after: 900,
        drive: { k: [[1100, 1], [2600, 1], [5200, 12]] },
        at(s) { s.span = clamp(Math.round(s.k), 1, 12); s.v = s.over[s.span]; },
        figure: (s) => fixed(s.swing[s.span], 2),
        say: (s) => (s.span === 1 ? "Points of swing, month on month. Most of it is noise." : `Points of swing, once growth is taken over ${s.span} months.`),
        note: "Growth of consumer prices, written at a yearly rate.",
        draw(p, s, box) {
          const X = across(box, s.n), Y = lane(box.y, box.h * 0.84, -0.6, 5.8), zero = Y(0), o = { w: Math.min(2, box.w / s.n * 0.26), k: 0.4, glow: 0 };
          p.as("zero", { from: null }).hairline(box.x, zero, box.x + box.w, zero, { k: 0.14 });
          for (const g of [2, 4]) { p.hairline(box.x, Y(g), box.x + box.w, Y(g), { k: 0.04 }); p.label("g" + g, box.x, Y(g) - 3, g + "%", { up: true, quiet: true }); }
          p.as("month", { from: "cpi", lag: 0.6, by: "x" });
          for (let i = 1; i < s.n; i++) { const j = i - s.span, v = j >= 0 ? s.v[j] : 0; o.k = j >= 0 ? 0.14 + 0.07 * Math.abs(v) : 0; p.beam(X(i), zero, X(i), Y(v), o); }
          p.as("tips", { from: "out", lag: 0.6, by: "x" });
          for (let i = 1; i < s.n; i++) { const j = i - s.span; p.point(X(i), Y(j >= 0 ? s.v[j] : 0), { r: 1.7, k: j >= 0 ? 0.78 : 0, glow: 0.12 }); }
          grasp(p, box, X(s.n - 1 - s.span), X(s.n - 1), box.y + box.h * 0.94, many(s.span, "month"));
          p.me(X(s.n - 1), Y(s.v[s.v.length - 1]));
          years(p, box, s.date, X, [2, 5]);
        },
        touch: { key: "k", min: 1, max: 12, step: 1, after: 5400, label: "Months of growth", hint: "Widen the window", at: (s, box) => [across(box, s.n)(s.n - 1 - s.span), box.y + box.h * 0.94], of: (x, y, s, box) => s.n - 1 - place(box, s.n)(x), text: (s) => `${many(s.span, "month")}, swing ${fixed(s.swing[s.span], 2)} points` },
      },
      {
        id: "race", kind: (s) => "Typical miss, " + many(s.m, "month") + " ahead", enter: 1500, hold: 9000, after: 1500,
        drive: { h: [[1800, 12], [5200, 1]] },
        at(s) { s.m = clamp(Math.round(s.h), 1, AHEAD); },
        figure: (s) => ({ text: fixed(s.rmse.model[s.m - 1], 2), tone: "ice" }),
        say: (s) => `The model's typical miss. The average misses by ${fixed(s.rmse.mean[s.m - 1], 2)}, last month by ${fixed(s.rmse.last[s.m - 1], 2)}.`,
        note: "Each light is one miss. Every forecast saw only its own past.",
        draw(p, s, box) {
          const w = box.w / AHEAD, X = (h) => box.x + (h + 0.5) * w, top = s.most * 1.04, Y = lane(box.y, box.h, 0, top), cells = 26, r = Math.min(2.6, w * 0.045, box.h / cells * 0.3);
          p.as("zero", { from: null }).hairline(box.x, box.y + box.h + 1, box.x + box.w, box.y + box.h + 1, { k: 0.14 });
          p.as("month", { lag: 0.9 });
          for (let h = 0; h < AHEAD; h++) {
            const list = s.miss.model[h], near = h + 1 === s.m, size = list.map(Math.abs), stack = math.pile(size, 0, top, cells);
            for (let i = 0; i < list.length; i++) { const wide = Math.min(r * 2.7, w * 0.86 / stack.full[stack.col[i]]); p.point(X(h) + (stack.row[i] - (stack.full[stack.col[i]] - 1) / 2) * wide, Y((stack.col[i] + 0.5) / cells * top), { r, k: near ? 0.62 : 0.26, glow: near ? 0.08 : 0.01 }); }
          }
          const tick = (name, v, tone, k, wide) => { p.as(name, { from: null }); for (let h = 0; h < AHEAD; h++) p.beam(X(h) - w * wide, Y(v[h]), X(h) + w * wide, Y(v[h]), { w: h + 1 === s.m ? 1.4 : 0.9, k: h + 1 === s.m ? Math.min(1, k + 0.25) : k, tone }); };
          tick("last", s.rmse.last, "amber", 0.5, 0.42); tick("mean", s.rmse.mean, "flat", 0.6, 0.42); tick("model", s.rmse.model, "ice", 0.72, 0.42);
          p.label("lm", box.x, box.y - 6, "the model", { tone: "ice" });
          p.label("la", box.x + (box.phone ? 74 : 92), box.y - 6, "last month, again", { tone: "amber" });
          p.me(X(s.m - 1), Y(s.rmse.model[s.m - 1]));
          for (let h = 0; h < AHEAD; h++) if (box.w > 560 || h % 3 === 0 || h === AHEAD - 1) p.label("h" + h, X(h), box.foot, h ? String(h + 1) : box.w > 560 ? "1 month" : "1", { align: "c", quiet: h + 1 !== s.m, hot: h + 1 === s.m });
        },
        touch: { key: "h", min: 1, max: AHEAD, step: 1, after: 5400, label: "Months ahead", hint: "Look further ahead", at: (s, box) => [box.x + (s.m - 0.5) * box.w / AHEAD, lane(box.y, box.h, 0, s.most * 1.04)(s.rmse.model[s.m - 1])], of: (x, y, s, box) => Math.floor((x - box.x) / box.w * AHEAD) + 1, near: () => true, text: (s) => `${many(s.m, "month")} ahead, the model misses by ${fixed(s.rmse.model[s.m - 1], 2)}` },
      },
      {
        id: "fan", kind: "Inflation, twelve months on", enter: 1500, hold: 9000, after: 1500,
        drive: { open: [[1500, 0], [4200, 1]], sure: [[0, 0.95]] },
        at(s) { s.c = normalOut(0.5 + s.sure / 2); s.floor = s.centre[AHEAD - 1] - s.c * s.sd[AHEAD - 1]; s.roof = s.centre[AHEAD - 1] + s.c * s.sd[AHEAD - 1]; },
        figure: (s) => ({ text: fixed(s.floor, 1) + " to " + fixed(s.roof, 1) + "%", tone: "ice" }),
        say: (s) => `One month's inflation at a yearly rate, a year from now. With ${level(s.sure)} probability, if the model holds.`,
        note: (s) => `One month remembers ${fixed(s.own.b, 2)} of the last, so the centre is soon the average.`,
        draw(p, s, box) {
          const back = 48, m = s.y.length, X = (i) => box.x + (i + back) / (back + AHEAD) * box.w, Y = lane(box.y, box.h, -1.6, 6), end = s.open * AHEAD;
          p.as("zero", { from: null }).hairline(box.x, Y(0), box.x + box.w, Y(0), { k: 0.12 });
          for (const g of [2, 4]) { p.hairline(box.x, Y(g), box.x + box.w, Y(g), { k: 0.04 }); p.label("g" + g, box.x, Y(g) - 3, g + "%", { up: true, quiet: true }); }
          p.as("month", { lag: 0.5 }).path(Array.from({ length: back + 1 }, (_, i) => [X(i - back), Y(s.y[m - 1 - back + i])]), { w: 1.1, k: 0.8, glow: 0.28 });
          const at = (list, h) => (h <= 0 ? s.y[m - 1] : mix(h < 1 ? s.y[m - 1] : list[Math.floor(h) - 1], list[Math.min(AHEAD, Math.floor(h) + 1) - 1], h - Math.floor(h))), wide = (h) => (h <= 0 ? 0 : mix(h < 1 ? 0 : s.sd[Math.floor(h) - 1], s.sd[Math.min(AHEAD, Math.floor(h) + 1) - 1], h - Math.floor(h)));
          const steps = Math.round((X(AHEAD) - X(0)) / 3.4);
          for (const [j, q] of [0.5, 0.8, s.sure].entries()) {
            const c = normalOut(0.5 + q / 2);
            p.as("veil" + j, { from: null });
            for (let i = 0; i <= steps; i++) { const h = i / steps * end, x = X(h), f = at(s.centre, h), w = c * wide(h); p.mark(x, Y(f + w), x, Y(f - w), 0.7, 0.085, 0.02, 0, 1, 0); }
          }
          const edge = (g) => Array.from({ length: 25 }, (_, i) => { const h = i / 24 * end; return [X(h), Y(at(s.centre, h) + g * s.c * wide(h))]; });
          p.as("roof", { from: null }).path(edge(1), { tone: "ice", w: 1, k: 0.72 }).path(edge(-1), { tone: "ice", w: 1, k: 0.72 });
          p.as("centre", { from: null }).path(edge(0), { tone: "ice", w: 1.2, k: 0.9 });
          p.me(X(0), Y(s.y[m - 1]));
          if (s.open > 0.98) { p.label("roof", X(AHEAD), Y(s.roof) - 12, fixed(s.roof, 1) + "%", { align: "r", up: true, tone: "ice", hot: true }); p.label("floor", X(AHEAD), Y(s.floor) + 10, fixed(s.floor, 1) + "%", { align: "r", tone: "ice", hot: true }); }
          for (const i of box.w > 560 ? [-48, -36, -24, -12] : [-48, -24]) p.label("y" + i, X(i), box.foot, monthOf(s.date[s.n - 1 + i]).replace(/^(\w{3})\w*/, "$1"), { align: i === -48 ? "l" : "c", quiet: true });
          p.label("last", X(0), box.foot, box.w > 560 ? "last month known" : "now", { align: "c" });
        },
        touch: { key: "sure", min: 0.5, max: 0.99, step: 0.01, back: true, after: 4600, label: "Probability of the band", hint: "Ask for more certainty", at: (s, box) => { const Y = lane(box.y, box.h, -1.6, 6); return [box.x + box.w, clamp(Y(s.roof), box.y, box.y + box.h)]; }, of: (x, y, s, box) => { const v = (box.y + box.h - y) / box.h * 7.6 - 1.6; return 2 * math.cdf(Math.max(0.1, (v - s.centre[AHEAD - 1]) / s.sd[AHEAD - 1])) - 1; }, text: (s) => `${level(s.sure)}, ${fixed(s.floor, 1)} to ${fixed(s.roof, 1)} percent` },
      },
    ],
  };

  const needle = (box) => ({ mid: box.y + box.h * 0.44, reach: box.h * 0.44 });
  function needles(p, s, box, from, dim) {
    const { mid, reach } = needle(box), X = across(box, s.n + 1), u = reach / s.most, o = { w: Math.min(1.6, box.w / s.n * 0.32), k: 0, glow: 0.01, tone: "white" };
    p.as("axis", { from: null }).hairline(box.x, mid, box.x + box.w, mid, { k: 0.12 });
    p.as("day", from);
    for (let i = 0; i < s.n; i++) { dim(i, o); p.beam(X(i + 1), mid, X(i + 1), mid - s.r[i] * u, o); }
    return { X, mid, u };
  }
  const fx = {
    title: "FX volatility and risk", poster: "line",
    pictures: [
      {
        id: "level", kind: "One day's return", enter: 900, hold: 8400, after: 900,
        drive: { t: [[500, 0], [5400, 599, "line"]] },
        at(s) { s.i = clamp(Math.round(s.t), 0, s.n); s.now = s.i ? s.r[s.i - 1] : 0; },
        figure: (s) => (s.i ? signed(100 * s.now, 2) + "%" : "\u2014"),
        say: (s) => `${dayOf(s.date[s.i])}. One euro costs ${fixed(s.price[s.i], 4)} dollars.`,
        note: "Below, each day's return: the change in the log of the price.",
        draw(p, s, box) {
          const X = across(box, s.n + 1), Y = lane(box.y, box.h * 0.58, s.lo, s.hi), mid = box.y + box.h * 0.83, u = box.h * 0.17 / s.most, seen = s.held ? s.n : s.t, o = { w: Math.min(1.4, box.w / s.n * 0.32), k: 0, glow: 0.01 };
          p.as("axis", { from: null }).hairline(box.x, mid, box.x + box.w, mid, { k: 0.1 });
          p.as("price", { from: null }).path(Array.from(s.price, (v, i) => [X(i), Y(v)]), { upto: seen / s.n, w: 1.1, k: 0.82, glow: 0.05 });
          p.as("day", { from: null });
          for (let i = 0; i < s.n; i++) { o.k = i < seen ? (i + 1 === s.i ? 1 : 0.2 + 0.4 * Math.abs(s.r[i]) / s.most) : 0; o.glow = i < seen ? 0.01 : 0; p.beam(X(i + 1), mid, X(i + 1), mid - s.r[i] * u, o); }
          p.as("now", { from: null }).hairline(X(s.i), box.y, X(s.i), box.y + box.h, { k: 0.08 });
          p.me(X(s.i), Y(s.price[s.i]));
          tag(p, "price", X, Y, s.price, s.i, fixed(s.price[s.i], 4));
          p.label("words", box.x, box.y - 4, "dollars for a euro", { quiet: true });
          p.label("ret", box.x, mid - box.h * 0.17, "daily return", { quiet: true });
          years(p, box, s.date, X, [1, 1]);
        },
        touch: { key: "t", min: 0, max: 599, step: 1, after: 5800, label: "Day", hint: "Take any day", at: (s, box) => [across(box, s.n + 1)(s.i), lane(box.y, box.h * 0.58, s.lo, s.hi)(s.price[s.i])], of: (x, y, s, box) => place(box, s.n + 1)(x), near: () => true, text: (s) => `${dayOf(s.date[s.i])}, ${fixed(s.price[s.i], 4)} dollars, ${signed(100 * s.now, 2)} percent` },
      },
      {
        id: "band", kind: "Volatility now, a year", enter: 1300, hold: 8800, after: 900,
        drive: { w: [[1200, 10], [2400, 10], [5000, LOOK]] },
        at(s) { s.days = clamp(Math.round(s.w / 5) * 5, 10, 120); s.v = s.vol.get(s.days); const known = Array.from(s.v).filter(Number.isFinite), year = Math.sqrt(252); s.now = s.v[s.n] * year; s.calm = Math.min(...known) * year; s.wild = Math.max(...known) * year; },
        figure: (s) => ({ text: pct(s.now, 1), tone: "ice" }),
        say: (s) => `A year's volatility, over ${s.days} days. It ran from ${pct(s.calm, 1)} to ${pct(s.wild, 1)}.`,
        note: "The band is one standard deviation of the days before, never the day itself.",
        draw(p, s, box) {
          const { X, mid, u } = needles(p, s, box, { lag: 0.5, by: "x" }, (i, o) => { o.k = 0.24 + 0.36 * Math.abs(s.r[i]) / s.most; });
          for (const [name, g] of [["roof", -1], ["floor", 1]]) p.as(name, { from: name === "roof" ? "price" : null }).path(Array.from(s.v, (v, t) => [X(t), mid + g * v * u]), { tone: "ice", w: 1.2, k: 0.82, glow: 0.09 });
          p.as("veil", { from: null });
          for (let t = 0; t <= s.n; t += box.phone ? 5 : 3) { const v = s.v[t], ok = Number.isFinite(v); p.mark(X(t), mid - (ok ? v : 0) * u, X(t), mid + (ok ? v : 0) * u, 0.7, ok ? 0.075 : 0, 0.01, 0, 1, 0); }
          grasp(p, box, X(s.n - s.days), X(s.n), box.y + box.h * 0.95, s.days + " days");
          p.me(X(s.n), mid - s.v[s.n] * u);
          years(p, box, s.date, X, [1, 1]);
        },
        touch: { key: "w", min: 10, max: 120, step: 5, after: 5200, label: "Days in the window", hint: "Widen the window", at: (s, box) => [across(box, s.n + 1)(s.n - s.days), box.y + box.h * 0.95], of: (x, y, s, box) => s.n - place(box, s.n + 1)(x), text: (s) => `${s.days} days, volatility ${pct(s.now, 1)} a year` },
      },
      {
        id: "line", kind: "Days below the line", enter: 900, hold: 8800, after: 900,
        drive: { c: [[1000, 0.7], [5000, 2.326]] },
        at(s) { s.p = math.cdf(-s.c); s.hits = s.tested.filter((t) => s.z[t] < -s.c).length; s.due = s.p * s.tested.length; },
        figure: (s) => ({ text: `${s.hits} of ${s.tested.length}`, tone: "amber" }),
        say: (s) => `Days fell below the ${share(s.p)} line, which expects ${fixed(s.due, 1)}.`,
        note: (s) => `The line: ${fixed(s.c, 2)} times the spread of the sixty days before.`,
        draw(p, s, box) {
          const { X, mid, u } = needles(p, s, box, undefined, (i, o) => { const hit = s.z[i] < -s.c; o.tone = hit ? "amber" : "white"; o.k = hit ? 0.92 : i < LOOK ? 0.1 : 0.2; o.glow = hit ? 0.5 : 0.01; });
          p.as("floor").path(Array.from(s.own, (v, t) => [X(t), mid + s.c * v * u]), { tone: "ice", w: 1.3, k: 0.86, glow: 0.12 });
          p.label("sixty", box.x, box.y - 4, box.w > 560 ? "the first sixty days only teach the line" : "sixty days teach the line", { quiet: true });
          p.me(X(s.worst + 1), mid - s.r[s.worst] * u);
          p.label("worst", X(s.worst + 1), mid - s.r[s.worst] * u + 14, signed(100 * s.r[s.worst], 2) + "%", { align: "c", hot: true });
          years(p, box, s.date, X, [1, 1]);
        },
        touch: { key: "c", min: 0.5, max: 3.4, step: 0.1, after: 5200, label: "Height of the line", hint: "Take the line and lower it", at: (s, box) => { const { mid, reach } = needle(box); return [box.x + box.w, mid + s.c * s.own[s.n] * reach / s.most]; }, of: (x, y, s, box) => { const { mid, reach } = needle(box); return (y - mid) / reach * s.most / s.own[s.n]; }, text: (s) => `${share(s.p)} line, ${many(s.hits, "day")} below, ${fixed(s.due, 1)} expected` },
      },
      {
        id: "tail", kind: "Average loss beyond the line", enter: 1500, hold: 9000, after: 1500,
        drive: { c: [[0, 2.326]], open: [[1700, 0], [3600, 1]] },
        at(s) { s.p = math.cdf(-s.c); const beyond = s.tested.filter((t) => s.z[t] < -s.c); s.hits = beyond.length; s.es = beyond.length ? math.mean(beyond.map((t) => s.r[t])) : NaN; s.depth = beyond.length ? math.mean(beyond.map((t) => s.z[t])) : NaN; },
        figure: (s) => ({ text: s.hits ? pct(-s.es, 2) : "none", tone: s.hits ? "amber" : "" }),
        say: (s) => (s.hits ? `Average loss on the ${s.hits === 1 ? "one day" : s.hits + " days"} past the ${share(s.p)} line.` : "No day of the sample went past this line."),
        note: "Each light is one day, measured in the volatility before it.",
        draw(p, s, box) {
          const lo = -4.2, hi = 4.2, cols = Math.round(clamp(box.w / 15, 26, 64)), w = box.w / cols, zs = s.tested.map((t) => s.z[t]), heap = math.pile(zs, lo, hi, cols), X = (v) => box.x + (v - lo) / (hi - lo) * box.w, dy = Math.min(w * 0.92, box.h * 0.92 / heap.most), base = box.y + box.h, r = Math.min(w, dy) * 0.31;
          p.as("axis", { from: null }).hairline(box.x, base + 1, box.x + box.w, base + 1, { k: 0.14 });
          p.as("day", { lag: 0.9, curl: 0.12 });
          for (let i = 0; i < s.n; i++) {
            if (i < LOOK) { p.point(X(0), base, { r, k: 0 }); continue; }
            const j = i - LOOK, hit = s.z[i] < -s.c;
            p.point(X(lo + (heap.col[j] + 0.5) / cols * (hi - lo)), base - (heap.row[j] + 0.5) * dy, { r, k: i === s.worst ? 0 : hit ? 0.95 : 0.46, glow: hit ? 0.5 : 0.01, tone: hit ? "amber" : "white" });
          }
          const law = Array.from({ length: 141 }, (_, i) => { const v = lo + (hi - lo) * i / 140; return [X(v), base - math.pdf(v) * s.tested.length * (hi - lo) / cols * dy]; });
          p.as("floor").path(law, { upto: s.open, tone: "ice", w: 1.2, k: 0.7 });
          p.as("cut", { from: null }).beam(X(-s.c), base, X(-s.c), base - box.h * 0.5, { w: 1.1, k: 0.85, tone: "ice" });
          p.label("cut", X(-s.c) - 10, base - box.h * 0.5, fixed(s.c, 2).replace(/^/, "\u2212"), { align: "r", hot: true, tone: "ice" });
          if (s.hits) { p.as("mean", { from: null }).dash(X(s.depth), base + 1, X(s.depth), base - box.h * 0.2, { tone: "amber", k: 0.7 }); p.label("mean", X(s.depth), base - box.h * 0.2 - 6, "average " + signed(100 * s.es, 2) + "%", { align: "c", up: true, tone: "amber" }); }
          const k = s.worst - LOOK;
          p.me(X(lo + (heap.col[k] + 0.5) / cols * (hi - lo)), base - (heap.row[k] + 0.5) * dy);
          for (const v of [-4, -2, 0, 2, 4]) p.label("z" + v, X(v), box.foot, v ? signed(v, 0) : box.w > 560 ? "daily returns, in standard deviations" : "0", { align: "c", quiet: true });
        },
        touch: { key: "c", min: 0.5, max: 3.4, step: 0.1, after: 3800, label: "Place of the line", hint: "Move the line into the tail", at: (s, box) => [box.x + (4.2 - s.c) / 8.4 * box.w, box.y + box.h * 0.5], of: (x, y, s, box) => 4.2 - (x - box.x) / box.w * 8.4, text: (s) => `line at ${fixed(s.c, 1)}, ${many(s.hits, "day")} beyond` + (s.hits ? `, average loss ${pct(-s.es, 2)}` : "") },
      },
    ],
  };

  const hedge = (box) => ({ X: (v) => box.x + (v + 0.152) / 0.304 * box.w, Y: lane(box.y, box.h, -0.165, 0.165) });
  const ROWS = ["market", "size", "value", "alpha, % a month"];
  const factors = {
    title: "Factor pricing lab", poster: "three",
    pictures: [
      {
        id: "dollar", kind: "One dollar, above cash", enter: 900, hold: 8400, after: 900,
        drive: { t: [[500, 0], [5400, 240, "line"]] },
        at(s) { s.i = clamp(Math.round(s.t), 0, s.n); s.when = s.i ? monthOf(s.date[s.i - 1]) : "The start"; },
        figure: (s) => "$" + fixed(s.kept[s.i], 2),
        say: (s) => `${s.when}. The same dollar in the market is $${fixed(s.market[s.i], 2)}.`,
        note: "Returns above the risk-free rate, reinvested every month.",
        draw(p, s, box) {
          const X = across(box, s.n + 1), hi = Math.max(...s.kept, ...s.market), lo = Math.min(...s.kept, ...s.market), U = lane(box.y, box.h, Math.log(lo), Math.log(hi)), Y = (v) => U(Math.log(v)), seen = s.held ? s.n : s.t;
          p.as("one", { from: null }).dash(box.x, Y(1), box.x + box.w, Y(1), { k: 0.24 });
          for (const g of [0.5, 2, 3]) if (g > lo && g < hi) { p.as("grid", { from: null }).hairline(box.x, Y(g), box.x + box.w, Y(g), { k: 0.04 }); p.label("g" + g, box.x, Y(g) - 3, "$" + g, { up: true, quiet: true }); }
          p.as("market", { from: null }).path(s.market.map((v, i) => [X(i), Y(v)]), { upto: seen / s.n, tone: "flat", w: 1, k: 0.6, glow: 0 });
          p.as("kept", { from: null }).path(s.kept.map((v, i) => [X(i), Y(v)]), { upto: seen / s.n, w: 1.3, k: 0.88, glow: 0.12 });
          p.as("now", { from: null }).beam(X(s.i), Y(s.kept[s.i]), X(s.i), Y(s.market[s.i]), { w: 0.7, k: 0.4 });
          p.me(X(s.i), Y(s.kept[s.i]));
          const size = [box.x, box.y, box.w, box.h].map(Math.round).join(" "), foot = box.y + box.h;
          if (!s.seats || s.seats.size !== size) s.seats = { size, kept: seat(s.kept, s.market, X, Y, foot, s.apart, 28), market: seat(s.market, s.kept, X, Y, foot, s.apart, 24) };
          for (const [key, word] of [["kept", "portfolio"], ["market", "market"]]) { const at = s.seats[key]; if (at && seen >= Math.min(s.n, at.i + 12)) p.label(key, X(at.i), at.y, word, { align: "c", up: at.up, hot: key === "kept" }); }
          years(p, box, s.date, X, [4, 5]);
        },
        touch: { key: "t", min: 0, max: 240, step: 1, after: 5800, label: "Month", hint: "Take any month", at: (s, box) => { const all = [...s.kept, ...s.market]; return [across(box, s.n + 1)(s.i), lane(box.y, box.h, Math.log(Math.min(...all)), Math.log(Math.max(...all)))(Math.log(s.kept[s.i]))]; }, of: (x, y, s, box) => place(box, s.n + 1)(x), near: () => true, text: (s) => `${s.when}, ${fixed(s.kept[s.i], 2)} dollars` },
      },
      {
        id: "hedge", kind: "What still moves, a month", enter: 1300, hold: 9000, after: 900,
        drive: { b: [[1400, 0], [5200, 1.0577]] },
        at(s) { s.rest = left(s, s.b); s.best = Math.abs(s.b - s.capm.b[1]) < 0.006; },
        figure: (s) => ({ text: pct(s.rest, 2), tone: s.best ? "" : "amber" }),
        say: (s) => (s.b < 0.005 ? "A month still moves. Nothing is hedged yet." : s.best ? `A month still moves. Sell ${fixed(s.b, 2)} of the market: nothing calmer is left.` : `A month still moves, with ${fixed(s.b, 2)} of the market sold.`),
        note: (s) => `That hedge is beta: ${fixed(s.capm.b[1], 2)}. It takes away ${pct(s.capm.r2, 0)} of the variance.`,
        draw(p, s, box) {
          const { X, Y } = hedge(box), [a, beta] = s.capm.b, slope = beta - s.b, o = { r: box.phone ? 2.1 : 2.9, k: 0.5, glow: 0.01 };
          p.as("axis", { from: null }).hairline(box.x, Y(0), box.x + box.w, Y(0), { k: 0.1 }).hairline(X(0), box.y, X(0), box.y + box.h, { k: 0.06 });
          p.as("month", { from: "kept", lag: 0.7, curl: 0.15 });
          for (let t = 0; t < s.n; t++) { o.k = t === s.far ? 0 : 0.5; p.point(X(s.m[t]), Y(s.p[t] - s.b * s.m[t]), o); }
          p.as("line", { from: "market" }).beam(X(-0.13), Y(a - 0.13 * slope), X(0.13), Y(a + 0.13 * slope), { tone: "ice", w: 1.5, k: 0.92 });
          for (const g of [-1, 1]) p.as("rest" + g, { from: null }).dash(box.x, Y(g * s.rest), box.x + box.w, Y(g * s.rest), { k: 0.4, tone: s.best ? "flat" : "amber" });
          p.me(X(s.m[s.far]), Y(s.p[s.far] - s.b * s.m[s.far]));
          p.label("y", X(0) + 10, box.y - 4, "portfolio less the hedge", { quiet: true });
          for (const v of box.w > 560 ? [-0.1, -0.05, 0, 0.05, 0.1] : [-0.1, 0, 0.1]) p.label("t" + v, X(v), box.foot, v ? signed(100 * v, 0) + "%" : box.w > 560 ? "the market's month" : "market", { align: "c", quiet: true });
        },
        touch: { key: "b", min: 0, max: 2, step: 0.05, back: true, after: 5400, label: "Market sold for each dollar", hint: "Turn the line flat", at: (s, box) => { const { X, Y } = hedge(box); return [X(0.115), Y(s.capm.b[0] + 0.115 * (s.capm.b[1] - s.b))]; }, of: (x, y, s, box) => s.capm.b[1] - ((box.y + box.h - y) / box.h * 0.33 - 0.165 - s.capm.b[0]) / 0.115, text: (s) => `${fixed(s.b, 2)} sold, ${pct(s.rest, 2)} a month left` },
      },
      {
        id: "three", kind: (s) => "Clear of zero, at " + level(s.sure), enter: 1500, hold: 9200, after: 1500,
        drive: { sure: [[0, 0.95]], open: [[1700, 0], [3600, 1]] },
        at(s) { s.c = normalOut(0.5 + s.sure / 2); const { b, se } = s.three; s.at4 = [[b[1], se[1]], [b[2], se[2]], [b[3], se[3]], [100 * b[0], 100 * se[0]]]; s.clear = s.at4.map(([v, e]) => Math.abs(v) > s.c * e); s.count = s.clear.filter(Boolean).length; },
        figure: (s) => s.count + " of 4",
        say: (s) => { const names = ["market", "size", "value", "alpha"].filter((_, i) => s.clear[i]); return names.length ? `${names.length === 1 ? "Only the " + names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1]} stand${names.length === 1 ? "s" : ""} clear of zero.`.replace(/^./, (c) => c.toUpperCase()) : "Nothing stands clear of zero."; },
        note: (s) => `Three factors explain ${pct(s.three.r2, 0)} of the monthly moves, the market alone ${pct(s.capm.r2, 0)}.`,
        draw(p, s, box) {
          const lo = -0.62, hi = 1.32, X = (v) => box.x + (v - lo) / (hi - lo) * box.w, pitch = box.h / 4, all = 60, zero = X(0);
          p.as("line", { from: null }).dash(zero, box.y - 6, zero, box.y + box.h - pitch * 0.2 + 6, { k: 0.5 });
          p.as("month", { lag: 0.8, curl: 0.12 });
          s.at4.forEach(([v, e], j) => {
            const base = box.y + (j + 1) * pitch - pitch * 0.2, cell = Math.max(3, Math.min(14, ...s.at4.map(([, d]) => Math.sqrt(pitch * 0.7 * 2.5 * d / (hi - lo) * box.w / all)))), bins = new Map(), sign = v > 0 ? 1 : -1;
            for (let i = 0; i < all; i++) {
              const q = v + e * normalOut((i + 0.5) / all), c = Math.round((X(q) - X(v)) / cell), up = bins.get(c) || 0, wrong = q * sign < 0;
              bins.set(c, up + 1);
              p.point(X(v) + c * cell, base - (up + 0.8) * cell, { r: cell * 0.33, k: wrong ? 0.9 : 0.5, glow: wrong ? 0.35 : 0.01, tone: wrong ? "amber" : "ice" });
            }
          });
          s.at4.forEach(([v, e], j) => {
            const y = box.y + (j + 1) * pitch - pitch * 0.2, half = s.c * e * s.open, tone = s.clear[j] ? "ice" : "amber";
            p.as("bar" + j, { from: null }).beam(X(v - half), y, X(v + half), y, { w: 1.3, k: 0.9, tone });
            for (const g of [-1, 1]) p.beam(X(v + g * half), y - 5, X(v + g * half), y + 5, { w: 1, k: 0.8, tone });
            p.label("n" + j, box.x, y - 9, ROWS[j], { up: true, hot: true });
            p.label("v" + j, X(v), y + 9, signed(v, 2), { align: "c", hot: true, tone });
            if (j) p.as("dot" + j, { from: null }).point(X(v), y, { r: 3, k: 0.95, tone });
          });
          p.me(X(s.at4[0][0]), box.y + pitch * 0.8);
          p.label("zero", zero, box.foot, "zero", { align: "c", quiet: true });
        },
        touch: { key: "sure", min: 0.5, max: 0.999, step: 0.01, back: true, after: 4200, label: "Confidence level", hint: "Ask for more certainty", at: (s, box) => [box.x + clamp((s.at4[3][0] + s.c * s.at4[3][1] + 0.62) / 1.94, 0, 1) * box.w, box.y + 3.8 * box.h / 4], of: (x, y, s, box) => 2 * math.cdf(Math.max(0.05, ((x - box.x) / box.w * 1.94 - 0.62 - s.at4[3][0]) / s.at4[3][1])) - 1, text: (s) => `${level(s.sure)} confidence, ${s.count} of 4 clear of zero` },
      },
      {
        id: "roll", kind: "Market exposure, 36 months", enter: 1500, hold: 9000, after: 900,
        drive: { t: [[1500, 36], [5600, 240, "line"]] },
        at(s) { s.i = clamp(Math.round(s.t), WINDOW, s.n); s.now = s.roll[s.i - WINDOW]; },
        figure: (s) => fixed(s.now[1], 2),
        say: (s) => `Market exposure to ${monthOf(s.date[s.i - 1])}. Size ${signed(s.now[2], 2)}, value ${signed(s.now[3], 2)}.`,
        note: "Each point is one regression on the thirty-six months before it.",
        draw(p, s, box) {
          const X = across(box, s.n + 1), Y = lane(box.y, box.h * 0.86, -0.45, 1.36), seen = s.held ? s.n : s.t;
          p.as("line", { from: null }).dash(box.x, Y(0), box.x + box.w, Y(0), { k: 0.4 });
          if (box.h > 380) p.label("zero", box.x, Y(0) - 5, "zero", { up: true, quiet: true });
          [["market", 1, 0.9], ["size", 2, 0.66], ["value", 3, 0.66]].forEach(([name, j, k]) => {
            p.as("all" + j, { from: null }).hairline(box.x, Y(s.three.b[j]), box.x + box.w, Y(s.three.b[j]), { k: 0.06 });
            p.as(j === 1 ? "month" : name, j === 1 ? { lag: 0.6 } : { from: "month", lag: 0.6 }).path(s.roll.map((b, i) => [X(i + WINDOW), Y(b[j])]), { upto: (seen - WINDOW) / (s.n - WINDOW), tone: "ice", w: j === 1 ? 1.4 : 1, k, glow: j === 1 ? 0.2 : 0.08 });
            if (j > 1) p.as("read" + j, { from: null }).point(X(s.i), Y(s.now[j]), { r: 2.8, k: 0.9, tone: "ice" });
            p.label(name, box.x, Y(s.three.b[j]) - 5, name, { up: true, hot: j === 1 });
          });
          const y = box.y + box.h * 0.96;
          p.as("grasp", { from: null }).beam(X(s.i - WINDOW), y, X(s.i), y, { w: 1, k: 0.75 });
          for (const i of [s.i - WINDOW, s.i]) p.beam(X(i), y - 6, X(i), y + 6, { w: 1, k: 0.75 });
          p.me(X(s.i), Y(s.now[1]));
          years(p, box, s.date, X, [4, 5]);
        },
        touch: { key: "t", min: WINDOW, max: 240, step: 1, after: 5900, label: "End of the window", hint: "Slide the window", at: (s, box) => [across(box, s.n + 1)(s.i), lane(box.y, box.h * 0.86, -0.45, 1.36)(s.now[1])], of: (x, y, s, box) => place(box, s.n + 1)(x), near: () => true, text: (s) => `to ${monthOf(s.date[s.i - 1])}, market exposure ${fixed(s.now[1], 2)}` },
      },
    ],
  };

  const DESK = Object.freeze({
    "macro-forecasting-desk": { film: "macro", def: macro, of: macroOf, shows: { "inspect-vintage": "three", "transform-series": "growth", "fit-benchmark": "race", "estimate-system": "three", "rolling-evaluation": "race", "publish-brief": "fan" } },
    "fx-volatility-risk": { film: "fx", def: fx, of: fxOf, shows: { "build-returns": "level", "diagnose-volatility": "band", "fit-garch": "band", "forecast-var": "line", "estimate-es": "tail", "backtest-risk": "line" } },
    "factor-pricing-lab": { film: "factors", def: factors, of: factorsOf, shows: { "align-excess-returns": "dollar", "estimate-capm": "hedge", "estimate-three-factor": "three", "rolling-exposures": "roll", "test-moments": "three", "publish-tearsheet": "dollar" } },
  });
  if (typeof document === "undefined") { globalThis.__ProjectTest = Object.freeze({ parse, macroOf, fxOf, factorsOf, normalOut, left, DESK }); return; }

  const root = document.getElementById("projectApp"), id = document.body.dataset.projectId;
  const project = window.PROJECT_BY_ID?.[id], desk = DESK[id];
  if (!root || !project || !desk) return;
  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const read = async (url, kind) => { try { const response = await fetch(url, { headers: { Accept: kind === "json" ? "application/json" : "text/csv" } }); return response.ok ? await response[kind]() : null; } catch { return null; } };
  const [notes, csv] = await Promise.all([read("/assets/data/projects/provenance.json", "json"), read(project.dataset, "text")]);
  const provenance = notes?.datasets?.find((entry) => entry.id === id) || null;
  let record = window.IEWTStorage.projects()[id] || { mode: "guided", done: [] }, codeCell = null, open = null, alive = null;

  function download(name, type, content) {
    const url = URL.createObjectURL(new Blob([content], { type })), link = document.createElement("a");
    link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function notebook() {
    const code = codeCell?.getCode() || project.code;
    return JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: { kernelspec: { display_name: "Python 3", language: "python", name: "python3" }, academyProject: id, datasetSha256: provenance?.sha256 || null }, cells: [
      { cell_type: "markdown", metadata: {}, source: [`# ${project.title}\n`, `${project.subtitle}\n`, `Dataset: deterministic synthetic snapshot v1.\n`] },
      { cell_type: "code", execution_count: null, metadata: {}, outputs: [], source: code.split(/(?<=\n)/) },
    ] }, null, 2);
  }
  function report() {
    const code = codeCell?.getCode() || project.code, output = [...(codeCell?.el.querySelectorAll(".cell__stream") || [])].map((node) => node.textContent).join("\n").trim() || "Run the analysis to include local output.";
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(project.title) + '</title><style>body{font:17px/1.65 system-ui,sans-serif;max-width:46rem;margin:4rem auto;padding:0 1rem;color:#15171c}h1{font-size:2rem;letter-spacing:-.02em;margin:0}h2{font-size:1.1rem;margin-top:2.5rem}pre{overflow:auto;padding:1rem 0;border-top:1px solid #d9dce3;font:13px/1.6 ui-monospace,monospace}small{color:#5b6170;overflow-wrap:anywhere}</style></head><body><h1>' + esc(project.title) + '</h1><p>' + esc(project.subtitle) + '</p><h2>Completed workflow</h2><ol>' + project.tasks.map((task) => '<li>' + esc(task.title) + (record.done.includes(task.id) ? ' ✓' : '') + '</li>').join("") + '</ol><h2>Code</h2><pre><code>' + esc(code) + '</code></pre><h2>Local output</h2><pre>' + esc(output) + '</pre><p><small>Dataset SHA-256: ' + esc(provenance?.sha256 || "unavailable") + '. Generated entirely in the browser; no code or output was stored in D1.</small></p></body></html>';
  }
  async function save() {
    if (window.Auth?.saveProject) await window.Auth.saveProject(id, record.mode, record.done);
    else { const all = window.IEWTStorage.projects(); all[id] = record; window.IEWTStorage.setProjects(all); }
  }

  const seen = csv ? parse(csv) : null;
  if (seen) L.film(desk.film, { title: desk.def.title, poster: desk.def.poster, pictures: desk.def.pictures, make: () => desk.of(seen) });

  root.innerHTML = '<div class="desk"><div class="desk__tasks"><h2 class="visually-hidden">Tasks</h2><ol class="project-tasks" id="projectTasks"></ol>' +
    '<div class="desk__foot"><div class="desk__mode" role="group" aria-label="Project mode"><button type="button" data-mode="guided">Guided</button><button type="button" data-mode="unguided">Unguided</button></div><span id="projectProgressText" role="status"></span><progress class="visually-hidden" id="projectProgress" max="' + project.tasks.length + '" aria-label="Tasks done"></progress></div></div>' +
    '<div class="desk__see" id="projectSee"></div></div>' +
    '<div class="desk__code"><div class="desk__cell"><h2>The code</h2><p class="desk__say">Python starts when you press Run. It stays in this page.</p><div id="projectCode"></div></div>' +
    '<aside class="desk__take"><h2>Take it with you</h2><p class="desk__links"><a class="btn btn--quiet" data-plain href="' + project.dataset + '" download>Dataset CSV</a><button class="btn btn--quiet" data-plain id="exportNotebook" type="button">Export .ipynb</button><button class="btn btn--quiet" data-plain id="exportReport" type="button">Export HTML report</button></p>' +
    '<p class="desk__from">' + esc(provenance ? `Synthetic data: ${provenance.rowCount} rows, ${provenance.frequency}, version ${provenance.version}.` : "The provenance record did not load.") + (provenance ? '<code title="SHA-256 of the data file">' + esc(provenance.sha256) + "</code>" : "") + "</p></aside></div>";
  const list = root.querySelector("#projectTasks"), see = root.querySelector("#projectSee");
  const head = document.querySelector(".project-head");
  if (head) new IntersectionObserver((seenAt) => see.classList.toggle("is-stuck", !seenAt[seenAt.length - 1].isIntersecting), { rootMargin: "-48px 0px 0px" }).observe(head);
  codeCell = window.Lab.makeCell({ code: project.code, title: id.replace(/-/g, "_") + ".py", said: "" });
  root.querySelector("#projectCode").append(codeCell.el);

  function show(taskId) {
    open = taskId;
    list.querySelectorAll(".task").forEach((row) => { const on = row.dataset.task === taskId; row.classList.toggle("is-open", on); row.querySelector(".task__open").setAttribute("aria-pressed", String(on)); });
    if (!seen) { see.innerHTML = '<p class="desk__none">The data file did not load. Reload the page to see it drawn.</p>'; return; }
    const picture = desk.shows[taskId];
    if (alive && alive.picture === picture) return;
    if (alive && alive.hand.show) { alive.hand.show(picture); alive.picture = picture; return; }
    if (alive) alive.hand.end();
    alive = { picture, hand: L.touch(see, desk.film, picture) };
  }
  function renderTasks() {
    const held = list.contains(document.activeElement) ? [document.activeElement.closest(".task")?.dataset.task, document.activeElement.matches("input")] : null;
    list.innerHTML = project.tasks.map((task, index) => '<li class="task' + (record.done.includes(task.id) ? " is-done" : "") + '" data-task="' + task.id + '"><label class="task__done"><input type="checkbox" value="' + task.id + '"' + (record.done.includes(task.id) ? " checked" : "") + ' aria-label="Done: ' + esc(task.title) + '"><i aria-hidden="true"></i></label><button class="task__open" type="button" aria-pressed="false"><b>' + esc(task.title) + "</b>" + (record.mode === "guided" ? "<small>" + esc(task.detail) + "</small>" : "") + "</button></li>").join("");
    list.querySelectorAll("input").forEach((input) => input.addEventListener("change", async () => {
      record = { ...record, done: input.checked ? [...new Set([...record.done, input.value])] : record.done.filter((taskId) => taskId !== input.value) };
      input.closest(".task").classList.toggle("is-done", input.checked);
      renderStatus();
      await save();
    }));
    list.querySelectorAll(".task__open").forEach((button) => button.addEventListener("click", () => {
      show(button.closest(".task").dataset.task);
      const at = see.getBoundingClientRect();
      if (at.bottom < 160 || at.top < 0) see.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }));
    if (held && held[0]) list.querySelector('[data-task="' + held[0] + '"] ' + (held[1] ? "input" : ".task__open"))?.focus({ preventScroll: true });
    if (open) show(open);
  }
  function renderStatus() {
    root.querySelector("#projectProgress").value = record.done.length;
    root.querySelector("#projectProgressText").textContent = `${record.done.length} of ${project.tasks.length} done`;
  }

  root.querySelectorAll("[data-mode]").forEach((button) => {
    const paint = () => root.querySelectorAll("[data-mode]").forEach((node) => node.setAttribute("aria-pressed", String(node.dataset.mode === record.mode)));
    paint();
    button.addEventListener("click", async () => { record = { ...record, mode: button.dataset.mode }; paint(); renderTasks(); await save(); });
  });
  root.querySelector("#exportNotebook").addEventListener("click", () => download(`${id}.ipynb`, "application/x-ipynb+json", notebook()));
  root.querySelector("#exportReport").addEventListener("click", () => download(`${id}-report.html`, "text/html", report()));
  renderTasks(); renderStatus();
  show((project.tasks.find((task) => !record.done.includes(task.id)) || project.tasks[0]).id);
  const play = document.getElementById("projectPlay");
  if (play && seen) { play.dataset.play = desk.film; play.hidden = false; }
  document.addEventListener("iewt:synced", () => { const now = window.IEWTStorage.projects()[id]; if (now && JSON.stringify(now) !== JSON.stringify(record)) { record = now; renderTasks(); renderStatus(); } });
})();
