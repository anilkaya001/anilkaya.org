import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "fixtures-indicators.json"


def arr(values):
    return np.array([np.nan if v is None else float(v) for v in values], dtype=float)


def out(values):
    return [None if not np.isfinite(v) else float(v) for v in values]


def rolling_mean(x, n):
    res = np.full(len(x), np.nan)
    if len(x) >= n:
        res[n - 1:] = sliding_window_view(x, n).mean(axis=1)
    return res


def rolling_pstd(x, n):
    res = np.full(len(x), np.nan)
    if len(x) >= n:
        res[n - 1:] = sliding_window_view(x, n).std(axis=1, ddof=0)
    return res


def recursive(x, n, alpha):
    res = np.full(len(x), np.nan)
    valid = np.flatnonzero(np.isfinite(x))
    if len(valid) == 0:
        return res
    start = int(valid[0])
    gaps = np.flatnonzero(~np.isfinite(x[start:]))
    stop = len(x) if len(gaps) == 0 else start + int(gaps[0])
    if stop - start < n:
        return res
    value = float(np.mean(x[start:start + n]))
    res[start + n - 1] = value
    for i in range(start + n, stop):
        value = alpha * x[i] + (1 - alpha) * value
        res[i] = value
    return res


def ema(x, n):
    return recursive(x, n, 2.0 / (n + 1))


def rma(x, n):
    return recursive(x, n, 1.0 / n)


def rsi(close, n):
    diff = np.diff(close)
    up = np.concatenate(([np.nan], np.where(diff > 0, diff, 0.0)))
    down = np.concatenate(([np.nan], np.where(diff < 0, -diff, 0.0)))
    up[1:][~np.isfinite(diff)] = np.nan
    down[1:][~np.isfinite(diff)] = np.nan
    g, l = rma(up, n), rma(down, n)
    res = np.full(len(close), np.nan)
    for i in range(len(close)):
        if not (np.isfinite(g[i]) and np.isfinite(l[i])):
            continue
        if l[i] == 0:
            res[i] = 50.0 if g[i] == 0 else 100.0
        else:
            res[i] = 100.0 - 100.0 / (1.0 + g[i] / l[i])
    return res


def macd(close, fast, slow, signal):
    line = ema(close, fast) - ema(close, slow)
    sig = ema(line, signal)
    return line, sig, line - sig


def true_range(high, low, close):
    prev = np.concatenate(([np.nan], close[:-1]))
    a = high - low
    b = np.abs(high - prev)
    c = np.abs(low - prev)
    tr = np.where(np.isfinite(prev), np.fmax(a, np.fmax(b, c)), a)
    return tr


def stochastic(high, low, close, n, sk, sd):
    raw = np.full(len(close), np.nan)
    if len(close) >= n:
        hh = sliding_window_view(high, n).max(axis=1)
        ll = sliding_window_view(low, n).min(axis=1)
        span = hh - ll
        with np.errstate(divide="ignore", invalid="ignore"):
            vals = np.where(span > 0, 100.0 * (close[n - 1:] - ll) / span, np.nan)
        raw[n - 1:] = vals
    k = rolling_mean(raw, sk)
    d = rolling_mean(k, sd)
    return k, d


def obv(close, volume):
    res = np.zeros(len(close))
    gaps = 0
    total = 0.0
    for i in range(1, len(close)):
        if np.isfinite(volume[i]):
            total += volume[i] * (1 if close[i] > close[i - 1] else -1 if close[i] < close[i - 1] else 0)
        else:
            gaps += 1
        res[i] = total
    return res, gaps


def vwap(high, low, close, volume, day):
    res = np.full(len(close), np.nan)
    for key in dict.fromkeys(day):
        idx = [i for i, d in enumerate(day) if d == key]
        typical = (high[idx] + low[idx] + close[idx]) / 3.0
        vol = np.where(np.isfinite(volume[idx]) & (volume[idx] > 0), volume[idx], 0.0)
        cum_pv = np.cumsum(typical * vol)
        cum_v = np.cumsum(vol)
        with np.errstate(divide="ignore", invalid="ignore"):
            res[idx] = np.where(cum_v > 0, cum_pv / cum_v, np.nan)
    return res


def series(seed, n, per_day, start=100.0, flat=None, holes=()):
    rng = np.random.Generator(np.random.PCG64(seed))
    o, h, l, c, v = [], [], [], [], []
    px = start
    for i in range(n):
        if flat and flat[0] <= i < flat[1]:
            op = cl = hi = lo = px
        else:
            op = px
            cl = max(1.0, op * float(np.exp(rng.normal(0, 0.006))))
            hi = max(op, cl) * (1 + abs(float(rng.normal(0, 0.002))))
            lo = min(op, cl) * (1 - abs(float(rng.normal(0, 0.002))))
        o.append(round(op, 4)); h.append(round(max(hi, op, cl), 4)); l.append(round(min(lo, op, cl), 4)); c.append(round(cl, 4))
        v.append(None if i in holes else int(rng.integers(500, 90000)))
        px = round(cl, 4)
    day = [i // per_day for i in range(n)]
    return {"o": o, "h": h, "l": l, "c": c, "v": v, "day": day}


def want(b):
    o, h, l, c, v = (arr(b[k]) for k in ("o", "h", "l", "c", "v"))
    mid = rolling_mean(c, 20)
    sd = rolling_pstd(c, 20)
    line, sig, hist = macd(c, 12, 26, 9)
    k, d = stochastic(h, l, c, 14, 3, 3)
    ob, gaps = obv(c, v)
    return {
        "sma": {"sma": out(mid)},
        "ema": {"ema": out(ema(c, 20))},
        "bb": {"mid": out(mid), "upper": out(mid + 2 * sd), "lower": out(mid - 2 * sd)},
        "vwap": {"vwap": out(vwap(h, l, c, v, b["day"]))},
        "rsi": {"rsi": out(rsi(c, 14))},
        "macd": {"macd": out(line), "signal": out(sig), "hist": out(hist)},
        "atr": {"atr": out(rma(true_range(h, l, c), 14))},
        "stoch": {"k": out(k), "d": out(d)},
        "obv": {"obv": out(ob), "gaps": gaps},
    }


def main():
    worlds = {
        "a session of fifteen-minute bars": series(20261206, 200, 26),
        "fewer bars than the longest window": series(7, 30, 26),
        "a flat stretch and bars with no volume": series(11, 120, 26, flat=(40, 62), holes=(3, 4, 50, 51, 90, 119)),
        "a single bar": series(3, 1, 26),
    }
    doc = {
        "source": "synthetic: seeded random bars and the indicators computed from them with numpy; not vendor data",
        "provenance": {
            "generator": "tests/gen-indicators-fixtures.py",
            "nature": "synthetic, not vendor data: every bar is drawn from a seeded generator",
            "numpy": np.__version__,
            "python": sys.version.split()[0],
            "generatorSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        },
        "params": {"sma": [20], "ema": [20], "bb": [20, 2], "vwap": [], "rsi": [14], "macd": [12, 26, 9], "atr": [14], "stoch": [14, 3, 3], "obv": []},
        "worlds": [{"id": name, "bars": bars, "want": want(bars)} for name, bars in worlds.items()],
    }
    OUT.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(worlds)} worlds, {OUT.stat().st_size} bytes, numpy {np.__version__}")


main()
