---
course: bayes
module: bayes-regression
title: 2 · Regression with a prior
summary: A penalty is a belief and a model is a bet. Fifty states show where a careless prior does no harm, and where it decides everything.
---

=== read | bayes-regression-idea | A penalty is a belief
skills: bayes.prior-regression
minutes: 10
level: applied

What goes with murder? The table has fifty American states in 2009 and five traits. They are poverty, families headed by one adult, schooling, city life, and the share of people who are white. In the average state 4.5 people in 100,000 were murdered.

Suppose you may look at eight states only, and must predict the other 42. Here is the typical error, over many choices of the eight.

| States you learn from | Their plain average | Least squares on five traits | The same with a modest prior |
|---|---|---|---|
| 8 | 2.5 | 2.9 | 1.8 |
| 12 | 2.5 | 2.1 | 1.8 |
| 25 | 2.5 | 1.8 | 1.8 |

With eight states, least squares does worse than ignoring the traits. Give it one sentence of knowledge, and the same eight states predict as well as 25 do without it.

The sentence is this. "One standard deviation of a trait goes with about 1 murder more or less in 100,000, and hardly ever with more than 2." It says nothing about signs. It speaks about size only: states differ by a few murders, so no single trait can be worth twenty.

::: statement Ridge is a posterior
Let $y = \alpha + X\beta + \varepsilon$ with $\varepsilon \sim \N(0, \sigma^2 I)$ and a known $\sigma$. The $k$ columns of $X$ are in standard units, with mean zero. Let the prior be flat for $\alpha$, and $\beta \sim \N(0, \sigma_0^2 I)$. Then the posterior of $\beta$ is normal, with centre and variance

$$ {#eq:ridge}
\begin{aligned}
\hat\beta &= (X'X + \lambda I)^{-1}X'y, \qquad \lambda = \frac{\sigma^2}{\sigma_0^2}, \\
V &= \sigma^2\,(X'X + \lambda I)^{-1}.
\end{aligned}
$$

Least squares returns the same $\hat\beta$ if you add $k$ rows to the data. Row $j$ holds $\sqrt{\lambda}$ in column $j$ and zeros elsewhere, also where the constant has its ones. Its outcome is zero.
:::

So the penalty of [ridge regression](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) is a sentence about size. A large λ says "effects are small". No penalty at all says "effects of any size are equally likely". The extra rows are the imagined loans of module 1 again: states that you never saw, in which nothing happens. With hundreds of coefficients the same trick carries whole models: in a [VAR](/lab/vector-autoregression/#var-bayesian-idea) the invented rows are quarters.

::: proof Two quadratics make one
The columns have mean zero, so the sum of squares has two parts: $n(\bar y - \alpha)^2$ and $\norm{y - \bar y - X\beta}^2$. Under the flat prior the first integrates to a constant. Up to constants, minus $2\sigma^2$ times the logarithm of what is left is

$$
\norm{y - \bar y - X\beta}^2 + \lambda\norm{\beta}^2 .
$$

This is what ridge makes small. Write $A = X'X + \lambda I$ and multiply out. Since $X'\bar y = 0$, it equals $\beta'A\beta - 2\beta'X'y$ plus a constant, which is

$$
(\beta - A^{-1}X'y)'A\,(\beta - A^{-1}X'y) + \text{a constant}.
$$

A density whose logarithm is $-1/(2\sigma^2)$ times this is normal, with centre $A^{-1}X'y$ and variance $\sigma^2A^{-1}$.

In least squares, the extra row $j$ adds $(0 - \sqrt{\lambda}\,\beta_j)^2$ to the sum of squares. All $k$ rows add $\lambda\norm{\beta}^2$.
:::

::: aside And the lasso?
Its penalty is a belief as well: a prior with a sharp peak at zero [@park2008]. But the lasso reports the *top* of that posterior, and only the top has exact zeros. No draw from the same posterior has one, and neither has the average of the draws.

If you believe that some effects are exactly zero, give that a chance of its own. The lesson on [thirty-two regressions](/lab/bayesian-econometrics/#bayes-regression-average) does.
:::

## What did you believe when you believed nothing?

Many people would choose a spread of 100 for each coefficient and call it uninformative. Do not argue about the word. Draw five coefficients from that prior and look at the country they make.

| Spread of each coefficient | Gap between the safest and the most violent state | R² it expects |
|---|---|---|
| 1 | 9 | 0.62 |
| 100 | 890 | 0.9999 |
| the real country | 11 | 0.64 |

The second prior expects half of the states to have fewer than no murders. It is also certain that five traits explain everything. **A prior that says nothing about each coefficient says a great deal about all of them.**

::: pitfall A prior has units
Enter poverty as a fraction, 0.14 in place of 14 %. Its coefficient becomes a hundred times larger, and the modest prior now holds it for absurd. Alone in the regression, it would keep 2 % of its size. Nothing changed but a decimal point.

A common spread makes sense only in common units. Standardise first, or give each coefficient a spread of its own.
:::

::: practice Interview your prior
- Draw data from it before you look at the real ones. Could such a country, firm or family exist?
- Print its spread in units of the outcome: "1 murder in 100,000 for one standard deviation of a trait".
- Centre it at zero only if zero is your best guess. A demand curve that slopes down deserves a centre below zero.
:::

With all fifty states λ is 2.3 against 50 on the diagonal of $X'X$, and the prior hardly matters. The effect of poverty is 0.72 without it and 0.64 with it. **For an estimate, a prior is a loan that the data pay back.** The next lesson is about a loan that is never paid back.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.statecrime.load_pandas().data
d = d.drop(index="District of Columbia")
T = d[["poverty", "single", "hs_grad", "white", "urban"]]
X, y = ((T - T.mean())/T.std(ddof=0)).to_numpy(), d["murder"].to_numpy()
assert round(y.mean(), 1) == 4.5 and round(y.max() - y.min()) == 11
ols = sm.OLS(y, sm.add_constant(X)).fit()
assert round(ols.rsquared, 2) == 0.64 and round(ols.params[1], 2) == 0.72
lam = ols.scale
assert round(lam, 1) == 2.3
ridge = np.linalg.solve(X.T @ X + lam*np.eye(5), X.T @ y)
assert round(ridge[0], 2) == 0.64
# extra rows give the same answer, with ones for the real rows only
A = np.vstack([X, np.sqrt(lam)*np.eye(5)])
A = np.column_stack([np.r_[np.ones(50), np.zeros(5)], A])
same = np.linalg.lstsq(A, np.r_[y, np.zeros(5)], rcond=None)[0]
assert np.allclose(same[1:], ridge) and np.isclose(same[0], y.mean())
rng = np.random.default_rng(1)
for spread, gap, fit in ((1, 8.9, 0.62), (100, 890, 0.9999)):
    m = 4.5 + spread*rng.normal(size=(20000, 5)) @ X.T
    assert abs(np.median(np.ptp(m, axis=1))/gap - 1) < 0.03
    r2 = m.var(1)/(m.var(1) + lam)
    assert abs(np.median(r2) - fit) < 0.01
assert abs((m < 0).mean() - 0.5) < 0.02
f = (d["poverty"] - d["poverty"].mean()).to_numpy()/100
assert round((f @ f)/(f @ f + lam), 2) == 0.02
```

=== code | bayes-regression-states | Eight states speak for fifty
skills: bayes.prior-regression
minutes: 9
level: applied

Learn from a few states, predict the others, and repeat with another draw of states. Three forecasters compete: the plain average, least squares on five traits, and the same regression with the modest prior.

Before you run it, say how many states least squares needs to beat the plain average, and how many the one with the prior.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# Fifty states, 2009. The District of Columbia is a city: left out.
d = sm.datasets.statecrime.load_pandas().data
d = d.drop(index="District of Columbia")
traits = d[["poverty", "single", "hs_grad", "white", "urban"]]
X = ((traits - traits.mean())/traits.std()).to_numpy()
y = d["murder"].to_numpy()           # per 100,000 people

# the sentence about size: no trait is worth much more than 1
noise, spread = 1.5, 1.0
penalties = {"plain average": 1e9, "least squares": 0.0,
             "modest prior": (noise/spread)**2}
rng = np.random.default_rng(22)
# a thousand ways to shuffle the states, one in each row
order = np.array([rng.permutation(50) for _ in range(1000)])

def typical_miss(n, lam):
    # learn from the first n states of every row, predict the others
    seen, hidden = order[:, :n], order[:, n:]
    m = y[seen].mean(1, keepdims=True)
    x0 = X[seen].mean(1, keepdims=True)
    A, b = X[seen] - x0, (y[seen] - m)[:, :, None]
    At = A.transpose(0, 2, 1)
    beta = np.linalg.solve(At @ A + lam*np.eye(5), At @ b)
    error = y[hidden] - m - ((X[hidden] - x0) @ beta)[:, :, 0]
    return np.median(np.sqrt((error**2).mean(1)))

sizes = [8, 10, 12, 15, 20, 25, 30]
table = np.array([[typical_miss(n, lam) for lam in penalties.values()]
                  for n in sizes])

print("states    average  least sq.      prior")
for n, row in zip(sizes, table):
    print(f"{n:6d}" + "".join(f"{e:11.2f}" for e in row))

plt.figure(figsize=(6, 3.7))
for column, name, colour in zip(table.T, penalties, ("C3", "C2", "C1")):
    plt.plot(sizes, column, "o-", color=colour, label=name)
plt.xlabel("states to learn from")
plt.ylabel("typical error, murders per 100,000")
plt.legend()
```

Least squares needs about ten states to draw level with the average, and it is still behind the prior at thirty. The prior was ahead from the start.

The five traits did not become better predictors. The regression stopped believing in coefficients of twenty.

One number in the code goes beyond the sentence about size: the noise of 1.5. Eight states cannot tell you that. But it hardly matters. Guess anything from 1 to 3.5, and the error with eight states stays between 1.8 and 1.9.

```python check
prior, ols, average = table[:, 2], table[:, 1], table[:, 0]
assert ols[0] > average[0] and ols[2] < average[2]
assert (prior < ols).all() and (prior < average).all()
told = [[2.5, 2.9, 1.8], [2.5, 2.1, 1.8], [2.5, 1.8, 1.8]]
assert abs(table[[0, 2, 5]] - told).max() < 0.06, table
guess = [typical_miss(8, s**2) for s in (1, 1.5, 2, 2.5, 3, 3.5)]
assert 1.75 < min(guess) and max(guess) < 1.95, guess
```

=== read | bayes-regression-evidence | Eight to one for, thirteen to one against
skills: bayes.model-evidence
minutes: 12
level: applied

Does poverty belong in the regression, once the share of families headed by one adult is in it? In the usual table its t statistic is 3.0.

Two people take the Bayesian road, with the same fifty states. One finds that the data speak for poverty, by 8.5 to 1. The other finds that they speak against it, by 13 to 1. Neither made a mistake. One line of code differs: how far from zero the prior lets a coefficient lie.

## A model is a bet

A model, together with its prior, tells you before the data how probable every possible data set is. It has one unit of probability to spread over all of them. The height it had put at the data that came is its **evidence**:

$$
p(y \mid M) = \int p(y \mid \beta, M)\,p(\beta \mid M)\,d\beta .
$$

This is the likelihood averaged over the prior. It is not the likelihood at its top. A model with one more coefficient can reach a higher top, but it has spread its bet over more outcomes. Where both models had bet, the smaller one had put more on the spot. Nobody added a penalty for size. A bet that is spread thin is thin everywhere.

::: statement What evidence is, and how it goes wrong
**A record.** For any model, and with the observations in any order,

$$ {#eq:record}
\log p(y) = \sum_{t=1}^{n} \log p(y_t \mid y_1, \dots, y_{t-1}).
$$

**One coefficient.** Let $\hat\beta \sim \N(\beta, \se^2)$ with a known standard error, and let $t = \hat\beta/\se$. Model $M_0$ says $\beta = 0$. Model $M_1$ says $\beta \sim \N(0, \sigma_0^2)$. With $r = \sigma_0^2/\se^2$, the data multiply the odds for $M_1$ by

$$ {#eq:odds}
\frac{p(\hat\beta \mid M_1)}{p(\hat\beta \mid M_0)} = \frac{1}{\sqrt{1+r}}\,\exp\!\Big(\frac{t^2}{2}\cdot\frac{r}{1+r}\Big).
$$

**The limit.** For every fixed $t$, however large, this goes to zero as $r$ grows without limit.
:::

So evidence is a record. **It is the score of a forecaster who starts with nothing but the prior** and learns as the observations come in. The last line says how it fails.

::: proof Three short steps
**The record.** The joint density of $n$ observations is the density of the first, times that of the second given the first, and so on. Take logarithms. The product does not depend on the order in which you split it.

**One coefficient.** Under $M_0$ the estimate is $\N(0, \se^2)$. Under $M_1$ it is $\beta$ plus noise, a sum of two independent normals, so it is $\N(0, \se^2 + \sigma_0^2)$. The ratio of the two densities at $\hat\beta$ is

$$
\frac{\se}{\sqrt{\se^2+\sigma_0^2}}\,\exp\!\Big(\frac{\hat\beta^2}{2\se^2} - \frac{\hat\beta^2}{2(\se^2+\sigma_0^2)}\Big).
$$

Divide everything by $\se^2$. The bracket is $\tfrac{t^2}{2}\big(1 - \tfrac{1}{1+r}\big)$.

**The limit.** The exponential never exceeds $e^{t^2/2}$, and the factor in front of it goes to zero as $r$ grows.
:::

Here is [eq:odds] for a t statistic of 3, the odds in favour of an effect.

| Spread of the prior, in standard errors | 1 | 3 | 10 | 100 | 1,000 |
|---|---|---|---|---|---|
| Odds for the effect | 6.7 | 18 | 8.6 | 0.9 | 0.09 |

That is the whole quarrel about poverty. The first person's prior is worth one state of the fifty. So its spread is the root of 50, about seven standard errors. The second person wanted to be neutral and took a prior a hundred and forty times wider. It bets on effects of 200 murders in 100,000, and the data are nowhere near them. (With the noise estimated as well, 12 to 1 becomes 8.5 to 1.)

The table has a top. For any $t$ above 1 it lies at $r = t^2 - 1$ and is worth $e^{(t^2-1)/2}/t$. Put in 1.96 and you get 2.1. So with a bell around zero as the alternative, **a p-value of 0.05 is never worth more than about two to one.** Berger and Sellke allowed every prior that is symmetric and falls away from zero, with even odds at the start. At a p-value of 0.05 the null still keeps a chance of at least 0.29 [@berger1987].

## Two roads to infinity

The ratio $r$ can grow because the prior is wide. It can also grow because the sample is large while $t$ stands still. Jeffreys had seen both in the 1930s. Lindley made the second famous in 1957 as a paradox. Bartlett added in the same year that a prior without any limit gives a "silly answer": endless support for the null [@wagenmakers2022].

Take the average of a million people, with a t of 1.96. The test says: significant at 5 %. If the prior's spread is one person's standard deviation, the odds are 146 to 1 for no effect. Who is right?

Both, about different questions. The test asks whether the estimate would be surprising if the effect were exactly zero. The odds ask which of two bets had put more on it. The estimate is a five-hundredth of a standard deviation. "Zero" had bet on tiny numbers, "anything up to one standard deviation" had not. What decides is whether an exact zero is a live possibility. A pill can be useless. If nobody believes in an exact zero, drop both, and report the size with its interval.

::: pitfall A flat prior is harmless only on what the models share
A flat prior on the constant or on the noise cancels, because every model carries the same one. A flat prior on the coefficient under test does not. Its height is arbitrary, and the arbitrary number goes straight into the odds. Software will print them without a word.
:::

::: practice When you compare models
- Say the spread in words before you compute: "effects above 3 murders in 100,000 would astonish me".
- No idea? Make the prior worth one observation, so that $r = n$. Then minus twice the log of the odds is close to the difference in [BIC](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-idea).
- Print the odds for spreads from a third of yours to three times yours. If the verdict turns, say so.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
d = sm.datasets.statecrime.load_pandas().data
d = d.drop(index="District of Columbia")
y = (d["murder"] - d["murder"].mean()).to_numpy()
def r2(cols):
    A = (d[cols] - d[cols].mean()).to_numpy()
    return 1 - ((y - A @ np.linalg.lstsq(A, y, rcond=None)[0])**2).sum()/(y @ y)
small, large = r2(["single"]), r2(["single", "poverty"])
t = np.sqrt((large - small)/((1 - large)/47))
assert round(t, 1) == 3.0
def log_ev(R, k, g, n=50):
    return ((n - 1 - k)*np.log(1 + g) - (n - 1)*np.log(1 + g*(1 - R)))/2
gain = lambda g: np.exp(log_ev(large, 2, g) - log_ev(small, 1, g))
assert round(gain(50), 1) == 8.5 and round(1/gain(1e6)) == 13
bic = 50*np.log((1 - small)/(1 - large)) - np.log(50)
assert abs(2*np.log(gain(50)) - bic) < 0.7
odds = lambda t, r: np.exp(t*t/2*r/(1 + r))/np.sqrt(1 + r)
told = {1: 6.7, 3: 18, 10: 8.6, 100: 0.9, 1000: 0.09}
for s, o in told.items():
    assert np.isclose(odds(3, s*s), o, rtol=0.02)
assert round(odds(t, 50)) == 12
assert round(np.sqrt(50)) == 7 and round(np.sqrt(1e6/50)) == 141
# that prior in murders per 100,000 for one sd of poverty: about 200
assert 180 < np.sqrt(1e6/50)*1.475 < 230
grid = np.linspace(0.01, 60, 200001)
for q in (1.96, 3.0):
    top = np.exp((q*q - 1)/2)/q
    assert np.isclose(odds(q, grid).max(), top, rtol=1e-6)
assert round(np.exp((1.96**2 - 1)/2)/1.96, 1) == 2.1
# symmetric and falling away from zero: a mixture of flats around zero
flat = (norm.cdf(grid - 1.96) - norm.cdf(-grid - 1.96))/(2*grid)
assert round(1/(1 + (flat/norm.pdf(1.96)).max()), 2) == 0.29
assert round(1/odds(1.96, 1e6)) == 146
assert np.isclose(1.96/1000, 1/500, rtol=0.03)
```

=== interactive | bayes-regression-dial | Spread the bet too thin
skills: bayes.model-evidence
minutes: 6
level: applied
param: t | Estimate, in standard errors | 0 to 5 by 0.1 | 3
param: spread | Spread of the prior, in standard errors | 0.5 to 60 by 0.5 | 7

Two models bet on where the estimate will fall. "No effect" bets close to zero. "Some effect" bets on a wider range, and each has the same amount to spend. The dots are what they had put on the estimate that came.

Widen the prior and watch the second dot. Then find the narrowest and the widest prior that still give odds above 5 to 1 for an effect.

```python
import numpy as np
import matplotlib.pyplot as plt

t, spread = {{t}}, {{spread}}
wide = np.sqrt(1 + spread**2)

def bell(x, s):
    return np.exp(-0.5*(x/s)**2)/(s*np.sqrt(2*np.pi))

x = np.linspace(-8, 8, 801)
nothing, effect = bell(t, 1), bell(t, wide)
odds = effect/nothing

plt.figure(figsize=(6, 3.7))
plt.fill_between(x, bell(x, 1), color="C3", alpha=0.25)
plt.plot(x, bell(x, 1), color="C3", label="no effect")
plt.fill_between(x, bell(x, wide), color="C1", alpha=0.25)
plt.plot(x, bell(x, wide), color="C1", label="some effect")
plt.axvline(t, color="C0", ls=":")
plt.plot([t], [nothing], "o", color="C3")
plt.plot([t], [effect], "o", color="C1")
plt.xlabel("estimate, in standard errors")
plt.ylabel("what each model had bet")
plt.ylim(0, 0.42)
plt.legend()

if odds >= 1:
    print(f"the data speak for an effect, {odds:.1f} to 1")
else:
    print(f"the data speak for no effect, {1/odds:.1f} to 1")
if t > 1:
    best = np.exp((t*t - 1)/2)/t
    at = np.sqrt(t*t - 1)
    print(f"at best: {best:.1f} to 1, with a spread of {at:.1f}")
```

At a distance of 3 the odds pass 5 to 1 for spreads between about 1 and 17. Above that the bell of "some effect" sinks, and it sinks at the data too. At a spread of 60 the odds are 1.5 to 1, and the estimate has not moved.

```python check
def odds_at(t, s):
    return np.exp(t*t/2*s*s/(1 + s*s))/np.sqrt(1 + s*s)
ok = [s for s in np.arange(0.5, 60.1, 0.5) if odds_at(3, s) > 5]
assert ok[0] == 1.0 and 16.5 <= ok[-1] <= 17.5, (ok[0], ok[-1])
assert round(odds_at(3, 60), 1) == 1.5
```

=== codechallenge | bayes-regression-record | A model is a forecaster
skills: bayes.model-evidence
minutes: 13
level: applied

Take the share of one-adult families out of both columns, as in [Frisch, Waugh and Lovell](/lab/ordinary-least-squares/#ols-controls-leftover). What is left of the murder rate, `murder`, may still move with what is left of poverty, `poverty`: `murder = b*poverty + noise`, with a noise of 1.475.

You are the forecaster. You believe that `b` is normal around `centre` with variance `var`, and you start at 0 with a variance of `spread**2`. State after state you see the poverty, announce a forecast of the murder rate with its variance, see the truth, and learn.

Write `record(x, y, spread)`, the sum of your log scores. Its exponential, over that of a forecaster who never believes in `b`, is the evidence for poverty.

```python starter
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm

d = sm.datasets.statecrime.load_pandas().data
d = d.drop(index="District of Columbia")
d = d[["murder", "poverty", "single"]]
Z = ((d - d.mean())/[1, d["poverty"].std(ddof=0), 1]).to_numpy()
left = Z[:, :2] - np.outer(Z[:, 2], Z[:, 2] @ Z[:, :2]/(Z[:, 2] @ Z[:, 2]))
murder, poverty, noise = left[:, 0], left[:, 1], 1.475

def record(x, y, spread):
    centre, var, score = 0.0, spread**2, 0.0
    for xi, yi in zip(x, y):
        forecast = ...
        # the noise and the doubt about b
        forecast_var = ...
        score += norm.logpdf(yi, forecast, np.sqrt(forecast_var))
        gain = var*xi/forecast_var
        centre += ...            # learn from the surprise
        var *= 1 - gain*xi
    return score

never = norm.logpdf(murder, 0, noise).sum()
modest = np.exp(record(poverty, murder, 1.5) - never)
```

```python tests
from scipy.stats import multivariate_normal
one = record(np.array([2.0]), np.array([3.0]), 1.0)
assert np.isfinite(one), "return one number, the sum of the scores"
assert not np.isclose(one, norm.logpdf(3, 0, noise)), \
    "you may be wrong about b as well: add xi**2*var to the variance"
assert np.isclose(one, norm.logpdf(3, 0, np.hypot(noise, 2))), \
    "for one state: the forecast is 0, its variance noise**2 + xi**2*var"
for spread in (0.5, 1.5, 300.0):
    C = noise**2*np.eye(50) + spread**2*np.outer(poverty, poverty)
    whole = multivariate_normal.logpdf(murder, np.zeros(50), C)
    got = record(poverty, murder, spread)
    told = f"the first state is right, but {got:.1f} should be {whole:.1f}"
    assert np.isclose(got, whole, atol=1e-6), \
        told + ": move the centre by gain times the surprise"
i = np.random.default_rng(0).permutation(50)
assert np.isclose(record(poverty[i], murder[i], 1.5),
                  record(poverty, murder, 1.5)), "the order cannot matter"
wide = np.exp(record(poverty, murder, 300.0) - never)
print(f"spread 1.5 murders:  {modest:.0f} to 1 for poverty")
print(f"spread 300 murders:  {1/wide:.0f} to 1 against it")
print("Any order gives the same record.")
```

```python solution
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm

d = sm.datasets.statecrime.load_pandas().data
d = d.drop(index="District of Columbia")
d = d[["murder", "poverty", "single"]]
Z = ((d - d.mean())/[1, d["poverty"].std(ddof=0), 1]).to_numpy()
left = Z[:, :2] - np.outer(Z[:, 2], Z[:, 2] @ Z[:, :2]/(Z[:, 2] @ Z[:, 2]))
murder, poverty, noise = left[:, 0], left[:, 1], 1.475

def record(x, y, spread):
    centre, var, score = 0.0, spread**2, 0.0
    for xi, yi in zip(x, y):
        forecast = xi*centre
        forecast_var = noise**2 + xi**2*var
        score += norm.logpdf(yi, forecast, np.sqrt(forecast_var))
        gain = var*xi/forecast_var
        centre += gain*(yi - forecast)
        var *= 1 - gain*xi
    return score

never = norm.logpdf(murder, 0, noise).sum()
modest = np.exp(record(poverty, murder, 1.5) - never)
```

hint: Your forecast is the state's poverty times your best guess: `xi*centre`.
hint: You can be wrong for two reasons, so two variances add up: `noise**2 + xi**2*var`.
hint: Move the centre by `gain` times the surprise, `yi - forecast`.
success: You computed an integral over all coefficients without integrating: by keeping the score of a forecaster.

=== read | bayes-regression-average | Thirty-two regressions, one answer
skills: bayes.model-evidence
minutes: 11
level: applied

Each of the five traits can be in or out. That makes 32 regressions. Give all of them the same chance before the data, give the coefficients a prior worth one state, and let the evidence speak.

| In the regression | Its probability | Its effect of poverty |
|---|---|---|
| poverty, one-adult families | 0.51 | 0.71 |
| these two and the share of white people | 0.08 | 0.67 |
| one-adult families, schooling | 0.08 | 0 |
| the first two and city life | 0.08 | 0.76 |
| the first two and schooling | 0.07 | 0.65 |
| one-adult families alone | 0.06 | 0 |
| the 26 others together | 0.12 | |

The best regression is as likely wrong as right. A paper that prints it and no other says that one standard deviation of poverty goes with 0.71 more murders, give or take 0.24.

Average the effect over all 32, each with its probability. It is 0.55, give or take 0.37. The second spread is half as large again. The difference is the doubt about the model, and a single table hides it.

::: statement Averaging, and in whose eyes it never loses
After the data, model $j$ has probability $w_j$, with $\sum_j w_j = 1$.

**The spread.** If a quantity has mean $b_j$ and variance $v_j$ in model $j$, then over all models it has

$$
\bar b = \sum_j w_j b_j, \qquad \text{variance} = \sum_j w_j v_j + \sum_j w_j (b_j - \bar b)^2 .
$$

**The score.** Let model $j$ give a new observation the density $f_j$, and let $f = \sum_j w_j f_j$. If the new observation is drawn from $f$, then for every density $g$, and so for each $f_j$,

$$ {#eq:never}
\E[\log f(y)] \;\ge\; \E[\log g(y)].
$$
:::

::: proof Two lines each
**The spread.** Draw the model first and the quantity second. The mean is the average of the means. The variance is the average variance within the models plus the variance of the means between them.

**The score.** For every positive $x$, $\log x \le x - 1$. So $\E[\log(g/f)] \le \E[g/f] - 1$. The expectation is taken under $f$, which gives $\int (g/f)\,f\,dy - 1 \le 0$, because $g$ has an area of at most one where $f$ is positive.
:::

The chance that poverty belongs in the regression is the sum over all models that hold it: 0.78. This is its **inclusion probability**. For one-adult families it is 0.99, for schooling 0.21, for the other two about 0.15.

Economists met this problem with growth. In 2004 Sala-i-Martin, Doppelhofer and Miller averaged over regressions with 67 candidate causes. They found 18 that were robustly related to growth [@salaimartin2004]. Fernández, Ley and Steel saw the probability spread widely over many models, and the average predicted better than any single one [@fernandez2001].

::: aside The evidence of a regression, in closed form
Take the means out. Let the constant and $\log\sigma^2$ have flat priors, which all models share. Given $\sigma^2$, let the $k$ coefficients be $\N(0,\; g\,\sigma^2(X'X)^{-1})$. This is Zellner's **g prior**, and $g = n$ makes it worth one observation. A regression with fit $R^2$ then has, against the empty one, the evidence

$$ {#eq:g}
\frac{(1+g)^{(n-1-k)/2}}{\big(1 + g(1-R^2)\big)^{(n-1)/2}} .
$$

*Why.* Let $P$ project on the columns of $X$. Given $\sigma^2$, the outcome is $X\beta$ plus noise, so it is normal with variance $\sigma^2(I + gP)$ in the $n-1$ directions that are left. This matrix has $k$ eigenvalues $1+g$ and the others are 1. Its inverse is $I - \tfrac{g}{1+g}P$. So the density is proportional to

$$
\sigma^{-(n-1)}(1+g)^{-k/2}\exp\!\Big(-\frac{y'y}{2\sigma^2}\cdot\frac{1+g(1-R^2)}{1+g}\Big).
$$

Integrate over $\sigma^2$ with weight $1/\sigma^2$. The result is proportional to $(1+g)^{-k/2}$ times the last fraction to the power $-(n-1)/2$. The empty model has $k = 0$ and $R^2 = 0$, so its value is 1. Collect the powers of $1+g$.
:::

::: pitfall Never loses, if the truth is on the list
The condition in [eq:never] does the work. The new observation comes from $f$ if one of your models is true and your weights are fair odds. In practice no model on the list is true. As the data grow, the weights then run to the one that is nearest, and the averaging quietly stops.

**Stacking** chooses the weights for how well the mixture predicts data that were left out. Yao and co-authors recommend it when the truth is not among the candidates [@yao2018]. Averaging asks which model is true. Stacking asks which mixture predicts.
:::

::: practice What to print
- The five best models with their probabilities, and how much is left for all others.
- Inclusion probabilities, and the averaged effect with its full spread.
- What the prior over models expects. Even odds for each of 67 candidates means that you expect 33 of them to matter.
- One influential row at a time. With the District of Columbia back in the table, the chance for poverty falls from 0.78 to 0.60, and another model leads.
:::

Steel's survey is the one to keep at hand [@steel2020].

```python check
import itertools
import numpy as np
import statsmodels.api as sm
full = sm.datasets.statecrime.load_pandas().data
names = ["poverty", "single", "hs_grad", "white", "urban"]
def all32(d):
    X, y = d[names], d["murder"]
    X, y = ((X - X.mean())/X.std(ddof=0)).to_numpy(), (y - y.mean()).to_numpy()
    n = g = len(y)
    out = {}
    for k in range(6):
        for c in itertools.combinations(range(5), k):
            b, v, R = np.zeros(5), np.zeros(5), 0.0
            if c:
                A = X[:, c]
                f = np.linalg.lstsq(A, y, rcond=None)[0]
                R = 1 - ((y - A @ f)**2).sum()/(y @ y)
                b[list(c)] = g/(1 + g)*f
                s2 = (y @ y)*(1 + g*(1 - R))/(1 + g)/(n - 3)
                v[list(c)] = s2*g/(1 + g)*np.diag(np.linalg.inv(A.T @ A))
            e = ((n - 1 - k)*np.log(1 + g) - (n - 1)*np.log(1 + g*(1 - R)))/2
            out[c] = e, b, v
    e = np.array([o[0] for o in out.values()])
    w = np.exp(e - e.max())/np.exp(e - e.max()).sum()
    return dict(zip(out, w)), {c: o[1:] for c, o in out.items()}
w, o = all32(full.drop(index="District of Columbia"))
told = {(0, 1): (0.51, 0.71), (0, 1, 3): (0.08, 0.67), (1, 2): (0.08, 0),
        (0, 1, 4): (0.08, 0.76), (0, 1, 2): (0.07, 0.65), (1,): (0.06, 0)}
for c, (p, b) in told.items():
    assert round(w[c], 2) == p and round(o[c][0][0], 2) == b, (c, w[c], o[c])
assert sorted(w, key=w.get)[-6:][::-1] == list(told)
assert round(1 - sum(w[c] for c in told), 2) == 0.12
mean = sum(w[c]*o[c][0][0] for c in w)
var = sum(w[c]*(o[c][1][0] + (o[c][0][0] - mean)**2) for c in w)
assert (round(mean, 2), round(np.sqrt(var), 2)) == (0.55, 0.37)
assert round(np.sqrt(o[(0, 1)][1][0]), 2) == 0.24
share = [sum(p for c, p in w.items() if j in c) for j in range(5)]
assert np.allclose(np.round(share, 2), [0.78, 0.99, 0.21, 0.15, 0.14])
w, o = all32(full)
assert round(sum(p for c, p in w.items() if 0 in c), 2) == 0.60
assert max(w, key=w.get) == (0, 1, 2)
```

=== code | bayes-regression-scales | Put every regression on the scales
skills: bayes.model-evidence
minutes: 10
level: applied

All 32 regressions again, and now for every width of the prior, from one worth fifty states to one worth next to nothing. The lines show the chance that each trait belongs in the regression.

What do you expect at the right-hand edge, where the prior is so wide that it "lets the data speak"?

```python
import itertools
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.statecrime.load_pandas().data
# then try it without this line
d = d.drop(index="District of Columbia")
traits = ["poverty", "single", "hs_grad", "white", "urban"]
names = ["poverty", "one-adult families", "schooling", "white",
         "city life"]
X, y = d[traits] - d[traits].mean(), d["murder"] - d["murder"].mean()
X, y, n = X.to_numpy(), y.to_numpy(), len(y)

models = [c for k in range(6) for c in itertools.combinations(range(5), k)]
member = np.array([[j in c for j in range(5)] for c in models])
size = member.sum(1)
fit = np.zeros(32)
for i, c in enumerate(models[1:], start=1):
    e = y - X[:, c] @ np.linalg.lstsq(X[:, c], y, rcond=None)[0]
    fit[i] = 1 - e @ e/(y @ y)

def probabilities(g):
    # log evidence of every regression against the empty one
    log_e = ((n - 1 - size)*np.log(1 + g)
             - (n - 1)*np.log(1 + g*(1 - fit)))/2
    w = np.exp(log_e - log_e.max())
    return w/w.sum()

for g, words in ((n, "worth one state"), (1e6, "very wide")):
    w = probabilities(g)
    best = w.argmax()
    print(f"prior {words}, best model* {w[best]:.2f}")
    for name, p, inside in zip(names, w @ member, member[best]):
        print(" *" if inside else "  ", f"{name:19s}{p:.2f}")

wide = np.geomspace(1, 1e7, 60)
chance = np.array([probabilities(g) @ member for g in wide])
plt.figure(figsize=(6, 3.7))
for j, (colour, dash) in enumerate((("C1", "-"), ("C0", "-"), ("C2", "-"),
                                    ("C3", "--"), ("C3", ":"))):
    plt.plot(wide, chance[:, j], color=colour, ls=dash, label=names[j])
plt.axvline(n, color="C3", lw=0.8)
plt.xscale("log")
plt.xlabel("width of the prior, g")
plt.ylabel("chance to belong in the regression")
plt.legend()
```

The wide prior does not let the data speak. It silences every trait but the strongest. Poverty falls from 0.78 to 0.07, and the fifty states are the same.

On the far left something else goes wrong. A prior worth as much as the whole table shrinks every coefficient by half, all models look alike, and nobody is ruled out. In between lies a range, from about 10 to 200, in which the answer hardly moves. Look for that range, and distrust an answer that has none.

Or do not choose a width at all. Give it a prior of its own, and average over it as over everything else. Liang and co-authors show that this resolves many problems of a fixed width [@liang2008]. Five priors of this kind put the chance of poverty at 0.76 or 0.77. **Here an opinion about an opinion matters far less than an opinion.**

```python check
one, wide_one = probabilities(n) @ member, probabilities(1e6) @ member
assert round(one[0], 2) == 0.78 and round(wide_one[0], 2) == 0.07
steady = [probabilities(g) @ member for g in (10, 20, 50, 100, 200)]
assert 0.73 < min(s[0] for s in steady) and max(s[0] for s in steady) < 0.79
assert min(s[1] for s in steady) > 0.98
# the width gets a prior: hyper-g, hyper-g/n, and Zellner and Siow
step = np.linspace(-7, 21, 3001)
G = np.exp(step)
E = np.array([((n - 1 - size)*np.log(1 + g)
               - (n - 1)*np.log(1 + g*(1 - fit)))/2 for g in G])
priors = [(a/2 - 1)/m*(1 + G/m)**(-a/2) for a in (3, 4) for m in (1, n)]
priors.append(np.sqrt(n/2/np.pi)*G**-1.5*np.exp(-n/2/G))
for prior in priors:
    w = (np.exp(E)*(prior*G)[:, None]).sum(0)*(step[1] - step[0])
    assert abs(w[0] - 1) < 0.01, w[0]
    poverty = (w/w.sum() @ member)[0]
    assert round(poverty, 2) in (0.76, 0.77), poverty
```

=== numeric | bayes-regression-odds | What a t of 2.5 is worth
skills: bayes.model-evidence
minutes: 4
level: applied

A coefficient is estimated with a t statistic of 2.5. Under the alternative, the prior is a bell around zero with a spread of ten standard errors. By what factor do the data raise the odds that the coefficient is not zero?

answer: 2.2
tol: 0.1
hint: In squared standard errors the estimate has variance 1 under "zero", and 101 otherwise.
hint: The factor is the ratio of two bell heights at 2.5: $e^{(t^2/2)\cdot 100/101}/\sqrt{101}$.
explain: The exponential is 22.1 and the root of 101 is 10.05, so the factor is 2.2. A p-value of 0.012 sounds far stronger than odds of two to one.

```python check
import numpy as np
from scipy.stats import norm
assert round(np.exp(3.125*100/101), 1) == 22.1
assert round(2*norm.sf(2.5), 3) == 0.012
answer = norm.pdf(2.5, 0, np.sqrt(101))/norm.pdf(2.5)
```

=== quiz | bayes-regression-million | Four million visitors and a shade of blue
skills: bayes.model-evidence
minutes: 5
level: applied

A shop shows a new shade of blue to half of four million visitors. Spending moves with a t statistic of 2.1, so p is 0.036. A colleague computes the evidence with a prior spread of one standard deviation of a visitor's spending: 110 to 1 for no effect. What do you make of it?

- [ ] The new shade works: p is below 0.05. :: The estimate is a five-hundredth of a standard deviation. Significant is not the same as large.
- [ ] One of the two must have a mistake in the code. :: Both numbers are correct. They answer different questions.
- [ ] The new shade does nothing, and that is almost certain. :: The 110 to 1 are odds against effects of the size the prior expected. A prior for tiny effects would have said up to 2.6 to 1 for an effect.
- [x] If there is an effect, it is tiny. :: A tiny effect fits a little better than exactly zero. Both fit far better than anything of the size that the prior had bet on. Report the estimate with an interval, and ask whether it pays for the change.
hint: How large is the estimate, in standard deviations of a visitor?
explain: With two halves of two million visitors, a t of 2.1 is an effect of 0.002 standard deviations. Neither p nor the odds tell you that. The estimate does.

```python check
import numpy as np
from scipy.stats import norm
odds = lambda t, r: np.exp(t*t/2*r/(1 + r))/np.sqrt(1 + r)
# the difference between two halves, in standard deviations of a visitor
se = np.sqrt(1/2e6 + 1/2e6)
assert round(1/odds(2.1, 1/se**2)) == 110
assert round(2.1*se, 3) == 0.002 and round(2*norm.sf(2.1), 3) == 0.036
assert round(odds(2.1, 2.1**2 - 1), 1) == 2.6 and odds(2.1, 1) > 2
```

=== multi | bayes-regression-wider | A thousand times wider
skills: bayes.prior-regression, bayes.model-evidence
minutes: 4
level: applied

A regression has 500 observations. The prior on its one coefficient is centred on zero, with a spread of twenty standard errors. You make the spread a thousand times wider. Which of these hardly move? Choose every one.

- [x] The centre of the posterior :: The data had 400 times the weight of the prior already.
- [x] The 95 % credible interval :: It was nearly the usual interval before, and it still is.
- [ ] The odds against a model without the coefficient :: They fall by a factor of a thousand.
- [x] The model's forecast for an average observation :: It uses the posterior of the coefficient, and that stands still.
- [ ] The chance that the coefficient belongs in the regression :: It follows the odds, all the way towards zero.
hint: Which of them speak about one model, and which compare two?
explain: Inside one model the data outvote the prior. Between two models the width of the prior goes straight into the answer and never washes out.

```python check
import numpy as np
odds = lambda t, r: np.exp(t*t/2*r/(1 + r))/np.sqrt(1 + r)
assert np.isclose(odds(3, 400)/odds(3, 400e6), 1000, rtol=0.02)
```

=== case | bayes-regression-twins | Two drivers, each a coin toss
skills: bayes.model-evidence
minutes: 8
level: applied

A bank explains house prices in 40 towns with eight candidate drivers. It averages over all 256 regressions, with a prior worth one town. An analyst writes: "Only the distance to the sea passes our bar of 0.9. We dropped the other seven."

| Driver | Chance to belong | t with all eight in |
|---|---|---|
| Distance to the sea | 0.98 | 3.2 |
| Income | 0.59 | 0.9 |
| Quality of schools | 0.50 | 0.3 |
| Parks | 0.24 | 0.9 |
| Four others | 0.18 at most | 0.8 at most |

Across the 40 towns, income and the quality of schools move together with a correlation of 0.96.

step: What do you doubt first?
- [ ] The bar. At 0.5 income and schools would both have stayed. :: By a hair, and next year by a hair they would not. The bar is not the trouble.
- [x] That income and schools can be judged one at a time. :: They stand in for each other. A model needs one of them and hardly ever both, so each looks like a coin toss.
- [ ] The prior. A flat one would have shown the truth. :: A flat prior pushes every chance down, the true one as well.
- [ ] Nothing. The t statistics confirm it. :: Twins spoil t statistics in the same way: with both in, neither is needed.
explain: A small chance for a driver can mean "useless" or "replaceable". The table cannot tell you which.

step: Which number shows the analyst what happened?
- [ ] The probability of the best single model. :: It is 0.16. That shows doubt, but not where it lies.
- [ ] The averaged effect of each of the two drivers. :: The effect is split between them as well, so both look small.
- [x] The chance that at least one of the two is in. :: It is 1.00. Dropping both was the one choice that the data rule out.
explain: Ask the question for the group. Add up the models that hold income, or schools, or both.

step: Two people call. The bank wants a price for a new town where income and schools go together as usual. The council asks whether better schools would raise prices. What does each of them get?
- [x] The bank gets the averaged forecast, the council no answer yet. :: A forecast does not care which twin does the work. A policy cares about nothing else, and these towns cannot separate schools from income.
- [ ] Both get the model with the sea and income, the stronger twin. :: The council would read that schools do not matter. The data never said so.
- [ ] Neither gets an answer before the correlation is gone. :: The bank's question has a good answer now.
explain: These towns were simulated. Schools drive prices there and income does not, and still income has the higher chance. That happens in 23 of 100 such samples. To separate them the council needs towns where one changed without the other. That is a matter of [design](/lab/experiments-discontinuities-synthetic-control/), not of averaging.

```python check
import itertools
import numpy as np
import statsmodels.api as sm
n = 40
def world(seed):
    rng = np.random.default_rng(seed)
    X = rng.normal(size=(n, 8))
    X[:, 2] = 0.95*X[:, 1] + np.sqrt(1 - 0.95**2)*X[:, 2]
    return X, 0.7*X[:, 0] + 0.8*X[:, 1] + rng.normal(size=n)
sets = [list(c) for k in range(9) for c in itertools.combinations(range(8), k)]
has = np.array([[j in c for j in range(8)] for c in sets])
k = has.sum(1)
def chances(X, y):
    X, y = X - X.mean(0), y - y.mean()
    G, b = X.T @ X, X.T @ y/np.sqrt(y @ y)
    R = np.zeros(256)
    for q in range(1, 9):
        c = np.array([s for s in sets if len(s) == q])
        half = np.linalg.solve(G[c[:, :, None], c[:, None]], b[c][:, :, None])
        R[k == q] = (b[c]*half[:, :, 0]).sum(1)
    w = ((n - 1 - k)*np.log(1 + n) - (n - 1)*np.log(1 + n*(1 - R)))/2
    w = np.exp(w - w.max())
    return w/w.sum()
X, y = world(24)
assert round(np.corrcoef(X[:, 1], X[:, 2])[0, 1], 2) == 0.96
t = sm.OLS(y, sm.add_constant(X)).fit().tvalues[1:]
assert t.round(1)[:3].tolist() == [3.2, 0.3, 0.9] and round(t[4], 1) == 0.9
assert max(abs(t[[3, 5, 6, 7]]).round(1)) == 0.8
w = chances(X, y)
share = w @ has
assert share.round(2)[:3].tolist() == [0.98, 0.50, 0.59]
assert round(share[4], 2) == 0.24
assert max(share[[3, 5, 6, 7]].round(2)) == 0.18
assert round(w[has[:, 1] | has[:, 2]].sum(), 2) == 1.00
assert round(w.max(), 2) == 0.16
many = np.array([chances(*world(s)) @ has for s in range(300)])
idle = (many[:, 2] > many[:, 1]).mean()
assert abs(idle - 0.23) < 0.05, idle
```
