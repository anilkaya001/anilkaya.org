---
course: ols
module: ols-controls
title: 6 · What a control does
summary: Holding a thing fixed is arithmetic. Whether to hold it fixed is an argument about causes.
---

=== read | ols-controls-leftover | What is left of class size
skills: ols.omitted-variables
minutes: 11
level: applied

Do smaller classes help? In 1998 California tested its ninth-graders in mathematics. Across 303 school districts, one more pupil for each teacher went with 1.41 points less in the share of pupils above the national median.

Poor districts did worse too. But class size and the share of poor pupils correlate at only 0.08. A test cannot tell that from zero ($p = 0.14$). So poverty may be left out?

Put it in. The slope shrinks from −1.41 to −0.83. A variable that is "not significantly related" to class size has taken away two fifths of it.

## Holding fixed, step by step

What does the regression do when it holds poverty fixed? Three small things.

1. It takes out of class size everything that poverty can predict about it.
2. It takes out of the results everything that poverty can predict about them.
3. It draws the least-squares line through what is left of the one and what is left of the other.

::: statement Frisch, Waugh and Lovell
Split the regressors into $X_1$, the ones you care about, and $X_2$, the controls and the constant. Let $y = X_1\hat\beta_1 + X_2\hat\beta_2 + e$ be the least-squares fit. Let $M_2 = I - X_2(X_2'X_2)^{-1}X_2'$, which leaves of any column what $X_2$ cannot explain. Then the regression of $M_2y$ on $M_2X_1$ has the same coefficients and the same residuals:

$$ {#eq:fwl}
\hat\beta_1 = (X_1'M_2X_1)^{-1}X_1'M_2\,y.
$$
:::

::: proof Four lines
Multiply the fit by $M_2$. The controls explain themselves, so $M_2X_2 = 0$. The residuals of a least-squares fit are unrelated to every regressor, so $X_2'e = 0$ and $M_2e = e$. What remains is

$$
M_2y = M_2X_1\hat\beta_1 + e.
$$

Multiply by $X_1'$. Since $X_1'e = 0$, this gives $X_1'M_2y = X_1'M_2X_1\hat\beta_1$. Solve for $\hat\beta_1$. As $M_2$ is symmetric and $M_2M_2 = M_2$, the result is the least-squares fit of $M_2y$ on $M_2X_1$, and $e$ is what it misses.
:::

Frisch and Waugh showed this in 1933 for trends, and Lovell in 1963 for the seasons of the year [@frisch1933; @lovell1963]. So this is what a control does: **it takes out of x all that it can predict, and the slope is read from what is left.** After poverty, 99 % of the variation in class size is left. After the ethnic composition of the pupils as well, 85 %.

## What the short line had said

::: statement The omitted-variable formula
Let the long regression of $y$ on $x$ and $w$ have the slopes $\hat\beta$ and $\hat\gamma$. Let $\hat\delta$ be the slope of $w$ on $x$, with the same other controls everywhere. Then the short regression, which leaves $w$ out, has the slope

$$ {#eq:ovb}
\hat\beta_{\text{short}} = \hat\beta + \hat\gamma\,\hat\delta,
$$

exactly, in every sample. With several omitted variables the last term is the sum of their products.
:::

::: proof One substitution
Take the other controls out of every variable first, which [eq:fwl] allows. The short slope is $x'y/x'x$. Put $y = \hat\beta x + \hat\gamma w + e$ into it. The result is $\hat\beta + \hat\gamma\,x'w/x'x + x'e/x'x$. The middle ratio is $\hat\delta$, and $x'e = 0$.
:::

::: example Where the two fifths went
A point more of poor pupils goes with 0.74 points less in the results: $\hat\gamma = -0.74$. One more pupil for each teacher goes with 0.78 points more of poor pupils: $\hat\delta = 0.78$. The product is −0.58, and

$$
-1.41 = -0.83 + (-0.74)\times 0.78.
$$

The correlation looks harmless because poverty ranges so widely, by 20 points in standard deviation against 2.2 pupils. The formula does not ask for the correlation. It asks for the product.
:::

So the bias of a missing variable is a product. It is zero when either factor is zero, and it can be large when one factor is "not significant".

| | w goes with a higher y | w goes with a lower y |
|---|---|---|
| w is larger where x is larger | short slope too high | short slope too low |
| w is smaller where x is larger | short slope too low | short slope too high |

::: pitfall "Then we added poverty, and the effect fell by …"
The answer depends on the order. Put the ethnic composition in first, and the slope jumps from −1.41 to +0.33. Add poverty and it ends at −0.36. Start with poverty, and it goes to −0.83 and then to the same −0.36. Use the formula with everything in the long regression instead, as Gelbach proposes [@gelbach2016]. Poverty then accounts for 39 % of the whole change, and the ethnic composition for 61 %, in whichever order you type them.
:::

::: practice In your paper
- Print the slope without and with the controls, side by side.
- Never drop a control because it is not significantly related to x. Multiply the two factors.
- Write: "With poverty and ethnic composition held fixed, the slope shrinks from −1.41 to −0.36 (HC3 standard error 0.31)."
:::

::: aside The same arithmetic elsewhere
[Flows](/flows/market/) draws which shares move together once the market has been taken out of both. That is the leftover of one on the leftover of the other. And when a machine predicts the controls' part instead of a line, the same two leftovers become [double machine learning](/lab/causal-machine-learning/#causalml-orthogonal-floor).
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import t as student
d = sm.datasets.star98.load_pandas().data
y = (100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])).to_numpy()
x, w = d["PTRATIO"].to_numpy(), d["LOWINC"].to_numpy()
E = d[["PERASIAN", "PERBLACK", "PERHISP"]].to_numpy()
f = lambda y, *c: sm.OLS(y, sm.add_constant(np.column_stack(c))).fit()
s, l, a, b = f(y, x), f(y, x, w), f(w, x), f(y, x, w, E)
assert len(y) == 303
assert np.allclose([s.params[1], l.params[1], l.params[2], a.params[1], b.params[1]], [-1.41, -0.83, -0.74, 0.78, -0.36], atol=0.005)
assert round(np.corrcoef(x, w)[0, 1], 2) == 0.08 and round(a.pvalues[1], 2) == 0.14
assert np.isclose(s.params[1], l.params[1] + l.params[2]*a.params[1])
assert abs(1 - l.params[1]/s.params[1] - 0.4) < 0.02
assert round(f(y, x, E).params[1], 2) == 0.33
assert round(100*(1 - f(x, w).rsquared)) == 99 and round(100*(1 - f(x, w, E).rsquared)) == 85
g = np.array([b.params[2 + k]*f(c, x).params[1] for k, c in enumerate([w, *E.T])])
assert np.isclose(g.sum(), s.params[1] - b.params[1])
assert round(100*g[0]/g.sum()) == 39 and round(100*g[1:].sum()/g.sum()) == 61
assert round(b.HC3_se[1], 2) == 0.31 and round(x.std(ddof=1), 1) == 2.2 and round(w.std(ddof=1)) == 20
```

=== interactive | ols-controls-dial | Rich districts, poor districts
skills: ols.omitted-variables
minutes: 6
level: applied
param: right | Extra pupils a teacher has in poor districts | −6 to 6 by 0.5 | 2
param: down | Points by which poor districts score lower | 0 to 40 by 2 | 20
param: effect | True effect of one more pupil | −2 to 2 by 0.1 | −0.8

A simulated state with 400 districts, half of them poor. Inside each half the line is the true one. The third line goes through all districts and has never heard of poverty.

Guess first: what happens to that third line when the state gives poor districts smaller classes, to help them? Then pull the first slider below zero.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(8)
right, down, effect = {{right}}, {{down}}, {{effect}}

n = 400
poor = np.arange(n) % 2  # every other district is poor
size = 22 + 2*rng.normal(size=n) + right*(poor - .5)
result = 60 + effect*(size - 22) - down*poor + 4*rng.normal(size=n)

def fit(y, *columns):
    X = np.column_stack([np.ones(len(y)), *columns])
    return np.linalg.lstsq(X, y, rcond=None)[0]

short = fit(result, size)
held = fit(result, size, poor)
# how much likelier to be poor, for one more pupil
lean = fit(poor, size)[1]

plt.figure(figsize=(6, 3.7))
for p, name, k in [(0, "rich districts", .35), (1, "poor", .8)]:
    mine = poor == p
    plt.scatter(size[mine], result[mine], s=9, color="C0", alpha=k)
    at = np.array([size[mine].min(), size[mine].max()])
    line = held[0] + held[1]*at + held[2]*p
    plt.plot(at, line, color="C1", lw=2)
    plt.text(at[1], line[1], " " + name, color="C1", va="center")
at = np.array([size.min(), size.max()])
plt.plot(at, short[0] + short[1]*at, color="C2", lw=2,
         label="one line through all districts")
plt.legend()
plt.xlim(at[0] - .5, at[1] + 3)
plt.xlabel("pupils for each teacher")
plt.ylabel("pupils above the median, %")
print(f"slope with poverty left out   {short[1]:.2f}")
print(f"slope with poverty held       {held[1]:.2f}")
print(f"the gap {short[1] - held[1]:.2f} is a product: "
      f"{held[2]:.1f} points times {lean:.3f}")
```

Set either of the first two sliders to zero and the gap all but closes: the bias is a product. Give the poor districts smaller classes, and the line through all districts can point up. More pupils for a teacher then look like a blessing, although they do harm in both halves.

```python check
def both(right, down):
    rng = np.random.default_rng(8)
    size = 22 + 2*rng.normal(size=n) + right*(poor - .5)
    result = 60 - .8*(size - 22) - down*poor + 4*rng.normal(size=n)
    return fit(result, size)[1], fit(result, size, poor)[1]
for a in ((0, 20), (2, 0)):
    s, h = both(*a)
    assert abs(s - h) < 0.05, (a, s, h)
s, h = both(-2, 20)
assert s > 1 and abs(h + 0.8) < 0.05
```

=== code | ols-controls-schools | A control in three lines
skills: ols.omitted-variables
minutes: 11
level: applied

The 303 districts, with four controls: the share of poor pupils and the shares of Asian, Black and Hispanic pupils. You will take the controls out of class size and out of the results, and draw a line through what is left.

Predict two things. Will the slope equal that of the full regression, or only come close? Then guess whether more is left of class size or of the results.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# 303 school districts of California in 1998
d = sm.datasets.star98.load_pandas().data
result = (100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])).to_numpy()
size = d["PTRATIO"].to_numpy()  # pupils for each teacher
held = d[["LOWINC", "PERASIAN", "PERBLACK", "PERHISP"]].to_numpy()

def leftover(v, W):
    # what is left of v when W has said all it can
    W = np.column_stack([np.ones(len(v)), W])
    return v - W @ np.linalg.lstsq(W, v, rcond=None)[0]

# Frisch, Waugh and Lovell, in three lines
x = leftover(size, held)
y = leftover(result, held)
b = x @ y/(x @ x)

x0, y0 = size - size.mean(), result - result.mean()
b0 = x0 @ y0/(x0 @ x0)
full = sm.OLS(result, sm.add_constant(np.column_stack([size, held])))
fit = full.fit(cov_type="HC3")
print(f"slope of class size alone        {b0:.2f}")
print(f"leftover on leftover             {b:.2f}")
print(f"the regression with 4 controls   {fit.params[1]:.2f}"
      f"  (HC3 {fit.bse[1]:.2f})")
print(f"left of class size {x @ x/(x0 @ x0):.0%}, "
      f"left of the results {y @ y/(y0 @ y0):.0%}")

plt.figure(figsize=(6, 3.7))
plt.scatter(x0, y0, s=9, color="C3", alpha=.45)
plt.scatter(x, y, s=9, color="C0", alpha=.9)
at = np.array([-6, 6])
plt.plot(at, b0*at, color="C2", lw=2)
plt.plot(at, b*at, color="C1", lw=2)
plt.text(6, b0*6, " alone", color="C2", va="center")
plt.text(6, b*6, " held", color="C1", va="center")
plt.xlim(-8.5, 8)
plt.xlabel("pupils for each teacher, from what is expected")
plt.ylabel("results, from what is expected")
```

The two slopes agree to the last digit. That is not luck: it is the theorem.

The pale cloud is the raw data around its averages. The bright one is what is left. It is squeezed from above and below, since four numbers about the pupils explain 78 % of the results. It is hardly squeezed from the sides, since they explain little of class size.

One warning if you do this by hand. The package that runs the last regression does not know that four controls were taken out. It counts too few coefficients, and its standard error comes out a little too small.

```python check
r = sm.OLS(y, x).fit()
assert np.isclose(r.params[0], fit.params[1])
f1 = full.fit()
assert r.bse[0] < f1.bse[1] and np.isclose(r.bse[0]*np.sqrt(302/297), f1.bse[1])
assert np.allclose(r.resid, f1.resid)
```

=== read | ols-controls-bad | The control that turned a gain into a loss
skills: ols.bad-controls
minutes: 11
level: applied
figure: ols-hands/controls

Half of 4,000 job seekers win a place in a course, by lot. A year later the trained earn 1.06 euros an hour more, with a standard error of 0.11. The lot made the two groups alike, so this could be the end of the paper.

A reviewer wants it to "control for skills". Everyone sat a test after the course, so the score goes in. Now the course *costs* 0.95 euros an hour (0.06).

These data are simulated. The course truly adds 1 euro. The lot was fair, and the control broke it.

## The same score, different people

Take two people with the same score, one trained and one not. The trained one had help. The other got there alone and is probably the abler of the two, and ability is paid. Among those who scored about 1, the untrained have an average ability of 0.45 and the trained of 0.04, in standard deviations.

Holding the score fixed compares exactly such pairs. It undoes the lot.

::: statement What a consequence does as a control
Let $d$ be given by lot. Ability $a$, luck $u$ and noise $v$ are independent of $d$ and of one another. The score is $s = \delta d + a + u$, and pay is $y = \theta d + \lambda s + \kappa a + v$. So $\delta$ is what the course adds to the score. A point of the score adds $\lambda$ to pay, a unit of ability $\kappa$, and the course itself $\theta$. The course raises pay by $\theta + \lambda\delta$ in all, and the regression of $y$ on $d$ tends to that. With $s$ as a control, the coefficient of $d$ tends to

$$ {#eq:bad}
\theta - \kappa\,\delta\,r, \qquad r = \frac{\Var(a)}{\Var(a) + \Var(u)}.
$$
:::

::: proof Ability, guessed from the score
Given $d$ and $s$, you also know $s - \delta d = a + u$. The best linear guess of ability from it is $r\,(s - \delta d)$. Put this into the equation for pay:

$$
y = (\theta - \kappa\delta r)\,d + (\lambda + \kappa r)\,s + \text{rest}.
$$

The rest is unrelated to $d$ and $s$, so these are the coefficients of the regression.
:::

In the simulation $\theta = 0$, $\lambda = \delta = 1$, $\kappa = 2$ and $r = \frac12$. The whole effect is 1, and [eq:bad] says −1.

Two different things went wrong. The score is a step on the way from the course to pay. Holding it fixed takes out the part of the effect that runs through it. That alone would have left the direct effect, which is 0. The score is also a consequence of ability. Holding it fixed ties ability to the course, and that is new bias.

## Which variables belong in?

| The variable is | Here, for example | Put it in? |
|---|---|---|
| a cause of both x and y (a confounder) | ability, if there had been no lot | yes: leaving it out is the bias |
| a noisy record of such a cause | a short test before the course | yes, but only a part of the bias goes |
| a cause of y alone | age | yes, if you like: the error shrinks |
| a cause of x alone | living next door to the course | no: the error grows, and so does any bias that is left |
| on the way from x to y (a mediator) | the score after the course | no: it takes part of the effect away |
| a consequence of x and of something behind y (a collider) | having a job when asked | no: it creates bias where none was |

A good first rule is to use only what was settled before x. It keeps out the last two rows, but not the cause of x alone. Take a world in which x does nothing, and something unseen drives both x and y. The slope is 0.33. Hold fixed a variable that moves only x, and the slope grows to 0.50. The control took away the harmless movement of x and left the harmful part.

Noise in a control is easy to forget. In another world x does nothing either, and ability drives x and y. The slope is 0.50. Hold ability fixed and it is zero. Hold a test fixed that is half ability and half luck, and it is still 0.33. Westfall and Yarkoni show how often such remains pass for findings, above all in large samples [@westfall2016].

So no test on the data can choose the controls for you. The table is about causes. Cinelli, Forney and Pearl go through a whole series of cases with arrows [@cinelli2022].

::: pitfall Leaving people out is a control too
Ask about pay only those who found work, and you have held "found work" fixed. In a simulated town talent and connections are unrelated. Among the sixth who were hired, more connections go with less talent, at a slope of −0.55. Elwert and Winship collect such cases [@elwert2014]. Experiments are not immune. Montgomery, Nyhan and Torres report that leading journals of political science often publish experiments analysed in this way [@montgomery2018].
:::

::: practice Do not read the controls
A control is there to make x comparable. Nothing was done to make the control itself comparable. In a simulated world x has an effect of 1 and the control has none. The regression finds 1.00 for x and 0.50 for the control, because something unseen drives the control and y.

- Say for each control why it comes before x and what it blocks.
- Mark controls as controls, or leave their coefficients out of the table [@hunermund2023]. Reading them as effects is known as the Table 2 fallacy [@westreich2013].
- Write: "We hold schooling and pay before the course fixed. The test score comes after it and is reported as an outcome."
:::

```python check
import numpy as np
import statsmodels.api as sm
f = lambda y, *c: sm.OLS(y, np.column_stack([np.ones(len(y)), *c])).fit()
rng = np.random.default_rng(1)
m = 4000
a = rng.normal(size=m)
d = (rng.permutation(m) < m//2)*1.0
s = d + a + rng.normal(size=m)
y = 12 + s + 2*a + rng.normal(size=m)
p, q = f(y, d), f(y, d, s)
assert np.allclose([p.params[1], p.HC3_se[1], q.params[1], q.HC3_se[1]], [1.06, 0.11, -0.95, 0.06], atol=0.006)
near = abs(s - 1) < 0.25
assert round(a[near & (d == 0)].mean(), 2) == 0.45 and round(a[near & (d == 1)].mean(), 2) == 0.04
rng = np.random.default_rng(1)
n = 300000
z, u = rng.normal(size=(2, n))
x = z + u + rng.normal(size=n)
y = u + rng.normal(size=n)
assert abs(f(y, x).params[1] - 1/3) < 0.01 and abs(f(y, x, z).params[1] - 0.5) < 0.01
x, y = u + rng.normal(size=(2, n))
test = u + rng.normal(size=n)
got = [f(y, x).params[1], f(y, x, test).params[1], f(y, x, u).params[1]]
assert np.allclose(got, [1/2, 1/3, 0], atol=0.01), got
w = u + rng.normal(size=n)
x = w + rng.normal(size=n)
y = x + u + rng.normal(size=n)
assert np.allclose(f(y, x, w).params[1:], [1, 0.5], atol=0.01)
tal, con = rng.normal(size=(2, n))
hired = tal + con + 0.5*rng.normal(size=n) > 1.5
assert abs(hired.mean() - 1/6) < 0.012 and abs(f(tal[hired], con[hired]).params[1] + 0.55) < 0.015
```

=== read | ols-controls-whose | Whose effect does it report?
skills: ols.coefficient-interpretation
minutes: 10
level: advanced

Two towns give places on a course by lot. In the large one 10,000 people apply and 5 % get in. In the small one 1,000 apply and half get in. The course adds 1 euro an hour in the large town and 4 euros in the small one.

You regress pay on the course and hold the town fixed, as you must. Which number comes out?

| Average effect | Euros an hour |
|---|---|
| for all who applied | 1.27 |
| for those who got a place | 2.50 |
| the regression | 2.03 |

The lots were fair and the control is the right one. Still the number belongs to nobody on the list. So whose is it?

::: statement What a regression weighs
Let $d$ be given to a share $p_g$ of the $n_g$ members of group $g$. Let $\hat\tau_g$ be the average outcome of those who got it minus that of the others, inside $g$. The regression of $y$ on $d$ and a dummy for every group has the coefficient

$$ {#eq:mixed}
\hat\tau = \frac{\sum_g \omega_g\,\hat\tau_g}{\sum_g \omega_g}, \qquad \omega_g = n_g\,p_g(1 - p_g),
$$

exactly, in every sample.
:::

::: proof What is left of a yes and a no
By Frisch, Waugh and Lovell only what the dummies leave of $d$ counts. That is $d_i - p_g$: for those who got a place $1 - p_g$, and for the others $-p_g$. So

$$
\hat\tau = \frac{\sum_i (d_i - p_g)\,y_i}{\sum_i (d_i - p_g)^2}.
$$

Group $g$ has $n_gp_g$ members of the first kind and $n_g(1-p_g)$ of the second. It adds $n_gp_g(1-p_g)$ times the difference of the two averages to the top. To the bottom it adds $n_gp_g(1-p_g)^2 + n_g(1-p_g)p_g^2 = n_gp_g(1-p_g)$.
:::

**The regression listens to a group by its size and by how mixed it is.** The large town is ten times as large. But $p(1-p)$ is 0.05 there and 0.25 in the small one, so the weights are 475 and 250. A town where everybody gets a place has the weight zero, and so has a town where nobody does.

These weights are not foolish. When the spread is even, they are the inverse variances of the $\hat\tau_g$, up to a constant. They give the sharpest average there is, for a reader who does not mind whose average it is.

Such a coefficient mixes the effect on the treated with the effect on the untreated. Słoczyński showed in 2022 that the smaller of the two groups gets the larger weight [@sloczynski2022]. Here 9 % of all applicants got a place, and their effect enters with 66 %.

## Two courses at once

Now let the towns offer two courses, A and B, again by lot, to 1,000 people each. A does nothing, in either town. B adds 4 euros an hour in the second town and nothing in the first.

| | Town 1 | Town 2 |
|---|---|---|
| get a place in A | 10 % | 60 % |
| get a place in B | 10 % | 30 % |

Regress pay on A, on B and on a dummy for the town. The useless course A gets −0.90 euros an hour.

There is no noise in this example, and nothing was left out. What went wrong? The regression holds B fixed as well, with one number for both towns. But "not in B" says something else about A in each town. In the first, 11 % of such people are in A, in the second 86 %. What is left of A still goes with B, up in one town and down in the other. A part of B's effect is booked on A.

::: statement Contamination
Hold the groups fixed by dummies. There are two treatments, A and B, and nobody gets both. Let $\tau_{B,g}$ be the effect of B in group $g$. The coefficient of A is then a weighted average of the effects of A in the groups, plus $\sum_g \lambda_g\,\tau_{B,g}$. The weights of the average are not negative. The $\lambda_g$ add up to zero, so the second part vanishes when B does the same in every group. It vanishes as well when every group has the same shares.
:::

::: proof Feed it A, then feed it B
The coefficient of A is linear in $y$. So give it outcomes that you know.

Take A itself as the outcome. The fit is perfect, with a one for A. So the weights on the effects of A add up to one. Take B itself. The fit is perfect again, with a zero for A. So $\sum_g \lambda_g = 0$, and only differences between the groups remain.

No weight on A is negative. Let $a$ and $b$ be the shares of A and B in a group. Nobody is in both, so A falls with B, by at most one. Take what the regression leaves of A and add it up over those in A. For each member of the group that is at least $a(1 - a - b)$, which is not below zero.

If the shares are the same everywhere, one number describes in each group how A goes with B. Then what is left of A is unrelated to B inside every group, and each $\lambda_g$ is zero.
:::

Goldsmith-Pinkham, Hull and Kolesár described this in 2024 [@goldsmith2024]. In nine published studies it mattered in observational data, and less in experiments, where the shares differ little.

::: practice When effects may differ
- Print a line for each group: its size, the share treated, its effect, and its weight in the regression. Aronow and Samii show how to do this with any controls [@aronow2016].
- Say whose average you want, and compute it from the $\hat\tau_g$. For all applicants the weight is $n_g$, for the treated $n_gp_g$.
- With several treatments, compare each one with those who got none, and leave the others out. For course A that gives exactly zero.
- Hold places *and* years fixed, and some weights can turn negative even with one treatment. That is the [staggered law](/lab/difference-in-differences/#did-staggered-weights).
:::

```python check
import numpy as np
def towns(size, share, effect, base=(15, 12)):
    # exact worlds without noise: share and effect hold a row for each course
    rows, y = [], []
    for g, n in enumerate(size):
        count = [round(n*s[g]) for s in share]
        for k, m in enumerate(count + [n - sum(count)]):
            r = np.zeros((m, len(share) + len(size)))
            r[:, len(share) + g] = 1
            if k < len(share):
                r[:, k] = 1
            rows.append(r)
            y.append(np.full(m, base[g] + (effect[k][g] if k < len(share) else 0.0)))
    return np.vstack(rows), np.concatenate(y)
X, y = towns((10000, 1000), [(.05, .5)], [(1, 4)])
b = np.linalg.lstsq(X, y, rcond=None)[0][0]
n, p, t = np.array([10000, 1000]), np.array([.05, .5]), np.array([1, 4])
w = n*p*(1 - p)
assert np.allclose(w, [475, 250]) and np.isclose(b, w @ t/w.sum()) and round(b, 2) == 2.03
every, treated, rest = n @ t/n.sum(), (n*p) @ t/(n @ p), (n*(1 - p)) @ t/(n @ (1 - p))
assert round(every, 2) == 1.27 and round(treated, 2) == 2.50
assert round(100*(n @ p)/n.sum()) == 9 and round(100*(b - rest)/(treated - rest)) == 66
X, y = towns((1000, 1000), [(.1, .6), (.1, .3)], [(0, 0), (0, 4)])
assert round(np.linalg.lstsq(X, y, rcond=None)[0][0], 2) == -0.90
assert round(100*.1/.9) == 11 and round(100*.6/.7) == 86
alone = X[:, 1] == 0
assert abs(np.linalg.lstsq(X[alone][:, [0, 2, 3]], y[alone], rcond=None)[0][0]) < 1e-9
same = y - 4*X[:, 1]*X[:, 3] + 4*X[:, 1]
assert abs(np.linalg.lstsq(X, same, rcond=None)[0][0]) < 1e-9
X, y = towns((1000, 1000), [(.1, .1), (.3, .3)], [(0, 0), (0, 4)])
assert abs(np.linalg.lstsq(X, y, rcond=None)[0][0]) < 1e-9
# the weights on A's own effects: never negative, and they add up to one
own = [np.linalg.lstsq(*towns((1000, 1000), [(.1, .6), (.1, .3)], [e, (0, 0)], (0, 0)), rcond=None)[0][0] for e in ((1, 0), (0, 1))]
assert min(own) >= 0 and np.isclose(sum(own), 1)
```

=== read | ols-controls-strength | How strong would it have to be?
skills: ols.omitted-variables, ols.bad-controls
minutes: 12
level: advanced

With poverty held fixed, one more pupil for each teacher goes with 0.83 points less. The t statistic is −3.1. A sceptic says that something was not measured.

That is always true. The useful question is how strong it would have to be. Two numbers describe a hidden variable $z$. One is the share it explains of what is left of x, after the controls. The other is the share it explains of what is left of y, after x and the controls. Such a share of a leftover is called a partial $R^2$.

::: statement How far a hidden variable can move a slope
Let $\hat\beta$, with its ordinary standard error $\se$ and $\nu$ degrees of freedom, come from the regression of $y$ on $x$ and controls. Let $R_x^2$ and $R_y^2$ be the two partial shares of a hidden $z$. Had $z$ been put in, the slope would have moved by exactly

$$ {#eq:move}
\abs{\hat\beta - \hat\beta_z} = \se\,\sqrt{\nu}\;\sqrt{\frac{R_y^2\,R_x^2}{1 - R_x^2}}.
$$

Several hidden variables with these joint shares can move it by no more than that.

Give both shares the same value and let the move be the whole slope. The value that does it is the **robustness value**

$$ {#eq:rv}
\text{RV} = \tfrac12\Big(\sqrt{f^4 + 4f^2} - f^2\Big), \qquad f = \frac{\abs{t}}{\sqrt{\nu}}.
$$
:::

::: proof From the product to the shares
Take the controls out of everything. By the omitted-variable formula the move is $\hat\gamma\hat\delta$. Here $\hat\gamma$ is the slope of $z$ in the long regression, and $\hat\delta$ the slope of $z$ on $x$. Write $y^*$ and $z^*$ for what is left of $y$ and $z$ after $x$.

A squared slope is a share times a ratio of variances. So $\hat\delta^2 = R_x^2\,\Var(z)/\Var(x)$. By Frisch, Waugh and Lovell $\hat\gamma$ is the slope of $y^*$ on $z^*$, so $\hat\gamma^2 = R_y^2\,\Var(y^*)/\Var(z^*)$. And $\Var(z^*) = (1 - R_x^2)\Var(z)$. Multiply:

$$
\hat\gamma^2\hat\delta^2 = \frac{R_y^2R_x^2}{1 - R_x^2}\cdot\frac{\Var(y^*)}{\Var(x)}.
$$

The ordinary standard error satisfies $\se^2 = \Var(y^*)/(\nu\Var(x))$. That gives [eq:move].

Several hidden variables enter $y$ as one mix. The mix has the joint share $R_y^2$, and it explains no more of x than all of them together. As [eq:move] grows with $R_x^2$, it is then an upper bound.

Now set $R_x^2 = R_y^2 = r$ and the move to $\abs{\hat\beta} = \abs{t}\,\se$. Then $r/\sqrt{1 - r} = f$, or $r^2 + f^2r - f^2 = 0$. Its positive root is [eq:rv].
:::

Cinelli and Hazlett gave the formula this form in 2020 [@cinelli2020]. For class size $f = 3.14/\sqrt{300} = 0.18$ and the robustness value is 0.17. A hidden variable that explains 17 % of what is left on both sides would take the whole slope away. One that is weaker on both sides cannot. To push $t$ below 1.96, 7 % on both sides is enough.

::: example Three hidden variables, found
Suppose nobody had recorded the shares of Asian, Black and Hispanic pupils. Together they explain 15 % of what is left of class size and 26 % of what is left of the results. One variable with these shares would move the slope by 0.97, which is more than all of it. The three move it by 0.47, from −0.83 to −0.36. Only the mix counts in which they enter the results, and it explains 4 % of what is left of class size. The number 0.17 had said it in advance: this slope is within reach.
:::

## A large t is not a sturdy result

Hold t at 3 and let the sample grow:

| Degrees of freedom | Robustness value at t = 3 |
|---|---|
| 100 | 26 % |
| 1,000 | 9 % |
| 30,000 | 1.7 % |

All three have nearly the same p-value. In the largest sample a hidden variable that explains less than 2 % on each side is enough to undo the result. Large samples make small effects significant, and small effects are easy to imitate.

## The older measure, and a warning of 2026

Many papers print Oster's $\delta$ instead [@oster2019], built on an idea of Altonji, Elder and Taber [@altonji2005]. It asks how much more strongly than the recorded controls the unrecorded ones must go with x, to bring the effect to zero. The answer needs a guess of the $R^2$ that all of them together would reach. The usual guess is 1.3 times the $R^2$ at hand. Then $\delta$ is 4.4 for class size, with poverty as the recorded control. The usual bar is 1, so that sounds safe.

Masten and Poirier proved in 2026 that a large $\delta$ does not protect the sign [@masten2026]. Once the unrecorded variables count as much as the recorded ones, the data always allow an effect of the opposite sign. Only a limit on the size of the bias can rule that out.

::: pitfall "Nothing unseen could matter as much as poverty"
Poverty explains 69 % of the results, but only 0.7 % of class size. Measured against it, nothing looks dangerous. Yet the ethnic composition was. Compare a hidden variable with your controls on both sides, and remember that such comparisons mislead when done by eye. Cinelli and Hazlett give bounds for them.
:::

::: practice Beside the standard error
- Print the robustness value next to t.
- Name the two or three things you fear most, and say how strong they could be on each side.
- Write: "A hidden variable would have to explain 17 % of what is left of both class size and results to remove the slope. Poverty explains 0.7 % and 69 %."
- For effects estimated with machine learning the same question has been answered since 2022 [@chernozhukov2022].
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.star98.load_pandas().data
y = (100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])).to_numpy()
x, w = d["PTRATIO"].to_numpy(), d["LOWINC"].to_numpy()
E = d[["PERASIAN", "PERBLACK", "PERHISP"]].to_numpy()
f = lambda y, *c: sm.OLS(y, sm.add_constant(np.column_stack(c))).fit()
rv = lambda t, nu: (lambda f: (np.sqrt(f**4 + 4*f*f) - f*f)/2)(abs(t)/np.sqrt(nu))
part = lambda big, small: 1 - big.ssr/small.ssr
s, l = f(y, x), f(y, x, w)
assert round(l.tvalues[1], 1) == -3.1 and l.df_resid == 300 and round(rv(l.tvalues[1], 300), 2) == 0.17
rx, ry = f(x, w).rsquared, part(l, s)
assert round(100*rx, 1) == 0.7 and round(100*ry) == 69
move = s.bse[1]*np.sqrt(s.df_resid)*np.sqrt(ry*rx/(1 - rx))
assert np.isclose(move, abs(s.params[1] - l.params[1]))
ex, ey = part(f(x, w, E), f(x, w)), part(f(y, x, w, E), l)
assert round(100*ex) == 15 and round(100*ey) == 26 and round(f(y, x, w, E).params[1], 2) == -0.36
most = lambda rx, ry: l.bse[1]*np.sqrt(300)*np.sqrt(ry*rx/(1 - rx))
mix = E @ f(y, x, w, E).params[3:]
mx, my = part(f(x, w, mix), f(x, w)), part(f(y, x, w, mix), l)
moved = abs(f(y, x, w, E).params[1] - l.params[1])
assert round(most(ex, ey), 2) == 0.97 and round(moved, 2) == 0.47
assert round(100*mx) == 4 and np.isclose(my, ey) and np.isclose(most(mx, my), moved)
fa = abs(l.tvalues[1])/np.sqrt(300) - 1.96/np.sqrt(299)
assert round(100*(np.sqrt(fa**4 + 4*fa**2) - fa**2)/2) == 7
assert [round(1000*rv(3, nu)) for nu in (100, 1000, 30000)] == [258, 90, 17]
g = w*l.params[2]
pi = f(x, w).fittedvalues
v, c = np.var, np.cov(x, g, bias=True)[0, 1]
B, top = l.params[1], min(1.3*l.rsquared, 1)
f0 = -B*v(x - pi)*(v(g) + 2*B*c + B*B*v(pi))
f1 = (top - l.rsquared)*v(y)*(c + B*v(pi)) + B*B*v(x - pi)*(c + B*v(pi))
assert round(-f0/f1, 1) == 4.4
```

=== codechallenge | ols-controls-value | Pretend that nobody recorded poverty
skills: ols.omitted-variables
minutes: 14
level: advanced

Take the short regression of the results on class size, with the slope −1.41. Poverty is the hidden variable, except that here you can look behind the curtain.

Compute the share of class size that poverty explains as `r2_x`. Compute the share of what class size leaves of the results that poverty explains as `r2_y`. From these two and the short regression alone, predict how far the slope will move, as `move`.

Then take the long regression, with poverty in, and compute its robustness value as `rv`.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.star98.load_pandas().data
result = (100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])).to_numpy()
size, poor = d["PTRATIO"].to_numpy(), d["LOWINC"].to_numpy()

def fit(y, *columns):
    return sm.OLS(y, sm.add_constant(np.column_stack(columns))).fit()

short = fit(result, size)
long = fit(result, size, poor)
# useful: .params[1], .bse[1], .tvalues[1], .df_resid, .rsquared, .ssr

r2_x = ...
r2_y = ...
move = ...
rv = ...
```

```python tests
assert np.isclose(r2_x, fit(size, poor).rsquared), \
    "r2_x: the R² of class size on poverty"
assert np.isclose(r2_y, 1 - long.ssr/short.ssr), \
    "r2_y: by what share does poverty shrink the sum of squares?"
real = abs(short.params[1] - long.params[1])
assert np.isclose(abs(move), real), \
    f"the slope moves by {real:.3f}, your formula says {abs(move):.3f}"
f = abs(long.tvalues[1])/np.sqrt(long.df_resid)
assert np.isclose(rv, (np.sqrt(f**4 + 4*f*f) - f*f)/2), \
    "rv: f is |t| of the long regression over the root of its df"
print(f"Poverty explains {r2_x:.1%} of class size and {r2_y:.0%} of the "
      f"rest.\nPredicted move {abs(move):.3f}, real move {real:.3f}. "
      f"Robustness value {rv:.2f}.")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.star98.load_pandas().data
result = (100*d["NABOVE"]/(d["NABOVE"] + d["NBELOW"])).to_numpy()
size, poor = d["PTRATIO"].to_numpy(), d["LOWINC"].to_numpy()

def fit(y, *columns):
    return sm.OLS(y, sm.add_constant(np.column_stack(columns))).fit()

short = fit(result, size)
long = fit(result, size, poor)

r2_x = fit(size, poor).rsquared
r2_y = 1 - long.ssr/short.ssr
scale = short.bse[1]*np.sqrt(short.df_resid)
move = scale*np.sqrt(r2_y*r2_x/(1 - r2_x))
f = abs(long.tvalues[1])/np.sqrt(long.df_resid)
rv = (np.sqrt(f**4 + 4*f**2) - f**2)/2
```

hint: `r2_x` is the plain R² of `fit(size, poor)`. `r2_y` is one minus the ratio of the two sums of squares, `.ssr`.
hint: The move is `short.bse[1]*np.sqrt(short.df_resid)` times the root of `r2_y*r2_x/(1 - r2_x)`.
hint: For the robustness value start with `f = abs(long.tvalues[1])/np.sqrt(long.df_resid)`.
success: Two shares and one standard error told you the move before you ran the long regression.

=== quiz | ols-controls-table | The coefficient nobody asked about
skills: ols.bad-controls
minutes: 3
level: applied

A study asks what a course does to pay. It holds schooling, age and region fixed, chosen to make the trained and the untrained comparable. The course has a coefficient of 0.06 (0.02), a year of schooling 0.09 (0.01). What may you say about the 0.09?

- [x] It served the comparison and is not itself an effect. :: That was its task. Its own coefficient mixes schooling with whatever goes along with it.
- [ ] A year of school raises pay by about 9 %, with great precision. :: The small error measures noise. Nobody made people with more and less schooling comparable.
- [ ] It is the effect of schooling with the course held fixed. :: It would be, if nothing unseen drove schooling and pay. The controls were not chosen for that.
- [ ] It is not the question, so schooling should be dropped. :: Dropping it could bias the coefficient that is the question.
hint: For which variable were the controls chosen?
explain: One regression answers one causal question. The controls serve it, and their coefficients are by-products.

=== numeric | ols-controls-moved | The robots and the size of the firm
skills: ols.omitted-variables
minutes: 4
level: applied

Firms with one more robot pay 3.0 % more. With the number of employees held fixed, 100 employees more go with 2.0 % more pay. A firm with one more robot has on average 40 employees more. By how many per cent does pay rise with one more robot, once size is held fixed?

answer: 2.2
tol: 0.05
unit: %
hint: Short slope = long slope + (effect of size) × (size that comes with a robot).
hint: Forty employees are worth 0.4 × 2.0 %.
explain: The size of the firm brings 0.4 × 2.0 = 0.8 points along. What is left for the robot is 3.0 − 0.8 = 2.2 %.

```python check
answer = 3.0 - 2.0*40/100
```

=== multi | ols-controls-choose | Smoking and the weight of a child
skills: ols.bad-controls
minutes: 5
level: applied

You study how much smoking during a pregnancy lowers the weight of the child at birth. Which of these may be held fixed? Choose every one.

- [x] The mother's schooling and income before the pregnancy :: They go with smoking and with weight, and both were settled before.
- [x] The mother's height :: It moves the weight and hardly the smoking. Holding it fixed shrinks the error.
- [ ] The length of the pregnancy :: Smoking may shorten it. Holding it fixed takes away part of the harm.
- [ ] Whether the child was in intensive care :: That is a consequence. Among such children, those of non-smokers often had another serious problem.
- [ ] The tax on cigarettes in her region :: It moves smoking and nothing else. Holding it fixed leaves more of the unseen in what remains.
hint: Which were settled before she smoked, and do more than move the smoking?
explain: Common causes must be held, causes of the outcome may be. Steps on the way, consequences and pure causes of x stay out.

=== case | ols-controls-gap | The pay gap that vanished
skills: ols.bad-controls, ols.omitted-variables
minutes: 8
level: applied

A firm of 6,200 people reports on pay. Its analysts regress the logarithm of pay on a dummy for women and add controls from left to right.

| | (1) | (2) | (3) |
|---|---|---|---|
| Women | −0.14 | −0.11 | −0.02 |
| Standard error (HC3) | (0.01) | (0.01) | (0.01) |
| Age and schooling | | yes | yes |
| Job grade | | | yes |
| Share of women in the top grades | | | 14 % |

The press release says: "Once like is compared with like, the gap is 2 %. We pay women fairly."

step: What does column 3 compare?
- [x] Women and men whom the firm has put into the same grade. :: The grade is itself an outcome of how the firm treats people.
- [ ] Women and men who do the same work, so it is the fair comparison. :: It is fair about pay inside a grade. It is silent about who gets into the grade.
- [ ] Women and men with the same talent. :: Talent is not in the table. If promotion is harder for women, those in a grade may be the more talented.
explain: The grade lies on the way from being a woman in this firm to being paid. Holding it fixed takes that part of the gap out of sight.

step: The gap falls from 0.11 to 0.02 when the grade goes in. What does that fall tell you?
- [ ] That job grade was a confounder, and column 2 was biased. :: A confounder comes before both. Nobody is a woman because of her grade.
- [x] That most of the gap arises in who reaches which grade. :: By the omitted-variable formula, 0.09 of the gap is grade: how it is paid times how it differs.
- [ ] That there are too many controls. :: The number is not the matter. The place of this one is.
explain: The formula splits the gap of column 2 into 0.02 inside grades and 0.09 between them. Both parts belong in the report.

step: What do you ask the firm to publish?
- [ ] Column 3 alone, with its standard error. :: It answers a narrower question than the press release claims.
- [ ] Column 1 alone, because every control hides a part of the truth. :: Age and schooling were settled before the firm hired anyone, and holding them fixed is reasonable.
- [x] Columns 2 and 3, and a regression for promotion. :: The gap, the part inside grades, and the step where the rest arises.
explain: Report the whole gap, the gap inside grades, and what the firm does about promotion. The sentence is: "Inside a grade women earn 2 % less. They reach the higher grades less often, and that accounts for the other 9 points."
