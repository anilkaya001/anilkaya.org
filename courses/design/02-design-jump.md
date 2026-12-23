---
course: design
module: design-jump
title: 2 · The jump
summary: When a rule draws a line, the pupils on both sides of it make an experiment nobody planned.
---

=== read | design-jump-line | One point short
skills: design.local-lines
minutes: 9
level: applied
figure: design/jump

Fifty-nine points, and nothing. Sixty, and the state pays for your university. At thirty the winners of this scholarship earn 9.6 thousand a year more than the others. What did the scholarship do?

Not 9.6. Winners had better marks, and people with better marks earn more in any case. But look close to the line. A pupil with 59 points and a pupil with 61 are nearly the same pupil. One of them got the money because of one question in the exam.

Let the score rise from 0 to 100 and follow average pay. It climbs, smoothly. At 60 it jumps, and then it climbs on. Nothing else in these pupils' lives jumps at 60 points. So the jump is the work of the scholarship.

The world of this module is simulated, 4,000 pupils with one exam, so that the truth is known:

| Question | True answer, thousand a year |
|---|---|
| How much more do winners earn than the others? | 9.6 |
| What did the scholarship add for the average winner? | 1.2 |
| What did it add for a pupil at the line? | 3.0 |

Three questions, three answers. The jump answers the third.

Thistlethwaite and Campbell had the idea in 1960, for students who just won or just missed a certificate of merit [@thistlethwaite1960]. In 2001 Hahn, Todd and van der Klaauw showed how little it needs: two averages that would not jump by themselves [@hahn2001].

::: statement The jump is an effect
Person $i$ has a score $s_i$ and is treated exactly when $s_i \ge c$. Let $m_1(s) = \E[y_i(1) \mid s_i = s]$ and $m_0(s) = \E[y_i(0) \mid s_i = s]$ be continuous at $c$, with people on both sides however close you look. Then

$$ {#eq:jump}
\begin{aligned}
&\lim_{s \downarrow c} \E[y_i \mid s_i = s] - \lim_{s \uparrow c} \E[y_i \mid s_i = s]\\
&\quad = \E[y_i(1) - y_i(0) \mid s_i = c].
\end{aligned}
$$
:::

::: proof Two limits
From $c$ upwards everybody is treated, so there $\E[y_i \mid s_i = s] = m_1(s)$, which tends to $m_1(c)$ as $s$ falls to $c$. Below $c$ nobody is, so there it is $m_0(s)$, which tends to $m_0(c)$ as $s$ rises to $c$. The difference $m_1(c) - m_0(c)$ is the average effect among people whose score is $c$.
:::

Notice what the claim does *not* say. It does not say that a pupil with 59 points would earn the same as one with 61. Pay may climb steeply through 60. It must only not jump there by itself.

Notice also a gap that no other design has: no loser with 61 points exists, and no winner with 59. There is nobody to match. You always read one curve slightly beyond its last pupil. The rest of this module is about doing that with care.

::: pitfall The effect at the line is not the effect
The jump concerns those who barely got it. A star with 95 points would have gone to university anyway, and in this world gained 0.1. If the ministry asks what it would cost to abolish the scholarship, 1.2 a winner is the answer, and the jump of 3.0 overstates it. If it asks whether to move the line from 60 to 58, the jump is close to what it needs.
:::

::: practice Draw it before you estimate it
- Average the outcome in narrow bins of the score. Put a bin edge on the line, so that no bin mixes the two sides.
- Start with small bins and no fitted curve. In experiments with readers of such graphs, bin width and fitted curves mattered most for whether they judged rightly if there was a jump. The eye raised false alarms as rarely as the usual tests, or more rarely [@korting2023].
- Say in the first sentence of the results for whom the effect is measured.
:::

```python check
import numpy as np
from scipy.stats import beta
from scipy.integrate import quad
f = lambda s: beta.pdf(s/100, 3.5, 3)/100
m0 = lambda s: 20 + (s/20)**2
g = lambda s: 3*np.exp(-(s - 60)/10)
up, low = quad(f, 60, 100)[0], quad(f, 0, 60)[0]
win = quad(lambda s: (m0(s) + g(s))*f(s), 60, 100)[0]/up
lose = quad(lambda s: m0(s)*f(s), 0, 60)[0]/low
gain = quad(lambda s: g(s)*f(s), 60, 100)[0]/up
assert (round(win - lose, 1), round(gain, 1)) == (9.6, 1.2), (win - lose, gain)
assert round(g(95), 1) == 0.1 and g(60) == 3
```

=== interactive | design-jump-dial | Open the window
skills: design.window-and-bias, design.local-lines
minutes: 6
level: applied
param: h | Window: points on each side of the line | 3 to 40 by 1 | 12
param: n | Pupils | 1000 to 10000 by 500 | 4000
param: fade | Points over which the gain fades | 5 to 40 by 5 | 10

Only pupils inside the window count, and those close to the line count most. A straight line is fitted on each side, and the jump is read where the two lines meet the line at 60. The true jump is 3.

Start narrow and open the window slowly. Watch the two numbers that move against each other. At which width would you stop?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

h, n, fade = {{h}}, int({{n}}), {{fade}}
rng = np.random.default_rng(1)
score = 100*rng.beta(3.5, 3, n)
x, won = score - 60, score >= 60
truth = 20 + (score/20)**2 + np.where(won, 3*np.exp(-x/fade), 0)
pay = truth + rng.normal(0, 6, n)

# A jump between two fitted lines is a weighted sum of the outcomes.
votes, ends = np.zeros(n), []
for side, sign in ((won, 1), (~won, -1)):
    k = np.clip(1 - abs(x[side])/h, 0, None)
    X = np.column_stack([np.ones(side.sum()), x[side]])
    G = np.linalg.solve(X.T @ (k[:, None]*X), (k[:, None]*X).T)
    votes[side] = sign*G[0]
    ends.append((sign, G @ pay[side]))

bias = votes @ truth - 3
noise = 6*np.sqrt(votes @ votes)
covers = np.diff(norm.cdf([-1.96 - bias/noise, 1.96 - bias/noise]))[0]
print(f"jump {votes @ pay:.2f}, the truth is 3.00")
print(f"usual miss from bending {bias:+.2f}, from luck {noise:.2f}")
print(f"the interval of 95 % covers the truth in {covers:.0%}")

plt.figure(figsize=(6, 3.7))
# mean pay in steps of two points, where at least five pupils stand
step = (score//2).astype(int)
count, total = np.bincount(step), np.bincount(step, pay)
b = np.flatnonzero(count > 4)
plt.plot(2*b + 1, total[b]/count[b], "o", color="C0", ms=4)
for sign, (a, slope) in ends:
    r = np.array([0, sign*h])
    plt.plot(60 + r, a + slope*r, color="C1", lw=2.5)
plt.axvline(60, color="C3", ls=":")
plt.xlim(20, 100)
plt.xlabel("score in the exam, points")
plt.ylabel("pay at thirty, thousand a year")
```

Neither number depends on the pay you happened to draw. Both follow from the scores, the curve and the spread. Let the gain fade over 40 points and the bias almost disappears, because then the curves bend nearly alike on both sides.

```python check
slow = 20 + (score/20)**2 + np.where(won, 3*np.exp(-x/40), 0)
assert abs(votes @ slow - 3) < 0.03 < 0.1 < abs(bias)
```

=== read | design-jump-window | How wide is near?
skills: design.window-and-bias
minutes: 12
level: advanced

Take the pupils within five points of the line. The comparison is fair, but there are few of them and the answer shakes. Take everybody within forty. The answer is calm, and wrong, because the lines are straight and the curves are not.

| Window, points | Usual miss from bending | From luck | The usual 95 % interval covers |
|---|---|---|---|
| 5 | −0.03 | 0.95 | 95 % |
| 10 | −0.11 | 0.67 | 95 % |
| 20 | −0.28 | 0.49 | 91 % |
| 30 | −0.44 | 0.41 | 81 % |
| 40 | −0.50 | 0.38 | 73 % |

The best guess is made near 19 points, where the two misses together are smallest. But look at the last column there. **The window that is best for the estimate is wrong for its interval.** This is no accident of the example.

::: statement Two lines at a line
On each side of $c$ fit a straight line by least squares, with weights $1 - |s_i - c|/h$ inside the window and zero outside. The estimate is the difference of the two values at $c$. Let $f > 0$ be the density of the score at $c$. Let $\sigma_+^2, \sigma_-^2$ be the variances of the outcome and $m_+'', m_-''$ the second derivatives of its mean, just above and just below. On each side all of them are continuous up to $c$. As $n$ grows, $h \to 0$ and $nh \to \infty$,

$$ {#eq:mse}
\begin{aligned}
\text{bias} &\approx -\frac{h^2}{20}\,(m_+'' - m_-''),\\
\text{variance} &\approx \frac{4.8\,(\sigma_+^2 + \sigma_-^2)}{n\,h\,f}.
\end{aligned}
$$

Let the two bends differ. Then the mean squared error is smallest at a window $h^*$ proportional to $n^{-1/5}$. There the bias is **half a standard error**.
:::

Two things to take home. First, only a *change* of the bend hurts. If the curve bends in the same way on both sides, the two lines miss alike and the difference is right. Second, the half. At the best window the usual interval stands half an error beside the truth. It reaches 1.46 errors to one side and 2.46 to the other, and the normal curve has 92 % of its area in between. So the interval holds the truth in 92 % of samples, however large they are.

::: proof Three integrals and one derivative
**Bias.** Let $u = |s - c|/h$. Near the line the scores are spread evenly over $u$, and the mean on one side is $m(c) \pm m'hu + \tfrac12 m''h^2u^2$. A fitted line reproduces the first two terms. What does it make of $u^2$? With $\mu_j = \int_0^1 u^j(1-u)\,du = 1/[(j+1)(j+2)]$, the value at $u = 0$ of the line fitted to $u^2$ is

$$
\frac{\mu_2^2 - \mu_1\mu_3}{\mu_0\mu_2 - \mu_1^2} = \frac{1/144 - 1/120}{1/24 - 1/36} = -\frac1{10}.
$$

So each side misses by $-\tfrac1{20}m''h^2$, and the difference gives the bias.

**Variance.** The value at the line is a weighted sum of about $nhf$ outcomes. The same integrals, with $\int_0^1 u^j(1-u)^2du$ equal to $\tfrac13, \tfrac1{12}, \tfrac1{30}$, give the factor

$$
\frac{\mu_2^2/3 - 2\mu_1\mu_2/12 + \mu_1^2/30}{(\mu_0\mu_2 - \mu_1^2)^2} = 4.8.
$$

**The half.** Write the squared error as $B^2h^4 + V/h$. Its derivative vanishes when $4B^2h^3 = V/h^2$, that is when $B^2h^4 = \tfrac14\,V/h$. The squared bias is a quarter of the variance, so the bias is half a standard error. The solution is $h^* = (V/4B^2)^{1/5}$, and $V$ is proportional to $1/n$.
:::

## Three repairs

**Take the bias off, and pay for it.** Estimate the bend, subtract the bias it causes, and let the standard error know that the bend was estimated. Calonico, Cattaneo and Titiunik built this interval in 2014, and referees now ask for it [@calonico2014]. With one window for both steps it has a face you know.

::: statement Bias-corrected lines are parabolas
Keep window and weights. On one side, fit a parabola, and let $\hat g$ be its coefficient on the square. Estimate the bias of the line as the value at $c$ of a line fitted to $\hat g\,(s_i - c)^2$. The line's value at $c$ less this bias is the parabola's value at $c$.
:::

::: proof Least squares is linear
The outcomes on this side are $a + b\,x_i + \hat g\,x_i^2 + e_i$ with $x_i = s_i - c$. Here $a$ is the parabola's value at $c$, and its residuals $e_i$ are unrelated, under the weights, to 1, to $x_i$ and to $x_i^2$. Fit a line to the four parts one by one and add. The part $a + bx_i$ gives $a$. The part $\hat g x_i^2$ gives the estimated bias. The part $e_i$ gives 0. So the line's value is $a$ plus the estimated bias. (It is the formula for [an omitted variable](/lab/ordinary-least-squares/#ols-controls-leftover), with the square left out.)
:::

The parabola's standard error is about 1.46 times the line's. That is the price.

**Widen the interval instead.** If the bias is at most half a standard error, use 2.18 where you wrote 1.96, and the interval keeps its 95 %. That is only 11 % longer. Armstrong and Kolesár proved that this is close to the best one can do [@armstrong2020]. The price is of another kind: you must state how much the curves may bend, and defend it.

**Use a smaller window for the interval** than for the estimate. This helps the corrected interval, too [@calonico2020].

The first two are honest in different ways. One assumes that the bend itself changes slowly, and says so in a footnote. The other makes you name a number, and says it aloud.

## Or pretend that there was a coin

Perhaps chance alone decides, very close to the line, on which side a pupil stands. Then take only the pupils within two points of it, compare the two means, and [shuffle as if a coin had been tossed](/lab/experiments-discontinuities-synthetic-control/#design-experiment-tea). Cattaneo, Frandsen and Titiunik worked out when this is allowed, for cases with only a handful of units near the line [@cattaneo2015].

It asks for more than a smooth curve. Inside the window, pay must not depend on the score at all. Here it climbs by 0.3 thousand a point while the gain fades. So within two points the means stand 3.3 apart where the truth is 3.0. Within five points they stand 3.9 apart. That is how close this world came to tossing a coin: very close, over a very short stretch.

::: pitfall The formula sees only the bend at the line
The best window needs $m_+'' - m_-''$ at the line, which nobody knows. Software estimates it from a wider fit, as Imbens and Kalyanaraman showed in 2012 [@imbens2012]. Even with the true bend the formula is a limit. In this world the gain bends sharply at the line and soon flattens. The formula asks for 14 points, and 19 would be best. So show the estimate at half and at twice the chosen window, always.
:::

```python check
import numpy as np
from scipy.stats import norm
from scipy.optimize import brentq
rng = np.random.default_rng(1)
n = 4000
s = 100*rng.beta(3.5, 3, n)
x, won = s - 60, s >= 60
truth = 20 + (s/20)**2 + np.where(won, 3*np.exp(-x/10), 0)
def votes(h, q=1):
    w = np.zeros(n)
    for a, sign in ((won, 1), (~won, -1)):
        k = np.clip(1 - abs(x[a])/h, 0, None)[:, None]
        X = np.vander(x[a]/h, q + 1, increasing=True)
        w[a] = sign*np.linalg.solve(X.T @ (k*X), (k*X).T)[0]
    return w
def row(h):
    w = votes(h)
    b, se = w @ truth - 3, 6*np.sqrt(w @ w)
    return b, se, norm.cdf(1.96 - b/se) - norm.cdf(-1.96 - b/se)
told = {5: (-0.03, 0.95, 95), 10: (-0.11, 0.67, 95), 20: (-0.28, 0.49, 91),
        30: (-0.44, 0.41, 81), 40: (-0.50, 0.38, 73)}
for h, t in told.items():
    b, se, c = row(h)
    assert (round(b, 2), round(se, 2), round(100*c)) == t, (h, b, se, c)
grid = np.arange(8, 36, 0.5)
best = grid[np.argmin([np.hypot(*row(h)[:2]) for h in grid])]
assert 18 <= best <= 20, best
cover = lambda z: norm.cdf(z - 0.5) - norm.cdf(-z - 0.5)
assert round(100*cover(1.96)) == 92
z = brentq(lambda z: cover(z) - 0.95, 1.5, 3)
assert round(z, 2) == 2.18 and round(100*(z/1.96 - 1)) == 11
u = (np.arange(200000) + 0.5)/200000
def level(q):
    k = 1 - u
    X = np.vander(u, q + 1, increasing=True)
    g = np.linalg.solve(X.T @ (k[:, None]*X), (k[:, None]*X).T)[0]
    return g, (g @ g)*len(u)
line, v1 = level(1)
assert abs(line @ u**2 + 0.1) < 1e-4 and abs(v1 - 4.8) < 1e-3
assert round(np.sqrt(level(2)[1]/v1), 2) == 1.46
from scipy.stats import beta
from scipy.integrate import quad
f, bend = beta.pdf(0.6, 3.5, 3)/100, 3/100
law = lambda s: beta.pdf(s/100, 3.5, 3)
def apart(w):
    m = lambda s: (20 + (s/20)**2 + 3*np.exp(-(s - 60)/10)*(s >= 60))
    up = quad(lambda s: m(s)*law(s), 60, 60 + w)[0]/quad(law, 60, 60 + w)[0]
    low = quad(lambda s: m(s)*law(s), 60 - w, 60 - 1e-9)[0]
    return up - low/quad(law, 60 - w, 60)[0]
assert (round(apart(2), 1), round(apart(5), 1)) == (3.3, 3.9)
rule = (4.8*72*400/(4*f*bend**2*n))**0.2
assert round(rule) == 14, rule
```

=== code | design-jump-scholarship | From the picture to the interval
skills: design.local-lines, design.window-and-bias
minutes: 12
level: applied

The whole analysis in forty lines, as you would do it with real data: you see scores and pay, and not the truth. The window comes from the formula of the last lesson, with a bend estimated from a wider fit.

Before you run it: which of the two intervals will be longer, and which would you print?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(1)
n, line = 4000, 60
score = 100*rng.beta(3.5, 3, n)
x, won = score - line, score >= line
gain = np.where(won, 3*np.exp(-x/10), 0)
pay = 20 + (score/20)**2 + gain + rng.normal(0, 6, n)

def side(on, h, degree):
    # a curve on one side: coefficients, squared error at the line
    X = np.vander(x[on], degree + 1, increasing=True)
    kX = X*np.clip(1 - abs(x[on])/h, 0, None)[:, None]
    G = np.linalg.solve(X.T @ kX, kX.T)
    b = G @ pay[on]
    return b, ((G[0]*(pay[on] - X @ b))**2).sum()

def jump(h, degree=1):
    (up, v1), (low, v0) = side(won, h, degree), side(~won, h, degree)
    return up[0] - low[0], np.sqrt(v1 + v0)

# the window: bends from parabolas on 25 points, then the formula
bend = 2*(side(won, 25, 2)[0][2] - side(~won, 25, 2)[0][2])
close = abs(x) < 5
spread = pay[close & won].var() + pay[close & ~won].var()
density = close.mean()/10
h = (480*spread/(density*bend**2*n))**0.2

print(f"winners less the others   {pay[won].mean() - pay[~won].mean():.1f}")
print(f"window from the rule      {h:.0f} points")
for name, degree in (("lines", 1), ("parabolas", 2)):
    b, se = jump(h, degree)
    print(f"{name:9} jump {b:.2f}  ({se:.2f})   "
          f"{b - 1.96*se:.2f} to {b + 1.96*se:.2f}")
print("lines, other windows:",
      "  ".join(f"{w:.0f}: {jump(w)[0]:.2f}" for w in (h/2, 2*h)))

edges = np.arange(20, 101, 2)
at = np.digitize(score, edges)
mean = [pay[at == b].mean() for b in range(1, len(edges))]
plt.figure(figsize=(6, 3.7))
plt.plot(edges[:-1] + 1, mean, "o", color="C0", ms=4)
plt.axvline(line, color="C3", ls=":")
plt.xlabel("score in the exam, points")
plt.ylabel("pay at thirty, thousand a year")
```

Both intervals hold the truth, which is 3.0. Take a new sample four thousand times and the first one holds it in 87 % of them, the second in 94 %. Sometimes the rule mistakes a curve for a line and opens the window far too wide. The lines pay for that, and the parabolas hardly notice.

So print the second. And print the jump beside the raw difference of 9.6: they answer two questions, and seven eighths of that difference would be there without any scholarship.

```python check
raw = lambda y: y[won].mean() - y[~won].mean()
assert round(8*raw(pay - gain)/raw(pay)) == 7
assert abs(jump(h)[0] - 3) < 1.96*jump(h)[1]
assert abs(jump(h, 2)[0] - 3) < 1.96*jump(h, 2)[1]
hits = np.zeros(2)
for r in range(400):
    rng = np.random.default_rng(1000 + r)
    score = 100*rng.beta(3.5, 3, n)
    x, won = score - line, score >= line
    gain = np.where(won, 3*np.exp(-x/10), 0)
    pay = 20 + (score/20)**2 + gain + rng.normal(0, 6, n)
    bend = 2*(side(won, 25, 2)[0][2] - side(~won, 25, 2)[0][2])
    close = abs(x) < 5
    spread = pay[close & won].var() + pay[close & ~won].var()
    w = (480*spread/(close.mean()/10*bend**2*n))**0.2
    for d in (1, 2):
        b, se = jump(w, d)
        hits[d - 1] += abs(b - 3) < 1.96*se
assert 0.83 < hits[0]/400 < 0.91 and 0.905 < hits[1]/400 < 0.96, hits
```

=== read | design-jump-far | A vote from forty points away
skills: design.local-lines
minutes: 9
level: applied

For years the usual way was different: no window, all pupils, and a curve of the third, fourth or an even higher degree on each side. It uses every observation and bends as it likes. What could go wrong?

Try this. Far from the scholarship there is another rule: with fewer than 30 points you must leave school, and your pay at thirty is 6 thousand lower. It concerns one pupil in nine, all of them at least 30 points below the line. Nothing at all changes at 60. How much does the estimated effect of the scholarship move?

| Curve on each side | The estimate moves by |
|---|---|
| Degree 1, all pupils | −1.50 |
| Degree 2 | +0.13 |
| Degree 3 | +1.05 |
| Degree 4 | −0.32 |
| Degree 5 | −0.89 |
| Degree 6 | +0.45 |
| Lines in a window of 20 points | 0.00 |

The true effect is 3. A rule at the other end of the scale takes half of it away, or adds a third. The degree of the curve decides which.

::: statement Every jump is a weighted vote
Fit a curve of degree $q$ on each side of $c$ by least squares, with or without weights. The estimated jump is $\sum_i w_i\,y_i$, and the votes $w_i$ depend on the scores alone. On the right they add up to 1 and on the left to −1. On each side they balance every power up to $q$:

$$ {#eq:votes}
\sum_{\text{side}} w_i\,(s_i - c)^j = 0, \qquad j = 1, \dots, q.
$$

If the outcomes change by $g(s_i)$, the jump changes by $\sum_i w_i\,g(s_i)$.
:::

::: proof The first row of a matrix
On the right side let $X$ have the rows $(1, x_i, \dots, x_i^q)$ with $x_i = s_i - c$, and let $K$ hold the weights. The fitted coefficients are $(X'KX)^{-1}X'K\,y$. The value at the line is the first of them, so its votes are the first row $w'$ of $(X'KX)^{-1}X'K$. Multiply by $X$: the matrix becomes the identity, so $w'X = (1, 0, \dots, 0)$, which is [eq:votes]. On the left the signs are reversed. The sum is linear in $y$, which gives the last line.
:::

Now you can ask who votes. In a window, the pupils near the line do. With a global curve everybody does, and not by their distance. With degree 2 a pupil with fewer than 15 points has six times the vote of a pupil with 40 to 50. With degree 5 it is still three times. The far end of a curve is loose, and it takes a strong hand to hold it, so the outcomes there pull hard on everything else.

Gelman and Imbens put the case against global curves of high degree in 2019. They make noisy estimates, they are sensitive to the degree, and their intervals cover too rarely. Use lines or parabolas near the cut-off instead [@gelman2019].

::: pitfall The best fit is not the best jump
"We chose degree 5 because it fits best." The fit is judged over all pupils, and nearly all of them are far from the line. A curve can follow the crowd perfectly and miss the last pupil before the step. Nothing in $R^2$ is about the jump.
:::

Near a line there are seldom many people. Stommes, Aronow and Sävje collected all such findings in leading journals of political science from 2009 to 2018. The published estimates bunch just above the usual level of significance. They blame searching less than standard errors that were too small. And most of the studies could have seen only large effects [@stommes2023].

::: practice What to print
1. The picture, with small bins.
2. Lines on both sides, in a window chosen by a rule you can name, with the bias-corrected interval.
3. The same at half and at twice the window. An effect that lives at one width is not an effect.
4. The number of people inside the window. They are your sample, whatever the file holds.
5. Facts from before the exam may join the two lines as controls. They can calm the noise, and they should leave the jump where it was. If it moves a lot, one of them jumps itself.
6. For a longer list, the guide by Cattaneo, Idrobo and Titiunik [@cattaneo2019].
:::

```python check
import numpy as np
rng = np.random.default_rng(1)
s = 100*rng.beta(3.5, 3, 4000)
x, won = s - 60, s >= 60
def votes(q, h=None):
    w = np.zeros(len(s))
    for a, sign in ((won, 1), (~won, -1)):
        k = np.ones(a.sum()) if h is None else np.clip(1 - abs(x[a])/h, 0, None)
        X = np.vander(x[a]/40, q + 1, increasing=True)
        w[a] = sign*np.linalg.solve(X.T @ (k[:, None]*X), (k[:, None]*X).T)[0]
    return w
rule = np.where(s < 30, -6, 0)
told = [-1.50, 0.13, 1.05, -0.32, -0.89, 0.45]
assert [round(votes(q) @ rule, 2) for q in range(1, 7)] == told
assert votes(1, 20) @ rule == 0 and round(1/(s < 30).mean()) == 9
for q, times in ((2, 6), (5, 3)):
    w = abs(votes(q))
    ratio = w[s < 15].mean()/w[(s > 40) & (s < 50)].mean()
    assert round(ratio) == times, ratio
    v = votes(q)
    assert np.isclose(v[won].sum(), 1) and np.isclose(v[~won].sum(), -1)
    assert all(abs(v[won] @ (x[won]/40)**j) < 1e-8 for j in range(1, q + 1))
```

=== codechallenge | design-jump-votes | Count the votes
skills: design.local-lines
minutes: 12
level: applied

Write the votes of two local lines with the window `h = 15`. `votes` has one number a pupil, so that the jump is `votes @ pay`. Then compute `voters`, the number of pupils who have a vote at all. Last, `noise` is the standard error of the jump if the spread of pay is 6 at every score.

```python starter
import numpy as np

rng = np.random.default_rng(7)
score = 100*rng.beta(3.5, 3, 4000)
x, won = score - 60, score >= 60
pay = (20 + (score/20)**2 + np.where(won, 3*np.exp(-x/10), 0)
       + rng.normal(0, 6, 4000))
h = 15

def vote(x):
    # x: distances from the line on one side. The votes of a line,
    # fitted with weights 1 - |x|/h, for its value at x = 0
    k = ...
    X = ...
    return ...

votes = np.zeros(4000)
votes[won] = vote(x[won])
votes[~won] = -vote(x[~won])
jump = votes @ pay
voters = ...
noise = ...
```

```python tests
assert np.isclose(votes[won].sum(), 1), "a flat line must stay itself"
assert np.isclose(votes[~won].sum(), -1), "the left side votes against"
assert abs(votes[won] @ x[won]) < 1e-8, "a slope must not move the jump"
assert np.all(votes[abs(x) >= h] == 0), "outside the window nobody votes"
k = np.clip(1 - abs(x)/h, 0, None)
up = np.polyfit(x[won & (k > 0)], pay[won & (k > 0)], 1,
                w=np.sqrt(k[won & (k > 0)]))[1]
low = np.polyfit(x[~won & (k > 0)], pay[~won & (k > 0)], 1,
                 w=np.sqrt(k[~won & (k > 0)]))[1]
assert np.isclose(jump, up - low), "the weights are 1 - |x|/h"
assert voters == (k > 0).sum(), "count the votes that are not zero"
assert np.isclose(noise, 6*np.sqrt(votes @ votes)), "a sum of 6*votes*luck"
print(f"{voters} of 4,000 pupils have a vote.")
print(f"The jump is {jump:.2f} with a standard error of {noise:.2f}.")
top = np.sort(abs(votes))[::-1]
few = (np.cumsum(top) < top.sum()/2).sum()
print(f"Half of all votes are held by {few} pupils near the line.")
```

```python solution
import numpy as np

rng = np.random.default_rng(7)
score = 100*rng.beta(3.5, 3, 4000)
x, won = score - 60, score >= 60
pay = (20 + (score/20)**2 + np.where(won, 3*np.exp(-x/10), 0)
       + rng.normal(0, 6, 4000))
h = 15

def vote(x):
    k = np.clip(1 - abs(x)/h, 0, None)
    X = np.column_stack([np.ones(len(x)), x])
    return np.linalg.solve(X.T @ (k[:, None]*X), (k[:, None]*X).T)[0]

votes = np.zeros(4000)
votes[won] = vote(x[won])
votes[~won] = -vote(x[~won])
jump = votes @ pay
voters = (votes != 0).sum()
noise = 6*np.sqrt(votes @ votes)
```

hint: `k = np.clip(1 - abs(x)/h, 0, None)`, and X holds a column of ones and x.
hint: The coefficients are `np.linalg.solve(X.T @ (k[:, None]*X), (k[:, None]*X).T) @ y`. You want the first row.
hint: The variance is 36 times the sum of the squared votes.
success: Every estimate at a line is a vote like this one, so you can always ask who was allowed to vote.

=== quiz | design-jump-minister | Which number does the minister need?
skills: design.local-lines
minutes: 3
level: applied

The scholarship goes to everybody with 60 points or more. The ministry has money for some 80 more pupils and thinks of moving the line to 59. Which number tells it what this would do for them?

- [x] The jump in pay at 60 points. :: The new winners are pupils just below the line, and the jump speaks of exactly these.
- [ ] The difference in pay between all winners and all others. :: It compares good marks with bad ones, most of them far from the line.
- [ ] The average effect of the scholarship over all winners. :: That includes stars with 95 points, who are not the ones who would be added.
- [ ] None, because the design says nothing about pupils without the scholarship. :: It says what pupils at the line would gain, and those at 59 are next to it.
hint: Who are the 80?
explain: A jump is an effect for people at the line. That makes it the wrong number for abolishing a programme and the right one for moving its border a little.

=== numeric | design-jump-half | Half the window
skills: design.window-and-bias
minutes: 3
level: advanced

The best window for two local lines shrinks with the sample size like $n^{-1/5}$. How many times as many pupils do you need before the best window is half as wide?

answer: 32
tol: 0.5
hint: Solve $k^{-1/5} = 1/2$ for the factor k.
explain: The factor is 2 to the fifth power, 32. Even then the window holds 16 times as many pupils as before, so nearness is bought slowly and never complete.

```python check
answer = 2**5
assert answer/2 == 16
```

=== truefalse | design-jump-alike | Must they be alike?
skills: design.local-lines
minutes: 2
level: applied

Pupils with 61 points would earn a little more than pupils with 59 even if there were no scholarship. The jump in pay at 60 can still be the effect of the scholarship.

answer: true
hint: May the curve of pay climb at the line? May it jump there?
explain: Pay may climb with the score as steeply as it likes. The lines on both sides follow the climb up to the line, and only a jump is left over. The design fails if pay without a scholarship would jump at 60 by itself.

=== case | design-jump-prize | The prize for clean villages
skills: design.window-and-bias, design.local-lines
minutes: 7
level: applied

Villages that scored 50 or more in a contest for cleanliness won a prize for new wells. A paper follows 900 villages and measures how often a child has diarrhoea in a year. Its abstract says: "The prize cut illness by 0.62 episodes (p < 0.01)."

| Curve on each side | Villages used | Jump | Standard error |
|---|---|---|---|
| Degree 5 | 900 | −0.62 | 0.21 |
| Degree 4 | 900 | −0.31 | 0.17 |
| Degree 3 | 900 | −0.05 | 0.13 |
| Lines, 20 points | 590 | −0.10 | 0.08 |
| Lines, 10 points (rule) | 310 | −0.12 | 0.11 |
| Parabolas, 10 points | 310 | −0.15 | 0.17 |

step: What strikes you first?
- [ ] That degree 5 uses all the data and finds the clearest result. :: It uses villages that scored 5 and 95, and lets them vote on a step at 50.
- [x] The three global curves disagree, and the three local fits agree. :: They differ by up to 0.57, far more than their standard errors. An answer that moves with the degree is made by the far ends of the curve.
- [ ] That the local fits have thrown away most villages. :: They left out those that have nothing to say about the line.
explain: Three degrees, three stories. Three local fits, one story. The jump is a local thing.

step: The authors reply that degree 5 has the highest R². What do you answer?
- [ ] Then they should show degree 6 and degree 7 as well. :: A longer list of global curves does not make any of them local.
- [ ] They should print adjusted R², since five terms cost something. :: The count of parameters is corrected, and the question is still the wrong one.
- [x] R² judges all villages, and few of them stand at the line. :: A curve can follow the crowd and still miss the last village before 50.
explain: No measure of overall fit knows where the line is.

step: What may the abstract say?
- [ ] The prize had no effect on illness in these villages. :: The interval holds zero, but it also holds a fall of half an episode.
- [x] The effect lies between 0.48 episodes fewer and 0.18 more. :: This is the bias-corrected interval, from the last row.
- [ ] The prize cut illness by 0.12 episodes a year. :: That is the centre of an interval that reaches above zero.
explain: Take −0.15 plus and minus 1.96 × 0.17. The study can rule out the 0.62 of its own abstract, and not much else.

```python check
low, high = -0.15 - 1.96*0.17, -0.15 + 1.96*0.17
assert (round(low, 2), round(high, 2)) == (-0.48, 0.18) and low > -0.62
```
