import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np
import scipy
import scipy.linalg as la
import scipy.optimize as so
import scipy.signal as sg
import scipy.stats as st
import statsmodels
import statsmodels.api as sm
from statsmodels.regression.linear_model import yule_walker
from statsmodels.stats.meta_analysis import combine_effects
from statsmodels.tsa.arima.model import ARIMA
from statsmodels.tsa.stattools import acf

HERE = pathlib.Path(__file__).resolve().parent


def ask(name, flag):
    out = subprocess.run(["node", str(HERE / f"film-{name}.mjs"), flag], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def digest(values, digits=9):
    return hashlib.sha256(",".join(f"{v:.{digits}f}" for v in np.asarray(values, float)).encode()).hexdigest()


def typical(name):
    rows = ask(name, "--census")
    keys = list(rows[0]["stats"])
    bands = {}
    for k in keys:
        v = np.sort([r["stats"][k] for r in rows])
        bands[k] = [float(v[len(v) // 4]), float(v[3 * len(v) // 4])]
    ok = [i + 1 for i, r in enumerate(rows) if r["fits"] and all(bands[k][0] <= r["stats"][k] <= bands[k][1] for k in keys)]
    print(name, "ordinary samples:", ok[:8], "of", len(rows))
    return {"samples": len(rows), "first": ok[0], "bands": bands}


def write(name, body):
    body = {
        "provenance": {
            "generator": "tests/gen-films-c-fixtures.py " + name,
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "statsmodels": statsmodels.__version__,
            "nature": "statistics computed from the data the film simulates; no observation is real",
        },
        "typical": typical(name),
        **body,
    }
    path = HERE / f"fixtures-film-{name}.json"
    path.write_text(json.dumps(body, indent=1) + "\n")
    print("wrote", path)


def forecast():
    y = np.array(ask("forecast", "--dump")["y"])
    past = y[:160]

    def fit(v):
        rho, sigma = yule_walker(v, order=1, method="mle", demean=True, result_object=False)
        return float(v.mean()), float(rho[0]), float(sigma)

    def ahead(v, params, today, steps):
        q = v.copy()
        q[-1] = today
        mu, rho, sigma = params
        return ARIMA(q, order=(1, 0, 0), trend="c").smooth([mu, rho, sigma ** 2]).get_forecast(steps)

    mu, rho, sigma = fit(past)
    r = acf(past, nlags=24, adjusted=False, fft=False)
    band = float(st.norm.ppf(0.975) / np.sqrt(160))
    fan = []
    for today in (float(past[-1]), -4.4, -1.0, 0.0, 1.6, 3.8):
        f = ahead(past, (mu, rho, sigma), today, 24)
        lo, hi = f.conf_int(alpha=0.05)[0]
        fan.append({"today": today, "mean": f.predicted_mean.tolist(), "sd": f.se_mean.tolist(), "lo": float(lo), "hi": float(hi)})
    z = []
    for i in range(100):
        n = 160 + i
        f = ahead(y[:n], fit(y[:n]), y[n - 1], 1)
        z.append((y[n] - f.predicted_mean[0]) / f.se_mean[0])
    levels = []
    for v in range(20, 100):
        q = float(st.norm.ppf(0.5 + v / 200))
        levels.append([v / 100, int(np.sum(np.abs(z) <= q)), q])
    write("forecast", {
        "y": digest(y), "mu": mu, "rho": rho, "sigma": sigma, "acf": r.tolist(), "band": band,
        "lost": int(next(k for k in range(1, 25) if abs(r[k]) < band)), "day160": float(past[-1]), "ahead": fan,
        "tomorrow": float(y[160]), "inside": bool(fan[0]["lo"] <= y[160] <= fan[0]["hi"]), "levels": levels,
    })


FILMS = {"forecast": forecast}
if __name__ == "__main__":
    for film in sys.argv[1:] or FILMS:
        FILMS[film]()
