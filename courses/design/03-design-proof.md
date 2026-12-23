---
course: design
module: design-proof
title: 3 · Is the jump real?
summary: What to look for when somebody may know the line, and what to do when the line only nudges, bends or comes in steps.
---

=== read | design-proof-teacher | The teacher who knew the line
skills: design.manipulation
minutes: 10
level: applied
figure: design/proof

The same exam, the same line at 60, and this time the scholarship is worthless: it changes nobody's pay. But the teachers mark the papers themselves, and they know where the line is. What does the method of the last module find, on average over many schools of 4,000 pupils?

| What the teacher does | Pupils with 58 to 60, and 60 to 62 | Jump in pay at 60 |
|---|---|---|
| Marks honestly | 156 and 153 | 0.0 |
| Lifts every second pupil from 56 to 60 over the line, by lot | 78 and 310 | −0.4 |
| Lifts the promising ones over the line | 78 and 309 | +4.9 |
| Lets a promising pupil below trade marks with a weak one above | 156 and 153 | +6.2 |

Look at the third teacher, who means well: nobody with promise shall fail by two points. So the promising stand above the line and the others below. The promising will earn more because of their promise, and the method calls that a scholarship worth 5 thousand a year.

The fourth teacher is cleverer and only swaps marks between two pupils. So the list of marks in the school stays the same to the last point. The histogram is perfect, and the false effect is the largest of all.

## What an honest line implies

A pupil may influence the score. Studying helps. What must not happen is that somebody can place it exactly on one side.

::: statement An honest line is a coin for those who stand on it
Let $w$ be a person's type: everything fixed before the score was made, with finitely many types. Suppose that for every type the density $f(s \mid w)$ of the score is continuous at $c$, that $f(c) > 0$, and that $\E[y_i(0) \mid s, w]$ and $\E[y_i(1) \mid s, w]$ are continuous in $s$. Then at $c$

1. the density $f(s)$ of the score does not jump;
2. the mix of types $\P(w \mid s)$ does not jump, and neither does the average of anything fixed before;
3. neither $\E[y_i(0) \mid s]$ nor $\E[y_i(1) \mid s]$ jumps, which is what the design needs.
:::

::: proof Bayes' rule at the line
The density of all scores is $f(s) = \sum_w \P(w)\,f(s \mid w)$, a sum of functions that are continuous at $c$. This is the first claim. By Bayes' rule

$$
\P(w \mid s) = \frac{\P(w)\,f(s \mid w)}{f(s)},
$$

and a ratio of continuous functions is continuous where the denominator is positive. This is the second. The third follows, because $\E[y_i(0) \mid s] = \sum_w \P(w \mid s)\,\E[y_i(0) \mid s, w]$, and the same holds with 1 for 0.
:::

Lee worked this out in 2008 [@lee2008], and it explains why people near a line can be as good as tossed. It also hands you two tests, because the first two claims are about things you can see.

**Does the histogram jump?** McCrary's test compares the density on the two sides of the line [@mccrary2008]. A newer version needs no bins [@cattaneo2020]. It catches the third teacher at once, and the second as well.

**Does anything jump that cannot have been caused?** Treat every fact from before the exam as if it were an outcome. In the fourth school the mothers of pupils just above the line had 2.8 more years of schooling than the mothers just below. No scholarship does that.

::: pitfall A test passed is not a proof
The histogram cannot see a swap. Balance can only see what was written down. And a heap is not yet a bias: the second teacher made a large one, by lot, and the false effect is small. The tests tell you where to ask, and the answer lies in how the score was made.
:::

It happens. In Colombia a poverty score decided who received social programmes. A sharp break in its density appeared exactly at the threshold when local officials learned how the score was computed [@camacho2011]. In New York the schools marked their own final exams, and scores just below the pass mark were pushed over it [@dee2019].

::: practice Before you trust a line
1. Ask who computes the score, who knew the line, when, and whether one can try again.
2. Show the histogram, with a bin edge on the line, and one density test.
3. Show the jump of every variable that was fixed before.
4. If only the last few points were touched, leave them out and let the lines reach across the hole, a **donut**. Barreca and co-authors did so for newborns near 1,500 grams, where special care begins. Well-known estimates of what that care does turned out to hang on the babies nearest to the line [@almond2010; @barreca2011].
5. If more was touched, report bounds. The heap itself says how many were moved [@gerard2020].
:::

```python check
import numpy as np
def votes(s, h, c=60):
    w = np.zeros(len(s))
    for a, sign in ((s >= c, 1), (s < c, -1)):
        x = s[a] - c
        k = np.clip(1 - abs(x)/h, 0, None)[:, None]
        X = np.column_stack([np.ones(len(x)), x])
        w[a] = sign*np.linalg.solve(X.T @ (k*X), (k*X).T)[0]
    return w
def school(rng, how, n):
    mark = 100*rng.beta(3.5, 3, n)
    promise = rng.normal(size=n)
    pay = 20 + (mark/20)**2 + 4*promise + rng.normal(0, 4.5, n)
    mother = 12 + 1.5*promise + rng.normal(0, 2, n)
    s = mark.copy()
    near = np.where((mark >= 56) & (mark < 60))[0]
    over = np.where((mark >= 60) & (mark < 64))[0]
    if how == "lot":
        g = near[rng.random(len(near)) < 0.5]
        s[g] = 60 + 2*rng.random(len(g))
    if how == "lift":
        g = near[promise[near] > 0]
        s[g] = 60 + 2*rng.random(len(g))
    if how == "trade":
        g = rng.permutation(near[promise[near] > 0])
        b = rng.permutation(over[promise[over] < 0])
        m = min(len(g), len(b))
        g, b = g[:m], b[:m]
        s[g], s[b] = mark[b], mark[g]
        assert np.array_equal(np.sort(s), np.sort(mark))
    return s, pay, mother
# averages over schools of 4,000; the table comes from 5,000 of each kind
told = {"honest": (156, 153, 0.0, 0.0), "lot": (78, 310, -0.42, 0.0),
        "lift": (78, 309, 4.93, 2.01), "trade": (156, 153, 6.23, 2.78)}
rng = np.random.default_rng(0)
for how, t in told.items():
    got = []
    for _ in range(300):
        s, pay, mother = school(rng, how, 4000)
        w = votes(s, 10)
        got.append((((s >= 58) & (s < 60)).sum(),
                    ((s >= 60) & (s < 62)).sum(), w @ pay, w @ mother))
    g = np.mean(got, 0)
    assert abs(g[0] - t[0]) < 2.5 and abs(g[1] - t[1]) < 3.5, (how, g)
    assert abs(g[2] - t[2]) < 0.15 and abs(g[3] - t[3]) < 0.06, (how, g)
```

=== interactive | design-proof-hand | A hand at the line
skills: design.manipulation
minutes: 6
level: applied
param: lift | Promising pupils who get over the line, share | 0 to 1 by 0.1 | 0.5
param: trade | Part of them who swap with a weak pupil | 0 to 1 by 0.1 | 0
param: effect | What the scholarship truly adds | 0 to 4 by 0.5 | 0

Pupils with 56 to 60 points and some promise may be helped over the line. Some of them swap marks with a weak pupil just above it, the others are lifted.

Raise the first slider with the second at zero, and watch the histogram. Then raise the second and see the trace disappear while the false effect grows. Which of the two pictures still tells you?

```python
import numpy as np
import matplotlib.pyplot as plt

lift, trade, effect = {{lift}}, {{trade}}, {{effect}}
rng = np.random.default_rng(128)
n = 4000
mark = 100*rng.beta(3.5, 3, n)
promise = rng.normal(size=n)
mother = 12 + 1.5*promise + rng.normal(0, 2, n)
pay = 20 + (mark/20)**2 + 4*promise + rng.normal(0, 4.5, n)

near = np.where((mark >= 56) & (mark < 60) & (promise > 0))[0]
weak = np.where((mark >= 60) & (mark < 64) & (promise < 0))[0]
helped = near[rng.random(len(near)) < lift]
swaps = min(round(trade*len(helped)), len(weak))
up, down = helped[:swaps], rng.permutation(weak)[:swaps]
score = mark.copy()
score[up], score[down] = mark[down], mark[up]
score[helped[swaps:]] = 60 + 2*rng.random(len(helped) - swaps)
won = score >= 60
pay = pay + effect*won

def jump(y, h=10):
    ends = []
    for side in (won, ~won):
        near = side & (abs(score - 60) < h)
        x = score[near] - 60
        # polyfit squares its weights
        ends.append(np.polyfit(x, y[near], 1, w=(1 - abs(x)/h)**.5)[1])
    return ends[0] - ends[1]

below, above = (np.histogram(score, [58, 60, 62])[0])
print(f"pupils just below and just above: {below} and {above}")
print(f"jump in pay {jump(pay):+.1f}, true effect {effect:+.1f}")
print(f"jump in the mother's schooling {jump(mother):+.1f} years")

edges = np.arange(40, 81, 2)
at = np.digitize(score, edges)
fig, (a, b) = plt.subplots(2, 1, figsize=(6, 4.2), sharex=True)
a.hist(score, edges, color="C0", alpha=0.7, rwidth=0.92)
a.set_ylabel("pupils")
b.plot(edges[:-1] + 1, [mother[at == k].mean()
                        for k in range(1, len(edges))], "o", color="C1")
b.set_ylabel("mother's schooling")
b.set_xlabel("score in the exam, points")
for axis in (a, b):
    axis.axvline(60, color="C3", ls=":")
```

=== code | design-proof-checks | Four questions for a jump
skills: design.manipulation
minutes: 11
level: applied

Four thousand pupils from the school of the fourth teacher, and nobody has told you. Pay jumps at 60 by 6.4 thousand, with a standard error of 0.6. Before anyone celebrates, put four questions to the data.

Which of the four do you expect to raise the alarm?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import binomtest

rng = np.random.default_rng(188)
n = 4000
mark = 100*rng.beta(3.5, 3, n)
promise = rng.normal(size=n)
pay = 20 + (mark/20)**2 + 4*promise + rng.normal(0, 4.5, n)
mother = 12 + 1.5*promise + rng.normal(0, 2, n)
# what you will not be told: promising pupils swapped marks
up = np.where((mark >= 56) & (mark < 60) & (promise > 0))[0]
down = np.where((mark >= 60) & (mark < 64) & (promise < 0))[0]
m = min(len(up), len(down))
score = mark.copy()
score[up[:m]], score[down[:m]] = mark[down[:m]], mark[up[:m]]

def jump(y, line=60, h=10, hole=0, use=slice(None)):
    x, y = score[use] - line, y[use]
    total, variance = 0, 0
    for side, sign in ((x >= 0, 1), (x < 0, -1)):
        a = side & (abs(x) < h) & (abs(x) >= hole)
        X = np.column_stack([np.ones(a.sum()), x[a]])
        kX = X*(1 - abs(x[a])/h)[:, None]
        G = np.linalg.solve(X.T @ kX, kX.T)
        b = G @ y[a]
        total += sign*b[0]
        variance += ((G[0]*(y[a] - X @ b))**2).sum()
    return f"{total:+5.2f}  ({np.sqrt(variance):.2f})"

print("the jump in pay            ", jump(pay))
below, above = np.histogram(score, [58, 60, 62])[0]
p = binomtest(int(above), int(below + above)).pvalue
print(f"1 pupils below and above     {below} and {above}, p = {p:.2f}")
print("2 the mother's schooling   ", jump(mother))
for line, use in ((45, score < 60), (50, score < 60), (70, score >= 60)):
    print(f"3 a line where none is, {line} ", jump(pay, line, use=use))
print("4 without the last 4 points", jump(pay, h=14, hole=4))

edges = np.arange(40, 81, 2)
at = np.digitize(score, edges)
plt.figure(figsize=(6, 3.7))
plt.plot(edges[:-1] + 1, [mother[at == k].mean()
                          for k in range(1, len(edges))], "o", color="C1")
plt.axvline(60, color="C3", ls=":")
plt.xlabel("score in the exam, points")
plt.ylabel("schooling of the mother, years")
```

The histogram sees nothing, because the list of marks is the one an honest teacher would have written. The lines where no rule is are quiet. One alarm rings, and loudly: the mothers. No scholarship sends a mother back to school.

The last row agrees. Without the pupils within 4 points the jump is gone. But the lines now reach across a hole eight points wide, and the noise has more than doubled. A donut is a second opinion and not a repair.

Suppose nobody had written down the mothers. Only the donut would have hinted at anything, and it is the noisiest of the four. That is why the first question is always how the score was made.

```python check
assert (int(below), int(above)) == (157, 160) and p > 0.5
first = lambda text: float(text.split()[0])
error = lambda text: float(text.split("(")[1][:-1])
assert round(first(jump(pay)), 1) == 6.4 and round(error(jump(pay)), 1) == 0.6
for line, use in ((45, score < 60), (50, score < 60), (70, score >= 60)):
    text = jump(pay, line, use=use)
    assert abs(first(text)) < 1.3*error(text)
assert first(jump(mother))/error(jump(mother)) > 10
assert abs(first(jump(pay, h=14, hole=4))) < error(jump(pay, h=14, hole=4))
```

=== read | design-proof-fuzzy | When the line only nudges
skills: design.fuzzy-and-kinked
minutes: 10
level: advanced

At another university the line sends a letter, and no money. With 60 points you are *offered* the scholarship. Some refuse it and go abroad. Some with 55 points get it anyway, through an appeal. The share of pupils with a scholarship jumps at 60 from 25 % to 75 %, and pay jumps by 1.5 thousand a year.

The scholarship did not do 1.5. Only half of the pupils at the line had their lives changed by the letter, and all of the 1.5 comes from them. So it did 3.0 for each of them, on average.

You have met this division. It is an instrument: the letter moves the scholarship, and touches pay in no other way.

::: statement The ratio at the line
Let $d_i(1)$ and $d_i(0)$ say whether person $i$ takes the treatment above and below the line. Nobody refuses it *because* they stand above, so $d_i(1) \ge d_i(0)$. The line moves the outcome only through the treatment. The share of each kind of person, and each kind's average outcomes, are continuous in the score at $c$. If the share of takers jumps, then

$$ {#eq:fuzzy}
\begin{aligned}
&\frac{\text{jump of the outcome at } c}{\text{jump of the treated share at } c}\\
&\quad = \E[y_i(1) - y_i(0) \mid s_i = c,\ d_i(1) > d_i(0)].
\end{aligned}
$$
:::

::: proof Two jumps, one group
Just above the line person $i$ has the outcome $y_i(d_i(1))$, just below $y_i(d_i(0))$. By continuity the outcome jumps by $\E[y_i(d_i(1)) - y_i(d_i(0)) \mid s_i = c]$. For those who take the treatment on both sides or on neither, the difference is zero. What is left are the people with $d_i(1) > d_i(0)$, the **compliers**. So the jump is their share at $c$ times their average effect. The treated share jumps by their share. Divide.
:::

This is the theorem on [whose effect an instrument finds](/lab/instrumental-variables-2sls/#iv2sls-late-four), taken at a point. The answer is doubly local: it holds for people at the line, and among them for those whom the letter moved. If nobody below can get the scholarship at all, these are all who take it at the line.

**Computing it.** Use the same window and the same votes for both jumps, and divide. That is two-stage least squares inside the window.

**The interval.** If few people are moved, the ratio divides by a small and shaky number, and the usual interval fails as it does for any [weak instrument](/lab/instrumental-variables-2sls/#iv2sls-weak-test). In a window it fails sooner, since only the people near the line count. The cure is the same. For a value $\beta_0$ of the effect, the outcome $y_i - \beta_0 d_i$ must not jump. Keep every $\beta_0$ for which it does not [@feir2016].

::: pitfall The strong first stage that never was
Invent 40,000 pupils. The share with a scholarship climbs with the score, and at 60 it jumps by another three in a hundred. Compare all pupils above the line with all below: 56 % against 9 %, with a $t$ of 105. No instrument could look stronger.

Now fit two lines to the 15,000 pupils within ten points of the line. The jump is 0.03 with a standard error of 0.016, so its $t$ is 2. The first comparison measured the climb, and a climb is no coin. With the second, the set of effects that stand has no end in about half of all samples. No window and no formula can save such a ratio.
:::

::: practice Show both pictures
- Draw the treated share against the score, then the outcome. If the first shows no jump, stop.
- Print three numbers: the jump of the share, the jump of the outcome, and their ratio with an Anderson–Rubin set.
- Describe the people the line moves. They are the only ones the ratio speaks about.
:::

```python check
import numpy as np
from scipy.stats import norm
rng = np.random.default_rng(1)
n = 40000
s = 100*rng.beta(3.5, 3, n)
x, up = s - 60, s >= 60
share = 0.8*norm.cdf((s - 65)/15) + 0.03*up
a, b = share[up].mean(), share[~up].mean()
error = np.sqrt(a*(1 - a)/up.sum() + b*(1 - b)/(~up).sum())
assert (round(100*a), round(100*b)) == (56, 9), (a, b)
assert round((a - b)/error) == 105, (a - b)/error
votes = np.zeros(n)
for on, sign in ((up, 1), (~up, -1)):
    k = np.clip(1 - abs(x[on])/10, 0, None)[:, None]
    X = np.column_stack([np.ones(on.sum()), x[on]])
    votes[on] = sign*np.linalg.solve(X.T @ (k*X), (k*X).T)[0]
jump, se = votes @ share, np.sqrt(votes**2 @ (share*(1 - share)))
assert round(jump, 2) == 0.03 and round(se, 3) == 0.016, (jump, se)
t = jump/se
assert round(t) == 2 and round((abs(x) < 10).sum(), -3) == 15000
faint = norm.cdf(1.96 - t) - norm.cdf(-1.96 - t)
assert 0.45 < faint < 0.55, faint
```

=== codechallenge | design-proof-ratio | Divide two jumps
skills: design.fuzzy-and-kinked
minutes: 12
level: advanced

A letter goes to everybody with 60 points or more, and some follow it. `votes` holds the votes of two local lines, so `votes @ y` is the jump of any column. Compute the effect as `ratio`. Then complete `stands`, which says whether an effect `b` survives the test at 5 %: does `pay - b*takes` jump?

```python starter
import numpy as np

rng = np.random.default_rng(12)
n = 6000
score = 100*rng.beta(3.5, 3, n)
x, above = score - 60, score >= 60
# a number for each person that nobody can see
kind = rng.random(n)
takes = (kind < 0.2) | ((kind < 0.6) & above)
pay = (20 + (score/20)**2 + 5*(kind < 0.2) + 3*takes
       + rng.normal(0, 4, n))

# votes of two local lines, window of 15 points
votes, sides = np.zeros(n), []
for side, sign in ((above, 1), (~above, -1)):
    k = np.clip(1 - abs(x[side])/15, 0, None)[:, None]
    X = np.column_stack([np.ones(side.sum()), x[side]])
    G = np.linalg.solve(X.T @ (k*X), (k*X).T)
    votes[side] = sign*G[0]
    sides.append((side, X, G))

def error(y):
    # the standard error of the jump of y
    left = np.zeros(n)
    for side, X, G in sides:
        left[side] = y[side] - X @ (G @ y[side])
    return np.sqrt(((votes*left)**2).sum())

ratio = ...

def stands(b):
    # True if the outcome without b times the treatment does not jump
    y = ...
    return ...

grid = np.arange(-5, 15, 0.1)
kept = np.array([stands(b) for b in grid])
```

```python tests
right = (votes @ pay)/(votes @ takes)
assert np.isclose(ratio, right), "the jump of pay over the jump of takers"
assert kept.dtype == bool, "stands(b) answers True or False"
for b in (0.0, right, 9.0):
    t = (votes @ (pay - b*takes))/error(pay - b*takes)
    assert bool(stands(b)) == (abs(t) < 1.96), f"wrong answer at b = {b}"
assert kept.any() and not kept.all(), "some effects stand, some fall"
print(f"Takers jump by {votes @ takes:.2f}, pay by {votes @ pay:.2f}.")
print(f"The ratio is {ratio:.1f}, and the truth is 3.")
low, high = grid[kept].min(), grid[kept].max()
print(f"Effects from {low:.1f} to {high:.1f} stand.")
raw = pay[takes].mean() - pay[~takes].mean()
print(f"Takers earn {raw:.1f} more than the others.")
```

```python solution
import numpy as np

rng = np.random.default_rng(12)
n = 6000
score = 100*rng.beta(3.5, 3, n)
x, above = score - 60, score >= 60
kind = rng.random(n)
takes = (kind < 0.2) | ((kind < 0.6) & above)
pay = (20 + (score/20)**2 + 5*(kind < 0.2) + 3*takes
       + rng.normal(0, 4, n))

votes, sides = np.zeros(n), []
for side, sign in ((above, 1), (~above, -1)):
    k = np.clip(1 - abs(x[side])/15, 0, None)[:, None]
    X = np.column_stack([np.ones(side.sum()), x[side]])
    G = np.linalg.solve(X.T @ (k*X), (k*X).T)
    votes[side] = sign*G[0]
    sides.append((side, X, G))

def error(y):
    left = np.zeros(n)
    for side, X, G in sides:
        left[side] = y[side] - X @ (G @ y[side])
    return np.sqrt(((votes*left)**2).sum())

ratio = (votes @ pay)/(votes @ takes)

def stands(b):
    y = pay - b*takes
    return abs(votes @ y) < 1.96*error(y)

grid = np.arange(-5, 15, 0.1)
kept = np.array([stands(b) for b in grid])
```

hint: The jump of any column is `votes @ column`. Divide the jump of pay by the jump of `takes`.
hint: If the effect is b, `pay - b*takes` is pay without the treatment. It must not jump.
hint: Return `abs(votes @ y) < 1.96*error(y)`.
success: You tested effects instead of dividing by a noisy number, so the set would be honest even with a faint letter.

=== read | design-proof-kink | A plain curve that looks like an effect
skills: design.fuzzy-and-kinked
minutes: 10
level: advanced

Some rules do not jump, they bend. Unemployment benefit is 60 % of your last wage, up to a cap at a wage of 800 a week. Above it the benefit no longer rises. Nobody jumps anywhere, but at the cap the benefit's slope falls from 0.6 to 0.

If benefits keep people out of work longer, the weeks without work must bend at the same wage. So compare slopes instead of levels: the change in the slope of the outcome, over the change in the slope of the benefit. That is the **kink design**. Card, Lee, Pei and Weber worked out when it is valid. In Austria they found that benefits have a relatively large effect on time out of work, at low wages and at high ones [@card2015].

Here is a world where benefits do nothing at all. Weeks without work fall with the wage in a plain, smooth parabola. Forty thousand people scatter around it by 12 weeks, and lines are fitted on each side within 300 of the cap.

The method reports a kink in three of four such samples. The effect it computes says that higher benefits send people back to work *faster*, by nearly a week for every 100 of benefit.

::: statement Bending cancels for a jump and adds up for a kink
On each side of $c$ fit a straight line with weights $1 - |s_i - c|/h$. Let the mean outcome have second derivatives $m_+''$ and $m_-''$ just above and just below. For small $h$ and many observations

$$ {#eq:kink}
\begin{aligned}
\text{bias of the jump} &\approx -\tfrac{1}{20}\,h^2\,(m_+'' - m_-''),\\
\text{bias of the kink} &\approx \tfrac{2}{5}\,h\,(m_+'' + m_-'').
\end{aligned}
$$
:::

A smooth curve bends alike on both sides. For a jump the two errors are equal and cancel. For a kink one line comes out too steep and the other too flat, and the two errors add up. **A jump forgives a curve. A kink never does.**

::: proof The slope a line gives to a square
The first line was proved in [the lesson on windows](/lab/experiments-discontinuities-synthetic-control/#design-jump-window). For the second, let $u = |s - c|/h$ and fit a line to $u^2$ on $[0, 1]$ with weights $1 - u$. With $\mu_j = 1/[(j+1)(j+2)]$ its slope is

$$
\frac{\mu_0\mu_3 - \mu_1\mu_2}{\mu_0\mu_2 - \mu_1^2} = \frac{1/40 - 1/72}{1/72} = \frac45.
$$

On the right the curve holds $\tfrac12 m_+''h^2u^2$, and $u$ grows with $s$, so the slope is too large by $\tfrac25 h\,m_+''$. On the left $u$ grows as $s$ falls, so the slope is too small by $\tfrac25 h\,m_-''$. Subtract the left from the right.
:::

Fit parabolas instead, and the false kink is gone. The noise is then 3.7 times as large, as if you had asked one person in fourteen. That is the price of the design: kinks need very large files.

::: pitfall Significant, and made by the curve
Ganong and Jäger went back to the data of published kinks and found the same: the usual standard errors call smooth curves significant. Their remedy is the idea of the first module. Compute the kink at many places where the rule has none, and see where the real one stands among them [@ganong2018].
:::

::: practice If you must use a kink
- Print lines and parabolas side by side. If they differ, believe neither line.
- Compute the kink at a hundred other wages, and show the histogram with yours in it.
- Look for a kink in things fixed before: age, sex, last job.
:::

```python check
import numpy as np
from scipy.stats import norm
rng = np.random.default_rng(1)
n = 40000
wage = 2 + 12*rng.beta(2.2, 3, n)
weeks = 36 - 3.4*wage + 0.12*wage**2
x = wage - 8
def slope(h, q):
    w = np.zeros(n)
    for a, sign in ((x >= 0, 1), (x < 0, -1)):
        k = np.clip(1 - abs(x[a])/h, 0, None)[:, None]
        X = np.vander(x[a]/h, q + 1, increasing=True)
        w[a] = sign*np.linalg.solve(X.T @ (k*X), (k*X).T)[1]/h
    return w
line, bow = slope(3, 1), slope(3, 2)
kink, se = line @ weeks, 12*np.sqrt(line @ line)
found = norm.sf(1.96 - kink/se) + norm.cdf(-1.96 - kink/se)
assert round(100*found) == 75, found
assert -1.0 < kink/-0.6 < -0.85, kink/-0.6
assert abs(bow @ weeks) < 1e-6
times = np.sqrt((bow @ bow)/(line @ line))
assert round(times, 1) == 3.7 and round(times**2) == 14, times
mu = [1/((j + 1)*(j + 2)) for j in range(4)]
s = (mu[0]*mu[3] - mu[1]*mu[2])/(mu[0]*mu[2] - mu[1]**2)
assert np.isclose(s, 0.8)
assert abs(kink - 0.4*3*2*0.24) < 0.03
```

=== read | design-proof-steps | The remedy that made it worse
skills: design.window-and-bias, design.manipulation
minutes: 10
level: advanced

Many scores come in steps. The exam gives 50, 55, 60 points and nothing between. Age is known in years, firms have 49 or 50 workers. Then nobody stands just below the line. The nearest pupils have 55, and the lines must cross a gap of five points that no sample will ever fill.

How do you say how unsure you are? For years there was a standard answer: cluster the standard errors by the value of the score. It sounds careful. Pupils with the same mark share the same miss of the line, so treat each mark as one cluster.

Here is what it does to the scholarship of the last module when marks are rounded down to steps of five. The mark 60 then stands for 60 to 64, and these pupils gain 2.4 thousand on average. That is the truth to find.

| 95 % interval | Holds the truth |
|---|---|
| With ordinary robust standard errors | 95 % |
| Clustered by mark | 53 % |
| Clustered by mark, with the $t$ table for six degrees of freedom | 63 % |

The remedy costs almost half of the coverage. The window holds seven different marks, so the formula has seven clusters to learn from, and it learns that they fit the lines rather well. The intervals come out much too *short*. Kolesár and Rothe showed in 2018 that this is no accident and recommend against the practice [@kolesar2018].

But the first row is no comfort either. With steps of ten points it falls to 70 %. The honest question is how far the curve can stray inside a gap you cannot look into. No standard error knows that. You have to say it.

::: statement The largest miss
Fit a line on each side of $c$, with any positive weights, and let $w_i$ be the votes behind the jump. Suppose that on each side the mean outcome has a second derivative of at most $M$ in absolute size. Then, with $x_i = s_i - c$,

$$ {#eq:worst}
\begin{aligned}
&\big|\,\text{bias}\,\big| \le \frac M2\,\Bigl(\Bigl|\sum_{\text{above}} w_i\,x_i^2\Bigr| + \Bigl|\sum_{\text{below}} w_i\,x_i^2\Bigr|\Bigr)
\end{aligned}
$$

for every sample size and every kind of score, in steps or not. The worst curve is a plain one: it bends by $M$ on one side and by $-M$ on the other.
:::

::: proof The worst curve is a parabola
Take the people above the line. Taylor's formula with its rest is

$$
m(s_i) = m(c) + m'(c)\,x_i + \int_0^\infty (x_i - t)_+\,m''(c + t)\,dt .
$$

The votes add up to 1 and balance $x_i$. So this side misses by $\int_0^\infty G(t)\,m''(c + t)\,dt$ with $G(t) = \sum_i w_i\,(x_i - t)_+$.

This $G$ is never positive. A vote is a weight times a falling line in $x_i$, so votes are positive near the line and negative far from it. Walk outwards and add up the votes still ahead of you. The sum falls while you pass positive votes, and then it climbs back to 0. So it is negative from some point on, and positive at most before. The slope of $G$ is minus this sum. So $G$ first falls, then rises. It begins at 0, because the slope is balanced, and it ends at 0.

Hence no curve misses by more than the one with $m'' = M$ everywhere, or with $m'' = -M$. It misses by $M\,\bigl|\int G\bigr| = \tfrac M2\,\bigl|\sum_i w_i\,x_i^2\bigr|$. The same holds below the line.
:::

Now the interval can be honest. Replace 1.96 by the critical value for a miss of at most that size [@armstrong2020]. The number $M$ is yours to defend. Say for the scholarship that the slope of pay changes by at most 0.2 from one mark to the next, which makes $M = 0.04$. The interval becomes 2.4 times as long, and it held the truth in every one of 5,000 samples.

With steps of ten the pupils at the line gain 1.9 thousand on average. The interval reaches 5 thousand to each side, even at the best window. **Then these marks cannot answer the question, and only the honest interval says so.**

::: practice When the score has steps
- Count the distinct values in the window, and print the number.
- Do not cluster by the score.
- State $M$ in words a reader can judge: "From one mark to the next the slope of pay changes by at most 0.2." Show the result for twice as much, too.
- If the score was rounded from a finer one, ask for the finer one.
:::

```python check
import numpy as np
from scipy.optimize import brentq
from scipy.special import ndtr
from scipy.stats import t as student
def critical(b):
    f = lambda z: ndtr(z - b) - ndtr(-z - b) - 0.95
    return brentq(f, 1.5, b + 4)
big = 100*np.random.default_rng(9).beta(3.5, 3, 500000)
for step, told in ((5, 2.4), (10, 1.9)):
    on = (big >= 60) & (big < 60 + step)
    assert round((3*np.exp(-(big[on] - 60)/10)).mean(), 1) == told
def run(step, h, reps):
    on = (big >= 60) & (big < 60 + step)
    truth = (3*np.exp(-(big[on] - 60)/10)).mean()
    hits, reach = np.zeros(4), np.zeros(2)
    for r in range(reps):
        rng = np.random.default_rng(r)
        s = 100*rng.beta(3.5, 3, 4000)
        y = 20 + (s/20)**2 + np.where(s >= 60, 3*np.exp(-(s - 60)/10), 0)
        y = y + rng.normal(0, 6, 4000)
        # pupils, sum and sum of squares of pay at each mark
        at = np.floor(s/step).astype(int)
        n, one, two = (np.bincount(at, v) for v in (0*y + 1, y, y*y))
        x = step*np.arange(len(n)) - 60
        keep = (abs(x) < h) & (n > 0)
        n, one, two, x = n[keep], one[keep], two[keep], x[keep]
        k, up = 1 - abs(x)/h, x >= 0
        X = np.column_stack([np.ones(len(x)), up, x, x*up])
        W = np.linalg.inv(X.T @ ((k*n)[:, None]*X)) @ X.T*k
        b, w = W @ one, W[1]
        fit, G = X @ b, len(x)
        hc = np.sqrt(w**2 @ (two - 2*fit*one + n*fit**2))
        cl = np.sqrt(((w*(one - n*fit))**2).sum()*G/(G - 1))
        wide = student.ppf(0.975, G - 1)*cl if step == 5 else 0
        far = w*n*x**2
        most = 0.02*(abs(far[up].sum()) + abs(far[~up].sum()))
        honest = critical(most/hc)*hc
        reached = np.array([1.96*hc, 1.96*cl, wide, honest])
        hits += abs(b[1] - truth) < reached
        reach += reached[[0, 3]]/reps
        if r == 0:
            t = np.linspace(0, h, 200)[:, None]
            for a, v in ((up, w*n), (~up, -w*n)):
                assert (np.clip(abs(x[a]) - t, 0, None) @ v[a]).max() < 1e-9
    return G, 100*hits/reps, reach
G, five, reach = run(5, 20, 600)
assert G == 7 and abs(five[:3] - [95, 53, 63]).max() < 4.5, five
assert five[3] == 100 and round(reach[1]/reach[0], 1) == 2.4, reach
assert abs(run(10, 40, 200)[1][0] - 70) < 8
best = min(run(10, h, 20)[2][1] for h in (21, 25, 30, 40))
assert 4.7 < best < 5.3, best
```

=== quiz | design-proof-heap | A heap at the poverty line
skills: design.manipulation
minutes: 3
level: applied

Families with a poverty score below 40 receive money. The histogram shows twice as many families at 38 and 39 as at 40 and 41. What is the best next step?

- [ ] Drop the study, since the design is broken. :: Perhaps, but you do not yet know who moved, nor how far. Something may be left.
- [ ] Add the families' characteristics as controls and go on. :: Controls take care of what you recorded. A heap warns about what decided the move, which you may not have.
- [x] Ask how the score is made, and test earlier facts. :: The heap says that somebody moved families. How the score is made, and what else jumps at 40, say whom.
- [ ] Use a wider window, so that the heap weighs less. :: The moved families stay in every window, and a wide one adds bending to the trouble.
hint: A heap says that something happened. What does it not say?
explain: A heap by lot does little harm, a heap of the well connected ruins the design. How the score was made decides which it is. Then come the donut, the bounds, or another design.

=== numeric | design-proof-letter | What did the letter do?
skills: design.fuzzy-and-kinked
minutes: 3
level: applied

At 65 years people are invited to a screening. The share screened jumps from 22 % to 52 %. The cost of care over the next five years jumps by −240. What did the screening save for each person whom the letter moved?

answer: 800
tol: 1
hint: Divide the jump of the outcome by the jump of the share.
explain: The letter moved 30 people in a hundred, and all of the 240 comes from them: 240 / 0.30 = 800. For those who go anyway, or never, the line at 65 says nothing.

```python check
answer = 240/(0.52 - 0.22)
```

=== truefalse | design-proof-smooth | A perfect histogram
skills: design.manipulation
minutes: 2
level: applied

The density of the score is smooth at the line and the test for a break has p = 0.8. This proves that nobody was sorted across the line.

answer: false
hint: Remember the fourth teacher.
explain: If as many are pushed down as are lifted, the histogram does not change at all. A smooth density is what an honest line implies. It does not imply an honest line.

=== case | design-proof-loans | Small loans, large effects
skills: design.manipulation, design.fuzzy-and-kinked
minutes: 8
level: applied

A bank lends to shops with a credit score of 500 or more. Its loan officers enter the last figure, "judgement", by hand, and may add up to 20 points. A report finds that sales a year later jump by 18 % at 500.

| At the line of 500 | Jump | Standard error |
|---|---|---|
| Sales a year later | +18 % | 4 % |
| Shops with a loan | +0.60 | 0.03 |
| Age of the shop, years | +3.1 | 0.6 |
| Sales a year *before* | +13 % | 4 % |
| Shops with 490 to 499, and 500 to 509 | 210 and 214 | |

step: Which row worries you most?
- [x] Sales a year before, +13 %. :: The loan cannot have changed the past. The shops above the line were already selling more.
- [ ] The shops around the line, 210 and 214. :: They look fine, and that is all they can tell.
- [ ] Shops with a loan, +0.60 and not 1. :: Then the line only nudges. That calls for a ratio and is no sign of trouble.
explain: The balanced counts hide a trade. Officers added points for shops they liked, and may have withheld them from others.

step: How does this fit with the counts of 210 and 214?
- [x] Officers can lift some shops and hold back as many. :: Then the histogram stays smooth, and the mix of shops changes at the line.
- [ ] It does not, so the sales figures must be wrong. :: Two rows, age and past sales, tell the same story.
- [ ] Shops chose their own score, and chose it well. :: They cannot enter the last figure. The officers do.
explain: The density test looks at how many stand on each side, never at who they are.

step: What do you ask the bank for?
- [ ] More shops, for a smaller standard error. :: A more precise answer to the wrong question.
- [ ] Sales a year before as a control, and nothing else. :: That takes out the past sales you can see, and not what the officer knew beyond them.
- [x] The score as it stood before the officer's entry. :: That line nobody could touch by hand. See whether loans jump at it.
explain: The score without judgement is an honest line, if a faint one: the officers lift some shops over it anyway. If loans still jump there, divide the two jumps. The ratio is the effect for shops that the line moved. If they do not, no other table will help.
