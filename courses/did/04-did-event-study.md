---
course: did
module: did-event-study
title: 4 · Event studies
summary: A dot for every year, before the law and after it. All dots are measured from one year, and that one choice decides what the picture seems to say. What a quiet past can prove, and what it cannot.
---

=== read | did-event-study-01 | Five out of five
skills: did.event-study
minutes: 12
level: applied
figure: did/leads

An event study shows the gap between two groups year by year, before the law and after it. In the study on your desk five dots stand before the law, and all five lie above zero. Each interval holds zero. But five of five? Five coins fall on one side together once in sixteen throws. The referee writes: a clear pre-trend.

With nothing wrong at all, this happens **one time in three**.

The dots are not five coins. Every one of them is measured from the same year, the last before the law. If that one year came out low by chance, all the others look high together.

::: statement One yardstick for all dots
Let $\text{gap}_t$ be the treated group's average in period $t$ less that of the comparison group. Run the two-way fixed-effects regression with a dummy for "treated, in period $t$" for every $t$ but the base period $b$. The coefficients are the dots, and

$$ {#eq:dot}
\hat\beta_t = \text{gap}_t - \text{gap}_b.
$$

Suppose that nothing happens, and that the gaps are independent draws from one continuous distribution with variance $v$. Then each dot has variance $2v$, and two dots correlate at $\tfrac12$. All $k$ dots lie on the same side of zero with probability

$$ {#eq:side}
\frac{2}{k + 1}.
$$
:::

::: proof The lowest of k + 1
The regression has one free coefficient for every group in every period. So it meets all group averages exactly, as in [module 2](/lab/difference-in-differences/#did-2x2-01). What it attaches to period $t$ is A's change from $b$ to $t$ less B's change. That is $\text{gap}_t - \text{gap}_b$, a difference in differences.

Two dots share $-\text{gap}_b$ and nothing else. Their covariance is $\Var(\text{gap}_b) = v$, and their correlation $v/2v$.

All dots lie above zero when the base's gap is the smallest of the $k + 1$ gaps, and below zero when it is the largest. Any of $k + 1$ equal draws is as likely as the next to be the smallest. So each of the two events has probability $1/(k + 1)$.
:::

For five dots this is 2/6. It is more when shocks last. With half of a shock left after a year it is 39 %, and with shocks that never fade 49 %.

::: example The same shops, another yardstick
The picture beside the text measures region A less region B from quarter 6, the last before the law. The second row measures the same shops from quarter 3.

| Quarter | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 12 |
|---|---|---|---|---|---|---|---|---|---|
| from quarter 6 | 0.2 | 0.1 | −0.3 | 0.2 | 0.0 | 0 | 1.4 | 2.3 | 3.5 |
| from quarter 3 | 0.5 | 0.4 | 0 | 0.6 | 0.3 | 0.3 | 1.7 | 2.6 | 3.8 |

Quarter 3 happened to be low. Measured from it, all five other early quarters lie above zero. Not one shop has changed.
:::

A new base lifts or lowers all dots by the same amount. **The shape of the picture belongs to the data. The zero belongs to whoever chose the base.**

## Read the shape

- Level before the law, a step or a climb after it: that is what a law does.
- One straight line through the date of the law: growth that was there already.
- One deep point just before the law: the bad year of [module 3](/lab/difference-in-differences/#did-parallel-trends-01). Then the usual base is the worst one there is.

## Which base?

The last year before the law is the custom. If shocks fade within a year, the average of $m$ early years is a steadier yardstick. A dot after the law then has variance $v(1 + 1/m)$ instead of $2v$. If shocks last, distant years say little about the year of the law, and the last one is best.

The base is drawn without an interval. Its gap is no better known than the others. By definition it is measured from itself, and its error sits inside every other dot.

::: practice Under the figure
- Name the base, and say whether it is one year or an average.
- Say which unit the errors are clustered by. It should be the unit that got the law.
- Do not count dots above zero. Look for a slope, and look hard at the last year before the law.
:::

```python check
import numpy as np
A = np.array([19.7475, 20.8375, 19.98, 21.41, 21.955, 21.34,
              23.065, 25.075, 24.9325, 26.5725, 27.6175, 27.0075])
B = np.array([14.485, 15.6975, 15.235, 16.1, 16.91, 16.27,
              16.6275, 17.71, 17.3425, 18.265, 19.195, 18.435])
d = A - B
pick = [0, 1, 2, 3, 4, 5, 6, 7, 11]
assert np.allclose(np.round(d - d[5], 1)[pick], [.2, .1, -.3, .2, 0, 0, 1.4, 2.3, 3.5])
assert np.allclose(np.round(d - d[2], 1)[pick], [.5, .4, 0, .6, .3, .3, 1.7, 2.6, 3.8])
rng = np.random.default_rng(1)
def side(r, n=200000):
    e = rng.normal(size=(n, 6))
    u = e.copy()
    for t in range(1, 6):
        u[:, t] = r*u[:, t - 1] + np.sqrt(1 - r*r)*e[:, t]
    if r == 1:
        u = e.cumsum(1)
    k = u[:, :5] - u[:, 5:]
    return ((k > 0).all(1) | (k < 0).all(1)).mean(), np.corrcoef(k.T)[0, 1]
assert abs(side(0)[0] - 1/3) < .005 and abs(side(0)[1] - .5) < .01
assert abs(side(0.5)[0] - .39) < .006 and abs(side(1)[0] - 63/128) < .006
# the regression gives each gap less the base's gap, for any panel
y = rng.normal(size=(30, 6)).cumsum(1)
law = np.arange(30) < 12
D = [np.outer(law, np.arange(6) == t)*1.0 for t in range(6) if t != 3]
X = np.column_stack([np.kron(np.eye(30), np.ones((6, 1))),
                     np.kron(np.ones((30, 1)), np.eye(6)[:, 1:])] + [q.ravel() for q in D])
g = y[law].mean(0) - y[~law].mean(0)
assert np.allclose(np.linalg.lstsq(X, y.ravel(), rcond=None)[0][-5:],
                   np.delete(g - g[3], 3))
```

=== read | did-event-study-02 | What a quiet past can prove
skills: did.event-study
minutes: 12
level: applied
figure: did/placebo

The picture beside the text puts the past to a hard test. It pretends that the law came earlier, before quarter 2, 3, 4, 5 or 6. For that it uses only the six quarters before the real law. The five false laws change staff by −0.2, −0.2, 0.1, −0.1 and 0.0. The true date gives 2.7.

Does that prove that the two regions would have stayed in step? Suppose that region A had a drift of its own, 0.1 staff a quarter. Go back to the five early dots of the last lesson, each with an error of about 0.36. All five intervals would still hold zero in **55 of 100** samples.

And a drift does not stop at the law. This one adds 0.35 to the average of the six later dots, which are measured from quarter 6. It adds 0.6 to the 2.7 of this picture, which is measured from all six early quarters.

A quiet past is evidence. For three reasons it is weaker than it looks.

**It is about the past.** The leads ask whether trends *were* parallel. Of the four ways to part in [module 3](/lab/difference-in-differences/#did-parallel-trends-01) they can show old growth and a bad year. They are silent about a second event that began with the law, and about people who moved because of it. A crooked past can sink a design. A quiet one cannot certify it. In 2026 Ghanem, Sant'Anna and Wüthrich showed that the leads can be uninformative even when nothing breaks. What they say about the future depends on how the treated were chosen [@ghanem2026].

**Small drifts hide in wide intervals.** "The interval holds zero" is one sentence, and "the drift is zero" is another. The same interval holds many other drifts. Say how large the largest of them is, and what it would add to the effect.

**People see laws coming.** If shops hire as soon as the law is announced, the base quarter already holds a part $a$ of the effect. Every dot after the law is then too low by $a$. Every dot before the announcement shows $-a$. Put the base before the announcement.

## Eleven dots, one claim

Five leads and six lags are eleven intervals. Each of them misses its truth in 5 % of samples. But a reader looks at all eleven at once, and [many looks](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many) find something by chance alone.

::: statement A band for the whole path
Let $K$ dots be jointly normal around their true values $\beta_t$, with known standard errors. Let $c$ be the number that $\max_t |\hat\beta_t - \beta_t|/\se_t$ exceeds with probability 5 %. Then all intervals $\hat\beta_t \pm c\,\se_t$ hold their true values together with probability 95 %, and

$$ {#eq:band}
1.96 \le c \le z_{1 - 0.025/K},
$$

where $z_p$ is the $p$ quantile of the standard normal distribution.
:::

::: proof One number for the worst dot
All intervals hold their true values exactly when the largest of the $K$ standardised errors does not exceed $c$. By the choice of $c$ that has probability 95 %.

The largest is at least as large as the first alone, which exceeds 1.96 in 5 % of samples. So $c$ is at least 1.96. And the chance that any of $K$ errors exceeds a number is at most the sum of $K$ chances. At $z_{1 - 0.025/K}$ each chance is $0.05/K$, so the sum is 5 %, and $c$ need not be larger.
:::

For eleven independent years measured from one base, $c$ is 2.74. The simple bound on the right of [eq:band] is 2.84. With the usual 1.96, all eleven intervals are right together in only 70 % of samples. And of five leads with nothing wrong, at least one is "significant" in 18 % of samples.

The number $c$ is easy to find: draw errors with the estimated correlations many times, and take the 95 % quantile of the worst. With few places draw them from Student's $t$, or the band is too short. This band is narrower than the common alternatives [@montielolea2019]. For more on how to draw such pictures see [@freyaldenhoven2021].

::: pitfall Several dates in one regression
All of this holds for a law with one date. If states adopt in different years, the regression mixes them. It can then draw a pre-trend where there is none. [Module 6](/lab/difference-in-differences/#did-modern-leads) shows one, and the repair.
:::

::: practice Three sentences about the leads
- Draw two intervals on each dot: the usual one, and the band for the whole path.
- Write down the largest drift that the leads do not exclude, the far end of the interval of their slope. Say what it adds to the effect.
- Write down what the leads cannot see: what else began that year, and who moved.

Do not drop a design because one lead has a star, or keep it because none has. [Module 7](/lab/difference-in-differences/#did-sensitivity-trap) shows what that filter does to the results that pass it.
:::

```python check
import numpy as np
from scipy.stats import norm
from scipy.integrate import quad
from scipy.optimize import brentq
A = np.array([19.7475, 20.8375, 19.98, 21.41, 21.955, 21.34,
              23.065, 25.075, 24.9325, 26.5725, 27.6175, 27.0075])
B = np.array([14.485, 15.6975, 15.235, 16.1, 16.91, 16.27,
              16.6275, 17.71, 17.3425, 18.265, 19.195, 18.435])
d = A - B
false = [d[k:6].mean() - d[:k].mean() for k in range(1, 6)]
assert np.allclose(np.round(false, 1), [-.2, -.2, .1, -.1, 0])
assert round(d[6:].mean() - d[:6].mean(), 1) == 2.7
rng = np.random.default_rng(5)
x = rng.normal(0, 0.36/np.sqrt(2), (200000, 6)) + 0.1*np.arange(6)
quiet = (np.abs(x[:, :5] - x[:, 5:]) < 1.96*0.36).all(1).mean()
assert abs(quiet - 0.55) < 0.01 and np.isclose(0.1*np.arange(1, 7).mean(), 0.35)
drift = 0.1*np.arange(1, 13)
assert np.isclose(drift[6:].mean() - drift[:6].mean(), 0.6)
def inside(k, c):
    s = c*np.sqrt(2)
    return quad(lambda b: norm.pdf(b)*(norm.cdf(b + s) - norm.cdf(b - s))**k, -9, 9)[0]
assert round(brentq(lambda c: inside(11, c) - .95, 1.9, 4), 2) == 2.74
assert round(norm.ppf(1 - .025/11), 2) == 2.84
assert round(inside(11, 1.96), 2) == 0.70 and round(1 - inside(5, 1.96), 2) == 0.18
```

=== code | did-event-study-03 | An event study by hand
skills: did.event-study
minutes: 11
level: applied

Forty states, twelve years. Twenty states pass the law in 2007, and it adds 0.3 staff a shop in every year that follows. The dots need no regression: one row a state, every year less the base year, and two averages. The code then asks how far the *worst* of eleven dots strays by chance. Before you run it: how much longer must the intervals be than for one dot alone?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import t as student

base = 2006
rng = np.random.default_rng(6)
years = np.arange(2001, 2013)
law = np.arange(40) < 20
gain = 0.3*np.clip(years - 2006, 0, None)
staff = (rng.normal(20, 4, 40)[:, None] + 0.4*(years - 2001)
         + np.outer(law, gain) + rng.normal(0, 0.6, (40, 12)))

# one row a state: every year less the base year
z = (staff - staff[:, years == base])[:, years != base]
when = years[years != base]
dot = z[law].mean(0) - z[~law].mean(0)
V = np.cov(z[law].T)/20 + np.cov(z[~law].T)/20
se = np.sqrt(np.diag(V))

# The largest of eleven errors, drawn with their correlations. Forty
# states less two averages: a t with 38 degrees of freedom.
R = V/np.outer(se, se)
draw = rng.multivariate_normal(np.zeros(11), R, 40000)
draw = draw/np.sqrt(rng.chisquare(38, (40000, 1))/38)
one = student.ppf(0.975, 38)
path = np.quantile(np.abs(draw).max(1), 0.95)
print(f"one dot: {one:.2f} errors    the whole path: {path:.2f} errors")

truth = gain[years != base] - gain[years == base]
print("year    dot   truth   one dot         whole path")
for y, b, s, true in zip(when, dot, se, truth):
    print(f"{y}  {b:+.2f}   {true:+.2f}"
          f"   {b - one*s:+.2f} to {b + one*s:+.2f}"
          f"  {b - path*s:+.2f} to {b + path*s:+.2f}")

plt.figure(figsize=(6, 3.8))
plt.axhline(0, color="C3", lw=1)
plt.axvline(2006.5, color="C3", ls=":")
plt.plot(years, gain - gain[years == base], color="C3", ls="--")
plt.errorbar(when, dot, path*se, fmt="none", ecolor="C0", lw=1)
plt.errorbar(when, dot, one*se, fmt="o", color="C1", lw=4)
plt.plot(base, 0, "s", color="C2", ms=9)
plt.text(2006.4, plt.ylim()[1]*0.93, "before the law", color="C3",
         ha="right")
plt.xlabel("thick: one dot at a time; thin: the whole path")
plt.ylabel("effect, staff a shop")
```

The thin intervals are about 1.4 times as long as the thick ones. That is the price of looking at eleven dots. The 2.74 of the lesson took the standard errors as known. Here they are learned from forty states, so both intervals use Student's $t$ and are a little longer. The dashed line is the truth, which only a simulation can show.

Now put `base = 2003`. Every dot moves up by 0.22, and the dashed line stays where it is. Nothing about the law has changed. 2003 was a low year by chance, and now that chance sits in every dot.

```python check
import statsmodels.formula.api as smf
import pandas as pd
assert 2.7 < path < 3.0 and round(one, 2) == 2.02
i, t = np.indices(staff.shape)
f = pd.DataFrame(dict(y=staff.ravel(), s=i.ravel(), t=years[t.ravel()]))
for y in when:
    f[f"d{y}"] = (law[f.s]*(f.t == y))*1.0
m = smf.ols("y ~ C(s) + C(t) + " + " + ".join(f"d{y}" for y in when), f).fit()
assert np.allclose(m.params[[f"d{y}" for y in when]], dot)
assert round(dot[when == 2003][0], 2) == -0.22 and gain[years == 2003] == 0
inside = np.abs(dot - truth) < path*se
assert inside.all()
```

=== interactive | did-event-study-04 | Slide the yardstick
skills: did.event-study
minutes: 8
level: applied
param: base | Base year, counted from the law | -6 to -1 by 1 | -1
param: drift | A's own growth a year | 0 to 0.2 by 0.05 | 0
param: draw | Draw another sample | 1 to 30 by 1 | 12

The law adds 0.3 a year from year 0 on, and nothing else is going on. Yet all five early dots lie above zero. Slide the base back by a single year and count again. What does not change? Then give region A a drift of its own.

```python
import numpy as np
import matplotlib.pyplot as plt

base, drift, draw = int({{base}}), {{drift}}, int({{draw}})

t = np.arange(-6, 6)
noise = np.random.default_rng(draw).normal(0, 0.25, 12)
gap = noise + drift*t + 0.3*np.clip(t + 1, 0, None)
dot = gap - gap[t == base]
half = 1.96*0.25*np.sqrt(2)
early = (t < 0) & (t != base)

plt.figure(figsize=(6, 3.8))
plt.axhline(0, color="C3", lw=1)
plt.axvline(-0.5, color="C3", ls=":")
for part, colour in ((early, "C0"), (t >= 0, "C1")):
    plt.errorbar(t[part], dot[part], half, fmt="o", color=colour)
plt.plot(base, 0, "s", color="C2", ms=10, label="base year")
slope, start = np.polyfit(t[t < 0], dot[t < 0], 1)
line = np.array([-6, 5])
plt.plot(line, start + slope*line, color="C3", ls="--", lw=1,
         label="slope of the early years")
plt.ylim(-2.8, 5.6)
plt.xlabel("years since the law")
plt.ylabel("A less B, against the base year")
plt.legend()
print(f"early dots above zero: {(dot[early] > 0).sum()} of 5")
print(f"slope of the early years: {slope:+.2f} a year")
```

One year back, and all five lie *below* zero. The base lifts or lowers the whole picture, and the count jumps with it. In 12 of the 30 samples behind the last slider the five dots start out on one side. The slope of the early years, the dashed line, does not depend on the base at all. A drift shows there, whatever you measure from.

```python check
def early_dots(draw, base):
    g = np.random.default_rng(draw).normal(0, 0.25, 12)[:6]
    d = np.delete(g - g[base + 6], base + 6)
    return (d > 0).sum()
assert early_dots(12, -1) == 5 and early_dots(12, -2) == 0
assert sum(early_dots(s, -1) in (0, 5) for s in range(1, 31)) == 12
slopes = [np.polyfit(np.arange(-6, 0), gap[:6] - gap[b], 1)[0] for b in range(6)]
assert np.allclose(slopes, slopes[0])
```

=== quiz | did-event-study-05 | The referee counts dots
skills: did.event-study
minutes: 4
level: applied

A law with one date. Five dots stand before it, measured from the last year before. All five lie above zero, all five intervals hold zero, and they show no slope. The referee writes: "Five of five is a clear pre-trend." What do you answer?

- [ ] That one chance in sixteen is too small, so the referee is right. :: One in sixteen is for five separate coins. These five share one base year.
- [ ] That dots before the law do not matter. :: They are the only test of the past there is. This one gives no alarm.
- [x] That one low base year lifts all five together. :: With nothing wrong this happens one time in three. The missing slope is the better evidence.
- [ ] That you will measure from another year, so that the dots spread around zero. :: That repairs the look of the picture and nothing else. The shape stays as it was.
hint: What do the five dots have in common?
explain: The dots are differences from one common year, so they correlate at one half even if the years are independent. Counting sides treats them as five coins. A slope would be news, because no choice of base can make one.

=== quiz | did-event-study-06 | Four pasts
skills: did.event-study
minutes: 4
level: applied

Four designs, each with five dots before the law, from five years before to one year before the base. The standard error of a dot is 0.3. Which past worries you most?

- [x] −1.0, −0.8, −0.6, −0.4, −0.2 :: A straight climb into the law. If it goes on, it adds another 0.2 with every year after the law.
- [ ] 0.4, 0.5, 0.3, 0.4, 0.4 :: All high, but level: the base year was probably a little low. After the law the same 0.4 sits in every dot.
- [ ] 0.3, −0.4, 0.1, −0.2, 0.2 :: This is what noise looks like. Its size is that of the standard error.
- [ ] 0.1, −0.1, 0.0, 0.1, 0.0 :: As quiet as a past can be. It still says nothing about what else began with the law.
hint: Look for a shape that would go on after the law without the law.
explain: A slope is the one shape that carries itself into the years after. A shift of all dots comes from the base, and scatter comes from noise. Only the three earliest dots of the climb are significant one by one, which is why the eye should follow the line and not the stars.

=== quiz | did-event-study-07 | Everybody knew
skills: did.event-study
minutes: 4
level: applied

A tax on new buildings is announced in March and starts in January. Builders hurry: from April to December they start far more houses than usual. A study measures from the last quarter before January. What does it find after January?

- [ ] The true effect, because the tax only starts in January. :: The base quarter is swollen by houses that were brought forward.
- [x] A fall that is larger than the tax's lasting effect. :: The base quarter is far above normal, so everything after it looks low.
- [ ] A fall that is too small. :: That would need a base quarter below normal.
- [ ] No effect, since the hurry and the later fall cancel. :: They cancel only if both are inside the window. The hurry is in the base.
hint: Was the last quarter of the year a normal one?
explain: The base already answers to the announcement. All dots after January are too low by what was brought forward, and all dots before March lie below zero too. Measure from before March, and show the hurry as part of the effect.

=== multi | did-event-study-08 | What the picture says
skills: did.event-study
minutes: 5
level: applied

One law, one date, one group that never gets it. Select all that are true of the event-study plot.

- [x] Each dot is a difference in differences between its year and the base year. :: The regression only repeats this for every year at once.
- [x] Another base year moves all dots by the same amount. :: The move is the difference between the two base years' gaps.
- [ ] The base year has no interval because its gap is known exactly. :: It is as noisy as any other. Its error sits in all the other dots.
- [ ] If every early interval holds zero, the trends after the law are parallel. :: Early years test early years. Small drifts pass, and new events cannot be seen.
- [x] For 95 % certainty about the whole path, the intervals must be longer. :: For eleven dots about 2.7 standard errors instead of 1.96.
hint: Is the sentence about arithmetic, about noise, or about a world nobody saw?
explain: The first two are arithmetic and hold in every sample. The fifth is about looking at many dots at once. The two false ones share one mistake: they take a convention or a quiet past for knowledge.
