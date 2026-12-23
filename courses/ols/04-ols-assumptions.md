---
course: ols
module: ols-assumptions
title: 4 · What breaks what
summary: Some failures move the slope. Others only spoil its error. And one leaves no trace in the data.
---

=== read | ols-assumptions-01 | Nine worlds with a true slope of 1
skills: ols.gauss-markov
minutes: 12
level: core
figure: ols/bell

Textbooks list the assumptions of a regression as if they all cost the same. Break them one at a time and see. Here are nine simulated worlds. In each the true slope is 1, and each is drawn 20,000 times with 100 observations.

| What goes wrong | Average slope | 95 % intervals that hold the 1 |
|---|---|---|
| nothing | 1.00 | 95 % |
| the errors are skewed | 1.00 | 95 % |
| the errors have fat tails | 1.00 | 95 % |
| the spread of the errors grows with x | 1.00 | 72 % |
| twenty classes of five share x and half of their error | 1.00 | 73 % |
| x and the errors remember the day before | 1.00 | 76 % |
| the truth is curved | 1.00 | 81 % |
| x is measured with noise | 0.80 | 48 % |
| something that goes with x is left out | 1.25 | 28 % |

The picture of this lesson shows a world in which nothing goes wrong, with a true slope of 0.8. A thousand slopes gather around it, and the standard error says how far they stray. The other eight worlds fall into three groups.

**It hardly matters.** Skewed errors and fat tails do nothing here. The slope is a sum of a hundred small pieces, and such a sum is nearly normal even when its pieces are not ([large samples](/lab/statistical-foundations-simulation-asymptotics/#foundations-asymptotics-guide)). Of all the assumptions, normal errors are the one you need least.

**Right place, wrong ruler.** In the next four worlds the slope is centred on the truth and its standard error is wrong. The estimate can stay. The error has to be repaired, and [lesson 5](/lab/ordinary-least-squares/#ols-robust-pieces) repairs it for uneven spread, for groups and for memory.

**Wrong place.** In the last two the slope itself is off, and no standard error can tell you. More data only make you surer of the wrong number.

## The one that leaves no trace

You would like the residuals to warn you. For the middle group they do: a fan, a curve, neighbours that stray together. Now look for the last group. Something that goes with $x$ was left out, so the errors go with $x$ too. The residuals should show that.

They do not. In all nine worlds the residuals have a correlation of exactly zero with $x$. Least squares makes them so ([lesson 1](/lab/ordinary-least-squares/#ols-line-01)), whatever is true. **The assumption that matters most is the one the data cannot test.** It has to be argued: from a lottery, from a law, from what you know about the case.

## What the good assumptions buy

::: statement Gauss and Markov
Let $y = X\beta + \varepsilon$, and let no column of $X$ be a combination of the others. Whatever $X$ is, let the errors have the average zero, one and the same variance $\sigma^2$, and no correlation with one another. Consider all estimators that are linear in $y$ and whose average is $\beta$, for every $\beta$. Among them least squares has the smallest variance, for each coefficient and for every combination of coefficients.
:::

::: proof What any other one adds
A linear estimator is $\tilde\beta = Ay$. Its average is $AX\beta$. This is $\beta$ for every $\beta$ only if $AX$ is the identity matrix $I$. Write $A = (X'X)^{-1}X' + D$. Then $AX = I$ says $DX = 0$. The variances of the coefficients stand on the diagonal of

$$
\sigma^2AA' = \sigma^2(X'X)^{-1} + \sigma^2DD'.
$$

The mixed terms are gone, because they contain $DX$. The first part belongs to least squares. The second is what $D$ adds. For a combination $c'\tilde\beta$ of the coefficients it adds $\sigma^2c'DD'c = \sigma^2\norm{D'c}^2$, which is never negative.
:::

Normal errors are not in the theorem. But "linear" is, and it matters. Give the errors a Laplace distribution, with a sharp peak and long tails. Now the line with the smallest *distances* is the sharper one. With 100 observations least squares has 1.5 times its variance, and with very many twice as much. But that line is not linear in $y$, so it does not compete here.

The even spread is in the theorem as well. In the world where the spread grows with $x$, another line that is linear in $y$ has less than a third of the variance. It weighs each observation by one over the variance of its error ([weighted least squares](/lab/generalized-method-of-moments/#gmm-efficient-01)).

::: aside A dispute of 2022
Can the word "linear" be dropped? Hansen argued in 2022 that it can, and that least squares is the best of all unbiased estimators [@hansen2022]. Pötscher and Preinerstorfer replied that such theorems either are the old ones or need extra assumptions [@potscher2022]. Portnoy showed why less is at stake than it seems: an estimator that is unbiased for a moderately large family of error distributions must be linear [@portnoy2022]. The line of smallest distances is centred on $\beta$ for some error laws with the average zero, and for others it is not.
:::

::: example How the worlds were built
$x$ and the errors are normal with variance 1 unless something is said. Fat tails: Student's t with 3 degrees of freedom. Growing spread: the error is proportional to $x$, and $x$ is lognormal. Classes: $x$ is the same for all five. Were it drawn pupil by pupil, 95 % of the intervals would hold. Memory: 0.7 from one day to the next. Curved: half of $x^2$ is added. Noise in $x$: a quarter of the variance of $x$. It pulls the slope towards zero, by the factor $1/(1 + 0.25) = 0.80$. Left out: a variable that correlates at 0.5 with $x$ and raises $y$ by 0.5. The product 0.25 is the bias, and [lesson 6](/lab/ordinary-least-squares/#ols-controls-leftover) proves it.
:::

::: pitfall When the truth is curved
The line is then the best straight approximation, and "the slope" depends on where your $x$ lie. Another sample with other values of $x$ would have another true slope [@buja2019]. Draw the residuals against $x$ before you believe in a straight line.
:::

::: practice In this order
1. What could go with x, move y, and be missing? Then ask how well x was measured.
2. Which observations are independent of one another?
3. Is the spread even? Report the repaired error called HC3, from [lesson 5](/lab/ordinary-least-squares/#ols-robust-pieces), and you need not decide.
4. Normal errors: only with few observations, and last.
:::

```python check
import numpy as np
from scipy import stats
S, n = 8000, 100
rng = np.random.default_rng(1)
N = lambda k=n: rng.normal(size=(S, k))
def past(r=.7):
    w = N(n + 50)
    o = np.zeros_like(w)
    for t in range(1, n + 50):
        o[:, t] = r*o[:, t - 1] + np.sqrt(1 - r*r)*w[:, t]
    return o[:, 50:]
def look(x, y):
    d = x - x.mean(1, keepdims=True)
    s = (d*d).sum(1)
    b = (d*y).sum(1)/s
    e = y - y.mean(1, keepdims=True) - b[:, None]*d
    se = np.sqrt((e**2).sum(1)/(n - 2)/s)
    assert abs((d*e).sum(1)).max() < 1e-8
    return b.mean(), (abs(b - 1) < stats.t.ppf(.975, n - 2)*se).mean()
x, g = N(), np.repeat(np.arange(20), 5)
u, c, a = np.exp(.5*N()), N(20)[:, g], N()
z, m = .5*a + np.sqrt(.75)*N(), past()
worlds = {
    (1, 95): (x, x + N()),
    (1, 95.0): (x, x + rng.exponential(size=(S, n)) - 1),
    (1, 95.1): (x, x + rng.standard_t(3, size=(S, n))/np.sqrt(3)),
    (1, 72): (u, u + u*N()),
    (1, 73): (c, c + np.sqrt(.5)*(N(20)[:, g] + N())),
    (1, 76): (m, m + past()),
    (1, 81): (x, x + .5*x**2 + N()),
    (.8, 48): (x + .5*N(), x + N()),
    (1.25, 28): (z, z + .5*a + np.sqrt(.75)*N()),
}
for (centre, hold), (x, y) in worlds.items():
    mean, share = look(x, y)
    assert abs(mean - centre) < 0.015 and abs(100*share - hold) < 1.7, (centre, hold, mean, share)
x = N()
assert abs(100*look(x, x + np.sqrt(.5)*(N(20)[:, g] + N()))[1] - 95) < 1.2
# the spread grows with x: least squares against weights of one over the variance
x, y = worlds[1, 72]
line = lambda w: (lambda s0, s1, s2, t0, t1: (s0*t1 - s1*t0)/(s0*s2 - s1**2))(*[(w*v).sum(1) for v in (x**0, x, x*x, y, x*y)])
assert 3 < line(x**0).var()/line(x**-2).var() < 3.8 and abs(line(x**-2).mean() - 1) < .01
# Laplace errors: the variance of least squares over that of least distances
x = N()[:3000]
y, z, q = x + rng.laplace(size=x.shape)/np.sqrt(2), x - x.mean(1, keepdims=True), 1 + 0*x
for k in range(50):
    s0, s1, s2 = q.sum(1), (q*z).sum(1), (q*z*z).sum(1)
    t0, t1 = (q*y).sum(1), (q*y*z).sum(1)
    b = (s0*t1 - s1*t0)/(s0*s2 - s1**2)
    a = (t0 - b*s1)/s0
    q = 1/np.maximum(abs(y - a[:, None] - b[:, None]*z), .75**k + 1e-4)
assert abs(((z*y).sum(1)/(z*z).sum(1)).var()/b.var() - 1.5) < 0.12
```

=== code | ols-assumptions-02 | A fan, and a scale that folds it
skills: ols.robust-standard-errors
minutes: 9
level: core

Back to Engel's families. The residuals of the line in francs fan out: the richest fifth strays from the line almost five times as far as the poorest. A test asks whether the squared residuals rise with income, by regressing them on it. The idea is Breusch and Pagan's [@breusch1979].

Then the same families with both variables in logarithms. The output has two standard errors for each slope. HC3 is the one that stays right when the spread is uneven, and lesson 5 takes it apart.

Guess first: does the fan stay, shrink or close?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy import stats

d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()

def study(x, y, name, unit):
    X = sm.add_constant(x)
    fit = sm.OLS(y, X).fit()
    e = fit.resid
    # do the squared residuals rise with x? If the spread is even,
    # n times the R² of this line follows a chi-squared law
    rise = sm.OLS(e**2, X).fit()
    p = stats.chi2.sf(len(x)*rise.rsquared, 1)
    fifths = [e[i].std()*unit for i in np.array_split(np.argsort(x), 5)]
    print(f"{name}: slope {fit.params[1]:.3f}")
    print(f"  error, ordinary {fit.bse[1]:.3f}, HC3 {fit.HC3_se[1]:.3f}")
    print("  spread by fifths of income "
          + " ".join(f"{s:.0f}" for s in fifths))
    print(f"  p for an even spread: {p:.2g}")
    return e

e = study(x, y, "francs", 1)
g = study(np.log(x), np.log(y), "logarithms, spread in %", 100)

fig, (left, right) = plt.subplots(1, 2, figsize=(6, 3.7))
left.scatter(x, e, s=8, color="C0", alpha=.6)
right.scatter(np.log(x), g, s=8, color="C0", alpha=.6)
for panel, name in [(left, "francs"), (right, "logarithms")]:
    panel.axhline(0, color="C3", lw=1)
    panel.set_xlabel("income, " + name)
left.set_ylabel("what the line misses")
fig.tight_layout()
```

In logarithms the fan has nearly closed. The test still sees a trace of it. The two standard errors are 0.020 and 0.027, where francs gave 0.014 and 0.066. A fan is sometimes a message about the scale: families stray by a *share* of what they spend and not by a number of francs.

The slope has a new meaning too. One per cent more income goes with 0.86 % more food. That is less than one, so the share for food falls as income grows. Engel's law again, now in a single number.

```python check
r = lambda x, y: sm.OLS(y, sm.add_constant(x)).fit()
f, h = r(x, y), r(np.log(x), np.log(y))
assert np.allclose([f.bse[1], f.HC3_se[1], h.bse[1], h.HC3_se[1]], [.014, .066, .020, .027], atol=6e-4)
assert round(h.params[1], 2) == 0.86
o = np.array_split(np.argsort(x), 5)
assert 4.5 < e[o[4]].std()/e[o[0]].std() < 5
assert g[o[4]].std()/g[o[0]].std() < 1.8
```

=== quiz | ols-assumptions-03 | Four thousand flats and a crooked histogram
skills: ols.gauss-markov
minutes: 4
level: core

You explain the rents of 4,000 flats by their size. The spread of the residuals is even, but their histogram has a long tail to the right, and a test for normality rejects with p < 0.001. What do you do?

- [x] Report the slope with its standard error. Neither needs normal errors. :: The slope is a sum of 4,000 small pieces, and such a sum is nearly normal.
- [ ] Drop flats with large residuals until the test is content. :: That makes the errors look normal and the sample false.
- [ ] Fit the line for the median, since least squares needs normal errors. :: It does not need them. The median line answers another question.
- [ ] Collect more flats, so that the errors become normal. :: The errors keep their shape for ever. Only averages become normal.
hint: What has to be nearly normal, the errors or the slope?
explain: With many observations even harmless departures are rejected. The slope is an average of many pieces and does not care. Look instead for flats with a large leverage, and for what is missing.

=== truefalse | ols-assumptions-04 | A correlation of 0.0000
skills: ols.gauss-markov
minutes: 3
level: core

After the fit you correlate the residuals with x and get 0.0000. Claim: **nothing that goes with x has been left out.**

answer: false
hint: When would this correlation be anything else?
explain: It is zero in every sample. Least squares chooses the line so that the residuals are unrelated to x. The assumption is about the errors, and nobody sees those. In a world where a missing variable moves the slope from 1 to 1.25 the correlation is 0.0000 as well.

=== multi | ols-assumptions-05 | Which of these leave the slope in place?
skills: ols.gauss-markov
minutes: 5
level: core

The slope of a line can be centred on the truth although an assumption fails. For which of these failures is that so? Choose every one.

- [x] The spread of the errors grows with x. :: The slope is centred. Its ordinary error is wrong, and HC3 repairs it.
- [x] The errors are skewed and far from normal. :: The slope is centred, and in a large sample even its standard error is right.
- [x] Pupils of one school share a part of their error, unrelated to x. :: The slope is centred. If x comes by school as well, cluster the errors by school.
- [ ] Ability moves schooling and pay, and nobody recorded it. :: Part of its effect is booked on schooling. The slope is in the wrong place.
- [ ] x is what people remember of their income, with mistakes. :: Noise in x pulls the slope towards zero.
hint: Ask of each one whether it makes the errors go with x.
explain: The slope stays centred as long as the average error is zero at every x. Uneven spread, odd shapes and shared errors do not touch that. A missing cause and a badly measured x do.
