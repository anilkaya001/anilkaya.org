import datetime as dt
import hashlib
import json
import sys
import warnings
from pathlib import Path

import exchange_calendars as xc
import pandas as pd

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve()
FIRST, LAST = dt.date(2026, 12, 1), dt.date(2027, 12, 31)
CODES = {"Tokyo": "XTKS", "Shanghai": "XSHG", "Hong Kong": "XHKG", "Mumbai": "XBOM", "İstanbul": "XIST", "London": "XLON", "Frankfurt": "XFRA", "New York": "XNYS"}
STATED = {
    "Shanghai": {
        "known": "2027-12-31",
        "shut": ["2027-01-01", "2027-02-05", "2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12", "2027-04-05", "2027-05-03", "2027-05-04", "2027-05-05",
                 "2027-06-09", "2027-09-15", "2027-10-01", "2027-10-04", "2027-10-05", "2027-10-06", "2027-10-07"],
        "source": "The China Securities Regulatory Commission's arrangement for 2027, as the China Financial Futures Exchange published it on 2026-12-18.",
    },
    "Mumbai": {
        "known": "2027-02-28",
        "shut": ["2027-01-26"],
        "source": "Republic Day. The exchanges' own list for 2027 was not published by 2026-12-22, so nothing after February is stated.",
    },
}

markets = {}
for city, code in CODES.items():
    try:
        cal = xc.get_calendar(code, start="2025-01-01", end=LAST.isoformat())
    except ValueError:
        cal = xc.get_calendar(code, start="2025-01-01")
    held = {d.date(): (row["open"], row["close"]) for d, row in cal.schedule.iterrows()}
    recorded = min(LAST, dt.date(cal.last_session.year, 12, 31))
    usual = pd.Series([(a.tz_convert(cal.tz).strftime("%H:%M"), b.tz_convert(cal.tz).strftime("%H:%M")) for d, (a, b) in held.items() if d >= FIRST]).mode()[0]
    more = STATED.get(city)
    known = dt.date.fromisoformat(more["known"]) if more else recorded
    rows = []
    for stamp in pd.date_range(FIRST, known):
        day = stamp.date()
        if day <= recorded:
            if day in held:
                rows.append([day.isoformat(), *[int(v.timestamp()) for v in held[day]]])
        elif day.weekday() < 5 and day.isoformat() not in more["shut"]:
            rows.append([day.isoformat(), *[int(pd.Timestamp(f"{day.isoformat()} {at}", tz=cal.tz).timestamp()) for at in usual]])
    markets[city] = {"code": code, "tz": str(cal.tz), "known": known.isoformat(), "recorded": recorded.isoformat(), "source": more["source"] if more else None, "sessions": rows}

out = {
    "provenance": {
        "generator": HERE.name,
        "generator_sha256": hashlib.sha256(HERE.read_bytes()).hexdigest(),
        "exchange_calendars": xc.__version__,
        "pandas": pd.__version__,
        "python": sys.version.split()[0],
        "nature": "Regular sessions of eight stock exchanges, opening and closing in seconds since 1970, from the exchange_calendars package; where the package stops, from the source named beside the market. No prices.",
    },
    "first": FIRST.isoformat(),
    "markets": markets,
}
(HERE.parent / "fixtures-market-days.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print({city: (m["known"], len(m["sessions"])) for city, m in markets.items()})
