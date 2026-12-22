---
course: did
module: did-sensitivity
title: 7 · When trends may not be parallel
summary: Why a clean-looking past is a poor licence, how large a violation your result survives, and two ways to borrow a better change.
---

=== read | did-sensitivity-trap | A clean past is a filter
skills: did.parallel-trends, did.sensitivity-bounds
minutes: 10
level: advanced
figure: did/filter

Here is a thought experiment, run a million times on a computer. A law does nothing at all. The states that pass it drift away from the others anyway, by 0.2 staff a shop each year. Each study watches four years before the law and four after, and its yearly dots have a standard error of 0.57. A drift of 0.2 is hard to see in such dots.

Now be careful, as everybody is. Keep only the studies whose past looks clean: no dot before the law differs significantly from zero. What have you gained?

| Studies | Share | "Effect" in year one | Average of four years | Called significant |
|---|---|---|---|---|
| all of them | 100 % | 0.20 | 0.50 | 20 % |
| past looks clean | 58 % | 0.39 | 0.69 | 30 % |
| past looks bad | 42 % | −0.07 | 0.23 | 6 % |

The truth is 0 in every row. The studies that passed are worse than the average study. The ones that were thrown out are the best of all.

## How luck is made to serve twice

Every dot is measured from the last year before the law. In a drifting world the earlier dots ought to lie below zero. A study passes when they do not, and they do not when the last year before the law happened to lie low. A low yardstick lifts the earlier dots towards zero. It lifts the later ones as well, away from it.

The same luck that hides the drift in the past adds to it after the law.

::: statement What passing the test does to the estimate
Let the gap between the groups in year $t$ be $\gamma t + u_t$, so that they drift apart by $\gamma$ a year. The shocks $u_t$ are independent and normal with variance $\sigma^2$, and the treatment has no effect. Year 0 is the last before it. Let the lead be $l = \text{gap}_{-1} - \text{gap}_0$ and the estimate $e = \text{gap}_1 - \text{gap}_0$. For any rule that looks at $l$ alone,

$$ {#eq:trap}
\E[e \mid \text{pass}] = \gamma + \tfrac{1}{2}\big(\E[l \mid \text{pass}] + \gamma\big).
$$

If $\gamma > 0$ and a study passes when $\abs{l} \le c$, the second term is positive. The studies that pass are more biased than all studies together.
:::

::: proof Half of the luck is shared
Both numbers contain $-u_0$. So $\Cov(l, e) = \sigma^2$ and $\Var(l) = 2\sigma^2$. Then $e - \tfrac{1}{2} l$ has covariance $\sigma^2 - \tfrac{1}{2} \cdot 2\sigma^2 = 0$ with $l$. The two are jointly normal, so they are independent, and nothing you do with $l$ changes the mean of $e - \tfrac{1}{2} l$. That mean is $\gamma + \tfrac{1}{2}\gamma$, because $\E[e] = \gamma$ and $\E[l] = -\gamma$. Add back $\tfrac{1}{2}\E[l \mid \text{pass}]$ and you have [eq:trap].

For the sign, let $z = l + \gamma$, a normal variable with mean 0 and standard deviation $s = \sqrt{2}\,\sigma$. A study passes when $z$ lies between $-c + \gamma$ and $c + \gamma$. The mean of a normal variable cut to an interval from $a$ to $b$ is

$$
s\,\frac{\phi(a/s) - \phi(b/s)}{\Phi(b/s) - \Phi(a/s)}.
$$

Here $\abs{a} < \abs{b}$, because the interval is centred on $\gamma > 0$. The density is higher nearer to zero, so $\phi(a/s) > \phi(b/s)$, and the mean is positive.
:::

The proof names its own limit. The shocks fade: what happens in one year is gone in the next. Suppose instead that shocks last for ever. Then the step before the law and the step after it are independent, and the filter does neither harm nor good. Real shocks lie in between, and so does the damage.

Roth took the standard errors of twelve papers in leading journals and asked what a drift would do to each. The tests often have little power. Take the drift that a paper's test would find half of the time. In nine of the twelve, passing the test makes the bias of the first year's effect larger, in one by 103 %. In the other three it makes it smaller, by 9 to 29 % [@roth2022].

::: pitfall "The pre-trends are insignificant, so parallel trends holds"
A test that fails to find something has not shown that nothing is there. Kahn-Lang and Lang add that parallel trends before the treatment are neither necessary nor sufficient for parallel trends after it [@kahnlang2020]. Two recent proposals turn the burden of proof around. They ask the data to show that a pre-trend is *small*, and call the design unproven otherwise [@dette2024; @bilinski2026].
:::

::: practice Instead of passing a test
- Never drop a study, a control group or a year because of what the test said, without saying so.
- Report how large a drift the test would have found with a probability of 80 %, and compare it with your effect.
- Then do what the next lesson does: ask how much violation the result can bear.
:::

```python check
import numpy as np
from scipy.stats import norm
rng = np.random.default_rng(8)
d, s, n = 0.2, 0.4, 400_000
gap = d*np.arange(-4, 5) + rng.normal(0, s, (n, 9))
dots = gap - gap[:, [4]]
clean = (abs(dots[:, :4]) < 1.96*np.sqrt(2)*s).all(1)
first, mean = dots[:, 5], dots[:, 5:].mean(1)
found = abs(mean) > 1.96*s*np.sqrt(1.25)
def row(k):
    return [round(float(v), 2) for v in (first[k].mean(), mean[k].mean(), found[k].mean())]
assert abs(clean.mean() - 0.58) < 0.006
for k, want in ((clean | ~clean, (0.20, 0.50, 0.20)), (clean, (0.39, 0.69, 0.30)),
                (~clean, (-0.07, 0.23, 0.06))):
    assert np.allclose(row(k), want, atol=0.011), row(k)
assert round(np.sqrt(2)*s, 2) == 0.57
# the formula of the statement, with one lead
l, e = gap[:, 3] - gap[:, 4], first
c = 1.96*np.sqrt(2)*s
a, b, sd = (-c + d)/(np.sqrt(2)*s), (c + d)/(np.sqrt(2)*s), np.sqrt(2)*s
z = sd*(norm.pdf(a) - norm.pdf(b))/(norm.cdf(b) - norm.cdf(a))
assert z > 0 and abs(e[abs(l) <= c].mean() - (d + z/2)) < 0.005
walk = d*np.arange(-4, 5) + rng.normal(0, s, (n, 9)).cumsum(1)
w = walk - walk[:, [4]]
ok = (abs(w[:, :4]) < 1.96*s*np.sqrt(np.arange(4, 0, -1))).all(1)
assert abs(w[ok, 5].mean() - d) < 0.005
```

=== interactive | did-sensitivity-filter | Keep only the clean-looking ones
skills: did.parallel-trends
minutes: 6
level: advanced
param: drift | Drift between the groups, a year | 0 to 0.5 by 0.05 | 0.2
param: noise | Noise of one year | 0.1 to 1 by 0.1 | 0.4
param: leads | Years before the law that are tested | 1 to 6 by 1 | 4
param: memory | How much of a shock is left a year later | 0 to 1 by 0.1 | 0

The law does nothing. Each hill holds the first-year "effects" of thousands of studies: those whose past looked clean, and those that were thrown out. Which hill stands nearer to the truth? Then give the shocks a memory and watch the two hills move together.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(1)
drift, noise = {{drift}}, {{noise}}
leads, memory = int({{leads}}), {{memory}}
studies = 20000

shock = rng.normal(0, noise, (studies, leads + 2))
for t in range(1, leads + 2):
    shock[:, t] += memory*shock[:, t - 1]
# year 0 is the last before the law
year = np.arange(-leads, 2)
gap = drift*year + shock
dots = gap - gap[:, [leads]]
se = (dots - drift*year).std(0)

past, first = dots[:, :leads], dots[:, -1]
clean = (np.abs(past) < 1.96*se[:leads]).all(1)

plt.figure(figsize=(6, 3.7))
wide = 4*se[-1] + drift
bins = np.linspace(-wide, wide, 70)
for group, color, name, height in ((clean, "C1", "past looks clean", 0.95),
                                   (~clean, "C2", "thrown out", 0.85)):
    if group.sum() > 200:
        plt.hist(first[group], bins, density=True, color=color,
                 histtype="stepfilled", alpha=0.55)
        plt.axvline(first[group].mean(), color=color)
        plt.text(0.98, height, name, color=color, ha="right",
                 transform=plt.gca().transAxes)
plt.axvline(0, color="C3", ls=":")
plt.yticks([])
plt.xlabel("first-year effect of a law that does nothing")
said = [f"{clean.mean():.0%} pass the test", f"all {first.mean():.2f}"]
if clean.sum() > 200:
    said.append(f"passed {first[clean].mean():.2f}")
if (~clean).sum() > 200:
    said.append(f"thrown out {first[~clean].mean():.2f}")
print(", ".join(said))
```

With no drift the filter is harmless: it keeps 95 % of the studies with one lead, fewer with more leads, and both hills stand on zero. It does its damage exactly where it was meant to help.

```python check
def hills(drift, noise, leads, memory, n=200000):
    rng = np.random.default_rng(1)
    u = rng.normal(0, noise, (n, leads + 2))
    for t in range(1, leads + 2):
        u[:, t] += memory*u[:, t - 1]
    year = np.arange(-leads, 2)
    dots = drift*year + u
    dots = dots - dots[:, [leads]]
    se = (dots - drift*year).std(0)
    ok = (np.abs(dots[:, :leads]) < 1.96*se[:leads]).all(1)
    return ok.mean(), dots[ok, -1].mean(), dots[~ok, -1].mean()
kept, passed, out = hills(0.2, 0.4, 4, 0)
assert abs(passed - 0.39) < 0.01 and abs(out + 0.07) < 0.01
kept, passed, out = hills(0, 0.4, 1, 0)
assert abs(kept - 0.95) < 0.003 and max(abs(passed), abs(out)) < 0.02
assert hills(0, 0.4, 5, 0)[0] < 0.85
# a memory moves the hills together: apart by 0.46, then 0.27, then 0
apart = [np.diff(hills(0.2, 0.4, 4, m)[1:])[0] for m in (0, 0.5, 1)]
assert apart[0] < apart[1] < -0.1 and abs(apart[2]) < 0.01
```

=== read | did-sensitivity-bounds | How wrong may it be and still stand?
skills: did.sensitivity-bounds
minutes: 11
level: advanced
figure: did/breakdown

"Are the trends parallel?" has no answer you can check. "How far from parallel would they have to be to undo my result?" has one, and the data help to give it.

The idea belongs to a line of work that Rambachan and Roth brought to its present form [@rambachan2023]. The past shows how unruly the gap between the groups is when no law is around. Look at its steps from one year to the next. The largest of them is a measure of the trouble this pair of groups can make. Then suppose that the year of the law was at most $M$ times as bad.

- $M = 0$: in the law's year the groups ran exactly parallel. This is the assumption you have made so far.
- $M = 1$: the law's first year was no wilder than the wildest year before it.
- $M = 2$: it could have been twice as wild.

Take these dots from an event study, and forget sampling noise for a moment.

| Year | −5 | −4 | −3 | −2 | −1 | 0 | 1 |
|---|---|---|---|---|---|---|---|
| Gap, from year 0 | −0.1 | 0.2 | 0.0 | 0.1 | −0.1 | 0 | 0.9 |

The steps before the law are 0.3, −0.2, 0.1, −0.2 and 0.1. The largest is 0.3. With $M = 1$ the effect in year 1 lies between 0.6 and 1.2. It reaches zero only when $M = 3$. That number is the **breakdown value**. To undo the result, the groups must have parted three times as sharply in the law's own year as in their worst year before.

::: example Two jumps of 1967
Try the rule on births per woman. The gap is one country less the average of the other 187, year by year from 1960.

| | Largest step before | Step in 1967 | Breakdown value |
|---|---|---|---|
| Romania, which outlawed abortion | 0.16 | 1.81 | 11 |
| Japan, and [a bonus nobody paid](/lab/difference-in-differences/#did-parallel-trends-01) | 0.51 | 0.48 | 0.95 |

To undo Romania's result, the country must have parted from the others eleven times as sharply as in its worst year. Japan's falls below 1. The year of the Fire Horse stands in its own past, and the rule has seen it.
:::

With noise in the dots the same argument needs care, because the largest step is itself estimated.

::: statement An honest interval for the first year
Let $\beta_t$ be the event-study coefficients, measured from year 0, and $\delta_t$ the gap that would be there without the treatment, with $\delta_0 = 0$. Nobody anticipates, so $\beta_t = \delta_t$ for $t < 0$ and $\beta_1 = \tau_1 + \delta_1$. Assume

$$ {#eq:rm}
\abs{\delta_1 - \delta_0} \le M \max_{s \le 0} \abs{\delta_s - \delta_{s-1}}.
$$

For every earlier step $s$ and both signs, take the usual 95 % interval of $\beta_1 \pm M(\beta_s - \beta_{s-1})$. Let $L$ be the lowest of all lower ends and $U$ the highest of all upper ends. With normal estimates and known standard errors, $L \le \tau_1 \le U$ in at least 95 % of samples.
:::

::: proof Only the worst step matters
Let the true largest step be at $s^*$, and choose the sign that makes $\theta^* = \beta_1 + M\,\abs{\beta_{s^*} - \beta_{s^*-1}}$. By [eq:rm], $\tau_1 = \beta_1 - \delta_1 \le \theta^*$.

$\theta^*$ is one of the combinations in the list. The upper end of its own interval lies above it with probability 97.5 %. $U$ is the highest of all upper ends, so it is at least as high as that one. Hence $\tau_1 \le \theta^* \le U$ with probability at least 97.5 %.

You need not know which step is the largest. The highest end covers it whichever it is. The lower side is the mirror image. The two failures together have probability at most 5 %.
:::

This interval is safe and simple, and longer than it must be. Rambachan and Roth construct sharper ones for the same restriction, for any year after the treatment and for averages. Their package `HonestDiD` computes them in R. They also treat a second kind of restriction, for groups that drift apart smoothly. There the drift may go on after the law, and its slope may bend by no more than $M$ from one year to the next.

::: pitfall What M cannot know
$M$ compares the law's year with the years before. If the law was passed *because* of something that also moves staff, a crash or a boom, then no quiet past tells you about that year. The bound then rests on an $M$ that somebody made up. A long, quiet past is worth much here, and a short, noisy one gives wide intervals. That is as it should be.
:::

::: practice One figure and one sentence
- Draw the interval for $M$ from 0 to 2, and mark where it first touches zero.
- Write the sentence with the breakdown value in it. "Zero is excluded unless the groups parted 1.2 times as sharply in the law's first year as in any year before."
- Then argue about 1.2, with what you know of the place and the year. When there are about as many years before as after, $M = 1$ is a natural benchmark.
:::

```python check
import numpy as np
dots = np.array([-0.1, 0.2, 0.0, 0.1, -0.1, 0.0])
steps = np.diff(dots)
assert np.allclose(steps, [0.3, -0.2, 0.1, -0.2, 0.1])
worst = abs(steps).max()
assert np.isclose(worst, 0.3) and np.isclose(0.9 - worst, 0.6) and np.isclose(0.9 + worst, 1.2)
assert np.isclose(0.9/worst, 3)
import statsmodels.api as sm
d = sm.datasets.fertility.load_pandas().data
d = d[~d["Country Name"].str.contains("small states|members|income")]
births = d.set_index("Country Name")[[str(y) for y in range(1960, 2012)]].dropna()
def rule(place):
    gap = births.loc[place] - births.drop(place).mean()
    step = np.diff(gap[[str(y) for y in range(1960, 1968)]].to_numpy())
    return abs(step[:-1]).max(), step[-1], abs(step[-1])/abs(step[:-1]).max()
assert [round(float(v), 2) for v in rule("Romania")] == [0.16, 1.81, 11.11]
assert [round(float(v), 2) for v in rule("Japan")] == [0.51, 0.48, 0.95]
# coverage at the worst case the assumption allows
rng = np.random.default_rng(3)
def cover(M, runs=4000):
    delta = np.array([0.0, 0.0, 0.3, 0.3, 0.3, 0.3, 0.3 + 0.3*M]) - 0.3
    sd = 0.15
    y = delta + rng.normal(0, sd, (runs, 7))
    first, s = y[:, 6] - y[:, 5], np.diff(y[:, :6], axis=1)
    lo, hi = np.full(runs, np.inf), np.full(runs, -np.inf)
    for j in range(5):
        for sign in (-1, 1):
            # variance of y6 - y5 + sign*M*(y[j+1] - y[j])
            w = np.zeros(7)
            w[6] += 1
            w[5] -= 1
            w[j + 1] += sign*M
            w[j] -= sign*M
            se = sd*np.sqrt((w**2).sum())
            v = first + sign*M*s[:, j]
            lo, hi = np.minimum(lo, v - 1.96*se), np.maximum(hi, v + 1.96*se)
    return ((lo <= 0) & (0 <= hi)).mean()
assert all(cover(M) > 0.94 for M in (0, 0.5, 1, 2))
```

=== code | did-sensitivity-honest | Where does it break?
skills: did.sensitivity-bounds
minutes: 11
level: advanced

Twenty states pass the Sunday law in 2011, twenty never do. You have ten years. The usual interval assumes that the trends are parallel. Let them be a little less parallel, step by step, and find the point where the answer is lost. Guess first: does this result survive $M = 1$?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(6)
year = np.arange(2005, 2015)
law = np.repeat([True, False], 20)
# Shocks fade slowly; the law adds one person a shop from 2011 on.
shock = rng.normal(0, 0.5, (40, 10))
for t in range(1, 10):
    shock[:, t] += 0.3*shock[:, t - 1]
staff = (rng.normal(20, 3, (40, 1)) + 0.2*(year - 2005) + shock
         + 1.0*(law[:, None] & (year >= 2011)))

def did(change):
    # one number a state: difference of two means and its 95 % interval
    a, b = change[law], change[~law]
    est = a.mean() - b.mean()
    se = np.sqrt(a.var(ddof=1)/len(a) + b.var(ddof=1)/len(b))
    return est - 1.96*se, est, est + 1.96*se

# 2011 less 2010, and the five steps before the law
first = staff[:, 6] - staff[:, 5]
steps = np.diff(staff[:, :6], axis=1)

def honest(M):
    # each allowed drift is itself a difference in differences
    ends = [did(first + sign*M*step)
            for step in steps.T for sign in (-1, 1)]
    return min(e[0] for e in ends), max(e[2] for e in ends)

grid = np.arange(0, 2.01, 0.1)
low, high = np.array([honest(M) for M in grid]).T
est = did(first)[1]
print(f"effect in 2011      {est:.2f}")
print(f"largest step before {max(abs(did(s)[1]) for s in steps.T):.2f}")
for M in (0, 0.5, 1, 1.5):
    lo, hi = honest(M)
    print(f"M = {M:<3}  {lo:5.2f} to {hi:.2f}")
breaks = next((M for M in np.arange(0, 6, 0.02) if honest(M)[0] <= 0), 6)
print(f"zero enters at M = {breaks:.2f}")

plt.figure(figsize=(6, 3.7))
plt.vlines(grid, low, high, color="C1", lw=5, alpha=0.45)
plt.axhline(est, color="C1")
plt.axhline(0, color="C3", lw=0.8)
if breaks < 2:
    plt.axvline(breaks, color="C2", ls=":")
    plt.text(breaks + 0.03, high[-1], "breaks here", color="C2", va="top")
plt.xlabel("M, the law's year against the worst year before")
plt.ylabel("effect, staff a shop")
```

At $M = 0$ you see the ordinary interval. It widens with every step you allow, and it widens faster when the past was unruly. Change the first line of the shocks from 0.5 to 0.3, as if each state had more shops in it. The past becomes quieter, the largest step shrinks, and the result survives far more.

The 1.16 is itself an estimate, and a rough one. Draw this world again many times. The breaking point then lies between about 0.95 and 1.6 in half of the samples, and three results in ten do not survive $M = 1$. Print one digit of it, not two.

```python check
assert round(breaks, 2) == 1.16 and honest(1)[0] > 0
def breaking(noise, runs=600):
    # the same world again, all samples at once
    r = np.random.default_rng(2)
    u = r.normal(0, noise, (runs, 40, 10))
    for t in range(1, 10):
        u[..., t] += 0.3*u[..., t - 1]
    f = u[..., 6] - u[..., 5] + law
    s = np.diff(u[..., :6], axis=2)
    parts = []
    for g in (law, ~law):
        a, b = f[:, g], s[:, g]
        a0, b0 = a - a.mean(1, keepdims=True), b - b.mean(1, keepdims=True)
        parts.append((a.mean(1), b.mean(1), (a0**2).sum(1)/380,
                      (b0**2).sum(1)/380, (a0[..., None]*b0).sum(1)/380))
    A, B = parts
    est, step = A[0] - B[0], A[1] - B[1]
    va, vb, cab = (A[i] + B[i] for i in (2, 3, 4))
    out = np.full(runs, 9.0)
    for M in np.arange(6, -0.01, -0.02):
        low = np.inf
        for sign in (-1, 1):
            se = np.sqrt(va[:, None] + M*M*vb + 2*sign*M*cab)
            low = np.minimum(low, (est[:, None] + sign*M*step
                                   - 1.96*se).min(1))
        out[low <= 0] = M
    return out
b = breaking(0.5)
lo, hi = np.quantile(b, [0.25, 0.75])
assert abs(lo - 0.95) < 0.08 and abs(hi - 1.6) < 0.1
assert abs((b < 1).mean() - 0.3) < 0.05
assert np.median(breaking(0.3)) > 2
```

=== read | did-sensitivity-similar | Parallel only among the similar
skills: did.doubly-robust-did
minutes: 11
level: advanced

Six hundred towns decide for themselves whether shops may open on Sundays. Large towns say yes more often. Large towns also grow, and their shops would have hired more people with or without the law. So the towns with the law and the towns without it do not run parallel. But a large town and another large town do, and so do two small ones.

The law truly adds 1.5 staff a shop. Over 40,000 simulated studies the averages are these.

| What is taken from the change of the towns with the law | It says | Truth |
|---|---|---|
| the change of all other towns | 1.94 | 1.50 |
| what a straight line in size predicts, learned from the others | 1.80 | 1.50 |
| the change of the others, weighted to look like them | 1.50 | 1.50 |
| both together: doubly robust | 1.51 | 1.50 |

The second row fails because growth is not a straight line in size here: the largest towns grow out of proportion. The third works because the chance of having the law was modelled well. You will rarely know which of your two models is the good one. The fourth row does not need to know, as long as one of them is.

::: statement Doubly robust difference in differences
Let $x_i$ be known before the treatment. Nobody anticipates the treatment or feels that of others. Assume **conditional parallel trends**: among units with the same $x$, treated and untreated would have changed by the same amount on average. Assume **overlap**: for every $x$ found among the treated there are untreated units too. Let

- $m(x)$ be a model for the average change of untreated units with that $x$;
- $p(x)$ be a model for the probability of treatment;
- $w(x) = \dfrac{p(x)}{1 - p(x)}$, scaled to average 1 over the untreated.

Then

$$ {#eq:dr}
\begin{aligned}
\tau ={}& \E[\Delta y_i - m(x_i) \mid d_i = 1]\\
&- \E[\,w(x_i)\,(\Delta y_i - m(x_i)) \mid d_i = 0\,]
\end{aligned}
$$

equals the ATT if $m$ is right **or** $p$ is right. They need not both be.
:::

::: proof Two chances, one after the other
Let $g(x)$ be the true average change of untreated units with that $x$. Conditional parallel trends says that treated units, untreated, would have changed by $g(x)$ as well. So $\text{ATT} = \E[\Delta y_i - g(x_i) \mid d_i = 1]$.

**If $m = g$.** Among untreated units with any given $x$, the average of $\Delta y_i - m(x_i)$ is zero. So the second line of [eq:dr] is zero, whatever the weights. The first line is the ATT.

**If $p$ is right.** Let $f(x)$ be the density of $x$ among all units. Among the treated it is proportional to $p(x)f(x)$, among the untreated to $(1 - p(x))f(x)$. Their ratio is proportional to $w(x)$. So a weighted average over the untreated is an average over the treated's values of $x$. The second line becomes $\E[g(x_i) - m(x_i) \mid d_i = 1]$. Subtract it from the first line: $m$ cancels, and $\E[\Delta y_i - g(x_i) \mid d_i = 1]$ is left. That is the ATT.
:::

The parts are older than the whole. Heckman, Ichimura and Todd matched on $x$ and compared changes [@heckman1997]. Abadie weighted [@abadie2005]. Sant'Anna and Zhao joined the two, and showed that in large samples no estimator is more precise when both models are right [@santanna2020]. The same construction outside difference in differences is the subject of [Causal Machine Learning](/lab/causal-machine-learning/#causalml-robust-twice).

::: pitfall Do not match on last year's outcome
It feels natural to pick, for each treated state, a control with the same staff last year. Suppose the treated usually have fewer staff. Then the pairs that match are treated states in a good year and controls in a bad one. Next year both go back to their usual level, and the pair reports an effect. Daw and Hatfield show that matching on the level of the outcome creates this bias where the plain comparison had none [@daw2018].
:::

::: practice Which x, and how
- Only what was fixed before the treatment. Anything the law can move is an outcome, not a control.
- Only what explains *changes*. A trait that shifts levels alone is already gone.
- Show overlap: the range of $p(x)$ among the treated and among the untreated. Where the treated have no counterpart, say for which treated you have no answer.
- Use $x$ inside each clean comparison. Adding it as one more regressor to a two-way regression does something else.
:::

```python check
import numpy as np
rng = np.random.default_rng(4)
n, runs = 600, 4000
size = rng.normal(size=(runs, n))
law = rng.random((runs, n)) < 1/(1 + np.exp(0.5 - 0.9*size))
change = (1 + 0.5*size + 0.5*size**2 + 1.5*law
          + rng.normal(size=(runs, n)))
total = lambda z: z.sum(1, keepdims=True)
# a logit for every study at once, by Newton's method
a = b = np.zeros((runs, 1))
for _ in range(8):
    p = 1/(1 + np.exp(-a - b*size))
    v, r = p*(1 - p), law - p
    s0, s1, s2 = total(v), total(v*size), total(v*size**2)
    g0, g1 = total(r), total(r*size)
    a, b = (a + (s2*g0 - s1*g1)/(s0*s2 - s1**2),
            b + (s0*g1 - s1*g0)/(s0*s2 - s1**2))
p = 1/(1 + np.exp(-a - b*size))
no = ~law
mx, my = total(size*no)/total(no), total(change*no)/total(no)
slope = total((size - mx)*(change - my)*no)/total((size - mx)**2*no)
m = my + slope*(size - mx)
w = no*p/(1 - p)
w = w/total(w)
treated = lambda z: total(z*law)/total(law)
says = [treated(change) - my, treated(change - m),
        treated(change) - total(w*change),
        treated(change - m) - total(w*(change - m))]
says = [float(s.mean()) for s in says]
assert np.allclose(says, [1.94, 1.80, 1.50, 1.51], atol=0.015), says
```

=== codechallenge | did-sensitivity-robust | Two models, one estimate
skills: did.doubly-robust-did
minutes: 14
level: advanced

The six hundred towns, one sample of them. `p` is each town's fitted probability of having the law. Fit the change of the towns **without** a law on a constant and `size`, and predict it for every town as `m`. Give those towns the weights `w`, scaled to sum to 1. Then put the estimate together as `robust`.

```python starter
import numpy as np
import statsmodels.api as sm

rng = np.random.default_rng(5)
size = rng.normal(size=600)
law = rng.random(600) < 1/(1 + np.exp(0.5 - 0.9*size))
change = (1 + 0.5*size + 0.5*size**2 + 1.5*law
          + rng.normal(0, 1, 600))
X = sm.add_constant(size)
p = sm.Logit(law.astype(float), X).fit(disp=0).predict()

# one number for each of the 600 towns
m = ...
# one weight for each town without a law, summing to 1
w = ...
robust = ...
```

```python tests
b = np.linalg.lstsq(X[~law], change[~law], rcond=None)[0]
assert np.shape(m) == (600,), "m: predict for all 600 towns"
assert np.allclose(m, X @ b), "m: fit on the towns without a law only"
v = p[~law]/(1 - p[~law])
assert np.shape(w) == v.shape, "w: only towns without a law"
assert np.isclose(np.sum(w), 1), "w: scale the weights to sum to 1"
assert np.allclose(w, v/v.sum()), "w: the odds p/(1 - p)"
rest = change - X @ b
right = rest[law].mean() - (v/v.sum()) @ rest[~law]
assert np.isclose(robust, right), "treated mean less weighted mean of rest"
plain = change[law].mean() - change[~law].mean()
print(f"plain {plain:.2f}, straight line alone {rest[law].mean():.2f}, "
      f"doubly robust {robust:.2f}; the truth is 1.50")
```

```python solution
import numpy as np
import statsmodels.api as sm

rng = np.random.default_rng(5)
size = rng.normal(size=600)
law = rng.random(600) < 1/(1 + np.exp(0.5 - 0.9*size))
change = (1 + 0.5*size + 0.5*size**2 + 1.5*law
          + rng.normal(0, 1, 600))
X = sm.add_constant(size)
p = sm.Logit(law.astype(float), X).fit(disp=0).predict()

m = X @ np.linalg.lstsq(X[~law], change[~law], rcond=None)[0]
w = p[~law]/(1 - p[~law])
w = w/w.sum()
rest = change - m
robust = rest[law].mean() - w @ rest[~law]
```

hint: `np.linalg.lstsq(X[~law], change[~law], rcond=None)[0]` gives two coefficients. Multiply all of `X` by them.
hint: The weight of a town without a law is its odds, `p/(1 - p)`.
hint: Both parts use `change - m`: a plain mean with the law, a weighted mean without.
success: The straight line was the wrong model, and the estimate did not need it to be right.

=== code | did-sensitivity-third | The shops that were always open
skills: did.triple-differences
minutes: 11
level: advanced

Region A gets two things in the same year: the Sunday law and a new motorway. The motorway brings customers to everybody in A. Difference in differences cannot tell the two apart. But petrol stations in both regions were open on Sundays all along, so the law changes nothing for them. What do they know that the shops do not?

```python
import numpy as np

rng = np.random.default_rng(9)
# Change in staff, year after less year before, 150 places of each kind.
law = 2.5
motorway = {"shops": 1.5, "stations": 1.5}
elsewhere = {"shops": 2.0, "stations": 0.5}

def places(kind, region):
    mean = elsewhere[kind]
    if region == "A":
        mean += motorway[kind] + (law if kind == "shops" else 0)
    return rng.normal(mean, 2, 150)

change = {(k, r): places(k, r) for k in elsewhere for r in "AB"}
mean = {key: c.mean() for key, c in change.items()}
error = {key: c.var(ddof=1)/len(c) for key, c in change.items()}

twice = {}
for kind in elsewhere:
    twice[kind] = mean[kind, "A"] - mean[kind, "B"]
    se = np.sqrt(error[kind, "A"] + error[kind, "B"])
    print(f"{kind:9s} difference in differences {twice[kind]:5.2f}"
          f"  (se {se:.2f})")
third = twice["shops"] - twice["stations"]
print(f"third difference {third:18.2f}"
      f"  (se {np.sqrt(sum(error.values())):.2f})")
print(f"the law truly added {law:15.2f}")
```

The stations tell you what region A would have gained in that year anyway. Subtract it, and the law stands alone.

::: statement What a third difference assumes
The law affects one kind of unit and leaves the other kind alone. For the first kind the difference in differences has bias $b_1$, for the second $b_0$. Then

$$
\text{third difference} = \text{ATT} + b_1 - b_0.
$$

It is right exactly when $b_1 = b_0$: whatever happens to region A besides the law happens to both kinds alike. Neither bias has to be zero.
:::

::: proof The last line of module 1, written twice
For each kind, the difference in differences is the effect plus the treated group's own untreated change, less that of the other group. For shops that is $\text{ATT} + b_1$, for stations $0 + b_0$. Subtract.
:::

So a third difference does not need parallel trends twice. Olden and Møen make the point against a common belief: two biased comparisons give an unbiased one if their biases are equal [@olden2022].

Now think about motorways. Who gains more from one, a shoe shop or a petrol station? Set the stations' 1.5 to 3.0 and run it again. On average the third difference is then 1.0: as far below the truth as the plain one was above it. An extra difference is an extra comparison group, and it needs an argument as good as the first.

```python check
assert abs(twice["shops"] - 4.0) < 0.5 and abs(third - 2.5) < 0.7
rng = np.random.default_rng(1)
def average(stations, runs=20000):
    draw = lambda mean: rng.normal(mean, 2/np.sqrt(150), runs)
    shops = draw(2.0 + 1.5 + 2.5) - draw(2.0)
    return shops.mean(), (shops - (draw(0.5 + stations) - draw(0.5))).mean()
plain, honest = average(1.5)
assert abs(plain - 4.0) < 0.01 and abs(honest - 2.5) < 0.01
assert abs(average(3.0)[1] - 1.0) < 0.01
```

The newest work adds two warnings. When parallel trends hold only among the similar, the difference of two adjusted estimates is in general not valid. With several dates, pooling all states that are not yet treated can add a bias of its own. Ortiz-Villavicencio and Sant'Anna give estimators that avoid both [@ortiz2025].

=== quiz | did-sensitivity-passed | The test was passed
skills: did.parallel-trends, did.sensitivity-bounds
minutes: 4
level: advanced

A paper on school meals writes: "None of the three leads is significant (p > 0.25), so the parallel trends assumption is satisfied." The leads are −0.5, −0.4 and −0.2, each with a standard error of 0.45. The effect is 0.6. What is the best comment?

- [ ] Accepted: p above 0.25 is far from any rejection. :: The p-value says that the drift is hard to see with these errors, not that it is small.
- [ ] The leads are all negative, which proves that trends differ. :: They share one yardstick, so their common sign is weak evidence. It proves neither thing.
- [ ] The authors should test at the 10 % level instead. :: A slightly stricter gate has the same flaw: it cannot show that a drift is absent.
- [x] A drift of 0.2 a year fits these leads better. :: It fits better than none. It would explain a third of the effect in the first year, and the test cannot tell it from none. Say what the result can bear.
hint: Which straight line would you draw through the leads and zero?
explain: The question is not whether zero fits the leads, but which harmful drifts fit them as well. Report the result under such a drift.

=== numeric | did-sensitivity-breakdown | How sharply must they part?
skills: did.sensitivity-bounds
minutes: 5
level: advanced

An event study, measured from the last year before the law, has these dots in years −4 to 0: −0.5, −0.1, −0.3, −0.2, 0. The effect in year 1 is 1.0. Ignore sampling noise. What is the breakdown value of M for the first year?

answer: 2.5
tol: 0.01
hint: Find the largest step between neighbouring years up to year 0. The dots are not the steps.
explain: The steps are 0.4, −0.2, 0.1 and 0.2. The largest is 0.4, and 1.0 / 0.4 = 2.5. Dividing by the largest dot, 0.5, is the usual slip: it measures how far the gap has wandered, not how fast it can move.

```python check
import numpy as np
dots = np.array([-0.5, -0.1, -0.3, -0.2, 0.0])
answer = 1.0/abs(np.diff(dots)).max()
```

=== truefalse | did-sensitivity-twice | Twice as many assumptions?
skills: did.triple-differences
minutes: 3
level: advanced

A third difference is valid only if trends are parallel twice: once for the affected units and once for the unaffected ones.

answer: false
hint: What happens when both comparisons are wrong by the same amount?
explain: Both may be wrong. It is enough that they are wrong by the same amount, because the errors then cancel. If you could defend two parallel trends you would not need the third difference at all.

=== case | did-sensitivity-vapes | A tax on flavoured e-cigarettes
skills: did.sensitivity-bounds, did.triple-differences
minutes: 8
level: advanced

Fourteen states tax flavoured e-cigarettes from 2019. A report looks at cigarette smoking among people under 21, in points, against thirty states without the tax. The table shows an event study with standard errors clustered by state.

| Year | 2015 | 2016 | 2017 | 2018 | 2019 | 2020 |
|---|---|---|---|---|---|---|
| Gap, from 2018 | −0.6 | −0.2 | −0.3 | 0 | 1.1 | 1.4 |
| Standard error | (0.5) | (0.4) | (0.4) | | (0.4) | (0.5) |

The report concludes: "The tax pushed young people back to cigarettes. Pre-trends are flat."

step: What does the claim "pre-trends are flat" rest on?
- [ ] On three estimates near zero, none of them with a star. :: They are −0.6, −0.2 and −0.3, as large as half of the effect.
- [ ] On nothing, since leads are always zero by construction. :: Only the base year is zero by construction.
- [x] On errors too wide to show a rise of 0.2 a year. :: A steady rise fits the three dots better than a flat line, and the test cannot say so.
explain: Insignificant is not flat. The gap seems to have closed by about 0.6 in three years before the tax.

step: The largest step before 2019 is 0.4. What does the effect of 1.1 in 2019 bear, before sampling noise?
- [x] A step 2.75 times as large as the worst before. :: 1.1 over 0.4. With noise the figure will be lower, and the report should give it.
- [ ] Nothing: 0.4 is not zero, so the design fails. :: A past with steps is normal. The question is their size against the effect.
- [ ] Any violation of parallel trends, because 1.1 is significant. :: Significance is about sampling noise. A violation of parallel trends does not shrink with the sample.
explain: The breakdown value turns an argument about yes or no into one about how much. A reader who knows these states can judge 2.75.

step: Which extra comparison speaks most directly to the worry that these states were changing anyway?
- [ ] A second control group, drawn from a larger number of states. :: It shares the weakness of the first: other states, with other trends.
- [x] Smoking among people of 40 to 60 in the same states. :: They rarely use flavoured e-cigarettes, and they live through the same campaigns, prices and laws. If smoking rose for them as well, the tax is not the cause.
- [ ] Sales of flavoured e-cigarettes in the fourteen states, month by month. :: They show that the tax worked on e-cigarettes. They say nothing about what cigarettes would have done.
explain: That is a third difference. It needs one argument: that whatever else moved smoking in these states moved it alike at both ages. Say why you believe it, or why not.
