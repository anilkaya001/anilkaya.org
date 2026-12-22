---
course: coint
module: vecm
title: 4 · Vector error correction
summary: Combine short-run changes with adjustment toward long-run equilibrium.
---

=== read | coint-vecm-guide | Vector error correction: research guide
skills: coint.vecm, coint.kalman-filter
minutes: 7
level: applied
heading: Vector error correction

::: lead
Combine short-run changes with adjustment toward long-run equilibrium.
:::

The cointegrating vector defines disequilibrium; adjustment coefficients describe which variables respond to that gap.

::: callout Workflow.
Combine long-run equilibrium errors with short-run changes.
:::

**Diagnostic:** Inspect adjustment coefficients, cointegrating vectors, and stability. The main failure to avoid is calling every adjustment coefficient a causal response.

=== interactive | coint-vecm-lab | Vector error correction intuition lab
skills: coint.vecm
minutes: 6
level: applied
param: alpha | Adjustment speed α | 0 to 0.6 by 0.02 | 0.2
param: beta | True cointegrating slope β | 0.5 to 2.5 by 0.1 | 1.5

Set the adjustment speed at which y1 error-corrects to the long-run relation, then let statsmodels VECM recover the loading and cointegrating vector — larger speed means the equilibrium error snaps back faster.

```python
import numpy as np
from statsmodels.tsa.vector_ar.vecm import VECM
import matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 250; alpha = {{alpha}}; beta = {{beta}}
y1 = np.zeros(n); y2 = np.zeros(n)
for t in range(1, n):
    ec = y1[t-1] - beta*y2[t-1]                      # disequilibrium gap
    y2[t] = y2[t-1] + rng.normal(0, 1)               # random-walk driver
    y1[t] = y1[t-1] - alpha*ec + rng.normal(0, 1)    # error-correction pull
data = np.column_stack([y1, y2])
m = VECM(data, k_ar_diff=0, coint_rank=1, deterministic='n').fit()
a_hat = m.alpha.ravel()[0]
bv = m.beta.ravel(); slope_hat = -(bv[1]/bv[0])       # normalized slope
ec_series = y1 - beta*y2
fig, ax = plt.subplots(1, 2, figsize=(7.2, 3.4))
ax[0].plot(y1, color='#da9100', label='y1'); ax[0].plot(y2, color='#4f8fba', label='y2')
ax[0].legend(fontsize=8); ax[0].set_title('Levels track a common path')
ax[1].plot(ec_series, color='#c0392b'); ax[1].axhline(0, color='#888', lw=0.8)
ax[1].set_title('Equilibrium error (mean-reverts when alpha>0)')
plt.tight_layout()
print(f'true alpha={alpha:.2f}  estimated loading={a_hat:.3f} (|loading| grows with alpha)')
print(f'true beta={beta:.2f}  estimated cointegrating slope={slope_hat:.2f}')
```

=== code | coint-vecm-worked | Vector error correction: worked Python model
skills: coint.vecm
minutes: 10
level: applied

Run the reproducible example, then change one assumption and compare the output.

```python
prior_mean, prior_var = 1.2, 0.9
measurement, measurement_var = 2.0, 0.4
gain = prior_var / (prior_var + measurement_var)
posterior_mean = prior_mean + gain*(measurement-prior_mean)
posterior_var = (1-gain)*prior_var
print(f"Kalman gain: {gain:.3f}")
print(f"Posterior state: {posterior_mean:.3f}")
print(f"Posterior variance: {posterior_var:.3f}")
```

=== codechallenge | coint-vecm-challenge | Vector error correction code challenge
skills: coint.vecm
minutes: 12
level: applied

Complete the scalar Kalman update by calculating gain and posterior_mean.

```python starter
prior_mean, prior_var = 0.5, 1.0
measurement, measurement_var = 1.4, 0.25
gain = ...
posterior_mean = ...
```

```python tests
expected_gain = prior_var/(prior_var+measurement_var)
expected_mean = prior_mean+expected_gain*(measurement-prior_mean)
assert abs(gain-expected_gain) < 1e-10
assert abs(posterior_mean-expected_mean) < 1e-10
print("grader: Kalman update is correct")
```

hint: Gain is prior variance divided by total prior-plus-measurement variance.
hint: Update the prior by gain times the measurement innovation.
success: The numerical result and the vector error correction workflow both pass the grader.

=== case | coint-vecm-case | Kalman filtering: model decision
skills: coint.kalman-filter
minutes: 8
level: applied

A team is about to report results without checking innovation, Kalman gain, and covariance recursion.

step: What is the best next action?
- [x] Update a latent-state estimate by balancing prior and measurement uncertainty.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to update a latent-state estimate by balancing prior and measurement uncertainty.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] a state estimate that ignores signal-to-noise information
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is a state estimate that ignores signal-to-noise information.

=== match | coint-vecm-match | Kalman filtering: evidence map
skills: coint.kalman-filter
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Update a latent-state estimate by balancing prior and measurement uncertainty.
Diagnostic evidence => innovation, Kalman gain, and covariance recursion
Failure to guard against => a state estimate that ignores signal-to-noise information

=== quiz | coint-vecm-checkpoint | Vector error correction checkpoint
skills: coint.vecm, coint.kalman-filter
minutes: 6
level: applied
variant: coint-vecm-checkpoint-v1

Which action makes the vector error correction analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Combine long-run equilibrium errors with short-run changes.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and adjustment coefficients, cointegrating vectors, and stability.
explain: Combine long-run equilibrium errors with short-run changes.
