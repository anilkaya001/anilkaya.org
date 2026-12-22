import hashlib
import json
import platform
import sys
from pathlib import Path

import numpy as np
import scipy
import statsmodels
import statsmodels.api as sm
from scipy import signal, special, stats
from statsmodels.tsa.arima_process import ArmaProcess

HERE = Path(__file__).resolve()
FINE = 28
COARSE = 2
N = 7

OBS = np.array([1.52, 0.86, 2.62, 2.05, 4.02, 2.98, 4.46])
SHOCKS = np.array([0.35, -0.55, 2.35, -1.9, 1.35, -0.85, 0.45])
DAYS = np.arange(1, N + 1, dtype=float)


def grid(steps):
    return np.array([[seg + i / steps for i in range(steps + 1)] for seg in range(N)])


def bell(u):
    z = (u - 4) * 0.75
    return z, stats.norm.pdf(z)


FIT = sm.OLS(OBS, sm.add_constant(DAYS)).fit()


def fitted(u):
    return u, FIT.predict(sm.add_constant(np.atleast_1d(u), has_constant="add"))


def letter(u):
    y = np.array([1, 1, 1, 0.67, 0.33, 0, 0, 0], dtype=float)
    x = np.array([0, 0.5, 1, 0.67, 0.33, 0, 0.5, 1], dtype=float) + 0.16 * y
    k = np.arange(8)
    return np.interp(u, k, x), np.interp(u, k, y)


def study(u):
    effect = np.concatenate([np.zeros(4), 1 - 0.42 ** np.arange(1, 5)])
    return u, np.interp(u, np.arange(8), effect)


ROOT = 0.8 * np.exp(1.12j)
AR = [2 * ROOT.real, -abs(ROOT) ** 2]


def ripple(u):
    return u, np.exp(u * np.log(ROOT)).imag / ROOT.imag


def groups(u):
    p = np.array([[0, 0.36], [1, 0.02], [1.35, 0.62], [2.35, 0.28], [2.7, 0.88], [3.7, 0.54], [4.05, 1.14], [5.05, 0.8]])
    k = np.arange(8)
    return np.interp(u, k, p[:, 0]), np.interp(u, k, p[:, 1])


def logistic(u):
    x = (u - 4) * 1.42
    return x, special.expit(x)


def criterion(u):
    return u - 4, ((u - 4) / 4) ** 2


def likelihood(u):
    rate = 0.07 + 0.2 * u + 0.018 * u * u
    return rate, stats.expon.logpdf(1.0, scale=1 / rate)


def fan(u):
    x, y = [], []
    past_x, past_y = [0, 0.85, 1.7, 2.55], [0.1, 0.34, -0.3, 0]
    start, near, end, spread = 2.55, 3.75, 6.4, 0.8
    for v in np.ravel(u):
        if v <= 3:
            a, b = np.interp(v, range(4), past_x), np.interp(v, range(4), past_y)
        elif v <= 5:
            a = start + (near - start) * (v - 3) ** 2 if v <= 4 else near + (end - near) * (v - 4)
            b = spread * np.sqrt(a - start)
        elif v <= 6:
            top = spread * np.sqrt(end - start)
            a, b = end, top - 2 * top * (v - 5)
        else:
            a = end + (near - end) * (v - 6)
            b = -spread * np.sqrt(a - start)
        x.append(a)
        y.append(b)
    return np.reshape(x, np.shape(u)), np.reshape(y, np.shape(u))


def braid(u):
    def strand(t, side):
        return 0.2 * t + 0.1 * np.sin(1.7 * t) + side * 0.34 * np.cos(np.pi * t * 0.94)

    x, y = [], []
    for v in np.ravel(u):
        if v <= 3:
            x.append(v)
            y.append(strand(v, 1))
        elif v >= 4:
            x.append(7 - v)
            y.append(strand(7 - v, -1))
        else:
            x.append(3)
            y.append(strand(3, 1) + (strand(3, -1) - strand(3, 1)) * (v - 3))
    return np.reshape(x, np.shape(u)), np.reshape(y, np.shape(u))


def garch(z, omega=0.08, alpha=0.55, beta=0.4):
    variance = np.empty(len(z))
    variance[0] = 0.12 * omega / (1 - alpha - beta)
    for i in range(1, len(z)):
        variance[i] = omega + (alpha * z[i - 1] ** 2 + beta) * variance[i - 1]
    return np.sqrt(variance) * z, variance


RETURNS, VARIANCE = garch(SHOCKS)


def tremor(u):
    return u, np.interp(u, np.arange(8), np.concatenate([[0], RETURNS]))


def cutoff(u):
    p = np.array([[0, 0.62], [1, 0.42], [2, 0.21], [3, 0], [3, 1.24], [4, 1.03], [5, 0.82], [6, 0.62]])
    k = np.arange(8)
    return np.interp(u, k, p[:, 0]), np.interp(u, k, p[:, 1])


PRIOR = stats.norm(0, 1.5)
MODEL = sm.WLS([0, 2.6], [1, 1], weights=[1 / 1.5**2, 1 / 0.75**2])
MEAN = float(MODEL.fit().params[0])
DEVIATION = float(np.sqrt(1 / (1 / 1.5**2 + 1 / 0.75**2)))


def belief(u):
    x = -4 + 1.2 * u
    return x, np.maximum(PRIOR.pdf(x), stats.norm.pdf(x, MEAN, DEVIATION))


def smile(u):
    k = -0.7 + 0.2 * u
    return k, 0.02 + 0.4 * (-0.4 * (k - 0.08) + np.hypot(k - 0.08, 0.16))


CURVES = {
    "foundations": (bell, 1.72, FINE), "ols": (fitted, 1.5, COARSE), "iv2sls": (letter, 1.14, COARSE), "did": (study, 1.75, COARSE),
    "var": (ripple, 1.95, FINE), "panel": (groups, 1.6, COARSE), "logit": (logistic, 1.55, FINE), "gmm": (criterion, 1.3, FINE),
    "mle": (likelihood, 1.55, FINE), "forecast": (fan, 1.55, FINE), "coint": (braid, 1.9, FINE), "financial": (tremor, 1.85, COARSE),
    "design": (cutoff, 1.3, COARSE), "bayes": (belief, 1.6, FINE), "implied": (smile, 1.6, FINE),
}


def placed(name):
    curve, ratio, steps = CURVES[name]
    u = grid(steps)
    x, y = curve(u.ravel())
    x, y = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
    sx, sy = (DAYS, OBS) if name == "ols" else curve(DAYS)
    ax, ay = np.concatenate([x, sx]), np.concatenate([y, sy])
    put = lambda a, b: np.stack([(a - ax.min()) / np.ptp(ax) - 0.5, (0.5 - (b - ay.min()) / np.ptp(ay)) / ratio], axis=1)
    keep = np.arange(u.size).reshape(u.shape)[:, :: steps // 2].ravel()
    return {"steps": steps, "u": u.ravel()[keep].tolist(), "raw": np.stack([x, y], axis=1)[keep].tolist(), "points": put(x, y)[keep].tolist(), "stars": put(np.asarray(sx, dtype=float), np.asarray(sy, dtype=float)).tolist()}


MORE = np.array([OBS[i % 7] + 3.6 * (i // 7) for i in range(13)])
LONG = sm.OLS(MORE, sm.add_constant(np.arange(1, 14, dtype=float))).fit()

pairs = np.repeat(np.arange(4), 2)
gx, gy = groups(np.arange(8))
dummies = np.eye(4)[pairs]
within = sm.OLS(gy, np.column_stack([gx, dummies])).fit().params[0]
pooled = sm.OLS(gy, sm.add_constant(gx)).fit().params[1]
impulse = ArmaProcess(np.r_[1, -np.array(AR)], [1]).impulse_response(leads=N)
filtered = signal.lfilter([1], np.r_[1, -np.array(AR)], np.r_[1, np.zeros(N - 1)])
assert np.allclose(impulse, filtered)

out = {
    "provenance": {
        "generator": "tests/gen-sky-fixtures.py",
        "sha256": hashlib.sha256(HERE.read_bytes()).hexdigest(),
        "python": platform.python_version(), "numpy": np.__version__, "scipy": scipy.__version__, "statsmodels": statsmodels.__version__,
        "nature": "invented numbers and textbook formulas; no data of any market or person",
    },
    "ols": {"params": FIT.params.tolist(), "resid": FIT.resid.tolist(), "ssr": float(FIT.ssr), "thirteen": LONG.params.tolist()},
    "bayes": {"mean": MEAN, "deviation": DEVIATION},
    "var": {"ar": [float(a) for a in AR], "impulse": impulse.tolist()},
    "panel": {"within": float(within), "pooled": float(pooled)},
    "financial": {"returns": RETURNS.tolist(), "variance": VARIANCE.tolist()},
    "curves": {name: placed(name) for name in CURVES},
}
target = HERE.with_name("fixtures-sky.json")
target.write_text(json.dumps(out, separators=(",", ":")) + "\n")
print(target.name, target.stat().st_size, "bytes", file=sys.stderr)
