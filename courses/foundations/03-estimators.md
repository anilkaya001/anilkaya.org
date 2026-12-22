---
course: foundations
module: estimators
title: 3 · Estimator properties
summary: Separate bias, variance, consistency, and efficiency.
---

=== read | foundations-estimators-guide | Estimator properties: research guide
skills: foundations.law-large-numbers, foundations.estimator-properties
minutes: 7
level: applied
heading: Estimator properties

::: lead
Separate bias, variance, consistency, and efficiency.
:::

Finite-sample bias and asymptotic consistency are different claims; an estimator can trade bias for lower mean-squared error.

::: callout Workflow.
Connect sample averages to population expectations under stated dependence conditions.
:::

**Diagnostic:** Inspect sample size, dependence, and moment existence. The main failure to avoid is assuming every average converges regardless of the data process.

=== interactive | foundations-estimators-lab | Law of Large Numbers intuition lab
skills: foundations.law-large-numbers
minutes: 6
level: applied
param: mu | True mean mu (signal) | 0 to 3 by 0.1 | 0.5
param: lam | Shrinkage lambda | 0 to 1.2 by 0.05 | 1

Shrink the sample mean toward zero: at lambda=1 it is unbiased, but for a weak signal an intermediate lambda trades a little bias for lower MSE.

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
mu = {{mu}}; lam = {{lam}}; n = 20; reps = 4000
samples = rng.normal(mu, 1.0, size=(reps, n))
xbar = samples.mean(axis=1)
est = lam * xbar                      # shrinkage estimator toward 0
bias = est.mean() - mu; var = est.var(); mse = np.mean((est - mu)**2)
lams = np.linspace(0, 1.2, 60)
mse_curve = [np.mean((L*xbar - mu)**2) for L in lams]
best = lams[int(np.argmin(mse_curve))]
plt.figure(figsize=(6,3.7))
plt.plot(lams, mse_curve, color='#c9c6ac', lw=2, label='MSE(lambda)')
plt.axvline(lam, color='#da9100', lw=2, label=f'chosen lambda={lam:.2f}')
plt.scatter([lam], [mse], color='#da9100', zorder=5)
plt.xlabel('shrinkage lambda'); plt.ylabel('MSE'); plt.legend()
plt.title(f'bias={bias:.3f}, var={var:.3f}, MSE={mse:.3f}')
print(f'unbiased mean (lambda=1): MSE={np.mean((xbar-mu)**2):.3f}')
print(f'chosen lambda={lam:.2f}: bias={bias:.3f}, variance={var:.3f}, MSE={mse:.3f}; MSE-optimal lambda approx {best:.2f}')
```

=== code | foundations-estimators-worked | Estimator properties: worked Python model
skills: foundations.law-large-numbers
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

=== codechallenge | foundations-estimators-challenge | Law of Large Numbers code challenge
skills: foundations.law-large-numbers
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
success: The numerical result and the law of large numbers workflow both pass the grader.

=== case | foundations-estimators-case | Estimator properties: model decision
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

=== match | foundations-estimators-match | Estimator properties: evidence map
skills: foundations.estimator-properties
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Distinguish unbiasedness, consistency, efficiency, and robustness.
Diagnostic evidence => the sampling experiment and asymptotic sequence
Failure to guard against => using one desirable property as a synonym for all others
