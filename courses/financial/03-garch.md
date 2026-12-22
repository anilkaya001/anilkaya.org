---
course: financial
module: garch
title: 3 · GARCH persistence and forecasting
summary: Propagate volatility shocks under positivity and stationarity constraints.
---

=== read | financial-garch-guide | GARCH persistence and forecasting: research guide
skills: financial.garch, financial.volatility-clustering
minutes: 7
level: applied
heading: GARCH persistence and forecasting

::: lead
Propagate volatility shocks under positivity and stationarity constraints.
:::

Alpha controls news response, beta controls variance persistence, and alpha plus beta governs the decay of a volatility shock.

::: callout Workflow.
Enforce positive variance and assess persistence of volatility shocks.
:::

**Diagnostic:** Inspect parameter constraints, standardized residuals, and alpha-plus-beta. The main failure to avoid is negative or near-integrated conditional-variance forecasts.

=== interactive | financial-garch-lab | ARCH and GARCH intuition lab
skills: financial.garch
minutes: 6
level: applied
param: persist | Persistence α+β | 0.1 to 0.98 by 0.02 | 0.9

Push the persistence α+β toward 1: the term structure of the variance forecast decays back to the unconditional level ever more slowly, and the shock half-life explodes.

```python
import numpy as np, matplotlib.pyplot as plt
persist = {{persist}}; alpha = 0.05
beta = persist - alpha                          # split persistence into news + memory
omega = 0.04
uncond = omega / (1 - persist)                  # long-run (unconditional) variance
sigma2_1 = 3.0 * uncond                          # elevated 1-step forecast (post-shock)
H = 60; h = np.arange(1, H + 1)
fc = uncond + persist**(h - 1) * (sigma2_1 - uncond)   # GARCH(1,1) forecast
half_life = np.log(0.5) / np.log(persist)
plt.figure(figsize=(6.8, 3.8))
plt.plot(h, fc, color="#da9100", lw=2, label="variance forecast E[σ²_{t+h}]")
plt.axhline(uncond, color="#c9c6ac", ls="--", lw=1.5, label="unconditional variance")
plt.axvline(half_life, color="#b30000", ls=":", lw=1, label=f"half-life ≈ {half_life:.1f}")
plt.xlabel("forecast horizon h"); plt.ylabel("variance")
plt.title(f"alpha+beta={persist:.2f}  (alpha={alpha:.2f}, beta={beta:.2f})")
plt.legend()
print(f"unconditional variance={uncond:.3f},  1-step forecast={sigma2_1:.3f}")
print(f"persistence alpha+beta={persist:.2f}  ->  shock half-life = {half_life:.1f} steps")
```

=== code | financial-garch-worked | GARCH persistence and forecasting: worked Python model
skills: financial.garch
minutes: 10
level: applied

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

=== codechallenge | financial-garch-challenge | ARCH and GARCH code challenge
skills: financial.garch
minutes: 12
level: applied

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
success: The numerical result and the arch and garch workflow both pass the grader.

=== case | financial-garch-case | Volatility clustering: model decision
skills: financial.volatility-clustering
minutes: 8
level: applied

A team is about to report results without checking squared-return dependence and regime changes.

step: What is the best next action?
- [x] Model time-varying conditional variance rather than only unconditional dispersion.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to model time-varying conditional variance rather than only unconditional dispersion.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] risk estimates that assume constant variance through turbulent periods
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is risk estimates that assume constant variance through turbulent periods.

=== match | financial-garch-match | Volatility clustering: evidence map
skills: financial.volatility-clustering
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Model time-varying conditional variance rather than only unconditional dispersion.
Diagnostic evidence => squared-return dependence and regime changes
Failure to guard against => risk estimates that assume constant variance through turbulent periods
