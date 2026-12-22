---
course: coint
module: unit-roots
title: 1 · Unit roots and spurious regression
summary: Distinguish persistent stochastic trends from stable relationships.
---

=== read | coint-unit-roots-guide | Unit roots and spurious regression: research guide
skills: coint.unit-roots, coint.spurious-regression
minutes: 7
level: core
heading: Unit roots and spurious regression

::: lead
Distinguish persistent stochastic trends from stable relationships.
:::

Unrelated integrated series can produce impressive t statistics and R-squared; residual persistence reveals the spurious fit.

::: callout Workflow.
Specify deterministic terms and interpret tests with their low-power limitations.
:::

**Diagnostic:** Inspect trend specification, lag length, and complementary evidence. The main failure to avoid is classifying persistence from one test statistic alone.

=== interactive | coint-unit-roots-lab | Unit-root testing intuition lab
skills: coint.unit-roots
minutes: 6
level: core
param: phi | Persistence φ | 0.5 to 1 by 0.05 | 0.95
param: n | Sample length n | 40 to 300 by 10 | 150

Regress one series on a totally unrelated one — push persistence toward 1 and watch the spurious t-stat and R-squared explode even though nothing links them.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
n = int({{n}}); phi = {{phi}}
def ar1(phi, n, rng):
    e = rng.normal(0, 1, n); y = np.zeros(n)
    for t in range(1, n):
        y[t] = phi*y[t-1] + e[t]
    return y
x = ar1(phi, n, rng)      # two INDEPENDENT series
y = ar1(phi, n, rng)      # nothing links them at all
res = sm.OLS(y, sm.add_constant(x)).fit()
tstat = res.tvalues[1]; r2 = res.rsquared
fig, ax = plt.subplots(1, 2, figsize=(7.2, 3.4))
ax[0].plot(x, color='#da9100', lw=1.2, label='x')
ax[0].plot(y, color='#4f8fba', lw=1.2, label='y')
ax[0].legend(fontsize=8); ax[0].set_title('Two INDEPENDENT series')
ax[1].scatter(x, y, s=10, color='#8888aa', alpha=0.5)
xs = np.linspace(x.min(), x.max(), 50)
ax[1].plot(xs, res.params[0] + res.params[1]*xs, color='#c0392b', lw=2)
ax[1].set_title(f'|t|={abs(tstat):.1f}   R2={r2:.2f}')
plt.tight_layout()
print(f'phi={phi:.2f}  n={n}  slope t-stat={tstat:.2f}  R2={r2:.3f}')
print('These series are unrelated, so an honest |t| should exceed 2 only ~5% of the time.')
```

=== code | coint-unit-roots-worked | Unit roots and spurious regression: worked Python model
skills: coint.unit-roots
minutes: 10
level: core

Run the reproducible example, then change one assumption and compare the output.

```python
import numpy as np
rng = np.random.default_rng(7)
phi = 0.72
y = np.zeros(160)
for t in range(1, len(y)):
    y[t] = phi*y[t-1] + rng.normal(scale=0.8)
X, target = y[:-1, None], y[1:]
phi_hat = np.linalg.lstsq(X, target, rcond=None)[0][0]
forecast = phi_hat*y[-1]
print(f"Estimated persistence: {phi_hat:.3f}")
print(f"One-step forecast: {forecast:.3f}")
```

=== codechallenge | coint-unit-roots-challenge | Unit-root testing code challenge
skills: coint.unit-roots
minutes: 12
level: core

Estimate an AR(1) coefficient by least squares and store the final one-step forecast.

```python starter
import numpy as np
y = np.array([0.2, 0.4, 0.1, 0.5, 0.7, 0.6])
phi_hat = ...
forecast = ...
```

```python tests
expected = np.linalg.lstsq(y[:-1, None], y[1:], rcond=None)[0][0]
assert np.isclose(phi_hat, expected)
assert np.isclose(forecast, expected*y[-1])
print("grader: AR estimate and forecast are correct")
```

hint: Regress y[1:] on y[:-1] without an intercept.
hint: The one-step forecast is phi_hat times the last observation.
success: The numerical result and the unit-root testing workflow both pass the grader.

=== case | coint-unit-roots-case | Spurious regression: model decision
skills: coint.spurious-regression
minutes: 8
level: core

A team is about to report results without checking residual persistence and integration orders.

step: What is the best next action?
- [x] Treat high R-squared among unrelated persistent levels as a warning.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to treat high R-squared among unrelated persistent levels as a warning.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] significant level regressions created by shared stochastic trends
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is significant level regressions created by shared stochastic trends.

=== match | coint-unit-roots-match | Spurious regression: evidence map
skills: coint.spurious-regression
minutes: 7
level: core

Match each research role to the course-specific evidence.

Good practice => Treat high R-squared among unrelated persistent levels as a warning.
Diagnostic evidence => residual persistence and integration orders
Failure to guard against => significant level regressions created by shared stochastic trends
