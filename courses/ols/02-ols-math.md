---
course: ols
module: ols-math
title: 2 · How OLS finds the line
summary: The normal equations — OLS in one line of linear algebra.
---

=== read | ols-math-01 | The normal equations
skills: ols.matrix-estimator
minutes: 6
level: core
heading: Where the estimate comes from

Stack the data into a matrix *X* (a column of 1s for the intercept, then *x*) and a vector *y*. Minimising the squared residuals has a famous closed-form solution, the **normal equations**:

$$
\hat\beta = (X^{\mathsf{T}}X)^{-1}\, X^{\mathsf{T}}y
$$

That single formula *is* OLS. statsmodels computes it (more carefully, via a stable decomposition), but the result is identical.

=== code | ols-math-02 | Compute β̂ by hand vs statsmodels
skills: ols.sampling-uncertainty
minutes: 10
level: core

Solve the normal equations with NumPy and confirm it matches sm.OLS exactly.

```python
import numpy as np, statsmodels.api as sm
rng = np.random.default_rng(0); n = 100
x = rng.normal(0, 1, n)
y = 1 + 2 * x + rng.normal(0, 1, n)
X = sm.add_constant(x)

beta_manual = np.linalg.solve(X.T @ X, X.T @ y)   # (X'X)^{-1} X'y
beta_sm = sm.OLS(y, X).fit().params

print("normal equations :", beta_manual.round(4))
print("statsmodels      :", beta_sm.round(4))
```

=== quiz | ols-math-03 | Check
skills: ols.matrix-estimator
minutes: 5
level: core

In β̂ = (XᵀX)⁻¹Xᵀy, what does the column of 1s in X provide?

- [ ] the slope
- [x] the intercept
- [ ] the residuals
- [ ] the standard errors

hint: Think about what a constant regressor estimates.
explain: The constant (column of 1s) lets the model estimate the intercept β₀.

=== quiz | ols-math-04 | Is β̂ unbiased for the causal return?
skills: ols.sampling-uncertainty
minutes: 5
level: core

You just computed β̂ = (XᵀX)⁻¹Xᵀy. For wage on schooling it returns β̂ = 0.08 with R² = 0.31 and t = 9.2. This β̂ is unbiased for the *causal* return to schooling…

- [ ] …yes, because t = 9.2 is highly significant :: A big t-stat is about sampling noise, not bias — the formula (XᵀX)⁻¹Xᵀy is exact regardless of significance.
- [ ] …yes, because R² = 0.31 shows the model fits well :: Fit ≠ identification — this is the omitted-variable trap; R² can be high while β̂ is badly confounded.
- [x] …only if schooling is uncorrelated with the error (e.g. unobserved ability)
- [ ] …only if the errors are homoskedastic :: Homoskedasticity affects only the standard errors, not whether β̂ is unbiased.

hint: The normal equations always return a number. Unbiasedness is a separate condition: E[ε|x]=0.
explain: This is the **fit-vs-identification trap**. The formula β̂ = (XᵀX)⁻¹Xᵀy mechanically produces an estimate no matter what — unbiasedness for the causal effect needs E[ε|x]=0. Unobserved ability lives in ε and correlates with schooling, so β̂ is biased upward regardless of t or R². Boundary: t and R² certify nothing about exogeneity — that gap is exactly why instrumental variables exist.
