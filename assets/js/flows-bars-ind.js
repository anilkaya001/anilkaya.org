(() => {
  "use strict";

  const num = (v) => typeof v === "number" && Number.isFinite(v);
  const blank = (n) => new Array(n).fill(null);

  function sma(src, n) {
    const out = blank(src.length);
    if (!(n >= 1)) return out;
    for (let i = n - 1; i < src.length; i++) {
      let sum = 0, ok = true;
      for (let j = i - n + 1; j <= i; j++) { if (!num(src[j])) { ok = false; break; } sum += src[j]; }
      if (ok) out[i] = sum / n;
    }
    return out;
  }

  function seeded(src, n, alpha) {
    const out = blank(src.length);
    if (!(n >= 1)) return out;
    let start = -1;
    for (let i = 0; i < src.length; i++) if (num(src[i])) { start = i; break; }
    if (start < 0) return out;
    let sum = 0, prev = null;
    for (let i = start; i < src.length; i++) {
      if (!num(src[i])) return out.fill(null, i);
      if (i - start < n) {
        sum += src[i];
        if (i - start === n - 1) { prev = sum / n; out[i] = prev; }
        continue;
      }
      prev = alpha * src[i] + (1 - alpha) * prev;
      out[i] = prev;
    }
    return out;
  }

  const ema = (src, n) => seeded(src, n, 2 / (n + 1));
  const rma = (src, n) => seeded(src, n, 1 / n);

  function bollinger(src, n, k) {
    const mid = sma(src, n);
    const upper = blank(src.length), lower = blank(src.length);
    for (let i = 0; i < src.length; i++) {
      if (mid[i] === null) continue;
      let ss = 0;
      for (let j = i - n + 1; j <= i; j++) { const d = src[j] - mid[i]; ss += d * d; }
      const sd = Math.sqrt(ss / n);
      upper[i] = mid[i] + k * sd;
      lower[i] = mid[i] - k * sd;
    }
    return { mid, upper, lower };
  }

  function rsi(close, n) {
    const up = blank(close.length), down = blank(close.length);
    for (let i = 1; i < close.length; i++) {
      if (!num(close[i]) || !num(close[i - 1])) continue;
      const d = close[i] - close[i - 1];
      up[i] = d > 0 ? d : 0;
      down[i] = d < 0 ? -d : 0;
    }
    const g = rma(up, n), l = rma(down, n);
    const out = blank(close.length);
    for (let i = 0; i < close.length; i++) {
      if (g[i] === null || l[i] === null) continue;
      out[i] = l[i] === 0 ? (g[i] === 0 ? 50 : 100) : 100 - 100 / (1 + g[i] / l[i]);
    }
    return out;
  }

  function macd(close, fast, slow, signal) {
    const a = ema(close, fast), b = ema(close, slow);
    const line = blank(close.length);
    for (let i = 0; i < close.length; i++) if (a[i] !== null && b[i] !== null) line[i] = a[i] - b[i];
    const sig = ema(line, signal);
    const hist = blank(close.length);
    for (let i = 0; i < close.length; i++) if (line[i] !== null && sig[i] !== null) hist[i] = line[i] - sig[i];
    return { line, signal: sig, hist };
  }

  function trueRange(high, low, close) {
    const out = blank(close.length);
    for (let i = 0; i < close.length; i++) {
      if (!num(high[i]) || !num(low[i])) continue;
      if (i === 0 || !num(close[i - 1])) { out[i] = high[i] - low[i]; continue; }
      out[i] = Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1]));
    }
    return out;
  }

  const atr = (high, low, close, n) => rma(trueRange(high, low, close), n);

  function stochastic(high, low, close, n, smoothK, smoothD) {
    const raw = blank(close.length);
    for (let i = n - 1; i < close.length; i++) {
      let hi = -Infinity, lo = Infinity, ok = num(close[i]);
      for (let j = i - n + 1; j <= i && ok; j++) {
        if (!num(high[j]) || !num(low[j])) { ok = false; break; }
        if (high[j] > hi) hi = high[j];
        if (low[j] < lo) lo = low[j];
      }
      if (ok && hi > lo) raw[i] = (100 * (close[i] - lo)) / (hi - lo);
    }
    const k = sma(raw, smoothK);
    return { k, d: sma(k, smoothD) };
  }

  function obv(close, volume) {
    const out = blank(close.length);
    let sum = 0, gaps = 0;
    for (let i = 0; i < close.length; i++) {
      if (!num(close[i])) return { line: out.fill(null, i), gaps };
      if (i > 0) {
        if (num(volume[i])) sum += close[i] > close[i - 1] ? volume[i] : close[i] < close[i - 1] ? -volume[i] : 0;
        else gaps += 1;
      }
      out[i] = sum;
    }
    return { line: out, gaps };
  }

  function vwap(high, low, close, volume, day) {
    const out = blank(close.length);
    let pv = 0, vol = 0, at = null;
    for (let i = 0; i < close.length; i++) {
      if (day[i] !== at) { at = day[i]; pv = 0; vol = 0; }
      if (num(high[i]) && num(low[i]) && num(close[i]) && num(volume[i]) && volume[i] > 0) {
        pv += ((high[i] + low[i] + close[i]) / 3) * volume[i];
        vol += volume[i];
      }
      if (vol > 0) out[i] = pv / vol;
    }
    return out;
  }

  const P = (label, def, min, max, step) => Object.freeze({ label, def, min, max, step: step || 1 });
  const S = (o) => Object.freeze(Object.assign(o, { params: Object.freeze(o.params) }));
  const MAX = 8;

  const LIST = Object.freeze([
    S({ id: "sma", label: "SMA", name: "Simple moving average", pane: "price", params: [P("Bars", 20, 2, 400)], say: (p) => `The mean of the last ${p[0]} closes.` }),
    S({ id: "ema", label: "EMA", name: "Exponential moving average", pane: "price", params: [P("Bars", 20, 2, 400)], say: (p) => `Weights recent closes more; it starts from the mean of its first ${p[0]}.` }),
    S({ id: "bb", label: "Bollinger", name: "Bollinger bands", pane: "price", params: [P("Bars", 20, 2, 400), P("Deviations", 2, 0.5, 5, 0.5)], say: (p) => `The ${p[0]}-bar mean, and ${p[1]} standard deviations either side of it.` }),
    S({ id: "vwap", label: "VWAP", name: "Volume-weighted average price", pane: "price", params: [], intraday: true, say: () => "The average price weighted by volume, started again at each session's first bar shown." }),
    S({ id: "rsi", label: "RSI", name: "Relative strength index", pane: "own", params: [P("Bars", 14, 2, 200)], band: Object.freeze([30, 70]), range: Object.freeze([0, 100]), say: (p) => `Average gain against average loss over ${p[0]} bars, from 0 to 100.` }),
    S({ id: "macd", label: "MACD", name: "Moving average convergence divergence", pane: "own", params: [P("Fast", 12, 2, 200), P("Slow", 26, 3, 400), P("Signal", 9, 2, 100)], more: Object.freeze([Object.freeze([5, 35, 5]), Object.freeze([8, 17, 9])]), say: (p) => `The ${p[0]}-bar average less the ${p[1]}-bar one, and its own ${p[2]}-bar average.` }),
    S({ id: "atr", label: "ATR", name: "Average true range", pane: "own", params: [P("Bars", 14, 2, 200)], say: (p) => `The average bar range over ${p[0]} bars, gaps between bars included.` }),
    S({ id: "stoch", label: "Stochastic", name: "Stochastic oscillator", pane: "own", params: [P("Bars", 14, 2, 200), P("Smooth", 3, 1, 50), P("Signal", 3, 1, 50)], band: Object.freeze([20, 80]), range: Object.freeze([0, 100]), say: (p) => `Where the close sits in the last ${p[0]} bars' range, smoothed over ${p[1]}.` }),
    S({ id: "obv", label: "OBV", name: "On-balance volume", pane: "own", params: [], say: () => "Volume added on an up close and taken off on a down close." }),
  ]);

  const byId = (id) => LIST.find((x) => x.id === id) || null;

  function clean(id, raw) {
    const spec = byId(id);
    if (!spec) return null;
    const out = spec.params.map((p, i) => {
      const v = Array.isArray(raw) && raw[i] !== null && raw[i] !== "" ? Number(raw[i]) : NaN;
      if (!Number.isFinite(v)) return p.def;
      return Math.min(p.max, Math.max(p.min, Math.round(v / p.step) * p.step));
    });
    if (id === "macd" && out[0] >= out[1]) {
      out[1] = Math.min(spec.params[1].max, out[0] + 1);
      if (out[0] >= out[1]) out[0] = out[1] - 1;
    }
    return out;
  }

  const title = (id, params) => { const spec = byId(id); return spec ? spec.label + (params && params.length ? " " + params.join(", ") : "") : ""; };
  const keyOf = (it) => it.id + (it.params.length ? ":" + it.params.join("-") : "");

  const STEPS = Object.freeze([50, 100, 200, 10, 5, 30, 9]);

  function next(id, list) {
    const spec = byId(id);
    if (!spec) return null;
    const have = new Set((Array.isArray(list) ? list : []).filter((it) => it && it.id === id).map(keyOf));
    const base = spec.params.map((p) => p.def);
    const tries = [base].concat(spec.more ? spec.more.map((p) => clean(id, p)) : spec.params.length ? STEPS.map((v) => clean(id, [v].concat(base.slice(1)))) : []);
    for (const params of tries) if (!have.has(keyOf({ id, params }))) return params;
    return null;
  }

  function encode(list) {
    return (Array.isArray(list) ? list : []).filter((it) => it && byId(it.id)).slice(0, MAX).map(keyOf).join(",");
  }

  function decode(text) {
    const out = [], seen = new Set();
    for (const part of String(text === null || text === undefined ? "" : text).split(",")) {
      if (out.length >= MAX) break;
      const m = /^([a-z]{2,8})(?::([0-9.]+(?:-[0-9.]+){0,3}))?$/.exec(part.trim());
      if (!m || !byId(m[1])) continue;
      const it = { id: m[1], params: clean(m[1], m[2] ? m[2].split("-") : []) };
      const k = keyOf(it);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(it);
    }
    return out;
  }

  function compute(id, b, day, raw) {
    const spec = byId(id);
    if (!spec) return null;
    const p = clean(id, raw === undefined ? spec.params.map((x) => x.def) : raw);
    if (id === "sma") return { lines: { sma: sma(b.c, p[0]) } };
    if (id === "ema") return { lines: { ema: ema(b.c, p[0]) } };
    if (id === "bb") { const r = bollinger(b.c, p[0], p[1]); return { lines: { mid: r.mid, upper: r.upper, lower: r.lower } }; }
    if (id === "vwap") return { lines: { vwap: vwap(b.h, b.l, b.c, b.v, day) } };
    if (id === "rsi") return { lines: { rsi: rsi(b.c, p[0]) } };
    if (id === "macd") { const r = macd(b.c, p[0], p[1], p[2]); return { lines: { macd: r.line, signal: r.signal }, bars: { hist: r.hist } }; }
    if (id === "atr") return { lines: { atr: atr(b.h, b.l, b.c, p[0]) } };
    if (id === "stoch") { const r = stochastic(b.h, b.l, b.c, p[0], p[1], p[2]); return { lines: { k: r.k, d: r.d } }; }
    const r = obv(b.c, b.v);
    return { lines: { obv: r.line }, gaps: r.gaps };
  }

  const kit = Object.freeze({ LIST, MAX, byId, clean, title, keyOf, next, encode, decode, compute, sma, ema, rma, bollinger, rsi, macd, trueRange, atr, stochastic, obv, vwap });

  if (typeof document === "undefined") { globalThis.__FlowsBarsIndTest = kit; return; }
  const UI = window.FlowsUI;
  if (!UI) return;
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { barsInd: kit }));
})();
