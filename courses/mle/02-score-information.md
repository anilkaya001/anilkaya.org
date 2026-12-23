---
course: mle
module: score-information
title: 2 · Score and information
summary: Where a standard error comes from when you have one sample and one hill.
---

=== read | mle-score-information-guide | Steep hills are sure hills
skills: mle.score, mle.information
minutes: 11
level: core
figure: mle/sure

The best mean for the [62 strikes](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide) was 42.7 days. How far off may it be? To answer, you would like to see many other records of 62 strikes and the scatter of their averages. You have one record. Surprisingly, its hill is enough.

Step ten days to the side of the top. If the height drops sharply, the data protest, and the top is well fixed. If it hardly drops, they do not care. Here is the same record, watched for longer and longer.

| Watched until day | Endings seen | Best mean | Standard error |
|---|---|---|---|
| 10 | 16 | 33.3 | 8.3 |
| 20 | 24 | 39.4 | 8.0 |
| 80 | 50 | 42.4 | 6.0 |
| 240 | 62 | 42.7 | 5.4 |

Every number in the last column was read off one hill. It is one over the root of the **bend**, which says how sharply the hill curves at its top. (Books call it the *curvature*.) For $d$ endings that is $\hat\mu/\sqrt{d}$, as the challenge of this module lets you find out. The number of strikes does not appear. As a share of the mean, the error is one over the root of the *endings*: 16 endings, 25 %. The strikes that were still going moved the estimate, but they did not sharpen it.

::: statement Score, information, and what they buy
Let the $y_i$ be independent with density $f(y;\theta_0)$, where $\theta_0$ lies inside its range. Let the set of possible values not depend on $\theta$, and let $f$ be smooth enough to be differentiated twice under the integral. Write $s_i(\theta) = \partial \log f(y_i;\theta)/\partial\theta$ for the **score** of one observation. At the truth

$$ {#eq:equal}
\begin{aligned}
\E[s_i(\theta_0)] &= 0, \\
\Var\big(s_i(\theta_0)\big) &= -\E\Big[\frac{\partial^2 \log f(y_i;\theta_0)}{\partial\theta\,\partial\theta'}\Big] \\
&= \mathcal{I}(\theta_0).
\end{aligned}
$$

$\mathcal{I}$ is the **information** in one observation. If it can be inverted, and the hill has a single highest point in large samples, then

$$ {#eq:normal}
\sqrt{n}\,(\hat\theta - \theta_0) \dto \N\big(0,\; \mathcal{I}(\theta_0)^{-1}\big),
$$

and no unbiased estimator has a variance below $\mathcal{I}(\theta_0)^{-1}/n$.
:::

So the standard error is $1/\sqrt{-\ell''(\hat\theta)}$: bend the hill twice as sharply and the error falls by a factor of 1.41.

::: proof Four short steps, for one parameter
*Mean zero.* Every law has total probability one, $\int f\,dy = 1$. Differentiate in $\theta$. The slope of $f$ is $s f$, so $\int s f\,dy = 0$, which is $\E[s] = 0$.

*The equality.* Differentiate $\int s f\,dy = 0$ once more. By the product rule $\int s' f\,dy + \int s\cdot s f\,dy = 0$, so $\E[s^2] = -\E[s']$.

*The normal law.* At the top the slopes add up to zero. Expand around the truth:

$$
0 = \sum_i s_i(\hat\theta) \approx \sum_i s_i(\theta_0) - n\mathcal{I}\,(\hat\theta - \theta_0).
$$

The $n\mathcal{I}$ is the bend: it adds up $n$ second derivatives, and their average settles at $-\mathcal{I}$. So $\sqrt{n}(\hat\theta-\theta_0) \approx \mathcal{I}^{-1}\,n^{-1/2}\sum_i s_i(\theta_0)$. The sum has mean zero, and by the central limit theorem $n^{-1/2}\sum_i s_i(\theta_0)$ is nearly normal with variance $\mathcal{I}$. Dividing by $\mathcal{I}$ leaves the variance $\mathcal{I}^{-1}$. The conditions that make this exact are in Newey and McFadden [@newey1994].

*The bound.* Let $T$ be unbiased, so $\int T\prod f\,dy = \theta$ for every $\theta$. Differentiate: the covariance of $T$ with the total score is 1. A squared covariance is at most the product of the variances, so $1 \le \Var(T)\cdot n\mathcal{I}$.
:::

Read the second line of [eq:equal] once more. On the left stands the scatter of the slopes, on the right the bend of the hill. One record shows both, because it holds a slope for every strike. The squares of the 62 slopes add up to 0.039, and the hill bends by 0.034. The two nearly agree, as they should when the law is right. When it is wrong they part, and [module 5](/lab/maximum-likelihood-numerical-econometrics/#mle-inference-comparison-guide) makes an alarm of the gap.

## What the average throws away

Information does not live in the data alone. It belongs to the data and a law together. Take 100 draws from a law with fat tails, Student's t with three degrees of freedom. Their average has a standard error of 0.173. The centre with the highest likelihood has 0.122. To match it, the average would need 200 draws. **It throws half of the data away.**

The score shows why. Under a normal law an observation pulls the centre in proportion to its distance. Under the t law the pull is $4(y-m)/(3 + (y-m)^2)$. It grows up to a distance of 1.7 and then fades. A value that lies far out has shown itself to be an outlier, and it loses its vote. How one observation moves an estimate is a subject of its own, in [Statistical Foundations](/lab/statistical-foundations-simulation-asymptotics/#foundations-influence-average).

::: pitfall Information at the edge
The normal law of [eq:normal] is a statement about the inside of the range. Eight defaults in 400 loans give a rate of 2 % with an error of 0.7 points. That is fine. No default in 400 loans gives a rate of 0 with an error of 0, which is absurd. The hill there has no flat top. It ends at a wall.

Ask the likelihood directly. At a rate $p$ the chance of no default is $(1-p)^{400}$, and that falls below 5 per cent when $p$ passes $3/400$. So say "below 0.75 per cent". With no event in $n$ rows the bound is always near $3/n$.
:::

::: practice Reading a standard error
- Take it from the bend at the top, and write beside it how many *events* supplied it.
- Ask whether the rows are separate stories. The bend believes it. These 62 strikes began in nine Junes, and [module 5](/lab/maximum-likelihood-numerical-econometrics/#mle-inference-comparison-worked) counts their error again.
- If the software offers expected and observed information, take the observed one. Efron and Hinkley gave the reasons in 1978 [@efron1978].
- When the hill is lopsided, use the cut of [module 3](/lab/maximum-likelihood-numerical-econometrics/#mle-identification-guide) in place of plus and minus 1.96 errors.
:::

```python check
import numpy as np
import statsmodels.api as sm
y = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
for stop, told in {10: (16, 33.3, 8.3), 20: (24, 39.4, 8.0),
                   80: (50, 42.4, 6.0), 240: (62, 42.7, 5.4)}.items():
    d, T = (y <= stop).sum(), np.minimum(y, stop).sum()
    assert (d, round(T/d, 1), round(T/d/np.sqrt(d), 1)) == told
rng = np.random.default_rng(1)
X = rng.standard_t(3, size=(20000, 100))
m = np.median(X, 1, keepdims=True)
for _ in range(60):
    w = 4/(3 + (X - m)**2)
    m = (w*X).sum(1, keepdims=True)/w.sum(1, keepdims=True)
assert abs(X.mean(1).std() - 0.173) < 0.004
assert abs(m.std() - 0.122) < 0.003
assert round(np.sqrt(3/100), 3) == 0.173 and round(np.sqrt(0.015), 3) == 0.122
assert round(np.sqrt(0.02*0.98/400), 3) == 0.007
slopes = (y - y.mean())/y.mean()**2
assert round((slopes**2).sum(), 3) == 0.039
assert round(len(y)/y.mean()**2, 3) == 0.034
assert abs((1 - 3/400)**400 - 0.05) < 0.001
z = np.linspace(0, 6, 6001)
assert abs(z[(4*z/(3 + z*z)).argmax()] - 1.7) < 0.04
```

=== interactive | mle-score-information-lab | Forty records, forty slopes
skills: mle.score
minutes: 6
level: core
param: n | Strikes in each record n | 10 to 200 by 10 | 60
param: shape | Shape of the true law (1 = exponential) | 0.25 to 4 by 0.25 | 1

Each line is the slope of one record's hill, for every mean you might propose. It crosses zero at that record's estimate. The true mean is 40 days in all of them.

Look along the vertical line at the truth: the short dashes show how the slopes scatter there. Then look along the zero line: the upright ticks show how the estimates scatter there. Change n and watch both. Then change the shape, so that the exponential law is wrong, and see which printed numbers part.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(5)
n, shape, truth = int({{n}}), {{shape}}, 40
y = rng.gamma(shape, truth/shape, size=(4000, n))

# the exponential law, used on all of them, right or wrong
slope = (y - truth).sum(1)/truth**2
bend = (2*y.sum(1) - n*truth)/truth**3
top = y.mean(1)
print(f"scatter of the slope, squared  {slope.var():.4f}")
print(f"average bend of the hill       {bend.mean():.4f}")
print(f"error promised by the bend   {1/np.sqrt(bend.mean()):.2f} days")
print(f"true scatter of the estimates  {top.std():.2f} days")

mu = np.linspace(20, 80, 200)
plt.figure(figsize=(6, 3.7))
for row in y[:40]:
    plt.plot(mu, (row.sum() - n*mu)/mu**2, color="C0", alpha=0.35, lw=1)
plt.axhline(0, color="C3", lw=1)
plt.axvline(truth, color="C3", ls=":")
# where the forty lines cross the truth, and where they cross zero
plt.plot(np.full(40, truth), slope[:40], "_", color="C2", ms=14)
plt.plot(top[:40], np.zeros(40), "|", color="C1", ms=14)
plt.xlim(20, 80)
plt.ylim(-1.2, 1.2)
plt.xlabel("a mean you propose, days")
plt.ylabel("slope of the hill")
```

With more strikes the dashes spread and the ticks draw together, because the lines cross the truth more steeply.

With shape 1 the first two numbers agree, and so do the last two. That is the information equality at work. With shape 0.5 the lengths are wilder than the law allows. The slope scatters more, the bend does not notice, and the promised error is too small by a factor of 1.4.

=== code | mle-score-information-worked | How hard does one observation pull?
skills: mle.score
minutes: 10
level: core

A hundred draws around a centre of 0, with fat tails. The average lets each draw pull in proportion to its distance. The t law gives a pull that grows and then fades. For both, the estimate is the place where all pulls cancel.

Three thousand such samples will show whether the guide was right: a scatter of 0.173 for the average and of 0.122 for the other centre. Then set `nu = 10`, which makes the tails thinner. Guess first what a hundred averaged draws are worth now.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(2)
nu, n = 3, 100

def pull(distance):
    # the score of a t law in its centre
    return (nu + 1)*distance/(nu + distance**2)

def likely_centre(y, steps=40):
    # pulls cancel at an average weighted by pull/distance
    m = np.median(y, axis=1, keepdims=True)
    for _ in range(steps):
        w = (nu + 1)/(nu + (y - m)**2)
        m = (w*y).sum(1, keepdims=True)/w.sum(1, keepdims=True)
    return m[:, 0]

y = rng.standard_t(nu, size=(3000, n))
average, likely = y.mean(1), likely_centre(y)
print(f"scatter of the average            {average.std():.3f}")
print(f"scatter of the likelihood centre  {likely.std():.3f}")
worth = 100*likely.var()/average.var()
print(f"100 draws, averaged, are worth {worth:.0f}")

one, x = y[0] - likely[0], np.linspace(-15, 15, 600)
print(f"the pulls at the estimate add up to {abs(pull(one).sum()):.0e}")
plt.figure(figsize=(6, 3.7))
plt.plot(x, x/3, color="C2", label="the average")
plt.plot(x, pull(x), color="C1", label="the t law")
plt.plot(one, pull(one), "o", color="C0", ms=4)
plt.ylim(-3, 3)
plt.xlabel("distance of a draw from the centre")
plt.ylabel("how hard it pulls")
plt.legend()
```

The dots are one sample. Those far out pull less than those in the middle distance, and that is the whole gain. The average trusts a draw at 9 nine times as much as a draw at 1. With `nu = 10` such draws are rare, and a hundred averaged draws are worth about 94.

The same line of code hides a method. Weights that depend on the last answer, an average with those weights, and again: it is the EM algorithm of [module 6](/lab/maximum-likelihood-numerical-econometrics/#mle-latent-climb) in disguise.

```python check
ratio = likely.var()/average.var()
assert 0.44 < ratio < 0.56, ratio
assert abs(average.std() - 0.173) < 0.01 and abs(likely.std() - 0.122) < 0.005
assert abs(pull(one).sum()) < 1e-6
nu = 10
y = rng.standard_t(nu, size=(3000, n))
assert 0.90 < likely_centre(y).var()/y.mean(1).var() < 0.98
assert 94 < 100/(nu/(nu - 2)*(nu + 1)/(nu + 3)) < 95
```

=== codechallenge | mle-score-information-challenge | How sure are you after 20 days?
skills: mle.score
minutes: 12
level: core

You went home after 20 days with 24 endings and 946 days watched. The log-likelihood is $-24\log\mu - 946/\mu$. Write its slope, and its bend, which is minus the second derivative. Then find `mu_hat`, where the slope is zero, and its standard error `se`.

```python starter
import numpy as np

d, T = 24, 946             # endings seen, days watched

def slope(mu):
    return ...

def bend(mu):              # minus the second derivative
    return ...

mu_hat = ...
se = ...
```

```python tests
def height(mu):
    return -d*np.log(mu) - T/mu
for mu in (25.0, 60.0):
    s = (height(mu + 1e-4) - height(mu - 1e-4))/2e-4
    b = -(height(mu + 0.01) - 2*height(mu) + height(mu - 0.01))/1e-4
    assert np.isclose(slope(mu), s, atol=1e-6), f"slope at {mu}: {s:.4f}"
    assert np.isclose(bend(mu), b, atol=1e-6), f"bend at {mu}: {b:.5f}"
assert abs(slope(mu_hat)) < 1e-9, "the slope is not zero at mu_hat"
assert np.isclose(se, bend(mu_hat)**-0.5), "one over the root of the bend"
print(f"{mu_hat:.1f} days, with a standard error of {se:.1f}.")
print(f"That is {se/mu_hat:.0%} of it: one over the root of {d}.")
print("The 38 strikes still going moved the estimate up from 7.8 days.")
print("They did not make its share of error any smaller.")
```

```python solution
import numpy as np

d, T = 24, 946

def slope(mu):
    return -d/mu + T/mu**2

def bend(mu):
    return -d/mu**2 + 2*T/mu**3

mu_hat = T/d
se = 1/np.sqrt(bend(mu_hat))
```

hint: The slope of `-d*log(mu)` is `-d/mu`, and that of `-T/mu` is `T/mu**2`.
hint: Differentiate the slope again and change the sign: `-d/mu**2 + 2*T/mu**3`.
hint: The slope is zero at `T/d`. The error is `1/np.sqrt(bend(mu_hat))`.
success: One hill, no second record, and you know that the answer is good to about eight days.

=== case | mle-score-information-case | Two loan books of 400
skills: mle.information
minutes: 8
level: core

A bank compares two books of 400 loans each. A manager says: "We know the default rate of book A much better. Its standard error is only 0.7 points."

| | Book A | Book B |
|---|---|---|
| Loans | 400 | 400 |
| Defaults | 8 | 80 |
| Default rate | 2.0 % | 20.0 % |
| Standard error, in points | 0.7 | 2.0 |

step: Losses grow in proportion to the rate. Is the manager right?
- [ ] Yes: the error of A is about a third of the error of B. :: In points it is. A loss forecast is off by a share, not by points.
- [x] No: A's error is 35 % of its rate, and B's only 10 %. :: 0.7 out of 2.0 against 2.0 out of 20.0. Eight events carry less news than eighty.
- [ ] Neither: the books hold 400 loans each, so both rates are known equally well. :: The number of loans is not what counts here. The number of defaults is.
explain: Information answers a question asked in some unit. For rare events the relative error is about one over the root of the number of events: 1/√8 is 35 %.

step: How many loans like those in book A would you need, for a standard error of a tenth of the rate?
- [ ] About 1,400. :: That is 3.5 times as many. The error falls with the root of the sample, so 3.5 has to be squared.
- [x] About 4,900. :: That many loans bring about 98 defaults, and one over the root of 98 is 10 %.
- [ ] About 40,000. :: That would bring 800 defaults and an error of 3.5 %.
explain: Count events, not rows. A hundred of them give about 10 %, whatever the event is.

step: A clerk pastes the file of book A in twice: 800 rows, 16 defaults. What does the software print?
- [ ] The same standard error, as nothing new was learned. :: Nothing was learned, but the software cannot know.
- [ ] An error message about duplicates. :: Two equal loans are perfectly possible, so nothing looks strange.
- [x] A standard error of 0.5 points in place of 0.7, and that is wrong. :: The bend adds up over rows, and the likelihood takes each row for a separate story.
explain: The bend of the hill is a sum over rows that are taken to be independent. Copies, clusters and repeated visits all make it too large.

```python check
import numpy as np
se = lambda p, n: np.sqrt(p*(1 - p)/n)
assert round(100*se(0.02, 400), 1) == 0.7 and round(100*se(0.2, 400), 1) == 2.0
assert round(se(0.02, 400)/0.02, 2) == 0.35 and round(se(0.2, 400)/0.2, 2) == 0.1
assert round(0.98/(0.02*0.01)) == 4900 and round(1/np.sqrt(98), 1) == 0.1
assert round(100*se(0.02, 800), 1) == 0.5
assert round(se(0.02, 40000)/0.02, 3) == 0.035
```

=== match | mle-score-information-match | What happens to the error?
skills: mle.information
minutes: 6
level: core

Each line on the left changes a study. Match it to what the change does to the standard error.

Four times as many independent observations => It halves
Every row of the file pasted in twice => The printed one is divided by 1.41, the true one stays
Strikes watched longer, so that 40 endings become 90 => As a share of the mean it falls from 16 % to 11 %
Lengths written in hours and no longer in days => It is 24 times as large, and the same share of the mean
An average taken where the law has fat tails (t with 3) => It is as large as if half the draws were lost
A parameter that appears nowhere in the likelihood => There is none, because the hill does not bend

```python check
import numpy as np
assert round(100/np.sqrt(40)) == 16 and round(100/np.sqrt(90)) == 11
```
