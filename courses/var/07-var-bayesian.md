---
course: var
module: var-bayesian
title: 7 · Bayesian VARs: invented quarters
summary: How a belief about the world becomes invented data, how the past says how firmly to hold it, and where the belief answers in place of the data.
---

=== read | var-bayesian-idea | Quarters that never happened
skills: var.minnesota-prior
minutes: 10
level: advanced
figure: var-hands/invented

In the spring of 1987 the American bill rate stood at 5.7 %. Fit a system with five lags to the quarters up to then and ask it for the rate two years later. It answers **−8.5 %**. Ask it in the spring of 1981, with the rate at 15.3 %, and it answers 25.8 %. The truth was 8.2 and 8.7.

The system holds seven series. Output, prices, consumption, investment and money are in logs, the bill rate and unemployment in per cent. There is no mistake in the arithmetic. But every equation has 36 coefficients, and in 1987 it had 109 quarters to learn them from. It took every accident of those years for a law and then applied the law eight times.

What would you have told it, before it looked? Perhaps this. *Tomorrow is much like today. What happened long ago matters less than what happened last quarter. Most series have little to say about most others.*

This is the belief of Litterman, Sims and their colleagues, and it can be said in the only language that least squares understands: as data. Invent quarters in which the world behaves as you believe. Put them on top of the real ones. Run the regression.

## What an invented quarter looks like

Let $s_j$ be the usual step of series $j$, the standard deviation of its quarterly changes. For every series $j$ and every lag $l$ write down one quarter:

*$l$ quarters ago, series $j$ stood at $l\,s_j/\lambda$ and everything else at zero. If $l = 1$, series $j$ still stands there today. If $l > 1$, everything is back at zero.*

Seven series with five lags make 35 such rows. The first seven say "it stayed where it was", the others say "it was forgotten". The number $\lambda$ says how firmly you mean it. When $\lambda$ is small, the invented quarters are huge and rule the regression. When it is large, nobody notices them.

::: statement A belief is a stack of rows
Write the system as $Y = XB + U$ with normal errors, and stack the invented rows $Y_d, X_d$ on top. Least squares on all rows,

$$ {#eq:stack}
\tilde B = (X'X + X_d'X_d)^{-1}(X'Y + X_d'Y_d),
$$

is where a Bayesian ends who started from the invented rows alone. It is the centre of the belief about $B$ once the data are in. Let $\sigma_i$ be the spread of the errors in equation $i$. Given it, the belief about that equation's coefficients has the variance $\sigma_i^2(X'X + X_d'X_d)^{-1}$: the usual formula, on all rows.

The rows above say this about the coefficient of lag $l$ of series $j$ in equation $i$. It is normal. Its centre is 1 for a series' own first lag and 0 for all others. Its standard deviation is $\dfrac{\lambda}{l}\cdot\dfrac{\sigma_i}{s_j}$.
:::

::: proof Sums of squares add
Given the variance of the errors, the log density of normal rows is a constant minus half a weighted sum of squares. For the real rows this is the likelihood. For the invented rows, read it as a function of $B$: it is a normal belief about $B$. Bayes' rule multiplies the two, so the exponents add up to the sum of squares of the stack. A normal density has its centre where this sum is smallest, and that is least squares on the stack. Its variance is one over the bend of the exponent, which gives $\sigma_i^2(X'X + X_d'X_d)^{-1}$.

Now one row in equation $i$. It says $(l\,s_j/\lambda)\,b = c + \text{error}$, with $c = s_j/\lambda$ for the own first lag and $c = 0$ otherwise. Divide by $l\,s_j/\lambda$. Then $b$ is 1 or 0, give or take $\lambda\sigma_i/(l\,s_j)$.
:::

Here an error is about three quarters of a usual step. So with $\lambda = 0.15$ the own first lag is 1 give or take 0.1, and the own fifth lag is 0 give or take 0.02.

Such rows are called the *Minnesota prior*. Litterman forecast with it for five years, and on average it did as well as the best known commercial services [@litterman1986]. Doan, Litterman and Sims found that a system with such a prior beat forecasting each of ten series by itself [@doan1984]. To put beliefs into extra rows is older and is called mixed estimation [@theil1961]. The [course on Bayes](/lab/bayesian-econometrics/#bayes-belief-idea) starts from the same thought.

One of the three beliefs is said only half. A row speaks to every equation at once. So it cannot doubt the *other* series more than a series' own past. Priors that can do so need more than a stack [@carriero2019].

With $\lambda = 0.15$ the forecast of 1987 becomes +1.9 %. That is no good forecast, but it is no longer nonsense.

## The rows about the long run

The 35 rows speak about each coefficient by itself. Many small errors can still add up, and eight steps multiply them. Two more kinds of rows speak about the whole:

- *Series $j$ has stood at one level for five quarters, and everything else at zero. It stays there.* One row for each series.
- *All series have stood at their levels for five quarters. All stay there.* One single row.

The level is the average of the first five quarters of the record. With these eight rows as well, and $\lambda = 0.4$, the system of 1987 says 5.6 %. Such rows can also be written from economic theory, and that has improved forecasts [@giannone2019].

**To a regression, a belief is just a quarter that never happened.**

::: pitfall This does not shrink towards nothing
[Ridge](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) pulls every coefficient to zero. These rows pull the own first lag to *one*, because a zero would say that prices forget their level every quarter. If a series is a growth rate, "it stays where it was" is the wrong belief. Growth returns to its usual pace, so its row must say zero.
:::

::: practice Before you add a row
- Write the belief as a sentence, then as a quarter. If you cannot picture the quarter, you do not hold the belief.
- Print $\lambda$ and the kinds of rows beside every result.
- Run it once without any rows. The distance between the two answers is what your belief has done.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
D = np.column_stack([100*np.log(d[c]) for c in
                     ["realgdp", "cpi", "realcons", "realinv", "m1"]]
                    + [d["tbilrate"], d["unemp"]])
k, p = 7, 5
def lagged(Y):
    T = len(Y)
    return np.column_stack([np.ones(T - p)] + [
        Y[p - l:T - l] for l in range(1, p + 1)])
def invented(Y, lam, long):
    step = np.diag(np.diff(Y, axis=0).std(0))/lam
    y = np.vstack([step, np.zeros((k*(p - 1), k))])
    X = np.column_stack([np.zeros(k*p),
                         np.kron(np.diag(np.arange(1, p + 1)), step)])
    if long:
        level = Y[:p].mean(0)
        y = np.vstack([y, np.diag(level), level])
        X = np.vstack([X, np.column_stack([
            np.zeros(k), np.tile(np.diag(level), p)]),
            np.append(1, np.tile(level, p))])
    return y, X
def fit(Y, lam=None, long=False):
    y, X = Y[p:], lagged(Y)
    if lam:
        a, b = invented(Y, lam, long)
        y, X = np.vstack([a, y]), np.vstack([b, X])
    return np.linalg.solve(X.T @ X, X.T @ y)
def rate_later(Y, B, H=8):
    h = list(Y)
    for _ in range(H):
        h.append(np.append(1, np.concatenate(h[:-p - 1:-1])) @ B)
    return round(h[-1][5], 1)
assert lagged(D).shape[1] == 36
for q, now, true, none in [(1981.25, 15.3, 8.7, 25.8),
                           (1987.25, 5.7, 8.2, -8.5)]:
    i = np.flatnonzero(when == q)[0]
    Y = D[:i + 1]
    assert round(D[i, 5], 1) == now and round(D[i + 8, 5], 1) == true
    assert rate_later(Y, fit(Y)) == none
assert len(Y) - p == 109
assert rate_later(Y, fit(Y, 0.15)) == 1.9
assert rate_later(Y, fit(Y, 0.2)) == 0.5
assert rate_later(Y, fit(Y, 0.4, True)) == 5.6
a, b = invented(Y, 0.15, False)
assert len(a) == 35 and len(invented(Y, 0.4, True)[0]) == 43
# what the rows alone believe: centre and spread
V = np.linalg.inv(b[:, 1:].T @ b[:, 1:])
centre = V @ b[:, 1:].T @ a
assert np.allclose(centre, np.vstack([np.eye(k),
                                      np.zeros((k*(p - 1), k))]))
s = np.diff(Y, axis=0).std(0)
l, i, j = 5, 0, 0
at = (l - 1)*k + j
assert np.isclose(s[i]*np.sqrt(V[at, at]), 0.15/l*s[i]/s[j])
u = Y[p:] - lagged(Y) @ fit(Y, 0.15)
assert 0.7 < (u.std(0)/s).mean() < 0.8
```

=== interactive | var-bayesian-dial | From stubborn to gullible
skills: var.minnesota-prior, var.prior-tightness
minutes: 8
level: advanced
param: tight | Looseness of the belief, λ | 0.02 to 1 by 0.02 | 1
param: long | Rows about the long run (0 no, 1 yes) | 0 to 1 by 1 | 0
param: quarter | Last quarter that is known | 1972 to 2007.5 by 0.25 | 1987.25

It is the spring of 1987 again. You see the bill rate as it was, and two forecasts. One comes from the system without any belief, the other from the system that holds the belief at your $\lambda$.

Pull $\lambda$ down slowly from 1. Then switch on the rows about the long run. The last three lines of the output say how well each belief had forecast the quarters known by then. Choose by that record, and not by the line on the right, which nobody could see in 1987.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

lam, long, quarter = {{tight}}, {{long}}, {{quarter}}
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
logs = ["realgdp", "cpi", "realcons", "realinv", "m1"]
D = np.column_stack([100*np.log(d[c]) for c in logs]
                    + [d["tbilrate"], d["unemp"]])
now = np.argmin(np.abs(when - quarter))
Y, k, p, H = D[:now + 1], 7, 5, 8
step = np.diff(Y, axis=0).std(0)
level = Y[:p].mean(0)

T = len(Y)
real_x = np.column_stack([np.ones(T - p)] + [
    Y[p - l:T - l] for l in range(1, p + 1)])
real_y = Y[p:]

def invented(lam):
    """35 rows about single lags, and 8 about the long run."""
    s = np.diag(step)/lam
    y = [s, np.zeros((k*(p - 1), k))]
    X = [np.column_stack([np.zeros(k*p),
                          np.kron(np.diag(np.arange(1, p + 1)), s)])]
    if long:
        y += [np.diag(level), level[None]]
        X += [np.column_stack([np.zeros(k), np.tile(np.diag(level), p)]),
              np.append(1, np.tile(level, p))[None]]
    return np.vstack(y), np.vstack(X)

def fit(y, X):
    return np.linalg.solve(X.T @ X, X.T @ y)

def forecast(B):
    h = list(Y[-p:])
    for _ in range(H):
        h.append(np.append(1, np.concatenate(h[:-p - 1:-1])) @ B)
    return np.array(h[p - 1:])[:, 5]

def area(y, X):
    # log of the area under the likelihood of these rows
    e = y - X @ fit(y, X)
    free = len(y) - X.shape[1]
    return -(k*np.linalg.slogdet(X.T @ X)[1]
             + free*np.linalg.slogdet(e.T @ e)[1])/2

def score(lam):
    # loose rows for the errors and the constant make the belief proper
    y, X = invented(lam)
    y = np.vstack([y, np.diag(step), np.zeros(k)])
    X = np.vstack([X, np.zeros((k, 1 + k*p)), 1e-4*np.eye(1, 1 + k*p)])
    return (area(np.vstack([y, real_y]), np.vstack([X, real_x]))
            - area(y, X))

y, X = invented(lam)
held = forecast(fit(np.vstack([y, real_y]), np.vstack([X, real_x])))
free = forecast(fit(real_y, real_x))
ahead = when[now] + np.arange(H + 1)/4
plt.figure(figsize=(6, 3.7))
seen = slice(max(0, now - 16), now + H + 1)
plt.plot(when[seen], D[seen, 5], color="C0", label="the rate")
plt.plot(ahead, free, "--", color="C2", label="no belief")
plt.plot(ahead, held, color="C1", label="the belief")
plt.axvline(when[now], color="C3", lw=0.8)
plt.legend(loc="lower left")
plt.ylabel("three-month bill rate, %")

grid = [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.7, 1]
record = np.array([score(g) for g in grid])
print("the rate two years on")
print(f"  no belief  {free[-1]:z6.1f} %")
print(f"  the belief {held[-1]:z6.1f} %")
print(f"  the truth  {D[min(now + H, len(D) - 1), 5]:6.1f} %")
print("how far each λ lies behind the best record")
cells = [f"{g:6.2f}{r:7.1f}" for g, r in
         zip(grid, record - record.max())]
for first in (0, 3, 6):
    print(" ".join(cells[first:first + 3]))
```

Zero marks the best record, and every other number says how far behind that $\lambda$ was, in logs. It uses nothing that lies to the right of the upright line.

With the 35 rows alone, the best record of 1987 belongs to $\lambda = 0.2$, and the forecast is 0.5 %. With the rows about the long run it belongs to 0.4, and the forecast is 5.6 %.

```python check
if quarter == 1987.25:
    for long, best, told in [(0, 0.2, 0.5), (1, 0.4, 5.6)]:
        assert grid[np.argmax([score(g) for g in grid])] == best
        y, X = invented(best)
        two = np.vstack([y, real_y]), np.vstack([X, real_x])
        assert round(forecast(fit(*two))[-1], 1) == told
```

=== codechallenge | var-bayesian-rows | Invent them yourself
skills: var.minnesota-prior
minutes: 12
level: advanced

The seven series again, up to the spring of 1987. The real rows `y` and `X` are ready. Column 0 of `X` is the constant. Then come lag 1 of all seven series, lag 2 of all seven, and so on.

Fill the 35 invented rows. The row for lag `l` of series `j` has one entry in `Xd`: `l*step[j]/lam`, in the column of that lag and series. Only the rows with `l = 1` have an entry in `yd`: `step[j]/lam` for series `j`. Then compute `B`, least squares on invented and real rows together.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data[:114]
logs = ["realgdp", "cpi", "realcons", "realinv", "m1"]
Y = np.column_stack([100*np.log(d[c]) for c in logs]
                    + [d["tbilrate"], d["unemp"]])
T, k, p, lam = len(Y), 7, 5, 0.15
y = Y[p:]
X = np.column_stack([np.ones(T - p)] + [
    Y[p - l:T - l] for l in range(1, p + 1)])
step = np.diff(Y, axis=0).std(0)

yd = np.zeros((k*p, k))
Xd = np.zeros((k*p, 1 + k*p))
for l in range(1, p + 1):
    for j in range(k):
        row = (l - 1)*k + j
        # series j stood at l steps over lam, l quarters ago
        ...
        # and only a quarter ago is it still there
        ...
B = ...   # least squares on yd over y and Xd over X
```

```python tests
rows = np.arange(k*p)
lag = np.repeat(np.arange(1, p + 1), k)
right = np.zeros((k*p, 1 + k*p))
right[rows, 1 + rows] = lag*np.tile(step, p)/lam
assert np.allclose(Xd[:, 0], 0), "no invented row uses the constant"
assert np.allclose(Xd, right), "one entry a row: l*step[j]/lam"
told = np.vstack([np.diag(step)/lam, np.zeros((k*(p - 1), k))])
assert np.allclose(yd, told), "only the rows with l = 1 still stand"
A = np.vstack([right, X])
best = np.linalg.lstsq(A, np.vstack([told, y]), rcond=None)[0]
assert np.shape(B) == (1 + k*p, k), "one column of B for every series"
assert np.allclose(B, best, atol=1e-4), "invented rows on top of real ones"
def later(B):
    h = list(Y[-p:])
    for _ in range(8):
        h.append(np.append(1, np.concatenate(h[:-p - 1:-1])) @ B)
    return h[-1][5]
free = np.linalg.lstsq(X, y, rcond=None)[0]
print("the bill rate, two years after spring 1987:")
print(f"  no belief    {later(free):5.1f} %")
print(f"  your rows    {later(B):5.1f} %")
print("  the truth      8.2 %")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data[:114]
logs = ["realgdp", "cpi", "realcons", "realinv", "m1"]
Y = np.column_stack([100*np.log(d[c]) for c in logs]
                    + [d["tbilrate"], d["unemp"]])
T, k, p, lam = len(Y), 7, 5, 0.15
y = Y[p:]
X = np.column_stack([np.ones(T - p)] + [
    Y[p - l:T - l] for l in range(1, p + 1)])
step = np.diff(Y, axis=0).std(0)

yd = np.zeros((k*p, k))
Xd = np.zeros((k*p, 1 + k*p))
for l in range(1, p + 1):
    for j in range(k):
        row = (l - 1)*k + j
        Xd[row, 1 + row] = l*step[j]/lam
        if l == 1:
            yd[row, j] = step[j]/lam
B = np.linalg.lstsq(np.vstack([Xd, X]), np.vstack([yd, y]),
                    rcond=None)[0]
```

hint: Row `row` has its entry in column `1 + row`, because column 0 is the constant.
hint: `Xd[row, 1 + row] = l*step[j]/lam`, and `if l == 1: yd[row, j] = step[j]/lam`.
hint: `np.vstack([yd, y])` and `np.vstack([Xd, X])` are the stacks. `np.linalg.lstsq(...)[0]` does the rest.
success: Thirty-five quarters that never happened moved the forecast by ten points. The arithmetic was plain least squares.

=== read | var-bayesian-tightness | A belief is judged by its forecasts
skills: var.prior-tightness
minutes: 11
level: advanced

At $\lambda = 0.02$ the system hardly listens to data. At $\lambda = 1$ it hears voices. Which one should you take?

Fit cannot tell. The looser the belief, the better the system describes the years it has seen. Here are the 64 quarters before 1975, and the 139 quarters that followed.

| λ | Errors in the years before 1975 | Errors since then, one quarter ahead |
|---|---|---|
| 0.05 | 77 % | 95 % |
| 0.15 | 67 % | 92 % |
| 0.5 | 56 % | 94 % |
| 1 | 50 % | 99 % |
| no belief | 42 % | 118 % |

All errors are shares of those of a *naive rule*, averaged over the seven series. The rule lets output, prices and the other logs go on at their average pace, and it leaves the two rates where they are.

The system without a belief cut the errors of the past to 42 %. Then it met the future, and was 18 % *worse* than a rule with no equations.

So do not ask how well a belief explains the past. Ask how well it would have forecast it. Go through the record quarter by quarter. Before each quarter, fit the system to the invented rows and to what was known by then. Note the density that it gives to what then happens, and add up the logs.

::: statement The marginal likelihood is a forecasting record
Let $p(y_1, \dots, y_T \mid \lambda)$ be the density that the belief gives to the whole record before it has seen any of it. Then

$$
\log p(y_1, \dots, y_T \mid \lambda) = \sum_{t=1}^{T}\log p(y_t \mid y_1, \dots, y_{t-1}, \lambda).
$$

For one equation with known error variance $\sigma^2$, term $t$ is a normal log density,

$$
\begin{aligned}
&-\tfrac12\log(2\pi s_t^2) - \frac{(y_t - x_t'\tilde b_{t-1})^2}{2s_t^2}, \\
&s_t^2 = \sigma^2(1 + x_t'V_{t-1}x_t).
\end{aligned}
$$

Here $\tilde b_{t-1}$ and $V_{t-1} = (X_d'X_d + \sum_{s<t}x_sx_s')^{-1}$ come from the invented rows and the quarters before $t$.
:::

::: proof The chain rule, and what stands in each term
Two quarters have $p(y_1, y_2) = p(y_1)\,p(y_2 \mid y_1)$. Repeat it $T - 1$ times.

Given the past, the belief about $b$ is normal with centre $\tilde b_{t-1}$ and variance $\sigma^2V_{t-1}$, by the first lesson. The next quarter is $y_t = x_t'b + \varepsilon_t$. The two parts are independent, so its centre is $x_t'\tilde b_{t-1}$ and its variance $\sigma^2x_t'V_{t-1}x_t + \sigma^2$.
:::

No term has seen its own quarter, so nobody can raise the sum by fitting noise. (One small leak remains here. The steps $s_j$ that size the invented rows are measured once, on the whole record that is being scored.) A belief can lose in two ways. If it is too firm, the errors are too large for the spread that it announced. If it is too loose, the announced spread $s_t^2$ is too wide.

The 64 quarters before 1975 give their best record to $\lambda = 0.15$. At 0.05 the log of the record is 12 lower, at 0.5 it is 18 lower, and at 1 it is 56 lower. Now look at the right column of the table once more. None of these numbers used it.

**Do not ask a belief whether it is true. Ask how it has forecast.**

Giannone, Lenza and Primiceri treat $\lambda$ as one more unknown and let the marginal likelihood learn it. That did well for forecasts and for the accuracy of responses [@giannone2015]. The larger the system, the firmer the belief has to be, and then more series can help [@banbura2010]. To judge a model by the forecasts it would have made is an idea with a name of its own, *prequential* [@dawid1984].

Would it be better to drop most coefficients than to shrink them all? A lasso drops. The same three authors let one prior choose between the two ways, in macroeconomics, microeconomics and finance. It rarely settled on one small model. It spread over many, and these often held many predictors [@giannone2021].

::: pitfall Two things the record does not do
**It judges one step.** A belief may be excellent for the next quarter and poor for the next two years. The race in the next lesson shows it.

**It needs a complete belief.** The constant and the errors want their own rows, however loose. How loose they are hardly matters for a comparison of two $\lambda$ in one system. It does matter when you compare systems of different size ([why](/lab/bayesian-econometrics/#bayes-regression-evidence)).
:::

::: practice Choose it once, and early
- Compute the record on a grid of $\lambda$, for the years before your test begins.
- Print the whole curve, not only its top. A flat top means that the data do not care.
- Leave $\lambda$ alone afterwards. A value tuned on the test years has seen the answers.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
D = np.column_stack([100*np.log(d[c]) for c in
                     ["realgdp", "cpi", "realcons", "realinv", "m1"]]
                    + [d["tbilrate"], d["unemp"]])
k, p = 7, 5
def lagged(Y):
    T = len(Y)
    return np.column_stack([np.ones(T - p)] + [
        Y[p - l:T - l] for l in range(1, p + 1)])
def invented(Y, lam):
    step = np.diag(np.diff(Y, axis=0).std(0))/lam
    y = np.vstack([step, np.zeros((k*(p - 1), k))])
    return y, np.column_stack([np.zeros(k*p), np.kron(
        np.diag(np.arange(1, p + 1)), step)])
def fit(Y, lam):
    y, X = Y[p:], lagged(Y)
    if lam:
        a, b = invented(Y, lam)
        y, X = np.vstack([a, y]), np.vstack([b, X])
    return np.linalg.solve(X.T @ X, X.T @ y)
def pace(Y):
    return np.append(np.diff(Y[:, :5], axis=0).mean(0), [0, 0])
def size(e, naive):
    return round(100*np.sqrt((e**2).mean(0)/(naive**2).mean(0)).mean())
past, start = D[when < 1975], np.flatnonzero(when == 1975)[0]
assert len(past) == 64 and len(D) - start == 139
grid = [0.05, 0.15, 0.5, 1, None]
rule = np.array([D[i] - D[i - 1] - pace(D[:i])
                 for i in range(start, len(D))])
seen = np.diff(past, axis=0)[p - 1:] - pace(past)
for lam, inside, ahead in zip(grid, [77, 67, 56, 50, 42],
                              [95, 92, 94, 99, 118]):
    e = past[p:] - lagged(past) @ fit(past, lam)
    assert size(e, seen) == inside, (lam, size(e, seen))
    e = np.array([D[i] - np.append(1, np.concatenate(
        D[i - p:i][::-1])) @ fit(D[:i], lam)
        for i in range(start, len(D))])
    assert abs(size(e, rule) - ahead) <= 1, (lam, size(e, rule))
def area(y, X):
    G = X.T @ X
    e = y - X @ np.linalg.solve(G, X.T @ y)
    return -(k*np.linalg.slogdet(G)[1] + (len(y) - X.shape[1])
             * np.linalg.slogdet(e.T @ e)[1])/2
def score(Y, lam, long=False):
    y, X = invented(Y, lam)
    if long:
        level = Y[:p].mean(0)
        y = np.vstack([y, np.diag(level), level])
        X = np.vstack([X, np.column_stack([
            np.zeros(k), np.tile(np.diag(level), p)]),
            np.append(1, np.tile(level, p))])
    y = np.vstack([y, np.diag(np.diff(Y, axis=0).std(0)), np.zeros(k)])
    X = np.vstack([X, np.zeros((k, 1 + k*p)), 1e-4*np.eye(1, 1 + k*p)])
    return (area(np.vstack([y, Y[p:]]), np.vstack([X, lagged(Y)]))
            - area(y, X))
fine = [0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 1]
record = np.array([score(past, g) for g in fine])
assert fine[record.argmax()] == 0.15
assert list(np.round(record - record.max())[[0, 5, 6]]) == [-12, -18, -56]
wide = [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.7, 1]
assert wide[np.argmax([score(past, g, True) for g in wide])] == 0.4
# the chain rule, for one equation with a known variance
a, X = invented(past, 0.15)
X, a = np.vstack([X, np.eye(1, 1 + k*p)]), np.append(a[:, 5], 0)
x, y, sigma = lagged(past), past[p:, 5], 0.6
G, g, total = X.T @ X, X.T @ a, 0.0
V, b = np.linalg.inv(G), np.linalg.solve(G, g)
for xt, yt in zip(x, y):
    W = np.linalg.inv(G)
    s2 = sigma**2*(1 + xt @ W @ xt)
    total -= (np.log(2*np.pi*s2) + (yt - xt @ W @ g)**2/s2)/2
    G, g = G + np.outer(xt, xt), g + xt*yt
S = sigma**2*(np.eye(len(y)) + x @ V @ x.T)
e = y - x @ b
whole = -(np.linalg.slogdet(2*np.pi*S)[1] + e @ np.linalg.solve(S, e))/2
assert np.isclose(total, whole, rtol=1e-6), (total, whole)
```

=== code | var-bayesian-contest | The race since 1975
skills: var.minnesota-prior, var.prior-tightness
minutes: 12
level: advanced

Now a race. In every quarter since 1975 four forecasters look one to eight quarters ahead, and each knows only the past. The first is the naive rule: average pace for the logs, no change for the two rates. The second is the system without a belief. The third holds the 35 rows with $\lambda = 0.15$, the fourth all 43 rows with $\lambda = 0.4$. Both numbers had the best record in the years before 1975, and nobody has touched them since.

You know from the last lesson that the 35 rows win one quarter ahead. Do they still win two years ahead?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
logs = ["realgdp", "cpi", "realcons", "realinv", "m1"]
D = np.column_stack([100*np.log(d[c]) for c in logs]
                    + [d["tbilrate"], d["unemp"]])
k, p, H = 7, 5, 8
lags = np.arange(1, p + 1)
level = D[:p].mean(0)
# the regressors of every quarter, built once
real = np.column_stack([np.ones(len(D) - p)]
                       + [D[p - l:len(D) - l] for l in lags])

def fit(n, lam=None, long=False):
    """Least squares on the first n quarters and the invented rows."""
    y, X = [D[p:n]], [real[:n - p]]
    if lam:
        step = np.diff(D[:n], axis=0).std(0)/lam
        y += [np.diag(step), np.zeros((k*(p - 1), k))]
        # one entry a row, one place to the right of the constant
        X += [np.eye(k*p, 1 + k*p, 1)*np.append(0, np.outer(lags, step))]
    if long:
        y += [np.diag(level), level[None]]
        X += [np.column_stack([np.zeros(k), np.tile(np.diag(level), p)]),
              np.append(1, np.tile(level, p))[None]]
    y, X = np.vstack(y), np.vstack(X)
    return np.linalg.solve(X.T @ X, X.T @ y)

def ahead(n, B):
    past, path = D[n - p:n][::-1].ravel(), []
    for _ in range(H):
        path.append(B[0] + past @ B[1:])
        past = np.append(path[-1], past[:-k])
    return np.array(path)

def naive(n):
    pace = np.append(np.diff(D[:n, :5], axis=0).mean(0), [0, 0])
    return D[n - 1] + np.outer(np.arange(1, H + 1), pace)

runners = {"naive rule": naive,
           "no belief": lambda n: ahead(n, fit(n)),
           "35 rows": lambda n: ahead(n, fit(n, 0.15)),
           "43 rows": lambda n: ahead(n, fit(n, 0.4, True))}
start = np.flatnonzero(when == 1975)[0]
errors = {name: np.full((len(D) - start, H, k), np.nan)
          for name in runners}
for n in range(start, len(D)):   # n quarters are known
    left = min(H, len(D) - n)
    for name, run in runners.items():
        errors[name][n - start, :left] = D[n:n + left] - run(n)[:left]

def table(since):
    late = when[start:] >= since
    size = {name: np.sqrt(np.nanmean(e[late]**2, axis=0))
            for name, e in errors.items()}
    return {name: s/size["naive rule"] for name, s in size.items()}

print("mean of seven series, naive rule = 100 %")
for since in (1975, 1985):
    share = table(since)
    print(f"since {since}   1 quarter    1 year   2 years")
    for name in list(runners)[1:]:
        a, b, c = share[name].mean(1)[[0, 3, 7]]
        print(f"  {name:10s} {a:9.0%} {b:9.0%} {c:9.0%}")

plt.figure(figsize=(6, 3.7))
plt.axhline(100, color="C3", lw=0.8)
for name, colour in [("no belief", "C2"), ("35 rows", "C0"),
                     ("43 rows", "C1")]:
    line = 100*table(1975)[name].mean(1)
    plt.plot(range(1, H + 1), line, color=colour)
    plt.text(H + 0.15, line[-1], name, color=colour, va="center")
plt.xlim(1, H + 1.6)
plt.xticks(range(1, H + 1))
plt.xlabel("quarters ahead")
plt.ylabel("errors, % of the naive rule's")
```

The 35 rows win the first quarter and lose the second year. Each step is good, and yet the system drifts, because nothing holds the sum of its coefficients. The eight rows about the long run hold it, and the lead stays at every horizon.

With a belief the number of lags hardly matters any more. Give every system eight lags in place of five. In 1975 the free one then has 57 numbers to learn in every equation, and 56 quarters to learn them from. It has no answer at all. The held one is still at 89 % after two years.

Since 1985 most of that lead is gone. In calm years a rule that goes on as before is hard to beat. The mean also hides the single series. Two years ahead, the 43 rows cut the errors of output by 18 % and make those of the bill rate 4 % larger.

One more honest word. The data are today's revised figures, which nobody had in 1975. And rows of this kind were published in 1984 [@doan1984], by people who had seen the first years of the race.

All three systems share one blind spot. They expect surprises of the same size in 1981 and in 1995, and [module 4](/lab/vector-autoregression/#var-granger-forecasting-04) showed what that does to a band. Newer systems hold many series *and* let the size of the surprises move over time [@carriero2019]. How to follow a [volatility that moves](/lab/bayesian-econometrics/#bayes-time-volatility) is a lesson of its own.

```python check
share = table(1975)
told = {"no belief": [118, 125, 139], "35 rows": [92, 105, 115],
        "43 rows": [88, 92, 89]}
for name, numbers in told.items():
    got = 100*share[name].mean(1)[[0, 3, 7]]
    assert np.all(np.abs(got - numbers) < 0.6), (name, got)
assert np.all(share["43 rows"].mean(1) < 0.93)
assert [round(100*v) for v in share["43 rows"][7, [0, 5]]] == [82, 104]
late = 100*table(1985)["43 rows"].mean(1)[[0, 3, 7]]
assert round(late.mean()) == 98 and late.max() < 102, late
assert 89 < 100*share["43 rows"].mean(1)[[0, 3, 7]].mean() < 91
# the numbers of the case at the end of this module
first = np.flatnonzero(when == 1985)[0]
race = {name: np.full((len(D) - first, H, k), np.nan)
        for name in ["still", 0.02, 0.05, 0.1, 0.15, 0.5, 1]}
for n in range(first, len(D)):
    left = min(H, len(D) - n)
    for name, e in race.items():
        path = (np.tile(D[n - 1], (H, 1)) if name == "still"
                else ahead(n, fit(n, name)))
        e[n - first, :left] = D[n:n + left] - path[:left]
size = {name: np.sqrt(np.nanmean(e**2, axis=0))[[0, 3, 7]]
        for name, e in race.items()}
grows = np.sqrt(np.nanmean(errors["naive rule"][first - start:]**2,
                           axis=0))[[0, 3, 7]]
for name, still, grow in [(0.05, 80, 103), (0.15, 84, 107),
                          (0.5, 92, 116)]:
    assert round(100*(size[name]/size["still"]).mean()) == still, name
    assert abs(100*(size[name]/grows).mean() - grow) < 0.6, name
# the firmer, the better, even beyond the list
order = [(size[g]/size["still"]).mean() for g in (0.02, 0.05, 0.1, 0.15,
                                                  0.5, 1)]
assert np.all(np.diff(order) > 0), order
# eight lags in place of five
base, p = np.sqrt(np.nanmean(errors["naive rule"][:, 7]**2, axis=0)), 8
lags, level = np.arange(1, p + 1), D[:p].mean(0)
real = np.column_stack([np.ones(len(D) - p)]
                       + [D[p - l:len(D) - l] for l in lags])
assert real[:start - p].shape == (56, 57)   # fewer quarters than numbers
e = np.array([D[n + 7] - ahead(n, fit(n, 0.4, True))[7]
              for n in range(start, len(D) - 7)])
got = 100*(np.sqrt((e**2).mean(0))/base).mean()
assert round(got) == 89, got
```

=== code | var-bayesian-prices | Twelve lags and a belief
skills: var.prior-tightness
minutes: 11
level: advanced

Back to the question of this course. The bill rate jumps by one point, out of the blue. Where do prices stand five years later?

[Module 6](/lab/vector-autoregression/#var-projections-idea) left you between two chairs. A system with four lags said +0.6 % and had missed something. Twelve lags said −1.7 %, with little to rest on. A belief seems to offer a third chair: keep the twelve lags, and tell the system that the distant ones hardly matter.

These series are growth rates and a rate. So the rows say that growth and inflation return to their usual pace, and that the rate stays where it is. The code asks for prices after one quarter and after five years, at every $\lambda$. It marks the $\lambda$ with the best record. Where will the five-year answer stand at that mark?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
Y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
T, k, p = len(Y), 3, 12
y = Y[p:]
X = np.column_stack([np.ones(T - p)] + [
    Y[p - l:T - l] for l in range(1, p + 1)])
step = np.diff(Y, axis=0).std(0)
# only the rate stays where it is
stays = np.array([0, 0, 1])

def invented(lam):
    yd = np.vstack([np.diag(stays*step)/lam, np.zeros((k*(p - 1), k))])
    Xd = np.column_stack([np.zeros(k*p), np.kron(
        np.diag(np.arange(1, p + 1)), np.diag(step))/lam])
    return yd, Xd

def fit(y, X):
    return np.linalg.solve(X.T @ X, X.T @ y)

def prices(B, H=20):
    # one point of the rate, which comes last in the order
    path = [np.array([0, 0, 1.0])]
    for h in range(1, H + 1):
        path.append(sum(path[h - l] @ B[1 + k*(l - 1):1 + k*l]
                        for l in range(1, min(h, p) + 1)))
    return np.cumsum(np.array(path)[:, 1])/4

def area(y, X):
    e = y - X @ fit(y, X)
    return -(k*np.linalg.slogdet(X.T @ X)[1] + (len(y) - X.shape[1])
             * np.linalg.slogdet(e.T @ e)[1])/2

def record(lam):
    yd, Xd = invented(lam)
    yd = np.vstack([yd, np.diag(step), np.zeros(k)])
    Xd = np.vstack([Xd, np.zeros((k, 1 + k*p)), 1e-4*np.eye(1, 1 + k*p)])
    return area(np.vstack([yd, y]), np.vstack([Xd, X])) - area(yd, Xd)

grid = np.geomspace(0.05, 10, 60)
paths = np.array([prices(fit(*[np.vstack(two) for two in
                               zip(invented(g), (y, X))])) for g in grid])
best = grid[np.argmax([record(g) for g in grid])]
near = lambda lam: paths[np.argmin(np.abs(grid - lam))]

print("prices after      1 quarter   5 years")
for lam in (0.1, best, 1):
    quarter, five = near(lam)[[1, 20]]
    print(f"  λ = {lam:4.2f}     {quarter:+10.2f}{five:+10.2f}")
free = prices(fit(y, X))
print(f"  no belief    {free[1]:+10.2f}{free[20]:+10.2f}")
print(f"the best record belongs to λ = {best:.2f}")

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.axvline(best, color="C3", lw=0.8)
plt.semilogx(grid, paths[:, 1], color="C0")
plt.semilogx(grid, paths[:, 20], color="C1")
plt.text(12, paths[-1, 1], "after a quarter", color="C0", va="center")
plt.text(12, paths[-1, 20], "after five years", color="C1", va="center")
plt.text(0.93*best, -1.2, "best record", color="C3", ha="right")
plt.xlim(0.05, 90)
marks = [0.05, 0.1, 0.3, 1, 3, 10]
plt.xticks(marks, [str(m) for m in marks])
plt.xlabel("λ: firm on the left, loose on the right")
plt.ylabel("level of prices, %")
```

After one quarter the belief hardly matters: +0.1 at any $\lambda$. After five years it decides, from +1.4 % when it is firm to −1.7 % when it is gone. At the best record the answer is about +0.4 %, near the short system.

Look at what you told it. The rows say that what happened ten quarters ago may matter a tenth as much as what happened last quarter. The early rise of prices comes from the near lags, and the belief lets it stand. The later fall comes through distant lags, and those the belief has silenced.

You can test that. Take the belief away from lags five to twelve alone, and prices after five years stand 1.6 % *lower*. Take it away from the first four alone, and they stand 0.2 % higher. The record cannot warn you, because it judges forecasts of the next quarter only.

**Where the data are silent, the belief answers, and it does not raise its hand.**

So this course ends where it began. The past speaks without a theory, as long as you ask about the next quarter. Ask about five years, or about causes, and somebody has to add what the data do not say. It may be an order, a sign, a witness or 36 invented rows. Print it beside the answer.

```python check
assert 0.3 < best < 0.42, best
assert abs(near(0.1)[20] - 1.42) < 0.05, near(0.1)[20]
assert 0.25 < near(best)[20] < 0.5, near(best)[20]
assert round(free[20], 2) == -1.68
assert paths[:, 1].min() > 0.07 and paths[:, 1].max() < 0.14
assert len(invented(1)[0]) == 36
# the belief taken away from the distant lags alone, or from the near ones
yd, Xd = invented(best)
for lags, told in [(slice(4*k, None), -1.6), (slice(0, 4*k), 0.2)]:
    loose, w = Xd.copy(), yd.copy()
    loose[lags], w[lags] = loose[lags]*1e-3, w[lags]*1e-3
    five = prices(fit(np.vstack([w, y]), np.vstack([loose, X])))[20]
    assert round(five, 1) == told, five
```

=== match | var-bayesian-quarters | Which quarter says that?
skills: var.minnesota-prior
minutes: 5
level: advanced

Match every belief with the invented quarter that says it. Ask of each quarter which columns of $X$ are not zero, and what stands in $y$.

Tomorrow this series is where it is today => It alone was high one quarter ago, and it is as high now
What happened long ago is worth less => The further back it alone was high, the higher it stood then, and now it is at zero
Growth does not remember last quarter's growth => Growth alone was high one quarter ago, and now it is at zero
A series at rest stays at rest => It alone has stood at one level in all five lags and still does
The whole system can rest => All series have stood at their levels in all five lags and still do

=== numeric | var-bayesian-weights | One invented quarter
skills: var.minnesota-prior
minutes: 4
level: advanced

One series without a constant. In the data, the sum of $y_{t-1}^2$ is 75, and least squares gives $\hat\phi = 0.80$. The usual step is 1. You believe that the series stays where it is, with $\lambda = 0.2$. So you add one quarter in which it stood at 5 and stayed at 5. What does least squares on all rows give?

answer: 0.85
tol: 0.002
hint: Add the invented quarter to both sums: $\sum y_{t-1}y_t$ and $\sum y_{t-1}^2$.
explain: The sums are $75 \times 0.80 + 25 = 85$ and $75 + 25 = 100$. The answer is a weighted mean of 0.80 and 1, and the weights are 75 and 25.

```python check
answer = (75*0.80 + 5*5)/(75 + 5*5)
```

=== quiz | var-bayesian-fit | It knew the past so well
skills: var.prior-tightness
minutes: 4
level: advanced

Two systems have the same series, the same lags and the same kinds of rows. With $\lambda = 2$ the errors in the sample are much smaller than with $\lambda = 0.2$. Yet its marginal likelihood is far lower. How can that be?

- [ ] The marginal likelihood subtracts a penalty for every coefficient that is used. :: Both have the same number of coefficients, so a penalty by number could not separate them.
- [x] The errors were measured with coefficients that had seen the answers. :: The marginal likelihood counts forecasts made before. The loose system explains every quarter afterwards and announces none of them well.
- [ ] One of the two numbers must be wrong, since better fit means higher likelihood. :: At the best coefficients it does. The marginal likelihood is not taken at the best coefficients.
- [ ] $\lambda = 2$ has its centre at the wrong place. :: Both beliefs have the same centre. They differ in how firmly they hold it.
hint: Which of the two numbers has seen quarter $t$ before it judges quarter $t$?
explain: Hindsight is cheap. A loose belief has a wide forecast before each quarter and a perfect story after it.

=== case | var-bayesian-horse | "We beat the naive forecast by 20 %"
skills: var.prior-tightness, var.minnesota-prior
minutes: 8
level: advanced

The research team of a bank presents its Bayesian system: seven American series, five lags and the 35 rows. "Since 1985 its errors are 20 % smaller than those of the naive forecast, averaged over one, four and eight quarters. The naive forecast leaves every series where it stands. We take $\lambda = 0.05$, the best of eight values from 0.05 to 1 in these years."

| λ | Errors since 1985, naive = 100 |
|---|---|
| 0.05 | 80 |
| 0.15 | 84 |
| 0.5 | 92 |

step: What is your first question?
- [ ] Whether the 20 % are significant at the usual level. :: A significant win over a weak rival is still a win over a weak rival.
- [ ] Whether a larger system would win by more than 20 %. :: First find out whether this one wins.
- [x] How it does against a rival that lets output and prices grow. :: Leaving output, prices and money where they stand is an odd forecast for series that grow at a steady pace.
explain: The rival makes the score. Against the rule that grows, the same system with the same $\lambda$ has errors that are 3 % *larger*.

step: "The best of eight values from 0.05 to 1 in these years." What is wrong with that?
- [x] The race has chosen the horse. :: $\lambda$ must come from the years before it. A real forecaster of 1985 could not know which value would win.
- [ ] Eight values are too few to find the best. :: More values would flatter the result more.
- [ ] 0.05 is too firm for a system of seven series. :: It may be right. The question is who chose it, and with what knowledge.
explain: The years before 1975 choose 0.15. With it the errors are 7 % larger than those of the rule that grows. So four of the points came from hindsight. And the winner was the firmest value on the list. That is a vote for the rule without a system.

step: You add the eight rows about the long run and take $\lambda = 0.4$ from the years before 1975. Against the rule that grows, the errors are now 2 % smaller since 1985 and a tenth smaller since 1975. What may the bank say?
- [ ] "Bayesian systems beat naive rules, by a tenth." :: One system, one country, and 2 % in the calm years.
- [x] "A little better, and mostly before 1985." :: The two numbers say it, and the reader can judge what to expect next.
- [ ] "The system is useless, so we have dropped it." :: On average it was not worse, and it also says how the series move together.
explain: A forecast record is a sentence with a rival, a period and a rule for every choice. Leave one out, and the number can be anything.
