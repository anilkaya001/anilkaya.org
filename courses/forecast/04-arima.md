---
course: forecast
module: arima
title: 4 · ARIMA and seasonal structure
summary: Difference parsimoniously and model the remaining dynamics.
---

=== read | forecast-arima-guide | ARIMA and seasonal structure: research guide
skills: forecast.arma, forecast.arima
minutes: 7
level: applied
heading: ARIMA and seasonal structure

::: lead
Difference parsimoniously and model the remaining dynamics.
:::

Overdifferencing amplifies noise; underdifferencing leaves persistent residual structure and unstable long-horizon uncertainty.

::: callout Workflow.
Represent persistent shocks with autoregressive and moving-average terms.
:::

**Diagnostic:** Inspect root conditions, innovation definition, and parsimony. The main failure to avoid is noninvertible or unstable dynamics.

=== interactive | forecast-arima-lab | ARMA dynamics intuition lab
skills: forecast.arma
minutes: 6
level: applied
param: d | Differencing order d | 0 to 3 by 1 | 2

Drag the differencing order d applied to a random walk. d=1 whitens it; d=2 or more overdifferences — variance climbs and the lag-1 autocorrelation is pushed toward -0.5, the classic overdifferencing symptom.

```python
import numpy as np, matplotlib.pyplot as plt
from statsmodels.tsa.stattools import acf
rng = np.random.default_rng(0); n = 300
eps = rng.normal(0, 1, n)
y = np.cumsum(eps)            # I(1) random walk: exactly one difference is correct
d = int({{d}})
w = y.copy()
for _ in range(d):
    w = np.diff(w)
lag1 = acf(w, nlags=1, fft=False)[1] if len(w) > 2 else float("nan")
plt.figure(figsize=(6, 3.7))
plt.plot(w, color="#da9100", lw=1)
plt.axhline(0, color="#888", lw=0.8)
plt.xlabel("time"); plt.ylabel(f"(1-L)^{d} y")
plt.title(f"d={d}: var={w.var():.2f}   lag-1 ACF={lag1:.2f}")
print(f"d={d}: variance={w.var():.3f}, lag-1 autocorr={lag1:.3f}")
print("d=1 whitens the walk; d>=2 overdifferences -> variance rises, lag-1 ACF -> -0.5")
```

=== code | forecast-arima-worked | ARIMA and seasonal structure: worked Python model
skills: forecast.arma
minutes: 10
level: applied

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

=== codechallenge | forecast-arima-challenge | ARMA dynamics code challenge
skills: forecast.arma
minutes: 12
level: applied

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
success: The numerical result and the arma dynamics workflow both pass the grader.

=== case | forecast-arima-case | ARIMA modeling: model decision
skills: forecast.arima
minutes: 8
level: applied

A team is about to report results without checking integration order and overdifferencing symptoms.

step: What is the best next action?
- [x] Difference only as needed, then model remaining serial dependence.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to difference only as needed, then model remaining serial dependence.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] forecasts with avoidable noise from excessive differencing
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is forecasts with avoidable noise from excessive differencing.

=== match | forecast-arima-match | ARIMA modeling: evidence map
skills: forecast.arima
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Difference only as needed, then model remaining serial dependence.
Diagnostic evidence => integration order and overdifferencing symptoms
Failure to guard against => forecasts with avoidable noise from excessive differencing

=== quiz | forecast-arima-checkpoint | ARIMA and seasonal structure checkpoint
skills: forecast.arma, forecast.arima
minutes: 6
level: applied
variant: forecast-arima-checkpoint-v1

Which action makes the arma dynamics analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Represent persistent shocks with autoregressive and moving-average terms.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and root conditions, innovation definition, and parsimony.
explain: Represent persistent shocks with autoregressive and moving-average terms.
