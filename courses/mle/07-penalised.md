---
course: mle
module: penalised
title: 7 · The price of complexity
summary: What a test says about one parameter, how much of a good fit is flattery, and what to pay for more.
---

=== read | mle-penalised-three | Three tests, one hill
skills: mle.information, mle.model-comparison
minutes: 9
level: advanced

Somebody says that strikes last 30 days on average. Your [62 strikes](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide) say 42.7. Could 30 still be the truth?

Three people test it. They use the same strikes and the same exponential law. Each arrives at one number and holds it against the same bar of 3.84.

| Test | What it measures | Statistic |
|---|---|---|
| Wald | how far the top stands from 30 | 5.5 |
| likelihood ratio | how much height is lost at 30 | 8.7 |
| score | how steep the hill still is at 30 | 11.0 |

Who made the mistake? Nobody. All three reject the claim, and all three looked at one hill: along the ground, upwards, and down its side. The first number, for instance, is the distance of 12.7 days, counted in standard errors of 5.4 days and squared.

::: statement Three tests of one claim
Take a regular model with one parameter, let its law be right, and let the claim $\theta_0$ lie inside the range. Let $\hat\theta$ be the top of the hill and $n\mathcal{I}(\theta)$ its expected bend at $\theta$. Put

$$
\begin{aligned}
W &= n\mathcal{I}(\hat\theta)\,(\hat\theta-\theta_0)^2, \\
R &= 2\big[\ell(\hat\theta)-\ell(\theta_0)\big], \\
S &= \frac{\ell'(\theta_0)^2}{n\mathcal{I}(\theta_0)} .
\end{aligned}
$$

If the claim is true, each of them follows $\chi^2_1$ in large samples, and the differences between them vanish. If the hill is a parabola and $n\mathcal{I}$ is its bend, the three are equal in every sample.
:::

::: proof One parabola, read three times
Let the hill be a parabola with bend $B$, and let the claim lie $\Delta$ away from the top. There the hill has lost $\tfrac12 B\Delta^2$ in height, and its slope is $B\Delta$. So $W = B\Delta^2$, $R = 2\cdot\tfrac12 B\Delta^2$ and $S = (B\Delta)^2/B$. That is one number under three names. Buse drew the picture in 1982 [@buse1982].

Near its top every smooth hill looks like a parabola. If the claim is true, it lies only some $1/\sqrt n$ away from the top, so the three readings close in on each other. And by [module 2](/lab/maximum-likelihood-numerical-econometrics/#mle-score-information-guide) $\sqrt B\,\Delta$ is nearly a standard normal variable. Its square is nearly $\chi^2_1$.
:::

With $q$ restrictions instead of one, the reference is $\chi^2_q$. Rao gave the score test in 1948 [@rao1948], and econometricians often call it the *Lagrange multiplier* test. The cut of 1.92 in [module 3](/lab/maximum-likelihood-numerical-econometrics/#mle-identification-guide) is the likelihood ratio test turned round. Its interval holds every claim that the test would let pass.

## One claim, three names

The hill of the strikes is no parabola. It falls steeply towards short means and gently towards long ones. So it matters which ruler you lay along the ground. Here is the same claim in other words.

| The claim | Wald | Likelihood ratio | Score |
|---|---|---|---|
| The mean is 30 days. | 5.5 | 8.7 | 11.0 |
| The log of the mean is 3.40. | 7.7 | 8.7 | 11.0 |
| Strikes end at a rate of 0.033 a day. | 11.0 | 8.7 | 11.0 |

A height belongs to a law, and a law does not care what its dial is called. So the best rate is one over the best mean, and the likelihood ratio stays where it was. This is the **invariance** of maximum likelihood. A standard error does not have it. It is a distance on the ruler that you chose (the [delta method](/lab/statistical-foundations-simulation-asymptotics/#foundations-influence-delta) carries it to another), and the Wald test inherits the choice [@gregory1985].

::: example Which of them keeps its promise?
Take ten strikes from an exponential law whose mean really is 30 days. Each test should reject in 5 of 100 such records. The likelihood ratio does so in 5.2, the score test in 4.5. The Wald test in days rejects in 9.6, and nearly always to say that strikes are *shorter*. Its standard error is the average over $\sqrt{10}$, so a low average looks sure of itself. With 62 strikes the three shares are 5.0, 4.9 and 5.8.
:::

It can be much worse. In [module 4](/lab/maximum-likelihood-numerical-econometrics/#mle-optimization-guide) you met a hill on which the likelihood ratio is 9.9 and the Wald statistic 0.000001.

::: pitfall Too many columns for the rows
The bar of 3.84 takes for granted that rows far outnumber parameters. Fit a logit with 30 columns of dice for every 100 rows, and test one of them. Twice the gap comes out about 1.5 times as large as $\chi^2_1$ says, however large the sample [@sur2019]. So the test rejects in 11 of 100 samples and not in 5.
:::

::: practice Which one to ask
- **Likelihood ratio**, when you can fit both models and believe the law. No choice of ruler can bend it.
- **Score**, when only the smaller model is easy. Fit that one, and look at the slope of what you left out.
- **Wald**, when only the average is right, because it takes the [sandwich error](/lab/maximum-likelihood-numerical-econometrics/#mle-inference-comparison-guide) as it is. For the strikes, [counted June by June](/lab/maximum-likelihood-numerical-econometrics/#mle-inference-comparison-worked), that error is 10.1 days. The 5.5 becomes 1.6, and 30 days may be the truth after all. Choose a scale on which the hill is nearly a parabola. For a positive parameter that is often the log.
- If the verdicts differ, draw the hill, and say that they differ.
:::

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import gamma, norm
from scipy.optimize import brentq
y = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
n, q = len(y), y.mean()/30
tests = {"days": lambda q, n: n*(1 - 1/q)**2,
         "log": lambda q, n: n*np.log(q)**2,
         "rate": lambda q, n: n*(q - 1)**2,
         "ratio": lambda q, n: 2*n*(q - 1 - np.log(q))}
got = {k: round(f(q, n), 1) for k, f in tests.items()}
assert got == {"days": 5.5, "log": 7.7, "rate": 11.0, "ratio": 8.7}, got
# the score test, from the slope at 30 and the expected bend there
slope, bend = n*(y.mean() - 30)/30**2, n/30**2
assert round(slope**2/bend, 1) == 11.0
assert round((12.7/5.4)**2, 1) == 5.5 and round(y.mean() - 30, 1) == 12.7
assert round(np.log(30), 2) == 3.40 and round(1/30, 3) == 0.033
def wrong(f, n):
    # how often a true claim is rejected: the average follows a gamma law
    g = lambda q: f(q, n) - 3.8415
    low, high = brentq(g, 1e-6, 1), brentq(g, 1, 1e6)
    below, above = gamma.cdf(low*n, n), gamma.sf(high*n, n)
    return round(100*(below + above), 1), above
for n, told in ((10, (5.2, 4.5, 9.6)), (62, (5.0, 4.9, 5.8))):
    assert tuple(wrong(tests[k], n)[0]
                 for k in ("ratio", "rate", "days")) == told
assert wrong(tests["days"], 10)[1] < 0.0005
assert round((23.4/21300)**2, 6) == 0.000001
# thirty columns of dice for every hundred rows: twice the gap of one
def top(X, a, b):
    old = -np.inf
    while True:
        z = X @ b
        h, p = (a*z - np.logaddexp(0, z)).sum(), 1/(1 + np.exp(-z))
        if h - old < 1e-7:
            return h, b
        old, W = h, (p*(1 - p))[:, None]
        b = b + np.linalg.solve(X.T @ (X*W), X.T @ (a - p))
rng, gaps = np.random.default_rng(7), []
for _ in range(50):
    X, a = rng.normal(size=(200, 60)), rng.integers(0, 2, 200)
    h, b = top(X, a, np.zeros(60))
    for j in range(6):
        o = np.arange(60) != j
        gaps.append(2*(h - top(X[:, o], a, b[o])[0]))
assert 1.2 < np.mean(gaps) < 1.95, np.mean(gaps)
assert round(100*2*norm.sf(np.sqrt(3.8415/1.5))) == 11
# the Wald test once more, with the slopes added up June by June
june = sm.datasets.strikes.load_pandas().data["iprod"].to_numpy()
parts = [(y - y.mean())[june == g].sum() for g in np.unique(june)]
assert len(parts) == 9
assert round((y.mean() - 30)**2/(np.square(parts).sum()/n**2), 1) == 1.6
```

=== interactive | mle-penalised-rulers | One hill, three rulers
skills: mle.information, mle.model-comparison
minutes: 6
level: advanced
param: claim | The claim, as a mean in days | 25 to 75 by 1 | 30
param: ruler | Ruler (1 days, 2 log of days, 3 rate a day) | 1 to 3 by 1 | 1

The hill of the 62 strikes, and the parabola that touches it at its top. The Wald test knows the top and its bend and nothing else, so it reads the parabola at the claim. The likelihood ratio reads the hill, and the score test reads its slope.

At 30 days the Wald test is the mildest of the three. Find a claim for which it is the harshest. Then change the ruler, and watch which numbers move.

```python
import numpy as np
import matplotlib.pyplot as plt

claim, ruler = {{claim}}, int({{ruler}})
# the strikes, and their average
n, mean = 62, 2645/62
# from days to the ruler, and back
there = [lambda m: m, np.log, lambda m: 1/m][ruler - 1]
back = [lambda a: a, np.exp, lambda a: 1/a][ruler - 1]

def height(m):
    # log-likelihood below the top, for a mean of m days
    return n*(1 - mean/m - np.log(m/mean))

top, at = there(mean), there(claim)
error = [mean, 1, 1/mean][ruler - 1]/np.sqrt(n)
wald = ((top - at)/error)**2
print(f"Wald test, from the parabola      {wald:5.1f}")
print(f"likelihood ratio, from the hill   {-2*height(claim):5.1f}")
print(f"score test, from the slope        {n*(mean/claim - 1)**2:5.1f}")

a = np.linspace(there(22), there(85), 400)
plt.figure(figsize=(6, 3.7))
plt.plot(a, height(back(a)), color="C0", label="hill")
plt.plot(a, -0.5*((a - top)/error)**2, color="C3", ls="--",
         label="parabola")
# the slope of the hill at the claim, on this ruler
tilt = n*(mean - claim)/claim**2*[1, claim, -claim**2][ruler - 1]
side = 0.09*abs(a[-1] - a[0])*np.array([-1, 1])
plt.plot(at + side, height(claim) + tilt*side, color="C2", lw=3,
         label="slope at the claim")
plt.plot([at, at], [height(claim), -wald/2], "o", color="C1", ms=7)
plt.plot([at, at], [0, min(height(claim), -wald/2)], color="C1", lw=1)
plt.ylim(-14, 1)
plt.xlabel(["mean length, days", "log of the mean length",
            "rate of ending, a day"][ruler - 1])
plt.ylabel("log-likelihood below the top")
plt.legend()
```

In days the hill is steeper than its parabola on the left and flatter on the right. So the Wald test is too mild towards short means and too harsh towards long ones. At 70 days it says 25.5 where the likelihood ratio says 13.0.

The rate turns the ruler round, and the fault turns with it. On the log ruler hill and parabola lie closest, which is why the log is a good habit. Through all this the other two numbers stand still.

```python check
import numpy as np
def three(claim):
    q = mean/claim
    return [n*(1 - 1/q)**2, n*np.log(q)**2, n*(q - 1)**2,
            2*n*(q - 1 - np.log(q))]
days, logs, rate, ratio = three(30)
assert days < logs < ratio < rate
days, logs, rate, ratio = three(70)
assert round(days, 1) == 25.5 and round(ratio, 1) == 13.0
assert rate < ratio < logs < days
gap = lambda c, k: abs(three(c)[k] - three(c)[3])
assert all(gap(c, 1) < min(gap(c, 0), gap(c, 2)) for c in (25, 30, 60, 75))
```

=== read | mle-penalised-idea | The fit that flatters itself
skills: mle.model-comparison, mle.penalised-likelihood
minutes: 10
level: advanced

A test asks whether a claim can be true. Now ask something else: which model will do better on the next sample?

Take a regression that is already right and add twenty columns of dice. The log-likelihood goes up. It has to: the larger model can copy the smaller one and then do a little better.

How much better, and what do the dice cost when the same coefficients meet a new sample? Here are the averages over 4,000 samples of 200.

| Useless columns added | Gained on your data | Lost on the next |
|---|---|---|
| 1 | 0.5 | 0.5 |
| 5 | 2.5 | 2.5 |
| 10 | 5.0 | 5.0 |
| 20 | 10.0 | 9.9 |

The table is a mirror. Every useless parameter gains half a point of log-likelihood where it was fitted and loses half a point where it is used. So a fit flatters itself by one point for each parameter. That sentence is all of Akaike's criterion [@akaike1974].

::: statement Two criteria
Fit a correct and regular model with $k$ parameters to $n$ independent observations. Let $\ell(\hat\theta)$ be the height it reaches, and $\ell^*(\hat\theta)$ the log-likelihood of the same $\hat\theta$ on a fresh sample of the same size. For large $n$

$$ {#eq:mirror}
\E\big[\ell(\hat\theta)\big] - \E\big[\ell^*(\hat\theta)\big] \approx k .
$$

So $\ell(\hat\theta) - k$ estimates the fit to come. Times −2, this is the **AIC**, $-2\,\ell(\hat\theta) + 2k$.

Ask another question: how probable are these data under the model, averaged over a smooth prior that does not rule out the truth? Minus twice the logarithm of that probability is the **BIC**, $-2\,\ell(\hat\theta) + k\log n$, up to terms that stop growing with $n$. Smaller is better in both.
:::

::: proof The mirror, then an integral
Let $\theta_0$ be the truth and $\mathcal{I}$ the information in one observation. Put $D = n(\hat\theta-\theta_0)'\mathcal{I}(\hat\theta-\theta_0)$. Since $\sqrt{n}(\hat\theta-\theta_0)$ is nearly $\N(0, \mathcal{I}^{-1})$, $D$ is nearly $\chi^2$ with $k$ degrees of freedom, and its mean is $k$.

*On your data.* The slope is zero at $\hat\theta$, so $\ell(\theta_0) \approx \ell(\hat\theta) - \tfrac12 D$. The estimate stands $k/2$ above the truth on average.

*On the next sample.* Expand around the truth. The slope there has mean zero and knows nothing of $\hat\theta$, so on average $\ell^*(\hat\theta) \approx \ell^*(\theta_0) - \tfrac12 D$. The estimate stands $k/2$ below. The truth has the same expected height in both samples. Add the halves and you have [eq:mirror].

*The integral.* Near its top $\ell(\theta) \approx \ell(\hat\theta) - \tfrac{n}{2}(\theta-\hat\theta)'\mathcal{I}(\theta-\hat\theta)$. With a prior density $g$ the average probability of the data is

$$
\int e^{\ell(\theta)}g(\theta)\,d\theta \approx e^{\ell(\hat\theta)}\,g(\hat\theta)\,\Big(\frac{2\pi}{n}\Big)^{k/2}\abs{\mathcal{I}}^{-1/2}.
$$

Its logarithm is $\ell(\hat\theta) - \tfrac{k}{2}\log n$ plus terms that do not grow. Schwarz gave the argument in 1978 [@schwarz1978].
:::

## Two purposes, two winners

Let one more parameter be useless. AIC keeps it when it gains more than one point, which happens with chance 15.7 %, whether you have a hundred observations or a million. BIC asks for $\tfrac12\log n$ points. Its chance is 3.2 % with 100 observations, 0.9 % with 1,000, and it goes on falling. With a hundred observations or more, the likelihood ratio test at 5 % stands between the two: it asks for 1.92.

Then BIC is the better one? Look at two worlds, each with 200 observations and 20 candidates.

| | Kept | Useless among them | Points lost on the next sample |
|---|---|---|---|
| **Three matter, the rest do not** | | | |
| AIC | 5.7 | 2.7 | 6.4 |
| BIC | 3.4 | 0.4 | 2.9 |
| No choice: all stay | 20 | 17 | 10.0 |
| **All twenty matter a little** | | | |
| AIC | 13.0 | 0 | 16.5 |
| BIC | 6.2 | 0 | 27.3 |
| No choice: all stay | 20 | 0 | 10.0 |

In the first world BIC predicts best, and in 69 of 100 samples it keeps exactly the true three. In the second it throws away what it cannot prove, and pays for it. No rule has both gifts. Yang proved that a criterion which always finds the true model in the end pays with a larger worst-case error of the regression [@yang2005].

In the second world it is best not to choose at all. And 10 points are not the least: [shrink all twenty](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) by a quarter, and 7.6 are lost.

::: practice Name the purpose first
- To predict, take AIC or [cross-validation](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink). To find a small true model that you believe is on your list, take BIC.
- One useless parameter moves AIC by 1.4 from sample to sample. Do not make a story of a difference of 1.
- $k$ counts the parameters you fitted, not the ones you tried. If you searched, the flattery is larger, and the lesson on [the search](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-after) measures it.
:::

```python check
import numpy as np
from scipy.stats import chi2
rng = np.random.default_rng(1)
n = 200
for k, told in ((1, 0.5), (5, 2.5), (10, 5.0), (20, 10.0)):
    Q = np.linalg.qr(rng.normal(size=(n, k)))[0]
    mine, next_one = rng.normal(size=(2, 4000, n))
    fit = (mine @ Q) @ Q.T
    gain = ((mine**2).sum(1) - ((mine - fit)**2).sum(1)).mean()/2
    lost = (((next_one - fit)**2).sum(1) - (next_one**2).sum(1)).mean()/2
    assert abs(gain - told) < 0.12 and abs(lost - told) < 0.25, (k, gain, lost)
assert round(chi2.sf(2, 1), 3) == 0.157
assert round(chi2.sf(np.log(100), 1), 3) == 0.032
assert round(chi2.sf(np.log(1000), 1), 3) == 0.009
assert round(np.sqrt(2), 1) == 1.4
few, many = np.r_[np.full(3, 5.0), np.zeros(17)], np.full(20, 1.8)
for truth, told in ((few, [(5.7, 6.4), (3.4, 2.9)]),
                    (many, [(13.0, 16.5), (6.2, 27.3)])):
    z = truth + rng.normal(size=(40000, 20))
    assert abs(((z - truth)**2).sum(1).mean()/2 - 10) < 0.1
    if truth is few:
        found = ((z**2 > np.log(200)) == (truth > 0)).all(1).mean()
        assert abs(found - 0.69) < 0.01, found
    for cut, (kept, points) in zip((2, np.log(200)), told):
        keep = z**2 > cut
        loss = ((np.where(keep, z, 0) - truth)**2).sum(1).mean()/2
        assert abs(keep.sum(1).mean() - kept) < 0.08, keep.sum(1).mean()
        assert abs(loss - points) < 0.15, loss
size, noise = many @ many, 20               # the best ridge, from its formula
assert round(size*noise/(size + noise)/2, 1) == 7.6
assert round(noise/(size + noise), 2) == 0.24
```

=== interactive | mle-penalised-dial | Trust every coefficient a little less
skills: mle.penalised-likelihood
minutes: 7
level: advanced
param: lam | Penalty λ | 0 to 0.6 by 0.02 | 0
param: mix | From ridge (0) to lasso (1) | 0 to 1 by 0.25 | 1
param: n | Observations n | 70 to 300 by 10 | 70

Sixty candidates for one outcome. Three matter and 57 are dice. The bars are your estimates. A cross marks the truth of the three that matter, and every bar without a cross should be zero.

A penalty pulls every bar towards zero. The next lesson explains its two forms, ridge and lasso. Start without one and compare the two errors in the output. Then raise λ slowly. One of the errors only grows. Where does the other one turn? Go on until only the true three are left, and compare again.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(109)
lam, mix, n = {{lam}}, {{mix}}, int({{n}})
truth = np.zeros(60)
truth[[9, 29, 49]] = 1, -0.7, 0.5
X = rng.normal(size=(n, 60))
y = X @ truth + rng.normal(size=n)

# minimise half the mean squared error plus
# lam*(mix*sum of |b| + (1 - mix)*half the sum of b squared)
G, c = X.T @ X/n, X.T @ y/n
h = 1/(np.linalg.eigvalsh(G)[-1] + lam*(1 - mix))
b = v = np.linalg.lstsq(X, y, rcond=None)[0]
for k in range(500 if lam else 0):
    p = v - h*(G @ v - c + lam*(1 - mix)*v)
    new = np.sign(p)*np.maximum(abs(p) - h*lam*mix, 0)
    v, b = new + k/(k + 3)*(new - b), new

inside = np.mean((y - X @ b)**2)
# for a new person the error is known exactly
fresh = 1 + ((b - truth)**2).sum()
print(f"mean squared error on your own data {inside:.2f}")
print(f"on fresh data {fresh:.2f}   (who knows the truth gets 1.00)")
print(f"coefficients that are not zero: {(b != 0).sum()} of 60")

where, real = np.arange(1, 61), truth != 0
plt.figure(figsize=(6, 3.7))
plt.bar(where[~real], b[~real], color="C2")
plt.bar(where[real], b[real], color="C1")
plt.plot(where[real], truth[real], "x", color="C3", ms=9)
plt.axhline(0, color="C3", lw=0.8)
plt.xlabel("candidate")
plt.ylabel("coefficient")
```

Without a penalty, 60 coefficients explain 70 people almost perfectly and fail with the next one. The lasso predicts best at a penalty of 0.16, with an error of 1.20. It has kept eleven candidates: the three, and eight dice.

At 0.44 the three stand alone, and the error is back at 1.48. A penalty that is strong enough to remove the dice takes too much from the three as well. So the best penalty for predicting is too weak for finding, and in large samples that stays so [@meinshausen2006].

```python check
def errors(lam, mix, n):
    rng = np.random.default_rng(109)
    X = rng.normal(size=(n, 60))
    y = X @ truth + rng.normal(size=n)
    G, c = X.T @ X/n, X.T @ y/n
    h = 1/(np.linalg.eigvalsh(G)[-1] + lam*(1 - mix))
    b = v = np.linalg.lstsq(X, y, rcond=None)[0]
    for k in range(500 if lam else 0):
        p = v - h*(G @ v - c + lam*(1 - mix)*v)
        new = np.sign(p)*np.maximum(abs(p) - h*lam*mix, 0)
        v, b = new + k/(k + 3)*(new - b), new
    return 1 + ((b - truth)**2).sum(), (b != 0).sum(), b
path = {k: errors(k/50, 1, 70) for k in range(4, 24)}
assert min(path, key=lambda k: path[k][0]) == 8
error, kept, b = path[8]                     # a penalty of 0.16
assert round(error, 2) == 1.20 and kept == 11 and (b[real] != 0).all()
alone = [k for k in path if path[k][1] == 3 and (path[k][2][real] != 0).all()]
assert alone[0] == 22 and round(path[22][0], 2) == 1.48, alone
assert errors(0, 1, 70)[0] > 5
```

=== read | mle-penalised-shrink | A little bias, bought cheaply
skills: mle.penalised-likelihood
minutes: 11
level: advanced
figure: mle-hands/penalised

Least squares is unbiased. Average it over many samples and every coefficient is right. But you have one sample, and in that sample all sixty miss at once. With 100 observations and 60 columns, the squared error on fresh data is 2.5 times what the truth would give.

You could drop columns. That is a hard choice made on thin evidence. The other way keeps them all and believes each a little less.

::: statement What a penalty does
Choose $\beta$ to make $\tfrac12\norm{y - X\beta}^2 + \lambda P(\beta)$ small: half the sum of the squared misses, plus a price. **Ridge** takes $P = \tfrac12\sum_j \beta_j^2$, the **lasso** takes $P = \sum_j \abs{\beta_j}$. Let the $k$ columns of $X$ be orthonormal, and let $b$ be the least-squares estimate. Then ridge gives $\hat\beta_j = b_j/(1+\lambda)$ for each coefficient, and the lasso gives

$$
\hat\beta_j = \sign(b_j)\max\big(\abs{b_j} - \lambda,\, 0\big).
$$

Let the errors be uncorrelated, with mean zero and variance $\sigma^2$, and let $\beta \ne 0$. Then ridge has a smaller expected squared error than least squares for every $0 < \lambda \le 2k\sigma^2/\norm{\beta}^2$, and the smallest at $\lambda = k\sigma^2/\norm{\beta}^2$.
:::

Ridge divides, the lasso subtracts. So ridge makes every coefficient smaller and none zero. The lasso takes the same amount from each, and the faint ones arrive at zero exactly. One makes a model safer. The other also makes it shorter. A mix of the two is called the *elastic net*, and you met it in the middle of the dial. (The dial, like most software, first divides the squares by $n$. Its λ is this one over $n$.)

::: proof Both formulas, and why the first step is free
With orthonormal columns $\norm{y - X\beta}^2 = \norm{y - Xb}^2 + \sum_j (b_j - \beta_j)^2$. Each coefficient can be chosen alone.

*Ridge.* The slope of $\tfrac12(b-\beta)^2 + \tfrac12\lambda\beta^2$ is $-(b-\beta) + \lambda\beta$. It is zero at $\beta = b/(1+\lambda)$.

*Lasso.* For $\beta > 0$ the slope of $\tfrac12(b-\beta)^2 + \lambda\abs{\beta}$ is $-(b-\beta) + \lambda$, zero at $\beta = b - \lambda$. That point is positive only if $b > \lambda$. For $\beta < 0$ the mirror image holds. If $\abs{b} \le \lambda$, the function falls towards zero from both sides, and the best value is the corner.

*The free step.* Write $c = 1/(1+\lambda)$. Ridge is $cb$, and each $b_j$ has mean $\beta_j$ and variance $\sigma^2$. The expected squared error is

$$
R(c) = (1-c)^2\norm{\beta}^2 + c^2 k\sigma^2 .
$$

At $c = 1$ the bias term is flat and the noise term is falling. The first step towards zero costs nothing and gains something. The minimum is at $c = \norm{\beta}^2/(\norm{\beta}^2 + k\sigma^2)$, which is $\lambda = k\sigma^2/\norm{\beta}^2$. And $R(c) < R(1)$ whenever $(1-c)\norm{\beta}^2 < (1+c)k\sigma^2$, that is $\lambda\norm{\beta}^2 < (2+\lambda)k\sigma^2$.
:::

Hoerl and Kennard proposed ridge regression in 1970 [@hoerl1970], and Tibshirani the lasso in 1996 [@tibshirani1996]. The best λ depends on the truth, which you do not have. So who chooses it?

## Let unseen data choose

Not the data that made the fit. They always vote for no penalty. So hide a part of them. Cut the sample into ten parts, fit on nine, predict the tenth, and take turns. The λ with the smallest hidden error wins. This is **cross-validation** [@stone1974]. Hide single observations, fit by maximum likelihood and score by the log-likelihood: then it chooses the same model as AIC in large samples [@stone1977].

::: pitfall The part that was not hidden
A hundred people, 1,000 columns of dice. Take the ten columns most correlated with the outcome, then cross-validate a regression on them. The reported R² is 0.35 on average, and the truth is that nothing is there. The ten were chosen by people in every part, the hidden one included. Choose them anew inside each fold and the R² is −0.37.

**Everything that has looked at the outcome belongs inside the folds.**
:::

::: practice With a penalty in hand
- Bring the columns to one scale first, and leave the constant out of the penalty.
- For a short list, take the strongest penalty whose hidden error is within one standard error of the smallest. It keeps far fewer columns and predicts a little worse.
- If the rows are ordered in time, hide blocks, or go forward only: [rolling evaluation](/lab/univariate-time-series-forecasting/#forecast-evaluation-guide).
- Report the hidden error as a rough number. It estimates the average error of models fitted to samples like yours, not the error of your own model. The usual interval around it can be far too short [@bates2024].
:::

## Is the world sparse?

The lasso returns a short list, and a short list looks like a discovery. In 2021 Giannone, Lenza and Primiceri compared short and long models on economic data from macro, micro and finance. The evidence typically did not settle on one short model. It spread over many, and these often held many predictors [@giannone2021]. So read a zero as "not needed at this penalty" and not as "no effect".

A prior belief that coefficients are small leads to ridge from another side: see the [Bayesian course](/lab/bayesian-econometrics/#bayes-regression-idea).

```python check
import numpy as np
rng = np.random.default_rng(6)
assert round(1 + 60/39, 1) == 2.5
truth = np.zeros(60)
truth[[9, 29, 49]] = 1, -0.7, 0.5
out = []
for _ in range(400):
    X = rng.normal(size=(100, 60))
    y = X @ truth + rng.normal(size=100)
    b = np.linalg.lstsq(X, y, rcond=None)[0]
    out.append(1 + ((b - truth)**2).sum())
assert abs(np.mean(out) - 2.54) < 0.08, np.mean(out)

def ten_best(X, y):
    r = (X - X.mean(0)).T @ (y - y.mean())/X.std(0)
    return np.argsort(-abs(r))[:10]
def hidden_r2(X, y, inside):
    n, err, all_of_it = len(y), 0.0, ten_best(X, y)
    for part in np.array_split(rng.permutation(n), 10):
        keep = np.setdiff1d(np.arange(n), part)
        j = ten_best(X[keep], y[keep]) if inside else all_of_it
        Z = np.column_stack([np.ones(len(keep)), X[keep][:, j]])
        b = np.linalg.lstsq(Z, y[keep], rcond=None)[0]
        err += ((y[part] - b[0] - X[part][:, j] @ b[1:])**2).sum()
    return 1 - err/((y - y.mean())**2).sum()
S = []
for _ in range(120):
    X, y = rng.normal(size=(100, 1000)), rng.normal(size=100)
    S.append((hidden_r2(X, y, False), hidden_r2(X, y, True)))
S = np.mean(S, 0)
assert abs(S[0] - 0.35) < 0.03 and abs(S[1] + 0.37) < 0.06, S
```

=== code | mle-penalised-unemployment | Sixty-six ways to predict unemployment
skills: mle.penalised-likelihood
minutes: 12
level: advanced

Eleven American series and their last six quarters make 66 predictors for the next change in unemployment. The first 136 quarters may choose anything they like. The last 60, from the end of 1994 on, are opened once, when all is chosen.

Three forecasters compete: least squares on all 66, a lasso, and one single number, the change in unemployment last quarter. Rank them before you run it.

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
names = ["realgdp", "realcons", "realinv", "realgovt", "realdpi",
         "cpi", "m1", "pop"]
D = 100*np.log(d[names]).diff()
D["tbilrate"], D["unemp"] = d["tbilrate"].diff(), d["unemp"].diff()
D["realint"] = d["realint"]
L = pd.concat({lag: D.shift(lag) for lag in range(1, 7)}, axis=1)
ok = L.notna().all(axis=1)
X, y = L[ok].to_numpy(), D["unemp"][ok].to_numpy()
early, late = np.arange(136), np.arange(136, 196)

def lasso(X, y, lams, steps=150):
    # every penalty at once: a step downhill, then the threshold
    mu, sd = X.mean(0), X.std(0)
    Z = (X - mu)/sd
    G, c = Z.T @ Z/len(y), Z.T @ (y - y.mean())/len(y)
    h = 1/np.linalg.eigvalsh(G)[-1]
    B = V = np.zeros((X.shape[1], len(lams)))
    for k in range(steps):
        P = V - h*(G @ V - c[:, None])
        new = np.sign(P)*np.maximum(abs(P) - h*lams, 0)
        V, B = new + k/(k + 3)*(new - B), new
    return y.mean() - mu/sd @ B, B/sd[:, None]

# eight blocks of neighbouring quarters take turns to be hidden
lams, hidden = np.geomspace(0.25, 0.004, 20), []
for block in np.array_split(early, 8):
    seen = np.setdiff1d(early, block)
    a, B = lasso(X[seen], y[seen], lams)
    hidden.append(((y[block][:, None] - a - X[block] @ B)**2).mean(0))
loss, se = np.mean(hidden, 0), np.std(hidden, 0, ddof=1)/np.sqrt(8)
low = loss.argmin()
# the strongest penalty within one error of the lowest loss
pick = np.argmax(loss <= loss[low] + se[low])

def r2(rows, forecast):
    base = np.mean((y[rows] - y[early].mean())**2)
    return 1 - np.mean((y[rows] - forecast)**2)/base

def least_squares(columns):
    Z = np.column_stack([np.ones(len(y)), X[:, columns]])
    return Z @ np.linalg.lstsq(Z[early], y[early], rcond=None)[0]

a, B = lasso(X[early], y[early], lams)
kept = np.nonzero(B[:, pick])[0]
last_change = [i for i, c in enumerate(L.columns) if c == (1, "unemp")]
forecasts = {"all 66, least squares": least_squares(range(66)),
             f"lasso, {len(kept)} kept": a[pick] + X @ B[:, pick],
             "last change alone": least_squares(last_change)}
# the last sixty quarters, and those of them before 2008
spans = early, late, late[:53]
print("R2 on                   1960-94  1994-2009  1994-2007")
for name, f in forecasts.items():
    now, then, calm = (r2(rows, f[rows]) for rows in spans)
    print(f"{name:24s}{now:7.2f}{then:11.2f}{calm:11.2f}")
for lag, name in (L.columns[i] for i in kept):
    print(f"the lasso kept {name}, {lag} quarter(s) back")

inside = ((y[early][:, None] - a - X[early] @ B)**2).mean(0)
plt.figure(figsize=(6, 3.7))
plt.fill_between(lams, loss - se, loss + se, color="C1", alpha=0.2)
plt.plot(lams, loss, color="C1", label="hidden blocks")
plt.plot(lams, inside, color="C0", label="own data")
plt.axvline(lams[pick], color="C3", ls=":")
plt.xscale("log")
plt.xlabel("penalty λ")
plt.ylabel("mean squared error")
plt.legend()
```

All 66 together explain 78 % of the past and do worse than a plain average afterwards. The lasso rescues the forecast with three predictors. And one number keeps up with it. The change in unemployment tends to go on, and whoever knew that needed no search.

Is the single number better? Over the sixty quarters, yes. But read the last column. Until 2007 the lasso is a little ahead, and the single number wins only in the recession that followed. Whether one forecast truly beats another is [a test of its own](/lab/univariate-time-series-forecasting/#forecast-comparison-idea).

A penalty is insurance for those who cannot say which of 66 columns matters. It is no substitute for knowing.

```python check
got = {k: (round(r2(early, f[early]), 2), round(r2(late, f[late]), 2))
       for k, f in forecasts.items()}
assert got["all 66, least squares"] == (0.78, -0.47), got
assert got["last change alone"] == (0.43, 0.57), got
assert len(kept) == 3 and abs(got["lasso, 3 kept"][1] - 0.45) < 0.02, got
calm = {k: r2(late[:53], f[late[:53]]) for k, f in forecasts.items()}
assert round(calm["last change alone"], 2) == 0.19, calm
assert abs(calm["lasso, 3 kept"] - 0.24) < 0.02, calm
when = (d["year"] + (d["quarter"] - 1)/4)[ok].to_numpy()
assert (when[0], when[136], when[late[53]]) == (1960.75, 1994.75, 2008.0)
```

=== codechallenge | mle-penalised-leaveone | Leave everyone out without refitting
skills: mle.penalised-likelihood
minutes: 12
level: advanced

Leaving out one person at a time takes a hundred fits for a hundred people. For ridge it takes one. Write the fitted values as $\hat y = Hy$ with $H = X(X'X + \lambda I)^{-1}X'$, and let $h_i$ be the diagonal of $H$. Then the error for person $i$, predicted without person $i$, is

$$
\frac{y_i - \hat y_i}{1 - h_i}.
$$

::: proof Why one fit is enough
Fit without person $i$ and predict that person: call the prediction $p_i$. Now put $p_i$ in the place of $y_i$ and fit all of them. The same coefficients win again. They were best for the others and the penalty, and at person $i$ they make no error at all.

So $p_i$ is also the fitted value in the altered data. Only one outcome changed, from $y_i$ to $p_i$, so $p_i = \hat y_i - h_i y_i + h_i p_i$. Take both sides from $y_i$ and solve for $y_i - p_i$.
:::

Write `left_out_error`, the mean of the squared left-out errors. Then let it choose λ for the sixty candidates of the dial.

```python starter
import numpy as np

rng = np.random.default_rng(109)
truth = np.zeros(60)
truth[[9, 29, 49]] = 1, -0.7, 0.5
X = rng.normal(size=(100, 60))
y = X @ truth + rng.normal(size=100)
lams = [0, 1, 3, 10, 30, 100, 300]

def left_out_error(lam):
    H = ...  # turns y into fitted values
    e = ...  # ordinary residuals
    return ...  # mean of the squared left-out errors

errors = [left_out_error(lam) for lam in lams]
best = lams[int(np.argmin(errors))]
```

```python tests
slow = []
for i in range(100):
    keep = np.arange(100) != i
    A = X[keep].T @ X[keep] + 30*np.eye(60)
    slow.append(y[i] - X[i] @ np.linalg.solve(A, X[keep].T @ y[keep]))
slow = np.mean(np.square(slow))
got = left_out_error(30)
assert np.isclose(got, slow), f"a hundred refits give {slow:.3f}"
assert len(errors) == 7 and best == lams[int(np.argmin(errors))]
print("  λ   own data  left out  fresh data")
for lam, out in zip(lams, errors):
    b = np.linalg.solve(X.T @ X + lam*np.eye(60), X.T @ y)
    own, fresh = np.mean((y - X @ b)**2), 1 + ((b - truth)**2).sum()
    print(f"{lam:4d}{own:9.2f}{out:10.2f}{fresh:11.2f}")
print(f"One fit gave what a hundred would, and chose λ = {best}.")
```

```python solution
import numpy as np

rng = np.random.default_rng(109)
truth = np.zeros(60)
truth[[9, 29, 49]] = 1, -0.7, 0.5
X = rng.normal(size=(100, 60))
y = X @ truth + rng.normal(size=100)
lams = [0, 1, 3, 10, 30, 100, 300]

def left_out_error(lam):
    H = X @ np.linalg.solve(X.T @ X + lam*np.eye(60), X.T)
    e = y - H @ y
    return np.mean((e/(1 - np.diag(H)))**2)

errors = [left_out_error(lam) for lam in lams]
best = lams[int(np.argmin(errors))]
```

hint: `np.linalg.solve(A, X.T)` gives the inverse of A times X'. Here A is `X.T @ X + lam*np.eye(60)`.
hint: The residuals are `y - H @ y`, and the diagonal of H is `np.diag(H)`.
hint: Divide each residual by one minus its diagonal entry, square, and take the mean.
success: Your own data voted for no penalty at all. The left-out errors chose the λ that is also best on fresh data.

=== read | mle-penalised-after | The t statistic after the search
skills: mle.post-selection
minutes: 9
level: advanced

A team tries sixty traits of its customers and keeps the one that predicts spending best. "Its t statistic is 2.6, p = 0.01." How impressed should you be?

Not at all. Give sixty columns of dice to the same search, and in nearly half of all studies the winner has a t of 2.6 or more. A t statistic was made for a variable that was named before the data were seen. This one was picked because its t was large.

| Useless candidates searched | Chance that the best passes 1.96 | An honest 5 % bar for the best |
|---|---|---|
| 1 | 5 % | 1.96 |
| 5 | 23 % | 2.57 |
| 20 | 64 % | 3.02 |
| 60 | 95 % | 3.33 |

If you judge all sixty and not only the best, you need the tools for [many tests](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many).

Freedman made the point in 1983 with a regression of noise on noise. He dropped the variables with small t statistics and fitted again. The R² stayed high and the F of the whole equation became highly significant [@freedman1983].

::: statement The best of m, and a clean second look
**The best of $m$.** If none of $m$ candidates matters and their t statistics are independent standard normals, the largest exceeds $c$ in absolute value with chance $1 - \big(2\Phi(c) - 1\big)^m$.

**A clean second look.** Split independent observations into two parts. Choose a variable by any rule that looks only at the first. Given that choice, its t statistic in the second part has the law it would have had if nobody had searched.
:::

::: proof Both in a few lines
*The best of $m$.* One statistic stays within $\pm c$ with chance $2\Phi(c)-1$. All $m$ do so with that chance to the power $m$, because they are independent. The largest exceeds $c$ in all other cases.

*The second look.* Fix the first part. The choice is then one fixed variable. The second part is independent of the first, so fixing the first does not change its law. The t statistic of a fixed variable has its usual law.
:::

## What can be done

**Name it first.** A variable chosen by theory, before the data, needs no correction.

**Split.** Search in one half and test in the other. This is always right and costs half the data, and another split can give another winner.

**Widen.** Berk and co-authors make the intervals wide enough to survive any way of choosing [@berk2013]. They are safe, and long.

**Condition.** Lee and co-authors work out the exact law of an estimate, given that the lasso chose these very variables [@lee2016].

**Ask about one effect.** If the search was only for controls around one treatment, select twice, once for the outcome and once for the treatment. That is the start of [causal machine learning](/lab/causal-machine-learning/#causalml-selection-twice).

What decides between them is the question. Widening and conditioning speak about the model you ended with. The last way speaks about an effect that you had in mind from the beginning.

::: pitfall "BIC finds the truth in the end, so its t statistics are fine"
Leeb and Pötscher call this a myth [@leeb2005]. At every sample size some effects are just too small to be found reliably. Sometimes the variable stays, sometimes it goes, and the estimates of everything else jump with it. The usual standard error describes neither case.
:::

::: practice The sentence to write
Say how many candidates were searched and how. Then give the evidence from data outside the search: "We searched sixty traits. The best has t = 2.6. The best of sixty useless traits shows as much in nearly half of all studies. On customers outside the search its t is 0.4."
:::

```python check
import numpy as np
from scipy.stats import norm
told = {1: (5, 1.96), 5: (23, 2.57), 20: (64, 3.02), 60: (95, 3.33)}
for m, (chance, bar) in told.items():
    assert round(100*(1 - 0.95**m)) == chance
    assert round(norm.ppf((1 + 0.95**(1/m))/2), 2) == bar
rng = np.random.default_rng(3)
best = []
for _ in range(3000):
    X, y = rng.normal(size=(100, 60)), rng.normal(size=100)
    X, y = X - X.mean(0), y - y.mean()
    r = X.T @ y/np.sqrt((X**2).sum(0)*(y @ y))
    best.append(abs(r*np.sqrt(98/(1 - r**2))).max())
assert abs(np.mean(np.array(best) > 2.6) - 0.47) < 0.03
```

=== code | mle-penalised-dice | Sixty columns of dice
skills: mle.post-selection
minutes: 8
level: advanced

A thousand studies of nothing. Each has a hundred people, an outcome and sixty traits, all of them dice. Each study searches its first fifty people for the best trait. Then it tests that same trait on the other fifty.

What share of the winners do you expect to be "significant" in each half?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(12)
studies, half, m = 1000, 50, 60

def t_of_each(x, y):
    # the t statistic of every trait, one trait at a time
    x = x - x.mean(1, keepdims=True)
    y = y - y.mean(1, keepdims=True)
    r = np.einsum("sij,si->sj", x, y)
    r /= np.sqrt((x**2).sum(1)*(y**2).sum(1, keepdims=True))
    return r*np.sqrt((half - 2)/(1 - r**2))

x1, x2 = rng.normal(size=(2, studies, half, m))
y1, y2 = rng.normal(size=(2, studies, half))
search, study = t_of_each(x1, y1), np.arange(studies)
best = abs(search).argmax(1)
winner = search[study, best]
again = t_of_each(x2, y2)[study, best]

# the 5 % bar with 48 degrees of freedom
bar = 2.01
print(f"significant where it was found:  {np.mean(abs(winner) > bar):.0%}")
print(f"significant in the other half:   {np.mean(abs(again) > bar):.0%}")

bins = np.linspace(0, 5, 51)
plt.figure(figsize=(6, 3.7))
plt.hist(abs(winner), bins, color="C2", alpha=0.8,
         label="where it was found")
plt.hist(abs(again), bins, color="C1", alpha=0.6,
         label="in the other half")
plt.axvline(bar, color="C3", ls=":")
plt.xlabel("size of the winner's t statistic")
plt.ylabel("studies")
plt.legend()
```

The winners look wonderful in the half that chose them and ordinary in the half that did not. Nothing about the winning trait changed between the two. Only the question did: "which is largest?" has a different answer from "is this one large?"

```python check
assert np.mean(abs(winner) > bar) > 0.92
assert 0.03 < np.mean(abs(again) > bar) < 0.07
```

=== quiz | mle-penalised-purpose | Twelve faint predictors
skills: mle.model-comparison, mle.penalised-likelihood
minutes: 4
level: advanced

You forecast the sales of 200 shops. Theory offers twelve predictors, and it says that each matters a little. Two regressions are printed. Which of them do you use?

| Model | Parameters | Log-likelihood | AIC | BIC |
|---|---|---|---|---|
| The three strongest | 4 | −310.0 | 628.0 | 641.2 |
| All twelve | 13 | −298.0 | 622.0 | 664.9 |

- [ ] The small one: BIC finds the true model in the end. :: Only a true model that is on the list. Here the theory says that all twelve belong to it.
- [ ] The small one, as most of the other nine have a t below 2. :: Each may look faint alone. Together they bring 12 points, and nine useless ones would bring 4.5.
- [x] The large one: AIC looks at the next shops. :: The nine gain 12 points and cost 9. You want a forecast, and nobody expects a short truth here.
- [ ] Neither, as the larger model is always the higher one. :: It is, and both criteria charge it for that.
hint: Say first what the model is for.
explain: BIC asks which model is true, AIC which one will do better next time. With many faint effects the two part. A penalty on all twelve is worth a try as well.

```python check
import numpy as np
for k, height, aic, bic in ((4, -310.0, 628.0, 641.2),
                            (13, -298.0, 622.0, 664.9)):
    assert -2*height + 2*k == aic
    assert round(-2*height + k*np.log(200), 1) == bic
```

=== multi | mle-penalised-zero | What a zero says
skills: mle.penalised-likelihood, mle.post-selection
minutes: 4
level: advanced

A lasso with a well-chosen penalty keeps three of 66 predictors of unemployment. The growth of output gets a zero. Which of these may you say? Choose every one that holds.

- [ ] Output growth has no effect on unemployment. :: A zero says that it was not worth its price beside the others, in this sample.
- [x] At this penalty, output growth adds less than it costs, given the three. :: That is what a zero means, and all it means.
- [x] Another sample might well bring in output growth, or drop one of the three. :: Predictors that move together can stand in for each other.
- [ ] The three coefficients are unbiased, now that the noise is gone. :: The lasso takes the same amount from every survivor.
- [ ] The three are significant at 5 %. :: They were chosen for being large, so the usual bar does not apply.
hint: The lasso answers a question about prediction at a price.
explain: Selection by a penalty is a statement about usefulness in one sample. It is silent about effects, and its survivors are too small and were chosen by luck as well as merit.

=== case | mle-penalised-traits | Four traits out of fifty
skills: mle.post-selection
minutes: 8
level: advanced

A bank tried fifty traits of 300 customers to explain how much they borrow. The analysts kept the four with the largest t statistics and wrote: "Three of the four are significant at 5 %."

| Trait kept | t statistic |
|---|---|
| Visits a month | 3.7 |
| Years at this address | −2.9 |
| Distance to the branch | −2.8 |
| Age of the account | −1.8 |

step: What do you doubt first?
- [x] The bar of 1.96. :: These four were picked for being large. If all fifty were useless, the best would still pass 1.96 in 92 % of samples.
- [ ] The sample: 300 customers cannot support fifty traits. :: They can, if nobody claims more than the search allows.
- [ ] The signs, as distance should have no effect. :: A surprising sign is a reason to look, but the search explains it already.
explain: An honest 5 % bar for the best of fifty is 3.28. Only the first trait passes it.

step: The file holds 300 more customers that nobody has looked at. What do you do with them?
- [ ] Add them to the sample and search the fifty traits again. :: The search becomes better, and the t statistics stay as flattering as before.
- [ ] Search them separately and keep whatever is found twice. :: Better than nothing, but you still cannot say how large an effect is.
- [x] Fit the same four traits to them, and report those t statistics. :: The choice did not see these customers, so the usual bar holds again.
explain: Fresh data are worth most when the question is already fixed. Use them once, for the four.

step: On the new customers the four t statistics are 2.9, −0.1, 0.0 and −0.3. What do you write?
- [x] Visits hold up outside the search, and the other three do not. :: One finding, tested once, on data that did not choose it.
- [ ] On all 600 customers together, the first three traits are significant. :: The first 300 chose the traits, so mixing them in brings the flattery back.
- [ ] Not a word, as only one trait in four survived. :: One that survives a clean test is more than the bank had before.
explain: These numbers were simulated: visits matter and the other 49 traits are dice. The first table could not tell you which of the four was real. The second could.

```python check
import numpy as np
from scipy.stats import norm
assert round(100*(1 - 0.95**50)) == 92
assert round(norm.ppf((1 + 0.95**(1/50))/2), 2) == 3.28
rng = np.random.default_rng(11)
X = rng.normal(size=(600, 50))
y = 0.18*X[:, 6] + rng.normal(size=600)
def t_of(X, y):
    Z = np.column_stack([np.ones(len(y)), X])
    b = np.linalg.lstsq(Z, y, rcond=None)[0]
    e = y - Z @ b
    s2 = e @ e/(len(y) - Z.shape[1])
    return (b/np.sqrt(s2*np.diag(np.linalg.inv(Z.T @ Z))))[1:]
first = np.array([t_of(X[:300, [j]], y[:300])[0] for j in range(50)])
four = np.argsort(-abs(first))[:4]
assert four[0] == 6
assert t_of(X[:300][:, four], y[:300]).round(1).tolist() == [3.7, -2.9, -2.8, -1.8]
late = t_of(X[300:][:, four], y[300:]).round(1) + 0.0
assert late.tolist() == [2.9, -0.1, 0.0, -0.3], late
```
