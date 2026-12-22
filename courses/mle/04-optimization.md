---
course: mle
module: optimization
title: 4 · Numerical optimization
summary: Scale, initialize, constrain, and verify nonlinear estimators.
---

=== read | mle-optimization-guide | Numerical optimization: research guide
skills: mle.numerical-optimization, mle.mle-identification
minutes: 7
level: applied
heading: Numerical optimization

::: lead
Scale, initialize, constrain, and verify nonlinear estimators.
:::

A credible optimum survives alternative starting values and has a small gradient, admissible parameters, and sensible curvature.

::: callout Workflow.
Scale parameters, use defensible starts, and verify more than one convergence signal.
:::

**Diagnostic:** Inspect gradient, Hessian, bounds, and sensitivity to starts. The main failure to avoid is a local or boundary solution reported as a unique optimum.

=== interactive | mle-optimization-lab | Numerical optimization intuition lab
skills: mle.numerical-optimization
minutes: 6
level: applied
param: x0 | Optimizer start μ₀ | −6 to 6 by 0.5 | −4
param: sep | Mode separation | 1.5 to 5 by 0.5 | 3

The mixture negative log-likelihood is symmetric with two minima; slide the optimizer's start across the local maximum at 0 and watch it converge to a different solution.

```python
import numpy as np, matplotlib.pyplot as plt
from scipy.optimize import minimize
rng = np.random.default_rng(0)
sep = {{sep}}; x0 = {{x0}}
z = rng.random(300) < 0.5
data = np.where(z, rng.normal(sep, 1, 300), rng.normal(-sep, 1, 300))
def nll(mu):
    m = np.atleast_1d(mu)[0]
    dens = 0.5*np.exp(-0.5*(data - m)**2) + 0.5*np.exp(-0.5*(data + m)**2)
    return -np.sum(np.log(dens + 1e-12))
grid = np.linspace(-sep - 3, sep + 3, 400)
curve = np.array([nll(m) for m in grid])
opt = minimize(nll, x0, method="Nelder-Mead")
mstar = opt.x[0]
grad = (nll(mstar + 1e-4) - nll(mstar - 1e-4)) / 2e-4
plt.figure(figsize=(6, 3.7))
plt.plot(grid, curve, color="#d1495b", lw=2)
plt.axvline(x0, color="#8a8a8a", ls=":", lw=1.5, label=f"start = {x0:.1f}")
plt.axvline(mstar, color="#3a7d44", ls="--", lw=1.5, label=f"converged μ = {mstar:.2f}")
plt.xlabel("μ"); plt.ylabel("negative log-likelihood")
plt.title("Multimodal objective: the start decides the basin"); plt.legend()
print(f"start = {x0:.2f}  ->  converged mu = {mstar:.3f}")
print(f"gradient at solution = {grad:.2e}  (small => a local optimum, not necessarily unique)")
```

=== code | mle-optimization-worked | Numerical optimization: worked Python model
skills: mle.numerical-optimization
minutes: 10
level: applied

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

=== codechallenge | mle-optimization-challenge | Numerical optimization code challenge
skills: mle.numerical-optimization
minutes: 12
level: applied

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
success: The numerical result and the numerical optimization workflow both pass the grader.

=== case | mle-optimization-case | Likelihood identification: model decision
skills: mle.mle-identification
minutes: 8
level: applied

A team is about to report results without checking profile likelihoods and curvature in every parameter direction.

step: What is the best next action?
- [x] Verify distinct parameter values imply distinct observable distributions.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to verify distinct parameter values imply distinct observable distributions.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] multiple parameter combinations fitting identically
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is multiple parameter combinations fitting identically.

=== match | mle-optimization-match | Likelihood identification: evidence map
skills: mle.mle-identification
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Verify distinct parameter values imply distinct observable distributions.
Diagnostic evidence => profile likelihoods and curvature in every parameter direction
Failure to guard against => multiple parameter combinations fitting identically

=== quiz | mle-optimization-checkpoint | Numerical optimization checkpoint
skills: mle.numerical-optimization, mle.mle-identification
minutes: 6
level: applied
variant: mle-optimization-checkpoint-v1

Which action makes the numerical optimization analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Scale parameters, use defensible starts, and verify more than one convergence signal.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and gradient, Hessian, bounds, and sensitivity to starts.
explain: Scale parameters, use defensible starts, and verify more than one convergence signal.
