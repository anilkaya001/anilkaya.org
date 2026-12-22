---
course: panel
module: panel-random-effects
title: 4 · Random effects & choosing FE vs RE
summary: Random effects treats αᵢ as random noise uncorrelated with x, gaining efficiency and time-invariant coefficients — but only if that assumption holds. The Hausman idea tells you which to trust.
---

=== read | panel-random-effects-01 | Random effects: αᵢ as a random draw
skills: panel.dynamic-panel
minutes: 6
level: advanced
heading: The random-effects model

Random effects (RE) keeps the same equation but makes a strong **assumption** about αᵢ:

$$
y_{it} = \beta_0 + \beta_1\cdot x_{it} + \alpha_i + \varepsilon_{it}, \quad \text{with } \Cov(x_{it}, \alpha_i) = 0
$$

RE treats αᵢ as a *random* entity-specific intercept drawn from a distribution with variance σ²_α, **uncorrelated with x**. Estimation is by (feasible) GLS, which is equivalent to a partial demeaning: subtract a fraction θ of each entity mean, where

$$
\theta = 1 - \sqrt{\frac{\sigma^2_\varepsilon}{\sigma^2_\varepsilon + T\cdot\sigma^2_\alpha}}
$$

## FE vs RE as two extremes of partial demeaning

- **Pooled OLS** subtracts θ = 0 of the entity mean (no demeaning).
- **Fixed effects** subtracts θ = 1 (full demeaning).
- **Random effects** picks θ between 0 and 1 — a data-driven compromise.

::: callout Key idea.
If Cov(x, α) = 0, RE is the *best* estimator: it is consistent like FE but more **efficient** (smaller standard errors), and it can estimate time-invariant regressors. If Cov(x, α) ≠ 0, RE is **biased** — only FE survives.
:::

=== code | panel-random-effects-02 | Random effects via MixedLM (αᵢ ⟂ x)
skills: panel.dynamic-panel
minutes: 10
level: advanced

When the entity effect is genuinely uncorrelated with x, RE and FE agree on the slope, but RE reports a smaller standard error. We fit a random-intercept model with mixedlm and compare to the correctly-counted FE standard error (the dummy version).

```python
import numpy as np, pandas as pd, statsmodels.formula.api as smf
rng = np.random.default_rng(0)
N, T = 50, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = rng.normal(0, 1, N*T)                 # loading = 0: alpha independent of x
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
# Fixed effects via entity dummies (gives the CORRECT standard error)
fe = smf.ols('y ~ x + C(entity)', df).fit()
# Random effects: random intercept per entity
re = smf.mixedlm('y ~ x', df, groups=df['entity']).fit()
print('TRUE beta1 = 2.000   (here Cov(x, alpha) = 0)')
print('FE  beta1 = %.3f   SE = %.3f' % (fe.params['x'], fe.bse['x']))
print('RE  beta1 = %.3f   SE = %.3f' % (re.params['x'], re.bse['x']))
print('\nEstimated entity-effect variance (Group Var) = %.3f' % re.cov_re.iloc[0,0])
print('--> slopes agree; RE has the smaller SE, so it is more efficient here.')
```

=== code | panel-random-effects-03 | Now break RE's assumption: αᵢ correlates with x
skills: panel.dynamic-panel
minutes: 10
level: advanced

Reintroduce correlation between alpha and x. RE (like pooled) is now biased; only FE recovers 2. This divergence is exactly what a Hausman test detects.

```python
import numpy as np, pandas as pd, statsmodels.api as sm, statsmodels.formula.api as smf
rng = np.random.default_rng(0)
N, T = 50, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = 0.9*alpha[entity] + rng.normal(0, 1, N*T)   # loading != 0: RE assumption FAILS
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
yd = df['y'] - df.groupby('entity')['y'].transform('mean')
xd = df['x'] - df.groupby('entity')['x'].transform('mean')
fe = sm.OLS(yd, xd).fit().params.iloc[0]
re = smf.mixedlm('y ~ x', df, groups=df['entity']).fit().params['x']
print('TRUE beta1 = 2.000   (Cov(x, alpha) != 0)')
print('FE  beta1 = %.3f   <- still consistent' % fe)
print('RE  beta1 = %.3f   <- biased away from 2' % re)
print('\nThe gap |FE - RE| = %.3f signals RE is inconsistent here.' % abs(fe-re))
print('A large gap => prefer FE (this is the Hausman intuition).')
```

=== read | panel-random-effects-04 | The Hausman idea: let the gap decide
skills: panel.dynamic-panel
minutes: 6
level: advanced
heading: Choosing FE vs RE: the Hausman intuition

The two estimators react differently to a correlated αᵢ:

- **FE** is consistent *whether or not* Cov(x, α) = 0 — it always demeans αᵢ away. Its price is lost efficiency and no time-invariant coefficients.
- **RE** is consistent *and* efficient *only if* Cov(x, α) = 0. If that fails, RE is biased.

So compare them. Under the RE assumption both estimate the same β₁, so `β̂_FE − β̂_RE` should be small (just sampling noise). If the assumption fails, RE is pulled away while FE stays put, and the gap grows.

$$
\begin{aligned} H = {} & (\hat\beta_{\text{FE}} - \hat\beta_{\text{RE}})' \cdot [\Var(\hat\beta_{\text{FE}}) - \Var(\hat\beta_{\text{RE}})]^{-1} \\ & \cdot (\hat\beta_{\text{FE}} - \hat\beta_{\text{RE}}) \end{aligned}
$$

This **Hausman statistic** is large when the estimators disagree. A large H (small p-value) rejects RE → use **fixed effects**. A small H means RE and FE agree, so you may keep the more efficient **random effects**.

::: callout Decision rule.
Estimators disagree (large Hausman) → trust FE. Estimators agree (small Hausman) → RE is safe and more efficient. When in doubt, or when α plausibly correlates with x (the usual case in economics), default to FE.
:::

## Practical checklist

- Need a coefficient on a time-invariant variable? RE (or pooled) is your only option — FE cannot give it.
- Worried about unobserved confounders correlated with x? FE is the safe, robust choice.
- Either way, cluster standard errors by entity to handle within-entity correlation.

=== interactive | panel-random-effects-05 | Slider: watch FE and RE diverge
skills: panel.dynamic-panel
minutes: 8
level: advanced
param: corr | loading of α onto x | 0 to 1.5 by 0.1 | 0

As the α–x loading grows, RE (and pooled) drift from the true 2, while FE stays put. The growing FE–RE gap is the engine of the Hausman test.

```python
import numpy as np, pandas as pd, statsmodels.api as sm, statsmodels.formula.api as smf, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
N, T = 40, 6
entity = np.repeat(np.arange(N), T)
alpha  = rng.normal(0, 2, N)
x = {{corr}}*alpha[entity] + rng.normal(0, 1, N*T)
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)
df = pd.DataFrame({'entity': entity, 'x': x, 'y': y})
pooled = smf.ols('y ~ x', df).fit().params['x']
yd = df['y'] - df.groupby('entity')['y'].transform('mean')
xd = df['x'] - df.groupby('entity')['x'].transform('mean')
fe = sm.OLS(yd, xd).fit().params.iloc[0]
re = smf.mixedlm('y ~ x', df, groups=df['entity']).fit().params['x']
plt.figure(figsize=(6,3.7))
plt.axhline(2.0, color='#6f6b57', ls='--', lw=2, label='true = 2')
plt.bar(['pooled','RE','FE'], [pooled, re, fe], color=['#c9c6ac','#da9100','#af983f'])
plt.ylabel('estimated beta1'); plt.ylim(0, max(3.4, pooled+0.5)); plt.legend()
plt.title('FE=%.2f  RE=%.2f  gap=%.2f' % (fe, re, abs(fe-re)))
```

=== quiz | panel-random-effects-06 | Check: reading the Hausman result
skills: panel.dynamic-panel
minutes: 5
level: advanced

A Hausman test returns a large statistic (p-value ≈ 0.001), meaning FE and RE estimates differ sharply. What should you conclude?

- [ ] RE is fine and more efficient — keep RE
- [x] Reject RE; αᵢ is correlated with x, so use fixed effects
- [ ] Both estimators are biased; use pooled OLS
- [ ] Increase T and re-run RE

hint: A big gap means RE's zero-correlation assumption is failing.
explain: A large Hausman statistic signals the estimators disagree, which happens when Cov(x, α) ≠ 0 and RE is inconsistent. You reject RE and rely on the always-consistent fixed-effects estimator.

=== quiz | panel-random-effects-07 | Check: when RE wins
skills: panel.dynamic-panel
minutes: 5
level: advanced

You need the effect of a time-invariant regressor (e.g. a person's birth region) AND a Hausman test does not reject RE. Which estimator do you use?

- [ ] Fixed effects: it is always safest :: Demeaning wipes out every regressor that does not change over time, so FE has no estimate of this effect.
- [x] Random effects: nothing here speaks against it, and it can estimate time-invariant regressors :: RE keeps the differences between entities, and this effect lives there.
- [ ] Pooled OLS: it ignores αᵢ :: It needs the same assumption as RE and gains nothing from it.
- [ ] Neither is identified :: RE identifies it, as long as αᵢ has nothing to do with x.

hint: FE demeans away time-invariant variables; RE does not.
explain: FE wipes out every time-invariant regressor, so of the two only RE can estimate this effect. A Hausman test that does not reject has not proved αᵢ ⟂ x. RE rests on that assumption, and you still have to defend it.

=== quiz | panel-random-effects-08 | Hausman rejects RE: now what?
skills: panel.dynamic-panel
minutes: 5
level: advanced

Your panel has plausibly Cov(x, αᵢ) ≠ 0. The Hausman test returns a **large** statistic (p = 0.002), so β̂_FE and β̂_RE disagree sharply. Which estimator should you report for β₁?

- [ ] Random effects, because it is more efficient (smaller standard errors) :: The efficiency-over-consistency trap: smaller standard errors around a biased centre are worthless.
- [ ] Random effects, because the Hausman test confirms its assumption holds :: Backwards. A large Hausman statistic rejects RE's assumption, it does not confirm it.
- [x] Fixed effects, because it stays consistent whether or not αᵢ correlates with x :: Demeaning removes αᵢ, so its correlation with x no longer matters.
- [ ] Pooled OLS, because it uses all the variation in the data :: Pooled OLS is the most biased here. More variation brings in the contaminated differences between entities.

hint: A large Hausman statistic means the two estimators disagree. Which one survives a correlated αᵢ?
explain: This is the central FE-versus-RE error. A large Hausman statistic rejects RE's assumption Cov(x, αᵢ) = 0. RE is then inconsistent, and you report **fixed effects**, which demeans αᵢ away whatever it correlates with. Smaller standard errors do not help: they make a tight interval around the wrong number. Boundary: RE's efficiency counts only when αᵢ is uncorrelated with x. A small Hausman statistic fits that, but it has not proved it.

=== truefalse | panel-random-effects-09 | RE by default?
skills: panel.dynamic-panel
minutes: 3
level: advanced

Random effects is more efficient than fixed effects, so you should prefer random effects by default.

answer: false
hint: Efficiency is a property RE only has WHEN one assumption holds — what is that assumption, and is it usually safe in economics?
explain: The efficiency-over-consistency trap. RE is more efficient, but only IF Cov(x, αᵢ)=0; when αᵢ correlates with x — the usual reason you reached for panel data — RE is **inconsistent**, and consistency must come before efficiency. The tempting 'smaller SEs win' rule fails because a precise estimate centered on the wrong value is worse than an imprecise unbiased one; the Hausman test adjudicates exactly this. Boundary: 'default to RE' is sound only after Hausman fails to reject, or when you specifically need a time-invariant coefficient FE cannot deliver.
