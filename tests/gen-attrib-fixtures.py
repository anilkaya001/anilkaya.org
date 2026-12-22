import hashlib
import json
import math
import sys
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import numpy as np

WINDOW, MIN_DAYS, OTHERS, LOADING_T, LEAST_SHARE, LABEL_SHARE, SPAN = 126, 120, 3, 2.0, 0.05, 0.6, 1.96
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


def units(v, shift=0):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    n = int(Decimal(repr(float(abs(v)))).scaleb(shift).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    return -n if v < 0 else n


def line(y, x):
    keep = ~(np.isnan(y) | np.isnan(x))
    a = np.c_[np.ones(keep.sum()), x[keep]]
    bread = np.linalg.inv(a.T @ a)
    coef = bread @ a.T @ y[keep]
    e = np.full(len(y), np.nan)
    e[keep] = y[keep] - a @ coef
    hat = np.einsum("ij,jk,ik->i", a, bread, a)
    meat = a.T @ np.diag((e[keep] / (1 - hat)) ** 2) @ a
    sse, sst, n = float(np.nansum(e ** 2)), float(((y[keep] - y[keep].mean()) ** 2).sum()), int(keep.sum())
    plain = math.sqrt(sse / (n - 2) * bread[1, 1])
    return {"beta": float(coef[1]), "e": e, "r2": 1 - sse / sst, "n": n, "t": float(coef[1]) / plain, "se": math.sqrt(float((bread @ meat @ bread)[1, 1]))}


def mean_of_others(E, members, i, least):
    rest = np.array([E[j] for j in members if j != i])
    seen = (~np.isnan(rest)).sum(axis=0)
    out = np.where(np.isnan(rest), 0, rest).sum(axis=0) / np.maximum(seen, 1)
    out[seen < least] = np.nan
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


def share_against(own_noise, load, m, side, rng_part):
    r = 0.9 * m + load * side + own_noise * rng_part
    f = line(r, m)
    g = line(f["e"], side)
    return (1 - f["r2"]) * g["r2"], g["t"], r


def at_share(goal, m, side, noise):
    low, high = 0.0, 3.0
    for _ in range(60):
        mid = (low + high) / 2
        if share_against(0.012, mid, m, side, noise)[0] < goal:
            low = mid
        else:
            high = mid
    return share_against(0.012, high, m, side, noise)


def build(seed):
    rng = np.random.default_rng(seed)
    days = sessions(date(2026, 11, 27), WINDOW + 1)
    m = 0.009 * student(rng, 6, WINDOW)
    chips, oil, bank, care, gold, silver, rail, water = (student(rng, 5, WINDOW) for _ in range(8))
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
        add(f"SYE50{k + 1}", 0.5 + 0.1 * k, water, 0.0, 0.01, "Consumer defensive", None)
    add("SYF601", 1.4, chips, 0.0, 0.02, "Real estate", None)
    add("SYG701", 0.9, chips, 0.0, 0.015, None, None)
    for code, goal in (("SYH81", 0.0507), ("SYJ82", 0.0493)):
        own = []
        for k in range(4):
            r = 0.9 * m + 0.012 * rail + 0.006 * student(rng, 5, WINDOW)
            own.append(line(r, m)["e"])
            names.append({"t": f"{code}{k + 2}", "r": r, "sector": None, "industry": f"Rail {code}", "group": -1, "breaks": []})
        share, t, r = at_share(goal, m, np.mean(own, axis=0), student(rng, 8, WINDOW))
        names.append({"t": f"{code}1", "r": r, "sector": None, "industry": f"Rail {code}", "group": -1, "breaks": []})
    funds = []
    for t, beta, factor, load, own, kind, holds in (
        ("SYM801", 0.1, gold, 1.0, 0.0005, "Gold", True), ("SYM802", 0.1, gold, 1.0, 0.0006, "Gold", True), ("SYM803", 0.3, silver, 1.8, 0.002, "Silver", True),
        ("SYM804", 0.4, gold, 1.9, 0.004, "Miners", False), ("SYM805", 0.5, gold, 2.1, 0.005, "Miners", False), ("SYM806", 0.6, gold, 2.0, 0.006, "Miners", False), ("SYM807", 0.8, gold, 1.1, 0.01, "Miners", False),
        ("SYQ901", 1.2, gold, 0.0, 0.004, None, False)):
        funds.append({"t": t, "r": beta * m + 0.012 * load * factor + own * student(rng, 5, WINDOW), "set": kind, "holds": holds, "breaks": []})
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


REACTS = {0: ["SYA104", "SYC302"], 1: ["SYA101", "SYD401", "SYD402"], 2: ["SYM805"]}


def reference(days, market, names, funds):
    m = returns(market, days, [])
    rows = names + funds
    R = [returns(x["c"], days, x["breaks"]) for x in rows]
    fits = [line(r, m) for r in R]
    E = np.array([f["e"] for f in fits])
    N = len(names)
    sectors = sorted({x["sector"] for x in names if x["sector"]})
    groups = [[i for i, x in enumerate(names) if x["group"] == g] for g in (0, 1)]
    out, year = [], np.zeros(36, dtype=int)
    for i, x in enumerate(rows):
        same = lambda key: [j for j, y in enumerate(names) if x.get(key) and y[key] == x[key]]
        if i >= N:
            like = [N + k for k, y in enumerate(funds) if x["set"] and y["set"] == x["set"]]
            tries = [("funds", like, 1 if x["holds"] else OTHERS)] if like else []
        else:
            tries = ([("group", groups[x["group"]], OTHERS)] if x["group"] >= 0 else []) + [("industry", same("industry"), OTHERS), ("sector", same("sector"), OTHERS)]
        found = None
        for by, members, least in tries:
            if len(members) <= least:
                continue
            f = line(E[i], mean_of_others(E, members, i, least))
            if f["n"] >= MIN_DAYS and f["t"] >= LOADING_T and (1 - fits[i]["r2"]) * f["r2"] >= LEAST_SHARE:
                found = (by, members, least, f)
                break
        by, members, least, f = found or (None, [], OTHERS, None)
        label = x.get("sector") if by == "sector" else x.get("industry") if by == "industry" else x.get("set") if by == "funds" else None
        if by == "group":
            lines = [names[j]["industry"] for j in members]
            top = max(sorted({v for v in lines if v}), key=lines.count)
            label = top if lines.count(top) / len(lines) >= LABEL_SHARE else None
        e = f["e"] if f else E[i]
        usual = units(typical(e), 5)
        past = lambda k: int(np.nansum(np.abs(e) >= k * usual / 1e5))
        out.append({
            "t": x["t"], "by": by, "label": label, "least": least, "beta": units(fits[i]["beta"], 2), "betaSe": units(fits[i]["se"], 3),
            "loading": units(f["beta"], 2) if f else None, "loadingSe": units(f["se"], 3) if f else None, "shared": units(in_common(E, members), 3) if f else None,
            "market": units(fits[i]["r2"], 2), "group": units((1 - fits[i]["r2"]) * f["r2"], 2) if f else 0, "typical": usual, "past": [past(2), past(3)],
            "last": None if math.isnan(R[i][-1]) else units(math.expm1(R[i][-1]), 4), "others": [rows[j]["t"] for j in members if j != i],
            "named": x["set"] if i >= N and x["holds"] and not by else None,
        })
        if i < N:
            seen = e[~np.isnan(e)] / (usual / 1e5)
            year += np.array([np.sum(seen < -4.25)] + [np.sum((seen >= a) & (seen < a + 0.25)) for a in np.arange(-4.25, 4.25, 0.25)] + [np.sum(seen >= 4.25)])
    payload = {
        "status": "ok", "sessionDate": days[-1], "basis": {"market": MARKET, "window": WINDOW, "from": days[0], "to": days[-1], "partners": 5},
        "t": [x["t"] for x in names], "sectors": sectors, "sec": [sectors.index(x["sector"]) if x["sector"] else -1 for x in names],
        "bm": [units(f["beta"], 2) for f in fits[:N]], "r2": [units(f["r2"], 2) for f in fits[:N]], "n": [f["n"] for f in fits[:N]],
        "g": [x["group"] for x in names], "p": [[] for _ in names],
        "groups": [{"m": g, "r": 60, "sec": sectors.index(names[g[0]]["sector"])} for g in groups],
    }
    return payload, out, units(math.expm1(m[-1]), 4), [int(v) for v in year]


def hundredth(h, bp):
    return units(h * bp, -2)


def one(x, by_name, move, market, moves, elapsed):
    R, M = units(move, 4), units(market, 4)
    out = set(REACTS[elapsed])
    wide = hundredth(x["beta"], M)
    beyond = {t: units(v, 4) - hundredth(by_name[t]["beta"], M) for t, v in moves.items()}
    inside = [t for t in x["others"] if t in beyond and t not in out]
    K, n = len([t for t in x["others"] if t not in out]), len(inside)
    e = {"move": R, "market": M, "priced": n, "of": K, "left": sorted(t for t in x["others"] if t in out and t in beyond)}
    span_m = SPAN * x["betaSe"] / 1000 * abs(M)
    told = lambda v, s: [v, units(float(s), 0), bool(abs(v) > s)]
    if x["by"] and n >= x["least"]:
        c = x["shared"] / 1000
        kept = 1.0 if n >= K else (c + (1 - c) / K) / (c + (1 - c) / n)
        load, mean = units(x["loading"] / 100 * kept, 2), units(sum(beyond[t] for t in inside) / n, 0)
        group = hundredth(load, mean)
        held = min(0.99, (x["group"] / 100) / (1 - x["market"] / 100))
        day = x["typical"] / 1e5 * math.sqrt((1 - held * kept) / (1 - held))
        span_g = SPAN * x["loadingSe"] / 1000 * abs(mean)
        own = R - wide - group
        tied = held * kept
        return {**e, "parts": [told(wide, span_m), told(group, math.hypot(span_g, span_m * math.sqrt(tied))), told(own, math.hypot(span_g, span_m * math.sqrt(1 - tied)))], "missing": None, "loading": load, "mean": mean, "times": own / 1e4 / day}
    rest = R - wide
    return {**e, "parts": [told(wide, span_m), told(rest, span_m)], "missing": "few" if x["by"] else None, "loading": None, "mean": None, "times": None if x["by"] else rest / 1e4 / (x["typical"] / 1e5)}


def splits(rng, rows):
    by_name, out = {x["t"]: x for x in rows}, []
    for k in range(90):
        x = rows[int(rng.integers(len(rows)))]
        market, move, elapsed = round(float(rng.normal(0, 0.01)), 5), round(float(rng.normal(0, 0.03)), 5), int(rng.integers(3))
        moves = {t: round(float(rng.normal(0, 0.03)), 5) for t in x["others"] if rng.random() < (0.35 if k % 3 == 1 else 1.0)}
        out.append({"t": x["t"], "move": move, "market": market, "moves": moves, "elapsed": elapsed, "expect": one(x, by_name, move, market, moves, elapsed)})
    return out


def columns(rng, rows, count):
    by_name, out = {x["t"]: x for x in rows}, []
    for elapsed, missing in ((0, 0.0), (1, 0.1), (2, 0.5)):
        market = round(float(rng.normal(0, 0.012)), 5)
        change = {x["t"]: round(float(rng.normal(0, 0.03)), 5) for x in rows if rng.random() >= missing}
        own, z, span = [], [], []
        for x in rows[:count]:
            e = one(x, by_name, change[x["t"]], market, {t: change[t] for t in x["others"] if t in change}, elapsed) if x["t"] in change else None
            seen = e is not None and e["missing"] is None
            own.append(e["parts"][-1][0] if seen else None)
            span.append(e["parts"][-1][1] if seen else None)
            z.append(units(e["times"], 2) if seen else None)
        out.append({"elapsed": elapsed, "market": market, "change": change, "own": own, "z": z, "span": span})
    return out


def main():
    here = Path(__file__).resolve()
    days, market, names, funds = build(7)
    payload, rows, last, year = reference(days, market, names, funds)
    rng = np.random.default_rng(99)
    out = {
        "provenance": {"generator": "tests/gen-attrib-fixtures.py", "sha256": hashlib.sha256(here.read_bytes()).hexdigest(), "numpy": np.__version__,
                       "note": "Synthetic returns only. The market fund's closes are invented and every other ticker is in the fixture namespace."},
        "days": days, "market": market, "last": last, "year": year, "reacts": REACTS,
        "names": [{"t": x["t"], "sector": x["sector"], "industry": x["industry"], "breaks": x["breaks"], "closes": x["c"]} for x in names],
        "funds": [{"t": x["t"], "set": x["set"], "holds": x["holds"], "breaks": x["breaks"], "closes": x["c"]} for x in funds],
        "payload": payload, "expect": rows, "splits": splits(rng, rows), "columns": columns(rng, rows, len(names)),
    }
    target = here.parent / "fixtures-attrib.json"
    target.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    for x in rows:
        print(x["t"], x["by"], x["label"], "beta", x["beta"], x["betaSe"], "loading", x["loading"], x["loadingSe"], "shared", x["shared"], "shares", x["market"], x["group"], "typical", x["typical"], x["past"], "others", len(x["others"]), x["named"] or "")
    print("bytes", target.stat().st_size)


if __name__ == "__main__":
    sys.exit(main())
