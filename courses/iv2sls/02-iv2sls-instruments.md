---
course: iv2sls
module: iv2sls-instruments
title: 2 · Instruments
summary: A valid instrument is relevant (moves x) and excluded (affects y only through x).
---

=== read | iv2sls-instruments-01 | What is an instrument?
skills: iv2sls.exclusion-restriction
minutes: 6
level: applied
heading: Borrowing clean variation

An **instrument** z is a variable that nudges the endogenous regressor x but is otherwise unrelated to the outcome's error. If we can isolate the part of x that moves *because of z*, that part is clean — uncontaminated by the confounder — and we can use it to estimate β₁ honestly.

A valid instrument must satisfy two conditions:

- **Relevance.** z actually shifts x: `Cov(z, x) ≠ 0`. This is testable — you can see it in the data (Module 4's first-stage F).
- **Exclusion (exogeneity).** z affects y *only* through x, and is uncorrelated with the error: `Cov(z, ε) = 0`. This is an assumption — it generally cannot be proven from data and must be argued from how the world works.

::: callout Key idea.
z → x → y, with *no* arrow from z directly to y and no back-door from z to a confounder. The instrument's only path to the outcome runs through x.
:::

=== read | iv2sls-instruments-02 | Why both conditions are indispensable
skills: iv2sls.first-stage
minutes: 6
level: applied
heading: Break either leg and IV collapses

The IV estimand can be written as a ratio of covariances:

$$
\beta_1 = \Cov(z, y) / \Cov(z, x)
$$

Read the two requirements straight off this formula:

- If **relevance** fails, `Cov(z,x) ≈ 0` and we are dividing by (almost) zero — the estimator explodes and becomes wildly imprecise. This is the *weak-instrument* problem.
- If **exclusion** fails, z sneaks into the numerator through its own correlation with ε, and `Cov(z,y)` no longer reflects only the z→x→y path. The estimate is biased — often *worse* than OLS.

Classic examples of plausible instruments:

- Quarter of birth as an instrument for years of schooling (compulsory-schooling laws), for the return to education.
- Distance to the nearest college as an instrument for college attendance.
- Rainfall as an instrument for crop output / income in conflict studies.

::: callout Key idea.
Relevance is checkable in your data; exclusion is a story you must defend. Reviewers attack the exclusion restriction, so make the argument explicit.
:::

=== code | iv2sls-instruments-03 | See relevance vs exclusion in the data
skills: iv2sls.exclusion-restriction
minutes: 10
level: applied

We can SEE relevance (z correlated with x). We assume exclusion (z uncorrelated with the structural error u). The plots make the difference concrete.

```python
import numpy as np, statsmodels.api as sm, matplotlib.pyplot as plt
rng = np.random.default_rng(0); n=600
u = rng.normal(0,1,n)                 # confounder (unobserved error component)
z = rng.normal(0,1,n)                 # instrument
x = 1.2*z + 1.0*u + rng.normal(0,1,n) # z is RELEVANT for x
y = 1 + 2*x + 3*u + rng.normal(0,1,n) # z enters y only through x (EXCLUSION holds)

print('corr(z, x)  =', round(np.corrcoef(z,x)[0,1], 3), ' <- relevance: should be far from 0')
print('corr(z, u)  =', round(np.corrcoef(z,u)[0,1], 3), ' <- exclusion: should be ~ 0')
print('corr(x, u)  =', round(np.corrcoef(x,u)[0,1], 3), ' <- x IS endogenous (nonzero)')

fig,ax=plt.subplots(1,2,figsize=(9,3.7))
ax[0].scatter(z,x,s=8,color='#da9100',alpha=.4); ax[0].set_title('z vs x (relevant)'); ax[0].set_xlabel('z'); ax[0].set_ylabel('x')
ax[1].scatter(z,u,s=8,color='#c9c6ac',alpha=.4); ax[1].set_title('z vs u (excluded ~0)'); ax[1].set_xlabel('z'); ax[1].set_ylabel('u')
fig.tight_layout()
```

=== interactive | iv2sls-instruments-04 | Relevance slider
skills: iv2sls.first-stage
minutes: 8
level: applied
param: pi | Instrument relevance π (effect of z on x) | 0 to 2 by 0.1 | 1.2

Slide the first-stage coefficient π (how strongly z moves x). Near 0 the instrument is irrelevant; the printed correlation tells you whether IV has anything to work with.

```python
import numpy as np, matplotlib.pyplot as plt
rng=np.random.default_rng(0); n=600
u=rng.normal(0,1,n); z=rng.normal(0,1,n)
x={{pi}}*z + 1.0*u + rng.normal(0,1,n)
r=np.corrcoef(z,x)[0,1]
plt.figure(figsize=(6,3.7))
plt.scatter(z,x,s=10,color='#da9100',alpha=.45)
xs=np.linspace(z.min(),z.max(),50)
plt.plot(xs,{{pi}}*xs,color='#c9c6ac',lw=2)
plt.xlabel('instrument z'); plt.ylabel('regressor x')
plt.title(f'pi={{pi}}   corr(z,x) = {r:.2f}'+('   (weak!)' if abs(r)<0.15 else ''))
```

=== quiz | iv2sls-instruments-05 | Check: which property is testable?
skills: iv2sls.exclusion-restriction
minutes: 5
level: applied

Which of the two IV conditions can you directly check from the observed data?

- [ ] Exclusion, by regressing y on z
- [x] Relevance, by checking that z is correlated with x
- [ ] Both are fully testable
- [ ] Neither can ever be examined

hint: One condition involves the unobservable error.
explain: Relevance (Cov(z,x) ≠ 0) is observable and testable via the first stage. Exclusion involves the unobservable error ε and must be argued from theory, not proven from data.

=== quiz | iv2sls-instruments-06 | Check: a broken instrument
skills: iv2sls.first-stage
minutes: 5
level: applied

A proposed instrument z is strongly correlated with x but ALSO has its own direct effect on y. Using it in IV will…

- [ ] still give a consistent estimate of β₁
- [x] violate exclusion and generally yield a biased estimate
- [ ] only inflate the standard errors
- [ ] be fine as long as the first-stage F is large

hint: z must affect y ONLY through x.
explain: A direct z→y path violates the exclusion restriction, contaminating Cov(z,y). A huge first-stage F does not rescue an invalid instrument — it can make the bias more precise.

=== truefalse | iv2sls-instruments-07 | Significant first stage ⇒ good instrument?
skills: iv2sls.exclusion-restriction
minutes: 3
level: applied

You just saw that **relevance** is the one IV condition you can check in the data via the first stage. Claim: *once the first-stage coefficient on z is statistically significant (t > 1.96), the instrument is strong enough to trust 2SLS.*

answer: false
hint: Significance answers a different question (is the coefficient distinguishable from zero?) than strength (does z move x enough to divide by safely?).
explain: This is the **significance≠strength trap**, the classic weak-instrument error. A first-stage t can clear 1.96 while the instrument is still weak: in 2SLS, strength is graded by the first-stage **F** on the excluded instruments (rule of thumb F ≳ 10), not by whether the coefficient beats zero. A barely-significant, low-F instrument biases 2SLS back *toward OLS* and wrecks the standard errors. Boundary: significance is necessary-ish but never sufficient — only a large first-stage F certifies strength.

=== multi | iv2sls-instruments-08 | What makes an instrument valid?
skills: iv2sls.first-stage
minutes: 5
level: applied

Z is a candidate instrument for an endogenous x. **Select all that apply**: which conditions MUST hold for Z to be a valid instrument?

- [x] Relevance: Z is correlated with x (Cov(z,x) ≠ 0)
- [x] Exclusion: Z affects y only through x
- [x] Exogeneity: Z is uncorrelated with the structural error ε
- [ ] Z has a statistically significant first-stage coefficient
- [ ] Z is normally distributed

hint: Two of these are the actual requirements you saw split into 'checkable' vs 'must be argued'; the others are properties students wrongly bolt on.
explain: This bundles the **validity conditions**: relevance + exclusion + exogeneity. The strong distractor is 'significant first-stage coefficient' — that is the significance≠strength trap; significance is neither necessary nor sufficient, and a significant first stage can still be a weak (low-F) instrument. Normality of Z is never required — IV/2SLS makes no distributional assumption on the instrument. Boundary: relevance is the only one you can *test* from data; exclusion and exogeneity are arguments you must defend, not p-values you can read off.
