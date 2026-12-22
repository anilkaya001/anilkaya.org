import hashlib
import json
import math
import platform
from pathlib import Path

import mpmath
import numpy as np
import scipy
from mpmath import mp, mpf
from scipy.optimize import LinearConstraint, minimize
from scipy.stats import norm

HERE = Path(__file__).resolve().parent
OUT = HERE / "fixtures-curve.json"
mp.dps = 40
RATE = 0.04
YIELD = 0.012


def programme(rng, n, p, m):
    H = np.zeros((n, n))
    for _ in range(n + 4):
        i = int(rng.integers(0, n - p))
        a = np.zeros(n)
        a[i:i + p + 1] = rng.normal(size=p + 1)
        H += np.outer(a, a)
    H += 0.05 * np.eye(n)
    g = rng.normal(size=n) * 2
    A = np.zeros((m, n))
    for r in range(m):
        i = int(rng.integers(0, n - 2))
        A[r, i:i + 3] = rng.normal(size=3)
    b = -0.3 + 0.8 * rng.normal(size=m)
    c = np.exp(rng.uniform(np.log(0.5), np.log(60), size=m))
    H, g, A, b, c = (np.round(v, 6) for v in (H, g, A, b, c))
    return (H + H.T) / 2, g, A, b, c


def solved(H, g, A, b, c):
    n, m = len(g), len(b)

    def value(v):
        y, t = v[:n], v[n:]
        return 0.5 * y @ H @ y - g @ y + c @ t

    def slope(v):
        return np.concatenate([H @ v[:n] - g, c])

    G = np.vstack([np.hstack([A, np.eye(m)]), np.hstack([np.zeros((m, n)), np.eye(m)])])
    start = np.concatenate([np.zeros(n), np.maximum(b, 0) + 1])
    r = minimize(value, start, jac=slope, method="SLSQP", constraints=LinearConstraint(G, np.concatenate([b, np.zeros(m)]), np.inf), options={"ftol": 1e-15, "maxiter": 2000})
    gap = A @ r.x[:n] - b
    for tol in (1e-6, 1e-5, 1e-4):
        bound = [i for i in range(m) if abs(gap[i]) <= tol]
        under = [i for i in range(m) if gap[i] < -tol]
        k = len(bound)
        K, rhs = mp.matrix(n + k, n + k), mp.matrix(n + k, 1)
        for i in range(n):
            for j in range(n):
                K[i, j] = mpf(repr(float(H[i, j])))
            rhs[i] = mpf(repr(float(g[i]))) + sum(mpf(repr(float(c[q]))) * mpf(repr(float(A[q, i]))) for q in under)
        for e, q in enumerate(bound):
            for i in range(n):
                K[i, n + e] = -mpf(repr(float(A[q, i])))
                K[n + e, i] = mpf(repr(float(A[q, i])))
            rhs[n + e] = mpf(repr(float(b[q])))
        x = mp.lu_solve(K, rhs)
        y = [x[i] for i in range(n)]
        price = {q: x[n + e] for e, q in enumerate(bound)}
        ay = [sum(mpf(repr(float(A[q, i]))) * y[i] for i in range(n)) for q in range(m)]
        fine = all(0 <= price[q] <= mpf(repr(float(c[q]))) for q in bound)
        fine = fine and all((ay[q] < b[q]) if q in under else (q in bound or ay[q] > b[q]) for q in range(m))
        if fine:
            return [float(v) for v in y], [float(price[q]) if q in bound else float(c[q]) if q in under else 0.0 for q in range(m)]
    raise SystemExit("a reference programme was not certified")


def programmes():
    rng = np.random.default_rng(20261222)
    out = []
    for q in range(12):
        n, p, m = int(rng.integers(6, 15)), 3, int(rng.integers(10, 30))
        H, g, A, b, c = programme(rng, n, p, m)
        y, price = solved(H, g, A, b, c)
        rows = [[int(np.flatnonzero(A[r])[0]), [float(v) for v in A[r][np.flatnonzero(A[r])[0]:np.flatnonzero(A[r])[-1] + 1]], float(b[r]), float(c[r])] for r in range(m)]
        out.append({"n": n, "p": p, "H": [[float(H[i, j]) for j in range(max(0, i - p), i + 1)] for i in range(n)], "g": [float(v) for v in g], "rows": rows, "y": y, "price": price})
    return out


def bates_exponent(u, T, v0, kappa, theta, sigma, rho, lam, mu, delta):
    iu = 1j * u
    d = np.sqrt((rho * sigma * iu - kappa) ** 2 + sigma * sigma * (iu + u * u))
    g = (kappa - rho * sigma * iu - d) / (kappa - rho * sigma * iu + d)
    e = np.exp(-d * T)
    C = kappa * theta / (sigma * sigma) * ((kappa - rho * sigma * iu - d) * T - 2 * np.log((1 - g * e) / (1 - g)))
    D = (kappa - rho * sigma * iu - d) / (sigma * sigma) * (1 - e) / (1 - g * e)
    jump = lam * T * (np.exp(iu * mu - 0.5 * delta * delta * u * u) - 1 - iu * (math.exp(mu + 0.5 * delta * delta) - 1))
    return C + D * v0 + jump


def bates_law(T, par):
    U = 50.0
    while abs(np.exp(bates_exponent(np.array([U + 0j]), T, **par))[0]) > 1e-18 and U < 4e5:
        U *= 1.25
    x, w = np.polynomial.legendre.leggauss(64)
    panels = np.linspace(0, U, 129)
    half = np.diff(panels) / 2
    u = (panels[:-1, None] + half[:, None] * (x[None, :] + 1)).ravel()
    wt = (half[:, None] * w[None, :]).ravel()
    f0 = np.exp(bates_exponent(u.astype(complex), T, **par)) / (1j * u)
    fh = np.exp(bates_exponent(u - 0.5j, T, **par)) / (u * u + 0.25)

    def above(k):
        return 0.5 + float(np.sum(wt * np.real(np.exp(-1j * u * k) * f0))) / math.pi

    def call(k):
        return 1 - math.exp(k / 2) / math.pi * float(np.sum(wt * np.real(np.exp(-1j * u * k) * fh)))

    return above, call


@mp.workdps(20)
def bates_checked(T, par, ks):
    P = {k: mpf(repr(v)) for k, v in par.items()}

    def psi(u):
        iu = mp.mpc(0, 1) * u
        a = P["rho"] * P["sigma"] * iu - P["kappa"]
        d = mp.sqrt(a * a + P["sigma"] ** 2 * (iu + u * u))
        g = (-a - d) / (-a + d)
        e = mp.exp(-d * T)
        C = P["kappa"] * P["theta"] / P["sigma"] ** 2 * ((-a - d) * T - 2 * mp.log((1 - g * e) / (1 - g)))
        D = (-a - d) / P["sigma"] ** 2 * (1 - e) / (1 - g * e)
        J = P["lam"] * T * (mp.exp(iu * P["mu"] - P["delta"] ** 2 * u * u / 2) - 1 - iu * (mp.exp(P["mu"] + P["delta"] ** 2 / 2) - 1))
        return C + D * P["v0"] + J

    above, call = bates_law(T, par)
    U = 50
    while abs(mp.exp(psi(mpf(U)))) > mpf(10) ** -16:
        U = int(U * 1.25) + 1
    cuts = [mpf(U) * i / 16 for i in range(17)]
    worst = 0.0
    for k in ks:
        q = mpf(repr(float(k)))
        a = mpf(1) / 2 + mp.quad(lambda u: mp.re(mp.exp(-1j * u * q + psi(u)) / (1j * u)), [mpf("1e-12")] + cuts[1:]) / mp.pi
        c = 1 - mp.exp(q / 2) / mp.pi * mp.quad(lambda u: mp.re(mp.exp(-1j * u * q + psi(u - mp.mpc(0, mpf(1) / 2)))) / (u * u + mpf(1) / 4), cuts)
        worst = max(worst, abs(float(a) - above(float(k))), abs(float(c) - call(float(k))))
    return worst


def mixture_law(parts):
    total = sum(w * m for w, m, _ in parts)
    parts = [(w, m / total, s) for w, m, s in parts]

    def above(k):
        return float(sum(w * norm.cdf((math.log(m) - k) / s - s / 2) for w, m, s in parts))

    def call(k):
        x = math.exp(k)
        return float(sum(w * (m * norm.cdf((math.log(m) - k) / s + s / 2) - x * norm.cdf((math.log(m) - k) / s - s / 2)) for w, m, s in parts))

    return above, call


def quote(price, spread, tick, u):
    lo = math.floor((price - u * spread) / tick + 1e-9) * tick
    hi = math.ceil((price + (1 - u) * spread) / tick - 1e-9) * tick
    lo, hi = round(max(lo, 0), 2), round(hi, 2)
    return (lo, hi if hi > lo else round(lo + tick, 2))


def expiry(rng, law, S, days, sd, lo, hi, step, tick_of, spread_of, stale=0, thin=1):
    T = days / 365
    F, D = S * math.exp((RATE - YIELD) * T), math.exp(-RATE * T)
    above, call = law
    first, last = math.ceil(F * lo / step), math.floor(F * hi / step)
    rows, mids = [], []
    strikes = [round(i * step, 2) for i in range(first, last + 1)]
    for K in strikes:
        k = math.log(K / F)
        both = abs(k) <= 0.02
        for kind in "CP":
            if not both and (kind == "P") != (k < 0):
                continue
            f = F + stale * float(rng.normal()) if stale else F
            c = f * call(math.log(K / f))
            price = D * c if kind == "C" else D * (c - f + K)
            tick, spread = tick_of(price), spread_of(price)
            bid, ask = quote(price, max(spread, tick), tick, float(rng.uniform(0.2, 0.8)))
            if bid > 0 and ask - bid <= 0.6 * (ask + bid) / 2:
                rows.append([K, kind, bid, ask])
    seen = sorted({r[0] for r in rows})
    for a, b in list(zip(seen[:-1], seen[1:]))[::thin]:
        K = (a + b) / 2
        mids.append([K, F * call(math.log(K / F))])
    chance = [[F * math.exp(z * sd), above(z * sd)] for z in np.linspace(-3, 2.5, 45)]
    return {"days": days, "T": T, "F": F, "D": D, "rows": rows, "chance": chance, "calls": mids}


def penny(price):
    return 0.01


def nickel(price):
    return 0.05 if price >= 3 else 0.01


def worlds():
    rng = np.random.default_rng(101)
    out, checks = [], {}
    index = dict(v0=0.0196, kappa=3.0, theta=0.036, sigma=0.75, rho=-0.76, lam=0.55, mu=-0.09, delta=0.1)
    rows = []
    for days, lo, step in ((2, 0.93, 1), (9, 0.86, 1), (16, 0.8, 1.5), (30, 0.72, 2), (58, 0.66, 2.5), (86, 0.62, 3), (121, 0.6, 3), (178, 0.6, 3)):
        T = days / 365
        law = bates_law(T, index)
        sd = 0.145 * math.sqrt(T)
        rows.append(expiry(rng, law, 600.0, days, sd, lo, 1.02 + 0.06 * min(1, days / 60), step, penny, lambda p: 0.006 * p ** 0.8))
        if days in (2, 30, 178):
            checks["SYA103:" + str(days)] = bates_checked(T, index, [-2 * sd, 1.5 * sd])
    out.append({"id": "SYA103", "kind": "an index: stochastic volatility with jumps, penny quotes from forty per cent below to eight above", "expiries": rows})
    name = dict(v0=0.2, kappa=2.0, theta=0.22, sigma=1.1, rho=-0.45, lam=0.0, mu=0.0, delta=0.0)
    rows = []
    for days in (4, 11, 25, 53, 88, 165):
        T = days / 365
        law = bates_law(T, name)
        sd = 0.45 * math.sqrt(T)
        rows.append(expiry(rng, law, 120.0, days, sd, math.exp(-2.6 * sd), math.exp(2.4 * sd), 1.0 if days < 12 else 2.5, nickel, lambda p: 0.06 * p ** 0.75))
        if days == 25:
            checks["SYA104:" + str(days)] = bates_checked(T, name, [-2 * sd, 1.5 * sd])
    out.append({"id": "SYA104", "kind": "a single name: stochastic volatility, wide quotes", "expiries": rows})
    rows = []
    for days in (3, 8, 15, 36, 64):
        T = days / 365
        s = 0.3 * math.sqrt(T)
        jump = days > 5
        law = mixture_law([(0.55, 1.085, s), (0.45, 0.905, s)] if jump else [(1.0, 1.0, s)])
        sd = math.sqrt(s * s + (0.0081 if jump else 0))
        rows.append(expiry(rng, law, 180.0, days, sd, math.exp(-2.6 * sd), math.exp(2.4 * sd), 1.0 if days < 20 else 2.5, nickel, lambda p: 0.03 * p ** 0.75))
    out.append({"id": "SYA102", "kind": "a report between the first and the second expiry: two peaks", "expiries": rows})
    rows = []
    for days, parts in ((21, [(0.5, 1.03, 0.05), (0.32, 0.99, 0.09), (0.18, 0.86, 0.17)]), (49, [(0.5, 1.05, 0.08), (0.32, 0.985, 0.14), (0.18, 0.82, 0.25)])):
        law = mixture_law(parts)
        sd = 0.085 if days == 21 else 0.13
        rows.append(expiry(rng, law, 250.0, days, sd, math.exp(-3.2 * sd), math.exp(2.4 * sd), 2.5, nickel, lambda p: 0.03 * p ** 0.75))
    out.append({"id": "SYA101", "kind": "a mixture of three lognormals: a long left tail", "expiries": rows})
    rng = np.random.default_rng(105)
    daily = dict(v0=0.0165, kappa=3.0, theta=0.034, sigma=0.75, rho=-0.76, lam=0.55, mu=-0.09, delta=0.1)
    rows = []
    for days, lo, hi, step in ((1, 0.974, 1.014, 1), (2, 0.955, 1.02, 1), (3, 0.941, 1.024, 1), (7, 0.932, 1.029, 1), (8, 0.888, 1.03, 2), (9, 0.88, 1.037, 2), (10, 0.803, 1.044, 2)):
        T = days / 365
        law = bates_law(T, daily)
        sd = 0.13 * math.sqrt(T)
        rows.append(expiry(rng, law, 700.0, days, sd, lo, hi, step, penny, lambda p: 0.004 * p, 0.02, 4))
        if days == 1:
            checks["SYA105:1"] = bates_checked(T, daily, [-2 * sd, 1.5 * sd])
    out.append({"id": "SYA105", "kind": "an index with an expiry almost every day: penny quotes, each struck at a forward two cents off", "expiries": rows})
    return out, checks


def tidy(v):
    if isinstance(v, float):
        return float(f"{v:.12g}")
    if isinstance(v, dict):
        return {k: tidy(x) for k, x in v.items()}
    if isinstance(v, list):
        return [tidy(x) for x in v]
    return v


def main():
    built, checks = worlds()
    doc = {
        "provenance": {
            "generator": "tests/gen-curve-fixtures.py",
            "sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "nature": "synthetic worlds and programmes with known answers; nothing here comes from the feed",
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "mpmath": mpmath.__version__,
            "quadratureAgainstMpmath": max(checks.values()),
        },
        "programmes": programmes(),
        "worlds": built,
    }
    OUT.write_text(json.dumps(tidy(doc), separators=(",", ":")) + "\n")
    print(OUT.name, OUT.stat().st_size, "bytes, quadrature against mpmath", max(checks.values()))


if __name__ == "__main__":
    main()
