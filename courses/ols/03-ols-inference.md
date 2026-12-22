---
course: ols
module: ols-inference
title: 3 · Inference
summary: Standard errors, t-statistics, confidence intervals — and how they shrink with n.
---

=== read | ols-inference-01 | From estimate to uncertainty
skills: ols.t-inference
minutes: 6
level: core
heading: How sure are we?

An estimate β̂₁ is useless without a sense of its uncertainty. The **standard error** measures that; the **t-statistic** (β̂ ⁄ SE) tests whether the true coefficient is zero; the **95% confidence interval** is roughly β̂ ± 2·SE.

::: callout Key idea.
Precision improves with the square root of the sample size: SE shrinks like 1⁄√n. Four times the data ⇒ half the standard error.
:::

=== code | ols-inference-02 | Read the inference
skills: ols.gauss-markov
minutes: 10
level: core

The summary's coef / std err / t / P>|t| / [0.025 0.975] columns are exact statsmodels inference.

```python
import numpy as np, statsmodels.api as sm
rng = np.random.default_rng(0); n = 120
x = rng.normal(0, 1, n)
y = 1 + 2 * x + rng.normal(0, 1.5, n)
res = sm.OLS(y, sm.add_constant(x)).fit()
print(res.summary().tables[1])
print("\nslope:", round(float(res.params[1]), 3),
      "| SE:", round(float(res.bse[1]), 3),
      "| 95% CI:", np.round(res.conf_int()[1], 3))
```

=== interactive | ols-inference-03 | More data, more certainty
skills: ols.t-inference
minutes: 8
level: core
param: n | Sample size n | 20 to 2000 by 20 | 100
param: noise | Noise σ | 0.3 to 3 by 0.1 | 1.5

Increase n and watch the 95% interval for the slope tighten around the truth (2.0).

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0); n = {{n}}; sd = {{noise}}
x = rng.normal(0, 1, n)
y = 1 + 2 * x + rng.normal(0, sd, n)
res = sm.OLS(y, sm.add_constant(x)).fit()
lo, hi = res.conf_int()[1]
b = res.params[1]
plt.figure(figsize=(6, 3.7))
plt.errorbar([0], [b], yerr=[[b - lo], [hi - b]], fmt="o", color="#da9100", capsize=8, lw=2)
plt.axhline(2, color="#af983f", ls="--", lw=1)
plt.ylim(0, 4); plt.xlim(-1, 1); plt.xticks([])
plt.ylabel("beta1 estimate  ±95% CI")
plt.title(f"n={n}   SE={res.bse[1]:.3f}")
```

=== quiz | ols-inference-04 | Check
skills: ols.gauss-markov
minutes: 5
level: core

To halve a coefficient's standard error, you should multiply the sample size by about…

- [ ] 2
- [x] 4
- [ ] the same
- [ ] 10

hint: SE ∝ 1⁄√n.
explain: Because SE shrinks like 1⁄√n, you need 4× the data to halve it.

=== numeric | ols-inference-05 | What does 'explained' mean?
skills: ols.t-inference
minutes: 5
level: core

The inference summary reports R² = 0.36. What percent of the *in-sample* variance in y does the model account for? Enter a number, no % sign.

answer: 36
tol: 0.5
unit: %
hint: R² is already a fraction of variance — just convert 0.36 to a percent.
explain: 36%. This defuses the word **'explained'**: R² literally equals the fraction of *sample* variance reproduced in this sample — 'explained' here is statistical bookkeeping, not a causal claim. The tempting move is to hear 'explains 36% of y' as 'causes 36% of y'; that fails because R² is silent about bias. Boundary: 36% explained is fully compatible with a biased slope, and 99% is compatible with a hopelessly confounded one.

=== numeric | ols-inference-06 | How much data to halve the SE?
skills: ols.gauss-markov
minutes: 5
level: core

You saw SE shrink like 1⁄√n. Starting from a sample of n = 250, by what factor must you multiply n to **halve** the slope's standard error? Enter the factor (a plain number).

answer: 4
tol: 0.1
hint: SE ∝ 1⁄√n, so halving SE means doubling √n. What does that do to n itself?
explain: This catches the **linear-precision trap** — assuming twice the data halves the SE. Because SE ∝ 1⁄√n, halving the SE requires doubling √n, which means multiplying n by 2² = 4. So n goes 250 → 1000. Boundary: the √n law makes precision expensive — each further halving of the SE costs another 4× in data, which is why huge samples buy ever less extra certainty.
