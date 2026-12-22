---
course: iv2sls
module: iv2sls-why-ols-fails
title: 1 · Why OLS fails
summary: Endogeneity from omitted variables and simultaneity makes OLS biased and inconsistent.
---

=== read | iv2sls-why-ols-fails-01 | The exogeneity assumption
skills: iv2sls.endogeneity
minutes: 6
level: applied
heading: What OLS quietly assumes

Write the model as

$$
y = \beta_0 + \beta_1\cdot x + \varepsilon
$$

OLS gives a consistent, unbiased estimate of β₁ **only if the regressor is exogenous**: the error term ε must be uncorrelated with x, written `Cov(x, ε) = 0`. Intuitively, everything we left out of the model (bundled into ε) must not move together with x.

When instead `Cov(x, ε) ≠ 0` we say x is *endogenous*. OLS then attributes to x variation that really belongs to ε, and β̂₁ is pulled away from the truth.

::: callout Key idea.
OLS regresses y on *all* the comovement between x and y. If part of that comovement runs through ε, OLS cannot tell the causal part from the contaminated part — and the bias does *not* shrink as n → ∞.
:::

## Two classic ways endogeneity arises

- **Omitted variables.** A confounder u drives both x and y. Leaving u out dumps it into ε, so x and ε share u.
- **Simultaneity / reverse causality.** y also feeds back into x (price ↔ quantity, police ↔ crime), so x responds to the same shocks as y.

=== read | iv2sls-why-ols-fails-02 | The sign and size of the bias
skills: iv2sls.instrument-relevance
minutes: 6
level: applied
heading: How big is the OLS bias?

Suppose the true structural model has a confounder u that we cannot observe:

$$
x = \pi\cdot u + v, \quad y = \beta_0 + \beta_1\cdot x + \gamma\cdot u + \eta
$$

Because u appears in both equations, x carries information about u, and u sits inside the regression error ε = γ·u + η. The asymptotic OLS bias is

$$
\plim \hat\beta_1 = \beta_1 + \gamma \cdot \Cov(x,u)/\Var(x)
$$

So the bias has the **sign of γ·π** (the product of how u affects y and how u affects x). If both effects are positive, OLS *over*states β₁; if they have opposite signs it *under*states it.

::: callout Key idea.
More data sharpens a *wrong* answer: the standard error shrinks around a biased point. Precision is not the same as correctness.
:::

This is why we need a new strategy. We cannot fix endogeneity by collecting more rows — we need *extra information* in the form of an instrument, the subject of Module 2.

=== code | iv2sls-why-ols-fails-03 | Watch OLS miss the truth
skills: iv2sls.endogeneity
minutes: 10
level: applied

True β₁ = 2. A hidden confounder u raises both x and y, so OLS overshoots — and tightening n does not help.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0)

def ols_slope(n):
    u = rng.normal(0,1,n)                # hidden confounder
    x = 1.0*u + rng.normal(0,1,n)        # u drives x
    y = 1 + 2*x + 3*u + rng.normal(0,1,n)# u also drives y (true beta1=2)
    return sm.OLS(y, sm.add_constant(x)).fit().params[1]

ns = [50,100,200,500,1000,2000]
est = [ols_slope(n) for n in ns]
for n,b in zip(ns,est):
    print(f'n={n:5d}   OLS beta1_hat = {b:.3f}   (true = 2.000)')

plt.figure(figsize=(6,3.7))
plt.axhline(2,color='#c9c6ac',ls='--',lw=2,label='true beta1 = 2')
plt.plot(ns,est,'o-',color='#da9100',lw=2,label='OLS estimate')
plt.xlabel('sample size n'); plt.ylabel('beta1_hat')
plt.title(f'OLS converges to {est[-1]:.2f}, not 2  (inconsistent)')
plt.legend()
```

=== interactive | iv2sls-why-ols-fails-04 | Confounding slider
skills: iv2sls.instrument-relevance
minutes: 8
level: applied
param: gamma | Confounder strength γ (effect of u on y) | −4 to 4 by 0.25 | 3

γ controls how strongly the hidden u also pushes y. At γ = 0 there is no confounding and OLS is fine; crank it up and the estimate drifts away from the true 2.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0); n=800
u = rng.normal(0,1,n)
x = 1.0*u + rng.normal(0,1,n)
y = 1 + 2*x + {{gamma}}*u + rng.normal(0,1,n)
res = sm.OLS(y, sm.add_constant(x)).fit()
b = res.params[1]
plt.figure(figsize=(6,3.7))
plt.scatter(x,y,s=10,color='#da9100',alpha=.4)
xs=np.linspace(x.min(),x.max(),50)
plt.plot(xs,res.params[0]+b*xs,color='#c9c6ac',lw=2,label='OLS fit')
plt.plot(xs,res.params[0]+2*xs,color='#af983f',lw=2,ls='--',label='true slope=2')
plt.legend(); plt.title(f'gamma={{gamma}}  ->  OLS beta1_hat = {b:.2f}  (bias {b-2:+.2f})')
```

=== quiz | iv2sls-why-ols-fails-05 | Check: source of the bias
skills: iv2sls.endogeneity
minutes: 5
level: applied

An unobserved variable raises both schooling x and wages y. We regress wages on schooling by OLS. What happens as the sample grows very large?

- [ ] The estimate converges to the true return to schooling
- [x] The estimate stays biased; only its standard error shrinks
- [ ] The bias grows without bound
- [ ] OLS becomes unbiased once n > 1000

hint: Endogeneity is about consistency, not sampling noise.
explain: Omitted-variable bias does not vanish with n. The point estimate converges to a wrong number while its SE shrinks around that wrong number — precise but inconsistent.

=== quiz | iv2sls-why-ols-fails-06 | Check: sign of the bias
skills: iv2sls.instrument-relevance
minutes: 5
level: applied

In x = π·u + v and y = β₁·x + γ·u + η, suppose γ > 0 and π > 0. OLS will tend to…

- [x] overstate β₁
- [ ] understate β₁
- [ ] estimate β₁ exactly
- [ ] give a negative β̂₁ regardless

hint: The asymptotic bias has the sign of γ·π.
explain: With γ·π > 0 the omitted u creates positive comovement between x and the error, so OLS attributes extra positive slope to x and overstates β₁.
