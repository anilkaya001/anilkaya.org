---
course: mle
module: inference-comparison
title: 5 · Robust inference and model comparison
summary: Match covariance estimators and comparison tools to the maintained model.
---

=== read | mle-inference-comparison-guide | Robust inference and model comparison: research guide
skills: mle.mle-robust-inference, mle.model-comparison
minutes: 7
level: advanced
heading: Robust inference and model comparison

::: lead
Match covariance estimators and comparison tools to the maintained model.
:::

Model-based information, sandwich uncertainty, likelihood-ratio tests, and information criteria answer different questions.

::: callout Workflow.
Use sandwich uncertainty under misspecification while stating the pseudo-true target.
:::

**Diagnostic:** Inspect score covariance versus Hessian curvature. The main failure to avoid is model-based precision that assumes a false conditional variance.

=== interactive | mle-inference-comparison-lab | Robust likelihood inference intuition lab
skills: mle.mle-robust-inference
minutes: 6
level: advanced
param: gamma | Heteroskedasticity γ | 0 to 2 by 0.1 | 1
param: n | Sample size n | 60 to 500 by 20 | 200

Turn up the heteroskedasticity γ: at γ=0 the classical and sandwich (HC3) standard errors agree, but as the conditional variance bends they diverge — only the sandwich estimator tracks the truth.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = int({{n}}); g = {{gamma}}
x = rng.normal(0, 1, n)
sd = np.exp(g*x)                                  # variance depends on x => heteroskedastic
y = 1 + 2*x + sd*rng.normal(0, 1, n)              # true slope = 2
res = sm.OLS(y, sm.add_constant(x)).fit()
se_model = res.bse[1]                             # model-based (assumes homoskedasticity)
se_sand = float(res.HC3_se[1])                    # sandwich / robust SE
plt.figure(figsize=(6, 3.7))
bars = plt.bar(["model-based", "sandwich (HC3)"], [se_model, se_sand],
               color=["#8a8a8a", "#1f6feb"])
for b, v in zip(bars, [se_model, se_sand]):
    plt.text(b.get_x() + b.get_width()/2, v, f"{v:.3f}", ha="center", va="bottom")
plt.ylabel("SE of slope β̂₁")
plt.title(f"γ = {g:.1f}:  robust / model-based ratio = {se_sand/se_model:.2f}")
print(f"model-based SE = {se_model:.4f}   sandwich SE = {se_sand:.4f}")
print(f"ratio (=1 only under homoskedasticity) = {se_sand/se_model:.3f}")
```

=== code | mle-inference-comparison-worked | Robust inference and model comparison: worked Python model
skills: mle.mle-robust-inference
minutes: 10
level: advanced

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

=== codechallenge | mle-inference-comparison-challenge | Robust likelihood inference code challenge
skills: mle.mle-robust-inference
minutes: 12
level: advanced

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
success: The numerical result and the robust likelihood inference workflow both pass the grader.

=== case | mle-inference-comparison-case | Likelihood model comparison: model decision
skills: mle.model-comparison
minutes: 8
level: advanced

A team is about to report results without checking nesting, parameter counts, and out-of-sample loss.

step: What is the best next action?
- [x] Match LR tests to nesting and use information criteria for predictive tradeoffs.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to match LR tests to nesting and use information criteria for predictive tradeoffs.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] comparing non-nested models with an invalid reference distribution
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is comparing non-nested models with an invalid reference distribution.

=== match | mle-inference-comparison-match | Likelihood model comparison: evidence map
skills: mle.model-comparison
minutes: 7
level: advanced

Match each research role to the course-specific evidence.

Good practice => Match LR tests to nesting and use information criteria for predictive tradeoffs.
Diagnostic evidence => nesting, parameter counts, and out-of-sample loss
Failure to guard against => comparing non-nested models with an invalid reference distribution

=== quiz | mle-inference-comparison-checkpoint | Robust inference and model comparison checkpoint
skills: mle.mle-robust-inference, mle.model-comparison
minutes: 6
level: advanced
variant: mle-inference-comparison-checkpoint-v1

Which action makes the robust likelihood inference analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Use sandwich uncertainty under misspecification while stating the pseudo-true target.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and score covariance versus Hessian curvature.
explain: Use sandwich uncertainty under misspecification while stating the pseudo-true target.
