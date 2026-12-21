import hashlib
import json
import math
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np

WINDOW, MIN_DAYS, OTHERS, LOADING_T, LABEL_SHARE = 126, 120, 3, 2.0, 0.6
MARKET = "SPY"


def sessions(end, count):
    out, d = [], end
    while len(out) < count:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d -= timedelta(days=1)
    return out[::-1]


def student(rng, df, size):
    return rng.standard_t(df, size=size) * math.sqrt((df - 2) / df)


def closes(returns, start):
    return [round(float(v), 4) for v in start * np.exp(np.concatenate([[0], np.cumsum(returns)]))]


def half_up(v, shift):
    scaled = abs(v) * 10 ** shift
    return int(math.floor(scaled + 0.5 + 1e-12)) * (-1 if v < 0 else 1)


def line(y, x):
    keep = ~(np.isnan(y) | np.isnan(x))
    a = np.c_[np.ones(keep.sum()), x[keep]]
    coef, _, _, _ = np.linalg.lstsq(a, y[keep], rcond=None)
    e = np.full(len(y), np.nan)
    e[keep] = y[keep] - a @ coef
    sse = float(np.nansum(e ** 2))
    sst = float(((y[keep] - y[keep].mean()) ** 2).sum())
    spread = float(((x[keep] - x[keep].mean()) ** 2).sum())
    n = int(keep.sum())
    return {"beta": float(coef[1]), "e": e, "r2": 1 - sse / sst, "n": n, "t": float(coef[1]) / math.sqrt(sse / (n - 2) / spread)}


def mean_of_others(E, members, i):
    rest = np.array([E[j] for j in members if j != i])
    seen = (~np.isnan(rest)).sum(axis=0)
    out = np.where(np.isnan(rest), 0, rest).sum(axis=0) / np.maximum(seen, 1)
    out[seen < OTHERS] = np.nan
    return out


def in_common(E, members):
    top, bottom = 0.0, 0.0
    for t in range(E.shape[1]):
        v = [E[j][t] for j in members if not math.isnan(E[j][t])]
        n = len(v)
        if n < 2:
            continue
        crossed = [v[a] * v[b] for a in range(n) for b in range(n) if a != b]
        top += sum(crossed) / len(crossed)
        bottom += sum(x * x for x in v) / n
    return min(1.0, max(0.0, top / bottom))


def typical(e):
    v = e[~np.isnan(e)]
    return 1.4826 * float(np.median(np.abs(v - np.median(v))))


def build(seed):
    rng = np.random.default_rng(seed)
    days = sessions(date(2026, 11, 27), WINDOW + 1)
    m = 0.009 * student(rng, 6, WINDOW)
    chips, oil, bank, care, metal, staples = (student(rng, 5, WINDOW) for _ in range(6))
    names = []

    def add(t, beta, factor, load, own, sector, industry, group=-1):
        r = beta * m + 0.012 * load * factor + own * student(rng, 5, WINDOW)
        names.append({"t": t, "r": r, "sector": sector, "industry": industry, "group": group, "breaks": []})

    for k, load in enumerate((1.3, 1.1, 1.0, 0.9, 0.8, 0.6)):
        add(f"SYA10{k + 1}", 1.2 + 0.15 * k, chips, load, 0.009, "Technology", "Semiconductors" if k < 5 else "Computer hardware", 0)
    for k, load in enumerate((1.0, 0.9, 1.1)):
        add(f"SYB20{k + 1}", 0.7 + 0.1 * k, oil, load, 0.006, "Energy", "Oil & gas integrated", 1)
    for k in range(3):
        add(f"SYB21{k + 1}", 0.8, oil, 0.5, 0.012, "Energy", None)
    for k, load in enumerate((0.7, 0.6, 0.5, 0.6, 0.4)):
        add(f"SYC30{k + 1}", 1.0 + 0.05 * k, bank, load, 0.011, "Financial services", "Banks")
    for k, load in enumerate((0.8, 0.7, 0.6, 0.7, -0.9)):
        add(f"SYD40{k + 1}", 0.6, care, load, 0.01, "Healthcare", f"Line {k + 1}")
    for k in range(4):
        add(f"SYE50{k + 1}", 0.5 + 0.1 * k, staples, 0.0, 0.01, "Consumer defensive", None)
    add("SYF601", 1.4, chips, 0.0, 0.02, "Real estate", None)
    add("SYG701", 0.9, chips, 0.0, 0.015, None, None)
    funds = []
    for k, load in enumerate((0.8, 0.9, 1.4, 1.2, 0.5)):
        r = (0.3 + 0.2 * k) * m + 0.012 * load * metal + 0.004 * student(rng, 5, WINDOW)
        funds.append({"t": f"SYM80{k + 1}", "r": r, "set": "Metals funds", "breaks": []})
    funds.append({"t": "SYQ901", "r": 1.2 * m + 0.004 * student(rng, 5, WINDOW), "set": None, "breaks": []})
    market = closes(m, 500)
    for x in names + funds:
        x["c"] = closes(x["r"], 50)
    by = {x["t"]: x for x in names}
    by["SYA103"]["c"][40] = None
    by["SYB202"]["c"][70] = None
    by["SYC303"]["breaks"] = [days[90]]
    by["SYC303"]["c"] = [v if i < 90 else round(v / 4, 4) for i, v in enumerate(by["SYC303"]["c"])]
    return days, market, names, funds


def returns(c, days, breaks):
    out = np.full(WINDOW, np.nan)
    for i in range(1, len(c)):
        if c[i] is None or c[i - 1] is None or days[i] in breaks or days[i - 1] in breaks:
            continue
        out[i - 1] = math.log(c[i] / c[i - 1])
    return out


def reference(days, market, names, funds):
    m = returns(market, days, [])
    rows = names + funds
    R = [returns(x["c"], days, x["breaks"]) for x in rows]
    fits = [line(r, m) for r in R]
    E = np.array([f["e"] for f in fits])
    N = len(names)
    sectors = sorted({x["sector"] for x in names if x["sector"]})
    groups = [[i for i, x in enumerate(names) if x["group"] == g] for g in (0, 1)]
    metal = [N + k for k, x in enumerate(funds) if x["set"]]
    out = []
    for i, x in enumerate(rows):
        if i >= N:
            tries = [("funds", metal)] if x["set"] else []
        elif x["group"] >= 0 and len(groups[x["group"]]) > OTHERS:
            tries = [("group", groups[x["group"]])]
        else:
            tries = [("industry", [j for j, y in enumerate(names) if x["industry"] and y["industry"] == x["industry"]]),
                     ("sector", [j for j, y in enumerate(names) if x["sector"] and y["sector"] == x["sector"]])]
        found = None
        for by, members in tries:
            if len(members) <= OTHERS:
                continue
            f = line(E[i], mean_of_others(E, members, i))
            if f["n"] >= MIN_DAYS and f["t"] >= LOADING_T:
                found = (by, members, f)
                break
        by, members, f = found or (None, [], None)
        label = x.get("sector") if by == "sector" else x.get("industry") if by == "industry" else x.get("set") if by == "funds" else None
        if by == "group":
            lines = [names[j]["industry"] for j in members]
            top = max(sorted({v for v in lines if v}), key=lines.count)
            label = top if lines.count(top) / len(lines) >= LABEL_SHARE else None
        share = half_up(fits[i]["r2"], 2), half_up((1 - fits[i]["r2"]) * f["r2"], 2) if f else 0
        out.append({
            "t": x["t"], "by": by, "label": label, "beta": half_up(fits[i]["beta"], 2) / 100,
            "loading": half_up(f["beta"], 2) / 100 if f else None, "shared": half_up(in_common(E, members), 3) / 1000 if f else None,
            "market": share[0], "group": share[1], "typical": half_up(typical(f["e"] if f else E[i]), 5) / 1e5,
            "last": None if math.isnan(R[i][-1]) else half_up(R[i][-1], 4) / 1e4, "others": [rows[j]["t"] for j in members if j != i],
        })
    payload = {
        "status": "ok", "basis": {"market": MARKET, "window": WINDOW, "from": days[0], "to": days[-1], "partners": 5},
        "t": [x["t"] for x in names], "sectors": sectors, "sec": [sectors.index(x["sector"]) if x["sector"] else -1 for x in names],
        "bm": [half_up(f["beta"], 2) for f in fits[:N]], "r2": [half_up(f["r2"], 2) for f in fits[:N]], "n": [f["n"] for f in fits[:N]],
        "g": [x["group"] for x in names], "p": [[] for _ in names],
        "groups": [{"m": g, "r": 60, "sec": sectors.index(names[g[0]]["sector"])} for g in groups],
    }
    return payload, out, half_up(m[-1], 5) / 1e5


def splits(rng, rows):
    beta = {x["t"]: x["beta"] for x in rows}
    out = []
    for k in range(60):
        x = rows[int(rng.integers(len(rows)))]
        market, move = round(float(rng.normal(0, 0.01)), 5), round(float(rng.normal(0, 0.03)), 5)
        priced = {t: round(float(rng.normal(0, 0.03)), 5) for t in x["others"] if rng.random() < (0.35 if k % 3 else 1.0)}
        total, wide = math.log(1 + move), math.log(1 + market)
        first = x["beta"] * wide
        rest = [math.log(1 + v) - beta[t] * wide for t, v in priced.items()]
        K, n = len(x["others"]), len(rest)
        e = {"parts": None, "missing": None, "times": None}
        scale = move / total if move != 0 else 1.0
        if x["by"] and n >= OTHERS:
            common = x["shared"]
            loading = x["loading"] * (common + (1 - common) / K) / (common + (1 - common) / n)
            second = loading * float(np.mean(rest))
            told = min(0.99, (x["group"] / 100) / (1 - x["market"] / 100))
            kept = (common + (1 - common) / K) / (common + (1 - common) / n)
            day = x["typical"] * math.sqrt((1 - told * kept) / (1 - told))
            e = {"parts": [first * scale, second * scale, (total - first - second) * scale], "missing": None, "times": (total - first - second) / day, "loading": loading}
        elif x["by"]:
            e = {"parts": [first * scale, (total - first) * scale], "missing": "few", "times": None, "loading": None}
        else:
            e = {"parts": [first * scale, (total - first) * scale], "missing": None, "times": (total - first) / x["typical"], "loading": None}
        out.append({"t": x["t"], "move": move, "market": market, "moves": priced, "expect": {**e, "priced": n, "of": K}})
    return out


def main():
    here = Path(__file__).resolve()
    days, market, names, funds = build(7)
    payload, rows, last = reference(days, market, names, funds)
    out = {
        "provenance": {"generator": "tests/gen-attrib-fixtures.py", "sha256": hashlib.sha256(here.read_bytes()).hexdigest(), "numpy": np.__version__,
                       "note": "Synthetic returns only. The market fund's closes are invented and every other ticker is in the fixture namespace."},
        "days": days, "market": market, "last": last,
        "names": [{"t": x["t"], "sector": x["sector"], "industry": x["industry"], "breaks": x["breaks"], "closes": x["c"]} for x in names],
        "funds": [{"t": x["t"], "set": x["set"], "breaks": x["breaks"], "closes": x["c"]} for x in funds],
        "payload": payload, "expect": rows, "splits": splits(np.random.default_rng(99), rows),
    }
    target = here.parent / "fixtures-attrib.json"
    target.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    for x in rows:
        print(x["t"], x["by"], x["label"], "beta", x["beta"], "loading", x["loading"], "shared", x["shared"], "shares", x["market"], x["group"], "typical", x["typical"], "others", len(x["others"]))
    print("bytes", target.stat().st_size)


if __name__ == "__main__":
    sys.exit(main())
