---
course: causalml
module: causalml-heterogeneity
title: 4 · Who gains?
summary: Why the group that looks best is best by luck, how to ask a machine for the gain itself, and how to test whether there is anything to find.
---

=== read | causalml-heterogeneity-honest | A tree always finds somebody
skills: causalml.honest-groups
minutes: 10
level: advanced
figure: causalml/honest

In its fourth year the office tosses a coin for 2,000 people. On average the course adds 1.00. That is not enough for the analyst. Who gains most?

So the question goes to a tree. It tries every border in each of ten answers and keeps the one that best separates large gains from small ones. Then it cuts both halves again, which makes four groups. To be careful, only 1,000 of the people are shown to the tree, and the others are kept back.

Here are the best and the worst of the four groups, on average over 2,000 such experiments. In the first world everybody gains exactly 1.00. In the second the youngest gain 2.50 and the oldest lose 0.50.

| Gain measured on | Best group | Worst group | The best beats the worst "significantly" |
|---|---|---|---|
| **Everybody gains 1.00** | | | |
| the people who drew the groups | +2.29 | −0.33 | in 99 % |
| the people kept back | +0.99 | +1.00 | in 3 % |
| **The young gain, the old lose** | | | |
| the people who drew the groups | +2.81 | −0.84 | in 100 % |
| the people kept back | +1.76 | +0.23 | in 63 % |

Read the first line again. In a world without any difference the tree finds a group with twice the average gain, and one that loses. In 99 experiments of 100 it is even significant. Fill the same groups with other people, and nothing is left of it.

## Luck, sorted

A search for differences finds differences. That is its job. Each gain is measured with an error, here of about 0.45. The tree tries thousands of borders and keeps the ones where luck was greatest. What it shows you is a record, like the longest of ten thousand throws.

::: statement Same people, other people
1. Let a search on one sample choose a group, in any way at all. Measure the group's gain on a second, independent sample of the experiment. On average that gives the true gain of the group, and the usual interval is as good as for a group fixed in advance.
2. Let $k$ groups be fixed in advance, all with the same true gain. Let their measured gains be independent and normal with standard error $s$. The best of them then lies above the truth by $c_k\,s$ on average, and $c_k \le \sqrt{2\log k}$.
:::

| Groups $k$ | 2 | 5 | 10 | 20 | 50 | 100 |
|---|---|---|---|---|---|---|
| Luck of the best, $c_k$ | 0.56 | 1.16 | 1.54 | 1.87 | 2.25 | 2.51 |

::: proof A fixed group, and the best of k
*First.* Hold the first sample still. Then the group is fixed as well, and nobody in the second sample had a part in choosing it. So whatever is true for a group chosen in advance is true here. This holds for every first sample, and so it holds on average.

*Second.* Let $Z_1, \dots, Z_k$ be the errors in units of $s$, and $M$ the largest. Take any $t > 0$. The exponential curve bends upwards, so by Jensen's inequality

$$
e^{t\E[M]} \;\le\; \E[e^{tM}] \;\le\; \sum_{j=1}^{k} \E[e^{tZ_j}] \;=\; k\,e^{t^2/2}.
$$

Take logarithms and divide by $t$: $\E[M] \le (\log k)/t + t/2$. The right side is smallest at $t = \sqrt{2\log k}$, and there it is $\sqrt{2\log k}$.
:::

A tree is called **honest** if one half of the people draws the groups and the other half fills them with numbers. The word is from Athey and Imbens, in 2016 [@athey2016]. In their simulations honest 90 % intervals held the truth as often as they promise. The others held it in 74 to 84 % of cases. In the experiments above the figures are 90 and 42 %. Honesty has a price, and they give it as well. With fewer people to learn from, the mean squared error of the gains rises by 7 to 22 %.

**One half draws the map. The other half walks it.**

::: pitfall Twenty groups that were "in the plan"
Women and men, five age groups, four regions, five levels of schooling, with children and without, in towns and in villages. Nobody grew a tree here, and yet somebody searched twenty groups, by hand. They share people, so the best of them stands a little lower than the table says. It is still 1.6 standard errors too high before anything is true about it. In three experiments of ten it looks significant.
:::

::: practice Before you name a group
- Write down two or three groups before the experiment. These need no second half.
- Whatever a search has found is shown with numbers from people who had no part in it.
- Show the worst group beside the best, and say how many borders were tried. If every group must be judged, use a rule for [many tests](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many).
:::

```python check
import numpy as np
from scipy.stats import norm
z = np.linspace(-9, 9, 180001)
c = lambda k: np.trapz(z*k*norm.pdf(z)*norm.cdf(z)**(k - 1), z)
told = {2: 0.56, 5: 1.16, 10: 1.54, 20: 1.87, 50: 2.25, 100: 2.51}
for k, v in told.items():
    assert round(c(k), 2) == v and v <= np.sqrt(2*np.log(k)), (k, c(k))
# twenty groups made by six cuts of the same people, and no effect
few, cuts = np.random.default_rng(2), (2, 5, 4, 5, 2, 2)
inside = np.column_stack([few.integers(k, size=1500)[:, None] == np.arange(k)
                          for k in cuts])*1.0
assert inside.shape[1] == sum(cuts) == 20
top = (few.normal(size=(3000, 1500)) @ (inside/np.sqrt(inside.sum(0)))).max(1)
assert abs(top.mean() - 1.62) < 0.05 and abs((top > 1.96).mean() - 0.3) < 0.03
def effect(y, d):
    a, b = y[d == 1], y[d == 0]
    return (a.mean() - b.mean(),
            np.sqrt(a.var(ddof=1)/len(a) + b.var(ddof=1)/len(b)))
def leaves(X, z, depth=2, least=100, rule=()):
    n, p = X.shape
    if depth == 0 or n < 2*least:
        return [rule]
    order = np.argsort(X, axis=0)
    left = np.cumsum(z[order], axis=0)[least - 1:n - least]
    k = np.arange(least, n - least + 1)[:, None]
    fit = left**2/k + (z.sum() - left)**2/(n - k)
    i, j = np.unravel_index(fit.argmax(), fit.shape)
    border = X[order[i + least - 1, j], j]
    low = X[:, j] <= border
    return (leaves(X[low], z[low], depth - 1, least, (*rule, (j, 1, border)))
            + leaves(X[~low], z[~low], depth - 1, least,
                     (*rule, (j, 0, border))))
def who(X, rule):
    ok = np.ones(len(X), bool)
    for j, below, border in rule:
        ok &= (X[:, j] <= border) == below
    return ok
rng = np.random.default_rng(1)
for real, want in ((0.0, [2.29, 0.99, -0.33, 1.00]),
                   (1.5, [2.81, 1.76, -0.84, 0.23])):
    out, sure = [], []
    for _ in range(150):
        u, Z = rng.uniform(-1, 1, 2000), rng.normal(size=(2000, 9))
        d = (rng.random(2000) < 0.5)*1.0
        y = (20 - 5*u**2 + 2*Z[:, 0] + Z[:, 1] + d*(1 - real*u)
             + 2*rng.normal(size=2000))
        X, h = np.column_stack([u, Z]), np.arange(2000) < 1000
        L = leaves(X[h], 2*(2*d[h] - 1)*(y[h] - y[h].mean()))
        one = np.array([effect(y[h & who(X, r)], d[h & who(X, r)])
                        for r in L])
        two = np.array([effect(y[~h & who(X, r)], d[~h & who(X, r)])
                        for r in L])
        i, j = one[:, 0].argmax(), one[:, 0].argmin()
        out.append([one[i, 0], two[i, 0], one[j, 0], two[j, 0]])
        sure.append([(q[i, 0] - q[j, 0])/np.hypot(q[i, 1], q[j, 1]) > 1.96
                     for q in (one, two)])
    assert np.abs(np.mean(out, 0) - want).max() < 0.17, np.mean(out, 0)
    own, other = np.mean(sure, 0)
    assert own > 0.93 and (other < 0.1 if real == 0 else 0.48 < other < 0.78)
```

=== interactive | causalml-heterogeneity-dial | Sorted by luck
skills: causalml.honest-groups, causalml.testing-heterogeneity
minutes: 7
level: advanced
param: real | How fast the gain truly falls with age | 0 to 2 by 0.25 | 0
param: groups | Number of groups | 2 to 12 by 1 | 5
param: people | People in the experiment | 1000 to 9000 by 1000 | 2000

One half of the people teaches a machine what each person will gain. The machine is a plain regression on the ten answers. Then everybody is sorted by this guess and cut into groups, from the smallest guess to the largest. The gain of each group is measured twice: among those who taught the machine, and among the others.

At the start everybody gains exactly 1. What will the two rows of dots look like? When you have seen it, let the true gain fall with age.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(11)
real, groups, n = {{real}}, int({{groups}}), int({{people}})
X = rng.normal(size=(n, 10))
# the first answer is age: -1 is twenty, 1 is sixty
X[:, 0] = rng.uniform(-1, 1, n)
went = (rng.random(n) < 0.5)*1.0
gain = 1 - real*X[:, 0]
pay = (20 - 5*X[:, 0]**2 + 2*X[:, 1] + X[:, 2] + went*gain
       + 2*rng.normal(size=n))
teach = np.arange(n) < n//2

# a number whose average, among people alike, is their gain
z = 2*(2*went - 1)*(pay - pay[teach].mean())
W = np.column_stack([np.ones(n), X])
guess = W @ np.linalg.lstsq(W[teach], z[teach], rcond=None)[0]

plt.figure(figsize=(6, 3.7))
x = np.arange(1, groups + 1)
for half, name, colour, shift in (
        (teach, "those who taught the machine", "C2", -0.08),
        (~teach, "the others", "C1", 0.08)):
    order = np.argsort(guess[half])
    parts = np.array_split(np.flatnonzero(half)[order], groups)
    m, s = [], []
    for p in parts:
        a, b = pay[p][went[p] == 1], pay[p][went[p] == 0]
        m.append(a.mean() - b.mean())
        s.append(np.sqrt(a.var()/len(a) + b.var()/len(b)))
    plt.errorbar(x + shift, m, 1.96*np.array(s), fmt="o", color=colour,
                 label=name)
    print(f"{name}: from {m[0]:+.2f} to {m[-1]:+.2f}")
plt.plot(x, [gain[p].mean() for p in parts], color="C3", ls=":",
         label="the truth for the others")
plt.xlabel("groups, sorted by the machine's guess")
plt.ylabel("gain measured")
plt.legend(loc="upper left")
```

The dots of the teachers climb a staircase that does not exist. The machine learned their luck and then sorted them by it. The others stay near 1 from left to right.

With a true fall of 1.5 both rows climb. Even then the teachers' staircase is steeper than the truth. More people make it less wrong. They never make it honest.

=== code | causalml-heterogeneity-tree | Two files, and only one of them is true
skills: causalml.honest-groups
minutes: 12
level: advanced

Two offices send you a file each, 2,000 people and a coin toss in both. In one of them everybody gains the same. In the other the gain depends on something on the form.

One tree is grown for each file, on the first 1,000 people. The output comes in two parts. Read the first: the rules that each tree found, and the gains among the people who drew them. Then decide which file is the true one, *before* you read the second part.

```python
import numpy as np

def effect(y, d):
    a, b = y[d == 1], y[d == 0]
    return (a.mean() - b.mean(),
            np.sqrt(a.var(ddof=1)/len(a) + b.var(ddof=1)/len(b)))

def groups(X, z, depth=2, least=100, rule=()):
    # cut where the mean of z differs most between the two sides
    n, p = X.shape
    if depth == 0 or n < 2*least:
        return [rule]
    order = np.argsort(X, axis=0)
    left = np.cumsum(z[order], axis=0)[least - 1:n - least]
    k = np.arange(least, n - least + 1)[:, None]
    fit = left**2/k + (z.sum() - left)**2/(n - k)
    i, j = np.unravel_index(fit.argmax(), fit.shape)
    border = X[order[i + least - 1, j], j]
    low = X[:, j] <= border
    return (groups(X[low], z[low], depth - 1, least,
                   (*rule, (j, "up to", border)))
            + groups(X[~low], z[~low], depth - 1, least,
                     (*rule, (j, "above", border))))

def who(X, rule):
    ok = np.ones(len(X), bool)
    for j, side, border in rule:
        ok &= (X[:, j] <= border) == (side == "up to")
    return ok

def office(rng, fall, n=2000):
    X = rng.normal(size=(n, 10))
    X[:, 0] = rng.uniform(20, 60, n)
    u, went = (X[:, 0] - 40)/20, (rng.random(n) < 0.5)*1.0
    pay = (20 - 5*u**2 + 2*X[:, 1] + X[:, 2] + went*(1 - fall*u)
           + 2*rng.normal(size=n))
    return X, went, pay

rng = np.random.default_rng(346)
# in one file the gain falls with age: which one is drawn by lot
key = rng.permutation([0.0, 1.5])
files = {name: office(rng, fall) for name, fall in zip("AB", key)}
names = ["age"] + [f"answer {j}" for j in range(2, 11)]
found = {}
print("gains among those who drew the groups")
for file, (X, went, pay) in files.items():
    first = np.arange(len(pay)) < 1000
    # for a coin toss: the mean of z among people alike is their gain
    z = 2*(2*went - 1)*(pay - pay[first].mean())
    for rule in groups(X[first], z[first]):
        text = ", ".join(
            f"{names[j]}{'<=' if side == 'up to' else '>'}{border:.1f}"
            for j, side, border in rule)
        inside = who(X, rule)
        own, others = (effect(pay[inside & half], went[inside & half])
                       for half in (first, ~first))
        found[file, text] = own, others
        print(f"{file}: {text:25s}{own[0]:+.2f} ({own[1]:.2f})")

print("\nWhich file is the true one?\nDecide, then read on.\n")
print("the same groups among the other 1,000")
for (file, text), (own, others) in found.items():
    print(f"{file}: {text:25s}{others[0]:+.2f} ({others[1]:.2f})")
print("the key: the gain falls with age in", "AB"[key.argmax()])
```

Both trees say that the old lose, each by almost two standard errors. In file A that was luck. The people above 54 whom the tree had seen lost 0.96, and the others gained 1.31. In file B the border at forty holds for strangers too: about 2 below it, 0.2 above.

Look at the second cuts of file B, on answer 5. They were invented as well. Among the others the two halves hardly differ. A tree may be right about its first border and wrong about the next one, and only the other people know.

```python check
assert key.tolist() == [0.0, 1.5]
A = np.array([v for (f, _), v in found.items() if f == "A"])
B = np.array([v for (f, _), v in found.items() if f == "B"])
assert len(A) == 3 and len(B) == 4
assert round(A[2, 0, 0], 2) == -0.96 and round(A[2, 1, 0], 2) == 1.31
assert A[:, 1, 0].min() > 0.6 and A[:, 1, 0].max() < 1.4, A[:, 1]
assert B[:2, 1, 0].min() > 1.8 and np.abs(B[2:, 1, 0] - 0.2).max() < 0.05
assert all(r.startswith("age") for _, r in found)
```

=== read | causalml-heterogeneity-learner | Ask for the gain, not for two pays
skills: causalml.testing-heterogeneity
minutes: 11
level: advanced

Places are rare this year. A lottery gives the course to one person in ten, and everybody gains exactly 1.00 from it. You want a gain for each person. The obvious way: one forest learns pay from the 200 who went, another from the 1,800 who stayed. Ask both about the same person and subtract.

| Gain found, on average over 60 offices | under 25 | 35 to 45 | over 55 |
|---|---|---|---|
| two forests, subtracted | +1.92 | +0.65 | +1.91 |
| one forest that is asked for the gain | +1.14 | +0.88 | +1.18 |

The two forests tell a fine story: the young and the old gain three times as much as people of forty. There is nothing behind it.

Pay is highest at forty. The forest of 1,800 people sees this hill well. The forest of 200 has fewer to look at, takes wider averages, and draws a flatter hill. Each forecast is decent. But their difference shows where one hill is flatter than the other, and calls it a gain.

**Subtract two blurred pictures, and you see the blur.**

::: statement The gain as a question of its own
Let the outcome be $y = \mu_0(x) + \tau(x)\,d + \varepsilon$ with $\E[\varepsilon \mid x, d] = 0$. Let $\mu(x) = \E[y \mid x]$, let $e(x)$ be the chance of treatment, and $v = d - e(x)$. Then for every function $t(x)$

$$ {#eq:gain}
\begin{aligned}
&\E\big[(y - \mu(x) - t(x)\,v)^2\big]\\
&= \E[\varepsilon^2] + \E\big[e(x)(1-e(x))\,(t(x) - \tau(x))^2\big].
\end{aligned}
$$

So among all functions the true gain $\tau(x)$ makes the left side smallest. Where $0 < e(x) < 1$, it is the only one.
:::

::: proof One line and a cross term
Take the mean of the first equation given $x$ and subtract it: $y - \mu(x) = \tau(x)\,v + \varepsilon$. Put this into the left side. The bracket becomes $\varepsilon + (\tau(x) - t(x))\,v$. Square it. The cross term averages to zero, because $\varepsilon$ has mean zero given $x$ and $d$. Given $x$, the mean of $v^2$ is $e(x)(1-e(x))$.
:::

This is the formula of [leftover on leftover](/lab/causal-machine-learning/#causalml-orthogonal-floor), used as a target. First forecast pay and the chance, for each person by strangers. Then let a machine look for the function $t(x)$ that makes the average on the left smallest. Nie and Wager named it the **R-learner** and showed that the first two forecasts may be rather rough [@nie2021]. In an experiment the chance is known, and only one forecast is left to make.

Any machine that accepts weights can do the second step. It forecasts the number $(y - \hat\mu)/(d - \hat e)$ with the weight $(d - \hat e)^2$. A forest whose trees look for differences in the gain is called a **causal forest**. Wager and Athey introduced it in 2018, on outcomes as they stand [@wager2018]. Athey, Tibshirani and Wager then took the two forecasts out first, as it is done here [@athey2019].

::: example One person's number
With a fair coin the weights are all equal, and the number is $\pm 2(y - \hat\mu)$, plus for those who went and minus for those who stayed. A woman went and earned 17.1, where 15.9 was forecast. Her number is +2.4. A man stayed and earned 21.0 instead of 20.5. His is −1.0. For one person that is almost pure noise. Averaged over people who are alike, it is their gain.
:::

## How far to trust it

There are other recipes, and no best one. The X-learner is made for cases where one group is much larger than the other [@kunzel2019]. The DR-learner forecasts the [doubly robust score](/lab/causal-machine-learning/#causalml-robust-twice) of each person [@kennedy2023]. When the inventors of the X-learner compared the recipes, none was best everywhere.

And no recipe sees one person's gain, because nobody both goes and stays. Cattaneo, Klusowski and Yu added a warning in 2025. A tree that cuts greedily can stay badly wrong at single points even in huge samples, honest or not, although its average mistake is small [@cattaneo2025]. **Use a guess to sort people. Do not use it to promise anybody anything.**

::: pitfall The people the forest is surest about
A list of the ten people with the largest guessed gains is a list of the ten luckiest corners of the forest. Show groups of hundreds, and measure them on others.
:::

::: practice Before you believe a personal gain
- Do not subtract two machines that learned from groups of different size.
- Take the chance from the design if there was a lot, and forecast it if not.
- Compare the machine with a plain line in age and two other answers. If it does not beat that on new people, use the line.
:::

```python check
import numpy as np
assert round(2*(17.1 - 15.9), 1) == 2.4 and round(-2*(21.0 - 20.5), 1) == -1
rng = np.random.default_rng(1)
n = 1000000
x = rng.uniform(-1, 1, n)
e, tau, t = 0.3 + 0.2*x, 1 - 1.5*x, 0.5 + x**2
d = (rng.random(n) < e)*1.0
eps = rng.normal(size=n)
y = 3*x + tau*d + eps
left = np.mean((y - (3*x + tau*e) - t*(d - e))**2)
right = np.mean(eps**2) + np.mean(e*(1 - e)*(t - tau)**2)
assert abs(left - right) < 0.01, (left, right)
def grow(X, y, rng, depth, least):
    # a tree is a number, or an answer, a border and two smaller trees
    n, p = X.shape
    if depth == 0 or n < 2*least:
        return y.mean()
    # each split may look at half of the answers
    half = rng.permutation(p)[:p//2]
    order = np.argsort(X[:, half], axis=0)
    left = np.cumsum(y[order], axis=0)[least - 1:n - least]
    k = np.arange(least, n - least + 1)[:, None]
    fit = left**2/k + (y.sum() - left)**2/(n - k)
    i, j = np.unravel_index(fit.argmax(), fit.shape)
    row, j = order[i + least - 1, j], half[j]
    border = X[row, j]
    low = X[:, j] <= border
    return (j, border, grow(X[low], y[low], rng, depth - 1, least),
            grow(X[~low], y[~low], rng, depth - 1, least))

def ask(tree, X):
    if not isinstance(tree, tuple):
        return np.full(len(X), tree)
    j, border, below, above = tree
    low = X[:, j] <= border
    out = np.empty(len(X))
    out[low], out[~low] = ask(below, X[low]), ask(above, X[~low])
    return out

def forest(X, y, rng, trees=20, depth=6, least=20):
    n, grown = len(y), []
    for _ in range(trees):
        drawn = rng.integers(n, size=n)
        grown.append(grow(X[drawn], y[drawn], rng, depth, least))
    return lambda Z: np.mean([ask(tree, Z) for tree in grown], axis=0)
out = []
for _ in range(12):
    n = 2000
    X = rng.normal(size=(n, 10))
    X[:, 0] = rng.uniform(-1, 1, n)
    d = (rng.random(n) < 0.1)*1.0
    y = (20 - 5*X[:, 0]**2 + 2*X[:, 1] + X[:, 2] + 1.0*d
         + 2*rng.normal(size=n))
    Q = rng.normal(size=(600, 10))
    Q[:, 0] = np.repeat([-0.875, 0.0, 0.875], 200) + rng.uniform(-0.125, 0.125, 600)
    T = (forest(X[d == 1], y[d == 1], rng)(Q)
         - forest(X[d == 0], y[d == 0], rng)(Q))
    out.append(T.reshape(3, 200).mean(1))
young, middle, old = np.mean(out, 0)
assert young > 1.45 and old > 1.45 and middle < 0.95, (young, middle, old)
```

=== code | causalml-heterogeneity-forest | One guess for each person
skills: causalml.testing-heterogeneity, causalml.honest-groups
minutes: 12
level: advanced

A fair coin again, 2,000 people, and this time gains differ. They fall with age: 2.5 for the youngest, 1 at forty, −0.5 for the oldest. The other nine answers have nothing to do with the gain.

Two machines guess the gain of 500 people whom they have never met. One subtracts two forests. The other asks one forest for the gain. Each dot is a person. Which cloud will lie closer to the truth, and will either of them see that only age counts?

```python
import numpy as np
import matplotlib.pyplot as plt

def grow(X, y, rng, depth, least):
    # a tree is a number, or an answer, a border and two smaller trees
    n, p = X.shape
    if depth == 0 or n < 2*least:
        return y.mean()
    # each split may look at half of the answers
    half = rng.permutation(p)[:p//2]
    order = np.argsort(X[:, half], axis=0)
    left = np.cumsum(y[order], axis=0)[least - 1:n - least]
    k = np.arange(least, n - least + 1)[:, None]
    fit = left**2/k + (y.sum() - left)**2/(n - k)
    i, j = np.unravel_index(fit.argmax(), fit.shape)
    row, j = order[i + least - 1, j], half[j]
    border = X[row, j]
    low = X[:, j] <= border
    return (j, border, grow(X[low], y[low], rng, depth - 1, least),
            grow(X[~low], y[~low], rng, depth - 1, least))

def ask(tree, X):
    if not isinstance(tree, tuple):
        return np.full(len(X), tree)
    j, border, below, above = tree
    low = X[:, j] <= border
    out = np.empty(len(X))
    out[low], out[~low] = ask(below, X[low]), ask(above, X[~low])
    return out

def forest(X, y, rng, trees=15, depth=5, least=25):
    n, grown = len(y), []
    for _ in range(trees):
        drawn = rng.integers(n, size=n)
        grown.append(grow(X[drawn], y[drawn], rng, depth, least))
    return lambda Z: np.mean([ask(tree, Z) for tree in grown], axis=0)

rng = np.random.default_rng(6)
n = 2000
X = rng.normal(size=(n + 500, 10))
X[:, 0] = rng.uniform(20, 60, n + 500)
u = (X[:, 0] - 40)/20
gain = 1 - 1.5*u
went = (rng.random(n + 500) < 0.5)*1.0
pay = (20 - 5*u**2 + 2*X[:, 1] + X[:, 2] + went*gain
       + 2*rng.normal(size=n + 500))
old, new = np.arange(n), np.arange(n, n + 500)

# one: two forests, subtracted
went_in, stayed = old[went[:n] == 1], old[went[:n] == 0]
two = (forest(X[went_in], pay[went_in], rng)(X[new])
       - forest(X[stayed], pay[stayed], rng)(X[new]))

# two: forecast pay by strangers, then ask for the gain
fold, left = rng.permutation(n) % 2, np.zeros(n)
for k in (0, 1):
    teach, judge = old[fold != k], old[fold == k]
    left[judge] = pay[judge] - forest(X[teach], pay[teach], rng)(X[judge])
one = forest(X[old], left/(went[old] - 0.5), rng)(X[new])

plt.figure(figsize=(6, 3.9))
for guess, name, colour in ((two, "two forests, subtracted", "C2"),
                            (one, "one forest for the gain", "C1")):
    plt.plot(X[new, 0], guess, "o", ms=3, alpha=0.55, color=colour,
             label=name)
    miss = np.sqrt(np.mean((guess - gain[new])**2))
    print(f"{name:23s}  off by {miss:.2f}")
line = np.argsort(X[new, 0])
plt.plot(X[new, 0][line], gain[new][line], color="C3", lw=3, zorder=5,
         label="the truth")
plt.xlabel("age")
plt.ylabel("gain guessed for a person")
plt.legend()
```

Asked for the gain, the forest is closer: its typical mistake is 0.59, against 0.85 for the difference of two. Both see that the young gain and the old lose.

Now look at one age, say 45. All these people gain the same, 0.6. Yet their dots are scattered over two units or more. That is the work of the other nine answers, which have nothing to do with the gain. The middle of the cloud tells you something. A single dot tells you little.

```python check
miss = lambda g: np.sqrt(np.mean((g - gain[new])**2))
assert round(miss(one), 2) == 0.59 and round(miss(two), 2) == 0.85
at45 = abs(X[new, 0] - 45) < 1.5
assert np.ptp(one[at45]) > 1.5 and np.ptp(two[at45]) > 2.5
assert round(1 - 1.5*0.25, 1) == 0.6
```

=== read | causalml-heterogeneity-test | Wrong about everybody, and still right
skills: causalml.testing-heterogeneity
minutes: 11
level: advanced

Between 1974 and 1981 about 2,000 American households received a health plan by lot. Some paid nothing for a visit to the doctor. The others paid a part. More than 5,800 people took part, and it remains the most famous experiment on health insurance [@arondine2013]. People with free care went to the doctor about one time more a year: 3.7 visits instead of 2.6, with each person counted once.

Who responds most? The file gives five facts on each person's health. Show them to a forest, for one half of the families, and let it guess everybody's response. The guesses run from about −0.2 to 3.4 visits. Then sort people by the guess, and measure.

| Extra visits with free care | Lowest third of the guesses | Middle | Highest third |
|---|---|---|---|
| families that taught the forest | +0.25 | +0.91 | +1.90 |
| the other families | +1.12 | +0.89 | +1.19 |

These are medians over 100 cuts into halves. On its own families the forest is a triumph: those at the top respond more than seven times as strongly as those at the bottom. On other families it seems to know nothing. Is there a test for that?

There is, and it is a regression with one line more than usual. It does not ask whether the guess is *right*. It asks whether the guess *knows something*.

::: statement The slope on a guess
In an experiment with a fixed chance $e$, let $\tau(x)$ be the true gains. Let $S(x)$ be any guess at all, made without the people of this sample. Regress $y$ on a constant, on $S$, on $d - e$, and on $(d - e)(S - \E S)$. In a large sample the last two coefficients are

$$ {#eq:slope}
\beta_1 = \E[\tau(x)], \qquad \beta_2 = \frac{\Cov(\tau(x), S(x))}{\Var(S(x))}.
$$

So if everybody gains the same, $\beta_2 = 0$, however foolish or clever the guess may be.
:::

::: proof Why the design does the work
The lot has nothing to do with $x$. So $d - e$ is unrelated to every function of $x$, and it averages to zero. The products $(d-e)$ and $(d-e)(S - \E S)$ are therefore unrelated to the constant and to $S$. They are unrelated to each other as well, because $\E[(d-e)^2(S - \E S)] = e(1-e)\,\E[S - \E S] = 0$.

So each of the two coefficients can be found alone, as a covariance over a variance. Write $y = \mu_0(x) + \tau(x)\,d + \varepsilon$. For the last one

$$
\beta_2 = \frac{\E[(d-e)(S-\E S)\,y]}{\E[(d-e)^2(S-\E S)^2]} = \frac{e(1-e)\,\E[(S-\E S)\,\tau(x)]}{e(1-e)\,\Var(S)}.
$$

Here $\E[(d-e)\,d] = e(1-e)$ was used. The first coefficient follows with $1$ in the place of $S - \E S$.
:::

The guess may be ten times too large, or turned upside down. If the slope is not zero, gains differ. **A guess can be wrong about everybody and still prove that people differ.** A slope of 1 says more: where the guess rises by one, the gain does too.

For the health plans the median slope is 1.49 (0.42) on the families that taught the forest, and 0.05 (0.38) on the others. In every one of the 100 cuts the first is significant, and in none of them the second. Another hundred cuts gave 100 and 2. The forest had a story, and other families do not know it.

This is the test of Chernozhukov, Demirer, Duflo and Fernández-Val [@chernozhukov2025]. They also sort people into groups by the guess, as in the table. And they cut into halves many times and report medians, because one cut is one throw of the dice. Another summary asks how much is gained by treating the top of the list first [@yadlowsky2025].

## Sixteen times as many people

A slope near zero does not prove that all gain alike. [What a zero can say](/lab/experiments-discontinuities-synthetic-control/#design-experiment-power) depends on what the sample could have seen. Let an average gain have the standard error $s$. Measured in one half of the people it has $\sqrt2\,s$, and the *difference* between two halves has $2s$.

Suppose now that the difference is half as large as the average gain, which would be a lot. Its t statistic is then a quarter of the average's. To raise it to the same height you need $4^2 = 16$ times as many people. Experiments are planned for an average. For the question who gains they are usually far too small.

::: pitfall Significant here, not significant there
"The course works for women, t = 2.4, and not for men, t = 1.1." That is no difference between women and men. The difference has a t statistic of its own. Here it is about 0.9, if the two gains are equally precise.
:::

::: practice The order of work
1. Learn the guess on one half and test its slope on the other. Repeat with other cuts and report the medians.
2. If the slope is clear, show the groups, measured on people who taught nothing.
3. If it is not, say how large a difference the sample could have seen.
:::

```python check
import numpy as np
rng = np.random.default_rng(1)
n, e = 1000000, 0.3
x = rng.normal(size=n)
d = (rng.random(n) < e)*1.0
tau, S = 1 + 0.5*x, 3 - 2*x + x**2
y = x**2 + tau*d + rng.normal(size=n)
W = np.column_stack([np.ones(n), S, d - e, (d - e)*(S - S.mean())])
b = np.linalg.lstsq(W, y, rcond=None)[0]
assert abs(b[2] - tau.mean()) < 0.02
assert abs(b[3] - np.cov(tau, S)[0, 1]/S.var()) < 0.01, b
assert 4**2 == 16 and round((2.4 - 1.1)/np.sqrt(2), 1) == 0.9
```

=== codechallenge | causalml-heterogeneity-slope | Does the guess know anything?
skills: causalml.testing-heterogeneity
minutes: 10
level: advanced

Write `slope_test(y, d, e, guess)`. It gets the outcome, the lot, the chance and a guess made by somebody who never saw these people. It returns the slope on the guess and its t statistic, with robust standard errors.

The tests send two guesses. One is wildly wrong about everybody and still knows something. The other knows nothing at all.

```python starter
import numpy as np

def robust(y, W):
    # least squares and robust standard errors
    A = np.linalg.inv(W.T @ W)
    b = A @ W.T @ y
    r = y - W @ b
    return b, np.sqrt(np.diag(A @ (W.T*r**2) @ W @ A))

def slope_test(y, d, e, guess):
    lot = ...                # the lot, centred
    centred = ...            # the guess, centred
    W = np.column_stack([np.ones(len(y)), guess, lot, ...])
    b, se = robust(y, W)
    return b[3], b[3]/se[3]
```

```python tests
rng = np.random.default_rng(7)
def study(fall, n=2000, e=0.3):
    x, other = rng.uniform(-1, 1, n), rng.normal(size=n)
    d = (rng.random(n) < e)*1.0
    y = 3*x**2 + d*(1 - fall*x) + rng.normal(size=n)
    return y, d, e, x, other
y, d, e, x, other = study(fall=1.0)
upside_down = 50 + 10*x
slope, t = slope_test(y, d, e, upside_down)
assert abs(slope + 0.1) < 0.03, "the slope here is close to -0.1"
assert abs(slope_test(y, d, e, upside_down + 1000)[0] - slope) < 1e-6, \
    "adding a constant to the guess must change nothing"
print(f"wrong about everybody: slope {slope:+.3f}, t {t:.1f}")
false = 0
for _ in range(400):
    y, d, e, x, other = study(fall=0.0)
    false += abs(slope_test(y, d, e, x**2 + other)[1]) > 1.96
print(f"equal gains: a false alarm in {false/400:.1%} of the studies")
assert false/400 < 0.09, "too many false alarms: use robust errors"
```

```python solution
import numpy as np

def robust(y, W):
    A = np.linalg.inv(W.T @ W)
    b = A @ W.T @ y
    r = y - W @ b
    return b, np.sqrt(np.diag(A @ (W.T*r**2) @ W @ A))

def slope_test(y, d, e, guess):
    lot = d - e
    centred = guess - guess.mean()
    W = np.column_stack([np.ones(len(y)), guess, lot, lot*centred])
    b, se = robust(y, W)
    return b[3], b[3]/se[3]
```

hint: The lot is centred by its chance: `d - e`.
hint: The last column is the product of the two centred columns.
hint: `np.column_stack([np.ones(len(y)), guess, lot, lot*centred])`.
success: One more column, and any machine in the world can be called to account.

=== code | causalml-heterogeneity-rand | A forest with a story, and 2,000 families
skills: causalml.testing-heterogeneity, causalml.honest-groups
minutes: 14
level: advanced

The experiment on health insurance, as it ships with the lab. The file has a row for each person and year. It names neither people nor families, but their rows follow one another. So a person is read here as a run of rows with the same traits, and a family as a run with the same plan. That gives 5,294 and 2,259, near the real numbers and not equal to them.

Half of the families teach a forest who responds to free care. Then the slope test is run twice: on the families that taught, and on the others. The errors are clustered by family, because plans were given to families.

You have seen the medians of a hundred such cuts: a slope of 1.49 on the families that taught, and 0.05 on the others. This is one cut. Write down how far from these it may land.

```python
import numpy as np
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
plan = ["lncoins", "idp", "lpi", "fmde"]
traits = ["physlm", "disea", "hlthg", "hlthf", "hlthp"]

def runs(columns):
    # a new number wherever one of the columns changes
    return (d[columns] != d[columns].shift()).any(axis=1).cumsum()
people = d.assign(family=runs(plan)).groupby(runs(plan + traits)).mean()
X = people[traits].to_numpy()
visits = people["mdvis"].to_numpy()
free = ((people["lncoins"] == 0) & (people["idp"] == 0)).to_numpy(float)
family = people["family"].to_numpy(int)

def grow(X, z, depth=3, least=100):
    n = len(z)
    if depth == 0 or n < 2*least:
        return z.mean()
    order = np.argsort(X, axis=0, kind="stable")
    left = np.cumsum(z[order], axis=0)[least - 1:n - least]
    k = np.arange(least, n - least + 1)[:, None]
    fit = left**2/k + (z.sum() - left)**2/(n - k)
    # no border between two equal values
    line = np.take_along_axis(X, order, axis=0)
    fit[line[least - 1:n - least] == line[least:n - least + 1]] = 0
    i, j = np.unravel_index(fit.argmax(), fit.shape)
    if fit[i, j] == 0:
        return z.mean()
    border = line[i + least - 1, j]
    low = X[:, j] <= border
    return (j, border, grow(X[low], z[low], depth - 1, least),
            grow(X[~low], z[~low], depth - 1, least))

def ask(tree, X):
    if not isinstance(tree, tuple):
        return np.full(len(X), tree)
    j, border, below, above = tree
    return np.where(X[:, j] <= border, ask(below, X), ask(above, X))

def cluster(y, W, group):
    A = np.linalg.inv(W.T @ W)
    b = A @ W.T @ y
    k = np.unique(group, return_inverse=True)[1]
    S = np.zeros((k.max() + 1, W.shape[1]))
    np.add.at(S, k, W*(y - W @ b)[:, None])
    return b, np.sqrt(np.diag(A @ S.T @ S @ A))

rng = np.random.default_rng(10)
names = np.unique(family)
teach = np.isin(family, rng.permutation(names)[:len(names)//2])
e = free[teach].mean()

# the gain as a target: draw people with the weight (d - e)^2
z = (visits - visits[teach].mean())/(free - e)
weight = (free - e)**2*teach
guess = 0
for _ in range(30):
    drawn = rng.choice(len(z), teach.sum(), p=weight/weight.sum())
    guess = guess + ask(grow(X[drawn], z[drawn]), X)/30

print(f"{len(X):,} people, {len(names):,} families")
print(f"guesses from {guess.min():.1f} to {guess.max():.1f} extra visits\n")
result = {}
for name, half in (("taught the forest", teach),
                   ("other families", ~teach)):
    y, S, v = visits[half], guess[half], free[half] - free[half].mean()
    W = np.column_stack([np.ones(len(y)), S, v, v*(S - S.mean())])
    b, se = cluster(y, W, family[half])
    third = np.digitize(S, np.quantile(S, [1/3, 2/3]))
    gains = [y[(third == k) & (v > 0)].mean()
             - y[(third == k) & (v < 0)].mean() for k in range(3)]
    result[name] = (b[3], se[3], gains)
    print(f"{name}: slope {b[3]:+.2f} ({se[3]:.2f})")
    print("   thirds ", "  ".join(f"{g:+.2f}" for g in gains))
```

On the families that taught it, the forest looks brilliant. Its slope stands almost four standard errors from zero, and the highest third responds five times as strongly as the lowest. On the other families the slope is 0.12, and the thirds go down and up again. Over the hundred cuts the first slope ran from 0.96 to 3.03 and the second from −0.71 to 0.85. A single cut can say almost anything in between, so report the median.

Be careful with the sentence that follows from this. It is not "all people respond alike". These five facts about health, in a sample of this size, do not show who responds. Income, distance to a doctor or a sick child might, and they are not in the file.

Two limits belong to the experiment itself. The plans were drawn by lot within a place and a month of enrolment. The file has neither, so one chance for everybody is a simplification. And of those who were offered free care 12 % refused or left, but up to 37 % of those who were offered a plan with a price [@arondine2013]. A lottery is only as good as the people who accept its result. What is left when [people leave](/lab/experiments-discontinuities-synthetic-control/#design-experiment-leavers) is a lesson of its own.

```python check
assert len(X) == 5294 and len(names) == 2259
own, others = result["taught the forest"], result["other families"]
assert 3.5 < own[0]/own[1] < 4 and abs(others[0]/others[1]) < 1
assert round(others[0], 2) == 0.12 and 4.5 < own[2][2]/own[2][0] < 5.5
assert round(visits[free == 1].mean(), 1) == 3.7
assert round(visits[free == 0].mean(), 1) == 2.6
```

=== numeric | causalml-heterogeneity-sixteen | Women gain more, or so it seems
skills: causalml.testing-heterogeneity
minutes: 4
level: advanced

An experiment with 4,000 people and a fair coin finds an average gain of 1.0 with a standard error of 0.2, five standard errors from zero. Half of the people are women. They gain 1.2, and the men 0.8. Noise is the same everywhere.

How many standard errors from zero is the difference between women and men?

answer: 1
tol: 0.03
hint: Half of the people have a standard error that is √2 times as large.
explain: Each half has 0.2 × √2 = 0.283. The difference has √2 times that, 0.4. So 0.4 stands one standard error from zero. The average was five.

```python check
answer = (1.2 - 0.8)/(0.2*2**0.5*2**0.5)
```

=== quiz | causalml-heterogeneity-flat | The slope is 0.1
skills: causalml.testing-heterogeneity
minutes: 3
level: advanced

A bank tries a reminder letter on 6,000 customers. A forest learns from one half who responds. On the other half the slope on its guess is 0.1, with a standard error of 0.4. What have you learned?

- [ ] All customers respond alike. :: The interval runs from −0.7 to 0.9. Large differences may still be hiding there.
- [x] This guess does not visibly know who responds. :: That is what the slope tests, and no more.
- [ ] The letter does not work. :: The slope says nothing about the average. That is the other coefficient.
- [ ] The forest needs more trees, since a good one has a slope of 1. :: If there is nothing to know, no number of trees will find it.
hint: Whom does the slope judge, the customers or the guess?
explain: No slope means no knowledge in this guess, at this sample size. Say how large a difference the 3,000 others could have shown.

=== case | causalml-heterogeneity-mail | Whom should the shop write to?
skills: causalml.honest-groups, causalml.testing-heterogeneity
minutes: 9
level: advanced

A shop sent a voucher to a random half of 200,000 customers. A network then learned from 100,000 of them whose spending the voucher raises. The marketing team shows this table and wants to write only to the best tenth from now on.

| Extra spending with the voucher | Lowest tenth of the guesses | Middle | Best tenth | Slope on the guess (standard error) |
|---|---|---|---|---|
| customers who taught the network | −0.30 | +0.95 | +3.10 | 1.02 (0.05) |
| the other 100,000 | +0.85 | +0.90 | +1.20 | 0.12 (0.05) |

A voucher costs 0.60 for each customer who gets it. The standard error of a tenth is 0.15 in the second row.

step: The team quotes +3.10. What do you tell them?
- [ ] It is fine, since the network learned from 100,000 customers. :: The number is large because the same customers taught the network and filled its table.
- [x] Quote +1.20, from customers who taught nothing. :: Their luck had no part in the sorting.
- [ ] Quote the average of the two, +2.15. :: One of the two is wrong by construction. Averaging keeps half of the error.
explain: A network that sorts its own teachers sorts their luck.

step: The slope on the others is 0.12 (0.05). What does it say?
- [ ] The network is useless, because its slope is far from 1. :: Its guesses are eight times too large. They still sort a little.
- [ ] Nothing, because 0.12 is close to zero. :: It is 2.4 standard errors from zero, and that is what counts here.
- [x] The network knows something, and exaggerates it about eight times. :: Where the guess rises by 1, the gain rises by 0.12.
explain: Not zero, so customers differ and the guess has a trace of it. Not 1, so the guesses cannot be read as gains.

step: Should the shop write only to the best tenth?
- [x] No, it should write to every customer. :: Even the lowest tenth gains 0.85, more than the 0.60 that a voucher costs.
- [ ] Yes, because it gains the most. :: It gains most for each voucher. The other nine tenths would be worth it too.
- [ ] No, because the test has shown that all customers are alike. :: It has shown the opposite, faintly.
explain: Sorting matters only if some group falls below the cost. Here none does. The next module is about such decisions.

```python check
assert round(0.12/0.05, 1) == 2.4 and 8 <= round(1/0.12) <= 9
assert 0.85 > 0.60
```
