---
course: logit
module: logit-calibration
title: 7 · Probabilities you can bet on
summary: What an honest chance is worth, what to do when an estimate runs away, and where to draw the line.
---

=== read | logit-calibration-idea | Two forecasters, one purse
skills: logit.proper-scores, logit.calibration
minutes: 10
level: advanced
figure: logit-hands/trust

Two forecasters give each of 6,266 married women a chance of having had an affair. They judge from eight answers to a magazine survey [@fair1978]. Both learned from the same 100 other women, and both put the 6,266 in exactly the same order. They differ in one thing. The modest one cuts every log-odds of the bold one in half, and shifts them all by one number so that the total stays right.

| On the 6,266 | The bold one | The modest one |
|---|---|---|
| Area under the ROC curve | 0.71 | 0.71 |
| On the right side of one half | 71.1 % | 71.3 % |
| Average miss, $\abs{p - y}$ | 0.35 | 0.38 |

Nothing here speaks against the bold one. Its average miss is even smaller.

Now let them play for money. The modest one offers bets at its own chances, without a margin. The bold one stakes all it owns on every woman, split by its own. After 300 women eight millionths of that are left.

## A score that pays for lying

Suppose you believe in a chance of 60 %, and you are charged by how far off you were. Say 60 %, and you expect to pay $0.6 \times 0.4 + 0.4 \times 0.6 = 0.48$. Say 100 %, and you expect to pay 0.40. So you say 100 %. The most natural score of all rewards exaggeration.

::: statement Scores that reward honesty
A forecast $p$ of a yes is charged $S(p, y)$ once $y$, a 1 or a 0, is known. Let $\pi$ be the true chance. The score is **proper** if the expected charge is smallest at $p = \pi$, whatever $\pi$ is. It is **strictly proper** if it is smallest only there.

| Charge | Expected charge | Verdict |
|---|---|---|
| squared: $(p-y)^2$ | $\pi(1-\pi) + (p-\pi)^2$ | strictly proper |
| log: $-\log$ of the chance given to what happened | smallest at $p = \pi$ alone | strictly proper |
| wrong side of one half | the same for 51 % and 99 % | proper, not strictly |
| absolute: $\abs{p-y}$ | $\pi + p\,(1-2\pi)$ | smallest at 0 or 1: improper |

Let $L$ be the log charge. A bookmaker quotes chances $q_i$ without a margin. At every case you split all you own between yes and no, as $p_i$ to $1-p_i$. After $n$ cases your purse has grown by the factor $W_n$, where

$$ {#eq:purse}
\log W_n = \sum_{i=1}^{n} \big[\,L(q_i, y_i) - L(p_i, y_i)\,\big].
$$
:::

Elsewhere the squared charge is called the **Brier score** and the log charge the **log loss**. The second is not a convention. **It is money.** The bold one pays 0.606 a woman and the modest one 0.567, and the difference is what leaves the bold purse: about 4 % at every bet. Kelly saw in 1956 that a purse can measure information [@kelly1956].

::: proof Each line of the table, and the purse
Squared:

$$
\begin{aligned}
\pi(1-p)^2 + (1-\pi)p^2 &= p^2 - 2\pi p + \pi\\
&= (p-\pi)^2 + \pi(1-\pi).
\end{aligned}
$$

Log: the slope of $-\pi\log p - (1-\pi)\log(1-p)$ is $(p-\pi)/[p(1-p)]$. It is negative below $\pi$ and positive above, so the only low point is $\pi$.

Absolute: $\pi(1-p) + (1-\pi)p = \pi + p(1-2\pi)$ is a straight line in $p$. It is lowest at $p = 1$ when $\pi > \tfrac12$ and at $p = 0$ when $\pi < \tfrac12$.

Wrong side: whoever says more than one half pays $1-\pi$ on average, whoever says less pays $\pi$. The truth is always on the cheaper side.

The purse: a quote of $q$ pays $1/q$ for each unit staked on yes and $1/(1-q)$ for each on no. A share $p$ on yes turns the purse into $p/q$ times itself if yes happens, and into $(1-p)/(1-q)$ times itself if not. The log of either factor is $L(q,y) - L(p,y)$. Logs add up over the cases.
:::

## Honest at home

A forecaster is **calibrated** if, of all cases given 70 %, 70 % happen, and the same holds for every other number. That is not everything. Whoever says 32 % of every woman is calibrated here, and useless. Let $c$ be the share that really happens among cases given $p$, and $\bar\pi$ the share overall. The squared charge splits into three [@murphy1973]:

$$
\E(p-y)^2 = \underbrace{\E(p-c)^2}_{\text{dishonesty}} \;-\; \underbrace{\Var(c)}_{\text{sorting}} \;+\; \underbrace{\bar\pi(1-\bar\pi)}_{\text{nature}}.
$$

::: proof Two steps
Write $p - y = (p-c) + (c-y)$. Among the cases given the same $p$, $c - y$ has the mean zero, so the product of the two parts drops out. What is left of the second is $\E[c(1-c)] = \bar\pi - \E[c^2] = \bar\pi(1-\bar\pi) - \Var(c)$.
:::

::: pitfall Every logit is honest at home
On the 100 women it learned from, the bold model cannot fail. Its chances add up to the 29 who said yes. Regress the outcome on its own log-odds in a second logit, and the slope is exactly 1.

On the other 6,266 that slope is 0.51. The log-odds reach twice as far from the middle as they should. A calibration reported on the sample that made the model is not evidence.
:::

::: proof Why the slope at home is 1
Let $z_i = x_i'\hat\beta$ and fit $\Lambda(a + b z_i)$, where $\Lambda(z) = 1/(1+e^{-z})$. Every pair $(a, b)$ is again a logit in $x_i$, with coefficients $b\hat\beta$ and $a$ added to the constant. None of these is more likely than $\hat\beta$ itself, which is $a = 0$ and $b = 1$. The total is right because the slope of the log-likelihood in the constant, $\sum_i (y_i - \hat p_i)$, is zero at the top.
:::

::: practice Before you trust a chance
- Judge it on cases the model has never seen, and on later ones if it is about the future: see [rolling evaluation](/lab/univariate-time-series-forecasting/#forecast-evaluation-guide).
- Print the log or squared charge beside the charge of the plain share. Here that is 0.632, so even the bold model knows something.
- Print the calibration slope. Below 1 the model exaggerates, above 1 it is too timid. The same second logit, learned on new cases, mends most of that. Machine learners call it Platt scaling.
- Ask the same of chances you read elsewhere. The [strategy page](/flows/strategy/) of Flows gives two chances of profit for one position, one from option prices and one from the past of the share. Only a log of settled positions can say which of the two is honest.
:::

Gneiting and Raftery wrote the standard treatment of such scores [@gneiting2007]. Whole distributions instead of a yes or a no are the business of the [forecasting course](/lab/univariate-time-series-forecasting/#forecast-distributions-idea).

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.fair.load_pandas().data
y = (d["affairs"] > 0).to_numpy().astype(float)
x = d.drop(columns="affairs")
X = np.column_stack([np.ones(len(y)), (x - x.mean())/x.std()])
def curve(z):
    return 1/(1 + np.exp(-z))
def logit(X, y):
    b = np.zeros(X.shape[1])
    for _ in range(12):
        p = curve(X @ b)
        b = b + np.linalg.solve((X.T*(p*(1 - p))) @ X, X.T @ (y - p))
    return b
def log_charge(p, y):
    return -np.log(np.where(y == 1, p, 1 - p))
def area(p, y):
    r = np.argsort(np.argsort(p)) + 1.0
    n1, n0 = y.sum(), (1 - y).sum()
    return (r[y == 1].sum() - n1*(n1 + 1)/2)/(n1*n0)
def halve(zh, z, total):
    # the modest one: half of every log-odds, the total at home kept
    a = 0.0
    for _ in range(50):
        q = curve(a + zh/2)
        a = a + (total - q.sum())/(q*(1 - q)).sum()
    return curve(a + z/2)
order = np.random.default_rng(2).permutation(len(y))
home, away = order[:100], order[100:]
b = logit(X[home], y[home])
zh, z, t = X[home] @ b, X[away] @ b, y[away]
p, q = curve(z), halve(zh, z, y[home].sum())
assert len(away) == 6266 and y[home].sum() == 29
assert round(area(p, t), 2) == round(area(q, t), 2) == 0.71
assert np.array_equal(np.argsort(p), np.argsort(q))
right = [100*np.mean((s > 0.5) == t) for s in (p, q)]
assert np.allclose(np.round(right, 1), [71.1, 71.3]), right
miss = [np.abs(s - t).mean() for s in (p, q)]
assert np.allclose(np.round(miss, 2), [0.35, 0.38]), miss
paid = [log_charge(s, t).mean() for s in (p, q)]
assert np.allclose(np.round(paid, 3), [0.606, 0.567]), paid
purse = np.exp((log_charge(q, t) - log_charge(p, t))[:300].sum())
assert 7.5e-6 < purse < 8.5e-6, purse
plain = log_charge(np.full(len(t), 0.29), t).mean()
assert round(plain, 3) == 0.632, plain
one = np.column_stack([np.ones(100), zh])
far = np.column_stack([np.ones(len(t)), z])
assert np.allclose(logit(one, y[home]), [0, 1], atol=1e-6)
assert round(logit(far, t)[1], 2) == 0.51
# the second logit, learned on 1,000 of the others, mends the rest
mended = curve(far[1000:] @ logit(far[:1000], t[:1000]))
after, bold = (log_charge(s, t[1000:]).mean() for s in (mended, p[1000:]))
assert after < bold - 0.03, (after, bold)
assert round(y.mean(), 2) == 0.32 and np.isclose(curve(zh).sum(), 29)
```

=== interactive | logit-calibration-dial | Say it louder, and pay
skills: logit.proper-scores
minutes: 6
level: advanced
param: stretch | How far the other stretches the log-odds | 0 to 3 by 0.25 | 2
param: spread | How much the cases differ | 0.25 to 2 by 0.25 | 1
param: n | Number of cases | 100 to 2000 by 100 | 1000

One forecaster knows every true chance and quotes it. The other sorts the cases just as well, but stretches each log-odds away from the middle. Case after case, the other stakes a whole purse against the quotes.

Guess first: with everything stretched to double, after how many cases is the purse down to a tenth? Then try 0.5. Is it any safer to be timid?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(67)
stretch, spread, n = {{stretch}}, {{spread}}, int({{n}})
middle = -0.75
z = middle + spread*rng.normal(size=n)

def chance(z):
    return 1/(1 + np.exp(-z))

truth = chance(z)
said = chance(middle + stretch*(z - middle))
y = rng.random(n) < truth

def log_charge(p):
    # minus the log of the chance given to what happened
    return -np.log(np.where(y, p, 1 - p))

purse = np.cumsum(log_charge(truth) - log_charge(said))/np.log(10)
print("                     honest   the other")
print(f"average miss          {np.abs(truth - y).mean():.3f}   "
      f"{np.abs(said - y).mean():.3f}")
print(f"average log charge    {log_charge(truth).mean():.3f}   "
      f"{log_charge(said).mean():.3f}")
if purse.min() < -1:
    print(f"down to a tenth after {np.argmax(purse < -1) + 1} cases")

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", ls=":")
plt.plot(np.arange(n) + 1, purse, color="C1" if stretch == 1 else "C2")
plt.xlabel("cases so far")
plt.ylabel("the other's purse, powers of ten")
```

At a stretch of 2 it takes 48 cases. Push the stretch from 1 to 3 and read the first line. The average miss gets better all the way, from 0.381 to 0.336, while the purse falls through eighty powers of ten. At a stretch of 0.5 the other says too little instead of too much, and that costs money too. The purse stands still only at 1.

```python check
def after(stretch):
    said = chance(middle + stretch*(z - middle))
    lost = np.cumsum(log_charge(truth) - log_charge(said))/np.log(10)
    return np.abs(said - y).mean(), lost
if n == 1000 and spread == 1:
    miss = [after(s)[0] for s in np.arange(1, 3.01, 0.25)]
    assert (np.diff(miss) < 0).all()
    assert (round(miss[0], 3), round(miss[-1], 3)) == (0.381, 0.336)
    assert -85 < after(3)[1][-1] < -78 and after(0.5)[1][-1] < -5
    assert np.argmax(after(2)[1] < -1) + 1 == 48
```

=== code | logit-calibration-curve | A hundred women, and six thousand to judge them
skills: logit.calibration
minutes: 10
level: advanced

Here is the bold forecaster at work. It learns from 100 women, and 6,266 others tell how honest its chances are.

A calibration curve is often drawn from ten bins, and the picture changes with the bins. This one has none: it is the best curve through the outcomes that never falls [@dimitriadis2021]. The band shows where the curve would lie if every chance were honest. Before you run it, guess: of the women given 90 %, how many said yes?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.optimize import isotonic_regression

# 6,366 married women who answered a magazine survey
d = sm.datasets.fair.load_pandas().data
y = (d["affairs"] > 0).to_numpy().astype(float)
x = d.drop(columns="affairs")
X = sm.add_constant((x - x.mean())/x.std()).to_numpy()

rng = np.random.default_rng(2)
order = rng.permutation(len(y))
home, away = order[:100], order[100:]
z = X @ sm.Logit(y[home], X[home]).fit(disp=0).params
p = 1/(1 + np.exp(-z))

def slope(rows):
    # a second logit, of the outcome on the first one's log-odds
    again = sm.add_constant(z[rows])
    return sm.Logit(y[rows], again).fit(disp=0).params[1]

print(f"calibration slope at home {slope(home):.2f}, "
      f"away {slope(away):.2f}")
for low, high in [(0, .1), (.2, .4), (.4, .6), (.6, .8), (.8, .9), (.9, 1)]:
    seen = away[(p[away] >= low) & (p[away] < high)]
    print(f"promised {p[seen].mean():4.0%}, happened "
          f"{y[seen].mean():4.0%}  ({len(seen)} women)")

rows = away[np.argsort(p[away])]
curve = isotonic_regression(y[rows]).x
# a hundred worlds in which every one of these chances is honest
worlds = (rng.random((100, len(rows))) < p[rows]).astype(float)
honest = [isotonic_regression(world).x for world in worlds]
low, high = np.quantile(honest, [0.025, 0.975], axis=0)

plt.figure(figsize=(6, 3.7))
plt.fill_between(p[rows], low, high, color="C3", alpha=0.4, lw=0)
plt.plot(p[rows], curve, color="C1")
plt.text(0.72, 0.86, "if all were honest", color="C3", ha="right")
plt.xlabel("the chance it gives")
plt.ylabel("how often it happens")
```

A promise of 94 % comes true 78 % of the time, and a promise of 5 % comes true 15 % of the time. Both ends are too far out. The curve leaves the band for three women in four, so this is not bad luck with 6,266 of them.

The model puts eight questions to 29 yeses. The old rule wants ten yeses for each question, and here are fewer than four. But no fixed count is safe. Sur and Candès show that even five to ten observations a coefficient can leave the estimates too large and the promised chances wrong [@sur2019]. And van Smeden and others find no good reason for the rule of ten [@smeden2016].

The direction is no accident either. Take 100 other women to learn from, a hundred times over. The slope away from home falls below 1 in 98 of the cases, and the bold one pays more than the modest one in 84. The size is luck. After 300 bets the middle one of these hundred purses still holds three thousandths. Twenty-nine hold less than the eight millionths of the first lesson, and 28 have grown.

```python check
assert round(slope(home), 6) == 1 and round(slope(away), 2) == 0.51
q, t = p[rows], y[rows]
top, bottom = q >= 0.9, q < 0.1
assert (round(q[top].mean(), 2), round(t[top].mean(), 2)) == (0.94, 0.78)
assert (round(q[bottom].mean(), 2), round(t[bottom].mean(), 2)) == (0.05, 0.15)
outside = ((curve < low) | (curve > high)).mean()
assert 0.70 < outside < 0.78, outside
def quick(X, y):
    b = np.zeros(X.shape[1])
    for _ in range(15):
        s = 1/(1 + np.exp(-X @ b))
        b = b + np.linalg.solve((X.T*(s*(1 - s))) @ X, X.T @ (y - s))
    return b
def paid(z, y):
    return np.logaddexp(0, np.where(y == 1, -z, z)).mean()
below, more, left = 0, 0, []
for seed in range(100):
    k = np.random.default_rng(1000 + seed).permutation(len(y))
    b, h, t = quick(X[k[:100]], y[k[:100]]), k[:100], y[k[100:2100]]
    zz, zh, a = X[k[100:2100]] @ b, X[h] @ b, 0.0
    one = np.column_stack([np.ones(2000), zz])
    below += quick(one, t)[1] < 1
    for _ in range(60):
        s = 1/(1 + np.exp(-a - zh/2))
        a = a + (y[h].sum() - s.sum())/(s*(1 - s)).sum()
    more += paid(zz, t) > paid(a + zz/2, t)
    zz, t = zz[:300], t[:300]
    left.append(np.exp(300*(paid(a + zz/2, t) - paid(zz, t))))
assert (below, more) == (98, 84), (below, more)
left = np.array(left)
assert round(np.median(left), 3) == 0.003, np.median(left)
assert ((left < 8e-6).sum(), (left > 1).sum()) == (29, 28)
```

=== read | logit-calibration-separation | Eleven parties, and no bus
skills: logit.separation
minutes: 11
level: advanced

In 1987 people were asked how they had travelled between Sydney, Canberra and Melbourne. Of the 210 trips on file 89 went by road: 30 by bus and 59 by car. Eleven of the 89 were made by parties of four or more. None of the eleven took the bus.

So how much does a large party lower the odds of the bus? A logit in statsmodels answers $-20.2$, with a standard error of 9,213 and a p-value of 0.998. The strongest pattern in the file comes out as the least significant number in the table.

Watch the estimate climb and you see why.

| After Newton step | Coefficient of a large party | Standard error | Log-likelihood |
|---|---|---|---|
| 5 | −5.7 | 6.7 | −51.992 |
| 10 | −10.7 | 82 | −51.970 |
| 15 | −15.7 | 995 | −51.970 |
| 20 | −20.7 | 12,119 | −51.970 |

Each step takes off exactly one more. The number printed is not an estimate. It is the step at which the software lost patience. The walk itself is the subject of [a lesson on Newton's method](/lab/maximum-likelihood-numerical-econometrics/#mle-optimization-guide).

::: statement When a logit has no estimate
Suppose some $b \ne 0$ has $x_i'b \ge 0$ for every yes and $x_i'b \le 0$ for every no, and is not zero for all of them. The data are then **separated**, and the likelihood has no highest point. If no such $b$ exists and $X$ has full rank, there is exactly one [@albert1984].

**Firth's correction** [@firth1993] adds half the log-determinant of the information to the log-likelihood:

$$ {#eq:firth}
\begin{aligned}
\ell^*(\beta) &= \ell(\beta) + \tfrac12 \log\det \mathcal{I}(\beta),\\
\mathcal{I}(\beta) &= \sum_i p_i(1-p_i)\,x_i x_i'.
\end{aligned}
$$

If $X$ has full rank, its top is always finite [@kosmidis2021]. In a table with one free chance per group it adds half a yes and half a no to every group.
:::

Here is the half at work. Among the large parties it makes 0.5 buses against 11.5 cars, among the others 30.5 against 48.5. The odds ratio is

$$
\frac{0.5/11.5}{30.5/48.5} = 0.069, \qquad \log 0.069 = -2.67.
$$

A large party cuts the odds of the bus to about a fifteenth. The 95 % interval, from the height of $\ell^*$, runs from 0.0005 to 0.56.

::: proof Why it runs away, and why the cure is a half
Move along $b$: the log-odds of $i$ become $x_i'\beta + t\,x_i'b$. A yes with $x_i'b \ge 0$ gets a chance that never falls as $t$ grows, and so does a no with $x_i'b \le 0$. At least one term rises for ever. So from any $\beta$ there is a higher place, and no top.

If no such $b$ exists, somebody loses in every direction: a chance for what really happened goes to zero. So the hill falls without end all around. It bends down everywhere, and so it has exactly one top.

For the half, take one group of $n$ with $k$ yeses and a chance $p$ of its own. Its information about the log-odds is $n\,p(1-p)$. Then

$$
\begin{aligned}
\ell^* ={}& k\log p + (n-k)\log(1-p)\\
&+ \tfrac12\log p + \tfrac12\log(1-p) + \text{const}.
\end{aligned}
$$

This is the log-likelihood of $k + \tfrac12$ yeses among $n+1$. With several groups, each with its own chance, the determinant is the product of theirs. So the sum falls apart into one such line for each group.

With other regressors the top is finite as well. Go far out, along any $b$ or ever closer to it. Every case with $x_i'b \ne 0$ then has $p_i(1-p_i)$ near zero. What is left of $\mathcal{I}$ says nothing about $b$. So its determinant goes to zero, and the logarithm of that to minus infinity. The log-likelihood is never above zero and cannot make up for it.
:::

## What is rare, and what is few

Firth had another aim: to remove the bias of small samples. It is worth knowing how small that bias is.

::: statement The bias of a log-odds
Let $k$ of $n$ independent cases be yeses, each with chance $p$. The estimated log-odds $\log\frac{k}{n-k}$ is too low or too high by about

$$
\frac{2p-1}{2np(1-p)} \;\approx\; -\frac{1}{2np} \quad\text{when } p \text{ is small.}
$$
:::

So it is one over twice the number of yeses you expect. Ten expected yeses give a bias of −0.05, beside a standard error of about 0.35. That holds for 10 in 1,000 and for 10 in 100,000. With 1,000 yeses in 100,000 the bias is −0.0005. **Rare is not a problem. Few is.**

::: proof One line of Taylor
Let $g(p) = \log\frac{p}{1-p}$. Its second derivative is $g'' = (2p-1)/[p(1-p)]^2$. The share $k/n$ has mean $p$ and variance $p(1-p)/n$, so the mean of $g(k/n)$ is off by about $\tfrac12 g''\,p(1-p)/n$. That is the claim. The mean is taken over samples with at least one yes and one no.
:::

King and Zeng brought such corrections to political science for events with dozens to thousands of times fewer ones than zeros [@king2001]. What decides is the number of ones, not that ratio.

::: pitfall The cure for a coefficient harms the chance
Ten yeses in 1,000 are a chance of 1.00 %, and that estimate has no bias at all. Firth's half says $10.5/1001 = 1.05$ %. It pulls every chance towards one half, and the rarer the event, the stronger the pull. If you need the chances, move the constant until they add up to the yeses you saw [@puhr2017].
:::

The half is also an opinion. It is a prior belief that very large effects are unlikely, and Rainey shows that it often says more than a sceptical researcher would [@rainey2016]. With so few cases every finite answer borrows something. Say from where.

::: practice When a standard error is in the thousands
- Cross the regressor with the outcome. Look for the empty cell, and print it: 0 of 11.
- Do not drop the variable, and never report its p-value from the usual table. That test fails precisely where effects are large [@hauck1977].
- Report Firth's estimate with an interval from its height, and the raw counts beside it.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import binom
import warnings
d = sm.datasets.modechoice.load_pandas().data
took = d[(d["choice"] == 1) & (d["mode"] >= 3)]
bus = (took["mode"] == 3).to_numpy().astype(float)
big = (took["psize"] >= 4).to_numpy().astype(float)
assert (len(bus), bus.sum(), big.sum(), bus[big == 1].sum()) == (89, 30, 11, 0)
X = np.column_stack([np.ones(89), big])
b, told = np.zeros(2), {}
for step in range(1, 21):
    p = 1/(1 + np.exp(-X @ b))
    b = b + np.linalg.solve((X.T*(p*(1 - p))) @ X, X.T @ (bus - p))
    p = 1/(1 + np.exp(-X @ b))
    se = np.sqrt(np.linalg.inv((X.T*(p*(1 - p))) @ X)[1, 1])
    height = np.log(np.where(bus == 1, p, 1 - p)).sum()
    told[step] = (b[1], se, height)
for step, c, se, height in [(5, -5.7, 6.7, -51.992), (10, -10.7, 82, -51.970),
                            (15, -15.7, 995, -51.970), (20, -20.7, 12119, -51.970)]:
    got = told[step]
    assert abs(got[0] - c) < 0.05 and abs(got[1]/se - 1) < 0.01, got
    assert abs(got[2] - height) < 0.0006, got
with warnings.catch_warnings():
    warnings.simplefilter("ignore")
    r = sm.Logit(bus, X).fit(disp=0)
assert round(r.params[1], 1) == -20.2 and round(r.bse[1]) == 9213, r.bse
assert round(r.pvalues[1], 3) == 0.998
ratio = (0.5/11.5)/(30.5/48.5)
assert (round(ratio, 3), round(np.log(ratio), 2)) == (0.069, -2.67)
def bias(n, p):
    k = np.arange(1, min(n, 2000))
    w = binom.pmf(k, n, p)
    w = w/w.sum()
    g = np.log(k/(n - k))
    mean = w @ g
    return mean - np.log(p/(1 - p)), np.sqrt(w @ (g - mean)**2)
for n, p in [(1000, 0.01), (100000, 0.0001)]:
    off, spread = bias(n, p)
    assert -0.057 < off < -0.047 and round(spread, 2) == 0.35, (off, spread)
assert round(bias(100000, 0.01)[0], 4) == -0.0005
assert round(100*10.5/1001, 2) == 1.05
```

=== code | logit-calibration-firth | A hill without an end
skills: logit.separation
minutes: 10
level: advanced

The eleven large parties again, and none of them on the bus. The code first lets Newton's method climb and prints where it stands. Then it draws two hills over the coefficient: the ordinary likelihood and Firth's.

Both hills are drawn with the constant moved to its best place each time. The ordinary one has no top, so it gives no estimate. Before you run it: does it still rule out any value?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import chi2
import statsmodels.api as sm

# Trips by road between Sydney, Canberra and Melbourne, 1987
d = sm.datasets.modechoice.load_pandas().data
took = d[(d["choice"] == 1) & (d["mode"] >= 3)]
bus = (took["mode"] == 3).to_numpy().astype(float)
large = (took["psize"] >= 4).to_numpy().astype(float)
for g, name in [(1, "four or more"), (0, "smaller")]:
    of = bus[large == g]
    print(f"{name}: {of.sum():.0f} of {len(of)} took the bus")

X, b = np.column_stack([np.ones(len(bus)), large]), np.zeros(2)
for step in range(1, 16):
    p = 1/(1 + np.exp(-X @ b))
    b = b + np.linalg.solve((X.T*(p*(1 - p))) @ X, X.T @ (bus - p))
    if step % 5 == 0:
        print(f"after {step} steps Newton stands at {b[1]:.1f}")

# both hills on a grid: the constant down, the coefficient across
const = np.linspace(-1.6, 0.6, 221)[:, None]
coef = np.linspace(-14, 3, 341)
few = 1/(1 + np.exp(-const))             # smaller parties
none = 1/(1 + np.exp(-const - coef))     # large ones
plain = 30*np.log(few) + 48*np.log(1 - few) + 11*np.log(1 - none)
info = 78*few*(1 - few) * 11*none*(1 - none)
firth = plain + 0.5*np.log(info)

plain, firth = plain.max(0), firth.max(0)
top = coef[firth.argmax()]
inside = coef[firth > firth.max() - chi2.ppf(0.95, 1)/2]
print(f"Firth: {top:.1f}, 95 % from {inside[0]:.1f} to {inside[-1]:.1f}")
print(f"odds ratio {np.exp(top):.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot(coef, plain - plain.max(), color="C3")
plt.plot(coef, firth - firth.max(), color="C1")
plt.axhline(-chi2.ppf(0.95, 1)/2, color="C3", ls=":")
plt.text(-13.5, 0.15, "likelihood: flat for ever", color="C3")
plt.text(-10.4, -4.4, "Firth's", color="C1")
plt.ylim(-6, 0.8)
plt.xlabel("coefficient of a large party")
plt.ylabel("height below the top")
```

The ordinary hill rises to the left and never comes down. Yet it rules something out. Every value above −1.1 lies more than 1.92 below the height it approaches. So a small effect is excluded, and only the lower end is missing.

Firth's hill has a top at −2.7. The price is visible too. How fast it falls on the left is decided by the half and not by travellers, since no traveller can tell −7 from −14.

```python check
assert (bus[large == 1].sum(), large.sum()) == (0, 11)
assert (bus[large == 0].sum(), (large == 0).sum()) == (30, 78)
assert round(top, 1) == -2.7
assert (round(inside[0], 1), round(inside[-1], 1)) == (-7.5, -0.6)
kept = coef[plain > plain.max() - 1.92]
assert kept[0] == -14 and -1.2 < kept[-1] < -1.1, kept[-1]
fine = np.linspace(-9, 0, 9001)
g0 = np.linspace(-2, 1, 601)[:, None]
f, n1 = 1/(1 + np.exp(-g0)), 1/(1 + np.exp(-g0 - fine))
h = (30.5*np.log(f) + 48.5*np.log(1 - f)
     + 0.5*np.log(n1) + 11.5*np.log(1 - n1)).max(0)
ends = fine[h > h.max() - 1.9207]
assert round(np.exp(ends[0]), 4) == 0.0005
assert 0.56 < np.exp(ends[-1]) < 0.57
```

=== read | logit-calibration-threshold | Where to draw the line
skills: logit.classification, logit.calibration
minutes: 10
level: advanced

A health plan can have a nurse call its members. A call costs 20. If the member was heading for ten visits to the doctor or more, the call saves 150. Otherwise it saves nothing.

A logit gives every member a chance of ten visits or more, learned from the years of other people in the RAND health experiment. Whom should the nurse call? Most software draws the line at one half. Here is what that is worth, and what other lines are worth, on people the model never saw.

| Whom to call | Calls among 9,901 | Of them right | Gain for 1,000 members |
|---|---|---|---|
| everybody | 9,901 | 5 % | −11,774 |
| chance above one half | 5 | 40 % | 20 |
| chance above 0.133 | 452 | 21 % | 557 |
| the same model, trained on a balanced sample, above one half | 2,830 | 11 % | −1,096 |

At one half the model calls five members. It is no worse a model for that. The line is in the wrong place.

::: statement The line comes from the costs
You act or you do not, and then a yes or a no turns up. Acting on a no costs you $A$ more than not acting. Not acting on a yes costs you $B$ more than acting. If $p$ is the true chance of a yes, acting is the better choice exactly when

$$ {#eq:line}
p \;>\; \frac{A}{A + B}.
$$
:::

For the nurse $A = 20$, the wasted call, and $B = 150 - 20 = 130$, the saving missed. The line is $20/150 = 0.133$. It falls at one half only if both mistakes cost the same.

Nothing in it depends on the data. It needs no tuning, no balance and no search for the best threshold. It needs one thing: a $p$ that means what it says.

::: proof Compare the two bills
Acting costs $A$ extra when a no turns up, so $(1-p)A$ on average. Not acting costs $pB$. Act when $pB > (1-p)A$. Collect the terms in $p$ and divide by $A + B$.
:::

## The habit of balancing

When yeses are few, many people throw away noes until the two are equal, or copy the yeses. The model then says yes more often. Has it learned more?

::: statement Sampling on the outcome moves only the constant
Let $\P(y=1 \mid x) = \Lambda(\alpha + x'\beta)$ with $\Lambda(z) = 1/(1+e^{-z})$. Keep each yes with chance $r_1$ and each no with chance $r_0$, whatever $x$ is. Among the kept cases

$$
\P(y = 1 \mid x) = \Lambda\Big(\alpha + \log\frac{r_1}{r_0} + x'\beta\Big).
$$
:::

So the slopes are the same, the order of the members is the same, and every chance is wrong. In the last row of the table 5 % of members need the call, and the balanced model gives an average chance of 47 %. To repair it, subtract $\log(r_1/r_0)$ from the constant.

::: proof Bayes' rule in odds
Among kept cases the odds of a yes at $x$ are $r_1 p/[r_0(1-p)]$. That is the old odds times $r_1/r_0$. Take logs. The same algebra lets doctors study a rare disease by sampling the sick and the healthy separately, in case-control studies: the odds ratios survive [@prentice1979].
:::

::: pitfall A threshold tuned on the data
Searching for the line that gains most on your own sample fits its noise, and it hides a dishonest model. If the best line is far from $A/(A+B)$, that is news about the calibration. Repair the chances, not the line.
:::

If you do not know the costs, show the gain for a range of lines and let your readers find their own. Vickers and Elkin call this picture a decision curve [@vickers2006].

::: practice What to write
- "A wasted call costs 20 and a missed one 130, so members with a chance above 13 % are called."
- The calibration on people the model has not seen, before any line is drawn.
- The gain of the rule beside the gain of calling nobody and of calling everybody.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = (d["mdvis"] >= 10).to_numpy().astype(float)
every = ["lncoins", "idp", "lpi", "fmde", "physlm", "disea",
         "hlthg", "hlthf", "hlthp"]
Z = d[every].to_numpy().astype(float)
X = np.column_stack([np.ones(len(y)), Z[:, [0, 1, 4, 5, 6, 7, 8]]])
# rows with the same answers in a run are the years of one person
person = np.r_[0, np.cumsum((np.abs(np.diff(Z, axis=0)) > 1e-9).any(1))]
side = np.random.default_rng(7).random(person[-1] + 1) < 0.5
old, new = side[person], ~side[person]
def logit(X, y, w):
    b = np.zeros(X.shape[1])
    for _ in range(12):
        p = 1/(1 + np.exp(-X @ b))
        b = b + np.linalg.solve((X.T*(w*p*(1 - p))) @ X, X.T @ (w*(y - p)))
    return b
share = y[old].mean()
even = np.where(y[old] == 1, 0.5/share, 0.5/(1 - share))
p = 1/(1 + np.exp(-X[new] @ logit(X[old], y[old], np.ones(old.sum()))))
q = 1/(1 + np.exp(-X[new] @ logit(X[old], y[old], even)))
t = y[new]
def rule(call):
    right = t[call].mean() if call.any() else 0
    return call.sum(), right, 1000*(call*(150*t - 20)).mean()
def say(got, want):
    assert got[0] == want[0] and round(got[2]) == want[2], got
    assert abs(got[1] - want[1]) < 0.005, got
say(rule(p > -1), (9901, 0.05, -11774))
say(rule(p > 0.5), (5, 0.40, 20))
say(rule(p > 20/150), (452, 0.21, 557))
say(rule(q > 0.5), (2830, 0.11, -1096))
assert round(q.mean(), 2) == 0.47 and round(t.mean(), 2) == 0.05
```

=== codechallenge | logit-calibration-moved | The model moves house
skills: logit.calibration, logit.classification
minutes: 14
level: advanced

The nurse's model was fitted on the first half of the file. Now it meets the second half, where people see the doctor less often, and nobody told it. A call costs 20 and saves 150 for a member heading for ten visits or more.

Compute `line`, the chance above which a call pays. Then find `shift`, a number to add to every log-odds. With it the chances of the first 1,000 new members must add up to the yeses among them. Last, compute `gain`: what the shifted model earns for every 1,000 of the members after those.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
y = (d["mdvis"] >= 10).to_numpy().astype(float)
x = d[["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]]
X = sm.add_constant(x.astype(float)).to_numpy()
half = len(y)//2
old = sm.Logit(y[:half], X[:half]).fit(disp=0)
z, y = X[half:] @ old.params, y[half:]  # the new members

def chance(z):
    return 1/(1 + np.exp(-z))

def earns(call, y):
    # for every 1,000 members
    return 1000*np.mean(call*(150*y - 20))

line = ...

shift = 0.0
for _ in range(20):
    # Newton again, for one number
    p = chance(z[:1000] + shift)
    shift = shift + ...

gain = ...  # of the members after the first 1,000
```

```python tests
assert np.isclose(line, 20/150), "a wasted call over all that is at stake"
first = chance(z[:1000] + shift)
gap = first.sum() - y[:1000].sum()
assert abs(gap) < 1e-6, f"the chances are off by {gap:.1f} yeses"
new, t = z[1000:], y[1000:]
right = earns(chance(new + shift) > 20/150, t)
assert np.isclose(gain, right), "shift the others, then call above the line"
print(f"The first 1,000: promised {chance(z[:1000]).sum():.0f} yeses, "
      f"{y[:1000].sum():.0f} came.")
print(f"Shift every log-odds by {shift:.2f}.")
print(f"The others earn {earns(chance(new) > 20/150, t):.0f} as it was, "
      f"{gain:.0f} after the shift.")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
y = (d["mdvis"] >= 10).to_numpy().astype(float)
x = d[["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]]
X = sm.add_constant(x.astype(float)).to_numpy()
half = len(y)//2
old = sm.Logit(y[:half], X[:half]).fit(disp=0)
z, y = X[half:] @ old.params, y[half:]

def chance(z):
    return 1/(1 + np.exp(-z))

def earns(call, y):
    return 1000*np.mean(call*(150*y - 20))

line = 20/150

shift = 0.0
for _ in range(20):
    p = chance(z[:1000] + shift)
    shift = shift + (y[:1000].sum() - p.sum())/(p*(1 - p)).sum()

gain = earns(chance(z[1000:] + shift) > line, y[1000:])
```

hint: A wasted call costs 20. A missed one costs 130, the saving less the call.
hint: Newton moves by the missing yeses over the sum of p(1 − p).
hint: `earns(chance(z[1000:] + shift) > line, y[1000:])` is the gain.
success: The order of the members travelled well. Only the level had to be learned again, and 43 yeses were enough for that.

=== quiz | logit-calibration-doubled | Every log-odds doubled
skills: logit.proper-scores
minutes: 3
level: advanced

A colleague takes an honest model and doubles every log-odds, "to make it more decisive". What changes for the worse on new cases?

- [ ] The area under the ROC curve :: It looks at the order of the cases, and doubling keeps the order.
- [ ] The share on the right side of one half :: No log-odds crosses zero when it is doubled.
- [x] The log charge :: Small chances now go to things that happen fairly often, and each of them is charged.
- [ ] The average miss, $\abs{p - y}$ :: That one gets better. It rewards exaggeration.
hint: Which of the four reads the size of a chance, and rewards the truth?
explain: Order and side of one half do not notice the change. The average miss notices and applauds. Only a strictly proper score charges for it.

=== numeric | logit-calibration-loan | When to lend
skills: logit.classification
minutes: 4
level: advanced

A loan earns the bank 400 if it is repaid and loses 3,600 if it is not. Below what chance of default, in per cent, does lending pay?

answer: 10
tol: 0.1
unit: %
hint: The action is to lend. What does a wrong loan cost, and a good one refused?
explain: Lending earns (1 − p) × 400 − p × 3,600, which is above zero when p is below 400/4,000 = 10 %. A line at one half would lend to people who default four times in ten.

```python check
answer = 100*400/(400 + 3600)
```

=== truefalse | logit-calibration-rare | One in a thousand
skills: logit.separation
minutes: 3
level: advanced

An event happens in 0.1 % of 2,000,000 cases. Because it is so rare, the coefficients of a logit on all of them need a correction for rare events.

answer: false
hint: How many yeses are there?
explain: There are 2,000 yeses, so the log-odds are off by about one over 4,000, beside a standard error near 0.02. The bias comes from few yeses and not from a small share.

=== multi | logit-calibration-charges | Who charges the shouter?
skills: logit.proper-scores
minutes: 4
level: advanced

The true chance is 60 %. One forecaster says 60 %, another says 90 %. Which of these charge the second one more on average? Choose every one that does.

- [x] The squared charge :: 0.33 against 0.24.
- [x] The log charge :: 0.98 against 0.67.
- [ ] The average miss :: 0.42 against 0.48. Here shouting pays.
- [ ] The count of cases on the wrong side of one half :: Both are wrong 40 % of the time.
hint: Work out each expected charge: 60 % of the time a yes, 40 % a no.
explain: The first two are strictly proper, so nothing is cheaper than the truth. The third is improper, and the fourth cannot tell 60 % from 90 %.

```python check
from math import log
pi = 0.6
def paid(p):
    return (pi*(1 - p)**2 + (1 - pi)*p**2,
            -pi*log(p) - (1 - pi)*log(1 - p),
            pi*(1 - p) + (1 - pi)*p)
assert [round(v, 2) for v in paid(0.9)] == [0.33, 0.98, 0.42]
assert [round(v, 2) for v in paid(0.6)] == [0.24, 0.67, 0.48]
```

=== case | logit-calibration-balanced | The sample somebody balanced
skills: logit.calibration, logit.classification
minutes: 8
level: advanced

A health plan receives a model for its nurse. The team had 735 yeses among 10,095 yearly records. It threw away noes until 735 were left, and fitted a logit on the 1,470. On 10,095 new records it reports:

| | The balanced model |
|---|---|
| Area under the ROC curve | 0.67 |
| On the right side of one half | 71 % |
| Average chance it gives | 46 % |
| Share with ten visits or more | 4.2 % |
| Calls, when it calls above one half | 2,976 |
| Gain for 1,000 members, a call costing 20 and saving 150 | −2,582 |

step: What went wrong?
- [ ] The model sorts the members badly, as an area of 0.67 shows. :: Fitted on all 10,095 records it has the same area.
- [x] Its chances belong to a world with half yeses. :: The sample was made that way, and the constant learned it.
- [ ] It was fitted on 1,470 records instead of 10,095. :: That wastes information. It cannot lift the average chance to ten times the truth.
explain: Dropping noes changes the constant and nothing else that matters. The chances answer a question about the sample.

step: All the yeses were kept, and 735 of 9,360 noes. How do you repair the chances without a new fit?
- [ ] Multiply each chance by 0.073/0.5. :: Odds scale, chances do not. This turns 90 % into 13 %, while the odds say 41 %.
- [x] Subtract 2.54 from every log-odds. :: That is the log of 9,360/735, by which the odds were inflated.
- [ ] Raise the line from one half until fewer are called. :: The calls may come right, but the chances on the screen stay false.
explain: Yeses were kept 12.7 times as often as noes. So the odds in the sample are 12.7 times too high, everywhere.

step: After the repair the average chance is 7.5 %, but only 4.2 % happen. What now?
- [ ] The repair was wrong, or the average would be right now. :: It brings back the level of the old records, which was 7.3 %.
- [ ] Balance the new records as well, to be consistent. :: That would hide the difference instead of learning it.
- [x] Learn the level again from some of the new members. :: They go to the doctor less often. Their slope is near 1, so one number is enough.
explain: Two shifts, two cures. What the sampling did is known and can be subtracted. What the move did must be learned from new people.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = (d["mdvis"] >= 10).to_numpy().astype(float)
x = d[["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]]
X = np.column_stack([np.ones(len(y)), x.to_numpy().astype(float)])
def curve(z):
    return 1/(1 + np.exp(-z))
def logit(X, y):
    b = np.zeros(X.shape[1])
    for _ in range(12):
        p = curve(X @ b)
        b = b + np.linalg.solve((X.T*(p*(1 - p))) @ X, X.T @ (y - p))
    return b
def area(p, y):
    s, back, n = np.unique(p, return_inverse=True, return_counts=True)
    r = (np.cumsum(n) - (n - 1)/2)[back]
    n1, n0 = y.sum(), (1 - y).sum()
    return (r[y == 1].sum() - n1*(n1 + 1)/2)/(n1*n0)
half = 10095
yes = np.flatnonzero(y[:half] == 1)
no = np.flatnonzero(y[:half] == 0)
assert (len(y), len(yes), len(no)) == (20190, 735, 9360)
kept = np.random.default_rng(1).choice(no, 735, replace=False)
rows = np.r_[yes, kept]
z, t = X[half:] @ logit(X[rows], y[rows]), y[half:]
whole = X[half:] @ logit(X[:half], y[:half])
p = curve(z)
assert round(area(p, t), 2) == round(area(whole, t), 2) == 0.67
assert round(np.mean((p > 0.5) == t), 2) == 0.71
assert round(p.mean(), 2) == 0.46 and round(100*t.mean(), 1) == 4.2
assert (p > 0.5).sum() == 2976
assert round(1000*np.mean((p > 0.5)*(150*t - 20))) == -2582
move = np.log(9360/735)
assert round(move, 2) == 2.54 and round(9360/735, 1) == 12.7
assert round(curve(np.log(9) - move), 2) == 0.41
assert round(0.9*0.073/0.5, 2) == 0.13
assert round(100*curve(z - move).mean(), 1) == 7.5
assert round(100*y[:half].mean(), 1) == 7.3
again = logit(np.column_stack([np.ones(half), z]), t)
assert 0.85 < again[1] < 1.15
```
