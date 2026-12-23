---
course: foundations
module: estimators
title: 3 · What makes one recipe better
summary: An estimate is judged by its recipe: how far it lands from the truth in all the samples you did not get.
---

=== read | foundations-estimators-guide | How many tanks?
skills: foundations.estimator-properties, foundations.law-large-numbers
minutes: 13
level: applied

In early 1943 a division of the American embassy in London began to study the serial numbers on captured German equipment. It started with tyres. Tanks, trucks, guns and rockets followed [@ruggles1947]. A factory that numbers its tanks from 1 upwards tells everyone who finds a few of them how many there are.

Here is a small case with invented numbers. Ten tanks have been captured: 19, 42, 61, 88, 137, 160, 199, 214, 246 and 271.

How many were built? Write down a number before you read on.

Three recipes come to mind.

| Recipe | For these ten |
|---|---|
| A: the largest number | 271 |
| B: twice the average, less one | 286 |
| C: the largest plus a tenth of it, less one | 297 |

B turns a fact round: the numbers from 1 to $N$ have the average $(N+1)/2$. Which recipe is best? One sample cannot say. You have to ask what each recipe does in all the samples that might have been captured. So let there be 300 tanks, and let chance capture ten of them, again and again.

| Recipe | On average | Spread | Typical miss |
|---|---|---|---|
| A: the largest | 274 | 25 | 36 |
| B: twice the average | 300 | 54 | 54 |
| C: the largest, stretched | 300 | 27 | 27 |

A is never too high and usually too low. B is right on average. And A is the better recipe: it typically misses by 36 where B misses by 54. B even contradicts itself. In 29 samples of 100 it names a number smaller than one that has been seen.

::: statement Bias, spread and the typical miss
An **estimator** $\hat\theta$ is a recipe that turns data into a number, and $\theta$ is the truth it aims at. Its **bias** is $\E[\hat\theta] - \theta$. It is **unbiased** if the bias is zero whatever $\theta$ is. Its **mean squared error** is

$$ {#eq:mse}
\E\big[(\hat\theta - \theta)^2\big] = \big(\E[\hat\theta] - \theta\big)^2 + \Var(\hat\theta),
$$

and the root of that is the typical miss. The recipe is **consistent** if, as the sample grows, the chance of a miss larger than any fixed distance goes to zero. This is written $\hat\theta \pto \theta$.
:::

::: proof Split the miss in two
Write $\hat\theta - \theta$ as $(\hat\theta - \E[\hat\theta]) + (\E[\hat\theta] - \theta)$. The first part has mean zero and the second is a fixed number. Square the sum and take expectations. The mixed term is twice the fixed number times zero.
:::

For recipe A: $26^2 + 25^2 \approx 36^2$. Both kinds of error count alike, so a recipe may trade one for the other.

## From the wild recipe to the best one

C was not found by trying factors. It is B, after everything has been averaged away that says nothing about $N$.

Suppose somebody tells you only that the largest number is 271. The other nine are then a random draw from 1 to 270, however many tanks were built. They carry no news about $N$. B listens to them all the same, and that is where its extra spread comes from.

::: statement Rao–Blackwell: average away what says nothing
Let $\hat\theta$ be unbiased with a finite variance. Let $T$ be a summary of the data such that, once $T$ is given, the distribution of the data does not depend on $\theta$ any more. ($T$ is then called **sufficient**.) Put $\tilde\theta = \E[\hat\theta \mid T]$. This is a recipe, it is unbiased, and for every $\theta$

$$
\Var(\tilde\theta) \le \Var(\hat\theta).
$$
:::

::: proof The variance splits
Given $T$, nothing depends on $\theta$. So $\E[\hat\theta \mid T]$ can be worked out from the data alone, and it is a recipe. Its mean is $\E[\hat\theta] = \theta$. As in [module 1](/lab/statistical-foundations-simulation-asymptotics/#foundations-probability-guide), the variance of $\hat\theta$ has a part that $T$ explains and a part that is left:

$$
\Var(\hat\theta) = \Var\big(\E[\hat\theta \mid T]\big) + \E\big[\Var(\hat\theta \mid T)\big].
$$

The second part is never negative, and it is zero only if $T$ fixes $\hat\theta$ already. Blackwell published the argument in 1947 [@blackwell1947]. The name also honours C. R. Rao.
:::

::: example B becomes C
Let $m$ be the largest of $k$ numbers. The other $k - 1$ are drawn from 1 to $m - 1$, so on average they are $m/2$. Then

$$
\begin{aligned}
\E[2\bar x - 1 \mid m] &= \frac 2k \Big(m + (k-1)\,\frac m2\Big) - 1\\
&= m\Big(1 + \frac 1k\Big) - 1 .
\end{aligned}
$$

With ten tanks: the largest plus a tenth of it, less one.
:::

::: aside Why no unbiased recipe beats C
Average any unbiased recipe in this way and it becomes a function $g(m)$ with $\E[g(m)] = N$ for every $N$. There is only one. If $N = k$, the largest is $k$ for certain, so $g(k) = k$. With that known, $N = k+1$ fixes $g(k+1)$, and so on, step by step. Goodman derived such recipes for serial numbers in 1952 [@goodman1952].

Other problems have a floor instead, below which no unbiased recipe can go: one over the *information* in the data, as [Maximum Likelihood](/lab/maximum-likelihood-numerical-econometrics/#mle-score-information-guide) proves. It holds for laws that change smoothly with $\theta$. A list that ends sharply at $N$ does not, so C may learn faster than any such floor allows.
:::

## Two words that promise less than they seem

*Unbiased* speaks about the average over samples that nobody will take. Twice the *first* number, less one, is unbiased too, and it ignores nine tanks of ten.

*Consistent* speaks about samples that grow without end, and so about a factory far larger than any sample. There A and B both settle on the truth, at different speeds. An average learns like $1/\sqrt k$ and the largest number like $1/k$. Ten times the tanks make the typical miss of B three times smaller, and that of A nine times.

::: pitfall A square root is enough to destroy it
Take a positive estimate that is unbiased and not always right. Then its root, its logarithm and its inverse are biased for theirs. The sample variance with $n-1$ is unbiased. Its root, the standard deviation, is 6 % too low on average for five normal observations. Do not pay much for a property that a square root removes.
:::

::: practice Choosing a recipe
1. Say what a miss costs, and only then ask for the best. The challenge of this module has two answers for two costs.
2. Simulate with a truth you know. Report three numbers: the average, the spread, the typical miss.
3. Ask what happens to the estimate afterwards. If a hundred of them will be averaged, their luck cancels and their common bias does not.
4. When you estimate many things at once, let them help one another. [Bayesian Econometrics](/lab/bayesian-econometrics/) shows how a little bias in each lowers the squared misses of all together.
:::

```python check
import numpy as np
from math import comb
from scipy.special import gammaln
s = [19, 42, 61, 88, 137, 160, 199, 214, 246, 271]
assert round(2*np.mean(s) - 1) == 286 and round(271*1.1 - 1) == 297
N = 300
def law(k):
    m = np.arange(k, N + 1)
    return m, np.array([comb(int(a) - 1, k - 1)/comb(N, k) for a in m])
def look(g, p):
    e = (g*p).sum()
    return e, ((g - e)**2*p).sum()**.5, ((g - N)**2*p).sum()**.5
m, p = law(10)
assert abs(p.sum() - 1) < 1e-9
a, c = look(m, p), look(m*1.1 - 1, p)
assert abs(a[0] - 274) < .5 and abs(a[1] - 25) < .5 and abs(a[2] - 36) < .05
assert abs(c[0] - 300) < 1e-6 and abs(c[1] - 27) < .05
b = lambda k: ((N + 1)*(N - k)/(3*k))**.5
assert abs(b(10) - 54) < .1
assert abs((26**2 + 25**2)**.5 - 36) < .1
# only one function of the largest is right on average for every N: solve for it, N by N
from fractions import Fraction
g = {}
for M in range(10, 31):
    rest = sum(g[j]*Fraction(comb(j - 1, 9), comb(M, 10)) for j in range(10, M))
    g[M] = (M - rest)/Fraction(comb(M - 1, 9), comb(M, 10))
assert all(g[j] == Fraction(11*j, 10) - 1 for j in g)
# a very large factory: the typical miss of A and of B, as shares of N
miss_a = lambda k: (2/((k + 1)*(k + 2)))**.5
assert abs(miss_a(10)/miss_a(100) - 9) < .2 and abs(10**.5 - 3) < .2
rng = np.random.default_rng(1)
x = np.argpartition(rng.random((20000, N)), 10, axis=1)[:, :10] + 1
top, two = x.max(1), 2*x.mean(1) - 1
assert abs(two.mean() - 300) < 1.5 and abs(two.std() - 54) < 1
assert abs((two < top).mean() - .29) < .012
near = abs(top - 271) <= 2
assert abs(two[near].mean() - (top[near]*1.1 - 1).mean()) < 4
c4 = (2/4)**.5*np.exp(gammaln(2.5) - gammaln(2))
assert abs(c4 - .94) < .001
```

=== interactive | foundations-estimators-lab | Stretch the largest number
skills: foundations.estimator-properties, foundations.law-large-numbers
minutes: 6
level: applied
param: k | Tanks captured | 2 to 50 by 1 | 10
param: stretch | Stretch the largest number by, in % | 0 to 60 by 1 | 0

There are 300 tanks. Your guess is the largest number you captured, stretched by a few per cent. The pile shows every guess you could end up with, and how likely each is.

Find two settings for ten tanks: the stretch at which the guess is right on average, and the stretch at which the typical miss is smallest. Then do the same with two tanks. Say first whether the two settings will be the same.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import comb

N, k, stretch = 300, {{k}}, {{stretch}}/100

# every set of k tanks is equally likely, so the largest number
# is at most m in comb(m, k) sets of comb(N, k)
m = np.arange(k, N + 1)
chance = np.diff(comb(m, k)/comb(N, k), prepend=0)
guess = m*(1 + stretch)

mean = np.sum(guess*chance)
spread = np.sqrt(np.sum((guess - mean)**2*chance))
miss = np.sqrt(np.sum((guess - N)**2*chance))

plt.figure(figsize=(6, 3.7))
plt.fill_between(guess, chance, step="mid", color="C1", alpha=.75)
plt.axvline(N, color="C0", label="the truth")
plt.axvline(mean, color="C2", ls="--", label="your average")
plt.legend()
plt.xlim(0, 480)
plt.ylim(0, chance.max()*1.08)
plt.yticks([])
plt.xlabel("guess for the number of tanks")

side = "low" if mean < N else "high"
print(f"on average {mean:.0f}, too {side} by {abs(mean - N):.0f}")
print(f"spread {spread:.1f}")
print(f"typical miss {miss:.1f}")
```

Without a stretch the pile ends in a cliff at the truth, and every guess leans to the same side. Stretch, and the cliff moves past the truth until the pile balances on it.

With ten tanks the pile balances at 10 %, and the typical miss is smallest at 9 %. (It says 301 and not 300, because the "less one" of the lesson is left out.) With two tanks it is 50 % against 33 %. The closest recipe stops a little short of being right on average. The last piece of bias would cost more spread than it is worth.

```python check
def look(k, s):
    m = np.arange(k, 301); p = np.diff(comb(m, k)/comb(300, k), prepend=0); g = m*(1 + s)
    return (g*p).sum(), ((g - 300)**2*p).sum()**.5
for k, fair, close in [(10, 10, 9), (2, 50, 33)]:
    s = np.arange(61)
    assert s[np.argmin([abs(look(k, a/100)[0] - 300) for a in s])] == fair
    assert s[np.argmin([look(k, a/100)[1] for a in s])] == close
```

=== code | foundations-estimators-worked | Wrong on average, and four times as close
skills: foundations.estimator-properties
minutes: 9
level: applied

A health office wants to know how many women died of breast cancer in its 301 counties over twenty years, on average. It can read the registers of 30 counties, drawn at random. How many women live in each county is known. (The figures are real: the data set `cancer` of statsmodels. It counts white women, in counties of the Carolinas and Georgia.)

Two recipes. The plain one takes the average of the thirty counties. The other counts the deaths *per head* in the thirty and multiplies by the average population of all 301. The second is a ratio of two averages, and such a ratio is biased. Here the truth is known. Which recipe would you take, and what does the bias cost?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.cancer.load_pandas().data
deaths = d["cancer"].to_numpy(float)
people = d["population"].to_numpy(float)
truth, census = deaths.mean(), people.mean()

# 5,000 times: visit 30 of the 301 counties
rng = np.random.default_rng(19)
visit = rng.random((5000, 301)).argpartition(30, axis=1)[:, :30]
plain = deaths[visit].mean(axis=1)
ratio = census*deaths[visit].sum(axis=1)/people[visit].sum(axis=1)

plt.figure(figsize=(6, 3.7))
steps = np.arange(15, 75, 1)
for x, name, color in [(plain, "average of 30 counties", "C2"),
                       (ratio, "deaths per head", "C1")]:
    plt.hist(x, steps, density=True, histtype="stepfilled",
             color=color, alpha=.75, label=name)
    miss = np.sqrt(np.mean((x - truth)**2))
    print(f"{name}: {x.mean():.1f} on average, "
          f"typical miss {miss:.1f}")
plt.axvline(truth, color="C0", ls="--", label="the truth, 39.9")
plt.legend()
plt.yticks([])
plt.xlabel("estimated deaths per county")
```

The ratio is biased, as promised, by less than 0.03 deaths. In exchange the typical miss falls from 8.8 to 2.3. To do as well, the plain average would have to visit 190 counties.

The reason is the scatter of deaths against population: a correlation of 0.97. Counties differ in their deaths mostly because they differ in size, and size is known. The ratio does not guess what the census has already counted.

Its standard error needs the delta method, because both averages move at once: see [module 7](/lab/statistical-foundations-simulation-asymptotics/#foundations-influence-delta). The same idea makes experiments cheaper. Take out of each outcome what was known before the start, and compare what is left.

```python check
r = lambda x: np.sqrt(np.mean((x - truth)**2))
assert abs(r(plain) - 8.8) < .05 and abs(r(ratio) - 2.3) < .05 and abs(ratio.mean() - truth) < .05
S2 = deaths.var(ddof=1)
# the bias of the ratio, to second order
lean = (1/30 - 1/301)*(truth/census*people.var(ddof=1) - np.cov(deaths, people)[0, 1])/census
assert -.03 < lean < 0
assert abs((S2*(1/30 - 1/301))**.5 - 8.8) < .1
assert abs(1/(r(ratio)**2/S2 + 1/301) - 190) < 8
assert abs(np.corrcoef(deaths, people)[0, 1] - .97) < .005 and abs(truth - 39.9) < .05
```

=== codechallenge | foundations-estimators-challenge | Divide by what?
skills: foundations.estimator-properties
minutes: 11
level: applied

You measure five times and want the variance. Add up the squared deviations from your own average and call the sum `S`. The textbook divides it by 4, because $S/4$ is unbiased. Is 4 the best divisor?

The data are simulated with a true variance of 1. For every divisor compute two costs. `square` is the mean of $(S/d - 1)^2$. `factor` is the mean of $(\log(S/d))^2$, for somebody to whom twice too large is as bad as half as large. Then `best_square` and `best_factor`, the divisors with the smallest cost.

```python starter
import numpy as np

rng = np.random.default_rng(1)
# 100,000 samples of five
x = rng.normal(0, 1, (100_000, 5))
divisors = np.arange(2, 10)

S = ...             # one number for each sample
square = ...        # one number for each divisor
factor = ...
best_square = ...
best_factor = ...
```

```python tests
assert np.shape(S) == (100_000,), "S: one sum for each sample"
assert abs(np.mean(S) - 4) < .05, "S: deviations from its own average"
d = np.arange(2, 10)
assert np.shape(square) == (8,) and np.shape(factor) == (8,)
known = 24/d**2 - 8/d + 1
assert np.allclose(square, known, atol=.1), "square: mean of (S/d - 1)**2"
right = [np.mean(np.log(S/k)**2) for k in d]
assert np.allclose(factor, right, atol=.01), "factor: np.log(S/d)**2"
assert best_square == 6 and best_factor == 3
print(f"In squares: 6 costs {square[4]:.2f}, 4 costs {square[2]:.2f}.")
print(f"As a factor: 3 costs {factor[1]:.2f}, 4 costs {factor[2]:.2f}.")
```

```python solution
import numpy as np

rng = np.random.default_rng(1)
x = rng.normal(0, 1, (100_000, 5))
divisors = np.arange(2, 10)

S = ((x - x.mean(axis=1, keepdims=True))**2).sum(axis=1)
square = np.array([np.mean((S/d - 1)**2) for d in divisors])
factor = np.array([np.mean(np.log(S/d)**2) for d in divisors])
best_square = divisors[square.argmin()]
best_factor = divisors[factor.argmin()]
```

hint: `x.mean(axis=1, keepdims=True)` is the average of each sample, as a column you can subtract.
hint: Square the deviations and add along `axis=1`. That is `S`.
hint: `[np.mean((S/d - 1)**2) for d in divisors]`, and `argmin` finds the smallest.
success: Six wins in squares, three wins as a factor, and the unbiased four wins neither. Best has no meaning until you say what a miss costs. (There is a cost that picks four: Stein's, x − log x − 1 for x = S/d.)

```python check
import numpy as np
from scipy.special import digamma
d = np.arange(2, 10); e_log = digamma(2) + np.log(2)  # S is a chi-squared with 4 degrees of freedom
assert d[np.argmin(24/d**2 - 8/d + 1)] == 6 and abs(np.exp(e_log) - 3.05) < .01
assert d[np.argmin(4/d - (e_log - np.log(d)) - 1)] == 4
```

=== case | foundations-estimators-case | One town, or a hundred?
skills: foundations.estimator-properties
minutes: 7
level: applied

You advise 100 towns on the price of parking. For each you need the elasticity: how many per cent of the drivers stay away when the price rises by 1 %. You have two recipes. Trials with invented towns, where the truth was known, show how they err.

| Recipe | Average error | Standard deviation |
|---|---|---|
| A: a short experiment in each town | 0.00 | 0.20 |
| B: two years of sales records | 0.05 | 0.08 |

B errs in the same direction in every town, because the expensive hours are also the busy ones.

step: The mayor of one town wants the figure for that town. Which recipe do you take?
- [ ] A, because it is unbiased. :: It is right on average over experiments nobody will repeat. The one that counts here typically misses by 0.20.
- [x] B, although it is biased. :: Its typical miss is the root of 0.05² + 0.08², which is 0.094: less than half of A's 0.20.
- [ ] The plain average of both. :: It misses by 0.11. With the right weights a mixture would beat both, and equal weights are not the right ones.
explain: For one use of one number the mean squared error decides, and bias is only one part of it.

step: The ministry wants the average over all 100 towns. Which recipe now?
- [ ] B again, since it was the better one. :: Its 0.05 is the same everywhere. It does not cancel, and 0.051 is left.
- [ ] Either: with 100 towns the law of large numbers repairs both. :: The law works on luck. It leaves a common bias where it is.
- [x] A: the luck of 100 experiments nearly cancels. :: 0.20 divided by the root of 100 is 0.02, and there is no bias under it.
explain: Averaging changes the exchange rate between bias and spread. The same two recipes, another use, another winner.

step: A colleague defends the short experiments: "Our recipe is consistent." They last 40 days each. What does the word promise for 40 days?
- [ ] That the error is small. :: At 40 days the typical miss is 0.20. Consistency does not know this number.
- [x] Nothing at all. :: It speaks about experiments that grow without end. How far off 40 days are is a question for the standard deviation.
- [ ] That the estimate is unbiased. :: Neither word contains the other. The largest serial number is consistent and always leans to one side.
explain: Unbiased is about the average at one sample size, consistent about the limit. The typical miss at your own sample size is what you live with.

```python check
r = lambda b, s: (b*b + s*s)**.5
assert abs(r(.05, .08) - .094) < .0005
assert abs(r(.025, (.2**2 + .08**2)**.5/2) - .11) < .001
w = (.05**2 + .08**2)/(.05**2 + .08**2 + .2**2)
assert r(.05*(1 - w), ((w*.2)**2 + ((1 - w)*.08)**2)**.5) < .09
assert abs(.2/10 - .02) < 1e-9 and abs(r(.05, .008) - .051) < .0005
```

=== match | foundations-estimators-match | Six recipes, six characters
skills: foundations.estimator-properties
minutes: 5
level: applied

Every recipe guesses the number of tanks from $k$ captured ones. Match it to its character.

The largest number => Never too high, and it settles on the truth
Twice the average, less one => Right on average, with a miss that shrinks like $1/\sqrt{k}$
The largest plus a k-th of it, less one => Right on average, with the smallest variance of all that are
Twice the first number, less one => Right on average, and it never learns
Twice the largest number => It settles, on twice the truth
Always 300, whatever was captured => No spread at all, and right only by accident
