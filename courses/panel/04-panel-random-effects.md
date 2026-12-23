---
course: panel
module: panel-random-effects
title: 4 · Random effects, and how to choose
summary: Keep a part of each unit's average and the comparison between units has a say again. How large that say is, when it is safe, and why testing first and choosing after is not.
---

=== read | panel-random-effects-01 | Take away only part of the average
skills: panel.random-effects
minutes: 9
level: advanced
figure: panel/dial

Fixed effects throw away everything that lies between the units. In Grunfeld's table that is 69 % of the variation of plant. For the schooling of adults it is nearly all. Is all of it poison?

It is not, if the levels have nothing to do with $x$. Then the between slope measures the same $\beta$, only with more noise. Throwing it away would be waste. So keep some of it. How much?

The two comparisons are not equally noisy. The average of a unit carries the unit's level $\alpha_i$, and no number of years makes that go away. The departures carry only $\varepsilon_{it}$. A good mixture listens to each comparison as much as it is precise.

::: statement Random effects
Let $y_{it} = c + \beta x_{it} + \alpha_i + \varepsilon_{it}$. Given $x$ in all periods, let the $\alpha_i$ have mean zero and variance $\sigma_\alpha^2$. Let the $\varepsilon_{it}$ have mean zero and variance $\sigma^2$, and let no two of these numbers be correlated. Write

$$ {#eq:keep}
\kappa = \sqrt{\frac{\sigma^2}{\sigma^2 + T\sigma_\alpha^2}}\,.
$$

(a) With both variances known, the best linear unbiased estimator of $\beta$ is least squares of $y_{it} - (1-\kappa)\,\bar y_i$ on a constant and $x_{it} - (1-\kappa)\,\bar x_i$.

(b) It is a mixture of the two slopes of module 1,

$$ {#eq:say}
b_{RE} = w\,b_B + (1-w)\,b_W, \qquad w = \frac{\kappa^2 S_B}{\kappa^2 S_B + S_W}.
$$

As in module 2, $S_B = T\sum_i(\bar x_i - \bar x)^2$ and $S_W = \sum_{i,t}(x_{it} - \bar x_i)^2$ are the between and the within part of the variation of $x$.
:::

So $\kappa$ is the share of each average that *stays*. Keep all of it and you have the pooled slope. Keep nothing and you have fixed effects. Random effects stand somewhere between, at a place that the two variances choose.

::: proof The square root of a covariance matrix
The error of a row is $\alpha_i + \varepsilon_{it}$. Let $J$ be the $T \times T$ matrix that replaces every number of a unit by the unit's average. The errors of one unit have covariance matrix

$$
\Omega = \sigma^2 I + T\sigma_\alpha^2 J = \sigma^2 (I - J) + (\sigma^2 + T\sigma_\alpha^2)\, J.
$$

$J$ and $I - J$ are projections at right angles, so a power of $\Omega$ acts on each part alone:

$$
\sigma\,\Omega^{-1/2} = (I - J) + \kappa J = I - (1-\kappa) J.
$$

Multiply the rows of each unit by it. That subtracts the share $1-\kappa$ of every average. The new errors are uncorrelated and have one variance, so least squares on the new rows is best, by the theorem of Gauss and Markov. This is (a).

The new rows have the old departures, and averages that are $\kappa$ times the old ones. In sums of squares and products the averages therefore count $\kappa^2$ times: the slope is $(S_W b_W + \kappa^2 S_B b_B)/(S_W + \kappa^2 S_B)$. This is (b).
:::

The weights are the two precisions. The between slope has variance $V_B = (\sigma^2 + T\sigma_\alpha^2)/S_B$ and the within slope $V_W = \sigma^2/S_W$. So $\kappa^2 S_B$ and $S_W$ are $\sigma^2/V_B$ and $\sigma^2/V_W$.

## What five per cent can do

In the picture beside this lesson $\kappa$ is 0.23. Random effects keep 23 % of each average. Variation between the firms then counts with $\kappa^2$, which is 5 %, against variation inside them. That sounds harmless.

But between these firms there is eighteen times as much variation of $x$ as inside them. Five per cent of that is still nearly as much as all that moves inside. So the between slope ends up with half of the say. It is −0.52, the within slope is +0.73, and random effects report +0.11. The truth is 0.70. The 95 % interval runs from 0.02 to 0.20: narrow, and nowhere near.

::: pitfall Efficient about the wrong number
By the formulas of their own model, random effects always have the smaller standard error of the two. That is what "efficient" means, and it is worth something only *if the levels are unrelated to* $x$. If they are not, a small standard error is a tight circle around the wrong point.
:::

::: aside How good is one hospital?
The same $\kappa$ answers another question. The best guess of a unit's level is not the average residual of its rows, but the share $1-\kappa^2$ of it. Here $T$ is its own number of rows. With $\sigma_\alpha = \sigma$ the share is three quarters for three rows, and 97 % for thirty. Rank hospitals without this step, and those with the fewest rows crowd both ends of the list. [Bayesian econometrics](/lab/bayesian-econometrics/#bayes-hierarchy-table) takes it from there.
:::

::: practice Print two more numbers
- Next to a random-effects slope, print $\kappa$ and the say $w$ of the between slope.
- With $w$ near zero, random effects are fixed effects under another name, and the choice does not matter. With $w$ near one half, you lean on the assumption with all your weight.
- $\kappa$ falls as the years grow. With $\sigma_\alpha = \sigma$ it is 0.50 for three years and 0.14 for fifty. In a long panel the quarrel ends by itself.
:::

```python check
import numpy as np
x = """1.520 2.151 1.097 2.660 1.583 2.450 0.499 1.611 3.438 1.343 1.861 2.110
3.986 3.170 3.371 3.299 3.014 2.929 3.344 2.402 3.793 4.418 3.533 2.373
4.406 4.893 3.918 4.716 3.410 4.526 3.000 2.772 4.900 3.791 3.709 4.209
5.707 4.964 5.506 5.455 5.234 4.624 4.899 4.790 5.860 5.054 4.693 6.089
6.320 5.791 6.096 6.564 6.495 6.114 6.661 6.254 6.389 7.291 6.280 6.823
7.976 7.319 6.903 7.817 7.598 7.898 6.864 7.876 8.049 8.218 7.658 8.975
8.546 8.272 7.023 7.942 7.556 8.545 7.790 8.194 9.078 8.455 8.120 9.010
9.845 8.923 10.244 11.258 9.840 8.781 9.420 9.458 10.535 9.207 9.365 9.714"""
y = """10.775 11.449 10.618 11.407 10.789 11.271 9.712 10.312 12.008 10.356
11.283 11.000 10.229 9.523 10.395 10.430 10.337 10.026 10.538 10.118 10.385
11.182 10.619 9.645 10.661 11.014 9.604 10.270 9.996 10.976 9.599 9.056
11.407 10.402 10.267 10.244 10.662 9.622 10.581 10.183 9.415 9.606 9.634
9.825 10.025 9.426 9.818 10.237 8.496 7.208 8.091 8.581 8.340 8.476 8.311
7.543 8.040 8.920 7.939 8.425 7.683 7.304 7.512 8.108 7.112 7.413 7.532
7.564 8.027 7.814 7.630 8.344 8.287 8.461 7.013 8.635 7.610 9.049 8.507
8.192 8.768 8.676 9.030 8.754 7.127 6.117 7.473 8.425 7.584 6.017 7.263
5.304 7.804 6.983 6.882 6.476"""
x, y = (np.array(v.split(), float).reshape(8, 12) for v in (x, y))
n, T = x.shape
own = lambda a: a - a.mean(1, keepdims=True)
xw, yw = own(x), own(y)
xb, yb = x.mean(1) - x.mean(), y.mean(1) - y.mean()
SW, SB = (xw**2).sum(), T*(xb**2).sum()
bW, bB = (xw*yw).sum()/SW, T*(xb*yb).sum()/SB
s2 = ((yw - bW*xw)**2).sum()/(n*T - n - 1)
s1 = T*((yb - bB*xb)**2).sum()/(n - 2)
keep = np.sqrt(s2/s1)
w = keep**2*SB/(keep**2*SB + SW)
b, se = w*bB + (1 - w)*bW, np.sqrt(s2/(keep**2*SB + SW))
assert (round(bB, 2), round(bW, 2), round(b, 2)) == (-0.52, 0.73, 0.11)
assert (round(keep, 2), round(keep**2, 2), round(SB/SW)) == (0.23, 0.05, 18)
assert abs(w - 0.5) < 0.01
assert (round(b - 1.96*se, 2), round(b + 1.96*se, 2)) == (0.02, 0.20)
assert (round((1/(1 + 3))**0.5, 2), round((1/(1 + 50))**0.5, 2)) == (0.50, 0.14)
# the level of a unit, guessed from the average of its three rows
z = np.random.default_rng(2).normal(size=(2, 200000))
mean = z[0] + z[1]/3**0.5
assert abs((z[0]*mean).sum()/(mean**2).sum() - 0.75) < 0.01 and round(1 - 1/31, 2) == 0.97
```

=== code | panel-random-effects-02 | Random effects by hand, twice
skills: panel.random-effects
minutes: 9
level: advanced

Back to the eleven firms and to logarithms. Investment on plant, then investment on market value. The code measures the noise inside the firms and the noise of their averages. The two give $\kappa$, and $\kappa$ gives the say of the between slope.

For one of the two regressors random effects will change nothing. For the other they buy a little precision. Which is which?

```python
import numpy as np
import statsmodels.api as sm
import statsmodels.formula.api as smf

g = sm.datasets.grunfeld.load_pandas().data
g = g.sort_values(["firm", "year"])
n, T = 11, 20
table = lambda name: np.log(g[name].to_numpy()).reshape(n, T)
y = table("invest")

def random_effects(x, y):
    xw = x - x.mean(1, keepdims=True)
    yw = y - y.mean(1, keepdims=True)
    xb, yb = x.mean(1) - x.mean(), y.mean(1) - y.mean()
    SW, SB = (xw**2).sum(), T*(xb**2).sum()
    bW, bB = (xw*yw).sum()/SW, T*(xb*yb).sum()/SB
    # noise of one row inside a firm, and T times that of an average
    s2 = ((yw - bW*xw)**2).sum()/(n*T - n - 1)
    s1 = T*((yb - bB*xb)**2).sum()/(n - 2)
    keep = np.sqrt(s2/s1)
    w = keep**2*SB/(keep**2*SB + SW)
    return dict(keep=keep, w=w, within=(bW, np.sqrt(s2/SW)),
                between=(bB, np.sqrt(s1/SB)),
                random=(w*bB + (1 - w)*bW,
                        np.sqrt(s2/(keep**2*SB + SW))))

for name in ("capital", "value"):
    r = random_effects(table(name), y)
    print(f"investment on {name}")
    print(f"  keeps {r['keep']:.0%} of each average, "
          f"so {r['w']:.0%} of the say is between firms")
    for kind in ("between", "within", "random"):
        b, se = r[kind]
        print(f"  {kind:8} {b:.3f}  (se {se:.3f})")
    # the same model by restricted maximum likelihood
    d = g.assign(y=np.log(g["invest"]), x=np.log(g[name]))
    fit = smf.mixedlm("y ~ x", d, groups=d["firm"]).fit()
    print(f"  mixedlm  {fit.params['x']:.3f}  (se {fit.bse['x']:.3f})")
```

On plant, random effects are fixed effects with another name: the between slope has 1 % of the say. The levels of the firms differ so much, and stay so long, that their averages are worth little.

On market value the say is 25 %, because market values differ enormously between firms. The standard error falls from 0.093 to 0.080. That is the whole gain. It is paid for with an assumption, and the next lesson puts the assumption to the test.

```python check
a, b = (random_effects(table(v), y) for v in ("capital", "value"))
r3 = lambda t: tuple(round(v, 3) for v in t)
assert (round(a["keep"], 2), round(a["w"], 2)) == (0.07, 0.01)
assert (round(b["keep"], 2), round(b["w"], 2)) == (0.12, 0.25)
assert (r3(a["within"]), r3(a["random"])) == ((0.337, 0.027), (0.343, 0.027))
assert (r3(b["within"]), r3(b["random"])) == ((0.910, 0.093), (0.933, 0.080))
```

=== code | panel-random-effects-03 | One more column
skills: panel.hausman, panel.random-effects
minutes: 9
level: advanced

In 1978 Yair Mundlak asked what happens if the unit's average stands in the regression as a variable of its own [@mundlak1978]. Then the levels may lean on $x$ as much as they like: the new column carries the lean.

Two worlds. The eleven firms, and forty firms from the simulated market of module 2, where advertising truly adds 0.70. Watch the slope of $x$ before and after the column comes in, to the fourth digit.

```python
import numpy as np
import statsmodels.api as sm

def noise(x, y):
    # the within slope, the noise inside units, and the share to keep
    n, T = x.shape
    xw = x - x.mean(1, keepdims=True)
    yw = y - y.mean(1, keepdims=True)
    b = (xw*yw).sum()/(xw**2).sum()
    s2 = ((yw - b*xw)**2).sum()/(n*T - n - 1)
    xb, yb = x.mean(1) - x.mean(), y.mean(1) - y.mean()
    c = (xb*yb).sum()/(xb**2).sum()
    s1 = T*((yb - c*xb)**2).sum()/(n - 2)
    return b, s2, np.sqrt(s2/s1)

def random_effects(y, columns, s2, keep):
    part = lambda a: (a - (1 - keep)*a.mean(1, keepdims=True)).ravel()
    X = np.column_stack([part(c) for c in columns])
    A = np.linalg.inv(X.T @ X)
    return A @ X.T @ part(y), np.sqrt(s2*np.diag(A))

g = sm.datasets.grunfeld.load_pandas().data
g = g.sort_values(["firm", "year"])
table = lambda name: np.log(g[name].to_numpy()).reshape(11, 20)

rng = np.random.default_rng(5)
usual = rng.uniform(1.5, 9.5, (40, 1))
level = 12.6 - 1.25*usual + 0.62*rng.normal(size=(40, 1))
ads = usual + 0.56*rng.normal(size=(40, 12))
sales = level + 0.70*ads + 0.34*rng.normal(size=(40, 12))

worlds = {"eleven firms": (table("capital"), table("invest")),
          "the market": (ads, sales)}
for title, (x, y) in worlds.items():
    within, s2, keep = noise(x, y)
    one = np.ones_like(x)
    average = one*x.mean(1, keepdims=True)
    plain, se0 = random_effects(y, [one, x], s2, keep)
    more, se = random_effects(y, [one, x, average], s2, keep)
    gap, v = within - plain[1], s2/((x - average)**2).sum()
    print(title)
    print(f"  random effects           {plain[1]:.4f}")
    print(f"  with the average added   {more[1]:.4f}")
    print(f"  fixed effects            {within:.4f}")
    print(f"  slope of the average {more[2]:.2f}, "
          f"t squared {(more[2]/se[2])**2:.2f}")
    print(f"  Hausman's statistic      {gap**2/(v - se0[1]**2):.2f}")
```

With the average in the regression, random effects *are* fixed effects, to the last digit. The levels no longer trouble $x$, because the new column has taken the trouble on itself.

And its slope is the gap between the two comparisons: 0.54 for the eleven firms, about −1.3 in the market. If that gap were zero, there would be no quarrel. So its $t$ ratio is a test. Its square is Hausman's statistic, to the last digit again. The next lesson shows why.

```python check
x, y = table("capital"), table("invest")
within, s2, keep = noise(x, y)
one = np.ones_like(x)
average = one*x.mean(1, keepdims=True)
more, se = random_effects(y, [one, x, average], s2, keep)
assert abs(more[1] - within) < 1e-10
assert (round(more[2], 2), round((more[2]/se[2])**2, 2)) == (0.54, 4.21)
one = np.ones_like(ads)
within, s2, keep = noise(ads, sales)
columns = [one, ads, one*ads.mean(1, keepdims=True)]
more, se = random_effects(sales, columns, s2, keep)
assert abs(more[1] - within) < 1e-10 and round(more[2], 1) == -1.3
```

=== read | panel-random-effects-04 | Hausman's question is a t test
skills: panel.hausman
minutes: 10
level: advanced

Which one, fixed or random? In 1978 Jerry Hausman proposed to let the data speak [@hausman1978]. If the levels are unrelated to $x$, both estimators aim at the same $\beta$, and they will differ only by noise. If the levels lean on $x$, random effects move away and fixed effects stay. So measure the gap, and compare it with its own standard error.

His statistic looks forbidding in textbooks. In a balanced panel it is an old friend.

::: statement Hausman's test and Mundlak's column
Take a balanced panel, one regressor, and the same $\kappa$ throughout.

(a) Put $\bar x_i$ beside $x_{it}$, in least squares or in random effects. The slope of $x_{it}$ is then exactly $b_W$, and the slope of $\bar x_i$ is exactly $b_B - b_W$.

(b) Let $V_W$, $V_B$ and $V_{RE}$ be the variances of the within, the between and the random-effects slope under the model of random effects. Then

$$ {#eq:hausman}
H = \frac{(b_W - b_{RE})^2}{V_W - V_{RE}} = \frac{(b_B - b_W)^2}{V_B + V_W} = t^2,
$$

where $t$ is the $t$ ratio of $\bar x_i$ in the random-effects regression.
:::

::: proof Two columns at right angles
(a) Write $b_1 x_{it} + b_2 \bar x_i = b_1 (x_{it} - \bar x_i) + (b_1 + b_2)\,\bar x_i$. The columns on the right are orthogonal to each other, because departures add up to zero in each unit. So each slope can be found alone. That of the departures is $b_W$ and that of the averages is $b_B$. Hence $b_1 = b_W$ and $b_2 = b_B - b_W$. Random effects only multiply the averages by $\kappa$, on both sides of the equation, and that changes neither slope.

(b) The two slopes come from orthogonal parts of the errors, so they are uncorrelated and the variance of $b_B - b_W$ is $V_B + V_W$. That is the last equality.

For the first, recall that $b_{RE} = w\,b_B + (1-w)\,b_W$ with weights equal to precisions, so $w = V_W/(V_B + V_W)$. Then $b_W - b_{RE} = w\,(b_W - b_B)$. The variance of a precision-weighted mean is $V_{RE} = V_B V_W/(V_B + V_W)$, so

$$
V_W - V_{RE} = \frac{V_W^2}{V_B + V_W} = w^2 (V_B + V_W).
$$

In $H$ the factor $w^2$ stands above and below the line, and cancels.
:::

So Hausman's test never asks which estimator is better. It asks one thing: **is the slope between units the same as the slope inside them?**

## What an answer means

For investment on plant, $H = 4.21$ and $p = 0.040$. The two slopes differ by more than noise. With errors clustered by firm and eleven firms, $p = 0.022$. And yet random effects say 0.343 and fixed effects 0.337. The test rejects, and it hardly matters which one you print, because the between slope has 1 % of the say.

A rejection does not tell you *why* the slopes differ. The levels may lean on $x$. But $x$ may also be read with error, or react to earlier $y$. Or the effect takes years, and firms that differ for ever show more of it than a firm that changed last spring.

No rejection says even less. Between slopes rest on few units and are noisy. A test that could not have seen a lean does not show that there is none.

::: pitfall Test first, choose after
It sounds careful: run the test, use fixed effects if it rejects and random effects if it does not. Take 100 firms over five years, with four fifths of $x$ between them and levels that scatter half as much as the noise of a row. When the lean is middling, the 95 % interval that this habit produces covers the truth in 53 % of samples. The test misses leans that are large enough to hurt, and those are the samples in which random effects get printed.

Guggenberger worked it out in general. The true size of a test at the end of such a chain can go all the way to 1. He puts the blame on the weak power of the first test, and recommends fixed effects without a pretest [@guggenberger2010].
:::

## Where people still disagree

Economists use fixed effects by default. Bell and Jones argue that Mundlak's regression gives everything that fixed effects promise, and more [@bell2015]. It also shows the differences between units, and the traits that never move. Plümper and Troeger warn from the other side. If the timing of effects is wrong in the model, fixed effects can be further from the truth than plain least squares [@plumper2019].

Look at part (a) and see what is left to argue about. The slope of $x$ is the same to the last digit. What differs is whether you also read the other columns. You may, as long as you call them what they are: comparisons between units, each needing its own argument. The same device works with a dummy for every period, where the averages of units and of periods stand in for two sets of dummies [@wooldridge2025].

::: practice A paragraph for the paper
1. Run the regression with the averages of all moving regressors in it, and cluster by unit.
2. Report the slope of $x$. It is the within slope.
3. Report the slope of $\bar x_i$ as a finding: how much more units differ than they change.
4. Do not choose by the test. Write: "Within firms the elasticity is 0.34 (0.06), and that is the estimate. Between firms it is larger by 0.54 ($p = 0.02$, eleven clusters)."
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2, t as student
g = sm.datasets.grunfeld.load_pandas().data.sort_values(["firm", "year"])
x, y = (np.log(g[c].to_numpy()).reshape(11, 20) for c in ("capital", "invest"))
n, T = x.shape
own = lambda a: a - a.mean(1, keepdims=True)
xw, yw, xb, yb = own(x), own(y), x.mean(1) - x.mean(), y.mean(1) - y.mean()
SW, SB = (xw**2).sum(), T*(xb**2).sum()
bW, bB = (xw*yw).sum()/SW, T*(xb*yb).sum()/SB
s2 = ((yw - bW*xw)**2).sum()/(n*T - n - 1)
s1 = T*((yb - bB*xb)**2).sum()/(n - 2)
VW, VB, k = s2/SW, s1/SB, np.sqrt(s2/s1)
w = VW/(VB + VW)
b, V = w*bB + (1 - w)*bW, VB*VW/(VB + VW)
H = (bW - b)**2/(VW - V)
assert np.isclose(H, (bB - bW)**2/(VB + VW))
assert (round(H, 2), round(chi2.sf(H, 1), 3)) == (4.21, 0.040)
assert (round(b, 3), round(bW, 3), round(w, 2)) == (0.343, 0.337, 0.01)
q = lambda a: a - (1 - k)*a.mean(1, keepdims=True)
one = np.ones_like(x)
X = np.stack([q(one), q(x), q(one*x.mean(1, keepdims=True))], 2)
A = np.linalg.inv(np.einsum("itj,itk->jk", X, X))
c = A @ np.einsum("itj,it->j", X, q(y))
u = np.einsum("itj,it->ij", X, q(y) - X @ c)
C = A @ (u.T @ u) @ A*n/(n - 1)
tc = c[2]/np.sqrt(C[2, 2])
assert (round(c[1], 2), round(np.sqrt(C[1, 1]), 2), round(c[2], 2)) == (0.34, 0.06, 0.54)
assert round(2*student.sf(tc, n - 1), 3) == 0.022
# test first, choose after: 100 units, five years, levels half as wide as rows
z = np.random.default_rng(9).normal(size=(2, 400000))
VW, VB = 1/(100*4*0.2), (1 + 5*0.25)/(100*(5*0.8 + 0.2))
V, w = VW*VB/(VW + VB), VW/(VW + VB)
W, B = np.sqrt(VW)*z[0], 0.24*4/4.2 + np.sqrt(VB)*z[1]
R, rejects = w*B + (1 - w)*W, (B - W)**2/(VW + VB) > 3.8415
held = np.where(rejects, abs(W) < 1.96*VW**0.5, abs(R) < 1.96*V**0.5).mean()
assert abs(held - 0.53) < 0.005, held
```

=== interactive | panel-random-effects-05 | The valley of the careful
skills: panel.hausman
minutes: 7
level: advanced
param: n | Number of units | 50 to 1000 by 50 | 100
param: T | Years per unit | 2 to 20 by 1 | 5
param: spread | Spread of the levels, against the noise of a row | 0.25 to 2 by 0.25 | 0.5

Three habits, each promising a 95 % interval. Always fixed effects. Always random effects. Or Hausman first, and the choice after. The horizontal axis is how much the levels lean on $x$, and four fifths of $x$ lies between units.

Look for the bottom of the valley. Then raise the number of units, and say what happens to the valley before you look.

```python
import numpy as np
import matplotlib.pyplot as plt

n, T, spread = int({{n}}), int({{T}}), {{spread}}
rng = np.random.default_rng(3)
# the variance of x between units and inside them; the true slope is 0
usual, own = 0.8, 0.2
SW, SB = n*(T - 1)*own, n*(T*usual + own)
VW, VB = 1/SW, (1 + T*spread**2)/SB
VR = VW*VB/(VW + VB)
say = VW/(VW + VB)

z = rng.normal(size=(2, 20000))
within = np.sqrt(VW)*z[0]
leans = np.linspace(0, 1.2, 61)
rows = []
for lean in leans:
    # the lean moves the between slope and nothing else
    between = lean*T*usual/(T*usual + own) + np.sqrt(VB)*z[1]
    random = say*between + (1 - say)*within
    rejects = (between - within)**2/(VW + VB) > 3.84
    fe = abs(within) < 1.96*np.sqrt(VW)
    re = abs(random) < 1.96*np.sqrt(VR)
    rows.append((fe.mean(), re.mean(), np.where(rejects, fe, re).mean()))
rows = 100*np.array(rows)

worst = rows[:, 2].argmin()
print(f"standard error: fixed {VW**0.5:.3f}, random {VR**0.5:.3f}")
print(f"test first, choose after: {rows[worst, 2]:.0f} % at worst, "
      f"at a lean of {leans[worst]:.2f}")

plt.figure(figsize=(6, 3.7))
names = ("always fixed", "always random", "test first")
for j, (name, c) in enumerate(zip(names, ("C0", "C3", "C1"))):
    plt.plot(leans, rows[:, j], color=c, lw=1.6 + (j == 2), label=name)
plt.ylim(0, 102)
plt.legend(loc="lower right")
plt.xlabel("how much the levels lean on x")
plt.ylabel("intervals that hold the truth, %")
```

More units do not fill the valley. They move it. With more data the test notices smaller leans, and smaller leans begin to hurt, at the same pace.

What fills the valley is more years, or levels that scatter more. Both leave the between slope less to say, and then the choice stops mattering.

=== quiz | panel-random-effects-06 | Rejected, and yet the same
skills: panel.hausman
minutes: 4
level: advanced

You regress the market value of Grunfeld's firms on plant, in dollars. Hausman's test rejects random effects with $p = 0.011$. Yet fixed effects say 0.55 and random effects 0.57. How can both be true?

- [ ] They cannot. The test must have been computed wrongly. :: The test compares the within slope with the *between* slope, and that one is 4.5.
- [x] The slope between firms is far away but hardly counts. :: Random effects keep 7 % of each average here, so the between slope has 0.4 % of the weight.
- [ ] The sample is so large that every difference is significant. :: Eleven firms are not a large sample of firms.
- [ ] Random effects have corrected for the lean of the levels. :: They correct nothing. They weigh the two comparisons by their noise.
hint: Which two slopes does the test compare?
explain: The test sees the gap between the comparisons, 0.55 against 4.5. The estimate feels only $w$ times that gap. Print $w$, and the puzzle is gone.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2
g = sm.datasets.grunfeld.load_pandas().data.sort_values(["firm", "year"])
n, T = 11, 20
x, y = (g[c].to_numpy(float).reshape(n, T) for c in ("capital", "value"))
own = lambda a: a - a.mean(1, keepdims=True)
xw, yw, xb, yb = own(x), own(y), x.mean(1) - x.mean(), y.mean(1) - y.mean()
SW, SB = (xw**2).sum(), T*(xb**2).sum()
bW, bB = (xw*yw).sum()/SW, T*(xb*yb).sum()/SB
s2 = ((yw - bW*xw)**2).sum()/(n*T - n - 1)
s1 = T*((yb - bB*xb)**2).sum()/(n - 2)
w = s2/s1*SB/(s2/s1*SB + SW)
H = (bB - bW)**2/(s2/SW + s1/SB)
assert (round(bW, 2), round(w*bB + (1 - w)*bW, 2), round(bB, 1)) == (0.55, 0.57, 4.5)
assert (round((s2/s1)**0.5, 2), round(100*w, 1), round(chi2.sf(H, 1), 3)) == (0.07, 0.4, 0.011)
```

=== quiz | panel-random-effects-07 | A trait that never moves
skills: panel.random-effects
minutes: 4
level: advanced

Hospitals are followed for ten years, and some of them belong to the state throughout. You run random effects with the averages of all moving regressors added. Survival is lower by 0.8 points in state hospitals, standard error 0.2. What may you write?

- [ ] Belonging to the state lowers survival by 0.8 points. :: Whatever else state hospitals have in common is in this number too.
- [x] Similar hospitals owned by the state do 0.8 points worse. :: It is a comparison between hospitals of equal usual staff and patients, and that is what the sentence says.
- [ ] Nothing, because fixed effects cannot estimate it. :: Fixed effects are silent about it. The comparison is still a fact worth printing.
- [ ] Ownership has no effect, since it drops out within hospitals. :: It drops out because it never moved. That says nothing about its effect.
hint: Is anything here compared with itself?
explain: The averages take care of the regressors that move. For a trait that stands still there is only the comparison between units, with everything such a comparison carries.

=== quiz | panel-random-effects-08 | Not rejected, therefore safe?
skills: panel.hausman
minutes: 4
level: advanced

Thirty firms, three years, Hausman's $p = 0.40$. A colleague writes: "The test confirms that firm effects are unrelated to $x$, so we use random effects." What is wrong?

- [x] A harmful lean could have gone unseen. :: With thirty firms the between slope is noisy. The test has little power exactly where the choice matters.
- [ ] The $p$ value should be above 0.50. :: No $p$ value confirms a hypothesis, however high.
- [ ] The test must be run on levels. :: It is a test about slopes, between and within.
- [ ] Nothing. The value is above 0.05. :: The test looks for evidence against. A lack of evidence is not evidence of a lack.
hint: How large a lean could this test have missed?
explain: Print the slope of the average with its interval. If the interval holds leans that would change your answer, the test has settled nothing.

=== truefalse | panel-random-effects-09 | Time heals this one
skills: panel.random-effects
minutes: 3
level: advanced

Follow the same firms for more and more years. The random-effects slope then moves towards the fixed-effects slope, even if the levels lean on $x$.

answer: true
hint: What happens to κ when T grows?
explain: The share that is kept, $\kappa = \sqrt{\sigma^2/(\sigma^2 + T\sigma_\alpha^2)}$, goes to zero. The noise of a level never averages out, while the rows inside a firm become many. So the between slope loses its say.
