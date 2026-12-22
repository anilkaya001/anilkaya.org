---
course: ols
module: ols-robust
title: 5 · Standard errors that survive
summary: The error of a slope is a sum. Find its independent pieces and square those.
---

=== read | ols-robust-pieces | One household holds most of the doubt
skills: ols.robust-standard-errors
minutes: 11
level: advanced

Ernst Engel's 235 working families of 1857 once more. The least-squares line says that one more franc of income goes with 49 centimes more of food. The package prints a standard error of 1.4 centimes.

Check that with nothing but the data. Take one family out, fit the line again, and write down how far the slope moved. Put the family back and take out the next. Most of them hardly move it. The richest moves it by 6 centimes, alone. That is four of those standard errors, and another sample might well have missed that family.

So the 1.4 cannot be right. Other formulas say this about the same slope:

| Formula | Standard error, centimes |
|---|---|
| ordinary | 1.4 |
| HC0 and HC1 | 5.2 |
| HC2 | 5.8 |
| HC3 | 6.6 |

## The error is a sum

Write $\tilde x_i$ for the income of family $i$ minus the average income. The slope misses the truth by

$$
\hat\beta - \beta = \frac{\sum_i \tilde x_i\,\varepsilon_i}{\sum_i \tilde x_i^2},
$$

one piece from each family. If the families are independent, the variance of the sum is the sum of the variances:

$$ {#eq:true}
\Var(\hat\beta \mid X) = \frac{\sum_i \tilde x_i^2\,\sigma_i^2}{\big(\sum_i \tilde x_i^2\big)^2}, \qquad \sigma_i^2 = \Var(\varepsilon_i \mid X).
$$

The bar is read "given": the incomes are taken as they are. The ordinary formula puts one number $s^2$ in the place of every $\sigma_i^2$. For these families that is badly wrong. The poorest fifth stray from the line by 44 francs, the richest fifth by 208. And the rich are the ones with a large $\tilde x_i^2$.

White's answer of 1980 lets each family speak for itself [@white1980]. Take its residual $e_i$, what the line misses, and put $e_i^2$ where $\sigma_i^2$ stands. One residual says almost nothing about one family. All of them together say enough about the sum.

::: statement One sandwich, four corrections
Let $y = X\beta + \varepsilon$ with independent observations, $k$ coefficients, and errors that average zero at every value of the regressors, $\E[\varepsilon \mid X] = 0$. The column $x_i$ holds the regressors of observation $i$. Let $e_i$ be the residuals and $h_i$ the leverages, the diagonal of $X(X'X)^{-1}X'$. The heteroskedasticity-consistent (HC) variance of $\hat\beta$ is

$$ {#eq:hc}
\hat V = (X'X)^{-1}\Big(\sum_i w_i\,e_i^2\,x_i x_i'\Big)(X'X)^{-1}.
$$

| Name | Weight $w_i$ |
|---|---|
| HC0 | $1$ |
| HC1 | $n/(n-k)$ |
| HC2 | $1/(1-h_i)$ |
| HC3 | $1/(1-h_i)^2$ |

As $n$ grows, all four come to agree with the true variance. For that, huge values must be rare enough (finite fourth moments) and the largest leverage must go to zero. MacKinnon and White set such corrections side by side in 1985. The one built on leaving observations out did best in small samples [@mackinnon1985].
:::

Why correct at all? Because the line runs towards whoever pulls hardest. The leverage $h_i$ is the share of its own $y_i$ in its own fitted value ([lesson 2](/lab/ordinary-least-squares/#ols-math-01) derives it). The richest family has 0.25. It misses the line by 726 francs. The line fitted without it misses it by 974. **The observation that matters most hides its own error best.**

::: proof What leverage hides, exactly
**HC2 is exact when the spread is even.** The residuals are $e = M\varepsilon$ with $M = I - X(X'X)^{-1}X'$. If every error has variance $\sigma^2$, then $\E[ee' \mid X] = \sigma^2 MM' = \sigma^2 M$, because $M$ is symmetric and $MM = M$. The diagonal says $\E[e_i^2 \mid X] = \sigma^2(1 - h_i)$. Dividing by $1 - h_i$ removes the shortfall.

**HC3 uses the miss of a line that never saw the family.** Let $\hat\beta_{(i)}$ be the fit without $i$, and $u_i = y_i - x_i'\hat\beta_{(i)}$ its miss. Replace $y_i$ by $y_i - u_i$, a point exactly on that line. The full fit to the changed data is $\hat\beta_{(i)}$ again, since the new point costs nothing. Fitted values are linear in $y$ and give the own value the weight $h_i$. So

$$
x_i'\hat\beta_{(i)} = x_i'\hat\beta - h_i u_i.
$$

Subtract both sides from $y_i$: $u_i = e_i + h_i u_i$, hence $u_i = e_i/(1 - h_i)$. The same change of $y$ moves all coefficients by $(X'X)^{-1}x_i u_i$:

$$ {#eq:move}
\hat\beta - \hat\beta_{(i)} = (X'X)^{-1}x_i\,\frac{e_i}{1 - h_i}.
$$

Put the weights of HC3 into [eq:hc] and read [eq:move] in it:

$$
\hat V_{\text{HC3}} = \sum_i \big(\hat\beta_{(i)} - \hat\beta\big)\big(\hat\beta_{(i)} - \hat\beta\big)'.
$$

The [jackknife](/lab/statistical-foundations-simulation-asymptotics/#foundations-influence-practice) is nearly the same. It measures the moves from their own average and multiplies the sum by $(n-1)/n$.
:::

So HC3 is the experiment from the top of this page. Let each family leave, square the move of the slope, and add up. Here the sum is $6.6^2$, and the richest family's $6.1^2$ is 85 % of it.

## Which one to report

Now a world with a known slope. Incomes are drawn from the 235 families, the spread grows in proportion to income, and each cell shows how many 95 % intervals hold the truth.

| Families in the sample | ordinary | HC0 | HC1 | HC2 | HC3 |
|---|---|---|---|---|---|
| 40 | 72 % | 80 % | 81 % | 86 % | 90 % |
| 250 | 59 % | 89 % | 89 % | 91 % | 93 % |
| 4,000 | 54 % | 94 % | 94 % | 94 % | 95 % |

More data make the ordinary interval worse: it closes in on the wrong width. The four corrections agree at 4,000, so there the choice costs nothing. At 40 it is worth ten points.

In the simulations of Long and Ervin HC3 works well even with 25 observations. They recommend it up to 250, and never let a test for uneven spread decide whether to correct [@long2000]. Here 40 families are not quite enough, because the richest of them has a leverage of a third, on average. Look at the leverage, not only at $n$.

::: pitfall A wide gap is also a message
A robust error far from the ordinary one may be telling you that the line is wrong. King and Roberts want such a gap to send you back to the model [@king2015]. They have a point here. With both variables in logs the two errors are 0.020 and 0.027, where francs gave 0.014 and 0.066. Robust errors repair the interval. They do not repair the question.
:::

::: practice For your next table
- Report HC3. In a large sample it agrees with the others, and in a small one it is the safest of the four.
- Print the largest leverage, and the slope without that observation.
- With few observations, or a slope that rests on few, take HC2 with fewer degrees of freedom, as Imbens and Kolesár advise [@imbens2016]. For this slope that means a t distribution with 13 degrees of freedom and not 233.
- Write: "Standard errors in brackets are HC3. The largest leverage is 0.25; without that family the slope is 0.547 (0.033)."
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
n, X = len(x), sm.add_constant(x)
r = sm.OLS(y, X).fit()
h, e = r.get_influence().hat_matrix_diag, r.resid
assert n == 235 and round(r.params[1], 2) == 0.49
got = [100*v for v in (r.bse[1], r.HC0_se[1], r.HC1_se[1], r.HC2_se[1], r.HC3_se[1])]
assert np.allclose(got, [1.4, 5.2, 5.2, 5.8, 6.6], atol=0.06), got
top = x.argmax()
assert round(h[top], 2) == 0.25 and round(e[top]) == -726
assert round(e[top]/(1 - h[top])) == -974
move = (x - x.mean())/((x - x.mean())**2).sum()*e/(1 - h)
assert round(100*abs(move[top]), 1) == 6.1 and np.isclose((move**2).sum(), r.HC3_se[1]**2)
assert round((move**2)[top]/(move**2).sum(), 2) == 0.85
k = np.arange(n) != top
w = sm.OLS(y[k], X[k]).fit()
assert round(w.params[1], 3) == 0.547 and round(w.HC3_se[1], 3) == 0.033
assert np.isclose(r.params[1] - w.params[1], move[top])
o = np.array_split(np.argsort(x), 5)
assert round(e[o[0]].std()) == 44 and round(e[o[4]].std()) == 208
g = sm.OLS(np.log(y), sm.add_constant(np.log(x))).fit()
assert np.allclose([g.bse[1], g.HC3_se[1]], [0.020, 0.027], atol=0.0006)
M = np.eye(n) - X @ np.linalg.inv(X.T @ X) @ X.T
a = (X @ np.linalg.inv(X.T @ X))[:, 1]
A = (M*(a**2/(1 - h))) @ M
assert round(np.trace(A)**2/(A*A).sum()) == 13
```

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import t as student
pool = sm.datasets.engel.load_pandas().data["income"].to_numpy()
rng = np.random.default_rng(1)
def cover(n, S):
    x = rng.choice(pool, (S, n))
    y = 80 + 0.55*x + 0.12*x*rng.normal(size=(S, n))
    d = x - x.mean(1, keepdims=True)
    sxx = (d*d).sum(1)
    b = (d*y).sum(1)/sxx
    e = y - y.mean(1, keepdims=True) - b[:, None]*d
    h = 1/n + d*d/sxx[:, None]
    meat = [(e*e).sum(1)/(n - 2)*sxx] + [(w*(d*e)**2).sum(1) for w in (1, n/(n - 2), 1/(1 - h), 1/(1 - h)**2)]
    return [100*(abs(b - 0.55) < student.ppf(.975, n - 2)*np.sqrt(m)/sxx).mean() for m in meat], h.max(1).mean()
got, lev = cover(40, 6000)
assert np.allclose(got, [72, 80, 81, 86, 90], atol=2.5) and abs(lev - 1/3) < 0.02, got
assert np.allclose(cover(250, 2000)[0], [59, 89, 89, 91, 93], atol=3)
assert np.allclose(cover(4000, 250)[0], [54, 94, 94, 94, 95], atol=8)
```

=== interactive | ols-robust-dial | Thirty classmates, one teacher
skills: ols.clustered-errors
minutes: 7
level: applied
param: share | Part of the variance that classmates share | 0 to 0.3 by 0.01 | 0.05
param: m | Pupils in a class | 2 to 60 by 2 | 30
param: G | Classes | 6 to 100 by 2 | 40
param: own | The lot falls on each class (0) or inside each class (1) | 0 to 1 by 1 | 0

A teaching programme does nothing. It is tried in 4,000 imaginary studies, and half of the classes get it by lot. Classmates are a little alike: 5 % of what separates pupils is their class.

Guess first: how often does the ordinary error call the useless programme a success? Then bring the share down to 1 % and up to 20 %. Last, let the lot fall inside each class, on half of its pupils.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(5)
share, m, G, own = {{share}}, int({{m}}), int({{G}}), int({{own}})
n, studies = G*m, 4000

# Marks have variance 1. The programme does nothing. We draw what a
# class adds up to and leave the single pupils out.
cls = np.sqrt(share)*rng.normal(size=(studies, G))
noise = lambda k: np.sqrt((1 - share)/k)*rng.normal(size=(studies, G))
if own:  # half of every class gets the programme
    new, old = cls + noise(m/2), cls + noise(m/2)
else:  # half of the classes get it
    cls = cls + noise(m)
    new, old = cls[:, :G//2], cls[:, G//2:]
effect = new.mean(1) - old.mean(1)

size = m/2 if own else m  # pupils behind one of these means
new = new - new.mean(1, keepdims=True)
old = old - old.mean(1, keepdims=True)
inside = (1 - share)*rng.chisquare(n - n/size, studies)
s2 = (inside + size*((new**2).sum(1) + (old**2).sum(1)))/(n - 2)
ordinary = np.sqrt(4*s2/n)
# a piece is what one whole class adds to the error of the effect
pieces = 2*size/n*(new - old if own else np.hstack([new, old]))
by_class = np.sqrt((pieces**2).sum(1)*G/(G - 1))

plt.figure(figsize=(6, 3.7))
top = 4*effect.std()
grid = np.linspace(-top, top, 300)
plt.hist(effect, bins=60, range=(-top, top), density=True, color="C0",
         alpha=.5)
for se, c, at, name in [(ordinary, "C2", .7, "ordinary"),
                        (by_class, "C1", 1.4, "by class")]:
    s = np.sqrt((se**2).mean())
    bell = lambda v: np.exp(-(v/s)**2/2)/s/np.sqrt(2*np.pi)
    plt.plot(grid, bell(grid), color=c, lw=2)
    plt.text(at*s, bell(at*s), "  " + name, color=c)
plt.xlabel("estimated effect of a programme that does nothing")
plt.yticks([])
for se, name in [(ordinary, "ordinary"), (by_class, "by class")]:
    print(f"{name} errors call {(abs(effect/se) > 1.96).mean():.0%} "
          "of the useless programmes a success")
```

Five per cent sounds like nothing. With thirty in a class it multiplies the variance of the effect by 2.45, and one useless programme in five passes the test.

Now let the lot fall inside each class, with the share still at 20 %. Classmates are as alike as before. Yet the ordinary error calls 3 % a success, where it was 44 %. Half of every class gets the programme, so what classmates share cancels out of the comparison. If every pupil had tossed a coin instead, it would be 5 %, as promised. **Likeness alone does no harm. It must meet a treatment that also comes by class.**

=== read | ols-robust-clusters | Seven made-up laws in ten
skills: ols.clustered-errors
minutes: 12
level: advanced

Take the births per woman of 188 countries and territories, every year from 1960 to 2011. Now make up a law. Draw half of the countries by lot, draw a year by lot, and say that the law begins there. Estimate its effect as such laws are usually studied: take out what is normal for the country and what is normal for the year.

The law does not exist. A 5 % test should call it significant one time in twenty.

| Standard errors | Called significant, of 300 made-up laws |
|---|---|
| ordinary | 70 % |
| robust (HC) | 69 % |
| clustered by country | 5 % |

In 2004 Bertrand, Duflo and Mullainathan did this with women's wages in the American states. Up to 45 % of their laws passed the test [@bertrand2004].

The table of births has 9,776 rows. It does not hold 9,776 pieces of news. A country above its normal this year is above it next year too: neighbouring years correlate at 0.99. The independent pieces are the countries. So do what the last lesson did, with larger pieces: **add up inside a country first, and square afterwards.**

::: statement The cluster-robust variance
Let the observations fall into $G$ clusters that are independent of one another, whatever goes on inside them. Let $X_g$ hold the rows of cluster $g$ and $e_g$ its residuals. With $\E[\varepsilon \mid X] = 0$,

$$ {#eq:cr}
\hat V = c\,(X'X)^{-1}\Big(\sum_{g=1}^{G} X_g'e_g e_g'X_g\Big)(X'X)^{-1},
$$

with $c = \frac{G}{G-1}\cdot\frac{n-1}{n-k}$, comes to agree with the variance of $\hat\beta$ as the number of clusters grows and no cluster dominates [@liang1986].

Suppose that every cluster has $m$ members and $x$ is the same for all of them. If the errors have one variance, and those of two members correlate at $\rho$, the true variance is

$$ {#eq:moulton}
1 + (m - 1)\,\rho
$$

times what the ordinary formula expects.
:::

::: proof Add first, square after
The error of the estimate is $\hat\beta - \beta = (X'X)^{-1}\sum_g s_g$ with $s_g = X_g'\varepsilon_g$, the sum over cluster $g$. These sums are independent with mean zero. So the variance of $\sum_g s_g$ is $\sum_g \E[s_g s_g']$. Inside $s_g s_g'$ stand all the products of two members of the same cluster. The ordinary formula sets them to zero. Putting $e_g$ in the place of $\varepsilon_g$ gives [eq:cr], and $c$ repays part of what the fit took from the residuals.

For the factor, let every error have variance $\sigma^2$. The errors of one cluster add up to a sum with variance

$$
m\sigma^2 + m(m-1)\rho\,\sigma^2 = m\sigma^2\,[1 + (m-1)\rho].
$$

The ordinary formula counts $m\sigma^2$.
:::

Thirty classmates who share 5 % give a factor of 2.45. The ordinary error is too small by $\sqrt{2.45} = 1.57$, and the thirty count as twelve. Moulton warned of this in 1990 with wages and features of states [@moulton1990].

## Which pieces?

Cluster at the level where the lot fell. A law comes to whole states, so a state is a piece. If the sample was drawn village by village, a village is one. If every person was drawn and treated on their own, no clustering is needed, however alike neighbours are. Clustering then can even give errors that are far too large, when all clusters of the population are in the data [@abadie2023]. [Panel data](/lab/panel-fixed-random-effects/#panel-inference-idea) takes up levels and two ways at once.

## Few clusters

The formula leans on many clusters. With equal classes, half of them treated, a 5 % test has these false alarms. Here t($G - 1$) is the t distribution with that many degrees of freedom.

| Classes | against 1.96 | against t($G - 1$) | wild bootstrap |
|---|---|---|---|
| 6 | 15 % | 8 % | 5 % |
| 10 | 10 % | 7 % | 6 % |
| 20 | 7 % | 6 % | 5 % |
| 50 | 6 % | 5 % | 5 % |

A [bootstrap](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide) makes new samples out of the one you have. The wild cluster bootstrap asks what the t statistic would be if nothing had happened. Fit the model without the effect. Flip the sign of all residuals of a class together, at random, and compute t again. Do it many times. The p-value is the share of worlds with a t at least as large as yours. Cameron, Gelbach and Miller brought false alarms of 10 % down to 5 % in this way [@cameron2008].

It has a floor. Five classes have only 32 patterns of signs, and each has a mirror image with the same t. So p cannot be smaller than 2/32 = 0.0625, and a 5 % test can never reject.

::: pitfall One state changed its law
What counts is the number of clusters on the smaller side. With one treated class of twelve, clustered errors call 58 % of useless programmes significant. With one of fifty it is 78 %. The single class fits its own effect perfectly, so its residuals add to zero, and the formula sees no doubt where all the doubt is. The wild bootstrap does not cry wolf there, but it is nearly deaf. With one of twelve it notices an effect of four times the spread between classes in 8 % of samples. Neither can turn one state into evidence. [The law was passed once](/lab/difference-in-differences/#did-2x2-02) goes on from here.
:::

::: practice What to put under the table
- The level of clustering and the reason for it: where the treatment was given, or how the sample was drawn.
- The number of clusters, how many of them changed, and the size of the largest.
- With fewer than about fifty, or few that changed, add the p-value of a wild cluster bootstrap.
- The newest advice carries HC3 over: leave out one whole cluster at a time [@mackinnon2023; @hansen2026]. Simulations favour it. Part of its theory was in dispute at the end of 2026 [@potscher2026].
:::

```python check
import numpy as np
from scipy.stats import t as student, norm
m = 30
for G, a, b in ((6, 15, 8), (10, 10, 7), (20, 7, 6), (50, 6, 5)):
    c = G/(G - 1)*(G*m - 1)/(G*m - 2)
    q = lambda z: 200*student.sf(z*np.sqrt(c*(G - 2)/G), G - 2)
    assert round(q(1.96)) == a and round(q(student.ppf(.975, G - 1))) == b
assert np.isclose(1 + 29*0.05, 2.45) and round(np.sqrt(2.45), 2) == 1.57
assert round(30/2.45) == 12 and round(200*norm.sf(1.96/np.sqrt(2.45))) == 21
# the dial at 20 %: a lot for every class, then a lot for every pupil
assert abs(200*norm.sf(1.96/np.sqrt(1 + 29*.2)) - 44) < 2 and round(200*norm.sf(1.96/np.sqrt(1 - .2))) == 3
rng = np.random.default_rng(2)
def one(G, S=40000):
    Y = rng.normal(size=(S, G))
    rest = Y[:, 1:] - Y[:, 1:].mean(1, keepdims=True)
    c = G/(G - 1)*(G*m - 1)/(G*m - 2)
    return (abs(Y[:, 0] - Y[:, 1:].mean(1)) > 1.96*np.sqrt(c*(rest**2).sum(1))/(G - 1)).mean()
assert abs(one(12) - 0.58) < 0.012 and abs(one(50) - 0.78) < 0.012
assert 188*52 == 9776
# a coin for every pupil, at 20 %: the ordinary error keeps its 5 %
S, G, c = 1500, 40, np.repeat(np.arange(40), m)
D = (rng.random((S, G*m)) < .5) - .5
D = D - D.mean(1, keepdims=True)
Y = np.sqrt(.2)*rng.normal(size=(S, G))[:, c] + np.sqrt(.8)*rng.normal(size=(S, G*m))
Y = Y - Y.mean(1, keepdims=True)
s = (D*D).sum(1)
b = (D*Y).sum(1)/s
assert abs((abs(b) > 1.96*np.sqrt(((Y - b[:, None]*D)**2).sum(1)/(G*m - 2)/s)).mean() - .05) < .02
import itertools
def wild(G, S, k=None, effect=0):
    k = k or G//2
    signs = np.array(list(itertools.product([-1, 1], repeat=G - 1)))
    signs = np.column_stack([np.ones(len(signs)), signs])  # a mirror image has the same t
    def t(Y):
        a, b = Y[..., :k], Y[..., k:]
        v = sum(((c - c.mean(-1, keepdims=True))**2).sum(-1)/c.shape[-1]**2 for c in (a, b))
        return abs(a.mean(-1) - b.mean(-1))/np.sqrt(v)
    hits = 0
    for y in rng.normal(size=(S, G)):
        y[:k] += effect
        hits += (t(signs*(y - y.mean())) >= t(y) - 1e-9).mean() <= .05
    return hits/S
assert wild(5, 300) == 0 and 2/2**5 == 0.0625
assert abs(wild(6, 4000) - .055) < .015 and abs(wild(10, 1500) - .055) < .02
assert wild(12, 200, 1) < .01 and abs(wild(12, 600, 1, 4) - .08) < .035
```

=== code | ols-robust-laws | Pass three hundred laws nobody wrote
skills: ols.clustered-errors
minutes: 12
level: applied

The births are real: 188 countries and territories, 52 years. The laws are not. Each one starts in a random half of the countries in a random year. One slope, three ideas of what a piece is.

Before you run it, guess which t statistics will spread wider: those with every row as a piece, or those with every country as one.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# births per woman: a row for each country, a column for each year
d = sm.datasets.fertility.load_pandas().data.set_index("Country Name")
d = d.drop(["OECD members", "Other small states",
            "Pacific island small states",
            "Latin America & Caribbean (all income levels)"])
births = d[[str(t) for t in range(1960, 2012)]].dropna().to_numpy(float)
G, T = births.shape

def net(A):
    # take out what is usual for the country and for the year
    return A - A.mean(1, keepdims=True) - A.mean(0) + A.mean()

rng = np.random.default_rng(8)
y, t = net(births), []
for law in range(300):
    x = np.zeros((G, T))
    x[rng.permutation(G)[:G//2], rng.integers(10, 42):] = 1
    x = net(x)
    b = (x*y).sum()/(x*x).sum()
    e = y - b*x
    # the error of b is a sum of pieces x*e: what is one piece?
    ordinary = (e*e).sum()/(G*T - G - T)*(x*x).sum()
    rows = ((x*e)**2).sum()
    countries = ((x*e).sum(1)**2).sum()
    t.append((x*y).sum()/np.sqrt([ordinary, rows, countries]))
t = np.array(t)

print(f"{G} countries and territories, {T} years, 300 made-up laws")
print("called significant at 5 %, by errors that are")
for name, share in zip(["ordinary", "robust, a row a piece",
                        "clustered, a country a piece"],
                       (abs(t) > 1.96).mean(0)):
    print(f"  {name:29s}{share:.0%}")

plt.figure(figsize=(6, 3.7))
bins = np.linspace(-20, 20, 61)
plt.hist(t[:, 1], bins, color="C2", alpha=.6)
plt.hist(t[:, 2], bins, color="C1", alpha=.8)
plt.axvline(-1.96, color="C3", ls=":")
plt.axvline(1.96, color="C3", ls=":")
plt.text(8, 12, "a row a piece", color="C2")
plt.text(3, 45, "a country a piece", color="C1")
plt.xlabel("t statistic of a law that never existed")
plt.ylabel("laws")
```

The robust error did not help, and it was never meant to. It lets every row have its own spread. It still takes every row for a new piece of news.

Now give the law to a single country: write `[:1]` in the place of `[:G//2]`. The clustered error becomes the worst of the three and calls 96 % of the laws significant. One country is not many pieces, however many others stand beside it.

```python check
assert [round(100*v) for v in (abs(t) > 1.96).mean(0)] == [70, 69, 5]
assert round(np.corrcoef(y[:, 1:].ravel(), y[:, :-1].ravel())[0, 1], 2) == 0.99
rng, single = np.random.default_rng(8), []
for law in range(300):
    x = np.zeros((G, T))
    x[rng.permutation(G)[:1], rng.integers(10, 42):] = 1
    x = net(x)
    e = y - (x*y).sum()/(x*x).sum()*x
    v = [(e*e).sum()/(G*T - G - T)*(x*x).sum(), ((x*e)**2).sum(), ((x*e).sum(1)**2).sum()]
    single.append((x*y).sum()/np.sqrt(v))
one = (abs(np.array(single)) > 1.96).mean(0)
assert round(100*one[2]) == 96 and one.argmax() == 2
```

=== codechallenge | ols-robust-wild | Ten schools, 1,024 worlds
skills: ols.clustered-errors
minutes: 14
level: advanced

Five of ten schools try a new way to teach reading, thirty pupils in each. It does nothing: the data are simulated that way. The clustered t statistic is 2.03, and the usual test says p = 0.04.

Suppose the method does nothing. Then the residuals of a school could as well have had the other sign. Ten schools have $2^{10}$ = 1,024 patterns of signs, so you can visit every one.

Compute the residuals with no effect in the model as `e0`. Build `fake`, one row for each pattern, in which a whole school keeps or flips its sign. Then `p` is the share of patterns whose $t$ is at least as large as the real one, in absolute value.

```python starter
import itertools
import numpy as np
from scipy.stats import norm

rng = np.random.default_rng(304)
school = np.repeat(np.arange(10), 30)
new = np.zeros(10)
new[rng.permutation(10)[:5]] = 1
x = new[school]  # 1 in the five schools with the new method
y = rng.normal(0, .4, 10)[school] + rng.normal(size=300)

def clustered_t(Y):
    # t of the new method for every row of Y, a school a piece
    Y, d = np.atleast_2d(Y), x - x.mean()
    b = Y @ d/(d @ d)
    e = Y - Y.mean(1, keepdims=True) - np.outer(b, d)
    pieces = (e*d).reshape(len(Y), 10, 30).sum(2)
    se = np.sqrt((pieces**2).sum(1)*10/9*299/298)/(d @ d)
    return b/se

t = clustered_t(y)[0]
signs = np.array(list(itertools.product([-1, 1], repeat=10)))

e0 = ...  # what is left of y when the method has no effect
fake = ...  # 1,024 rows of 300 pupils
p = ...
```

```python tests
assert np.allclose(e0, y - y.mean()), \
    "e0: with no effect, what is left is y minus its mean"
assert np.shape(fake) == (1024, 300), \
    f"fake has a row for each pattern of signs, not {np.shape(fake)}"
assert np.allclose(fake, signs[:, school]*e0), \
    "a school flips as a whole: pick each pupil's sign by school"
right = (abs(clustered_t(signs[:, school]*e0)) >= abs(t) - 1e-9).mean()
assert abs(p - right) < 1e-6, "p: how often is |t| at least as large?"
print(f"The usual test says p = {2*norm.sf(abs(t)):.2f}. "
      f"Ten schools and 1,024 worlds say p = {p:.2f}.")
```

```python solution
import itertools
import numpy as np
from scipy.stats import norm

rng = np.random.default_rng(304)
school = np.repeat(np.arange(10), 30)
new = np.zeros(10)
new[rng.permutation(10)[:5]] = 1
x = new[school]
y = rng.normal(0, .4, 10)[school] + rng.normal(size=300)

def clustered_t(Y):
    Y, d = np.atleast_2d(Y), x - x.mean()
    b = Y @ d/(d @ d)
    e = Y - Y.mean(1, keepdims=True) - np.outer(b, d)
    pieces = (e*d).reshape(len(Y), 10, 30).sum(2)
    se = np.sqrt((pieces**2).sum(1)*10/9*299/298)/(d @ d)
    return b/se

t = clustered_t(y)[0]
signs = np.array(list(itertools.product([-1, 1], repeat=10)))

e0 = y - y.mean()
fake = signs[:, school]*e0
p = (abs(clustered_t(fake)) >= abs(t) - 1e-9).mean()
```

hint: Without the method the model is a constant, so `e0` is `y - y.mean()`.
hint: `signs[:, school]` gives every pupil the sign of their school, one row for each pattern.
hint: `clustered_t(fake)` returns 1,024 values. Compare their size with `abs(t)` and take the mean.
success: The surprise of 0.04 belonged to a formula that thinks ten schools are many.

=== read | ols-robust-memory | A year that is counted four times
skills: ols.serial-correlation
minutes: 11
level: advanced

Do high interest rates come before slow years? Take every quarter of the United States from 1959 on. Put the rate of a three-month bill beside what the economy grew over the next four quarters. One point more on the rate goes with 0.24 points less growth. The ordinary standard error is 0.058, so t is −4.1.

Now look at how growth was measured. The year that starts in January and the year that starts in April share three quarters. Every quarter of growth is counted four times. One miss of the line and the next correlate at 0.87.

| Standard error of the slope | Size | t | t needed |
|---|---|---|---|
| ordinary | 0.058 | −4.1 | 1.97 |
| Newey–West, 4 lags | 0.115 | −2.1 | 1.97 |
| 13 slow cosines | 0.155 | −1.5 | 2.16 |

The first row is wrong. The second is the usual practice. The third follows advice of 2018 that this page explains, and it does not call the slope significant.

## A stretch of time is a piece

There are no clusters here. Every quarter resembles its neighbours on both sides. So let the clusters slide. Newey and West's formula of 1987 can be read in exactly that way [@newey1987]. Take every stretch of $S$ quarters in a row, add up inside it, and square.

::: statement The Newey–West variance
Let $v_t = \tilde x_t e_t$ be the pieces of a slope, and zero outside the sample. For a bandwidth of $S$ periods, the variance of $\sum_t v_t$ is estimated by

$$ {#eq:nw}
\begin{aligned}
\hat\Omega &= \frac{1}{S}\sum_t \big(v_t + v_{t+1} + \dots + v_{t+S-1}\big)^2 \\
&= \sum_{\abs{j} < S}\Big(1 - \frac{\abs{j}}{S}\Big)\sum_t v_t v_{t-j}.
\end{aligned}
$$

The standard error of the slope is $\sqrt{\hat\Omega}\,/\sum_t \tilde x_t^2$. It is consistent for a stationary series with fading memory, if $S$ grows with $T$ while $S/T$ goes to zero.
:::

::: proof Why the two lines are equal
Square one stretch and multiply out. The product $v_t v_{t-j}$ appears whenever both quarters lie in the stretch. Two quarters that are $j$ apart share $S - j$ stretches, and none if $j \ge S$. So the sum over all stretches holds $v_t v_{t-j}$ exactly $S - \abs{j}$ times. Divide by $S$ and the weight is $1 - \abs{j}/S$. The first line is a sum of squares, so the estimate can never be negative.
:::

"Four lags" is a stretch of five quarters: $S$ is the number of lags plus one.

## How long a stretch?

Short stretches cut the memory off, and the error comes out too small. Long stretches keep it, but there are few of them, so the error is itself a rough guess. Here both $x$ and the error remember 0.7 of the quarter before, over 200 quarters:

| A 5 % test with | False alarms |
|---|---|
| ordinary errors | 25 % |
| Newey–West, 4 lags, against 1.96 | 12 % |
| Newey–West, $S = 19$, against 1.96 | 11 % |
| 13 cosines, against t with 13 degrees of freedom | 7 % |

Look at the third row. A longer stretch alone gains almost nothing. The bar must rise too, because the ruler has become uncertain. Kiefer and Vogelsang worked out by how much [@kiefer2005]. Lazarus, Lewis, Stock and Watson turned it into rules in 2018 [@lazarus2018]. Either use Newey–West with $S = 1.3\sqrt{T}$ and the new critical values, never 1.96. Or use slow cosines and an ordinary t table:

$$ {#eq:cos}
\hat\Omega = \frac{T}{\nu}\sum_{j=1}^{\nu}\Lambda_j^2, \qquad \Lambda_j = \sqrt{\tfrac{2}{T}}\sum_{t=1}^{T} v_t \cos\frac{\pi j\,(t - \frac12)}{T},
$$

with $\nu = 0.4\,T^{2/3}$ waves and $\nu$ degrees of freedom. Fast swings of $v_t$ cancel in a sum, and slow ones pile up. Each cosine measures one slow swing. The $\nu$ readings are nearly independent, so their squares are averaged like $\nu$ squared errors, and a t distribution counts them.

::: pitfall No formula saves a very long memory
Let both series remember 0.9 instead of 0.7. The same four tests now raise false alarms in 52, 27, 19 and 12 % of samples. Two hundred quarters then hold only a handful of separate stretches. If both series wander without any pull back, the regression in levels is the mistake, and [unit roots](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide) are the subject.
:::

::: practice Errors that remember
- Ask first whether the memory is a missing part of the model: a lag, a season, a trend. If so, put it in.
- An outcome that covers $h$ periods has $h - 1$ periods of memory built in. No test is needed to know it.
- Use the cosines, or Newey–West with a long stretch and its own critical values.
- Places resemble their neighbours too. The same idea works with distance in the place of time, and the usual formula is Conley's [@conley1999].
- Write: "Standard errors use 13 cosine terms, with critical values from t(13)."
:::

```python check
import numpy as np
from scipy.stats import t as student
rng = np.random.default_rng(1)
T, reps, m, S = 200, 3000, 13, 19
assert int(.4*T**(2/3)) == m and int(np.ceil(1.3*np.sqrt(T))) == S
wave = np.cos(np.pi*np.outer(np.arange(1, m + 1), (np.arange(T) + .5)/T))
def alarms(phi):
    out = []
    for _ in range(2):
        z = rng.normal(size=(T + 60, reps))
        for t in range(1, T + 60):
            z[t] += phi*z[t - 1]
        out.append(z[60:] - z[60:].mean(0))
    x, u = out
    sxx = (x*x).sum(0)
    b = (x*u).sum(0)/sxx
    e = u - b*x
    v = x*e
    nw = lambda S: (v*v).sum(0) + 2*sum((1 - j/S)*(v[j:]*v[:-j]).sum(0) for j in range(1, S))
    meat = [(e*e).sum(0)/(T - 2)*sxx, nw(5), nw(S), 2*((wave @ v)**2).mean(0)]
    bar = [1.96, 1.96, 1.96, student.ppf(.975, m)]
    return [100*(abs(b)*sxx > q*np.sqrt(np.maximum(o, 1e-9))).mean() for o, q in zip(meat, bar)]
got = alarms(0.7)
assert np.allclose(got, [25, 12, 11, 7], atol=2.5), got
got = alarms(0.9)
assert np.allclose(got, [52, 27, 19, 12], atol=3.5), got
```

=== code | ols-robust-rate | Four errors for one slope
skills: ols.serial-correlation, ols.robust-standard-errors
minutes: 11
level: applied

The numbers of the last lesson, by hand. The slope is the same in every row. Only the answer to "what is one piece?" changes.

Before you run it: the year of growth overlaps with its neighbours by three quarters. By what factor do you expect the honest error to be larger than the ordinary one?

```python
import numpy as np
import statsmodels.api as sm
from scipy.stats import t as student

d = sm.datasets.macrodata.load_pandas().data
gdp = 100*np.log(d["realgdp"].to_numpy())
# growth over the next four quarters, and the three-month rate now
y = gdp[4:] - gdp[:-4]
x = d["tbilrate"].to_numpy()[:-4]
T = len(y)

x = x - x.mean()
b = x @ y/(x @ x)
e = y - y.mean() - b*x
# the pieces, one a quarter, and neighbours are alike
v = x*e

def newey_west(v, lags):
    # square the sum of every stretch of lags + 1 quarters
    pad = np.concatenate([np.zeros(lags), v, np.zeros(lags)])
    total = np.convolve(pad, np.ones(lags + 1), "valid")
    return (total**2).sum()/(lags + 1)

def cosines(v, nu):
    # how strongly v moves along each of nu slow waves
    wave = np.cos(np.pi*np.outer(np.arange(1, nu + 1),
                                 (np.arange(T) + .5)/T))
    return 2*((wave @ v)**2).mean()

nu = int(.4*T**(2/3))
rows = [("ordinary", e @ e/(T - 2)*(x @ x), T - 2),
        ("each quarter a piece", v @ v, T - 2),
        ("Newey-West, 4 lags", newey_west(v, 4), T - 2),
        (f"{nu} slow cosines", cosines(v, nu), nu)]
print(f"slope {b:.2f}, from {T} quarters")
print("one miss and the next correlate at "
      f"{np.corrcoef(e[1:], e[:-1])[0, 1]:.2f}")
for name, meat, df in rows:
    se = np.sqrt(meat)/(x @ x)
    print(f"  {name:22s} se {se:.3f}   t {b/se:5.1f}   "
          f"needs {student.ppf(.975, df):.2f}")
```

The honest error is two to three times the ordinary one. What looked like a law of nature is a slope that these 199 quarters cannot tell from zero.

Now write `infl` in the place of `tbilrate`. Inflation now, slower growth next year: that slope survives all four rows.

```python check
import statsmodels.api as sm
import numpy as np
X = sm.add_constant(d["tbilrate"].to_numpy()[:-4])
r = sm.OLS(y, X).fit(cov_type="HAC", cov_kwds={"maxlags": 4})
assert np.isclose(r.bse[1], np.sqrt(newey_west(v, 4))/(x @ x))
z = d["infl"].to_numpy()[:-4]
z = z - z.mean()
c = z @ y/(z @ z)
u = z*(y - y.mean() - c*z)
assert c < 0 and abs(c)/(np.sqrt(cosines(u, nu))/(z @ z)) > student.ppf(.975, nu)
assert abs(c)/(np.sqrt(newey_west(u, 4))/(z @ z)) > 1.97
```

=== quiz | ols-robust-forty | Forty shops
skills: ols.robust-standard-errors
minutes: 3
level: applied

You regress sales on floor space for forty shops. The spread grows with size, and the largest shop has a leverage of 0.35. Which standard error goes into the table?

- [ ] The ordinary one. Robust errors need a large sample. :: HC0 does. The ordinary error is wrong at every size once the spread grows with x.
- [ ] HC0, the original formula, which many packages print. :: It takes the largest shop's residual at face value, and leverage has shrunk that residual.
- [ ] The one that a test for uneven spread selects. :: Forty shops give such a test little power, and choosing by a test distorts what follows.
- [x] HC3, with the slope without the largest shop beside it. :: It undoes what leverage hides, and the second slope shows who carries the first.
hint: What does a leverage of 0.35 do to that shop's own residual?
explain: The line runs towards a shop with leverage, so its residual is too small by the factor 1 − 0.35. HC3 divides that factor out.

=== numeric | ols-robust-count | How many people is this survey worth?
skills: ols.clustered-errors
minutes: 4
level: applied

A survey asks 21 people in each of 100 villages about their income. You compare villages with and without a paved road. Inside a village the errors correlate at 0.05. How many independent people carry as much information about the road as these 2,100?

answer: 1050
tol: 10
unit: people
hint: The variance grows by the factor 1 + (m − 1)ρ.
hint: The factor is 1 + 20 × 0.05 = 2.
explain: The variance doubles, so 2,100 people from villages of 21 are worth 1,050 drawn one by one.

```python check
answer = 2100/(1 + 20*0.05)
```

=== multi | ols-robust-when | When is a school one piece?
skills: ols.clustered-errors
minutes: 4
level: advanced

In which of these studies should the errors be clustered by school? Choose every one.

- [x] Ten of twenty schools, drawn by lot, get a new timetable, and all pupils are tested. :: The lot fell on schools, so a school is one piece.
- [x] A survey draws 50 schools of a country, then 20 pupils in each, to estimate the average mark. :: Another draw would have brought other schools, so the sample comes in schools.
- [ ] In every school of a town, each pupil draws a lot for extra lessons. :: Classmates are alike, but their lots are not. Robust errors by pupil are right.
- [ ] Any study in which the marks of classmates are alike. :: Likeness matters only when the treatment or the sample comes by school as well.
hint: Ask what would have been different if the lots had fallen another way.
explain: Cluster where the treatment was given or where the sample was drawn. Likeness alone is no reason.

=== case | ols-robust-referee | Three regions open on Sundays
skills: ols.clustered-errors, ols.robust-standard-errors
minutes: 8
level: advanced

A ministry sends you a study. Three of twenty regions let their shops open on Sundays from 2015. The authors follow 4,800 shops over forty quarters. They take out what is normal for each shop and each quarter, and report the effect on jobs in a shop.

| Standard errors | Effect on jobs | Error | p |
|---|---|---|---|
| ordinary | 2.1 % | 0.3 | below 0.001 |
| robust (HC3) | 2.1 % | 0.4 | below 0.001 |
| clustered by shop | 2.1 % | 0.5 | below 0.001 |
| clustered by region | 2.1 % | 0.9 | 0.03 |
| wild bootstrap by region | 2.1 % | | 0.21 |

They write: "The effect is significant whichever standard error is used."

step: Which row respects the way the rule was given?
- [x] A row with regions as pieces. :: The rule came to whole regions, and so did whatever else happened there in 2015.
- [ ] Clustered by shop. Shops were followed over time. :: That handles the memory of one shop. It still counts the shops of a region as separate news about the rule.
- [ ] Robust. It makes no assumption about the spread. :: It assumes that each quarter of each shop is a new piece.
explain: Three regions changed, not 720 shops. The pieces are the regions.

step: The last two rows both use regions, and they disagree. Which do you believe?
- [ ] The fourth, because a bootstrap adds noise of its own. :: With a few thousand draws that noise is in the third digit.
- [ ] The fourth, because twenty clusters are enough. :: The number that counts is the smaller side, and that is three.
- [x] The fifth, because only three regions were treated. :: With three treated clusters of twenty, a 5 % test with clustered errors raises 15 % false alarms. The wild bootstrap raises 3 %.
explain: The residuals of three regions are almost used up by the effect they estimate. The formula sees too little doubt exactly where it matters.

step: What may the ministry say?
- [ ] Sunday opening created about 2 % more jobs. :: The study cannot tell the rule from three regions that happened to do well.
- [x] Jobs grew 2 % faster there. The reason is open. :: It keeps the number, and three regions cannot show the reason.
- [ ] Sunday opening created no jobs, as the last p-value shows. :: A p of 0.21 is not evidence of no effect. An effect of 2 % is still the best guess.
explain: Ask for more regions, for the same regions with a made-up starting year, or for a reason why these three moved.

```python check
import numpy as np
from scipy.stats import t as student
rng = np.random.default_rng(3)
G, k, n, S = 20, 3, 600, 60000
Y = rng.normal(size=(S, G))
a, b = Y[:, :k], Y[:, k:]
v = ((a - a.mean(1, keepdims=True))**2).sum(1)/k**2 + ((b - b.mean(1, keepdims=True))**2).sum(1)/(G - k)**2
t = (a.mean(1) - b.mean(1))/np.sqrt(G/(G - 1)*(n - 1)/(n - 2)*v)
assert abs((abs(t) > student.ppf(.975, G - 1)).mean() - 0.15) < 0.006
def size(Y):
    a, b = Y[..., :k], Y[..., k:]
    v = sum(((c - c.mean(-1, keepdims=True))**2).sum(-1)/c.shape[-1]**2 for c in (a, b))
    return abs(a.mean(-1) - b.mean(-1))/np.sqrt(v)
false = 0
for y in Y[:1500]:
    signs = rng.choice([-1., 1.], size=(199, G))
    false += 1 + (size(signs*(y - y.mean())) >= size(y) - 1e-9).sum() <= 10
assert abs(false/1500 - 0.03) < 0.015
assert round(2*student.sf(2.1/0.9, 19), 2) == 0.03 and 4800*3/20 == 720
```
