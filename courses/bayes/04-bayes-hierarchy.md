---
course: bayes
module: bayes-hierarchy
title: 4 · Borrowing strength
summary: Small places top every table, at both ends. Three hundred counties show how much to believe each of them, and a hundred hospitals show what no ranking can do.
---

=== read | bayes-hierarchy-table | Small places at both ends
skills: bayes.partial-pooling
minutes: 13
level: applied
figure: bayes/table

In the late 1990s the Gates Foundation began to pay for smaller schools in the United States, and others joined. One argument was a true observation: among the best schools there are more small ones than there should be.

Wainer and Zwerling answered with two maps of kidney cancer [@wainer2006]. The counties with the lowest rates are rural, and they lie in the Midwest, the South and the West. So do the counties with the highest rates.

The same pattern sits in a small file that comes with statsmodels: women who died of breast cancer in 301 counties, over twenty years [@owen2014].

| | Women | Deaths | Per 10,000 |
|---|---|---|---|
| The lowest rate | 559 | 0 | 0 |
| The highest rate | 1,838 | 16 | 87 |
| All counties together | 3.4 million | 11,997 | 35 |

The file is short on words. The census of 1960 says whom it counts: the white women and girls of Georgia and the Carolinas, without the four largest counties.

Take the ten counties at each end of the list. Their median size is 2,600 women, against 6,400 for all counties. Small places cannot be the healthiest and the sickest at once. They are measured less well. The chance error of a rate falls with the root of the number of people, so chance blows small places to both ends. **The ends of a league table belong to the small.**

School inspectors know the trouble. The median elementary school in the United States has 69 children in a grade. Rewards and sanctions for the two extremes go mainly to small schools [@kane2002].

## What do you write down for the county with no death?

Zero? Nobody believes that 559 women are safe from cancer. Then 35, as for everybody? Its own count would have been for nothing.

In [module 1](/lab/bayesian-econometrics/#bayes-belief-idea) an officer settled such a question with 400 imagined loans. That took an opinion. Here nobody needs one. **The other 300 counties are the prior.**

::: statement Each place is pulled towards the crowd
County $j$ has $n_j$ women and a true rate $\theta_j$. Its count $y_j$ is Poisson with mean $n_j\theta_j$, and given the rates the counts are independent. Over the counties the true rates scatter like a gamma curve: one hump over the positive numbers. Its mean $\mu_0$ and its variance $\sigma_0^2$ are the same for small places and large ones. Then the posterior mean is

$$ {#eq:pull}
\E(\theta_j \mid y_j) = \frac{y_j + n_0\,\mu_0}{n_j + n_0}, \qquad n_0 = \frac{\mu_0}{\sigma_0^2}.
$$

Its own rate has the weight $n_j/(n_j + n_0)$. And the crowd itself tells you $\mu_0$ and $\sigma_0^2$, because over the counties

$$ {#eq:scatter}
\Var\!\Big(\frac{y_j}{n_j}\Big) = \frac{\mu_0}{n_j} + \sigma_0^2 .
$$
:::

So every county receives $n_0$ imagined women, and the average share of them dies. How many? The rates scatter by more than chance makes, and what is left over is $\sigma_0^2$, the variance of the truth. If places differ a lot, the crowd says little about each of them, and $n_0$ is small.

For the 301 counties the best fit is an average of 35.7 and a true spread of 7.5 per 10,000. That is worth 6,350 imagined women.

::: proof One product and one sum
A gamma curve with mean $\mu_0$ and variance $\mu_0/n_0$ has a density in proportion to $\theta^{\,n_0\mu_0 - 1}e^{-n_0\theta}$. The likelihood is in proportion to $\theta^{\,y}e^{-n\theta}$. Their product is $\theta^{\,n_0\mu_0 + y - 1}e^{-(n_0 + n)\theta}$, again a gamma curve. Its mean is the first exponent plus one, over the second.

For the variance, fix the true rate first. The rate $y/n$ then has variance $\theta/n$, which is $\mu_0/n$ on average. The true rates add their own $\sigma_0^2$.
:::

::: example Five of the 301
| Women | Deaths | Its own rate | Weight of its own rate | After the pull |
|---|---|---|---|---|
| 559 | 0 | 0 | 8 % | 33 |
| 1,838 | 16 | 87 | 22 % | 47 |
| 9,605 | 60 | 62 | 60 % | 52 |
| 28,270 | 40 | 14 | 82 % | 18 |
| 60,161 | 302 | 50 | 90 % | 49 |

The county with no death is now an ordinary one, and the county that led is sixth. The lowest rate of all belongs to a place with 28,270 women that stood ninth from the bottom. It had 40 deaths where 101 were to be expected.
:::

## Does it pay?

Is 33 a better answer than 0? Nobody knows the true rate of that county. But half of the file can be hidden. Toss a coin for each of the 11,997 deaths. Heads, you see it. Tails, it goes into an envelope. If a count is Poisson, its two halves have the true rate in common and nothing else. So make your rates from the half you see, and let the envelopes judge.

| Rates made from the visible half | Squared error |
|---|---|
| Each county by itself | 188 |
| All counties the same | 51 |
| Each pulled by 6,350 imagined women | 32 |

The numbers are averages over every way in which the coins can fall. The envelopes err by chance as well. How much is known, and it is taken off in all three rows. Learn the pull from the visible half alone, and the last row stays as it is.

**To treat all counties as one is much better than to treat each by itself, and both are worse than the middle.** With the whole file in hand chance errs half as much. By the fitted model the three errors are then 90, 56 and 28. The order stays.

::: pitfall Who is the crowd?
In this file, the smallest fifth of the counties has 40 deaths per 10,000 and the largest fifth has 35. One average for all pulls the small ones a little too low. Pull them towards a line in size, and the county with no death goes to 36.

The usual method takes the truth to be unrelated to how well it is measured. Data often reject that. Chen shows how to do without it [@chen2026].
:::

::: practice Before you publish a table of places
- Plot each rate against the size of the place. The scatter should look like a funnel, and the ends of your table will sit in its mouth.
- Print three columns: the raw figure, its weight, and the pulled figure.
- Choose the crowd before you see who wins. If you know a trait that matters, pull towards a line in that trait.
- With few places, the spread itself is uncertain. Give it a prior and walk over everything at once, as in [module 3](/lab/bayesian-econometrics/#bayes-sampling-neck).
:::

The pull has a name: **partial pooling**. When the crowd supplies the prior, as here, the method is called **empirical Bayes**. In panel data the same pull is known as [random effects](/lab/panel-fixed-random-effects/#panel-random-effects-01).

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize
from scipy.special import gammaln
d = sm.datasets.cancer.load_pandas().data
y, n = d["cancer"].to_numpy(int), d["population"].to_numpy()/1e4
assert (len(y), y.sum(), round(n.sum()/100, 1)) == (301, 11997, 3.4)
# the line on Owen's slides: 3.58 deaths per 1,000 women, less 0.53
assert np.allclose(np.polyfit(10*n, y, 1), [3.58, -0.53], atol=0.006)
rate = y/n
order = np.argsort(rate)
assert (y[order[0]], round(1e4*n[order[0]])) == (0, 559)
assert (y[order[-1]], round(1e4*n[order[-1]])) == (16, 1838)
assert round(y.sum()/n.sum()) == 35 and round(rate.max()) == 87
ends = np.r_[order[:10], order[-10:]]
assert abs(1e4*np.median(n[ends]) - 2600) < 50
assert abs(1e4*np.median(n) - 6400) < 50
def misfit(p, x=0):
    a, m = np.exp(p[0]), np.exp(p[1] + (p[2]*x if len(p) > 2 else 0))
    b = a/m
    return -(gammaln(a + y) - gammaln(a) + a*np.log(b/(b + n))
             + y*np.log(n/(b + n))).sum()
fit = lambda *a: minimize(*a, method="Nelder-Mead",
                          options=dict(xatol=1e-7, fatol=1e-7)).x
a, m = np.exp(fit(misfit, [3, 3.5]))
n0, spread = a/m, m/np.sqrt(a)
assert round(m, 1) == 35.7 and round(spread, 1) == 7.5
assert abs(1e4*n0 - 6350) < 10
pull = (y + n0*m)/(n + n0)
for size, died, w, after in ((559, 0, 8, 33), (1838, 16, 22, 47),
        (9605, 60, 60, 52), (28270, 40, 82, 18), (60161, 302, 90, 49)):
    j = np.flatnonzero(((1e4*n).round() == size) & (y == died))[0]
    assert round(pull[j]) == after
    assert round(100*n[j]/(n[j] + n0)) == w
low = np.argmin(pull)
assert round(1e4*n[low]) == 28270 and list(order).index(low) == 8
assert y[low] == 40 and round(n[low]*m) == 101
assert (pull > pull[order[-1]]).sum() == 5
# over every way in which the coins can fall: a sum of independent counts
h, Y = n/2, y.sum()
def error(own, all_):
    a, b = own + all_/h.sum() + 1/h, all_/h.sum()
    miss = (a*y + b*(Y - y))/2 - y/h
    return (miss**2 + (a*a*y + b*b*(Y - y))/4 - y/2/h**2).mean()
k = 0.635
got = error(1/h, 0*h), error(0*h, 1 + 0*h), error(1/(h + k), k/(h + k))
assert np.round(got).tolist() == [188, 51, 32], got
rng = np.random.default_rng(1)
seen = rng.binomial(y[:, None], 0.5, size=(301, 20))
hidden, all_ = y[:, None] - seen, seen.sum(0)/h.sum()
# the pull learned from the visible half alone, in twenty of the splits
def learned(k):
    s, u, far = seen[:, k], n/2, hidden[:, k]/n*2
    def f(p):
        a, b = np.exp(p[0]), np.exp(p[0] - p[1])
        return -(gammaln(a + s) - gammaln(a) + a*np.log(b/(b + u))
                 - s*np.log(b + u)).sum()
    a, m = np.exp(fit(f, [3, 3.5]))
    known = (s + 0.635*all_[k])/(u + 0.635)
    return (((s + a)/(u + a/m) - far)**2 - (known - far)**2).mean()
assert abs(np.mean([learned(k) for k in range(20)])) < 1.5
full = [np.mean(m/n), spread**2, np.mean(m/(n + n0))]
assert np.allclose(full, [90, 56, 28], atol=0.6)
fifth = np.digitize(n, np.quantile(n, [0.2, 0.8]))
part = [y[fifth == k].sum()/n[fifth == k].sum() for k in (0, 2)]
assert np.round(part).tolist() == [40, 35]
x = np.log(n/np.median(n))
p = fit(misfit, [3, 3.5, 0], x)
j = order[0]
own = np.exp(p[1] + p[2]*x[j])
assert round(np.exp(p[0])/(np.exp(p[0])/own + n[j])) == 36
```

=== interactive | bayes-hierarchy-dial | From every county for itself to all as one
skills: bayes.partial-pooling
minutes: 6
level: applied
param: pull | Pull on a county of median size, in per cent | 0 to 100 by 2 | 10

Each county is a dot, placed by its size and its rate. Half of the deaths are hidden from the dots. Your finger pulls every county towards the average, and small ones follow first.

The second picture is the error against the hidden half. Find its lowest point. Then decide which of the two ends you would rather have.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

pull = {{pull}}/100

# deaths from breast cancer and women (in 10,000), 301 counties
d = sm.datasets.cancer.load_pandas().data
y, n = d["cancer"].to_numpy(int), d["population"].to_numpy()/1e4

# forty times, a coin hides half of the deaths
rng = np.random.default_rng(764)
seen = rng.binomial(y[:, None], 0.5, size=(301, 40))
hidden, half = y[:, None] - seen, n[:, None]/2
average = seen.sum(0)/half.sum()

def pulled(p):
    # imagined women that move the median county by the share p
    own = (1 - p)*half/((1 - p)*half + p*np.median(half))
    return own*seen/half + (1 - own)*average

def error(p):
    return ((pulled(p) - hidden/half)**2 - hidden/half**2).mean()

grid = np.linspace(0, 1, 41)
line = [error(p) for p in grid]

fig, (left, right) = plt.subplots(
    1, 2, figsize=(6.6, 3.7), gridspec_kw={"width_ratios": [3, 2]})
raw = seen[:, 0]/half[:, 0]
left.semilogx(1e4*n, raw, ".", color="C3", alpha=0.35, ms=5)
left.semilogx(1e4*n, pulled(pull)[:, 0], ".", color="C1", ms=5)
left.axhline(average[0], color="C0", lw=0.8, ls=":")
left.set_xticks([1000, 10000], ["1,000", "10,000"])
left.set(xlabel="women", ylabel="deaths per 10,000", ylim=(-4, 110))
right.plot(100*grid, line, color="C3")
right.plot(100*pull, error(pull), "o", color="C1", ms=9)
right.set(xlabel="pull, per cent", ylim=(0, 210))
right.set_title("error against the hidden half", fontsize=10)
plt.tight_layout()

k = pull/(1 - pull)*np.median(half) if pull < 1 else np.inf
for size in (900, 60000):
    own = 0 if np.isinf(k) else size/2e4/(size/2e4 + k)
    print(f"{size:,} women: pulled by {1 - own:.0%}")
print(f"error {error(pull):.0f}")
print(f"with no pull {line[0]:.0f}, with all as one {line[-1]:.0f}")
```

The bottom is wide and lies near two thirds. The left end is by far the worst place on the line, and it is where a table of raw rates stands.

```python check
best = grid[np.argmin(line)]
assert 0.55 <= best <= 0.8, best
assert [round(e) for e in (line[0], line[-1], min(line))] == [188, 51, 32]
flat = [p for p, e in zip(grid, line) if e < 1.15*min(line)]
assert flat[-1] - flat[0] > 0.25, flat
```

=== code | bayes-hierarchy-funnel | How much of the scatter is chance?
skills: bayes.partial-pooling
minutes: 11
level: advanced

If all 301 counties had the same true rate, about 15 of them would lie outside a 95 % band. Guess how many do, and whether they are small counties or large ones. Then run it.

The band is a funnel, wide for small places. Spiegelhalter recommends this picture in place of league tables [@spiegelhalter2005]. The second half of the code finds the true spread that makes all 301 counts most likely.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.optimize import minimize
from scipy.special import gammaln

# deaths from breast cancer and women (in 10,000), 301 counties
d = sm.datasets.cancer.load_pandas().data
y, n = d["cancer"].to_numpy(), d["population"].to_numpy()/1e4
rate, average = y/n, y.sum()/n.sum()

# if the counties were all alike, 95 % would lie in this band
odd = abs(rate - average) > 1.96*np.sqrt(average/n)
large = n > np.quantile(n, 2/3)
print(f"outside the band: {odd.sum()} (chance makes {0.05*len(n):.0f})")
print(f"of these in the largest third: {(odd & large).sum()}")

# average and spread of the true rates that fit all counts best
def misfit(logs):
    mean, spread = np.exp(logs)
    n0 = mean/spread**2
    a = n0*mean
    return -(gammaln(a + y) - gammaln(a) + a*np.log(n0/(n0 + n))
             + y*np.log(n/(n0 + n))).sum()

start = np.log([average, 10])
mean, spread = np.exp(minimize(misfit, start, method="Nelder-Mead").x)
n0 = mean/spread**2
print(f"average {mean:.1f}, true spread {spread:.1f} per 10,000")
print(f"the crowd is worth {1e4*n0:,.0f} women")

pulled = (y + n0*mean)/(n + n0)
print("women in the lowest and highest county")
for name, r in (("raw", rate), ("pulled", pulled)):
    ends = np.argsort(r)[[0, -1]]
    print(f"  {name:7s}", " and ".join(f"{1e4*n[j]:,.0f}" for j in ends))

size = np.geomspace(n.min(), n.max(), 200)
wide = 1.96*np.sqrt(average/size)
plt.figure(figsize=(6, 3.7))
plt.fill_between(1e4*size, average - wide, average + wide, color="C3",
                 alpha=0.25, lw=0)
plt.semilogx(1e4*n[~odd], rate[~odd], ".", color="C0", ms=5)
plt.semilogx(1e4*n[odd], rate[odd], ".", color="C2", ms=7)
plt.axhline(average, color="C3", lw=0.8)
plt.ylim(-4, 105)
plt.xticks([1000, 10000], ["1,000", "10,000"])
plt.xlabel("women")
plt.ylabel("deaths per 10,000")
```

Fifty-seven lie outside, so the counties do differ. And here is the turn. The two ends of the *table* are small places. Yet more than half of the counties that you can *call* unusual are in the largest third. The very ends of the table hold counties about which you know little.

A rate that is far from the average is one thing. Evidence that a place is unusual is another, and it needs people.

```python check
assert odd.sum() == 57 and (odd & large).sum() == 31
assert round(mean, 1) == 35.7 and round(spread, 1) == 7.5
assert abs(1e4*n0 - 6350) < 25
ends = np.argsort(pulled)[[0, -1]]
assert (1e4*n[ends]).round().tolist() == [28270, 9605]
```

=== read | bayes-hierarchy-stein | Three guesses are better made together
skills: bayes.partial-pooling
minutes: 13
level: advanced

You have three measurements: a month's rain in Bergen, a rent in Lima and the weight of a newborn whale. Each has a standard error of 1 in units of its own. What can the whale tell you about the rain? Nothing. So you believe each measurement as it stands. What else?

In 1961 James and Stein showed that something else is better [@james1961]. Pull all three towards zero by a share that you compute from all three. The sum of the three squared errors is then smaller on average, *whatever the three truths are*.

That is stranger than the counties. They were a crowd. Here nobody claims a crowd, a prior or a belief.

::: statement The rule of James and Stein
Let $y_j$ be normal with mean $\theta_j$ and variance 1, independent, for $j = 1, \dots, k$, with $k \ge 3$. Let

$$ {#eq:js}
\hat\theta = \Big(1 - \frac{k-2}{\norm{y}^2}\Big)\,y .
$$

Then for every $\theta$

$$ {#eq:risk}
\begin{aligned}
\E\,\norm{\hat\theta - \theta}^2 &= k - (k-2)^2\,\E\,\frac{1}{\norm{y}^2} \\
&< k = \E\,\norm{y - \theta}^2 .
\end{aligned}
$$
:::

::: proof One integration by parts
For a normal $y_j$ with variance 1, the density $f$ obeys $f' = -(y_j - \theta_j)f$. Integrate by parts, and for a smooth function $g$ whose means exist

$$
\E\big[(y_j - \theta_j)\,g(y)\big] = \E\Big[\frac{\partial g}{\partial y_j}\Big].
$$

Take $g = y_j/\norm{y}^2$. Its derivative is $1/\norm{y}^2 - 2y_j^2/\norm{y}^4$. Sum over $j$ and get $(k-2)/\norm{y}^2$. This is where $k \ge 3$ is needed, because $g$ explodes at $y = 0$. Only from three dimensions on is a neighbourhood of zero so unlikely that $1/\norm{y}^2$ has a finite mean.

Now multiply out. The squared error of $\hat\theta$ is $\norm{y - \theta}^2$, minus $2(k-2)$ times the sum of $(y_j - \theta_j)y_j/\norm{y}^2$, plus $(k-2)^2/\norm{y}^2$. Take means. The first is $k$. The middle one is $-2(k-2)^2\,\E\,1/\norm{y}^2$. Together with the last, that is the claim.
:::

Stein turned this one line of calculus into a tool that prices any smooth rule [@stein1981].

Where does the gain come from, if not from the whale? From the *length*. Noise makes a list of numbers longer: $\E\,\norm{y}^2 = \norm{\theta}^2 + k$. Measurements scatter more than truths do. That holds for any list, and from three numbers on it is worth correcting.

## The counties' rule in disguise

Suppose there is a crowd after all, and the truths are $\N(0, \sigma_0^2)$. The right pull is then $1/(1 + \sigma_0^2)$. A measurement has variance $1 + \sigma_0^2$, so the squared length knows $\sigma_0$. The mean of $(k-2)/\norm{y}^2$ is exactly $1/(1 + \sigma_0^2)$. **The rule of James and Stein is empirical Bayes with the crowd's spread read off the data.**

Whether there is a crowd decides how much is gained. With ten numbers, all of them truly zero, the summed error falls from 10 to 2. With each of the ten truths at 3 it falls to 9.3. Zero is nothing special. Any point will do, if you choose it before you look. Efron and Morris tried rules of this kind on batting averages and on rates of a disease. The squared error fell to less than half [@efron1975].

## Who pays?

Nine of ten truths are zero, and one is 4.

| Mean squared error | Each by itself | Pulled together |
|---|---|---|
| Each of the nine | 1 | 0.48 |
| The odd one out | 1 | 2.9 |
| Sum of all ten | 10 | 7.2 |

The sum falls, and the odd one pays for it. The theorem speaks about the sum and about nothing else. A ministry that spreads a budget over ten schools should care about the sum. The one excellent school in a poor district has another view.

::: pitfall A shorter interval, and a promise that needs a bell
The pulled estimate has a smaller variance, so its interval is shorter. It keeps its 95 % if the crowd is a bell. Let nine places in ten be exactly alike, and let one in ten lie 1.6 standard errors away. The 95 % intervals then hold 90 % of all places, and 3 % of the places that differ.

Armstrong, Kolesár and Plagborg-Møller widen the interval to allow for the pull. Theirs keeps the promise on average, whatever the shape of the crowd, and is hardly longer when the crowd is a bell [@armstrong2022].
:::

::: practice Ask whose error counts
- Many places and one budget: pull, and report the sum.
- One place with a claim to be special: give the raw figure and its standard error beside the pulled one.
- Know a trait that makes the odd one odd? Pull towards a line in that trait, and it is no longer odd.
- If $\norm{y}^2$ is below $k - 2$, the factor turns negative. Set it to zero, and the error falls further.
:::

```python check
import numpy as np
rng = np.random.default_rng(3)
def errors(theta, R=200000):
    y = theta + rng.normal(size=(R, len(theta)))
    s = (y*y).sum(1)
    k = len(theta)
    js = (1 - (k - 2)/s)[:, None]*y
    risk = ((js - theta)**2).mean(0)
    theory = k - (k - 2)**2*np.mean(1/s)
    assert abs(risk.sum() - theory) < 0.05*k**0.5
    return risk
assert errors(np.zeros(3)).sum() < 2.3
assert abs(errors(np.zeros(10)).sum() - 2) < 0.05
assert abs(errors(np.full(10, 3.0)).sum() - 9.3) < 0.1
for truth in (np.zeros(10), np.r_[2.0, np.zeros(9)], np.ones(5)):
    y = truth + rng.normal(size=(200000, len(truth)))
    c = 1 - (len(truth) - 2)/(y*y).sum(1)
    plain, cut = [((f[:, None]*y - truth)**2).sum(1).mean()
                  for f in (c, np.maximum(c, 0))]
    assert cut < plain - 0.05, (cut, plain)
odd = errors(np.r_[4.0, np.zeros(9)])
assert round(odd[0], 1) == 2.9 and abs(odd[1:].mean() - 0.476) < 0.004
assert abs(odd.sum() - 7.2) < 0.06
s0 = 1.5
y = np.sqrt(1 + s0**2)*rng.normal(size=(200000, 10))
assert abs((8/(y*y).sum(1)).mean() - 1/(1 + s0**2)) < 0.003
N = 400000
odd = rng.random(N) < 0.1
th = np.where(odd, 0.5/np.sqrt(0.1), 0)*rng.choice([-1, 1], N)
assert round(abs(th).max(), 1) == 1.6
w = 0.25/1.25
hold = abs(th - w*(th + rng.normal(size=N))) < 1.96*np.sqrt(w)
assert abs(hold.mean() - 0.90) < 0.01 and abs(hold[odd].mean() - 0.03) < 0.01
```

=== codechallenge | bayes-hierarchy-teachers | Eighty teachers, one crowd
skills: bayes.partial-pooling
minutes: 12
level: advanced

Eighty teachers have taught between 12 and 129 pupils each. An estimate says by how much each of them moves marks, and it comes with a standard error. Some classes are small, so some estimates are wild.

Write `pool(est, se)`. It finds the spread of the crowd, the centre of the crowd, and the pulled estimates. The true effects are known here, so the tests can tell you what you gained.

```python starter
import numpy as np

# True effects have a spread of 0.15, in standard deviations of marks.
rng = np.random.default_rng(3)
pupils = rng.integers(12, 130, 80)
true = 0.15*rng.normal(size=80)
se = 0.9/np.sqrt(pupils)
est = true + se*rng.normal(size=80)

def pool(est, se):
    # 1. scatter of the estimates, less what chance makes; never below 0
    var0 = ...
    # 2. centre of the crowd: exact estimates count for more
    weight = 1/(var0 + se**2)
    centre = ...
    # 3. each keeps this share of its own distance from the centre
    share = ...
    return ...

pulled = pool(est, se)
```

```python tests
def right(e, s, v, home=1):
    w = 1/(v + s**2)
    c = (w*e).sum()/w.sum()*home
    return c + v*w*(e - c)
r = np.random.default_rng(7)
s = r.uniform(0.5, 3, 40)
e = 2 + 2*r.normal(size=40) + s*r.normal(size=40)
got = np.asarray(pool(e, s), float)
assert got.shape == e.shape, "return one number for each estimate"
assert not np.allclose(got, e), "nobody was pulled"
flat = np.ptp(got) < 1e-9
assert not flat, "everybody got the same number: keep a share of each"
scatter, chance = e.var(ddof=1), np.mean(s**2)
assert not np.allclose(got, right(e, s, scatter)), \
    "take off the part of the scatter that chance makes"
assert not np.allclose(got, right(e, s, scatter - chance, 0)), \
    "pull towards the centre of the crowd, not towards zero"
v = scatter - chance
plain = e.mean() + v/(v + s**2)*(e - e.mean())
assert not np.allclose(got, plain), "weigh the estimates in the centre"
assert any(np.allclose(got, right(e, s, e.var(ddof=k) - chance))
           for k in (0, 1)), \
    "the share is var0/(var0 + se**2), one for each teacher"
calm = np.asarray(pool(np.array([1, 1.1, 0.9, 1]), np.ones(4)), float)
assert np.allclose(calm, 1), "scatter below chance: all get the centre"
print("squared error, in units of 1/10,000")
for name, x in (("raw", est), ("pulled", pulled),
                ("all the same", np.full(80, est.mean()))):
    print(f"  {name:13s}{1e4*np.mean((x - true)**2):4.0f}")
```

```python solution
import numpy as np

rng = np.random.default_rng(3)
pupils = rng.integers(12, 130, 80)
true = 0.15*rng.normal(size=80)
se = 0.9/np.sqrt(pupils)
est = true + se*rng.normal(size=80)

def pool(est, se):
    var0 = max(est.var(ddof=1) - np.mean(se**2), 0)
    weight = 1/(var0 + se**2)
    centre = (weight*est).sum()/weight.sum()
    share = var0/(var0 + se**2)
    return centre + share*(est - centre)

pulled = pool(est, se)
```

hint: `est.var(ddof=1)` is the scatter you see, `np.mean(se**2)` the part that chance makes. Wrap the difference in `max(..., 0)`.
hint: The centre is `(weight*est).sum()/weight.sum()`.
hint: `share = var0/(var0 + se**2)`, and the answer is `centre + share*(est - centre)`.
success: The error halves, and nobody had to state a belief. Seventy-nine colleagues stated it for each teacher.

```python check
raw, better = np.mean((est - true)**2), np.mean((pulled - true)**2)
assert 0.4 < better/raw < 0.6
assert better < np.mean((est.mean() - true)**2)/2
```

=== read | bayes-hierarchy-rank | What no ranking can do
skills: bayes.ranking
minutes: 13
level: advanced

A ministry has measured the quality of 100 hospitals. The figures are pulled, as they should be. Now it wants a list: the ten best get a plaque, and the ten worst get a visit.

Here the true quality is known, because the hospitals are simulated. True quality has a spread of 1. Sizes differ a lot: two in three have between 0.4 and 2.5 times the patients of the median hospital. Its chance error is 0.8. The figures are averages over 300 such countries.

| | Raw | Pulled |
|---|---|---|
| Mean squared error of a hospital's figure | 1.0 | 0.4 |
| Hospitals on the list of ten that belong there | 4.8 | 5.3 |
| Average error in a hospital's rank, in places | 16.0 | 15.5 |

On average the pull more than halves the error of a figure, and it does almost nothing for the list. Two hospitals of the same size are pulled by the same share, so they never change places.

How uncertain is a rank? Draw all hundred qualities from the posterior, rank them, and repeat. For a typical hospital, the 90 % interval of its rank covers 60 places out of 100. Of all pairs, fewer than one in five can be put in order with a chance of 95 %. **You can know each hospital fairly well and still not know who comes before whom.**

## The chosen few

Whoever is at the end of a list got there partly by quality and partly by luck. How much of each?

::: statement What the worst really are
Let true quality be $\N(0, \sigma_0^2)$. Each estimate is the truth plus independent normal noise, and the estimates have the variance $\sigma_0^2/r$. Here $r$ is the **reliability**: the share of their scatter that is true. Pick the share $q$ with the worst estimates. With $z_q$ the $q$ quantile of a standard normal, $\phi$ its density and $h = \phi(z_q)/q$,

$$ {#eq:chosen}
\begin{aligned}
\text{their average estimate} &= -\sigma_0 h/\sqrt r, \\
\text{their average truth} &= -\sigma_0 h\,\sqrt r .
\end{aligned}
$$
:::

::: proof Two averages
The estimates are normal with spread $\sigma_0/\sqrt r$. The average of the lowest share $q$ of a standard normal is $-\phi(z_q)/q$, by integration of $z\phi(z) = -\phi'(z)$. That gives the first claim.

Given its estimate $y$, a hospital's true quality is $r y$ on average: this is the pull of module 1. Average over those chosen, and the first figure is multiplied by $r$.
:::

The report overstates the distance by $1/r$. Here is the worst 5 % at three levels of reliability.

| Reliability | The report says | The truth | Of those named, truly among the worst 5 % |
|---|---|---|---|
| 0.3 | −3.8 | −1.1 | 27 % |
| 0.6 | −2.7 | −1.6 | 47 % |
| 0.9 | −2.2 | −2.0 | 74 % |

::: pitfall The visit that always helps
With a reliability of 0.6, the worst 5 % score −2.7 this year. Do nothing at all, and next year they score −1.6. Almost any programme that is sent to the bottom of a list will seem to work. Compare with the pulled score, or with hospitals that just missed the list.
:::

## Three questions, three numbers

**How good is this one?** Keep the share $r$ of its distance from the average. No other number has a smaller expected squared error. Chetty and Hendren use forecasts of this kind for families who may move to another county [@chetty2018].

**How different are they all?** The raw figures scatter too much. For the hundred hospitals above their spread is 1.4, where the truth has 1. The pulled ones scatter too little: 0.8. Keep the share $\sqrt r$ in place of $r$, and the spread is right. Louis saw this in 1984 [@louis1984].

**Who is below the line?** Ask each posterior for its chance to lie there. Name those whose chance is high enough for what you are about to do to them.

Shen and Louis add the ranks as a third aim, and no single set of figures is best for all three [@shen1998].

::: example A list with a promise
Kline, Rose and Walters sent more than 83,000 invented applications to 108 of the largest employers in the United States [@kline2022]. Some of the applicants had distinctively Black names. The size of the gap in answers differs a lot from firm to firm.

Their list has 23 firms that discriminate against Black applicants. It comes with a [rate of false discoveries](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many) held at 5 %: on average, at most one name in twenty is wrong. That is a promise about a list. No rank could give one.
:::

::: practice If they insist on a ranking
- Ask what will be done with it. A family, an inspector and a newspaper need different numbers.
- Print an interval for each rank. Sometimes it is short. For the fifty largest commuting zones of the United States the ranks by mobility are fairly firm, and with all zones they are not [@mogstad2023].
- Name groups that you can defend: surely above the line, surely below, and not known. Most will be not known, and that is the finding.
- A [screen of shares](/flows/screen/) that is sorted by a noisy figure is a league table too. Read its ends with the same care.
:::

Goldstein and Spiegelhalter gave this warning about schools and hospitals in 1996 [@goldstein1996]. Gu and Koenker call the urge to rank the "league table mentality", and treat the list as a decision that must be paid for [@gu2023].

```python check
import numpy as np
from scipy.stats import norm
rng = np.random.default_rng(4)
J, out = 100, []
top = lambda x: set(np.argsort(-x)[:10])
place = lambda x: (-x).argsort(-1).argsort(-1)
for _ in range(300):
    n = np.exp(rng.normal(np.log(150), 0.9, J))
    v, true = 100/n, rng.normal(size=J)
    y = true + np.sqrt(v)*rng.normal(size=J)
    r = 1/(1 + v)
    pulled, s = r*y, np.sqrt(v*r)
    ranks = place(pulled + s*rng.normal(size=(200, J)))
    low, high = np.quantile(ranks, [0.05, 0.95], axis=0)
    gap = abs(pulled[:, None] - pulled)/np.sqrt(s[:, None]**2 + s**2)
    out.append([np.mean((y - true)**2), np.mean((pulled - true)**2),
                len(top(y) & top(true)), len(top(pulled) & top(true)),
                abs(place(y) - place(true)).mean(),
                abs(place(pulled) - place(true)).mean(),
                np.median(high - low),
                (gap[np.triu_indices(J, 1)] > 1.645).mean(),
                y.std(), pulled.std(), (np.sqrt(r)*y).std()])
got = np.mean(out, 0)
told = [1.0, 0.4, 4.85, 5.3, 16, 15.5, 60, 0.19, 1.4, 0.8, 1.0]
near = [0.03, 0.03, 0.2, 0.2, 0.3, 0.3, 1.5, 0.01, 0.05, 0.05, 0.03]
assert (abs(got - told) < near).all(), got.round(2)
assert round(np.sqrt(100/150), 1) == 0.8
assert np.round(np.exp([-0.9, 0.9]), 1).tolist() == [0.4, 2.5]
z = norm.ppf(0.05)
h = norm.pdf(z)/0.05
t = rng.normal(size=1000000)
for r, says, truth, right in ((0.3, -3.8, -1.1, 0.274),
                              (0.6, -2.7, -1.6, 0.47),
                              (0.9, -2.2, -2.0, 0.74)):
    assert (round(-h/np.sqrt(r), 1), round(-h*np.sqrt(r), 1)) == (says, truth)
    y = t + np.sqrt((1 - r)/r)*rng.normal(size=t.size)
    worst = y < np.quantile(y, 0.05)
    assert abs(t[worst].mean() - truth) < 0.06
    assert abs((t[worst] < z).mean() - right) < 0.01
```

=== numeric | bayes-hierarchy-class | A teacher's first class
skills: bayes.partial-pooling
minutes: 4
level: applied

The true effects of teachers have a spread of 0.15, around zero. Within a class, marks scatter with a spread of 0.9 for reasons that have nothing to do with the teacher. A new teacher's first 25 pupils did 0.30 better than expected.

What do you expect of the next class? Give the effect to two decimals.

answer: 0.12
tol: 0.006
hint: The estimate has variance 0.9² divided by the number of pupils.
explain: The chance error is 0.81/25 = 0.0324 in variance and the crowd's is 0.0225. The teacher's own result has the weight 0.0225/0.0549 = 0.41, and 0.41 × 0.30 = 0.12. After three such classes the weight would be 0.68.

```python check
w = lambda classes: 0.15**2/(0.15**2 + 0.81/(25*classes))
answer = 0.30*w(1)
assert round(w(1), 2) == 0.41 and round(w(3), 2) == 0.68
```

=== quiz | bayes-hierarchy-letter | A letter from a small clinic
skills: bayes.ranking
minutes: 4
level: applied

"Our score is higher than that of the big hospital across the river, and your table puts us below it. You punish us for being small." The table shows pulled scores. What do you answer?

- [ ] "You are right. We will go back to raw scores." :: Then small clinics fill both ends again, and next year it will be other ones.
- [ ] "Small clinics are worse on average, and the pull allows for it." :: Nothing here says so. The pull knows how well you are measured, not how good you are.
- [ ] "Your true quality is below theirs, whatever your score says." :: Nobody knows that. The two intervals will overlap.
- [x] "Your score is higher and says less, so our guess lies nearer the average." :: The pull goes towards the centre from both sides, and it is stronger where a score says less.
hint: What would the pull do to a small clinic with a very poor score?
explain: The pull is no verdict on the clinic. It says how much one year of a small place can tell. Print the raw score, its weight and the interval, and the letter answers itself.

=== match | bayes-hierarchy-which | Which number answers the question?
skills: bayes.ranking
minutes: 5
level: advanced

Five people ask about the same table of schools. Match each question with the number that answers it.

"What should my child expect at this school?" => the pulled estimate of this school
"How unequal are the schools in this region?" => the scatter of the estimates, less what chance makes
"Which schools get an inspector, if nine names in ten must be right?" => the chance, school by school, that it lies below the line
"Is school A better than school B?" => the posterior of the difference between the two
"Did the worst schools improve because of the programme?" => this year's scores against last year's pulled scores

=== multi | bayes-hierarchy-repair | What pooling cannot repair
skills: bayes.partial-pooling
minutes: 4
level: advanced

You pull the crime rates of 200 towns towards their average. Which of these problems remain? Choose every one.

- [x] In half of the country the police do not record thefts. :: An error that a whole region shares moves the crowd too.
- [ ] Some towns have 500 residents and others have half a million. :: That is what the weights are for.
- [x] Seaside resorts live by other laws than the rest. :: They are pulled to a crowd that is not theirs. Pull them towards their own.
- [ ] Eleven towns report no crime at all. :: Zeros are pulled like any other rate.
- [x] Someone will read the table as a ranking. :: The figures are better now, and the order is hardly more certain.
hint: Ask of each whether it is chance error, or something else.
explain: Pooling takes off chance error and nothing more. It knows neither a wrong record nor a wrong crowd, and it turns no estimate into an order.

=== case | bayes-hierarchy-close | Close the worst school
skills: bayes.ranking
minutes: 9
level: advanced

A region has tested 120 schools. Scores are centred on zero, and pupils scatter with a spread of 1. The true averages of the schools have a spread of 0.25. The board wants to close the school in last place.

| | Pupils tested | Score | Place |
|---|---|---|---|
| School A | 24 | −0.62 | 120 |
| School B | 410 | −0.38 | 112 |

step: What do you say about the last place?
- [x] The best guess is the same for both schools: −0.37. :: The weights are 0.60 and 0.96.
- [ ] School A is the worst, and the table proves it. :: With 24 pupils the chance error is 0.20. The table shows last year's luck as well.
- [ ] School A is an average school that had one unlucky year. :: The pull goes part of the way. Its best guess is still far below zero.
- [ ] Nothing can be said about a school with only 24 pupils. :: Its weight is 0.60. That is more than half.
explain: The variance of the score of A is 1/24, against 0.0625 between schools. So it keeps 0.0625/(0.0625 + 0.0417) = 0.60 of its distance.

step: The law lets the board act only where it is at least 95 % sure that a school lies below −0.25. Which of the two?
- [ ] Both, since both best guesses lie below the line. :: The line is about certainty, and the two are not equally certain.
- [ ] School A, which has the lower score. :: Its chance to lie below the line is 78 %.
- [x] School B only. :: Its best guess has an error of 0.05, and its chance is 99 %.
- [ ] Neither, since both could be better than they look. :: For B that chance is one in a hundred.
explain: The same best guess can carry different certainty. For A the error after the pull is 0.16, and the line is 0.12 away. A decision about one school needs its chance, not its place.

step: The board closes nobody. It sends extra teachers to the twelve lowest schools. Their average rises from −0.49 to −0.39 in a year. "The programme works." What do you compare with?
- [ ] With zero, which is the average of all schools. :: They are still below it. That says nothing about the programme.
- [x] With −0.39, the average of their pulled scores. :: Pulled before the programme, that is. There they were to be expected anyway, so nothing is left for the programme.
- [ ] With −0.49, where they stood before the programme. :: They were chosen for a bad year. Part of the way back is free.
- [ ] With the twelve best schools, whose scores fell. :: They fell for the same reason, which shows the trap but not the effect.
explain: The pulled score is the forecast without a programme. Better still is a line that decides who gets help, and a look at the schools just above it: that is the design of [another course](/lab/experiments-discontinuities-synthetic-control/#design-jump-line).

```python check
import numpy as np
from scipy.stats import norm
def after(score, pupils, s0=0.25):
    w = s0**2/(s0**2 + 1/pupils)
    return w, w*score, s0*np.sqrt(1 - w)
for (score, pupils), told in (((-0.62, 24), (0.60, -0.37, 0.16, 0.78)),
                              ((-0.38, 410), (0.96, -0.37, 0.05, 0.99))):
    w, m, s = after(score, pupils)
    got = (w, m, s, norm.cdf((-0.25 - m)/s))
    assert np.allclose(got, told, atol=0.0052), got
# twelve lowest of 120: a region with schools of 20 to 400 pupils
rng = np.random.default_rng(6)
raw, pull, nxt = [], [], []
for _ in range(400):
    n = np.exp(rng.uniform(np.log(20), np.log(400), 120))
    t = 0.25*rng.normal(size=120)
    y = t + rng.normal(size=120)/np.sqrt(n)
    low = np.argsort(y)[:12]
    raw.append(y[low].mean())
    pull.append((y*0.0625/(0.0625 + 1/n))[low].mean())
    nxt.append((t + rng.normal(size=120)/np.sqrt(n))[low].mean())
assert abs(np.mean(raw) + 0.49) < 0.006
assert abs(np.mean(pull) + 0.39) < 0.006 and abs(np.mean(nxt) + 0.39) < 0.008
```
