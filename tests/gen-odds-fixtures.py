import hashlib
import json
import platform
from datetime import date, datetime, timedelta
from pathlib import Path

import mpmath
from mpmath import mp, mpf

HERE = Path(__file__).resolve().parent
OUT = HERE / "fixtures-odds.json"
DIGITS = 40
mp.dps = DIGITS
AS_OF = "2026-12-18"
CLOSED = {"2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26"}
LINES = [0.05, 0.25, 0.5, 0.75, 0.95]
REACH = [-2.6, -1.5, -0.8, -0.2, 0.0, 0.3, 0.9, 1.6, 2.4]
QUOTED = {"n": 21, "dk": 0.02, "rmseIvPts": 0.4}


def sessions_to(last):
    out = []
    d = date.fromisoformat(AS_OF)
    end = date.fromisoformat(last)
    while d < end:
        d += timedelta(days=1)
        if d.weekday() < 5 and d.isoformat() not in CLOSED:
            out.append(d.isoformat())
    return out


def days_from(day):
    return (date.fromisoformat(day) - date.fromisoformat(AS_OF)).days


def raw_of(smile):
    p = smile["params"]
    if smile["method"] != "ssvi":
        return {k: mpf(p[k]) for k in ("a", "b", "rho", "m", "sigma")}
    theta, eta, gamma, rho = (mpf(p[k]) for k in ("theta", "eta", "gamma", "rho"))
    phi = eta / (theta**gamma * (1 + theta) ** (1 - gamma))
    root = mp.sqrt(1 - rho * rho)
    return {"a": theta * (1 - rho * rho) / 2, "b": theta * phi / 2, "rho": rho, "m": -rho / phi, "sigma": root / phi}


def variance(p, k):
    x = k - p["m"]
    return p["a"] + p["b"] * (p["rho"] * x + mp.sqrt(x * x + p["sigma"] ** 2))


def call(F, K, w):
    s = mp.sqrt(w)
    d1 = (mp.log(F / K) + w / 2) / s
    return F * mp.ncdf(d1) - K * mp.ncdf(d1 - s)


class World:
    def __init__(self, card, move=None):
        engine = card["engine"]
        self.spot = mpf(engine["spot"])
        self.knots = [
            {"s": e["sessions"], "day": e["expiry"], "F": mpf(e["forward"]["F"]), "p": raw_of(e["smile"])}
            for e in engine["expiries"]
        ]
        self.days = sessions_to(self.knots[-1]["day"])
        for q in self.knots:
            assert self.days.index(q["day"]) + 1 == q["s"], (q["day"], q["s"])
        event = engine.get("event")
        self.reaction = self.days.index(event["date"]) + 1 if move and event["date"] in self.days else None
        self.move = mpf(move) if move else None

    def stretch(self, s):
        hi = next(q for q in self.knots if q["s"] >= s)
        before = [q for q in self.knots if q["s"] < hi["s"]]
        return (before[-1] if before else None), hi

    def weights(self, lo, hi):
        first = lo["s"] if lo else 0
        n = hi["s"] - first
        if not self.reaction or not first < self.reaction <= hi["s"] or n == 1:
            return [mpf(1) / n] * n
        whole = variance(hi["p"], mpf(0)) - (variance(lo["p"], mpf(0)) if lo else 0)
        jump = self.move**2 / whole
        assert 0 < jump < 1 and jump * n > 1
        return [jump if first + i + 1 == self.reaction else (1 - jump) / (n - 1) for i in range(n)]

    def clock(self, s):
        lo, hi = self.stretch(s)
        first = lo["s"] if lo else 0
        return mp.fsum(self.weights(lo, hi)[: s - first])

    def forward(self, s):
        lo, hi = self.stretch(s)
        d0, f0 = (days_from(lo["day"]), lo["F"]) if lo else (0, self.spot)
        d1 = days_from(hi["day"])
        u = mpf(days_from(self.days[s - 1]) - d0) / (d1 - d0)
        return f0 ** (1 - u) * hi["F"] ** u

    def total(self, s, k):
        lo, hi = self.stretch(s)
        L = self.clock(s)
        near = variance(lo["p"], k) if lo else mpf(0)
        return near + L * (variance(hi["p"], k) - near)

    def price(self, s):
        F = self.forward(s)
        return lambda K: call(F, K, self.total(s, mp.log(K / F)))

    def survival(self, s, K):
        return -mp.diff(self.price(s), K)

    def density(self, s, K):
        return mp.diff(self.price(s), K, 2)

    def quantile(self, s, p):
        F, step = self.forward(s), mp.sqrt(self.total(s, mpf(0)))
        miss = lambda k: self.survival(s, F * mp.exp(k)) - (1 - mpf(p))
        a, b = -step, step
        while miss(a) < 0:
            a -= step
        while miss(b) > 0:
            b += step
        return F * mp.exp(mp.findroot(miss, (a, b), solver="anderson", tol=mpf(10) ** -44, verify=False))


class Carried(World):
    def __init__(self, card, move, day, px, left):
        self.source = World(card, move)
        self.gone = self.source.days.index(day) + 1 if day != AS_OF else 0
        self.days = self.source.days[self.gone:]
        self.px = mpf(px)
        self.spent = self.used(mpf(left))

    def level(self, s):
        return self.source.total(s, mpf(0)) if s else mpf(0)

    def used(self, left):
        if not self.gone:
            return mpf(0)
        before = self.level(self.gone - 1)
        today = self.level(self.gone) - before
        jump = self.source.move**2 if self.source.reaction == self.gone and left < 1 else mpf(0)
        return before + jump + (1 - left) * (today - jump)

    def forward(self, t):
        then = self.source.forward(self.gone) if self.gone else self.source.spot
        return self.source.forward(self.gone + t) * self.px / then

    def clock(self, t):
        lo, hi = self.source.stretch(self.gone + t)
        if lo and lo["s"] > self.gone:
            return self.source.clock(self.gone + t)
        return (self.level(self.gone + t) - self.spent) / (self.level(hi["s"]) - self.spent)

    def total(self, t, k):
        s = self.gone + t
        lo, hi = self.source.stretch(s)
        kept = lambda q: variance(q["p"], k) * (1 - self.spent / variance(q["p"], mpf(0)))
        if lo and lo["s"] > self.gone:
            return kept(lo) + self.source.clock(s) * (kept(hi) - kept(lo))
        return variance(hi["p"], k) * (self.level(s) - self.spent) / self.level(hi["s"])


def expiry(day, sessions, F, params, method="svi", kq=(-0.25, 0.2), **more):
    return {
        "expiry": day,
        "sessions": sessions,
        "T": days_from(day) / 365,
        "forward": {"F": F},
        "smile": {"method": method, "params": params, "kq": list(kq), **QUOTED, **more},
    }


def svi(a, b, rho, m, sigma):
    return {"a": a, "b": b, "rho": rho, "m": m, "sigma": sigma}


def card(ticker, spot, expiries, event=None):
    return {"ticker": ticker, "engine": {"asOf": AS_OF, "spot": spot, "expiries": expiries, "event": event}}


FLAT = card("SYA101", 100, [
    expiry("2026-12-24", 4, 100.07, svi(0.0016, 0, 0, 0, 0.1)),
    expiry("2027-01-15", 18, 100.3, svi(0.0072, 0, 0, 0, 0.1)),
    expiry("2027-01-29", 27, 100.45, svi(0.0108, 0, 0, 0, 0.1)),
])
SKEW = card("SYB202", 140.25, [
    expiry("2026-12-31", 8, 140.4, svi(0.0011, 0.034, -0.45, 0.006, 0.052), "essvi", (-0.31, 0.24)),
    expiry("2027-01-15", 18, 140.72, svi(0.0028, 0.052, -0.42, 0.011, 0.081), "svi-af", (-0.52, 0.33)),
    expiry("2027-02-19", 41, 141.6, {"theta": 0.0168, "eta": 0.9, "gamma": 0.45, "rho": -0.4}, "ssvi", (-0.4, 0.41)),
])
SHORT = card("SYC303", 12.8, [
    expiry("2026-12-21", 1, 12.81, svi(0.0004, 0.045, 0.2, -0.004, 0.028), "essvi", (-0.12, 0.17)),
    expiry("2026-12-23", 3, 12.82, svi(0.0012, 0.07, 0.24, -0.006, 0.05), "essvi", (-0.16, 0.2)),
    expiry("2026-12-28", 5, 12.84, svi(0.0019, 0.09, 0.27, -0.008, 0.066), "svi", (-0.2, 0.24)),
])
REPORT = card("SYD404", 390.1, [
    expiry("2027-01-08", 13, 390.9, svi(0.0022, 0.045, -0.3, 0.01, 0.07), "essvi", (-0.4, 0.3)),
    expiry("2027-01-22", 22, 391.4, svi(0.0041, 0.06, -0.28, 0.012, 0.095), "essvi", (-0.45, 0.35)),
    expiry("2027-01-29", 27, 391.7, svi(0.0096, 0.076, -0.24, 0.014, 0.12), "svi-af", (-0.6, 0.31)),
], {"date": "2027-01-27", "confirmed": False, "jq": 0.069})
EARLY = card("SYE505", 61.4, [
    expiry("2027-01-08", 13, 61.5, svi(0.0062, 0.05, -0.1, 0.004, 0.09), "essvi", (-0.2, 0.22)),
    expiry("2027-01-29", 27, 61.62, svi(0.0101, 0.062, -0.12, 0.006, 0.12), "essvi", (-0.24, 0.26)),
], {"date": "2027-01-05", "confirmed": True, "jq": 0.081})
SINGLE = card("SYF606", 55, [
    expiry("2027-01-15", 18, 55.2, svi(0.0036, 0.06, -0.35, 0.01, 0.09), "svi", (-0.3, 0.2)),
])
BETWEEN = card("SYG707", 100, [
    expiry("2027-01-08", 13, 100.2, svi(0.004542, 0.020757, 0.35, 0.017, 0.012)),
    expiry("2027-01-29", 27, 100.5, svi(0.005084, 0.4257, 0.97, 0.0064, 0.012)),
])
CROSSED = card("SYH808", 100, [
    expiry("2027-01-08", 13, 100.2, svi(0.01114, 0.1384, 0.34, 0.0429, 0.0844)),
    expiry("2027-01-29", 27, 100.5, svi(0.006106, 0.1449, 0.12, 0.1014, 0.1399)),
])
BENT = card("SYJ909", 100, [
    expiry("2027-01-08", 13, 100.2, svi(0.01047, 0.1288, 0.92, 0.0495, 0.0301)),
    expiry("2027-01-29", 27, 100.5, svi(0.012657, 0.1905, 0.16, -0.0179, 0.2765)),
])

OPEN_UTC, CLOSE_UTC = "T14:30:00+00:00", "T21:00:00+00:00"


def at(day, left):
    ends = [datetime.fromisoformat(day + t).timestamp() for t in (OPEN_UTC, CLOSE_UTC)]
    return round(1000 * (ends[1] - left * (ends[1] - ends[0])))


DRAWN = [
    ("flat", FLAT, None, [1, 4, 5, 11, 18, 22, 27]),
    ("skew", SKEW, None, [1, 3, 8, 9, 13, 18, 19, 29, 41]),
    ("short", SHORT, None, [1, 2, 3, 4, 5]),
    ("report", REPORT, 0.069, [6, 13, 18, 22, 23, 24, 25, 26, 27]),
    ("early", EARLY, 0.081, [1, 8, 9, 10, 11, 13, 20, 27]),
    ("single", SINGLE, None, [1, 9, 18]),
]
CARRIED = [
    ("moved", SKEW, None, [1, 8, 13, 29, 41], (AS_OF, 142.9, 0)),
    ("carried", REPORT, 0.069, [5, 12, 17, 23, 24, 26], ("2026-12-21", 401, 0)),
    ("open", SHORT, None, [1, 2, 3, 4], ("2026-12-21", 12.55, 0.5)),
    ("reacted", EARLY, 0.081, [1, 3, 4, 10, 17], ("2027-01-05", 66.2, 0)),
    ("morning", EARLY, 0.081, [1, 3, 9, 17], ("2027-01-05", 64, 0.7)),
]


def six(x):
    return float(f"{float(x):.6g}")


def drawn(name, source, move, sessions, now=None):
    w = Carried(source, move, *now) if now else World(source, move)
    rows = []
    for s in sessions:
        F, sd = w.forward(s), mp.sqrt(w.total(s, mpf(0)))
        prices = [six(F * mp.exp(mpf(z) * sd)) for z in REACH]
        rows.append({
            "s": s,
            "date": w.days[s - 1],
            "forward": float(F),
            "clock": float(w.clock(s)),
            "K": prices,
            "above": [float(w.survival(s, mpf(K))) for K in prices],
            "density": [float(w.density(s, mpf(K))) for K in prices],
            "quantiles": [float(w.quantile(s, p)) for p in LINES],
        })
    if not now:
        return {"name": name, "card": source, "dates": [AS_OF, *w.days], "rows": rows}
    day, px, left = now
    return {
        "name": name, "card": source, "dates": [day, *w.days], "rows": rows,
        "now": {"day": day, "px": px, "at": at(day, left)}, "spent": float(w.spent),
    }


def negative(source, s):
    w = World(source)
    F, sd = w.forward(s), mp.sqrt(w.total(s, mpf(0)))
    worst = None
    for i in range(-60, 61):
        K = F * mp.exp(sd * mpf(i) / 20)
        up = w.survival(s, K)
        if not mpf("0.005") < up < mpf("0.995"):
            continue
        d = w.density(s, K) * K
        if worst is None or d < worst[1]:
            worst = (K, d, up)
    return {"s": s, "K": six(worst[0]), "density": float(w.density(s, mpf(six(worst[0])))), "above": float(worst[2])}


def withheld():
    between, crossed = World(BETWEEN), World(CROSSED)
    knots = [negative(BETWEEN, s) for s in (13, 27)]
    assert all(q["density"] > 0 for q in knots)
    k = mpf("0.2")
    near, far = (variance(q["p"], k) for q in crossed.knots)
    return {
        "between": {"card": BETWEEN, "why": negative(BETWEEN, 20), "knots": knots},
        "crossed": {"card": CROSSED, "why": {"k": 0.2, "near": float(near), "far": float(far)}},
        "bent": {"card": BENT, "why": negative(BENT, 13)},
    }


def main():
    held = withheld()
    assert held["between"]["why"]["density"] < 0
    assert held["crossed"]["why"]["far"] < held["crossed"]["why"]["near"]
    assert held["bent"]["why"]["density"] < 0
    body = {
        "provenance": {
            "generator": "tests/gen-odds-fixtures.py",
            "generatorSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "python": platform.python_version(),
            "mpmath": mpmath.__version__,
            "digits": DIGITS,
            "nature": "invented tickers, prices and curves, not feed data",
        },
        "lines": LINES,
        "worlds": [drawn(*row) for row in DRAWN + CARRIED],
        "withheld": held,
    }
    OUT.write_text(json.dumps(body, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
