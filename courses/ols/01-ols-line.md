---
course: ols
module: ols-line
title: 1 · The line of best fit
summary: One line through a cloud of families. What it promises, what it misses, and who pulls it.
---

=== read | ols-line-01 | One family moves the line
skills: ols.least-squares-geometry
minutes: 10
level: core
figure: ols/squares

In 1857 Ernst Engel studied the budgets of 235 working families, 199 of them Belgian: what came in, and what went on food [@chai2010; @koenker1982]. Of one more franc of income, how much goes to food?

Draw the best line through the cloud. It rises by 49 centimes for every franc. Now cover one family with your thumb, the richest, and draw the line again. It rises by 55. The other 234 are where they were. What does the line see in that one family?

## What the line misses

Write $x_i$ for the income of family $i$ and $y_i$ for what it spends on food. A line with the intercept $a$ and the slope $b$ predicts $a + bx_i$. What it misses is the **residual**

$$
e_i = y_i - a - b\,x_i.
$$

A good line has small residuals. But small in what sense? **Least squares** adds up their squares over all families, which is written $\sum_i e_i^2$. It takes the line for which this sum is smallest. In the picture of this lesson each squared residual is drawn as a square.

::: statement The least-squares line
Let $\bar x$ and $\bar y$ be the averages, and let the $x_i$ not all be equal. Exactly one line has the smallest $\sum_i e_i^2$. It has

$$ {#eq:slope}
\hat\beta = \frac{\sum_i (x_i - \bar x)(y_i - \bar y)}{\sum_i (x_i - \bar x)^2}, \qquad \hat\alpha = \bar y - \hat\beta\,\bar x.
$$

It passes through the point of averages. Its residuals add up to zero, and they are unrelated to $x$: $\sum_i (x_i - \bar x)e_i = 0$.
:::

So the slope is a covariance divided by a variance. Both are made of deviations, how far each value lies from its average. The **covariance** of $x$ and $y$ is the average product of their deviations. The **variance** of $x$ is the average square of its own ([more on both](/lab/statistical-foundations-simulation-asymptotics/#foundations-probability-guide)). The hats say that these numbers were computed from data.

::: proof Complete the square
Take any line, and let $c = \bar y - a - b\bar x$ be its miss at the point of averages. Then $e_i = (y_i - \bar y) - b(x_i - \bar x) + c$. Write $S_{xx}$, $S_{xy}$ and $S_{yy}$ for the sums of $(x_i - \bar x)^2$, of $(x_i - \bar x)(y_i - \bar y)$ and of $(y_i - \bar y)^2$. Deviations from an average add up to zero, so the terms with a single $c$ vanish:

$$
\begin{aligned}
\sum_i e_i^2 &= nc^2 + S_{yy} - 2b\,S_{xy} + b^2S_{xx}\\
&= nc^2 + S_{xx}\Big(b - \frac{S_{xy}}{S_{xx}}\Big)^2 + S_{yy} - \frac{S_{xy}^2}{S_{xx}}.
\end{aligned}
$$

The last two terms are the same for every line. The first two are never negative, and both are zero only for $c = 0$ and $b = S_{xy}/S_{xx}$. For this line $\sum_i e_i = nc = 0$ and $\sum_i (x_i - \bar x)e_i = S_{xy} - \hat\beta S_{xx} = 0$.
:::

The residuals are unrelated to $x$. Whatever $x$ could still explain with a straight line, it has explained. That is arithmetic, and it holds for every cloud, a sensible one or not.

## Who pulls hardest

Deviations add up to zero, so $\bar y$ drops out of the top of [eq:slope]. The slope is a sum over the families, each with a weight of its own:

$$ {#eq:weights}
\hat\beta = \sum_i w_i\,y_i, \qquad w_i = \frac{x_i - \bar x}{\sum_j (x_j - \bar x)^2}.
$$

A family with an average income has the weight zero. It can eat what it likes, and the slope stays. The richest family has 4,958 francs where the average is 982. Put 100 francs more on its table, and the slope rises by 0.6 centimes. **The line listens most to those who stand far out.**

This family spends 726 francs less on food than the line says. So it pulls the line down, and without it the slope is 55.

Squares make that worse. A miss of 200 costs four times as much as a miss of 100, so the line gives way to whoever is far off. Add up plain distances instead, and it gives way less:

| Smallest sum of | Slope, all 235 families | Slope without the richest |
|---|---|---|
| squares | 0.49 | 0.55 |
| distances | 0.56 | 0.57 |

Why does anyone square, then? Because squares aim at the average. Take a group of families with one and the same income. The number with the smallest squared misses is the average of their spending, and the number with the smallest distances is the median. If you want averages, and totals that can be added up, squares are the right price. If you want the family in the middle, take distances. [Lesson 7](/lab/ordinary-least-squares/#ols-quantile-fan) goes that way.

::: aside Two men and one method
Legendre and Gauss quarrelled over who had it first. Stigler weighed the evidence and thinks that Gauss probably had it well before Legendre, but failed to make himself understood [@stigler1981].

There is a second reason to square. If the errors are independent, normal and equally spread, no other line makes the data as likely as this one ([maximum likelihood](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide)).
:::

## The line, read in francs

The line is 147 + 0.49 times income. At 500 francs a year it puts 78 % of the budget on food, at 1,000 francs 63 %, at 2,000 francs 56 %. That is Engel's law. He was the first to study systematically how spending depends on income, and this is his best-known result. The poorer a family is, the larger the share that goes on food [@chai2010].

The share falls because the intercept is positive. But do not read the 147 as the food of a family without income. No family here has less than 377 francs. An intercept is where the line arrives when you extend it to a place where nobody lives.

::: pitfall Families are compared, and none is followed
"Give a family 100 francs, and it will spend 49 more on food." The line does not say that. It compares families that have more with families that have less. They may differ in other things too, in the number of children for one. What happens to a family when its income rises is a question about causes, and [lesson 6](/lab/ordinary-least-squares/#ols-controls-leftover) starts on it.
:::

::: practice Before you print a slope
- Give it units: "Families with 100 francs more spend 49 francs more on food, on average."
- Look at the cloud. Fit the line again without the point that stands farthest out, and say what changed.
- Say where your x begins and ends.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
n, top = len(x), x.argmax()
X, k = sm.add_constant(x), np.arange(n) != top
a, b = sm.OLS(y, X).fit().params
assert n == 235 and round(100*b) == 49 and round(a) == 147
assert round(100*sm.OLS(y[k], X[k]).fit().params[1]) == 55
w = (x - x.mean())/((x - x.mean())**2).sum()
assert np.isclose(w @ y, b) and round(x[top]) == 4958 and round(x.mean()) == 982
assert round(100*100*w[top], 1) == 0.6
e = y - a - b*x
assert abs(e.sum()) < 1e-6 and abs((x - x.mean()) @ e) < 1e-4 and round(e[top]) == -726
lad = lambda k: sm.QuantReg(y[k], X[k]).fit(q=.5).params[1]
assert round(lad(k | True), 2) == 0.56 and round(lad(k), 2) == 0.57
assert [round(100*(a/m + b)) for m in (500, 1000, 2000)] == [78, 63, 56]
assert round(x.min()) == 377
```

=== code | ols-line-02 | How much of an extra franc goes to food?
skills: ols.coefficient-interpretation
minutes: 9
level: core

You fit the line twice, once by hand and once with statsmodels. Then you leave out the richest family.

Guess before you run it: does the richest family lie above the line or below it?

```python
import numpy as np
import statsmodels.api as sm
import matplotlib.pyplot as plt

# Engel's 235 working families of 1857, francs a year
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()

def line(x, y):
    # covariance over variance, then through the point of averages
    dx = x - x.mean()
    b = dx @ (y - y.mean())/(dx @ dx)
    return y.mean() - b*x.mean(), b

a, b = line(x, y)
fit = sm.OLS(y, sm.add_constant(x)).fit()
print(f"by hand      {a:.1f} + {b:.4f} times income")
print(f"statsmodels  {fit.params[0]:.1f} + {fit.params[1]:.4f}")

e = y - a - b*x
print(f"the misses add up to {abs(e.sum()):.6f}")
print(f"their correlation with income is "
      f"{abs(np.corrcoef(x, e)[0, 1]):.6f}")

rich = x.argmax()
rest = np.arange(len(x)) != rich
a1, b1 = line(x[rest], y[rest])
print(f"without the richest family {a1:.1f} + {b1:.4f}")

plt.figure(figsize=(6, 3.7))
plt.scatter(x, y, s=10, color="C0", alpha=.6)
at = np.array([x.min(), 5000])
plt.plot(at, a + b*at, color="C1", lw=2, label="all 235 families")
plt.plot(at, a1 + b1*at, color="C2", lw=2, label="without the richest")
plt.plot([x[rich]]*2, [y[rich], a + b*x[rich]], color="C3", ls=":")
plt.legend()
plt.xlim(200, 5300)
plt.xlabel("income, francs a year")
plt.ylabel("food, francs a year")
```

It lies far below. The dotted distance is what the line misses, 726 francs. The line without that family would have missed it by 974. The least-squares line had moved to meet it.

The misses add up to zero and have no correlation with income. Neither is a sign of a good model. Both hold for every least-squares line.

```python check
assert round(-e[rich]) == 726 and round(a1 + b1*x[rich] - y[rich]) == 974
assert np.allclose(fit.params, [a, b])
```

=== interactive | ols-line-03 | Take one family by the hand
skills: ols.least-squares-geometry
minutes: 6
level: core
param: income | Income of the family you move, francs | 500 to 5000 by 250 | 5000
param: food | What it spends on food, francs | 0 to 3000 by 100 | 1800

The richest family is yours to move. The other 234 stay where they are. One line has the smallest squares, the other the smallest distances.

Guess first. Where must the family stand, so that it can eat what it likes and the slope of the squares does not care?

```python
import numpy as np
import statsmodels.api as sm
import matplotlib.pyplot as plt

income, food = {{income}}, {{food}}

d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
mine = x.argmax()
x[mine], y[mine] = income, food

X = sm.add_constant(x)
a, b = sm.OLS(y, X).fit().params
u, v = sm.QuantReg(y, X).fit(q=.5).params
pull = (x[mine] - x.mean())/((x - x.mean())**2).sum()

plt.figure(figsize=(6, 3.7))
plt.scatter(np.delete(x, mine), np.delete(y, mine), s=9, color="C3",
            alpha=.6)
plt.scatter(income, food, s=60, color="C0", zorder=3)
at = np.array([377, 5000])
plt.plot(at, a + b*at, color="C1", lw=2, label="smallest squares")
plt.plot(at, u + v*at, color="C2", lw=2, label="smallest distances")
plt.legend()
plt.xlim(200, 5300)
plt.ylim(-100, 3400)
plt.xlabel("income, francs a year")
plt.ylabel("food, francs a year")
print(f"smallest squares:   {100*b:.0f} centimes a franc")
print(f"smallest distances: {100*v:.0f} centimes a franc")
print(f"100 francs more on this family's table move the first slope "
      f"by {1e4*pull:.2f}")
```

Put the family at 1,000 francs, close to the average income. Now move its food from 0 to 3,000. The slope of the squares hardly stirs. Out at 5,000 francs the same journey swings it by 19 centimes.

The line of distances asks only on which side the family stands. It moves when the family crosses it, and then it waits again.

```python check
base = sm.datasets.engel.load_pandas().data
def both(i, f):
    x, y = base["income"].to_numpy().copy(), base["foodexp"].to_numpy().copy()
    x[mine], y[mine] = i, f
    X = sm.add_constant(x)
    return sm.OLS(y, X).fit().params[1], sm.QuantReg(y, X).fit(q=.5).params[1]
assert round(100*(both(5000, 3000)[0] - both(5000, 0)[0])) == 19
assert abs(both(1000, 3000)[0] - both(1000, 0)[0]) < 0.003
assert abs(both(5000, 0)[1] - both(5000, 1800)[1]) < 1e-4
```

=== quiz | ols-line-04 | Two hundred francs apart
skills: ols.coefficient-interpretation
minutes: 3
level: core

The slope is 0.49. Family A has 1,000 francs a year and family B has 1,200. What does the line say about them?

- [ ] B spends 98 francs more on food than A. :: Single families stray from the line by more than 100 francs. B may well spend less than A.
- [ ] If A had 200 francs more, it would spend 98 more on food. :: The line compares families. It has never watched one of them grow richer.
- [ ] Both spend 49 % of their income on food. :: The 49 % belong to the extra franc. At 1,000 francs the line puts 63 % on food.
- [x] Families like B spend on average 98 francs more than families like A. :: Two groups are compared, through their averages.
hint: Does the line know these two families, or only families like them?
explain: A slope compares the averages of two groups that differ by one unit of x. It makes no promise to a single family, and it does not say what would happen if x were changed.

=== truefalse | ols-line-05 | Does a close fit show what drives what?
skills: ols.least-squares-geometry
minutes: 3
level: core

Income accounts for 83 % of the variation in spending on food. This share is called R². Claim: **an R² of 0.83 shows that income drives food spending, and not the other way round.**

answer: false
hint: What would R² be if you regressed income on food spending?
explain: It would be 0.83 again, to the last digit. With one regressor R² is the squared correlation of the two, and a correlation has no direction. R² tells you how closely the points follow the line. Which way a cause runs has to come from somewhere else.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
one = sm.OLS(y, sm.add_constant(x)).fit().rsquared
two = sm.OLS(x, sm.add_constant(y)).fit().rsquared
assert round(one, 2) == 0.83 and np.isclose(one, two)
```
