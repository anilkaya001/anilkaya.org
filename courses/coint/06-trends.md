---
course: coint
module: trends
title: 6 · Trends, cycles and breaks
summary: Filters that bring their own waves, models that disagree about what stays, and a river that fell once.
---

=== read | coint-trends-invented | A business cycle made of dice
skills: coint.trend-cycle
minutes: 11
level: advanced

American output grew by 0.78 % a quarter from 1959 to 2009, and it grew in waves. To see the waves, draw a smooth line through output and look at what is left. The usual line is the **Hodrick–Prescott filter**, HP for short, with a smoothing number of 1,600 for quarterly data [@hodrick1997]. For America it leaves a handsome business cycle.

Now feed the same filter an economy without a cycle. Its growth has a little memory, as America's has. But nothing ever pulls its output back: every surprise stays in the level for good. Throw the dice a thousand times.

| What the filter leaves | America | No cycle at all, middle 90 % |
|---|---|---|
| Typical size | 1.5 % | 1.2 % to 1.8 % |
| Correlation with the quarter before | 0.85 | 0.79 to 0.89 |
| with the year before | 0.21 | 0.04 to 0.37 |
| with two years before | −0.29 | −0.43 to −0.10 |

America is an ordinary member of the last column. This does not say that there are no recessions. It says that the picture is no evidence of a cycle, because the filter draws the same picture when there is none.

## Who chose seven and a half years?

::: statement What the filter solves, and the wave it prefers
The HP trend $\tau_1, \dots, \tau_T$ minimises

$$
\sum_{t=1}^{T} (y_t - \tau_t)^2 + \lambda \sum_{t=2}^{T-1} (\tau_{t+1} - 2\tau_t + \tau_{t-1})^2 .
$$

**(a)** It is the smoothed state of a model with normal shocks. There $y_t$ is the trend plus noise of variance $R$. The growth of the trend is a random walk from an unknown start, with steps of variance $Q$, and $\lambda = R/Q$.

**(b)** Apply it to a long random walk. What is left is a stationary series, made of waves of every length. The waves that carry the most variance have the length

$$ {#eq:wave}
\ell = \frac{2\pi}{\arccos\!\big(1 - \sqrt{3/(4\lambda)}\,\big)} .
$$
:::

Put 1,600 into [eq:wave] and you get 30 quarters, seven and a half years. Look at what the formula does not contain: anything about the economy. **The length of the cycle was chosen by whoever typed 1,600.**

::: proof One derivative each
**(a)** Let $D$ be the matrix that takes second differences, so the penalty is $\lambda\,\tau'D'D\tau$. Setting the slope to zero gives $(I + \lambda D'D)\,\tau = y$. In the model, the logarithm of the joint density of $y$ and $\tau$ is, apart from constants,

$$
-\tfrac{1}{2}\Big[\tfrac{1}{R}\sum(y_t-\tau_t)^2 + \tfrac{1}{Q}\sum(\tau_{t+1}-2\tau_t+\tau_{t-1})^2\Big].
$$

Its highest point in $\tau$ is the same line when $\lambda = R/Q$. For a normal law the highest point is also the mean, and the mean of a state given the whole record is what the smoother computes.

**(b)** Far from both ends, the equation for $\tau$ reads $y_t = \tau_t + \lambda\,\Delta^4\tau_{t+2}$. Try a wave, $e^{i\omega t}$. A pair of differences, one forwards and one backwards, multiplies it by $-u$, where $u = 2(1-\cos\omega)$. Here are two pairs, which make $u^2$. So the trend keeps the share $1/(1+\lambda u^2)$ of the wave. The cycle gets the rest, $\lambda u^2/(1+\lambda u^2)$.

The steps of a random walk carry the same variance at every frequency. Taking steps multiplies the variance of a wave by $u$, so in the walk itself it is in proportion to $1/u$. After the filter it is

$$
f(u) \propto \frac{1}{u}\Big(\frac{\lambda u^2}{1+\lambda u^2}\Big)^2 = \frac{\lambda^2u^3}{(1+\lambda u^2)^2} .
$$

The logarithm of $f$ has the slope $3/u - 4\lambda u/(1+\lambda u^2)$. It is zero when $3 + 3\lambda u^2 = 4\lambda u^2$, that is at $u^2 = 3/\lambda$. Then $\cos\omega = 1 - u/2 = 1 - \sqrt{3/(4\lambda)}$, and the length of the wave is $2\pi/\omega$.
:::

## For and against

Cogley and Nason showed in 1995 that the filter can generate business cycles in series that have none [@cogley1995]. Harvey and Jaeger had warned that mechanical detrending can make researchers report cycles that are not there [@harvey1993]. Hamilton gave his article of 2018 the title "Why you should never use the Hodrick-Prescott filter" [@hamilton2018]. One of his reasons follows from (a). If the filter is a model, the data can choose $\lambda$. American output chooses about 0.5, and the usual 1,600 is 160 points of log-likelihood worse.

Hamilton's own proposal is a regression of output on its values of two years ago. Its residual is the cycle. That cycle has a habit too. In a random walk it is the change over two years, and each quarter shares seven of its eight steps with the next.

The defence deserves a hearing. Hodrick compared the methods on simulated economies. In simple ones, such as a random walk, the regression came closer to the truth. In richer ones, where the trend's growth drifts and a real cycle exists, the order was reversed [@hodrick2020]. And Phillips and Shi showed that running the filter again on its own leavings, with a rule for when to stop, recovers trends of many kinds [@phillips2021].

So the quarrel is not about arithmetic. What you believe about the trend decides what you will see as a cycle.

::: pitfall The last point of the chart
In the middle of a record the filter sees both sides. At the end it sees one. Give it American output up to the fourth quarter of 2007, and output is 0.1 % *below* its trend. Give it two years more, and the same quarter turns out 2.0 % *above*. From 1969 to 2006 even the sign changes in 41 % of the quarters. Orphanides and van Norden found that later revisions of such gaps are about as large as the gaps themselves [@orphanides2002].
:::

::: practice Before you believe a wave
- Send dice with the growth memory of your data through the same filter. Print both rows.
- Do not test whether two filtered series move together with the usual table. For two unrelated walks it says yes in 31 % of samples.
- At the end of a record, print what the filter said at the time, with the size of its past revisions.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = 100*np.log(d["realgdp"].to_numpy())
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
n, g = len(y), np.diff(y)
def cycle(y, lam=1600):
    D = np.diff(np.eye(len(y)), 2, axis=0)
    return y - np.linalg.solve(np.eye(len(y)) + lam*D.T @ D, y)
memory = lambda c, k: (c[k:]*c[:-k]).sum(0)/(c*c).sum(0)
c = cycle(y)
assert round(g.mean(), 2) == 0.78 and round(c.std(), 1) == 1.5
assert [round(memory(c, k), 2) for k in (1, 4, 8)] == [0.85, 0.21, -0.29]
G = g - g.mean()
X = np.column_stack([G[1:-1], G[:-2]])
f = np.linalg.lstsq(X, G[2:], rcond=None)[0]
s = (G[2:] - X @ f).std()
rng = np.random.default_rng(0)
e, x = rng.normal(0, s, (n + 50, 2000)), np.zeros((n + 50, 2000))
for t in range(2, n + 50):
    x[t] = f[0]*x[t - 1] + f[1]*x[t - 2] + e[t]
C = cycle(np.cumsum(x[50:], 0))
told = [(C.std(0), 1.2, 1.8), (memory(C, 1), 0.79, 0.89),
        (memory(C, 4), 0.04, 0.37), (memory(C, 8), -0.43, -0.10)]
for v, lo, hi in told:
    a, b = np.quantile(v, [0.05, 0.95])
    assert abs(a - lo) < 0.03 and abs(b - hi) < 0.06, (lo, a, hi, b)
wave = lambda lam: 2*np.pi/np.arccos(1 - np.sqrt(3/(4*lam)))
assert round(wave(1600)) == 30
u = np.linspace(1e-4, 0.5, 200001)
top = u[np.argmax(1600**2*u**3/(1 + 1600*u*u)**2)]
assert np.isclose(2*np.pi/np.arccos(1 - top/2), wave(1600), rtol=1e-3)
k = int(np.argmin(abs(when - 2007.75)))
assert (round(cycle(y[:k + 1])[-1], 1), round(c[k], 1)) == (-0.1, 2.0)
ks = np.arange(40, n - 12)
then = np.array([cycle(y[:k + 1])[-1] for k in ks])
assert when[40] == 1969 and when[ks[-1]] == 2006.5
assert round(np.mean(np.sign(then) != np.sign(c[ks])), 2) == 0.41
a, b = (cycle(rng.normal(size=(n, 2000)).cumsum(0)) for _ in range(2))
r = (a*b).sum(0)/np.sqrt((a*a).sum(0)*(b*b).sum(0))
assert abs(np.mean(abs(r) > 1.96/np.sqrt(n)) - 0.31) < 0.03
def height(lam):
    # the model in (a), with the scale of the noise at its best
    a, P, vv, F = np.array([y[0], 0.78]), np.eye(2)*1e5, [], []
    T, Q = np.array([[1.0, 1], [0, 1]]), np.diag([0, 1/lam])
    for obs in y:
        f = P[0, 0] + 1
        k, v = P[:, 0]/f, obs - a[0]
        vv, F = vv + [v], F + [f]
        a, P = T @ (a + k*v), T @ (P - np.outer(k, k)*f) @ T.T + Q
    v, F = np.array(vv[2:]), np.array(F[2:])
    return -0.5*np.sum(np.log(2*np.pi*np.mean(v*v/F)*F) + 1)
grid = [0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.2, 1600]
tall = [height(lam) for lam in grid]
assert grid[int(np.argmax(tall))] in (0.5, 0.6)
assert 155 < max(tall) - tall[-1] < 165, max(tall) - tall[-1]
calm = when > 1984.4
assert c[~calm].std()/c[calm].std() > 1.5, c[~calm].std()/c[calm].std()
```

=== interactive | coint-trends-lineup | One of the four is America
skills: coint.trend-cycle
minutes: 6
level: advanced
param: deal | Deal the cards again | 1 to 20 by 1 | 7
param: lam | Smoothing number λ | 100 to 6400 by 100 | 1600
param: show | Turn the cards over (1 = yes) | 0 to 1 by 1 | 0

Four business cycles from the same filter. One is the United States from 1959 to 2009. The other three are dice: output that never returns to anything. Decide which is which before you turn the cards over. Then change λ and watch the length of the waves.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

deal, lam, show = int({{deal}}), {{lam}}, int({{show}})
rng = np.random.default_rng(deal)
output = sm.datasets.macrodata.load_pandas().data["realgdp"]
y = 100*np.log(output.to_numpy())
n = len(y)

# Dice whose growth remembers as America's does, and nothing more:
# 0.27 of the last quarter, 0.16 of the one before.
e = rng.normal(0, 0.815, (n + 50, 3))
growth = np.zeros((n + 50, 3))
for t in range(2, n + 50):
    growth[t] = 0.27*growth[t - 1] + 0.16*growth[t - 2] + e[t]
dice = np.cumsum(growth[50:], axis=0)

D = np.diff(np.eye(n), 2, axis=0)
cards = np.column_stack([y, dice])
cycles = cards - np.linalg.solve(np.eye(n) + lam*D.T @ D, cards)
order = rng.permutation(4)

fig, axes = plt.subplots(2, 2, figsize=(6, 3.7), sharex=True,
                         sharey=True)
for place, (ax, who) in enumerate(zip(axes.flat, order)):
    real = show and who == 0
    ax.plot(cycles[:, who], color="C2" if real else "C1", lw=1.2)
    ax.axhline(0, color="C3", lw=0.6)
    ax.set_title("America" if real else f"card {place + 1}",
                 fontsize=10)
axes[1, 0].set_xlabel("quarters")
axes[0, 0].set_ylabel("%")
wave = 2*np.pi/np.arccos(1 - np.sqrt(3/(4*lam)))
print(f"λ = {lam:.0f} favours waves of {wave:.0f} quarters")
print("typical size of card 1 to 4:")
print("  " + ", ".join(f"{cycles[:, k].std():.1f} %" for k in order))
if show:
    print(f"America was card {list(order).index(0) + 1}")
```

If you found it, deal again: once in four is luck. There is one honest clue. America's waves shrink after the middle of the record, and dice do not grow calm. The [challenge below](/lab/cointegration-vecm-state-space/#coint-trends-search) finds the date.

With λ at 6,400 the waves of all four grow longer, and with 100 they grow short. The dice did not change.

=== read | coint-trends-stays | How much of a recession stays?
skills: coint.trend-cycle
minutes: 10
level: advanced

It is the summer of 2009, the bottom of the deepest recession since the war. One model says that American output is 4.9 % below its trend. Another says that it is exactly on its trend. Both were fitted to the same 203 quarters, and they fit equally well. One reader will expect a strong recovery, the other none.

They do not quarrel about 2009. They quarrel about a share: when output falls short by one per cent, how much of that is still missing in twenty years?

## The trend is where the forecast ends

To talk about what stays, define it. Ask for the best forecast of output many years ahead, and take off the growth that was due anyway. What is left is the level at which today's news will settle. Beveridge and Nelson made that the definition of a trend in 1981 [@beveridge1981].

::: statement The trend as the end of a forecast
Let growth $\Delta y_t$ be stationary with mean $m$, and let it forget fast enough for the following limit to exist. The **long-forecast trend** is

$$ {#eq:end}
\tau_t = \lim_{h\to\infty}\big(\E_t[y_{t+h}] - h\,m\big).
$$

Its change, less $m$, cannot be forecast: it is a random walk with drift $m$. If growth is a stationary autoregression whose coefficients add up to $\phi$, a surprise of 1 in output moves the trend by

$$ {#eq:share}
S = \frac{1}{1-\phi} .
$$
:::

::: proof Two sums
**A walk.** Tomorrow's best forecast of a distant year is, on average, today's best forecast of it. So $\E_t[\tau_{t+1}] = \lim(\E_t[y_{t+1+h}] - h\,m) = \tau_t + m$. The change of the trend, less $m$, cannot be forecast.

**The share.** Let $\psi_k$ be the effect of today's surprise on growth $k$ quarters later, with $\psi_0 = 1$. The autoregression passes it on, $\psi_k = \phi_1\psi_{k-1} + \dots + \phi_p\psi_{k-p}$ for $k \ge 1$. The level in the far future moves by the sum $S = \psi_0 + \psi_1 + \dots$. Add up the equations over all $k \ge 1$. On the left stands $S - 1$. On the right each $\phi_j$ meets the whole sum. So $S - 1 = \phi S$.
:::

American growth remembers 0.27 of the last quarter and 0.16 of the one before. That gives $S = 1.75$. A surprise of −1 % does not fade. It grows to −1.75 % and stays. By this account the bottom of a recession is not below the trend. It is 1.5 % *above* it, since the worst is still to come.

## The same data, the opposite verdict

Now write down a trend and a cycle as hidden states, an **unobserved-components** model, and let the [Kalman filter](/lab/cointegration-vecm-state-space/#coint-state-space-guide) find them. The trend is a random walk with drift. The cycle is an autoregression that returns to zero. Clark did this in 1987 and found that at least half of a quarter's surprise belongs to the cycle [@clark1987].

He assumed that the shocks to the trend and the shocks to the cycle have nothing to do with each other. Let them be related instead, and estimate how.

| Shocks to trend and cycle | Share that stays | Cycle, second quarter of 2009 | Log-likelihood |
|---|---|---|---|
| unrelated | 0.77 | −4.9 % | −247.9 |
| free, estimated at −0.97 | 1.44 | 0.0 % | −247.2 |

In the first row the cycle gets 0.23 of a surprise, less than Clark found on older data. The second row fits better by 0.7 points and costs a parameter. By the usual measure that is nothing. **Fifty years of output cannot tell a recession that fades from one that stays.**

## Every trend is the end of somebody's forecast

Now there are three verdicts on one quarter: +1.5, −4.9 and 0.0. Yet all three trends obey [eq:end]. In a model of hidden states the forecast of the cycle dies out, so its trend on the day is where its own forecast ends. **The verdicts differ because the forecasts differ.**

"Unrelated" is a limit on what the model may forecast. Morley, Nelson and Zivot showed in 2003 that the old quarrel came from this limit alone. On their data, which end earlier, the correlation was −0.9 and "unrelated" was rejected [@morley2003]. On these data it is not.

::: pitfall An assumption that looks like a result
"The output gap is −4.9 %" sounds like a measurement. It is a measurement and an assumption, and the assumption did the larger part. The standard error beside it is about 3 points, and even that takes the assumption for granted.
:::

## What can settle it

Not a longer look at the same series. Three things help. Another series can testify: consumption knows something about what will stay, as [module 4](/lab/cointegration-vecm-state-space/#coint-vecm-guide) shows. A forecast can be scored on later quarters. Or you say openly what you believe. Kamber, Morley and Wong do that: they impose that only a small part of a surprise is trend. Their gap looks like what most economists mean by one, and it is revised little [@kamber2018].

::: practice Say the share
- Print the share of a surprise that moves your trend at once. For HP with 1,600 it is a fifth, for the long forecast 1.75.
- Show two decompositions that fit equally well and differ. If the conclusion survives both, it is a conclusion.
- Write: "With unrelated shocks the gap is −4.9 %. With free shocks it is zero, and the likelihoods differ by 0.7."
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = 100*np.log(d["realgdp"].to_numpy())
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
assert len(y) == 203 and when[201] == 2009.25
def hidden(mu, s1, s2, f1, f2, rho):
    T = np.array([[1, 0, 0], [0, f1, f2], [0, 1, 0]])
    Q = np.array([[s1*s1, rho*s1*s2, 0], [rho*s1*s2, s2*s2, 0], [0, 0, 0]])
    P = np.diag([1e6, 0, 0])
    A = np.eye(4) - np.kron(T[1:, 1:], T[1:, 1:])
    P[1:, 1:] = np.linalg.solve(A, Q[1:, 1:].ravel()).reshape(2, 2)
    Z, a, ll, seen = np.array([1.0, 1, 0]), np.array([y[0], 0, 0]), 0, []
    for i, obs in enumerate(y):
        F, v = Z @ P @ Z, obs - Z @ a
        K = P @ Z/F
        ll += (i > 0)*-0.5*(np.log(2*np.pi*F) + v*v/F)
        a, P = a + K*v, P - np.outer(K, K)*F
        seen.append((a[1], np.sqrt(P[1, 1])))
        a, P = T @ a + [mu, 0, 0], T @ P @ T.T + Q
    return ll, K[0], *seen[201]
one = hidden(0.787, 0.638, 0.443, 1.656, -0.680, 0)
two = hidden(0.783, 1.187, 0.692, 1.326, -0.668, -0.974)
assert np.allclose(one[:3], (-247.9, 0.77, -4.9), atol=0.06), one
assert np.allclose(two[:3], (-247.2, 1.44, 0.0), atol=0.06), two
assert round(one[3]) == 3
g = np.diff(y)
X = np.column_stack([np.ones(len(g) - 2), g[1:-1], g[:-2]])
c, f1, f2 = np.linalg.lstsq(X, g[2:], rcond=None)[0]
assert (round(f1, 2), round(f2, 2)) == (0.27, 0.16)
assert round(1/(1 - f1 - f2), 2) == 1.75
```

=== code | coint-trends-output | One recession, four verdicts
skills: coint.trend-cycle
minutes: 12
level: advanced

Four ways to say how far output is from its trend. Two moments: the fourth quarter of 2007, when the recession began, and the second quarter of 2009, its bottom. For the first moment the code asks twice, with the record as it ended then and with the record to 2009.

The filter with 1,600 changes its mind about 2007 by two points, as you have seen. One of the other three does the same. Which one, and what do the two have in common?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# American output, 1959 to 2009; logs times 100, so 1 is one per cent
d = sm.datasets.macrodata.load_pandas().data
y = 100*np.log(d["realgdp"].to_numpy())
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()

def hp(y, lam=1600):
    n = len(y)
    D = np.diff(np.eye(n), 2, axis=0)
    return y - np.linalg.solve(np.eye(n) + lam*D.T @ D, y)

def two_years(y):
    # Hamilton: what four values of two years ago did not foresee
    X = np.column_stack([np.ones(len(y) - 11)]
                        + [y[3 - j:len(y) - 8 - j] for j in range(4)])
    e = y[11:] - X @ np.linalg.lstsq(X, y[11:], rcond=None)[0]
    return np.r_[np.full(11, np.nan), e]

def long_forecast(y):
    # Beveridge and Nelson: growth remembers two quarters
    g = np.diff(y)
    X = np.column_stack([np.ones(len(g) - 2), g[1:-1], g[:-2]])
    c, f1, f2 = np.linalg.lstsq(X, g[2:], rcond=None)[0]
    dev = g - c/(1 - f1 - f2)
    due = ((f1 + f2)*dev[1:] + f2*dev[:-1])/(1 - f1 - f2)
    return np.r_[np.full(2, np.nan), -due]

def hidden(y):
    # a trend that walks, a cycle that returns, unrelated shocks;
    # these numbers are the likeliest for the whole record
    T = np.array([[1, 0, 0], [0, 1.656, -0.680], [0, 1, 0]])
    Q = np.diag([0.638**2, 0.443**2, 0])
    a, P = np.array([y[0], 0, 0]), np.diag([1e4, 20.0, 20.0])
    before, after = [], []
    for obs in y:
        before.append((a, P))
        F = P[0, 0] + 2*P[0, 1] + P[1, 1]
        K = (P[:, 0] + P[:, 1])/F
        a, P = a + K*(obs - a[0] - a[1]), P - np.outer(K, K)*F
        after.append((a, P))
        a, P = T @ a + [0.787, 0, 0], T @ P @ T.T + Q
    # then backwards: each quarter learns from the one after it
    found = [after[-1][0]]
    for t in range(len(y) - 2, -1, -1):
        C = after[t][1] @ T.T @ np.linalg.pinv(before[t + 1][1])
        found.append(after[t][0] + C @ (found[-1] - before[t + 1][0]))
    return np.array(found[::-1])[:, 1]

methods = {"HP, 1,600": hp, "two years ago": two_years,
           "long forecast": long_forecast, "hidden cycle": hidden}
start, bottom = (int(np.argmin(abs(when - q)))
                 for q in (2007.75, 2009.25))
print("output less        2007Q4     2009Q2")
print("its trend, %   then  later      then")
plt.figure(figsize=(6, 3.7))
for (name, cycle), colour in zip(methods.items(),
                                 ("C1", "C3", "C2", "C0")):
    then = cycle(y[:start + 1])[-1]
    later = cycle(y)[start]
    low = cycle(y[:bottom + 1])[-1]
    print(f"{name:13s} {then:5.1f} {later:6.1f} {low:9.1f}")
    keep = when >= 1985
    plt.plot(when[keep], cycle(y)[keep], color=colour, label=name)
plt.axhline(0, color="C3", lw=0.6)
plt.ylabel("output less its trend, %")
plt.legend(ncol=2)
```

At the bottom, three methods see output 4 to 7 % below its trend, and the fourth sees it 1.5 % above. None of them made an arithmetical error. Each was told, before it saw a number, how a trend behaves.

The filter with 1,600 and the hidden cycle each moved 2007 up by two points, on figures that were never revised. Both draw the trend of a quarter with the help of the quarters after it. The other two only look back, so what came later can reach 2007 through their coefficients alone. That is not a merit. **A method that never looks again is never seen to be wrong.**

This file holds the numbers as they stood in 2009. The people of 2007 had an earlier version of them, which was still to be revised.

```python check
told = {"HP, 1,600": (-0.1, 2.0, -3.7), "two years ago": (-0.1, 0.5, -6.8),
        "long forecast": (0.2, 0.2, 1.5), "hidden cycle": (-1.1, 0.9, -4.9)}
for name, cycle in methods.items():
    got = (cycle(y[:start + 1])[-1], cycle(y)[start],
           cycle(y[:bottom + 1])[-1])
    assert np.allclose(got, told[name], atol=0.06), (name, got)
```

=== read | coint-trends-break | The year the river fell
skills: coint.breaks
minutes: 11
level: advanced

The [Kalman filter](/lab/cointegration-vecm-state-space/#coint-state-space-guide) followed the Nile down from 1,133 in 1898 to 834 in 1905, step by step. Nobody who lived there saw a river sink for seven years. It dropped. A filter that knows only small steps draws a ramp where there was a cliff.

So try another story: one level until some year, another level after it, and nothing else. Which year? Split the record after each year in turn, compare the two means, and write down the $F$ statistic.

| Last year of the old level | 1890 | 1896 | 1897 | 1898 | 1899 | 1905 |
|---|---|---|---|---|---|---|
| $F$ for a break | 25 | 67 | 69 | 76 | 66 | 37 |

The top stands at 1898. The mean before is 1,098, after it 850.

## The price of having searched

For a date fixed in advance, an $F$ above 3.9 is news at the 5 % level. But 1898 was not fixed in advance. It is the largest of 71 candidates, and the largest of many is large by nature, as it was with the ties of [module 3](/lab/cointegration-vecm-state-space/#coint-johansen-guide). Take a hundred years of pure noise with no break at all. In 35 % of such records some date has an $F$ above 3.9.

::: statement The largest of many F's
Let $y_1, \dots, y_T$ be independent draws from one law with variance $\sigma^2$, and let $S_k$ be the sum of the first $k$ deviations from the overall mean. Allowing a new mean after date $k$ lowers the sum of squares by

$$ {#eq:fall}
G_k = \frac{S_k^2}{k\,(1-k/T)} .
$$

If the law is normal, $G_k/\sigma^2$ is $\chi^2_1$ at each date. Over the middle 70 % of the dates, the largest value tends to the law of

$$ {#eq:sup}
\max_{0.15 \le r \le 0.85} \frac{B(r)^2}{r(1-r)},
$$

where $B$ is a random walk in continuous time, tied to zero at both ends. This holds for every law with a finite variance.
:::

::: proof A walk with both ends tied
The means of the two pieces are $\bar y + S_k/k$ and $\bar y - S_k/(T-k)$, because all deviations add up to zero. Two means instead of one lower the sum of squares by $k$ times the first gap squared plus $T-k$ times the second:

$$
\frac{S_k^2}{k} + \frac{S_k^2}{T-k} = \frac{S_k^2\,T}{k(T-k)} = G_k .
$$

The walk $S_k$ starts at zero and ends at zero. Its variance at $k$ is $\sigma^2 k(1-k/T)$. So with normal errors $S_k$ over its standard deviation is standard normal, and its square is $\chi^2_1$.

For the maximum the whole path counts. The central limit theorem holds for paths too. Seen as a curve in $r = k/T$, the ratio $S_k/(\sigma\sqrt T)$ comes to look like $B$, whatever the law of a single error. Divide by $r(1-r)$, take the largest value, and you have [eq:sup].
:::

Books call the largest $F$ the sup-F. Its law depends on nothing but the share of dates you allow, so a simulation settles it for everybody. For a hundred observations the 5 % line is 8.6, for very long records 8.7. Andrews worked it out in 1993 for a wide class of models [@andrews1993], and Bai and Perron extended the theory to several breaks [@bai1998].

The Nile's 76 pays the price without noticing. American growth is a harder case. Take a date from history, the jump of the oil price at the end of 1973, and $F$ is 6.7, beyond 3.9. Or search all 141 quarters, and the largest $F$ is 9.2, after the spring of 2000. That is beyond 8.5, the line for a search in a record of this length. So each road seems to find its break.

But read the statement again. It asks for independent values, and growth remembers. Simulate growth with America's memory and no break at all. Then the line for a date named in advance is 10, and the line for a search is 22. Neither 6.7 nor 9.2 is any news.

## Did it break, or did it wander?

Let the two stories compete in one model: a level that may wander, plus one step after 1898. Without the step, the level's yearly moves had a variance of 1,469. With the step the estimate is zero. The log-likelihood rises by 10.2 points. Among simulated rivers that only wander, the best step at the best date gains that much in fewer than 2 of a thousand.

The river did not wander. It had one surprise that stayed.

Kraus had seen it in 1956, by drawing $S_k$ for the Nile. The regime, he wrote, changed abruptly in 1898, together with the rains through most of the tropics [@kraus1956]. MacNeill, Tang and Jandhyala suspect the measurement and the politics of water instead [@macneill1991]. A test gives the year. The cause has to be looked for elsewhere.

::: pitfall A break dressed up as a walk
Forget the break, and the Nile's correlation from one year to the next is 0.5. Within each of its two regimes it is 0.16. One step made the river look three times as persistent as it is.

The confusion runs both ways. Take a hundred years of noise whose mean falls once, by five standard deviations. It passes for a random walk in more than half of all samples, and in nearly all once the routine chooses the lags. And a break test applied to a random walk "finds" a break in 997 of 1,000. So neither test settles the matter by itself. Perron started this debate in 1989, when he allowed the trend of American output one break and could reject the walk [@perron1989]. Zivot and Andrews answered that he had looked for his dates, and with an honest price for the search the evidence shrank for many series [@zivot1992].
:::

::: practice When you suspect a break
- Say whether the date came from history or from the data. Use 3.9 in the first case and the line for a search in the second.
- Both lines are for errors that forget and keep their size. Where they do not, simulate the line with their habits. With the calm that the next lesson finds built in, the lines for American growth are 14 and 25.
- Give the date with its doubt. For a fall like the Nile's, the estimated year is within two years of the true one in 93 % of simulations.
- Fit both stories, a break and a wandering level, and show which one the likelihood prefers.
:::

```python check
import numpy as np
import statsmodels.api as sm
y = sm.datasets.nile.load_pandas().data["volume"].to_numpy(float)
def all_F(x, trim=0.15):
    n = len(x)
    k = np.arange(int(np.ceil(trim*n)), int(np.floor((1 - trim)*n)) + 1)
    S = np.cumsum(x - x.mean(0), axis=0)[k - 1]
    gain = S**2/(k*(1 - k/n)).reshape((-1,) + (1,)*(x.ndim - 1))
    rest = ((x - x.mean(0))**2).sum(0) - gain
    return k, gain/(rest/(n - 2))
k, F = all_F(y)
at = dict(zip(1870 + k, F.round()))
told = {1890: 25, 1896: 67, 1897: 69, 1898: 76, 1899: 66, 1905: 37}
assert len(k) == 71 and max(at, key=at.get) == 1898
assert all(at[t] == f for t, f in told.items()), {t: at[t] for t in told}
assert (round(y[:28].mean()), round(y[28:].mean())) == (1098, 850)
rng = np.random.default_rng(1)
top = all_F(rng.normal(size=(100, 20000)))[1].max(0)
assert abs(np.mean(top > 3.94) - 0.35) < 0.012
assert abs(np.quantile(top, 0.95) - 8.6) < 0.2
long = all_F(rng.normal(size=(1000, 8000)))[1].max(0)
assert abs(np.quantile(long, 0.95) - 8.67) < 0.3
walk = all_F(rng.normal(size=(100, 4000)).cumsum(0))[1].max(0)
assert abs(np.mean(walk > 8.6) - 0.997) < 0.003
d = sm.datasets.macrodata.load_pandas().data
g = 100*np.diff(np.log(d["realgdp"].to_numpy()))
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
k, F = all_F(g)
at = list(when[k - 1]).index(1973.75)
assert len(k) == 141 and round(F[at], 1) == 6.7
assert round(F.max(), 1) == 9.2 and when[k[F.argmax()] - 1] == 2000.25
G = g - g.mean()
f = np.linalg.lstsq(np.column_stack([G[1:-1], G[:-2]]), G[2:], rcond=None)[0]
e, x = rng.normal(size=(len(g) + 50, 8000)), np.zeros((len(g) + 50, 8000))
for t in range(2, len(g) + 50):
    x[t] = f[0]*x[t - 1] + f[1]*x[t - 2] + e[t]
F = all_F(x[50:])[1]
assert abs(np.quantile(F[at], 0.95) - 10.3) < 0.8
assert abs(np.quantile(F.max(0), 0.95) - 21.8) < 1.2
# the same with the calm of the next lesson: shocks of 1.03, then of 0.53
new = int(np.flatnonzero(when == 1984.5)[0])
X = np.column_stack([G[1:-1], G[:-2]])
left = G[2:] - X @ f
wild = np.r_[np.full(new + 50, left[:new - 2].std()), np.full(len(g) - new, left[new - 2:].std())]
x = np.zeros_like(e)
for t in range(2, len(g) + 50):
    x[t] = f[0]*x[t - 1] + f[1]*x[t - 2] + wild[t]*e[t]
F = all_F(x[50:])[1]
assert abs(np.quantile(F[at], 0.95) - 13.9) < 0.9
assert abs(np.quantile(F.max(0), 0.95) - 25.2) < 1.3
# the challenge that follows: within each regime `size` hardly remembers
size = abs(g - g.mean())
e = np.r_[size[:new] - size[:new].mean(), size[new:] - size[new:].mean()]
assert round(np.corrcoef(e[1:], e[:-1])[0, 1], 2) == 0.08
step = (np.arange(1871, 1971) > 1898)*1.0
plain = sm.tsa.UnobservedComponents(y, "llevel").fit(disp=False)
fell = sm.tsa.UnobservedComponents(y, "llevel", exog=step).fit(disp=False)
assert abs(fell.llf - plain.llf - 10.2) < 0.1 and fell.params[1] < 1
z = np.r_[y[:28] - y[:28].mean(), y[28:] - y[28:].mean()]
memory = lambda x: np.corrcoef(x[1:], x[:-1])[0, 1]
assert (round(memory(y), 1), round(memory(z), 2)) == (0.5, 0.16)
x = rng.normal(size=(100, 4000))
x[50:] += 5
dx, lag = np.diff(x, axis=0), x[:-1]
dx, lag = dx - dx.mean(0), lag - lag.mean(0)
b = (dx*lag).sum(0)/(lag**2).sum(0)
s = np.sqrt(((dx - b*lag)**2).sum(0)/97/(lag**2).sum(0))
assert 0.50 < np.mean(b/s > -2.89) < 0.62
assert np.mean([sm.tsa.stattools.adfuller(v)[1] > 0.05 for v in x.T[:60]]) > 0.95
river = rng.normal(0, 127.7, (100, 10000))
river[:28] += 247.8
k, F = all_F(river)
assert abs(np.mean(abs(k[F.argmax(0)] - 28) <= 2) - 0.93) < 0.01
# rivers that only wander: what the best step at the best date gains there
D = np.diff(np.eye(100), axis=0)
steps = np.array([(np.arange(100) >= j)*1.0 for j in range(15, 86)]).T
river = np.sqrt(1469/15099)*rng.normal(size=(100, 4000)).cumsum(0) + rng.normal(size=(100, 4000))
flat = best = -np.inf
for q in np.r_[0, np.geomspace(0.001, 2, 24)]:
    L = np.linalg.cholesky(q*np.eye(99) + D @ D.T)
    W = np.linalg.solve(L, D)
    A, B = W @ river, W @ steps
    left = (A**2).sum(0)
    less = ((B.T @ A)**2/(B**2).sum(0)[:, None]).max(0)
    height = lambda s: -49.5*np.log(s) - np.log(np.diag(L)).sum()
    flat, best = np.maximum(flat, height(left)), np.maximum(best, height(left - less))
assert abs(np.mean(best - flat > 10.2) - 0.0017) < 0.0016, np.mean(best - flat > 10.2)
```

=== codechallenge | coint-trends-search | When did America calm down?
skills: coint.breaks
minutes: 13
level: advanced

Take each quarter's growth and ask only how far it is from usual, up or down. That distance is `size`. Did it change for good at some date?

Complete `all_F`, which returns $F$ for a break after each of 141 quarters. Then find `calm`, the first quarter of the new regime, and `line`, the 5 % line for the largest $F$ when nothing breaks. Plain noise will do for that line, because `size` hardly remembers: within each regime its correlation with the quarter before is 0.08.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
growth = 100*np.diff(np.log(d["realgdp"].to_numpy()))
size = abs(growth - growth.mean())
n = len(size)
# a break may come after quarter 31, 32, ... 171 of 202
k = np.arange(31, 172)

def all_F(x):
    # x holds one record a column; the answer one row a date
    x = x - x.mean(0)
    S = np.cumsum(x, axis=0)[k - 1]
    share = (k/n)[:, None]
    # how much two means lower the sum of squares
    fall = ...
    left = (x**2).sum(0) - fall
    return ...

F = all_F(size[:, None])[:, 0]
# quarter k is the last of the old regime, and when[k] is the next one
calm = ...
noise = np.random.default_rng(2).normal(size=(n, 4000))
line = ...
```

```python tests
x = size - size.mean()
two = lambda j: ((x[:j] - x[:j].mean())**2).sum() \
    + ((x[j:] - x[j:].mean())**2).sum()
right = np.array([((x**2).sum() - two(j))/(two(j)/(n - 2)) for j in k])
assert np.allclose(F, right), "fall = S²/(k(1 - k/n)), then F"
assert calm == when[k[right.argmax()]], "take the date of the largest F"
top = all_F(noise).max(0)
assert np.isclose(line, np.quantile(top, 0.95)), "95 % point of the largest"
j = k[right.argmax()]
print(f"The calm begins in {int(calm)}, quarter {int(calm % 1*4) + 1}.")
print(f"The usual distance falls from {size[:j].mean():.2f} "
      f"to {size[j:].mean():.2f} points.")
print(f"F = {F.max():.0f}, and the line for a search is {line:.1f}.")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
growth = 100*np.diff(np.log(d["realgdp"].to_numpy()))
size = abs(growth - growth.mean())
n = len(size)
k = np.arange(31, 172)

def all_F(x):
    x = x - x.mean(0)
    S = np.cumsum(x, axis=0)[k - 1]
    share = (k/n)[:, None]
    fall = S**2/(n*share*(1 - share))
    left = (x**2).sum(0) - fall
    return fall/(left/(n - 2))

F = all_F(size[:, None])[:, 0]
calm = when[k[F.argmax()]]
noise = np.random.default_rng(2).normal(size=(n, 4000))
line = np.quantile(all_F(noise).max(0), 0.95)
```

hint: The fall is `S**2/(k*(1 - k/n))`. With `share = k/n` that is `S**2/(n*share*(1 - share))`.
hint: `F` is the fall over `left/(n - 2)`, the variance that remains.
hint: `all_F(noise).max(0)` gives the largest F of each noise record. Take its 95 % point.
success: The distance from usual was cut in half in 1984, the year to which McConnell and Perez-Quiros had dated the calm in 2000 [@mcconnell2000].

=== numeric | coint-trends-length | A cycle in annual data
skills: coint.trend-cycle
minutes: 4
level: advanced

A colleague filters annual output with λ = 100 and reports a long cycle, "typical of this economy". Suppose the economy is a random walk. How many years long are the waves that this filter favours?

answer: 15
tol: 0.3
unit: years
hint: The length is 2π over the arc cosine of 1 − √(3/(4λ)).
explain: With λ = 100 the root is 0.0866 and the arc cosine of 0.9134 is 0.419. So 2π/0.419 = 15.0 years, and the economy had no say in it. Ravn and Uhlig derive 6.25 for annual data from the 1,600 for quarters [@ravn2002]. With that the waves would be 7.3 years long.

```python check
import numpy as np
root = np.sqrt(3/400)
assert round(root, 4) == 0.0866 and round(np.arccos(1 - root), 3) == 0.419
assert round(2*np.pi/np.arccos(1 - np.sqrt(3/25)), 1) == 7.3
answer = 2*np.pi/np.arccos(1 - root)
```

=== quiz | coint-trends-known | Two economists, one date
skills: coint.breaks
minutes: 4
level: advanced

Ada and Ben study 202 quarters of growth in a country that imports its oil. Both report a fall in the mean after the fourth quarter of 1973, with F = 6.1. Ada had chosen that quarter in advance, because the price of oil had just jumped. Ben tried 141 quarters and this one had the largest F. Suppose here that errors are independent. Who may reject a constant mean at the 5 % level?

- [ ] Both, since it is the same date, the same data and the same F. :: The number is the same, but it was drawn from two different laws: one F, and the largest of 141.
- [x] Ada only. :: Her line is 3.9 and Ben's is about 8.5. A searched F has to be larger to be news.
- [ ] Ben only, because he looked at all the evidence. :: Looking everywhere finds something everywhere. That is what the higher line pays for.
- [ ] Neither, because 6.1 is below 8.5. :: The line of 8.5 is for a date that was searched. Ada's was not.
hint: How often does the largest of 141 F's pass 3.9 when nothing broke?
explain: In more than a third of records without a break the largest F passes 3.9. Do ask Ada one question, though: would she have thought of 1973 without having seen what growth did afterwards? And real growth remembers, which lifts both lines.

=== truefalse | coint-trends-disguise | Noise that looks like a walk
skills: coint.breaks
minutes: 3
level: advanced

A hundred yearly values are pure noise around a mean, and the mean falls once, in the middle, by ten standard deviations. The Dickey–Fuller test with a constant will nearly always fail to reject a random walk.

answer: true
hint: How does this record look to someone who has not heard of the fall?
explain: In 4,000 simulated records it never rejects. The test compares a walk with one steady level, and this record has two. It has one surprise that stays, and the test takes it for a hundred.

```python check
import numpy as np
rng = np.random.default_rng(6)
x = rng.normal(size=(100, 4000))
x[50:] -= 10
d, lag = np.diff(x, axis=0), x[:-1]
d, lag = d - d.mean(0), lag - lag.mean(0)
b = (d*lag).sum(0)/(lag**2).sum(0)
s = np.sqrt(((d - b*lag)**2).sum(0)/97/(lag**2).sum(0))
assert np.mean(b/s < -2.89) == 0
```

=== case | coint-trends-gap | The gap in the minutes
skills: coint.trend-cycle, coint.breaks
minutes: 8
level: advanced

January 2008. A note to the rate committee says: "Output is 0.1 % below its trend, so the economy is not overheating." Two years later somebody repeats the calculation. The figures for output are the same.

| Output less trend, fourth quarter of 2007 | In 2008 | In 2010 |
|---|---|---|
| Hodrick–Prescott, 1,600 | −0.1 % | 2.0 % |
| Regression on two years ago | −0.1 % | 0.5 % |
| Hidden cycle, unrelated shocks | −1.1 % | 0.9 % |

Until then, the first method had changed its latest figure by 1.5 points within three years, in a typical quarter.

step: What was the sentence worth in 2008?
- [ ] It was the best estimate there was, so it should have been acted on. :: The best guess of an unknown can still be nearly worthless. The size of past revisions says how much it was worth.
- [ ] A lot, because two methods gave the same −0.1 %. :: They agreed by accident. The third said −1.1 %, and two years earlier the first two were half a point apart.
- [x] Very little, since such figures move by 1.5 points later. :: Then −0.1 cannot be told from 1.4. Both a cool and a hot economy lie within the usual revision.
explain: Before you use the last point of a filter, look at what became of its earlier last points.

step: The first row went from −0.1 to 2.0 though no figure for output changed. What happened?
- [ ] The economy had been overheating, and the new data revealed it. :: The new data are about 2008 and 2009. They say nothing new about 2007 except through the line drawn across it.
- [x] The recession pulled the smooth line down, and 2007 now stands above it. :: The trend for 2007 is drawn with the quarters that follow, and those were low.
- [ ] The later calculation must have used another smoothing number. :: The same 1,600 gives both figures. One had seen the future and the other had not.
explain: In the middle of a record the trend looks both ways. So every deep recession creates a boom before it.

step: What do you put in the next note?
- [ ] The same figure from a filter with a smaller λ, which hugs the data. :: That makes every gap small by construction. It answers another question.
- [ ] Nothing about the gap, since it cannot be known. :: It cannot be known exactly. A range and its record are still worth more than silence.
- [x] The range over methods, and how much each was revised. :: It shows what is known, and how badly. Unemployment and prices can testify beside it.
explain: Say what was assumed and how it has done before. A committee can work with "−0.1, give or take 1.5". It cannot work with a bare −0.1. And a method that looks back only has no revisions to show: say so, or it will seem the surest of all.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = 100*np.log(d["realgdp"].to_numpy())
def last(y):
    D = np.diff(np.eye(len(y)), 2, axis=0)
    return y - np.linalg.solve(np.eye(len(y)) + 1600*D.T @ D, y)
def two_years(y):
    X = np.column_stack([np.ones(len(y) - 11)] + [y[3 - j:len(y) - 8 - j] for j in range(4)])
    return (y[11:] - X @ np.linalg.lstsq(X, y[11:], rcond=None)[0])[-1]
early = y[:188]
assert d["year"][187] == 2005 and d["quarter"][187] == 4
assert abs(two_years(early) - last(early)[-1] - 0.5) < 0.05
ks = np.arange(40, 183)
moved = [last(y[:k + 1])[-1] - last(y[:k + 13])[k] for k in ks]
assert round(np.sqrt(np.mean(np.square(moved))), 1) == 1.5
```
