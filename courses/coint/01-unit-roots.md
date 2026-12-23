---
course: coint
module: unit-roots
title: 1 · Unit roots and spurious regression
summary: Series that keep every surprise, the ties they seem to have, and what a test can and cannot tell.
---

=== read | coint-unit-roots-guide | A surprise that never leaves
skills: coint.unit-roots, coint.spurious-regression
minutes: 11
level: core
figure: coint/walks

Ada and Ben have never met. Every morning each of them tosses a coin. Heads, and they take one step up. Tails, and they take one step down. After 200 mornings you regress the path of Ada on the path of Ben.

There is no tie to find, even if the picture names one of them leader and one follower. So the $t$ statistic should pass 1.96 once in twenty tries. It does so five times in six.

| Days watched | 50 | 200 | 1,000 |
|---|---|---|---|
| Share of pairs with $\abs{t}$ above 1.96 | 67 % | 83 % | 92 % |
| The usual size of $\abs{t}$ | 3 | 6 | 14 |

**The longer you watch two strangers, the surer the regression becomes that they are related.** Yule wrote about such nonsense correlations in 1926 [@yule1926], and Granger and Newbold alarmed economists with them in 1974 [@granger1974].

## Why it happens

Ada stands today where she stood yesterday, plus today's step. So a step taken last spring is still in her position, whole. A series that keeps its surprises for ever has a **unit root**. The plainest example is hers, the random walk.

The formula for a standard error counts 200 days as 200 pieces of evidence. But a walk makes a few long swings and little else. Two long swings always line up, one way or the other.

::: statement Two walks that never met
Let $x_t$ and $y_t$ be two independent random walks. Their steps are independent draws with mean zero and finite variance. Regress $y$ on a constant and $x$ over $T$ periods. As $T$ grows, the slope $\hat\beta$ does not settle at zero but tends to a random number, and

$$ {#eq:explode}
\frac{t}{\sqrt T} \;\dto\; \text{a random number that is not zero},
$$

so the chance that $\abs{t}$ passes 1.96 tends to one.
:::

::: proof Seen from far away
This is the argument, not every detail of it. Draw a walk of $T$ steps in a frame one unit wide, with heights divided by $\sqrt T$. As $T$ grows, the picture comes to look like a random curve that no longer depends on $T$. That is the central limit theorem for whole paths. Take out the means, and let $A$ and $B$ be the curves of $y$ and $x$.

A sum over $T$ points is $T$ times an integral over the frame, and each height carries a factor $\sqrt T$. So $\sum x_t y_t$ is about $T^2\int AB$, and $\sum x_t^2$ is about $T^2\int B^2$. In their ratio the $T^2$ cancels:

$$
\hat\beta \;\to\; b = \frac{\int AB}{\int B^2}.
$$

What the regression leaves over is $y - \hat\beta x$, a walk itself. Its variance $s^2$ is about $T\int(A - bB)^2$. The squared standard error is $s^2/\sum x_t^2$, which is about $1/T$ times a random number. A slope of fixed size over a standard error that falls like $1/\sqrt T$ grows like $\sqrt T$.
:::

Phillips proved it in full in 1986, for a wide class of walks [@phillips1986].

Series that only *nearly* keep their surprises do a smaller harm. If each remembers 90 % of yesterday, the share of pairs beyond 1.96 settles at 53 %. There a [standard error that allows for memory](/lab/ordinary-least-squares/#ols-robust-memory) can repair the damage. With walks that repair fails, since their memory is as long as the record.

## Does this series keep its surprises?

Ask the series itself. Regress today's change on yesterday's level. A series that comes home falls after it was high, so the coefficient is below zero. For a walk it should be zero. But a walk is a good actor.

::: statement A walk that pretends to come home
Let $y_0 = 0$ and $y_t = y_{t-1} + \varepsilon_t$ with independent steps, mean zero and variance $\sigma^2$. Least squares for $y_t = \phi y_{t-1} + \varepsilon_t$ gives

$$ {#eq:actor}
\hat\phi - 1 = \frac{y_T^2 - \sum_t \varepsilon_t^2}{2\sum_t y_{t-1}^2}.
$$

In long samples $\hat\phi$ is below 1 with chance $\P(\chi^2_1 < 1) = 68$ %.
:::

::: proof Square one step
$y_t^2 = y_{t-1}^2 + 2y_{t-1}\varepsilon_t + \varepsilon_t^2$. Add this up over all $t$, and the squares cancel in pairs. What remains is $2\sum y_{t-1}\varepsilon_t = y_T^2 - \sum\varepsilon_t^2$. Since $\hat\phi - 1 = \sum y_{t-1}\varepsilon_t/\sum y_{t-1}^2$, you have [eq:actor].

Its sign is the sign of $y_T^2 - \sum\varepsilon_t^2$. Divide both by $T\sigma^2$. The first tends to the square of a standard normal, the second to 1.

**With a constant** the level is measured from its mean, and the numerator loses $2\bar y\,y_T$. In long samples $y_T$ is $\sigma\sqrt T\,u$ and $\bar y$ is $\sigma\sqrt T\,(u/2 + v/\sqrt{12})$, with $u$ and $v$ independent standard normals. The terms in $u^2$ cancel, and $-1 - uv/\sqrt3$ is left, times $\sigma^2T$. It is above zero only when $uv < -\sqrt3$. That happens in 4 walks of 100.
:::

So two pure walks in three look as if they were on their way home. With a constant in the regression it is 96 in a hundred. The $t$ statistic of that coefficient has a law of its own, which Dickey and Fuller found in 1979 [@dickey1979]. With a constant its 5 % line is −2.86. Whoever uses the ordinary −1.65 sends 46 % of all walks home.

::: pitfall Not rejected is not a walk
Here is what two tests say in fifty years of quarters. The second one, by Kwiatkowski, Phillips, Schmidt and Shin, turns the question round and starts from the claim that the series has a home [@kwiatkowski1992].

| Truth: share of yesterday kept | Dickey–Fuller: "no walk" | KPSS: "no home" |
|---|---|---|
| 1, a walk | 5 % | 92 % |
| 0.98 | 10 % | 84 % |
| 0.95 | 33 % | 66 % |
| 0.5 | 100 % | 9 % |

A series that keeps 95 % a quarter has lost half of any surprise after three and a half years. The first test misses that in two records of three. The second calls it homeless just as often. Neither can tell 0.98 from 1. Fifty years are too few for that. (The second test allows for five quarters of memory here. With fourteen it calls 73 % of walks homeless, and 33 % of the series that keep 0.95.)

Length is what helps. The first test finds a share of 0.95 in 7 % of records of 50 quarters, in 33 % of 200, and in all of 1,000.

**Length means years, not rows.** Read the same fifty years once a year, 50 rows, and the test finds the home in 30 % of records. Read them every week, 2,600 rows, and it is 34 %. For tests of this kind the years matter more than the rows, as Perron showed [@perron1991].
:::

::: aside A sharper test
Elliott, Rothenberg and Stock take the mean out as if the series were nearly a walk [@elliott1996]. Their test of 1996 finds a share of 0.95 in nearly half of all fifty-year records, where the first finds it in a third. If the record happens to begin at the level where the series is at home, it is seven in ten. Müller and Elliott showed how much hangs on that first value [@muller2003].
:::

::: practice Before you regress one level on another
- Look at the residuals first. If each is nearly the last one, no $t$ statistic in that table means anything.
- Add yesterday's values of both series. A real tie survives that, in today's values or in yesterday's. In changes alone a slow tie can hide.
- Do not write "the series has a unit root". Write which share of yesterday it may keep. Stock showed how to find that range, and that it is usually wide [@stock1991]. The [challenge](/lab/cointegration-vecm-state-space/#coint-unit-roots-challenge) does it.
- Decide on theory whether a trend belongs in the test, and say so.
:::

```python check
import numpy as np
from scipy.stats import chi2
rng = np.random.default_rng(1)
def t_of(y, x):
    y, x = y - y.mean(0), x - x.mean(0)
    s = (x*x).sum(0)
    b = (x*y).sum(0)/s
    return b/np.sqrt(((y - b*x)**2).sum(0)/(len(y) - 2)/s)
walk = lambda T, R=4000: rng.choice([-1.0, 1.0], size=(T, R)).cumsum(0)
for T, share, size in [(50, 0.67, 3.15), (200, 0.83, 6.34),
                       (1000, 0.925, 14.3)]:
    t = abs(t_of(walk(T), walk(T)))
    assert abs(np.mean(t > 1.96) - share) < 0.025, (T, np.mean(t > 1.96))
    assert abs(np.median(t)/size - 1) < 0.06, (T, np.median(t))
def ar(phi, T, R=4000, home=False):
    e, y = rng.normal(size=(T, R)), np.zeros((T, R))
    y[0] = e[0]/(np.sqrt(1 - phi**2) if phi < 1 and not home else 1)
    for i in range(1, T):
        y[i] = phi*y[i - 1] + e[i]
    return y
near = abs(t_of(ar(0.9, 600), ar(0.9, 600)))
assert abs(np.mean(near > 1.96) - 0.53) < 0.025
for keep, share in [(0.2, 0.06), (0.5, 0.13), (0.8, 0.36)]:
    t = abs(t_of(ar(keep, 200, 8000), ar(keep, 200, 8000)))
    assert abs(np.mean(t > 1.96) - share) < 0.015, (keep, np.mean(t > 1.96))
u, v = rng.normal(size=(2, 400000))
assert round(np.mean(u*v < -np.sqrt(3)), 2) == 0.04
def dickey(y, constant=True):
    d, z = np.diff(y, axis=0), y[:-1]
    if constant:
        d, z = d - d.mean(0), z - z.mean(0)
    s = (z*z).sum(0)
    b = (z*d).sum(0)/s
    r = d - b*z
    return b, b/np.sqrt((r*r).sum(0)/(len(d) - 1 - constant)/s)
y = ar(1.0, 500, 10000)
b, _ = dickey(y, False)
assert abs(np.mean(b < 0) - 0.68) < 0.015 and round(chi2.cdf(1, 1), 2) == 0.68
b, t = dickey(y)
assert abs(np.mean(b < 0) - 0.96) < 0.01
assert abs(np.mean(t < -1.645) - 0.46) < 0.02
assert abs(np.quantile(t, 0.05) + 2.86) < 0.06
def kpss(y, lags=5):
    e, T = y - y.mean(0), len(y)
    v = (e*e).sum(0)/T
    for j in range(1, lags + 1):
        v = v + 2*(1 - j/(lags + 1))*(e[j:]*e[:-j]).sum(0)/T
    return (e.cumsum(0)**2).sum(0)/T**2/v
for phi, first, second in [(1.0, 0.05, 0.92), (0.98, 0.10, 0.84),
                           (0.95, 0.33, 0.66), (0.5, 1.0, 0.085)]:
    y = ar(phi, 200)
    a, b = np.mean(dickey(y)[1] < -2.88), np.mean(kpss(y) > 0.463)
    assert abs(a - first) < 0.03 and abs(b - second) < 0.03, (phi, a, b)
    if phi in (1.0, 0.95):
        long = np.mean(kpss(y, 14) > 0.463)
        assert abs(long - (0.73 if phi == 1 else 0.33)) < 0.03, long
for T, line, found in [(50, -2.92, 0.07), (1000, -2.86, 1.0)]:
    assert abs(np.mean(dickey(ar(0.95, T))[1] < line) - found) < 0.015
assert 13 < np.log(0.5)/np.log(0.95) < 14
# the same fifty years once a year and once a week
for rows, line, found in [(50, -2.92, 0.30), (2600, -2.86, 0.34)]:
    got = np.mean(dickey(ar(0.95**(200/rows), rows, 3000))[1] < line)
    assert abs(got - found) < 0.035, (rows, got)
def sharper(y):
    # the mean, taken out as if a share of 1 − 7/T were kept
    a = 1 - 7/len(y)
    w = np.r_[1, np.full(len(y) - 1, 1 - a)]
    q = np.vstack([y[:1], y[1:] - a*y[:-1]])
    return dickey(y - w @ q/(w @ w), False)[1]
line = np.quantile(sharper(ar(1.0, 200, 10000)), 0.05)
for home, found in [(False, 0.465), (True, 0.707)]:
    got = np.mean(sharper(ar(0.95, 200, 8000, home)) < line)
    assert abs(got - found) < 0.03, (home, got)
```

=== interactive | coint-unit-roots-lab | Two strangers, a thousand times
skills: coint.unit-roots, coint.spurious-regression
minutes: 6
level: core
param: keep | Share of yesterday each series keeps | 0 to 1 by 0.05 | 1
param: n | Length of the record | 25 to 1000 by 25 | 200
param: cure | Add yesterday's values (1 = yes) | 0 to 1 by 1 | 0

A thousand pairs of series with nothing in common. Each pair gives one $t$ statistic. The smooth curve is where they should fall.

Start with two walks and make the record longer. Then let the series forget: at which share of yesterday does the regression become honest? Last, go back to the walks and add yesterday's values.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(0)
keep, n, cure = {{keep}}, int({{n}}), int({{cure}})
pairs = 1000

e = rng.normal(size=(2, n + 1, pairs))
s = np.empty_like(e)
s[:, 0] = e[:, 0]/np.sqrt(1 - keep**2) if keep < 1 else e[:, 0]
for t in range(1, n + 1):
    s[:, t] = keep*s[:, t - 1] + e[:, t]
y, x = s[:, 1:]
y_last, x_last = s[:, :-1]

def rest(v, others):
    # what is left of v once the other columns are taken out
    X = np.stack([np.ones_like(v)] + others, axis=2)
    X = X.transpose(1, 0, 2)
    b = np.linalg.solve(X.transpose(0, 2, 1) @ X,
                        X.transpose(0, 2, 1) @ v.T[:, :, None])
    return v - (X @ b)[:, :, 0].T

others = [y_last, x_last] if cure else []
ry, rx = rest(y, others), rest(x, others)
b = (rx*ry).sum(0)/(rx**2).sum(0)
left = ((ry - b*rx)**2).sum(0)/(n - 2 - len(others))
t_stat = b/np.sqrt(left/(rx**2).sum(0))

wide = max(5, np.quantile(abs(t_stat), 0.98))
grid = np.linspace(-wide, wide, 300)
plt.figure(figsize=(6, 3.7))
plt.hist(t_stat, bins=np.linspace(-wide, wide, 61), density=True,
         color="C1", alpha=0.75)
plt.plot(grid, np.exp(-grid**2/2)/np.sqrt(2*np.pi), color="C3")
plt.xlabel("t statistic of a tie that does not exist")
plt.yticks([])
print(f"above 1.96 in size: {np.mean(abs(t_stat) > 1.96):.0%} of pairs")
print("(5 % would be honest)")
print(f"typical size of t: {np.median(abs(t_stat)):.1f}")
if keep < 1 and not cure:
    factor = np.sqrt((1 + keep**2)/(1 - keep**2))
    print(f"the standard error is {factor:.1f} times too small")
```

The regression is nearly honest while the series forget fast: 6 % at a share of 0.2, 13 % at 0.5, and already 36 % at 0.8. For any share below one the histogram has a final width, and the last line of the output says how much too wide it is. At a share of one there is no final width: every longer record spreads it further. With yesterday's values in the regression the hill falls back into its place, walks or not.

=== code | coint-unit-roots-worked | Four series and two opposite questions
skills: coint.unit-roots
minutes: 12
level: core

American output, unemployment and the bill rate from 1959 to 2009, and the Nile from 1871 to 1970. The Dickey–Fuller test starts from "it is a walk", the KPSS test from "it has a home". So there are four possible answers, and here all four occur. With past changes in its regression, as here, books call the first test *augmented*.

Which of the four series do you expect to come home? Output is asked whether it comes home to a straight trend, the others to a level.

```python
import warnings
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from statsmodels.tsa.stattools import adfuller, kpss
warnings.simplefilter("ignore")

us = sm.datasets.macrodata.load_pandas().data
nile = sm.datasets.nile.load_pandas().data
series = {
    "output": (100*np.log(us["realgdp"].to_numpy()), "ct"),
    "unemployment": (us["unemp"].to_numpy(), "c"),
    "bill rate": (us["tbilrate"].to_numpy(), "c"),
    "Nile": (nile["volume"].to_numpy(), "c")}

def dickey_fuller(y, lags):
    # today's change on a constant, yesterday's level, past changes
    d = np.diff(y)
    X = np.column_stack(
        [y[lags:-1], np.ones(len(d) - lags)]
        + [d[lags - j:len(d) - j] for j in range(1, lags + 1)])
    b = np.linalg.lstsq(X, d[lags:], rcond=None)[0]
    e = d[lags:] - X @ b
    V = np.linalg.inv(X.T @ X)*(e @ e)/(len(e) - X.shape[1])
    return b[0]/np.sqrt(V[0, 0])

print(f"{'':17s}t    walk? p  home? p")
found = {}
for name, (y, trend) in series.items():
    t, p, lags = adfuller(y, maxlag=8, regression=trend)[:3]
    k = kpss(y, regression=trend, nlags="auto")[1]
    found[name] = t
    print(f"{name:12s} {t:7.2f} {p:9.3f} {k:8.3f}")
    print(f"  {'not a walk' if p < 0.05 else 'may be a walk'}, "
          f"{'no home' if k < 0.05 else 'may have a home'}")
by_hand = dickey_fuller(series["bill rate"][0], 7)
print(f"\nbill rate by hand: {by_hand:.2f}")

# where the t statistic of a true walk falls
rng = np.random.default_rng(5)
walk = rng.normal(size=(203, 10000)).cumsum(0)
d, z = np.diff(walk, axis=0), walk[:-1]
d, z = d - d.mean(0), z - z.mean(0)
b = (z*d).sum(0)/(z*z).sum(0)
t = b/np.sqrt(((d - b*z)**2).sum(0)/(len(d) - 2)/(z*z).sum(0))
print(f"5 % of true walks fall below {np.quantile(t, 0.05):.2f}")

grid = np.linspace(-5, 3, 300)
plt.figure(figsize=(6, 3.7))
plt.hist(t, bins=np.linspace(-5, 3, 81), density=True, color="C1",
         alpha=0.6)
plt.plot(grid, np.exp(-grid**2/2)/np.sqrt(2*np.pi), color="C3")
for name in ("unemployment", "bill rate", "Nile"):
    plt.axvline(found[name], color="C2")
    plt.text(found[name], 0.73, name + " ", color="C2", rotation=90,
             ha="right", va="top", fontsize=9)
plt.ylim(0, 0.74)
plt.xlabel("t statistic when the series is a walk")
plt.yticks([])
```

Output may be a walk, even around a trend. Unemployment comes home, but ask how firmly. Here the test may add up to eight past changes, and it takes one. Leave the limit to the routine, and it takes nine and reports $p = 0.11$.

For the bill rate neither test objects, the second one by a hair. So fifty years cannot say. It cannot be a walk for ever, since rates do not go to minus infinity. But for a horizon of a few years a walk may describe it well.

And the Nile fails both. It is not a walk, and it has no single home either. When both tests reject, look for something neither of them allows. Here it is one sudden fall, the subject of [module 6](/lab/cointegration-vecm-state-space/#coint-trends-break).

```python check
assert np.isclose(dickey_fuller(series["bill rate"][0], 7),
                  found["bill rate"])
p = {k: adfuller(y, maxlag=8, regression=r)[1] < 0.05
     for k, (y, r) in series.items()}
q = {k: kpss(y, regression=r, nlags="auto")[1] < 0.05
     for k, (y, r) in series.items()}
answers = {k: (bool(p[k]), bool(q[k])) for k in series}
again = adfuller(series["unemployment"][0])
assert round(again[1], 2) == 0.11 and again[2] == 9
assert adfuller(series["unemployment"][0], maxlag=8)[2] == 1
assert answers == {"output": (False, True), "unemployment": (True, False),
                   "bill rate": (False, False), "Nile": (True, True)}
```

=== codechallenge | coint-unit-roots-challenge | What fifty years can say
skills: coint.unit-roots
minutes: 13
level: core

Neither test could place the bill rate. So turn the question round: which shares of yesterday give a $t$ statistic like the one that came out?

`dickey_fuller` takes one record a row. It holds seven past changes in the regression, as the test of the last lesson did. So the worlds you build are tested exactly as the data were.

Complete `middle(share)`. It builds five hundred records of the same length that start at zero and keep this share. It returns the 5 % and the 95 % point of their $t$ statistics. Then put into `allowed` every share whose middle 90 % holds `seen`.

```python starter
import numpy as np
import statsmodels.api as sm

data = sm.datasets.macrodata.load_pandas().data
bills = data["tbilrate"].to_numpy()
rng = np.random.default_rng(12)
steps = rng.normal(size=(500, len(bills)))
shares = np.arange(86, 101)/100

def dickey_fuller(Y, past=7):
    # one record a row: the t statistic of the last level, with a
    # constant and the past changes in the regression
    change = np.diff(Y)
    n = change.shape[1] - past
    Z = [np.ones((len(Y), n))]
    Z += [change[:, past - j:-j] for j in range(1, past + 1)]
    Z = np.stack(Z, axis=1)
    cross = Z @ Z.transpose(0, 2, 1)
    def rest(v):
        b = np.linalg.solve(cross, Z @ v[:, :, None])
        return v - (b.transpose(0, 2, 1) @ Z)[:, 0]
    now, last = rest(change[:, past:]), rest(Y[:, past:-1])
    slope = (last*now).sum(1)/(last**2).sum(1)
    left = now - slope[:, None]*last
    s2 = (left**2).sum(1)/(n - past - 2)
    return slope/np.sqrt(s2/(last**2).sum(1))

seen = dickey_fuller(bills[None])[0]

def middle(share):
    Y = np.zeros_like(steps)
    for t in range(1, len(bills)):
        Y[:, t] = ...
    return ...

allowed = []
for share in shares:
    low, high = middle(share)
    if ...:
        allowed.append(share)
```

```python tests
def points(share):
    Y = np.zeros_like(steps)
    for t in range(1, len(bills)):
        Y[:, t] = share*Y[:, t - 1] + steps[:, t]
    return np.quantile(dickey_fuller(Y), [0.05, 0.95])
limits = {s: points(s) for s in (0.89, 0.9, 1.0)}
for share in (0.9, 1.0):
    assert np.allclose(middle(share), limits[share]), (
        "each step: the share of the last value, plus steps[:, t]; "
        "then the 5 % and the 95 % point of the t statistics")
right = [limits[s][0] <= seen <= limits[s][1] for s in limits]
assert [s in allowed for s in limits] == right, (
    "a share stays when low <= seen <= high")
assert np.allclose(np.diff(allowed), 0.01), "ask every share in between"
print(f"The t statistic was {seen:.2f}. The bill rate may keep "
      f"{min(allowed):.0%} to {max(allowed):.0%} of itself a quarter.")
months = 3*np.log(0.5)/np.log(min(allowed))
print(f"So half of a surprise is gone after {months:.0f} months, or never.")
```

```python solution
import numpy as np
import statsmodels.api as sm

data = sm.datasets.macrodata.load_pandas().data
bills = data["tbilrate"].to_numpy()
rng = np.random.default_rng(12)
steps = rng.normal(size=(500, len(bills)))
shares = np.arange(86, 101)/100

def dickey_fuller(Y, past=7):
    # one record a row: the t statistic of the last level, with a
    # constant and the past changes in the regression
    change = np.diff(Y)
    n = change.shape[1] - past
    Z = [np.ones((len(Y), n))]
    Z += [change[:, past - j:-j] for j in range(1, past + 1)]
    Z = np.stack(Z, axis=1)
    cross = Z @ Z.transpose(0, 2, 1)
    def rest(v):
        b = np.linalg.solve(cross, Z @ v[:, :, None])
        return v - (b.transpose(0, 2, 1) @ Z)[:, 0]
    now, last = rest(change[:, past:]), rest(Y[:, past:-1])
    slope = (last*now).sum(1)/(last**2).sum(1)
    left = now - slope[:, None]*last
    s2 = (left**2).sum(1)/(n - past - 2)
    return slope/np.sqrt(s2/(last**2).sum(1))

seen = dickey_fuller(bills[None])[0]

def middle(share):
    Y = np.zeros_like(steps)
    for t in range(1, len(bills)):
        Y[:, t] = share*Y[:, t - 1] + steps[:, t]
    return np.quantile(dickey_fuller(Y), [0.05, 0.95])

allowed = []
for share in shares:
    low, high = middle(share)
    if low <= seen <= high:
        allowed.append(share)
```

hint: Each record keeps `share*Y[:, t - 1]` and adds `steps[:, t]`.
hint: `np.quantile(dickey_fuller(Y), [0.05, 0.95])` gives both points at once.
hint: A share stays in when `low <= seen <= high`.
success: The test had no answer. The same number, read backwards, has one: half of a surprise is gone after twenty months, or never. (Other starts than zero move the lower end by one point.)

=== case | coint-unit-roots-case | Followers and sales
skills: coint.spurious-regression
minutes: 8
level: core

A shop has 96 months of sales and of followers, both in logarithms. The agency that runs its account writes: "Every per cent of followers brings 0.67 per cent of sales, with a t statistic of 26.8." You ask for the full table, and for the same regression in monthly changes.

| | Levels | Monthly changes |
|---|---|---|
| Effect of followers on sales | 0.67 | −0.01 |
| $t$ statistic | 26.8 | −0.1 |
| $R^2$ | 0.88 | 0.00 |
| Durbin–Watson | 0.15 | 1.93 |

step: The Durbin–Watson statistic is 2 when residuals forget each other, and 0 when each repeats the last. What does 0.15 say about the first column?
- [ ] That followers are the wrong regressor, and another would raise it. :: It may be so. But the number is about the residuals' memory, whoever the regressor is.
- [ ] That the fit is very good, since the residuals hardly move. :: They move slowly, not little. A residual that wanders is what a missing tie leaves behind.
- [ ] That the standard error is a little too small, and 26.8 becomes perhaps 20. :: With a residual this close to a walk, no fixed correction exists. The t statistic grows with every month you add.
- [x] That the residual is nearly a walk, so its t statistic means nothing. :: Each month's error is almost the last month's. The formula counts 96 pieces of evidence where there are a few.
explain: A high $R^2$ with a Durbin–Watson statistic near zero is the signature of two series that wander, each on its own.

step: What does the second column add?
- [x] When followers jump in a month, sales do not, in that month. :: Changes forget each other, 1.93, so this t statistic can be read as usual.
- [ ] It proves that followers never matter for sales. :: It speaks about the same month. A slow tie between the levels could exist beside it.
- [ ] Nothing: taking changes throws the information away. :: It throws away the common drift, which is what made the first column look good.
- [ ] That the first column was right, since changes are always noisy. :: Noise would widen the interval around 0.67. Here the estimate itself is gone.
explain: A tie that is real in the levels usually leaves a trace in the changes. Here there is none.

step: The agency says: "Then a longer record will settle it. We have ten more years of monthly data." What do you answer?
- [ ] Good. A standard error falls as the record grows, and so does doubt. :: For two walks it falls while the slope does not. So t grows, tie or no tie.
- [ ] No, because old data are never comparable. :: They may be a problem, but not the one that this table shows.
- [x] Not by itself, since t between two walks keeps growing. :: What helps is a test of whether the residual comes home, or a change that nobody could foresee.
explain: More of the same evidence is no help when the method misreads evidence. Both series in this table were made by dice, each on its own. The next module gives the test that asks the right question of the residual.

```python check
import numpy as np
rng = np.random.default_rng(13)
x = 4 + np.cumsum(rng.normal(0.02, 0.06, 96))
y = 11 + np.cumsum(rng.normal(0.012, 0.05, 96))
def table(y, x):
    X = np.column_stack([np.ones(len(y)), x])
    b = np.linalg.lstsq(X, y, rcond=None)[0]
    e = y - X @ b
    s = np.sqrt(e @ e/(len(y) - 2)*np.linalg.inv(X.T @ X)[1, 1])
    r2 = 1 - e @ e/((y - y.mean()) @ (y - y.mean()))
    return b[1], b[1]/s, r2, (np.diff(e)**2).sum()/(e @ e)
assert np.allclose(table(y, x), (0.67, 26.8, 0.88, 0.15), atol=0.06)
got = table(np.diff(y), np.diff(x))
assert np.allclose(got, (-0.01, -0.1, 0.0, 1.93), atol=0.06), got
```

=== match | coint-unit-roots-match | What stands behind the printout
skills: coint.spurious-regression, coint.unit-roots
minutes: 6
level: core

Match each printout to its most likely story.

Levels: t = 14, R² = 0.71, Durbin–Watson 0.08 => Two series that wander, and a residual that wanders with them
Levels: t = 14, R² = 0.71, Durbin–Watson 1.96 => A tie whose errors forget each other, so t can be read as usual
Both tests are content: "may be a walk" and "may have a home" => The record is too short to tell
Both tests object: "not a walk" and "no home" => One level is not enough: look for a break or a trend
Dickey–Fuller objects, KPSS does not => A series that returns to one level
t = 9 in levels, 0.2 once yesterday's values are added => The tie was made of memory
