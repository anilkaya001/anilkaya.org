import hashlib
import json
import pathlib

import numpy as np
import scipy
import scipy.stats as st
import statsmodels
import statsmodels.api as sm

HERE = pathlib.Path(__file__).resolve().parent
NAME = "panel-hands"


def plain(v):
    if isinstance(v, dict):
        return {str(k): plain(q) for k, q in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [plain(q) for q in v]
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, np.floating):
        return float(v)
    return v


def memory(rng, units, years, keep):
    a = rng.normal(size=(units, years))
    for t in range(1, years):
        a[:, t] = keep * a[:, t - 1] + np.sqrt(1 - keep**2) * a[:, t]
    return a


def memories():
    years, fade = 20, 0.8
    far = np.abs(np.subtract.outer(np.arange(years), np.arange(years)))
    gate, rows = st.norm.ppf(0.975), []
    for law in np.arange(21) / 20:
        price = ((law**far) * (fade**far)).sum() / years
        rows.append([law, price, 2 * st.norm.sf(gate / np.sqrt(price))])
    rng, seen = np.random.default_rng(3), {}
    for law in (0.0, 0.8, 1.0):
        hit = 0
        for _ in range(4000):
            x, e = memory(rng, 120, years, law), memory(rng, 120, years, fade)
            b = (x * e).sum() / (x * x).sum()
            hit += abs(b) > gate * np.sqrt(((e - b * x) ** 2).mean() / (x * x).sum())
        seen[f"{law:.1f}"] = hit / 4000
    return {"rows": rows, "seen": seen}


def settles(rows, rho=0.5):
    t = np.arange(rows + 1)
    var = rho ** np.abs(np.subtract.outer(t, t)) / (1 - rho**2)
    M = np.eye(rows) - 1 / rows
    return np.trace(M @ var[1:, :-1]) / np.trace(M @ var[:-1, :-1])


def halves():
    stops = list(range(6, 21, 2))
    rows = [[n, settles(n), settles(n // 2), 2 * settles(n) - settles(n // 2)] for n in stops]
    rng, spread = np.random.default_rng(4), []
    for n in stops:
        out = []
        for _ in range(1500):
            y = np.empty((100, n + 1))
            y[:, 0] = rng.normal(size=100) / np.sqrt(0.75)
            for t in range(1, n + 1):
                y[:, t] = 0.5 * y[:, t - 1] + rng.normal(size=100)

            def within(a):
                w, v = a[:, :-1], a[:, 1:]
                w = w - w.mean(1, keepdims=True)
                return (w * v).sum() / (w * w).sum()

            full, two = within(y), (within(y[:, : n // 2 + 1]) + within(y[:, n // 2 :])) / 2
            out.append([full, two, 2 * full - two])
        spread.append(np.std(out, axis=0))
    return {"rows": rows, "spread": spread}


def storm():
    f = sm.datasets.fertility.load_pandas().data
    years = [str(t) for t in range(1960, 2012)]
    f = f[~f["Country Name"].str.contains("Sub-Saharan|Latin America|OECD|small states")].dropna(subset=years)
    births, names, after = f[years].to_numpy(float), f["Country Name"].to_numpy(), np.arange(1960, 2012) >= 1985
    order = np.argsort(-(births[:, 15] - births[:, 24]))[::-1]
    births, names = births[order], names[order]
    path = births.mean(0)
    dose = np.array([sm.OLS(row, sm.add_constant(path)).fit().params[1] for row in births])
    fall = births[:, after].mean(1) - births[:, ~after].mean(1)

    def net(a):
        return a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()

    y, seems = net(births), []
    for first in range(129):
        d = np.zeros(births.shape)
        d[first : first + 60, after] = 1
        d = net(d)
        seems.append((d * y).sum() / (d * d).sum())
    return {"names": names, "dose": dose, "fall": fall, "storm": path[after].mean() - path[~after].mean(), "seems": seems}


want = plain({
    "provenance": {
        "generator": "tests/" + pathlib.Path(__file__).name,
        "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
        "what": "the price of two memories, where fixed effects of a lag settle, and births in 188 countries (World Bank) under a programme nobody ran",
        "versions": {"numpy": np.__version__, "scipy": scipy.__version__, "statsmodels": statsmodels.__version__},
    },
    "memories": memories(),
    "halves": halves(),
    "storm": storm(),
})
(HERE / f"fixtures-film-{NAME}.json").write_text(json.dumps(want, separators=(",", ":")) + "\n")
print(NAME, {k: len(json.dumps(v)) for k, v in want.items()}, want["memories"]["seen"], [round(r[1], 3) for r in want["halves"]["rows"]])
