import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np
import scipy
import scipy.stats as st
import statsmodels
import statsmodels.api as sm

HERE = pathlib.Path(__file__).resolve().parent


def dump(name):
    out = subprocess.run(["node", str(HERE / f"film-{name}.mjs"), "--dump"], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def digest(values, digits=9):
    return hashlib.sha256(",".join(f"{v:.{digits}f}" for v in values).encode()).hexdigest()


def write(name, body):
    body = {
        "provenance": {
            "generator": "tests/gen-films-a-fixtures.py " + name,
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "statsmodels": statsmodels.__version__,
            "nature": "statistics computed from the data the film simulates; no observation is real",
        },
        **body,
    }
    path = HERE / f"fixtures-film-{name}.json"
    path.write_text(json.dumps(body, indent=1) + "\n")
    print("wrote", path)


def ols():
    d = dump("ols")
    x, y = np.array(d["x"]), np.array(d["y"])
    fit = sm.OLS(y, sm.add_constant(x)).fit()
    a, b = fit.params

    def ssr(a1, b1):
        return float(np.sum((y - a1 - b1 * x) ** 2))

    tilts = [[t, ssr(y.mean() - (b + t) * x.mean(), b + t)] for t in (-1.7, -0.95, -0.4, 0.0, 0.31, 1.0)]
    lines = [[b1, a1, ssr(a1, b1)] for b1, a1 in ((0.0, 0.0), (0.8, 1.0), (1.4, 0.2), (float(b), float(a)))]
    slopes, slopes300 = np.array(d["slopes100"]), np.array(d["slopes300"])
    here = d["grid"].index(100)
    sxx = np.array(d["sxx"])
    levels = []
    raw = subprocess.run(["node", "-e", SAMPLES], capture_output=True, text=True, check=True, cwd=HERE)
    noise = np.array(json.loads(raw.stdout))
    for level in (0.5, 0.7, 0.8, 0.9, 0.95, 0.99):
        crit = st.t.ppf(0.5 + level / 2, 98)
        hits = 0
        for r in range(100):
            f = sm.OLS(1 + 0.8 * x + noise[r], sm.add_constant(x)).fit()
            lo, hi = f.conf_int(alpha=1 - level)[1]
            hits += int(lo <= 0.8 <= hi)
        levels.append([level, hits, float(crit)])
    write("ols", {
        "data": {"x": digest(x), "y": digest(y), "slopes100": digest(slopes)},
        "a": float(a), "b": float(b), "ssr": float(fit.ssr), "se": float(fit.bse[1]), "r2": float(fit.rsquared),
        "tilts": tilts, "lines": lines,
        "sd100": float(slopes.std(ddof=1)), "sd300": float(slopes300.std(ddof=1)),
        "sxx": sxx.tolist(),
        "ks": float(st.kstest((slopes - 0.8) * np.sqrt(sxx[here]), "norm").pvalue),
        "levels": levels,
    })


SAMPLES = """
import("./lib/film-boot.mjs").then(({ bootLight }) => {
  const { light } = bootLight(), r = light.rng("ols-7"), out = [];
  r.normals(400);
  for (let k = 0; k < 100; k++) out.push([...r.normals(400)].slice(0, 100));
  process.stdout.write(JSON.stringify(out));
});
"""


def panel():
    d = dump("panel")
    x, y = np.array(d["x"]).reshape(8, 12), np.array(d["y"]).reshape(8, 12)
    n, g, t = 96, 8, 12
    fx, fy = x.ravel(), y.ravel()
    firm = np.repeat(np.arange(g), t)
    pooled = sm.OLS(fy, sm.add_constant(fx)).fit()
    dummies = (firm[:, None] == np.arange(g)).astype(float)
    lsdv = sm.OLS(fy, np.column_stack([fx, dummies])).fit()
    between = sm.OLS(y.mean(1), sm.add_constant(x.mean(1))).fit()
    s2 = float(lsdv.ssr / (n - g - 1))
    s1 = float(t * between.ssr / (g - 2))
    keep = float(np.sqrt(s2 / s1))
    omega = s2 * np.eye(t) + (s1 - s2) / t * np.ones((t, t))
    inv = np.linalg.inv(np.kron(np.eye(g), omega))
    X = np.column_stack([np.ones(n), fx])
    cov = np.linalg.inv(X.T @ inv @ X)
    gls = cov @ X.T @ inv @ fy
    h = float((lsdv.params[0] - gls[1]) ** 2 / (lsdv.bse[0] ** 2 - cov[1, 1]))
    pulls = []
    for pull in (0.0, 0.2, 0.5, 0.63, 0.8, 1.0):
        qx = fx - pull * (np.repeat(x.mean(1), t) - fx.mean())
        qy = fy - pull * (np.repeat(y.mean(1), t) - fy.mean())
        pulls.append([pull, float(sm.OLS(qy, sm.add_constant(qx)).fit().params[1])])
    weights = []
    for lam in (0.1, 0.5, 1.0, 2.0, 6.0):
        b, w = min(1.0, lam), min(1.0, 1 / lam)
        qx = fx.mean() + b * (np.repeat(x.mean(1), t) - fx.mean()) + w * (fx - np.repeat(x.mean(1), t))
        qy = fy.mean() + b * (np.repeat(y.mean(1), t) - fy.mean()) + w * (fy - np.repeat(y.mean(1), t))
        weights.append([lam, float(sm.OLS(qy, sm.add_constant(qx)).fit().params[1])])
    lifts = []
    for lift in (-2.0, 1.5, 3.5):
        q = y.copy()
        q[d["own"]] += lift
        lifts.append([lift, float(sm.OLS(q.ravel(), sm.add_constant(fx)).fit().params[1]), float(sm.OLS(q.ravel(), np.column_stack([fx, dummies])).fit().params[0])])
    moves = []
    for move in (-2.5, -0.7, 1.2):
        q = fy.copy()
        q[d["mine"]] += move
        f = sm.OLS(q, np.column_stack([fx, dummies])).fit()
        moves.append([move, float(f.params[0]), float(st.t.ppf(0.975, n - g - 1) * f.bse[0])])
    write("panel", {
        "data": {"x": digest(fx), "y": digest(fy)},
        "pooled": float(pooled.params[1]), "within": float(lsdv.params[0]), "se": float(lsdv.bse[0]), "between": float(between.params[1]),
        "random": float(gls[1]), "seRandom": float(np.sqrt(cov[1, 1])), "keep": keep, "s2": s2, "s1": s1, "df": n - g - 1,
        "hausman": h, "p": float(st.chi2.sf(h, 1)), "pulls": pulls, "weights": weights, "lifts": lifts, "moves": moves,
        "half": float(st.t.ppf(0.975, n - g - 1) * lsdv.bse[0]),
    })


FILMS = {"ols": ols, "panel": panel}
for name in sys.argv[1:] or FILMS:
    FILMS[name]()
