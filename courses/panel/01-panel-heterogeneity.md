---
course: panel
module: panel-heterogeneity
title: 1 · Panel data & unobserved heterogeneity
summary: What panel data is, why repeated observations on the same entities help, and how an unobserved entity effect αᵢ creates correlation that biases naive regression.
---

=== read | panel-heterogeneity-01 | What makes data 'panel' data
skills: panel.panel-structure
minutes: 6
level: advanced
heading: Panel data: many entities, observed over time

A **panel** (or longitudinal) dataset follows the *same* units — people, firms, countries, schools — across *multiple* time periods. We index every observation by an **entity** i and a **time** t:

$$
y_{it} = \beta_0 + \beta_1\cdot x_{it} + \alpha_i + \varepsilon_{it}
$$

Here `yᵢₜ` is the outcome for entity i at time t, and `xᵢₜ` is a regressor that can vary across both i and t. A *balanced* panel has every entity observed in every period: N entities × T periods = N·T rows.

## The new ingredient: αᵢ

The term **αᵢ** is an *entity effect* — a quantity that is constant within an entity but differs across entities. Think of a firm's management quality, a person's innate ability, or a country's institutions. It is **unobserved**: we don't have a column for it, yet it shapes y.

- `εᵢₜ` is ordinary idiosyncratic noise (varies over i and t).
- `αᵢ` is fixed for the entity — it is the same in every period t for that i.

::: callout Key idea.
Panel data's superpower: because we see each entity repeatedly, we can isolate and remove the time-invariant αᵢ even though we never measure it directly. Cross-sectional (one-shot) data cannot do this.
:::

=== read | panel-heterogeneity-02 | Why αᵢ is dangerous: unobserved heterogeneity
skills: panel.pooled-bias
minutes: 6
level: advanced
heading: Unobserved heterogeneity and omitted-variable bias

Regression gives unbiased slopes only when the regressor is uncorrelated with everything left in the error term. In the panel model, the *composite error* is `αᵢ + εᵢₜ`. The problem appears when the unobserved αᵢ is **correlated with xᵢₜ**:

$$
\Cov(x_{it}, \alpha_i) \ne 0
$$

Then αᵢ is just an *omitted variable* that happens to be bundled with x. A regression of y on x alone will mistakenly credit x with variation that is really due to αᵢ.

## A concrete story

Suppose y = wages, x = years of schooling, and αᵢ = unobserved ability. High-ability people both earn more (αᵢ pushes y up) *and* stay in school longer (αᵢ correlates with x). A naive wage-on-schooling regression blends the true return to schooling with the ability premium, **overstating** β₁.

- If `Cov(x, α) > 0`, the naive slope is biased **upward**.
- If `Cov(x, α) < 0`, it is biased **downward**.
- If `Cov(x, α) = 0`, there is no bias from α (though it still inflates the variance of the error).

::: callout Key idea.
The whole fixed-vs-random-effects debate is a debate about one quantity: is αᵢ correlated with xᵢₜ? If yes, you need fixed effects.
:::

=== code | panel-heterogeneity-03 | Build a balanced panel and look at it
skills: panel.panel-structure
minutes: 10
level: advanced

We simulate N=40 entities over T=6 periods. The entity effect alpha is correlated with x (corr≈0.8), so x carries some of alpha's fingerprint. True slope = 2.

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
N, T = 40, 6
entity = np.repeat(np.arange(N), T)
time   = np.tile(np.arange(T), N)
alpha  = rng.normal(0, 2, N)            # one entity effect per entity
# x is correlated with the entity's alpha:
x = 0.8*alpha[entity] + rng.normal(0, 1, N*T)
y = 1 + 2.0*x + alpha[entity] + rng.normal(0, 1, N*T)   # true beta1 = 2
df = pd.DataFrame({'entity': entity, 'time': time, 'x': x, 'y': y})
print('panel shape (rows, cols):', df.shape, ' = N*T =', N*T)
print(df.head(8).to_string(index=False))
print('\nCorr(x, alpha_i) =', round(np.corrcoef(x, alpha[entity])[0,1], 3))
# colour each entity's cloud so the vertical shifts (the alpha_i) are visible
plt.figure(figsize=(6,3.7))
for i in range(0, N, 8):
    m = df['entity']==i
    plt.scatter(df.x[m], df.y[m], s=18, label=f'entity {i}')
plt.xlabel('x'); plt.ylabel('y'); plt.title('each entity = a shifted cloud (its own alpha_i)')
plt.legend(fontsize=7)
```

=== quiz | panel-heterogeneity-04 | Check: what is αᵢ?
skills: panel.pooled-bias
minutes: 5
level: advanced

In yᵢₜ = β₀ + β₁·xᵢₜ + αᵢ + εᵢₜ, what distinguishes αᵢ from εᵢₜ?

- [ ] αᵢ varies over time within an entity; εᵢₜ is constant
- [x] αᵢ is constant within an entity but differs across entities; εᵢₜ varies over both i and t
- [ ] αᵢ is observed in the data; εᵢₜ is unobserved
- [ ] They are identical; the notation is redundant

hint: The 'i' subscript with no 't' is the giveaway.
explain: αᵢ carries only an i subscript, so it is fixed across all periods of entity i but differs from entity to entity. εᵢₜ carries both subscripts and is the usual time-varying noise. Both are unobserved.

=== quiz | panel-heterogeneity-05 | Check: when does αᵢ cause bias?
skills: panel.panel-structure
minutes: 5
level: advanced

A naive regression of y on x (ignoring αᵢ) gives a biased β₁ precisely when:

- [ ] αᵢ has large variance
- [ ] T is small
- [x] Cov(xᵢₜ, αᵢ) ≠ 0
- [ ] εᵢₜ is heteroskedastic

hint: Bias comes from correlation between the regressor and the omitted term.
explain: Bias arises from omitted-variable correlation: if x is correlated with the omitted αᵢ, the slope absorbs αᵢ's effect. A large but uncorrelated αᵢ only inflates variance, it does not bias the slope.

=== fillblank | panel-heterogeneity-06 | Name the hidden entity effect
skills: panel.pooled-bias
minutes: 4
level: advanced

Every entity has a fixed trait αᵢ that you cannot observe: a firm's culture, a person's innate ability. It is called the unobserved ___ effect, and it biases naive regression when it moves with x.

lead: You just saw each entity sit at its own height αᵢ, a fixed trait carried in every one of its observations.
accept: heterogeneity | unobserved heterogeneity | individual heterogeneity | entity heterogeneity | individual | individual-specific | entity | entity-specific | unit | unit-specific | fixed
hint: It is the word for entities differing in fixed, unmeasured ways. It is not 'error' and not 'noise'.
explain: αᵢ is unobserved **heterogeneity**, also called the individual or entity effect. It is a fixed trait and not random scatter. Ordinary error averages to zero and has nothing to do with x. αᵢ is a persistent level, and it can move with x. That correlation, not its mere presence, is what biases a naive regression. Boundary: if Cov(x, αᵢ) = 0 the heterogeneity does not bias the slope, and random effects will do. Only correlated heterogeneity needs the within transform.
