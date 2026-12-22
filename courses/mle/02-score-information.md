---
course: mle
module: score-information
title: 2 · Score and information
summary: Use first and second derivatives to characterize estimation and precision.
---

=== read | mle-score-information-guide | Score and information: research guide
skills: mle.score, mle.information
minutes: 7
level: core
heading: Score and information

::: lead
Use first and second derivatives to characterize estimation and precision.
:::

The score measures local slope; the information measures curvature and identifies directions in which the data are informative.

::: callout Workflow.
Differentiate the log-likelihood and interpret zero score at an interior optimum.
:::

**Diagnostic:** Inspect gradient magnitude and parameter constraints. The main failure to avoid is declaring convergence while the score remains large.

=== interactive | mle-score-information-lab | Score equations intuition lab
skills: mle.score
minutes: 6
level: core
param: n | Sample size n | 20 to 400 by 20 | 80
param: sigma | Noise σ | 0.5 to 4 by 0.1 | 1

Change n and σ and watch the score function: it crosses zero at the MLE, and its slope there IS the information n/σ² that sets the estimate's precision.

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = int({{n}}); sigma = {{sigma}}
x = rng.normal(2.0, sigma, n)                    # Normal, unknown mean mu, known sigma
xbar = x.mean()                                  # MLE of mu = where the score = 0
mu = np.linspace(xbar - 3, xbar + 3, 200)
score = (x[:, None] - mu[None, :]).sum(0) / sigma**2   # d/dmu of log-likelihood
info = n / sigma**2                              # Fisher information = -slope of score
plt.figure(figsize=(6, 3.7))
plt.plot(mu, score, color="#1f6feb", lw=2, label="score S(μ)")
plt.axhline(0, color="#8a8a8a", lw=1)
plt.axvline(xbar, color="#3a7d44", ls="--", lw=1.5, label=f"MLE = {xbar:.2f}")
plt.xlabel("μ"); plt.ylabel("score  S(μ)")
plt.title(f"Information I = n/σ² = {info:.1f}  (steeper = more informative)")
plt.legend()
print(f"Fisher information I(mu) = {info:.2f}")
print(f"asymptotic SE = sqrt(1/I) = {np.sqrt(1/info):.4f}")
```

=== code | mle-score-information-worked | Score and information: worked Python model
skills: mle.score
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

=== codechallenge | mle-score-information-challenge | Score equations code challenge
skills: mle.score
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
success: The numerical result and the score equations workflow both pass the grader.

=== case | mle-score-information-case | Information and curvature: model decision
skills: mle.information
minutes: 8
level: core

A team is about to report results without checking Hessian sign, conditioning, and information equality.

step: What is the best next action?
- [x] Use expected or observed curvature to quantify local precision.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to use expected or observed curvature to quantify local precision.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] standard errors from a flat or wrongly signed objective
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is standard errors from a flat or wrongly signed objective.

=== match | mle-score-information-match | Information and curvature: evidence map
skills: mle.information
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Use expected or observed curvature to quantify local precision.
Diagnostic evidence => Hessian sign, conditioning, and information equality
Failure to guard against => standard errors from a flat or wrongly signed objective
