---
course: coint
module: johansen
title: 3 · How many ties? Johansen's search
summary: Counting the ties that hold several series together, and telling them from the luck of a long search.
---

=== read | coint-johansen-guide | The best tie that dice can make
skills: coint.johansen
minutes: 13
level: applied
figure: coint/gap

Denmark, 1974 to 1987: money, income, the rate on bonds and the rate on bank deposits. Economists expect one tie among the four. People hold money in proportion to their income, and less of it when bonds pay more than deposits.

Johansen lets the four series speak [@johansen1988]. His method looks for the combination of yesterday's levels that says most about today's changes. With Danish money the best combination and the changes have a squared correlation of 0.43.

Is that a lot? Take four random walks that never met, as short as this record, and search in the same way.

| 53 quarters | Best squared correlation |
|---|---|
| Danish money | 0.43 |
| Four strangers, on average | 0.34 |
| The best tenth of strangers | above 0.43 |

**A search among many combinations finds something even among dice.** It is the trap of [many tests](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many) in another dress. This module is about the search, and about its luck.

## What yesterday's level can say

::: statement The levels speak through their gaps
Let $y_t$ hold $k$ series that have to be differenced once to come home, with

$$ {#eq:system}
\Delta y_t = \Pi y_{t-1} + \Gamma\Delta y_{t-1} + \varepsilon_t.
$$

Let $\Pi$ have rank $r$, and write it as $\alpha\beta'$ with $k\times r$ matrices. Then each of the $r$ columns of $\beta$ is a tie, a **cointegrating vector**: the gaps $\beta'y_t$ come home.
:::

::: proof Everything else comes home
The changes on both sides come home, and so does the shock. So $\Pi y_{t-1}$, which is what remains, must come home too: $\alpha\beta'y_{t-1}$ holds no walk. The columns of $\alpha$ are independent, so $(\alpha'\alpha)^{-1}\alpha'$ takes them off, and $\beta'y_{t-1}$ holds none either.
:::

The picture shows one such gap on its way home. Granger's theorem says that there are no other ties [@engle1987]. So the rank is the number of ties, and $k - r$ walks drive the whole. With rank zero, yesterday's levels say nothing about today's changes.

## How the search goes

Take the past changes and the seasons out of today's changes and out of yesterday's levels. A constant that belongs inside the tie joins the levels. Call what is left $R_{0t}$ and $R_{1t}$, for $T$ quarters. Hotelling's canonical correlations compare two such groups [@hotelling1936]. The first, squared, is $\lambda_1$: the largest that any combination of one group reaches with any combination of the other. The second is the best among combinations unrelated to the first, and so on.

::: statement The gain of one more tie
With normal shocks, twice the largest log-likelihood with $r$ ties is

$$ {#eq:gain}
2\ell_r = \text{const} - T\sum_{i=1}^{r}\log(1 - \lambda_i),
$$

and the estimated ties are the first $r$ combinations of levels.
:::

::: proof For one tie
Let $S_{ij} = \sum_t R_{it}R_{jt}'$, and fix $\beta$. Least squares of $R_{0t}$ on the single number $\beta'R_{1t}$ leaves

$$
S = S_{00} - \frac{uu'}{c}, \quad u = S_{01}\beta, \quad c = \beta'S_{11}\beta.
$$

With normal shocks $2\ell = \text{const} - T\log\det S$. For a matrix minus a column times its row,

$$
\det S = \det S_{00}\left(1 - \frac{u'S_{00}^{-1}u}{c}\right).
$$

The fraction is the $R^2$ of $\beta'R_{1t}$ on all the changes, which is its squared correlation with their best combination. Its largest value over $\beta$ is $\lambda_1$.

With $r$ ties the same step, with matrices in place of $u$ and $c$, gives the product of $r$ such brackets. Johansen wrote it out in 1988 [@johansen1988].
:::

So "no tie" is tested against one tie by $-T\log(1-\lambda_1)$, the **largest-root** statistic (books say maximum eigenvalue). Against any number it is tested by the sum over all roots, the **trace** statistic.

## Luck has a line of its own

| "No tie" against | Denmark | 5 % line, long records | 5 % line, 53 quarters |
|---|---|---|---|
| exactly one | 30.1 | 28.6 | 33 |
| any number | 49.1 | 54 | 62 |

Johansen and Juselius showed the method at work on Danish and Finnish money in 1990 [@johansen1990]. MacKinnon, Haug and Michelis tabulate the lines for long records, case by case [@mackinnon1999]. The largest root passes its usual line, the trace does not. Against dice of the same length neither does, and the largest root has a p-value of 0.10.

## Theory narrows the search

Now ask only for the tie that theory expects. Money moves one for one with income, and of the two rates only their difference counts. The best tie of this kind reaches 0.42, nearly as much as the best of all. But dice that may search only here average 0.22, and just 7 in 1,000 reach 0.42.

The same 53 quarters say 0.10 or 0.007. What changed is how much was tried. Horvath and Watson built tests for ties named in advance [@horvath1995].

::: pitfall Full rank is not a triumph
A rank of 4 among four series does not mean four strong ties. If every combination of the levels comes home, then so does each series by itself. There is no walk, and nothing to tie.

And below full rank, look at who comes home. A series that has no walk of its own counts as a "tie" with weight one on itself.
:::

::: practice Before you print a rank
- Write down the lags, the seasons and the place of the constant first. The Danish trace is 29.9 without a constant, 49.1 with one inside the tie and 45.7 with one outside, and each case has its own line.
- Test the tie that theory names before you search freely. A theory found after the search brings the luck of the search along.
- Simulate the line for your own length. At 53 quarters the usual line calls 14 % of strangers tied, and 18 % by the trace. Johansen gave a correction for short records in 2002 [@johansen2002]. The bootstrap of Cavaliere, Rahbek and Taylor gives the worlds the record's own habits [@cavaliere2012]. Here it turns 0.10 and 0.007 into 0.12 and 0.01.
- Distrust the table for tests of a theory about the tie as well [@johansen2000]. The [challenge](/lab/cointegration-vecm-state-space/#coint-johansen-challenge) puts it to the test.
- Go from "no tie" upwards and stop at the first line that is not passed.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.danish_data.load_pandas().data
Y = d[["lrm", "lry", "ibo", "ide"]].to_numpy()
t = lambda A: A.transpose(0, 2, 1)
theory = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1.0]])
def roots(Y, H=None, lag=1, season=True, place="in"):
    d = np.diff(Y, axis=1)
    now, level = d[:, lag:], Y[:, lag:-1]
    w, n, k = now.shape
    Z = [d[:, :-1]] if lag else []
    if season:
        Z.append(np.broadcast_to(np.eye(4)[np.arange(n) % 4][:, :3] - 0.25, (w, n, 3)))
    if place == "out":
        Z.append(np.ones((w, n, 1)))
    if place == "in":
        level = np.concatenate([level, np.ones((w, n, 1))], 2)
    if H is not None:
        level = level @ H
    if Z:
        Z = np.concatenate(Z, 2)
        rest = lambda A: A - Z @ np.linalg.solve(t(Z) @ Z, t(Z) @ A)
        now, level = rest(now), rest(level)
    a, b, c = t(now) @ now, t(now) @ level, t(level) @ level
    M = np.linalg.solve(a, b @ np.linalg.solve(c, t(b)))
    return np.sort(np.linalg.eigvals(M).real, 1)[:, ::-1], n
trace = lambda l, n: -n*np.log(1 - np.clip(l, 0, 1 - 1e-9)).sum(1)
l, n = roots(Y[None])
assert n == 53 and abs(l[0, 0] - 0.43) < 0.005
assert abs(-n*np.log(1 - l[0, 0]) - 30.1) < 0.05 and abs(trace(l, n)[0] - 49.1) < 0.05
for place, value in (("none", 29.9), ("out", 45.7)):
    assert abs(trace(*roots(Y[None], place=place))[0] - value) < 0.06
s = roots(Y[None], theory)[0][0, 0]
assert abs(s - 0.42) < 0.005
rng = np.random.default_rng(6)
dice = rng.normal(size=(8000, 55, 4)).cumsum(1)
u, _ = roots(dice)
v, _ = roots(dice, theory)
assert abs(u[:, 0].mean() - 0.34) < 0.005 and abs(np.mean(u[:, 0] > l[0, 0]) - 0.10) < 0.01
assert abs(v[:, 0].mean() - 0.22) < 0.006 and abs(np.mean(v[:, 0] > s) - 0.007) < 0.003
big, tr = -n*np.log(1 - u[:, 0]), trace(u, n)
assert abs(np.quantile(big, 0.95) - 33) < 0.6 and abs(np.quantile(tr, 0.95) - 62) < 0.8
assert abs(np.mean(big > 28.6) - 0.14) < 0.015 and abs(np.mean(tr > 54) - 0.18) < 0.02
# worlds with Denmark's own habits and no tie
c, S = np.diff(Y, axis=0), np.eye(4)[np.arange(n) % 4][:, :3] - 0.25
X = np.column_stack([c[:-1], S])
B = np.linalg.lstsq(X, c[1:], rcond=None)[0]
e = c[1:] - X @ B
e, W, pick = e - e.mean(0), np.tile(Y, (6000, 1, 1)), rng.integers(0, n, size=(6000, n))
for i in range(n):
    x = np.column_stack([W[:, i + 1] - W[:, i], np.tile(S[i], (6000, 1))])
    W[:, i + 2] = W[:, i + 1] + x @ B + e[pick[:, i]]
a, b = roots(W)[0][:, 0], roots(W, theory)[0][:, 0]
assert abs(np.mean(a > l[0, 0]) - 0.12) < 0.015 and abs(np.mean(b > s) - 0.01) < 0.004
u, m = roots(rng.normal(size=(3000, 400, 4)).cumsum(1), lag=0, season=False)
assert abs(np.quantile(-m*np.log(1 - u[:, 0]), 0.95) - 28.6) < 0.9
assert abs(np.quantile(trace(u, m), 0.95) - 54) < 1.3
```

=== interactive | coint-johansen-lab | Luck fades, a tie stays
skills: coint.johansen
minutes: 7
level: applied
param: k | Number of series | 2 to 6 by 1 | 4
param: n | Quarters in the record | 40 to 400 by 40 | 40
param: close | Share of one gap closed each quarter | 0 to 0.4 by 0.1 | 0

Each world holds several walks, and the search looks for the combination of yesterday's levels that says most about today's changes. The outline shows how well it does when nothing ties the series. The filled hill shows worlds in which one pair is tied, once you let its gap close.

First add series, then add quarters, and watch where the outline goes. Then close a fifth of the gap each quarter. From which length on do the two hills part?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(3)
k, n, close = int({{k}}), int({{n}}), {{close}}
worlds = 800

def best(Y):
    # today's changes, yesterday's levels, and a constant in the tie
    now = np.diff(Y, axis=1)
    level = np.concatenate([Y[:, :-1], np.ones((len(Y), n - 1, 1))], 2)
    t = lambda A: A.transpose(0, 2, 1)
    S00, S01, S11 = t(now) @ now, t(now) @ level, t(level) @ level
    M = np.linalg.solve(S00, S01 @ np.linalg.solve(S11, t(S01)))
    return np.linalg.eigvals(M).real.max(axis=1)

strangers = rng.normal(size=(worlds, n, k)).cumsum(axis=1)
tied = rng.normal(size=(worlds, n, k)).cumsum(axis=1)
gap = rng.normal(size=(worlds, n))
if close > 0:
    gap[:, 0] /= np.sqrt(1 - (1 - close)**2)
for i in range(1, n):
    gap[:, i] += (1 - close)*gap[:, i - 1]
tied[:, :, 0] = tied[:, :, 1] + gap

luck, found = best(strangers), best(tied)
line = np.quantile(luck, 0.95)
bins = np.linspace(0, max(luck.max(), found.max()), 50)
plt.figure(figsize=(6, 3.7))
plt.hist(found, bins=bins, color="C1", alpha=0.7, label="this world")
plt.hist(luck, bins=bins, color="C3", histtype="step", lw=1.5,
         label="strangers")
plt.axvline(line, color="C2", label="their best 5 %")
plt.legend()
plt.yticks([])
plt.xlabel("best squared correlation found")
print(f"strangers reach {luck.mean():.2f} on average")
print(f"this world reaches {found.mean():.2f}")
print(f"  and passes the line in {np.mean(found > line):.0%}")
```

Each added series gives the search more to try, so the best of dice gets better. Each added quarter makes luck smaller: strangers reach 0.41 after 40 quarters and 0.05 after 400. A tie that closes a fifth of its gap does not fade like that. After 400 quarters it stands at 0.12, and in the end at 0.10.

So the hills part once the record is long enough, here after some 280 quarters. In 50 quarters a world with a tie looks like one without.

Name the pair in advance, and its gap can be tested by itself, as in module 1. Then some 110 quarters show as much as 280 do in the free search.

```python check
def pair(n, close, R=2000):
    r = np.random.default_rng(7)
    def go(Y):
        now = np.diff(Y, axis=1)
        level = np.concatenate([Y[:, :-1], np.ones((R, n - 1, 1))], 2)
        t = lambda A: A.transpose(0, 2, 1)
        a, b, c = t(now) @ now, t(now) @ level, t(level) @ level
        return np.linalg.eigvals(np.linalg.solve(a, b @ np.linalg.solve(c, t(b)))).real.max(1)
    A, B = (r.normal(size=(R, n, 4)).cumsum(1) for _ in range(2))
    g = r.normal(size=(R, n))
    g[:, 0] /= np.sqrt(1 - (1 - close)**2)
    for i in range(1, n):
        g[:, i] += (1 - close)*g[:, i - 1]
    B[:, :, 0] = B[:, :, 1] + g
    a, b = go(A), go(B)
    return a.mean(), b.mean(), np.mean(b > np.quantile(a, 0.95))
short, long, middle = pair(40, 0.2), pair(400, 0.2), pair(280, 0.2)
assert abs(short[0] - 0.41) < 0.01 and abs(long[0] - 0.05) < 0.005
assert abs(long[1] - 0.12) < 0.01 and abs(middle[1] - 0.13) < 0.01
assert middle[2] > 0.9 and short[2] < 0.1
g = np.random.default_rng(9).normal(size=(110, 8000))
g[0] /= np.sqrt(1 - 0.64)
for i in range(1, 110):
    g[i] += 0.8*g[i - 1]
d, z = np.diff(g, axis=0), g[:-1]
d, z = d - d.mean(0), z - z.mean(0)
b = (z*d).sum(0)/(z*z).sum(0)
s = np.sqrt(((d - b*z)**2).sum(0)/107/(z*z).sum(0))
assert abs(np.mean(b/s < -2.89) - 0.93) < 0.02
```

=== code | coint-johansen-worked | The same quarters, asked twice
skills: coint.johansen
minutes: 14
level: applied

Danish money, income, bond rate and deposit rate, 53 quarters. The code writes Johansen's search out in numpy, then lets 3,000 worlds of dice search in the same way.

It asks twice: once for any tie, and once for the tie that theory names. You know how often dice do as well. Now look at the ties themselves, printed as equations for money. How far from theory's will the free one lie?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.danish_data.load_pandas().data
money = d[["lrm", "lry", "ibo", "ide"]].to_numpy()
t = lambda A: A.transpose(0, 2, 1)

def prepare(Y):
    # Y: worlds x quarters x series. Today's changes and yesterday's
    # levels, with last quarter's changes and the seasons taken out
    change = np.diff(Y, axis=1)
    now, before = change[:, 1:], change[:, :-1]
    worlds, n, k = now.shape
    season = np.eye(4)[np.arange(n) % 4][:, :3] - 0.25
    season = np.broadcast_to(season, (worlds, n, 3))
    Z = np.concatenate([before, season], axis=2)
    level = np.concatenate([Y[:, 1:-1], np.ones((worlds, n, 1))], axis=2)
    rest = lambda A: A - Z @ np.linalg.solve(t(Z) @ Z, t(Z) @ A)
    return rest(now), rest(level)

def compare(R0, R1):
    # the eigenvalues of this matrix are the squared correlations
    S00, S01, S11 = t(R0) @ R0, t(R0) @ R1, t(R1) @ R1
    return np.linalg.solve(S11, t(S01) @ np.linalg.solve(S00, S01))

# the ties a search may try: money, income, bonds, deposits, constant
anything = np.eye(5)
theory = np.array([[1, 0, 0], [-1, 0, 0],
                   [0, 1, 0], [0, -1, 0], [0, 0, 1.0]])

R0, R1 = prepare(money[None])
T = R0.shape[1]
root = np.sort(np.linalg.eigvals(compare(R0, R1)[0]).real)[:0:-1]
print("squared correlations", " ".join(f"{r:.2f}" for r in root))
print(f"no tie against one:   {-T*np.log(1 - root[0]):.1f}")
print(f"no tie against any:   {-T*np.log(1 - root).sum():.1f}\n")

rng = np.random.default_rng(6)
D0, D1 = prepare(rng.normal(size=(3000, 55, 4)).cumsum(axis=1))
plt.figure(figsize=(6, 3.7))
for name, H, color in [("any tie", anything, "C2"),
                       ("theory's tie", theory, "C1")]:
    value, V = np.linalg.eig(compare(R0, R1 @ H)[0])
    best = value.real.argmax()
    found = value.real[best]
    tie = H @ V[:, best].real
    tie = -tie/tie[0]
    luck = np.linalg.eigvals(compare(D0, D1 @ H)).real.max(axis=1)
    print(f"{name}: Denmark reaches {found:.3f}")
    print(f"  dice {luck.mean():.2f} on average, as good in "
          f"{np.mean(luck >= found):.1%}")
    print(f"  money = {tie[1]:.2f} income {tie[2]:+.2f} bond rate")
    print(f"          {tie[3]:+.2f} deposit rate {tie[4]:+.2f}")
    plt.hist(luck, bins=np.linspace(0, 0.75, 60), color=color,
             alpha=0.55, label=f"dice looking for {name}")
    plt.axvline(found, color=color, label=f"Denmark, {name}")
plt.legend()
plt.yticks([])
plt.xlabel("best squared correlation found")
```

Free to try any combination, the search finds 0.433 in Denmark, and dice do as well in one world of ten. Theory allows two free numbers in place of four, and Denmark loses almost nothing: 0.423. The dice lose a great deal, and reach it in fewer than one world of a hundred.

The two ties say nearly the same. Money moves with income, and falls by about 6 % when bonds pay one point more than before over deposits. So the data had the answer both times. Only the second question was narrow enough to hear it.

```python check
assert np.allclose(root, [0.433, 0.178, 0.113, 0.043], atol=0.0006)
assert abs(found - 0.423) < 0.0006 and np.mean(luck >= found) < 0.01
assert abs(tie[2] + 5.9) < 0.05 and abs(tie[1] - 1) < 1e-9
free = np.linalg.eigvals(compare(D0, D1)).real.max(axis=1)
assert abs(np.mean(free >= 0.4332) - 0.10) < 0.02
```

=== codechallenge | coint-johansen-challenge | What does a theory cost?
skills: coint.johansen
minutes: 15
level: applied

Two theories about Danish money. In both, money moves one for one with income. The first says that the difference between bond rate and deposit rate counts. The second says that only the bond rate does.

A theory is a matrix `H`: each column is something the tie may use. The rows are money, income, bond rate, deposit rate and the constant. Write the second one, `bonds_only`. In twice the log-likelihood a theory costs $T\log\bigl((1-\lambda_H)/(1-\lambda_1)\bigr)$, where $\lambda_H$ is the best that it allows.

Then ask twice whether that is much. The table is chi-square with 2 degrees of freedom. The other judge is `worlds_with(bonds_only)`: a thousand records as short as this one, in which the theory is true. Which share of them costs as much?

```python starter
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2

d = sm.datasets.danish_data.load_pandas().data
money = d[["lrm", "lry", "ibo", "ide"]].to_numpy()
T = len(money) - 2
season = np.eye(4)[np.arange(T) % 4][:, :3] - 0.25
turn = lambda A: A.transpose(0, 2, 1)

def search(Y, H):
    # for each world: the best squared correlation among the ties that
    # H allows, and that tie
    change = np.diff(Y, axis=1)
    seasons = np.tile(season, (len(Y), 1, 1))
    Z = np.concatenate([change[:, :-1], seasons], axis=2)
    level = np.concatenate([Y[:, 1:-1], np.ones((len(Y), T, 1))], axis=2)
    rest = lambda A: A - Z @ np.linalg.solve(turn(Z) @ Z, turn(Z) @ A)
    now, level = rest(change[:, 1:]), rest(level @ H)
    a, b, c = turn(now) @ now, turn(now) @ level, turn(level) @ level
    M = np.linalg.solve(c, turn(b) @ np.linalg.solve(a, b))
    value, V = np.linalg.eig(M)
    world, best = np.arange(len(Y)), value.real.argmax(axis=1)
    return value.real[world, best], V.real[world, :, best] @ H.T

def worlds_with(H, R=1000):
    # records as short as Denmark's, in which the theory H is true
    rng = np.random.default_rng(4)
    tie = search(money[None], H)[1][0]
    gap = lambda level: level @ tie[:4] + tie[4]
    change = np.diff(money, axis=0)
    X = np.column_stack([gap(money[1:-1]), change[:-1], season])
    B = np.linalg.lstsq(X, change[1:], rcond=None)[0]
    shock = (change[1:] - X @ B)[rng.integers(0, T, size=(R, T))]
    W = np.tile(money, (R, 1, 1))
    for i in range(T):
        now = W[:, i + 1]
        X = np.column_stack([gap(now), now - W[:, i],
                             np.tile(season[i], (R, 1))])
        W[:, i + 2] = now + X @ B + shock[:, i]
    return W

def cost(Y, H):
    free, allowed = search(Y, np.eye(5))[0], search(Y, H)[0]
    return ...

difference = np.array([[1, 0, 0], [-1, 0, 0],
                       [0, 1, 0], [0, -1, 0], [0, 0, 1.0]])
bonds_only = ...

seen = ...
p_table = ...
p_worlds = ...
```

```python tests
other, Y = difference.copy(), money[None]
other[3] = 0
assert np.shape(bonds_only) == (5, 3), "five rows, three columns"
assert np.isclose(search(Y, np.array(bonds_only))[0][0],
                  search(Y, other)[0][0]), "no column uses the deposit rate"
log = lambda Y, H: np.log(1 - search(Y, H)[0])
right = lambda Y, H: T*(log(Y, H) - log(Y, np.eye(5)))
assert np.allclose(cost(Y, difference), right(Y, difference)), \
    "cost: T times the logarithm of the ratio"
assert np.allclose(seen, right(Y, other)), "Denmark: cost(money[None], ...)"
assert np.allclose(p_table, chi2.sf(right(Y, other), 2)), "2 degrees"
luck = right(worlds_with(other), other)
assert np.isclose(p_worlds, np.mean(luck >= right(Y, other))), \
    "the share of the worlds that cost at least what Denmark costs"
print("p-values         table  short worlds")
fair = right(worlds_with(difference), difference)
for name, H, all_paid in [("the difference", difference, fair),
                          ("the bond rate", other, luck)]:
    paid = right(Y, H)
    print(f"{name:15s} {chi2.sf(paid, 2)[0]:6.2f} "
          f"{np.mean(all_paid >= paid):13.2f}")
print(f"The table's 5 % line turns down {np.mean(luck > 5.99):.0%} of "
      "worlds in which the theory is true.")
```

```python solution
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2

d = sm.datasets.danish_data.load_pandas().data
money = d[["lrm", "lry", "ibo", "ide"]].to_numpy()
T = len(money) - 2
season = np.eye(4)[np.arange(T) % 4][:, :3] - 0.25
turn = lambda A: A.transpose(0, 2, 1)

def search(Y, H):
    # for each world: the best squared correlation among the ties that
    # H allows, and that tie
    change = np.diff(Y, axis=1)
    seasons = np.tile(season, (len(Y), 1, 1))
    Z = np.concatenate([change[:, :-1], seasons], axis=2)
    level = np.concatenate([Y[:, 1:-1], np.ones((len(Y), T, 1))], axis=2)
    rest = lambda A: A - Z @ np.linalg.solve(turn(Z) @ Z, turn(Z) @ A)
    now, level = rest(change[:, 1:]), rest(level @ H)
    a, b, c = turn(now) @ now, turn(now) @ level, turn(level) @ level
    M = np.linalg.solve(c, turn(b) @ np.linalg.solve(a, b))
    value, V = np.linalg.eig(M)
    world, best = np.arange(len(Y)), value.real.argmax(axis=1)
    return value.real[world, best], V.real[world, :, best] @ H.T

def worlds_with(H, R=1000):
    # records as short as Denmark's, in which the theory H is true
    rng = np.random.default_rng(4)
    tie = search(money[None], H)[1][0]
    gap = lambda level: level @ tie[:4] + tie[4]
    change = np.diff(money, axis=0)
    X = np.column_stack([gap(money[1:-1]), change[:-1], season])
    B = np.linalg.lstsq(X, change[1:], rcond=None)[0]
    shock = (change[1:] - X @ B)[rng.integers(0, T, size=(R, T))]
    W = np.tile(money, (R, 1, 1))
    for i in range(T):
        now = W[:, i + 1]
        X = np.column_stack([gap(now), now - W[:, i],
                             np.tile(season[i], (R, 1))])
        W[:, i + 2] = now + X @ B + shock[:, i]
    return W

def cost(Y, H):
    free, allowed = search(Y, np.eye(5))[0], search(Y, H)[0]
    return T*np.log((1 - allowed)/(1 - free))

difference = np.array([[1, 0, 0], [-1, 0, 0],
                       [0, 1, 0], [0, -1, 0], [0, 0, 1.0]])
bonds_only = np.array([[1, 0, 0], [-1, 0, 0],
                       [0, 1, 0], [0, 0, 0], [0, 0, 1.0]])

seen = cost(money[None], bonds_only)
p_table = chi2.sf(seen, 2)
p_worlds = np.mean(cost(worlds_with(bonds_only), bonds_only) >= seen)
```

hint: No column may use the deposit rate: its row is `[0, 0, 0]`.
hint: `T*np.log((1 - allowed)/(1 - free))` is the cost, one number for each world.
hint: `cost(money[None], bonds_only)` is Denmark's, and `cost(worlds_with(bonds_only), bonds_only)` that of a thousand worlds.
success: The table was ready to turn the second theory down. Fifty-three quarters are too few for that verdict.

=== case | coint-johansen-case | Three ties with odd numbers
skills: coint.johansen
minutes: 9
level: applied

A desk follows four interest rates over 300 months: 3 months, 2 years, 5 years and 10 years. They wander between 1.0 and 7.4 per cent. A colleague ran Johansen's method and sends the table.

| Ties at most | Trace statistic | 5 % line |
|---|---|---|
| 0 | 68.4 | 47.9 |
| 1 | 38.3 | 29.8 |
| 2 | 17.7 | 15.5 |
| 3 | 2.0 | 3.8 |

step: How many ties does the table show?
- [ ] One, because the first statistic is by far the largest. :: The first row only says that there is at least one. Go on to the next.
- [ ] Two, because the third row passes only just. :: It passes. Say that it is close, but the rule is the first row that fails.
- [x] Three, because the fourth row is the first that fails. :: "At most two" is turned down, "at most three" is not.
- [ ] Four, because there are four rows. :: The rows are questions. The answer is the first question that gets a yes.
explain: Read from the top and stop at the first line that is not passed. With 300 months the usual lines serve well enough.

step: Three ties hold four rates together. What moves them?
- [ ] Three walks, one for each tie. :: A tie is a combination without a walk. Three of them take three walks away.
- [x] One walk that all four share, while the differences between them come home. :: Four series less three ties leave one walk.
- [ ] Nothing: with three ties every rate comes home by itself. :: That would need four ties. The rates wander from 1.0 to 7.4 per cent.
- [ ] The 3-month rate, which the others follow. :: The count of walks does not say who follows whom. That is the subject of the next module.
explain: Series less ties is the number of walks. One common walk and three spreads is what theory expects of interest rates.

step: The software prints the ties as weights on the four rates: (1, −1.61, 3.29, −2.78), (1, −0.37, −1.94, 1.28) and (1, −7.81, 4.27, 2.21). The colleague calls the first one "curvature" and asks what the 3.29 means. What do you say?
- [ ] It is the effect of the 5-year rate on the 3-month rate. :: A tie has no left-hand side. Its weights say which combination comes home.
- [ ] The printout must be wrong, since ties between rates have weights 1 and −1. :: It is right. Its three combinations span the same space as three plain spreads.
- [ ] More lags should be tried until the weights look sensible. :: Weights would change, and still have no names.
- [x] Nothing by itself, since any mix of the three ties is a tie. :: Subtract multiples of the vectors from each other, and you get others that are as true.
explain: Mix the three until each holds only two rates. Then they read: 3 months less 1.02 times 10 years, 2 years less 0.96 times 10 years, 5 years less 1.01 times 10 years. The data were simulated from one walk and three spreads, so in truth all three numbers are 1. Give a tie a name only after theory has said which weights are zero.

```python check
import numpy as np
from statsmodels.tsa.vector_ar.vecm import coint_johansen
rng = np.random.default_rng(94)
e = rng.normal(size=(400, 4))
s = np.zeros((400, 3))
for i in range(1, 400):
    s[i] = np.array([0.93, 0.90, 0.86])*s[i - 1] + np.array([0.16, 0.12, 0.10])*e[i, 1:]
a = 5 + np.cumsum(0.22*e[:, 0])
b = a + 0.3 + s[:, 0]
c = b + 0.4 + s[:, 1]
Y = np.column_stack([a, b, c, c + 0.4 + s[:, 2]])[100:]
j = coint_johansen(Y, 0, 1)
assert np.allclose(j.lr1, [68.4, 38.3, 17.7, 2.0], atol=0.06)
assert np.allclose(j.cvt[:, 1], [47.9, 29.8, 15.5, 3.8], atol=0.06)
assert Y.min().round(1) == 1.0 and Y.max().round(1) == 7.4
V = j.evec[:, :3]
assert np.allclose((V/V[0]).T, [[1, -1.61, 3.29, -2.78], [1, -0.37, -1.94, 1.28],
                                [1, -7.81, 4.27, 2.21]], atol=0.006)
assert np.allclose((V @ np.linalg.inv(V[:3]))[3], [-1.02, -0.96, -1.01], atol=0.006)
```

=== match | coint-johansen-match | Read a rank
skills: coint.johansen
minutes: 6
level: applied

Four series, each quarter. Match every result to what it says.

Rank 0 => Yesterday's levels say nothing about today's changes: work with changes
Rank 1 => One gap comes home, and three walks drive the four
Rank 3 => One walk stands behind all four
Rank 4 => No walk at all: each series comes home by itself
The largest root is 0.43 => The squared correlation between the best mix of levels and of changes
−T log(1 − λ₂) => What a second tie adds to twice the log-likelihood
