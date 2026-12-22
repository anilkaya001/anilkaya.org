import hashlib
import json
import pathlib
import platform

import numpy as np
import scipy
import statsmodels
import statsmodels.api as sm
from scipy import integrate, linalg, optimize, special, stats
from statsmodels.tsa.stattools import acf
from statsmodels.tsa.vector_ar.var_model import VARProcess

HERE = pathlib.Path(__file__).resolve()
OUT = HERE.parent / "fixtures-quiz-art.json"
rng = np.random.default_rng(20261222)

A = np.array([[0.86, -0.42], [0.36, 0.72]])
S = np.array([[1.0, 0.55], [0.55, 1.0]])
STEPS = 16


def lines():
    out = []
    for n in (12, 54, 92, 400):
        x = np.sort(rng.uniform(0, 6, n))
        y = rng.normal(1.5, 1) + rng.normal(0.4, 0.5) * x + (0.1 + 0.2 * x) * rng.standard_normal(n)
        fit = sm.OLS(y, sm.add_constant(x)).fit()
        out.append({"x": x.tolist(), "y": y.tolist(), "level": fit.params[0], "slope": fit.params[1]})
    return out


def within():
    out = []
    for groups, size in ((5, 11), (8, 4), (3, 40)):
        g = np.repeat(np.arange(groups), size)
        x = 1.6 * g + rng.normal(0, 0.6, g.size)
        y = 9 - 2 * g + 0.8 * (x - 1.6 * g) + rng.normal(0, 0.25, g.size)
        dummies = (g[:, None] == np.arange(groups)).astype(float)
        fit = sm.OLS(y, np.column_stack([x, dummies])).fit()
        pooled = sm.OLS(y, sm.add_constant(x)).fit()
        out.append({"g": g.tolist(), "x": x.tolist(), "y": y.tolist(), "within": fit.params[0], "pooled": pooled.params[1]})
    return out


def responses():
    first = VARProcess(A[None], np.zeros(2), S).orth_ma_rep(maxn=STEPS)
    turn = np.array([[0, 1], [1, 0]])
    other = VARProcess((turn @ A @ turn)[None], np.zeros(2), turn @ S @ turn).orth_ma_rep(maxn=STEPS)
    return {"first": first.tolist(), "second": [(turn @ m @ turn).tolist() for m in other]}


def crossings():
    out = []
    for m in (3, 4, 7):
        angle = 0.3 + np.pi * np.arange(m) / m
        rows = np.column_stack([np.cos(angle), np.sin(angle), rng.uniform(-0.13, 0.13, m)])
        best, *_ = linalg.lstsq(rows[:, :2], rows[:, 2])
        out.append({"rows": rows.tolist(), "best": best.tolist()})
    return out


def rates():
    out = []
    for n in (12, 40, 300):
        x = rng.exponential(1 / 1.4, n)
        top = optimize.minimize_scalar(lambda t: -stats.expon(scale=1 / t).logpdf(x).sum(), bounds=(1e-3, 50), method="bounded", options={"xatol": 1e-13})
        out.append({"x": x.tolist(), "best": 1 / x.mean(), "searched": top.x})
    return out


def beliefs():
    out = []
    grid = np.linspace(-30, 30, 400001)
    for m, s, avg, se in ((-1.05, 1.0, 1.25, 0.5666666666666667), (0.0, 2.0, 3.0, 0.4), (1.5, 0.3, -0.7, 1.1), (0.2, 1.0, 0.2, 1.0)):
        density = stats.norm.pdf(grid, m, s) * stats.norm.pdf(grid, avg, se)
        density /= integrate.simpson(density, x=grid)
        mean = integrate.simpson(grid * density, x=grid)
        out.append({"m": m, "s": s, "avg": avg, "se": se, "mean": mean, "sd": float(np.sqrt(integrate.simpson((grid - mean) ** 2 * density, x=grid)))})
    return out


def pools():
    out = []
    for n in (3, 40, 72):
        se = rng.uniform(0.3, 0.65, n)
        e = rng.normal(0.62, 0.62, n) + se * rng.standard_normal(n)
        fit = sm.WLS(e, np.ones(n), weights=1 / se**2).fit()
        out.append({"e": e.tolist(), "se": se.tolist(), "mean": fit.params[0]})
    return out


def memories():
    out = []
    for n, a in ((60, 0.3), (200, 0.7), (200, -0.5)):
        y = np.zeros(n)
        for t in range(1, n):
            y[t] = a * y[t - 1] + rng.standard_normal()
        out.append({"y": y.tolist(), "acf": acf(y, nlags=20, adjusted=False, fft=False).tolist()})
    return out


z = np.linspace(-6, 6, 97)
roots = np.linalg.eigvals(A)
body = {
    "provenance": {
        "generator": HERE.name,
        "sha256": hashlib.sha256(HERE.read_bytes()).hexdigest(),
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "statsmodels": statsmodels.__version__,
        "nature": "synthetic, seeded, no observed data",
    },
    "lines": lines(),
    "within": within(),
    "var": {"A": A.tolist(), "S": S.tolist(), "roots": [[r.real, abs(r.imag)] for r in roots], "modulus": float(abs(roots[0])), **responses()},
    "crossings": crossings(),
    "rates": rates(),
    "curves": {"z": z.tolist(), "logistic": special.expit(z).tolist(), "slope": (special.expit(z) * special.expit(-z)).tolist(), "density": stats.norm.pdf(z).tolist()},
    "ar": {"coefficient": 0.82, "sd": [float(np.sqrt(sum(0.82 ** (2 * j) for j in range(k)))) for k in range(15)], "closed": [float(np.sqrt((1 - 0.82 ** (2 * k)) / (1 - 0.82 ** 2))) for k in range(15)]},
    "tail": {"p": 0.01, "z": float(-stats.norm.ppf(0.01))},
    "beliefs": beliefs(),
    "pools": pools(),
    "memories": memories(),
}
OUT.write_text(json.dumps(body, separators=(",", ":")) + "\n")
print(OUT.name, OUT.stat().st_size)
