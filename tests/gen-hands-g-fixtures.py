import hashlib
import json
import pathlib

import numpy as np
import statsmodels
import statsmodels.api as sm
from statsmodels.tsa.api import VAR

HERE = pathlib.Path(__file__).resolve().parent
NAME = "var-hands"
DATA = sm.datasets.macrodata.load_pandas().data
WHEN = (DATA["year"] + (DATA["quarter"] - 1) / 4).to_numpy()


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


def quarters():
    growth, prices = (400 * np.log(DATA[c]).diff() for c in ("realgdp", "cpi"))
    return np.column_stack([growth, prices, DATA["tbilrate"]])[1:]


def stories():
    u = VAR(quarters()[:, :2]).fit(4).resid
    when = WHEN[5:]
    named = [int(np.flatnonzero(when == q)[0]) for q in (1974.5, 2008.75)]
    P = np.linalg.cholesky(u.T @ u / len(u))
    fine = np.linspace(-np.pi / 2, 0, 200001)
    demand, supply = (P @ np.array(v) for v in ([-np.sin(fine), np.cos(fine)], [np.cos(fine), np.sin(fine)]))
    fits = fine[(demand > -1e-12).all(0) & (supply[0] > -1e-12) & (supply[1] < 1e-12)]
    rows = []
    for a in np.linspace(fits.max(), fits.min(), 36):
        B = P @ np.array([[-np.sin(a), np.cos(a)], [np.cos(a), np.sin(a)]])
        e = np.linalg.solve(B, u.T).T
        rows.append([np.degrees(fits.max() - a), np.corrcoef(u[:, 0], e[:, 0])[0, 1] ** 2, *e[named[0]], *e[named[1]], *B[:, 0], *B[:, 1]])
    ends = np.array([np.linalg.solve(P, u[i]) for i in named])
    reach = [[float(v) for z in ends for f in (z[1] * np.cos(fits) - z[0] * np.sin(fits), z[0] * np.cos(fits) + z[1] * np.sin(fits)) for v in (f.min(), f.max())]]
    return {"surprises": u, "named": named, "first": when[0], "last": when[-1], "arc": np.degrees(np.ptp(fits)), "rows": rows, "reach": reach[0]}


def twenty():
    y = quarters()
    T, prices = len(y), np.cumsum(y[:, 1]) / 4
    worked, looked = [], []
    for p in range(4, 17):
        worked.append([0, *(np.cumsum(VAR(y).fit(p).ma_rep(20)[:, 1, 2]) / 4)[1:]])
        past = np.column_stack([y[p - lag : T - lag] for lag in range(1, p + 1)])
        now, answers = y[p:], [0]
        for h in range(1, 21):
            n = T - p - h
            keep = sm.add_constant(np.column_stack([now[:n, :2], past[:n]]))
            jolt = sm.OLS(now[:n, 2], keep).fit().resid
            rise = prices[p + h :] - prices[p : p + n]
            answers.append((jolt @ rise) / (jolt @ jolt))
        looked.append(answers)
    return {"worked": worked, "looked": looked}


def invented():
    D = np.column_stack([100 * np.log(DATA[c]) for c in ("realgdp", "cpi", "realcons", "realinv", "m1")] + [DATA["tbilrate"], DATA["unemp"]])
    k, p, now = 7, 5, int(np.flatnonzero(WHEN == 1987.25)[0])
    Y, rows = D[: now + 1], []
    X = np.column_stack([np.ones(len(Y) - p)] + [Y[p - lag : len(Y) - lag] for lag in range(1, p + 1)])
    size = np.concatenate([lag * np.diff(Y, axis=0).std(0) for lag in range(1, p + 1)])
    for tight in (None, 3, 2, 1.5, 1, 0.7, 0.5, 0.4, 0.3, 0.2, 0.15, 0.1, 0.07, 0.05):
        rows_x, rows_y, held = X, Y[p:], np.zeros(k * p)
        if tight:
            belief = np.column_stack([np.zeros(k * p), np.diag(size / tight)])
            says = np.zeros((k * p, k))
            says[:k] = np.diag(size[:k] / tight)
            rows_x, rows_y = np.vstack([belief, X]), np.vstack([says, Y[p:]])
            answer = np.linalg.lstsq(rows_x, np.vstack([np.diag(size / tight), np.zeros((len(X), k * p))]), rcond=1e-15)[0]
            held = np.diag(answer[1:])
        B, path = np.linalg.lstsq(rows_x, rows_y, rcond=1e-15)[0], list(Y)
        for _ in range(8):
            path.append(np.append(1, np.concatenate(path[: -p - 1 : -1])) @ B)
        rows.append({"tight": tight, "path": [q[5] for q in path[-8:]], "held": held})
    return {"rate": D[now - 16 : now + 9, 5], "quarters": len(X), "stops": rows}


want = plain({
    "provenance": {
        "generator": "tests/" + pathlib.Path(__file__).name,
        "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
        "what": "American quarters from statsmodels: surprises under every pair of names, prices after a rate shock worked out and looked up, and the bill rate of 1989 forecast with invented quarters",
        "versions": {"numpy": np.__version__, "statsmodels": statsmodels.__version__},
    },
    "stories": stories(),
    "twenty": twenty(),
    "invented": invented(),
})
(HERE / f"fixtures-film-{NAME}.json").write_text(json.dumps(want, separators=(",", ":")) + "\n")
print(NAME, {k: len(json.dumps(v)) for k, v in want.items()}, round(want["stories"]["arc"], 2), [round(r["path"][-1], 1) for r in want["invented"]["stops"]])
