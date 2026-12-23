---
course: causalml
module: causalml-orthogonal
title: 2 · Mistakes that multiply
summary: How to ask two imperfect forecasts so that their mistakes shrink each other, and why no machine may judge a person it has met.
---

=== read | causalml-orthogonal-floor | A fifth of a fifth is almost nothing
skills: causalml.orthogonal-scores
minutes: 10
level: advanced
figure: causalml/orthogonal

In its second year the office is bigger: 2,000 people, ten answers from each. Pay bends with age now, and people of about forty earn the most. The office sends mostly the young and the old.

And this time the course works. It adds exactly 1.00, in thousands a year, to everybody's pay. Nobody who sees only the file knows any of this.

Here is what five analysts would report, on average over 200 such offices.

| What is taken away before comparing | Effect found | Interval holds the truth |
|---|---|---|
| nothing | −1.12 | 0 % |
| a straight line in the ten answers | −0.56 | 0 % |
| a forest's forecast of pay, learned from those who stayed | −0.32 | 0 % |
| the same forest's forecasts of pay **and of the course** | +0.75 | 41 % |
| the same two forecasts from a better learner | +0.99 | 94 % |

Compare rows three and four. The forest did not become a better forecaster. It was asked a second question, who goes to the course, and four fifths of its bias are gone.

How can one poor forecast repair another?

## Two mistakes that must meet

A forest forecasts by averaging people who are alike, so its curves come out too flat. It expects too much pay for the young and the old. Measured against this forecast they fall short. They are also the ones who went, so every mistake in the forecast is charged to the course.

Now let the forest forecast who goes as well. You no longer compare those who went with those who did not. You compare surprises: do people who went *against the forecast* also earn more than forecast? A mistake about pay spoils this comparison only where the forecast of the course is wrong about the same people.

**Mistakes that add up must be tiny. Mistakes that multiply may be middling.**

::: statement What two imperfect forecasts cost
Let $y = \tau d + g(x) + \varepsilon$ and $d = e(x) + v$. Here $v$ has mean zero given $x$, and $\varepsilon$ has mean zero given $x$ and $d$. Write $\mu(x) = \E[y \mid x]$ for the [mean among people alike](/lab/statistical-foundations-simulation-asymptotics/#foundations-probability-guide).

1. **Exact forecasts.** What they leave over obeys $y - \mu(x) = \tau\,(d - e(x)) + \varepsilon$ [@robinson1988].
2. **One forecast.** Take away $\hat g = g + a$, which is wrong by $a(x)$, and compare the two groups. In a large sample the answer is $\tau - \Cov(a, e)/\Var(d)$.
3. **Two forecasts.** Take away $\hat\mu = \mu + a$ and $\hat e = e + b$, wrong by $a(x)$ and $b(x)$. Both were learned from other people. The slope of $y - \hat\mu(x)$ on $d - \hat e(x)$, without a constant, is in a large sample

$$ {#eq:miss}
\tau + \frac{\E[ab] - \tau\,\E[b^2]}{\E[v^2] + \E[b^2]}.
$$
:::

With one forecast the miss holds one mistake. Cut the mistake to a fifth, and the miss falls to a fifth. With two forecasts every term on top holds two. Cut both to a fifth, and the top falls to a twenty-fifth. The bottom shrinks a little too. In the office of the next dial the miss goes from 1.58 to 0.09, an eighteenth.

::: proof Where the first powers go
*Exact forecasts.* Take the mean of the first equation given $x$: $\mu(x) = \tau e(x) + g(x)$. Subtract it.

*One forecast.* Here $y - \hat g = \tau d + \varepsilon - a$. Its covariance with $d$ is $\tau\Var(d) - \Cov(a, d)$. And $\Cov(a, d) = \Cov(a, e)$, because $a$ depends on $x$ alone. Divide by $\Var(d)$.

*Two forecasts.* The leftovers are $\tau v + \varepsilon - a$ and $v - b$. Given $x$, the mistakes are fixed numbers, while $v$ and $\varepsilon$ average to zero. So every product of a mistake with $v$ or $\varepsilon$ averages to zero, and only this remains:

$$
\begin{aligned}
\E[(\tau v + \varepsilon - a)(v - b)] &= \tau\,\E[v^2] + \E[ab],\\
\E[(v - b)^2] &= \E[v^2] + \E[b^2].
\end{aligned}
$$

Divide the first by the second and subtract $\tau$.
:::

## A floor and a slope

Think of the miss as the height of the ground, and of the mistakes as steps away from the truth. With one forecast you stand on a slope: the first small step already costs height. With two you stand on a flat floor. In symbols, let the true answer solve $\E[\psi(\tau, \eta)] = 0$, where $\eta$ holds the exact forecasts. The formula is **orthogonal** if for every direction $h$

$$
\frac{\partial}{\partial t}\,\E[\psi(\tau, \eta + t h)]\Big|_{t=0} = 0.
$$

The idea goes back to Neyman. In 2018 Chernozhukov and others built a general method on it, **double machine learning** [@chernozhukov2018]. Any learner may make the forecasts, as long as the formula is orthogonal. With a straight line as the learner it is the old theorem of [Frisch, Waugh and Lovell](/lab/ordinary-least-squares/#ols-controls-leftover). That is row two of the table.

::: example The forest, checked against the formula
In these offices the forest's typical mistake is 0.96 for pay and 0.10 for the chance to go. Where it expects too much pay it expects too few people to go, so $\E[ab] = -0.0365$. With $\E[v^2] = 0.174$ and $\E[b^2] = 0.0101$ the formula gives

$$
\frac{-0.0365 - 0.0101}{0.174 + 0.0101} = -0.25.
$$

The offices say the same: $0.75 - 1 = -0.25$. The better learner is wrong by 0.43 and 0.10. For it $\E[ab]$ and $\E[b^2]$ are both 0.009, so the two terms on top cancel.
:::

::: pitfall One machine with a switch
It is tempting to give the forest the course as an eleventh answer. Then you ask twice for each person's pay, with the course and without, and average the difference. Here that gives −0.04 for a true 1.00. The forest cuts where a cut helps the forecast, and the course helps it little. This is [regularisation bias](/lab/causal-machine-learning/#causalml-selection-idea) with a new machine.
:::

::: practice The order of work
1. Forecast the outcome from the background, without the treatment.
2. Forecast the treatment from the background.
3. Regress what is left of the first on what is left of the second, with robust standard errors.
4. Print how well *both* forecasts do on new people. The second is the one that is forgotten.
:::

```python check
import numpy as np
rng = np.random.default_rng(1)
n = 1000000
x = rng.uniform(-1, 1, n)
e = 0.2 + 0.6*x**2
d = (rng.random(n) < e)*1.0
v = d - e
y = 1.0*d + 3*x + 2*rng.normal(size=n)
a, b = 0.8*x**2 - 0.2, -0.15*x**2 + 0.05
left, v2 = y - (e + 3*x + a), v - b
slope = (left @ v2)/(v2 @ v2)
told = 1 + ((a*b).mean() - (b*b).mean())/((v*v).mean() + (b*b).mean())
assert abs(slope - told) < 0.02, (slope, told)
once = np.cov(y - 3*x - a, d)[0, 1]/d.var()
assert abs(once - (1 - np.cov(a, e)[0, 1]/d.var())) < 0.02
z, w = np.polynomial.hermite_e.hermegauss(60)
k, q = np.polynomial.legendre.leggauss(200)
go = 1/(1 + np.exp(-1.5*(3*k[:, None]**2 - 1 - 0.5*k[:, None] - 0.3*z)))
v2 = ((go*(1 - go)) @ w/w.sum()) @ q/2
assert round(v2, 3) == 0.174, v2
assert round((-0.0365 - 0.0101)/(v2 + 0.0101), 2) == -0.25
assert 0.79 < 1 - 0.25/1.32 < 0.82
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
def office(rng, n=2000):
    age = rng.uniform(20, 60, n)
    last, school = rng.normal(size=(2, n))
    u = (age - 40)/20
    e = 1/(1 + np.exp(-1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)))
    d = (rng.random(n) < e)*1.0
    g = 20 - 5*u**2 + 2*last + school
    X = np.column_stack([age, last, school, rng.normal(size=(n, 7))])
    return X, d, g + d + 2*rng.normal(size=n)
out = []
for _ in range(8):
    X, d, y = office(rng)
    fold = rng.permutation(2000) % 2
    row = [y[d == 1].mean() - y[d == 0].mean()]
    W = np.column_stack([np.ones(2000), d, X])
    row.append(np.linalg.lstsq(W, y, rcond=None)[0][1])
    stay, m, h = np.zeros((3, 2000))
    for k in (0, 1):
        L, J = fold != k, fold == k
        s = L & (d == 0)
        stay[J] = forest(X[s], y[s], rng)(X[J])
        m[J], h[J] = (forest(X[L], t[L], rng)(X[J]) for t in (y, d))
    r = y - stay
    row.append(r[d == 1].mean() - r[d == 0].mean())
    row.append(((y - m) @ (d - h))/((d - h) @ (d - h)))
    out.append(row)
got = np.mean(out, 0)
assert np.abs(got - [-1.12, -0.56, -0.32, 0.75]).max() < 0.16, got
```

=== interactive | causalml-orthogonal-dial | The slope that lies down
skills: causalml.orthogonal-scores
minutes: 6
level: advanced
param: pay | How much of the pay curve the machine knows | 0 to 1 by 0.1 | 0.5
param: course | How much it knows about who goes | 0 to 1 by 0.1 | 0.4
param: pull | How strongly the office picks by age | 0.5 to 2 by 0.25 | 1.5

Only age matters now, and you decide how much the machine knows. At 0 it knows no more than an average. At 1 it knows the whole curve. The height of each line is the miss: how far the effect that is found lies from the true one. The floor is no miss at all.

First pull the second slider down to 0: the machine has no idea who goes. Then push it slowly up to 1. What will the solid line of the two forecasts do?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(238)
pay, course, pull, n = {{pay}}, {{course}}, {{pull}}, 40000
# age runs from 20 to 60; u from -1 to 1
u = rng.uniform(-1, 1, n)
chance = 1/(1 + np.exp(-pull*(3*u**2 - 1)))
went = (rng.random(n) < chance)*1.0
without = 20 - 5*u**2
y = without + 1.0*went + 2*rng.normal(size=n)

def forecast(curve, known):
    return curve.mean() + known*(curve - curve.mean())

# how far below the true effect of 1 the answer lies
def once(known):
    left = y - forecast(without, known)
    return 1 - (left[went == 1].mean() - left[went == 0].mean())

def twice(known, known_course):
    a = y - forecast(without + chance, known)
    v = went - forecast(chance, known_course)
    return 1 - (a @ v)/(v @ v)

s = np.linspace(0, 1, 21)
plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=1)
plt.plot(s, [once(k) for k in s], color="C2", label="one forecast")
plt.plot(s, [twice(k, course) for k in s], color="C1",
         label="two forecasts")
plt.plot(s, [twice(k, k) for k in s], color="C1", ls="--", lw=1,
         label="two that know equally much")
plt.plot([pay, pay], [once(pay), twice(pay, course)], "o", color="C0")
plt.xlabel("how much of the pay curve is known")
plt.ylabel("miss of the effect")
plt.legend()
print(f"one forecast misses the effect by  {once(pay):.2f}")
print(f"two forecasts miss it by           {twice(pay, course):.2f}")
```

Push the second slider, and the solid line lies down. At 1 it lies flat on the floor. If you know everybody's *chance* exactly, you may be as wrong about pay as you like. The answer is still centred. In an experiment the chance is known, and that is why it needs no forecast.

With a poor forecast of who goes, the solid line ends a little above the floor on the right. That is the second term of the formula: this one mistake, multiplied by itself.

On the dashed curve both forecasts improve together. It comes in like an aeroplane, level at the moment it touches the ground. **That landing is what orthogonal means.**

```python check
assert abs(once(0.0) - twice(0.0, 0.0)) < 0.03
assert abs(once(1.0)) < 0.06 and abs(twice(1.0, 1.0)) < 0.06
assert abs(twice(0.0, 1.0)) < 0.08
full = once(0.0)
assert 0.15 < once(0.8)/full < 0.25 and twice(0.8, 0.8)/full < 0.1
flat = twice(1.0, 1.0) - twice(0.95, 0.95)
assert abs(flat) < 0.02*full
assert round(full, 2) == 1.58 and round(twice(0.8, 0.8), 2) == 0.09
assert 17 < 1.576/0.087 < 19
```

=== read | causalml-orthogonal-seen | Never let a machine judge someone it has met
skills: causalml.cross-fitting
minutes: 10
level: advanced

In the third year the office tosses a coin. Now nothing has to be repaired. The people who went earn 1.00 more on average, and a plain comparison says so. One analyst only wants a shorter interval: take away what a machine can forecast of each person's pay, and compare the rest.

| The forecast that is taken away | A person's own pay in it | Effect expected |
|---|---|---|
| none | 0 | 1.00 |
| the average of the five most similar people, the person among them | 20 % | 0.80 |
| a forest split until everybody stands alone, which has seen the person | 63 % | 0.37 |
| the same forest, grown on other people | 0 | 1.00 |

The last column is what the law below predicts. A hundred simulated experiments with 1,000 people agree with it to within 0.03.

A clean experiment, and a good intention costs two thirds of the effect. What went wrong?

Suppose you are one of the 1,000. The forest has met you. In most of its trees you stand alone in your group, so its forecast of your pay is mostly your own pay. And your own pay contains the effect. Take the forecast away, and the effect goes with it.

**A machine that has seen your answer does not forecast it. It remembers it.**

::: statement What a person's own weight costs
Let a machine forecast with weighted averages, $\hat\mu(x_i) = \sum_j w_{ij}\,y_j$, with weights that depend only on $x$. Let the treatment be drawn by independent coins with a known chance $e$, and let its effect be $\tau$. Write $h$ for the average weight $w_{ii}$ that a person has in their own forecast. Then

$$ {#eq:own}
\E\Big[\frac1n\sum_i (d_i - e)\,\big(y_i - \hat\mu(x_i)\big)\Big] = (1 - h)\;\tau\,e(1-e).
$$

Without the forecast it would be $\tau e(1-e)$. So the effect shrinks by the share $h$.
:::

::: proof One coin at a time
What is left for person $i$ is $(1 - w_{ii})\,y_i - \sum_{j \ne i} w_{ij}\,y_j$. The coin $d_i - e$ averages to zero and has nothing to do with other people's coins or with anybody's noise. So it can only meet its own $\tau d_i$ inside $y_i$. That product averages to $(1 - w_{ii})\,\tau\,e(1-e)$. Average over the people.
:::

::: example Why 63 per cent
Each tree of a forest is grown on $n$ draws with replacement. A person is missed by all of them with chance $(1 - 1/n)^n$, which is close to 0.37. In the other 63 % of the trees the person is there, and a tree that is split to the end leaves them alone in their group. So the forest gives them a weight of 0.63, and $1.00 \times (1 - 0.63) = 0.37$ is left of the effect. The borders of this forest were drawn at random, so that its weights depend on $x$ alone, as the law asks.
:::

## Strangers only

The cure is a rule, and it is older than any machine: nobody is judged by someone who knows them. Cut the people at random into five **folds**. Learn both forecasts on four of them and forecast the fifth. Go round until everybody has a forecast from strangers. Then pool all the leftovers in one regression. This is **cross-fitting** [@chernozhukov2018]. Nobody is wasted: each person teaches four times and is judged once.

It also mends the theory. The formula of the first lesson needed mistakes $a(x)$ and $b(x)$ that were fixed before the person came along. Cross-fitting makes them so, however wild the machine. Earlier proofs had to assume that the machine was tame.

Is the split always needed? Not if no single person moves the machine much, as in forests grown on small subsamples. Chen, Syrgkanis and Austern showed that in 2022 [@chen2022]. But you must know it of your machine. The split asks for no such knowledge.

::: pitfall It went well without the split
Sometimes it does. If a forest has seen everybody for pay *and* for the course, both leftovers shrink, and their ratio is nearly right. In this experiment such an analyst finds a little more than 0.8. A forest for pay beside a simple formula for the course has no such luck: that is the third row.
:::

::: practice How to cut
- Use five or ten folds.
- People who belong together stay together: a family, a firm, a village goes into one fold as a whole.
- Tune the machine inside the four folds that teach, never on the fifth.
:::

```python check
import numpy as np
assert round(1 - (1 - 1/1000)**1000, 2) == 0.63
rng, est = np.random.default_rng(3), []
for _ in range(200):
    n = 300
    x, d = rng.normal(size=(n, 3)), (rng.random(n) < 0.5)*1.0
    y = 1.0*d + x[:, 0] + rng.normal(size=n)
    D = ((x[:, None] - x[None])**2).sum(2)
    near = np.argpartition(D, 5, axis=1)[:, :5]
    est.append(((d - 0.5) @ (y - y[near].mean(1)))/(n/4))
assert abs(np.mean(est) - 0.8) < 0.035, np.mean(est)
def full(X, y, rng, trees=20):
    # trees with random cuts, grown until each drawn person is alone
    n, out = len(y), 0
    for _ in range(trees):
        w, node = np.unique(rng.integers(n, size=n)), np.zeros(n, int)
        while True:
            q = rng.permutation(w)
            ids, one = np.unique(node[q], return_index=True)
            two = np.unique(node[q[::-1]], return_index=True)[1]
            a, b = q[one], q[::-1][two]
            if (a == b).all():
                break
            f = rng.integers(X.shape[1], size=len(ids))
            cut, k = (X[a, f] + X[b, f])/2, np.searchsorted(ids, node)
            go = (a != b)[k] & (X[np.arange(n), f[k]] > cut[k])
            node = np.unique(2*k + go, return_inverse=True)[1]
        leaf = np.zeros(len(ids), int)
        leaf[node[w]] = w
        out = out + y[leaf[node]]/trees
    return out
est = []
for _ in range(60):
    x, d = rng.normal(size=(300, 3)), (rng.random(300) < 0.5)*1.0
    y = 1.0*d + x[:, 0] + rng.normal(size=300)
    est.append(((d - 0.5) @ (y - full(x, y, rng)))/75)
assert abs(np.mean(est) - 0.37) < 0.06, np.mean(est)
```

=== code | causalml-orthogonal-forest | Thirty lines that grow a forest
skills: causalml.orthogonal-scores, causalml.cross-fitting
minutes: 14
level: advanced

One office of the second year, as a file. You write two machines and let each of them forecast who earns what and who goes.

A **tree** starts with everybody in one group. It tries every border in every answer, keeps the one that forecasts best, and does the same with both halves, six times over. A group's forecast is its average. A **forest** is the average of twenty trees. Each of them sees its own draw of the people and, at each split, only half of the answers. The rival is humble: a smooth **curve** for each answer, all added up.

The truth is 1, and you know by now which machine will miss it. An analyst who gets this file does not. Which numbers in the output would warn them?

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

def forest(X, y, rng, trees=20, depth=6, least=20):
    n, grown = len(y), []
    for _ in range(trees):
        drawn = rng.integers(n, size=n)
        grown.append(grow(X[drawn], y[drawn], rng, depth, least))
    return lambda Z: np.mean([ask(tree, Z) for tree in grown], axis=0)

def curves(X, y, rng, price=3):
    # for each answer a parabola that may bend again at five places
    mid, size = X.mean(0), X.std(0)
    knots = np.quantile((X - mid)/size, np.arange(1, 6)/6, axis=0)
    def columns(Z):
        Z = (Z - mid)/size
        bends = [np.maximum(Z - k, 0)**2 for k in knots]
        return np.column_stack([Z, Z**2, *bends])
    W = columns(X)
    m, s = W.mean(0), W.std(0) + 1e-9
    W = (W - m)/s
    b = np.linalg.solve(W.T @ W + price*np.eye(W.shape[1]), W.T @ y)
    return lambda Z: y.mean() + (columns(Z) - m)/s @ b

def cross_fit(learn, X, t, fold, rng):
    out = np.zeros(len(t))
    for k in np.unique(fold):
        forecast = learn(X[fold != k], t[fold != k], rng)
        out[fold == k] = forecast(X[fold == k])
    return out

rng = np.random.default_rng(5)
n = 2000
age = rng.uniform(20, 60, n)
last, school = rng.normal(size=(2, n))
u = (age - 40)/20
chance = 1/(1 + np.exp(-1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)))
went = (rng.random(n) < chance)*1.0
pay = 20 - 5*u**2 + 2*last + school + 1.0*went + 2*rng.normal(size=n)
X = np.column_stack([age, last, school, rng.normal(size=(n, 7))])

fold, found, guess = rng.permutation(n) % 2, {}, {}
ends, errors = (age < 25) | (age > 55), []
print(f"{'explained':>19s}{'left at ends':>14s}")
print(f"{'pay':>12s}{'course':>7s}{'pay':>7s}{'course':>7s}{'effect':>7s}")
for name, learn in (("forest", forest), ("curves", curves)):
    guess[name] = [cross_fit(learn, X, t, fold, rng) for t in (pay, went)]
    a, v = pay - guess[name][0], went - guess[name][1]
    effect = (a @ v)/(v @ v)
    se = np.sqrt(((v*(a - effect*v))**2).sum())/(v @ v)
    found[name] = effect
    errors.append(f"{se:.2f}")
    print(f"{name:7s}{1 - a.var()/pay.var():5.0%}"
          f"{1 - v.var()/went.var():7.0%}{a[ends].mean():+7.2f}"
          f"{v[ends].mean():+7.2f}{effect:+7.2f}")
print("standard errors", " and ".join(errors))

# the forecasts, averaged over a hundred people of about the same age
by_age = np.argsort(age).reshape(20, 100)
guess["truth"] = [20 - 5*u**2 + 2*last + school + chance, chance]
fig, axes = plt.subplots(1, 2, figsize=(7, 3.3))
for k, title in enumerate(["pay", "chance to go"]):
    for name, colour, line in (("truth", "C3", ":"), ("forest", "C2", "-"),
                               ("curves", "C1", "-")):
        axes[k].plot(age[by_age].mean(1), guess[name][k][by_age].mean(1),
                     color=colour, ls=line, label=name)
    axes[k].set_title(title)
    axes[k].set_xlabel("age")
axes[1].legend()
plt.tight_layout()
```

The forest forecasts with averages. At twenty and at sixty all of a person's neighbours stand on one side, so its hills come out too low and its valleys too shallow. That happens to pay and to the course *at the same ages*. There the two mistakes meet.

The shares explained warn nobody. Both machines explain 26 % of the course, and for pay the forest is only eight points behind. The two columns beside them do warn, and you can print them for any file. Among people under 25 and over 55 the forest leaves pay below zero and the course above. Leftovers should average to zero in every corner of the data. **If the leftovers still know a person's age, the machine did not learn enough about it.**

```python check
assert 0.5 < found["forest"] < 0.85 and abs(found["curves"] - 1) < 0.15, found
```

=== codechallenge | causalml-orthogonal-fold | Strangers only
skills: causalml.cross-fitting
minutes: 10
level: advanced

`learn(X, t)` is a machine: it takes the people it may learn from and hands back a function that forecasts `t` for others. Write `cross_fit(learn, X, t, fold)`, which gives everybody a forecast from a machine that has never met them. Then use it twice in `effect(y, d, X, fold)`.

The tests send a spy in the place of the machine. It remembers whom it was shown, and it tells if it is asked about one of them.

```python starter
import numpy as np

def steps(X, t):
    # a machine: the average of the people it has met in the same step
    edges = np.linspace(-1, 1, 13)[1:-1]
    k = np.digitize(X, edges)
    people = np.bincount(k, minlength=12)
    mean = np.bincount(k, t, 12)/np.maximum(people, 1)
    return lambda Z: mean[np.digitize(Z, edges)]

def cross_fit(learn, X, t, fold):
    out = np.zeros(len(t))
    for k in np.unique(fold):
        # learn from the other folds, forecast this one
        ...
    return out

def effect(y, d, X, fold):
    # what is left of y, on what is left of d, without a constant
    left_y = ...
    left_d = ...
    return ...
```

```python tests
rng = np.random.default_rng(6)
def study(n=500):
    X = rng.uniform(-1, 1, n)
    d = (rng.random(n) < 0.15 + 0.7*X**2)*1.0
    y = 2.0*d - 6*X**2 + rng.normal(size=n)
    return y, d, X, rng.permutation(n) % 5
y, d, X, fold = study()
met = []
def spy(X, t):
    def forecast(Z):
        met.append(np.isin(Z, X).any())
        return np.full(len(Z), t.mean())
    return forecast
out = cross_fit(spy, X, y, fold)
assert len(met) == 5, "one machine for each of the five folds"
assert not any(met), "somebody was judged by a machine that has met them"
right = y[fold != 2].mean()
assert np.allclose(out[fold == 2], right), "put each forecast in its place"
a = y - cross_fit(steps, X, y, fold)
v = d - cross_fit(steps, X, d, fold)
assert np.isclose(effect(y, d, X, fold), (a @ v)/(v @ v)), \
    "the slope is the sum of products over the sum of squares of left_d"
many = [study() for _ in range(200)]
plain = [y[d == 1].mean() - y[d == 0].mean() for y, d, X, fold in many]
ours = [effect(*s) for s in many]
print(f"plain comparison:  {np.mean(plain):+.2f}")
print(f"two forecasts:     {np.mean(ours):+.2f}")
print("The truth is +2.00.")
```

```python solution
import numpy as np

def steps(X, t):
    edges = np.linspace(-1, 1, 13)[1:-1]
    k = np.digitize(X, edges)
    people = np.bincount(k, minlength=12)
    mean = np.bincount(k, t, 12)/np.maximum(people, 1)
    return lambda Z: mean[np.digitize(Z, edges)]

def cross_fit(learn, X, t, fold):
    out = np.zeros(len(t))
    for k in np.unique(fold):
        forecast = learn(X[fold != k], t[fold != k])
        out[fold == k] = forecast(X[fold == k])
    return out

def effect(y, d, X, fold):
    left_y = y - cross_fit(steps, X, y, fold)
    left_d = d - cross_fit(steps, X, d, fold)
    return (left_y @ left_d)/(left_d @ left_d)
```

hint: `fold != k` picks the teachers, `fold == k` the people to be judged.
hint: `forecast = learn(X[fold != k], t[fold != k])`, and then ask it about `X[fold == k]`.
hint: Without a constant the slope of a on v is `(a @ v)/(v @ v)`.
success: Eight lines, and any machine in the world can be put in the place of `steps`.

```python check
assert np.mean(plain) < 1.2 and abs(np.mean(ours) - 2) < 0.08, (np.mean(plain), np.mean(ours))
```

=== read | causalml-orthogonal-twelve | Twelve machines, one question
skills: causalml.orthogonal-scores, causalml.cross-fitting
minutes: 11
level: advanced

On an online market people post small jobs. Does a job find a worker sooner if it pays more? In 2026 some of the inventors of the method put this question to twelve machines, with 258,352 jobs [@ahrens2026]. All twelve made two forecasts, used the orthogonal formula, and cross-fitted.

Much of what is known about a job is text: its title, its description, its keywords. A language model turned the words into numbers, and it was tuned again for every fold. It too had to be a stranger.

| Machines | Waiting time explained | Pay explained | Effect of pay (standard error) |
|---|---|---|---|
| three sets of boosted trees | 85 to 86 % | 74 to 75 % | −0.05, −0.04, −0.06 (0.02 to 0.03) |
| three forests | 12 % | 48 % | −0.19, −0.19, −0.18 (0.13 to 0.14) |
| three kinds of straight line | 6 to 15 % | 28 to 33 % | +0.75, −0.01, +0.64 (1.4 to 3.0) |
| three neural networks | 1 to 4 % | 3 to 22 % | −0.01, −3.93, +2.08 (1.9 to 3.2) |

One question, one recipe, and answers from −3.9 to +2.1. "Explained" means on jobs that the machine had not met. Time and pay are in logs, so −0.05 says that one per cent more pay shortens the wait by 0.05 per cent.

**The recipe multiplies your mistakes. It does not promise that they are small.**

::: statement How small is small enough
In the model of the [first lesson](/lab/causal-machine-learning/#causalml-orthogonal-floor), cross-fit with a fixed number of folds. On new people the forecast of the outcome is wrong by $a(x)$ and that of the treatment by $b(x)$. Let $\lVert a\rVert$ and $\lVert b\rVert$ be the typical size of these mistakes (root mean square). Suppose both go to zero, and $\sqrt n\,\lVert b\rVert(\lVert a\rVert + \lVert b\rVert)$ does too. Then, under regularity conditions, the estimate is nearly normal around $\tau$ with variance $\E[v^2\varepsilon^2]/(n\,\E[v^2]^2)$, as if both curves were known [@chernozhukov2018].
:::

::: proof Four terms, and one to fear
The leftovers are $\tau v + \varepsilon - a$ and $v - b$, as in the first lesson. Subtract $\tau(v - b)^2$ from their product. For one person that leaves

$$
\varepsilon v \;-\; (a - \tau b)\,v \;-\; b\,\varepsilon \;+\; b\,(a - \tau b).
$$

The first term is the noise that nobody can avoid. The next two average to zero for a person whom the machine has not met, and their variance shrinks with the mistakes. So even $\sqrt n$ times their average vanishes. The last is the product. Its mean is at most $\lVert b\rVert(\lVert a\rVert + |\tau|\lVert b\rVert)$, and it has to be small against $1/\sqrt n$.
:::

If both mistakes shrink alike, each must shrink faster than $n^{-1/4}$. A slower forecast of the outcome is allowed if the forecast of the treatment makes up for it. For 2,000 people $n^{-1/4}$ is 0.15, with the noise counted as 1. The forest of the office was wrong by 0.48 for pay and by 0.24 for the course.

Can a cleverer formula beat the product? Not for a machine of which nothing is known but the size of its mistakes [@balakrishnan2026]. Whoever wants more must know something about the curves.

## Which machine do you believe?

Never the one with the nicest answer. Let all twelve forecast new jobs, and give each a share in one common forecast by how much it helps. This is **stacking**. Here nearly the whole weight goes to the boosted trees, and the answer is −0.05 (0.02).

The folds are dice as well. Another cut gives another answer, so cut ten times and report the median. Its error should count the spread too: to each squared error add the squared distance of that answer from the median. The root of the median of these sums is the error to report [@chernozhukov2018].

::: practice What a referee asks for in 2026
1. Several machines, a straight line among them, and how well each does on new people, for both forecasts.
2. The answer of their common forecast, beside all the others.
3. The median over several cuts, and the range.
:::

```python check
import numpy as np
rng = np.random.default_rng(2)
t, v, eps, a, b = rng.normal(size=5)
left = (t*v + eps - a)*(v - b) - t*(v - b)**2
assert np.isclose(left, eps*v - (a - t*b)*v - b*eps + b*(a - t*b))
assert round(2000**-0.25, 2) == 0.15
assert round(0.96/2, 2) == 0.48 and round(0.1005/0.174**0.5, 2) == 0.24
```

=== read | causalml-orthogonal-limits | Perfect machines, wrong answers
skills: causalml.orthogonal-scores, causalml.cross-fitting
minutes: 10
level: advanced

Give the office two machines that never err. Both forecasts are exact, for two million people instead of two thousand. No mistake is left that could meet another.

The method can be far off all the same. Each row changes one thing about the office.

| What is new | The perfect machines find | The truth, on average |
|---|---|---|
| nothing | +1.00 | +1.00 |
| the youngest and the oldest gain up to 5, people of forty nothing | +0.76 | +1.00 |
| the officers also send the eager, who earn more anyway, and write it nowhere | +1.85 | +1.00 |
| one of the answers was given after the course | +0.50 | +1.00 |

**A forecast can be perfect and serve the wrong question.** Take the last three rows one by one.

## Whose effect is it?

::: statement Who has a say
Let $d$ be a yes or a no, and let $y = g(x) + \tau(x)\,d + \varepsilon$, where $\varepsilon$ has mean zero given $x$ and $d$. As in the [first lesson](/lab/causal-machine-learning/#causalml-orthogonal-floor), $e(x)$ is the chance of treatment and $\mu(x)$ the mean outcome among people alike. Write $v = d - e(x)$ for what is left of the treatment. In a large sample the slope of $y - \mu(x)$ on $v$ is

$$ {#eq:whom}
\frac{\E[e(x)(1-e(x))\,\tau(x)]}{\E[e(x)(1-e(x))]}.
$$
:::

::: proof One line
Take the mean of the equation given $x$, which is $\mu(x) = g(x) + \tau(x)\,e(x)$. Subtract it, and $y - \mu(x) = \tau(x)\,v + \varepsilon$ is left. Its product with $v$ has the mean $\E[\tau(x)\,v^2]$, and given $x$ the mean of $v^2$ is $e(x)(1-e(x))$. Divide by $\E[v^2]$.
:::

So people count by how undecided their case was. Somebody who was certain to go has no say at all. The office sends the very people who gain most: those who went gained 1.65 on average. But many of them were so sure to go that the comparison hears them less than others. Those under 25 and over 55 are a quarter of all people, and they have a sixth of the say. [Least squares with controls](/lab/ordinary-least-squares/#ols-controls-whose) weighs people in the same way. In the next module you choose who is heard.

## What was never written down

Both forecasts are made from the same answers. A reason outside the file stays in both leftovers, and no machine finds what nobody wrote down. So ask how strong it would have to be to explain the result. The course on least squares does it [for a regression](/lab/ordinary-least-squares/#ols-controls-strength), and the same sums now exist for double machine learning [@chernozhukov2026].

::: aside With an instrument, ask three times
An [instrument](/lab/instrumental-variables-2sls/#iv2sls-instruments-01) $z$ can beat a hidden reason. It moves the treatment, it has no other road to the outcome, and among people alike it has nothing to do with the hidden reason. Forecast it from the background as well, and call that forecast $\hat\zeta(x)$. The estimate is then

$$
\frac{\sum_i \big(y_i - \hat\mu(x_i)\big)\big(z_i - \hat\zeta(x_i)\big)}{\sum_i \big(d_i - \hat e(x_i)\big)\big(z_i - \hat\zeta(x_i)\big)}.
$$

Let $\hat\mu$, $\hat e$ and $\hat\zeta$ be wrong by $a(x)$, $b(x)$ and $c(x)$. In a large sample the estimate misses by $\E[(a - \tau b)\,c]$, divided by the average of the products below the line. So every mistake must meet the mistake about the instrument. If the instrument was drawn by lot, $c$ is zero, and the other two forecasts may be rough [@chernozhukov2018]. A [weak instrument](/lab/instrumental-variables-2sls/#iv2sls-weak-test) stays weak.
:::

## What came too late

In the last row half of what the course does goes through confidence, and people were asked about their confidence a month *after* the course. Hold it fixed, and its half of the effect is gone. No machine complains about such a column. It forecasts the treatment so well.

::: pitfall Too good to be true
Once the treatment is forecast almost perfectly, be glad for a minute only. Perhaps nobody was undecided, and there is nothing to compare. Or a column was made *from* the treatment. The next lesson has one of these.
:::

::: practice Three lines that no machine writes for you
- Who has a say: the leftover of the treatment, squared and summed by group.
- How strong a hidden reason would have to be to explain the result.
- When each column came into being: before the treatment, or after it.
:::

```python check
import numpy as np
rng, n = np.random.default_rng(8), 400000
L = lambda t: 1/(1 + np.exp(-t))
u = rng.uniform(-1, 1, n)
last, school, eager = rng.normal(size=(3, n))
noise = 2*rng.normal(size=n)
a = 1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)
g, e = 20 - 5*u**2 + 2*last + school, L(a)
d = (rng.random(n) < e)*1.0
def found(y, d, mu, e):
    return ((y - mu) @ (d - e))/((d - e) @ (d - e))
assert abs(found(g + d + noise, d, g + e, e) - 1) < 0.03
gain = 5*u**4
got = found(g + gain*d + noise, d, g + gain*e, e)
law = np.mean(e*(1 - e)*gain)/np.mean(e*(1 - e))
assert abs(gain.mean() - 1) < 0.01 and abs(got - 0.76) < 0.03, got
assert abs(law - 0.76) < 0.01 and abs((gain*e).mean()/e.mean() - 1.65) < 0.01
ends, say = abs(u) > 0.75, e*(1 - e)
assert abs(ends.mean() - 1/4) < 0.01
assert abs(say[ends].sum()/say.sum() - 1/6) < 0.015
# eagerness moves the choice by one on the scale of a logit, and pay by one
z, w = np.polynomial.hermite_e.hermegauss(40)
line = np.linspace(a.min(), a.max(), 2000)
e2 = np.interp(a, line, L(line[:, None] + z) @ (w/w.sum()))
d2 = (rng.random(n) < L(a + eager))*1.0
got = found(g + d2 + eager + noise, d2, g + e2, e2)
assert abs(got - 1.85) < 0.03, got
# confidence, asked after the course, carries half of the effect
c = d + rng.normal(size=n)
one, no = e*np.exp(-(c - 1)**2/2), (1 - e)*np.exp(-c**2/2)
e3 = one/(one + no)
got = found(g + 0.5*d + 0.5*c + noise, d, g + 0.5*e3 + 0.5*c, e3)
assert abs(got - 0.5) < 0.03, got
# with an instrument, a hidden reason, and three forecasts that are wrong
x, hidden, w = rng.uniform(-1, 1, n), *rng.normal(size=(2, n))
z = x**2 + w
d = 0.8*z + x + hidden + rng.normal(size=n)
y = 1.5*d + 2*x + 2*hidden + rng.normal(size=n)
e = 0.8*x**2 + x
a, b, c = 0.9*x**2, 0.3*x, 0.5*x**2 - 0.1
rest = z - x**2 - c
low = (d - e - b) @ rest/n
got = (y - 1.5*e - 2*x - a) @ rest/n/low
assert abs(got - 1.5 - np.mean((a - 1.5*b)*c)/low) < 0.02, got
assert np.mean((a - 1.5*b)*c)/low > 0.04
assert abs((d - d.mean()) @ y/n/d.var() - 1.5) > 0.5
```

=== code | causalml-orthogonal-marriage | 1,629 women without an exception
skills: causalml.orthogonal-scores
minutes: 13
level: advanced

In 1974 a women's magazine printed a questionnaire, and about 100,000 readers wrote back. Fair kept 6,366 of the replies for a famous paper: women with a job, in their first marriage [@fair1978]. Each of them gave her marriage a mark from 1, very poor, to 5, very good.

Mothers give 0.33 less than women without children. But they have been married longer, and marks fall with the years. So hold fixed the years, age, religion, schooling and both jobs. The machine is a small one: a shift for every box on the form, all added up. How much of the 0.33 do you expect to be left?

Then read the table line by line, as if a colleague had sent it. One thing in it cannot be true.

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.fair.load_pandas().data
mark = d["rate_marriage"].to_numpy(float)
child = (d["children"] > 0).to_numpy(float)
years = d["yrs_married"].to_numpy(float)
others = d[["age", "religious", "educ", "occupation",
            "occupation_husb"]]

def leftovers(W, T, fold):
    left = np.zeros(T.shape)
    for k in range(5):
        teach, judge = fold != k, fold == k
        M, mid = W[teach], T[teach].mean(0)
        shift = np.linalg.solve(M.T @ M + np.eye(M.shape[1]),
                                M.T @ (T[teach] - mid))
        left[judge] = T[judge] - mid - W[judge] @ shift
    return left.T

def study(years, cuts=6):
    # the machine: a shift for every box on the form, all added up
    boxes = others.assign(years=years).astype(str)
    W = pd.get_dummies(boxes).to_numpy(float)
    T = np.column_stack([mark, child])
    rng, answers = np.random.default_rng(1), []
    for _ in range(cuts):
        a, v = leftovers(W, T, rng.permutation(len(mark)) % 5)
        b = (a @ v)/(v @ v)
        se = np.sqrt(((v*(a - b*v))**2).sum())/(v @ v)
        answers.append((b, se))
    b, se = np.array(answers).T
    middle = np.median(b)
    error = np.sqrt(np.median(se**2 + (b - middle)**2))
    print(f"effect on the mark: {middle:+.3f}  ({error:.3f})")
    return v

v = study(years)
print(f"\nyears{'women':>7s}{'mothers':>9s}{'gap':>8s}{'say':>6s}")
groups, gaps, say = np.unique(years), [], []
for q in groups:
    s = years == q
    has, none = s & (child == 1), s & (child == 0)
    gaps.append(mark[has].mean() - mark[none].mean()
                if none.any() else np.nan)
    say.append((v[s]**2).sum()/(v**2).sum())
    gap = f"{gaps[-1]:+.2f}" if none.any() else "nobody"
    print(f"{q:5.1f}{s.sum():7d}{child[s].mean():9.0%}"
          f"{gap:>8s}{say[-1]:6.0%}")

fig, (top, low) = plt.subplots(2, 1, figsize=(6, 4.2), sharex=True)
x = np.arange(len(groups))
top.axhline(0, color="C3", ls=":")
top.plot(x, gaps, "o", color="C1")
top.set_ylabel("gap in the mark")
low.bar(x, 100*np.array(say), color="C0", alpha=0.6)
low.set_ylabel("say, per cent")
low.set_xticks(x, [f"{q:g}" for q in groups])
low.set_xlabel("years married, as the file gives them")
```

About 0.24 is left, and four fifths of the say belong to two groups, married for one to seven years. There mothers give a third or a quarter of a mark less. After eight years the gap is gone. One number hid that.

And the thing that cannot be true? Not one of the 1,629 women at 16.5 and 23 years is without a child. Life makes exceptions. The paper of 1978 explains it in a table. The questionnaire knew only "more than ten years". For these women Fair filled in the years *from the age of the oldest child*. Under twelve became 13, up to seventeen 16.5, and beyond that 23. A childless wife of twenty years stands at 13.

The column was made from the treatment. No machine complains about such a column. It is delighted, for nothing forecasts children better. The repair is one line, `np.minimum(years, 13)`, and here it changes the answer little. It will not always be so kind.

What the number does not say is that children *cause* the lower mark. Couples with a child in the third year may have differed from the start, in ways that nobody asked about.

```python check
import io, contextlib
said = io.StringIO()
with contextlib.redirect_stdout(said):
    study(years)
    study(np.minimum(years, 13))
first, fixed = [float(l.split(":")[1].split()[0]) for l in said.getvalue().splitlines()]
assert -0.245 < first < -0.215 and abs(fixed - first) < 0.03, (first, fixed)
raw = mark[child == 1].mean() - mark[child == 0].mean()
assert round(raw, 2) == -0.33
assert child[years > 16].all() and (years > 16).sum() == 1629
assert 0.77 < sum(say[1:3]) < 0.82, say
assert gaps[1] < -0.3 and -0.27 < gaps[2] < -0.2 and min(gaps[3:5]) > 0
```

=== numeric | causalml-orthogonal-price | Halve both mistakes
skills: causalml.orthogonal-scores
minutes: 4
level: advanced

A forecast of pay is typically wrong by 2.0, and a forecast of who goes to a course by 0.10. In the worst case the two mistakes meet everywhere, and $\E[ab] = 0.2$. The course does nothing, and $\E[v^2] = 0.15$. The estimate then misses by $0.2/0.16 = 1.25$.

Better machines halve both mistakes. By how much does the estimate miss now, in the worst case?

answer: 0.33
tol: 0.02
hint: Both factors of the product on top are halved.
explain: The top falls to 1.0 × 0.05 = 0.05, a quarter. Below stands 0.15 + 0.05² = 0.1525. The miss is 0.33. With one forecast it would only have been halved.

```python check
answer = 1.0*0.05/(0.15 + 0.05**2)
assert abs(0.2/(0.15 + 0.1**2) - 1.25) < 1e-9
```

=== multi | causalml-orthogonal-repair | Which troubles do strangers cure?
skills: causalml.cross-fitting
minutes: 3
level: advanced

An analyst learns both forecasts in four folds and judges the fifth. Which of these troubles does that cure? Choose every one.

- [x] The machine remembers each person's own outcome. :: Nobody is judged by a machine that has met them.
- [x] Nobody can prove that the machine is tame. :: For new people its mistakes are fixed, whatever machine made them.
- [ ] The forecast of pay is too flat at both ends of working life. :: Strangers make the same flat forecast. A second forecast helps, or a better machine.
- [ ] Officers sent people whom they found eager, and wrote it nowhere. :: The eagerness stays in both leftovers.
- [ ] Everybody under 25 was sent. :: There is no one to compare them with, so they have no say.
hint: Ask what would change if the same machine had learned from other people.
explain: Cross-fitting cures memory. It does nothing for a weak machine, a hidden reason or a missing counterpart.

=== case | causalml-orthogonal-home | The better the forecast, the better the study?
skills: causalml.cross-fitting, causalml.orthogonal-scores
minutes: 8
level: advanced

Does a day at home raise output? A firm has 60,000 working weeks of 1,500 people. An analyst makes both forecasts, cross-fits with five folds, and sends you this table.

| Machine and columns | Output explained, new weeks | Days at home explained, new weeks | Effect of a day, per cent (standard error) |
|---|---|---|---|
| straight line, 40 columns | 31 % | 22 % | +2.9 (0.4) |
| forest, 40 columns | 46 % | 38 % | +1.1 (0.4) |
| boosted trees, 40 columns | 47 % | 39 % | +1.0 (0.4) |
| boosted trees, with log-ins from the home network | 52 % | 97 % | −0.4 (1.7) |

step: Which of the first three rows do you believe least?
- [x] The straight line, because both of its forecasts are worse. :: The miss is a product of two mistakes, and the line makes the larger ones.
- [ ] The boosted trees, because they have learned the weeks by heart. :: These weeks were new to the machine. A good memory would not help there.
- [ ] None of them, since all have the same standard error. :: A standard error does not show that the centre has moved.
explain: Two different machines with better forecasts agree near 1. The line stands alone, and it knows less about both output and days at home.

step: The last row forecasts days at home best of all. The analyst wants to report it. What do you say?
- [ ] Yes, because the best forecasts on new weeks win. :: Usually a better forecast helps. This one is good for a bad reason.
- [ ] No, because one column more makes the machine overfit. :: On new weeks overfitting would make the forecast worse, not better.
- [x] No, such a log-in is the treatment itself. :: A log-in from home is a day at home. Hold it fixed and nearly nothing is left to compare. The error is four times as large.
explain: The column is the treatment, seen through another window. A forecast that is too good to be true usually has one of these.

step: The folds were cut at random by weeks, so every person has weeks in all five. What do you ask for?
- [x] Folds cut by person, and standard errors clustered by person. :: Then nobody is judged by a machine that has met them.
- [ ] Nothing, since no week is judged by a machine that has seen it. :: The machine has seen thirty other weeks of the same person, and people resemble themselves.
- [ ] Ten folds instead of five, so that the machine learns more. :: Then it knows each person even better.
explain: The unit that must be a stranger is whatever belongs together. Here it is the person and not the week.

```python check
assert 60000/1500 == 40 and 40*4/5 == 32
# the error follows from what both forecasts leave over
more = ((1 - 0.52)/(1 - 0.47)/((1 - 0.97)/(1 - 0.39)))**0.5
assert round(more) == 4 and round(0.4*more, 1) == 1.7, more
```
