---
course: mle
module: identification
title: 3 · Identification and profile likelihood
summary: Detect observationally equivalent parameters before trusting optimization.
---

=== read | mle-identification-guide | Identification and profile likelihood: research guide
skills: mle.information, mle.mle-identification
minutes: 7
level: applied
heading: Identification and profile likelihood

::: lead
Detect observationally equivalent parameters before trusting optimization.
:::

Numerical convergence cannot repair identification: a flat profile or rank-deficient Hessian signals that the data do not separate parameters.

::: callout Workflow.
Use expected or observed curvature to quantify local precision.
:::

**Diagnostic:** Inspect Hessian sign, conditioning, and information equality. The main failure to avoid is standard errors from a flat or wrongly signed objective.

=== interactive | mle-identification-lab | Information and curvature intuition lab
skills: mle.information
minutes: 6
level: applied
param: rho | Regressor correlation ρ | 0 to 0.99 by 0.01 | 0.5
param: n | Sample size n | 40 to 400 by 20 | 150

Push the regressor correlation ρ toward 1: the profile log-likelihood ridge for β₁ goes flat and the X'X condition number and SE explode — the data can't separate the two effects.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = int({{n}}); rho = {{rho}}
x1 = rng.normal(0, 1, n)
x2 = rho*x1 + np.sqrt(1 - rho**2)*rng.normal(0, 1, n)   # correlated regressor
y = 1.0*x1 + 1.0*x2 + rng.normal(0, 1, n)               # true betas both = 1
X = np.column_stack([np.ones(n), x1, x2])
res = sm.OLS(y, X).fit()
se1 = res.bse[1]; cond = np.linalg.cond(X.T @ X)
# profile log-likelihood over beta1, concentrating out const, beta2, sigma
Z = np.column_stack([np.ones(n), x2]); Zp = np.linalg.pinv(Z)
b1 = np.linspace(1 - 3, 1 + 3, 150); prof = []
for b in b1:
    r = y - b*x1
    resid = r - Z @ (Zp @ r)
    s2 = np.mean(resid**2)
    prof.append(-0.5*n*(np.log(2*np.pi*s2) + 1))
plt.figure(figsize=(6, 3.7))
plt.plot(b1, prof, color="#b5179e", lw=2)
plt.axvline(1.0, color="#8a8a8a", ls=":", lw=1.5, label="true β₁ = 1")
plt.xlabel("β₁"); plt.ylabel("profile log-likelihood")
plt.title(f"cond(X'X) = {cond:,.0f}   SE(β̂₁) = {se1:.2f}"); plt.legend()
print(f"condition number of X'X = {cond:,.0f}")
print(f"SE of beta1 = {se1:.3f}  (flat profile => weak identification)")
```

=== code | mle-identification-worked | Identification and profile likelihood: worked Python model
skills: mle.information
minutes: 10
level: applied

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
y = np.array([1, 0, 1, 1, 0, 1, 1, 1])
grid = np.linspace(0.05, 0.95, 181)
loglike = np.array([(y*np.log(p) + (1-y)*np.log(1-p)).sum() for p in grid])
p_hat = grid[np.argmax(loglike)]
print(f"Grid MLE: {p_hat:.3f}")
print(f"Sample mean: {y.mean():.3f}")
```

=== codechallenge | mle-identification-challenge | Information and curvature code challenge
skills: mle.information
minutes: 12
level: applied

Compute the Bernoulli log-likelihood over the grid and save the maximizing probability as p_hat.

```python starter
import numpy as np
y = np.array([1, 1, 0, 1, 0, 1])
grid = np.linspace(0.05, 0.95, 181)
loglike = ...
p_hat = ...
```

```python tests
expected = np.array([(y*np.log(p)+(1-y)*np.log(1-p)).sum() for p in grid])
assert np.allclose(loglike, expected)
assert np.isclose(p_hat, grid[np.argmax(expected)])
print("grader: likelihood and maximizer are correct")
```

hint: Each observation contributes y log(p)+(1-y) log(1-p).
hint: Evaluate every grid value, then use argmax.
success: The numerical result and the information and curvature workflow both pass the grader.

=== case | mle-identification-case | Likelihood identification: model decision
skills: mle.mle-identification
minutes: 8
level: applied

A team is about to report results without checking profile likelihoods and curvature in every parameter direction.

step: What is the best next action?
- [x] Verify distinct parameter values imply distinct observable distributions.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to verify distinct parameter values imply distinct observable distributions.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] multiple parameter combinations fitting identically
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is multiple parameter combinations fitting identically.

=== match | mle-identification-match | Likelihood identification: evidence map
skills: mle.mle-identification
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Verify distinct parameter values imply distinct observable distributions.
Diagnostic evidence => profile likelihoods and curvature in every parameter direction
Failure to guard against => multiple parameter combinations fitting identically
