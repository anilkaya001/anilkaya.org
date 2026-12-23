---
course: design
module: design-synthetic
title: 4 · A country that never existed
summary: When one place changes its law, build the place it would have been from the places that did not.
---

=== read | design-synthetic-ghost | Births doubled in a year
skills: design.synthetic-control
minutes: 11
level: applied
figure: design/synthetic

In 1966 Romania declared abortion and family planning illegal [@popeleches2006]. That year a woman there had 1.90 children on average. In 1967 she had 3.66. No other country in the World Bank's file has moved so far in one year, before or since.

What did the decree do? Not 3.66 less 1.90, because births were falling all over that part of the world. The right comparison is with a Romania that never passed the decree, and it does not exist.

So look for a country like it. Hungary had fewer children, and the number fell slowly. Russia had more, and there it fell as fast as in Romania. Neither was Romania. But a *mixture* can be:

| 39 % Hungary, 15 % Latvia, 45 % Russia | Romania | The mixture | Gap |
|---|---|---|---|
| 1960 | 2.34 | 2.23 | 0.11 |
| 1961 | 2.17 | 2.17 | 0.00 |
| 1963 | 2.01 | 2.02 | −0.02 |
| 1965 | 1.91 | 1.95 | −0.04 |
| 1966 | 1.90 | 1.97 | −0.07 |
| **1967** | **3.66** | **1.99** | **1.67** |
| 1969 | 3.19 | 1.98 | 1.21 |
| 1971 | 2.67 | 1.98 | 0.69 |

For seven years the mixture shadows the country to within about a tenth of a child. Then the two part. The gap is the estimate: 1.67 births a woman in the first year, and 0.69 in the fifth. (Shares and gaps are rounded one by one.)

Abadie and Gardeazabal used the idea in 2003 for the economy of the Basque Country [@abadie2003]. Abadie, Diamond and Hainmueller turned it into a method in 2010 [@abadie2010]. They called the mixture a **synthetic control**. Call it the ghost.

::: statement The ghost, and why it may miss
Unit 1 is treated after period $T_0$, and $J$ donors never are. The weights $w_j \ge 0$ with $\sum_j w_j = 1$ make $\sum_{t \le T_0}(y_{1t} - \sum_j w_j\,y_{jt})^2$ as small as they can. The estimate for a later period is $\hat\tau_t = y_{1t} - \sum_j w_j\,y_{jt}$.

Suppose that without treatment $y_{jt} = \lambda_t + f_t'\mu_j + \varepsilon_{jt}$. All units share the path $\lambda_t$. Common shocks $f_t$ hit each unit according to its traits $\mu_j$, and nobody sees either. Let the rows of $F$ be $f_t'$ for $t \le T_0$, with full column rank. Let $g$ hold the misses $y_{1t} - \sum_j w_j\,y_{jt}$ of these periods, and $e_t = \varepsilon_{1t} - \sum_j w_j\,\varepsilon_{jt}$. Then in every period after $T_0$

$$ {#eq:miss}
\hat\tau_t - \tau_t = f_t'(F'F)^{-1}F'\,(g - e) + e_t .
$$
:::

Read it from the right. The ghost misses because of this year's noise $e_t$. It misses because of $e$, the old noise that the weights took for likeness. And it misses because of $g$, the misses that you can see. Old noise averages out over a long past, and so does a visible miss that is only noise. A visible miss that leans one way, or moves with the shocks, does not. **What earns trust is a good fit over many years, and not a perfect fit over a few.**

::: proof Solve for the traits
The weights add up to one, so $\lambda_t$ drops out of every comparison. Write $m = \mu_1 - \sum_j w_j\,\mu_j$ for the distance in traits. For $t \le T_0$ the miss is $g_t = f_t'm + e_t$, or $F m = g - e$ for all of them together. Multiply by $F'$ and solve: $m = (F'F)^{-1}F'(g - e)$.

After $T_0$ the treated unit has $\tau_t$ on top, so $\hat\tau_t = \tau_t + f_t'm + e_t$. Put in $m$. For a perfect fit, $g = 0$, this is the formula of the paper of 2010.
:::

Difference in differences is the special case in which $f_t$ never changes. Then traits shift the level and nothing else, and [any donor would do](/lab/difference-in-differences/#did-idea-02) after its level is taken out. The ghost is for a world where countries react differently to the same shock.

::: pitfall The misses had a direction
Look at all seven gaps before 1967: 0.11, 0.00, −0.03, −0.02, −0.02, −0.04, −0.07. They are small, but they are not noise. They fall, because Romania was falling a little faster than its ghost. So without the decree it would probably have been below 1.99 in 1967, and 1.67 is if anything too small. A drift before the event deserves a sentence, always.
:::

::: practice The first page of a synthetic control
- The picture: the country and its ghost, before and after, on one axis.
- The recipe: every donor with its weight. A reader can then ask whether Hungary makes sense.
- The misses before, year by year, in the unit of the outcome.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls
d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
few = b.loc[:, "1960":"1966"].max(axis=1) < 3
X = b[few].drop("Romania")
y, Z = b.loc["Romania"].to_numpy(), X.to_numpy().T
A = np.vstack([Z[:7] - y[:7, None], np.ones(len(X))])
w = nnls(A, np.append(np.zeros(7), 1))[0]
w /= w.sum()
assert len(X) == 28
top = {X.index[i]: round(100*w[i]) for i in np.where(w > 0.001)[0]}
assert top == {"Hungary": 39, "Latvia": 15, "Russian Federation": 45}, top
ghost = Z @ w
drift = [0.11, 0.0, -0.03, -0.02, -0.02, -0.04, -0.07]
assert np.allclose((y - ghost)[:7].round(2), drift)
told = {1960: (2.34, 2.23, 0.11),
        1961: (2.17, 2.17, 0.0), 1963: (2.01, 2.02, -0.02),
        1965: (1.91, 1.95, -0.04), 1966: (1.90, 1.97, -0.07),
        1967: (3.66, 1.99, 1.67), 1969: (3.19, 1.98, 1.21),
        1971: (2.67, 1.98, 0.69)}
for t, r in told.items():
    k = t - 1960
    got = y[k], ghost[k], y[k] - ghost[k]
    assert all(abs(a - c) < 0.0051 for a, c in zip(got, r)), (t, got)
step = b.diff(axis=1).abs()
assert step.max(axis=1).idxmax() == "Romania"
fall = (b["1960"] - b["1966"]).round(2)
assert fall["Hungary"] < 0.15 and fall["Russian Federation"] > 0.4
assert abs(fall["Romania"] - fall["Russian Federation"]) < 0.03
# the identity, in a made-up factor world
rng = np.random.default_rng(0)
T0, J, r = 12, 9, 2
lam = rng.normal(size=(15, r))
mu = rng.normal(size=(J + 1, r))
eps = rng.normal(size=(J + 1, 15))
Y = rng.normal(size=15) + mu @ lam.T + eps
v = rng.dirichlet(np.ones(J))
gap, e = Y[0] - v @ Y[1:], eps[0] - v @ eps[1:]
L = lam[:T0]
m = np.linalg.solve(L.T @ L, L.T @ (gap - e)[:T0])
assert np.allclose(gap[T0:], lam[T0:] @ m + e[T0:])
```

=== code | design-synthetic-decree | Build the Romania that was not
skills: design.synthetic-control
minutes: 11
level: applied

The donors are chosen by a rule and not by hand. They are the 28 countries and territories where births stayed below three a woman in every year from 1960 to 1966. The file goes by today's borders, so Latvia and Croatia have rows of their own. Nothing after 1966 is used for the weights.

Before you run it: the ban was lifted in 1989 [@popeleches2010]. Where should the two lines go from there?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.optimize import nnls

# Births per woman by country, 1960 to 2011 (World Bank)
d = sm.datasets.fertility.load_pandas().data
births = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
# four rows are groups of countries
groups = births.index.str.contains("members|small states|income")
births = births[~groups]
year = np.arange(1960, 2012)
before = year <= 1966

few = births.loc[:, "1960":"1966"].max(axis=1) < 3
donors = births[few].drop("Romania")
y, X = births.loc["Romania"].to_numpy(), donors.to_numpy().T

def mixture(y, X):
    # the weights, positive and adding up to one, that bring X @ w
    # as close to y as can be
    A = np.vstack([X - y[:, None], np.ones(X.shape[1])])
    w = nnls(A, np.append(np.zeros(len(y)), 1))[0]
    return w/w.sum()

w = mixture(y[before], X[before])
ghost = X @ w
print(f"{len(donors)} donors, and the ghost is made of")
for name, share in zip(donors.index, w):
    if share > 0.005:
        print(f"{share:4.0%}  {name}")
miss = np.sqrt(((y - ghost)[before]**2).mean())
print(f"usual miss, 1960 to 1966: {miss:.2f} births a woman")
for t in (1966, 1967, 1971, 1975, 1989, 1990, 1991, 1995, 2005):
    k = t - 1960
    print(f"{t}  Romania {y[k]:.2f}  ghost {ghost[k]:.2f}"
          f"  gap {y[k] - ghost[k]:+.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot(year, y, color="C0")
plt.plot(year, ghost, color="C1", ls="--")
plt.axvspan(1966.5, 1989.5, color="C3", alpha=0.15, lw=0)
plt.text(1969.2, 3.35, "Romania", color="C0")
plt.text(1977, 1.72, "its ghost", color="C1")
plt.ylabel("births per woman")
```

In 1990, the first year without the ban, the gap is −0.05. One year proves little, because many of its children were conceived under the ban. So read on. Romania falls 0.23 below its ghost in 1991 and 0.15 in 1992. From 1993 to 2010 the two are never more than a tenth of a child apart, and in 2011 they are 0.14 apart. The weights were fixed on seven years, a quarter of a century before. The country has come home to its ghost.

Now change the rule. Put 2.6 for 3, which leaves 15 donors, or 3.5, which gives 34. The recipe stays the same to the last per cent. Put 99, and all 187 others may join. Malta takes the place of Russia then, and the gap in 1967 is 1.65.

::: aside Why the weights may be divided at the end
The last row of `A` asks the weights to add up to one, but only gently. Suppose they add up to $c$ instead: $u = c\,w$. The routine then minimises $c^2 a + (c - 1)^2$, where $a$ is the squared distance of the mixture $w$ from $y$. For every $c$ the best $w$ is the one with the smallest $a$. So the shares are right, and dividing by the sum gives exactly the weights you wanted.
:::

```python check
apart = (y - ghost).round(2)
assert np.allclose(apart[30:33], (-0.05, -0.23, -0.15)), apart[30:33]
assert abs(apart[33:51]).max() <= 0.1 and apart[51] == -0.14, apart[33:]
def gap(lim):
    few = births.loc[:, "1960":"1966"].max(axis=1) < lim
    P = births[few].drop("Romania")
    Z = P.to_numpy().T
    v = mixture(y[before], Z[before])
    top = {P.index[i]: round(100*v[i]) for i in np.where(v > 0.005)[0]}
    return len(P), top, round((y - Z @ v)[7], 2)
recipe = {"Hungary": 39, "Latvia": 15, "Russian Federation": 45}
assert gap(2.6) == (15, recipe, 1.67) and gap(3.5) == (34, recipe, 1.67)
n, top, g = gap(99)
assert n == 187 and "Malta" in top and g == 1.65, (n, top, g)
```

=== interactive | design-synthetic-dial | A perfect fit for nothing
skills: design.synthetic-control
minutes: 6
level: applied
param: years | Years before the law | 4 to 40 by 2 | 6
param: donors | Donors | 2 to 100 by 2 | 60
param: noise | Noise in each country and year | 0 to 1 by 0.1 | 0.4

Here the law does nothing at all, so every gap on the right of the line is an error. Countries share two slow movements and add noise of their own.

Start as you see it: six years, sixty donors. The ghost sits on the country like a glove. Now give it more years. Two numbers are printed, and they move in opposite directions.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.optimize import nnls

T0, J, noise = int({{years}}), int({{donors}}), {{noise}}
rng = np.random.default_rng(8)

def mixture(y, X):
    A = np.vstack([X - y[:, None], np.ones(X.shape[1])])
    w = nnls(A, np.append(np.zeros(len(y)), 1))[0]
    return w/w.sum()

def world():
    # T0 years before the law and six after it, no effect
    shared = np.cumsum(rng.normal(size=(T0 + 6, 2)), axis=0)
    traits = rng.uniform(0, 1, (J + 1, 2))
    traits[0] = 0.7, 0.3
    y = traits @ shared.T
    y = y + noise*rng.normal(size=y.shape)
    return y[0], y[1:].T @ mixture(y[0, :T0], y[1:, :T0].T)

size = lambda a: np.sqrt((a**2).mean())
worlds = [world() for _ in range(80)]
fit = np.mean([size((a - b)[:T0]) for a, b in worlds])
miss = size(np.array([(a - b)[T0:].mean() for a, b in worlds]))
print("80 worlds, and the law did nothing in any of them")
print(f"  usual gap in a year before the law   {fit:.2f}")
print(f"  usual error of the estimated effect  {miss:.2f}")

country, ghost = worlds[0]
t = np.arange(-T0, 6) + 1
plt.figure(figsize=(6, 3.7))
plt.plot(t, country, color="C0")
plt.plot(t, ghost, color="C1", ls="--")
plt.axvline(0.5, color="C3", ls=":")
plt.xlabel("years since the law")
plt.yticks([])
```

With sixty donors and six years the usual gap before the law is 0.09, and the estimate is off by about 0.5. With forty years the fit looks more than three times as bad, and the estimate is more than twice as good. With many donors and few years some mixture always matches the noise. The fit is then a compliment that the method pays itself.

```python check
assert round(fit, 2) == 0.09 and 0.44 < miss < 0.54, (fit, miss)
T0, rng = 40, np.random.default_rng(8)
worlds = [world() for _ in range(80)]
fit2 = np.mean([size((a - b)[:T0]) for a, b in worlds])
miss2 = size(np.array([(a - b)[T0:].mean() for a, b in worlds]))
assert 3 < fit2/fit < 4.5 and 2 < miss/miss2 < 2.8, (fit2, miss2)
```

=== read | design-synthetic-placebo | Pass the decree everywhere
skills: design.placebo-inference
minutes: 11
level: applied

A gap of 1.67 births. Is it large? There is one Romania and one decree, and no standard error in sight.

Do what Fisher did with the cups. If the decree did nothing, Romania is an ordinary country with an ordinary ghost. So pass the decree, on paper, in each of the other 28 countries. Build a ghost for each and measure how far the two part. Then see where Romania stands.

| Country | Usual gap 1960 to 1966 | Usual gap 1967 to 1971 | After over before |
|---|---|---|---|
| Romania | 0.051 | 1.28 | 25 |
| Denmark | 0.024 | 0.42 | 17 |
| Russia | 0.015 | 0.35 | 23 |
| France | 0.004 | 0.15 | 36 |
| Slovenia | 0.002 | 0.11 | 43 |
| Croatia | 0.000 | 0.12 | ∞ |

By the size of the gap after 1966, Romania is the first of 29, three times as far out as the next. That gives $p = 1/29$, or 3.4 %.

By the last column, which most papers print, Romania is the *fourth*, and $p = 4/29 = 14$ %. The largest change of births in the file ranks behind Croatia, where nothing happened. How can that be?

Croatia's seven years can be matched exactly, and those of six more countries to within a hundredth of a child. With 28 donors for seven numbers, some mixture often hits the past by luck alone. Then the denominator is close to zero, and any gap at all looks enormous. A perfect fit is not even one answer. Many mixtures of the 27 donors without a decree fit Croatia perfectly. They put its gap of 1967 anywhere from −0.10 to 0, and that of 1971 from −0.29 to −0.03. The software shows you one of them.

The ratio was made for the opposite trouble. With a long past, some units never fit, and the ratio keeps their large gaps from counting as surprises. That spares you from choosing which of them to leave out [@abadie2010].

So the choice follows from the design, and it can be made before you look. **More years than donors that matter: use the ratio. More donors than years: use the gap itself.** Say which, and why, and print the other as well.

::: statement The placebo test
Let $T_j$ be the statistic of unit $j$, computed as if it were the treated one, with all others as donors. Suppose that the treatment did nothing to anybody and that the treated unit had been drawn from the $J + 1$ units with equal chances. Then

$$ {#eq:rank}
p = \frac{\#\{j : T_j \ge T_1\}}{J + 1}
$$

falls to $\alpha$ or below with probability at most $\alpha$. It is never smaller than $1/(J+1)$.
:::

::: proof It is the test of the first module
The rule of the draw is "one unit of $J+1$, all with equal chances". Under the null the table of outcomes is the same whoever is drawn, so $T_j$ is what the statistic would be had $j$ been drawn. The $p$ above is [the randomisation $p$-value](/lab/experiments-discontinuities-synthetic-control/#design-experiment-tea) for this rule. At least the treated unit itself has $T_j \ge T_1$, so $p \ge 1/(J+1)$.
:::

Why does Romania stay among the donors of the others? If the decree did nothing, it is a donor like any other, and the count is fair. If the decree did something, it echoes. Russia's ghost is 18 % Romanian. Leave Romania out, and Russia's gap falls from 0.35 to 0.13. **An echo can hide an effect. It cannot invent one.**

::: pitfall Nobody drew Romania from an urn
In the first module the coin was real. Here it is an assumption, and a bold one, for countries choose their laws. So read $p$ as a rank: if the decree did nothing, Romania would be the oddest of 29 countries. It is no error rate that a coin has promised you. Firpo and Possebom show how far the chances may differ from equal ones before a conclusion falls [@firpo2018]. And even under a real coin the ghost would be biased in general. A small change repairs that [@bottmer2024].
:::

## The other placebo: a decree that came too early

Pretend that the decree was signed three years sooner. Use only the years to 1963 for the weights, and look at 1964, 1965 and 1966, when nothing happened. The ghost is off by −0.06, −0.10 and −0.11. So a tenth of a child is what this method misses by itself after three years. In 1967 it "misses" by 1.56.

This test needs no urn. It asks only that the method finds nothing where there is nothing to find.

::: practice Three placebos and a number
1. In space: give the law to every donor, show all the gaps in one picture, and print the rank by a statistic you chose beforehand.
2. In time: move the law back by a few years and print the misses.
3. Leave out each donor with a real weight, one after another. Without Hungary the gap of 1967 is 1.75, without Russia 1.64.
4. Count the donors. With fewer than 19, no result can reach 5 %.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import linprog, nnls
d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
b = b[b.loc[:, "1960":"1966"].max(axis=1) < 3]
Y, names = b.to_numpy(), list(b.index)
def gap(name, T0=7, out=()):
    i = names.index(name)
    keep = [k for k in range(len(Y)) if k != i and names[k] not in out]
    y, X = Y[i], Y[keep].T
    A = np.vstack([X[:T0] - y[:T0, None], np.ones(len(keep))])
    w = nnls(A, np.append(np.zeros(T0), 1))[0]
    return y - X @ (w/w.sum()), int((w > 1e-9).sum())
size = lambda a: np.sqrt((a**2).mean())
rows = {n: (size(gap(n)[0][:7]), size(gap(n)[0][7:12])) for n in names}
told = {"Romania": (0.051, 1.28, 25), "Denmark": (0.024, 0.42, 17),
        "Russian Federation": (0.015, 0.35, 23),
        "France": (0.004, 0.15, 36), "Slovenia": (0.002, 0.11, 43)}
for n, (p, a, r) in told.items():
    x, z = rows[n]
    assert round(x, 3) == p and round(z, 2) == a, (n, x, z)
    assert abs(z/x - r) < 0.7, (n, z/x)
assert rows["Croatia"][0] < 1e-6 and round(rows["Croatia"][1], 2) == 0.12
assert sum(v[0] < 0.01 for v in rows.values()) == 7 and len(names) == 29
# every mixture without Romania that fits Croatia perfectly: its gaps
i = names.index("Croatia")
y, X = Y[i], np.delete(Y, [i, names.index("Romania")], 0).T
same = np.vstack([X[:7], np.ones(27)]), np.append(y[:7], 1)
for t, told in ((7, (-0.10, 0)), (11, (-0.29, -0.03))):
    ends = [y[t] - s*linprog(s*X[t], A_eq=same[0], b_eq=same[1]).fun
            for s in (-1, 1)]
    assert np.allclose(np.round(ends, 2), told), (t, ends)
# the echo of Romania in the ghost of Russia
alone = gap("Russian Federation", out=("Romania",))[0]
assert round(size(alone[7:12]), 2) == 0.13
i = names.index("Russian Federation")
y, X = Y[i], np.delete(Y, i, 0).T
w = nnls(np.vstack([X[:7] - y[:7, None], np.ones(28)]), [0]*7 + [1])[0]
rest = [n for n in names if n != "Russian Federation"]
assert round(100*w[rest.index("Romania")]/w.sum()) == 18
after = sorted((v[1] for v in rows.values()), reverse=True)
ratio = sorted((v[1]/max(v[0], 1e-12) for v in rows.values()), reverse=True)
mine = rows["Romania"]
assert after.index(mine[1]) == 0 and after[0]/after[1] > 3
assert sum(r >= mine[1]/mine[0] for r in ratio) == 4
early = gap("Romania", 4)[0]
assert [round(v, 2) for v in early[4:8]] == [-0.06, -0.10, -0.11, 1.56]
assert round(gap("Romania", out=("Hungary",))[0][7], 2) == 1.75
assert round(gap("Romania", out=("Russian Federation",))[0][7], 2) == 1.64
```

=== codechallenge | design-synthetic-rank | Give the decree to twenty-nine countries
skills: design.placebo-inference
minutes: 13
level: applied

`Y` holds births per woman, one row a country and one column a year from 1960, for Romania and its 28 donors. Write `gaps(i)`: the path of country `i` less its ghost, with all the others as donors and the weights fitted on the first seven years. Then compute `size`, one number a country: the root mean square gap from 1967 to 1971. Last, compute the placebo p-value of Romania.

```python starter
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls

d = sm.datasets.fertility.load_pandas().data
births = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
births = births[births.loc[:, "1960":"1966"].max(axis=1) < 3]
Y, names = births.to_numpy(), list(births.index)
romania = names.index("Romania")

def mixture(y, X):
    A = np.vstack([X - y[:, None], np.ones(X.shape[1])])
    w = nnls(A, np.append(np.zeros(len(y)), 1))[0]
    return w/w.sum()

def gaps(i):
    # one column a donor, one row a year
    donors = ...
    w = ...
    return ...

size = ...
p = ...
```

```python tests
def right(i):
    X = np.delete(Y, i, axis=0).T
    return Y[i] - X @ mixture(Y[i, :7], X[:7])
assert np.shape(gaps(romania)) == (52,), "one gap for each year"
for i in (romania, 0, 5):
    assert np.allclose(gaps(i), right(i)), "fit on 1960 to 1966 only"
real = np.array([np.sqrt((right(i)[7:12]**2).mean()) for i in range(29)])
assert np.allclose(size, real), "1967 to 1971 are columns 7 to 11"
assert np.isclose(p, 1/29), "count the countries at least as far out"
order = np.argsort(real)[::-1]
print("furthest from their ghosts, 1967 to 1971:")
for i in order[:3]:
    print(f"  {real[i]:.2f}  {names[i]}")
print(f"Romania is first of 29, p = {p:.3f}")
fit = np.array([np.sqrt((right(i)[:7]**2).mean()) for i in range(29)])
ratio = real/np.maximum(fit, 1e-12)
place = (ratio >= ratio[romania]).sum()
print(f"divided by the fit before, it is number {place}")
```

```python solution
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls

d = sm.datasets.fertility.load_pandas().data
births = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
births = births[births.loc[:, "1960":"1966"].max(axis=1) < 3]
Y, names = births.to_numpy(), list(births.index)
romania = names.index("Romania")

def mixture(y, X):
    A = np.vstack([X - y[:, None], np.ones(X.shape[1])])
    w = nnls(A, np.append(np.zeros(len(y)), 1))[0]
    return w/w.sum()

def gaps(i):
    donors = np.delete(Y, i, axis=0).T
    w = mixture(Y[i, :7], donors[:7])
    return Y[i] - donors @ w

size = np.array([np.sqrt((gaps(i)[7:12]**2).mean()) for i in range(29)])
p = (size >= size[romania]).mean()
```

hint: `np.delete(Y, i, axis=0).T` takes country i out and puts the years in rows.
hint: The weights see the first seven years only: `mixture(Y[i, :7], donors[:7])`.
hint: p is the share of all 29 countries whose `size` reaches Romania's.
success: One decree and one country gave you a test, because every other country could play the part.

=== read | design-synthetic-when | When not to build a ghost
skills: design.synthetic-control, design.placebo-inference
minutes: 9
level: applied

Follow Romania's ghost a little further. In 1973 it stands at 1.97, and in 1975 at 2.12. So it says that a Romania without the decree would have had a small baby boom in these years. Where does it know that from?

From Hungary. There births rose from 1.93 in 1973 to 2.35 in 1975, and Hungary is 39 % of the ghost. In 1973 the country had raised its child allowances and begun to help families with housing, and births rose at once, though not for long [@speder2008]. In 1981 Russia, the other large part, brought in a year of partly paid parental leave, and its birth rate rose by 8 % within twelve months [@malkova2018].

So the ghost is a Romania without a decree of its own, but with a share in the policies of others. **A ghost is as clean as its donors.** For this reason the estimate that deserves the headline is the one for 1967 to 1971, and not the average over 23 years.

Abadie wrote down in 2021 when the method can be trusted [@abadie2021]. Here are the questions, and Romania's answers.

| Ask | Romania |
|---|---|
| Is the effect large next to an ordinary miss? | 1.67 against 0.1 |
| Did the country move before the law, in expectation of it? | 1.91, then 1.90: no sign |
| Did the law touch the donors? | No sign of it |
| Did the donors pass laws of their own? | Yes, in 1973 and in 1981 |
| Is the past long? | Seven years: no |
| Does the country lie among the donors? | Yes, the misses are small |

Two doubts remain, and they belong on the first page of the paper. That is what a good answer looks like.

## The regression that hides its recipe

You could also regress. Take the donors' births in 1967 and regress them on their births in 1960, 1963 and 1966. Predict Romania. The gap is 1.68, nearly the same. But look inside.

::: statement A regression is a mixture with minus signs
Regress the donors' outcome of a later year on a constant and on $k$ earlier facts, the rows $x_j'$ of $X$. The prediction for the treated unit, whose row is $x_1'$, is $\sum_j w_j\,y_j$ with

$$
w' = x_1'(X'X)^{-1}X'.
$$

These weights add up to one and reproduce $x_1$ exactly, $\sum_j w_j\,x_j = x_1$. Some of them may be negative.
:::

::: proof One line
$w'X = x_1'(X'X)^{-1}X'X = x_1'$. The first column of $X$ is the constant, and in it this says that the weights add up to one.
:::

In Romania's regression 12 of the 28 weights are negative. The prediction contains minus 12 % of Switzerland. No harm is done here, because Romania stands in the middle of the donors. But a regression gives an answer for *any* unit, however far outside, and it reproduces the past perfectly by leaning on countries with a minus sign. The ghost cannot do that. If no mixture comes near, you see it in the misses, and then the authors of the method do not recommend it [@abadie2010].

::: pitfall The facts you match are a choice
Births in every year or in three of them, with income and schooling or without: each choice gives another recipe. Ferman, Pinto and Possebom show that this leaves much room for searching when the past is as short as it usually is [@ferman2020]. And if you match every single past year, all other facts lose their influence, however much they matter [@kaul2022]. Fix the list first. Then show two others.
:::

::: practice Before you start
- Write down the donors you exclude, and why, before you look at any outcome after the law.
- Read the newspapers of the donors with the largest weights. A law of their own will not be in your file.
- If no mixture fits, stop, or turn to the next module.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls
d = sm.datasets.fertility.load_pandas().data
b = d.set_index("Country Name").loc[:, "1960":"2011"].dropna()
b = b[b.loc[:, "1960":"1966"].max(axis=1) < 3]
y, X = b.loc["Romania"].to_numpy(), b.drop("Romania")
Z = X.to_numpy()
A = np.vstack([Z.T[:7] - y[:7, None], np.ones(28)])
w = nnls(A, np.append(np.zeros(7), 1))[0]
ghost = (w/w.sum()) @ Z
assert (round(ghost[13], 2), round(ghost[15], 2)) == (1.97, 2.12)
hu = b.loc["Hungary"].to_numpy()
assert (round(hu[13], 2), round(hu[15], 2)) == (1.93, 2.35)
# without Hungary's rise the ghost would have gone on falling
share = (w/w.sum())[X.index.get_loc("Hungary")]
assert ghost[15] - share*(hu[15] - hu[13]) < ghost[13]
assert (round(y[5], 2), round(y[6], 2)) == (1.91, 1.90)
R = np.column_stack([np.ones(28), Z[:, [0, 3, 6]]])
x1 = np.append(1, y[[0, 3, 6]])
v = x1 @ np.linalg.solve(R.T @ R, R.T)
assert np.isclose(v.sum(), 1) and np.allclose(v @ R, x1)
assert (v < 0).sum() == 12 and round(y[7] - v @ Z[:, 7], 2) == 1.68
low = int(np.argmin(v))
assert X.index[low] == "Switzerland" and round(100*v[low]) == -12
```

=== quiz | design-synthetic-hull | The richest region
skills: design.synthetic-control
minutes: 3
level: applied

The capital introduces a new business tax. It is by far the richest region, and it grows faster than the others. The best mixture of the other nineteen regions stays below it in every year before the tax: 22 % short at first, 38 % in the end. What do you do?

- [ ] Print the gap after the tax less the 38 %. :: The gap was growing before the tax. It would have gone on growing without it.
- [ ] Allow negative weights until the mixture fits. :: Something will fit then. It stands on differences between regions that never looked like the capital.
- [x] Say that no mixture resembles the capital, and stop. :: The misses before the tax show it. This honesty is what the positive weights are for.
- [ ] Add more regions to the donors. :: No region is richer than the capital, so no mixture can reach it.
hint: Can an average be larger than every number in it?
explain: Weights that are positive and add up to one can only reach what lies between the donors. A gap that stays the same can be taken out, as the next module shows. A gap that grows says that the capital is another kind of place.

=== numeric | design-synthetic-nineteen | How many donors at least?
skills: design.placebo-inference
minutes: 3
level: applied

You compare the one treated city with the placebo gaps of the donors. How many donors do you need at least so that a p-value of 5 % or less is possible at all?

answer: 19
tol: 0
hint: What is the smallest p-value with J donors?
explain: The smallest is one over the number of cities, 1/(J + 1). It reaches 1/20 with 19 donors. With ten donors even the most extraordinary effect ends at 9 %.

```python check
answer = min(J for J in range(1, 100) if 1/(J + 1) <= 0.05)
```

=== truefalse | design-synthetic-glove | It fits like a glove
skills: design.synthetic-control
minutes: 2
level: applied

A mixture of 60 donors matches the treated city perfectly in all five quarters before the law. This proves that it shows how the city would have gone on.

answer: false
hint: How many numbers were matched, and with how many weights?
explain: With 60 donors, five numbers can often be matched exactly by luck. The weights have then learned the noise of these quarters. A fair fit over forty quarters says more than a perfect one over five.

=== case | design-synthetic-toll | The city that taxed its traffic
skills: design.synthetic-control, design.placebo-inference
minutes: 8
level: applied

A city puts a toll on driving into its centre. A consultant builds its ghost from 16 other cities, with shop sales a head in the six quarters before. A year later sales are 9 % below the ghost's. The report says: "The toll costs shops 9 % of their sales."

| Donor | Weight | Distance from the city |
|---|---|---|
| Westbridge | 0.71 | 12 km |
| Lowmarket | 0.18 | 240 km |
| Three others | 0.11 | over 300 km |

Usual miss before the toll: 0.1 %. Placebo rank: first of 17, so p = 0.06.

step: What do you ask first?
- [ ] Why p is not below 5 %. :: With 16 donors it cannot be. The smallest possible value is 1/17.
- [x] Where the shoppers went. :: Westbridge is 12 km away and has no toll. If they went there, the ghost rose because of the toll.
- [ ] Whether 9 % is large for a toll. :: It may be, and that is the reason to check the donors before believing it.
explain: The law touched the donor. A shopper who changes cities is counted twice: missing in one, and added to its ghost.

step: The consultant points to the fit: "0.1 %, almost perfect." What do you say?
- [x] The fit may be luck: six quarters for 16 donors. :: Show the ghost with a toll that starts two quarters early. That asks whether it can predict anything.
- [ ] That settles it, since a ghost cannot fit any better. :: Six numbers and 16 weights. A close fit is what one expects, law or no law.
- [ ] The fit should be better still before one believes it. :: A better fit would mean more weights that learned the noise.
explain: The quality of a short fit is no evidence. A prediction of quarters that were not used is.

step: Without Westbridge the best mixture misses by 2 % before the toll, and the gap after it is 3 %. What may the report say?
- [ ] The toll costs 9 %, since that ghost fits better. :: It fits better because it uses the city that gained from the toll.
- [ ] The toll costs 3 %, the gap of the cleaner ghost. :: The new ghost was off by 2 % when nothing had happened.
- [x] Sales fell by a few per cent at most, and part moved to Westbridge. :: The gap is hardly larger than what this ghost misses anyway. That is what the data can carry, and the second half is news.
explain: An effect has to be large next to an ordinary miss. Here it is not. The shift to the neighbour is the finding worth following.
