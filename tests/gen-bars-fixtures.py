import hashlib
import json
import math
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHAPES = ROOT / "scripts" / "flows-probe-shapes.json"
OUT = ROOT / "tests" / "fixtures-bars.json"
OP = "/api/stock/{ticker}/ohlc/{candle_size}"
TICKER = "SYX101"
PHASES = {"r": 0, "pr": 1, "po": 2}
UNKNOWN = 3
LIMITS = {"5m": 1000, "15m": 700, "1h": 720, "4h": 560, "1d": 520, "1w": 270}
UNITS = {"5m": "bar", "15m": "bar", "1h": "bar", "4h": "bar", "1d": "day", "1w": "day"}
INSTANT = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$")
LEAD = re.compile(r"^(\d{4})-(\d{2})-(\d{2})")


class Lcg:
    def __init__(self, seed):
        self.s = seed & 0xFFFFFFFF

    def next(self):
        self.s = (1664525 * self.s + 1013904223) & 0xFFFFFFFF
        return self.s / 4294967296


def money(x):
    return f"{x:.2f}"


def walk(rng, start, n):
    px = start
    out = []
    for _ in range(n):
        o = px
        c = max(1.0, o * (1 + (rng.next() - 0.5) * 0.03))
        h = max(o, c) * (1 + rng.next() * 0.01)
        l = min(o, c) * (1 - rng.next() * 0.01)
        vol = int(1000 + rng.next() * 90000)
        o2, h2, l2, c2 = float(money(o)), float(money(h)), float(money(l)), float(money(c))
        h2 = max(h2, o2, c2)
        l2 = min(l2, o2, c2)
        out.append((money(o2), money(h2), money(l2), money(c2), vol))
        px = c2
    return out


def daily_rows(rng, n, first):
    rows = []
    d = first
    bars = walk(rng, 100.0, n)
    total = 0
    for o, h, l, c, vol in bars:
        while d.weekday() >= 5:
            d += timedelta(days=1)
        total = vol
        rows.append({"close": c, "date": d.isoformat(), "high": h, "low": l, "market_time": "r", "open": o, "total_volume": total, "volume": vol})
        d += timedelta(days=1)
    rows.reverse()
    return rows


def weekly_rows(rng, n, monday):
    rows = []
    for i, (o, h, l, c, vol) in enumerate(walk(rng, 80.0, n)):
        d = monday + timedelta(days=7 * i)
        rows.append({"close": c, "date": d.isoformat(), "high": h, "low": l, "market_time": "r", "open": o, "total_volume": vol, "volume": vol})
    rows.reverse()
    return rows


def intraday_rows(rng, days, minutes):
    rows = []
    for day in days:
        start = datetime(day.year, day.month, day.day, 8, 0, tzinfo=timezone.utc)
        count = (16 * 60) // minutes
        total = 0
        for i, (o, h, l, c, vol) in enumerate(walk(rng, 120.0, count)):
            a = start + timedelta(minutes=minutes * i)
            b = a + timedelta(minutes=minutes)
            mins = 8 * 60 + minutes * i
            phase = "pr" if mins < 13 * 60 + 30 else "r" if mins < 20 * 60 else "po"
            total += vol
            rows.append({"close": c, "end_time": b.strftime("%Y-%m-%dT%H:%M:%SZ"), "high": h, "low": l, "market_time": phase, "open": o,
                         "start_time": a.strftime("%Y-%m-%dT%H:%M:%SZ"), "total_volume": total, "volume": vol})
    rows.reverse()
    return rows


def price(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        n = float(v)
    elif isinstance(v, str) and v.strip() != "":
        try:
            n = float(v)
        except ValueError:
            return None
    else:
        return None
    return n if math.isfinite(n) and n > 0 else None


def count(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        n = float(v)
    elif isinstance(v, str) and v.strip() != "":
        try:
            n = float(v)
        except ValueError:
            return None
    else:
        return None
    if not math.isfinite(n) or n < 0:
        return None
    return int(n) if n == int(n) else n


def lead_day(value):
    if not isinstance(value, str):
        return None
    m = LEAD.match(value.strip())
    return m.group(0) if m else None


def day_seconds(row):
    d = lead_day(row.get("date")) or lead_day(row.get("start_time")) or lead_day(row.get("end_time"))
    if d is None:
        return None
    try:
        real = date.fromisoformat(d)
    except ValueError:
        return None
    return int(datetime(real.year, real.month, real.day, tzinfo=timezone.utc).timestamp())


def instant_seconds(row):
    s = row.get("start_time")
    found = INSTANT.match(s) if isinstance(s, str) else None
    if not found:
        return None
    try:
        when = datetime.strptime(s[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
    except ValueError:
        return None
    zone = found.group(1)
    if zone != "Z":
        hours, minutes = int(zone[1:3]), int(zone[4:6])
        if hours > 23 or minutes > 59:
            return None
        shift = timedelta(hours=hours, minutes=minutes)
        when = when - shift if zone[0] == "+" else when + shift
    return int(when.timestamp())


def num(x):
    return int(x) if float(x) == int(x) else float(x)


def reduce(body, tf):
    unit = UNITS[tf]
    rows = body if isinstance(body, list) else body.get("data") if isinstance(body, dict) and isinstance(body.get("data"), list) else None
    bad = {"shape": 0, "time": 0, "range": 0}
    if rows is None:
        return {"shaped": False, "n": 0, "t": [], "o": [], "h": [], "l": [], "c": [], "vol": [], "m": [] if unit == "bar" else None,
                "counts": {"asked": LIMITS[tf], "got": 0, "dropped": 0, "bad": bad, "dups": 0, "noVolume": 0, "unknownPhase": 0}, "truncated": False}
    kept = []
    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            bad["shape"] += 1
            continue
        o, h, l, c = price(row.get("open")), price(row.get("high")), price(row.get("low")), price(row.get("close"))
        if None in (o, h, l, c):
            bad["shape"] += 1
            continue
        t = day_seconds(row) if unit == "day" else instant_seconds(row)
        if t is None:
            bad["time"] += 1
            continue
        if h < o or h < c or l > o or l > c or h < l:
            bad["range"] += 1
            continue
        phase = None
        if unit == "bar":
            mt = row.get("market_time")
            phase = PHASES.get(mt.strip().lower(), UNKNOWN) if isinstance(mt, str) else UNKNOWN
        kept.append((t, i, o, h, l, c, count(row.get("volume")), phase))
    kept.sort(key=lambda b: (b[0], b[1]))
    bars = []
    dups = 0
    for bar in kept:
        if bars and bars[-1][0] == bar[0]:
            dups += 1
            old = -1 if bars[-1][6] is None else bars[-1][6]
            new = -1 if bar[6] is None else bar[6]
            if new >= old:
                bars[-1] = bar
            continue
        bars.append(bar)
    bars = bars[-LIMITS[tf]:]
    out = {"shaped": True, "n": len(bars), "t": [b[0] for b in bars], "o": [num(b[2]) for b in bars], "h": [num(b[3]) for b in bars], "l": [num(b[4]) for b in bars],
           "c": [num(b[5]) for b in bars], "vol": [b[6] for b in bars], "m": [b[7] for b in bars] if unit == "bar" else None}
    out["counts"] = {"asked": LIMITS[tf], "got": len(rows), "dropped": bad["shape"] + bad["time"] + bad["range"], "bad": bad, "dups": dups,
                     "noVolume": sum(1 for b in bars if b[6] is None), "unknownPhase": sum(1 for b in bars if b[7] == UNKNOWN) if unit == "bar" else 0}
    out["truncated"] = len(rows) >= LIMITS[tf]
    return out


def check_shape(rows, observed):
    kinds = {"str#": lambda v: isinstance(v, str) and price(v) is not None, "str": lambda v: isinstance(v, str), "num": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)}
    for row in rows:
        for k, v in row.items():
            if k not in observed:
                sys.exit(f"bars fixtures: key {k} is not in the observed wire shape of {OP}")
            if not kinds[observed[k]](v):
                sys.exit(f"bars fixtures: {k}={v!r} is not {observed[k]} as observed on the wire")


def hostile():
    base = {"close": "50.10", "end_time": "2026-08-24T13:45:00Z", "high": "50.40", "low": "49.80", "market_time": "r", "open": "50.00", "start_time": "2026-08-24T13:30:00Z", "total_volume": 9000, "volume": 900}

    def at(minute, **over):
        row = dict(base)
        a = datetime(2026, 8, 24, 13, 30, tzinfo=timezone.utc) + timedelta(minutes=15 * minute)
        row["start_time"] = a.strftime("%Y-%m-%dT%H:%M:%SZ")
        row["end_time"] = (a + timedelta(minutes=15)).strftime("%Y-%m-%dT%H:%M:%SZ")
        row.update(over)
        return row

    rows = [
        at(5), at(0), at(3, volume=1200), at(1), at(2), at(4),
        at(6, open=""), at(7, high="abc"), at(8, close="0"), at(9, low=None), at(10, open="-4.00"),
        at(11, start_time="2026-08-24 16:15:00"), {k: v for k, v in at(12).items() if k != "start_time"}, at(13, start_time="2026-13-40T16:15:00Z"),
        at(14, high="49.00"), at(15, low="50.20"), at(16, high="49.90", low="50.30", open="50.00", close="50.00"),
        at(3, volume=1100, close="50.30"), at(1, volume=900, close="50.20"),
        at(17, volume=None), at(18, volume=-5), at(19, volume=""),
        at(20, market_time="x"), at(21, market_time=None), at(22, market_time=" PO "),
        None, 7, "bar", [],
        at(23, open=50.0, high=50.4, low=49.8, close=50.1),
        at(24, start_time="2026-08-24T19:30:00"), at(25, start_time="2026-08-24T19:45:00+00:00"), at(26, start_time="2026-08-24T16:00:00-04:00"),
        at(27, start_time="2026-08-24T20:15:00+25:00"),
    ]
    return rows


def main():
    shapes_bytes = SHAPES.read_bytes()
    observed = json.loads(shapes_bytes)["ops"][OP]["sets"]["data[]"]
    rng = Lcg(20261206)
    daily = daily_rows(rng, 40, date(2026, 6, 1))
    weekly = weekly_rows(rng, 12, date(2026, 6, 1))
    intraday = intraday_rows(rng, [date(2026, 8, 20), date(2026, 8, 21)], 15)
    for rows in (daily, weekly, intraday):
        check_shape(rows, observed)
    cases = [
        {"id": "daily", "tf": "1d", "body": {"data": daily}},
        {"id": "weekly", "tf": "1w", "body": {"data": weekly}},
        {"id": "intraday", "tf": "15m", "body": {"data": intraday}},
        {"id": "bare list", "tf": "15m", "body": intraday[:20]},
        {"id": "hostile", "tf": "15m", "body": {"data": hostile()}},
        {"id": "empty", "tf": "1h", "body": {"data": []}},
        {"id": "unshaped", "tf": "1h", "body": {"data": {"rows": 3}}},
        {"id": "no body", "tf": "4h", "body": None},
        {"id": "a day read from its stamps", "tf": "1d", "body": {"data": [
            {"close": "10.00", "high": "10.50", "low": "9.50", "open": "9.90", "start_time": "2026-08-21T04:00:00Z", "volume": 5},
            {"close": "10.20", "high": "10.60", "low": "9.90", "open": "10.00", "end_time": "2026-08-24T20:00:00Z", "volume": 6},
            {"close": "10.30", "high": "10.60", "low": "9.90", "open": "10.00", "date": "2026-02-30", "volume": 6},
            {"close": "10.30", "high": "10.60", "low": "9.90", "open": "10.00", "volume": 6},
        ]}},
    ]
    for case in cases:
        case["want"] = reduce(case["body"], case["tf"])
    doc = {
        "source": "synthetic: invented bars built to the documented schema of the feed's candle operation and to the observed wire shape; not vendor data",
        "provenance": {
            "generator": "tests/gen-bars-fixtures.py",
            "nature": "synthetic, not vendor data: every price, volume and time is invented and the ticker is a fixture name",
            "shapesSha256": hashlib.sha256(shapes_bytes).hexdigest(),
            "generatorSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "python": sys.version.split()[0],
        },
        "ticker": TICKER,
        "limits": LIMITS,
        "cases": cases,
    }
    OUT.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(cases)} cases, {OUT.stat().st_size} bytes")


main()
