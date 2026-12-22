---
course: mle
module: identification
title: 3 · Identification and profile likelihood
summary: Ask whether the data could ever tell, before you ask what they say.
---

=== read | mle-identification-guide | Could the data ever tell?
skills: mle.information, mle.mle-identification
minutes: 11
level: applied
figure: mle/hill

A strike ends because the union gives in, or because the firm does. Say that on any day of a living strike the union gives in at a rate $a$ and the firm at a rate $b$. You have the lengths of the [62 strikes](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide). Which side is the weaker one?

| Union's rate, a day | Firm's rate, a day | Log-likelihood |
|---|---|---|
| 0.0204 | 0.0030 | −294.7 |
| 0.0117 | 0.0117 | −294.7 |
| 0.0030 | 0.0204 | −294.7 |

The hill has no opinion. A strike ends at the rate $a + b$, whoever gives in, and the lengths show nothing else. Every split of 0.0234 is as good as every other. The top of this hill is not a point. It is a level ridge, and a million more strikes would not put a point on it.

::: statement Identification
A value $\theta_0$ is **identified** if no other value in the range gives the same law for everything you observe. By the [inequality of module 1](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide), the expected log-likelihood then has a single highest point, and that point is $\theta_0$.

Suppose instead that a smooth curve of values through $\theta_0$ gives one and the same law. Then the information matrix $\mathcal{I}(\theta_0)$ is singular: along that curve the hill does not bend.
:::

::: proof Why a ridge has no bend
Let $\theta(t)$ run along the curve and pass $\theta_0$ in the direction $\dot\theta \ne 0$. The density $f(y;\theta(t))$ does not change with $t$, for any $y$. Differentiate its logarithm: $s(\theta_0)'\dot\theta = 0$, where $s$ is the score. Square and average. This gives $\dot\theta'\,\E[ss']\,\dot\theta = \dot\theta'\,\mathcal{I}(\theta_0)\,\dot\theta = 0$. A matrix that gives zero in some direction cannot be inverted.

Rothenberg proved the reverse in 1971. Under weak conditions, a value is identified in its neighbourhood exactly when the information matrix can be inverted [@rothenberg1971].
:::

Identification is a question about laws and not about samples. You can answer it before you have any data: *would another value show me the same things?*

## What would tell

Suppose somebody had written down who gave in, for a few of the strikes. (The record has no such column, so the next numbers are invented.)

| Strikes with a known loser | Union, firm | Share lost by the union | 95 % range |
|---|---|---|---|
| 0 | | anything | 0 to 100 % |
| 6 | 4, 2 | 67 % | 28 to 94 % |
| 31 | 20, 11 | 65 % | 47 to 80 % |
| 62 | 40, 22 | 65 % | 52 to 76 % |

Six notes turn the ridge into a hill. It is a broad one, but it has a top. No number of further strikes would have done that. *Another column* did.

The ranges come from a tool made for hills with several dials. Look at a hill from the side and you see its outline: at each place on the horizon, the highest ground behind it. That outline is the **profile likelihood**.

::: statement The profile, and its cut
Split $\theta$ into $\psi$, the one parameter you care about, and $\lambda$, all the others. The profile log-likelihood is $\ell_p(\psi) = \max_\lambda \ell(\psi, \lambda)$. If the truth is identified, lies inside its range and the model is regular, then at the true $\psi_0$

$$
2\big[\ell(\hat\theta) - \ell_p(\psi_0)\big] \dto \chi^2_1 .
$$

So the values of $\psi$ whose profile lies at most 1.92 below the top form a 95 % interval in large samples.
:::

::: proof Where 1.92 comes from
Take a single parameter first. The slope at $\hat\psi$ is zero, so $\ell(\psi_0) \approx \ell(\hat\psi) - \tfrac12 n\mathcal{I}(\hat\psi-\psi_0)^2$. Twice the drop is the square of $\sqrt{n\mathcal{I}}(\hat\psi - \psi_0)$. By module 2 that is nearly a standard normal variable, so its square is nearly $\chi^2_1$. The 95 % point is $1.96^2 = 3.84$, and half of it is 1.92.

With other parameters the profile has the same expansion. Its bend is the information that is left about $\psi$ when $\lambda$ must be estimated too. Wilks proved the general case in 1938 [@wilks1938], and Murphy and van der Vaart carried it to models with infinitely many dials [@murphy2000].
:::

::: pitfall The software found a point
It always finds one. A maximiser walks until the slope is zero, and on a ridge the slope along it is zero everywhere. The signs are a standard error in the thousands, or a warning about a matrix that cannot be inverted. The surest sign is two starts that end at two places with one height, and no dip on the way from one to the other.
:::

::: pitfall A dial for every firm
Measure each of many firms twice, and give each firm a mean of its own. The profile of the error variance then has its top at *half* the truth, with a hundred firms or with a million. Every new firm brings two numbers and spends one of them on its own mean. Neyman and Scott found this in 1948 [@neyman1948]. A profile is safe when more data also settle the other dials.
:::

::: practice Before and after the fit
- Write down what in the data would look different if the parameter were different. If you find nothing, stop.
- Show the profile of the parameter you care about, with the cut. It needs no symmetry and no standard error.
- If only a combination is known, report the combination: strikes end at a rate of 0.0234 a day.
:::

One assumption is still hidden here. Even with a loser written down for every strike, the two rates are what they seem only if the sides act independently. Tsiatis proved that otherwise lengths and causes together do not tell how long each side would have held out alone [@tsiatis1975]. In econometrics the word has grown a family: Lewbel's survey counts more than two dozen terms with "identification" in them [@lewbel2019].

```python check
import numpy as np
import statsmodels.api as sm
y = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
rate = len(y)/y.sum()
assert round(rate, 4) == 0.0234 and round(rate - 0.003, 4) == 0.0204
assert round(rate/2, 4) == 0.0117
assert round(len(y)*np.log(rate) - len(y), 1) == -294.7
p = np.linspace(1e-6, 1 - 1e-6, 200001)
for (a, b), told in {(4, 2): (67, 28, 94), (20, 11): (65, 47, 80),
                     (40, 22): (65, 52, 76)}.items():
    height = a*np.log(p) + b*np.log(1 - p)
    near = 100*p[height > height.max() - 1.9207]
    assert (round(100*a/(a + b)), round(near[0]), round(near[-1])) == told
assert round(1.96**2, 2) == 3.84
rng = np.random.default_rng(2)
for firms in (2000, 200000):
    twice = rng.normal(size=(firms, 1)) + rng.normal(size=(firms, 2))
    e = twice - twice.mean(1, keepdims=True)
    assert abs((e**2).mean() - 0.5) < 0.03, (e**2).mean()
```

=== interactive | mle-identification-lab | Who gave in?
skills: mle.information
minutes: 6
level: applied
param: known | Strikes with a known loser | 0 to 62 by 2 | 0
param: share | True share lost by the union | 0.1 to 0.9 by 0.05 | 0.65

A map of the hill from above. To the right the union gives in more often, upwards the firm does. The bright area holds every pair of rates that lies at most 1.92 below the top. The lengths are the real ones, the losers are drawn at random.

With no loser known the area is a band from one axis to the other. How many notes does it take before the band closes at both ends?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
days = strikes["duration"].to_numpy(float)
known, share, n = int({{known}}), {{share}}, len(days)
rng = np.random.default_rng(1)
union = int((rng.random(62)[:known] < share).sum())
firm = known - union

def height(a, b):
    # every strike says "ended at the rate a + b"; some say who lost
    total = a + b
    return (n*np.log(total) - total*days.sum()
            + union*np.log(a/total) + firm*np.log(b/total))

r = np.linspace(1e-5, 0.04, 400)
A, B = np.meshgrid(r, r)
H = height(A, B)
H = H - H.max()

p = np.linspace(1e-6, 1 - 1e-6, 20001)
side = union*np.log(p) + firm*np.log(1 - p)
near = p[side >= side.max() - 1.92]
print(f"known losers: union {union}, firm {firm}")
print(f"share lost by the union: {near[0]:.0%} to {near[-1]:.0%}")
print(f"all endings together: {n/days.sum():.4f} a day, "
      "whatever is known")

plt.figure(figsize=(6, 3.7))
plt.contourf(A, B, H, levels=[-1.92, 0.01], colors=["C1"], alpha=0.75)
plt.contour(A, B, H, levels=[-8, -5], colors=["C0"], alpha=0.4)
total = n/days.sum()
plt.plot(share*total, (1 - share)*total, "x", color="C0", ms=9, mew=2)
plt.xlabel("rate at which the union gives in, a day")
plt.ylabel("rate for the firm")
```

The width of the band never changes much: it belongs to the total rate, which the 62 lengths fix. What shrinks is its length, and only the notes can shrink it. A first note with the union's name closes one end, and a first with the firm's name closes the other. The shadow that the bright area throws on an axis is the 95 % range of that rate.

=== code | mle-identification-worked | Do strikes harden, or do the stubborn remain?
skills: mle.information
minutes: 12
level: applied

The longer a strike has lasted, the less likely it seems to end tomorrow. Two stories explain that. Strikes *harden* with time. Or every strike has its own temper, the mild ones end first, and the stubborn remain.

Let each strike's rate follow a power of time, with a **shape**: below 1 it falls, above 1 it rises. Multiply it by a temper that varies between strikes, with mean 1 and variance $v$. (It follows a gamma law here, because then the tempers can be summed away by a formula.) The code walks along $v$ and makes shape and scale as good as they can be. What will the profile say about $v$, and what happens to the shape on the way?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
days = strikes["duration"].to_numpy(float)
n = len(days)
shapes = np.linspace(0.85, 1.45, 61)
shifts = np.linspace(-0.3, 1.5, 73)
power = days**shapes[:, None]
power = power/power.mean(1, keepdims=True)
# H is the risk a strike has met so far: shape by scale by strike
H = np.exp(shifts)[None, :, None]*power[:, None, :]
common = (n*np.log(shapes)[:, None] + np.log(H).sum(2)
          - np.log(days).sum())

def profile(v):
    if v == 0:
        height = common - H.sum(2)
    else:
        height = common - (1 + 1/v)*np.log1p(v*H).sum(2)
    k = np.unravel_index(height.argmax(), height.shape)
    return height[k], shapes[k[0]]

vs = np.linspace(0, 1.2, 25)
heights, best = np.array([profile(v) for v in vs]).T
below = heights - heights.max()
for v in (0, 0.25, 0.5, 0.75, 1.0):
    k = np.argmin(abs(vs - v))
    print(f"v = {v:.2f}   shape {best[k]:.2f}   {below[k]:6.2f}")
inside = vs[below > -1.92]
print(f"within 1.92 of the top: v from {inside[0]:.2f} to {inside[-1]:.2f},"
      f" shape from {best[0]:.2f} to {best[below > -1.92][-1]:.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot(vs, below, color="C1")
plt.axhline(-1.92, color="C3", ls=":")
for v in (0, 0.5, 1.0):
    k = np.argmin(abs(vs - v))
    plt.plot(v, below[k], "o", color="C1")
    plt.text(v + 0.03, below[k] + 0.12, f"shape {best[k]:.2f}")
plt.ylim(-4.2, 0.6)
plt.xlabel("variance of the strikes' tempers")
plt.ylabel("log-likelihood below the top")
```

If all strikes are alike, the shape is 0.92 and each strike's own chance to end falls with time. If tempers vary with $v = 0.5$, the shape is 1.14 and each strike's own chance *rises*. The two stories are opposites. The data put them 1.1 points apart, well inside the cut. (At $v = 0$, the edge of the range, the cut errs on the safe side.)

So the lengths alone do not say whether strikes harden. Labour economists met the same wall with unemployment. Lancaster put varying tempers into the model in 1979 [@lancaster1979]. Heckman and Singer showed how strongly the answer can hang on the law you assume for them [@heckman1984]. Elbers and Ridder showed what helps: observed variables that move the rate [@elbers1982].

```python check
got = {v: (round(best[np.argmin(abs(vs - v))], 2),
           round(below[np.argmin(abs(vs - v))], 1)) for v in (0, 0.5)}
assert got == {0: (0.92, 0.0), 0.5: (1.14, -1.1)}, got
assert round(inside[0], 2) == 0 and 0.65 <= inside[-1] <= 0.75
```

=== codechallenge | mle-identification-challenge | The outline of one hill
skills: mle.information
minutes: 12
level: applied

Give the 62 strikes a rate that follows a power of time, with shape $k$ and scale $s$. For a given $k$ the best scale needs no search: $s^k$ is the average of $y^k$. Put it in, and the log-likelihood depends on $k$ alone:

$$
\ell_p(k) = n\log k - n\log\big(\overline{y^k}\big) + (k-1)\sum_i \log y_i - n .
$$

Write `profile(k)`. Then find the best shape `k_hat`, and the ends `low` and `high` of the range that lies at most 1.92 below the top.

```python starter
import numpy as np
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
y = strikes["duration"].to_numpy(float)
n = len(y)

def profile(k):
    return ...

shapes = np.linspace(0.5, 1.5, 1001)
heights = np.array([profile(k) for k in shapes])
k_hat = ...
# the lowest and the highest shape at most 1.92 below the top
low, high = ..., ...
```

```python tests
for k in (0.8, 1.0, 1.3):
    s = (y**k).mean()**(1/k)
    full = (np.log(k/s) + (k - 1)*np.log(y/s) - (y/s)**k).sum()
    assert np.isclose(profile(k), full), f"profile({k}) is {full:.3f}"
assert np.isclose(k_hat, shapes[heights.argmax()]), "take the highest one"
right = shapes[heights >= heights.max() - 1.92]
assert np.isclose(low, right[0]) and np.isclose(high, right[-1])
print(f"best shape {k_hat:.2f}, 95 % range {low:.2f} to {high:.2f}")
print(f"twice the drop to shape 1: {2*(heights.max() - profile(1)):.2f}, "
      "against a bar of 3.84")
print("A constant chance of ending each day survives the test.")
```

```python solution
import numpy as np
import statsmodels.api as sm

strikes = sm.datasets.strikes.load_pandas().data
y = strikes["duration"].to_numpy(float)
n = len(y)

def profile(k):
    return (n*np.log(k) - n*np.log((y**k).mean())
            + (k - 1)*np.log(y).sum() - n)

shapes = np.linspace(0.5, 1.5, 1001)
heights = np.array([profile(k) for k in shapes])
k_hat = shapes[heights.argmax()]
inside = shapes[heights >= heights.max() - 1.92]
low, high = inside[0], inside[-1]
```

hint: The average of $y^k$ is `(y**k).mean()`.
hint: `n*np.log(k) - n*np.log((y**k).mean()) + (k - 1)*np.log(y).sum() - n`.
hint: `shapes[heights >= heights.max() - 1.92]` keeps the shapes near the top.
success: You turned a hill with two dials into an outline with one, and read an interval off it without a standard error.

=== case | mle-identification-case | One market, two answers
skills: mle.mle-identification
minutes: 8
level: applied

An analyst has 200 weeks of prices and quantities from a fish market, and fits a demand line and a supply line at once. Both lines shift at random from week to week, each for reasons of its own. The software reports success twice.

| | First start | Second start |
|---|---|---|
| Slope of demand | −1.20 | −0.50 |
| Slope of supply | 0.76 | 3.00 |
| Log-likelihood | −563.5 | −563.5 |

step: What do the two columns show?
- [ ] The second run stopped too early and needs a finer tolerance. :: Then its height would be lower. Both stand equally high.
- [x] Both pairs of slopes fit the data equally well. :: Two answers at one height are two points on a ridge.
- [ ] The likelihood has two separate tops with a valley between them. :: Two tops share a height when two lines swap names. The second column is no swap of the first.
- [ ] The average, −0.85 and 1.88, is the best estimate. :: The ridge is curved. The average of two points on it lies off the ridge.
explain: Equal heights at different places, with no dip between them, are the signature of a parameter that is not identified. A third start would show you a third pair, as high as these.

step: Could the analyst have known before running anything?
- [ ] No, only the data can show it. :: The data only illustrate it. The reason lies in the model.
- [x] Yes. The data offer three numbers and the model asks for four. :: Two variances and one covariance, against two slopes and two sizes of shifts. The two averages go to the two constants.
- [ ] Yes, as 200 weeks are too few. :: A million weeks would give the same three numbers more precisely.
explain: Count what the law of the data can show and what the model wants. Working drew the consequence in 1927: whether a fitted curve looks like demand or supply depends on which of the two shifts more [@working1927].

step: What would help?
- [x] A record of the storms at sea. :: Storms move supply and leave the buyers alone. Every storm slides supply along the demand line and draws it for you.
- [ ] Another ten years of weekly prices and quantities from the same market. :: The ridge gets thinner and stays as long.
- [ ] A finer tolerance, and a hundred starts in place of two. :: A hundred starts would show a hundred points of the same ridge.
explain: Something from outside must move one curve and not the other. That is an [instrument](/lab/instrumental-variables-2sls/#iv2sls-instruments-01), and it adds what the count was short of.

```python check
import numpy as np
S = np.array([[1.0, -0.2], [-0.2, 1.0]])         # price, quantity
rng = np.random.default_rng(4)
Z = rng.normal(size=(200, 2))
Z = Z - Z.mean(0)
Z = Z @ np.linalg.inv(np.linalg.cholesky(Z.T @ Z/200)).T
p, q = (Z @ np.linalg.cholesky(S).T).T
def height(demand, supply):
    u, v = q - demand*p, q - supply*p            # independent shifts
    size = np.log((u @ u/200)*(v @ v/200))
    return (200*np.log(abs(supply - demand)) - 100*size
            - 200*np.log(2*np.pi) - 200)
other = lambda d: (S[1, 1] - d*S[0, 1])/(S[0, 1] - d*S[0, 0])
assert round(other(-1.2), 2) == 0.76 and round(other(-0.5), 2) == 3.0
a, b = height(-1.2, other(-1.2)), height(-0.5, other(-0.5))
assert abs(a - b) < 1e-9 and round(a, 1) == -563.5, (a, b)
assert abs(a - height(-0.8, other(-0.8))) < 1e-9
assert height(-0.85, 1.88) < a - 1
```

=== match | mle-identification-match | What the data cannot tell apart
skills: mle.mle-identification
minutes: 6
level: applied

Each line on the left is a set of data. Match it to the two things it cannot separate.

Lengths of strikes, and no word on who gave in => The two sides' rates, of which only the sum shows
Yes or no answers, driven by a hidden normal score => The coefficients and the spread of the score, known only as a ratio
Heights of adults, and no record of their sex => Which of the two groups is to be called the first
Wages by age, year of birth and calendar year => The three straight-line trends, since age is year minus birth
Prices and quantities from one market => The slope of demand and the slope of supply
One spell out of work for each person => Growing discouraged, and having been slow from the start
