import csv
import hashlib
import json
import platform
from pathlib import Path

import numpy as np
import scipy
import statsmodels
import statsmodels.api as sm
from scipy import stats

HERE = Path(__file__).resolve()
DATA = HERE.parent.parent / "assets" / "data" / "projects"


def table(name):
    with open(DATA / name, newline="", encoding="utf-8") as handle:
        rows = list(csv.reader(handle))
    head, body = rows[0], rows[1:]
    out = {"date": [row[0] for row in body]}
    for j, column in enumerate(head[1:], start=1):
        out[column] = np.array([float(row[j]) for row in body])
    return out


def macro():
    d = table("macro-synthetic-v1.csv")
    price = np.log(d["cpi_index"])
    swing = [float(np.std(1200 / k * (price[k:] - price[:-k]), ddof=1)) for k in range(1, 13)]
    y = 1200 * np.diff(price)
    misses = {"model": [[] for _ in range(12)], "mean": [[] for _ in range(12)], "last": [[] for _ in range(12)]}
    for origin in range(96, len(y)):
        past = y[:origin]
        fit = sm.OLS(past[1:], sm.add_constant(past[:-1])).fit()
        step = past[-1]
        for h in range(12):
            step = fit.params[0] + fit.params[1] * step
            if origin + h < len(y):
                misses["model"][h].append(y[origin + h] - step)
                misses["mean"][h].append(y[origin + h] - past.mean())
                misses["last"][h].append(y[origin + h] - past[-1])
    rmse = {key: [float(np.sqrt(np.mean(np.square(row)))) for row in rows] for key, rows in misses.items()}
    own = sm.OLS(y[1:], sm.add_constant(y[:-1])).fit()
    a, b = own.params
    centre, sd, step = [], [], y[-1]
    for h in range(12):
        step = a + b * step
        centre.append(float(step))
        sd.append(float(np.sqrt(own.mse_resid * sum(b ** (2 * j) for j in range(h + 1)))))
    return {"swing": swing, "rmse": rmse, "counts": [len(row) for row in misses["model"]], "a": float(a), "b": float(b), "s2": float(own.mse_resid), "centre": centre, "sd": sd}


def fx():
    d = table("fx-synthetic-v1.csv")
    r = np.diff(np.log(d["usd_per_eur"]))
    n = len(r)
    vol = {}
    for w in (10, 60, 120):
        v = np.array([np.std(r[t - w:t], ddof=1) for t in range(w, n + 1)]) * np.sqrt(252)
        vol[str(w)] = {"now": float(v[-1]), "calm": float(v.min()), "wild": float(v.max())}
    spread = np.array([np.std(r[t - 60:t], ddof=1) for t in range(60, n)])
    z = r[60:] / spread
    lines = []
    for c in (0.5, 1.0, 1.645, 2.326, 3.0, 3.4):
        beyond = z < -c
        lines.append({"c": c, "p": float(stats.norm.cdf(-c)), "hits": int(beyond.sum()), "due": float(stats.norm.cdf(-c) * len(z)), "shortfall": float(r[60:][beyond].mean())})
    return {"n": n, "tested": len(z), "vol": vol, "lines": lines, "worst": int(np.argmin(z) + 60)}


def factors():
    d = table("factors-synthetic-v1.csv")
    p, m = d["portfolio_excess"], d["mkt_rf"]
    capm = sm.OLS(p, sm.add_constant(m)).fit(cov_type="HC1")
    three = sm.OLS(p, sm.add_constant(np.column_stack([m, d["smb"], d["hml"]]))).fit(cov_type="HC1")
    roll = {}
    for end in (36, 100, 240):
        cut = slice(end - 36, end)
        roll[str(end)] = [float(v) for v in sm.OLS(p[cut], sm.add_constant(np.column_stack([m[cut], d["smb"][cut], d["hml"][cut]]))).fit().params]
    return {
        "kept": float(np.prod(1 + p)), "market": float(np.prod(1 + m)), "kept100": float(np.prod(1 + p[:100])),
        "capm": {"b": capm.params.tolist(), "se": capm.bse.tolist(), "r2": float(capm.rsquared)},
        "three": {"b": three.params.tolist(), "se": three.bse.tolist(), "r2": float(three.rsquared)},
        "roll": roll, "left": {str(b): float(np.std(p - b * m, ddof=1)) for b in (0.0, 0.5, 1.0, 2.0)},
        "beta": float(np.cov(p, m, ddof=1)[0, 1] / np.var(m, ddof=1)),
    }


def main():
    out = {
        "provenance": {
            "generator": "tests/gen-lab-fixtures.py", "sha256": hashlib.sha256(HERE.read_bytes()).hexdigest(),
            "python": platform.python_version(), "numpy": np.__version__, "scipy": scipy.__version__, "statsmodels": statsmodels.__version__,
            "nature": "computed from the three synthetic data files the projects ship",
        },
        "normal": [[q, float(stats.norm.ppf(q))] for q in (0.0005, 0.005, 0.025, 0.1, 0.5, 0.75, 0.975, 0.9995)],
        "macro": macro(), "fx": fx(), "factors": factors(),
    }
    (HERE.parent / "fixtures-lab.json").write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")


main()
