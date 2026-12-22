---
course: var
module: var-irf-fevd
title: 3 · Impulse-response functions & FEVD
summary: Tracing how a one-time shock to one variable ripples through the system over time, and how to split forecast uncertainty across shocks.
---

=== read | var-irf-fevd-01 | What an impulse response answers
skills: var.impulse-responses
minutes: 6
level: advanced
heading: Impulse-response functions (IRFs)

The coefficient matrix A is hard to read directly. The **impulse-response function** turns it into a story: *if variable j gets a one-time, one-unit shock today and nothing else happens, what is the path of every variable over the next h periods?*

Mechanically, the response at horizon h is just powers of A acting on the shock. For a VAR(1) a shock `δ` hitting at time 0 produces responses `δ, A·δ, A²·δ, A³·δ, …` — the system's memory unrolling. Because A is stable, these fade to zero: shocks are *transitory*.

## Why orthogonalize?

There's a catch. The raw shocks `ε1` and `ε2` are *correlated* (that's Σ from Module 2). A 'shock to y1 alone' is then ill-defined — in the data, y1 surprises and y2 surprises arrive together. To get clean, isolated shocks we **orthogonalize** using a Cholesky factor of Σ. This imposes an ordering: the first variable can affect the second contemporaneously, but not vice-versa within the same period.

::: callout Key idea.
`orth_irfs` gives *uncorrelated* structural shocks via the Cholesky factor of Σ, but the answer depends on variable ordering. Reorder the columns and the impact responses can change.
:::

=== code | var-irf-fevd-02 | Plot the four orthogonalized IRFs
skills: var.forecast-error-variance
minutes: 10
level: advanced

We simulate CORRELATED shocks (corr 0.6) so Σ is non-diagonal and orthogonalization actually does something. orth_irfs is indexed [horizon, response variable, shock variable]; we draw all 4 paths and print the impact matrix.

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)
A = np.array([[0.6, 0.2],[0.1, 0.5]])
# Correlated structural shocks: L is a Cholesky factor of a 0.6-correlation matrix
L = np.linalg.cholesky(np.array([[1.0, 0.6],[0.6, 1.0]]))
n = 1000
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + L @ rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])
res = VAR(df).fit(maxlags=1)
print('Residual covariance Sigma (note the non-zero off-diagonal):\n', np.round(res.sigma_u, 3))

H = 12
irf = res.irf(H)
o = irf.orth_irfs   # shape (H+1, 2, 2): [horizon, response, shock]
h = np.arange(H+1)
names = ['y1','y2']
fig, ax = plt.subplots(2, 2, figsize=(6, 4.4), sharex=True)
for sh in range(2):      # which variable is shocked
    for rp in range(2):  # which variable responds
        a = ax[rp, sh]
        a.axhline(0, color='#c9c6ac', lw=.8)
        a.plot(h, o[:, rp, sh], color='#da9100', lw=1.8)
        a.set_title(f'{names[sh]} shock -> {names[rp]}', fontsize=8)
for a in ax[1]:
    a.set_xlabel('horizon')
fig.tight_layout()
print('\nImpact (h=0) matrix [response x shock]:\n', np.round(o[0], 3))
```

=== code | var-irf-fevd-03 | FEVD: who drives forecast uncertainty?
skills: var.impulse-responses
minutes: 10
level: advanced

With correlated shocks the cross-shares are meaningful. The forecast-error variance decomposition splits each variable's h-step forecast variance into shares per shock; shares sum to 1 across each row.

```python
import numpy as np, pandas as pd
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)
A = np.array([[0.6, 0.2],[0.1, 0.5]])
L = np.linalg.cholesky(np.array([[1.0, 0.6],[0.6, 1.0]]))
n = 1000
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + L @ rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])
res = VAR(df).fit(maxlags=1)

fevd = res.fevd(10)
print(fevd.summary())
# decomp[i] is the (horizons x k) table for variable i: cols = shock shares
share_y1_from_y2 = fevd.decomp[0][-1, 1]
print(f'\nAt horizon 10, share of y1 forecast variance due to the y2 shock: {share_y1_from_y2:.3f}')
```

=== interactive | var-irf-fevd-04 | Slide persistence & spillover, redraw the IRF
skills: var.forecast-error-variance
minutes: 8
level: advanced
param: a11 | y1 persistence a₁₁ | 0 to 0.9 by 0.05 | 0.6
param: a21 | spillover y1->y2 (a₂₁) | −0.6 to 0.6 by 0.05 | 0.2

Shocks are correlated (corr 0.6). This redraws the response of BOTH variables to a single orthogonalized shock in y1. More persistence (a₁₁) => slower decay; more spillover (a₂₁) => bigger hump in y2's response.

```python
import numpy as np, pandas as pd, matplotlib.pyplot as plt
from statsmodels.tsa.api import VAR
rng = np.random.default_rng(0)
A = np.array([[{{a11}}, 0.2],[{{a21}}, 0.5]])
L = np.linalg.cholesky(np.array([[1.0, 0.6],[0.6, 1.0]]))
n = 600
Y = np.zeros((n, 2))
for t in range(1, n):
    Y[t] = A @ Y[t-1] + L @ rng.normal(0, 1, 2)
df = pd.DataFrame(Y, columns=['y1','y2'])
res = VAR(df).fit(maxlags=1)
H = 12
o = res.irf(H).orth_irfs   # [horizon, response, shock]
h = np.arange(H+1)
peak_y2 = np.max(np.abs(o[:, 1, 0]))
plt.figure(figsize=(6,3.7))
plt.axhline(0, color='#c9c6ac', lw=.8)
plt.plot(h, o[:, 0, 0], color='#da9100', lw=2, label='y1 response')
plt.plot(h, o[:, 1, 0], color='#6f6b57', lw=2, label='y2 response')
plt.legend(fontsize=8); plt.xlabel('horizon')
plt.title(f'Response to a y1 shock | peak |y2 response| = {peak_y2:.2f}')
```

=== quiz | var-irf-fevd-05 | Check: ordering matters
skills: var.impulse-responses
minutes: 5
level: advanced

You compute orthogonalized IRFs, then swap the order of the two columns in your DataFrame and recompute. What can change?

- [ ] Nothing — orthogonalization is order-invariant
- [x] The contemporaneous (impact) responses, because the Cholesky ordering changes which variable can affect the other within the same period
- [ ] Only the long-run responses
- [ ] The estimated coefficient matrix A

hint: Cholesky imposes a recursive timing assumption based on column order.
explain: Orthogonalization via Cholesky assumes earlier-ordered variables can hit later ones contemporaneously but not the reverse; changing the order changes that assumption and hence the impact responses.

=== quiz | var-irf-fevd-06 | Check: reading FEVD
skills: var.forecast-error-variance
minutes: 5
level: advanced

A FEVD says that at horizon 10, 85% of y1's forecast-error variance comes from its own shock and 15% from the y2 shock. This means…

- [x] y1 is mostly driven by its own innovations at that horizon
- [ ] y2 Granger-causes y1 with p < 0.15
- [ ] the IRF of y1 to a y2 shock is exactly 0.15
- [ ] y1 and y2 are uncorrelated

hint: FEVD shares are about variance attribution, and they sum to 1 across shocks for each variable.
explain: FEVD splits a variable's forecast uncertainty into shares per shock; 85% own-share means y1's unpredictability is mostly self-generated at horizon 10, with y2 contributing only 15%.

=== quiz | var-irf-fevd-07 | Significant VAR coefficient: what does it prove?
skills: var.impulse-responses
minutes: 5
level: advanced

In your fitted reduced-form VAR, the lagged-X coefficient in the Y equation is large and highly significant, and the orthogonalized IRF of Y to an X shock is clearly non-zero. The *safest* reading is:

- [ ] X structurally causes Y — the significant coefficient settles it :: Significance is reduced-form predictive content, not proof of a structural mechanism.
- [x] Past X carries predictive information about Y; calling it a structural effect needs an imposed identification (the ordering)
- [ ] Reordering the Cholesky variables would leave the impact responses unchanged :: Reordering changes which variable can hit the other contemporaneously, so impact responses do change.
- [ ] The IRF is structural automatically because it came from orth_irfs :: orth_irfs imposes an ordering you chose; that choice IS the identifying assumption, it is not automatic.

hint: A reduced-form VAR is silent about structure until you impose an assumption.
explain: **The reduced-form-significance-is-structural trap.** A significant lag coefficient (or a non-zero orthogonalized IRF) is predictive precedence — exactly Granger content — not a verified structural effect. The orthogonalized IRF only looks structural because you supplied a Cholesky *ordering*; reorder the variables and the impact responses move. *Boundary:* the structural reading is valid only when the ordering's contemporaneous-causal assumption is itself defensible, which the data cannot confirm.

=== truefalse | var-irf-fevd-08 | Are IRFs structural for free?
skills: var.forecast-error-variance
minutes: 3
level: advanced

Claim: you can read **structural** impulse responses straight off a reduced-form VAR with *no identifying assumption* — orth_irfs just returns them.

answer: false
hint: What did you have to choose before the Cholesky factor was even defined?
explain: **The IRFs-are-structural-for-free trap.** Orthogonalized IRFs require a Cholesky factor of Σ, and that factor depends on a variable *ordering you impose*: the earlier variable may hit the later one contemporaneously but not vice versa. Reorder the columns and the impact responses change — so the structure came from your assumption, not the data. *Boundary:* the reduced-form VAR alone pins down forecasts and correlations; turning those into structural shocks always needs an extra identifying restriction (ordering, sign restrictions, or external instruments).
