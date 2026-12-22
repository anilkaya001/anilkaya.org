---
course: foundations
module: sampling
title: 2 · Sampling distributions
summary: See estimators as random variables across repeated samples.
---

=== read | foundations-sampling-guide | Sampling distributions: research guide
skills: foundations.expectation-variance, foundations.law-large-numbers
minutes: 7
level: core
heading: Sampling distributions

::: lead
See estimators as random variables across repeated samples.
:::

A sampling distribution answers what would vary if the full sampling process were repeated, not what varies inside one fitted dataset.

::: callout Workflow.
Use expectations for location and variance for dispersion around the mean.
:::

**Diagnostic:** Inspect units, existence of moments, and covariance terms. The main failure to avoid is dropping dependence terms or confusing spread with level.

=== interactive | foundations-sampling-lab | Expectation and variance intuition lab
skills: foundations.expectation-variance
minutes: 6
level: core
param: n | Sample size n | 5 to 400 by 5 | 40

Increase n: the wide spread of a single dataset stays fixed, but the sampling distribution of the mean concentrates as sigma/sqrt(n).

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = int({{n}}); reps = 3000
# skewed population: exponential, mean=2, sd=2
samples = rng.exponential(2.0, size=(reps, n))
means = samples.mean(axis=1)
plt.figure(figsize=(6,3.7))
plt.hist(samples[0], bins=40, density=True, color='#da9100', alpha=0.35, label='one dataset (raw x)')
plt.hist(means, bins=40, density=True, color='#3b6ea5', alpha=0.6, label='sampling dist of mean')
plt.axvline(2.0, color='#c9c6ac', lw=2, label='population mean')
plt.legend(); plt.xlabel('value'); plt.ylabel('density')
plt.title(f'n={n}: SE(mean)={means.std(ddof=1):.3f} vs theory {2.0/np.sqrt(n):.3f}')
print(f'mean of sample means = {means.mean():.3f} (population mean = 2.000)')
print(f'empirical SE = {means.std(ddof=1):.3f}, sigma/sqrt(n) = {2.0/np.sqrt(n):.3f}')
```

=== code | foundations-sampling-worked | Sampling distributions: worked Python model
skills: foundations.expectation-variance
minutes: 10
level: core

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

=== codechallenge | foundations-sampling-challenge | Expectation and variance code challenge
skills: foundations.expectation-variance
minutes: 12
level: core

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
success: The numerical result and the expectation and variance workflow both pass the grader.

=== case | foundations-sampling-case | Law of Large Numbers: model decision
skills: foundations.law-large-numbers
minutes: 8
level: core

A team is about to report results without checking sample size, dependence, and moment existence.

step: What is the best next action?
- [x] Connect sample averages to population expectations under stated dependence conditions.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to connect sample averages to population expectations under stated dependence conditions.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] assuming every average converges regardless of the data process
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is assuming every average converges regardless of the data process.

=== match | foundations-sampling-match | Law of Large Numbers: evidence map
skills: foundations.law-large-numbers
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Connect sample averages to population expectations under stated dependence conditions.
Diagnostic evidence => sample size, dependence, and moment existence
Failure to guard against => assuming every average converges regardless of the data process
