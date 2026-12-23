---
course: coint
module: vecm
title: 4 · Vector error correction: who moves?
summary: When a gap opens between tied series, one of them gives way, and the other carries what stays.
---

=== read | coint-vecm-guide | Two falls of the same size
skills: coint.vecm
minutes: 12
level: applied
figure: coint/pull

Twice in fifty years American output fell by 1.3 per cent in one quarter: at the end of 1960 and at the end of 1981.

A year after the first fall, output stood 6 per cent higher. A year after the second, it had lost another 1.4 per cent.

Could anybody have told the two apart on the day?

| Changes in logarithms, times 100 | Output | Consumption | Output over the next year |
|---|---|---|---|
| 1960, fourth quarter | −1.3 | +0.1 | +6.1 |
| 1981, fourth quarter | −1.3 | −0.8 | −1.4 |

The shoppers could. In 1960 they went on buying, and in 1981 they had begun to cut back.

Two quarters prove nothing. The record holds six falls of more than 1 % with a full year behind them. Where consumption lost less than half a per cent, output stood 4.5 % higher a year later, on average. Where it lost more, 0.7 %.

Six are still few. But consumption and output are tied, and a tie turns the matter into a regression over all quarters. **When the gap between two tied series opens, which of them moves to close it?**

## Ask each series

Consumption rose from 63 to 71 per cent of output in these years, both in constant dollars. Take that slow drift out of the logarithm of the share, and what is left is the gap $z_t$. By the test of module 1 it comes home, with p = 0.03. The end of this lesson says how thin that is. Now explain each series' change by the last gap, along with two past changes of both:

| | Closes each quarter | Standard error |
|---|---|---|
| Consumption | 0.00 of the gap | 0.04 |
| Output | 0.10 of the gap | 0.04 |

Output does the work, as the follower does in the picture. The two numbers are called **loadings**, or adjustment coefficients, and equations of this kind **error correction**. Ordinary least squares will do. The slope of a tie is learned so fast that the gap may be treated as given. This is the second step of Engle and Granger [@engle1987].

## The one that stands still carries what stays

::: statement Two series, one tie
Let the gap $z_t = c_t - y_t$ be measured from its home, and let

$$ {#eq:pair}
\begin{aligned}
\Delta c_t &= a_c z_{t-1} + e_t,\\
\Delta y_t &= a_y z_{t-1} + u_t,
\end{aligned}
$$

where the surprises $e_t$ and $u_t$ have mean zero and are independent from quarter to quarter. Let $s = a_y - a_c$ lie between 0 and 2. Then the gap comes home, $z_t = (1-s)z_{t-1} + e_t - u_t$. And

$$ {#eq:walk}
w_t = \frac{a_y c_t - a_c y_t}{s}
$$

is a random walk that both share: $c_t = w_t - \frac{a_c}{s}z_t$ and $y_t = w_t - \frac{a_y}{s}z_t$.
:::

::: proof The gap cancels
Subtract the second equation from the first. The change of the gap is $(a_c - a_y)z_{t-1} + e_t - u_t$, which gives its law.

Now take $a_y$ times the first less $a_c$ times the second. The gap enters with $a_y a_c - a_c a_y = 0$. So $\Delta w_t = (a_y e_t - a_c u_t)/s$ holds surprises only.

Last, $c_t - w_t = \frac{(a_y - a_c)c_t - a_y c_t + a_c y_t}{s} = -\frac{a_c}{s}(c_t - y_t)$, and the same steps give $y_t - w_t$.
:::

What stays weighs the two crosswise: the weight of $c$ is the share that $y$ closes. If consumption never gives way, then $a_c = 0$ and $w_t = c_t$. Books then call consumption *weakly exogenous*. Each step of consumption stays, and a step of output that consumption does not share is taken back. With past changes in the equations the size of a step is another, but the weights are the same.

Cochrane read American data in this way in 1994 [@cochrane1994]. In them, shocks to output that leave consumption where it was are almost entirely transitory. His reason is plain: people who go on spending must think that the loss will pass.

::: pitfall Who moves is not who causes
Output comes back after the gap has opened. That does not mean that shoppers pulled it back. They may have seen the recovery coming. Campbell and Shiller show that adjusting to another series and foreseeing it lead to the same equations [@campbell1988]. No loading tells them apart. To say what pushes what, a shock needs [a name](/lab/vector-autoregression/#var-identification-four).
:::

::: practice Before you say who moves
- Print the loading of every series with its error, the zeros too.
- Say how the gap was made, and make it in another way as well. With the slope of 1.075 from module 2, output closes 0.11. With the plain share, drift and all, neither closes a share worth naming.
- Do not hide the weak side. The p of 0.03 belongs to a test without past changes, which the criterion chose. With the two that stand in the table it is 0.13. And the free search of module 3 misses this tie: its trace is 13.7, and the line is 15.5. With the drift inside the tie it is 16.9 against 25.9.
- Ask again at a longer distance. Over four years it is consumption that gives way, by 0.8 of the gap, and output closes 0.2. In worlds where output alone gives way, figures as far off as these come up in 7 of 100. So the headline of this lesson stands, but not by much.
:::

```python check
import warnings
import numpy as np
import statsmodels.api as sm
from statsmodels.tsa.stattools import adfuller
from statsmodels.tsa.vector_ar.vecm import coint_johansen
warnings.simplefilter("ignore")
us = sm.datasets.macrodata.load_pandas().data
when = us["year"].to_numpy() + us["quarter"].to_numpy()/10
c, y = (100*np.log(us[k].to_numpy()) for k in ("realcons", "realgdp"))
for q, dy, dc, later in ((1960.4, -1.3, 0.1, 6.1), (1981.4, -1.3, -0.8, -1.4)):
    i = np.flatnonzero(np.isclose(when, q))[0]
    got = (y[i] - y[i - 1], c[i] - c[i - 1], y[i + 4] - y[i])
    assert np.allclose(got, (dy, dc, later), atol=0.051), got
fell = np.flatnonzero(np.diff(y)[:-4] < -1) + 1
held = c[fell] - c[fell - 1] > -0.5
next_year = y[fell + 4] - y[fell]
assert len(fell) == 6 and round(next_year[held].mean(), 1) == 4.5 and round(next_year[~held].mean(), 1) == 0.7
share = (us["realcons"]/us["realgdp"]).to_numpy()
assert share[0].round(2) == 0.63 and share[-1].round(2) == 0.71
T = len(c)
line = np.column_stack([np.ones(T), np.arange(T)])
off = lambda v, X: v - X @ np.linalg.lstsq(X, v, rcond=None)[0]
assert adfuller(c - y, regression="ct")[1].round(2) == 0.03
assert adfuller(c - y, regression="ct", maxlag=2, autolag=None)[1].round(2) == 0.13
def loadings(z, p=2):
    d = np.diff(np.column_stack([c, y]), axis=0)
    X = np.column_stack([z[p:-1], np.ones(T - 1 - p)] + [d[p - j:len(d) - j] for j in range(1, p + 1)])
    B = np.linalg.lstsq(X, d[p:], rcond=None)[0]
    e = d[p:] - X @ B
    return B[0], np.sqrt(np.linalg.inv(X.T @ X)[0, 0]*(e**2).sum(0)/(len(e) - X.shape[1]))
a, se = loadings(off(c - y, line))
assert np.allclose(a, (0.00, 0.10), atol=0.006) and np.allclose(se, 0.04, atol=0.004)
a, _ = loadings(off(c, np.column_stack([np.ones(T), y])))
assert abs(a[1] - 0.11) < 0.005
a, se = loadings(c - y - (c - y).mean())
assert np.all(abs(a) < 0.02) and np.all(abs(a/se) < 1.5)
j = coint_johansen(np.column_stack([c, y]), 0, 2)
assert abs(j.lr1[0] - 13.7) < 0.05 and abs(j.cvt[0, 1] - 15.5) < 0.05
d = np.diff(np.column_stack([c, y]), axis=0)
Z = np.column_stack([np.ones(T - 3), d[1:-1], d[:-2]])
now, level = (off(v, Z) for v in (d[2:], np.column_stack([c, y, np.arange(T)])[2:-1]))
R2 = np.linalg.eigvals(np.linalg.solve(level.T @ level, level.T @ now @ np.linalg.solve(now.T @ now, now.T @ level)))
assert abs(-len(now)*np.log(1 - np.sort(R2.real)[1:]).sum() - 16.9) < 0.05
z = off(c - y, line)[:-16]
X = np.column_stack([np.ones(len(z)), z])
far = [np.linalg.lstsq(X, v[16:] - v[:-16], rcond=None)[0][1] for v in (c, y)]
assert np.allclose(far, (-0.81, 0.19), atol=0.006), far
rng = np.random.default_rng(1)
ac, ay = -0.05, 0.15
e = rng.normal(size=(5000, 2))
p = np.zeros((5000, 2))
for t in range(1, 5000):
    g = p[t - 1, 0] - p[t - 1, 1]
    p[t] = p[t - 1] + np.array([ac, ay])*g + e[t]
w, g = (ay*p[:, 0] - ac*p[:, 1])/(ay - ac), p[:, 0] - p[:, 1]
assert np.allclose(np.diff(w), (ay*e[1:, 0] - ac*e[1:, 1])/(ay - ac))
assert np.allclose(p[:, 0], w - ac/(ay - ac)*g) and np.allclose(p[:, 1], w - ay/(ay - ac)*g)
```

=== interactive | coint-vecm-lab | Push one of them
skills: coint.vecm
minutes: 6
level: applied
param: ada | Share of the gap that Ada closes | 0 to 0.3 by 0.02 | 0
param: ben | Share of the gap that Ben closes | 0 to 0.3 by 0.02 | 0.1
param: push | Whom to push (1 = Ada, 2 = Ben) | 1 to 2 by 1 | 2

Ada and Ben are on the leash again. Every day each of them closes a share of the distance between them. Now push one of them forward by one step, and let nothing else happen.

At first only Ben gives way. Push Ben, then push Ada. After that let both give way, with different shares, and guess where they will stand before you move the slider.

```python
import numpy as np
import matplotlib.pyplot as plt

ada, ben, push = {{ada}}, {{ben}}, int({{push}})
days = 40

# one column for Ada, one for Ben
place = np.zeros((days + 1, 2))
place[0, push - 1] = 1
for t in range(days):
    gap = place[t, 0] - place[t, 1]
    place[t + 1] = place[t] + np.array([-ada*gap, ben*gap])

plt.figure(figsize=(6, 3.7))
plt.plot(place[:, 0], color="C0", label="Ada")
plt.plot(place[:, 1], color="C1", label="Ben")
plt.ylim(-0.08, 1.08)
plt.xlabel("days after the push")
plt.ylabel("steps from where they stood")
if ada + ben > 0:
    # crosswise: Ada counts by the share that Ben closes
    end = (ben*place[0, 0] + ada*place[0, 1])/(ada + ben)
    plt.axhline(end, color="C3", ls="--", label="where they end")
    print(f"together they close {ada + ben:.0%} of the gap a day")
    print(f"of the push, {end:.0%} stays")
else:
    print("nobody gives way: there is no tie, and the push stays whole")
plt.legend()
```

While only Ben gives way, a push of Ben is taken back, and a push of Ada takes both along for good. When both give way, they meet in between, nearer to the one who gives way less.

These are the crosswise weights of the lesson before. Ada's place counts by the share that Ben closes, and Ben's by the share that Ada closes. Whoever yields least decides where the pair goes.

=== code | coint-vecm-worked | When the shoppers do not blink
skills: coint.vecm
minutes: 14
level: applied

American consumption and output, 1959 to 2009. The code finds out who closes the gap. Then it lets output fall 1 % short of what was expected. It does so twice: while consumption stays on course, and while consumption falls by 1 % as well.

How much of each fall is left after ten years? The bands show how sure fifty years of data can be. They come from 400 [bootstrap](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide) worlds, each made from the fitted equations and reshuffled surprises.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

us = sm.datasets.macrodata.load_pandas().data
pair = 100*np.log(us[["realcons", "realgdp"]].to_numpy())
T, lags = len(pair), 2
drift = np.column_stack([np.ones(T), np.arange(T)])
flat = np.linalg.pinv(drift)

def fit(Y):
    # Y: worlds x quarters x (consumption, output)
    share = Y[:, :, 0] - Y[:, :, 1]
    gap = share - share @ flat.T @ drift.T
    d = np.diff(Y, axis=1)
    X = [gap[:, lags:-1, None], np.ones((len(Y), T - 1 - lags, 1))]
    X += [d[:, lags - j:T - 1 - j] for j in range(1, lags + 1)]
    X, now = np.concatenate(X, axis=2), d[:, lags:]
    Xt = X.transpose(0, 2, 1)
    B = np.linalg.solve(Xt @ X, Xt @ now)
    return B, now - X @ B

def run(B, start, shocks, line):
    # the levels, step by step, for every world
    path = list(start)
    for t in range(shocks.shape[1]):
        gap = path[-1][:, 0] - path[-1][:, 1] - line[t]
        x = [gap[:, None], np.ones((len(gap), 1))]
        x += [path[-j] - path[-j - 1] for j in range(1, lags + 1)]
        step = (np.concatenate(x, axis=1)[:, None] @ B)[:, 0]
        path.append(path[-1] + step + shocks[:, t])
    return np.stack(path, axis=1)

def follow(B, surprise, quarters=40):
    calm = B.copy()
    calm[:, 1] = 0
    shocks = np.zeros((len(B), quarters + 1, 2))
    shocks[:, 0] = surprise
    start = [np.zeros((len(B), 2))]*(lags + 1)
    return run(calm, start, shocks, np.zeros(quarters + 1))[:, lags + 1:]

B, left = fit(pair[None])
print("closed of the gap in a quarter")
print(f"  by consumption  {-B[0, 0, 0]:.2f}")
print(f"  by output       {B[0, 0, 1]:.2f}\n")

# bootstrap worlds of the same length
rng = np.random.default_rng(1)
worlds = 400
pick = rng.integers(0, left.shape[1], size=(worlds, T - lags - 1))
start = [np.tile(pair[i], (worlds, 1)) for i in range(lags + 1)]
line = drift @ flat @ (pair[:, 0] - pair[:, 1])
Bs, _ = fit(run(np.repeat(B, worlds, axis=0), start, left[0][pick],
                line[lags:]))
print(f"in worlds made with {B[0, 0, 1]:.2f}")
print(f"  the same regression finds {Bs[:, 0, 1].mean():.2f}\n")

plt.figure(figsize=(6, 3.7))
ends = []
for name, surprise, color in [
        ("consumption stays on course", (0, -1), "C1"),
        ("consumption falls too", (-1, -1), "C2")]:
    path = follow(B, surprise)[0, :, 1]
    many = follow(Bs, surprise)[:, :, 1]
    low, high = np.quantile(many, [0.025, 0.975], axis=0)
    ends.append((path[-1], many[:, -1]))
    plt.plot(path, color=color, label=name)
    plt.fill_between(range(41), low, high, color=color, alpha=0.2)
    print(f"output, if {name}:")
    after = (4, 8, 20, 40)
    print("  years " + "".join(f"{q // 4:7d}" for q in after))
    print("  %     " + "".join(f"{path[q]:7.2f}" for q in after))
    print(f"  after ten, 95 %: {low[40]:.1f} to {high[40]:.1f}")
# what the shoppers' part changes, world by world
low, high = np.quantile(ends[1][1] - ends[0][1], [0.025, 0.975])
print(f"the difference after ten {ends[1][0] - ends[0][0]:.1f}")
print(f"  95 %: {low:.1f} to {high:.1f}")
plt.axhline(0, color="C3", ls="--")
plt.legend()
plt.xlabel("quarters after the surprise")
plt.ylabel("output against its old course, %")
```

A fall that consumption does not share is half gone after two years, and nearly all gone after ten. A fall that it shares grows to 2 %, and 1.8 % stays.

The bands say how much to believe. After ten years the first fall may have vanished or may stand there whole: the interval runs from −1.1 to 1.1. How much of a fall stays is not known. How much more stays when the shoppers give way as well is known: **1.8 % of output**, and that interval runs from 1.1 to 2.5.

One line of the output deserves a second look. The worlds were made with a loading of 0.10, and in them the same regression finds 0.14 on average. It is the [good actor](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide) of module 1: a short record exaggerates the way home. So the true share may well be nearer to 0.06 than to 0.10. Half of the first fall is then gone after three and a half years and not after two, and 14 % of it is left after ten.

The bands lean the same way, and they are too narrow. In worlds made with a loading of 0.06 the first holds the truth in 90 of 100, and the second in 83. The interval of the difference holds it in 96. Kilian's bootstrap takes the exaggeration out first [@kilian1998]. With it the first interval runs from −3.3 to 1.2, and the difference from 0.5 to 2.8. The difference survives. The level does not.

```python check
assert abs(B[0, 0, 0]) < 0.005 and abs(B[0, 0, 1] - 0.10) < 0.006
a, b = follow(B, (0, -1))[0, :, 1], follow(B, (-1, -1))[0, :, 1]
assert abs(a[8] + 0.49) < 0.01 and abs(a[40] + 0.04) < 0.01
assert abs(b[40] + 1.82) < 0.01 and b[4] < -2
la, ha = np.quantile(follow(Bs, (0, -1))[:, 40, 1], [0.025, 0.975])
lb, hb = np.quantile(follow(Bs, (-1, -1))[:, 40, 1], [0.025, 0.975])
assert abs(la + 1.1) < 0.15 and abs(ha - 1.1) < 0.12, (la, ha)
assert abs(hb + 1.0) < 0.15 and lb < -2.4, (lb, hb)
assert np.allclose((ends[1][0] - ends[0][0], low, high), (-1.8, -2.5, -1.1), atol=0.12), (low, high)
assert np.mean(Bs[:, 0, 1] > -Bs[:, 0, 0]) > 0.95
assert abs(Bs[:, 0, 1].mean() - 0.143) < 0.006, Bs[:, 0, 1].mean()
less = B.copy()
less[0, 0, 1] = 0.06
b, _ = fit(run(np.repeat(less, worlds, axis=0), start, left[0][pick],
               line[lags:]))
assert abs(b[:, 0, 1].mean() - 0.10) < 0.01, b[:, 0, 1].mean()
slow = follow(less, (0, -1))[0, :, 1]
assert np.argmax(slow > -0.5) == 14 and round(slow[40], 2) == -0.14
# the exaggeration taken out first: correct, redraw, correct again
def redraw(B, R, r):
    pick = r.integers(0, left.shape[1], size=(R, T - lags - 1))
    return fit(run(np.repeat(B, R, axis=0), [np.tile(pair[i], (R, 1)) for i in range(lags + 1)],
                   left[0][pick], line[lags:]))[0]
r = np.random.default_rng(12)
lean = redraw(B, 3000, r).mean(0) - B[0]
true = redraw(B - lean, 3000, r) - lean
one, two = (follow(true, s)[:, 40, 1] for s in ((0, -1), (-1, -1)))
got = np.r_[np.quantile(one, [0.025, 0.975]), np.quantile(two - one, [0.025, 0.975])]
assert np.allclose(got, (-3.3, 1.2, -2.8, -0.5), atol=0.3), got
# four years ahead, in worlds where output alone gives way
def far(Y):
    z = Y[:, :, 0] - Y[:, :, 1]
    z = (z - z @ flat.T @ drift.T)[:, :-16]
    z = z - z.mean(1, keepdims=True)
    return [(z*(Y[:, 16:, j] - Y[:, :-16, j])).sum(1)/(z*z).sum(1) for j in (0, 1)]
R = 3000
pick = rng.integers(0, left.shape[1], size=(R, T - lags - 1))
W = run(np.repeat(B, R, axis=0), [np.tile(pair[i], (R, 1)) for i in range(lags + 1)],
        left[0][pick], line[lags:])
(c4,), (y4,) = far(pair[None])
c, y = far(W)
assert abs(c4 + 0.81) < 0.01 and abs(y4 - 0.19) < 0.01
assert abs(np.mean((c <= c4) & (y <= y4)) - 0.066) < 0.012
```

=== codechallenge | coint-vecm-challenge | What stays of a point of inflation?
skills: coint.vecm
minutes: 14
level: applied

Back to Germany, where the bond rate less inflation comes home. Which of the two gives way?

Fit both equations with one least squares: `B` has a column for each series, and its first row holds the loadings on the last gap. Then send two surprises through the system with `follow`. Let `stays` be what is left in inflation, 60 quarters after a surprising point of inflation. Let `add` be what a surprising point in the bond rate has added to inflation by then.

```python starter
import numpy as np
import statsmodels.api as sm

de = sm.datasets.interest_inflation.load_pandas().data
rate, raw = 100*de["R"].to_numpy(), 400*de["Dp"].to_numpy()
quarter = de["quarter"].to_numpy()
usual = np.array([raw[quarter == q].mean() for q in quarter])
inflation = raw - usual + raw.mean()

gap = rate - inflation
gap = gap - gap.mean()
change = np.diff(np.column_stack([rate, inflation]), axis=0)
now = change[3:]
# the last gap, a constant, and three past changes of both series
X = np.column_stack([gap[3:-1], np.ones(len(now)),
                     change[2:-1], change[1:-2], change[:-3]])
B = ...
rate_loading, inflation_loading = ...

def follow(surprise, quarters=60):
    # (rate, inflation) after a surprise, and nothing else happening
    path = np.zeros((quarters + 4, 2))
    path[3] = surprise
    for t in range(4, quarters + 4):
        step = np.diff(path[t - 4:t], axis=0)
        x = np.concatenate([[path[t - 1, 0] - path[t - 1, 1], 0],
                            step[2], step[1], step[0]])
        path[t] = path[t - 1] + x @ B
    return path[3:]

stays = ...
add = ...
```

```python tests
b = np.linalg.lstsq(X, now, rcond=None)[0]
assert np.allclose(B, b), "least squares of `now` on X, both columns"
assert np.isclose(rate_loading, b[0, 0]), "first row of B, first column"
assert np.isclose(inflation_loading, b[0, 1]), "first row, second column"
assert np.isclose(stays, follow([0, 1])[-1, 1]), \
    "surprise inflation, and read inflation in the last quarter"
assert np.isclose(add, follow([1, 0])[-1, 1]), \
    "surprise the bond rate, and read inflation in the last quarter"
print(f"The bond rate closes {-rate_loading:.2f} of the gap a quarter, "
      f"inflation {inflation_loading:.2f}.")
print(f"Of a surprising point of inflation {stays:.2f} stays. A surprising "
      f"point in the bond rate ends in {add:.2f} points of inflation.")
```

```python solution
import numpy as np
import statsmodels.api as sm

de = sm.datasets.interest_inflation.load_pandas().data
rate, raw = 100*de["R"].to_numpy(), 400*de["Dp"].to_numpy()
quarter = de["quarter"].to_numpy()
usual = np.array([raw[quarter == q].mean() for q in quarter])
inflation = raw - usual + raw.mean()

gap = rate - inflation
gap = gap - gap.mean()
change = np.diff(np.column_stack([rate, inflation]), axis=0)
now = change[3:]
X = np.column_stack([gap[3:-1], np.ones(len(now)),
                     change[2:-1], change[1:-2], change[:-3]])
B = np.linalg.lstsq(X, now, rcond=None)[0]
rate_loading, inflation_loading = B[0]

def follow(surprise, quarters=60):
    path = np.zeros((quarters + 4, 2))
    path[3] = surprise
    for t in range(4, quarters + 4):
        step = np.diff(path[t - 4:t], axis=0)
        x = np.concatenate([[path[t - 1, 0] - path[t - 1, 1], 0],
                            step[2], step[1], step[0]])
        path[t] = path[t - 1] + x @ B
    return path[3:]

stays = follow([0, 1])[-1, 1]
add = follow([1, 0])[-1, 1]
```

hint: `np.linalg.lstsq(X, now, rcond=None)[0]` fits both columns at once, and `B[0]` is its first row.
hint: `[0, 1]` is a surprise in inflation, and `[1, 0]` one in the bond rate.
hint: `follow([0, 1])[-1, 1]` is the last quarter of inflation after a surprise in inflation.
success: Inflation gives way, so the bond rate is the better witness of the inflation that will last.

=== case | coint-vecm-case | One share, two exchanges
skills: coint.vecm
minutes: 9
level: applied

The same share is quoted in New York and on a small exchange. The two prices are tied, since nobody would pay more in one place for long. A desk regresses the change of each price, second by second, on the last gap, New York less small.

| | Loading on the gap | Standard error |
|---|---|---|
| New York | −0.02 | 0.006 |
| Small exchange | 0.38 | 0.006 |

step: Without any other news, the small exchange's price rises by 10 cents and New York's does not move. Where will the two prices meet?
- [ ] 5 cents higher, half way between them. :: Half way needs equal loadings. Here one side gives way nineteen times as fast.
- [ ] 10 cents higher, because each price is a random walk by itself. :: Their common walk stays. A step that one price takes alone is mostly taken back.
- [ ] 9.5 cents higher. :: That is where they would meet if New York had taken the step.
- [x] Half a cent higher, because New York hardly gives way. :: The small exchange counts by New York's share: 0.02/0.40 of 10 cents.
explain: What stays weighs each price by the share the *other* one closes. New York has the weight 0.38/0.40, or 95 %.

step: What does the table say about where news arrives?
- [x] What stays shows up in New York's price, and the small exchange follows. :: New York hardly answers to the gap, so its steps are the ones that last.
- [ ] The small exchange leads, because it reacts nineteen times as fast. :: It reacts to the gap. Fast repair is the mark of a follower.
- [ ] Both lead, because both loadings are significant. :: Both give way, but the loadings differ by a factor of nineteen.
- [ ] News arrives on neither: the gap closes. :: The gap closes, and the level that both share keeps the news.
explain: Hasbrouck built his measure of a market's share in new information on this idea [@hasbrouck1995].

step: The surprises of the two prices are equally large, and their correlation is 0.5. One routine gives New York 71 % of the news and another 100 %, from the same estimates. How can that be?
- [ ] One of the two routines has a mistake, since both cannot be right. :: Both are right. They made a choice that the data leave open.
- [x] Common surprises can be credited to either price. :: The routine that puts the small exchange first gives it the whole common part.
- [ ] The sample is too short. :: A longer one gives the same two numbers with smaller errors.
- [ ] One of them uses the wrong loadings. :: The loadings are the same. The order of the two markets is not.
explain: The loadings say who gives way. They cannot say who was first within one second. Print both orders as a range, or look at finer times.

```python check
import numpy as np
w = np.array([0.38, 0.02])/0.40
assert np.isclose(10*w[1], 0.5) and np.isclose(w[0], 0.95)
S = np.array([[1, 0.5], [0.5, 1]])
total = w @ S @ w
first = (w[0] + 0.5*w[1])**2/total
last = 1 - (w[1] + 0.5*w[0])**2/total
assert round(first, 2) == 1.00 and round(last, 2) == 0.71, (first, last)
```

=== match | coint-vecm-match | Read a pair of loadings
skills: coint.vecm
minutes: 6
level: applied

Two series, $c$ and $y$, with the gap $c - y$. Each pair gives the loading of $c$, then the loading of $y$.

0.00 and 0.10 => Only y gives way, so c is the walk they share
−0.10 and 0.00 => Only c gives way, so y is the walk they share
−0.05 and 0.05 => They meet half way, and half of any push stays
0.00 and 0.00 => Nobody closes the gap: there is no tie
0.05 and 0.15 => c runs away and y runs faster: the gap still closes by a tenth

=== quiz | coint-vecm-checkpoint | The mortgage that ran ahead
skills: coint.vecm
minutes: 5
level: applied
variant: coint-vecm-checkpoint-v1

A bank's mortgage rate and the central bank's rate are tied. Each month the mortgage rate closes 0.12 of the gap, with a standard error of 0.02. The central bank's rate closes 0.00, with an error of 0.02. This morning the bank raised its mortgage rate by one point more than anybody had expected, and the central bank did nothing. What do you expect in the long run, against yesterday's forecast?

- [ ] A mortgage rate that is one point higher for good. :: That would hold if the two rates were not tied.
- [ ] Both rates half a point higher. :: Half way needs two loadings of the same size.
- [x] Almost nothing: the mortgage rate comes back to where it was going. :: Only steps of the central bank's rate stay, and it has not moved.
- [ ] A central bank rate that is one point higher. :: Its loading is zero. It does not answer to the gap.

hint: Which of the two rates carries what stays?
explain: After six months about half of the extra point is gone, since 0.88 to the power 5.4 is one half. What the bank did alone does not last, as far as these loadings can be trusted.

```python check
import numpy as np
assert abs(np.log(0.5)/np.log(0.88) - 5.4) < 0.05
```
