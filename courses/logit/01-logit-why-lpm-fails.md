---
course: logit
module: logit-why-lpm-fails
title: 1 · Why a linear model fails for 0/1 outcomes
summary: When y is 0 or 1, fitting a straight line (the Linear Probability Model) breaks down: it predicts probabilities outside [0,1], has built-in heteroskedasticity, and imposes a constant effect that cannot be globally true.
---

=== read | logit-why-lpm-fails-01 | Binary outcomes and the urge to run OLS
skills: logit.lpm-limits
minutes: 6
level: applied
heading: Modelling a yes/no outcome

Many outcomes are binary: a loan *defaults* or not, a patient *recovers* or not, a customer *buys* or not. We code these as `y ∈ {0,1}`. The natural quantity of interest is the **probability** that `y = 1` given some features x:

$$
p(x) = \P(y = 1 \mid x)
$$

A tempting first move is to just run OLS of y on x. That is called the **Linear Probability Model (LPM)**:

$$
\P(y = 1 \mid x) = \beta_0 + \beta_1\cdot x_1 + \beta_2\cdot x_2 + \ldots
$$

It is fast, the coefficients read directly as "a one-unit rise in x changes the probability by β", and for x near the data centre it is often a decent approximation. But it has three structural problems that get worse near the edges.

::: callout Key idea.
A probability must live in [0,1] and the way x moves it cannot be a straight line forever — eventually the line must bend, or it will predict nonsense.
:::

=== read | logit-why-lpm-fails-02 | Three things that go wrong
skills: logit.binary-links
minutes: 6
level: applied

## 1. Predictions escape [0,1]

A line has no ceiling or floor. Push x far enough and ŷ goes below 0 or above 1 — an *impossible* probability. You cannot interpret "there is a 130% chance of default."

## 2. The errors are heteroskedastic by construction

If y is Bernoulli with success probability p, its variance is `p·(1−p)`. That depends on x, so the OLS homoskedasticity assumption is automatically violated and the default standard errors are wrong.

## 3. A constant marginal effect is implausible

LPM says one extra unit of x always changes the probability by the same β. But moving someone from a 50% chance to 60% is easy, while moving them from 98% to 100% should be nearly impossible. The real effect of x must *shrink near 0 and 1*.

::: callout Key idea.
We want an S-shaped curve that is squeezed into (0,1): steep in the middle, flat at the extremes. That is exactly what logit and probit deliver.
:::

=== code | logit-why-lpm-fails-03 | Watch the LPM predict impossible probabilities
skills: logit.lpm-limits
minutes: 10
level: applied

We simulate a true logistic process, fit OLS (the LPM), and print how many fitted 'probabilities' fall outside [0,1]. The scatter shows the flat line cutting through 0 and 1.

```python
import numpy as np, pandas as pd, statsmodels.formula.api as smf
import matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 600
x = rng.normal(0, 1.6, n)
eta = -0.4 + 2.2*x            # true log-odds
p = 1/(1+np.exp(-eta))        # true probability
y = rng.binomial(1, p)
df = pd.DataFrame({'y': y, 'x': x})

lpm = smf.ols('y ~ x', df).fit()
phat = lpm.predict(df)
out = ((phat < 0) | (phat > 1)).sum()
print('LPM fitted prob range: [%.3f, %.3f]' % (phat.min(), phat.max()))
print('Fitted values outside [0,1]: %d of %d (%.1f%%)' % (out, n, 100*out/n))

xs = np.linspace(x.min(), x.max(), 100)
plt.figure(figsize=(6,3.7))
plt.scatter(x, y, s=10, color='#da9100', alpha=.35, label='data (0/1)')
plt.plot(xs, lpm.params['Intercept']+lpm.params['x']*xs, color='#6f6b57', lw=2, label='LPM line')
plt.axhline(0, color='#c9c6ac', lw=1); plt.axhline(1, color='#c9c6ac', lw=1)
plt.ylim(-0.4, 1.4); plt.xlabel('x'); plt.ylabel('y / predicted prob')
plt.title('LPM: %d impossible predictions outside [0,1]' % out)
plt.legend(loc='best', fontsize=8)
```

=== interactive | logit-why-lpm-fails-04 | How far out of bounds does the line go?
skills: logit.binary-links
minutes: 8
level: applied
param: slope | True log-odds slope | 0.2 to 5 by 0.1 | 2.2
param: intercept | True log-odds intercept | −3 to 3 by 0.1 | −0.4

Increase the true slope or shift the intercept. The steeper and more off-centre the relationship, the further the straight LPM line pokes past 0 and 1. The title reports how many fitted probabilities are impossible.

```python
import numpy as np, pandas as pd, statsmodels.formula.api as smf
import matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 500
x = rng.normal(0, 1.6, n)
eta = {{intercept}} + {{slope}}*x
p = 1/(1+np.exp(-eta))
y = rng.binomial(1, p)
df = pd.DataFrame({'y': y, 'x': x})
lpm = smf.ols('y ~ x', df).fit()
phat = lpm.predict(df)
out = int(((phat < 0) | (phat > 1)).sum())
xs = np.linspace(x.min(), x.max(), 100)
plt.figure(figsize=(6,3.7))
plt.scatter(x, y, s=10, color='#da9100', alpha=.3)
plt.plot(xs, lpm.params['Intercept']+lpm.params['x']*xs, color='#6f6b57', lw=2)
plt.axhline(0, color='#c9c6ac', lw=1); plt.axhline(1, color='#c9c6ac', lw=1)
plt.ylim(-0.5, 1.5); plt.xlabel('x'); plt.ylabel('predicted prob')
plt.title('LPM impossible predictions: %d of %d' % (out, n))
```

=== quiz | logit-why-lpm-fails-05 | Check
skills: logit.lpm-limits
minutes: 5
level: applied

Which problem is NOT a structural flaw of the Linear Probability Model for a 0/1 outcome?

- [ ] Fitted probabilities can fall below 0 or above 1
- [ ] The error variance p(1−p) depends on x, so errors are heteroskedastic
- [ ] It forces a constant marginal effect of x at every probability level
- [x] It can only be estimated by maximum likelihood, never by OLS

hint: Think about how the LPM is actually fit versus what logit/probit require.
explain: The LPM is fit by ordinary least squares — that is its whole appeal. The genuine flaws are out-of-range predictions, built-in heteroskedasticity, and a constant (rather than diminishing) marginal effect.

=== quiz | logit-why-lpm-fails-06 | Check
skills: logit.binary-links
minutes: 5
level: applied

Why should the effect of x on P(y=1) shrink as the probability approaches 0 or 1?

- [ ] Because the sample size falls at the extremes
- [x] Because a probability is bounded in [0,1], so there is little room left to move
- [ ] Because OLS standard errors grow at the extremes
- [ ] Because x stops varying at the extremes

hint: You cannot push a probability above 1.
explain: Near the floor or ceiling there is almost no room left, so the same change in x can only nudge the probability a tiny amount — implying an S-shaped curve, not a straight line.

=== truefalse | logit-why-lpm-fails-07 | Does a straight line have a constant effect?
skills: logit.lpm-limits
minutes: 3
level: applied

You just saw the Linear Probability Model fit a straight line to a 0/1 outcome. Claim: **because the line is straight, a one-unit rise in x changes P(y=1) by the same amount whether you start at p=0.05 or at p=0.95.**

answer: true
hint: A straight line has one slope everywhere — that is the whole point of the module. Is that constant effect realistic near the 0 and 1 boundaries?
explain: This is the constant-marginal-effect flaw of the LPM. The claim is literally TRUE of the straight line — its slope is the same everywhere — and that is exactly why the LPM is wrong for probabilities: near p=0.95 there is almost no room left to move, so a real effect must shrink at the extremes. The fix is an S-curve (logit/probit) whose slope flattens in the tails. Boundary: a constant effect is only defensible over a narrow middle range where the fitted probabilities stay far from 0 and 1.
