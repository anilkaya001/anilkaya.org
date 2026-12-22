---
course: gmm
module: gmm-efficient
title: 4 · Efficient (two-step) GMM
summary: Among all weighting matrices, the inverse of the moment covariance gives the smallest variance. Two-step GMM estimates it from a first pass and re-optimizes.
---

=== read | gmm-efficient-01 | The optimal weighting matrix
skills: gmm.gmm-variance
minutes: 6
level: advanced
heading: Which W is best?

When over-identified, different weighting matrices W give different (all consistent) estimates — but with different *precision*. Hansen's theorem pins down the best one. Let S be the covariance matrix of the (scaled) sample moments:

$$
\begin{aligned} & S = \Var(\sqrt{n} \cdot \bar g(\theta)) = \E[\,g \cdot g'\,] \\ & (\text{at the true } \theta, \text{ when } \E[g] = 0) \end{aligned}
$$

The **efficient** (minimum-variance) GMM estimator uses

$$
W^* = S^{-1}
$$

Intuitively, S⁻¹ *downweights noisy moments and upweights precise ones*, and accounts for correlation between moments. Any other W yields a larger asymptotic variance. With W = S⁻¹, the estimator's variance simplifies to (G′S⁻¹G)⁻¹/n, where G is the Jacobian of the moments.

::: callout Key idea.
Efficiency is about the *weighting*, not the moments. Same moment conditions, smarter W = S⁻¹ → tighter standard errors. This is also the W that makes the J-statistic χ²-distributed (Module 3).
:::

=== read | gmm-efficient-02 | The chicken-and-egg, solved in two steps
skills: gmm.gmm-variance
minutes: 6
level: advanced
heading: Why two steps?

There's a circularity: S depends on the residuals, which depend on θ̂, which depends on W = S⁻¹. The standard fix is **two-step (feasible) GMM**:

- **Step 1.** Pick a simple, consistent-but-inefficient W — commonly W = (Z′Z/n)⁻¹ or the identity. Minimize ḡ′Wḡ to get a preliminary θ̂₍₁₎. It's not efficient, but it's consistent — good enough to estimate S.
- **Step 2.** Use the step-1 residuals ê = y − Xθ̂₍₁₎ to form Ŝ = (1/n)Σ êᵢ² zᵢzᵢ′, set W = Ŝ⁻¹, and minimize again to get the efficient θ̂₍₂₎.

You can iterate further (re-estimate S from step-2 residuals, repeat) until convergence — **iterated GMM** — but two steps already deliver the asymptotic efficiency gain.

Notice Ŝ uses each observation's squared residual: it is automatically **heteroskedasticity-robust**. That's a built-in bonus of efficient GMM — the standard errors don't assume constant error variance.

::: callout In statsmodels.
`LinearIVGMM(...).fit()` performs two-step efficient GMM by default; the resulting `bse` are the efficient, robust standard errors and `jval` is the corresponding J-statistic.
:::

=== code | gmm-efficient-03 | One-step vs two-step: the efficiency gain
skills: gmm.gmm-variance
minutes: 10
level: advanced

A small Monte Carlo: for each simulated dataset, estimate the slope with the inefficient W=(Z′Z/n)⁻¹ (one-step) and with the efficient W=Ŝ⁻¹ (two-step). Deliberate heteroskedasticity makes the gap visible — the two-step standard deviation of estimates is smaller.

```python
import numpy as np
from scipy.optimize import minimize
rng = np.random.default_rng(0)

def gbar(b, X, Z, y):
    e = y - X@b
    return (Z * e[:,None]).mean(0)
def obj(b, W, X, Z, y):
    g = gbar(b, X, Z, y); return float(g @ W @ g)

b_one, b_two = [], []
for rep in range(150):
    n = 400
    Zc = rng.normal(0,1,(n,3)); conf = rng.normal(0,1,n)
    x = Zc @ np.array([0.7,0.5,0.4]) + conf + rng.normal(0,1,n)
    # heteroskedastic error: spread grows with |z1|
    scale = 0.5 + np.abs(Zc[:,0])
    eps = conf + scale*rng.normal(0,1,n)
    y = 1 + 2*x + eps
    X = np.column_stack([np.ones(n), x]); Z = np.column_stack([np.ones(n), Zc])
    b0 = np.linalg.lstsq(X, y, rcond=None)[0]
    W1 = np.linalg.inv((Z.T@Z)/n)
    b1 = minimize(obj, b0, args=(W1,X,Z,y)).x
    e = y - X@b1
    S = (Z*e[:,None]).T @ (Z*e[:,None]) / n
    b2 = minimize(obj, b1, args=(np.linalg.inv(S),X,Z,y)).x
    b_one.append(b1[1]); b_two.append(b2[1])

b_one = np.array(b_one); b_two = np.array(b_two)
print(f'one-step  slope: mean={b_one.mean():.3f}  sd={b_one.std():.4f}')
print(f'two-step  slope: mean={b_two.mean():.3f}  sd={b_two.std():.4f}  (smaller sd = more efficient)')
print(f'efficiency gain: sd reduced by {100*(1-b_two.std()/b_one.std()):.1f}%')
```

=== interactive | gmm-efficient-04 | Number of (valid) instruments → efficiency
skills: gmm.gmm-variance
minutes: 8
level: advanced
param: ninstr | # instruments used | 1 to 5 by 1 | 1

Adding valid, relevant instruments adds moment conditions and tightens efficient GMM. Slide the count of instruments used; the efficient two-step slope SE in the title shrinks as you add information. (All instruments here are valid, so consistency is preserved throughout.)

```python
import numpy as np, matplotlib.pyplot as plt
from statsmodels.sandbox.regression.gmm import LinearIVGMM
rng = np.random.default_rng(0)
n = 700
k = int({{ninstr}})
coef = np.array([0.6,0.55,0.5,0.45,0.4])
Zc = rng.normal(0,1,(n,5))
conf = rng.normal(0,1,n)
x = Zc @ coef + conf + rng.normal(0,1,n)
eps = conf + rng.normal(0,1,n)
y = 1 + 2*x + eps
X = np.column_stack([np.ones(n), x])
Z = np.column_stack([np.ones(n), Zc[:, :k]])   # use first k instruments
m = LinearIVGMM(y, X, Z).fit()
b1, se1 = m.params[1], m.bse[1]
plt.figure(figsize=(6,3.7))
plt.bar(['β1 estimate'], [b1], yerr=[1.96*se1], color='#da9100',
        ecolor='#6f6b57', capsize=8, width=0.5)
plt.axhline(2.0, color='#af983f', ls='--', lw=1.5, label='true β1=2')
plt.ylim(1.4, 2.6); plt.legend(fontsize=8)
plt.title(f'{k} instrument(s)  →  efficient β1={b1:.3f}  SE={se1:.3f}')
```

=== quiz | gmm-efficient-05 | Check: the efficient weighting matrix
skills: gmm.gmm-variance
minutes: 5
level: advanced

In efficient GMM, the optimal weighting matrix W\* equals:

- [ ] the identity matrix
- [ ] (Z′Z)⁻¹, the first-step choice
- [x] S⁻¹, the inverse of the moment covariance matrix
- [ ] the Jacobian G of the moment function

hint: It downweights noisy moments and upweights precise ones — that's an inverse-variance idea.
explain: Hansen's result: W\* = S⁻¹ where S = Var(√n·ḡ). This inverse-variance weighting yields the minimum-variance (efficient) GMM estimator and makes the J-statistic χ².

=== quiz | gmm-efficient-06 | Check: why two steps?
skills: gmm.gmm-variance
minutes: 5
level: advanced

Two-step GMM is needed because:

- [ ] the first step is biased and the second removes the bias
- [x] the efficient W = S⁻¹ depends on residuals, so we first get a consistent estimate to compute S, then re-optimize
- [ ] scipy cannot minimize the objective in one pass
- [ ] the J-test requires exactly two estimations

hint: Both steps are consistent; only the variance differs. The issue is that S is unknown.
explain: The efficient weight S⁻¹ depends on the unknown θ through the residuals. Step 1 gives a consistent (if inefficient) θ̂ to estimate S; step 2 plugs in Ŝ⁻¹ for the efficiency gain. Both steps are consistent — step 2 is just more precise.

=== quiz | gmm-efficient-07 | Check: a hidden bonus
skills: gmm.gmm-variance
minutes: 5
level: advanced

Because the efficient weighting matrix is built from Ŝ = (1/n)Σ êᵢ²zᵢzᵢ′, two-step GMM standard errors are automatically:

- [ ] biased toward zero
- [x] robust to heteroskedasticity
- [ ] identical to OLS standard errors
- [ ] invalid unless errors are normal

hint: Each observation contributes its own squared residual êᵢ² — no constant-variance assumption is imposed.
explain: Ŝ uses individual squared residuals, so it does not assume a constant error variance. Efficient two-step GMM therefore delivers heteroskedasticity-robust standard errors for free.

=== truefalse | gmm-efficient-08 | Is more instruments always better?
skills: gmm.gmm-variance
minutes: 3
level: advanced

In efficient two-step GMM, **adding more instruments always improves** the estimator, because more moment conditions can only add information.

answer: false
hint: The interactive showed SEs shrinking as you added VALID instruments — but what was special about every instrument in that demo?
explain: **The more-instruments-is-always-better trap, re-planted from the J-test.** Adding instruments only helps when they are *valid and relevant*; piling on weak or many instruments inflates **finite-sample bias** (the two-step estimator drifts toward the biased OLS estimate) and makes the estimated weight matrix Ŝ noisy and the J-test under-sized. The seductive 'more information can't hurt' reasoning is an *asymptotic, all-valid* statement. **Boundary:** the efficiency module's slider tightened SEs precisely because *every* instrument there was valid; in practice the marginal instrument is the one whose validity you're least sure of, so it can do net harm.
