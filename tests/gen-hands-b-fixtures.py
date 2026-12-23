import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np
import scipy
import scipy.integrate as si
import scipy.optimize as so
import scipy.sparse as sp
import scipy.stats as st
import statsmodels
import statsmodels.api as sm
from statsmodels.sandbox.regression.gmm import IV2SLS

HERE = pathlib.Path(__file__).resolve().parent


def dump(name):
    out = subprocess.run(["node", str(HERE / f"film-{name}.mjs"), "--dump"], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def digest(values, digits=9):
    return hashlib.sha256(",".join(f"{v + 0.0:.{digits}f}" for v in np.asarray(values, float).ravel()).encode()).hexdigest()


def plain(v):
    if isinstance(v, dict):
        return {str(k): plain(q) for k, q in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [plain(q) for q in v]
    if isinstance(v, (bool, np.bool_)):
        return bool(v)
    if isinstance(v, (int, np.integer)):
        return int(v)
    if isinstance(v, (float, np.floating)):
        return float(v) if np.isfinite(v) else None
    return v


def write(name, nature, body):
    body = {
        "provenance": {
            "generator": "tests/gen-hands-b-fixtures.py " + name,
            "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            "statsmodels": statsmodels.__version__,
            "nature": nature,
        },
        **plain(body),
    }
    path = HERE / f"fixtures-film-{name}.json"
    path.write_text(json.dumps(body, separators=(",", ":")).replace('],"', '],\n"') + "\n")
    print("wrote", path)


def states(never):
    start = np.repeat([3, 10, 999], [15, 15, never])
    unit, year = np.repeat(np.arange(30 + never), 20), np.tile(np.arange(20), 30 + never)
    return start[unit], unit, year, year - start[unit]


def dummies(*columns):
    return np.column_stack([(c[:, None] == np.unique(c)[1:]).astype(float) for c in columns])


def did():
    start, unit, year, age = states(0)
    law, both = (age >= 0).astype(float), np.column_stack([np.ones(600), dummies(unit, year)])
    left = sm.OLS(law, both).fit().resid
    weight = left / (left @ left)
    cells = {(int(s == 10), int(t)): 15 * w for s, t, w, d in zip(start, year, weight, law) if d}
    minus = sorted(k for k, w in cells.items() if w < -1e-12)
    grid = np.round(np.arange(0, 0.3401, 0.01), 2)
    staggered = []
    for g in grid:
        gain = np.where(law > 0, 0.3 + g * age, 0.0)
        staggered.append([g, sm.OLS(gain, np.column_stack([law, both])).fit().params[0], gain[law > 0].mean()])
    turn = so.brentq(lambda g: weight @ np.where(law > 0, 0.3 + g * age, 0.0), 0.0, 0.34)

    start, unit, year, age = states(10)
    law, both, ages = (age >= 0).astype(float), np.column_stack([np.ones(800), dummies(unit, year)]), [h for h in range(-10, 17) if h != -1]
    event = np.column_stack([(age == h).astype(float) for h in ages])
    modern = []
    for k in np.round(np.arange(0, 0.501, 0.02), 2):
        y = np.where(law > 0, np.where(start == 3, 0.3, k) * (age + 1), 0.0)
        b = sm.OLS(y, np.column_stack([event, both])).fit().params[:26]
        modern.append([k, *b[:9], 0.0, *b[9:]])

    y = np.array(dump("did-hands")["studies"])
    worst, wide = np.abs(y[:, :4]).max(1), 1.96 * np.sqrt(2) * 0.4
    gates = [*np.round(np.arange(0.6, 2.3001, 0.05), 2), wide]
    sensitivity = [[g, int((worst < g).sum()), *y[worst < g].mean(0)] for g in gates]
    r = np.random.default_rng(2)
    many = 0.2 * (np.arange(9) - 4) + 0.4 * r.normal(size=(400000, 9))
    many -= many[:, 4:5]
    clean = np.abs(many[:, :4]).max(1) < wide
    write("did-hands", "statistics of states and studies that are simulated; no observation is real", {
        "minus": minus, "weights": [cells[k] for k in sorted(cells)], "staggered": staggered, "turn": turn, "modern": modern,
        "data": digest(y), "sensitivity": sensitivity, "law": {"share": clean.mean(), "first": many[clean, 5].mean(), "spread": many[clean, 5].std()},
    })


def rates():
    d = sm.datasets.macrodata.load_pandas().data
    growth, prices = 100 * np.log(d["realcons"] / d["pop"]).diff(), 100 * np.log(d["cpi"]).diff()
    real = d["tbilrate"].shift(1) / 4 - prices
    table = np.column_stack([growth, real, real.shift(2)])
    return table[~np.isnan(table).any(axis=1)].T


def tstat(y, z):
    m = sm.OLS(y, sm.add_constant(z)).fit()
    return m.tvalues[1]


def weaker(y, x, z, F):
    one = sm.OLS(x, sm.add_constant(z)).fit()
    b = np.cov(z, y)[0, 1] / np.cov(z, x)[0, 1]
    less = one.params[1] * (np.sqrt(F / one.tvalues[1] ** 2) - 1)
    c = z - z.mean()
    return y + b * less * c, x + less * c


def courts(spread, many=4000):
    r = np.random.default_rng(3)
    held = r.binomial(50, np.clip(0.4 + spread * r.normal(size=(many, 100)), 0.02, 0.98)).astype(float)
    total = held.sum(1)
    spare = total - total**2 / 5000
    strength = lambda part: part / ((spare - part) / 4998)
    mine = (held**2).sum(1) / 50 - total**2 / 5000
    cross = (held * (held - 1)).sum(1) / 49 - total**2 / 5000
    others = ((held * (held - 1) ** 2 + (50 - held) * held**2) / 49**2).sum(1) - total**2 / 5000
    return [np.quantile(strength(q), [0.25, 0.75]) for q in (mine, cross**2 / others)]


def iv2sls():
    y, x, z = rates()
    n, bar, weak = len(y), st.t.ppf(0.975, len(y) - 2), []
    own = tstat(x, z) ** 2
    for F in [0.4, 1, 2, 3, 3.5, 3.8, 3.88, 3.9, 4, 4.2, 4.5, 5, 6, 7, 7.85, 9, 10, 12, 15, 20, 25, 30, 40, own, 55, 60]:
        a, b = weaker(y, x, z, F)
        first = tstat(b, z) ** 2
        assert abs(first - F) < 1e-8 * F
        beta = np.cov(z, a)[0, 1] / np.cov(z, b)[0, 1]
        f = lambda v: abs(tstat(a - v * b, z)) - bar
        far = [f(-1e7), f(1e7)]
        lo = so.brentq(f, -1e7, beta) if far[0] > 0 else None
        hi = so.brentq(f, beta, 1e7) if far[1] > 0 else None
        gap = None
        if lo is None and hi is None:
            top = so.minimize_scalar(lambda v: -f(v), bounds=(-50, beta), method="bounded", options={"xatol": 1e-10})
            if -top.fun > 0:
                gap, lo = so.brentq(f, -1e7, top.x), so.brentq(f, top.x, beta)
        two = IV2SLS(a, sm.add_constant(b), sm.add_constant(z)).fit()
        assert abs(two.params[1] - beta) < 1e-9
        weak.append([F, lo, hi, gap, beta - 1.96 * two.bse[1], beta + 1.96 * two.bse[1], f(3.55) + bar])
    residual = lambda F: F - bar * bar
    shore = so.brentq(residual, 1, 10)

    line = np.polyfit([0.28, 0.075], [0.27, 0.54], 1)
    late = []
    for c in np.unique(np.r_[np.linspace(0.075, 0.925, 43), 0.28]):
        if c <= 0.28:
            u = (c - 0.075) / (0.28 - 0.075)
            a, b = 0.15 * u, 0.15 + (0.41 - 0.15) * u
        else:
            u = (c - 0.28) / (0.925 - 0.28)
            a, b = 0.15 + (0.90 - 0.15) * u, 0.41 + (0.95 - 0.41) * u
        late.append([c, a, b, si.quad(lambda v: np.polyval(line, v), a, b)[0] / (b - a)])

    seen, designs = dump("iv2sls-hands"), []
    g, luck, judge = np.array(seen["g"]), np.array(seen["luck"]), np.repeat(np.arange(100), 50)
    for spread in np.round(np.arange(0, 0.1001, 0.005), 3):
        held = st.binom.ppf(luck, 50, np.clip(0.4 + spread * g, 0.02, 0.98)).astype(int)
        jailed = (np.tile(np.arange(50), 100) < held[judge]).astype(float)
        mine = np.bincount(judge, jailed) / 50
        others = (np.bincount(judge, jailed)[judge] - jailed) / 49
        designs.append([spread, tstat(jailed, mine[judge]) ** 2, tstat(jailed, others) ** 2, digest(held, 0)])
    write("iv2sls-hands", "macrodata of statsmodels (Federal Reserve Bank of St. Louis), a line through two published averages (Kowalski 2023), and judges who are simulated", {
        "own": {"n": n, "F": own, "bar": bar, "shore": shore}, "weak": weak, "line": line, "late": late, "data": digest([*g, *luck]), "designs": designs, "courts": [[v, *courts(v)] for v in (0.0, 0.05, 0.1)],
    })


def birth():
    d = sm.datasets.fertility.load_pandas().data.set_index("Country Name")
    d = d.drop(["OECD members", "Other small states", "Pacific island small states", "Latin America & Caribbean (all income levels)"])
    d = d[[str(t) for t in range(1960, 2012)]].dropna()
    net = lambda a: a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()
    return net(d.to_numpy(float)), list(d.index), net


def invented():
    y, names, net = birth()
    r, (G, T), rows = np.random.default_rng(8), y.shape, []
    for _ in range(300):
        x = np.zeros((G, T))
        p, when = r.permutation(G)[: G // 2], r.integers(10, 42)
        x[p, when:] = 1
        x = net(x)
        s = (x * y).sum()
        v = x * (y - s / (x * x).sum() * x)
        rows.append([s / np.sqrt(sum((v[:, a : a + k].sum(1) ** 2).sum() for a in range(0, T, k))) for k in (1, 2, 4, 13, 26, 52)])
    t = np.array(rows)
    return t[np.argsort(t[:, 0])], y[names.index("Ireland")]


def lots(many=20000):
    r = np.random.default_rng(4)
    d = np.repeat([1.0, 0.0], 120)
    able = r.normal(size=(many, 240))
    score = d + able + r.normal(size=(many, 240))
    pay = 12 + score + 2 * able + r.normal(size=(many, 240))
    part = lambda v: v[:, :120].mean(1) - v[:, 120:].mean(1)
    inside = np.concatenate([score[:, :120] - score[:, :120].mean(1, keepdims=True), score[:, 120:] - score[:, 120:].mean(1, keepdims=True)], 1)
    slope = (inside * pay).sum(1) / (inside**2).sum(1)
    return [np.quantile(q, [0.25, 0.75]) for q in (part(pay), part(pay) - slope * part(score), slope)]


def ols():
    t, ireland = invented()
    r = np.random.default_rng(8)
    y, _, net = birth()
    x = np.zeros(y.shape)
    x[r.permutation(188)[:94], r.integers(10, 42) :] = 1
    x, G = net(x), 188
    for size, k in ((52, 0), (1, 1)):
        groups = np.repeat(np.arange(G), 52) if size == 52 else np.arange(G * 52)
        fit = sm.OLS(y.ravel(), x.ravel()).fit(cov_type="cluster", cov_kwds={"groups": groups, "use_correction": False})
        assert np.abs(t[:, 5 if size == 52 else 0] - fit.tvalues[0]).min() < 1e-9

    seen = dump("ols-hands")
    s, pay, d = np.array(seen["score"]), np.array(seen["pay"]), np.repeat([1.0, 0.0], 120)
    apart, equal = sm.OLS(pay, sm.add_constant(d)).fit(), sm.OLS(pay, np.column_stack([np.ones(240), d, s])).fit()
    gap, slope = s[d == 1].mean() - s[d == 0].mean(), equal.params[2]
    assert abs(apart.params[1] - slope * gap - equal.params[1]) < 1e-9

    e = sm.datasets.engel.load_pandas().data
    income, food = e["income"].to_numpy(), e["foodexp"].to_numpy()
    o = np.argsort(income, kind="stable")
    income, food = income[o], food[o]
    n, lines = len(income), []
    A = sp.hstack([sp.csc_matrix(np.c_[np.ones(n), income]), sp.eye(n), -sp.eye(n)]).tocsc()
    for q in range(5, 96):
        c = np.r_[0, 0, np.full(n, q / 100), np.full(n, 1 - q / 100)]
        b = so.linprog(c, A_eq=A, b_eq=food, bounds=[(None, None)] * 2 + [(0, None)] * (2 * n), method="highs").x[:2]
        m = food - b[0] - b[1] * income
        lines.append([q, b[0], b[1], int((m < -1e-6).sum()), int((np.abs(m) <= 1e-6).sum())])
    mean = sm.OLS(food, sm.add_constant(income)).fit().params
    write("ols-hands", "births of 188 countries (World Bank) under laws drawn by lot, 240 simulated people, and Engel's 235 working families of 1857, all from statsmodels", {
        "laws": [np.round(t[:, k], 6) for k in range(6)], "passed": (np.abs(t) > 1.96).sum(0), "ireland": ireland,
        "data": digest([*s, *pay]), "course": {"apart": apart.params[1], "equal": equal.params[1], "slope": slope, "gap": gap, "means": [s[d == 1].mean(), s[d == 0].mean(), pay[d == 1].mean(), pay[d == 0].mean()], "usual": lots()},
        "income": np.round(income, 6), "food": np.round(food, 6), "lines": lines, "mean": mean,
    })


if __name__ == "__main__":
    for name in sys.argv[1:] or ["ols", "iv2sls", "did"]:
        {"ols": ols, "iv2sls": iv2sls, "did": did}[name]()
