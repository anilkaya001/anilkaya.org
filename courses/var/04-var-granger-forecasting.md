---
course: var
module: var-granger-forecasting
title: 4 · Granger causality
summary: What it means that one series helps to forecast another, why that is not a cause, and how honest a forecast band is.
---

=== read | var-granger-forecasting-01 | An umbrella Granger-causes rain
skills: var.granger-forecasting
minutes: 10
level: advanced
figure: var/series

In a small town people listen to the weather report before they leave the house in the evening. Those who hear of rain take an umbrella along for the next day. Count the umbrellas on the evening train, and you can forecast tomorrow's rain far better than from today's rain alone.

Simulate two years of such a town and run the test of this lesson. Umbrellas pass with an $F$ of 553. Rain, tested the other way round, does not help to forecast umbrellas at all. By the usual name of this test, umbrellas cause rain. Hand one to everybody in town, and tomorrow will be as dry as it was going to be.

The name is Granger's. In 1969 he proposed a definition of causality that can be tested, for two related series whose direction nobody knows [@granger1969]. What it tests is a forecast.

::: statement Granger causality
Forecast $y_{t+1}$ twice by the best linear rule: once from the past of every series in the system, once without the past of $x$. If the two forecasts are always equal, $x$ **does not Granger-cause** $y$. In a VAR with $p$ lags this holds exactly when all $p$ coefficients on the lags of $x$ are zero in the equation of $y$.

If $x$ and $y$ are the only two series, $x$ is then no help at any later horizon either. With a third series it can be.
:::

::: proof The block of zeros, and the third series
The equation of $y$ in the VAR is its best linear forecast from the whole past. If the coefficients on $x$ are zero, that forecast never uses $x$. If they are not, leaving $x$ out changes the forecast. The best linear rule is unique, as long as no series is an exact combination of the others.

With two series and a zero block, $y$ follows an autoregression of its own. Every later forecast then uses only the past of $y$.

With three series take one lag and
$$
A = \begin{pmatrix} 0.5 & 0.4 & 0 \\ 0 & 0.5 & 0.6 \\ 0 & 0 & 0.9 \end{pmatrix}.
$$
The third series says nothing to the first one step ahead. But it speaks to the second, which speaks to the first. The entry of $A^2$ in the corner is $0.4 \cdot 0.6 = 0.24$: two steps ahead it matters.
:::

Dufour and Renault worked out the general case: with more than two series, silence one step ahead does not mean silence further on [@dufour1998].

## A test, and a forecaster

Now to a real question. Does the bill rate help to forecast growth? Regress growth on its own four lags, then add four lags of the rate.

On all 202 quarters $F$ is 5.2. If the rate were useless and all quarters equally wild, so large an $F$ would come once in 1,800 records. It looks as sure as things get in macroeconomics.

So go back to 1970 and use it. Forecast growth one quarter ahead, every quarter until 2009, each time from the past alone.

| Typical error, points | Growth alone | With the rate |
|---|---|---|
| 1970 to spring 1984 | 4.8 | 5.3 |
| Summer 1984 to 2009 | 2.1 | 2.4 |

The rate makes the forecasts *worse*, by a tenth in both halves. **What is certain about the past can be useless for the future.**

How can both be true? The test looks back over a finished record and asks whether four coefficients are zero. Forecasters must estimate them first, from less data, and they pay for every one.

Nor was the past so certain. Quarters are not equally wild. Build records in which the rate is useless: keep the size of every surprise in growth, and draw only its sign by lot. So large an $F$ then comes once in 40 records. Next leave out three years, 1980 to 1982. The $F$ falls from 5.2 to 0.4. On the years after the summer of 1984 it is 0.4 as well. Three years of turmoil spoke, and the test gave their voice to all fifty. ([How to date a change](/lab/cointegration-vecm-state-space/#coint-trends-search) in a record is a question of its own.)

::: pitfall Three ways to misread the word
- **As a push.** Stock prices, orders and umbrellas move early because people look ahead. Early is not a cause.
- **As a no.** A series that does not Granger-cause $y$ in a pair may do so in a larger system, and the other way round. The verdict belongs to the system.
- **As a promise.** A small p-value on the whole record says little about next year.
:::

The test can still surprise. In 1988 Thurman and Fisher asked American data which came first. Eggs help to forecast chickens, and chickens do not help to forecast eggs [@thurman1988].

::: practice How to report it
- Write "helps to forecast", never "causes".
- Print the errors of real forecasts beside the $F$. How to compare them fairly is the subject of [forecast evaluation](/lab/univariate-time-series-forecasting/#forecast-evaluation-guide).
- Leave out the wildest years and print the $F$ again.
- Say which data the forecaster is given. These figures were revised years later. A forecaster of 1975 had older ones.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import f as F_law
rng = np.random.default_rng(6)
front = rng.normal(size=731)
rain = front[:-1] + 0.7*rng.normal(size=730)
umbrellas = front[1:] + 0.7*rng.normal(size=730)
def lags(s, p):
    return np.column_stack([s[p - l:len(s) - l] for l in range(1, p + 1)])
def test(y, x, p):
    X0 = np.column_stack([np.ones(len(y) - p), lags(y, p)])
    X1 = np.column_stack([X0, lags(x, p)])
    rss = [((y[p:] - X @ np.linalg.lstsq(X, y[p:], rcond=None)[0])**2).sum()
           for X in (X0, X1)]
    free = len(y) - p - X1.shape[1]
    F = (rss[0] - rss[1])/p/(rss[1]/free)
    return F, F_law.sf(F, p, free)
assert round(test(rain, umbrellas, 1)[0]) == 553
assert test(umbrellas, rain, 1)[1] > 0.5
A = np.array([[0.5, 0.4, 0], [0, 0.5, 0.6], [0, 0, 0.9]])
assert np.isclose((A @ A)[0, 2], 0.24)
d = sm.datasets.macrodata.load_pandas().data
g = 400*np.log(d["realgdp"]).diff().to_numpy()[1:]
r = d["tbilrate"].to_numpy()[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
F, pv = test(g, r, 4)
assert round(F, 1) == 5.2 and 1750 < 1/pv < 1850
X0 = np.column_stack([np.ones(197), lags(g, 5), lags(r, 5)[:, 4:]])
X1 = np.column_stack([X0, lags(r, 5)[:, :4]])
rss = [((g[5:] - X @ np.linalg.lstsq(X, g[5:], rcond=None)[0])**2).sum()
       for X in (X0, X1)]
spare = (rss[0] - rss[1])/4/(rss[1]/186)
assert round(spare, 1) == 4.2
assert round(F_law.sf(spare, 4, 186), 4) == 0.0026
# quarters that are not equally wild: the signs of the surprises by lot
def by_lot(y, x, p, spare, many=6000):
    m = p + spare
    X0 = np.column_stack([np.ones(len(y) - m), lags(y, m),
                          lags(x, m)[:, p:]])
    X1 = np.column_stack([X0, lags(x, m)[:, :p]])
    def F(Y):
        rss = [((Y - X @ np.linalg.lstsq(X, Y, rcond=None)[0])**2).sum(0)
               for X in (X0, X1)]
        return (rss[0] - rss[1])/p/(rss[1]/(len(Y) - X1.shape[1]))
    fit = X0 @ np.linalg.lstsq(X0, y[m:], rcond=None)[0]
    signs = rng.choice([-1.0, 1.0], size=(len(fit), many))
    new = fit[:, None] + (y[m:] - fit)[:, None]*signs
    return (F(new) >= F(y[m:, None])).mean()
assert abs(by_lot(g, r, 4, 0) - 1/41) < 0.006
assert abs(by_lot(g, r, 4, 1) - 1/11) < 0.012
# without 1980 to 1982
calm = (when[4:] < 1980) | (when[4:] >= 1983)
X0 = np.column_stack([np.ones(198), lags(g, 4)])
X1 = np.column_stack([X0, lags(r, 4)])
rss = [((g[4:] - X @ np.linalg.lstsq(X[calm], g[4:][calm],
                                     rcond=None)[0])[calm]**2).sum()
       for X in (X0, X1)]
assert calm.sum() == 186
assert round((rss[0] - rss[1])/4/(rss[1]/(186 - 9)), 1) == 0.4
early = when < 1984.5
assert round(test(g[early], r[early], 4)[0], 1) == 5.0
assert round(test(g[~early], r[~early], 4)[0], 1) == 0.4
miss = []
for t in np.where(when >= 1970)[0]:
    X0 = np.column_stack([np.ones(t - 4), lags(g[:t], 4)])
    X1 = np.column_stack([X0, lags(r[:t], 4)])
    x0 = np.r_[1.0, g[t - 4:t][::-1]]
    x1 = np.r_[x0, r[t - 4:t][::-1]]
    miss.append([g[t] - x @ np.linalg.lstsq(X, g[4:t], rcond=None)[0]
                 for X, x in ((X0, x0), (X1, x1))])
miss, half = np.array(miss)**2, when[when >= 1970] < 1984.5
for part, told in ((half, [4.8, 5.3]), (~half, [2.1, 2.4])):
    got = np.sqrt(miss[part].mean(0))
    assert list(np.round(got, 1)) == told, got
    assert 1.08 < got[1]/got[0] < 1.12
```

=== code | var-granger-forecasting-02 | The test, and the forecaster who believed it
skills: var.granger-forecasting
minutes: 12
level: advanced

First the test, in both directions. Then the contest: 159 forecasts of growth, one quarter ahead, each from the past alone. The line shows the running score. It climbs when the rate helped and falls when it did harm.

Before you run it: in how many of the 159 quarters do you expect the rate to have helped?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.stats import f as F_law
from statsmodels.tsa.api import VAR

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
growth = 400*np.log(d["realgdp"]).diff().to_numpy()[1:]
rate = d["tbilrate"].to_numpy()[1:]
p = 4

def lags(s):
    return np.column_stack([s[p - l:len(s) - l] for l in range(1, p + 1)])

def left_over(X, y):
    return ((y - X @ np.linalg.lstsq(X, y, rcond=None)[0])**2).sum()

def granger(y, x):
    alone = np.column_stack([np.ones(len(y) - p), lags(y)])
    both = np.column_stack([alone, lags(x)])
    free = len(y) - p - both.shape[1]
    less, more = left_over(both, y[p:]), left_over(alone, y[p:])
    F = (more - less)/p/(less/free)
    return F, F_law.sf(F, p, free)

for word, y, x in [("rate helps growth?", growth, rate),
                   ("growth helps rate?", rate, growth)]:
    F, chance = granger(y, x)
    print(f"{word}  F {F:.2f}, p-value {chance:.4f}")
library = VAR(np.column_stack([growth, rate])).fit(p)
library = library.test_causality(0, [1], kind="f").test_statistic
assert np.isclose(library, granger(growth, rate)[0])

# the forecaster: only what came before quarter t
quarters, alone, both = when[when >= 1970], [], []
for t in np.where(when >= 1970)[0]:
    X = np.column_stack([np.ones(t - p), lags(growth[:t]),
                         lags(rate[:t])])
    now = np.r_[1.0, growth[t-p:t][::-1], rate[t-p:t][::-1]]
    for errors, cols in [(alone, 1 + p), (both, 1 + 2*p)]:
        b = np.linalg.lstsq(X[:, :cols], growth[p:t], rcond=None)[0]
        errors.append(growth[t] - now[:cols] @ b)
alone, both = np.array(alone), np.array(both)

ratio = np.sqrt((both**2).mean()/(alone**2).mean())
print(f"errors with the rate: {ratio - 1:+.0%}")
print(f"it helped in {(abs(both) < abs(alone)).sum()} "
      f"of {len(alone)} quarters")
worst = np.argmax(both**2 - alone**2)
rest = np.arange(len(alone)) != worst
ratio = np.sqrt((both[rest]**2).mean()/(alone[rest]**2).mean())
print(f"without its worst quarter, {quarters[worst]:.2f}: "
      f"{ratio - 1:+.0%}")

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.plot(quarters, np.cumsum(alone**2 - both**2), color="C1")
plt.xlabel("quarter")
plt.ylabel("score of the rate, squared points")
```

One quarter makes most of the loss. At the start of 1981 the model with the rate missed by 16.8 points and the one without it by 3.7. Take that quarter out, and the rate still does no good.

The score never climbs back above zero, and after 1984 it loses another hundred points. The $F$ of the whole record shows none of this, because it remembers 1980 to 1982. Set `p = 2` and run it again: the rate breaks even until 1984 and still loses afterwards.

Would seven series do better than two? [Module 7](/lab/vector-autoregression/#var-bayesian-contest) runs that race as well.

```python check
assert round(granger(growth, rate)[0], 2) == 5.17
assert (abs(both) < abs(alone)).sum() == 75
assert round(both[worst], 1) == -16.8 or round(both[worst], 1) == 16.8
assert round(abs(alone[worst]), 1) == 3.7 and round(100*ratio) == 103
score = np.cumsum(alone**2 - both**2)
assert score[quarters >= 1972].max() < 0
assert -115 < score[-1] - score[quarters == 1984.25][0] < -100
miss = {}
for t in np.where(when >= 1970)[0]:  # two lags in place of four
    X = np.column_stack([np.ones(t - 2)] + [
        s[2 - l:t - l] for s in (growth, rate) for l in (1, 2)])
    now = np.r_[1.0, growth[t-2:t][::-1], rate[t-2:t][::-1]]
    miss.setdefault(when[t] < 1984.5, []).append([
        growth[t] - now[:c] @ np.linalg.lstsq(
            X[:, :c], growth[2:t], rcond=None)[0] for c in (3, 5)])
for half, low, high in [(True, 0.99, 1.02), (False, 1.10, 1.15)]:
    a, b = np.sqrt((np.array(miss[half])**2).mean(0))
    assert low < b/a < high, (half, b/a)
```

=== interactive | var-granger-forecasting-03 | False alarms, and what the cure costs
skills: var.granger-forecasting
minutes: 8
level: advanced
param: keep | What both series keep of themselves | 0 to 1 by 0.05 | 0.5
param: spill | What x truly says to y | 0 to 0.2 by 0.02 | 0
param: T | Quarters in the record | 40 to 200 by 20 | 100

Two series that have nothing to do with each other, and 1,000 records. An honest test at 5 % raises a false alarm in one record out of twenty. Set the memory of both series to 1, as in a random walk, and count again. Then lengthen the record. Does it help?

The second line of the output adds one more lag of both series and does *not* test it. After that, give x a true voice and see what the cure costs.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import t as t_law

keep, spill, T, records, burn = {{keep}}, {{spill}}, int({{T}}), 1000, 50
rng = np.random.default_rng(1)
e = rng.normal(size=(2, T + burn, records))
x, y = np.zeros((2, T + burn, records))
for s in range(1, T + burn):
    x[s] = keep*x[s - 1] + e[0, s]
    y[s] = keep*y[s - 1] + spill*x[s - 1] + e[1, s]
x, y = x[burn:].T, y[burn:].T

def p_values(m):
    # y on m lags of both; only the first lag of x is tested
    n = T - m
    X = np.stack([y[:, m - l:T - l] for l in range(1, m + 1)]
                 + [x[:, m - l:T - l] for l in range(m, 0, -1)]
                 + [np.ones((records, n))], axis=2)
    Xt, Y = X.transpose(0, 2, 1), y[:, m:, None]
    inverse = np.linalg.inv(Xt @ X)
    b = inverse @ (Xt @ Y)
    s2 = ((Y - X @ b)**2).sum(axis=(1, 2))/(n - X.shape[2])
    j = 2*m - 1  # the place of the first lag of x
    t = b[:, j, 0]/np.sqrt(s2*inverse[:, j, j])
    return 2*t_law.sf(np.abs(t), n - X.shape[2])

plt.figure(figsize=(6, 3.7))
for m, word, colour in [(1, "plain test", "C2"),
                        (2, "with a lag to spare", "C1")]:
    p = p_values(m)
    print(f"{word}: {(p < 0.05).mean():.0%} of records say yes")
    plt.hist(p, bins=20, range=(0, 1), histtype="step", lw=2,
             color=colour, label=word, density=True)
plt.axhline(1, color="C3", ls=":")
plt.xlabel("p-value; without a true effect every value is as likely")
plt.yticks([])
plt.legend()
```

With random walks the plain test cries wolf in one record out of six, and a longer record does not help. Two series that wander look related, as [unit roots](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide) explain.

One lag to spare repairs it. Fit one lag more than the system needs, and test only the others. The device goes by the names of Toda and Yamamoto [@toda1995] and of Dolado and Lütkepohl [@dolado1996]. Beside the second lag of $x$, the coefficient on the first is a coefficient on the *change* of $x$, and changes do not wander. Sims, Stock and Watson proved that such coefficients have the usual normal law [@sims1990].

The price is power. Slow series tell most of their story in their level, and the repaired test no longer listens to the level. Between two random walks of 100 quarters it hears a voice of 0.1 in 15 records of 100. The plain test hears it in 74. But in 16 of 100 it also hears a voice that is not there.

The bill rate is such a slow series. With a fifth lag to spare, its $F$ for growth falls from 5.2 to 4.2. Draw the signs by lot as well, and so large an $F$ comes once in 11 records. Slow memory and wild quarters leave little of the certainty that the first lesson began with.

```python check
if keep < 1:  # the two sentences about random walks, at any setting
    records, T, burn = 3000, 100, 50
    for voice, told in [(0, (16, 5)), (0.1, (74, 15))]:
        e = rng.normal(size=(2, T + burn, records))
        x, y = np.zeros((2, T + burn, records))
        for s in range(1, T + burn):
            x[s] = x[s - 1] + e[0, s]
            y[s] = y[s - 1] + voice*x[s - 1] + e[1, s]
        x, y = x[burn:].T, y[burn:].T
        yes = [100*(p_values(m) < 0.05).mean() for m in (1, 2)]
        assert np.allclose(yes, told, atol=3), yes
```

=== code | var-granger-forecasting-04 | How honest is a 90 % band?
skills: var.granger-forecasting
minutes: 12
level: advanced

A VAR gives a band with every forecast. How often did it hold what it promised?

::: statement The band of a forecast
Let $\Phi_s$ be the responses of [module 3](/lab/vector-autoregression/#var-irf-fevd-01), and $\Sigma$ the variance of the surprises. With known coefficients, a forecast $h$ periods ahead misses by the surprises to come: $u_{t+h} + \Phi_1u_{t+h-1} + \dots + \Phi_{h-1}u_{t+1}$. Surprises of different periods are unrelated, so their variances add up:

$$
V_h = \sum_{s=0}^{h-1}\Phi_s\,\Sigma\,\Phi_s'.
$$

It never shrinks as $h$ grows. In a stable system it does not grow without end: it approaches the variance of the series themselves. With normal surprises a 90 % band is the forecast plus and minus 1.645 times the root of the diagonal of $V_h$.
:::

The picture stands at the end of 1979 and looks two years ahead. The table then does the same from every quarter since 1970. Guess how often the outcome for inflation lay inside its 90 % band.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(),
                     d["tbilrate"]])[1:]
p, k, H = 2, 3, 8

def forecast(past):
    # fit on the past, walk H quarters ahead, and build the bands
    n = len(past) - p
    X = np.column_stack([np.ones(n)] + [past[p - l:len(past) - l]
                                        for l in range(1, p + 1)])
    B = np.linalg.lstsq(X, past[p:], rcond=None)[0]
    u = past[p:] - X @ B
    S = u.T @ u/(n - X.shape[1])
    A = [B[1 + k*l:1 + k*(l + 1)].T for l in range(p)]
    path, Phi, V, half = list(past), [np.eye(k)], np.zeros((k, k)), []
    for h in range(H):
        V = V + Phi[h] @ S @ Phi[h].T
        half.append(1.645*np.sqrt(np.diag(V)))
        path.append(B[0] + sum(A[l] @ path[-1 - l] for l in range(p)))
        Phi.append(sum(A[l] @ Phi[h - l]
                       for l in range(min(p, h + 1))))
    return np.array(path[-H:]), np.array(half)

t = np.argmax(when > 1979.8)
middle, half = forecast(y[:t])
ahead = when[t:t + H]
plt.figure(figsize=(6, 3.7))
plt.fill_between(ahead, middle[:, 1] - half[:, 1],
                 middle[:, 1] + half[:, 1], color="C1", alpha=0.25)
plt.plot(ahead, middle[:, 1], color="C1")
plt.plot(when[t - 16:t + H], y[t - 16:t + H, 1], color="C0")
plt.text(1981.8, middle[-1, 1] + 0.6, "forecast", color="C1", ha="right")
plt.text(1981.8, y[t + H - 1, 1] - 2, "inflation", color="C0",
         ha="right")
plt.xlabel("quarter")
plt.ylabel("inflation, % a year")

inside = {}
for t in np.where(when >= 1970)[0]:
    middle, half = forecast(y[:t])
    for h in (1, H):
        if t + h <= len(y):
            miss = np.abs(y[t + h - 1] - middle[h - 1])
            inside.setdefault((h, when[t + h - 1] < 1984.5), []
                              ).append(miss <= half[h - 1])

print("inside the 90 % band growth inflation  rate")
for h in (1, H):
    print(f"{h} quarter{'s' if h > 1 else ''} ahead")
    for early, years in [(True, "until spring 1984"), (False, "after it")]:
        a, b, c = np.mean(inside[h, early], axis=0)
        print(f"  {years:18s}{a:7.0%}{b:10.0%}{c:6.0%}")
```

Until 1984 the band for inflation two years ahead held the truth in 26 of 51 cases. (Neighbouring cases share seven of their eight quarters, so this is the evidence of six or seven, not of fifty-one.) After 1984 it held it nineteen times in twenty. Over all years together the share is 80 %, which looks like a small flaw and describes no year at all.

The formula has no place for what went wrong. It knows the surprises to come, if they are like those of the past. It does not know that the coefficients are estimates, and it does not know that the world can change its ways. Bands that own up to both are taught in [forecasting distributions](/lab/univariate-time-series-forecasting/#forecast-distributions-calibration).

What if somebody tells you the path of the rate in advance? That is a question of its own, and [module 5](/lab/vector-autoregression/#var-identification-path) has two answers to it.

::: practice If your record holds the spring of 2020
The record here ends in 2009. Yours may hold quarters unlike any before. Put two such at the end of the American record, growth of −25 % and then of +25 %. What growth keeps of itself falls from the 30 % of [module 1](/lab/vector-autoregression/#var-from-ar1-to-var-01) to 4 %. Two quarters outvote two hundred.

Lenza and Primiceri asked what to do with them. Leaving them out may be good enough for the coefficients. For a forecast it is not, because the future can then look more certain than it is [@lenza2022]. Whatever you choose, print it beside the forecast.
:::

```python check
far, late = np.mean(inside[8, True], 0), np.mean(inside[8, False], 0)
assert round(100*far[1]) == 51 and round(100*late[1]) == 95
held = [h[1] for h in inside[8, True]]
assert (sum(held), len(held)) == (26, 51)
both = np.mean(inside[8, True] + inside[8, False], 0)
assert round(100*both[1]) == 80
def kept(s):  # what a series keeps of itself after a quarter, in %
    x = s[:-1] - s[:-1].mean()
    return round(100*(x @ s[1:])/(x @ x))
assert kept(y[:, 0]) == 30 and kept(np.r_[y[:, 0], -25, 25]) == 4
```

=== quiz | var-granger-forecasting-05 | Orders and exports
skills: var.granger-forecasting
minutes: 3
level: advanced

New orders at factories help to forecast exports three months later, with p = 0.001. A ministry wants to place orders of its own in order to raise exports. What does the test say about the plan?

- [ ] It supports it, because orders move first and exports follow. :: Moving first is what a signal does as well. The orders may be placed because foreign demand is coming.
- [x] Nothing: orders carry news about exports, and extra orders need not make any. :: The test compares two forecasts in a world where nobody interferes.
- [ ] It speaks against it, because exports might also help to forecast orders. :: Both directions can hold at once, and neither says what a push would do.
- [ ] It supports it, provided that the test holds in a larger system. :: A larger system can remove a false signal. It still only compares forecasts.
hint: Remember who carries the umbrellas, and why.
explain: Orders placed by a ministry are not the orders of the record. Firms placed those because they saw something. Once the reason is gone, so is the news.

=== quiz | var-granger-forecasting-06 | Why the band stops widening
skills: var.granger-forecasting
minutes: 3
level: advanced

In a stable VAR the forecast band for inflation widens for three years and then hardly changes. A colleague is worried: "Ten years ahead must be far less certain than three." What do you say?

- [ ] Your colleague is right, so the software must have cut the horizon. :: Nothing is cut. The sum behind the band converges.
- [ ] After three years the forecast is as good as it will ever be. :: It is as bad as it will ever be.
- [ ] The band should shrink again. The mean is known. :: The mean is not what is uncertain. The year itself is.
- [x] By then the forecast is the long-run mean. :: The band is then the usual spread of inflation. The past has nothing left to add, so further steps cannot make it worse.
hint: What does the forecast itself look like after three years?
explain: In a stable system memory fades, so the error settles at the variance of the series. If you do not believe that inflation has one fixed mean, doubt the system and not the band.

=== truefalse | var-granger-forecasting-07 | Two steps ahead
skills: var.granger-forecasting
minutes: 2
level: advanced

In a system of three series, x has only zero coefficients in the equation of y. So the past of x cannot improve any forecast of y, however far ahead.

answer: false
hint: Whom else can x speak to?
explain: It cannot help one step ahead. But x may speak to the third series, which speaks to y. Then x helps from two steps ahead on.

=== multi | var-granger-forecasting-08 | What the finding lets you say
skills: var.granger-forecasting
minutes: 4
level: advanced

On fifty years of data the interest rate Granger-causes growth, p = 0.001. The finding survives without the wildest years. Which of these may you write? Choose every one that holds.

- [x] In these fifty years the past of the rate carried news about growth beyond growth's own past. :: That is the test in words.
- [ ] A forecaster should add the rate to the model for growth. :: Its coefficients have to be estimated first, and the relation may have ended. Only a contest on later data can tell.
- [x] The verdict could change if another series were added. :: That series may carry the same news, and then the rate falls silent.
- [ ] Growth does not Granger-cause the rate. :: That is another test, and both can hold.
- [ ] A rise in the rate will change growth. :: The test compares forecasts. It does not push anything.
hint: Two of them follow from the definition. The others promise a cause or a future.
explain: Granger causality is a statement about one record, one system and one set of forecasts. It says nothing about pushes and little about next year.
