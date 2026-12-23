---
course: gmm
module: gmm-weak
title: 5 · When moments barely identify
summary: A valley with walls gives an answer. A valley without them gives a set, and the set can be trusted.
---

=== read | gmm-weak-idea | A valley with one wall
skills: gmm.weak-identification
minutes: 9
level: advanced
figure: gmm-hands/wall

How much do people fear a bad year? Ask a saver. She can spend a dollar today, or put it into a three-month bill and spend what comes back. If she plans ahead, her last dollar is worth as much saved as spent. That is a moment condition, and [module 1](/lab/generalized-method-of-moments/#gmm-moments-02) has met it:

$$
\E\big[\,(\delta\, g^{-\gamma} R - 1)\, z\,\big] = 0.
$$

Here $g$ is the growth of consumption from one quarter to the next, and $R$ is what a bill returned after inflation. Her patience is $\delta$. Her fear is $\gamma$: the larger it is, the more a lost dollar hurts in a lean quarter. And $z$ is any news she already had.

Take 200 American quarters and one piece of news, the real interest rate two quarters earlier. GMM answers $\gamma = 2.4$ with a standard error of 1.3. So the usual interval ends at 5.

Before you believe it, walk along the valley. For each $\gamma$ choose the best $\delta$. Then write down the height $S$ of the criterion, measured in units of its own noise.

| Fear γ | 0 | 0.5 | 1 | 2.5 | 5 | 10 | 20 | 40 | 60 |
|---|---|---|---|---|---|---|---|---|---|
| Height S | 11.5 | 7.5 | 3.3 | 0.0 | 1.0 | 2.1 | 2.7 | 3.0 | 2.9 |

On the left stands a wall. On the right there is a plain. (The picture beside the text is this valley. Take the light and walk.) The data object loudly to a saver without fear. They object less to a fear of 60 than to a fear of 1.

Chance alone lifts $S$ above 3.84 in one case out of twenty. The plain never gets there.

## How high can a wall be?

::: statement The walls are as high as the instruments are strong
Let $y = x\beta + \varepsilon$ and $x = Z\pi + v$, with $l$ instruments. The noise $(\varepsilon_i, v_i)$ has mean zero and constant variance. It is unrelated from one $i$ to the next, and it has nothing to do with $Z$. Test a value that lies $\Delta$ below the truth. When the variance of the moments is known, the criterion stands on average at $l + \lambda(\Delta)$, where

$$ {#eq:wall}
\lambda(\Delta) = \frac{\Delta^2\;\pi'Z'Z\,\pi}{\Var(\varepsilon_i + \Delta v_i)}.
$$

As $\Delta$ goes to $+\infty$ or to $-\infty$, $\lambda(\Delta)$ tends to $\mu^2 = \pi'Z'Z\pi/\sigma_v^2$, with $\sigma_v^2 = \Var(v_i)$. This is the strength of the first stage.
:::

So an infinitely wrong answer is only $\mu^2$ away. If the instruments have a strength of 4, the far ends of the valley stand 4 above the noise, however far you walk. This is the $\mu^2$ of [weak instruments](/lab/instrumental-variables-2sls/#iv2sls-weak-idea), seen from the side.

::: proof The height, term by term
At $\beta_0 = \beta - \Delta$ the residual is $e_0 = y - x\beta_0 = \varepsilon + \Delta x$. Put in the first stage:

$$
e_0 = \Delta\, Z\pi + (\varepsilon + \Delta v).
$$

The first part is what the instruments see. The second is noise with variance $s^2 = \Var(\varepsilon_i + \Delta v_i)$. The criterion weighs $Z'e_0$ by the inverse of its variance, $s^2 Z'Z$, so

$$
\begin{aligned}
S &= \frac{e_0'Z(Z'Z)^{-1}Z'e_0}{s^2} = \norm{\,b + a\,}^2, \\
b &= \frac{\Delta}{s}(Z'Z)^{1/2}\pi .
\end{aligned}
$$

Here $a = (Z'Z)^{-1/2}Z'(\varepsilon + \Delta v)/s$ has mean zero and variance $I_l$. Therefore $\E[S] = l + b'b$, and $b'b$ is [eq:wall].

Now divide the numerator and the denominator of [eq:wall] by $\Delta^2$. The denominator becomes $\Var(\varepsilon_i/\Delta + v_i)$, which tends to $\sigma_v^2$ on both sides.
:::

A water line at 95 % is drawn at 3.84 when $l = 1$. With $\mu^2 = 4$ nearly half of all studies (48 %) leave the far ends below it. With $\mu^2 = 10$ it is one in nine, and with $\mu^2 = 20$ fewer than one in a hundred.

::: pitfall The standard error looks at the floor
The usual standard error comes from the curvature at the lowest point. It is a spirit level laid on the floor of the valley, and it has never seen the walls. For the saver it says $\pm 2.6$ on both sides. The valley says: not below 1, and above that nobody knows.
:::

::: practice Before you trust a minimum
- Draw the criterion, not only its lowest point. With many unknowns, walk along one of them and let the others adapt.
- Start the search from far away, on both sides.
- Look at the first stage of every unknown. Two unknowns need two directions of news, not two columns.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import ncx2, chi2
from scipy.optimize import brentq
d = sm.datasets.macrodata.load_pandas().data
c, p = (d["realcons"]/d["pop"]).to_numpy(), d["cpi"].to_numpy()
G, I = c[1:]/c[:-1], p[1:]/p[:-1]
R = (1 + d["tbilrate"].to_numpy()[:-1]/400)/I
g, r, n = G[2:], R[2:], len(G) - 2
z = np.column_stack([np.ones(n), 100*(R[:-2] - 1)])
def noise(a, b):
    return (a.T @ b + a[1:].T @ b[:-1] + a[:-1].T @ b[1:])/n
def height(fear):
    x = (g**-fear*r)[:, None]*z
    h = 0.006 + 0.004*fear
    q = np.exp(np.linspace(-h, h, 161))/x[:, 0].mean()
    k = q[:, None, None]
    O = k*k*noise(x, x) - k*(noise(x, z) + noise(z, x)) + noise(z, z)
    m = q[:, None]*x.mean(0) - z.mean(0)
    return n*(m*np.linalg.solve(O, m[:, :, None])[:, :, 0]).sum(1).min()
told = {0: 11.5, 0.5: 7.5, 1: 3.3, 2.5: 0.0, 5: 1.0, 10: 2.1, 20: 2.7,
        40: 3.0, 60: 2.9}
assert n == 200
for fear, s in told.items():
    assert abs(height(fear) - s) < 0.06, (fear, height(fear))
assert max(height(f) for f in range(2, 61, 2)) < 3.84
f = lambda a: ((g**-a*r) @ z[:, 1])/(g**-a*r).sum() - z[:, 1].mean()
a = brentq(f, 0, 6)
b = 1/(g**-a*r).mean()
u = (b*g**-a*r - 1)[:, None]*z
D = np.column_stack([(g**-a*r) @ z/n, -(b*np.log(g)*g**-a*r) @ z/n])
V = np.linalg.inv(D) @ noise(u, u) @ np.linalg.inv(D).T/n
se = np.sqrt(V[1, 1])
assert (round(a, 1), round(se, 1)) == (2.4, 1.3)
assert abs(1.96*se - 2.6) < 0.05 and round(a + 1.96*se) == 5
open_end = [ncx2.cdf(chi2.ppf(0.95, 1), 1, m) for m in (4, 10, 20)]
assert round(open_end[0], 2) == 0.48 and open_end[2] < 0.01
assert 1/9.5 < open_end[1] < 1/8.5
```

=== interactive | gmm-weak-dial | Pour water into the valley
skills: gmm.s-sets
minutes: 6
level: advanced
param: mu2 | Strength of the first stage μ² | 0 to 60 by 2 | 30
param: l | Number of moments | 1 to 10 by 1 | 1
param: study | Number of the study | 1 to 40 by 1 | 1

A study of 400 people, and a true effect of 0. The curve is $S$, the height of the criterion at every value you might test. Water stands at the 95 % line. Whatever lies under water is the confidence set.

Bring the strength down to 6 and guess where the water runs out first. Then go through the studies one by one: the shore moves each time, and in nineteen of twenty the truth stays wet.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import chi2

mu2, l, n = {{mu2}}, int({{l}}), 400
rng = np.random.default_rng(100 + int({{study}}))
z = rng.normal(size=(n, l))
v = rng.normal(size=n)
e = 0.7*v + np.sqrt(1 - 0.7**2)*rng.normal(size=n)
x = z @ np.full(l, np.sqrt(mu2/n/l)) + v
y = e  # the true effect is 0

def height(b):
    m = z*(y - b*x)[:, None]
    # weigh by the noise at this very value, and not at the estimate
    w = np.linalg.solve(m.T @ m/n, m.mean(0))
    return n*m.mean(0) @ w

values = np.linspace(-4, 4, 321)
s = np.array([height(b) for b in values])
line = chi2.ppf(0.95, l)
wet = s <= line
plt.figure(figsize=(6, 3.7))
plt.plot(values, s, color="C1")
plt.fill_between(values, s, line, where=wet, color="C0", alpha=0.45)
plt.axhline(line, color="C3", ls=":")
plt.axvline(0, color="C3", lw=0.8)
plt.ylim(0, max(30, 1.6*line))
plt.text(3.9, line + 0.5, "water line", color="C3", ha="right",
         va="bottom")
plt.xlabel("effect that is tested (the truth is 0)")
plt.ylabel("height S")
if not wet.any():
    print("nothing is under water:")
    print("no value fits all the moments")
else:
    left = "no end" if wet[0] else f"{values[wet][0]:.2f}"
    right = "no end" if wet[-1] else f"{values[wet][-1]:.2f}"
    dry = "" if np.diff(np.flatnonzero(wet)).max(initial=1) == 1 \
        else ", with a gap"
    print(f"under water: {left} to {right}{dry}")
print(f"the truth is {'wet' if height(0) <= line else 'dry'}")
print(f"lowest point {s.min():.1f}, water line {line:.1f}")
```

The valley is not the same on both sides. On one side the noise of $y$ and the noise of $x$ add up, so the wall is low there and the water runs out first. A symmetric interval cannot say that.

=== read | gmm-weak-set | Everything below the water line
skills: gmm.s-sets
minutes: 11
level: advanced

The standard error failed because it trusted the valley to be a valley. So trust something smaller.

At the true value the moments are zero on average. What you see there is pure noise. And pure noise has a known law, whatever the valley looks like elsewhere.

::: statement The S set
Let $m(y_i, \theta)$ be $l$ moments with sample mean $\bar m(\theta)$. At the true $\theta_0$ suppose that $\sqrt n\,\bar m(\theta_0) \dto \N(0, \Omega)$, that $\Omega$ is invertible, and that $\hat\Omega(\theta_0) \pto \Omega$. Then

$$ {#eq:s}
S(\theta_0) = n\,\bar m(\theta_0)'\,\hat\Omega(\theta_0)^{-1}\,\bar m(\theta_0) \;\dto\; \chi^2_l .
$$

The set of all $\theta$ with $S(\theta) \le \chi^2_{l,\,0.95}$ covers $\theta_0$ with a probability that tends to 95 %. Nothing is assumed about how well $\theta$ is identified.
:::

::: proof Three lines, and what is missing from them
By assumption $\Omega^{-1/2}\sqrt n\,\bar m(\theta_0)$ tends to a vector of $l$ independent standard normals. Replacing $\Omega$ by $\hat\Omega(\theta_0)$ changes nothing in the limit. A sum of $l$ squared standard normals is $\chi^2_l$.

What is missing is the point. No derivative of the moments appears, and no estimate of $\theta$. So nothing can go wrong when the derivative is close to zero.
:::

Stock and Wright proposed these sets for GMM in 2000, with savers as their example [@stockwright2000]. In a linear model with errors of one size, $S$ is $l$ times the statistic of [Anderson and Rubin](/lab/instrumental-variables-2sls/#iv2sls-weak-test), up to terms that vanish with $n$.

Where identification is strong, another lake is in use: every value whose height lies within $\chi^2_{k,\,0.95}$ of the lowest point, with $k$ the number of parameters. That distance is GMM's counterpart of the likelihood ratio. In the language of [module 3](/lab/generalized-method-of-moments/#gmm-overid-02) it is $\norm{P\xi}^2$, the part of the noise that the estimate can imitate.

It is the smaller lake as long as the floor is low. But it is never empty, so it never says that the model fails. And its law needs slopes that are clearly not zero, which nobody can promise here. $S$ needs none.

## One unknown at a time

The saver has two unknowns, and you may care about one. Fix a value of $\gamma$. What remains is an ordinary GMM problem with one unknown, $\delta$. The data pin that one down well: at a fear of 2, to within 0.3 % a quarter. So the lowest $S$ over $\delta$ is a [J statistic](/lab/generalized-method-of-moments/#gmm-overid-02) with $l - 1$ degrees of freedom. Keep every $\gamma$ at which it stays below that line.

Here is what 200 quarters say, for $\gamma$ between 0 and 60.

| News the saver had | Floor of the valley | Water line | Fear under water |
|---|---|---|---|
| the real rate | 0.0 | 3.84 | 1.0 and up, no end |
| growth of consumption | 0.0 | 3.84 | 0 to 1.6 |
| both | 4.7 | 5.99 | 0.8 to 2.3 |
| both, and inflation | 5.5 | 7.81 | 0.5 to 3.1 |

The 0 in the second row is where the search began, and not a shore. Among savers who love a bad year the water goes on to −0.2.

Read the third row as most people would: more news, a sharper answer. Then read its floor. No saver makes all three moments small. The best one leaves 4.7, and the water stands at 5.99. The lake is short because it is shallow.

::: pitfall A small lake may be an almost dry one
An S set measures two things at once: how sharply the data speak about $\theta$, and how badly the model fits. If the floor rises, the set shrinks, and the table looks better while the model gets worse. When the floor passes the water line, the set is empty.

The last two rows are close to that. They allow neighbouring quarters to be related, because consumption is a total over a quarter and the errors of neighbours overlap. Treat the quarters as unrelated, and the floors rise to 6.6 and 10.2. Then no value of $\gamma$ is left.
:::

Where does the plain end? At a fear of 150, the spring of 1980 alone carries 25 % of the whole average. Consumption fell by 2.6 % in that quarter. A mean that rests on one observation cannot contradict anything. So the range you search belongs to the result.

::: practice How to report a set
- Say the range you searched. "For $\gamma$ between 0 and 60."
- Print the floor beside the set. A reader needs both to know why the set is short.
- Say what $\hat\Omega$ allows: errors of different sizes, clusters, neighbours in time. The formulas stand in [a year that is counted four times](/lab/ordinary-least-squares/#ols-robust-memory).
- Write: "With the real rate as news, the 95 % set for $\gamma$ is 1.0 and up. These data give a lower bound and no upper one."
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import chi2
d = sm.datasets.macrodata.load_pandas().data
c, p = (d["realcons"]/d["pop"]).to_numpy(), d["cpi"].to_numpy()
G, I = c[1:]/c[:-1], p[1:]/p[:-1]
R = (1 + d["tbilrate"].to_numpy()[:-1]/400)/I
g, r, n = G[2:], R[2:], len(G) - 2
def lowest(news, near, fears):
    z = np.column_stack([np.ones(n)] + [100*(k[:-2] - 1) for k in news])
    def noise(a, b):
        cross = a[1:].T @ b[:-1] + a[:-1].T @ b[1:]
        return (a.T @ b + near*cross)/n
    out = []
    for fear in fears:
        x = (g**-fear*r)[:, None]*z
        h = 0.006 + 0.004*fear
        q = np.exp(np.linspace(-h, h, 81))/x[:, 0].mean()
        k = q[:, None, None]
        O = k*k*noise(x, x) - k*(noise(x, z) + noise(z, x)) + noise(z, z)
        m = q[:, None]*x.mean(0) - z.mean(0)
        w = np.linalg.solve(O, m[:, :, None])[:, :, 0]
        out.append(n*(m*w).sum(1).min())
    return np.array(out)
fears = np.concatenate([np.arange(0, 5, 0.1), np.arange(5, 61, 5)])
told = [([R], 0.0, 1.0, 60), ([G], 0.0, 0.0, 1.6),
        ([R, G], 4.7, 0.8, 2.3), ([R, G, I], 5.5, 0.5, 3.1)]
for news, floor, lo, hi in told:
    s = lowest(news, 1.0, fears)
    wet = fears[s <= chi2.ppf(0.95, len(news))]
    assert abs(s.min() - floor) < 0.06, (floor, s.min())
    assert np.allclose([wet[0], wet[-1]], [lo, hi]), (wet[0], wet[-1])
# growth alone: the shore lies below zero, near -0.2
s = lowest([G], 1.0, [-0.23, -0.18])
assert s[0] > chi2.ppf(0.95, 1) > s[1], s
# the lake that is measured from the floor: smaller only over a low floor
own, line = chi2.ppf(0.95, 1), lambda l: chi2.ppf(0.95, l)
assert 0 + own < line(2) < 4.7 + own and line(3) < 5.5 + own
for news, floor in [([R, G], 6.6), ([R, G, I], 10.2)]:
    s = lowest(news, 0.0, fears)
    assert abs(s.min() - floor) < 0.06, s.min()
    assert s.min() > chi2.ppf(0.95, len(news))
x2 = g**-2*r
assert 1.96*x2.std()/x2.mean()/np.sqrt(n) < 0.003
w = g**-150*r
k = int(w.argmax())
assert 0.24 < w[k]/w.sum() < 0.26 and round(100*(g[k] - 1), 1) == -2.6
assert (d["year"][k + 3], d["quarter"][k + 3]) == (1980, 2)
```

=== code | gmm-weak-savers | Three valleys and one water line
skills: gmm.s-sets, gmm.weak-identification
minutes: 12
level: advanced

The savers again, and now you run the machine. For each fear the code finds the patience that fits best, and prints how high the criterion still stands. Every height is divided by its own water line, so that three valleys fit into one picture.

Before you run it, say which piece of news you expect to give the shortest set.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.stats import chi2

# The United States from 1959 to 2009, as gross rates a quarter: growth
# of consumption a person, inflation, and the real return on a bill.
d = sm.datasets.macrodata.load_pandas().data
spent = (d["realcons"]/d["pop"]).to_numpy()
prices = d["cpi"].to_numpy()
g = spent[1:]/spent[:-1]
inflation = prices[1:]/prices[:-1]
R = (1 + d["tbilrate"].to_numpy()[:-1]/400)/inflation

# 1 lets neighbouring quarters be related, 0 does not
neighbours = 1
n = len(g) - 2

def noise(a, b):
    near = a[1:].T @ b[:-1] + a[:-1].T @ b[1:]
    return (a.T @ b + neighbours*near)/n

def height(fear, news):
    z = [100*(k[:-2] - 1) for k in news]  # two quarters old
    z = np.column_stack([np.ones(n)] + z)
    x = (g[2:]**-fear*R[2:])[:, None]*z
    # many values of patience at once, around the one that fits the mean
    reach = 0.006 + 0.004*fear
    q = np.exp(np.linspace(-reach, reach, 81))/x[:, 0].mean()
    # a moment is q*x - z, so its variance is a quadratic in q
    k = q[:, None, None]
    omega = (k*k*noise(x, x) - k*(noise(x, z) + noise(z, x))
             + noise(z, z))
    m = q[:, None]*x.mean(0) - z.mean(0)
    w = np.linalg.solve(omega, m[:, :, None])[:, :, 0]
    return n*(m*w).sum(1).min()

fears = np.r_[0:5:0.1, 5:20.5:0.5]
print("news      floor   line   under water")
plt.figure(figsize=(6, 3.7))
for name, news, colour in [("the rate", [R], "C0"),
                           ("growth", [g], "C2"),
                           ("both", [R, g], "C1")]:
    s = np.array([height(f, news) for f in fears])
    line = chi2.ppf(0.95, len(news))
    wet = fears[s <= line]
    end = "and up" if s[-1] <= line else f"to {wet[-1]:.1f}"
    shore = f"{wet[0]:.1f} {end}" if len(wet) else "nothing"
    print(f"{name:9s}{s.min():6.1f}{line:7.2f}   {shore}")
    plt.plot(fears, s/line, color=colour)
    plt.text(20.2, s[-1]/line, name, color=colour, va="center")
plt.axhline(1, color="C3", ls=":")
plt.xlim(0, 23)
plt.ylim(0, 3)
plt.xlabel("fear of a bad year, γ")
plt.ylabel("height, in water lines")
```

The rate builds a wall on the left and none on the right. Growth builds one on the right. Together they shut the saver in, but they also lift her off the floor: "both" starts at four fifths of the water line.

Now set `neighbours = 0`. The floor of "both" rises above the line, and the same two pieces of news reject every saver.

=== codechallenge | gmm-weak-mirror | One question, asked from both sides
skills: gmm.s-sets
minutes: 14
level: advanced

If the real rate rises by one point, by how much more does spending grow? Call it $\psi$. You may explain growth by the rate, or the rate by growth and turn the answer over. Two-step GMM gives two different answers to this one question.

Write `S`. It takes one error a quarter and returns the height of the criterion, with the variance computed from these very errors. The rest of the code then finds the lowest point both ways. Treat quarters as unrelated here.

```python starter
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize_scalar

d = sm.datasets.macrodata.load_pandas().data
growth = 100*np.log(d["realcons"]/d["pop"]).diff().to_numpy()
inflation = 100*np.log(d["cpi"]).diff().to_numpy()
rate = d["tbilrate"].shift(1).to_numpy()/4 - inflation
y, x = growth[3:] - growth[3:].mean(), rate[3:] - rate[3:].mean()
# the news of two quarters earlier
z = np.column_stack([rate, growth])[1:-2]
z, n = z - z.mean(0), len(y)

def two_step(y, x):
    a, q, w = z.T @ x, z.T @ y, z.T @ z
    for _ in range(2):
        b = a @ np.linalg.solve(w, q)/(a @ np.linalg.solve(w, a))
        m = z*(y - b*x)[:, None]
        w = m.T @ m  # the weights for the second step
    return b

def S(u):
    # each quarter's pull on each instrument
    m = ...
    # the variance of the pulls, with no mean taken out
    omega = ...
    return ...

def lowest(y, x, low, high):
    f = lambda b: S(y - b*x)
    return minimize_scalar(f, bounds=(low, high), method="bounded").x

psi = lowest(y, x, 0, 3)
one_over_psi = lowest(x, y, 0.4, 6)
```

```python tests
u = y - 0.5*x
m = z*u[:, None]
right = n*m.mean(0) @ np.linalg.solve(m.T @ m/n, m.mean(0))
assert np.isclose(S(u), right), f"S(y - 0.5x) is {right:.3f}"
assert np.isclose(S(-7*u), S(u)), "S must not feel the size of u"
assert np.isclose(psi*one_over_psi, 1, atol=0.002), "both ways, one answer"
a, b = two_step(y, x), two_step(x, y)
print(f"two-step: {a:.2f}, or 1/{b:.2f} = {1/b:.2f}")
print(f"updated:  {psi:.2f}, or 1/{one_over_psi:.2f} = "
      f"{1/one_over_psi:.2f}")
```

```python solution
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize_scalar

d = sm.datasets.macrodata.load_pandas().data
growth = 100*np.log(d["realcons"]/d["pop"]).diff().to_numpy()
inflation = 100*np.log(d["cpi"]).diff().to_numpy()
rate = d["tbilrate"].shift(1).to_numpy()/4 - inflation
y, x = growth[3:] - growth[3:].mean(), rate[3:] - rate[3:].mean()
z = np.column_stack([rate, growth])[1:-2]
z, n = z - z.mean(0), len(y)

def two_step(y, x):
    a, q, w = z.T @ x, z.T @ y, z.T @ z
    for _ in range(2):
        b = a @ np.linalg.solve(w, q)/(a @ np.linalg.solve(w, a))
        m = z*(y - b*x)[:, None]
        w = m.T @ m  # the weights for the second step
    return b

def S(u):
    m = z*u[:, None]
    omega = m.T @ m/n
    return n*m.mean(0) @ np.linalg.solve(omega, m.mean(0))

def lowest(y, x, low, high):
    f = lambda b: S(y - b*x)
    return minimize_scalar(f, bounds=(low, high), method="bounded").x

psi = lowest(y, x, 0, 3)
one_over_psi = lowest(x, y, 0.4, 6)
```

hint: Multiply every row of z by that quarter's error: `z*u[:, None]`.
hint: The variance is `m.T @ m/n`. The height is n times the mean, times the inverse variance, times the mean.
hint: `n*m.mean(0) @ np.linalg.solve(omega, m.mean(0))`
success: The lowest point of S does not care which variable stands on the left.

=== read | gmm-weak-update | Weights that move with the answer
skills: gmm.weak-identification, gmm.s-sets
minutes: 10
level: advanced

In the last exercise two-step GMM said 0.44 from one side and 1.20 from the other. The lowest point of $S$ said 0.66 both times. Where does the difference come from?

Two-step GMM freezes the weights at a first guess and then moves $\theta$. The lowest point of $S$ computes the weights again at every $\theta$ it visits. Hansen, Heaton and Yaron named this **continuous updating** when they compared the ways to weigh [@hansenheatonyaron1996].

::: statement What updating buys
Let $\hat\theta$ minimise $S(\theta) = n\,\bar m(\theta)'\hat\Omega(\theta)^{-1}\bar m(\theta)$.

1. The estimate lies in every S set that is not empty.
2. If the moments are rewritten as $A(\theta)\,m(y, \theta)$, with an invertible matrix $A(\theta)$, then $S$ is the same function and $\hat\theta$ does not move.
:::

::: proof Both in one line each
The S set holds all points below a line, so if it holds any, it holds the lowest.

Rewriting turns $\bar m$ into $A\bar m$ and $\hat\Omega$ into $A\hat\Omega A'$. The two factors of $A$ cancel:

$$
n\,\bar m'A'\,(A\hat\Omega A')^{-1}A\,\bar m = n\,\bar m'\hat\Omega^{-1}\bar m.
$$

For the saver, $y - \psi x = -\psi\,(x - y/\psi)$. The two ways to write the error differ by the factor $-\psi$, which is such an $A$. Two-step GMM keeps $\hat\Omega$ fixed, so nothing cancels.
:::

## Many moments

Weak moments are often many. Each is easy to add, and each brings a little noise into the fitted regressor. Here the total strength stays at 10 and is shared among more and more instruments. The true effect is 0 and least squares says 0.79.

| Moments | Two-step, centre | Updated, centre | Updated, middle half |
|---|---|---|---|
| 1 | 0.00 | 0.00 | −0.25 to 0.19 |
| 3 | 0.15 | 0.00 | −0.27 to 0.19 |
| 10 | 0.39 | 0.01 | −0.30 to 0.21 |
| 30 | 0.60 | 0.04 | −0.35 to 0.28 |

Two-step GMM walks towards least squares. Updating stays at home. The errors here have one size, so two steps come down to two-stage least squares. Updating comes down to an old friend, the likelihood estimate that Anderson and Rubin derived for a single equation in 1949 [@anderson1949]. Weights that allow for errors of any size draw the same picture.

::: pitfall The price of a good centre
The updated estimate has fat tails. With 30 moments, 7 % of the studies land more than 2 away from the truth, and hardly any two-step estimate does. Its usual standard error is also too small when moments are many. Newey and Windmeijer give one that is right [@neweywindmeijer2009].
:::

## What came after the S set

The S set spends one degree of freedom on every moment, needed or not. With 30 strong moments a typical set is twice as long as it has to be. And one in 26 is empty, although every moment holds. Kleibergen's test looks only along the direction in which the moments would move with $\theta$, and spends as many degrees as there are parameters [@kleibergen2005]. Andrews and Mikusheva built conditional tests that lose nothing when identification is strong [@andrewsmikusheva2016]. In 2022 they went a step further. Where identification is a concern, they recommend quasi-Bayes: read $\exp(-S/2)$ as a likelihood, give it a prior, and take the posterior [@andrewsmikusheva2022]. What is still argued about is how to do this for one coefficient among many without losing power.

::: practice What to do on Monday
1. Draw $S$ along each parameter that matters.
2. Where a wall stands lower than about 10, more than one study in nine has no end. Print the S set there, and not the standard error.
3. Estimate by updating as well as in two steps. If the two differ by more than a standard error, identification is the first suspect.
4. Prefer three moments with a reason to thirty without one.
:::

```python check
import numpy as np
def studies(l, mu2=10.0, rho=0.8, n=1000, R=20000, seed=3):
    rng = np.random.default_rng(seed)
    v = rng.normal(size=(R, l))
    e = rho*v + np.sqrt(1 - rho**2)*rng.normal(size=(R, l))
    x = v.copy()
    x[:, 0] += np.sqrt(mu2)
    off, tail = n - l - 1, np.sqrt(1 - rho**2)
    vv, w = rng.chisquare(off, R), rng.normal(size=R)
    ve = rho*vv + tail*np.sqrt(vv)*w
    ee = (rho**2*vv + 2*rho*tail*np.sqrt(vv)*w
          + tail**2*(w**2 + rng.chisquare(off - 1, R)))
    xx, xe, e2 = (x*x).sum(1), (x*e).sum(1), (e*e).sum(1)
    a = ee*vv - ve**2
    b = -(e2*vv + ee*xx - 2*xe*ve)
    k = (-b - np.sqrt(b*b - 4*a*(e2*xx - xe**2)))/(2*a)
    ols = (xe + ve)/(xx + vv)
    return ols, xe/xx, (xe - k*ve)/(xx - k*vv)
told = {1: (0.00, 0.00, -0.25, 0.19), 3: (0.15, 0.00, -0.27, 0.19),
        10: (0.39, 0.01, -0.30, 0.21), 30: (0.60, 0.04, -0.35, 0.28)}
for l, (two, cu, lo, hi) in told.items():
    ols, tsls, liml = studies(l)
    got = [np.median(tsls), np.median(liml), *np.percentile(liml, [25, 75])]
    assert np.allclose(got, [two, cu, lo, hi], atol=0.0101), (l, got)
    assert round(np.median(ols), 2) == 0.79
assert round((abs(liml) > 2).mean(), 2) == 0.07
assert (abs(tsls) > 2).mean() < 0.001
from scipy.stats import chi2
line = chi2.ppf(0.95, 30)
J = chi2.rvs(29, size=200000, random_state=1)
half = np.sqrt(np.maximum(line - J, 0))
assert round(np.median(half)/1.96, 1) == 2.0
assert round(1/chi2.sf(line, 29)) == 26
```

=== quiz | gmm-weak-short | The sharpest answer in the paper
skills: gmm.s-sets
minutes: 4
level: advanced

With two moments the S set for a price elasticity is −3.1 to −0.2, and the lowest S is 0.1. With a third moment the set is −1.1 to −0.8, and the lowest S is 7.6. The water line for three moments is 7.81. What do you make of the third moment?

- [ ] It carries most of the information, so it should lead the paper. :: Information narrows a set without lifting its floor. Here the floor rose from 0.1 to 7.6.
- [ ] It must be weak, because weak moments shorten sets. :: A weak moment adds little to S at any value. It cannot lift the floor like this.
- [x] It contradicts the other two, so hardly any value survives. :: Only 0.2 of water is left above the floor.
- [ ] Nothing, until the sample is larger. :: The floor already says something: no elasticity makes the three moments small together.
hint: Compare the floor with the water line before you look at the width.
explain: Print the floor beside the set. A set that is short because its floor is high reports a quarrel among the moments, not a sharp measurement.

=== numeric | gmm-weak-slope | The low side of the valley
skills: gmm.weak-identification
minutes: 5
level: advanced

The errors $\varepsilon$ and $v$ both have variance 1, and their covariance is 0.5. The instruments have $\pi'Z'Z\pi = 12$. You test a value that lies 1 below the truth, so $\Delta = 1$. How far above its noise does the valley stand there, on average?

answer: 4
tol: 0.05
hint: Var(ε + Δv) = Var(ε) + 2Δ Cov(ε, v) + Δ² Var(v).
explain: The noise has variance 1 + 1 + 1 = 3, so the wall is 12/3 = 4 high. One unit above the truth the variance is 1 − 1 + 1 = 1, and the wall is 12 high. The same distance, three times the height.

```python check
def wall(delta):
    return 12*delta**2/(1 + 2*delta*0.5 + delta**2)
assert wall(-1) == 12
answer = wall(1)
```

=== multi | gmm-weak-reasons | Why is this set so short?
skills: gmm.s-sets, gmm.weak-identification
minutes: 4
level: advanced

An S set can be short for good reasons and for bad ones. Which of these make it shorter? Choose every one that does.

- [x] Instruments that move the regressor a great deal :: High walls near the truth: the good reason.
- [x] Moments that no single value can satisfy together :: The floor rises towards the water line, and the shore closes in.
- [ ] A first guess that lies close to the answer :: The set is read off the whole curve. No search and no first guess is involved.
- [ ] Instruments that hardly move the regressor :: They leave the walls low, so the set grows longer or loses its end.
hint: How steep are the walls, and how much water stands above the floor?
explain: Steep walls are information. A high floor is a misfit. The set alone cannot tell you which of the two you are looking at, and its floor can.

=== case | gmm-weak-referee | Risk aversion, estimated to a tenth
skills: gmm.s-sets, gmm.weak-identification
minutes: 8
level: advanced

You referee a paper on household saving. The abstract says: "Our preferred specification yields the most precise estimate of risk aversion to date." The authors searched values from 0 to 20.

| | (1) | (2) | (3) |
|---|---|---|---|
| Moments, unknowns | 2, 1 | 5, 1 | 9, 1 |
| Two-step estimate | 6.0 | 2.1 | 1.4 |
| Standard error | (4.1) | (0.7) | (0.3) |
| 95 % S set | 1.2 to 20 | 0.9 to 4.4 | 1.3 to 1.6 |
| Lowest S | 0.2 | 6.9 | 16.5 |
| 95 % line | 5.99 | 11.07 | 16.92 |

step: Which row do you read first?
- [ ] The standard errors, since they fall from 4.1 to 0.3. :: They describe the floor of the valley and assume that the moments agree.
- [ ] The S sets, since they are valid at any strength. :: They are, but on their own they cannot say why they shrink.
- [x] The lowest S against its line. :: 0.2 of 5.99, then 6.9 of 11.07, then 16.5 of 16.92: the moments agree less and less.
explain: The width of a set means information only when the floor is low.

step: What has happened between columns (1) and (3)?
- [x] The added moments contradict the first two. :: Few values survive all nine. In (3) only 0.4 of water is left, and the shore has closed around the least bad value.
- [ ] Each moment added information, and the estimate converged to 1.4. :: Then the floor would have stayed near what chance gives, about 8 for nine moments and one unknown.
- [ ] The sample grew, and the precision with it. :: The table changes the moments, not the sample.
explain: With nine good moments and one unknown the lowest S would be about 8, give or take 4. It is 16.5.

step: The set in column (1) ends at 20. What do you ask the authors to write?
- [ ] That risk aversion lies between 1.2 and 20. :: The 20 is where the search stopped, not where the data did.
- [x] That the data give a lower bound only. :: At 20 the search ended. A shore at the edge of the grid is no shore.
- [ ] Nothing, because the estimate of 6.0 is not significant. :: The set excludes 0. That is a finding, whatever the standard error says.
explain: Always say where the search ended. The honest abstract reads: "Two moments give a lower bound of 1.2. Seven more moments contradict them."

```python check
import numpy as np
from scipy.stats import chi2
lines = [round(chi2.ppf(0.95, k), 2) for k in (2, 5, 9)]
assert lines == [5.99, 11.07, 16.92]
assert (chi2.mean(8), chi2.std(8)) == (8, 4)
```
