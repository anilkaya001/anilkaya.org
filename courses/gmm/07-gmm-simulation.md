---
course: gmm
module: gmm-simulation
title: 7 · Matching moments by simulation
summary: When you can run a model but not solve it, let it play the data, and compare.
---

=== read | gmm-simulation-idea | A model you can run but not solve
skills: gmm.simulated-moments
minutes: 9
level: advanced
figure: gmm-hands/shops

A shop does not change its prices every day. It waits until a price is wrong enough. Suppose you watch the shops of a town and note two numbers. In a month 10 % of the prices change, and when a price changes, it moves by 12 % on average.

How wrong must a price be before the shop acts, and how fast do the right prices wander?

Write the story down. In logarithms, the right price takes a random step each month, with standard deviation $\sigma$. The shop looks once a month. If its price is off by more than a band $b$, it sets the price right. Otherwise it does nothing.

Two unknowns, two numbers. But no formula leads from $b$ and $\sigma$ to the 10 % and the 12 %. What you can do is play the story. Take 20,000 artificial shops, let their right prices wander for seven years, and count the changes of the last five.

| Band b | Monthly shock σ | Prices that change | Average change |
|---|---|---|---|
| 8 % | 3.2 % | 10.2 % | 9.9 % |
| 10 % | 4.0 % | 10.2 % | 12.3 % |
| 15 % | 6.0 % | 10.2 % | 18.5 % |

The second row matches. That is the whole method: choose the parameters at which the played data look like the real ones. (Beside the text stands one such shop. Widen its band and watch both numbers.)

## The method, exactly

::: statement The simulated method of moments
Let $\hat\mu$ hold $l$ sample moments with $\sqrt n\,(\hat\mu - \mu(\theta_0)) \dto \N(0, \Omega)$. Let $\tilde\mu_H(\theta)$ be the same moments, averaged over $H$ samples of the same size that the model draws. Its random numbers are fixed once and for all. The estimate $\hat\theta$ minimises

$$ {#eq:smm}
\big(\hat\mu - \tilde\mu_H(\theta)\big)'\,W\,\big(\hat\mu - \tilde\mu_H(\theta)\big).
$$

Suppose that only $\theta_0$ gives the true means, that the means $\mu(\theta)$ are smooth, and that their slopes $D = \partial\mu/\partial\theta'$ have full column rank at $\theta_0$. Suppose also that the noise $\tilde\mu_H(\theta) - \mu(\theta)$ is nearly the same at neighbouring $\theta$. Then

$$ {#eq:price}
\sqrt n\,(\hat\theta - \theta_0) \dto \N\Big(0, \big(1 + \tfrac1H\big)\,V\Big),
$$

where $V$ is the variance of GMM with the exact means: $V = (D'\Omega^{-1}D)^{-1}$ for the best weight.
:::

::: proof Two independent noises
At the true parameter,

$$
\begin{aligned}
\hat\mu - \tilde\mu_H(\theta_0) &= \big(\hat\mu - \mu(\theta_0)\big) \\
&\quad {}- \big(\tilde\mu_H(\theta_0) - \mu(\theta_0)\big).
\end{aligned}
$$

The first bracket is the noise of the data, with variance $\Omega/n$. The second is the noise of the simulation. It averages $H$ samples of the same kind, so its variance is $\Omega/(nH)$. The two are independent, and their variances add to $(1 + 1/H)\,\Omega/n$.

From here on the argument is the one of [module 4](/lab/generalized-method-of-moments/#gmm-efficient-01), with $(1+1/H)\,\Omega$ in the place of $\Omega$. That argument expands $\tilde\mu_H(\theta)$ around $\theta_0$, and a count of price changes is not smooth. Pakes and Pollard proved a limit law that does without smoothness [@pakespollard1989]. It is enough that the *means* are smooth and that the noise around them hardly changes over a short step of $\theta$. Frozen random numbers see to that: a short step changes the fate of few shops.
:::

McFadden proposed the method in 1989, for choices whose probabilities nobody could integrate [@mcfadden1989]. By [eq:price] the simulation need not be accurate. With a single artificial sample the standard error is 41 % larger than with the exact solution. With ten it is 5 % larger, and with a hundred half a per cent.

::: pitfall Fresh dice, and a slope that is not there
Draw new random numbers at every step and the criterion shakes under your feet. At one and the same parameter the share of changed prices has a spread of 0.17 points from draw to draw. The search then chases noise. Draw the numbers once and keep them.

With frozen numbers another trap opens. A share is a count, and a count can only jump. A search that follows slopes takes a tiny step, sees nothing move and stops. Started at 6 % and 6 %, it reports 6 % and 6 %.
:::

::: practice Before you trust the search
- Freeze the random numbers, and use the same ones for every parameter.
- Search with a method that compares heights, such as Nelder and Mead's, from several starting points.
- Give the model a world that it made itself, with known parameters. If the method cannot find them there, it will not find them in the data.
:::

```python check
import numpy as np
from scipy.optimize import minimize
def town(b, s, dice):
    gap, n, moved = np.zeros(len(dice)), 0, 0.0
    for t in range(dice.shape[1]):
        gap += s*dice[:, t]
        act = abs(gap) > b
        if t >= 24:
            n += act.sum()
            moved += abs(gap[act]).sum()
        gap[act] = 0
    return n/len(dice)/(dice.shape[1] - 24), moved/n
many = np.random.default_rng(1).normal(size=(20000, 84))
for b, s, size in [(0.08, 0.032, 9.9), (0.10, 0.04, 12.3),
                   (0.15, 0.06, 18.5)]:
    share, moved = town(b, s, many)
    assert (round(100*share, 1), round(100*moved, 1)) == (10.2, size)
shares = [town(0.10, 0.04, r)[0] for r in many.reshape(50, 400, 84)]
assert abs(100*np.std(shares) - 0.17) < 0.04, np.std(shares)
dice = np.random.default_rng(1).normal(size=(400, 84))
data = town(0.10, 0.04, np.random.default_rng(99).normal(size=(400, 84)))
def far(q):
    share, moved = town(*np.exp(q), dice)
    return (share/data[0] - 1)**2 + (moved/data[1] - 1)**2
stuck = minimize(far, np.log([0.06, 0.06]), method="BFGS")
assert np.allclose(np.exp(stuck.x), 0.06)
found = minimize(far, np.log([0.06, 0.06]), method="Nelder-Mead")
assert np.allclose(np.exp(found.x), [0.10, 0.04], rtol=0.03)
for H, more in [(1, 41), (10, 5), (100, 0.5)]:
    assert abs(100*(np.sqrt(1 + 1/H) - 1) - more) < 0.5
```

=== interactive | gmm-simulation-dial | Two knobs, two dials
skills: gmm.simulated-moments, gmm.moment-sensitivity
minutes: 7
level: advanced
param: band | The band b, % | 4 to 20 by 0.5 | 6
param: shock | Monthly shock σ, % | 1 to 8 by 0.2 | 6

One shop, seven years. The thin line is the right price, and the steps are the price on the tag. Under the picture stand the two numbers of a town with 400 such shops. In the town you want to match, 10.2 % of the prices change in a month, by 12.3 % on average.

First match the share alone. Then find a second pair of knobs that matches it just as well. Only then bring in the size.

```python
import numpy as np
import matplotlib.pyplot as plt

band, shock = {{band}}/100, {{shock}}/100
# the same random numbers for every setting of the knobs
dice = np.random.default_rng(1).normal(size=(400, 84))
right, tag = np.zeros(400), np.zeros(400)
paths, changes = [], []
for t in range(84):
    right += shock*dice[:, t]
    gap = right - tag
    act = abs(gap) > band
    tag[act] = right[act]
    paths.append((right[6], tag[6]))
    changes.append(np.where(act, abs(gap), 0))

paths, changes = 100*np.array(paths), np.array(changes)[24:]
share, size = (changes > 0).mean(), changes[changes > 0].mean()
plt.figure(figsize=(6, 3.7))
plt.plot(paths[:, 0], color="C3", lw=1)
plt.step(range(84), paths[:, 1], color="C1", where="post")
plt.xlabel("month")
plt.ylabel("price, % from the start")
print(f"prices that change  {share:6.1%}  (want 10.2%)")
print(f"average change      {size:6.1%}  (want 12.3%)")
```

The share depends on the two knobs only through their ratio. A town with a wide band and large shocks changes its prices exactly as often as a town with a narrow band and small ones. No number of shops will ever tell them apart by the share.

=== read | gmm-simulation-sees | Which moment sees what
skills: gmm.moment-sensitivity
minutes: 10
level: advanced

Two economists study the same shops with the same model. The first counts every price change and finds that 20 % of prices change in a month. The second leaves out sales, prices that drop for a week and come back, and finds 10 %. Both see an average change of 12 %.

They agree on the band to within a tenth. They disagree about the shocks by almost a half. Why does the quarrel land on one parameter and spare the other?

For American consumer prices the median share of prices that change in a month is 19 to 20 % with sales and 9 to 12 % without [@nakamurasteinsson2008].

::: statement The sensitivity of an estimate to its moments
Let $\hat\theta$ minimise $(\hat\mu - \mu(\theta))'W(\hat\mu - \mu(\theta))$, and let $D = \partial\mu/\partial\theta'$ at the estimate. Let the moments fit there, or nearly so. If the sample moments are shifted by a small amount $\eta$, the estimate moves by $\Lambda\eta$ to first order, with

$$ {#eq:lambda}
\Lambda = (D'WD)^{-1}D'W .
$$

With as many moments as parameters $\Lambda = D^{-1}$, whatever the weight.
:::

Andrews, Gentzkow and Shapiro argued in 2017 that structural estimates become more transparent when this matrix is printed beside them [@ags2017]. It costs nothing, because GMM has computed $D$ and $W$ already. It answers the reader who says: "I do not believe your third moment. What happens to your result?"

::: proof One step from the first-order condition
At the minimum the slope is zero: $D'W(\hat\mu - \mu(\hat\theta)) = 0$. Shift $\hat\mu$ by $\eta$, and let the estimate move by $h$. To first order $\mu(\hat\theta + h) = \mu(\hat\theta) + Dh$, so $D'W(\eta - Dh) = 0$, which gives $h = (D'WD)^{-1}D'W\eta$.

In this step the slope of $D$ itself was left out. That is exact when the moments fit, and a good approximation when they nearly do.
:::

For the shops, measure everything in per cent. If a moment rises by 1 %, the estimates move by this much:

| | Share of prices up 1 % | Average size up 1 % |
|---|---|---|
| Band b | −0.1 % | +1.0 % |
| Shock σ | +0.5 % | +1.0 % |

The size of the changes is a ruler for the band. The share tells the shocks apart from it. Now double the share, by counting sales. The estimated shock rises by the factor $2^{0.51} = 1.43$, and the band falls by about a tenth. What counts as a price change is a decision about data. It has become a statement about how restless the economy is.

::: pitfall The moment nobody looked at
Two models can match the share and the size and still disagree about what matters. Alvarez, Le Bihan and Lippi study how strongly money moves output. In a wide class of such models, they prove, one ratio decides: the kurtosis of the price changes over their frequency. A model that matches both gives effects about four times as large as a well-known one that does not [@alvarez2016]. In the shops of this lesson nearly all changes have the same size, so their kurtosis is close to 1. Neither of the two economists had printed that number.
:::

## Choosing what to match

No rule picks the moments for you. Three habits help.

- **Start from the question.** Find the moment that the answer depends on most. Match it, or explain why not.
- **Ask what each parameter would do alone.** If no moment moves when a parameter moves, that parameter is a guess with decimals.
- **Keep some moments out.** What the model gets right without being told is the only evidence it offers.

Honoré, Jørgensen and de Paula add a companion to $\Lambda$: how much precision each parameter would lose if a moment were dropped [@honore2020]. And if you suspect that the moments are only nearly right, the best weight changes. Armstrong and Kolesár show how to choose it, and how to widen the interval for the suspicion [@armstrongkolesar2021].

::: practice What goes into the paper
1. The moments you matched, in the data and in the model, with standard errors.
2. The matrix $\Lambda$, in units a reader can use: "1 % more here moves this by 0.5 %".
3. Moments that you did not match, in the same table.
4. Write: "The size of shocks rests on the share of prices that change. If sales are counted, it is 43 % larger."
:::

```python check
import numpy as np
def town(b, s, dice):
    gap, n, moved, m2, m4 = np.zeros(len(dice)), 0, 0.0, 0.0, 0.0
    for t in range(dice.shape[1]):
        gap += s*dice[:, t]
        act = abs(gap) > b
        if t >= 24:
            a = abs(gap[act])
            n, moved = n + act.sum(), moved + a.sum()
            m2, m4 = m2 + (a**2).sum(), m4 + (a**4).sum()
        gap[act] = 0
    share = n/len(dice)/(dice.shape[1] - 24)
    return np.log([share, moved/n]), (m4/n)/(m2/n)**2
dice = np.random.default_rng(1).normal(size=(20000, 84))
h, at = 0.1, np.log([0.10, 0.04])
D = np.zeros((2, 2))
for j in (0, 1):
    e = h*np.eye(2)[j]
    up, down = town(*np.exp(at + e), dice)[0], town(*np.exp(at - e), dice)[0]
    D[:, j] = (up - down)/(2*h)
L = np.linalg.inv(D)
assert np.allclose(L, [[-0.1, 1.0], [0.5, 1.0]], atol=0.04), L
assert abs(L[1, 0] - 0.51) < 0.01 and abs(2**L[1, 0] - 1.43) < 0.01, L
assert abs(100*(1 - 2**L[0, 0]) - 8) < 1, 2**L[0, 0]
# a slope is not the whole way: estimate again with the doubled share
def found(share, size=0.12):
    low, high = 0.1, 2.0
    for _ in range(18):
        ratio = (low + high)/2
        seen = np.exp(town(1.0, ratio, dice[:8000])[0])
        low, high = (ratio, high) if seen[0] < share else (low, ratio)
    return np.array([1, ratio])*size/seen[1]
band, shock = found(0.20)/found(0.10)
assert abs(shock - 1.43) < .03 and abs(band - .9) < .015, (band, shock)
assert town(0.10, 0.04, dice)[1] < 1.2
```

=== code | gmm-simulation-shops | Four hundred shops, two numbers, two unknowns
skills: gmm.simulated-moments, gmm.moment-sensitivity
minutes: 13
level: advanced

Here is the whole estimate, with a standard error and its sensitivity. The town in the data was made with a band of 10 % and shocks of 4 %, so you can see whether the method finds them. Two thousand artificial shops, five for every real one, play the model with frozen random numbers.

Which of the two will be found more precisely, the band or the shocks?

```python
import numpy as np
from scipy.optimize import minimize

def play(band, shock, dice):
    # one row a shop, one column a month: changes, and their total size
    gap = np.zeros(len(dice))
    changes, moved = np.zeros(len(dice)), np.zeros(len(dice))
    for t in range(dice.shape[1]):
        gap += shock*dice[:, t]
        act = abs(gap) > band
        if t >= 24:  # let the start be forgotten
            changes += act
            moved += abs(gap)*act
        gap[act] = 0
    return changes, moved

def moments(changes, moved):
    share = changes.mean(-1)/60
    return np.log([share, moved.sum(-1)/changes.sum(-1)])

shops, copies = 400, 5
hidden = np.random.default_rng(99).normal(size=(shops, 84))
data = moments(*play(0.10, 0.04, hidden))
frozen = np.random.default_rng(1).normal(size=(copies*shops, 84))

def model(q):
    # q holds the logarithms, so both unknowns stay positive
    return moments(*play(*np.exp(q), frozen))

far = lambda q: ((data - model(q))**2).sum()
q = minimize(far, np.log([0.06, 0.06]), method="Nelder-Mead", tol=1e-3).x

# slopes by wide steps: a count does not move for a tiny one
D = np.column_stack([(model(q + e) - model(q - e))/0.2
                     for e in 0.1*np.eye(2)])
sensitivity = np.linalg.inv(D)

# the noise of the data moments, from 25 artificial towns
dice = np.random.default_rng(2).normal(size=(25*shops, 84))
changes, moved = play(*np.exp(q), dice)
towns = moments(changes.reshape(25, -1), moved.reshape(25, -1))
V = sensitivity @ np.cov(towns) @ sensitivity.T*(1 + 1/copies)

for name, value, err in zip(["band", "shock"], np.exp(q),
                            np.sqrt(np.diag(V))):
    print(f"{name:6s} {value:.2%}  (se {value*err:.2%})")
print("\nif a moment is 1 % higher:  share    size")
for name, row in zip(["band", "shock"], sensitivity):
    print(f"   {name:6s} moves by {row[0]:11.2f} %{row[1]:6.2f} %")
```

The band comes out sharper, because the size of the changes measures it almost directly. The shocks need the share as well, and a share is a noisy count.

Now play the first economist. Add `data[0] += np.log(2)` under the line that makes the data, as if every regular change came with a sale. The band falls by a tenth. The shocks rise by more than two fifths, and the fit is still perfect. With two moments for two unknowns it always is.

=== read | gmm-simulation-twice | Measure twice with the same bent ruler
skills: gmm.simulated-moments
minutes: 10
level: advanced

How long does a shock to the interest rate last? Take 203 quarters of the American bill rate and regress each quarter on the one before. The slope is 0.958. A shock then loses half its size in 16 quarters, four years.

But least squares forgets too fast. In a short record the sample mean chases the series, and a slow return looks quicker than it is. Here is what it reports for artificial series whose memory is known.

| True memory | Least squares, 30 years | Matched, 30 years |
|---|---|---|
| 0.60 | 0.50 | 0.60 |
| 0.80 | 0.68 | 0.80 |
| 0.90 | 0.76 | 0.88 |

The middle column is a ruler that is bent. The last column was measured with the same ruler, twice: once on the data, and once on series that a computer drew for every possible memory. The estimate is the memory at which the two readings agree. (In the last row a third of the estimates stop at the edge, a memory of 1. That keeps their mean a little low.)

The ruler may be bent. It must only bend the same way both times.

::: statement Indirect inference
Let $\hat\beta$ be a statistic of a sample of size $n$, and let $b(\theta)$ be its mean when the model with parameter $\theta$ draws the sample. The indirect estimate $\hat\theta$ is the solution of

$$ {#eq:bind}
b(\hat\theta) = \hat\beta .
$$

If $b$ is a straight line with a slope that is not zero, then $\E[\hat\theta] = \theta_0$, however biased $\hat\beta$ is.

Now let $n$ grow. Let $b$ come close to a function $b_\infty$ at all $\theta$ at once, let $b_\infty$ have a continuous inverse, and let $\hat\beta \pto b_\infty(\theta_0)$. Then $\hat\theta \pto \theta_0$.
:::

Gouriéroux, Monfort and Renault built the theory in 1993, for criteria that are plainly incorrect [@gmr1993]. Smith did the same for models of the business cycle [@smith1993]. When $b$ is not known, it is simulated, and the price is again the factor $1 + 1/H$.

::: proof Why the bias goes away
Let $b(\theta) = c_0 + c_1\theta$. Then $\hat\theta = (\hat\beta - c_0)/c_1$. At the true parameter $\E[\hat\beta] = b(\theta_0)$, by the definition of $b$. So

$$
\E[\hat\theta] = \frac{c_0 + c_1\theta_0 - c_0}{c_1} = \theta_0 .
$$

If $b$ bends, a little bias returns, because the mean of a curved function is not the function of the mean. For the second claim, $b_\infty(\hat\theta)$ differs from $b(\hat\theta) = \hat\beta$ by a gap that vanishes. So $b_\infty(\hat\theta)$ tends to $b_\infty(\theta_0)$, and the continuous inverse carries that back to $\theta_0$.
:::

## The wrong model is good enough

The statistic may even come from a model you know to be false. Let $y_t = e_t + \theta e_{t-1}$, a shock that is felt for one more period. Fit to it the wrong model, in which each value is a fraction of the last. The fraction tends to $\theta/(1+\theta^2)$. As a description of the series, 0.4 is misleading. As a reading of a bent ruler it is excellent: it says that $\theta$ is 0.5.

Or 2. Both values give 0.4, so the ruler cannot tell them apart. The wrong model need not be right. It must see the parameter, and it must see it in one way only.

## Back to the bill rate

Matched against 1,000 artificial histories of 203 quarters, the memory is 0.98 and not 0.958. The half-life is then not 4 years but nearly 9. A difference in the second decimal has doubled the answer.

Now ask which memories could have produced a reading of 0.958. The same histories say: every one from about 0.93 up to 1. That is a half-life of less than ten quarters, or of thirty years, or no return at all. The correction moves the centre to the right place, and it does not make the record longer.

::: pitfall The ruler is bent for the model you drew
The correction is right if the interest rate really moves as in the model: one memory, shocks of one size. If the shocks of 1980 were ten times those of 1960, the artificial histories bend the ruler in another way than history did. Compare other features of the two before you believe the corrected number.
:::

::: practice How to use it well
- Give the artificial samples the length and the gaps of the real one. The bias belongs to the sample size.
- Draw $b(\theta)$. Where it is flat, the statistic does not see the parameter.
- Turn the same simulations into an interval: all $\theta$ under which your statistic would not be surprising.
:::

```python check
import numpy as np
import statsmodels.api as sm
rate = sm.datasets.macrodata.load_pandas().data["tbilrate"].to_numpy()
def slope(y):
    x, z = y[..., :-1], y[..., 1:]
    x = x - x.mean(-1, keepdims=True)
    return (x*z).sum(-1)/(x*x).sum(-1)
def histories(memory, e):
    y = np.empty(e.shape)
    y[:, 0] = e[:, 0]/np.sqrt(1 - memory**2)
    for t in range(1, e.shape[1]):
        y[:, t] = memory*y[:, t - 1] + e[:, t]
    return y
def match(value, e):
    low, high = 0.0, 0.9999
    for _ in range(25):
        mid = (low + high)/2
        if slope(histories(mid, e)).mean() < value:
            low = mid
        else:
            high = mid
    return low
half = lambda memory: np.log(0.5)/np.log(memory)
seen = slope(rate)
assert (len(rate), round(seen, 3), round(half(seen))) == (203, 0.958, 16)
e = np.random.default_rng(7).normal(size=(1000, 203))
memory = match(seen, e)
assert abs(memory - 0.98) < 0.002 and 33 <= half(memory) <= 37
top = lambda m: np.percentile(slope(histories(m, e)), 97.5)
assert top(0.92) < seen < top(0.935)
assert np.percentile(slope(histories(0.9999, e)), 2.5) < seen
assert 9 < half(0.93) < 10 and half(0.995) > 120
rng = np.random.default_rng(3)
grid = np.linspace(-0.6, 0.9995, 81)
E = rng.normal(size=(2000, 30))
ruler = np.array([slope(histories(m, E)).mean() for m in grid])
for truth, reads, matched in [(0.6, 0.50, 0.60), (0.8, 0.68, 0.80),
                              (0.9, 0.76, 0.88)]:
    s = slope(histories(truth, rng.normal(size=(4000, 30))))
    assert abs(s.mean() - reads) < 0.011, s.mean()
    found = np.interp(s, ruler, grid)
    assert abs(found.mean() - matched) < 0.012
assert 0.30 < (found > 0.999).mean() < 0.40
assert 0.5/(1 + 0.25) == 2/(1 + 4) == 0.4
```

=== codechallenge | gmm-simulation-memory | How long does a shock remember?
skills: gmm.simulated-moments
minutes: 14
level: advanced

The American bill rate, 203 quarters. Write `slope`, the least-squares slope of each value on the one before it, for one series or for a whole table of them. Then write `reading`, the mean slope over artificial histories with a given memory. The loop finds the memory whose histories read like the data.

```python starter
import numpy as np
import statsmodels.api as sm

rate = sm.datasets.macrodata.load_pandas().data["tbilrate"].to_numpy()
frozen = np.random.default_rng(7).normal(size=(1000, len(rate)))

def histories(memory):
    y = np.empty(frozen.shape)
    y[:, 0] = frozen[:, 0]/np.sqrt(1 - memory**2)
    for t in range(1, y.shape[1]):
        y[:, t] = memory*y[:, t - 1] + frozen[:, t]
    return y

def slope(y):
    # works along the last axis: one series, or one a row
    before, after = y[..., :-1], y[..., 1:]
    before = before - before.mean(-1, keepdims=True)
    return ...

def reading(memory):
    return ...

low, high = 0.5, 0.9999
for _ in range(20):
    middle = (low + high)/2
    if reading(middle) < slope(rate):
        low = middle
    else:
        high = middle
memory = (low + high)/2
```

```python tests
x, y = rate[:-1] - rate[:-1].mean(), rate[1:]
assert np.isclose(slope(rate), x @ y/(x @ x)), "slope: sum of xy over xx"
table = slope(histories(0.9))
assert np.shape(table) == (1000,), "slope of a table: one number a row"
assert np.isclose(reading(0.9), table.mean()), "reading: the mean slope"
assert 0.977 < memory < 0.984, "the matched memory is close to 0.98"
half = lambda m: np.log(0.5)/np.log(m)
print("memory, and its half-life in quarters:")
print(f"least squares {slope(rate):.3f}{half(slope(rate)):8.0f}")
print(f"matched       {memory:.3f}{half(memory):8.0f}")
```

```python solution
import numpy as np
import statsmodels.api as sm

rate = sm.datasets.macrodata.load_pandas().data["tbilrate"].to_numpy()
frozen = np.random.default_rng(7).normal(size=(1000, len(rate)))

def histories(memory):
    y = np.empty(frozen.shape)
    y[:, 0] = frozen[:, 0]/np.sqrt(1 - memory**2)
    for t in range(1, y.shape[1]):
        y[:, t] = memory*y[:, t - 1] + frozen[:, t]
    return y

def slope(y):
    before, after = y[..., :-1], y[..., 1:]
    before = before - before.mean(-1, keepdims=True)
    return (before*after).sum(-1)/(before**2).sum(-1)

def reading(memory):
    return slope(histories(memory)).mean()

low, high = 0.5, 0.9999
for _ in range(20):
    middle = (low + high)/2
    if reading(middle) < slope(rate):
        low = middle
    else:
        high = middle
memory = (low + high)/2
```

hint: Sum `before*after` along the last axis, and divide by the sum of `before**2`.
hint: `.sum(-1)` adds along the last axis, for one series and for a table alike.
hint: `reading` is `slope(histories(memory)).mean()`.
success: One bent ruler, laid on the data and on a thousand invented histories. The time in which half of a shock is gone has doubled.

=== quiz | gmm-simulation-shaking | Three runs, three answers
skills: gmm.simulated-moments
minutes: 3
level: advanced

You run the same estimate three times from the same start, on the same data. The band comes out as 9.1 %, 10.8 % and 9.7 %, and the search needs a thousand steps each time. What do you check first?

- [x] The random numbers, which may change at every step. :: Then the criterion itself shakes, and no search can settle.
- [ ] The data, which must be too noisy for this model. :: The data did not change between the three runs.
- [ ] The number of moments, which should be raised. :: More moments would shake just as much.
- [ ] The weighting matrix, which should be the inverse of the variance. :: The weight affects precision. It does not make one criterion give three answers.
hint: What is different between the three runs?
explain: Draw the random numbers once, before the search, and use them for every parameter. The remaining simulation noise is then the same everywhere, and costs only the factor 1 + 1/H.

=== numeric | gmm-simulation-cost | What does a cheap simulation cost?
skills: gmm.simulated-moments
minutes: 3
level: advanced

Each time you play the model, you simulate four samples of the size of your data. By how many per cent is the standard error larger than with an exact solution?

answer: 11.8
tol: 0.3
unit: %
hint: The variance is multiplied by 1 + 1/H.
explain: The variance grows by a quarter, so the standard error grows by √1.25 = 1.118. That is 11.8 %. More simulations would help little: the data are the larger noise.

```python check
answer = 100*((1 + 1/4)**0.5 - 1)
```

=== truefalse | gmm-simulation-wrong | May the ruler be a false model?
skills: gmm.simulated-moments
minutes: 3
level: advanced

You fit a model that you know to be false to the data, and then to samples simulated from your own model. Choosing the parameter at which the two fits agree can give a consistent estimate of that parameter.

answer: true
hint: What must the false model do, if it need not be right?
explain: Its fitted number is a function of your parameter. If that function is one-to-one, matching it finds the parameter. Your own model must be right, though: it is the one that draws the samples.

=== case | gmm-simulation-grocer | The model fits the data perfectly
skills: gmm.moment-sensitivity, gmm.simulated-moments
minutes: 8
level: advanced

You referee a paper on food prices. Its shops follow the rule of this module, with a band and monthly shocks. "The model fits the data perfectly," the authors write, "and shocks to costs are large."

| | Data | Model |
|---|---|---|
| Matched: prices that change in a month | 20.0 % | 20.0 % |
| Matched: average size of a change | 10.0 % | 10.0 % |
| Not matched: changes smaller than 5 % | 31 % | 0 % |
| Estimated band | | 7.3 % |
| Estimated monthly shock | | 4.6 % |

A footnote says: "Half of all price changes are sales that are reversed within a month."

step: What does the perfect fit prove?
- [ ] That the rule describes how these shops set prices. :: The two matched rows would fit for almost any two numbers.
- [x] Nothing: two parameters were free to match two moments. :: A model with as many knobs as dials always reads right on those dials.
- [ ] That the simulation used enough artificial shops. :: The number of shops affects noise. It does not test the rule.
explain: Evidence starts with the first moment that the model was not told about.

step: Which choice drives the estimated shock of 4.6 %?
- [x] Counting sales as price changes, since it doubles the share. :: With a share of 10 % the same model gives shocks of 3.2 %.
- [ ] The average size of a change, since the share has no influence on shocks. :: The size matters too, but the share moves the shock with a sensitivity of 0.5.
- [ ] The starting values of the search. :: They could matter, but here two moments pin down two parameters.
explain: "Shocks are large" rests on a decision about the data. The paper should show the estimate under both definitions.

step: What does the third row tell the authors?
- [ ] That they need a more precise estimate of the band. :: No band above 5 % allows a single change below 5 %.
- [ ] That the data must be wrong, because small changes are irrational. :: The data are what the model has to explain.
- [x] That the rule leaves out some reasons to change a price. :: In the model no change can be smaller than the band, and in the data 31 % stay under 5 %.
explain: A moment that the model cannot move at all is the most useful one. It says which part of the story is missing, and the answer to the paper's question may depend on it.

```python check
import numpy as np
def town(b, s, dice):
    gap, n, moved = np.zeros(len(dice)), 0, 0.0
    for t in range(dice.shape[1]):
        gap += s*dice[:, t]
        act = abs(gap) > b
        if t >= 24:
            n, moved = n + act.sum(), moved + abs(gap[act]).sum()
        gap[act] = 0
    return n/len(dice)/(dice.shape[1] - 24), moved/n
dice = np.random.default_rng(1).normal(size=(20000, 84))
def solve(share, size):
    low, high = 0.1, 2.0
    for _ in range(25):
        ratio = (low + high)/2
        s, moved = town(1.0, ratio, dice)
        low, high = (ratio, high) if s < share else (low, ratio)
    return size/moved, ratio*size/moved
band, shock = solve(0.20, 0.10)
assert (round(100*band, 1), round(100*shock, 1)) == (7.3, 4.6)
assert round(100*solve(0.10, 0.10)[1], 1) == 3.2
```
