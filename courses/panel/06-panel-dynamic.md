---
course: panel
module: panel-dynamic
title: 6 · Dynamic panels
summary: When yesterday's outcome stands on the right-hand side, fixed effects are wrong however many units you have. What the past itself can do about it, and a test that cannot say no.
---

=== read | panel-dynamic-idea | The luck that hides in an average
skills: panel.nickell-bias, panel.dynamic-panel
minutes: 10
level: advanced
figure: panel-hands/halves

A firm that hired many people last year hires many this year. Is that habit, or is it a firm that always hires many?

The two look alike in a table, and they call for opposite policies. If it is habit, a push today is still felt in three years. If it is only the level of the firm, the push is gone next year.

So put last year on the right-hand side, and give each firm a level of its own:

$$ {#eq:memory}
y_{it} = \alpha_i + \rho\, y_{i,t-1} + \varepsilon_{it}.
$$

This is what the first modules taught you to do. Here is what comes out for a hundred thousand simulated firms. Their true memory is 0.50, and their levels scatter as much as the shocks of a year.

| Rows per firm | Pooled | Fixed effects |
|---|---|---|
| 3 | 0.88 | −0.04 |
| 5 | 0.88 | 0.17 |
| 10 | 0.88 | 0.34 |
| 30 | 0.88 | 0.45 |

The pooled slope takes levels for memory, and is too high. Fixed effects go wrong the other way. With five rows a firm they lose two thirds of the memory. A hundred thousand firms do not help, and ten million would not either.

## Where today's luck gets in

Take the five rows of one firm. The regressor of row 5 is $y_4$, and $y_4$ holds the shock of year 4. The regressor of row 4 is $y_3$, with the shock of year 3. So the *average* regressor holds the shocks of years 1 to 4.

Now subtract that average from row 2. You have just put a slice of $\varepsilon_2$, with a minus sign, into the regressor of the very row whose error is $\varepsilon_2$. A lucky year pulls its own regressor down.

Module 1 warned about outcomes that feed back into $x$. This is the purest case there is: this year's $y$ *is* next year's $x$.

::: statement Nickell's bias
In [eq:memory] let $|\rho| < 1$, and let the process have run for a long time. The $\varepsilon_{it}$ are independent, with mean zero and one variance, and unrelated to $\alpha_i$. Each unit gives $T$ rows. As the number of units grows with $T$ fixed, the within slope settles at

$$ {#eq:nickell}
\begin{aligned}
& \rho \;-\; \frac{(1+\rho)\,A}{T - 1 - \dfrac{2\rho A}{1-\rho}}, \\
& A = 1 - \frac{1-\rho^T}{T(1-\rho)}.
\end{aligned}
$$

For $T$ that is not too small the bias is about $-(1+\rho)/(T-1)$.
:::

Look for the number of units in the formula. It is not there. Nor are the size of the shocks and the spread of the levels. Stephen Nickell worked this out in 1981 [@nickell1981].

::: proof Two sums over pairs of years
Write $w_t = y_{i,t-1}$ for the regressor of row $t$. The within slope misses $\rho$ by $\E[\sum_t (w_t - \bar w)\varepsilon_t]$ over $\E[\sum_t (w_t - \bar w)^2]$. The level drops out of both, so set it to zero.

*Above the line.* The regressor $w_t$ is older than $\varepsilon_t$, so $\E[w_t\varepsilon_t] = 0$ and only $-\E[\bar w \sum_t \varepsilon_t]$ is left. The value $w_s = y_{s-1}$ holds the shock $\varepsilon_t$ with weight $\rho^{\,s-1-t}$ if $t \le s-1$. Adding up over all rows $s$ after $t$, then over $t$:

$$
\begin{aligned}
\E\Big[\bar w \sum_t \varepsilon_t\Big] &= \frac{\sigma^2}{T}\sum_{t=1}^{T}\frac{1-\rho^{\,T-t}}{1-\rho} \\
&= \frac{\sigma^2}{1-\rho}\Big[1 - \frac{1-\rho^T}{T(1-\rho)}\Big] = \frac{\sigma^2 A}{1-\rho}.
\end{aligned}
$$

*Below the line.* With $\Var(w_t) = \sigma^2/(1-\rho^2)$ and $\Cov(w_t, w_{t+k}) = \rho^k\Var(w_t)$, the sum is $T\Var(w_t) - T\Var(\bar w)$. In $T^2\Var(\bar w)$ there are $T$ variances and $2(T-k)$ covariances at distance $k$. By the same summation $\sum_k (T-k)\rho^k = \rho T A/(1-\rho)$, so

$$
\E\Big[\sum_t (w_t-\bar w)^2\Big] = \frac{\sigma^2}{1-\rho^2}\Big[T - 1 - \frac{2\rho A}{1-\rho}\Big].
$$

Divide the first by the second, with its minus sign. Since $(1-\rho^2)/(1-\rho) = 1+\rho$, this is [eq:nickell].
:::

::: example Five rows, by hand
Let $\rho = 0.5$ and $T = 5$. Then $1-\rho^T = 0.969$ and $A = 1 - 0.969/2.5 = 0.6125$. The bias is $-1.5 \times 0.6125$ over $4 - 1.225$, which is −0.33. So 0.50 is reported as 0.17, as in the table.
:::

::: pitfall Thirty years are not many
With thirty rows and $\rho = 0.5$ the bias is only −0.05. But with 1,000 firms the standard error is about 0.005. The interval is narrow, and its centre is ten standard errors from the truth. What matters is the bias *against the standard error*, and the second shrinks with every firm you add.
:::

::: practice The bracket
- Run both, pooled and fixed effects. When levels differ and $\rho$ is positive, the first is too high and the second too low. **A believable estimate lies between them.**
- Count $T$ as rows per unit in the regression, not as years in the data. The first year is spent on the lag.
- Do not report the fixed-effects slope of a lag without a correction. The next lessons show two. Other regressors in the same line are pulled along with it.
- The memory also sets the long run. A lasting step in another regressor is worth $\beta$ at once and $\beta/(1-\rho)$ in the end. That is $2\beta$ with a memory of 0.5, and only $1.2\beta$ with the 0.17 of the table.
- The formula is for a process that has settled. New firms that are still growing towards their size show the memory on their way, and the bias is smaller.
:::

```python check
import numpy as np
def limit(r, T):
    A = 1 - (1 - r**T)/(T*(1 - r))
    return r - (1 + r)*A/(T - 1 - 2*r*A/(1 - r))
assert [round(limit(0.5, T), 2) for T in (3, 5, 10, 30)] == [-0.04, 0.17, 0.34, 0.45]
A = 1 - (1 - 0.5**5)/2.5
assert (round(1 - 0.5**5, 3), round(A, 4), round(limit(0.5, 5) - 0.5, 2)) == (0.969, 0.6125, -0.33)
assert (1/(1 - 0.5), round(1/(1 - limit(0.5, 5)), 1)) == (2, 1.2)
rng = np.random.default_rng(1)
n, T, r = 40000, 10, 0.5
a = rng.normal(size=n)
y = [a/(1 - r) + rng.normal(size=n)/np.sqrt(1 - r*r)]
for t in range(T):
    y.append(a + r*y[-1] + rng.normal(size=n))
y = np.array(y).T
L, Y = y[:, :-1], y[:, 1:]
own = lambda v: v - v.mean(1, keepdims=True)
assert abs((own(L)*own(Y)).sum()/(own(L)**2).sum() - limit(r, T)) < 0.006
l = L - L.mean()
assert abs((l*Y).sum()/(l*l).sum() - 0.875) < 0.006
assert round((0.75/30000)**0.5, 3) == 0.005 and round(limit(0.5, 30) - 0.5, 2) == -0.05
# a process that starts far from its level: the bias is smaller
y = [a + 2*rng.normal(size=n)]
for t in range(T):
    y.append(0.5*a + r*y[-1] + 0.5*rng.normal(size=n))
y = np.array(y).T
L, Y = own(y[:, :-1]), own(y[:, 1:])
assert limit(r, T) + 0.05 < (L*Y).sum()/(L*L).sum() < r
```

=== interactive | panel-dynamic-dial | More firms, the same mistake
skills: panel.nickell-bias
minutes: 6
level: advanced
param: rho | True memory ρ | 0 to 0.95 by 0.05 | 0.5
param: T | Rows per firm | 2 to 30 by 1 | 5
param: n | Number of firms | 50 to 300 by 50 | 100

A hundred and fifty studies of the same world. The left hill is what fixed effects report, the right one what pooling reports. The dotted line is the truth.

Raise the number of firms first, and say what moves. Then raise the number of rows.

```python
import numpy as np
import matplotlib.pyplot as plt

rho, T, n = {{rho}}, int({{T}}), int({{n}})
rng = np.random.default_rng(4)
studies = 150

level = rng.normal(size=(studies, n))
y = level/(1 - rho) + rng.normal(size=(studies, n))/np.sqrt(1 - rho**2)
rows = [y]
for t in range(T):
    y = level + rho*y + rng.normal(size=(studies, n))
    rows.append(y)
y = np.stack(rows, 2)
before, now = y[..., :-1], y[..., 1:]

def slopes(a, b):
    return (a*b).sum((1, 2))/(a*a).sum((1, 2))

every = lambda v: v - v.mean((1, 2), keepdims=True)
own = lambda v: v - v.mean(2, keepdims=True)
pooled = slopes(every(before), every(now))
within = slopes(own(before), own(now))
A = 1 - (1 - rho**T)/(T*(1 - rho))
nickell = rho - (1 + rho)*A/(T - 1 - 2*rho*A/(1 - rho))
print(f"truth          {rho:.2f}")
print(f"fixed effects  {within.mean():z.2f}   Nickell says {nickell:z.2f}")
print(f"pooled         {pooled.mean():.2f}")

plt.figure(figsize=(6, 3.7))
bins = np.linspace(-0.9, 1.05, 100)
plt.hist(within, bins=bins, color="C1", alpha=0.85,
         label="fixed effects")
plt.hist(pooled, bins=bins, color="C2", alpha=0.85, label="pooled")
plt.axvline(rho, color="C3", ls=":", label="the truth")
plt.legend()
plt.yticks([])
plt.xlabel("reported memory")
```

More firms make both hills narrow, each around its own wrong number. More rows walk the left hill home, slowly: twice the rows, half the distance. The right hill does not move at all, because no number of rows removes a level that nobody took out.

=== read | panel-dynamic-past | Let the past speak for itself
skills: panel.dynamic-panel
minutes: 10
level: advanced

The model is still the one with a level and a memory,

$$ {#eq:model}
y_{it} = \alpha_i + \rho\, y_{i,t-1} + \varepsilon_{it}.
$$

Subtracting averages mixed the years. So take the level out in a way that touches only neighbours. Subtract last year:

$$ {#eq:change}
\Delta y_{it} = \rho\,\Delta y_{i,t-1} + \Delta\varepsilon_{it}.
$$

The level is gone and no average was used. But the regressor holds $\varepsilon_{i,t-1}$, and so does the error, with a minus sign. Least squares on changes is worse than before. It settles at $(\rho - 1)/2$, which is −0.25 for $\rho = 0.5$.

What you need is something that knows about $\Delta y_{i,t-1}$ and cannot know about the two shocks. Ask what was already written down when year $t-1$ began. The level $y_{i,t-2}$ was. No later shock can have touched it. And it does say something about the next change, because a firm that stands far above its usual level tends to come down.

That is an instrument, and it is free. It comes from the firm's own past. Anderson and Hsiao suggested it in 1981 [@andersonhsiao1981].

If $y_{i,t-2}$ is innocent, so is every value before it. Arellano and Bond took them all [@arellano1991].

::: statement What the past may testify
In [eq:model] let the shocks $\varepsilon_{it}$ have mean zero. Let them be uncorrelated from year to year, and uncorrelated with $\alpha_i$ and with the first value $y_{i0}$. Then for every year $t = 2, \dots, T$ and every $s \le t-2$,

$$ {#eq:moments}
\E\big[\,y_{is}\,(\Delta y_{it} - \rho\,\Delta y_{i,t-1})\,\big] = 0.
$$

These are $T(T-1)/2$ conditions for a single unknown.
:::

::: proof Who knew what, and when
Follow [eq:model] back to the start. The value $y_{is}$ is a weighted sum of $y_{i0}$, $\alpha_i$ and the shocks $\varepsilon_{i1}, \dots, \varepsilon_{is}$. The bracket is $\varepsilon_{it} - \varepsilon_{i,t-1}$. As $s \le t-2$, neither of these two shocks is in the sum, and by assumption each is uncorrelated with all that is.

Year $t$ has the $t-1$ witnesses $y_{i0}, \dots, y_{i,t-2}$. Adding $1 + 2 + \dots + (T-1)$ gives the count.
:::

How to weigh many conditions for one unknown is the subject of [the course on GMM](/lab/generalized-method-of-moments/#gmm-efficient-01). Here two other questions decide whether you should believe the answer.

## Does the past have anything to say?

The witness must know something about the change it speaks for. How much of the variation of $\Delta y_{i,t-1}$ does $y_{i,t-2}$ explain, when levels and shocks have the same spread?

| Memory ρ | Share explained |
|---|---|
| 0.50 | 6 % |
| 0.80 | 1 % |
| 0.95 | 0.06 % |

With a long memory the past falls silent, exactly where people most want to use it. This is a [weak instrument](/lab/instrumental-variables-2sls/#iv2sls-weak-idea). One of them alone gives wild estimates. Many together drag the estimate towards fixed effects.

Blundell and Bond add a second set of witnesses: past *changes* for equations in *levels*. Their simulations show a "dramatic improvement" [@blundell1998]. The price is one more belief. How far a firm stood from its own usual level when the data began must have nothing to do with that level. New firms that are still growing towards their size break it.

## Are the shocks really without memory?

If $\varepsilon_{it}$ carries over from year to year, $y_{i,t-2}$ knows about it, and [eq:moments] fails. This can be checked. Neighbouring changes of the error share a shock, so they are related by construction. Changes *two* years apart share none. If the residuals of [eq:change] are correlated at a distance of two years, the witnesses are not innocent. Arellano and Bond gave this test in the same paper.

::: pitfall Outside the bracket
A long memory, few firms, and an estimate of 1.3 with a small standard error. The software prints it without a word. The bracket says at once that it cannot be right: it lies above the pooled slope, which is already too high.
:::

::: practice What belongs in the table
- Pooled and fixed effects as the two ends of the bracket, and your estimate between them.
- The test of the residuals at a distance of two years.
- The number of instruments beside the number of units. The next lesson but one shows what happens when nobody counts.
:::

```python check
import numpy as np
def share(r):
    # levels and shocks of variance one; covariance with the next change
    var, cov = 1/(1 - r)**2 + 1/(1 - r*r), -1/(1 + r)
    return cov**2/(var*2/(1 + r))
assert [round(100*share(r), 2) for r in (0.5, 0.8, 0.95)] == [6.25, 1.0, 0.06]
assert -(1 - 0.5)/2 == -0.25
rng = np.random.default_rng(2)
n, r = 400000, 0.8
a = rng.normal(size=n)
y0 = a/(1 - r) + rng.normal(size=n)/np.sqrt(1 - r*r)
y1 = a + r*y0 + rng.normal(size=n)
assert abs(np.corrcoef(y0, y1 - y0)[0, 1]**2 - share(r)) < 0.001
```

=== code | panel-dynamic-firms | Arellano and Bond in fifty lines
skills: panel.dynamic-panel, panel.instrument-count
minutes: 13
level: advanced

A hundred firms, fifteen rows each, a true memory of 0.80 and shocks without memory. The estimator is written out: one condition for each pair of a year and an older level, weighed twice. `lags` says how many older levels each year may call. `collapse` adds up the conditions that lie the same distance apart, which leaves a handful. You can take `gmm` as a box and read only what comes out of it.

The first two columns are the number of conditions and the estimate. The other two ask whether the conditions contradict each other. This is Hansen's $J$, and a small $p$ value is an objection. Compare the estimates with the truth. Then set `echo = 0.3`, so that the shocks carry over and every witness is guilty, and read only the last column.

```python
import numpy as np
from scipy.stats import chi2

rng = np.random.default_rng(10)
n, T, truth = 100, 15, 0.80
echo = 0.0  # then try 0.3

level, shock = rng.normal(size=n), rng.normal(size=n)
y, years = level/(1 - truth), []
for t in range(60):
    shock = echo*shock + rng.normal(size=n)
    y = level + truth*y + shock
    years.append(y)
y = np.array(years[-T - 1:]).T

def slope(a, b):
    return (a*b).sum()/(a*a).sum()

own = lambda v: v - v.mean(1, keepdims=True)
L, Y = y[:, :-1], y[:, 1:]
print(f"pooled          {slope(L - L.mean(), Y - Y.mean()):.2f}")
print(f"fixed effects   {slope(own(L), own(Y)):.2f}")

def gmm(y, lags, collapse=False):
    # the level of year s speaks for the change of year t
    t, s = np.array([(t, s) for t in range(2, T + 1)
                     for s in range(max(0, t - 1 - lags), t - 1)]).T
    change, Z = np.diff(y), y[:, s]
    now, before = change[:, t - 1], change[:, t - 2]
    K = np.eye(len(t))
    if collapse:
        K = 1.0*((t - s)[:, None] == np.unique(t - s))
    zx, zy = K.T @ (Z*before).sum(0), K.T @ (Z*now).sum(0)
    # first weights: neighbouring changes share a shock
    H = 2.0*(t[:, None] == t) - 1.0*(abs(t[:, None] - t) == 1)
    W = np.linalg.pinv(K.T @ ((Z.T @ Z)*H) @ K)
    r = (zx @ W @ zy)/(zx @ W @ zx)
    # second weights: the noise that the first round found, by firm
    G = (Z*(now - r*before)) @ K
    W = np.linalg.pinv(G.T @ G)
    r = (zx @ W @ zy)/(zx @ W @ zx)
    miss, m = zy - r*zx, len(zx)
    J = miss @ W @ miss
    return r, m, J, chi2.sf(J, m - 1)

print("conditions  estimate  Hansen's J  p value")
for lags, collapse in ((2, True), (99, True), (2, False),
                       (4, False), (99, False)):
    r, m, J, p = gmm(y, lags, collapse)
    print(f"{m:10} {r:9.2f} {J:11.1f} {p:8.3f}")
```

With honest shocks all five estimates lie between the two ends of the bracket, and they sink as conditions are added. Every extra condition explains a little more of the regressor by accident, and that pulls the answer towards fixed effects. But one panel is one draw. With another seed the lines may change places, and the next lesson has the averages.

With `echo = 0.3` nothing is innocent any more. The first three lines say so, with $p$ values below 0.02. The last line, with 105 conditions, says 0.59: no objection. The more witnesses you call, the less the court can hear. The next lesson proves that it is worse than that. In this line, no data at all could bring $p$ below 0.59.

```python check
calls = ((2, True), (99, True), (2, False), (4, False), (99, False))
found = [gmm(y, *a) for a in calls]
assert [f[1] for f in found] == [2, 14, 27, 50, 105]
low, high = slope(own(L), own(Y)), slope(L - L.mean(), Y - Y.mean())
r = [f[0] for f in found]
assert low < r[4] < r[3] < r[2] < r[1] < r[0] < high
rng = np.random.default_rng(10)
level, shock = rng.normal(size=n), rng.normal(size=n)
y, years = level/(1 - truth), []
for t in range(60):
    shock = 0.3*shock + rng.normal(size=n)
    y = level + truth*y + shock
    years.append(y)
y = np.array(years[-T - 1:]).T
p = [gmm(y, *a)[3] for a in calls]
assert max(p[:3]) < 0.02 and round(p[4], 2) == 0.59, p
```

=== read | panel-dynamic-count | The test that cannot say no
skills: panel.instrument-count
minutes: 9
level: advanced

When there are more conditions than unknowns, they can contradict each other, and Hansen's $J$ measures by how much. A small $p$ value means that some witness is lying. Authors print a large one with relief.

Here are 3,000 simulated panels of a hundred firms with fifteen rows each. The shocks carry over from year to year with a memory of 0.3, so *every* instrument is invalid. How often does $J$ notice, at 5 %?

| Instruments | $J$ rejects |
|---|---|
| 2 | 96 % |
| 27 | 90 % |
| 50 | 47 % |
| 60 | 15 % |
| 69 | 1 % |
| 105 | 0 % |

The test does not get better with more evidence. It goes blind. And it is not a matter of bad luck.

::: statement J has a ceiling
Let $g_i$ hold the $m$ conditions of unit $i$, evaluated at the first-round estimate. Let the second round weigh by the inverse of $\sum_i g_i g_i'$, as Hansen's two-step $J$ does. Then

$$ {#eq:ceiling}
J \le n,
$$

the number of units, whatever the data and whatever the instruments.
:::

::: proof A projection cannot lengthen a vector
Stack the $g_i'$ into an $n \times m$ matrix $G$ and let $1$ be the vector of $n$ ones. At the first-round estimate the conditions add up to $G'1$, and the weight is $(G'G)^{-1}$, or its generalised inverse. So the criterion there is

$$
1'G\,(G'G)^{-1}G'1 = 1'P_G\,1 \le 1'1 = n,
$$

because $P_G$ projects on the columns of $G$, and a projection never makes a vector longer. The second round then chooses the estimate that makes the criterion *smallest*. So $J$ is at most what it was at the first.
:::

Now compare the ceiling with what the test needs. To reject at 5 % with one unknown and 80 instruments, $J$ must pass the 95 % point of a $\chi^2$ law with 79 degrees of freedom. That is 100.7. With a hundred firms $J$ stops at 100. **From eighty instruments on, a panel of a hundred units cannot reject anything at 5 %.**

It also explains two numbers. The 0.59 of the last lesson is a $\chi^2$ law with 104 degrees, read at 100. With more conditions than firms, $J$ stands at its ceiling or just below it, whatever the shocks do. And you will meet $p = 1.000$ in print. With a hundred units and 150 instruments the $p$ value can never be below 0.999. Such a table does not report a clean bill of health. It reports that nobody was examined.

## The second damage

Many instruments also pull the estimate itself. In the same design with honest shocks, two instruments give 0.80 on average, which is the truth. With 27 they give 0.74, with 69 only 0.71. Fixed effects say 0.66. It is the drift of [many weak instruments](/lab/instrumental-variables-2sls/#iv2sls-weak-idea), and it is slow and silent.

David Roodman replicated two published papers in 2009, one on inequality and one on financial development. The results of both, he reports, "appear driven by previously undetected endogeneity" [@roodman2009].

::: pitfall All wrong in the same way
Few instruments are not safe by themselves. Take one lag a year, 14 instruments. With shocks that carry over, all of them are wrong by the same amount, so they agree with each other. $J$ rejects in 4 % of the panels. The test asks whether the witnesses contradict each other. It does not ask whether they tell the truth. The test at a distance of two years does: it objects in 89 % of the same panels.
:::

::: practice Counting
- Print the number of instruments and the number of units in every column. Keep the first far below the second.
- Collapse the conditions, or limit the lags, and show that the answer survives with half as many.
- Next to many instruments, read a $p$ value near one as an alarm, not as good news.
- Write: "The estimate uses 12 collapsed instruments for 118 firms. With 6 it is 0.71 instead of 0.74."
:::

```python check
import numpy as np
from scipy.stats import chi2
assert round(chi2.ppf(0.95, 79), 1) == 100.7 and chi2.ppf(0.95, 78) < 100
assert chi2.sf(100, 149) > 0.999
rng = np.random.default_rng(3)
n, T, rho = 100, 15, 0.8
def panel(echo):
    a = rng.normal(size=n)
    y, u, out = a/(1 - rho), rng.normal(size=n), []
    for t in range(56):
        u = echo*u + rng.normal(size=n)
        y = a + rho*y + u
        out.append(y)
    return np.array(out[-T - 1:]).T
def gmm(y, lags, collapse=False):
    t, s = np.array([(t, s) for t in range(2, T + 1)
                     for s in range(max(0, t - 1 - lags), t - 1)]).T
    d, Z = np.diff(y), y[:, s]
    now, before = d[:, t - 1], d[:, t - 2]
    K = np.eye(len(t))
    if collapse:
        K = 1.0*((t - s)[:, None] == np.unique(t - s))
    zx, zy = K.T @ (Z*before).sum(0), K.T @ (Z*now).sum(0)
    H = 2.0*(t[:, None] == t) - 1.0*(abs(t[:, None] - t) == 1)
    W = np.linalg.pinv(K.T @ ((Z.T @ Z)*H) @ K)
    r = (zx @ W @ zy)/(zx @ W @ zx)
    G = (Z*(now - r*before)) @ K
    W = np.linalg.pinv(G.T @ G)
    r = (zx @ W @ zy)/(zx @ W @ zx)
    q = zy - r*zx
    return r, q @ W @ q, len(zx)
def many(echo, lags, collapse, R):
    out = np.array([gmm(panel(echo), lags, collapse) for _ in range(R)])
    m = int(out[0, 2])
    assert out[:, 1].max() <= n + 1e-6
    return m, np.mean(chi2.sf(out[:, 1], m - 1) < 0.05), out[:, 0].mean()
told = ((2, True, 2, 0.96, 60, 0.12), (2, False, 27, 0.90, 60, 0.13),
        (1, False, 14, 0.04, 60, 0.10), (4, False, 50, 0.47, 60, 0.20),
        (5, False, 60, 0.15, 60, 0.15), (6, False, 69, 0.01, 40, 0.08))
for lags, collapse, m, share, R, slack in told:
    got = many(0.3, lags, collapse, R)
    assert got[0] == m and abs(got[1] - share) < slack, (got, share)
def two_years_apart(R):
    # the t ratio of the residual changes two years apart
    out = []
    for _ in range(R):
        y = panel(0.3)
        d, r = np.diff(y), gmm(y, 1)[0]
        e = d[:, 1:] - r*d[:, :-1]
        s = (e[:, 2:]*e[:, :-2]).sum(1)
        out.append(s.sum()/np.sqrt(s @ s))
    return np.mean(np.abs(out) > 1.96)
assert abs(two_years_apart(80) - 0.89) < 0.12
assert many(0.3, 99, False, 6)[1] == 0
assert round(chi2.sf(100, 104), 2) == 0.59
for echo in (0.0, 0.3):
    for _ in range(3):
        J = gmm(panel(echo), 99)[1]
        assert 93 < J < 100 + 1e-6, J
assert abs(many(0.0, 2, True, 60)[2] - 0.80) < 0.045
assert abs(many(0.0, 2, False, 60)[2] - 0.74) < 0.04
assert abs(many(0.0, 6, False, 40)[2] - 0.71) < 0.04
A = 1 - (1 - rho**T)/(T*(1 - rho))
assert round(rho - (1 + rho)*A/(T - 1 - 2*rho*A/(1 - rho)), 2) == 0.66
```

=== codechallenge | panel-dynamic-halves | Two halves cancel the bias
skills: panel.nickell-bias
minutes: 12
level: advanced

There is a second cure, without any instrument. Nickell's bias is about $B/T$ for some number $B$ that you do not know. Half as many rows give twice the bias, $2B/T$. So a full panel and its two halves know enough to cancel $B$. Dhaene and Jochmans work this out for a wide class of models [@dhaene2015]. The halves must share one $B$, and they do if the process has long settled, as here.

Two hundred firms, twenty rows, and a true memory of 0.80. Write `within`, the fixed-effects slope of a panel of $y$ on its own lag. Then combine the full panel and the averages of the halves into `corrected`, so that the bias drops out.

```python starter
import numpy as np

rng = np.random.default_rng(8)
n, T, truth = 200, 20, 0.80
level = rng.normal(size=n)
y = [level/(1 - truth) + rng.normal(size=n)/np.sqrt(1 - truth**2)]
for t in range(T):
    y.append(level + truth*y[-1] + rng.normal(size=n))
# 200 firms, 21 columns: 20 rows after the lag
y = np.array(y).T

def within(y):
    before, now = y[:, :-1], y[:, 1:]
    return ...

full = within(y)
first, second = within(y[:, :11]), within(y[:, 10:])
corrected = ...
```

```python tests
L, Y = y[:, :-1], y[:, 1:]
L, Y = L - L.mean(1, keepdims=True), Y - Y.mean(1, keepdims=True)
right = (L*Y).sum()/(L*L).sum()
assert np.isclose(within(y), right), "take each firm's average out of both"
halves = (first + second)/2
assert not np.isclose(corrected, halves), "the halves are biased twice"
assert not np.isclose(corrected, full), "the full panel keeps B/T"
goal = 2*full - halves
assert np.isclose(corrected, goal), "2(rho + B/T) - (rho + 2B/T) = rho"
print(f"fixed effects, all rows   {full:.2f}")
print(f"fixed effects, halves     {halves:.2f}")
print(f"twice the first less the second is {corrected:.2f}.")
```

```python solution
import numpy as np

rng = np.random.default_rng(8)
n, T, truth = 200, 20, 0.80
level = rng.normal(size=n)
y = [level/(1 - truth) + rng.normal(size=n)/np.sqrt(1 - truth**2)]
for t in range(T):
    y.append(level + truth*y[-1] + rng.normal(size=n))
y = np.array(y).T

def within(y):
    before, now = y[:, :-1], y[:, 1:]
    b = before - before.mean(1, keepdims=True)
    e = now - now.mean(1, keepdims=True)
    return (b*e).sum()/(b*b).sum()

full = within(y)
first, second = within(y[:, :11]), within(y[:, 10:])
corrected = 2*full - (first + second)/2
```

hint: In `within`, subtract each firm's mean from both parts: `before - before.mean(1, keepdims=True)`.
hint: The full panel holds ρ + B/T, the average of the halves ρ + 2B/T.
hint: Twice the full slope, less the average of the halves.
success: You removed nearly all of a bias whose size you never learned, by making it twice as large on purpose.

=== quiz | panel-dynamic-more | Half a million firms
skills: panel.nickell-bias
minutes: 3
level: advanced

A tax office has 50,000 firms with six rows each. The fixed-effects slope on last year's investment is 0.31, standard error 0.002. Next year it will have 500,000 firms. What will happen to the bias of the slope?

- [x] It will stay where it is. :: The bias depends on the six rows and on the memory. Only the interval around it gets shorter.
- [ ] It will be a tenth of what it is. :: The bias does not know how many firms there are.
- [ ] It will shrink by the root of ten. :: That is what happens to the standard error.
- [ ] It will vanish. :: Fixed effects are consistent when the error is unrelated to the regressor of all years. A lag never is.
hint: Which letters stand in Nickell's formula?
explain: Only ρ and T stand in it. More firms shrink the interval around the wrong centre. More rows, two halves, or the firm's own past would move the centre.

=== numeric | panel-dynamic-bias | How far down?
skills: panel.nickell-bias
minutes: 3
level: advanced

A panel has 21 rows per unit after the lag. The true memory is 0.7. By about how much does the fixed-effects slope miss it? Use the approximation, and give the sign.

answer: -0.085
tol: 0.006
hint: The bias is about −(1 + ρ)/(T − 1).
explain: −1.7/20 is −0.085, so 0.70 is reported as about 0.61. The exact formula says −0.089.

```python check
T, r = 21, 0.7
A = 1 - (1 - r**T)/(T*(1 - r))
assert round(-(1 + r)*A/(T - 1 - 2*r*A/(1 - r)), 3) == -0.089
answer = -(1 + r)/(T - 1)
```

=== multi | panel-dynamic-doubt | Which signs should worry you?
skills: panel.instrument-count, panel.dynamic-panel
minutes: 5
level: advanced

A paper estimates the memory of growth for 74 countries with a GMM estimator. Which of these are reasons for doubt? Choose every one.

- [x] Hansen's test has $p = 1.000$ with 160 instruments. :: With 74 units J cannot exceed 74, so this p value was certain before the data were seen.
- [x] The estimate is 0.98, and pooled least squares gives 0.93. :: Pooling already mistakes levels for memory. An estimate above it is out of the bracket.
- [ ] Neighbouring residuals of the changes are negatively correlated. :: They share a shock, once with a plus and once with a minus. It has to be so.
- [x] Residuals two years apart are clearly correlated. :: Then shocks carry over, and the older levels know about them.
- [ ] The fixed-effects slope is lower than the estimate. :: That is what Nickell's bias does. It is expected.
hint: Three of the five break something the lessons proved.
explain: Count the instruments against the units, hold the estimate against the bracket, and look at the residuals at a distance of two. All three checks fit in one line of the table.

=== case | panel-dynamic-births | Does a birth rate remember?
skills: panel.dynamic-panel, panel.instrument-count
minutes: 9
level: advanced

Births per woman in 188 countries, every five years from 1960 to 2010. How much of a country's birth rate carries over to the next five years? Every regression has a dummy for each period. These are real data, and each number below was computed for this page.

| Estimator | Memory over five years | Instruments | $p$ value of $J$ |
|---|---|---|---|
| Pooled | 0.97 | | |
| Fixed effects | 0.87 | | |
| Anderson and Hsiao | 2.55 | 1 | |
| Arellano and Bond, one lag | 1.34 | 9 | 0.000 |
| Arellano and Bond, all lags | 0.89 | 45 | 0.000 |

step: Which estimates can you set aside before looking at any test?
- [ ] Only the pooled one. :: It is biased, but in a known direction. It marks the upper end of the bracket.
- [x] The two above the pooled slope: 2.55 and 1.34. :: Pooling is already too high, so nothing believable lies above it.
- [ ] Only the fixed-effects one. :: It is biased too, in the other known direction. It marks the lower end.
explain: The two biased estimates are the most useful numbers here. They fence in the others.

step: 0.89 lies inside the bracket. Do you report it?
- [ ] Yes. It lies inside the bracket. :: Being inside is necessary. It is not enough.
- [x] No. The test can speak here, and it objects. :: With 45 instruments for 188 countries $J$ can reject, and it does. The conditions contradict each other, so at least some are false.
- [ ] Yes. Countries outnumber instruments. :: That is why the test can speak here. Listen to what it says.
explain: This test is not blind. The conditions are in conflict, and an average of false conditions is not a better answer.

step: By Nickell's formula, ten rows turn even a memory of 0.99 into 0.72. Fixed effects found 0.87. What follows?
- [x] The formula does not apply to these years. :: It was derived for a process that has long settled. Births were in the middle of their fall.
- [ ] The memory is above 0.99, so births hardly ever change. :: They fell from 5.5 to 2.9 in these fifty years.
- [ ] No memory below one can produce these data. :: One can, if countries start far from their level. The way down then shows the memory.
explain: Let a memory of 0.9 act on countries that start far from their level, with small shocks. Ten rows then report 0.86, not the 0.66 of the formula. So 0.87 does not condemn the model. Hansen's test does, and it needs no settled start: one level, one memory and fresh shocks do not fit these fifty years. Every country went through its own fall, at its own time and speed. That looks like a common movement which each country felt to a different degree, and the next module is about exactly that.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2
f = sm.datasets.fertility.load_pandas().data
groups = "Sub-Saharan|Latin America|OECD|small states"
f = f[~f["Country Name"].str.contains(groups)]
raw = f[[str(y) for y in range(1960, 2012)]].dropna().to_numpy(float)
assert (round(raw[:, 0].mean(), 1), round(raw[:, -1].mean(), 1)) == (5.5, 2.9)
y = raw[:, :51:5]
assert y.shape == (188, 11)
y = y - y.mean(0)
L, Y = y[:, :-1], y[:, 1:]
own = lambda v: v - v.mean(1, keepdims=True)
slope = lambda a, b: (a*b).sum()/(a*a).sum()
assert (round(slope(L, Y), 2), round(slope(own(L), own(Y)), 2)) == (0.97, 0.87)
d, T = np.diff(y), 10
assert round((y[:, :-2]*d[:, 1:]).sum()/(y[:, :-2]*d[:, :-1]).sum(), 2) == 2.55
def gmm(lags):
    t, s = np.array([(t, s) for t in range(2, T + 1)
                     for s in range(max(0, t - 1 - lags), t - 1)]).T
    Z, now, before = y[:, s], d[:, t - 1], d[:, t - 2]
    zx, zy = (Z*before).sum(0), (Z*now).sum(0)
    H = 2.0*(t[:, None] == t) - 1.0*(abs(t[:, None] - t) == 1)
    W = np.linalg.pinv((Z.T @ Z)*H)
    r = (zx @ W @ zy)/(zx @ W @ zx)
    G = Z*(now - r*before)
    W = np.linalg.pinv(G.T @ G)
    r = (zx @ W @ zy)/(zx @ W @ zx)
    q = zy - r*zx
    return round(r, 2), len(zx), round(chi2.sf(q @ W @ q, len(zx) - 1), 3)
assert gmm(1) == (1.34, 9, 0.0) and gmm(99) == (0.89, 45, 0.0)
def settled(r):
    A = 1 - (1 - r**T)/(T*(1 - r))
    return round(r - (1 + r)*A/(T - 1 - 2*r*A/(1 - r)), 2)
assert (settled(0.99), settled(0.9)) == (0.72, 0.66)
rng = np.random.default_rng(1)
a = rng.normal(size=40000)
z = [a + 2*rng.normal(size=a.size)]
for t in range(T):
    z.append(0.1*a + 0.9*z[-1] + 0.15*rng.normal(size=a.size))
z = np.array(z).T
assert round(slope(own(z[:, :-1]), own(z[:, 1:])), 2) == 0.86
```
