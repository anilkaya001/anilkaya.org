---
course: bayes
module: bayes-time
title: 5 · Parameters that move
summary: If the truth moves, fifty years of data can be worth eight months. A belief learns to forget, volatility becomes a number that nobody ever sees, and in the end somebody has to act.
---

=== read | bayes-time-trend | Fifty years of data, worth eight months
skills: bayes.moving-parameters
minutes: 12
level: applied
figure: bayes/forget

In the first quarter of 1980, prices in the United States rose at a yearly rate of 14.6 %. Had you trusted all quarters since 1959 alike, you would have expected 4.8 %. With 83 quarters behind you and a standard error of 0.4, you would have been very sure.

In [module 1](/lab/bayesian-econometrics/#bayes-belief-growth) an optimist and a pessimist watched American growth, and both ended very sure of one number. That is what Bayes' rule does when the truth stands still. Every quarter adds its bit of precision, and after fifty years a new one counts for half a per cent.

What if the truth walks?

::: statement A belief that forgets
Each quarter the level $\mu_t$ takes a random step with variance $\sigma_\eta^2$, and you see it through noise with variance $\sigma_\varepsilon^2$. Steps and noise are normal and independent:

$$ {#eq:level}
y_t = \mu_t + \varepsilon_t, \qquad \mu_t = \mu_{t-1} + \eta_t .
$$

Let the belief about the last level be a bell with centre $m$ and variance $V$. First the step makes it wider, $P = V + \sigma_\eta^2$. Then the new quarter pulls it by the weight $K$:

$$ {#eq:gain}
\begin{aligned}
m' &= m + K\,(y_t - m), \qquad K = \frac{P}{P + \sigma_\varepsilon^2}, \\
V' &= (1 - K)\,P .
\end{aligned}
$$

In the long run $K$ settles where

$$ {#eq:steady}
\frac{K^2}{1 - K} = \frac{\sigma_\eta^2}{\sigma_\varepsilon^2}, \qquad V' = K\sigma_\varepsilon^2 .
$$
:::

The last formula has a plain meaning. A variance of $K\sigma_\varepsilon^2$ is what $1/K$ quarters would give if nothing moved. **A belief that forgets is worth $1/K$ observations, however long the series.**

::: proof Module 1, and one line of algebra
The second formula is the precision-weighted average of module 1, with $P$ as the variance of the prior.

As the old $V$ grows, the new one grows with a slope of $(1 - K)^2$. That is less than one, so $V$ settles. Then $P = (1 - K)P + \sigma_\eta^2$, so $KP = \sigma_\eta^2$. The formula for $K$ says $P = \sigma_\varepsilon^2 K/(1 - K)$. Put this into the line before, and the first claim follows. And $V' = (1 - K)P = K\sigma_\varepsilon^2$.
:::

For American inflation from 1959 to 2009 the best fit has steps with a spread of 0.87 points and noise with a spread of 1.84. The model with a moving level beats the one with a fixed mean by 70 points of log likelihood. Its $K$ is 0.37, and $1/0.37$ is 2.7 quarters. **Fifty years of data are worth eight months.**

Is that a loss? The belief about today's level is never better than ±1.1 points. The forecast of 1980 claimed ±0.4. It did not know more. It had forgotten to forget.

The settled rule is an old friend. It is the exponentially weighted average, and Muth showed in 1960 that it is the best forecast for exactly this kind of series [@muth1960]. In several dimensions the same two steps, wider and then pulled, are the Kalman filter. Its home is [another course](/lab/cointegration-vecm-state-space/#coint-state-space-guide).

## How fast should a belief forget?

Fit the model to two halves of the series, with priors for step and noise that are flat. The table gives posterior medians, with 90 % intervals for the weight.

| | Spread of a step | Spread of the noise | Weight of a new quarter |
|---|---|---|---|
| 1959 to 1983 | 1.1 | 1.6 | 50 % (38 to 64) |
| 1984 to 2009 | 0.2 | 2.2 | 8 % (2 to 21) |

So the right speed of forgetting has itself moved. Before 1984 half of every surprise was news about the years to come. After 1984 nearly all of it was noise. Stock and Watson describe American inflation in just this way, with a step and a noise that both change over time [@stockwatson2007].

::: aside Good policy or good luck?
Did the central bank learn, or did the shocks become smaller? Models with coefficients that move were built to answer this, and they disagree.

Primiceri finds that policy did change, that this hardly mattered for the rest of the economy, and that the shocks mattered more [@primiceri2005]. Sims and Zha find the best fit when only the variances move [@sims2006]. Cogley and Sargent find that inflation became more persistent in the 1970s and less so in the 1980s and 1990s [@cogley2005].
:::

::: pitfall When the best estimate says "never"
Fit the model to the years from 1992 to the middle of 2008, and the most likely step is about 0.2. Add one more quarter, and it is exactly zero. Taken at its word, the level never moves again.

Stock and Watson showed that this estimate lands on zero far too often [@stock1998]. For American growth it says that the trend has not changed since the 1950s, while other estimates allow a fall of 0.9 points. The posterior does not fall into this hole. With the extra quarter it still gives one chance in twenty to a step above 0.3. Average over the step. Do not plug in its best value.
:::

::: practice Print the memory of your belief
- Beside every estimate that moves, print $1/K$: the number of observations it is worth.
- Fit the speed of forgetting on recent years as well as on all.
- Older data sharpen a belief only as far as the old world is the present one.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
y = 400*np.diff(np.log(d["cpi"].to_numpy()))
i = np.flatnonzero(when == 1980)[0]
assert (i, round(y[i], 1), round(y[:i].mean(), 1)) == (83, 14.6, 4.8)
assert round(y[:i].std(ddof=1)/np.sqrt(i), 1) == 0.4
def filt(noise, step, y, m0=2.0, P0=4.0):
    m, P = np.zeros_like(noise) + m0, np.zeros_like(noise) + P0
    L = 0
    for x in y:
        P = P + step**2
        F = P + noise**2
        L = L - 0.5*(np.log(2*np.pi*F) + (x - m)**2/F)
        K = P/F
        m, P = m + K*(x - m), (1 - K)*P
    return L, K, P
best = minimize(lambda p: -filt(*np.exp(p), y)[0], [0.5, 0],
                method="Nelder-Mead").x
noise, step = np.exp(best)
assert abs(noise - 1.84) < 0.03 and abs(step - 0.87) < 0.03
L, K, V = filt(noise, step, y)
assert abs(K - 0.37) < 0.01 and abs(K*K/(1 - K) - (step/noise)**2) < 1e-6
assert np.isclose(V, K*noise**2) and round(np.sqrt(V), 1) == 1.1
assert round(1/0.37, 1) == 2.7 and round(3/0.37) == 8
# the same start, and a level that never moves
fixed = filt(np.linspace(2, 4, 201), 0, y)[0].max()
assert abs(L - fixed - 70) < 0.6, L - fixed
gain = lambda e, h: (np.sqrt((h/e)**4 + 4*(h/e)**2) - (h/e)**2)/2
E, H = [g.ravel() for g in np.meshgrid(np.linspace(0.6, 3.4, 57),
                                       np.linspace(0, 2.5, 126))]
def middle(x, w):
    o = np.argsort(x)
    c = w[o].cumsum()/w.sum()
    return x[o][np.searchsorted(c, [0.05, 0.5, 0.95])]
for a, b, start, told in (
        (1959, 1984, 2.0, (1.1, 1.6, 38, 50, 64)),
        (1984, 2010, 4.0, (0.2, 2.2, 2, 8, 21))):
    L = filt(E, H, y[(when >= a) & (when < b)], start)[0]
    w = np.exp(L - L.max())
    low, mid, high = 100*middle(gain(E, H), w)
    got = (middle(H, w)[1], middle(E, w)[1], low, mid, high)
    assert np.allclose(got, told, atol=[0.06, 0.06, 1, 1, 1]), got
for end, likely in ((2008.4, 0.18), (2008.6, 0)):
    L = filt(E, H, y[(when >= 1992) & (when < end)], 3.0)[0]
    assert abs(H[L.argmax()] - likely) < 1e-9
assert abs(middle(H, np.exp(L - L.max()))[2] - 0.3) < 0.03
```

=== interactive | bayes-time-dial | How fast should a belief forget?
skills: bayes.moving-parameters
minutes: 6
level: applied
param: weight | Weight of a new quarter, in per cent | 1 to 100 by 1 | 3

The dots are fifty years of inflation. The line is a belief that follows them. Your finger decides how much each new quarter counts. The second picture is the typical miss of the next forecast, before 1984 and after.

Push the weight up from 3. Watch the line in the 1970s first, and then in the 1990s. Where is the lowest point of each curve?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

weight = {{weight}}

# yearly rate of inflation in per cent, quarter by quarter, 1959-2009
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
y = 400*np.diff(np.log(d["cpi"]))

# one belief for each weight from 1 to 100 per cent, all at once
share = np.arange(1, 101)/100
belief, before = np.full(100, y[:4].mean()), []
for x in y:
    before.append(belief)
    belief = belief + share*(x - belief)
before = np.array(before)

def miss(k):
    return np.sqrt(((y[k, None] - before[k])**2).mean(0))

first = miss((when >= 1960) & (when < 1984))
later = miss(when >= 1984)

fig, (left, right) = plt.subplots(
    1, 2, figsize=(6.6, 3.7), gridspec_kw={"width_ratios": [3, 2]})
left.plot(when, y, ".", color="C3", ms=4)
left.plot(when, before[:, weight - 1], color="C1", lw=2)
left.axvline(1984, color="C3", lw=0.8, ls=":")
left.set_ylabel("inflation, per cent a year")
for line, name, color in ((first, "before 1984", "C0"),
                          (later, "after", "C3")):
    right.plot(100*share, line, color=color, label=name)
    right.plot(weight, line[weight - 1], "o", color="C1", ms=8)
right.set(xlabel="weight, per cent", ylim=(2, 5))
right.set_title("typical miss of the next forecast", fontsize=10)
right.legend()
plt.tight_layout()

print(f"the belief is worth {100/weight:.1f} quarters")
print(f"typical miss: {first[weight - 1]:.2f} before 1984, "
      f"{later[weight - 1]:.2f} after")
```

Before 1984 the best weight is near one half. After 1984 it is below one fifth, and even that is too high: a slow belief arrives late from the 1970s. One that starts afresh in 1984 does best with about 5 %.

```python check
a, b = 100*share[first.argmin()], 100*share[later.argmin()]
assert 40 <= a <= 60 and 8 <= b < 20, (a, b)
total, m = 0, np.full(100, 3.5)
for x in y[when >= 1984]:
    total, m = total + (x - m)**2, m + share*(x - m)
assert 4 <= 100*share[total.argmin()] <= 6
```

=== code | bayes-time-memory | When did inflation lose its memory?
skills: bayes.moving-parameters
minutes: 12
level: advanced

If inflation is high this quarter, how much of that carries over to the next? Call this share the memory. In a crisis it is the number that a central bank wants most.

The code lets the level walk, or the memory walk, or both. Each story is tried with many sizes of the steps, and each size has a filter of its own. All of them run side by side, so no sampler is needed. The record adds up how well each quarter was forecast, as in [module 2](/lab/bayesian-econometrics/#bayes-regression-evidence).

How large was the memory in 1980? Make a guess, and then see whether the three stories agree.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# yearly rate of inflation in per cent, quarter by quarter, 1959-2009
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[2:]
p = 400*np.diff(np.log(d["cpi"]))

# inflation = level + memory x last quarter + noise
sizes = np.meshgrid([1.6, 1.8, 2, 2.2], [0, 0.1, 0.2, 0.4, 0.8],
                    [0, 0.05, 0.1, 0.15])
noise, step_level, step_memory = [s.ravel() for s in sizes]
many = len(noise)

# the belief about level and memory: centres and variances
m = np.zeros((many, 2))
V = np.tile(np.diag([16.0, 1.0]), (many, 1, 1))
record, memory = np.zeros(many), []
for now, last in zip(p[1:], p[:-1]):
    # both may have moved
    V[:, 0, 0] += step_level**2
    V[:, 1, 1] += step_memory**2
    z = np.array([1, last])
    g = V @ z
    F = g @ z + noise**2
    miss = now - m @ z
    record += -0.5*(np.log(2*np.pi*F) + miss**2/F)
    # the pull of module 1
    m = m + g*(miss/F)[:, None]
    V = V - g[:, :, None]*g[:, None, :]/F[:, None, None]
    memory.append(m[:, 1])
memory = np.array(memory)

a, b = step_level > 0, step_memory > 0
stories = {"only the level walks": a & ~b, "only the memory walks": ~a & b,
           "both walk": a & b, "nothing walks": ~a & ~b}
at = np.flatnonzero(when == 1980)[0]
plt.figure(figsize=(6, 3.7))
print(f"{'':21s} record   memory in")
print(f"{'':28s}  1980  2000")
for (name, k), color in zip(stories.items(), ("C3", "C2", "C1", "C0")):
    trust = np.exp(record[k] - record.max())
    total = record.max() + np.log(trust.mean())
    path = memory[:, k] @ trust/trust.sum()
    print(f"{name:21s}{total:7.1f}{path[at]:6.2f}{path[at + 80]:6.2f}")
    if color != "C0":
        plt.plot(when[20:], path[20:], color=color, label=name)
plt.axhline(0, color="C3", lw=0.8, ls=":")
plt.ylabel("share that carries over")
plt.ylim(-0.6, 1.1)
plt.legend()
```

The same data, and in 1980 the memory is 0.16, or 0.86, or 0.68. A level that wanders and a long memory leave nearly the same trace.

Which story has the better record? The two in which the memory walks lead by 3 to 4 points, which is 20 to 55 to 1. That is support, and no verdict. What all three agree on is plain as well: by 2000 the memory is gone. And a model in which nothing walks trails by about 20 points.

```python check
def told(k):
    trust = np.exp(record[k] - record.max())
    path = memory[:, k] @ trust/trust.sum()
    return record.max() + np.log(trust.mean()), path[at], path[at + 80]
L, M, B, N = [told(k) for k in stories.values()]
assert np.allclose([L[1], M[1], B[1]], [0.16, 0.86, 0.68], atol=0.006)
assert max(abs(s[2]) for s in (L, M, B)) < 0.1
assert 2.9 < M[0] - L[0] < 3.2 and 3.8 < B[0] - L[0] < 4.1
assert 17 < L[0] - N[0] < 23, (L, M, B, N)
```

=== read | bayes-time-volatility | Yesterday's volatility is a belief
skills: bayes.moving-parameters
minutes: 13
level: advanced

On 18 April 2008 the share of Google rose by 20 %, a log return of 18.2. How volatile was the share on that day?

[GARCH](/lab/financial-econometrics-risk-factor-models/#financial-garch-guide) has an answer before the market opens. Its variance is a formula of the returns up to the 17th. It expected log returns with a spread of 2.2 for the 18th. On the evening of the 18th it still says 2.2. An ordinary day, then, on which something happened that a bell does not produce once in the life of the universe.

Or perhaps the 18th was itself a wild day, and nobody could know that in the morning.

::: statement A volatility of its own
In a model of **stochastic volatility** the log variance $h_t$ is hidden, and it has shocks of its own:

$$ {#eq:sv}
r_t = e^{h_t/2} z_t, \qquad h_t = \mu + \phi\,(h_{t-1} - \mu) + \omega\,e_t ,
$$

with $z_t$ and $e_t$ independent standard normals. In the long run $h_t$ has the variance $s^2 = \omega^2/(1 - \phi^2)$, and the returns have the kurtosis

$$ {#eq:kurt}
\frac{\E\,r_t^4}{(\E\,r_t^2)^2} = 3\,e^{s^2} .
$$
:::

So normal shocks with a hidden volatility make fat tails by themselves. With $s = 1$ the kurtosis is 8.2 in place of 3. Google's returns from 2004 to 2008 have 10.6.

::: proof Two means of a log-normal
Given $h_t$, the fourth moment of the return is $3e^{2h_t}$ and the second is $e^{h_t}$. If $h_t$ is normal with mean $\mu$ and variance $s^2$, then $\E\,e^{h_t} = e^{\mu + s^2/2}$ and $\E\,e^{2h_t} = e^{2\mu + 2s^2}$. Divide $3e^{2\mu + 2s^2}$ by $e^{2\mu + s^2}$.
:::

What does this model say about the 18th? In the morning it expects a volatility of 1.8, and with a chance of 80 % one between 1.3 and 2.8. In the evening it believes that the day had 5.9, between 4.6 and 7.7. It has changed its mind about the day itself.

And it is never sure, even about yesterday. On a typical day the upper end of its 80 % interval is more than twice the lower end. **Nobody has ever seen a daily volatility. You see one return, and one return says little.** With prices from within the day one can come much closer, as [realised variance](/lab/financial-econometrics-risk-factor-models/#financial-realised-idea) shows. And the price of an option holds another belief about it, that of the market: the [page of a name](/flows/ticker/) shows it live.

## One hidden number, forty-one values

How do you compute with a number that nobody sees? Cut the line of possible values of $h_t$ into 41 points, and let the belief be 41 weights.

- **Overnight** the weights spread, because the hidden number moves. That is one multiplication by a table of moves.
- **In the evening** each weight is multiplied by the height of the return under its volatility. That is module 1 again.
- **The sum of the weights** before they are scaled back to one is the forecast density of that day. Add up its logarithms, and you have the record of the model. Why such a score cannot be gamed is told in [another course](/lab/univariate-time-series-forecasting/#forecast-distributions-idea).

With two values in place of 41 this is the [filter for hidden regimes](/lab/maximum-likelihood-numerical-econometrics/#mle-latent-regimes). For one hidden number a grid is exact enough and fast. For several, a grid explodes, and the samplers of module 3 take over. Jacquier, Polson and Rossi did it for this model in 1994 with a cyclic Metropolis sampler [@jacquier1994]. Kim, Shephard and Chib draw all the hidden volatilities at once [@kim1998].

## Who forecasts better?

Let both models forecast all 1,046 days, each averaged over its own parameters. Then give both of them fat-tailed shocks, and do it again.

| Total record, in logs | GARCH | Stochastic volatility |
|---|---|---|
| Normal shocks | −2,312 | −2,244 |
| Fat-tailed shocks, Student's t | −2,230 | −2,228 |

With normal shocks the hidden volatility leads by 68 points. Look at the days one by one: more than half of the lead comes from five of them. Four of these five fall about three weeks after the end of a quarter, when firms report. With fat-tailed shocks both models gain. What is left of the lead is 2 points, no more than another choice of priors would move.

**The lead was not about how volatility moves. It was about how days surprise.** GARCH had no word for a surprise, and Student's t gives it one.

::: pitfall A path that knows the future
Plots of hidden volatility often use all the data, including those that came later. Such a path rises *before* the crash. It is right for history and useless as proof that the crash could be seen coming. For that, use the belief as it stood on the evening before.
:::

::: practice Before you buy a richer model
- Split the lead over the days. If five days carry it, look at those five.
- Change the shocks before you change the dynamics. It is cheaper.
- Report a volatility with an interval, as you would any other estimate.
- Test your sampler on data that you made yourself. Ten years after one famous sampler for such models came out, a correction changed the order of its steps [@delnegro2015].
:::

```python check
import numpy as np
from matplotlib import cbook
from scipy.special import gammaln
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
r = 100*np.diff(np.log(d["adj_close"].astype(float)))
day = d["date"][1:].astype(str)
r -= r.mean()
assert len(r) == 1046 and round((r**4).mean()/(r**2).mean()**2, 1) == 10.6
assert round(3*np.exp(1), 1) == 8.2
j = list(day).index("2008-04-18")
rise = d["adj_close"][1:].astype(float)/d["adj_close"][:-1] - 1
assert round(100*rise[j]) == 20 and round(100*np.log1p(rise[j]), 1) == 18.2
def dens(x, v, nu):
    if nu > 1000:
        return np.exp(-0.5*x*x/v)/np.sqrt(2*np.pi*v)
    c = np.exp(gammaln((nu + 1)/2) - gammaln(nu/2))
    return c/np.sqrt(np.pi*(nu - 2)*v)*(1 + x*x/v/(nu - 2))**(-(nu + 1)/2)
def garch(nus):
    a, p, S, nu = [g.ravel() for g in np.meshgrid(
        [0.02, 0.04, 0.07, 0.10, 0.15], [0.90, 0.95, 0.98, 0.99, 0.995],
        [1.5, 2, 2.5, 3.2], nus)]
    h, trust, out, seen = S**2, np.full(len(a), 1/len(a)), [], []
    for x in r:
        seen.append(np.sqrt((trust*h).sum()))
        like = dens(x, h, 1e9) if nus[0] > 1000 else np.choose(
            np.searchsorted(nus, nu), [dens(x, h, k) for k in nus])
        out.append((trust*like).sum())
        trust = trust*like/out[-1]
        h = S**2*(1 - p) + a*x*x + (p - a)*h
    return np.log(out), np.array(seen)
dawn = []
def hidden(nus, phi, ss, band=False):
    u = np.linspace(-4, 4, 41)
    s, S, nu = [g.ravel() for g in np.meshgrid(ss, [1.5, 1.9, 2.4], nus)]
    v = (S**2)[:, None]*np.exp(s[:, None]*u)
    f = np.array(phi)[:, None, None]
    T = np.exp(-0.5*(u - f*u[:, None])**2/(1 - f**2))
    T /= T.sum(2, keepdims=True)
    w = np.exp(-u*u/2)
    B = np.broadcast_to(w/w.sum(), (len(phi), len(s), 41))
    trust, out, seen = np.full(B.shape[:2], 1/B[..., 0].size), [], []
    order, vol = np.argsort(v.ravel()), np.sort(np.sqrt(v.ravel()))
    for x in r:
        like = np.zeros_like(v)
        for k in nus:
            like[nu == k] = dens(x, v[nu == k], k)
        B = B @ T
        joint = B*like
        day_ = joint.sum(2)
        if band:
            c = (trust[..., None]*B).sum(0).ravel()
            dawn.append([*vol[np.searchsorted(c[order].cumsum(), [0.1, 0.9])],
                         np.exp(c @ np.log(v).ravel()/2)])
        out.append((trust*day_).sum())
        trust, B = trust*day_/out[-1], joint/day_[..., None]
        if band:
            c = (trust[..., None]*B).sum(0).ravel()[order].cumsum()
            low, high = vol[np.searchsorted(c, [0.1, 0.9])]
            mid = np.exp((trust[..., None]*B*np.log(v)).sum()/2)
            seen.append([low, mid, high])
    return np.log(out), np.array(seen)
g, spread = garch([1e9])
s, belief = hidden([1e9], [0.85, 0.90, 0.93, 0.96, 0.99],
                   [0.6, 0.8, 1.0, 1.2], True)
assert abs(g.sum() + 2312) < 1 and abs(s.sum() + 2244) < 1
assert round(spread[j], 1) == 2.2 and r[j]/spread[j] > 8
assert np.allclose(dawn[j], [1.3, 2.8, 1.8], atol=0.06), dawn[j]
assert np.allclose(belief[j], [4.6, 5.9, 7.7], atol=0.08)
assert 2.1 < np.median(belief[:, 2]/belief[:, 0]) < 2.4
lead = s - g
top = np.argsort(-lead)[:5]
assert abs(lead.sum() - 68) < 1 and lead[top].sum() > lead.sum()/2
after = {x[5:] for x in day[top]} - {"09-29"}
assert after == {"04-18", "07-18", "10-21", "10-22"}
gt = garch([4, 5, 7])[0].sum()
st = hidden([4, 5, 7], [0.95, 0.98, 0.99], [0.6, 0.8, 1.0])[0].sum()
assert abs(gt + 2230) < 0.5 and abs(st + 2228) < 0.5, (gt, st)
```

=== code | bayes-time-days | A thousand days on a grid
skills: bayes.moving-parameters
minutes: 12
level: advanced

Here is the whole filter for a hidden volatility, in one loop. It carries 60 settings of the parameters at once and learns which of them to trust.

Before you run it: after a log return of 18, how long does the belief stay high? Then change `phi` to `[0.99]` alone, the value that GARCH would like, and look at the record.

```python
import numpy as np
import matplotlib.pyplot as plt
from matplotlib import cbook

# Google's daily log returns, times 100, August 2004 to October 2008
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
r = 100*np.diff(np.log(d["adj_close"].astype(float)))
r = r - r.mean()

# how long a wild time stays, how wild it gets, and a usual day
phi = np.array([0.85, 0.90, 0.93, 0.96, 0.99])
s, typical = [g.ravel() for g in np.meshgrid(
    [0.6, 0.8, 1.0, 1.2], [1.5, 1.9, 2.4])]

# 41 values of the hidden number, in units of its own spread
u = np.linspace(-4, 4, 41)
vol = typical[:, None]*np.exp(s[:, None]*u/2)
f = phi[:, None, None]
move = np.exp(-0.5*(u - f*u[:, None])**2/(1 - f**2))
move /= move.sum(axis=2, keepdims=True)

start = np.exp(-u*u/2)
belief = np.broadcast_to(start/start.sum(), (len(phi), len(s), 41))
trust = np.full((len(phi), len(s)), 1/(len(phi)*len(s)))
record, middle = 0, []
for x in r:
    # overnight
    belief = belief @ move
    joint = belief*np.exp(-0.5*(x/vol)**2)/vol/np.sqrt(2*np.pi)
    # in the evening: the forecast density, and the new belief
    like = joint.sum(axis=2)
    belief = joint/like[:, :, None]
    today = (trust*like).sum()
    trust = trust*like/today
    record += np.log(today)
    middle.append((trust[:, :, None]*belief*np.log(vol)).sum())
middle = np.exp(middle)

print(f"record {record:.0f}")
for value, weight in zip(phi, trust.sum(1)):
    print(f"phi {value:.2f}: trust {weight:.2f}")
j = np.argmax(r)
print("around the wildest day:")
print(*middle[j - 1:j + 6].round(1))

year = 1970 + d["date"][1:].astype("datetime64[D]").astype(float)/365.25
plt.figure(figsize=(6, 3.7))
plt.plot(year, abs(r), ".", color="C3", ms=3, label="size of the return")
plt.plot(year, middle, color="C1", label="belief about volatility")
plt.xticks(range(2005, 2009))
plt.ylabel("size of the log return, times 100")
plt.legend()
```

The belief jumps from 1.8 to 5.9 on one evening and is back at 2.6 a week later. With `phi` at 0.99 it cannot come back so fast, and the record is 8 points worse: about 2,000 to 1.

The grid costs nothing that matters. Twice as many points change the record by less than a hundredth. That is a check which no sampler offers for free.

```python check
assert abs(record + 2244) < 1
assert np.allclose(middle[[j - 1, j, j + 5]], [1.8, 5.9, 2.6], atol=0.06)
def again(phi, K):
    u = np.linspace(-4, 4, K)
    vol = typical[:, None]*np.exp(s[:, None]*u/2)
    f = np.array(phi)[:, None, None]
    T = np.exp(-0.5*(u - f*u[:, None])**2/(1 - f**2))
    T /= T.sum(2, keepdims=True)
    b = np.exp(-u*u/2)
    b = np.broadcast_to(b/b.sum(), (len(phi), len(s), K))
    w, L = np.full(b.shape[:2], 1/b[..., 0].size), 0
    for x in r:
        q = (b @ T)*np.exp(-0.5*(x/vol)**2)/vol/np.sqrt(2*np.pi)
        k = q.sum(2)
        b, t = q/k[..., None], (w*k).sum()
        w, L = w*k/t, L + np.log(t)
    return L
assert abs(record - again([0.99], 41) - 7.6) < 0.2, again([0.99], 41)
assert abs(record - again(phi, 81)) < 0.01, again(phi, 81)
```

=== read | bayes-time-decide | A belief is for acting on
skills: bayes.decisions
minutes: 10
level: applied

A fund promises its members to make good next quarter's inflation. Money that it lacks has to be borrowed, and that costs four times as much as money that lies idle. How much should it put aside?

Not its best guess. The best guess is too low half of the time, and those are the expensive times.

::: statement The number to act on
Let being short cost $a$ per unit and being over cost $b$ per unit. Let $y$ be the unknown need, with a density. The action $x$ with the smallest expected cost satisfies

$$ {#eq:quantile}
\P(y \le x \mid \text{data}) = \frac{a}{a + b} .
$$

For any other cost, take draws of $y$ from the posterior predictive distribution, average the cost of each action over them, and take the cheapest.
:::

::: proof Move the action by a penny
Raise $x$ a little. With probability $\P(y > x)$ you were short, and each penny saves $a$. With probability $\P(y \le x)$ you were not, and each penny costs $b$. At the best $x$ the two balance: $a\,\P(y > x) = b\,\P(y \le x)$. Since the two chances sum to one, the claim follows.
:::

With 4 to 1 the fund should act on the 80 % quantile. The baker of the [forecasting course](/lab/univariate-time-series-forecasting/#forecast-distributions-idea) lives by the same rule.

Granger wrote in 1969 that costs in economics and management are often lopsided, and that the forecast should then carry a bias on purpose [@granger1969]. Central banks lean too. Kilian and Manganelli test whether the Federal Reserve of the Greenspan years disliked misses on both sides alike, and reject it. It weighed the risks on either side [@kilian2008].

What would the fund have paid, quarter after quarter, from 1965 to 2009? Each row uses only what was known when the money was put aside. The moving level is averaged over its step and its noise.

| What it puts aside | Average cost |
|---|---|
| The 80 % quantile, if all quarters since 1959 count alike | 5.7 |
| The best guess of the moving level | 4.2 |
| The 80 % quantile of the moving level | 3.1 |
| The same, with a spread that follows the last surprises | 3.0 |

Letting the belief forget saves nearly half: 3.1 in place of 5.7. Leaning to the expensive side saves a quarter: 3.1 in place of 4.2. **A good forecast, handed to someone with other costs than yours, is a bad decision.**

## Act on all of the doubt

Twelve yearly floods have been measured on a river. A dyke should be topped no more than once in 100 years. Take the average and the spread of the twelve, assume a bell, and build to its 99 % point. Over many such rivers these dykes are topped once in 42 years. Plan for once in 1,000 years, and it happens once in 157.

The bell was right. The two numbers in it were not, because twelve floods do not pin them down. So average over what they might be. Let the prior be flat in the average and in the logarithm of the spread.

The bell then turns into Student's t with 11 degrees of freedom. The dyke stands a fifth higher above the average flood. And over many rivers it is topped once in 100 years, as planned.

::: pitfall The doubt grows with the distance
In the middle of the bell, twelve floods are plenty: forget the doubt, and the 80 % quantile is topped in 22 % of years. At the 99 % point it is topped more than twice as often as planned, at the 99.9 % point more than six times. Those who plan for the rarest events can least afford a best estimate.
:::

::: practice Before you hand over a forecast
- Ask what being short costs, and what being over costs. Their ratio names the quantile.
- If you cannot ask, hand over draws. Whoever decides can then try costs of their own.
- For a far quantile, average over the parameters before you read it off.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm, t as student
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
y = 400*np.diff(np.log(d["cpi"].to_numpy()))
N, z = len(y), norm.ppf(0.8)
# many steps and noises side by side, weighted by the past alone
E, H = [g.ravel() for g in np.meshgrid(np.linspace(0.8, 3.4, 27),
                                       np.linspace(0, 2, 41))]
m, P, L = np.full(len(E), 2.0), np.full(len(E), 4.0), 0*E
guess, sd = [], []
for x in y:
    P = P + H**2
    F = P + E**2
    w = np.exp(L - L.max())
    w /= w.sum()
    c = (w*m).sum()
    guess.append(c)
    sd.append(np.sqrt((w*(F + (m - c)**2)).sum()))
    L = L - 0.5*(np.log(F) + (x - m)**2/F)
    m, P = m + P/F*(x - m), P - P*P/F
guess, sd = np.array(guess), np.array(sd)
s2, follow = 1, []
for a in (y - guess)/sd:
    follow.append(np.sqrt(s2))
    s2 = 0.9*s2 + 0.1*a*a
mean = np.r_[2, np.cumsum(y)[:-1]/np.arange(1, N)]
wide = np.array([y[:i].std(ddof=1) if i > 4 else 2 for i in range(N)])
def cost(put):
    u = (y - put)[when >= 1965]
    return np.where(u > 0, 4*u, -u).mean()
got = [cost(mean + z*wide), cost(guess), cost(guess + z*sd),
       cost(guess + z*sd*np.array(follow))]
assert np.allclose(got, [5.74, 4.25, 3.07, 2.96], atol=0.012), got
often = lambda plan: student.sf(norm.ppf(plan)/np.sqrt(13/12), 11)
assert round(1/often(0.99)) == 42 and round(1/often(0.999)) == 157
assert round(100*often(0.8)) == 22
high = student.ppf(0.99, 11)*np.sqrt(13/12)/norm.ppf(0.99)
assert round(high - 1, 1) == 0.2
# rivers of every size: the t dyke is topped once in 100 years
rng = np.random.default_rng(1)
seen = 3*rng.normal(size=(400000, 12)) + 7
top = seen.mean(1) + student.ppf(0.99, 11)*np.sqrt(13/12)*seen.std(1, ddof=1)
assert abs(norm.sf((top - 7)/3).mean() - 0.01) < 0.0002
```

=== codechallenge | bayes-time-dyke | How high is the dyke?
skills: bayes.decisions
minutes: 13
level: advanced

Twelve yearly floods, in metres. Each metre of dyke costs 0.2 million a year. A flood above the dyke does damage of 100 million, however far it rises above. So the cost is not a straight line, and the rule of the last lesson does not apply.

Write `average_cost(height, floods)`, the cost of one height averaged over drawn floods. Then find the cheapest of the given heights twice. The first time the floods come from the best-fitting bell. The second time they carry the doubt about its two numbers.

```python starter
import numpy as np

seen = np.array([2.1, 1.7, 2.6, 2.0, 2.9, 1.9,
                 2.4, 2.2, 3.1, 1.8, 2.3, 2.5])
n, mean, spread = len(seen), seen.mean(), seen.std(ddof=1)
rng = np.random.default_rng(2)
draws = 200000

# floods from the best-fitting bell
bell = mean + spread*rng.normal(size=draws)
# floods with the doubt: draw a variance, then a mean, then a flood
var = (n - 1)*spread**2/rng.chisquare(n - 1, draws)
centre = mean + np.sqrt(var/n)*rng.normal(size=draws)
doubt = centre + np.sqrt(var)*rng.normal(size=draws)

heights = np.arange(2.5, 7.01, 0.05)

def average_cost(height, floods):
    return ...

def cheapest(floods):
    return ...

low, high = cheapest(bell), cheapest(doubt)
```

```python tests
few = np.array([1.0, 2.0, 4.0, 5.0])
got = average_cost(2.5, few)
assert np.isfinite(got), "return one number, the average over the floods"
assert not np.isclose(got, 200.5), "average over the floods, not the sum"
assert np.isclose(got, 0.5 + 50), "0.2 a metre, and 100 when it is topped"
assert low in heights, "return the height, not its cost"
assert abs(low - 3.8) < 0.11, f"the bell gives 3.8 metres, not {low:.2f}"
assert abs(high - 4.3) < 0.16, f"the doubt gives 4.3, not {high:.2f}"
print("height, topped once in, cost in millions")
for name, h in (("bell alone", low), ("with the doubt", high)):
    years = 1/np.mean(doubt > h)
    print(f"{name:14s} {h:.2f} m {years:5.0f} years"
          f" {average_cost(h, doubt):5.2f}")
```

```python solution
import numpy as np

seen = np.array([2.1, 1.7, 2.6, 2.0, 2.9, 1.9,
                 2.4, 2.2, 3.1, 1.8, 2.3, 2.5])
n, mean, spread = len(seen), seen.mean(), seen.std(ddof=1)
rng = np.random.default_rng(2)
draws = 200000

bell = mean + spread*rng.normal(size=draws)
var = (n - 1)*spread**2/rng.chisquare(n - 1, draws)
centre = mean + np.sqrt(var/n)*rng.normal(size=draws)
doubt = centre + np.sqrt(var)*rng.normal(size=draws)

heights = np.arange(2.5, 7.01, 0.05)

def average_cost(height, floods):
    return 0.2*height + 100*np.mean(floods > height)

def cheapest(floods):
    costs = [average_cost(h, floods) for h in heights]
    return heights[np.argmin(costs)]

low, high = cheapest(bell), cheapest(doubt)
```

hint: `np.mean(floods > height)` is the share of drawn floods that top the dyke.
hint: The cost is `0.2*height + 100*` that share.
hint: Put the costs of all heights in a list and return `heights[np.argmin(costs)]`.
success: Half a metre more, and it was not a flood that asked for it. It was the doubt about two numbers.

```python check
c = [average_cost(h, doubt) for h in (low, high)]
assert 0.12 < c[0]/c[1] - 1 < 0.25, c
```

=== read | bayes-time-rewrite | Let the model rewrite history
skills: bayes.decisions
minutes: 12
level: advanced

The moving level has served the fund. Is it also true? Ask it to write fifty years of inflation of its own, thousands of times. If none of its histories looks like the real one, it has left something out.

It takes three steps.

1. Draw the unknown numbers from the posterior, here a step and a noise.
2. Let the model write a whole history with them.
3. Measure one thing in the rewritten history and in the real one, and compare.

The art is in the last step. Measure something that you did not fit. Two things come to mind here. One is the largest surprise: how far a quarter lay from its forecast, in standard errors. The other is how much wilder the wildest five years were than the calmest.

::: example Four thousand histories of inflation
| | The real history | Rewritten: the middle one | Rewritten: 99 % lie below |
|---|---|---|---|
| Largest surprise, in standard errors | 4.7 | 2.9 | 4.1 |
| Squared surprises, wildest five years against calmest | 60 | 4 | 8 |

How far the real quarter lay from its forecast depends on the draw as well: 4.7 is the middle. In the first row about one rewritten history in 900 reaches the real one. In the second not one of the 4,000 comes near.
:::

This is a **posterior predictive check**, and the model fails it. A noise that never changes cannot make both the calm 1990s and the end of 2008. Box saw every model as two halves. The posterior estimates, and the prediction criticises [@box1980].

How far can you trust such an alarm?

::: statement What the share is worth
Let $T(y, \theta)$ be the thing you measure in a history $y$. It may depend on the unknowns $\theta$, as a surprise does. Let $y'$ be a rewritten history, and

$$ {#eq:share}
p = \P\bigl(T(y', \theta) \ge T(y, \theta) \mid y\bigr) .
$$

Suppose that nature draws $\theta$ from your prior and then $y$ from your model. If $T$ has no ties, then for every $\alpha$

$$ {#eq:twice}
\E\,p = \tfrac12, \qquad \P(p \le \alpha) \le 2\alpha .
$$
:::

So an alarm deserves a hearing. If your story were true, a share below 1 % would turn up in at most 2 % of all worlds. Meng found this bound in 1994 [@meng1994]. Silence deserves less. The model has already seen the history that it is asked about, and so its answer leans towards one half.

::: proof A lucky number, averaged
Fix $\theta$. Let $u$ be the chance that a history rewritten with this $\theta$ reaches the real value $T(y, \theta)$. The real history was written by the same law. So its rank is pure luck, and $u$ is uniform between 0 and 1. That holds at every $\theta$.

Once $y$ is seen, $p$ is the average of $u$ over the posterior: $p = \E(u \mid y)$. Hence $\E\,p = \E\,u = \tfrac12$.

Now let $a$ be the chance of the event $p \le \alpha$. Over this event $p$ and $u$ have the same total, and for $p$ it is at most $\alpha a$. The least that a uniform number can add up to over an event of chance $a$ is $\int_0^a t\,dt = a^2/2$, when the event collects its lowest values. So $a^2/2 \le \alpha a$, which says $a \le 2\alpha$.
:::

::: pitfall A check that cannot fail
Fit a normal model with a flat prior to 500 wages. Draw new samples of 500 from the posterior and compare their averages with the real one. Half will be above it, whatever the wages look like, because the model was centred there. Check what you did not fit: the largest value, the share of zeros, the calmest year.
:::

## Does it matter?

Look back at the fund's costs. A spread that moves is the repair this check asks for, and it saved 0.1 of 3.1. **A model can fail a check loudly and still serve the decision at hand.**

A more careful fund would feel it. Let being short cost 99 times as much, and act on the 99 % quantile. The money then runs out in 5 of the 179 quarters, where 2 were planned. The check tells you where a model is wrong. The cost tells you whether that matters.

::: practice What the whole course asks of you
- Say what you believed, in units that others can argue with, and show the answer under a second prior.
- Count what it is worth: the prior in observations, the chain in independent draws, the moving belief in quarters.
- Where a crowd can speak for you, let it.
- Let the model rewrite the past before you let it write the future.
- Give the draws to the person who decides, and ask for the costs. Do not give a single number.
:::

That is the bargain. You must say what you thought before, and you must do the sums. In return you may say what you think now, about one country, one school, one day, and somebody can act on it.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
y = 400*np.diff(np.log(d["cpi"].to_numpy()))
N = len(y)
E, H = [g.ravel() for g in np.meshgrid(np.linspace(0.8, 3.4, 27),
                                       np.linspace(0, 2, 41))]
m, P, L = np.full(len(E), 2.0), np.full(len(E), 4.0), 0*E
upper, real = [], []
for x in y:
    P = P + H**2
    F = P + E**2
    w = np.exp(L - L.max())
    w /= w.sum()
    c = w @ m
    upper.append(c + norm.ppf(0.99)*np.sqrt(w @ (F + (m - c)**2)))
    real.append((x - m)/np.sqrt(F))
    L = L - 0.5*(np.log(F) + (x - m)**2/F)
    m, P = m + P/F*(x - m), P - P*P/F
short = (y > np.array(upper))[when >= 1965]
assert (short.sum(), len(short), round(0.01*len(short))) == (5, 179, 2)
w = np.exp(L - L.max())
w /= w.sum()
real = np.array(real).T
def middle(x):
    o = np.argsort(x)
    return x[o][np.searchsorted(w[o].cumsum(), 0.5)]
# in a rewritten history the surprises are independent bells: exact
top = abs(real).max(1)
assert round(middle(top), 1) == 4.7
above = lambda q: norm.isf((1 - q**(1/N))/2)
assert (round(above(0.5), 1), round(above(0.99), 1)) == (2.9, 4.1)
assert 850 < 1/(w @ (1 - (1 - 2*norm.sf(top))**N)) < 950
def ratio(v):
    c = np.cumsum(v**2, -1)
    five = c[..., 23:] - c[..., 3:-20]
    return five.max(-1)/five.min(-1)
rng = np.random.default_rng(1)
fake = ratio(rng.normal(size=(4000, N)))
assert abs(middle(ratio(real))/60 - 1) < 0.02
assert np.allclose(np.quantile(fake, [0.5, 0.99]), [3.8, 8], rtol=0.06)
assert fake.max() < 30
# the statement: a centre from its prior, ten values, and two measures
c = rng.normal(size=(5000, 1))
z = c + rng.normal(size=(5000, 10))
draw = z.mean(1)[:, None]*10/11 + rng.normal(size=(5000, 200))/11**0.5
largest = (1 - norm.cdf(z.max(1)[:, None] - draw)**10).mean(1)
average = norm.sf(10**0.5*(z.mean(1)[:, None] - draw)).mean(1)
for p in (largest, average):
    assert abs(p.mean() - 0.5) < 0.015
    assert all((p <= a).mean() <= 2*a for a in (0.01, 0.05, 0.2))
assert (average < 0.05).mean() == 0 and average.std() < 0.15
```

=== numeric | bayes-time-half | A step half as large as the noise
skills: bayes.moving-parameters
minutes: 4
level: advanced

A shop follows the level of its weekly sales. From week to week the level takes a random step, and its spread is half the spread of the noise in a single week. In the long run, what weight does a new week receive? Give it to two decimals.

answer: 0.39
tol: 0.006
hint: The variances have the ratio 0.25. Solve K²/(1 − K) = 0.25.
explain: K² + 0.25K − 0.25 = 0 gives K = (−0.25 + √1.0625)/2 = 0.39. The belief is worth 2.6 weeks, however many years the shop has kept its books.

```python check
answer = (-0.25 + 1.0625**0.5)/2
assert round(1/answer, 1) == 2.6
```

=== quiz | bayes-time-average | The check that everybody passes
skills: bayes.decisions
minutes: 4
level: applied

A colleague fits a normal model with a flat prior to 500 incomes. "I drew 1,000 new samples from the posterior. In 51 % of them the average income is above the real one, and in 49 % the spread of incomes is. The model fits well." What do you say?

- [ ] "Good. Anything between 5 % and 95 % is fine." :: The model was fitted to this average and to this spread. So the check gives about 50 % for any data.
- [ ] "Draw more samples: 1,000 are too few for a check." :: With a million the answer would still be 50 %.
- [x] "Look at something that you did not fit, such as the largest income." :: A normal model for incomes will fail there at once.
- [ ] "Then use the model for everything else as well." :: It passed the two tests that it could not fail.
hint: What would the check have said about any other list of 500 numbers?
explain: A normal model has two numbers, and both were fitted here. The check has teeth only for features that were left out of the fit, and best for those that the decision depends on.

```python check
import numpy as np
rng = np.random.default_rng(1)
# any list of 500 numbers: here incomes with a long right tail
x = np.exp(10 + 0.8*rng.normal(size=500))
size, m, s = 200000, x.mean(), x.std(ddof=1)
var = 499*s**2/rng.chisquare(499, size)
new = m + np.sqrt(var/500)*(rng.normal(size=size) + rng.normal(size=size))
spread = np.sqrt(var*rng.chisquare(499, size)/499)
assert abs((new > m).mean() - 0.5) < 0.005
assert abs((spread > s).mean() - 0.5) < 0.005
z = m + np.sqrt(var[:4000, None])*rng.normal(size=(4000, 500))
assert (z.max(1) >= x.max()).mean() < 0.01
```

=== multi | bayes-time-forget | Beliefs that forget
skills: bayes.moving-parameters
minutes: 4
level: advanced

Which of these statements about parameters that move are true? Choose every one.

- [x] Thirty more years of old data may change today's belief hardly at all. :: They have been forgotten down to a trace.
- [ ] With enough data the error of today's belief goes to zero. :: That holds if the truth stands still. Here it settles at Kσ² and stays there.
- [x] The speed of forgetting can be learned from the errors of past forecasts. :: That is what the likelihood of the filter adds up.
- [x] When the likeliest step is zero, the level may still have moved. :: This estimate lands on zero too often.
- [ ] Coefficients that move always forecast better than fixed ones. :: They follow noise as well. If little moves, the fixed ones win.
hint: Think of the belief as worth 1/K observations.
explain: Forgetting is a choice between two errors: following noise, and missing a change. The data can tell you which has been larger so far.

=== case | bayes-time-deflation | Is this deflation?
skills: bayes.decisions
minutes: 10
level: advanced

It is January 2009. In the third quarter of 2008 prices fell at a yearly rate of 3.2 %. In the fourth they fell at 8.8 %, the largest fall in the file. The staff has two models of a moving level, each averaged over its step and its noise. The first uses all years since 1959, the second only the years since 1984.

| | Weight of a new quarter | Belief for the next quarter |
|---|---|---|
| Model 1 | 0.42 | −2.6 |
| Model 2 | 0.13 | +1.5 |

step: Which model do you want to know more about first?
- [ ] Model 1, as it uses more data. :: Its data say how fast to forget in the 1970s.
- [ ] Model 2, because it says what one would like to hear. :: That would be a prior with a purpose. Ask for its record.
- [ ] The average of the two, since nobody can choose. :: Their records can. After 50 to 1, the average is nearly model 2.
- [x] Neither, before you have seen how well each forecast the last twenty years. :: From 1990 to the middle of 2008, model 2 leads by 4 points of the log record, which is about 50 to 1.
explain: The two differ in one thing: how much of a surprise is news about the future. Their past forecasts are evidence on exactly that.

step: For model 2, the fall of 8.8 % lies six standard errors below its forecast. What does that tell you?
- [x] That the noise of this quarter was not the usual noise. :: So it says less about the level than usual. A spread that can jump gives such a quarter a smaller weight.
- [ ] That prices will go on falling for some time. :: It tells you about the model first.
- [ ] That the fourth quarter should be deleted as an error. :: It happened. What it says about the level is the question.
- [ ] That the weight should be raised to follow the news faster. :: That would be right if the level had jumped. Since 1984 there were several wild quarters and hardly a sign of a jump.
explain: Oil had lost most of its price within half a year. A model with a hidden volatility calls this a wild quarter and moves the level a little. A model with fixed noise has no other word for it than a new level.

step: The fund of the lesson pays 4 for each point it is short and 1 for each point over. Its belief for the next quarter is 1.45, with a standard error of 2.57. What does it put aside?
- [ ] 1.45 points, its best guess. :: It would be short half of the time, at four times the price.
- [x] 3.6 points, the 80 % quantile. :: 1.45 + 0.84 × 2.57.
- [ ] Nothing, since prices are falling. :: The belief gives falling prices a chance of 29 %. That leaves 71 % on the other side.
- [ ] 5.7 points, to be safe in 95 % of quarters. :: That would be right if being short cost 19 times as much as being over.
explain: Prices then rose by 0.9, 3.4 and 3.6 %. Money put aside by this rule was enough in all three quarters. Model 1 would have put nothing aside for the first of them.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
y = 400*np.diff(np.log(d["cpi"].to_numpy()))
assert y[-5:].round(1).tolist() == [-3.2, -8.8, 0.9, 3.4, 3.6]
assert y.argmin() == len(y) - 4
def run(y, noise, step, m0):
    E, H = [g.ravel() for g in np.meshgrid(noise, step)]
    m, P, L, out = np.full(len(E), m0), np.full(len(E), 4.0), 0*E, []
    for x in y:
        P = P + H**2
        F = P + E**2
        w = np.exp(L - L.max())
        w /= w.sum()
        c = (w*m).sum()
        like = np.exp(-0.5*(x - m)**2/F)/np.sqrt(2*np.pi*F)
        out.append((c, np.sqrt((w*(F + (m - c)**2)).sum()),
                    (w*P/F).sum(), np.log((w*like).sum())))
        L = L + np.log(like)
        m, P = m + P/F*(x - m), P - P*P/F
    return np.array(out)
sizes = np.linspace(0.8, 3.4, 27), np.linspace(0, 2, 41)
k = when >= 1984
one, two = run(y, *sizes, 2.0), run(y[k], *sizes, 4.0)
assert np.allclose(one[-3, :3], [-2.6, 2.5, 0.42], atol=0.05), one[-3]
assert np.allclose(two[-3, :3], [1.45, 2.57, 0.13], atol=0.005), two[-3]
t = when[k]
span = (t >= 1990) & (t < 2008.5)
lead = two[span, 3].sum() - one[k][span, 3].sum()
assert abs(lead - 3.9) < 0.1 and abs(np.exp(lead) - 50) < 4, lead
assert round((y[-4] - two[-4, 0])/two[-4, 1]) == -6
z = norm.ppf(0.8)
assert round(1.45 + z*2.57, 1) == 3.6
assert round(norm.cdf(-1.45/2.57), 2) == 0.29
assert round(1.45 + norm.ppf(0.95)*2.57, 1) == 5.7
assert (two[-3:, 0] + z*two[-3:, 1] > y[-3:]).all()
assert one[-3, 0] + z*one[-3, 1] < 0 < y[-3]
```
