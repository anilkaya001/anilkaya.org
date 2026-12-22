---
course: var
module: var-from-ar1-to-var
title: 1 · From AR(1) to VAR
summary: How long one series remembers, and what changes when several listen to each other.
---

=== read | var-from-ar1-to-var-01 | How long does a surprise last?
skills: var.var-stationarity
minutes: 9
level: advanced
figure: var/series

In the spring of 1978 American output grew at a rate of 15.4 % a year. How much of that was still there three months later? In the spring of 1981 the three-month bill rate stood at 15.3 %. How much of that was left a year on?

You need no theory to answer. Regress each series on its own value one quarter earlier, and read how much of its distance from the mean it keeps on average.

| United States, 1959 to 2009 | Kept after a quarter | After a year | Half is gone after |
|---|---|---|---|
| Growth of output | 30 % | 1 % | less than a quarter |
| Inflation | 64 % | 17 % | a quarter and a half |
| Three-month bill rate | 96 % | 84 % | four years |

One number for each series says it all. Growth forgets at once. The bill rate forgets almost nothing. And in those two springs? Three months later growth was 3.9 %. A year later the bill rate still stood at 12.0 %.

Output and prices stand here as growth rates, because their levels climb and never come back. ([Module 7](/lab/vector-autoregression/#var-bayesian-idea) takes the levels, with a belief to hold them.) A growth rate is four times the quarter's change of the logarithm. Compounded over a year, 15.4 % would read 16.7 %. The record ends in 2009, and where the three stand today you can see on the [Macro page](/flows/macro/) of Flows.

::: statement An autoregression of order one
Let $y_t = c + \phi\, y_{t-1} + \varepsilon_t$, where the surprises $\varepsilon_t$ have mean zero and variance $\sigma^2$, and nobody can foresee them from the past. If $\abs{\phi} < 1$ and the series began long ago, it is **stationary**. Its mean, its variance and its ties to its own past are then the same at every date. The mean is $m = c/(1-\phi)$ and the variance is $\sigma^2/(1-\phi^2)$. Of today's distance from the mean, this much is expected to be left $h$ periods on:

$$ {#eq:fade}
\E[\,y_{t+h} - m \mid y_t\,] = \phi^h\,(y_t - m).
$$

Half of it is gone when $\abs{\phi}^h = 0.5$, that is after $\log 0.5/\log\abs{\phi}$ periods. This is the **half-life**. If $\abs{\phi} \ge 1$, no distance ever fades.
:::

::: proof Step back through time
Take the mean out: $x_t = y_t - m$ obeys $x_t = \phi x_{t-1} + \varepsilon_t$. Put the equation for $x_{t-1}$ into it, then the one for $x_{t-2}$, and so on:

$$
x_t = \varepsilon_t + \phi\,\varepsilon_{t-1} + \dots + \phi^{k-1}\varepsilon_{t-k+1} + \phi^k x_{t-k}.
$$

Every step back multiplies by $\phi$ once more. If $\abs{\phi} < 1$, the last term fades and the weights add up. The surprises are unrelated, so the variance is $\sigma^2(1 + \phi^2 + \phi^4 + \dots) = \sigma^2/(1-\phi^2)$.

Read the same line forwards. Then $x_{t+h}$ is $\phi^h x_t$ plus surprises that come after $t$, and their mean, given the past, is zero. That is [eq:fade]. If $\abs{\phi} \ge 1$, the weights do not fade, and the variance grows for as long as the series runs.
:::

## Short records forget

Now suppose that the truth is 0.95. A surprise needs 13.5 quarters to lose half of its size. You have forty quarters of data and run the regression. What will it say?

| Quarters in the record | Average estimate when the truth is 0.95 | Half-life it implies |
|---|---|---|
| 40 | 0.84 | 4 quarters |
| 80 | 0.89 | 6 quarters |
| 200 | 0.93 | 9 quarters |

Nine short records in ten make the memory look shorter than it is, although the regression is right and the model is true.

More than half of the trouble is the mean. A slow series can spend ten years on one side of its true mean. The regression takes the average of those ten years for the mean, and so it sees a return that is not there.

The rest comes from the division. When luck makes a record look slow, the record also wanders further. So errors upwards are divided by a larger number than errors downwards.

::: proof The size of the bias
Let $T$ be the number of pairs $(y_{t-1}, y_t)$, and let the surprises be independent. The error of least squares is $N/D$, with $N = \sum (x_{t-1} - \bar x)\,\varepsilon_t$ and $D = \sum (x_{t-1} - \bar x)^2$. To first order in $1/T$, the mean of a ratio is $\E N/\E D - \Cov(N, D)/(\E D)^2$.

**The mean's share.** Only $-T\bar x\bar\varepsilon$ has a mean. A surprise at $t$ is part of every later value, with weights $1, \phi, \phi^2, \dots$, so $\E N \approx -\sigma^2/(1-\phi)$. With $\E D \approx T\sigma^2/(1-\phi^2)$ the first term is $-(1+\phi)/T$.

**The division's share.** The value $x_{t+j}$ contains $\phi^{j+1}x_{t-1} + \phi^j\varepsilon_t$. Its square therefore contains $2\phi^{2j+1}x_{t-1}\varepsilon_t$, which moves with the term $x_{t-1}\varepsilon_t$ of $N$. Let $\gamma$ be the variance of the series, so that $\sigma^2 = \gamma(1-\phi^2)$. Summed over $j$ and $t$ this gives $\Cov(N, D) \approx 2\phi\, T\gamma^2$, and the second term is $-2\phi/T$.

Together

$$
\E[\hat\phi] - \phi \;\approx\; -\frac{1 + 3\phi}{T}.
$$

That such estimates are biased was already the subject of a paper of 1954 [@marriott1954].
:::

Try the correction on the bill rate. The estimate is 0.958 from 201 pairs of quarters, so $(1 + 3\cdot 0.958)/201$ adds 0.019. It looks like nothing. Yet the half-life goes from 16 quarters to 30.

::: practice Before you say how long
- Report memory as a half-life, with its interval. For the bill rate $\hat\phi$ runs from 0.91 to 1.00, which sounds tight. In half-lives it runs from two years to never.
- In a short record add $(1 + 3\hat\phi)/T$ and say what changes.
- When the interval touches one, the usual tables fail. [Unit roots](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide) are the next question.
:::

One thing an autoregression can never do is to listen to anybody but itself. The picture holds three series of an invented economy. Slide the rate back over output: the two fit best four quarters apart, and no autoregression would ever tell you.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
assert y.shape == (202, 3)
assert round(y[when == 1978.25, 0][0], 1) == 15.4
assert round(y[when == 1978.5, 0][0], 1) == 3.9
assert round(100*np.expm1(y[when == 1978.25, 0][0]/100), 1) == 16.7
assert round(y[when == 1981.25, 2][0], 1) == 15.3
assert round(y[when == 1982.25, 2][0], 1) == 12.0
kept = []
for s in y.T:
    x = s[:-1] - s[:-1].mean()
    f = x @ s[1:]/(x @ x)
    e = s[1:] - s[1:].mean() - f*x
    kept.append((f, np.sqrt(e @ e/199/(x @ x))))
f = np.array(kept)[:, 0]
assert list(np.round(100*f)) == [30, 64, 96]
assert list(np.round(100*f**4)) == [1, 17, 84]
half = np.log(0.5)/np.log(f)
assert half[0] < 1 and round(half[1], 1) == 1.6 and round(half[2]) == 16
f, se = kept[2]
low, high = f - 1.96*se, f + 1.96*se
assert (round(low, 2), round(high, 2)) == (0.91, 1.00) and high > 1
assert round(np.log(0.5)/np.log(low)) == 8
more = (1 + 3*f)/201
assert round(more, 3) == 0.019
assert round(np.log(0.5)/np.log(f + more)) == 30
assert round(np.log(0.5)/np.log(0.95), 1) == 13.5
rng = np.random.default_rng(1)
for T, mean, life in [(40, 0.84, 4), (80, 0.89, 6), (200, 0.93, 9)]:
    e = rng.normal(size=(T, 6000))
    z = np.empty_like(e)
    z[0] = e[0]/np.sqrt(1 - 0.95**2)
    for t in range(1, T):
        z[t] = 0.95*z[t - 1] + e[t]
    x = z[:-1] - z[:-1].mean(0)
    est = (x*z[1:]).sum(0)/(x*x).sum(0)
    assert abs(est.mean() - mean) < 0.006, est.mean()
    assert abs(np.log(0.5)/np.log(est.mean()) - life) < 0.6
    assert T > 40 or abs((est < 0.95).mean() - 0.9) < 0.015
    # with the true mean known, a third to a half of the lean is left
    known = (z[:-1]*z[1:]).sum(0)/(z[:-1]**2).sum(0)
    left = (0.95 - known.mean())/(0.95 - est.mean())
    assert 0.3 < left < 0.5, (T, left)
```

=== read | var-from-ar1-to-var-02 | Nine numbers, and what they say together
skills: var.var-stationarity, var.var-stability
minutes: 9
level: advanced
figure: var/surprise

Does growth care about the interest rate? An autoregression cannot tell you, because each series hears only itself. So let all three listen to all three. Regress each on last quarter's growth, inflation and bill rate. That is three regressions with three slopes each: nine numbers.

| Next quarter's | growth says | inflation says | the bill rate says |
|---|---|---|---|
| growth | 0.29 | −0.10 | −0.07 |
| inflation | 0.00 | 0.50 | 0.28 |
| bill rate | 0.03 | 0.02 | 0.94 |

**A row listens, a column speaks.** The picture adds up one row in an invented economy: open a quarter, and see what the past promised and what came.

The faintest voice in the row for growth is the bill rate's: −0.07, with a t statistic of −0.7. Would you leave it out?

Before you do, ask the same nine numbers about growth *two years* ahead. Apply them eight times over, once for each quarter. The row becomes −0.01, −0.01 and −0.13. Growth's own voice has died away. Almost all that the model still has to say comes from the rate. It speaks softly, but it goes on speaking for years.

::: statement A vector autoregression of order one
Let $y_t$ be a column of $k$ series with $y_t = c + A\,y_{t-1} + u_t$. The surprises $u_t$ have mean zero and variance $\Sigma$, and nobody can foresee them from the past. If $I - A$ can be inverted, the system has one point of rest, the $m$ with $m = c + Am$, and

$$ {#eq:power}
\E[\,y_{t+h} - m \mid y_t\,] = A^h\,(y_t - m).
$$

This fades from every starting point exactly when every eigenvalue of $A$ is smaller than one in absolute value. Such a system is called **stable**.
:::

So neither the size of an entry nor its t statistic tells you how long it matters. The eigenvalues do. Each of them is the memory of one mixture of the series. Here they are 0.95, 0.49 and 0.29.

::: proof A system is k memories in disguise
Take means out. Applying $A$ once a period gives [eq:power], because later surprises have mean zero.

Now let $w'$ be a row with $w'A = \lambda w'$, a left eigenvector of $A$. Multiply the whole system by it:

$$
w'y_t = \lambda\,(w'y_{t-1}) + w'u_t.
$$

The mixture $w'y_t$ is an autoregression of order one with memory $\lambda$. The last lesson applies: it fades if $\abs{\lambda} < 1$ and otherwise it does not.

If the $k$ eigenvalues differ, the $k$ rows are independent, and each series is a combination of the $k$ mixtures. So $A^h$ fades exactly when every $\lambda^h$ does. With a repeated eigenvalue a power of $h$ can stand beside $\lambda^h$, and $\lambda^h$ still wins. Complex eigenvalues come in pairs, and the mixtures of such a pair turn while they fade. That is a cycle.
:::

In the American system the mixture behind 0.95 is the bill rate, plus 0.05 of growth, plus 0.04 of inflation. One long memory sits inside the system, and it is nearly the rate itself.

::: example Two shops that answer each other
Two bakeries stand across a street. Each morning a bakery keeps half of its own last price cut and answers 0.6 of the other's. Alone, either would calm down within days. Together

$$
A = \begin{pmatrix} 0.5 & 0.6 \\ 0.6 & 0.5 \end{pmatrix}.
$$

The mixture "both together" has memory $0.5 + 0.6 = 1.1$. The mixture "one against the other" has $0.5 - 0.6 = -0.1$. So their prices become equal within two days, and then they fall together for ever. If one of them once cuts by 1 euro, each has cut by 1.30 after ten days and by 3.36 after twenty.
:::

No number in that matrix is above 0.6. **Calm parts can make a system that explodes.**

::: pitfall The model talks for longer than it has listened
The nine numbers were fitted to steps of one quarter. Everything beyond is algebra, the same matrix multiplied by itself. Ask the data instead: regress growth on the three series *eight quarters* earlier. The rate's coefficient is +0.10 and not −0.13, and the three together explain 3 % of growth. The model gave a clear answer to a question that the data hardly answer.
:::

::: practice Reading a system
- Print the largest eigenvalue beside every VAR, and turn it into a half-life.
- For a horizon you care about, read the row of $A^h$, not the row of $A$.
- Before you believe a long horizon, ask the data directly. [Module 6](/lab/vector-autoregression/#var-projections-idea) shows how.
:::

Sims proposed such systems in 1980. The large models of the day told causes apart by restrictions. He argued that those were unlikely to be true, and showed how to work without them [@sims1980].

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
def slopes(x, z):
    X = np.column_stack([np.ones(len(x)), x])
    B = np.linalg.lstsq(X, z, rcond=None)[0]
    e = z - X @ B
    s2 = (e**2).sum(0)/(len(x) - 4)
    se = np.sqrt(np.outer(np.diag(np.linalg.inv(X.T @ X)), s2))
    return B[1:].T, (B/se)[1:].T, 1 - e.var(0)/z.var(0)
A, t, _ = slopes(y[:-1], y[1:])
told = [[0.29, -0.10, -0.07], [0.00, 0.50, 0.28], [0.03, 0.02, 0.94]]
assert np.allclose(np.round(A, 2), told), A
assert round(t[0, 2], 1) == -0.7 and round(t[1, 2], 1) == 3.5
far = np.linalg.matrix_power(A, 8)[0]
assert list(np.round(far, 2)) == [-0.01, -0.01, -0.13]
lam, W = np.linalg.eig(A.T)
assert sorted(np.round(lam, 2)) == [0.29, 0.49, 0.95]
w = W[:, lam.argmax()]
assert list(np.round(w/w[2], 2)) == [0.05, 0.04, 1.0]
direct, _, r2 = slopes(y[:-8], y[8:])
assert round(direct[0, 2], 2) == 0.10 and round(100*r2[0]) == 3
shops = np.array([[0.5, 0.6], [0.6, 0.5]])
for days, cut in [(10, 1.30), (20, 3.36)]:
    both = np.linalg.matrix_power(shops, days)[:, 0]
    assert list(np.round(both, 2)) == [cut, cut]
two = np.linalg.matrix_power(shops, 2)[:, 0]
assert abs(two[0] - two[1]) < 0.011
```

=== code | var-from-ar1-to-var-03 | Three listeners, three voices
skills: var.var-estimation, var.var-stationarity
minutes: 10
level: advanced

Here are the three regressions, written out and checked against the library. The picture follows the row for growth into the future. Each line is one voice: what today's value adds to growth $h$ quarters later, if that value stands one standard deviation above its mean.

Before you run it, guess: after how many quarters does the bill rate speak louder than growth itself?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from statsmodels.tsa.api import VAR

# United States, quarters from 1959 to 2009. Growth and inflation
# are in % at an annual rate, the three-month bill rate in %.
d = sm.datasets.macrodata.load_pandas().data
names = ["growth", "inflation", "bill rate"]
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(),
                     d["tbilrate"]])[1:]

# three regressions with the same regressors, solved at once
X = np.column_stack([np.ones(len(y) - 1), y[:-1]])
B = np.linalg.lstsq(X, y[1:], rcond=None)[0]
A = B[1:].T
# the library agrees
assert np.allclose(A, VAR(y).fit(1).coefs[0])

print("a row listens, a column speaks")
print(" "*10 + "".join(f"{n:>11s}" for n in names))
for name, row in zip(names, A):
    print(f"{name:10s}" + "".join(f"{v:z11.2f}" for v in row))
memories = np.sort(np.abs(np.linalg.eigvals(A)))[::-1]
print("the three memories:", memories.round(2))

quarters = np.arange(13)
voices = [np.linalg.matrix_power(A, h)[0]*y.std(0) for h in quarters]
voices = np.array(voices)
louder = np.abs(voices[:, 2]) > np.abs(voices[:, 0])
print(f"from quarter {louder.argmax()} the rate is the louder one")

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
places = [(0.7, 2.6), (4.2, 0.1), (8.0, -0.7)]
for j, colour in enumerate(["C0", "C3", "C1"]):
    plt.plot(quarters, voices[:, j], color=colour)
    plt.text(*places[j], names[j], color=colour)
plt.ylim(-0.9, 3.7)
plt.xticks(range(0, 13, 4))
plt.xlabel("quarters later")
plt.ylabel("added to growth, points")
```

After two quarters. Growth starts far louder and is silent within a year. The rate grows louder until the fifth quarter, because it works through its own long memory.

An entry that is small and "insignificant" one quarter ahead carries nearly the whole forecast two years ahead. That is what the *model* says. Whether growth obeys is another question, and [module 4](/lab/vector-autoregression/#var-granger-forecasting-01) puts it to the test.

```python check
assert louder.argmax() == 2
assert np.abs(voices[:, 2]).argmax() == 5
assert not np.iscomplex(np.linalg.eigvals(A)).any()
assert abs(voices[4, 0]) < 0.02
```

=== interactive | var-from-ar1-to-var-04 | Two bakeries across a street
skills: var.var-stability
minutes: 7
level: advanced
param: keep | Share of its own last cut each keeps | 0 to 0.95 by 0.05 | 0.5
param: ab | How much bakery A answers to B | −0.9 to 0.9 by 0.1 | 0.6
param: ba | How much bakery B answers to A | −0.9 to 0.9 by 0.1 | 0.6

On day 0 bakery A cuts its price by 1 euro, and nobody ever surprises anybody again. Lower one of the answers until the street calms down. Then let B do the *opposite* of what A does: set its answer to −0.6. What happens to the prices?

```python
import numpy as np
import matplotlib.pyplot as plt

keep, ab, ba, days = {{keep}}, {{ab}}, {{ba}}, 30
A = np.array([[keep, ab], [ba, keep]])

path = [np.array([-1.0, 0.0])]
for _ in range(days):
    path.append(A @ path[-1])
path = np.array(path)

memory = np.linalg.eigvals(A)
size, turn = np.abs(memory).max(), np.abs(np.angle(memory)).max()

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.plot(path[:, 0], color="C0", marker="o", ms=3, label="bakery A")
plt.plot(path[:, 1], color="C1", marker="o", ms=3, label="bakery B")
tall = min(5, max(1.2, 1.1*np.abs(path).max()))
plt.ylim(-tall, tall)
plt.xlabel("days")
plt.ylabel("price against the usual, euros")
plt.legend(loc="upper left")

print(f"the two memories: {np.round(np.abs(memory), 2)}")
if size > 1 + 1e-9:
    print("no way back: every day the largest one wins")
elif size > 1 - 1e-9:
    print("on the edge: it neither fades nor grows")
else:
    half = np.log(0.5)/np.log(size) if size > 0 else 0
    print(f"calm again: half is gone after {half:.1f} days")
if 0 < turn < np.pi - 1e-9 and np.iscomplex(memory).any():
    print(f"prices circle, once in {2*np.pi/turn:.1f} days")
```

What decides is what each keeps, plus what comes back round the street. With $k$ for the share kept and $a$, $b$ for the two answers, the memories are $k \pm \sqrt{ab}$. If B ignores A, that root is zero, and even a strong reply by A cannot feed itself.

When one follows and the other flees, $ab$ is negative, the memories are complex, and the prices circle. A single series with one lag can never do that. If a VAR has cycles, they come from here. The nine American numbers have none: their three memories are real.

=== quiz | var-from-ar1-to-var-05 | One entry of nine
skills: var.var-estimation
minutes: 3
level: advanced

In the American system the entry in the row of inflation and the column of the bill rate is 0.28, with a t statistic of 3.5. What does it say?

- [ ] A rate raised by one point causes 0.28 points of inflation. :: That treats a forecast as an order. The bank may have raised the rate because it saw inflation coming.
- [ ] A point more inflation today means a rate 0.28 points higher next quarter. :: That is the entry on the other side of the diagonal, which is 0.02.
- [ ] Inflation and the rate have a correlation of 0.28 in the same quarter. :: The entry links two different quarters. What happens within one quarter stands in the surprises.
- [x] A rate one point higher raises the *forecast* of next quarter's inflation by 0.28. :: All else equal today. A row listens, a column speaks, and what is said is a forecast.
hint: Which series stands on the left of that equation, and which is older?
explain: A coefficient of a VAR compares forecasts from two starting points. It does not say what follows when somebody pushes one series by hand.

=== quiz | var-from-ar1-to-var-06 | Which street never calms down?
skills: var.var-stability
minutes: 4
level: advanced

Each pair of bakeries follows the rule of the last lessons. Only one of these streets ends in a price war without end. Which?

- [ ] Both keep 0.9 of their own last cut and ignore each other. :: Slow, but it fades: both memories are 0.9.
- [ ] Both keep 0.6. One answers 0.9 of the other's cut, and the other never answers. :: An answer that gets no answer cannot feed itself. Both memories are 0.6.
- [x] Both keep 0.7. One answers 0.5 of the other's cut, the other answers 0.2. :: The larger memory is 0.7 + √(0.5 × 0.2) = 1.02.
- [ ] Both keep 0.8. One answers 0.5, the other does the opposite with −0.3. :: The prices circle, and each day shrinks them to 0.89 of their size.
hint: The share kept, plus and minus the root of the product of the answers.
explain: The largest single number, 0.9, stands on two streets that calm down. What counts is what comes back after a round trip.

=== numeric | var-from-ar1-to-var-07 | Larger before it is smaller
skills: var.var-stationarity
minutes: 4
level: advanced

Growth keeps 0.3 of itself and takes −0.1 times last quarter's bill rate. The bill rate keeps 0.9 of itself and ignores growth. Today the rate is one point above its usual level, and growth is at its mean. Where do you expect growth two quarters from now, measured from its mean? Write a minus if it lies below.

answer: −0.12
tol: 0.004
hint: The rate has two roads to growth, one with a stop at each series.
explain: The two roads give −0.1 × 0.3 = −0.03 and 0.9 × (−0.1) = −0.09, together −0.12. One quarter ahead it is only −0.10. In a system an effect can grow before it fades.

```python check
import numpy as np
A = np.array([[0.3, -0.1], [0.0, 0.9]])
assert np.isclose(A[0, 1], -0.10)
# the two roads
assert np.allclose([A[0, 1]*A[0, 0], A[1, 1]*A[0, 1]], [-0.03, -0.09])
answer = (A @ A)[0, 1]
```
