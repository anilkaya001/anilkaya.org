---
course: forecast
module: comparison
title: 6 · Is one forecast better?
summary: Tell skill from luck, a true model from a useful one, and see why the average of forecasters is so hard to beat.
---

=== read | forecast-comparison-idea | Better, or lucky?
skills: forecast.equal-accuracy
minutes: 10
level: advanced

For forty years two forecasters say what American inflation will be in the next quarter. The first takes the average of the last four quarters. The second fits a regression on the last four quarters and refits it every time. Both work on a rolling origin, so neither peeks.

| 159 quarters, 1970 to 2009 | Root of the mean squared error |
|---|---|
| Average of the last four quarters | 2.57 |
| Regression on the last four quarters | 2.61 |

The simple rule wins. Is it better, or was it lucky?

Suppose the lead is real and stays as large as it was. For how long would you have to watch before a test had a good chance to notice it? More than fourteen hundred years.

## One number a quarter

Forget the models. For each quarter write down what the first forecaster lost, minus what the second lost. That is one list of 159 numbers, $d_1, \dots, d_T$. If the two are equally good, its mean is zero. So the question is a $t$ test on one average, with a single difficulty: the numbers may remember each other. Diebold and Mariano made it a test in 1995, for any loss you care about [@diebold1995].

::: statement The Diebold–Mariano test
Let $d_t$ be the difference between the two losses in period $t$. Suppose it is stationary with autocovariances $\gamma_k$ that die out fast enough. If its mean is zero and $\omega^2 > 0$, then for large $T$

$$ {#eq:dm}
\begin{aligned}
\mathrm{DM} &= \frac{\bar d}{\sqrt{\hat\omega^2/T}} \;\dto\; \N(0,1), \\
\omega^2 &= \gamma_0 + 2\sum_{k\ge1}\gamma_k .
\end{aligned}
$$

If the forecasts reach $h$ periods ahead and are as good as they can be, $\gamma_k = 0$ from $k = h$ on. Then use $\hat\omega^2 = \hat\gamma_0 + 2\sum_{k=1}^{h-1}\hat\gamma_k$. In a short record multiply DM by

$$ {#eq:hln}
\sqrt{\frac{T + 1 - 2h + h(h-1)/T}{T}}
$$

and compare with a $t$ law with $T-1$ degrees of freedom [@harvey1997].
:::

For $h = 1$ this is the ordinary $t$ test on the mean of $d_t$. For $h = 4$ the errors of neighbouring forecasts share three quarters, and forgetting that is expensive. With 40 forecasts of the coming year from two equally good forecasters, a test without lags finds a winner in 26 % of records. With the lags it is 11 %, and with the factor 8 %.

::: proof Where the factor comes from
The variance of the average is $V = \frac1T\big[\gamma_0 + 2\sum_{k<h}(1-\tfrac kT)\gamma_k\big]$. The estimate replaces $\gamma_k$ by $\hat\gamma_k = \frac1T\sum_{t>k}(d_t-\bar d)(d_{t-k}-\bar d)$.

Deviations are taken from $\bar d$, and $\bar d$ leans towards the sample. So each product has mean about $\gamma_k - V$ and not $\gamma_k$. There are $T - k$ products in $\hat\gamma_k$, each divided by $T$. Collect what is missing:

$$
\begin{aligned}
\E[\hat V] &\approx V - \frac{V}{T^2}\Big[T + 2\sum_{k=1}^{h-1}(T-k)\Big] \\
&= V\cdot\frac{T + 1 - 2h + h(h-1)/T}{T}.
\end{aligned}
$$

The estimated variance is too small by this factor on average. Dividing by it repairs the mean, and [eq:hln] is its root.
:::

## A bad decade is one bad decade

More rivals join. "Smoothing" corrects its last forecast by a share of the last miss ([module 4](/lab/univariate-time-series-forecasting/#forecast-arima-guide)), and uses the share that has done best so far.

| Loser and winner | RMSE | t, no lags | t, eight lags |
|---|---|---|---|
| Regression, average of four | 2.61, 2.57 | 0.5 | 0.6 |
| Same as last quarter, smoothing | 2.94, 2.54 | 2.1 | 3.2 |
| Average of all the past, smoothing | 3.54, 2.54 | 4.1 | 2.2 |

Look at the last line. The gap is by far the largest, and its $t$ is cut in half by the lags. The average of all the past was too low for the whole of the seventies. Forty quarters of the same mistake are not forty pieces of evidence. The formula behind this is taught in [A year that is counted four times](/lab/ordinary-least-squares/#ols-robust-memory).

::: pitfall When the rule of h − 1 fails
For one-step forecasts the rule asks for no lags. It holds for forecasts that leave nothing behind. "Same as last quarter" leaves much behind. In the second line of the table $d_t$ alternates: its autocorrelation from one quarter to the next is −0.45. Lags therefore raise that $t$. Look at the autocorrelation of $d_t$ before you trust the rule.
:::

::: practice What to print
- Both errors, their difference with its standard error, and the number of lags you allowed.
- The running sum of $d_t$, so that a reader sees whether the lead was earned every year or in one. (A lead made in one single quarter has a $t$ of about 1, however large it is.) Giacomini and Rossi built tests on this path, for leads that come and go [@giacomini2010].
- For fewer than about fifty forecasts, the factor above. A newer answer lets the lags grow with the record and uses critical values made for them. It keeps its promise in small samples [@coroneo2020].
- Write: "The simple rule has the smaller error, by 0.20 (0.43) in squared points. The record cannot tell the two apart."
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data.iloc[1:]
y = d["infl"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
start = int(np.argmin(abs(when - 1970)))
def regression(t, lags):
    cols = [np.ones(t - lags)] + [y[lags-k:t-k] for k in range(1, lags+1)]
    b = np.linalg.lstsq(np.column_stack(cols), y[lags:t], rcond=None)[0]
    return b @ np.r_[1, [y[t-k] for k in range(1, lags+1)]]
rate = np.arange(1, 20)/20
level, paid, F = np.full(19, y[:4].mean()), np.zeros(19), []
for t in range(4, len(y)):
    if t >= start:
        F.append([y[t-4:t].mean(), regression(t, 4), y[t-1], y[:t].mean(),
                  level[paid.argmin()]])
    paid += (y[t] - level)**2
    level = level + rate*(y[t] - level)
E = y[start:, None] - np.array(F)
assert len(E) == 159
got = np.round(np.sqrt((E**2).mean(0)), 2)
assert list(got) == [2.57, 2.61, 2.94, 3.54, 2.54], got
def t_of(a, b, lags):
    q = E[:, a]**2 - E[:, b]**2
    u, n = q - q.mean(), len(q)
    v = u @ u/n + 2*sum((1 - k/(lags + 1))*(u[k:] @ u[:-k])/n
                        for k in range(1, lags + 1))
    return q.mean()/np.sqrt(v/n)*np.sqrt((n - 1)/n), q
told = [(1, 0, 0.5, 0.6), (2, 4, 2.1, 3.2), (3, 4, 4.1, 2.2)]
for a, b, none, eight in told:
    g = t_of(a, b, 0)[0], t_of(a, b, 8)[0]
    assert (round(g[0], 1), round(g[1], 1)) == (none, eight), g
q = t_of(2, 4, 0)[1]
assert round(np.corrcoef(q[1:], q[:-1])[0, 1], 2) == -0.45
q = t_of(1, 0, 0)[1]
years = ((1.96 + 0.8416)*q.std()/q.mean())**2/4
assert 1400 < years < 1460, years
assert round(q.mean(), 2) == 0.20
assert round(q.std(ddof=1)/np.sqrt(159), 2) == 0.43
rng = np.random.default_rng(1)
z = rng.normal(size=(20000, 43, 2))
z[..., 1] = 0.5*z[..., 0] + np.sqrt(0.75)*z[..., 1]
c = np.cumsum(np.concatenate([np.zeros((20000, 1, 2)), z], 1), 1)
e = c[:, 4:] - c[:, :-4]
q = e[..., 1]**2 - e[..., 0]**2
m = q.mean(1)
u = q - m[:, None]
v0 = (u**2).mean(1)
v = v0 + 2*sum((u[:, k:]*u[:, :-k]).sum(1)/40 for k in (1, 2, 3))
f = np.sqrt((40 + 1 - 8 + 12/40)/40)
from scipy.stats import t as student
v = np.where(v > 0, v, 1e-9)
found = [np.mean(abs(m)/np.sqrt(v0/40) > 1.96),
         np.mean(abs(m)/np.sqrt(v/40) > 1.96),
         np.mean(f*abs(m)/np.sqrt(v/40) > student.ppf(0.975, 39))]
assert np.allclose(found, [0.259, 0.114, 0.077], atol=0.008), found
# a lead made in one quarter, however large
one = np.zeros(159)
one[7] = 1e6
assert round(one.mean()/(one.std()/159**0.5), 2) == 1.0
```

=== interactive | forecast-comparison-dial | How long until you know?
skills: forecast.equal-accuracy
minutes: 6
level: advanced
param: edge | How much larger B's errors are, in % | 0 to 30 by 5 | 10
param: quarters | Quarters in the record | 20 to 400 by 20 | 160
param: ahead | How far ahead they forecast, in quarters | 1 to 8 by 1 | 1

A thousand records of two forecasters whose errors move together, with a correlation of 0.8. B's errors are larger by the edge you set. The hill shows the test statistics of all the records, split by what the test says.

Start with an edge of 10 %. How many quarters does it take until the test finds B out in 80 % of the records? Then set the edge to zero and the horizon to 8, and read the first line of the output.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(6)
edge, T, h = {{edge}}/100, int({{quarters}}), int({{ahead}})
records = 1000

z = rng.normal(size=(records, T + h - 1, 2))
z[..., 1] = 0.8*z[..., 0] + 0.6*z[..., 1]
# an error h steps ahead is the sum of h shocks
c = np.cumsum(np.concatenate([np.zeros((records, 1, 2)), z], 1), 1)
e = (c[:, h:] - c[:, :-h])/np.sqrt(h)
d = ((1 + edge)*e[..., 1])**2 - e[..., 0]**2

mean = d.mean(1)
u = d - mean[:, None]
plain = (u**2).mean(1)
full = plain.copy()
for k in range(1, h):
    full += 2*np.einsum("ij,ij->i", u[:, k:], u[:, :-k])/T
full = np.where(full > 0, full, plain)
factor = np.sqrt((T + 1 - 2*h + h*(h - 1)/T)/T)
naive = mean/np.sqrt(plain/T)
dm = factor*mean/np.sqrt(full/T)

lucky, careful = np.mean(abs(naive) > 1.96), np.mean(abs(dm) > 1.96)
print(f"without lags: a winner in {lucky:.0%} of records")
print(f"with lags and factor: in {careful:.0%}")

# bars of width 0.28, so that two of the edges fall on -1.96 and 1.96
far = np.ceil(max(8, np.median(dm) + 5)/0.28)
edges = 0.28*np.arange(-22, far + 1)
shown, called = np.clip(dm, edges[0], edges[-1]), abs(dm) > 1.96
plt.figure(figsize=(6, 3.7))
plt.hist(shown[called], bins=edges, color="C1", alpha=0.85,
         label="calls a winner")
plt.hist(shown[~called], bins=edges, color="C3", alpha=0.85,
         label="cannot tell")
plt.yticks([])
plt.xlabel("test statistic: B's loss minus A's, in standard errors")
plt.legend()
```

An edge of 10 % needs some 320 quarters, or 80 years. Few forecasters live that long, and few economies stay the same for that long. With no edge at all and a horizon of eight quarters, the test without lags still names a winner in about 40 % of the records.

=== code | forecast-comparison-race | Eight forecasters, forty years
skills: forecast.equal-accuracy
minutes: 13
level: advanced

Here is the whole race. Eight routines forecast next quarter's inflation from 1970 to 2009, and each one sees only the quarters before. The code prints their errors and tests seven of them against exponential smoothing.

The figure shows a running sum: what a rival has lost so far, minus what smoothing has lost. A line that climbs is a rival falling behind. Before you run it, say in which years the lines will move most.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# United States: inflation in % a year, each quarter from 1959 to 2009
d = sm.datasets.macrodata.load_pandas().data.iloc[1:]
y = d["infl"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
unemployment, bill = d["unemp"].to_numpy(), d["tbilrate"].to_numpy()

def regression(t, lags, x=None):
    # fitted on what was known before quarter t, then one step ahead
    cols = [np.ones(t - lags)]
    cols += [y[lags-k:t-k] for k in range(1, lags + 1)]
    now = [1.0] + [y[t-k] for k in range(1, lags + 1)]
    if x is not None:
        cols.append(x[lags-1:t-1])
        now.append(x[t-1])
    X = np.column_stack(cols)
    return np.linalg.lstsq(X, y[lags:t], rcond=None)[0] @ now

names = ["smoothing", "last quarter", "last four quarters",
         "all the past", "AR(1)", "AR(4)", "AR(4), unemployment",
         "AR(4), bill rate"]
start = int(np.argmin(abs(when - 1970)))
# smoothing: level = level + rate*(news); the rate that did best so far
rate = np.arange(1, 20)/20
level, paid, F = np.full(19, y[:4].mean()), np.zeros(19), []
for t in range(4, len(y)):
    if t >= start:
        # eight forecasts of quarter t, and none of them uses y[t]
        F.append([level[paid.argmin()], y[t-1], y[t-4:t].mean(),
                  y[:t].mean(), regression(t, 1), regression(t, 4),
                  regression(t, 4, unemployment), regression(t, 4, bill)])
    paid += (y[t] - level)**2
    level = level + rate*(y[t] - level)
F, came, when = np.array(F), y[start:], when[start:]
loss = (came[:, None] - F)**2

def dm(d, lags):
    n, u = len(d), d - d.mean()
    v = u @ u/n + 2*sum((1 - k/(lags + 1))*(u[k:] @ u[:-k])/n
                        for k in range(1, lags + 1))
    return d.mean()/np.sqrt(v/n)*np.sqrt((n - 1)/n)

plt.figure(figsize=(6, 3.7))
rmse = np.sqrt(loss.mean(0))
# the last two columns are t statistics against smoothing
print(f"{'t against smoothing:':20s} RMSE  no lags  eight")
print(f"{names[0]:20s}{rmse[0]:5.2f}")
for j in range(1, 8):
    lead = loss[:, j] - loss[:, 0]
    print(f"{names[j]:20s}{rmse[j]:5.2f}"
          f"{dm(lead, 0):9.2f}{dm(lead, 8):7.2f}")
    if j in (1, 2, 5):
        plt.plot(when, np.cumsum(lead), label=names[j])
plt.axhline(0, color="C3", lw=0.8)
plt.ylabel("lost so far, minus what smoothing lost")
plt.legend()
```

Two rivals can be sent home whichever way you count: "same as last quarter" and "all the past". AR(1) goes only if you allow for lags. The other four cannot be told from smoothing, not even after forty years.

Unemployment, the variable of the Phillips curve, does not help. Atkeson and Ohanian came to that verdict in 2001 for the models of their day. None was more accurate than saying that inflation over the next year will be what it was over the last [@atkeson2001].

Now look at the line of "same as last quarter". It does not climb a slope, it climbs in steps: 1982, 1986, 2005, 2008. In the last quarter of 2008 it jumps down. Prices fell at a rate of 8.8 %. Smoothing had said 2.2, "same as last quarter" had said −3.2. That single quarter pays back almost a quarter of all that it had lost in 39 years. Its $t$ without lags was 3.25 in September. In December it was 1.96. A quarter later it had lost almost all of that again, for it had said −8.8 once more.

```python check
assert len(came) == 159
got = [round(float(v), 2) for v in np.sqrt(loss.mean(0))]
assert got == [2.54, 2.94, 2.57, 3.54, 2.71, 2.61, 2.65, 2.68], got
def t_of(j, lags):
    return dm(loss[:, j] - loss[:, 0], lags)
assert all(t_of(j, lags) > 2 for j in (1, 3) for lags in (0, 4, 8))
assert t_of(4, 0) < 1.96 < t_of(4, 4) < t_of(4, 8)
assert all(t_of(j, lags) < 1.5 for j in (2, 5, 6, 7) for lags in (0, 4, 8))
k = int(np.argmin(abs(when - 2008.75)))
assert round(came[k], 1) == -8.8
assert list(np.round(F[k, :2], 1)) == [2.2, -3.2]
lead = loss[:, 1] - loss[:, 0]
assert 0.2 < -lead[k]/lead[:k].sum() < 0.27
assert round(dm(lead[:k], 0), 2) == 3.25
assert round(dm(lead[:k + 1], 0), 2) == 1.96
assert round(F[k + 1, 1], 1) == -8.8 and 0.9 < -lead[k + 1]/lead[k] < 1
```

=== read | forecast-comparison-nested | The truth can lose
skills: forecast.equal-accuracy
minutes: 11
level: advanced

Here is a simulated economy whose law is known. Four predictors truly move its growth. Together they explain 4 % of it.

Two forecasters compete for 160 quarters. The big one uses the right four predictors and learns their coefficients from the last 60 quarters. The small one has never heard of them, and forecasts the average of the last 60 quarters.

In about four records out of five, the one who is wrong about the world forecasts it better.

The truth has to be learned, and learning costs. Four coefficients, estimated from 60 quarters, bring more noise into the forecast than the 4 % take out.

::: statement What a bigger model pays
Let $f_1$ be the forecast of a small model and $f_2$ that of a model that contains it. Write $e_1 = y - f_1$ for the miss of the small one, and $\delta = f_2 - f_1$ for the way the big one points away from it. In every single period

$$ {#eq:lean}
e_1^2 - e_2^2 = 2\,e_1\delta - \delta^2 .
$$

If the small model is right and the extra predictors are useless, nothing known beforehand explains $e_1$, so $\E[e_1\delta] = 0$. Then the big model loses by $\E[\delta^2]$ on average. (If the small model has been estimated as well, both hold nearly.)

Take a linear model with $k$ extra predictors, learned from $n$ observations with errors of constant variance $\sigma^2$. If they truly explain a share $R^2$ of what the small model leaves, the big model gains about

$$ {#eq:pays}
\sigma^2\Big(\frac{R^2}{1-R^2} - \frac{k}{n}\Big).
$$
:::

So the predictors pay only if $R^2 > k/(k+n)$. For four predictors and 60 quarters that is 6 %.

::: proof Both lines
The miss of the big model is $e_2 = y - f_2 = e_1 - \delta$. Square it and subtract.

For the second, let the small model forecast zero and let $y = x'\beta + \varepsilon$, with $\Sigma$ the variance of $x$. The small model misses by $\sigma^2 + \beta'\Sigma\beta$ in mean square. The big one forecasts $x'\hat\beta$, and with a new $x$ it misses by

$$
\begin{aligned}
\sigma^2 + \E\big[(x'(\hat\beta-\beta))^2\big] &= \sigma^2 + \sigma^2\tr\big(\Sigma\,\E[(X'X)^{-1}]\big) \\
&\approx \sigma^2(1 + k/n),
\end{aligned}
$$

because $X'X$ is near $n\Sigma$. The difference is $\beta'\Sigma\beta - \sigma^2k/n$, and $\beta'\Sigma\beta/\sigma^2 = R^2/(1-R^2)$ by the definition of $R^2$.
:::

## Two questions that sound like one

**Should I use the big model?** Then compare the forecasts as they were made, estimation noise and all. That is the test of the first lesson. Giacomini and White give it a firm footing when every forecast learns from a window of fixed length [@giacomini2006].

**Do the predictors matter?** Then the noise of learning is beside the point. By [eq:lean] the average of $2e_1\delta$ is what remains when it is given back. Clark and West test whether this average is above zero, with an ordinary $t$ and the one-sided 1.645 [@clark2007]. In words: **does the small model's miss lean the way the big model pointed?**

| The four explain | The big one loses | First test: "use it" | Clark and West: "they matter" |
|---|---|---|---|
| 0 % | 99 % | 0 % | 4 % |
| 4 % | 79 % | 0 % | 40 % |
| 14 % | 11 % | 24 % | 97 % |

*Shares of 10,000 simulated records, both tests one-sided at 5 %.* Read the middle row twice. The predictors are real, a test finds them in four records of ten, and you should still not use them. Both answers are right.

::: aside Which null hypothesis?
The authors of these tests have argued about this for decades. Diebold wrote in 2015 that his test was meant to compare forecasts and not models. If the question is about a model, he says, tests on the full sample are simpler and more compelling [@diebold2015].

Clark and West defend trials on past forecasts as a way to test a model, after a correction. Giacomini and White test the forecasting method, with its window and its noise, because that is what you will use tomorrow. What decides is your question. Write it down before the number appears.
:::

::: pitfall A test that cannot say yes
Run the plain test on a model and a smaller one inside it, and find $p = 0.4$. "So the predictor has no value." In the middle row above, that test says yes in 3 records of 1,000. It was never going to find anything.
:::

::: practice Before you add a predictor
- Compute $k/(k+n)$. If you do not believe the predictors explain that much, they cannot pay yet.
- Report both numbers, the change in squared error and Clark and West's $t$, and say which question each one answers.
- A predictor that is real and too dear to learn can be [shrunk](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) instead of dropped.
:::

```python check
import numpy as np
def world(beta, records, seed, k=4, n=60, T=160):
    rng, out = np.random.default_rng(seed), []
    for _ in range(records):
        X = np.column_stack([np.ones(n + T), rng.normal(size=(n + T, k))])
        y = beta*X[:, 1:].sum(1) + rng.normal(size=n + T)
        A = np.cumsum(X[:, :, None]*X[:, None, :], 0)
        c = np.cumsum(X*y[:, None], 0)
        A = np.concatenate([np.zeros((1, k + 1, k + 1)), A])
        c = np.concatenate([np.zeros((1, k + 1)), c])
        A, c = A[n:n + T] - A[:T], c[n:n + T] - c[:T]
        b = np.linalg.solve(A, c[:, :, None])[:, :, 0]
        f1, f2 = c[:, 0]/n, (X[n:]*b).sum(1)
        e, g = y[n:] - f1, f2 - f1
        t = lambda v: v.mean()/(v.std(ddof=1)/np.sqrt(T))
        d = 2*e*g - g*g
        assert np.allclose(d, e**2 - (y[n:] - f2)**2)
        out.append((d.mean() < 0, t(d) > 1.645, t(2*e*g) > 1.645, d.mean()))
    return np.mean(out, 0)
for beta, told in ((0.0, (0.99, 0.0, 0.04)), (0.1, (0.79, 0.003, 0.40)),
                   (0.2, (0.11, 0.24, 0.97))):
    got = world(beta, 700, 4)
    assert np.all(abs(got[:3] - told) < [0.035, 0.04, 0.045]), (beta, got)
assert round(100*4*0.01/1.04) == 4 and round(100*4*0.04/1.16) == 14
assert 6 < 100*4/64 < 6.5
```

=== codechallenge | forecast-comparison-lean | Does the miss lean?
skills: forecast.equal-accuracy
minutes: 13
level: advanced

Does the three-month bill rate know anything about American growth? The small model uses last quarter's growth, the big one adds the bill rate. Both learn from the last 40 quarters and forecast the next one, from 1970 to 2009. That part is written.

Write `lean(y, small, big)`: the $t$ statistic of the average of $2e_1\delta$, where $e_1$ is the small model's miss and $\delta$ the difference between the two forecasts. The tests then apply it before 1985 and after.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
growth = 400*np.log(d["realgdp"]).diff().to_numpy()[1:]
bill = d["tbilrate"].to_numpy()[1:]

def forecast(t, window, with_bill):
    s = np.arange(max(1, t - window), t)
    X = np.column_stack([np.ones(len(s)), growth[s-1], bill[s-1]])
    now = np.array([1, growth[t-1], bill[t-1]])
    k = 3 if with_bill else 2
    b = np.linalg.lstsq(X[:, :k], growth[s], rcond=None)[0]
    return b @ now[:k]

quarters = np.arange(np.argmin(abs(when - 1970)), len(growth))
y, when = growth[quarters], when[quarters]
small = np.array([forecast(t, 40, False) for t in quarters])
big = np.array([forecast(t, 40, True) for t in quarters])

def lean(y, small, big):
    # twice the miss times the pointer
    product = ...
    # its average, over its standard error
    return ...

answer = lean(y, small, big)
```

```python tests
rng = np.random.default_rng(1)
a, b, c = rng.normal(size=(3, 50))
p = 2*(a - b)*(c - b)
right = p.mean()/(p.std(ddof=1)/np.sqrt(50))
assert np.isclose(lean(a, b, c), right, rtol=0.03), \
    "the average of 2(y - small)(big - small), over its standard error"
assert np.isclose(answer, 2.41, atol=0.06), f"not {answer:.2f}"
parts = {"1970 to 2009": when > 0, "1970 to 1984": when < 1985,
         "1985 to 2009": when >= 1985}
print(f"{'':12s}{'RMSE, with/without':>20s}{'lean t':>9s}")
for name, part in parts.items():
    ratio = np.mean((y - big)[part]**2)/np.mean((y - small)[part]**2)
    t = lean(y[part], small[part], big[part])
    print(f"{name:12s}{np.sqrt(ratio):20.3f}{t:9.1f}")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
growth = 400*np.log(d["realgdp"]).diff().to_numpy()[1:]
bill = d["tbilrate"].to_numpy()[1:]

def forecast(t, window, with_bill):
    s = np.arange(max(1, t - window), t)
    X = np.column_stack([np.ones(len(s)), growth[s-1], bill[s-1]])
    now = np.array([1, growth[t-1], bill[t-1]])
    k = 3 if with_bill else 2
    b = np.linalg.lstsq(X[:, :k], growth[s], rcond=None)[0]
    return b @ now[:k]

quarters = np.arange(np.argmin(abs(when - 1970)), len(growth))
y, when = growth[quarters], when[quarters]
small = np.array([forecast(t, 40, False) for t in quarters])
big = np.array([forecast(t, 40, True) for t in quarters])

def lean(y, small, big):
    product = 2*(y - small)*(big - small)
    return product.mean()/(product.std(ddof=1)/np.sqrt(len(y)))

answer = lean(y, small, big)
```

hint: The miss is `y - small`, the pointer is `big - small`.
hint: The standard error of an average is `product.std(ddof=1)/np.sqrt(len(product))`.
success: The rate pointed the right way until 1985, and it never paid. Twelve quarters decide that: leave 1980 to 1982 out of the count, and its forecasts are 1.5 % better. The window was a choice, too: with 60 quarters the t statistic falls to 1.9.

```python check
def pays(keep):
    a, b = (y - big)[keep]**2, (y - small)[keep]**2
    return np.sqrt(a.mean()/b.mean())
calm = (when < 1980) | (when >= 1983)
assert (~calm).sum() == 12 and round(100*(1 - pays(calm)), 1) == 1.5
assert min(pays(when > 0), pays(when < 1985), pays(when >= 1985)) > 1
wide = [np.array([forecast(t, 60, k) for t in quarters]) for k in (False, True)]
assert round(lean(y, *wide), 1) == 1.9
```

=== read | forecast-comparison-average | Why the average wins
skills: forecast.combination
minutes: 11
level: advanced

Let a ninth forecaster join the race, one who knows nothing about inflation. The ninth takes the eight numbers on the table and writes down their average. The worst of the eight counts as much as the best.

| 159 quarters of inflation | Root of the mean squared error |
|---|---|
| The worst of the eight, the average of all the past | 3.54 |
| A typical one | 2.80 |
| The best of the eight, smoothing | 2.54 |
| The average of the eight forecasts | 2.51 |

The average beats all eight. And it is hard to improve on. Follow whoever has the best record so far, and after twenty quarters of learning you get 2.64 against 2.50. Compute the best weights from all past errors, and you get 2.71.

::: statement Three facts about averages
**The crowd and its typical member.** For any forecasts $f_1, \dots, f_m$ with average $\bar f$ and any outcome $y$

$$ {#eq:crowd}
(\bar f - y)^2 = \frac1m\sum_{i=1}^m (f_i - y)^2 - \frac1m\sum_{i=1}^m (f_i - \bar f)^2 .
$$

**The better of two.** Let two unbiased forecasts have errors with standard deviations $\sigma_1 \le \sigma_2$ and correlation $\rho$. Their average beats the better one if and only if

$$ {#eq:two}
\frac{\sigma_2}{\sigma_1} < \sqrt{\rho^2 + 3} - \rho .
$$

**The price of weights.** Let $w$ be the best weight on the second forecast, $v^2$ the variance it leaves, and $c^2$ the variance of the difference between the two errors. Learning $w$ from $T$ periods costs about $v^2/T$. Equal weights cost $(w - \tfrac12)^2c^2$. So learning pays only after

$$ {#eq:wait}
T > \frac{v^2}{(w-\frac12)^2\,c^2} \quad\text{periods.}
$$
:::

The first fact is arithmetic, with no assumption behind it. The average misses less than its members typically do, by exactly as much as they disagree. In the race that reads $7.84 - 1.56 = 6.28$. **A crowd is as good as its members, plus their quarrel.**

::: proof All three
*The crowd.* Write $f_i - y = (f_i - \bar f) + (\bar f - y)$, square and average over $i$. The cross term has the factor $\sum_i(f_i - \bar f) = 0$.

*Two forecasts.* The average has error variance $\tfrac14(\sigma_1^2 + \sigma_2^2 + 2\rho\sigma_1\sigma_2)$. This is below $\sigma_1^2$ when $r = \sigma_2/\sigma_1$ satisfies $r^2 + 2\rho r - 3 < 0$. The positive root is $\sqrt{\rho^2+3} - \rho$.

*Weights.* The combined error is $e_1 - w(e_1 - e_2)$. So the best $w$ is the slope of a regression of $e_1$ on $e_1 - e_2$, and $v^2$ is its residual variance. A slope learned from $T$ periods misses by a variance of $v^2/(Tc^2)$, and that miss is multiplied by $e_1 - e_2$, whose variance is $c^2$. Together $v^2/T$. Any other weight $w'$ costs $(w - w')^2c^2$.
:::

Put numbers into the second fact. With a correlation of 0.5 the worse of two may be 30 % worse than the better, and the average still wins. With 0.95 it may be only 2.5 % worse.

Now the third. Let the second forecaster be 10 % worse than the first, with a correlation of 0.8. The best weight on the second is 0.27, not a half. You need 40 quarters before learning that number is worth more than ignoring it. With eight forecasters there are seven weights to learn.

::: aside A puzzle of forty years
Bates and Granger combined two sets of forecasts of airline passengers in 1969, with weights taken from past errors [@bates1969]. Clever weights became a field. Yet in study after study the plain average won. Stock and Watson found it again in seven countries: the best combinations were those least sensitive to who had done well lately [@stock2004]. Smith and Wallis explained the puzzle in 2009 with the error of the estimated weights, which is the third fact above [@smith2009].
:::

::: pitfall Clones vote twice
Two of the eight are regressions that differ by one variable, and their errors correlate at 0.99. Add five more like them, and the crowd becomes one opinion with seven votes. What all share cannot be averaged away either. In the last quarter of 2008 prices fell at a rate of 8.8 %. All eight had said more, and their average was off by 10.8 points.
:::

::: practice Before you choose a winner
- Put the plain average into every table of rivals. It is the benchmark that hurts.
- Invite forecasters who err for different reasons, rather than ten versions of one.
- If you do estimate weights, pull them towards equal ones, more strongly the shorter the record.
- Drop a member only when you can say why it will go on being bad.
:::

Forecasting contests tell the same story. In the fourth of a famous series, in 2018, 12 of the 17 most accurate methods were combinations. None of the six entries of pure machine learning beat the plain combination that served as the benchmark. The surprise was a hybrid of both worlds, close to 10 % better than that benchmark [@makridakis2018].

A recent review covers half a century of this literature [@wang2023]. The same arithmetic stands behind [averaging over models](/lab/bayesian-econometrics/#bayes-regression-average).

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data.iloc[1:]
y = d["infl"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
u, bill = d["unemp"].to_numpy(), d["tbilrate"].to_numpy()
start = int(np.argmin(abs(when - 1970)))
def regression(t, lags, x=None):
    cols = [np.ones(t - lags)] + [y[lags-k:t-k] for k in range(1, lags+1)]
    now = [1.0] + [y[t-k] for k in range(1, lags+1)]
    if x is not None:
        cols.append(x[lags-1:t-1])
        now.append(x[t-1])
    b = np.linalg.lstsq(np.column_stack(cols), y[lags:t], rcond=None)[0]
    return b @ now
rate = np.arange(1, 20)/20
level, paid, F = np.full(19, y[:4].mean()), np.zeros(19), []
for t in range(4, len(y)):
    if t >= start:
        F.append([level[paid.argmin()], y[t-1], y[t-4:t].mean(),
                  y[:t].mean(), regression(t, 1), regression(t, 4),
                  regression(t, 4, u), regression(t, 4, bill)])
    paid += (y[t] - level)**2
    level = level + rate*(y[t] - level)
F, came = np.array(F), y[start:]
E = came[:, None] - F
rms = lambda e: round(float(np.sqrt(np.mean(np.square(e)))), 2)
each = np.sqrt((E**2).mean(0))
assert (rms(E.mean(1)), round(each.min(), 2), round(each.max(), 2)) == (2.51, 2.54, 3.54)
assert E.mean(1).std() < 9 and rms(E) == 2.8 and each.argmin() == 0
parts = (E**2).mean(), F.var(1).mean(), (E.mean(1)**2).mean()
assert tuple(np.round(parts, 2)) == (7.84, 1.56, 6.28)
assert np.isclose(parts[0] - parts[1], parts[2])
leader, best = [], []
for t in range(20, 159):
    past = E[:t]
    leader.append(E[t, (past**2).mean(0).argmin()])
    w = np.linalg.solve(past.T @ past, np.ones(8))
    best.append(E[t] @ w/w.sum())
assert (rms(E[20:].mean(1)), rms(leader), rms(best)) == (2.5, 2.64, 2.71)
assert round(np.corrcoef(E.T)[5, 6], 2) == 0.99
k = int(np.argmin(abs(when[start:] - 2008.75)))
assert round(-E[k].mean(), 1) == 10.8 and (E[k] < 0).all()
cut = lambda r: np.sqrt(r*r + 3) - r
assert round(cut(0.5), 1) == 1.3 and round(cut(0.95), 3) == 1.025
s1, s2, r = 1, 1.1, 0.8
c2 = s1**2 + s2**2 - 2*r*s1*s2
w = (s1**2 - r*s1*s2)/c2
v2 = s1**2*s2**2*(1 - r*r)/c2
assert round(w, 2) == 0.27 and 39 < v2/((w - 0.5)**2*c2) < 40
```

=== code | forecast-comparison-set | The set that holds the best
skills: forecast.equal-accuracy, forecast.combination
minutes: 14
level: advanced

Smoothing was put to the test because it came first. But the winner of a race is always partly lucky, and White showed how much of a victory is luck when many compete [@white2000]. Hansen, Lunde and Nason turn the question round. Do not ask who is the best. Ask who might be [@hansen2011].

::: statement The model confidence set
Start with all rivals. Test whether all that are left have the same expected loss, with the largest $t$ among their pairs. If the test rejects at 5 %, send home the one with the worst $t$, and test again. Stop at the first test that does not reject.

In large samples the ones that are left include the best with a chance of 95 % or more.
:::

::: proof Why many tests cost nothing here
Follow the procedure to the moment when a best one is first sent home. If a worse one had still been in the set, the worst $t$ would have belonged to it, in large samples. So all that were left were equally good. Then the test rejected a true hypothesis, which happens in at most 5 % of samples. The procedure stops at the first test that does not reject, so there is only one such moment.
:::

How large is the largest $t$ among nine rivals when all are equally good? No table says, so a bootstrap does. It redraws the record in blocks of eight quarters, all rivals together. That keeps the memory and the shocks they share.

The plain average is the ninth rival. How many of the nine will be left?

```python
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data.iloc[1:]
y = d["infl"].to_numpy()
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
unemployment, bill = d["unemp"].to_numpy(), d["tbilrate"].to_numpy()

def regression(t, lags, x=None):
    cols = [np.ones(t - lags)]
    cols += [y[lags-k:t-k] for k in range(1, lags + 1)]
    now = [1.0] + [y[t-k] for k in range(1, lags + 1)]
    if x is not None:
        cols.append(x[lags-1:t-1])
        now.append(x[t-1])
    X = np.column_stack(cols)
    return np.linalg.lstsq(X, y[lags:t], rcond=None)[0] @ now

# the race of the eight, as before, and their average
names = ["smoothing", "last quarter", "last four quarters",
         "all the past", "AR(1)", "AR(4)", "AR(4), unemployment",
         "AR(4), bill rate", "average of the eight"]
start = int(np.argmin(abs(when - 1970)))
rate = np.arange(1, 20)/20
level, paid, F = np.full(19, y[:4].mean()), np.zeros(19), []
for t in range(4, len(y)):
    if t >= start:
        F.append([level[paid.argmin()], y[t-1], y[t-4:t].mean(),
                  y[:t].mean(), regression(t, 1), regression(t, 4),
                  regression(t, 4, unemployment), regression(t, 4, bill)])
    paid += (y[t] - level)**2
    level = level + rate*(y[t] - level)
F = np.array(F)
F = np.column_stack([F, F.mean(1)])
loss = (y[start:, None] - F)**2

# from here on it is new: the record, redrawn 2,000 times in blocks
rng = np.random.default_rng(1)
T, m, block = *loss.shape, 8
first = rng.integers(0, T, size=(2000, T//block + 1, 1))
rows = ((first + np.arange(block)) % T).reshape(2000, -1)[:, :T]
# the average loss of every rival in every redrawn record
again = loss[rows].mean(1)

def pairs(a):
    return a[..., :, None] - a[..., None, :]

gap = pairs(loss.mean(0))
# what chance alone does to a gap
noise = pairs(again) - gap
se = np.sqrt((noise**2).mean(0)) + np.eye(m)

left, p_so_far = list(range(m)), 0.0
print("p-value  sent home     RMSE")
while len(left) > 1:
    i = np.ix_(left, left)
    t = gap[i]/se[i]
    chance = np.abs(noise[:, left][:, :, left]/se[i]).max((1, 2))
    p_so_far = max(p_so_far, np.mean(chance >= t.max()))
    out = left[int(t.max(1).argmax())]
    print(f"{p_so_far:6.2f}   {names[out]:22s}"
          f"{np.sqrt(loss[:, out].mean()):.2f}")
    left.remove(out)
print(f"        {names[left[0]]:22s}"
      f"{np.sqrt(loss[:, left[0]].mean()):.2f}")
```

Read the list from the top and stop at the first p-value above 0.05. Only "same as last quarter" is sent home. Eight of nine may still be the best, after forty years.

Two things deserve a second look. "All the past" has the largest error of all, and it stays. Its bad years came in one long wave, so the evidence against it is thin. And the average of the eight is the last one standing. The set does not say that it is the best. It says that nobody has shown the opposite.

Now set `block` to 1 and run it again. "All the past" is the first to go, with a p-value that prints as 0.00. Redrawing single quarters cuts its wave into pieces, and each piece passes for fresh evidence. A block must be longer than the memory of the losses. With 4 or 12 quarters the verdict stands, but only just. With 16 the AR(1) has to leave as well, at 0.04. So say how long your blocks are, and show what another length does.

A set of eight is not a failure of the method. Hansen, Lunde and Nason compare it with a confidence interval: poor data give a long one. The paper offers a second statistic, which compares each rival with the average of all. With that one nobody goes home here at 5 %.

```python check
assert (T, m) == (159, 9)
def run(blocks, seed):
    rng = np.random.default_rng(seed)
    f = rng.integers(0, T, size=(2000, T//blocks + 1, 1))
    r = ((f + np.arange(blocks)) % T).reshape(2000, -1)[:, :T]
    a = loss[r].mean(1)
    noise, left, p, out = pairs(a) - gap, list(range(m)), 0.0, []
    se = np.sqrt((noise**2).mean(0)) + np.eye(m)
    while len(left) > 1:
        i = np.ix_(left, left)
        t = gap[i]/se[i]
        c = np.abs(noise[:, left][:, :, left]/se[i]).max((1, 2))
        p = max(p, np.mean(c >= t.max()))
        j = left[int(t.max(1).argmax())]
        out.append((j, p))
        left.remove(j)
    bar, b = loss.mean(0), a
    d = bar - bar.mean()
    e = b - b.mean(1, keepdims=True) - d
    s = np.sqrt((e**2).mean(0))
    return out, np.mean((e/s).max(1) >= (d/s).max()), left
for blocks in (4, 8, 12):
    out, other, last = run(blocks, 1)
    assert out[0][0] == 1 and out[0][1] < 0.05 < out[1][1], (blocks, out)
    assert other > 0.05 and last == [8], (blocks, other, last)
# single quarters send "all the past" home first; long blocks the AR(1) too
torn, long = run(1, 1)[0], run(16, 1)[0]
assert torn[0][0] == 3 and torn[0][1] < 0.005, torn
assert [j for j, _ in long[:2]] == [1, 4] and 0.05 < long[2][1]
assert round(long[1][1], 2) == 0.04, long
```

=== quiz | forecast-comparison-overlap | A year ahead, every quarter
skills: forecast.equal-accuracy
minutes: 3
level: advanced

Two banks forecast inflation over the coming year, and they do so every quarter. After 60 forecasts a report says: "Bank A is better, $t = 2.4$." The $t$ was computed as if the 60 differences in loss were independent. What is your first remark?

- [ ] A record of 60 needs the $t$ law and not the normal. :: True, and it moves the cut from 1.96 to 2.00. That is not where the trouble lies.
- [ ] Squared errors are not normal, so no $t$ can be computed. :: The average of 60 of them is near normal. The test never needed normal losses.
- [x] Neighbouring forecasts share three quarters, so $t$ is too large. :: The errors overlap. The standard error must allow for three lags at least.
- [ ] The better bank may only have been lucky in choosing its loss function. :: Loss was fixed for both. The question is how much 60 overlapping forecasts weigh.
hint: Which quarters do the forecasts of March and of June share?
explain: Sixty overlapping forecasts of a year hold about fifteen separate years. A test without lags finds a winner in about a quarter of the records in which there is none.

=== numeric | forecast-comparison-two | The average of two
skills: forecast.combination
minutes: 4
level: advanced

Two unbiased forecasters have errors with standard deviations of 2.0 and 2.4 points and a correlation of 0.5. What is the standard deviation of the error of their plain average?

answer: 1.91
tol: 0.015
hint: Take a quarter of the variance of the sum.
explain: A quarter of 4.00 + 5.76 + 2 × 0.5 × 2.0 × 2.4 is 3.64, and its root is 1.91. The second forecaster is 20 % worse, and the average still beats the first.

```python check
answer = (0.25*(2.0**2 + 2.4**2 + 2*0.5*2.0*2.4))**0.5
```

=== multi | forecast-comparison-both | Two tests, one predictor
skills: forecast.equal-accuracy
minutes: 4
level: advanced

A sales model is tried with and without the price of the competitor, on a rolling window of 50 weeks. With the price the mean squared error is 2 % larger. The test of Clark and West gives $t = 2.6$. Which statements hold? Choose every one that does.

- [x] The competitor's price carries information about sales. :: The small model's misses lean the way the price points, which chance rarely does.
- [x] In this record, the forecasts were better without it. :: That is what the larger error says about the forecasts as they were made.
- [ ] One of the two results must be a mistake. :: They answer two questions: does it matter, and does it pay.
- [ ] The price should never be used. :: A longer window or a shrunken coefficient may make it pay.
hint: One number is about the world, the other about a routine that learns.
explain: Real and useful are different things. What lies between them is the price of learning a coefficient.

=== case | forecast-comparison-forty | The best of forty
skills: forecast.equal-accuracy, forecast.combination
minutes: 9
level: advanced

A power company needs a forecast of tomorrow's demand. A consultant tried forty models on the last 120 days and reports the winner. "Model 23 beats the rule in use, same day last week, with $t = 2.3$ and $p = 0.02$."

| | RMSE, megawatts | t against the rule in use |
|---|---|---|
| Rule in use | 412 | |
| Model 23, the best of forty | 371 | 2.3 |
| Median of the forty models | 415 | −0.1 |

step: What do you make of the p-value?
- [x] It belongs to one model chosen beforehand. :: This one was picked from forty, because its $t$ was large. With forty independent models of no value, the best one passes 2.3 in about a third of all cases.
- [ ] It is small enough: 2 in 100 is rare. :: Rare for one draw. The largest of forty draws is another matter.
- [ ] It should be doubled, because the test has two sides. :: The other side is not the problem. The other 39 models are.
- [ ] It is wrong because demand is not normal. :: The test compares averages of 120 losses and does not need normal demand.
explain: For one useless model the chance of $t > 2.3$ is 1.1 %. For the best of forty independent ones it is $1 - 0.9893^{40}$, about 35 %.

step: You ask for the model confidence set at 95 %. It holds 27 of the 40 models, and the rule in use. What does that say?
- [ ] That the method failed, since it does not name a winner. :: It says what 120 days can tell, and that is little.
- [x] That 120 days cannot rule out the old rule as the best. :: The rule is still in the set that holds the best.
- [ ] That the 27 are equally good. :: They cannot be told apart yet. That is a statement about the record, not about the models.
explain: The set shrinks as the record grows. After three more months it may be shorter.

step: The company must decide today. What do you suggest?
- [ ] Take model 23: something must be chosen today. :: Its lead is largely the luck of being picked.
- [ ] Wait for another year of data, until the test is decisive. :: At a lead of this size that may take years, and power is needed tomorrow.
- [ ] Try another forty models and test only the best of them. :: That makes the winner luckier and not better.
- [x] Use the average of the models in the set. :: It never misses by more than its members typically do. File every forecast, and the record will settle the question later.
explain: You can act well without knowing who is best. Average now, record everything, and look again.

```python check
import numpy as np
from scipy.stats import norm
one = norm.sf(2.3)
assert round(100*one, 1) == 1.1
assert 0.33 < 1 - (1 - one)**40 < 0.36
assert abs(2*norm.sf(2.3) - 0.02) < 0.002
```
