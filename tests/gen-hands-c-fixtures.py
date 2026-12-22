import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np
import scipy
import scipy.integrate as si
import scipy.optimize as so
import scipy.stats as st
import statsmodels
import statsmodels.api as sm

HERE = pathlib.Path(__file__).resolve().parent


def ask(name):
    out = subprocess.run(["node", str(HERE / f"film-{name}.mjs"), "--dump"], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def digest(values, digits=9):
    return hashlib.sha256(",".join(f"{v:.{digits}f}" for v in np.asarray(values, float)).encode()).hexdigest()


def plain(v):
    if isinstance(v, dict):
        return {k: plain(x) for k, x in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [plain(x) for x in v]
    return v.item() if isinstance(v, np.generic) else v


def write(name, nature, body):
    head = {
        "generator": "tests/gen-hands-c-fixtures.py " + name,
        "generator_sha256": hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "statsmodels": statsmodels.__version__,
        "nature": nature,
    }
    path = HERE / f"fixtures-film-{name}.json"
    path.write_text(json.dumps({"provenance": head, **plain(body)}, indent=1) + "\n")
    print("wrote", path.name, path.stat().st_size)


def tilt(values, want):
    values = np.asarray(values, float)
    weights = lambda k: np.exp(k * (values - values.max())) / np.exp(k * (values - values.max())).sum()
    if abs(values.mean() - want) < 1e-9:
        return weights(0)
    return weights(so.brentq(lambda k: weights(k) @ values - want, -1, 60, xtol=1e-13))


def design():
    d = ask("design")
    star = sm.datasets.star98.load_pandas()
    share = (100 * star.endog["NABOVE"] / star.endog.sum(axis=1)).to_numpy()
    poor = np.argsort(star.exog["LOWINC"].to_numpy())[:302]
    y = np.sort(np.round(share[poor], 1))[::-1]
    side = np.array([[int(c) for c in s] for s in d["sides"]])
    assert side.shape == (401, 302) and (side.sum(1) == 151).all()
    gaps = (side @ y - (1 - side) @ y) / 151
    give = [[g, gaps[0] + g, (np.abs(gaps[1:]) >= abs(gaps[0] + g) - 1e-9).sum()] for g in np.linspace(0, 9, 31)]
    lone = np.sort(gaps[1:])
    out = {"shares": digest(y, 1), "usual": np.sqrt(4 * y.var(ddof=1) / 302), "first": gaps[0], "gaps": digest(gaps[1:], 7), "spread": lone.std(), "give": give}

    mark, pay = np.array(d["mark"]), np.array(d["pay"])
    law = 100 * st.beta(3.5, 3).ppf((np.arange(4000) + 0.4) / 4000)
    out["marks"] = law[100::200]
    out["world"] = np.abs(mark - law).max()
    near = []
    for h in [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 9, 10, 12, 15, 18, 20, 25, 30, 35, 40, 45, 50, 60]:
        win, lose = pay[(mark >= 60) & (mark <= 60 + h)], pay[(mark < 60) & (mark >= 60 - h)]
        gap = win.mean() - lose.mean()
        se = gap / st.ttest_ind(win, lose, equal_var=False).statistic
        near.append([h, gap, gap - 1.96 * se, gap + 1.96 * se, len(win) + len(lose), lose.mean(), win.mean()])
    out["near"] = near
    base = 20 + (mark / 20) ** 2
    fade = np.where(mark >= 60, 3 * np.exp(-(mark - 60) / 10), 0)
    noise = (pay - base - fade) / 6
    out["noise"] = [noise.mean(), noise.std()]

    promise, up, down = np.array(d["promise"]), np.array(d["up"]), np.array(d["down"])
    earn, taught = base + 4 * promise, 12 + 1.5 * promise
    look = (mark >= 50) & (mark < 70)
    centre = np.arange(20) - 9.5
    kernel = 1 - np.abs(centre) / 10

    def edges(new, v):
        b = np.floor(new[look] - 50).astype(int)
        n = np.bincount(b, minlength=20)
        mean = np.bincount(b, v[look], minlength=20) / n
        fits = [sm.WLS(mean[k], sm.add_constant(centre[k]), weights=(n * kernel)[k]).fit().params for k in (centre < 0, centre > 0)]
        return n, mean, fits, fits[1][0] - fits[0][0]

    swaps = []
    for u in np.linspace(0, 1, 26):
        k = int(np.floor(u * len(up) + 0.5))
        new = mark.copy()
        new[up[:k]], new[down[:k]] = mark[down[:k]], mark[up[:k]]
        n, mean, fits, jump = edges(new, taught)
        swaps.append([u, k, edges(new, earn)[3], jump, digest(n, 0), digest(mean, 7), fits[0][0], fits[1][0]])
    out["swaps"] = swaps
    out["beside"] = [((mark >= 58) & (mark < 60)).sum(), ((mark >= 60) & (mark < 62)).sum()]
    out["bars"] = edges(mark, taught)[0]
    out["means"] = edges(new, taught)[1]

    born = sm.datasets.fertility.load_pandas().data.set_index("Country Name").loc[:, "1960":"2011"]
    T = born.loc[["Romania", "Hungary", "Latvia", "Russian Federation"], "1960":"2011"].to_numpy(float)
    out["births"] = digest(T.ravel(), 3)
    whole = born.dropna()
    few = whole.loc[:, "1960":"1966"].max(axis=1) < 3
    pool = whole[few].drop("Romania")
    own, others = whole.loc["Romania"].to_numpy(), pool.to_numpy().T
    A = np.vstack([others[:7] - own[:7, None], np.ones(len(pool))])
    best = so.nnls(A, np.append(np.zeros(7), 1))[0]
    best /= best.sum()
    out["ghost"] = {pool.index[i]: best[i] for i in np.where(best > 1e-6)[0]}
    mixes = [[0.39469, 0.15293]] + [[h / 6, l / 6] for h in range(7) for l in range(7 - h)]
    out["mixes"] = [[h, l, np.sqrt(np.mean((T[0, :7] - m[:7]) ** 2)), T[0, 7] - m[7], np.abs(T[0] - m)[33:51].max()] for h, l in mixes for m in [np.array([h, l, 1 - h - l]) @ T[1:]]]
    out["floor"] = T[0, 7] - T[1:, 7].max()

    rng = np.random.default_rng(7)
    loves = np.sort(np.round(rng.uniform(0, 1.5, 30), 3))
    heat = np.array([1, 1, 2, 4, 6, 7, 6, 4, 2, 1, 1, 2, 3, 3, 2, 1, 1, 2, 3, 4, 6, 7, 6, 5, 6], float)
    after = heat[20:].mean()
    out["loves"], out["heat"] = loves, heat
    places = [[a, b] for a in np.linspace(loves.mean(), 1.4, 5) for b in np.linspace(heat[:20].mean(), after, 5)]
    out["sides"] = [[a, b, 1.4 - a, after - b, (1.4 - a) * (after - b), tilt(loves, a)[[0, 14, 29]], tilt(heat[:20], b)[[0, 5, 13]]] for a, b in places]
    write("design", "shares and births come from the two public tables statsmodels carries; pupils, towns and summers are simulated", out)


def causalml():
    d = ask("causalml")
    rng = np.random.default_rng(20261222)
    out = {}

    S = np.array(d["people"])
    M = np.zeros((len(S), 3, 3))
    for k, (i, j) in enumerate([(0, 0), (0, 1), (1, 1), (0, 2), (1, 2), (2, 2)]):
        M[:, i, j] = M[:, j, i] = S[:, k]
    mix = np.array([[1, 0, 0], [2, 1, 0], [0.3, 0, 1]])
    C = mix @ M @ mix.T
    both = np.linalg.solve(C[:, :2, :2], C[:, :2, 2:])[:, :, 0]
    left = C[:, 2, 2] - np.einsum("ij,ij->i", both, C[:, :2, 2])
    spread = np.linalg.inv(C[:, :2, :2])
    kept, column = both[:, 1], both[:, 0]
    lost = C[:, 1, 2] / C[:, 1, 1]
    loud = np.abs(column) / np.sqrt(left / 197 * spread[:, 0, 0])
    worst = 0
    for k in range(0, len(S), 50):
        Q = np.linalg.qr(np.column_stack([np.ones(200), rng.normal(size=(200, 3))]))[0][:, 1:]
        x, v, e = (Q @ np.linalg.cholesky(M[k]).T).T
        course, pay = 2 * x + v, 0.3 * x + e
        full = sm.OLS(pay, sm.add_constant(np.column_stack([course, x]))).fit()
        bare = sm.OLS(pay, sm.add_constant(course)).fit()
        worst = max(worst, abs(full.params[1] - kept[k]), abs(abs(full.tvalues[2]) - loud[k]), abs(bare.params[1] - lost[k]))
    out["regressions"] = worst
    out["studies"] = digest(np.concatenate([kept, lost, loud]), 7)
    out["draws"] = [st.kstest(S[:, 0], st.chi2(199).cdf).pvalue, st.kstest(S[:, 2], st.chi2(199).cdf).pvalue, st.kstest(S[:, 5], st.chi2(199).cdf).pvalue]
    prices = []
    edges = np.linspace(-0.3, 0.3, 41)
    for price in np.round(np.r_[np.linspace(0, 4, 26), 2.5], 2):
        est = np.where(loud > price, kept, lost)
        heap = np.histogram(est, edges)[0]
        prices.append([price, (np.abs(est) < 0.03).sum(), (loud <= price).sum(), heap])
    out["prices"] = prices
    near = []
    for _ in range(40):
        x, v, e = rng.normal(size=(3, 500, 200))
        x, v, e = (a - a.mean(1, keepdims=True) for a in (x, v, e))
        course, pay = 2 * x + v, 0.3 * x + e
        T = lambda a, b: (a * b).sum(1)
        det = T(course, course) * T(x, x) - T(x, course) ** 2
        a = (T(course, pay) * T(x, x) - T(x, pay) * T(x, course)) / det
        c = (T(x, pay) * T(course, course) - T(course, pay) * T(x, course)) / det
        rest = (T(pay, pay) - a * T(course, pay) - c * T(x, pay)) / 197
        say = np.abs(c) / np.sqrt(rest * T(course, course) / det)
        near.append([(np.abs(np.where(say > q, a, T(course, pay) / T(course, course))) < 0.03).mean() for q in (0, 1.5, 2.5)])
    out["fresh"] = np.mean(near, 0)

    e = lambda u: 1 / (1 + np.exp(-1.5 * (3 * u * u - 1)))
    w = lambda u: 20 - 5 * u * u
    E = lambda f: si.quad(f, -1, 1, epsabs=1e-13)[0] / 2
    me, mw = E(e), E(w)
    var = me * (1 - me)
    out["most"] = -E(lambda u: (e(u) - me) * (w(u) - mw)) / var
    rows = []
    for q in np.r_[np.linspace(0, 1, 26), 0.05, 0.5]:
        a = lambda u: q * (mw + me - w(u) - e(u))
        b = lambda u: q * (me - e(u))
        lone = -E(lambda u: q * (mw - w(u)) * (e(u) - me)) / var
        pair = (E(lambda u: a(u) * b(u)) - E(lambda u: b(u) ** 2)) / (E(lambda u: e(u) * (1 - e(u))) + E(lambda u: b(u) ** 2))
        rows.append([q, -lone, -pair])
    out["forecasts"] = rows
    n = 4_000_000
    u = rng.uniform(-1, 1, n)
    went = (rng.random(n) < e(u)) * 1.0
    pay = w(u) + went + 2 * rng.normal(size=n)
    once = pay - (mw + 0.8 * (w(u) - mw))
    y, v = pay - (mw + me + 0.8 * (w(u) + e(u) - mw - me)), went - (me + 0.8 * (e(u) - me))
    out["brute"] = [1 - (once[went == 1].mean() - once[went == 0].mean()), 1 - (y @ v) / (v @ v)]

    who = {k: np.array(v) for k, v in d["who"].items()}
    age, last, luck, money = who["u"], who["last"], who["luck"], who["pay"]
    out["office"] = [st.kstest(age, st.uniform(-1, 2).cdf).pvalue, st.kstest(last, "norm").pvalue, st.kstest(luck, "logistic").pvalue, st.kstest((money - 20 + 5 * age ** 2 - 2 * last) / np.sqrt(5), "norm").pvalue]
    pulls = []
    for pull in np.round(np.linspace(0, 3, 26), 3):
        chance = 1 / (1 + np.exp(-pull * (3 * age ** 2 - 1 - 0.5 * age - 0.3 * last)))
        goes = 1 / (1 + np.exp(-luck)) < chance
        weight = np.where(goes, 1 / chance, 1 / (1 - chance))
        got = money + goes * (1 - 1.5 * age)
        stay = weight[~goes]
        answer = np.average(got[goes], weights=weight[goes]) - np.average(got[~goes], weights=stay)
        pulls.append([pull, (~goes).sum(), stay.sum() ** 2 / (stay ** 2).sum(), stay.max() / stay.sum(), np.flatnonzero(~goes)[stay.argmax()], answer, digest(weight, 6)])
    out["pulls"] = pulls
    fresh, offices = np.random.default_rng(160), []
    for pull in (1.9, 2.5, 3.0):
        heard = []
        for _ in range(16):
            u, late, q = fresh.uniform(-1, 1, (500, 2000)), fresh.normal(size=(500, 2000)), fresh.random((500, 2000))
            h = pull * (3 * u ** 2 - 1 - 0.5 * u - 0.3 * late)
            voice = np.where(q < 1 / (1 + np.exp(-h)), 0, 1 + np.exp(h))
            heard.append(voice.sum(1) ** 2 / (voice ** 2).sum(1))
        heard = np.concatenate(heard)
        offices.append([pull, np.median(heard), (heard > 160).mean(), (heard < 7.5).mean()])
    out["offices"] = offices

    halves = [np.array(m) for m in d["maps"]]

    def gain(m, x, y):
        inside = m[(m[:, 0] - x) ** 2 + (m[:, 1] - y) ** 2 < 0.04]
        return len(inside), sm.OLS(inside[:, 3], sm.add_constant(inside[:, 2])).fit().params[1]

    spot = 0.1 + 0.8 * np.arange(15) / 14
    maps = [[gain(m, x, y)[1] for y in spot for x in spot] for m in halves]
    top = int(np.argmax(maps[0]))
    out["maps"] = [digest(m, 7) for m in maps]
    out["best"] = [spot[top % 15], spot[top // 15]]
    places = [out["best"]] + [[x, y] for x in np.linspace(0.1, 0.9, 5) for y in np.linspace(0.1, 0.9, 5)]
    out["rings"] = [[x, y, *gain(halves[0], x, y), *gain(halves[1], x, y)] for x, y in places]
    out["whole"] = [sm.OLS(m[:, 3], sm.add_constant(m[:, 2])).fit().params[1] for m in halves]

    sent, said = np.array(d["sent"]), np.array(d["said"])
    arm, answered = np.diff(sent, axis=1).argmax(0), np.diff(said, axis=1).sum(0)
    rule = []
    for t in range(1000):
        now = sent[:, t], said[:, t]
        rule.append(t % 4 if t < 100 else int(np.argmax(now[1] / np.maximum(now[0], 1))))
    out["rule"] = bool((np.array(rule) == arm).all() and (np.diff(sent, axis=1).sum(0) == 1).all())
    out["answered"] = answered.mean()
    rank = np.lexsort((np.arange(4), -sent[:, -1]))
    out["rank"] = rank
    out["letters"] = [[t, sent[rank, t], said[rank, t] / sent[rank, t]] for t in np.unique(np.r_[np.linspace(100, 1000, 26).astype(int), 150])]
    many = 40000
    n, yes = np.full((many, 4), 25), rng.binomial(25, 0.2, (many, 4))
    for _ in range(900):
        k = (yes / n + 1e-9 * rng.random((many, 4))).argmax(1)
        n[np.arange(many), k] += 1
        yes[np.arange(many), k] += rng.random(many) < 0.2
    order = np.argsort(-n, axis=1, kind="stable")
    out["campaigns"] = [np.take_along_axis(n, order, 1).mean(0), 100 * np.take_along_axis(yes / n, order, 1).mean(0)]
    write("causalml", "every study, person, ring and letter is simulated by the film; the laws are checked against fresh draws of numpy", out)


if __name__ == "__main__":
    for name in sys.argv[1:] or ["design", "causalml"]:
        globals()[name]()
