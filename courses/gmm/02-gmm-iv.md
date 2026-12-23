---
course: gmm
module: gmm-iv
title: 2 · Instruments as moments
summary: OLS asks x to be innocent, IV asks z. Two-stage least squares asks for one thing more, and does not say so.
---

=== read | gmm-iv-01 | OLS asks x, IV asks z
skills: gmm.gmm-criterion
minutes: 9
level: advanced
figure: gmm/one

Twenty-five years of copper. If the metal gets dearer by one per cent, how much less of it does the world want?

The data cannot say by themselves. In the dear years the world bought [more of it](/lab/instrumental-variables-2sls/#iv2sls-why-ols-fails-01), because a boom in building raises price and consumption together. You have to bring a sentence about the error $\varepsilon$, which is everything else that moves demand. Here are three sentences, and what the same 25 years answer to each.

| "The error has nothing to do with …" | The pull | Consumption, for 1 % on the price |
|---|---|---|
| the price itself | $x\,(y - x\beta)$ | −0.18 % |
| the passing of time | $z_1(y - x\beta)$ | −0.66 % |
| the stocks in the warehouses | $z_2(y - x\beta)$ | −0.12 % |

Here $y$ is the logarithm of consumption and $x$ that of the price. Income and the price of aluminium have been [taken out](/lab/ordinary-least-squares/#ols-controls-leftover) of both, and of the two instruments. (The picture beside the text is that of module 1, and it fits here as well. Every year is a rope. It pulls with what $\beta$ leaves unexplained in it, times the instrument.)

The first sentence is least squares. The other two are instrumental variables. Which of them deserves belief is a matter for the [course on instruments](/lab/instrumental-variables-2sls/#iv2sls-instruments-02). This course asks another question. What if you believe two of them at once?

::: statement The weights hand out votes
Let $y_i = x_i\beta + \varepsilon_i$, with the controls taken out, and let $z_i$ hold $l$ instruments. The pulls are $z_i(y_i - x_i\beta)$. Write $s_j$ for the mean of $z_{ij}x_i$, and suppose it is not zero. Instrument $j$ alone gives the answer $\hat\beta_j$, the mean of $z_{ij}y_i$ divided by $s_j$. Then for every positive definite $W$ the GMM estimate is

$$ {#eq:votes}
\begin{aligned}
\hat\beta(W) &= \sum_{j=1}^{l} v_j\,\hat\beta_j, \qquad \sum_{j=1}^{l} v_j = 1,\\
v_j &= \frac{s_j\,(Ws)_j}{s'Ws} .
\end{aligned}
$$

Here $s$ is the column of the $s_j$, and $(Ws)_j$ is entry $j$ of the column $Ws$.

1. With one instrument the only vote is 1, and $W$ drops out.
2. If $W$ is diagonal, no vote is negative.
3. With $k$ regressors the same step gives $\hat\beta = (X'ZWZ'X)^{-1}X'ZWZ'y$, provided that $Z'X$ has rank $k$.
:::

So GMM does not invent a number. It lets every instrument speak, and $W$ is the election law.

::: proof The lowest point of a square
The mean pull of instrument $j$ is $s_j\hat\beta_j - s_j\beta$. Let $r$ be the vector of the $s_j\hat\beta_j$. The criterion is

$$
Q(\beta) = (r - s\beta)'\,W\,(r - s\beta).
$$

Its slope is zero where $s'W(r - s\beta) = 0$. Its curvature is $2s'Ws$, which is positive, so this is the lowest point:

$$
\hat\beta = \frac{s'Wr}{s'Ws} = \sum_j \frac{(Ws)_j\,s_j}{s'Ws}\;\hat\beta_j .
$$

The numerators add up to $s'Ws$, so the votes add up to one. If $W$ is diagonal, then $v_j = W_{jj}s_j^2/s'Ws$, and nothing in it can be negative. With $k$ regressors put the matrix $Z'X/n$ in the place of $s$ and repeat the step.
:::

::: example Who decides about copper?
Let time and stocks speak together, with the weights of two-stage least squares. The answer is −0.69. Time has 105 % of the votes, and stocks have −5 %.

A negative vote looks like a mistake, and it is none. Stocks fell as the years went by, so the two instruments partly tell the same story. $W$ is then not diagonal, and the weaker one is used to correct the stronger. The joint answer may lie outside the single answers, and here it does.
:::

::: pitfall "The instrument must have nothing to do with y"
It must have a lot to do with $y$. Time should move the consumption of copper, through the price. What it must not touch is $\varepsilon$: the copper that people would want at a given price. A chart of $z$ against $y$ can never show whether that holds.
:::

::: practice Print the votes
- Show the answer of each instrument alone beside the joint one.
- Show the votes. If one instrument has nearly all of them, the paper is about that instrument, and the others are decoration.
- A large negative vote is a sign that two instruments say almost the same thing.
:::

```python check
import numpy as np, statsmodels.api as sm
d = sm.datasets.copper.load_pandas().data
log = lambda c: np.log(d[c].to_numpy(float))
C = np.column_stack([np.ones(25), log("INCOMEINDEX"), log("ALUMPRICE")])
out = lambda v: v - C @ np.linalg.lstsq(C, v, rcond=None)[0]
y, x = out(log("WORLDCONSUMPTION")), out(log("COPPERPRICE"))
Z = np.column_stack([out(d["TIME"].to_numpy(float)),
                     out(log("INVENTORYINDEX"))])
s, r = Z.T @ x/25, Z.T @ y/25
assert round(x @ y/(x @ x), 2) == -0.18
assert tuple(np.round(r/s, 2)) == (-0.66, -0.12)
W = np.linalg.inv(Z.T @ Z/25)
votes = s*(W @ s)/(s @ W @ s)
assert tuple(np.round(100*votes)) == (105, -5)
assert round(votes @ (r/s), 2) == -0.69
assert np.isclose(votes @ (r/s), (s @ W @ r)/(s @ W @ s))
years = d["TIME"].to_numpy(float)
assert np.corrcoef(Z.T)[0, 1] < -0.4, np.corrcoef(Z.T)
assert np.corrcoef(years, log("INVENTORYINDEX"))[0, 1] < 0
```

=== read | gmm-iv-02 | What 2SLS believes without saying
skills: gmm.iv-as-gmm
minutes: 10
level: advanced
figure: gmm/three

Two towns offer the same training, and in both there are more applicants than places. So each town draws lots.

In the first town pay is calm: people who look alike earn within a thousand dollars or so of each other. In the second many live on commission, and pay is five times as wild. The training adds the same in both, one thousand dollars a year. You do not know that yet.

Each lottery has 1,000 applicants, and each moves people into the training equally well. Both are honest. You have studied the calm town. Now you are given the second lottery as well. By how much will your estimate get better?

Decide before you read the table. It shows the typical miss of the answer over 24,000 such studies, in thousands of dollars. (Square the misses, take their average, take its root.)

| What you use | Typical miss |
|---|---|
| the calm town alone | 0.127 |
| the wild town alone | 0.641 |
| both, by two-stage least squares | 0.325 |
| both, weighted by their noise | 0.124 |

You added 1,000 people and an honest lottery, and your answer became two and a half times *less* precise. Nobody made a mistake. Two-stage least squares acted on a belief of its own.

::: statement The hidden belief
Two-stage least squares is GMM with the weights $W = (Z'Z/n)^{-1}$. Let $\Omega = \Var(z_i\varepsilon_i)$ be the noise of the pulls.

1. If $\Omega = \sigma^2\,\E[z_iz_i']$ for some number $\sigma^2$, no other weights give a smaller variance in large samples. This holds when every error has the same variance, whatever $z_i$ is.
2. In general the best weights are $W = \Omega^{-1}$.
3. Take two separate lotteries whose answers have the variances $V_1$ and $V_2$. The best votes are in proportion to $1/V_1$ and $1/V_2$. Two-stage least squares votes in proportion to $s_j^2/\overline{z_j^2}$, the strength of the first stage alone. (The bar is a mean over the sample.)
:::

Two-stage least squares asks how well a lottery moves people. It never asks how noisy the pay is that comes back. In these two towns it gives half of the votes to each. The best law gives 96 % to the calm town, and gains 2 % on what the calm town knows alone. That is all a wild town has to add. Halbert White proposed these better weights for instruments in 1982 [@white1982iv]. (The picture beside the text votes as two-stage least squares does here: three sources, one weight each.)

::: proof Two lotteries, without matrices
Two-stage least squares first. Put $W = (Z'Z/n)^{-1}$ into the [formula for $k$ regressors](/lab/generalized-method-of-moments/#gmm-iv-01). What comes out is $(X'P_ZX)^{-1}X'P_Zy$, least squares on the fitted regressors.

Now let each instrument be zero outside its own town and have mean zero there. Then $Z'Z$ is diagonal. By the same lesson the vote of lottery $j$ is in proportion to $W_{jj}s_j^2 = s_j^2/\overline{z_j^2}$.

Its answer is $\hat\beta_j = \beta + \overline{z_j\varepsilon}/s_j$, with variance $V_j = \Omega_{jj}/(n\,s_j^2)$ in large samples. If the error has the same variance everywhere, then $\Omega_{jj} = \sigma^2\,\overline{z_j^2}$, and the votes are in proportion to $1/V_j$.

Are these the best? Give the second lottery the vote $v$. The two answers are independent, so the variance is

$$
(1-v)^2V_1 + v^2V_2 .
$$

It is lowest at $v = V_1/(V_1 + V_2)$, which is $1/V_2$ divided by $1/V_1 + 1/V_2$. The general case, the second claim, is proved in [module 4](/lab/generalized-method-of-moments/#gmm-efficient-01).
:::

With half of the votes each, the variance is $(V_1 + V_2)/4$. That is more than $V_1$ as soon as $V_2 > 3V_1$. So a second lottery of equal strength does harm when its noise is more than $\sqrt3 \approx 1.7$ times that of the first.

::: example You have seen these votes before
A meta-analysis combines two trials by weighing each with one over its variance. Efficient GMM does the same with two instruments: each lottery is a small trial of its own. What two-stage least squares does would be called odd there: it weighs trials by how many people followed the protocol.
:::

::: pitfall When the answers differ, the votes choose the question
Let the training be worth 1 in the calm town and 3 in the wild one. Both lotteries are honest. Two-stage least squares now says 2.0 and efficient GMM says 1.1. Neither is wrong. Each reports an average over people, and the weights decided whose. A weight that was chosen for its precision was not chosen for its people.
:::

::: practice Two-stage least squares first, then ask
1. Report two-stage least squares with robust standard errors. The estimate is consistent under either belief, and [robust errors](/lab/ordinary-least-squares/#ols-robust-pieces) are honest about its spread.
2. Then report efficient GMM. If it moves by much more than its error, print the votes. A working guide with tests and software is that of Baum, Schaffer and Stillman [@baum2003].
3. Remember that $\Omega$ was learned from the same data. [Module 4](/lab/generalized-method-of-moments/#gmm-efficient-01) shows what that costs.
:::

```python check
import numpy as np
def studies(noise, worth=(1, 1), R=600, n=1000):
    rng = np.random.default_rng(1)
    parts = []
    for sd, w in zip(noise, worth):
        won = rng.random((R, n)) < .5
        a = rng.normal(size=(R, n))
        go = .25 + .5*won + .1*np.sign(a)
        x = (rng.random((R, n)) < go).astype(float)
        y = w*x + sd*(.6*a + .8*rng.normal(size=(R, n)))
        z, x, y = [v - v.mean(1, keepdims=True) for v in (won, x, y)]
        parts.append((z, x, y))
    s = np.array([(z*x).sum(1) for z, x, y in parts])
    alone = np.array([(z*y).sum(1) for z, x, y in parts])/s
    v = s**2/np.array([(z*z).sum(1) for z, x, y in parts])
    v /= v.sum(0)
    two = (v*alone).sum(0)
    g = s**2/np.array([(z*z*(y - x*two[:, None])**2).sum(1)
                       for z, x, y in parts])
    g /= g.sum(0)
    return alone, two, (g*alone).sum(0), v[1].mean(), g[0].mean()
alone, two, best, half, calm = studies((1, 5))
told = [(alone[0], .127), (alone[1], .641), (two, .325), (best, .124)]
for v, miss in told:
    assert abs(v.std()/miss - 1) < .1, (v.std(), miss)
assert round(half, 2) == 0.5 and round(calm, 2) == 0.96
# in theory: a town's variance is noise/(n strength^2 p(1 - p))
V = np.array([1, 25])/(1000*.5**2*.25)
assert round(V[0]**.5, 3) == .126 and round((1/(1/V).sum())**.5, 3) == .124
assert abs(V[1]**.5 - .641) < .01 and abs(V.sum()**.5/2 - .325) < .003
assert round(1 - (1/(1/V).sum()/V[0])**.5, 2) == .02
# half of each answer, against the calm one alone
worse = lambda ratio: ((1 + ratio**2)/4)**.5
assert round(worse(5), 1) == 2.5 and np.isclose(worse(3**.5), 1)
assert abs(two.std()/alone[0].std()/worse(5) - 1) < .15
_, t, b, *_ = studies((1, 5), (1, 3))
assert round(np.median(t), 1) == 2.0 and round(np.median(b), 1) == 1.1
```

=== code | gmm-iv-03 | Copper, one belief at a time
skills: gmm.gmm-criterion
minutes: 9
level: advanced

One function, five beliefs. The function takes a matrix of instruments and a matrix of weights, and returns the estimate, its robust standard error and the votes. The first belief takes the price as its own instrument.

The last line replaces the weights of two-stage least squares by $\hat\Omega^{-1}$, learned from the residuals of the line before. Which instrument will gain from that?

```python
import numpy as np
import statsmodels.api as sm

d = sm.datasets.copper.load_pandas().data
n = len(d)

def log(name):
    return np.log(d[name].to_numpy(float))

controls = np.column_stack([np.ones(n), log("INCOMEINDEX"),
                            log("ALUMPRICE")])

def clean(v):
    return v - controls @ np.linalg.lstsq(controls, v, rcond=None)[0]

y, x = clean(log("WORLDCONSUMPTION")), clean(log("COPPERPRICE"))
time = clean(d["TIME"].to_numpy(float))
stocks = clean(log("INVENTORYINDEX"))

def noise(Z, b):
    pulls = Z*(y - x*b)[:, None]
    return pulls.T @ pulls/n

def gmm(Z, W):
    s, r = Z.T @ x/n, Z.T @ y/n
    a = W @ s/(s @ W @ s)
    b = a @ r
    return b, np.sqrt(a @ noise(Z, b) @ a/n), a*s

def line(name, b, err, votes):
    print(f"{name:12s}{b:6.2f}  ({err:.2f})  ",
          "".join(f"{v:6.0%}" for v in votes))

print("innocent     slope   error    votes")
one = np.eye(1)
line("the price", *gmm(x[:, None], one))
line("time", *gmm(time[:, None], one))
line("stocks", *gmm(stocks[:, None], one))

Z = np.column_stack([time, stocks])
two = gmm(Z, np.linalg.inv(Z.T @ Z/n))
line("both, 2SLS", *two)
omega = noise(Z, two[0])
line("both, GMM", *gmm(Z, np.linalg.inv(omega)))
```

Time gained, and stocks fell further below zero: 134 % of the votes against −34 %. The two pulls go against each other even more than the two instruments do. The slope moves from −0.69 to −0.84.

That is less than half a standard error. And the last weights were learned from 25 years. Leave out a single year, any one of them, and this line wanders between −1.11 and −0.69.

```python check
import numpy as np, statsmodels.api as sm
d = sm.datasets.copper.load_pandas().data
log = lambda c: np.log(d[c].to_numpy(float))
C = np.column_stack([np.ones(25), log("INCOMEINDEX"), log("ALUMPRICE")])
raw = [log("WORLDCONSUMPTION"), log("COPPERPRICE"),
       d["TIME"].to_numpy(float), log("INVENTORYINDEX")]
def steps(keep):
    c = C[keep]
    y, x, t, i = [v[keep] - c @ np.linalg.lstsq(c, v[keep], rcond=None)[0]
                  for v in raw]
    Z = np.column_stack([t, i])
    s, r, W = Z.T @ x, Z.T @ y, np.linalg.inv(Z.T @ Z)
    first = (s @ W @ r)/(s @ W @ s)
    m = Z*(y - x*first)[:, None]
    W = np.linalg.inv(m.T @ m)
    return first, (s @ W @ r)/(s @ W @ s), s*(W @ s)/(s @ W @ s)
first, second, votes = steps(np.arange(25) >= 0)
assert (round(first, 2), round(second, 2)) == (-0.69, -0.84)
assert tuple(np.round(100*votes)) == (134, -34)
apart = [steps(np.arange(25) != k)[1] for k in range(25)]
assert (round(min(apart), 2), round(max(apart), 2)) == (-1.11, -0.69)
```

=== code | gmm-iv-04 | Two lotteries in the library
skills: gmm.iv-as-gmm
minutes: 9
level: advanced

Now the two towns with the functions you would use at work. The regressors are one constant for each town and the training. The instruments are the same two constants and the two draws.

One warning about `LinearIVGMM`. Left alone it does not stop after two steps: it updates the weights up to ten times, and it centres the moments. The call below asks for the two steps of the textbook. The truth is 1.

```python
import numpy as np
from statsmodels.sandbox.regression.gmm import IV2SLS, LinearIVGMM

rng = np.random.default_rng(7)
n = 2000
wild = np.repeat([0, 1], n//2)
calm = 1 - wild
won = rng.integers(0, 2, n)
ability = rng.normal(size=n)
chance = 0.25 + 0.5*won + 0.1*np.sign(ability)
trained = (rng.random(n) < chance).astype(float)
luck = 0.6*ability + 0.8*rng.normal(size=n)
pay = 1.0*trained + np.where(wild, 5, 1)*luck + 3*wild

towns = np.column_stack([calm, wild]).astype(float)
X = np.column_stack([towns, trained])
Z = np.column_stack([towns, won*calm, won*wild])

def robust(fit, X, Z):
    fitted = Z @ np.linalg.lstsq(Z, X, rcond=None)[0]
    e = pay[:len(X)] - X @ fit.params
    bread = np.linalg.inv(fitted.T @ fitted)
    meat = (fitted*e[:, None]).T @ (fitted*e[:, None])
    return np.sqrt(np.diag(bread @ meat @ bread))

# the calm town alone: rows 0 to 999, its own constant and draw
Xc, Zc = X[:n//2][:, [0, 2]], Z[:n//2][:, [0, 2]]
alone = IV2SLS(pay[:n//2], Xc, Zc).fit()
both = IV2SLS(pay, X, Z).fit()
best = LinearIVGMM(pay, X, Z).fit(
    maxiter=2, optim_args=dict(disp=0), wargs=dict(centered=False))

print("                         slope   error")
print(f"calm town alone           {alone.params[1]:.2f}"
      f"    {robust(alone, Xc, Zc)[1]:.2f}")
print(f"both towns, 2SLS          {both.params[2]:.2f}"
      f"    {robust(both, X, Z)[2]:.2f}")
print(f"both towns, two-step GMM  {best.params[2]:.2f}"
      f"    {best.bse[2]:.2f}")
```

The robust error of two-stage least squares is honest: it says that adding the second town has made the answer worse. The usual cure, "use all valid instruments", is what made it ill. GMM keeps the second town and hardly listens to it.

=== interactive | gmm-iv-05 | Make the second town wilder
skills: gmm.gmm-criterion
minutes: 7
level: advanced
param: wild | Noise of pay in the wild town | 1 to 8 by 0.5 | 1
param: push | How strongly its lottery moves people | 0.1 to 0.9 by 0.1 | 0.5

Every dot is a study of both towns, and the true value of the training is 1. The top row uses the calm town alone. The middle row uses both with two-stage least squares, the bottom row both with efficient GMM.

Start with two calm towns. Then raise the noise of the second, and find the point where the middle row becomes wider than the top one. The lesson said 1.7. Then turn the strength of the wild lottery from one end to the other. Where does it do the most harm?

```python
import numpy as np
import matplotlib.pyplot as plt

noise, push = {{wild}}, {{push}}
rng = np.random.default_rng(5)
studies, people = 250, 600

def town(spread, moved):
    won = rng.random((studies, people)) < 0.5
    ability = rng.normal(size=won.shape)
    chance = 0.5 + moved*(won - 0.5) + 0.1*(1 - moved)*np.sign(ability)
    x = (rng.random(won.shape) < chance).astype(float)
    y = x + spread*(0.6*ability + 0.8*rng.normal(size=won.shape))
    return [v - v.mean(1, keepdims=True) for v in (won, x, y)]

towns = [town(1, 0.5), town(noise, push)]
s = np.array([(z*x).sum(1) for z, x, y in towns])
alone = np.array([(z*y).sum(1) for z, x, y in towns])/s

def elect(blame):
    v = s**2/blame
    v = v/v.sum(0)
    return (v*alone).sum(0), v[1].mean()

two, half = elect(np.array([(z*z).sum(1) for z, x, y in towns]))
best, few = elect(np.array(
    [(z*z*(y - x*two[:, None])**2).sum(1) for z, x, y in towns]))

plt.figure(figsize=(6, 3.4))
plt.axvline(1, color="C3", lw=1)
rows = [("calm town alone", alone[0], None, "C3"),
        ("both, 2SLS", two, half, "C1"),
        ("both, GMM", best, few, "C2")]
print("                 typical miss  wild votes")
for k, (name, b, votes, colour) in enumerate(rows):
    plt.plot(b, 2 - k + rng.uniform(-0.22, 0.22, studies), ".",
             color=colour, ms=4, alpha=0.7)
    share = "" if votes is None else f"{votes:12.0%}"
    print(f"{name:17s}{np.mean((b - 1)**2)**0.5:12.2f}{share}")
plt.yticks([2, 1, 0], [r[0] for r in rows])
plt.xlim(-0.7, 2.7)
plt.xlabel("answer, thousand dollars a year")
```

Two-stage least squares counts strength and nothing else. A faint wild lottery gets few votes and does little harm. The harm is greatest when it is nearly as strong as the calm one. Beyond that it begins to earn its votes. But with five times the noise the middle row is even then twice as wide as the top one.

The bottom row never does much worse than the top one, whatever you turn.

```python check
import numpy as np
# the error of two-stage least squares over that of the calm town alone
def worse(push, noise=5.0, calm=0.5):
    p = np.array([calm, push])**2
    return calm*np.sqrt((p*np.array([1, noise**2])).sum())/p.sum()
told = [worse(p) for p in (.1, .3, .5, .7, .9)]
assert np.allclose(told, [1.36, 2.33, 2.55, 2.39, 2.14], atol=.01), told
strengths = np.linspace(.1, .9, 801)
worst = strengths[np.argmax([worse(p) for p in strengths])]
assert abs(worst - .48) < .01
# for a noise k the worst strength is that of the calm town times this
assert abs(worst - .5*(1 - 2/5**2)**.5) < .002
assert worse(.9, noise=2) < 1
```

=== quiz | gmm-iv-06 | After the storm
skills: gmm.iv-as-gmm
minutes: 4
level: advanced

Storms keep the boats in the harbour, and fish gets dear. You want the demand curve $q = \alpha + \beta p + \varepsilon$, with quantity and price in logarithms. Let $s = 1$ on a day after a storm. Which sentence lets you find β?

- [ ] $\Cov(p, \varepsilon) = 0$ :: This is what least squares believes. But on days when everybody wants fish, both the price and the error are high.
- [ ] $\Cov(s, q) = 0$ :: Storms should change the quantity sold, through the price. If they did not, there would be nothing to learn from them.
- [ ] $\Cov(s, p) = 0$ :: Then a storm would not move the price. The pull would not change with β, and every β would fit.
- [x] $\Cov(s, \varepsilon) = 0$ :: A storm may move the price as much as it likes. It must not change how much fish people want at a given price.
hint: What may move the price, but not the wish for fish?
explain: The sentence is about the error, which nobody sees. You defend it with knowledge about storms and dinners. A chart cannot do it for you. The weather at sea is how Angrist, Graddy and Imbens found the demand for whiting at the Fulton fish market [@angrist2000].

=== quiz | gmm-iv-07 | The same number twice
skills: gmm.gmm-criterion
minutes: 4
level: advanced

A colleague estimates the return to school with one instrument. With equal weights the answer is 0.132, and with $W = \hat\Omega^{-1}$ it is 0.132 again, to the last digit. "So the result is robust," they write. What is true?

- [ ] The errors have the same size, so the two weights are the same. :: The weights are different matrices, whatever the errors look like.
- [ ] The instrument is strong, so the weights hardly matter. :: A weak instrument would give the same number twice as well.
- [x] The two numbers had to agree, whatever the data are. :: One moment for one unknown can be made exactly zero. Zero is the lowest point under every weight.
- [ ] The software did not update the weights. :: It did. There was only nothing for them to decide.
hint: How high is the criterion at the estimate, under each weight?
explain: With one instrument the only vote is 1. An agreement that could not have failed is not evidence. Whoever wants a check needs a second instrument, or a reason to doubt the first.

=== fillblank | gmm-iv-08 | An old name for one choice of W
skills: gmm.iv-as-gmm
minutes: 3
level: advanced

GMM with the weights $W = (Z'Z/n)^{-1}$ gives, to the last digit, the estimate that is known as ___.

lead: It is the best choice when every error has the same size, and it never tells you that it believes so.
accept: 2sls | two-stage least squares | two stage least squares | 2-sls | two-stage-least-squares | tsls | iv | instrumental variables | instrumental variable | instrumental-variables
hint: First regress x on the instruments, then y on what was fitted.
explain: The weights measure each instrument by its own size and by nothing else. That is right for errors of one size. If some corners of the data are louder, $\hat\Omega^{-1}$ listens better, at a price that module 4 works out.
