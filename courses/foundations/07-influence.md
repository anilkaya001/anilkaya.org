---
course: foundations
module: influence
title: 7 · How one observation moves an estimate
summary: Almost every estimate is an average of pulls. That gives it a standard error, and shows who holds it up.
---

=== read | foundations-influence-average | Most estimates are averages in disguise
skills: foundations.influence-functions
minutes: 10
level: advanced

Between 1974 and 1981 an experiment insured about two thousand American families, and a lottery decided how much of each bill they paid [@arondine2013]. In the lab's copy of the data, people with free care saw a doctor 3.555 times a year. People who paid a share of the price went 2.506 times. The difference is 1.05 visits, eight standard errors from zero.

One person with free care went 77 times in a year. How much of the result is that one year?

For an average the answer is arithmetic. There are 6,822 years with free care, and each adds its distance from the mean, divided by their number: $(77 - 3.55)/6{,}822 = 0.011$ visits. One year among 20,190 carries 1 % of the effect.

Most estimates are not averages. Yet the same year can be left out of any of them.

| Of all 20,190 years | With it | Without it |
|---|---|---|
| Mean | 2.860 | 2.857 |
| Standard deviation | 4.504 | 4.474 |
| Median | 1 | 1 |
| 95 % quantile | 10 | 10 |

The standard deviation feels it eight times as strongly as the mean (0.030 against 0.0037). The median does not notice.

## The pull of one observation

Take a population and mix in a tiny share $a$ of copies of one value $x$. The feature you study moves. How far it moves for each unit of share is the *pull* of $x$.

::: statement The influence function
Let $\theta = T(F)$ be a feature of a distribution $F$, and let $\delta_x$ be the distribution that puts all its weight on $x$. The **influence function** of $T$ is

$$
\psi(x) = \frac{d}{da}\, T\big((1-a)\,F + a\,\delta_x\big)\Big|_{a=0}.
$$

Let $T$ be **smooth** at $F$: for a small change of $F$, in whatever direction, $T$ moves almost in proportion to it. Then the mean of $\psi$ under $F$ is zero. Take $n$ independent observations from $F$, and let $\hat\theta$ be the same feature of the sample. If $\psi$ has a finite variance,

$$ {#eq:linear}
\hat\theta = \theta + \frac1n \sum_{i=1}^n \psi(x_i) + r ,
$$

where the rest $r$ vanishes faster than $1/\sqrt n$. So $\sqrt n\,(\hat\theta - \theta) \dto \N\big(0,\, \E[\psi(x_i)^2]\big)$.
:::

Read [eq:linear] slowly. Apart from a small rest, the estimate is the truth plus an *average*, and averages are what the last modules were about. In practice you put estimates into $\psi$ and get one number for each observation. Then comes the most useful sentence of this course. For independent observations, **the standard error of an estimate is the standard deviation of its pulls, divided by $\sqrt n$.**

| Estimate | Pull of an observation |
|---|---|
| mean $\mu$ | $x - \mu$ |
| variance $\sigma^2$ | $(x - \mu)^2 - \sigma^2$ |
| median $m$ | $\sign(x - m)/(2 f(m))$, with $f$ the density |
| slope $\beta$ of a line | $(x - \mu_x)\,e/\sigma_x^2$, with $e$ what the line leaves |
| difference of two means | $(y - \mu_1)/p$ in group 1, which holds the share $p$; $-(y - \mu_0)/(1-p)$ in group 0 |

::: proof Four of the pulls, one by one
**Mean.** The mixture has mean $(1-a)\mu + ax$. Its derivative in $a$ is $x - \mu$. (Averaged over $x$ it is zero, and so is every pull: mixing $F$ with draws from $F$ changes nothing.)

**Variance.** The second moment has derivative $x^2 - \E[x^2]$, and the square of the mean has derivative $2\mu(x - \mu)$. The difference of the two is $(x-\mu)^2 - \sigma^2$. Here the rest can be seen. The variance of the sample is $\sigma^2$ plus the average of these pulls, less $(\bar x - \mu)^2$, exactly. And $(\bar x - \mu)^2$ shrinks like $1/n$.

**Median.** In the mixture the median $m_a$ solves $(1-a)F(m_a) + a\,\ind{x \le m_a} = \tfrac12$. Differentiate at $a = 0$: $f(m)\,m_0' - \tfrac12 + \ind{x \le m} = 0$. So $m_0'$ is $1/(2f(m))$ for a value above the median and minus that for one below.

**Slope.** $\beta$ is a covariance $C$ over a variance $V$. Their derivatives are $(x-\mu_x)(y-\mu_y) - C$ and $(x-\mu_x)^2 - V$. The derivative of $C/V$ is the first minus $\beta$ times the second, over $V$. The terms $C$ and $\beta V$ cancel and leave $(x-\mu_x)\big(y - \mu_y - \beta(x-\mu_x)\big)/V$.

That the rest is small for every smooth $T$, and not only for the variance, is called the functional delta method [@vandervaart1998].
:::

::: example The same number, without a formula sheet
For the difference in visits, compute the 20,190 pulls from the last row of the table. Their standard deviation is 9.98. Divide by $\sqrt{20{,}190} = 142$ and you have 0.070, which is what every textbook formula for two means gives.

Here it is too small, and the pulls show how to repair it. The statement asks for *independent* observations. But the experiment followed people for several years, and it gave its plans to whole families. So add up the pulls inside each family $g$ first:

$$
\se^2 = \frac{1}{n^2} \sum_g \Big(\sum_{i \in g} \psi_i\Big)^2 .
$$

Now it is 0.135. The effect lies eight standard errors from zero, not fifteen. (The file names no families. Rows that follow one another and share the terms of their plan are taken for one here, which gives 2,259 groups.) [Ordinary Least Squares](/lab/ordinary-least-squares/#ols-robust-clusters) says when to do this, and when there are too few groups for it.
:::

::: pitfall Estimates without a pull
The largest value of a sample has no influence function, and neither has a coefficient that was chosen by a search. A tiny change in the data can then make a jump in the answer. No average hides behind such an estimate, so [eq:linear], the normal limit and the ordinary bootstrap all fail together.
:::

::: aside Where the idea comes from
Hampel treated an estimator as a function of the whole distribution and studied its first derivative [@hampel1974]. He wanted to know which estimates one bad record can ruin. Today the same function is used at least as often for standard errors, and for building estimators.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = d["mdvis"].to_numpy(float)
free = ((d["lncoins"] == 0) & (d["idp"] == 0)).to_numpy()
assert len(y) == 20190 and free.sum() == 6822
m1, m0, p = y[free].mean(), y[~free].mean(), free.mean()
assert abs(m1 - 3.55) < .005 and abs(m0 - 2.51) < .005 and abs(m1 - m0 - 1.05) < .005
psi = np.where(free, (y - m1)/p, -(y - m0)/(1 - p))
se = psi.std()/len(y)**.5
assert abs(psi.mean()) < 1e-9 and abs(psi.std() - 9.98) < .005 and abs(se - .070) < .0005
assert 14.5 < (m1 - m0)/se < 15.5
plan = d[["lncoins", "idp", "lpi", "fmde"]]
family = (plan != plan.shift()).any(axis=1).cumsum().to_numpy()
sums = np.bincount(family, psi); by_family = (sums @ sums)**.5/len(y)
assert abs(by_family - .135) < .0005 and round((m1 - m0)/by_family) == 8 and family.max() == 2259
i = y.argmax(); assert y[i] == 77 and free[i]
assert abs((77 - m1)/6822 - .011) < .0003 and abs((77 - m1)/6822/(m1 - m0) - .01) < .0005
z = np.delete(y, i)
assert round(y.mean(), 3) == 2.860 and round(z.mean(), 3) == 2.857
assert round(y.std(ddof=1), 3) == 4.504 and round(z.std(ddof=1), 3) == 4.474
assert np.median(y) == np.median(z) == 1 and np.quantile(y, .95) == np.quantile(z, .95) == 10
assert 7.5 < (y.std() - z.std())/(y.mean() - z.mean()) < 8.7 and abs(y.std() - z.std() - .030) < .0005 and abs(y.mean() - z.mean() - .0037) < .00005
assert round(m1, 3) == 3.555 and round(m0, 3) == 2.506
# the variance: truth plus the average pull, less a square, exactly
s = np.random.default_rng(1).choice(y, 50); mu, v = y.mean(), y.var()
assert np.isclose(s.var(), v + np.mean((s - mu)**2 - v) - (s.mean() - mu)**2)
```

=== interactive | foundations-influence-pull | Take one person and pull
skills: foundations.influence-functions
minutes: 6
level: advanced
param: you | Visits of the thirtieth person | 0 to 80 by 1 | 40
param: trim | Share cut off at each end, in % | 0 to 45 by 5 | 10

Twenty-nine years of the experiment stay as they are. The thirtieth is in your hand. Before you pull, say which of the three lines will follow you to the end.

The third estimate, the *trimmed mean*, leaves out the same share at both ends and averages the rest. With nothing cut off it is the mean. Close to one half it is nearly the median.

```python
import numpy as np
import matplotlib.pyplot as plt

# visits to a doctor in 29 person-years of the experiment
others = np.array([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2,
                   3, 3, 3, 3, 3, 4, 4, 4, 5, 5, 6, 7, 8, 10])
you, trim = {{you}}, {{trim}}/100

def trimmed(x, share):
    x = np.sort(x)
    cut = int(round(share*len(x), 6))
    return x[cut:len(x) - cut].mean()

visits = np.arange(81)
samples = [np.append(others, v) for v in visits]
lines = {"mean": [s.mean() for s in samples],
         "trimmed": [trimmed(s, trim) for s in samples],
         "median": [np.median(s) for s in samples]}

plt.figure(figsize=(6, 3.7))
for (name, line), color in zip(lines.items(), ["C2", "C1", "C3"]):
    plt.plot(visits, line, color=color, label=name)
    plt.plot(you, line[you], "o", color=color)
    print(f"{name:8s} {line[you]:.2f}")
plt.legend()
plt.xlim(0, 81)
plt.ylim(0, 6)
plt.xlabel("visits of the thirtieth person")
plt.ylabel("estimate for all thirty")
```

These lines are influence functions, drawn from data. The mean follows you without end, 0.03 visits for each visit of yours. The median stops listening once you have passed it. The trimmed mean follows for a while and then lets go.

An estimate whose pull is bounded cannot be carried away by one observation. That is what the word *robust* means here. Huber looked for the best compromise between mean and median when most data are normal and a few are strangers [@huber1964]. The price is a different question: for skewed data the middle of the crowd is not the average of the crowd.

```python check
f = lambda x, s: trimmed(np.append(others, x), s)
assert abs(f(41, 0) - f(40, 0) - 1/30) < 1e-9 and np.isclose(f(80, 0) - f(40, 0), 40/30)
# past the cut and past the middle nothing moves any more; just inside they do
assert f(80, .1) == f(20, .1) > f(3, .1) and np.median(np.append(others, 80)) == np.median(np.append(others, 3)) > np.median(np.append(others, 0))
assert np.isclose(f(7, .45), np.append(others, 7)[np.argsort(np.append(others, 7))][13:17].mean())
```

=== read | foundations-influence-delta | The delta method
skills: foundations.delta-method
minutes: 10
level: advanced

Free care raised visits from 2.506 to 3.555 a year. A newspaper wants it in per cent: 42 % more. What is the standard error of 42 %?

No table lists it. A ratio of two averages is not an average. But look at a short stretch of any smooth curve and you see a straight line. Close to the truth the ratio is almost linear in the two means, and a straight line through averages is an average again.

::: statement The delta method
Let $\sqrt n\,(\hat\theta - \theta) \dto \N(0, V)$, where $\theta$ holds one number or several. Let $g$ be differentiable at $\theta$, with a gradient $\nabla g(\theta)$ that is not zero. Then

$$ {#eq:delta}
\sqrt n\,\big(g(\hat\theta) - g(\theta)\big) \dto \N\big(0,\ \nabla g(\theta)'\, V\, \nabla g(\theta)\big).
$$

For a single number: $\se\big(g(\hat\theta)\big) \approx \abs{g'(\hat\theta)}\,\se(\hat\theta)$. In terms of pulls: the pull on $g(\hat\theta)$ is $\nabla g(\theta)'\psi(x)$.
:::

::: proof Taylor, and one thing that vanishes
Differentiable at $\theta$ means

$$
\begin{aligned}
g(\hat\theta) - g(\theta) &= \nabla g(\theta)'(\hat\theta - \theta) + r,\\[8pt]
\frac{\abs{r}}{\norm{\hat\theta - \theta}} &\to 0 \ \text{ as } \hat\theta \to \theta.
\end{aligned}
$$

Multiply by $\sqrt n$. The first term is a fixed linear function of something that becomes normal, so it becomes normal with the variance in [eq:delta]. The second is $\sqrt n\,\norm{\hat\theta - \theta}$, which stays within bounds, times a factor that goes to zero, because $\hat\theta$ settles on $\theta$. A term that goes to zero does not change a limit.
:::

::: example Forty-two per cent, give or take
Work with the logarithm of the ratio, $\log \hat\mu_1 - \log \hat\mu_0$. The derivative of $\log\mu$ is $1/\mu$, and the two groups are independent, so the variances add. With the pulls added up by family, the two means have standard errors of 0.115 and 0.071:

$$
\se^2 = \Big(\frac{0.115}{3.55}\Big)^2 + \Big(\frac{0.071}{2.51}\Big)^2 = 0.043^2 .
$$

The logarithm of the ratio is 0.349, with an interval of 0.265 to 0.434. Take it back with the exponential: free care raises visits by 30 % to 54 %.
:::

Why the logarithm first? The delta method is true on every scale when $n$ is large. In a finite sample it is best on the scale where the estimate is closest to normal. A ratio cannot be negative and has a longer upper side; its logarithm has neither fault.

## The robust standard error in one line

Apply the idea to the slope of a line. The pull of observation $i$ is $(x_i - \bar x)\,\hat e_i$ over the variance of $x$, with $\hat e_i$ its residual. Square, average, divide by $n$:

$$
\se(\hat\beta)^2 = \frac{\sum_i (x_i - \bar x)^2\, \hat e_i^2}{\big(\sum_i (x_i - \bar x)^2\big)^2}.
$$

Nothing was assumed about the size of the errors, so nothing breaks when their spread changes with $x$. This is the robust standard error that White published in 1980 [@white1980]. How to refine it in small samples is taught in [Ordinary Least Squares](/lab/ordinary-least-squares/).

::: pitfall Where the straight line fails
**A flat place.** If the gradient is zero at the truth, the first term is gone and the rest takes over. The usual case is the square of an estimate whose truth is 0. It is not normal, however large the sample.

**A denominator that may be zero.** Let a ratio have a true value of 0 and a denominator 2 standard errors from zero. If its two errors have a correlation of 0.9, the 95 % interval covers in 90 % of samples. Report the ratio only when the denominator is far from zero.
:::

::: practice Turn the question round
For a ratio there is a way that needs no approximation. To test whether $c/d = \theta_0$, test whether $c - \theta_0 d$ is zero. That is a straight line in the two estimates, and a straight line needs no approximation. The values of $\theta_0$ that survive form an interval, or an endless set when $d$ may be zero. The idea is Fieller's [@fieller1954]. For instruments it is called the [Anderson–Rubin test](/lab/instrumental-variables-2sls/#iv2sls-weak-test).
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = d["mdvis"].to_numpy(float)
free = ((d["lncoins"] == 0) & (d["idp"] == 0)).to_numpy()
a, b = y[free], y[~free]
plan = d[["lncoins", "idp", "lpi", "fmde"]]
family = (plan != plan.shift()).any(axis=1).cumsum().to_numpy()
def mean_se(who):
    sums = np.bincount(family[who], y[who] - y[who].mean())
    return (sums @ sums)**.5/who.sum()
s1, s0 = mean_se(free), mean_se(~free)
assert abs(s1 - .115) < .0005 and abs(s0 - .071) < .0005
se = np.hypot(s1/a.mean(), s0/b.mean()); l = np.log(a.mean()/b.mean())
assert abs(se - .043) < .0002 and abs(l - .349) < 5e-4
assert abs(l - 1.96*se - .265) < 6e-4 and abs(l + 1.96*se - .434) < 6e-4
assert round(100*np.exp(l) - 100) == 42 and round(100*np.exp(l - 1.96*se) - 100) == 30 and round(100*np.exp(l + 1.96*se) - 100) == 54
rng = np.random.default_rng(1)
u, v = rng.normal(size=(2, 1000000))
den = 2 + u; num = .9*u + np.sqrt(1 - .81)*v
r = num/den; s = np.sqrt(1 + r**2 - 1.8*r)/abs(den)
assert abs((abs(r) < 1.96*s).mean() - .90) < .005
```

=== code | foundations-influence-dropping | How many people hold this result up?
skills: foundations.influence-functions
minutes: 12
level: advanced

Free care added 1.05 visits a year, eight standard errors from zero, in an experiment with 20,190 person-years. Suppose an opponent may leave out some of them and may choose which. What share is enough to make the effect disappear?

Write down your guess. The pulls tell the opponent where to begin.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
visits = d["mdvis"].to_numpy(float)
# free care: no share of the price, and no deductible
free = ((d["lncoins"] == 0) & (d["idp"] == 0)).to_numpy()
# the file names no families: neighbours with one plan count as one
plan = d[["lncoins", "idp", "lpi", "fmde"]]
family = (plan != plan.shift()).any(axis=1).cumsum().to_numpy()
n = len(visits)

def effect(rows):
    y, f = visits[rows], free[rows]
    a, b, p = y[f], y[~f], f.mean()
    pull = np.where(f, (y - a.mean())/p, -(y - b.mean())/(1 - p))
    # add up the pulls of each family before you square
    sums = np.bincount(family[rows], pull)
    return a.mean() - b.mean(), pull, np.sqrt(sums @ sums)/len(y)

gain, pull, se = effect(np.arange(n))
print(f"free care adds {gain:.2f} visits (se {se:.3f}), t = {gain/se:.1f}")

# the strongest supporters of the effect come first
order = np.argsort(-pull, kind="stable")

def fewest(broken):
    # halve the range until one number is left
    lo, hi = 0, n//10
    while hi - lo > 1:
        mid = (lo + hi)//2
        lo, hi = (lo, mid) if broken(*effect(order[mid:])) else (mid, hi)
    return hi

dull = fewest(lambda gain, pull, se: gain < 1.96*se)
gone = fewest(lambda gain, pull, se: gain < 0)
print(f"not significant without {dull} years, {dull/n:.1%} of all")
print(f"below zero without      {gone} years, {gone/n:.1%} of all")
print(f"their visits: {visits[order[:gone]].min():.0f} a year or more")

k = np.arange(0, 801, 25)
plt.figure(figsize=(6, 3.7))
plt.plot(k, gain - np.append(0, pull[order].cumsum())[k]/n, "C3--")
plt.plot(k, [effect(order[j:])[0] for j in k], "C1")
plt.axhline(0, color="C3", lw=.8)
plt.text(800, .22, "from the pulls", color="C3", ha="right")
plt.text(430, -.12, "worked out again", color="C1", ha="right")
plt.xlabel("person-years left out, strongest supporters first")
plt.ylabel("visits added by free care")
```

Under three in a hundred. The dashed line added up the pulls once and never went back to the data. It asks for 661 years where 552 are enough. That is close enough to find such a set without trying them all.

All of the missing years had free care and nine visits or more. So is the result false? No. Your opponent removed heavy users from one side only. Trim both groups alike, a tenth at each end, and the difference is still 1.03. In 78 % of the years with free care there was a visit, in the others 64 %.

The number says how far somebody would have to go to undo the result. It does not say that anybody should.

```python check
from scipy.stats import trim_mean
assert abs(dull - 389) < 2 and gone == 552 and visits[order[:gone]].min() == 9
assert np.argmax(pull[order].cumsum()/n > gain) + 1 == 661
assert abs(se - .135) < .0005 and round(gain/se) == 8
assert free[order[:gone]].all()
assert abs(trim_mean(visits[free], .1) - trim_mean(visits[~free], .1) - 1.03) < .005
assert round(100*(visits[free] > 0).mean()) == 78 and round(100*(visits[~free] > 0).mean()) == 64
# one at a time, with every pull worked out again after each: the same number
up, down = np.sort(visits[free])[::-1], np.sort(visits[~free])
s1, m1, s0, m0, i, j = up.sum(), len(up), down.sum(), len(down), 0, 0
while s1/m1 > s0/m0:
    if (up[i] - s1/m1)/(m1 - 1) >= (s0/m0 - down[j])/(m0 - 1): s1, m1, i = s1 - up[i], m1 - 1, i + 1
    else: s0, m0, j = s0 - down[j], m0 - 1, j + 1
assert (i, j) == (552, 0)
```

=== codechallenge | foundations-influence-sandwich | A robust standard error from the pulls
skills: foundations.influence-functions, foundations.delta-method
minutes: 12
level: advanced

Four hundred simulated households, with income and spending on food in thousands. The true slope is 0.30, and rich households differ more from each other than poor ones do.

Compute the `slope`, what the line leaves as `left`, the `pull` of each household on the slope, and from the pulls the standard error `se`.

```python starter
import numpy as np

rng = np.random.default_rng(7)
n = 400
income = rng.gamma(4, 5, n)
food = 3 + 0.30*income + 0.12*income*rng.normal(size=n)

x = income - income.mean()
slope = ...  # average of x*food over average of x**2
left = ...   # food minus its mean minus the slope times x
pull = ...
se = ...
```

```python tests
b = np.polyfit(income, food, 1)
assert np.isclose(slope, b[0]), "slope: x @ food over x @ x"
right = food - np.polyval(b, income)
assert np.allclose(left, right), "left: what the line does not explain"
assert np.shape(pull) == (n,), "one pull for each household"
assert np.allclose(pull, x*right/np.mean(x**2)), "x times left, over Var(x)"
assert np.isclose(se, np.std(pull)/np.sqrt(n)), "spread over the root of n"
usual = np.sqrt(right @ right/(n - 2)/(x @ x))
i = np.argmax(abs(pull))
rest = np.arange(n) != i
moved = slope - np.polyfit(income[rest], food[rest], 1)[0]
print(f"slope {slope:.3f}: usual se {usual:.4f}, from the pulls {se:.4f}")
print(f"strongest household: its pull says {pull[i]/n:+.4f},")
print(f"leaving it out moves the slope by {moved:+.4f}")
```

```python solution
import numpy as np

rng = np.random.default_rng(7)
n = 400
income = rng.gamma(4, 5, n)
food = 3 + 0.30*income + 0.12*income*rng.normal(size=n)

x = income - income.mean()
slope = x @ food/(x @ x)
left = food - food.mean() - slope*x
pull = x*left/np.mean(x**2)
se = pull.std()/np.sqrt(n)
```

hint: With x already centred, the slope is `x @ food/(x @ x)`.
hint: The pull is `x*left` divided by the average of `x**2`.
hint: `se = pull.std()/np.sqrt(n)`, as for every estimate.
success: The usual formula assumes that all households scatter alike. The pulls ask only that households are independent, and find a larger error.

=== read | foundations-influence-practice | When a result hangs on a few
skills: foundations.influence-functions
minutes: 10
level: advanced
figure: foundations-hands/influence

A result has $t = 2$. How many observations can hold it up? With a large sample, surely many of them. That is wrong, and the reason fits in one line.

::: statement The floor is t squared
Let $\hat\theta$ be an estimate whose pulls $\psi_i$ have the standard deviation $\sigma_\psi$. Let $\se = \sigma_\psi/\sqrt n$, and let $t = \hat\theta/\se$ be positive. Leaving out a set $S$ takes about $\frac1n\sum_{i\in S}\psi_i$ from the estimate. To bring it to zero, at this level of approximation, $S$ must hold **at least $t^2$ observations, whatever $n$ is**.

If the pulls are normal and $t/\sqrt n$ is below 0.4, the smallest share $\alpha$ that suffices solves

$$ {#eq:share}
\phi(z_\alpha) = \frac{t}{\sqrt n},
$$

where $z_\alpha$ is the value that a standard normal exceeds with chance $\alpha$.
:::

::: proof Cauchy and Schwarz
Let $S$ hold $k$ observations. A sum of $k$ numbers is at most $\sqrt k$ times the root of the sum of their squares. So

$$
\sum_{i \in S}\psi_i \;\le\; \sqrt k\,\Big(\sum_{i=1}^n \psi_i^2\Big)^{1/2} = \sqrt k\,\sqrt n\,\sigma_\psi .
$$

To remove $\hat\theta$ the left side must reach $n\hat\theta$. Then $\sqrt k \ge \sqrt n\,\hat\theta/\sigma_\psi = t$.

For normal pulls, the largest $\alpha n$ of them add up to $n\,\sigma_\psi\,\phi(z_\alpha)$. Setting this equal to $n\hat\theta$ gives [eq:share].
:::

| $t$ | $n$ | Floor | Needed if the pulls are normal |
|---|---|---|---|
| 2 | 400 | 4 | 19, or 4.8 % |
| 2 | 10,000 | 4 | 72, or 0.7 % |
| 4 | 10,000 | 16 | 160, or 1.6 % |
| 15 | 20,190 | 225 | 1,040, or 5.2 % |

Read the second row. Ten thousand perfectly ordinary observations, nothing wrong with any of them, and 72 decide the sign. What counts is $t/\sqrt n$, the size of the effect against the noise of one person. A larger sample raises $t$. It does not raise that.

(The last row is the insurance experiment, with the $t$ it has when every year counts as independent. Its real pulls have a long tail, so 552 years are enough.)

Broderick, Giordano and Meager made a tool of the pulls. They add up the largest, leave that set out and see what remains. Several influential papers in economics can be overturned by leaving out less than 1 % of their samples [@broderick2020].

One round is not always enough, because strong observations can hide behind one another. In a comparison of 2025 a single method failed none of the tests, and it is a simple one. Leave out the strongest, work out all pulls again, and go on [@huang2025]. In the insurance experiment both ways need 552 years.

## Is such a result fragile?

Here opinions differ. One side says that a policy should not rest on seventy people. The other says that an opponent chose the seventy after seeing the data. Every small effect in noisy data has such a seventy. Both are right about something. The useful question lies between them: *could these few be missing from the next sample for an ordinary reason?* If they are the villages with a road, or the firms that answer the telephone, take the number seriously.

::: pitfall Dropping, and saying nothing
If you leave out the strongest observations and print the ordinary standard error, you have changed the estimate and kept the wrong error. A trimmed mean has its own pull, and its standard error comes from that.
:::

## If the pull is hard to derive

Leave each observation out in turn and work the estimate out again. The difference, times $n$, is nearly its pull:

$$
n\,\big(\hat\theta - \hat\theta_{(-i)}\big) \approx \psi_i .
$$

This is the **jackknife**, older than the influence function and in the same spirit. Its variance is on average too large rather than too small [@efronstein1981]. For the median it fails. There its standard error is wrong by a factor of two or more in half of all samples, with a hundred observations and with a thousand. Use the [bootstrap](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide).

::: aside The road from here to machine learning
Many modern estimates plug in something that was itself estimated: a propensity, a demand curve, a prediction. The first step pulls as well. Newey showed how to find its contribution, an extra term in the influence function [@newey1994]. The derivative of this module's first lesson finds it too, even when the first step is a flexible curve [@ichimura2022]. The newer idea is to turn this around and add the term to the estimate itself. Then a small error of the first step changes the result only to second order, and a flexible learner may be used for it [@hines2022]. [Causal Machine Learning](/lab/causal-machine-learning/) is built on that sentence.
:::

::: practice What a careful person adds to the table
1. Print the five largest pulls with the names of their owners, and check those records first.
2. Beside $t$, report how many observations, left out, would turn the sign.
3. Put an estimate with a bounded pull beside the mean, and say which question each answers.
4. Write: "The effect of 1.05 visits (standard error 0.135, by family) turns negative when 552 of 20,190 person-years are left out, 2.7 %. The difference of 10 % trimmed means is 1.03."
:::

```python check
import numpy as np
from scipy.stats import norm
from scipy.optimize import brentq
for t, n, k in [(2, 400, 19), (2, 10000, 72), (4, 10000, 160), (15, 20190, 1040)]:
    a = norm.sf(brentq(lambda z: norm.pdf(z) - t/n**.5, 0, 10))
    assert abs(a*n/k - 1) < .015, (t, n, a*n)
rng = np.random.default_rng(2)
hits = []
for _ in range(20):
    x = rng.normal(size=10000)
    x = (x - x.mean())/x.std() + .02
    s = np.sort(x)[::-1]
    hits.append(np.argmax(x.sum() - s.cumsum() < 0) + 1)
assert abs(np.mean(hits) - 72) < 4, np.mean(hits)
for n in (100, 1000):
    x = np.sort(rng.normal(size=(8000, n)), 1)
    a, b = x[:, n//2 - 1], x[:, n//2]
    # leaving one out, the median is the other of the two middle values
    jack = np.sqrt((n - 1)/n*n*((b - a)/2)**2)
    ratio = jack/((a + b)/2).std()
    assert .5 < ((ratio > 2) | (ratio < .5)).mean() < .56
assert .39 < norm.pdf(0) < .4
```

=== quiz | foundations-influence-large | The same t, a hundred times the people
skills: foundations.influence-functions
minutes: 3
level: advanced

Study A has 400 people and t = 3. Study B has 40,000 people and t = 3 as well. In both the pulls are roughly normal. In which study can the smaller share of the people turn the sign of the estimate, if left out by an opponent?

- [ ] In A, because it is small. :: A has few people, but its effect is large against the noise of one person.
- [x] In B, because it is large. :: With the same t, more people mean a smaller effect against the noise of one. This is t over the root of n: 0.15 in A, 0.015 in B.
- [ ] In neither: the same t means the same strength. :: The same t means the same doubt about luck. It says nothing about who carries the result.
- [ ] It cannot be said without the data. :: The exact set needs the data. With pulls of a known shape its size follows from t and n.
hint: Divide t by the root of n for each study.
explain: The opponent needs about 8 % of A and about half of one per cent of B. Large samples make small effects visible, and small effects hang on few.

```python check
from scipy.stats import norm
from scipy.optimize import brentq
share = lambda t, n: norm.sf(brentq(lambda z: norm.pdf(z) - t/n**.5, 0, 10))
assert abs(share(3, 400) - .08) < .003 and abs(share(3, 40000) - .005) < .0005
```

=== numeric | foundations-influence-percent | From logs to per cent
skills: foundations.delta-method
minutes: 4
level: advanced

A wage study in logs finds that a degree is worth $b = 0.40$, with a standard error of 0.05. In per cent that is $100\,(e^{b} - 1) = 49\,\%$. What is the standard error of the 49, in percentage points?

answer: 7.46
tol: 0.15
unit: points
hint: The derivative of 100(eᵇ − 1) is 100 eᵇ.
explain: 100 × e to the power of 0.40, times 0.05, is 7.5 points. The 5 points you read off the logs would be too small.

```python check
import math
assert round(100*(math.exp(.40) - 1)) == 49
answer = 100*math.exp(.40)*.05
```

=== truefalse | foundations-influence-ordinary | Must the few be strange?
skills: foundations.influence-functions
minutes: 2
level: advanced

If leaving out 1 % of the observations turns the sign of an estimate, then those observations are errors or outliers.

answer: false
hint: Look at the row of the table with t = 2 and 10,000 normal observations.
explain: With a small effect in noisy data, perfectly ordinary observations suffice. The set was chosen for its pull, not for being strange.

=== case | foundations-influence-two | Two findings from one experiment
skills: foundations.influence-functions
minutes: 7
level: advanced

You write the summary of the insurance experiment for a ministry. Two findings are on the list. Free care leads to more visits than paying a share. People in good health go more often than people in excellent health.

| Visits a year | Free care against paying | Good against excellent health |
|---|---|---|
| Difference | 1.05 | 0.27 |
| Standard error, counted by family | 0.135 | 0.116 |
| $t$ | 7.8 | 2.3 |
| Years that turn the sign when left out | 2.7 % | 0.4 % |
| Difference of trimmed means | 1.03 | 0.15 |
| Share of years with any visit | 78 % and 64 % | 68 % and 69 % |

step: Which finding do you look at twice?
- [ ] Neither: both are significant at 5 %. :: Significance answers whether luck could explain the difference, not who carries it.
- [ ] Free care: 2.7 % is 552 person-years, far more than the other's 66. :: More are needed to undo it. That is strength, not weakness.
- [x] Health: four years in a thousand decide its sign. :: And as many go at all in both groups. The difference comes from a few heavy users, not from the ordinary year.
explain: The two last rows agree with the row above them. When the trimmed difference is half as large and the share with any visit is the same, the effect sits in the tail.

step: What may the summary say about health?
- [x] The averages differ by 0.27, through a few heavy users. :: The number and where it comes from, in one sentence.
- [ ] People in good health visit more than people in excellent health. :: True of the averages. A reader will take it for the typical person, where nothing differs.
- [ ] There is no difference, once the outliers are removed. :: They are not errors. For a budget the heavy users matter most.
explain: The mean answers what care costs. The trimmed mean answers how a typical year looks. Say which question the ministry asked.

step: The ministry wants to drop everybody with more than 20 visits "to be robust". What do you say?
- [ ] Good: the estimates will then be free of outliers. :: They will be estimates of something else, with the most expensive patients gone.
- [ ] Good, if the standard errors are computed again from what is left. :: The ordinary formula on what is left ignores that the cut was made on the outcome.
- [x] Keep everybody, and print a trimmed mean beside the average. :: One estimate for the budget, one for the typical year, each with its own error.
explain: Cutting on the outcome changes the question in silence. A robust estimate changes it in the open.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import trim_mean
d = sm.datasets.randhie.load_pandas().data
y = d["mdvis"].to_numpy(float)
plan = d[["lncoins", "idp", "lpi", "fmde"]]
family = (plan != plan.shift()).any(axis=1).cumsum().to_numpy()
def by_family(psi, g):
    sums = np.bincount(g, psi)
    return (sums @ sums)**.5/len(psi)
free = ((d["lncoins"] == 0) & (d["idp"] == 0)).to_numpy()
gain = y[free].mean() - y[~free].mean()
e = by_family(np.where(free, (y - y[free].mean())/free.mean(), -(y - y[~free].mean())/(1 - free.mean())), family)
assert abs(gain - 1.05) < .005 and abs(e - .135) < .0005 and abs(gain/e - 7.8) < .06
good = (d["hlthg"] == 1).to_numpy()
best = (d["hlthg"] + d["hlthf"] + d["hlthp"] == 0).to_numpy()
y, g, family = y[good | best], good[good | best], family[good | best]
n, p = len(y), g.mean()
b = y[g].mean() - y[~g].mean()
psi = np.where(g, (y - y[g].mean())/p, -(y - y[~g].mean())/(1 - p))
assert abs(b - .27) < .005 and abs(by_family(psi, family) - .116) < .0005 and abs(b/by_family(psi, family) - 2.3) < .05
o = np.argsort(-psi, kind="stable")
k = next(k for k in range(1, 200) if y[o[k:]][g[o[k:]]].mean() < y[o[k:]][~g[o[k:]]].mean())
assert abs(k - 66) < 2 and abs(k/n - .004) < .0005, (k, n)
assert abs(trim_mean(y[g], .1) - trim_mean(y[~g], .1) - .15) < .005
assert round(100*(y[g] > 0).mean()) == 68 and round(100*(y[~g] > 0).mean()) == 69
```
