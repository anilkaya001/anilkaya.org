import hashlib
import json
import math
import sys
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import numpy as np
import scipy
from scipy import stats

Z = 1.96
RANK_VAR = 1.06
MIN_DAYS = 20
RECENT = 63
CLAMP = 0.999999


def r4(x):
    q = Decimal(repr(abs(float(x)))).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
    v = float(q)
    return -v if x < 0 and v != 0 else v


def wilson(k, n):
    p = k / n
    z2 = Z * Z
    d = 1 + z2 / n
    c = (p + z2 / (2 * n)) / d
    m = (Z * math.sqrt(p * (1 - p) / n + z2 / (4 * n * n))) / d
    return max(0.0, c - m), min(1.0, c + m)


def move(row, basis):
    net, o, c, prev = row
    start = prev if basis == "day" else o
    if c is None or start is None or not (c > 0) or not (start > 0):
        return None
    return math.log(c / start)


def measure(rows, basis):
    pairs = []
    for row in rows:
        y = move(row, basis)
        if row[0] is not None and y is not None:
            pairs.append((row[0], y))
    k = n = 0
    for x, y in pairs:
        if x == 0 or y == 0:
            continue
        n += 1
        if (x > 0) == (y > 0):
            k += 1
    same = None
    if n >= MIN_DAYS:
        lo, hi = wilson(k, n)
        same = {"k": k, "n": n, "share": r4(k / n), "lo": r4(lo), "hi": r4(hi)}
    corr = None
    if len(pairs) >= MIN_DAYS:
        xs = [p[0] for p in pairs]
        ys = [p[1] for p in pairs]
        if len(set(xs)) > 1 and len(set(ys)) > 1:
            r = float(stats.spearmanr(xs, ys).statistic)
            held = max(-CLAMP, min(CLAMP, r))
            se = math.sqrt(RANK_VAR / (len(pairs) - 3))
            mid = math.atanh(held)
            corr = {"r": r4(r), "n": len(pairs), "lo": r4(math.tanh(mid - Z * se)), "hi": r4(math.tanh(mid + Z * se))}
    return {"n": len(pairs), "sameSign": same, "corr": corr}


def follow(rows, basis):
    whole = measure(rows, basis)
    recent = measure(rows[-RECENT:], basis)
    return {"basis": basis, "n": whole["n"], "sameSign": whole["sameSign"], "corr": whole["corr"],
            "recent": {"days": RECENT, "n": recent["n"], "sameSign": recent["sameSign"], "corr": recent["corr"]}}


def world(seed, days, link, holes=0.0, zeros=0.0, ties=False, flat=False):
    rng = np.random.default_rng(seed)
    rows = []
    level = 20000.0
    for i in range(days):
        gap = float(rng.normal(0, 0.004))
        session = float(rng.normal(0, 0.011))
        prev = level
        o = prev * math.exp(gap)
        c = o * math.exp(session)
        level = c
        net = link * session * 6e10 + float(rng.normal(0, 4e8))
        net = int(round(net / 1e6) * 1e6) if ties else int(round(net))
        if flat:
            net = 250000000
        if rng.random() < zeros:
            net = 0
        row = [net, round(o, 2), round(c, 2), round(prev, 2)]
        if rng.random() < holes:
            row[int(rng.integers(1, 4))] = None
        if rng.random() < holes / 2:
            row[1] = row[2] = row[3] = None
        rows.append(row)
    return rows


WORLDS = [
    ("a year, linked", dict(seed=11, days=252, link=1.0)),
    ("a year, no link", dict(seed=12, days=252, link=0.0)),
    ("a year, against", dict(seed=13, days=252, link=-0.6)),
    ("holes and zeros", dict(seed=14, days=252, link=0.5, holes=0.12, zeros=0.06)),
    ("ties in the tide", dict(seed=15, days=180, link=0.3, ties=True, zeros=0.03)),
    ("nineteen days", dict(seed=16, days=19, link=1.0)),
    ("twenty days", dict(seed=17, days=20, link=1.0)),
    ("forty days", dict(seed=18, days=40, link=0.8, holes=0.1)),
    ("a tide that never moves", dict(seed=19, days=60, link=0.0, flat=True)),
    ("mostly holes", dict(seed=20, days=120, link=0.7, holes=0.9)),
]


def main():
    here = Path(__file__).resolve()
    out = {
        "provenance": {
            "generator": "tests/gen-tide-fixtures.py",
            "generatorSha256": hashlib.sha256(here.read_bytes()).hexdigest(),
            "python": sys.version.split()[0], "numpy": np.__version__, "scipy": scipy.__version__,
            "nature": "synthetic: seeded random walks, not feed data",
        },
        "constants": {"z": Z, "rankVar": RANK_VAR, "minDays": MIN_DAYS, "recentDays": RECENT},
        "worlds": [],
    }
    for name, spec in WORLDS:
        rows = world(**spec)
        out["worlds"].append({"name": name, "rows": rows, "session": follow(rows, "session"), "day": follow(rows, "day")})
    target = here.parent / "fixtures-tide-daily.json"
    target.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(f"wrote {target.name}: {len(out['worlds'])} worlds")


if __name__ == "__main__":
    main()
