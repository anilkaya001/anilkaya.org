---
course: iv2sls
module: iv2sls-diagnostics
title: 4 · Diagnostics
summary: What the data can say about your instrument, and the two silences that sound like good news.
---

=== read | iv2sls-diagnostics-01 | Did you need the instrument at all?
skills: iv2sls.endogeneity, iv2sls.two-stage-least-squares
minutes: 10
level: applied

For copper, OLS gives an elasticity of −0.18 and 2SLS gives −0.66, with an error nearly three times as large. If OLS were right you would want it, because it is so much sharper. Can the data choose between the two?

They can try. Wu, and then Hausman, turned the question into a test [@wu1973; @hausman1978]. If $x$ is exogenous and its effect is the same for everyone, both methods aim at the same number. A wide gap between them then speaks against OLS.

## The test is one extra column

Run the first stage and keep its residual $\hat v$, the part of $x$ that the instruments do not explain. Then run OLS of $y$ on $x$ and add $\hat v$ as one more regressor.

::: statement The added residual
In the regression of $y$ on $x$, on the first-stage residual $\hat v$ and on the controls:

1. The slope on $x$ is the 2SLS estimate, exactly.
2. The slope on $\hat v$ tends to $\sigma_{v\varepsilon}/\sigma_v^2$, if the instruments are valid. It is zero when $x$ is exogenous, and only then.

So the $t$ statistic on $\hat v$ tests whether OLS would have done.
:::

::: proof Both parts, by taking one regressor out
Take the controls out of everything. Then $x = \hat x + \hat v$ with $\hat x'\hat v = 0$.

The slope on $x$ uses only what is left of $x$ after a regression on $\hat v$. Since $\hat v'x = \hat v'\hat v$, that regression has slope 1 and leaves $x - \hat v = \hat x$. So the slope on $x$ is $\hat x'y/\hat x'\hat x$, which is 2SLS.

For the second part write the fit as $x\,b + \hat v\,c = \hat x\,b + \hat v\,(b + c)$. The two columns stand at a right angle, so $b + c = \hat v'y/\hat v'\hat v$. With $y = x\beta + \varepsilon$ this tends to $\beta + \sigma_{v\varepsilon}/\sigma_v^2$, while $b$ tends to $\beta$.
:::

The slope on $\hat v$ is the difference between two answers. One comes from the part of $x$ that nobody pushed, the other from the part that the instrument did.

::: aside The same column, where two stages fail
In a logit or a count model, fitted values in place of $x$ give a wrong answer. The added residual can give the right one. Keep the real $x$, put $\hat v$ beside it, and the tangle is held fixed. This is called a control function [@wooldridge2015]. It asks for more than 2SLS does. There the first stage may be any line that moves with $x$. Here it must describe how $x$ came about, which is hard when $x$ is only yes or no.
:::

::: example Copper
The added residual has slope 0.65 with a standard error of 0.22, so $t = 2.9$. If time is a valid instrument, OLS will not do. If time has a road of its own to demand, the test rejects just as loudly. It cannot tell a guilty regressor from a guilty instrument. And where effects differ, a gap may only mean that the two methods [speak about different people](/lab/instrumental-variables-2sls/#iv2sls-late-four).
:::

Hausman gave the gap a simple error of its own. If $x$ is exogenous and the errors have one variance, no linear unbiased method beats OLS. The variance of the gap is then the *difference* of the two variances:

$$ {#eq:gap}
\Var(\hat\beta_{\text{2SLS}} - \hat\beta_{\text{OLS}}) = \Var(\hat\beta_{\text{2SLS}}) - \Var(\hat\beta_{\text{OLS}}).
$$

::: proof Why the variances subtract
Suppose the gap $g = \hat\beta_{\text{2SLS}} - \hat\beta_{\text{OLS}}$ were correlated with the OLS estimate. Its mean is zero, so $\hat\beta_{\text{OLS}} + a\,g$ is unbiased for every $a$, and some small $a$ would make its variance smaller than that of OLS. Nothing beats OLS here, so the correlation is zero. Then $\Var(\hat\beta_{\text{2SLS}}) = \Var(\hat\beta_{\text{OLS}}) + \Var(g)$.
:::

Estimated variances can come out in the wrong order, and then the difference is negative. The extra column has no such trouble. The same subtraction is used in panels, to set [random effects against fixed ones](/lab/panel-fixed-random-effects/#panel-random-effects-04).

## The first silence

Now suppose the test says nothing. Many papers then write: "We find no evidence of endogeneity and report OLS." Try that habit where the truth is known. The instrument has a first-stage $F$ of about 20, which passes the usual rule. The tangle between $x$ and the error is modest, a correlation of 0.2. In 20,000 studies of 1,000 people:

| Habit | The 95 % interval holds the truth in |
|---|---|
| Always report OLS | 0 % |
| Always report 2SLS | 97 % |
| Test first, then choose | 14 % |

The test notices the tangle in 15 % of the studies. In all others it waves OLS through, with an interval that is narrow and wrong. Guggenberger proved that no comfort is to be had here. For relevant settings, a test that follows this habit can reject a true value almost always [@guggenberger2010].

::: pitfall Silence is not an answer
A test with a noisy 2SLS estimate in it has little power. "Not significantly different" often means that 2SLS could not have told them apart. Read the standard error of the gap before you read its $t$.
:::

::: practice Report, do not choose
- Decide on the instrument by argument, before you see the gap. Of 21,000 tests in 25 economics journals, those with instruments showed the worst signs of having been picked for their result [@brodeur2020].
- Print OLS and 2SLS side by side, with the gap and its error.
- If 2SLS is several times larger than OLS, ask why. In most of 67 replicated studies in political science it was larger, and more so the weaker the instrument. In the experimental ones that pattern was missing [@lal2024].
:::

```python check
import numpy as np
rng = np.random.default_rng(4)
R, n, rho, mu2 = 60_000, 1000, .2, 20
c = np.sqrt(1 - rho**2)
v = rng.normal(size=R)
e = rho*v + c*rng.normal(size=R)
x = np.sqrt(mu2) + v
vv, a = rng.chisquare(n - 2, R), rng.normal(size=R)
ve = rho*vv + c*np.sqrt(vv)*a
ee = rho**2*vv + 2*rho*c*np.sqrt(vv)*a + c**2*(a**2 + rng.chisquare(n - 3, R))
xx, xe, EE = x**2 + vv, x*e + ve, e**2 + ee
ols, iv = xe/xx, e/x
so = np.sqrt((EE - ols*xe)/(n - 2)/xx)
si = np.sqrt((EE - 2*iv*xe + iv**2*xx)/(n - 2)/x**2)
t = (ve/vv - iv)/np.sqrt((ee - ve**2/vv)/(n - 3)*(1/vv + 1/x**2))
seen = abs(t) > 1.96
co, ci = abs(ols) < 1.96*so, abs(iv) < 1.96*si
assert abs((x**2/(vv/(n - 2))).mean() - 21) < .5
assert co.mean() < .005 and abs(ci.mean() - .97) < .006
assert abs(seen.mean() - .15) < .008
assert abs(np.where(seen, ci, co).mean() - .14) < .01
```

=== read | iv2sls-diagnostics-02 | What J can hear
skills: iv2sls.overidentification
minutes: 10
level: applied

You have two instruments and one regressor. Each instrument alone gives an answer. If both are innocent, and a year of school is worth the same to everyone, the two answers differ only by luck. So let them testify separately and compare.

That is the idea of Sargan's test [@sargan1958]. Hansen carried it over to [every set of moment conditions](/lab/generalized-method-of-moments/#gmm-overid-01), where it is called $J$ [@hansen1982].

::: statement The J statistic
Let $e = y - x\hat\beta$ be the 2SLS residual with $l$ instruments and one regressor, the controls taken out, and errors of one variance. Regress $e$ on the instruments. Then

$$ {#eq:j}
J = n\,R^2 = \frac{e'P_Z\,e}{e'e/n}.
$$

If every instrument is valid and the effect is the same for everyone, $J$ follows a $\chi^2$ distribution with $l - 1$ degrees of freedom in large samples. With a single instrument $J$ is 0, always.
:::

::: proof With two instruments, J is a squared gap
Take two instruments that are uncorrelated in the sample. Let $\hat\beta_j = z_j'y/z_j'x$ be the answer of each. The strength of each is its share $w_j = (z_j'x)^2/(z_j'z_j\cdot\hat x'\hat x)$, and $w_1 + w_2 = 1$. Then $\hat\beta = w_1\hat\beta_1 + w_2\hat\beta_2$, and $z_j'e = z_j'x\,(\hat\beta_j - \hat\beta)$. So

$$
\begin{aligned}
e'P_Ze &= \sum_j \frac{(z_j'e)^2}{z_j'z_j} = \hat x'\hat x\sum_j w_j(\hat\beta_j - \hat\beta)^2 \\
&= \hat x'\hat x\; w_1w_2\,(\hat\beta_1 - \hat\beta_2)^2.
\end{aligned}
$$

Each answer has variance $\sigma^2/(w_j\,\hat x'\hat x)$, so their gap has variance $\sigma^2/(w_1w_2\,\hat x'\hat x)$. Hence $J$ is the squared gap over its variance, a squared $t$. With one instrument there is no second answer and no gap.
:::

So $J$ hears one thing: disagreement. It does not hear guilt.

## Four worlds

Two fair lotteries each lead some people to stay longer in school. In 10,000 studies of 2,000 people each:

| What is true | First answer | Second answer | J rejects in |
|---|---|---|---|
| Both innocent | 0.30 | 0.30 | 5 % |
| One of them leaks | 0.30 | 0.50 | about 70 % |
| Both leak alike | 0.50 | 0.50 | 5 % |
| Both innocent, but they move different people | 0.50 | 0.10 | nearly all |

Row two is what the test was made for. Rows three and four are what it does as well. In row three both answers are wrong and $J$ is content. In row four both are right and $J$ protests. A year of school is worth 0.50 to the people whom the first lottery moved and 0.10 to the others.

A large $J$ therefore has two fathers, guilt and [people who differ](/lab/instrumental-variables-2sls/#iv2sls-late-four). A small $J$ has three: innocence, a guilt that the instruments share, and a guilt that nobody could contradict. The guilt of one instrument shows only if another has an answer of its own.

::: example The second silence: copper's other witness
The copper data hold a second candidate, an index of manufacturers' inventories. With both instruments $J$ is 0.61, with a $p$-value of 0.43. It sounds like a confirmation of time.

But inventories hardly move the price at all: their own first-stage $F$ is 0.8. Alone they give an elasticity of −0.12 with an error of 0.62, which is no answer. This $J$ says that inventories have no visible road of their own to demand. About time it says nothing. A witness who knows nothing contradicts nobody.
:::

::: pitfall Dropping instruments until J passes
Suppose five instruments give a $J$ that rejects, and you remove one after the other until it stops. You have now chosen the instruments that agree with each other. They may share one leak. And the interval that you print does not know that you were looking.
:::

::: practice Let them speak one at a time
1. Print the answer of each instrument on its own, with its first stage.
2. Ask whether two of them could share a road. Rain in March and rain in April are one witness who speaks twice.
3. If two strong instruments disagree, find out whom each of them moves before you accuse either.
4. Never write that a test has shown an instrument to be valid.
:::

```python check
import numpy as np, statsmodels.api as sm
from scipy.stats import chi2
d = sm.datasets.copper.load_pandas().data
q, p, i, a = [np.log(d[c].to_numpy(float)) for c in
              ("WORLDCONSUMPTION", "COPPERPRICE", "INCOMEINDEX", "ALUMPRICE")]
W = np.column_stack([np.ones(25), i, a])
out = lambda v: v - W @ np.linalg.lstsq(W, v, rcond=None)[0]
stock, time = out(np.log(d["INVENTORYINDEX"].to_numpy(float))), out(d["TIME"].to_numpy(float))
q, p = out(q), out(p)
own = (stock @ q)/(stock @ p)
off = np.sqrt(((q - own*p)**2).sum()/21*(stock @ stock))/abs(stock @ p)
assert round(own, 2) == -0.12 and round(off, 2) == 0.62, (own, off)
b = (stock @ p)/(stock @ stock)
F = b**2*(stock @ stock)/(((p - b*stock)**2).sum()/(25 - 4))
Z = np.column_stack([time, stock])
fit = lambda v: Z @ np.linalg.lstsq(Z, v, rcond=None)[0]
beta = (fit(p) @ q)/(fit(p) @ p)
e = q - beta*p
J = 25*(fit(e) @ e)/(e @ e)
assert round(F, 1) == 0.8 and round(J, 2) == 0.61 and round(chi2.sf(J, 1), 2) == 0.43, (F, J)
rng = np.random.default_rng(3)
n, half = 2000, np.arange(2000) < 1000
def world(worth, leaks, studies=400):
    z1, z2 = (rng.random((2, studies, n)) < .5).astype(float)
    ability = rng.normal(size=(studies, n))
    x = 2*np.where(half, z1, z2) + ability + .9*rng.normal(size=(studies, n))
    y = np.where(half, *worth)*x + 1.2*ability + leaks[0]*z1 + leaks[1]*z2
    y += .6*rng.normal(size=(studies, n))
    z1, z2, x, y = [v - v.mean(1, keepdims=True) for v in (z1, z2, x, y)]
    dot = lambda u, v: (u*v).sum(1)
    A, B, C = dot(z1, z1), dot(z1, z2), dot(z2, z2)
    def P(u, v):
        s, t = dot(z1, u), dot(z2, u)
        return ((C*s - B*t)*dot(z1, v) + (A*t - B*s)*dot(z2, v))/(A*C - B*B)
    e = y - (P(x, y)/P(x, x))[:, None]*x
    J = P(e, e)/(dot(e, e)/n)
    alone = [np.median(dot(z, y)/dot(z, x)) for z in (z1, z2)]
    return *alone, np.mean(J > 3.84)
told = [((.3, .3), (0, 0), .30, .30, .05, .03), ((.3, .3), (0, .2), .30, .50, .70, .08),
        ((.3, .3), (.2, .2), .50, .50, .05, .03), ((.5, .1), (0, 0), .50, .10, .99, .02)]
for worth, leaks, one, two, share, room in told:
    a1, a2, r = world(worth, leaks)
    assert abs(a1 - one) < .02 and abs(a2 - two) < .02 and abs(r - share) < room, (a1, a2, r)
```

=== code | iv2sls-diagnostics-03 | OLS and 2SLS in one regression
skills: iv2sls.endogeneity, iv2sls.two-stage-least-squares
minutes: 10
level: applied

Copper again, with time as the push. Take the first-stage residual, add it to OLS as one more column, and look at two slopes.

One of them you have met before. Say which number you expect on the price.

```python
import numpy as np
import statsmodels.api as sm

d = sm.datasets.copper.load_pandas().data
q, p, income, aluminium = [np.log(d[c].to_numpy()) for c in (
    "WORLDCONSUMPTION", "COPPERPRICE", "INCOMEINDEX", "ALUMPRICE")]
time = d["TIME"].to_numpy()
one = np.ones(len(q))
controls = np.column_stack([one, income, aluminium])

first = sm.OLS(p, np.column_stack([time, controls])).fit()
v = first.resid

ols = sm.OLS(q, np.column_stack([p, controls])).fit()
both = sm.OLS(q, np.column_stack([p, v, controls])).fit()

print(f"OLS, slope on the price              {ols.params[0]:.2f}"
      f"  (se {ols.bse[0]:.2f})")
print(f"with the residual, slope on price    {both.params[0]:.2f}")
print(f"slope on the added residual          {both.params[1]:.2f}"
      f"  (se {both.bse[1]:.2f})")
print(f"its t statistic                      {both.tvalues[1]:.1f}")
print(f"what the discarded part of x says    "
      f"{both.params[0] + both.params[1]:.2f}")
```

The slope on the price has jumped from −0.18 to −0.66. That is 2SLS, found by plain OLS with one more column.

The last line adds the two slopes. It is what consumption does along the part of the price that time does not explain: next to nothing. OLS sits between that answer and the other one, nearer to the one with more movement in it.

```python check
assert abs(ols.params[0] + .18) < .005 and abs(ols.bse[0] - .11) < .005
assert abs(both.params[0] + .66) < .005
assert abs(both.params[1] - .65) < .005 and abs(both.bse[1] - .22) < .005
assert abs(both.tvalues[1] - 2.9) < .06
assert abs(both.params[0] + both.params[1]) < .02
```

=== interactive | iv2sls-diagnostics-04 | Test first, then choose
skills: iv2sls.endogeneity
minutes: 8
level: applied
param: strength | Strength of the instrument μ² | 5 to 200 by 5 | 20
param: people | People in each study | 200 to 4000 by 200 | 1000

Three researchers study the same question. One always reports OLS and one always reports 2SLS. The third runs Hausman's test and reports OLS whenever it is quiet. The lines show how often their 95 % intervals hold the truth, for every degree of tangle between x and the error.

Make the instrument stronger. Does the third researcher's trough disappear? Then keep one instrument and ask four times the people: go from a strength of 50 with 1,000 people to 200 with 4,000.

```python
import numpy as np
import matplotlib.pyplot as plt

mu2, n = {{strength}}, int({{people}})
rng = np.random.default_rng(4)
studies = 2500
# one row for each degree of tangle
tangle = np.linspace(0, 0.9, 31)[:, None]
free = np.sqrt(1 - tangle**2)
shape = (len(tangle), studies)

# The part of x and of the error along the instrument, and off it.
v = rng.normal(size=shape)
e = tangle*v + free*rng.normal(size=shape)
x = np.sqrt(mu2) + v
vv = rng.chisquare(n - 2, shape)
a = rng.normal(size=shape)
ve = tangle*vv + free*np.sqrt(vv)*a
ee = (tangle*np.sqrt(vv) + free*a)**2
ee = ee + free**2*rng.chisquare(n - 3, shape)

# The true effect is 0, so an estimate is its own error.
xx, xe = x**2 + vv, x*e + ve
ols, iv = xe/xx, e/x
se_ols = np.sqrt((e**2 + ee - ols*xe)/(n - 2)/xx)
se_iv = np.sqrt((e**2 + ee - 2*iv*xe + iv**2*xx)/(n - 2))/abs(x)
noise = (ee - ve**2/vv)/(n - 3)
hausman = (ve/vv - iv)/np.sqrt(noise*(1/vv + 1/x**2))

holds_ols = abs(ols) < 1.96*se_ols
holds_iv = abs(iv) < 1.96*se_iv
holds_choice = np.where(abs(hausman) > 1.96, holds_iv, holds_ols)

r = tangle[:, 0]
plt.figure(figsize=(6, 3.7))
plt.plot(r, holds_iv.mean(1), color="C0", label="always 2SLS")
plt.plot(r, holds_ols.mean(1), color="C3", label="always OLS")
plt.plot(r, holds_choice.mean(1), color="C2", label="test, then choose")
plt.axhline(.95, color="C3", ls=":")
plt.ylim(0, 1.05)
plt.xlabel("correlation between x's noise and the error")
plt.ylabel("share of intervals that hold the truth")
plt.legend()
worst = holds_choice.mean(1).argmin()
print(f"at its worst, testing first holds the truth in "
      f"{holds_choice.mean(1)[worst]:.0%} of studies")
print(f"that is at a correlation of {r[worst]:.2f}")
```

A stronger instrument makes the trough shallower, and it never goes away. More people do not fill it. With the same instrument and four times the people it is as deep as before and sits at half the tangle. There is always a tangle too small for the test to see and large enough to spoil OLS. Only an instrument that explains nearly all of $x$ would make this habit safe, and then OLS would hardly be wrong in the first place.

```python check
def trough(mu2, n, studies=6000):
    rng, r = np.random.default_rng(5), np.linspace(0.02, 0.3, 57)[:, None]
    c, s = np.sqrt(1 - r**2), (57, studies)
    v = rng.normal(size=s)
    e, x = r*v + c*rng.normal(size=s), np.sqrt(mu2) + v
    vv, a = rng.chisquare(n - 2, s), rng.normal(size=s)
    ve = r*vv + c*np.sqrt(vv)*a
    ee = (r*np.sqrt(vv) + c*a)**2 + c**2*rng.chisquare(n - 3, s)
    ols, iv = (x*e + ve)/(x**2 + vv), e/x
    so = np.sqrt((e**2 + ee - ols*(x*e + ve))/(n - 2)/(x**2 + vv))
    si = np.sqrt((e**2 + ee - 2*iv*(x*e + ve) + iv**2*(x**2 + vv))/(n - 2))/abs(x)
    t = (ve/vv - iv)/np.sqrt((ee - ve**2/vv)/(n - 3)*(1/vv + 1/x**2))
    held = np.where(abs(t) > 1.96, abs(iv) < 1.96*si, abs(ols) < 1.96*so).mean(1)
    return held.min(), r[held.argmin(), 0]
(d1, r1), (d2, r2), (d3, r3) = trough(50, 1000), trough(200, 4000), trough(200, 1000)
assert abs(d1 - d2) < .02 and abs(r1/r2 - 2) < .35 and d3 > d1 + .15, (d1, r1, d2, r2, d3)
```

=== code | iv2sls-diagnostics-05 | A fifth world, and J is quiet
skills: iv2sls.overidentification
minutes: 11
level: applied

Two lotteries, 2,000 people, 150 studies in each world. The first half of the people respond to the first lottery only, the second half to the second. A year of school is worth 0.30, except where the two halves differ.

Four of the worlds you know. In the fifth the first lottery leaks, and the second hardly moves anyone, as inventories hardly move the price of copper. The leak is as large as in the second world. Will J hear it?

```python
import numpy as np

rng = np.random.default_rng(3)
n, studies = 2000, 150
first_half = np.arange(n) < n//2

def dot(a, b):
    return (a*b).sum(1)

def world(worth, leaks, push):
    z1, z2 = (rng.random((2, studies, n)) < 0.5).astype(float)
    ability = rng.normal(size=(studies, n))
    years = np.where(first_half, push[0]*z1, push[1]*z2) + ability
    years += 0.9*rng.normal(size=(studies, n))
    pay = np.where(first_half, *worth)*years + 1.2*ability
    pay += leaks[0]*z1 + leaks[1]*z2 + 0.6*rng.normal(size=(studies, n))
    return [v - v.mean(1, keepdims=True) for v in (z1, z2, years, pay)]

def testify(z1, z2, x, y):
    a, b, c = dot(z1, z1), dot(z1, z2), dot(z2, z2)
    def explained(u, v):
        # u'Pv for the projection P on the two lotteries
        p, q = dot(z1, u), dot(z2, u)
        return ((c*p - b*q)*dot(z1, v) + (a*q - b*p)*dot(z2, v))/(a*c - b*b)
    beta = explained(x, y)/explained(x, x)
    e = y - beta[:, None]*x
    J = explained(e, e)/(dot(e, e)/n)
    alone = [np.median(dot(z, y)/dot(z, x)) for z in (z1, z2)]
    return *alone, np.mean(J > 3.84)

print("                                  each alone     J rejects")
for name, worth, leaks, push in [
        ("both innocent", (.3, .3), (0, 0), (2, 2)),
        ("one of them leaks", (.3, .3), (0, .2), (2, 2)),
        ("both leak alike", (.3, .3), (.2, .2), (2, 2)),
        ("innocent, people differ", (.5, .1), (0, 0), (2, 2)),
        ("one leaks, one is faint", (.3, .3), (.2, 0), (2, .1))]:
    one, two, rejects = testify(*world(worth, leaks, push))
    print(f"{name:30s} {one:6.2f} {two:6.2f} {rejects:11.0%}")
```

J rejects where one instrument leaks, as it should. It also rejects two innocent lotteries, because they moved people for whom school is worth different amounts. And it accepts two guilty ones, because their leaks agree.

In the fifth world the first answer is as wrong as in the third, and J is as quiet as if all were well. The 0.54 beside it is the middle of 150 wild answers, and they contradict nothing. So print the first stage of each instrument beside every J.

```python check
_, _, silent = testify(*world((.3, .3), (.2, 0), (2, .1)))
_, _, loud = testify(*world((.3, .3), (0, .2), (2, .1)))
assert silent < .12 and loud > .8, (silent, loud)
```

=== quiz | iv2sls-diagnostics-06 | The test was quiet
skills: iv2sls.endogeneity
minutes: 4
level: applied

OLS says that a course raises pay by 9 % (1 %). 2SLS says 17 % (7 %). The added residual has t = 1.2. The authors write: "The test finds no endogeneity, so we report OLS." What do you reply?

- [ ] Agreed: the test has cleared OLS, and OLS is the sharper of the two. :: The test had little chance to see anything, so it cleared nobody.
- [ ] Use the J test instead, which has more power. :: With one instrument J is zero, and with several it asks another question.
- [x] A large bias would have stayed hidden as well. :: The gap is 8 points with an error of 7. Its interval runs from about −6 to 22 points.
- [ ] Report the average of the two, 13 %. :: An average of a sharp biased number and a noisy one has no meaning of its own.
hint: How precisely is the gap itself measured?
explain: Quiet means "I cannot tell". Report both numbers and the gap with its error. The choice of the instrument belongs before the test.

=== quiz | iv2sls-diagnostics-07 | Two laws disagree
skills: iv2sls.overidentification
minutes: 4
level: applied

Two instruments for years of school: a law that keeps pupils at school until 16, and a grant for university. Alone they give 0.15 and 0.06 for a year. Both first stages are strong. J has p = 0.003. What may you conclude?

- [ ] The law breaks the exclusion restriction: the leak is in the larger answer. :: J cannot point at a culprit, and size is no evidence of guilt.
- [ ] The grant is a weak instrument and should be dropped. :: Its first stage is strong, and J does not measure strength.
- [ ] The effect for everyone lies between the two, near 0.10. :: The mixture of two groups' effects need not be anybody's effect.
- [x] One of them leaks, or they moved different people. :: The law moves early leavers and the grant moves students. A year may be worth more to the first. Both explanations fit.
hint: A large J has two fathers.
explain: The people whom each instrument moves differ in a way you can describe. Look at that before you accuse either instrument.

=== numeric | iv2sls-diagnostics-08 | How many errors wide is the gap?
skills: iv2sls.endogeneity
minutes: 5
level: applied

OLS gives 0.50 with a standard error of 0.12. 2SLS gives 0.32 with 0.13. The errors have one variance. Divide the gap, 2SLS minus OLS, by its own standard error under the claim that x is exogenous. Enter it with its sign.

answer: −3.6
tol: 0.1
hint: The variance of the gap is the difference of the two variances.
hint: 0.13² − 0.12² = 0.0025, and its square root is 0.05.
explain: The gap is 0.32 − 0.50 = −0.18, and its error is 0.05, so the ratio is −3.6. The two estimates have wide intervals that overlap, and still the gap is far from zero. They come from the same data and move together.

```python check
answer = (0.32 - 0.50)/(0.13**2 - 0.12**2)**0.5
```

=== quiz | iv2sls-diagnostics-09 | Rain in March, rain in April
skills: iv2sls.overidentification
minutes: 4
level: applied

A study of harvests and conflict uses two instruments, rain in March and rain in April. J has p = 0.72, and the authors write that their instruments are valid. What is the best objection?

- [x] Rain's own road, if it has one, is shared by both months. :: The two answers would be wrong together, they would agree, and J would hear nothing.
- [ ] The p-value has to be above 0.95 to show validity. :: No p-value shows validity. The test can only fail to object.
- [ ] A p-value of 0.72 leaves a 28 % chance that they are invalid. :: A p-value is not the probability of a claim.
- [ ] Both instruments must be weak, or J would have rejected. :: Two strong and innocent instruments also give a small J most of the time.
hint: What would the two answers look like if muddy roads kept armies at home?
explain: J compares answers. Two instruments with the same flaw give the same wrong answer, and the test finds nothing to say.
