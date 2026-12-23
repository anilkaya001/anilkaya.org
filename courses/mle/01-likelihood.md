---
course: mle
module: likelihood
title: 1 · Building likelihoods
summary: Let every observation say what was seen of it, and let the model that says it best win.
---

=== read | mle-likelihood-guide | How probable was what you already saw?
skills: mle.likelihood, mle.score
minutes: 10
level: core
figure: mle/product

Sixty-two strikes in American factories. The shortest lasted a day, the longest 216 [@kennan1985]. Suppose that a strike has the same chance of ending on any day it is still alive. How long does one last, on average?

That supposition is a model, the **exponential law**. It has one dial, the mean $\mu$, and it gives a length of $y$ days the density $e^{-y/\mu}/\mu$. Set the mean to 30 days and you get a curve that says how probable each length is. Set it to 60 and you get another. Which curve do you believe?

Ask them all the same question: *how probable did you make what I already saw?* Each strike has a height on each curve. Take the strikes for separate stories, and multiply their heights. (Whether they are is a question for [module 5](/lab/maximum-likelihood-numerical-econometrics/#mle-inference-comparison-worked).) The picture beside this lesson does it with a hundred bags of coffee.

| Mean, in days | Log of the product | Times less likely than the best |
|---|---|---|
| 20 | −318.0 | 13 billion |
| 30 | −299.0 | 76 |
| 42.7 | −294.7 | 1 |
| 60 | −297.9 | 25 |
| 80 | −304.7 | 23,000 |

The best curve has a mean of 42.7 days. That is the plain average of the 62 strikes, and it is no accident.

The product itself is about $10^{-128}$, and nobody looks at it. Its logarithm is a sum, and sums behave. Nor does its size mean anything alone, for it changes with the unit. A likelihood ranks the settings of the dial. It is not the chance that a setting is right.

::: statement The likelihood
Let $y_1, \dots, y_n$ be independent, each with density $f(y;\theta)$ (for counts and yes-or-no data, probability). Hold the data fixed and let $\theta$ move. The **log-likelihood** is

$$
\ell(\theta) = \sum_{i=1}^{n} \log f(y_i;\theta),
$$

and its highest point $\hat\theta$ is the maximum likelihood estimate. If $\hat\theta$ lies inside the range of $\theta$ and $\ell$ is smooth, the slope there is zero:

$$ {#eq:score}
\sum_{i=1}^{n} \frac{\partial}{\partial\theta}\log f(y_i;\hat\theta) = 0 .
$$

If $\theta_0$ is the truth and the average on the right is finite, then for every other $\theta$

$$ {#eq:wins}
\E\big[\log f(y;\theta)\big] \;\le\; \E\big[\log f(y;\theta_0)\big],
$$

with equality only if the two laws are the same.
:::

The slope in [eq:score] is called the **score**. For the exponential law it is $\sum_i (y_i - \mu)/\mu^2$, so the best mean is the average. The last line says why the method deserves trust: on average, the truth beats every rival. Fisher put the method on its feet in 1922 [@fisher1922], and Stigler tells the long story before and after him [@stigler2007].

::: proof Why the truth wins on average
The logarithm lies below its tangent at 1: $\log x \le x - 1$, with equality only at $x = 1$. Put $x = f(y;\theta)/f(y;\theta_0)$ and average under the truth:

$$
\begin{aligned}
\E\Big[\log\frac{f(y;\theta)}{f(y;\theta_0)}\Big] &\le \E\Big[\frac{f(y;\theta)}{f(y;\theta_0)}\Big] - 1 \\
&= \int f(y;\theta)\,dy - 1 \le 0 .
\end{aligned}
$$

On the way to the second line, the density you average with cancels the one below. What is left is the total probability of a law, over the values the truth can produce, which is at most one. Equality needs $x = 1$ for almost every $y$.

By the law of large numbers $\ell(\theta)/n$ settles near $\E[\log f(y;\theta)]$ at each $\theta$. For the top of the hill to move to the truth, that must hold for all $\theta$ at once. Wald gave conditions for it in 1949 [@wald1949].
:::

## What one row says

Now you leave after 20 days. By then 24 of the 62 strikes have ended, and their average is 7.8 days. Call the others finished on day 20, and the average is 15.3. Both are far from 42.7.

What did you see of a strike that was still going? Not its length. You saw that it lasted *longer than 20 days*. So let it say exactly that. Its factor is the chance of lasting beyond day 20, which is $e^{-20/\mu}$, and not a density.

::: example The strikes nobody saw end
A strike that ended on day $y_i$ adds $-\log\mu - y_i/\mu$. One that was still going on day 20 adds $-20/\mu$. With $d$ endings and $T$ days watched in all,

$$
\ell(\mu) = -d\log\mu - \frac{T}{\mu}, \qquad -\frac{d}{\mu} + \frac{T}{\mu^2} = 0, \qquad \hat\mu = \frac{T}{d}.
$$

All the days you watched, over the endings you saw: $946/24 = 39.4$ days. You went home after three weeks and still came close to what the whole record says.
:::

This is the craft: one factor a row, for what was seen and no more.

| What the row tells you | What it adds |
|---|---|
| the value itself | the log of the density |
| only that it is above $c$ | the log of the chance beyond $c$ |
| only that it lies between $a$ and $b$ | the log of the chance between them |
| rows below $c$ never entered the file | the log of the density over the chance beyond $c$ |

You have done this before. Give each row of a regression a normal law around its own centre $x_i'\beta$, with one spread $\sigma$ for all. Up to a constant, the row adds $-\log\sigma - (y_i - x_i'\beta)^2/(2\sigma^2)$. The best $\beta$ makes the sum of squares smallest, so [least squares](/lab/ordinary-least-squares/#ols-line-01) is maximum likelihood under a normal law.

A two-sided exponential law has fatter tails. Its row pays $|y_i - x_i'\beta|/\sigma$ for a miss, and not the square. Now the best line is the [median regression](/lab/ordinary-least-squares/#ols-quantile-fan). On the strikes, with nothing but a constant, the first law puts the centre at 42.7 days and the second at 27.

And the law of $x_i$? It has a factor in every row too. As long as that factor contains neither $\beta$ nor $\sigma$, it adds the same to every candidate, and you may leave it out. So you can describe $y$ given $x$ and say nothing of how $x$ came about. Whether that description answers your question is another matter: see the fish market in [module 3](/lab/maximum-likelihood-numerical-econometrics/#mle-identification-case).

::: pitfall A slope that is never zero
A drum holds tickets from 1 to $\theta$. Three are drawn, each one put back before the next: 17, 44 and 61. Every $\theta$ below 61 is impossible. From 61 on the likelihood is $\theta^{-3}$, which only falls. The best value is 61, at the edge of a cliff, and the slope there is not zero. When the parameter decides which values can occur at all, [eq:score] says nothing, and neither do the standard errors of the next module.
:::

::: practice Before you maximise
- Say in words what each row tells you. Only then write its factor.
- Draw $\ell$ over a range of sensible values before you trust any software's top.
- Compare heights by their difference. A difference of 4.6 means a hundred times less likely.
:::

```python check
import numpy as np
import statsmodels.api as sm
y = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
def loglik(m):
    return -len(y)*np.log(m) - y.sum()/m
top = loglik(y.mean())
told = {20: (-318.0, 1.3e10), 30: (-299.0, 76), 60: (-297.9, 25),
        80: (-304.7, 23000)}
for m, (height, times) in told.items():
    assert round(loglik(m), 1) == height
    assert abs(np.exp(top - loglik(m))/times - 1) < 0.02
assert (len(y), y.min(), y.max(), round(y.mean(), 1)) == (62, 1, 216, 42.7)
assert round(top, 1) == -294.7 and round(top/np.log(10)) == -128
assert round(62*np.log10(24)) == 86
ended, watched = y <= 20, np.minimum(y, 20)
assert (ended.sum(), watched.sum()) == (24, 946)
assert round(y[ended].mean(), 1) == 7.8 and round(watched.mean(), 1) == 15.3
grid = np.linspace(10, 80, 7001)
miss = abs(y[:, None] - grid)
assert round(grid[(miss**2).sum(0).argmin()], 1) == 42.7
assert round(grid[miss.sum(0).argmin()], 1) == 27.0
assert round(946/24, 1) == 39.4 and round(np.exp(4.6)) in (99, 100)
```

=== interactive | mle-likelihood-lab | Go home early
skills: mle.likelihood
minutes: 6
level: core
param: stop | Day on which you stop watching | 10 to 240 by 10 | 240
param: mean | A mean you propose, in days | 10 to 110 by 1 | 60

The 62 strikes again, watched up to the day you choose. Three people read the same record. The first lets each row say what was seen. The second drops the strikes that were still going. The third calls them finished.

Bring the last day down from 240 and watch the three hills. One of them stays near the dotted line, the average of the whole record. Which one, and what does it pay for that? The dot is a mean of your own, on the first reader's hill.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
days = strikes["duration"].to_numpy(float)
stop, mean = {{stop}}, {{mean}}
ended, watched = days <= stop, np.minimum(days, stop)

def height(mu, endings, total):
    return -endings*np.log(mu) - total/mu

readers = {
    "says what was seen": (ended.sum(), watched.sum(), "C1", "-", 1.6),
    "drops the rest": (ended.sum(), watched[ended].sum(), "C2", "-", 3),
    "calls them finished": (len(days), watched.sum(), "C2", ":", 3),
}
print(f"{ended.sum()} of {len(days)} strikes have ended by day {stop:.0f}")
mu = np.linspace(3, 120, 600)
plt.figure(figsize=(6, 3.7))
for name, (endings, total, colour, style, wide) in readers.items():
    top = total/endings
    hill = np.exp(height(mu, endings, total) - height(top, endings, total))
    plt.plot(mu, hill, color=colour, ls=style, lw=wide, label=name,
             zorder=3 if colour == "C1" else 2)
    print(f"who {name}: {top:.1f} days")
endings, total = ended.sum(), watched.sum()
below = height(total/endings, endings, total) - height(mean, endings, total)
print(f"your mean of {mean:.0f} days is {np.exp(below):,.1f} times "
      "less likely than the first reader's")
plt.plot(mean, np.exp(-below), "o", color="C0", ms=7, zorder=4,
         label="your mean")
plt.axvline(days.mean(), color="C3", ls=":")
plt.xlabel("mean length of a strike, days")
plt.ylabel("likelihood, highest = 1")
plt.legend()
```

The first hill stays near the dotted line and pays with its width. The fewer endings you have seen, the more means remain believable. The other two are narrow and wrong.

=== code | mle-likelihood-worked | Sixty-two strikes, seven hundred curves
skills: mle.likelihood
minutes: 10
level: core

Try 701 means, from 20 to 90 days. For each, add up what the 62 strikes say. Then keep every mean that is at most ten times less likely than the best.

Two things to predict. Which means will be kept: guess the shortest and the longest. Say also what happens to the product of the heights when days become hours.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
days = strikes["duration"].to_numpy(float)

def loglik(mu):
    # every strike adds the logarithm of its height on the curve
    return (-np.log(mu) - days/mu).sum()

means = np.linspace(20, 90, 701)
curve = np.array([loglik(mu) for mu in means])
best = means[curve.argmax()]
ratio = np.exp(curve - curve.max())
near = means[ratio > 0.1]

print(f"best mean {best:.1f} days, average {days.mean():.1f} days")
print(f"at most ten times less likely: {near[0]:.0f} to {near[-1]:.0f}")

heights = np.exp(-days/best)/best
print(f"product of the heights, in days   {heights.prod():.0e}")
print(f"the same strikes, in hours        {(heights/24).prod():.0e}")

print(f"the curve says half of them end by day {best*np.log(2):.0f}")
print(f"half of them did end by day {np.median(days):.0f}")

plt.figure(figsize=(6, 3.7))
plt.plot(means, ratio, color="C1")
plt.fill_between(near, 0, np.exp([loglik(m) - curve.max() for m in near]),
                 color="C1", alpha=0.2)
plt.axvline(best, color="C3", ls=":")
plt.ylim(0, 1.05)
plt.xlabel("mean length of a strike, days")
plt.ylabel("likelihood, highest = 1")
```

The top sits at the average, as the score equation promised. Every mean from 33 to 57 days is kept, so the range reaches further up than down. Hours make the product smaller by 86 zeros and leave the best curve alone, because every candidate shrinks by the same factor.

The last two lines ask something else. Not "which exponential curve?" but "is it an exponential curve at all?" A likelihood picks the best of the curves you offered. It does not tell you that you forgot one. Here the law passes its first small test: 30 days expected, 27 seen.

```python check
assert round(best, 1) == 42.7 and (round(near[0]), round(near[-1])) == (33, 57)
assert (round(best*np.log(2)), np.median(days)) == (30, 27)
assert round(np.log10(heights.prod())) == -128
assert round(np.log10(heights.prod()/(heights/24).prod())) == 86
```

=== codechallenge | mle-likelihood-challenge | The strikes nobody saw end
skills: mle.likelihood
minutes: 12
level: core

You watched the 62 strikes for 20 days and went home. Write what each row adds to the log-likelihood. A strike that ended adds the log of its density, $e^{-t/\mu}/\mu$. One that was still going adds the log of its chance to last longer, $e^{-t/\mu}$. Then find the best mean on the grid and call it `mu_hat`.

```python starter
import numpy as np
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
days = strikes["duration"].to_numpy(float)
# the others were still going; t is all that you saw of each
ended = days <= 20
t = np.minimum(days, 20)

def loglik(mu):
    # the log of the density, for a strike that ended
    finished = ...
    # the log of the chance of lasting longer, for the others
    unfinished = ...
    return np.where(ended, finished, unfinished).sum()

means = np.linspace(5, 120, 1151)
curve = np.array([loglik(mu) for mu in means])
mu_hat = ...
```

```python tests
right = -ended.sum()*np.log(30) - t.sum()/30
assert np.isclose(loglik(30), right), f"at 30 days the sum is {right:.2f}"
assert np.isclose(mu_hat, means[curve.argmax()]), "take the highest mean"
assert abs(mu_hat - t.sum()/ended.sum()) < 0.06, "days watched over endings"
print(f"Dropping the unfinished says {days[ended].mean():.1f} days.")
print(f"Calling them finished says {t.mean():.1f} days.")
print(f"Your likelihood says {mu_hat:.1f}. The full record: "
      f"{days.mean():.1f}.")
```

```python solution
import numpy as np
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
days = strikes["duration"].to_numpy(float)
ended = days <= 20
t = np.minimum(days, 20)

def loglik(mu):
    finished = -np.log(mu) - t/mu
    unfinished = -t/mu
    return np.where(ended, finished, unfinished).sum()

means = np.linspace(5, 120, 1151)
curve = np.array([loglik(mu) for mu in means])
mu_hat = means[curve.argmax()]
```

hint: The logarithm of $e^{-t/\mu}/\mu$ is `-np.log(mu) - t/mu`.
hint: The logarithm of $e^{-t/\mu}$ is `-t/mu`. Nothing more was seen.
hint: `curve.argmax()` is the place of the highest value. Use it to look up `means`.
success: Rows that say only "longer than 20 days" carried the estimate from 7.8 to 39.4.

=== case | mle-likelihood-case | The visits do not add up
skills: mle.score
minutes: 8
level: core

A clinic models the visits of 400 patients. The mean number of visits is $e^{x'\beta}$, with a constant, age and insurance plan in $x$, and the law around that mean is Poisson. For this model the slope of the log-likelihood in the constant is the sum of observed minus fitted visits.

| Output | |
|---|---|
| Message | finished, 2 iterations |
| Effect of plan B on log visits | −0.40 |
| Visits observed, all patients | 890 |
| Visits fitted, all patients | 1,035 |

step: What does the table tell you?
- [ ] The Poisson law is wrong: it cannot even match the total. :: With a constant in the model it matches the total exactly, whenever the software has reached the top.
- [x] The software stopped before the top. :: At the top every slope is zero, so observed and fitted totals agree. Here the slope is 890 − 1,035 = −145.
- [ ] Some patients are missing from the fitted total. :: All 400 have a fitted value. The gap is a slope, not a loss of rows.
- [ ] Not much, as fitted values never match exactly. :: Single ones do not. Their total does, at the top.
explain: The score equation is a promise you can check with a pocket calculator. Here it is broken.

step: What do you do?
- [x] Let it run on until all three slopes are small. :: Message or no message, small slopes are the sign of arrival.
- [ ] Multiply every fitted value by 890/1,035, so that the totals agree. :: That levels the constant's slope alone. The slope for age is still −157, and plan B keeps its −0.40.
- [ ] Report the result, and mention the gap of 145 visits in a footnote. :: The effect of plan B belongs to a point halfway up the hill.
explain: Four more steps bring the fitted total to 890.0 and the effect of plan B to −0.27. The first report overstated it by half.

step: All three slopes are now below 0.001. What may you say?
- [ ] The Poisson law is the right law for visits. :: The slopes speak about the place on the hill, not about the hill.
- [ ] The standard errors can be trusted. :: They need the law to be right. Module 5 shows what to do when it is not.
- [x] This is the maximum of the likelihood you wrote down. :: This hill bends down everywhere, so a point with zero slope is its only top.
explain: Zero slope says that you have arrived. Whether you climbed the right hill is another question.

```python check
import numpy as np
rng = np.random.default_rng(21)
age, plan = rng.uniform(20, 80, 400), (rng.random(400) < 0.4)*1.0
X = np.column_stack([np.ones(400), (age - 50)/10, plan])
visits = rng.poisson(np.exp(X @ [0.9, 0.12, -0.35]))
b, seen = np.zeros(3), []
for _ in range(8):
    fit = np.exp(X @ b)
    slope = X.T @ (visits - fit)
    seen.append((b[2], fit.sum(), slope))
    b = b + np.linalg.solve(X.T @ (X*fit[:, None]), slope)
assert visits.sum() == 890
assert round(seen[2][1]) == 1035 and round(seen[2][0], 2) == -0.40
b = np.zeros(3)                                  # the totals made equal by hand
for _ in range(2):
    fit = np.exp(X @ b)
    b = b + np.linalg.solve(X.T @ (X*fit[:, None]), X.T @ (visits - fit))
fit = np.exp(X @ b)*890/np.exp(X @ b).sum()
slope = X.T @ (visits - fit)
assert abs(slope[0]) < 1e-9 and round(slope[1]) == -157, slope
assert round(seen[6][1], 1) == 890.0 and round(seen[6][0], 2) == -0.27
assert abs(seen[6][2]).max() < 0.001 and 1.4 < seen[2][0]/seen[6][0] < 1.55
```

=== match | mle-likelihood-match | What a zero slope makes equal
skills: mle.score
minutes: 6
level: core

Set the slope of a log-likelihood to zero and it makes two things equal. Match each model to what its equation says at the top.

A coin with an unknown chance of heads => The share of heads in the data is the estimate
A normal law with an unknown centre => The deviations from the centre add up to zero
A normal law with an unknown variance => The mean squared deviation is the estimate
Strikes with one mean length, some still going => Days watched per ending seen are the estimate
A two-sided exponential law around a centre => As many values lie above the centre as below it
Tickets in a drum, numbered from 1 to θ => There is no equation: the top stands at an edge
