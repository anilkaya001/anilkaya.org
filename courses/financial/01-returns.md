---
course: financial
module: returns
title: 1 · Returns, compounding, and factor data
summary: Align price changes, dividends, frequency, and factor units.
---

=== read | financial-returns-guide | Returns, compounding, and factor data: research guide
skills: financial.returns, financial.factor-models
minutes: 7
level: core
heading: Returns, compounding, and factor data

::: lead
Align price changes, dividends, frequency, and factor units.
:::

Simple and log returns serve different aggregation operations; factor regressions also require excess returns and synchronized dates.

::: callout Workflow.
Use a return definition aligned with compounding, horizon, and portfolio operations.
:::

**Diagnostic:** Inspect prices, dividends, frequency, and simple-versus-log conversion. The main failure to avoid is mixing return conventions or ignoring corporate actions.

=== interactive | financial-returns-lab | Return measurement intuition lab
skills: financial.returns
minutes: 6
level: core
param: sigma | Daily volatility σ | 0.005 to 0.06 by 0.005 | 0.02

Raise the daily volatility σ and watch the summed log returns stay exactly equal to total log growth, while the summed simple returns drift away from the true holding-period return.

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = 252; mu = 0.0004
r_log = mu + {{sigma}} * rng.normal(0, 1, n)      # daily LOG returns
price = 100 * np.exp(np.cumsum(r_log))             # price path
r_simple = np.exp(r_log) - 1                        # matching SIMPLE returns
sum_log = r_log.sum()                              # additive aggregation
true_log = np.log(price[-1] / 100)                 # true cumulative log growth
sum_simple = r_simple.sum()                        # naive additive (biased)
true_hold = price[-1] / 100 - 1                     # true holding-period return
fig, ax = plt.subplots(1, 2, figsize=(7.6, 3.6))
ax[0].plot(price, color="#da9100", lw=1.5); ax[0].set_title("Price path")
ax[0].set_xlabel("day"); ax[0].set_ylabel("P")
vals = [sum_log, true_log, sum_simple, true_hold]
ax[1].bar(["Σ log r", "true log", "Σ simple r", "true simple"], vals,
          color=["#da9100", "#c9c6ac", "#da9100", "#c9c6ac"])
ax[1].axhline(0, color="k", lw=.6); ax[1].set_title("Aggregating returns")
ax[1].set_ylabel("cumulative return")
plt.tight_layout()
print(f"sigma={{sigma}}:  sum(log r)={sum_log:.4f}  ==  true log growth {true_log:.4f}")
print(f"sum(simple r)={sum_simple:.4f}  vs  true holding return {true_hold:.4f}  (gap widens with variance)")
```

=== code | financial-returns-worked | Returns, compounding, and factor data: worked Python model
skills: financial.returns
minutes: 10
level: core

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

=== codechallenge | financial-returns-challenge | Return measurement code challenge
skills: financial.returns
minutes: 12
level: core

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
success: The numerical result and the return measurement workflow both pass the grader.

=== case | financial-returns-case | Factor regressions: model decision
skills: financial.factor-models
minutes: 8
level: core

A team is about to report results without checking factor definitions, excess-return construction, and residual diagnostics.

step: What is the best next action?
- [x] Estimate exposures and alpha with returns and factors aligned in frequency and units.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to estimate exposures and alpha with returns and factors aligned in frequency and units.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] apparent alpha caused by omitted factors or unit mismatch
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is apparent alpha caused by omitted factors or unit mismatch.

=== match | financial-returns-match | Factor regressions: evidence map
skills: financial.factor-models
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Estimate exposures and alpha with returns and factors aligned in frequency and units.
Diagnostic evidence => factor definitions, excess-return construction, and residual diagnostics
Failure to guard against => apparent alpha caused by omitted factors or unit mismatch
