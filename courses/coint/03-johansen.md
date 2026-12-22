---
course: coint
module: johansen
title: 3 · Johansen systems and rank
summary: Determine how many stationary long-run relations a multivariate system contains.
---

=== read | coint-johansen-guide | Johansen systems and rank: research guide
skills: coint.johansen, coint.vecm
minutes: 7
level: applied
heading: Johansen systems and rank

::: lead
Determine how many stationary long-run relations a multivariate system contains.
:::

Rank tests depend on deterministic terms and lag order; normalization then gives interpretable cointegrating vectors.

::: callout Workflow.
Determine cointegration rank in a system before interpreting vectors.
:::

**Diagnostic:** Inspect deterministic specification, lag order, trace and maximum-eigenvalue tests. The main failure to avoid is selecting a rank without matching the system specification.

=== interactive | coint-johansen-lab | Johansen rank analysis intuition lab
skills: coint.johansen
minutes: 6
level: applied
param: sigma | Measurement noise σ | 0.1 to 3 by 0.1 | 0.5
param: klag | Lag order (k_ar_diff) | 1 to 4 by 1 | 1

A 3-variable system truly has rank 1; raise measurement noise or change the lag order and watch the trace test miscount the stationary long-run relations.

```python
import numpy as np
from statsmodels.tsa.vector_ar.vecm import coint_johansen
import matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 300; sig = {{sigma}}; klag = int({{klag}})
alpha = np.array([-0.4, 0.4, 0.0])          # error-correction loadings
beta = np.array([1.0, -1.0, 0.0])           # 1 true cointegrating vector: y1 - y2
y = np.zeros((n, 3))
eps = rng.normal(0, 1, (n, 3))
for t in range(1, n):
    ec = beta @ y[t-1]                       # long-run disequilibrium
    y[t] = y[t-1] + alpha*ec + eps[t]        # VECM recursion (y3 = pure random walk)
obs = y + rng.normal(0, sig, (n, 3))         # measurement noise contaminates dynamics
j = coint_johansen(obs, det_order=0, k_ar_diff=klag)
trace = j.lr1                                # trace statistics
crit = j.cvt[:, 1]                           # 95% critical values
rank = int(np.sum(trace > crit))
r = np.arange(3); wd = 0.38
fig, ax = plt.subplots(figsize=(6.4, 3.6))
ax.bar(r - wd/2, trace, wd, color='#da9100', label='trace stat')
ax.bar(r + wd/2, crit, wd, color='#8fa3b0', label='95% crit')
ax.set_xticks(r); ax.set_xticklabels(['r=0', 'r<=1', 'r<=2'])
ax.legend(fontsize=8); ax.set_title(f'Johansen trace -> rank = {rank}  (true rank 1)')
plt.tight_layout()
print(f'sigma={sig:.2f}  lag={klag}  selected rank={rank}  (truth: exactly 1 relation)')
print('trace:', np.round(trace, 1), ' 95% crit:', np.round(crit, 1))
```

=== code | coint-johansen-worked | Johansen systems and rank: worked Python model
skills: coint.johansen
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

=== codechallenge | coint-johansen-challenge | Johansen rank analysis code challenge
skills: coint.johansen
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
success: The numerical result and the johansen rank analysis workflow both pass the grader.

=== case | coint-johansen-case | Vector error correction: model decision
skills: coint.vecm
minutes: 8
level: applied

A team is about to report results without checking adjustment coefficients, cointegrating vectors, and stability.

step: What is the best next action?
- [x] Combine long-run equilibrium errors with short-run changes.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to combine long-run equilibrium errors with short-run changes.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] calling every adjustment coefficient a causal response
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is calling every adjustment coefficient a causal response.

=== match | coint-johansen-match | Vector error correction: evidence map
skills: coint.vecm
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Combine long-run equilibrium errors with short-run changes.
Diagnostic evidence => adjustment coefficients, cointegrating vectors, and stability
Failure to guard against => calling every adjustment coefficient a causal response
