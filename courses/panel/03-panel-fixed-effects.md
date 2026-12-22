---
course: panel
module: panel-fixed-effects
title: 3 · Fixed effects: each unit against itself
summary: Subtract every unit's own average and all that never moves is gone. Three roads to the same slope, who has the loudest voice in it, and what the subtraction costs.
---

=== read | panel-fixed-effects-01 | Every firm its own control
skills: panel.within-estimator
minutes: 8
level: applied
figure: panel/within

You want to know what a firm's plant does to its investment. The best comparison for General Electric is not Westinghouse. It is General Electric, in a year when it had more plant or less.

So compare every year of a firm with the firm's own average. What never changes stands on both sides, and one subtraction removes it.

Take the model $y_{it} = \alpha_i + \beta x_{it} + \varepsilon_{it}$, average it over the years of firm $i$, and take the average away:

$$ {#eq:within}
y_{it} - \bar y_i = \beta\,(x_{it} - \bar x_i) + (\varepsilon_{it} - \bar\varepsilon_i).
$$

The level $\alpha_i$ is its own average, so it is gone. Regress the departures of $y$ on the departures of $x$, and you have the within slope of module 1. It goes by the name of the **fixed-effects** estimator.

You could also keep the levels and estimate them, with one dummy variable a firm. That sounds like another method. It is the same number, to the last digit.

::: statement The within estimator
Let $S_i = \sum_t (x_{it} - \bar x_i)^2$ be the movement of $x$ inside unit $i$, and $b_i$ the least-squares slope in the $T$ rows of unit $i$ alone. Let $x$ move in at least one unit.

(a) Least squares of $y$ on $x$ and one dummy a unit gives $x$ the slope $b_W$ exactly.

(b) $b_W = \sum_i \omega_i\, b_i$ with weights $\omega_i = S_i / \sum_j S_j$. A unit whose $x$ stood still has no $b_i$, and no weight.

(c) Let the units be independent of one another. If $\E[\varepsilon_{it} \mid x_{i1}, \dots, x_{iT}, \alpha_i] = 0$, then $\E[b_W] = \beta$, whatever the levels are.
:::

::: proof All three
(a) By the theorem of Frisch, Waugh and Lovell, the slope of $x$ beside the dummies comes from a smaller regression. Clean $y$ and $x$ of the dummies, then regress what is left on what is left. ([Least squares](/lab/ordinary-least-squares/#ols-controls-leftover) proves it.) A regression on dummies alone fits every unit's average. What is left are the departures.

(b) The sum of products inside unit $i$ is $S_i b_i$, because that is what $b_i$ means. So $b_W = \sum_i S_i b_i / \sum_i S_i$.

(c) Put [eq:within] into $b_W$:

$$
b_W = \beta + \frac{\sum_{i,t} (x_{it} - \bar x_i)\,\varepsilon_{it}}{\sum_i S_i}.
$$

The $\bar\varepsilon_i$ dropped out, since departures of $x$ add up to zero in every unit. Now take $x$ of all units in all periods as given, and all levels. Each $\varepsilon_{it}$ still has mean zero: its own unit's $x$ says nothing about it by assumption, and the other units know nothing about it. So the fraction has mean zero too.
:::

Part (b) is worth a second look. A unit has as many votes as its $x$ has moved. If firm A moved a little and firm B three times as far, B has nine votes to A's one. If they have the same slope, and errors that are equally noisy and fresh each year, this is the most precise way to count. If the slopes differ, the answer is mostly B's. **Fixed effects listen to whoever moves.**

## What you buy and what you pay

| | After the subtraction |
|---|---|
| everything about a unit that never moves | gone, measured or not |
| the effect of something that never moves | cannot be estimated |
| a unit whose $x$ never changed | has no vote |
| a reading error in $x$ | weighs more than before |
| a year that is missing | no harm if the unit's level is the reason, harm if that year's outcome is |
| what moves and pushes both $x$ and $y$ | still there |

::: pitfall "We control for all firm characteristics"
You will read this in many papers, and it is too strong. Fixed effects control for the characteristics that stood still. A new manager who buys machines *and* improves sales is still in the error. So is a boom in one industry.

A dummy for every period removes what all units share in that period. The slope then compares the change in one unit with the change in the others at the same time. When a policy starts at different dates, that comparison has a trap of its own: see [Difference in differences](/lab/difference-in-differences/#did-staggered-pairs).
:::

::: pitfall Leave the dummies out of a logit
In a straight line they are harmless. If the outcome is yes or no and the model a logit, they are not. With two periods the slope settles at *twice* the truth, however many units there are. With ten it is still about an eighth too large.

Each level is guessed from a few rows, and a bent curve turns those errors into bias. It is the trap of [a dial for every firm](/lab/maximum-likelihood-numerical-econometrics/#mle-identification-guide). Chamberlain showed the way out, the conditional logit, which compares only units whose answer changed [@chamberlain1980].
:::

::: practice What to print beside the slope
- How many units moved at all, and how many did not.
- How far $x$ moves *inside* the units. Describe the slope for a step of that size [@mummolo2018]. One standard deviation of market value is a factor of 3.9 across Grunfeld's table, and 1.3 inside a firm.
- The votes of the five loudest units, and the slope without the loudest.
- A list of what could have moved together with $x$. Defend it in words, because no test will.
:::

```python check
import numpy as np
rng = np.random.default_rng(4)
n, T = 40000, 8
level = rng.normal(size=(n, 1))
x = 0.5*level + rng.normal(size=(n, T))
y = level + x + rng.normal(size=(n, T))
def within(seen):
    own = lambda a: (a - (a*seen).sum(1, keepdims=True)/np.maximum(seen.sum(1, keepdims=True), 1))*seen
    return (own(x)*own(y)).sum()/(own(x)**2).sum()
half = rng.random((n, T)) < 0.5
assert abs(within(1.0*~((level < -0.5) & half)) - 1) < 0.02  # the level decides
assert abs(within(1.0*(y > -1)) - 0.80) < 0.02  # the year's outcome decides
import statsmodels.api as sm
g = sm.datasets.grunfeld.load_pandas().data
v = np.log(g["value"])
step = v.std(), (v - v.groupby(g["firm"]).transform("mean")).std()
assert [round(float(np.exp(s)), 1) for s in step] == [3.9, 1.3]
L = lambda v: 1/(1 + np.exp(-v))
def logit(n, T, rng=np.random.default_rng(12)):
    # a level for every unit, each solved for, and then the slope; the truth is 1
    a = rng.normal(size=(n, 1))
    x = 0.5*a + rng.normal(size=(n, T))
    y = 1.0*(rng.random((n, T)) < L(a + x))
    k = (y.sum(1) > 0) & (y.sum(1) < T)
    x, y, a, lo, hi = x[k], y[k], 0*a[k], 0.0, 4.0
    for _ in range(30):
        b = (lo + hi)/2
        for _ in range(12):
            p = L(a + b*x)
            up = (y - p).sum(1, keepdims=True)/(p*(1 - p)).sum(1, keepdims=True)
            a = a + np.clip(up, -2, 2)
        lo, hi = (b, hi) if (x*(y - p)).sum() > 0 else (lo, b)
    return b
assert abs(logit(20000, 2) - 2) < 0.2 and abs(logit(4000, 10) - 1.125) < 0.05
```

=== code | panel-fixed-effects-02 | Three roads to one number
skills: panel.within-estimator, panel.fe-inference
minutes: 8
level: applied

Investment on market value and plant, in millions of dollars, with a level for each of the eleven firms. The first road estimates the levels with dummies. The second subtracts the averages by hand. The third never looks at levels: it regresses changes on changes from one year to the next.

Say which of them will agree over twenty years. Then say which will agree when only two of the years are kept.

```python
import pandas as pd
import statsmodels.api as sm

g = sm.datasets.grunfeld.load_pandas().data
g = g.sort_values(["firm", "year"])
both = ["value", "capital"]

def dummies(d):
    levels = pd.get_dummies(d["firm"], dtype=float)
    return sm.OLS(d["invest"], d[both].join(levels)).fit()

def averages(d):
    own = d[["invest"] + both]
    left = own - own.groupby(d["firm"]).transform("mean")
    return sm.OLS(left["invest"], left[both]).fit()

def changes(d):
    c = d.groupby("firm")[["invest"] + both].diff().dropna()
    return sm.OLS(c["invest"], c[both]).fit()

ends = g[g["year"].isin([1935, 1954])]
for title, d in [("all twenty years", g), ("1935 and 1954 only", ends)]:
    print(title)
    for road in (dummies, averages, changes):
        fit = road(d)
        v, k = fit.params["value"], fit.params["capital"]
        se = fit.bse["capital"]
        print(f"  {road.__name__:9} value {v:.4f}  "
              f"plant {k:.4f} (se {se:.4f})")
```

The first two roads are one road. Only the standard error differs. After subtracting by hand, the software believes that it has 218 numbers left to judge the noise. But eleven averages were estimated on the way, and 207 is the truth. With twenty years that costs 3 %. With three years it would cost a fifth.

With two years, changes join the other two. A departure from the average of two numbers is half of their difference, once with a plus and once with a minus.

Over twenty years they part: 0.310 against 0.279. Both estimate the same $\beta$ if the error of each year is unrelated to $x$ in all years. So a large gap between them is a warning, and a free one. It says that $x$ is read with error, that it acts with a delay, or that $y$ feeds back into it.

Without such a warning, the errors decide which is more precise. If each year brings a fresh one, subtract averages. If the error wanders, so that each year starts where the last one ended, use changes.

```python check
a, b, c = dummies(g), averages(g), changes(g)
assert [round(f.params["capital"], 4) for f in (a, b, c)] == [0.31, 0.31, 0.2786]
assert (b.df_resid, a.df_resid) == (218, 207)
assert round((218/207)**0.5, 2) == 1.03
assert abs(a.bse["capital"]/b.bse["capital"] - (218/207)**0.5) < 1e-9
two = [f(ends).params["capital"] for f in (dummies, averages, changes)]
assert max(two) - min(two) < 1e-9
n = 1000
assert round(((3*n - 2)/(3*n - n - 2))**0.5, 2) == 1.22
```

=== code | panel-fixed-effects-03 | Eleven firms, one voice
skills: panel.within-estimator
minutes: 8
level: applied

Now only plant, in millions of dollars. The within slope is 0.37: a million more plant, 370,000 more investment. It is an average over eleven firms, weighted by how much the plant of each firm moved.

Guess before you run it. How many of the eleven decide the answer?

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import statsmodels.api as sm

g = sm.datasets.grunfeld.load_pandas().data
rows = []
for name, d in g.groupby("firm"):
    x = d["capital"] - d["capital"].mean()
    y = d["invest"] - d["invest"].mean()
    # how far plant moved, and the firm's own slope
    rows.append((name, (x*x).sum(), (x*y).sum()/(x*x).sum()))
r = pd.DataFrame(rows, columns=["firm", "moved", "slope"])
r["vote"] = r["moved"]/r["moved"].sum()
r = r.sort_values("vote")

def within(r):
    return (r["moved"]*r["slope"]).sum()/r["moved"].sum()

print(f"all eleven, by votes          {within(r):.2f}")
print(f"without the loudest           {within(r[:-1]):.2f}")
print(f"one firm, one vote            {r['slope'].mean():.2f}")

plt.figure(figsize=(6, 3.7))
plt.barh(r["firm"], 100*r["vote"], color="C1")
for k, (vote, slope) in enumerate(zip(r["vote"], r["slope"])):
    plt.text(100*vote + 1, k, f"{slope:.2f}", va="center", color="C3")
plt.xlim(0, 80)
plt.xlabel("share of the vote, %, and the firm's own slope")
```

General Motors holds 70 % of the vote, because its plant grew from 3 million to 2.2 billion. Its own slope is 0.45. Take it away and 0.37 becomes 0.20.

None of the three numbers is wrong. The first is the effect where plant moved most. The last is the effect in the average firm. If a paper says "the effect is 0.37", ask whose.

Logarithms spread the votes more evenly, and the question stays. The 0.34 of module 1 owes 57 % of its weight to Westinghouse and General Motors. With one vote a firm it would be 0.54.

```python check
assert [round(v, 2) for v in (within(r), within(r[:-1]), r["slope"].mean())] == [0.37, 0.20, 0.26]
top = r.iloc[-1]
assert top["firm"] == "General Motors"
assert (round(top["vote"], 2), round(top["slope"], 2)) == (0.70, 0.45)
gm = g[g["firm"] == "General Motors"]["capital"]
assert (round(gm.iloc[0]), round(gm.iloc[-1], -2)) == (3, 2200)
logs = []
for name, d in g.groupby("firm"):
    x, y = np.log(d["capital"]), np.log(d["invest"])
    x, y = x - x.mean(), y - y.mean()
    logs.append((name, (x*x).sum(), (x*y).sum()/(x*x).sum()))
q = pd.DataFrame(logs, columns=["firm", "moved", "slope"])
v = (q["moved"]/q["moved"].sum()).set_axis(q["firm"])
assert round(v[["Westinghouse", "General Motors"]].sum(), 2) == 0.57
assert (round(within(q), 2), round(q["slope"].mean(), 2)) == (0.34, 0.54)
```

=== interactive | panel-fixed-effects-04 | A small reading error, made large
skills: panel.within-estimator
minutes: 7
level: applied
param: noise | Reading error, as a share of the variance of x, % | 0 to 20 by 1 | 8
param: between | Share of true x that lies between units | 0.5 to 0.95 by 0.05 | 0.9
param: memory | How much x repeats itself from year to year | 0 to 0.9 by 0.1 | 0.8

Nothing is hidden here. The levels have nothing to do with $x$, the true slope is 1, and $x$ is read with a small random error. Every regressor in a survey is.

Six years, 4,000 units. Watch what each estimator makes of an error of 8 %. Then lower the memory and see who recovers.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(7)
share, B, memory = {{noise}}/100, {{between}}, {{memory}}
n, T, k = 4000, 6, np.arange(1, 6)
inside = 1 - B
# how much of the movement a six-year average still holds
q = (1 + 2*((1 - k/T)*memory**k).sum())/T

def rule(share):
    # what is left of a slope of 1: signal over signal plus error
    error = share/(1 - share)
    move, step = inside*(1 - q), inside*(1 - memory)
    return (1/(1 + error), move/(move + error*(1 - 1/T)),
            step/(step + error))

w = np.empty((n, T))
w[:, 0] = rng.normal(size=n)
for t in range(1, T):
    fresh = np.sqrt(1 - memory**2)*rng.normal(size=n)
    w[:, t] = memory*w[:, t - 1] + fresh
true = np.sqrt(B)*rng.normal(size=(n, 1)) + np.sqrt(inside)*w
x = true + np.sqrt(share/(1 - share))*rng.normal(size=(n, T))
y = true + 0.3*rng.normal(size=(n, T))

def slope(a, b):
    return (a*b).sum()/(a*a).sum()

own = lambda a: a - a.mean(1, keepdims=True)
found = (slope(x - x.mean(), y - y.mean()), slope(own(x), own(y)),
         slope(np.diff(x), np.diff(y)))
plt.figure(figsize=(6, 3.7))
grid = np.linspace(0, 0.2, 60)
curves = np.array([rule(s) for s in grid])
names = ("pooled", "within", "changes")
for j, (name, c) in enumerate(zip(names, ("C0", "C1", "C2"))):
    print(f"{name:8} {found[j]:.2f}   the rule says {rule(share)[j]:.2f}")
    plt.plot(100*grid, curves[:, j], color=c, label=name)
    plt.plot(100*share, found[j], "o", color=c)
plt.legend()
plt.ylim(0, 1.05)
plt.xlabel("reading error, % of the variance of x")
plt.ylabel("what is left of a slope of 1")
```

An error of 8 % costs the pooled slope 8 %. It costs the within slope two thirds, and changes from year to year lose four fifths.

The reason is in the subtraction. It throws away the steady part of $x$, which was most of the signal, and keeps nearly all of the error. The more $x$ repeats itself, the less is left to set against the noise. Griliches and Hausman wrote about this in 1986: within estimates that come out "too low" and insignificant are often blamed on it [@griliches1986].

So a within slope far below the pooled one does not prove that the levels lean on $x$. Perhaps $x$ is only read badly. A change over many years helps to tell the two apart. Movement grows with time, and a reading error does not.

=== quiz | panel-fixed-effects-05 | The tenth that went missing
skills: panel.fe-inference
minutes: 4
level: applied

A student follows 200 people for five years. They subtract each person's averages in a spreadsheet, run least squares on the 1,000 departures, and copy the standard error from the output. The slope is right. What about the standard error?

- [ ] It is right, like the slope. :: The slope does not depend on a count of what was used up. The standard error does.
- [ ] It is five times too small: there are five years. :: The number of years enters through the averages used up, not as a factor of its own.
- [ ] It is too large, since much variation was removed. :: The noise is measured on the departures too. What is missing is the cost of the averages.
- [x] It is about a tenth too small. :: The 200 averages were estimated too. The software divides by 999. Only 799 numbers are free, and the root of 999/799 is 1.12.
hint: How many numbers were estimated before the regression began?
explain: One average of $y$ a person was spent on the levels. Panel software knows this, and a plain regression on departures does not. Errors that remember from year to year cost far more, and module 5 is about them.

```python check
assert round((999/799)**0.5, 2) == 1.12
```

=== quiz | panel-fixed-effects-06 | Which question survives the subtraction?
skills: panel.within-estimator
minutes: 4
level: applied

A panel follows 3,000 employees for eight years. Every regression has a level for each person. Which question can it answer?

- [ ] How much less do people earn who were born abroad? :: The place of birth never changes, so the subtraction turns its column into zeros.
- [ ] What is a degree worth that was finished before the study began? :: It stands still for all eight years and is part of the level.
- [x] Does the pay of people born abroad catch up over time? :: Birthplace times years in the firm does move, so its slope can be estimated.
- [ ] Do tall people earn more? :: The height of an adult does not move. It is in the level, with everything else that stands still.
hint: Look for something that is different in year five than in year one.
explain: A trait that never moves has no within variation, so its own effect is lost. How the effect *changes* over time is not lost, and it is often the better question.

=== fillblank | panel-fixed-effects-07 | Compared with whom?
skills: panel.within-estimator
minutes: 2
level: applied

In a regression with a level for every firm, General Electric in 1950 is not compared with Westinghouse in 1950. It is compared with ___ in other years.

lead: The dummies have taken away every firm's average.
accept: itself | general electric | its own self | the same firm | ge
hint: What is subtracted from the row of General Electric in 1950?
explain: Its own average over the twenty years. Each firm is its own control, and firms meet only when their own slopes are averaged by votes.

=== truefalse | panel-fixed-effects-08 | The forty that never moved
skills: panel.within-estimator
minutes: 3
level: applied

A regression has a level for each of 100 firms and no other dummies. In forty of the firms $x$ never changed. If you delete these forty firms, the within slope stays exactly the same.

answer: true
hint: How many votes does a firm have whose x stood still?
explain: Their departures of $x$ are all zero, so they add nothing above or below the line. The slope rests on sixty firms, and the paper should say so. With a dummy for every year the forty would matter again, because they help to say what an ordinary year looks like.

=== truefalse | panel-fixed-effects-09 | Good years buy machines
skills: panel.dynamic-panel
minutes: 3
level: applied

After a good year a firm buys machines. You regress sales on machines with a level for every firm, over four years. The level takes care of the firm, so the slope is free of bias.

answer: false
hint: Is this year's surprise in sales unrelated to the machines of *all* four years?
explain: A surprise in sales raises next year's machines, and with them the firm's average. Subtracting that average carries the surprise back into this year. The condition was that the error be unrelated to $x$ in every period, not only in its own.
