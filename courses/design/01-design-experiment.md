---
course: design
module: design-experiment
title: 1 · The experiment as the measure of all things
summary: What a coin proves by itself, how to make one toss say more, whom it covers, and what a zero is worth.
---

=== read | design-experiment-tea | Eight cups of tea
skills: design.randomisation-inference
minutes: 9
level: applied
figure: design/experiment

A lady says she can taste whether the milk or the tea went into the cup first. Eight cups are mixed, four one way and four the other, and chance decides the order. She must find the four that began with milk. She finds all four.

How impressed should you be? Suppose she only guesses. There are 70 ways to pick four cups out of eight, and one of them is right. So a guess is perfect once in 70 times, or 1.4 %.

Look at what this number did not need. There was no sample from a population and no bell curve. Nobody claimed that the cups were alike. They were not, and it does not matter, because their order came from a coin and the chances of a coin are known. R. A. Fisher explained the test of significance with this experiment in 1935 [@fisher1935].

| Cups she finds | Ways to do it | Chance of doing at least as well |
|---|---|---|
| 4 of 4 | 1 | 1.4 % |
| 3 of 4 | 16 | 24.3 % |
| 2 of 4 | 36 | 75.7 % |

One mistake, and the evidence is gone. With three cups of each kind even a perfect score proves little, since one guess in 20 gets it. **An experiment can be too small to succeed, and you can know that before you boil the water.**

## From cups to districts

Now let the cups be school districts, and the milk a programme. Every district $i$ has two outcomes, $y_i(1)$ with the programme and $y_i(0)$ without it, and you see [one of the two](/lab/difference-in-differences/#did-idea-01). What happens in a district depends on its own treatment and not on its neighbour's.

Suppose that the programme does nothing to anybody. Then you would have recorded the same outcomes after every other toss. So you can replay, on paper, all the tosses that might have been, and see where yours stands among them.

::: statement The randomisation test
An assignment $d$ of the treatment to $n$ units is drawn by a rule whose chances are known. The **sharp null** says that $y_i(1) = y_i(0)$ for every unit. Take any statistic $T(d, y)$ whose large values speak against it. Let $d^*$ be a fresh draw from the same rule and

$$ {#eq:p}
p = \P\big(T(d^*, y) \ge T(d, y)\big),
$$

where only $d^*$ is random. If the sharp null is true, then $p \le \alpha$ happens with probability at most $\alpha$, for every $\alpha$ and whatever the outcomes are.
:::

::: proof Why it needs no distribution but the coin's
Under the sharp null $y$ is a list of fixed numbers, the same after every toss. So $T(d, y)$ is one draw from the law of $T(d^*, y)$, and that law can be written down toss by toss.

Let $G(t) = \P(T(d^*, y) \ge t)$, so that $p = G(T(d, y))$. The number of possible tosses is finite. Let $t_\alpha$ be the smallest value of $T$ with $G(t_\alpha) \le \alpha$; if there is none, $p$ never falls to $\alpha$. As $t$ grows, $G$ can only fall. So $p \le \alpha$ exactly when $T(d, y) \ge t_\alpha$, and that has probability $G(t_\alpha) \le \alpha$.
:::

To ask about a gain of 5 points instead of none, take 5 off every treated outcome and test again. The gains that survive form an interval. If the gain is the same for everybody, the interval keeps its promise of 95 % whatever the outcomes look like.

::: pitfall Nothing for anybody, or nothing on average?
Invent a programme that moves experienced teachers from the rich districts of California to the poor ones. The share of pupils above the national median rises by 38 points in the poorest and falls by 31 in the richest. The average effect is exactly zero.

Give it to nine districts in ten and shuffle the difference in means. The test rejects in one such experiment in five, and not in one in twenty. It is right to do so, because the programme did something. But then it is no test of the *average*. Divide the difference by its standard error before you shuffle, and the share comes down to about 5 % [@wu2020].
:::

::: practice Shuffle as you tossed
- Copy the toss exactly. Coins that were tossed inside pairs are flipped inside pairs, and villages move as whole villages.
- You need not list every toss. Draw 9,999 at random and count your own among them: $p$ is one plus the number at least as large, over 10,000.
- Shuffle a $t$ statistic and not a raw difference. Then one test serves both questions.
- Choose the statistic before you see the outcomes.
:::

Does it matter in print? Young went back to 53 experimental papers in the journals of the American Economic Association. In the average paper, randomisation tests of single effects find 13 % to 22 % fewer significant results than the authors' own methods [@young2019].

```python check
import numpy as np
import statsmodels.api as sm
from math import comb
ways = [comb(4, k)*comb(4, 4 - k) for k in (4, 3, 2)]
assert ways == [1, 16, 36] and comb(8, 4) == 70 and comb(6, 3) == 20
told = [round(100*c/70, 1) for c in np.cumsum(ways)]
assert told == [1.4, 24.3, 75.7]
d = sm.datasets.star98.load_pandas()
low = d.exog["LOWINC"].to_numpy()
y = (100*d.endog["NABOVE"]/d.endog.sum(axis=1)).to_numpy()
keep = np.argsort(low)[:302]
y, x, n = y[keep], low[keep] - low[keep].mean(), 302
gain = -(x @ y)/(x @ x)*x
assert abs(gain.mean()) < 1e-10
assert (round(gain.max()), round(gain.min())) == (38, -31)
y1 = y + gain
rng = np.random.default_rng(7)
R, M, n0 = 1500, 999, 30
def tosses(k):
    a = np.zeros((k, n)); a[:, :n0] = 1
    return rng.permuted(a, axis=1)
def stats(s, q, T, Q):
    n1 = n - n0
    m0, m1 = s/n0, (T - s)/n1
    v0 = (q - n0*m0**2)/(n0 - 1)
    v1 = (Q - q - n1*m1**2)/(n1 - 1)
    gap = abs(m1 - m0)
    return gap, gap/np.sqrt(v1/n1 + v0/n0)
real, again = tosses(R), tosses(M)
Y = np.where(real > 0, y, y1)
T, Q = Y.sum(1), (Y**2).sum(1)
mine = stats((real*Y).sum(1), (real*Y**2).sum(1), T, Q)
other = stats(again @ Y.T, again @ (Y**2).T, T, Q)
size = [((1 + (o >= m).sum(0))/(M + 1) <= 0.05).mean()
        for o, m in zip(other, mine)]
assert 0.17 < size[0] < 0.23 and 0.03 < size[1] < 0.065, size
```

=== code | design-experiment-shuffle | What luck alone does to 302 districts
skills: design.randomisation-inference
minutes: 9
level: applied

The outcome is real: the share of ninth-graders above the national median in mathematics, in 302 Californian school districts in 1998. The programme is invented. First toss a coin over the districts, call half of them treated, and do nothing at all.

Before you run it, say by how many points the two halves will differ. Then the code adds a programme that is worth 5 points everywhere, and shuffles.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# The poorest of the 303 districts is left out, so that the rest
# can be split in two halves.
d = sm.datasets.star98.load_pandas()
poor = d.exog["LOWINC"].to_numpy()
share = (100*d.endog["NABOVE"]/d.endog.sum(axis=1)).to_numpy()
share = share[np.argsort(poor)[:302]]
half = 151

rng = np.random.default_rng(1)
def toss(times):
    # one row a toss: True for the 151 districts that are treated
    start = np.tile(np.arange(302) < half, (times, 1))
    return rng.permuted(start, axis=1)

def gap(treated, y):
    return (treated @ y - ~treated @ y)/half

luck = gap(toss(2000), share)
print("nothing was done to anybody:")
print(f"  a usual gap is {luck.std():.1f} points")
print(f"  one in twenty is larger than {np.quantile(abs(luck), .95):.1f}")

treated = toss(1)[0]
y = share + 5*treated
seen = gap(treated, y)
again = gap(toss(1999), y)
p = (1 + (abs(again) >= abs(seen)).sum())/2000
print("a programme worth 5 points:")
print(f"  this toss shows {seen:.1f}, p = {p:.3f}")

plt.figure(figsize=(6, 3.7))
plt.hist(again, bins=40, histtype="stepfilled", color="C0",
         alpha=0.6)
plt.axvline(seen, color="C1", lw=2)
plt.yticks([])
plt.xlabel("gap between the halves over 1,999 other tosses, points")
```

Two points of difference are what doing nothing looks like. Now change the seed a few times. A programme worth 5 points is a large one, and yet about one toss in three does not find it. The next lesson keeps the same districts and almost halves the noise.

```python check
from scipy.stats import norm
exact = np.sqrt(share.var(ddof=1)*4/302)
assert round(exact, 2) == 2.12 and abs(luck.std() - exact) < 0.1
missed = norm.cdf(1.96 - 5/exact)
assert 0.3 < missed < 0.37, missed
```

=== read | design-experiment-balance | The best control you own can hurt
skills: design.precision-and-power
minutes: 11
level: applied

Poverty explains 69 % of the differences in mathematics between the 302 districts, and you know it before the toss. It should be put to work. There are two moments for it.

**Before the toss.** Sort the districts by poverty, take neighbours two by two, and toss one coin inside each pair. **After it.** Toss for all of them at once, and put poverty into the regression.

| Design, with nothing done to anybody | Usual gap, points |
|---|---|
| One toss for all | 2.12 |
| Ten tosses, keep the one with the most equal poverty | 1.21 |
| One toss for all, poverty controlled for afterwards | 1.18 |
| One coin inside each pair of neighbours | 1.18 |

The variance falls by a factor of 3.2. To buy the same precision with a larger sample you would need 672 more districts. **One column you already had is worth two more Californias.**

So more control is always better? In 2008 David Freedman said no: regression can make an experiment *less* precise [@freedman2008]. Here is his worry at work. Take the programme that moves teachers from rich districts to poor ones, so that poverty no longer matters where it runs. Give it to 30 of the 302.

| Districts treated | Plain difference | Poverty as a control | A line for each arm |
|---|---|---|---|
| 30 | 1.99 | 3.07 | 1.97 |
| 151 | 1.47 | 1.18 | 1.18 |

With 30 treated, the best predictor in the file raises the noise by half.

::: statement What a control does to the noise
Of $n$ units a random $n_1 = pn$ are treated, and $n_0$ are not. The control $x$ is known before the toss and has mean zero over all units. Let $\beta_1$ and $\beta_0$ be the least-squares slopes of $y(1)$ and of $y(0)$ on $x$ over all units. For a fixed number $b$, let $\hat\tau(b)$ be the difference in means of $y - bx$. It is unbiased for the average effect, and

$$ {#eq:neyman}
\Var[\hat\tau(b)] = \frac{S_1^2(b)}{n_1} + \frac{S_0^2(b)}{n_0} - \frac{S_\tau^2}{n}.
$$

Here $S_1^2(b)$, $S_0^2(b)$ and $S_\tau^2$ are the variances over all units, with the divisor $n - 1$, of $y(1) - bx$, of $y(0) - bx$ and of $y(1) - y(0)$. The noise is smallest at

$$ {#eq:best}
b^* = (1-p)\,\beta_1 + p\,\beta_0 .
$$

In large samples the regression of $y$ on the treatment and $x$ uses $p\,\beta_1 + (1-p)\,\beta_0$ instead.
:::

Look at the last term of [eq:neyman]. It is the spread of the effect itself, and nobody can compute it, because no unit is ever seen both ways. So packages leave it out. The standard error they print is right if the effect is the same for everybody, and too large if not [@neyman1990]. For the plain difference with 151 treated it says 1.71 where the truth is 1.47.

Now compare the two weights. **The regression listens to the larger arm. The estimate needs the slope of the smaller one,** because the smaller arm has the shaky average. The two agree when the arms are equal, or when the slopes are.

::: proof Neyman's variance, and the best number
**Unbiased.** Every unit is treated with chance $p$. So each arm's mean of $y - bx$ is right on average, and the mean of $x$ over all units is zero.

**Variance.** Let $u_i = y_i(1) - bx_i$, $w_i = y_i(0) - bx_i$ and $a_i = u_i/n_1 + w_i/n_0$. Then

$$
\hat\tau(b) = \sum_i d_i\,a_i - \sum_i \frac{w_i}{n_0},
$$

and only $d$ is random. Write $S_a^2$ for the variance of $a$ over all units, as above, and $S_{uw}$ for a covariance. The first sum is $n_1$ times the mean of $n_1$ units drawn without replacement, whose variance is $(1 - n_1/n)\,S_a^2/n_1$. So $\Var[\hat\tau(b)] = \tfrac{n_1 n_0}{n}\,S_a^2$.

Now $S_a^2 = S_u^2/n_1^2 + S_w^2/n_0^2 + 2S_{uw}/(n_1 n_0)$, and $2S_{uw} = S_u^2 + S_w^2 - S_\tau^2$, because $u - w$ is the effect. Collect the terms: $S_u^2$ is multiplied by $\tfrac{n_0}{n\,n_1} + \tfrac1n = \tfrac1{n_1}$, $S_w^2$ by $\tfrac1{n_0}$, and $S_\tau^2$ by $-\tfrac1n$. That is [eq:neyman], which Neyman gave in 1923 for $b = 0$ [@neyman1990].

**Best number.** $S_1^2(b) = S_1^2(0) - 2b\,\beta_1 S_x^2 + b^2 S_x^2$, and the same with 0 for 1. Set the derivative of [eq:neyman] to zero: $b\,(1/n_1 + 1/n_0) = \beta_1/n_1 + \beta_0/n_0$. Multiply by $n_1 n_0/n$ and you have [eq:best].

**The regression.** Its slope on $x$ pools the arms, and each counts by its size: $p\,\beta_1 + (1-p)\,\beta_0$ in the limit.

**A line for each arm.** Compare the two lines at $x = 0$, the average unit. They stand $\bar y_1 - \hat\beta_1\bar x_1 - (\bar y_0 - \hat\beta_0\bar x_0)$ apart. The mean of $x$ is zero, so with $\Delta = \bar x_1 - \bar x_0$ it follows that $\bar x_1 = (1-p)\Delta$ and $\bar x_0 = -p\Delta$. The distance is $\bar y_1 - \bar y_0 - [(1-p)\hat\beta_1 + p\hat\beta_0]\,\Delta$: the best number, by itself.
:::

The last column of the table is the cure, and Lin gave it in 2013. Let each arm have its own line: regress $y$ on the treatment, on $x$, and on their product, with $x$ centred over *all* units. The coefficient of the treatment is then $\hat\tau(b^*)$ with estimated slopes. In large samples it is never noisier than the plain difference, and robust standard errors are valid for it [@lin2013].

::: pitfall Toss ten times, test as if once
Keeping the most balanced of ten tosses is a sound design if the rule was fixed in advance [@morgan2012]. But the test must know. An ordinary shuffle expects gaps of 2.12 points where this design gives 1.21. It rejects a true null in fewer than one experiment in a thousand, instead of one in twenty. You paid for precision and threw it away. Shuffle by your rule: draw ten, keep the best, and again.
:::

::: practice One toss, well spent
- Pair or stratify on what predicts the outcome, and keep the pairs in the analysis. With 302 districts the last two rows of the table are alike. In smaller samples, and for outcomes that persist, pairs and strata do best in simulations [@bruhn2009].
- Write down the controls before the outcomes arrive. Lin himself finds the best reasons for the plain difference in its transparency and in the danger of a search.
- Print the plain difference beside the adjusted one. The handbook chapter by Athey and Imbens is the one to keep at hand [@athey2017].
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
d = sm.datasets.star98.load_pandas()
low = d.exog["LOWINC"].to_numpy()
y0 = (100*d.endog["NABOVE"]/d.endog.sum(axis=1)).to_numpy()
keep = np.argsort(low)[:302]
y0, x, n = y0[keep], low[keep] - low[keep].mean(), 302
S = lambda a: a.var(ddof=1)
b0 = (x @ y0)/(x @ x)
assert round(1 - S(y0 - b0*x)/S(y0), 2) == 0.69
coin, after = np.sqrt(S(y0)*4/n), np.sqrt(S(y0 - b0*x)*4/n)
pair = y0.reshape(-1, 2)
pairs = np.sqrt(((pair[:, 0] - pair[:, 1])**2).sum())/151
assert (round(coin, 2), round(after, 2), round(pairs, 2)) == (2.12, 1.18, 1.18)
assert round((coin/after)**2, 1) == 3.2
assert round(n*((coin/after)**2 - 1)) == 672
y1 = y0 - b0*x
def noise(b, n1):
    m = n - n1
    return np.sqrt(S(y1 - b*x)/n1 + S(y0 - b*x)/m - S(y1 - y0)/n)
for n1, told in ((30, (1.99, 3.07, 1.97)), (151, (1.47, 1.18, 1.18))):
    p = n1/n
    got = noise(0, n1), noise((1 - p)*b0, n1), noise(p*b0, n1)
    assert tuple(round(g, 2) for g in got) == told, got
rng = np.random.default_rng(3)
kept = []
for _ in range(20):
    a = np.tile(np.arange(n) < 151, (10000, 1))
    a = rng.permuted(a, axis=1)
    far = abs(a @ x).reshape(-1, 10).argmin(1) + 10*np.arange(1000)
    kept.append(2*(a[far] @ (y0 - y0.mean()))/151)
ten = np.std(kept)
assert abs(ten - 1.21) < 0.03, ten
assert 2*norm.cdf(-1.96*coin/1.214) < 0.001
# what a package prints when half are treated, on average over tosses
assert round(np.sqrt(S(y1)/151 + S(y0)/151), 2) == 1.71
```

=== interactive | design-experiment-arms | How many should be treated?
skills: design.precision-and-power
minutes: 6
level: applied
param: share | Share of districts treated | 0.1 to 0.9 by 0.05 | 0.1
param: cancel | Part of the handicap the programme cancels | 0 to 1 by 0.1 | 1

The 302 districts again, and every number here is exact: no simulation, only the formula. The three lines are the noise of the plain difference, of the usual control, and of a line for each arm.

Move the share up from 0.1. Where does the usual control begin to help? Then lower the second slider and look for the point where it stops being dangerous at any share.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# whole districts: 30 of the 302 are a tenth
share, cancel = round(302*{{share}})/302, {{cancel}}
d = sm.datasets.star98.load_pandas()
poor = d.exog["LOWINC"].to_numpy()
y0 = (100*d.endog["NABOVE"]/d.endog.sum(axis=1)).to_numpy()
keep = np.argsort(poor)[:302]
x, y0 = poor[keep] - poor[keep].mean(), y0[keep]

# points lost for each point of poverty, without and with programme
b0 = (x @ y0)/(x @ x)
b1 = (1 - cancel)*b0
y1 = y0 + (b1 - b0)*x

def noise(p, b):
    v = lambda a: a.var(ddof=1)/len(a)
    return np.sqrt(v(y1 - b*x)/p + v(y0 - b*x)/(1 - p) - v(y1 - y0))

ways = {"plain difference": lambda p: 0,
        "usual control": lambda p: p*b1 + (1 - p)*b0,
        "a line for each arm": lambda p: (1 - p)*b1 + p*b0}
grid = np.linspace(0.08, 0.92, 85)
plt.figure(figsize=(6, 3.7))
for (name, b), look in zip(ways.items(), ("C0", "C2", "C1")):
    plt.plot(grid, [noise(p, b(p)) for p in grid], color=look,
             label=name)
    plt.plot(share, noise(share, b(share)), "o", color=look)
    print(f"{name:20} {noise(share, b(share)):.2f} points")
plt.ylim(0, 4.2)
plt.xlabel("share of districts treated")
plt.ylabel("usual miss of the estimate, points")
plt.legend()
```

When the programme cancels the whole handicap, the usual control helps from one third treated upwards. When it cancels less than half, the control is never worse than nothing. A line for each arm is never worse than either.

```python check
def three(c):
    slope = (1 - c)*b0
    y = y0 + (slope - b0)*x
    v = lambda a: a.var(ddof=1)/len(a)
    f = lambda p, k: v(y - k*x)/p + v(y0 - k*x)/(1 - p) - v(y - y0)
    return np.array([[f(p, 0), f(p, p*slope + (1 - p)*b0),
                      f(p, (1 - p)*slope + p*b0)] for p in grid]).T
plain, usual, own = three(1)
assert abs(grid[np.argmax(usual < plain)] - 1/3) < 0.015
for c in np.linspace(0, 1, 11):
    plain, usual, own = three(c)
    assert (own <= np.minimum(plain, usual) + 1e-12).all()
    assert c >= 0.5 or (usual <= plain).all(), c
```

=== codechallenge | design-experiment-flip | Twelve coins, 4,096 worlds
skills: design.randomisation-inference
minutes: 12
level: applied

Twelve pairs of villages, each pair alike in size and distance to the clinic. A coin gave a nurse to one village of each pair. The numbers are school days missed a child in a term. Test the sharp null with the mean gap, two-sided, by listing every way the twelve coins could have fallen.

```python starter
import numpy as np

nurse = np.array([3.1, 8.4, 5.0, 12.2, 6.6, 9.0,
                  4.1, 7.7, 10.4, 2.9, 6.0, 11.3])
other = np.array([4.0, 9.9, 4.7, 13.1, 8.2, 9.8,
                  5.5, 7.3, 11.9, 3.8, 7.2, 12.1])
gap = nurse - other

# one row a world, 4,096 rows of twelve signs, +1 or -1
signs = ...
# the mean gap in each world, if the nurse changed nothing
worlds = ...
# the share of worlds with a mean gap at least as far from zero
p = ...
```

```python tests
signs = np.asarray(signs)
assert signs.shape == (4096, 12), "one row a world, one column a pair"
assert set(np.unique(signs)) == {-1, 1}, "each coin gives +1 or -1"
assert len(np.unique(signs, axis=0)) == 4096, "no world twice"
assert np.allclose(worlds, signs @ gap/12), "flip each gap, then average"
right = np.mean(np.abs(signs @ gap/12) >= abs(gap.mean()) - 1e-9)
assert np.isclose(p, right), "count both tails, and your own world too"
print(f"The nurse villages miss {-gap.mean():.2f} days fewer.")
print(f"{round(right*4096)} worlds in 4,096 show as much: p = {p:.4f}.")
both = np.concatenate([nurse, other])
rng = np.random.default_rng(0)
mixed = rng.permuted(np.tile(both, (9999, 1)), axis=1)
wild = abs(mixed[:, :12].mean(1) - mixed[:, 12:].mean(1))
wrong = (1 + (wild >= abs(gap.mean())).sum())/10000
print(f"Shuffled as if there were no pairs: p = {wrong:.2f}.")
```

```python solution
import itertools
import numpy as np

nurse = np.array([3.1, 8.4, 5.0, 12.2, 6.6, 9.0,
                  4.1, 7.7, 10.4, 2.9, 6.0, 11.3])
other = np.array([4.0, 9.9, 4.7, 13.1, 8.2, 9.8,
                  5.5, 7.3, 11.9, 3.8, 7.2, 12.1])
gap = nurse - other

signs = np.array(list(itertools.product([1, -1], repeat=12)))
worlds = signs @ gap/12
p = np.mean(abs(worlds) >= abs(gap.mean()) - 1e-9)
```

hint: `itertools.product([1, -1], repeat=12)` lists every row of signs.
hint: A coin that falls the other way turns the sign of its gap: `signs @ gap/12`.
hint: Compare absolute values, less 1e-9, so that rounding cannot lose your own world.
success: The same 24 numbers are strong evidence or none, and only the way the coin was tossed decides which.

=== read | design-experiment-leavers | The children who stayed
skills: design.missing-outcomes
minutes: 8
level: applied

A coin gives free meals to half of a thousand schools. The meal raises the mark of every single child by 2 points. At the end of the year the schools with meals are 1 point *behind* the others. Nobody has miscounted.

Look at who sat the test. Without meals 60 children in 100 are still at school by then, the strong ones more often than the weak. With meals it is 85. The meal has kept 25 more children at their desks, most of them below the average, and they pull it down.

| | Still at school | Average mark in the test |
|---|---|---|
| With meals | 85 % | 54.2 |
| Without | 60 % | 55.2 |
| Difference | +25 in 100 | −1.0 |

The first column is an effect, and a fine one. Every child that was tossed is counted in it. The second compares 85 children with 60 others, and the coin never promised that these would be alike. **It vouches for all whom you tossed, and not for those who answered.**

A child that refuses the meal is no such trouble, because you still see its mark. Count it where the coin put it. If you want the effect of eating, [divide by the share who ate](/lab/instrumental-variables-2sls/#iv2sls-late-four). The trouble is a child whose mark you never see.

::: statement How far the missing can move the answer
In a large experiment a coin decides who is treated. Let $s_i(1)$ and $s_i(0)$ say whether person $i$ is seen at the end, with and without the treatment. The treatment drives nobody away: $s_i(1) \ge s_i(0)$. Let $r_1 \ge r_0 > 0$ be the shares that are seen in the two arms, and

$$ {#eq:cut}
q = 1 - \frac{r_0}{r_1} .
$$

Take the treated who are seen, leave out the best share $q$ of them, and subtract the average of the untreated who are seen. Do it again without the worst share $q$. The average effect on people who are seen either way lies between the two results. No shorter interval follows from the data.
:::

::: proof Who came because of the treatment?
An untreated person who is seen would be seen either way, because the treatment drives nobody away. So their average is the right one for life without it. The coin gives both arms the same share $r_0$ of such people. Among the treated who are seen they make up $r_0/r_1 = 1 - q$. The others came because of the treatment.

Nobody knows who is who. But of all parts of size $1 - q$, the one without the best has the lowest average, and the one without the worst has the highest. Subtract the untreated, and you have both ends.

Either end can be the truth. If the newcomers are exactly the best, the data look as they do now. So no shorter interval follows.
:::

For the meals $q$ is 29 %. Here is what follows when fewer children are missing. The truth is 2.0 in every row.

| Seen, in 100 | Reported | Interval |
|---|---|---|
| 60 and 85 | −1.0 | −5.3 to 3.2 |
| 75 and 85 | +0.8 | −1.2 to 2.7 |
| 80 and 85 | +1.4 | 0.2 to 2.4 |
| 85 and 85 | +2.0 | 2.0 to 2.0 |

There is no luck in this table. **A million schools would not shorten one of these intervals. Finding the missing children would.**

Lee gave the interval in 2009, for a training programme whose effect on wages can only be seen in people who work. It suggests that the programme did raise wages [@lee2009]. In Colombia a lottery gave poor children vouchers for private schools, and later more winners than losers sat the entrance test for college. Corrected for this, the winners did better by a fifth of a standard deviation [@angrist2006].

::: pitfall Equal shares, different children
"Nine in ten were seen in both arms, so we need not worry." Perhaps the meal kept the weak and bored the strong. Then the shares are equal, and the averages still compare different children. There is no agreed test of this. The one that most papers print is, in general, no test of it [@ghanem2023]. Compare at least what you knew before the toss, among those who were seen.
:::

::: practice Nobody gets lost in silence
- Print on the first page how many were tossed and how many were seen, in each arm.
- Treat being seen as an outcome. Its effect needs no assumption.
- Draw a sample of the silent ones by lot, and spend what it takes to find them. Hansen and Hurwitz worked out in 1946 how large it should be [@hansen1946].
- If the shares differ, print the interval beside the difference. If the treatment loses people, cut the other arm.
:::

```python check
import numpy as np
from scipy.stats import norm
# marks are 50 + 10 z; who stays depends on 0.8 z and on luck
z = np.linspace(-8, 8, 4001)
f = norm.pdf(z)*(z[1] - z[0])
stay = lambda r: norm.sf((norm.ppf(1 - r) - 0.8*z)/0.6)
def row(r0, r1):
    a, g = f*stay(r0)/r0, f*stay(r1)/r1
    base, full = (50 + 10*z) @ a, (52 + 10*z) @ g
    q, under = 1 - r0/r1, np.cumsum(g) - g
    ends = []
    for k in ((1 - q - under)/g, (under + g - q)/g):
        k = np.clip(k, 0, 1)
        ends.append((52 + 10*z) @ (g*k)/(g @ k) - base)
    return base, full, full - base, *ends
base, full = row(0.60, 0.85)[:2]
assert (round(base, 1), round(full, 1)) == (55.2, 54.2)
assert round(100*(1 - 0.60/0.85)) == 29
new = f*(stay(0.85) - stay(0.60))
assert abs(new.sum() - 0.25) < 1e-6 and new[z < 0].sum() > 0.7*0.25
told = {0.60: (-1.0, -5.3, 3.2), 0.75: (0.8, -1.2, 2.7),
        0.80: (1.4, 0.2, 2.4), 0.85: (2.0, 2.0, 2.0)}
for r0, t in told.items():
    got = tuple(round(v, 1) for v in row(r0, 0.85)[2:])
    assert got == t, (r0, got)
```

=== numeric | design-experiment-cut | How many do you leave out?
skills: design.missing-outcomes
minutes: 3
level: applied

A lottery offers insurance to farmers. Two years later 90 % of the winners answer the last interview, and 72 % of the others. The offer has driven nobody away. What per cent of the winners' answers do you leave out, once at the top and once at the bottom?

answer: 20
tol: 0.5
unit: %
hint: Of a hundred winners 90 answered. How many of these would have answered anyway?
explain: Of a hundred winners 90 answered, and 72 would have done so without the offer. The other 18 are a fifth of the 90. So leave out 20 % of the answers, and not 18 %.

```python check
answer = 100*(1 - 0.72/0.90)
```

=== read | design-experiment-power | What a zero can say
skills: design.precision-and-power
minutes: 10
level: applied

A coin sends a nurse to 20 villages and not to 20 others. In each of the 40 villages 50 families are asked: 2,000 families in all. The report says that the nurse had no significant effect. Is that news?

That depends on two numbers, and both were fixed before the first family opened its door. One is how many people were really asked. The other is how small an effect the study could see.

Why not toss for families? What the nurse tells one of them is heard next door, and a neighbour who has heard it is no comparison. So the village is tossed as a whole, and that has a price.

Families of one village share a well, a school and a harvest. Say that a tenth of all differences between families lies between villages. Then the second family of a village repeats a part of what the first one told you, and so does the fiftieth.

::: statement Villages, and the smallest effect you can see
Outcomes have variance $\sigma^2$, and two people of one village have correlation $\rho > 0$. People of different villages are unrelated. The coin is tossed for $G$ villages, half of them are treated, and $m$ people are asked in each. The difference in means has variance

$$ {#eq:villages}
\Var(\hat\tau) = \frac{4\sigma^2}{Gm}\,\big[1 + (m-1)\,\rho\big].
$$

So $m$ people of one village are worth $m/[1 + (m-1)\rho]$ independent ones, and never more than $1/\rho$.

A 5 % test finds an effect with a chance of 80 % when the effect is $2.80$ standard errors large. This is the **minimum detectable effect**.
:::

::: proof One village, then forty
The sum over the $m$ people of a village has variance $m\sigma^2 + m(m-1)\rho\sigma^2$: each person's own, and every ordered pair's. Divide by $m^2$ for the mean, $\tfrac{\sigma^2}{m}[1 + (m-1)\rho]$. Each arm averages $G/2$ independent villages, which divides this by $G/2$. The difference adds the two arms, which doubles it. That is [eq:villages].

The worth of a village is $m/[1 + (m-1)\rho] = 1/[\rho + (1-\rho)/m]$. It grows with $m$ towards $1/\rho$.

The $t$ ratio is close to normal with variance 1 around the effect in standard errors. It passes 1.96 with a chance of 80 % when its centre lies 0.84 above 1.96.
:::

| Families asked in each of 40 villages | Families in all | Worth, if independent | Smallest effect to see |
|---|---|---|---|
| 10 | 400 | 211 | 0.39 σ |
| 50 | 2,000 | 339 | 0.30 σ |
| 200 | 8,000 | 383 | 0.29 σ |
| everybody | | 400 | 0.28 σ |

**Ask everybody in forty villages and you have asked 400 people.** The next interview belongs in a new village. The same goes for pupils in schools and customers in shops.

::: pitfall Toss villages, count families
If the software is told that 2,000 families were tossed one by one, its standard error is 2.4 times too small. A 5 % test then finds an effect in 42 % of experiments in which there is none. The error belongs to the unit that was tossed. Cluster by it, and see [how few clusters are too few](/lab/ordinary-least-squares/#ols-robust-clusters). If people were tossed one by one, and the question is about these people, there is nothing to cluster [@abadie2023].
:::

## Two kinds of nothing

| | Estimate, in σ | 95 % interval | Could have seen |
|---|---|---|---|
| Study A | 0.02 | −0.01 to 0.05 | 0.04 |
| Study B | 0.02 | −0.19 to 0.23 | 0.30 |

Both print "not significant". Suppose a nurse is worth the money from 0.10 upwards. Study A has settled the matter: not this time. Study B leaves both open, a waste and a bargain. **Read the interval against the effect that would change a decision, not against zero.**

A well-measured zero can even be worth more than a star. With large samples hardly anybody believes that an effect is exactly nil. So a rejection was to be expected and moves few minds, while a failure to reject can be very informative [@abadie2020]. What a star is worth in a small study is the subject of [a lesson on power](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-gate).

::: practice Before the first interview
1. Write down the one outcome you will judge by, and the smallest effect that would change what you do. [Twenty outcomes usually bring a star by themselves](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many).
2. Get $\rho$ from an older survey. Compute the minimum detectable effect, and add villages, not people, until it is below that number. The toolkit by Duflo, Glennerster and Kremer walks through every formula [@duflo2007].
3. If you cannot reach it, find partners or do not run the study.
4. Afterwards write the interval, never "no effect": "The nurse changed school days by between −0.4 and 0.3 days. We could have seen 0.5." Then the reader can judge the zero.
:::

```python check
import numpy as np
from scipy.stats import norm
rho = 0.1
worth = lambda m: 40*m/(1 + (m - 1)*rho)
least = lambda w: 2.80*2/np.sqrt(w)
assert [round(worth(m)) for m in (10, 50, 200, 1e9)] == [211, 339, 383, 400]
told = [round(least(worth(m)), 2) for m in (10, 50, 200, 1e9)]
assert told == [0.39, 0.30, 0.29, 0.28], told
assert round(norm.ppf(0.975) + norm.ppf(0.8), 2) == 2.80
short = np.sqrt(1 + 49*rho)
assert round(short, 1) == 2.4
assert round(2*norm.cdf(-1.96/short), 2) == 0.42
for low, high, sees in ((-0.01, 0.05, 0.04), (-0.19, 0.23, 0.30)):
    assert round(2.80*(high - low)/2/1.96, 2) == sees
```

=== quiz | design-experiment-null | What did the shuffle reject?
skills: design.randomisation-inference
minutes: 3
level: applied

Sixty schools, ten of them drawn for a free breakfast. Shuffling the difference in mean test scores gives p = 0.01. Which sentence does the test support?

- [x] The breakfast changed the score of at least one school. :: The null said that no school would have scored differently. That is what was rejected.
- [ ] The breakfast raises scores on average. :: It may, but the null was not about the average. With unequal gains and unequal arms the two part company.
- [ ] The chance that the breakfast does nothing is 1 %. :: The shuffle takes for granted that it does nothing. It cannot also say how likely that is.
- [ ] Breakfast would raise scores in other schools as well. :: The coin speaks about these sixty schools. Others need an argument of their own.
hint: Say the null aloud, and use the word "every".
explain: The sharp null covers every unit. Rejecting it says that somebody was affected. For the average, shuffle a t statistic or give Neyman's interval.

=== numeric | design-experiment-cups | One mistake allowed
skills: design.randomisation-inference
minutes: 4
level: applied

The lady wants room for one mistake, so you mix twelve cups, six of each kind. She picks six cups and five of them began with milk. How likely, in per cent, is a result at least this good if she only guesses?

answer: 4.0
tol: 0.1
unit: %
hint: There are 924 ways to pick six cups out of twelve. Count those with five or six right.
explain: Six right can happen in one way. Five right can happen in 6 × 6 = 36 ways: one cup missed, one wrong cup taken. So 37 of 924, or 4.0 %. With eight cups the same single mistake left 24 %.

```python check
from math import comb
assert comb(12, 6) == 924 and comb(6, 5)*comb(6, 1) == 36
answer = 100*37/924
```

=== truefalse | design-experiment-unlucky | An unlucky toss
skills: design.precision-and-power
minutes: 2
level: applied

A fair toss over the 302 districts leaves the treated half poorer by 4 points. So this experiment is biased, and its results cannot be used.

answer: false
hint: Is bias a property of one toss, or of the rule that made it?
explain: Bias is the average miss over all tosses, and that is zero. Nine tosses in a hundred leave a gap of 4 points or more. But you know something about this one. It puts the treated half about 3 points of marks behind before anything is done. Control for poverty, as you wrote down that you would, and these 3 points are gone.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
d = sm.datasets.star98.load_pandas()
low = d.exog["LOWINC"].to_numpy()
y = (100*d.endog["NABOVE"]/d.endog.sum(axis=1)).to_numpy()
keep = np.argsort(low)[:302]
low, y = low[keep] - low[keep].mean(), y[keep]
usual = np.sqrt(low.var(ddof=1)*4/302)
assert round(100*2*norm.cdf(-4/usual)) == 9
assert round(4*(low @ y)/(low @ low)) == -3
```

=== multi | design-experiment-copy | What the shuffle must copy
skills: design.randomisation-inference
minutes: 4
level: applied

In each of six regions, half of the villages were drawn for a new road. You ask every family about its income and want a randomisation test. What must every shuffle respect? Choose all that apply.

- [x] A village changes sides as a whole. :: Villages were tossed, so families never move alone.
- [ ] The shuffled arms must have the same average income as the real ones. :: The draw did not look at income. A shuffle that does tests another experiment.
- [x] Villages change places only inside their region. :: The draw was made region by region.
- [ ] The toss that really happened must be left out. :: It is one of the possible tosses, and it belongs in the count.
- [x] In every region half of the villages stay treated. :: The rule fixed that number, so no possible toss breaks it.
hint: Ask of each line whether the real draw obeyed it.
explain: The test is only as good as its copy of the draw. Everything the draw fixed stays fixed, and nothing else does.

=== case | design-experiment-nurse | "The nurses had no effect"
skills: design.precision-and-power
minutes: 7
level: applied

A coin sent nurses to 12 of 24 villages, and 200 families were asked in each. The nurses pay for themselves if a child is ill at least one day less a term. A first reader writes "highly significant", a second one "no effect".

| Days ill a child in a term | |
|---|---|
| Villages with a nurse | 5.1 |
| Villages without | 5.6 |
| Difference | −0.5 |
| Standard error, families as units | 0.12 |
| Standard error, villages as units | 0.45 |

step: Which standard error belongs to this experiment?
- [ ] 0.12, because 4,800 families were asked. :: They were asked, but not tossed. Neighbours share wells and harvests, and 0.12 counts them as strangers.
- [ ] The smaller one in the text and the larger one in a footnote. :: Only one of them describes how far another toss would move the answer.
- [x] 0.45, because the coin was tossed for villages. :: There were 24 independent chances to go one way or the other.
explain: The first reader's t of 4.2 comes from counting families. With villages it is 1.1.

step: What do the data say about the nurses?
- [ ] They have no effect on how often children are ill. :: The interval holds zero, but it also holds a fall of 1.4 days.
- [x] Anything from 1.4 days less to 0.4 days more. :: The interval is −0.5 ± 2.07 × 0.45. It holds zero, and it holds the one day that would pay.
- [ ] They cut illness by half a day in a term. :: That is the best single guess, and it could be off by nearly a day in both directions.
explain: The study does not contradict the nurses and does not support them. It is Study B of the lesson.

step: The ministry offers money for 2,400 more interviews. How do you spend it?
- [x] On 12 new villages with 200 families each. :: Toss a new coin for them. Only new tosses shrink the part of the noise that villages share.
- [ ] On 100 more families in each of the 24 villages. :: With 200 families asked, each village has told nearly all it can.
- [ ] On a second visit to the same families. :: That measures the same villages more exactly. It adds no toss.
explain: The study could see effects of 2.80 × 0.45 = 1.3 days and larger. With 36 villages it would see 1.0. Families cannot do that, villages can.

```python check
import numpy as np
from scipy.stats import t
half = t.ppf(0.975, 22)*0.45
assert round(t.ppf(0.975, 22), 2) == 2.07
assert (round(-0.5 - half, 1), round(-0.5 + half, 1)) == (-1.4, 0.4)
assert round(0.5/0.12, 1) == 4.2 and round(0.5/0.45, 1) == 1.1
assert round(2.80*0.45, 1) == 1.3
assert round(2.80*0.45*np.sqrt(24/36), 1) == 1.0
```
