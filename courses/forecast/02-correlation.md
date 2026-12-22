---
course: forecast
module: correlation
title: 2 · Autocorrelation, and what memory costs
summary: Measure what a series remembers. The same memory that helps a forecast makes a long record short.
---

=== read | forecast-correlation-guide | Fifty years of data, worth six numbers
skills: forecast.univariate-stationarity, forecast.acf-pacf
minutes: 10
level: core
figure: forecast/memory

For fifty years the American three-month interest rate was written down every quarter. That makes 202 numbers, and their average is 5.3 %. How closely do they pin down the level around which the rate moves?

The formula of a first course divides the spread, 2.8 points, by the root of 202. It says: to 0.2 points. The honest figure is 1.1. For this question the 202 quarters are worth about six.

The same rate is easy to forecast. Last quarter's value explains 89 % of its variance. Put four series of the same length side by side, and the two facts travel together.

| 202 quarters, United States | Last quarter explains | Worth for the average |
|---|---|---|
| Growth of output | 9 % | 108 |
| Inflation | 41 % | 44 |
| Three-month rate | 89 % | 6 |
| Unemployment | 91 % | 5 |

**What makes tomorrow easy to guess makes the past repeat itself.** A quarter that you could have guessed has told you little that was new.

## One number for each distance

You see each quarter once. To speak of the correlation between quarters four apart, all such pairs must have something in common. That is an assumption, and it has a name.

::: statement What memory costs, and what it gives
A series is **stationary** if its mean, its variance and the covariance of $y_t$ with $y_{t-k}$ are the same at every date $t$. Call that covariance $\gamma_k$, so that $\gamma_0$ is the variance. The **autocorrelation** at lag $k$ is $\rho_k = \gamma_k/\gamma_0$. In a stationary series the average of $T$ values has the variance

$$ {#eq:worth}
\Var(\bar y) = \frac{\gamma_0}{T}\Bigl[1 + 2\sum_{k=1}^{T-1}\Bigl(1 - \frac kT\Bigr)\rho_k\Bigr].
$$

The best linear forecast from the last $p$ values leaves this share of the variance unexplained:

$$ {#eq:left}
(1-\alpha_1^2)(1-\alpha_2^2)\cdots(1-\alpha_p^2).
$$

Here $\alpha_k$ is the **partial autocorrelation**: the correlation of $y_t$ with $y_{t-k}$ once the values between them have explained their part of both.
:::

The first formula is the cost. Without memory the bracket is one. Now let each quarter keep the share $\phi$ of the last deviation and add a new shock. Then $\rho_k = \phi^k$, the smooth curve in the picture. In a long record the bracket comes to $(1+\phi)/(1-\phi)$. So $T$ quarters are worth $T(1-\phi)/(1+\phi)$ independent ones [@bayley1946]. With $\phi = 0.94$ that is six. The last column of the table is this rule, with the first autocorrelation in the place of $\phi$.

The second is the gift. Nothing stands between neighbours, so $\alpha_1 = \rho_1$, and yesterday alone explains $\rho_1^2$. Each further lag takes its share of what is left. The two lists answer two questions. All the $\rho_k$ together, the **autocorrelation function** or ACF, say how alike two dates are. All the $\alpha_k$, the **partial autocorrelation function** or PACF, say what one more lag would add.

::: proof Count the pairs, then add one lag at a time
**The average.** The variance of a sum is the sum of all covariances. Among $T$ values there are $T$ pairs of a value with itself, and $T-k$ pairs at distance $k$, each met twice. Divide by $T^2$ and take $\gamma_0/T$ out. If $\rho_k = \phi^k$, the sum tends to $\phi/(1-\phi)$, and $1 + 2\phi/(1-\phi) = (1+\phi)/(1-\phi)$.

**The forecast.** Start from no lag at all: the variance is $\gamma_0$. Suppose $p-1$ lags are in. Let $u$ be what they leave of $y_t$, and $w$ what they leave of $y_{t-p}$. Adding $y_{t-p}$ to the forecast is the same as adding $w$, because the rest of $y_{t-p}$ [was in already](/lab/ordinary-least-squares/#ols-controls-leftover). The best coefficient on $w$ is $\Cov(u,w)/\Var(w)$, and the variance of the error falls to

$$
\Var(u) - \frac{\Cov(u,w)^2}{\Var(w)} = \Var(u)\,(1-\alpha_p^2).
$$

In a stationary series the covariances read the same forwards and backwards, so $\Var(w) = \Var(u)$. That makes the coefficient of the last lag equal to $\alpha_p$ itself. So you can read partial autocorrelations off regressions: take the last coefficient of each.
:::

::: pitfall Your record forgets faster than the truth
The sample puts the average in place of the mean. Its autocorrelation $r_k$ is the sum of the products $(y_t-\bar y)(y_{t-k}-\bar y)$, divided by the sum of the squares. Added up over all lags, these numbers give exactly $-\tfrac12$, whatever the series.

The reason fits in one line. Deviations from an average add up to zero, and the square of that sum holds every product twice. So whatever stands above zero at short lags is paid back at long ones. The interest rate turns negative at lag 46. That is arithmetic, not a cycle.

In records of 50 with $\phi = 0.9$, the true autocorrelation at lag 5 is 0.59. The sample shows 0.27 on average. This bias has been known since the 1950s [@marriott1954], and it means that six was a generous count.
:::

The same shortage fools you with two series. Take two random walks of 120 months that have nothing to do with each other. Their correlation lies beyond ±0.5 in 40 of 100 pairs. Let both rise gently, by a fifth of their monthly spread, and it lies beyond 0.9 in 30 of 100. The course on [cointegration](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide) is about telling such pairs from real ones.

::: practice Before you trust an average or a spike
- Give the average of a series an error that [allows for its memory](/lab/ordinary-least-squares/#ols-robust-memory). At $\phi = 0.94$ the simple 95 % interval holds the true level in 26 of 100 records.
- Draw a band of $\pm 1.96/\sqrt T$ around zero into the ACF, and read it for what it is: the range of a series without memory. One lag in twenty leaves it by chance.
- The band also supposes that shocks are equally large at all times. Daily returns are not like that, and the usual tests then find memory where none is. Robust versions exist [@dalla2020].
:::

One limit remains. All of this takes for granted that the rate has a level to come back to. If it has none, no number of quarters will find it. [Module 4](/lab/univariate-time-series-forecasting/#forecast-arima-guide) shows what depends on the answer.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
S = {"growth": 100*np.log(d["realgdp"]).diff().to_numpy()[1:]}
for k in ("infl", "tbilrate", "unemp"):
    S[k] = d[k].to_numpy()[1:]
def r(x, k):
    u = x - x.mean()
    return u[k:] @ u[:len(u) - k]/(u @ u)
told = {"growth": (0.09, 108), "infl": (0.41, 44),
        "tbilrate": (0.89, 6), "unemp": (0.91, 5)}
for k, (share, worth) in told.items():
    a, T = r(S[k], 1), len(S[k])
    assert T == 202 and round(a*a, 2) == share, (k, a*a)
    assert round(T*(1 - a)/(1 + a)) == worth, (k, T*(1 - a)/(1 + a))
x = S["tbilrate"]
a = r(x, 1)
s, n = x.std(ddof=1), 202*(1 - a)/(1 + a)
assert round(x.mean(), 1) == 5.3 and round(s, 1) == 2.8
assert round(a, 2) == 0.94
assert round(s/np.sqrt(202), 1) == 0.2 and round(s/np.sqrt(n), 1) == 1.1
every = np.array([r(x, k) for k in range(1, 202)])
assert abs(every.sum() + 0.5) < 1e-9
assert np.flatnonzero(every < 0)[0] + 1 == 46
rng = np.random.default_rng(1)
def ar(phi, T, R):
    e, y = rng.normal(size=(T + 300, R)), np.zeros((T + 300, R))
    for t in range(1, T + 300):
        y[t] = phi*y[t-1] + e[t]
    return y[300:]
y = ar(0.9, 50, 20000)
u = y - y.mean(0)
r5 = (u[5:]*u[:-5]).sum(0)/(u**2).sum(0)
assert round(0.9**5, 2) == 0.59 and round(r5.mean(), 2) == 0.27
y = ar(0.94, 202, 20000)
z = y.mean(0)/(y.std(0, ddof=1)/np.sqrt(202))
assert abs(np.mean(abs(z) < 1.96) - 0.255) < 0.01
def pairs(rise):
    a = np.cumsum(rng.normal(size=(2, 120, 20000)) + rise, 1)
    a = a - a.mean(1, keepdims=True)
    return (a[0]*a[1]).sum(0)/np.sqrt((a[0]**2).sum(0)*(a[1]**2).sum(0))
assert abs(np.mean(abs(pairs(0)) > 0.5) - 0.40) < 0.01
assert abs(np.mean(pairs(0.2) > 0.9) - 0.30) < 0.012
```

=== interactive | forecast-correlation-lab | Watch a short record forget
skills: forecast.univariate-stationarity, forecast.acf-pacf
minutes: 6
level: core
param: phi | Share of a deviation that is kept, φ | 0 to 0.95 by 0.05 | 0.9
param: T | Length of the record | 25 to 400 by 25 | 50

One true memory, and 400 simulated records of it. The smooth line is the truth: φ to the power of the lag. The shaded range holds eight records in ten, and the dashed line is their average. The dots are a single record, which is all you ever get.

The truth stays above zero for ever. At which lag will the average record cross it?

```python
import numpy as np
import matplotlib.pyplot as plt

phi, T, records = {{phi}}, int({{T}}), 400
rng = np.random.default_rng(4)

# each value keeps the share phi of the last one
shock = rng.normal(size=(T + 200, records))
y = np.zeros_like(shock)
for t in range(1, T + 200):
    y[t] = phi*y[t-1] + shock[t]
y = y[200:]

u = y - y.mean(axis=0)
lags = np.arange(min(T, 31))
r = np.array([(u[k:]*u[:T-k]).sum(axis=0) for k in lags])
r = r/(u**2).sum(axis=0)
truth, usual = phi**lags, r.mean(axis=1)

print(f"{T} values are worth {T*(1 - phi)/(1 + phi):.0f}")
for k in (1, 5, 10, 20):
    print(f"lag {k:2d}: truth {truth[k]:5.2f}, "
          f"average record {usual[k]:5.2f}")

low, high = np.quantile(r, [0.1, 0.9], axis=1)
plt.figure(figsize=(6, 3.7))
plt.fill_between(lags, low, high, color="C0", alpha=0.2, lw=0)
plt.plot(lags, truth, color="C1", label="truth")
plt.plot(lags, usual, "--", color="C2", label="average record")
plt.plot(lags, r[:, 0], ".", color="C0", label="one record")
plt.axhline(0, color="C3", lw=0.8)
plt.xlabel("lag")
plt.ylabel("autocorrelation")
plt.legend()
```

With 50 values the average record reaches zero at lag 10. The truth there is 0.35. Whoever reads the picture will report a memory of ten quarters, and perhaps a swing back after it.

Now stretch the record to 400. The gap closes, but slowly. At φ = 0.95, lag 20 still shows less than the truth.

```python check
def usual_at(phi, T, k):
    e = np.random.default_rng(5).normal(size=(T + 200, 20000))
    y = np.zeros_like(e)
    for t in range(1, T + 200):
        y[t] = phi*y[t-1] + e[t]
    u = y[200:] - y[200:].mean(axis=0)
    return ((u[k:]*u[:T-k]).sum(axis=0)/(u**2).sum(axis=0)).mean()
assert usual_at(0.9, 50, 9) > 0 > usual_at(0.9, 50, 10) > -0.04
assert round(0.9**10, 2) == 0.35
assert usual_at(0.95, 400, 20) < 0.95**20 - 0.08
```

=== code | forecast-correlation-worked | How much past does a wave need?
skills: forecast.acf-pacf
minutes: 10
level: core

People have counted the spots on the sun for centuries. The yearly numbers from 1700 on rise and fall in about eleven years. A year still resembles the year ten years before it, with an autocorrelation of 0.66.

So how many past years does a good forecast of next year need? Write a number down before you run it. The code asks the question lag by lag, by the rule of the first lesson: regress on k past years and look at the last coefficient.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# yearly sunspot numbers, 1700 to 2008
y = sm.datasets.sunspots.load_pandas().data["SUNACTIVITY"]
u = (y - y.mean()).to_numpy()
T, far = len(u), 24
lags = np.arange(1, far + 1)

acf = np.array([u[k:] @ u[:T-k]/(u @ u) for k in lags])

pacf, left = [], []
now = u[far:]
for k in lags:
    past = np.column_stack([u[far-j:T-j] for j in range(1, k + 1)])
    b = np.linalg.lstsq(past, now, rcond=None)[0]
    pacf.append(b[-1])
    left.append(np.mean((now - past @ b)**2)/np.mean(now**2))

print("years back | how alike |  adds | left")
for k in (1, 2, 3, 4, 5, 9, 10, 11):
    print(f"{k:10d} | {acf[k-1]:9.2f} | {pacf[k-1]:5.2f} "
          f"| {left[k-1]:.2f}")

band = 1.96/np.sqrt(T)
plt.figure(figsize=(6, 3.7))
plt.axhspan(-band, band, color="C3", alpha=0.25, lw=0)
plt.vlines(lags, 0, acf, color="C0", lw=3, label="ACF: how alike")
plt.plot(lags, pacf, "o", color="C1", ms=5,
         label="PACF: what one more year adds")
plt.xlabel("years back")
plt.legend()
```

Ten years ago looks like today, and yet it adds nothing once the years between are known. Two years do most of the work: they leave 17 % of the variance. Lags six to nine stand outside the band as well, and cut that to 14 %. All 24 leave 12 %.

A wave needs two numbers to go on: where it stands, and which way it is moving. Last year and the year before hold both. The next module lets this little machine run by itself.

```python check
assert round(acf[9], 2) == 0.66 and abs(pacf[9]) < 0.02
assert [round(100*left[k - 1]) for k in (2, 9, 24)] == [17, 14, 12]
assert all(p > band for p in pacf[5:9])
```

=== codechallenge | forecast-correlation-challenge | Numbers that always add up to minus one half
skills: forecast.acf-pacf, forecast.univariate-stationarity
minutes: 12
level: core

Write two functions. `memory(y)` returns the sample autocorrelations of a series at every lag from 1 to T − 1. `worth(y)` says how many independent values the average of `y` rests on. Suppose for it that each value keeps a share of the last one and adds a shock.

Then feed them four series that have nothing in common: an interest rate, the growth of output, coin tosses and a straight line. The four sums you know by now. Before you look, put the four in order by what they are worth.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
rng = np.random.default_rng(20)
series = {
    "interest rate": d["tbilrate"].to_numpy()[1:],
    "growth": 100*np.diff(np.log(d["realgdp"])),
    "coin tosses": rng.choice([-1.0, 1.0], size=202),
    "straight line": np.arange(202.0),
}

def memory(y):
    u = y - y.mean()
    # r_k for k = 1, 2, ..., T - 1, in this order
    return ...

def worth(y):
    # T (1 - phi)/(1 + phi), with r_1 in the place of phi
    phi = ...
    return ...
```

```python tests
from statsmodels.tsa.stattools import acf
for name, y in series.items():
    T, mine = len(y), np.asarray(memory(y))
    assert mine.shape == (T - 1,), "one number for each lag 1 to T - 1"
    theirs = acf(y, nlags=T - 1, fft=False)[1:]
    assert np.allclose(mine, theirs), f"{name}: divide by all squares"
    n = T*(1 - theirs[0])/(1 + theirs[0])
    assert np.isclose(worth(y), n), f"{name}: look at worth again"
    print(f"{name:13s} sum {mine.sum():.3f}, worth {worth(y):5.1f}")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
rng = np.random.default_rng(20)
series = {
    "interest rate": d["tbilrate"].to_numpy()[1:],
    "growth": 100*np.diff(np.log(d["realgdp"])),
    "coin tosses": rng.choice([-1.0, 1.0], size=202),
    "straight line": np.arange(202.0),
}

def memory(y):
    u = y - y.mean()
    T = len(u)
    return np.array([u[k:] @ u[:T-k] for k in range(1, T)])/(u @ u)

def worth(y):
    phi = memory(y)[0]
    return len(y)*(1 - phi)/(1 + phi)
```

hint: The products at lag k pair `u[k:]` with `u[:T-k]`. There are T − k of them.
hint: Every sum is divided by the same number, `u @ u`, however few products it holds.
hint: `np.array([u[k:] @ u[:T-k] for k in range(1, T)])/(u @ u)`
success: Four worlds, one sum. If your own code ever prints another one, look for the mistake there. And 202 points of a straight line are worth one and a half: after the first two, you could have guessed the rest.

=== case | forecast-correlation-case | Two spikes out of twenty
skills: forecast.acf-pacf, forecast.univariate-stationarity
minutes: 9
level: core

A bakery forecasts its sales every evening. After 400 days somebody checks whether the errors remember anything. A series without memory would stay between −0.098 and 0.098 at 95 lags in a hundred.

| Autocorrelation of the errors | | | | | |
|---|---|---|---|---|---|
| Lags 1 to 5 | 0.04 | −0.02 | 0.05 | 0.01 | −0.06 |
| Lags 6 to 10 | 0.03 | **0.13** | −0.04 | 0.02 | −0.01 |
| Lags 11 to 15 | 0.06 | −0.03 | **−0.11** | 0.05 | 0.00 |
| Lags 16 to 20 | −0.05 | 0.02 | 0.04 | −0.02 | 0.03 |

step: Two lags stand outside: 7 and 13. Which one do you follow up?
- [ ] Both, because each is significant at 5 %. :: Among twenty lags without any memory, at least one stands outside in about 60 of 100 records.
- [ ] Neither, because two out of twenty is what chance gives. :: Chance gives one on average. That excuses a lag without a reason, such as 13. It does not excuse the week.
- [ ] Lag 13, because nobody can explain it. :: Among twenty lags, a spike without a reason is what noise looks like.
- [x] Lag 7, because it is the same weekday. :: You could have named it before you looked. That is one test, planned by the calendar, and its p-value is 0.009.
explain: A reason you had before you saw the picture is worth more than a star you found in it.

step: The Ljung–Box test adds up all twenty lags: Q = 21.8, p = 0.35. Does it clear the forecast?
- [x] No: one real lag drowns among nineteen that hold noise. :: With twenty lags Q must pass 31.4. Lag 7 alone brings 6.9, against a line of 3.8 for one lag.
- [ ] Yes: nothing is left in the errors. :: The test did not find anything. It was asked twenty questions at once and gave one answer.
- [ ] No: the test is only valid for normal errors. :: In 400 days it leans on averages of products, and these are close to normal anyway.
- [ ] Yes, if other numbers of lags agree. :: Lag 7 alone does not agree. More lags hide it better.
explain: A joint test over many lags guards against surprises [@ljung1978]. It has little power against one lag that you suspected.

step: You add last week's error on the same weekday as one more predictor. By how much does the variance of the errors fall?
- [ ] By about 13 %, the size of the spike. :: The spike is a correlation. A predictor explains its square.
- [x] By about 2 %. :: With almost nothing at the lags between, the partial autocorrelation is 0.13 as well, and its square is 0.017.
- [ ] By nothing, because Q was not significant. :: Significance and size are two questions. The lag is probably real, and small.
- [ ] By a half, since weekends sell twice as much. :: Then lag 7 would stand far above 0.13.
explain: Put it in, because it costs one line. A fixed habit of each weekday would be worth more. It would show 0.13 again at lags 14 and 21, and one number for each day would then win all 13 %. Lag 14 shows 0.05.

```python check
import numpy as np
from scipy.stats import chi2, norm
a = [0.04, -0.02, 0.05, 0.01, -0.06, 0.03, 0.13, -0.04, 0.02, -0.01,
     0.06, -0.03, -0.11, 0.05, 0.00, -0.05, 0.02, 0.04, -0.02, 0.03]
a, T, k = np.array(a), 400, np.arange(1, 21)
q = T*(T + 2)*a**2/(T - k)
assert round(q.sum(), 1) == 21.8 and round(chi2.sf(q.sum(), 20), 2) == 0.35
assert round(chi2.ppf(0.95, 20), 1) == 31.4 and round(q[6], 1) == 6.9
assert round(chi2.ppf(0.95, 1), 1) == 3.8
assert round(2*norm.sf(0.13*20), 3) == 0.009
assert round(1.96/20, 3) == 0.098 and round(0.13**2, 3) == 0.017
e = np.random.default_rng(1).normal(size=(6000, T))
u = e - e.mean(1, keepdims=True)
r = np.stack([(u[:, j:]*u[:, :-j]).sum(1) for j in k], 1)
out = abs(r/(u**2).sum(1)[:, None]) > 0.098
assert abs(out.any(1).mean() - 0.60) < 0.025
assert abs(out.sum(1).mean() - 0.95) < 0.05
# the partial autocorrelation at lag 7 by the Durbin recursion
R = np.r_[1, a]
A = R[abs(np.subtract.outer(np.arange(7), np.arange(7)))]
assert abs(np.linalg.solve(A, R[1:8])[-1] - 0.13) < 0.015
```

=== match | forecast-correlation-match | Who left this trace?
skills: forecast.acf-pacf
minutes: 7
level: core

Each line describes the autocorrelations of one series. Match it with the series that leaves such a trace.

The ACF halves from lag to lag, the PACF stops after lag 1 => Half of yesterday's deviation, plus a new shock
The ACF is 0.4 at lag 1, then zero, and the PACF fades => Today's shock, plus half of yesterday's shock
The ACF starts at 0.99 and falls almost in a straight line => Carbon dioxide in the air, month by month for decades
The ACF comes back at lags 12, 24 and 36 => Monthly sales of ice cream around a steady level
The ACF is −0.5 at lag 1 and zero after it => Day-to-day changes of a series that was pure noise
No memory in the series, plenty in its squares => Daily returns on a share, with calm and wild months

```python check
assert abs(0.5/(1 + 0.5**2) - 0.4) < 1e-12
import numpy as np
e = np.diff(np.random.default_rng(2).normal(size=200000))
u = e - e.mean()
assert abs(u[1:] @ u[:-1]/(u @ u) + 0.5) < 0.01
```
