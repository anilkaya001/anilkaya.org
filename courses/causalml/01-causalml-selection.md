---
course: causalml
module: causalml-selection
title: 1 · Prediction is not adjustment
summary: Why the machine that forecasts best can leave out the one column that matters, and what a second question repairs.
---

=== read | causalml-selection-idea | A useless course that works in half of all studies
skills: causalml.regularisation-bias
minutes: 10
level: advanced

An office sends some of the people who are out of work to a course. A year later it has the pay of 200 people, and sixty answers that each of them had once written on a form. The course does nothing. You know that, because this world is simulated. The analyst does not.

One of the sixty answers matters more than it seems: how quickly a person replied to the office's first letter. Quick people are sent to the course far more often. They also earn a little more, with the course or without it.

Sixty controls for 200 people feel like too many. So the analyst asks a machine. A [lasso](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) of pay on the course and the sixty answers keeps whatever helps to forecast pay. The course itself always stays in. Then an ordinary regression on what was kept gives the effect and its standard error.

| What is held fixed | Columns kept | Error on new people | The useless course is "significant" |
|---|---|---|---|
| nothing | 0 | 23.1 | 30 % |
| what the lasso keeps | 4.5 | 9.8 | 49 % |
| the four answers that truly matter | 4 | 9.2 | 5 % |

These are averages over 2,000 studies. The lasso did its job: it forecasts nearly as well as someone who knows the truth. As a judge of the course it is a coin toss.

In three studies of four it had thrown away the quick reply. Why would a good machine drop the one column that matters?

## Nobody asked it about the course

Because the forecast hardly misses it. Whoever went to the course was probably quick. So with the course in the model, most of what the reply could tell is already there. The credit for being quick passes to the course, and the forecast is as good as before.

**A forecast does not care who gets the credit. An effect is nothing but credit.**

::: statement The price of a dropped column
Let $y = \tau d + \beta x + \varepsilon$. The treatment $d$ and the column $x$ have variance one and correlation $\rho$, and $\varepsilon$ is unrelated to both. All other columns have already been taken out. Regress $y$ on $d$ alone. In a large sample

1. the effect misses by $\beta\rho$,
2. the mean squared error of the forecast grows by $\beta^2(1 - \rho^2)$.
:::

Read the two lines together and let $\rho$ grow. **The closer a column stands to the treatment, the less the forecast misses it, and the more the effect needs it.**

::: proof Both lines at once
Split $x$ into what the treatment can forecast and the rest: $x = \rho d + r$. The rest $r$ is unrelated to $d$ and has variance $1 - \rho^2$. Put this into the first equation:

$$
y = (\tau + \beta\rho)\,d + (\beta r + \varepsilon).
$$

The bracket at the end is unrelated to $d$. So the regression on $d$ alone finds the coefficient $\tau + \beta\rho$, and it leaves the bracket as its error. The variance of the bracket is $\beta^2(1-\rho^2)$ plus the variance of $\varepsilon$. With $x$ in the model only the second part would be there.
:::

::: example Two per cent and six standard errors
Let the noise have variance one, $\beta = 0.25$ and $\rho = 0.8$. Without the column the forecast error rises from 1 to 1.02. No machine that lives on forecasts pays for two per cent. The effect misses by 0.20. With a thousand people its standard error is about 0.03, so it stands six standard errors from the truth.
:::

::: pitfall Reading the effect off the machine itself
It gets worse when the course is priced like every other column. The lasso takes the same amount from each coefficient, so a real effect comes out too small, and a faint one comes out as zero. That zero says that the course is not worth its price in a forecast. It does not say that the course did nothing.
:::

::: practice Before a machine sees the data
- Write down which coefficient you want, and keep it out of the machine's reach.
- Do not defend an effect with a good forecast. Two models can forecast pay equally well and disagree about the course.
- Ask of each column two questions: does it move the outcome, and does it stand close to the treatment? The machine was asked only the first.
:::

```python check
import numpy as np
def soft(P, t):
    return np.sign(P)*np.maximum(np.abs(P) - t, 0)
def lasso(X, y, lams, w, steps=110):
    n = X.shape[1]
    G = X.transpose(0, 2, 1) @ X/n
    c = (X*y[:, :, None]).sum(1)/n
    v = np.ones((*c.shape, 1))
    for _ in range(20):
        v = G @ v
        size = np.sqrt((v**2).sum(1, keepdims=True))
        v = v/size
    h, B = 1/(1.03*size), np.zeros((*c.shape, lams.shape[1]))
    V, t = B, h*lams[:, None, :]*w[None, :, None]
    for k in range(steps):
        new = soft(V - h*(G @ V - c[:, :, None]), t)
        V, B = new + k/(k + 3)*(new - B), new
    return B
def choose(X, y, w, folds=5):
    S, n, p = X.shape
    top = np.abs((X*y[:, :, None]).mean(1)).max(1)
    lams = top[:, None]*np.geomspace(1, 0.05, 14)
    err = []
    for f in range(folds):
        out = np.arange(n) % folds == f
        B = lasso(X[:, ~out], y[:, ~out], lams, w)
        err.append(((y[:, out, None] - X[:, out] @ B)**2).mean(1))
    err = np.array(err)
    mean, se = err.mean(0), err.std(0, ddof=1)/np.sqrt(folds)
    low = mean.argmin(1)
    k = (mean <= (mean.min(1) + se[np.arange(S), low])[:, None]).argmax(1)
    return lasso(X, y, lams[np.arange(S), k][:, None], w)[:, :, 0]
rng, S, n, p = np.random.default_rng(4), 80, 200, 60
X = rng.normal(size=(S, n, p))
push = 1.5*X[:, :, 0] + 0.3*X[:, :, 1] + 0.55*rng.logistic(size=(S, n))
d = (push > 0)*1.0
y = (0.75*X[:, :, 0] + 3*X[:, :, 2] + 1.8*X[:, :, 3] + 1.2*X[:, :, 4]
     + 3*rng.normal(size=(S, n)))
std = lambda A: (A - A.mean(1, keepdims=True))/A.std(1, keepdims=True)
Z, D, Y = std(X), std(d), y - y.mean(1, keepdims=True)
B = choose(np.concatenate([D[:, :, None], Z], 2), Y, np.r_[0, np.ones(p)])
def t_of(s, keep):
    W = np.column_stack([np.ones(n), d[s], X[s][:, keep]])
    b = np.linalg.lstsq(W, y[s], rcond=None)[0]
    e, A = y[s] - W @ b, np.linalg.inv(W.T @ W)
    V = A @ (W.T*(e**2)) @ W @ A*n/(n - W.shape[1])
    return b[1]/np.sqrt(V[1, 1])
one = [np.flatnonzero(B[s, 1:]) for s in range(S)]
found = np.mean([abs(t_of(s, one[s])) > 1.96 for s in range(S)])
right = np.mean([abs(t_of(s, [0, 2, 3, 4])) > 1.96 for s in range(S)])
assert 0.33 < found < 0.67 and right < 0.14, (found, right)
assert np.mean([0 in k for k in one]) < 0.45
assert 3.2 < np.mean([len(k) for k in one]) < 6
assert round(0.25**2*(1 - 0.8**2), 3) == 0.022
assert 0.19 < 0.25*0.8 < 0.21 and 6 < 0.2/np.sqrt(1.0225/1000) < 6.6
```

=== interactive | causalml-selection-dial | A hole where the truth is
skills: causalml.regularisation-bias, causalml.double-selection
minutes: 7
level: advanced
param: b | What the column adds to pay | 0 to 0.6 by 0.05 | 0.3
param: g | Its tie to the course | 0 to 3 by 0.25 | 2
param: price | Price of a column, as a t statistic | 1 to 4 by 0.25 | 2.5

One column is in doubt, so the whole search fits into one picture. The course does nothing. Each hill holds 1,000 studies of 200 people. A study keeps the column if its t statistic passes the price, and drops it otherwise. The first hill asks once, about pay. The second asks about pay and about the course, and keeps the column if either answer is loud.

Find the truth on the axis. How many studies of the first hill land near it? Then loosen the tie to the course and watch what the two humps do.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(2)
b, g, price, n, studies = {{b}}, {{g}}, {{price}}, 200, 1000
x, v, noise = rng.normal(size=(3, studies, n))
# the course: it does nothing to pay
d = g*x + v
pay = b*x + noise
x, d, pay = (a - a.mean(1, keepdims=True) for a in (x, d, pay))

def S(a, c):
    return (a*c).sum(1)
xx, dd, yy = S(x, x), S(d, d), S(pay, pay)
xd, xy, dy = S(x, d), S(x, pay), S(d, pay)

# every study's two regressions, with the column and without
det = dd*xx - xd**2
with_it, column = (dy*xx - xy*xd)/det, (xy*dd - dy*xd)/det
s2 = (yy - with_it*dy - column*xy)/(n - 3)
without = dy/dd
se = {True: np.sqrt(s2*xx/det),
      False: np.sqrt((yy - without*dy)/(n - 2)/dd)}

def t_alone(ab, aa, bb):
    r = ab/np.sqrt(aa*bb)
    return abs(r)*np.sqrt((n - 2)/(1 - r*r))

once = abs(column)/np.sqrt(s2*dd/det) > price
twice = (t_alone(xy, xx, yy) > price) | (t_alone(xd, xx, dd) > price)

plt.figure(figsize=(6, 3.7))
bins = np.linspace(-0.35, 0.35, 43)
for name, keep, colour in (("one look", once, "C2"),
                           ("two looks", twice, "C1")):
    est = np.where(keep, with_it, without)
    err = np.where(keep, se[True], se[False])
    plt.hist(est, bins, color=colour, alpha=0.6, label=name)
    print(f"{name}: keeps the column in {keep.mean():.0%}, "
          f"calls the course significant in "
          f"{np.mean(abs(est) > 1.96*err):.0%}")
    print(f"   lands within 0.03 of the truth in "
          f"{np.mean(abs(est) < 0.03):.0%}")
plt.axvline(0, color="C3", ls=":")
plt.xlabel("estimated effect of a course that does nothing")
plt.yticks([])
plt.legend()
```

At the start, one study in 25 lands near the truth after one look, and one in three after two. The right hump is the studies that dropped the column: the course takes its credit. The left hump is the studies that kept it. They kept it because luck made it look strong, and what the column gains by luck the course loses. So the answer is too high or too low, and hardly ever right.

Loosen the tie, and the humps slide together. A column that stands far from the course can be lost at no cost.

Leeb and Pötscher warned about such shapes in 2005. A search that finds the right model in the end does not make the usual interval right on the way [@leeb2005]. It is the trouble of every [t statistic after a search](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-after).

=== read | causalml-selection-twice | Ask a second question
skills: causalml.double-selection
minutes: 11
level: advanced
figure: causalml/selection

The machine failed because it was asked one question: what forecasts pay? Ask it another. **What forecasts the course?** To that, the quick reply is the loudest answer on the form.

So run the lasso twice. Once for pay on the sixty answers, and once for the course on the sixty answers. Keep every column that at least one of them kept. Then run one ordinary regression of pay on the course and these columns. This is **double selection**, from Belloni, Chernozhukov and Hansen in 2014 [@belloni2014].

| 2,000 studies, the truth is 0 | Quick reply kept | Columns kept | Average estimate | Interval covers the truth |
|---|---|---|---|---|
| One look | 24 % | 4.5 | +0.66 | 51 % |
| Two looks | 100 % | 6.1 | −0.01 | 95 % |

A column can now be lost only if it is faint twice. It is faint for the course, so it takes little part in who is sent. It is faint for pay, so it has little to hand on. **A little of a little is next to nothing.**

::: statement What is lost with the lost columns
Let $y = \tau d + \sum_j \beta_j x_j + \varepsilon$ and $d = \sum_j \gamma_j x_j + v$. The columns have variance one and are unrelated to each other, to $\varepsilon$ and to $v$. Measure $y$ and $d$ in units of their own noise, so that $\varepsilon$ and $v$ have variance one. Regress $y$ on $d$ and on all columns but those in a set $S$. In a large sample the effect misses by

$$ {#eq:lost}
\frac{\sum_{j\in S}\beta_j\gamma_j}{1 + \sum_{j\in S}\gamma_j^2}.
$$

Suppose that a look passes over a coefficient only if its size is at most $c$.

1. **One look**, at $y$ with $d$ in the model: a single lost column can cost as much as $c/2$.
2. **Two looks**, at $y$ and at $d$, each on the columns alone: $k$ lost columns together cost at most $k\,(1 + \abs{\tau})\,c^2$.
:::

::: proof One regression, and the worst case
By the theorem of [Frisch, Waugh and Lovell](/lab/ordinary-least-squares/#ols-controls-leftover), the coefficient of $d$ is $\Cov(r, y)/\Var(r)$. Here $r$ is what the kept columns cannot forecast of $d$, that is $r = v + \sum_{S}\gamma_j x_j$, with variance $1 + \sum_S \gamma_j^2$.

Now $\Cov(r, d) = \Var(r)$, because $d$ is $r$ plus kept columns. A kept column is unrelated to $r$, a lost one has $\Cov(r, x_j) = \gamma_j$, and $\varepsilon$ is unrelated to it. So $\Cov(r, y) = \tau\Var(r) + \sum_S\beta_j\gamma_j$. Divide.

*One look.* With one lost column the miss is $\beta\gamma/(1+\gamma^2)$. The fraction $\gamma/(1+\gamma^2)$ is largest at $\gamma = 1$, where it is a half, and $\beta$ is at most $c$.

*Two looks.* Without $d$ in the model the look at $y$ sees $\beta_j + \tau\gamma_j$. If this and $\gamma_j$ are both at most $c$ in size, then $\beta_j$ is at most $(1 + \abs{\tau})\,c$. So each product is at most $(1 + \abs{\tau})\,c^2$, and the denominator is at least one.
:::

## How faint is too faint to see?

A look cannot see below the noise. Among $p$ useless columns the best one reaches about $\sqrt{2\log p/n}$ by luck alone, so the price $c$ must stand near there. The standard error of the effect is about $1/\sqrt n$. Put the two side by side, for a course that does nothing.

| Miss, in standard errors | Formula | 60 columns, 200 people | 60 columns, 20,000 people |
|---|---|---|---|
| One look, one column | $\sqrt{2\log p}/2$ | 1.4 | 1.4 |
| Two looks, one column | $2\log p/\sqrt n$ | 0.6 | 0.06 |

The first line has no $n$ in it. More people let the machine see fainter columns, but the effect becomes just as much more precise. After one look the interval stays wrong for ever. After two looks the trouble fades. That is **regularisation bias** and its cure: the first power of the price against its square. The next module turns this trick into a method for any learner.

::: pitfall What the second look is happy to bring in
It keeps whatever forecasts the course, for any reason at all. Offer it something the course has *changed*, such as a certificate handed out at the end, and it will keep that first. Such a [bad control](/lab/ordinary-least-squares/#ols-controls-bad) takes away part of the effect. The machine searches the menu. You write the menu.
:::

::: practice The order of work
1. Put on the menu only what was known before the treatment.
2. Columns that you know to matter go in without asking the machine.
3. Look twice, keep the union, and run one plain regression with robust standard errors.
4. Write: "Of sixty candidates, the look at pay kept five and the look at the course two. The regression holds all six of them fixed."
:::

```python check
import numpy as np
ones = [np.sqrt(2*np.log(60))/2, 2*np.log(60)/np.sqrt(200),
        2*np.log(60)/np.sqrt(20000)]
assert [round(v, 2) for v in ones] == [1.43, 0.58, 0.06]
rng = np.random.default_rng(1)
b, g = rng.normal(size=8)*0.4, rng.normal(size=8)*0.6
X, v, e = rng.normal(size=(400000, 8)), *rng.normal(size=(2, 400000))
d = X @ g + v
y = 0.7*d + X @ b + e
W = np.column_stack([d, X[:, 3:]])
got = np.linalg.lstsq(W, y, rcond=None)[0][0]
told = 0.7 + (b[:3] @ g[:3])/(1 + (g[:3]**2).sum())
assert abs(got - told) < 0.006, (got, told)
t = np.linspace(0, 9, 90001)
assert abs((t/(1 + t*t)).max() - 0.5) < 1e-9
# two looks: y alone sees b + tau*g, and tau is not zero
c, tau = 0.1, 1.5
g = rng.uniform(-c, c, (200000, 1))
b = rng.uniform(-c, c, (200000, 1)) - tau*g
miss = np.abs((b*g).sum(1)/(1 + (g*g).sum(1))).max()
assert c**2 < miss <= (1 + tau)*c**2, miss
```

=== code | causalml-selection-corner | The corner that one look never sees
skills: causalml.double-selection
minutes: 12
level: advanced

One study, as the analyst receives it: 200 people, sixty answers, and a course that does nothing. The lasso is written out. It takes one coefficient at a time, measures its pull on what the others leave, and subtracts the price. The price is set so that even the best of sixty useless columns would rarely be worth it.

Each dot is one answer. To the right it stands closer to the course, upwards it moves pay more. Where will the quick reply sit, and which looks will see it?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

rng = np.random.default_rng(127)
n, p = 200, 60
# column 0 is the quick reply
X = rng.normal(size=(n, p))
push = 1.5*X[:, 0] + 0.3*X[:, 1] + 0.55*rng.logistic(size=n)
course = (push > 0)*1.0
pay = (20 + 0.0*course + 0.75*X[:, 0] + 3*X[:, 2] + 1.8*X[:, 3]
       + 1.2*X[:, 4] + 3*rng.normal(size=n))

def lasso(X, y, price, rounds=60):
    G, c = X.T @ X/len(y), X.T @ y/len(y)
    b = np.zeros(X.shape[1])
    for _ in range(rounds):
        for j in range(len(b)):
            pull = c[j] - G[j] @ b + G[j, j]*b[j]
            b[j] = np.sign(pull)*max(abs(pull) - price[j], 0)/G[j, j]
    return b

def look(y, X, free=0):
    # the first `free` columns cost nothing
    y, X = y - y.mean(), (X - X.mean(0))/X.std(0)
    n, k = X.shape
    noise = y.std()
    for _ in range(3):
        price = 1.1*noise*norm.ppf(1 - 0.05/k)/np.sqrt(n)
        kept = np.flatnonzero(lasso(X, y, price*(np.arange(k) >= free)))
        fit = X[:, kept] @ np.linalg.lstsq(X[:, kept], y, rcond=None)[0]
        noise = (y - fit).std()
    return kept

def regress(y, W):
    W = np.column_stack([np.ones(len(y)), W])
    b = np.linalg.lstsq(W, y, rcond=None)[0]
    e, A = y - W @ b, np.linalg.inv(W.T @ W)
    V = A @ (W.T*e**2) @ W @ A*len(y)/(len(y) - W.shape[1])
    return b, np.sqrt(np.diag(V))

once = look(pay, np.column_stack([course, X]), free=1)
once = once[once > 0] - 1
for_pay, for_course = look(pay, X), look(course, X)
twice = np.union1d(for_pay, for_course)
print("one look, course in the model, keeps", once)
print("pay alone keeps", for_pay, " the course keeps", for_course)
for name, kept in [("one look", once), ("two looks", twice),
                   ("all sixty", np.arange(p))]:
    b, se = regress(pay, np.column_stack([course, X[:, kept]]))
    print(f"{name:10s} effect {b[1]:+.2f}  (se {se[1]:.2f})")

b, se = regress(pay, np.column_stack([course, X]))
up = abs(b/se)[2:]
b, se = regress(course, X)
right = abs(b/se)[1:]
plt.figure(figsize=(6, 3.7))
plt.plot(right, up, "o", color="C0", ms=4, alpha=0.6)
plt.plot(right[once], up[once], "o", color="C1", label="one look")
new = np.setdiff1d(twice, once)
plt.plot(right[new], up[new], "o", color="C2",
         label="added by two looks")
plt.xlabel("closeness to the course, |t|")
plt.ylabel("effect on pay, |t|")
plt.legend()
```

The quick reply sits at the lower right: far too faint for pay, and louder than anything else about the course. One look cuts this picture with a level line and throws away everything below it. The look at the course adds an upright line. What both throw away is the lower left corner, where a column is faint twice.

One look calls the useless course worth 1.5 thousand a year, more than three standard errors from zero. With two looks the effect is gone. The study was chosen because it shows this clearly. Over 2,000 studies with the same price, one look gives 0.95 on average and two looks −0.01.

Here the look at pay finds the quick reply as well, once the course is out of the model. Do not count on that: at this price it happens in half of the studies. The look at the course finds it every time.

```python check
assert 0 not in once and 0 in twice and 0 in for_course
b1, s1 = regress(pay, np.column_stack([course, X[:, once]]))
b2, s2 = regress(pay, np.column_stack([course, X[:, twice]]))
assert b1[1]/s1[1] > 3 and abs(b2[1]/s2[1]) < 1.5, (b1[1], s1[1], b2[1], s2[1])
assert round(b1[1], 1) == 1.5, b1[1]
assert right.argmax() == 0 and up[0] < 2.2, (right[0], up[0])
```

=== read | causalml-selection-sparse | Must you select at all?
skills: causalml.double-selection
minutes: 9
level: advanced

Take the same office and change one thing. No single answer decides who is sent. Thirty small habits do. Each makes a person slightly more likely to go, and each adds slightly to pay. At the price of the last lesson's code, hardly any of them is worth keeping.

| 2,000 studies, the truth is 0 | Average estimate | Interval covers the truth |
|---|---|---|
| **One strong reason** | | |
| two looks | −0.01 | 94 % |
| all sixty columns | −0.01 | 95 % |
| **Thirty faint reasons** | | |
| two looks | +2.30 | 1 % |
| all sixty columns | +0.02 | 95 % |

A little of a little is next to nothing. Thirty times a little of a little is a disaster. A lower price, chosen by cross-validation, brings the miss down to 0.35, and the interval still covers only 87 %.

And look at the humble rows. A plain regression on all sixty columns is right in both worlds. All it costs in the first world is an interval that is a fifth longer.

::: statement The bet on sparsity
In the notation of the second question, let all but $k$ of the $p$ columns have coefficients too small to matter in both equations. Let $k\log p$ be small against $\sqrt n$, and let the columns satisfy regularity conditions. Then the estimate after two looks is nearly normal around the truth, with the usual robust standard error. This holds uniformly: no unlucky size of a coefficient breaks it [@belloni2014].

The condition cannot be checked by the search itself. It is a **bet that few things matter**.
:::

::: proof Where the condition comes from
The second question left a price. For a useless course, a column that is lost twice costs at most $c^2 = 2\log p/n$, which is $2\log p/\sqrt n$ standard errors. An effect only adds a constant factor. If up to $k$ columns can be lost, the miss is up to $2k\log p/\sqrt n$ standard errors. It must vanish for the interval to be right, so $k\log p/\sqrt n$ must go to zero.

For the thirty habits, $2 \times 30 \times \log 60/\sqrt{200} = 17$. The condition fails by a wide margin. With one strong reason it is 0.6.

The full proof must also show that everything above the price is found, and that searching adds no bias of its own. And it must do so for every size of the coefficients at once. That is the work of the paper.
:::

## A dispute, and what decides it

**For selecting.** With more columns than people, a regression on everything does not exist. Somebody has to bet, and a bet with a proof is better than a hunch. The method also says openly what was searched.

**Against.** Wüthrich and Zhu showed in 2023 that the bias from columns that are lost twice can be substantial [@wuthrich2023]. It happens even when few columns matter and there are more people than columns. The debiased lasso, a close relative, has the same trouble. In the same year Kolesár, Müller and Roelsgaard took three published applications. Changing a harmless convention, such as which category of a dummy is the base, could move the selected estimates by two standard errors or more. Their advice is plain: unless there are about as many columns as people, or more, use least squares with all of them [@kolesar2023].

What decides is the count. With sixty columns and 200 people, keep all sixty. With 495 columns and 500 people, which is what thirty answers become once you add squares and products, you must bet.

::: practice Before you bet
- Run the regression with everything first, if there are clearly more people than columns. With many columns, take [standard errors that allow for leverage](/lab/ordinary-least-squares/#ols-robust-pieces).
- If you select, select twice, and print both answers.
- Change a convention that should not matter: the base category, or whether a column is centred before it is squared. If the estimate moves by a standard error, the bet has failed.
- Say it in the paper: "This estimate assumes that few of the 495 columns matter."
:::

```python check
import numpy as np
from scipy.stats import norm
assert round(2*30*np.log(60)/np.sqrt(200)) == 17
assert round(2*np.log(60)/np.sqrt(200), 1) == 0.6
assert 30 + 30 + 30*29//2 == 495
def lasso(X, y, price, rounds=25):
    G, c = X.T @ X/len(y), X.T @ y/len(y)
    b = np.zeros(X.shape[1])
    for _ in range(rounds):
        for j in range(len(b)):
            pull = c[j] - G[j] @ b + G[j, j]*b[j]
            b[j] = np.sign(pull)*max(abs(pull) - price, 0)/G[j, j]
    return b
def look(y, X):
    y, X = y - y.mean(), (X - X.mean(0))/X.std(0)
    n, k = X.shape
    noise = y.std()
    for _ in range(3):
        b = lasso(X, y, 1.1*noise*norm.ppf(1 - 0.05/k)/np.sqrt(n))
        kept = np.flatnonzero(b)
        A = X[:, kept]
        noise = (y - A @ np.linalg.lstsq(A, y, rcond=None)[0]).std()
    return kept
def regress(y, d, W):
    W = np.column_stack([np.ones(len(y)), d, W])
    b = np.linalg.lstsq(W, y, rcond=None)[0]
    e, A = y - W @ b, np.linalg.inv(W.T @ W)
    V = A @ (W.T*e**2) @ W @ A*len(y)/(len(y) - W.shape[1])
    return b[1], np.sqrt(V[1, 1])
rng, out = np.random.default_rng(5), []
for _ in range(50):
    X = rng.normal(size=(200, 60))
    push = 0.2*X[:, :30].sum(1) + 0.55*rng.logistic(size=200)
    d = (push > 0)*1.0
    y = (0.4*X[:, :30].sum(1) + X[:, 30:33] @ [3, 1.8, 1.2]
         + 3*rng.normal(size=200))
    both = np.union1d(look(y, X), look(d, X))
    out.append([*regress(y, d, X[:, both]), *regress(y, d, X)])
two, s2, all_, sa = np.array(out).T
assert abs(two.mean() - 2.30) < 0.25 and np.mean(abs(two) < 1.96*s2) < 0.1
assert abs(all_.mean()) < 0.3 and np.mean(abs(all_) < 1.96*sa) > 0.82
```

=== code | causalml-selection-schools | Seventy-seven controls for one question
skills: causalml.double-selection
minutes: 12
level: advanced

Do pupils do worse where each teacher has more of them? In 303 Californian school districts the share of pupils above the national median in mathematics falls by 1.41 points for each extra pupil a teacher. [Hold poverty fixed](/lab/ordinary-least-squares/#ols-controls-leftover), and 0.83 is left.

There are ten more facts about each district. With squares and products that makes 77 candidate controls. Write down what you expect to remain of the 0.83, and guess which columns the second look will bring in.

```python
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm

d = sm.datasets.star98.load_pandas().data
share = 100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])
score, ratio = share.to_numpy(), d["PTRATIO"].to_numpy()
facts = {"LOWINC": "poor", "PERASIAN": "Asian", "PERBLACK": "Black",
         "PERHISP": "Hispanic", "PERMINTE": "minority teachers",
         "AVYRSEXP": "experience", "AVSALK": "salary",
         "PERSPENK": "spending", "PCTAF": "college courses",
         "PCTCHRT": "charter", "PCTYRRND": "year-round"}

def look(y, X, free=0):
    y, X = y - y.mean(), (X - X.mean(0))/X.std(0)
    n, k = X.shape
    G, c, noise = X.T @ X/n, X.T @ y/n, y.std()
    h = 1/np.linalg.eigvalsh(G)[-1]
    for _ in range(3):
        price = 1.1*noise*norm.ppf(1 - 0.05/k)/np.sqrt(n)
        price = price*(np.arange(k) >= free)
        b = v = np.zeros(k)
        # a step downhill, then the threshold
        for s in range(250):
            a = v - h*(G @ v - c)
            new = np.sign(a)*np.maximum(abs(a) - h*price, 0)
            v, b = new + s/(s + 3)*(new - b), new
        kept = np.flatnonzero(b)
        fit = X[:, kept] @ np.linalg.lstsq(X[:, kept], y, rcond=None)[0]
        noise = np.sqrt(((y - fit)**2).sum()/(n - len(kept) - 1))
    return kept

def effect(controls):
    W = sm.add_constant(np.column_stack([ratio, controls]))
    r = sm.OLS(score, W).fit(cov_type="HC1")
    return f"{r.params[1]:+.2f}  (se {r.bse[1]:.2f})"

def study(names):
    F = d[names].to_numpy(float)
    F = (F - F.mean(0))/F.std(0)
    i, j = np.triu_indices(len(names))
    X = np.column_stack([F, F[:, i]*F[:, j]])
    say = [facts[a] for a in names]
    say += [f"{say[a]} x {say[b]}" for a, b in zip(i, j)]
    once = look(score, np.column_stack([ratio, X]), free=1)
    once = once[once > 0] - 1
    second = look(ratio, X)
    twice = np.union1d(look(score, X), second)
    print(f"{X.shape[1]} candidates")
    print(f"  one look keeps {len(once):2d}:  {effect(X[:, once])}")
    print(f"  two looks keep {len(twice):2d}:  {effect(X[:, twice])}")
    print("  close to the ratio:", ", ".join(say[k] for k in second))

print("poverty alone:      ", effect(d["LOWINC"].to_numpy()))
study(list(facts))
study([a for a in facts if a not in ("PERSPENK", "AVSALK")])
```

Nothing is left of the 0.83. All the ways of controlling agree on that, and so would a regression on the eleven facts as they stand.

Look at what the second question brought in. The first menu holds spending and salaries, and both stand close to the number of pupils a teacher. Of course they do. Spending a pupil *is* mostly teachers' pay divided by pupils. Hold it fixed, and the question becomes a strange one: what if a district had more teachers for the same money? The standard error grows by a half as well.

The machine cannot know this. To it, a reason for small classes and their price tag look alike. The second menu leaves both out. The numbers hardly move here, but the sentence they support does.

```python check
import re, io, contextlib
said = io.StringIO()
with contextlib.redirect_stdout(said):
    print(effect(d["LOWINC"].to_numpy()))
    study(list(facts))
    study([a for a in facts if a not in ("PERSPENK", "AVSALK")])
num = [float(v) for v in re.findall(r"([+-]\d\.\d\d)  \(", said.getvalue())]
err = [float(v) for v in re.findall(r"se (\d\.\d\d)", said.getvalue())]
assert num[0] == -0.83 and all(abs(v) < 0.4 for v in num[1:]), num
assert "77 candidates" in said.getvalue() and "spending" in said.getvalue()
assert 1.3 < err[2]/err[4] < 1.7, err
alone = sm.OLS(score, sm.add_constant(ratio)).fit()
assert round(alone.params[1], 2) == -1.41
F = d[list(facts)].to_numpy(float)
assert float(effect(F).split()[0]) == -0.10, effect(F)
```

=== codechallenge | causalml-selection-write | Look twice
skills: causalml.double-selection
minutes: 11
level: advanced

The function `look(target, X)` returns the numbers of the columns that a lasso keeps for a target. Use it to write `double_selection(y, d, X)`. It returns the estimated effect of `d` on `y` and the sorted numbers of the columns held fixed.

The tests then send both ways of searching through 100 small studies of a course that does nothing.

```python starter
import numpy as np

def look(target, X, price=3.2):
    # columns whose own t statistic passes the price: with unrelated
    # columns this is what a lasso does
    y, X = target - target.mean(), X - X.mean(0)
    r = X.T @ y/np.sqrt((X**2).sum(0)*(y @ y))
    t = r*np.sqrt((len(y) - 2)/(1 - r**2))
    return np.flatnonzero(abs(t) > price)

def coefficients(y, *columns):
    W = np.column_stack([np.ones(len(y)), *columns])
    return np.linalg.lstsq(W, y, rcond=None)[0]

def double_selection(y, d, X):
    # what either look keeps
    kept = ...
    # the coefficient of d with these held fixed
    effect = ...
    return effect, kept
```

```python tests
rng = np.random.default_rng(8)
def study():
    X = rng.normal(size=(300, 40))
    d = 1.2*X[:, 0] + rng.normal(size=300)
    return 0.15*X[:, 0] + X[:, 5] + rng.normal(size=300), d, X
y, d, X = study()
effect, kept = double_selection(y, d, X)
want = sorted(set(look(y, X)) | set(look(d, X)))
assert list(kept) == want, f"the union of both looks is {want}"
right = coefficients(y, d, X[:, want])[1]
assert np.isclose(effect, right), "y on d and the kept columns, together"
one, two = [], []
for _ in range(100):
    y, d, X = study()
    # the course stays in the model
    e = y - d*coefficients(y, d)[1]
    one.append(coefficients(y, d, X[:, look(e, X)])[1])
    two.append(double_selection(y, d, X)[0])
print(f"one look:  average {np.mean(one):+.3f}, spread {np.std(one):.3f}")
print(f"two looks: average {np.mean(two):+.3f}, spread {np.std(two):.3f}")
print("The truth is 0. The second question found column 0 every time.")
```

```python solution
import numpy as np

def look(target, X, price=3.2):
    y, X = target - target.mean(), X - X.mean(0)
    r = X.T @ y/np.sqrt((X**2).sum(0)*(y @ y))
    t = r*np.sqrt((len(y) - 2)/(1 - r**2))
    return np.flatnonzero(abs(t) > price)

def coefficients(y, *columns):
    W = np.column_stack([np.ones(len(y)), *columns])
    return np.linalg.lstsq(W, y, rcond=None)[0]

def double_selection(y, d, X):
    kept = np.union1d(look(y, X), look(d, X))
    effect = coefficients(y, d, X[:, kept])[1]
    return effect, kept
```

hint: One look has the target `y`, the other has the target `d`. Both search the same `X`.
hint: `np.union1d(a, b)` gives every number that stands in either list, sorted.
hint: `coefficients(y, d, X[:, kept])` returns the constant first, then the coefficient of `d`.
success: The bias is gone, and the only thing you added was a question.

```python check
assert abs(np.mean(one)) > 0.04 and abs(np.mean(two)) < 0.012, (np.mean(one), np.mean(two))
```

=== numeric | causalml-selection-cost | What the forecast does not feel
skills: causalml.regularisation-bias
minutes: 3
level: advanced

A treatment and a column both have variance one, and their correlation is 0.9. The column adds 0.2 to the outcome for each unit, and the noise of the outcome has variance one. There are 2,500 people. The machine drops the column. By about how many standard errors does the effect then miss?

answer: 9
tol: 0.15
hint: The effect misses by β times ρ. Its standard error is close to one over the root of n.
explain: The miss is 0.2 × 0.9 = 0.18, and the standard error is about 1/50 = 0.02. That is nine standard errors. The forecast error rose by 0.04 × 0.19, less than one per cent.

```python check
import numpy as np
assert 0.2**2*(1 - 0.9**2) < 0.01
answer = 0.2*0.9/np.sqrt((1 + 0.2**2*(1 - 0.9**2))/2500)
```

=== multi | causalml-selection-menu | What may stand on the menu?
skills: causalml.double-selection
minutes: 3
level: advanced

You want the effect of a course on pay a year later, and a machine will look twice for controls. Which of these columns may it search? Choose every one that may be offered.

- [x] Pay in the year before the course :: It was fixed before anyone was sent.
- [x] Age on the day the form was filled in :: The course cannot change it.
- [ ] The certificate that people receive at the end of the course :: The course hands it out. The second look would keep it first, and the effect would vanish into it.
- [ ] Applications sent in the month after the course :: This may be the very way in which the course works. Holding it fixed removes that part.
- [x] Every product of two answers from the form :: Products of facts from before are facts from before.
hint: Ask when each number came into being.
explain: The rule is about time, not about usefulness. The machine finds what is close to the course. Only you know which of these came first.

=== case | causalml-selection-exports | The controls were chosen by machine
skills: causalml.double-selection, causalml.regularisation-bias
minutes: 8
level: advanced

You referee a paper on export subsidies. It has 2,400 firms and 35 facts about each from the year before. The abstract says: "Controls were chosen by a lasso for sales growth. The subsidy raises growth by 4.1 points a year."

| Growth of sales, points a year | Lasso for growth | Lasso for growth and for the subsidy | All 35 facts |
|---|---|---|---|
| Effect of the subsidy | 4.1 | 1.2 | 0.9 |
| Standard error | (1.0) | (1.3) | (1.4) |
| Facts held fixed | 6 | 9 | 35 |

step: Which column do you believe first?
- [ ] The first, because its standard error is the smallest. :: It is small because the search left out what separates the firms. A small error around the wrong place is no merit.
- [ ] The second, because only it uses the right method for choosing. :: It is sound, but with 35 facts and 2,400 firms nothing has to be chosen.
- [x] The third, because 2,400 firms can carry 35 controls. :: It bets on nothing, and it costs a tenth of a point of precision against the second.
explain: When there are far more firms than facts, the plain regression is the safe answer. The second column agrees with it, which speaks for both.

step: The second look added three facts. One is growth in the year *before*. What does that tell you?
- [x] Column one credits the subsidy with a head start that growing firms already had. :: Past growth is faint for the forecast once the subsidy is in, and loud for who was chosen.
- [ ] Past growth does not matter, or the first lasso would have kept it. :: It was not worth its price in a forecast. For the effect it may matter most.
- [ ] Past growth is a result of the subsidy and must be left out. :: It lies in the year before the subsidy, so the subsidy cannot have caused it.
explain: This is the lower right corner of the picture: close to the treatment, faint in the forecast.

step: The authors reply with 2,000 columns, made of all products of the facts and industry dummies. With food as the base industry two looks give 3.4 (1.2). With steel as the base they give 0.9 (1.2). What do you say?
- [ ] Average the two answers. :: The choice of the base industry carries no information, so there is nothing to average.
- [x] Keep the answer with 35 facts, because the bet on few columns has failed. :: A convention without meaning moved the estimate by two standard errors.
- [ ] Take food, because it gives the clearer result. :: Then the result has chosen the method.
explain: For least squares the base category makes no difference. For a lasso it does. When it moves the answer this far, what you see is the convention.

```python check
import numpy as np
assert round((3.4 - 0.9)/1.2, 1) == 2.1
# can the table exist? three lost columns cost at most c*sqrt(3)/2
most = 1.3*np.sqrt(2*np.log(35))*np.sqrt(3)/2
assert 4.1 - 1.2 < most and abs(1.3/np.sqrt(2) - 1.0) < 0.1, most
```
