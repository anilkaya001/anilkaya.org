import hashlib
import json
import pathlib

import numpy as np
import scipy
import statsmodels
import statsmodels.api as sm
from scipy.optimize import brentq, minimize_scalar
from scipy.stats import chi2

HERE = pathlib.Path(__file__).resolve().parent
NAME = "gmm-hands"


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


def wall():
    d = sm.datasets.macrodata.load_pandas().data
    spent, prices = (d["realcons"] / d["pop"]).to_numpy(), d["cpi"].to_numpy()
    g, inflation = spent[1:] / spent[:-1], prices[1:] / prices[:-1]
    R = (1 + d["tbilrate"].to_numpy()[:-1] / 400) / inflation
    now, back, news = g[2:], R[2:], np.column_stack([np.ones(len(g) - 2), 100 * (R[:-2] - 1)])

    def pulls(fear, patience):
        return (patience * now**-fear * back - 1)[:, None] * news

    def near(m):
        return (m.T @ m + m[1:].T @ m[:-1] + m[:-1].T @ m[1:]) / len(m)

    def height(fear):
        fit = -np.log((now**-fear * back).mean())
        def at(v):
            m = pulls(fear, np.exp(fit + v))
            return len(m) * m.mean(0) @ np.linalg.solve(near(m), m.mean(0))
        reach = 0.006 + 0.004 * fear
        grid = np.linspace(-reach, reach, 201)
        k = int(np.clip(np.argmin([at(v) for v in grid]), 1, 199))
        return minimize_scalar(at, bounds=(grid[k - 1], grid[k + 1]), method="bounded", options={"xatol": 1e-10}).fun

    fear = brentq(lambda a: np.cov(now**-a * back, news[:, 1])[0, 1], 0, 6)
    patience = 1 / (now**-fear * back).mean()
    m = pulls(fear, patience)
    slopes = np.column_stack([((m + 1 * news) / patience).mean(0), (-np.log(now)[:, None] * (m + news)).mean(0)])
    spread = np.linalg.inv(slopes)
    err = np.sqrt((spread @ near(m) @ spread.T / len(m))[1, 1])
    line = chi2.ppf(0.95, 1)
    stops = np.round(np.concatenate([np.arange(0, 3.01, 0.1), np.arange(3.2, 5.01, 0.2), np.arange(5.5, 10.01, 0.5), np.arange(11, 21), np.arange(22, 41, 2), np.arange(45, 61, 5)]), 1)
    return {
        "quarters": len(now), "line": line, "answer": fear, "error": err,
        "shore": brentq(lambda a: height(a) - line, 0.5, 2),
        "stops": [[a, height(a)] for a in stops],
        "lesson": [[a, height(a)] for a in (0, 0.5, 1, 2.5, 5, 10, 20, 40, 60)],
    }


def kernel():
    patience, growth = 0.97, (0.96, 1.08)
    worth = lambda fear, g: patience * g**-fear
    return {
        "patience": patience,
        "rows": [[fear, *(50 * worth(fear, g) for g in growth), *(worth(fear, g) for g in (0.945, 0.98, 1, 1.03, 1.095))] for fear in np.arange(0, 10.01, 0.5)],
    }


def shops():
    shock, months, start = 0.04, 84, 24
    def played(band, dice):
        gap, changes, moved = np.zeros(len(dice)), 0, 0.0
        for t in range(months):
            gap += shock * dice[:, t]
            act = abs(gap) > band
            if t >= start:
                changes += act.sum()
                moved += abs(gap[act]).sum()
            gap[act] = 0
        return changes / len(dice) / (months - start), moved / changes
    bands = np.arange(4, 20.01, 0.5) / 100
    lesson = np.random.default_rng(1).normal(size=(20000, months))
    others = [np.random.default_rng([k, 11]).normal(size=(50000, months)) for k in range(8)]
    seen = np.array([played(b, lesson) for b in bands])
    long = [(b, np.array([played(b, dice) for dice in others])) for b in (0.04, 0.10, 0.20)]
    return {
        "shock": shock, "bands": bands, "seen": seen,
        "long": [[b, *v.mean(0), *(v.std(0) / 8**0.5)] for b, v in long],
        "history": np.cumsum(shock * np.random.default_rng(SEED).normal(size=months)),
    }


SEED = 352
if __name__ == "__main__":
    want = plain({
        "provenance": {
            "generator": "tests/" + pathlib.Path(__file__).name,
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "what": "The height of the criterion for every fear of a saver in 200 American quarters, the prices of two tickets under every fear, and the price changes that 400,000 invented shops make with every band",
            "versions": {"numpy": np.__version__, "scipy": scipy.__version__, "statsmodels": statsmodels.__version__},
        },
        "wall": wall(),
        "kernel": kernel(),
        "shops": shops(),
    })
    (HERE / f"fixtures-film-{NAME}.json").write_text(json.dumps(want, separators=(",", ":")) + "\n")
    w = want["wall"]
    print({k: len(json.dumps(v)) for k, v in want.items()})
    print("answer", round(w["answer"], 3), "error", round(w["error"], 3), "shore", round(w["shore"], 3), "line", round(w["line"], 3))
    print("lesson", [(a, round(s, 2)) for a, s in w["lesson"]])
    print("shops", [(round(100 * b, 1), *(round(100 * v, 2) for v in s)) for b, s in zip(want["shops"]["bands"], want["shops"]["seen"])], want["shops"]["long"])
