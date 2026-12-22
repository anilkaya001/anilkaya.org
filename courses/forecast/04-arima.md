---
course: forecast
module: arima
title: 4 · ARIMA, and how wide a promise must be
summary: One decision, how often to difference, settles what a forecast says about the far future. No interval tells you so.
---

=== read | forecast-arima-guide | What plus or minus two leaves out
skills: forecast.arima, forecast.arma
minutes: 11
level: applied
figure: forecast/fan

It is the spring of 1993, and three-month Treasury bills pay 2.9 %. Three forecasters look at the same 34 years of data. They fit the same kind of model by the same method. They differ in one decision, made in a second: how often they difference the series first.

| Differences taken | Next quarter, 95 % interval | Five years on, 95 % interval |
|---|---|---|
| None | 3.1 (1.2 to 5.1) | 5.4 (0.0 to 10.8) |
| One | 2.9 (0.9 to 4.9) | 2.9 (−5.9 to 11.7) |
| Two | 2.9 (0.2 to 5.5) | 0.9 (−101 to 103) |

For the next quarter the choice hardly matters. For 1998 nothing else matters. And each of the three intervals calls itself 95 %. None of them mentions the other two.

An interval says how much chance is still to come *if the model is right*. Whether it is right is not in the number.

::: statement ARIMA and the width of its forecast
A series is ARIMA$(p,d,q)$ if its $d$-th difference is a stationary [ARMA](/lab/univariate-time-series-forecasting/#forecast-arma-guide) series. Let $\psi_j$ be what a shock of size 1 still adds to the series $j$ periods later, with $\psi_0 = 1$. If the shocks $\varepsilon_t$ are independent with variance $\sigma^2$ and the model is known, the forecast $h$ steps ahead misses by

$$ {#eq:ahead}
\begin{aligned}
y_{t+h} - \hat y_{t+h} &= \sum_{j=0}^{h-1}\psi_j\,\varepsilon_{t+h-j}, \\
\Var(y_{t+h} - \hat y_{t+h}) &= \sigma^2\sum_{j=0}^{h-1}\psi_j^2 .
\end{aligned}
$$

With $d = 0$ the $\psi_j$ die out and the width levels off. With $d = 1$ they settle at a constant, in general not zero, and the width grows like $\sqrt h$. With $d = 2$ they grow like $j$, and the width grows like $h^{3/2}$.
:::

So $d$ is a belief about one thing: **how long does a shock last?** For a while, for ever, or for ever and growing. The picture shows the first answer: lift today's value, and the forecast still goes home. A forecaster who takes no difference expects the rate to return to its average of six. With one difference, today's level is as good a guess as any. With two, today's slope goes on.

::: proof Sums of shocks
Write $y_{t+h}$ in terms of the shocks. The ones after $t$ enter with the weights $\psi_0, \dots, \psi_{h-1}$, by the definition of $\psi_j$. The best forecast replaces them by their mean, zero, and keeps the rest. The difference is [eq:ahead]. Independent shocks add their variances.

For the three cases let $\psi_j^*$ be the weights of the differenced series. They die out geometrically. A level is the sum of its changes, so a shock leaves $\psi_0^* + \dots + \psi_j^*$ in the level after $j$ periods. That sum settles at a constant $c$, and the sum of $h$ terms near $c^2$ grows like $h$. Difference twice and you sum twice: the weights grow like $cj$, and $\sum_{j<h} j^2$ is about $h^3/3$.
:::

## Four things the interval does not know

[eq:ahead] counts the shocks to come. It leaves out:

1. **The estimates.** The coefficients come from one record. Take the right model, an AR(1) with $\phi = 0.9$, and learn it from 60 simulated quarters. The 95 % interval then holds 94 % of the time one step ahead, and 84 % twenty steps ahead.
2. **The choice of the model.** The table above shows what it is worth.
3. **The shape of the shocks.** Twice the standard deviation is 95 % for a normal law.
4. **The world.** It may stop being the one that made the data.

The estimates can be repaired by a formula or by simulation. The choice of the model cannot. Chatfield warned in 1993 that ranges tend to be too narrow in practice. When a series is nearly without a home, he wrote, the difference between a model that comes home and one that does not is critical [@chatfield1993]. Those are the first two rows of the table.

::: pitfall The scar of one difference too many
"Difference until it looks stationary" sounds safe. But differencing noise makes new noise. If $x_t$ has no memory, $x_t - x_{t-1}$ has twice its variance and an autocorrelation of $-\tfrac12$ at lag one. So a strong negative first autocorrelation after differencing is a scar. The bill rate has 0.94 in levels, 0.04 after one difference and −0.39 after two. The second difference was one too many.
:::

::: aside The rule with a single number
**Exponential smoothing** is an old rule that is still hard to beat. After every value, correct the last forecast by a share $a$ of its miss:

$$
\hat y_{t+1} = \hat y_t + a\,(y_t - \hat y_t).
$$

In the words of this lesson that is one difference and one moving-average term, with $\theta = a - 1$. A shock of size 1 leaves $a$ in the level for ever. Muth showed in 1960 that it is the best forecast for a level that wanders and is read with an error [@muth1960]. The [filter for a hidden level](/lab/cointegration-vecm-state-space/#coint-state-space-guide) ends at the same rule. Smoothing will be the one to beat in [module 6](/lab/univariate-time-series-forecasting/#forecast-comparison-race).
:::

::: aside Step by step, or in one leap
There are two ways to forecast a year ahead. **Iterated**: fit the model for one quarter and run it forwards four times. **Direct**: regress the value a year later on what is known today. The first uses the data better if the model is right. The second does not carry the model's mistakes through four steps.

Marcellino, Stock and Watson tried both on some 170 monthly series of the American economy. The iterated forecasts were usually better, and their lead grew with the horizon [@marcellino2006]. On the four series of module 2 the two differ by less than 5 %. The same choice returns with [local projections](/lab/vector-autoregression/#var-projections-idea).
:::

::: practice Before you print a range
- Name the horizon first. One step ahead, do not lose sleep over $d$.
- For a far horizon, print the forecasts for both values of $d$ that you could defend.
- Count on a [rolling origin](/lab/univariate-time-series-forecasting/#forecast-evaluation-guide) how often your range held, at the horizon you care about.
- Ask the same four questions of every range you meet. The [page of a name](/flows/ticker/) in Flows, for instance, draws the range that its options pay for.
- Write: "The interval assumes one difference. Without it the range is 0 to 11 %."
:::

Can the data not choose $d$? They try, with a [unit-root test](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide). In 1993 its verdict was a p-value of 0.33: a return to the average could not be shown, and it could not be excluded either. For horizons of decades, Müller and Watson build ranges that hold for a whole family of long-run behaviours instead of one [@mueller2016]. A range that must hold in many worlds is wider than one made for a single world. The extra width is what the single model kept to itself.

```python check
import numpy as np
import statsmodels.api as sm
from statsmodels.tsa.stattools import adfuller
d = sm.datasets.macrodata.load_pandas().data
rate = d["tbilrate"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
def fan(y, d, h=20):
    w, p = np.diff(y, d), 2 if d == 0 else 1
    X = [w[p-k:len(w)-k] for k in range(1, p + 1)]
    X = np.column_stack(X + ([np.ones(len(w) - p)] if d == 0 else []))
    b = np.linalg.lstsq(X, w[p:], rcond=None)[0]
    e = w[p:] - X @ b
    s, c = np.sqrt(e @ e/(len(e) - len(b))), b[p] if d == 0 else 0.0
    path, psi = list(w), [0.0]*(p - 1) + [1.0]
    for _ in range(h):
        path.append(c + sum(b[k]*path[-1-k] for k in range(p)))
        psi.append(sum(b[k]*psi[-1-k] for k in range(p)))
    f, psi = np.array(path[len(w):]), np.array(psi[p-1:p-1+h])
    for k in range(d, 0, -1):
        f = np.diff(y, k - 1)[-1] + np.cumsum(f)
        psi = np.cumsum(psi)
    return f, 1.96*s*np.sqrt(np.cumsum(psi**2))
k = int(np.argmin(abs(when - 1993))) + 1
assert round(rate[k-1], 1) == 2.9 and 5.9 < rate[:k].mean() < 6.5
told = [((3.1, 1.2, 5.1), (5.4, 0.0, 10.8)), ((2.9, 0.9, 4.9), (2.9, -5.9, 11.7)),
        ((2.9, 0.2, 5.5), (0.9, -101, 103))]
for order, (near, far) in enumerate(told):
    f, w = fan(rate[:k], order)
    a = f[0], f[0] - w[0], f[0] + w[0]
    b = f[-1], f[-1] - w[-1], f[-1] + w[-1]
    assert np.allclose(a, near, atol=0.051), (order, a)
    assert np.allclose(b, far, atol=0.051 if order < 2 else 0.6), (order, b)
assert round(adfuller(rate[:k], maxlag=4, autolag=None)[1], 2) == 0.33
def first(x):
    u = x - x.mean()
    return u[1:] @ u[:-1]/(u @ u)
got = [round(first(np.diff(rate, j)), 2) for j in range(3)]
assert got == [0.94, 0.04, -0.39], got
rng = np.random.default_rng(2)
R, n, H = 6000, 60, 20
e, y = rng.normal(size=(R, n + H + 60)), np.zeros((R, n + H + 60))
for t in range(1, n + H + 60):
    y[:, t] = 0.9*y[:, t-1] + e[:, t]
y = y[:, 60:]
a, z = y[:, :n-1], y[:, 1:n]
da, dz = a - a.mean(1, keepdims=True), z - z.mean(1, keepdims=True)
b = (da*dz).sum(1)/(da**2).sum(1)
c = z.mean(1) - b*a.mean(1)
s = np.sqrt(((dz - b[:, None]*da)**2).sum(1)/(n - 3))
f, v, held = y[:, n-1], 0.0, []
for h in range(1, H + 1):
    f, v = c + b*f, v + b**(2*h - 2)
    held.append(np.mean(np.abs(y[:, n+h-1] - f) < 1.96*s*np.sqrt(v)))
assert abs(held[0] - 0.94) < 0.012 and abs(held[-1] - 0.84) < 0.015, held
# smoothing with share a is one difference and theta = a - 1
def smooth(z, a):
    f = np.full_like(z, z[0])
    for t in range(1, len(z)):
        f[t] = f[t-1] + a*(z[t-1] - f[t-1])
    return f
z = np.cumsum(rng.normal(size=300))
f, last, g = smooth(z, 0.4), 0.0, [z[0]]
for t in range(299):
    # the forecast of an ARIMA(0,1,1): today's value plus theta times the shock
    last = z[t] - g[-1]
    g.append(z[t] - 0.6*last)
assert np.allclose(f, g)
# a level that wanders, read with an error: the best share is the filter's
level = np.cumsum(rng.normal(size=(20000, 40)), 0)
read = level + 2*rng.normal(size=level.shape)
gain = (-0.25 + np.sqrt(0.25**2 + 4*0.25))/2
shares = np.arange(0.2, 0.62, 0.02)
cost = [np.mean((read[200:] - smooth(read, a)[200:])**2) for a in shares]
assert abs(shares[np.argmin(cost)] - gain) < 0.025, (shares[np.argmin(cost)], gain)
# a year ahead with four lags: iterated against direct
four = [d["infl"], 400*np.log(d["realgdp"]).diff(), d["tbilrate"], d["unemp"]]
for x in four:
    x, miss = x.to_numpy()[1:], []
    for t in range(int(np.argmin(abs(when[1:] - 1975))), len(x) - 3):
        lag = [x[4-k:len(x)-k] for k in range(1, 5)]
        X = np.column_stack([np.ones(len(x) - 4)] + lag)
        one = np.linalg.lstsq(X[:t-4], x[4:t], rcond=None)[0]
        leap = np.linalg.lstsq(X[:t-7], x[7:t], rcond=None)[0]
        past = list(x[:t])
        for _ in range(4):
            past.append(one @ np.r_[1, past[:-5:-1]])
        miss.append([x[t+3] - past[-1], x[t+3] - leap @ np.r_[1, x[t-4:t][::-1]]])
    a, b = np.sqrt(np.mean(np.square(miss), 0))
    assert abs(b/a - 1) < 0.05, (a, b)
```

=== interactive | forecast-arima-lab | One past, three futures
skills: forecast.arima
minutes: 7
level: applied
param: year | You stand in the first quarter of | 1970 to 2004 by 1 | 1993
param: d | Differences taken | 0 to 2 by 1 | 0

The three-month bill rate, seen from the year you choose. The model learns from everything before that point. The shaded range is its 95 % interval for the next five years, and the thin line is what came.

Stay in 1993 and change the number of differences. Then go to 1975, when bills paid 5.5 %. Which of the three was ready for what followed?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

year, d, h = {{year}}, int({{d}}), 20
data = sm.datasets.macrodata.load_pandas().data
rate = data["tbilrate"].to_numpy()
when = (data["year"] + (data["quarter"] - 1)/4).to_numpy()
t = int(np.argmin(abs(when - year))) + 1
past = rate[:t]

# an autoregression in the d-th difference; a mean only when d = 0
w, lags = np.diff(past, d), 2 if d == 0 else 1
X = [w[lags-k:len(w)-k] for k in range(1, lags + 1)]
if d == 0:
    X.append(np.ones(len(w) - lags))
X = np.column_stack(X)
b = np.linalg.lstsq(X, w[lags:], rcond=None)[0]
miss = w[lags:] - X @ b
s = np.sqrt(miss @ miss/(len(miss) - len(b)))

path, psi = list(w), [0.0]*(lags - 1) + [1.0]
for _ in range(h):
    path.append((b[lags] if d == 0 else 0)
                + sum(b[k]*path[-1-k] for k in range(lags)))
    psi.append(sum(b[k]*psi[-1-k] for k in range(lags)))
f, psi = np.array(path[len(w):]), np.array(psi[lags-1:lags-1+h])
# sum the changes back to levels
for k in range(d, 0, -1):
    f = np.diff(past, k - 1)[-1] + np.cumsum(f)
    psi = np.cumsum(psi)
half = 1.96*s*np.sqrt(np.cumsum(psi**2))

then = when[t-1] + np.arange(1, h + 1)/4
came = rate[t:t+h]
held = np.mean(np.abs(came - f[:len(came)]) < half[:len(came)])
for name, j in [("next quarter", 0), ("in five years", -1)]:
    low, high = f[j] - half[j], f[j] + half[j]
    print(f"{name} {f[j]:.1f}  ({low:.1f} to {high:.1f}), "
          f"came {came[j]:.1f}")
print(f"the range held {held:.0%} of the twenty quarters")

plt.figure(figsize=(6, 3.7))
seen = slice(max(0, t - 40), t)
plt.plot(when[seen], rate[seen], color="C0")
plt.fill_between(then, f - half, f + half, color="C1", alpha=0.25, lw=0)
plt.plot(then, f, color="C1", label="forecast")
plt.plot(then[:len(came)], came, color="C2", lw=1, label="what came")
plt.xticks(range(year - 10, year + 6, 5))
plt.ylim(-12, 28)
plt.ylabel("three-month bill rate, %")
plt.legend()
```

In 1975 the first two see less than 5 % five years on. It came at 13.8 %, outside both of their intervals. The third interval holds it, because it had said "somewhere between −77 and 33".

An interval that never fails says nothing. The skill lies in being narrow and right, and the last module of this course puts a price on both.

```python check
def seen_from(year, d):
    t = int(np.argmin(abs(when - year))) + 1
    w, lags = np.diff(rate[:t], d), 2 if d == 0 else 1
    X = [w[lags-k:len(w)-k] for k in range(1, lags + 1)]
    X = np.column_stack(X + ([np.ones(len(w) - lags)] if d == 0 else []))
    b = np.linalg.lstsq(X, w[lags:], rcond=None)[0]
    e = w[lags:] - X @ b
    s = np.sqrt(e @ e/(len(e) - len(b)))
    path, psi = list(w), [0.0]*(lags - 1) + [1.0]
    for _ in range(20):
        path.append((b[lags] if d == 0 else 0)
                    + sum(b[k]*path[-1-k] for k in range(lags)))
        psi.append(sum(b[k]*psi[-1-k] for k in range(lags)))
    f, psi = np.array(path[len(w):]), np.array(psi[lags-1:lags+19])
    for k in range(d, 0, -1):
        f = np.diff(rate[:t], k - 1)[-1] + np.cumsum(f)
        psi = np.cumsum(psi)
    half = 1.96*s*np.sqrt(np.cumsum(psi**2))
    return rate[t+19], f[-1] - half[-1], f[-1] + half[-1], f[-1], rate[t-1]
out = np.array([seen_from(1975, d) for d in range(3)])
assert round(out[0, 4], 1) == 5.5 and round(out[0, 0], 1) == 13.8
assert (out[:2, 3] > 4.4).all() and (out[:2, 3] < 5).all()
assert (out[:2, 2] < 13).all()
assert abs(out[2, 1] + 77) < 0.5 and abs(out[2, 2] - 33) < 0.5, out[2]
```

=== code | forecast-arima-worked | Ten years of air, by a model with two numbers
skills: forecast.arima
minutes: 12
level: applied

The air above Mauna Loa in Hawaii holds more carbon dioxide every year, and it breathes: up in winter, down in summer. A model by Box and Jenkins with only two coefficients handles both. Take the difference to the month before, then to the same month last year. What is left is a moving average of the shocks at lags 1 and 12. It is called the airline model, after the passengers on whom it was first used.

The code writes it out in numpy. It stands at the end of 1991 and forecasts 120 months. How many of them will fall outside the 95 % interval? Six would be right.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.optimize import minimize
from scipy.signal import lfilter

# monthly means; five missing months are drawn in with a straight line
co2 = sm.datasets.co2.load_pandas().data["co2"]
co2 = co2.resample("MS").mean().interpolate()
y, when = co2.to_numpy(), co2.index.year + (co2.index.month - 1)/12

def twelve(first, twelfth):
    # (1 + first*L)(1 + twelfth*L^12) as a list of weights
    return np.convolve([1, first], np.r_[1, np.zeros(11), twelfth])

# both differences, as one filter
ar = twelve(-1, -1)

def fit(y):
    w = np.diff(y[12:] - y[:-12])
    shocks = lambda b: lfilter([1], twelve(*b), w)
    best = minimize(lambda b: np.sum(shocks(b)**2), [-0.4, -0.8],
                    bounds=[(-0.99, 0.99)]*2).x
    e = shocks(best)
    return best, e, np.sqrt(e @ e/(len(e) - 2))

def forecast(y, h):
    b, e, s = fit(y)
    ma, y, e = twelve(*b), list(y), list(np.r_[np.zeros(13), e])
    for _ in range(h):
        # past values and past shocks, by the model's own recursion
        y.append(np.dot(ma[1:], e[:-14:-1]) - np.dot(ar[1:], y[:-14:-1]))
        e.append(0.0)
    psi = lfilter(ma, ar, np.r_[1, np.zeros(h - 1)])
    return np.array(y[-h:]), 1.96*s*np.sqrt(np.cumsum(psi**2)), b

t = int(np.sum(when < 1992))
f, half, b = forecast(y[:t], 120)
came = y[t:t + 120]
print(f"theta at lag 1 {b[0]:.2f}, at lag 12 {b[1]:.2f}")
print(f"root of the mean squared error {np.sqrt(np.mean((came-f)**2)):.1f}")
print(f"outside the 95 % interval: {np.sum(abs(came - f) > half)} of 120")
print(f"ten years on: {f[-1]:.0f} plus or minus {half[-1]:.0f}")
print(f"and there came {came[-1]:.0f}")

plt.figure(figsize=(6, 3.7))
plt.fill_between(when[t:], f - half, f + half, color="C1",
                 alpha=0.25, lw=0)
plt.plot(when[t - 60:], y[t - 60:], color="C0", label="measured")
plt.plot(when[t:], f, color="C1", lw=1, label="forecast from 1991")
plt.xticks(range(1988, 2003, 4))
plt.ylabel("carbon dioxide, parts per million")
plt.legend(loc="upper left")
```

None. The forecast misses by 1.2 parts per million, about as little as the [pencil of module 1](/lab/univariate-time-series-forecasting/#forecast-transformations-guide). The interval is far too wide. After ten years it allows 12 parts per million in either direction, and the miss was 2.

Two differences say that the yearly rise itself wanders, with shocks that last for ever. On this record it wandered far less than the model allows. Start the same exercise every three months from 1969 on, and the ten-year interval held all 92 times. So an interval can be wrong in both directions, and neither shows in a single forecast.

```python check
assert abs(b[0] + 0.39) < 0.01 and abs(b[1] + 0.67) < 0.01
assert np.sum(abs(came - f) > half) == 0 and round(half[-1]) == 12
assert round(np.sqrt(np.mean((came - f)**2)), 1) == 1.2
assert round(came[-1] - f[-1]) == 2 and round(came[-1]) == 371
held = []
for o in range(132, len(y) - 119, 3):
    g, w, _ = forecast(y[:o], 120)
    held.append(abs(y[o + 119] - g[-1]) < w[-1])
assert len(held) == 92 and all(held), (len(held), sum(held))
```

=== codechallenge | forecast-arima-challenge | How long does a shock last?
skills: forecast.arima
minutes: 13
level: applied

Write `weights(ar, ma, d, h)`: the first `h` weights $\psi_j$ of an ARIMA model, starting with 1. First those of the ARMA part, by the recursion

$$
\psi_j = \theta_j + \sum_{i=1}^{\min(j,\,p)}\phi_i\,\psi_{j-i}, \qquad \psi_0 = 1,
$$

with $\theta_j = 0$ beyond the last moving-average term. Then sum them up $d$ times. Then `half(ar, ma, d, h, s)` gives the half width of the 95 % interval at every horizon up to `h`.

```python starter
import numpy as np

def weights(ar, ma, d, h):
    psi = np.zeros(h)
    psi[0] = 1
    for j in range(1, h):
        psi[j] = ...
    for _ in range(d):
        psi = ...
    return psi

def half(ar, ma, d, h, s=1.0):
    return ...

models = {
    "comes back":       ([0.9], [], 0),
    "stays":            ([], [], 1),
    "smoothing, 0.3":   ([], [-0.7], 1),
    "keeps its slope":  ([], [], 2),
}
```

```python tests
from statsmodels.tsa.arima_process import arma2ma
right = arma2ma([1, -1.2, 0.5], [1, 0.4, 0.3], 12)
got = weights([1.2, -0.5], [0.4, 0.3], 0, 12)
assert np.allclose(got, right), "the ARMA weights, by the recursion"
assert np.allclose(weights([1.2, -0.5], [0.4, 0.3], 2, 12),
                   np.cumsum(np.cumsum(right))), "sum them up d times"
assert np.allclose(half([], [], 1, 9, 2.0),
                   1.96*2*np.sqrt(np.arange(1, 10))), \
    "1.96 times s times the root of the summed squares"
print("half width, in spreads of one shock")
print("steps ahead         1     4    20    80")
for name, (ar, ma, d) in models.items():
    w = half(ar, ma, d, 80)
    row = "".join(f"{w[k-1]:6.1f}" for k in (1, 4, 20, 80))
    print(f"{name:15s}" + row)
```

```python solution
import numpy as np

def weights(ar, ma, d, h):
    psi = np.zeros(h)
    psi[0] = 1
    for j in range(1, h):
        psi[j] = ma[j-1] if j <= len(ma) else 0
        for i in range(1, min(j, len(ar)) + 1):
            psi[j] += ar[i-1]*psi[j-i]
    for _ in range(d):
        psi = np.cumsum(psi)
    return psi

def half(ar, ma, d, h, s=1.0):
    return 1.96*s*np.sqrt(np.cumsum(weights(ar, ma, d, h)**2))

models = {
    "comes back":       ([0.9], [], 0),
    "stays":            ([], [], 1),
    "smoothing, 0.3":   ([], [-0.7], 1),
    "keeps its slope":  ([], [], 2),
}
```

hint: Python counts from 0, so $\theta_j$ is `ma[j-1]` if `j <= len(ma)`, and $\phi_i$ is `ar[i-1]`.
hint: `np.cumsum(psi)` turns the weights of a change into the weights of a level.
hint: `np.cumsum(psi**2)` holds the variance at every horizon.
success: One step ahead the four models agree to the last digit. Eighty steps ahead the widest range is 180 times the narrowest.

```python check
import numpy as np
back, slope = 0.9**np.arange(80), np.arange(1.0, 81)
assert round(np.sqrt((slope @ slope)/(back @ back)), -1) == 180
```

=== case | forecast-arima-case | Differenced until it looked right
skills: forecast.arima
minutes: 8
level: applied

A supermarket forecasts its weekly sales of oranges for the next half year. The analyst writes: "I differenced until the series looked stationary. Two differences were enough." Three years of weekly data stand behind this table.

| Series | Variance | First autocorrelation |
|---|---|---|
| Sales | 412 | 0.96 |
| Differenced once | 31 | 0.05 |
| Differenced twice | 59 | −0.47 |

step: Which row would you model?
- [ ] The last one, which looks the most random. :: Its autocorrelation of −0.47 is not random at all. It is the largest pattern after the first row.
- [ ] The first one, because differencing loses information. :: At 0.96 you could defend it for a long horizon. Yet the second row is the plain reading.
- [x] The second one. :: The variance has fallen to its lowest and almost nothing is left to explain.
- [ ] A fourth one, differenced three times. :: That would add another scar on top of the last.
explain: One difference took out the wandering level. The next one had nothing left to take out.

step: What does −0.47 tell you?
- [x] The second difference was not needed. :: Differencing pure noise leaves exactly −0.5, and the variance doubles, as from 31 to 59.
- [ ] High sales in one week cause low sales in the next. :: The weekly changes have an autocorrelation of 0.05. No such swing is in the sales.
- [ ] The series needs a seasonal term. :: Seasons show at the lag of the season and not at the first.
- [ ] The sample is too small. :: With 150 weeks the standard error is about 0.08.
explain: A variance that doubles and an autocorrelation near −0.5 are the two halves of one scar.

step: The analyst keeps two differences, "to be safe". What happens to the forecast for week 26?
- [ ] Nothing much, since one difference more is harmless. :: One step ahead that is nearly true. Not at 26.
- [x] It follows the last week's slope, in a range many times too wide. :: With two differences the last change goes on for ever, and the width grows like the horizon to the power 1.5.
- [ ] It returns to the average of the three years. :: That is what no difference at all would say.
explain: Too many differences do not make a forecast careful. They make it follow the last wiggle and then admit that it could be anywhere.

```python check
import numpy as np
rng = np.random.default_rng(1)
step = rng.normal(size=400000)*31**0.5
twice = np.diff(step)
assert abs(twice.var()/step.var() - 2) < 0.02
assert abs(np.corrcoef(twice[1:], twice[:-1])[0, 1] + 0.5) < 0.005
assert abs(1/150**0.5 - 0.08) < 0.003
h = np.arange(1, 27)
one, two = np.sqrt(26), np.sqrt(np.sum(h**2.0))
assert two/one > 10
```

=== match | forecast-arima-match | What each model says about the far future
skills: forecast.arima
minutes: 6
level: applied

Ask each model for a forecast ten years ahead. Match it with its answer.

No difference, with a mean => Back to the average, in a range that stops growing
One difference, no constant => Where it stands today, give or take the root of the horizon
One difference, with a constant => Along the average slope of the whole record
Two differences => Along the slope of the last step, in a range that explodes
One seasonal difference => The same months as last year, once more

=== quiz | forecast-arima-checkpoint | A coefficient of −0.98
skills: forecast.arma, forecast.arima
minutes: 4
level: applied
variant: forecast-arima-checkpoint-v1

You difference the monthly output of a mine once and fit a moving average of order one. The software reports a coefficient of −0.98 with a standard error of 0.02. What does it tell you?

- [ ] The shocks have a strong memory, so the series can be forecast well. :: A moving average of order one forgets everything after one month.
- [ ] The series needs a second difference. :: Then the differenced series would still wander. A coefficient near −1 says the opposite.
- [ ] The estimate failed, since a coefficient that near −1 is impossible. :: It is possible, and it is the signature of one difference too many.
- [x] The difference was probably not needed. :: The moving average is undoing it: $x_t - 0.98\,x_{t-1}$ is what differencing makes of noise.

hint: Take a series without memory and difference it. What is the result, written as a moving average?
explain: If $y_t = \mu + \varepsilon_t$, then $y_t - y_{t-1} = \varepsilon_t - \varepsilon_{t-1}$, a moving average with coefficient −1. An estimate next to −1 says that you took a difference and the model gave it back.
