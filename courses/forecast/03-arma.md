---
course: forecast
module: arma
title: 3 · ARMA dynamics
summary: Combine persistent states with transitory innovations.
---

=== read | forecast-arma-guide | ARMA dynamics: research guide
skills: forecast.acf-pacf, forecast.arma
minutes: 7
level: applied
heading: ARMA dynamics

::: lead
Combine persistent states with transitory innovations.
:::

Autoregressive terms propagate past outcomes; moving-average terms propagate past innovations, subject to stability and invertibility.

::: callout Workflow.
Use correlation patterns as model clues rather than mechanical identification rules.
:::

**Diagnostic:** Inspect sampling bands, residual ACF, and plausible alternatives. The main failure to avoid is overconfident order selection from noisy sample spikes.

=== interactive | forecast-arma-lab | ACF and PACF diagnostics intuition lab
skills: forecast.acf-pacf
minutes: 6
level: applied
param: phi | AR φ | −0.9 to 0.9 by 0.05 | 0.6
param: theta | MA θ | −0.9 to 0.9 by 0.05 | 0.5

Set the AR φ and MA θ. The bars are the impulse response (MA(∞) weights): θ lifts the lag-1 response, then φ decays every horizon geometrically — persistent state vs transitory innovation.

```python
import numpy as np, matplotlib.pyplot as plt
from statsmodels.tsa.arima_process import ArmaProcess
phi = {{phi}}
theta = {{theta}}
proc = ArmaProcess(np.array([1, -phi]), np.array([1, theta]))
h = 16
irf = proc.arma2ma(lags=h)                        # MA(inf) weights = response to a unit shock
lags = np.arange(h)
plt.figure(figsize=(6, 3.7))
plt.vlines(lags, 0, irf, color="#da9100", lw=3)
plt.plot(lags, phi ** lags, "o-", color="#5b8a72", ms=3, lw=1, label="pure AR (phi^k)")
plt.axhline(0, color="#888", lw=0.8)
plt.xlabel("horizon k"); plt.ylabel("response to a unit shock")
plt.legend(fontsize=8)
plt.title(f"ARMA(1,1) phi={phi:g}, theta={theta:g}   stable={proc.isstationary}")
print(f"impulse response: psi0={irf[0]:.2f}, psi1={irf[1]:.2f}, psi2={irf[2]:.2f}")
print(f"MA adds {theta:g} at lag 1; AR then decays every horizon at rate {phi:g}")
```

=== code | forecast-arma-worked | ARMA dynamics: worked Python model
skills: forecast.acf-pacf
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

=== codechallenge | forecast-arma-challenge | ACF and PACF diagnostics code challenge
skills: forecast.acf-pacf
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
success: The numerical result and the acf and pacf diagnostics workflow both pass the grader.

=== case | forecast-arma-case | ARMA dynamics: model decision
skills: forecast.arma
minutes: 8
level: applied

A team is about to report results without checking root conditions, innovation definition, and parsimony.

step: What is the best next action?
- [x] Represent persistent shocks with autoregressive and moving-average terms.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to represent persistent shocks with autoregressive and moving-average terms.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] noninvertible or unstable dynamics
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is noninvertible or unstable dynamics.

=== match | forecast-arma-match | ARMA dynamics: evidence map
skills: forecast.arma
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Represent persistent shocks with autoregressive and moving-average terms.
Diagnostic evidence => root conditions, innovation definition, and parsimony
Failure to guard against => noninvertible or unstable dynamics
