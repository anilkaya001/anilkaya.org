---
course: financial
module: volatility
title: 2 · The morning after
summary: Direction cannot be predicted, size can, and a test that takes one for the other.
---

=== read | financial-volatility-guide | The morning after a crash
skills: financial.volatility-clustering
minutes: 13
level: core
figure: financial/company

On 29 September 2008 Google lost 11.6 %, the worst day of its life so far. You wake up on the 30th. What do you know about the day ahead? Look at every wild day in four years of its prices, the tenth of days with the largest moves up or down. Then look at the day that came next, and compare it with the days that followed a calm one.

| The day before was | Days | Went up | Average return | Spread | Wild again |
|---|---|---|---|---|---|
| one of the wildest tenth | 104 | 50 % | 0.27 ± 0.31 % | 3.1 % | 21 % |
| calmer than the median | 523 | 52 % | 0.14 ± 0.09 % | 2.0 % | 7 % |

About the direction you know nothing: a coin would do as well. About the size you know a lot. A wild day is three times as likely after a wild one as after a calm one. **Tomorrow's sign is a secret, and tomorrow's size is half told.**

(On the 30th Google rose by 5.1 %.)

Wild days keep company, and in the picture of this lesson you can break it up. Of the 50 wildest days of an invented share, 24 have another within two days. Shuffle its days and 12 do, although not one return has changed.

Cont lists both facts among those that hold across markets and decades [@cont2001]. They sound harmless together. They are not, because most tests you have learned take the first fact for a stronger one.

::: statement Unpredictable is not independent
Let every return $r_t$ have mean zero, given all that was known the evening before. Let the law of the returns stay the same over the years, and let averages over a long record settle on it. Let $\sigma^2$ be their variance, $\kappa = \E[r_t^4]/\sigma^4$ their kurtosis, which must be finite, and $\rho_2$ the correlation of $r_t^2$ with $r_{t-1}^2$. Then no return is correlated with any other. But the correlation $\hat\rho$ of neighbouring returns that you *estimate* from $n$ days has, for large $n$, the variance

$$ {#eq:honest}
\operatorname{Var}(\hat\rho) \approx \frac{1 + (\kappa - 1)\,\rho_2}{n}, \quad\text{and not}\quad \frac1n .
$$
:::

::: proof Where the extra term comes from
*No correlation.* The past is known when $r_t$ arrives, so $\E[r_t\,r_{t-k}] = \E\big[r_{t-k}\,\E(r_t \mid \text{past})\big] = 0$.

*The variance.* The estimate is the average of the products $r_t r_{t-1}$ over the average square, and that settles on the variance $\sigma^2$. By the same argument these products are uncorrelated with each other. So the variance of their average is

$$
\frac{\E[r_t^2\, r_{t-1}^2]}{n} = \frac{\sigma^4 + \operatorname{Cov}(r_t^2, r_{t-1}^2)}{n}.
$$

The variance of a square is $(\kappa - 1)\,\sigma^4$, so the covariance is $\rho_2\,(\kappa - 1)\,\sigma^4$. Divide by $\sigma^4$.
:::

If days were independent, $\rho_2$ would be zero and the usual band of $\pm 1.96/\sqrt n$ would be right. Wild days in company make it too narrow. Two wild neighbours give one huge product, and a few such pairs rule the estimate.

::: example A coin for every day
Keep the size of each of Google's days, and toss a coin for its direction. Now nobody can predict anything, and the wild days stand where they stood.

Google has $\kappa = 10.6$ and $\rho_2 = 0.10$. So the variance is twice the usual one, and the honest band is ±0.085 instead of ±0.061. In thousands of such records the usual band finds a pattern in one of six, and not in one of twenty. The popular test of Ljung and Box, over ten lags, finds one in 28 %.
:::

Dalla, Giraitis and Phillips rebuilt these tests for data with uneven days. Put to real series, they report, the standard versions often find a memory that is not there [@dalla2020].

## A forecast for the size of the surprise

In 1982 Engle asked a question that had nothing to do with shares. Prices in the United Kingdom had been rising wildly. Can one forecast how uncertain a forecast of inflation is? His answer was a law with two parts:

$$ {#eq:arch}
r_t = \sigma_t z_t, \qquad \sigma_t^2 = \omega + \alpha\, r_{t-1}^2 .
$$

Here $z_t$ is a new shock with variance one, which nobody can foresee. Its size is multiplied by a volatility that was known the evening before. He called this ARCH, for autoregressive conditional heteroscedasticity, and found it in the British figures [@engle1982].

The law gives a second fact away for free. Let the shocks be normal. The returns then mix calm days with wild ones, and a mixture of narrow and wide normal laws has fat tails. As long as $3\alpha^2 < 1$,

$$
\kappa = 3\,\frac{1 - \alpha^2}{1 - 3\alpha^2} > 3 .
$$

So part of the fat tail of returns needs no rare monsters. Ordinary days in wild weeks are enough.

::: proof How normal shocks make a fat tail
Let $v = \E[r_t^2]$. Taking means in [eq:arch] gives $v = \omega + \alpha v$, so $\omega = (1-\alpha)v$. A normal shock has $\E[z_t^4] = 3$, so $m = \E[r_t^4]$ is $3\,\E[\sigma_t^4]$. Square [eq:arch] and take means:

$$
m = 3\big(\omega^2 + 2\omega\alpha v + \alpha^2 m\big).
$$

The first two terms add up to $(1-\alpha^2)\,v^2$. Solve for $m$ and divide by $v^2$. If $3\alpha^2 \ge 1$, there is no finite solution: the fourth moment does not exist.
:::

::: pitfall "It is predictable, so it can be traded"
Size is not direction. Who knows that tomorrow will be wild still does not know whether to buy the share or to sell it. What you do know is how much of it you can bear to hold.
:::

::: aside And the direction over years?
Dozens of variables have been said to foretell what shares will earn above bills. Goyal, Welch and Zafirov tried 29 newer ones again, on data up to 2021 [@goyal2024]. More than a third of them no longer show anything, even when all the years are used to fit them. Half of the rest forecast poorly in years they had not seen. A small number still do reasonably well.
:::

::: aside A move in its own units
A fall of 4 % is a quiet day for one share and a small crash for another. So divide each move by the share's own typical day. The [Moves page](/flows/moves/) of Flows draws all shares that way, and counts how often each of them went as far within a year.
:::

::: practice Ask the two questions apart
- Direction: correlations of the returns, with the honest band.
- Size: correlations of $|r_t|$. Squares say the same in theory, but a handful of days rules them.
- Look at the wild days with a calendar beside you. Of Google's sixteen days after a quarterly report, thirteen are among its wildest tenth. They come every three months, and that is no memory.
:::

```python check
import numpy as np
from scipy.stats import chi2, norm
import matplotlib.cbook as cbook
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
move = 100*(d["close"][1:]/d["close"][:-1] - 1)
day = d["date"][1:]
k = int(np.flatnonzero(day == np.datetime64("2008-09-29"))[0])
assert round(move[k], 1) == -11.6 == round(move[:k + 1].min(), 1)
assert round(move[k + 1], 1) == 5.1
r = 100*np.diff(np.log(d["close"]))
size = np.abs(r)
wild, calm = size > np.quantile(size, 0.9), size < np.median(size)
rows = []
for before in (wild[:-1], calm[:-1]):
    x = r[1:][before]
    rows.append([len(x), round(100*np.mean(x > 0)), round(x.mean(), 2),
                 round(x.std()/np.sqrt(len(x)), 2), round(x.std(), 1),
                 round(100*wild[1:][before].mean())])
assert rows == [[104, 50, 0.27, 0.31, 3.1, 21],
                [523, 52, 0.14, 0.09, 2.0, 7]], rows
report = ["2004-10-22", "2005-02-02", "2005-04-22", "2005-07-22",
          "2005-10-21", "2006-02-01", "2006-04-21", "2006-07-21",
          "2006-10-20", "2007-02-01", "2007-04-20", "2007-07-20",
          "2007-10-19", "2008-02-01", "2008-04-18", "2008-07-18"]
told = np.isin(day, np.array(report, "datetime64[D]"))
assert (told.sum(), (told & wild).sum()) == (16, 13)
z, n = r - r.mean(), len(r)
kappa = np.mean(z**4)/np.mean(z**2)**2
q = z**2 - np.mean(z**2)
rho = (q[1:]*q[:-1]).sum()/(q**2).sum()
f = 1 + (kappa - 1)*rho
assert (round(kappa, 1), round(rho, 2), round(f, 1)) == (10.6, 0.10, 2.0)
assert (round(1.96*np.sqrt(f/n), 3), round(1.96/np.sqrt(n), 3)) == (
    0.085, 0.061)
assert round(100*2*norm.sf(1.96/np.sqrt(f))) == 16
g = np.random.default_rng(1)
s = z*g.choice([-1.0, 1.0], size=(4000, n))
s = s - s.mean(1, keepdims=True)
total = (s**2).sum(1)
c = [(s[:, k:]*s[:, :-k]).sum(1)/total for k in range(1, 11)]
usual = 100*np.mean(abs(c[0]) > 1.96/np.sqrt(n))
Q = n*(n + 2)*sum(x**2/(n - k) for k, x in enumerate(c, 1))
box = 100*np.mean(Q > chi2.ppf(0.95, 10))
assert abs(usual - 16.2) < 1.5 and abs(box - 28) < 2, (usual, box)
a, v, x = 0.3, np.ones(4000), []
for t in range(1100):
    x.append(np.sqrt(v)*g.normal(size=4000))
    v = 1 - a + a*x[-1]**2
x = np.array(x[100:])
assert abs(np.mean(x**4)/np.mean(x**2)**2 - 3*0.91/0.73) < 0.15
got = (x[1:]*x[:-1]).sum(0)/(x**2).sum(0)
assert abs(1000*got.var() - (1 + (3*0.91/0.73 - 1)*0.3)) < 0.15
```

=== interactive | financial-volatility-lab | A thousand markets nobody can predict
skills: financial.volatility-clustering
minutes: 6
level: core
param: alpha | How strongly a wild day stirs the next, α | 0 to 0.55 by 0.05 | 0

Here are 1,000 invented markets with 1,000 days each. All of them follow Engle's law with normal shocks. In none of them does today's return say anything about the direction of tomorrow's. For every market the correlation of neighbouring days is estimated, and the picture shows all 1,000 estimates.

The usual test cries "predictable" outside the two lines. At α = 0 it does so in about one market in twenty, as it should. Guess the number at α = 0.5, then go there.

```python
import numpy as np
import matplotlib.pyplot as plt

a, days, worlds = {{alpha}}, 1000, 1000
rng = np.random.default_rng(4)
z = rng.normal(size=(days + 60, worlds))
r = np.empty_like(z)
variance = np.ones(worlds)
for t in range(days + 60):
    r[t] = np.sqrt(variance)*z[t]
    # tomorrow's variance hears today's square
    variance = (1 - a) + a*r[t]**2
r = r[60:] - r[60:].mean(0)

pairs = r[1:]*r[:-1]
total = (r**2).sum(0)
found = pairs.sum(0)/total
band = 1.96/np.sqrt(days)
honest = 1.96*np.sqrt((pairs**2).sum(0))/total

plt.figure(figsize=(6, 3.7))
plt.hist(found, bins=np.linspace(-0.3, 0.3, 61), color="C1",
         histtype="stepfilled", label="1,000 estimates")
for side in (-band, band):
    plt.axvline(side, color="C2")
plt.xlim(-0.3, 0.3)
plt.yticks([])
plt.xlabel("estimated correlation of a day with the next")
print(f"usual band:  a pattern in {np.mean(abs(found) > band):.0%}")
print(f"honest band: a pattern in {np.mean(abs(found) > honest):.0%}")
```

A quarter of these markets fail a test for something that none of them has. (The formula of the last lesson says 38 %. It speaks of endless records. At α = 0.5 the kurtosis is 9, made of days so rare that a thousand days seldom hold enough of them: the middle market shows 4.9.) The honest band replaces the usual error by the one from the products themselves, $\sqrt{\sum (r_t r_{t-1})^2}$ over $\sum r_t^2$. It keeps its promise at every α. In econometrics this is the robust standard error that you met with [ordinary least squares](/lab/ordinary-least-squares/#ols-robust-pieces).

```python check
def shares(a):
    g = np.random.default_rng(4)
    z, v, r = g.normal(size=(1060, 1000)), np.ones(1000), []
    for t in range(1060):
        r.append(np.sqrt(v)*z[t])
        v = (1 - a) + a*r[-1]**2
    r = np.array(r[60:])
    r = r - r.mean(0)
    p, s = r[1:]*r[:-1], (r**2).sum(0)
    c = abs(p.sum(0))/s
    return [100*np.mean(c > 1.96/np.sqrt(1000)),
            100*np.mean(c > 1.96*np.sqrt((p**2).sum(0))/s)]
assert 3.5 < shares(0)[0] < 6.5
usual, honest = shares(0.5)
assert 23 < usual < 29 and 3.5 < honest < 7, (usual, honest)
from scipy.stats import norm
kappa = 3*(1 - 0.25)/(1 - 3*0.25)
assert kappa == 9
assert round(200*norm.sf(1.96/np.sqrt(1 + (kappa - 1)*0.5))) == 38
g, v, x = np.random.default_rng(5), np.ones(4000), []
for t in range(1100):
    x.append(np.sqrt(v)*g.normal(size=4000))
    v = 0.5 + 0.5*x[-1]**2
x = np.array(x[100:])
seen = np.median(np.mean(x**4, 0)/np.mean(x**2, 0)**2)
assert abs(seen - 4.9) < 0.12, seen
```

=== code | financial-volatility-worked | How long does a day remember?
skills: financial.volatility-clustering
minutes: 11
level: core

Now the real record. First build the table of the first lesson yourself. Then ask each day about the 60 days after it, twice: once about their direction, once about their size.

After how many days will the memory of the size be gone?

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook

d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
r = 100*np.diff(np.log(d["close"]))
size = np.abs(r)

wild, calm = size > np.quantile(size, 0.9), size < np.median(size)
print("before  days   up  average    spread wild")
for name, before in [("wild", wild[:-1]), ("calm", calm[:-1])]:
    after = r[1:][before]
    error = after.std()/np.sqrt(len(after))
    print(f"{name:<6}{len(after):6d}{np.mean(after > 0):5.0%}"
          f"{after.mean():6.2f} ± {error:.2f}{after.std():6.1f}"
          f"{np.mean(wild[1:][before]):5.0%}")

def memory(x, k):
    # the correlation of a day with the day k days later, and
    # its error if the later day cannot be predicted
    x = x - x.mean()
    pairs, total = x[k:]*x[:-k], (x**2).sum()
    return pairs.sum()/total, np.sqrt((pairs**2).sum())/total

lags = np.arange(1, 61)
direction, error = np.array([memory(r, k) for k in lags]).T
how_wild = np.array([memory(size, k)[0] for k in lags])
print(f"next day: direction {direction[0]:.2f}, size {how_wild[0]:.2f}")

plt.figure(figsize=(6, 3.7))
plt.fill_between(lags, -1.96*error, 1.96*error, color="C3", alpha=0.3,
                 lw=0, label="where luck puts the direction")
plt.bar(lags, how_wild, color="C1", width=0.7, label="size")
plt.plot(lags, direction, "o", color="C0", ms=3, label="direction")
plt.legend()
plt.xlabel("days later")
plt.ylabel("correlation with today")
```

The directions lie in the shaded band, 57 out of 60, as luck would have them. Against the usual band of ±0.061, six of them would have passed for patterns. The sizes stay above zero on 58 of the 60. A wild day is still felt three months later, faintly.

And yet 0.15 looks small. The reason is the thermometer. The size of one return is a poor measure of how wild its day was: a wild day can end where it began. Volatility itself has a much stronger memory, and you will see it when you [measure it inside the day](/lab/financial-econometrics-risk-factor-models/#financial-realised-idea).

Engle's law with one lag forgets fast: with $\alpha = 0.1$ the squares of two days, $k$ days apart, are correlated by $0.1^k$. A memory of months would need dozens of lags. The next module buys it for one more number.

```python check
assert (round(direction[0], 2), round(how_wild[0], 2)) == (0.02, 0.15)
inside = (abs(direction) < 1.96*error).sum()
assert inside == 57, inside
assert (abs(direction) > 1.96/np.sqrt(len(r))).sum() == 6
assert (how_wild > 0).sum() == 58
assert round(how_wild[:20].mean(), 2) == 0.09
assert round(how_wild[40:].mean(), 2) == 0.05
```

=== codechallenge | financial-volatility-challenge | Engle's question, put to America
skills: financial.volatility-clustering
minutes: 13
level: applied

Fifty years of US inflation, quarter by quarter. A regression on the last four quarters gives a forecast, and `e` holds what it missed. Is the *size* of the next miss predictable?

Regress the squared misses on their own last four values. `Z` holds those with a column of ones, and `target` the squares to be explained. Give the fitted values as `fitted` and the share explained as `r2`. If size had no memory, $n R^2$ would follow a χ² law with four degrees of freedom. Give it as `lm`, and its p-value as `p_value`.

```python starter
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2

# US inflation, % a year, from the second quarter of 1959 to 2009
y = sm.datasets.macrodata.load_pandas().data["infl"].values[1:]

def past(x, k):
    # a column of ones, then x as it was 1, 2, ... k quarters ago
    rows = [x[k - j:len(x) - j] for j in range(1, k + 1)]
    return np.column_stack([np.ones(len(x) - k)] + rows)

X = past(y, 4)
e = y[4:] - X @ np.linalg.lstsq(X, y[4:], rcond=None)[0]

s = e**2
Z, target = past(s, 4), s[4:]
fitted = ...
r2 = ...
lm = ...
p_value = ...
```

```python tests
from statsmodels.stats.diagnostic import het_arch
right = Z @ np.linalg.lstsq(Z, target, rcond=None)[0]
assert np.allclose(fitted, right), "fitted: least squares of target on Z"
share = 1 - ((target - right)**2).sum()/((target - target.mean())**2).sum()
assert np.isclose(r2, share), "r2: one minus what is left over the total"
assert np.isclose(lm, len(target)*share), "lm: rows of the target times r2"
assert np.isclose(p_value, chi2.sf(len(target)*share, 4)), "chi2.sf(lm, 4)"
assert np.allclose([lm, p_value], het_arch(e, nlags=4)[:2])
print(f"{r2:.1%} of a miss's size is known ahead")
print(f"n R2 = {lm:.1f}, p = {p_value:.5f}")
typical = np.sqrt(fitted)
print(f"expected miss: from {typical.min():.1f} to {typical.max():.1f} "
      f"points")
A = past(y[:195], 4)
u = y[4:195] - A @ np.linalg.lstsq(A, y[4:195], rcond=None)[0]
print("without 2008-09: n R2 = {:.1f}, p = {:.3f}".format(
    *het_arch(u, nlags=4)[:2]))
```

```python solution
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2

y = sm.datasets.macrodata.load_pandas().data["infl"].values[1:]

def past(x, k):
    rows = [x[k - j:len(x) - j] for j in range(1, k + 1)]
    return np.column_stack([np.ones(len(x) - k)] + rows)

X = past(y, 4)
e = y[4:] - X @ np.linalg.lstsq(X, y[4:], rcond=None)[0]

s = e**2
Z, target = past(s, 4), s[4:]
fitted = Z @ np.linalg.lstsq(Z, target, rcond=None)[0]
r2 = 1 - ((target - fitted)**2).sum()/((target - target.mean())**2).sum()
lm = len(target)*r2
p_value = chi2.sf(lm, 4)
```

hint: `np.linalg.lstsq(Z, target, rcond=None)[0]` holds the coefficients. Multiply by `Z`.
hint: `r2`: one minus the squares left over, divided by the squares around the mean.
hint: `lm = len(target)*r2` and `p_value = chi2.sf(lm, 4)`.
success: The test that Engle proposed: uncertainty about inflation comes in spells too, although one crisis brought more than half of the evidence.

```python check
assert round(lm, 1) == 28.0 and p_value < 0.0001 and round(100*r2) == 14
quiet = y[:195]
A = past(quiet, 4)
u = quiet[4:] - A @ np.linalg.lstsq(A, quiet[4:], rcond=None)[0]
assert round(het_arch(u, nlags=4)[0], 1) == 11.2
```

=== case | financial-volatility-case | The ten best days
skills: financial.volatility-clustering
minutes: 9
level: core

A leaflet from your broker. "Never sell in wild times. Whoever missed only the ten best days of Google lost most of the gain." The table is correct, and you add two rows that the leaflet leaves out.

| 100 dollars in Google, 19 August 2004 to 14 October 2008 | became |
|---|---|
| on all 1,046 days | 361 |
| without the ten best days | 128 |
| without the ten worst days | 841 |
| without the ten best and the ten worst | 297 |

You also sort the days by how wild the month before each of them was. The quarter of all days that followed the wildest months holds five of the ten best days, and six of the ten worst.

step: What does the leaflet's row show?
- [x] That ten days in a thousand decide the result. :: That is a fact about fat tails, and it holds on both sides.
- [ ] That selling in a wild market is a mistake. :: The same arithmetic with the worst days says the opposite, and louder.
- [ ] That the best days can be recognised in time. :: Nobody can miss the best days on purpose, or only them.
explain: An average of returns with fat tails rests on a few days. Take them away on one side, and any story can be told.

step: Could you have stepped aside in wild months, and kept the best days?
- [ ] Yes, because volatility can be predicted. :: The size can. The best days are large as well.
- [ ] No: wild days cannot be predicted at all. :: They can, better than anything else about a share.
- [x] No, because both kinds live in the same storms. :: Five of the best and six of the worst came after the wildest months.
explain: Whoever fears the storm misses its best days with its worst. That is what it means that size has a memory and direction has none.

step: After the wildest months the average day brought 0.09 ± 0.19 %, after all others 0.12 ± 0.08 %. The spreads were 3.0 and 2.1 %. What follows for how much to hold?
- [ ] Nothing follows, as the two averages are the same. :: As far as anybody can tell, they are. The risk is not.
- [x] There is a case for holding less after a wild month. :: The same average came with more risk. Moreira and Muir make the case for whole markets, and it is disputed.
- [ ] Hold more after a wild month: the market pays for risk. :: In this record it did not.
explain: Moreira and Muir find large gains from taking less risk in wild times. [@moreira2017] Cederburg and co-authors tried 103 strategies as an investor could have traded them, and mostly found none. [@cederburg2020]

step: Which sentence would be honest on the leaflet?
- [x] "Ten days made most of the difference, for good and for bad." :: Every part of it is in the table. Add that they came in the same storms.
- [ ] "Stay invested: the best days come when you least expect them." :: They come when anybody would expect a wild day.
- [ ] "Sell when it gets wild: the worst days come in storms." :: True, and the leaflet's own mistake turned around.
explain: Ask of every table with days left out: which days could anybody have left out?

```python check
import numpy as np
import matplotlib.cbook as cbook
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
growth = d["close"][1:]/d["close"][:-1]
order = np.argsort(growth)
worst, best = order[:10], order[-10:]
rest = lambda out: round(100*np.delete(growth, out).prod())
assert [rest(np.array([], int)), rest(best), rest(worst),
        rest(np.r_[best, worst])] == [361, 128, 841, 297]
r = 100*np.log(growth)
before = np.array([r[max(t - 21, 0):t].std() if t >= 21 else np.nan
                   for t in range(len(r))])
storm = before > np.nanquantile(before, 0.75)
other = before <= np.nanquantile(before, 0.75)
assert (storm[best].sum(), storm[worst].sum()) == (5, 6)
got = [round(x, 2) for x in (r[storm].mean(), r[other].mean())]
assert got == [0.09, 0.12], got
error = [round(x.std()/np.sqrt(len(x)), 2) for x in (r[storm], r[other])]
assert error == [0.19, 0.08], error
assert [round(r[storm].std(), 1), round(r[other].std(), 1)] == [3.0, 2.1]
```

=== match | financial-volatility-match | Six facts, six ways to see them
skills: financial.volatility-clustering
minutes: 6
level: core

Returns of many assets share a handful of habits. Match each habit to what you would see in the data.

Direction has no memory => Correlations of returns lie inside the honest band
Size has a long memory => Correlations of absolute returns stay above zero for weeks
Tails are fat => Kurtosis is far above 3
Falls stir more than rises => After a fall the spread is wider than after an equal rise
Extremes fade when days are added up => Monthly returns look more normal than daily ones
Shares share their storms => Wild days of different shares fall on the same dates
