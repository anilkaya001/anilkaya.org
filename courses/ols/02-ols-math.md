---
course: ols
module: ols-math
title: 2 · Right angle
summary: Least squares drops a perpendicular. Everything else in this course follows from that right angle.
---

=== read | ols-math-01 | What noise can explain
skills: ols.matrix-estimator
minutes: 12
level: core
figure: ols/bowl

Here are sixteen years of employment in the United States, from 1947 to 1962. Explain them with a column of random numbers. Add a second column of random numbers, and a third. After fifteen the fit is perfect. Every year is hit exactly, R² is 1, and there is not one fact in the regression.

Why does noise explain anything at all, and how much of it, on average? Both answers are geometry.

## Data are arrows

Sixteen years of employment are sixteen numbers. Read them as one arrow $y$, in a space with a direction for every year. A regressor is another arrow in that space, and so is the constant. With $k$ of them you can reach every point of a flat sheet with $k$ directions. That sheet is what you know.

The squared length of an arrow, written $\norm{y}^2$, is the sum of the squares of its numbers. So the smallest sum of squares is the shortest distance, and least squares looks for the point of the sheet that is nearest to $y$. It is the foot of the perpendicular: the shadow that $y$ casts when the light falls straight onto the sheet.

::: statement The normal equations
Let $X$ be the matrix with the $k$ regressors as columns, a column of ones among them. Let no column be a combination of the others. Then $\hat\beta$ makes the sum of squares smallest exactly when the residuals $e = y - X\hat\beta$ stand at a right angle to every column:

$$ {#eq:normal}
X'e = 0, \qquad\text{that is}\qquad \hat\beta = (X'X)^{-1}X'y.
$$

The shadow is $\hat y = Py$ with $P = X(X'X)^{-1}X'$. The three lengths obey Pythagoras: $\norm{y}^2 = \norm{\hat y}^2 + \norm{e}^2$.
:::

Here $X'$ is $X$ turned on its side, its columns laid down as rows. So $X'e$ holds one number for each column: its products with $e$, year by year, added up. Two arrows stand at a right angle when this number is zero.

::: proof The perpendicular is the shortest way
Take any other coefficients $b$. Then $y - Xb = e + X(\hat\beta - b)$. The second part lies in the sheet, and $e$ stands at a right angle to it. So

$$
\norm{y - Xb}^2 = \norm{e}^2 + \norm{X(\hat\beta - b)}^2 \ge \norm{e}^2,
$$

and the two are equal only for $b = \hat\beta$, since no column is a combination of the others. For the same reason $X'X$ can be inverted: $X'Xc = 0$ would mean $\norm{Xc}^2 = c'X'Xc = 0$. Pythagoras is the case $b = 0$.
:::

The picture of this lesson draws the sum of squares for every line, as a bowl. The proof says how high its wall stands above the bottom: $\norm{X(b - \hat\beta)}^2$.

With a constant in the sheet Pythagoras also holds for $y$ measured from its average. The share of the squared length that lies in the shadow is

$$ {#eq:r2}
R^2 = 1 - \frac{\sum_i e_i^2}{\sum_i (y_i - \bar y)^2}.
$$

## One fifteenth for each column

::: statement What a column of noise explains
Draw $p$ columns of independent normal numbers, $n - 1$ at the most, without looking at $y$. Regress $y$ on them and a constant. Whatever $y$ is, as long as it is not constant, the average of $R^2$ is

$$ {#eq:noise}
\frac{p}{n - 1}.
$$

One more column of noise, added to a regression with $k$ coefficients, takes on average the share $1/(n-k)$ of what was left.
:::

::: proof No direction is preferred
Measure everything from its average. That leaves $n - 1$ directions. The normal distribution is round, so the $p$ columns span a random sheet that prefers no direction. Take $n - 1$ random directions at right angles to one another. The squared cosines between them and $y$ add up to one, and by symmetry each has the same average, $1/(n-1)$. The random sheet holds $p$ of them, which gives [eq:noise]. The second part is the same argument among the $n - k$ directions that are left.
:::

So with 16 years seven columns of noise explain 47 % on average. The six real regressors that come with these data explain 99.5 %. Six columns of noise would explain 40.

**No column ever lowers R², so a higher R² is no reason to keep one.** Adjusted R² charges for the directions that were used up:

$$
\bar R^2 = 1 - \frac{\sum_i e_i^2/(n-k)}{\sum_i (y_i - \bar y)^2/(n-1)}.
$$

A column of noise takes $1/(n-k)$ of the sum on average, and $n - k$ falls by exactly that share. So $\bar R^2$ stays where it was, on average.

::: statement Do these columns say more than noise?
Let $y = X\beta + \varepsilon$. The true coefficients $\beta$ are seen by nobody, and the errors $\varepsilon$ are all else that moves $y$. Whatever the columns are, let the errors be independent and normal, with the average zero and one variance. Take $q$ of the $k$ columns out, and the sum of squared residuals grows from $S$ to $S_0$. If the true coefficients of the $q$ columns are zero, then

$$ {#eq:f}
F = \frac{(S_0 - S)/q}{S/(n - k)}
$$

follows the F distribution with $q$ and $n - k$ degrees of freedom.
:::

::: proof Two averages at a right angle
$S$ is the squared length of the errors in the $n - k$ directions that are left. With true coefficients of zero the $q$ columns take nothing but errors. So $S_0 - S$ is their squared length in $q$ others, at a right angle to the first. For normal errors these are independent sums of $n - k$ and of $q$ squared normal variables. The ratio of their averages has the F distribution by definition, and the variance cancels.
:::

The top is what each of the $q$ columns took, the bottom what each free direction still holds. For noise the two are alike, and $F$ lies near 1. For the six real regressors it is 330. Six columns of noise pass 3.4 in only 5 % of cases. With a single column, $F$ is the square of the t statistic of [lesson 3](/lab/ordinary-least-squares/#ols-inference-01).

::: example How much of its own prediction a family is
Let the column $x_i$ hold the regressors of observation $i$. Since $\hat y = Py$, the diagonal element $h_i = x_i'(X'X)^{-1}x_i$ of $P$ says how far the prediction for observation $i$ moves when its own $y_i$ moves by one. This is its **leverage**. Leverages lie between 0 and 1, since $h_i = \sum_j P_{ij}^2 \ge h_i^2$. They add up to $k$, because the trace of $P$, the sum of its diagonal, equals that of $(X'X)^{-1}X'X$. So Engel's 235 families share a leverage of 2, or 0.0085 each. The richest has 0.25. A quarter of the prediction for that family is the family itself. $P$ is called the hat matrix, since it puts the hat on $y$ [@hoaglin1978].
:::

::: pitfall The formula is not the recipe
Longley used these sixteen years in 1967 to test whether the packages of his time could compute [@longley1967]. The data are a trap. Prices, output, population and the calendar year all rise together, and the other five regressors predict output with an R² of 99.9 %. Forming $X'X$ squares the trouble. In single precision, with about seven digits, the normal equations give the price index a coefficient with the wrong sign. The right one is 15.06, and a method that works on $X$ itself still gets 15.1 with the same seven digits. Good packages use one. Still, McCullough and Vinod warned in 1999 that users cannot safely assume that their software is accurate [@mccullough1999].
:::

::: practice Before you trust a fit
- Compare R² with $p/(n-1)$, what noise alone would reach, and print $F$.
- Use `np.linalg.lstsq` or a package, not `np.linalg.inv`.
- Look at the largest leverage before you look at the residuals.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.longley.load_pandas().data
y = d["TOTEMP"].to_numpy(float)
W = d.drop(columns="TOTEMP").to_numpy(float)
X, n = sm.add_constant(W), len(y)
assert n == 16 and d["YEAR"].min() == 1947 and d["YEAR"].max() == 1962
Z = np.random.default_rng(0).normal(size=(20000, 16, 15))
Q = np.linalg.qr(Z - Z.mean(1, keepdims=True))[0]
c = y - y.mean()
r2 = ((np.swapaxes(Q, 1, 2) @ c)**2/(c @ c)).cumsum(1)
p = np.arange(1, 16)
assert abs(r2.mean(0) - p/15).max() < 0.005 and np.allclose(r2[:, -1], 1)
assert round(100*7/15) == 47 and round(100*6/15) == 40
adj = 1 - (1 - r2[:, :12])*15/(15 - p[:12])
assert abs(adj.mean(0)).max() < 0.01
fit = sm.OLS(y, X).fit()
assert round(100*fit.rsquared, 1) == 99.5
gnp = list(d.columns[1:]).index("GNP")
assert round(100*sm.OLS(W[:, gnp], np.delete(X, gnp + 1, 1)).fit().rsquared, 1) == 99.9
assert round(fit.params[1], 2) == 15.06
# numpy computes in double whatever comes in; scipy's QR stays in single
from scipy.linalg import qr, solve_triangular
from scipy.stats import f as fisher
A, b = X.astype(np.float32), y.astype(np.float32)
order = [np.random.default_rng(s).permutation(16) for s in range(40)]
assert max(np.linalg.solve(A[o].T @ A[o], A[o].T @ b[o])[1] for o in order) < 0
found = []
for o in order:
    Q32, R32 = qr(A[o], mode="economic")
    assert Q32.dtype == R32.dtype == np.float32
    found.append(solve_triangular(R32, Q32.T @ b[o])[1])
assert abs(np.median(found) - 15.06) < 0.05 and 14.7 < min(found) and max(found) < 15.4
assert round(fit.fvalue) == 330 and round(fisher.ppf(.95, 6, 9), 1) == 3.4
F = (r2[:, 5]/6)/((1 - r2[:, 5])/9)
assert abs((F > fisher.ppf(.95, 6, 9)).mean() - .05) < .006 and abs(np.median(F) - 1) < .05
digits = lambda v: -np.log10(abs(v[1]/15.061872271373295 - 1))
assert digits(np.linalg.solve(X.T @ X, X.T @ y)) < digits(fit.params) - 2
x = sm.datasets.engel.load_pandas().data["income"].to_numpy()
X = sm.add_constant(x)
h = np.diag(X @ np.linalg.inv(X.T @ X) @ X.T)
assert np.isclose(h.sum(), 2) and round(h.mean(), 4) == 0.0085 and round(h.max(), 2) == 0.25
```

=== code | ols-math-02 | Fifteen columns of chance
skills: ols.matrix-estimator
minutes: 9
level: core

You solve the normal equations yourself. First with the six regressors that come with the data, to compare with statsmodels. Then 150 times over with columns of noise, one after the other.

Guess first how much seven useless columns explain on average, and where adjusted R² will stand.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# Longley's 16 years of the US economy, 1947 to 1962
d = sm.datasets.longley.load_pandas().data
y = d["TOTEMP"].to_numpy(float)
six = d.drop(columns="TOTEMP").to_numpy(float)
n, one = len(y), np.ones(len(y))

def fit(X):
    # the miss stands at a right angle to every column of X
    b = np.linalg.solve(X.T @ X, X.T @ y)
    e = y - X @ b
    return b, 1 - e @ e/((y - y.mean())**2).sum()

b, r2 = fit(np.column_stack([one, six]))
package = sm.OLS(y, sm.add_constant(six)).fit().params
print(f"coefficient of prices, by hand  {b[1]:.5f}")
print(f"coefficient of prices, package  {package[1]:.5f}")
print(f"R² of six real regressors  {r2:.4f}")

rng = np.random.default_rng(4)
R2 = np.zeros((150, 16))
for world in range(150):
    noise = rng.normal(size=(n, 15))
    for p in range(16):
        X = np.column_stack([one, noise[:, :p]])
        R2[world, p] = fit(X)[1]
print("average R² of columns of noise")
for p in (1, 7, 14, 15):
    print(f"  {p:2d} columns  {R2[:, p].mean():.2f}")

p = np.arange(15)
adjusted = 1 - (1 - R2[:, :15])*(n - 1)/(n - 1 - p)
plt.figure(figsize=(6, 3.7))
plt.plot(range(16), R2[:40].T, color="C3", lw=.6, alpha=.6)
plt.plot(range(16), R2.mean(0), color="C1", lw=2.5, label="average R²")
plt.plot(p[:13], adjusted.mean(0)[:13], color="C2", lw=2.5,
         label="average adjusted R²")
plt.legend()
plt.xticks(range(0, 16, 3))
plt.xlabel("columns of random numbers")
plt.ylabel("share explained")
plt.ylim(-.1, 1.05)
```

Each thin line is one set of random columns. It never falls, and at fifteen it always arrives at 1. Between the start and the end the average climbs on a straight line, one fifteenth a column. Adjusted R² stays near zero, which is what noise knows.

The two coefficients agree to five decimals here, because the computer carries sixteen digits. With seven they would not.

```python check
assert abs(R2.mean(0) - np.arange(16)/15).max() < 0.05 and np.allclose(R2[:, 15], 1, atol=1e-6)
assert (np.diff(R2, axis=1) > -1e-8).all() and abs(adjusted.mean(0)[:13]).max() < 0.08
assert f"{b[1]:.5f}" == f"{package[1]:.5f}"
```

=== quiz | ols-math-03 | A column for women, a column for men
skills: ols.matrix-estimator
minutes: 4
level: core

Pay in euros an hour is regressed on a constant, a column that is 1 for women, and a column that is 1 for men. The package prints three coefficients without a word of protest: 14 for the constant, 6 for women, 8 for men. What can you trust?

- [x] Women earn 20 on average and men 22. :: The sums are the same in every best answer.
- [ ] Women earn 6 euros an hour and men 8. :: The 14 belong to everybody as well. Add them.
- [ ] Everybody has a base of 14 euros. :: With 15, 5 and 7 the fit is exactly as good. The base is not a fact.
- [ ] Nothing, because $X'X$ has no inverse. :: The shadow is unique all the same. Only its coordinates are not.
hint: Add 1 to the constant and take 1 from both groups. What changes?
explain: The two columns add up to the constant, so many sets of coefficients give one and the same fit, and the package picked one of them. Leave one column out. Then the constant is the average of that group, and the other coefficient is the difference.

```python check
import numpy as np
import statsmodels.api as sm
woman = np.array([1, 1, 1, 0, 0, 0])
pay = np.array([19, 20, 21, 21, 22, 23])
X = np.column_stack([np.ones(6), woman, 1 - woman])
assert np.allclose(sm.OLS(pay, X).fit().params, [14, 6, 8])
```

=== quiz | ols-math-04 | A hundred francs more on one table
skills: ols.least-squares-geometry
minutes: 3
level: applied

The richest of Engel's families has a leverage of 0.25. Suppose it had spent 100 francs more on food. By how much does the line's prediction *for this family* rise?

- [ ] By 100 francs. :: Then the line would pass through the family. Only a leverage of 1 does that.
- [ ] By 49 francs. :: That is the slope: 100 francs more of income, not of food.
- [x] By 25 francs. :: Leverage is the weight of an observation in its own prediction.
- [ ] By 0.4 francs, one 235th of 100. :: That would be right if all families counted alike.
hint: What does the diagonal of the hat matrix say?
explain: A quarter of the change goes into the line, and only 75 of the 100 francs show up in the residual. That is how a point with a large leverage hides its own mistake. [Lesson 5](/lab/ordinary-least-squares/#ols-robust-pieces) puts it right.
