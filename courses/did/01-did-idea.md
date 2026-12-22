---
course: did
module: did-idea
title: 1 · The DiD idea
summary: Why comparing one group's before/after change against a control group's change isolates a causal effect.
---

=== read | did-idea-01 | Two comparisons are better than one
skills: did.counterfactual-trend
minutes: 6
level: applied
heading: The problem DiD solves

Suppose a state raises its minimum wage and we want the effect on employment. Two naive strategies both fail:

- **Before vs. after** in the treated state alone: employment also moves because of the economy, seasons, trends — not just the policy.
- **Treated vs. control** at one point in time: the two states differ for many baseline reasons (industry mix, demographics) that have nothing to do with the policy.

Each single comparison is contaminated. **Difference-in-Differences (DiD)** combines them: take the *change* in the treated group and subtract the *change* in a control group over the same window.

::: callout Key idea.
The control group's change estimates what *would have happened* to the treated group anyway. Subtracting it strips out common trends and common shocks, leaving the causal effect.
:::

## Four cells

DiD lives on a 2×2 grid: {treated, control} × {before, after}. We need the average outcome in each of the four cells.

=== read | did-idea-02 | The estimator in words and symbols
skills: did.two-by-two-did
minutes: 6
level: applied

## Differencing twice

Let ȳ denote a group-period average outcome. The treated group's raw change over time is:

$$
\Delta\text{treated} = \bar y(\text{treated, after}) - \bar y(\text{treated, before})
$$

But part of that is just the trend everyone experienced. The control group reveals that trend:

$$
\Delta\text{control} = \bar y(\text{control, after}) - \bar y(\text{control, before})
$$

The DiD estimate is the *difference of these differences*:

$$
\widehat{\text{ATT}} = \Delta\text{treated} - \Delta\text{control}
$$

This number estimates the **Average Treatment effect on the Treated (ATT)** — how much the policy changed outcomes for the units that actually got it.

::: callout Key idea.
The control group is a *counterfactual machine*: it tells us the change the treated group would have had with no treatment. The leftover is the effect.
:::

=== code | did-idea-03 | Compute DiD from four cell means
skills: did.counterfactual-trend
minutes: 10
level: applied

Simulate a treated and a control group, before and after. True effect (ATT) is 4. We recover it by hand from the four averages.

```python
import numpy as np, pandas as pd
rng = np.random.default_rng(0)
n = 500
treated = rng.integers(0, 2, n)        # 1 = treated group, 0 = control
post    = rng.integers(0, 2, n)        # 1 = after, 0 = before
ATT = 4.0
# baseline gap 3 (treated higher), common time trend 2, true effect 4 only when treated & post
y = 10 + 3*treated + 2*post + ATT*treated*post + rng.normal(0, 2, n)
df = pd.DataFrame(dict(y=y, treated=treated, post=post))

cell = df.groupby(['treated','post'])['y'].mean().unstack()
print('Cell means (rows=treated, cols=post):')
print(cell.round(3))

d_treated = cell.loc[1,1] - cell.loc[1,0]
d_control = cell.loc[0,1] - cell.loc[0,0]
did = d_treated - d_control
print(f'\nchange in treated group : {d_treated:.3f}')
print(f'change in control group: {d_control:.3f}')
print(f'DiD estimate (ATT)     : {did:.3f}   (true = {ATT})')
```

=== interactive | did-idea-04 | See the four cells move
skills: did.two-by-two-did
minutes: 8
level: applied
param: att | True ATT | −6 to 8 by 0.5 | 4
param: trend | Common time trend | −4 to 6 by 0.5 | 2

Slide the true ATT and the common time trend. The DiD estimate should track the ATT and ignore the trend.

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 600
treated = rng.integers(0,2,n); post = rng.integers(0,2,n)
y = 10 + 3*treated + {{trend}}*post + {{att}}*treated*post + rng.normal(0,2,n)
df = pd.DataFrame(dict(y=y, treated=treated, post=post))
c = df.groupby(['treated','post'])['y'].mean().unstack()
did = (c.loc[1,1]-c.loc[1,0]) - (c.loc[0,1]-c.loc[0,0])
plt.figure(figsize=(6,3.7))
plt.plot([0,1],[c.loc[1,0],c.loc[1,1]],'o-',color='#da9100',lw=2,label='treated')
plt.plot([0,1],[c.loc[0,0],c.loc[0,1]],'o-',color='#c9c6ac',lw=2,label='control')
# counterfactual: treated baseline + control's change
cf = c.loc[1,0] + (c.loc[0,1]-c.loc[0,0])
plt.plot([0,1],[c.loc[1,0],cf],'--',color='#af983f',lw=2,label='treated counterfactual')
plt.xticks([0,1],['before','after']); plt.legend(fontsize=7)
plt.title(f'DiD (ATT) estimate = {did:.2f}')
```

=== quiz | did-idea-05 | Check
skills: did.counterfactual-trend
minutes: 5
level: applied

A common economy-wide shock makes BOTH groups' outcomes rise by 5 between before and after. What happens to the DiD estimate?

- [ ] It rises by 5
- [ ] It rises by 10
- [x] It is unchanged
- [ ] It falls by 5

hint: DiD subtracts the control group's change, which now contains that +5.
explain: A shock common to both groups enters both Δtreated and Δcontrol, so it cancels in the difference of differences. DiD is designed to be immune to such common shocks.

=== fillblank | did-idea-06 | The control group is a what?
skills: did.two-by-two-did
minutes: 4
level: applied

In DiD, the control group's before-to-after change is used as an estimate of the treated group's ___ change — what would have happened to the treated units absent treatment.

lead: You just saw that subtracting the control group's change strips out common trends and shocks, leaving the causal effect.
accept: counterfactual | counter-factual | counter factual
hint: It is the change the treated group \*would\* have had with no policy — a word starting with 'counter'.
explain: The 'control is just another treated group' slip. The control group is a *counterfactual* machine: its change estimates the trend/shocks the treated group would also have felt, so subtracting it nets those out and leaves the treatment effect. The tempting reading — that the control is simply a second observation of the effect — fails because the control is never treated; its only job is to reveal the common trend. This holds **only if** that common trend really is shared (parallel trends); if the groups' trends diverge, the control is the wrong counterfactual.
