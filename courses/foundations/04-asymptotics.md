---
course: foundations
module: asymptotics
title: 4 · LLN, CLT, and asymptotic inference
summary: Connect probability limits to usable large-sample uncertainty.
---

=== read | foundations-asymptotics-guide | LLN, CLT, and asymptotic inference: research guide
skills: foundations.central-limit-theorem, foundations.estimator-properties
minutes: 7
level: applied
heading: LLN, CLT, and asymptotic inference

::: lead
Connect probability limits to usable large-sample uncertainty.
:::

The LLN supports convergence of averages; the CLT supplies a scaled limiting distribution when its regularity conditions hold.

::: callout Workflow.
Standardize an estimator and justify its limiting reference distribution.
:::

**Diagnostic:** Inspect rate, variance, and dependence conditions. The main failure to avoid is normal inference without an applicable asymptotic approximation.

=== interactive | foundations-asymptotics-lab | Central Limit Theorem intuition lab
skills: foundations.central-limit-theorem
minutes: 6
level: applied
param: n | Sample size n | 1 to 200 by 1 | 3

Raise n: even though the parent is a skewed exponential, the standardized sample mean sqrt(n)(xbar-mu)/sigma flattens into the standard normal.

```python
import numpy as np, matplotlib.pyplot as plt
from scipy import stats
rng = np.random.default_rng(0)
n = int({{n}}); reps = 5000
# skewed parent: exponential, mean=1, sd=1
samples = rng.exponential(1.0, size=(reps, n))
zstat = np.sqrt(n) * (samples.mean(axis=1) - 1.0) / 1.0
grid = np.linspace(-4, 4, 300)
plt.figure(figsize=(6,3.7))
plt.hist(zstat, bins=45, density=True, color='#da9100', alpha=0.5, label='sqrt(n)(xbar-mu)/sigma')
plt.plot(grid, stats.norm.pdf(grid), color='#c9c6ac', lw=2, label='N(0,1)')
plt.legend(); plt.xlabel('standardized mean'); plt.ylabel('density')
plt.title(f'CLT from a skewed parent, n={n}')
print(f'n={n}: skew of standardized mean = {stats.skew(zstat):.3f} (shrinks toward 0)')
print(f'empirical variance = {zstat.var():.3f} (approaches 1)')
```

=== code | foundations-asymptotics-worked | LLN, CLT, and asymptotic inference: worked Python model
skills: foundations.central-limit-theorem
minutes: 10
level: applied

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

=== codechallenge | foundations-asymptotics-challenge | Central Limit Theorem code challenge
skills: foundations.central-limit-theorem
minutes: 12
level: applied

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
success: The numerical result and the central limit theorem workflow both pass the grader.

=== case | foundations-asymptotics-case | Estimator properties: model decision
skills: foundations.estimator-properties
minutes: 8
level: applied

A team is about to report results without checking the sampling experiment and asymptotic sequence.

step: What is the best next action?
- [x] Distinguish unbiasedness, consistency, efficiency, and robustness.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to distinguish unbiasedness, consistency, efficiency, and robustness.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] using one desirable property as a synonym for all others
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is using one desirable property as a synonym for all others.

=== match | foundations-asymptotics-match | Estimator properties: evidence map
skills: foundations.estimator-properties
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Distinguish unbiasedness, consistency, efficiency, and robustness.
Diagnostic evidence => the sampling experiment and asymptotic sequence
Failure to guard against => using one desirable property as a synonym for all others

=== quiz | foundations-asymptotics-checkpoint | LLN, CLT, and asymptotic inference checkpoint
skills: foundations.central-limit-theorem, foundations.estimator-properties
minutes: 6
level: applied
variant: foundations-asymptotics-checkpoint-v1

Which action makes the central limit theorem analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Standardize an estimator and justify its limiting reference distribution.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and rate, variance, and dependence conditions.
explain: Standardize an estimator and justify its limiting reference distribution.
