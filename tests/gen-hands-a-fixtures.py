import hashlib
import json
import pathlib
import subprocess
import sys
import warnings

import numpy as np
import pandas as pd
import scipy
import scipy.stats as st
import statsmodels
import statsmodels.api as sm
from statsmodels.tsa.regime_switching.markov_regression import MarkovRegression

warnings.filterwarnings("ignore")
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
    if isinstance(v, np.bool_):
        return bool(v)
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, np.floating):
        return float(v)
    return v


def write(name, nature, body):
    body = {
        "provenance": {
            "generator": "tests/gen-hands-a-fixtures.py " + name,
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "statsmodels": statsmodels.__version__,
            "nature": nature,
        },
        **plain(body),
    }
    path = HERE / f"fixtures-film-{name}.json"
    path.write_text(json.dumps(body, indent=1) + "\n")
    print("wrote", path)


def printed_studies(luck, truth, gate):
    est = truth + luck
    lit = est[np.abs(est) >= gate]
    return [truth, lit.size, (lit < 0).sum(), np.abs(lit).mean()]


def lesson_filter(d, c):
    up, down = st.norm.cdf(d - c), st.norm.cdf(-d - c)
    size = d * (up - down) + st.norm.pdf(d - c) + st.norm.pdf(d + c)
    return [d, up + down, size / (up + down), down / (up + down)]


def insurance():
    d = sm.datasets.randhie.load_pandas().data
    y = d["mdvis"].to_numpy(float)
    free = ((d["lncoins"] == 0) & (d["idp"] == 0)).to_numpy()
    plan = d[["lncoins", "idp", "lpi", "fmde"]]
    family = (plan != plan.shift()).any(axis=1).cumsum().to_numpy()

    def effect(rest):
        v, f = y[rest], free[rest]
        a, b, p = v[f], v[~f], f.mean()
        pull = np.where(f, (v - a.mean()) / p, -(v - b.mean()) / (1 - p))
        sums = np.bincount(family[rest], pull)
        return a.mean() - b.mean(), pull, np.sqrt(sums @ sums) / len(v)

    gain, pull, se = effect(np.arange(len(y)))
    order = np.argsort(-pull, kind="stable")
    every = [effect(order[k:])[::2] for k in range(801)]
    rows = [[k, *every[k], y[order[k - 1]] if k else 0] for k in sorted({*range(0, 801, 20), 1, 2, 10, 11, 387, 388, 389, 546, 547, 551, 552, 553, 556, 557, 726, 727})]
    count = lambda v: np.bincount(v.astype(int), minlength=78)
    gone = [g < 0 for g, _ in every].index(True)
    dull = [g < 1.96 * s for g, s in every].index(True)
    turned = [g < -1.96 * s for g, s in every].index(True)
    return {"years": len(y), "free": count(y[free]), "paid": count(y[~free]), "rows": rows, "gone": gone, "dull": dull, "turned": turned,
            "stays_dull": all(g < 1.96 * s for g, s in every[dull:]), "stays_gone": all(g < 0 for g, _ in every[gone:]), "stays_turned": all(g < -1.96 * s for g, s in every[turned:]),
            "all_free": bool(free[order[:800]].all()), "first_paying": int(np.argmax(~free[order]))}


def foundations_hands():
    d = dump("foundations-hands")
    luck, gate = np.array(d["luck"]), st.norm.ppf(0.975)
    truths = sorted({*np.round(np.arange(0, 4.01, 0.1), 2), 0.05, 0.29, 1.04, 1.96, 2.35, 3.33})
    write("foundations-hands", "a thousand quantiles of the normal law, and the person-years of the RAND Health Insurance Experiment as statsmodels publishes them", {
        "gate": gate,
        "luck": digest(st.norm.ppf((np.arange(1000) + 0.5) / 1000), 7),
        "gap": float(np.abs(luck - st.norm.ppf((np.arange(1000) + 0.5) / 1000)).max()),
        "studies": [printed_studies(luck, t, gate) for t in truths],
        "lesson": [lesson_filter(t, gate) for t in truths],
        "insurance": insurance(),
    })


def bell(y, m, s):
    return np.exp(-0.5 * ((y - m) / s) ** 2) / (s * np.sqrt(2 * np.pi))


def climb(g, steps=60):
    m1, m2, s, p11, p22, first, n = -0.5, 1.0, 0.8, 0.8, 0.9, 0.5, len(g)
    for step in range(steps):
        now = [m1, m2, s, p11, p22, first]
        f = np.column_stack([bell(g, m1, s), bell(g, m2, s)])
        P = np.array([[p11, 1 - p11], [1 - p22, p22]])
        ahead, scale, back = np.zeros((n, 2)), np.zeros(n), np.ones((n, 2))
        for t in range(n):
            v = (np.array([first, 1 - first]) if t == 0 else ahead[t - 1] @ P) * f[t]
            scale[t] = v.sum()
            ahead[t] = v / scale[t]
        for t in range(n - 2, -1, -1):
            back[t] = P @ (f[t + 1] * back[t + 1]) / scale[t + 1]
        w = ahead * back
        if step == steps - 1:
            return now, np.log(scale).sum(), ahead[:, 0], w[:, 0]
        pairs = sum(np.outer(ahead[t], f[t + 1] * back[t + 1]) * P / scale[t + 1] for t in range(n - 1))
        first, p11, p22 = w[0, 0], pairs[0, 0] / pairs[0].sum(), pairs[1, 1] / pairs[1].sum()
        m1, m2 = w[:, 0] @ g / w[:, 0].sum(), w[:, 1] @ g / w[:, 1].sum()
        s = np.sqrt((w[:, 0] @ (g - m1) ** 2 + w[:, 1] @ (g - m2) ** 2) / n)


def chances(g, par):
    m1, m2, s, p11, p22, first = par
    model = MarkovRegression(g, k_regimes=2, trend="c", switching_trend=True, switching_variance=False)
    model.initialize_known(np.array([first, 1 - first]))
    params = np.array([p11, 1 - p22, m1, m2, s ** 2])
    out = model.smooth(params)
    return np.asarray(out.filtered_marginal_probabilities)[:, 0], np.asarray(out.smoothed_marginal_probabilities)[:, 0]


RECESSIONS = [(1960.25, 1961.0), (1970.0, 1970.75), (1973.75, 1975.0), (1980.0, 1980.5), (1981.5, 1982.75), (1990.5, 1991.0), (2001.25, 2001.75), (2008.0, 2009.25)]


def regimes(growth):
    d = sm.datasets.macrodata.load_pandas().data
    exact = 100 * np.log(d["realgdp"]).diff().to_numpy()[1:]
    when = (d["year"] + (d["quarter"] - 1) / 4).to_numpy()[1:]
    g, n = np.array(growth), len(growth)
    out = {}
    for name, series in (("film", g), ("file", exact)):
        par, height, live, later = climb(series)
        library = chances(series, par)
        spring = [chances(series[:t + 1], par)[1][196] for t in range(196, n)]
        out[name] = {"par": par, "height": height, "live": live, "later": later, "spring": spring,
                     "library": max(np.abs(a - b)[40:].max() for a, b in zip((live, later), library))}
    par = out["film"]["par"]
    official = [[int(round((a - when[0]) * 4)), int(round((b - when[0]) * 4))] for a, b in RECESSIONS]
    known = {str(t): chances(g[:t + 1], par)[1][max(0, t - 6):] for t in range(163, n, 3)}
    later = out["film"]["later"]
    return {"quarters": n, "first": when[0], "rounded": float(np.abs(g - exact).max()), "official": official,
            "found": int(sum((later[a:b + 1] > 0.5).any() for a, b in official)), "late": int(sum(out["film"]["live"][a] < 0.5 for a, _ in official)),
            "known": known, **out}


def unemployment():
    d = sm.datasets.macrodata.load_pandas().data
    names = ["realgdp", "realcons", "realinv", "realgovt", "realdpi", "cpi", "m1", "pop"]
    D = 100 * np.log(d[names]).diff()
    D["tbilrate"], D["unemp"], D["realint"] = d["tbilrate"].diff(), d["unemp"].diff(), d["realint"]
    L = pd.concat({lag: D.shift(lag) for lag in range(1, 7)}, axis=1)
    ok = L.notna().all(axis=1)
    X, y = L[ok].to_numpy(), D["unemp"][ok].to_numpy()
    when = (d["year"] + (d["quarter"] - 1) / 4)[ok].to_numpy()
    mu, sd = X[:136].mean(0), X[:136].std(0)
    Z, r = (X - mu) / sd, y - y[:136].mean()
    return Z[:136], r[:136], Z[136:], r[136:], when, [f"{name}, {lag} back" for lag, name in L.columns]


def homotopy(Z, r):
    n, k = Z.shape
    G, c = Z.T @ Z / n, Z.T @ r / n
    lam = np.abs(c).max()
    first = int(np.abs(c).argmax())
    on, sign, knots, last = [first], np.zeros(k), [(lam, np.zeros(k))], None
    sign[first] = np.sign(c[first])
    while True:
        A = G[np.ix_(on, on)]
        u, v = np.linalg.solve(A, c[on]), np.linalg.solve(A, sign[on])
        best, move = 0.0, None
        off = [j for j in range(k) if j not in on]
        if off:
            a0, a1 = c[off] - G[np.ix_(off, on)] @ u, G[np.ix_(off, on)] @ v
            for j, p, q in zip(off, a0, a1):
                for s in (1, -1):
                    if abs(s - q) > 1e-14:
                        at = p / (s - q)
                        if best < at < lam - 1e-12 and not (last == ("out", j) and at > lam - 1e-9):
                            best, move = at, ("in", j, s)
        for j, p, q in zip(on, u, v):
            if abs(q) > 1e-14:
                at = p / q
                if best < at < lam - 1e-12 and not (last == ("in", j) and at > lam - 1e-9):
                    best, move = at, ("out", j, 0)
        b = np.zeros(k)
        b[on] = u - best * v
        lam = best
        knots.append((lam, b))
        if move is None:
            return knots
        if move[0] == "in":
            on.append(move[1])
        else:
            on.remove(move[1])
        sign[move[1]] = move[2]
        last = move[:2]


def penalty_path():
    Z, r, Z1, r1, when, names = unemployment()
    knots, share = homotopy(Z, r), lambda A, y, b: 1 - ((y - A @ b) ** 2).sum() / (y ** 2).sum()
    early = [share(Z, r, b) for _, b in knots]
    assert np.diff(early).min() > 0

    def at(fit):
        for (l0, b0), (l1, b1), e0, e1 in zip(knots, knots[1:], early, early[1:]):
            if e0 <= fit <= e1:
                lo, hi = 0.0, 1.0
                for _ in range(90):
                    mid = (lo + hi) / 2
                    lo, hi = (mid, hi) if share(Z, r, b0 + mid * (b1 - b0)) < fit else (lo, mid)
                return l0 + lo * (l1 - l0), b0 + lo * (b1 - b0)

    stops, worst = [], 0.0
    for f in range(79):
        lam, b = knots[0] if f == 0 else knots[-1] if f == 78 else at(f / 100)
        slope = Z.T @ (r - Z @ b) / len(r)
        kept = np.abs(b) > 1e-10
        worst = max(worst, np.abs(slope[kept] - lam * np.sign(b[kept])).max() if kept.any() else 0, (np.abs(slope[~kept]) - lam).max() if (~kept).any() else 0)
        stops.append([f, lam, share(Z, r, b), share(Z1, r1, b), int(kept.sum())])
    others = []
    for f in (10, 30, 44, 55, 62, 70):
        lam, b = at(f / 100)
        fit = sm.OLS(r, Z).fit_regularized(method="elastic_net", alpha=lam, L1_wt=1.0, cnvrg_tol=1e-13, maxiter=20000, zero_tol=1e-9)
        q = np.asarray(fit.params)
        cost = lambda v: ((r - Z @ v) ** 2).sum() / 2 / len(r) + lam * np.abs(v).sum()
        others.append([f, np.abs(q - b).max(), int((np.abs(q) > 1e-7).sum()), cost(b) - cost(q)])
    lam = 0.08420541180519857
    (l0, b0), (l1, b1) = [(p, q) for p, q in zip(knots, knots[1:]) if q[0] <= lam <= p[0]][0]
    b = b0 + (l0 - lam) / (l0 - l1) * (b1 - b0)
    ols = sm.OLS(r, Z).fit().params
    lead = int(np.argmax(knots[1][1] != 0))
    alone = sm.OLS(r, Z[:, [lead]]).fit().params
    return {"stops": stops, "kkt": worst, "others": others, "lesson": [share(Z, r, b), share(Z1, r1, b), int((np.abs(b) > 1e-10).sum()), [names[j] for j in np.nonzero(np.abs(b) > 1e-10)[0]]],
            "least_squares": [share(Z, r, ols), share(Z1, r1, ols)], "first": [names[lead], share(Z[:, [lead]], r, alone), share(Z1[:, [lead]], r1, alone)], "years": [when[0], when[135], when[136], when[-1]], "quarters": [len(r), len(r1)], "predictors": Z.shape[1]}


def mle_hands():
    d = dump("mle-hands")
    write("mle-hands", "US national accounts and labour statistics as statsmodels publishes them in macrodata, 1959 to 2009; official recessions from the NBER", {
        "regimes": regimes(d["growth"]),
        "penalties": penalty_path(),
    })


if __name__ == "__main__":
    for name in sys.argv[1:] or ["foundations-hands", "mle-hands"]:
        {"foundations-hands": foundations_hands, "mle-hands": mle_hands}[name]()
