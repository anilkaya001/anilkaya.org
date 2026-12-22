---
course: financial
module: volatility
title: 2 · Volatility clustering and ARCH
summary: Model predictable variation in conditional second moments.
---

=== read | financial-volatility-guide | Volatility clustering and ARCH: research guide
skills: financial.volatility-clustering, financial.garch
minutes: 7
level: core
heading: Volatility clustering and ARCH

::: lead
Model predictable variation in conditional second moments.
:::

Squared returns often remain dependent after returns themselves look uncorrelated, motivating variance rather than mean dynamics.

::: callout Workflow.
Model time-varying conditional variance rather than only unconditional dispersion.
:::

**Diagnostic:** Inspect squared-return dependence and regime changes. The main failure to avoid is risk estimates that assume constant variance through turbulent periods.

=== interactive | financial-volatility-lab | Volatility clustering intuition lab
skills: financial.volatility-clustering
minutes: 6
level: core
param: alpha | ARCH news coefficient α | 0.05 to 0.9 by 0.05 | 0.6

Increase the ARCH news coefficient α: the ACF of the returns stays flat inside the noise bands, but the ACF of squared returns climbs — dependence hiding in the variance.

```python
import numpy as np, matplotlib.pyplot as plt
from statsmodels.tsa.stattools import acf
rng = np.random.default_rng(0)
n = 1600; a = {{alpha}}; omega = 1.0
s2 = np.zeros(n); eps = np.zeros(n)
s2[0] = omega / (1 - a) if a < 1 else omega
for t in range(1, n):
    s2[t] = omega + a * eps[t-1]**2            # ARCH(1) conditional variance
    eps[t] = np.sqrt(s2[t]) * rng.normal()
r = eps[100:]                                   # discard burn-in
lags = 20; x = np.arange(1, lags + 1)
acf_r = acf(r, nlags=lags, fft=True)[1:]
acf_r2 = acf(r**2, nlags=lags, fft=True)[1:]
ci = 1.96 / np.sqrt(len(r))
fig, ax = plt.subplots(1, 2, figsize=(7.6, 3.6), sharey=True)
ax[0].bar(x, acf_r, color="#c9c6ac"); ax[0].set_title("ACF of returns")
ax[1].bar(x, acf_r2, color="#da9100"); ax[1].set_title("ACF of squared returns")
for p in ax:
    p.axhline(0, color="k", lw=.6); p.axhline(ci, ls="--", color="r", lw=.6)
    p.axhline(-ci, ls="--", color="r", lw=.6); p.set_xlabel("lag")
plt.tight_layout()
print(f"ARCH alpha={{alpha}}:  mean|ACF| returns={np.abs(acf_r).mean():.3f}  (~ noise)")
print(f"                mean|ACF| squared returns={np.abs(acf_r2).mean():.3f}  (clustering)")
```

=== code | financial-volatility-worked | Volatility clustering and ARCH: worked Python model
skills: financial.volatility-clustering
minutes: 10
level: core

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
omega, alpha, beta = 0.04, 0.10, 0.84
shock2 = 2.25
variance = 1.0
path = []
for horizon in range(12):
    variance = omega + alpha*shock2 + beta*variance
    path.append(variance)
    shock2 = variance
print("Variance path:", np.round(path, 3))
print(f"Persistence alpha+beta: {alpha+beta:.2f}")
```

=== codechallenge | financial-volatility-challenge | Volatility clustering code challenge
skills: financial.volatility-clustering
minutes: 12
level: core

Calculate the next conditional variance and the persistence of this GARCH(1,1) model.

```python starter
omega, alpha, beta = 0.03, 0.12, 0.82
last_shock2, last_variance = 1.8, 0.9
next_variance = ...
persistence = ...
```

```python tests
assert abs(next_variance-(omega+alpha*last_shock2+beta*last_variance)) < 1e-10
assert abs(persistence-(alpha+beta)) < 1e-10
assert next_variance > 0
print("grader: variance forecast and persistence are correct")
```

hint: Use omega + alpha times the squared shock + beta times lagged variance.
hint: Persistence is alpha + beta.
success: The numerical result and the volatility clustering workflow both pass the grader.

=== case | financial-volatility-case | ARCH and GARCH: model decision
skills: financial.garch
minutes: 8
level: core

A team is about to report results without checking parameter constraints, standardized residuals, and alpha-plus-beta.

step: What is the best next action?
- [x] Enforce positive variance and assess persistence of volatility shocks.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to enforce positive variance and assess persistence of volatility shocks.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] negative or near-integrated conditional-variance forecasts
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is negative or near-integrated conditional-variance forecasts.

=== match | financial-volatility-match | ARCH and GARCH: evidence map
skills: financial.garch
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Enforce positive variance and assess persistence of volatility shocks.
Diagnostic evidence => parameter constraints, standardized residuals, and alpha-plus-beta
Failure to guard against => negative or near-integrated conditional-variance forecasts
