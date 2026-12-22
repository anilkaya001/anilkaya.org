---
course: panel
module: panel-pooled-bias
title: 2 · Pooled OLS and its bias
summary: Pooled OLS ignores the panel structure and treats αᵢ as part of the error. We show, in code and with a slider, that this biases β₁ whenever αᵢ correlates with x.
---

=== read | panel-pooled-bias-01 | Pooled OLS: pretend the panel is one big cross-section
skills: panel.within-estimator
minutes: 6
level: advanced
heading: Pooled OLS

The laziest estimator stacks all N·T rows and runs ordinary OLS as if every row were an independent draw:

$$
y_{it} = \beta_0 + \beta_1\cdot x_{it} + u_{it}, \quad \text{where } u_{it} = \alpha_i + \varepsilon_{it}
$$

This is just `smf.ols("y ~ x", df)`. It throws the entity effect into the error term `uᵢₜ` and hopes for the best.

## When is pooled OLS okay?

Pooled OLS is *consistent* only if the regressor is uncorrelated with the **whole** composite error, which requires `Cov(xᵢₜ, αᵢ) = 0`. If αᵢ is correlated with x, pooled OLS inherits exactly the omitted-variable bias from Module 1.

::: callout Key idea.
Pooled OLS = OLS that buries αᵢ in the error. It is unbiased when αᵢ ⟂ x, and biased otherwise. There is also a second, milder problem even when it's unbiased — read on.
:::

## A second problem: clustered errors

Even if `Cov(x, α)=0`, every observation of entity i shares the same αᵢ. That makes the errors **correlated within an entity** (serial / cluster correlation), so the default OLS standard errors are wrong — usually too small. Practitioners cluster standard errors by entity. We focus on the slope bias here, but keep this in mind.

=== code | panel-pooled-bias-02 | Pooled OLS overshoots the true slope
skills: panel.fe-inference
minutes: 10
level: advanced

Same panel as Module 1 (true β₁ = 2, Corr(x, α) ≈ 0.8). Watch pooled OLS report a slope well above 2.

```python
import numpy as np, pandas as pd, statsmodels.formula.api as smf, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
N, T = 40, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = 0.8*alpha[entity] + rng.normal(0, 1, N*T)
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)   # TRUE beta1 = 2
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
pooled = smf.ols('y ~ x', df).fit()
print('TRUE beta1        = 2.000')
print('Pooled OLS beta1  = %.3f' % pooled.params['x'], '  <-- biased upward')
print('Pooled intercept  = %.3f' % pooled.params['Intercept'])
plt.figure(figsize=(6,3.7))
plt.scatter(df.x, df.y, s=10, color='#c9c6ac', alpha=.6)
xs = np.linspace(df.x.min(), df.x.max(), 50)
plt.plot(xs, pooled.params['Intercept']+pooled.params['x']*xs, color='#da9100', lw=2.5, label='pooled fit')
plt.plot(xs, 1 + 2.0*xs, color='#6f6b57', lw=2, ls='--', label='true line (slope 2)')
plt.legend(); plt.xlabel('x'); plt.ylabel('y')
plt.title('pooled beta1 = %.2f  vs  true 2.00' % pooled.params['x'])
```

=== read | panel-pooled-bias-03 | Why the pooled line tilts too steeply
skills: panel.within-estimator
minutes: 6
level: advanced
heading: Seeing the bias geometrically

Recall each entity is a little cloud sitting at its own height αᵢ. Because `x` is correlated with αᵢ, entities with *high x* are also the entities with *high αᵢ* — their whole cloud sits higher up. The pooled regression line tries to pass through all clouds at once, so it tilts **steeper** than the true within-cloud relationship to reach those raised high-x clouds.

- The *between-entity* variation (high-α clouds at high x) inflates the apparent slope.
- The *within-entity* relationship — how y moves when x moves *for a fixed entity* — is the unbiased β₁ we actually want.

::: callout Key idea.
Pooled OLS mixes the between-entity and within-entity signals. When αᵢ correlates with x, the between part is contaminated, so the mix is biased. Fixed effects (Module 3) will throw away the between part and keep only the clean within part.
:::

=== interactive | panel-pooled-bias-04 | Slider: dial the αᵢ–x correlation
skills: panel.fe-inference
minutes: 8
level: advanced
param: corr | loading of α onto x | −1.5 to 1.5 by 0.1 | 0.8

Move the slider to change how strongly the entity effect loads onto x. The pooled slope is shown in the title; the true slope is always 2. At loading 0 pooled is fine; crank it up and pooled drifts away.

```python
import numpy as np, pandas as pd, statsmodels.formula.api as smf, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
N, T = 30, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = {{corr}}*alpha[entity] + rng.normal(0, 1, N*T)
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
pooled = smf.ols('y ~ x', df).fit()
b = pooled.params['x']
plt.figure(figsize=(6,3.7))
plt.scatter(df.x, df.y, s=10, color='#c9c6ac', alpha=.6)
xs = np.linspace(df.x.min(), df.x.max(), 50)
plt.plot(xs, pooled.params['Intercept']+b*xs, color='#da9100', lw=2.5, label='pooled')
plt.plot(xs, 1+2.0*xs, color='#6f6b57', lw=2, ls='--', label='true (2.0)')
plt.legend(); plt.xlabel('x'); plt.ylabel('y')
plt.title('pooled beta1 = %.2f   (true = 2.00)' % b)
```

=== quiz | panel-pooled-bias-05 | Check: direction of the bias
skills: panel.within-estimator
minutes: 5
level: advanced

You set the slider so α loads NEGATIVELY onto x (loading ≈ −1.5). What happens to the pooled slope relative to the true value of 2?

- [ ] It stays at 2 — the sign of the loading doesn't matter
- [ ] It is biased upward (above 2)
- [x] It is biased downward (below 2)
- [ ] It becomes exactly 0

hint: Bias direction follows the sign of Cov(x, α).
explain: A negative loading makes Cov(x, α) < 0, so high-x entities sit lower (low α). That flattens the apparent slope, pulling pooled OLS below the true value of 2.

=== fillblank | panel-pooled-bias-06 | Pooled OLS: inefficient, or worse?
skills: panel.fe-inference
minutes: 4
level: advanced

When the entity effect αᵢ is correlated with the regressor, pooled OLS is not merely inefficient — its slope estimate β̂₁ is ___ and inconsistent.

lead: You watched the pooled line tilt too steeply because high-x entities also sit at high αᵢ.
accept: biased
hint: Inconsistency is the large-sample word; what is the finite-sample word for an estimate that is centered off-target?
explain: The 'pooled OLS is just inefficient' trap. Correlated αᵢ is textbook omitted-variable bias, so β̂₁ is **biased** AND inconsistent — wrong in finite samples and still wrong as n→∞. The tempting belief that pooling only costs precision fails because the omitted αᵢ sits in the error and shares variation with x, tilting the slope. Boundary: if αᵢ were uncorrelated with x, pooled OLS would be merely inefficient (not biased) — efficiency loss only, which is exactly the RE case.
