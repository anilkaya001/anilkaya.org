---
course: iv2sls
module: iv2sls-designs
title: 7 · Judges, shares and shifts
summary: Where today's pushes come from: the luck of a rota, and shocks that reach some places more than others.
---

=== read | iv2sls-designs-judges | Which judge did you get?
skills: iv2sls.examiner-designs
minutes: 9
level: advanced
figure: iv2sls-hands/designs

Two men are charged with the same offence on the same morning. A rota sends one to a judge who holds 55 % of defendants until trial. It sends the other to a judge who holds 30 %. The rota knows nothing about either man. So part of what happens to them next was decided by luck, and luck is what an instrument is made of.

Kling used the sentencing habits of randomly assigned judges to ask what longer prison terms do to earnings [@kling2006]. Dobbie, Goldin and Yang used bail judges. They found that being held before trial makes a conviction more likely, mostly through more guilty pleas [@dobbie2018]. The design works wherever a rota meets people with habits: patent examiners, doctors on call, caseworkers.

The instrument is the judge's strictness. You estimate it from past decisions: the share of defendants that this judge holds. A trap is waiting there.

## Your own case is in the average

A judge's rate is computed from that judge's cases, and yours is one of them. If you were held, the rate is a little higher because of *you*. So the instrument contains a piece of the treatment, and with it the reasons for which you were held.

How bad can it be? Take a hundred judges who are exactly alike, with 50 cases each. On paper their rates still differ, by some 7 points, because 50 cases are few. That spread is noise, and there is nothing to learn from which judge you got. Here is what the computer says, in a simulated court where being held costs a person 0.20 in later pay and OLS says −0.68.

| Judges | Strictness from | First-stage F | 2SLS |
|---|---|---|---|
| All alike | All cases of your judge, yours too | 101 | −0.69 |
| All alike | The judge's other cases | 1 | noise |
| Rates 5 points apart | All cases of your judge, yours too | 153 | −0.51 |
| Rates 5 points apart | The judge's other cases | 16 | −0.17 |

A hundred identical judges make a first stage of 101. It is made of nothing but your own decision looking back at you. Enter the same judges as 99 dummies, and their $F$ is 1. Packed into one column, the noise of 99 numbers passes for one strong instrument.

Each row is the middle of 200 such courts. How far a single court strays from it is the question of [the next lesson](/lab/instrumental-variables-2sls/#iv2sls-designs-alike).

::: statement Leave your own case out
Let judge $j$ decide $m$ cases, assigned at random, with $d_i = \lambda_j + v_i$ and $y_i = \beta d_i + \varepsilon_i$. Different cases are independent. The strictness $\lambda_j$ varies between judges with variance $\sigma_\lambda^2$, and $v_i$ has variance $\sigma_v^2$.

If strictness is the mean of *all* cases of the judge, 2SLS keeps about this share of the bias $\Cov(v_i, \varepsilon_i)/\sigma_v^2$:

$$ {#eq:own}
\frac{1}{1 + m\,\sigma_\lambda^2/\sigma_v^2}.
$$

If it is the mean of the *other* cases, $z_i = \frac{1}{m-1}\sum_{k \neq i} d_k$, then $\Cov(z_i, \varepsilon_i) = 0$, however many judges there are.
:::

::: proof Many judges are many weak instruments
A regression of $d$ on one dummy for each judge has the judges' means as fitted values. So 2SLS with the mean of all cases *is* 2SLS with a dummy for every judge. The [formula for many instruments](/lab/instrumental-variables-2sls/#iv2sls-weak-idea) applies. With $l$ judges the strength is $\mu^2 \approx l\,m\,\sigma_\lambda^2/\sigma_v^2$, and one over $1 + \mu^2/l$ is [eq:own].

For the second part, $z_i$ is made of the judge's strictness and the $v_k$ of other people. By random assignment and independence, $\varepsilon_i$ has nothing to do with either.
:::

Look at the formula again. More judges do not help. More cases for each judge do, and so do judges who differ more.

Angrist, Imbens and Krueger proposed the leave-one-out first stage in 1999, for any 2SLS with many instruments. It carries the name jackknife IV [@angrist1999].

::: pitfall Strictness must be judged inside the rota
Judges in the city see other cases than judges in the country. Luck works only among people who stood before the same rota: the same court, the same month. Hold that fixed, and then leave your own case out of those averages too. The estimator that does it has a name, and [a later lesson](/lab/instrumental-variables-2sls/#iv2sls-designs-every) gives it.
:::

::: practice Three lines before anything else
- State the rota: who assigned the cases, when, and who could get around it.
- Show that defendants' traits do not differ between strict and mild judges of one rota.
- Give the number of judges, the cases for each, and the spread of their rates. These three decide how sharp the answer can be.
:::

```python check
import numpy as np
from statistics import NormalDist
law = NormalDist()
bias = -0.5*0.6*law.pdf(law.inv_cdf(0.4))/0.24
assert abs(-0.20 + bias + 0.68) < .005
share = 1/(1 + 50*.05**2/(.24 - .05**2))
assert abs(-0.20 + share*bias + 0.51) < .015
r2 = 99/4999
assert abs(r2/(1 - r2)*4998 - 101) < 1 and abs(r2/99/((1 - r2)/4900) - 1) < .001
assert round(100*(0.24/50)**.5) == 7
```

=== code | iv2sls-designs-alike | A hundred identical judges
skills: iv2sls.examiner-designs, iv2sls.first-stage-strength
minutes: 11
level: advanced

The court of the last lesson: 100 judges, 50 cases each, 200 repetitions. Being held costs 0.20. First the judges are all alike. Then their rates differ, with a standard deviation of 5 points.

You know the middle of these 200 courts. Now look at their spread. In the last row everything is done right, and F passes the rule of 10. How far from −0.20 may one such court still land?

```python
import numpy as np
from statistics import NormalDist

rng = np.random.default_rng(1)
studies, judges, cases = 200, 100, 50
shape = (studies, judges, cases)
cut = np.vectorize(NormalDist().inv_cdf)

def court(spread):
    rate = 0.40 + spread*rng.normal(size=(studies, judges, 1))
    # nobody records how risky a defendant looked
    risk = rng.normal(size=shape)
    score = 0.6*risk + 0.8*rng.normal(size=shape)
    held = (score > cut(1 - rate)).astype(float)
    pay = -0.20*held - 0.5*risk + 0.8*rng.normal(size=shape)
    return held, pay

def flat(v):
    v = v.reshape(studies, -1)
    return v - v.mean(1, keepdims=True)

def report(name, z, d, y):
    zd, zz, dd = (z*d).sum(1), (z*z).sum(1), (d*d).sum(1)
    explained = zd**2/zz
    F = explained/((dd - explained)/(d.shape[1] - 2))
    b = (z*y).sum(1)/zd
    low, high = np.quantile(b, [0.05, 0.95])
    print(f"  {name:22s} F {np.median(F):4.0f}  2SLS {np.median(b):5.2f}")
    print(f"    nine courts in ten: {low:.2f} to {high:.2f}")

for name, spread in [("judges all alike", 0),
                     ("rates 5 points apart", 0.05)]:
    held, pay = court(spread)
    d, y = flat(held), flat(pay)
    ols = np.median((d*y).sum(1)/(d*d).sum(1))
    print(f"{name}: OLS {ols:.2f}, the truth is -0.20")
    total = held.sum(2, keepdims=True)
    every = flat(np.broadcast_to(total/cases, shape))
    others = flat((total - held)/(cases - 1))
    report("your case left in", every, d, y)
    report("your case left out", others, d, y)
```

With judges who are all alike and your case left out, F is about 1 and the estimate is noise, as it should be. With your case left in, F is about 100, and 2SLS gives back OLS. Nobody worries about an F of 100. Here it holds nothing at all.

The last row is honest and not yet sharp. Its middle is close to −0.20, but one court lands anywhere between −0.9 and 1.0. Leaving your case out removes the bias and leaves the noise. Ten times as many cases for each judge would narrow the range to −0.35 to −0.05.

```python check
def middle(z):
    zd = (z*d).sum(1)
    part = zd**2/(z*z).sum(1)
    F = part/(((d*d).sum(1) - part)/(d.shape[1] - 2))
    return round(np.median(F)), round(np.median((z*y).sum(1)/zd), 2)
assert middle(every) == (153, -0.51) and middle(others) == (16, -0.17)
honest = (others*y).sum(1)/(others*d).sum(1)
assert np.allclose(np.quantile(honest, [.05, .95]), [-.93, 1.03], atol=.03)
# the same range by formula, for 50 cases a judge and for 500
def half(m, n=100, s2=.05**2):
    F = n*m*s2**2/((s2 + .24/(m - 1))*(.24 + s2))
    return 1.645*np.sqrt(.25 + .64)/np.sqrt((.24 + s2)*F)
assert .7 < half(50) < .85 and abs(half(500) - .15) < .01
```

=== read | iv2sls-designs-every | What must be true of every judge
skills: iv2sls.examiner-designs, iv2sls.compliers
minutes: 10
level: advanced

One judge is hard on drugs and mild on theft. Another is the reverse. Over a year both hold 40 % of the people they see. Is anything wrong with using their strictness as an instrument?

[The LATE theorem](/lab/instrumental-variables-2sls/#iv2sls-late-four) asks for no defiers. For judges this is a severe demand. The stricter of two judges must hold everyone whom the milder one would hold. No two judges may ever disagree about the order of two defendants. Nobody believes that of real judges. What can take its place?

::: statement What a judge design averages
Let a case go to judge $j$ with probability $s_j$, whatever the person. Let $D_i(j)$ be 1 if judge $j$ would hold person $i$. Let $p_j$ be the share of all people whom judge $j$ would hold, and $\tau_i$ what being held does to person $i$. The judge matters for the outcome only through that decision. With $p_j$ as the instrument, 2SLS tends to

$$ {#eq:judges}
\frac{\E[\omega_i\,\tau_i]}{\E[\omega_i]}, \qquad \omega_i = \Cov_j\big(p_j,\, D_i(j)\big),
$$

where $\Cov_j$ is taken over the judges, with weights $s_j$. If $\omega_i \ge 0$ for everyone, it is a proper average of effects.
:::

So a judge may go against the order now and then. It is enough that, for every person, the judges who would hold them are *on average* stricter than those who would not. Frandsen, Lefgren and Leslie introduced this weaker demand, together with a test of the usual ones [@frandsen2023].

::: proof One covariance, person by person
The outcome of person $i$ before judge $j$ is $y_i(0) + D_i(j)\,\tau_i$. The judge is drawn without regard to the person. For a fixed person, average the product with $p_j - \bar p$ over the judges. The term $y_i(0)$ is a constant and drops out. What is left is $\tau_i\,\Cov_j(p_j, D_i(j)) = \omega_i\tau_i$.

Average over people: the covariance of the instrument with the outcome is $\E[\omega_i\tau_i]$. Put the decision in place of the outcome and it is $\E[\omega_i]$. 2SLS is their ratio.

With two judges this is the LATE theorem again. A complier has a positive weight, a defier a negative one, and all others have none.
:::

::: example Three judges with two habits
Half of the cases are thefts and half are drug cases.

| Judge | Held in thefts | Held in drug cases | Held in all |
|---|---|---|---|
| A | 20 % | 50 % | 35 % |
| B | 50 % | 40 % | 45 % |
| C | 80 % | 30 % | 55 % |

From A to C the rate rises by 20 points. In thefts it rises by 60, and in drug cases it falls by 20. So the first stage is 3 in thefts and −1 in drug cases, and the two halves get the weights 1.5 and −0.5.

Let being held cost 0.10 of later pay in a theft and 0.50 in a drug case. The design reports 1.5 · (−0.10) − 0.5 · (−0.50) = +0.10. Everybody loses, and the number is a gain.
:::

## Two things you can look at

**Kind by kind.** If $\omega_i \ge 0$ for everyone, it holds on average for every kind of case you can name. So take the drug cases alone, then the thefts, then first offenders. In each, the judges who are stricter overall must hold more people. A negative first stage for one kind, like the −1 above, is a warning you cannot argue away.

**Judge by judge.** Let the outcome be yes or no, such as a new arrest. Send a hundred people to a judge at 45 % instead of one at 40 %. Under the usual demands the decision changes for five of them. So the average outcomes of the two judges cannot differ by more than 5 points. Two judges with equal rates must have equal outcomes, apart from noise. If they do not, then judges order people differently, or they touch lives by some other road.

::: pitfall A judge does more than one thing
The strict judge who holds more people may also set higher fines and grant fewer drug treatments. Then "strictness" is a bundle, and the estimate credits all of it to being held. Ask what else the same person decides. If you see the other decisions, show that they do not move with the first.
:::

## What a referee asks for now

Leaving one case out is no longer the end of the matter. With many controls, such as court times month, the averages behind the controls contain your case as well. The estimator that takes it out of both is the unbiased jackknife, UJIVE. Goldsmith-Pinkham, Hull and Kolesár build their 2026 manual on it and show how it also serves to check balance and the weaker demand on judges [@goldsmith2026].

It has a plain answer on standard errors too. What counts is what was drawn by lot. If the rota deals out single cases, each case is a draw of its own, and robust errors will do. If it deals out whole days, cluster by day, and leave the whole day out of the judge's rate as well. Clustering by judge, as some papers do, never follows from the draw. The authors add that nobody has yet proved this for a very large number of judges.

::: practice The table for a judge design
1. The rota, and balance of traits across judges inside it.
2. The spread of strictness, with your own case left out and the controls treated the same way.
3. The first stage for every kind of case that has enough cases.
4. OLS, the estimate and its error, and one sentence that names what was drawn by lot.

The guide by Chyn, Frandsen and Leslie works through one full case [@chyn2025].
:::

```python check
import numpy as np
rng = np.random.default_rng(31)
J, N = 9, 4000
s = rng.dirichlet(np.ones(J))
taste = rng.normal(size=(N, J))*.5
D = (rng.normal(size=(N, 1)) + taste + np.linspace(-1, 1, J) > 0).astype(float)
tau, y0 = rng.normal(size=N), rng.normal(size=N)
p = D.mean(0)
w = (D*(p - s @ p)) @ s
Y = y0[:, None] + D*tau[:, None]
num = (Y.mean(0)*(p - s @ p)) @ s
den = (p*(p - s @ p)) @ s
assert np.isclose(num/den, (w*tau).mean()/w.mean())
# three judges with two habits
thefts, drugs = np.array([.2, .5, .8]), np.array([.5, .4, .3])
rate = (thefts + drugs)/2
def stage(v):
    return np.cov(rate, v)[0, 1]/np.var(rate, ddof=1)
assert np.allclose(rate, [.35, .45, .55])
assert np.allclose([stage(thefts), stage(drugs)], [3, -1])
assert np.isclose(stage((-.10*thefts - .50*drugs)/2), .10)
```

=== codechallenge | iv2sls-designs-leave | Leave your own file out
skills: iv2sls.examiner-designs
minutes: 14
level: advanced

An agency gives start-up grants. A rota hands each application to one of 800 caseworkers, 30 for each. You have `worker`, `grant` (1 if given) and `sales` a year later. A grant truly adds 0.50 to sales, and better firms get more grants.

Compute for every application the grant rate of its caseworker *without that application*, as `others`. Then compute the 2SLS estimate with it, as `iv`.

```python starter
import numpy as np
from statistics import NormalDist

rng = np.random.default_rng(14)
workers, files = 800, 30
worker = np.repeat(np.arange(workers), files)
n = len(worker)
rate = (0.4 + 0.10*rng.normal(size=workers)).clip(0.02, 0.98)
bar = np.array([NormalDist().inv_cdf(1 - r) for r in rate])
quality = rng.normal(size=n)
grant = (0.6*quality + 0.8*rng.normal(size=n) > bar[worker]).astype(float)
sales = 2 + 0.5*grant + 0.5*quality + 0.8*rng.normal(size=n)

# grants given by each caseworker
total = np.bincount(worker, grant)
others = ...
iv = ...
```

```python tests
z = (np.bincount(worker, grant)[worker] - grant)/(files - 1)
mine = np.bincount(worker, grant)[worker]/files
assert np.shape(others) == (n,), "one number for every application"
assert not np.allclose(others, mine), "this application is still in it"
assert np.allclose(others, z), "take it out above and below the line"
slope = lambda v: (v - v.mean()) @ sales/((v - v.mean()) @ grant)
assert np.isclose(iv, slope(z)), "iv: Cov(z, sales)/Cov(z, grant)"
d = grant - grant.mean()
print(f"OLS                       {d @ sales/(d @ grant):.2f}")
print(f"2SLS, own file left in    {slope(mine):.2f}")
print(f"2SLS, own file left out   {iv:.2f}")
print("A grant truly adds        0.50")
```

```python solution
import numpy as np
from statistics import NormalDist

rng = np.random.default_rng(14)
workers, files = 800, 30
worker = np.repeat(np.arange(workers), files)
n = len(worker)
rate = (0.4 + 0.10*rng.normal(size=workers)).clip(0.02, 0.98)
bar = np.array([NormalDist().inv_cdf(1 - r) for r in rate])
quality = rng.normal(size=n)
grant = (0.6*quality + 0.8*rng.normal(size=n) > bar[worker]).astype(float)
sales = 2 + 0.5*grant + 0.5*quality + 0.8*rng.normal(size=n)

total = np.bincount(worker, grant)
others = (total[worker] - grant)/(files - 1)
z = others - others.mean()
iv = z @ sales/(z @ grant)
```

hint: `total[worker]` lines the caseworker's total up with every application.
hint: Take this application out of the total and out of the count, `files - 1`.
hint: With one instrument, 2SLS is `z @ sales/(z @ grant)` once `z` has mean zero.
success: One line of subtraction took every application out of its own instrument, and the estimate came home.

=== read | iv2sls-designs-shocks | Seven hundred regions, twenty experiments
skills: iv2sls.shift-share
minutes: 10
level: advanced

Cheap imports arrive in toys and hardly at all in aircraft. A region that makes toys is hit, and a region that makes aircraft is not. Autor, Dorn and Hanson compared American regions in this way, to learn what imports from China did to jobs [@autor2013].

Take a study with seven hundred regions and twenty industries. How many observations is that?

The instrument is a **shift-share**, also named after Bartik. Take the share $s_{rk}$ of region $r$'s workers who were in industry $k$ at the start. Take the shock $g_k$ of that industry, the same for the whole country. Then

$$
z_r = \sum_k s_{rk}\, g_k .
$$

Say that imports of toys rose by 4 and those of aircraft not at all. A region with 60 % of its workers in toys and the rest in aircraft gets 2.4. One with 20 % in toys gets 0.8.

::: statement A regression over regions is a regression over industries
Let the shares of every region sum to 1, and let $x_r$ and $y_r$ have the controls and the mean taken out. Let $s_k = \sum_r s_{rk}$ be the weight of industry $k$. Let $\bar x_k = \sum_r s_{rk}x_r/s_k$ and $\bar y_k$, formed in the same way, be averages over the regions that depend on it. Then

$$ {#eq:swap}
\hat\beta = \frac{\sum_r z_r\,y_r}{\sum_r z_r\,x_r} = \frac{\sum_k s_k\, g_k\,\bar y_k}{\sum_k s_k\, g_k\,\bar x_k}.
$$

The right side is an IV estimate with one row for each industry, weights $s_k$, and the shocks themselves as the instrument.
:::

::: proof Change the order of two sums
Put the instrument in and swap:

$$
\begin{aligned}
\sum_r z_r y_r &= \sum_r\sum_k s_{rk}\,g_k\,y_r \\
&= \sum_k g_k\sum_r s_{rk}\,y_r = \sum_k s_k\,g_k\,\bar y_k .
\end{aligned}
$$

The denominator is the same with $x$ in place of $y$.
:::

It is one line of algebra, and it changes what you think you have. The seven hundred rows were never seven hundred experiments. Each industry was hit once. Borusyak, Hull and Jaravel built a whole framework on this equivalence [@borusyak2022].

## Two ways to be innocent

The instrument has two ingredients, and one of them has to carry the argument.

| | Innocent shares | Innocent shocks |
|---|---|---|
| The claim | What a region made at the start is unrelated to how it would have changed anyway | Which industries were hit is as good as luck, whatever the regions are like |
| It needs | Every share with a large weight to be as good as random | Many industries, none of them too large |
| Show | Which industries carry the weight, and what else their regions have in common | That shocks are unrelated to what you know about the industries |
| Worked out by | Goldsmith-Pinkham, Sorkin and Swift [@goldsmith2020] | Borusyak, Hull and Jaravel [@borusyak2022] |

Both stories can be read off [eq:swap]. As it stands, it has a row for each industry, and the shocks are the instrument. Now call $\hat\beta_k = \bar y_k/\bar x_k$ the answer that you get with the share of industry $k$ as your only instrument. Then

$$
\hat\beta = \sum_k \alpha_k\,\hat\beta_k, \qquad \alpha_k = \frac{s_k\,g_k\,\bar x_k}{\sum_j s_j\,g_j\,\bar x_j}.
$$

So the same number is also an average of twenty answers, one for each industry. The weights $\alpha_k$ sum to one, and some may be negative. A large one marks an industry whose shares you have to defend.

Mind the zero of the shocks. Add the same number to all of them and $\hat\beta$ does not move, because the shares sum to one. The $\alpha_k$ do move, and by choosing where zero lies you can make any one of them vanish. So Goldsmith-Pinkham, Sorkin and Swift take the plain mean out of the shocks before they print the weights.

Neither story is better in general. What decides is which sentence you would rather defend in front of someone who knows the place. If your story is "these industries were hit out of the blue", defend the shocks. If it is "these places happened to host that one industry", defend the shares. A paper that defends neither has an instrument without an origin.

::: pitfall Shares that do not sum to one
Often only factories are counted, and the shares of a region sum to its share of factory work. Then the average shock no longer drops out. Regions with many factories get a larger instrument whatever was hit. Put the sum of the shares among the controls.
:::

::: aside What a place could expect
The pitfall is the simplest case of a wide idea. Many instruments mix a shock that was luck with an exposure that was not. Where a new railway runs may be luck. How much a town gains from it depends on where the town lies. So draw the shocks again on paper, many times, by the rule that might have made them. The average of the instrument over these draws is what a place could expect. Hold it fixed, and only the luck is left. Borusyak and Hull do this for the high-speed railways of China [@borusyak2023].
:::

::: practice Before you trust the number
- Say in one sentence which ingredient you defend, and show the check that belongs to it.
- Print the five industries with the largest $\alpha_k$, with the mean of the shocks taken out.
- Say what else the regions of these five have in common.
:::

```python check
import numpy as np
rng = np.random.default_rng(41)
R, K = 700, 20
s, g = rng.dirichlet(.3*np.ones(K), R), rng.normal(size=K)
x = .6*(s @ g) + rng.normal(size=R)
y = .5*x + s @ rng.normal(size=K) + rng.normal(size=R)
x, y = x - x.mean(), y - y.mean()
sk = s.sum(0)
xk, yk = s.T @ x/sk, s.T @ y/sk
def both(g):
    z = s @ g
    alpha = sk*g*xk/((sk*g) @ xk)
    beta = (z @ y)/(z @ x)
    assert np.isclose(beta, (sk*g) @ yk/((sk*g) @ xk))
    assert np.isclose(alpha.sum(), 1) and np.isclose(alpha @ (yk/xk), beta)
    return beta, alpha
one = [(s[:, k] @ y)/(s[:, k] @ x) for k in range(K)]
assert np.allclose(one, yk/xk)
(b, a), (b5, a5), (b0, a0) = both(g), both(g + 5), both(g - g[3])
assert np.isclose(b, b5) and np.isclose(b, b0)
assert abs(a - a5).max() > .5 and a0[3] == 0 and abs(a[3]) > 1e-4
```

=== read | iv2sls-designs-count | Two towns that never met
skills: iv2sls.shift-share
minutes: 8
level: advanced

Two towns make toys, a thousand miles apart. No road joins them, and nobody in one has heard of the other. The usual errors count them as two separate pieces of evidence.

They are one. When toys have a bad year, both towns have a bad year. When cheap toys arrive, both are hit. They share their fortunes, and they share the instrument.

Adão, Kolesár and Morales showed what that does. They gave American regions shocks that were pure random numbers, so there was nothing to find. At the 5 % level the usual robust test found an "effect" in up to 55 % of the samples. Errors clustered by state still found one in up to 45 %, because toy towns do not respect state lines [@adao2019].

The repair follows from [the swap of sums](/lab/instrumental-variables-2sls/#iv2sls-designs-shocks): count industries, not regions.

::: statement A test that counts industries
Let the shares of every region sum to 1. Suppose that the effect is $\beta_0$, and let $e_r = y_r - \beta_0x_r$. Let $\tilde g_k$ be the shocks minus their mean, weighted by $s_k$. If the shocks are independent draws around one mean, unrelated to everything else, then

$$ {#eq:shockt}
t_0 = \frac{\sum_k \tilde g_k R_k}{\sqrt{\sum_k \tilde g_k^2 R_k^2}}, \qquad R_k = \sum_r s_{rk}\,e_r,
$$

is close to a standard normal when many industries matter, whatever ties the regions together.
:::

The top of the fraction is the old one, $\sum_r z_r e_r$. Only the bottom is new. The usual test squares and adds seven hundred regions, and this one squares and adds twenty industries.

::: proof Independent draws on top, whatever is below
When the shares sum to 1, $\sum_k R_k = \sum_r e_r = 0$. So any constant may be taken from the shocks without changing the numerator, their true mean included. Now hold the regions and their shares fixed. If the claim is true, the $R_k$ do not depend on the shocks. The numerator is then a sum of independent terms with mean zero, and the denominator estimates its standard deviation. The [central limit theorem](/lab/statistical-foundations-simulation-asymptotics/#foundations-asymptotics-guide) does the rest.
:::

This is the test of Adão, Kolesár and Morales in its simplest form. The values $\beta_0$ that it does not refuse make up the interval. Its ends solve a quadratic equation, as they do for [Anderson and Rubin](/lab/instrumental-variables-2sls/#iv2sls-weak-test).

## How many is many?

Twenty industries are not twenty if one of them employs half of the people. Scale the weights $s_k$ so that they sum to one. One over the sum of their squares tells you how many industries of equal size would give as many draws. If one has a half and nineteen share the rest equally, it is 3.8.

If that number is 40, the standard normal is a good guide. If it is 3, no formula for the error will help. A sum of $K$ numbers is never more than $\sqrt K$ times the root of the sum of their squares. So with three equal industries $t_0$ stays below $\sqrt 3 = 1.73$, whatever happened to the regions. The test could refuse nothing. Then you are back to the other story, and you must defend the shares of the industry that dominates.

::: practice What to print
- The number of regions, the number of industries, and the number that matter.
- The usual error beside one that counts industries, so that a reader sees the difference.
- If few industries matter, say that even the second error asks for more of them.

Borusyak, Hull and Jaravel have written a guide with a checklist for each road [@borusyak2025].
:::

```python check
import numpy as np
rng = np.random.default_rng(43)
R, K = 700, 20
s, g = rng.dirichlet(.3*np.ones(K), R), rng.normal(size=K)
e = s @ rng.normal(size=K) + rng.normal(size=R)
e -= e.mean()
Rk, gt = s.T @ e, g - s.sum(0) @ g/R
assert abs(Rk.sum()) < 1e-9 and np.isclose(gt @ Rk, (s @ g) @ e)
assert np.isclose(1/sum(w**2 for w in [1/40]*40), 40)
assert round(1/(0.5**2 + 19*(0.5/19)**2), 1) == 3.8
three = rng.normal(size=(50_000, 3))*rng.normal(size=(50_000, 3))
t3 = abs(three.sum(1))/np.sqrt((three**2).sum(1))
assert 1.7 < t3.max() <= 3**.5 + 1e-9 < 1.96
```

=== interactive | iv2sls-designs-dial | Count your experiments
skills: iv2sls.shift-share
minutes: 8
level: advanced
param: industries | Number of industries | 5 to 200 by 5 | 20
param: fortunes | Share of outcomes that industries explain | 0 to 0.9 by 0.1 | 0.3

Seven hundred regions, and shocks that are random numbers with no effect at all. An honest 5 % test should find an effect in one sample of twenty. The histogram shows the usual robust t statistic of 600 samples, against the bell it is supposed to follow. The last bar on each side holds everything beyond 8.

Start by setting the second slider to 0. Then bring back a little of the industries' own fortunes.

```python
import numpy as np
import matplotlib.pyplot as plt

K, own = int({{industries}}), {{fortunes}}
regions, samples = 700, 600
rng = np.random.default_rng(10)

# What each region makes: a few industries, some of them large.
size = rng.lognormal(0, 1, K)
share = rng.gamma(0.3*size, size=(regions, K)) + 1e-9
share /= share.sum(1, keepdims=True)
weight = share.mean(0)

# These shocks have no effect whatsoever.
shock = rng.normal(size=(samples, K))
fortune = rng.normal(size=(samples, K)) @ share.T
fortune /= np.sqrt((share**2).sum(1).mean())
noise = rng.normal(size=(samples, regions))
y = np.sqrt(own)*fortune + np.sqrt(1 - own)*noise
y -= y.mean(1, keepdims=True)
z = shock @ share.T
z -= z.mean(1, keepdims=True)

# The usual test: 700 rows, robust errors.
zz = (z**2).sum(1)
b = (z*y).sum(1)/zz
e = y - b[:, None]*z
usual = b*zz/np.sqrt((z**2*e**2).sum(1))

# The test that counts industries.
g = shock - (shock @ weight)[:, None]
R = y @ share
honest = (g*R).sum(1)/np.sqrt((g**2*R**2).sum(1))

line = np.linspace(-8, 8, 200)
bell = np.exp(-line**2/2)/np.sqrt(2*np.pi)
plt.figure(figsize=(6, 3.7))
plt.hist(usual.clip(-8, 8), bins=np.linspace(-8, 8, 49), density=True,
         color="C2", alpha=.7, label="600 samples")
plt.plot(line, bell, color="C3", label="what the usual test expects")
plt.yticks([])
plt.xlabel("robust t statistic of an effect that is 0")
plt.legend()

print(f"industries that matter: {1/(weight**2).sum():.0f}")
for name, t in [("usual test", usual), ("test over industries", honest)]:
    found = (abs(t) > 1.96).mean()
    print(f"{name:21s} finds one in {found:.0%}")
```

When the industries have no fortunes of their own, the regions are seven hundred separate observations and the usual test is honest. As soon as they have, the number that counts is the number of industries. More regions would not help.

```python check
assert (abs(usual) > 1.96).mean() > 0.5 and (abs(honest) > 1.96).mean() < 0.07
```

=== quiz | iv2sls-designs-equal | Equal rates, unequal fates
skills: iv2sls.examiner-designs
minutes: 4
level: advanced

A rota deals cases to two judges. Each has thousands of cases, and each holds 40 % of the people before trial. People sent to the first are convicted 10 points more often. What does this show?

- [ ] Being held before trial raises the chance of conviction by 10 points. :: Both judges hold the same share, so the difference cannot come from how many were held.
- [ ] The first judge is stricter than a rate of 40 % suggests. :: The rate is what a judge does. Something else about the decisions differs.
- [ ] The rota was not random. :: It might not be, but the question says it was. Check balance, and look further.
- [x] The judges differ in more than their rate. :: They hold different people, or they touch convictions by another road. Otherwise equal rates would give equal outcomes.
hint: If both would hold exactly the same people, where could a difference come from?
explain: This is the test you can make by eye. Judges with the same rate must have the same outcomes, or one of the assumptions is false.

=== numeric | iv2sls-designs-remains | How much of the bias stays in?
skills: iv2sls.examiner-designs, iv2sls.first-stage-strength
minutes: 4
level: advanced

Forty judges decide 60 cases each. Their true rates have a standard deviation of 10 points, and the variance of decisions within a judge is 0.24. Strictness is measured with every case left in. About what percentage of the OLS bias stays in 2SLS?

answer: 28.6
tol: 1.5
unit: %
hint: Compare 60 times the variance of the rates with 0.24. Ten points are 0.10.
hint: The share is one over 1 + 60 · 0.01/0.24.
explain: 60 · 0.01/0.24 = 2.5, so the share is 1/3.5, about 29 %. The number of judges plays no part in it.

```python check
answer = 100/(1 + 60*0.10**2/0.24)
```

=== multi | iv2sls-designs-luck | "The shocks are as good as random"
skills: iv2sls.shift-share
minutes: 5
level: advanced

A study of 700 regions uses a shift-share instrument. Its authors argue that the shocks to industries were luck. Which of these belong to that argument? Choose every one that does.

- [x] Shocks unrelated to industries' earlier wages and growth. :: If luck chose the industries, nothing known beforehand should predict the shock.
- [x] The number of industries that matter, one over the sum of squared weights. :: With luck on the side of the shocks, this is the number of draws.
- [x] A test that treats each industry as one draw. :: It takes the argument at its word and counts the draws.
- [ ] A larger number of regions, from 700 to 3,000 counties. :: Smaller regions repeat the same industry shocks.
- [ ] Shares that look unrelated to regions' other traits. :: That is the other argument, for innocent shares. This one allows the shares to be anything.
hint: Whose luck is claimed: the industries' or the regions'?
explain: Everything that belongs to this argument has one row for each industry.

=== case | iv2sls-designs-robots | The robots and the regions
skills: iv2sls.shift-share
minutes: 8
level: advanced

A draft claims that robots reduce employment. Its instrument is each region's mix of 18 industries times the growth of robots in those industries abroad. The numbers below are invented.

| | |
|---|---|
| Effect of one more robot for each 1,000 workers | −0.42 points |
| Standard error, clustered by state | (0.11) |
| Regions | 680 |
| Industries | 18 |
| Weight of car making | 61 % |
| Sum of squared weights | 0.40 |
| 95 % interval from a test over industries | −1.90 to 0.75 |

step: How many experiments are in this design?
- [ ] 680, one for each region. :: Regions with the same industries received the same shocks.
- [ ] 18, one for each industry. :: Only if they had equal weights, and one industry holds most of it.
- [x] About two or three. :: One over 0.40 is 2.5. Car making alone carries 61 % of the weight.
explain: The number that matters is one over the sum of squared weights. Here the shocks amount to very few draws.

step: Which argument can the authors still make?
- [x] That regions with car plants would otherwise have changed like the others. :: With one dominant industry, this is a comparison of car regions with the rest. The share must be defended.
- [ ] That the shocks were luck, beyond the control of any region. :: They may be, but two or three draws of luck prove little.
- [ ] That 680 regions are enough for either argument. :: The number of regions helps neither to make shocks random nor to make shares innocent.
explain: The design is about car towns. So the question is what else happened to car towns, such as trade, unions or a new motorway.

step: What do you ask them to write?
- [ ] "Robots reduce employment. The effect is −0.42 points, with t = 3.8." :: The error behind that t counts regions as if each had been hit on its own.
- [ ] "Robots have no effect on employment. The honest interval holds zero." :: The interval over industries holds zero, and also large losses.
- [x] "Car regions lost jobs, and robots are one possible reason." :: It says what was compared and leaves open what must still be argued.
explain: Name the comparison and show the car regions' past before the robots came. Print the interval over industries, and add that even this one asks for more industries than the design has.

```python check
assert 2 < 1/0.40 < 3
assert 0.61**2 < 0.40 < 0.61**2 + 0.39**2
assert round(0.42/0.11, 1) == 3.8
```
