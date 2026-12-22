---
course: bayes
module: bayes-sampling
title: 3 · Walking the posterior
summary: How to average over a hill whose total nobody can compute, by sending somebody for a walk. And how to catch a walker who missed a part of it.
---

=== read | bayes-sampling-walk | A pedlar with a coin
skills: bayes.samplers
minutes: 10
level: advanced

You are a pedlar, and five villages lie along your road. You want to spend your days in them in proportion to the people who live there. You do not know how many people there are in all. You know the size of the village you are in, and you can ask for the size of the next.

So you make a rule. Every evening you toss a coin: up the road or down. If the next village is larger, you go. If it is smaller, you go with a chance equal to its size divided by the size of your own. Otherwise you stay another day. Where the road ends, you stay as well.

This is your diary after 100,000 days.

| Village | People | Share of all people | Share of your days |
|---|---|---|---|
| First | 100 | 6.7 % | 6.7 % |
| Second | 200 | 13.3 % | 13.5 % |
| Third | 300 | 20.0 % | 19.9 % |
| Fourth | 400 | 26.7 % | 26.6 % |
| Fifth | 500 | 33.3 % | 33.3 % |

The shares are right, and you never learned the total.

A posterior puts you in the same place. It is likelihood times prior, divided by an integral that hardly anybody can compute. That integral is the total. You can ask for the height of the hill wherever you stand, up to one unknown constant. The pedlar's rule shows that this is enough, because it only ever uses ratios.

::: statement Metropolis' rule
Let $p(\theta)$ be proportional to a function $f(\theta)$ that you can compute. From the place $\theta$ propose a place $\theta'$ by a symmetric rule: from $\theta'$ you would propose $\theta$ with the same chance. Go there with probability

$$ {#eq:accept}
\min\!\Big(1,\; \frac{f(\theta')}{f(\theta)}\Big),
$$

and otherwise stay, and count the place once more. If $\theta_t$ has the density $p$, then $\theta_{t+1}$ has it too. If the walker can reach every region, the averages along the walk settle at the averages under $p$, from almost any start [@tierney1994].
:::

::: proof As many go as come back
Think of a crowd of walkers that is spread like $p$. Take two places with $f(a) \ge f(b)$, and let $q$ be the chance of proposing one from the other, the same in both directions.

From $b$ to $a$ go $p(b)\,q$ walkers, because $a$ is higher and nobody refuses. From $a$ to $b$ go $p(a)\,q\,f(b)/f(a)$. Since $p$ and $f$ differ by one constant, $p(a)/f(a) = p(b)/f(b)$, and this is $p(b)\,q$ again. The two streams are equal. That holds for every pair of places, so nowhere does the crowd grow or shrink.

That the diary of a *single* walker settles at the spread of this crowd is a theorem on Markov chains. It asks only that the walker can get everywhere and does not go round in a fixed cycle.
:::

The rule comes from physics. Metropolis and four co-authors used it in 1953 to study interacting molecules on a computer called MANIAC [@metropolis1953]. Hastings widened it in 1970 to proposals that are not symmetric [@hastings1970].

## How long a step?

Let walkers roam over a single bell with a spread of 1, for 10,000 steps each.

| Length of a step | Steps accepted | Worth, in independent draws |
|---|---|---|
| 0.1 | 97 % | 30 |
| 1 | 70 % | 1,200 |
| 2.4 | 44 % | 2,300 |
| 10 | 13 % | 800 |

Tiny steps are nearly always accepted and lead nowhere. Huge steps are nearly always refused. **A walker who is never refused is not trying.** With many coefficients the best share of accepted steps settles at 0.234 [@roberts1997].

The last column is the **effective sample size**. The average over a walk of $n$ steps wobbles more than an average of $n$ independent draws, because neighbours in the diary resemble each other. If its variance is $\sigma^2/n_{\text{eff}}$, the walk is worth $n_{\text{eff}}$ draws. Report that number, not $n$.

And what are the draws good for? Every question about $\theta$ is now an average. The chance that it is positive is the share of positive draws. Whatever you compute from a draw is a draw of what you computed. No delta method, no second theory.

::: pitfall The day you stayed counts
The most common bug writes a line in the diary only after a move. The shares are then 5, 15, 25, 35 and 20 %. The fifth village, where a third of the people live, gets a fifth of the days.

Nothing looks wrong. The numbers are smooth, and no error is raised. A refused step is an entry all the same: this place, once more.
:::

::: practice Three habits
- Compute with logarithms, and accept if $\log u < \log f(\theta') - \log f(\theta)$, with $u$ uniform on 0 to 1. A product of a thousand densities is zero to a computer.
- Try the sampler first on a hill whose averages you know.
- Aim for a quarter to a half of the steps accepted, and print the effective sample size.
:::

```python check
import numpy as np
people = np.array([100, 200, 300, 400, 500])
P = np.zeros((5, 5))
for i in range(5):
    for j in (i - 1, i + 1):
        if 0 <= j < 5:
            P[i, j] = 0.5*min(1, people[j]/people[i])
    P[i, i] = 1 - P[i].sum()
p = people/people.sum()
assert np.allclose(p @ P, p)
moves = P - np.diag(np.diag(P))
only = p*moves.sum(1)
assert np.allclose(only/only.sum(), [0.05, 0.15, 0.25, 0.35, 0.20])
rng = np.random.default_rng(1)
here, days = 0, np.zeros(5)
for up, u in zip(rng.random(100000) < 0.5, rng.random(100000)):
    to = here + (1 if up else -1)
    if 0 <= to < 5 and u < people[to]/people[here]:
        here = to
    days[here] += 1
assert abs(days/1e5 - [0.067, 0.135, 0.199, 0.266, 0.333]).max() < 0.006
told = {0.1: (0.97, 30), 1.0: (0.70, 1200), 2.4: (0.44, 2300),
        10.0: (0.13, 800)}
for step, (share, worth) in told.items():
    x, went, total = rng.normal(size=400), 0.0, 0.0
    for _ in range(2000):
        y = x + step*rng.normal(size=400)
        go = np.log(rng.random(400)) < (x*x - y*y)/2
        x, went, total = np.where(go, y, x), went + go.mean(), total + x
    assert abs(went/2000 - share) < 0.015, (step, went/2000)
    # total lags by one step, which does not matter here
    got = 5/np.var(total/2000)
    assert 0.6 < got/worth < 1.6, (step, got)
```

=== code | bayes-sampling-students | Thirty-two students and forty walkers
skills: bayes.samplers
minutes: 11
level: advanced

Thirty-two students take an economics course. Fourteen are taught by a new method, and eight of these improve their grade. Of the other eighteen, three do. The data are those of Spector and Mazzeo [@spector1980].

A [logit](/lab/logit-probit/#logit-the-model-02) allows for their earlier marks and for a test. Its posterior has four dimensions and no formula. So forty walkers set out from forty places. They step together, and all of them cost little more than one. By how many points does the chance of a better grade go up with the new method? Say a number and a range before you run it.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from scipy.special import expit

# Did the grade improve? Earlier marks, a test, and the new method.
d = sm.datasets.spector.load_pandas().data
y, marks = d["GRADE"].to_numpy(), d[["GPA", "TUCE"]]
marks = (marks - marks.mean())/marks.std()
X = np.column_stack([np.ones(32), marks, d["PSI"]])
# spreads of the prior, all around zero
prior = np.array([5, 2.5, 2.5, 2.5])

def log_height(b):
    # log likelihood plus log prior, one number for each walker
    u = b @ X.T
    return (y*u - np.logaddexp(0, u)).sum(1) - ((b/prior)**2).sum(1)/2

rng = np.random.default_rng(2)
# steps are shaped like the hill around its top
shape = np.linalg.cholesky(sm.Logit(y, X).fit(disp=0).cov_params()).T
here = 3*rng.normal(size=(40, 4)) @ shape
height, diary, went = log_height(here), [], 0
for _ in range(500):
    there = here + 1.2*rng.normal(size=(40, 4)) @ shape
    new = log_height(there)
    go = np.log(rng.random(40)) < new - height
    here = np.where(go[:, None], there, here)
    height = np.where(go, new, height)
    diary.append(here)
    went += go.mean()/500
# forget the way up
b = np.array(diary)[100:].reshape(-1, 4)

# every draw of the coefficients gives a draw of the effect
with_it, without = X.copy(), X.copy()
with_it[:, 3], without[:, 3] = 1, 0
effect = 100*(expit(b @ with_it.T) - expit(b @ without.T)).mean(1)

low, high = np.percentile(effect, [2.5, 97.5])
print(f"steps accepted: {went:.0%}")
print(f"effect {effect.mean():.0f} points, 95 % {low:.0f} to {high:.0f}")
print(f"chance that the method helps: {np.mean(effect > 0):.0%}")
print(f"chance that it adds 20 points: {np.mean(effect > 20):.0%}")

plt.figure(figsize=(6, 3.7))
plt.hist(effect, bins=60, color="C1", alpha=0.85)
plt.axvline(0, color="C3", ls=":")
plt.axvline(100*(8/14 - 3/18), color="C2")
plt.xlabel("points added to the chance of a better grade")
plt.yticks([])
plt.text(41.5, plt.ylim()[1]*0.93, "raw difference", color="C2")
```

About 30 points, somewhere between 6 and 56. The raw difference was 40. The prior and the students' earlier marks account for the rest.

Nobody derived a formula for this effect. Each draw of four coefficients became one draw of 32 differences on a bent curve, and then of their average. "At least 20 points" is as easy to ask as "above zero": count.

One caution that no sampler can lift. The file does not say that the method was assigned by lot, so this is a comparison of alike students, and no proof of an effect.

```python check
assert 0.22 < went < 0.36
assert abs(effect.mean() - 30) < 2 and abs(low - 6) < 2
assert abs(high - 56) < 2 and np.mean(effect > 0) > 0.98
t = d.groupby("PSI")["GRADE"].agg(["sum", "count"]).to_numpy()
assert t.tolist() == [[3, 18], [8, 14]]
```

=== read | bayes-sampling-slope | Let the hill do the steering
skills: bayes.samplers
minutes: 12
level: advanced

Metropolis walks blind: it proposes a direction at random and learns only whether the ground went up. On a long, narrow ridge most directions lead over the edge.

Ridges are common. Two coefficients that can stand in for each other, like poverty and schooling in [module 2](/lab/bayesian-econometrics/#bayes-regression-average), have a posterior like that. Take two bells with correlation ρ. The table says what 1,000 moves are worth on them, in independent draws.

| Walker | ρ = 0 | ρ = 0.9 | ρ = 0.99 |
|---|---|---|---|
| Metropolis, at its best step | 140 | 40 | 15 |
| Gibbs | 1,000 | 105 | 10 |
| Hamilton | 1,000 and more | 600 | 600 |

**One axis at a time.** Hold the second coefficient still, and draw the first from its exact law given the second. Then swap. This is **Gibbs sampling**. Nothing is ever refused, and yet on a ridge each draw goes only as far as the ridge is wide at that place.

**With the slope.** Turn the hill upside down, and it is a bowl. Put a ball at your place, give it a push in a random direction, and let it roll without friction for a while. Where it is when time is up is your proposal. The slope of the bowl steers the ball along the valley, so it travels far. A ball that rolls without friction keeps its energy, and that turns out to mean: almost never refused.

::: statement Gibbs on a ridge, and Hamilton's move
**Gibbs.** Let $x$ and $z$ be normal with variance 1 and correlation $\rho$. Draw $x$ given $z$, then $z$ given $x$, and so on. Then $x$ keeps the share $\rho^2$ of its last value, and $n$ rounds are worth

$$ {#eq:gibbs}
n_{\text{eff}} = n\,\frac{1-\rho^2}{1+\rho^2}
$$

independent draws for the average of $x$.

**Hamilton.** Let $U(\theta) = -\log f(\theta)$ and let the push $v$ be $\N(0, I)$. One step of length $\epsilon$ is

$$ {#eq:leap}
\begin{aligned}
v &\leftarrow v - \tfrac{\epsilon}{2}\nabla U(\theta), \\
\theta &\leftarrow \theta + \epsilon\, v, \\
v &\leftarrow v - \tfrac{\epsilon}{2}\nabla U(\theta).
\end{aligned}
$$

Take $L$ such steps. Let $E = U(\theta) + \tfrac12\norm{v}^2$ be the energy. Accept the new place with probability $\min(1, e^{E_{\text{before}} - E_{\text{after}}})$. If $\theta$ had the density proportional to $f$ before, it has it afterwards.
:::

::: proof Why both are right
**Gibbs.** Given $z$, $x$ is $\rho z$ plus noise. Given $x$, $z$ is $\rho x$ plus noise. Put one into the other: the next $x$ is $\rho^2$ times the last one, plus noise. For a series that keeps the share $a$ of its past, the variance of an average of $n$ terms is $\sigma^2/n$ times $1 + 2(a + a^2 + \dots) = (1+a)/(1-a)$. Put in $a = \rho^2$.

**Hamilton.** Draw $v$ afresh. The pair $(\theta, v)$ then has a density proportional to $e^{-E}$. Now take $L$ steps and turn the push round, $v \to -v$. Call this map $T$. Two facts:

*$T$ undoes itself.* From the end, with the push reversed, the same moves retrace the path in the opposite order.

*$T$ keeps volumes.* Each line of [eq:leap] shifts one block by an amount that depends on the other block only. Such a shift slides the layers of a box against each other and leaves its volume as it was.

So $T$ is a symmetric proposal, and this is the pedlar's argument again. Between a state $a$ and $T(a)$ the stream in both directions is $\min(e^{-E(a)}, e^{-E(T(a))})$. The sign of $v$ is forgotten when the next push is drawn.
:::

If the ball rolled in perfect steps, $E$ would not change and nothing would be refused. The steps of [eq:leap] make small errors, and the last rule pays for them. The price of a move is $L$ slopes instead of one height. Neal's chapter of 2011 is the standard account [@neal2011].

::: pitfall The ball that comes home
On the ridge with ρ = 0.9, take six steps, each as long as the ridge is wide. Of all moves 99 % are accepted, and across the ridge the walker never gets anywhere. The reason is exact. In a round bowl such a step turns the ball by 60 degrees, and six of them bring it back to where it started.

High acceptance is not progress. Draw the number of steps at random, or let the software stop the ball before it turns back. The No-U-Turn sampler does that [@hoffman2014], and it is what runs inside Stan and PyMC.
:::

::: aside Not walking at all
With thousands of coefficients even Hamilton can be slow. **Variational inference** does not walk. It takes a simple family of densities $q$ and looks for the member with the smallest average of $\log(q/p)$, taken under $q$ itself. That tends to be faster [@blei2017].

Such a $q$ pays for every place where the posterior has nothing, and it pays nothing for the places that it leaves out. So it hides inside the ridge. Let $q$ be two independent bells and let ρ be 0.9. The best pair has the right centre, and each bell has a spread of $\sqrt{1-\rho^2} = 0.44$, where the truth has 1. Use it to explore. Walk before you print an interval.
:::

::: practice Which walker?
- Many smooth coefficients: Hamilton, with somebody else's code and automatic slopes.
- A few coefficients, or a height that comes from a black box: Metropolis.
- A model that falls into pieces with known laws, such as a mixture: Gibbs. It also handles labels and other things that have no slope.
- If you wrote the slope yourself, compare it with differences of heights before you trust it.
:::

```python check
import numpy as np
rng = np.random.default_rng(2)
def crowd(rho, walker, step=1.0, fixed=None, n=600, C=300):
    P = np.array([[1, -rho], [-rho, 1]])/(1 - rho**2)
    U = lambda q: 0.5*((q @ P)*q).sum(1)
    q, total, went = rng.normal(size=(C, 2)), 0.0, 0.0
    q[:, 1] = rho*q[:, 0] + np.sqrt(1 - rho**2)*q[:, 1]
    s = np.sqrt(1 - rho**2)
    for _ in range(n):
        new, loss = q.copy(), np.zeros(C)
        if walker == 1:
            new = q + step*rng.normal(size=q.shape)
            loss = U(new) - U(q)
        elif walker == 2:
            new[:, 0] = rho*new[:, 1] + s*rng.normal(size=C)
            new[:, 1] = rho*new[:, 0] + s*rng.normal(size=C)
        else:
            L = fixed or rng.integers(1, 2*max(1, round(1.6/step)) + 1)
            v = rng.normal(size=q.shape)
            before = U(q) + 0.5*(v*v).sum(1)
            v = v - step/2*new @ P
            for j in range(L):
                new = new + step*v
                v = v - (step if j < L - 1 else step/2)*new @ P
            loss = U(new) + 0.5*(v*v).sum(1) - before
        go = np.log(rng.random(C)) < -loss
        q = np.where(go[:, None], new, q)
        total, went = total + q[:, 0], went + go.mean()/n
        across = (q[:, 0] - q[:, 1])
    return 1000/n/np.var(total/n), went
told = {(0, 1): 140, (0.9, 1): 40, (0.99, 1): 15,
        (0, 2): 1000, (0.9, 2): 105, (0.99, 2): 10}
for (rho, walker), worth in told.items():
    got = crowd(rho, walker, 1.7)[0]
    # an average over 600 moves is short for a worth of 10 in 1,000
    assert 0.6 < got/worth < 1.9, (rho, walker, got)
assert crowd(0, 3, 1.0)[0] > 900
assert 400 < crowd(0.9, 3, 0.15)[0] < 900
assert 350 < crowd(0.99, 3, 0.06)[0] < 1000
worth, went = crowd(0.9, 3, np.sqrt(0.1), fixed=6)
assert went > 0.985 and worth < 60, (worth, went)
# one step in a round bowl of spread 1 with length 1: a turn by 60 degrees
M = np.array([[1, 0], [-0.5, 1]]) @ np.array([[1, 1], [0, 1]]) \
    @ np.array([[1, 0], [-0.5, 1]])
assert np.isclose(np.trace(M)/2, np.cos(np.pi/3))
assert np.allclose(np.linalg.matrix_power(M, 6), np.eye(2))
# the best pair of independent bells for the ridge
from scipy.optimize import minimize
P = np.linalg.inv([[1, 0.9], [0.9, 1]])
def loss(p):
    # the average of log(q/p) under q, less what never changes
    m, s = p[:2], np.exp(p[2:])
    return (m @ P @ m + P[0, 0]*s[0]**2 + P[1, 1]*s[1]**2)/2 - p[2:].sum()
best = minimize(loss, [1, -1, 0, 0.5]).x
assert np.allclose(best[:2], 0, atol=1e-3)
assert np.round(np.exp(best[2:]), 2).tolist() == [0.44, 0.44]
assert round(np.sqrt(1 - 0.9**2), 2) == 0.44
```

=== interactive | bayes-sampling-dial | Three walkers on one ridge
skills: bayes.samplers
minutes: 7
level: advanced
param: walker | Walker: 1 Metropolis, 2 Gibbs, 3 Hamilton | 1 to 3 by 1 | 1
param: rho | How narrow the ridge is: correlation ρ | 0 to 0.98 by 0.02 | 0.9
param: step | Length of a step | 0.1 to 3 by 0.1 | 1

The rings are the hill. The line follows one walker for sixty moves. Two hundred more walk out of sight, and the output says what a thousand moves are worth.

Find the best step for walker 1. Then switch to walker 3 with the same step, and shorten it until most moves are accepted. (Gibbs has no step to choose.)

```python
import numpy as np
import matplotlib.pyplot as plt

walker, rho, step = int({{walker}}), {{rho}}, {{step}}
rng = np.random.default_rng(6)
crowd, moves, wide = 200, 400, np.sqrt(1 - rho**2)
P = np.array([[1, -rho], [-rho, 1]])/wide**2

def bowl(q):                      # minus the log height
    return ((q @ P)*q).sum(1)/2

here = rng.normal(size=(crowd, 2))
here[:, 1] = rho*here[:, 0] + wide*here[:, 1]
path, total, went = [here[0]], np.zeros(crowd), 0
for _ in range(moves):
    there, loss = here.copy(), np.zeros(crowd)
    if walker == 1:
        there = here + step*rng.normal(size=(crowd, 2))
        loss = bowl(there) - bowl(here)
    elif walker == 2:
        there[:, 0] = rho*there[:, 1] + wide*rng.normal(size=crowd)
        there[:, 1] = rho*there[:, 0] + wide*rng.normal(size=crowd)
    else:
        v = rng.normal(size=(crowd, 2))
        energy = bowl(here) + (v*v).sum(1)/2
        v = v - step/2*here @ P
        for _ in range(rng.integers(1, 2*max(1, round(1.6/step)) + 1)):
            there = there + step*v
            v = v - step*there @ P
        # the last push was half
        v = v + step/2*there @ P
        loss = bowl(there) + (v*v).sum(1)/2 - energy
    go = np.log(rng.random(crowd)) < -loss
    here = np.where(go[:, None], there, here)
    path.append(here[0])
    total += here[:, 0]/moves
    went += go.mean()/moves

name = ("Metropolis", "Gibbs", "Hamilton")[walker - 1]
worth = 1000/moves/np.var(total)
print(f"{name}: {went:.0%} of the moves accepted")
print(f"1,000 moves are worth {worth:,.0f} independent draws")
if walker == 2:
    print(f"the formula says {1000*(1 - rho**2)/(1 + rho**2):,.0f}")

turn = np.linspace(0, 2*np.pi, 200)
ring = np.column_stack([np.cos(turn), rho*np.cos(turn)
                        + wide*np.sin(turn)])
plt.figure(figsize=(6, 3.7))
for r in (0.7, 1.4, 2.1):
    plt.plot(*(r*ring).T, color="C3", lw=0.8)
plt.plot(*np.array(path[:61]).T, "o-", color="C1", ms=3, lw=0.8)
plt.xlabel("first coefficient")
plt.ylabel("second coefficient")
plt.axis([-3.2, 3.2, -3.2, 3.2])
```

On a round hill all three do well. On a narrow ridge Metropolis has two bad choices, tiny steps or constant refusals, and Gibbs shuffles along the axes. Hamilton follows the ridge, if the step is shorter than about twice its width. Above that the ball is thrown out of the bowl, and nearly every move is refused.

=== read | bayes-sampling-check | Four walkers who agree too soon
skills: bayes.chain-diagnostics
minutes: 13
level: advanced

A diary cannot tell you what its writer never saw. So send four walkers from four different places and compare. If each has seen the whole hill, their diaries look alike. The first half of each also looks like the second.

How alike is alike enough? The usual measure compares two variances: that of all diaries thrown together, and that within each one. The root of their ratio is called $\hat R$. At 1.00 nobody can tell the diaries apart. For a quarter of a century people stopped at 1.1. What does 1.1 mean?

::: statement What R-hat counts
Cut every diary in two. Let the pieces have $n$ entries each. Let $W$ be the average variance within a piece, and $D$ the variance of the averages of the pieces. Then

$$ {#eq:rhat}
\hat R^2 = \frac{\tfrac{n-1}{n}\,W + D}{W}.
$$

Suppose the walkers are independent and each has settled. Let one piece be worth $n_{\text{eff}}$ independent draws. Then the numerator is right on average: its mean is $\sigma^2$. The denominator is too small, and the ratio of the two means is

$$ {#eq:worth}
\frac{1 - 1/n}{1 - 1/n_{\text{eff}}} \;\approx\; 1 + \frac{1}{n_{\text{eff}}}.
$$
:::

Solve for the worth. An $\hat R$ of 1.1 is what you get when half a diary is worth 6 independent draws. At 1.01 it is worth 51. **The old bar let a walker pass who had looked at the hill six times.**

::: proof One line for each variance
The average of a piece has variance $\sigma^2/n_{\text{eff}}$, by the definition of $n_{\text{eff}}$. The averages of independent pieces scatter with that variance, so $D$ has mean $\sigma^2/n_{\text{eff}}$.

Within a piece, the squared distances from its *own* average are too small by the wobble of that average. The mean of $W$ is $\tfrac{n}{n-1}(\sigma^2 - \sigma^2/n_{\text{eff}})$. Multiply by $\tfrac{n-1}{n}$ and add the mean of $D$: the numerator has mean $\sigma^2$. Divide by the mean of $W$.
:::

In 2021 Vehtari and co-authors asked for a much stricter bar. They want at least four walkers, $\hat R$ below 1.01, and an effective sample size above 400 in all [@vehtari2021]. Four diaries make eight halves, and 8 × 51 is 408. The two demands are nearly one.

They also changed what is compared. First every entry is replaced by its rank among all entries, so that a few wild values cannot hide a shift. Then the same is done for the distance from the middle. Take three walkers with a spread of 1 and one with a spread of 3, all around the same centre. The old $\hat R$ says 1.00, and the second new one says 1.15.

## A hill that no step fits

Here is a hill that comes with models of many groups, the subject of the next module. Nine groups have effects $x_1, \dots, x_9$, each $\N(0, e^v)$. The number $v$ says how much groups differ, and $v$ itself is $\N(0, 3^2)$. When $v$ is large, the effects roam. When it is small, they are squeezed into a narrow neck. Neal built this funnel to show how a sampler can give a seriously wrong answer without any obvious sign [@neal2003].

A step that suits the mouth is far too long for the neck. The ball is thrown out each time, so the walker never reports from there.

::: example A thousand reports on a funnel
Below $v = -4$ lies 9.1 % of the hill. A thousand teams send four Hamiltonian walkers each, for 1,000 moves, and keep the second half.

| | Old $\hat R$ below 1.1 | New $\hat R$ below 1.01 | Share below −4 that a typical team finds |
|---|---|---|---|
| Steps of 0.3 | 28 % | none | 0.0 % |
| Steps of 0.2 | 26 % | none | 2.0 % |
| The same model, rewritten | all | all | 9.1 % |

More than every fourth team would have published under the old bar. With the longer steps hardly any of these had ever been below −4. With the shorter ones nine in ten of them reported less than half of the true share.
:::

The third row is no better walker. It is the same walker with better coordinates. Write $x_j = e^{v/2} z_j$ with $z_j \sim \N(0,1)$, and walk over $v$ and the $z_j$. The model has not changed by a hair. The hill is now round. This is the **non-centred** form.

::: pitfall Neither form is always right
With data in the groups, it depends on how much they say. These are effective draws in 1,000 moves for nine groups.

| | Data say little | Data say a lot |
|---|---|---|
| Effects as they are (centred) | 40 | 860 |
| Rewritten (non-centred) | 370 | 80 |

When each group is well measured, its effect is known, and the rewritten coordinates become the ridge. Papaspiliopoulos, Roberts and Sköld describe the two forms as complements [@papaspiliopoulos2007].
:::

::: practice Before you read a single estimate
- Four walkers, far-flung starts, ranks, 1.01, and 400 effective draws for every number you print.
- A bad $\hat R$ is a message about the model. Rewrite before you run longer.
- Remember what no ratio can see. If all four miss a second hill far away, $\hat R$ is 1.00.
- When a simpler case has an exact answer, compute it both ways.
:::

```python check
import numpy as np
from scipy.stats import rankdata, norm
for bar, worth in ((1.1, 6), (1.01, 51)):
    assert round(1/(1 - 1/bar**2)) == worth
assert round(100*norm.cdf(-4/3), 1) == 9.1
def rhat(x):                        # teams x walkers x entries
    h = x.shape[-1]//2
    s = np.concatenate([x[..., :h], x[..., -h:]], -2)
    W = s.var(-1, ddof=1).mean(-1)
    D = s.mean(-1).var(-1, ddof=1)
    return np.sqrt(((h - 1)/h*W + D)/W)
def ranks(x):
    r = np.array([rankdata(a).reshape(a.shape) for a in x])
    return norm.ppf((r - 0.375)/(x[0].size + 0.25))
def both(x):
    far = abs(x - np.median(x, axis=(1, 2), keepdims=True))
    return np.maximum(rhat(ranks(x)), rhat(ranks(far)))
rng = np.random.default_rng(3)
x = rng.normal(size=(40, 4, 1000))
x[:, 3] *= 3
assert abs(np.mean(rhat(x)) - 1) < 0.005
assert abs(np.mean(both(x)) - 1.15) < 0.02
# the claim about means, on series that keep 0.9 of their past
a, z = 0.9, rng.normal(size=(40000, 200))
s = np.zeros_like(z)
s[:, 0] = z[:, 0]
for t in range(1, 200):
    s[:, t] = a*s[:, t - 1] + np.sqrt(1 - a*a)*z[:, t]
D, W = s.mean(1).var(), s.var(1, ddof=1).mean()
assert abs(199/200*W + D - 1) < 0.01
assert abs((199/200*W + D)/W - (1 - 1/200)/(1 - D)) < 0.01
np.seterr(all="ignore")
def teams(step, L, centred, R=60, n=1000):
    def lp(q):
        if not centred:
            return -(q*q).sum(1)/2
        v = q[:, 0]
        return -v*v/18 - 4.5*v - np.exp(-v)*(q[:, 1:]**2).sum(1)/2
    def slope(q):
        if not centred:
            return -q
        v, x = q[:, :1], q[:, 1:]
        e = np.exp(-v)
        return np.hstack([-v/9 - 4.5 + e*(x*x).sum(1, keepdims=True)/2,
                          -e*x])
    q = rng.normal(size=(4*R, 10))
    h, out = lp(q), []
    for _ in range(n):
        v = rng.normal(size=q.shape)
        k, new = (v*v).sum(1)/2, q
        v = v + step/2*slope(new)
        for j in range(L):
            new = new + step*v
            v = v + (step if j < L - 1 else step/2)*slope(new)
        g = lp(new)
        go = np.log(rng.random(4*R)) < g - (v*v).sum(1)/2 - h + k
        q, h = np.where(go[:, None], new, q), np.where(go, g, h)
        out.append(q[:, 0])
    v = np.array(out[n//2:]).T.reshape(R, 4, -1)*(1 if centred else 3)
    return rhat(v), both(v), (v < -4).mean((1, 2))
for step, share, neck in ((0.3, 0.28, 0.0), (0.2, 0.26, 0.02)):
    old, new, found = teams(step, 10, True)
    passed = found[old < 1.1]
    assert abs((old < 1.1).mean() - share) < 0.17, (old < 1.1).mean()
    assert (new < 1.01).mean() == 0
    assert abs(np.median(found) - neck) < 0.012, np.median(found)
    if step == 0.3:
        assert (passed > 0).mean() < 0.15, passed
    else:
        assert (passed < 0.0455).mean() > 0.7, passed
old, new, found = teams(0.5, 3, False)
assert (old < 1.1).all() and abs(np.median(found) - 0.091) < 0.006
assert (new < 1.01).mean() > 0.9
```

=== code | bayes-sampling-funnel | The same model, written twice
skills: bayes.chain-diagnostics
minutes: 11
level: advanced

One team of four walkers on the funnel, one of those that the old bar lets pass. First they walk over $v$ and the nine effects as they are. Then the same four walk over $v$ and the standardised effects. The dots show where they have been: how much groups differ, against the effect of the first group.

In which of the two pictures will the neck be empty?

```python
import numpy as np
import matplotlib.pyplot as plt

def height_and_slope(q, centred):
    if not centred:                          # a round hill
        return -(q*q).sum(1)/2, -q
    v, x = q[:, :1], q[:, 1:]
    e, s = np.exp(-v), (x*x).sum(1, keepdims=True)
    height = -v*v/18 - 4.5*v - e*s/2
    return height[:, 0], np.hstack([-v/9 - 4.5 + e*s/2, -e*x])

def walk(centred, step, length, moves=600, seed=11):
    rng = np.random.default_rng(seed)
    # v first, then the nine
    q = rng.normal(size=(4, 10))
    h, slope = height_and_slope(q, centred)
    diary = []
    for _ in range(moves):
        push = rng.normal(size=q.shape)
        energy = (push**2).sum(1)/2 - h
        there, push = q, push + step/2*slope
        for _ in range(length):
            there = there + step*push
            h2, slope2 = height_and_slope(there, centred)
            push = push + step*slope2
        # the last one was half
        push = push - step/2*slope2
        go = np.log(rng.random(4)) < energy - (push**2).sum(1)/2 + h2
        q = np.where(go[:, None], there, q)
        h = np.where(go, h2, h)
        slope = np.where(go[:, None], slope2, slope)
        diary.append(q)
    # moves x walkers x 10
    d = np.array(diary)[moves//2:]
    if not centred:
        # back to v and x
        v = 3*d[:, :, :1]
        d = np.concatenate([v, np.exp(v/2)*d[:, :, 1:]], axis=2)
    return d

def r_hat(x):
    # moves x walkers
    half = len(x)//2
    s = np.hstack([x[:half], x[-half:]])
    W, D = s.var(0, ddof=1).mean(), s.mean(0).var(ddof=1)
    return np.sqrt(((half - 1)/half*W + D)/W)

fig, axes = plt.subplots(1, 2, figsize=(6, 3.7), sharex=True, sharey=True)
with np.errstate(over="ignore", invalid="ignore"):
    for ax, centred, words, step, length in (
            (axes[0], True, "effects as they are", 0.3, 10),
            (axes[1], False, "rewritten", 0.5, 3)):
        d = walk(centred, step, length)
        v, x = d[:, :, 0], d[:, :, 1]
        print(f"{words}: R-hat {r_hat(v):.2f}, "
              f"share of the neck {np.mean(v < -4):.1%} (truth 9.1%)")
        ax.plot(x.ravel(), v.ravel(), ".", color="C1", ms=2, alpha=0.5)
        ax.axhline(-4, color="C2", ls=":")
        ax.set_xlabel(words)
axes[0].set_ylabel("v: how much groups differ")
axes[0].set_xlim(-12, 12)
axes[0].set_ylim(-10, 9)
```

On the left nobody went below the dotted line. On the right the neck is there, thin and long. The two pictures come from one model, and only one of them is a picture of it.

Look at the left one as if you had never seen the right. There is no hole in it, no jump, nothing that looks missing. This is why you count.

```python check
with np.errstate(over="ignore", invalid="ignore"):
    left, right = walk(True, 0.3, 10)[:, :, 0], walk(False, 0.5, 3)[:, :, 0]
assert np.mean(left < -4) < 0.005 and abs(np.mean(right < -4) - 0.091) < 0.03
assert 1.01 < r_hat(left) < 1.1 and r_hat(right) < 1.01
```

=== codechallenge | bayes-sampling-rhat | Four diaries on your desk
skills: bayes.chain-diagnostics
minutes: 12
level: advanced

Three colleagues bring you diaries. Each file holds four walkers, one in each column, with 1,000 entries. Write `r_hat(x)` with the halves cut, as in the lesson. Then name the files that must not be used, by the bar of 1.01.

```python starter
import numpy as np

rng = np.random.default_rng(12)
noise = rng.normal(size=(3, 1000, 4))
drift = np.linspace(-1, 1, 1000)[:, None]
diaries = {
    "settled": noise[0],
    # one walker lives half a spread away from the others
    "one apart": noise[1] + np.array([0, 0, 0, 0.5]),
    # all four agree with each other, and all are still climbing
    "still climbing": noise[2] + drift,
}

def r_hat(x):
    half = len(x)//2
    # eight columns: first halves, second halves
    pieces = ...
    # average variance within a piece
    W = ...
    # variance of the pieces' averages
    D = ...
    return ...

bad = [name for name, x in diaries.items() if r_hat(x) > 1.01]
```

```python tests
x = np.random.default_rng(5).normal(size=(600, 4)).cumsum(0)
s = np.hstack([x[:300], x[300:]])
W, D = s.var(axis=0, ddof=1).mean(), s.mean(axis=0).var(ddof=1)
right = np.sqrt((299/300*W + D)/W)
whole = np.sqrt(1 + x.mean(0).var(ddof=1)/x.var(0, ddof=1).mean())
got = r_hat(x)
assert not np.isclose(got, whole, atol=0.01), "cut the diaries in two first"
assert np.isclose(got, right), f"here it is {right:.3f}, not {got:.3f}"
assert bad == ["one apart", "still climbing"], "two of the three are bad"
for name, x in diaries.items():
    r = r_hat(x)
    looks = 1/(1 - 1/r**2) if r > 1 else np.inf
    words = f"like {looks:.0f} draws" if looks < 400 else "no complaint"
    print(f"{name:15s} R-hat {r:.3f}   half a diary: {words}")
print("Without the cut, the climbers would have passed.")
```

```python solution
import numpy as np

rng = np.random.default_rng(12)
noise = rng.normal(size=(3, 1000, 4))
drift = np.linspace(-1, 1, 1000)[:, None]
diaries = {
    "settled": noise[0],
    "one apart": noise[1] + np.array([0, 0, 0, 0.5]),
    "still climbing": noise[2] + drift,
}

def r_hat(x):
    half = len(x)//2
    pieces = np.hstack([x[:half], x[-half:]])
    W = pieces.var(axis=0, ddof=1).mean()
    D = pieces.mean(axis=0).var(ddof=1)
    return np.sqrt(((half - 1)/half*W + D)/W)

bad = [name for name, x in diaries.items() if r_hat(x) > 1.01]
```

hint: `np.hstack([x[:half], x[-half:]])` puts the halves side by side as eight columns.
hint: `pieces.var(axis=0, ddof=1)` gives eight variances, `pieces.mean(axis=0)` eight averages.
hint: The numerator is `(half - 1)/half*W + D`. Divide by `W` and take the root.
success: Four walkers who climb together agree at every moment. Only the cut betrays them.

```python check
x = diaries["still climbing"]
W, D = x.var(axis=0, ddof=1).mean(), x.mean(axis=0).var(ddof=1)
assert np.sqrt((999/1000*W + D)/W) < 1.01
```

=== numeric | bayes-sampling-ridge | What five thousand rounds are worth
skills: bayes.samplers
minutes: 3
level: advanced

Two coefficients have a posterior like two bells with a correlation of 0.9. You run 5,000 rounds of Gibbs sampling. How many independent draws are they worth for the average of the first coefficient?

answer: 525
tol: 3
hint: Each round keeps the share ρ² of the last value.
explain: The share kept is 0.81, so the worth is 5,000 × 0.19 / 1.81 = 525. At a correlation of 0.99 it would be 50.

```python check
answer = 5000*(1 - 0.81)/(1 + 0.81)
assert round(5000*(1 - 0.99**2)/(1 + 0.99**2)) == 50
```

=== quiz | bayes-sampling-bug | The spread is off by a tenth
skills: bayes.samplers
minutes: 4
level: advanced

You test your Metropolis sampler on a bell with a spread of 1, with steps of 3.5. The average comes out right. The spread comes out as 1.10, and it stays there after a million steps. Where do you look?

- [ ] At the number of steps, which must still be too small. :: More steps shrink the wobble. An error that stays put is no wobble.
- [ ] At the starting point, which was too far out. :: After a million steps the start is forgotten.
- [x] At the diary: refused steps are probably not written down. :: Refusals are most common near the top. Leave them out, and the top counts for too little.
- [ ] At the step length, since 2.4 would be the best for one dimension. :: A poor step makes the walk slow, never wrong.
hint: Which places does the walker refuse to leave?
explain: Near the top most proposals lead downhill and are refused. Those days belong in the diary. Without them the hill looks flatter and wider than it is.

```python check
import numpy as np
rng = np.random.default_rng(1)
x, moved = rng.normal(size=2000), []
for i in range(1200):
    y = x + 3.5*rng.normal(size=2000)
    go = np.log(rng.random(2000)) < (x*x - y*y)/2
    x = np.where(go, y, x)
    if i > 200:
        moved.append(y[go])
assert abs(np.concatenate(moved).std() - 1.10) < 0.006
```

=== multi | bayes-sampling-blind | What R-hat cannot see
skills: bayes.chain-diagnostics
minutes: 4
level: advanced

Four walkers, 1,000 entries each, the halves cut, ranks used, and $\hat R$ is 1.00. Which of these faults may still be there? Choose every one.

- [x] A second hill far away that none of the four ever found. :: They agree about the part they saw.
- [ ] One walker stuck on a ledge. :: The average there differs, and that is what the measure compares.
- [x] A bug in the height function, such as a prior that was left out. :: All four walk correctly over the wrong hill.
- [ ] All four still climbing together. :: The first halves then differ from the second halves.
- [x] A model that does not describe the world. :: No measure of the walk knows the world.
hint: Ask what would make the eight half-diaries differ.
explain: The measure compares diaries with each other. What is missing from all of them, or wrong in all of them, leaves no trace.

=== case | bayes-sampling-report | "All chains converged"
skills: bayes.chain-diagnostics
minutes: 8
level: advanced

Ten schools tried a coaching course. Each reports an effect with a standard error of 8 points. A paper asks how much the true effects differ between schools. "We ran four chains of 2,000 moves. All $\hat R$ are below 1.1, so all chains converged. The spread between schools is at least half a point with 95 % probability, so coaching does not work equally well everywhere."

| | Average effect | Spread between schools |
|---|---|---|
| Median | 5.1 | 2.4 |
| 90 % interval | 0.9 to 9.2 | 0.5 to 6.3 |
| $\hat R$ | 1.00 | 1.08 |
| Effective sample size | 1,900 | 20 |

step: What do you doubt first?
- [ ] The average effect, whose interval nearly touches zero. :: Its chains are fine. Whether it matters is another question.
- [ ] The standard errors, which are all the same. :: Unusual, but it does not hurt the calculation.
- [ ] Nothing: 1.08 is below the usual bar of 1.1. :: An $\hat R$ of 1.08 is what half a chain worth seven draws would show.
- [x] The lower end of the spread. :: Twenty effective draws cannot tell you what happens near zero. The neck of the funnel is exactly where the claim is made.
explain: A parameter can converge while its neighbour does not. The sentence of the paper rests on the one that did not.

step: What do you ask the authors to do?
- [ ] Run ten times longer, until $\hat R$ has fallen. :: The walker would be thrown out of the neck ten times as often.
- [x] Write each effect as spread times a standard normal. :: And walk over those. With weak data like these the rewritten hill is nearly round.
- [ ] Remove the chain that looks different from the others. :: That makes the diaries agree and leaves the neck unseen.
- [ ] Take a prior that keeps the spread away from zero. :: That would build the paper's conclusion into the model.
explain: The data say little about each school, so the non-centred form is the right one. It is the same model.

step: After the rewriting $\hat R$ is 1.00 with 1,200 effective draws. The 90 % interval of the spread is now 0.2 to 6.6, and its chance to lie below 1 point is 25 %. What may the paper say?
- [x] The data leave open how far the schools differ. :: By nothing worth mentioning or by several points: that is what a posterior from 0.2 to 6.6 means.
- [ ] The schools are all alike, as the spread may be near zero. :: A spread of 6 points is as compatible with the data as one of 0.2.
- [ ] The first result was nearly right, so the sentence can stand. :: The sentence spoke about the lower end, and the lower end was the part that moved.
explain: Here an exact answer exists: with everything normal, the spread can be computed on a grid. It gives 0.2 to 6.7 and 25 %. When you can check a sampler against a sum, do.

```python check
import numpy as np
r = np.random.default_rng(1)
y = 5 + 2*r.normal(size=10) + 8*r.normal(size=10)
s = np.linspace(0, 40, 4001)[1:]
V = 64 + s*s
P = 10/V + 1/400
m = y.sum()/V/P
lp = -s*s/200 - 5*np.log(V) - (y*y).sum()/V/2 + m*m*P/2 - np.log(P)/2
p = np.exp(lp - lp.max())
p /= p.sum()
low, mid, high = np.interp([0.05, 0.5, 0.95], p.cumsum(), s)
assert (round(low, 1), round(mid, 1), round(high, 1)) == (0.2, 2.1, 6.7)
assert round(p[s < 1].sum(), 2) == 0.25
assert round(1/(1 - 1/1.08**2)) == 7
```
