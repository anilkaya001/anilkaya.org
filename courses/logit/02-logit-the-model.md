---
course: logit
module: logit-the-model
title: 2 · The logit (and probit) model
summary: Logit and probit pass a linear index β₀+β₁x through an S-shaped link (the logistic CDF or the standard-normal CDF) to keep probabilities in (0,1). Both are fit by maximum likelihood; their coefficients differ only by a roughly constant scale factor.
---

=== read | logit-the-model-01 | Squash the line through an S-curve
skills: logit.binary-mle
minutes: 6
level: applied
heading: From a line to a probability

Keep the familiar linear part — call it the **linear index** or *log-odds*:

$$
\eta = \beta_0 + \beta_1\cdot x_1 + \beta_2\cdot x_2 + \ldots
$$

η ranges over the whole real line, from −∞ to +∞. To turn it into a probability we feed it through a smooth, increasing function that maps (−∞, +∞) into (0,1). For **logit** that function is the *logistic* (a.k.a. sigmoid):

$$
p = \Lambda(\eta) = \frac{1}{1 + e^{-\eta}}
$$

For **probit** it is the standard-normal CDF Φ:

$$
p = \Phi(\eta)
$$

Both are S-shaped: near η = 0 they pass through p = 0.5 and rise steeply; as η → ±∞ they flatten against 1 and 0. The probability can never escape the unit interval — problem #1 from Module 1 is solved automatically.

::: callout Key idea.
Same linear index, different S-shaped link. Logit uses the logistic CDF; probit uses the normal CDF.
:::

=== read | logit-the-model-02 | The logit's special trick: log-odds are linear
skills: logit.odds-ratios
minutes: 6
level: applied

## Odds and log-odds

The *odds* of success are `p / (1 − p)` — e.g. p = 0.8 means odds of 4-to-1. Invert the logistic and something elegant pops out:

$$
\log\left(\frac{p}{1 - p}\right) = \beta_0 + \beta_1\cdot x_1 + \ldots
$$

So in the logit model the **log-odds are exactly linear** in x. That is why β₁ has a clean meaning: a one-unit rise in x₁ adds β₁ to the log-odds, i.e. multiplies the odds by `e^(β₁)`. (We exploit this in Module 3.)

## How are they fit?

There is no closed-form least-squares solution. Instead we choose the β's that make the observed 0/1 pattern most probable — **maximum likelihood (MLE)**. statsmodels does this for you: `smf.logit(...).fit()` and `smf.probit(...).fit()`. The output reports z-statistics (not t), a Log-Likelihood, and a *Pseudo R²* instead of the usual R².

::: callout Key idea.
Logit makes the *log-odds* linear in x; probit makes a *normal z-score* linear in x. Both are estimated by maximum likelihood.
:::

=== code | logit-the-model-03 | Fit logit, recover the truth, and compare to probit
skills: logit.binary-mle
minutes: 10
level: applied

We simulate from a known logistic process (intercept −0.3, slopes +1.5 and −0.8), fit logit by MLE, and confirm the estimates land near the truth. Then we fit probit on the same data and show the coefficients differ by a near-constant scale (~1.6–1.8), even though the fitted probabilities almost coincide.

```python
import numpy as np, pandas as pd
import statsmodels.formula.api as smf
rng = np.random.default_rng(0)
n = 800
x1 = rng.normal(0, 1, n); x2 = rng.normal(0, 1, n)
eta = -0.3 + 1.5*x1 - 0.8*x2          # true log-odds
p = 1/(1+np.exp(-eta))
y = rng.binomial(1, p)
df = pd.DataFrame({'y': y, 'x1': x1, 'x2': x2})

logit = smf.logit('y ~ x1 + x2', df).fit(disp=0)
probit = smf.probit('y ~ x1 + x2', df).fit(disp=0)
print(logit.summary())
print('\nTrue coefs:      const=-0.30  x1= 1.50  x2=-0.80')
print('Logit  estimates:', np.round(logit.params.values, 3))
print('Probit estimates:', np.round(probit.params.values, 3))
print('Logit/Probit ratio (x1, x2):',
      np.round((logit.params[['x1','x2']]/probit.params[['x1','x2']]).values, 3))
ph_l = logit.predict(df); ph_p = probit.predict(df)
print('Max abs gap between logit & probit fitted probs: %.4f' % (np.abs(ph_l-ph_p).max()))
```

=== interactive | logit-the-model-04 | Shape the S-curve by hand
skills: logit.odds-ratios
minutes: 8
level: applied
param: b0 | β₀ (index intercept) | −4 to 4 by 0.1 | −0.5
param: b1 | β₁ (index slope) | −4 to 4 by 0.1 | 1.5

Move the index intercept β₀ and slope β₁ and watch the logistic curve P(y=1)=1/(1+e^-(β₀+β₁x)). The curve crosses 0.5 where the index is zero (x = −β₀/β₁), and its steepest slope equals β₁/4. Bigger |β₁| = sharper S.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm
xs = np.linspace(-6, 6, 300)
log_p = 1/(1+np.exp(-({{b0}}+{{b1}}*xs)))
prob_p = norm.cdf({{b0}}+{{b1}}*xs)
b1 = {{b1}}
x50 = (-{{b0}}/b1) if abs(b1) > 1e-9 else float('nan')
plt.figure(figsize=(6,3.7))
plt.plot(xs, log_p, color='#da9100', lw=2.4, label='logit (logistic)')
plt.plot(xs, prob_p, color='#af983f', lw=1.6, ls='--', label='probit (normal)')
plt.axhline(0.5, color='#6f6b57', lw=1, ls=':')
plt.ylim(-0.03, 1.03); plt.xlabel('x'); plt.ylabel('P(y=1)')
plt.title('crosses 0.5 at x=%.2f   max slope (logit)=%.3f' % (x50, b1/4))
plt.legend(loc='lower right', fontsize=8)
```

=== quiz | logit-the-model-05 | Check
skills: logit.binary-mle
minutes: 5
level: applied

In a logit model, a one-unit increase in x₁ (holding others fixed) does exactly what?

- [ ] Adds β₁ to the probability P(y=1)
- [x] Adds β₁ to the log-odds of y=1
- [ ] Multiplies the probability by β₁
- [ ] Adds β₁ to the normal z-score Φ⁻¹(p)

hint: What is the inverse of the logistic link?
explain: The logit link makes log[p/(1−p)] = β₀+β₁x linear, so a unit rise in x₁ adds exactly β₁ to the log-odds (adding β₁ to the normal z-score is the probit statement, not logit).

=== quiz | logit-the-model-06 | Check
skills: logit.odds-ratios
minutes: 5
level: applied

You fit the same data with logit and probit. What do you expect?

- [ ] Identical coefficients and identical fitted probabilities
- [ ] Very different fitted probabilities but identical coefficients
- [x] Coefficients differing by a roughly constant scale, with nearly identical fitted probabilities
- [ ] Probit coefficients exactly double the logit coefficients

hint: The logistic and normal CDFs have different variances but similar S-shapes.
explain: Because the logistic and normal links have different scales, logit coefficients run about 1.6–1.8 times the probit ones, yet the predicted probabilities and overall fit are almost indistinguishable.

=== truefalse | logit-the-model-07 | Is the coefficient a probability change?
skills: logit.binary-mle
minutes: 3
level: applied

You just fit the logit and read β̂₁ off the summary, with log[p/(1−p)] = β₀ + β₁x. Claim: **β̂₁ is the change in the probability P(y=1) for a one-unit rise in x.**

answer: false
hint: Look at what the link makes linear. β multiplies x on the log-odds scale, not on the probability scale.
explain: This is the coefficient-is-a-marginal-effect trap, the central logit error. β is a constant change in the **log-odds**, not the probability: log[p/(1−p)] = β₀+β₁x is what's linear in x. The effect on the probability is β·p(1−p) — non-linear, largest near p=0.5 and tiny in the tails — so it has no single value. Boundary: only on the log-odds scale is the effect a constant β; on the probability scale you must compute an (average) marginal effect.

=== fillblank | logit-the-model-08 | What does the logit make linear?
skills: logit.odds-ratios
minutes: 4
level: applied

The logit's special trick: it makes the **___** a linear function β₀+β₁x of the regressors.

lead: The logistic link is chosen precisely because one transformation of the probability comes out linear in x — name that quantity.
accept: log-odds | log odds | logodds | logit | the logit | log-odds ratio | log odds ratio | logit of p | ln(p/(1-p)) | log(p/(1-p)) | log of the odds
hint: It is the natural log of p/(1−p). Two words, hyphenated — or the one-word name of the link itself.
explain: The logit (log-odds) is what comes out linear: log[p/(1−p)] = β₀+β₁x. Students often answer 'probability' or 'odds', but neither is linear in x — only the log of the odds is, which is exactly why β adds to the log-odds and not to p. Boundary: exponentiate once and you get the odds (multiplied by e^β); the probability itself is the non-linear S-curve and is never linear in x.
