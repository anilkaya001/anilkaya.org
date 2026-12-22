---
course: forecast
module: correlation
title: 2 · ACF, PACF, and dependence
summary: Read sample correlation patterns as evidence, not an automatic order selector.
---

=== read | forecast-correlation-guide | ACF, PACF, and dependence: research guide
skills: forecast.univariate-stationarity, forecast.acf-pacf
minutes: 7
level: core
heading: ACF, PACF, and dependence

::: lead
Read sample correlation patterns as evidence, not an automatic order selector.
:::

Autocorrelation diagnostics are noisy and should be combined with a plausible data process, residual checks, and forecast validation.

::: callout Workflow.
Distinguish deterministic trend, unit-root persistence, and stationary dynamics.
:::

**Diagnostic:** Inspect rolling moments, roots, and unit-root evidence. The main failure to avoid is spurious autocorrelation and unreliable long-horizon forecasts.

=== interactive | forecast-correlation-lab | Univariate stationarity intuition lab
skills: forecast.univariate-stationarity
minutes: 6
level: core
param: phi | AR persistence φ | 0.05 to 0.95 by 0.05 | 0.65

Drag the AR persistence φ. The orange sample ACF wobbles around the smooth population curve φ^k, and several spikes past lag 5 pierce the dashed bands purely from sampling noise — evidence, not a mechanical order rule.

```python
import numpy as np, matplotlib.pyplot as plt
from statsmodels.tsa.stattools import acf
rng = np.random.default_rng(0); n = 160
phi = {{phi}}
y = np.zeros(n)
for k in range(1, n):
    y[k] = phi * y[k-1] + rng.normal(0, 1)
nlags = 20
r = acf(y, nlags=nlags, fft=False)
band = 1.96 / np.sqrt(n)                          # white-noise sampling band
theo = phi ** np.arange(nlags + 1)               # population ACF of AR(1)
spurious = int(np.sum(np.abs(r[6:]) > band))     # lags 6+ are ~0 in truth
lags = np.arange(nlags + 1)
plt.figure(figsize=(6, 3.7))
plt.vlines(lags, 0, r, color="#da9100", lw=3)
plt.plot(lags, theo, "o-", color="#5b8a72", ms=3, lw=1, label="population phi^k")
plt.axhline(band, color="#c9c6ac", ls="--", lw=1)
plt.axhline(-band, color="#c9c6ac", ls="--", lw=1)
plt.axhline(0, color="#888", lw=0.8)
plt.xlabel("lag"); plt.ylabel("sample ACF"); plt.legend(fontsize=8)
plt.title(f"phi={phi:g}: {spurious} spikes cross the band past lag 5 (all noise)")
print(f"lag-1 sample ACF = {r[1]:.3f}   population phi = {phi:g}")
print(f"{spurious} spurious spikes exceed +/-{band:.3f} past lag 5 -- diagnostics are noisy")
```

=== code | forecast-correlation-worked | ACF, PACF, and dependence: worked Python model
skills: forecast.univariate-stationarity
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

=== codechallenge | forecast-correlation-challenge | Univariate stationarity code challenge
skills: forecast.univariate-stationarity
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
success: The numerical result and the univariate stationarity workflow both pass the grader.

=== case | forecast-correlation-case | ACF and PACF diagnostics: model decision
skills: forecast.acf-pacf
minutes: 8
level: core

A team is about to report results without checking sampling bands, residual ACF, and plausible alternatives.

step: What is the best next action?
- [x] Use correlation patterns as model clues rather than mechanical identification rules.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to use correlation patterns as model clues rather than mechanical identification rules.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] overconfident order selection from noisy sample spikes
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is overconfident order selection from noisy sample spikes.

=== match | forecast-correlation-match | ACF and PACF diagnostics: evidence map
skills: forecast.acf-pacf
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Use correlation patterns as model clues rather than mechanical identification rules.
Diagnostic evidence => sampling bands, residual ACF, and plausible alternatives
Failure to guard against => overconfident order selection from noisy sample spikes
