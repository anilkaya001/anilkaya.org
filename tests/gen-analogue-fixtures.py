import hashlib
import json
import math
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import scipy
import sklearn
from scipy import stats
from scipy.spatial.distance import cdist
from sklearn.covariance import ledoit_wolf

CASES, GAP, HORIZONS, DRAWS, BLOCK, SEED = 20, 6, (1, 5, 10), 2000, 42, 20261221
YEAR, WARM, WARM_FLOW, WEEK, MONTH, HIGH, CLIP = 252, 63, 42, 5, 21, 63, 4.0
MIN_WORTH, MIN_SESSIONS, MIN_SHARE, LEVEL = 5, 100, 0.8, 0.05
MEASURES = ("r1", "r5", "r21", "vol", "high", "gamma", "premium", "putcall", "interest")
BANDS = (0.1, 0.25, 0.5, 0.75, 0.9)
MASK = 0xFFFFFFFF


def weekdays(first, count):
    out, d = [], first
    while len(out) < count:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d += timedelta(days=1)
    return out


def imul(a, b):
    return ((a & MASK) * (b & MASK)) & MASK


def mulberry32(seed):
    a = seed & MASK

    def draw():
        nonlocal a
        a = (a + 0x6D2B79F5) & MASK
        t = a
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & MASK
        return ((t ^ (t >> 14)) & MASK) / 4294967296

    return draw


def spread(v):
    return 1.4826 * float(np.median(np.abs(v - np.median(v))))


def window(values, t, need):
    w = values[max(0, t - YEAR + 1): t + 1]
    w = w[~np.isnan(w)]
    return w if len(w) >= need else None


def measured(w):
    n = len(w["closes"])
    c = np.array([math.nan if x is None else x for x in w["closes"]], float)
    cut = set(w["breaks"])
    r = np.full(n, math.nan)
    for i in range(1, n):
        if w["days"][i] in cut or w["days"][i - 1] in cut:
            continue
        r[i] = math.log(c[i] / c[i - 1])
    hist = w["hist"]
    at = {d: k for k, d in enumerate(hist["days"])} if hist else {}

    def column(key):
        out = np.full(n, math.nan)
        for i, d in enumerate(w["days"]):
            if d in at and hist[key][at[d]] is not None:
                out[i] = hist[key][at[d]]
        return out

    g, premium, pc, oi = (column(k) for k in ("g", "np", "pc", "oi"))
    lpc = np.where(pc > 0, np.log(np.where(pc > 0, pc, 1.0)), math.nan)
    doi = np.full(n, math.nan)
    for i in range(1, n):
        if oi[i] > 0 and oi[i - 1] > 0:
            doi[i] = math.log(oi[i] / oi[i - 1])
    day = np.full(n, math.nan)
    X = np.full((9, n), math.nan)
    for t in range(n):
        own = window(r, t, WARM)
        if math.isnan(r[t]) or own is None or spread(own) == 0:
            continue
        day[t] = spread(own)
    for t in range(HIGH - 1, n):
        if math.isnan(day[t]) or np.isnan(r[t - HIGH + 2: t + 1]).any():
            continue
        X[0, t] = r[t] / day[t]
        X[1, t] = r[t - WEEK + 1: t + 1].sum() / day[t]
        X[2, t] = r[t - MONTH + 1: t + 1].sum() / day[t]
        X[3, t] = math.log(np.std(r[t - MONTH + 1: t + 1], ddof=1) / day[t])
        level = np.concatenate([[0.0], np.cumsum(r[t - HIGH + 2: t + 1])])
        X[4, t] = (level[-1] - level.max()) / day[t]
    for t in range(n):
        for j, series in ((5, g), (7, lpc), (8, doi)):
            if math.isnan(series[t]):
                continue
            past = window(series, t, WARM_FLOW)
            if past is None:
                continue
            if j == 5:
                X[5, t] = stats.percentileofscore(past, series[t], kind="mean") / 100
            elif spread(past) > 0:
                X[j, t] = (series[t] - np.median(past)) / spread(past)
        if not math.isnan(premium[t]):
            past = window(np.abs(premium), t, WARM_FLOW)
            if past is not None and np.median(past) > 0:
                X[6, t] = premium[t] / np.median(past)
    return r, day, X


def first_come(where, d2, radius, bar):
    kept, last = [], -10**9
    for e in range(len(where)):
        if d2[e] <= radius and d2[e] < bar and where[e] - last >= GAP:
            kept.append(e)
            last = where[e]
    return kept


def cases_of(where, d2, bar):
    near = np.sort(d2[d2 < bar])
    if not len(near):
        return []
    for radius in near:
        kept = first_come(where, d2, radius, bar)
        if len(kept) >= CASES:
            return kept
    return first_come(where, d2, near[-1], bar)


def worth(where, w, h):
    gap = np.abs(np.subtract.outer(where, where))
    shared = np.clip(1 - gap / h, 0, None)
    return float(w.sum() ** 2 / (w @ shared @ w))


def middle_of(v, w):
    order = np.argsort(v, kind="stable")
    c = np.cumsum(w[order])
    return float(v[order][np.searchsorted(c, w.sum() / 2, side="right")])


def permuted(R, picks, w):
    m = R.shape[1]
    draw = mulberry32(SEED)
    nb = max(2, int(math.floor(m / BLOCK + 0.5)))
    cut = [int(math.floor(i * m / nb + 0.5)) for i in range(nb + 1)]
    D = np.empty((DRAWS + 1, R.shape[0]))
    seat = np.arange(m)
    for q in range(DRAWS + 1):
        order, shift = list(range(nb)), 0
        if q:
            shift = int(draw() * m)
            for i in range(nb - 1, 0, -1):
                j = int(draw() * (i + 1))
                order[i], order[j] = order[j], order[i]
        laid = np.concatenate([seat[cut[b]: cut[b + 1]] for b in order])
        home = np.empty(m, int)
        home[laid] = seat
        D[q] = R[:, home[(np.array(picks) + shift) % m]] @ w / w.sum()
    z = (D - D.mean(axis=0)) / D.std(axis=0)
    top = np.abs(z).max(axis=1)
    edge = np.sort(top)[len(top) - 1 - int(math.floor(LEVEL * len(top)))]
    share = lambda v: float(np.mean(top >= v - 1e-12))
    band = [[float(m0 - edge * s0), float(m0 + edge * s0)] for m0, s0 in zip(D.mean(axis=0), D.std(axis=0))]
    return D[0], z[0], [share(abs(v)) for v in z[0]], share(top[0]), band


def number(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else float(v)


def trimmed(v):
    if isinstance(v, float):
        return float(f"{v:.13g}")
    if isinstance(v, dict):
        return {k: trimmed(x) for k, x in v.items()}
    return [trimmed(x) for x in v] if isinstance(v, (list, tuple)) else v


def reference(w):
    r, day, X = measured(w)
    n = len(r)
    T = n - 1
    priced = [t for t in range(n) if not np.isnan(X[:5, t]).any()]
    if not priced:
        return {"status": "thin", "eligible": 0}
    if priced[-1] != T:
        return {"status": "unread", "eligible": 0}
    used, left, Z = [], [], []
    for j, name in enumerate(MEASURES):
        have = [t for t in priced if not math.isnan(X[j, t])]
        v = X[j, have]
        fits = j < 5 or (not math.isnan(X[j, T]) and len(have) >= MIN_SHARE * len(priced))
        if not fits or spread(v) == 0:
            left.append(name)
            continue
        used.append(name)
        Z.append(np.clip((X[j] - np.median(v)) / spread(v), -CLIP, CLIP))
    Z = np.array(Z)
    rows = [t for t in priced if not np.isnan(Z[:, t]).any()]
    el = [t for t in rows if t + 10 <= T and not np.isnan(r[t + 1: t + 11]).any()]
    out = {"measures": used, "left": left, "eligible": len(el), "typical": number(day[T])}
    if len(el) < MIN_SESSIONS:
        return {"status": "thin", **out}
    cov, shrink = ledoit_wolf(Z[:, rows].T)
    p = len(used)
    d2 = cdist(Z[:, el].T, Z[:, [T]].T, metric="mahalanobis", VI=np.linalg.inv(cov))[:, 0] ** 2
    where = np.array(el)
    picks = cases_of(where, d2, 2 * p)
    weight = 1 - d2[picks] / (2 * p)
    steps = range(-MONTH, 11)

    def path(t, to=10):
        walk = [0.0]
        for k in range(1, to + 1):
            walk.append(walk[-1] + r[t + k])
        back = [0.0]
        for k in range(MONTH):
            back.append(back[-1] - r[t - k])
        return np.array(back[:0:-1] + walk) / day[t]

    ways = np.array([path(t) for t in el])
    out.update({
        "shrink": float(shrink), "from": w["days"][el[0]], "to": w["days"][el[-1]],
        "state": [number(v) for v in X[:, T]], "scaled": [float(Z[used.index(m), T]) if m in used else None for m in MEASURES],
        "path": [float(v) for v in path(T, 0)],
        "fan": [[float(v) for v in np.quantile(ways, q, axis=0)] for q in BANDS],
        "far": [float(math.sqrt(v / (2 * p))) for v in d2],
        "cases": [{"day": w["days"][el[e]], "weight": float(weight[k]), "state": [number(v) for v in X[:, el[e]]],
                   "ahead": [float(ways[e, MONTH + h]) for h in HORIZONS],
                   "change": [w["closes"][el[e] + h] / w["closes"][el[e]] - 1 for h in HORIZONS]} for k, e in enumerate(picks)],
        "worth": [worth(where[picks], weight, h) if picks else 0.0 for h in HORIZONS],
        "usual": [float(np.median(ways[:, MONTH + h])) for h in HORIZONS],
    })
    if not picks or worth(where[picks], weight, 1) < MIN_WORTH:
        return {"status": "none", **out}
    R = np.array([(stats.rankdata(ways[:, MONTH + h]) - 0.5) / len(el) - 0.5 for h in HORIZONS])
    stat, z, each, pv, band = permuted(R, picks, weight)
    best = int(np.argmax(np.abs(z)))
    out.update({
        "beat": [float(0.5 + v) for v in stat], "z": [float(v) for v in z], "each": each, "p": pv,
        "band": [[0.5 + a, 0.5 + b] for a, b in band],
        "middle": [middle_of(ways[picks, MONTH + k], weight) for k in range(11)],
        "finding": {"horizon": HORIZONS[best], "up": bool(z[best] > 0)} if pv <= LEVEL else None,
    })
    return {"status": "ok", **out}


def student(rng, df, size):
    return rng.standard_t(df, size=size) * math.sqrt((df - 2) / df)


def ar(rng, rho, n):
    x = np.empty(n)
    x[0] = rng.standard_normal()
    for t in range(1, n):
        x[t] = rho * x[t - 1] + math.sqrt(1 - rho * rho) * rng.standard_normal()
    return x


def world(seed, n=251, hist=True, drift=0.0, start=0, drop=(), blank=(), breaks=(), last=None):
    rng = np.random.default_rng(seed)
    r = 0.02 * student(rng, 5, n)
    premium = ar(rng, 0.1, n) * np.exp(0.8 * ar(rng, 0.5, n)) + 25 * r
    pc = np.exp(0.3 * ar(rng, 0.45, n))
    grow = 0.01 * ar(rng, 0.2, n)
    g = ar(rng, 0.95, n)
    left = 0
    for t in range(n):
        panic = drift != 0 and (t == n - 1 or (left <= 0 and t < n - 12 and rng.random() < 0.09))
        if left > 0:
            r[t] += drift * 0.018
            left -= 1
        if panic:
            r[t] = 0.018 * (-2.6 + 0.4 * rng.standard_normal())
            premium[t] = -4.5 + 0.8 * rng.standard_normal()
            pc[t] = math.exp(0.9 + 0.12 * rng.standard_normal())
            grow[t] = 0.028 + 0.004 * rng.standard_normal()
            left = 5
    if last is not None:
        for k, v in enumerate(last):
            r[n - len(last) + k] = v
    days = weekdays(date(2025, 12, 18), n + 1)[1:]
    level = 100 * np.exp(np.concatenate([[0], np.cumsum(r[1:])]))
    for b in breaks:
        level[b:] *= 0.25
    out = {"days": days, "closes": [round(float(v), 4) for v in level], "breaks": [days[b] for b in breaks], "hist": None}
    if hist:
        oi = 1e6 * np.exp(np.cumsum(grow))
        first = weekdays(date(2025, 12, 18), 1)
        keep = [t for t in range(start, n) if t not in drop]
        lead = [] if start else first
        fill = lambda head, col: ([head] if lead else []) + [None if t in blank else col(t) for t in keep]
        out["hist"] = {
            "days": lead + [days[t] for t in keep],
            "g": fill(None, lambda t: round(float(1e6 * g[t]), 1)), "np": fill(125000, lambda t: int(round(1e6 * premium[t]))),
            "pc": fill(0.9, lambda t: round(float(pc[t]), 4)), "oi": fill(1000000, lambda t: int(round(oi[t]))),
        }
    return out


def worlds():
    yield "own", world(11)
    yield "fund", world(12, hist=False)
    yield "young", world(13, n=190, start=16, drop=(60, 61), blank=(90, 120, 121))
    yield "followed", world(35, drift=1.4)
    yield "fell", world(46, drift=-1.4)
    yield "split", world(15, breaks=(70,))
    yield "late", world(16, start=130)
    yield "apart", world(17, last=(-0.11, 0.09, -0.13, 0.10, -0.12))
    yield "short", world(18, n=160)
    yield "cut", world(19, breaks=(225,))
    yield "new", world(20, n=50)


def main():
    here = Path(__file__).resolve()
    out = {
        "provenance": {
            "generator": "tests/gen-analogue-fixtures.py", "sha256": hashlib.sha256(here.read_bytes()).hexdigest(),
            "numpy": np.__version__, "scipy": scipy.__version__, "sklearn": sklearn.__version__,
            "note": "Synthetic sessions only. No row comes from the feed.",
        },
        "worlds": {},
    }
    for key, w in worlds():
        e = reference(w)
        out["worlds"][key] = {**w, "expect": trimmed(e)}
        print(key.ljust(9), e["status"], "eligible", e["eligible"], "left", e.get("left"), "cases", len(e.get("cases", [])),
              "worth", [round(v, 2) for v in e.get("worth", [])], "p", e.get("p"), "finding", e.get("finding"))
    target = here.parent / "fixtures-analogue.json"
    target.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print("bytes", target.stat().st_size)


if __name__ == "__main__":
    sys.exit(main())
