---
course: financial
module: dependence
title: 7 · When everything falls together
summary: How bad one day can be, how two prices share their worst days, and what a crash does to a correlation.
---

=== read | financial-dependence-tail | How bad can a day be?
skills: financial.extreme-values
minutes: 10
level: advanced
figure: financial/tail

At the end of 2007 Google had 847 returns behind it. Its worst day had cost 8.5 %. A new client asks you how bad a day can get.

The spread of those returns was 2.1 % a day. Under a normal law with that spread, a loss of 11.6 % comes once in 330,000 years. It came nine months later, on 29 September 2008.

Nobody had asked the normal law about bad days. It was fitted to all days, and most days are ordinary. Then it carried its formula out to where no data stood. The picture of this lesson walks out there through 1,000 invented days. Beyond one standard deviation the normal law expects 317 of them, and 214 came. Beyond four it expects one day in 63 years, and 6 came.

So ask the bad days themselves.

## Beyond the line

Draw a line at a loss that one day in ten exceeds. For Google that is 1.95 %, and 85 days lie beyond it. Forget the others. How far beyond the line do the 85 reach?

The same question was first asked about old age: how long does somebody still live who has reached a great age? The answer is one family of laws, for losses as for lives.

::: statement The law beyond the line
Let $X$ be a loss and $u$ a line. For nearly every law in use, the excess $X - u$ of the days beyond the line comes ever closer, as $u$ rises, to the generalised Pareto law

$$ {#eq:gpd}
\P(X - u > y \mid X > u) = \Big(1 + \frac{\xi\,y}{\beta}\Big)^{-1/\xi}.
$$

$\beta > 0$ is a scale and $\xi$ the shape. At $\xi = 0$ it reads $e^{-y/\beta}$. If $k$ of $n$ days lie beyond $u$, the loss that a share $p$ of days exceeds is

$$ {#eq:level}
x_p = u + \frac{\beta}{\xi}\Big[\Big(\frac{n\,p}{k}\Big)^{-\xi} - 1\Big].
$$
:::

The shape decides everything far out. With $\xi < 0$ there is a worst possible loss. With $\xi = 0$ each further point becomes rarer at a steady rate. With $\xi > 0$ the tail is a power law, and moments of order $1/\xi$ and above do not exist. Below one, $\xi$ also says how deep the days beyond a far line go: on average to $1/(1-\xi)$ times the line. At $\xi = \tfrac13$ that is half as much again, where a normal law adds next to nothing.

::: proof Why it must be this family
Balkema and de Haan proved the theorem in 1974, and Pickands in 1975 [@balkema1974; @pickands1975]. Here is its heart. Let the excess over $u$ follow [eq:gpd], and raise the line by $v$. Then

$$
\begin{aligned}
\P(X - u - v > y \mid X > u + v)
&= \frac{\big(1 + \xi(v+y)/\beta\big)^{-1/\xi}}{\big(1 + \xi v/\beta\big)^{-1/\xi}} \\
&= \Big(1 + \frac{\xi\,y}{\beta + \xi v}\Big)^{-1/\xi}.
\end{aligned}
$$

It is the same law with the same $\xi$. Only the scale has moved, to $\beta + \xi v$. A limit over ever higher lines must have this property, because raising the line once more may change its scale and nothing else. The long part of the theorem shows that no other law has it.

For [eq:level] write $\P(X > x) = \P(X > u)\,\P(X > x \mid X > u)$. Put $k/n$ for the first factor and [eq:gpd] with $y = x - u$ for the second. Set the product equal to $p$ and solve for $x$.

*How deep.* For $0 < \xi < 1$ add up [eq:gpd] over all $y > 0$: the average excess is $\beta/(1-\xi)$. Raise the line by $v$ and it is $(\beta + \xi v)/(1-\xi)$. So the average loss beyond the line $u + v$, divided by that line, tends to $1 + \xi/(1-\xi) = 1/(1-\xi)$.
:::

## What 85 days know

| Line crossed by | Days beyond | Shape ξ | One day in 1,000 loses more than | 11.6 % comes once in |
|---|---|---|---|---|
| 20 % of days | 170 | 0.08 | 8.9 % | 17 years |
| 10 % | 85 | −0.04 | 8.2 % | 74 years |
| 5 % | 43 | −0.01 | 8.3 % | 48 years |
| 3 % | 26 | 0.03 | 8.3 % | 36 years |

Not 330,000 years. But not one number either. Take the 10 % line and ask which answers the 85 days can live with, at 95 %. For the loss of one day in 1,000 they run from 7 to 12 %. For the return of an 11.6 % day they run from 3 years to never.

**The tail does not tell you when. It tells you not to be surprised.**

::: pitfall Where to draw the line
A low line lets ordinary days vote on the law of the extremes. A high one leaves a handful of voters. There is no right answer, only a visible one: draw $\hat\xi$ against the line, stay where it is steady, and show two lines.
:::

::: pitfall Storms come in bunches
The theorem counts days as if they were strangers, and wild days are not. So the intervals above are too short. McNeil and Frey joined two tools in 2000 [@mcneil2000]. Divide each return by its GARCH volatility first, and give the tail only what is left. On the morning of 29 September 2008 that recipe puts the loss of one day in 1,000 at 9.4 % instead of 8.2 %.
:::

::: practice What to report
- The line, the days beyond it, $\hat\xi$ with its interval, and a second line.
- The interval of any extreme loss, from the likelihood. It reaches much further up than down.
- For shares, do not be shy of $\xi$ near a third. A study of 40 million prices found tails that thin out with a power of about 3 [@gopikrishnan1998].
:::

```python check
import numpy as np
from scipy.optimize import minimize
from scipy.signal import lfilter
from scipy.stats import norm
import matplotlib.cbook as cbook
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
c, day = d["close"], d["date"][1:]
loss = -100*(c[1:]/c[:-1] - 1)
known = day < np.datetime64("2008-01-01")
L, n = loss[known], known.sum()
bad = np.flatnonzero(day == np.datetime64("2008-09-29"))[0]
W = loss[bad]
assert (n, round(L.max(), 1), round(W, 1), round(L.std(), 1)) == (847, 8.5,
                                                                   11.6, 2.1)
assert abs(1/norm.sf((W - L.mean())/L.std())/252 - 330693) < 400
def fit(x):
    def f(t):
        inside = 1 + t[0]*x/t[1]
        if t[1] <= 0 or inside.min() <= 0 or abs(t[0]) < 1e-5:
            return 1e9
        return len(x)*np.log(t[1]) + (1 + 1/t[0])*np.log(inside).sum()
    runs = [minimize(f, [a, x.mean()], method="Nelder-Mead",
                     options=dict(xatol=1e-7, fatol=1e-9, maxiter=2000))
            for a in (0.1, 0.3)]
    return min(runs, key=lambda r: r.fun).x
rows = {0.2: (170, 0.08, 8.9, 17), 0.1: (85, -0.04, 8.2, 74),
        0.05: (43, -0.01, 8.3, 48), 0.03: (26, 0.03, 8.3, 36)}
for share, told in rows.items():
    u = np.quantile(L, 1 - share)
    x = L[L > u] - u
    k = len(x)
    xi, b = fit(x)
    level = u + b/xi*((n*0.001/k)**-xi - 1)
    years = n/k*(1 + xi*(W - u)/b)**(1/xi)/252
    got = (k, round(xi, 2), round(level, 1), round(years))
    assert got == told, got
assert round(np.quantile(L, 0.9), 2) == 1.95
e2 = (loss - L.mean())**2
def path(t):
    first = e2[known].mean()
    return lfilter([1], [1, -t[2]], np.r_[first, t[0] + t[1]*e2[:-1]])
def misfit(t):
    if min(t) <= 0 or t[1] + t[2] >= 1:
        return 1e9
    s2 = path(t)[known]
    return np.sum(np.log(s2) + e2[known]/s2)
t = minimize(misfit, [0.3, 0.1, 0.8], method="Nelder-Mead",
             options=dict(maxiter=2000, xatol=1e-6, fatol=1e-8)).x
s = np.sqrt(path(t))
Z = (L - L.mean())/s[known]
u = np.quantile(Z, 0.9)
x = Z[Z > u] - u
xi, b = fit(x)
far = L.mean() + s[bad]*(u + b/xi*((n*0.001/len(x))**-xi - 1))
assert round(far, 1) == 9.4, far
# the average loss beyond a far line, over the line: power 3, and normal
from scipy.stats import pareto
a = pareto(3).isf(1e-6)
assert abs(pareto(3).expect(lb=a, conditional=True)/a - 1.5) < 0.01
a = norm.isf(1e-6)
assert norm.pdf(a)/1e-6/a < 1.05
```

=== code | financial-dependence-quiet | What the quiet years knew
skills: financial.extreme-values
minutes: 12
level: advanced

You stand on the last day of 2007 with 847 returns of Google. Fit the tail beyond the 10 % line and set it beside the normal law. The dotted lines are the three worst days of the year that follows. The fit never sees them.

Up to which loss do you expect the two laws to agree?

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook
from scipy.optimize import minimize
from scipy.stats import norm

d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
loss = -100*(d["close"][1:]/d["close"][:-1] - 1)
known = d["date"][1:] < np.datetime64("2008-01-01")
L, n = loss[known], known.sum()

u = np.quantile(L, 0.90)  # then try: 0.80
x = L[L > u] - u          # how far beyond the line
k = len(x)

def fits(shape, scale):
    # the log-likelihood of the days beyond the line
    inside = 1 + shape*x[:, None]/scale
    with np.errstate(all="ignore"):
        ll = -k*np.log(scale) - (1 + 1/shape)*np.log(inside).sum(0)
    return np.where((inside > 0).all(0), ll, -np.inf)

xi, beta = minimize(lambda t: -fits(t[:1], abs(t[1:]))[0],
                    [0.2, x.mean()], method="Nelder-Mead").x
top = fits(np.array([xi]), np.array([beta]))[0]

def beyond(v):
    # the share of days that lose more than v
    return k/n*(1 + xi*(v - u)/beta)**(-1/xi)

def possible(pairs):
    # keep (loss v, share p) if some shape makes it nearly as likely
    shapes = np.linspace(-0.6, 1.2, 120)
    return [(v, p) for v, p in pairs if fits(
        shapes, (v - u)*shapes/((n*p/k)**-shapes - 1)).max() > top - 1.92]

worst, mean, sd = loss[~known].max(), L.mean(), L.std()
print(f"{n} days, the worst lost {L.max():.1f} %")
print(f"then came {worst:.1f} %")
once = 1/norm.sf((worst - mean)/sd)/252
print(f"  normal law: once in {once:,.0f} years")
years = np.exp(np.linspace(0, np.log(1e5), 150))
soon = 1/possible([(worst, 1/(252*y)) for y in years])[0][1]/252
print(f"  the tail:   once in {1/beyond(worst)/252:.0f} years, "
      f"maybe {soon:.0f}")
far = u + beta/xi*((n/1000/k)**-xi - 1)
ok = possible([(v, 1/1000) for v in np.arange(5, 20, 0.1)])
print(f"one day in 1,000: over {far:.1f} % "
      f"({ok[0][0]:.0f} to {ok[-1][0]:.0f})")

v = np.linspace(u, 14, 200)
plt.figure(figsize=(6, 3.7))
plt.plot(np.sort(L)[::-1], np.arange(1, n + 1)/n, "o", ms=3,
         label="the days")
plt.plot(v, beyond(v), color="C1", label="law of the tail")
plt.plot(v, norm.sf((v - mean)/sd), color="C2", label="normal law")
plt.legend()
for later in np.sort(loss[~known])[-3:]:
    plt.axvline(later, color="C3", ls=":")
plt.yscale("log")
plt.xlim(0, 13)
plt.ylim(1e-5, 1)
plt.xlabel("loss of a day, %")
plt.ylabel("share of days that lose more")
```

They part at a loss of about 5 %, which one day in a hundred exceeds. From there the normal law falls away like a stone. At 8.5 %, a loss these years had already seen, it is too low by a factor of forty. Even the tail's own line passes below the five worst days, so it may still be too kind.

So look at the interval. On this evidence an 11.6 % day once in three years could not be ruled out. The honest sentence for the client is not "once in 74 years". It is: "Rare, and nothing in the record says that it cannot be next year."

Now lower the line to 0.80 and see how much of the answer was your choice.

```python check
assert abs(once - 330693) < 400
assert round(1/beyond(worst)/252) in (74, 75) and round(soon) == 3
assert possible([(worst, 1/(252*1e5))])
assert round(far, 1) == 8.2
assert abs(ok[0][0] - 6.85) < 0.12 and abs(ok[-1][0] - 12.15) < 0.12, ok
assert 0.005 < np.mean(L > 5.1) < 0.012
assert 0.5 < norm.sf((5 - mean)/sd)/beyond(5) < 0.8
assert 33 < beyond(8.48)/norm.sf((8.48 - mean)/sd) < 47
five = np.sort(L)[::-1][:5]
assert (beyond(five) < np.arange(1, 6)/n).all()
```

=== read | financial-dependence-copula | Two pairs with one correlation
skills: financial.tail-dependence
minutes: 11
level: advanced

Here are two invented pairs of shares. In both pairs each share, taken alone, follows the same normal law. In both pairs the correlation is 0.50. A chart of five years looks much the same.

Now count the days on which both shares of a pair have one of their own worst days.

| Both among their own worst | Pair A | Pair B |
|---|---|---|
| 5 % of days | once in 82 days | once in 58 days |
| 1 % | once in 3.1 years | once in 1.4 years |
| 0.1 % | once in 73 years | once in 15 years |

One number cannot hold a whole relation. **A correlation is an average over all days, and a crash is a corner.**

## Take the margins away

The law of one share taken alone is called its margin. To see the corner, get rid of both margins: forget how far a share fell and keep only its rank. A day at the edge of the worst hundredth gets 0.01, whatever the share. Two shares then live on a square, and all that is left in the square is how they move together. Sklar showed in 1959 that this split is always possible [@sklar1959].

::: statement The copula and its corner
Let $X$ and $Y$ have continuous distribution functions $F$ and $G$. The copula of the pair is $C(u, v) = \P(F(X) \le u,\; G(Y) \le v)$, and

$$ {#eq:sklar}
\P(X \le x,\; Y \le y) = C\big(F(x), G(y)\big).
$$

The lower tail dependence is the chance that one is in its corner, given that the other is:

$$
\lambda = \lim_{q \to 0} \frac{C(q, q)}{q}.
$$

A normal copula with $|\rho| < 1$ has $\lambda = 0$. A $t$ copula with $\nu$ degrees of freedom has

$$ {#eq:lambda}
\lambda = 2\,T_{\nu+1}\!\left(-\sqrt{\frac{(\nu+1)(1-\rho)}{1+\rho}}\right),
$$

with $T_{\nu+1}$ the distribution function of Student's $t$ with $\nu + 1$ degrees.
:::

Pair A has a normal copula. Pair B has a $t$ copula with $\nu = 4$, for which $\lambda$ is 0.26. Go as far out as you like: in one crash of the first share in four, the second is there too. In pair A that chance fades to nothing.

::: proof Sklar's split, and the two corners
$F$ and $G$ rise, so $X \le x$ is the event $F(X) \le F(x)$ up to chance zero, and the same for $Y$. That is [eq:sklar].

Now the corner. Both copulas are symmetric in their two arguments, so the slope of $C(q,q)$ in $q$ is $2\,\P(V \le q \mid U = q)$. A ratio of two functions that both start at zero has the limit of its slopes. Hence $\lambda = 2\lim \P(Y \le x \mid X = x)$ as $x$ falls without end, with $X$ and $Y$ on their natural scale.

*Normal.* Given $X = x$, $Y$ is normal with mean $\rho x$ and variance $1 - \rho^2$. So the chance is

$$
\Phi\!\left(\frac{x - \rho x}{\sqrt{1-\rho^2}}\right) = \Phi\!\left(x\sqrt{\frac{1-\rho}{1+\rho}}\right) \longrightarrow 0.
$$

*Student.* Given $X = x$, $Y$ has $\nu + 1$ degrees, centre $\rho x$ and squared scale $(1-\rho^2)(\nu + x^2)/(\nu+1)$. The scale grows with $|x|$. So the argument does not run away. It settles on $-\sqrt{(\nu+1)(1-\rho)/(1+\rho)}$, which is [eq:lambda].
:::

## One storm, two ships

Where does pair B get its corner? Draw two normal shocks with correlation 0.5, as for pair A. Then multiply *both* by the same random size. On most days the size is ordinary. Now and then it is three or four, for both at once. (Last, each share is bent back to its normal law. That moves no rank, so the corner stays.)

You know that size from the last modules. It is volatility, and it is shared. That is enough to make worst days meet, even without any correlation. Set $\rho = 0$ and $\nu = 4$. The two shares are uncorrelated, and yet they have a worst 1 % day together nine times as often as independent ones.

::: pitfall A formula with an empty corner
In 2000 Li showed how to price baskets of loans with a copula, and that the practice of the day amounted to a normal one [@li2000]. A normal copula says that disasters do not come together. For the safest slices of such baskets, that is the only question. Donnelly and Embrechts tell what happened next, and take the normal copula's drawbacks apart [@donnelly2010].
:::

The same question can be put to banks. How far does the line of the whole system move when one bank is in distress? Adrian and Brunnermeier measure that, and find that debt, size and booming prices foretell it [@adrian2016].

::: practice Look into the corner
- Replace each return by its rank over $n + 1$ and draw the square. Then look at the corner, and at the opposite one.
- Print the share of common worst days at 5 %, 2 % and 1 %, with the counts behind them.
- Put beside them what a normal pair with your correlation would give.
- Check both ends. For international share markets Longin and Solnik rejected the normal law in the lower tail and not in the upper one [@longin2001].
:::

One limit: the corner is a matter of few days. In four years a worst 1 % holds ten of them, so an estimate of $\lambda$ is always a reading of a dozen events.

```python check
import numpy as np
from scipy import stats
from scipy.integrate import quad
N, t = stats.norm, stats.t
def pair_a(q, rho=0.5):
    b = N.ppf(q)
    f = lambda x: N.pdf(x)*N.cdf((b - rho*x)/np.sqrt(1 - rho**2))
    return quad(f, -np.inf, b)[0]
def pair_b(q, rho=0.5074, nu=4):
    b = t.ppf(q, nu)
    def f(x):
        size = np.sqrt((nu + 1)/((nu + x*x)*(1 - rho**2)))
        return t.pdf(x, nu)*t.cdf((b - rho*x)*size, nu + 1)
    return quad(f, -np.inf, b, limit=300)[0]
assert (round(1/pair_a(.05)), round(1/pair_b(.05))) == (82, 58)
years = [1/pair_a(.01)/252, 1/pair_b(.01)/252,
         1/pair_a(.001)/252, 1/pair_b(.001)/252]
assert (round(years[0], 1), round(years[1], 1)) == (3.1, 1.4)
assert (round(years[2]), round(years[3])) == (73, 15)
def corner(rho, nu):
    return 2*t.cdf(-np.sqrt((nu + 1)*(1 - rho)/(1 + rho)), nu + 1)
assert round(corner(.5074, 4), 2) == 0.26
assert abs(pair_b(1e-6)/1e-6 - corner(.5074, 4)) < 0.005
assert round(pair_b(.01, 0.0)/.0001) == 9
rng = np.random.default_rng(1)
z = rng.normal(size=(2, 400000))
z[1] = .5074*z[0] + np.sqrt(1 - .5074**2)*z[1]
s = np.sqrt(4/rng.chisquare(4, 400000))
b = N.ppf(t.cdf(z*s, 4))
assert abs(np.corrcoef(b)[0, 1] - 0.50) < 0.006
```

=== interactive | financial-dependence-dial | Pull the corner
skills: financial.tail-dependence
minutes: 6
level: advanced
param: rho | Correlation ρ of the shocks | 0 to 0.9 by 0.1 | 0.5
param: nu | Degrees of freedom ν of pair B | 2 to 30 by 1 | 4
param: worst | Worst share of days, % | 0.5 to 10 by 0.5 | 2

Twenty years of days for each pair. Every share has the same normal law. The strong dots are days on which both shares have one of their own worst days. Of all other days one in five is drawn.

Set the correlation to 0. Pair A becomes a round cloud. What shape will pair B take? Then raise ν and watch pair B turn into pair A.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import ndtri, stdtr

rng = np.random.default_rng(7)
rho, nu, worst, days = {{rho}}, {{nu}}, {{worst}}/100, 5000
z = rng.normal(size=(2, days))
z[1] = rho*z[0] + np.sqrt(1 - rho**2)*z[1]
# pair B: one random size multiplies both shocks of the day
size = np.sqrt(nu/rng.chisquare(nu, days))
# back to a normal law for each share, so that only the link differs
pairs = {"pair A": z, "pair B": ndtri(stdtr(nu, z*size))}

line = ndtri(worst)
fig, axes = plt.subplots(1, 2, figsize=(6, 3.4), sharey=True)
for ax, (name, (x, y)) in zip(axes, pairs.items()):
    both = (x < line) & (y < line)
    # one day in five is drawn, and every common bad day
    ax.plot(x[::5], y[::5], ".", color="C3", ms=2.5, alpha=0.6)
    ax.plot(x[both], y[both], ".", color="C2", ms=6)
    ax.axvline(line, color="C3", ls=":")
    ax.axhline(line, color="C3", ls=":")
    ax.set_xlim(-4.5, 4.5)
    ax.set_ylim(-4.5, 4.5)
    ax.set_xlabel(f"{name}, first share")
    r = np.corrcoef(x, y)[0, 1]
    print(f"{name}: correlation {r:.2f}, strong dots {both.sum()}")
axes[0].set_ylabel("second share")
print(f"independent shares would have {days*worst**2:.1f}")
far = 2*stdtr(nu + 1, -np.sqrt((nu + 1)*(1 - rho)/(1 + rho)))
print(f"far out, B still shares {far:.0%} of crashes")
```

At $\rho = 0$ pair B is a star. It has corners in all four directions, because a big size pushes both shares somewhere, but not always the same way. Share markets are more closely tied in falls than in rises [@longin2001]. For that, a copula must also tell down from up. Patton built such copulas for two exchange rates in 2006, and let them change with the times [@patton2006].

=== read | financial-dependence-crash | A correlation that rises by itself
skills: financial.tail-dependence
minutes: 10
level: advanced

Two share markets have a correlation of 0.50 in calm times. In the crash it reads 0.79. "Now everything falls together," says the report. "The link has changed."

Here is how these two markets were made. The second is half of the first plus news of its own, in calm and in crash alike. Nothing in the link has changed. Only the first market shook harder: its variance was five times as large.

::: statement Correlation borrows from volatility
Let $y = \beta x + e$, with $e$ independent of $x$. Between two periods let only the variance of $x$ change, to $k$ times its calm value. Then the correlation moves from $\rho$ to

$$ {#eq:borrow}
\rho_k = \rho\,\sqrt{\frac{k}{1 + (k-1)\rho^2}},
$$

and you undo it with

$$ {#eq:undo}
\rho = \frac{\rho_k}{\sqrt{1 + (k-1)(1 - \rho_k^2)}}.
$$
:::

::: proof Only the odds move
The squared correlation is the share of the variance of $y$ that comes from $x$. Write it as odds: explained over unexplained,

$$
\frac{\rho^2}{1-\rho^2} = \frac{\beta^2\Var(x)}{\Var(e)}.
$$

Make $\Var(x)$ larger by the factor $k$, and the odds grow by the factor $k$. So $\rho_k^2/(1-\rho_k^2) = k\,\rho^2/(1-\rho^2)$. Solve for $\rho_k$ and you have [eq:borrow]. Divide the odds by $k$ instead, and you have [eq:undo].
:::

With $\rho = 0.5$ and $k = 5$ the odds go from a third to five thirds, and the correlation to 0.79. Forbes and Rigobon used this in 2002 on the crash of 1987, on Mexico in 1994 and on Asia in 1997. After the correction there was virtually no increase left [@forbes2002].

## You choose the days, and the days choose the number

No crisis is needed. Take one world with a constant correlation of 0.50, and compute it on some days only.

| Days on which the first market | Correlation |
|---|---|
| did anything | 0.50 |
| moved by less than one spread | 0.30 |
| moved by more than two spreads | 0.81 |
| fell by more than two spreads | 0.19 |

Choose the big days and the correlation leaps. Choose only the big falls, and it collapses, because among those days the first market hardly varies. In both rows the link is the same.

So a high correlation in the falls alone is worth more than it looks. A normal world would show a low one there. Longin and Solnik made that comparison for international share markets: correlation rises in falling markets, and not in rising ones [@longin2001].

::: pitfall A test that finds contagion everywhere
Take 250 calm days and 60 wild ones from the world above. The usual test for a higher correlation cries contagion in 97 % of such samples. After [eq:undo] it does so in fewer than 1 %. That is too shy for a test at 5 %: the corrected number shakes less than the usual error allows for.

The correction also believes too much. It holds the private news $e$ of the second market at its calm size. And it takes every extra move of the first for one that is passed on. A market in a crash has news that stays at home. Then [eq:undo] takes away too much. Corsetti, Pericoli and Sbracia allowed for home news in Hong Kong in October 1997, and found contagion in 5 of 17 countries [@corsetti2005].
:::

::: practice Ask the slope
- Say how the days were chosen, and choose them before you look.
- Report the slope $\hat\beta$ beside the correlation. If only the size of the moves has changed, the slope stays where it was. If it falls, look for news that stays at home.
- Compare the spread of $e$ in both periods. It decides whether the correction is fair.
- Let volatility move first and correlation second. Engle's DCC does that in two steps [@engle2002].
- With many shares, shrink the sample matrix before you trust it. Ledoit and Wolf say that nobody should use it raw to build a portfolio [@ledoit2004].
:::

::: aside What is left without the market
Most pairs of shares move together because the market moves both. Take the market out of each first, and ask which pairs still do. The [page of a name](/flows/ticker/) in Flows lists them under *Moves with*, from rank correlations over half a year. The share of false finds is held at 5 %, as [many tests](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many) at once demand.
:::

A correlation that rises by arithmetic still hurts. The link is the same, but the first market now explains five eighths of the second instead of a quarter. Spreading your money protects you only from what the two do not share.

```python check
import numpy as np
rise = lambda r, k: r*np.sqrt(k/(1 + (k - 1)*r*r))
undo = lambda r, k: r/np.sqrt(1 + (k - 1)*(1 - r*r))
assert round(rise(0.5, 5), 2) == 0.79 and abs(undo(rise(.5, 5), 5) - .5) < 1e-9
assert abs(rise(0.5, 5)**2 - 5/8) < 1e-12
# choosing days by x changes the variance of x and nothing else
from scipy.stats import norm
far = norm.pdf(2)/norm.sf(2)
inside = 1 - 2*norm.pdf(1)/(1 - 2*norm.sf(1))
got = [round(rise(0.5, v), 2) for v in (1, inside, 1 + 2*far,
                                         1 + 2*far - far**2)]
assert got == [0.50, 0.30, 0.81, 0.19], got
rng = np.random.default_rng(1)
x = rng.normal(size=2000000)
y = 0.5*x + np.sqrt(0.75)*rng.normal(size=len(x))
assert abs(np.corrcoef(x[x < -2], y[x < -2])[0, 1] - 0.19) < 0.01
def corr(a, b):
    a, b = a - a.mean(1)[:, None], b - b.mean(1)[:, None]
    return (a*b).sum(1)/np.sqrt((a*a).sum(1)*(b*b).sum(1))
S = 4000
a, b = rng.normal(size=(S, 250)), rng.normal(size=(S, 60))*np.sqrt(5)
r1 = corr(a, .5*a + np.sqrt(.75)*rng.normal(size=a.shape))
r2 = corr(b, .5*b + np.sqrt(.75)*rng.normal(size=b.shape))
se = np.sqrt(1/247 + 1/57)
cry = (np.arctanh(r2) - np.arctanh(r1))/se > 1.645
k = b.var(1)/a.var(1)
calmer = (np.arctanh(undo(r2, k)) - np.arctanh(r1))/se > 1.645
assert abs(cry.mean() - 0.97) < 0.012 and calmer.mean() < 0.0125
gap = np.arctanh(undo(r2, k)) - np.arctanh(r1)
assert gap.std() < 0.7*se
# news of the first market that stays at home grows tenfold, no link moves
def seen(home, days):
    f = rng.normal(size=(S, days))
    x = f + np.sqrt(0.5*home)*rng.normal(size=f.shape)
    return x, 0.5*f + np.sqrt(0.75)*rng.normal(size=f.shape)
(a, ya), (b, yb) = seen(1, 250), seen(10, 60)
r1, r2, k = corr(a, ya), corr(b, yb), b.var(1)/a.var(1)
assert r2.mean() < 0.6*r1.mean() and undo(r2, k).mean() < 0.35*r1.mean()
assert np.mean((b*yb).mean(1)/b.var(1)) < 0.4*np.mean((a*ya).mean(1)/a.var(1))
```

=== code | financial-dependence-clouds | One line, two clouds
skills: financial.tail-dependence
minutes: 10
level: advanced

The two markets of the last lesson, day by day: 250 calm days and 60 wild ones. Compute the slope and the correlation in each period, then undo what the wilder market did.

You know by now which number will hold. So guess the second run instead: with `own=5` the private news grows as well. Which of the two correlations will mislead then, the raw one or the corrected one?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(235)
# the second market is half of the first, plus news of its own
def day_by_day(days, wild, own):
    first = np.sqrt(wild)*rng.normal(size=days)
    news = np.sqrt(0.75*own)*rng.normal(size=days)
    return first, 0.5*first + news

calm = day_by_day(250, wild=1, own=1)
crash = day_by_day(60, wild=5, own=1)  # then try: own=5

def link(x, y):
    x, y = x - x.mean(), y - y.mean()
    return x @ y/(x @ x), x @ y/np.sqrt((x @ x)*(y @ y))

k = crash[0].var()/calm[0].var()
print(f"variance of the first market: times {k:.1f}")
for name, pair in [("calm days", calm), ("the crash", crash)]:
    slope, r = link(*pair)
    print(f"{name}: slope {slope:.2f}, correlation {r:.2f}")
undone = r/np.sqrt(1 + (k - 1)*(1 - r**2))
print(f"the crash, with calm-sized moves: {undone:.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot(*crash, "o", color="C2", ms=4, label="the crash")
plt.plot(*calm, "o", color="C0", ms=3, alpha=0.7, label="calm days")
ends = np.array([-5.5, 5.5])
plt.plot(ends, 0.5*ends, color="C3", ls=":", label="the link")
plt.legend()
plt.xlabel("first market, %")
plt.ylabel("second market, %")
```

The slope is nearly the same in both clouds. The correlation went from 0.48 to 0.79, although both clouds hug one line. A wide cloud around a line looks tighter than a short one, and correlation measures the look. (In other draws the two slopes lie about 0.05 apart, and the two correlations 0.29.)

Now give the private news five times its variance as well, with `own=5`. The corrected number is the one that misleads. The raw correlation comes back to about one half, as in calm times. The correction drags it far below. Every correction assumes something, and here you can see what.

```python check
slopes = link(*calm)[0], link(*crash)[0]
assert [round(s, 2) for s in slopes] == [0.48, 0.49]
assert (round(link(*calm)[1], 2), round(link(*crash)[1], 2)) == (0.48, 0.79)
assert round(undone, 2) == 0.51
raw, low = [], []
for _ in range(300):
    a, b = day_by_day(250, 1, 1), day_by_day(60, 5, 5)
    r, g = link(*b)[1], b[0].var()/a[0].var()
    raw.append(r)
    low.append(r/np.sqrt(1 + (g - 1)*(1 - r*r)))
assert abs(np.mean(raw) - 0.5) < 0.03 and np.mean(low) < 0.30
apart = []
for _ in range(1000):
    (s1, r1), (s2, r2) = link(*day_by_day(250, 1, 1)), link(
        *day_by_day(60, 5, 1))
    apart.append((abs(s2 - s1), r2 - r1))
apart = np.median(apart, axis=0)
assert abs(apart[0] - 0.05) < 0.006 and abs(apart[1] - 0.29) < 0.012, apart
```

=== codechallenge | financial-dependence-corner | Count the common crashes
skills: financial.tail-dependence
minutes: 12
level: advanced

Twelve invented years of two shares, `a` and `b`, in per cent a day. One is twice as wild as the other.

Turn each into ranks: `u` and `v` hold the rank of every day, from 1 for the worst, divided by the number of days plus 1. Then compute `corner`: of the days that are among the worst 2 % for `a`, the share that is also among the worst 2 % for `b`. Last, `times`: how much larger that is than for two independent shares.

```python starter
import numpy as np

rng = np.random.default_rng(17)
days, q = 3000, 0.02
z = rng.normal(size=(2, days))
z[1] = 0.5*z[0] + np.sqrt(0.75)*z[1]
size = np.sqrt(3/rng.chisquare(3, days))
a, b = 1.1*z[0]*size, 2.4*z[1]*size

def ranks(x):
    return ...

u, v = ranks(a), ranks(b)
corner = ...
times = ...
```

```python tests
order = np.argsort(np.argsort(a)) + 1
assert np.allclose(u, order/(days + 1)), "rank 1 is the worst day of a"
assert np.allclose(ranks(5*b), v), "ranks do not know the size of a share"
right = np.sum((u <= q) & (v <= q))/np.sum(u <= q)
assert np.isclose(corner, right), "common bad days over the bad days of a"
assert np.isclose(times, right/q), "independent shares would give q"
print(f"{np.sum(u <= q)} worst days of a, b shares {corner:.0%}")
print("a normal pair would share half as many")
print(f"independent shares: {q:.0%}, {times:.0f} times less")
```

```python solution
import numpy as np

rng = np.random.default_rng(17)
days, q = 3000, 0.02
z = rng.normal(size=(2, days))
z[1] = 0.5*z[0] + np.sqrt(0.75)*z[1]
size = np.sqrt(3/rng.chisquare(3, days))
a, b = 1.1*z[0]*size, 2.4*z[1]*size

def ranks(x):
    return (np.argsort(np.argsort(x)) + 1)/(len(x) + 1)

u, v = ranks(a), ranks(b)
corner = np.sum((u <= q) & (v <= q))/np.sum(u <= q)
times = corner/q
```

hint: `np.argsort(np.argsort(x))` gives every day its place in the order, from 0 for the smallest.
hint: `(u <= q) & (v <= q)` marks the common bad days. Divide their number by the number of bad days of a.
hint: For independent shares the chance that b joins is q itself.
success: Ranks took the size of each share away, and what was left in the corner was the link.

```python check
from scipy.integrate import quad
from scipy.stats import norm
line = norm.ppf(0.02)
f = lambda x: norm.pdf(x)*norm.cdf((line - 0.5*x)/np.sqrt(0.75))
normal = quad(f, -np.inf, line)[0]/0.02
assert round(100*normal) == 17 and round(corner/normal, 1) == 2.0
```

=== numeric | financial-dependence-level | One day in a thousand
skills: financial.extreme-values
minutes: 5
level: advanced

You drew the line at a daily loss of 2 %. Of 1,000 days, 100 lie beyond it. The excesses follow a generalised Pareto law with shape ξ = 0.25 and scale β = 1.2. Which loss does one day in 1,000 exceed, in per cent?

answer: 12.4
tol: 0.1
unit: %
hint: Put $np/k = 1/100$ into the formula: 100 to the power 0.25 is 3.16.
explain: The bracket is 3.16 minus 1, and 1.2/0.25 is 4.8. So the loss is 2 + 4.8 times 2.16, which is 12.4 %.

```python check
answer = 2 + 1.2/0.25*((1000*0.001/100)**-0.25 - 1)
```

=== truefalse | financial-dependence-zero | Uncorrelated, and in the same storm
skills: financial.tail-dependence
minutes: 2
level: advanced

If two shares have a correlation of exactly zero, a worst day of one says nothing about the chance of a worst day of the other.

answer: false
hint: Multiply two independent shocks by the same random size.
explain: Zero correlation means that they do not lean the same way. If they share their volatility, big days come together, and so do bad ones.

=== quiz | financial-dependence-shape | What a shape of 0.4 forbids
skills: financial.extreme-values
minutes: 3
level: advanced

The losses of a share have a tail with shape ξ = 0.4. Someone reports the kurtosis of the returns: 14 in the first five years, 31 in ten. What is going on?

- [ ] The share has become riskier in the last five years. :: Perhaps. But this would happen to a share that never changed at all.
- [ ] Ten years are too few, and the number will settle with more. :: It will not settle. Each new extreme day lifts it again.
- [x] The fourth moment does not exist, so its estimate never settles. :: Moments exist only below the order 1/0.4 = 2.5. The variance does, the fourth moment does not.
- [ ] One of the two samples holds an error in the prices. :: Worth a check, but fat tails alone do this.
hint: Which moments does a power tail with 1/ξ = 2.5 still have?
explain: A tail that thins with the power 2.5 has a mean and a variance and nothing beyond. A sample kurtosis is then a story about its largest day.

=== case | financial-dependence-funds | Two funds, one storm
skills: financial.tail-dependence, financial.extreme-values
minutes: 8
level: advanced

A foundation holds half of its money in fund A and half in fund B. The yearly report says: "In the crash the correlation nearly doubled. B has begun to copy A. We suggest replacing B by a fund that keeps its distance."

| | 48 calm months | 12 crash months |
|---|---|---|
| Spread of A, a month | 2.0 % | 4.6 % |
| Spread of B, a month | 2.1 % | 2.7 % |
| Correlation of A and B | 0.40 | 0.71 |
| Slope of B on A | 0.42 | 0.42 |

step: What does the table say about "B has begun to copy A"?
- [ ] It supports it: a correlation of 0.71 is no accident. :: It says that A explains more of B. That happens when A shakes harder and nothing else changes.
- [ ] It supports it, because the spread of B rose as well. :: It rose by what 0.42 times the wilder A adds, and no more.
- [x] It speaks against it: the slope of B on A has not moved. :: B still gives 0.42 for each point of A. With twelve months that number has an error of 0.13, so say "no sign of copying" and not "proof".
- [ ] It proves that B keeps its distance from A. :: B follows A as closely as before, in the crash as in calm months.
explain: The variance of A is 5.3 times its calm value. That alone turns a correlation of 0.40 into 0.71.

step: "Then nothing is wrong, and spreading the money worked as planned." What do you say?
- [x] The protection shrank when it was needed, by arithmetic. :: Half and half cut the average spread by 16 % in calm months, and by 7 % in the crash.
- [ ] Agreed: the link is unchanged, so the protection is unchanged. :: The link is unchanged. What the two share has grown, and that part cannot be spread away.
- [ ] No, the foundation should have held A alone. :: Its spread was 4.6 % in the crash, against 3.4 % for the mix.
explain: With a correlation of 0.40 the mix has a spread of 1.7 %, against an average of 2.05 %. With 0.71 it is 3.4 against 3.7 %.

step: They ask how often both funds have one of their worst months together. Sixty months are at hand. What do you offer?
- [ ] The number from a normal copula with correlation 0.40 :: Its corner is empty far out, so it promises what a storm does not keep.
- [x] The count in the worst tenth, with a warning :: A tenth of sixty is six months. That is honest about how little sixty months know of a corner.
- [ ] The count in the worst 1 % of the sixty months :: That is less than one month.
explain: Print the count, and print beside it what a normal pair would give. Then stress the portfolio with a common storm instead of a formula.

step: What goes into the report?
- [ ] "The average correlation is 0.46, and we plan with that number." :: An average over calm months describes the days on which nobody needs protection.
- [ ] "Correlations are unstable, so diversification is a myth." :: The mix was still safer than A in every month type of the table.
- [x] "The link is unchanged. Plan for 0.7, and not for 0.4." :: B gives as much for each point of A as before. In a storm both shake together, and that is what the money must survive.
explain: The link did not break. The plan did, because it was made for calm weather.

```python check
import numpy as np
calm, wild = 2.0, 4.6
k = (wild/calm)**2
assert round(k, 1) == 5.3
assert round(0.40*np.sqrt(k/(1 + (k - 1)*0.16)), 2) == 0.71
B = 0.42*calm/0.40
own = np.sqrt(B**2 - (0.42*calm)**2)
B2 = np.sqrt((0.42*wild)**2 + own**2)
assert (round(B, 1), round(B2, 1), round(0.42*wild/B2, 2)) == (2.1, 2.7, 0.71)
assert round(own/(wild*np.sqrt(11)), 2) == 0.13
def mix(a, b, r):
    return np.sqrt(a*a/4 + b*b/4 + r*a*b/2)
m1, m2 = mix(calm, B, 0.40), mix(wild, B2, 0.42*wild/B2)
assert (round(m1, 1), round(m2, 1)) == (1.7, 3.4)
assert round(100*(1 - m1/((calm + B)/2))) == 16
assert round(100*(1 - m2/((wild + B2)/2))) == 7
assert round((calm + B)/2, 2) == 2.05 and round((wild + B2)/2, 1) == 3.7
assert round((48*0.40 + 12*0.71)/60, 2) == 0.46
```
