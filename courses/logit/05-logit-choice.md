---
course: logit
module: logit-choice
title: 5 · Choosing among many
summary: You see the winner and never the race. What a choice among several options can tell, and what one more option does.
---

=== read | logit-choice-idea | You see the winner, never the race
skills: logit.random-utility
minutes: 10
level: advanced
figure: logit-hands/race

In 1987 people on their way between Sydney, Canberra and Melbourne were asked how they travelled. The file holds 210 trips, and each went by plane, train, bus or car.

| Income of the household | Plane | Train | Bus | Car |
|---|---|---|---|---|
| up to 10,000 dollars, 33 trips | 15 % | 61 % | 21 % | 3 % |
| above 50,000 dollars, 39 trips | 44 % | 13 % | 5 % | 38 % |

A yes or a no was the side on which one hidden number fell. Here every traveller has four hidden numbers, one for each way to go. You are told only which of them was the largest.

So let each number have two parts. One part you can explain: cost, hours, income. The other is luck as far as you can see: a fear of flying, an aunt who lives by the station. Thurstone thought of judgements in this way in 1927, long before anybody estimated them [@thurstone1927].

::: statement Random utility and McFadden's formula
Traveller $i$ gets $u_{ij} = v_{ij} + \varepsilon_{ij}$ from option $j$ and takes the largest. Let the $\varepsilon_{ij}$ be independent, each with the Gumbel law $\P(\varepsilon \le t) = \exp(-e^{-t})$. Then

$$ {#eq:shares}
\P(i \text{ takes } j) = \frac{e^{v_{ij}}}{\sum_k e^{v_{ik}}},
$$

and the best of the options is worth $\log \sum_k e^{v_{ik}} + 0.577$ on average.
:::

Why that odd law for the luck? The largest of several Gumbels is a Gumbel again, so the race can be worked out by hand. With two options the difference of two Gumbels has the logistic law, and the formula is the logit you know.

The same race is run whenever a language model writes. Every word that could come next has an explained number, which is called its logit. The word is then usually drawn by this very formula, which goes by the name of softmax there. The "temperature" that one can set is the strength of the luck.

::: proof The best of several Gumbels
Write $S = \sum_k e^{v_k}$ and drop the $i$. The number $u_k$ stays below $t$ with chance $\exp(-e^{v_k - t})$. All of them stay below $t$ with the product of these, $\exp(-S e^{-t})$. That is a Gumbel law moved by $\log S$, and a Gumbel has mean 0.577.

Option $j$ wins if $u_j$ lands at some $t$ while the others stay below it. The density of $u_j$ at $t$ is $e^{v_j - t}\exp(-e^{v_j - t})$. Multiplied by the chance of the others, everything under the exponential joins to $S$:

$$
\P(j) = \int e^{v_j - t}\,\exp(-S e^{-t})\,dt = \frac{e^{v_j}}{S}.
$$

The last step puts $s = e^{-t}$, which leaves $e^{v_j}\int_0^\infty e^{-Ss}\,ds$.
:::

::: aside No other law would do
In the formula $K$ options of equal worth count as one that is better by $\log K$. So the largest of $K$ draws of luck must have the law of a single draw, moved up by $\log K$. If the draws are independent, only the Gumbel does that. McFadden proved it in 1974, under a mild condition [@mcfadden1974].
:::

## What can be learned, and what cannot

Add 5 to all four numbers of a traveller and the winner is the same. So only differences between options leave a trace.

A fact about the *option*, such as its cost, differs between options and can have one coefficient for all. Books call this a **conditional logit**. A fact about the *traveller*, such as income, is the same for all four. It needs a coefficient for each option, and one option must serve as the zero. That is the **multinomial logit**. The formula is one and the same, and a model may hold facts of both kinds.

::: example What is the train worth?
Let $S$ be the sum below the line in the formula. Close the train, and the best of the rest is worth $\log(S - e^{v_{\text{train}}})$. The loss is $-\log(1 - P)$, where $P$ is the chance of taking the train.

Say $P = 0.30$, and a dollar of cost lowers $v$ by 0.02. Then the loss is $0.357/0.02 = 18$ dollars a trip, averaged over those who would have taken the train and those who would not. Whether that holds depends on what the formula assumes about the other three, as the next lesson shows.
:::

::: pitfall The sign that misleads
Fit the 210 trips with income and party size, and measure all coefficients against the train. The coefficient of income for the bus is $+0.27$. So do richer travellers take the bus more often?

No. They take it *less* often: 10,000 dollars more lower its share by 1 point on average. A share moves by $P_j(\beta_j - \bar\beta)$, where $\bar\beta$ is the average of all four coefficients, weighted by the shares. So the sign that counts is the sign of the distance to that average, and not to zero.
:::

::: practice What to print
- How each share moves, in points, and not only the coefficients. The four numbers add up to zero.
- The option that serves as the zero, in the caption of the table.
- Coefficients of cost and time as a ratio: what an hour is worth in dollars. The unit of $v$ cancels.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.modechoice.load_pandas().data
w = d[d["choice"] == 1]
mode = w["mode"].to_numpy().astype(int)
income, party = w["hinc"].to_numpy(), w["psize"].to_numpy()
def shares(k):
    return [round(100*np.mean(mode[k] == j)) for j in (1, 2, 3, 4)]
low, high = income <= 10, income > 50
assert (len(mode), low.sum(), high.sum()) == (210, 33, 39)
assert shares(low) == [15, 61, 21, 3] and shares(high) == [44, 13, 5, 38]
assert round(-np.log(0.7), 3) == 0.357 and round(-np.log(0.7)/0.02) == 18
# luck of strength T: the race and the formula with v/T agree
v = np.array([2, 1, 0.5, -1])
luck = np.random.default_rng(3).gumbel(size=(400000, 4))
for T in (0.5, 1, 2):
    race = np.bincount((v + T*luck).argmax(1), minlength=4)/400000
    e = np.exp(v/T)
    assert abs(race - e/e.sum()).max() < 0.003
X = np.column_stack([np.ones(210), income/10, party])
# the train is the zero: recode it as 0
code = np.where(mode == 2, 0, mode)
fit = sm.MNLogit(code, X).fit(disp=0)
b = np.asarray(fit.params)
assert round(b[1, 1], 2) == 0.27, b
p0 = np.asarray(fit.predict(X))
p1 = np.asarray(fit.predict(X + np.array([0, 1e-4, 0])))
move = 100*((p1 - p0)/1e-4).mean(0)
assert -1.2 < move[2] < -0.8 and abs(move.sum()) < 1e-6, move
```

=== code | logit-choice-income | Who takes the train?
skills: logit.random-utility
minutes: 11
level: advanced

Two facts about the traveller: the income of the household and the size of the party. Each needs a coefficient for plane, train and bus, with the car as the zero. That is nine numbers with the constants. The hill has at most one top here too, and Newton's steps find it as they did for a yes and a no.

Before you run it: at which income will the plane overtake the train?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.modechoice.load_pandas().data
took = d[d["choice"] == 1]
mode = took["mode"].to_numpy().astype(int) - 1
names = ["plane", "train", "bus", "car"]
income = took["hinc"].to_numpy()/10  # in 10,000 dollars
party = took["psize"].to_numpy()
X = np.column_stack([np.ones(len(mode)), income, party])
Y = np.eye(4)[mode]

def chances(B, X):
    # one row of B for each way to travel; the car's is zero
    v = X @ np.vstack([B, np.zeros(3)]).T
    e = np.exp(v - v.max(1, keepdims=True))
    return e/e.sum(1, keepdims=True)

B = np.zeros((3, 3))
for _ in range(8):
    P = chances(B, X)[:, :3]
    pull = (Y[:, :3] - P).T @ X
    # how the nine pulls change with the nine coefficients
    W = np.einsum("ia,ab->iab", P, np.eye(3)) - P[:, :, None]*P[:, None]
    H = np.einsum("iab,ij,ik->ajbk", W, X, X).reshape(9, 9)
    B = B + np.linalg.solve(H, pull.ravel()).reshape(3, 3)

P = chances(B, X)
print(f"log-likelihood {np.log(P[Y == 1]).sum():.2f}")
check = sm.MNLogit(mode, X).fit(disp=0)
print(f"statsmodels    {check.llf:.2f}")
for column, words in [(1, "10,000 dollars more"), (2, "one person more")]:
    step = np.zeros(3)
    step[column] = 1e-5
    move = 100*((chances(B, X + step) - P)/1e-5).mean(0)
    print(words + ": " + ", ".join(
        f"{name} {m:+.1f}" for name, m in zip(names, move)) + " points")

grid = np.linspace(0.5, 7, 60)
alone = np.column_stack([np.ones(60), grid, np.ones(60)])
curves = chances(B, alone)
plt.figure(figsize=(6, 3.7))
for k, name in enumerate(names):
    plt.plot(10*grid, curves[:, k], color=["C1", "C2", "C3", "C0"][k])
    plt.text(71, curves[-1, k], name, va="center")
plt.xlim(5, 80)
plt.xlabel("income of the household, thousand dollars")
plt.ylabel("chance, for one traveller alone")
```

At about 30,000 dollars, and there the bus turns as well. Until then its chance barely moves. After that it falls, because the bus gains from those who leave the train and loses to the plane. No single coefficient says so.

Do not read the levels as the market of 1987. The sample was drawn by the outcome: plane, train and bus stand in it more often than among all travellers, the car less often. Manski and Lerman showed how to estimate from such choice-based samples [@manski1977]. In a logit they move the constants and leave the other coefficients alone. The reason is worked out in [a lesson on thresholds](/lab/logit-probit/#logit-calibration-threshold).

```python check
assert round(np.log(P[Y == 1]).sum(), 2) == round(check.llf, 2) == -253.34
bus = curves[:, 2]
assert bus[(10*grid < 31)].min() > 0.19 and bus[-1] < 0.11
ahead = curves[:, 0] > curves[:, 1]
assert 29 < 10*grid[ahead.argmax()] < 32 and ahead[ahead.argmax():].all()
```

=== interactive | logit-choice-dial | Paint half the buses blue
skills: logit.irrelevant-alternatives
minutes: 6
level: advanced
param: strange | How different the buses are, λ | 0.05 to 1 by 0.05 | 1
param: colours | Colours of bus | 1 to 6 by 1 | 2
param: good | How good the bus is, against the car | −2 to 2 by 0.25 | 0

Car and bus share the road evenly, all buses red. Now the company paints half of them blue. Nobody cares about the colour. How many travellers should the car lose?

At λ = 1 each colour is an option of its own with its own luck, as in the last lesson. Give the buses more colours and watch the car. Then slide λ down, which makes the luck of all buses more and more the same.

```python
import numpy as np
import matplotlib.pyplot as plt

strange, colours, good = {{strange}}, int({{colours}}), {{good}}

def split(n):
    # n buses of quality good against one car of quality 0
    best_bus = strange*np.log(n*np.exp(good/strange))
    bus = 1/(1 + np.exp(-best_bus))
    return 1 - bus, bus/n

plt.figure(figsize=(6, 3.7))
for row, n in enumerate([colours, 1]):
    car, each = split(n)
    plt.barh(row, car, color="C1", height=0.5)
    plt.text(car/2, row, f"car {car:.0%}", color="k",
             ha="center", va="center")
    for k in range(n):
        plt.barh(row, each, left=car + k*each, height=0.5,
                 color="C0" if k % 2 else "C2", edgecolor="k")
plt.yticks([0, 1], [f"{colours} colours", "1 colour"])
plt.xlim(0, 1)
plt.xlabel("share of travellers")
before, after = split(1)[0], split(colours)[0]
print(f"the car had {before:.1%} and has {after:.1%}")
print(f"the paint took {(before - after)/before:.0%} of its travellers")
```

At λ = 1 a coat of paint costs the car a third of its travellers, and six colours cost it seven tenths. Near λ = 0 it loses almost nobody, which is right for paint. The next lesson says what stands behind the slider.

=== read | logit-choice-iia | The ratio that never hears the news
skills: logit.irrelevant-alternatives
minutes: 11
level: advanced

A car and a red bus have half of the travellers each. Then a blue bus arrives, the red one in every way but its colour. Common sense says that the car keeps its half and the buses share the rest. McFadden's formula says a third each.

Look at the formula and you see why. Divide the chance of the car by the chance of the red bus, and the sum below the line cancels. What is left is $e^{v_{\text{car}} - v_{\text{red}}}$. The blue bus is not in it, and nothing you ever learn about the blue bus can be.

::: statement Independence of irrelevant alternatives
Under McFadden's formula the ratio $P_j/P_k$ depends on $j$ and $k$ alone. So if option $m$ closes, everybody else gains in proportion:

$$ {#eq:prop}
P_j^{\text{new}} = \frac{P_j}{1 - P_m} \quad\text{for every } j \ne m,
$$

and if $m$ becomes a little better, all the others lose the same percentage of what they had.
:::

::: proof Two lines
Let $S$ be the sum below the line. Without $m$ it is $S - e^{v_m} = S(1 - P_m)$. Each remaining chance is divided by the same number $1 - P_m$. For a small change, $\partial \log P_j / \partial v_m = -P_m$, which does not contain $j$.
:::

This is no side effect. McFadden began with the independence, an axiom of Luce's from 1959, and reached the formula with the help of two milder ones. The same chapter carries the warning, with a second brand of bus [@mcfadden1974]. Use the formula, it says, only where people see the options as distinct and weigh each on its own.

Sometimes they do. If the options really differ by independent luck, a newcomer does take from all in proportion. For two buses it is absurd. They share their luck: whoever loves the red bus today, because one can read on it, loves the blue one too.

## Give relatives the same luck

Put options that resemble each other into a **nest**. Within the nest the luck is partly shared.

::: statement The nested logit
Each option belongs to one nest $g$, and each nest has a number $\lambda_g$ above 0 and at most 1. Let $I_g = \log \sum_{k \in g} e^{v_k/\lambda_g}$, the **log-sum** of the nest. Then

$$ {#eq:nest}
P_j = \underbrace{\frac{e^{\lambda_g I_g}}{\sum_h e^{\lambda_h I_h}}}_{\text{the nest}} \cdot \underbrace{\frac{e^{v_j/\lambda_g}}{\sum_{k\in g} e^{v_k/\lambda_g}}}_{\text{within it}}.
$$

The luck of two options in one nest has correlation $1 - \lambda_g^2$. At $\lambda_g = 1$ it is McFadden's formula. As $\lambda_g \to 0$ the nest counts as its best member.
:::

::: proof Shared luck is a Gumbel too
Let the luck of the options have the joint law $\exp\big(-\sum_g H_g^{\lambda_g}\big)$ with $H_g = \sum_{k\in g} e^{-t_k/\lambda_g}$. Each option alone still has the Gumbel law. The best number in nest $g$ stays below $t$ with chance $\exp(-e^{\lambda_g I_g - t})$. That is a Gumbel moved by $\lambda_g I_g$. So the nests race against each other as single options would, which gives the first factor.

Within a nest, option $j$ is the best at the height $t$ with density $\exp(-H^{\lambda})\,H^{\lambda-1}\,e^{(v_j-t)/\lambda}$, where $H = \sum_k e^{(v_k-t)/\lambda}$. For two options the ratio of these is $e^{(v_j-v_k)/\lambda}$ at every $t$. So who wins inside has nothing to do with how high the nest stands, and the second factor multiplies the first. As $\lambda_g$ falls, the largest term takes over the sum in $I_g$, and $\lambda_g I_g$ goes to the largest $v_k$.

For the correlation, write the luck as $C + \lambda e_j$ with one $C$ for the nest and independent Gumbels $e_j$. Such a $C$ exists: take $\lambda \log S$, where $S > 0$ has $\E[e^{-uS}] = e^{-u^\lambda}$. Given $S$ the joint law is $e^{-SH}$ with the $H$ of the nest, and its average is $e^{-H^\lambda}$. The luck has the variance $\pi^2/6$ of a Gumbel, and so has $e_j$. Hence $\Var(C) = (1-\lambda^2)\,\pi^2/6$, which is the covariance.
:::

| λ of the two buses | Car | Red bus | Blue bus |
|---|---|---|---|
| 1: strangers | 33 % | 33 % | 33 % |
| 0.5 | 41 % | 29 % | 29 % |
| 0.1 | 48 % | 26 % | 26 % |
| 0: twins | 50 % | 25 % | 25 % |

Inside a nest the old rule of proportion still holds, and so it does between nests. You decide which options are relatives. The data only say how close they are.

::: pitfall A test that cannot decide for you
One can drop an option, fit again, and ask whether the coefficients moved. Hausman and McFadden proposed this in 1984 [@hausman1984]. Cheng and Long simulated the usual tests of this kind and found them unsatisfactory for applied work [@cheng2007]. Often they reject for options that are plainly distinct, and pass options that are near copies. A passed test does not make red and blue strangers.
:::

::: practice Before you forecast a new option
- Say aloud whom it will take its customers from. If the model says "everybody, in proportion", ask whether you believe it.
- Put near copies in one nest and report λ with its interval. Near 1 the nest was not needed. Above 1 it was probably drawn in the wrong place.
- Facts about the travellers help. The rule of proportion binds for each kind of traveller and not for the crowd. What it cannot handle is a likeness you did not measure.
:::

Tastes that differ from person to person break the rule in another way. They are the subject of [the next module](/lab/logit-probit/#logit-random-idea).

```python check
import numpy as np
def split(lam):
    bus = 2**lam/(1 + 2**lam)
    return [round(100*v) for v in (1 - bus, bus/2)]
assert split(1) == [33, 33] and split(0.5) == [41, 29]
assert split(0.1) == [48, 26] and split(1e-9) == [50, 25]
# the correlation of the luck, by simulation: a positive stable C
rng = np.random.default_rng(1)
lam, n = 0.5, 400000
u, w = rng.uniform(0, np.pi, n), rng.exponential(size=n)
stable = (np.sin(lam*u)/np.sin(u)**(1/lam)
          * (np.sin((1 - lam)*u)/w)**((1 - lam)/lam))
C = lam*np.log(stable)
e = rng.gumbel(size=(2, n))
luck = C + lam*e
assert abs(luck[0].mean() - 0.577) < 0.01, luck[0].mean()
assert abs(luck[0].var() - np.pi**2/6) < 0.03, luck[0].var()
assert abs(np.corrcoef(luck)[0, 1] - (1 - lam**2)) < 0.01
```

=== codechallenge | logit-choice-close | Close the railway
skills: logit.irrelevant-alternatives, logit.random-utility
minutes: 14
level: advanced

Two thousand simulated travellers choose among plane, train, bus and car. Their explained numbers stand in the columns of `v`, in this order.

Write `logit(v)`, the chances under McFadden's formula. Then write `nested(v, lam)`, where train and bus share a nest and plane and car stand alone. The last lines close the railway and ask how many of its riders turn to the bus.

```python starter
import numpy as np

rng = np.random.default_rng(6)
n = 2000
v = np.array([-0.3, 0.4, 0.0, 0.4]) + 0.8*rng.normal(size=(n, 4))

def logit(v):
    # one row a traveller, each row adds up to 1
    return ...

def nested(v, lam):
    train_bus = v[:, 1:3]
    within = ...     # chances inside the nest
    worth = ...      # what the nest is worth as one option
    three = logit(np.column_stack([v[:, 0], worth, v[:, 3]]))
    return np.column_stack([three[:, 0], three[:, [1]]*within, three[:, 2]])

closed = v.copy()
closed[:, 1] = -np.inf  # nobody can take the train

def to_the_bus(rule):
    before, after = rule(v).mean(0), rule(closed).mean(0)
    return (after[2] - before[2])/before[1]

by_logit = to_the_bus(logit)
by_nest = to_the_bus(lambda v: nested(v, 0.3))
```

```python tests
small = np.array([[0.0, 1.0, 1.0, 0.0], [np.log(2), 0.0, 0.0, 0.0]])
got = logit(small)
assert np.shape(got) == (2, 4), "one chance for each option"
assert np.allclose(got.sum(1), 1), "each traveller takes one option"
assert np.allclose(got[1], [.4, .2, .2, .2]), "divide by the row's sum"
assert np.allclose(nested(v, 1.0), logit(v)), "at 1 nothing changes"
twins = nested(np.zeros((1, 4)), 1e-3)[0]
assert np.allclose(twins, [1/3, 1/6, 1/6, 1/3], atol=1e-3), "near 0, twins"
assert by_nest > by_logit, "a nest sends more train riders to the bus"
print(f"Under McFadden's formula {by_logit:.0%} of the train's riders "
      "turn to the bus.")
print(f"With train and bus in one nest, {by_nest:.0%} do.")
```

```python solution
import numpy as np

rng = np.random.default_rng(6)
n = 2000
v = np.array([-0.3, 0.4, 0.0, 0.4]) + 0.8*rng.normal(size=(n, 4))

def logit(v):
    e = np.exp(v)
    return e/e.sum(1, keepdims=True)

def nested(v, lam):
    train_bus = v[:, 1:3]
    within = logit(train_bus/lam)
    worth = lam*np.log(np.exp(train_bus/lam).sum(1))
    three = logit(np.column_stack([v[:, 0], worth, v[:, 3]]))
    return np.column_stack([three[:, 0], three[:, [1]]*within, three[:, 2]])

closed = v.copy()
closed[:, 1] = -np.inf

def to_the_bus(rule):
    before, after = rule(v).mean(0), rule(closed).mean(0)
    return (after[2] - before[2])/before[1]

by_logit = to_the_bus(logit)
by_nest = to_the_bus(lambda v: nested(v, 0.3))
```

hint: `e = np.exp(v)`, then divide by `e.sum(1, keepdims=True)`.
hint: Inside the nest the same formula holds with `train_bus/lam`.
hint: The nest is worth `lam*np.log(np.exp(train_bus/lam).sum(1))`.
success: The same travellers and the same numbers, and the bus gets half of the train's riders instead of a third. What decided it was whom you called relatives.

=== code | logit-choice-waiting | The best variable in the file
skills: logit.random-utility
minutes: 11
level: advanced

For every trip the file holds four costs and four travel times, one for each way to go. That is enough for a value of time: how many dollars would a traveller pay to arrive an hour earlier?

It also holds the minutes spent waiting at the terminal. Put them in and the fit improves enormously. Look at the price of an hour's waiting, and at the last lines of the output, before you celebrate.

```python
import numpy as np
import statsmodels.api as sm

# 210 trips between Sydney, Canberra and Melbourne, 1987
d = sm.datasets.modechoice.load_pandas().data

def table(name):
    # a row for each trip: plane, train, bus, car
    return d[name].to_numpy().reshape(210, 4)

took = table("choice").argmax(1)
cost, hours = table("invc"), table("invt")/60
wait, party = table("ttme")/60, table("psize")[:, 0]

def fit(*facts):
    # every model has a constant for plane, train and bus
    flat = [np.broadcast_to(np.eye(4)[k], (210, 4)) for k in range(3)]
    X = np.stack([*facts, *flat], axis=2)
    b = np.zeros(X.shape[2])
    for _ in range(10):
        e = np.exp(X @ b)
        p = e/e.sum(1, keepdims=True)
        mean = np.einsum("ij,ijk->ik", p, X)
        pull = (X[np.arange(210), took] - mean).sum(0)
        H = np.einsum("ij,ijk,ijl->kl", p, X, X) - mean.T @ mean
        b = b + np.linalg.solve(H, pull)
    return b, np.log(p[np.arange(210), took]).sum()

b, height = fit(cost, hours)
print(f"cost and hours: log-likelihood {height:.1f}")
print(f"  an hour on the way is worth {b[1]/b[0]:.0f} dollars")
c, height = fit(cost, hours, wait)
print(f"with waiting:   log-likelihood {height:.1f}")
print(f"  an hour at the terminal is worth {c[2]/c[0]:.0f} dollars")

for k, name in enumerate(["plane", "train", "bus"]):
    minutes = np.round(60*wait[:, k]).astype(int)
    print(f"waiting for the {name}, those who took it:")
    print("  ", *np.unique(minutes[took == k]))
    print("   all the others:", *np.unique(minutes[took != k]))
```

One coefficient adds 71 points to the log-likelihood, and nobody pays 418 dollars to be spared an hour in a waiting room. When a fit is too good, ask where its numbers come from.

For those who took the plane the file holds many numbers: 30 minutes, 45, an hour. For everybody else it writes 69 or 64. It looks as if only those who had travelled that way were asked. The file's description says that its data on service were derived from road and transport networks, and it mentions no question about waiting. So who wrote the minutes is a guess. That they know the choice is not. The rule "the one with unusual minutes, or else the car" names all 210 choices correctly without any model.

Now give everybody the minutes that the file writes for the others, the choosers too. The log-likelihood falls back to −263.3, and nearly all of the 71 points are gone. It was the difference in handwriting that raised the fit.

Whether waiting matters to travellers, this file cannot say. Without that difference each way to travel has only two values, as a rule one for people alone and one for parties.

The hours are not above suspicion either. Take the bus time less the train time. Among the 117 trips by plane or car it has five values and no others, as a timetable would. Among the 93 by bus or train it has 84. So even the 12 dollars for an hour deserve a question mark.

**What you know about the options nobody took comes from somebody else.** Before you fit a choice, ask who wrote each number down, and when.

```python check
assert round(b[1]/b[0]) == 12 and round(c[2]/c[0]) == 418
assert round(fit(cost, hours)[1], 1) == -264.1 and round(height, 1) == -192.9
minutes = np.round(60*wait).astype(int)
usual = [(64, 69), (34, 44), (35, 53)]
odd = np.column_stack([~np.isin(minutes[:, k], usual[k]) for k in range(3)])
assert (odd.sum(1) <= 1).all()
guess = np.where(odd.any(1), odd.argmax(1), 3)
assert (guess == took).all()
alone = (party == 1)[:, None]
given = np.where(alone, [69, 34, 35, 0], [64, 44, 53, 0])/60
assert round(fit(cost, hours, given)[1], 1) == -263.3
neither = (took == 0) | (took == 3)
gap = np.round(60*(hours[:, 2] - hours[:, 1])).astype(int)
assert neither.sum() == 117
assert len(set(gap[neither])) == 5 and (~neither).sum() == 93
assert len(set(gap[~neither])) == 84
```

=== quiz | logit-choice-sign | Older customers
skills: logit.random-utility
minutes: 4
level: advanced

Customers choose a basic, a family or a premium plan. In a multinomial logit the basic plan is the zero. The coefficient of age is −0.02 for family and −0.05 for premium. What is certain about older customers?

- [ ] They take the family plan less often. :: That depends on the shares. If most people have premium, family gains from those who leave it.
- [x] They take the basic plan more often and the premium plan less often. :: Zero is the largest of the three coefficients and −0.05 the smallest, whatever the average is.
- [ ] They take both dearer plans less often, by 2 and 5 points a year. :: Coefficients are not points, and the middle one has no certain sign.
- [ ] Nothing, before the constants are known. :: The size of each move depends on them, but two of the signs do not.
hint: A share rises if its coefficient lies above the average of all three.
explain: The average lies somewhere between −0.05 and 0. The highest coefficient is always above it, the lowest always below. The one in the middle can be on either side.

=== numeric | logit-choice-proportion | After the last train
skills: logit.irrelevant-alternatives
minutes: 3
level: advanced

On a route the car has 50 % of the travellers, the train 30 % and the coach 20 %. The railway closes. What share does McFadden's formula give the car, in per cent?

answer: 71.4
tol: 0.5
unit: %
hint: Everybody who is left gains by the same factor.
explain: The factor is 1/(1 − 0.30), so the car gets 50/0.70 = 71.4 %. The coach gets 28.6 %. If coach and train are relatives, the coach will in truth get more.

```python check
answer = 100*0.50/0.70
```

=== multi | logit-choice-invisible | What nobody can see
skills: logit.random-utility
minutes: 4
level: advanced

Which of these changes leave every chance exactly as it was? Choose every one that does.

- [x] Adding 5 to each of a traveller's four numbers :: The winner is the same, and in the formula the factor cancels.
- [ ] Doubling the explained part of all four, with the same luck :: The leader pulls away from the others, and its chance grows.
- [x] Doubling the explained part of all four and the luck as well :: Every comparison comes out as before, only in another unit.
- [ ] Adding 5 to the number of the car alone :: A difference has changed, and the car gains.
hint: Which changes can alter who comes first?
explain: Only the order of the four sums counts. So the level cannot be learned, and the unit is fixed by what is assumed about the luck.

=== truefalse | logit-choice-sampled | Asked at the station
skills: logit.random-utility
minutes: 3
level: advanced

A survey asks far more train riders than their share of all travellers. A logit with a constant for every way to travel is fitted to it. Its coefficient of cost needs no correction.

answer: true
hint: Which number changes when more riders of one kind are asked?
explain: Asking more of those who chose one option moves the constant of that option and nothing else. The coefficient of cost stands. The shares it predicts do not, until the constants are put right.

=== case | logit-choice-coach | A second coach line
skills: logit.irrelevant-alternatives
minutes: 8
level: advanced

A region counts ten million trips a year between two cities. A company offers a second coach line, the same as the first in fare, speed and comfort. It asks for a grant of 2 million a year, because the line takes cars off the road. The consultant's logit was fitted last year, when there was one coach line.

| | Today | With the second line |
|---|---|---|
| Car | 60.0 % | 52.2 % |
| Train | 25.0 % | 21.7 % |
| First coach line | 15.0 % | 13.0 % |
| Second coach line | | 13.0 % |

step: Where do the 7.8 points from the car come from?
- [ ] From the survey, which showed that many drivers would like to take a coach. :: No question about a second line was asked, and no answer could be used.
- [x] From the formula: everybody loses the same 13 %. :: The car is the largest, so it loses the most points. No driver was consulted.
- [ ] From the coach's low fare, compared with the cost of driving. :: The fare entered today's shares. The step to tomorrow uses the shares alone.
explain: 0.60 × 0.13 is 7.8 points, and the same factor gives the losses of train and first coach. It is the ratio that never hears the news.

step: What do you ask the consultant for?
- [x] The same forecast with both coaches in one nest, for several values of λ. :: With λ at 0.3 the car loses 2.0 points, and 6.1 of the new line's 8.9 come from the first coach.
- [ ] A test of whether the coefficients change when the train is left out. :: Tests of that kind are unsatisfactory in practice, and this one says nothing about two coaches.
- [ ] A survey five times as large, so that today's shares are known more exactly. :: The formula would give the same answer with more decimals.
explain: Two identical coaches are relatives if anything is. The forecast depends on how close they are, so show how it moves with λ.

step: Can last year's survey tell λ?
- [ ] Yes, if the nested model fits better than the plain one. :: With one coach in the nest both models give the same chances, so they fit equally well.
- [ ] Yes, from the coefficients of fare and time. :: They say how good a coach is, and not how alike two coaches are.
- [x] No, not from a year with one coach line. :: Only a choice between relatives shows how close they are. Look for a place that had two lines.
explain: Report the range: between 0 and 8 points, near 2 if λ is 0.3. At 2 points each car trip saved costs the region 10. The application's 7.8 points would make it 2.56.

```python check
import numpy as np
today = np.array([0.60, 0.25, 0.15])
plain = np.append(today, 0.15)/1.15
assert np.allclose(np.round(100*plain, 1), [52.2, 21.7, 13.0, 13.0])
assert round(100*(0.60 - plain[0]), 1) == 7.8
coaches = 0.15*2**0.3
total = 0.85 + coaches
car, first = 0.60/total, coaches/2/total
assert round(100*(0.60 - car), 1) == 2.0
assert (round(100*first, 1), round(100*(0.15 - first), 1)) == (8.9, 6.1)
trips = 10e6
assert round(2e6/(trips*(0.60 - car))) == 10
assert round(2e6/(trips*(0.60 - plain[0])), 2) == 2.56
```
