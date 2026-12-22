---
course: gmm
module: gmm-efficient
title: 4 · Learned weights
summary: The best weight is one over the noise. But the noise has to be learned from the same data, and then the weights may lean.
---

=== read | gmm-efficient-01 | One over the noise
skills: gmm.gmm-variance, gmm.efficient-weighting
minutes: 12
level: advanced
figure: gmm/weights

Three sources measure the same thing. A single reading of A scatters around the truth by 1, one of B by 1.2, and one of C by 5. You have 48 readings of each.

Trust all three alike, and the typical miss of your answer is 0.25. Trust A alone, and it is 0.14. So the average of three honest sources is worse than the best of them. (Two-stage least squares fell into the same hole in [module 2](/lab/generalized-method-of-moments/#gmm-iv-02).)

Now give each source a weight of one over its variance. The typical miss is 0.110. That beats A alone. Even C helps: without it the miss is 0.111. A bad source does harm only when it is trusted too much. (Turn the trust yourself, in the picture beside the text.)

::: statement Any weights, and the best ones
Let $\sqrt n\,\bar m(\theta_0) \dto \N(0, \Omega)$, with $\Omega$ positive definite. Let the moments be smooth as in [module 1](/lab/generalized-method-of-moments/#gmm-moments-01), with slopes $D = \E[\partial m/\partial\theta']$ of rank $k$. Let the weights tend to a positive definite $W$, and let $\hat\theta \pto \theta_0$. Write $A_W = (D'WD)^{-1}D'W$. Then

$$ {#eq:sandwich}
\sqrt n\,(\hat\theta - \theta_0) \;\dto\; \N(0, V_W), \qquad V_W = A_W\,\Omega\,A_W' .
$$

With $W = \Omega^{-1}$ this becomes $V_* = (D'\Omega^{-1}D)^{-1}$. For every other $W$ the difference $V_W - V_*$ is positive semi-definite: nothing about θ is estimated more precisely.
:::

::: proof The best weights leave nothing to correct
At the lowest point $D'W\bar m(\hat\theta) \approx 0$. Put in $\bar m(\hat\theta) \approx \bar m(\theta_0) + D(\hat\theta - \theta_0)$ and solve:

$$
\sqrt n\,(\hat\theta - \theta_0) \approx -A_W\,\sqrt n\,\bar m(\theta_0).
$$

This is [eq:sandwich]. Now let $A_*$ belong to $W = \Omega^{-1}$. Then $A_*' = \Omega^{-1}DV_*$, and so $\Omega A_*' = DV_*$. Every $A_W$ satisfies $A_WD = I$, and therefore

$$
\begin{aligned}
(A_W - A_*)\,\Omega A_*' &= (A_W - A_*)\,D\,V_* \\
&= (I - I)\,V_* = 0 .
\end{aligned}
$$

So $A_W$ consists of $A_*$ and an addition whose noise is unrelated to that of $A_*$. The variances add:

$$
V_W = V_* + (A_W - A_*)\,\Omega\,(A_W - A_*)',
$$

and the last term is never negative. It vanishes only if $A_W = A_*$.
:::

The first line of the proof is worth keeping. Observation $i$ moves the estimate by $-A_W\,m(y_i,\theta_0)/n$, to first order. That is its [influence](/lab/statistical-foundations-simulation-asymptotics/#foundations-influence-average), and every standard error in this course is the spread of these influences.

::: example The strikes, in any unit
The three facts about 62 strikes, each answer with its error from [eq:sandwich], as if the strikes were unrelated:

| Weights | Mean length | Error |
|---|---|---|
| equal, lengths in days | 44.1 | 5.6 |
| equal, lengths in years | 37.4 | 6.5 |
| one over the noise | 42.4 | 5.6 |
| the average alone | 42.7 | 5.8 |

The third line is the same in days, weeks or years. It hardly beats the average, and it cannot: if strikes end at a constant rate, the average is already the maximum likelihood estimate.

But the strikes of one June may share their luck. Add up their pulls first, and the four errors are 9.6, 6.5, 8.9 and 10.1. The third line is no longer the best, because its weights know another noise. Weights from the noise of the Junes say 36 days with an error of 5.7, as far as nine Junes can teach it.
:::

## The same rule, one person at a time

Often the belief is stronger. It says that the error averages to zero *whatever z is*: $\E[\varepsilon \mid z] = 0$. Then $z^2$, $\log z$ and any other function of $z$ is an instrument too. If you could take only one of them, which would you take?

::: statement The best instrument
Let $y_i = x_i\beta + \varepsilon_i$ with independent observations, $\E[\varepsilon_i \mid z_i] = 0$ and $\Var(\varepsilon_i \mid z_i) = \sigma^2(z_i)$. Let $z$ move $x$, so that $\E[x_i \mid z_i]$ is not always zero. Take the single instrument

$$ {#eq:best}
h_*(z) = \frac{\E[x_i \mid z_i = z]}{\sigma^2(z)} .
$$

In large samples its estimate has the variance $1/\big(n\,\E[h_*(z_i)\,x_i]\big)$. No other function of $z$ gives a smaller one, and no set of functions with any weights does.
:::

::: proof An old inequality, once more
One instrument $h$ has the variance of [module 1](/lab/generalized-method-of-moments/#gmm-moments-01), noise over the squared slope: $\E[h^2\sigma^2]$ divided by $n\,(\E[hx])^2$. Write $\bar x(z)$ for $\E[x \mid z]$, so that $\E[hx] = \E[h\bar x]$. The inequality of Cauchy and Schwarz says

$$
\begin{aligned}
(\E[h\bar x])^2 &= \Big(\E\Big[h\sigma\cdot\frac{\bar x}{\sigma}\Big]\Big)^2 \\
&\le \E[h^2\sigma^2]\;\E\Big[\frac{\bar x^2}{\sigma^2}\Big].
\end{aligned}
$$

So the variance is at least one over $n\,\E[\bar x^2/\sigma^2]$. It is reached when $h\sigma$ is proportional to $\bar x/\sigma$, and that is $h_*$. Several instruments are no way out: by the first line of the last proof they act like the single one $D'W\,h(z)$.
:::

Slope over noise again, and now every observation has its own. In the two towns of module 2 the rule says: divide each person's draw by the variance of pay where they live. One instrument, no weighting matrix, and the error is that of efficient GMM. Chamberlain showed in 1987 that no estimate which relies on this belief alone can do better [@chamberlain1987].

If $x$ is innocent itself, take $z = x$. The best instrument is then $x/\sigma^2(x)$, and GMM has turned into weighted least squares.

::: example One more franc for food
[Working families of 1857](/lab/ordinary-least-squares/#ols-robust-pieces). How much of one more franc goes to food? Least squares says 49 centimes, with a robust error of 5.2, and most of that doubt comes from one rich household. The spread of food spending grows in step with income. So weigh each family by one over its squared income: 57 centimes, with an error of 1.7.

Three times as precise, and another answer. Weigh the two halves apart. Among the poorer families the slope is 65 centimes, and among the richer 50. That is a gap of nearly three standard errors, and it is not the work of the one rich household. The line bends, so the stronger belief is false. The weights have chosen the question once more: they listen to the poor.
:::

::: pitfall The short formula with the wrong weights
$V_*$ is printed in every textbook, and it belongs to $W = \Omega^{-1}$ alone. Trust the three sources alike and use it all the same. You report 0.11 where the truth is 0.25. The sandwich of [eq:sandwich] is right for every weight.
:::

::: practice Say what W is, and why
- Write down the weights you used and where they came from. "Efficient GMM" is not enough.
- Use the sandwich unless $W$ really is $\hat\Omega^{-1}$.
- If observations are related, $\Omega$ is not the mean of $m_im_i'$. Use its [long-run](/lab/ordinary-least-squares/#ols-robust-memory) or its clustered form.
- If you weigh people as well, print the unweighted answer beside it. A gap that luck cannot explain says that the stronger belief is false.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize_scalar
v = np.array([1, 1.2, 5])**2/48
assert round(np.sqrt(v.sum())/3, 2) == .25
assert round(np.sqrt(v[0]), 2) == .14
best = lambda v: 1/np.sqrt((1/v).sum())
assert round(best(v), 3) == .110 and round(best(v[:2]), 3) == .111
d = sm.datasets.strikes.load_pandas().data
x, june = d["duration"].to_numpy(float), d["iprod"].to_numpy()
f = np.column_stack([x, x > 28, x**2]).astype(float)
law = lambda t: np.array([t, np.exp(-28/t), 2*t*t])
def added(m, junes):
    if junes:
        m = np.array([m[june == g].sum(0) for g in np.unique(june)])
    return m
def fit(W, junes=False):
    q = lambda s: (f.mean(0) - law(s)) @ W @ (f.mean(0) - law(s))
    t = minimize_scalar(q, bounds=(20, 80), method="bounded",
                        options=dict(xatol=1e-9)).x
    m = added(f - law(t), junes)
    D = -np.array([1, np.exp(-28/t)*28/t**2, 4*t])
    A = D @ W/(D @ W @ D)
    return round(t, 1), round(np.sqrt(A @ (m.T @ m/62) @ A/62), 1)
unit, first = lambda u: np.diag([1/u**2, 1, 1/u**4]), np.diag([1., 0, 0])
assert fit(unit(1)) == (44.1, 5.6) and fit(unit(365)) == (37.4, 6.5)
assert fit(first) == (42.7, 5.8)
def noise(u, junes=False):
    G, t = np.diag([1/u, 1, 1/u**2]), x.mean()
    for _ in range(3):
        m = added((f - law(t)) @ G, junes)
        W = G @ np.linalg.inv(m.T @ m/62) @ G
        t = fit(W)[0]
    return W
assert {fit(noise(u)) for u in (1, 7, 365)} == {(42.4, 5.6)}
again = [fit(W, True)[1] for W in (unit(1), unit(365), noise(1), first)]
assert again == [9.6, 6.5, 8.9, 10.1], again
t, err = fit(noise(1, True), True)
assert (round(t), err) == (36, 5.7), (t, err)
# two towns, one instrument: the draw over the variance of pay
rng, num, den, alone = np.random.default_rng(1), 0, 0, []
for sd in (1, 5):
    won, a = rng.random((600, 1000)) < .5, rng.normal(size=(600, 1000))
    go = rng.random(won.shape) < .25 + .5*won + .1*np.sign(a)
    pay = go + sd*(.6*a + .8*rng.normal(size=won.shape))
    z = won - won.mean(1, keepdims=True)
    alone.append(((z*pay).sum(1)/(z*go).sum(1)).std())
    num, den = num + (z*pay).sum(1)/sd**2, den + (z*go).sum(1)/sd**2
efficient = 1/np.sqrt(alone[0]**-2 + alone[1]**-2)
assert abs((num/den).std()/efficient - 1) < .05
# the families of 1857, in centimes of one more franc
d = sm.datasets.engel.load_pandas().data
x, y = d["income"].to_numpy(), d["foodexp"].to_numpy()
def slope(keep, power):
    X = np.column_stack([np.ones(len(x)), x])[keep]
    H = X/x[keep][:, None]**power
    e = y[keep] - X @ np.linalg.solve(H.T @ X, H.T @ y[keep])
    A = np.linalg.inv(H.T @ X)
    V = A @ (H*e[:, None]**2).T @ H @ A.T*len(e)/(len(e) - 2)
    return 100*(A @ H.T @ y[keep])[1], 100*np.sqrt(V[1, 1]), e
everyone, poor = x > 0, x <= np.median(x)
told = [slope(everyone, 0), slope(everyone, 2)]
assert [round(v, k) for s in told for v, k in zip(s, (0, 1))] == [
    49, 5.2, 57, 1.7]
gap = lambda a, b: (a[0] - b[0])/np.hypot(a[1], b[1])
a, b, c = [slope(k, 2) for k in (poor, ~poor, ~poor & (x < x.max()))]
assert (round(a[0]), round(b[0])) == (65, 50)
assert 2.8 < gap(a, b) < 3 and gap(a, c) > 2.5
# one household holds most of the robust variance of least squares
part = ((x - x.mean())*told[0][2])**2
assert part.argmax() == x.argmax() and part.max()/part.sum() > .7
fan = np.polyfit(np.log(x), np.log(told[0][2]**2), 1)[0]
assert 1.6 < fan < 2.2, fan
```

=== read | gmm-efficient-02 | The weight that heard your own noise
skills: gmm.gmm-variance, gmm.efficient-weighting
minutes: 11
level: advanced
figure: gmm/weights

The picture beside the text knows how noisy each source is. You do not: $\Omega$ is not known. So one does it in two steps. Estimate θ with any reasonable weights, compute $\hat\Omega$ from the pulls at that value, and estimate again with $\hat\Omega^{-1}$. In large samples nothing is lost: a consistent first step is enough.

Try it. Ten regions have the same average income, 1. Incomes are lopsided, as incomes are: most people below the average, a few far above. You ask 50 people in each region. You do not know that the regions are alike, and GMM is to find out how much to trust each. What do you lose by asking it?

| Weights | Centre of the answers | Typical miss | 95 % interval holds the truth |
|---|---|---|---|
| equal | 1.000 | 0.059 | in 93 % |
| learned, in two steps | 0.934 | 0.086 | in 60 % |
| learned, repeated until they settle | 0.915 | 0.105 | in 47 % |

You asked for precision and got an answer that leans, with an interval that is far too sure of it. Repeating makes it worse.

Think of a region where by chance none of the few rich was asked. Its average is too low. Its variance is too low as well, since the rich make most of the variance. The weights see a calm region and trust it most.

::: statement How far the learned weights lean
Let $l$ independent sources have $n$ readings each, all from one law with mean $\mu$ and variance $\sigma^2$. Let $\mu_3$ be the mean of $(x - \mu)^3$, which is large when the right tail is long. Weigh their means by one over their sample variances. To first order in $1/n$ the answer is centred at

$$ {#eq:lean}
\mu \;-\; \Big(1 - \frac1l\Big)\,\frac{\mu_3}{n\,\sigma^2}.
$$

With equal weights it is centred at $\mu$, and here no weights are better in large samples.
:::

For a law without a longer side $\mu_3 = 0$, and the lean is gone.

::: proof A mean and a variance that err together
First, one source. Let $u_i = x_i - \mu$ and let $s^2$ be the sample variance, $(n-1)s^2 = \sum u_i^2 - n\bar u^2$. Products in which different people meet average to zero, and $u_i^3$ averages to $\mu_3$. So $\E[\bar u\sum u_i^2] = \mu_3$ and $\E[n\bar u^3] = \mu_3/n$, and

$$
\Cov(\bar x, s^2) = \frac{\mu_3 - \mu_3/n}{n - 1} = \frac{\mu_3}{n} .
$$

Now the weights. Write $s_j^2 = \sigma^2(1 + d_j)$ with a small $d_j$, and let $\bar d$ be the mean of the $d_j$. Then $1/s_j^2 \approx (1 - d_j)/\sigma^2$, and source $j$ has the weight $w_j \approx (1 - d_j + \bar d)/l$. The error of the answer is

$$
\sum_j w_j(\bar x_j - \mu) \approx \frac1l\sum_j(\bar x_j - \mu)(1 - d_j + \bar d).
$$

Take means. Each $d_j$ goes with its own $\bar x_j$ only, and $\E[(\bar x_j - \mu)d_j] = \mu_3/(n\sigma^2)$. The term with $d_j$ gives $-\mu_3/(n\sigma^2)$, the term with $\bar d$ gives $+\mu_3/(l\,n\sigma^2)$. Together they are the lean in [eq:lean].
:::

This is the first term of a long sum. With 500 people a region it puts the centre at 0.985, and the simulation says 0.988. With 50 it overdoes the lean: 0.85 against 0.92.

## When learning pays

Here the regions were equally noisy, so there was nothing to win. Let the noise differ. With 50 people a region, the typical miss is, in per cent of the truth:

| Noisiest region over calmest | 1 | 3 | 5 | 10 |
|---|---|---|---|---|
| equal weights | 5.9 | 6.6 | 7.5 | 9.3 |
| learned weights | 8.6 | 7.4 | 6.4 | 5.3 |

The learned weights win when the noise differs by a factor of about four or more. (The two towns of module 2 differed by five.) But they lean in every column, and their intervals stay too short.

## What to do about it

**Keep the lessons apart.** Altonji and Segal found this lean in 1996 for models of variances: the efficient estimator was "almost always biased downward in absolute value" [@altonjisegal1996]. Their cure was to learn the weights from one part of the data and to use them on another. The error of a mean and the error of its weight are then strangers. Take halves, swap them, and average. In the ten regions the centre is 1.000 again, the miss 0.082, and the interval holds the truth in 91 %. The same idea stands behind [cross-fitting](/lab/causal-machine-learning/#causalml-orthogonal-seen).

**Do not learn.** In the experiments of Altonji and Segal equal weights usually beat the split version as well. Here they do too: 0.059 against 0.082.

**Change the criterion.** Newey and Smith took such leans apart in 2004 [@neweysmith2004]. Updating the weights with θ, as in [module 5](/lab/generalized-method-of-moments/#gmm-weak-update), removes the part that comes from estimated slopes. In the ten regions there is no such part, and updating does not help. Empirical likelihood also removes the part that comes from estimated weights.

::: pitfall "It is the efficient one, so its error is the smallest"
The word belongs to samples without end. The printed error of the learned weights assumes that $\hat\Omega$ is the truth. In the ten regions it says 0.04, and the typical miss is twice as large. For linear models Windmeijer worked out a correction in 2005 [@windmeijer2005]. It widens the intervals of the ten regions, and they hold the truth in 71 % instead of 60 %. No correction of the width undoes the lean. If the beliefs may be slightly wrong as well, Hansen and Lee give errors for the iterated estimate [@hansenlee2021].
:::

::: practice Two columns, side by side
1. Report the answer with equal or simple weights, and beside it the one with learned weights.
2. If they differ by more than their errors, look for lopsided moments. Believe the simple column.
3. Have few moments. Every further one is a further weight to learn.
4. Say how the weights were made: "two steps, the first with $(Z'Z)^{-1}$".
:::

```python check
import numpy as np
rng = np.random.default_rng(3)
inv = np.linalg.inv
def omega(x, t):
    d = x - t[:, None, None]
    return np.matmul(d.transpose(0, 2, 1), d)/x.shape[1]
def lowest(xbar, W):
    w = W.sum(1)/W.sum((1, 2))[:, None]
    return (w*xbar).sum(1), w
def line(t, err):
    return t.mean(), np.sqrt(np.mean((t - 1)**2)), np.mean(
        np.abs(t - 1) < 1.96*err)
def near(got, told, room=(.008, .009, .04)):
    assert all(abs(a - b) < r for a, b, r in zip(got, told, room)), got
R, n, l = 1200, 50, 10
x = np.exp(rng.normal(size=(R, n, l)) - .5)
xbar, t = x.mean(1), x.mean((1, 2))
V1, first = omega(x, t).sum((1, 2))/n/l**2, t
near(line(t, np.sqrt(V1)), (1, .06, .93))
for step in range(12):
    W = inv(omega(x, t))
    t, _ = lowest(xbar, W)
    err = 1/np.sqrt(n*W.sum((1, 2)))
    if step == 0:
        near(line(t, err), (.934, .086, .60), (.01, .008, .05))
        assert round(err.mean(), 2) == .04
        # Windmeijer: how much of the first guess is in the second step
        two = lambda s: lowest(xbar, inv(omega(x, s)))[0]
        k = (two(first + 1e-4) - two(first - 1e-4))/2e-4
        wide = np.sqrt(err**2*(1 + 2*k) + k*k*V1)
        near(line(t, wide), (.934, .086, .71), (.01, .008, .05))
near(line(t, err), (.915, .105, .47), (.01, .01, .05))
half, var = 0, 0
for P, Q in ((x[:, :25], x[:, 25:]), (x[:, 25:], x[:, :25])):
    q, w = lowest(Q.mean(1), inv(omega(P, P.mean((1, 2)))))
    O = omega(Q, Q.mean((1, 2)))
    half = half + q/2
    var = var + np.einsum("ri,rij,rj->r", w, O, w)/25/4
near(line(half, np.sqrt(var)), (1, .082, .91), (.01, .01, .04))
# the formula of the lean, for this law at 500 readings
s2 = np.e - 1
mu3 = (np.e + 2)*s2**2
lean = lambda n: -.9*mu3/(n*s2)
assert round(1 + lean(500), 3) == .985 and round(1 + lean(50), 2) == .85
def centre(z):
    w = 1/z.var(1, ddof=1)
    w /= w.sum(1, keepdims=True)
    return (w*z.mean(1)).sum(1).mean()
z = np.exp(rng.normal(size=(400, 500, l)) - .5)
assert abs(centre(z) - .988) < .003 and abs(centre(x) - .917) < .008
for ratio, simple, learned in ((1, .059, .086), (3, .066, .074),
                               (5, .075, .064), (10, .093, .053)):
    sd = np.exp(np.linspace(-.5, .5, l)*np.log(ratio))
    y = 1 + sd*(x - 1)
    a = y.mean((1, 2))
    b, _ = lowest(y.mean(1), inv(omega(y, a)))
    miss = lambda t: np.sqrt(np.mean((t - 1)**2))
    assert abs(miss(a) - simple) < .005, (ratio, miss(a))
    assert abs(miss(b) - learned) < .006, (ratio, miss(b))
```

=== code | gmm-efficient-03 | Ten honest regions, four ways to weigh them
skills: gmm.gmm-variance
minutes: 10
level: advanced

The experiment of the lesson, to take apart. Each study draws 50 incomes in each of ten regions, and every region has the mean 1. The weights come in four ways.

Then change `tail` from 1.0 to 0.1. The incomes become nearly symmetric. Which of the four lines will move, and where will they go?

```python
import numpy as np

rng = np.random.default_rng(8)
studies, n, regions = 400, 50, 10
tail = 1.0

x = np.exp(tail*rng.normal(size=(studies, n, regions)) - tail**2/2)

def noise(x, theta):
    pulls = x - theta[:, None, None]
    return np.matmul(pulls.transpose(0, 2, 1), pulls)/x.shape[1]

def estimate(x, W):
    # one mean for all regions: the lowest point has a closed form
    w = W.sum(1)/W.sum((1, 2))[:, None]
    theta = (w*x.mean(1)).sum(1)
    omega = noise(x, x.mean((1, 2)))
    var = np.einsum("ri,rij,rj->r", w, omega, w)/x.shape[1]
    return theta, var

def show(name, theta, var):
    holds = np.mean(np.abs(theta - 1) < 1.96*np.sqrt(var))
    miss = np.sqrt(np.mean((theta - 1)**2))
    print(f"{name:18s}{theta.mean():7.3f}{miss:8.3f}{holds:7.0%}")

print("weights            centre    miss  holds")
equal = np.broadcast_to(np.eye(regions), (studies, regions, regions))
theta, var = estimate(x, equal)
show("equal", theta, var)

for step in range(1, 11):
    W = np.linalg.inv(noise(x, theta))
    theta, var = estimate(x, W)
    if step in (1, 10):
        show(f"learned, step {step + 1}", theta, var)

first, second = x[:, :n//2], x[:, n//2:]
half = []
for learn, use in [(first, second), (second, first)]:
    W = np.linalg.inv(noise(learn, learn.mean((1, 2))))
    half.append(estimate(use, W))
show("on the other half", (half[0][0] + half[1][0])/2,
     (half[0][1] + half[1][1])/4)
```

The weights that heard the same noise lean by 6 to 8 %, and their intervals miss the truth in every second or third study. The last line used the same data and the same formula. Only the pupil and the examination were kept apart.

With a tail of 0.1 all four centres are 1.00. The intervals of the learned weights still hold the truth too seldom, in about 90 % of the studies. They take the weights for known.

=== interactive | gmm-efficient-04 | Who gets the heavy votes?
skills: gmm.gmm-variance
minutes: 7
level: advanced
param: tail | Length of the right tail | 0 to 1.2 by 0.1 | 0
param: n | People asked in each region | 25 to 400 by 25 | 50

Every dot is one region in one study: its average across, its learned weight upwards. A weight of 1 is an equal share. All regions have the mean 1 and the same noise, so an ideal scale would put every dot at the height 1.

Start with a law that has no tail. Then make the right tail longer, and watch which side of the cloud rises. The thick line is the answer with learned weights, on average over the studies.

```python
import numpy as np
import matplotlib.pyplot as plt

tail, n = {{tail}}, {{n}}
rng = np.random.default_rng(4)
studies, regions = 400, 10

e = rng.normal(size=(studies, n, regions))
if tail > 0:
    x = np.exp(tail*e - tail**2/2)
    x = 1 + (x - 1)/np.sqrt(np.exp(tail**2) - 1)
else:
    x = 1 + e

means, spread = x.mean(1), x.var(1, ddof=1)
votes = 1/spread
votes = regions*votes/votes.sum(1, keepdims=True)
learned = (votes*means).mean(1)

plt.figure(figsize=(6, 3.7))
shown = slice(0, 80)
plt.plot(means[shown].ravel(), votes[shown].ravel(), ".", color="C0",
         ms=4, alpha=0.5)
plt.axhline(1, color="C3", lw=1)
plt.axvline(1, color="C3", lw=1)
plt.axvline(learned.mean(), color="C1", lw=3)
plt.xlim(0.4, 1.6)
plt.ylim(0, 4)
plt.xlabel("average of the region (truth: 1)")
plt.ylabel("learned weight (equal share: 1)")

equal = means.mean(1)
print("weights   centre   typical miss")
for name, b in [("equal", equal), ("learned", learned)]:
    miss = np.sqrt(np.mean((b - 1)**2))
    print(f"{name:9s}{b.mean():7.3f}{miss:15.3f}")
```

With a tail the cloud tilts. The regions with a low average float up and get the heavy votes. The regions that met a rich household sink. More people make the cloud smaller, and they do not level it. So the lean goes away only as fast as $1/n$.

```python check
import numpy as np
rng = np.random.default_rng(4)
def tilt(n, studies=400, regions=10):
    x = np.exp(rng.normal(size=(studies, n, regions)) - .5)
    x = 1 + (x - 1)/np.sqrt(np.e - 1)
    a, v = x.mean(1), 1/x.var(1, ddof=1)
    v = regions*v/v.sum(1, keepdims=True)
    return np.polyfit(a.ravel(), v.ravel(), 1)[0], a.std()
few, many = tilt(50), tilt(400)
assert many[0] < few[0] < -2 and many[1] < .4*few[1], (few, many)
```

=== quiz | gmm-efficient-05 | Two errors for one average
skills: gmm.gmm-variance
minutes: 4
level: advanced

You combine two independent sources with equal weights. Their standard errors are 1 and 3. The software offers two standard errors for the result: 1.58 from the sandwich, and 0.95 from the formula $(D'\Omega^{-1}D)^{-1}$. Which one belongs to your average?

- [x] 1.58, because the short formula only holds for the best weights. :: The variance of the average is (1 + 9)/4 = 2.5, and its root is 1.58.
- [ ] 0.95, because it makes use of the whole of Ω. :: It does, for the best weights, 0.9 and 0.1. You used a half and a half.
- [ ] 0.95, because the smaller of two valid errors is the efficient one. :: Efficiency belongs to an estimate. A smaller number for the same estimate is only a wrong one.
- [ ] Neither, because equal weights are not a GMM estimate. :: They are one. Every positive definite W gives one, and each has its sandwich.
hint: Work out the variance of half of one plus half of the other.
explain: The short formula answers "how precise could you have been?" The sandwich answers "how precise were you?" Here the best weights would have cut the error by 40 %, and you did not use them.

=== quiz | gmm-efficient-06 | Two first steps
skills: gmm.gmm-variance
minutes: 4
level: advanced

Two colleagues run two-step GMM on the same data with the same moments. One starts from equal weights, the other from $(Z'Z)^{-1}$. They publish 1.31 and 1.38, both with an error of 0.12. What does theory say?

- [ ] One of them made a mistake, since the second step forgets the first. :: It forgets the first only in the limit. In a finite sample the weights remember where they were computed.
- [ ] The estimate with the smaller J is the better one. :: J was measured with two different rulers here, and it does not rank estimates.
- [ ] The second is right, because $(Z'Z)^{-1}$ is the best first step. :: It is the best one if errors have equal size. Any consistent first step will do in large samples.
- [x] Both are equally good in large samples, where the gap closes. :: Repeating the steps until weights and estimate agree removes the dependence on the start.
hint: What does the second step need from the first?
explain: The gap of 0.07 is a free piece of information: that much of the answer comes from a choice nobody defended. Iterated and updated GMM do not depend on the start. They still learn the weights from the same data.

=== quiz | gmm-efficient-07 | The smaller error
skills: gmm.gmm-variance
minutes: 4
level: advanced

Ten regions, 50 households each, wealth with a long right tail. Equal weights give 1.00 with an error of 0.06. Two-step weights give 0.91 with an error of 0.04. Your co-author wants the second: "It is efficient, and it is more precise." What do you answer?

- [ ] They are right: with $\hat\Omega^{-1}$ no other weights do better. :: That holds when Ω is known, or the sample is very large. Here 50 households have to teach the weights.
- [ ] Keep 0.91, but take its error from the sandwich. :: The sandwich repairs the error of given weights. It does not know that these weights heard the same noise.
- [x] The weights favour regions that missed their rich households. :: Those regions have a low average and a low variance. So 0.91 leans down, and 0.04 is too proud.
- [ ] Iterate until the estimate settles, and report that. :: It settles even lower. The lean comes from the tail, not from too few steps.
hint: What happens to a region's average and variance if nobody rich was asked?
explain: Print both columns, and say why you believe the first. With moments that have a long tail, a gap between the two is a warning, and its direction is known.

=== truefalse | gmm-efficient-08 | Can one more truth do harm?
skills: gmm.gmm-variance
minutes: 3
level: advanced

In the two towns of module 2 a second valid instrument made two-stage least squares worse. In large samples the same can happen to efficient GMM: one more valid moment may make it *less* precise.

answer: false
hint: Could the best weights ignore the newcomer?
explain: They could, by giving it no vote, so the best choice is never worse than before. Two-stage least squares lost because it votes by strength and does not ask for the noise. In small samples the vote has to be learned. There even an honest newcomer can do harm, because every further weight is one more thing to get wrong.
