---
course: var
module: var-granger-forecasting
title: 4 · Granger causality & forecasting
summary: Testing whether one variable's past helps predict another, and producing and reading multi-step VAR forecasts.
---

=== read | var-granger-forecasting-01 | Granger causality: prediction, not philosophy
skills: var.granger-forecasting
minutes: 6
level: advanced
heading: Does y2's past help predict y1?

**Granger causality** has a deliberately modest definition: *y2 Granger-causes y1* if the past of y2 contains information that improves the forecast of y1, beyond what y1's own past already provides. It is a statement about **predictive content**, not about true cause and effect — y2 could merely be a leading indicator.

In a VAR this becomes a clean joint test. y2 fails to Granger-cause y1 exactly when *all* the coefficients on lagged y2 in the y1 equation are zero:

$$
H_0\colon a_{12}^{(1)} = a_{12}^{(2)} = \ldots = a_{12}^{(p)} = 0
$$

That's an F-test (or Wald χ²) on a block of coefficients. A small p-value rejects H₀ → y2 *does* carry predictive information about y1.

::: callout Key idea.
Granger causality = 'past of X improves the forecast of Y'. It is a block-of-zeros F-test on the off-diagonal lag coefficients, and it is about prediction, not deep causation.
:::

=== code | var-granger-forecasting-02 | Run the causality test both directions
skills: var.granger-forecasting
minutes: 10
level: advanced

We build data where y1's past genuinely drives y2 but NOT the reverse. The test should reject in one direction and not the other.

```python
import numpy as np, pandas as pd
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)

# y2 listens to y1 (a21=0.4), but y1 ignores y2 (a12=0)
A = np.array([[0.5, 0.0],
              [0.4, 0.5]])
n = 1000
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])
res = VAR(df).fit(maxlags=1)

t1 = res.test_causality('y2', ['y1'], kind='f')  # does y1 help predict y2?
t2 = res.test_causality('y1', ['y2'], kind='f')  # does y2 help predict y1?
print('y1 -> y2 :  p =', round(t1.pvalue, 4), '=>', 'REJECT H0 (y1 helps)' if t1.pvalue < 0.05 else 'cannot reject')
print('y2 -> y1 :  p =', round(t2.pvalue, 4), '=>', 'REJECT H0 (y2 helps)' if t2.pvalue < 0.05 else 'cannot reject')
```

=== interactive | var-granger-forecasting-03 | Spillover strength vs the Granger p-value
skills: var.granger-forecasting
minutes: 8
level: advanced
param: a21 | true spillover y1->y2 (a₂₁) | 0 to 0.6 by 0.02 | 0

Crank a₂₁ (how much y1's past feeds into y2). As the true spillover grows, the test for 'y1 → y2' should reject ever more decisively (tiny p-value).

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)
A = np.array([[0.5, 0.0],[{{a21}}, 0.5]])
n = 500
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])
res = VAR(df).fit(maxlags=1)
p = res.test_causality('y2', ['y1'], kind='f').pvalue
plt.figure(figsize=(6,3.7))
plt.plot(Y[:150,0], color='#da9100', lw=1.2, label='y1')
plt.plot(Y[:150,1], color='#6f6b57', lw=1.2, label='y2')
plt.legend(fontsize=8, loc='upper right')
verdict = 'REJECT H0' if p < 0.05 else 'cannot reject'
plt.title(f'Granger y1->y2:  p = {p:.4f}  ({verdict})')
```

=== code | var-granger-forecasting-04 | Forecast h steps ahead with bands
skills: var.granger-forecasting
minutes: 10
level: advanced

forecast_interval() needs the last p observations as a seed and returns the point forecast plus lower/upper bands. We plot history, the point forecast, and an approximate 95% interval.

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)
A = np.array([[0.6, 0.2],[0.1, 0.5]])
n = 400
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])
res = VAR(df).fit(maxlags=1)
lags = res.k_ar

steps = 15
# point forecast + analytic forecast-error interval
mid, lower, upper = res.forecast_interval(df.values[-lags:], steps, alpha=0.05)
print('First 3 forecast rows [y1, y2]:\n', np.round(mid[:3], 3))

fut = np.arange(n, n+steps)
plt.figure(figsize=(6,3.7))
plt.plot(np.arange(n-40, n), Y[-40:,0], color='#6f6b57', lw=1.2, label='y1 history')
plt.plot(fut, mid[:,0], color='#da9100', lw=2, label='y1 forecast')
plt.fill_between(fut, lower[:,0], upper[:,0], color='#af983f', alpha=.3, label='95% band')
plt.axvline(n, color='#c9c6ac', ls='--', lw=1)
plt.legend(fontsize=8); plt.title('VAR forecast of y1 with 95% interval')
```

=== quiz | var-granger-forecasting-05 | Check: what Granger causality is (and isn't)
skills: var.granger-forecasting
minutes: 5
level: advanced

A test finds that y2 Granger-causes y1 (p = 0.001). The safest interpretation is:

- [ ] Changing y2 will mechanically change y1 — true causation is proven
- [x] Past values of y2 improve forecasts of y1 beyond y1's own past
- [ ] y1 and y2 must be contemporaneously uncorrelated
- [ ] y1 cannot also Granger-cause y2

hint: The name is misleading; it is fundamentally a statement about forecasting.
explain: Granger causality only certifies predictive content of y2's history for y1; it does not establish structural causation, allows correlation, and is not exclusive (causality can run both ways).

=== quiz | var-granger-forecasting-06 | Check: forecast bands
skills: var.granger-forecasting
minutes: 5
level: advanced

As the forecast horizon h grows, the width of a VAR's forecast interval typically…

- [ ] shrinks toward zero
- [ ] stays constant
- [x] widens and then levels off at the stationary (unconditional) variance
- [ ] oscillates without bound

hint: For a stable VAR, the forecast converges to the mean and the forecast-error variance converges to a finite limit.
explain: Forecast-error variance accumulates with horizon but, because the VAR is stationary, it converges to the series' unconditional variance, so the bands widen and then flatten rather than growing forever.

=== truefalse | var-granger-forecasting-07 | Does Granger causality mean causation?
skills: var.granger-forecasting
minutes: 3
level: advanced

You just ran the block F-test and found that **X Granger-causes Y** (p = 0.001). Claim: this proves that *X causes Y* — intervening on X would move Y.

answer: false
hint: Read the name literally as a forecasting statement, not a philosophical one.
explain: **The Granger-is-causation trap.** Granger causality only says past X improves the *forecast* of Y beyond Y's own past — it is predictive precedence, not structural cause. A common driver or anticipation (X is a leading indicator) yields Granger causality with no causal link from X to Y. *Boundary:* a structural causal claim needs an identifying assumption you impose (e.g. a Cholesky ordering); no in-sample F-test can supply it.

=== multi | var-granger-forecasting-08 | What's true about a reduced-form VAR?
skills: var.granger-forecasting
minutes: 5
level: advanced

Select all that apply. Which statements about a **reduced-form VAR** are TRUE?

- [x] Granger causality means predictive precedence, not structural causation
- [x] Cholesky-orthogonalized impulse responses depend on the variable ordering you impose
- [x] Estimating in non-stationary levels can read spurious dynamics as real
- [ ] A statistically significant lag coefficient proves X structurally causes Y
- [ ] Adding more lags is always the safer choice

hint: Two of these are the headline VAR traps — a significant coefficient is predictive, and more lags is not free.
explain: **Two traps are bundled here.** TRUE: Granger = predictive precedence; orthogonalized IRFs hinge on the ordering you impose; a level VAR on unit-root series can manufacture spurious dynamics (difference or use a VECM if cointegrated). FALSE: a significant coefficient is reduced-form prediction, never structural proof — the *structural-from-significance* trap; and 'more lags is always safer' burns degrees of freedom (a k-variable VAR(p) has k·(k·p+1) parameters) and overfits. *Boundary:* more lags only helps when residual autocorrelation says you genuinely under-fit; otherwise an information criterion like BIC trims it back.
