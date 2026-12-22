import hashlib
import itertools
import json
import math
import os
import platform
import sys

import mpmath as mp
import numpy as np
import scipy
from scipy import optimize, stats

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "fixtures-view.json")
BEND = 0.35
SLOPE = (0.35, 3.0)
SELL_MIN = 0.05
CAP = 0.25
TOP = 1 - 1e-9
mp.mp.dps = 34


def essvi_raw(theta, rho, psi):
    return dict(a=theta * (1 - rho * rho) / 2, b=psi / 2, rho=rho, m=-rho * theta / psi, sigma=math.sqrt(1 - rho * rho) * theta / psi)


WORLDS = [
    dict(name="SYA101", F=101.3, D=0.9968, T=0.0767, raw=essvi_raw(0.0121, -0.42, 0.094), kq=(-0.29, 0.25), step=5.0, spread=0.01, noise=0.03, seed=11),
    dict(name="SYB202", F=642.0, D=0.9951, T=0.1151, raw=essvi_raw(0.0068, -0.61, 0.071), kq=(-0.27, 0.16), step=20.0, spread=0.012, noise=0.02, seed=12),
    dict(name="SYC303", F=23.47, D=0.9981, T=0.0411, raw=essvi_raw(0.0262, -0.08, 0.124), kq=(-0.36, 0.40), step=1.0, spread=0.05, noise=0.04, seed=13),
    dict(name="SYD404", F=287.9, D=0.9902, T=0.2466, raw=dict(a=0.0062, b=0.071, rho=-0.33, m=0.021, sigma=0.128), kq=(-0.41, 0.37), step=15.0, spread=0.008, noise=0.015, seed=14),
    dict(name="SYE505", F=178.4, D=0.9959, T=0.0932, raw=essvi_raw(0.0149, -0.35, 0.108), kq=(-0.31, 0.27), step=10.0, spread=0.006, noise=0.22, seed=15),
]
VIEWS = [
    (0.5, 1.0, 1.0), (-0.45, 1.0, 1.0), (0.0, 1.6, 1.6), (0.0, 0.65, 0.65), (0.35, 0.7, 1.5), (-0.7, 1.5, 0.8), (0.1, 1.45, 0.75), (1.1, 0.9, 1.1),
]


def total_variance(raw, k):
    return raw["a"] + raw["b"] * (raw["rho"] * (k - raw["m"]) + mp.sqrt((k - raw["m"]) ** 2 + raw["sigma"] ** 2))


def call_mp(world, K):
    F = mp.mpf(world["F"])
    k = mp.log(K / F)
    w = total_variance(world["raw"], k)
    s = mp.sqrt(w)
    d1 = -k / s + s / 2
    return F * mp.ncdf(d1) - K * mp.ncdf(d1 - s)


def cdf_mp(world, x):
    K = mp.mpf(world["F"]) * mp.e ** x
    h = K * mp.mpf("1e-9")
    return 1 + (call_mp(world, K + h) - call_mp(world, K - h)) / (2 * h)


def cdf_np(world, x):
    r, F = world["raw"], world["F"]
    x = np.asarray(x, float)
    K = F * np.exp(x)
    root = np.sqrt((x - r["m"]) ** 2 + r["sigma"] ** 2)
    w = r["a"] + r["b"] * (r["rho"] * (x - r["m"]) + root)
    dw = r["b"] * (r["rho"] + (x - r["m"]) / root)
    s = np.sqrt(w)
    d2 = -x / s - s / 2
    vega = K * stats.norm.pdf(d2) * dw / (2 * s)
    return 1 - stats.norm.cdf(d2) + vega / K


def pdf_np(world, x, h=2e-5):
    return (8 * (cdf_np(world, x + h) - cdf_np(world, x - h)) - (cdf_np(world, x + 2 * h) - cdf_np(world, x - 2 * h))) / (12 * h)


QUANTILES = {}


def quantile(world, u):
    key = (world["name"], u)
    if key not in QUANTILES:
        lo, hi, target = mp.mpf(-14), mp.mpf(14), mp.mpf(u)
        for _ in range(70):
            mid = (lo + hi) / 2
            if cdf_mp(world, mid) < target:
                lo = mid
            else:
                hi = mid
        QUANTILES[key] = float((lo + hi) / 2)
    return QUANTILES[key]


def rule(edges, nodes=24):
    z, w = np.polynomial.legendre.leggauss(nodes)
    edges = np.asarray(edges, float)
    half = np.diff(edges) / 2
    x = (edges[:-1] + half)[:, None] + half[:, None] * z[None, :]
    return x.ravel(), (half[:, None] * w[None, :]).ravel()


def law_of(world):
    q10, m, q90 = (quantile(world, u) for u in ("0.1", "0.5", "0.9"))
    x, w = rule(np.linspace(quantile(world, "1e-13"), quantile(world, "0.9999999999999"), 121), 32)
    q = pdf_np(world, x) * w
    mass = q.sum()
    mean = (q * x).sum() / mass
    var = (q * (x - mean) ** 2).sum() / mass
    half = (quantile(world, "0.84") - quantile(world, "0.16")) / 2
    return dict(q10=q10, m=m, q90=q90, half=half, sd=math.sqrt(var), mean=mean, forward=float((q * np.exp(x)).sum() / mass), left=float(cdf_mp(world, mp.mpf(world["kq"][0]))), right=1 - float(cdf_mp(world, mp.mpf(world["kq"][1]))))


def bend_map(z, sL, sR, d):
    z = np.asarray(z, float)
    return (sL + sR) * z / 2 + (sR - sL) * (np.hypot(z, d) - d) / 2


def bend_inverse(y, sL, sR, d):
    y = np.asarray(y, float)
    lo, hi = np.full(y.shape, -60.0), np.full(y.shape, 60.0)
    for _ in range(110):
        mid = (lo + hi) / 2
        up = bend_map(mid, sL, sR, d) < y
        lo = np.where(up, mid, lo)
        hi = np.where(up, hi, mid)
    return (lo + hi) / 2


def quotes_of(world):
    rng = np.random.default_rng(world["seed"])
    F, D = world["F"], world["D"]
    lo, hi = F * math.exp(world["kq"][0]), F * math.exp(world["kq"][1])
    ks = np.arange(math.ceil(lo / world["step"]) * world["step"], hi, world["step"])
    rows = []
    for K in ks:
        c = D * float(call_mp(world, mp.mpf(float(K))))
        p = c - D * (F - K)
        for t, v in (("C", c), ("P", p)):
            mid = max(0.0, v + rng.normal(0, world["noise"]) * math.sqrt(max(v, 0.01) / 5))
            half = max(0.01, world["spread"] * mid * (1 + rng.random()))
            bid, ask = max(0.0, math.floor((mid - half) * 100) / 100), math.ceil((mid + half) * 100) / 100
            rows.append(dict(K=float(K), type=t, bid=round(bid, 2), ask=round(max(ask, bid + 0.01), 2)))
    return rows


class Book:
    def __init__(self, world, rows):
        self.w = world
        self.K = sorted({r["K"] for r in rows})
        self.q = {(r["type"], r["K"]): r for r in rows}
        self.fair = {}
        for K in self.K:
            c = float(call_mp(world, mp.mpf(K)))
            self.fair[("C", K)] = c
            self.fair[("P", K)] = c - world["F"] + K

    def spread(self, i, j, side):
        F = self.w["F"]
        sold = self.K[j] if side > 0 else self.K[i]
        t = "C" if sold >= F else "P"
        return [(t, self.K[i], side), (t, self.K[j], -side)]

    def all(self):
        n = len(self.K)
        pairs = list(itertools.combinations(range(n), 2))
        for i in range(n):
            yield [("C", self.K[i], 1)]
            yield [("P", self.K[i], 1)]
            for j in range(i, n):
                yield [("P", self.K[i], 1), ("C", self.K[j], 1)]
        for i, j in pairs:
            yield self.spread(i, j, 1)
            yield self.spread(i, j, -1)
            for k, l in pairs:
                if k >= j:
                    yield self.spread(i, j, 1) + self.spread(k, l, -1)
                    yield self.spread(i, j, -1) + self.spread(k, l, 1)
            for k in range(n):
                for t in "CP":
                    for side in (1, -1):
                        yield [(t, self.K[k], 1)] + self.spread(i, j, side)

    def price(self, legs):
        net = {}
        for t, K, s in legs:
            net.setdefault((t, K), []).append(s)
        if any(len(set(v)) > 1 for v in net.values()):
            return None
        D, actual, model = self.w["D"], 0.0, 0.0
        for t, K, s in legs:
            q = self.q[(t, K)]
            if s < 0 and q["bid"] < SELL_MIN:
                return None
            actual += s * (q["ask"] if s > 0 else q["bid"]) / D
            model += s * self.fair[(t, K)]
        cost = max(actual, model)
        floor = min(float(payoff(legs, np.array([S]))[0]) for S in [0.0] + self.K)
        return cost, cost - floor, actual, actual - floor


def payoff(legs, S):
    v = np.zeros_like(S)
    for t, K, s in legs:
        v += s * (np.maximum(S - K, 0) if t == "C" else np.maximum(K - S, 0))
    return v


def cells(world, law, view, n_in, n_tail):
    lo, hi = world["kq"]
    inner = np.linspace(lo, hi, n_in + 1)
    P = view_cdf(world, law, view)
    left, right = np.linspace(quantile(world, "1e-10"), lo, n_tail + 1), np.linspace(hi, quantile(world, "0.9999999999"), n_tail + 1)
    qi, pi = np.diff(cdf_np(world, inner)), np.diff(P(inner))
    ql, qr = np.diff(cdf_np(world, left)), np.diff(cdf_np(world, right))
    pl, pr = float(P(np.array([lo]))[0]), 1 - float(P(np.array([hi]))[0])
    x = np.concatenate([(e[:-1] + e[1:]) / 2 for e in (inner, left, right)])
    p = np.concatenate([pi, ql / ql.sum() * pl, qr / qr.sum() * pr])
    return x, p, pl, pr


def best_share_np(R, p, turns=44):
    lo, hi = np.zeros(R.shape[0]), np.full(R.shape[0], CAP)
    for _ in range(turns):
        mid = (lo + hi) / 2
        up = (p * R / (1 + mid[:, None] * R)).sum(axis=1) > 0
        lo, hi = np.where(up, mid, lo), np.where(up, hi, mid)
    u = (lo + hi) / 2
    return u, (p * np.log1p(u[:, None] * R)).sum(axis=1)


def view_cdf(world, law, view):
    c, sL, sR = view
    d = BEND * law["half"]
    return lambda x: cdf_np(world, law["m"] + bend_inverse(np.asarray(x, float) - c, sL, sR, d))


def slope_of(f, x, h=2e-5):
    return (8 * (f(x + h) - f(x - h)) - (f(x + 2 * h) - f(x - 2 * h))) / (12 * h)


def growth_quad(world, law, view, legs, cost, loss, cap=TOP, stake=None):
    lo, hi = world["kq"]
    F, P = world["F"], view_cdf(world, law, view)
    kinks = sorted({math.log(K / F) for _, K, _ in legs if lo < math.log(K / F) < hi})
    edges = [lo]
    for a, b in zip([lo] + kinks, kinks + [hi]):
        edges.extend(np.linspace(a, b, max(1, int(math.ceil((b - a) / (0.2 * BEND * law["half"])))) + 1)[1:])
    x, w = rule(edges)
    p = slope_of(P, x) * w
    xs, ps = [x], [p]
    for a, b, full, part in ((quantile(world, "1e-12"), lo, law["left"], float(P(np.array([lo]))[0])), (hi, quantile(world, "0.999999999999"), law["right"], 1 - float(P(np.array([hi]))[0]))):
        x, w = rule(np.linspace(a, b, 25))
        q = pdf_np(world, x) * w
        xs.append(x)
        ps.append(q / q.sum() * part)
    x, p = np.concatenate(xs), np.concatenate(ps)
    r = (payoff(legs, F * np.exp(x)) - cost) / loss
    if stake is not None:
        return stake, float((p * np.log1p(stake * r)).sum())
    slope = lambda u: float((p * r / (1 + u * r)).sum())
    if slope(0.0) <= 0:
        return 0.0, 0.0
    u = optimize.brentq(slope, 0, cap, xtol=1e-14) if slope(cap) < 0 else cap
    return u, float((p * np.log1p(u * r)).sum())


def at_quotes(world, law, view, legs, actual, risk):
    full = growth_quad(world, law, view, legs, actual, risk)
    share, growth = growth_quad(world, law, view, legs, actual, risk, CAP)
    against = growth_quad(world, law, (law["m"], 1.0, 1.0), legs, actual, risk, stake=share)[1]
    return dict(cost=actual, loss=risk, share=share, growth=growth, full=list(full), against=against)


def mean_of(world, law, view):
    x, w = rule(np.linspace(quantile(world, "1e-13"), quantile(world, "0.9999999999999"), 121), 32)
    q = pdf_np(world, x) * w
    c, sL, sR = view
    return float((q * np.exp(c + bend_map(x - law["m"], sL, sR, BEND * law["half"]))).sum() / (q * np.exp(x)).sum())


def relative_entropy(world, law, view):
    lo, hi = world["kq"]
    P = view_cdf(world, law, view)
    x, w = rule(np.linspace(lo, hi, 161))
    p, q = slope_of(P, x), pdf_np(world, x)
    ok = p > 0
    inner = float((w[ok] * p[ok] * np.log(p[ok] / q[ok])).sum())
    pl, pr = float(P(np.array([lo]))[0]), 1 - float(P(np.array([hi]))[0])
    return inner + (pl * math.log(pl / law["left"]) if pl > 0 else 0.0) + (pr * math.log(pr / law["right"]) if pr > 0 else 0.0), pl, pr


def handles(world, law, view):
    c, sL, sR = view
    d = BEND * law["half"]
    return [world["F"] * math.exp(c + float(bend_map(q - law["m"], sL, sR, d))) for q in (law["q10"], law["m"], law["q90"])]


def slopes_from(world, law, prices):
    d = BEND * law["half"]
    c = math.log(prices[1] / world["F"])
    y = [math.log(prices[0] / world["F"]) - c, math.log(prices[2] / world["F"]) - c]
    f = lambda s: [float(bend_map(q - law["m"], s[0], s[1], d)) - t for q, t in zip((law["q10"], law["q90"]), y)]
    s = optimize.fsolve(f, [1.0, 1.0], xtol=1e-11)
    return [c, float(s[0]), float(s[1])]


def winner(world, law, view, rows):
    x, p, _, _ = cells(world, law, view, 220, 16)
    S = world["F"] * np.exp(x)
    count = len(rows)
    rows = [r for r in rows if r[4] > 1e-9]
    X = np.stack([(payoff(r[0], S) - r[1]) / r[2] for r in rows])
    u, g = best_share_np(X, p[None, :], 26)
    order = np.argsort(-g)[:48]
    x2, p2, _, _ = cells(world, law, view, 4000, 200)
    S2 = world["F"] * np.exp(x2)
    X2 = np.stack([(payoff(rows[i][0], S2) - rows[i][1]) / rows[i][2] for i in order])
    u2, g2 = best_share_np(X2, p2[None, :])
    best = order[int(np.argmax(g2))]
    legs, cost, loss, actual, risk = rows[best]
    merged = {}
    for t, K, s in legs:
        merged[(t, K)] = merged.get((t, K), 0) + s
    out = sorted(([t, K, q] for (t, K), q in merged.items() if q), key=lambda e: (e[1], e[0] == "C"))
    share, growth = growth_quad(world, law, view, legs, cost, loss, CAP)
    second = float(np.sort(g2)[-2])
    return dict(legs=out, cost=cost, loss=loss, share=share, growth=growth, runnerGrowth=second, structures=count, quoted=at_quotes(world, law, view, legs, actual, risk))


def main():
    out = []
    for world in WORLDS:
        law = law_of(world)
        rows = quotes_of(world)
        book = Book(world, rows)
        priced_all = [(legs, *priced) for legs, priced in ((legs, book.price(legs)) for legs in book.all()) if priced]
        points = [world["kq"][0] + (world["kq"][1] - world["kq"][0]) * t for t in (0.08, 0.3, 0.5, 0.62, 0.9)]
        views = []
        for shift, sL, sR in VIEWS:
            view = (law["m"] + shift * law["half"], sL, sR)
            kl, pl, pr = relative_entropy(world, law, view)
            at = np.array(points)
            ratio = [float(v) for v in slope_of(view_cdf(world, law, view), at) / pdf_np(world, at)]
            prices = handles(world, law, view)
            views.append(dict(shift=shift, sL=sL, sR=sR, prices=prices, solved=slopes_from(world, law, prices), mean=mean_of(world, law, view), kl=kl, left=pl, right=pr, ratio=ratio, winner=winner(world, law, view, priced_all)))
            print(world["name"], shift, sL, sR, round(kl, 5), views[-1]["winner"]["legs"], round(views[-1]["winner"]["growth"] / kl, 4), file=sys.stderr)
        fixed = []
        mid = len(book.K) // 2
        for legs in ([("C", book.K[mid], 1)], book.spread(mid - 1, mid + 2, 1), book.spread(1, 3, 1) + book.spread(mid + 1, mid + 3, -1)):
            priced = book.price(legs)
            if not priced:
                continue
            view = (law["m"] + 0.4 * law["half"], 0.85, 1.05)
            cost, loss, actual, risk = priced
            share, growth = growth_quad(world, law, view, legs, cost, loss)
            fixed.append(dict(legs=[[t, K, s] for t, K, s in legs], cost=cost, loss=loss, view=[0.4, 0.85, 1.05], share=share, growth=growth, quoted=at_quotes(world, law, view, legs, actual, risk)))
        out.append(dict(name=world["name"], F=world["F"], D=world["D"], T=world["T"], params=world["raw"], kq=list(world["kq"]), law=law, points=points, quotes=rows, views=views, fixed=fixed))
    me = open(os.path.abspath(__file__), "rb").read()
    doc = dict(
        provenance=dict(generator="tests/gen-view-fixtures.py", sha256=hashlib.sha256(me).hexdigest(), nature="Invented option worlds; not feed data.",
                        python=platform.python_version(), numpy=np.__version__, scipy=scipy.__version__, mpmath=mp.__version__),
        bend=BEND, slope=list(SLOPE), sellMin=SELL_MIN, cap=CAP, worlds=out)
    with open(OUT, "w") as f:
        json.dump(doc, f, separators=(",", ":"))
        f.write("\n")


main()
