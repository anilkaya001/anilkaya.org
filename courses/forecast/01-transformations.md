---
course: forecast
module: transformations
title: 1 · Transformations, or what stays the same
summary: Find the scale on which the past goes on, forecast there, and bring the answer home.
---

=== read | forecast-transformations-guide | Ten years of air, forecast with a pencil
skills: forecast.series-transformations, forecast.univariate-stationarity
minutes: 10
level: core
figure: forecast/series

It is December 1991. On the slope of Mauna Loa in Hawaii, people have measured the carbon dioxide in the air since 1958. What will they read in each month of the next ten years? Here are four answers that need nothing but a pencil.

| Forecast made in December 1991 | Typical miss over ten years, ppm |
|---|---|
| The average of all the past | 31.3 |
| The last value | 9.9 |
| A straight line, with the usual seasons | 3.9 |
| The same month of the last year, plus the usual yearly rise | 1.1 |

(A typical miss is the root of the average squared error.) All four use the same numbers. They differ in what they take to stay the same. The first says: the level. But the level has been rising for decades. The last says: the rise over a year. **A forecast is always a claim that something will stay as it was.** Your first job is to find out what.

A series whose behaviour does not depend on the date is called **stationary**. ([Module 2](/lab/univariate-time-series-forecasting/#forecast-correlation-guide) gives the exact definition.) The simulated series in the picture is one: it wanders, and it always comes home. Hardly anything worth forecasting is stationary as it comes. So you change the scale until it is, forecast there, and walk back.

::: statement There and back
**There.** Let $y_t = a + bt + s_t + x_t$. The season repeats itself, $s_t = s_{t-12}$, and $x_t$ is stationary. Then the change over twelve months,

$$ {#eq:there}
y_t - y_{t-12} = 12\,b + x_t - x_{t-12},
$$

is stationary, whatever $a$, $b$ and the twelve numbers of the season are.

**Back.** Let the logarithm of $y$ be forecast by $m$, with a normal error of mean 0 and variance $\sigma^2$. Then $e^{m}$ is the median of $y$, and its mean is

$$ {#eq:back}
\E[y] = e^{\,m + \sigma^2/2}.
$$
:::

## The way there

[eq:there] is why the pencil won. You need not know the level, the slope or the season. Subtract the same month of last year. Level and season are gone, and the slope has become a constant. A straight line must estimate them all, and it believes that the air returns to one line for ever.

There is a price. If $x_t$ has no memory, the change over a year has twice its variance. Every transformation throws something away and assumes something. A difference assumes that levels wander. A logarithm assumes that swings grow in step with the level.

## The way home

Forecasts are wanted in dollars, tonnes and people, and not in logarithms. The exponential brings a logarithm back, but it brings back the *median*. High outcomes lie further from the middle than low ones, so the mean is higher.

| Spread σ of the error, in logs | $e^m$ as a share of the mean |
|---|---|
| 0.2 | 98 % |
| 0.4 | 92 % |
| 0.6 | 84 % |
| 0.8 | 73 % |

Which one do you need? For one typical month, take the median. For anything that is added up, take the mean: a year of sales, a chain of shops, a budget. Sums need means.

::: aside The ruler that rewards low forecasts
Many firms judge a forecast by its average miss in per cent of what came. Say 50 when 100 comes, and you miss by 50 %. Say 100 when 50 comes, and you miss by 100 %. So the ruler likes low forecasts. Here is how much, for normal errors with a spread of 0.6 in logs.

| Forecast | Average miss, in per cent of what came |
|---|---|
| The mean | 67 % |
| The median | 54 % |
| The median, cut by 30 % | 45 % |

The winner is 58 % of the mean. Order by it for a whole chain, and 42 % of the goods are missing. Gneiting drew the general rule: say beforehand which loss will be charged, or which number is wanted, the mean or a quantile [@gneiting2011b].
:::

::: proof Both ways
**There.** The number $a$ and the season cancel, and of $bt - b(t-12)$ remains $12b$. The rest, $x_t - x_{t-12}$, is a fixed combination of values of a stationary series, so it is stationary. Its variance is $2\gamma_0 - 2\gamma_{12}$, where $\gamma_k$ is the covariance of values $k$ months apart. Without memory that is $2\gamma_0$.

**Back.** The exponential keeps the order. Half of the outcomes of $\log y$ lie below $m$, so half of the outcomes of $y$ lie below $e^m$. For the mean write $\log y = m + \sigma z$ with a standard normal $z$, and complete the square in the exponent:

$$
\begin{aligned}
\E\,e^{\sigma z} &= \int e^{\sigma z - z^2/2}\,\frac{dz}{\sqrt{2\pi}} \\
&= e^{\sigma^2/2}\int e^{-(z-\sigma)^2/2}\,\frac{dz}{\sqrt{2\pi}} = e^{\sigma^2/2}.
\end{aligned}
$$

The last integral is one, because it runs over a normal law centred at $\sigma$. If the errors are not normal, average the exponentials of the errors you have seen. That is Duan's smearing estimate [@duan1983].
:::

::: pitfall The pattern you made yourself
Take pure noise and subtract last year's month. The result has an autocorrelation of −0.5 at lag 12. Nothing of the kind was in the noise. It comes from the subtraction: two results a year apart share one value, with opposite signs. Every transformation leaves such a trace. Before you read a pattern, ask which part of it you put there.
:::

::: practice Before you fit anything
- Write down the target: whose decision, in which unit, a total or a typical case.
- Draw the levels, the changes and the changes over a year. Choose the version in which every decade looks like the others.
- Take logs if the swings grow with the level. Lütkepohl and Xu tried it on a range of economic series. Logs helped a great deal where they made the spread even, and could do damage where they did not [@lutkepohl2010].
- Judge every forecast at home, in the unit of the decision.
:::

No scale is right for ever. The yearly rise of carbon dioxide was 0.9 ppm in the sixties and 1.6 in the eighties. "The same as before" always needs an answer to "before when?"

```python check
import numpy as np
import statsmodels.api as sm
raw = sm.datasets.co2.load_pandas().data["co2"]
air = raw.resample("MS").mean().interpolate()
y, o = air.to_numpy(), air.index.get_loc("1991-12-01")
came, month = y[o+1:o+121], np.arange(1, 121)
def miss(f):
    return np.sqrt(np.mean((came - f)**2))
rise = y[12:o+1] - y[:o-11]
same = y[o-11:o+1][(month - 1) % 12]
t = np.arange(len(y))
X = np.column_stack([t] + [t % 12 == m for m in range(12)]).astype(float)
b = np.linalg.lstsq(X[:o+1], y[:o+1], rcond=None)[0]
told = [(y[:o+1].mean(), 31.3), (y[o], 9.9), ((X @ b)[o+1:o+121], 3.9),
        (same + rise[-120:].mean()*np.ceil(month/12), 1.1)]
for f, m in told:
    assert round(miss(f), 1) == m, (miss(f), m)
year = air.index.year[12:o+1]
for a, r in ((1960, 0.9), (1980, 1.6)):
    w = (year >= a) & (year < a + 10)
    assert round(rise[w].mean(), 1) == r, (a, rise[w].mean())
got = [round(100*np.exp(-s*s/2)) for s in (0.2, 0.4, 0.6, 0.8)]
assert got == [98, 92, 84, 73]
x = np.random.default_rng(1).normal(size=200000)
u = x[12:] - x[:-12]
assert abs(u.var() - 2) < 0.03
assert abs(u[12:] @ u[:-12]/(u @ u) + 0.5) < 0.01
y = np.exp(0.6*x)
got = [np.mean(np.abs(y - f)/y) for f in (np.exp(0.18), 1, 0.7)]
assert np.allclose(got, (0.67, 0.54, 0.45), atol=0.006), got
low = [np.mean(np.abs(y - f)/y) for f in np.arange(0.4, 1.3, 0.05)]
assert abs(np.arange(0.4, 1.3, 0.05)[np.argmin(low)] - 0.7) < 0.01
assert round(0.7/np.exp(0.18), 2) == 0.58
z = np.exp(1 + 0.6*x)
assert abs(np.median(z)/np.exp(1) - 1) < 0.01
assert abs(z.mean()/np.exp(1.18) - 1) < 0.01
```

=== interactive | forecast-transformations-lab | Dollars or per cent?
skills: forecast.series-transformations
minutes: 6
level: core
param: power | Power: 1 adds dollars, 0 adds per cent | 0 to 1 by 0.05 | 1
param: origin | Year in which you stand | 1970 to 2000 by 5 | 1970

American output, and a forecast that says: the average step of the past goes on. But a step of what? At power 1 the future adds the same number of dollars every quarter. At power 0, the logarithm, it adds the same percentage. The powers between them are named after Box and Cox [@boxcox1964].

Stand in 1970 and look for the power that would have hit 2007. Then stand in 1995 and look again.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

power, origin = {{power}}, {{origin}}

# United States, billions of 2005 dollars, quarters from 1959
d = sm.datasets.macrodata.load_pandas().data
y = d["realgdp"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
k = int(np.flatnonzero(when == origin)[0])
j = int(np.flatnonzero(when == 2007)[0])

def there(y, p):
    return np.log(y) if p == 0 else (y**p - 1)/p

def home(z, p):
    return np.exp(z) if p == 0 else (p*z + 1)**(1/p)

# on the chosen scale the average step goes on
def future(p):
    z = there(y[:k+1], p)
    ahead = np.arange(len(y) - k)
    return home(z[-1] + np.diff(z).mean()*ahead, p)

print(f"2007, forecast in {origin}: {future(power)[j-k]:,.0f}")
print(f"2007, as it came:      {y[j]:,.0f}")
print(f"with dollars {future(1)[j-k]:,.0f}, "
      f"with per cent {future(0)[j-k]:,.0f}")

plt.figure(figsize=(6, 3.7))
plt.fill_between(when[k:], future(1), future(0), color="C3",
                 alpha=0.25, lw=0, label="powers 1 to 0")
plt.plot(when, y, color="C0", label="output")
plt.plot(when[k:], future(power), color="C1", label="your power")
plt.ylabel("billions of 2005 dollars")
plt.legend()
```

From 1970, per cent leads to 19,400 and dollars to 9,500. The truth was 13,100, and a power of about 0.35 would have hit it. From 1995 the answer is 0.1. Nobody could have known either number. Growth slowed down in per cent and sped up in dollars, so neither stayed the same.

A few quarters ahead the choice hardly matters. Over decades it is most of the forecast.

```python check
def at(p, year):
    n = int(np.flatnonzero(when == year)[0])
    z = there(y[:n+1], p)
    return home(z[-1] + np.diff(z).mean()*(j - n), p)
assert round(at(0, 1970), -2) == 19400 and round(at(1, 1970), -2) == 9500
assert round(y[j], -2) == 13100
grid = np.arange(0, 1.01, 0.05).round(2)
best = [grid[np.argmin([abs(at(p, s) - y[j]) for p in grid])]
        for s in (1970, 1995)]
assert np.allclose(best, (0.35, 0.10)), best
```

=== code | forecast-transformations-worked | How much of the past still counts?
skills: forecast.series-transformations, forecast.univariate-stationarity
minutes: 10
level: core

The pencil forecast took the same month of the last year and added the usual yearly rise. "Usual" was the average of the last ten years. Why throw away the 22 years before them? A longer record makes a more certain average.

Decide before you run it: which record gives the best forecast, 1, 5, 10, 20 or all 32 years?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# carbon dioxide at Mauna Loa, monthly means, 1958 to 2001
raw = sm.datasets.co2.load_pandas().data["co2"]
air = raw.resample("MS").mean().interpolate()
y = air.to_numpy()
o = air.index.get_loc("1991-12-01")
came = y[o+1:o+121]
month = np.arange(1, 121)

# the last twelve months, and every rise over a year so far
last = y[o-11:o+1]
rise = y[12:o+1] - y[:o-11]

def pencil(years):
    usual = rise[-12*years:].mean()
    return last[(month - 1) % 12] + usual*np.ceil(month/12)

def miss(f):
    return np.sqrt(np.mean((came - f)**2))

print("record | rise a year | ten-year miss")
for years in (1, 5, 10, 20, 32):
    print(f"{years:4d} y | {rise[-12*years:].mean():8.2f}    "
          f"| {miss(pencil(years)):.2f} ppm")

# a line and twelve monthly levels, fitted to the whole past
t = np.arange(len(y))
X = np.column_stack([t] + [t % 12 == m for m in range(12)])
X = X.astype(float)
b = np.linalg.lstsq(X[:o+1], y[:o+1], rcond=None)[0]
line = (X @ b)[o+1:o+121]
print(f"line with seasons: {miss(line):.2f} ppm")

year = air.index.year + (air.index.month - 1)/12
show = slice(o - 59, o + 121)
plt.figure(figsize=(6, 3.7))
plt.plot(year[show], y[show], color="C0", label="the air")
plt.plot(year[o+1:o+121], pencil(10), color="C1",
         label="last year plus the usual rise")
plt.plot(year[o+1:o+121], line, "--", color="C2",
         label="line with seasons")
plt.xticks(range(1988, 2003, 4))
plt.ylabel("carbon dioxide, ppm")
plt.legend()
```

The longest record gives the most certain average and the worst of the five forecasts. It is a certain answer to an old question. In the sixties the air gained 0.9 ppm a year, and that was over.

Every forecaster has this choice. A short memory is noisy, a long one is out of date. No formula settles it for you, but a trial on the past can: [module 5](/lab/univariate-time-series-forecasting/#forecast-evaluation-guide) shows how to run one that does not cheat.

```python check
m = {k: miss(pencil(k)) for k in (1, 5, 10, 20, 32)}
assert max(m, key=m.get) == 32 and min(m, key=m.get) == 20
assert miss(line) > 2*m[32]
```

=== codechallenge | forecast-transformations-challenge | Bring the kiosks home
skills: forecast.series-transformations
minutes: 12
level: core

A chain runs 4,000 kiosks. A model forecasts the logarithm of next month's sales for each, and `errors` holds its misses in the past, in logarithms too. The buyers need one number: how much stock to order for all kiosks together.

Write `home(forecast, errors)`. It returns three versions for every kiosk: the plain exponential, the mean if the errors were normal, and the mean with the errors as they were. Then compare the totals with what was sold.

```python starter
import numpy as np

rng = np.random.default_rng(17)

# sold minus forecast, in logs: mostly a little low, now and then very high
def draw(n):
    return 0.35*(rng.gamma(2.0, size=n) - 2)

forecast = rng.normal(3.0, 0.7, size=4000)
errors = draw(6000)
sold = np.exp(forecast + draw(4000))

def home(forecast, errors):
    plain = ...
    normal = ...
    # the average of exp(error), taken over the past errors
    smeared = ...
    return plain, normal, smeared
```

```python tests
f, e = np.array([1.0, 2.0]), np.array([-0.5, 0.1, 0.4, 0.0])
a, b, c = (np.asarray(v, float) for v in home(f, e))
assert np.allclose(a, np.exp(f)), "plain: the exponential, no more"
assert np.allclose(b, np.exp(f + e.var()/2)), "normal: add half s^2"
assert np.allclose(c, np.exp(f)*np.exp(e).mean()), "smeared: look again"
names = ("plain exponential", "normal errors", "errors as they were")
for name, v in zip(names, home(forecast, errors)):
    print(f"{name:19s}{np.sum(v)/sold.sum():5.0%} of what was sold")
```

```python solution
import numpy as np

rng = np.random.default_rng(17)

def draw(n):
    return 0.35*(rng.gamma(2.0, size=n) - 2)

forecast = rng.normal(3.0, 0.7, size=4000)
errors = draw(6000)
sold = np.exp(forecast + draw(4000))

def home(forecast, errors):
    plain = np.exp(forecast)
    normal = np.exp(forecast + errors.var()/2)
    smeared = np.exp(forecast)*np.exp(errors).mean()
    return plain, normal, smeared
```

hint: `plain` is `np.exp(forecast)`. The other two multiply it by one number.
hint: For normal errors that number is `np.exp(errors.var()/2)`.
hint: For the errors as they were it is `np.exp(errors).mean()`. The order matters: first the exponential, then the average.
success: The plain exponential would have left every seventh customer without goods. The average of the old errors brings the total home.

=== case | forecast-transformations-case | Does the oil price have momentum?
skills: forecast.univariate-stationarity, forecast.series-transformations
minutes: 9
level: core

A fuel buyer studies 240 months of an oil price. There are two ways to make a monthly series out of daily prices. Changes without memory stay within ±0.13 in 19 samples of 20.

| The price of a month is | Correlation of its change with the change before |
|---|---|
| The average of its 21 trading days | 0.28 |
| The price on its last day | 0.01 |

"Prices have momentum," says the first row. "They have none," says the second.

step: The buyer wants to buy fuel now whenever last month's average rose. What do you say?
- [ ] Go ahead: 0.28 lies far outside the band. :: In the averages it is real. But nobody can buy at an average of days that are gone.
- [ ] Wait: last-day prices are too noisy to show the pattern. :: A correlation of 0.28 would show. With 240 months the band is ±0.13.
- [x] Do not: the averaging made this pattern. :: No daily price has it. A rise in the middle of June is only half in the average of June. July's average takes the other half.
- [ ] Check the data: one of the two rows must hold a mistake. :: Both are right. They measure two different things.
explain: Even if the daily changes have no memory, the changes of monthly averages correlate at about 0.25. This has been known since 1960 [@working1960].

step: The fuel contract is settled at next month's average price. What is the best simple forecast of it?
- [x] The price on the last day of this month. :: If daily changes cannot be foreseen, every day to come is expected at today's price, and so is their average.
- [ ] This month's average. :: It mixes in prices from three weeks ago. The last day knows better.
- [ ] This month's average, plus some momentum. :: That squeezes out of averages a part of what the last day says outright.
- [ ] The average of the last twelve months. :: The level wanders. A year ago is far away.
explain: In simulated random prices the last day misses by 27 % less than this month's average does. The target is an average. The information is not.

step: Another table shows changes over twelve months, taken every month. Their autocorrelation is 0.92 at lag 1, 0.5 at lag 6 and 0 at lag 12. What has been found?
- [ ] The price remembers for about a year. :: Try it with coin tosses, and the same list comes out.
- [ ] The series needs one more difference. :: Another difference would add a trace of its own at lag 12.
- [ ] A season that was not removed. :: A season would come back at lag 12. Here nothing is left there.
- [x] Nothing yet: neighbours share eleven of their twelve months. :: 11/12 is 0.92, 6/12 is 0.5 and 0/12 is 0. The overlap made the whole list.
explain: Averages, overlaps and differences all leave traces. Ask which of them you made before you ask what the price is telling you.

```python check
import numpy as np
p = np.cumsum(np.random.default_rng(6).normal(size=241*21))
p = p.reshape(-1, 21)
def r(x, k=1):
    u = x - x.mean()
    return u[k:] @ u[:-k]/(u @ u)
assert round(r(np.diff(p.mean(1))), 2) == 0.28
assert round(r(np.diff(p[:, -1])), 2) == 0.01
assert round(1.96/np.sqrt(240), 2) == 0.13
n = 21
assert round((n*n - 1)/(2*(2*n*n + 1)), 2) == 0.25
q = np.cumsum(np.random.default_rng(1).normal(size=60001*21))
q = q.reshape(-1, 21)
m = q.mean(1)
a = np.sqrt(np.mean((m[1:] - m[:-1])**2))
b = np.sqrt(np.mean((m[1:] - q[:-1, -1])**2))
assert round(1 - b/a, 2) == 0.27, 1 - b/a
w = np.cumsum(np.random.default_rng(2).normal(size=300000))
z = w[12:] - w[:-12]
got = [r(z, k) for k in (1, 6, 12)]
assert np.allclose(got, (11/12, 0.5, 0), atol=0.015), got
```

=== match | forecast-transformations-match | What does it take for granted?
skills: forecast.univariate-stationarity, forecast.series-transformations
minutes: 7
level: core

Every transformation is a claim about what stays the same. Match each with its claim.

Take the change from month to month => The level wanders, and its steps look alike at all times
Take the change over twelve months => Each month has its habit, and the yearly rise is steady
Take the logarithm => Swings grow in step with the level
Subtract a straight line => The series comes back to one and the same path for ever
Take the change of the change => Even the speed of growth wanders
Leave the series as it is => It has a home, and it returns there
