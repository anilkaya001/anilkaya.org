---
course: panel
module: panel-factors
title: 7 · Common shocks and empty cells
summary: One storm, every boat its own dose. How an invented programme cuts births by more than one child a woman, how the average gives the storm away, and how to fill an empty cell of a table.
---

=== read | panel-factors-idea | One storm, every boat its own dose
skills: panel.common-shocks
minutes: 10
level: advanced
figure: panel-hands/storm

In 1985 a foundation picks sixty countries for a family-planning programme. It takes those where births have fallen fastest in the last ten years, because they seem ready.

At the end it counts births, in its own countries and in all the others.

Births per woman, averaged over the years before and from 1985 on:

| | 1960 to 1984 | 1985 to 2011 | Change |
|---|---|---|---|
| Its sixty countries | 5.76 | 3.18 | −2.58 |
| The other 128 | 4.69 | 3.66 | −1.03 |

So the programme cut births by 1.55 a woman. The standard error, clustered by country, is 0.10.

The births are real. The foundation is invented, and its programme did nothing at all.

What went wrong? Country effects took out what never changes. Year effects took out what changed for the world as a whole, and births did fall: from 5.5 to 2.9 on average. But year effects take the *same* fall from every country.

In Thailand births fell by 4.7. In Niger they rose by 0.5. It was one storm, and every boat had its own dose of it.

## What year effects promise

Call the common path $f_t$, and the dose of unit $i$ its *exposure* $c_i$:

$$ {#eq:dose}
y_{it} = \alpha_i + c_i f_t + \varepsilon_{it}.
$$

In papers the storm is a *common factor* and the dose its *loading*. Year effects are the special case in which every $c_i$ is one. When the doses differ, taking out the average path leaves $(c_i - \bar c) f_t$ behind, in every unit and every year. And whoever picks the units that moved most picks large doses.

::: statement The bias is a product
In [eq:dose] let the errors have mean zero, whichever units are treated. Let one group be treated from one date on, without any effect. Then the two-way slope has the mean

$$ {#eq:product}
(\bar c_1 - \bar c_0)\,(\bar f_{\text{after}} - \bar f_{\text{before}}),
$$

where $\bar c_1$ and $\bar c_0$ are the average exposures of the treated and of the others.
:::

::: proof Two subtractions
With one common date the two-way slope is the difference in differences. In group $g$ the average outcome before the date has the mean $\bar\alpha_g + \bar c_g \bar f_{\text{before}}$, and after it $\bar\alpha_g + \bar c_g \bar f_{\text{after}}$. Subtract, and the levels are gone. What is left is $\bar c_g(\bar f_{\text{after}} - \bar f_{\text{before}})$. Subtract the second group from the first, and the product appears.
:::

::: example The foundation's countries
Take the average path of all countries as the storm, and each country's slope on it as its exposure. The sixty have an average exposure of 1.64 and the others 0.70, a difference of 0.95 before rounding. The average path is lower by 1.52 after 1985 than before. The product is $0.95 \times (-1.52) = -1.44$. The table says −1.55. One storm explains nearly all of the success.

One warning. These exposures were measured over all years, those of the programme included. That is fair only because this programme did nothing. Had it truly cut births by one, the cut would have raised the measured exposure of its countries, and the product would claim −2.34 of −2.55. With a real programme, exposure and effect must be measured together. That comes next.
:::

In the words of [difference in differences](/lab/difference-in-differences/#did-parallel-trends-01), the two groups did not have parallel trends. Here you see why not: the same storm, in other doses.

## The average has seen the storm

You cannot observe $f_t$. But look at what the average of all units does in year $t$:

$$ {#eq:shadow}
\bar y_t = \bar\alpha + \bar c f_t + \bar\varepsilon_t.
$$

With many units the errors nearly cancel. What remains is a straight line in $f_t$. So the average outcome can stand in for the storm, whatever the storm was. How well? With 188 independent units, $\bar\varepsilon_t$ is a fourteenth as large as the error of one unit.

Now give every unit its own slope on that average, beside its own level:

$$ {#eq:own}
y_{it} = a_i + b_i\,\bar y_t + \beta d_{it} + e_{it},
$$

where $d_{it}$ is 1 while unit $i$ has the programme and 0 otherwise. This is M. Hashem Pesaran's idea of 2006, known as *common correlated effects* [@pesaran2006]. His recipe adds the averages of the outcome *and* of the regressors, each with a slope of its own for every unit. It needs nothing but least squares, and nobody has to say what the storm was.

Investors know the same regression. Their average is the market, and a share's own slope on it is its *beta*. [Flows](/flows/market/) takes it out of every share before it asks which ones still move together.

It has two limits. If half the boats rise while the other half sink, $\bar c$ is zero and the average sees nothing. And one average can stand for one path only. In a panel with lags you need at least as many averages as there are storms [@chudik2015].

::: pitfall A programme can be a storm itself
Suppose that all sixty countries start in the same year. Then the programme has a path, a jump in 1985, and each country has a dose of it, one or zero. That is exactly what a storm looks like. No method can tell it from a true shock of that shape that hit just these sixty. Different starting years can.
:::

::: practice Before you lean on year effects
- Regress each unit on the average path and look at the slopes. If they are all near one, year effects will do. Here they run from −0.3 to 2.5.
- Look at what country and year effects leave, and ask how strongly the *yearly changes* of two countries still move together. Here the typical correlation is 0.34 in size. Smooth paths look related even by chance. So shift every country's row by a random number of years and compute again: 0.30, and never above 0.31 in 200 tries.
- Do not ask it of the levels. Two slow series [look related even when they are not](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide).
- Average the sizes, not the signed values. Year effects force the signed ones to cancel, and a test built on them misleads [@juodis2022].
:::

```python check
import numpy as np
import statsmodels.api as sm
f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
year = np.arange(1960, 2012)
f = f.dropna(subset=[str(t) for t in year])
y, name = f[[str(t) for t in year]].to_numpy(float), f["Country Name"].to_list()
n, T = y.shape
sixty = np.argsort(-(y[:, 15] - y[:, 24]))[:60]
rest, late = np.setdiff1d(np.arange(n), sixty), year >= 1985
cell = [[round(y[g][:, s].mean(), 2) for s in (~late, late)] for g in (sixty, rest)]
assert cell == [[5.76, 3.18], [4.69, 3.66]] and len(rest) == 128
both = lambda a: a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()
d = np.zeros((n, T))
d[sixty] = late
u, v = both(y), both(d)
b = (u*v).sum()/(v*v).sum()
s = (v*(u - b*v)).sum(1)
assert (round(b, 2), round((s @ s)**0.5/(v*v).sum(), 2)) == (-1.55, 0.10)
m = y.mean(0)
assert (round(m[0], 1), round(m[-1], 1)) == (5.5, 2.9)
fall = dict(zip(name, y[:, 0] - y[:, -1]))
assert (round(fall["Thailand"], 1), round(fall["Niger"], 1)) == (4.7, -0.5)
p = m - m.mean()
c = (y - y.mean(1, keepdims=True)) @ p/(p @ p)
move = m[late].mean() - m[~late].mean()
gap = c[sixty].mean() - c[rest].mean()
assert (round(c[sixty].mean(), 2), round(c[rest].mean(), 2)) == (1.64, 0.70)
assert (round(gap, 2), round(move, 2), round(gap*move, 2)) == (0.95, -1.52, -1.44)
assert (round(c.min(), 1), round(c.max(), 1)) == (-0.3, 2.5)
assert round(n**0.5) == 14
# the same sum if the programme had truly cut births by one
z = y - d
p = z.mean(0) - z.mean()
c = (z - z.mean(1, keepdims=True)) @ p/(p @ p)
move = p[late].mean() - p[~late].mean()
assert round((c[sixty].mean() - c[rest].mean())*move, 2) == -2.34 and round(b - 1, 2) == -2.55
# yearly changes, against paths with the same waves and chances of their own
pairs = np.triu_indices(n, 1)
size = lambda a: abs(np.corrcoef(both(np.diff(a)))[pairs]).mean()
assert round(size(y), 2) == 0.34
assert abs(np.corrcoef(both(np.diff(y)))[pairs].mean()) < 0.006
wave = np.fft.rfft(u)
turn = np.exp(2j*np.pi*np.random.default_rng(1).random(wave.shape))
turn[:, [0, -1]] = 1
assert abs(size(np.fft.irfft(wave*turn, T)) - 0.13) < 0.01
```

=== interactive | panel-factors-dial | Where the false effect comes from
skills: panel.common-shocks
minutes: 6
level: advanced
param: gap | Extra exposure of the treated | 0 to 1.5 by 0.1 | 0.8
param: size | Size of the storm | 0 to 3 by 0.25 | 2
param: second | A second storm that splits the two groups | 0 to 1 by 0.1 | 0

The forty treated units have a programme that does nothing. They only have a larger dose of the storm than the forty others.

The solid lines are the two averages, and the dotted line is the start of the programme. The dashed line and the dots are two guesses of what the treated would do without it. Set the extra exposure to zero first, then bring it back. Leave the second storm for last. It arrives on the very date, and pushes the treated down as far as it lifts the others.

```python
import numpy as np
import matplotlib.pyplot as plt

gap, size, second = {{gap}}, {{size}}, {{second}}
rng = np.random.default_rng(5)
n, T, start = 80, 40, 20
time = np.arange(T)
treated = np.arange(n) < n//2
storm = -size/(1 + np.exp(-(time - 18)/5))
squall = -second/(1 + np.exp(-(time - start)/0.5))
dose = 1 + gap*(treated - 0.5) + 0.2*rng.normal(size=n)
y = (5 + 0.5*rng.normal(size=(n, 1)) + dose[:, None]*storm
     + (treated[:, None] - 0.5)*squall
     + 0.3*rng.normal(size=(n, T)))
d = 1.0*treated[:, None]*(time >= start)
late = time >= start

ours, theirs = y[treated].mean(0), y[~treated].mean(0)
before = ours[~late].mean() - theirs[~late].mean()
twoway = ours[late].mean() - theirs[late].mean() - before
more = dose[treated].mean() - dose[~treated].mean()
product = more*(storm[late].mean() - storm[~late].mean())

q = np.linalg.qr(np.column_stack([np.ones(T), y.mean(0)]))[0]
u, v = y - (y @ q) @ q.T, d - (d @ q) @ q.T
beta = (u*v).sum()/(v*v).sum()
fit = ((y - beta*d) @ q @ q.T)[treated].mean(0)
print("true effect of the programme   0.00")
print(f"country and year effects      {twoway:z5.2f}")
print(f"difference in doses x storm   {product:z5.2f}")
print(f"own slopes on the average     {beta:z5.2f}")

plt.figure(figsize=(6, 3.7))
plt.axvline(start - 0.5, color="C3", lw=1, ls=":")
plt.plot(time, theirs, color="C3", lw=2, label="others")
plt.plot(time, ours, color="C0", lw=2.5, label="treated")
plt.plot(time, theirs + before, color="C2", ls="--", lw=2,
         label="year effects expect")
plt.plot(time, fit, color="C1", ls="", marker="o", ms=4,
         label="own slopes expect")
plt.legend()
plt.xlabel("year, and the start of the programme")
plt.ylabel("average outcome")
```

With equal doses the dashed line lies on the treated line, and year effects are right. Otherwise the space between the two after the date is the false effect: the difference in doses times the storm. The dots follow the treated wherever the common storm takes them.

The second storm defeats both. Its doses cancel in the average, so the average never tells of it. The own slopes then blame the programme for what they cannot see.

=== code | panel-factors-programme | A programme that nobody ran
skills: panel.common-shocks
minutes: 13
level: advanced

Here is the foundation again, with a better design. It still picks the sixty fastest falls of 1975 to 1984. But the year in which each country starts is drawn by lot, between 1985 and 2004. The programme does nothing, because it does not exist.

Several ways to measure its effect on real births follow. The truth is zero. Before you run them, guess which ones will say so.

```python
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize_scalar

f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
year = np.arange(1960, 2012)
births = f[[str(t) for t in year]].dropna().to_numpy(float)
n, T = births.shape
effect = 0.0  # then try -0.5

fell = births[:, 15] - births[:, 24]  # 1975 to 1984
sixty = np.argsort(-fell)[:60]
rng = np.random.default_rng(2)
start = np.full(n, 9999)
start[sixty] = rng.integers(1985, 2005, 60)
d = 1.0*(year >= start[:, None])
y = births + effect*d

def slope(u, v):
    b = (u*v).sum()/(v*v).sum()
    score = (v*(u - b*v)).sum(1)  # one sum for each country
    return b, np.sqrt(score @ score)/(v*v).sum()

def both(a):
    return a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()

def own(a, *paths):
    # each country gets its own level and its own slope on the paths
    q = np.linalg.qr(np.column_stack([np.ones(T), *paths]))[0]
    return a - (a @ q) @ q.T

ways = {"country and year effects": both,
        "own slope on average births": lambda a: own(a, y.mean(0)),
        "and on the average programme":
            lambda a: own(a, y.mean(0), d.mean(0))}
print("                               effect  error")
for name, clean in ways.items():
    b, e = slope(clean(y), clean(d))
    print(f"{name:30}{b:7.2f}{e:7.2f}")

def storms(r):
    u, v = own(y), own(d)
    A, B, C = u.T @ u, u.T @ v + v.T @ u, v.T @ v
    # the squared singular values of u - b*v, all but the r largest
    def left(b):
        return np.linalg.eigvalsh(A - b*B + b*b*C)[:T - r].sum()
    grid = np.linspace(-1.5, 1.5, 31)
    b = grid[np.argmin([left(b) for b in grid])]
    return minimize_scalar(left, bounds=(b - 0.1, b + 0.1),
                           method="bounded").x

for r in range(1, 5):
    print(f"storms fitted: {r}{storms(r):21.2f}")
```

Country and year effects see 1.2 fewer births, eleven standard errors from zero. With an own slope on the average births the sign turns: the average of births alone cannot stand for two storms. Add the second average, as Pesaran's recipe says, and the programme vanishes.

The last four lines are Jushan Bai's way, *interactive fixed effects* [@bai2009]. It uses no averages. It looks for the $r$ paths, with a dose for every country, that fit best, and for the effect at the same time.

That sounds like hundreds of unknowns, and is a search over one. A table of numbers can be split into paths with doses, each with a strength, its *singular value*. For a given effect, a theorem of 1936 says what the best $r$ paths leave behind: the squares of all other singular values, added up [@eckart1936]. The code does that sum, and moves the effect until it is smallest.

One storm is not enough. From two on the answer hardly moves. That is no accident of this lottery. Over forty others one storm says 0.17 to 0.40, and three or four stay within about 0.1 of zero. Moon and Weidner show why: under their conditions extra storms do no harm, as long as you do not use too few [@moon2015]. So print the answer for every number, and look for the place where it settles.

Now set `effect = -0.5`. Whoever said zero before should say −0.5 now.

```python check
got = [slope(clean(y), clean(d)) for clean in ways.values()]
assert [round(g[0], 2) for g in got] == [-1.19, 0.28, -0.03], got
assert 10.5 < abs(got[0][0]/got[0][1]) < 11.5 and abs(got[2][0]) < got[2][1]
base = [storms(r) for r in range(1, 5)]
assert [round(b, 2) for b in base] == [0.32, 0.04, 0.03, 0.02], base
y = births - 0.5*d
again = slope(own(y, y.mean(0), d.mean(0)), own(d, y.mean(0), d.mean(0)))[0]
assert abs(again + 0.53) < 0.02 and abs(storms(3) + 0.47) < 0.02, (again, storms(3))
assert abs(slope(both(y), both(d))[0] + 1.69) < 0.01
y, draws = births, []
for seed in range(12):
    start[sixty] = np.random.default_rng(seed).integers(1985, 2005, 60)
    d = 1.0*(year >= start[:, None])
    two = slope(own(y, y.mean(0), d.mean(0)), own(d, y.mean(0), d.mean(0)))
    draws.append([slope(both(y), both(d))[0], two[0]/two[1]])
draws = np.array(draws)
assert draws[:, 0].max() < -1 and abs(draws[:, 1]).max() < 2.0, draws
for seed in range(8):
    start[sixty] = np.random.default_rng(seed).integers(1985, 2005, 60)
    d = 1.0*(year >= start[:, None])
    assert 0.16 < storms(1) < 0.41 and max(abs(storms(3)), abs(storms(4))) < 0.095
```

=== read | panel-factors-cell | Two ways to read an empty cell
skills: panel.matrix-completion, panel.common-shocks
minutes: 9
level: advanced

Every effect in this course is a difference between a number you have and a number you do not have. What would births have been without the programme? In a table of countries and years, that is an empty cell.

| | Before | After |
|---|---|---|
| The others | 6.0 | 4.5 |
| This country | 4.0 | ? |

Country and year effects fill it by adding: 4.0 + 4.5 − 6.0 = 2.5. One storm with own doses, and no levels, fills it by multiplying: 4.0 × 4.5/6.0 = 3.0. The three known numbers are the same. What differs is a belief about how countries resemble each other.

## From one cell to a corner

Now take many countries and many years. Put those without the programme on top, and the years before it on the left:

$$ {#eq:corner}
\begin{pmatrix} A & B \\ C & ? \end{pmatrix}
$$

There are two natural ways to fill the corner.

*By rows.* Which mix of the other countries looks like this one before the programme? Find the weights, and let the mix run on. This is the idea behind [synthetic control](/lab/experiments-discontinuities-synthetic-control/#design-synthetic-ghost).

*By columns.* How do the later years follow from the earlier ones? Learn it from the other countries by regression, and apply it to this country's own past. This is a forecast.

One asks the neighbours, the other asks the past. For years they counted as different schools.

::: statement One corner, two readings
Let $A^+$ be the pseudo-inverse of $A$. The rows of $CA^+$ are the smallest least-squares weights on the other countries. The columns of $A^+B$ are the smallest least-squares coefficients on the earlier years. Then

$$ {#eq:readings}
(C A^+)\,B \;=\; C\,(A^+ B),
$$

so both readings fill in the same numbers. If the complete table has rank $r$, and $A$ has rank $r$ as well, these numbers are the true ones.
:::

::: proof Move the brackets
The first part is only that: in a product of matrices the brackets may be moved.

For the second, let $D$ be the true corner. $A$ alone has rank $r$, and the whole table has no more. So the rows of $(A\;B)$ span all rows of the table, and there is a matrix $W$ with $C = WA$ and $D = WB$. In the same way the columns of $A$ span those of $B$, so $B = AG$ for some $G$. A pseudo-inverse satisfies $AA^+A = A$. Hence

$$
C A^+ B = W A A^+ A\,G = W A\,G = W B = D.
$$
:::

A table has rank $r$ when $r$ storms, with a dose for every country, explain all of it. A level counts as a storm that never changes. So the second part says this. Let all storms have been blowing before the programme, let each have left its trace in the others, and let nothing else disturb the table. Then the corner can be filled without error. Real tables are disturbed, and that is why the next lesson keeps score.

::: example Turkey, 2010
Hide what is known about Turkey after 1999. Fill 2010 from its last ten years with 187 weights on other countries: 2.14 births. Fill it with ten coefficients on the years: 2.14, the same to the twelfth digit. In truth it was 2.10. Country and year effects say 2.75.
:::

Shen, Ding, Sekhon and Yu found in 2023 that for several standard estimators the two schools give "algebraically equivalent point estimates" [@shen2023]. Their second finding matters as much. The standard errors differ, because one school thinks of chance in the years and the other of chance in the countries.

::: pitfall A perfect past
With 148 countries and forty early years there are more weights than years. The mix then reproduces the past exactly, and that means nothing. In the next lesson such a fill promises Romania seventeen births a woman. And the equality ends when the weights are restricted. A synthetic control wants them positive and adding up to one, which makes it a third answer.
:::

::: practice Before you believe a filled cell
- Say how it was filled: added, multiplied, mixed from countries, or forecast from years.
- Hide years that you know, as many as the gap is long, and score the same fill there.
- Say where chance comes from, countries or years, before you print a standard error.
:::

```python check
import numpy as np
import statsmodels.api as sm
assert 4.0 + 4.5 - 6.0 == 2.5 and 4.0*4.5/6.0 == 3.0
f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
year = [str(t) for t in range(1960, 2012)]
f = f.dropna(subset=year)
y, name = f[year].to_numpy(float), f["Country Name"].to_list()
i = name.index("Turkey")
rest = np.delete(np.arange(len(y)), i)
A, B, C, D = y[rest, 30:40], y[rest, 40:], y[[i], 30:40], y[i, 40:]
rows, cols = (C @ np.linalg.pinv(A)) @ B, C @ (np.linalg.pinv(A) @ B)
assert abs(rows - cols).max() < 1e-12 and len(rest) == 187
assert (round(rows[0, 10], 2), round(D[10], 2)) == (2.14, 2.10)
two = y[i, :40].mean() + B.mean(0) - y[rest, :40].mean()
assert round(two[10], 2) == 2.75
rng = np.random.default_rng(1)
low = rng.normal(size=(9, 2)) @ rng.normal(size=(2, 7))
fill = low[6:, :4] @ np.linalg.pinv(low[:6, :4]) @ low[:6, 4:]
assert np.allclose(fill, low[6:, 4:])
```

=== code | panel-factors-contest | Hide what you know, and keep score
skills: panel.matrix-completion
minutes: 10
level: advanced

Which fill should you trust? Take forty countries whose births you know, and hide the years from 2000 on. Fill them in every way you can think of, and look at the truth.

One of the lines below is "no change": births stay where they were in the last known year. Before you run it, guess how many of the clever fills will lose to it.

```python
import numpy as np
import statsmodels.api as sm

f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
y = f[[str(t) for t in range(1960, 2012)]].dropna().to_numpy(float)
cut = 40  # known years: 1960 to 1999. Then try 25

def corner(A, B, C, years=0, hold=0.0):
    # a forecast from the last years (0: from all of them)
    A, C = A[:, -years:], C[:, -years:]
    if hold == 0:
        return C @ np.linalg.pinv(A) @ B
    held = A.T @ A + hold*np.eye(A.shape[1])
    return C @ np.linalg.solve(held, A.T @ B)

def storms(A, B, C, r):
    # the same corner, with only the r largest paths of A
    U, s, V = np.linalg.svd(A, full_matrices=False)
    return C @ (V[:r].T/s[:r]) @ U[:, :r].T @ B

def contest(seed):
    hidden = np.random.default_rng(seed).permutation(len(y))[:40]
    seen, truth = np.delete(y, hidden, 0), y[hidden, cut:]
    A, B, C = seen[:, :cut], seen[:, cut:], y[hidden, :cut]
    fills = {
        "country and year effects":
            C.mean(1, keepdims=True) + B.mean(0) - A.mean(),
        "no change": C[:, -1:],
        "the others' change":
            C[:, -1:] + (B - A[:, -1:]).mean(0),
        "one storm, own doses": storms(A, B, C, 1),
        "three storms, own doses": storms(A, B, C, 3),
        "all known years, set free": corner(A, B, C),
        "all known years, held back": corner(A, B, C, hold=0.1),
        "the last three years": corner(A, B, C, years=3)}
    # one number a country: how far off it is over the hidden years
    return {name: np.sqrt(((fill - truth)**2).mean(1))
            for name, fill in fills.items()}

draws = [contest(seed) for seed in range(10)]
print("births per woman, ten draws     all   usual   worst")
for name in draws[0]:
    miss = np.array([draw[name] for draw in draws])
    score = np.sqrt((miss**2).mean(1)).mean()
    print(f"{name:27}{score:8.2f}{np.median(miss):8.2f}{miss.max():8.2f}")
```

The first column is the typical miss over all cells. Three of the seven lose to "no change" there. Country and year effects miss by a whole birth, twice as much. They start from an average of forty years, and births have not been there for a long time. One storm hardly does better.

The two best lines show restraint. One uses the last three years only. The other uses all forty, with a small penalty that holds the coefficients back. Neither number was fished for: with two years or twenty, or with a penalty of 0.01 or 0.3, the miss stays between 0.21 and 0.24.

Now compare the forty years set free with the same forty held back, in the last two columns. For the usual country they are equally good, 0.13 both. The worst country makes the difference. In the first draw the free coefficients promise Romania 16.9 births a woman in 2011. It had 1.25. Romania's past holds a leap that no other country had: from 1.9 births to 3.7 within one year, [when abortion was outlawed](/lab/difference-in-differences/#did-2x2-02). Coefficients that never met such a leap can do anything with it. **Restraint is not there for the usual case. It is insurance against the odd one.**

Then set `cut = 25`, which hides 1985 to 2011. "No change" falls to the last place, and even the best fill misses by 0.59. The ranking belongs to the length of the gap. So score gaps as long as the one you have.

```python check
def scores(draws):
    got = {k: np.array([w[k] for w in draws]) for k in draws[0]}
    return [round(np.sqrt((m**2).mean(1)).mean(), 2) for m in got.values()], got
means, got = scores(draws)
assert means == [0.97, 0.45, 0.35, 0.87, 0.42, 0.81, 0.22, 0.22], means
free, held = got["all known years, set free"], got["all known years, held back"]
assert round(np.median(free), 2) == round(np.median(held), 2) == 0.13
assert round(free.max(), 1) == 10.2 and held.max() < 1.05
names = f.dropna(subset=[str(t) for t in range(1960, 2012)])["Country Name"]
i = list(names).index("Romania")
hidden = np.random.default_rng(0).permutation(len(y))[:40]
assert hidden[free[0].argmax()] == i
seen = np.delete(y, hidden, 0)
A, B = seen[:, :cut], seen[:, cut:]
assert round((y[i, :cut] @ np.linalg.pinv(A) @ B)[-1], 1) == 16.9
assert (round(y[i, -1], 2), round(y[i, 6], 1), round(y[i, 7], 1)) == (1.25, 1.9, 3.7)
def typical(**how):
    out = []
    for seed in range(10):
        hidden = np.random.default_rng(seed).permutation(len(y))[:40]
        seen, truth = np.delete(y, hidden, 0), y[hidden, cut:]
        fill = corner(seen[:, :cut], seen[:, cut:], y[hidden, :cut], **how)
        out.append(np.sqrt(((fill - truth)**2).mean()))
    return np.mean(out)
near = [typical(years=k) for k in (2, 5, 10, 20)] + [typical(hold=h) for h in (0.01, 0.3)]
assert 0.205 < min(near) and max(near) < 0.245, near
cut = 25
far = scores([contest(seed) for seed in range(10)])[0]
assert max(far) == far[1] and min(far) == far[7] == 0.59, far
```

=== read | panel-factors-holes | Holes everywhere
skills: panel.matrix-completion
minutes: 9
level: advanced

Programmes start in different years. Surveys skip a year. Firms vanish and come back. Then the missing cells form no corner, and there is no $A$ to invert.

What remains is an idea. A table that is ruled by a few storms is *simple*: every row is a mix of a few paths. So among all tables that fit the cells you see, prefer a simple one.

To count the storms is the obvious measure of simplicity, and a hopeless one to work with, because a count jumps. A better-behaved relative is the sum of the singular values. The [lasso](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) does the same when it replaces the number of coefficients by the sum of their sizes. So choose the table $L$ that makes

$$ {#eq:complete}
\frac12 \sum_{\text{seen}} (y_{it} - L_{it})^2 + \lambda \sum_k s_k(L)
$$

as small as possible, where $s_k(L)$ are the singular values of $L$. Candès and Recht proved in 2009 that this idea recovers most tables of low rank without error, from what seems far too few cells [@candes2009]. In their proof, chance alone decides which cells you see. Athey and four co-authors brought the idea to programmes in 2021, where the holes are anything but scattered [@athey2021]. They keep the country and year effects out of the penalty, and report that this makes the fills much better.

If no cell is missing, the answer can be written down.

::: statement Take λ from every singular value
Let $M = \sum_k \sigma_k u_k v_k'$ be a table with singular values $\sigma_k$. The table $L$ with the smallest $\frac12\sum_{it}(M_{it} - L_{it})^2 + \lambda\sum_k s_k(L)$ is

$$ {#eq:shrink}
L = \sum_k \max(\sigma_k - \lambda,\, 0)\; u_k v_k'.
$$
:::

::: proof One parabola for each singular value
Write $\lVert M \rVert^2$ for the sum of all squares in a table. Then

$$
\tfrac12\lVert M - L\rVert^2 = \tfrac12\sum_k \sigma_k^2 - \sum_{it} M_{it}L_{it} + \tfrac12\sum_k s_k^2.
$$

Von Neumann's inequality says that $\sum_{it} M_{it}L_{it}$ is at most $\sum_k \sigma_k s_k$. So the whole criterion is at least

$$
\sum_k \Big[\tfrac12(\sigma_k - s_k)^2 + \lambda s_k\Big].
$$

Each bracket is a parabola in $s_k \ge 0$, lowest at $\max(\sigma_k - \lambda, 0)$. The table [eq:shrink] has these singular values. It shares its directions with $M$, so von Neumann's inequality holds with equality, and the bound is reached.
:::

With holes, repeat this. Fill the holes with your present guess, shrink, put the seen cells back, and start again.

::: aside Why a round never makes things worse
Fill the holes with the old guess. The criterion of the full table is then [eq:complete] plus the squares over the holes, and those are zero at the old guess. The new table has the smallest full criterion. So it is no worse than the old one in the full criterion, and therefore in [eq:complete] as well.
:::

::: example By hand
A table with the singular values 5, 2 and 0.6 becomes one with 4, 1 and 0 when $\lambda = 1$. One storm is gone and the others are weaker. With $\lambda = 2$ only one storm is left, with 3.
:::

::: pitfall A score that flatters
How do you choose $\lambda$? You hide cells that you know and score the fill. In the table of births, 480 cells hidden *anywhere* are missed by 0.06 with $\lambda = 1$. Hide the last twelve years of forty countries instead, 480 cells again, and the same fill misses by 0.47. A lonely hole has neighbours on both sides. The end of a row has not. A programme that starts and stays empties the ends of rows.
:::

::: practice Completing a table
- Take out unit and year effects without shrinking them.
- Choose $\lambda$ on hidden cells that have the shape of your real gaps.
- Shrinking pulls every fill towards the two-way answer. An effect that you compute from it keeps part of that bias.
- No standard error comes with the fill. Hide the same cells in units without a programme, and report how far off you are there.
:::

```python check
import numpy as np
import statsmodels.api as sm
def shrink(M, lam):
    U, s, V = np.linalg.svd(M, full_matrices=False)
    return (U*np.maximum(s - lam, 0)) @ V
assert [max(s - 1, 0) for s in (5, 2, 0.6)] == [4, 1, 0]
assert [max(s - 2, 0) for s in (5, 2, 0.6)] == [3, 0, 0]
rng = np.random.default_rng(1)
M = rng.normal(size=(7, 5))
def loss(L, lam=0.8):
    return ((M - L)**2).sum()/2 + lam*np.linalg.svd(L, compute_uv=False).sum()
best = shrink(M, 0.8)
near = [loss(best + 0.05*rng.normal(size=M.shape)) for _ in range(300)]
assert min(near) > loss(best)
f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
y = f[[str(t) for t in range(1960, 2012)]].dropna().to_numpy(float)
both = lambda a: a.mean(1, keepdims=True) + a.mean(0) - a.mean()
def miss(seen, rounds):
    full = np.where(seen, y, (y*seen).sum(0)/seen.sum(0))
    for _ in range(rounds):
        level = both(full)
        full = np.where(seen, y, level + shrink(full - level, 1.0))
    return np.sqrt(((full - y)[~seen]**2).mean())
rng = np.random.default_rng(3)
ends, anywhere = np.ones(y.shape, bool), np.ones(y.size, bool)
ends[rng.choice(len(y), 40, replace=False), 40:] = False
anywhere[rng.choice(y.size, 480, replace=False)] = False
got = miss(anywhere.reshape(y.shape), 30), miss(ends, 120)
assert (~ends).sum() == 480 and abs(got[0] - 0.06) < 0.005, got
assert abs(got[1] - 0.47) < 0.01, got
```

=== codechallenge | panel-factors-shrink | Half of the table is lost
skills: panel.matrix-completion
minutes: 13
level: advanced

A clerk has spilled coffee on the table of births. It has 188 countries and one number every five years, from 1960 to 2010. Half of the cells cannot be read, all over the place. Bring them back.

Write `shrink`, which takes `lam` from every singular value and stops at zero. Then finish the loop in `complete`. The guess for all cells is the country and year effects of the present table, plus what is left of the rest after shrinking.

```python starter
import numpy as np
import statsmodels.api as sm

f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
y = f[[str(t) for t in range(1960, 2012)]].dropna().to_numpy(float)
y = y[:, :51:5]  # 1960, 1965, ... 2010
seen = np.random.default_rng(2).random(y.shape) > 0.5
torn = np.where(seen, y, np.nan)

def both(a):
    return a.mean(1, keepdims=True) + a.mean(0) - a.mean()

def shrink(M, lam):
    U, s, V = np.linalg.svd(M, full_matrices=False)
    return ...

def complete(table, seen, lam, rounds=200):
    full = np.where(seen, table, table[seen].mean())
    for _ in range(rounds):
        level = both(full)
        guess = level  # and what is left of the rest?
        full = np.where(seen, table, guess)
    return full

filled = complete(torn, seen, 1.0)
```

```python tests
M = np.outer([3, 4, 0], [1, 0]) + np.outer([0, 0, 2], [0, 1])
want = np.outer([2.4, 3.2, 0], [1, 0]) + np.outer([0, 0, 1], [0, 1])
assert shrink(M, 1.0) is not ..., "return U times the new values times V"
assert np.allclose(shrink(M, 1.0), want), "5 and 2 should become 4 and 1"
gone = np.allclose(shrink(M, 9.0), 0)
assert gone, "a singular value never falls below zero"
assert np.isfinite(filled).all(), "fill every hole with the guess"
assert np.allclose(filled[seen], y[seen]), "leave the seen cells alone"
def miss(fill):
    return np.sqrt(((fill - y)[~seen]**2).mean())
step = np.arange(11)
line = np.array([np.interp(step, step[s], row[s])
                 for s, row in zip(seen, y)])
assert miss(filled) < 0.45, "guess = level + the shrunken rest"
print("typical error in the lost cells, births per woman")
print(f"country and year effects     {miss(complete(torn, seen, 1e6)):.2f}")
print(f"a straight line in the gaps  {miss(line):.2f}")
for lam in (10.0, 3.0, 1.0):
    error = miss(complete(torn, seen, lam))
    print(f"shrinking by {lam:<4.0f}            {error:.2f}")
```

```python solution
import numpy as np
import statsmodels.api as sm

f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
y = f[[str(t) for t in range(1960, 2012)]].dropna().to_numpy(float)
y = y[:, :51:5]
seen = np.random.default_rng(2).random(y.shape) > 0.5
torn = np.where(seen, y, np.nan)

def both(a):
    return a.mean(1, keepdims=True) + a.mean(0) - a.mean()

def shrink(M, lam):
    U, s, V = np.linalg.svd(M, full_matrices=False)
    return (U*np.maximum(s - lam, 0)) @ V

def complete(table, seen, lam, rounds=200):
    full = np.where(seen, table, table[seen].mean())
    for _ in range(rounds):
        level = both(full)
        guess = level + shrink(full - level, lam)
        full = np.where(seen, table, guess)
    return full

filled = complete(torn, seen, 1.0)
```

hint: `np.maximum(s - lam, 0)` gives the new singular values.
hint: `U*new` scales the columns of `U`, and `(U*new) @ V` puts the table together again.
hint: In the loop, `guess = level + shrink(full - level, lam)`.
success: Half a table came back, better than a ruler could do it, and you never said what the storms were.

=== numeric | panel-factors-signs | Four numbers, two signs
skills: panel.common-shocks
minutes: 4
level: advanced

Some states ran a campaign against smoking. Packs a month per adult, invented numbers:

| | Before | After |
|---|---|---|
| Other states | 8.0 | 6.0 |
| Campaign states | 5.0 | 3.5 |

Difference in differences says that the campaign *raised* smoking by 0.5. Suppose instead that one storm hit everybody, each state had its own dose, and there were no levels. What is the effect of the campaign then?

answer: -0.25
tol: 0.02
hint: Under this belief the campaign states fall by the same share as the others.
explain: The others kept three quarters, so the campaign states would have kept 3.75 of 5.0. They have 3.5, which is 0.25 less. The numbers are the same and the sign is not. The belief about the empty cell decides it.

```python check
answer = 3.5 - 5.0*6.0/8.0
assert (3.5 - 5.0) - (6.0 - 8.0) == 0.5
```

=== quiz | panel-factors-switch | A programme or a storm?
skills: panel.common-shocks
minutes: 3
level: advanced

The regions that will get a programme may soon be hit by a storm of their own. Which plan lets you tell the two apart?

- [ ] All start in 2010, and each region gets its own slope on the average. :: Slopes remove what the average has seen. A storm of these regions alone and a common start look the same.
- [ ] All start in 2010, and you fit three storms instead of one. :: A common start is itself a path with a dose. The third storm may well be the programme.
- [ ] All start in 2010, in twice as many regions. :: The same jump becomes sharper. Its cause does not.
- [x] Each region starts in a year of its own, drawn by lot. :: A storm comes for all of them at once. The programme comes at each region's own date.
hint: What can a programme do that a storm never does?
explain: A storm has one path for everybody. Once the dates differ by lot, no single path with doses can imitate the programme.

=== multi | panel-factors-table | Where the answer settles
skills: panel.common-shocks
minutes: 6
level: advanced

Zones with lower taxes opened in some of 96 regions, at different dates. Invented results for unemployment, in points, with errors clustered by region:

| Model | Effect | Error |
|---|---|---|
| Region and year effects | −1.10 | 0.25 |
| 1 storm, own doses | −0.62 | 0.21 |
| 2 storms | −0.15 | 0.17 |
| 3 storms | −0.12 | 0.17 |
| 4 storms | −0.13 | 0.18 |

Which conclusions does the table support? Choose every one.

- [x] Zone regions had other doses of the common shocks than the rest. :: With equal doses the own doses would have changed little.
- [ ] The effect is −0.62, in the middle of the five answers. :: The answer is still moving there. One storm is too few.
- [x] Two storms are enough to describe the common shocks here. :: From two on neither the effect nor its error changes much.
- [ ] Four storms are too many, so the last line must be left out. :: Its answer agrees with the two before it. That is reassuring, and belongs in the table.
- [ ] The zones have no effect on unemployment. :: The interval holds zero. It also holds falls that would matter.
- [x] A fall of 0.4 points is still possible. :: Two errors of 0.17 on either side of −0.15 reach from −0.49 to 0.19.
hint: Look for the line from which the answer stops moving. Then look at its error.
explain: Print all the lines, say where the answer settles, and report the interval you find there. Gobillon and Magnac, who study a French policy of this kind, show that difference in differences is "generically biased" when regions have doses of their own [@gobillon2016].

=== case | panel-factors-china | China, 1980: one empty row
skills: panel.matrix-completion, panel.common-shocks
minutes: 9
level: advanced

In 1979 China began to limit couples to one child. What would births have been without that rule? The years from 1980 are an empty row in the table of 188 countries. Here are five ways to fill it, all computed for this page. The gap is what happened less the fill, averaged over 1980 to 2011.

| Births per woman | 1980 | 1995 | 2010 | Gap |
|---|---|---|---|---|
| What happened | 2.71 | 1.75 | 1.65 | |
| Country and year effects | 4.47 | 3.48 | 2.80 | −1.48 |
| China's own slope on the average | 2.87 | −0.94 | −3.57 | 2.81 |
| China in 1979, plus the others' change | 2.76 | 1.78 | 1.10 | 0.22 |
| Regression on its last ten years | 2.66 | 1.49 | 1.31 | 0.41 |
| Thailand 64 %, Cuba 20 %, Costa Rica 16 % | 3.12 | 1.96 | 1.51 | −0.01 |

step: In 1979 China had 2.81 births per woman. Which fills can you strike out by looking at them alone?
- [ ] The last two: they use only a part of the data. :: Using little is no fault. They start near 2.81 and stay in a range that people live in.
- [ ] The three with a positive gap: a ban cannot raise births. :: That would choose the method by its answer.
- [x] The first two: these paths cannot be China's. :: One jumps by 1.7 births within a year, because it starts from an average of twenty years. The other falls below zero, because it stretches a steep line far beyond the data.
explain: A fill has to be a possible history of the country. Always print its path, not only the gap.

step: What do the other three say together?
- [x] Births after 1980 went about where similar histories went. :: The gaps are 0.22, 0.41 and −0.01, less than half a child on average.
- [ ] The rule raised births by 0.2 children, the average of the three. :: They answer with different beliefs. Their average has none.
- [ ] The rule cut births by about 1.5 children in the end. :: That is the line you have just struck out.
explain: Births had already fallen from 5.76 to 2.81 before 1980. The fills start from there and expect the fall to go on. In a single year the distance can be larger: in 1988 the regression misses by 0.9.

step: So did birth policy do little in China?
- [ ] Yes. Three methods agree. :: They agree about one question: what the rule of 1979 added to a fall that was under way.
- [x] The table cannot say. :: An earlier campaign belongs to the past that the fills start from. And whatever the countries in the mix did about births is in the fill as well.
- [ ] No. A rule that harsh must have had an effect. :: That is a belief. The table does not contain it.
explain: This is a live dispute. With a synthetic China, one study finds that the campaign of 1973 "played a critical role", and that the rule of 1979 was "much less significant" [@gietelbasten2019]. Daniel Goodkind answers that their choices of what to compare were subjective, which "leads to an underestimation of the impact of birth planning" [@goodkind2019]. No estimator settles it. What decides is the year in which the row becomes empty, and who is allowed to stand beside it.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import nnls
f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
year = [str(t) for t in range(1960, 2012)]
f = f.dropna(subset=year)
y, name = f[year].to_numpy(float), f["Country Name"].to_list()
i = name.index("China")
rest = np.delete(np.arange(len(y)), i)
A, B, past, real = y[rest, :20], y[rest, 20:], y[i, :20], y[i, 20:]
assert (round(past[0], 2), round(past[-1], 2)) == (5.76, 2.81)
b, a = np.polyfit(A.mean(0), past, 1)
pull = np.vstack([A.T - past[:, None], np.ones(len(A))])
w = nnls(pull, np.append(np.zeros(20), 1))[0]
w = w/w.sum()
mix = {name[rest[j]]: round(100*w[j]) for j in np.argsort(-w)[:3]}
assert mix == {"Thailand": 64, "Cuba": 20, "Costa Rica": 16}, mix
fills = [past.mean() + B.mean(0) - A.mean(), a + b*B.mean(0),
         past[-1] + (B - A[:, -1:]).mean(0),
         past[-10:] @ np.linalg.pinv(A[:, -10:]) @ B, w @ B]
assert abs(real - fills[3]).argmax() == 8 and round(real[8] - fills[3][8], 1) == 0.9
told = [[2.71, 1.75, 1.65, 0.0], [4.47, 3.48, 2.80, -1.48],
        [2.87, -0.94, -3.57, 2.81], [2.76, 1.78, 1.10, 0.22],
        [2.66, 1.49, 1.31, 0.41], [3.12, 1.96, 1.51, -0.01]]
for row, line in zip([real] + fills, told):
    got = [row[0], row[15], row[30], (real - row).mean()]
    assert np.allclose(got, line, atol=0.0051), (got, line)
```
