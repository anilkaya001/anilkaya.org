---
course: ols
module: ols-inference
title: 3 · How sure is the line?
summary: Another sample would have drawn another line. How far it would move, and what a 95 % interval promises.
---

=== read | ols-inference-01 | What 95 % promises
skills: ols.t-inference
minutes: 12
level: core
figure: ols/intervals

Psychologists showed 120 researchers a confidence interval and six sentences about it, and asked of each sentence whether it was true. All six were false. On average the researchers agreed with more than three. Students who had never had a course in inference did hardly worse [@hoekstra2014].

So what is the true sentence? First, an interval to talk about.

In 303 school districts of California, in 1998, the share of ninth-graders who beat the national median in mathematics falls with the share of poor pupils. The slope is −0.75. Ten points more of poor pupils go with 7.5 points fewer above the median. The package adds a standard error of 0.029 and the interval from −0.80 to −0.69.

## The slope of another year

Imagine the same districts once more, with everything that is not poverty drawn anew: other teachers fall ill, other pupils move in. The results differ a little, and so does the slope. The **standard error** is the standard deviation of the slope over all such samples, the square root of its variance. You have only one sample, and still you can work it out. [Why two honest polls disagree](/lab/statistical-foundations-simulation-asymptotics/#foundations-sampling-guide) does it for an average. Here it is for a slope.

::: statement How far the slope moves
Let $y_i = \alpha + \beta_1x_{i1} + \dots + \varepsilon_i$. The errors $\varepsilon_i$ are independent: one says nothing about another. Whatever the regressors are, each has the average zero and the same variance $\sigma^2$. Then the average of $\hat\beta_j$ over all samples is $\beta_j$, and its variance is

$$ {#eq:levers}
\Var(\hat\beta_j) = \frac{\sigma^2}{n\,\Var(x_j)\,(1 - R_j^2)}.
$$

Here $\Var(x_j)$ is the variance of $x_j$ in your data, and $R_j^2$ is the share of it that the other regressors explain. It must be below 1.
:::

::: proof A sum of independent pieces
Take one regressor. The slope is $\sum_i w_iy_i$ with $w_i = (x_i - \bar x)/\sum_j(x_j - \bar x)^2$. These weights add up to zero, and $\sum_i w_ix_i = 1$. Put the model in for $y_i$:

$$
\hat\beta = \beta + \sum_i w_i\,\varepsilon_i.
$$

The average of the sum is zero. The variance of a sum of independent pieces is the sum of their variances: $\sigma^2\sum_i w_i^2 = \sigma^2/\sum_i(x_i - \bar x)^2$. The last sum is $n\Var(x)$. With more regressors, put in the place of $x_j$ what the others cannot explain of it. That gives the same slope, as [lesson 6](/lab/ordinary-least-squares/#ols-controls-leftover) proves, and its sum of squares is $n\Var(x_j)(1 - R_j^2)$.
:::

There are four ways to a sharper slope: less noise, more data, a wider spread of $x$, and regressors that do not repeat one another. More data help slowly. For half the error you need four times the observations.

The noise $\sigma$ is unknown. Its place is taken by $s$, where $s^2 = \sum_i e_i^2/(n-k)$. Why divide by $n - k$? The residuals live in only $n - k$ directions ([lesson 2](/lab/ordinary-least-squares/#ols-math-01)), so their sum of squares is $(n-k)\sigma^2$ on average.

## From the error to the interval

::: statement The 95 % interval
Let $\se$ be the standard error with $s$ in the place of $\sigma$. If the errors are normal, $t = (\hat\beta - \beta)/\se$ follows Student's t distribution with $n - k$ degrees of freedom [@student1908]. Let $t^*$ be the number that $\abs{t}$ exceeds in 5 % of all samples. Then in 95 % of all samples the interval

$$ {#eq:interval}
\hat\beta - t^*\se \quad\text{to}\quad \hat\beta + t^*\se
$$

contains $\beta$. In large samples this holds nearly without normal errors, and $t^*$ is 1.96.
:::

::: proof Student's law comes from the right angle
Let $P$ cast the shadow on the regressors, as in lesson 2, and let $I$ be the identity matrix, which leaves everything as it is. The slope is made of $P\varepsilon$, and the residuals are $(I - P)\varepsilon$. For errors with one variance the covariance of the two is $\sigma^2P(I - P) = 0$, since $PP = P$. Both are sums of the same normal errors, and such sums are independent when their covariance is zero. So $\hat\beta$ and $s$ are independent.

Over its true standard deviation, $\hat\beta - \beta$ is a standard normal variable. And $(n-k)s^2/\sigma^2$ is a sum of $n - k$ squared ones, one for each direction left to the residuals. Student's t is by definition the first over the root of the average of the second. In that ratio $\sigma$ cancels.

The interval contains $\beta$ exactly when $\abs{\hat\beta - \beta} \le t^*\se$, and that happens in 95 % of all samples.
:::

How large is large depends on the skewness of the errors, and on how far out single values of $x$ lie ([is thirty enough?](/lab/statistical-foundations-simulation-asymptotics/#foundations-asymptotics-guide)).

The **p-value** comes at it from the other side. If the slope were zero, how often would a sample give a $\abs{t}$ at least as large as yours? That share is below 5 % exactly when zero lies outside the 95 % interval ([a p-value is a draw](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-pvalue)).

Look at who moves in the picture of this lesson. The true slope stands still, and the interval jumps from sample to sample. **The 95 % belong to the recipe, not to the dish.** So the true sentence is this: were the study repeated again and again, 95 % of its intervals would contain the true slope. The interval in front of you has caught it or missed it, and nothing in the data says which [@neyman1937].

| False sentence | What is wrong with it |
|---|---|
| "The true slope lies between −0.80 and −0.69 with a probability of 95 %." | The slope was not drawn by lot. The interval was. |
| "A second study of the same size would land in this interval 95 % of the time." | About 83 %. The second study has an error of its own. |
| "95 % of the districts lie within it." | It is about the line. Single districts stray by 10 points. |
| "With p = 0.03 the chance that there is no effect is 3 %." | p is computed as if there were no effect. It cannot say how likely that is. |

::: example One second study in six misses the first interval
The difference of two independent estimates has the standard error $\sqrt2\,\se$. The second one lies inside the first interval when that difference is below $1.96\,\se$, which is 1.39 of its own standard errors. For a normal variable the chance is 83 %. Cumming and Maillardet arrive at the same number for means [@cumming2006].
:::

::: aside All of them are in the data. What is there left to doubt?
Suppose you have every district of a state, or every visit to a website. No larger crowd stands behind them. The doubt is then about what else could have happened: another year, other luck, another value of $x$. Abadie, Athey, Imbens and Wooldridge worked out in 2020 what such an error should be when a policy could have set $x$ differently. In general it is smaller than the usual one [@abadie2020].
:::

::: pitfall "The intervals overlap, so the difference is not significant"
Two intervals with equal errors only just touch when the estimates lie 2.77 standard errors *of their difference* apart. That is p = 0.006. Overlapping intervals can hide a clear difference. Test the difference.
:::

::: practice In your paper
- Write: "−0.75 (0.03), 95 % interval −0.80 to −0.69."
- "Not significant" is not "no effect". Say which effects the interval still allows.
- An interval measures noise and nothing else. What was left out or measured badly is not in it. That is [lesson 4](/lab/ordinary-least-squares/#ols-assumptions-01).
- If you want a probability for the slope itself, you must say what you believed before: [same numbers, two promises](/lab/bayesian-econometrics/#bayes-belief-interval).
- Greenland and others list 25 ways to misread these numbers [@greenland2016].
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy import stats
d = sm.datasets.star98.load_pandas().data
y = (100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])).to_numpy()
x = d["LOWINC"].to_numpy()
r = sm.OLS(y, sm.add_constant(x)).fit()
assert len(y) == 303 and round(r.params[1], 2) == -0.75 and round(r.bse[1], 3) == 0.029
assert [round(v, 2) for v in r.conf_int()[1]] == [-0.80, -0.69] and round(r.HC3_se[1], 2) == 0.03
assert round(np.sqrt(r.scale)) == 10
S = ((x - x.mean())**2).sum()
assert np.isclose(r.bse[1], np.sqrt(r.scale/S)) and np.isclose(S, len(x)*x.var())
z = 1.959964
assert round(z/np.sqrt(2), 2) == 1.39 and round(100*(2*stats.norm.cdf(z/np.sqrt(2)) - 1)) == 83
assert round(2*z/np.sqrt(2), 2) == 2.77 and round(2*stats.norm.sf(2*z/np.sqrt(2)), 3) == 0.006
rng = np.random.default_rng(1)
m, n = 20000, 30
X = rng.normal(size=n)
X = X - X.mean()
Y = X + rng.normal(size=(m, n))
b = Y @ X/(X @ X)
s2 = ((Y - Y.mean(1, keepdims=True) - b[:, None]*X)**2).sum(1)/(n - 2)
se = np.sqrt(s2/(X @ X))
c = stats.t.ppf(.975, n - 2)
assert abs((abs(b - 1) < c*se).mean() - .95) < 0.006 and abs(s2.mean() - 1) < 0.01
assert abs((abs(b[::2] - b[1::2]) < c*se[::2]).mean() - .835) < 0.015
```

=== code | ols-inference-02 | One line of the table, by hand
skills: ols.sampling-uncertainty
minutes: 10
level: core

The table that a package prints has six numbers in a row: slope, standard error, t, p and the two ends of the interval. You compute all of them from the data and compare.

The picture then shows two bands. The narrow one is the 95 % band for the line. The wide one is where a new district would fall in 95 % of cases. Guess first: how many of the 303 districts lie inside the narrow band?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy import stats

# 303 school districts of California in 1998
d = sm.datasets.star98.load_pandas().data
y = (100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])).to_numpy()
x = d["LOWINC"].to_numpy()  # share of poor pupils, %
n, k = len(y), 2

dx = x - x.mean()
b = dx @ y/(dx @ dx)
line = y.mean() + b*dx
s = np.sqrt(((y - line)**2).sum()/(n - k))
se = s/np.sqrt(dx @ dx)
t = b/se
p = 2*stats.t.sf(abs(t), n - k)
c = stats.t.ppf(.975, n - k)
print("            slope   error       t    interval")
print(f"by hand   {b:7.3f} {se:7.4f} {t:7.2f}"
      f"  {b - c*se:.3f} to {b + c*se:.3f}")
r = sm.OLS(y, sm.add_constant(x)).fit()
low, high = r.conf_int()[1]
print(f"package   {r.params[1]:7.3f} {r.bse[1]:7.4f} {r.tvalues[1]:7.2f}"
      f"  {low:.3f} to {high:.3f}")
print(f"p = {p:.0e}")

of_line = c*s*np.sqrt(1/n + dx**2/(dx @ dx))
of_one = c*s*np.sqrt(1 + 1/n + dx**2/(dx @ dx))
for name, half in [("the line", of_line), ("one district", of_one)]:
    inside = abs(y - line) < half
    print(f"band for {name}: {inside.sum()} of {n} districts inside")

o = np.argsort(x)
plt.figure(figsize=(6, 3.7))
for half, a in [(of_one, .15), (of_line, .6)]:
    plt.fill_between(x[o], (line - half)[o], (line + half)[o],
                     color="C1", alpha=a, lw=0)
plt.scatter(x, y, s=9, color="C0", alpha=.8)
plt.plot(x[o], line[o], color="C1", lw=1.5)
plt.xlabel("poor pupils, %")
plt.ylabel("pupils above the median, %")
```

Only 46 of 303 lie in the narrow band. It says where the *average* of districts with that much poverty is, and it shrinks as data come in. The wide band says where one more district may fall. It does not shrink, because districts differ.

The third false sentence of the last lesson takes one for the other.

```python check
assert (abs(y - line) < of_line).sum() == 46 and (abs(y - line) < of_one).sum() == 288
assert np.allclose([b, se, t, p, b - c*se, b + c*se], [r.params[1], r.bse[1], r.tvalues[1], r.pvalues[1], low, high])
```

=== interactive | ols-inference-03 | A hundred studies of the same question
skills: ols.sampling-uncertainty
minutes: 6
level: core
param: n | Observations in each study | 10 to 400 by 10 | 40
param: noise | Spread of the errors | 0.5 to 6 by 0.5 | 3
param: width | Spread of x | 0.5 to 4 by 0.5 | 2

The true slope is 1. A hundred research teams draw a sample each and print a 95 % interval. The marked ones miss the truth.

Guess first: with ten times the data, how many of the hundred will miss?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy import stats

rng = np.random.default_rng(12)
n, noise, width = {{n}}, {{noise}}, {{width}}

x = width*rng.normal(size=(100, n))
y = 2 + 1*x + noise*rng.normal(size=(100, n))
dx = x - x.mean(1, keepdims=True)
Sxx = (dx**2).sum(1)
b = (dx*y).sum(1)/Sxx
e = y - y.mean(1, keepdims=True) - b[:, None]*dx
se = np.sqrt((e**2).sum(1)/(n - 2)/Sxx)
half = stats.t.ppf(.975, n - 2)*se
miss = abs(b - 1) > half

plt.figure(figsize=(6, 3.7))
study = np.arange(1, 101)
for who, color, lw in [(~miss, "C1", 1), (miss, "C2", 2.2)]:
    plt.vlines(study[who], (b - half)[who], (b + half)[who],
               color=color, lw=lw)
plt.scatter(study, b, s=6, color="C0", zorder=3)
plt.axhline(1, color="C3", lw=1)
plt.ylim(-1.5, 3.5)
plt.xlabel("study")
plt.ylabel("slope")
print(f"{miss.sum()} of 100 intervals miss the true slope")
print(f"average width {2*half.mean():.2f}")
```

Six at 40 observations, six at 400, and only two at 50. The count wobbles around five, and more data do not bring it down. They make every interval shorter and none of them more honest. The share that misses was fixed when you chose 95 %.

Less noise and a wider spread of x do the same as more data. Set the spread of x from 1 to 2, and the intervals shrink by half. To get that from more data, you would need four times as many.

```python check
def study_all(n, noise, width):
    rng = np.random.default_rng(12)
    x = width*rng.normal(size=(100, n))
    y = 2 + x + noise*rng.normal(size=(100, n))
    dx = x - x.mean(1, keepdims=True)
    S = (dx**2).sum(1)
    b = (dx*y).sum(1)/S
    e = y - y.mean(1, keepdims=True) - b[:, None]*dx
    half = stats.t.ppf(.975, n - 2)*np.sqrt((e**2).sum(1)/(n - 2)/S)
    return (abs(b - 1) > half).sum(), half.mean()
assert [study_all(k, 3, 2)[0] for k in (40, 50, 400)] == [6, 2, 6]
one, two, four = study_all(40, 3, 1)[1], study_all(40, 3, 2)[1], study_all(160, 3, 1)[1]
assert abs(one/two - 2) < 1e-9 and abs(four/two - 1) < 0.05
```

=== quiz | ols-inference-04 | The sentence for the minister
skills: ols.t-inference
minutes: 3
level: core

A wage subsidy raises work by 0.8 hours a week, with a 95 % interval from 0.2 to 1.4. Which sentence is true?

- [ ] The true effect lies between 0.2 and 1.4 with a probability of 95 %. :: The effect is a fixed number. The interval was drawn by lot, and the effect was not.
- [ ] A second study like it would land there 95 % of the time. :: About 83 % on average, since that study has an error of its own.
- [ ] 95 % of the people work 0.2 to 1.4 hours more. :: The interval is about the average effect. Single people may differ far more.
- [x] The recipe behind it catches the truth in 95 of 100 samples. :: A hit rate of the method, and only if its assumptions hold.
hint: What would change if the study were repeated, the effect or the interval?
explain: The 95 % describe how often such intervals catch the truth. For this one you can only say that it comes from a recipe that seldom misses.

=== numeric | ols-inference-05 | Twenty useless regressors
skills: ols.t-inference
minutes: 4
level: core

A team tests whether each of twenty things affects sales, in twenty separate samples. None of them does. Each test is done at the 5 % level. What is the chance, in per cent, that *not one* of the twenty looks significant?

answer: 36
tol: 0.5
unit: %
hint: Each test stays silent with a chance of 0.95.
hint: Twenty independent silences: multiply 0.95 by itself twenty times.
explain: 0.95 to the power of 20 is 0.358. In 64 cases out of 100 at least one useless thing looks significant. A single star among twenty tests is what chance looks like. [Twenty tests and no effect](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many) has two rules against it.

```python check
answer = round(100*.95**20)
```

=== numeric | ols-inference-06 | The price of a third
skills: ols.sampling-uncertainty
minutes: 4
level: core

With 250 firms your slope has a standard error of 0.06. The board wants 0.02. How many firms do you need, if everything else stays as it is?

answer: 2250
tol: 20
unit: firms
hint: The error falls with the square root of n.
hint: A third of the error needs three times the root of n.
explain: Three times the root is nine times the number: 9 × 250 = 2,250. Before you pay for 2,000 firms more, look at the other levers. An x that varies three times as much does the same for free.

```python check
answer = 250*(.06/.02)**2
```
