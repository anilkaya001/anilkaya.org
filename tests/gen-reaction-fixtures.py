import hashlib
import json
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import numpy as np

SESSION = 390.0
MINUTE = 60000
OPEN = 1797863400000
CLOSE = OPEN + 390 * MINUTE
SEED = 20261222


def half_up(x, places):
    q = Decimal(1).scaleb(-places)
    return Decimal(repr(float(abs(x)))).quantize(q, rounding=ROUND_HALF_UP)


def percent(x, sign):
    shown = half_up(Decimal(repr(float(abs(x)))) * 100, 1)
    if shown == 0 and abs(x) > 1e-9:
        text = "<0.1"
    else:
        text = f"{shown:.1f}"
    mark = ""
    if sign and abs(x) >= 1e-9:
        mark = "\u2212" if x < 0 else "+"
    return mark + text + "%"


def clock(ms):
    m = (ms // MINUTE + 180) % 1440
    return f"{m // 60:02d}:{m % 60:02d} TRT"


def world(rng, k):
    step = int(rng.choice([5, 15, 15, 15]))
    lead = int(rng.integers(1, step)) if rng.random() < 0.9 else int(rng.integers(step + 1, 60))
    count = int(rng.integers(3, 1 + min(78, (390 - lead) // step + 1)))
    at = OPEN + MINUTE * (lead + step * np.arange(count)) + 1000 * rng.integers(0, 50, count)
    beta = None if rng.random() < 0.1 else float(np.round(rng.uniform(-0.2, 2.4), 2))
    typical = float(np.round(rng.uniform(0.006, 0.06), 5))
    share = float(np.round(rng.uniform(0, 0.7), 2))
    own_day = typical * np.sqrt(1 - share)
    prev, market_prev = float(np.round(rng.uniform(8, 900), 2)), 512.4
    minutes = np.diff(np.concatenate([[0], (at - OPEN) / MINUTE]))
    market = np.cumsum(rng.normal(0, 0.011 * np.sqrt(minutes / SESSION))) + rng.normal(0, 0.005)
    noise = np.cumsum(rng.normal(0, own_day * np.sqrt(minutes / SESSION) * rng.choice([0.2, 1.0]))) + rng.normal(0, own_day * 0.3)
    kind = rng.choice(["before", "after", "in", "in", "in", "in", "in", "gap", "late"])
    if kind == "before":
        born = int(OPEN - MINUTE * rng.integers(1, 900))
    elif kind == "gap":
        born = int(rng.integers(OPEN, at[0] + 1))
    elif kind == "late":
        born = int(at[-1] + MINUTE * rng.integers(0, 40))
    else:
        born = int(rng.integers(at[0], at[-1] + 1))
    jump = own_day * float(rng.choice([0, 0, 1, 2, 3, -2])) * rng.uniform(0.5, 1.2)
    noise = noise + jump * (at > born + MINUTE * rng.integers(-20, 25))
    earlier = own_day * float(rng.choice([0, 0, 0, 2, 3, -2]))
    noise = noise + earlier * (at > min(born, at[-1]) - MINUTE * rng.integers(40, 200))
    if rng.random() < 0.3:
        noise = noise - jump * 0.8 * (at > born + MINUTE * rng.integers(30, 150))
    group = None
    if rng.random() < 0.3:
        group = np.round(np.cumsum(rng.normal(0, 0.002, count)), 6)
    b = 1.0 if beta is None else beta
    px = np.round(prev * np.exp(b * market + noise + (0 if group is None else group)), 2)
    mk = np.round(market_prev * np.exp(market), 2)
    lost = rng.random(count) < 0.06
    return {
        "id": f"w{k:03d}", "at": [int(x) for x in at], "opens": OPEN, "from": int(born), "prev": prev, "beta": beta, "typical": typical, "share": share,
        "px": [None if q else float(p) for p, q in zip(px, lost)], "market": {"prev": market_prev, "px": [float(x) for x in mk]},
        "group": None if group is None else [float(x) for x in group],
    }


def usual(own_day, a, b):
    return own_day * np.sqrt(np.float64(b - a) / MINUTE / SESSION)


def measure(w):
    at = np.array(w["at"], dtype=np.int64)
    px = np.array([np.nan if p is None else p for p in w["px"]])
    b = 1.0 if w["beta"] is None else w["beta"]
    own = np.log(px) - np.log(w["prev"]) - b * (np.log(np.array(w["market"]["px"])) - np.log(w["market"]["prev"]))
    if w["group"] is not None:
        own = own - np.array(w["group"])
    own_day = w["typical"] * np.sqrt(1 - w["share"])
    seen = np.isfinite(own)
    at, own = at[seen], own[seen]
    out = {"ownDay": own_day, "quarter": usual(own_day, 0, 15 * MINUTE), "state": None}
    if at.size < 2:
        return out
    gaps = np.sort(np.diff(at))
    step = gaps[gaps.size // 2]
    minutes = int(np.floor(step / MINUTE + 0.5))
    day = own[-1]
    out.update({"asOf": int(at[-1]), "step": minutes, "day": float(np.expm1(day))})
    if w["from"] > at[-1]:
        return {**out, "state": "wait"}
    if w["from"] < w["opens"]:
        if at[0] - w["opens"] > step:
            return out
        out.update({"before": 0.0, "after": float(np.expm1(day)), "near": float(np.expm1(own[0])), "by": int(at[0])})
        if not abs(day) >= own_day:
            return {**out, "state": "within", "said": f"{percent(np.expm1(day), True)} since, within its usual move."}
        big = bool(abs(own[0]) >= own_day)
        back = bool(big and np.sign(day) != np.sign(own[0]))
        said = f"{percent(np.expm1(own[0]), True)} on its own by {clock(int(at[0]))}." if big else f"{percent(np.expm1(day), True)} on its own by {clock(int(at[-1]))}."
        if back:
            said = said[:-1] + f", {percent(np.expm1(day), True)} by {clock(int(at[-1]))}."
        return {**out, "state": "gap", "held": big, "back": back, "said": said}
    if w["from"] < at[0]:
        return out
    p = int(np.searchsorted(at, w["from"], side="right")) - 1
    if p == at.size - 1:
        return {**out, "state": "wait"}
    later = np.nonzero(at >= w["from"] + step)[0]
    later = later[later > p]
    m = int(later[0]) if later.size else at.size - 1
    low, high = own[p], own[p + 1]
    since = day - low
    out.update({"before": float(np.expm1(low)), "after": float(np.expm1(since)), "near": float(np.expm1(own[m] - low)), "by": int(at[p + 1])})
    was, went, inside = abs(low) >= own_day, abs(since) >= usual(own_day, at[p], at[-1]), abs(high - low) >= usual(own_day, at[p], at[p + 1])
    if not went:
        return {**out, "state": "within", "said": f"{percent(np.expm1(since), True)} since, within its usual move."}
    if was and np.sign(low) != np.sign(since):
        a, c = np.expm1(low), np.expm1(since)
        said = ("Down " if a < 0 else "Up ") + percent(a, False) + " before it, " + ("down " if c < 0 else "up ") + percent(c, False) + " after."
        return {**out, "state": "turn", "said": said}
    if not inside:
        if not was:
            return {**out, "state": "still", "said": "Beyond the market it had not moved."}
        part = float(since / day)
        return {**out, "state": "after", "share": part, "said": f"{half_up(part * 100, 0)}% of the move came after it."}
    move = day if was else since
    held = float((high - low) / move)
    if held >= 0.5:
        shown = held if held <= 1 else None
        head = "The move" if shown is None else f"{half_up(shown * 100, 0)}% of the move"
        return {**out, "state": "with", "share": shown, "said": f"{head} came around it."}
    placed = np.array([(day - high) / move, since / move])
    if np.all(placed >= 0.5):
        return {**out, "state": "most", "said": "Most of the move came after it."}
    if np.all(placed <= 0.5):
        return {**out, "state": "late", "said": "Most of the move came before it."}
    return out


def main():
    rng = np.random.default_rng(SEED)
    worlds = [world(rng, k) for k in range(900)]
    rows = [{**w, "want": measure(w)} for w in worlds]
    seen = {}
    for r in rows:
        seen[r["want"]["state"]] = seen.get(r["want"]["state"], 0) + 1
    keep, left = [], {}
    for r in rows:
        s = r["want"]["state"]
        if left.get(s, 0) < 14:
            left[s] = left.get(s, 0) + 1
            keep.append(r)
    here = Path(__file__).resolve()
    out = {
        "v": 1, "nature": "Invented price paths. No row is the feed's.", "generator": here.name,
        "sha256": hashlib.sha256(here.read_bytes()).hexdigest(), "numpy": np.__version__, "python": sys.version.split()[0], "seed": SEED,
        "drawn": {str(k): v for k, v in sorted(seen.items(), key=lambda x: str(x[0]))}, "worlds": keep,
    }
    (here.parent / "fixtures-reaction.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(out["drawn"], len(keep))


main()
