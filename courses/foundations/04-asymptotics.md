---
course: foundations
module: asymptotics
title: 4 · Large samples, and when they begin
summary: The law of large numbers, the central limit theorem, and how to tell whether they have begun to work.
---

=== read | foundations-asymptotics-guide | Is thirty enough?
skills: foundations.central-limit-theorem, foundations.law-large-numbers
minutes: 13
level: applied
figure: foundations/funnel

Everybody has heard the rule: with thirty observations the average is as good as normal, and the usual 95 % interval can be trusted.

Try it where the truth is known. Take 20,190 years of doctor visits from an American experiment [@arondine2013] and pretend that they are everybody. The average is 2.86 visits a year. In half of these years there was one visit or none, in one of them there were 77. Now draw samples, work out for each the interval that every package prints, with Student's $t$, and count how often it holds 2.86.

| Years in the sample | It holds the truth | It lies below | It lies above |
|---|---|---|---|
| 30 | 89.0 % | 10.8 % | 0.2 % |
| 100 | 91.9 % | 7.6 % | 0.5 % |
| 300 | 93.6 % | 5.4 % | 0.9 % |
| 1,000 | 94.5 % | 4.0 % | 1.5 % |
| as promised | 95 % | 2.5 % | 2.5 % |

With thirty, one interval in nine misses, and nearly always in the same direction: care looks cheaper than it is. With a thousand the total looks right, and the two sides are still nearly three to one.

## Two laws about averages

::: statement Where an average goes, and in what shape
Let $x_1, x_2, \dots$ be independent draws from one law with mean $\mu$, and $\bar x$ the average of the first $n$.

**Law of large numbers.** If the mean exists, then $\bar x \pto \mu$: for every distance $a > 0$, the chance that $\bar x$ lies further than $a$ from $\mu$ goes to zero.

**Central limit theorem.** If the variance $\sigma^2$ is finite too, and not zero, then

$$ {#eq:clt}
\frac{\sqrt n\,(\bar x - \mu)}{\sigma} \dto \N(0, 1):
$$

the chance that the left side lies below $x$ goes to $\Phi(x)$, the chance that a standard normal does, for every $x$. The same holds with the standard deviation $s$ of the sample in place of $\sigma$.
:::

The first law says that the average settles. The second says how it is spread on its way: like a normal, with a width of $\sigma/\sqrt n$. Neither of them says that the *data* become normal, and neither names a number like thirty.

::: proof Both, the short way
**Large numbers.** $\E[(\bar x - \mu)^2] = \sigma^2/n$. Every time $\bar x$ lies further than $a$ from $\mu$, the square is at least $a^2$. So the chance of that is at most $\sigma^2/(n a^2)$, which goes to zero. This is Chebyshev's argument. It needs a finite variance; the law itself needs only the mean.

**Central limit.** Put $z = (x - \mu)/\sigma$, with mean 0 and variance 1. Suppose $K(t) = \log \E[e^{tz}]$ exists near zero. Then $K(t) = \tfrac12 t^2 + \tfrac16\gamma\, t^3 + \dots$, where $\gamma = \E[z^3]$ is the **skewness**. For independent draws such functions add. The one that belongs to the left side of [eq:clt] is

$$
n\,K\Big(\frac{t}{\sqrt n}\Big) = \frac{t^2}{2} + \frac{\gamma\,t^3}{6\sqrt n} + \dots \;\to\; \frac{t^2}{2},
$$

which belongs to the standard normal and to no other law. When such functions converge, the laws converge with them. (This is the continuity theorem. Lindeberg's proof needs only the variance.) Since $s$ settles on $\sigma$ by the first law, it may take its place.
:::

The proof shows what is left over on the way: $\gamma/\sqrt n$. Skewness is what the sample size has to fight.

## How far off, and on which side

::: statement The error on each side
Let the data be independent draws from a law with a finite third moment, whose values do not lie on an even grid. Let $\gamma = \E[(x - \mu)^3]/\sigma^3$ be its skewness. For the interval $\bar x \pm 1.96\, s/\sqrt n$, to first order in $1/\sqrt n$,

$$ {#eq:sides}
\begin{aligned}
\P(\text{it lies below } \mu) &\approx 2.5\,\% + 8.5\,\%\cdot\frac{\gamma}{\sqrt n},\\[8pt]
\P(\text{it lies above } \mu) &\approx 2.5\,\% - 8.5\,\%\cdot\frac{\gamma}{\sqrt n}.
\end{aligned}
$$

Student's $t$ in place of 1.96 changes only terms of order $1/n$.
:::

In the sum the two errors cancel. That is why a table that shows only the total can look right long before the sides are.

It is not the lopsided average that does this. If $\sigma$ were known, the heavy side would be the *other* one [@boos2000], by a third as much. The harm comes from $s$. A sample that happens to miss the large values has a low mean *and* a small standard error: it looks cheap, and it looks certain.

(Visits are whole numbers, a grid too fine to matter. Yes and no are a coarse one. There the two sides jump with every $n$, and Wilson's interval is a better choice [@brown2001].)

::: proof One fact, and what follows from it
In samples from a skewed law the mean and the spread move together: $\Cov(\bar x, s^2) = \mu_3/n$, with $\mu_3 = \E[(x-\mu)^3]$. To see it, take $\mu = 0$. Then $s^2$ is the average of the squares $x_i^2$, less a sum of products $x_i x_j$ of two different draws. Multiply by $\bar x$ and take expectations. The average of the squares gives $\mu_3/n$. The products give zero, because a single draw with mean zero is left over in each.

Write $Z = \sqrt n\,(\bar x - \mu)/\sigma$ and $W = s^2/\sigma^2 - 1$. Then $\E[ZW] = \gamma/\sqrt n$, and the statistic is $T = Z\,\sigma/s \approx Z(1 - \tfrac12 W)$. Both $Z$ and $W$ are nearly normal, and for normal variables with mean zero $\E[Z^3W] = 3\,\E[Z^2]\,\E[ZW]$. So

$$
\E[T] \approx -\frac{\gamma}{2\sqrt n}, \qquad \E[T^3] \approx \frac{\gamma}{\sqrt n} - \frac32\cdot\frac{3\gamma}{\sqrt n} = -\frac{7\gamma}{2\sqrt n}.
$$

The skewness of $T$ is $\E[T^3] - 3\,\E[T^2]\,\E[T] \approx -2\gamma/\sqrt n$. A nearly normal variable with mean $m$, variance 1 and skewness $k$ lies below $x$ with chance $\Phi(x) - \phi(x)\,[m + k(x^2-1)/6]$, where $\phi$ is the standard normal density. This is the first step of Edgeworth's expansion. Put both in:

$$
\P(T \le x) \approx \Phi(x) + \frac{\gamma\,(2x^2 + 1)}{6\sqrt n}\,\phi(x).
$$

The interval lies below $\mu$ exactly when $T < -1.96$. There the factor is $8.68 \times 0.0584/6 = 0.085$. At $+1.96$ the same amount is missing on the other side.

With $\sigma$ known, $Z$ alone decides, with $m = 0$ and $k = \gamma/\sqrt n$. At $-1.96$ the chance then *falls*, by $2.84 \times 0.0584/6 = 0.028$ times $\gamma/\sqrt n$.

(These are the first terms, not a bound on what follows them. Hall proves that no more moments are needed than the terms themselves use [@hall1987].)
:::

::: example The number that replaces thirty
Ask that each side be off by no more than about 1 point. Then $8.5\,\gamma/\sqrt n \le 1$, or $n \ge 72\,\gamma^2$. For waiting times that are exponential, $\gamma = 2$: about 290. For the doctor visits, $\gamma = 4.8$: about 1,700. Thirty is the right answer for a skewness of 0.65.
:::

::: pitfall A small sample hides its own skewness
You will want to put the skewness of your sample into the formula. Half of all samples of thirty years show less than 1.9. The truth is 4.8, and thirty numbers cannot show more than 5.2, whatever they are. A sample that lacks the large values does not know it. Take $\gamma$ from a larger study of the same thing if you can.
:::

::: practice What to do with skewed data
1. Look at the largest value and its share of the total. If one person carries a tenth of the sum, the normal limit has not begun.
2. Do not take logarithms to make the picture prettier. The case below shows what that can cost.
3. Use the studentised bootstrap of [module 5](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide). It repairs more than half of the damage.
4. Remember the limit of every method. A law may hide a huge value that one sample in a hundred contains. No finite interval for the mean can keep its 95 % for all such laws. For every sample size there are laws under which the usual test nearly always rejects the truth [@romano2004].
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm, skew, t as student
x = sm.datasets.randhie.load_pandas().data["mdvis"].to_numpy(float)
mu, g = x.mean(), skew(x)
assert abs(mu - 2.86) < .005 and np.median(x) == 1 and x.max() == 77 and abs(g - 4.82) < .01
f = (2*1.96**2 + 1)*norm.pdf(1.96)/6
assert abs(f - .085) < .0005 and abs(2*1.96**2 + 1 - 8.68) < .005 and abs(norm.pdf(1.96) - .0584) < 1e-4
assert abs((8.5)**2 - 72) < .5 and abs(72*4 - 290) < 5 and abs(72*g*g - 1700) < 50 and abs((30/72)**.5 - .65) < .01
rng = np.random.default_rng(1)
def sides(draw, m, n, R, step):
    lo = hi = 0
    c = student.ppf(.975, n - 1)
    for _ in range(R//step):
        s = draw((step, n)); a = s.mean(1); e = c*s.std(1, ddof=1)/n**.5
        lo += (a + e < m).sum(); hi += (a - e > m).sum()
    return lo/R, hi/R
visits = lambda shape: x[rng.integers(0, len(x), shape)]
# the table comes from three million samples and more in each row, drawn in two ways; here fewer
for n, lo, hi, R in [(30, .1075, .0024, 24000), (100, .0757, .0052, 20000), (300, .0543, .0094, 12000), (1000, .0401, .0147, 8000)]:
    a, b = sides(visits, mu, n, R, 1000)
    room = 3.5*(lo/R)**.5
    assert abs(a - lo) < room + .0005 and abs(b - hi) < 3.5*(hi/R)**.5 + .0005, (n, a, b)
a, b = sides(lambda s: rng.exponential(1, s), 1, 290, 20000, 1000)
assert abs(a - .036) < .005 and abs(b - .0165) < .004, (a, b)
k = skew(visits((20000, 30)), axis=1)
assert abs(np.nanmedian(k) - 1.87) < .04, np.nanmedian(k)
top = skew(np.append(1., np.zeros(29)))
assert abs(top - 28/29**.5) < 1e-9 and abs(top - 5.2) < .001
# with sigma known the other side is the heavy one, by a third as much
h = (1.96**2 - 1)*norm.pdf(1.96)/6
assert abs(h - .028) < .0005 and abs(h/f - 1/3) < .01 and abs(1.96**2 - 1 - 2.84) < .005
z = (visits((40000, 100)).mean(1) - mu)/(x.std()/10)
assert (z < -1.96).mean() < .015 and (z > 1.96).mean() > .032
# the covariance of mean and variance, over every sample of three from a small world
w = np.array([0., 1., 1., 5.]); s = np.array(np.meshgrid(w, w, w)).reshape(3, -1)
assert np.isclose(np.mean(s.mean(0)*s.var(0, ddof=1)) - w.mean()*w.var(), np.mean((w - w.mean())**3)/3)
```

=== interactive | foundations-asymptotics-lab | Watch the misses move to one side
skills: foundations.central-limit-theorem
minutes: 6
level: applied
param: skewness | Skewness of the data γ | 0.5 to 6 by 0.5 | 4
param: n | Observations in each study | 10 to 400 by 10 | 30

Four thousand studies of data whose skewness you set. The pile shows the usual $t$ statistic, the line is the normal it should follow. The bright ends are the studies whose 95 % interval misses the truth. On the left it lies below the truth, on the right above.

Before you move anything: which end will be the heavy one, and why? Then give the skewness of 4 all the 400 observations the slider has. Will both ends look alike?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

skewness, n = {{skewness}}, int({{n}})
rng = np.random.default_rng(2)

# a gamma law with mean 1 and the skewness you chose
shape = 4/skewness**2
x = rng.gamma(shape, 1/shape, (4000, n))
t = (x.mean(1) - 1)/(x.std(1, ddof=1)/np.sqrt(n))
below, above = np.mean(t < -1.96), np.mean(t > 1.96)

bins = 1.96*np.arange(-40, 25)/8
plt.figure(figsize=(6, 3.7))
for part, color in [(t, "C1"), (t[abs(t) > 1.96], "C2")]:
    plt.hist(np.maximum(part, bins[0]), bins, histtype="stepfilled",
             color=color, weights=np.full(len(part), 1/len(t)))
z = np.linspace(-5, 5, 200)
plt.plot(z, norm.pdf(z)*(bins[1] - bins[0]), "C3")
plt.xlim(-10, 6)
plt.yticks([])
plt.xlabel("(mean − truth) / standard error")

rule = 8.5*skewness/np.sqrt(n)
print(f"interval below the truth {below:.1%}, above {above:.1%}")
print(f"rule: 2.5% plus and minus {rule:.1f} points")
```

The heavy end is always the left one. Samples that miss the large values have a small mean and a small standard error. Counted in those small standard errors, they lie far below the truth.

Even 400 observations do not make the ends alike. At a skewness of 4 the left end still holds more than 4 %, and the right end about 1 %. The rule asks for 1,150 before each side is within a point of 2.5 %.

The rule is a first step only. Where it takes away more than 2.5 points it cannot be right, but it tells you that you are far from the normal limit.

```python check
def ends(g, m, R=4000):
    a = 4/g**2; y = np.random.default_rng(2).gamma(a, 1/a, (R, m))
    s = (y.mean(1) - 1)/(y.std(1, ddof=1)/np.sqrt(m))
    return np.mean(s < -1.96), np.mean(s > 1.96)
left, right = ends(4, 400)
assert .04 < left < .05 and .008 < right < .015, (left, right)
assert abs((8.5*4)**2 - 1150) < 10
```

=== code | foundations-asymptotics-worked | Cheap and certain
skills: foundations.central-limit-theorem
minutes: 10
level: applied

Why does the interval nearly always miss on the same side? Draw six hundred studies of thirty years each from the doctor visits. Plot every study as one point: its mean across, its standard error upwards. The points whose interval misses the truth are bright.

Where in the cloud do you expect them?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.stats import skew, t as student

d = sm.datasets.randhie.load_pandas().data
everybody = d["mdvis"].to_numpy(float)
truth, skewness = everybody.mean(), skew(everybody)
rng = np.random.default_rng(1)

def draw(n, studies):
    x = rng.choice(everybody, (studies, n))
    mean, se = x.mean(1), x.std(1, ddof=1)/np.sqrt(n)
    reach = student.ppf(.975, n - 1)*se
    return mean, se, mean + reach < truth, mean - reach > truth

print(f"truth {truth:.2f} visits, skewness {skewness:.1f}")
print("   n   below  above   by the rule")
for n in (30, 100, 300, 1000):
    _, _, below, above = draw(n, 3000)
    off = 8.5*skewness/np.sqrt(n)
    print(f"{n:5d} {below.mean():6.1%} {above.mean():6.1%}   "
          f"{2.5 + off:.1f}% and {2.5 - off:.1f}%")

mean, se, below, above = draw(30, 600)
hit = ~(below | above)
plt.figure(figsize=(6, 3.7))
plt.plot(mean[hit], se[hit], "o", color="C3", ms=3, alpha=.5)
plt.plot(mean[~hit], se[~hit], "o", color="C2", ms=4)
plt.axvline(truth, color="C0")
plt.text(truth + .06, se.max(), "truth", color="C0", va="top")
plt.xlabel("mean of thirty years, visits a year")
plt.ylabel("standard error printed with it")
```

Nearly all the bright points sit in one corner: low means with small standard errors. These studies are wrong and do not know it. The studies on the right contain a frequent patient. Many of them are further from the truth, but their standard error is large and their interval reaches back.

The rule is poor at thirty, where it predicts a share below zero. At a thousand rule and count agree to about half a point, and part of that is the noise of 3,000 studies.

```python check
assert below.sum() > 10*above.sum() and above.sum() < 6, (below.sum(), above.sum())
# the corner: every one of them has a low mean and less than the middle standard error
assert mean[below].max() < truth - .5 and se[below].max() < np.median(se)
assert np.mean(abs(mean - truth) > abs(mean[below] - truth).min()) > .25
```

=== codechallenge | foundations-asymptotics-challenge | An average that never settles
skills: foundations.law-large-numbers
minutes: 11
level: applied

An elasticity is a ratio of two changes: how much demand moved, over how much the price moved. When the price may hardly have moved, strange things happen.

Draw 4,000 rows of `n` ratios of two independent standard normals, and average each row. Measure how wide the averages lie by the distance between their quarter points: `middle(averages)`. Do it for `n = 10` and for `n = 1000`, and store the two widths as `few` and `many`.

```python starter
import numpy as np

rng = np.random.default_rng(4)

def middle(a):
    # the distance between the 25 % and the 75 % point
    return ...

def averages(n):
    top = rng.normal(size=(4000, n))
    bottom = rng.normal(size=(4000, n))
    return ...

few = ...
many = ...
```

```python tests
assert middle(np.arange(101.)) == 50, "middle: 75 % point minus 25 % point"
assert np.shape(averages(5)) == (4000,), "one average for each row"
assert 1.8 < few < 2.2, "few: averages of ten ratios"
assert 1.8 < many < 2.2, "many: averages of a thousand ratios"
plain = rng.normal(size=(4000, 1000))
a, b = middle(plain[:, :10].mean(1)), middle(plain.mean(1))
print(f"averages of plain normals: {a:.2f} wide, then {b:.2f}")
print(f"averages of the ratios:    {few:.2f} wide, then {many:.2f}")
```

```python solution
import numpy as np

rng = np.random.default_rng(4)

def middle(a):
    low, high = np.quantile(a, [.25, .75])
    return high - low

def averages(n):
    top = rng.normal(size=(4000, n))
    bottom = rng.normal(size=(4000, n))
    return (top/bottom).mean(axis=1)

few = middle(averages(10))
many = middle(averages(1000))
```

hint: `np.quantile(a, [.25, .75])` gives both points at once.
hint: Divide top by bottom, element by element, and average along the rows with `axis=1`.
success: The ratio has no mean, so there is nothing to settle on. An average of a thousand is as wild as a single draw.

=== case | foundations-asymptotics-case | The budget of a clinic
skills: foundations.central-limit-theorem
minutes: 8
level: applied

A clinic will take over 2,000 patients and wants to know what they will cost. An analyst looks at the bills of 40 of them.

| Bills of 40 patients | |
|---|---|
| Mean | 2,013 |
| Median | 1,000 |
| Standard deviation | 3,567 |
| Largest | 17,450 |
| Skewness | 3.6 |

"The bills are far from normal, so I took logarithms. Now the picture is a bell. Carried back from the logs, a patient costs 903, with a 95 % interval from 592 to 1,377. The budget is 2,000 × 903 = 1.8 million."

step: What is 903 an estimate of?
- [ ] The mean cost, more robustly measured. :: The mean of the sample is more than twice as large, and no error of measurement explains that.
- [x] The geometric mean, a middling patient's cost. :: The exponential of an average log is not the average. For data like these it lies near the median.
- [ ] The cost of a patient once the outliers are removed. :: Nobody was removed. Their logs were averaged with the others.
explain: The logarithm changes the question. For costs that are normal in logs, the mean is the geometric mean times the exponential of half the variance of the logs.

step: Which number does the budget need?
- [x] 2,013 for each patient, about 4.0 million in all. :: A total is the number of patients times the mean, whatever the shape of the law.
- [ ] 1,000 for each patient, because half of them cost less. :: Half of them cost more, and some of them very much more.
- [ ] 903, since its interval is the narrowest. :: A narrow interval around the answer to another question.
explain: Only the mean multiplies up to a total. The analyst's budget would be gone before the summer.

step: The usual interval for the mean is 872 to 3,154. What do you add to it?
- [ ] Nothing: 40 observations are more than 30. :: With a skewness of 3.6 the rule of the lesson asks for about 900.
- [ ] That it should be cut off at the median, since costs cannot be negative. :: The interval is for the mean, and it is above zero as it stands.
- [x] That it lies too low in 7 % of such samples or more. :: The promise is 2.5 %. Add 8.5 × 3.6 over the root of 40, and it is 7.3 %. So small a sample may hide some of the skewness.
explain: One patient carries a fifth of all costs. A sample without such a patient would have looked cheap and certain. Studentise the bootstrap, and plan a reserve.

```python check
import numpy as np
from scipy.stats import skew, t as student
r = np.random.default_rng(1)
c = np.round(np.exp(r.normal(np.log(900), 1.4, 40)), -1)
s, q = c.std(ddof=1), student.ppf(.975, 39)
l = np.log(c); w = q*l.std(ddof=1)/40**.5
assert abs(c.mean() - 2013) < 1 and np.median(c) == 1000 and abs(s - 3567) < 1 and c.max() == 17450
assert abs(skew(c) - 3.6) < .06
assert np.allclose(np.exp([l.mean(), l.mean() - w, l.mean() + w]), [903, 592, 1377], atol=1)
assert np.allclose([c.mean() - q*s/40**.5, c.mean() + q*s/40**.5], [872, 3154], atol=1)
assert abs(2.5 + 8.5*3.55/40**.5 - 7.3) < .1 and .2 < c.max()/c.sum() < .23
assert abs(72*3.55**2 - 900) < 10
```

=== match | foundations-asymptotics-match | Four times the data
skills: foundations.law-large-numbers, foundations.central-limit-theorem
minutes: 6
level: applied

You collect four times as many observations as you had. Not everything gets better, and not everything at the same pace. What becomes of each of these six?

The standard error of an average => It is halved
The standard deviation of the observations => It settles on the spread of the population
The largest value seen so far, in data with a long tail => It keeps growing
The average of ratios that have no mean => It jumps about as far as ever
The share of 95 % intervals that miss, for skewed data => It moves towards 5 %
The error of the largest serial number as a count of the tanks => It falls to about a quarter

```python check
import numpy as np
rng = np.random.default_rng(5)
a, b = rng.exponential(1, (4000, 50)), rng.exponential(1, (4000, 200))
assert abs(b.mean(1).std()/a.mean(1).std() - .5) < .03
assert abs(np.median(b.std(1, ddof=1)) - 1) < .02 and b.max(1).mean() > a.max(1).mean() + 1
miss = lambda x: np.mean(abs(x.mean(1) - 1) > 1.96*x.std(1, ddof=1)/x.shape[1]**.5)
assert miss(a) > miss(b) + .005 > .055, (miss(a), miss(b))
def wide(n):
    ratio = rng.normal(size=(4000, n))/rng.normal(size=(4000, n))
    low, high = np.quantile(ratio.mean(1), [.25, .75])
    return high - low
assert abs(wide(200)/wide(50) - 1) < .15
gap = lambda k: (300 - k)/(k + 1)  # 300 tanks, k captured: truth minus the largest, on average
assert .2 < gap(40)/gap(10) < .3
```

=== quiz | foundations-asymptotics-checkpoint | What becomes normal?
skills: foundations.central-limit-theorem
minutes: 3
level: applied
variant: foundations-asymptotics-checkpoint-v1

A report on 50,000 households says: "With a sample of this size, the central limit theorem tells us that incomes are normal. So 95 % of households lie within two standard deviations of the mean." What is wrong?

- [ ] Fifty thousand is not large enough for so skewed a variable. :: For the average it is plenty. For the incomes themselves no number would do.
- [ ] The incomes must be standardised first. :: Subtracting and dividing moves and stretches a distribution. It does not change its shape.
- [ ] Nothing: the theorem holds for any law with a finite variance. :: It does, for the average. The sentence uses it for the households.
- [x] The average is nearly normal, the incomes are not. :: The theorem speaks about the average over many samples. A larger sample shows the skewed law of incomes more clearly.
hint: The theorem has a hat, or a bar, on its subject.
explain: More data make the histogram look more like the true law, whatever that is. Only averages, and what is built from them, turn into a bell.
