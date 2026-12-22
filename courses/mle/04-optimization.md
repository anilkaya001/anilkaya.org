---
course: mle
module: optimization
title: 4 · Numerical optimisation
summary: A routine stops somewhere. Learn to tell a top from a place where it gave up.
---

=== read | mle-optimization-guide | Five packages, five answers
skills: mle.numerical-optimization, mle.mle-identification
minutes: 11
level: applied
figure: mle/newton

Houston Stokes, an economist, set out to repeat a textbook probit. One of its six coefficients would not come out, so he tried another package, and another. In the end five packages had declared success with five answers. They differed only in the sixth coefficient, which lay anywhere from 4.4 to 8.1, with standard errors from 46 to 114,550 [@mccullough2003].

You can cause the same accident with 32 students of economics [@spector1980]. Eleven of them got an A. A **logit** models the chance of an A: $P(y=1\mid x)=\Lambda(x'\theta)$, where $\Lambda(z)=1/(1+e^{-z})$ turns any number into a chance. The columns are a constant and two flags, 1 for yes and 0 for no. The first marks a new way of teaching, the second a grade average above 3.9. A routine climbs the hill and stops when a step gains less than some tolerance. Only the tolerance changes below.

| Stop when a step gains less than | New teaching | Average above 3.9 | Its standard error | Log-likelihood |
|---|---|---|---|---|
| 0.01 | 2.86 | 9.4 | 19 | −12.716 |
| 0.0001 | 2.86 | 13.4 | 144 | −12.713 |
| 0.000001 | 2.86 | 18.4 | 1,748 | −12.713 |
| 0.00000001 | 2.86 | 23.4 | 21,300 | −12.713 |

Three students had an average above 3.9, and all three got an A. Raise their coefficient, and the chance the model gives to those three A's comes closer to one. The height grows for ever and never arrives. *This hill has no top.* The number in the table is the place where the routine was told to stop.

With the five packages it was the same. Their tolerances differed, and the estimate they were looking for did not exist [@stokes2004].

## Why a step is so good near a top

::: statement Newton's step
Let $s$ be the slope of the hill and $B=-\ell''$ its bend. Replace the hill by the parabola that has the same slope and bend where you stand, and jump to the top of that parabola:

$$
\theta_{\text{new}} = \theta + B(\theta)^{-1}s(\theta) .
$$ {#eq:newton}

Let $\hat\theta$ be a top of a smooth hill at which $B$ can be inverted. Then there is a constant $C$ such that, close enough to the top, $\|\theta_{\text{new}}-\hat\theta\| \le C\,\|\theta-\hat\theta\|^2$.
:::

::: proof Why the right digits double
The slope is zero at the top. Expand it from where you stand: $0 = s(\theta) - B(\theta)(\hat\theta-\theta) + r$, and the rest $r$ is at most a constant times $\|\hat\theta-\theta\|^2$. Multiply by $B(\theta)^{-1}$ and rearrange: $\theta_{\text{new}}-\hat\theta = -B(\theta)^{-1}r$. Close to the top $B(\theta)^{-1}$ stays bounded, and that gives $C$. With $C=1$ an error of 0.01 shrinks to at most 0.0001, and then to 0.00000001.
:::

::: statement A road without a top
Let a column be 1 for some observations, all of them with outcome 1, and 0 for the others. Then the logit has no maximum likelihood estimate: the height rises for ever with the coefficient $c$ of that column. Let the other observations have a top of their own. Then, far out, each of Newton's steps adds 1 to $c$ and divides what is still to be gained by $e$. The printed standard error grows by $\sqrt e \approx 1.65$ each time.
:::

::: proof Steps of one
For a flagged observation let $\pi_i$ be the chance the model gives to the 1 that was seen. Its part of the height, $\log\pi_i$, rises towards 0 with $c$ and never gets there. As the flagged ones grow certain they lose their pull, and the other coefficients settle at the top of the rest. From then on only $c$ moves. Its slope is $\sum(1-\pi_i)$ and its bend is $\sum\pi_i(1-\pi_i)$, both over the flagged observations. Far out every $\pi_i$ is nearly 1, so slope over bend is nearly 1.

What is still to be gained is $-\sum\log\pi_i \approx \sum(1-\pi_i) \approx \sum e^{-x_i'\theta}$. One more unit of $c$ divides that by $e$. The bend shrinks in the same proportion, and the standard error is one over its root.
:::

The general case is called **separation**: some combination of the columns sorts the outcomes, wholly or in part [@albert1984].

## Read the trace, not the verdict

Here is what each step gained. On the left the grade average enters as a number, on the right as the flag.

| Step | Gain, as a number | Gain, as a flag | As a share of the gain before |
|---|---|---|---|
| 1 | 8.31 | 8.30 | |
| 2 | 0.70 | 0.95 | 0.11 |
| 3 | 0.046 | 0.16 | 0.17 |
| 4 | 0.00036 | 0.036 | 0.23 |
| 5 | 0.00000003 | 0.013 | 0.35 |
| 6 | 0 | 0.0046 | 0.36 |
| 7 | 0 | 0.0017 | 0.37 |

On the left the zeros double. On the right each gain settles at 37 per cent of the one before. That is $1/e$, the pace of a road that never ends. *Converged means that the routine stopped. It does not mean that it arrived.*

The first table follows from this. A tolerance a hundred times finer buys $\log 100 = 4.6$ more steps, and so 4 or 5 more units of the coefficient.

::: pitfall The standard error says that the column is worthless
A coefficient of 23.4 with an error of 21,300 has a t statistic of 0.001. A search that drops columns by that number throws out its strongest one. Ask the heights: without the flag the top lies at −17.67, so the flag is worth 4.96 points. Twice that is 9.9, against a bar of 3.84. The [profile](/lab/maximum-likelihood-numerical-econometrics/#mle-identification-guide) even gives a range: at least 1.9, with no upper end. (Three students make that bar rough. Shuffle the grades within each way of teaching: all three flagged students draw an A in 1.1 per cent of the shuffles.)
:::

::: practice Four questions for every maximum
- Is the slope zero?
- Does the hill bend down in every direction?
- Did the last gains collapse, or did they fade at one steady pace?
- Do other starts reach the same place, at the same height?

If it is a road, do not ask for a finer tolerance. Report the heights and the range. Or bring more information: a [penalty](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) gives the hill a top again, and for the logit so does [Firth's correction](/lab/logit-probit/#logit-calibration-separation).
:::

## When second derivatives are dear, or wrong

| Routine | What stands for the bend | What to know |
|---|---|---|
| Newton | the second derivatives | few steps, but where the hill curves like a bowl it jumps to the floor |
| BHHH | the [scatter of the slopes](/lab/maximum-likelihood-numerical-econometrics/#mle-score-information-guide) | always points uphill, but its steps have the wrong length when the law is wrong |
| BFGS | a guess, learnt from how the slope changed on the way | needs slopes only, and its last guess is no standard error |

Slopes may be taken by differences of two heights, but too small a difference leaves only rounding. Newer software differentiates the code itself, and exactly (*automatic differentiation*).

If no column repeats the others, a logit or a probit has at most one top, because its hill bends down everywhere. Most models are less kind. On two well-known data sets about demand, routines often stopped where there was no top at all. The price elasticities they led to differed by a factor of two to five [@knittel2014]. On such a hill a climb cannot prove that its top is the highest there is. You can start again elsewhere, and say in the paper how often you did.

```python check
import numpy as np
import statsmodels.api as sm
from math import comb
from scipy.optimize import minimize
d = sm.datasets.spector.load_pandas().data
y = d["GRADE"].to_numpy(float)
gpa, new = d["GPA"].to_numpy(float), d["PSI"].to_numpy(float)
flag = (gpa > 3.9).astype(float)
assert len(y) == 32 and y.sum() == 11
assert flag.sum() == 3 and y[flag == 1].sum() == 3
def height(X, b):
    return (y*(X @ b) - np.logaddexp(0, X @ b)).sum()
def climb(X, tol, most=60):
    b, h = np.zeros(X.shape[1]), [height(X, np.zeros(X.shape[1]))]
    for _ in range(most):
        p = 1/(1 + np.exp(-X @ b))
        B = X.T @ (X*(p*(1 - p))[:, None])
        b = b + np.linalg.solve(B, X.T @ (y - p))
        h.append(height(X, b))
        if h[-1] - h[-2] < tol:
            break
    p = 1/(1 + np.exp(-X @ b))
    B = X.T @ (X*(p*(1 - p))[:, None])
    return b, np.sqrt(np.diag(np.linalg.inv(B))), np.array(h)
road = np.column_stack([np.ones(32), new, flag])
told = {1e-2: (9.4, 19, -12.716), 1e-4: (13.4, 144, -12.713),
        1e-6: (18.4, 1748, -12.713), 1e-8: (23.4, 21300, -12.713)}
for tol, (c, se, h) in told.items():
    b, e, hs = climb(road, tol)
    assert round(b[2], 1) == c and round(b[1], 2) == 2.86, (tol, b)
    assert abs(e[2]/se - 1) < 0.0005 or round(e[2]) == se, (tol, e)
    assert round(hs[-1], 3) == h, (tol, hs)
top = np.column_stack([np.ones(32), new, gpa])
left = np.diff(climb(top, 0)[2])[:7]
right = np.diff(climb(road, 1e-12)[2])[:7]
assert np.allclose(left[:5], [8.31, 0.70, 0.046, 0.00036, 3e-8],
                   rtol=0.15, atol=0.006)
assert abs(left[5:]).max() < 1e-12
assert np.allclose(right, [8.30, 0.95, 0.16, 0.036, 0.013, 0.0046, 0.0017],
                   rtol=0.035)
share = (right[1:]/right[:-1]).round(2)
assert list(share) == [0.11, 0.17, 0.23, 0.35, 0.36, 0.37], share
assert round(np.log(100), 1) == 4.6 and round(np.exp(0.5), 2) == 1.65
b, e, hs = climb(road, 1e-10)
without = climb(road[:, :2], 1e-12)[2][-1]
assert round(without, 2) == -17.67 and round(hs[-1] - without, 2) == 4.96
assert round(2*(hs[-1] - without), 1) == 9.9
def outline(c):
    f = lambda a: -height(road, np.append(a, c))
    return -minimize(f, [-1.0, 1.0]).fun
assert outline(1.85) < hs[-1] - 1.92 < outline(1.9)
def all_of(N, K, n):                       # n flagged, all among the K
    return comb(K, n)/comb(N, n)
exact = 1.0
for g in (0, 1):
    exact *= all_of(int((new == g).sum()), int(y[new == g].sum()),
                    int(flag[new == g].sum()))
assert round(100*exact, 1) == 1.1
```

=== interactive | mle-optimization-lab | Where does Newton go from here?
skills: mle.numerical-optimization
minutes: 7
level: applied
param: start | Start | 180 to 250 by 5 | 205
param: steps | Steps | 0 to 8 by 1 | 1
param: guard | Guard (0 off, 1 on) | 0 to 1 by 1 | 0

Twelve agents put a price on one flat, in thousands. Eight say about 200, four say about 229. The law around the true price is Cauchy's. Its tails are fat, so it can forgive a few of them, and the hill has two tops.

The dashed curve is the parabola Newton sees where it stood last. It jumps to the place where that parabola is level, be it a top or a floor. Start at 205. Then try 215, and then 240. When you have seen all three, turn the guard on.

```python
import numpy as np
import matplotlib.pyplot as plt

start, steps, guard = {{start}}, int({{steps}}), int({{guard}})
said = np.array([196, 198, 199, 200, 201, 203, 205, 207,
                 226, 228, 230, 233.0])

def height(m):
    return -np.log1p(((said - m)/3)**2).sum()

def slope(m):
    u = (said - m)/3
    return (2*u/(1 + u**2)).sum()/3

def bend(m):
    u = (said - m)/3
    return (2*(1 - u**2)/(1 + u**2)**2).sum()/9

path = [float(start)]
for _ in range(steps):
    m = path[-1]
    step = slope(m)/(abs(bend(m)) if guard else bend(m))
    while guard and height(m + step) < height(m):
        step = step/2
    path.append(m + step)

for k, m in enumerate(path):
    print(f"step {k}: {m:10.1f}   height {height(m):8.2f}")

grid = np.linspace(165, 265, 801)
hill = np.array([height(m) for m in grid])
plt.figure(figsize=(6, 3.7))
plt.plot(grid, hill, color="C0")
m = path[-2] if steps else path[-1]
seen = height(m) + slope(m)*(grid - m) - 0.5*bend(m)*(grid - m)**2
plt.plot(grid, seen, color="C3", ls="--", lw=1.2)
inside = [(k, m) for k, m in enumerate(path) if 165 < m < 265]
plt.plot([m for _, m in inside], [height(m) for _, m in inside],
         "o", color="C1")
named = []
for k, m in inside:
    if all(abs(m - other) > 4 for other in named):
        left = slope(m) > 0
        plt.annotate(str(k), (m, height(m)), color="C1",
                     xytext=(-6 if left else 6, 5),
                     textcoords="offset points",
                     ha="right" if left else "left")
        named.append(m)
if len(inside) < len(path):
    far = f"step {steps} stands at {path[-1]:,.0f}".replace("-", "−")
    plt.text(0.5, 0.94, far, color="C2", ha="center",
             transform=plt.gca().transAxes)
plt.ylim(-75, -15)
plt.xlabel("price of the flat, in thousands")
plt.ylabel("log-likelihood")
```

From 215 the routine arrives in two steps at 220.3, where the slope is zero. That is the floor of the valley between the tops. The hill curves like a bowl there, so the parabola opens upwards, and Newton looks for a level place and not for a high one. From 240 the bowl throws it out for good.

The guard does two things. It takes the size of the bend and forgets its sign, and it halves a step that would lose height. A guarded climb never goes down. Which top it reaches is still decided by your start: from 225 it is the lower one.

```python check
import numpy as np
def go(m, steps, guard):
    for _ in range(steps):
        step = slope(m)/(abs(bend(m)) if guard else bend(m))
        while guard and height(m + step) < height(m):
            step = step/2
        m = m + step
    return m
assert said[:8].mean().round() == 201 and said[8:].mean().round() == 229
assert abs(go(205.0, 5, 0) - 201.1) < 0.05
assert abs(go(215.0, 2, 0) - 220.3) < 0.06 and bend(220.3) < 0
assert abs(slope(go(215.0, 6, 0))) < 1e-9
assert abs(go(240.0, 8, 0)) > 3000
assert abs(go(225.0, 20, 1) - 226.9) < 0.05
assert height(201.1) > height(226.9) + 13
assert all(height(go(float(m), 20, 1)) >= height(226.9) - 0.01
           for m in range(180, 251, 5))
```

=== code | mle-optimization-worked | Ask the library about three students
skills: mle.numerical-optimization
minutes: 7
level: applied

The library has a logit and a probit of its own. A probit is a logit with the normal curve in the place of $\Lambda$, and its road has no top either. Ask both about the students with an average above 3.9, who all got an A.

Before you run it, guess the sign of that coefficient in each. Then see which of the four questions would have caught the wrong one.

```python
import warnings
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

warnings.simplefilter("ignore")
d = sm.datasets.spector.load_pandas().data
# 1 for an A, 0 for a B or a C (the library's note says "improved")
y = d["GRADE"].to_numpy(float)
flag = (d["GPA"] > 3.9).to_numpy(float)
X = np.column_stack([np.ones(32), d["PSI"], flag])

plt.figure(figsize=(6, 3.7))
for name, line in (("Logit", "C0"), ("Probit", "C1")):
    model, path = getattr(sm, name)(y, X), [0.0]
    # the library calls us after each step: write the coefficient down
    fit = model.fit(disp=0, callback=lambda b: path.append(b[2]))
    seen = fit.predict(X)[flag == 1].min()
    print(f"{name}: converged = {fit.mle_retvals['converged']}")
    print(f"   coefficient {fit.params[2]:.2f}, "
          f"standard error {fit.bse[2]:,.2f}")
    print(f"   height {fit.llf:.2f}, chance given to an A: {seen:.2f}")
    print(f"   largest slope {abs(model.score(fit.params)).max():.0e}")
    plt.plot(path, color=line, marker="o", ms=3, label=name.lower())
plt.axhline(0, color="C3", lw=0.8)
plt.xlabel("Newton's step")
plt.ylabel("coefficient of the flag")
plt.legend()
```

The probit says that it has converged. It gives the three students who all got an A no chance of one, and a standard error of 0.67 that would earn three stars. The printed slope is zero and the bend looks healthy, so the first two questions seem to pass. The trace gives it away: the routine had stood at −12.71, and it ended at −120.84. (Before the fall the probit's line seems to settle. It does not. Each gain is still about a third of the one before.)

Two safety devices did this. The library adds 0.0000000001 to each second derivative on the diagonal. Far out on the road the true one is smaller than that, so the sum has the wrong sign, and Newton jumps off the hill. The logit is thrown off in the same way, but it runs out of steps and admits it.

And why did the probit rest where it fell? The library never lets a chance drop below 0.0000000000000002. Behind that line its hill is a level plain, and a slope of zero means "arrived". The true hill has no plain: its height there is −573, and its slope is 57. **A printed slope belongs to the function the software computes, and that is not always the one you wrote down.**

```python check
import numpy as np
logit = sm.Logit(y, X).fit(disp=0)
probit = sm.Probit(y, X).fit(disp=0)
assert probit.mle_retvals["converged"]
assert not logit.mle_retvals["converged"]
assert round(probit.params[2], 1) == -18.1 and round(probit.bse[2], 2) == 0.67
assert round(probit.llf, 2) == -120.84
assert abs(sm.Probit(y, X).score(probit.params)).max() < 1e-8
assert probit.predict(X)[flag == 1].max() < 1e-6
bend = -sm.Probit(y, X).hessian(probit.params)
assert np.linalg.eigvalsh(bend).min() > 0.1, np.linalg.eigvalsh(bend)
walked = []
sm.Probit(y, X).fit(disp=0, callback=lambda b: walked.append(b.copy()))
best = max(sm.Probit(y, X).loglike(b) for b in walked)
assert round(best, 2) == -12.71
gains = np.diff([sm.Probit(y, X).loglike(b) for b in walked[4:16]])
share = gains[1:]/gains[:-1]
assert 0.29 < share.min() and share.max() < 0.36, share
# the library cuts chances off at 2.2e-16; the true hill goes on falling
from scipy.stats import norm
z = (2*y - 1)*(X @ probit.params)
assert round(norm.logcdf(z).sum()) == -573, norm.logcdf(z).sum()
pull = (2*y - 1)*np.exp(norm.logpdf(z) - norm.logcdf(z))
assert round((pull @ X)[2]) == 57, pull @ X
cut = np.log(np.finfo(float).eps)
assert round(np.exp(cut), 16) == 2e-16
assert round(probit.llf - 3*cut, 2) == -12.71
# just before the jump the bend per student is no larger than what is added
k = int(np.argmin([b[2] for b in walked]))
H = sm.Probit(y, X).hessian(walked[k - 1])/32
assert 0 < -H[2, 2] < 1.001e-10, H[2, 2]
```

=== codechallenge | mle-optimization-challenge | Write the climber
skills: mle.numerical-optimization
minutes: 10
level: applied

Back to a hill that has a top. The columns are a constant, the grade average as a number, and the flag for the new teaching. For a logit the slope is $s = X'(y-p)$ and the bend is $B = X'WX$, where $p_i=\Lambda(x_i'\theta)$ and $W$ holds $p_i(1-p_i)$ on its diagonal.

Write the slope and the bend. Then write Newton's step, $\theta + B^{-1}s$, and take the standard errors from the bend at the top.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.spector.load_pandas().data
y = d["GRADE"].to_numpy(float)
X = np.column_stack([np.ones(32), d["GPA"], d["PSI"]])

def look(b):
    # the slope and the bend of the hill at b
    p = 1/(1 + np.exp(-X @ b))
    slope = ...
    bend = ...
    return slope, bend

def newton(b):
    # one step from b
    slope, bend = look(b)
    return ...

def errors(b):
    # one standard error for each coefficient
    return ...
```

```python tests
b = np.array([-8.0, 2.0, 1.0])
s, B = look(b)
p = 1/(1 + np.exp(-X @ b))
assert np.shape(s) == (3,), "the slope is one number for each column"
assert np.allclose(s, (y - p) @ X), "slope: X'(y - p)"
assert np.shape(B) == (3, 3), "the bend is a 3 by 3 matrix"
W = np.diag(p*(1 - p))
assert np.allclose(B, X.T @ W @ X), "bend: X'WX with W = p(1 - p)"
assert np.allclose(newton(b), b + np.linalg.solve(B, s)), "b + B⁻¹s"
path = [np.zeros(3)]
for _ in range(8):
    path.append(newton(path[-1]))
library = sm.Logit(y, X).fit(disp=0)
assert np.allclose(path[-1], library.params), "not the library's answer"
assert np.allclose(errors(path[-1]), library.bse), "root of the diagonal"
print("step   distance to the top")
for k, b in enumerate(path[:7]):
    print(f"{k:4d}   {np.linalg.norm(b - path[-1]):.8f}")
print("estimates", path[-1].round(2), " errors", errors(path[-1]).round(2))
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.spector.load_pandas().data
y = d["GRADE"].to_numpy(float)
X = np.column_stack([np.ones(32), d["GPA"], d["PSI"]])

def look(b):
    # the slope and the bend of the hill at b
    p = 1/(1 + np.exp(-X @ b))
    slope = X.T @ (y - p)
    bend = X.T @ (X*(p*(1 - p))[:, None])
    return slope, bend

def newton(b):
    # one step from b
    slope, bend = look(b)
    return b + np.linalg.solve(bend, slope)

def errors(b):
    # one standard error for each coefficient
    return np.sqrt(np.diag(np.linalg.inv(look(b)[1])))
```

hint: `X.T @ (y - p)` adds up each column, weighted by the surprises.
hint: `X.T @ (X*(p*(1 - p))[:, None])` is $X'WX$ without a 32 by 32 matrix.
hint: `b + np.linalg.solve(bend, slope)`, and `np.sqrt(np.diag(np.linalg.inv(bend)))`.
success: The distance falls from 12 to 0.1, 0.0009 and 0.00000007. Near the top each error is about a tenth of the square of the one before.

```python check
import numpy as np
b, far = np.zeros(3), []
for _ in range(9):
    far.append(b)
    b = newton(b)
far = [np.linalg.norm(a - b) for a in far]
assert round(far[0]) == 12 and round(far[3], 1) == 0.1, far
assert round(far[4], 4) == 0.0009 and round(far[5], 8) == 7e-8, far
assert all(0.07 < far[k + 1]/far[k]**2 < 0.11 for k in (3, 4)), far
assert far[6] < 1e-12, far
```

=== case | mle-optimization-case | The branch where nobody defaults
skills: mle.mle-identification
minutes: 8
level: applied

A bank fits a logit of default to 1,000 loans. Sixty of them were made by a new branch, and none of the sixty has defaulted. The software prints this and adds "converged".

| | Estimate | Standard error | p value |
|---|---|---|---|
| Constant | −2.23 | 0.12 | 0.000 |
| Loan to income, standardised | 0.68 | 0.12 | 0.000 |
| New branch | −21.20 | 13,702 | 0.999 |

The log-likelihood is −309.81. Without the last column it is −317.36.

step: What is the number −21.20?
- [ ] The best estimate of a strong effect, measured with much noise. :: There is no best estimate here. A finer tolerance would print −25.
- [x] The place where the routine stopped on a road without a top. :: No default in sixty: the lower the coefficient, the higher the hill, for ever.
- [ ] A sign that the branch's column is measured in the wrong unit. :: The column holds zeros and ones. Another unit would only rescale the same road.
explain: A flag whose rows all have one outcome separates them. The other two coefficients are the ones you would get without the sixty loans.

step: The team wants to drop the column, because its p value is 0.999. What do the heights say?
- [ ] The same, as a p value and two heights always agree. :: They agree on smooth hills with a top nearby. This hill has none.
- [ ] Not a thing: one of the two heights belongs to no estimate. :: The limit of the heights exists, although the place does not. It is −309.81.
- [x] Twice the gap is 15.1, against a bar of 3.84. :: At the old rate about seven of the sixty would have defaulted.
explain: The standard error describes the bend at a stopping place that means nothing. The heights compare what the two models say of the data, and the profile puts the coefficient below −1.5.

step: The new branch opened three months ago. The other loans have been watched for two years. What now?
- [x] Compare loans of the same age, or model the time to default. :: Sixty young loans have hardly had time to fail. The record says "not yet", as in module 1.
- [ ] Report that the branch lends better: the test is clear. :: The test is clear about a difference in the record, not about its reason.
- [ ] Use a penalty, so that the estimate is finite. :: That repairs the number and leaves the unfair comparison in place.
explain: Separation is often a message about the design. Before you repair the number, ask why nobody in the group could have had the other outcome.

```python check
import numpy as np
from scipy.optimize import minimize
rng = np.random.default_rng(6)
n = 1000
ratio = rng.normal(0, 1, n)
new = (np.arange(n) < 60).astype(float)
rng.shuffle(new)
p = 1/(1 + np.exp(-(-2.2 + 0.7*ratio)))
bad = ((rng.random(n) < p) & (new == 0)).astype(float)
Z = np.column_stack([np.ones(n), ratio, new])
def height(X, b):
    return (bad*(X @ b) - np.logaddexp(0, X @ b)).sum()
def climb(X, tol):
    b, old = np.zeros(X.shape[1]), -np.inf
    while True:
        h = height(X, b)
        q = 1/(1 + np.exp(-X @ b))
        B = X.T @ (X*(q*(1 - q))[:, None])
        if h - old < tol:
            return b, np.sqrt(np.diag(np.linalg.inv(B))), h
        old, b = h, b + np.linalg.solve(B, X.T @ (bad - q))
b, se, h = climb(Z, 1e-8)
b0, _, h0 = climb(Z[:, :2], 1e-10)
assert list(b.round(2)) == [-2.23, 0.68, -21.2], b
assert list(se.round(2)[:2]) == [0.12, 0.12] and round(se[2]) == 13702, se
assert (round(h, 2), round(h0, 2)) == (-309.81, -317.36)
assert round(h - h0, 2) == 7.55 and round(2*(h - h0), 1) == 15.1
assert round(climb(Z, 1e-10)[0][2]) in (-25, -26), climb(Z, 1e-10)[0]
alone = climb(Z[:, :2]*(new == 0)[:, None], 1e-10)[0]
assert np.allclose(alone, b[:2], atol=1e-6)
old_rate = 1/(1 + np.exp(-Z[new == 1][:, :2] @ b0))
assert round(old_rate.sum()) == 7
def outline(c):
    f = lambda a: -height(Z, np.append(a, c))
    return -minimize(f, b0).fun
assert outline(-1.4) < h - 1.92 < outline(-1.6)
```

=== match | mle-optimization-match | Six complaints about a climb
skills: mle.mle-identification
minutes: 6
level: applied

Match what the routine shows to what lies behind it.

One coefficient grows by one at every step => A column that sorts some of the outcomes perfectly
Two starts, two places, one height, and no dip between them => A ridge: the parameter is not identified
Two starts, two places, two heights => Several tops: keep the higher and try more starts
The slope is zero, and the bend is negative in one direction => A saddle: a step to the side goes up again
The standard errors change with the start, the estimates do not => They were read off BFGS's last guess of the bend
A slope by differences over 0.0000000000001 jumps about => Rounding: two nearly equal heights were subtracted

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize
d = sm.datasets.spector.load_pandas().data
y = d["GRADE"].to_numpy(float)
X = np.column_stack([np.ones(32), d["GPA"], d["PSI"]])
f = lambda b: -(y*(X @ b) - np.logaddexp(0, X @ b)).sum()
g = lambda b: -X.T @ (y - 1/(1 + np.exp(-X @ b)))
fits = [minimize(f, s, jac=g, method="BFGS")
        for s in (np.zeros(3), np.array([-10, 3, 2.0]))]
assert np.allclose(fits[0].x, fits[1].x, atol=1e-3)
last = [np.sqrt(np.diag(r.hess_inv)) for r in fits]
assert abs(last[0]/last[1] - 1).max() > 0.005, last
at, h = np.array([-8.0, 2.0, 1.0]), 1e-13
steps = np.linspace(1, 3, 41)*h
slopes = []
for s in steps:
    e = np.array([0, 0, s])
    slopes.append((f(at + e) - f(at - e))/(2*s))
assert np.std(slopes) > 0.003 and abs(np.median(slopes) - g(at)[2]) < 0.1
```

=== quiz | mle-optimization-checkpoint | The last five gains
variant: mle-optimization-checkpoint-v1
skills: mle.numerical-optimization, mle.mle-identification
minutes: 5
level: applied

A routine for a logit prints what each of its last five Newton steps gained: 0.0407, 0.0150, 0.0055, 0.0020, 0.0007. Then it says "converged". What do you do first?

- [ ] Accept the estimate: the last gain is below a thousandth. :: Every road without a top falls below any tolerance sooner or later.
- [ ] Ask for a finer tolerance, so that the digits settle. :: They will not. Each further step moves one coefficient by one more unit.
- [x] Look for a column that sorts some outcomes perfectly. :: Or for a mix of columns. Each gain is 37 per cent of the one before, and that is the pace of separation.
- [ ] Start again from somewhere else, to look for another top. :: A logit has at most one top, and from every start this road leads nowhere.

hint: Divide each gain by the one before it.
explain: Near a top the gains collapse: 0.046, 0.00036, 0.00000003. A steady share of $1/e$ says that the hill flattens out for ever. Cross each column with the outcome and look for an empty cell.

```python check
import numpy as np
gains = np.array([0.0407, 0.0150, 0.0055, 0.0020, 0.0007])
assert abs(gains[1:]/gains[:-1] - np.exp(-1)).max() < 0.02
```
