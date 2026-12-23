---
course: forecast
module: distributions
title: 7 · Forecasting the whole distribution
summary: Promise a range and not a point, check that the promise is kept, and let the range learn from every miss.
---

=== read | forecast-distributions-idea | How many loaves?
skills: forecast.distribution-scores
minutes: 10
level: advanced

A baker decides tonight how many loaves to bake for tomorrow. Every loaf too few costs 3 in lost custom. Every loaf left over costs 1. You know the demand as well as it can be known: 100 on average, with a standard deviation of 25 and a normal law. How many should it be?

Not 100. It should be 117. Baking 100 loses 39.9 on an average day, baking 117 only 31.8.

Your forecast of the average was perfect, and following it costs a quarter more. A forecaster who hands over one number has already decided something that is the baker's business. Another baker, who hates waste, should bake 83 on the same evening.

So hand over the whole distribution. But then how do you say who forecasts better?

::: statement From one loss to the score of a distribution
Let $\tau$ lie between 0 and 1. If $q$ was ordered and $y$ comes, the **check loss** is $\tau(y-q)$ when $y \ge q$ and $(1-\tau)(q-y)$ when $y < q$. Its expected value is smallest when $q$ is the $\tau$ quantile of $y$.

Let the forecast be a distribution $F$ with a finite mean, and $q_\tau$ its quantiles. Twice the check loss, added up over all $\tau$, is the **continuous ranked probability score**:

$$ {#eq:crps}
\begin{aligned}
\mathrm{CRPS}(F, y) &= 2\int_0^1 \text{check loss}_\tau(q_\tau, y)\,d\tau \\
&= \int \big(F(x) - \ind{y \le x}\big)^2 dx \\
&= \E\abs{X - y} - \tfrac12\E\abs{X - X'},
\end{aligned}
$$

where $X$ and $X'$ are two independent draws from $F$. If $y$ truly has the law $G$, with a finite mean as well, the expected score is

$$ {#eq:proper}
\int G(x)\big(1 - G(x)\big)\,dx + \int \big(F(x) - G(x)\big)^2 dx .
$$
:::

The first line of [eq:crps] puts one baker at every $\tau$ and sends you twice their average bill. The second takes every threshold $x$, reads off your chance that $y$ stays below it, and charges the squared error of that chance. This is the squared charge of [the course on yes and no](/lab/logit-probit/#logit-calibration-idea), added up over all thresholds.

[eq:proper] says why the score is honest. The first part is nature's. The second is yours, and it is zero only if $F = G$. So whoever believes in $G$ can do no better than to say $G$. Such a score is **strictly proper** [@gneiting2007].

The third line is for daily use. It needs nothing but draws. And it has the units of $y$. If you forecast a single number, the score is your absolute error. So points and distributions can stand in one table.

::: example What the range is worth
Forecast next quarter's inflation by the average of the last four quarters, from 1970 to 2009. The average absolute error is 1.75 points. Now put a normal law around the same centre, as wide as the past errors were. The score falls to 1.34. The centre has not moved. The rest was the price of pretending to be sure.
:::

::: proof All four claims
*The quantile.* Raise $q$ a little. With chance $F(q)$ it was already too high, which costs $1-\tau$ more. Otherwise you save $\tau$. The slope is $F(q)(1-\tau) - (1-F(q))\tau = F(q) - \tau$. It is zero at the $\tau$ quantile, negative before it and positive after.

*The first two lines agree.* For $x < y$ the strip at $x$ is counted for all $\tau$ with $q_\tau < x$, that is $\tau < F(x)$, with weight $2\tau$. Together that gives $F(x)^2$. For $x > y$ it is counted for $\tau > F(x)$ with weight $2(1-\tau)$, which gives $(1 - F(x))^2$. Both are $(F(x) - \ind{y\le x})^2$.

*And the third.* In the same way $\E\abs{X-y}$ is the integral of $F$ below $y$ and of $1-F$ above it. And $\tfrac12\E\abs{X-X'}$ is the integral of $F(1-F)$. Below $y$ the difference is $F - F(1-F) = F^2$, above it $(1-F)^2$.

*Honesty.* At a fixed $x$ the event $y \le x$ has chance $G(x)$. The expected squared error of quoting $F(x)$ is $G(1-G) + (F-G)^2$. Integrate over $x$.
:::

::: pitfall Judged by the middle
Two forecasters with the same centre have the same mean squared error, whatever ranges they draw. If a table shows RMSE only, nobody was judged on the range.
:::

::: practice Before you forecast
- Ask what a miss costs on either side. The answer names the quantile: 3 against 1 is the 75 % quantile.
- Hand over quantiles or a thousand draws, not a point.
- Score with the CRPS. With draws $x_1, \dots, x_m$ it is the average distance to $y$, minus half the average distance between two draws.
:::

Quantiles that depend on conditions come from [quantile regression](/lab/ordinary-least-squares/#ols-quantile-fan). In 2019 Adrian, Boyarchenko and Giannone let American growth depend on financial conditions in this way. The lower quantiles move with them, and the upper ones hardly do [@adrian2019].

```python check
import numpy as np
from scipy.stats import norm
import statsmodels.api as sm
z = norm.ppf(0.75)
assert round(100 + 25*z) == 117 and round(100 - 25*z) == 83
cost = lambda q: 25*4*(norm.pdf((q - 100)/25)
                       + (q - 100)/25*(norm.cdf((q - 100)/25) - 0.75))
assert round(cost(100), 1) == 39.9 and round(cost(100 + 25*z), 1) == 31.8
rng = np.random.default_rng(1)
D = 100 + 25*rng.normal(size=400000)
for q in (100, 100 + 25*z):
    paid = np.mean(3*np.maximum(D - q, 0) + np.maximum(q - D, 0))
    assert abs(paid - cost(q)) < 0.2
def crps(m, s, y):
    w = (y - m)/s
    return s*(w*(2*norm.cdf(w) - 1) + 2*norm.pdf(w) - 1/np.sqrt(np.pi))
x, y = np.linspace(-9, 9, 200001), 0.7
step = np.sum((norm.cdf(x) - (y <= x))**2)*(x[1] - x[0])
u = (np.arange(200000) + 0.5)/200000
q = norm.ppf(u)
bill = 2*np.mean(np.where(y >= q, u*(y - q), (1 - u)*(q - y)))
a, b = rng.normal(size=(2, 1000000))
draws = np.mean(np.abs(a - y)) - np.mean(np.abs(a - b))/2
assert np.allclose([step, bill, draws], crps(0, 1, y), atol=2e-3)
d = sm.datasets.macrodata.load_pandas().data.iloc[1:]
v = d["infl"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
f = np.array([np.nan]*4 + [v[t-4:t].mean() for t in range(4, len(v))])
e, start = v - f, int(np.argmin(abs(when - 1970)))
s = np.array([np.sqrt(np.mean(e[4:t]**2)) for t in range(start, len(v))])
assert round(np.abs(e[start:]).mean(), 2) == 1.75
assert round(crps(f[start:], s, v[start:]).mean(), 2) == 1.34
```

=== interactive | forecast-distributions-dial | Too bold, too timid
skills: forecast.distribution-scores
minutes: 6
level: advanced
param: claimed | Spread you claim, against the true one | 0.4 to 2 by 0.1 | 0.5
param: lean | How far your centre leans, in true spreads | −1.5 to 1.5 by 0.25 | 0
param: days | Days in the record | 200 to 4000 by 200 | 2000

Each day you promise a normal law, and then the day comes. The bars ask one thing: at which of your own quantiles did the day land? An honest forecaster lands in every tenth equally often.

You begin twice as sure as you should be. Name the shape. Then claim too much spread, and then the right spread with a centre that leans. Each mistake has a shape of its own.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

rng = np.random.default_rng(3)
claimed, lean, days = {{claimed}}, {{lean}}, int({{days}})
# what can be known that day, and what came
centre = rng.normal(size=days)
y = centre + rng.normal(size=days)

def crps(m, s, y):
    w = (y - m)/s
    return s*(w*(2*norm.cdf(w) - 1) + 2*norm.pdf(w) - 1/np.sqrt(np.pi))

def log_charge(m, s, y):
    return -norm.logpdf(y, m, s)

landed = norm.cdf((y - centre - lean)/claimed)
inside = np.mean((landed > 0.1) & (landed < 0.9))
print(f"your 80 % band holds {inside:.0%} of the days")
for name, score in [("CRPS", crps), ("log charge", log_charge)]:
    yours = score(centre + lean, claimed, y).mean()
    honest = score(centre, 1, y).mean()
    print(f"{name:11s} yours {yours:.3f}, honest {honest:.3f}")

plt.figure(figsize=(6, 3.7))
plt.hist(landed, bins=np.linspace(0, 1, 11), color="C1", alpha=0.85,
         weights=np.full(days, 10/days), rwidth=0.94)
plt.axhline(1, color="C3", ls=":")
plt.xlabel("your own quantile at which the day landed")
plt.ylabel("how often, against what is right")
```

A valley says too bold: too many days fall outside. A hill says too timid. A slope says that the centre leans.

Now compare the two mistakes. Claim half the true spread, then double it. Both scores say that honesty is best, and they disagree about the worse sin. The CRPS charges the timid one more, and the log charge the bold one, by far. So choose a score as you choose a loss: by what a miss costs. If one large surprise can ruin you, take the logarithm.

```python check
z = np.random.default_rng(1).normal(size=400000)
def cost(s, m=0.0):
    return crps(m, s, z).mean(), log_charge(m, s, z).mean()
honest, bold, timid = cost(1), cost(0.5), cost(2)
assert honest[0] < bold[0] < timid[0], (honest, bold, timid)
assert honest[1] < timid[1] < bold[1], (honest, bold, timid)
assert bold[1] - honest[1] > 2*(timid[1] - honest[1])
assert cost(1)[0] < cost(1, 0.5)[0] < cost(1, 1)[0]
```

=== read | forecast-distributions-calibration | Right on average
skills: forecast.distribution-scores
minutes: 9
level: advanced
figure: forecast/promise

Every quarter somebody promises an 80 % band for American inflation. Its centre is the average of the last four quarters. Its width comes from all of the past errors. After forty years, 79 % of the quarters have landed inside. Was the promise kept?

| Quarters | Landed inside the 80 % band |
|---|---|
| 1970 to 1979 | 65 % |
| 1980 to 1989 | 80 % |
| 1990 to 1999 | 95 % |
| 2000 to 2009 | 77 % |
| All 159 | 79 % |

In the seventies the band was too sure of itself, in the nineties too timid. The two mistakes cancel in the last line, and the last line is what gets quoted.

A band is only two numbers of a distribution. In the picture you can set the level that is promised. An honest forecaster keeps every level, and not only the one that is printed. There is a test that looks at all of them at once.

::: statement The probability integral transform
Let $F_t$ be the forecast distribution for $y_t$, made from what was known before, $I_{t-1}$, and let it be continuous. Write $u_t = F_t(y_t)$ for the quantile at which the outcome landed. If $F_t$ is the true law of $y_t$ given $I_{t-1}$ in every period, then $u_1, u_2, \dots$ are independent, and each is uniform between 0 and 1.
:::

So an honest record has two marks. The histogram of the $u_t$ is flat, and the $u_t$ have no memory [@diebold1998]. The first is what everybody plots. The second is where this one fails. In the seventies 14 of 40 quarters fell outside, in the nineties 2 of 40.

::: proof One line, used twice
Given $I_{t-1}$, for any $v$ between 0 and 1, $\P(u_t \le v) = \P(F_t(y_t) \le v) = \P(y_t \le F_t^{-1}(v)) = v$. That is the uniform law. The right side does not contain anything from $I_{t-1}$. So $u_t$ has the same law whatever came before, and it is independent of $u_1, \dots, u_{t-1}$, which belong to $I_{t-1}$.
:::

## Flat is not enough

Here are four forecasters in a simulated world. Each day has a centre that can be known beforehand, $\mu_t$, itself a standard normal draw. The outcome is $\mu_t$ plus standard normal noise.

| Forecaster | What they say every day | 80 % band holds | CRPS |
|---|---|---|---|
| Ideal | the true law, around $\mu_t$ | 80 % | 0.56 |
| Moody | too high, too low or too wide, by a die | 80 % | 0.61 |
| Blurred | half the truth, half a law one step to the side | 80 % | 0.63 |
| The almanac | the same law for every day of the year | 80 % | 0.80 |

All four histograms are flat, the moody one to within 3 %. The almanac never looked out of the window, and no test of the histogram will tell. Hamill warned weather forecasters of the moody one in 2001 [@hamill2001]. Gneiting, Balabdaoui and Raftery turned the lesson into a principle: be as sharp as you can, as long as you stay calibrated [@gneiting2007b]. A proper score weighs both in one number. In the table it puts the four in the right order.

::: aside Two honest forecasters, averaged
Let tomorrow be the sum of two things and some noise, all standard normal. One forecaster knows the first thing, another the second. Both are calibrated, and each scores 0.80. Average the chances they give, and the score falls to 0.71. The crowd helps again.

But the 80 % band of the average holds 89 % of the days. It is 12 % wider than either of the two, around a centre that misses by less. Ranjan and Gneiting prove that this is a law. A real average of different calibrated forecasts of a chance is itself uncalibrated, and it lacks sharpness [@ranjan2010].

Average the *quantiles* instead, and the band stays as wide as it was. It holds 86 %, and the score is 0.69. In a survey of professionals, this way was better for growth and for inflation [@lichtendahl2013]. Either way, calibrate again after you have averaged.
:::

::: pitfall Once in 43 million years
The 80 % band did well enough around the middle, and the law behind it was normal. In the last quarter of 2008 inflation landed 5.7 spreads below the centre. A normal law expects that in one quarter out of 174 million. Seven of the 159 quarters lay beyond three spreads, and the law expects less than one.

You can check a band by counting. A far tail can hardly be checked at all, so say what it rests on: the data, or the shape you chose.
:::

::: practice How to check a promise
- Count by period as well as in total. A total can be right by cancelling.
- Ask whether a miss last quarter makes a miss this quarter more likely. If so, the width does not follow the world.
- Report the score beside the histogram. Without it, an almanac passes.
- Write: "The 80 % band held 79 % of the quarters, but 65 % in the seventies and 95 % in the nineties."
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
def crps(m, s, y):
    w = (y - m)/s
    return s*(w*(2*norm.cdf(w) - 1) + 2*norm.pdf(w) - 1/np.sqrt(np.pi))
d = sm.datasets.macrodata.load_pandas().data.iloc[1:]
v = d["infl"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
f = np.array([np.nan]*4 + [v[t-4:t].mean() for t in range(4, len(v))])
e, start = v - f, int(np.argmin(abs(when - 1970)))
s = np.array([np.sqrt(np.mean(e[4:t]**2)) for t in range(start, len(v))])
z, w = e[start:]/s, when[start:]
inside = np.abs(z) < norm.ppf(0.9)
told = [(1970, 0.65), (1980, 0.80), (1990, 0.95), (2000, 0.77)]
for year, share in told:
    part = (w >= year) & (w < year + 10)
    assert abs(inside[part].mean() - share) < 0.0051, (year, inside[part].mean())
assert round(inside.mean(), 2) == 0.79 and len(z) == 159
out = [int((~inside[(w >= a) & (w < a + 10)]).sum()) for a in (1970, 1990)]
assert out == [14, 2]
assert round(z.min(), 1) == -5.7 and w[z.argmin()] == 2008.75
assert round(1/norm.cdf(z.min())/1e6) == 174
assert round(1/norm.cdf(z.min())/4/1e6) == 43
assert (np.abs(z) > 3).sum() == 7 and 159*2*norm.sf(3) < 1
rng = np.random.default_rng(1)
n = 300000
mu = rng.normal(size=n)
y = mu + rng.normal(size=n)
def mean_abs(m, s):
    return 2*s*norm.pdf(m/s) + m*(2*norm.cdf(m/s) - 1)
side = mu + rng.choice([-1.0, 1.0], n)
blurred = (mean_abs(y - mu, 1) + mean_abs(y - side, 1))/2
blurred = blurred - (mean_abs(0, 2**0.5) + mean_abs(1, 2**0.5))/4
die = rng.integers(0, 3, n)
m, sd = mu + np.array([0.5, -0.5, 0])[die], np.array([1, 1, 1.3])[die]
scores = [crps(mu, 1, y), crps(m, sd, y), blurred, crps(0, 2**0.5, y)]
got = [float(k.mean()) for k in scores]
root, gap = 2**0.5, np.pi**-0.5
moody = (2*(mean_abs(0.5, root) - gap) + mean_abs(0, 2.69**0.5) - 1.3*gap)/3
exact = [mean_abs(0, root) - gap, moody,
         (mean_abs(0, root) + mean_abs(1, root))/4, mean_abs(0, 2) - root*gap]
assert np.allclose(got, exact, atol=0.004), (got, exact)
assert [round(float(k), 2) for k in exact] == [0.56, 0.61, 0.63, 0.80], exact
lands = [norm.cdf(y - mu), norm.cdf((y - m)/sd),
         (norm.cdf(y - mu) + norm.cdf(y - side))/2, norm.cdf(y/2**0.5)]
for u in lands:
    bars = np.histogram(u, 10, (0, 1))[0]/n*10
    assert np.all(abs(bars - 1) < 0.045), bars
    assert abs(np.mean((u > 0.1) & (u < 0.9)) - 0.8) < 0.005
# the moody one exactly: the chance of landing below v
q = norm.ppf(np.arange(11)/10)
below = (norm.cdf(q + 0.5) + norm.cdf(q - 0.5) + norm.cdf(1.3*q))/3
assert round(100*abs(10*np.diff(below) - 1).max()) == 3
# two honest forecasters, each knowing one half
a, b, e = rng.normal(size=(3, n))
y, root, c = a + b + e, 2**0.5, (a + b)/2
u = (norm.cdf((y - a)/root) + norm.cdf((y - b)/root))/2
mixed = (mean_abs(y - a, root) + mean_abs(y - b, root))/2
mixed = mixed - (mean_abs(0, 2) + mean_abs(a - b, 2))/4
got = [crps(a, root, y).mean(), mixed.mean(), crps(c, root, y).mean()]
exact = [mean_abs(0, 2) - root*gap,
         0.75*mean_abs(0, 2) - mean_abs(0, 6**0.5)/4,
         mean_abs(0, 3.5**0.5) - root*gap]
assert np.allclose(got, exact, atol=0.005), (got, exact)
assert [round(float(k), 2) for k in exact] == [0.80, 0.71, 0.69], exact
half = norm.ppf(0.9)*root
assert round(2*norm.cdf(half/1.5**0.5) - 1, 2) == 0.86
assert abs(np.mean(np.abs(y - c) < half) - 0.861) < 0.004
# the averaged chances, by how far the two lie from their middle
d, x = np.linspace(0, 5, 301), np.linspace(0, 12, 2401)[:, None]
G = (norm.cdf((x - d)/root) + norm.cdf((x + d)/root))/2
ends = np.array([np.interp(0.9, G[:, j], x[:, 0]) for j in range(301)])
w = norm.pdf(d, 0, 0.5**0.5)
w[0] = w[0]/2
w = w/w.sum()
holds = w @ (2*norm.cdf(ends/1.5**0.5) - 1)
assert round(holds, 2) == 0.89 and round(w @ ends/half, 2) == 1.12, holds
assert abs(np.mean((u > 0.1) & (u < 0.9)) - holds) < 0.004
```

=== code | forecast-distributions-fan | The same 79 %, twice
skills: forecast.distribution-scores
minutes: 11
level: advanced

Two forecasters promise 80 % bands for inflation around the same centre. The first takes the width from all past errors. The second looks only at the errors of the last five years.

Overall they keep their promise equally often. So is it a draw? Guess which of the four decades will tell them apart, and what the score will say.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.stats import norm

d = sm.datasets.macrodata.load_pandas().data.iloc[1:]
y = d["infl"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
centre = np.array([np.nan]*4
                  + [y[t-4:t].mean() for t in range(4, len(y))])
miss = y - centre
quarters = np.arange(np.argmin(abs(when - 1970)), len(y))

def spread(t, memory):
    # the usual size of the errors known before quarter t
    return np.sqrt(np.mean(miss[max(4, t - memory):t]**2))

def crps(m, s, y):
    w = (y - m)/s
    return s*(w*(2*norm.cdf(w) - 1) + 2*norm.pdf(w) - 1/np.sqrt(np.pi))

plt.figure(figsize=(6, 3.7))
now, size = when[quarters], np.abs(miss[quarters])
plt.vlines(now, 0, size, color="C0", lw=1)
decade = (now // 10 * 10).astype(int)
score, held = {}, {}
for name, memory, colour in [("all past errors", 999, "C2"),
                             ("last five years", 20, "C1")]:
    s = np.array([spread(t, memory) for t in quarters])
    half = norm.ppf(0.9)*s
    inside = size < half
    score[name] = crps(centre[quarters], s, y[quarters])
    held[name] = [inside[decade == k].mean()
                  for k in (1970, 1980, 1990, 2000)] + [inside.mean()]
    plt.plot(now, half, color=colour, label=name)
print("in the band  all errors  last five years")
for row, a, b in zip(["1970s", "1980s", "1990s", "2000s", "all"],
                     *held.values()):
    print(f"{row:11s}{a:12.0%}{b:17.0%}")
a, b = score["all past errors"], score["last five years"]
print(f"{'CRPS':11s}{a.mean():12.3f}{b.mean():17.3f}")
lead = a - b
t = lead.mean()/(lead.std(ddof=1)/np.sqrt(len(lead)))
print(f"the second gains {lead.mean():.3f} a quarter, t = {t:.1f}")
plt.ylabel("half width of the band, and size of the miss")
plt.legend()
```

Overall both hold 79 %. By decade the second reads 80, 82, 80 and 72 %, the first 65, 80, 95 and 77 %. The score sees the difference and the total does not. That is the whole case for a proper score.

The gain is small, 0.036 points a quarter. But it is steady, so its $t$ is 2.7. And look at 2008. The bar passes both lines by far. A width that learns from errors widens after the storm has begun.

::: aside A band learned from the crowd
The centre and the width can be learned in one step. Take the forecasts of several rivals as regressors. Run a quantile regression of the outcome on them, once for the 10 % quantile and once for the 90 % quantile. Nowotarski and Weron proposed this for the price of electricity, where it beat the bands of the best single model [@nowotarski2015].

Try it from 1980 on with the [eight forecasters of module 6](/lab/univariate-time-series-forecasting/#forecast-comparison-race). The 80 % band holds 62 % of the quarters. Learned from their plain average alone, it holds 76 %. With eight rivals each end of the band needs nine numbers, and there are 40 to 158 quarters to learn them from. A price that is quoted every hour gives a thousand rows in six weeks.
:::

```python check
got = {k: round(float(v.mean()), 3) for k, v in score.items()}
assert got == {"all past errors": 1.342, "last five years": 1.307}, got
assert round(t, 1) == 2.7 and round(lead.mean(), 3) == 0.036
for memory, told in ((999, [65, 80, 95, 77, 79]), (20, [80, 82, 80, 72, 79])):
    s = np.array([spread(q, memory) for q in quarters])
    inside = size < norm.ppf(0.9)*s
    parts = [inside[decade == k].mean() for k in (1970, 1980, 1990, 2000)]
    parts = 100*np.array(parts + [inside.mean()])
    assert np.all(abs(parts - told) < 0.55), parts
u = lead - lead.mean()
long = u @ u/159 + 2*sum((1 - k/5)*(u[k:] @ u[:-k])/159 for k in range(1, 5))
assert lead.mean()/np.sqrt(long/159) > 2
# a band learned from the eight rivals of module 6, or from their average
from scipy.optimize import linprog
def rival(t, lags, x=None):
    cols = [np.ones(t - lags)] + [y[lags-k:t-k] for k in range(1, lags+1)]
    row = [1.0] + [y[t-k] for k in range(1, lags+1)]
    if x is not None:
        cols.append(x[lags-1:t-1])
        row.append(x[t-1])
    b = np.linalg.lstsq(np.column_stack(cols), y[lags:t], rcond=None)[0]
    return b @ row
jobless, bill = d["unemp"].to_numpy(), d["tbilrate"].to_numpy()
rate = np.arange(1, 20)/20
level, paid, F = np.full(19, y[:4].mean()), np.zeros(19), []
for q in range(4, len(y)):
    if q >= quarters[0]:
        F.append([level[paid.argmin()], y[q-1], y[q-4:q].mean(),
                  y[:q].mean(), rival(q, 1), rival(q, 4),
                  rival(q, 4, jobless), rival(q, 4, bill)])
    paid += (y[q] - level)**2
    level = level + rate*(y[q] - level)
F, came, one = np.array(F), y[quarters], np.ones(159)
def end(X, v, tau):
    n, k = X.shape
    cost = np.r_[np.zeros(2*k), np.full(n, tau), np.full(n, 1 - tau)]
    A = np.hstack([X, -X, np.eye(n), -np.eye(n)])
    b = linprog(cost, A_eq=A, b_eq=v, bounds=(0, None)).x
    return b[:k] - b[k:2*k]
assert now[40] == 1980
for X, told in ((np.column_stack([one, F]), 0.62),
                (np.column_stack([one, F.mean(1)]), 0.76)):
    hit = []
    for q in range(40, 159):
        low, high = [end(X[:q], came[:q], tau) @ X[q] for tau in (0.1, 0.9)]
        hit.append(low <= came[q] <= high)
    assert abs(np.mean(hit) - told) < 0.0151, (np.mean(hit), told)
```

=== read | forecast-distributions-conformal | A promise that needs no model
skills: forecast.conformal-bands
minutes: 11
level: advanced

A black box forecasts tomorrow's demand. You do not know how it works, and nobody tells you which law its errors follow. You have its last 99 misses. How wide must a band be to hold tomorrow with a chance of 80 %?

Sort the 99 misses by size. Take the 80th. Draw the band that wide on either side of the forecast. You are done.

There is no normal law in this, no variance and no large sample. The box may be bad, and then the band is wide. The promise holds all the same.

::: statement Conformal bands
Let $r_1, \dots, r_n$ be the sizes of past misses and $r_{n+1}$ the size of the next one. Suppose the $n+1$ sizes are **exchangeable**: every order of them is equally likely, and there are no ties. Let $q$ be the $k$-th smallest of the first $n$, with $k = \lceil (1-\alpha)(n+1)\rceil$, and endless if $k > n$. Then

$$ {#eq:conformal}
1 - \alpha \;\le\; \P(r_{n+1} \le q) = \frac{k}{n+1} \;<\; 1 - \alpha + \frac{1}{n+1}.
$$
:::

::: proof Your place in the queue
Put all $n+1$ sizes in order. If every order is equally likely, the place of the last one is equally likely to be 1, 2, up to $n+1$. It is no larger than the $k$-th smallest of the others exactly when its place is $k$ or lower. That has chance $k/(n+1)$. Rounding $(1-\alpha)(n+1)$ up adds less than one place.
:::

This is **conformal prediction**. Its modern form for regressions stands in [@lei2018], and the only assumption is the queue: tomorrow is one more draw from the same urn. Time series break exactly that.

On inflation the band made from all past misses holds 75 % of the quarters instead of 80 %. By decade it is 62, 75, 95 and 69 %. The seventies were not drawn from the urn of the sixties.

## Let the promise adjust itself

In 2021 Gibbs and Candès proposed to give up the urn [@gibbs2021]. Keep a dial, $\alpha_t$, the share of misses you allow yourself today. Take the band at $1 - \alpha_t$. If tomorrow falls outside, turn the dial down, and the next band is wider. If tomorrow falls inside, turn it up a little.

::: statement Adaptive bands
Let $m_t = 1$ if period $t$ fell outside its band and 0 if not. For a step $\gamma > 0$ set

$$ {#eq:adapt}
\alpha_{t+1} = \alpha_t + \gamma\,(\alpha - m_t).
$$

Let the band be endless when $\alpha_t \le 0$ and empty when $\alpha_t \ge 1$. Then for every sequence of outcomes and every $T$

$$ {#eq:bound}
\Big|\frac1T\sum_{t=1}^{T} m_t - \alpha\Big| \;\le\; \frac{\max(\alpha_1, 1-\alpha_1) + \gamma}{\gamma\,T}.
$$
:::

Read the second line again. It has no probability in it. The outcomes may be random, or chosen by an enemy who knows your method. In the long run the share of misses is what you promised.

::: proof A sum that folds up
Add [eq:adapt] over all periods. The left sides cancel against the right ones except at the ends, so $\alpha_{T+1} - \alpha_1 = \gamma\sum_t(\alpha - m_t)$. Divide by $\gamma T$:

$$
\frac1T\sum_t m_t - \alpha = \frac{\alpha_1 - \alpha_{T+1}}{\gamma\,T}.
$$

The dial cannot run away. Below 0 the band is endless, so nothing is missed and the dial turns up. Above 1 the band is empty, so everything is missed and the dial turns down. One step is at most $\gamma$ long, so $\alpha_{T+1}$ stays between $-\gamma$ and $1+\gamma$. The numerator is at most $\max(\alpha_1, 1-\alpha_1) + \gamma$.
:::

| Inside an 80 % band | 1970s | 1980s | 1990s | 2000s | All |
|---|---|---|---|---|---|
| All past misses | 62 % | 75 % | 95 % | 69 % | 75 % |
| Adaptive, $\gamma = 0.05$ | 75 % | 88 % | 88 % | 62 % | 78 % |
| Adaptive, $\gamma = 0.1$ | 78 % | 82 % | 85 % | 69 % | 79 % |

The decades move together, and the seventies are repaired. The new century is not. With $\gamma = 0.1$ four of the 159 bands are endless, which is a way of saying "I do not know".

::: pitfall What the guarantee does not say
For 159 quarters and $\gamma = 0.05$, the bound of [eq:bound] is 11 points. That is a long way from a promise about next quarter. And a clown can keep a promise "on average over time". Draw an endless band on four days and an empty one on the fifth, and exactly 80 % is held.

The band widens after a miss, never before. From 2005 to 2009 the version with $\gamma = 0.05$ held 47 % of the quarters, no more than the one that never learns.
:::

::: practice How to use it
- Put it around a forecast that already follows the world, for instance on misses divided by a recent spread. Around a quantile regression the promise holds as well, and the width follows the conditions [@romano2019].
- Print the width beside the coverage. Coverage alone can be bought with endless bands.
- Choose $\gamma$ on early data. Small steps are calm and slow, large ones quick and nervous.
- Say what is promised: the share of misses over the record, and not the chance of the next one.
:::

The field moves fast. Gibbs and Candès now let $\gamma$ tune itself. They bound what that can cost over every stretch of a given length, not only over the whole [@gibbs2022]. Barber and others weigh recent misses more and show how the promise weakens as the world drifts [@barber2023]. For whole experiments instead of single days, see [the course on experiments](/lab/experiments-discontinuities-synthetic-control/#design-sdid-conformal).

```python check
import numpy as np
import statsmodels.api as sm
rng = np.random.default_rng(1)
r = np.abs(rng.standard_t(2, size=(40000, 100)))
q = np.sort(r[:, :99], 1)[:, 79]
assert abs(np.mean(r[:, 99] <= q) - 0.80) < 0.006
d = sm.datasets.macrodata.load_pandas().data
v = d["infl"].to_numpy()[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
f = np.array([np.nan]*4 + [v[t-4:t].mean() for t in range(4, len(v))])
r, start = np.abs(v - f), int(np.argmin(abs(when - 1970)))
def bands(step):
    dial, width, dials = 0.2, [], []
    for t in range(start, len(v)):
        past = np.sort(r[4:t])
        n = len(past)
        k = int(np.ceil((1 - dial)*(n + 1)))
        width.append(np.inf if k > n else 0.0 if k < 1 else past[k-1])
        dials.append(dial)
        dial += step*(0.2 - (r[t] > width[-1]))
    return np.array(width), dial
w = when[start:]
for step, told, ends in ((0, [62, 75, 95, 69, 75], 0),
                         (0.05, [75, 88, 88, 62, 78], 0),
                         (0.1, [78, 82, 85, 69, 79], 4)):
    width, last = bands(step)
    hit = r[start:] <= width
    got = [hit[(w >= a) & (w < a + 10)].mean() for a in range(1970, 2010, 10)]
    got = 100*np.array(got + [hit.mean()])
    assert np.all(abs(got - told) <= 0.6), (step, got)
    assert np.isinf(width).sum() == ends, np.isinf(width).sum()
    if step:
        assert np.isclose((~hit).mean() - 0.2, (0.2 - last)/(step*159))
    late = hit[w >= 2005].mean()
    if step in (0, 0.05):
        assert abs(late - 0.47) < 0.02, (step, late)
assert round(100*(0.8 + 0.05)/(0.05*159)) == 11
```

=== codechallenge | forecast-distributions-adapt | Let every miss teach the band
skills: forecast.conformal-bands
minutes: 14
level: advanced

Write the adaptive band. `width(past, allowed)` gets the sizes of past misses and the share of misses allowed today. It returns the half width: the $k$-th smallest with $k = \lceil(1 - \text{allowed})(n+1)\rceil$, endless if $k > n$, and zero if $k < 1$.

Then write the turn of the dial inside `adaptive`. The misses are those of the four-quarter average on American inflation.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
y = d["infl"].to_numpy()[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
centre = np.array([y[t-4:t].mean() for t in range(4, len(y))])
sizes, when = np.abs(y[4:] - centre), when[4:]
start = int(np.argmin(abs(when - 1970)))

def width(past, allowed):
    past, n = np.sort(past), len(past)
    k = ...
    return ...

def adaptive(sizes, start, promise=0.2, step=0.1):
    dial, half, missed = promise, [], []
    for t in range(start, len(sizes)):
        half.append(width(sizes[:t], dial))
        missed.append(sizes[t] > half[-1])
        dial = ...
    return np.array(half), np.array(missed), dial

half, missed, dial = adaptive(sizes, start)
```

```python tests
past = np.arange(1.0, 100.0)
assert width(past[::-1], 0.2) == 80, "of 99 misses take the 80th smallest"
assert width(past, 0.0) == np.inf, "nothing may be missed: endless"
assert width(past, 1.2) == 0, "everything may be missed: zero"
T = len(missed)
assert T == 159
assert np.isclose(missed.mean() - 0.2, (0.2 - dial)/(0.1*T)), \
    "after a miss the dial goes down by step*(1 - promise)"
_, never, _ = adaptive(sizes, start, step=0.0)
now = when[start:]
print("inside    1970s 1980s 1990s 2000s   all")
for name, m in [("fixed", never), ("adaptive", missed)]:
    parts = [1 - m[(now >= a) & (now < a + 10)].mean()
             for a in range(1970, 2010, 10)] + [1 - m.mean()]
    print(f"{name:9s}" + "".join(f"{p:6.0%}" for p in parts))
print(f"endless bands: {np.isinf(half).sum()} of {T}")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
y = d["infl"].to_numpy()[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
centre = np.array([y[t-4:t].mean() for t in range(4, len(y))])
sizes, when = np.abs(y[4:] - centre), when[4:]
start = int(np.argmin(abs(when - 1970)))

def width(past, allowed):
    past, n = np.sort(past), len(past)
    k = int(np.ceil((1 - allowed)*(n + 1)))
    if k > n:
        return np.inf
    return past[k-1] if k >= 1 else 0.0

def adaptive(sizes, start, promise=0.2, step=0.1):
    dial, half, missed = promise, [], []
    for t in range(start, len(sizes)):
        half.append(width(sizes[:t], dial))
        missed.append(sizes[t] > half[-1])
        dial = dial + step*(promise - missed[-1])
    return np.array(half), np.array(missed), dial

half, missed, dial = adaptive(sizes, start)
```

hint: `k = int(np.ceil((1 - allowed)*(n + 1)))`, and `past[k-1]` is the k-th smallest.
hint: Three cases: `np.inf` when k > n, `0.0` when k < 1, and `past[k-1]` otherwise.
hint: `dial = dial + step*(promise - missed[-1])`: a miss counts as 1.
success: The band kept its promise over the record without a model, and the decades came closer to each other.

=== read | forecast-distributions-dilemma | The forecaster who cried wolf
skills: forecast.distribution-scores
minutes: 9
level: advanced

After every crash somebody asks who saw it coming. Then the newspapers look up what each forecaster had said about those few weeks, and crown the one who had said the worst.

Here is that contest in a simulated world where the truth is known. Two forecasters speak every day. The first knows all that can be known and says it. The second takes the same forecast and adds 1.5 standard deviations of alarm, every single day. A disaster is a day among the worst 5 %.

| Average CRPS, small is good | The honest one | The prophet |
|---|---|---|
| On the disaster days | 1.04 | 0.44 |
| On all days | 0.56 | 1.15 |

On the days that everyone remembers, the prophet is more than twice as good. Over all days the prophet is twice as bad, having seen a fair chance of disaster, 20 % or more, on every second day.

Nothing is wrong with the score. It is proper, and the honest one wins on all days. What broke it is the choice of days. The days were picked by what happened.

::: statement The forecaster's dilemma
Let $S(F, y)$ be a proper score, small when good, and let $p$ be the true density of $y$. Judge with a weight $w(y) \ge 0$ that depends on the outcome, with $0 < \E[w(y)] < \infty$. Then the expected weighted score $\E[w(y)\,S(F, y)]$ is smallest at the density

$$ {#eq:tilted}
p_w(y) = \frac{w(y)\,p(y)}{\E[w(y)]},
$$

and in general not at the truth $p$.
:::

With $w = 1$ on disasters and 0 elsewhere, $p_w$ is the law of $y$ given that there is a disaster. So whoever is judged on disasters should forecast one every day. Lerch and others named this the forecaster's dilemma. It is bound to discredit skilful forecasters when little of the outcome can be known [@lerch2017].

::: proof Two lines
$$
\begin{aligned}
\E_p[w(y)S(F,y)] &= \int w(y)\,p(y)\,S(F,y)\,dy \\
&= \E_p[w(y)]\cdot\E_{p_w}[S(F, y)].
\end{aligned}
$$

The first factor does not depend on $F$. The second is the expected score when $y$ has the law $p_w$, and a proper score is then smallest at $F = p_w$.
:::

## Caring about disasters, honestly

It is reasonable to care more about floods than about drizzle. Then put the weight on the **threshold** and not on the outcome. The CRPS adds up the squared error of your chance over all levels $x$. Count only the levels that matter:

$$
\int v(x)\big(F(x) - \ind{y \le x}\big)^2dx .
$$

The weight $v(x) \ge 0$ is chosen beforehand. At every $x$ the squared charge is proper, so the sum is proper for any $v$ [@gneiting2011]. All days are in it, and quiet days punish false alarms. With $v = 1$ above the disaster line, the honest one scores 0.024 and the prophet 0.086.

Or let the forecast choose the days. "On the days when you gave 30 % or more, how often did it come?" is a fair question. "On the days when it came, what had you said?" is not, unless you also ask about the days when it did not.

::: pitfall The winner of the last crisis
Among a thousand forecasters who guess, somebody has predicted any given crash. Before you listen, ask for the whole record: how many crashes were predicted, and how many came?
:::

::: practice When somebody says "they saw it coming"
- Count the false alarms before you count the hits.
- Score all days, with the weight on levels fixed before the event.
- With few disasters, say so. Three floods rank nobody.
:::

```python check
import numpy as np
from scipy.stats import norm
rng = np.random.default_rng(1)
n = 60000
mu = rng.normal(size=n)
y = mu + rng.normal(size=n)
line = 2**0.5*norm.ppf(0.95)
bad = y > line
def crps(m, y):
    w = y - m
    return w*(2*norm.cdf(w) - 1) + 2*norm.pdf(w) - 1/np.sqrt(np.pi)
honest, prophet = crps(mu, y), crps(mu + 1.5, y)
got = [honest[bad].mean(), prophet[bad].mean(), honest.mean(), prophet.mean()]
assert np.allclose(got, [1.04, 0.44, 0.56, 1.15], atol=0.025), got
assert abs(np.mean(norm.sf(line - mu - 1.5) > 0.2) - 0.5) < 0.02
x = np.linspace(line, line + 8, 161)
def tail(m):
    out = np.zeros(20000)
    for level in x:
        chance = norm.cdf(level - m[:20000])
        out += (chance - (y[:20000] <= level))**2
    return out.mean()*(x[1] - x[0])
assert np.allclose([tail(mu), tail(mu + 1.5)], [0.024, 0.086], atol=0.004)
# and exactly: over all days, and above the line
root = 2**0.5
def all_days(a):
    away = 2*root*norm.pdf(a/root) + a*(2*norm.cdf(a/root) - 1)
    return round(away - np.pi**-0.5, 2)
assert [all_days(0), all_days(1.5)] == [0.56, 1.15]
m, x = np.linspace(-8, 8, 801), np.linspace(line, line + 12, 1201)[:, None]
def above(shift):
    G, F = norm.cdf(x - m), norm.cdf(x - m - shift)
    each = (G*(1 - G) + (F - G)**2) @ norm.pdf(m)*0.02
    return round(np.trapz(each, dx=0.01), 3)
assert [above(0), above(1.5)] == [0.024, 0.086]
```

=== quiz | forecast-distributions-valley | A valley in the histogram
skills: forecast.distribution-scores
minutes: 3
level: advanced

A hospital promises 90 % bands for tomorrow's admissions. Over a year, the histogram of the quantiles at which the days landed has two tall ends and a low middle. What should change?

- [x] The bands should be wider. :: Too many days land in the outer quantiles, so the promised spread is too small.
- [ ] The centre should be moved up. :: A centre that leans gives a slope, high at one end only.
- [ ] The bands should be narrower. :: That would raise both ends further. Bands that are too wide give a hill in the middle.
- [ ] Nothing: both ends are equally tall, so the forecast is unbiased. :: Unbiased, and far too sure of itself.
hint: Where do the days land if the band is too narrow?
explain: Two tall ends mean that extremes come more often than promised. The forecaster is bold.

=== numeric | forecast-distributions-beds | How many beds?
skills: forecast.distribution-scores
minutes: 4
level: advanced

A hospital decides how many beds to staff. Tomorrow's need is normal with mean 200 and standard deviation 20. A staffed bed that stays empty costs 1. A patient without a bed costs 9. How many beds should be staffed?

answer: 226
tol: 1.5
unit: beds
hint: The cost of a miss on either side names a quantile.
explain: The best quantile is 9/(9 + 1) = 0.9. The 90 % quantile of the need is 200 + 1.28 × 20 = 226.

```python check
from scipy.stats import norm
answer = 200 + 20*norm.ppf(9/(9 + 1))
```

=== truefalse | forecast-distributions-enemy | An enemy picks the outcomes
skills: forecast.conformal-bands
minutes: 2
level: advanced

The long-run share of misses of the adaptive band comes close to the promised one even if an enemy who knows the method chooses every outcome.

answer: true
hint: Look for the word "random" in the proof.
explain: The proof adds up the turns of the dial and uses nothing about the outcomes. The enemy can make the bands wide or badly timed. The share stays.

=== case | forecast-distributions-river | The river service on trial
skills: forecast.distribution-scores, forecast.conformal-bands
minutes: 9
level: advanced

A town must renew the contract of its river service. The river flooded on 4 of the last 1,000 days. A council member brings a table and says: "Service B saw every flood. Service A saw one."

| | Service A | Service B |
|---|---|---|
| Average chance given on the four flood days | 22 % | 61 % |
| Floods with a chance above 50 % the day before | 1 of 4 | 4 of 4 |

step: What does the table leave out?
- [ ] The size of the floods, which matters more. :: It matters for the damage. It does not say which service forecasts better.
- [ ] A test of whether 61 % is significantly larger. :: With days chosen this way the comparison is unfair, significant or not.
- [x] What the two said on the 996 days without a flood. :: The days were chosen by their outcome, so whoever always warns must win.
- [ ] Nothing: a flood service is there for floods. :: Its warnings are paid for on all the other days.
explain: Ask for the same row for the days without a flood.

step: On the other 996 days, A gave 1 % on average and B gave 38 %. How do you compare them on one scale?
- [ ] Average the two rows, 22 with 1 and 61 with 38. :: That gives four floods the weight of 996 days.
- [ ] Count how often each was on the right side of 50 %. :: A chance of 22 % for a flood is a loud warning, and this count calls it a miss.
- [ ] Use only the days on which either gave more than 50 %. :: Closer, but B's own alarms would then decide which days count.
- [x] Charge each the squared error of its chance, every day. :: That is a proper score on all 1,000 days, so an honest service has nothing to fear.
explain: If each service had given its average chance on every day of its group, A would pay about 0.003 a day and B about 0.144.

step: Closing the flood gates costs 2,000. A flood with open gates costs 100,000. Above which chance should the town close them?
- [x] 2 % :: Closing pays when the chance times 100,000 exceeds 2,000.
- [ ] 22 %, the average that A gave before floods. :: The line follows from the costs and not from the record.
- [ ] 50 % :: That is the right line only if both mistakes cost the same.
- [ ] Whatever makes the number of closures equal to the number of floods. :: Then the town would accept a loss of 100,000 to save 2,000.
explain: The service says how likely, the town says how dear. With this line A's warnings of 22 % were more than enough.

```python check
a = (4*(1 - 0.22)**2 + 996*0.01**2)/1000
b = (4*(1 - 0.61)**2 + 996*0.38**2)/1000
assert round(a, 3) == 0.003 and round(b, 3) == 0.144, (a, b)
assert 2000/100000 == 0.02
```
