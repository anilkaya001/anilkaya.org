---
course: ols
module: ols-line
title: 1 · The line of best fit
summary: What OLS does, and recovering a known slope from data.
---

=== read | ols-line-01 | Modelling y with a line
skills: ols.least-squares-geometry
minutes: 6
level: core
heading: The line of best fit

Econometrics starts here. We model an outcome *y* as a straight-line function of a regressor *x*, plus an error *ε* for everything we didn't measure:

$$
y = \beta_0 + \beta_1\cdot x + \varepsilon
$$

β₀ is the intercept and β₁ is the slope — the effect on *y* of a one-unit change in *x*. **Ordinary Least Squares (OLS)** chooses the β's that make the line as close to the points as possible.

::: callout Key idea.
OLS minimises the sum of *squared* vertical gaps between the points and the line: Σ(yᵢ − ŷᵢ)².
:::

=== code | ols-line-02 | Estimate it
skills: ols.coefficient-interpretation
minutes: 10
level: core

We simulate data with a true intercept of 2 and slope of 3, then check that statsmodels recovers them.

```python
import numpy as np, statsmodels.api as sm
import matplotlib.pyplot as plt

rng = np.random.default_rng(0)
n = 200
x = rng.normal(0, 1, n)
y = 2 + 3 * x + rng.normal(0, 1, n)        # truth: β0=2, β1=3

res = sm.OLS(y, sm.add_constant(x)).fit()
print(res.summary())

plt.figure(figsize=(6, 3.7))
plt.scatter(x, y, s=12, color="#da9100", alpha=0.5)
xs = np.linspace(x.min(), x.max(), 50)
plt.plot(xs, res.params[0] + res.params[1] * xs, color="#c9c6ac", lw=2)
plt.xlabel("x"); plt.ylabel("y")
plt.title(f"intercept={res.params[0]:.2f}, slope={res.params[1]:.2f}")
```

=== interactive | ols-line-03 | Feel the fit
skills: ols.least-squares-geometry
minutes: 8
level: core
param: slope | True slope β₁ | −5 to 5 by 0.1 | 3
param: noise | Noise σ | 0.1 to 4 by 0.1 | 1

Drag the sliders. Watch the line, the estimated slope, and its standard error react in real time — more noise means a fuzzier, less certain estimate.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0); n = 200
x = rng.normal(0, 1, n)
y = 2 + {{slope}} * x + rng.normal(0, {{noise}}, n)
res = sm.OLS(y, sm.add_constant(x)).fit()
plt.figure(figsize=(6, 3.7))
plt.scatter(x, y, s=12, color="#da9100", alpha=0.5)
xs = np.linspace(x.min(), x.max(), 50)
plt.plot(xs, res.params[0] + res.params[1]*xs, color="#c9c6ac", lw=2)
plt.title(f"beta1_hat = {res.params[1]:.2f}   SE = {res.bse[1]:.3f}")
```

=== quiz | ols-line-04 | Check
skills: ols.coefficient-interpretation
minutes: 5
level: core

Holding n fixed, doubling the noise σ does what to the slope's standard error?

- [ ] halves it
- [ ] leaves it unchanged
- [x] roughly doubles it
- [ ] quadruples it

hint: The standard error of β̂₁ is proportional to σ.
explain: SE(β̂₁) ∝ σ, so doubling σ roughly doubles the standard error — the slider shows exactly this.

=== truefalse | ols-line-05 | Does a great fit prove the cause?
skills: ols.least-squares-geometry
minutes: 3
level: core

You just fit the line and read off the summary. Claim: **a regression with R² = 0.92 has clearly captured the causal effect** of the regressor on *y*.

answer: false
hint: R² measures in-sample fit. Does fit say anything about whether x is correlated with the error?
explain: This is the **high-R²-is-causal trap**. R² is only the fraction of *in-sample* variance the line reproduces — it says nothing about bias, omitted variables, or causation. A confounded regression (ability omitted from wage~schooling) can sit at R²≈0.9, while a perfectly unbiased causal estimate can have R²≈0.1. Boundary: R² and t-stats describe *fit and noise*; a causal claim needs E[ε|x]=0, which no in-sample statistic can certify. Whenever a defence of *causality* cites R² or a t-stat, suspect this error.
