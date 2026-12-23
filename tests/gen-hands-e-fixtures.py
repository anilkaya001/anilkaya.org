import hashlib
import json
import pathlib

import numpy as np
import scipy
import scipy.stats as st
import statsmodels
import statsmodels.api as sm

HERE = pathlib.Path(__file__).resolve().parent
NAME = "logit-hands"


def plain(v):
    if isinstance(v, dict):
        return {str(k): plain(q) for k, q in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [plain(q) for q in v]
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, np.floating):
        return float(v)
    return v


def race():
    d = sm.datasets.modechoice.load_pandas().data
    took = d[d["choice"] == 1]
    mode = took["mode"].to_numpy().astype(int) - 1
    X = np.column_stack([np.ones(len(mode)), took["hinc"].to_numpy() / 10, took["psize"].to_numpy()])
    fit = sm.MNLogit((mode + 1) % 4, X).fit(disp=0, method="newton", maxiter=60, tol=1e-12)
    plane, train, bus = np.asarray(fit.params).T
    pull = np.array([train, bus, np.zeros(3), plane])
    pay = np.arange(5, 71)
    v = pull @ np.array([np.ones(len(pay)), pay / 10, np.ones(len(pay))])
    e = np.exp(v - v.max(0))
    return {"trips": len(mode), "loglik": fit.llf, "pull": pull, "pay": pay, "share": (e / e.sum(0)).T}


def tastes():
    town, careful = np.array([30, 30, 40.0]), np.array([55, 43, 2.0])
    rows = []
    for split in np.arange(21) / 20:
        care = town + split * (careful - town)
        halves = np.array([care, 2 * town - care]) / 100
        stay = halves[:, 1:] / halves[:, 1:].sum(1, keepdims=True)
        goes = 50 * halves[:, :1] * stay
        rows.append([split, *goes.ravel(), *(50 * halves).ravel()])
    return {"rows": rows}


def trust():
    d = sm.datasets.fair.load_pandas().data
    y = (d["affairs"] > 0).to_numpy().astype(float)
    x = d.drop(columns="affairs")
    X = sm.add_constant((x - x.mean()) / x.std()).to_numpy()
    order = np.random.default_rng(2).permutation(len(y))
    home, away = order[:100], order[100:]
    z = X @ sm.Logit(y[home], X[home]).fit(disp=0).params
    chance = lambda t: 1 / (1 + np.exp(-t))

    def shift(c):
        a = 0.0
        for _ in range(60):
            s = chance(a + c * z[home])
            a += (y[home].sum() - s.sum()) / (s * (1 - s)).sum()
        return a

    def paid(c, rows):
        t = shift(c) + c * z[rows]
        return np.logaddexp(0, np.where(y[rows] == 1, -t, t))

    ranked = away[np.argsort(z[away], kind="stable")]
    groups = np.array_split(ranked, 10)
    first = away[:300]
    rows = []
    for c in np.arange(5, 26) / 20:
        a = shift(c)
        rows.append([c, a, *[chance(a + c * z[g]).mean() for g in groups], np.exp((paid(0.5, first) - paid(c, first)).sum())])
    ranks, yes = st.rankdata(z[away]), y[away] == 1
    area = (ranks[yes].sum() - yes.sum() * (yes.sum() + 1) / 2) / (yes.sum() * (~yes).sum())
    return {
        "women": [len(home), len(away)], "home": np.round(np.sort(z[home]), 6), "homeYes": y[home].sum(), "first": np.round(z[first], 6), "firstYes": y[first],
        "hundredths": [np.round([q.mean() for q in np.array_split(np.sort(z[g]), 10)], 6) for g in groups],
        "groups": [[len(g), y[g].sum()] for g in groups], "area": area, "rows": rows,
    }


if __name__ == "__main__":
    body = {
        "provenance": {
            "generator": "tests/gen-hands-e-fixtures.py",
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": np.__version__, "scipy": scipy.__version__, "statsmodels": statsmodels.__version__,
            "nature": "210 trips of 1987 and the 6,366 answers of Fair's survey, both from statsmodels, and an invented town of three cars",
        },
        "race": race(), "tastes": tastes(), "trust": trust(),
    }
    path = HERE / f"fixtures-film-{NAME}.json"
    path.write_text(json.dumps(plain(body), separators=(",", ":")).replace("],[", "],\n[") + "\n")
    print("wrote", path)
