---
course: did
module: did-parallel-trends
title: 3 · Parallel trends
summary: DiD is valid only if the groups would have moved in parallel absent treatment; a pre-trend difference biases the ATT.
---

=== read | did-parallel-trends-01 | The one assumption that matters
skills: did.event-study
minutes: 6
level: applied
heading: Parallel trends

DiD does not require the two groups to be identical — they can sit at different levels (that is β₁). What it *does* require is that, **in the absence of treatment, the treated and control groups would have followed parallel paths over time.**

$$
\begin{aligned} & \E[y(\text{after}) - y(\text{before}) \mid \text{treated, no treatment}] \\ & \quad = \E[y(\text{after}) - y(\text{before}) \mid \text{control}] \end{aligned}
$$

If this holds, the control group's change is exactly the counterfactual change for the treated group, and β₃ recovers the true ATT. If it fails, the control group's trend is the *wrong* counterfactual and the estimate is biased.

::: callout Key idea.
Parallel trends is about the *slopes* (changes), not the *levels*. Different starting points are fine; differently-shaped trajectories are fatal.
:::

=== read | did-parallel-trends-02 | What a violation does to the estimate
skills: did.staggered-adoption
minutes: 6
level: applied

## Trend contamination

Suppose the treated group was *already* growing faster than the control group before any treatment — say by δ per period (a **differential pre-trend**). Then even with zero true effect, the treated group's change exceeds the control's change purely from the divergent trend.

The DiD estimator cannot tell that divergence apart from a treatment effect, so it reports:

$$
\widehat{\text{ATT}} \approx \text{true ATT} + (\text{differential trend over the window})
$$

A positive pre-trend inflates the estimate; a negative one deflates it. This is why a credible DiD study spends most of its effort *defending* parallel trends, typically by showing the groups moved together in the periods *before* treatment.

::: callout Key idea.
Parallel trends is untestable for the post period (we never observe the treated counterfactual). The standard evidence is indirect: equal trends in the *pre*-period make a parallel post-period plausible.
:::

=== code | did-parallel-trends-03 | Inject a pre-trend and watch the bias
skills: did.event-study
minutes: 10
level: applied

True ATT is 4, but the treated group also drifts upward 1.5 per period faster than control. The naive 2×2 DiD over-states the effect.

```python
import numpy as np, pandas as pd
import statsmodels.formula.api as smf
rng = np.random.default_rng(0)
n = 800
treated = rng.integers(0,2,n); post = rng.integers(0,2,n)
ATT = 4.0
bias_per_period = 1.5   # treated grows faster regardless of treatment -> violates parallel trends
# 'post' adds one period of the differential trend on top of the true effect
y = (10 + 3*treated + 2*post
     + bias_per_period*treated*post   # the offending differential trend
     + ATT*treated*post               # the real effect
     + rng.normal(0,2,n))
df = pd.DataFrame(dict(y=y, treated=treated, post=post))
res = smf.ols('y ~ treated*post', df).fit()
est = res.params['treated:post']
print(f'true ATT                 : {ATT}')
print(f'differential trend (bias): {bias_per_period}')
print(f'DiD estimate             : {est:.3f}')
print(f'bias                     : {est - ATT:+.3f}  (should be ~ +{bias_per_period})')
```

=== interactive | did-parallel-trends-04 | Dial the pre-trend violation
skills: did.staggered-adoption
minutes: 8
level: applied
param: att | True ATT | −4 to 8 by 0.5 | 4
param: violate | Differential trend (violation) | −3 to 5 by 0.5 | 0

Set the true ATT and a differential trend that breaks parallelism. The dashed line is what the treated group WOULD do under parallel trends; the gap to the orange observed line is the bias the estimator absorbs.

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
import statsmodels.formula.api as smf
rng = np.random.default_rng(0)
n = 800
treated = rng.integers(0,2,n); post = rng.integers(0,2,n)
y = (10 + 3*treated + 2*post + {{violate}}*treated*post + {{att}}*treated*post + rng.normal(0,2,n))
df = pd.DataFrame(dict(y=y, treated=treated, post=post))
res = smf.ols('y ~ treated*post', df).fit()
est = res.params['treated:post']
c = df.groupby(['treated','post'])['y'].mean().unstack()
plt.figure(figsize=(6,3.7))
plt.plot([0,1],[c.loc[1,0],c.loc[1,1]],'o-',color='#da9100',lw=2,label='treated (observed)')
plt.plot([0,1],[c.loc[0,0],c.loc[0,1]],'o-',color='#c9c6ac',lw=2,label='control')
cf = c.loc[1,0] + (c.loc[0,1]-c.loc[0,0])
plt.plot([0,1],[c.loc[1,0],cf],'--',color='#af983f',lw=2,label='parallel-trends counterfactual')
plt.xticks([0,1],['before','after']); plt.legend(fontsize=7)
plt.title(f'ATT_hat = {est:.2f}  (true {{att}}, bias {est-{{att}}:+.2f})')
```

=== quiz | did-parallel-trends-05 | Check
skills: did.event-study
minutes: 5
level: applied

The treated group sits 8 points above the control group in BOTH the before and after periods, and both rise by 3 over time. Is parallel trends satisfied?

- [ ] No, the 8-point gap violates it
- [x] Yes, the gap is constant so the trends are parallel
- [ ] Cannot tell without the true ATT
- [ ] No, because they are not at the same level

hint: Parallel trends concerns changes over time, not the level gap.
explain: A constant level gap with equal changes (both +3) means the trends are parallel. DiD allows different levels; it only needs equal trends.

=== quiz | did-parallel-trends-06 | Check
skills: did.staggered-adoption
minutes: 5
level: applied

If the treated group was already trending up faster than control before treatment, the standard 2×2 DiD estimate of a positive ATT will tend to be:

- [ ] Unbiased
- [x] Biased upward (too large)
- [ ] Biased downward (too small)
- [ ] Exactly zero

hint: The estimator mistakes the extra pre-existing growth for treatment effect.
explain: A positive differential pre-trend adds to the treated group's change, and DiD attributes that extra change to treatment, overstating the ATT.

=== truefalse | did-parallel-trends-07 | Big post gap, diverging pre-trends
skills: did.event-study
minutes: 3
level: applied

If the treated and control groups had **different pre-treatment trends**, the DiD estimate is still unbiased as long as the post-period gap is large.

answer: false
hint: What does the module say the estimate equals when there is a differential trend δ per period?
explain: The parallel-trends-is-everything trap. Identification rests entirely on parallel counterfactual trends; diverging pre-trends are direct evidence that assumption fails, and the module showed the estimate becomes ATT̂ ≈ true ATT + (differential trend over the window). A large post gap is no defense — the seductive belief that a big effect 'swamps' the bias fails because the trend difference is baked *into* that gap and DiD cannot separate the two. Boundary: only when pre-trends are parallel does the control's change equal the treated counterfactual and β₃ recover the true ATT.

=== numeric | did-parallel-trends-08 | DiD from a 2×2 table
skills: did.staggered-adoption
minutes: 5
level: applied

A 2×2 DiD: the treated group's mean goes 40 → 62, the control group's mean goes 38 → 45. Enter the DiD estimate (treated change minus control change), in points.

answer: 15
tol: 0.5
unit:  pts
hint: First find each group's change, then subtract: (62−40) − (45−38).
explain: The 'forget the counterfactual trend' trap. (62−40) − (45−38) = 22 − 7 = **15**. The control's change of 7 is the common shock the treated group would also have felt, so subtracting it nets out the trend. The seductive wrong answer is 22 — the raw treated change — which credits the policy with the entire before/after move and ignores that part of it was just the shared trend. Boundary: 22 would be the right answer only if the control's change were 0, i.e. nothing happened to anyone absent treatment.
