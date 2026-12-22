---
course: financial
module: factors-backtests
title: 5 · Factor models and backtesting
summary: Estimate exposures and evaluate risk models on held-out periods.
---

=== read | financial-factors-backtests-guide | Factor models and backtesting: research guide
skills: financial.factor-models, financial.risk-backtesting
minutes: 7
level: advanced
heading: Factor models and backtesting

::: lead
Estimate exposures and evaluate risk models on held-out periods.
:::

Alpha, beta, residual risk, tail exceptions, and turnover must be interpreted against a predeclared benchmark and information set.

::: callout Workflow.
Estimate exposures and alpha with returns and factors aligned in frequency and units.
:::

**Diagnostic:** Inspect factor definitions, excess-return construction, and residual diagnostics. The main failure to avoid is apparent alpha caused by omitted factors or unit mismatch.

=== interactive | financial-factors-backtests-lab | Factor regressions intuition lab
skills: financial.factor-models
minutes: 6
level: advanced
param: rho | Factor correlation ρ | −0.9 to 0.9 by 0.1 | 0.5
param: b2 | Omitted-factor loading b₂ | 0 to 1.5 by 0.1 | 0.8

Raise the omitted-factor loading b₂ or the factor correlation ρ: the one-factor model reports a spurious positive alpha even though true alpha is zero, while the two-factor fit stays honest.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 240; rho = {{rho}}; b2 = {{b2}}
mu_val = 0.006                                                 # omitted factor's risk premium
mkt = rng.normal(0.0, 0.04, n)                                # market factor (zero-mean innovation)
val = mu_val + rho * mkt + np.sqrt(max(1 - rho**2, 0.0)) * rng.normal(0, 0.04, n)
asset = 1.0 * mkt + b2 * val + rng.normal(0, 0.02, n)          # TRUE alpha = 0
m1 = sm.OLS(asset, sm.add_constant(mkt)).fit()                 # WRONG: omits value
m2 = sm.OLS(asset, sm.add_constant(np.column_stack([mkt, val]))).fit()  # RIGHT
plt.figure(figsize=(6.9, 3.8))
plt.scatter(mkt, asset, s=10, color="#da9100", alpha=.5)
xs = np.linspace(mkt.min(), mkt.max(), 40)
plt.plot(xs, m1.params[0] + m1.params[1] * xs, color="#c9c6ac", lw=2, label="1-factor fit")
plt.axhline(m1.params[0], color="#b30000", ls="--", lw=1, label=f"apparent alpha={m1.params[0]:.4f}")
plt.axhline(0.0, color="#2b2b2b", lw=.8, label="true alpha=0")
plt.xlabel("market factor"); plt.ylabel("asset excess return")
plt.title(f"1-factor alpha={m1.params[0]:.4f}  vs  2-factor alpha={m2.params[0]:.4f}  (true=0)")
plt.legend()
print(f"Omitted-factor 1-factor alpha={m1.params[0]:.4f}  (spurious; should be 0),  biased market beta={m1.params[1]:.3f}")
print(f"Correct 2-factor alpha={m2.params[0]:.4f},  market beta={m2.params[1]:.3f},  value beta={m2.params[2]:.3f}")
```

=== code | financial-factors-backtests-worked | Factor models and backtesting: worked Python model
skills: financial.factor-models
minutes: 10
level: advanced

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
rng = np.random.default_rng(11)
factor = rng.normal(0.006, 0.04, 240)
asset = 0.001 + 1.25*factor + rng.normal(0, 0.025, 240)
X = np.column_stack([np.ones(len(factor)), factor])
alpha, beta = np.linalg.lstsq(X, asset, rcond=None)[0]
print(f"Monthly alpha: {alpha:.4f}")
print(f"Factor beta:   {beta:.3f}")
```

=== codechallenge | financial-factors-backtests-challenge | Factor regressions code challenge
skills: financial.factor-models
minutes: 12
level: advanced

Estimate alpha and beta in the one-factor model using least squares.

```python starter
import numpy as np
factor = np.array([-0.03, 0.01, 0.04, -0.01, 0.02, 0.05])
asset = np.array([-0.02, 0.02, 0.06, -0.01, 0.04, 0.07])
X = np.column_stack([np.ones(len(factor)), factor])
alpha, beta = ...
```

```python tests
expected = np.linalg.lstsq(X, asset, rcond=None)[0]
assert np.allclose([alpha, beta], expected)
print("grader: factor alpha and beta are correct")
```

hint: Use np.linalg.lstsq with X and asset.
hint: The returned coefficient vector contains alpha, then beta.
success: The numerical result and the factor regressions workflow both pass the grader.

=== case | financial-factors-backtests-case | Risk and factor backtesting: model decision
skills: financial.risk-backtesting
minutes: 8
level: advanced

A team is about to report results without checking exception independence, rolling windows, turnover, and benchmark loss.

step: What is the best next action?
- [x] Evaluate models on held-out periods with predeclared diagnostics.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to evaluate models on held-out periods with predeclared diagnostics.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] in-sample fit presented as evidence of deployable risk performance
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is in-sample fit presented as evidence of deployable risk performance.

=== match | financial-factors-backtests-match | Risk and factor backtesting: evidence map
skills: financial.risk-backtesting
minutes: 7
level: advanced

Match each research role to the course-specific evidence.

Good practice => Evaluate models on held-out periods with predeclared diagnostics.
Diagnostic evidence => exception independence, rolling windows, turnover, and benchmark loss
Failure to guard against => in-sample fit presented as evidence of deployable risk performance

=== quiz | financial-factors-backtests-checkpoint | Factor models and backtesting checkpoint
skills: financial.factor-models, financial.risk-backtesting
minutes: 6
level: advanced
variant: financial-factors-backtests-checkpoint-v1

Which action makes the factor regressions analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Estimate exposures and alpha with returns and factors aligned in frequency and units.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and factor definitions, excess-return construction, and residual diagnostics.
explain: Estimate exposures and alpha with returns and factors aligned in frequency and units.
