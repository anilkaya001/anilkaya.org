import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np
import scipy
import scipy.integrate as si
import scipy.interpolate as sp
import scipy.optimize as so
import scipy.stats as st
import statsmodels
import statsmodels.api as sm
from scipy.special import ndtr

HERE = pathlib.Path(__file__).resolve().parent


def ask(name):
    out = subprocess.run(["node", str(HERE / f"film-{name}.mjs"), "--dump"], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def write(name, body):
    body = {
        "provenance": {
            "generator": "tests/gen-films-bayes-implied-fixtures.py " + name,
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "statsmodels": statsmodels.__version__,
            "nature": body.pop("nature"),
        },
        **body,
    }
    path = HERE / f"fixtures-film-{name}.json"
    path.write_text(json.dumps(body, indent=1) + "\n")
    print("wrote", path)


def years():
    rng = np.random.default_rng(8)
    quiet, size, spread = 0.14, -0.10, 0.06
    months, days = 480, 21
    shake = quiet / np.sqrt(252) * rng.normal(size=(months, days))
    falls = rng.poisson(0.25 / 252, size=(months, days))
    jump = falls * size + np.sqrt(falls) * spread * rng.normal(size=(months, days))
    came = 1e4 * 12 * ((shake + jump) ** 2).sum(1)
    return 1e4 * (quiet ** 2 + size ** 2 + spread ** 2) - came


def forty():
    rng = np.random.default_rng(1)
    tries, weeks, names, cost = 40, 520, 300, 0.0015
    half = weeks // 2

    def draw(*size):
        return rng.standard_normal(size, dtype=np.float32)

    keep = rng.choice([0, 0.5, 0.9, 0.95], size=(tries, 1)).astype("f")
    keep[:4, 0] = 0, 0.95, 0.98, 0.9
    z = draw(weeks, tries, names)
    for t in range(1, weeks):
        z[t] = keep * z[t - 1] + np.sqrt(1 - keep ** 2) * z[t]
    rent = (0.003 + 0.35 * np.maximum(z[:, 2] - 1.28, 0)) / 52
    early = np.arange(weeks)[:, None] < half
    r = 0.05 * draw(weeks, names) - rent
    r = r + 0.05 * 0.025 * (z[:, 0] + z[:, 1] + early * z[:, 3])
    z[:, 2] = -rent
    z -= z.mean(axis=2, keepdims=True)
    w = 2 * z / abs(z).sum(axis=2, keepdims=True)
    gross = np.einsum("tjn,tn->tj", w, r)
    trades = np.full((weeks, tries), 2 * cost)
    trades[1:] = cost * abs(w[1:] - w[:-1]).sum(axis=2)

    def tstat(x):
        return x.mean(axis=0) / x.std(axis=0) * np.sqrt(len(x))

    first = tstat(gross[:half])
    side = np.sign(first).astype("f")
    short = np.maximum(-side[:, None] * w[half:], 0)
    bill = np.einsum("tjn,tn->tj", short, rent[half:])
    later = side * gross[half:]
    net = later - trades[half:]
    return np.c_[abs(first), tstat(later), tstat(net), tstat(net - bill)]


def implied():
    d = ask("implied")
    quiet, size, spread = 0.14, -0.10, 0.06
    loss = 1 - np.exp(size + spread ** 2 / 2)

    def chance(level, falls):
        n = np.arange(60)
        return float(np.sum(st.poisson.pmf(n, falls) * st.norm.cdf((np.log(level) - np.log(100) - loss + quiet ** 2 / 2 - n * size) / np.sqrt(quiet ** 2 + n * spread ** 2))))

    def place(share, falls):
        return float(so.brentq(lambda x: chance(x, falls) - share, 5, 400, xtol=1e-10))

    years_seen = np.random.default_rng(5)
    n = years_seen.poisson(0.25, 4_000_000)
    ends = np.log(100) + loss - quiet ** 2 / 2 + n * size + np.sqrt(quiet ** 2 + n * spread ** 2) * years_seen.normal(size=len(n))
    seen = float(np.mean(ends < np.log(90)))
    assert abs(seen - chance(90, 0.25)) < 0.0007, seen
    fear = [[f, chance(90, f / 4), 100 * float(np.exp(loss * (1 - f / 4)))] for f in np.arange(1, 8.01, 0.25)]
    marks = [[f, [place((k + 0.5) / 100, f / 4) for k in range(0, 100, 9)]] for f in (1, 4, 8)]

    r, quarter = 0.04, 0.25
    width = np.sqrt(0.32 ** 2 * quarter + 0.06 ** 2)

    def paid(rent, strike, side):
        law = st.lognorm(width, scale=100 * np.exp((r - rent) * quarter - width ** 2 / 2))
        lo, hi = (strike, law.ppf(1 - 1e-15)) if side > 0 else (0, strike)
        return float(np.exp(-r * quarter) * si.quad(lambda x: side * (x - strike) * law.pdf(x), lo, hi, limit=400, epsabs=1e-11)[0])

    strikes = np.arange(80, 121, 5)
    lines = []
    for rent in np.arange(0, 0.2401, 0.01):
        gap = [paid(rent, k, 1) - paid(rent, k, -1) for k in strikes]
        slope, level = np.polyfit(strikes, gap, 1)
        assert max(abs(level + slope * strikes - gap)) < 1e-7
        lines.append([float(rent), float(-level / slope), paid(rent, 100, 1), paid(rent, 100, -1), 100 - np.exp(-r * quarter) * 100 - gap[4]])
    ladder = [[paid(0.12, k, 1), paid(0.12, k, -1)] for k in strikes]

    at = np.arange(80, 116, 2.5)
    bid = np.array([0.05, 0.15, 0.20, 0.40, 0.65, 1.00, 1.55, 2.30, 3.35, 2.20, 1.40, 0.80, 0.45, 0.20, 0.10])
    ask_ = np.array([0.15, 0.20, 0.30, 0.50, 0.75, 1.15, 1.70, 2.50, 3.55, 2.35, 1.50, 0.90, 0.55, 0.30, 0.15])

    def sold(v, k):
        side = np.where(k < 100, -1, 1)
        q = np.log(100 / k) / v + v / 2
        return side * (100 * ndtr(side * q) - k * ndtr(side * (q - v)))

    def vol(price, k):
        return float(so.brentq(lambda v: float(sold(v, k)) - price, 1e-4, 2, xtol=1e-15, rtol=1e-14))

    def fair(k):
        out = 0
        for n in range(30):
            v = np.sqrt(quiet ** 2 * quarter + n * spread ** 2)
            law = st.lognorm(v, scale=100 * np.exp(loss * quarter + n * size + (quiet ** 2 * 0 + n * spread ** 2) / 2 - v ** 2 / 2))
            p = st.poisson.pmf(n, quarter)
            side = -1 if k < 100 else 1
            if p > 1e-16:
                m = law.mean()
                q = np.log(m / k) / v + v / 2
                out += p * side * (m * ndtr(side * q) - k * ndtr(side * (q - v)))
        return float(out)

    prices = np.array([fair(k) for k in at])
    assert ((prices > bid) & (prices < ask_)).all()
    vols = np.array([vol(p, k) for p, k in zip(prices, at)])

    def bent(cents):
        v = vols.copy()
        v[4] = vol(prices[4] + cents / 100, 90)
        return sp.CubicSpline(np.log(at / 100), v ** 2, bc_type="natural")

    def law(curve, k, h=0.02):
        def call(x):
            v = np.sqrt(curve(np.log(x / 100)))
            q = np.log(100 / x) / v + v / 2
            return 100 * ndtr(q) - x * ndtr(q - v)

        def second(s):
            return (call(k + s) - 2 * call(k) + call(k - s)) / s ** 2

        return float((4 * second(h) - second(2 * h)) / 3)

    def tip(curve):
        x, w = 0.0 + np.log(0.9), curve(np.log(0.9))
        w1, w2 = curve(x, 1), curve(x, 2)
        g = (1 - x * w1 / (2 * w)) ** 2 - w1 ** 2 / 4 * (1 / w + 1 / 4) + w2 / 2
        return float(g * st.norm.pdf(-x / np.sqrt(w) - np.sqrt(w) / 2) / np.sqrt(w) / 90)

    zero = float(so.brentq(lambda c: tip(bent(c)), 0, 5))
    pushed = [[c, tip(bent(c))] for c in (*np.arange(-3, 5.01, 0.4), zero, 0, 4, 5)]
    away = [[c, [[k, law(bent(c), k)] for k in (81, 86, 88, 91.3, 94, 99, 104, 111)]] for c in (0, 4)]

    gain = np.round(years()).astype(int)
    assert gain.tolist() == d["gain"]
    ten = np.lib.stride_tricks.sliding_window_view(gain, 120)
    t = ten.mean(1) / (ten.std(1, ddof=1) / np.sqrt(120))
    assert [round(float(t[120 * k]), 1) for k in range(4)] == [23.2, 0.5, 5.0, 15.0]

    news = np.r_[0, (1.5 / np.sqrt(390) * np.random.default_rng(18).normal(size=390)).cumsum()]
    assert abs(np.array(d["news"]) - news).max() < 0.0051
    baked = np.array(d["news"])

    def hedge(x, left):
        return ndtr((x - 100) / (1.5 * np.sqrt(np.maximum(left, 1 / 26))))

    def price(u, left, push):
        return float(so.brentq(lambda x: x + push * hedge(x, left) - 100 - push / 2 - u, 80, 120, xtol=1e-12))

    many = 1.5 * np.random.default_rng(1).normal(size=20000)
    pins = []
    for push in np.round(np.arange(-0.7, 1.501, 0.1), 2):
        edge = [x + push * hedge(x, 0) - 100 - push / 2 for x in (99.75, 100.25)]
        near = float(ndtr(edge[1] / 1.5) - ndtr(edge[0] / 1.5))
        assert abs(near - np.mean((many > edge[0]) & (many < edge[1]))) < 0.012
        pins.append([float(push), near])
    paths = [[push, [[m, price(baked[m], 1 - m / 390, push)] for m in (0, 45, 160, 240, 300, 340, 389)]] for push in (-0.7, 0.0, 1.0, 1.5)]
    closes = [[push, [price(1.5 * st.norm.ppf((i + 0.5) / 100), 0, push) for i in range(0, 100, 11)]] for push in (-0.7, 1.0)]

    table = forty()
    assert np.allclose(table[:, 0], np.array(d["first"]), atol=0.0051)
    for i, row in enumerate(d["rows"]):
        if table[i, 0] > 1.96:
            assert np.allclose(table[i][[0, 0, 1, 2, 3]], row, atol=0.0051), i
    left, seen = np.ones(40, bool), []
    for column, bar in ((0, 1.96), (0, 3.23), (1, 1.96), (2, 1.96), (3, 1.96)):
        left &= table[:, column] > bar
        seen.append(int(left.sum()))
    assert seen == [6, 4, 3, 2, 1]
    stop = []
    for row in table:
        far = 0.0
        for column, bar in ((0, 1.96), (0, 3.23), (1, 1.96), (2, 1.96), (3, 1.96)):
            if row[column] <= bar:
                far += max(0.0, float(row[column]) / bar)
                break
            far += 1
        else:
            far = 6.0
        stop.append(far)

    write("implied", {
        "nature": "every fund, share and chain is invented; the worlds are those of the course's own lessons",
        "fear": fear, "marks": marks, "line": lines, "ladder": ladder,
        "prices": prices.tolist(), "vols": vols.tolist(), "zero": zero, "pushed": pushed, "away": away,
        "gain": gain.tolist(), "t": t.tolist(), "worst": ten.min(1).tolist(),
        "pins": pins, "paths": paths, "closes": closes, "gates": seen, "stop": stop, "best": int(np.flatnonzero(left)[0]),
    })


def bayes():
    d = ask("bayes")
    opinion = [[w, float(1 / st.beta(w / 200, w * 199 / 200 + 500).mean())] for w in (5, *range(40, 1001, 40))]
    x, h = np.polynomial.hermite_e.hermegauss(40)
    h = h / h.sum()
    lens = []
    for off in (-3, -1.5, -0.5, 0, 0.5, 1, 1.5, 2, 3):
        for own in (0.3, 0.5, 1, 1.5):
            w = own ** 2 / (1 + own ** 2)
            lens.append([off, own, float(np.sum(h * (w * x + (1 - w) * off) ** 2))])
    walls = [[own, float(so.brentq(lambda o: np.sum(h * ((own ** 2 * x + o) / (1 + own ** 2)) ** 2) - 1, 0, 9))] for own in (0.3, 0.5, 1, 1.5)]

    def odds(tau):
        joint, _ = si.quad(lambda e: st.norm.pdf(3 - e) * st.norm.pdf(e / tau) / tau, -9, 15, points=[0, 3], limit=400, epsabs=1e-13)
        return float(joint / st.norm.pdf(3))

    bets = [[tau, odds(tau)] for tau in (1, 1.5, 2, 2.5, 2.83, 3, 4, 5, 7, 10, 15, 20, 30, 45, 60, 80, 90, 100, 150, 300, 600, 1000, 1500, 1995)]
    top = so.minimize_scalar(lambda q: -odds(np.exp(q)), bounds=(0, 3), method="bounded")

    def teams(a, many, seed, step=0.3, hops=10, warm=100, kept=500):
        rng = np.random.default_rng(seed)
        size = 4 * many
        v, z, low = rng.normal(size=size), rng.normal(size=(9, size)), np.zeros(size)

        def hill(v, z):
            return -v * v / 18 - 4.5 * a * v - 0.5 * np.exp(-a * v) * (z * z).sum(0)

        def slope(v, z):
            e = np.exp(-a * v)
            return -v / 9 - 4.5 * a + 0.5 * a * e * (z * z).sum(0), -e * z

        with np.errstate(all="ignore"):
            for m in range(warm + kept):
                p, q = rng.normal(size=size), rng.normal(size=(9, size))
                before = hill(v, z) - 0.5 * (p ** 2 + (q ** 2).sum(0))
                V, Z = v.copy(), z.copy()
                gv, gz = slope(V, Z)
                p, q = p + step / 2 * gv, q + step / 2 * gz
                for k in range(hops):
                    V, Z = V + step * p, Z + step * q
                    gv, gz = slope(V, Z)
                    f = step if k < hops - 1 else step / 2
                    p, q = p + f * gv, q + f * gz
                after = hill(V, Z) - 0.5 * (p ** 2 + (q ** 2).sum(0))
                yes = (np.log(rng.uniform(size=size)) < after - before) & np.isfinite(after)
                v, z = np.where(yes, V, v), np.where(yes, Z, z)
                if m >= warm:
                    low += v < -4
        return low.reshape(many, 4).sum(1) / (4 * kept)

    walks = []
    for k in range(9):
        q = np.quantile(teams(1 - k / 8, 400, 100 + k), [0.25, 0.5, 0.75])
        walks.append([k, *map(float, q)])
        print("neck", k, q.round(4))

    book = sm.datasets.cancer.load_pandas().data
    order = np.lexsort((book["cancer"], book["population"]))
    y, n = book["cancer"].to_numpy(int)[order], book["population"].to_numpy(int)[order]
    assert y.tolist() == d["y"] and n.tolist() == d["n"]
    n = n / 1e4
    pulled = [[k, ((y + k * 35.7) / (n + k)).tolist()] for k in (0.1, 0.635, 3.0)]
    top_, low_ = int(np.argmax(y / n)), int(np.argmin(y / n))

    rng = np.random.default_rng(3)
    half = n[:, None] / 2
    shown = rng.binomial(y[:, None], 0.5, size=(len(y), 20000))
    hidden, average = (y[:, None] - shown) / half, shown.sum(0) / half.sum()

    def simulated(k):
        own = 0.0 if np.isinf(k) else half / (half + k)
        return float(((own * shown / half + (1 - own) * average - hidden) ** 2 - hidden / half).mean())

    def exact(k):
        s, all_, whole = n / 2, y.sum(), n.sum() / 2
        b = np.full(len(s), 1 / whole) if np.isinf(k) else k / whole / (s + k)
        a = b + 1 / s + (0 if np.isinf(k) else 1 / (s + k))
        middle = a * y / 2 + b * (all_ - y) / 2 - y / s
        return float(np.mean(middle ** 2 + (a * a * y + b * b * (all_ - y)) / 4 - y / (2 * s * s)))

    errors = []
    for k in (0, 0.01, 0.02, 0.035, 0.05, 0.08, 0.12, 0.16, 0.2, 0.3, 0.4, 0.5, 0.635, 0.8, 1, 1.5, 2, 3, 5, 10, 25, np.inf):
        a, b = exact(k), simulated(k)
        assert abs(a / b - 1) < 0.012, (k, a, b)
        errors.append([None if np.isinf(k) else k, a])

    index = sm.datasets.macrodata.load_pandas().data["cpi"].to_numpy()
    assert np.allclose(index, d["index"], atol=1e-9)
    q = 400 * np.diff(np.log(index))
    when = 1959 + np.arange(1, len(index)) / 4

    def believe(share):
        out, now = [], q[:4].mean()
        for v in q:
            out.append(now)
            now = now + share * (v - now)
        return np.array(out)

    memory = []
    for share in (1, 2, 3, 5, 7, 10, 13, 17, 21, 25, 30, 35, 37, 40, 45, 49, 55, 60, 70, 80, 90, 100):
        b = believe(share / 100)
        a = (when >= 1960) & (when < 1984)
        memory.append([share / 100, float(b[when == 1980][0]), float(np.sqrt(np.mean((q - b)[a] ** 2))), float(np.sqrt(np.mean((q - b)[when >= 1984] ** 2)))])
    lifts = [believe(s / 100)[when == 1980][0] for s in range(1, 101)]
    assert (np.diff(lifts) > 0).all()

    write("bayes", {
        "nature": "counties and prices are the cancer and macrodata files of statsmodels; every other world is simulated",
        "opinion": opinion, "lens": lens, "walls": walls, "bets": bets, "top": [float(np.exp(top.x)), -float(top.fun)],
        "neck": float(st.norm.cdf(-4 / 3)), "walks": walks,
        "y": y.tolist(), "n": book["population"].to_numpy(int)[order].tolist(), "pulled": pulled, "ends": [top_, low_], "errors": errors,
        "inflation": q.tolist(), "memory": memory,
    })


FILMS = {"implied": implied, "bayes": bayes}
if __name__ == "__main__":
    for film in sys.argv[1:] or FILMS:
        FILMS[film]()
