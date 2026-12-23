---
course: coint
module: engle-granger
title: 2 · Cointegration: a gap that comes home
summary: Two series that wander together, the test for the tie between them, and how sure its slope is.
---

=== read | coint-engle-granger-guide | A leash between two walks
skills: coint.engle-granger
minutes: 11
level: core
figure: coint/tied

Put Ada and Ben on a leash. In the picture she leads and he follows. Each of them still walks by the toss of a coin, so neither has a home. But when they are far apart, he gives way. The distance between them has a home.

The German bond rate and German inflation are such a pair. From 1972 to 1998 the rate wandered between 3.8 and 11.3 per cent, and inflation wandered too.

The two tests of [module 1](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide) say this about them:

| 107 quarters | Dickey–Fuller: p | KPSS: p | Reading |
|---|---|---|---|
| Bond rate | 0.33 | 0.01 or less | may be a walk |
| Inflation, season taken out | 0.23 | 0.01 or less | may be a walk |
| Rate minus inflation | 0.005 | 0.10 or more | comes home |

Two wanderers, and a difference that returns to about 4 per cent. It is what a lender earned after inflation. **Whatever stays in inflation stays in the bond rate as well**, so it drops out of the difference.

::: aside The middle row needs care
German inflation is noisy from quarter to quarter, and with no past changes in the first test the noise hides the walk: $t$ is −8.8. Put any number of past changes from three to seven into all three rows, and they read as printed. The second test reads the same at every number.
:::

::: statement Cointegration
Let $x_t$ and $y_t$ each have a unit root. They are **cointegrated** if for some $\beta$ the gap

$$ {#eq:gap}
z_t = y_t - \beta x_t
$$

has none. Then one walk $\tau_t$ stands behind both: $x_t = \tau_t + u_t$ and $y_t = \beta\tau_t + v_t$, where $u_t$ and $v_t$ pass.
:::

To see the second half, split $x_t$ into a walk and a part that passes, as [module 6](/lab/cointegration-vecm-state-space/#coint-trends-stays) does. Put that into $y_t = \beta x_t + z_t$, and $v_t = \beta u_t + z_t$. Engle and Granger gave the idea this form in 1987 [@engle1987]. The leash is Murray's, who told it of a drunk and her dog [@murray1994].

## The forbidden regression, allowed once

Here theory names the slope: a point more of inflation asks for a point more of interest. This is the Fisher effect. Mishkin found it in the long run of American data, though not in the short [@mishkin1992]. So the gap can be computed and tested like any series.

Where theory is silent, regress one level on the other. Module 1 forbade that, and its $t$ statistic still means nothing. But you only want what is left over. The second step asks this residual whether it comes home.

Now the line of the test moves. Least squares looks for the slope that makes the residual calm, and it finds one for strangers too. For two walks that never met, the residual falls below the ordinary line of −2.86 in 15 samples of 100. The test of a residual needs its own line, here −3.37 [@phillips1990]. Each further series on the right moves it again. With four strangers there, the ordinary line finds a tie in two samples of three.

## A slope that learns fast

::: statement Twice the data, half the error
Let $x_t$ be a random walk with independent steps $\varepsilon_t$, and let $y_t = \alpha + \beta x_t + z_t$. The gap may move with the steps of $x$ up to $m$ periods away:

$$
z_t = \sum_{j=-m}^{m} \pi_j\,\varepsilon_{t+j} + w_t .
$$

The rest $w_t$ is independent of the walk. It is stationary with mean zero, and its autocovariances $\gamma_j$ have a finite $\sum_j\abs{\gamma_j}$. Then the error of least squares, $\hat\beta - \beta$, is of order $1/T$, where an ordinary regression has $1/\sqrt T$.
:::

::: proof The walk drowns the gap
With $\tilde x_t = x_t - \bar x$,

$$
\hat\beta - \beta = \frac{\sum_t \tilde x_t z_t}{\sum_t \tilde x_t^2}.
$$

The walk strays about $\sqrt T$ from its mean. So the denominator adds up $T$ terms of size $T$, which makes $T^2$. It remains to show that the numerator is of order $T$.

**The rest, $w$.** Given the walk, $\sum\tilde x_t w_t$ has mean zero and variance $\sum_{s,t}\tilde x_s\tilde x_t\gamma_{s-t}$. Since $\abs{\tilde x_s\tilde x_t} \le (\tilde x_s^2 + \tilde x_t^2)/2$, this is at most $\sum_j\abs{\gamma_j}\sum_t\tilde x_t^2$, of order $T^2$. So the sum itself is of order $T$.

**The steps.** Square one step, as in module 1: $\sum x_t\varepsilon_t = (x_T^2 + \sum\varepsilon_t^2)/2$, if the walk starts at zero. That is of order $T$. Shift the step by $j$ periods. The sum then changes by $T$ products of steps at most $m$ apart, and by a few terms at the ends. That is of order $T$ too. Taking out the mean costs $\bar x\sum\varepsilon_{t+j}$, which is $\sqrt T$ times $\sqrt T$.
:::

Stock showed this in 1987 [@stock1987]. In an ordinary regression half the error costs four times the data, and a regressor that moves with the error ruins the answer for good. Here both troubles fade.

::: pitfall Fast is not near
Forget for a moment that theory names the slope, and estimate it from the 107 quarters.

| On the left | Slope of the tie | p of the residual test |
|---|---|---|
| Bond rate | 0.27 | 0.22 |
| Inflation, turned round | 1.31 | 0.03 |

Both regressions look for the same number, and both learn fast. But German inflation jumps from quarter to quarter, and 27 years are too short to drown that noise.

Nor does the printed interval warn you. If the gap keeps 80 % of yesterday, a 95 % interval holds the truth in half of all samples, with 200 quarters as with 800.
:::

::: practice A tie you can defend
- Write down the slope that theory asks for before you estimate one. Test that gap with the ordinary line.
- Run the regression both ways round. Two slopes far apart mean that the record is short.
- Then add the changes of $x$ before and after each quarter, as Stock and Watson do [@stock1993]: *dynamic* least squares. They take the steps out of the gap, and what is left has nothing to do with the walk. Use an error that allows for memory. In simulated ties whose gap moves with $x$, the share of intervals that hold the truth rises from 29 % to 90 %. Phillips and Hansen correct the slope in another way, *fully modified* least squares [@phillipshansen1990].
- "No tie found" is weak evidence. A gap that closes a tenth each quarter is missed in three of ten fifty-year records.
- All of this rests on a root of exactly one. Müller and Watson call such inference fragile, and give a test that leans on it less [@muller2013].
:::

```python check
import warnings
import numpy as np
import statsmodels.api as sm
from statsmodels.tsa.stattools import adfuller, coint, kpss
from statsmodels.tsa.adfvalues import mackinnoncrit
warnings.simplefilter("ignore")
de = sm.datasets.interest_inflation.load_pandas().data
rate, prices = 100*de["R"].to_numpy(), 400*de["Dp"].to_numpy()
q = de["quarter"].to_numpy()
prices = prices + prices.mean() - np.array([prices[q == i].mean() for i in q])
assert len(rate) == 107 and rate.min().round(1) == 3.8 and rate.max().round(1) == 11.3
for v, a, b in [(rate, 0.33, 0.01), (prices, 0.23, 0.01), (rate - prices, 0.005, 0.10)]:
    assert abs(adfuller(v)[1] - a) < 0.006 and abs(kpss(v, nlags="auto")[1] - b) < 0.001
assert abs((rate - prices).mean() - 4.1) < 0.05
assert abs(adfuller(prices, maxlag=0, autolag=None)[0] + 8.8) < 0.05
for past in range(3, 8):
    p = [adfuller(v, maxlag=past, autolag=None)[1] for v in (rate, prices, rate - prices)]
    assert p[0] > 0.2 and p[1] > 0.14 and p[2] < 0.022, (past, p)
for past in range(13):
    p = [kpss(v, nlags=past)[1] for v in (rate, prices, rate - prices)]
    assert p[0] < 0.05 and p[1] < 0.05 and p[2] >= 0.1, (past, p)
assert abs(np.polyfit(prices, rate, 1)[0] - 0.27) < 0.005
assert abs(1/np.polyfit(rate, prices, 1)[0] - 1.31) < 0.005
assert abs(coint(rate, prices)[1] - 0.22) < 0.005
assert abs(coint(prices, rate)[1] - 0.03) < 0.005
assert abs(mackinnoncrit(2, "c", nobs=200)[1] + 3.37) < 0.006
rng = np.random.default_rng(8)
def t_of(gap):
    d, z = np.diff(gap, axis=0), gap[:-1]
    b = (z*d).sum(0)/(z*z).sum(0)
    r = d - b*z
    return b/np.sqrt((r*r).sum(0)/(len(d) - 1)/(z*z).sum(0))
def strangers(k, n=200, R=3000):
    Z = rng.normal(size=(R, n, k + 1)).cumsum(1)
    Z = Z - Z.mean(1, keepdims=True)
    y, X = Z[:, :, :1], Z[:, :, 1:]
    b = np.linalg.solve(X.transpose(0, 2, 1) @ X, X.transpose(0, 2, 1) @ y)
    return t_of((y - X @ b)[:, :, 0].T)
assert abs(np.mean(strangers(1, R=8000) < -2.86) - 0.151) < 0.012
assert abs(np.mean(strangers(4) < -2.86) - 0.67) < 0.03
def world(T, cor, keep=0.8, R=1500):
    ex = rng.normal(size=(T + 50, R))
    ez = cor*ex + np.sqrt(1 - cor**2)*rng.normal(size=(T + 50, R))
    z = np.zeros_like(ex)
    for i in range(1, T + 50):
        z[i] = keep*z[i - 1] + ez[i]
    x = ex.cumsum(0)[50:]
    return x + z[50:], x
def plain(T, cor):
    y, x = world(T, cor)
    y, x = y - y.mean(0), x - x.mean(0)
    s = (x*x).sum(0)
    b = (x*y).sum(0)/s
    e = y - b*x
    return b - 1, np.sqrt((e*e).sum(0)/(T - 2)/s)
(a, sa), (b, sb) = plain(200, 0), plain(800, 0)
assert abs(np.mean(abs(a) < 1.96*sa) - 0.50) < 0.04
assert abs(np.mean(abs(b) < 1.96*sb) - 0.49) < 0.04
assert 3.2 < np.median(abs(a))/np.median(abs(b)) < 4.8
c, sc = plain(200, 0.7)
assert abs(np.mean(abs(c) < 1.96*sc) - 0.29) < 0.04
y, x = world(200, 0.7, R=500)
held = 0
for i in range(500):
    d, t = np.diff(x[:, i]), np.arange(5, 196)
    X = np.column_stack([np.ones(191), x[t, i]] + [d[t - 1 + j] for j in range(-4, 5)])
    Q = np.linalg.inv(X.T @ X)
    b = Q @ X.T @ y[t, i]
    e = y[t, i] - X @ b
    r = (e[1:] @ e[:-1])/(e[:-1] @ e[:-1])
    u = e[1:] - r*e[:-1]
    held += abs(b[1] - 1) < 1.96*np.sqrt((u @ u)/178/(1 - r)**2*Q[1, 1])
assert abs(held/500 - 0.90) < 0.04, held/500
ex, ez = rng.normal(size=(2, 200, 4000))
x, z = ex.cumsum(0), np.zeros((200, 4000))
z[0] = ez[0]/np.sqrt(1 - 0.81)
for i in range(1, 200):
    z[i] = 0.9*z[i - 1] + ez[i]
y, x = x + z, x
y, x = y - y.mean(0), x - x.mean(0)
t = t_of(y - (x*y).sum(0)/(x*x).sum(0)*x)
assert abs(np.mean(t > -3.37) - 0.31) < 0.03, np.mean(t > -3.37)
```

=== interactive | coint-engle-granger-lab | How long until a tie is seen?
skills: coint.engle-granger
minutes: 7
level: core
param: close | Share of the gap closed each quarter | 0 to 0.5 by 0.05 | 0
param: n | Quarters in the record | 40 to 400 by 40 | 200
param: extra | Strangers added to the regression | 0 to 3 by 1 | 0

Two thousand simulated worlds. In each of them one series follows a walk and closes a share of the gap every quarter. The histogram shows the $t$ statistic of what the regression leaves over.

At a share of zero nothing ties the two. Which line keeps its promise of 5 %? Add strangers one at a time and watch both lines. Then take the strangers out and let a tenth of the gap close each quarter. How long must the record be before nine worlds in ten see the tie?

```python
import numpy as np
import matplotlib.pyplot as plt
from statsmodels.tsa.adfvalues import mackinnoncrit

rng = np.random.default_rng(2)
close, n, extra = {{close}}, int({{n}}), int({{extra}})
worlds = 2000

# the walk, strangers beside it, and a gap that closes
X = rng.normal(size=(worlds, n, 1 + extra)).cumsum(axis=1)
z = rng.normal(size=(worlds, n))
if close > 0:
    z[:, 0] /= np.sqrt(1 - (1 - close)**2)
for t in range(1, n):
    z[:, t] += (1 - close)*z[:, t - 1]
y = X[:, :, 0] + z

# step one: regress the levels and keep what is left over
X = X - X.mean(axis=1, keepdims=True)
y = y - y.mean(axis=1, keepdims=True)
Xt = X.transpose(0, 2, 1)
b = np.linalg.solve(Xt @ X, Xt @ y[:, :, None])
gap = y - (X @ b)[:, :, 0]

# step two: does the gap come home?
change, last = np.diff(gap), gap[:, :-1]
pull = (last*change).sum(1)/(last**2).sum(1)
left = change - pull[:, None]*last
se = np.sqrt((left**2).sum(1)/(n - 2)/(last**2).sum(1))
t_stat = pull/se

own = mackinnoncrit(N=2 + extra, regression="c", nobs=n)[1]
plt.figure(figsize=(6, 3.7))
plt.hist(t_stat, bins=60, color="C1", alpha=0.75)
plt.axvline(-2.86, color="C2", label="ordinary line")
plt.axvline(own, color="C3", ls="--", label="the test's own line")
plt.legend()
plt.yticks([])
plt.xlabel("t statistic of the gap")
print("worlds past")
print(f"  the ordinary line, −2.86  {np.mean(t_stat < -2.86):.0%}")
print(f"  the test's own, −{abs(own):.2f}     {np.mean(t_stat < own):.0%}")
if close == 0:
    print("there is no tie here: 5 % would be honest")
else:
    half = np.log(0.5)/np.log(1 - close)
    print(f"half of a gap is closed after {half:.1f} quarters")
```

Without a tie, only the test's own line keeps its promise. One world in seven passes the ordinary line, and two in three do so once three strangers are added.

A gap that closes a tenth each quarter is half gone after seven quarters, which is quick for an economy. Yet after 240 quarters 85 % of the worlds see the tie, and after 280 quarters 94 %. Nine in ten take some 65 years.

```python check
def seen(n, R=4000):
    ex, ez = np.random.default_rng(4).normal(size=(2, n, R))
    x, z = ex.cumsum(0), np.zeros((n, R))
    z[0] = ez[0]/np.sqrt(1 - 0.81)
    for i in range(1, n):
        z[i] = 0.9*z[i - 1] + ez[i]
    y = x + z
    y, x = y - y.mean(0), x - x.mean(0)
    g = y - (x*y).sum(0)/(x*x).sum(0)*x
    d, g = np.diff(g, axis=0), g[:-1]
    b = (g*d).sum(0)/(g*g).sum(0)
    r = d - b*g
    t = b/np.sqrt((r*r).sum(0)/(n - 2)/(g*g).sum(0))
    return np.mean(t < mackinnoncrit(2, "c", nobs=n)[1])
assert abs(seen(240) - 0.85) < 0.02 and abs(seen(280) - 0.94) < 0.015
assert abs(seen(260) - 0.90) < 0.015
assert round(np.log(0.5)/np.log(0.9)) == 7
```

=== code | coint-engle-granger-worked | One tie, two slopes
skills: coint.engle-granger
minutes: 12
level: core

The German bond rate and inflation, 1972 to 1998. Theory says that a point of inflation asks for a point of interest. The code forgets this and estimates the slope twice, once with each series on the left.

Then it adds the changes of the series on the right: one quarter before and after, two quarters, and so on up to eight. Where do you expect the two answers to go?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from statsmodels.tsa.stattools import adfuller, coint

de = sm.datasets.interest_inflation.load_pandas().data
rate = 100*de["R"].to_numpy()
inflation = 400*de["Dp"].to_numpy()
# every quarter of the year has its own average: take it out
quarter = de["quarter"].to_numpy()
usual = np.array([inflation[quarter == q].mean() for q in quarter])
inflation = inflation - usual + inflation.mean()

def slope(y, x, m):
    # y on x and, for m > 0, on the changes of x from m quarters
    # before to m quarters after
    change = np.diff(x)
    t = np.arange(m + 1, len(x) - m) if m else np.arange(len(x))
    X = [np.ones(len(t)), x[t]]
    if m:
        X += [change[t - 1 + j] for j in range(-m, m + 1)]
    return np.linalg.lstsq(np.column_stack(X), y[t], rcond=None)[0][1]

print("does the gap come home?")
for name, p in [("slope 1, from theory", adfuller(rate - inflation)[1]),
                ("bond rate on inflation", coint(rate, inflation)[1]),
                ("inflation on bond rate", coint(inflation, rate)[1])]:
    print(f"  {name:24s} p {p:.3f}")

sides = np.arange(9)
one = [slope(rate, inflation, m) for m in sides]
other = [1/slope(inflation, rate, m) for m in sides]
print("\nchanges      rate on    inflation on")
print("each side    the left   the left")
for m in (0, 1, 2, 4, 6, 8):
    print(f"{m:5d} {one[m]:12.2f} {other[m]:12.2f}")

plt.figure(figsize=(6, 3.7))
plt.axhline(1, color="C3", ls="--")
plt.plot(sides, one, color="C1", marker="o")
plt.plot(sides, other, color="C2", marker="o")
plt.text(0.2, 0.24, "bond rate on the left", color="C1", va="top")
plt.text(0.2, 1.36, "inflation on the left", color="C2")
plt.text(8, 1.03, "theory", color="C3", ha="right")
plt.ylim(0, 1.6)
plt.xticks(range(0, 9, 2))
plt.xlabel("quarters of changes added on each side")
plt.ylabel("slope of the tie")
```

Least squares alone says 0.27 from one side and 1.31 from the other. The noise of inflation sits in the gap and on the right-hand side at once. The changes soak it up, and with six quarters on each side the answers are 0.91 and 0.99. With eight they are 0.86 and 0.90, so do not quote only the row that theory likes best. What holds in every row is that the two draw together.

It is not free: with eight on each side, 17 of the 107 quarters are used up. [Module 3](/lab/cointegration-vecm-state-space/#coint-johansen-guide) has another way, which puts neither series on the left. On these data it finds a slope of 1.00 and prints a standard error of 0.16.

Do not lean on the second number. The formula for the error is made for long records. In simulated worlds as short as this one, such a 95 % interval holds the truth in 82 %.

```python check
assert abs(one[0] - 0.27) < 0.005 and abs(other[0] - 1.31) < 0.005
assert abs(one[6] - 0.91) < 0.005 and abs(other[6] - 0.99) < 0.006
assert 107 - len(np.arange(9, 107 - 8)) == 17
from statsmodels.tsa.vector_ar.vecm import VECM
f = VECM(np.column_stack([rate, 400*de["Dp"].to_numpy()]), k_ar_diff=3,
         coint_rank=1, deterministic="ci", seasons=4).fit()
assert abs(f.beta[1, 0] + 1.00) < 0.006 and abs(f.stderr_beta[1, 0] - 0.16) < 0.005
# worlds as short as this record, in which the slope is 1
pair, turn = np.column_stack([rate, 400*de["Dp"].to_numpy()]), lambda A: A.transpose(0, 2, 1)
n, R = len(pair) - 4, 2000
S = np.eye(4)[quarter[4:].astype(int) - 1][:, :3] - 0.25
def split(Y):
    d = np.diff(Y, axis=1)
    Z = [d[:, 3 - j:n + 3 - j] for j in (1, 2, 3)] + [np.tile(S, (len(Y), 1, 1))]
    return d[:, 3:], np.concatenate(Z, 2), np.concatenate([Y[:, 3:-1], np.ones((len(Y), n, 1))], 2)
def tie(Y):
    now, Z, level = split(Y)
    rest = lambda A: A - Z @ np.linalg.solve(turn(Z) @ Z, turn(Z) @ A)
    now, level = rest(now), rest(level)
    a, b, c = turn(now) @ now, turn(now) @ level, turn(level) @ level
    w, V = np.linalg.eig(np.linalg.solve(c, turn(b) @ np.linalg.solve(a, b)))
    v = V.real[np.arange(len(Y)), :, w.real.argmax(1)]
    v = (v/v[:, :1])[:, :, None]
    load = b @ v/(turn(v) @ c @ v)
    E = now - level @ v @ turn(load)
    h = turn(load) @ np.linalg.solve(turn(E) @ E/n, load)
    return -v[:, 1, 0], np.sqrt(np.linalg.inv(c[:, 1:, 1:])[:, 0, 0]/h[:, 0, 0])
assert np.allclose(np.ravel(tie(pair[None])), (1.00, 0.16), atol=0.005)
now, Z, level = (A[0] for A in split(pair[None]))
X = np.column_stack([level @ [1, -1, 0], np.ones(n), Z])
B = np.linalg.lstsq(X, now, rcond=None)[0]
shock = now - X @ B
B[1] = B[0]*(B[0] @ B[1])/(B[0] @ B[0])
W = np.tile(pair, (R, 1, 1))
pick = np.random.default_rng(5).integers(0, n, size=(R, n))
for t in range(n):
    x = [W[:, t + 3, 0] - W[:, t + 3, 1], np.ones(R)]
    x += [W[:, t + 4 - j] - W[:, t + 3 - j] for j in (1, 2, 3)] + [np.tile(S[t], (R, 1))]
    W[:, t + 4] = W[:, t + 3] + np.column_stack(x) @ B + shock[pick[:, t]]
found, error = tie(W)
assert abs(np.mean(abs(found - 1) < 1.96*error) - 0.82) < 0.03
```

=== codechallenge | coint-engle-granger-challenge | Forty shares and a long list of ties
skills: coint.engle-granger
minutes: 13
level: core

A desk looks for shares that move together. It has 40 prices over 500 days, so 780 pairs. For each pair it regresses one price on the other and compares the $t$ statistic of the gap with −2.86. The list comes back long.

These 40 prices are independent random walks. Write `tie_t(y, x)`, which does both steps for every column. Count the pairs beyond the ordinary line in `ordinary`, and beyond the test's own line of −3.35 in `own`. Then follow the pairs of `own` through 500 fresh days: how many pass `again`?

```python starter
import numpy as np

rng = np.random.default_rng(13)
prices = rng.normal(size=(500, 40)).cumsum(axis=0)
fresh = rng.normal(size=(500, 40)).cumsum(axis=0)
i, j = np.triu_indices(40, 1)

def tie_t(y, x):
    y, x = y - y.mean(0), x - x.mean(0)
    # step one: the slope of each pair, and the gap it leaves
    slope = ...
    gap = y - slope*x
    # step two: the change of the gap on its last value, no constant
    change, last = np.diff(gap, axis=0), gap[:-1]
    pull = ...
    left = change - pull*last
    se = np.sqrt((left**2).sum(0)/(len(change) - 1)/(last**2).sum(0))
    return pull/se

t = tie_t(prices[:, i], prices[:, j])
ordinary = ...
own = ...
passed = t < -3.35
again = ...
```

```python tests
from statsmodels.tsa.stattools import coint
check = coint(prices[:, 0], prices[:, 1], maxlag=0, autolag=None)[0]
assert np.isclose(t[0], check), "both steps, for the first pair"
assert ordinary == np.sum(t < -2.86), "count the pairs below −2.86"
assert own == np.sum(t < -3.35), "count the pairs below −3.35"
later = tie_t(fresh[:, i], fresh[:, j])
assert again == np.sum(passed & (later < -3.35)), "both times below −3.35"
print(f"{ordinary} of 780 pairs pass the ordinary line, {own} pass the "
      "test's own.")
print(f"Dice alone promise 39 at an honest 5 %. On fresh days {again} of "
      f"the {own} pass again.")
```

```python solution
import numpy as np

rng = np.random.default_rng(13)
prices = rng.normal(size=(500, 40)).cumsum(axis=0)
fresh = rng.normal(size=(500, 40)).cumsum(axis=0)
i, j = np.triu_indices(40, 1)

def tie_t(y, x):
    y, x = y - y.mean(0), x - x.mean(0)
    slope = (x*y).sum(0)/(x**2).sum(0)
    gap = y - slope*x
    change, last = np.diff(gap, axis=0), gap[:-1]
    pull = (last*change).sum(0)/(last**2).sum(0)
    left = change - pull*last
    se = np.sqrt((left**2).sum(0)/(len(change) - 1)/(last**2).sum(0))
    return pull/se

t = tie_t(prices[:, i], prices[:, j])
ordinary = np.sum(t < -2.86)
own = np.sum(t < -3.35)
passed = t < -3.35
later = tie_t(fresh[:, i], fresh[:, j])
again = np.sum(passed & (later < -3.35))
```

hint: `slope` is `(x*y).sum(0)/(x**2).sum(0)`, one number for each pair.
hint: `pull = (last*change).sum(0)/(last**2).sum(0)`, and `np.sum(t < -2.86)` counts the pairs.
hint: Run `tie_t(fresh[:, i], fresh[:, j])`, then count the pairs that are below −3.35 both times.
success: The right line turns 116 false ties into 41, and only fresh days show that those are dice as well.

=== case | coint-engle-granger-case | A tie that wore out
skills: coint.engle-granger, coint.spurious-regression
minutes: 9
level: core

Is American consumption tied to what households may spend, or to what the country produces? The residual test was run four times, each time on the record from 1959 to the end of the year shown. All series are logarithms, and an information criterion chose the lags.

| Record ends in | 1975 | 1987 | 1995 | 2009 |
|---|---|---|---|---|
| Consumption and income: p | 0.004 | 0.026 | 0.46 | 0.26 |
| Slope | 0.945 | 0.973 | 1.000 | 1.032 |
| Consumption and output: p | 0.51 | 0.077 | 0.028 | 0.029 |
| Slope | 1.062 | 1.074 | 1.068 | 1.075 |

Households left 12.6 % of their income unspent from 1980 to 1986, and 5.5 % from 2005 to 2007.

step: Engle and Granger reported in 1987 that consumption and income are tied, and up to 1987 this file agrees. What happened afterwards?
- [ ] The longer record is noisier, so the test sees less than before. :: More quarters make a real tie clearer. Look at the second pair.
- [ ] The result of 1987 was a mistake in the calculation. :: It is right for its record. It says nothing about years that had not come yet.
- [x] The gap stopped coming home: households left less unspent. :: The gap between income and consumption is what is not spent. For twenty years it moved one way.
- [ ] Nothing: 0.26 is still a small p-value. :: Between two strangers a p-value of 0.26 or less comes up in 26 samples of 100.
explain: A tie holds as long as something holds it. Here it was the habit of leaving a tenth of income or a little more unspent, and the habit changed.

step: Compare the two rows of slopes. What do they add?
- [ ] Both slopes are near 1, so both ties are equally good. :: Near 1 is what any two series with the same growth show. What counts is whether the slope stays.
- [ ] The slope of income is better: it is nearer to 1. :: It is passing through 1 on its way up. In 1995 it looked perfect.
- [ ] Slopes say nothing, since their t statistics are not valid. :: The t statistics are not. The path of the estimate is still informative.
- [x] A true tie's slope settles as years are added. Income's keeps climbing. :: By the statement of this module the error halves when the record doubles. Output's slope stays within 0.013.
explain: Watch the estimate as the record grows. It costs one loop, and it sees what one p-value hides.

step: With one lag in the test instead of none, the last p-value for output is 0.12 and not 0.03. What do you write?
- [ ] 0.03, because the criterion chose it. :: It is one defensible choice. A reader who finds 0.12 alone will trust the rest of your work less.
- [x] Both, and that either way it has fallen far since 1975. :: With one lag it fell from 0.84 to 0.12. The direction does not hang on the lags, the verdict does.
- [ ] 0.12, because the more careful number is always the right one. :: It is as much a choice as the other, and it is not more careful by nature.
- [ ] That there is no tie, because 0.12 is above 0.05. :: "Not shown at 5 %" is what 0.12 says. With fifty years, a slow tie often looks like this.
explain: When the verdict turns on a detail, report the detail. [Module 4](/lab/cointegration-vecm-state-space/#coint-vecm-guide) works with this pair and keeps the doubt in view.

```python check
import warnings
import numpy as np
import statsmodels.api as sm
from statsmodels.tsa.stattools import coint
from statsmodels.tsa.adfvalues import mackinnonp
warnings.simplefilter("ignore")
us = sm.datasets.macrodata.load_pandas().data
c, y, g = (100*np.log(us[k].to_numpy()) for k in ("realcons", "realdpi", "realgdp"))
year = us["year"].to_numpy()
rows = {1975: (0.004, 0.945, 0.51, 1.062), 1987: (0.026, 0.973, 0.077, 1.074),
        1995: (0.46, 1.000, 0.028, 1.068), 2009: (0.26, 1.032, 0.029, 1.075)}
for end, (p, s, r, u) in rows.items():
    k = year <= end
    got = (coint(c[k], y[k])[1], np.polyfit(y[k], c[k], 1)[0],
           coint(c[k], g[k])[1], np.polyfit(g[k], c[k], 1)[0])
    assert np.allclose(got, (p, s, r, u), atol=(0.005, 0.0006, 0.005, 0.0006)), (end, got)
save = 100*(1 - us["realcons"]/us["realdpi"]).to_numpy()
assert abs(save[(year >= 1980) & (year < 1987)].mean() - 12.6) < 0.06
assert abs(save[(year >= 2005) & (year < 2008)].mean() - 5.5) < 0.06
for end, p in ((1975, 0.84), (2009, 0.12)):
    k = year <= end
    t = coint(c[k], g[k], maxlag=1, autolag=None)[0]
    assert abs(mackinnonp(t, "c", 2) - p) < 0.006
```

=== match | coint-engle-granger-match | What the residual says
skills: coint.spurious-regression, coint.engle-granger
minutes: 6
level: core

Match each finding to what follows from it.

The bond rate is a walk, and the bond rate minus inflation comes home => Inflation must hold the same walk, however noisy it looks
Two series on the right, t of the residual −3.1 => Past the ordinary line, short of its own: no tie shown
y on x says 0.3, x on y turned round says 1.3 => The record is short for least squares: add changes of x
The slope climbs with every decade that is added => A tie that is wearing out, or never was one
R² is 0.97, and the residual keeps 0.99 of its last value => A spurious regression
Tied series, regressed in changes only => The gap, which says who is out of place, was thrown away
