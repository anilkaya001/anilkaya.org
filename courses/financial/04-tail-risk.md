---
course: financial
module: tail-risk
title: 4 · VaR and Expected Shortfall
summary: Quantify both a tail threshold and the severity beyond it.
---

=== read | financial-tail-risk-guide | VaR and Expected Shortfall: research guide
skills: financial.value-at-risk, financial.expected-shortfall
minutes: 7
level: applied
heading: VaR and Expected Shortfall

::: lead
Quantify both a tail threshold and the severity beyond it.
:::

Risk measures require a horizon and probability; exception coverage and clustering test whether forecasts work sequentially.

::: callout Workflow.
State horizon and tail probability and estimate the corresponding loss quantile.
:::

**Diagnostic:** Inspect coverage rate, distributional assumption, and rolling exceptions. The main failure to avoid is a VaR number without a horizon, probability, or validation.

=== interactive | financial-tail-risk-lab | Value at Risk intuition lab
skills: financial.value-at-risk
minutes: 6
level: applied
param: p | Tail probability p | 0.01 to 0.1 by 0.01 | 0.05
param: df | t tail heaviness (df ν) | 3 to 30 by 1 | 5

Lower the tail probability p or the t degrees of freedom ν: the empirical VaR and ES pull apart and the fat-tailed model dwarfs the normal VaR — the severity a quantile alone hides.

```python
import numpy as np, matplotlib.pyplot as plt
from scipy import stats
rng = np.random.default_rng(0)
n = 40000; p = {{p}}; df = {{df}}; sig = 0.01
scale = sig / np.sqrt(df / (df - 2))                    # unit-variance Student-t
loss_t = -scale * stats.t.rvs(df, size=n, random_state=rng)   # loss = -return
loss_n = -sig * rng.normal(0, 1, n)
def var_es(L):
    v = np.quantile(L, 1 - p)                           # VaR: loss exceeded w.p. p
    return v, L[L >= v].mean()                           # ES: mean loss beyond VaR
vt, et = var_es(loss_t); vn, en = var_es(loss_n)
plt.figure(figsize=(6.9, 3.9))
plt.hist(loss_t, bins=140, density=True, color="#da9100", alpha=.6, label=f"t({df}) losses")
plt.axvline(vt, color="#b30000", lw=2, label=f"VaR={vt:.3f}")
plt.axvline(et, color="k", lw=2, ls="--", label=f"ES={et:.3f}")
plt.axvline(vn, color="#5a7d9a", lw=1.5, ls=":", label=f"normal VaR={vn:.3f}")
plt.xlim(np.quantile(loss_t, 0.002), np.quantile(loss_t, 0.998))
plt.xlabel("loss"); plt.title(f"Tail risk at p={p:.2f}   (ES > VaR)"); plt.legend()
print(f"Student-t({df}):  VaR={vt:.4f}   ES={et:.4f}")
print(f"Normal:        VaR={vn:.4f}   ES={en:.4f}   ->  normal understates the tail")
```

=== code | financial-tail-risk-worked | VaR and Expected Shortfall: worked Python model
skills: financial.value-at-risk
minutes: 10
level: applied

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
omega, alpha, beta = 0.04, 0.10, 0.84
shock2 = 2.25
variance = 1.0
path = []
for horizon in range(12):
    variance = omega + alpha*shock2 + beta*variance
    path.append(variance)
    shock2 = variance
print("Variance path:", np.round(path, 3))
print(f"Persistence alpha+beta: {alpha+beta:.2f}")
```

=== codechallenge | financial-tail-risk-challenge | Value at Risk code challenge
skills: financial.value-at-risk
minutes: 12
level: applied

Calculate the next conditional variance and the persistence of this GARCH(1,1) model.

```python starter
omega, alpha, beta = 0.03, 0.12, 0.82
last_shock2, last_variance = 1.8, 0.9
next_variance = ...
persistence = ...
```

```python tests
assert abs(next_variance-(omega+alpha*last_shock2+beta*last_variance)) < 1e-10
assert abs(persistence-(alpha+beta)) < 1e-10
assert next_variance > 0
print("grader: variance forecast and persistence are correct")
```

hint: Use omega + alpha times the squared shock + beta times lagged variance.
hint: Persistence is alpha + beta.
success: The numerical result and the value at risk workflow both pass the grader.

=== case | financial-tail-risk-case | Expected Shortfall: model decision
skills: financial.expected-shortfall
minutes: 8
level: applied

A team is about to report results without checking tail sample size and joint VaR-ES behavior.

step: What is the best next action?
- [x] Average losses beyond the VaR threshold and evaluate tail-model sensitivity.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to average losses beyond the VaR threshold and evaluate tail-model sensitivity.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] tail severity hidden by a quantile-only risk measure
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is tail severity hidden by a quantile-only risk measure.

=== match | financial-tail-risk-match | Expected Shortfall: evidence map
skills: financial.expected-shortfall
minutes: 7
level: applied

Match each research role to the course-specific evidence.

Good practice => Average losses beyond the VaR threshold and evaluate tail-model sensitivity.
Diagnostic evidence => tail sample size and joint VaR-ES behavior
Failure to guard against => tail severity hidden by a quantile-only risk measure

=== quiz | financial-tail-risk-checkpoint | VaR and Expected Shortfall checkpoint
skills: financial.value-at-risk, financial.expected-shortfall
minutes: 6
level: applied
variant: financial-tail-risk-checkpoint-v1

Which action makes the value at risk analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] State horizon and tail probability and estimate the corresponding loss quantile.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and coverage rate, distributional assumption, and rolling exceptions.
explain: State horizon and tail probability and estimate the corresponding loss quantile.
