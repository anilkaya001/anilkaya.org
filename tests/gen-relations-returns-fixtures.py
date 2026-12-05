import hashlib
import json
import math
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import scipy
from scipy import stats
from scipy.cluster import hierarchy
from scipy.spatial.distance import squareform

WINDOW = 126
MIN_DAYS = 120
MIN_HALF = 30
Q = 0.05
FLOOR = 0.3
RANK_VAR = 1.06
GROUP_AT = 0.5
GROUP_MIN = 3
Z975 = 1.959963984540054
CLAMP = 0.999999


def sessions(end, count):
    out = []
    d = end
    while len(out) < count:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d -= timedelta(days=1)
    return out[::-1]


def closes_from(returns, start):
    level = start
    out = [round(level, 4)]
    for r in returns:
        level *= math.exp(r)
        out.append(round(level, 4))
    return out


def student(rng, df, size):
    return rng.standard_t(df, size=size) * math.sqrt((df - 2) / df)


def world(seed, groups, singles, extra_days=6, hold_out=None):
    rng = np.random.default_rng(seed)
    days = sessions(date(2026, 11, 27), WINDOW + 1 + extra_days)
    steps = len(days) - 1
    market = 0.009 * student(rng, 6, steps)
    names = []
    series = {}
    for gi, (size, load) in enumerate(groups):
        factor = student(rng, 5, steps)
        for k in range(size):
            beta = float(rng.uniform(0.4, 1.8))
            own = student(rng, 5, steps)
            r = beta * market + 0.015 * (math.sqrt(load) * factor + math.sqrt(1 - load) * own)
            t = "SYR%d%02d" % (gi, k)
            names.append({"t": t, "sector": "Sector %d" % (gi % 3), "beta": beta})
            series[t] = r
    for k in range(singles):
        beta = float(rng.uniform(0.2, 1.6))
        r = beta * market + 0.02 * student(rng, 5, steps)
        t = "SYS%03d" % k
        names.append({"t": t, "sector": None if k % 4 == 0 else "Sector %d" % (k % 3), "beta": beta})
        series[t] = r
    bars = {"SPY": [[d, c] for d, c in zip(days, closes_from(market, 400.0))]}
    for n in names:
        bars[n["t"]] = [[d, c] for d, c in zip(days, closes_from(series[n["t"]], float(rng.uniform(8, 600))))]
    return {"days": days, "names": names, "bars": bars, "breaks": {}}


def returns_on(dates, bars, breaks):
    close = {d: c for d, c in bars if c is not None and c > 0}
    cut = set(breaks)
    out = np.full(len(dates) - 1, np.nan)
    for i in range(1, len(dates)):
        a = close.get(dates[i - 1])
        b = close.get(dates[i])
        if a is None or b is None or dates[i] in cut or dates[i - 1] in cut:
            continue
        out[i - 1] = math.log(b / a)
    return out


def residual(y, m):
    ok = np.isfinite(y) & np.isfinite(m)
    n = int(ok.sum())
    if n < 3:
        return None
    X = np.column_stack([np.ones(n), m[ok]])
    coef, *_ = np.linalg.lstsq(X, y[ok], rcond=None)
    e = np.full(len(y), np.nan)
    e[ok] = y[ok] - X @ coef
    sst = float(((y[ok] - y[ok].mean()) ** 2).sum())
    if sst <= 0 or float(((m[ok] - m[ok].mean()) ** 2).sum()) <= 0:
        return None
    r2 = max(0.0, 1 - float((e[ok] ** 2).sum()) / sst)
    return {"e": e, "alpha": float(coef[0]), "beta": float(coef[1]), "r2": r2, "n": n}


def rank_corr(a, b, lo, hi):
    ok = np.isfinite(a[lo:hi]) & np.isfinite(b[lo:hi])
    n = int(ok.sum())
    if n < 3:
        return None, n
    x = a[lo:hi][ok]
    y = b[lo:hi][ok]
    if np.all(x == x[0]) or np.all(y == y[0]):
        return None, n
    return float(stats.spearmanr(x, y).statistic), n


def rank_p(r, n):
    rr = min(max(r, -CLAMP), CLAMP)
    return float(2 * stats.norm.sf(abs(math.atanh(rr)) * math.sqrt((n - 3) / RANK_VAR)))


def rank_interval(r, n):
    rr = min(max(r, -CLAMP), CLAMP)
    z = math.atanh(rr)
    se = math.sqrt(RANK_VAR / (n - 3))
    return [math.tanh(z - Z975 * se), math.tanh(z + Z975 * se)]


def reference(w, session, keep_pairs=True):
    spy = w["bars"]["SPY"]
    dates = sorted(d for d, c in spy if c and c > 0 and d <= session)[-(WINDOW + 1):]
    m = returns_on(dates, spy, w["breaks"].get("SPY", []))
    W = len(m)
    H = W // 2
    rows = []
    short = []
    for n in sorted(w["names"], key=lambda x: x["t"]):
        fit = residual(returns_on(dates, w["bars"][n["t"]], w["breaks"].get(n["t"], [])), m)
        if fit is None or fit["n"] < MIN_DAYS:
            short.append(n["t"])
            continue
        rows.append({"t": n["t"], "sector": n["sector"], **fit})
    N = len(rows)
    R = np.zeros((N, N))
    pairs = []
    untested = 0
    for i in range(N):
        for j in range(i + 1, N):
            r, n = rank_corr(rows[i]["e"], rows[j]["e"], 0, W)
            if r is None or n < MIN_DAYS:
                untested += 1
                continue
            R[i, j] = R[j, i] = r
            pairs.append({"i": i, "j": j, "r": r, "n": n, "p": rank_p(r, n)})
    mm = len(pairs)
    hm = sum(1 / k for k in range(1, mm + 1))
    ranked = sorted(pairs, key=lambda x: (x["p"], x["i"], x["j"]))
    k = 0
    for idx, x in enumerate(ranked):
        if x["p"] <= (idx + 1) * Q / (mm * hm):
            k = idx + 1
    held = []
    against = 0
    unstable = 0
    for x in ranked[:k]:
        if abs(x["r"]) < FLOOR:
            continue
        r1, n1 = rank_corr(rows[x["i"]]["e"], rows[x["j"]]["e"], 0, H)
        r2, n2 = rank_corr(rows[x["i"]]["e"], rows[x["j"]]["e"], H, W)
        s = math.copysign(1, x["r"])
        if r1 is None or r2 is None or n1 < MIN_HALF or n2 < MIN_HALF or r1 == 0 or r2 == 0 or math.copysign(1, r1) != s or math.copysign(1, r2) != s:
            unstable += 1
            continue
        if x["r"] < 0:
            against += 1
            continue
        held.append({**x, "r1": r1, "r2": r2, "ci": rank_interval(x["r"], x["n"])})
    held.sort(key=lambda x: (-x["r"], x["i"], x["j"]))
    D = 1 - R
    np.fill_diagonal(D, 0)
    labels = hierarchy.fcluster(hierarchy.linkage(squareform(D, checks=False), method="average"), t=1 - GROUP_AT, criterion="distance")
    clusters = {}
    for i, lab in enumerate(labels):
        clusters.setdefault(int(lab), []).append(rows[i]["t"])
    groups = sorted([sorted(g) for g in clusters.values() if len(g) >= GROUP_MIN], key=lambda g: (-len(g), g[0]))
    return {
        "from": dates[0], "to": dates[-1], "short": short,
        "names": [{"t": x["t"], "alpha": x["alpha"], "beta": x["beta"], "r2": x["r2"], "n": x["n"]} for x in rows],
        "tested": mm, "untested": untested, "hm": hm, "rejected": k, "cut": ranked[k - 1]["p"] if k else None,
        "pairs": [[x["i"], x["j"], x["r"], x["n"], x["p"]] for x in pairs] if keep_pairs else None,
        "held": [{"a": rows[x["i"]]["t"], "b": rows[x["j"]]["t"], "r": x["r"], "r1": x["r1"], "r2": x["r2"], "n": x["n"], "lo": x["ci"][0], "hi": x["ci"][1]} for x in held],
        "against": against, "unstable": unstable, "groups": groups,
    }


def numeric_world():
    w = world(20261205, [(5, 0.75), (4, 0.6)], 31)
    days = w["days"]
    names = [n["t"] for n in w["names"]]
    w["bars"][names[1]] = [b for b in w["bars"][names[1]] if b[0] not in (days[40], days[41], days[90])]
    w["bars"][names[6]] = [b for b in w["bars"][names[6]] if b[0] != days[70]]
    w["bars"][names[12]] = w["bars"][names[12]][-(MIN_DAYS - 10):]
    split = days[60]
    w["bars"][names[3]] = [[d, round(c / 10, 4) if d >= split else c] for d, c in w["bars"][names[3]]]
    w["breaks"][names[3]] = [split]
    twin = dict(w["bars"][names[9]])
    w["names"].append({"t": "SYT000", "sector": "Sector 1", "beta": w["names"][9]["beta"]})
    w["bars"]["SYT000"] = [[d, c] for d, c in twin.items()]
    flat = w["bars"][names[20]]
    for k in range(50, 58):
        flat[k][1] = flat[49][1]
    return w


def group_world():
    return world(77, [(9, 0.8), (7, 0.75), (6, 0.8), (5, 0.7), (4, 0.72)], 29)


def main():
    here = Path(__file__).resolve()
    session = "2026-11-27"
    out = {
        "provenance": {
            "generator": "tests/gen-relations-returns-fixtures.py",
            "sha256": hashlib.sha256(here.read_bytes()).hexdigest(),
            "numpy": np.__version__, "scipy": scipy.__version__,
            "note": "Synthetic returns only. Every ticker is in the fixture namespace except the market fund, whose closes are invented.",
        },
        "constants": {"WINDOW": WINDOW, "MIN_DAYS": MIN_DAYS, "MIN_HALF": MIN_HALF, "Q": Q, "FLOOR": FLOOR, "RANK_VAR": RANK_VAR, "GROUP_AT": GROUP_AT, "GROUP_MIN": GROUP_MIN},
        "session": session,
        "worlds": {},
    }
    for key, w in (("numeric", numeric_world()), ("groups", group_world())):
        closes = {}
        for t, bars in w["bars"].items():
            at = dict(bars)
            closes[t] = [at.get(d) for d in w["days"]]
        out["worlds"][key] = {
            "days": w["days"],
            "names": [{"t": n["t"], "sector": n["sector"]} for n in w["names"]],
            "closes": closes, "breaks": w["breaks"],
            "expect": reference(w, session, keep_pairs=key == "numeric"),
        }
    target = here.parent / "fixtures-relations-returns.json"
    target.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    e = out["worlds"]["numeric"]["expect"]
    g = out["worlds"]["groups"]["expect"]
    print("numeric: names", len(e["names"]), "short", e["short"], "tested", e["tested"], "untested", e["untested"], "rejected", e["rejected"], "held", len(e["held"]), "against", e["against"], "unstable", e["unstable"], "groups", [len(x) for x in e["groups"]])
    print("groups: names", len(g["names"]), "tested", g["tested"], "rejected", g["rejected"], "held", len(g["held"]), "groups", [len(x) for x in g["groups"]])
    print("bytes", target.stat().st_size)


if __name__ == "__main__":
    sys.exit(main())
