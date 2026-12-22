---
course: foundations
module: probability
title: 1 · Probability models and random variables
summary: Build coherent probability models and translate them into simulated data.
---

=== read | foundations-probability-guide | Probability models and random variables: research guide
skills: foundations.probability-models, foundations.expectation-variance
minutes: 7
level: core
heading: Probability models and random variables

::: lead
Build coherent probability models and translate them into simulated data.
:::

Probability statements become useful only after the support, conditioning information, and data-generating experiment are explicit.

::: callout Workflow.
Define a sample space, events, and a coherent distribution before calculating.
:::

**Diagnostic:** Inspect support, normalization, and conditioning information. The main failure to avoid is probabilities attached to impossible or incomplete events.

=== interactive | foundations-probability-lab | Probability models intuition lab
skills: foundations.probability-models
minutes: 6
level: core
param: p | Mixing weight p (component A) | 0 to 1 by 0.05 | 0.3
param: sep | Component separation | 0 to 6 by 0.5 | 3

Set the mixing weight and separation: the two-component model defines one normalized density, and the simulated draws fall exactly under it.

```python
import numpy as np, matplotlib.pyplot as plt
from scipy import stats
rng = np.random.default_rng(0)
p = {{p}}; sep = {{sep}}; n = 4000
# model: with prob p draw N(-sep/2,1), else N(+sep/2,1)
z = rng.random(n) < p
x = np.where(z, rng.normal(-sep/2, 1, n), rng.normal(sep/2, 1, n))
grid = np.linspace(-7, 7, 500)
dens = p*stats.norm.pdf(grid, -sep/2, 1) + (1-p)*stats.norm.pdf(grid, sep/2, 1)
plt.figure(figsize=(6,3.7))
plt.hist(x, bins=55, density=True, color='#da9100', alpha=0.5, label='simulated draws')
plt.plot(grid, dens, color='#c9c6ac', lw=2, label='model density')
plt.legend(); plt.xlabel('x'); plt.ylabel('density')
plt.title(f'two-component model: p={p:.2f}, separation={sep:.1f}')
model_mean = p*(-sep/2) + (1-p)*(sep/2)
print(f'model mean = {model_mean:.3f}, empirical mean = {x.mean():.3f}')
print(f'density integrates to {np.trapz(dens, grid):.3f} (a coherent model normalizes to 1)')
```

=== code | foundations-probability-worked | Probability models and random variables: worked Python model
skills: foundations.probability-models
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

=== codechallenge | foundations-probability-challenge | Probability models code challenge
skills: foundations.probability-models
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
success: The numerical result and the probability models workflow both pass the grader.

=== case | foundations-probability-case | Expectation and variance: model decision
skills: foundations.expectation-variance
minutes: 8
level: core

A team is about to report results without checking units, existence of moments, and covariance terms.

step: What is the best next action?
- [x] Use expectations for location and variance for dispersion around the mean.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to use expectations for location and variance for dispersion around the mean.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] dropping dependence terms or confusing spread with level
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is dropping dependence terms or confusing spread with level.

=== match | foundations-probability-match | Expectation and variance: evidence map
skills: foundations.expectation-variance
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Use expectations for location and variance for dispersion around the mean.
Diagnostic evidence => units, existence of moments, and covariance terms
Failure to guard against => dropping dependence terms or confusing spread with level
