---
course: forecast
module: arma
title: 3 · ARMA, or the echo of a shock
summary: Two ways to carry the past forward, and why their coefficients must be read together.
---

=== read | forecast-arma-guide | Two significant numbers about nothing
skills: forecast.arma, forecast.acf-pacf
minutes: 11
level: applied
figure: forecast/past

Draw 200 numbers from a random number generator. None of them knows anything about the others. Hand them to a model that looks for memory, and this may come back:

$$
y_t = -0.93\,y_{t-1} + \varepsilon_t + 0.99\,\varepsilon_{t-1}.
$$

The $t$ statistics are −22 and 32. The routine reports that it has converged. This is no freak. In 240 such samples of pure noise, the lab's own package found two significant coefficients 62 times. In all 62 their signs were opposite.

To see what went wrong, look at what the model says about the world, and not at its coefficients one by one.

## Where you were, and what hit you

A series can carry its past in two ways. An **autoregressive** term keeps a share of *where it was*, like a room that cools a little every hour. In the picture that share is the slope of the line. A **moving-average** term keeps a share of *what hit it*. A strike in June lowers deliveries in June and in July, and then it is over. An **ARMA** model has both.

::: statement ARMA(1,1) and its echo
Let the shocks $\varepsilon_t$ be independent with mean zero, and let

$$ {#eq:arma}
y_t = \phi\, y_{t-1} + \varepsilon_t + \theta\, \varepsilon_{t-1}.
$$

If $\abs{\phi} < 1$, the series is stationary. A shock of size 1 still adds $\psi_j$ after $j$ periods, where $\psi_0 = 1$ and

$$ {#eq:echo}
\psi_j = (\phi+\theta)\,\phi^{\,j-1}, \qquad j \ge 1.
$$

If $\abs{\theta} < 1$, the shocks can be computed from the past. The best forecast of $y_{t+1}$ is then $\sum_{j \ge 1} \pi_j\, y_{t+1-j}$ with

$$ {#eq:weights}
\pi_j = (\phi+\theta)(-\theta)^{\,j-1}.
$$
:::

Both lists begin with $\phi + \theta$. In the example that is 0.06. So the first echo of a shock is 0.06, and the later ones are smaller still. Two enormous coefficients describe next to nothing.

If $\theta = -\phi$, nothing is left at all, and $\phi$ can be any number you like. That is why the fit finds something in noise. The likelihood says how well each pair of coefficients suits the data. Here it is a long ridge along $\theta = -\phi$, almost level. A $t$ statistic measures the bend at one point of the ridge and takes the hill for a neat dome. It never asks what lies at the other end. At $\phi = \theta = 0$ the log-likelihood is only 2.2 lower.

::: proof Follow one shock
Let a single shock of size 1 arrive. It enters with weight 1. One period later it is still there twice: through the value, with weight $\phi$, and directly, with weight $\theta$. From then on only the value carries it, and each period multiplies by $\phi$. That is [eq:echo].

For the forecast solve [eq:arma] for the shock: $\varepsilon_t = y_t - \phi y_{t-1} - \theta\varepsilon_{t-1}$. This is the same equation with the parts exchanged. The value $y_t$ now plays the shock, $-\theta$ takes the place of $\phi$, and $-\phi$ that of $\theta$. So $y_{t-j}$ enters $\varepsilon_t$ with weight $-(\phi+\theta)(-\theta)^{j-1}$. Bring these terms to the other side, and [eq:weights] is the forecast.

You must start somewhere, with a wrong $\varepsilon_0$. The mistake is multiplied by $-\theta$ at every step. It dies out if $\abs{\theta} < 1$ and explodes if $\abs{\theta} > 1$.
:::

## The twin nobody can see

A moving average with $\theta = 0.5$ has an autocorrelation of $\theta/(1+\theta^2) = 0.4$ at lag 1 and none beyond. So has one with $\theta = 2$. If the shocks are normal, and half as large in the second, nobody who sees only the data can tell the two apart. Yet in one a shock comes back at half its size, and in the other at twice.

Software reports the twin with $\abs{\theta} < 1$, because only its shocks can be computed from the past. The name for this is **invertibility**. It is a convention, not a finding.

::: aside Which of the two was it?
An autoregression with $\phi = 0.3$ echoes a shock with 0.30, 0.09 and 0.03. A moving average with $\theta = 0.28$ echoes 0.28 and then nothing. Take 200 values of the first and fit both. The moving average, which is wrong, fits better in 27 of 100 samples. With 800 values it still does in 10.

The price of the mistake is as small as the difference. The right model explains 9.0 % of the next value, the best moving average 8.3 %. What a record can hardly tell apart, the next forecast hardly needs to know.
:::

::: pitfall The same pattern can be real
Opposite signs do not prove that there is nothing. Take a series that keeps 0.9 of its deviation, and measure it with an error twice as large as its shocks. What you record is an ARMA(1,1) with $\phi = 0.9$ and $\theta = -0.59$. Granger and Morris showed that sums of series, and series measured with error, lead to mixed models [@granger1976]. Here $\phi + \theta$ is 0.31, and that can be heard.
:::

::: practice Before you believe a mixed model
- Print the echo $\psi_1, \psi_2, \dots$ beside the coefficients. Two models with the same echo make the same forecasts.
- If $\phi$ and $-\theta$ are close, take both out and compare the likelihoods. Test the pair, never one at a time.
- Set the bar higher than the table does. Twice the gain in log-likelihood should pass 5.99 in 5 % of noise samples. It does in 12 %, and at 200 observations the honest bar is about 8.
:::

The usual tables fail because under noise $\phi$ has no true value that an estimate could settle on. In 2012 Andrews and Cheng gave a general theory of tests under such **weak identification**, and applied it to this very model [@andrews2012]. The same illness [appears elsewhere](/lab/maximum-likelihood-numerical-econometrics/#mle-identification-guide), and its sign is always a ridge.

```python check
import warnings
import numpy as np
import statsmodels.api as sm
from scipy.signal import lfilter
warnings.filterwarnings("ignore")
# the echo and the forecast weights, by brute force
one = np.r_[1.0, np.zeros(11)]
for f, th in ((0.9, -0.5), (-0.93, 0.99), (0.6, 0.4)):
    echo = lfilter([1, th], [1, -f], one)
    assert np.allclose(echo[1:], (f + th)*f**np.arange(11))
    back = -lfilter([1, -f], [1, th], one)
    assert np.allclose(back[1:], (f + th)*(-th)**np.arange(11))
# the example of the opening: column 44 of 240 samples of noise
y = np.random.default_rng(11).normal(size=(200, 240))[:, 44]
m = sm.tsa.ARIMA(y, order=(1, 0, 1)).fit()
i = [m.param_names.index(k) for k in ("ar.L1", "ma.L1")]
assert np.allclose(m.params[i], (-0.93, 0.99), atol=0.005)
assert np.allclose(m.params[i]/m.bse[i], (-22, 32), atol=0.5)
assert m.mle_retvals["converged"]
none = sm.tsa.ARIMA(y, order=(0, 0, 0)).fit()
assert round(m.llf - none.llf, 1) == 2.2
# measured with an error whose spread is twice that of the shocks
r = -0.9*4/(1 + (1 + 0.81)*4)
th = (1 - np.sqrt(1 - 4*r*r))/(2*r)
assert round(th, 2) == -0.59 and round(0.9 + th, 2) == 0.31
# an autoregression read as a moving average: how often, and at what price
def wrong(T, R=2000, f=0.3):
    y = lfilter([1], [1, -f], rng.normal(size=(T + 60, R)), axis=0)[60:]
    a, b = y[:-1], y[1:]
    k = (a*b).sum(0)/(a*a).sum(0)
    right = ((b - k*a)**2).sum(0) + y[0]**2*(1 - k*k)
    S = np.array([(lfilter([1], [1, q], y, axis=0)**2).sum(0)
                  for q in np.arange(-0.2, 0.9, 0.02)])
    j, col = S.argmin(0).clip(1, len(S) - 2), np.arange(R)
    u, v, w = S[j-1, col], S[j, col], S[j+1, col]
    return np.mean(v - (u - w)**2/(8*(u - 2*v + w)) < right)
rng = np.random.default_rng(3)
got = wrong(200), wrong(800)
assert abs(got[0] - 0.265) < 0.035 and abs(got[1] - 0.101) < 0.025, got
q = np.arange(0, 0.6, 0.001)
known = 1 - (1 - 0.3*q)/((1 - q*q)*(1 + 0.3*q))
assert round(q[known.argmax()], 2) == 0.28 and round(known.max(), 3) == 0.083
# twice the gain in log-likelihood over noise, exact likelihood
def loglik(y, f, th):
    T, r = len(y), (1 + 2*th*f + th*th)/(1 - f*f)
    guess = s = logs = 0.0
    for t in range(T):
        e = y[t] - guess
        s, logs = s + e*e/r, logs + np.log(r)
        guess, r = f*y[t] + th*e/r, 1 + th*th - th*th/r
    return -0.5*T*np.log(s/T) - 0.5*logs
rng = np.random.default_rng(99)
z = rng.normal(size=(200, 1000))
z = z - z.mean(0)
# the hill has long narrow ridges, so a coarse grid misses some summits
grid = np.arange(-0.97, 0.98, 0.0485)
P = np.zeros((2, 1000))
top = np.full(1000, -np.inf)
for f in grid:
    L = loglik(z[:, None, :], f, grid[:, None])
    j = L.argmax(0)
    new = L[j, np.arange(1000)]
    P = np.where(new > top, np.stack([np.full(1000, f), grid[j]]), P)
    top = np.maximum(top, new)
step = 0.024
turns = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]
for k in range(40):
    c = np.stack([P + step*np.array(d)[:, None] for d in turns])
    c = np.clip(c, -0.9995, 0.9995)
    L = loglik(z[:, None, :], c[:, 0], c[:, 1])
    j = L.argmax(0)
    P, top = c[j, :, np.arange(1000)].T, L.max(0)
    step = step if np.mean(j != 4) > 0.03 else step/2
gain = 2*(top + 100*np.log((z**2).mean(0)))
assert 0.10 < np.mean(gain > 5.99) < 0.15, np.mean(gain > 5.99)
assert 7.3 < np.quantile(gain, 0.95) < 8.7, np.quantile(gain, 0.95)
# the AIC asks for a gain of two for each coefficient
assert 0.27 < np.mean(gain > 4) < 0.36, np.mean(gain > 4)
```

=== interactive | forecast-arma-lab | Silence the echo
skills: forecast.arma, forecast.acf-pacf
minutes: 7
level: applied
param: phi | Share of the value that is kept, φ | −0.95 to 0.95 by 0.05 | 0.6
param: theta | Share of the last shock that returns, θ | −2 to 2 by 0.1 | 0.5

The bars are the echo of a single shock, period by period. The dots are the autocorrelations, which is all that a record can show you.

Two tasks. Leave φ at 0.6 and make the series forget everything, with θ alone. Then set φ to zero and compare θ = 0.5 with θ = 2. Which of the two lists moves, and which does not?

```python
import numpy as np
import matplotlib.pyplot as plt

phi, theta = {{phi}}, {{theta}}
later = np.arange(12)

# what one shock of size 1 adds, 0, 1, 2, ... periods later
echo = np.r_[1, (phi + theta)*phi**later]

# variance and first covariance of the series
v0 = (1 + 2*phi*theta + theta**2)/(1 - phi**2)
v1 = phi*v0 + theta
alike = np.r_[1, v1/v0*phi**later]

# the part of the next value that the past explains
known = 1 - max(1, theta**2)/v0

print("echo:           ", np.round(echo[:5] + 0.0, 2))
print("autocorrelation:", np.round(alike[:5] + 0.0, 2))
print(f"the past explains {known:.0%} of the next value")

plt.figure(figsize=(6, 3.7))
lags = np.arange(13)
plt.bar(lags, echo, width=0.5, color="C1", alpha=0.8,
        label="echo of one shock")
plt.plot(lags, alike, "o", color="C0", label="autocorrelation")
plt.axhline(0, color="C3", lw=0.8)
plt.xlabel("periods later, or lag")
plt.legend()
```

At θ = −0.6 both lists are empty behind the first entry. Two coefficients of 0.6 describe pure noise. With φ at zero, the first echo goes from 0.5 to 2 while the dots stay at 0.4. The data cannot tell these twins apart, and a forecast cannot use the difference: the past explains 20 % either way.

```python check
def both(phi, theta):
    v0 = (1 + 2*phi*theta + theta**2)/(1 - phi**2)
    return ((phi + theta), (phi*v0 + theta)/v0, 1 - max(1, theta**2)/v0)
assert np.allclose(both(0.6, -0.6), 0)
assert np.allclose(both(0, 0.5), (0.5, 0.4, 0.2))
assert np.allclose(both(0, 2), (2, 0.4, 0.2))
```

=== code | forecast-arma-worked | A clock or a pendulum?
skills: forecast.arma, forecast.acf-pacf
minutes: 11
level: applied

In 1927 Yule looked at the sunspots and asked where chance comes in [@yule1927]. Perhaps the sun keeps a hidden clock, and chance only blurs the view. Or perhaps the sun is a pendulum, and chance pushes the pendulum itself.

Fit both to the same hundred years, 1850 to 1949. The clock is the sine wave that fits best. The pendulum predicts each year from the two years before it. The clock explains 59 % of the hundred years. How much of the next 59 will it explain?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.sunspots.load_pandas().data
year, y = d["YEAR"].to_numpy(), d["SUNACTIVITY"].to_numpy()
learn = (year >= 1850) & (year < 1950)
after = year >= 1950

# the clock: a wave of one period, whatever happens
def wave(period):
    turn = 2*np.pi*year/period
    X = np.column_stack([np.ones(len(y)), np.cos(turn), np.sin(turn)])
    return X @ np.linalg.lstsq(X[learn], y[learn], rcond=None)[0]

periods = np.arange(8, 14, 0.01)
loss = [np.sum((y - wave(p))[learn]**2) for p in periods]
period = periods[np.argmin(loss)]
clock = wave(period)

# the pendulum: a level and the last two years
t = np.flatnonzero(learn)
X = np.column_stack([np.ones(len(t)), y[t-1], y[t-2]])
c, a, b = np.linalg.lstsq(X, y[t], rcond=None)[0]

def ahead(h):
    now, before = y[1:-h], y[:-h-1]
    for _ in range(h):
        now, before = c + a*now + b*before, now
    return np.r_[np.full(h + 1, np.nan), now]

def explains(f, w):
    usual = y[learn].mean()
    return 1 - np.sum((y - f)[w]**2)/np.sum((y[w] - usual)**2)

def row(name, f):
    print(f"{name:19s}{explains(f, learn):11.0%}{explains(f, after):11.0%}")

print(f"{'explains':19s}{'1850-1949':>11s}{'1950-2008':>11s}")
row(f"clock of {period:.1f} years", clock)
for h in (1, 2, 5):
    row(f"pendulum, {h} ahead", ahead(h))
keeps = np.sqrt(-b)
turn = 2*np.pi/np.arccos(a/(2*keeps))
print(f"left alone it turns in {turn:.1f} years")
print(f"and keeps {keeps:.2f} of its swing a year")

plt.figure(figsize=(6, 3.7))
show = year >= 1930
plt.plot(year[show], y[show], color="C0", lw=1, label="the sun")
plt.plot(year[show], clock[show], "--", color="C2", label="clock")
plt.plot(year[show], ahead(2)[show], color="C1",
         label="pendulum, two years ahead")
plt.axvline(1949.5, color="C3", ls=":")
plt.ylabel("sunspot number")
plt.legend()
```

The clock keeps rough step for three turns and then runs against the sun. In 2000 the sun stood at 120, close to the top of its turn, and the clock said 15. It cannot be put right, because it does not listen.

The pendulum does not know what year it is. It knows where the sun stands and which way it is moving, and every new year corrects it. That is why, one or two years ahead, it is as good after 1949 as before. Its own memory is short: after one turn about a ninth of a swing is left. So five years ahead it has little to say in either period.

One thing it cannot do is in the picture as well. On average the sun climbs for four years and falls for almost seven. A linear model with normal shocks looks the same when time runs backwards.

```python check
assert round(period, 1) == 11.1
assert round(explains(clock, learn), 2) == 0.59
assert round(explains(clock, after), 2) == -0.14
two = ahead(2)
assert round(explains(two, learn), 2) == 0.57
assert round(explains(two, after), 2) == 0.58
assert round(y[year == 2000][0]) == 120
assert round(clock[year == 2000][0]) == 15
first, late = (year >= 1950) & (year < 1983), year >= 1983
assert np.corrcoef(y[first], clock[first])[0, 1] > 0.3
assert np.corrcoef(y[late], clock[late])[0, 1] < -0.25
assert round(keeps**turn, 2) in (0.11, 0.12), keeps**turn
tops = [1750, 1761, 1769, 1778, 1787, 1804, 1816, 1830, 1837, 1848,
        1860, 1870, 1883, 1893, 1905, 1917, 1928, 1937, 1947, 1957,
        1968, 1979, 1989, 2000]
low = []
for p, q in zip(tops[:-1], tops[1:]):
    w = np.flatnonzero((year > p) & (year < q))
    low.append(year[w][y[w].argmin()])
for p in tops:
    k = np.flatnonzero(year == p)[0]
    assert y[k] == y[k-2:k+3].max(), p
up = np.mean(np.array(tops[1:]) - low)
down = np.mean(np.array(low) - tops[:-1])
assert 3.9 < up < 4.6 and 6.3 < down < 6.95, (up, down)
```

=== codechallenge | forecast-arma-challenge | Read the shocks back
skills: forecast.arma
minutes: 13
level: applied

A factory's output is a moving average: this week's shock plus the share θ of last week's. You see the output and never the shocks. If you knew them, next week's forecast would be θ times the last one.

Write `shocks(y, theta)`. Walk through the weeks and take out of each value what the last shock left in it: $\hat\varepsilon_t = y_t - \theta\hat\varepsilon_{t-1}$. You do not know the shock before the first week, so start from zero. The tests then feed your function two worlds, one with θ = 0.5 and one with θ = 2.

```python starter
import numpy as np

rng = np.random.default_rng(8)
true = rng.normal(size=4001)

# output of a factory, weeks 1 to 4,000
y = true[1:] + 0.5*true[:-1]

def shocks(y, theta):
    found = np.zeros(len(y))
    last = 0.0
    for t in range(len(y)):
        found[t] = ...
        last = ...
    return found

# the best forecast of the week after the last one
forecast = ...
```

```python tests
mine = shocks(y, 0.5)
assert mine.shape == y.shape, "return one shock for each week"
first = shocks(np.array([1.0, 0.0, 0.0]), 0.5)
assert np.allclose(first, [1, -0.5, 0.25]), "carry each shock forward"
gap = np.abs(mine - true[1:])
assert gap[20:].max() < 1e-5, "the start should be forgotten by now"
assert np.isclose(forecast, 0.5*mine[-1]), "theta times the last shock"
print(f"{'off by':14s}{'at first':>10s}{'20 weeks on':>14s}")
print(f"{'theta 0.5':14s}{gap[0]:10.2f}{gap[20]:14.0e}")
z = true[1:] + 2*true[:-1]
wild = np.abs(shocks(z, 2) - true[1:])
print(f"{'theta 2':14s}{wild[0]:10.2f}{wild[20]:14.0e}")
twin = shocks(z, 0.5)
r = np.corrcoef(twin[1:], twin[:-1])[0, 1]
c = np.corrcoef(twin, true[1:])[0, 1]
print("theta 2 read as 0.5:")
print(f"  memory left {abs(r):.2f}")
print(f"  correlation with true shocks {c:.2f}")
```

```python solution
import numpy as np

rng = np.random.default_rng(8)
true = rng.normal(size=4001)

# output of a factory, weeks 1 to 4,000
y = true[1:] + 0.5*true[:-1]

def shocks(y, theta):
    found = np.zeros(len(y))
    last = 0.0
    for t in range(len(y)):
        found[t] = y[t] - theta*last
        last = found[t]
    return found

forecast = 0.5*shocks(y, 0.5)[-1]
```

hint: In week t the value holds the new shock and `theta*last`. Subtract the second.
hint: Inside the loop: `found[t] = y[t] - theta*last`, then `last = found[t]`.
hint: The forecast is `0.5*shocks(y, 0.5)[-1]`. The shock of next week has mean zero.
success: A share below one forgets a wrong start. A share above one never does, and its twin fits as well with other shocks.

=== case | forecast-arma-case | Two stars for an exchange rate
skills: forecast.arma, forecast.acf-pacf
minutes: 9
level: applied

An analyst fits an ARMA(1,1) to 200 weekly changes of an exchange rate, in per cent. Standard errors stand in brackets.

| | ARMA(1,1) | Only an average |
|---|---|---|
| φ | −0.90 (0.09) | |
| θ | 0.95 (0.06) | |
| Log-likelihood | −270.3 | −271.8 |
| AIC | 548.6 | 547.5 |

The report says: "Both coefficients are highly significant. A rise is followed by a fall of almost the same size."

step: What does the fitted model really say about the week after a surprise rise of 1 %?
- [ ] A fall of 0.90 %. :: That reads φ alone. The moving-average term gives back 0.95 in the same week.
- [x] A rise of 0.05 %. :: The first echo is φ + θ. After it the echoes change sign and shrink, since each week multiplies by −0.90.
- [ ] A rise of 0.95 %. :: That reads θ alone. The autoregressive term takes 0.90 away in the same week.
- [ ] Nothing can be said without the size of the last value. :: An echo belongs to a shock, whatever the level was.
explain: In a mixed model no coefficient means anything alone. Add them first.

step: Which number in the table decides whether the changes remember anything?
- [ ] The $t$ statistic of φ, −10. :: It measures the bend at one point of a ridge. Along the ridge φ can go to zero at little cost, if θ goes with it.
- [ ] The $t$ statistic of θ, 15. :: It has the same trouble. The two can only be judged together.
- [ ] The AIC, which favours the average. :: It points the right way here. In noise it still picks the ARMA in about three samples of ten.
- [x] The gap of 1.5 between the two log-likelihoods. :: It compares the model with a world without memory. Twice the gap, before rounding, is 2.9 for two extra coefficients.
explain: Take both terms out together and see how much the fit loses. Here it loses less than chance alone would often give.

step: "2.9 is below 5.99, but the sample is small, so a lower bar would be fair." What do you answer?
- [x] The bar is too low already. :: Noise passes 5.99 in 12 samples of 100, because under noise φ has no true value. About 8 would be fair.
- [ ] Agreed: small samples need a lower bar. :: Lowering a bar until something passes is how noise gets published.
- [ ] The bar is right, since two coefficients were tested. :: Two is the right count for ordinary cases. Here one of the two means nothing once the other is gone.
- [ ] The test needs normal shocks, so no bar applies. :: Normality is a detail beside the ridge.
explain: Report that no memory was found. The table was made from a random number generator, and the report would have found a pattern in it.

```python check
import warnings
import numpy as np
import statsmodels.api as sm
warnings.filterwarnings("ignore")
y = np.random.default_rng(11).normal(size=(200, 240))[:, 120]
m = sm.tsa.ARIMA(y, order=(1, 0, 1)).fit()
none = sm.tsa.ARIMA(y, order=(0, 0, 0)).fit()
i = [m.param_names.index(k) for k in ("ar.L1", "ma.L1")]
assert np.allclose(m.params[i], (-0.90, 0.95), atol=0.0055)
assert np.allclose(m.bse[i], (0.09, 0.06), atol=0.005)
assert round(m.llf, 1) == -270.3 and round(none.llf, 1) == -271.8
assert round(m.aic, 1) == 548.6 and round(none.aic, 1) == 547.5
assert round(2*(m.llf - none.llf), 1) == 2.9
```

=== match | forecast-arma-match | What becomes of a shock?
skills: forecast.arma
minutes: 7
level: applied

Match each pair of coefficients with the life of a shock. Add the two before you decide.

φ = 0.9, θ = −0.9 => Nothing: the series is noise, written the long way
φ = 0, θ = 0.5 => Half of it returns in the next period, and then it is over
φ = 0.9, θ = −0.5 => An echo of 0.4 that loses a tenth of itself each period
φ = −0.7, θ = 0 => Swings from one side to the other, each time smaller
φ = 1, θ = −0.6 => 0.4 of it stays for ever, as exponential smoothing assumes
φ = 0.9, θ = 0 => An echo of 0.9 that loses a tenth of itself each period
