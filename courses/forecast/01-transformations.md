---
course: forecast
module: transformations
title: 1 · Targets, transformations, and stationarity
summary: Define the forecasting target before choosing a model.
---

=== read | forecast-transformations-guide | Targets, transformations, and stationarity: research guide
skills: forecast.series-transformations, forecast.univariate-stationarity
minutes: 7
level: core
heading: Targets, transformations, and stationarity

::: lead
Define the forecasting target before choosing a model.
:::

Logs, differences, seasonal adjustments, and levels change the estimand; every forecast must be transformed back consistently.

::: callout Workflow.
Choose levels, logs, differences, or seasonal adjustments for the forecasting target.
:::

**Diagnostic:** Inspect units, trend, seasonality, and invertibility. The main failure to avoid is a forecast evaluated on a scale different from the decision target.

=== interactive | forecast-transformations-lab | Series transformations intuition lab
skills: forecast.series-transformations
minutes: 6
level: core
param: lam | Box-Cox power λ | −0.5 to 1.5 by 0.1 | 0

Drag the Box-Cox power λ. Watch the variance of the first vs second half of the series equalise as λ→0 (the log) — the transform picks the scale on which the target is well-behaved.

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0); n = 240
t = np.arange(n)
level = np.exp(0.012 * t)                       # smooth exponential trend
y = level * np.exp(0.35 * rng.normal(0, 1, n))  # multiplicative error grows with level
lam = {{lam}}
z = (np.power(y, lam) - 1) / lam if abs(lam) > 1e-6 else np.log(y)
half = n // 2
v1, v2 = z[:half].var(), z[half:].var()          # variance homogeneity check
plt.figure(figsize=(6, 3.7))
plt.plot(t, z, color="#da9100", lw=1.2)
plt.axvline(half, color="#c9c6ac", ls="--", lw=1)
plt.xlabel("time"); plt.ylabel(f"Box-Cox(y, lambda={lam:g})")
plt.title(f"var(early)={v1:.3f}   var(late)={v2:.3f}   ratio={v2/v1:.2f}")
print(f"lambda={lam:g}: variance ratio (late/early) = {v2/v1:.2f}  (near 1 = stabilised)")
print("lambda=0 (log) turns multiplicative errors additive; forecasts must be back-transformed on this scale")
```

=== code | forecast-transformations-worked | Targets, transformations, and stationarity: worked Python model
skills: forecast.series-transformations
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

=== codechallenge | forecast-transformations-challenge | Series transformations code challenge
skills: forecast.series-transformations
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
success: The numerical result and the series transformations workflow both pass the grader.

=== case | forecast-transformations-case | Univariate stationarity: model decision
skills: forecast.univariate-stationarity
minutes: 8
level: core

A team is about to report results without checking rolling moments, roots, and unit-root evidence.

step: What is the best next action?
- [x] Distinguish deterministic trend, unit-root persistence, and stationary dynamics.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to distinguish deterministic trend, unit-root persistence, and stationary dynamics.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] spurious autocorrelation and unreliable long-horizon forecasts
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is spurious autocorrelation and unreliable long-horizon forecasts.

=== match | forecast-transformations-match | Univariate stationarity: evidence map
skills: forecast.univariate-stationarity
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Distinguish deterministic trend, unit-root persistence, and stationary dynamics.
Diagnostic evidence => rolling moments, roots, and unit-root evidence
Failure to guard against => spurious autocorrelation and unreliable long-horizon forecasts
