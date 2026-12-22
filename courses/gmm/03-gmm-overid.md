---
course: gmm
module: gmm-overid
title: 3 · Over-identification & the J-test
summary: Extra instruments give extra moment conditions. They can't all be satisfied at once — and that leftover disagreement becomes a test of whether your instruments are valid.
---

=== read | gmm-overid-01 | More instruments than you need
skills: gmm.efficient-weighting
minutes: 6
level: advanced
heading: The over-identified case

Now suppose you have **two** instruments z₁, z₂ for a single endogenous x (plus a constant). You have m = 3 moment conditions but only k = 2 parameters. The system

$$
Z'(y - X\beta) = 0
$$

has more equations than unknowns. In a finite sample there is generally *no* β that satisfies all three exactly — the extra instrument provides an independent check on the others.

GMM resolves the conflict by minimizing the weighted objective ḡ(β)′Wḡ(β). The minimizer makes the moments collectively small but leaves a nonzero *residual* ḡ(β̂). That leftover is informative:

- If all instruments are **valid** (truly E[zⱼ·ε] = 0), the leftover is just sampling noise and should be *small*.
- If some instrument is **invalid** (correlated with ε), the moments fundamentally disagree and the leftover is *large*.

::: callout Key idea.
Over-identification is a gift: the surplus moments let the data tell you whether your identifying assumptions hold. Just-identified models can't be tested this way — they always fit their own moments perfectly.
:::

=== read | gmm-overid-02 | Hansen's J-statistic
skills: gmm.j-test
minutes: 6
level: advanced
heading: Turning leftover moments into a test

Evaluate the GMM objective at the optimum, using the *efficient* weighting matrix W = Ŝ⁻¹ (the inverse of the moment covariance — more on Ŝ in Module 4). Scaled by n, this is **Hansen's J-statistic**:

$$
J = n \cdot \bar g(\hat\beta)'\, \hat S^{-1}\, \bar g(\hat\beta)
$$

Under the null hypothesis that *all* moment conditions are valid, J has a chi-squared distribution:

$$
J \sim \chi^2(m - k)
$$

The degrees of freedom equal the number of **over-identifying restrictions**: m moments minus k parameters. With 3 instruments (including the constant) and 2 parameters, df = 1 — one surplus moment, one testable restriction.

## Reading the result

- **Small J, large p-value:** fail to reject. The instruments are mutually consistent — no evidence of invalidity.
- **Large J, small p-value:** reject. At least one moment condition is violated — an instrument is likely endogenous (or the model is misspecified).

::: callout Careful.
The J-test is a *joint* test. Rejection says "something is wrong with the set" — it does not tell you *which* instrument is the culprit. And it can only test the surplus restrictions; if df = 0 the test is empty.
:::

=== code | gmm-overid-03 | Compute the J-statistic by hand
skills: gmm.efficient-weighting
minutes: 10
level: advanced

Here Z = [constant, z1, z2, z3] gives m = 4 moments and k = 2 parameters, so df = 2. We do one-step GMM with W = (Z′Z/n)⁻¹, form S from the residuals, re-optimize with Ŝ⁻¹, then read J = n·ḡ′Ŝ⁻¹ḡ. All instruments are valid, so J is small and we do NOT reject.

```python
import numpy as np
from scipy.optimize import minimize
from scipy import stats
rng = np.random.default_rng(0)
n = 600

Zc = rng.normal(0,1,(n,3))             # 3 candidate instruments
conf = rng.normal(0,1,n)
x = Zc @ np.array([0.7,0.5,0.4]) + conf + rng.normal(0,1,n)
eps = conf + rng.normal(0,1,n)         # all z's independent of eps -> valid
y = 1 + 2*x + eps

X = np.column_stack([np.ones(n), x])
Z = np.column_stack([np.ones(n), Zc])  # m = 4 moments, k = 2 params -> df = 2

def gbar(b):
    e = y - X@b
    return (Z * e[:,None]).mean(0)
def obj(b, W):
    g = gbar(b); return float(g @ W @ g)

b0 = np.linalg.lstsq(X, y, rcond=None)[0]
W1 = np.linalg.inv((Z.T@Z)/n)
b1 = minimize(obj, b0, args=(W1,)).x        # step 1

e = y - X@b1
S = (Z * e[:,None]).T @ (Z * e[:,None]) / n # moment covariance
W2 = np.linalg.inv(S)
b2 = minimize(obj, b1, args=(W2,)).x        # step 2 (efficient)

J = n * obj(b2, W2)
df = Z.shape[1] - X.shape[1]
pval = stats.chi2.sf(J, df)
print(f'GMM slope     = {b2[1]:.3f}  (true 2.0)')
print(f'J-statistic   = {J:.3f}   df = {df}')
print(f'p-value       = {pval:.3f}  ->  {"REJECT" if pval<0.05 else "do NOT reject"} validity')
```

=== code | gmm-overid-04 | statsmodels reports jval for you
skills: gmm.j-test
minutes: 10
level: advanced

LinearIVGMM exposes results.jval directly. We compare a clean setup (valid instruments) with a contaminated one where z2 is deliberately correlated with the error. Watch jval and the p-value jump when an instrument goes bad.

```python
import numpy as np
from statsmodels.sandbox.regression.gmm import LinearIVGMM
from scipy import stats

def run(bad):
    rng = np.random.default_rng(0)
    n = 600
    z1 = rng.normal(0,1,n); z2 = rng.normal(0,1,n); z3 = rng.normal(0,1,n)
    conf = rng.normal(0,1,n)
    x = 0.7*z1 + 0.5*z2 + 0.4*z3 + conf + rng.normal(0,1,n)
    eps = conf + rng.normal(0,1,n)
    if bad:
        eps = eps + 1.2*z2          # z2 now correlated with error -> INVALID
    y = 1 + 2*x + eps
    X = np.column_stack([np.ones(n), x])
    Z = np.column_stack([np.ones(n), z1, z2, z3])
    m = LinearIVGMM(y, X, Z).fit()
    df = Z.shape[1] - X.shape[1]
    p = stats.chi2.sf(m.jval, df)
    return m.params[1], m.jval, df, p

for label, bad in [('valid instruments', False), ('z2 INVALID', True)]:
    b1, J, df, p = run(bad)
    print(f'{label:18s}  slope={b1:5.2f}  jval={J:7.2f}  df={df}  p={p:.4f}  -> {"REJECT" if p<0.05 else "ok"}')
```

=== interactive | gmm-overid-05 | Push an instrument out of validity
skills: gmm.efficient-weighting
minutes: 8
level: advanced
param: contam | z2 ↔ error contamination | 0 to 1.5 by 0.05 | 0

The 'contamination' slider injects a correlation between instrument z2 and the error ε. At 0 the instruments are valid and J stays small (high p). Crank it up and the J-statistic explodes, the p-value collapses, and the test rejects. The J and p-value are in the title.

```python
import numpy as np, matplotlib.pyplot as plt
from statsmodels.sandbox.regression.gmm import LinearIVGMM
from scipy import stats
rng = np.random.default_rng(0)
n = 600
z1 = rng.normal(0,1,n); z2 = rng.normal(0,1,n); z3 = rng.normal(0,1,n)
conf = rng.normal(0,1,n)
x = 0.7*z1 + 0.5*z2 + 0.4*z3 + conf + rng.normal(0,1,n)
eps = conf + rng.normal(0,1,n) + {{contam}}*z2
y = 1 + 2*x + eps
X = np.column_stack([np.ones(n), x])
Z = np.column_stack([np.ones(n), z1, z2, z3])
m = LinearIVGMM(y, X, Z).fit()
df = Z.shape[1] - X.shape[1]
J = m.jval; p = stats.chi2.sf(J, df)
xx = np.linspace(0, max(J*1.2, 12), 200)
plt.figure(figsize=(6,3.7))
plt.plot(xx, stats.chi2.pdf(xx, df), color='#c9c6ac', lw=2, label=f'χ²(df={df})')
plt.axvline(J, color='#da9100', lw=2.5, label=f'J={J:.1f}')
crit = stats.chi2.ppf(0.95, df)
plt.axvline(crit, color='#6f6b57', ls='--', lw=1.5, label=f'5% crit={crit:.1f}')
plt.xlabel('J'); plt.legend(fontsize=8)
plt.title(f'contam={{contam}}  →  J={J:.1f}  p={p:.3f}  ({"REJECT" if p<0.05 else "ok"})')
```

=== quiz | gmm-overid-06 | Check: degrees of freedom
skills: gmm.j-test
minutes: 5
level: advanced

You estimate a model with 4 instruments (including the constant) and 2 parameters. The J-statistic has how many degrees of freedom?

- [ ] 4
- [x] 2
- [ ] 6
- [ ] 1

hint: df = number of over-identifying restrictions = m − k.
explain: df = m − k = 4 − 2 = 2. There are two surplus moment conditions, so J ~ χ²(2) under the null that all instruments are valid.

=== quiz | gmm-overid-07 | Check: interpreting a small p-value
skills: gmm.efficient-weighting
minutes: 5
level: advanced

Your J-test returns p = 0.002. What is the right conclusion?

- [ ] All instruments are confirmed valid
- [x] Reject the null: at least one moment condition appears violated, so some instrument is likely invalid
- [ ] The model is just-identified
- [ ] The slope estimate must be biased upward

hint: A small p-value means the over-identifying restrictions are rejected.
explain: p = 0.002 rejects the joint null that all moments hold. Something in the instrument set is invalid (or the model is misspecified) — though the test does not tell you which instrument.

=== truefalse | gmm-overid-08 | Does passing the J-test prove validity?
skills: gmm.j-test
minutes: 3
level: advanced

Your Hansen J-test returns a large p-value (you fail to reject). This **proves** your moment conditions are all valid.

answer: false
hint: Think about what a non-rejection can and cannot establish — and what the test must assume to even run.
explain: **The J-test-proves-validity trap.** Failing to reject is *necessary but not sufficient*: the test has low power against small violations, it must *assume at least one valid moment* to anchor the comparison, and adding weak instruments dilutes it toward non-rejection. So a high p-value is weak evidence, never proof, of exogeneity. **Correct rule:** the J-test checks *mutual consistency* of the moments, not their joint truth. **Boundary:** a *rejection* (small p) is informative — it tells you at least one moment is invalid — but a non-rejection leaves you exactly where you started: arguing exclusion/exogeneity on theory, not on the test.

=== multi | gmm-overid-09 | What over-identification actually buys
skills: gmm.efficient-weighting
minutes: 5
level: advanced

Select all that apply. Which statements about an **over-identified** GMM model (m > k, all reasoning about valid vs invalid moments) are TRUE?

- [x] Over-identification is what makes the J / Hansen test possible at all
- [x] Extra moment conditions improve efficiency — but only if they are valid
- [x] A rejected J-test signals that at least one moment condition is invalid
- [x] Just-identified GMM (m = k) coincides with the IV estimator
- [ ] Adding more moment conditions always reduces finite-sample bias

hint: Four of these are textbook-true. The false one is the 'more is always better' slogan — think about what instrument proliferation does in finite samples.
explain: **The 'more moments always reduce bias' trap is the lone false choice.** Over-ID is what enables the J-test; extra *valid* moments buy efficiency; a rejected J flags an invalid moment (rethink or drop it, don't pile on more); and just-identified GMM = IV. The slogan that fails: **instrument proliferation worsens finite-sample bias** (the estimator drifts toward OLS) and weakens the J-test's power. **Boundary:** the efficiency gain holds *asymptotically* and *only for valid* moments; in finite samples each extra instrument also adds noise, so quantity is not free.
