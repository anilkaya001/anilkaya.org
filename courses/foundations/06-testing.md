---
course: foundations
module: testing
title: 6 · Tests, power and false discoveries
summary: What a p-value says, what a small study exaggerates, and how to keep a promise over many tests.
---

=== read | foundations-testing-pvalue | A p-value is a draw, too
skills: foundations.test-power
minutes: 10
level: advanced
figure: foundations-hands/testing

A study reports $p = 0.03$: if nothing were there, a result at least as strong would turn up in 3 studies out of 100. You run it again exactly as it was, with new people. What p-value do you expect this time?

Most readers say something near 0.03. But a p-value is computed from a sample. So it is a draw, like every estimate in this course.

Here is what comes out when the effect is real, in studies of different strength. The **power** of a study is the chance that its p-value falls below 0.05.

| Power | One p-value in ten is below | Half are below | One in ten is above |
|---|---|---|---|
| 5 %, nothing is there | 0.10 | 0.50 | 0.90 |
| 18 % | 0.020 | 0.28 | 0.83 |
| 50 % | 0.0012 | 0.050 | 0.48 |
| 80 % | 0.00004 | 0.005 | 0.13 |

Look at the last row. That is a strong study of a real effect, and one run in ten gives a p-value above 0.13.

## Flat when nothing is there

::: statement The law of a p-value
Let $T$ be a statistic that is large when the data disagree with the null hypothesis, the claim that nothing is there. When the null is true, let its distribution function $F_0$ be continuous, and strictly increasing wherever it lies between 0 and 1. Put $p = 1 - F_0(T)$. If the null is true, then for every $a$ between 0 and 1

$$
\P(p \le a) = a.
$$

If $T$ has another continuous distribution function $F_1$ instead, then

$$ {#eq:power}
\P(p \le a) = 1 - F_1\big(F_0^{-1}(1 - a)\big),
$$

which is the power of the test at level $a$.
:::

::: proof Both lines at once
The p-value is at most $a$ exactly when $F_0(T) \ge 1 - a$. Because $F_0$ is strictly increasing there, that is the same as $T \ge F_0^{-1}(1-a)$. The chance of it is one minus the distribution function of $T$ at that point. If the null is true, the function is $F_0$ and the chance is $1 - (1 - a) = a$. If not, it is $F_1$, and the chance is [eq:power].
:::

So p-values of true nulls are spread evenly: a value between 0.02 and 0.03 is exactly as likely as one between 0.72 and 0.73. Whoever calls $p$ below 0.05 **significant** will do so for 5 % of the true nulls. This share is the **level** of the test. A real effect piles the p-values up near zero, and how steeply is what power measures.

For an estimate $\hat\theta$ that is normal with a known standard error, one number decides everything: $\delta = \theta/\se$, the effect counted in standard errors. The power at 5 % is $\Phi(\delta - 1.96) + \Phi(-\delta - 1.96)$, where $\Phi$ is the standard normal distribution function. An effect of 2.8 standard errors is found 80 % of the time. An effect of 1 standard error is found 17 % of the time.

::: example This study and the next
A study finds an effect with $p = 0.03$, an estimate 2.17 standard errors from zero. Suppose the truth is exactly what it found. The next estimate is then drawn from a normal centred at 2.17, and it is significant with chance $\Phi(2.17 - 1.96) = 0.58$. After $p = 0.05$ the chance is one half. Goodman pointed out in 1992 that it is well below what people expect [@goodman1992].
:::

## What gets through the gate

Now print only what is significant. To pass, an estimate must lie at least 1.96 standard errors from zero. If the true effect is 1 standard error, whatever passes is about twice too large or worse. The gate does not pick true results. It picks lucky ones.

::: statement The significance filter
Let $\hat\theta$ be normal around $\theta > 0$ with a known standard error, $\delta = \theta/\se$ and $c = 1.96$. Write $\phi$ for the standard normal density. The estimates that pass are too large, on average, by the factor

$$ {#eq:filter}
\begin{aligned}
\frac{\E\big[\abs{\hat\theta} \,\big|\, \text{passes}\big]}{\theta} = {}& \frac{\Phi(\delta - c) - \Phi(-\delta - c)}{\text{power}}\\[8pt]
&+ \frac{\phi(\delta - c) + \phi(\delta + c)}{\delta \cdot \text{power}},
\end{aligned}
$$

and the share of them with the wrong sign is $\Phi(-\delta - c)/\text{power}$.
:::

::: proof Two integrals
Put $Z = \hat\theta/\se$, which is normal around $\delta$ with variance 1. Write $z = \delta + (z - \delta)$ and use that $(z-\delta)\,\phi(z-\delta)$ is minus the derivative of $\phi(z-\delta)$:

$$
\int_c^\infty z\,\phi(z-\delta)\,dz = \delta\,\Phi(\delta - c) + \phi(\delta - c).
$$

The estimates that pass on the wrong side add $-\delta\,\Phi(-\delta - c) + \phi(\delta + c)$ to the average of $\abs{Z}$. Add the two, divide by the power to condition on passing, and by $\delta$ to compare with the truth.
:::

| Power | Effect, in standard errors | What passes is too large by | Wrong sign |
|---|---|---|---|
| 80 % | 2.80 | 1.1 times | almost never |
| 50 % | 1.96 | 1.4 times | 1 in 11,000 |
| 18 % | 1.04 | 2.4 times | 1 in 133 |
| 6 % | 0.29 | 8 times | 1 in 5 |

The third row was not picked for effect. Ioannidis, Stanley and Doucouliagos collected 159 literatures in economics and found a median power of 18 % or less. Judged by the well-powered results, most reported effects were too large, typically by a factor of two [@ioannidis2017].

The best journals are no shelter. Eighteen laboratory experiments from two of the leading ones in economics were repeated. The new samples were large enough to find the effect first reported with a power of at least 90 %. Had the first reports been the truth, about sixteen would have passed again. Eleven did, and the new effects were 66 % of the old ones on average [@camerer2016]. Tables mark a significant result with a star. If one knows how much a star helps a result into print, estimates and intervals can be corrected for it [@andrewskasy2019].

::: pitfall "Significant even in a small sample, so it must be strong"
It is the other way round. With a power below one half, every estimate that passes is too large. The smaller the study, the more its stars must exaggerate. Gelman and Carlin ask for both numbers, the exaggeration and the chance of a wrong sign, before a noisy result is believed [@gelman2014].
:::

```python check
import numpy as np
from scipy.stats import norm
from scipy.optimize import brentq
c = norm.ppf(.975)
power = lambda d: norm.cdf(d - c) + norm.cdf(-d - c)
factor = lambda d: (norm.cdf(d-c) - norm.cdf(-d-c))/power(d) + (norm.pdf(d-c) + norm.pdf(d+c))/(d*power(d))
wrong = lambda d: norm.cdf(-d - c)/power(d)
for pw, d0, f0, w0 in [(.8, 2.80, 1.1, None), (.5, 1.96, 1.4, 11000), (.18, 1.04, 2.4, 133), (.06, .29, 8.0, 5)]:
    d = brentq(lambda d: power(d) - pw, 1e-6, 8)
    assert abs(d - d0) < .006, d
    assert abs(factor(d) - f0) < .05, factor(d)
    if w0: assert abs(1/wrong(d)/w0 - 1) < .03, 1/wrong(d)
assert abs(power(1) - .17) < .001 and abs(power(2.8) - .8) < .001
z = norm.isf(.015)
assert abs(z - 2.17) < .001 and abs(norm.cdf(z - c) - .58) < .005
rng = np.random.default_rng(1)
for pw, q in [(.05, (.10, .50, .90)), (.18, (.020, .28, .83)), (.5, (.0012, .050, .48)), (.8, (.00004, .005, .13))]:
    d = 0 if pw == .05 else brentq(lambda d: power(d) - pw, 1e-6, 8)
    e = rng.normal(d, 1, 1_000_000)
    p = 2*norm.sf(abs(e))
    got = np.quantile(p, [.1, .5, .9])
    assert np.allclose(got, q, rtol=.12), (pw, got)
    s = abs(e) > c
    if d: assert abs(abs(e[s]).mean()/d/factor(d) - 1) < .02
assert round(18*.9) == 16
```

=== interactive | foundations-testing-gate | Only what passes gets printed
skills: foundations.test-power
minutes: 6
level: advanced
param: delta | True effect, in standard errors | 0 to 4 by 0.1 | 1
param: level | Level of the test, in % | 0.5 to 10 by 0.5 | 5

Forty thousand honest studies of one effect. The bright part is what a reader of significant results gets to see. Before you move the first slider, guess: at 1 standard error, how much too large is the average printed estimate? Then try a stricter level and see whether it helps.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

rng = np.random.default_rng(6)
delta, level = {{delta}}, {{level}}/100
gate = norm.ppf(1 - level/2)

# each study estimates the same effect with a standard error of 1
estimate = rng.normal(delta, 1, 40000)
printed = estimate[abs(estimate) > gate]

# bins that begin exactly at the two gates
bins = gate*np.arange(-30, 51)/10
plt.figure(figsize=(6, 3.7))
plt.hist(estimate, bins, histtype="stepfilled", color="C3", alpha=.35)
plt.hist(printed, bins, histtype="stepfilled", color="C1",
         label="printed")
plt.axvline(delta, color="C0", label="the truth")
shown = abs(printed).mean()
plt.axvline(shown, color="C2", ls="--", label="average printed size")
plt.legend()
plt.xlim(-4, 7)
plt.yticks([])
plt.xlabel("estimate, in standard errors")

print(f"power {len(printed)/len(estimate):.0%}")
if delta > 0:
    print(f"what is printed is {shown/delta:.1f} times the truth")
    print(f"with the wrong sign: {np.mean(printed < 0):.1%}")
else:
    print("there is no effect: everything that is printed is false")
```

The hill of all studies sits on the truth, so no study did anything wrong. The gate did. At 1 standard error 17 % of the studies pass, and what passes is 2.5 times too large.

A stricter gate does not cure it. At a level of 0.5 % only 4 % pass, and they are 3.2 times too large. What helps is power: a larger sample, a sharper measurement, a stronger treatment.

```python check
def gate_at(d, a):
    c = norm.ppf(1 - a/2); pw = norm.cdf(d - c) + norm.cdf(-d - c)
    return pw, (d*(norm.cdf(d - c) - norm.cdf(-d - c)) + norm.pdf(d - c) + norm.pdf(d + c))/pw/d
for a, pw, f in [(.05, .17, 2.5), (.005, .04, 3.2)]:
    got = gate_at(1, a)
    assert abs(got[0] - pw) < .006 and abs(got[1] - f) < .05, got
assert abs(len(printed)/len(estimate) - .17) < .01 and abs(shown - 2.5) < .05
```

=== read | foundations-testing-many | Twenty tests and no effect
skills: foundations.multiple-testing
minutes: 11
level: advanced

A programme is judged on twenty outcomes and changes none of them. What is the chance that at least one gets a star at 5 %?

With independent tests it is $1 - 0.95^{20} = 64\,\%$. Nobody cheated. A promise about one test says little about twenty.

So decide what the whole table is to promise. There are two good answers.

- **Not one false star.** With a chance of 95 %, nothing you star is false. The chance of even one false star, held at 5 %, is the **family-wise error rate**. It suits a few claims that must each stand alone.
- **Few false stars.** Of all you star, no more than 5 % is false on average. This share is the **false discovery rate**. It suits a long list that somebody will follow up.

Here is a simulated study that asks a thousand questions. In a hundred of them there is an effect, of 3.5 standard errors.

| Rule | True effects found, of 100 | False stars | Share of the stars that is false |
|---|---|---|---|
| every $p$ below 0.05 | 94 | 45 | 32 % |
| Bonferroni at 5 % | 29 | 0.05 | 0.2 % |
| Benjamini–Hochberg at 5 % | 73 | 3.5 | 4.5 % |

::: statement Two rules and what they promise
Test $m$ hypotheses. Of these $m_0$ are truly null, and their p-values are uniform. Sort all $m$ p-values: $p_{(1)} \le \dots \le p_{(m)}$.

**Bonferroni** rejects every hypothesis with $p \le \alpha/m$. The chance of one false rejection or more is at most $\alpha m_0/m$, however the tests depend on each other.

**Benjamini–Hochberg** finds the largest $k$ with

$$ {#eq:bh}
p_{(k)} \le \frac{k}{m}\,q
$$

and rejects the $k$ hypotheses with the smallest p-values. Let the null p-values be independent of each other and of the rest. Then the expected share of false rejections among all rejections is exactly $q\,m_0/m$. An empty list counts as a share of zero.
:::

The first promise is a sum: $m_0$ chances of $\alpha/m$ each. The second goes back to 1995 [@benjamini1995], and the reason is worth seeing once.

::: proof Why the share is q
Let $R$ be the number of rejections. Hypothesis $i$ is rejected exactly when $p_i \le qR/m$. The share of false rejections is therefore a sum over the true nulls:

$$
\sum_{i\ \text{null}} \frac{\ind{p_i \le qR/m}}{\max(R, 1)}.
$$

(The sign $\ind{\cdot}$ is 1 if what stands inside is true, and 0 if not.)

Take one null $i$. Let $R_i$ be the number of rejections after its p-value is replaced by 0. Moving a p-value that is already rejected down to 0 changes no other decision, so $R = R_i$ whenever $i$ is rejected. And $p_i \le qR_i/m$ happens only when $i$ is rejected, for then $R_i$ p-values, its own among them, lie below that line. So $R$ may be replaced by $R_i$ in the whole term.

Now $R_i$ depends on the other p-values only, and $p_i$ is uniform and independent of them. Given the others, the term has mean

$$
\frac{1}{R_i}\,\P\big(p_i \le q R_i/m\big) = \frac{1}{R_i}\cdot\frac{q R_i}{m} = \frac{q}{m}.
$$

There are $m_0$ such terms, so the sum is $q\,m_0/m$.
:::

The first promise can be had for less. **Holm's rule** compares the smallest p-value with $\alpha/m$, the next with $\alpha/(m-1)$ and so on, and stops at the first that fails [@holm1979]. It stars everything that Bonferroni stars, and often more, under the same promise.

::: proof Why Holm may ask for less
Follow the sorted list down to the first p-value that belongs to a true null. All those before it are false nulls, at most $m - m_0$ of them. So at least $m_0$ hypotheses are left, and the line at this place is $\alpha/m_0$ or lower. A false star therefore needs one of the $m_0$ null p-values at or below $\alpha/m_0$. These chances add up to $\alpha$ at most, however the tests depend on each other.
:::

## When the tests lean on each other

Outcomes of one study are rarely independent. Benjamini and Hochberg's rule still keeps its promise under a common kind of positive dependence. With a smaller $q$ it keeps it under any dependence at all [@benjamini2001].

::: proof The price of any dependence
Cut the interval from 0 to $q$ into $m$ steps of length $q/m$. If the p-value of a null falls into step $j$, it can only be rejected when $R \ge j$, so its term is at most $1/j$. A uniform p-value falls into each step with chance $q/m$. The term has a mean of at most

$$
\frac{q}{m}\Big(1 + \frac12 + \dots + \frac1m\Big),
$$

and nothing about dependence was used. Divide $q$ by the bracket first, and the promise holds. For 20 tests the bracket is 3.6, for 1,000 it is 7.5.
:::

::: pitfall False stars come in flocks
The promise is about the average study, not about yours. Take a thousand tests with nothing in any of them and a correlation of one half between them. At 5 % the rule stars something in only 2.5 % of the studies. When it does, it stars fewer than ten in half of the cases, and nearly four hundred or more in one case of ten.
:::

Both forms of the rule are at work next door. The [Moves page](/flows/moves/) of Flows tests hundreds of shares every day, by the rule of 1995. The [Market page](/flows/market/) asks of every pair of shares whether the two move together once the market is taken out. Such pairs overlap, so there the price of any dependence is paid.

::: practice Choose the promise first
- Three claims a decision hangs on: Holm's rule.
- A long list to be followed up: Benjamini–Hochberg, with $q$ named in the text.
- Outcomes that move together: a rule that resamples whole people and so learns the dependence [@romanowolf2005]. The next lesson does it in one line.
:::

```python check
import numpy as np
from scipy.stats import norm
rng = np.random.default_rng(2)
assert abs(1 - .95**20 - .64) < .005
h = lambda m: sum(1/j for j in range(1, m + 1))
assert abs(h(20) - 3.6) < .05 and abs(h(1000) - 7.5) < .05
def bh(p, q):
    s = np.sort(p, axis=1); m = p.shape[1]
    ok = s <= q*np.arange(1, m + 1)/m
    k = np.where(ok.any(1), m - ok[:, ::-1].argmax(1), 0)
    cut = np.where(k > 0, s[np.arange(len(s)), np.maximum(k, 1) - 1], -1)
    return p <= cut[:, None]
z = rng.normal(size=(600, 1000)); z[:, :100] += 3.5
p = 2*norm.sf(abs(z))
for reject, want in [(p <= .05, (94, 45, .32)), (p <= .05/1000, (29, .045, .0015)), (bh(p, .05), (73, 3.5, .045))]:
    t, f = reject[:, :100].sum(1), reject[:, 100:].sum(1)
    got = (t.mean(), f.mean(), (f/np.maximum(1, t + f)).mean())
    assert abs(got[0] - want[0]) < 1 and abs(got[1] - want[1]) < max(.4, .02) and abs(got[2] - want[2]) < .006, got
# 120,000 such studies elsewhere: a star in 2.50 %; of these half have at most 8 or 9, one in ten 386 or more
c = rng.normal(size=(6000, 1))
stars = []
for a in range(0, 6000, 500):
    e = np.sqrt(.5)*c[a:a+500] + np.sqrt(.5)*rng.normal(size=(500, 1000))
    stars.append(bh(2*norm.sf(abs(e)), .05).sum(1))
stars = np.concatenate(stars); flock = stars[stars > 0]
assert abs((stars > 0).mean() - .025) < .006, (stars > 0).mean()
assert np.median(flock) < 25 and 220 < np.quantile(flock, .9) < 560, np.quantile(flock, [.5, .9])
# Holm: all that Bonferroni stars and no more false stars than promised, with dependent tests
e = np.sqrt(.5)*rng.normal(size=(20000, 1)) + np.sqrt(.5)*rng.normal(size=(20000, 10)); e[:, :4] += 3
p = 2*norm.sf(abs(e)); order = p.argsort(1); s = np.take_along_axis(p, order, 1)
keep = np.cumprod(s <= .05/np.arange(10, 0, -1), axis=1).astype(bool); holm = np.empty_like(keep); np.put_along_axis(holm, order, keep, 1)
assert (holm >= (p <= .005)).all() and holm.sum() > (p <= .005).sum() and holm[:, 4:].any(1).mean() < .05
```

=== code | foundations-testing-search | Nothing is there, and still a star
skills: foundations.multiple-testing, foundations.test-power
minutes: 12
level: advanced

Do pupils do better where fewer of them share a teacher? Take 303 Californian school districts and shuffle the number of pupils for each teacher, so that every district gets the number of another. Now nothing is there: you made sure of it.

Let one analyst look for it. There are two outcomes, the number itself or its logarithm, and eight reasonable ways to choose the districts. That is 32 correlations, and each of them alone keeps its 5 %. How often will at least one of the 32 have a star?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.stats import t as student

# 303 Californian school districts in 1998
d = sm.datasets.star98.load_pandas().data
pupils = (d["NABOVE"] + d["NBELOW"]).to_numpy()
# two outcomes: share above the median in maths, share preparing
# for college; and the pupils for each teacher
maths = d["NABOVE"].to_numpy()/pupils
courses = d["PCTAF"].to_numpy()
size = d["PTRATIO"].to_numpy()

# shuffle the pupils a teacher 1,000 times: what is found is luck
rng = np.random.default_rng(1)
luck = np.array([rng.permutation(size) for _ in range(1000)]).T

poor = d["LOWINC"].to_numpy() > d["LOWINC"].median()
senior = d["AVYRSEXP"].to_numpy() > d["AVYRSEXP"].median()
large = pupils > np.median(pupils)
samples = [pupils > 0, pupils < pupils.max(),
           poor, ~poor, senior, ~senior, large, ~large]

def p_values(y, x):
    # the correlation of y with every shuffled column of x
    y, x = (y - y.mean())/y.std(), (x - x.mean(0))/x.std(0)
    n = len(y)
    r = y @ x/n
    return 2*student.sf(abs(r)*np.sqrt((n - 2)/(1 - r**2)), n - 2)

tried = np.array([p_values(y[s], x[s]) for s in samples
                  for y in (maths, courses)
                  for x in (luck, np.log(luck))])
best = tried.min(axis=0)

print(f"star in the first correlation  {np.mean(tried[0] < .05):.0%}")
print(f"star in the best of {len(tried)}         {np.mean(best < .05):.0%}")
print(f"best p-value, half the time below  {np.median(best):.2f}")
print(f"best p-value, 5% of the time below {np.quantile(best, .05):.4f}")

plt.figure(figsize=(6, 3.7))
steps, each = np.arange(0, 1.01, .05), np.full(1000, .1)
plt.hist(best, steps, weights=each, histtype="stepfilled",
         color="C1", alpha=.75, label="best of 32")
plt.hist(tried[0], steps, weights=each, histtype="step", lw=2,
         color="C0", label="the first alone")
plt.legend()
plt.xlim(0, 1)
plt.xlabel("p-value printed when nothing is there")
plt.ylabel("studies in 100")
```

One p-value alone is spread evenly, as the first lesson promised, with about 5 % of the studies on each step. The analyst who tries all 32 and shows the best puts 40 % on the first one. Nothing was invented, and each choice could be defended in a seminar.

Independent tries would have given $1 - 0.95^{32} = 81\,\%$. These 32 share their districts, so they are fewer than they look: 40 % is what ten would give.

**A search can be paid for, if every try is on the list.** The shuffles name the price. In 5 % of them the best of the 32 falls below 0.0046 (twenty thousand shuffles say 0.0042). That is the honest line for this analyst. Bonferroni would ask for $0.05/32 = 0.0016$, because it knows nothing of what the tries share. For tries that nobody wrote down there is no line at all. That is why the choice belongs before the data.

Searches leave traces in print. Among more than 21,000 published tests in economics they are strongest where instruments are used [@brodeur2020].

Real analysts differ in the same way without searching. Twenty-nine teams were given one data set on red cards in football and one question. Twenty found a significant effect and nine did not [@silberzahn2018].

```python check
assert len(tried) == 32 and .36 < np.mean(best < .05) < .45
assert .03 < np.mean(tried[0] < .05) < .07
assert abs(1 - .95**32 - .81) < .005 and abs(1 - .95**10 - .40) < .005
# 20,000 shuffles elsewhere: 0.0042; a thousand of them give 0.003 to 0.005
assert .0028 < np.quantile(best, .05) < .0055 and abs(.05/32 - .0016) < 1e-4
```

=== codechallenge | foundations-testing-rule | Write Benjamini and Hochberg's rule
skills: foundations.multiple-testing
minutes: 12
level: advanced

A training scheme was measured on twelve outcomes. Write `bh(p, q)`: it takes p-values in any order and returns an array of `True` and `False`, in the same order, that says which are rejected. Then store in `stars` what it says for the twelve at $q = 0.05$, and in `careful` what Bonferroni says at 5 %.

```python starter
import numpy as np

p = np.array([.0180, .4800, .0010, .0310, .0150, .2100,
              .0070, .9100, .0460, .0200, .3500, .0390])

def bh(p, q):
    m = len(p)
    order = np.argsort(p)
    # what the sorted values must stay below
    line = q*np.arange(1, m + 1)/m
    ...

stars = ...
careful = ...
```

```python tests
assert callable(bh) and bh(p, .05) is not None, "bh returns nothing yet"
got = np.asarray(bh(p, .05))
assert got.shape == p.shape and got.dtype == bool, "return True or False"
assert got.sum() != 2, "do not stop at the first failure: one passes later"
right = np.isin(p, [.0010, .0070, .0150, .0180, .0200])
assert np.array_equal(got, right), "reject the five smallest, in place"
rng = np.random.default_rng(5)
for _ in range(200):
    x = rng.random(rng.integers(1, 30))**2
    k = max([0] + [j for j in range(1, len(x) + 1)
                   if (x <= .2*j/len(x)).sum() >= j])
    want = x <= .2*k/len(x)
    assert np.array_equal(np.asarray(bh(x, .2)), want), "not on every list"
assert np.array_equal(stars, right), "stars: the twelve at q = 0.05"
assert np.array_equal(careful, p <= .05/12), "careful: p at most 0.05/12"
print(f"below 0.05: {(p < .05).sum()} of 12 outcomes.")
print(f"Benjamini-Hochberg keeps {stars.sum()}, Bonferroni {careful.sum()}")
```

```python solution
import numpy as np

p = np.array([.0180, .4800, .0010, .0310, .0150, .2100,
              .0070, .9100, .0460, .0200, .3500, .0390])

def bh(p, q):
    m = len(p)
    order = np.argsort(p)
    line = q*np.arange(1, m + 1)/m
    below = np.nonzero(p[order] <= line)[0]
    keep = np.zeros(m, dtype=bool)
    if len(below):
        keep[order[:below[-1] + 1]] = True
    return keep

stars = bh(p, .05)
careful = p <= .05/len(p)
```

hint: Sort first: `p[order] <= line` says for each rank whether it lies under the line.
hint: Find the last rank that lies under the line. Everything up to it is rejected, even a value that lies above.
hint: `keep[order[:k]] = True` puts the first k ranks back into the old order.
success: The third and fourth values lie above their own line and are kept, because the fifth lies below its own.

=== read | foundations-testing-practice | Promises made before looking
skills: foundations.test-power, foundations.multiple-testing
minutes: 9
level: advanced

You have a budget for 400 people and an idea. When is the time to think about power? Before the first of them is asked. Afterwards there is nothing left to choose.

One number is enough to plan with.

::: statement The smallest effect a study can find
Let an estimate be normal with standard error $\se$, and test at 5 %. An effect is found with a power of 80 % when it is as large as

$$ {#eq:mde}
(1.96 + 0.84)\,\se = 2.8\,\se .
$$

Compare the means of two groups of $n$ people each, with standard deviation $\sigma$ in both. Then $\se = \sigma\sqrt{2/n}$, and an effect $\theta$ needs

$$
n = 2\,\Big(\frac{2.8\,\sigma}{\theta}\Big)^2 \approx 16\,\frac{\sigma^2}{\theta^2} \quad\text{people in each group.}
$$
:::

::: proof Where 2.8 comes from
The estimate passes when it exceeds $1.96\,\se$. Its distance from the truth is a normal draw, and that draw is above $-0.84\,\se$ in 80 % of studies. So the truth must lie $0.84\,\se$ above the gate. The chance of passing on the wrong side is about one in a million and is left out. For two groups the variances add: $\sigma^2/n + \sigma^2/n$.
:::

The **power curve** draws the chance of a star against the true effect. It runs from 5 % at no effect through 17 % at 1 standard error and 52 % at 2 to 98 % at 4. Draw it before the study, with the effects you would care about marked on it.

::: example Four hundred people
Two groups of 200, and a test score with a standard deviation of 1. The standard error is $\sqrt{2/200} = 0.10$, so the study can find an effect of 0.28. If a good programme moves scores by 0.10, that is 1 standard error, and the power is 17 %. To find it you need 1,600 people in each group. The price grows with the square: half the effect costs four times the people.
:::

## What to promise

1. **One main question.** Name the outcome, the sample and the test in a file with a date, before the data arrive. Everything else is exploration, and may be called so.
2. **The number of looks.** Suppose you test after every tenth person and stop at the first $p$ below 0.05. With twenty looks a true null is then rejected in 25 % of studies. The effect of repeated looks was worked out in 1969 [@armitage1969]. Fix the sample, or spend the 5 % over the looks by a plan.
3. **The family.** Say which tests belong together, and which promise covers them.

::: pitfall "Not significant, so there is no effect"
A null result from a study with 17 % power is the most likely result whether or not the effect exists. Report the interval. If the study above finds 0.10, its interval runs from −0.10 to 0.30. It rules out a harm beyond 0.10 and a gain beyond 0.30. No effect and a useful gain of 0.10 both remain. An interval that lies inside the range of effects too small to matter is a finding.
:::

## What is still argued about

**The line itself.** One large group of authors proposed to move it from 0.05 to 0.005 for claims of new discoveries [@benjamin2018]. Another answered that each study should justify the level it uses [@lakens2018]. A third would drop the line and read $p$ as one piece of evidence among several [@mcshane2019]. A plan written in advance helps under all three.

**Evidence you may add to.** A p-value is spoiled when you look and then collect more. An *e-value* is not. It is built like the winnings of a fair bet against the null, so it may be multiplied from one study to the next [@grunwald2024]. It costs some power, and software for everyday problems is young.

**The analyst as a source of noise.** Two published results were worked out again, each by seven researchers on their own. No two of them reported the same sample size. Their estimates varied three to four times as much as their standard errors said [@huntingtonklein2021]. In finance, 164 teams tested the same hypotheses on the same data. The spread between them was sizeable, and they had expected less of it [@menkveld2024]. No standard error in this course contains that part.

::: practice The sentence in the paper
"We test three outcomes named in the plan of 4 March and control the family-wise error rate at 5 % with Holm's rule. With 1,600 people a group the study finds an effect of 0.10 standard deviations with a power of 80 %. The other fourteen outcomes are exploratory; for them we report the false discovery rate."
:::

```python check
import numpy as np
from scipy.stats import norm
assert abs(norm.ppf(.8) - .84) < .005 and abs(2*2.8**2 - 16) < .4
se = np.sqrt(2/200)
assert abs(se - .10) < 1e-12 and abs(2.8*se - .28) < 1e-9 and abs(1.96*se - .20) < .005
assert abs(norm.sf(1.96 - 1) + norm.cdf(-1.96 - 1) - .17) < .001
assert abs(16/.1**2 - 1600) < 1e-6
assert norm.cdf(-2.8 - 1.96) < 1.2e-6
rng = np.random.default_rng(4)
hits = 0
for _ in range(20):
    s = rng.normal(size=(5000, 20)).cumsum(1)/np.sqrt(np.arange(1, 21))
    hits += (abs(s) > norm.ppf(.975)).any(1).mean()/20
assert abs(hits - .25) < .006, hits
```

=== quiz | foundations-testing-again | The same study, once more
skills: foundations.test-power
minutes: 3
level: advanced

A trial finds that text messages raise vaccination, with p = 0.05. Suppose the true effect is exactly the estimate. You repeat the trial with the same number of new people. What is the chance that it is significant at 5 % again?

- [ ] 95 % :: That is one minus the level. It speaks about studies of a true null, not about this effect.
- [ ] 80 % :: That would need an effect of 2.8 standard errors, and this one is 1.96.
- [x] 50 % :: The new estimate is centred exactly on the gate, so it lands above it half of the time.
- [ ] 5 % :: That is the chance when there is no effect at all.
hint: Where is the centre of the new estimate, and where is the gate?
explain: An estimate with p = 0.05 lies on the gate. If it is also the truth, new estimates fall on either side equally often.

=== numeric | foundations-testing-true | How many of the discoveries are false?
skills: foundations.test-power, foundations.multiple-testing
minutes: 4
level: advanced

A foundation tests 200 ideas. One idea in ten really works. Each test has a level of 5 % and a power of 50 %. Of the ideas that come out significant, what share does not work? Answer in %.

answer: 47.4
tol: 0.6
unit: %
hint: How many ideas work, how many do not, and how many of each pass?
explain: Of 180 ideas that do not work 9 pass; of 20 that do, 10 pass. So 9 of 19 discoveries are false. It is the sick and the healthy of module 1 again.

```python check
false = 180*.05
true = 20*.5
answer = 100*false/(false + true)
```

=== multi | foundations-testing-keeps | Which promises are kept?
skills: foundations.multiple-testing
minutes: 4
level: advanced

Nothing is there in any of these studies. In which of them is the chance of printing a star still 5 % or less? Choose every one.

- [ ] An analyst tests each Friday and stops at the first p below 0.05. :: With ten Fridays the chance is about 19 %.
- [x] Ten outcomes, each compared with 0.005. :: Bonferroni: ten chances of 0.5 % add to 5 % at most, whatever the dependence.
- [x] One outcome, named in advance, in a sample of 30 with normal errors. :: A small sample has little power, but the t test keeps its level.
- [ ] Ten outcomes, of which the most striking is reported with its ordinary p. :: The smallest of ten p-values falls below 0.05 far more often than one of them does.
- [x] Ten independent outcomes, judged by Benjamini and Hochberg's rule at 5 %. :: When every null is true, any star is false, so the false share is the chance of a star.
hint: How many chances was luck given, and did the rule count them?
explain: The level is lost through chances that nobody counts: looks, outcomes, choices. When all nulls are true, both of the rules hold the chance of any star at 5 %.

```python check
import numpy as np
rng = np.random.default_rng(3)
s = rng.normal(size=(200000, 10)).cumsum(1)/np.sqrt(np.arange(1, 11))
assert abs((abs(s) > 1.96).any(1).mean() - .19) < .006
```

=== case | foundations-testing-breakfast | One star among twenty
skills: foundations.multiple-testing, foundations.test-power
minutes: 7
level: advanced

Sixty schools drew lots, and half of them got free breakfast for a year. The plan named one main outcome: days of attendance. The report opens with this sentence: "Free breakfast improves reading (p = 0.012)." Its table has twenty rows, and these are five of them.

| Outcome | Effect, in standard deviations | Standard error | p |
|---|---|---|---|
| Reading | 0.15 | 0.06 | 0.012 |
| Attendance (the main outcome) | 0.09 | 0.06 | 0.13 |
| Maths | 0.03 | 0.06 | 0.62 |
| Behaviour, by teachers | 0.08 | 0.07 | 0.25 |
| Body weight | −0.02 | 0.05 | 0.69 |

step: Nothing works, say, and the twenty tests are independent. How often is the smallest p-value 0.012 or less?
- [ ] In about 1 % of studies :: That is the chance for one outcome chosen before looking.
- [x] In about 21 % of studies :: One minus 0.988 to the power of 20 is 0.21.
- [ ] In about 64 % of studies :: That is the chance of a p-value below 0.05 among twenty.
explain: The best of twenty has a different law from a single p-value. One study in five produces such a star out of nothing.

step: Which result should the report open with?
- [ ] Reading, with a Bonferroni correction, because it is the strongest. :: Corrected for twenty tests its p is 0.24, and it was chosen after looking.
- [ ] None: the study found nothing. :: The interval holds no effect and a sizeable one. That is not the same as nothing.
- [x] Attendance: 0.09, with an interval from −0.03 to 0.21. :: It was named first, and its interval says what the study knows.
explain: The plan decided what is confirmation. Reading may follow, labelled as exploration, with the number of outcomes beside it.

step: The school board asks whether reading really improves by 0.15. What do you answer?
- [ ] Yes, since the lots were drawn fairly. :: Fair lots make the comparison honest. They do not undo the choice of the best row.
- [ ] No, the true effect is zero. :: One uncertain result cannot show that either.
- [x] Probably by less, if at all. :: It is the largest of twenty, and small studies exaggerate what passes. Both push the printed number up.
explain: A second study with reading as its one named outcome would settle it. Its sample should be planned for an effect smaller than 0.15.

```python check
assert abs(1 - .988**20 - .21) < .006
assert abs(.012*20 - .24) < 1e-12
from scipy.stats import norm
for e, s, p in [(.15, .06, .012), (.09, .06, .13), (.03, .06, .62), (.08, .07, .25), (-.02, .05, .69)]:
    assert abs(2*norm.sf(abs(e)/s) - p) < .006, (e, 2*norm.sf(abs(e)/s))
assert round(.09 - 1.96*.06, 2) == -.03 and round(.09 + 1.96*.06, 2) == .21
```
