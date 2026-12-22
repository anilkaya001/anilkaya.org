---
course: iv2sls
module: iv2sls-2sls
title: 3 · Two-Stage Least Squares
summary: Keep the part of x that the push moved, throw the rest away, and get the error right.
---

=== read | iv2sls-2sls-01 | Keep only what the push moved
skills: iv2sls.two-stage-least-squares, iv2sls.first-stage
minutes: 9
level: applied
figure: iv2sls/second

Three numbers carry every study with an instrument, and two of them can be read from a table of means. Winners of the scholarship stay in school 2.0 years longer. They earn 0.60 more a month. The third number is the ratio, 0.30 for a year.

The first is the **first stage**: what the push does to $x$. The second is the **reduced form**: what the push does to $y$. Wald used such a ratio in 1940, for lines whose two variables are both measured with error [@wald1940].

A ratio of two gaps is enough for one instrument with two values. What if the instrument is a distance, if there are three of them, or if you must hold income fixed? The idea stays the same. Keep the part of $x$ that the instruments move, and throw the rest away.

## Two regressions

**First stage.** Regress $x$ on the instruments and the controls. Keep the fitted values $\hat x$. Once the controls are held fixed, $\hat x$ moves only when an instrument does. What you discard, $\hat v = x - \hat x$, is where ability lives.

**Second stage.** Regress $y$ on $\hat x$ and the same controls. The slope on $\hat x$ is the estimate.

::: statement Two-stage least squares
Let $y = x\beta + \varepsilon$, with the controls and the mean taken out of $y$, of $x$ and of the $l$ instruments in $Z$. Let $P_Z = Z(Z'Z)^{-1}Z'$ and $\hat x = P_Z x$. The 2SLS estimate is

$$ {#eq:tsls}
\hat\beta = \frac{\hat x'y}{\hat x'\hat x} = \frac{x'P_Z\,y}{x'P_Z\,x}.
$$

If $\E[z_i\varepsilon_i] = 0$ and $\E[z_i x_i] \neq 0$, it tends to $\beta$ as the sample grows. If the errors also have one variance $\sigma^2$, its standard error is about $\sigma/\sqrt{\hat x'\hat x}$.
:::

With a single instrument [eq:tsls] is the ratio of the reduced form to the first stage. With several it is a vote among their ratios, and [the course on moments](/lab/generalized-method-of-moments/#gmm-iv-01) counts the votes.

::: proof From two regressions to one ratio
$P_Z$ is a projection, so $P_Z'P_Z = P_Z$. That gives $\hat x'\hat x = x'P_Zx$ and $\hat x'y = x'P_Zy$, and the two forms agree.

Put in $y = x\beta + \varepsilon$. Since $\hat x'x = x'P_Zx = \hat x'\hat x$,

$$
\hat\beta - \beta = \frac{\hat x'\varepsilon}{\hat x'\hat x}, \qquad \hat x'\varepsilon = \hat\pi'Z'\varepsilon, \quad \hat\pi = (Z'Z)^{-1}Z'x.
$$

Divide top and bottom by $n$. $Z'\varepsilon/n$ tends to $\E[z_i\varepsilon_i] = 0$, while $\hat x'\hat x/n$ tends to a positive number, because the instruments move $x$. So the error tends to 0. Given the instruments, the variance of $\hat x'\varepsilon$ is about $\sigma^2\hat x'\hat x$, which gives the standard error.

With one instrument $\hat x = z\hat\pi$, and $\hat\beta = \hat\pi z'y/(\hat\pi^2 z'z) = z'y/z'x$.
:::

::: example Copper, in three numbers
The push is time and the controls are income and the price of aluminium.

| Regression on the push | A year adds | (se) |
|---|---|---|
| First stage: log of the price | −0.047 | (0.017) |
| Reduced form: log of consumption | +0.031 | (0.009) |
| Their ratio, the elasticity | −0.66 | (0.30) |

At a given income and price of aluminium, copper got cheaper from year to year, and more of it was used. Whatever you think of time as an instrument, you can see what the estimate rests on.
:::

::: pitfall Three ways to spoil a second stage
- **A control in one stage only.** If region stands in the second stage and not in the first, the discarded $\hat v$ still contains region, and it returns through the error. Use the same controls in both.
- **A curve in the first stage.** Fitted values from a logit are not a projection. Their residuals can be tangled with $\hat x$, and that spoils the slope. Use such a prediction as an instrument, in place of $z$ and not in place of $x$.
- **The square of a fitted value.** If the model has $x^2$, the square of $\hat x$ is not the fitted value of $x^2$. Treat $x^2$ as a second regressor that needs an instrument of its own.
:::

::: aside Two regressors need two different pushes
A year at school is often a year away from work. Suppose you want the worth of both, and two lotteries are at hand. The first adds one year of school and costs half a year of work. The second adds two years and costs one.

With a thousand people the two first stages have an $F$ of 346 and of 86. And still the answer for school lies anywhere between −2.2 and 3.1 in nine studies of ten, while the truth is 0.30. Both lotteries move school and work in the same proportion, so nothing can tell the two apart.

Now let the first lottery cost a whole year of work and the second half a year. Neither $F$ changes, and the range shrinks to 0.19 to 0.40.

So hold one fitted value fixed, and ask how strongly the instruments still move the other. There is an $F$ for that, one for each regressor. Sanderson and Windmeijer gave it its right form [@sanderson2016].
:::

::: practice Read it before you trust it
1. Print the first stage and the reduced form above every 2SLS estimate.
2. Look at the reduced form first. If nothing is visible there, the ratio has nothing to report.
3. Ask whether both signs make sense to someone who knows the subject.
:::

```python check
import numpy as np, statsmodels.api as sm
d = sm.datasets.copper.load_pandas().data
q, p, i, a = [np.log(d[c].to_numpy(float)) for c in
              ("WORLDCONSUMPTION", "COPPERPRICE", "INCOMEINDEX", "ALUMPRICE")]
X = np.column_stack([np.ones(25), i, a, d["TIME"]])
f, r = sm.OLS(p, X).fit(), sm.OLS(q, X).fit()
assert abs(f.params[3] + .047) < 5e-4 and abs(f.bse[3] - .017) < 5e-4
assert abs(r.params[3] - .031) < 5e-4 and abs(r.bse[3] - .009) < 5e-4
assert abs(r.params[3]/f.params[3] + .66) < .005
# two lotteries for school and work: the sums over 1,000 people
rng = np.random.default_rng(6)
studies, room = 40_000, 1000/4
a, u, w, e = np.sqrt(room)*rng.normal(size=(4, studies, 2))
noise = np.stack([a + .9*u, 1.35*w], 2)
for push, low, high in [([[1, -.5], [2, -1]], -2.2, 3.1), ([[1, -1], [2, -.5]], .19, .40)]:
    move = room*np.array(push) + noise
    F = (move**2).sum(1)/room/2/np.array([1.81, 1.35**2])
    off = np.linalg.solve(move, (1.2*a + .6*e)[..., None])[:, 0, 0]
    assert np.allclose(np.median(F, 0), [346, 86], atol=1), F
    ends = .30 + np.quantile(off, [.05, .95])
    assert abs(ends - [low, high]).max() < (.2 if high > 1 else .006), ends
```

=== read | iv2sls-2sls-02 | The right slope with the wrong error
skills: iv2sls.two-stage-least-squares
minutes: 9
level: applied

Any package that runs OLS can do 2SLS in two calls. The slope comes out right to the last digit. The standard error does not. Most people have heard that. Few have asked in which direction it is wrong.

| | Estimate | Error by hand | Right error |
|---|---|---|---|
| Scholarship lottery, 1,000 people | 0.30 | 0.052 | 0.043 |
| Copper, 25 years | −0.66 | 0.19 | 0.30 |

In the town, doing it by hand gives an error 22 % too *large*. For copper it is 38 % too *small*. Same recipe, same mistake, opposite directions.

## Noise that cancels, and noise that does not

A regression judges its noise by its own residuals. The second stage therefore uses $y - \hat x\hat\beta$. But the noise of the model is $y - x\beta$, with the real $x$. The two differ by $\hat v\beta$, the discarded movement of $x$ times the effect.

That piece never touches the estimate. The residuals of a regression stand at a right angle to its fitted values, so $\hat x'\hat v = 0$ and $\hat v\beta$ drops out of $\hat x'y$ exactly. By hand you are charged for noise that is not there. And if that noise happens to offset part of the real one, you are given a discount that you did not earn.

::: statement The error you get by hand
Let $\varepsilon_i$ and $v_i$ be the errors of the two equations, with variances $\sigma_\varepsilon^2$ and $\sigma_v^2$ and covariance $\sigma_{v\varepsilon}$, the same for everyone. As the sample grows,

$$ {#eq:byhand}
\left(\frac{\text{error by hand}}{\text{right error}}\right)^{2} \;\to\; 1 + \frac{\beta^2\sigma_v^2 + 2\beta\,\sigma_{v\varepsilon}}{\sigma_\varepsilon^2}.
$$
:::

If the effect $\beta$ and the tangle $\sigma_{v\varepsilon}$ have the same sign, the error by hand is too large. That is the town, where ability pushes the same way as school. If their signs differ, it is too small, unless the effect is very large. That is copper: price lowers demand, and strong demand raises price.

::: proof What the second stage takes for noise
Since $x = \hat x + \hat v$, its residual is

$$
y - \hat x\hat\beta = \varepsilon + \hat v\beta + \hat x(\beta - \hat\beta).
$$

As the sample grows the last term vanishes and $\hat v$ approaches $v$. The mean square of the residual tends to $\Var(\varepsilon + \beta v) = \sigma_\varepsilon^2 + \beta^2\sigma_v^2 + 2\beta\sigma_{v\varepsilon}$. The right error uses $\sigma_\varepsilon^2$ in its place. Both are divided by the same $\hat x'\hat x$, so the ratio of their squares is [eq:byhand].
:::

::: example The town, checked by arithmetic
Ability enters pay with 1.2 and schooling with 1. So $\sigma_\varepsilon^2 = 1.2^2 + 0.6^2 = 1.80$, $\sigma_v^2 = 1 + 0.9^2 = 1.81$ and $\sigma_{v\varepsilon} = 1.2$. With $\beta = 0.30$ the ratio is

$$
\sqrt{1 + \frac{0.09\cdot 1.81 + 0.6\cdot 1.2}{1.80}} = \sqrt{1.49} = 1.22.
$$
:::

## The one honest answer

Put $\beta = 0$ into [eq:byhand] and the ratio is 1. If there is no effect, the discarded movement of $x$ adds nothing, and the error by hand is right.

With one instrument something stronger holds. The fitted $\hat x$ is then the instrument times a number, so the second stage by hand is the reduced form in other units. Its $t$ is the $t$ of the reduced form, digit for digit. If $x$ does nothing to $y$, the push does nothing to $y$ either. So this $t$ is a fair test of *no effect*, however weak the push. It is [Anderson and Rubin's test](/lab/instrumental-variables-2sls/#iv2sls-weak-test) of the value zero. Only the interval around the estimate cannot be trusted.

::: pitfall Two steps are not always this kind
The formula belongs to 2SLS, where both stages use the same rows. When a regressor is estimated in another way, the uncertainty of the first step does enter the second. Murphy and Topel give the general correction [@murphy1985].
:::

::: aside What an instrument costs
With the controls taken out, the instruments cause only a share of the movement in $x$, the $R^2$ of the first stage. So $\hat x'\hat x = R^2\,x'x$. And no slope leaves smaller squared residuals than OLS does. With the formula for errors of one variance, the error of 2SLS is therefore at least $1/\sqrt{R^2}$ times that of OLS, in every sample.

In the town, winning explains 36 % of the variance of school. That makes the error at least 1.7 times as large. In fact it doubles, because OLS takes part of ability for schooling and leaves residuals that are too small. A push that explains 1 % costs at least a factor of ten, and a hundred times as many people to win it back.

You can test a table with this. With $l$ instruments, $R^2$ is about $l\,F/n$. One instrument with an $F$ of 20 among 20,000 people explains 0.1 %, so its error should be at least thirty times that of OLS. If it is less, the noise is clustered or uneven, or something is wrong.
:::

::: practice Use the real x in the residual
- Let a routine compute $e_i = y_i - x_i\hat\beta$. In statsmodels it is `IV2SLS`, in `statsmodels.sandbox.regression.gmm`.
- Errors rarely have one variance. Use $\sqrt{\sum \hat x_i^2 e_i^2}\,/\,\hat x'\hat x$, or its [clustered form](/lab/ordinary-least-squares/#ols-robust-clusters).
- Drop one cluster at a time. Young re-examined 1,309 such regressions from 30 published papers. Errors that are not alike and rows with great leverage harm both the size and the power of the tests [@young2022].
:::

```python check
import numpy as np
assert np.isclose(np.sqrt(1 + (.09*1.81 + .6*1.2)/1.8), 1.22, atol=.005)
rng = np.random.default_rng(3)
n, reps = 1000, 1500
a = rng.normal(size=(reps, n))
z = np.arange(n) % 2 - 0.5
v = a + .9*rng.normal(size=(reps, n))
e = 1.2*a + .6*rng.normal(size=(reps, n))
def errors(beta):
    x = 2*z + v
    y = beta*x + e
    x, y = x - x.mean(1, keepdims=True), y - y.mean(1, keepdims=True)
    fit = (x @ z/(z @ z))[:, None]*z
    ff = (fit**2).sum(1)
    b = (fit*y).sum(1)/ff
    right = np.sqrt(((y - b[:, None]*x)**2).sum(1)/(n - 2)/ff)
    hand = np.sqrt(((y - b[:, None]*fit)**2).sum(1)/(n - 2)/ff)
    return b, right, hand
b, right, hand = errors(.30)
assert abs(right.mean() - .043) < .001 and abs(hand.mean() - .052) < .001
assert abs(b.std() - .043) < .003
# the price of the push: never below one over the root of its share
x = 2*z + v
y = .30*x + e
x, y = x - x.mean(1, keepdims=True), y - y.mean(1, keepdims=True)
xx = (x**2).sum(1)
rest = y - ((x*y).sum(1)/xx)[:, None]*x
price = right/np.sqrt((rest**2).sum(1)/(n - 2)/xx)
share = (x @ z)**2/(z @ z)/xx
assert (price >= 1/np.sqrt(share)).all() and abs(price.mean() - 2) < .03
assert abs(share.mean() - .36) < .006 and 30 < 1/np.sqrt(20/(20 + 19_998)) < 32
b, right, hand = errors(0)
assert abs((abs(b/hand) > 1.96).mean() - .05) < .02
assert 0.36 < 1 - 0.186/0.302 < 0.40
```

=== code | iv2sls-2sls-03 | Two stages by hand, then checked
skills: iv2sls.two-stage-least-squares
minutes: 11
level: applied

The demand for copper once more, with time as the push that moves supply. First the two regressions in plain numpy, then the library's `IV2SLS` on the same data.

You know the numbers from the last lesson. What you should be able to do now is explain them. Why does the error come out too small here, and not too large as in the town?

```python
import numpy as np
import statsmodels.api as sm
from statsmodels.sandbox.regression.gmm import IV2SLS

d = sm.datasets.copper.load_pandas().data
q, p, income, aluminium = [np.log(d[c].to_numpy()) for c in (
    "WORLDCONSUMPTION", "COPPERPRICE", "INCOMEINDEX", "ALUMPRICE")]
time = d["TIME"].to_numpy()
n = len(q)
controls = np.column_stack([np.ones(n), income, aluminium])

def fit(y, X):
    b = np.linalg.lstsq(X, y, rcond=None)[0]
    return b, y - X @ b

# First stage: the price on the push and the controls.
first, v = fit(p, np.column_stack([time, controls]))
p_hat = p - v

# Second stage: consumption on the fitted price and the controls.
X_hat = np.column_stack([p_hat, controls])
second, by_hand = fit(q, X_hat)

# The right residual uses the real price.
X = np.column_stack([p, controls])
real = q - X @ second

inverse = np.linalg.inv(X_hat.T @ X_hat)[0, 0]
def error(e):
    return np.sqrt(e @ e/(n - 4)*inverse)

print(f"a year moves the log price by {first[0]:6.3f}")
print(f"elasticity of demand          {second[0]:6.2f}")
print(f"  its standard error by hand  {error(by_hand):6.2f}")
print(f"  with the real price in it   {error(real):6.2f}")

Z = np.column_stack([time, controls])
library = IV2SLS(q, X, Z).fit()
print(f"IV2SLS                        {library.params[0]:6.2f}")
print(f"  its standard error          {library.bse[0]:6.2f}")
print(f"OLS                           {fit(q, X)[0][0]:6.2f}")
```

Demand slopes down once the price is moved by supply. The right error is 0.30, and by hand it looks like 0.19. A high price lowers demand, and strong demand raises the price. The two signs differ, so part of the noise is cancelled by the movement that was thrown away.

One thing by hand is right. Its $t$ is −3.6, and the reduced form has 3.6 as well, digit for digit. As a test of zero that is fair.

Do not frame −0.66 yet. The push is not strong: its $F$ is 7.5. World income grew almost in step with the years, so little of time is left once income is held fixed. The [set that needs no strength](/lab/instrumental-variables-2sls/#iv2sls-weak-test) runs from −2.8 to −0.2. If some years may be noisier than others, it runs from −3.1 to −0.1. So these years say that demand slopes down. They hardly say how steeply.

Even that much rests on [time, which is not above suspicion](/lab/instrumental-variables-2sls/#iv2sls-instruments-02). Nor does a market have only one elasticity. A model of this one from 1972 found low values in the short run and very high ones in the long run [@fisher1972].

```python check
assert abs(second[0] + .661) < .001
assert abs(error(by_hand) - .186) < .001 and abs(error(real) - .302) < .001
assert np.isclose(library.params[0], second[0])
assert np.isclose(library.bse[0], error(real))
reduced = sm.OLS(q, Z).fit().tvalues[0]
assert np.isclose(-second[0]/error(by_hand), reduced) and round(reduced, 1) == 3.6
assert round(sm.OLS(p, Z).fit().tvalues[0]**2, 1) == 7.5
assert np.corrcoef(income, time)[0, 1] > .97
def t_at(b, kind):
    return abs(sm.OLS(q - b*p, Z).fit(cov_type=kind).tvalues[0])
for low, high, kind in [(-2.84, -0.24, "nonrobust"), (-3.12, -0.12, "HC1")]:
    assert abs(t_at(low, kind) - 2.08) < .02 and abs(t_at(high, kind) - 2.08) < .02
    assert t_at((low + high)/2, kind) < 2.08 < t_at(high + .5, kind)
```

=== interactive | iv2sls-2sls-04 | Too large or too small?
skills: iv2sls.two-stage-least-squares
minutes: 7
level: applied
param: beta | What a year of school is worth | −1 to 1 by 0.1 | 0.3
param: tangle | What ability adds to pay | −2 to 2 by 0.1 | 1.2

Fifteen hundred studies of 400 people each. The hill shows how far 2SLS lands from the truth. The upper bar is the interval that the right standard error promises, and the lower bar is the one you get by hand.

Look for a setting where the lower bar is clearly too short. Then set the worth of school to 0, and move ability as you like.

```python
import numpy as np
import matplotlib.pyplot as plt

beta, tangle = {{beta}}, {{tangle}}
rng = np.random.default_rng(9)
n, studies = 400, 1500

z = np.arange(n) % 2 - 0.5
ability = rng.normal(size=(studies, n))
x = 2*z + ability + 0.9*rng.normal(size=(studies, n))
y = beta*x + tangle*ability + 0.6*rng.normal(size=(studies, n))
x -= x.mean(1, keepdims=True)
y -= y.mean(1, keepdims=True)

fitted = (x @ z/(z @ z))[:, None]*z
room = (fitted**2).sum(1)
b = (fitted*y).sum(1)/room

def error(e):
    return np.sqrt((e**2).sum(1)/(n - 2)/room)

right = error(y - b[:, None]*x)
hand = error(y - b[:, None]*fitted)

plt.figure(figsize=(6, 3.7))
heights = plt.hist(b - beta, bins=50, color="C1", alpha=.7)[0]
top = heights.max()
for s, level, name, c in [(right, 1.22, "right", "C1"),
                          (hand, 1.08, "by hand", "C2")]:
    half = 1.96*s.mean()
    plt.plot([-half, half], [level*top]*2, color=c, lw=4)
    plt.text(half, level*top, "  " + name, color=c, va="center")
plt.ylim(0, 1.35*top)
plt.yticks([])
plt.xlabel("2SLS estimate minus the truth")

for name, s in [("right error", right), ("by hand", hand)]:
    held = (abs(b - beta) < 1.96*s).mean()
    print(f"{name:12s} {s.mean():.3f}, its interval holds {held:.0%}")
print(f"true spread  {b.std():.3f}")
```

Give school a worth of 1.0 and ability a pull of −2, and the lower bar has seven tenths of the right length. The two bars agree when a year of school is worth nothing, whatever ability does. Everywhere else the bar by hand answers a question about $\varepsilon + \beta v$, which nobody asked.

```python check
def lengths(beta, tangle):
    noise = tangle**2 + 0.36
    return np.sqrt(1 + (beta**2*1.81 + 2*beta*tangle)/noise)
assert abs(lengths(1, -2) - 0.7) < 0.01 and lengths(0, 1.7) == 1
assert abs(lengths(beta, tangle) - hand.mean()/right.mean()) < 0.03
```

=== quiz | iv2sls-2sls-05 | What belongs in the second stage?
skills: iv2sls.first-stage
minutes: 4
level: applied

A grant is the instrument for years of school. The first stage regresses school on the grant and on dummies for four regions. Which regressors go into the second stage, with pay on the left?

- [ ] Fitted school alone. :: Region has done its work in the first stage, but it affects pay as well. Left out, it goes into the error, and fitted school varies with it.
- [ ] Fitted school, the dummies for the regions and the grant. :: Fitted school is made of the grant and the dummies, so nothing is left to estimate.
- [ ] Actual school and the dummies. :: That is OLS, with ability back in the slope.
- [x] Fitted school and the dummies for the regions. :: The same controls stand in both stages. Only the grant is left out.
hint: Which variable may reach pay only through school?
explain: Everything from the first stage goes into the second except the instrument. Its absence is the exclusion restriction, written as a regression.

=== quiz | iv2sls-2sls-06 | A bug in the library?
skills: iv2sls.two-stage-least-squares
minutes: 4
level: applied

By hand you get 0.30 with a standard error of 0.052. The library gives 0.30 with 0.043. A colleague says: "The library has a bug. Doing it by hand always makes the error too small." What do you answer?

- [x] By hand, the discarded part of x is counted as noise. :: That can raise the error or lower it. Here it adds variance, because the effect and the tangle have the same sign.
- [ ] You are right: an estimated regressor can only add uncertainty. :: The estimation error of the first stage does not enter this slope. The two pieces are at a right angle.
- [ ] The gap comes from the degrees of freedom that the first stage uses up. :: One or two degrees of freedom do not move an error by a fifth.
- [ ] The library must be using robust errors, and they are smaller. :: The gap appears with errors of one variance too, as the formula shows.
hint: Which residual does each of the two use?
explain: The second stage takes y − x̂β̂ for noise. The right residual is y − xβ̂. The difference can raise the variance or lower it.

=== fillblank | iv2sls-2sls-07 | What the second stage sees
skills: iv2sls.two-stage-least-squares
minutes: 3
level: applied

The second stage regresses y on the ___ values of x, which the instruments and the controls predict in the first stage.

lead: One regression throws away the part of x that you cannot trust. The next one uses what is left.
accept: fitted | fitted values | predicted | predicted values | projected | projected values | first-stage fitted | first stage fitted
hint: They carry a hat: x̂.
explain: The fitted values keep the movement that the instruments caused. The residuals, where the hidden cause lives, stay behind.

=== truefalse | iv2sls-2sls-08 | The one thing right by hand
skills: iv2sls.two-stage-least-squares
minutes: 3
level: applied

The sample is large, there is one instrument, and the errors have one variance. Then the t statistic of a second stage run by hand is an honest test of a zero effect.

answer: true
hint: With one instrument, what is the fitted x made of?
explain: It is the instrument times a number, so the t by hand is the t of the reduced form. If x has no effect, the instrument has none on y, however weak it is. The interval around the estimate is another matter.
