import hashlib
import itertools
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

CASES, BAR, NEAR, GAP, HORIZONS, BLOCK, FDR = 12, 0.75, 3, 6, (1, 5, 10), 30, 0.1
YEAR, WARM, WARM_FLOW, WEEK, MONTH, HIGH, CLIP = 252, 63, 42, 5, 21, 63, 4.0
MIN_WORTH, MIN_SESSIONS, MIN_SHARE, LEVEL = 5, 100, 0.8, 0.05
MEASURES = ("r1", "r5", "r21", "vol", "high", "gamma", "premium", "putcall")
BANDS = (0.1, 0.25, 0.5, 0.75, 0.9)


def weekdays(first, count):
    out, d = [], first
    while len(out) < count:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d += timedelta(days=1)
    return out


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
        if c[i] > 0 and c[i - 1] > 0:
            r[i] = math.log(c[i] / c[i - 1])
    hist = w["hist"]
    at = {d: k for k, d in enumerate(hist["days"])} if hist else {}

    def column(key):
        out = np.full(n, math.nan)
        for i, d in enumerate(w["days"]):
            if d in at and hist[key][at[d]] is not None:
                out[i] = hist[key][at[d]]
        return out

    g, premium, pc = (column(k) for k in ("g", "np", "pc"))
    lpc = np.where(pc > 0, np.log(np.where(pc > 0, pc, 1.0)), math.nan)
    day = np.full(n, math.nan)
    X = np.full((8, n), math.nan)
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
        for j, series in ((5, g), (7, lpc)):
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
    nb = max(2, int(math.floor(m / BLOCK + 0.5)))
    cut = [int(math.floor(i * m / nb + 0.5)) for i in range(nb + 1)]
    seat, first, D = np.arange(m), np.array(picks), []
    for order in itertools.permutations(range(nb)):
        laid = np.concatenate([seat[cut[b]: cut[b + 1]] for b in order])
        home = np.empty(m, int)
        home[laid] = seat
        D.append(R[:, home[(first[None, :] + seat[:, None]) % m]] @ w / w.sum())
    D = np.concatenate(D, axis=1).T
    z = (D - D.mean(axis=0)) / D.std(axis=0)
    top = np.abs(z).max(axis=1)
    edge = np.sort(top)[len(top) - 1 - int(math.floor(LEVEL * len(top)))]
    share = lambda v: float(np.mean(top >= v - 1e-12))
    band = [[float(m0 - edge * s0), float(m0 + edge * s0)] for m0, s0 in zip(D.mean(axis=0), D.std(axis=0))]
    return D[0], z[0], [share(abs(v)) for v in z[0]], share(top[0]), band, len(D)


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
    used, left, Z, far = [], [], [], []
    for j, name in enumerate(MEASURES):
        have = [t for t in priced if not math.isnan(X[j, t])]
        v = X[j, have]
        fits = j < 5 or (not math.isnan(X[j, T]) and len(have) >= MIN_SHARE * len(priced))
        if not fits or spread(v) == 0:
            left.append(name)
            continue
        used.append(name)
        off = (X[j] - np.median(v)) / spread(v)
        far.append(float(off[T]))
        Z.append(np.clip(off, -CLIP, CLIP))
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
    bar = BAR * 2 * p
    picks = cases_of(where, d2, bar)
    weight = 1 - d2[picks] / bar
    closest = sorted(range(len(el)), key=lambda e: (d2[e], -el[e]))[:NEAR]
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
        "off": [far[used.index(m)] if m in used else None for m in MEASURES],
        "path": [float(v) for v in path(T, 0)],
        "fan": [[float(v) for v in np.quantile(ways, q, axis=0)] for q in BANDS],
        "far": [float(math.sqrt(v / (2 * p))) for v in d2],
        "cases": [{"day": w["days"][el[e]], "weight": float(weight[k]), "state": [number(v) for v in X[:, el[e]]],
                   "ahead": [float(ways[e, MONTH + h]) for h in HORIZONS],
                   "change": [w["closes"][el[e] + h] / w["closes"][el[e]] - 1 for h in HORIZONS]} for k, e in enumerate(picks)],
        "near": [{"day": w["days"][el[e]], "far": float(math.sqrt(d2[e] / (2 * p))), "counted": e in picks, "why": None if e in picks else "far" if d2[e] >= bar else "beside" if min(abs(el[e] - el[c]) for c in picks) < GAP else "missed", "change": [w["closes"][el[e] + h] / w["closes"][el[e]] - 1 for h in HORIZONS]} for e in closest],
        "year": [[float(ways[e, MONTH + h]) for e in range(len(el))] for h in HORIZONS],
        "worth": [worth(where[picks], weight, h) if picks else 0.0 for h in HORIZONS],
        "usual": [float(np.median(ways[:, MONTH + h])) for h in HORIZONS],
    })
    if not picks or worth(where[picks], weight, 1) < MIN_WORTH:
        return {"status": "none", **out}
    R = np.array([(stats.rankdata(ways[:, MONTH + h]) - 0.5) / len(el) - 0.5 for h in HORIZONS])
    stat, z, each, pv, band, count = permuted(R, picks, weight)
    best = int(np.argmax(np.abs(z)))
    out.update({
        "beat": [float(0.5 + v) for v in stat], "z": [float(v) for v in z], "each": each, "p": pv, "arrangements": count,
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


def world(seed, n=251, hist=True, drift=0.0, start=0, drop=(), blank=(), breaks=(), last=None, lost=()):
    rng = np.random.default_rng(seed)
    r = 0.02 * student(rng, 5, n)
    premium = ar(rng, 0.1, n) * np.exp(0.8 * ar(rng, 0.5, n)) + 25 * r
    pc = np.exp(0.3 * ar(rng, 0.45, n))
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
            left = 5
    if last is not None:
        for k, v in enumerate(last):
            r[n - len(last) + k] = v
    days = weekdays(date(2025, 12, 18), n + 1)[1:]
    level = 100 * np.exp(np.concatenate([[0], np.cumsum(r[1:])]))
    for b in breaks:
        level[b:] *= 0.25
    out = {"days": days, "closes": [None if t in lost else round(float(v), 4) for t, v in enumerate(level)], "breaks": [days[b] for b in breaks], "hist": None}
    if hist:
        first = weekdays(date(2025, 12, 18), 1)
        keep = [t for t in range(start, n) if t not in drop]
        lead = [] if start else first
        fill = lambda head, col: ([head] if lead else []) + [None if t in blank else col(t) for t in keep]
        out["hist"] = {
            "days": lead + [days[t] for t in keep],
            "g": fill(None, lambda t: round(float(1e6 * g[t]), 1)), "np": fill(125000, lambda t: int(round(1e6 * premium[t]))),
            "pc": fill(0.9, lambda t: round(float(pc[t]), 4)),
        }
    return out


def worlds():
    yield "own", world(11)
    yield "fund", world(12, hist=False)
    yield "young", world(13, n=190, start=16, drop=(60, 61), blank=(90, 120, 121))
    yield "followed", world(35, drift=1.4)
    yield "fell", world(41, drift=-1.4)
    yield "split", world(15, breaks=(70,))
    yield "late", world(16, start=130)
    yield "most", world(21, start=58)
    yield "part", world(22, start=85)
    yield "gap", world(23, lost=(110,))
    yield "apart", world(17, last=(-0.11, 0.09, -0.13, 0.10, -0.12))
    yield "short", world(18, n=160)
    yield "cut", world(19, breaks=(225,))
    yield "new", world(20, n=50)


def inside(days, closes, breaks, reports, sessions, move):
    c = np.array([math.nan if v is None else v for v in closes], float)
    whole = np.array([d not in breaks for d in days]) & (np.nan_to_num(c) > 0)
    kept = [i for i in range(len(days) - sessions) if whole[i: i + sessions + 1].all()]
    moved = np.array([c[i + sessions] / c[i] - 1 for i in kept])
    told = np.array([any(d in reports for d in days[i + 1: i + sessions + 1]) for i in kept], bool)
    near = np.abs(moved) <= move
    runs = np.split(np.array(kept, int), np.nonzero(np.diff(kept) > 1)[0] + 1) if kept else []
    alone = sum(1 + (int(r[-1] - r[0])) // sessions for r in runs)
    return {"sessions": sessions, "move": move, "windows": len(kept), "separate": alone, "inside": int(near.sum()),
            "share": float(near.mean()), "held": int(told.sum()), "heldInside": int((near & told).sum())}


def rejected(p, q):
    keep = stats.false_discovery_control(p, method="bh") <= q
    return [int(k) for k in np.nonzero(keep)[0]]


def nights():
    rng = np.random.default_rng(77)
    quiet = rng.uniform(size=60)
    some = np.concatenate([10 ** -rng.uniform(3.2, 5, size=6), rng.uniform(size=54)])
    tied = np.round(np.concatenate([[0.0008, 0.0008, 0.0021, 0.004], rng.uniform(size=36)]), 4)
    return [{"p": trimmed([float(v) for v in ps]), "reject": rejected(np.array(trimmed([float(v) for v in ps])), FDR)} for ps in (quiet, some, tied)]


def main():
    here = Path(__file__).resolve()
    out = {
        "provenance": {
            "generator": "tests/gen-analogue-fixtures.py", "sha256": hashlib.sha256(here.read_bytes()).hexdigest(),
            "numpy": np.__version__, "scipy": scipy.__version__, "sklearn": sklearn.__version__,
            "note": "Synthetic sessions only. No row comes from the feed.",
        },
        "worlds": {},
        "nights": nights(),
        "inside": [],
    }
    for name, seed, sessions, move, breaks in (("plain", 71, 5, 0.05, ()), ("tight", 71, 5, 0.012, ()), ("ten", 72, 10, 0.06, (90,)), ("one", 73, 1, 0.02, (40, 41))):
        w = world(seed, breaks=breaks)
        reports = [w["days"][k] for k in (30, 92, 155, 219)]
        closes = [None if k in (12, 180) and name == "one" else v for k, v in enumerate(w["closes"])]
        e = inside(w["days"], closes, w["breaks"], reports, sessions, move)
        out["inside"].append({"name": name, "days": w["days"], "closes": closes, "breaks": w["breaks"], "reports": reports, "expect": trimmed(e)})
        print(name, e)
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
