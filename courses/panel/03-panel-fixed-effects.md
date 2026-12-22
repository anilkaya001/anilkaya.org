---
course: panel
module: panel-fixed-effects
title: 3 · Fixed effects: within transformation & entity dummies
summary: Fixed effects estimate β₁ from within-entity variation only, sweeping out αᵢ. We do it two equivalent ways — entity dummies and hand-coded demeaning — and confirm both kill the bias.
---

=== read | panel-fixed-effects-01 | The within transformation: subtract each entity's mean
skills: panel.random-effects
minutes: 6
level: advanced
heading: Fixed effects = use only within-entity variation

Start from the model and average it *over time within each entity* (the entity mean, denoted with a bar):

$$
\bar y_i = \beta_0 + \beta_1\cdot \bar x_i + \alpha_i + \bar\varepsilon_i
$$

Now subtract this entity-mean equation from the original. The constant β₀ cancels, and crucially **αᵢ − αᵢ = 0** — the troublesome entity effect *vanishes*:

$$
(y_{it} - \bar y_i) = \beta_1\cdot(x_{it} - \bar x_i) + (\varepsilon_{it} - \bar\varepsilon_i)
$$

This is the **within (fixed-effects) transformation**. We regress demeaned y on demeaned x — with *no intercept*, since demeaning already removed it. Because αᵢ is gone, any correlation between αᵢ and x can no longer bias β₁.

::: callout Key idea.
Demeaning within each entity removes *everything* that is constant within that entity — including the unobserved αᵢ. What remains is pure within-entity variation, which gives a consistent β₁ even when Cov(x, α) ≠ 0.
:::

## The cost

Anything that does not vary within an entity (gender, a country's geography, a time-invariant treatment) is also wiped out and **cannot** be estimated by FE. FE buys consistency for x by discarding between-entity information.

=== code | panel-fixed-effects-02 | Method A — entity dummies
skills: panel.hausman
minutes: 10
level: advanced

Add a dummy for each entity with C(entity). This literally fits a separate intercept per entity, so x's slope uses only within-entity movement. Compare to the biased pooled slope.

```python
import numpy as np, pandas as pd, statsmodels.formula.api as smf
rng = np.random.default_rng(0)
N, T = 40, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = 0.8*alpha[entity] + rng.normal(0, 1, N*T)
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)   # true beta1 = 2
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
pooled = smf.ols('y ~ x', df).fit()
fe_dum = smf.ols('y ~ x + C(entity)', df).fit()      # one intercept per entity
print('TRUE beta1            = 2.000')
print('Pooled OLS beta1      = %.3f  (biased)'    % pooled.params['x'])
print('FE (entity dummies)   = %.3f  (consistent)'% fe_dum.params['x'])
print('\nFE estimated %d entity intercepts (the alpha_i absorbed).' % N)
print('FE std error on x     = %.3f' % fe_dum.bse['x'])
```

=== code | panel-fixed-effects-03 | Method B — demean by hand, then OLS
skills: panel.random-effects
minutes: 10
level: advanced

groupby('entity').transform('mean') gives each row its entity mean. Subtract it from y and x, then OLS WITHOUT a constant. The slope matches the dummy approach exactly.

```python
import numpy as np, pandas as pd, statsmodels.api as sm, statsmodels.formula.api as smf
rng = np.random.default_rng(0)
N, T = 40, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = 0.8*alpha[entity] + rng.normal(0, 1, N*T)
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
# within transformation: subtract each entity's own mean
df['y_dm'] = df['y'] - df.groupby('entity')['y'].transform('mean')
df['x_dm'] = df['x'] - df.groupby('entity')['x'].transform('mean')
within = sm.OLS(df['y_dm'], df['x_dm']).fit()   # NO constant: demeaning removed it
fe_dum = smf.ols('y ~ x + C(entity)', df).fit()
print('Within (hand demean) beta1 = %.4f' % within.params.iloc[0])
print('FE (entity dummies)  beta1 = %.4f' % fe_dum.params['x'])
print('--> identical slope: the two methods are algebraically the same.')
msg = '\nNote: the hand-demeaned SE = %.4f is slightly too SMALL because OLS' % within.bse.iloc[0]
print(msg)
print('did not subtract the N = %d degrees of freedom for the absorbed' % N)
print('entity intercepts. The dummy version SE = %.4f is the correct one.' % fe_dum.bse['x'])
```

=== interactive | panel-fixed-effects-04 | Slider: pooled drifts, fixed effects holds
skills: panel.hausman
minutes: 8
level: advanced
param: corr | loading of α onto x | −1.5 to 1.5 by 0.1 | 0.9

Same loading slider as Module 2, but now both estimators are shown. No matter how you move it, the FE slope stays pinned near the true value of 2 while pooled wanders.

```python
import numpy as np, pandas as pd, statsmodels.api as sm, statsmodels.formula.api as smf, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
N, T = 30, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = {{corr}}*alpha[entity] + rng.normal(0, 1, N*T)
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
pooled = smf.ols('y ~ x', df).fit().params['x']
yd = df['y'] - df.groupby('entity')['y'].transform('mean')
xd = df['x'] - df.groupby('entity')['x'].transform('mean')
fe = sm.OLS(yd, xd).fit().params.iloc[0]
plt.figure(figsize=(6,3.7))
plt.axhline(2.0, color='#6f6b57', ls='--', lw=2, label='true = 2')
plt.bar(['pooled','fixed effects'], [pooled, fe], color=['#da9100','#af983f'])
plt.ylabel('estimated beta1'); plt.ylim(0, max(3.2, pooled+0.5))
plt.legend()
plt.title('pooled = %.2f   FE = %.2f   (true 2.00)' % (pooled, fe))
```

=== quiz | panel-fixed-effects-05 | Check: why no constant?
skills: panel.random-effects
minutes: 5
level: advanced

After the within transformation (yᵢₜ − ȳᵢ) on (xᵢₜ − x̄ᵢ), why do we run OLS WITHOUT an intercept?

- [ ] An intercept would reintroduce αᵢ
- [x] Demeaning forces both variables to have mean zero, so the intercept is identically zero
- [ ] statsmodels does not allow intercepts in panel models
- [ ] To save a degree of freedom for the slope

hint: What is the mean of a demeaned variable?
explain: Subtracting each entity's mean makes the overall mean of both demeaned variables exactly zero, so any fitted intercept would be zero. We drop it (and the dummy method already fits per-entity intercepts that play that role).

=== quiz | panel-fixed-effects-06 | Check: what FE cannot estimate
skills: panel.hausman
minutes: 5
level: advanced

Your panel includes a regressor 'female' that never changes within a person. What does the fixed-effects (within) estimator do with its coefficient?

- [ ] Estimates it precisely
- [x] Cannot estimate it — demeaning wipes out any time-invariant regressor
- [ ] Estimates it but with the wrong sign
- [ ] Uses it as the entity effect

hint: Demean a variable that is constant within an entity — what's left?
explain: A within-entity-constant variable becomes all zeros after demeaning, so FE has no variation to estimate its coefficient. This is FE's main limitation; random effects (Module 4) can recover such coefficients if its assumption holds.

=== fillblank | panel-fixed-effects-07 | Name the transformation
skills: panel.random-effects
minutes: 4
level: advanced

The estimator that removes time-invariant unit confounders by subtracting each entity's own time-mean from every observation is the ___ (fixed-effects) estimator.

lead: You just derived (yᵢₜ − ȳᵢ) = β₁·(xᵢₜ − x̄ᵢ) + (εᵢₜ − ε̄ᵢ): demeaning made αᵢ − αᵢ = 0 vanish.
accept: within | within estimator | within transformation | within-transformation | fixed effects | fixed-effects | fe | demeaning
hint: It uses only the variation of x around each entity's own mean — its mirror image, the 'between' estimator, uses cross-entity means.
explain: The within-vs-between mix-up. The **within** estimator demeans each entity, sweeping out everything constant per entity — including αᵢ — and so identifies β₁ from within-entity variation alone. The tempting confusion with the BETWEEN estimator fails because between uses only cross-entity means, the very channel αᵢ contaminates, so it cannot purge the heterogeneity. Boundary: within buys consistency but discards all between-entity (time-invariant) information, so any regressor constant within an entity is wiped out and unidentified.

=== truefalse | panel-fixed-effects-08 | Can FE price a fixed trait?
skills: panel.hausman
minutes: 3
level: advanced

Because fixed effects is the consistent estimator under correlated αᵢ, it can also recover the coefficient on a *time-invariant* regressor such as a person's gender.

answer: false
hint: The within transform subtracts each entity's mean — what happens to a variable that never changes within an entity?
explain: The 'FE estimates everything' trap. FE is consistent under correlated αᵢ, but the within demeaning that buys that consistency also subtracts off any variable constant within an entity — a time-invariant regressor becomes all zeros and drops out, so its coefficient is **unidentified**. The tempting belief fails on this exact margin: consistency for x is bought by discarding between-entity information, and a time-invariant trait lives entirely in that discarded between part. Boundary: to price a time-invariant regressor you need RE (or pooled OLS), which retains between-entity variation — at the cost of assuming Cov(x, αᵢ)=0.

=== truefalse | panel-fixed-effects-09 | Smaller SEs, so use RE?
skills: panel.random-effects
minutes: 3
level: advanced

You just confirmed fixed effects sweeps αᵢ away and stays consistent under correlated αᵢ. Even so, since random effects yields smaller standard errors, RE is the better estimator to report here.

answer: false
hint: RE's smaller standard errors are only meaningful if RE is centered on the truth — is it, when αᵢ correlates with x?
explain: The efficiency-over-consistency trap, the central FE-vs-RE error. Under correlated αᵢ, RE is **inconsistent**, so its smaller standard errors describe a tight interval around the wrong value — consistency must come before efficiency. The seductive 'smaller SEs win' rule fails because precision is only a virtue once the estimator is centered on the truth, and demeaning is what guarantees that here. Boundary: RE's efficiency genuinely wins when Cov(x, αᵢ)=0 (Hausman fails to reject), where both estimators are consistent and RE is simply tighter.
