---
course: coint
module: engle-granger
title: 2 · Engle-Granger cointegration
summary: Test whether a linear combination of integrated variables is stationary.
---

=== read | coint-engle-granger-guide | Engle-Granger cointegration: research guide
skills: coint.engle-granger, coint.spurious-regression
minutes: 7
level: core
heading: Engle-Granger cointegration

::: lead
Test whether a linear combination of integrated variables is stationary.
:::

Residual-based critical values differ from ordinary unit-root tests because the long-run relation is estimated first.

::: callout Workflow.
Estimate a long-run relation and test whether its residual is stationary with correct critical values.
:::

**Diagnostic:** Inspect residual-based unit-root evidence and normalization. The main failure to avoid is using ordinary unit-root critical values on estimated residuals.

=== interactive | coint-engle-granger-lab | Engle-Granger cointegration intuition lab
skills: coint.engle-granger
minutes: 6
level: core
param: rho | Equilibrium-error persistence ρ | 0.5 to 0.99 by 0.01 | 0.9
param: beta | True cointegrating slope β | 0.5 to 2.5 by 0.1 | 1.5

Two series share a stochastic trend; slide the equilibrium-error persistence toward 1 and watch the residual stop mean-reverting and the residual-based cointegration p-value collapse.

```python
import numpy as np, statsmodels.api as sm
from statsmodels.tsa.stattools import coint, adfuller
import matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 200; rho = {{rho}}; beta = {{beta}}
trend = np.cumsum(rng.normal(0, 1, n))        # common I(1) stochastic trend
z = np.zeros(n)                               # equilibrium error, AR(1) rho
for t in range(1, n):
    z[t] = rho*z[t-1] + rng.normal(0, 0.5)
x = trend + rng.normal(0, 0.3, n)
y = beta*trend + z                            # y and x share the trend
t_eg, p_eg, _ = coint(y, x)                   # residual-based critical values
res = sm.OLS(y, sm.add_constant(x)).fit()     # step 1: long-run relation
resid = res.resid                             # step 2: test this residual
adf_p = adfuller(resid, autolag='AIC')[1]     # WRONG crit values for est. resid
fig, ax = plt.subplots(1, 2, figsize=(7.2, 3.4))
ax[0].plot(x, color='#da9100', label='x'); ax[0].plot(y, color='#4f8fba', label='y')
ax[0].legend(fontsize=8); ax[0].set_title('Levels share a trend')
ax[1].plot(resid, color='#c0392b'); ax[1].axhline(0, color='#888', lw=0.8)
ax[1].set_title('Estimated equilibrium residual')
plt.tight_layout()
print(f'rho={rho:.2f}  beta_hat={res.params[1]:.2f} (true {beta:.2f})')
print(f'Engle-Granger p={p_eg:.3f} (residual-based crit) vs naive ADF-on-residual p={adf_p:.3f}')
```

=== code | coint-engle-granger-worked | Engle-Granger cointegration: worked Python model
skills: coint.engle-granger
minutes: 10
level: core

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
rng = np.random.default_rng(7)
phi = 0.72
y = np.zeros(160)
for t in range(1, len(y)):
    y[t] = phi*y[t-1] + rng.normal(scale=0.8)
X, target = y[:-1, None], y[1:]
phi_hat = np.linalg.lstsq(X, target, rcond=None)[0][0]
forecast = phi_hat*y[-1]
print(f"Estimated persistence: {phi_hat:.3f}")
print(f"One-step forecast: {forecast:.3f}")
```

=== codechallenge | coint-engle-granger-challenge | Engle-Granger cointegration code challenge
skills: coint.engle-granger
minutes: 12
level: core

Estimate an AR(1) coefficient by least squares and store the final one-step forecast.

```python starter
import numpy as np
y = np.array([0.2, 0.4, 0.1, 0.5, 0.7, 0.6])
phi_hat = ...
forecast = ...
```

```python tests
expected = np.linalg.lstsq(y[:-1, None], y[1:], rcond=None)[0][0]
assert np.isclose(phi_hat, expected)
assert np.isclose(forecast, expected*y[-1])
print("grader: AR estimate and forecast are correct")
```

hint: Regress y[1:] on y[:-1] without an intercept.
hint: The one-step forecast is phi_hat times the last observation.
success: The numerical result and the engle-granger cointegration workflow both pass the grader.

=== case | coint-engle-granger-case | Spurious regression: model decision
skills: coint.spurious-regression
minutes: 8
level: core

A team is about to report results without checking residual persistence and integration orders.

step: What is the best next action?
- [x] Treat high R-squared among unrelated persistent levels as a warning.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to treat high R-squared among unrelated persistent levels as a warning.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] significant level regressions created by shared stochastic trends
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is significant level regressions created by shared stochastic trends.

=== match | coint-engle-granger-match | Spurious regression: evidence map
skills: coint.spurious-regression
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Treat high R-squared among unrelated persistent levels as a warning.
Diagnostic evidence => residual persistence and integration orders
Failure to guard against => significant level regressions created by shared stochastic trends
