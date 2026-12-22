import hashlib
import json
import math
import pathlib
import random
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import mpmath as mp
import numpy
import scipy
from scipy import stats

mp.mp.dps = 40
HERE = pathlib.Path(__file__).resolve().parent
NEW_YORK = ZoneInfo("America/New_York")
CALENDAR = json.loads((HERE / "fixtures-calendar.json").read_text())
HOLIDAYS = set(CALENDAR["holidays"])
EARLY = {row["d"] for row in CALENDAR["earlyCloses"]}
CLOSED_DAY = mp.mpf("0.3")
YEAR = mp.mpf(365 * 86400 * 1000)
AT = "2026-12-18"


def close_ms(day):
    y, m, d = map(int, day.split("-"))
    hour = 13 if day in EARLY else 16
    return int(datetime(y, m, d, hour, tzinfo=NEW_YORK).astimezone(timezone.utc).timestamp() * 1000)


def open_ms(day):
    y, m, d = map(int, day.split("-"))
    return int(datetime(y, m, d, 9, 30, tzinfo=NEW_YORK).astimezone(timezone.utc).timestamp() * 1000)


def midnight_ms(day):
    y, m, d = map(int, day.split("-"))
    return int(datetime(y, m, d, 0, 0, tzinfo=NEW_YORK).astimezone(timezone.utc).timestamp() * 1000)


def trades(day):
    return date.fromisoformat(day).weekday() < 5 and day not in HOLIDAYS


def following(day, n=1):
    return (date.fromisoformat(day) + timedelta(days=n)).isoformat()


def next_session(day):
    day = following(day)
    while not trades(day):
        day = following(day)
    return day


def new_york_day(ms):
    return datetime.fromtimestamp(ms / 1000, NEW_YORK).date().isoformat()


def market_units(base, ms):
    day, total = new_york_day(ms), mp.mpf(0)
    step = base
    while step < day:
        step = following(step)
        total += 1 if trades(step) else CLOSED_DAY
    while step > day:
        total -= 1 if trades(step) else CLOSED_DAY
        step = following(step, -1)
    if trades(day):
        whole = close_ms(day) - open_ms(day)
        return total - mp.mpf(min(whole, max(0, close_ms(day) - ms))) / whole
    gone = mp.mpf(ms - midnight_ms(day)) / 86400000
    return total - CLOSED_DAY * min(mp.mpf(1), max(mp.mpf(0), 1 - gone))


def years(from_ms, to_ms):
    return mp.mpf(to_ms - from_ms) / YEAR


def cdf(x):
    return mp.ncdf(x)


def pdf(x):
    return mp.npdf(x)


def black(forward, strike, total_sd, kind):
    if total_sd <= 0:
        return max(mp.mpf(0), forward - strike if kind == "C" else strike - forward)
    d1 = mp.log(forward / strike) / total_sd + total_sd / 2
    d2 = d1 - total_sd
    if kind == "C":
        return forward * cdf(d1) - strike * cdf(d2)
    return strike * cdf(-d2) - forward * cdf(-d1)


def curve_variance(node, strike):
    k = mp.log(mp.mpf(strike) / node["F"])
    shape = node["curve"]
    if shape is None:
        return mp.mpf(node["atm"]) ** 2 * node["T"]
    if isinstance(shape, list):
        a, b, rho, m, s = [mp.mpf(repr(v)) for v in shape]
        return a + b * (rho * (k - m) + mp.sqrt((k - m) ** 2 + s ** 2))
    jump, sd = mp.mpf(repr(shape["J"])), mp.mpf(repr(shape["sigmaD"])) * mp.sqrt(node["T"])
    half = mp.log(mp.cosh(jump))
    kind = "C" if k >= 0 else "P"
    price = sum(black(node["F"] * mp.exp(s * jump - half), mp.mpf(strike), sd, kind) for s in (1, -1)) / 2
    low, high = mp.mpf("0.0001"), mp.mpf(5)
    for _ in range(140):
        middle = (low + high) / 2
        if black(node["F"], mp.mpf(strike), middle, kind) < price:
            low = middle
        else:
            high = middle
    return low ** 2


def between(points, x):
    if x <= points[0][0]:
        return points[0][1] * x / points[0][0]
    if x >= points[-1][0]:
        return points[-1][1] * x / points[-1][0]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x <= x1:
            return y0 + (x - x0) / (x1 - x0) * (y1 - y0)
    raise ValueError(x)


def pays(kind, strike, spot):
    return max(mp.mpf(0), spot - strike if kind == "C" else strike - spot)


class Name:
    def __init__(self, rec):
        self.rec = rec
        self.start = close_ms(rec["at"])
        self.spot = mp.mpf(repr(rec["px"]))
        fits = []
        for expiry, _, forward, discount, _, atm, _, curve in rec["ex"]:
            fits.append({"T": years(self.start, close_ms(expiry)), "U": self.units(close_ms(expiry)), "F": mp.mpf(repr(forward)), "D": mp.mpf(repr(discount)), "atm": repr(atm), "curve": curve})
        self.carry = [(n["T"], mp.log(n["F"] / self.spot)) for n in fits]
        self.interest = [(n["T"], -mp.log(n["D"])) for n in fits]
        self.nodes = fits[:]
        for expiry, iv in rec["xt"]:
            t = years(self.start, close_ms(expiry))
            self.nodes.append({"T": t, "U": self.units(close_ms(expiry)), "F": self.spot * mp.exp(between(self.carry, t)), "atm": repr(iv), "curve": None})
        self.nodes.sort(key=lambda n: n["T"])
        ev = rec["ev"]
        self.event = None
        if ev and ev["r"] and ev["j"]:
            self.event = (open_ms(ev["r"]), mp.mpf(repr(ev["j"])) ** 2)

    def units(self, ms):
        return market_units(self.rec["at"], ms)

    def shaped(self, node, strike):
        level = curve_variance(node, strike)
        curved = [n for n in self.nodes if n["curve"] is not None]
        if node["curve"] is not None or not curved:
            return level
        before = [n for n in curved if n["T"] <= node["T"]]
        model = before[-1] if before else curved[0]
        middle = curve_variance(model, model["F"])
        k = mp.log(mp.mpf(repr(strike) if isinstance(strike, float) else strike) / node["F"]) * mp.sqrt(middle / level)
        return level * curve_variance(model, model["F"] * mp.exp(k)) / middle

    def quiet(self, node, strike):
        w = self.shaped(node, strike)
        if self.event and self.start + int(mp.nint(node["T"] * YEAR)) >= self.event[0]:
            return w - min(self.event[1], w * mp.mpf("0.9"))
        return w

    def quiet_at(self, strike, units):
        return between([(n["U"], self.quiet(n, strike)) for n in self.nodes], units)

    def jump(self, strike, now_ms, end_ms):
        if not self.event or now_ms >= self.event[0] or self.event[0] > end_ms:
            return mp.mpf(0)
        return min(self.event[1], 9 * self.quiet_at(strike, self.units(end_ms)))

    def variance(self, strike, now_ms, end_ms):
        return self.quiet_at(strike, self.units(end_ms) - self.units(now_ms)) + self.jump(strike, now_ms, end_ms)

    def left_of(self, strike, opened_ms, now_ms, end_ms):
        if now_ms <= opened_ms:
            return self.variance(strike, opened_ms, end_ms)
        return max(mp.mpf("1e-10"), self.variance(strike, opened_ms, end_ms) - self.variance(strike, opened_ms, now_ms))

    def growth(self, points, t):
        return between(points, t) if t > 0 else mp.mpf(0)

    def worth(self, kind, strike, expiry, now_ms, spot, w, shock=mp.mpf(0), fades=True):
        end, now, strike = years(self.start, close_ms(expiry)), years(self.start, now_ms), mp.mpf(repr(strike))
        tau = end - now
        fade = min(mp.mpf(1), mp.sqrt(mp.mpf(30) / 365 / tau)) if fades else mp.mpf(1)
        sd = mp.sqrt(w) * mp.exp(shock * fade)
        ratio = mp.exp(self.growth(self.carry, end) - self.growth(self.carry, now))
        discount = mp.exp(self.growth(self.interest, now) - self.growth(self.interest, end))
        forward = spot * ratio
        value, floor = discount * black(forward, strike, sd, kind), pays(kind, strike, spot)
        if floor > 0 and floor >= value:
            return floor, mp.mpf(1 if kind == "C" else -1), mp.mpf(0), mp.mpf(0)
        d1 = mp.log(forward / strike) / sd + sd / 2
        delta = discount * ratio * (cdf(d1) if kind == "C" else -cdf(-d1))
        gamma = discount * ratio * pdf(d1) / (spot * sd)
        vega = discount * forward * pdf(d1) * mp.sqrt(tau)
        return value, delta, gamma, vega

    def price(self, kind, strike, expiry, now_ms, spot, shock):
        return self.worth(kind, strike, expiry, now_ms, spot, self.variance(strike, now_ms, close_ms(expiry)), shock)

    def decay(self, kind, strike, expiry, now_ms, to_ms, spot):
        end_ms = close_ms(expiry)
        jump, plain = self.jump(strike, now_ms, end_ms), self.quiet_at(strike, self.units(end_ms) - self.units(now_ms))
        today = self.worth(kind, strike, expiry, now_ms, spot, plain + jump)[0]
        if end_ms <= to_ms:
            return pays(kind, mp.mpf(repr(strike)), spot) - today, mp.mpf(0)
        plain = plain * (self.units(end_ms) - self.units(to_ms)) / (self.units(end_ms) - self.units(now_ms))
        held = self.worth(kind, strike, expiry, to_ms, spot, plain + jump)[0]
        gone = jump > 0 and self.jump(strike, to_ms, end_ms) == 0
        return held - today, (self.worth(kind, strike, expiry, to_ms, spot, plain)[0] - held) if gone else mp.mpf(0)


NAMES = [
    {"t": "SYB101", "s": AT, "at": AT, "px": 141.9365, "sec": "Technology", "b": 1.8, "r2": 0.5, "g": None, "v": None, "dv": None,
     "ex": [["2026-12-24", 0.01611, 142.0638, 0.99929624, "sound", 0.41, [-0.21, 0.3], [0.0011, 0.031, 0.05, -0.004, 0.061]],
            ["2027-01-08", 0.05753, 142.2714, 0.99748910, "sound", 0.43, [-0.56, 0.47], [0.0041, 0.0512, -0.08, 0.01, 0.105]],
            ["2027-01-15", 0.07671, 142.3723, 0.99665339, "sound", 0.52, [-0.77, 0.57], [0.0085, 0.0733, -0.12, 0.012, 0.13]],
            ["2027-01-29", 0.11507, 142.5854, 0.99498406, "sound", 0.5, [-0.56, 0.57], [0.0132, 0.0861, -0.14, 0.02, 0.16]]],
     "xt": [["2027-02-19", 0.49], ["2027-06-17", 0.47]],
     "ev": {"d": "2027-01-13", "w": "premarket", "s": "stated", "r": "2027-01-13", "ok": True, "j": 0.061, "m": [], "p": []}},
    {"t": "SYB202", "s": AT, "at": AT, "px": 1450.25, "sec": "Industrials", "b": 0.7, "r2": 0.3, "g": None, "v": None, "dv": None,
     "ex": [["2026-12-31", 0.03562, 1452.9, 0.99844462, "sound", 0.22, [-0.1, 0.08], [0.0006, 0.0151, -0.35, 0.006, 0.043]],
            ["2027-01-15", 0.07671, 1455.8, 0.99665339, "sound", 0.23, [-0.2, 0.15], [0.0014, 0.0228, -0.4, 0.012, 0.071]],
            ["2027-03-19", 0.24932, 1464.0, 0.98916385, "sound", 0.25, [-0.35, 0.25], [0.0063, 0.0415, -0.42, 0.031, 0.14]],
            ["2027-06-17", 0.49589, 1478.5, 0.97856272, "sound", 0.26, [-0.5, 0.3], [0.0143, 0.0601, -0.45, 0.05, 0.21]]],
     "xt": [["2027-12-17", 0.27]], "ev": None},
    {"t": "SYB303", "s": AT, "at": AT, "px": 8.27, "sec": "Energy", "b": 2.4, "r2": 0.2, "g": None, "v": None, "dv": None,
     "ex": [["2027-01-15", 0.07671, 8.31, 0.99665339, "loose", 0.93, None, None]],
     "xt": [["2027-02-19", 0.9], ["2027-04-16", 0.87]], "ev": None},
    {"t": "SYB404", "s": AT, "at": AT, "px": 61.35, "sec": "Healthcare", "b": 1.1, "r2": 0.25, "g": None, "v": None, "dv": None,
     "ex": [["2026-12-24", 0.01611, 61.38, 0.99929624, "sound", 0.38, [-0.1, 0.1], [0.0008, 0.0201, -0.2, 0.002, 0.05]],
            ["2027-01-15", 0.07671, 61.5, 0.99665339, "sound", 0.55, [-0.3, 0.3], {"m": "mixture", "sigmaD": 0.37, "J": 0.095}],
            ["2027-02-19", 0.17260, 61.9, 0.99248575, "sound", 0.46, [-0.4, 0.35], [0.0121, 0.0803, -0.18, 0.02, 0.19]]],
     "xt": [], "ev": {"d": "2027-01-12", "w": "postmarket", "s": "stated", "r": "2027-01-13", "ok": True, "j": 0.095, "m": [], "p": []}},
]


def draw(rng, count, nights, spread, reach_of):
    names = {rec["t"]: Name(rec) for rec in NAMES}
    out = []
    while len(out) < count:
        rec = NAMES[len(out) % 4]
        name = names[rec["t"]]
        expiry = rng.choice([e[0] for e in rec["ex"]] + [e[0] for e in rec["xt"]] + (["2027-05-21"] if rec["t"] != "SYB404" else []))
        now = close_ms(rng.choice(nights)) + (0 if len(out) % 3 else 3600 * 1000 * rng.randint(1, 5))
        if len(out) % 5 == 1:
            now = close_ms(rng.choice(nights)) - 3600 * 1000 * rng.randint(1, 5) // 2
        if len(out) % 7 == 0:
            now = name.start
        if years(now, close_ms(expiry)) <= mp.mpf(1) / 365 / 6:
            continue
        reach = float(mp.sqrt(name.variance(name.spot, min(now, name.start), close_ms(expiry)))) if now > name.start else 0.02
        spot = float(name.spot) * (1 if len(out) % 7 == 0 else round(1 + rng.gauss(0, 0.6) * reach, 4))
        step = 0.5 if rec["px"] < 20 else 10 if rec["px"] > 1000 else 2.5
        strike = max(step, round(spot * (1 + rng.gauss(0, spread) * max(reach, 0.03)) / step) * step)
        kind = rng.choice(["C", "P"])
        out.append(reach_of(name, rec, rng, len(out), kind, strike, expiry, now, spot))
    return out


NIGHTS = ["2026-12-18", "2026-12-21", "2026-12-23", "2026-12-28", "2027-01-05", "2027-01-12", "2027-01-13", "2027-01-14"]


def legs():
    def one(name, rec, rng, i, kind, strike, expiry, now, spot):
        shock = 0 if i % 5 == 0 else round(rng.uniform(-0.65, 0.65), 3)
        value, delta, gamma, vega = name.price(kind, strike, expiry, now, mp.mpf(repr(spot)), mp.mpf(repr(shock)))
        return {"t": rec["t"], "y": kind, "k": strike, "x": expiry, "ms": now, "S": spot, "v": shock,
                "price": mp.nstr(value, 25), "delta": mp.nstr(delta, 20), "gamma": mp.nstr(gamma, 20), "vega": mp.nstr(vega, 20)}
    return draw(random.Random(20261222), 208, NIGHTS, 1.6, one)


def fair_legs():
    opened = close_ms(AT) + 3 * 86400 * 1000 - 3600 * 1000

    def one(name, rec, rng, i, kind, strike, expiry, now, spot):
        now = max(now, opened)
        w = name.left_of(strike, opened, now, close_ms(expiry))
        value = name.worth(kind, strike, expiry, now, mp.mpf(repr(spot)), w)[0]
        return {"t": rec["t"], "y": kind, "k": strike, "x": expiry, "ms": now, "opened": opened, "S": spot, "price": mp.nstr(value, 25)}
    return [row for row in draw(random.Random(5), 100, NIGHTS, 1.2, one) if close_ms(row["x"]) > row["ms"]]


def closes(seed, px, vol, count=131):
    rng, out = random.Random(seed), [px]
    for _ in range(count - 1):
        out.append(out[-1] * math.exp(-rng.gauss(0, vol)))
    return [round(v, 4) for v in reversed(out)]


def typical_day(c):
    r = [mp.log(mp.mpf(repr(b)) / mp.mpf(repr(a))) for a, b in zip(c, c[1:])]

    def middle(v):
        v = sorted(v)
        return v[len(v) // 2] if len(v) % 2 else (v[len(v) // 2 - 1] + v[len(v) // 2]) / 2
    m = middle(r)
    return mp.mpf("1.4826") * middle([abs(v - m) for v in r])


for index, rec in enumerate(NAMES):
    rec["c"] = closes(100 + index, rec["px"], (0.022, 0.011, 0.034, 0.017)[index])


BOOKS = [
    {"t": "SYB101", "now": "2026-12-21T17:45:00", "legs": [[2, "C", 145.0, "2027-01-15"], [-3, "P", 130.0, "2027-01-08"], [1, "C", 150.0, "2027-06-17"]], "shares": -150},
    {"t": "SYB101", "now": "2027-01-12T21:00:00", "legs": [[5, "C", 140.0, "2027-01-15"], [5, "P", 140.0, "2027-01-15"]], "shares": 0},
    {"t": "SYB202", "now": "2026-12-18T21:00:00", "legs": [[-1, "P", 1400.0, "2027-01-15"], [1, "P", 1350.0, "2027-01-15"], [2, "C", 1500.0, "2027-12-17"]], "shares": 40},
    {"t": "SYB202", "now": "2026-12-31T15:30:00", "legs": [[1, "C", 1440.0, "2026-12-31"], [-1, "C", 1460.0, "2027-03-19"]], "shares": 0},
    {"t": "SYB303", "now": "2026-12-24T17:00:00", "legs": [[10, "P", 14.0, "2027-04-16"], [-4, "C", 8.0, "2027-01-15"]], "shares": 500},
    {"t": "SYB404", "now": "2026-12-23T20:15:00", "legs": [[3, "C", 62.5, "2026-12-24"], [-3, "C", 65.0, "2027-02-19"]], "shares": -20},
]


def utc_ms(text):
    return int(datetime.fromisoformat(text).replace(tzinfo=timezone.utc).timestamp() * 1000)


def last_session(ms):
    day = new_york_day(ms)
    while not trades(day) or ms < open_ms(day):
        day = following(day, -1)
    return day


def books():
    records, out = {rec["t"]: rec for rec in NAMES}, []
    for spec in BOOKS:
        rec = records[spec["t"]]
        name, now, spot = Name(rec), utc_ms(spec["now"]), mp.mpf(repr(rec["px"]))
        day = next_session(last_session(now))
        to, typical = close_ms(day), typical_day(rec["c"])

        def value(at, shock):
            total = spec["shares"] * at
            for n, kind, strike, expiry in spec["legs"]:
                total += n * 100 * name.worth(kind, strike, expiry, now, at, name.variance(strike, now, close_ms(expiry)), shock, fades=False)[0]
            return total
        today = value(spot, mp.mpf(0))
        sums = {"delta": mp.mpf(spec["shares"]), "gamma": mp.mpf(0), "vega": mp.mpf(0), "time": mp.mpf(0), "report": mp.mpf(0)}
        for n, kind, strike, expiry in spec["legs"]:
            _, delta, gamma, vega = name.price(kind, strike, expiry, now, spot, mp.mpf(0))
            time, report = name.decay(kind, strike, expiry, now, to, spot)
            for key, v in (("delta", delta), ("gamma", gamma), ("vega", vega), ("time", time), ("report", report)):
                sums[key] += n * 100 * v
        cells = {}
        for key, factor in (("none", "1"), ("down", "0.8"), ("up", "1.2")):
            cells[key] = [mp.nstr(value(spot * mp.exp(k * typical), mp.log(mp.mpf(factor))) - today, 18) for k in range(-3, 4)]
        out.append({**{k: spec[k] for k in ("t", "legs", "shares")}, "ms": now, "day": day, "value": mp.nstr(today, 20), "dollars": mp.nstr(sums["delta"] * spot, 18), "bend": mp.nstr(sums["gamma"] * spot * spot / 100, 18),
                    "vega": mp.nstr(sums["vega"] / 100, 18), "time": mp.nstr(sums["time"], 18), "report": mp.nstr(sums["report"], 18), "typical": mp.nstr(typical, 18), "cells": cells})
    return out


def student():
    rows = []
    for nu in (3, 4.5, 8, 30):
        for level in (0.95, 0.975, 0.99):
            q = stats.t.ppf(1 - level, nu)
            shortfall = -stats.t.expect(lambda x: x, args=(nu,), ub=q, conditional=True)
            scale = (nu / (nu - 2)) ** 0.5
            rows.append({"nu": nu, "level": level, "var": -q / scale, "es": shortfall / scale})
    return rows


def main():
    text = pathlib.Path(__file__).read_bytes()
    body = {"provenance": {"generator": "tests/gen-book-fixtures.py", "sha256": hashlib.sha256(text).hexdigest(), "nature": "invented names and figures, no stored row",
                           "mpmath": mp.__version__, "digits": mp.mp.dps, "numpy": numpy.__version__, "scipy": scipy.__version__},
            "names": NAMES, "legs": legs(), "fair": fair_legs(), "books": books(), "student": student()}
    (HERE / "fixtures-book.json").write_text(json.dumps(body, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
