---
course: iv2sls
module: iv2sls-weak
title: 5 · Weak instruments
summary: What the first stage must carry before the second can be believed.
---

=== read | iv2sls-weak-idea | An instrument that barely moves anything
skills: iv2sls.weak-instrument-diagnostics, iv2sls.first-stage-strength
minutes: 9
level: advanced
figure: iv2sls/weak

An instrument works by moving the regressor. Suppose it hardly does. The regression still runs, the software still prints a standard error, and the interval still looks like an interval. What is inside it?

Here is an experiment whose answer is known. A thousand people, a true effect of exactly 0, and a hidden taste that pushes $x$ and $y$ up together. OLS reports 0.78, every bit of it bias. Now add twenty instruments. Each one is valid: it has no business with $y$ except through $x$. Together they move $x$ only a little, with a first-stage $F$ of about 2.

Over 20,000 such samples, 2SLS centres on 0.39. Its 95 % interval covers the truth in 15 % of them.

| First-stage F, on average | Centre of 2SLS | Share of the OLS bias left | Its interval covers the truth |
|---|---|---|---|
| 1 | 0.80 | all of it | 0 % |
| 2 | 0.39 | a half | 15 % |
| 4 | 0.19 | a quarter | 48 % |
| 6 | 0.13 | a sixth | 63 % |

Nothing is wrong with any single instrument. There are too many of them, each doing too little.

## Where the bias comes back in

The first stage fits $x$ with twenty regressors. Twenty coefficients always find something, even when there is nothing to find. So the fitted $\hat x$ has two parts. One is the movement the instruments caused, and it is clean. The other is a slice of the noise in $x$, and it carries the very taste you were running from.

When the clean part is large, the slice does not matter. When it is small, $\hat x$ is mostly $x$ again, and 2SLS becomes OLS under another name.

::: statement The concentration parameter
Let $x = Z\pi + v$, with $l$ instruments and noise $v$ of variance $\sigma_v^2$. The strength of the first stage is

$$
\mu^2 = \frac{\pi' Z'Z\, \pi}{\sigma_v^2},
$$

what the instruments move, measured in units of what they leave alone. With noise of constant variance the first-stage statistic has mean $\E[F] \approx 1 + \mu^2/l$, and the bias that 2SLS keeps is about

$$ {#eq:share}
\frac{\text{bias of 2SLS}}{\text{bias of OLS}} \;\approx\; \frac{1}{1 + \mu^2/l} \;\approx\; \frac{1}{\E[F]}.
$$
:::

So the first-stage $F$ has a plain reading: **one over $F$ is the share of the OLS bias that may still be there.** An $F$ of 2 leaves a half, an $F$ of 10 a tenth.

::: proof Why the share is one over F
Take means and controls out, so that $\hat x = P_Z x$ with $P_Z = Z(Z'Z)^{-1}Z'$. The error of 2SLS is

$$
\hat\beta - \beta = \frac{x'P_Z\,\varepsilon}{x'P_Z\,x}.
$$

Put $x = Z\pi + v$ in the numerator. It becomes $\pi'Z'\varepsilon + v'P_Z\varepsilon$. The first part has mean zero, because the instruments are valid. The second has not. Let $\Cov(v_i, \varepsilon_i) = \sigma_{v\varepsilon}$, with independent observations. Then

$$
\E[v'P_Z\,\varepsilon] = \sigma_{v\varepsilon}\tr(P_Z) = l\,\sigma_{v\varepsilon},
$$

because the trace of a projection counts its dimensions. In the same way the denominator has mean $\pi'Z'Z\pi + l\,\sigma_v^2$. The ratio of the two means is

$$
\frac{l\,\sigma_{v\varepsilon}}{\pi'Z'Z\pi + l\,\sigma_v^2} = \frac{\sigma_{v\varepsilon}}{\sigma_v^2}\cdot\frac{1}{1 + \mu^2/l}.
$$

The first factor is the bias of OLS when the instruments explain little of $x$. The second is [eq:share].

A ratio of means is not the mean of a ratio, which is why the result is an approximation. With many instruments both parts settle near their means and it becomes accurate: the table above agrees with it to within 0.01. The limit in which the number of instruments grows with the sample makes the argument exact [@bekker1994].
:::

::: pitfall A larger sample is not a cure by itself
If the same three instruments meet more people, $\mu^2$ grows with $n$ and the trouble fades. But instruments often multiply with the sample: a quarter of birth, interacted with every state and year, turns three instruments into hundreds. In 1995 Bound, Jaeger and Baker re-examined a study of schooling and wages built on the US Census. They found that its estimates may suffer from this very bias, despite huge samples [@bound1995]. Staiger and Stock reworked the same data. With many instruments, 2SLS drifts to the OLS answer of 6 % a year of schooling. Their more reliable estimates, with fewer instruments and by a method called [LIML](/lab/instrumental-variables-2sls/#iv2sls-weak-test), lie between 8 % and 10 % [@staiger1997].
:::

::: practice Before anything else
- Report the first-stage $F$ of the excluded instruments together, with the controls in.
- Read one over $F$ as the share of the OLS bias that may remain, and write it down.
- Prefer two strong instruments to forty faint ones.
:::

```python check
import numpy as np
rng = np.random.default_rng(8)
l, off, S = 20, 979, 60_000
for mu2, centre, held in [(0, .80, 0), (20, .39, .15), (60, .19, .48), (100, .13, .63)]:
    # along the instruments
    x = rng.normal(size=(S, l))
    y = 0.8*x + 0.6*rng.normal(size=(S, l))
    x[:, 0] += mu2**.5
    xx, xy, yy = (x*x).sum(1), (x*y).sum(1), (y*y).sum(1)
    # and off them
    a, c, d = rng.chisquare(off, S)**.5, rng.normal(size=S), rng.chisquare(off - 1, S)
    Xx, Xy = a*a, 0.8*a*a + 0.6*a*c
    Yy = 0.64*a*a + 0.96*a*c + 0.36*(c*c + d)
    assert abs((xx/l/(Xx/off)).mean() - 1 - mu2/l) < .03
    b = xy/xx
    left = yy + Yy - 2*b*(xy + Xy) + b*b*(xx + Xx)
    covers = abs(b) < 1.96*np.sqrt(left/998/xx)
    assert abs(np.median(b) - centre) < .006, (mu2, np.median(b))
    assert abs(covers.mean() - held) < .007, (mu2, covers.mean())
```

=== interactive | iv2sls-weak-dial | Turn the first stage down
skills: iv2sls.first-stage-strength
minutes: 6
level: advanced
param: mu2 | Strength of the first stage μ² | 0 to 200 by 5 | 20
param: l | Number of instruments l | 1 to 40 by 1 | 20
param: rho | How tangled x is with the error | 0 to 0.95 by 0.05 | 0.8

The true effect is 0. Each picture holds 8,000 studies of a thousand people. Lower the strength and watch the hill walk to the OLS line. Then keep the strength and take instruments away: with one left, the hill comes home but grows long tails.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(17)
mu2, l, rho, n, studies = {{mu2}}, int({{l}}), {{rho}}, 1000, 8000

# With normal errors a study is fully described by what x and the error
# do along the l instruments and off them. We draw those parts directly.
v = rng.normal(size=(studies, l))
e = rho*v + np.sqrt(1 - rho**2)*rng.normal(size=(studies, l))
# all that the instruments truly move
x = v.copy()
x[:, 0] += np.sqrt(mu2)
off = n - l - 1
xx_off = rng.chisquare(off, studies)
xe_off = rho*xx_off + np.sqrt((1 - rho**2)*xx_off)*rng.normal(size=studies)

F = (x**2).sum(1)/l / (xx_off/off)
# 2SLS keeps the part along them
iv = (x*e).sum(1) / (x**2).sum(1)
ols = np.mean(((x*e).sum(1) + xe_off) / ((x**2).sum(1) + xx_off))

plt.figure(figsize=(6, 3.7))
plt.hist(iv, bins=np.linspace(-1.5, 1.5, 91), color="C1", alpha=.85)
plt.axvline(0, color="C3", ls=":", label="truth")
plt.axvline(ols, color="C2", label="OLS")
plt.xlabel("2SLS estimate of an effect that is 0")
plt.yticks([])
plt.legend()
print(f"mean first-stage F {F.mean():.1f}")
print(f"centre of 2SLS {np.median(iv):z.2f}, OLS {ols:z.2f}")
```

```python check
assert round(np.median(iv), 2) == 0.39 and round(ols, 2) == 0.78
```

=== read | iv2sls-weak-test | Ask the question the other way round
skills: iv2sls.anderson-rubin
minutes: 11
level: advanced
figure: iv2sls-hands/weak

The usual interval assumes that 2SLS is nearly normal around the truth. With a weak first stage it is not, and no better standard error can repair a wrong centre.

So stop estimating. Pick one value $\beta_0$ and ask only whether the data can live with it. If $\beta_0$ is the true effect, then $y - x\beta_0$ is nothing but the error, and a valid instrument has nothing to do with the error. Regress $y - x\beta_0$ on the instruments. If they explain it, $\beta_0$ is wrong.

Do this for every $\beta_0$. The values that survive are the answer. Anderson and Rubin gave the test in 1949 [@anderson1949].

Notice what never entered the argument: the first stage. The test does not ask how strongly $z$ moves $x$, so it cannot be fooled about it.

::: statement The Anderson–Rubin test
Let $y = x\beta + \varepsilon$ with $l$ valid instruments, $q$ controls taken out of every variable, and normal errors of constant variance. For a value $\beta_0$ let $e_0 = y - x\beta_0$. If $\beta = \beta_0$, then

$$ {#eq:ar}
\begin{aligned}
\mathrm{AR}(\beta_0) &= \frac{e_0'P_Z\,e_0 \,/\, l}{e_0'M_Z\,e_0 \,/\, (n - l - q)} \\[4pt]
&\sim\; F_{l,\;n-l-q}, \qquad M_Z = I - P_Z,
\end{aligned}
$$

whatever the first stage, $\pi = 0$ included. The set of all $\beta_0$ that the test does not reject at 5 % covers the truth in 95 % of samples.
:::

::: proof Why the first stage cannot matter
If $\beta = \beta_0$, then $e_0 = \varepsilon$. Given the instruments, $\varepsilon'P_Z\varepsilon/\sigma^2$ and $\varepsilon'M_Z\varepsilon/\sigma^2$ are sums of $l$ and of $n-l-q$ squared standard normals. They are independent, because $P_Z$ and $M_Z$ project on spaces at right angles. Two independent sums of squares, each over its own count, have an $F$ distribution by definition. Neither $x$ nor $\pi$ appears anywhere in the ratio.
:::

## The set, and its four shapes

You need no search. Write $c = l\,F_{0.95}/(n-l-q)$ and $Q = P_Z - c\,M_Z$. The test keeps $\beta_0$ when $e_0'Q\,e_0 \le 0$, which is a quadratic:

$$
(x'Qx)\,\beta_0^2 \;-\; 2\,(x'Qy)\,\beta_0 \;+\; y'Qy \;\le\; 0.
$$

A quadratic can be below zero in only four ways.

| What survives | When | What it says |
|---|---|---|
| an interval | $x'Qx > 0$, two roots | the ordinary answer, a little wider |
| all but a gap | $x'Qx < 0$, two roots | some values are out, the rest has no bound |
| the whole line | $x'Qx < 0$, no root | these instruments know nothing about $\beta$ |
| nothing | $x'Qx > 0$, no root | no effect fits: the instruments cannot all be valid |

The last can only happen with more instruments than regressors, because with one of each some $\beta_0$ always fits perfectly.

One line of algebra tells you when the set is finite. $x'Qx > 0$ means $x'P_Zx/l > F_{0.95}\cdot x'M_Zx/(n-l-q)$: **the set is bounded, an interval or nothing at all, exactly when the first stage passes its own 5 % test.** If it does not, an infinite set is the honest answer. Dufour proved that, for an effect that may be unidentified, no valid 95 % set can always be finite [@dufour1997].

::: aside The value that survives best
Somewhere the statistic is smallest. That $\beta_0$ is an estimate of its own, limited-information maximum likelihood or LIML, and it stands in the same paper of 1949. In the experiment with twenty instruments and an $F$ of 2, 2SLS centres on 0.39. LIML centres on 0.00, the truth.

The price is spread. Nine estimates in ten lie between −0.70 and 0.33, and a few lie far outside. Where even this value is refused, the set is empty. For moments of any kind the same idea is called [continuous updating](/lab/generalized-method-of-moments/#gmm-weak-update).
:::

::: pitfall Two instruments, no answer
An empty set is not a precise estimate and not a mistake in the code. It says that no single effect makes all instruments unrelated to what is left over. Look for the instrument with a road of its own to $y$, or for two instruments that move different people.
:::

::: practice With real data
Errors rarely have a constant variance. Regress $y - x\beta_0$ on the instruments with robust or clustered standard errors, test them jointly, and walk $\beta_0$ over a grid. The reasoning is the same and the first stage still does not matter; only the closed form is lost.
:::

```python check
import numpy as np
rng = np.random.default_rng(5)
# 4,000 studies of 1,000 people. The first 20 directions are the instruments.
v = rng.normal(size=(4000, 1000))
y = 0.8*v + 0.6*rng.normal(size=v.shape)  # the effect is 0
x = v
x[:, 0] += 20**0.5
def three(s):
    return [(a[:, s]*b[:, s]).sum(1) for a, b in [(x, x), (x, y), (y, y)]]
xx, xy, yy = three(slice(0, 20))
Xx, Xy, Yy = three(slice(20, None))
# the smallest ratio of the two quadratics in b, and the b that gives it
A = Yy*Xx - Xy**2
B = yy*Xx + xx*Yy - 2*xy*Xy
k = (B - np.sqrt(B*B - 4*A*(yy*xx - xy**2)))/(2*A)
liml = (xy - k*Xy)/(xx - k*Xx)
assert abs(np.median(xy/xx) - 0.39) < 0.02 and abs(np.median(liml)) < 0.02
low, high = np.quantile(liml, [.05, .95])
assert abs(low + 0.70) < 0.06 and abs(high - 0.33) < 0.03
assert 0.01 < np.mean(abs(liml) > 1) < 0.04
b = liml[0]
near = [(yy - 2*c*xy + c*c*xx)[0]/(Yy - 2*c*Xy + c*c*Xx)[0]
        for c in (b - .01, b, b + .01)]
assert near[1] == min(near) and np.isclose(near[1], k[0])
```

=== code | iv2sls-weak-spending | One question, asked two ways
skills: iv2sls.anderson-rubin, iv2sls.weak-instrument-diagnostics
minutes: 12
level: advanced

If the real interest rate rises by one point, by how much does the growth of consumption rise? Economists call the answer $\psi$, the willingness to move spending through time. Rates and spending react to the same news, so the rate needs an instrument: its own value two quarters earlier, known before the news arrived.

You may regress growth on the rate and get $\psi$, or the rate on growth and get $1/\psi$. Before you run it, say what you expect of the two answers.

```python
import numpy as np
import statsmodels.api as sm
from scipy.stats import f

# The United States from 1959 to 2009, all in % a quarter: growth of
# consumption a person, and the real return on a three-month bill.
d = sm.datasets.macrodata.load_pandas().data
growth = 100*np.log(d["realcons"]/d["pop"]).diff()
inflation = 100*np.log(d["cpi"]).diff()
rate = d["tbilrate"].shift(1)/4 - inflation

instrument = rate  # then try: inflation
s = np.column_stack([growth, rate, instrument.shift(2)])
y, x, z = s[~np.isnan(s).any(axis=1)].T
y, x, z = y - y.mean(), x - x.mean(), z - z.mean()
n = len(y)

def first_stage(x):
    explained = (z @ x)**2/(z @ z)
    return explained/((x @ x - explained)/(n - 2))

def two_stage(y, x):
    # what every package prints
    b = (z @ y)/(z @ x)
    e = y - b*x
    se = np.sqrt(e @ e/(n - 2)*(z @ z))/abs(z @ x)
    return b, f"{b - 1.96*se:.2f} to {b + 1.96*se:.2f}"

def anderson_rubin(y, x):
    # every value the data can live with
    c = f.ppf(0.95, 1, n - 2)/(n - 2)
    q = lambda a, b: (1 + c)*(z @ a)*(z @ b)/(z @ z) - c*(a @ b)
    A, B, C = q(x, x), q(x, y), q(y, y)
    lo, hi = sorted((B + s*np.sqrt(B*B - A*C))/A for s in (-1, 1))
    if A > 0:
        return f"{lo:.2f} to {hi:.2f}"
    return f"below {lo:.2f} or above {hi:.2f}"

for name, a, b in [("growth on the rate, psi", y, x),
                   ("the rate on growth, 1/psi", x, y)]:
    est, usual = two_stage(a, b)
    print(name)
    print(f"  first-stage F     {first_stage(b):.1f}")
    print(f"  2SLS              {est:.2f}")
    print(f"  usual interval    {usual}")
    print(f"  Anderson-Rubin    {anderson_rubin(a, b)}")
```

The usual intervals contradict each other. The first says that $\psi$ is below 1. The second is quite happy with a reciprocal of 1. Yogo found the same puzzle and traced it to weak instruments [@yogo2004]. Here the lagged rate predicts the rate well, and the growth of consumption badly.

The Anderson–Rubin sets do not contradict each other. They are one set written twice, because $1/1.28 = 0.78$ and $1/10.71 = 0.09$. The test never asked which variable stands on the left.

Now use `inflation` as the instrument. One of the two sets loses its bound, and it is the one whose first stage fails.

```python check
assert two_stage(y, x)[1] == "0.07 to 0.72" and first_stage(x) > 40
assert two_stage(x, y)[1] == "0.45 to 4.61" and first_stage(y) < 7
assert anderson_rubin(y, x) == "0.09 to 0.78"
assert anderson_rubin(x, y) == "1.28 to 10.71"
assert round(1/1.28, 2) == 0.78 and round(1/10.71, 2) == 0.09
# and with inflation as the push
s = np.column_stack([growth, rate, inflation.shift(2)])
y, x, z = s[~np.isnan(s).any(axis=1)].T
y, x, z = y - y.mean(), x - x.mean(), z - z.mean()
line = f.ppf(0.95, 1, n - 2)
assert first_stage(x) < line and anderson_rubin(y, x).startswith("below")
assert first_stage(y) > line and "below" not in anderson_rubin(x, y)
```

=== codechallenge | iv2sls-weak-share | How much of the bias is left?
skills: iv2sls.first-stage-strength
minutes: 12
level: advanced

A study of 600 workers has eight instruments. Compute the first-stage F statistic of the eight together as `F` and the 2SLS estimate as `iv`. Then compute the share of the OLS bias that may remain, as `share`. Means are already taken out, and there are no controls.

```python starter
import numpy as np

rng = np.random.default_rng(11)
n, l = 600, 8
Z = rng.normal(size=(n, l))
taste = rng.normal(size=n)
x = Z @ np.full(l, 0.07) + 0.8*taste + 0.6*rng.normal(size=n)
y = 0.5*x + taste  # the true effect is 0.5
Z, x, y = Z - Z.mean(0), x - x.mean(), y - y.mean()

fitted = ...  # x as the instruments see it
F = ...
iv = ...
share = ...
```

```python tests
P = Z @ np.linalg.solve(Z.T @ Z, Z.T)
right = (x @ P @ x/l)/((x @ x - x @ P @ x)/(n - l - 1))
assert np.allclose(fitted, P @ x), "fitted: the projection of x on Z"
assert np.isclose(F, right), f"F of all eight is {right:.2f}, not {F:.2f}"
assert np.isclose(iv, (P @ x) @ y/((P @ x) @ x)), "2SLS uses the fitted x"
assert np.isclose(share, 1/right), "the share is one over F"
print(f"F = {F:.1f}, so about {share:.0%} of the OLS bias may remain.")
print(f"2SLS says {iv:.2f} and OLS {x @ y/(x @ x):.2f}; the truth is 0.50.")
```

```python solution
import numpy as np

rng = np.random.default_rng(11)
n, l = 600, 8
Z = rng.normal(size=(n, l))
taste = rng.normal(size=n)
x = Z @ np.full(l, 0.07) + 0.8*taste + 0.6*rng.normal(size=n)
y = 0.5*x + taste
Z, x, y = Z - Z.mean(0), x - x.mean(), y - y.mean()

fitted = Z @ np.linalg.lstsq(Z, x, rcond=None)[0]
F = (fitted @ fitted/l)/((x - fitted) @ (x - fitted)/(n - l - 1))
iv = fitted @ y/(fitted @ x)
share = 1/F
```

hint: The fitted x is Z times its least-squares coefficients: `np.linalg.lstsq(Z, x, rcond=None)[0]`.
hint: What the fit explains, over l, against what it leaves, over n − l − 1.
hint: 2SLS is `fitted @ y / (fitted @ x)`, and the share is one over F.
success: The F of the first stage told you how far to trust the second before you looked at it.

=== read | iv2sls-weak-practice | What a careful person reports
skills: iv2sls.weak-instrument-diagnostics, iv2sls.anderson-rubin
minutes: 8
level: advanced

Many readers know one rule about weak instruments: the first-stage $F$ should be above 10. The rule is a useful alarm and a poor licence. It was made for errors of constant variance [@stock2005], and passing it does not make the usual interval right.

**Measure strength with the errors you have.** When errors differ in size or come in clusters, the ordinary $F$ can look strong for the wrong reason. Montiel Olea and Pflueger rescale it so that it keeps its meaning [@montielolea2013].

::: statement The effective F
With the controls taken out, let $\hat v_i$ be the first-stage residuals and $\hat\Omega = \sum_i \hat v_i^2\, z_i z_i'$ (or its clustered form). Then

$$
F_{\text{eff}} = \frac{x'P_Z\,x}{\tr\!\big(\hat\Omega\,(Z'Z)^{-1}\big)}.
$$

With errors of constant variance it is the ordinary $F$. With a single instrument it is the square of the robust first-stage $t$.
:::

::: proof Both special cases
With constant variance $\hat\Omega \approx \sigma_v^2 Z'Z$. The trace is then $\sigma_v^2\tr(I_l) = l\,\sigma_v^2$, and the ratio is $x'P_Zx/(l\,\sigma_v^2)$, the ordinary $F$.

With one instrument $x'P_Zx = \hat\pi^2 \sum z_i^2$ and the trace is $\sum \hat v_i^2 z_i^2 / \sum z_i^2$. Their ratio is $\hat\pi^2$ over $\sum \hat v_i^2 z_i^2 / (\sum z_i^2)^2$, which is the robust variance of $\hat\pi$. That is a squared $t$.
:::

**Widen the interval, or use one that needs no widening.** Lee, McCrary, Moreira and Porter correct the 2SLS standard error with a factor that depends on $F$. In a quarter of the specifications they took from 61 published papers, the corrected 5 % standard errors are at least 49 % larger [@lee2022]. The Anderson–Rubin set needs no correction.

**Do not choose by F.** Trying instruments until $F$ passes 10 keeps the samples in which luck made the first stage look strong. That luck is made of the same noise that biases the second. Angrist and Kolesár show that this habit makes the bias worse and distorts inference [@angrist2023]. They also bring good news. With a single instrument the usual interval is more reliable than its reputation. And one choice is free: go on only if the first stage has the sign you expected. That takes away about half of the bias.

::: example The table a referee wants
| | OLS | 2SLS |
|---|---|---|
| Effect of a year of training on log pay | 0.05 | 0.11 |
| Standard error, clustered by office | (0.002) | (0.04) |
| Anderson–Rubin 95 % set | | 0.04 to 0.24 |
| Effective first-stage F | | 14.2 |
| Instruments, people, offices | | 2, 9,300, 118 |

The numbers are invented, the rows are not. Every claim about the second column can be checked from it.
:::

::: practice The order of work
1. Regress $y$ on the instruments alone. If nothing is visible there, no second stage will conjure it up.
2. Report the effective $F$, with one over it beside it.
3. Print the Anderson–Rubin set next to the 2SLS interval, always, and not only when $F$ is small.
4. With many instruments, compare with a version that uses few. If the answer walks towards OLS as instruments are added, you have seen the bias at work.
5. Write: "The two instruments have an effective $F$ of 14.2. At most about 7 % of the OLS bias remains. The Anderson–Rubin set is 0.04 to 0.24."
:::

The review by Andrews, Stock and Sun is the one to keep at hand [@andrews2019]. The same idea for any set of moment conditions is taught in [When moments barely identify](/lab/generalized-method-of-moments/).

=== quiz | iv2sls-weak-agree | When the two columns agree
skills: iv2sls.weak-instrument-diagnostics
minutes: 3
level: advanced

Twenty valid instruments have a first-stage F of 1.3. OLS gives 0.50 and 2SLS gives 0.46. What is the best reading?

- [ ] OLS was not biased after all, since 2SLS confirms it. :: Agreement is what a weak first stage produces, whether or not OLS is right.
- [x] 2SLS mostly repeats OLS here, so the agreement says little. :: With F at 1.3, about three quarters of the OLS bias is still inside 2SLS.
- [ ] The effect is 0.46, because 2SLS is always the safer number. :: It is safer only when the instruments move x.
- [ ] The instruments must be invalid. :: Nothing here speaks about validity. Valid instruments can be weak.
hint: One over F is the share of the OLS bias that may remain.
explain: One over 1.3 is 0.77. The two columns agree because they are nearly the same estimate.

=== numeric | iv2sls-weak-remains | What is left of the bias
skills: iv2sls.first-stage-strength
minutes: 3
level: advanced

Ten valid instruments have a first-stage F of 5. OLS is too high by 0.30. By about how much is 2SLS too high?

answer: 0.06
tol: 0.005
hint: The share that may remain is one over F.
explain: One fifth of the OLS bias remains: 0.30 / 5 = 0.06.

```python check
answer = 0.30/5
```

=== truefalse | iv2sls-weak-line | A set without an end
skills: iv2sls.anderson-rubin
minutes: 2
level: advanced

An Anderson–Rubin set can be the whole real line and still be a correct 95 % confidence set.

answer: true
hint: What should an honest method say when the instruments say nothing about the effect?
explain: When the first stage fails its own test, the data put no bound on the effect. A finite interval would then be a false promise.

=== multi | iv2sls-weak-safe | What survives a weak first stage
skills: iv2sls.anderson-rubin, iv2sls.weak-instrument-diagnostics
minutes: 4
level: advanced

Which of these keep their meaning however weak a valid instrument is? Choose every one that does.

- [x] The Anderson–Rubin test :: It never uses the first stage.
- [x] The regression of y on the instrument, with its ordinary interval :: It is a plain regression on something exogenous.
- [ ] 2SLS plus and minus 1.96 standard errors :: It assumes that 2SLS is nearly normal around the truth, which is what weakness destroys.
- [ ] The usual interval, shown only when F is above 10 :: Choosing by F keeps the lucky samples and distorts what is left.
hint: Ask of each one whether it needs the instrument to move x.
explain: Whatever divides by the first stage inherits its weakness. The first two never divide by it.

=== case | iv2sls-weak-referee | Ninety-six instruments
skills: iv2sls.weak-instrument-diagnostics, iv2sls.anderson-rubin
minutes: 7
level: advanced

You referee a paper on training for the unemployed. Its instruments are the offices people applied to, times the month they applied. The authors write: "The two columns are close, so selection into training is unimportant."

| Log earnings a year later | OLS | 2SLS |
|---|---|---|
| Weeks of training | 0.021 | 0.019 |
| Standard error | (0.0004) | (0.006) |
| Instruments | | 96 |
| First-stage F | | 2.1 |
| People | | 41,300 |

step: What do you doubt first?
- [x] That the second column says anything the first does not. :: With F at 2.1 nearly half of the OLS bias is still in 2SLS, so the columns are close by construction.
- [ ] The sample: 41,300 people are too few. :: Size is not the matter. Ninety-six instruments share very little movement among them.
- [ ] The OLS standard error, which looks too small. :: It may be, but it does not bear on the authors' sentence.
explain: Closeness is the signature of weak instruments, not evidence against selection.

step: What do you ask for?
- [ ] More instruments, to make 2SLS more precise. :: More faint instruments would bring 2SLS closer still to OLS.
- [x] An Anderson–Rubin set clustered by office, beside a version with fewer, stronger instruments. :: The set stays honest at any strength, and few instruments show whether the answer moves away from OLS.
- [ ] A test of whether OLS and 2SLS differ. :: Two estimates that share the same bias will not differ. The test has almost nothing to find.
explain: Ask for a method that does not depend on the first stage, and for a design that has one.

step: The new Anderson–Rubin set runs from −0.04 to 0.11. What may the paper claim?
- [ ] Training raises earnings by about 2 % a week. :: The set holds that, and also a loss of 4 % and a gain of 11 %.
- [ ] Training has no effect. :: The set holds 0, but it holds large gains as well.
- [x] These instruments cannot say whether a week of training helps or harms. :: That is the finding, and it is worth printing.
explain: An uninformative design is a result about the design. Say it, and look for a better one.
