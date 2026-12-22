---
course: iv2sls
module: iv2sls-diagnostics
title: 4 · Diagnostics
summary: First-stage F flags weak instruments; over-identification tests probe exclusion.
---

=== read | iv2sls-diagnostics-01 | Weak instruments and the first-stage F
skills: iv2sls.overidentification
minutes: 6
level: applied
heading: How strong is your instrument?

Relevance is not yes/no — it is a matter of degree. A *weak* instrument barely moves x, so `Cov(z,x)` is tiny and the IV ratio divides by near-zero. Consequences:

- 2SLS standard errors balloon — estimates become wildly imprecise.
- Worse, weak instruments reintroduce **bias toward OLS** in finite samples, and the usual SEs understate the true uncertainty.

The standard diagnostic is the **first-stage F-statistic** for the excluded instruments — from `sm.OLS(x, sm.add_constant(z)).fit().fvalue`. A common rule of thumb (Staiger–Stock):

$$
\text{first-stage } F \gtrsim 10 \;\to\; \text{instrument is “strong enough”}
$$

::: callout Key idea.
Always report the first-stage F. An F in the low single digits is a red flag: your 2SLS results may be unreliable no matter how clean the exclusion story is.
:::

=== read | iv2sls-diagnostics-02 | Over-identification: a partial check on exclusion
skills: iv2sls.overidentification
minutes: 6
level: applied
heading: When you have spare instruments

If you have *more* valid instruments than endogenous regressors, the model is **over-identified**. Each instrument gives its own estimate of β₁; if all instruments are valid, those estimates should agree (up to sampling noise). An **over-identification test** (Sargan / Hansen J) checks exactly this.

The intuition: take the 2SLS residuals and regress them on all the instruments. Under a valid set, the instruments should have *no* explanatory power for the residual, so

$$
J = n\cdot R^2 \sim \chi^2(\#\text{instruments} - \#\text{endogenous})
$$

A **small J / large p-value** is consistent with valid instruments; a small p-value says at least one instrument fails exclusion (or the model is misspecified).

::: callout Key idea.
Over-ID tests can only *reject* validity — passing is reassuring but not proof, and the test is silent in the just-identified case (one instrument, one endogenous regressor), where there is nothing to compare against.
:::

=== code | iv2sls-diagnostics-03 | Weak vs strong: F and 2SLS side by side
skills: iv2sls.overidentification
minutes: 10
level: applied

Same structure, only the instrument's strength changes. Watch the first-stage F and the 2SLS estimate/SE move together.

```python
import numpy as np, statsmodels.api as sm
from statsmodels.sandbox.regression.gmm import IV2SLS
import matplotlib.pyplot as plt
rng = np.random.default_rng(0); n=1000

def run(pi):
    u = rng.normal(0,1,n); z = rng.normal(0,1,n)
    x = pi*z + 1.0*u + rng.normal(0,1,n)
    y = 1 + 2*x + 3*u + rng.normal(0,1,n)   # true beta1 = 2
    F  = sm.OLS(x, sm.add_constant(z)).fit().fvalue
    iv = IV2SLS(y, sm.add_constant(x), sm.add_constant(z)).fit()
    return F, iv.params[1], iv.bse[1]

print(f"{'pi':>5}{'first-F':>10}{'2SLS b1':>10}{'SE':>8}")
pis=[0.05,0.1,0.3,0.8,1.5]; Fs=[]; bs=[]
for pi in pis:
    F,b,se=run(pi); Fs.append(F); bs.append(b)
    tag='  <-- weak (F<10)' if F<10 else ''
    print(f'{pi:5.2f}{F:10.1f}{b:10.2f}{se:8.2f}{tag}')

fig,ax=plt.subplots(1,2,figsize=(9,3.7))
ax[0].plot(pis,Fs,'o-',color='#da9100',lw=2); ax[0].axhline(10,color='#c9c6ac',ls='--')
ax[0].set_title('first-stage F'); ax[0].set_xlabel('pi')
ax[1].plot(pis,bs,'o-',color='#af983f',lw=2); ax[1].axhline(2,color='#c9c6ac',ls='--')
ax[1].set_title('2SLS beta1_hat'); ax[1].set_xlabel('pi')
fig.tight_layout()
```

=== interactive | iv2sls-diagnostics-04 | Weak-instrument slider
skills: iv2sls.overidentification
minutes: 8
level: applied
param: pi | Instrument strength π (z → x) | 0.02 to 1.5 by 0.02 | 0.1

Drag π. The title shows the first-stage F and the 2SLS estimate. Below ~10 the estimate jumps around and the SE explodes — the weak-instrument danger zone.

```python
import numpy as np, statsmodels.api as sm
from statsmodels.sandbox.regression.gmm import IV2SLS
import matplotlib.pyplot as plt
rng=np.random.default_rng(0); n=1000
u=rng.normal(0,1,n); z=rng.normal(0,1,n)
x={{pi}}*z+1.0*u+rng.normal(0,1,n)
y=1+2*x+3*u+rng.normal(0,1,n)
F=sm.OLS(x,sm.add_constant(z)).fit().fvalue
iv=IV2SLS(y,sm.add_constant(x),sm.add_constant(z)).fit()
b,se=iv.params[1],iv.bse[1]
plt.figure(figsize=(6,3.7))
plt.errorbar([0],[b],yerr=[1.96*se],fmt='o',color='#da9100',capsize=8,ms=10,label='2SLS 95% CI')
plt.axhline(2,color='#af983f',ls='--',lw=2,label='true=2')
plt.xlim(-1,1); plt.xticks([]); plt.legend()
weak=' WEAK' if F<10 else ' strong'
plt.title(f'F={F:.1f}{weak}   2SLS b1={b:.2f}  SE={se:.2f}')
```

=== code | iv2sls-diagnostics-05 | Over-identification (Sargan) intuition
skills: iv2sls.overidentification
minutes: 10
level: applied

Two instruments, one endogenous x. We compute the Sargan J statistic by regressing 2SLS residuals on the instruments. Valid instruments → large p-value; an instrument that leaks into y → tiny p-value.

```python
import numpy as np, statsmodels.api as sm
from statsmodels.sandbox.regression.gmm import IV2SLS
from scipy import stats
rng = np.random.default_rng(3); n=1000
u  = rng.normal(0,1,n)
z1 = rng.normal(0,1,n); z2 = rng.normal(0,1,n)
x  = 0.8*z1 + 0.7*z2 + 1.0*u + rng.normal(0,1,n)
y  = 1 + 2*x + 3*u + rng.normal(0,1,n)       # both instruments excluded -> valid

exog  = sm.add_constant(x)
instr = np.column_stack([np.ones(n), z1, z2])
iv = IV2SLS(y, exog, instr).fit()
print('2SLS beta1_hat =', round(iv.params[1],3), ' (true 2)')

# Sargan J: regress 2SLS residuals on ALL instruments; J = n*R^2 ~ chi2(#instr - #endog)
resid = y - exog @ iv.params
aux = sm.OLS(resid, instr).fit()
J = n * aux.rsquared
dof = instr.shape[1] - exog.shape[1]   # 3 instrument cols - 2 exog cols = 1
p = 1 - stats.chi2.cdf(J, dof)
print(f'Sargan J = {J:.3f}  dof={dof}  p-value = {p:.3f}')
print('large p-value -> no evidence against instrument validity (good)')

# Now BREAK exclusion: let z2 leak directly into y
y_bad = 1 + 2*x + 3*u + 1.5*z2 + rng.normal(0,1,n)
iv_b = IV2SLS(y_bad, exog, instr).fit()
resid_b = y_bad - exog @ iv_b.params
J_b = n * sm.OLS(resid_b, instr).fit().rsquared
p_b = 1 - stats.chi2.cdf(J_b, dof)
print(f'\nwith z2 invalid:  J = {J_b:.2f}  p-value = {p_b:.3f}  -> test REJECTS validity')
```

=== quiz | iv2sls-diagnostics-06 | Check: reading the first-stage F
skills: iv2sls.overidentification
minutes: 5
level: applied

Your first-stage F-statistic for the excluded instrument is 2.3. What is the appropriate concern?

- [ ] The exclusion restriction is violated
- [x] The instrument is weak; 2SLS may be biased and very imprecise
- [ ] The model is over-identified
- [ ] Nothing — any positive F is fine

hint: Compare against the rule-of-thumb threshold of about 10.
explain: An F well below 10 signals a weak instrument: the first stage barely moves x, so 2SLS estimates are imprecise and biased toward OLS, with unreliable standard errors.

=== quiz | iv2sls-diagnostics-07 | Check: the over-ID test
skills: iv2sls.overidentification
minutes: 5
level: applied

With two instruments and one endogenous regressor, the Sargan/Hansen J test returns a very small p-value. This suggests…

- [ ] the instruments are strong
- [x] at least one instrument likely violates the exclusion restriction
- [ ] the first stage is weak
- [ ] β₁ is exactly 2

hint: The test compares the estimates implied by different instruments.
explain: A small p-value rejects the null that all instruments are valid: the over-identifying instruments disagree, pointing to an exclusion violation (or misspecification). It cannot run in the just-identified case.

=== numeric | iv2sls-diagnostics-08 | First-stage F vs the rule of thumb
skills: iv2sls.overidentification
minutes: 5
level: applied

The first stage regresses x on the excluded instrument; the F-statistic on that instrument is **6.4**. Using the Staiger–Stock rule of thumb (F ≈ 10), how far above or below the threshold are you? Enter a **signed** number (e.g. −3.6).

answer: −3.6
tol: 0.1
hint: Subtract the threshold from your F: 6.4 − 10.
explain: 6.4 − 10 = **−3.6**, i.e. 3.6 *below* the rule-of-thumb 10 — a weak instrument. This is the **significance≠strength trap** again in numbers: that same first stage could have a significant t-stat, yet an F of 6.4 means 2SLS is biased toward OLS with distorted standard errors. 'Significant' and 'strong' are different claims; only the F speaks to strength. Boundary: F ≳ 10 is a rough threshold, not a bright line — values just above it are reassuring, low single digits are a clear red flag regardless of how clean the exclusion story is.

=== quiz | iv2sls-diagnostics-09 | What a passed over-ID test proves
skills: iv2sls.overidentification
minutes: 5
level: applied

Your over-identified model has 3 instruments for 1 endogenous regressor. The Sargan/Hansen **J** test returns a *large* p-value (you fail to reject). What can you correctly conclude?

- [ ] The exclusion restriction is now proven — all 3 instruments are valid :: The over-ID test can only reject; a non-rejection never proves validity.
- [x] The result is consistent with valid instruments, but exclusion remains an untested assumption
- [ ] At least one instrument violates exclusion :: That is what a SMALL p-value (rejection) would suggest, not a large one.
- [ ] The instruments are strong (high first-stage F) :: The J test checks exclusion/over-ID agreement, not strength — strength is the first-stage F.

hint: The J test can only ever reject validity; ask what failing to reject does and doesn't establish.
explain: This is the **passed-test-proves-exogeneity trap**. The over-ID (Sargan/Hansen J) test can only *reject* validity: a large p-value is consistent with valid instruments but proves nothing — the test has low power and must assume at least one instrument is valid to anchor on. Exclusion/exogeneity stays an argument you defend, not a result you read off. The strength distractor confuses two diagnostics: weakness is the first-stage F, validity is the J test. Boundary: the J test is also *silent* when the model is just-identified (one instrument, one regressor) — there are no spare instruments to disagree, so there is nothing to test.
