---
course: logit
module: logit-the-model
title: 2 · The hidden number
summary: A yes is the side on which a number nobody sees has fallen. Where the logit and the probit come from, why one prints 1.6 times the other, and how the logit keeps its books.
---

=== read | logit-the-model-01 | What makes a yes?
skills: logit.binary-links
minutes: 10
level: applied
figure: logit/curve

Thirty-two students took a course in economics, fourteen of them in a new way of teaching [@spector1980]. How well did each one understand it? That is a number, and nobody sees it: a **latent variable**, in the words of the books. The file only says whether the grade improved, yes or no.

Suppose a yes means that the number came out above zero. A part of it comes from what is known: earlier grades, a test score, the way of teaching. The rest is luck.

::: statement A yes is a number above zero
Let the hidden number of case $i$ be

$$ {#eq:hidden}
\begin{aligned}
y_i^* &= x_i'\beta + \sigma\varepsilon_i,\\
y_i &= 1 \text{ if } y_i^* > 0, \text{ and } 0 \text{ if not}.
\end{aligned}
$$

The luck $\varepsilon_i$ has nothing to do with $x_i$. Its law is continuous and symmetric about zero, with the distribution function $F$. Then

$$
\P(y_i = 1 \mid x_i) = F\Big(\frac{x_i'\beta}{\sigma}\Big).
$$

1. Normal luck, $F = \Phi$, gives the **probit**. Logistic luck, $F(t) = \Lambda(t) = 1/(1+e^{-t})$, gives the **logit**.
2. For any $c > 0$ the pair $(c\beta, c\sigma)$ gives the same chances. No amount of data can tell $\sigma$, or $\beta$ without it.
:::

::: proof Two lines
$y_i^* > 0$ means $\varepsilon_i > -x_i'\beta/\sigma$. By symmetry this has the chance $F(x_i'\beta/\sigma)$. The factor $c$ cancels in $\beta/\sigma$, and the data say nothing about $y_i^*$ except its sign.
:::

So a coefficient has no unit that you could look up. It counts in units of hidden luck, and each model fixes that unit by decree. The probit sets the standard deviation of the luck to 1. The logistic law has a standard deviation of $\pi/\sqrt3 = 1.81$. Hence the logit prints larger numbers. Here are both for the students.

| | Constant | Grades (GPA) | Test (TUCE) | New way |
|---|---|---|---|---|
| Logit | −13.02 | 2.83 | 0.095 | 2.38 |
| Probit | −7.45 | 1.63 | 0.052 | 1.43 |
| Ratio | 1.75 | 1.74 | 1.84 | 1.67 |

It is one story in two currencies. The largest gap between the two chances of a student is 3.1 points. The picture beside this lesson has 140 other students, and there the two curves never part by more than 2.5.

## Why 1.6, or 1.7, or 1.8

Books give three exchange rates. Each is right for its own question.

| You want the two curves to have | Divide the logit by |
|---|---|
| the same height of the hill of luck at zero | 1.60 |
| the smallest possible gap, 0.95 points at most | 1.70 |
| the same standard deviation of luck | 1.81 |

One rate cannot serve everywhere, because the logistic law has fatter tails. Suppose that everybody's chance lies near 10 %. Both curves have to climb equally fast there, and that fixes the rate between their slopes at 1.95. Near one half it is 1.6, and near 1 % it is 2.7. **The exchange rate tells you where your data live.**

In the middle the choice is a matter of taste. Far out it is not. Three units below zero a probit gives 1.3 in 1,000. A logit that matches it as well as it can gives 6. Whoever insures rare events chooses the answer together with the law, and a handful of yeses cannot tell which law is right.

What has no unit survives the exchange. One more grade point moves the hidden number as much as 1.19 new ways of teaching, says the logit. The probit says 1.14.

::: pitfall Two groups, two units
Suppose luck plays a larger part for men than for women. Then every coefficient of the men comes out smaller, even if each regressor adds the same to both hidden numbers. The unit has changed, and no output says so. So never compare coefficients between groups. Compare chances.
:::

::: practice Logit or probit?
- Logit, if your readers think in odds, if people were picked by the outcome, or if there are [more than two options](/lab/logit-probit/#logit-choice-idea).
- Probit, if the hidden number meets a second one whose luck is related to its own. Two normal laws are easy to tie together.
- Report chances. Then nobody has to ask which of the two you took.
:::

Bliss published the method of probits in 1934 [@bliss1934]. To spare biologists negative numbers he added 5 to every one [@finney2014]. So the zero is a convention too, like the unit. Berkson, among others, proposed the logistic curve for biological assays ten years later [@berkson1944]. In 1958 Cox wrote down the regression for sequences of zeros and ones that is used today [@cox1958].

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize_scalar
from scipy.stats import logistic, norm
d = sm.datasets.spector.load_pandas().data
X = sm.add_constant(d[["GPA", "TUCE", "PSI"]])
a, b = (m(d.GRADE, X).fit(disp=0) for m in (sm.Logit, sm.Probit))
la, pb = a.params.to_numpy(), b.params.to_numpy()
assert np.allclose(np.round(la, 2), [-13.02, 2.83, 0.10, 2.38])
assert np.allclose(np.round(pb, 2), [-7.45, 1.63, 0.05, 1.43])
assert (round(la[2], 3), round(pb[2], 3)) == (0.095, 0.052)
assert np.round(la/pb, 2).tolist() == [1.75, 1.74, 1.84, 1.67]
assert round(100*abs(a.predict() - b.predict()).max(), 1) == 3.1
assert (round(la[1]/la[3], 2), round(pb[1]/pb[3], 2)) == (1.19, 1.14)
assert round(norm.pdf(0)/logistic.pdf(0), 2) == 1.60
t = np.linspace(-8, 8, 8001)
def gap(c):
    return abs(logistic.cdf(t) - norm.cdf(t/c)).max()
best = minimize_scalar(gap, bounds=(1.5, 1.9), method="bounded")
assert round(best.x, 2) == 1.70 and round(100*best.fun, 2) == 0.95
assert round(np.pi/np.sqrt(3), 2) == round(logistic.std(), 2) == 1.81
# the steepness of both curves at one and the same chance
rate = [norm.pdf(norm.ppf(q))/(q*(1 - q)) for q in (0.5, 0.1, 0.01)]
assert np.round(rate, 2).tolist() == [1.60, 1.95, 2.69]
# the same rate out of data: everybody near 10 per cent
rng = np.random.default_rng(8)
s = rng.normal(size=100000)
said = 1.0*(rng.random(len(s)) < logistic.cdf(np.log(1/9) + 0.3*s))
c, e = (m(said, sm.add_constant(s)).fit(disp=0).params[1]
        for m in (sm.Logit, sm.Probit))
assert 1.85 < c/e < 2.0, c/e
assert round(1000*norm.cdf(-3), 1) == 1.3
assert round(1000*logistic.cdf(-3*best.x)) == 6
```

=== read | logit-the-model-02 | The logit keeps its books
skills: logit.binary-mle
minutes: 11
level: applied
figure: logit/likelihood

Eleven of the 32 students improved. Add up the 32 chances that the logit gives them, and you get 11.000. Now take only the fourteen who were taught the new way: eight of them improved, and their chances add up to 8.000. The probit's chances add up to 10.967.

That is not luck. It follows from the way in which the curve is chosen.

Every curve gives each student a chance for what really happened. Multiply the 32 chances, and take the logarithm so that products become sums. Call this the height of the curve. The best curve is the one that stands at the top of the hill. Bend the curve in the picture beside this lesson, and watch its height. The idea belongs to [the course on likelihood](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide).

::: statement The top of a logit
Let $p_i = \Lambda(x_i'\beta)$. The log-likelihood, its slope and its curvature are

$$ {#eq:top}
\begin{aligned}
\ell(\beta) &= \sum_i \big[\,y_i\,x_i'\beta - \log(1+e^{x_i'\beta})\,\big],\\
\ell'(\beta) &= \sum_i x_i\,(y_i - p_i),\\
\ell''(\beta) &= -\sum_i p_i(1-p_i)\,x_i x_i'.
\end{aligned}
$$

1. **The books.** At the top $\sum_i x_i y_i = \sum_i x_i \hat p_i$ for every regressor. With a constant, the chances add up to the number of yeses. With a dummy for a group, they do so within the group as well.
2. **One top.** The curvature is negative in every direction, if no regressor is a mix of the others. So there is at most one top.
3. **The errors.** If the logit is right and the sample large, the standard errors are the square roots of the diagonal of $\big[\sum_i \hat p_i(1-\hat p_i)x_ix_i'\big]^{-1}$.
:::

::: proof One derivative, twice
Write $t_i = x_i'\beta$. A yes gives $\log\Lambda(t) = t - \log(1+e^t)$, a no gives $\log(1-\Lambda(t)) = -\log(1+e^t)$. The derivative of $\log(1+e^t)$ is $\Lambda(t)$, and that of $\Lambda(t)$ is $\Lambda(1-\Lambda)$. The chain rule brings $x_i$ along, once for the slope and twice for the curvature. At the top the slope is zero, and that is what the books say.

In a direction $v$ the curvature is $-\sum_i p_i(1-p_i)(x_i'v)^2$. It is zero only if $x_i'v = 0$ for every case.
:::

The books are kept for grades, too. The eleven who improved had a grade average of 3.43 before. Weigh all 32 students by their chances, and their average is 3.43. **A logit forgets everything about the yeses except their totals and averages, and these it gets exactly right.**

The weights $\hat p_i(1-\hat p_i)$ say who teaches you something. A student whose chance is one half has the weight 0.25. One whose chance is 99 % has the weight 0.01. It takes twenty-five such sure cases to teach what one open case does.

## How high is the top?

If nothing mattered, everybody would have the chance 11/32, and the height would be −20.59. With grades, test score and teaching it is −12.89.

- *Could it be chance?* Twice the difference is 15.4. Regressors that do nothing reach that much in 1.5 cases of 1,000, by a chi-squared law with 3 degrees of freedom. The law is made for large samples. Deal the 32 grades out anew by lot, and about 4 deals in 1,000 get there. This is the [likelihood ratio test](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-three).
- *How much is it?* A height of 0 belongs to somebody who is never surprised. McFadden's pseudo R² is $1 - 12.89/20.59 = 0.37$, the share of the surprise that the regressors take away. It is not a share of variance. How large it can get at all depends on the people, as [a later lesson](/lab/logit-probit/#logit-fit-and-classification-02) shows.

::: pitfall A hill without a top
"At most one top" leaves room for none. If some mix of regressors parts the yeses from the noes without a mistake, the height rises for ever and a coefficient runs away. The software stops somewhere and prints a number. [Module 7](/lab/logit-probit/#logit-calibration-separation) shows what that looks like and what to do.
:::

::: practice After every fit
- Add up the chances. If they miss the number of yeses, the walk stopped too early, or it was no logit with a constant.
- Look for a dummy with a coefficient above 10 and an even larger standard error. That is a coefficient on the run.
- Use the books: totals by group from a logit with a dummy for each group need no correction.
:::

The books are kept at home, in the sample that made the model. They say nothing about whether the chances hold for other people.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2
d = sm.datasets.spector.load_pandas().data
X = sm.add_constant(d[["GPA", "TUCE", "PSI"]])
a, b = (m(d.GRADE, X).fit(disp=0) for m in (sm.Logit, sm.Probit))
p, new = np.asarray(a.predict()), (d.PSI == 1).to_numpy()
assert (d.GRADE.sum(), d.GRADE[new].sum(), new.sum()) == (11, 8, 14)
assert abs(p.sum() - 11) < 1e-6 and abs(p[new].sum() - 8) < 1e-6
assert round(b.predict().sum(), 3) == 10.967
yes = d.GRADE.to_numpy() == 1
assert round(d.GPA[yes].mean(), 2) == 3.43
assert np.isclose((p*d.GPA).sum()/p.sum(), d.GPA[yes].mean())
assert (round(a.llnull, 2), round(a.llf, 2)) == (-20.59, -12.89)
assert np.isclose(a.llnull, 11*np.log(11/32) + 21*np.log(21/32))
twice = 2*(a.llf - a.llnull)
assert round(twice, 1) == 15.4 and round(1000*chi2.sf(twice, 3), 1) == 1.5
# the same test with the grades dealt out by lot, 4,000 fits at once
Z, rng = X.to_numpy(), np.random.default_rng(5)
deals = 1.0*np.array([rng.permutation(yes) for _ in range(4000)])
B = np.zeros((4000, 4))
for _ in range(12):
    q = 1/(1 + np.exp(-B @ Z.T))
    H = np.einsum("bi,ij,ik->bjk", q*(1 - q), Z, Z) + 1e-9*np.eye(4)
    B = B + np.linalg.solve(H, ((deals - q) @ Z)[..., None])[..., 0]
q = 1/(1 + np.exp(-B @ Z.T))
top = np.log(np.where(deals == 1, q, 1 - q)).sum(1)
assert 2.5 < 1000*(2*(top - a.llnull) >= twice).mean() < 5.5
assert round(a.prsquared, 2) == 0.37
assert round(0.25/(0.99*0.01)) == 25
info = (X.to_numpy().T*(p*(1 - p))) @ X.to_numpy()
assert np.allclose(np.sqrt(np.diag(np.linalg.inv(info))), a.bse, rtol=1e-3)
```

=== code | logit-the-model-03 | Climb the hill by hand
skills: logit.binary-mle, logit.binary-links
minutes: 12
level: applied

The slope says where up is, and the curvature how far the top may be. Newton's rule divides one by the other and takes that step. Ten lines do what the software does.

Before you run it, guess how many steps it takes from a start at zero.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.spector.load_pandas().data
y = d["GRADE"].to_numpy()
X = sm.add_constant(d[["GPA", "TUCE", "PSI"]]).to_numpy()

b = np.zeros(4)
print("step   height   constant    GPA   TUCE  new way")
for step in range(20):
    p = 1/(1 + np.exp(-X @ b))
    height = np.log(np.where(y == 1, p, 1 - p)).sum()
    print(f"{step:4d}  {height:7.3f}   {b[0]:8.3f} {b[1]:6.3f} "
          f"{b[2]:6.3f}   {b[3]:6.3f}")
    # p(1 - p): how much a student can still teach
    info = (X.T*(p*(1 - p))) @ X
    move = np.linalg.solve(info, X.T @ (y - p))
    b = b + move
    if abs(move).max() < 1e-6:
        break

error = np.sqrt(np.diag(np.linalg.inv(info)))
print("standard errors    ", "  ".join(f"{e:.3f}" for e in error))

new = X[:, 3] == 1
probit = sm.Probit(y, X).fit(disp=0).predict()
print(f"\nyeses {y.sum():.0f}: the chances add up to {p.sum():.3f} "
      f"in the logit, {probit.sum():.3f} in the probit")
print(f"with the new way {y[new].sum():.0f}: {p[new].sum():.3f} "
      f"and {probit[new].sum():.3f}")

known = X @ b
t = np.linspace(-5, 5, 200)
plt.figure(figsize=(6, 3.8))
plt.plot(t, 1/(1 + np.exp(-t)), color="C1")
plt.axvline(0, color="C3", ls=":")
luck = (known > 0) != (y == 1)
plt.scatter(known[~luck], y[~luck], color="C0", s=26, alpha=0.8)
plt.scatter(known[luck], y[luck], color="C2", s=34, zorder=3)
plt.text(0.15, 0.04, "zero", color="C3")
plt.xlabel("the known part of the hidden number")
plt.ylabel("improved: 1, not: 0")
```

From the third step on the height stands still, as far as three digits can show it, and only the coefficients move. The sixth step is too small to see, and the walk is over. The numbers are those of the software to the last digit.

In the picture every student stands at the known part of the hidden number. For 26 of them it has the right sign. For six, the marked ones, luck was stronger than everything the file knows. Three had a bad known part and improved, three had a good one and did not.

The books close in the logit, in total and for the new way. The probit misses by 0.03 and 0.09 of a student. That hurts nobody, unless you add up millions of cases.

```python check
fit = sm.Logit(y, X).fit(disp=0)
assert np.allclose(b, fit.params, atol=1e-5) and step == 5
assert np.allclose(error, fit.bse, rtol=1e-3)
assert luck.sum() == 6 and (y[luck] == 1).sum() == 3
assert round(abs(probit.sum() - 11), 2) == 0.03
assert round(abs(probit[new].sum() - 8), 2) == 0.09
g = np.zeros(4)
heights = []
for _ in range(6):
    q = 1/(1 + np.exp(-X @ g))
    heights.append(np.log(np.where(y == 1, q, 1 - q)).sum())
    g = g + np.linalg.solve((X.T*(q*(1 - q))) @ X, X.T @ (y - q))
assert [round(h, 3) for h in heights[3:]] == [-12.89]*3
assert round(heights[2], 3) != -12.89
```

=== interactive | logit-the-model-04 | Look for the unit of luck
skills: logit.binary-links
minutes: 7
level: applied
param: effect | What the treatment adds to the hidden number | 0.5 to 6 by 0.5 | 1
param: luck | Strength of luck | 0.5 to 4 by 0.5 | 1

Hidden numbers of untreated people pile up around zero. The treatment moves the pile to the right. Whoever ends above zero says yes, and that is all a survey can see.

A survey says: 50 of 100 untreated people said yes, and 88 of 100 treated ones. Find an effect and a strength of luck that fit. Then find another pair, and a third. Which one is true?

```python
import numpy as np
import matplotlib.pyplot as plt

effect, luck = {{effect}}, {{luck}}

def hill(t):
    e = np.exp(-abs(t)/luck)
    return e/(luck*(1 + e)**2)

yes = 100/(1 + np.exp(-effect/luck))
print(f"untreated: 50 of 100 say yes, treated: {yes:.0f} of 100")
print(f"a logit would print the coefficient {effect/luck:.2f}")

t = np.linspace(-10, 14, 600)
plt.figure(figsize=(6, 3.7))
plt.plot(t, hill(t), color="C3")
plt.plot(t, hill(t - effect), color="C1")
over = t >= 0
plt.fill_between(t[over], hill(t - effect)[over], color="C1",
                 alpha=0.4, lw=0)
plt.axvline(0, color="C0", lw=1.2)
plt.yticks([])
plt.ylim(0, 0.52)
plt.xlabel("the hidden number")
```

Every pair with twice as much effect as luck fits: 1 and 0.5, 2 and 1, 6 and 3. The hills look quite different, and the survey is the same to the last person. So the question "which one is true?" has no answer in the data. A logit answers it by decree: luck is 1, and the effect is 2.

=== quiz | logit-the-model-05 | Two papers, one data set
skills: logit.binary-links
minutes: 4
level: applied

Two teams study the same 3,000 households. The first reports a logit with a price coefficient of −0.85. The second reports a probit with −0.50. What do you conclude?

- [ ] The first team found the stronger effect of the price. :: Its numbers are larger because its unit of luck is smaller.
- [ ] One of them made a mistake: the data are the same. :: The same data must give nearly the same chances. The coefficients count in different units.
- [x] They agree, as far as one can see. :: 0.85/0.50 is 1.7, the usual exchange rate. Compare their fitted chances to be sure.
- [ ] They would agree only if the coefficients were equal. :: Then the probit would claim far larger steps in the chances than the logit.
hint: What is the rate between the two units?
explain: Divide a logit's coefficient by about 1.7 and you have the probit's. If the ratio is far from that, most chances lie near 0 or 1, or the two models differ in something else.

=== quiz | logit-the-model-06 | Sixty women said yes
skills: logit.binary-mle
minutes: 4
level: applied

Of 240 women and 160 men, 60 women and 50 men said yes. A logit has a constant, a dummy for women, age and income. What do the fitted chances of the 240 women add up to?

- [x] Exactly 60 :: The dummy is one of the regressors, so its sum over the yeses equals its sum over the chances.
- [ ] 66, which is 240 times the overall share :: That would be so if the model held a constant and nothing else.
- [ ] That depends on the age and income of the women :: Those decide who gets how much of the 60, and not the total.
- [ ] About 60, up to sampling error :: There is no error in it. The top of the hill is where the two sums are equal.
hint: Write down the slope of the log-likelihood for the dummy.
explain: One equation for each regressor: for the constant the total is 110, for the dummy the women's total is 60. The men's 50 follows.

```python check
import numpy as np
import statsmodels.api as sm
rng = np.random.default_rng(4)
women = np.r_[np.ones(240), np.zeros(160)]
y = np.r_[np.ones(60), np.zeros(180), np.ones(50), np.zeros(110)]
age, income = rng.normal(45, 12, 400), rng.gamma(4, 10, 400) + 5*y
X = np.column_stack([np.ones(400), women, age, income])
p = sm.Logit(y, X).fit(disp=0).predict()
assert abs(p[women == 1].sum() - 60) < 1e-6 and round(240*110/400) == 66
```

=== truefalse | logit-the-model-07 | Ten million answers
skills: logit.binary-links
minutes: 3
level: applied

A survey has answers from ten million people. That is enough to estimate how strong the hidden luck is, the $\sigma$ of the hidden number.

answer: false
hint: What does an answer reveal about the hidden number?
explain: An answer shows a sign and never a size. Double every effect and the luck, and all ten million answers stay as they are. More data make the ratio of effect to luck more exact, and nothing else.

=== fillblank | logit-the-model-08 | What the coefficient is added to
skills: logit.binary-links
minutes: 3
level: applied

The logit gives earlier grades a coefficient of 2.83. One more grade point adds 2.83 to the **___** of improving, whatever they were before.

lead: Not to the chance, and not to the odds. Name the scale on which the logit is a straight line.
accept: log-odds | log odds | logodds | logit | the logit | logits | logit of p | ln(p/(1-p)) | log(p/(1-p)) | log of the odds | logarithm of the odds
hint: Take the chance, make it odds, and do one thing more.
explain: On that scale the step is 2.83 for everybody. The 2.83 itself is the logarithm of an odds ratio: the odds are multiplied by 17. The chance moves by an amount that depends on where the student stood.

```python check
import numpy as np
assert round(np.exp(2.826)) == 17
```
