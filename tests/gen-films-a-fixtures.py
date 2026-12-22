import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np
import scipy
import scipy.interpolate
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
    path = HERE / ("fixtures-light.json" if name == "light" else f"fixtures-film-{name}.json")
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


def node(code):
    raw = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True, cwd=HERE)
    return json.loads(raw.stdout)


GHOSTS = """
import("./lib/film-boot.mjs").then(({ bootLight }) => {
  const { light } = bootLight(), r = light.rng("foundations-337"), out = [];
  for (let i = 0; i < 9000; i++) r.expo();
  for (let g = 0; g < 100; g++) { const w = []; for (let i = 0; i < 2000; i++) w.push(Number((5 * r.expo()).toPrecision(15))); out.push(w); }
  process.stdout.write(JSON.stringify(out));
});
"""


def foundations():
    d = dump("foundations")
    wait, own, picks, at = np.array(d["wait"]), np.array(d["own"]), np.array(d["picks"]).reshape(1000, 30), np.array(d["at"])
    lots = wait.reshape(300, 30)
    sizes = []
    for n in (1, 2, 5, 12, 30):
        m = lots[:, :n].mean(axis=1)
        sizes.append([n, float(m.mean()), float(m.std(ddof=1)), float(5 / np.sqrt(n))])
    laws = [[n, float(v), float(st.gamma.pdf(v, a=n, scale=5 / n))] for n in (1, 2, 5, 30) for v in (0.4, 2.2, 5.0, 6.7, 9.3)]
    ghosts = np.array(node(GHOSTS))
    running = np.cumsum(ghosts, axis=1) / np.arange(1, 2001)
    ours = np.cumsum(wait[:2000]) / np.arange(1, 2001)
    stops = []
    for i in (0, 7, 19, 30, 44):
        n = int(at[i])
        half = 1.96 * 5 / np.sqrt(n)
        stops.append([i, n, float(ours[n - 1]), float(half), int(np.sum(np.abs(running[:, n - 1] - 5) <= half))])
    boot = picks @ own / 30
    fars = []
    for far in (0.0, 4.0, 11.5, 20.0):
        q = own.copy()
        q[0] = far
        b = picks @ q / 30
        fars.append([far, float(b.std(ddof=1)), float(q.mean()), float(q.std(ddof=1) / np.sqrt(30))])
    write("foundations", {
        "data": {"wait": digest(wait), "ghosts": digest(running[:, at - 1].ravel()), "boot": digest(boot)},
        "first": float(wait[0]), "longer": [[q, float(st.expon.sf(q, scale=5))] for q in (0.0, 2.5, 8.0, 14.0, 25.0)], "average": float(wait.mean()), "median": float(np.median(wait)), "long": int(np.sum(wait >= 28)),
        "exponential": float(st.kstest(wait, "expon", args=(0, 5)).pvalue),
        "sizes": sizes, "laws": laws, "stops": stops, "critical": float(st.norm.ppf(0.975)),
        "boot": float(boot.std(ddof=1)), "boot30": float(boot[:30].std(ddof=1)), "formula": float(own.std(ddof=1) / np.sqrt(30)), "truth": float(5 / np.sqrt(30)), "ours": float(own.mean()),
        "even": float(st.chisquare(picks.sum(axis=0)).pvalue), "rows": [int(picks.sum(axis=1).min()), int(picks.sum(axis=1).max())], "fars": fars,
    })


DRAWS = """
import("./lib/film-boot.mjs").then(({ bootLight }) => {
  const { light } = bootLight(), r = light.rng("iv-55"), out = [];
  for (let k = 0; k < 25; k++) { const w = []; for (let i = 0; i < 600; i++) w.push(r.normal()); out.push(w); }
  process.stdout.write(JSON.stringify(out));
});
"""


def iv2sls():
    from statsmodels.sandbox.regression.gmm import IV2SLS

    d = dump("iv2sls")
    x, y, z, u, v = (np.array(d[k], dtype=float) for k in ("x", "y", "z", "u", "v"))
    szv, sze = np.array(d["szv"]), np.array(d["sze"])
    n = 200
    one = np.ones(n)
    plain = sm.OLS(y, np.column_stack([one, x])).fit()
    stage = sm.OLS(x, np.column_stack([one, z])).fit()
    two = sm.OLS(y, np.column_stack([one, stage.fittedvalues])).fit()
    iv = IV2SLS(y, np.column_stack([one, x]), np.column_stack([one, z])).fit()
    ties = [[t, float(sm.OLS(y + (t - 1.2) * u, np.column_stack([one, x])).fit().params[1])] for t in (-0.4, 0.0, 0.5, 1.2, 1.6)]
    folds = []
    for q in (0.0, 0.2, 0.55, 0.8, 1.0):
        gx, gy = np.where(z == 1, x[z == 1].mean(), x[z == 0].mean()), np.where(z == 1, y[z == 1].mean(), y[z == 0].mean())
        folds.append([q, float(sm.OLS(y + q * (gy - y), np.column_stack([one, x + q * (gx - x)])).fit().params[1])])
    draws = np.array(node(DRAWS)).reshape(25, n, 3)
    a, s, e = draws[:, :, 0], draws[:, :, 0] + 0.9 * draws[:, :, 1], 0.6 * draws[:, :, 2]
    weak = []
    for pi in (2.0, 1.0, 0.24, 0.0):
        est = 0.3 + sze / (pi * n / 4 + szv)
        some = []
        for k in range(25):
            xk = 12 + pi * z + s[k]
            yk = 0.3 * xk + 1.2 * a[k] + e[k]
            some.append(float(IV2SLS(yk, np.column_stack([one, xk]), np.column_stack([one, z])).fit().params[1]))
        first = sm.OLS(12 + pi * z + v, np.column_stack([one, z])).fit()
        var = 1 + 0.81 + pi ** 2 * z.var()
        weak.append([pi, float(np.median(est)), int(np.sum((est < -0.5) | (est >= 1.5))), float(first.tvalues[1] ** 2), float(0.3 + 1.2 / var), some])
    write("iv2sls", {
        "data": {"x": digest(x), "y": digest(y), "u": digest(u)},
        "plain": float(plain.params[1]), "gap": float(u[z == 1].mean() - u[z == 0].mean()), "jump": float(stage.params[1]), "F": float(stage.fvalue),
        "two": float(two.params[1]), "iv": float(iv.params[1]), "se": float(iv.bse[1]), "ties": ties, "folds": folds, "weak": weak, "halves": [int(np.sum(z == 0)), int(np.sum(z == 1))],
    })


def xmur(text):
    mask = 0xFFFFFFFF
    h = (1779033703 ^ len(text)) & mask
    for c in text:
        h = ((h ^ ord(c)) * 3432918353) & mask
        h = ((h << 13) | (h >> 19)) & mask
    while True:
        h = ((h ^ (h >> 16)) * 2246822507) & mask
        h = ((h ^ (h >> 13)) * 3266489909) & mask
        h ^= h >> 16
        yield h


def small_fast(seed):
    mask = 0xFFFFFFFF
    words = xmur(seed)
    a, b, c, d = (next(words) for _ in range(4))
    n = 0
    while True:
        t = (a + b + d) & mask
        d = (d + 1) & mask
        a = b ^ (b >> 9)
        b = (c + (c << 3)) & mask
        c = ((c << 21) | (c >> 11)) & mask
        c = (c + t) & mask
        n += 1
        if n > 16:
            yield t / 4294967296


def half_up(text, digits):
    from decimal import ROUND_HALF_UP, Decimal

    q = Decimal(text).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)
    body = f"{abs(q):,.{digits}f}"
    return ("\u2212" if q < 0 else "") + body


def light():
    import math

    rng = np.random.default_rng(20261222)
    streams = {}
    for seed in ("ols-7", "a", "Light 12"):
        u = small_fast(seed)
        first = [next(u) for _ in range(6)]
        u = small_fast(seed)
        pairs = []
        for _ in range(3):
            r, t = math.sqrt(-2 * math.log(1 - next(u))), 2 * math.pi * next(u)
            pairs += [r * math.cos(t), r * math.sin(t)]
        streams[seed] = [first, pairs]
    xs = [-7.5, -3.1, -1.0, -0.2, 0.0, 0.4, 1.2815, 1.96, 2.9999, 3.0, 4.4, 8.0]
    x = rng.normal(size=40)
    w = rng.normal(size=40)
    y = 1.5 - 0.7 * x + 0.3 * w + rng.normal(scale=0.4, size=40)
    one = sm.OLS(y, sm.add_constant(x)).fit()
    two = sm.OLS(y, np.column_stack([np.ones(40), x, w])).fit()
    A = rng.normal(size=(5, 5))
    b = rng.normal(size=5)
    v = rng.gamma(2.0, size=120)
    q75, q25 = np.percentile(v, [75, 25])
    bw = 0.9 * min(v.std(ddof=1), (q75 - q25) / 1.34) * len(v) ** -0.2
    grid = np.linspace(-1, 9, 41)
    kde = [float(np.mean(st.norm.pdf((g - v) / bw)) / bw) for g in grid]
    knots = np.array([[0.0, 0.0], [1.0, 0.4], [2.5, 0.5], [3.0, 2.2], [4.5, 2.3], [6.0, 1.0]])
    pchip = scipy.interpolate.PchipInterpolator(knots[:, 0], knots[:, 1])
    fine = np.linspace(0, 6, 61)
    inner = [[int(i), float(pchip(f))] for i, f in enumerate(fine) if 1.0 <= f <= 4.5]
    figures = []
    for text in ("1.005", "2.675", "-0.004", "0", "0.5", "-0.5", "1234567.891", "999.995", "1e-7", "-1e-9", "123456789012", "0.045", "-116.849999", "5e21", "0.1", "73.5"):
        for digits in (0, 1, 2, 3):
            figures.append([float(text), digits, half_up(repr(float(text)), digits)])
    s = (np.arange(260) + 0.5) * 45 / 260
    heading = 138 + 222 * st.norm.cdf((s - 9.4) / 4.6) - 184 * st.norm.cdf((s - 20.4) / 1.55) + 220 * st.norm.cdf((s - 33) / 6)
    X = np.concatenate([[0], np.cumsum(np.cos(np.radians(heading)))]) * 45 / 260
    Y = -np.concatenate([[0], np.cumsum(np.sin(np.radians(heading)))]) * 45 / 260
    k = 18 / (Y.max() - Y.min())
    letter = [[float((X[i] - (X.min() + X.max()) / 2) * k), float((Y[i] - (Y.min() + Y.max()) / 2) * k)] for i in range(0, 261, 20)]
    eyes = []
    for yaw, pitch, dist, fov in ((0.0, 0.5, 4.0, 3.2), (0.7, 0.2, 5.0, 2.4), (-1.1, 1.2, 3.4, 3.0)):
        Ry = np.array([[np.cos(yaw), 0, -np.sin(yaw)], [0, 1, 0], [np.sin(yaw), 0, np.cos(yaw)]])
        Rx = np.array([[1, 0, 0], [0, np.cos(pitch), np.sin(pitch)], [0, -np.sin(pitch), np.cos(pitch)]])
        for P in ((0.2, 0.1, -0.4), (-1.0, 0.8, 0.9)):
            u = Rx @ Ry @ np.array(P)
            scale = fov / (dist + u[2])
            eyes.append([[yaw, pitch, dist, fov], list(P), [300 + 50 * float(u[0] * scale), 200 - 50 * float(u[1] * scale), float(scale)]])
    write("light", {
        "streams": streams,
        "normal": [[q, float(st.norm.pdf(q)), float(st.norm.cdf(q)), float(st.norm.sf(q))] for q in xs],
        "student": [[t, df, float(st.t.cdf(t, df) - st.t.cdf(-t, df))] for t in (0.0, 0.3, 1.0, 2.2, 6.0) for df in (1, 2, 3, 8, 87, 98)],
        "critical": [[level, df, float(st.t.ppf(0.5 + level / 2, df))] for level in (0.1, 0.5, 0.9, 0.95, 0.99, 0.999) for df in (1, 2, 5, 87, 98, 300)],
        "chi2": [[c, k2, float(st.chi2.sf(c, k2))] for c in (0.1, 1.0, 3.84, 12.0, 189.0) for k2 in (1, 2, 3, 4, 7, 10)],
        "sample": {"x": x.tolist(), "w": w.tolist(), "y": y.tolist()},
        "one": {"a": float(one.params[0]), "b": float(one.params[1]), "se": float(one.bse[1]), "seA": float(one.bse[0]), "ssr": float(one.ssr), "r2": float(one.rsquared)},
        "two": {"b": two.params.tolist(), "se": two.bse.tolist(), "ssr": float(two.ssr)},
        "system": {"A": A.tolist(), "y": b.tolist(), "x": np.linalg.solve(A, b).tolist()},
        "values": v.tolist(), "quantiles": [[p, float(np.quantile(v, p))] for p in (0, 0.1, 0.25, 0.5, 0.77, 1)],
        "spread": [float(v.mean()), float(v.var(ddof=1)), float(v.std(ddof=1)), float(bw)], "kde": kde,
        "knots": knots.tolist(), "inner": inner, "figures": figures, "letter": letter, "eyes": eyes,
    })


FILMS = {"light": light, "ols": ols, "panel": panel, "foundations": foundations, "iv2sls": iv2sls}
for name in sys.argv[1:] or FILMS:
    FILMS[name]()
