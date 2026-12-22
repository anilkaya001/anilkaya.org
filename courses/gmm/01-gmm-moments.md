---
course: gmm
module: gmm-moments
title: 1 · Moment conditions
summary: Say what must be zero on average, and let the data find the number that makes it so.
---

=== read | gmm-moments-01 | Where all the pulls cancel
skills: gmm.moment-conditions
minutes: 9
level: advanced
figure: gmm/one

Sixty-two strikes in American factories. How long does a strike last?

Tie every strike to the answer $\theta$ with a rope. A strike of $x$ days pulls with the strength $x - \theta$: up if it lasted longer, down if it was shorter. Put $\theta$ at 20 and most ropes pull up. Put it at 80 and most pull down. At one place all the pulls cancel, and that is 43 days. You know this place as the average. (In the picture beside the text 48 other readings hold a beam. Pull it and let go.)

Now change the rule. Every strike pulls equally hard, and only its side counts. The pulls cancel at 27 days: the median.

Two rules, two answers. Add a single strike of 500 days, and the first answer moves to 50. The second stays at 27.

You never said what the strikes look like. You only said what must be zero on average.

## One idea with many names

A **moment condition** is such a sentence, written as mathematics: some function $m$ of an observation and the parameter has mean zero at the true value. Much of what you have learned is a choice of $m$.

| What you believe | The pull m | The answer |
|---|---|---|
| distances to θ cancel | $x - \theta$ | the average |
| half lie on each side of θ | $\sign(x - \theta)$ | the median |
| the error has nothing to do with x | $x\,(y - x\beta)$ | [least squares](/lab/ordinary-least-squares/#ols-math-01) |
| the error has nothing to do with z | $z\,(y - x\beta)$ | [instrumental variables](/lab/instrumental-variables-2sls/#iv2sls-2sls-01) |
| the likelihood is flat at its top | the score: the slope of one observation's log-likelihood | [maximum likelihood](/lab/maximum-likelihood-numerical-econometrics/) |

The right column was never assumed. It follows from the left one.

::: statement The method of moments
Let $y_1, \dots, y_n$ be independent draws from one law, and let $\theta$ be a single number. Suppose that $\E[m(y_i, \theta)] = 0$ holds at $\theta_0$ and nowhere else. The estimate solves

$$ {#eq:mm}
\bar m(\hat\theta) = \frac1n\sum_{i=1}^n m(y_i, \hat\theta) = 0 .
$$

Let $m$ be smooth in $\theta$, with a finite variance $\Omega = \Var(m(y_i, \theta_0))$ and a mean slope $D = \E[\partial m/\partial\theta]$ that is not zero. For $\theta$ near $\theta_0$ let no slope be steeper than $B(y_i)$, a variable with a finite mean. If $\hat\theta \pto \theta_0$, then

$$ {#eq:se}
\sqrt n\,(\hat\theta - \theta_0) \;\dto\; \N\!\left(0,\; \frac{\Omega}{D^2}\right).
$$
:::

(An arrow with a $p$ is read "settles on", an arrow with a $d$ "has a distribution that tends to".)

So one formula gives every standard error in the table: **the noise of the pulls, divided by how fast the pull changes when θ moves.** For the average the slope is −1, and what is left is the old $\sigma/\sqrt n$.

::: proof One line of Taylor
Expand the mean pull around the truth. For some $\theta^*$ between $\hat\theta$ and $\theta_0$,

$$
0 = \bar m(\hat\theta) = \bar m(\theta_0) + \bar m'(\theta^*)\,(\hat\theta - \theta_0).
$$

Solve for the error of the estimate and multiply by $\sqrt n$:

$$
\sqrt n\,(\hat\theta - \theta_0) = -\,\frac{\sqrt n\,\bar m(\theta_0)}{\bar m'(\theta^*)} .
$$

On top stands a mean of independent terms with mean zero, so it tends to $\N(0, \Omega)$ by the central limit theorem. At the bottom stands the average slope at $\theta^*$, which is caught between $\hat\theta$ and $\theta_0$. No slope near $\theta_0$ is steeper than $B$, so the averages settle on their means at all these $\theta$ at once. This one tends to $D$. Divide.

Does $\hat\theta$ arrive at $\theta_0$ at all? If the pull falls as $\theta$ rises, as those of the average and the median do, it must. A little above $\theta_0$ the mean pull is negative, and in a large sample the average pull is too. A little below $\theta_0$ both are positive. The estimate is caught in between.
:::

The median's pull jumps instead of sloping, so the first part of this proof does not cover it. The result survives, with the slope of the *mean* pull in the place of $D$. That slope is $-2f(\theta_0)$, where $f$ is the density. So the error of a median is $1/(2f(\theta_0)\sqrt n)$: a middle in a crowd is easy to find.

::: aside An old method with a new reach
In 1894 Karl Pearson took one lopsided curve of measurements apart into two normal ones, by calculating its moments [@pearson1894]. In 1958 Denis Sargan asked how to choose when there are more instruments than the method needs [@sargan1958]. In 1982 Lars Peter Hansen answered for moments of every kind, and for observations that follow one another in time [@hansen1982]. That is the G in GMM: generalised.
:::

::: pitfall A belief cannot fail when nothing is left over
With one pull and one unknown the data nearly always obey. Some θ makes the mean pull exactly zero, whether or not the sentence behind it is true in the population. A perfect fit of [eq:mm] is no evidence for your belief. The first evidence comes with one more moment than you need.
:::

::: practice Write the sentence first
- Finish this line before you open the data: "In the population, … averages to zero."
- Say why it should be true: a law of accounting, a lottery, a plan that people follow.
- If you cannot defend the sentence in words, no weighting matrix will do it for you.
:::

```python check
import numpy as np
import statsmodels.api as sm
x = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
assert len(x) == 62 and round(x.mean()) == 43 and np.median(x) == 27
assert (x > 20).sum() > 31 > (x > 80).sum()
more = np.append(x, 500)
assert round(more.mean()) == 50 and np.median(more) == 27
# the median of an exponential law has the density one half: error 1/root n
rng = np.random.default_rng(2)
middle = np.median(rng.exponential(size=(6000, 401)), axis=1)
assert abs(middle.std()*401**.5 - 1) < .04, middle.std()*401**.5
```

=== read | gmm-moments-02 | Three answers to one question
skills: gmm.gmm-identification
minutes: 10
level: advanced
figure: gmm/valley

Suppose a strike ends as a glass in a café does: by accident, and never of old age. Each day that it still runs, it has the same chance of ending, however long it has lasted. That is the exponential law, and it is a strong belief. It leaves one unknown, the mean length $\theta$, and it says more than one thing about it.

| What the law says | In the data | So θ is |
|---|---|---|
| the mean length is θ | 42.7 days | 42.7 |
| a share $e^{-28/\theta}$ still runs after 28 days | 29 of 62 | 36.8 |
| the mean of the squares is $2\theta^2$ | 3,889 | 44.1 |

Three equations, one unknown, and no θ that obeys all three. Which one do you trust? None of them alone, and all of them a little. Let the three pulls act together, and look for the place where they are smallest as a whole. The picture beside the text draws that place as the floor of a valley, for three other sources. Push the ball up the wall, and it rolls back to the answer that misses least.

::: statement The GMM estimate
Let $m(y_i, \theta)$ hold $l$ moments and $\theta$ hold $k \le l$ parameters. Let $W$ be a positive definite matrix of weights, so that no miss is free. The GMM estimate is

$$ {#eq:gmm}
\hat\theta = \argmin_\theta\; \bar m(\theta)'\,W\,\bar m(\theta).
$$

1. If $l = k$ and some $\theta$ makes $\bar m$ zero, that $\theta$ is the estimate for every $W$.
2. If $l > k$, the lowest value is above zero in general, and the estimate depends on $W$.
3. Let the mean of $m(y_i, \theta)$ be smooth in $\theta$ and zero at $\theta_0$, with the slopes $D = \E[\partial m/\partial\theta']$ there. If $D$ has rank $k$, then no other $\theta$ near $\theta_0$ satisfies the conditions.
:::

::: proof Why the rank decides
For the first claim: the criterion is never negative, and it is zero exactly when $\bar m(\theta) = 0$, whatever $W$. The second is the same sentence read the other way.

For the third, move a short step $h$ away from the truth. The mean of the moments becomes $\E[m(y_i, \theta_0 + h)] = Dh + r$, where the rest $r$ shrinks faster than $h$. If $D$ has rank $k$, then $Dh$ is at least $c\norm{h}$ long, with a constant $c > 0$: no step is invisible. So for a short step $Dh$ outweighs $r$, and the mean cannot be zero.
:::

With as many moments as parameters the model is **just identified**. With more it is **over-identified**, and what is left over at the lowest point will become a test in [module 3](/lab/generalized-method-of-moments/#gmm-overid-01).

## Equal weights are a choice as well

It sounds fair to give every moment the weight one. Try it on the strikes. Measured in days, the answer is 44.1, exactly what the squares say alone. Measured in years, it is 37.4, close to what the share says alone. The square of 40 days is 1,600, and the square of 0.11 years is 0.01, so the unit of time decided whom to believe.

[Module 4](/lab/generalized-method-of-moments/#gmm-efficient-01) takes the weights from the noise of the moments, and units drop out. It says 42.4.

::: pitfall Fewer equations than unknowns: a river
Take a saver who chooses between spending a dollar and putting it into a bill. She has a patience $\delta$ and a fear of bad times $\gamma$. If she plans ahead, then

$$ {#eq:saver}
\E\big[\,\delta\, g^{-\gamma} R\,\big] = 1,
$$

where $g$ is the growth of her consumption and $R$ what the bill returns after inflation. That is one equation with two unknowns. Here are five savers, and each one fits 202 American quarters to the last digit.

| Fear γ | 0 | 1 | 2 | 5 | 10 |
|---|---|---|---|---|---|
| Patience δ, a year | 0.99 | 1.01 | 1.03 | 1.10 | 1.22 |

The floor of this valley is not a point. It is a river, and more quarters make it narrower, not shorter. [Module 5](/lab/generalized-method-of-moments/#gmm-weak-idea) builds a dam.
:::

::: practice Count, then look at the slopes
- Count moments and unknowns. With $l < k$ stop here.
- Then ask of each unknown: which moment moves when it moves? Two moments that move together count as one.
- Put the moments into comparable units before you look at the criterion.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize_scalar
x = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
assert (x > 28).sum() == 29 and round((x**2).mean()) == 3889
assert round(-28/np.log(29/62), 1) == 36.8
assert round(np.sqrt((x**2).mean()/2), 1) == 44.1
def equal(unit):
    def q(t):
        y, s = x/unit, t/unit
        return ((y - s).mean()**2 + ((x > 28).mean() - np.exp(-28/t))**2
                + (y**2 - 2*s*s).mean()**2)
    return minimize_scalar(q, bounds=(30, 60), method="bounded",
                           options=dict(xatol=1e-9)).x
assert (round(equal(1), 1), round(equal(365), 1)) == (44.1, 37.4)
m = lambda t: np.column_stack([x - t, (x > 28) - np.exp(-28/t),
                               x**2 - 2*t*t])
t = 42.7
for _ in range(2):
    W = np.linalg.inv(m(t).T @ m(t)/62)
    q = lambda s: m(s).mean(0) @ W @ m(s).mean(0)
    t = minimize_scalar(q, bounds=(30, 60), method="bounded").x
assert round(t, 1) == 42.4, t
d = sm.datasets.macrodata.load_pandas().data
c, p = (d["realcons"]/d["pop"]).to_numpy(), d["cpi"].to_numpy()
g = c[1:]/c[:-1]
R = (1 + d["tbilrate"].to_numpy()[:-1]/400)/(p[1:]/p[:-1])
assert len(g) == 202
year = [round((1/(g**-k*R).mean())**4, 2) for k in (0, 1, 2, 5, 10)]
assert year == [0.99, 1.01, 1.03, 1.10, 1.22], year
```

=== code | gmm-moments-03 | One solver, four old friends
skills: gmm.moment-conditions
minutes: 11
level: advanced

Here is a solver that knows no statistics. You hand it the pulls, one row a strike and one column a moment, and it looks for the place where their means are smallest. The errors come from one formula too: noise over slope.

It is asked four questions about the same strikes. In the last two, output runs above or below what was expected, and the question is whether good times shorten a strike. Which four methods will you recognise?

```python
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize

d = sm.datasets.strikes.load_pandas().data
days = d["duration"].to_numpy(float)
# output above what was expected, as a share
X = np.column_stack([np.ones(len(days)), d["iprod"]])

def solve(pulls, start):
    def miss(theta):
        m = pulls(theta).mean(0)
        return m @ m
    fine = dict(xatol=1e-8, fatol=1e-16, maxiter=4000)
    return minimize(miss, start, method="Nelder-Mead", options=fine).x

def errors(pulls, theta, h=1e-5):
    m = pulls(theta)
    omega = m.T @ m/len(m)                    # the noise
    D = np.column_stack([                     # the slope
        (pulls(theta + e).mean(0) - pulls(theta - e).mean(0))/(2*h)
        for e in h*np.eye(len(theta))])
    inverse = np.linalg.inv(D)
    return np.sqrt(np.diag(inverse @ omega @ inverse.T)/len(m))

beliefs = {
    "distances cancel": (
        lambda t: (days - t)[:, None], [30.0]),
    "sides cancel": (
        lambda t: np.sign(days - t)[:, None], [30.0]),
    "log days, error unrelated to output": (
        lambda t: X*(np.log(days) - X @ t)[:, None], [3.0, 0.0]),
    "days in ratio to their mean, unrelated": (
        lambda t: X*(days/np.exp(X @ t) - 1)[:, None], [3.0, 0.0]),
}
for name, (pulls, start) in beliefs.items():
    theta = solve(pulls, start)
    print(name)
    if name == "sides cancel":
        print(f"   {theta[0]:.2f}")
        continue
    for value, err in zip(theta, errors(pulls, theta)):
        print(f"   {value:6.2f}  (se {err:.2f})")

gamma = sm.families.Gamma(sm.families.links.Log())
likelihood = sm.GLM(days, X, family=gamma).fit().params
print("\nold friends")
print(f"   mean {days.mean():.2f}, median {np.median(days):.2f}")
print(f"   least squares {sm.OLS(np.log(days), X).fit().params.round(2)}")
print(f"   likelihood    {likelihood.round(2)}")
```

The first two are the average and the median. The third is least squares, with standard errors that allow for errors of different sizes: nobody asked for robust errors, they came with the formula. The fourth is the maximum likelihood estimate when lengths follow the exponential law.

Both slopes are near −9.35. One percentage point of output above expectation goes with strikes about 9 % shorter.

All 62 strikes began in a June, and the output surprise takes only nine values. Strikes that share a value may share their luck. So add up the pulls inside each group first, as for every [cluster](/lab/ordinary-least-squares/#ols-robust-clusters). The errors of the two slopes are then 3.5 and 2.9 instead of 3.8 and 3.0. Nine groups are few, so take neither pair to the last digit.

```python check
n, june = len(days), X[:, 1]
groups, told = np.unique(june), []
assert len(groups) == 9
for pulls, start in list(beliefs.values())[2:]:
    t = solve(pulls, start)
    D = np.column_stack([
        (pulls(t + e) - pulls(t - e)).mean(0)/2e-5 for e in 1e-5*np.eye(2)])
    S = np.array([pulls(t)[june == g].sum(0) for g in groups])
    A = np.linalg.inv(D)
    V = A @ S.T @ S @ A.T/n**2*(9/8)*((n - 1)/(n - 2))
    told.append([round(V[1, 1]**.5, 1), round(errors(pulls, t)[1], 1)])
assert told == [[3.5, 3.8], [2.9, 3.0]], told
```

=== interactive | gmm-moments-04 | Same strikes, another clock
skills: gmm.gmm-identification
minutes: 7
level: advanced
param: theta | Your answer θ, in days | 30 to 60 by 0.5 | 50
param: unit | Days in one unit of time | 1 to 365 by 7 | 1

The three moments of the strikes, each with the weight one. The three thin valleys belong to one moment each, and the thick one is their sum, scaled to the height of the picture. Bring your answer down to the lowest point.

Then turn the clock from a day to about a week, a month, a year. Predict which of the three thin valleys the thick one will follow.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

x = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
unit, theta = {{unit}}, {{theta}}

def squared_pulls(t):
    t = np.atleast_1d(np.asarray(t, float))[:, None]
    y, s = x/unit, t/unit
    return np.column_stack([
        (y - s).mean(1),
        ((x > 28) - np.exp(-28/t)).mean(1),
        (y**2 - 2*s**2).mean(1)])**2

grid = np.linspace(30, 60, 301)
parts = squared_pulls(grid)
total = parts.sum(1)
plt.figure(figsize=(6, 3.7))
names = [("mean", "right"), ("share", "center"), ("squares", "left")]
for (name, side), part in zip(names, parts.T):
    low = grid[part.argmin()]
    plt.plot(grid, part/part.max(), color="C3", lw=1)
    plt.plot(low, 0, "|", color="C3", ms=12)
    plt.text(low, -0.11, name, color="C3", ha=side)
    print(f"{name:8s} alone says {low:.1f}")
plt.plot(grid, total/total.max(), color="C1")
height = squared_pulls(theta).sum()/total.max()
plt.plot(theta, height, "o", color="C2", ms=9)
plt.ylim(-0.14, 1.02)
plt.xlabel("mean length θ, days")
plt.ylabel("criterion, share of its highest value")
print(f"together: {grid[total.argmin()]:.1f}, with a unit of "
      f"{unit:.0f} day{'s' if unit > 1 else ''}")
print(f"your {theta:.1f} stands at {height:.3f}")
print(f"the lowest point at {total.min()/total.max():.3f}")
```

In days the squares are counted in thousands, and nobody else is heard. In years they are hundredths, and the share, which has no unit, takes over. A criterion with the weight one is not neutral. It listens to whoever speaks in the larger numbers.

=== quiz | gmm-moments-05 | What the bus company promised
skills: gmm.moment-conditions
minutes: 4
level: advanced

A bus company promises: "Half of all waits are shorter than 6 minutes." You time a few hundred waits $w$. Which moment condition says what the company said?

- [ ] $\E[w - 6] = 0$ :: That says the *average* wait is 6 minutes. A few very long waits can break it while the promise holds.
- [ ] $\E[(w - 6)^2] = 0$ :: A square has mean zero only if every single wait is exactly 6 minutes.
- [x] $\E[\ind{w \le 6} - 0.5] = 0$ :: The share of waits up to 6 minutes, minus one half, is zero on average.
- [ ] $\E[\ind{w \le 6}] = 0$ :: That says that nobody ever waits less than 6 minutes.
hint: Say the promise as a share, and subtract what the share should be.
explain: Any statement about shares, averages or relations can be written as something that is zero on average. The art is to write down the sentence you mean, and not its neighbour.

=== quiz | gmm-moments-06 | Two equations, two unknowns
skills: gmm.gmm-identification
minutes: 4
level: advanced

Orders arrive at a kiosk at a rate λ an hour, and an order is worth s on average. You see only the takings $V$ of each hour. Mornings and afternoons give two moment conditions, $\E[V - \lambda s] = 0$ for each. What can GMM find?

- [ ] Both λ and s, since there are two equations for two unknowns. :: The count is right and the conclusion is not. Both equations ask for the same product.
- [ ] λ from the mornings and s from the afternoons. :: Each equation contains both unknowns in the same way, so neither can be given to one of them.
- [ ] Nothing at all, because λ and s are confounded. :: Their product is found very well.
- [x] The product λs, and nothing about λ or s alone. :: A kiosk with twice the orders at half the value has the same takings. The slopes D have rank one.
hint: Double λ and halve s. Which of the two equations notices?
explain: Counting is necessary and not enough. What counts is the rank of the slopes: how many directions of the parameters the moments can feel. A third moment, such as the number of orders in one hour, would settle it.

=== fillblank | gmm-moments-07 | More equations than unknowns
skills: gmm.moment-conditions
minutes: 3
level: advanced

A model that has more moment conditions than parameters is called ___.

lead: The exponential law gave three equations for the mean length of a strike.
accept: over-identified | overidentified | over identified | over-id | overid | over- identified
hint: With exactly as many it is called just identified.
explain: The extra moments are not waste. Weighted well, they sharpen the estimate. And what is left over at the lowest point tells you whether the beliefs behind them can hold together.

=== numeric | gmm-moments-08 | One share, one answer
skills: gmm.gmm-identification
minutes: 4
level: advanced

Another town, another list: of 80 strikes, 20 still ran after 40 days. If a strike ends at a constant rate, the share that still runs after $t$ days is $e^{-t/\theta}$. What mean length θ, in days, does this single moment give?

answer: 28.9
tol: 0.2
unit: days
hint: Set the share 20/80 equal to e to the power −40/θ, and take logarithms.
explain: The share is 0.25, so −40/θ = ln 0.25 = −1.386, and θ = 28.9 days. One moment and one unknown: the equation holds exactly, and nothing is left over to test the law.

```python check
import numpy as np
answer = -40/np.log(20/80)
```
