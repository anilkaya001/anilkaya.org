---
course: var
module: var-projections
title: 6 · Local projections: look it up
summary: One regression for each horizon instead of one system for all, when the two must agree, and what each pays when it is wrong.
---

=== read | var-projections-idea | Work it out, or look it up
skills: var.local-projections
minutes: 9
level: advanced
figure: var-hands/twenty

The three-month bill rate jumps by one point, out of the blue. Where do prices stand five years later? There are two ways to find out.

**Work it out.** Learn what one quarter does to the next, and repeat that step twenty times. This is the VAR of [module 3](/lab/vector-autoregression/#var-irf-fevd-01).

**Look it up.** Go through the record. For every quarter, note how far the rate surprised. Walk twenty quarters on and note where prices stand. Then regress the second number on the first.

Both were asked about the same 202 American quarters, with the rate last in the order. Here is what they say about prices after five years.

| Lags | Worked out | Looked up |
|---|---|---|
| 4 | +0.64 % | −2.55 % |
| 8 | −0.31 % | −2.73 % |
| 12 | −1.68 % | −2.62 % |
| 16 | −2.28 % | −2.86 % |

With four lags, one says that dearer money has raised prices and the other that it has lowered them. Now read down the columns. Give the system more lags, and it walks towards the other answer, which hardly moves.

## One regression for each horizon

The second way is called a *local projection*. Jordà proposed it in 2005, so that nobody has to extrapolate from one model into ever more distant horizons [@jorda2005]. For each horizon $h$ run one regression:

$$ {#eq:look}
y_{i,t+h} = \beta_h r_t + c_h'w_t + \xi_{t,h}.
$$

Here $r_t$ is the rate, and $y_{i,t+h}$ is the series you ask about, $h$ quarters on. The controls $w_t$ hold a constant, today's other series and $p$ lags of everything, and $\xi_{t,h}$ is what is left over. The answer for horizon $h$ is the single number $\beta_h$. Nothing is ever multiplied by itself.

::: statement With the whole past, one number
Take a stable system with surprises $u_t$, the rate last in the order, and no limit on its lags. If $w_t$ holds today's other series and the *whole* past, then at every horizon $\beta_h$ is the system's response to one point of the rate's shock.

With $p$ lags in $w_t$, one horizon still agrees, digit for digit. At $h = 1$ the projection is one equation of a VAR with $p + 1$ lags.
:::

::: proof Strip away what was known
A coefficient uses only that part of $r_t$ which the other regressors leave unexplained ([Frisch, Waugh and Lovell](/lab/ordinary-least-squares/#ols-controls-leftover)). Call it $\tilde r_t$. Then $\beta_h = \Cov(y_{i,t+h}, \tilde r_t)/\Var(\tilde r_t)$.

With the whole past and today's other series in $w_t$, only the rate's own surprise is left, cleaned of the other surprises. This is the last shock of the order, measured in points. So $u_t = b\,\tilde r_t$ plus a rest that is uncorrelated with $\tilde r_t$, where $b$ is the last column of $P$ divided by its last entry.

Write the future with the responses $\Phi_j$ of the system:

$$
\begin{aligned}
y_{t+h} ={}& u_{t+h} + \Phi_1u_{t+h-1} + \dots + \Phi_hu_t \\
&+ (\text{what was known before } t).
\end{aligned}
$$

$\tilde r_t$ is uncorrelated with later surprises and with what was known. Only $\Phi_hu_t$ is left, so $\beta_h$ is entry $i$ of $\Phi_hb$. That is the response of module 3.

For $h = 1$ the regressors are a constant, $y_t$ and $y_{t-1}, \dots, y_{t-p}$. A VAR with $p + 1$ lags has the same ones, and least squares gives the same numbers.
:::

So the two do not believe different things. Plagborg-Møller and Wolf proved it in general: with unrestricted lags, local projections and VARs estimate the same responses [@plagborg2021]. They part over what a *short* list of lags leaves out.

A system with four lags learns one quarter and repeats it twenty times. What it forgot is forgotten twenty times. The projection repeats nothing. It pays for that with noise, and two lessons on you will see how much.

Is the gap in the first row luck? Build worlds in which the same four lags are the whole truth for fifty years. Draw their surprises from the real ones, in runs of eight quarters, wild springs included. A gap as wide comes up in fewer than one of a hundred.

So the truth is not *four lags, the same for fifty years*. Either half of that can be false. The past may reach back further than a year. Or the world may have changed. Let the four lags change once, in 1984, and the average gap is already 1.4 points, although no lag is missing.

**When the two answers part by more than luck, the short system has missed something: an older lag, or a change.**

::: pitfall Agreement is not identification
Both answers name the shock by the same assumption: nothing else reacts to the rate within the quarter. If that is false, both are wrong, and they are wrong together. All of [module 5](/lab/vector-autoregression/#var-identification-cloud) applies to a projection too. A witness from outside can enter the regression directly, as an instrument for today's rate [@stock2018].
:::

::: practice Print both columns
- Same lags, same order, same quarters. Where the two agree, the system is the better single guess. Its narrow band still rests on its lags being enough, so print the projection's band beside it.
- Where they part, lengthen the system and see whether it walks to the projection. Then run both on each half of the record.
- Say how you count. "Today and four lags" in a projection is five lags in a VAR.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
T = len(y)
assert T == 202
def fit(z, p):  # many records at once: record, quarter, series
    T = z.shape[1]
    X = np.concatenate([np.ones((len(z), T - p, 1))] + [
        z[:, p - l:T - l] for l in range(1, p + 1)], axis=2)
    Xt = X.transpose(0, 2, 1)
    B = np.linalg.solve(Xt @ X, Xt @ z[:, p:])
    return B, z[:, p:] - X @ B
def worked(z, p, h=20):  # prices after one point of the rate, in %
    B, path = fit(z, p)[0], np.zeros((h + 1, len(z), 3))
    path[0, :, 2] = 1
    for j in range(1, h + 1):
        for l in range(1, min(j, p) + 1):
            A = B[:, 3*l - 2:3*l + 1]
            path[j] += np.einsum("rij,ri->rj", A, path[j - l])
    return path[:, :, 1].sum(0)/4
def looked(z, p, h=20):
    n = T - p - h
    X = np.concatenate([np.ones((len(z), n, 1)), z[:, p:p + n]] + [
        z[:, p - l:p - l + n] for l in range(1, p + 1)], axis=2)
    c, Xt = z[:, :, 1].cumsum(1)/4, X.transpose(0, 2, 1)
    rise = (c[:, p + h:] - c[:, p:p + n])[:, :, None]
    return np.linalg.solve(Xt @ X, Xt @ rise)[:, 3, 0]
one = y[None]
for p, system, look in [(4, 0.64, -2.55), (8, -0.31, -2.73),
                        (12, -1.68, -2.62), (16, -2.28, -2.86)]:
    assert round(worked(one, p)[0], 2) == system
    assert round(looked(one, p)[0], 2) == look
assert np.allclose(worked(one, 5, 1), looked(one, 4, 1))
assert not np.isclose(worked(one, 4, 1), looked(one, 4, 1))
# worlds in which four lags are the whole truth, with the real
# surprises drawn in runs of eight quarters
B, u = fit(one, 4)
rng, R, n, L = np.random.default_rng(1), 800, T - 4, T + 60
start = rng.integers(0, n - 7, size=(R, L//8 + 1))
e = (start[:, :, None] + np.arange(8)).reshape(R, -1)[:, :L]
e = (u[0] - u[0].mean(0))[e]*np.sqrt(n/(n - 13))
z = np.zeros((R, L, 3))
z[:, :4] = y[:4]
for t in range(4, L):
    x = np.concatenate([z[:, t - l] for l in range(1, 5)], axis=1)
    z[:, t] = B[0, 0] + x @ B[0, 1:] + e[:, t]
z = z[:, 60:]
gap = looked(z, 4) - worked(z, 4)
ours = looked(one, 4) - worked(one, 4)
assert (np.abs(gap) >= np.abs(ours)).mean() < 0.01
# four lags that change once, in 1984
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
cut, sides, R = np.flatnonzero(when == 1984)[0], [], 500
for part in (y[:cut], y[cut - 4:]):
    B, u = fit(part[None], 4)
    n = len(u[0])
    start = rng.integers(0, n - 7, size=(R, n//8 + 1))
    e = (start[:, :, None] + np.arange(8)).reshape(R, -1)[:, :n]
    sides.append((B[0], (u[0] - u[0].mean(0))[e]*np.sqrt(n/(n - 13))))
z = np.tile(y[None], (R, 1, 1))
for t in range(4, T):
    late = t >= cut
    B, e = sides[late]
    x = np.concatenate([z[:, t - l] for l in range(1, 5)], axis=1)
    z[:, t] = B[0] + x @ B[1:] + e[:, t - (cut if late else 4)]
gap = looked(z, 4) - worked(z, 4)
assert abs(gap.mean() + 1.4) < 0.2, gap.mean()
```

=== code | var-projections-rate | Fifty years, asked twice
skills: var.local-projections
minutes: 10
level: advanced

Here is the table of the last lesson as a picture, at every horizon up to five years. One line is the system with four lags. One is made of twenty regressions with the same four lags, inside their 90 % band. The third is a system with twelve lags.

You know where the three stand after five years. Before you run it, guess when the system with four lags leaves the band.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from statsmodels.tsa.api import VAR

d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
# the level of prices, in %
prices = np.cumsum(y[:, 1])/4
T, p, H = len(y), 4, 20

def look(h):
    # the quarters that have lags behind them and a future ahead
    t = np.arange(p, T - h)
    X = np.column_stack([np.ones(len(t)), y[t]]
                        + [y[t - l] for l in range(1, p + 1)])
    rise = prices[t + h] - prices[t]
    fit = sm.OLS(rise, X).fit(cov_type="HC1")
    # column 3 is today's rate
    return fit.params[3], fit.bse[3]

def system(lags):
    # the rate is last, so one point of it moves nothing else today
    return np.cumsum(VAR(y).fit(lags).ma_rep(H)[:, 1, 2])/4

b, se = np.array([look(h) for h in range(1, H + 1)]).T
short, long = system(4), system(12)

x = np.arange(1, H + 1)
plt.figure(figsize=(6, 3.7))
plt.fill_between(x, b - 1.645*se, b + 1.645*se, color="C1", alpha=0.2)
plt.axhline(0, color="C3", lw=0.8)
for line, word, colour in [(b, "looked up", "C1"),
                           (short[1:], "system, 4 lags", "C2"),
                           (long[1:], "system, 12 lags", "C0")]:
    plt.plot(x, line, color=colour)
    plt.text(H + 0.4, line[-1], word, color=colour, va="center")
plt.xlim(1, H + 8)
plt.xticks([1, 4, 8, 12, 16, 20])
plt.xlabel("quarters after the rate surprised by one point")
plt.ylabel("level of prices, %")

print("quarters looked up (error)  4 lags  12 lags")
for h in (1, 4, 8, 12, 20):
    print(f"{h:8d}{b[h - 1]:+10.2f}  ({se[h - 1]:.2f})"
          f"{short[h]:+8.2f}{long[h]:+9.2f}")
```

The system with twelve lags stays inside the band. The one with four leaves it in the seventh quarter and never returns.

In the first year all three say that prices go *up*, so the price puzzle of [module 3](/lab/vector-autoregression/#var-irf-fevd-02) is still there. What the short system adds is that the rise never ends.

Now the sentence that a good memo does not leave out. Fifty years hold one great wave of inflation, up in the seventies and down in the eighties, and the projection reports what followed in that wave. Drop the surprises of late 1979 to 1982, and it still says −2.7. Keep only those from 1984 on, and it says +0.1, with an error of 1.0.

```python check
assert round(b[19], 2) == -2.55 and round(se[19], 2) == 1.05
out = np.abs(short[1:] - b) > 1.645*se
assert np.argmax(out) == 6 and out[6:].all()
assert np.all(np.abs(long[1:] - b) < 1.645*se)
assert min(b[3], short[4], long[4]) > 0.2
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
def among(keep, h=20):
    t = np.arange(p, T - h)
    t = t[keep[t]]
    X = np.column_stack([np.ones(len(t)), y[t]]
                        + [y[t - l] for l in range(1, p + 1)])
    fit = sm.OLS(prices[t + h] - prices[t], X).fit(cov_type="HC1")
    return round(fit.params[3], 1), round(fit.bse[3], 1)
assert among((when < 1979.75) | (when > 1982.75))[0] == -2.7
assert among(when >= 1984) == (0.1, 1.0)
```

=== interactive | var-projections-dial | Two clouds around one truth
skills: var.local-projections
minutes: 8
level: advanced
param: lags | Lags in both methods | 1 to 8 by 1 | 2
param: horizon | Quarters after the surprise | 1 to 16 by 1 | 8

In this small world you know the truth. There is output and there is a rate, and the rate acts on output only after six quarters. One point of surprise in the rate lowers output by 0.5 after two years.

The code makes 300 records of fifty years. In each of them both methods answer, with the same number of lags. You see the 300 answers of each, and the truth as an upright line. The last column of the output counts the answers within 1.645 spreads of the truth. When they stand around it, that is 90 %.

Stay at two lags and move the horizon from 1 to 16. Then go back to 8 and add lags, one by one. When does the system find the truth?

```python
import numpy as np
import matplotlib.pyplot as plt

p, h = {{lags}}, {{horizon}}
R, T = 300, 200

def world(e, v):
    """Output and a rate; the rate acts six quarters late."""
    out, rate = np.zeros_like(e), np.zeros_like(e)
    for t in range(6, e.shape[1]):
        out[:, t] = 0.7*out[:, t - 1] - 0.4*rate[:, t - 6] + e[:, t]
        rate[:, t] = 0.6*rate[:, t - 1] + 0.2*out[:, t] + v[:, t]
    return np.stack([out, rate], axis=2)

# the truth: one point of surprise in the rate, and nothing else
v = np.zeros((1, 40))
v[0, 6] = 1
truth = world(0*v, v)[0, 6 + h, 0]
rng = np.random.default_rng(3)
z = world(*rng.normal(size=(2, R, T + 60)))[:, 60:]

def solve(X, Y):  # least squares in every record at once
    Xt = X.transpose(0, 2, 1)
    return np.linalg.solve(Xt @ X, Xt @ Y)

def lagged(n):
    return [z[:, p - l:p - l + n] for l in range(1, p + 1)]

# worked out: one step, repeated
one = np.ones((R, T - p, 1))
B = solve(np.concatenate([one] + lagged(T - p), axis=2), z[:, p:])
path = [np.tile([0.0, 1.0], (R, 1))]
for j in range(1, h + 1):
    path.append(sum(
        np.einsum("rij,ri->rj", B[:, 2*l - 1:2*l + 1], path[j - l])
        for l in range(1, min(j, p) + 1)))
system = path[h][:, 0]
# looked up: output h quarters on, given today and the lags
n = T - p - h
X = np.concatenate([one[:, :n], z[:, p:p + n]] + lagged(n), axis=2)
look = solve(X, z[:, p + h:, :1])[:, 2, 0]

bins = np.linspace(-1.1, 0.8, 58)
plt.figure(figsize=(6, 3.7))
for g, colour in [(look, "C1"), (system, "C2")]:
    plt.hist(g, bins, histtype="stepfilled", color=colour, alpha=0.55)
plt.axvline(truth, color="C0")
top = plt.ylim()[1]
plt.text(truth, 1.02*top, "truth", color="C0", ha="center")
plt.text(-1.08, 0.92*top, "worked out", color="C2")
plt.text(-1.08, 0.82*top, "looked up", color="C1")
after = "one quarter" if h == 1 else f"{h} quarters"
plt.xlabel(f"output {after} after one point of the rate")
plt.ylabel("records")
print(f"truth {truth:+.2f}")
print("            middle  spread  near the truth")
for word, g in [("worked out", system), ("looked up", look)]:
    near = np.mean(np.abs(g - truth) < 1.645*g.std())
    print(f"{word:10s}{g.mean():+z8.2f}{g.std():8.2f}{near:16.0%}")
```

At one quarter the clouds lie on each other. At eight, with two lags, the system is sure of itself and wrong. It has never seen anything older than two quarters, so it reports that little happens. The projection is wide, and it stands in the right place.

With six lags the system knows the delay. Its cloud stands on the truth as well, and at long horizons it is the narrower one. Which method is better depends on whether you know that six are enough.

=== read | var-projections-noise | Two chances to be right
skills: var.local-projections
minutes: 11
level: advanced

With two lags the projection was right about a delay of six quarters. Nobody had told it about the sixth lag. How could it know?

It did not know, and it did not need to. It needed one thing only: what the rate answers to. In that world the rate answers to today's output and to its own last value. Both are among the controls. What is left of the rate is then a pure surprise, as good as the toss of a coin. Whatever follows the toss on average is its effect, and you need no theory of output to see it.

::: statement Two chances
Let $\tilde r_t$ be what the controls $w_t$ leave of the rate. The projection has the true response at horizon $h$ if *one* of these holds:

1. The rate answers only to what stands in $w_t$, so $\tilde r_t$ is its pure surprise.
2. Once $r_t$ and $w_t$ are known, nothing older helps to forecast $y_{i,t+h}$.

The system has no such choice. Every horizon runs through all its equations, so all of them must be right.
:::

::: proof Either way one covariance does it
In the first case $\tilde r_t$ is the rate's shock. Write $y_{i,t+h}$ as the true response times $\tilde r_t$, plus other surprises, plus what was known before. $\tilde r_t$ is uncorrelated with the last two. So $\Cov(y_{i,t+h}, \tilde r_t)/\Var(\tilde r_t)$ is the response, however rich the rest may be.

In the second case older lags would get the coefficient zero. Adding them changes nothing, so $\beta_h$ is what it would be with the whole past. By the first lesson that is the response.
:::

Montiel Olea, Plagborg-Møller, Qian and Wolf call this double robustness [@montielolea2024]. The idea is at home in [causal machine learning](/lab/causal-machine-learning/#causalml-robust-twice). In their result the projection's interval keeps its promise even when the missing lags are easy to detect. The interval of a short VAR can fail badly even when they are hard to detect.

## What it costs

Here is the small world again, two years after the surprise, now in 18,000 records. The truth is −0.51.

| Method | Lags | Middle | Spread | Within 1.645 spreads of the truth |
|---|---|---|---|---|
| Worked out | 2 | −0.06 | 0.06 | 0 % |
| Looked up | 2 | −0.50 | 0.11 | 90 % |
| Worked out | 6 | −0.50 | 0.10 | 90 % |
| Looked up | 6 | −0.50 | 0.12 | 90 % |

The last column should say 90 %. It belongs to somebody who knows the spread. The projection's own interval, made from its robust error, does almost as well. With two lags it holds the truth in 89 % of the records.

To repeat one step is a strong idea. If the step is right, it squeezes more out of the data. At sixteen quarters the right system has a spread of 0.08 and the projection one of 0.14, three quarters more.

**A short system is precise about the wrong number.**

## An error that takes care of itself

The residual of a projection over eight quarters holds everything that happens in those eight. The next quarter's residual holds seven of the same. So neighbours resemble each other, and for years the answer was an error corrected for [serial correlation](/lab/ordinary-least-squares/#ols-robust-memory). There is a simpler way: one more lag.

::: statement One more lag, and the plain robust error
Let the series follow a system with $p$ lags, and let the surprises of each quarter have mean zero given those of all other quarters. Put today's other series and $p$ lags into $w_t$, not $p - 1$. Then the products $\tilde r_t\,\xi_{t,h}$, whose sum makes the error of $\hat\beta_h$, are uncorrelated over time. This holds at every horizon.
:::

::: proof A factor that stands alone
With $p$ lags, $\tilde r_t$ is made of the surprises of quarter $t$ alone, and $\xi_{t,h}$ of those of quarters $t + 1$ to $t + h$. Take $s < t$ and multiply:

$$
\tilde r_s\,\xi_{s,h}\,\tilde r_t\,\xi_{t,h}.
$$

The surprises of quarter $s$ stand in the first factor only. The second factor starts at $s + 1$, the other two at $t$ or later. Given all other quarters, the first factor has mean zero, and so has the product.
:::

Why "not $p - 1$"? Today and $p - 1$ lags are all that a forecast needs. The last lag says nothing about the future. Its work is to clean the rate until only a surprise is left.

One persistent series shows it: $\phi = 0.95$, 200 quarters, twelve quarters ahead, 100,000 records. How often does a 90 % interval hold the truth?

| Extra lag | Error | Truth inside |
|---|---|---|
| no | plain robust | 31 % |
| no | corrected for serial correlation | 65 % |
| yes | plain robust | 79 % |

One useless regressor beats the correction that was made for the purpose. Montiel Olea and Plagborg-Møller proved that such intervals are valid with and without a unit root, over a wide range of horizons [@montielolea2021]. Seventy-nine is not ninety, though. In 200 quarters the estimate still leans low, like those of [module 1](/lab/vector-autoregression/#var-from-ar1-to-var-01), and its robust error comes out an eighth too small. With 800 quarters the interval holds the truth in 87 %. Herbst and Johannsen show that many projections are run on short records, how severe the bias can then be, and how to correct it [@herbst2024].

::: pitfall Both chances can fail
Take a system with twelve lags, fitted to the American record, as the truth. Use four lags in both methods, and ask for prices after five years. The system comes within 1.645 spreads of the truth in about 2 % of the records, the projection in about 73 %. The interval that the projection prints holds the truth in about 70 %. That is far better, and it is not 90.
:::

::: practice Who should take which
- You want one number that is as close as possible on average: take the system. In thousands of simulated economies, projections won only for somebody who cares overwhelmingly about bias. For everybody else the best system at short horizons was a [Bayesian one](/lab/vector-autoregression/#var-bayesian-idea) [@li2024].
- You print an interval that people will lean on: take the projection, or a system so long that its interval is as wide. "There is no free lunch" [@montielolea2024].
- Your record is short: trust neither blindly. Kilian and Kim found the projection's interval often less accurate than a bias-adjusted bootstrap of the VAR, and much longer [@kilian2011].
:::

```python check
import numpy as np
import statsmodels.api as sm
def solve(X, Y):
    Xt = X.transpose(0, 2, 1)
    return np.linalg.solve(Xt @ X, Xt @ Y)
def both(z, goal, p, h, total=False):  # worked out, looked up
    R, T, k = z.shape
    def X(n, today):
        now = [z[:, p:p + n]] if today else []
        return np.concatenate([np.ones((R, n, 1))] + now + [
            z[:, p - l:p - l + n] for l in range(1, p + 1)], axis=2)
    B, path = solve(X(T - p, False), z[:, p:]), np.zeros((h + 1, R, k))
    path[0, :, -1] = 1
    for j in range(1, h + 1):
        for l in range(1, min(j, p) + 1):
            A = B[:, 1 + k*(l - 1):1 + k*l]
            path[j] += np.einsum("rij,ri->rj", A, path[j - l])
    y, n = z[:, :, goal], T - p - h
    if total:
        path, y = path.cumsum(0), y.cumsum(1)
    rise, A = y[:, p + h:] - total*y[:, p:p + n], X(n, True)
    W = np.linalg.solve(A.transpose(0, 2, 1) @ A, A.transpose(0, 2, 1))
    b = np.einsum("rkn,rn->rk", W, rise)
    e = rise - np.einsum("rnk,rk->rn", A, b)
    se = np.sqrt((W[:, k]**2*e**2).sum(1)*n/(n - A.shape[2]))
    return path[h, :, goal], b[:, k], se
def printed(b, se, truth):
    return 100*np.mean(np.abs(b - truth) < 1.645*se)
def says(g, truth):
    holds = np.mean(np.abs(g - truth) < 1.645*g.std())
    return round(g.mean(), 2), round(g.std(), 2), round(100*holds)
def world(e, v):
    out, rate = np.zeros_like(e), np.zeros_like(e)
    for t in range(6, e.shape[1]):
        out[:, t] = 0.7*out[:, t - 1] - 0.4*rate[:, t - 6] + e[:, t]
        rate[:, t] = 0.6*rate[:, t - 1] + 0.2*out[:, t] + v[:, t]
    return np.stack([out, rate], axis=2)
v = np.zeros((1, 40))
v[0, 6] = 1
truth = world(0*v, v)[0, 6:, 0]
assert round(truth[8], 2) == -0.51
rng = np.random.default_rng(3)
z = world(*rng.normal(size=(2, 1200, 260)))[:, 60:]
for p, told in [(2, [(-0.06, 0.06, 0), (-0.50, 0.11, 90)]),
                (6, [(-0.50, 0.10, 90), (-0.50, 0.12, 90)])]:
    for g, one in zip(both(z, 0, p, 8)[:2], told):
        got = [g.mean(), g.std(), says(g, truth[8])[2]]
        assert np.allclose(got, one, rtol=0, atol=[0.01, 0.01, 3]), got
far = [says(g, truth[16])[1] for g in both(z, 0, 6, 16)[:2]]
assert np.allclose(far, [0.083, 0.144], atol=0.01), far
assert abs(printed(*both(z, 0, 2, 8)[1:], truth[8]) - 89) < 3
# one persistent series, twelve quarters ahead
h = 12
def persistent(R, T):
    u = rng.normal(size=(R, T + 100))
    x = np.zeros_like(u)
    for t in range(1, T + 100):
        x[:, t] = 0.95*x[:, t - 1] + u[:, t]
    return x[:, 100:]
def inside(x, extra, corrected):
    n = x.shape[1] - 1 - h
    X = np.stack([np.ones((len(x), n)), x[:, 1:1 + n], x[:, :n]][
        :3 if extra else 2], axis=2)
    Y, Xt = x[:, 1 + h:], X.transpose(0, 2, 1)
    W = np.linalg.solve(Xt @ X, Xt)
    b = np.einsum("rkn,rn->rk", W, Y)
    s = W[:, 1]*(Y - np.einsum("rnk,rk->rn", X, b))
    V = (s*s).sum(1)
    for l in range(1, h + 1 if corrected else 1):
        V += 2*(1 - l/(h + 1))*(s[:, l:]*s[:, :-l]).sum(1)
    se = np.sqrt(V*n/(n - X.shape[2]))
    return (100*np.mean(np.abs(b[:, 1] - 0.95**h) < 1.645*se),
            b[:, 1].mean() - 0.95**h, se.mean()/b[:, 1].std())
x = persistent(2000, 200)
for how, share in [((0, 0), 31), ((0, 1), 65), ((1, 0), 79)]:
    assert abs(inside(x, *how)[0] - share) < 3, (how, inside(x, *how))
low, small = inside(x, 1, 0)[1:]
assert low < -0.06 and 0.84 < small < 0.91, (low, small)
assert abs(inside(persistent(1000, 800), 1, 0)[0] - 87) < 3
# an America with twelve lags, asked with four
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
T, q, R = len(y), 12, 400
X = np.column_stack([np.ones(T - q)]
                    + [y[q - l:T - l] for l in range(1, q + 1)])
B = np.linalg.lstsq(X, y[q:], rcond=None)[0]
u = y[q:] - X @ B
P = np.linalg.cholesky(u.T @ u/(T - q - 37))
z = np.zeros((R, T + 60, 3))
z[:, :q] = y[:q]
for t in range(q, T + 60):
    past = np.concatenate([z[:, t - l] for l in range(1, q + 1)], axis=1)
    z[:, t] = B[0] + past @ B[1:] + rng.normal(size=(R, 3)) @ P.T
truth = both(y[None], 1, 12, 20, True)[0][0]
a, b, se = both(z[:, 60:], 1, 4, 20, True)
assert says(a, truth)[2] <= 5 and abs(says(b, truth)[2] - 73) < 6
assert abs(printed(b, se, truth) - 70) < 5, printed(b, se, truth)
```

=== codechallenge | var-projections-look | Write the projection yourself
skills: var.local-projections
minutes: 12
level: advanced

One record of 400 quarters from the small world. Column 0 of `y` is output, column 1 the rate. The rate acts after six quarters, and after eight quarters one point of it has lowered output by 0.51.

Write `look(h, p)`. It regresses output `h` quarters ahead on a constant, today's output and rate, and `p` lags of both. It returns the coefficient of today's rate and its robust error (`HC1`). The tests then hold it against a system with the same two lags.

```python starter
import numpy as np
import statsmodels.api as sm

rng = np.random.default_rng(2)
T = 460
e, v = rng.normal(size=(2, T))
out, rate = np.zeros(T), np.zeros(T)
for t in range(6, T):
    out[t] = 0.7*out[t - 1] - 0.4*rate[t - 6] + e[t]
    rate[t] = 0.6*rate[t - 1] + 0.2*out[t] + v[t]
y = np.column_stack([out, rate])[60:]

def look(h, p):
    # the quarters that have p lags behind them and h quarters ahead
    t = np.arange(p, len(y) - h)
    # a constant, y today, then y one, two, ... quarters ago
    X = ...
    # output at t + h on X, with cov_type="HC1"
    fit = ...
    return ..., ...
```

```python tests
from statsmodels.tsa.api import VAR
def right(h, p):
    t = np.arange(p, len(y) - h)
    X = np.column_stack([np.ones(len(t)), y[t]]
                        + [y[t - l] for l in range(1, p + 1)])
    fit = sm.OLS(y[t + h, 0], X).fit(cov_type="HC1")
    return fit.params[2], fit.bse[2]
assert len(look(1, 1)) == 2, "return two numbers: coefficient and error"
for h, p in [(1, 1), (8, 2), (12, 4)]:
    b, se = look(h, p)
    assert np.isclose(b, right(h, p)[0]), "the coefficient of today's rate"
    assert np.isclose(se, right(h, p)[1]), "the error with HC1"
system = VAR(y).fit(2).ma_rep(12)[:, 0, 1]
print("output after one point, two lags in both:")
print("quarters   truth   looked up   worked out")
for h, truth in [(4, 0.0), (8, -0.51), (12, -0.19)]:
    b, se = look(h, 2)
    print(f"{h:5d}   {truth:+8.2f}  {b:+.2f} ({se:.2f})  {system[h]:+8.2f}")
```

```python solution
import numpy as np
import statsmodels.api as sm

rng = np.random.default_rng(2)
T = 460
e, v = rng.normal(size=(2, T))
out, rate = np.zeros(T), np.zeros(T)
for t in range(6, T):
    out[t] = 0.7*out[t - 1] - 0.4*rate[t - 6] + e[t]
    rate[t] = 0.6*rate[t - 1] + 0.2*out[t] + v[t]
y = np.column_stack([out, rate])[60:]

def look(h, p):
    t = np.arange(p, len(y) - h)
    X = np.column_stack([np.ones(len(t)), y[t]]
                        + [y[t - l] for l in range(1, p + 1)])
    fit = sm.OLS(y[t + h, 0], X).fit(cov_type="HC1")
    return fit.params[2], fit.bse[2]
```

hint: `y[t]` with an array `t` gives both columns for all these quarters. `y[t - 1]` gives them one quarter earlier.
hint: Stack `np.ones(len(t))`, `y[t]` and `y[t - l]` for `l` from 1 to `p` with `np.column_stack`.
hint: The columns are constant, output, rate, lags. Return `fit.params[2]` and `fit.bse[2]`.
success: With two lags the projection found an effect that starts after six. Only the rate's own equation had to be right.

=== code | var-projections-state | A calendar that means nothing
skills: var.state-dependence
minutes: 12
level: advanced

Does a rise in the rate bite harder when many are out of work already? A projection makes the question easy: split the record and run it twice.

::: statement What the two halves estimate
Let $S_t$ be 1 if unemployment stood above 6.5 % in the quarter before, and 0 otherwise. In

$$
y_{i,t+h} = S_t\left(\beta_h^1r_t + c_1'w_t\right) + (1 - S_t)\left(\beta_h^0r_t + c_0'w_t\right) + \xi_{t,h}
$$

let the controls leave nothing of the rate but a pure surprise, in both halves. The regression falls apart into one for each value of $S_t$. So $\beta_h^1$ is what follows one point of surprise in quarters that *began* with high unemployment, on an average in which large surprises count most. It is not what unemployment does to the power of the rate.
:::

Two years after one point of surprise, output is 1.29 % lower where unemployment was high (error 0.44). Elsewhere it is 0.45 % lower (error 0.34). One is significant, the other is not. The memo writes itself: *policy bites in a slump*.

Before you sign, take the calendar of high unemployment and push it along by twelve quarters, by thirteen, and so on. What falls off the end comes in again at the beginning. Each is a calendar with slumps of the same length, and it means nothing. Out of 100 such calendars, how many show a difference as large as 0.84?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
# the level of output, in %
output = np.cumsum(y[:, 0])/4
# unemployment in the quarter before
slump = (d["unemp"].to_numpy() > 6.5)[:-1]

T, p, h = len(y), 4, 8
t = np.arange(p, T - h)
X = np.column_stack([np.ones(len(t)), y[t]]
                    + [y[t - l] for l in range(1, p + 1)])
rise = output[t + h] - output[t]

def bite(rows):
    A, q = X[rows], rise[rows]
    W = np.linalg.solve(A.T @ A, A.T)
    b = W @ q
    e = q - A @ b
    n, k = A.shape
    return b[3], np.sqrt(W[3]**2 @ e**2*n/(n - k))

def compare(calendar):
    (a, ea), (b, eb) = bite(calendar[t]), bite(~calendar[t])
    return a - b, (a - b)/np.hypot(ea, eb)

print("high unemployment: {:+.2f} ({:.2f})".format(*bite(slump[t])))
print("low unemployment:  {:+.2f} ({:.2f})".format(*bite(~slump[t])))
real, t_real = compare(slump)
false = np.array([compare(np.roll(slump, k))
                  for k in range(12, T - 11)])
wide = np.mean(np.abs(false[:, 0]) >= abs(real))
star = np.mean(np.abs(false[:, 1]) > 1.96)
print(f"difference {real:+.2f}, t = {t_real:.1f}")
print(f"{wide:.0%} of {len(false)} false calendars differ as much")
print(f"{star:.0%} of them pass a test at 5 %")

plt.figure(figsize=(6, 3.7))
plt.hist(false[:, 0], bins=30, color="C3")
plt.axvline(real, color="C1")
top = plt.ylim()[1]
plt.ylim(0, 1.2*top)
plt.text(real + 0.1, 1.08*top, "the real calendar", color="C1")
plt.xlabel("effect in slumps minus effect elsewhere, % of output")
plt.ylabel("false calendars")
```

More than half of the false calendars differ as much. The real one stands where the crowd is thickest. And a test that should call 5 of 100 real calls 12, because the record holds four slumps and not 57 separate quarters. The idea comes from [experiments](/lab/experiments-discontinuities-synthetic-control/#design-experiment-tea), where the false calendars are the other tosses of one coin.

The difference also hangs on two choices that nobody defended. Draw the line at 6.0 % in place of 6.5, and it is +0.06. Look one year ahead in place of two, and it is −0.13.

Now suppose that the difference had been beyond doubt. It would still not be *because of* unemployment. The slumps are 1961, 1975 to 1978, 1980 to 1987 and 1991 to 1994. (The one of 2009 came too late for a look two years ahead.) Two thirds of the rate's squared surprises in them fall into three years, 1980 to 1982. Nobody drew those years by lot.

::: pitfall Two traps behind one split
**Two verdicts are not a comparison.** "Significant here, not significant there" says nothing about the difference. Print the difference and its error.

**The state can move with the shock.** If a large shock itself ends the slump or starts one, the two halves describe small shocks only. In simulations the answers were off by as much as 82 % [@goncalves2024].
:::

The literature is split as well. For government spending, Auerbach and Gorodnichenko found much larger effects in recessions [@auerbach2012]. Ramey and Zubairy took a longer American record, with great wars and deep recessions. They found effects below one for one, whatever the slack [@ramey2018].

```python check
assert [round(v, 2) for v in bite(slump[t])] == [-1.29, 0.44]
assert [round(v, 2) for v in bite(~slump[t])] == [-0.45, 0.34]
assert round(abs(real), 2) == 0.84 and slump[t].sum() == 57
assert 0.55 < wide < 0.62 and round(100*star) == 12
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
turns = np.flatnonzero(np.diff(np.r_[0, slump.astype(int), 0]))
spells = [(int(when[a]), int(when[b - 1]))
          for a, b in turns.reshape(-1, 2)]
assert spells == [(1961, 1961), (1975, 1978), (1980, 1987),
                  (1991, 1994), (2009, 2009)]
# the last one has no quarter in the regression
assert when[t].max() < 2009 and np.sum(np.diff(np.r_[0, slump[t]]) > 0) == 4
def other(line, h):  # the difference with another line or horizon
    state, t = (d["unemp"].to_numpy() > line)[:-1], np.arange(p, T - h)
    X = np.column_stack([np.ones(len(t)), y[t]]
                        + [y[t - l] for l in range(1, p + 1)])
    b = [np.linalg.lstsq(X[s], (output[t + h] - output[t])[s],
                         rcond=None)[0][3] for s in (state[t], ~state[t])]
    return round(b[0] - b[1], 2)
assert (other(6.5, 8), other(6.0, 8), other(6.5, 4)) == (-0.84, 0.06, -0.13)
A = np.delete(X, 3, axis=1)
r = X[:, 3] - A @ np.linalg.lstsq(A, X[:, 3], rcond=None)[0]
early = (when[t] >= 1980) & (when[t] < 1983)
part = (r[slump[t] & early]**2).sum()/(r[slump[t]]**2).sum()
assert abs(part - 2/3) < 0.03
```

=== quiz | var-projections-lags | The same number twice
skills: var.local-projections
minutes: 4
level: advanced

A VAR with four lags holds output, prices and the rate, with the rate last. You want one regression that gives exactly its response of prices after one quarter. What stands on the right-hand side, besides a constant?

- [ ] Today's rate and four lags of all three. :: Today's output and prices are missing. The rate would be paid for what it only answered to.
- [ ] Today's three series and four lags of all three. :: This is one equation of a VAR with *five* lags. Close, but not the same digits.
- [x] Today's three series and three lags of all three. :: For the next quarter, today is the first lag. One and three make four.
- [ ] None can do it, because responses are worked out and not estimated. :: After one quarter nothing has been repeated yet. The response is a plain coefficient.
hint: Write down the VAR's equation for prices in the *next* quarter and count.
explain: The equation for $y_{t+1}$ in a VAR with four lags has $y_t, y_{t-1}, y_{t-2}, y_{t-3}$ on the right. The coefficient of today's rate is the response, because the rate is last and moves nothing else today.

=== numeric | var-projections-gap | What the gap is made of
skills: var.local-projections
minutes: 4
level: advanced

A very long record of one series. The projection says that a surprise of 1 leaves 0.9 after one quarter and 0.60 after two. A system with two lags gives the same two numbers. How large is the coefficient of its second lag?

answer: −0.21
tol: 0.005
hint: Two roads lead two quarters ahead: twice through the first lag, once through the second.
explain: The response after two quarters is $\phi_1^2 + \phi_2$. So $\phi_2 = 0.60 - 0.81 = -0.21$. A system that knows the first coefficient only would say 0.81, and the gap is exactly what it forgot.

```python check
answer = 0.60 - 0.9**2
# the system with these two lags gives 0.9 and then 0.60
first = 0.9*1
second = 0.9*first + answer*1
assert abs(second - 0.60) < 1e-12
```

=== multi | var-projections-trust | Which would you sign?
skills: var.local-projections, var.state-dependence
minutes: 5
level: advanced

A colleague has written these sentences into a draft. Choose every one that is right.

- [x] "The rate acts after six quarters, and a projection with two lags can still find the effect." :: Yes, if two lags hold everything that the rate answers to.
- [ ] "System and projection agree at every horizon, so the shock is identified." :: They share the assumption about the order. If it is wrong, they agree on a wrong answer.
- [ ] "My projection holds a lag to spare. Its residuals over eight quarters are correlated, so its plain robust error is wrong." :: The residuals are correlated. With the spare lag the products that make the error are not.
- [x] "With the same lags in both, the system usually gives the narrower band at long horizons." :: It repeats one well-measured step. Whether that band stands in the right place is another matter.
- [ ] "The effect is significant in slumps and not elsewhere, so slumps matter." :: Two verdicts are not a comparison. The difference needs its own error.
hint: Two of the five are right.
explain: The first two sentences are about *what* is estimated, the next two about how well. The last one mixes up two tests with one.

=== case | var-projections-slump | "Spend in the next slump"
skills: var.state-dependence, var.local-projections
minutes: 8
level: advanced

You advise a ministry of finance. A note on the table reads: "In a slump, one euro of spending raises output by 1.6 euros after two years. Otherwise the effect is not significant. Keep the money for the next slump."

| Output after two years, per euro | Estimate | Error |
|---|---|---|
| Quarters in a slump (44) | 1.6 | 0.5 |
| Other quarters (156) | 0.7 | 0.4 |

Below the table: "Projection with four lags. A quarter is in a slump if growth over the *following* four quarters is negative."

step: The first row has a t of 3.2, the second one of 1.75. Does spending work in slumps only?
- [x] Test the difference: 0.9 with an error of 0.64. :: That is 1.4 errors from zero. The table does not carry the word "only".
- [ ] Yes, because only the first one passes the test at 5 %. :: One is above the line and the other just below it. That says little about the distance between them.
- [ ] No. 0.7 is above zero as well. :: True, but the note's advice rests on the difference, and that has not been tested.
explain: The errors of two unrelated estimates add up like the sides of a right angle: √(0.5² + 0.4²) = 0.64.

step: Now read the line below the table once more. What is wrong with this definition of a slump?
- [ ] It should use unemployment, which people understand, and not growth. :: Either can be defended. The flaw is elsewhere.
- [ ] 44 quarters are too few to call anything a state. :: They are few, but with 440 the definition would be as wrong.
- [x] It uses what happened *after* the spending. :: Spending that works lifts growth and takes its own quarter out of the slumps.
explain: A state has to be known before the shock. Here the outcome chooses the group, so both rows are distorted, and no error in the table says so.

step: The authors use last quarter's unemployment instead. Now the rows read 1.3 (0.5) and 0.8 (0.4), and the 44 quarters come from four slumps. What may the note say?
- [ ] "Spending works better in a slump, by half a euro." :: 0.5 with an error of 0.64 is less than one error from zero.
- [x] "Spending raised output. Slack may matter or not." :: Both sentences stand on the table. Four slumps cannot tell more.
- [ ] "Slack makes no difference to what spending does." :: Four slumps cannot show a difference, and so they cannot rule one out.
explain: Published work disagrees on the very same question. What decides is more slumps, not more quarters: longer records, or many countries whose slumps do not coincide.
