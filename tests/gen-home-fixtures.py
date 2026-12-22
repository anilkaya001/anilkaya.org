import hashlib
import json
import platform
import subprocess
import sys
from pathlib import Path

import numpy as np
import scipy
import scipy.stats
import statsmodels
import statsmodels.api as sm

HERE = Path(__file__).resolve().parent


def ask(suite):
    out = subprocess.run(["node", str(HERE / suite), "--dump"], check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def digest(values):
    return hashlib.sha256(",".join(f"{v:.9f}" for v in values).encode()).hexdigest()


def plane(xs, ys, zs, me=None, weight=0.0):
    x, y, z, w = (np.asarray(v, dtype=np.float64) for v in (xs, ys, zs, np.ones(len(xs))))
    if me is not None:
        x, y, z, w = np.append(x, me[0]), np.append(y, me[1]), np.append(z, 0.0), np.append(w, weight)
    r = sm.WLS(y, np.column_stack([np.ones_like(x), x, z]), weights=w).fit()
    at = np.array([[1.0, 0.0, 0.0], [1.0, 1.1, 0.0], [1.0, -1.6, 0.7]])
    c = r.normalized_cov_params
    return {
        "coef": [float(v) for v in r.params],
        "r2": float(r.rsquared),
        "rss": float(r.ssr),
        "tss": float(r.centered_tss),
        "lever": [float(v) for v in np.einsum("ij,jk,ik->i", at, c, at)],
    }


def field():
    cases = []
    for c in ask("landing-motion.mjs"):
        cases.append(
            {
                "n": c["n"],
                "weight": c["weight"],
                "data": [digest(c[k]) for k in ("xs", "ys", "zs")],
                "bare": plane(c["xs"], c["ys"], c["zs"]),
                "with": [{"me": me, **plane(c["xs"], c["ys"], c["zs"], me, c["weight"])} for me in c["mes"]],
            }
        )
    return {"cases": cases}


def film():
    d = ask("film-site.mjs")
    x, y = np.asarray(d["x"]), np.asarray(d["y"])
    r = sm.OLS(y, sm.add_constant(x)).fit()
    rms = lambda e: float(np.sqrt(np.mean(e**2)))
    typical = rms(r.resid)
    off = [-1.2, -0.95, -0.24, 0.1, 0.7, 1.2]
    lean = lambda b: y - y.mean() - b * (x - x.mean())
    vol, rho, eta, gamma = d["vol"], d["rho"], d["eta"], d["gamma"]
    norm = scipy.stats.norm

    def total(k, t):
        th = vol * vol * t
        fi = eta * th ** (-gamma) * (1 + th) ** (gamma - 1)
        return 0.5 * th * (1 + rho * fi * k + np.sqrt((fi * k + rho) ** 2 + 1 - rho * rho))

    def put(strike, t):
        s = np.sqrt(total(np.log(strike), t))
        up = -np.log(strike) / s + s / 2
        return strike * norm.cdf(s - up) - norm.cdf(-up)

    def below(k, t):
        strike, h = np.exp(k), 1e-4
        return (8 * (put(strike + h, t) - put(strike - h, t)) - (put(strike + 2 * h, t) - put(strike - 2 * h, t))) / (12 * h)

    def dense(k, t):
        strike, h = np.exp(k), 1e-3
        return strike * (-put(strike + 2 * h, t) + 16 * put(strike + h, t) - 30 * put(strike, t) + 16 * put(strike - h, t) - put(strike - 2 * h, t)) / (12 * h * h)

    return {
        "data": {"x": digest(x), "y": digest(y)},
        "coef": [float(v) for v in r.params],
        "ssr": float(r.ssr),
        "typical": typical,
        "inside": [[k, int(np.sum(np.abs(r.resid) <= k * typical))] for k in (0.25, 0.5, 1, 1.5, 2, 2.5)],
        "off": [[t, rms(lean(r.params[1] + t))] for t in off],
        "chance": [[k, t, float(below(k, t)), float(dense(k, t))] for t in (0.25, 0.5, 1.0) for k in (-0.5, float(np.log(0.8)), -0.1, 0.0, 0.02, 0.15, 0.4)],
    }


def main():
    me = Path(__file__).resolve()
    provenance = {
        "generator": "tests/gen-home-fixtures.py",
        "generator_sha256": hashlib.sha256(me.read_bytes()).hexdigest(),
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "statsmodels": statsmodels.__version__,
        "nature": "simulated observations drawn by the page itself; no market data",
    }
    for name, doc in (("fixtures-field.json", field()), ("fixtures-film-site.json", film())):
        (HERE / name).write_text(json.dumps({"provenance": provenance, **doc}, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    sys.exit(main())
