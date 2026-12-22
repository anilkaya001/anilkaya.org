---
course: did
module: did-parallel-trends
title: 3 · Parallel trends
summary: The method borrows somebody else's change. This module asks when that change could have been yours, why a bad year is the worst year to measure from, and why "parallel" means nothing until a scale is chosen.
---

=== read | did-parallel-trends-01 | The bonus that was never paid
skills: did.parallel-trends
minutes: 12
level: core
figure: did/step

In 1966 births per woman in Japan fell from 2.14 to 1.58. Suppose that a worried government had paid a baby bonus from January 1967. In 1967 births are back at 2.02. Set against the change of the other 187 countries, difference in differences finds an effect of **+0.48 births per woman**. Of all 188 countries only Romania moved more that year.

There was no such bonus. 1966 was the year of the Fire Horse, which comes round every sixty years: 2026 is another. A girl born in it was held to be unlucky [@kaku1975]. Many couples waited a year.

Measure from 1965 instead, and the bonus did nothing: −0.03.

The arithmetic is right both times. What fails is the loan. The method lends Japan the change of the others. After a year of the Fire Horse, Japan's own change was going to be a different one, bonus or no bonus. **Parallel trends** is the claim that it was not. The claim is about a world that did not happen, so no table of this world can confirm it.

The picture beside the text shows what can be checked. For six quarters regions A and B walk in step. Their levels differ, and that is allowed. A past in step is a reason to trust the loan. It is not the loan.

## Four ways to part

How might A have moved differently from B without the law? The answers come in four kinds.

| Without the law, A … | In the years before | The estimate |
|---|---|---|
| was growing faster all along | the gap already opens | counts old growth as effect |
| was coming out of a bad year | one deep point just before the law | counts a recovery as effect |
| was hit by something else at the same time | nothing to see | adds the other thing to the law |
| would have had other people in it | nothing to see | counts new faces as change |

Japan shows the first two at once. Measured from 1963 the bonus "adds" 0.17, because births there had been creeping up against the other countries for years.

Two of the four leave no trace before the law. No test of the past will ever find them.

## The bad year, exactly

The second kind deserves a formula, because laws are often answers. A training course takes people who have just lost income. A speed camera goes where people have just been hurt. In the study of training this is called Ashenfelter's dip [@abadie2005].

::: statement A base year chosen for being bad
Let a place stray from its own path by $u_t$. These strays are jointly normal, with mean zero and the same variance in every year. Two years that lie $j$ apart correlate at $\rho^j$, with $0 \le \rho < 1$. A law that does nothing goes to places chosen by one bad year and nothing else. In that year they stood $D$ below their paths on average. The comparison places are on their paths on average. Measured from $k$ years before the bad year to $h$ years after it, difference in differences shows on average

$$ {#eq:dip}
D\,(\rho^k - \rho^h).
$$
:::

::: proof Pulled back from both sides
Take two jointly normal variables with mean zero, equal variances and correlation $r$. Given one of them, the other is $r$ times as large on average. So places that average $-D$ in the bad year are expected at $-D\rho^h$ after $h$ years. The same holds backwards, because the choice looked at the bad year alone: $k$ years earlier they are expected at $-D\rho^k$. Their expected change is $D\rho^k - D\rho^h$, plus the common path. The comparison places change by the common path alone, and it drops out.
:::

::: example Where to stand
With $\rho = 0.6$ the false effect, as a share of the dip $D$, is

| Years after the bad year | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| measured from the bad year itself | 0.40 | 0.64 | 0.78 | 0.87 |
| measured from three years before it | −0.38 | −0.14 | 0 | 0.09 |

From the bad year itself, a law that does nothing looks like a success that keeps growing. From three years earlier the same law looks like harm that heals. The error is zero where the two ends lie equally far from the bad year. Measuring as far back as ahead is a known remedy [@chabeferret2015], if the dip passes and nothing else differs. Japan is the case $\rho = 0$: one year, and gone the next.
:::

## Who decided, and why then?

So the case for parallel trends is not a picture. It is a story about a decision. If the laws of a state are purposeful acts, wrote Besley and Case, the forces behind them must be found and held fixed [@besley2000]. Newer work makes this exact: which ways of choosing the treated fit with parallel trends depends on how long shocks last [@ghanem2022].

::: practice Write the paragraph before the plot
- Who decided, when, and what had they just seen? If the answer is a bad year, do not measure from that year.
- Move the base year by one and by three. An effect that hangs on one year is about that year.
- Name what else began at the same time. Look for it in an outcome that the law cannot touch.
- Check who is in the groups before and after. If people can move, follow the people and not the place. Where they cannot be followed, [bounds](/lab/experiments-discontinuities-synthetic-control/#design-experiment-leavers) are what is left.

If trends are parallel only among places that resemble each other, [module 7](/lab/difference-in-differences/#did-sensitivity-similar) compares those.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.fertility.load_pandas().data
d = d[~d["Country Name"].str.contains("small states|members|income")]
b = d.set_index("Country Name")[[str(y) for y in range(1960, 2012)]].dropna()
S = len(b)
japan = [round(b.loc["Japan", y], 2) for y in ("1965", "1966", "1967")]
assert S == 188 and japan == [2.14, 1.58, 2.02]
def effect(a, z):
    c = b[z] - b[a]
    return c - (c.sum() - c)/(S - 1)
e = effect("1966", "1967")
assert round(e["Japan"], 2) == 0.48
assert list(e.abs().sort_values().index[-2:]) == ["Japan", "Romania"]
assert round(effect("1965", "1967")["Japan"], 2) == -0.03
assert round(effect("1963", "1967")["Japan"], 2) == 0.17
assert effect("1960", "1965")["Japan"] > 0.2
false = lambda k, h, r=0.6: r**k - r**h
assert np.allclose(np.round([false(0, h) for h in (1, 2, 3, 4)], 2), [.40, .64, .78, .87])
assert np.allclose(np.round([false(3, h) for h in (1, 2, 3, 4)], 2), [-.38, -.14, 0, .09])
rng = np.random.default_rng(3)
u = np.empty((400000, 8))
u[:, 0] = rng.normal(size=len(u))
for t in range(1, 8):
    u[:, t] = 0.6*u[:, t - 1] + 0.8*rng.normal(size=len(u))
low = u[:, 3] < -1  # any choice that looks at this year alone
D = -u[low, 3].mean()
for k, h in ((0, 1), (0, 3), (3, 1), (3, 3), (2, 4)):
    got = (u[low, 3 + h] - u[low, 3 - k]).mean()/D
    assert abs(got - false(k, h)) < 0.02, (k, h, got)
```

=== read | did-parallel-trends-02 | One table, two signs
skills: did.parallel-trends
minutes: 12
level: applied

Imagine a programme for smaller families in 1965. It goes to the 126 countries that had more than 5.5 births per woman in 1960, and not to the other 62. Here is what births really did by 1995.

| | 1965 | 1995 | Change | In per cent |
|---|---|---|---|---|
| 126 countries with the programme | 6.56 | 4.50 | −2.06 | −31 |
| 62 countries without | 3.09 | 1.81 | −1.28 | −41 |

Count births, and the programme worked. The difference in differences is −0.78, with a $t$ of −5.0. Count per cent, and it did harm. Take each country's own change in logs: it averages −0.44 with the programme and −0.54 without. The difference is +0.10, with a $t$ of 2.4. The same countries, the same years, and two significant results of opposite sign.

What would 6.56 have become? Borrow the others' change in births, and it is 5.28. Borrow their change in per cent, and it is 3.84. What happened, 4.50, lies between the two. So one loan calls it a success and the other a failure.

**Parallel needs a scale.** Two groups that start at different heights cannot walk in step on both, unless they stand still.

::: statement In step on two scales
Let every place in A stand at $a$ before the law and every place in B at $b$. Without the law, let both change by $c$. Let $g$ be a strictly concave scale, such as the logarithm. If both also change by the same amount on the scale $g$, then $c = 0$ or $a = b$.
:::

::: proof The same step is worth less higher up
Let $h(x) = g(x + c) - g(x)$. This is the change on the scale $g$ of a place that starts at $x$. A strictly concave curve rises less over the same step the further right the step begins. So for $c \neq 0$ the function $h$ is strictly monotone, and $h(a) = h(b)$ forces $a = b$.
:::

The places in a real group differ, and then the question is about whole distributions. Roth and Sant'Anna showed when trends are parallel on *every* increasing scale. In essence one case is left [@roth2023]. Part of the population is treated as if by lot. In the rest, the distribution of the outcome without the law does not move at all. Everybody else has chosen a scale, whether they say so or not.

::: example How often do the two scales quarrel?
Let the first year be 1965, 1970 and so on up to 1990. Let the last come ten, fifteen or more years later, again in steps of five. Put the cut at 4, 4.5, 5, 5.5 or 6 births, in the births of five years *before* the first year. That makes 165 tables like the one above. In 59 of them births and logs disagree about the sign. In 4 they disagree and both are significant, and the table above is one of these.

Now form the groups by births in the first year itself, as a hasty analyst might. The quarrels rise to 82, and the doubly significant ones to 17. That is the last lesson again. A group picked for where it stands in the base year is also picked for what has just happened to it.
:::

## Choosing the scale

**Ask whether the force adds or multiplies.** A new school adds pupils. Inflation multiplies rents. Say which it is, and say it before the outcome is seen.

**Start from the same height.** If both groups stand at the same average before the law, the two loans are the same number. The best answer is a comparison group that makes the question idle.

**Borrow at the same height.** Changes-in-changes looks up which rank a place of A would have had among B's places before the law. It lends the place whatever stands at that rank in B afterwards [@athey2006]. A rank is the same on every scale, and so is the loan. But B must have places at that height. In the table above there are almost none, by construction: only one of the 62 countries without the programme stood above 5.5 births in 1965. The method then has nothing to lend, and that is the honest answer.

::: pitfall Logs of an outcome with zeros
Zero has no logarithm. Adding one first does not help: the effect on $\log(1 + y)$ is not a per cent, and changes with the unit in which $y$ is counted [@chen2024]. A mean that multiplies, fitted by Poisson regression, takes the zeros as they are and speaks in per cent [@wooldridge2023].
:::

::: practice Two lines for the paper
- One line with the scale and the reason for it, written before the results.
- One line with the estimate on the other scale. If the sign turns, the design does not know the sign.
- The starting averages of both groups, next to these two lines. When they are close, the reader can stop worrying.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.fertility.load_pandas().data
d = d[~d["Country Name"].str.contains("small states|members|income")]
b = d[[str(y) for y in range(1960, 2012)]].dropna().to_numpy()
def did(change, high):
    p, q = change[high], change[~high]
    est = p.mean() - q.mean()
    return est, est/np.sqrt(p.var(ddof=1)/len(p) + q.var(ddof=1)/len(q))
y0, y1 = b[:, 5], b[:, 35]
high = b[:, 0] > 5.5
assert high.sum() == 126 and (~high).sum() == 62 and (y0[~high] > 5.5).sum() == 1
H0, H1, L0, L1 = y0[high].mean(), y1[high].mean(), y0[~high].mean(), y1[~high].mean()
assert np.allclose(np.round([H0, H1, L0, L1], 2), [6.56, 4.50, 3.09, 1.81])
assert np.allclose(np.round([H1 - H0, L1 - L0], 2), [-2.06, -1.28])
assert np.allclose(np.round([100*(H1/H0 - 1), 100*(L1/L0 - 1)]), [-31, -41])
e, t = did(y1 - y0, high)
assert round(e, 2) == -0.78 and round(t, 1) == -5.0
z = np.log(y1/y0)
e, t = did(z, high)
assert round(e, 2) == 0.10 and round(t, 1) == 2.4
assert round(z[high].mean(), 2) == -0.44 and round(z[~high].mean(), 2) == -0.54
assert round(H0 + L1 - L0, 2) == 5.28 and round(H0*L1/L0, 2) == 3.84
def quarrels(lag):
    tables = quarrel = both = 0
    for first in range(1965, 1991, 5):
        for last in range(first + 10, 2012, 5):
            for cut in (4, 4.5, 5, 5.5, 6):
                y0, y1 = b[:, first - 1960], b[:, last - 1960]
                high = b[:, first - lag - 1960] > cut
                (e, t), (f, s) = did(y1 - y0, high), did(np.log(y1/y0), high)
                tables += 1
                quarrel += e*f < 0
                both += e*f < 0 and min(abs(t), abs(s)) > 1.96
    return tables, quarrel, both
assert quarrels(5) == (165, 59, 4) and quarrels(0) == (165, 82, 17)
```

=== code | did-parallel-trends-03 | Two loans for one group
skills: did.parallel-trends
minutes: 9
level: applied

The code draws the countries above the cut, the countries below it, and the two paths that the first group might have taken. Before you run it: on which side of what happened does each loan lie?

```python
import numpy as np
import statsmodels.api as sm
import matplotlib.pyplot as plt

# grouped by their births in one year, compared between two later ones
cut, grouped, first, last = 5.5, 1960, 1965, 1995

d = sm.datasets.fertility.load_pandas().data
# the file mixes in a few groups of countries: leave them out
d = d[~d["Country Name"].str.contains("small states|members|income")]
births = d[[str(y) for y in range(1960, 2012)]].dropna().to_numpy()
y0, y1 = births[:, first - 1960], births[:, last - 1960]
high = births[:, grouped - 1960] > cut

print(f"{high.sum()} countries above {cut} births in {grouped}, "
      f"{(~high).sum()} below")
for name, change in (("in births", y1 - y0), ("in logs", np.log(y1/y0))):
    a, b = change[high], change[~high]
    did = a.mean() - b.mean()
    se = np.sqrt(a.var(ddof=1)/len(a) + b.var(ddof=1)/len(b))
    print(f"{name:9s} {did:+.2f}, standard error {se:.2f}, "
          f"t = {did/se:+.1f}")

years = np.arange(first, last + 1)
A = births[high][:, years - 1960].mean(0)
B = births[~high][:, years - 1960].mean(0)
plt.figure(figsize=(6, 3.8))
plt.plot(years, B, color="C0")
plt.plot(years, A, color="C1", lw=2.5)
for loan, line, name in ((A[0] + B - B[0], "--", "same births"),
                         (A[0]*B/B[0], ":", "same per cent")):
    plt.plot(years, loan, color="C3", ls=line)
    plt.text(last + 0.6, loan[-1], name, color="C3", va="center")
plt.text(last + 0.6, A[-1], "above the cut", color="C1", va="center")
plt.text(last + 0.6, B[-1], "below the cut", color="C0", va="center")
plt.xlim(first, last + 0.36*(last - first))
plt.xticks([first, last])
plt.ylim(0, 7.5)
plt.ylabel("births per woman")
```

What happened runs between the two loans, so the sign of the "effect" is the sign of your choice. Now put `4, 1975, 1980, 2010` in the first line. Both loans end above what happened, and the scales agree about the sign, though not about the size.

```python check
assert high.sum() == 126
assert A[0]*B[-1]/B[0] < A[-1] < A[0] + B[-1] - B[0]
y0, y1 = births[:, 20], births[:, 50]
h = births[:, 15] > 4
H, L = births[h].mean(0), births[~h].mean(0)
assert min(H[20] + L[50] - L[20], H[20]*L[50]/L[20]) > H[50]
z = np.log(y1/y0)
assert (y1 - y0)[h].mean() < (y1 - y0)[~h].mean() and z[h].mean() < z[~h].mean()
```

=== interactive | did-parallel-trends-04 | Choose the year to measure from
skills: did.parallel-trends
minutes: 8
level: applied
param: base | Measure from this year, counted from the law | -6 to -1 by 1 | -1
param: memory | Share of a bad year still left a year later | 0 to 0.9 by 0.1 | 0.6
param: growth | A's own growth a year, beyond B's | -0.1 to 0.1 by 0.02 | 0

The law comes in year 0, right after a bad year, and does nothing. All dots after it should lie at zero. Find the base year that brings their average closest to zero. Then give region A a little growth of its own and try again. Do the dots now lie at zero, or only pass through it?

```python
import numpy as np
import matplotlib.pyplot as plt

base, memory, growth = int({{base}}), {{memory}}, {{growth}}

t = np.arange(-6, 6)
# the bad year is year -1, one unit deep
stray = -np.float_power(memory, np.abs(t + 1))
gap = stray + growth*t
seen = gap - gap[t == base]

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=1)
plt.axvline(-0.5, color="C3", ls=":")
plt.plot(t, seen, color="C0", lw=1, alpha=0.5)
plt.plot(t[t < 0], seen[t < 0], "o", color="C0")
plt.plot(t[t >= 0], seen[t >= 0], "o", color="C1", ms=8)
plt.plot(base, 0, "s", color="C2", ms=10)
plt.text(base, -0.12, "base", color="C2", ha="center", va="top")
plt.text(-0.35, 1.6, "after the law", color="C1")
plt.ylim(-1.65, 1.8)
plt.xlabel("years since the law")
plt.ylabel("A less B, against the base year")
print(f"average of the six years after the law: {seen[t >= 0].mean():+.2f}")
print("true effect: 0")
```

With no growth of its own, a base three years before the bad year leaves almost nothing: the two sides of the dip cancel. With a little growth some base may still bring the *average* to zero. But look at the dots. They pass through zero and go on. Two errors cancel for these six years, and only for these. At a growth of 0.1 a year no base helps at all. A dip is an accident of one year. A drift goes through every year.

```python check
def average(base, r, g):
    t = np.arange(-6, 6)
    s = -np.float_power(r, np.abs(t + 1)) + g*t
    return (s - s[t == base])[t >= 0]
assert abs(average(-4, 0.6, 0).mean()) < 0.03 and round(average(-1, 0.6, 0).mean(), 2) == 0.76
through = average(-6, 0.6, 0.02)
assert abs(through.mean()) < 0.02 and through[0] < -0.35 and through[-1] > 0.2
assert min(abs(average(k, 0.6, 0.1).mean()) for k in range(-6, 0)) > 0.6
```

=== quiz | did-parallel-trends-05 | The camera at the worst corner
skills: did.parallel-trends
minutes: 4
level: applied

A council puts speed cameras at the twenty corners with the most crashes last year. In the year after, crashes there fall from 12 to 7 a corner. At the other corners they stay at 4. What do you ask for first?

- [x] The crashes at the twenty corners in the years before last. :: If 12 was a bad year at corners that usually have 7, they would have fallen back without a camera.
- [ ] A larger sample of the other corners, to know their average better. :: Their average is not in doubt. The question is where the twenty were heading.
- [ ] The same table in per cent. :: The scale matters less here than the year the comparison starts from.
- [ ] Nothing: a fall of 5 against no change is clear. :: It is clear that crashes fell. The corners were chosen for having had a bad year.
hint: How were the twenty corners chosen?
explain: The corners were picked by the outcome in the base year itself. Part of any extreme year is luck, and luck does not repeat. This is the dip of the first lesson turned upside down.

=== quiz | did-parallel-trends-06 | A trace, or none
skills: did.parallel-trends
minutes: 4
level: applied

A city closes its centre to cars in May 2024. For five years its shops had moved in step with those of the city next door. From June they do better. Which rival story would leave **no** trace in those five years?

- [ ] The city had been growing faster for a decade. :: Then the gap would have opened year by year before 2024.
- [ ] The city closed the centre because April was terrible for its shops. :: Then the last month before the change would lie far below the rest.
- [ ] The neighbour city's shops had always sold less. :: A difference in level is allowed. It is no rival story at all.
- [x] A metro line to the centre opened in the same May. :: It starts when the closure starts, so the past looks perfect and the two effects arrive together.
hint: Which of these begins only in May 2024?
explain: Parallel pasts can speak against old growth and against dips. They are silent about whatever begins together with the law. Only knowledge of the place can find that.

=== truefalse | did-parallel-trends-07 | The same height
skills: did.parallel-trends
minutes: 3
level: applied

Before the law, shops in both regions average 20 staff. Then borrowing region B's change in staff and borrowing its change in per cent give the same path for region A's average.

answer: true
hint: Work out both loans if region B goes from 20 to 23.
explain: Region B goes from 20 to 23. In staff, A is lent +3 and lands at 23. In per cent it is lent +15 % and lands at 23. The quarrel between the scales lives on the difference in height, and there is none here.

=== numeric | did-parallel-trends-08 | Rents in two cities
skills: did.parallel-trends
minutes: 5
level: applied

City A brings in rent control, city B does not. Average rents go from 1,600 to 1,900 in A, and from 800 to 1,000 in B. In money, A's rents rose by 100 *more* than B's. Rents move in per cent, a colleague objects. If A's rent had risen by the same per cent as B's, what would the effect of the control be, in money?

answer: -100
tol: 0.5
hint: B's rents rose by a quarter. Where does that take 1,600?
explain: B rose by 25 %. That takes A from 1,600 to 2,000 without the control. Seen are 1,900, so the control is credited with −100. In money the same table gives +100. Rents of 800 and 1,600 start at different heights, and the scale decides the sign.

```python check
answer = 1900 - 1600*1000/800
```
