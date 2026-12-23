---
course: logit
module: logit-random
title: 6 · Tastes that differ
summary: The average customer does not exist. What that does to a forecast, how to estimate it, and what bare market shares give away.
---

=== read | logit-random-idea | The average customer does not exist
skills: logit.mixed-logit
minutes: 11
level: advanced
figure: logit-hands/tastes

Three cars share a town. The small one costs 12,000, the compact 15,000 and the limousine 60,000. They sell to 30, 30 and 40 of every 100 buyers. Now the small car is withdrawn. Where do its 30 buyers go?

McFadden's formula divides them in proportion to what the others sell already. It sends 13 of them to the compact and 17 to the limousine. Most people who wanted the cheapest car in town now buy the dearest.

The formula is not stupid. It was only told that everybody is alike, except for luck. Let half of the buyers be careful and half at ease, and give each half its own shares.

| Of 100 buyers of each kind | Small | Compact | Limousine |
|---|---|---|---|
| careful | 55 | 43 | 2 |
| at ease | 5 | 17 | 78 |
| the whole town | 30 | 30 | 40 |

The town looks the same as before. Withdraw the small car and use the formula within each half. Now 27 of its 30 buyers take the compact and 3 the limousine. Whoever bought the small car was probably careful, and the careful do not buy limousines.

::: statement The mixed logit
Person $i$ has tastes $\beta_i$ of their own, drawn from a law with density $f$. Given these tastes, McFadden's formula holds. For somebody drawn at random

$$ {#eq:mixed}
P_j = \int \frac{e^{x_j'\beta}}{\sum_k e^{x_k'\beta}}\; f(\beta)\, d\beta.
$$

If $j$ and $m$ are two options and $P_{ij}$, $P_{im}$ the chances of person $i$, then making $m$ a little better takes from $j$

$$ {#eq:cross}
-\frac{\partial P_j}{\partial v_m} = \E[P_{ij}P_{im}] = P_j P_m + \Cov(P_{ij}, P_{im}).
$$
:::

The last line holds the whole idea. In the plain logit two options take from each other in proportion to $P_jP_m$. With tastes that differ, a covariance is added: **options compete if the same people like them.** Nobody has to draw the nests by hand. They follow from what people have in common. In studies of demand the model is called a random-coefficients logit.

::: proof The covariance
For one person $\partial P_{ij}/\partial v_m = -P_{ij}P_{im}$, as in the last module. Take the average over people. The mean of a product is the product of the means plus the covariance.
:::

McFadden and Train proved that any choice model built on random utility can be approximated as closely as one pleases by a mixed logit [@mcfadden2000]. The hard part is no longer the form of the model. It is to learn from data how tastes are spread, and over which traits. In 2026 Compiani, Morozov and Seiler let a network read the pictures and descriptions of products, and gave what it saw to a mixed logit. In an experiment this foretold second choices much better than the usual list of attributes [@compiani2026].

## Averages that a computer takes

The integral [eq:mixed] has no formula. So draw a few hundred imagined people from $f$, compute the chance for each, and average. The likelihood is built from such averages.

::: statement Two rules for simulated chances
Let $\check P$ be the average over $R$ independent draws of a chance whose true mean is $P$. Then $\check P$ is right on average, and its logarithm is not:

$$ {#eq:sim}
\begin{aligned}
\E[\log \check P] &\approx \log P - \frac{\Var(\check P)}{2P^2},\\[4pt]
\Var(\check P) &= \frac{\text{const}}{R}.
\end{aligned}
$$

If one person chooses several times, first multiply the chances over these choices, draw by draw, and average afterwards.
:::

The first rule says that too few draws lower the likelihood, and most where tastes are spread widely. This error points the same way for every person, so it adds up, while the noise of sampling partly cancels. Hence more people need more draws. The second rule says that people take their tastes along from one choice to the next.

::: proof Why the logarithm is too low
Expand $\log\check P$ around $P$ to the second order. The first-order term has mean zero and the second is $-(\check P - P)^2/(2P^2)$. The variance of an average of $R$ independent draws is that of one draw, divided by $R$.
:::

::: pitfall New draws at every step
Draw fresh people each time the optimiser asks for the height, and the hill trembles under its feet. It will stop anywhere, or never. Draw once, keep the draws, and let only their mean and spread move.
:::

::: practice What to report
- The spread of each taste beside its mean, with standard errors. A spread near zero says that the plain logit was enough.
- The number of draws, and the estimates with twice as many. Stop when they stay.
- The forecast that made you do it: who takes from whom.
- Whether people were seen more than once. One choice a person says little about how people differ. Revelt and Train showed early how repeated choices are used [@revelt1998].
:::

The book to keep at hand is Train's, which stands free on its author's page [@train2009].

```python check
import numpy as np
careful, ease = np.array([55, 43, 2])/100, np.array([5, 17, 78])/100
town = (careful + ease)/2
assert np.allclose(town, [0.30, 0.30, 0.40])
def without_small(p):
    q = np.array([0, p[1], p[2]])
    return q/q.sum()
plain = 100*(without_small(town) - town)
assert (round(plain[1]), round(plain[2])) == (13, 17), plain
both = 100*((without_small(careful) + without_small(ease))/2 - town)
assert (round(both[1]), round(both[2])) == (27, 3), both
# the log of a simulated chance: a taste with mean 0 and spread 1.5
rng = np.random.default_rng(2)
def chance(z):
    return 1/(1 + np.exp(1 - 1.5*z))
P = chance(rng.normal(size=2000000)).mean()
R = 20
mean = chance(rng.normal(size=(100000, R))).mean(1)
gap = np.log(mean).mean() - np.log(P)
rule = -mean.var()/(2*P**2)
assert abs(mean.mean() - P) < 0.001 and gap < -0.005
assert abs(gap/rule - 1) < 0.1, (gap, rule)
```

=== interactive | logit-random-dial | Withdraw the small car
skills: logit.mixed-logit
minutes: 6
level: advanced
param: spread | How much feelings about price differ | 0 to 1.5 by 0.1 | 0
param: limo | Price of the limousine, in 10,000 | 1.8 to 6 by 0.3 | 6

The three cars again. At every setting they sell 30, 30 and 40, so from the sales you could not tell one setting from another. Then the small car is withdrawn, and the picture shows where its buyers go.

Start at a spread of 0, which is McFadden's formula. Guess how much spread it takes before most of them choose the compact. Then bring the price of the limousine down.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

spread, limo = {{spread}}, {{limo}}
price = np.array([1.2, 1.5, limo])
sells = np.array([0.30, 0.30, 0.40])

# 500 kinds of buyers, and a price hurts each kind differently
z = norm.ppf((np.arange(500) + 0.5)/500)
hurt = np.exp(spread*z)

def buys(worth, offered):
    v = np.where(offered, worth - np.outer(hurt, price), -np.inf)
    e = np.exp(v - v.max(1, keepdims=True))
    return (e/e.sum(1, keepdims=True)).mean(0)

# find what each car must be worth to sell 30, 30 and 40
worth = np.log(sells) + price
for _ in range(400):
    step = np.log(sells/buys(worth, [True]*3))
    worth = worth + step
    if abs(step).max() < 1e-10:
        break

after = buys(worth, [False, True, True])
gone = 100*(after - sells)/sells[0]
print(f"sales before: {np.round(100*buys(worth, [True]*3), 1)}")
print(f"of 100 buyers of the small car, {gone[1]:.0f} take the compact "
      f"and {gone[2]:.0f} the limousine")

plt.figure(figsize=(6, 3.7))
bars = plt.bar(["compact", "limousine"], gone[1:], width=0.55,
               color=["C1", "C2"])
for bar, g in zip(bars, gone[1:]):
    plt.text(bar.get_x() + bar.get_width()/2, g + 2, f"{g:.0f}",
             ha="center")
plt.ylim(0, 105)
plt.ylabel("of 100 buyers of the small car")
```

A spread of 0.2 is enough. At 1.5 nine in ten go next door. And as the limousine comes down in price it becomes a neighbour too, so it gets its customers back.

The sales did not move while you did all this. **One look at the shares of one market says nothing about who competes with whom.** It takes choices that are repeated, or markets that differ.

=== code | logit-random-people | Eight choices each
skills: logit.mixed-logit
minutes: 13
level: advanced

Two hundred simulated people choose among three cars, eight times each, at changing prices. A price hurts each of them to a different degree: −1 on average, with a spread of 1. The code fits a logit in which all are alike, and then one in which they differ.

Look for two things: what the first model says about the average feeling, and how much eight choices tell about a single person.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.optimize import minimize

rng = np.random.default_rng(15)
people, times, draws = 200, 8, 60
quality = np.array([0.0, 0.5, 1.0])
feeling = -1 + rng.normal(size=people)
price = rng.uniform(0.5, 3.5, (people, times, 3))
luck = rng.gumbel(size=(people, times, 3))
took = (quality + feeling[:, None, None]*price + luck).argmax(2)
mine = np.eye(3)[took]

# sixty imagined feelings for each person, drawn once and kept
half = rng.normal(size=(people, draws//2))
z = np.concatenate([half, -half], axis=1)

def look(t, z):
    a = t[2] + t[3]*z
    v = np.r_[0, t[:2]] + a[:, :, None, None]*price[:, None]
    e = np.exp(v - v.max(3, keepdims=True))
    p = e/e.sum(3, keepdims=True)
    # all eight choices of a person, for each imagined feeling
    whole = (p*mine[:, None]).sum(3).prod(2)
    weight = whole/whole.sum(1, keepdims=True)
    miss = mine[:, None] - p
    by_quality = miss[..., 1:].sum(2)
    by_price = (miss*price[:, None]).sum((2, 3))
    slope = np.r_[np.einsum("ir,irk->k", weight, by_quality),
                  (weight*by_price).sum(), (weight*by_price*z).sum()]
    return -np.log(whole.mean(1)).sum(), -slope, a, weight

def fit(start, free, z):
    def part(t):
        height, slope, *_ = look(np.r_[t, np.zeros(4 - free)], z)
        return height, slope[:free]
    return minimize(part, start[:free], jac=True, method="BFGS")

# without a spread one draw will do
alike = fit(np.zeros(4), 3, z[:, :1])
differ = fit(np.r_[alike.x, 0.5], 4, z)
print(f"all alike:   feeling {alike.x[2]:.2f}, "
      f"log-likelihood {-alike.fun:.1f}")
print(f"they differ: feeling {differ.x[2]:.2f} on average, spread "
      f"{abs(differ.x[3]):.2f}, log-likelihood {-differ.fun:.1f}")

# what the choices of each person say about that person
_, _, a, weight = look(differ.x, z)
guess = (weight*a).sum(1)
close = np.corrcoef(guess, feeling)[0, 1]
print(f"correlation of guess and truth {close:.2f}")
print(f"spread of the guesses {guess.std():.2f}, "
      f"of the truth {feeling.std():.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot([-4, 2], [-4, 2], color="C3", ls=":")
plt.scatter(feeling, guess, s=14, color="C1", alpha=0.8)
plt.xlabel("how much a price really hurts this person")
plt.ylabel("what eight choices say")
```

The first model says −0.74, and the average is −1. What it cannot explain by differing tastes it takes for luck, and more luck means smaller coefficients. The second model finds the average and the spread, and its log-likelihood is 70 points higher for one more number.

The picture is the better news. From eight choices the model guesses how much a price hurts each single person, with a correlation of 0.80. The guesses are drawn towards the middle, because eight choices are not many and the crowd is the best advice about a stranger.

Are sixty imagined feelings enough? Set `draws` to 240, run it again and be patient. The estimates move by 0.02 at most, so they are.

One blemish: a normal law lets some people enjoy paying, here one in six. If that is absurd, give the feelings a law that has only one sign.

```python check
assert round(alike.x[2], 2) == -0.74 and round(differ.x[2], 2) == -1.01
assert round(abs(differ.x[3]), 2) == 0.96
assert round(alike.fun - differ.fun) == 70, alike.fun - differ.fun
assert round(np.corrcoef(guess, feeling)[0, 1], 2) == 0.80
from scipy.stats import norm
assert round(norm.cdf(-1), 2) == 0.16
```

=== read | logit-random-inversion | What the shares give away
skills: logit.demand-inversion
minutes: 12
level: advanced

Often you have no buyers at all. You have a list of towns, and for each product its price, its size and its share of the town. In 1995 Berry, Levinsohn and Pakes estimated the demand for nearly every car model sold in America over twenty years from data of this kind [@berry1995].

There is a trap in such a list. Some products are better than they look: a good reputation, a pretty shape. The seller knows it and asks more. So high prices go together with high sales, and a regression concludes that buyers do not mind paying.

The hidden quality sits deep inside a formula for shares. Berry's idea of 1994 was to pull it out [@berry1994].

::: statement Berry's inversion
In one town person $i$ gets $\delta_j + \mu_{ij} + \varepsilon_{ij}$ from product $j$, and only luck from buying nothing. The number

$$
\delta_j = x_j'\beta - \alpha\,p_j + \xi_j
$$

is what $j$ is worth on average, its *mean utility*: known facts, price $p_j$, and hidden quality $\xi_j$. The $\mu_{ij}$ are the differences between people, with a given law and a finite mean. Let $s_j > 0$ be the shares and $s_0 > 0$ the share of those who buy nothing.

1. If people do not differ, then $\delta_j = \log s_j - \log s_0$.
2. If they do, exactly one set of $\delta$ gives the observed shares, and the walk

$$ {#eq:walk}
\delta \;\leftarrow\; \delta + \log s - \log \hat s(\delta)
$$

leads to it, where $\hat s(\delta)$ are the shares that the model predicts.
:::

After that the hidden quality stands in the open. $\delta_j$ is a left-hand side like any other, $\xi_j$ is its error, and the equation is linear. Price is tangled with the error, so it needs an instrument: something that moves the price and not the taste, such as the cost of steel. The rest is [two-stage least squares](/lab/instrumental-variables-2sls/#iv2sls-2sls-01).

::: proof One answer, and a walk that finds it
If nobody differs, $s_j = e^{\delta_j}/(1+\sum_k e^{\delta_k})$ and $s_0 = 1/(1+\sum_k e^{\delta_k})$. Divide and take the logarithm.

**There is an answer.** The [last module](/lab/logit-probit/#logit-choice-idea) says what the best option is worth on average. Take from it the worths, weighed by the shares that were seen:

$$
B(\delta) = \E\Big[\log\Big(1+\sum_k e^{\delta_k+\mu_{ik}}\Big)\Big] - \sum_k s_k\,\delta_k .
$$

Its slope in $\delta_j$ is $\hat s_j(\delta) - s_j$. So wherever $B$ is lowest, the shares fit. And there is a lowest place. Let $M$ be the largest of zero and all $\delta_k$. The first part of $B$ is at least $M$ less a constant. The second takes away at most $(1-s_0)M$, and it adds $s_k\abs{\delta_k}$ for every $\delta_k$ below zero. So $B$ rises without end in every direction.

**The walk finds it.** Let $T_j(\delta) = \delta_j + \log s_j - \log\hat s_j(\delta)$ be one step, and write $P_{ij}$ for the chances. The slopes of $\hat s$ give

$$
\frac{\partial T_j}{\partial \delta_k} = \frac{\E[P_{ij}P_{ik}]}{\E[P_{ij}]} \ge 0
\quad\text{for every } k,\ j \text{ included.}
$$

Add over $k$. Because $\sum_k P_{ik} = 1 - P_{i0}$, the sum is

$$
1 - \frac{\E[P_{ij}P_{i0}]}{\E[P_{ij}]} \;<\; 1 .
$$

So a step brings two starting points closer, measured by their largest difference. Put one of them on an answer, which does not move. The walk is then never farther from it than at the start. In that box the fraction is continuous and nowhere zero, so the sum stays below 1 by a fixed amount. The distance shrinks by a fixed factor at every step. A second answer cannot exist, for it would not move either.
:::

Papers call this walk the contraction. The fraction in the proof is the chance of buying nothing, averaged over the buyers of $j$. **The fewer people stay away, the slower the walk.** If one in twenty stays away, a step removes only about a twentieth of the distance.

That shares determine the worths does not lean on the logit. Berry, Gandhi and Haile proved it for any demand in which products are substitutes and none stands apart from the rest [@berry2013].

## Learning how tastes differ

For each guess of the spread the walk gives a $\delta$, and the regression gives a $\xi$. The right spread is the one at which $\xi$ has nothing to do with the instruments, which is the [method of moments](/lab/generalized-method-of-moments/#gmm-moments-01). So you need instruments for the spread as well as for the price. A good one says how crowded a product's neighbourhood is. In some towns the compact has a twin, in others it stands alone. Berry and Haile showed which variation is needed when nothing is assumed about the form of demand [@berry2014]. Ten years later they added that fewer instruments are enough if you also see what single buyers chose [@berry2024]. Gandhi and Houde show what happens if these instruments are [weak](/lab/instrumental-variables-2sls/#iv2sls-weak-idea), and how to build better ones [@gandhi2019].

::: example A cost that nobody published
A maker sells one model of car, at the price $p$ that earns most. One car more costs $c$ to make. Now raise the price by 1 %. Every buyer who stays pays 1 % of $p$ more. But $\abs{\eta}$ per cent of the buyers leave, and with each goes the margin $p - c$. The number $\eta$ is the **own-price elasticity**. At the best price nothing is left to gain, so the two are equal:

$$
p - c = \frac{p}{\abs{\eta}} .
$$

A yoghurt at 3 with an elasticity of −4 therefore costs its maker 2.25. Shares and prices have told a cost that stands in no table. An elasticity of −0.5 would put the cost below zero. And whoever sells several products asks for more, since some of those who leave one take another.
:::

::: pitfall Two careful papers, two reports
Knittel and Metaxoglou ran many optimisers on two famous data sets. The answers differed, and with them elasticities and the effect of mergers, by a factor of 2 to 5 [@knittel2014]. Six years later Conlon and Gortmaker rebuilt the method in open software and found that several local tops are rare when the problem is well identified [@conlon2020].

Both can be right. What decides is how much the choice sets differ, how good the instruments are, and how exactly the walk is finished. Dubé, Fox and Su showed that common ways to set up the computation can lead to wrong estimates [@dube2012]. Finish the walk to $10^{-12}$ and say so.
:::

::: practice What a referee asks
- The first stage of the price, and the instruments for the spread, each named.
- Own-price elasticities. If many are between −1 and 0, those sellers leave money on the table, and the model is wrong before they are.
- Who gains when each product goes: the diversion, in a table.
- The size of the market. The share of those who buy nothing is an assumption about who might have bought.
- Shares of zero. They have no logarithm, and whoever drops these rows keeps the lucky ones.
:::

Nevo's guide takes a first-time user by the hand [@nevo2000].

```python check
import numpy as np
from scipy.optimize import minimize
from scipy.stats import norm
size = np.array([0.5, 1.0, 1.2, 2.5])
mu = 1.5*norm.ppf((np.arange(500) + 0.5)/500)[:, None]*size
def chances(d):
    e = np.exp(d + mu)
    return e/(1 + e.sum(1, keepdims=True))
def bowl(d, s):
    return np.log1p(np.exp(d + mu).sum(1)).mean() - s @ d
def slope(d, s):
    return chances(d).mean(0) - s
def walk(d, s, steps):
    seen = [d]
    for _ in range(steps):
        d = d + np.log(s/chances(d).mean(0))
        seen.append(d)
    return np.array(seen)
s, start = np.array([0.2, 0.1, 0.3, 0.2]), np.array([3.0, -3, 2, -4])
for d in (np.zeros(4), start):
    hand = [(bowl(d + 1e-5*k, s) - bowl(d - 1e-5*k, s))/2e-5
            for k in np.eye(4)]
    assert np.allclose(hand, slope(d, s), atol=1e-8)
low = minimize(bowl, np.zeros(4), args=(s,), jac=slope,
               options=dict(gtol=1e-10)).x
far = abs(walk(start, s, 300) - low).max(1)
assert (np.diff(far[:60]) < 0).all() and far[-1] < 1e-6
# it rises without end: the bound of the proof, far out
rng, c = np.random.default_rng(0), abs(mu).max(1).mean()
for d in rng.normal(0, 25, (200, 4)):
    M = max(0, d.max())
    assert bowl(d, s) >= 0.2*M + s @ np.maximum(-d, 0) - c
# one in twenty stays away: what a late step leaves of the distance
few = np.array([0.30, 0.25, 0.25, 0.15])
path = walk(np.zeros(4), few, 900)
left = abs(path[120] - path[-1]).max()/abs(path[119] - path[-1]).max()
assert 0.93 < left < 0.98, left
# the margin at the best price: one product, then two in one hand
def sold(price):
    e = np.exp(np.array([2.0, 1.5]) + mu[:, :2] - price)
    return (e/(1 + e.sum(1, keepdims=True))).mean(0)
cost = np.array([1.0, 0.5])
def elasticity(price, j):
    k = 1e-5*np.eye(2)[j]
    up, down = sold(price + k)[j], sold(price - k)[j]
    return (up - down)/2e-5*price[j]/sold(price)[j]
rival = 2.0
alone = minimize(lambda a: -(a[0] - 1)*sold(np.array([a[0], rival]))[0],
                 [2.5], options=dict(gtol=1e-9)).x[0]
at = np.array([alone, rival])
assert abs((alone - 1)/(alone/abs(elasticity(at, 0))) - 1) < 1e-3
both = minimize(lambda a: -((a - cost)*sold(a)).sum(), [2.5, 2.0],
                options=dict(gtol=1e-9)).x
rule = [both[j]/abs(elasticity(both, j)) for j in (0, 1)]
assert (both - cost > 1.05*np.array(rule)).all(), (both - cost, rule)
assert 3 - 3/4 == 2.25
```

=== codechallenge | logit-random-invert | Walk back from the shares
skills: logit.demand-inversion
minutes: 14
level: advanced

A town has four products and 500 kinds of buyers, who feel differently about size. Somebody computed the shares from worths that stay secret. Find the worths.

Write `shares(worth)`, the average over buyers of McFadden's chances. Each buyer adds `extra` to the worth of each product, and buying nothing is worth 0 to everybody. Then write the walk `invert(s)`, which stops when no worth moves by more than 1e-12, and returns the worths and the number of steps.

```python starter
import numpy as np
from scipy.stats import norm

size = np.array([0.5, 1.0, 1.2, 2.5])
v = norm.ppf((np.arange(500) + 0.5)/500)
# one row for each kind of buyer
extra = 1.5*v[:, None]*size

def shares(worth):
    e = ...
    return ...

def invert(s):
    # the right answer if all buyers were alike
    worth = np.log(s) - np.log(1 - s.sum())
    for step in range(1, 5000):
        move = ...
        worth = worth + move
        if abs(move).max() < 1e-12:
            break
    return worth, step

many_stay = invert(np.array([0.10, 0.10, 0.10, 0.10]))
few_stay = invert(np.array([0.24, 0.24, 0.24, 0.24]))
```

```python tests
flat = shares(np.zeros(4))
assert np.shape(flat) == (4,), "one share for each product"
e = np.exp(extra)
assert np.allclose(flat, (e/(1 + e.sum(1, keepdims=True))).mean(0)), (
    "the 1 below stands for buying nothing")
secret = np.array([0.3, -0.7, 0.2, -1.1])
found, steps = invert(shares(secret))
assert np.allclose(found, secret, atol=1e-8), "the walk must find them"
assert many_stay[1] < few_stay[1], "compare the two towns"
print(f"found {np.round(found, 3)} in {steps} steps")
print(f"60 of 100 buy nothing: {many_stay[1]} steps.")
print(f" 4 of 100 buy nothing: {few_stay[1]} steps.")
```

```python solution
import numpy as np
from scipy.stats import norm

size = np.array([0.5, 1.0, 1.2, 2.5])
v = norm.ppf((np.arange(500) + 0.5)/500)
extra = 1.5*v[:, None]*size

def shares(worth):
    e = np.exp(worth + extra)
    return (e/(1 + e.sum(1, keepdims=True))).mean(0)

def invert(s):
    worth = np.log(s) - np.log(1 - s.sum())
    for step in range(1, 5000):
        move = np.log(s) - np.log(shares(worth))
        worth = worth + move
        if abs(move).max() < 1e-12:
            break
    return worth, step

many_stay = invert(np.array([0.10, 0.10, 0.10, 0.10]))
few_stay = invert(np.array([0.24, 0.24, 0.24, 0.24]))
```

hint: `e = np.exp(worth + extra)` has a row for each kind of buyer.
hint: The chance is `e/(1 + e.sum(1, keepdims=True))`, and the share its average over the rows.
hint: The move is `np.log(s) - np.log(shares(worth))`.
success: Four numbers nobody published, recovered from four shares to eight digits. The town where few stay away took far longer.

=== code | logit-random-market | A hundred towns, one demand
skills: logit.demand-inversion, logit.mixed-logit
minutes: 14
level: advanced

Here is the method of Berry, Levinsohn and Pakes, BLP for short, from end to end and small enough to read. A hundred simulated towns sell four cars each. Buyers like size, 1 on average with a spread of 1, and a higher price takes 1 from everybody's worth. Each car has a hidden quality that raises both its sales and its price.

You see sizes, prices, costs and shares. Three answers follow: least squares, an instrument for the price, and tastes that differ. Which numbers will the first one get wrong, and in which direction?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

rng = np.random.default_rng(14)
towns = (100, 4)
size, cost = rng.uniform(0, 3, towns), rng.uniform(0, 2, towns)
hidden = 0.5*rng.normal(size=towns)
price = 1 + 0.5*size + cost + 0.8*hidden + 0.1*rng.normal(size=towns)

def crowd(spread, buyers):
    # what size adds for each kind of buyer
    v = norm.ppf((np.arange(buyers) + 0.5)/buyers)
    return np.exp(spread*v[:, None]*size[:, None])

def shares(worth, extra):
    e = np.exp(worth)[:, None]*extra
    return (e/(1 + e.sum(2, keepdims=True))).mean(1)

seen = shares(-1 + size - price + hidden, crowd(1.0, 400))
plain = np.log(seen) - np.log(1 - seen.sum(1, keepdims=True))

def column(m):
    return m.ravel()

def rivals(m):
    # how far a car stands from the other three in its town
    return ((m[:, :, None] - m[:, None])**2).sum(2)

one = np.ones(400)
X = np.column_stack([one, column(size), column(price)])
Z = np.column_stack([one, column(size), column(cost),
                     column(rivals(size)), column(rivals(cost))])

def regress(y, Z):
    P = Z @ np.linalg.solve(Z.T @ Z, Z.T)
    b = np.linalg.solve(X.T @ P @ X, X.T @ P @ y)
    e = y - X @ b
    # the second number: what the instruments still see
    return b, e @ P @ e/(e @ e/len(y))

print("truth:                 size  1.00, price -1.00, spread 1.0")
b, _ = regress(column(plain), X)
print(f"least squares:         size {b[1]:5.2f}, price {b[2]:5.2f}")
own = b[2]*price*(1 - seen)
odd = (own > -1).mean()
print(f"   cars priced where a rise would earn more: {odd:.0%}")
b, _ = regress(column(plain), Z[:, :3])
print(f"cost as an instrument: size {b[1]:5.2f}, price {b[2]:5.2f}")

grid, left, worth = np.arange(0, 2.01, 0.1), [], plain
for spread in grid:
    # inside: the walk back from the shares; outside: the regression
    extra = crowd(spread, 50)
    for _ in range(300):
        move = np.log(seen/shares(worth, extra))
        worth = worth + move
        if abs(move).max() < 1e-7:
            break
    left.append((regress(column(worth), Z)[1], spread, worth))
height, spread, worth = min(left, key=lambda row: row[0])
b, _ = regress(column(worth), Z)
print(f"tastes that differ:    size {b[1]:5.2f}, price {b[2]:5.2f}, "
      f"spread {spread:.1f}")

plt.figure(figsize=(6, 3.7))
plt.plot(grid, [row[0] for row in left], color="C1", marker="o", ms=4)
plt.axvline(1.0, color="C3", ls=":")
plt.text(1.03, max(row[0] for row in left)*0.93, "truth", color="C3")
plt.xlabel("spread of the taste for size")
plt.ylabel("what the instruments still see")
```

Least squares finds that a price hurts little more than half as much as it does. Dear cars are good cars, and the regression credits the price with their quality. If it were right, 21 of 100 cars would sit where a rise in price loses less than 1 % of the buyers for each per cent. Their makers would earn more by asking more. Sellers seldom miss that, so a table like this one convicts the estimate.

The cost repairs most of the price, but it leaves size at 1.23. A few enthusiasts buy most of the large cars. A model without enthusiasts thinks that everybody likes size a little more.

The picture shows the search for the spread. At each point the walk finds what every car must be worth, and the regression removes size and price. What is left over should know nothing about the instruments. It knows least at 1.2, near the truth.

How near is luck. Change the seed at the top a few times and run it again. The price stays within about 0.1 of −1, while the spread wanders between 0.5 and 1.6. **Shares speak softly about how people differ.**

Real work replaces almost every line by something better: more tastes, sellers who set prices, weights for the instruments, standard errors. It finishes the walk to $10^{-12}$, where this code stops at $10^{-7}$ to save your time. The skeleton stays the same.

```python check
b_ols, _ = regress(column(plain), X)
assert [round(v, 2) for v in b_ols[1:]] == [1.05, -0.55], b_ols
own_ols = b_ols[2]*price*(1 - seen)
assert round(100*(own_ols > -1).mean()) == 21
b_iv, _ = regress(column(plain), Z[:, :3])
assert [round(v, 2) for v in b_iv[1:]] == [1.23, -0.90], b_iv
assert [round(v, 2) for v in b[1:]] == [0.97, -1.04], b
assert round(spread, 1) == 1.2
heights = [row[0] for row in left]
assert min(heights) == heights[12] and heights[0] > 10*heights[12]
# twelve more worlds, with a coarser crowd: price and spread
def again(seed):
    rng = np.random.default_rng(seed)
    size, cost = rng.uniform(0, 3, towns), rng.uniform(0, 2, towns)
    hidden = 0.5*rng.normal(size=towns)
    price = (1 + 0.5*size + cost + 0.8*hidden
             + 0.1*rng.normal(size=towns))
    def crowd(spread, buyers):
        v = norm.ppf((np.arange(buyers) + 0.5)/buyers)
        return np.exp(spread*v[:, None]*size[:, None])
    seen = shares(-1 + size - price + hidden, crowd(1.0, 400))
    X = np.column_stack([one, column(size), column(price)])
    Z = np.column_stack([one, column(size), column(cost),
                         column(rivals(size)), column(rivals(cost))])
    P = Z @ np.linalg.solve(Z.T @ Z, Z.T)
    worth = np.log(seen) - np.log(1 - seen.sum(1, keepdims=True))
    found = []
    for spread in np.arange(0.2, 2.01, 0.2):
        for _ in range(60):
            move = np.log(seen/shares(worth, crowd(spread, 20)))
            worth = worth + move
            if abs(move).max() < 1e-4:
                break
        y = column(worth)
        b = np.linalg.solve(X.T @ P @ X, X.T @ P @ y)
        e = y - X @ b
        found.append((e @ P @ e/(e @ e), spread, b[2]))
    return min(found)[1:]
worlds = np.array([again(1000 + k) for k in range(12)])
off = worlds.std(0)
assert 0.15 < off[0] < 0.5 and off[1] < 0.12, off
assert abs(worlds.mean(0) - [1, -1]).max() < 0.3, worlds.mean(0)
```

=== quiz | logit-random-cocoa | A chocolate bar needs an instrument
skills: logit.demand-inversion
minutes: 4
level: advanced

You estimate the demand for thirty chocolate bars in a hundred towns over three years. Good bars are dearer, so the price needs an instrument. Which candidate do you take?

- [x] What the cocoa in the bar cost in that month :: It moves the price through the maker's costs, and hardly anybody buys chocolate because cocoa became dear.
- [ ] The money spent on advertising the bar :: Advertising works on the wish to buy, so it belongs in the equation itself.
- [ ] Last year's sales of the same bar :: A good bar sold well last year too. The hidden quality comes along.
- [ ] The price of the same bar in the next town :: It shares the costs, which is good, and every fashion that reaches both towns, which is not.
hint: What moves the price and leaves the taste alone?
explain: How much cocoa a bar holds is itself something buyers taste. So put that amount among the known facts, and let the month's price of cocoa do the work.

=== numeric | logit-random-hidden | What the table does not know
skills: logit.demand-inversion
minutes: 5
level: advanced

In a town 20 % of the people buy one yoghurt, 50 % buy none, and the rest take other brands. Treat all buyers as alike, and let buying none be worth 0. The yoghurt's sugar and fruit are worth 1.0. Each unit of price takes away 0.5, and its price is 3. What is its hidden quality $\xi$?

answer: -0.416
tol: 0.006
hint: First find what the yoghurt is worth on average, from the two shares alone.
hint: Then take away what the known facts explain, 1.0 − 0.5 × 3.
explain: It is worth log 0.20 − log 0.50 = −0.92. The known facts give −0.50. The other −0.42 is something that buyers know and your table does not: it sells worse than it should.

```python check
import numpy as np
delta = np.log(0.20) - np.log(0.50)
assert round(delta, 2) == -0.92
answer = delta - (1.0 - 0.5*3)
```

=== multi | logit-random-evidence | What tells one crowd from another
skills: logit.mixed-logit
minutes: 4
level: advanced

You want to know how widely tastes are spread. Which data can tell you? Choose every one that can.

- [x] Two hundred people who choose eight times each, at changing prices :: Whoever flees every rise in price, and whoever never does, shows it over eight choices.
- [ ] A million people who choose once each from the same four cars :: They give four shares, very exactly. A plain logit already fits four shares without error.
- [x] What the buyers would have taken if their choice had been sold out :: Second choices show who competes with whom, and that is what the spread decides.
- [x] The shares in a hundred towns where different cars are sold :: The compact has a twin in some towns and stands alone in others. What the twin takes, and from whom, gives the spread away.
hint: Which of them show the same tastes facing different choices?
explain: The spread is seen when something changes and the people stay. One set of options at one set of prices shows no change, however many people choose from it.

=== case | logit-random-merger | One maker, two suitors
skills: logit.mixed-logit
minutes: 9
level: advanced

The maker of the small car wants to merge. Two partners are willing: the maker of the compact, who earns 3,000 on each car, and the maker of the limousine, who earns 20,000. How hard would each merger push up the price of the small car?

Today a rise in that price loses buyers for good. After the merger some of them come back through the partner's door. So one multiplies two numbers: the part of the lost buyers who go to the partner, and what the partner earns on each. Farrell and Shapiro proposed this as a first look at a merger [@farrell2010].

Here is where the buyers go if the small car disappears.

| Of 100 buyers of the small car | to the compact | to the limousine |
|---|---|---|
| plain logit | 43 | 57 |
| logit with two kinds of buyers | 89 | 11 |

Both models give the shares of the town, 30, 30 and 40, exactly.

step: What does the plain logit tell the authority?
- [ ] Beware of the compact, the nearest neighbour of the small car. :: You know that they are neighbours. The formula does not, and sends most buyers to the limousine.
- [x] Beware of the limousine: 11,400 a car, against 1,290 with the compact. :: That is 0.57 × 20,000 against 0.43 × 3,000.
- [ ] Beware of neither: no partner sells more than 40 %. :: A share says how large a partner is, and not how many of the lost buyers it catches.
explain: The larger number comes from the limousine's share and margin. Nobody was asked whether buyers of the cheapest car would think of a limousine.

step: What decides between the two rows?
- [ ] Which model fits the shares of the town better :: Both fit them without error, and so would many others.
- [ ] A list of sales with ten times as many buyers from the same town :: The same three shares, with one more decimal.
- [x] Asking buyers of the small car what they would have bought instead :: Second choices are the row itself, asked instead of computed.
explain: Berry, Levinsohn and Pakes learned from the second choices of car buyers who competes with whom [@berry2004]. Where nobody has asked, towns or years with other cars on offer have to do the work.

step: Of 500 buyers asked, 425 name the compact and 75 the limousine. What do you write?
- [ ] Only the merger with the compact is a danger: 85 of 100 go there. :: You forgot what each of the other fifteen is worth to the limousine's maker.
- [x] Both push about equally: 2,550 with the compact, 3,000 with the limousine. :: That is 0.85 × 3,000 and 0.15 × 20,000. Few go to the limousine, and each is worth much there.
- [ ] Only the merger with the limousine is a danger, as the plain logit said. :: Its figure was nearly four times too high.
explain: The 15 % is known to within 3 points, so the 3,000 to within 600. The survey cannot rank the two mergers. It also asked about a car that is gone. After a small rise in price the two kinds of buyers in the table would split 83 to 17, if both mind the price alike. That gives 2,490 and 3,390, and again no clear winner. Conlon and Mortimer show how such measures hang together [@conlon2021]. Costs saved and the answers of rivals are still missing.

```python check
import numpy as np
compact, limousine = 3000, 20000
assert (round(0.57*limousine), round(0.43*compact)) == (11400, 1290)
assert (round(100*30/70), round(100*40/70)) == (43, 57)
careful, ease = np.array([55, 43, 2]), np.array([5, 17, 78])
to = sum(k[0]*k[1:]/k[1:].sum() for k in (careful, ease))/60
assert (round(100*to[0]), round(100*to[1])) == (89, 11), to
share = 75/500
assert (round(425/500*compact), round(share*limousine)) == (2550, 3000)
wide = 1.96*np.sqrt(share*(1 - share)/500)
assert round(100*wide) == 3 and 600 <= wide*limousine < 650
# a small rise in price: equation cross, summed over the two kinds
edge = sum(k[0]*k[1:] for k in (careful, ease))
edge = edge/edge.sum()
assert np.round(100*edge).tolist() == [83, 17]
assert (round(edge[0]*compact, -1), round(edge[1]*limousine, -1)) == (
    2490, 3390)
assert 3.5 < 11400/3000 < 4
```
