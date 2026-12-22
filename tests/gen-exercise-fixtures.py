import hashlib
import json
import math
import platform
from pathlib import Path

import numpy as np
import scipy
from scipy.stats import norm

HERE = Path(__file__).resolve().parent
OUT = HERE / "fixtures-exercise.json"


def grid(S, T, vol_at, cells, reach=7.0):
    level = vol_at(np.array([S]))[0]
    dx = level * math.sqrt(T) / cells
    half = int(math.ceil(reach * cells))
    x = math.log(S) + dx * np.arange(-half, half + 1)
    vols = vol_at(np.exp(x))
    steps = int(math.ceil(1.05 * T * float(vols.max()) ** 2 / dx ** 2))
    return x, dx, half, vols, steps, T / steps


def weights(vols, r, q, dx, dt):
    spread, drift = vols * vols * dt / (2 * dx * dx), (r - q - vols * vols / 2) * dt / (2 * dx)
    return spread + drift, 1 - 2 * spread, spread - drift


def payoff_mean(x, dx, K, call):
    lo, hi, k = x - dx / 2, x + dx / 2, math.log(K)
    a, b = (np.clip(k, lo, hi), hi) if call else (lo, np.clip(k, lo, hi))
    v = (np.exp(b) - np.exp(a) - K * (b - a)) / dx
    return v if call else -v


def march(S, T, r, q, vol_at, strikes, call, cells):
    x, dx, half, vols, steps, dt = grid(S, T, vol_at, cells)
    up, mid, down = weights(vols, r, q, dx, dt)
    disc, spot = math.exp(-r * dt), np.exp(x)
    now = np.array([(spot - K) if call else (K - spot) for K in strikes])
    held = np.array([payoff_mean(x, dx, K, call) for K in strikes])
    free = held.copy()
    for n in range(1, steps + 1):
        for v in (held, free):
            v[:, 1:-1] = disc * (up[1:-1] * v[:, 2:] + mid[1:-1] * v[:, 1:-1] + down[1:-1] * v[:, :-2])
            v[:, 0] = 2 * v[:, 1] - v[:, 2]
            v[:, -1] = 2 * v[:, -2] - v[:, -3]
        np.maximum(free, now, out=free)
    return free[:, half], held[:, half]


def valued(S, T, r, q, vol_at, strikes, call, cells):
    a, b = march(S, T, r, q, vol_at, strikes, call, cells), march(S, T, r, q, vol_at, strikes, call, cells // 2)
    return [(4 * p - m) / 3 for p, m in zip(a, b)]


def spread_out(S, T, r, q, vol_at, cells):
    x, dx, half, vols, steps, dt = grid(S, T, vol_at, cells)
    up, mid, down = weights(vols, r, q, dx, dt)
    p = np.zeros(len(x))
    p[half] = 1
    for _ in range(steps):
        n = mid * p
        n[1:] += up[:-1] * p[:-1]
        n[:-1] += down[1:] * p[1:]
        p = n
    return x, dx, p / p.sum()


def above(S, T, r, q, vol_at, prices, cells):
    x, dx, p = spread_out(S, T, r, q, vol_at, cells)
    edges, tail = np.append(x - dx / 2, x[-1] + dx / 2), np.append(np.cumsum(p[::-1])[::-1], 0)
    return np.interp(np.log(prices), edges, tail)


def lattice(S, K, T, r, q, vol, call, steps):
    dt = T / steps
    u = math.exp(vol * math.sqrt(dt))
    p = (math.exp((r - q) * dt) - 1 / u) / (u - 1 / u)
    disc, sign = math.exp(-r * dt), 1 if call else -1
    x = S * u ** (2.0 * np.arange(steps + 1) - steps)
    held = np.maximum(sign * (x - K), 0)
    free = held.copy()
    for n in range(steps - 1, -1, -1):
        x = S * u ** (2.0 * np.arange(n + 1) - n)
        held = disc * (p * held[1:] + (1 - p) * held[:-1])
        free = np.maximum(disc * (p * free[1:] + (1 - p) * free[:-1]), sign * (x - K))
    return float(free[0]), float(held[0])


def closed(S, K, T, r, q, vol, call):
    F, s = S * math.exp((r - q) * T), vol * math.sqrt(T)
    d = math.log(F / K) / s + s / 2
    c = F * norm.cdf(d) - K * norm.cdf(d - s)
    return math.exp(-r * T) * float(c if call else c - F + K)


def quote(price, half, u):
    lo, hi = math.floor((price - 2 * u * half) / 0.01 + 1e-9), math.ceil((price + 2 * (1 - u) * half) / 0.01 - 1e-9)
    return max(lo, 0) / 100, max(hi, lo + 1) / 100


def expiry(rng, S, r, q, vol_at, days, strikes, half_of, both, cells=48):
    T = days / 365
    F, D = S * math.exp((r - q) * T), math.exp(-r * T)
    sides = {"C": [K for K in strikes if K >= F * math.exp(-both)], "P": [K for K in strikes if K <= F * math.exp(both)]}
    rows = []
    for kind, ks in sides.items():
        free, held = valued(S, T, r, q, vol_at, ks, kind == "C", cells)
        for K, a, e in zip(ks, free, held):
            bid, ask = quote(float(a), half_of(float(a)), float(rng.uniform(0.2, 0.8)))
            if bid > 0:
                rows.append([K, kind, bid, ask, max(0.0, float(a - e))])
    rows.sort(key=lambda v: (v[0], v[1]))
    sd = float(vol_at(np.array([S]))[0]) * math.sqrt(T)
    prices = F * np.exp(np.linspace(-2.6, 1.8, 45) * sd)
    chance = above(S, T, r, q, vol_at, prices, 200)
    return {"days": days, "T": T, "F": F, "D": D, "rows": rows, "chance": [[float(x), float(p)] for x, p in zip(prices, chance)]}


def steps_of(lo, hi, step):
    return [round(i * step, 2) for i in range(math.ceil(lo / step), math.floor(hi / step) + 1)]


def worlds():
    rng = np.random.default_rng(20261222)
    out = []

    def fund(x):
        return np.clip(0.14 * (x / 680.0) ** -1.8, 0.07, 0.6)

    rows = []
    for days in (10, 32, 60, 178):
        s = 0.14 * math.sqrt(days / 365)
        step = 2 if days < 20 else 4 if days < 50 else 5
        rows.append(expiry(rng, 680.0, 0.0433, 0.012, fund, days, steps_of(680 * math.exp(-3.2 * 1.2 * s), 680 * math.exp(2 * s), step), lambda p: max(0.01, 0.002 * p), 0.05))
    out.append({"id": "SYA106", "kind": "a fund on an index, exercised at any time: volatility that rises as the price falls, penny quotes", "spot": 680.0, "r": 0.0433, "q": 0.012, "expiries": rows})

    rows = []
    for days in (32, 60, 178):
        rows.append(expiry(rng, 40.0, 0.043, 0.45, lambda x: np.full(len(x), 0.8), days, steps_of(20, 70, 1), lambda p: max(0.02, 0.02 * p), 0.2))
    out.append({"id": "SYA107", "kind": "a share that costs 45% a year to borrow, exercised at any time", "spot": 40.0, "r": 0.043, "q": 0.45, "expiries": rows})

    rows = []
    for days in (32, 88, 178):
        rows.append(expiry(rng, 180.0, 0.0433, 0.0, lambda x: np.clip(0.38 * (x / 180.0) ** -0.5, 0.2, 1.0), days, steps_of(115, 270, 5), lambda p: max(0.02, 0.008 * p), 0.08))
    out.append({"id": "SYA108", "kind": "a share with no dividend at 38% volatility, exercised at any time", "spot": 180.0, "r": 0.0433, "q": 0.0, "expiries": rows})
    return out


def judged():
    flat, worst, off = lambda v: (lambda x: np.full(len(x), v)), 0.0, 0.0
    for S, K, T, r, q, vol, call in ((36, 40, 1.0, 0.06, 0.0, 0.2, False), (680, 672, 60 / 365, 0.0433, 0.012, 0.14, False), (40, 38, 60 / 365, 0.043, 0.45, 0.8, True), (100, 105, 0.5, 0.05, 0.02, 0.3, False)):
        free, held = valued(S, T, r, q, flat(vol), [K], call, 96)
        a, b = lattice(S, K, T, r, q, vol, call, 4000), lattice(S, K, T, r, q, vol, call, 4001)
        worst = max(worst, abs(float(free[0] - held[0]) - ((a[0] - a[1]) + (b[0] - b[1])) / 2) / S)
        off = max(off, abs(float(held[0]) - closed(S, K, T, r, q, vol, call)) / S)
        x = np.array([K * 0.9, K, K * 1.1])
        F, s = S * math.exp((r - q) * T), vol * math.sqrt(T)
        off = max(off, float(np.max(np.abs(above(S, T, r, q, flat(vol), x, 200) - norm.cdf(np.log(F / x) / s - s / 2)))))
    return worst, off


def tidy(v):
    if isinstance(v, float):
        return float(f"{v:.8g}")
    if isinstance(v, dict):
        return {k: tidy(x) for k, x in v.items()}
    if isinstance(v, list):
        return [tidy(x) for x in v]
    return v


def main():
    premium, closed_form = judged()
    doc = {
        "provenance": {
            "generator": "tests/gen-exercise-fixtures.py",
            "sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "nature": "synthetic worlds with known answers; nothing here comes from the feed",
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "premiumAgainstLattice": premium,
            "europeanAgainstClosedForm": closed_form,
        },
        "worlds": worlds(),
    }
    OUT.write_text(json.dumps(tidy(doc), separators=(",", ":")) + "\n")
    print(OUT.name, OUT.stat().st_size, "bytes; premium against a lattice", premium, "of spot; European values and chances against the closed form", closed_form)


if __name__ == "__main__":
    main()
