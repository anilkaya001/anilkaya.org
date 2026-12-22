---
course: var
module: var-from-ar1-to-var
title: 1 · From AR(1) to VAR (joint dynamics)
summary: How stacking several AR equations into one system lets each variable depend on the lagged values of all the others.
---

=== read | var-from-ar1-to-var-01 | One series at a time: AR(1)
skills: var.var-stationarity
minutes: 6
level: advanced
heading: Recap: the AR(1) model

A single time series *y* follows an **autoregression of order 1** when today's value is a constant plus a fraction of yesterday's value plus noise:

$$
y_t = c + \phi\cdot y_{t-1} + \varepsilon_t
$$

The coefficient `φ` is the *persistence*: if φ = 0.8, a shock today still leaves 0.8 of itself tomorrow, 0.64 the day after, and so on, decaying geometrically. The series is **stationary** (it doesn't wander off to infinity) precisely when `|φ| < 1`.

## The problem AR(1) ignores

Real economic variables move *together*. Interest rates respond to inflation; inflation responds to past output; output responds to past rates. An AR(1) on inflation alone pretends inflation only listens to its own past — it is deaf to everything else. We need a model where each variable can depend on the recent past of *every* variable.

::: callout Key idea.
A VAR is just several AR equations estimated jointly, where the right-hand side of *every* equation contains the lags of *every* variable in the system.
:::

=== read | var-from-ar1-to-var-02 | Stacking equations into a VAR(1)
skills: var.var-lag-selection
minutes: 6
level: advanced
heading: The VAR(1) system

Take two series, `y1` and `y2`. A VAR(1) writes one equation for each:

$$
y1_t = c_1 + a_{11}\cdot y1_{t-1} + a_{12}\cdot y2_{t-1} + \varepsilon 1_t
$$

$$
y2_t = c_2 + a_{21}\cdot y1_{t-1} + a_{22}\cdot y2_{t-1} + \varepsilon 2_t
$$

Collect the variables into a vector `Yₜ = (y1ₜ, y2ₜ)′` and the coefficients into a 2×2 matrix **A**. The whole system becomes one compact line:

$$
Y_t = c + A\cdot Y_{t-1} + \varepsilon_t
$$

The matrix entries have crisp meanings:

- **Diagonal** `a₁₁, a₂₂` — each variable's own *persistence* (like φ in AR(1)).
- **Off-diagonal** `a₁₂, a₂₁` — the *spillover* from one variable's past into the other's present. These are exactly what a single-equation AR throws away.

## When is a VAR stable?

The univariate rule `|φ| < 1` generalizes: a VAR(1) is stationary when every **eigenvalue of A** has modulus less than 1. The eigenvalues are the multivariate analogue of φ — they govern how shocks decay through the coupled system.

::: callout Key idea.
Diagonal = memory of yourself; off-diagonal = how you push the other variable around. Stability is governed by the eigenvalues of **A**, not the individual entries.
:::

=== code | var-from-ar1-to-var-03 | Simulate and recover a VAR(1)
skills: var.var-stationarity
minutes: 10
level: advanced

We build data from a known 2×2 matrix A, then let statsmodels recover it. Compare the printed coefficients to the true A.

```python
import numpy as np, pandas as pd
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)

# True coefficient matrix: strong own-persistence, modest spillovers
A = np.array([[0.6, 0.2],
              [0.1, 0.5]])
print('eigenvalues |.| =', np.round(np.abs(np.linalg.eigvals(A)), 3), '(all < 1 => stable)')

n = 1000
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + rng.normal(0, 1, 2)

df = pd.DataFrame(Y, columns=['y1', 'y2'])
res = VAR(df).fit(maxlags=1)

print('\nTrue A:\n', A)
print('\nEstimated A (res.coefs[0]):\n', np.round(res.coefs[0], 3))
print('\nFull readable summary:')
print(res.summary())
```

=== interactive | var-from-ar1-to-var-04 | Watch the two series co-move
skills: var.var-lag-selection
minutes: 8
level: advanced
param: a11 | y1 persistence a₁₁ | 0 to 0.95 by 0.05 | 0.6
param: a22 | y2 persistence a₂₂ | 0 to 0.95 by 0.05 | 0.5
param: a21 | spillover y1→y2 (a₂₁) | −0.6 to 0.6 by 0.05 | 0.1

Push up the spillover a₂₁ and see how a wiggle in y1 starts dragging y2 along. Keep diagonals < 1 for stability.

```python
import numpy as np, matplotlib.pyplot as plt
rng = np.random.default_rng(0)
A = np.array([[{{a11}}, 0.2],
              [{{a21}}, {{a22}}]])
ev = np.max(np.abs(np.linalg.eigvals(A)))
n = 300
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + rng.normal(0, 1, 2)
plt.figure(figsize=(6,3.7))
plt.plot(Y[:,0], color='#da9100', lw=1.3, label='y1')
plt.plot(Y[:,1], color='#6f6b57', lw=1.3, label='y2')
plt.legend(loc='upper right', fontsize=8)
stab = 'STABLE' if ev < 1 else 'EXPLOSIVE'
plt.title(f'max|eigenvalue| = {ev:.2f}  ->  {stab}')
```

=== quiz | var-from-ar1-to-var-05 | Check: what makes it a VAR?
skills: var.var-stationarity
minutes: 5
level: advanced

In the VAR(1) matrix A, what does a non-zero off-diagonal entry a₁₂ represent?

- [ ] The persistence of y1 (how much of its own past it keeps)
- [x] The effect of last period's y2 on this period's y1
- [ ] The contemporaneous correlation of the two error terms
- [ ] The long-run mean of y1

hint: Read off the first equation: y1ₜ = c₁ + a₁₁·y1ₜ₋₁ + a₁₂·y2ₜ₋₁ + ε1ₜ.
explain: a₁₂ multiplies the lagged value of the OTHER variable (y2ₜ₋₁) in the equation for y1, so it is the cross-variable spillover; own-persistence lives on the diagonal.

=== quiz | var-from-ar1-to-var-06 | Check: stability
skills: var.var-lag-selection
minutes: 5
level: advanced

A VAR(1) is stationary (stable) when…

- [ ] every entry of A is less than 1 in absolute value
- [ ] the determinant of A is positive
- [x] every eigenvalue of A has modulus less than 1
- [ ] the off-diagonal entries are zero

hint: It is the multivariate version of the AR(1) rule |φ| < 1.
explain: Stationarity depends on the eigenvalues of A, not the raw entries — a matrix with large entries can still be stable, and one with small entries can be explosive.

=== numeric | var-from-ar1-to-var-07 | Does the spillover die out?
skills: var.var-stationarity
minutes: 5
level: advanced

A shock δ = 1 hits y1 at time 0 in a stable VAR(1) with coefficient matrix A. The horizon-2 response of the system is A²·δ. If A = [[0.5, 0.4],[0.0, 0.5]], enter the horizon-2 response of **y1** (first component of A²·δ, where δ = (1, 0)′), to two decimals.

answer: 0.25
tol: 0.02
hint: δ = (1,0)′, so you only need the (1,1) entry of A². For this upper-triangular A that is just 0.5².
explain: **The 'spillover never fades' trap.** The horizon-h response is Aʰ·δ; here A²·δ has first component (0.5² + 0.4·0) = 0.25, down from 0.5 at horizon 1 and heading to 0. Because A is stable (both eigenvalues 0.5, modulus < 1), shocks are *transitory* and decay geometrically. *Boundary:* if any eigenvalue of A had modulus ≥ 1 the series would be non-stationary and the response would not die out — stability, not the size of the raw entries, is what guarantees decay.
