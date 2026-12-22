---
course: forecast
module: evaluation
title: 5 · Rolling-origin forecast evaluation
summary: Judge forecasts using information that was genuinely available at each origin.
---

=== read | forecast-evaluation-guide | Rolling-origin forecast evaluation: research guide
skills: forecast.forecast-diagnostics, forecast.rolling-evaluation
minutes: 7
level: advanced
heading: Rolling-origin forecast evaluation

::: lead
Judge forecasts using information that was genuinely available at each origin.
:::

A benchmark, horizon, estimation window, and loss function must be fixed before comparing models out of sample.

::: callout Workflow.
Demand approximately innovation-like residuals and stable parameters.
:::

**Diagnostic:** Inspect residual ACF, variance shifts, and structural breaks. The main failure to avoid is a fitted model that leaves predictable information unused.

=== interactive | forecast-evaluation-lab | Forecast diagnostics intuition lab
skills: forecast.forecast-diagnostics
minutes: 6
level: advanced
param: phi | True persistence φ | 0 to 0.95 by 0.05 | 0.7
param: win | Estimation window | 30 to 120 by 10 | 80

Set the true persistence φ and the rolling estimation window. Each origin re-fits AR(1) on only its own past and forecasts one step; the bars compare its out-of-sample RMSE against the random-walk benchmark that was fixed in advance.

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0); n = 220
phi = {{phi}}
y = np.zeros(n)
for k in range(1, n):
    y[k] = phi * y[k-1] + rng.normal(0, 1)
win = int({{win}})
err_ar, err_naive = [], []
for o in range(win, n - 1):               # each origin uses only information up to o
    past = y[o-win:o]
    b = np.dot(past[:-1], past[1:]) / np.dot(past[:-1], past[:-1])  # AR(1) fit on the window
    err_ar.append(y[o+1] - b * y[o])      # 1-step AR forecast
    err_naive.append(y[o+1] - y[o])       # random-walk benchmark
rmse_ar = np.sqrt(np.mean(np.square(err_ar)))
rmse_naive = np.sqrt(np.mean(np.square(err_naive)))
plt.figure(figsize=(6, 3.7))
plt.bar(["AR(1) rolling", "naive (RW)"], [rmse_ar, rmse_naive], color=["#da9100", "#c9c6ac"])
plt.ylabel("out-of-sample RMSE")
plt.title(f"phi={phi:g}, window={win}: benchmark/model = {rmse_naive/rmse_ar:.2f}x")
print(f"rolling-origin RMSE  AR(1)={rmse_ar:.3f}  naive={rmse_naive:.3f}")
print("only each origin's past is used; benchmark, horizon and window are fixed before comparing")
```

=== code | forecast-evaluation-worked | Rolling-origin forecast evaluation: worked Python model
skills: forecast.forecast-diagnostics
minutes: 10
level: advanced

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

=== codechallenge | forecast-evaluation-challenge | Forecast diagnostics code challenge
skills: forecast.forecast-diagnostics
minutes: 12
level: advanced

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
success: The numerical result and the forecast diagnostics workflow both pass the grader.

=== case | forecast-evaluation-case | Rolling forecast evaluation: model decision
skills: forecast.rolling-evaluation
minutes: 8
level: advanced

A team is about to report results without checking time ordering, horizon, benchmark, and loss function.

step: What is the best next action?
- [x] Re-estimate using only information available at each forecast origin.
- [ ] Increase decimal precision and report immediately.
- [ ] Drop observations until the preferred coefficient appears.
explain: The defensible workflow is to re-estimate using only information available at each forecast origin.

step: Which risk should the final report address explicitly?
- [ ] Only whether the sample mean is positive.
- [x] look-ahead bias or an evaluation unrelated to the user decision
- [ ] Whether every coefficient has the same sign.
explain: The relevant failure mode is look-ahead bias or an evaluation unrelated to the user decision.

=== match | forecast-evaluation-match | Rolling forecast evaluation: evidence map
skills: forecast.rolling-evaluation
minutes: 7
level: advanced

Match each research role to the course-specific evidence.

Good practice => Re-estimate using only information available at each forecast origin.
Diagnostic evidence => time ordering, horizon, benchmark, and loss function
Failure to guard against => look-ahead bias or an evaluation unrelated to the user decision

=== quiz | forecast-evaluation-checkpoint | Rolling-origin forecast evaluation checkpoint
skills: forecast.forecast-diagnostics, forecast.rolling-evaluation
minutes: 6
level: advanced
variant: forecast-evaluation-checkpoint-v1

Which action makes the forecast diagnostics analysis most defensible?

- [ ] Rely on the headline coefficient alone.
- [x] Demand approximately innovation-like residuals and stable parameters.
- [ ] Skip diagnostics because the code executed.
- [ ] Choose the specification with the smallest p-value.

hint: Think about the workflow and residual ACF, variance shifts, and structural breaks.
explain: Demand approximately innovation-like residuals and stable parameters.
