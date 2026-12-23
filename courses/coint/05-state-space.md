---
course: coint
module: state-space
title: 5 · State space and the Kalman filter
summary: A level you cannot see, readings that miss it, and the share of every surprise that deserves belief.
---

=== read | coint-state-space-guide | How much of a surprise should you believe?
skills: coint.kalman-filter, coint.nowcasting
minutes: 11
level: advanced
figure: coint/found

In 1899 the Nile carried 774 at Aswan, in units of a hundred million cubic metres. In the 28 years before, it had averaged 1,098 and never fallen below 799. What do you expect for 1900?

One adviser says that a dry year is a dry year: expect the average of all years so far. Another says that the river has changed: expect 774. Follow the first rule through a hundred years and you miss by 172 in a typical year. Follow the second and you miss by 167. A rule between the two misses by 144. It believes 27 % of every surprise.

| Year | Expected | Came | Surprise | Level after |
|---|---|---|---|---|
| 1898 | 1,145 | 1,100 | −45 | 1,133 |
| 1899 | 1,133 | 774 | −359 | 1,037 |
| 1900 | 1,037 | 840 | −197 | 985 |
| 1901 | 985 | 874 | −111 | 955 |
| 1902 | 955 | 694 | −261 | 885 |

## A level nobody can see

Say that the river has a level, and that a year's flow is the level plus the weather. Weather passes. A change of the level stays. You are only ever shown the sum. That is a **state-space model**: a hidden state that moves, and a reading that shows it through noise.

Two numbers describe it. $R$ is the variance of what passes. $Q$ is the variance of what the level gains or loses in a year.

::: statement The Kalman filter, for a level
Let $y_t = \mu_t + \varepsilon_t$ with $\varepsilon_t \sim \N(0, R)$, and $\mu_{t+1} = \mu_t + \eta_t$ with $\eta_t \sim \N(0, Q)$, all independent. Before year $t$ you believe that $\mu_t \sim \N(a_t, P_t)$. Then the reading $y_t$ makes it $\N\big(a_t + K_t v_t,\ (1-K_t)P_t\big)$, where

$$ {#eq:gain}
v_t = y_t - a_t, \qquad K_t = \frac{P_t}{P_t + R}.
$$

Before the next year,

$$ {#eq:next}
a_{t+1} = a_t + K_t v_t, \qquad P_{t+1} = (1-K_t)P_t + Q.
$$

In a year without a reading, put $K_t = 0$. As the years pass, $K_t$ settles at the $K$ that solves

$$ {#eq:steady}
\frac{K^2}{1-K} = \frac{Q}{R}.
$$
:::

The number $v_t$ is the surprise, or innovation, and $K_t$ is called the **gain**. Since the level moves without a plan, the forecast for every later year moves by $K_t v_t$ as well. So **the gain is the share of a surprise that you believe will stay**. Move it in the picture, which shows an invented walk: far from its best share of 28 %, on either side, the miss grows.

::: proof Two noisy readings of one number
**One year.** You hold two readings of $\mu_t$. The old belief $a_t$ misses it by an error of variance $P_t$. The flow $y_t$ misses it by an error of variance $R$. The two errors are independent. Mix them with a share $k$ for the flow. The mixture $(1-k)a_t + k\,y_t$ misses by an error of variance

$$
(1-k)^2 P_t + k^2 R .
$$

Its slope in $k$ is $-2(1-k)P_t + 2kR$, which is zero at $k = P_t/(P_t+R) = K_t$. There the variance is $P_t R/(P_t+R) = (1-K_t)P_t$. Without normal errors this is still the best linear rule.

With normal errors it is the whole law. Multiply the bell curve of the belief by the chance of the reading. The exponent holds $(\mu-a_t)^2/P_t + (y_t-\mu)^2/R$. Collect the terms in $\mu$: the precision is $1/P_t + 1/R$, and the centre is the average weighted by precision. Both agree with [eq:gain].

**The night between.** The level moves by $\eta_t$, which has mean zero and is independent of everything so far. The centre stays, and $Q$ is added to the variance.

**The long run.** The step from $P_t$ to $P_{t+1} = P_tR/(P_t+R) + Q$ rises and flattens out, so it crosses the diagonal once. $P_t$ walks to that point from any start. There $KP = Q$, and [eq:gain] gives $P = KR/(1-K)$. Together they are [eq:steady].
:::

For the Nile the whole century chooses $R = 15{,}099$ and $Q = 1{,}469$, as the code below shows. Nobody had these numbers in 1899, but the next lesson shows how little hangs on the exact share. A tenth of the noise is enough to earn a gain of 0.27. Old years fade fast: a flow loses half of its weight in 2.2 years.

Muth showed in 1960 that this is the very case in which an exponentially weighted average is the best forecast [@muth1960]. Written for changes it is $\Delta y_{t+1} = v_{t+1} - (1-K)v_t$, the model of [exponential smoothing](/lab/univariate-time-series-forecasting/#forecast-arima-guide). Kalman's paper of the same year solved the problem for any number of hidden states [@kalman1960]. One year of it is Bayes' rule for two normal laws, the [compromise](/lab/bayesian-econometrics/#bayes-belief-compromise) with which another course begins.

::: aside The same lines for anything hidden
Let the state $s_t$ be a vector, $y_t = Z s_t + \varepsilon_t$ with $\Var(\varepsilon_t) = H$, and $s_{t+1} = T s_t + \eta_t$ with $\Var(\eta_t) = Q$. Then

$$
\begin{aligned}
v_t &= y_t - Z a_t, & F_t &= Z P_t Z' + H,\\
K_t &= P_t Z' F_t^{-1}, & a_{t+1} &= T(a_t + K_t v_t),\\
P_{t+1} &= T(P_t - K_t F_t K_t')T' + Q. &&
\end{aligned}
$$

The reason is the same. The best linear guess of $s_t$ moves by $\Cov(s_t, y_t)\Var(y_t)^{-1}$ times the surprise, and here the covariance is $P_t Z'$. A missing reading takes its row out of $Z$. Trends with cycles, coefficients that drift, one factor behind fifty series: each is a choice of $Z$ and $T$ [@durbin2012].
:::

::: pitfall It never notices that it is wrong
Look for the data in the formulas for $K_t$ and $P_t$. They are not there. The filter decides how sure it is before it has seen a single flow.

Tell it that the Nile's level hardly moves, with a gain of 0.05. It claims to know the level to within ±27. Yet its squared surprises are 1.5 times as large as it expects. And they come in runs: from one year to the next their correlation is 0.31. The filter goes on, as calm as before. Only you can see it.

There are filters that do listen. In one of 2014, by Harvey and Luati, the noise has heavy tails, and the larger a surprise is, the smaller the share believed [@harvey2014]. One wild year then moves the level little. The price is that a true fall is believed later.
:::

::: practice Read the surprises, not the line
- Divide each surprise by $\sqrt{P_t+R}$. The results should have variance one and no memory. Runs of one sign mean that you believe too little.
- Report the gain, or $Q/R$, the signal-to-noise ratio. It is the assumption that does the work.
- Say whether a line in a figure is *filtered*, from the past alone, or *smoothed*, with hindsight.
:::

```python check
import numpy as np
import statsmodels.api as sm
y = sm.datasets.nile.load_pandas().data["volume"].to_numpy(float)
year = np.arange(1871, 1971)
def run(K, R=15099.0, Q=None):
    Q = R*K*K/(1 - K) if Q is None else Q
    a, P, out = y[0], R, []
    for x in y[1:]:
        P = P + Q
        k, v = P/(P + R), x - a
        out.append((a, v, k, (1 - k)*P, a + k*v, P + R))
        a, P = a + k*v, (1 - k)*P
    return np.array(out)
assert round(y[:28].mean()) == 1098 and y[:28].min() == 799
m = run(None, Q=1469.0)
told = {1898: (1145, -45, 1133), 1899: (1133, -359, 1037),
        1900: (1037, -197, 985), 1901: (985, -111, 955),
        1902: (955, -261, 885)}
for t, row in told.items():
    assert tuple(np.round(m[t - 1872][[0, 1, 4]])) == row, (t, m[t - 1872])
miss = lambda e: round(np.sqrt(np.mean(np.square(e))))
mean = np.array([y[:t].mean() for t in range(1, 100)])
assert (miss(y[1:] - mean), miss(np.diff(y)), miss(m[:, 1])) == (172, 167, 144)
K = m[-1, 2]
assert round(K, 3) == 0.267 and np.isclose(K*K/(1 - K), 1469/15099)
assert round(np.log(0.5)/np.log(1 - K), 1) == 2.2
low = run(0.05)
s = low[:, 1]/np.sqrt(low[:, 5])
assert round(np.sqrt(low[-1, 3])) == 27 and round(np.mean(s**2), 1) == 1.5
assert round(np.corrcoef(low[1:, 1], low[:-1, 1])[0, 1], 2) == 0.31
```

=== interactive | coint-state-space-lab | Believe more, or less
skills: coint.kalman-filter
minutes: 6
level: advanced
param: believe | Share of a surprise you believe | 0.01 to 0.95 by 0.01 | 0.27
param: missing | Years without a reading, from 1891 | 0 to 40 by 1 | 0

The Nile, a hundred years of it. The line is the level as the filter sees it at the time. The shaded band is two standard errors on each side.

Two guesses first: how much worse than the best share are 10 % and 60 %, and what will the band do in the years without a reading?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

nile = sm.datasets.nile.load_pandas().data
flow = nile["volume"].to_numpy(float)
year = np.arange(1871, 1971)
believe, missing = {{believe}}, int({{missing}})

# the weather, which passes, and the level's own steps, which stay
R = 15099.0
Q = R*believe**2/(1 - believe)
# the years in which the gauge is broken
seen = flow.copy()
seen[20:20 + missing] = np.nan

a, P = seen[0], R
level, width, surprise = [a], [np.sqrt(P)], []
for y in seen[1:]:
    P = P + Q
    if not np.isnan(y):
        K = P/(P + R)
        surprise.append(y - a)
        a, P = a + K*(y - a), (1 - K)*P
    level.append(a)
    width.append(np.sqrt(P))
level, width, v = map(np.array, (level, width, surprise))

plt.figure(figsize=(6, 3.7))
plt.fill_between(year, level - 2*width, level + 2*width,
                 color="C1", alpha=0.18, lw=0)
plt.plot(year, seen, "o", color="C0", ms=3)
plt.plot(year, level, color="C1")
plt.ylabel("flow at Aswan, 100 million m³")
plt.ylim(400, 1420)
print(f"typical miss, one year ahead: {np.sqrt(np.mean(v**2)):.0f}")
print(f"a surprise and the next: correlation "
      f"{np.corrcoef(v[1:], v[:-1])[0, 1]:+.2f}")
print(f"the level in 1970: {level[-1]:.0f}, give or take {width[-1]:.0f}")
```

The miss is flat around the best share. It is 144 at 27 %, 147 at 10 % and 149 at 60 %. Anything from 15 % to 40 % loses less than one per cent, so nobody needs the third digit. The extremes cost more, and they leave a trace. Believe too little and surprises come in runs. Believe too much and they alternate.

Now break the gauge for forty years. The line goes straight on, because the best guess of a level that moves without a plan is the last one. The band opens, because the variance grows by $Q$ a year. When readings return, the filter leans on them heavily, and within five years it has forgotten the gap.

```python check
def miss(k):
    a, P, v = flow[0], 1.0, []
    for y in flow[1:]:
        P = P + k*k/(1 - k)
        v.append(y - a)
        a, P = a + P/(P + 1)*(y - a), P/(P + 1)
    return np.sqrt(np.mean(np.square(v)))
assert [round(miss(k)) for k in (0.27, 0.10, 0.60)] == [144, 147, 149]
assert max(miss(0.15), miss(0.40)) < 1.01*miss(0.27)
```

=== code | coint-state-space-worked | Let the surprises choose
skills: coint.kalman-filter
minutes: 13
level: advanced

Where did 27 % come from? From the surprises. Each has a normal law, $\N(0, F_t)$ with $F_t = P_t + R$, whatever came before it. So the likelihood of the whole record is a sum over surprises:

$$
\ell = -\tfrac{1}{2}\sum_t \Big[\log(2\pi F_t) + \frac{v_t^2}{F_t}\Big].
$$

The code finds the share that makes this sum largest. Then it walks back through the record and lets every year learn from the years that followed. Before you run it: will the level with hindsight fall before 1899, in 1899, or after?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.optimize import minimize_scalar

nile = sm.datasets.nile.load_pandas().data
y = nile["volume"].to_numpy(float)
year, n = np.arange(1871, 1971), len(y)

def kalman(q, R=1.0):
    # forwards: q is Q/R; before, after: (centre, variance)
    before, after, v, F = [], [(y[0], R)], [], []
    for obs in y[1:]:
        a, P = after[-1][0], after[-1][1] + q*R
        K = P/(P + R)
        before.append((a, P))
        v.append(obs - a)
        F.append(P + R)
        after.append((a + K*v[-1], (1 - K)*P))
    return map(np.array, (before, after, v, F))

def height(q):
    # for a given q the best R is the mean squared scaled surprise
    _, _, v, F = kalman(q)
    R = np.mean(v**2/F)
    return -0.5*np.sum(np.log(2*np.pi*R*F) + v**2/(R*F)), R

def below(K):
    return -height(K*K/(1 - K))[0]

K = minimize_scalar(below, bounds=(0.01, 0.9), method="bounded").x
q = K*K/(1 - K)
top, R = height(q)
shares = np.arange(0.050, 0.700, 0.002)
near = [k for k in shares if -below(k) > top - 1.92]
print(f"believe {K:.3f} of a surprise")
print(f"  95 %: {near[0]:.2f} to {near[-1]:.2f}")
print(f"what passes, R  {R:7,.0f}")
print(f"what stays, Q   {q*R:7,.0f}")
print(f"log-likelihood  {top:7.1f}")

ready = sm.tsa.UnobservedComponents(y, "llevel").fit(disp=False)
print("statsmodels says", ready.params.round(-1), f"{ready.llf:.1f}")

before, after, v, F = kalman(q, R)
hindsight = after.copy()
for t in range(n - 2, -1, -1):
    # what year t still learns from the year after it
    C = after[t, 1]/before[t, 1]
    hindsight[t, 0] += C*(hindsight[t + 1, 0] - before[t, 0])
    hindsight[t, 1] += C*C*(hindsight[t + 1, 1] - before[t, 1])
print("\n      at the time  with hindsight")
for t in (1890, 1897, 1899, 1905):
    i = t - 1871
    print(f"{t} {after[i, 0]:12.0f} {hindsight[i, 0]:15.0f}")

plt.figure(figsize=(6, 3.7))
plt.plot(year, y, "o", color="C0", ms=3)
plt.plot(year, after[:, 0], color="C1", label="at the time")
plt.plot(year, hindsight[:, 0], color="C2", label="with hindsight")
plt.ylabel("flow at Aswan, 100 million m³")
plt.legend()
```

The range for the share is wide, 11 % to 52 %. It is honest, though: in simulated rivers of a hundred years, such a range holds the truth in 94 %. A hundred readings know roughly, and not exactly, how much of a surprise stays.

The walk backwards is the **Kalman smoother**, in the form that Rauch, Tung and Striebel gave it in 1965 [@rauch1965]. It needs no data, only what the filter wrote down on its way.

::: statement What a year learns from the future
Let the filter leave $\mu_t \sim \N(m_t, V_t)$ after year $t$, and let $a_{t+1} = m_t$ and $P_{t+1} = V_t + Q$ be its belief before the next. If the whole record gives $\mu_{t+1}$ the mean $\hat\mu_{t+1}$, then it gives $\mu_t$ the mean

$$
\hat\mu_t = m_t + C_t\,(\hat\mu_{t+1} - a_{t+1}), \qquad C_t = \frac{V_t}{V_t + Q}.
$$
:::

::: proof Two levels, one step apart
Given the years up to $t$, the pair $(\mu_t, \mu_{t+1})$ is normal, because $\mu_{t+1} = \mu_t + \eta_t$. Their covariance is $V_t$ and the variance of $\mu_{t+1}$ is $V_t + Q$. Suppose someone told you $\mu_{t+1}$. Then your best guess of $\mu_t$ would be $m_t + C_t(\mu_{t+1} - a_{t+1})$, the usual regression line.

Later flows would add nothing to that, because they depend on $\mu_t$ only through $\mu_{t+1}$. Nobody tells you $\mu_{t+1}$, but the whole record gives its mean. Average the line over what the record says, and $\mu_{t+1}$ becomes $\hat\mu_{t+1}$.
:::

Hindsight puts the level at 1,038 in 1897, two years *before* the fall. The model has no word for a sudden drop. It knows only small steps, so it spreads one large step over a decade. Whether the Nile wandered or broke is a question for [the next module](/lab/cointegration-vecm-state-space/#coint-trends-break).

```python check
assert round(K, 3) == 0.267 and round(top, 1) == -632.5
assert (round(near[0], 2), round(near[-1], 2)) == (0.11, 0.52)
assert abs(ready.llf - top) < 0.05
rng = np.random.default_rng(24)
level = np.sqrt(q)*rng.normal(size=(100, 2000)).cumsum(0)
river = level + rng.normal(size=(100, 2000))
def heights(K):
    a, P, s, logs = river[0], 1.0, 0.0, 0.0
    for x in river[1:]:
        P = P + K*K/(1 - K)
        s, logs = s + (x - a)**2/(P + 1), logs + np.log(P + 1)
        a, P = a + P/(P + 1)*(x - a), P/(P + 1)
    return -0.5*(99*np.log(s/99) + logs)
best = np.max([heights(k) for k in np.r_[0.001, np.arange(0.02, 0.95, 0.02)]], 0)
assert abs(np.mean(best - heights(K) < 1.92) - 0.94) < 0.015
assert [round(hindsight[t - 1871, 0]) for t in (1890, 1897, 1899)] == [
    1073, 1038, 951]
```

=== codechallenge | coint-state-space-challenge | A gauge with broken years
skills: coint.kalman-filter
minutes: 12
level: advanced

The gauge at Aswan is lost from 1891 to 1910 and again from 1931 to 1950. Write `one_year`: it takes the belief after last year, centre `m` and variance `V`, and this year's flow `y`, which may be missing. It returns the new centre and variance. The loop then walks through the century.

```python starter
import numpy as np
import statsmodels.api as sm

nile = sm.datasets.nile.load_pandas().data
flow = nile["volume"].to_numpy(float)
flow[20:40] = flow[60:80] = np.nan
R, Q = 15099.0, 1469.0

def one_year(m, V, y):
    # the variance before this year's flow
    P = ...
    if np.isnan(y):
        # nothing was seen
        return ...
    K = ...
    # the new centre and the new variance
    return ...

m, V, road = flow[0], R, [(flow[0], R)]
for y in flow[1:]:
    m, V = one_year(m, V, y)
    road.append((m, V))
centre, variance = np.array(road).T
```

```python tests
m, V = one_year(1000.0, 4000.0, 900.0)
k = 5469/(5469 + 15099)
assert np.isclose(m, 1000 - 100*k), f"believe {k:.3f} of the surprise"
assert np.isclose(V, (1 - k)*5469), "the new variance is (1 - K) P"
m, V = one_year(1000.0, 4000.0, np.nan)
assert np.isclose(m, 1000), "without a flow the centre stays"
assert np.isclose(V, 5469), "without a flow the variance still grows by Q"
sd = np.sqrt(variance)
print(f"In 1890 the level is known to within ±{sd[19]:.0f}.")
print(f"After twenty years in the dark, to within ±{sd[39]:.0f}.")
print(f"Five years of readings later, ±{sd[44]:.0f} again.")
```

```python solution
import numpy as np
import statsmodels.api as sm

nile = sm.datasets.nile.load_pandas().data
flow = nile["volume"].to_numpy(float)
flow[20:40] = flow[60:80] = np.nan
R, Q = 15099.0, 1469.0

def one_year(m, V, y):
    P = V + Q
    if np.isnan(y):
        return m, P
    K = P/(P + R)
    return m + K*(y - m), (1 - K)*P

m, V, road = flow[0], R, [(flow[0], R)]
for y in flow[1:]:
    m, V = one_year(m, V, y)
    road.append((m, V))
centre, variance = np.array(road).T
```

hint: The level may have moved overnight, so `P = V + Q` comes first, always.
hint: Without a flow, return `m, P`. The centre stays and the doubt has grown.
hint: With a flow, `K = P/(P + R)`. Return `m + K*(y - m)` and `(1 - K)*P`.
success: Missing data cost width and nothing else. No year had to be invented.

=== case | coint-state-space-case | The level in the city's water
skills: coint.nowcasting, coint.kalman-filter
minutes: 8
level: advanced

Every Monday a city measures how much of a virus is in its sewage. One reading is noisy, so the health office runs a Kalman filter for the level. The first sixty weeks of output:

| | |
|---|---|
| Share of a surprise believed | 0.10 |
| Mean of the squared scaled surprises | 2.6 |
| Correlation of a surprise with the one before | 0.57 |
| The last six scaled surprises | 0.5, 1.0, 1.6, 3.0, 2.3, 1.4 |

step: What do the surprises say?
- [ ] The readings are too noisy for a filter, so average four weeks first. :: Noise alone gives surprises that forget each other. These remember.
- [x] The filter believes too little, and the level runs ahead. :: Runs of one sign, larger than expected, are what a slow filter leaves behind.
- [ ] The laboratory changed its method, since the last six are all positive. :: It may have. But a correlation of 0.57 over sixty weeks is not made by six.
- [ ] Nothing is wrong. A filter corrects itself with each reading. :: It corrects the level. Its gain and its error band never look at the data.
explain: Scaled surprises should have a mean square near one and no memory. Here the level keeps running ahead of the filter, so the gain has to rise.

step: The gain is estimated again, at 0.50. The report prints the smoothed line, and it turns upwards on 2 March. The mayor says: "We knew it on 2 March." What do you answer?
- [x] No, because that day's line knows the weeks after it. :: Show the filtered line. Its level for that Monday is what could be known on that Monday.
- [ ] That is right. The smoother uses the same readings as the filter. :: It uses more of them for that day: all those that came later.
- [ ] That is wrong, because the filter was badly tuned at the time. :: With the best gain in the world, nobody could have seen the weeks after 2 March on 2 March.
explain: Smoothing is for history. A claim about what was known needs the filtered line, and a gain that was estimated on earlier data too.

step: The laboratory loses one Monday's sample. What goes into the filter?
- [ ] Last week's reading once more, so that the series has no hole. :: The filter would take it as a second independent proof of last week's level.
- [ ] The average of the weeks on either side, once the next one is in. :: That makes the past look smoother than it was, and it cannot be done in time.
- [x] Nothing: the centre stays, the band widens, and the next reading counts for more. :: That is the gain of zero for a week without a reading.
explain: A state-space model needs no filled holes. This is why it became the tool for data that arrive late and at different times.

```python check
import numpy as np
rng = np.random.default_rng(29)
level = np.cumsum(rng.normal(0, np.sqrt(0.5), 60))
y = level + rng.normal(size=60)
def scaled(K):
    a, P, out = y[0], 1.0, []
    for x in y[1:]:
        P += K*K/(1 - K)
        out.append((x - a, P + 1))
        k = P/(P + 1)
        a, P = a + k*(x - a), (1 - k)*P
    v, F = np.array(out).T
    return v, F
v, F = scaled(0.5)
R = np.mean(v**2/F)
v, F = scaled(0.1)
s = v/np.sqrt(F*R)
assert round(np.mean(s**2), 1) == 2.6
assert round(np.corrcoef(s[1:], s[:-1])[0, 1], 2) == 0.57
assert s[-6:].round(1).tolist() == [0.5, 1.0, 1.6, 3.0, 2.3, 1.4]
```

=== match | coint-state-space-match | What the surprises are telling you
skills: coint.nowcasting, coint.kalman-filter
minutes: 6
level: advanced

A filter runs in real time and you see only its scaled surprises. Match each pattern to what has happened.

Year after year the surprises keep the same sign => The gain is too small, and part of what stays is called noise
Positive and negative surprises take turns => The gain is too large, and part of what passes is called level
They are twice as large in one decade and fit in all others => The noise itself changed, so one R will not do
One surprise of six, and the very next ones are ordinary => A single misreading, which should not move the level
One surprise of six, and those after it shrink slowly with the same sign => The level broke, and the filter is climbing after it

=== quiz | coint-state-space-checkpoint | The worst surprise of the century
skills: coint.kalman-filter, coint.nowcasting
minutes: 4
level: advanced
variant: coint-state-space-checkpoint-v1

In 1913 the Nile carried 456. The filter had expected 856, and no other surprise in the hundred years was as large. Before that year it knew the level to within ±74. How well does it say it knows the level of 1913 afterwards?

- [ ] Much worse than in other years, since it had just been badly wrong. :: That is how a person feels. The formula for the band does not contain the surprise.
- [x] Within ±63, exactly as well as after any ordinary year. :: Both the ±74 and the ±63 follow from Q and R alone. The centre moved by 107, the band did not notice.
- [ ] Better than ever, because an extreme reading carries more information. :: Under this model every reading carries the same information, whatever its value.
- [ ] That cannot be said without the flows of the next years. :: Those matter for hindsight. The band at the time needs only Q and R.
hint: Look for $y_t$ in the formula for the variance.
explain: The width depends on Q and R and on which years have a reading. It never depends on what the readings were. So the band cannot warn you that the model is wrong. The surprises can, by their size and memory over the whole record. One of −2.8 cannot: with a right model the worst of 99 goes that far in 40 % of records.

```python check
import numpy as np
import statsmodels.api as sm
y = sm.datasets.nile.load_pandas().data["volume"].to_numpy(float)
a, P, R, Q, rows = y[0], 15099.0, 15099.0, 1469.0, {}
for t, x in zip(range(1872, 1971), y[1:]):
    P = P + Q
    k = P/(P + R)
    rows[t] = a, np.sqrt(P), (x - a)/np.sqrt(P + R), k*(x - a), np.sqrt((1 - k)*P)
    a, P = a + k*(x - a), (1 - k)*P
a, before, s, move, after = rows[1913]
assert y[42] == 456 and round(a) == 856 and round(s, 1) == -2.8
assert (round(before), round(after), round(move)) == (74, 63, -107)
assert max(rows, key=lambda t: abs(rows[t][2])) == 1913 and len(rows) == 99
from scipy.stats import norm
assert round(1 - (1 - 2*norm.sf(2.8))**99, 2) == 0.40
```
