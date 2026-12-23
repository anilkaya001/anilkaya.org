---
course: var
module: var-estimation-lag-selection
title: 2 · Estimation and lags
summary: Why three ordinary regressions are enough, what each further lag costs, and what a lag too few does to the answer.
---

=== read | var-estimation-lag-selection-01 | How far back must you look?
skills: var.var-lag-selection, var.var-estimation
minutes: 10
level: advanced
figure: var/band

Every quarter you look further back costs the American system nine more numbers. With six lags there are 57 coefficients, and 202 quarters to pay for them. Look back too little, and the answer may be wrong. Look back too far, and it may be noise.

## The easy part

Once the lags are chosen, nothing new is needed. Each equation is an ordinary regression. In a long record of a stable system its usual standard errors hold too, as long as all quarters are equally wild.

::: statement Three regressions are enough
Write a VAR with $k$ series and $p$ lags as $Y = XB + U$. One column of $Y$ is one series, and every row of $X$ holds the constant and all lags. Let the surprises of every period have the same variance $\Sigma$, which has an inverse, and be unrelated over time. Then the estimator that knows and uses $\Sigma$ gives exactly the same numbers as least squares, one equation at a time:

$$
\hat B = (X'X)^{-1}X'Y.
$$
:::

::: proof Why Σ drops out
Stack the $k$ equations into one long regression: $\vec Y = (I \otimes X)\vec B + \vec U$, with $\Var(\vec U) = \Sigma \otimes I$. (Here $\vec$ writes the columns of a matrix below each other, and $I \otimes X$ holds $X$ once for each equation, down its diagonal.) Generalised least squares weights by the inverse, $\Sigma^{-1} \otimes I$, and is

$$
\big(\Sigma^{-1} \otimes X'X\big)^{-1}\big(\Sigma^{-1} \otimes X'\big)\vec Y = \big(I \otimes (X'X)^{-1}X'\big)\vec Y.
$$

The two $\Sigma^{-1}$ meet and cancel. What is left is least squares in every column. If one equation had other regressors, $X'X$ would differ between the blocks, and the two would no longer cancel. For that case Zellner showed in 1962 what the correlated surprises are worth [@zellner1962].
:::

The residuals still belong together. Keep their covariance $\hat\Sigma$, because [module 3](/lab/vector-autoregression/#var-irf-fevd-01) lives on it.

## The hard part

How much does each further lag improve the fit? Measure it by the rise of twice the log-likelihood, and compare it with the price that three well-known rules ask.

| Lag added | Gain | Price at AIC | Price at HQ | Price at BIC |
|---|---|---|---|---|
| second | 44.0 | 18 | 30 | 47.5 |
| third | 43.5 | 18 | 30 | 47.5 |
| fourth | 14.1 | 18 | 30 | 47.5 |
| fifth | 17.3 | 18 | 30 | 47.5 |
| sixth | 30.4 | 18 | 30 | 47.5 |

A useless lag gains about nine, one for each coefficient. The second lag gains 44. Chance does that less than once in half a million records. Yet BIC asks for 47.5 and stops at one lag. HQ takes three. AIC takes all six, because the last three gain 61.8 together and cost 54. It stays with six when it may take sixteen.

::: statement What the rules promise
Fit every order on the same $T$ periods and choose the $p$ that makes smallest

$$ {#eq:rule}
\log\det\hat\Sigma_p + \frac{c_T}{T}\,p\,k^2,
$$

where $\hat\Sigma_p$ is the covariance of the residuals, and $c_T$ is 2 for AIC, $2\log\log T$ for HQ and $\log T$ for BIC. (With normal surprises, twice the log-likelihood is $-T\log\det\hat\Sigma_p$ plus a constant.) Let the system be stable, its surprises independent and all of one law, and its true order finite and among those tried. As $T$ grows, no rule stops short of it. BIC and HQ find it with a chance that goes to one. AIC does not: compared with the truth, one lag too many wins with the chance that a $\chi^2$ with $k^2$ degrees of freedom exceeds $2k^2$. That is 16 % for one series, 9 % for two and 3.5 % for three.
:::

::: proof Two kinds of mistake
By [eq:rule] one more lag wins when its gain, $T(\log\det\hat\Sigma_{p} - \log\det\hat\Sigma_{p+1})$, exceeds $c_T k^2$.

**A lag that is needed.** Leaving it out raises $\log\det\Sigma$ by a fixed amount, so its gain grows like $T$. Every one of the three prices grows more slowly, and the lag is taken in the end.

**A lag that is not.** Its gain is a [likelihood ratio](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-three) for $k^2$ true zeros, so it tends to a $\chi^2$ with $k^2$ degrees of freedom. It does not grow. A price that grows without limit is exceeded with a chance that goes to zero. The price of AIC stays at $2k^2$, and the chance stays too.
:::

HQ is the rule of Hannan and Quinn. Among the rules that find the truth in the end, it stops short less often [@hannan1979]. BIC is Schwarz's [@schwarz1978].

## What it costs to be short

So BIC is right in the end. The question is what happens before the end. Let the bill rate jump by one point more than the past explains, in a quarter in which growth and inflation hold no surprise. Ask both models about the price level. (Inflation is an annual rate, so the level is the sum of its responses, divided by four.)

| Price level after | One lag (BIC) | Six lags (AIC) |
|---|---|---|
| a year | +0.4 % | +0.3 % |
| five years | +1.7 % | −0.2 % |
| 90 % interval, five years | 0.1 to 2.4 | −1.7 to 1.2 |

A year ahead they agree. Five years ahead the short model says that prices are higher, and its whole interval lies above zero. The long one has no idea. **The short model is not only different, it is sure.**

Where does such an interval come from? The picture makes one for an invented economy. It draws the surprises again, replays the history and fits it anew, a thousand times.

::: pitfall The right order and the wrong answer
Build a world in which the six-lag system is the truth, and draw 300 records of 202 quarters from it. BIC finds the six lags in hardly any of them, AIC in 91 %. For the price level after five years BIC's answer is off by 1.3 points, typically, and AIC's by 0.8. For the price level after one year both are off by 0.2.

A rule can be right in the limit and stop too early in every record you will ever own.
:::

::: practice Let the question choose
- Few lags serve a forecast for next quarter. A response years ahead needs many.
- Show the answer for several orders, not only for the winner.
- Ask whether the surprises are surprises. With one lag, inflation's has a correlation of 0.30 with its own of three quarters before. Chance stays below 0.14 in nineteen records of twenty. With six lags it is −0.01.
- Know what is contested. In simulations of quarterly systems Ivanov and Kilian found HQ the most accurate for responses, and BIC below 120 quarters [@ivanov2005]. A guide of 2025 asks for long lags whenever the aim is to show what the data can say about a response [@montielolea2025]. [Module 6](/lab/vector-autoregression/#var-projections-noise) weighs the two.
- There is a third way: keep many lags, and tell the system that distant ones hardly matter. [Module 7](/lab/vector-autoregression/#var-bayesian-idea) does it with data that never existed.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
assert 3*(1 + 3*6) == 57 and len(y) == 202
def logdet(p, top=6):
    T = len(y)
    X = np.column_stack([np.ones(T - top)]
                        + [y[top - l:T - l] for l in range(1, p + 1)])
    e = y[top:] - X @ np.linalg.lstsq(X, y[top:], rcond=None)[0]
    return np.linalg.slogdet(e.T @ e/(T - top))[1]
n = 196
ld = np.array([logdet(p) for p in range(1, 7)])
gain = n*(ld[:-1] - ld[1:])
assert list(np.round(gain, 1)) == [44.0, 43.5, 14.1, 17.3, 30.4]
assert round(9*2*np.log(np.log(n))) == 30
assert round(9*np.log(n), 1) == 47.5
assert round(gain[2:].sum(), 1) == 61.8
assert chi2.sf(gain[0], 9) < 1/500000
p = np.arange(1, 7)
best = [int((ld + c/n*p*9).argmin()) + 1
        for c in (2, 2*np.log(np.log(n)), np.log(n))]
assert best == [6, 3, 1]
over = [100*chi2.sf(2*k*k, k*k) for k in (1, 2, 3)]
assert [round(over[0]), round(over[1]), round(over[2], 1)] == [16, 9, 3.5]
T, k, H = len(y), 3, 20
def fit(z, p, top=None):
    top = top or p
    X = np.concatenate([np.ones((len(z), T - top, 1))] + [
        z[:, top - l:T - l] for l in range(1, p + 1)], axis=2)
    Y, Xt = z[:, top:], X.transpose(0, 2, 1)
    B = np.linalg.solve(Xt @ X, Xt @ Y)
    return B, Y - X @ B
def prices(B, e, p):
    P = np.linalg.cholesky(e.transpose(0, 2, 1) @ e)
    path = [P[:, :, 2]/P[:, 2, 2][:, None]]
    for h in range(1, H + 1):
        path.append(sum(
            np.einsum("rij,ri->rj", B[:, 1+k*(l-1):1+k*l], path[h-l])
            for l in range(1, min(h, p) + 1)))
    return np.cumsum(np.array(path)[:, :, 1], axis=0)/4
for p, one, five in [(1, 0.4, 1.7), (6, 0.3, -0.2)]:
    r = prices(*fit(y[None], p), p)[:, 0]
    assert (round(r[4], 1), round(r[20], 1)) == (one, five)
# is a surprise in inflation like the one three quarters before?
for p, same in [(1, 0.30), (6, -0.01)]:
    u = fit(y[None], p)[1][0][:, 1]
    assert round(np.corrcoef(u[3:], u[:-3])[0, 1], 2) == same
assert round(1.96/np.sqrt(T - 1), 2) == 0.14
# a world in which six lags are the truth
B, e = fit(y[None], 6)
truth = prices(B, e, 6)[:, 0]
P = np.linalg.cholesky(e[0].T @ e[0]/(T - 25))
R, rng = 300, np.random.default_rng(5)
z = np.empty((R, T + 60, 3))
z[:, :6] = y[:6]
for t in range(6, T + 60):
    x = np.concatenate([z[:, t - l] for l in range(1, 7)], 1)
    z[:, t] = B[0, 0] + x @ B[0, 1:] + rng.normal(size=(R, 3)) @ P.T
z, ld, said = z[:, 60:], [], []
for p in range(1, 9):
    e = fit(z, p, 8)[1]
    S = e.transpose(0, 2, 1) @ e/(T - 8)
    ld.append(np.linalg.slogdet(S)[1])
    said.append(prices(*fit(z, p), p))
ld, said, n = np.array(ld), np.array(said), T - 8
for c, six, far in [(2, 0.91, 0.8), (np.log(n), 0.01, 1.3)]:
    pick = (ld + c/n*9*np.arange(1, 9)[:, None]).argmin(0)
    miss = np.sqrt(((said[pick, :, np.arange(R)] - truth)**2).mean(0))
    assert abs((pick == 5).mean() - six) < 0.02
    assert (round(miss[4], 1), round(miss[20], 1)) == (0.2, far), miss
```

=== code | var-estimation-lag-selection-02 | Every rule, from one table of gains
skills: var.var-lag-selection
minutes: 9
level: advanced

The three rules disagree on American data. Here is the arithmetic behind each choice, checked against the library at the end. All orders are fitted on the same 196 quarters, because a longer sample is not a better model.

You have seen the gains. Before you run it, guess how often chance alone gains as much as the fourth lag did: 14.1, for nine coefficients.

```python
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2
from statsmodels.tsa.api import VAR

d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(),
                     d["tbilrate"]])[1:]
T, k, top = len(y), y.shape[1], 6

def logdet(p):
    # every order is fitted on the quarters after the first six
    X = np.column_stack([np.ones(T - top)]
                        + [y[top - l:T - l] for l in range(1, p + 1)])
    B = np.linalg.lstsq(X, y[top:], rcond=None)[0]
    e = y[top:] - X @ B
    return np.linalg.slogdet(e.T @ e/(T - top))[1]

n = T - top
orders = np.arange(1, top + 1)
fit = np.array([logdet(p) for p in orders])
price = {"AIC": 2, "HQ": 2*np.log(np.log(n)), "BIC": np.log(n)}

print("lag  gain   by chance, once in")
for p in orders[1:]:
    gain = n*(fit[p - 2] - fit[p - 1])
    print(f"{p:3d} {gain:5.1f}   {1/chi2.sf(gain, k*k):14,.0f}")

print()
for rule, c in price.items():
    score = fit + c*orders*k*k/n
    print(f"{rule:4s} asks {c*k*k:4.1f} a lag "
          f"and takes {orders[score.argmin()]}")

library = VAR(y).select_order(top).selected_orders
print("library:", {r: library[r] for r in ("aic", "hqic", "bic")})
```

Chance alone gains as much as the fourth lag in one record out of eight, and as much as the sixth in one out of 2,700. The gains do not fall smoothly. AIC buys the last three as one parcel. BIC finds no parcel that pays for itself, however large, and stays with one lag.

One trap waits here. `VAR(y).fit(p).aic` drops the first $p$ quarters, so each order is judged on other data. Compare orders with `select_order`, which keeps the sample fixed.

```python check
gains = n*(fit[:-1] - fit[1:])
more = VAR(y).select_order(16).selected_orders
assert (more["aic"], more["hqic"], more["bic"]) == (6, 3, 1)
assert gains[2] < gains[4]
odds = 1/chi2.sf(gains, 9)
assert round(odds[2]) == 8 and 2600 < odds[4] < 2750, odds
assert round(gains[2:].sum(), 1) == 61.8
assert np.all(np.cumsum(gains) < 9*np.log(n)*orders[:-1])
```

=== code | var-estimation-lag-selection-03 | One question to a short memory and a long one
skills: var.var-stability, var.var-lag-selection
minutes: 12
level: advanced

The bill rate jumps by one point more than the past explains. What path does the price level take over the next five years? The shaded bands hold 90 % of the answers from records rebuilt with the same surprises and random signs, a [bootstrap](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide).

You know where the two answers stand after one year and after five. Before you run it, say how they get there. Which of the two turns round on the way, and when?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(),
                     d["tbilrate"]])[1:]
T, k, H, draws = len(y), 3, 20, 300
rng = np.random.default_rng(1)

# z holds many records at once: record, quarter, series
def lags(z, p):
    ones = np.ones((len(z), T - p, 1))
    return np.concatenate(
        [ones] + [z[:, p - l:T - l] for l in range(1, p + 1)], axis=2)

def fit(z, p):
    X, Y = lags(z, p), z[:, p:]
    Xt = X.transpose(0, 2, 1)
    B = np.linalg.solve(Xt @ X, Xt @ Y)
    return B, Y - X @ B

def prices(B, e, p):
    # the response of the price level to one point of the rate
    S = e.transpose(0, 2, 1) @ e
    P = np.linalg.cholesky(S)
    path = [P[:, :, 2]/P[:, 2, 2][:, None]]
    for h in range(1, H + 1):
        path.append(sum(
            np.einsum("rij,ri->rj", B[:, 1+k*(l-1):1+k*l], path[h-l])
            for l in range(1, min(h, p) + 1)))
    return np.cumsum(np.array(path)[:, :, 1], axis=0)/4

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
for p, colour in [(1, "C2"), (6, "C1")]:
    B, e = fit(y[None], p)
    answer = prices(B, e, p)[:, 0]
    # the largest root of the stacked system says how slowly it fades
    top = B[0, 1:].T
    stacked = np.vstack([top, np.eye(k*(p - 1), k*p)])
    root = np.abs(np.linalg.eigvals(stacked)).max()
    # rebuild the record with the signs of its surprises at random
    u = e*rng.choice([-1.0, 1.0], size=(draws, T - p, 1))
    z = np.repeat(y[None], draws, axis=0)
    for t in range(p, T):
        x = np.concatenate([z[:, t - l] for l in range(1, p + 1)], 1)
        z[:, t] = B[0, 0] + x @ B[0, 1:] + u[:, t - p]
    low, high = np.quantile(prices(*fit(z, p), p), [0.05, 0.95], axis=1)
    plt.fill_between(range(H + 1), low, high, color=colour, alpha=0.2)
    plt.plot(answer, color=colour)
    word = "one lag" if p == 1 else "six lags"
    plt.text(H, answer[-1], " " + word, color=colour, va="center")
    print(f"{word}, largest root {root:.2f}")
    print(f"  after a year  {answer[4]:+.1f} %")
    print(f"  after five    {answer[20]:+.1f} % "
          f"({low[20]:.1f} to {high[20]:.1f})")
plt.xlim(0, H + 4)
plt.xticks(range(0, H + 1, 4))
plt.xlabel("quarters after the surprise")
plt.ylabel("price level, %")
```

A VAR with six lags is a VAR with one lag in a longer column. Stack the last six quarters, and one large matrix moves them all. Its eigenvalues, the **roots**, decide about stability exactly as in module 1. The code builds that matrix and prints its largest root.

The two models tell the same story for a year. Then the short one goes on rising, almost in a straight line, because one long memory is all it has. The long one turns round before its second year is over and is back at zero after four.

The ends of a band from 300 draws move by a tenth or two from seed to seed. The table of the last lesson took 8,000. Random signs are not the only way to rebuild a record. Runs of eight real quarters make the short model surer still: 0.7 to 2.9.

```python check
long = answer  # the model with six lags came last
assert 5 <= long.argmax() <= 7 and long[15] > 0 > long[17]
short = prices(*fit(y[None], 1), 1)[:, 0]
assert np.all(np.diff(short)[1:] > 0) and abs(short[4] - long[4]) < 0.1
def band(p, runs, many=1500):
    B, e = fit(y[None], p)
    n = T - p
    if runs:
        start = rng.integers(0, n - 7, size=(many, n//8 + 1))
        pick = (start[:, :, None] + np.arange(8)).reshape(many, -1)
        u = (e[0] - e[0].mean(0))[pick[:, :n]]
    else:
        u = e*rng.choice([-1.0, 1.0], size=(many, n, 1))
    z = np.repeat(y[None], many, axis=0)
    for t in range(p, T):
        x = np.concatenate([z[:, t - l] for l in range(1, p + 1)], 1)
        z[:, t] = B[0, 0] + x @ B[0, 1:] + u[:, t - p]
    return np.quantile(prices(*fit(z, p), p)[20], [0.05, 0.95])
for p, runs, told in [(1, False, (0.1, 2.4)), (6, False, (-1.7, 1.2)),
                      (1, True, (0.7, 2.9))]:
    got = band(p, runs)
    assert np.allclose(got, told, atol=0.2), (p, runs, got)
    assert p == 6 or got[0] > 0
```

=== interactive | var-estimation-lag-selection-04 | Who finds the second lag?
skills: var.var-lag-selection
minutes: 7
level: advanced
param: n | Quarters in the record | 60 to 600 by 20 | 100
param: second | Strength of the second lag | 0 to 0.4 by 0.05 | 0.3

Two simulated series, and the truth is known: one lag of ordinary size and a second one whose strength you set. Two hundred records are drawn, and both rules choose for each of them.

Start at 100 quarters. How often does BIC see the second lag? Then set the strength to 0, so that one lag is the truth, and lengthen the record. Which of the two rules stops making mistakes?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(3)
n, second, records, top, burn = int({{n}}), {{second}}, 200, 6, 40
A1 = np.array([[0.5, 0.1], [0.0, 0.5]])
A2 = second*np.array([[0.0, 1.0], [1.0, 0.0]])

e = rng.normal(size=(n + burn, records, 2))
y = np.zeros_like(e)
for t in range(2, n + burn):
    y[t] = y[t - 1] @ A1.T + y[t - 2] @ A2.T + e[t]
y = y[burn:].transpose(1, 0, 2)

# all records at once; every order sees the same quarters
m = n - top
X = np.concatenate([np.ones((records, m, 1))]
                   + [y[:, top - l:n - l] for l in range(1, top + 1)], 2)
Y, Xt = y[:, top:], X.transpose(0, 2, 1)
XX, XY, YY = Xt @ X, Xt @ Y, Y.transpose(0, 2, 1) @ Y
aic, bic = [], []
for p in range(top + 1):
    q = 1 + 2*p
    B = np.linalg.solve(XX[:, :q, :q], XY[:, :q])
    S = (YY - XY[:, :q].transpose(0, 2, 1) @ B)/m
    fit = np.log(np.linalg.det(S))
    aic.append(fit + 2*4*p/m)
    bic.append(fit + np.log(m)*4*p/m)
picks = {"AIC": np.argmin(aic, 0), "BIC": np.argmin(bic, 0)}

truth = 2 if second > 0 else 1
print("lags    too few     right  too many")
plt.figure(figsize=(6, 3.7))
for shift, (rule, got), colour in zip((-0.2, 0.2), picks.items(),
                                      ("C1", "C2")):
    share = np.bincount(got, minlength=top + 1)/records
    plt.bar(np.arange(top + 1) + shift, share, 0.38, color=colour,
            label=rule)
    print(f"{rule}{share[:truth].sum():12.0%}{share[truth]:10.0%}"
          f"{share[truth + 1:].sum():10.0%}")
plt.axvline(truth, color="C3", ls=":", zorder=0)
plt.ylim(0, 1)
plt.xticks(range(top + 1))
plt.xlabel("lags chosen; the dotted line is the truth")
plt.ylabel("share of records")
plt.legend()
```

BIC's mistakes are lags it did not see. They fade as the record grows. AIC's mistakes are lags that are not there, and about one record in ten keeps them however long you wait.

In a short record a missed lag is the likelier trouble, and it is the one that no table of results will show you.

=== quiz | var-estimation-lag-selection-05 | One record, two orders
skills: var.var-lag-selection
minutes: 4
level: advanced

You have 160 quarters of four series. BIC takes one lag and AIC five. The question is what a surprise does to prices four years later. What do you report?

- [x] Five lags, with a plot of the answer under the other orders beside it. :: Long horizons need the later lags, and the plot shows how much hangs on the choice.
- [ ] One lag. BIC finds the true order in the end. :: It does so as the record grows. In 160 quarters it often stops too early, and that shows at long horizons.
- [ ] Three lags, halfway between the two, so that neither rule decides alone. :: The rules do not measure one thing with two errors. Halfway has no reason of its own.
- [ ] The order at which the response looks most sensible. :: Then the answer has chosen the model, and the interval around it means nothing.
hint: Which mistake hurts more at a horizon of four years?
explain: Leaving out a lag bends every later step of the response. One lag too many costs width, and you can see width.

=== quiz | var-estimation-lag-selection-06 | When three regressions are not enough
skills: var.var-estimation
minutes: 3
level: advanced

A colleague drops every coefficient with a small t statistic. Now each equation has regressors of its own, and the surprises are strongly correlated. What changes for estimation?

- [ ] Nothing, because a VAR is always least squares, one equation at a time. :: That holds when all equations share their regressors, and they no longer do.
- [ ] Least squares is now biased. The surprises move together. :: Correlation between equations is precision that least squares leaves unused. It does not move the centre.
- [ ] $\Sigma$ can no longer be estimated, because the regressors differ. :: The residuals of the equations still give it.
- [x] An estimator that uses $\Sigma$ would now be more precise. :: With different regressors $\Sigma$ no longer cancels, and it holds information.
hint: Where in the proof did the two copies of $\Sigma$ meet?
explain: Equal regressors make $\Sigma$ drop out. Unequal ones bring it back, and then the equations can lend each other precision.

=== fillblank | var-estimation-lag-selection-07 | Count before you fit
skills: var.var-estimation
minutes: 2
level: advanced

A system of three series and four lags has 39 coefficients. A colleague wants three more series and the same four lags. The larger system has ___ coefficients.

accept: 150 | one hundred and fifty | one hundred fifty
hint: Count one equation first: a constant and four lags of six series.
explain: Each equation has 1 + 4 × 6 = 25 coefficients, and there are six: 150. Twice the series cost almost four times the coefficients, and the record has not grown by a single quarter. [Module 7](/lab/vector-autoregression/#var-bayesian-idea) shows how large systems live with that.

```python check
assert 3*(1 + 4*3) == 39 and 6*(1 + 4*6) == 150
assert 3.8 < 150/39 < 3.9
```
