import hashlib
import json
import pathlib
import subprocess
import sys

import mpmath
import numpy as np
import scipy
import scipy.optimize as so
import scipy.stats as st
import statsmodels
import statsmodels.api as sm
from statsmodels.tsa.api import VAR

HERE = pathlib.Path(__file__).resolve().parent


def dump(name):
    out = subprocess.run(["node", str(HERE / f"film-{name}.mjs"), "--dump"], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def digest(values, digits=9):
    return hashlib.sha256(",".join(f"{v + 0.0:.{digits}f}" for v in values).encode()).hexdigest()


def plain(v):
    if isinstance(v, dict):
        return {k: plain(q) for k, q in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [plain(q) for q in v]
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating, mpmath.mpf)):
        return float(v)
    return v


def write(name, body):
    body = {
        "provenance": {
            "generator": "tests/gen-films-b-fixtures.py " + name,
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "statsmodels": statsmodels.__version__,
            "mpmath": mpmath.__version__,
            "nature": "statistics computed from the data the film simulates; no observation is real",
        },
        **plain(body),
    }
    path = HERE / f"fixtures-film-{name}.json"
    path.write_text(json.dumps(body, indent=1) + "\n")
    print("wrote", path)


def did():
    d = dump("did")
    g, y = np.array(d["g"]), np.array(d["y"])
    n, t = y.shape
    law, crit = d["law"], st.t.ppf(0.975, n - 2)
    a, b = y[g == 1].mean(0), y[g == 0].mean(0)

    def twice(change):
        f = sm.OLS(change, sm.add_constant(g.astype(float))).fit(cov_type="HC2")
        return [f.params[1], f.bse[1], f.params[1] - crit * f.bse[1], f.params[1] + crit * f.bse[1]]

    def panel(values, on, interact=None):
        m = values.shape[1]
        shop = np.kron(np.eye(n), np.ones((m, 1)))
        when = np.kron(np.ones((n, 1)), np.eye(m))[:, 1:]
        treat = np.kron(g[:, None], on)
        f = sm.OLS(values.ravel(), np.column_stack([treat, shop, when])).fit()
        k = treat.shape[1]
        c = sm.OLS(values.ravel(), np.column_stack([treat, shop, when])).fit(cov_type="cluster", cov_kwds={"groups": np.repeat(np.arange(n), m), "use_correction": False})
        return f.params[:k], c.bse[:k]

    dates, fixed, clustered = [], [], []
    for date in range(1, law + 1):
        end = t if date == law else law
        dates.append(twice(y[:, date:end].mean(1) - y[:, :date].mean(1)))
        coef, se = panel(y[:, :end], (np.arange(end) >= date).astype(float)[:, None])
        fixed.append(coef[0])
        clustered.append(se[0] * np.sqrt(40 / 39))
    others = [q for q in range(t) if q != law - 1]
    event, _ = panel(y, np.eye(t)[:, others])
    quarters = [[0.0] * 4 if q == law - 1 else twice(y[:, q] - y[:, law - 1]) for q in range(t)]
    gap = (a[:law] - b[:law]).mean()
    bends = []
    for bend in (-6.0, -2.5, 0.0, 1.4, 3.0, 7.0):
        path = b + gap + np.where(np.arange(t) >= law, bend * (np.arange(t) - law + 1) / (t - law), 0)
        bends.append([bend, (a[law:] - path[law:]).mean()])
    write("did", {
        "data": digest(y.ravel(), 1), "a": a, "b": b, "crit": crit, "gap": gap, "stray": np.abs(a[:law] - b[:law] - gap).max(),
        "gainA": a[law:].mean() - a[:law].mean(), "gainB": b[law:].mean() - b[:law].mean(),
        "walk": [[a[law:k].mean() - a[:law].mean(), b[law:k].mean() - b[:law].mean()] for k in range(law + 1, t + 1)],
        "dates": dates, "fixed": fixed, "clustered": clustered, "quarters": quarters, "event": event, "bends": bends,
        "even": so.brentq(lambda q: np.interp(q, [x for x, _ in bends], [e for _, e in bends]), 1.4, 7.0),
    })


def var():
    d = dump("var")
    y = np.array(d["y"]).reshape(-1, 3)
    h = d["h"]
    fit = VAR(y).fit(1, trend="c")
    c, coef = fit.params[0], fit.params[1:].T
    root = np.linalg.cholesky(fit.sigma_u)
    irf = fit.irf(h).orth_irfs
    share = fit.fevd(h).decomp
    lags = [np.corrcoef(y[: len(y) - k, 0], y[k:, 2])[0, 1] for k in range(13)]
    known = [1 - fit.resid[:, i].var() / y[1:, i].var() for i in range(3)]
    picks = np.array(d["picks"]).reshape(d["draws"], -1)
    rate = np.empty((d["draws"], 3, h + 1))
    for q, pick in enumerate(picks):
        new = np.empty_like(y)
        new[0] = y[0]
        for t in range(1, len(y)):
            new[t] = c + coef @ new[t - 1] + fit.resid[pick[t - 1]]
        again = VAR(new).fit(1, trend="c")
        rate[q] = again.irf(h).orth_irfs[:, :, 2].T
    fans = {str(m): [[np.quantile(rate[:m, i, k], p) for p in (0.025, 0.25, 0.5, 0.75, 0.975)] for i in range(3) for k in range(h + 1)] for m in (25, 1000)}
    below = 0
    while below < h and np.quantile(rate[:, 0, below + 1], 0.975) < 0:
        below += 1
    write("var", {
        "data": digest(y.ravel(), 2), "c": c, "A": coef, "S": fit.sigma_u, "P": root, "moduli": np.abs(np.linalg.eigvals(coef)),
        "irf": irf.reshape(h + 1, 9), "shares": np.transpose(share, (1, 0, 2)).reshape(h, 9), "echoes": lags, "known": known,
        "forecast": (c + y[:-1] @ coef.T)[:, 0], "first": rate[:3].reshape(3, -1), "fans": fans, "below": below,
        "low": int(np.argmin(irf[:, 0, 2])),
    })


def logit():
    d = dump("logit")
    hours, y = np.array(d["h"]), np.array(d["y"])
    X = sm.add_constant(hours)
    fit, twin, line = sm.Logit(y, X).fit(disp=0, tol=1e-14, maxiter=100), sm.Probit(y, X).fit(disp=0, tol=1e-14, maxiter=100), sm.OLS(y, X).fit()
    grid = np.linspace(0, 12, 1201)
    G = sm.add_constant(grid)
    apart = np.abs(fit.predict(G) - twin.predict(G)).max()
    mid = -fit.params[0] / fit.params[1]
    curves = []
    for b in (0.0, 0.4, 1.0, float(fit.params[1]), 2.2, 4.0):
        curves.append([b, float(sm.Logit(y, X).loglike(np.array([-b * mid, b])))])
    points = [[q, float(line.predict([[1, q]])[0]), float(fit.predict([[1, q]])[0]), float(twin.predict([[1, q]])[0]), float(fit.params[1] * st.logistic.pdf(fit.params[0] + fit.params[1] * q))] for q in (0.0, 1.3, 4.0, 5.4, 7.4, 9.9, 10.5, 12.0)]
    inside = line.predict(X)
    cuts = np.arange(121) / 10
    missed = ((hours[None, :] >= cuts[:, None]) != (y == 1)).sum(1)
    write("logit", {
        "cuts": [[float(cuts[k]), int(missed[k])] for k in (0, 25, 40, 47, 53, 62, 90, 120)], "best": [float(cuts[missed.argmin()]), int(missed.min())],
        "data": digest(hours, 1) + digest(y, 0), "passed": int(y.sum()), "line": line.params, "logit": fit.params, "probit": twin.params, "top": fit.llf, "mid": mid,
        "apart": apart, "over": int(((inside > 1) | (inside < 0)).sum()), "average": fit.get_margeff(at="overall").margeff[0], "curves": curves, "points": points,
        "chances": np.where(y == 1, fit.predict(X), 1 - fit.predict(X)),
    })


def mle():
    d = dump("mle")
    x = np.array(d["x"])
    n = d["n"]
    first = x[:n]
    mpmath.mp.dps = 60

    def height(m, w, v=first):
        return float(st.norm.logpdf(v, m, w).sum())

    def zeros(m, w):
        product = mpmath.mpf(1)
        for q in first:
            product *= mpmath.npdf(mpmath.mpf(repr(float(q))), m, w)
        return int(mpmath.floor(-mpmath.log10(product)))

    best = st.norm.fit(first)
    levels = [[m, w, height(m, w), zeros(m, w)] for m, w in ((496.5, 4.0), (500.0, 2.4), (505.0, 2.9), tuple(map(float, best)), (508.0, 7.0), (494.0, 2.7))]

    def exact(p):
        m, s = p
        return sum(-(mpmath.mpf(repr(float(q))) - m) ** 2 / (2 * mpmath.exp(2 * s)) - s - mpmath.log(2 * mpmath.pi) / 2 for q in first)

    def slope(m, s):
        f = lambda a, b: exact((a, b))
        return (mpmath.matrix([mpmath.diff(f, (m, s), (1, 0)), mpmath.diff(f, (m, s), (0, 1))]),
                mpmath.matrix([[mpmath.diff(f, (m, s), (2, 0)), mpmath.diff(f, (m, s), (1, 1))], [mpmath.diff(f, (m, s), (1, 1)), mpmath.diff(f, (m, s), (0, 2))]]))

    ways = []
    for start in ((500.0, 2.4), (505.0, 3.4), (499.0, 3.0)):
        m, s, way = mpmath.mpf(start[0]), mpmath.log(mpmath.mpf(start[1])), []
        for _ in range(5):
            grad, hess = slope(m, s)
            up = hess[0, 0] < 0 and mpmath.det(hess) > 0
            way.append([m, mpmath.exp(s), exact((m, s)), bool(up)])
            if not up:
                break
            move = mpmath.lu_solve(hess, -grad)
            m, s = m + move[0], s + move[1]
        ways.append(way)
    lost = []
    for m, w in ((498.0, 2.1), (506.5, 2.1), (502.0, 7.0), (502.4, 4.8), (502.4, 5.0)):
        _, hess = slope(mpmath.mpf(m), mpmath.log(mpmath.mpf(w)))
        lost.append([m, w, bool(hess[0, 0] < 0 and mpmath.det(hess) > 0)])
    cut = st.chi2.ppf(0.95, 1) / 2
    sure = []
    for k in (25, 40, 100, 250, 400):
        v = x[:k]
        m, w = st.norm.fit(v)

        def ridge(q):
            return -so.minimize_scalar(lambda s: -st.norm.logpdf(v, q, np.exp(s)).sum(), bounds=(-1, 3.5), method="bounded", options={"xatol": 1e-12}).fun

        top = ridge(m)
        half = so.brentq(lambda q: ridge(m + q) - top + cut, 1e-6, 5, xtol=1e-13)
        cover = 2 * st.t.cdf(np.sqrt((k - 1) * (np.exp(2 * cut / k) - 1)), k - 1) - 1
        sure.append([k, m, w, half, cover])
    write("mle", {"data": digest(x, 1), "centre": best[0], "width": best[1], "top": height(*best), "levels": levels, "ways": ways, "lost": lost, "cut": cut, "sure": sure})


FILMS = {"did": did, "var": var, "logit": logit, "mle": mle}
for name in sys.argv[1:] or FILMS:
    FILMS[name]()
