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
    d = ask("forecast", "--dump")
    y, e = np.array(d["y"]), np.array(d["e"])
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
    fitted = ARIMA(past, order=(1, 0, 0), trend="c").smooth([mu, rho, sigma ** 2]).predict(1, 159)
    if not np.allclose(sg.lfilter([1.0], [1.0, -0.8], e), past, atol=1e-10):
        raise SystemExit("the days are not the shocks with 0.8 of the day before")
    kept = []
    for v in range(0, 100, 5):
        q = acf(sg.lfilter([1.0], [1.0, -v / 100], e), nlags=24, adjusted=False, fft=False)
        kept.append([v / 100, q[1:].tolist(), int(next((k for k in range(1, 25) if abs(q[k]) < band), 25))])
    levels = []
    for v in range(20, 100):
        q = float(st.norm.ppf(0.5 + v / 200))
        levels.append([v / 100, int(np.sum(np.abs(z) <= q)), q])
    write("forecast", {
        "y": digest(y), "mu": mu, "rho": rho, "sigma": sigma, "acf": r.tolist(), "band": band,
        "lost": int(next(k for k in range(1, 25) if abs(r[k]) < band)), "day160": float(past[-1]), "ahead": fan,
        "tomorrow": float(y[160]), "inside": bool(fan[0]["lo"] <= y[160] <= fan[0]["hi"]), "levels": levels, "kept": kept, "fitted": fitted.tolist(),
    })



def financial():
    d = ask("financial", "--dump")
    r, key = np.array(d["r"]), np.array(d["key"])
    n = len(r)
    drive = np.concatenate([[d["start"]], d["omega"] + d["alpha"] * r ** 2])
    sigma = np.sqrt(sg.lfilter([1.0], [1.0, -d["beta"]], drive))
    worst = int(np.argmin(r))
    shocks = r / sigma[:n] * np.sqrt(d["nu"] / (d["nu"] - 2))
    wild = set(np.argsort(-np.abs(r), kind="stable")[: d["wild"]].tolist())

    def company(mix):
        order = np.lexsort((np.arange(n), (1 - mix) * np.arange(n) + mix * key))
        seats = [i for i, t in enumerate(order.tolist()) if t in wild]
        return sum(any(0 < abs(a - b) <= d["near"] for b in seats) for a in seats)

    def after(value):
        return float(np.expm1(-d["wide"] * np.sqrt(d["omega"] + d["alpha"] * value ** 2 + d["beta"] * sigma[worst] ** 2)))

    dev = np.abs((r - r.mean()) / r.std(ddof=1))
    lines = []
    for v in range(1, 101):
        p = v / 1000
        z = float(st.norm.isf(p))
        lines.append([p, z, int(np.sum(r < -z * sigma[:n])), int(st.binom.ppf(0.025, n, p)), int(st.binom.ppf(0.975, n, p))])
    write("financial", {
        "r": digest(r), "start": digest([d["start"]], 15), "sigma": digest(sigma, 12),
        "shocks": {"ks": float(st.kstest(shocks, "t", args=(d["nu"],)).pvalue), "sd": float((r / sigma[:n]).std())},
        "worst": float(np.expm1(r[worst])), "worstDay": worst,
        "running": [[h, float(np.expm1(r[: h + 1].min()))] for h in (0, 1, 2, 5, 40, 111, 333, 500, 777, 999)],
        "company": [[m / 20, company(m / 20)] for m in range(21)],
        "next": [[v, after(v)] for v in (float(r[worst]), -0.05, -0.02, -0.005, 0.0, 0.01, 0.03, 0.06)],
        "tails": [[k / 10, int(np.sum(dev > k / 10)), float(2 * st.norm.sf(k / 10))] for k in range(10, 61)],
        "lines": lines,
    })



def coint():
    d = ask("coint", "--dump")
    e1, e2, seen = (np.array(d[k]) for k in ("e1", "e2", "seen"))
    n, noise = len(e1), d["noise"]
    lead, free = np.cumsum(e1), np.cumsum(e2)

    def pulled(tie):
        y = np.zeros(n)
        for t in range(1, n):
            y[t] = (1 - tie) * y[t - 1] + tie * lead[t - 1] + e2[t]
        return y

    ties = []
    for v in range(26):
        g = np.abs(lead - pulled(v / 50))
        ties.append([v / 50, float(g.max()), int(g.argmax())])
    tied = pulled(d["tie"])
    gap = lead - tied
    rho = float(sm.OLS(gap[1:], gap[:-1]).fit().params[0])
    follower = float(sm.OLS(np.diff(tied), gap[:-1]).fit().params[0])
    leader = float(sm.OLS(np.diff(lead), gap[:-1]).fit().params[0])
    one = np.eye(1)
    p = la.solve_discrete_are(one, one, one, noise ** 2 * one)[0, 0]
    best = float(p / (p + noise ** 2))
    level = sm.tsa.UnobservedComponents(seen, "local level").filter([noise ** 2, 1.0])

    def found(gain):
        m, _ = sg.lfilter([gain], [1.0, gain - 1.0], seen[1:], zi=[(1 - gain) * seen[0]])
        return float(np.sqrt(np.mean((np.concatenate([[seen[0]], m]) - lead) ** 2)))

    def doubt(gain):
        return float(np.sqrt(la.solve_discrete_lyapunov((1 - gain) * one, ((1 - gain) ** 2 + (gain * noise) ** 2) * one)[0, 0]))

    grid = [best] + [v / 100 for v in range(2, 100, 7)] + [1.0]
    write("coint", {
        "e1": digest(e1), "e2": digest(e2), "seen": digest(seen), "lead": digest(lead), "free": digest(free), "tied": digest(tied),
        "normal": float(st.kstest(np.concatenate([e1[1:], e2[1:], (seen - lead) / noise]), "norm").pvalue),
        "apart": [[k, float(abs(lead[k] - free[k]))] for k in (1, 2, 17, 60, 119, 180, 239)],
        "ties": ties, "rho": rho, "half": float(np.log(0.5) / np.log(rho)), "follower": follower, "leader": leader,
        "raw": float(np.sqrt(np.mean((seen - lead) ** 2))), "best": best, "settled": float(level.filter_results.kalman_gain[0, 0, -1]),
        "found": found(best), "gains": [[g, found(g), doubt(g)] for g in grid],
    })


def gmm():
    d = ask("gmm", "--dump")
    x, m, v = np.array(d["x"]), np.array(d["m"]), np.array(d["v"])
    n, truth, sd = x.shape[1], d["truth"], np.array(d["sd"])
    means, spread = x.mean(1), x.var(1)

    def left(theta):
        return float(np.sum((means[:3] - theta) ** 2))

    even = float(so.minimize_scalar(left, bounds=(3, 7), method="bounded", options={"xatol": 1e-12}).x)

    def answers(trust, a, b):
        if trust >= 1:
            return np.take_along_axis(a, b.argmin(0)[None], 0)[0]
        w = b ** (-trust / (1 - trust))
        return (w * a).sum(0) / w.sum(0)

    def q(a, b):
        r = combine_effects(a, b / n, method_re="chi2")
        return float(r.q), float(r.mean_effect_fe), float(r.sd_eff_w_fe)

    def off(bias):
        return q(means + np.array([0, 0, 0, bias]), spread)

    tests = np.array([q(m[:, k], v[:, k])[0] for k in range(m.shape[1])])
    critical = float(st.chi2.ppf(0.95, 3))
    between = float(so.brentq(lambda b: off(b)[0] - (critical + float(st.chi2.ppf(0.95, 4))) / 2, 0, 1.25))
    trust = []
    for k in range(21):
        a = answers(k / 20, m[:3], v[:3])
        trust.append([k / 20, float(np.sqrt(np.mean((a - truth) ** 2))), float(answers(k / 20, means[:3, None], spread[:3, None])[0])])
    write("gmm", {
        "x": [digest(a) for a in x], "m": [digest(a) for a in m], "v": [digest(a) for a in v],
        "noise": [float(st.kstest((x[j] - truth) / sd[j], "norm").pvalue) for j in range(4)],
        "means": means.tolist(), "vars": spread.tolist(), "even": even, "stays": left(even),
        "pulls": [[t, float(np.mean(x[0] - t))] for t in (2.4, 3.1, 4.4, 5.2, 6.6, 7.6)],
        "valley": [[o, left(even + o)] for o in (-0.88, -0.4, -0.12, 0.0, 0.2, 0.52, 0.88)],
        "trust": trust, "equal": trust[0][1], "precise": trust[10][1], "critical": critical,
        "fourth": [[b, *off(b)] for b in (1.0, -0.75, -0.4, 0.0, 0.3, 0.55, between, 0.8, 1.25)],
        "honest": off(0.0)[0], "without": q(means[:3], spread[:3])[0], "tests": digest(tests, 7),
        "test": [[b, off(b)[0], int(np.sum(tests >= off(b)[0])), float(st.chi2.sf(off(b)[0], 3))] for b in (1.0, 0.0, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9)],
    })


FILMS = {"forecast": forecast, "financial": financial, "coint": coint, "gmm": gmm}
if __name__ == "__main__":
    for film in sys.argv[1:] or FILMS:
        FILMS[film]()
