---
course: panel
module: panel-inference
title: 5 · Clusters and shocks in common
summary: How many facts are in twenty thousand rows? At which level to cluster, what to do when shocks hit everyone at once, and when not to cluster at all.
---

=== read | panel-inference-idea | Both must remember
skills: panel.cluster-level, panel.fe-inference
minutes: 9
level: advanced
figure: panel-hands/memories

Fifty states, twenty years, and twenty people asked in every state each year: 20,000 answers. Half of the states pass a law, each in some year of its own. You regress the answers on the law, with a level for each state and a dummy for each year.

The law is invented. Nobody's life changed.

How often will it come out "significant" at 5 %?

| The standard error treats as separate | How many | False alarms |
|---|---|---|
| people | 20,000 | 43 % |
| states in a given year | 1,000 | 28 % |
| states | 50 | 6 % |

These figures come from 20,000 simulated studies. The shocks to a state are 0.3 times as large as the differences between people, and they fade by a fifth each year.

The first line has been no surprise since Bertrand, Duflo and Mullainathan tried it with real wages. They found an "effect" for up to 45 % of their placebo laws [@bertrand2004]. The second line is the interesting one. The law differs by state and year, so clustering by state and year looks right. It is not even close. Why not?

Because a law is not drawn anew every January. Once passed, it stays. And a shock to a state does not end on New Year's Eve.

::: statement The price of two memories
Let $n$ independent units be seen for $T$ periods, and regress $y_{it}$ on $x_{it}$ with error $\varepsilon_{it}$. Let $x$ and $\varepsilon$ be independent of each other, with mean zero. Let both be stationary: their variances stay the same, and so do their correlations across $k$ periods, $r_x(k)$ and $r_\varepsilon(k)$. For many units the variance of the least-squares slope is the ordinary one, times

$$ {#eq:price}
1 + 2\sum_{k=1}^{T-1}\Big(1 - \frac{k}{T}\Big)\, r_x(k)\, r_\varepsilon(k).
$$
:::

::: proof Count the pairs
The slope misses $\beta$ by $\sum_{i,t} x_{it}\varepsilon_{it}$ over $\sum_{i,t} x_{it}^2$. For many units the lower sum settles at $nT\sigma_x^2$. Units are independent, so the variance of the upper sum is $n$ times that of one unit:

$$
\begin{aligned}
\Var\Big(\sum_t x_t\varepsilon_t\Big) &= \sum_{t,s}\E[x_t x_s]\,\E[\varepsilon_t\varepsilon_s] \\
&= \sigma_x^2\sigma^2 \sum_{t,s} r_x(|t-s|)\, r_\varepsilon(|t-s|).
\end{aligned}
$$

Among the $T^2$ pairs of periods, $T$ are a period with itself, where both correlations are 1. And $2(T-k)$ lie $k$ apart. Take $T$ out of the sum and you have [eq:price]. The ordinary formula keeps only the first term.
:::

The two memories are **multiplied**. An error that remembers does no harm to a regressor that forgets. Suppose a coin decided anew each January which states have the law. Then $r_x$ is zero, and clustering by state and year would do, however long the shocks last. To count people would still be wrong: twenty of them share one coin and one shock.

::: example Three prices
Let both memories fade by a fifth each year, over twenty years. The price is 4.1. Its root is 2, so the ordinary standard error is half of what it should be, and the false alarms are 33 %.

Let the law never change inside a state and the shocks fade as before. The price is 7.0.

The unit may also be a class, and its rows the 25 pupils. Let $x$ be the same for all of them, and let their errors have a correlation of 0.10. Then $r_x = 1$ for every pair, and [eq:price] becomes $1 + 24 \times 0.10 = 3.4$. This is the danger that Moulton warned of in 1990 [@moulton1990]. A small correlation, times many classmates, is not small.
:::

## Which level, then?

The formula answers the question everybody asks. Cluster at the level at which $x$ remembers. That is the level at which somebody *decided* it. A state passed the law, so the state is the cluster, for all of its years together. Not the state in a given year: that would cut the memory of $x$ into pieces.

The clustered formula itself is taught in [Least squares](/lab/ordinary-least-squares/#ols-robust-clusters), and so is [what to do with few clusters](/lab/ordinary-least-squares/#ols-robust-wild).

::: pitfall "We have state effects, so the errors are independent"
A level takes out what is constant in a state. A shock that fades by a fifth each year is not constant. It is still there, and it still ties the years together. The simulation above had a level for every state in it.
:::

::: practice Before you print a standard error
- Who decided $x$, and for how long? Cluster there.
- How many such clusters are there? Print the number beside the slope, and compare with a $t$ law with one degree fewer. Here that turns 6 % into 5 %. With five to thirty clusters the test still rejects too often, and a cluster bootstrap repairs it [@cameron2008].
- How many of them changed? With one treated state the clustered error is far too small, however many others there are: see [Difference in differences](/lab/difference-in-differences/#did-2x2-02).
- Write: "The law was passed by states and stays in force, so we cluster by state (50 clusters, 25 with the law)."

The guide by MacKinnon, Nielsen and Webb is the one to follow [@mackinnon2023].
:::

```python check
import numpy as np
from scipy.stats import norm
def price(rx, re, T):
    k = np.arange(1, T)
    return 1 + 2*((1 - k/T)*rx**k*re**k).sum()
a, b = price(0.8, 0.8, 20), price(1.0, 0.8, 20)
assert (round(a, 1), round(b, 1), round(1 + 24*0.10, 1)) == (4.1, 7.0, 3.4)
assert round(2*norm.sf(1.96/np.sqrt(a)), 2) == 0.33
# the invented law: cell means of 20 people, and the noise inside cells
rng = np.random.default_rng(21)
S, G, T, m = 1000, 50, 20, 20
s = np.empty((S, G, T))
s[..., 0] = 0.3*rng.normal(size=(S, G))
for t in range(1, T):
    s[..., t] = 0.8*s[..., t - 1] + 0.3*0.6*rng.normal(size=(S, G))
c = s + rng.normal(size=(S, G, T))/np.sqrt(m)
inner = rng.chisquare(G*T*(m - 1), S)
start = rng.integers(5, 16, (S, G))
passed = np.argsort(rng.random((S, G)), 1) < G//2
d = ((np.arange(T) >= start[..., None]) & passed[..., None])*1.0
def two(a):
    return (a - a.mean(2, keepdims=True) - a.mean(1, keepdims=True)
            + a.mean((1, 2), keepdims=True))
x, q = two(d), two(c)
xx = (x*x).sum((1, 2))
b = (x*q).sum((1, 2))/xx
e = q - b[:, None, None]*x
people = np.sqrt((inner + m*(e*e).sum((1, 2)))/(G*T*m - G - T)/(m*xx))
cells = np.sqrt(((x*e)**2).sum((1, 2)))/xx
states = np.sqrt(((x*e).sum(2)**2).sum(1)*G/(G - 1))/xx
found = [np.mean(abs(b) > 1.96*se) for se in (people, cells, states)]
assert np.allclose(found, [0.43, 0.28, 0.06], atol=0.03), found
# a coin every January: the cells are enough, the people are not
x = two((rng.random(d.shape) < 0.5)*1.0)
xx = (x*x).sum((1, 2))
b = (x*q).sum((1, 2))/xx
e = q - b[:, None, None]*x
people = np.sqrt((inner + m*(e*e).sum((1, 2)))/(G*T*m - G - T)/(m*xx))
cells = np.sqrt(((x*e)**2).sum((1, 2)))/xx
found = [np.mean(abs(b) > 1.96*se) for se in (people, cells)]
assert np.allclose(found, [0.17, 0.055], atol=0.035), found
```

=== interactive | panel-inference-dial | Two memories, one price
skills: panel.cluster-level
minutes: 6
level: advanced
param: rx | Memory of x from year to year | 0 to 1 by 0.05 | 0.8
param: re | Memory of the error from year to year | 0 to 0.95 by 0.05 | 0.8
param: T | Years | 2 to 40 by 1 | 20

The true slope is zero, so every "significant" result is a false alarm. The line is the formula of the last lesson for this memory of $x$. The two dots are 400 simulated studies of sixty units, with the ordinary error and with the one clustered by unit.

Set one memory to zero, then the other. Then set both to 0.9 and watch what more years do.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

rx, re, T = {{rx}}, {{re}}, int({{T}})
rng = np.random.default_rng(6)
studies, n, k = 400, 60, np.arange(1, T)

def price(rx, re):
    return 1 + 2*((1 - k/T)*rx**k*re**k).sum()

def series(r):
    z = np.empty((studies, n, T))
    z[..., 0] = rng.normal(size=(studies, n))
    for t in range(1, T):
        fresh = rng.normal(size=(studies, n))
        z[..., t] = r*z[..., t - 1] + np.sqrt(1 - r*r)*fresh
    return z

x, e = series(rx), series(re)
xx = (x*x).sum((1, 2))
b = (x*e).sum((1, 2))/xx
u = x*(e - b[:, None, None]*x)
ordinary = np.sqrt(((e*e).sum((1, 2)) - b*b*xx)/(n*T - 1)/xx)
by_unit = np.sqrt((u.sum(2)**2).sum(1)*n/(n - 1))/xx
wrong = [100*np.mean(abs(b) > 1.96*se) for se in (ordinary, by_unit)]
p = price(rx, re)
print(f"price of the two memories {p:.1f}")
print(f"the ordinary error is {1/np.sqrt(p):.0%} of what it should be")
print(f"false alarms: ordinary {wrong[0]:.0f} %, by unit {wrong[1]:.0f} %")

grid = np.linspace(0, 0.98, 60)
line = [200*norm.sf(1.96/np.sqrt(price(rx, r))) for r in grid]
plt.figure(figsize=(6, 3.7))
plt.plot(grid, line, color="C2")
plt.axhline(5, color="C3", ls=":")
plt.plot(re, wrong[0], "o", color="C2", label="ordinary")
plt.plot(re, wrong[1], "o", color="C1", label="clustered by unit")
plt.ylim(0, 80)
plt.legend(loc="upper left")
plt.xlabel("memory of the error")
plt.ylabel("false alarms at 5 %")
```

With the memory of $x$ at zero the whole line lies flat on 5 %: the error may remember as long as it likes. With the memory of the error at zero, both dots sit there too. Let both remember, and more years make it worse. Every new year of the same unit is counted as news, and brings little.

=== read | panel-inference-ways | A shock that everyone feels
skills: panel.two-way-clusters
minutes: 9
level: advanced

Two hundred firms, ten years. In 2008 the returns of all of them fall together, and so does something about all of their balance sheets. Now a year ties the firms to one another, just as a firm ties its years. Clustering by firm does not see that.

Let 30 % of the variation of $x$ and of the error belong to the firm, 30 % to the year, and let the two be unrelated. The true slope is zero.

| Standard error | False alarms, 10 years | 25 years |
|---|---|---|
| ordinary | 64 % | 66 % |
| clustered by firm | 54 % | 44 % |
| clustered by year | 13 % | 9 % |
| clustered both ways | 11 % | 7 % |
| both ways, compared with a $t$ law | 7 % | 6 % |

You need a formula that lets two rows be related if they share the firm *or* the year. Cameron, Gelbach and Miller found one that is easy to remember [@cameron2011], and Thompson wrote it down for firms and years [@thompson2011].

::: statement Two-way clusters
Let $u_{it}$ be the contribution of a row to the error of the slope: $x_{it}$, cleaned of all other regressors, times the residual. Suppose that two rows have related contributions only if they share the firm or the year. Then the variance is estimated by

$$ {#eq:ways}
\hat V = \hat V_{\text{firm}} + \hat V_{\text{year}} - \hat V_{\text{row}},
$$

where each $\hat V$ is the clustered formula for one way of grouping, and in the last every row is a group of its own.
:::

::: proof Nobody is counted twice
The variance of $\sum u_{it}$ is the sum of $\E[u_{it}u_{js}]$ over all pairs of rows. By assumption only pairs with $i = j$ or $t = s$ contribute. The pairs that share the firm are the sum of squares behind $\hat V_{\text{firm}}$, and those that share the year the one behind $\hat V_{\text{year}}$. A pair that shares both is a row with itself. It stands in both sums, so take it out once. That is $\hat V_{\text{row}}$.
:::

## Four things to know about it

**The smaller number counts.** With 200 firms and ten years you have ten clusters where it matters, not two hundred. Compare with a $t$ law with nine degrees of freedom, not with 1.96. The last line of the table does.

**It can shrink.** The formula subtracts. In a small table $\hat V$ can come out below either part, and even below zero. The next lesson shows this on real firms. MacKinnon, Nielsen and Webb have a simple cure: take the largest of the three errors, by firm, by year and both ways [@mackinnon2024].

**It does not see an echo.** Suppose the shock of 2008 is still felt in 2009. Then firm A in 2008 and firm B in 2009 are related, and share neither firm nor year. Two-way clusters miss that pair. Over twenty years, a common shock with a memory of 0.6 doubles the false alarms from 9 % to 18 %. Driscoll and Kraay add up the contributions of each year, and treat the sums as one time series with a memory [@driscoll1998]. That needs many years, and memories that fade: what a firm carries for ever escapes it. Over twenty years it gives 18 %, even against a $t$ law. Chiang, Hansen and Sasaki have a newer formula that allows for an echo [@chiang2026]. They also argue that two-way clusters are still needed when the regression has two-way fixed effects.

**A dummy for every year is not the same thing.** It removes a shock that hits all firms alike. If the shock hits them with unequal force, what is left still moves together. [Module 7](/lab/panel-fixed-random-effects/#panel-factors-idea) is about that.

::: pitfall Many firms are no comfort
"We cluster by firm, because there are 3,000 of them and only twelve years." This picks the formula that has many clusters, not the one that fits the shocks. If firms move together within a year, the 3,000 firms hold about twelve stories.
:::

::: practice In the table
- Show the slope with errors by firm, by year and both ways. If the second is much larger than the first, a common shock is at work.
- Report the largest of the three, and the number of clusters in each direction.
- Use a $t$ law with the smaller number of clusters, less one.
:::

```python check
import numpy as np
from scipy.stats import t as student
rng = np.random.default_rng(31)
def table(S, n, T, echo=0.0):
    def draw():
        f = np.empty((S, 1, T))
        f[:, 0, 0] = rng.normal(size=S)
        for t in range(1, T):
            f[:, 0, t] = echo*f[:, 0, t-1] + np.sqrt(1-echo**2)*rng.normal(size=S)
        return (np.sqrt(0.3)*rng.normal(size=(S, n, 1)) + np.sqrt(0.3)*f
                + np.sqrt(0.4)*rng.normal(size=(S, n, T)))
    x, y = draw(), draw()
    x, y = (v - v.mean((1, 2), keepdims=True) for v in (x, y))
    xx = (x*x).sum((1, 2))
    b = (x*y).sum((1, 2))/xx
    e = y - b[:, None, None]*x
    u = x*e
    row = (u*u).sum((1, 2))
    firm = (u.sum(2)**2).sum(1)*n/(n - 1)
    year = (u.sum(1)**2).sum(1)*T/(T - 1)
    both = np.sqrt(np.maximum(firm + year - row, 0))/xx
    # one sum a year, as a time series that remembers two years
    h = u.sum(1)
    long = (h*h).sum(1)
    for k in (1, 2):
        long = long + 2*(1 - k/3)*(h[:, k:]*h[:, :-k]).sum(1)
    series = np.sqrt(long*T/(T - 1))/xx
    bad = lambda se, c=1.96: np.mean(abs(b) > c*se)
    return [bad(np.sqrt((e*e).sum((1, 2))/(n*T - 2)/xx)),
            bad(np.sqrt(firm)/xx), bad(np.sqrt(year)/xx), bad(both),
            bad(both, student.ppf(0.975, T - 1)),
            bad(series, student.ppf(0.975, T - 1))]
a, b = table(1200, 200, 10), table(500, 200, 25)
assert np.allclose(a[:5], [0.64, 0.54, 0.13, 0.11, 0.07], atol=0.04), a
assert np.allclose(b[:5], [0.66, 0.44, 0.09, 0.07, 0.06], atol=0.06), b
echo = table(600, 200, 20, 0.6)
assert np.allclose([echo[3], echo[5]], 0.18, atol=0.05), echo
assert abs(table(600, 200, 20)[3] - 0.09) < 0.035
```

=== code | panel-inference-firms | One slope, five standard errors
skills: panel.two-way-clusters, panel.cluster-level
minutes: 9
level: advanced

Grunfeld's eleven firms once more: investment on market value and plant, in millions of dollars, with a level for every firm. One regression, one pair of slopes. Then five answers to the question how sure they are.

Before you run it, put the five in order from the smallest to the largest.

```python
import numpy as np
import statsmodels.api as sm

g = sm.datasets.grunfeld.load_pandas().data
g = g.sort_values(["firm", "year"])
n, T = 11, 20
names = ["value", "capital"]
data = g[["invest"] + names].to_numpy().reshape(n, T, 3)
data = data - data.mean(1, keepdims=True)
y, X = data[..., 0], data[..., 1:]

A = np.linalg.inv(np.einsum("itj,itk->jk", X, X))
b = A @ np.einsum("itj,it->j", X, y)
e = y - X @ b
u = X*e[..., None]

def spread(groups):
    # one row a group: the sum of its contributions
    return A @ (groups.T @ groups) @ A

row = spread(u.reshape(n*T, 2))
firm = spread(u.sum(1))*n/(n - 1)
year = spread(u.sum(0))*T/(T - 1)
answers = {"ordinary": A*(e*e).sum()/(n*T - n - 2),
           "robust": row, "by firm": firm, "by year": year,
           "both ways": firm + year - row}

print(f"{'slope':10} {b[0]:8.3f} {b[1]:8.3f}   (value, plant)")
for name, V in answers.items():
    v, k = np.sqrt(np.diag(V))
    print(f"{name:10} {v:8.3f} {k:8.3f}")
```

For plant the ordinary error is 0.017 and the one by firm 0.052, three times as large. Two things are missing from the ordinary one, and the larger is not the one you have just read about.

Let the noise differ from row to row, and 0.017 becomes 0.041. General Motors has both the largest changes of plant and the largest surprises. Let the years of a firm be related as well, and 0.041 becomes 0.052. So memory is the smaller part here. The slope of 0.31 survives both.

Now read the column for market value. By firm 0.015, by year 0.017, both ways 0.013. Allowing for *more* kinds of relation gave a *smaller* error. That is the subtraction at work: what was taken out as counted twice is larger than what either grouping brought in. A smaller number here is noise in the formula, not news about the shocks. So print the largest of the three, 0.017, and do not trust its last digit. The robust error is 0.019, and eleven clusters are few.

```python check
get = lambda V: tuple(round(v, 3) for v in np.sqrt(np.diag(V)))
assert tuple(round(v, 3) for v in b) == (0.110, 0.310)
assert get(answers["ordinary"]) == (0.011, 0.017)
assert get(firm) == (0.015, 0.052) and get(year) == (0.017, 0.031)
assert get(answers["both ways"]) == (0.013, 0.045)
assert get(row) == (0.019, 0.041)
```

=== codechallenge | panel-inference-sandwich | Write the two-way error
skills: panel.two-way-clusters
minutes: 12
level: advanced

Eighty firms over thirty years. `x` is advertising and `y` is returns, both cleaned of their means, and advertising truly does nothing. Compute the slope `b`, the contributions `u` of the rows, and the three sums `rows`, `firms` and `years`. Then compute the standard error `se` that allows for both ways. No small-sample factors are needed.

```python starter
import numpy as np

rng = np.random.default_rng(17)
n, T = 80, 30

def shared():
    # a part of the firm, a part of the year, and the row's own
    return (0.5*rng.normal(size=(n, 1)) + 0.6*rng.normal(size=(1, T))
            + 0.6*rng.normal(size=(n, T)))

x, y = shared(), shared()
x, y = x - x.mean(), y - y.mean()

b = ...
u = ...      # an n by T table: x times the residual
rows = ...   # every row a group of its own
firms = ...  # one sum a firm, then squares
years = ...  # one sum a year, then squares
se = ...
```

```python tests
right = (x*y).sum()/(x*x).sum()
assert np.isclose(b, right), "b: the least-squares slope"
r = x*(y - right*x)
assert np.shape(u) == (n, T), "u: one contribution for each row"
assert np.allclose(u, r), "u: x times the residual"
one, two, three = (r**2).sum(), (r.sum(1)**2).sum(), (r.sum(0)**2).sum()
assert np.isclose(rows, one), "rows: square first, then add"
assert np.isclose(firms, two), "firms: add over the years, then square"
assert np.isclose(years, three), "years: add over the firms, then square"
V = two + three - one
right_se = np.sqrt(V)/(x*x).sum()
assert np.isclose(se, right_se), "root of firms + years - rows, over x'x"
plain = np.sqrt(((y - right*x)**2).sum()/(n*T - 2)/(x*x).sum())
print(f"The slope is {b:.3f}, and the truth is 0.")
print(f"t with the ordinary error {b/plain:.1f}, both ways {b/se:.1f}.")
```

```python solution
import numpy as np

rng = np.random.default_rng(17)
n, T = 80, 30

def shared():
    return (0.5*rng.normal(size=(n, 1)) + 0.6*rng.normal(size=(1, T))
            + 0.6*rng.normal(size=(n, T)))

x, y = shared(), shared()
x, y = x - x.mean(), y - y.mean()

b = (x*y).sum()/(x*x).sum()
u = x*(y - b*x)
rows = (u**2).sum()
firms = (u.sum(1)**2).sum()
years = (u.sum(0)**2).sum()
se = np.sqrt(firms + years - rows)/(x*x).sum()
```

hint: The residual is `y - b*x`, and a contribution is `x` times it.
hint: `u.sum(1)` adds over the years and leaves one number a firm. Square after adding.
hint: `se = np.sqrt(firms + years - rows)/(x*x).sum()`.
success: Three sums of squares turned a discovery into the accident it was.

=== read | panel-inference-coin | Who held the lottery?
skills: panel.cluster-level
minutes: 9
level: advanced

"Cluster to be safe." You will hear it from referees, and in most panels it is good advice. Here is a design where it is wrong by a factor of five.

Fifty states, all of them in the data, with 200 people each. For every person a coin decides who gets a training course. The course helps in some states and not in others. Toss all the coins again and again, and you can see how much the estimate really moves.

| The coin is tossed for | Effects across states | True spread | Robust error | Clustered by state |
|---|---|---|---|---|
| each person | the same | 0.028 | 0.028 | 0.028 |
| each person | different | 0.029 | 0.031 | 0.146 |
| each state | the same | 0.274 | 0.028 | 0.277 |
| each state | different | 0.305 | 0.031 | 0.337 |

If the coin is tossed for states, clustering is right and the robust error is ten times too small. If it is tossed for people, clustering is at best useless. In the second line it is five times too large. Yet the answers inside a state are as alike in the second line as in the third. So being alike is not what decides.

::: statement What clustering charges for
Let $G$ states of equal size be all the states there are. Let an independent coin with chance one half assign each person, and let the effect in state $g$ be $\tau_g$. In large states the clustered variance of the difference in means is about

$$ {#eq:charge}
V_{\text{robust}} + \frac{1}{G}\cdot\frac{1}{G}\sum_{g}(\tau_g - \bar\tau)^2 .
$$

The true variance over all tosses of the coins is, on average, no larger than $V_{\text{robust}}$.
:::

::: proof Where the extra term comes from
Let $m$ people live in each state, $N = Gm$. Write $y_i(1)$ and $y_i(0)$ for what person $i$ would show with the course and without it, and $\tau_i$ for the difference. Code the coin as $\pm\frac12$. A treated person contributes $u_i = \frac12(y_i(1) - \bar y(1))$ to the error of the slope, an untreated one $u_i = -\frac12(y_i(0) - \bar y(0))$. Averaged over the coin, $u_i$ has the mean $\frac14(\tau_i - \bar\tau)$.

*The truth.* The coins are independent. So the variance of the whole sum is the sum of all $\Var(u_i)$.

*The robust formula* adds up the squares $u_i^2$. The mean of a square is the variance plus the squared mean. So on average it is never too small, which is the last sentence of the statement.

*The clustered formula* squares the sum over a state. The mean of this square is the variances of the state's $u_i$, added up, plus the square of the state's own mean $\frac{m}{4}(\tau_g - \bar\tau)$. The first part is nearly what the robust formula adds up, if the state is large. The second part is new. Over all states it comes to $\sum_g \frac{m^2}{16}(\tau_g - \bar\tau)^2$.

The sum of squares under the slope is $N/4$. Divide by its square, and the addition is $\frac{1}{G^2}\sum_g(\tau_g - \bar\tau)^2$.
:::

The extra term has a meaning. Suppose that these fifty states had been drawn from a much larger set, and that you wanted to speak about all of it. Another draw would bring other states with other effects, and the extra term measures that. But there is no larger set here. **Clustering charges you for a lottery over states that nobody held.**

## Two questions instead of a habit

Abadie, Athey, Imbens and Wooldridge put the decision on this ground [@abadie2023].

- **How were the data sampled?** If clusters were drawn from many more than you see, and you want to speak about all of them, cluster.
- **How was the treatment given out?** If it was given to whole clusters, cluster at that level.

If neither holds, do not cluster, however alike the residuals in a cluster are. And there are cases in between. The data may hold a large share of all clusters, with the treatment partly mixed within them. Then the clustered error can be far too large, and the paper has a formula of its own.

In a panel the treatment decides nearly always. The law was given to a state for good, so the state is the cluster. This module began there, and here is the reason under the rule.

::: pitfall Clustering by everything in reach
Age group, industry, sex: residuals are alike in all of these. Nobody sampled the sexes or drew lots between industries. Clustering by them answers a question that was not asked, usually with very few clusters.
:::

::: practice One sentence that a referee will accept
- "The course was assigned person by person in all fifty states; errors are robust and not clustered."
- "The reform was adopted by municipalities; errors are clustered by municipality (290)."
- If you want to speak about states you did not see, say so, and then cluster.
:::

```python check
import numpy as np
rng = np.random.default_rng(31)
G, m = 50, 200
g = np.repeat(np.arange(G), m)
def spreads(effects, who, sets=10, R=60):
    # ten sets of people, sixty tosses of the coins for each
    out = []
    for _ in range(sets):
        home, noise = rng.normal(size=G)[g], rng.normal(size=G*m)
        tau = rng.normal(size=G)
        tau = (tau - tau.mean())/tau.std()
        for _ in range(R):
            if who == "person":
                d = (rng.random(G*m) < 0.5)*1.0
            else:
                d = np.isin(g, rng.permutation(G)[:G//2])*1.0
            y = home + noise + d*(0.5 + effects*tau[g])
            x = d - d.mean()
            xx = x @ x
            b = x @ y/xx
            u = x*(y - y.mean() - b*x)
            c = np.bincount(g, u)
            out.append(((b - 0.5)**2, u @ u/xx**2, c @ c*G/(G - 1)/xx**2))
    return np.sqrt(np.mean(out, 0))
told = {(0, "person"): (0.028, 0.028, 0.028), (1, "person"): (0.029, 0.031, 0.146),
        (0, "state"): (0.274, 0.028, 0.277), (1, "state"): (0.305, 0.031, 0.337)}
for (effects, who), row in told.items():
    got = spreads(effects, who)
    assert np.allclose(got, row, rtol=0.12), (effects, who, got)
assert abs(np.sqrt(0.031**2 + 1/50) - 0.146) < 0.002
# the coin decides less than the robust formula says, by the spread of the effects
assert abs(np.sqrt(0.0311**2 - 1/(G*m)) - 0.0294) < 0.0005
```

=== quiz | panel-inference-level | Forty thousand restaurants
skills: panel.cluster-level
minutes: 4
level: advanced

Counties raise their minimum wage at different dates and keep it. You have 40,000 restaurants in 600 counties, month by month for eight years. At which level do you cluster?

- [ ] By restaurant, which is seen 96 times. :: Two restaurants in one county share every shock and the same law. That tie would be ignored.
- [ ] By county and month, where the wage is recorded. :: It is set once and then stays. Cutting the months apart throws away the memory of the law.
- [ ] By restaurant and by month, both ways. :: Neither grouping holds the pair that matters: two restaurants of one county in different months.
- [x] By county, all months together. :: The county decided, and its decision lasts.
hint: Who decided the wage, and for how long?
explain: Cluster where the regressor was decided, over all the time that the decision lasts. There are 600 clusters, and that is the number to print.

=== numeric | panel-inference-classes | A small correlation, forty times
skills: panel.cluster-level
minutes: 4
level: advanced

A new textbook is given to whole classes of 41 pupils. The errors of two pupils in one class have a correlation of 0.06. By what factor is the ordinary standard error too small?

answer: 1.84
tol: 0.02
hint: The variance grows by 1 + (m − 1)ρ. The standard error grows by its root.
explain: The variance is larger by $1 + 40 \times 0.06 = 3.4$, and the root of 3.4 is 1.84. A $t$ ratio of 3 is in truth a ratio of 1.6.

```python check
answer = (1 + 40*0.06)**0.5
assert round(3/answer, 1) == 1.6
```

=== multi | panel-inference-common | A crisis that hits firms unequally
skills: panel.two-way-clusters
minutes: 5
level: advanced

In some years a shock hits all firms, and some of them much harder than others. It is over by the next year. The regressor also has years in which all firms move, and it moves most in the same firms. The years of the one have nothing to do with the years of the other. There are 500 firms and 30 years. Which of these give a sound standard error? Choose every one that does.

- [ ] Clustering by firm. :: It treats firms in the same year as separate. Here both the regressor and the error tie them together.
- [ ] A dummy for every year, with errors clustered by firm. :: The dummies remove the average of each year. What the same firms feel beyond it still moves together, in both.
- [x] Clustering by year, if a firm's own errors do not remember. :: Then all related pairs share the year, and thirty clusters are workable with a $t$ law.
- [x] Clustering both ways. :: It allows for the shared year and for a firm's own memory.
hint: For each choice ask which related pairs it leaves out.
explain: The year ties the rows, and unequal force keeps the tie alive after the dummies. A choice is sound if every related pair of rows lies in one of its groups. If the regressor had no years of its own, clustering by firm would do: a tie must sit in both to cost anything.

=== case | panel-inference-referee | Three thousand firms, twelve years
skills: panel.two-way-clusters, panel.cluster-level
minutes: 7
level: advanced

A paper asks whether firms with more cash earn higher returns. It has 36,000 rows. The authors write: "We cluster by firm, since 3,000 clusters are plenty and twelve years would be too few."

| Return on cash holdings | |
|---|---|
| Slope | 0.060 |
| Standard error, ordinary | (0.008) |
| clustered by firm | (0.010) |
| clustered by year | (0.031) |
| clustered by firm and year | (0.032) |

step: What do the four errors say about the shocks?
- [x] The firms of one year move together. :: Grouping by year nearly quadruples the error. That is where the ties are.
- [ ] A firm's own shocks last for many years. :: Grouping by firm raises the error a little, from 0.008 to 0.010. That is not where the action is.
- [ ] The errors disagree, so none of them can be used. :: They follow a clear pattern, and it has a plain reading.
explain: Each way of grouping lets one kind of relation in. The one that changes the error most points to the shocks that matter.

step: What do you answer to the authors' sentence?
- [ ] Right: a formula with twelve clusters cannot be trusted. :: Few clusters call for care and a $t$ law. They do not make the common shocks disappear.
- [ ] Wrong: with this many firms, cluster by industry. :: Nothing in the table points to industries.
- [x] Wrong: the shocks choose the grouping, not the count. :: With shared years there are about twelve independent stories, whichever formula is printed.
explain: Many clusters make a formula reliable for the relations it allows. By firm it does not allow the ones that are there.

step: Compare 0.060 and 0.032 with a $t$ law with eleven degrees of freedom, whose 95 % point is 2.20. What may the paper say?
- [ ] Cash raises returns, with a $t$ ratio of 6. :: That is the ratio with the error by firm, which leaves out the common shocks.
- [x] These twelve years cannot settle the question. :: The interval runs from −0.01 to 0.13.
- [ ] Cash makes no difference to returns. :: The interval holds zero, and it also holds 0.13.
explain: 0.060 plus and minus 2.20 × 0.032 is −0.010 to 0.130. More firms would not narrow it. More years would.

```python check
lo, hi = 0.060 - 2.20*0.032, 0.060 + 2.20*0.032
from scipy.stats import t as student
assert (round(lo, 2), round(hi, 2), round(student.ppf(0.975, 11), 2)) == (-0.01, 0.13, 2.20)
```
