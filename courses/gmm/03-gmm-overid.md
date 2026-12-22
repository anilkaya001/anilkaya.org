---
course: gmm
module: gmm-overid
title: 3 · What a quiet J proves
summary: More beliefs than unknowns leave something over at the lowest point. The J statistic listens to it, and there are wrongs that it will never hear.
---

=== read | gmm-overid-01 | What is left at the bottom
skills: gmm.efficient-weighting
minutes: 10
level: advanced
figure: gmm/fourth

In [module 1](/lab/generalized-method-of-moments/#gmm-moments-02) a law with one unknown made three predictions about 62 strikes. A strike ends as a glass in a café does, it said: every day with the same chance. No mean length θ obeyed all three. Weighted by their noise, the three settled on 42.4 days. But something is left over there.

| | In the data | The law at θ = 42.4 | Left over, in its own standard errors |
|---|---|---|---|
| mean length | 42.7 days | 42.4 | 0.17 |
| still running after 28 days | 46.8 % | 51.7 % | −1.09 |
| mean of the squares | 3,889 | 3,599 | 1.12 |

Is that a lot? No line looks alarming. But the three belong together, and some mixture of them could be. Is "the third minus twice the second" further from zero than luck allows? There are endlessly many such mixtures. So let the data pick the most alarming one.

::: statement J is the loudest mixture
Let $\bar m$ be the mean of the $l$ pulls at the estimate, and $\hat\Omega$ the mean of $m_im_i'$, positive definite. The statistic of Hansen is

$$ {#eq:j}
J = n\,\bar m'\,\hat\Omega^{-1}\,\bar m .
$$

1. Measure a mixture $a'\bar m$ against the noise of the pulls: $t(a) = \sqrt n\,a'\bar m/\sqrt{a'\hat\Omega a}$. Over all $a \neq 0$, the largest $t(a)^2$ is $J$. It is reached at $a = \hat\Omega^{-1}\bar m$.
2. Regress a column of ones on the pulls, without a constant. If $\hat\Omega$ is taken at the same θ, then $J = nR^2$.
3. $J$ is the same after any invertible mixing of the pulls. Days or years make no difference.
4. If the estimate is the lowest point for the weights $\hat\Omega^{-1}$, the loudest mixture has the slope zero in θ.
:::

::: proof An old inequality does it
Write $\hat\Omega = \hat\Omega^{1/2}\hat\Omega^{1/2}$ with a symmetric root. The inequality of Cauchy and Schwarz says

$$
\begin{aligned}
(a'\bar m)^2 &= \big((\hat\Omega^{1/2}a)'(\hat\Omega^{-1/2}\bar m)\big)^2 \\
&\le a'\hat\Omega a\;\cdot\;\bar m'\hat\Omega^{-1}\bar m .
\end{aligned}
$$

Divide by $a'\hat\Omega a$ and multiply by $n$: no $t(a)^2$ exceeds $J$. The two sides are equal when $\hat\Omega^{1/2}a$ points along $\hat\Omega^{-1/2}\bar m$, that is, at $a = \hat\Omega^{-1}\bar m$.

For the second claim let $M$ hold the pulls, one row an observation, and let $1$ be the column of ones. Then $M'1 = n\bar m$ and $M'M = n\hat\Omega$. The fitted values have the squared length $1'M(M'M)^{-1}M'1 = n\,\bar m'\hat\Omega^{-1}\bar m = J$. The ones have the squared length $n$, so $R^2 = J/n$.

For the third, replace $m$ by $Am$. Then $\bar m$ becomes $A\bar m$ and $\hat\Omega$ becomes $A\hat\Omega A'$, and in [eq:j] every $A$ meets its inverse.

The slope of the mixture $a'\bar m$ in θ is $a'D$. At the lowest point the criterion is flat, $D'\hat\Omega^{-1}\bar m = 0$. With $a = \hat\Omega^{-1}\bar m$ that says $D'a = 0$.
:::

The last claim is the heart of the matter. The estimate has already moved to quieten the pulls, so what is left of each scatters less than a raw pull does. (The table allows for that.) **The loudest mixture is the one complaint that no small step of θ can quieten.** So $J$ is a verdict on the beliefs and not on the estimate.

For the strikes $J = 1.29$. The most alarming mixture of all lies 1.13 standard errors from zero, and the squares alone are nearly as loud. That would not frighten anyone even if it had been chosen in advance. With very many strikes luck alone would lift $J$ past 5.99 in one case of twenty. The constant daily chance stands.

(Strikes of one June may share their luck. Add up the pulls inside each June, as in module 1, and $J$ is 0.8, at 36 days instead of 42. Nine Junes are few to learn the weights from, but the verdict is the same.)

A large $J$ looks like the picture beside the text. One of its four sources reads too high, and what is left over, called tension there, is $J = 21.1$. Move that source and watch it fall.

::: example Would J have noticed?
The law says that the daily chance of ending never changes. Draw 62 strikes from worlds in which it does, always with the same mean, and count how often $J$ passes 5.99.

| From day 10 to day 100, the daily chance of ending | J rejects |
|---|---|
| stays the same: the law is true | 11 % |
| doubles | 78 % |
| triples | 98 % |
| falls by half | 20 % |

So this $J$ does say something: the chance does not triple as a strike goes on. About a chance that falls it says nearly nothing. It would take 200 strikes to notice that in nine lists out of ten. And with only 62, even a true law is turned down twice as often as the 5 % that were promised. With 500 it is still 7 %.
:::

The cure is to ask the law itself. Among lists of 62 strikes drawn from it, $J$ passes 8 in one case of twenty. So 8 is the line for this list, and 5.99 the line for an endless one.

Often the beliefs name no law. Then [draw again from the data](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide), but first take the leftovers off the pulls. A world that is to test the beliefs must obey them. Forget this, and $J$ never looks large. Hall and Horowitz report that such a bootstrap usually brings the false alarms closer to the promise [@hallhorowitz1996]. With a tail as long as that of the squares it helps only a little.

::: pitfall A wrong noise makes a wrong J
$J$ measures what is left in units of its noise. Take three series that share one mean, 200 observations with a memory of 0.5 from each to the next, and an $\hat\Omega$ that forgets the memory. The beliefs are true, and $J$ rejects them in 37 % of samples. Such a memory triples the variance of a mean, so this $J$ is three times too large. For series in time $\hat\Omega$ has to be [the long-run one](/lab/ordinary-least-squares/#ols-robust-memory).
:::

::: practice Print the leftovers, not only J
- Show every leftover in its own unit, beside its own standard error. With the weights $\hat\Omega^{-1}$ its variance is $(\Omega - D(D'\Omega^{-1}D)^{-1}D')/n$, and not $\Omega/n$.
- Show the mixture $\hat\Omega^{-1}\bar m$. It names the beliefs that fight each other.
- With as many moments as unknowns $J$ is zero. Do not print it as good news.
:::

```python check
import numpy as np
import statsmodels.api as sm
from math import gamma
from scipy.optimize import minimize_scalar
from scipy.stats import chi2
x = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
law = lambda t: np.array([t, np.exp(-28/t), 2*t*t])
def trial(x):
    f = np.column_stack([x, x > 28, x**2]).astype(float)
    S, t = f.mean(0), x.mean()
    for _ in range(2):
        W = np.linalg.inv((f - law(t)).T @ (f - law(t))/len(x))
        q = lambda s: (S - law(s)) @ W @ (S - law(s))
        t = minimize_scalar(q, bounds=(8, 200), method="bounded").x
    return t, len(x)*q(t)
t, J = trial(x)
assert round(t, 1) == 42.4 and round(J, 2) == 1.29
assert round(chi2.ppf(.95, 2), 2) == 5.99
m = np.column_stack([x, x > 28, x**2]) - law(t)
O, D = m.T @ m/62, np.array([1, np.exp(-28/t)*28/t**2, 4*t])
own = O - np.outer(D, D)/(D @ np.linalg.solve(O, D))
left = m.mean(0)/np.sqrt(np.diag(own)/62)
assert tuple(np.round(left, 2)) == (.17, -1.09, 1.12), left
assert round((x > 28).mean(), 3) == .468
assert round(np.exp(-28/t), 3) == .517 and round(2*t*t) == 3599
a = np.linalg.solve(O, m.mean(0))
loud = a @ m.mean(0)/np.sqrt(a @ O @ a/62)
# the loudest mixture does not feel theta, so both yardsticks agree for it
assert abs(a @ D)/np.sqrt((a**2) @ (D**2)) < 1e-3
assert np.isclose(a @ O @ a, a @ own @ a, rtol=1e-4)
one = np.ones(62)
R2 = one @ m @ np.linalg.lstsq(m, one, rcond=None)[0]/62
assert round(loud, 2) == 1.13 and round(62*R2, 2) == 1.29
# once more with the pulls of each June added up first
june = sm.datasets.strikes.load_pandas().data["iprod"].to_numpy()
f, s = np.column_stack([x, x > 28, x**2]), x.mean()
for _ in range(2):
    S = np.array([(f - law(s))[june == g].sum(0) for g in np.unique(june)])
    W = np.linalg.inv(S.T @ S/62)
    q = lambda s: (f.mean(0) - law(s)) @ W @ (f.mean(0) - law(s))
    s = minimize_scalar(q, bounds=(8, 200), method="bounded").x
assert len(S) == 9 and round(s) == 36 and round(62*q(s), 1) == .8, (s, q(s))
# the same test for many lists at once, by golden section
many = lambda t: np.column_stack([t, np.exp(-28/t), 2*t*t])
def trials(x, off=0):
    f = np.stack([x, x > 28, x**2], 2).astype(float) - off
    S, M = f.mean(1), np.einsum("rni,rnj->rij", f, f)/x.shape[1]
    t = x.mean(1)
    for _ in range(2):
        g = many(t)
        c = np.einsum("ri,rj->rij", S, g)
        W = np.linalg.inv(M - c - c.transpose(0, 2, 1)
                          + np.einsum("ri,rj->rij", g, g))
        q = lambda t: np.einsum("ri,rij,rj->r", S - many(t), W, S - many(t))
        lo, hi = np.full(len(x), 8.), np.full(len(x), 200.)
        for _ in range(26):
            a, b = lo + .382*(hi - lo), hi - .382*(hi - lo)
            left = q(a) < q(b)
            lo, hi = np.where(left, lo, a), np.where(left, b, hi)
        t = (lo + hi)/2
    return x.shape[1]*q(t)
rng = np.random.default_rng(4)
# Weibull laws: the daily chance grows like the day to the power shape - 1
assert [round(10**k, 1) for k in (.3, .5, -.3)] == [2.0, 3.2, 0.5]
for shape, says, room, n in ((1, .11, .03, 62), (1.3, .78, .04, 62),
                             (1.5, .98, .02, 62), (.7, .20, .04, 62),
                             (.7, .89, .04, 200), (1, .07, .03, 500)):
    fake = rng.weibull(shape, (900, n))*42.7/gamma(1 + 1/shape)
    share = np.mean(trials(fake) > 5.99)
    assert abs(share - says) < room, (shape, n, share)
# the law played: where the 5 % line lies for 62 strikes
fake = rng.exponential(t, (3000, 62))
stat = trials(fake)
assert abs(np.quantile(stat, .95) - 8) < .8
# draw again from lists that J turned down: as they are, and centred
kept = []
for x in fake[stat > 5.99][:20]:
    s, J = trial(x)
    off = np.array([x.mean(), (x > 28).mean(), (x**2).mean()]) - law(s)
    again = x[rng.integers(62, size=(60, 62))]
    assert np.mean(trials(again) >= J) > .05
    kept.append(np.mean(trials(again, off) >= J) < .05)
assert np.mean(kept) > .5, kept
e = rng.normal(size=(600, 200, 3))
u = e.copy()
for k in range(1, 200):
    u[:, k] = .5*u[:, k-1] + e[:, k]
u -= u.mean((1, 2))[:, None, None]
W = np.linalg.inv(np.einsum("rni,rnj->rij", u, u)/200)
g, o = u.mean(1), np.ones(3)
low = np.einsum("i,rij,rj->r", o, W, g)/np.einsum("i,rij,j->r", o, W, o)
g = g - low[:, None]
share = np.mean(200*np.einsum("ri,rij,rj->r", g, W, g) > 5.99)
# three times a chi2 with two degrees, in the limit
assert round(np.exp(-5.99/2/3), 2) == .37 and abs(share - .37) < .06, share
```

=== read | gmm-overid-02 | The wrongs that J cannot hear
skills: gmm.j-test
minutes: 15
level: advanced
figure: gmm/test

Two instruments, equally strong, and an effect that is truly 1. Each instrument may leak, which means that it reaches $y$ on a road that does not pass through $x$. Here are four worlds with 2,000 people. Cover the last two columns, and say for each row whether the answer is right and whether $J$ protests.

| Leaks of the two | The answer | The interval holds the truth | J rejects |
|---|---|---|---|
| 0 and 0 | 1.00 | in 95 % | in 5 % |
| 0.1 and 0.1 | 1.33 | never | in 5 % |
| 0.1 and −0.1 | 1.00 | in 93 % | always |
| 0.2 and 0 | 1.33 | never | always |

Look at rows two and three. In the second the answer is wrong by a third, and $J$ is as calm as with honest instruments. In the third $J$ shouts, and the answer is right.

The last row is their sum: leaks of 0.2 and 0 are leaks of 0.1 and 0.1 plus leaks of 0.1 and −0.1. The first half moved the answer. The second half woke $J$. This is not an accident of the example.

::: statement The two halves of a wrong belief
Let $\sqrt n\,\bar m(\theta_0) \dto \N(\delta, \Omega)$. If all beliefs are true, $\delta = 0$. If not, the mean of the pulls is off by $\delta/\sqrt n$, a violation as small as the noise. Let the moments be smooth as in [module 1](/lab/generalized-method-of-moments/#gmm-moments-01), with slopes $D$ of rank $k$, and let $\hat\theta \pto \theta_0$. Let the weights tend to $\Omega^{-1}$. Put $D_* = \Omega^{-1/2}D$ and $\delta_* = \Omega^{-1/2}\delta$, and let $P$ project on the columns of $D_*$.

1. If $\delta = 0$, then $J \dto \chi^2(l - k)$.
2. In general $J$ tends to a non-central $\chi^2$ with $l - k$ degrees of freedom and with the centre $\norm{(I - P)\delta_*}^2$. That is the squared length of normal noise around a point that is not zero.
3. The estimate is centred beside the truth by $-(D_*'D_*)^{-1}D_*'\delta_*/\sqrt n$. This depends on $P\delta_*$ alone.
4. In large samples $\hat\theta$ and $J$ are independent.
:::

A violation has two parts. The first part $P\delta_*$ can be imitated by another θ. The estimate follows it, and nothing is left over for $J$ to hear. The second part cannot be imitated by any θ. $J$ hears it, and the estimate does not move.

**So J is deaf to exactly those wrongs that spoil the answer.** More data do not help. With 8,000 people the second row reads the same: wrong by a third, and $J$ rejects in 5 %. Another test of this kind does not help either. Newey showed in 1985 that any test built on a finite set of moment conditions may miss a mistake that spoils the estimate [@newey1985].

::: proof Split the noise at a right angle
Let $\xi_n = \Omega^{-1/2}\sqrt n\,\bar m(\theta_0)$, which tends to $\xi \sim \N(\delta_*, I)$. Expand the moments at the estimate:

$$
\Omega^{-1/2}\sqrt n\,\bar m(\hat\theta) \approx \xi_n + D_*\sqrt n\,(\hat\theta - \theta_0).
$$

At the lowest point the slope of the criterion is zero, $D_*'\,\Omega^{-1/2}\sqrt n\,\bar m(\hat\theta) \approx 0$. Solve for the estimate:

$$ {#eq:off}
\sqrt n\,(\hat\theta - \theta_0) \approx -(D_*'D_*)^{-1}D_*'\,\xi_n .
$$

Put this back into the first line. What is left is $\xi_n - P\xi_n = (I - P)\xi_n$, and $J$ is its squared length.

$P$ has rank $k$, so $I - P$ projects on $l - k$ directions. The squared length of a normal vector with variance $I$ in $l - k$ directions is $\chi^2(l - k)$, central if its mean $(I - P)\delta_*$ is zero and not central otherwise. These are the first two claims.

By [eq:off] the estimate uses $\xi$ only through $D_*'\xi = D_*'P\xi$, which gives the third claim. Finally $P\xi$ and $(I - P)\xi$ are normal with covariance $P(I - P) = 0$, so they are independent. That is the fourth.
:::

For two instruments of equal strength the first direction is $(1, 1)$: leaks that agree. In general the leaks that nobody hears are those in proportion to the strength of each instrument.

The split is this clean for the weights $\Omega^{-1}$ alone. Under others, such as those of two-stage least squares with uneven noise, a leak that $J$ hears moves the answer too.

## Then why look at J at all?

Because leaks seldom agree so neatly. Suppose you are ready to believe that *at most one* of your instruments leaks. Then row two cannot happen. If each of them has a first stage, a quiet $J$ in a large sample clears them all. That belief gives the test its force, and the test cannot check it. (The picture beside the text is such a case: one bad source among four, and $J$ goes where none of 400 honest samples went.)

Parente and Santos Silva warn that tests like $J$ "give little information on the validity of the moment conditions implied by the underlying economic model" [@parentesilva2012]. Kiviet and Kripfganz show how far this goes: seriously invalid instruments may be turned down hardly more often than honest ones [@kiviet2021].

A loud $J$ also has more than one father. Two honest lotteries that move [different people](/lab/instrumental-variables-2sls/#iv2sls-diagnostics-02) make it shout as well.

## One suspect

Suppose that you doubt one instrument and trust the rest. Then compute $J$ with all of them, and $J_0$ without the suspect.

::: statement The difference of two J's
Use the weights of one $\hat\Omega$ for both, and let the slopes of the trusted moments have rank $k$. Then $J - J_0$ is never negative. If every belief is true, it tends to $\chi^2(1)$. If only the suspect leaks, all that $J$ hears of the leak is in the difference.
:::

::: proof What the trusted ones hear, all of them hear
Take from the suspect's pull what the other pulls predict of it, and divide the rest by its standard error. Call this $r(\theta)$. It is unrelated to the others, so for every θ the criterion with all moments is $S(\theta) = S_0(\theta) + r(\theta)^2$. Therefore the lowest point of $S$ cannot lie below that of $S_0$.

By the theorem $J_0$ hears the $l - 1 - k$ directions at right angles to the slopes of the trusted moments. Add a zero for $r$, and each of them is at right angles to all slopes, so $J$ hears it too. $J$ has $l - k$ directions. One is left over, and the difference is the squared length of the noise in it. If the trusted ones do not leak, the centre of $J_0$ is zero, and the whole centre of $J$ belongs to the difference.
:::

Take ten instruments of equal strength and let one leak. A leak that $J$ finds in 45 % of samples, the difference finds in 80 %. $J$ spreads its attention over nine directions, and the leak lies in one. In the packages this is the difference-in-Hansen test, or C.

::: pitfall Two sentences that do not follow
"$J$ does not reject, so the instruments are valid." They agree with one another. Accomplices do too.

"$J$ rejects, so the estimate is biased." Row three. Something in the set is wrong, and the estimate may or may not have noticed.
:::

::: practice Before you look at J
1. Write down the one leak that would fool it. For instruments, that is the road which all of them share.
2. If $J$ is quiet, write "the instruments agree with one another", and stop there.
3. If it is loud, show the answers one by one. Then decide between a leak and people who differ. If one instrument was suspect before you looked, test it by the difference.
4. Count. With many moments $J$ [cannot reject anything](/lab/panel-fixed-random-effects/#panel-dynamic-count), since it is never larger than $n$.
:::

```python check
import numpy as np
from scipy.stats import ncx2
def world(n, leaks, R=200, block=50):
    rng = np.random.default_rng(6)
    out = []
    for _ in range(R//block):
        z = rng.normal(size=(2, block, n))
        u = rng.normal(size=(block, n))
        x = .3*z.sum(0) + u
        y = x + .6*u + .8*rng.normal(size=(block, n))
        y += leaks[0]*z[0] + leaks[1]*z[1]
        s, r = (z*x).mean(2), (z*y).mean(2)
        W = np.linalg.inv(np.einsum("jrn,krn->rjk", z, z)/n)
        for step in range(2):
            Ws = np.einsum("rjk,kr->jr", W, s)
            den = (Ws*s).sum(0)
            b = (Ws*r).sum(0)/den
            if step == 0:
                m = z*(y - x*b[:, None])
                W = np.linalg.inv(np.einsum("jrn,krn->rjk", m, m)/n)
        g = r - s*b
        J = n*np.einsum("jr,rjk,kr->r", g, W, g)
        out.append((b, J > 3.84, abs(b - 1) < 1.96/np.sqrt(n*den)))
    b, J, holds = [np.concatenate(v) for v in zip(*out)]
    return np.median(b), holds.mean(), J.mean()
told = [((0, 0), 1.00, .95, .05), ((.1, .1), 1.33, 0, .05),
        ((.1, -.1), 1.00, .93, 1), ((.2, 0), 1.33, 0, 1)]
for leaks, answer, holds, loud in told:
    b, h, j = world(2000, leaks)
    assert abs(b - answer) < .015 and abs(h - holds) < .05, (b, h)
    assert abs(j - loud) < .05, (leaks, j)
# the theorem: centre of J is n (gap of the leaks)^2/2, off by sum/(2 pi)
assert ncx2.sf(3.84, 1, 2000*.2**2/2) > .999
assert round((.1 + .1)/(2*.3), 2) == .33
b, h, j = world(8000, (.1, .1), 150, 25)
assert abs(b - 1.33) < .01 and h == 0 and j < .11, (b, h, j)
# ten instruments, one suspect: in theory, and played
from scipy.stats import chi2
finds = lambda k: ncx2.sf(chi2.ppf(.95, k), k, 7.85)
assert (round(finds(9), 2), round(finds(1), 2)) == (.45, .80)
def pair(rng, leak, n=1000, l=10):
    z, u = rng.normal(size=(n, l)), rng.normal(size=n)
    x = .17*z.sum(1) + u
    y = x + .6*u + .8*rng.normal(size=n) + leak*z[:, -1]
    s, r = z.T @ x/n, z.T @ y/n
    b = s @ r/(s @ s)
    m = z*(y - b*x)[:, None]
    O = m.T @ m/n
    def J(k):
        W = np.linalg.inv(O[:k, :k])
        g = r[:k] - s[:k]*(s[:k] @ W @ r[:k])/(s[:k] @ W @ s[:k])
        return n*g @ W @ g
    return J(l), J(l) - J(l - 1)
rng = np.random.default_rng(4)
got = np.array([pair(rng, .0935) for _ in range(400)])
assert got[:, 1].min() > -1e-6
assert abs((got[:, 0] > chi2.ppf(.95, 9)).mean() - .45) < .08, got.mean(0)
assert abs((got[:, 1] > chi2.ppf(.95, 1)).mean() - .80) < .08
```

=== code | gmm-overid-03 | The constant chance on trial
skills: gmm.efficient-weighting
minutes: 10
level: advanced

The whole test in numpy. First the lowest point under weights from the noise, then $J$ in three disguises: as a criterion, as the loudest mixture, and as $nR^2$.

At the end the world is another one: from day 10 to day 100 the daily chance of ending triples. The same test gets 100 lists of 62 such strikes. Do you expect $J$ to notice in one list out of ten, or in nine?

```python
import numpy as np
import statsmodels.api as sm
from scipy.optimize import minimize_scalar
from scipy.stats import chi2

d = sm.datasets.strikes.load_pandas().data
days = d["duration"].to_numpy(float)
n = len(days)

def facts(x):
    return np.column_stack([x, x > 28, x**2]).astype(float)

def law(t):
    # what a constant rate says about the three facts
    return np.array([t, np.exp(-28/t), 2*t**2])

def test(x, steps=2):
    f = facts(x)
    mean, t = f.mean(0), x.mean()
    for _ in range(steps):
        pulls = f - law(t)
        omega = pulls.T @ pulls/len(x)
        W = np.linalg.inv(omega)
        def q(s):
            m = mean - law(s)
            return m @ W @ m
        t = minimize_scalar(q, bounds=(5, 250), method="bounded").x
    return t, len(x)*q(t), omega

theta, J, omega = test(days)
M = facts(days) - law(theta)
m = M.mean(0)
print(f"lowest point at {theta:.1f} days")
print(f"J = {J:.2f}, p = {chi2.sf(J, 2):.2f}")

# theta has given way to each fact already, so less noise is left
D = (law(theta + 0.01) - law(theta - 0.01))/0.02
spare = omega - np.outer(D, D)/(D @ np.linalg.solve(omega, D))
for name, left, err in zip(["mean", "share", "squares"], m,
                           np.sqrt(np.diag(spare)/n)):
    print(f"   {name:8s} left over {left:8.2f}   t {left/err:5.2f}")

a = np.linalg.solve(omega, m)
t = a @ m/np.sqrt(a @ omega @ a/n)
print(f"loudest mixture: t {t:.2f}, squared {t**2:.2f}")
print(f"its slope in theta: {abs(a @ D):.4f}")
fitted = M @ np.linalg.lstsq(M, np.ones(n), rcond=None)[0]
print(f"n times R2 of ones on the pulls: {fitted @ fitted:.2f}")

rng = np.random.default_rng(2)
# the same mean length, but the daily chance of ending rises
other = rng.weibull(1.5, (100, n))
other *= days.mean()/other.mean()
rejects = np.mean([test(x)[1] > chi2.ppf(0.95, 2) for x in other])
print(f"when the chance triples: J rejects in {rejects:.0%}")
```

$J$ is the same number three times, and the loudest mixture does not feel θ at all. And 62 strikes are enough to refuse a world in which the chance of ending triples. That is what this quiet $J$ is worth, and no more. (Put 0.7 in the place of 1.5, and the chance falls by half.)

=== code | gmm-overid-04 | One half moves the answer, the other wakes J
skills: gmm.j-test
minutes: 10
level: advanced

The four worlds of the lesson, with more and more people. The first leak and the second are printed at the left. Before you run it, decide what 2,000 people do to the second row that 500 could not.

```python
import numpy as np

rng = np.random.default_rng(6)
strength, studies = 0.3, 100

def world(n, leaks):
    z = rng.normal(size=(2, studies, n))
    u = rng.normal(size=(studies, n))
    x = strength*(z[0] + z[1]) + u
    y = 1.0*x + 0.6*u + 0.8*rng.normal(size=u.shape)
    y += leaks[0]*z[0] + leaks[1]*z[1]
    s, r = (z*x).mean(2), (z*y).mean(2)

    def lowest(w11, w12, w22):
        # the criterion of two moments, solved by hand
        a = w11*s[0] + w12*s[1]
        b = w12*s[0] + w22*s[1]
        slope = (a*r[0] + b*r[1])/(a*s[0] + b*s[1])
        g = r - s*slope
        J = n*(w11*g[0]**2 + 2*w12*g[0]*g[1] + w22*g[1]**2)
        return slope, 1/np.sqrt(n*(a*s[0] + b*s[1])), J

    def inverse(m):
        a, b, c = [(m[i]*m[j]).mean(1) for i, j in [(0, 0), (0, 1), (1, 1)]]
        return c/(a*c - b*b), -b/(a*c - b*b), a/(a*c - b*b)

    first = lowest(*inverse(z))[0]
    slope, err, J = lowest(*inverse(z*(y - x*first[:, None])))
    holds = np.abs(slope - 1) < 1.96*err
    return np.median(slope), holds.mean(), np.mean(J > 3.84)

print("people     leaks answer holds 1 J rejects")
for n in (500, 2000):
    for leaks in [(0, 0), (0.1, 0.1), (0.1, -0.1), (0.2, 0)]:
        answer, holds, loud = world(n, leaks)
        print(f"{n:6d}{leaks[0]:5.1f}{leaks[1]:5.1f}"
              f"{answer:7.2f}{holds:8.0%}{loud:10.0%}")
```

Four times as many people make the wrong answer of the second row *surer*, and $J$ stays calm. The interval shrinks around 1.33 and loses the truth for good. In the third row $J$ rejects ever more firmly, and the answer was right all along.

=== interactive | gmm-overid-05 | Walk along the deaf direction
skills: gmm.efficient-weighting
minutes: 7
level: advanced
param: one | Leak of the first instrument | −0.3 to 0.3 by 0.05 | 0.2
param: two | Leak of the second instrument | −0.3 to 0.3 by 0.05 | 0
param: people | People in the study | 250 to 4000 by 250 | 1000

The picture is a map of all pairs of leaks. In the shaded band $J$ stays quiet in more than half of all studies. Your world is the large dot, and honest instruments sit where the thin lines cross. The way from there to your world is drawn in two steps, first along the band and then across it.

The truth is 1. Make the answer as wrong as you can while $J$ stays quiet. Then add people. Does the band close?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import ncx2

one, two, n = {{one}}, {{two}}, {{people}}
strength = 0.3

def loud(a, b):
    # how often J passes 3.84 when the leaks are a and b
    return ncx2.sf(3.84, 1, n*(a - b)**2/2 + 1e-9)

# J rejects in half of the studies where n*(a - b)**2/2 = 3.84
edge = np.sqrt(2*3.84/n)
x = np.array([-0.35, 0.35])
plt.figure(figsize=(5.2, 4.6))
plt.fill_between(x, x - edge, x + edge, color="C3", alpha=0.3, lw=0,
                 label="J quiet")
plt.axhline(0, color="C3", lw=0.6)
plt.axvline(0, color="C3", lw=0.6)

shared = (one + two)/2
plt.plot([0, shared], [0, shared], color="C2", lw=3,
         label="moves the answer")
plt.plot([shared, one], [shared, two], color="C1", lw=3,
         label="wakes J")
plt.plot(one, two, "o", color="C0", ms=10)
plt.legend()
plt.xlim(-0.35, 0.35)
plt.ylim(-0.35, 0.35)
plt.xlabel("leak of the first instrument")
plt.ylabel("leak of the second instrument")
print(f"shared half  {shared:+.3f}: "
      f"the answer is {1 + shared/strength:.2f}")
print(f"opposed half {(one - two)/2:+.3f}: "
      f"J rejects in {loud(one, two):.0%}")
```

More people make the band thinner. They never close it, because along its middle line there is nothing to hear. The band leaves the picture in two corners, and in both the answer is wrong by the full effect and more.

=== quiz | gmm-overid-06 | How deaf is it?
skills: gmm.j-test
minutes: 4
level: advanced

A model has 5 moments and 2 unknowns. In a very large sample $J = 2.9$ with $p = 0.41$. In how many directions could the beliefs still be wrong without $J$ ever noticing?

- [ ] In none, because the sample is very large. :: A large sample helps only in the directions that J can hear at all.
- [x] In 2, one for each unknown. :: A violation that another value of the unknowns can imitate leaves nothing over.
- [ ] In 3, the degrees of freedom. :: Those are the directions that J does hear.
- [ ] In 5, one for each moment. :: In 3 of the 5 directions a violation would have made J large.
hint: Which violations can be imitated by a different θ?
explain: There are l directions for a violation. The slopes D use k of them, and l − k = 3 are left for J. The two deaf directions are the ones that move the estimate.

=== quiz | gmm-overid-07 | A loud J in forty thousand rows
skills: gmm.efficient-weighting
minutes: 4
level: advanced

A model of work and pay has 8 moments and 3 unknowns. It is fitted to 40,000 people. $J = 31$, $p < 0.001$. Every moment is missed by less than 1 % of its size. What do you do?

- [ ] Reject the model, since p is far below 0.05. :: The misfit is not luck. Whether it matters is another question, and p does not answer it.
- [ ] Ignore J, because in large samples it always rejects. :: It rejects because the model is not exactly true. That is worth knowing, and worth measuring.
- [ ] Drop the moments with the largest leftovers until J is quiet. :: Then the test has chosen the beliefs, and its p-value no longer means anything.
- [x] Show each miss in its own unit. :: Then a reader can judge whether 1 % matters. J divides by the noise, and with 40,000 people a miss of 1 % is loud.
hint: J counts in units of noise. What are the units of your question?
explain: No model of people is exactly true, so enough data reject each one. The size of the misses, moment by moment, is what a reader can judge.

=== truefalse | gmm-overid-08 | Half a million witnesses
skills: gmm.j-test
minutes: 3
level: advanced

Three instruments and one regressor, half a million people, $J = 0.8$, $p = 0.67$. With so many people, the quiet $J$ shows that the estimate must be close to the truth.

answer: false
hint: What if all three leaked in proportion to their strength?
explain: Then each instrument alone would give the same wrong answer, and nothing would be left over, whatever the number of people. Half a million witnesses make it certain that the three agree. If you can argue that at most one of them could leak, the quiet J is strong evidence. The argument has to come from you.

=== multi | gmm-overid-09 | Who made J large?
skills: gmm.efficient-weighting
minutes: 5
level: advanced

$J$ rejects in a model with three instruments for one regressor. Which of these can have done it, each on its own? Mark every one.

- [x] One of the three reaches the outcome on a road of its own. :: This is what the test was made for: one instrument disagrees with the others.
- [x] The three move different people, for whom the effect differs. :: All instruments are honest, and their answers differ all the same.
- [x] The effect flattens out, and each instrument moves another stretch of x. :: A straight line has one slope. Each instrument then reports the slope of its own stretch.
- [x] The data follow each other in time, and Ω ignores it. :: Then the noise is counted as too small, and what is left over looks too large.
- [ ] One of the three is honest and has hardly any first stage. :: Its pull is zero at the true value, as it should be. Weakness is no leak. (A weak instrument that does leak is heard best of all.)
- [ ] All three leak in proportion to their strengths. :: Their wrong answers agree, and J stays as quiet as with honest instruments.
hint: Would the three single answers differ, or look as if they did?
explain: A large J says that the beliefs do not fit together under this model and this noise. It does not say which belief, and not even that a belief about the instruments is to blame.
