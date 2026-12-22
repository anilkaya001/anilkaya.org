---
course: var
module: var-estimation-lag-selection
title: 2 · Estimation & lag selection
summary: How a VAR is fit equation-by-equation with OLS, and how information criteria pick the lag length p.
---

=== read | var-estimation-lag-selection-01 | Estimating a VAR is just OLS, k times
skills: var.var-estimation
minutes: 6
level: advanced
heading: Each equation is its own regression

A VAR(p) regresses each variable on `p` lags of *all* variables. Because every equation has the *same* right-hand-side regressors (the stacked lags), running OLS separately on each equation is fully efficient — there is nothing to gain from a fancier joint estimator. So fitting a k-variable VAR(p) is literally **k ordinary OLS regressions**.

What ties the equations together is not the estimation but the **residual covariance matrix** `Σ`. The shocks `ε1ₜ` and `ε2ₜ` are usually correlated *within* a period (a surprise that hits output often hits inflation the same quarter). That contemporaneous correlation lives entirely in Σ and becomes crucial later for impulse responses.

## Choosing the lag length p

How many lags? Too few and you miss real dynamics (biased, autocorrelated residuals); too many and you burn degrees of freedom estimating noise (a VAR(p) on k variables has `k·(k·p+1)` parameters — it grows fast). We trade fit against parsimony with **information criteria**:

- **AIC** — light penalty, tends to pick more lags; good for forecasting.
- **BIC** (a.k.a. SC) — heavy penalty (∝ log n), picks fewer lags; consistent for the true order.
- **HQIC** — in between.
- **FPE** — final prediction error, close to AIC.

::: callout Key idea.
Fit = k separate OLS regressions. Lag choice = minimize an information criterion that rewards fit and punishes the parameter count.
:::

=== code | var-estimation-lag-selection-02 | select_order: read the criteria table
skills: var.var-stability
minutes: 10
level: advanced

We simulate a true VAR(2) and print the IC table. Each criterion reports the lag it would choose. Watch BIC pick fewer lags than AIC.

```python
import numpy as np, pandas as pd
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)

# True process is VAR(2): A1 then A2 act on successive lags
A1 = np.array([[0.5, 0.1],[0.0, 0.5]])
A2 = np.array([[0.0, 0.2],[0.2, 0.0]])
n = 1000
Y = np.zeros((n, 2))
for t in range(2, n):
    Y[t] = A1 @ Y[t-1] + A2 @ Y[t-2] + rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])

sel = VAR(df).select_order(maxlags=8)
print(sel.summary())
print('\nLag chosen by each criterion:')
print(sel.selected_orders)
```

=== code | var-estimation-lag-selection-03 | Fit by an information criterion automatically
skills: var.var-estimation
minutes: 10
level: advanced

Pass ic='aic' and statsmodels searches lags up to maxlags and keeps the best. Then we sanity-check the residuals are close to white noise.

```python
import numpy as np, pandas as pd
from statsmodels.tsa.api import VAR
from statsmodels.stats.stattools import durbin_watson
rng = np.random.default_rng(0)
A1 = np.array([[0.5, 0.1],[0.0, 0.5]])
A2 = np.array([[0.0, 0.2],[0.2, 0.0]])
n = 1000
Y = np.zeros((n, 2))
for t in range(2, n):
    Y[t] = A1 @ Y[t-1] + A2 @ Y[t-2] + rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])

res = VAR(df).fit(maxlags=8, ic='aic')
print('Lag order chosen by AIC:', res.k_ar)
print('Shape of coefficient array res.coefs (p, k, k):', res.coefs.shape)
print('\nResidual covariance Sigma:\n', np.round(res.sigma_u, 3))
print('\nDurbin-Watson per equation (near 2 = no leftover autocorrelation):')
print(np.round(durbin_watson(res.resid.values), 2))
```

=== interactive | var-estimation-lag-selection-04 | Sample size vs the lag BIC picks
skills: var.var-stability
minutes: 8
level: advanced
param: n | sample size n | 80 to 1000 by 20 | 200

The data are truly VAR(2). With few observations, criteria get noisy; as n grows, BIC should home in on lag 2. Move the slider and read the chosen lags in the title.

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)
A1 = np.array([[0.5, 0.1],[0.0, 0.5]])
A2 = np.array([[0.0, 0.2],[0.2, 0.0]])
n = int({{n}})
Y = np.zeros((n, 2))
for t in range(2, n):
    Y[t] = A1 @ Y[t-1] + A2 @ Y[t-2] + rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])
maxlags = 8
sel = VAR(df).select_order(maxlags=maxlags)
aics, bics = [], []
base = VAR(df)
for p in range(1, maxlags+1):
    r = base.fit(p)
    aics.append(r.aic); bics.append(r.bic)
lags = np.arange(1, maxlags+1)
plt.figure(figsize=(6,3.7))
plt.plot(lags, aics, 'o-', color='#da9100', label='AIC')
plt.plot(lags, bics, 's-', color='#6f6b57', label='BIC')
plt.axvline(2, color='#c9c6ac', ls='--', lw=1)
plt.xlabel('lag p'); plt.legend(fontsize=8)
plt.title(f"n={n}: AIC picks {sel.selected_orders['aic']}, BIC picks {sel.selected_orders['bic']} (truth=2)")
```

=== quiz | var-estimation-lag-selection-05 | Check: which criterion?
skills: var.var-estimation
minutes: 5
level: advanced

You care most about not overfitting and want the most parsimonious lag order that is consistent for the true p. Which criterion do you lean on?

- [ ] AIC
- [x] BIC (SC)
- [ ] FPE
- [ ] always use the maximum lag

hint: One of these has a penalty that grows with log(n) and is the strictest.
explain: BIC's penalty (∝ log n · #params) is the harshest, so it selects fewer lags and is consistent for the true order; AIC/FPE favor richer models better suited to pure forecasting.

=== quiz | var-estimation-lag-selection-06 | Check: estimation method
skills: var.var-stability
minutes: 5
level: advanced

Why can a VAR be estimated by running OLS separately on each equation without losing efficiency?

- [ ] Because the errors are independent across equations
- [x] Because every equation shares exactly the same set of regressors (the stacked lags)
- [ ] Because OLS is always efficient
- [ ] Because the residual covariance Σ is diagonal

hint: Think about what SUR/GLS would buy you when all equations have identical regressors.
explain: When every equation has the same regressors, the GLS (SUR) estimator collapses to equation-by-equation OLS, so separate OLS is already fully efficient even though the errors are correlated across equations.

=== fillblank | var-estimation-lag-selection-07 | Which criterion picks the fewest lags?
skills: var.var-estimation
minutes: 4
level: advanced

Among AIC, BIC, and HQIC, the criterion with the harshest penalty (∝ log n · #params) — so it selects the fewest lags and is consistent for the true order — is ___.

lead: select_order printed AIC, BIC, and HQIC side by side; you must name the one that penalizes extra parameters hardest.
accept: bic | sc | schwarz | schwarz criterion | schwarz information criterion | bayesian information criterion
hint: Its penalty grows with log n, so it punishes extra parameters harder than AIC as the sample grows.
explain: **The all-criteria-agree assumption.** BIC (a.k.a. SC / Schwarz) carries the heaviest penalty (∝ log n per parameter), so it selects fewer lags and is consistent for the true lag order. AIC and FPE use a lighter, fixed penalty and tend to pick more lags — better for pure forecasting, not for recovering the true order. *Boundary:* when the goal is forecasting rather than identifying the true p, the richer AIC model can legitimately win, so the criteria need not, and often do not, agree.
