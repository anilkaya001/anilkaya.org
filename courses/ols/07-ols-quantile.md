---
course: ols
module: ols-quantile
title: 7 · Beyond the average
summary: The average line answers for nobody in particular. Five lines through the same cloud show whom it hides.
---

=== read | ols-quantile-fan | Five lines through one cloud
skills: ols.quantile-regression
minutes: 11
level: applied
figure: ols-hands/quantile

Engel's 235 working families of 1857 again. The least-squares line says that 49 centimes of one more franc go to food. Nobody promised that this holds at every table.

Compare families with equal incomes. Put them in a queue by what they spend on food. Watch one place in it, the family that outspends nine in ten of its equals. Now do the same among families with one franc more. At that place 69 centimes more are spent. At the place that outspends only one in ten it is 40.

| Place among equals | Slope, centimes a franc | Food at 500 francs | Food at 2,000 francs |
|---|---|---|---|
| 90 % | 69 | 411 | 1,440 |
| 75 % | 64 | 384 | 1,350 |
| 50 % | 56 | 362 | 1,202 |
| 25 % | 47 | 333 | 1,044 |
| 10 % | 40 | 311 | 914 |
| the average | 49 | 390 | 1,118 |

The families fan out. The two outer places are 100 francs apart at an income of 500, and 526 apart at 2,000. The average line runs through the fan and does not mention it.

Now compare the last row with the others. At 500 francs the average line runs above the 75 % line. How can an average beat three quarters of the families? One rich family, far to the right, has tilted it. Without that family it stands at 365 there.

## A price for every miss

How do you draw a line with nine tenths of the families below it, at every income? You change what a miss costs. Least squares charges the square. Let a franc above the line cost 90 centimes instead, and a franc below it 10. At these prices the line climbs until about a tenth of the families are left above it.

::: statement The line with a share τ below it
Let $\tau$ be a number between 0 and 1. The **check loss** of a miss $u$ is

$$ {#eq:check}
\rho_\tau(u) = \begin{cases} \tau\,u & \text{if } u \ge 0,\\ (1-\tau)\,\abs{u} & \text{if } u < 0. \end{cases}
$$

Let $y$ have a density. The number $q$ with the smallest expected loss $\E[\rho_\tau(y - q)]$ is the $\tau$ quantile of $y$: a share $\tau$ of all values lies below it. Quantile regression looks for the coefficients $b$ with the smallest $\sum_i \rho_\tau(y_i - x_i'b)$ [@koenker1978]. With a constant among the regressors, at most $\tau n$ observations lie below the line and at most $(1-\tau)n$ above it.
:::

::: proof Raise the line by a hair
Raise $q$ a little. Every value below it now costs $1 - \tau$ more per unit, and every value above it $\tau$ less. Let $F(q)$ be the share of values below $q$. The expected loss changes at the rate

$$
(1-\tau)F(q) - \tau\big(1 - F(q)\big) = F(q) - \tau.
$$

It falls as long as $F(q) < \tau$ and rises after. The lowest point is where $F(q) = \tau$.

Now the line. Let $n_-$, $n_0$ and $n_+$ count the observations below, on and above it. Raise it by a hair, and those on it fall below. The loss changes at the rate $(1-\tau)(n_- + n_0) - \tau n_+$. At the minimum this cannot be negative. Since $n_- + n_0 = n - n_+$, it says $n_+ \le (1-\tau)n$. Lower the line by a hair, and the same count gives $n_- \le \tau n$.
:::

The total loss is a bowl made of flat plates. Its lowest point is a corner, and for a line with two coefficients a corner is a line through two of the points. The 90 % line here leaves 211 families below and 22 above, and it rests on the other two.

## What the lines see, and what they do not

A quantile line asks on which side of it a family stands. It does not ask how far away.

The richest family spent 1,827 francs on food, which puts it below all five lines. Let it spend nothing at all. None of the five lines moves, not by a centime. The least-squares slope falls from 49 to 37.

That protects you against strange values of $y$, and only of $y$. Take the family out altogether, and the 10 % slope goes from 40 to 45. Its income pulls, whatever it eats.

::: pitfall Not a regression on the biggest eaters
Why not take the 24 families that spent most on food and fit a line to them? You get 30 centimes, and the number means nothing. These families were chosen by their $y$, so they are mostly the rich, with 2,017 francs on average. Above the 90 % line stand families of all incomes. They have 996 francs on average, against 982 for everybody. All 235 families have a say in each of the five lines.
:::

::: aside Logs and back again
The median of log pay is the log of median pay, and so for every quantile and every rising function. A quantile line fitted to logs can be turned back into euros. The average of the logs cannot. For the same reason a survey that writes "200,000 or more" for the highest pay does no harm to any line that stays below it.
:::

::: practice One picture instead of five tables
- Draw the slope against $\tau$, with its band, and the least-squares slope as a level line through it. Koenker and Hallock explain the method with three examples, spending on food among them [@koenker2001].
- Write: "Among families with equal incomes, the 90th percentile of food spending rises by 69 centimes a franc, and the 10th by 40."
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
n, X, top = len(x), sm.add_constant(x), x.argmax()
taus = (.9, .75, .5, .25, .1)
line = lambda y, X=X: np.array([sm.QuantReg(y, X).fit(q=t).params for t in taus])
B, o = line(y), sm.OLS(y, X).fit().params
assert [round(100*b) for b in B[:, 1]] == [69, 64, 56, 47, 40] and round(100*o[1]) == 49
assert [round(b @ [1, 500]) for b in B] == [411, 384, 362, 333, 311] and round(o @ [1, 500]) == 390
assert [round(b @ [1, 2000]) for b in B] == [1440, 1350, 1202, 1044, 914] and round(o @ [1, 2000]) == 1118
miss = y - X @ B[0]
assert (miss < -1e-4).sum() == 211 and (miss > 1e-4).sum() == 22
assert round(y[top]) == 1827 and (y[top] < B @ X[top]).all()
none = np.where(np.arange(n) == top, 0, y)
assert np.allclose(line(none), B, atol=1e-3) and round(100*sm.OLS(none, X).fit().params[1]) == 37
k = np.arange(n) != top
assert round(100*sm.QuantReg(y[k], X[k]).fit(q=.1).params[1]) == 45
assert round(sm.OLS(y[k], X[k]).fit().params @ [1, 500]) == 365
big = np.argsort(y)[-24:]
assert round(100*sm.OLS(y[big], X[big]).fit().params[1]) == 30 and round(x[big].mean()) == 2017
assert round(x[miss > 1e-4].mean()) == 996 and round(x.mean()) == 982
```

=== interactive | ols-quantile-dial | Carry the line through the families
skills: ols.quantile-regression
minutes: 5
level: applied
param: tau | Share of the families below the line | 0.05 to 0.95 by 0.05 | 0.5
param: income | Income to read it at, francs | 400 to 2800 by 100 | 1000

The 235 families, and one line you can carry through them. The thin lines stand at 10, 50 and 90 %.

Guess first. You carry the line from the middle up to 0.9. Will it only rise, or will it also turn?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

tau, income = {{tau}}, {{income}}

# Engel's 235 working families of 1857, francs a year
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
X = sm.add_constant(x)

def line(tau):
    # the line with a share tau of the families below it
    return sm.QuantReg(y, X).fit(q=tau).params

a, b = line(tau)
miss = y - a - b*x
under, on = (miss < -.01).sum(), (abs(miss) <= .01).sum()

plt.figure(figsize=(6, 3.7))
at = np.array([x.min(), 3000])
for t in (.1, .5, .9):
    u, v = line(t)
    plt.plot(at, u + v*at, color="C3", lw=1)
    plt.text(3000, u + v*3000, f" {t:.0%}", color="C3", va="center")
for some, bright in [(miss < 0, .9), (miss >= 0, .35)]:
    plt.scatter(x[some], y[some], s=9, color="C0", alpha=bright)
plt.plot(at, a + b*at, color="C1", lw=2)
plt.plot([income, income, x.min()], [0, a + b*income, a + b*income],
         color="C1", lw=1, ls=":")
plt.xlim(300, 3300)
plt.ylim(100, 2200)
plt.xlabel("income, francs a year")
plt.ylabel("food, francs a year")
print(f"{under} families below the line, {on} on it, "
      f"{len(y) - under - on} above")
print(f"it rises by {100*b:.0f} centimes for every franc")
print(f"at {income:.0f} francs a share of {tau:.0%} spends less than "
      f"{a + b*income:.0f}")
```

It does both. The counts below and above keep the share you ask for, and the line always rests on two families. Between two positions of the slider it changes partners.

The bright points are the families below the line. The richest one, with 4,958 francs, stands outside the picture, and it is below the line for every share from 10 % on.

```python check
for share in 5*np.arange(1, 20):
    u, v = line(share/100)
    away = y - u - v*x
    assert (abs(away) <= .01).sum() == 2
    assert (away[x.argmax()] < -.01) == (share >= 10)
```

=== code | ols-quantile-engel | The line as a list of prices
skills: ols.quantile-regression
minutes: 9
level: advanced

Least squares has a formula. A line with a check loss has none, because the loss has a corner at zero. It has something else that is just as good: it is a linear programme.

Give every family two numbers that may not be negative, how far it stands over the line and how far under it. Then the total loss is a sum of 470 numbers times their prices. The only condition is that line, over and under add up to what the family spent.

The average rises by 49 centimes a franc. Will the median line be steeper or flatter, and why?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.optimize import linprog

d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
X = sm.add_constant(x)
n, k = X.shape

def quantile_line(tau):
    # y = Xb + over - under, with over and under not below zero.
    # A franc over the line costs tau, a franc under it 1 - tau.
    cost = np.r_[np.zeros(k), np.full(n, tau), np.full(n, 1 - tau)]
    parts = np.hstack([X, np.eye(n), -np.eye(n)])
    free = [(None, None)]*k + [(0, None)]*(2*n)
    return linprog(cost, A_eq=parts, b_eq=y, bounds=free).x[:k]

b = quantile_line(.9)
miss = y - X @ b
on = abs(miss) < 1e-6
print(f"line at 0.9: {b[0]:.1f} + {b[1]:.3f} times income")
print(f"  {(miss[~on] < 0).sum()} families below, {on.sum()} on it, "
      f"{(miss[~on] > 0).sum()} above")
print("slopes, in centimes a franc")

plt.figure(figsize=(6, 3.7))
plt.scatter(x, y, s=9, color="C0", alpha=.5)
at = np.array([x.min(), 3000])
for tau in (.1, .25, .5, .75, .9):
    u, v = sm.QuantReg(y, X).fit(q=tau).params
    plt.plot(at, u + v*at, color="C1", lw=1.4)
    if tau in (.1, .5, .9):
        plt.text(3000, u + v*3000, f" {tau:.0%}", color="C1", va="center")
    print(f"  {tau:4.0%} line {100*v:3.0f}")
u, v = np.linalg.lstsq(X, y, rcond=None)[0]
plt.plot(at, u + v*at, color="C2", lw=2, label="the average line")
plt.legend()
print(f"  average   {100*v:3.0f}")
plt.xlim(300, 3400)
plt.ylim(100, 2250)
plt.xlabel("income, francs a year")
plt.ylabel("food, francs a year")
```

The median line is steeper, 56 centimes against 49. The richest family lies far below every line. Least squares feels how far, squared, and gives way. The median notes only that it lies below.

The five lines are not parallel, so no single slope describes these families. If you had to give one number, you would have to say for which place at the table.

```python check
assert on.sum() == 2 and (miss[~on] < 0).sum() == 211
assert np.allclose(b, sm.QuantReg(y, X).fit(q=.9).params, atol=1e-3)
assert round(100*sm.QuantReg(y, X).fit(q=.5).params[1]) == 56 and round(100*v) == 49
```

=== read | ols-quantile-sure | How sure is a line in a thin place?
skills: ols.quantile-regression
minutes: 11
level: advanced

The 90 % line rises by 69 centimes a franc, and statsmodels prints a standard error of 1.3. Now draw 235 families with replacement, fit the line again, and do this many times. The slopes vary by 2.6 centimes, twice as much.

Which number is right? Invent a town where the truth is known. It has the same 235 incomes, and spending strays from a straight line in proportion to income. In 2,000 such towns, this is how often a 95 % interval held the true slope:

| Line | Default of statsmodels | Bootstrap of whole families |
|---|---|---|
| 10 % | 65 % | 91 % |
| 50 % | 71 % | 93 % |
| 90 % | 64 % | 92 % |

The default misses about one time in three. The bootstrap comes close to its promise.

## Crowded places and thin ones

A quantile is found by counting. How well you can count depends on how many observations live near the place where you count.

::: statement The error of a quantile, and of a quantile line
Estimate the $\tau$ quantile $q$ from $n$ independent draws, whose density at $q$ is $f > 0$. For large $n$

$$ {#eq:one}
\Var(\hat q) \approx \frac{\tau(1-\tau)}{n\,f^2}.
$$

For a quantile line let $f_i$ be the density of $y_i$ at its own quantile, given $x_i$. If the observations are independent and the true quantiles lie on a line,

$$ {#eq:many}
\begin{aligned}
\Var(\hat\beta_\tau) &\approx \tau(1-\tau)\,H^{-1}\Big(\sum_i x_ix_i'\Big)H^{-1},\\
H &= \sum_i f_i\,x_ix_i'.
\end{aligned}
$$
:::

::: proof Count those below
Take a point $q + \delta$, a little above the quantile. Let $N$ be the number of draws below it. Its mean is about $n(\tau + f\delta)$ and its variance about $n\tau(1-\tau)$. The sample quantile lies above the point when fewer than $\tau n$ draws lie below it. With $\Phi$ the normal distribution function,

$$
P(\hat q > q + \delta) = P(N < \tau n) \approx \Phi\!\left(\frac{-n f\delta}{\sqrt{n\tau(1-\tau)}}\right).
$$

That is the chance that a normal variable with mean $q$ and the variance in [eq:one] exceeds $q + \delta$.

**For a line the count is weighted.** Let $\1\{y_i < x_i'b\}$ be one if family $i$ lies below the line with the coefficients $b$, and zero if not. The total loss changes with $b$ at the rate $\sum_i x_i\big(\1\{y_i < x_i'b\} - \tau\big)$, so the fitted line brings this sum as close to zero as it can come. At the true coefficients each term has the mean zero, and the sum has the variance $\tau(1-\tau)\sum_i x_ix_i'$. Move $b$ by a small step $s$, and the mean of the sum moves by $Hs$. So the fitted coefficients stand off the true ones by $-H^{-1}$ times the sum, and the variance of that is [eq:many].
:::

Two things follow. At the edge of a distribution $f$ is small, so the error is large. For normal data the standard error of the median is 1.25 times that of the average. At the 90th percentile it is 1.71 times, at the 99th 3.73.

And every row has a density of its own. Where families spread out, each place is thin. The default of statsmodels puts one density in the place of all the $f_i$. That is right when the spread is the same at every income, so that all quantile lines are parallel. **The default error assumes away the very fan that the lines have found.**

## What to do instead

Draw whole families with replacement, fit again, and take the standard deviation of the slopes. That is the [bootstrap](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide), and no density is needed. If pupils share a class, draw whole classes, or use the wild bootstrap that Hagemann built for clusters [@hagemann2017].

::: pitfall Lines that cross
Each line is fitted alone, so nothing keeps them apart. Extended to the left, the 10 % line and the 90 % line meet at an income of 150 francs. Nobody lives there: the poorest family has 377. But it happens among the data too. At the income of the poorest family the 40 % line runs 5 francs above the 45 % line. Sort the values at each income. Chernozhukov, Fernández-Val and Galichon show that the sorted curve is closer to the truth than the one that crosses [@chernozhukov2010].
:::

::: example Four families
The 99 % line has a slope of 70 centimes. Two families lie above it and two on it, so the slope is a statement about four families. Before you believe a line at the edge, count who lives beyond it. At 90 % there are 22.
:::

::: practice In your paper
- Print bootstrap errors, and say what you drew: "Standard errors from 400 draws of whole families."
- Choose the quantiles before you look, and show all of them.
- To compare two lines, bootstrap the difference of their slopes. The next page does it.
- With very many rows, round off the corner of the check loss. He, Pan, Tan and Zhou show that the smoothed line is fast to fit and that its bootstrap is valid [@he2021].
- If the true quantiles are curved, the fitted line is still a weighted best approximation to them [@angrist2006]. Look at the curve before you trust the line far out.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
n, X, z = len(x), sm.add_constant(x), (x - x.mean())/x.std()
def lines(tau, Y, W, steps=45):
    q = W
    for s in range(steps):
        c = 0 if s == 0 else (2*tau - 1)*W
        s0, s1, s2 = q.sum(1), (q*z).sum(1), (q*z*z).sum(1)
        t0, t1 = (q*Y + c).sum(1), ((q*Y + c)*z).sum(1)
        b = (s0*t1 - s1*t0)/(s0*s2 - s1**2)
        a = (t0 - b*s1)/s0
        q = W/np.maximum(abs(Y - a[:, None] - b[:, None]*z), 20*.75**s + 1e-3)
    return a - b*x.mean()/x.std(), b/x.std()
fits = {t: sm.QuantReg(y, X).fit(q=t) for t in (.1, .4, .45, .9, .99)}
assert round(100*fits[.9].bse[1], 1) == 1.3 and round(100*fits[.99].params[1]) == 70
rng = np.random.default_rng(1)
W = rng.multinomial(n, np.full(n, 1/n), size=400)
assert abs(100*lines(.9, y, W)[1].std(ddof=1) - 2.6) < 0.35
miss = y - X @ fits[.99].params
assert (miss > 1e-3).sum() == 2 and (abs(miss) <= 1e-3).sum() == 2
u, v = fits[.1].params, fits[.9].params
assert round((u[0] - v[0])/(v[1] - u[1])) == 150 and round(x.min()) == 377
low = np.array([1, x.min()])
assert round(fits[.4].params @ low - fits[.45].params @ low) == 5
r = [np.sqrt(t*(1 - t))/norm.pdf(norm.ppf(t)) for t in (.5, .9, .99)]
assert np.allclose(r, [1.25, 1.71, 3.73], atol=0.006)
# the town with a known truth, smaller than in the text
epa = lambda u: .75*(1 - u*u)*(abs(u) <= 1)
XX = np.linalg.inv(X.T @ X)
def default_error(e, sd, tau):
    p = norm.ppf(tau)
    w = n**(-1/3)*1.95996**(2/3)*(1.5*norm.pdf(p)**2/(2*p*p + 1))**(1/3)
    h = min(sd, np.subtract(*np.percentile(e, [75, 25]))/1.34)*(norm.ppf(tau + w) - norm.ppf(tau - w))
    f = epa(e/h).sum()/(n*h)
    k = np.where(e > 0, (tau/f)**2, ((1 - tau)/f)**2)
    return np.sqrt((XX @ ((X.T*k) @ X) @ XX)[1, 1])
assert np.isclose(default_error(y - X @ v, y.std(), .9), fits[.9].bse[1], rtol=1e-4)
tau, truth = .9, .55 + .12*norm.ppf(.9)
Y = 80 + .55*x + .12*x*rng.normal(size=(200, n))
a, b = lines(tau, Y, np.ones_like(Y))
se = [default_error(Y[j] - a[j] - b[j]*x, Y[j].std(), tau) for j in range(200)]
assert 0.52 < (abs(b - truth) < 1.96*np.array(se)).mean() < 0.76
W = rng.multinomial(n, np.full(n, 1/n), size=40*40)
boot = lines(tau, np.repeat(Y[:40], 40, 0), W)[1].reshape(40, 40).std(1, ddof=1)
assert 0.77 < (abs(b[:40] - truth) < 1.96*boot).mean() <= 1
```

=== codechallenge | ols-quantile-real | Is the fan real?
skills: ols.quantile-regression
minutes: 13
level: advanced

The 90 % line rises by 69 centimes a franc and the 10 % line by 40. Could a town without a fan have shown that by chance?

Do not compare two intervals. Both lines come from the same families, so their errors go together. Bootstrap the difference itself.

The function `slopes(tau, W)` fits a line in many towns at once. Each row of `W` says how often each of the 235 families lives in that town. Draw 200 towns of 235 families, with replacement, as the table `W`. Then compute the 200 differences `gaps`, their standard deviation `se`, and the limits `low` and `high` that leave 2.5 % of them on either side.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
n = len(x)

def slopes(tau, W):
    # quantile slopes for many towns at once. Every row of W says how
    # often each family is in that town. Weighted least squares, again
    # and again, with weights that turn squares into check losses.
    z = (x - x.mean())/x.std()
    q = W
    for step in range(50):
        s0, s1, s2 = q.sum(1), (q*z).sum(1), (q*z*z).sum(1)
        c = 0 if step == 0 else (2*tau - 1)*W
        t0, t1 = (q*y + c).sum(1), ((q*y + c)*z).sum(1)
        b = (s0*t1 - s1*t0)/(s0*s2 - s1**2)
        a = (t0 - b*s1)/s0
        miss = abs(y - a[:, None] - b[:, None]*z)
        q = W/np.maximum(miss, 20*.75**step + 1e-3)
    return b/x.std()

# the town as it is: every family once
real = np.ones((1, n))
gap = (slopes(.9, real) - slopes(.1, real))[0]
rng = np.random.default_rng(1)

W = ...
gaps = ...
se = ...
low, high = ...
```

```python tests
assert np.shape(W) == (200, n) and (np.sum(W, 1) == n).all(), \
    "W: one row for each of 200 towns, 235 families in every town"
assert (W == 0).any(1).all() and np.max(W) > 1, \
    "with replacement, some families come twice and others not at all"
assert np.shape(gaps) == (200,), "gaps: one difference for each town"
few = slopes(.9, W[:4]) - slopes(.1, W[:4])
assert np.allclose(gaps[:4], few), \
    "gaps: both lines must come from the same town"
assert np.isclose(se, np.std(gaps, ddof=1), rtol=.01), \
    "se: the standard deviation of the gaps"
assert np.allclose([low, high], np.percentile(gaps, [2.5, 97.5])), \
    "low and high: the 2.5th and the 97.5th percentile of the gaps"
print(f"The gap is {gap:.2f} francs a franc, standard error {se:.3f}.")
print(f"95 % of the towns put it between {low:.2f} and {high:.2f}.")
print(f"Towns without a fan: {np.sum(gaps <= 0)} of 200.")

# the picture for the paper: the slope at every place, with its band
import matplotlib.pyplot as plt
place = np.arange(1, 10)/10
rise = np.array([100*slopes(t, real)[0] for t in place])
band = np.array([196*slopes(t, W[:100]).std(ddof=1) for t in place])
plt.figure(figsize=(6, 3.7))
plt.fill_between(100*place, rise - band, rise + band, color="C1",
                 alpha=.25, lw=0)
plt.plot(100*place, rise, color="C1", lw=2, label="quantile lines")
plt.axhline(100*sm.OLS(y, sm.add_constant(x)).fit().params[1],
            color="C2", ls=":", lw=2, label="the average line")
plt.legend()
plt.xlabel("place among families with equal incomes, %")
plt.ylabel("slope, centimes a franc")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
n = len(x)

def slopes(tau, W):
    # quantile slopes for many towns at once. Every row of W says how
    # often each family is in that town. Weighted least squares, again
    # and again, with weights that turn squares into check losses.
    z = (x - x.mean())/x.std()
    q = W
    for step in range(50):
        s0, s1, s2 = q.sum(1), (q*z).sum(1), (q*z*z).sum(1)
        c = 0 if step == 0 else (2*tau - 1)*W
        t0, t1 = (q*y + c).sum(1), ((q*y + c)*z).sum(1)
        b = (s0*t1 - s1*t0)/(s0*s2 - s1**2)
        a = (t0 - b*s1)/s0
        miss = abs(y - a[:, None] - b[:, None]*z)
        q = W/np.maximum(miss, 20*.75**step + 1e-3)
    return b/x.std()

# the town as it is: every family once
real = np.ones((1, n))
gap = (slopes(.9, real) - slopes(.1, real))[0]
rng = np.random.default_rng(1)

W = rng.multinomial(n, np.full(n, 1/n), size=200)
gaps = slopes(.9, W) - slopes(.1, W)
se = np.std(gaps, ddof=1)
low, high = np.percentile(gaps, [2.5, 97.5])
```

hint: A town is 235 draws with equal chances. `rng.multinomial(n, np.full(n, 1/n), size=200)` counts how often each family was drawn.
hint: Use the same `W` for both lines: `slopes(.9, W) - slopes(.1, W)`.
hint: `np.percentile(gaps, [2.5, 97.5])` returns the two limits.
success: The whole interval is far from zero, and the picture is the one to print. "49 centimes" was the answer for nobody in particular.

=== read | ols-quantile-not | A place is not a person
skills: ols.quantile-interpretation
minutes: 7
level: advanced

A reform comes to a simulated town. A newspaper compares pay with the reform and without it. The 10th percentile is the same. So is the median, and so is the 90th. The newspaper writes that the reform did nothing.

In truth nobody earns what they would have earned. Pay moved by 6.38 euros an hour on average, up or down. Someone who would have had 26 euros has 14, and someone who would have had 14 has 26. The places in the queue are the same. The people have changed places.

## What the slope compares

::: statement What a quantile effect is
Let $d$ be given by lot. Write $y(1)$ for what a person gets with it and $y(0)$ for what the same person gets without ([one of the two is never seen](/lab/difference-in-differences/#did-idea-01)). Let both have a density. The quantile regression of $y$ on a constant and $d$ tends to the slope

$$ {#eq:qte}
\Delta_\tau = Q_\tau\big(y(1)\big) - Q_\tau\big(y(0)\big),
$$

where $Q_\tau$ is the $\tau$ quantile over all people. If nobody changes rank, so that $y(1) = g(y(0))$ with a rising $g$, then $\Delta_\tau$ is the effect on the person who stands at $\tau$. Otherwise it need not be the effect on anybody.
:::

::: proof Two groups, two quantiles
With a dummy the loss splits into two sums, one for each group, and each group has a constant to itself. Each sum is smallest at the quantile of its group. The lot makes the groups fair samples of $y(0)$ and $y(1)$. That gives [eq:qte].

Let $q = Q_\tau(y(0))$ and let $g$ rise. The people with $y(0) \le q$ are the same as those with $g(y(0)) \le g(q)$, a share $\tau$ of all. So $Q_\tau(y(1)) = g(q)$, and the slope is $g(q) - q$, which is what happens to the person at $q$.

In the town $g(y) = 40 - y$, which falls, and pay is spread symmetrically around 20. Both distributions are the same, and every $\Delta_\tau$ is zero.
:::

The average has a privilege here. The average of all the changes is the change of the average, whoever moves where. **Averages add up, and quantiles do not.**

Would a larger study find out who moved? No, however large it is. The two distributions fit this town, and they fit a town in which the reform touched nobody. Of the two pays of each person only one is ever seen.

::: practice How to say it
- Write "The course raised the 90th percentile of pay by 500 euros", not "The best paid gained 500 euros".
- If you need persons, argue that nobody changes rank. That can be tested in part [@dong2018]. Instruments for quantiles rest on a condition of this kind [@chernozhukov2005].
- For a forecast the place is all you want, and the same check loss judges it: [quantiles of tomorrow](/lab/univariate-time-series-forecasting/#forecast-distributions-idea).
:::

```python check
import numpy as np
rng = np.random.default_rng(1)
y0 = 20 + 4*rng.normal(size=400000)
y1 = 40 - y0
assert np.allclose(np.quantile(y1, [.1, .5, .9]), np.quantile(y0, [.1, .5, .9]), atol=0.05)
assert abs(abs(y1 - y0).mean() - 6.38) < 0.03 and round(8*np.sqrt(2/np.pi), 2) == 6.38
```

=== read | ols-quantile-town | Whose 90th percentile is it?
skills: ols.quantile-interpretation
minutes: 8
level: advanced

Among families with equal incomes the 90th percentile of food spending rises by 69 centimes a franc. A minister hears that number. Take the 235 families for a whole town. If every income in it rose by a franc, would the 90th percentile *of the town* rise by 69 centimes?

It would rise by 58.

| Slope, centimes a franc | 10th percentile | 90th percentile |
|---|---|---|
| among families with equal incomes | 40 | 69 |
| in the whole town | 50 | 58 |

Both rows are right. The first asks who eats much *for their income*. The second asks who eats much. Papers call the first conditional and the second unconditional.

## A level line through the fan

By the lines from 1 to 99 % the town's 90th percentile stands at 969 francs. (Counted in the data it is 933, and the answer would be 59.) Draw a level line through the fan at 969, and see whom it meets:

| It crosses the line at | where the income is | and the slope |
|---|---|---|
| 90 % | 1,310 francs | 69 |
| 75 % | 1,410 | 64 |
| 50 % | 1,580 | 56 |
| 25 % | 1,840 | 47 |
| 10 % | 2,140 | 40 |

Who are the families up here? They earn 1,560 francs on average, and the whole town 982. Among their equals they stand near place 60. Below an income of 1,240 francs even the 99 % line stays under 969, so appetite alone brings hardly anybody up here.

Now give everybody a franc more. Each of these places rises by the slope of its own line, and the town's percentile rises by their average. The upper lines count for more in it, because more families live near 1,400 francs than near 2,000.

::: statement The percentile of everybody
Let $q$ be the $\tau$ quantile of $y$ over the whole town. Raise every $x$ a little, and let people with a given $x$ behave as such people do now. Then $q$ rises at a rate that is an average of the slopes of the quantile lines. Each person enters with the slope of the line that passes through $q$ at their $x$. The weight is $f(q \mid x)/f(q)$: the density of $y$ at $q$ among people with their $x$, over the density in the whole town.
:::

::: proof Move the town, find the new place
The quantile solves $\E[F(q \mid x)] = \tau$, where $F(\cdot \mid x)$ is the distribution of $y$ among people with that $x$. Raise all $x$ by $\delta$ and differentiate:

$$
f(q)\,\frac{dq}{d\delta} = -\E\!\left[\frac{\partial F(q \mid x)}{\partial x}\right].
$$

Let $Q(u \mid x)$ be the quantile line at $u$, and $u$ the place of $q$, so $Q(u \mid x) = q$. Moving $x$ with $u$ fixed keeps $F(Q(u \mid x) \mid x) = u$. Hence $-\partial F/\partial x = f(q \mid x)\,\partial Q/\partial x$. Divide by $f(q)$. The weights average to one, because $f(q)$ is the average of $f(q \mid x)$.
:::

The statement leans on half a sentence: "let people with a given $x$ behave as such people do now". A family that rises to 1,500 francs must eat as families with 1,500 francs eat today. No quantile can show that. It is a question about causes, as in [lesson 6](/lab/ordinary-least-squares/#ols-controls-leftover).

::: pitfall The shortcut can leave the road
Firpo, Fortin and Lemieux answer the minister with a regression of a transformed $y$ on $x$ [@firpo2009]. Run it here by least squares, with the usual estimate of the density, and it says 15 and 80 centimes. Neither can belong to these lines, because the answer is an average of their slopes, and all 99 lie between 28 and 73. The transformed $y$ only says whether a family is above the percentile, and a straight line is a poor picture of a chance.
:::

::: practice Before you multiply
- Say whose percentile it is: of people alike in x, or of everybody.
- Check that an answer for everybody lies between the smallest and the largest slope of the lines.
- Write: "With 100 francs more for everybody the town's 90th percentile would rise by 58 francs. This assumes that families eat as those with that income do now."
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import gaussian_kde
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
z, u = (x - x.mean())/x.std(), np.arange(1, 100)[:, None]/100
W = np.ones((99, len(x)))
q = W
for s in range(150):
    c = 0 if s == 0 else 2*u - 1
    s0, s1, s2 = q.sum(1), (q*z).sum(1), (q*z*z).sum(1)
    t0, t1 = (q*y + c).sum(1), ((q*y + c)*z).sum(1)
    b = (s0*t1 - s1*t0)/(s0*s2 - s1**2)
    a = (t0 - b*s1)/s0
    q = W/np.maximum(abs(y - a[:, None] - b[:, None]*z), 20*.9**s + 1e-3)
a, b = (a - b*x.mean()/x.std())[:, None], (b/x.std())[:, None]
assert round(100*b[9, 0]) == 40 and round(100*b[89, 0]) == 69
town = lambda more: a + b*(x + more)
rate = [(np.quantile(town(50), t) - np.quantile(town(-50), t))/100 for t in (.1, .9)]
assert np.allclose(rate, [.50, .58], atol=0.012), rate
assert abs(np.quantile(town(100), .9) - np.quantile(town(0), .9) - 58) < 1.5
top = np.quantile(town(0), .9)
assert round(top) == 969 and round(np.quantile(y, .9)) == 933
cross = [(top - a[k - 1, 0])/b[k - 1, 0] for k in (90, 75, 50, 25, 10)]
assert np.allclose(cross, [1310, 1410, 1580, 1840, 2140], atol=6), cross
assert ((x > 1300) & (x < 1500)).sum() > 2*((x > 1900) & (x < 2100)).sum()
for level, says in ((np.quantile(y, .9), 59), (np.quantile(town(0), .1), 50), (top, 58)):
    near = abs(town(0) - level) < 15
    assert round(100*(near*b).sum()/near.sum()) == says
assert abs((top - a[98, 0])/b[98, 0] - 1240) < 12 and round(x.mean()) == 982
assert abs((near*x).sum()/near.sum() - 1560) < 15 and abs((near*u).sum()/near.sum() - .6) < 0.02
assert 28 < 100*b.min() and 100*b.max() < 73
for t, says in ((.1, 15), (.9, 80)):
    v = np.quantile(y, t)
    r = v + (t - (y <= v))/gaussian_kde(y)(v)[0]
    assert round(100*np.polyfit(x, r, 1)[0]) == says
```

=== quiz | ols-quantile-read | Eleven per cent at the top
skills: ols.quantile-interpretation
minutes: 3
level: applied

The logarithm of pay is regressed on years of school. The slope is 0.06 at the 10th percentile, 0.08 at the median and 0.11 at the 90th. What does the 0.11 say?

- [ ] A well-paid person would earn about 11 % more with one more year. :: The line follows no person. Those at the top of one group need not be those of the next.
- [ ] School pays more for the able. :: Nobody measured ability. The upper places may hold the able, the lucky, or people in rich cities.
- [ ] Among the best-paid tenth of all people, a year goes with 11 %. :: That group would be chosen by its pay. The line uses everybody.
- [x] With one more year, the group's 90th percentile is about 11 % higher. :: One place in one group, compared with the same place in the next.
hint: Is the 90th percentile a person?
explain: A quantile slope compares the same place in neighbouring groups. That the slopes grow says that pay spreads out with schooling.

=== numeric | ols-quantile-bakery | How many loaves for tomorrow?
skills: ols.quantile-regression
minutes: 6
level: applied

A bakery decides tonight. A loaf left over costs it 0.50 euros. A customer who finds the shelf empty costs it 2.00 euros of profit. Tomorrow's demand is about normal, with a mean of 200 loaves and a standard deviation of 25.

| Share of a normal variable below | 75 % | 80 % | 90 % | 95 % |
|---|---|---|---|---|
| Standard deviations above the mean | 0.67 | 0.84 | 1.28 | 1.64 |

How many loaves should it bake?

answer: 221
tol: 1
unit: loaves
hint: Too few costs 2.00 a loaf, too many 0.50. Which $\tau$ has such prices?
hint: $\tau$ = 2.00/(2.00 + 0.50). Then look into the table.
explain: The cost is a check loss with a share of 2.00/2.50 = 80 %. The 80th percentile of demand is 200 + 0.84 × 25 = 221. Baking the average would be right only if both mistakes cost the same.

```python check
from scipy.stats import norm
answer = 200 + 25*norm.ppf(2/(2 + .5))
```

=== quiz | ols-quantile-country | One more year of school for everybody
skills: ols.quantile-interpretation
minutes: 4
level: advanced

The logarithm of pay is regressed on years of school, at many places. The slope grows from place to place: 0.05 at the lowest, 0.11 at the 90th percentile, 0.12 at the highest. Now everybody in the country gets one more year. People with a given schooling go on earning what such people earn today. How far does the country's 90th percentile of pay rise?

- [ ] By about 11 %, the slope of the line at 90 %. :: That line follows a place among people with equal schooling. The country's 90th percentile mixes many such groups.
- [x] By some share between about 5 and 12 %. :: It is an average of the slopes. Which average depends on who stands at the country's 90th percentile.
- [ ] By about 12 %, since the best paid stand at the highest place. :: Many of them are there through long schooling, and stand in the middle among their equals.
- [ ] By more than 12 %, since schooling spreads pay out. :: An average of slopes cannot be larger than the largest of them.
hint: Do all people at the country's 90th percentile have the same schooling?
explain: Let everybody keep their place among equals, which makes no difference to the percentiles. Then each pay rises by the slope at that place, and the country's percentile rises by an average of slopes. For Engel's families the line at 90 % says 69 centimes, and the whole town says 58.

=== case | ols-quantile-minimum | The headline from the fifth row
skills: ols.quantile-interpretation, ols.quantile-regression
minutes: 9
level: applied

A city gave places on a training course by lot to half of 4,000 applicants. Two years later it reports yearly earnings, in euros.

| | Without | With | Difference (standard error) |
|---|---|---|---|
| 10th percentile | 0 | 0 | 0 (0) |
| 25th percentile | 120 | 480 | 360 (170) |
| Median | 1,900 | 2,650 | 750 (240) |
| 75th percentile | 4,800 | 5,300 | 500 (310) |
| 90th percentile | 8,900 | 8,400 | −500 (640) |
| Average | 3,150 | 3,420 | 270 (190) |

The press release says: "The course works for the middle, does nothing for the poorest and harms the strongest."

step: "It does nothing for the poorest." What does the first row show?
- [ ] That those who would have earned least gained nothing. :: Nobody knows who they would have been. The row compares two places.
- [x] That in both groups at least a tenth earned nothing. :: They need not be the same kind of people, and some of them may have been moved.
- [ ] That the course failed, because its weakest did not improve. :: A row of zeros says how many have no earnings, and not who they are.
explain: Both groups have a pile of people without earnings, and it reaches past the 10th percentile. Report the share without earnings in each group. That share can move while this row stays at zero.

step: "It harms the strongest." What does the row for the 90th percentile support?
- [x] Nothing yet, for the interval is too wide. :: It runs from about −1,750 to 750. Few people live up there, so the place is hard to find.
- [ ] That the best tenth lost 500 euros. :: The row is about a place. The best tenth without the course need not be the best tenth with it.
- [ ] That the 90th percentile fell by 500 euros. :: Look at the standard error: a rise of 700 fits these data as well.
explain: −500 ± 1.96 × 640 reaches from −1,750 to 750. The edge of a distribution is thin, and the error grows there.

step: The median moved by 750 euros, three standard errors. The average did not move clearly. What may the city write?
- [ ] "The course raises earnings by 750 euros." :: That is one place out of five, picked after looking. And a place is not a person.
- [ ] "No effect was found", since the average decides and it did not move clearly. :: The average decides about the budget. It does not say that the distribution stood still.
- [x] All five rows, the average, and which of them was chosen beforehand. :: Then a reader can see how surprising the best of five is.
explain: Someone who reports only the best of five rows will often find something. State the main number before the data are opened, and show the rest beside it. The sentence is: "The median of earnings was 750 euros higher with the course. The average, on which the budget depends, was 270 higher with a standard error of 190."
