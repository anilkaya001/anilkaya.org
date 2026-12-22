---
course: foundations
module: simulation-bootstrap
title: 5 · Monte Carlo and bootstrap
summary: Validate estimators through controlled repetition and defensible resampling.
---

=== read | foundations-simulation-bootstrap-guide | Monte Carlo and bootstrap: research guide
skills: foundations.monte-carlo, foundations.bootstrap
minutes: 7
level: advanced
heading: Monte Carlo and bootstrap

::: lead
Validate estimators through controlled repetition and defensible resampling.
:::

Monte Carlo varies simulated datasets from a known process; bootstrap varies resamples from observed data and must preserve dependence.

::: callout Workflow.
Repeat a controlled data-generating process and summarize estimator behavior.
:::

**Diagnostic:** Inspect random seed policy, repetitions, bias, variance, and coverage. The main failure to avoid is a simulation conclusion based on one realization.

=== interactive | foundations-simulation-bootstrap-lab | Monte Carlo experiments intuition lab
skills: foundations.monte-carlo
minutes: 6
level: advanced
param: n | Observed sample size n | 20 to 200 by 10 | 60
param: B | Bootstrap resamples B | 200 to 3000 by 100 | 1000

Adjust the observed sample size and the number of resamples: the bootstrap distribution of the mean recovers a standard error and 95% interval from one dataset alone.

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = int({{n}}); B = int({{B}})
# one observed sample from a skewed process (gamma, mean=4)
data = rng.gamma(2.0, 2.0, n)
idx = rng.integers(0, n, size=(B, n))
boot_means = data[idx].mean(axis=1)
lo, hi = np.percentile(boot_means, [2.5, 97.5])
plt.figure(figsize=(6,3.7))
plt.hist(boot_means, bins=40, density=True, color='#da9100', alpha=0.55, label='bootstrap means')
plt.axvline(data.mean(), color='#c9c6ac', lw=2, label='observed sample mean')
plt.axvline(lo, color='#3b6ea5', ls='--'); plt.axvline(hi, color='#3b6ea5', ls='--', label='95% CI')
plt.legend(); plt.xlabel('resampled mean'); plt.ylabel('density')
plt.title(f'nonparametric bootstrap: n={n}, B={B}')
print(f'bootstrap SE = {boot_means.std(ddof=1):.3f} vs analytic s/sqrt(n) = {data.std(ddof=1)/np.sqrt(n):.3f}')
print(f'95% percentile CI = [{lo:.3f}, {hi:.3f}]')
```

=== code | foundations-simulation-bootstrap-worked | Monte Carlo and bootstrap: worked Python model
skills: foundations.monte-carlo
minutes: 10
level: advanced

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
rng = np.random.default_rng(42)
n = 40
repetitions = 2000
means = rng.normal(loc=2.0, scale=3.0, size=(repetitions, n)).mean(axis=1)
print(f"Monte Carlo mean: {means.mean():.3f}")
print(f"Monte Carlo SE:   {means.std(ddof=1):.3f}")
print(f"Theory SE:        {3 / np.sqrt(n):.3f}")
```

=== codechallenge | foundations-simulation-bootstrap-challenge | Monte Carlo experiments code challenge
skills: foundations.monte-carlo
minutes: 12
level: advanced

Complete the simulation so estimate contains the sample mean and se contains its analytical standard error.

```python starter
import numpy as np
sample = np.array([1.2, 2.1, 1.7, 2.5, 1.9])
estimate = ...
se = ...
```

```python tests
assert np.isclose(estimate, sample.mean())
assert np.isclose(se, sample.std(ddof=1)/np.sqrt(len(sample)))
print("grader: estimate and standard error are correct")
```

hint: Use the sample mean for estimate.
hint: Use ddof=1, divide the sample standard deviation by sqrt(n).
success: The numerical result and the monte carlo experiments workflow both pass the grader.

=== case | foundations-simulation-bootstrap-case | Bootstrap inference: model decision
skills: foundations.bootstrap
minutes: 8
level: advanced

A team is about to report results without checking resampling unit, statistic, and bootstrap distribution.

step: What is the best next action?
- [x] Resample units in a way that mirrors the data's dependence structure.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to resample units in a way that mirrors the data's dependence structure.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] confidence intervals from a resampling scheme that breaks dependence
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is confidence intervals from a resampling scheme that breaks dependence.

=== match | foundations-simulation-bootstrap-match | Bootstrap inference: evidence map
skills: foundations.bootstrap
minutes: 7
level: advanced

Match each research role to the course-specific evidence.

Good practice => Resample units in a way that mirrors the data's dependence structure.
Diagnostic evidence => resampling unit, statistic, and bootstrap distribution
Failure to guard against => confidence intervals from a resampling scheme that breaks dependence

=== quiz | foundations-simulation-bootstrap-checkpoint | Monte Carlo and bootstrap checkpoint
skills: foundations.monte-carlo, foundations.bootstrap
minutes: 6
level: advanced
variant: foundations-simulation-bootstrap-checkpoint-v1

Which action makes the monte carlo experiments analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Repeat a controlled data-generating process and summarize estimator behavior.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and random seed policy, repetitions, bias, variance, and coverage.
explain: Repeat a controlled data-generating process and summarize estimator behavior.
