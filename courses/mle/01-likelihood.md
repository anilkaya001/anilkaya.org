---
course: mle
module: likelihood
title: 1 · Building likelihoods
summary: Turn a probability model into an objective for observed data.
---

=== read | mle-likelihood-guide | Building likelihoods: research guide
skills: mle.likelihood, mle.score
minutes: 7
level: core
heading: Building likelihoods

::: lead
Turn a probability model into an objective for observed data.
:::

A likelihood is the joint density or mass evaluated at the data and viewed as a function of parameters; support and factorization are part of the model.

::: callout Workflow.
Build the joint density or mass as a function of parameters for observed data.
:::

**Diagnostic:** Inspect support, independence factorization, and constants. The main failure to avoid is an objective that is not the model's likelihood.

=== interactive | mle-likelihood-lab | Likelihood construction intuition lab
skills: mle.likelihood
minutes: 6
level: core
param: lam | True rate λ | 0.5 to 8 by 0.1 | 3
param: n | Sample size n | 20 to 400 by 20 | 100

Set the true rate and sample size, then watch the Poisson log-likelihood curve tighten around its peak (the MLE = sample mean) as n grows.

```python
import numpy as np, matplotlib.pyplot as plt
from scipy.special import gammaln
rng = np.random.default_rng(0)
n = int({{n}}); lam_true = {{lam}}
x = rng.poisson(lam_true, n)                     # observed counts (support: 0,1,2,...)
mle = x.mean()                                   # Poisson MLE = sample mean
grid = np.linspace(0.2, max(2*lam_true, 2*mle) + 2, 300)
# log-likelihood as a FUNCTION of lambda for the fixed observed data
ll = (x[:, None]*np.log(grid[None, :]) - grid[None, :] - gammaln(x+1)[:, None]).sum(0)
plt.figure(figsize=(6, 3.7))
plt.plot(grid, ll, color="#da9100", lw=2)
plt.axvline(mle, color="#3a7d44", ls="--", lw=1.5, label=f"MLE = {mle:.2f}")
plt.axvline(lam_true, color="#8a8a8a", ls=":", lw=1.5, label=f"true λ = {lam_true:.2f}")
plt.xlabel("λ"); plt.ylabel("log-likelihood  ℓ(λ)")
plt.title("Poisson log-likelihood over the observed counts"); plt.legend()
print(f"MLE (sample mean) = {mle:.3f}   true lambda = {lam_true:.3f}")
print(f"max log-likelihood = {ll.max():.2f}")
```

=== code | mle-likelihood-worked | Building likelihoods: worked Python model
skills: mle.likelihood
minutes: 10
level: core

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
y = np.array([1, 0, 1, 1, 0, 1, 1, 1])
grid = np.linspace(0.05, 0.95, 181)
loglike = np.array([(y*np.log(p) + (1-y)*np.log(1-p)).sum() for p in grid])
p_hat = grid[np.argmax(loglike)]
print(f"Grid MLE: {p_hat:.3f}")
print(f"Sample mean: {y.mean():.3f}")
```

=== codechallenge | mle-likelihood-challenge | Likelihood construction code challenge
skills: mle.likelihood
minutes: 12
level: core

Compute the Bernoulli log-likelihood over the grid and save the maximizing probability as p_hat.

```python starter
import numpy as np
y = np.array([1, 1, 0, 1, 0, 1])
grid = np.linspace(0.05, 0.95, 181)
loglike = ...
p_hat = ...
```

```python tests
expected = np.array([(y*np.log(p)+(1-y)*np.log(1-p)).sum() for p in grid])
assert np.allclose(loglike, expected)
assert np.isclose(p_hat, grid[np.argmax(expected)])
print("grader: likelihood and maximizer are correct")
```

hint: Each observation contributes y log(p)+(1-y) log(1-p).
hint: Evaluate every grid value, then use argmax.
success: The numerical result and the likelihood construction workflow both pass the grader.

=== case | mle-likelihood-case | Score equations: model decision
skills: mle.score
minutes: 8
level: core

A team is about to report results without checking gradient magnitude and parameter constraints.

step: What is the best next action?
- [x] Differentiate the log-likelihood and interpret zero score at an interior optimum.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to differentiate the log-likelihood and interpret zero score at an interior optimum.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] declaring convergence while the score remains large
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is declaring convergence while the score remains large.

=== match | mle-likelihood-match | Score equations: evidence map
skills: mle.score
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Differentiate the log-likelihood and interpret zero score at an interior optimum.
Diagnostic evidence => gradient magnitude and parameter constraints
Failure to guard against => declaring convergence while the score remains large
