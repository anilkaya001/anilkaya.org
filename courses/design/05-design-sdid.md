---
course: design
module: design-sdid
title: 5 · Two ways to be right
summary: Compare like places or compare like years. One of the two is enough, and the years can also be the coin.
---

=== read | design-sdid-product | Two laws that were never passed
skills: design.synthetic-did
minutes: 12
level: advanced

In 1990 the United States passed a law to raise births. In 2005 Israel did the same. Neither law exists. They are invented here, to see what two good methods would have said about them.

Take births per woman in 42 countries, for the fifteen years before each law and the first five with it. One country has the law and the other 41 do not. This is the effect that the methods report, on average over the five years:

| Invented law | Difference in differences | The ghost |
|---|---|---|
| United States, 1990 | +0.44 | +0.07 |
| Israel, 2005 | +0.06 | +0.65 |

A law that does not exist has no effect. So every number here is a mistake. Each method is nearly right once, and each finds about half a child a woman once, where there is nothing. With a real law you would see one row, and nobody would tell you which column to believe.

Both laws were picked because they go badly. Two stages from here you try 294 of them. Difference in differences errs by 0.44 or more in 7 of 100, and only Israel fools the ghost by as much as 0.65.

The two methods fail for different reasons. American births had fallen early and came back, from 1.74 in 1976 to 2.08 in 1990, while in the other countries they went on falling. The paths were not parallel. Over these twenty years Israel had 2.9 births a woman, more than any of the 41 others. No mixture reaches it. Its ghost is Argentina alone, the nearest, and there births were falling.

## Ice cream and hot summers

Here is a smaller world, in which both failures can be seen at once. Towns sell ice cream, and each has a level of its own. Hot summers raise sales everywhere, and most in the towns by the sea. One town by the sea passes a law, and the five summers after it are hot.

Compare it with the average town, and with its own average past. The law seems to sell ice cream. But two things were unusual at the same time. The *town* loves heat more than the others, and the *summers* were hotter than those before.

Take away either one and the comparison is right. Compare the town with towns that love heat as much, and the hot summers lift both alike. Or compare hot summers with hot summers of the past. Then it does not matter how much anybody loves heat.

::: statement The miss is a product
Unit 1 is treated after period $T_0$, and $J$ donors never are. Suppose that without treatment $y_{it} = \alpha_i + \lambda_t + f_t'\mu_i + \varepsilon_{it}$: a level, a path that all share, common shocks $f_t$ times traits $\mu_i$, and noise. Choose weights $w_j$ over the donors and $v_t$ over the periods up to $T_0$, each set adding up to one. A bar is the average over the later periods. The weighted double difference

$$
\hat\tau = \Bigl(\bar y_1 - \sum_t v_t\,y_{1t}\Bigr) - \sum_j w_j\Bigl(\bar y_j - \sum_t v_t\,y_{jt}\Bigr)
$$

misses the average effect $\tau$ by

$$ {#eq:product}
\begin{aligned}
\hat\tau - \tau = {} & \Bigl(\mu_1 - \sum_j w_j\,\mu_j\Bigr)'\Bigl(\bar f - \sum_t v_t\,f_t\Bigr)\\
& + \text{the same double difference of } \varepsilon .
\end{aligned}
$$
:::

The first bracket says how far the places differ, the second how far the years do. **One side at zero is enough.** This is algebra. It holds in every sample and for every set of weights. With several shocks the miss is a sum of such products, one for each shock. A miss that is a product of two misses returns in the course on causal machine learning, under a famous name: [double robustness](/lab/causal-machine-learning/#causalml-robust-twice).

Equal weights on both sides give plain difference in differences. It is right if the treated place has average traits, *or* if the years before saw, on average, the same shocks as the years after. The ghost of the last module takes one difference only, over places. So its miss contains the level $\alpha_1 - \sum_j w_j\,\alpha_j$ as well, and no second side can help. That is what happened to Israel.

Arkhangelsky, Athey, Hirshberg, Imbens and Wager fit both sides and then take the double difference. They call it **synthetic difference in differences** [@arkhangelsky2021]. Before the law, the mixture of places has to run *beside* the treated place, at any distance. The mixture of years has to predict every donor's later outcomes from its earlier ones, up to a constant. For the two invented laws it reports +0.13 and −0.03.

::: proof Put in the four parts
The double difference is linear in $y$, so take the parts one at a time. In place $i$ the level leaves $\alpha_i - \alpha_i\sum_t v_t = 0$. The path $\lambda_t$ leaves the same number in every place, and $1 - \sum_j w_j = 0$. The third part leaves $\mu_i'(\bar f - \sum_t v_t\,f_t)$ in place $i$. The second factor is common to all places, so the difference over places gives the product. The effect stands in unit 1 and after $T_0$ only, and leaves its average.
:::

::: pitfall Years have a crowd too
Weights that are positive and add up to one stay inside the crowd. That holds for places, as Israel shows, and it holds for years. If the years after the law bring a shock larger than any before, no mixture of past years contains it. Then only the places can help. A place like no other, in years like no others, has no control group at all.
:::

::: practice What to show
- Both sets of weights. A reader must see which places, and *which years*, carry the comparison.
- The treated place and its mixture before the law. They need not touch, but they have to run side by side.
- All four corners: equal or fitted places, with equal or fitted years. If one corner is far from the others, say which side moved it.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls
d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
b = b[b.loc[:, "1960":"1970"].max(axis=1) < 4]
b = b.drop(["Romania", "OECD members"])
assert len(b) == 42
def mixture(y, X, penalty=0, level=True):
    if level:
        y, X = y - y.mean(), X - X.mean(0)
    k = X.shape[1]
    A = np.vstack([X - y[:, None], penalty*np.eye(k), np.ones(k)])
    w = nnls(A, np.append(np.zeros(len(A) - 1), 1))[0]
    return w/w.sum()
def report(name, year):
    Y = b.loc[:, str(year - 15):str(year + 4)]
    own, P = Y.loc[name].to_numpy(), Y.drop(name).to_numpy()
    p, L = P[:, :15], P[:, 15:].mean(1)
    q, l = own[:15], own[15:].mean()
    did = (l - q.mean()) - (L - p.mean(1)).mean()
    w = mixture(q, p.T, 0, False)
    pen = (5*15**2)**0.25*np.diff(p).std()
    u, v = mixture(q, p.T, pen), mixture(L, p, 1e-3)
    both = (l - v @ q) - u @ (L - p @ v)
    who = Y.drop(name).index[np.argmax(w)]
    return [round(x, 2) for x in (did, l - w @ L, both)], who, w.max()
us, il = report("United States", 1990), report("Israel", 2005)
assert us[0] == [0.44, 0.07, 0.13] and il[0] == [0.06, 0.65, -0.03]
assert il[1] == "Argentina" and il[2] > 0.999
a = b.loc["United States"]
assert (round(a["1976"], 2), round(a["1990"], 2)) == (1.74, 2.08)
rest = b.drop("United States")
assert rest["1990"].mean() < rest["1976"].mean() - 0.25
span = b.loc[:, "1990":"2009"].mean(axis=1)
assert span.idxmax() == "Israel" and round(span["Israel"], 1) == 2.9
assert b.loc["Argentina", "2009"] < b.loc["Argentina", "1990"] - 0.5
# how bad are these two among the 294 of the race?
B, wild, fooled = b.to_numpy(), [], set()
for t in range(1975, 2006, 5):
    Y = B[:, t - 1975:t - 1955]
    p, L = Y[:, :15], Y[:, 15:].mean(1)
    rise = L - p.mean(1)
    wild += list(abs(rise - (rise.sum() - rise)/41).round(2) >= 0.44)
    for i in range(42):
        P, l = np.delete(p, i, 0), np.delete(L, i)
        off = L[i] - mixture(p[i], P.T, 0, False) @ l
        if abs(off).round(2) >= 0.65:
            fooled.add(b.index[i])
assert len(wild) == 294 and round(100*np.mean(wild)) == 7
assert fooled == {"Israel"}
# the identity, with two shocks and any weights that add up to one
rng = np.random.default_rng(0)
lam, mu = rng.normal(size=(12, 2)), rng.normal(size=(7, 2))
eps, al, de = rng.normal(size=(7, 12)), rng.normal(size=7), rng.normal(size=12)
Y = al[:, None] + de + mu @ lam.T + eps
Y[0, 8:] += (1, 2, 3, 4)
w, v = rng.normal(size=6), rng.normal(size=8)
w, v = w/w.sum(), v/v.sum()
dd = lambda M: (M[0, 8:].mean() - v @ M[0, :8]
                - w @ (M[1:, 8:].mean(1) - M[1:, :8] @ v))
side = (mu[0] - w @ mu[1:]) @ (lam[8:].mean(0) - v @ lam[:8])
assert np.isclose(dd(Y) - 2.5, side + dd(eps))
```

=== interactive | design-sdid-dial | Close one side
skills: design.synthetic-did
minutes: 6
level: applied
param: towns | Fitted towns, per cent | 0 to 100 by 10 | 0
param: summers | Fitted summers, per cent | 0 to 100 by 10 | 0
param: love | Cones a head for each degree, treated town | 0 to 2.5 by 0.1 | 1.4

The law does nothing here. What the method reports is the area of the rectangle, and a little noise. One side is how far the town differs from its mixture of towns. The other is how far the five summers after the law differ from the mixture of summers before.

At the start both mixtures give everybody the same weight: plain difference in differences. Move *one* of the first two sliders to 100. Then put it back and move the other.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.optimize import nnls

a, c, love = {{towns}}/100, {{summers}}/100, {{love}}
rng = np.random.default_rng(7)
# heat of 25 summers in degrees above normal; the law starts in the 21st
heat = np.array([1, 1, 2, 4, 6, 7, 6, 4, 2, 1, 1, 2, 3, 3, 2, 1, 1,
                 2, 3, 4, 6, 7, 6, 5, 6])
loves = np.append(love, rng.uniform(0, 1.5, 30))
cones = (rng.normal(40, 4, 31)[:, None] + rng.normal(0, 1, 25)
         + loves[:, None]*heat + rng.normal(0, 0.2, (31, 25)))
past, later = cones[:, :20], cones[:, 20:].mean(1)

def mixture(y, X, penalty):
    # weights >= 0 that add up to one, and a free level
    A = X - X.mean(0) - (y - y.mean())[:, None]
    k = X.shape[1]
    A = np.vstack([A, penalty*np.eye(k), np.ones(k)])
    w = nnls(A, np.append(np.zeros(len(A) - 1), 1))[0]
    return w/w.sum()

# from equal weights (0 per cent) to fitted ones (100 per cent)
w = (1 - a)/30 + a*mixture(past[0], past[1:].T, 1)
v = (1 - c)/20 + c*mixture(later[1:], past[1:], 0.01)

towns = loves[0] - w @ loves[1:]
summers = heat[20:].mean() - v @ heat[:20]
report = later[0] - v @ past[0] - w @ (later[1:] - past[1:] @ v)
print(f"the towns differ by {towns:+.2f} cones for each degree")
print(f"the summers differ by {summers:+.2f} degrees")
print(f"product {towns*summers:+.2f} cones, reported {report:+.2f},"
      " true effect 0")

x, z = abs(towns), abs(summers)
r = np.linspace(0.05, 2, 200)
plt.figure(figsize=(6, 3.7))
for area in (0.5, 1, 2, 4):
    plt.plot(r, area/r, color="C3", lw=1)
    plt.text(area/3.6 + 0.03, 3.65, f"{area:g}", color="C3")
plt.fill([0, x, x, 0], [0, 0, z, z], color="C2", alpha=0.35)
plt.plot(x, z, "o", color="C1", ms=8)
plt.xlim(0, 2)
plt.ylim(0, 4)
plt.xlabel("how far the towns differ, cones for each degree")
plt.ylabel("how far the summers differ, degrees")
```

On each thin curve the miss is the same. The curves run along both axes, so there are two roads to zero, and either will do.

Now set the last slider to 2.5. No other town loves heat that much: theirs lie between 0 and 1.5. The fitted towns can close less than half of their side, and the summers must do the rest.

```python check
def world(a, c, love):
    w = (1 - a)/30 + a*mixture(P(love)[0], P(love)[1:].T, 1)
    v = (1 - c)/20 + c*mixture(L(love)[1:], P(love)[1:], 0.01)
    side = love - w @ loves[1:], heat[20:].mean() - v @ heat[:20]
    p, l = P(love), L(love)
    return side, l[0] - v @ p[0] - w @ (l[1:] - p[1:] @ v), v
def table(love):
    M = cones.copy()
    M[0] += (love - loves[0])*heat
    return M
P = lambda love: table(love)[:, :20]
L = lambda love: table(love)[:, 20:].mean(1)
assert abs(world(0, 0, 1.4)[1] - 2) < 0.25
for a, c in ((1, 0), (0, 1), (1, 1)):
    assert abs(world(a, c, 1.4)[1]) < 0.35, world(a, c, 1.4)
side0, side1 = world(0, 0, 2.5)[0][0], world(1, 0, 2.5)[0][0]
assert 0.5 < side1/side0 < 0.7, side1/side0
assert abs(world(1, 1, 2.5)[1]) < 0.4
v = world(0, 1, 1.4)[2]
assert v[4:8].sum() > 0.85 and v[19] < 0.06
```

=== code | design-sdid-race | Forty-two laws in one year
skills: design.synthetic-did
minutes: 12
level: applied

Give each of the 42 countries an invented law in the same year, one after another, with the other 41 as donors. None of these laws exists, so every dot in the picture is a mistake. The four columns are the four corners: nothing fitted, the places, the years, and both.

Before you run it: which side will bring more, the places or the years?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.optimize import nnls

# Births per woman, countries with fewer than four in the sixties
d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
b = b[b.loc[:, "1960":"1970"].max(axis=1) < 4]
b = b.drop(["Romania", "OECD members"])

year = 1990
y = b.loc[:, str(year - 15):str(year + 4)].to_numpy()
past, later, n = y[:, :15], y[:, 15:].mean(1), len(y)

def mixture(y, X, penalty):
    # weights >= 0 that add up to one, and a free level; the penalty
    # keeps the noise of a single place out of the mixture
    A = X - X.mean(0) - (y - y.mean())[:, None]
    k = X.shape[1]
    A = np.vstack([A, penalty*np.eye(k), np.ones(k)])
    w = nnls(A, np.append(np.zeros(len(A) - 1), 1))[0]
    return w/w.sum()

same = np.full(n - 1, 1/(n - 1)), np.full(15, 1/15)
miss = np.empty((n, 4))
for i in range(n):
    P, L = np.delete(past, i, 0), np.delete(later, i)
    # the penalty proposed by the authors of the method
    penalty = (5*15**2)**0.25*np.diff(P).std()
    w, v = mixture(past[i], P.T, penalty), mixture(L, P, 1e-3)
    corners = (same, (w, same[1]), (same[0], v), (w, v))
    miss[i] = [later[i] - q @ past[i] - p @ (L - P @ q)
               for p, q in corners]

names = ["nothing", "places", "years", "both"]
for name, m in zip(names, miss.T):
    print(f"{name:8} usual miss {np.sqrt((m**2).mean()):.2f}")

us = b.index.get_loc("United States")
jitter = np.random.default_rng(1).uniform(-0.15, 0.15, n)
plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=1)
for k in range(4):
    plt.plot(k + jitter, miss[:, k], "o", color="C0", ms=4, alpha=0.7)
plt.plot(range(4), miss[us], "o", color="C2", ms=9)
plt.xticks(range(4), names)
plt.xlabel("what is fitted")
plt.ylabel("reported births per woman")
```

The large dot is the United States. Change `year` to 1975, 1980 and so on, up to 2005. Over all seven years, 294 invented laws, the usual miss is this:

| | All past years alike | Fitted years | Last year alone |
|---|---|---|---|
| All places alike | 0.26 | 0.12 | 0.11 |
| Fitted places | 0.12 | 0.10 | 0.10 |

One side cuts the miss by more than half, whichever it is. If the rest were still a product, the second side would halve it again. It does not. Fit the places or fit the years, and the same countries are missed by nearly the same amounts: the two columns correlate at 0.88. What is left is one country's own luck, or a shock that had not been seen before the law. No weight can learn that from the past.

And look at the last column. **Compare with the one year before the law, fit nothing at all, and you are almost as good as the whole machine.**

Births move slowly from year to year, so last year is the best past there is. The fitted weights find this out by themselves. For the American law they put 91 % on 1989. In the ice-cream world the last summer would have been a poor choice, and there they went back to the hot ones.

::: pitfall The year before may be the wrong one
Give Japan a law in 1967, with seven years before it. The method reports +0.79 births a woman. It takes 1966 alone for the past, and [in Japan that was the year of the Fire Horse](/lab/difference-in-differences/#did-parallel-trends-01). The donors choose the years, and the donors know nothing of the treated country's own bad year. Look at its path before you trust the weights.
:::

## The standard error was in the picture

One treated place leaves nothing to cluster and nothing to resample. But you have just seen what the method reports when nothing happens: about 0.10 births. For a single treated place this spread is the standard error that the authors propose [@arkhangelsky2021].

Try it on Romania. For the five years from 1967 the method reports 1.37 births a woman. The 42 others, given the same decree on paper, have a spread of 0.20. The effect is seven times as large. One assumption carries this, and no donor can check it: Romania is as noisy as the others.

::: example California's cigarettes
In 1989 California raised its tax on cigarettes, and the paper that made the ghost famous measured what followed [@abadie2010]. The authors of the new method went back to it. These are packs a head and year, on average over twelve years [@arkhangelsky2021]:

| | Effect | Standard error |
|---|---|---|
| Difference in differences | −27.3 | 17.7 |
| The ghost | −19.6 | 9.9 |
| Both sides fitted | −15.6 | 8.4 |

Read all six numbers. The weights took almost half of the effect away. And every error is at least half as large as its effect.
:::

```python check
size = lambda e, axis=None: np.sqrt((e**2).mean(axis))
B = b.to_numpy()
def corners(i, year, T0, T1):
    y = B[:, year - 1960 - T0:year - 1960 + T1]
    past, later = y[:, :T0], y[:, T0:].mean(1)
    P, L = np.delete(past, i, 0), np.delete(later, i)
    J = len(L)
    e, f, last = np.full(J, 1/J), np.full(T0, 1/T0), np.eye(T0)[-1]
    pen = (T1*T0**2)**0.25*np.diff(P).std()
    w, v = mixture(past[i], P.T, pen), mixture(L, P, 1e-3)
    dd = lambda p, q: later[i] - q @ past[i] - p @ (L - P @ q)
    return [dd(e, f), dd(e, v), dd(e, last),
            dd(w, f), dd(w, v), dd(w, last)], v
E = np.array([corners(i, t, 15, 5)[0] for t in range(1975, 2006, 5)
              for i in range(n)])
assert E.shape == (294, 6)
got = [round(x, 2) for x in size(E, 0)]
assert got == [0.26, 0.12, 0.11, 0.12, 0.10, 0.10], got
nothing, years, places = size(E, 0)[[0, 1, 3]]
assert places*years/nothing < 0.055 < 0.095 < size(E, 0)[4]
assert round(np.corrcoef(E[:, 1], E[:, 3])[0, 1], 2) == 0.88
assert round(100*corners(us, 1990, 15, 5)[1][14]) == 91
jp = b.index.get_loc("Japan")
e, v = corners(jp, 1967, 7, 5)
assert round(e[4], 2) == 0.79 and round(100*v[6]) == 100, (e, v)
R = np.array([corners(i, 1967, 7, 5)[0][4] for i in range(n)])
ro = d.set_index("Country Name").loc["Romania", "1960":"1971"]
B = np.vstack([B[:, :12], ro.to_numpy(float)])
eff = corners(n, 1967, 7, 5)[0][4]
assert round(eff, 2) == 1.37 and round(size(R), 2) == 0.20
assert 6.5 < eff/size(R) < 7.5
```

=== read | design-sdid-correct | When no mixture reaches
skills: design.synthetic-did, design.synthetic-control
minutes: 11
level: advanced

Israel again. Its ghost is Argentina alone, and in the years before the law the two are 0.37 children apart in a usual year. The method was made for cases with an excellent fit. What can be done without one?

Ask the donors what a miss is worth. Some of them had more births than others before 2005. How much more did they have afterwards? Learn that relation among the donors. Apply it to the part of Israel's past that the ghost has left over, and add the result to the ghost.

Ben-Michael, Feller and Rothstein call this the **augmented** synthetic control [@benmichael2021].

::: statement The corrected ghost
Let $x_i$ hold the outcomes of unit $i$ before the law, less the average of the donors, and let $\bar y_i$ be its average afterwards. Regress $\bar y_j$ on $x_j$ among the donors by ridge: least squares with a penalty $\kappa > 0$ on the squared coefficients $\hat\eta$. The corrected ghost is

$$ {#eq:corrected}
\sum_j w_j\,\bar y_j + \hat\eta'\Bigl(x_1 - \sum_j w_j\,x_j\Bigr).
$$

It is a mixture again. With the $x_j'$ as the rows of $X$, donor $j$ has the weight

$$
w_j + \Bigl(x_1 - \sum_k w_k\,x_k\Bigr)'(X'X + \kappa I)^{-1}x_j .
$$

These weights add up to one, and some may be negative. As $\kappa$ grows, they go back to the ghost's.
:::

::: proof Read the coefficients as weights
Ridge gives $\hat\eta = (X'X + \kappa I)^{-1}\sum_j x_j\,\bar y_j$. So the correction is a sum over donors of $\bar y_j$ times a number, and that number is the second part of the weight. The $x_j$ add up to zero, because the donors' average was taken out. Hence the added parts add up to zero, too.
:::

For the invented Israeli law of 2005 the truth is zero. This is what the penalty does:

| Penalty $\kappa$ | Reported effect | Usual miss before | Sum of the negative weights |
|---|---|---|---|
| infinite: the ghost | +0.65 | 0.37 | 0 |
| 10 | +0.39 | 0.18 | −0.54 |
| 1 | +0.19 | 0.06 | −1.07 |
| 0.1 | +0.10 | 0.03 | −1.33 |

Each step comes closer to the truth. And each step leans more on countries that count *against* Israel. What does minus a tenth of Poland mean? The correction draws a straight line from the crowd to the place outside it. That works if the world is straight out there, and nobody stands there who could tell you. So print the negative weights beside the effect. They say how far you have left the crowd.

You have seen this move twice before. A regression repaired what [the toss had left unequal](/lab/experiments-discontinuities-synthetic-control/#design-experiment-balance). The corrected interval took off what [two straight lines had missed](/lab/experiments-discontinuities-synthetic-control/#design-jump-window). First compare like with like. Then let a model correct what is left, and only that.

Do the methods differ much in the end? Over the 294 invented laws the ghost misses by 0.14 births. Corrected, it misses by 0.10 or 0.11 for every $\kappa$ from 0.01 to 1. The method with both sides fitted misses by 0.10. Estimate the shocks themselves from the other countries, and you miss by 0.13 at best. **A tenth of a child is left, whichever of these you take. None of them could read it off the past.**

::: example The tax cuts of Kansas
In 2012 Kansas cut its income tax to give the economy a push. Its ghost had missed output per head by two to four per cent in 2004 and 2005. Then it reported a loss of three per cent. A finding no larger than an old mistake is not yet a finding. With the correction the old misses shrink, and the sign stays negative [@benmichael2021].
:::

## Which one is natural?

| You have | Begin with |
|---|---|
| Many treated places, a short past, paths side by side | Difference in differences, with clustered errors |
| One treated place inside the crowd, a long past | The ghost |
| One that runs beside the crowd at another level | Fitted places with a free level, or both sides fitted |
| One that lies outside the crowd | The corrected ghost, with its negative weights in print |
| Laws that start in different years | One of these for each group of starters, then an average [@clarke2024], with an eye on how well the average itself is fitted [@benmichael2022] |
| A wide and long table with many holes | [Factors, or matrix completion](/lab/panel-fixed-random-effects/#panel-factors-cell) [@athey2021] |
| A place like no other, in years like no others | A description, and the word "description" above it |

A free level is cheap and often saves the day. Doudchenko and Imbens proposed it for the ghost [@doudchenko2016]. Ferman and Pinto show why. Suppose the place got its law for reasons you cannot see, and the fit is not perfect. Then the ghost is biased in general, however long the past, and taking out the levels can help [@ferman2021].

::: practice Before you look
- Write down the donors, the years you fit on, and the line of the table you are in.
- Print the other methods next to yours. They will differ, and the reader should learn it from you.
- Say how much the method misses when nothing happened: laws on paper, in other places and in earlier years.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls
d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
b = b[b.loc[:, "1960":"1970"].max(axis=1) < 4]
b = b.drop(["Romania", "OECD members"])
B = b.to_numpy()
def corrected(i, year, kappas):
    y = B[:, year - 1975:year - 1955]
    past, later = y[:, :15], y[:, 15:].mean(1)
    P, L, own = np.delete(past, i, 0), np.delete(later, i), past[i]
    A = np.vstack([P.T - own[:, None], np.ones(len(P))])
    w = nnls(A, np.append(np.zeros(15), 1))[0]
    w /= w.sum()
    X, left, out = P - P.mean(0), own - w @ P, []
    for k in kappas:
        c = w + X @ np.linalg.solve(X.T @ X + k*np.eye(15), left)
        assert np.isclose(c.sum(), 1)
        out.append((later[i] - c @ L, np.sqrt(((own - c @ P)**2).mean()),
                    c[c < 0].sum()))
    return np.array(out)
r = corrected(b.index.get_loc("Israel"), 2005, (1e9, 10, 1, 0.1))
told = [(0.65, 0.37, 0), (0.39, 0.18, -0.54), (0.19, 0.06, -1.07),
        (0.10, 0.03, -1.33)]
assert np.abs(r - told).max() < 0.0051, r
E = np.array([corrected(i, t, (1e9, 1, 0.3, 0.1, 0.03, 0.01))[:, 0]
              for t in range(1975, 2006, 5) for i in range(42)])
got = [round(x, 2) for x in np.sqrt((E**2).mean(0))]
assert got[0] == 0.14 and set(got[1:]) == {0.10, 0.11}, got
def shocks(i, year):
    # one to five shocks seen in the others, the traits from the past
    Y = B[:, year - 1975:year - 1955]
    O = np.delete(Y, i, 0)
    own, Q = Y[i] - O.mean(0), O - O.mean(1, keepdims=True) - O.mean(0)
    F = np.linalg.svd(Q + O.mean(), full_matrices=False)[2].T
    out = []
    for r in range(1, 6):
        G = np.column_stack([np.ones(20), F[:, :r]])
        c = np.linalg.lstsq(G[:15], own[:15], rcond=None)[0]
        out.append((own - G @ c)[15:].mean())
    return out
E = np.array([shocks(i, t) for t in range(1975, 2006, 5)
              for i in range(42)])
assert round(np.sqrt((E**2).mean(0)).min(), 2) == 0.13
```

=== read | design-sdid-conformal | The years as the coin
skills: design.conformal-policy
minutes: 12
level: advanced

The last module passed the decree in every country, and the places were the coin. What if you have three donors? Then ask the years. If a law did nothing, the years after it are years like the others.

Try it on the 294 invented laws, with fifteen years before and five after. Fit a ghost with a free level on the fifteen years. Slide a window of five years round the row of twenty, and measure the average miss in each. How many of the 20 windows miss by as much as the window of the law? At the level of 5 % this test finds an effect in **59 of 100** laws that do not exist.

Why? The weights were chosen to make the first fifteen misses small. The last five had no say. The ghost has met the past and not the future, so the future looks strange to it, law or no law.

Chernozhukov, Wüthrich and Zhu repair the test with one change: **fit the ghost on all twenty years** [@chernozhukov2021]. If the law did nothing, all twenty are alike, and all may take part. The share falls from 59 to 9 in 100.

And if the law did something? Take it away first. To ask whether the effect was $\theta$, subtract $\theta$ from the years after the law, fit on all years, and look again. The effects that survive form an interval.

::: statement Exact by symmetry
There are $T$ periods, and the law is in force in the last $T_1$. A hypothesis names its effect in each of them. Take these effects away from unit 1. Fit the weights on all $T$ periods, by a rule that does not look at their order, and let $\hat u_t$ be the misses. Let $S_k$ be the mean of $|\hat u_t|$ over the $T_1$ neighbouring periods that begin with $k$, going round from the last period to the first. With $S_*$ for the window of the law,

$$ {#eq:years}
p = \frac{\#\{k : S_k \ge S_*\}}{T} .
$$

Suppose the hypothesis is true and the periods of this new table are exchangeable. Then $\P(p \le \alpha) \le \alpha$ for every $\alpha$, however few the donors and however badly the ghost fits. No $p$ is smaller than $1/T$.
:::

::: proof The tea once more
Exchangeable means that swapping the periods does not change their joint distribution. After a swap the rule gives the same weights, so the misses are swapped in the same way, and their joint distribution does not change either. So each of the $T$ windows is as likely as any other to be the largest, or the second, and so on. The window of the law is among the largest $\alpha T$ of them with probability at most $\alpha$.

A rule that uses only the first $T_0$ periods breaks the second step. Swap an early year with a late one, and the weights change.
:::

Years are not cups of tea. A miss this year often comes with a miss next year, so whole windows are moved, and not single years. If the misses wander but always come back, the past is long and the ghost is good, the test is nearly right. With births it finds 9 effects in 100 after fifteen years, where 1 in 20 is the promise. The edge does it: the first and the last year of a row are the hardest to fit, and a law always stands at the end. After thirty years it finds 4 in 100, where 1 in 35 is the promise. Fitted on the past alone, it still finds 40.

The same symmetry puts [a band round any forecast](/lab/univariate-time-series-forecasting/#forecast-distributions-conformal). Cattaneo, Feng and Titiunik take another road. Their interval adds up two kinds of luck, one in the weights and one in the years after the law [@cattaneo2021].

::: pitfall What the years cannot say
Romania's births nearly doubled, and the largest jump in the file leaves this test cold. With seven years before the decree and one after, the smallest $p$ is 1/8. With five years after it, $p$ is 0.42: the decree now fills five years of twelve, and the ghost bends towards them. The places had said 1 in 29.

**Many places and a short past: let the places be the coin. A long past and few places: let the years.** With few of both there is no coin, and no formula can toss one. Then say aloud [how far the two may have drifted apart](/lab/difference-in-differences/#did-sensitivity-bounds), and let the reader judge.
:::

::: pitfall Laws come in strange years
The years are a coin only if the date of the law had nothing to do with the misses. A law that is passed because births have just collapsed starts in a strange year by design. The years after it would stand out without any law.
:::

::: practice An honest count over years
- Fit on all the years, under each hypothesis afresh. In a package, look for the words "impose the null".
- Print $1/T$ beside $p$. With 20 years, 5 % is the least the test can say.
- Keep the window short next to the past. A long window pulls the ghost along.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls
d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
ro = b.loc["Romania"].to_numpy()
b = b[b.loc[:, "1960":"1970"].max(axis=1) < 4]
B = b.drop(["Romania", "OECD members"]).to_numpy()
def mixture(y, X):
    A = X - X.mean(0) - (y - y.mean())[:, None]
    A = np.vstack([A, np.ones(X.shape[1])])
    w = nnls(A, np.append(np.zeros(len(y)), 1))[0]
    return w/w.sum()
edge = []
def p_value(y, X, T0, fit):
    T = len(y)
    miss = y - X @ mixture(y[:fit], X[:fit])
    miss = miss - miss[:fit].mean()
    if T == fit == 20:
        edge.append(np.abs(miss)/np.sqrt((miss**2).mean()))
    win = (np.arange(T - T0) + T0 + np.arange(T)[:, None]) % T
    S = np.abs(miss)[win].mean(1)
    return (S >= S[0] - 1e-12).mean()
def share(T0, years, fit_all):
    out = []
    for t in years:
        Y = B[:, t - 1960 - T0:t - 1955]
        for i in range(42):
            X = np.delete(Y, i, 0).T
            out.append(p_value(Y[i], X, T0, T0 + 5*fit_all) < 0.0501)
    return round(100*np.mean(out))
assert share(15, range(1975, 2006, 5), 0) == 59
assert share(15, range(1975, 2006, 5), 1) == 9
usual = np.mean(edge, 0)
assert min(usual[0], usual[-1]) > usual[1:-1].max(), usual
assert share(30, range(1990, 2008, 3), 0) == 40
assert share(30, range(1990, 2008, 3), 1) == 4
assert np.isclose(p_value(ro[:8], B[:, :8].T, 7, 8), 1/8)
assert round(p_value(ro[:12], B[:, :12].T, 7, 12), 2) == 0.42
```

=== codechallenge | design-sdid-years | Let the years testify
skills: design.conformal-policy
minutes: 13
level: advanced

This time the law has an effect, because it is put in by hand: 0.4 children a woman in Norway, from 2007 on. There are 52 years, the last five with the law. Write `p_value(effect)`. Take the effect away from the last five years and fit on all 52. Then count the windows that miss by at least as much as the window of the law. Row 0 of `windows` holds the positions of the law's five years, and every other row is another window.

```python starter
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls

d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
b = b[b.loc[:, "1960":"1970"].max(axis=1) < 4]
b = b.drop(["Romania", "OECD members"])
norway = b.loc["Norway"].to_numpy().copy()
donors = b.drop("Norway").to_numpy().T
# the invented law
norway[-5:] += 0.4

def mixture(y, X):
    # weights >= 0 that add up to one, and a free level
    A = X - X.mean(0) - (y - y.mean())[:, None]
    A = np.vstack([A, np.ones(X.shape[1])])
    w = nnls(A, np.append(np.zeros(len(y)), 1))[0]
    return w/w.sum()

windows = (47 + np.arange(5) + np.arange(52)[:, None]) % 52

def p_value(effect):
    y = norway.copy()
    y[-5:] = ...
    w = ...
    miss = y - donors @ w
    miss = miss - miss.mean()
    # one number a window: its mean absolute miss
    size = ...
    return ...

grid = np.arange(-0.2, 1.01, 0.05)
p = np.array([p_value(e) for e in grid])
```

```python tests
def right(effect):
    y = norway.copy()
    y[-5:] -= effect
    miss = y - donors @ mixture(y, donors)
    size = np.abs(miss - miss.mean())[windows].mean(1)
    return (size >= size[0]).mean()
assert np.isclose(p_value(0), right(0)), "fit on all 52 years"
assert np.isclose(right(0), 1/52), "no effect is the worst of 52"
for e in (0.2, 0.4, 0.8):
    assert np.isclose(p_value(e), right(e)), f"wrong at {e}"
keep = grid[p > 0.05]
print(f"no effect at all: p = {p_value(0):.3f}")
print(f"the true effect of 0.4: p = {p_value(0.4):.2f}")
print(f"effects from {keep.min():.2f} to {keep.max():.2f} stand")
```

```python solution
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls

d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
b = b[b.loc[:, "1960":"1970"].max(axis=1) < 4]
b = b.drop(["Romania", "OECD members"])
norway = b.loc["Norway"].to_numpy().copy()
donors = b.drop("Norway").to_numpy().T
norway[-5:] += 0.4

def mixture(y, X):
    A = X - X.mean(0) - (y - y.mean())[:, None]
    A = np.vstack([A, np.ones(X.shape[1])])
    w = nnls(A, np.append(np.zeros(len(y)), 1))[0]
    return w/w.sum()

windows = (47 + np.arange(5) + np.arange(52)[:, None]) % 52

def p_value(effect):
    y = norway.copy()
    y[-5:] = y[-5:] - effect
    w = mixture(y, donors)
    miss = y - donors @ w
    miss = miss - miss.mean()
    size = np.abs(miss)[windows].mean(axis=1)
    return (size >= size[0]).mean()

grid = np.arange(-0.2, 1.01, 0.05)
p = np.array([p_value(e) for e in grid])
```

hint: Subtract the effect from the last five years: `y[-5:] - effect`. Then fit with `mixture(y, donors)`, on all years.
hint: `np.abs(miss)[windows]` is a table with one row a window. Take the mean along each row.
hint: Row 0 is the law, so return `(size >= size[0]).mean()`.
success: One country, one law, and an interval that needs no other country to have been treated.

=== quiz | design-sdid-met | The ghost and the toll
skills: design.conformal-policy
minutes: 3
level: applied

For three years a bridge has had a toll. An analyst builds a ghost for its traffic from the 30 years before. Each of the three years with the toll misses by more than any of the 30. "Among 33 years these are the three largest misses, so p = 1/33." What is wrong?

- [ ] Three years are too few for a test. :: Three are enough. What limits p is the length of the whole row, 33 years.
- [x] Only the first 30 years had a say in the weights. :: So the three would look strange without any toll. Fit on all 33 years, with the supposed effect taken away.
- [ ] A test needs other bridges, never other years. :: Both can be the coin. With a long past and few bridges, the years are the better one.
- [ ] Nothing. Each window of three years had the same chance to be the worst. :: That would be so if the weights had treated all 33 years alike.
hint: Which years had a say when the weights were chosen?
explain: A mixture that has met only the past finds the future strange. On births, such a test found effects in 40 of 100 laws that never existed, even with thirty years to learn from.

=== numeric | design-sdid-sides | Heat and guests
skills: design.synthetic-did
minutes: 4
level: applied

Two things move the sales of ice cream: heat and holiday guests. For each degree the treated town sells 1.4 cones a head more, and its mixture of towns 1.1. For each thousand guests it sells 0.5 more, and the mixture 0.9.

The summers after the law were 6 degrees above normal, the weighted summers before 4. They brought 3 thousand guests, the weighted summers before 1. The law does nothing. Apart from noise, what does the double difference report?

answer: -0.2
tol: 0.005
unit: cones a head
hint: Each shock has its own product of two sides. Then add.
explain: Heat gives $0.3 \times 2 = 0.6$ and guests give $-0.4 \times 2 = -0.8$, together −0.2. Two products can cancel, and then the answer looks right for no good reason.

```python check
answer = (1.4 - 1.1)*(6 - 4) + (0.5 - 0.9)*(3 - 1)
```

=== truefalse | design-sdid-either | Towns that differ
skills: design.synthetic-did
minutes: 2
level: applied

A weighted double difference can be free of bias although its towns react to heat quite unlike the treated one.

answer: true
hint: How many sides of a product have to be zero?
explain: If the weighted summers before were as hot as those after, the second side is zero. Then the first may be as large as it likes.

=== case | design-sdid-breakfast | The better the fit, the smaller the effect
skills: design.synthetic-did, design.synthetic-control
minutes: 8
level: advanced

A region gives all pupils a free breakfast at school. A research office compares days of absence a pupil with 24 other regions, fifteen years before and five years after. It tries four methods:

| Method | Usual miss before | Reported effect, days a year |
|---|---|---|
| Difference in differences | 0.34 | −2.6 |
| Both sides fitted | 0.17 | −2.4 |
| The ghost | 0.10 | −0.6 |
| The corrected ghost | 0.07 | −0.4 |

Its report says: "The better a method fits the past, the smaller the effect. With the best fit almost nothing is left. Breakfasts do not bring pupils to school."

step: The pattern is real. What do you ask for before you believe the sentence?
- [ ] A fifth method that fits the past even better than these. :: It would go further down the same road, wherever that leads.
- [x] The weights: which regions carry the mixture in each row. :: A better fit means other donors. You need to know who they are.
- [ ] The average of the four numbers. :: Four answers to four different comparisons have no useful average.
- [ ] Nothing. A better fit always means less bias. :: Less of the bias that comes from the past. The donors can bring another kind.
explain: From row to row two things change: how well the past is matched, and who does the matching. The report saw only the first.

step: Two regions are the most similar of all. Together they carry 8, 15, 84 and 93 % of the four mixtures. Both began free breakfasts in the same autumn. What do the four rows measure?
- [ ] The effect, and more exactly from row to row. :: More and more exactly something else.
- [ ] The effect in the two regions, not in this one. :: They serve as the comparison. Their own effect is what is taken off.
- [ ] Chance, because four numbers scatter. :: They do not scatter. They follow the weights.
- [x] The effect, times the share of donors without breakfasts. :: The two regions gained as much, and their gain is taken off with their weight.
explain: If two donors have the same effect, a mixture that gives them the share $W$ reports $\tau\,(1 - W)$. With 93 % it compares breakfasts with breakfasts.

step: Without the two regions the four methods report −2.8, −3.0, −3.0 and −3.1 days. What may the report say?
- [x] About three days fewer a year, once the two are left out. :: The small numbers compared breakfasts with breakfasts. The four agree now, and the reason for the old pattern is in the report.
- [ ] The first method was right all along, and should be kept. :: It was nearest because it leans on everybody a little. That is luck, and no recommendation.
- [ ] Nothing, since the results depend on the choice of donors. :: They depend on two donors who had the same policy. That is a reason to leave them out.
explain: Four methods with the same donors are one witness. Before any weight is fitted, the list of donors must be clean.

```python check
import numpy as np
from scipy.optimize import nnls
def mixture(y, X, penalty, level=True):
    if level:
        y, X = y - y.mean(), X - X.mean(0)
    k = X.shape[1]
    A = np.vstack([X - y[:, None], penalty*np.eye(k), np.ones(k)])
    w = nnls(A, np.append(np.zeros(len(A) - 1), 1))[0]
    return w/w.sum()
rng = np.random.default_rng(6)
shock = np.cumsum(rng.normal(0, 0.6, (20, 2)), 0)
trait = rng.uniform(0, 1, (25, 2))
trait[:3] = (0.75, 0.35), (0.7, 0.4), (0.8, 0.3)
level = rng.normal(9, 1.5, 25)
level[:3] = 10, 10.4, 9.7
Y = level[:, None] + trait @ shock.T + rng.normal(0, 0.12, (25, 20))
Y[:3, 15:] -= 3
def four(Y):
    own, P = Y[0, :15], Y[1:, :15]
    law, L = Y[0, 15:].mean(), Y[1:, 15:].mean(1)
    k = len(L)
    e, f = np.full(k, 1/k), np.full(15, 1/15)
    pen = (5*15**2)**0.25*np.diff(P).std()
    g = mixture(own, P.T, 0, False)
    u, v = mixture(own, P.T, pen), mixture(L, P, 1e-3)
    X = P - P.mean(0)
    c = g + X @ np.linalg.solve(X.T @ X + 0.3*np.eye(15), own - g @ P)
    out = []
    for w, q in ((e, f), (u, v), (g, 0*f), (c, 0*f)):
        gap = own - w @ P
        gap = gap - gap.mean()*(q.sum() > 0.5)
        out.append((np.sqrt((gap**2).mean()),
                    law - q @ own - w @ (L - P @ q), w[:2].sum()))
    return np.array(out)
a, b = four(Y), four(np.delete(Y, (1, 2), 0))
assert np.allclose(a[:, 0].round(2), (0.34, 0.17, 0.10, 0.07)), a
assert np.allclose(a[:, 1].round(1), (-2.6, -2.4, -0.6, -0.4)), a
assert np.allclose((100*a[:, 2]).round(), (8, 15, 84, 93)), a
assert np.allclose(b[:, 1].round(1), (-2.8, -3.0, -3.0, -3.1)), b
```
