---
course: foundations
module: simulation-bootstrap
title: 5 · Monte Carlo and the bootstrap
summary: How to see the samples you did not get, from a law you know or from the one sample you have.
---

=== read | foundations-simulation-bootstrap-guide | Drawing the samples you did not get
skills: foundations.monte-carlo, foundations.bootstrap
minutes: 12
level: advanced
figure: foundations/bootstrap

You have one sample: thirty waits for a bus, or thirty people's visits to a doctor. Its average is off by some amount. By how much? The answer lies in the samples you did not get.

If you knew the law behind them, a computer could draw ten thousand more. You would work out the average of each and look at the pile. That is **Monte Carlo**: you choose the truth, and you watch what a recipe makes of it.

You do not know the law. But you hold a picture of it, the sample itself. So draw from that: thirty at a time, each time putting back what you drew. That is the **bootstrap** [@efron1979].

| | In the world | In the computer |
|---|---|---|
| The law | $F$, unknown | the sample, each value with weight $1/n$ |
| The truth | $\theta$ | $\hat\theta$, from your sample |
| One study | $\hat\theta$ | $\hat\theta^*$, from a redrawn sample |
| Its error | $\hat\theta - \theta$, never seen | $\hat\theta^* - \hat\theta$, as often as you like |

The bootstrap makes one claim: the errors in the last column behave like those in the middle one. Notice what it does not claim. The redrawn averages gather around *your* average, not around the truth. No resampling can tell you where the truth is. It tells you how far such averages stray.

::: statement What redrawing gives
Let $x_1, \dots, x_n$ be independent draws from a law with mean $\mu$ and variance $\sigma^2$, finite and not zero. Let $\bar x^*$ be the mean of $n$ draws from them with replacement. A star on $\E$ or $\Var$ means: over all redraws of this one sample. Then exactly

$$ {#eq:boot}
\begin{aligned}
\E^*[\bar x^*] &= \bar x, \qquad \Var^*(\bar x^*) = \frac{\hat\sigma^2}{n},\\
\hat\sigma^2 &= \frac1n\sum_{i=1}^n (x_i - \bar x)^2 .
\end{aligned}
$$

As $n$ grows, $\sqrt n\,(\bar x - \mu)$ becomes normal, $\N(0, \sigma^2)$. For almost every sample $\sqrt n\,(\bar x^* - \bar x)$ has the same limit over its redraws. So have smooth functions of such averages: a ratio whose denominator is not zero in the limit, or a slope.
:::

::: proof Why the two limits agree
One redraw takes each $x_i$ with chance $1/n$. So its mean is $\bar x$ and its variance is $\hat\sigma^2$. An average of $n$ independent redraws keeps the mean and divides the variance by $n$. That is [eq:boot].

For the limit, look at the redrawn sample as what it is: $n$ independent draws from a law with mean $\bar x$ and variance $\hat\sigma^2$. The central limit theorem of [module 4](/lab/statistical-foundations-simulation-asymptotics/#foundations-asymptotics-guide) applies to it as to any other sample. The law changes with $n$, but with a finite variance no single $x_i$ comes to dominate, and that is all the theorem needs. The limit has variance $\lim \hat\sigma^2 = \sigma^2$ by the law of large numbers. Smooth functions follow by the [delta method](/lab/statistical-foundations-simulation-asymptotics/#foundations-influence-delta) of module 7. The full argument, with examples where it fails, is in Bickel and Freedman [@bickel1981].
:::

## Three intervals from one pile

**The percentile interval** cuts 2.5 % from each end of the pile of $\hat\theta^*$. It takes one line of code.

**The normal interval** is $\hat\theta \pm 1.96$ times the standard deviation of the pile. It errs on the wide side when a few redraws are wild [@hahnliao2021].

**The studentised interval** takes one more step. For every redraw it also works out a standard error, and piles up the ratios $t^* = (\hat\theta^* - \hat\theta)/\se^*$. Let $q_{lo}$ and $q_{hi}$ cut 2.5 % from the lower and from the upper end of that pile. The interval is

$$ {#eq:student}
\hat\theta - q_{hi}\,\se \quad\text{to}\quad \hat\theta - q_{lo}\,\se .
$$

Look twice: the *upper* end of the pile sets the *lower* end of the interval. And why the detour? In skewed data a low mean comes with a small standard error, as [module 4](/lab/statistical-foundations-simulation-asymptotics/#foundations-asymptotics-guide) showed. A pile of means cannot show that the two go together. A pile of ratios can.

Software often prints a fourth, **BCa**. It moves the two cuts of the percentile interval by an estimate of bias and of skewness [@efron1987], and `scipy.stats.bootstrap` returns it unless you ask for another.

::: aside Why a ratio is worth it
Take the chance that estimate over standard error lies below $x$. It is $\Phi(x)$ plus a term of order $1/\sqrt n$, which the skewness of the data sets. The normal and the percentile interval leave that term in. The studentised bootstrap copies it, with the skewness of the sample in place of the true one, and what is left is of order $1/n$. Hall compared seven bootstrap methods. The two most promising were this one and BCa [@hall1988].
:::

::: pitfall Three places where it breaks
- **Dependence.** Redrawing single quarters of a series destroys its memory. Redraw blocks of neighbours [@kunsch1989], and let a rule choose their length [@politiswhite2004], in its corrected form [@patton2009].
- **Very heavy tails.** With an infinite variance the shape of the pile stays an accident of your sample, however large it is [@athreya1987].
- **Estimates that jump.** The largest value of a sample is the classic case. It has a lesson of its own below. Matching is another: each treated person is compared with the most similar untreated one. That estimate has a normal limit, and the bootstrap still fails for it [@abadieimbens2008].
:::

::: practice Before you trust a pile
1. **Redraw what was drawn.** If villages were sampled, redraw villages, with all their people. If there are few villages, take the [wild cluster bootstrap](/lab/ordinary-least-squares/#ols-robust-wild).
2. **Draw enough.** A chance $p$ that is estimated from $R$ runs has a standard error of $\sqrt{p(1-p)/R}$. With 2,000 runs of an interval that holds the truth in 95 % of them, that is half a point. For an interval itself, 2,000 redraws are a good habit.
3. **Fix the seed and print it.** Then change it once. Digits that move are digits you should not report.
4. **Say which interval.** "Bootstrap" names three of them at least.
:::

```python check
import numpy as np
rng = np.random.default_rng(1)
x = rng.gamma(2, 2, 30)
m = rng.choice(x, (400000, 30)).mean(1)
assert abs(m.mean() - x.mean()) < .004 and abs(m.var()/(x.var()/30) - 1) < .01
assert abs(np.sqrt(.95*.05/2000) - .005) < .0002
```

=== interactive | foundations-simulation-bootstrap-lab | Two piles, one of them real
skills: foundations.bootstrap
minutes: 7
level: advanced
param: what | Compute the 1 mean, 2 median, 3 largest | 1 to 3 by 1 | 1
param: n | Waits in your sample | 20 to 200 by 10 | 30
param: seed | Another sample | 1 to 20 by 1 | 4

Simulated waits for a bus, whose law the computer knows and you do not: exponential, five minutes on average. The outline shows how the estimate truly varies over 4,000 fresh samples. The solid pile is the bootstrap, made from your one sample.

First turn to another sample a few times and watch which part of the solid pile is right. Then compute the largest wait.

```python
import numpy as np
import matplotlib.pyplot as plt

what, n, seed = int({{what}}), int({{n}}), int({{seed}})
recipe = [np.mean, np.median, np.max][what - 1]
name = ["mean", "median", "largest"][what - 1]

rng = np.random.default_rng(seed)
# all that you have, redrawn; then what only the computer can do
mine = rng.exponential(5, n)
redrawn = recipe(rng.choice(mine, (4000, n)), axis=1)
fresh = recipe(rng.exponential(5, (4000, n)), axis=1)

lo, hi = np.quantile(np.append(redrawn, fresh), [0, .998])
bins = np.linspace(lo, hi, 61)
plt.figure(figsize=(6, 3.7))
plt.hist(redrawn, bins, histtype="stepfilled", color="C1", alpha=.8,
         label="redrawn from your sample")
plt.hist(fresh, bins, histtype="step", color="C0", lw=2,
         label="fresh samples")
plt.axvline(recipe(mine), color="C2", label="your estimate")
plt.legend()
plt.yticks([])
plt.xlabel(f"{name} of {n} waits, in minutes")

print(f"your {name}: {recipe(mine):.2f} minutes")
print(f"spread of the redrawn {redrawn.std():.2f}, true {fresh.std():.2f}")
top = np.mean(np.isclose(redrawn, recipe(mine)))
if top > .2:
    print(f"{top:.0%} of the redrawn values are your own largest wait")
```

For the mean and the median the solid pile stands in a different place from sample to sample, around your own estimate. Its width comes out roughly right, and the more so the more waits you have. That is all the bootstrap promises, and all you need for a standard error.

For the largest wait it is wrong at every sample size. A redraw can never exceed the largest wait you have, and in nearly two cases of three it repeats exactly that one.

```python check
r = np.random.default_rng(8)
def widths(f, n, tries=200):
    true = f(r.exponential(5, (20000, n)), axis=1).std()
    return [f(r.choice(r.exponential(5, n), (800, n)), axis=1).std()/true for _ in range(tries)]
# the width of the solid pile over the true one: roughly right, and better with more waits
for f in (np.mean, np.median):
    few, many = widths(f, 30), widths(f, 200)
    assert .85 < np.median(few) < 1.1 and np.std(many) < np.std(few) < .4, (np.median(few), np.std(few), np.std(many))
for m in (20, 200): assert abs(1 - (1 - 1/m)**m - .64) < .01
```

=== code | foundations-simulation-bootstrap-worked | Three intervals, two thousand studies
skills: foundations.monte-carlo, foundations.bootstrap
minutes: 12
level: advanced

Monte Carlo can judge the bootstrap. Take 20,190 years of doctor visits and pretend that they are everybody. Then the truth is known: 2.86 visits a year. Draw 2,000 studies of thirty years each, give every study three 95 % intervals, and count how often each holds the truth.

Which of the three do you expect to win, and on which side will the others miss?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.stats import t as student

d = sm.datasets.randhie.load_pandas().data
everybody = d["mdvis"].to_numpy(float)
truth = everybody.mean()

rng = np.random.default_rng(1)
n, studies, B = 30, 2000, 999
# one study in each column
x = rng.choice(everybody, (n, studies))
mean, se = x.mean(0), x.std(0, ddof=1)/np.sqrt(n)

# one row for each redraw: how often it takes each person, over n
taken = rng.multinomial(n, np.full(n, 1/n), B)/n
mean_b = taken @ x
se_b = np.sqrt((taken @ x**2 - mean_b**2)/(n - 1))
ratio = (mean_b - mean)/np.maximum(se_b, 1e-9)

names, misses = [], []

def report(name, low, high):
    below, above = np.mean(high < truth), np.mean(low > truth)
    print(f"{name:12s} holds it {1 - below - above:.1%}   "
          f"too low {below:.1%}   too high {above:.1%}")
    names.append(name)
    misses.append([-100*below, 100*above])

t = student.ppf(.975, n - 1)
report("textbook t", mean - t*se, mean + t*se)
report("percentile", *np.quantile(mean_b, [.025, .975], axis=0))
q = np.quantile(ratio, [.025, .975], axis=0)
report("studentised", mean - q[1]*se, mean - q[0]*se)

low, high = np.array(misses).T
plt.figure(figsize=(6, 3))
plt.barh(names, low, color="C2", label="lies too low")
plt.barh(names, high, color="C1", label="lies too high")
plt.axvline(-2.5, color="C0", ls="--", label="promised")
plt.axvline(2.5, color="C0", ls="--")
plt.legend()
plt.gca().invert_yaxis()
plt.xticks([-10, -5, 0, 5], [10, 5, 0, 5])
plt.xlabel("studies in 100 whose interval misses the truth")
```

The percentile interval is no better here than the textbook. Hesterberg reports the same for small samples and the reverse for larger ones [@hesterberg2015]. The studentised interval closes more than half of the gap. (BCa, which the code leaves out, holds the truth in 90 % of such samples: it too has to guess the skewness from thirty numbers.)

Look at the sides. Nearly all misses of the first two are intervals that lie below the truth: samples without a frequent patient. The studentised interval stretches towards the side where the danger is.

How sure is the table? With 2,000 studies each percentage has a standard error of about 0.7 points. The gaps between the rows are surer, because all three intervals saw the same studies. The gap between the first two has an error of 0.3 points and the one between the first and the third 0.6. So the first gap says nothing, and the second is real. Now set `n = 100` and predict the three rows before you run it.

```python check
cover = lambda lo, hi: np.mean((lo <= truth) & (truth <= hi))
a = cover(mean - t*se, mean + t*se)
b = cover(*np.quantile(mean_b, [.025, .975], axis=0))
c = cover(mean - q[1]*se, mean - q[0]*se)
assert abs(a - .89) < .02 and abs(b - .887) < .02 and abs(c - .929) < .02, (a, b, c)
assert .5 < (c - a)/(.95 - a) < .85, (c - a)/(.95 - a)
assert abs(np.sqrt(.89*.11/studies) - .007) < .0005
# the same studies stand behind every row: the error of a gap, pair by pair
holds = lambda lo, hi: (1.*((lo <= truth) & (truth <= hi)))
h = [holds(mean - t*se, mean + t*se), holds(*np.quantile(mean_b, [.025, .975], axis=0)), holds(mean - q[1]*se, mean - q[0]*se)]
gap = lambda i, j: (h[i] - h[j]).std()/studies**.5
assert abs(gap(0, 1) - .003) < .0006 and abs(gap(0, 2) - .0055) < .0008, (gap(0, 1), gap(0, 2))
assert abs(h[0].mean() - h[1].mean()) < 2*gap(0, 1) and h[2].mean() - h[0].mean() > 4*gap(0, 2)
# BCa on the same redraws
from scipy.stats import norm
dev = x - mean
curve = (dev**3).sum(0)/(6*(dev**2).sum(0)**1.5)
shift = norm.ppf((mean_b < mean).mean(0) + .5*(mean_b == mean).mean(0))
pile = np.sort(mean_b, axis=0)
def cut(z):
    p = norm.cdf(shift + (shift + z)/(1 - curve*(shift + z)))
    return pile[np.clip((p*(B + 1)).astype(int) - 1, 0, B - 1), np.arange(studies)]
b4 = cover(cut(-1.96), cut(1.96))
assert abs(b4 - .897) < .018, b4
```

=== codechallenge | foundations-simulation-bootstrap-challenge | Keep the neighbours together
skills: foundations.bootstrap
minutes: 12
level: advanced

American output grew by 3.1 % a year on average between 1959 and 2009. A good quarter tends to follow a good quarter, so the 202 numbers are not 202 pieces of news.

Work out the standard error of the average twice from 4,000 redraws. For `alone`, redraw single quarters. For `blocks`, redraw 25 blocks of 8 neighbouring quarters, each beginning anywhere. Both are standard deviations of a pile of means.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
growth = 400*np.diff(np.log(d["realgdp"]))  # % a year
n, B, L = len(growth), 4000, 8
rng = np.random.default_rng(3)

# positions of single quarters, one history in each row
one = rng.integers(0, n, (B, n))
alone = ...

start = rng.integers(0, n - L + 1, (B, n//L))
# shape (B, 25, 8): each start and the seven that follow it
position = ...
blocks = ...
```

```python tests
means = np.convolve(growth, np.ones(L)/L, "valid")
# what endless redraws would give
exact = means.std()/np.sqrt(n//L)
usual = growth.std()/np.sqrt(n)
assert np.ndim(alone) == 0 and np.ndim(blocks) == 0, "two numbers"
assert abs(alone/usual - 1) < .05, "alone: means of single quarters"
assert np.shape(position) == (B, n//L, L), "one row of 8 for each start"
assert (np.diff(position, axis=2) == 1).all(), "neighbours in a row"
assert abs(blocks/exact - 1) < .05, "blocks: one mean for each redraw"
print(f"single quarters {alone:.2f}, blocks of eight {blocks:.2f}")
worth = (usual/blocks)**2*n
print(f"the 202 quarters are worth {worth:.0f} independent ones")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
growth = 400*np.diff(np.log(d["realgdp"]))
n, B, L = len(growth), 4000, 8
rng = np.random.default_rng(3)

one = rng.integers(0, n, (B, n))
alone = growth[one].mean(axis=1).std()

start = rng.integers(0, n - L + 1, (B, n//L))
position = start[:, :, None] + np.arange(L)
blocks = growth[position].mean(axis=(1, 2)).std()
```

hint: `growth[one]` holds one redrawn history in each row. Average along the rows, then take the spread.
hint: `start[:, :, None] + np.arange(L)` adds 0 to 7 to every start.
hint: Average `growth[position]` over its last two axes at once: `.mean(axis=(1, 2))`.
success: Blocks carry the memory along. Fifty years of growth tell you about as much as twenty-five independent ones.

=== case | foundations-simulation-bootstrap-case | The largest number on a tank
skills: foundations.bootstrap
minutes: 8
level: advanced

Ten captured tanks carry the serial numbers 19, 42, 61, 88, 137, 160, 199, 214, 246 and 271. They were numbered from 1 in the order they were built. How many were built?

A colleague takes the largest number, 271, as the estimate and redraws the ten numbers 100,000 times. This is the pile.

| Largest number in a redraw | Share of redraws |
|---|---|
| 271 | 65 % |
| 246 | 24 % |
| 214 | 8 % |
| 199 or less | 3 % |

Out of it comes a 95 % percentile interval from 199 to 271.

step: What is wrong with the interval, before any theory?
- [x] It covers what cannot be true. :: Tank 271 exists, so at least 271 were built. Every number in the interval but its last is impossible.
- [ ] It is too wide for ten tanks. :: Ten numbers know little. The trouble is not the width.
- [ ] It should be centred on 271. :: Symmetry is no help either: numbers below 271 stay impossible.
explain: A redraw can never hold a number larger than the largest you have. For this estimate, all of the error lies on the side that the bootstrap cannot see.

step: Your colleague proposes to wait until 1,000 tanks are captured. Will the pile then be right?
- [ ] Yes, because the bootstrap is a method for large samples. :: It is one for averages and their smooth functions. The largest value is neither.
- [x] No: the pile keeps its spike at the largest number. :: That number still comes back in 63 % of redraws. The chance is 1 − (1 − 1/n)ⁿ: 65 % for ten tanks, and it settles at 1 − 1/e.
- [ ] Yes, with more than 100,000 redraws as well. :: More redraws show the wrong pile more sharply.
explain: The true law of the error is smooth. A pile with 63 % of its weight on one point never becomes smooth, however large n is.

step: What do you do instead?
- [x] Use the law of the largest number, which is known. :: With N tanks, the chance that no draw exceeds 271 is close to (271/N)¹⁰. It is at least 5 % for N from 271 to about 365.
- [ ] Report 271, and say that no interval exists for it. :: One exists, and it is easy.
- [ ] Take the studentised bootstrap, which is more accurate. :: It repairs the skewness of averages. Here nothing is an average.
explain: When you know how the data were drawn, use it. In [module 3](/lab/statistical-foundations-simulation-asymptotics/#foundations-estimators-guide) the same law gives the best estimate, 297.

```python check
import numpy as np
s = np.array([19, 42, 61, 88, 137, 160, 199, 214, 246, 271])
at_most = lambda v: (np.sum(s <= v)/10)**10
assert abs(1 - at_most(270) - .65) < .005 and abs(at_most(270) - at_most(245) - .24) < .005
assert abs(at_most(245) - at_most(213) - .08) < .005 and abs(at_most(200) - .03) < .003
assert at_most(198) < .025 < at_most(199)
assert abs(1 - (1 - 1/1000)**1000 - .63) < .003
assert abs(271/.05**.1 - 365) < 1.5
assert round(271*1.1 - 1) == 297
```

=== match | foundations-simulation-bootstrap-match | What do you draw again?
skills: foundations.bootstrap
minutes: 6
level: advanced

The rule is to redraw what was drawn. Match each set of data to the way of redrawing that respects it.

A thousand customers, picked at random from a list => single customers, with replacement
Pupils in 60 schools, the schools picked at random => whole schools, with all their pupils
Quarterly inflation since 1960 => blocks of neighbouring quarters
Blood pressure of 40 patients before and after a drug => patients, each with both of their numbers
A regression with fixed doses, whose errors grow with the dose => the residuals, each at its own dose with a random sign
The largest claim of a year => fewer draws than there are claims, or the law of extremes

=== quiz | foundations-simulation-bootstrap-checkpoint | How sure is the simulation?
skills: foundations.monte-carlo
minutes: 3
level: advanced
variant: foundations-simulation-bootstrap-checkpoint-v1

You test a new interval by simulation. In 500 simulated samples it holds the truth 468 times, which is 93.6 %. It should hold it in 95 %. What do you conclude?

- [ ] The interval is too short: it falls short of its promise. :: The shortfall of 1.4 points is about one and a half standard errors of the simulation.
- [ ] The interval is fine, since 93.6 % is close to 95 %. :: It may be fine, or it may cover 92 %. These 500 samples cannot tell.
- [ ] The seed was unlucky, so another should be tried until the figure is right. :: Choosing the seed by its result is the many looks of module 6 in another dress.
- [x] Nothing yet: the figure has a standard error of about 1 point. :: The root of 0.95 × 0.05/500 is 0.0097. Run 10,000 samples and the error falls to 0.2 points.
hint: A share from R independent runs has a standard error of its own.
explain: A simulation is a sample too. Its results come with a standard error, and a table without it invites the reader to believe the noise.

```python check
assert abs(468/500 - .936) < 1e-12
assert abs((.95*.05/500)**.5 - .0097) < .0001 and abs((.95*.05/10000)**.5 - .002) < .0003
```
