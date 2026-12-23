---
course: implied
module: implied-premium
title: 3 · What the market pays to be rid of risk
summary: Option prices know chance times fear. What that does to a probability, to a volatility, and to the move an event is priced for.
---

=== read | implied-premium-idea | Priced at 29, happens in 14
skills: implied.priced-chances
minutes: 9
level: advanced
figure: implied/fear

SYA101 is a fund that holds a whole market. The market is invented, so its truth is known. On most days the price only shakes, by 14 % a year. Once in four years, on average, it falls by about a tenth in a day.

The people who trade its options know all of this. The fund stands at 100, and every price here is paid at expiry, which keeps interest out of the way.

| One year from now | In the option prices | In truth |
|---|---|---|
| Chance of standing below 90 | 29 % | 14 % |
| Chance of standing below 80 | 13 % | 4 % |
| Volatility of the year | 18.2 % | 15.2 % |
| Average growth above interest | 0 % | 7 % |

Is the market blind? Print the right-hand column in every newspaper tomorrow, and no price would move. Everybody knew.

Think of a house. It burns down with chance 1 in 1,000 a year, and the insurance costs 2 in 1,000 of its value. Nobody who pays is mistaken about fires. A dollar that arrives when the house is gone is worth more than a dollar on an ordinary day.

A put on a whole market is such a policy, with one difference. An insurer can pool a million houses, so the price of a house stays near its chance. Nobody can pool a year in which almost everything has lost.

::: statement Two laws for one price
Let $P$ be the law by which things happen, and let $X$ be what a claim pays at expiry. If the prices leave no free money, there is a positive random variable $M$ with $\E_P[M] = 1$, the **kernel**, such that every claim costs $\E_P[MX]$. Define a second law: $Q(A)$ is the part of the average of $M$ that falls into $A$. Then:

1. **The price** of $X$ is its average under the second law, $\E_Q[X]$.
2. **The gap** between the two averages is a covariance: $\E_Q[X] - \E_P[X] = \Cov_P(M, X)$.
3. **The limit.** Prices reveal $Q$ at best. Any other law $P'$ with the same possible outcomes fits the same prices, with a kernel of its own.
:::

A claim is dearer than its average payment when it pays in the states where the kernel is high. **A price knows chance times fear, and never which is which.**

::: proof With finitely many outcomes
**The price.** Let outcome $s$ have chance $p_s > 0$. Suppose that a ticket which pays 1 in $s$ and nothing otherwise can be bought and sold at $q_s$. Were $q_s$ zero or negative, the ticket would be free money. So $q_s > 0$. All tickets together pay 1 for certain, and a certain dollar paid at expiry costs a dollar. So $\sum_s q_s = 1$, and the $q_s$ are the chances of a law: this is $Q$.

Put $M_s = q_s/p_s$. It is positive, and $\E_P[M] = \sum_s p_s\,q_s/p_s = 1$. A claim that pays $X_s$ is a bundle of $X_s$ tickets for each $s$. It costs $\sum_s q_s X_s$, which is $\E_Q[X]$ and also $\E_P[MX]$.

**The gap.** $\E_P[MX] - \E_P[M]\,\E_P[X]$ is the covariance of $M$ and $X$, and $\E_P[M] = 1$.

**The limit.** Give outcome $s$ any other chance $p'_s > 0$ and set $M'_s = q_s/p'_s$. Every ticket costs what it did before.

Where some tickets are missing, or the outcomes never end, there is still a kernel, but several may fit. That proof is due to Harrison and Kreps [@harrison1979].
:::

## One number makes the whole table

In this market the kernel is easy to write down. The options are priced as if the fund fell once a year. In truth it falls once in four. Nothing else differs: once you know how often it fell, the two laws agree. So the kernel only counts. With $N$ falls in the year it is the ratio of two Poisson chances, one with mean 1 and one with mean 1/4:

$$ {#eq:kernel}
M = e^{-0.75}\; 4^{N}.
$$

::: example A dollar in a bad year
| Falls in the year | Chance in truth | Kernel | Chance in the prices |
|---|---|---|---|
| 0 | 77.9 % | 0.47 | 36.8 % |
| 1 | 19.5 % | 1.89 | 36.8 % |
| 2 | 2.4 % | 7.56 | 18.4 % |
| 3 or more | 0.2 % | 30 and up | 8.0 % |

A dollar in a year with one fall is worth four times a dollar in a year without. That ratio is the **fear** of this market, and it fills the first table.

It doubles the chance of a deep loss and lifts the volatility by three points. It also pays the owner of the fund. Three quarters of a fall a year are priced and do not come. At 9.35 % each, that is a growth of 7.0 % a year above interest.
:::

::: pitfall The sentence that goes wrong
"Options see a 29 % chance that the fund is down by a tenth in a year." They do not see. They charge. A ticket that pays one dollar in that case costs 29 cents, and here it pays in 14 years of 100. At 80 the price is more than three times the chance.

It works the other way as well. The chance of standing above 110 is priced at 28 % and is 41 % in truth. Good years are sold cheaply.
:::

::: practice Which law does the number belong to?
- Write "priced at", not "likely".
- When a chance out of options stands beside a poll or a forecast, ask of each number whether it is a price or a frequency.
- To learn about $P$ you need time: count what happened. One evening's prices, however many, know $Q$ alone.
:::

::: aside Can the truth be recovered all the same?
Ross showed in 2015 that it can, if chances and kernel are tied together in a certain way over time [@ross2015]. Borovička, Hansen and Scheinkman answered that the tie leaves out a part of the kernel which many models of asset prices contain [@borovicka2016]. What comes out is then not what people believe. The limit above is the short form of the quarrel: something must be assumed that no price can show. [One modest assumption](/lab/option-implied-information/#implied-premium-floor) buys a floor under the average, and no more. How a kernel is built from people's tastes is taught in [Money is worth most when you have least](/lab/generalized-method-of-moments/#gmm-pricing-kernel).
:::

```python check
import numpy as np
from math import exp, factorial, log
from scipy.special import ndtr
quiet, size, spread = 0.14, -0.10, 0.06
loss = 1 - exp(size + spread**2/2)
def below(k, falls, T=1.0):
    out = 0
    for n in range(40):
        m = log(100) + loss*T - quiet**2*T/2 + n*size
        s = (quiet**2*T + n*spread**2)**0.5
        out += exp(-falls*T)*(falls*T)**n/factorial(n)*ndtr((log(k) - m)/s)
    return out
told = {90: (29, 14), 80: (13, 4)}
for k, (q, p) in told.items():
    assert (round(100*below(k, 1)), round(100*below(k, .25))) == (q, p)
assert round(100*(1 - below(110, 1))) == 28
assert round(100*(1 - below(110, .25))) == 41
vol = lambda falls: 100*(quiet**2 + falls*(size**2 + spread**2))**0.5
assert (round(vol(1), 1), round(vol(.25), 1)) == (18.2, 15.2)
assert round(100*loss, 2) == 9.35 and round(75*loss, 1) == 7.0
chance = lambda f, n: exp(-f)*f**n/factorial(n)
rows = [(77.9, 0.47, 36.8), (19.5, 1.89, 36.8), (2.4, 7.56, 18.4)]
for n, (p, m, q) in enumerate(rows):
    assert round(100*chance(.25, n), 1) == p
    assert round(100*chance(1, n), 1) == q
    assert round(exp(-.75)*4**n, 2) == m
    assert np.isclose(chance(.25, n)*exp(-.75)*4**n, chance(1, n))
assert round(100*(1 - sum(chance(.25, n) for n in range(3))), 1) == 0.2
assert round(100*(1 - sum(chance(1, n) for n in range(3))), 1) == 8.0
assert exp(-.75)*4**3 > 30
```

=== interactive | implied-premium-dial | Turn up the fear
skills: implied.priced-chances
minutes: 6
level: advanced
param: fear | Fear: priced falls for each true one | 1 to 8 by 0.5 | 4
param: years | Years between two falls, in truth | 1 to 10 by 1 | 4
param: months | Months ahead | 1 to 12 by 1 | 12
param: drop | A loss of more than this, in % | 0 to 30 by 5 | 10

Two hills over the same prices of SYA101: what comes true, and what is paid for. Set the fear to 1 first. Which of the three lines in the output still differ, and how much of the long left tail is left?

Then raise it, and watch what the owner of the fund earns.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import gammaln

fear, years = {{fear}}, {{years}}
T, drop = {{months}}/12, {{drop}}/100

# Quiet days shake by 14 % a year; a fall takes about a tenth.
quiet, size, spread = 0.14, -0.10, 0.06
loss = 1 - np.exp(size + spread**2/2)
true, priced = 1/years, fear/years     # falls a year
x = np.linspace(35, 185, 3001)
n = np.arange(60)[:, None]

def hill(falls):
    # a sum of bells, one for every possible number of falls
    chance = np.exp(n*np.log(falls*T) - falls*T - gammaln(n + 1))
    centre = np.log(100) + (priced*loss - quiet**2/2)*T + n*size
    s = np.sqrt(quiet**2*T + n*spread**2)
    z = (np.log(x) - centre)/s
    return (chance*np.exp(-z*z/2)/(s*x*np.sqrt(2*np.pi))).sum(0)

def says(falls):
    deep = (hill(falls)*(x < 100*(1 - drop))).sum()*(x[1] - x[0])
    shake = np.sqrt(quiet**2 + falls*(size**2 + spread**2))
    return deep, shake

plt.figure(figsize=(6, 3.7))
for falls, colour, name in ((true, "C0", "what comes true"),
                            (priced, "C1", "what is priced")):
    y = hill(falls)
    plt.plot(x, y, color=colour, label=name)
    deep = x < 100*(1 - drop)
    plt.fill_between(x[deep], y[deep], color=colour, alpha=0.3)
plt.xlabel("the fund at the horizon")
plt.yticks([])
plt.legend()
(p, sp), (q, sq) = says(true), says(priced)
print(f"below {100*(1 - drop):.0f}: priced at {q:.1%}, true {p:.1%}")
print(f"volatility: priced {sq:.1%}, true {sp:.1%}")
print(f"the fund grows {(priced - true)*loss:.1%} a year above interest")
```

With a fear of 1 the hills lie on each other and all three gaps close. The left tail does not vanish, because falls are part of the truth. So a long left tail in option prices, the **skew**, proves nothing about fear by itself. The gap to what comes true does, and that takes a record of years.

Raise the fear, and the owner of the fund is paid for it: 7.0 % a year above interest at 4, and 16.4 % at 8.

```python check
assert [round(100*(f - 1)/4*loss, 1) for f in (4, 8)] == [7.0, 16.4]
```

=== read | implied-premium-variance | A basket that pays for the shaking
skills: implied.variance-premium
minutes: 11
level: advanced

You want to be paid when SYA101 shakes, whichever way it goes. One option will not do it. Buy a call, and after a rise you hold almost a share, which answers to the direction and hardly to the shaking.

A whole basket will do it. Hold options of every strike $K$, in the amount $2/K^2$ of each: puts below today's price, calls above. Beside them trade the forward once a day, by a rule that needs no forecast. When the month is over, you have been paid the sum of the squared daily returns, to within a few per cent. Nobody had to assume a model.

::: statement The strip of options
Let $F_0, \dots, F_n$ be the forward price day by day until expiry. Let $R_t = F_t/F_{t-1} - 1$ be the return of day $t$, and $r_t = \log(1+R_t)$. Then on every path

$$ {#eq:path}
\begin{aligned}
\sum_t r_t^2 \;=\;& 2\sum_t R_t \;-\; 2\log\frac{F_n}{F_0} \\
&- \sum_t\Big(\frac{r_t^3}{3} + \frac{r_t^4}{12} + \dots\Big).
\end{aligned}
$$

Let $O(K)$ be the price, paid at expiry, of the put if $K < F_0$ and of the call if $K \ge F_0$. Then

$$ {#eq:strip}
\E_Q\Big[\sum_t r_t^2\Big] \;\approx\; 2\int_0^\infty \frac{O(K)}{K^2}\,dK,
$$

and the error is the average of the last line of [eq:path] under $Q$.
:::

::: proof Two lines of algebra and one payoff
**The path.** Since $R = e^r - 1$, the series of the exponential gives $R - r = r^2/2 + r^3/6 + r^4/24 + \dots$. Double it, add up the days, and use $\sum_t r_t = \log(F_n/F_0)$. That is [eq:path].

**The first sum costs nothing.** $R_t$ is the gain on $1/F_{t-1}$ forwards held through day $t$. Entering a forward is free, so the average of $R_t$ under $Q$ is zero.

**The logarithm is a basket.** Put $f(S) = -\log(S/F_0)$ into the formula for [any payoff](/lab/option-implied-information/#implied-density-moments) of module 2. Its second derivative is $1/S^2$, which is the holding of the option at each strike. So the average of $-\log(F_n/F_0)$ under $Q$ is $\int_0^\infty O(K)/K^2\,dK$. Double it, and you have [eq:strip].
:::

A contract that pays the squared returns of the days, against a price fixed today, is called a **variance swap**. The strip is that price. Divide it by the time to expiry and take the root, and you have a volatility. It belongs to no single option and to no formula of Black and Scholes. Demeterfi, Derman, Kamal and Zou wrote the guide for practice [@demeterfi1999]. Britten-Jones and Neuberger proved the result without any model for paths that never jump [@brittenjones2000].

## The recipe behind the VIX

An exchange lists some strikes, not all. In 2003 the index of the Chicago exchange, the VIX, was redefined along these lines [@carrwu2006]. With prices paid at expiry it is

$$ {#eq:vix}
\text{VIX}^2 = \frac{2}{T}\sum_i \frac{\Delta K_i}{K_i^2}\,O(K_i) \;-\; \frac1T\Big(\frac{F}{K_0} - 1\Big)^2,
$$

where $\Delta K_i$ is the gap between strikes and $K_0$ the last strike at or below the forward $F$. The [rules of the exchange](https://cdn.cboe.com/api/global/us_indices/governance/VIX_Methodology.pdf) take puts below $K_0$, calls above it, and at $K_0$ the average of the two. The second term repairs that this split is not at $F$. Here is what the recipe makes of SYA101, one month out.

| What you use | Volatility |
|---|---|
| The truth in the prices | 18.2 % |
| Every strike, a cent apart | 18.0 % |
| A strike every 2.50 | 18.4 % |
| The same, from 90 to 110 only | 17.9 % |
| The option at the money alone | 16.5 % |

Three errors are at work. Falls take something away: a day of −10 % pays 97 % of its square, and a day of −20 % only 93 %. That is the cubic term. Strikes that lie far apart add something. Strikes that nobody quotes take it away again.

::: pitfall Two errors that shake hands
With a strike every 2.00 between 80 and 112 the recipe says 18.2 %, which is exactly right. It is right because the wide steps add what the falls remove. Change the chain, and the hands let go: if the puts below 90 are no longer quoted, the index drops by half a point. Nobody has changed their mind about anything.
:::

::: practice Before you compare two dates
- Print the lowest and the highest strike beside the index. A change in them is a change in the index.
- Keep the units apart: variance adds up over time and strikes, volatility does not. Here 18.2 % is 332 squared points a year.
- Do not call the option at the money "the market's volatility". It prices the middle of the distribution and leaves the falls out.
:::

```python check
import numpy as np
from math import exp, factorial
from scipy.special import ndtr
def O(K, T=1/12, falls=1.0):
    K, total = np.asarray(K, float), 0
    loss = 1 - exp(-0.10 + 0.06**2/2)
    for n in range(12):
        F = 100*exp(falls*loss*T + n*(-0.10 + 0.06**2/2))
        s = (0.14**2*T + n*0.06**2)**0.5
        d = np.log(F/K)/s + s/2
        c = F*ndtr(d) - K*ndtr(d - s)
        total = total + exp(-falls*T)*(falls*T)**n/factorial(n)*np.where(
            K < 100, c - F + K, c)
    return total
def index(K, step, T=1/12):
    return round(100*np.sqrt(2/T*(step/K**2*O(K)).sum()), 1)
assert round(100*(0.14**2 + 0.10**2 + 0.06**2)**0.5, 1) == 18.2
assert index(np.arange(30, 200, 0.01), 0.01) == 18.0
wide = np.arange(60, 141, 2.5)
assert index(wide, 2.5) == 18.4
assert index(wide[(wide >= 90) & (wide <= 110)], 2.5) == 17.9
assert index(np.arange(80, 113, 2.0), 2.0) == 18.2
half = np.arange(80, 113, 2.0)
assert 0.4 <= index(half, 2.0) - index(half[half >= 90], 2.0) <= 0.6
from scipy.optimize import brentq
at = lambda v: 200*ndtr(v*(1/12)**0.5/2) - 100 - O(100.0)
assert round(100*brentq(at, 0.01, 1), 1) == 16.5
paid = lambda r: 2*(exp(r) - 1 - r)/r**2
assert round(100*paid(np.log(0.9))) == 97
assert round(100*paid(np.log(0.8))) == 93
S = np.array([70.0, 95.0, 130.0])
k = np.arange(0.005, 400, 0.01)
for s in S:
    pay = np.where(k < 100, np.maximum(k - s, 0), np.maximum(s - k, 0))
    got = -(s - 100)/100 + (pay/k**2).sum()*0.01
    assert abs(got + np.log(s/100)) < 1e-4
assert round((0.14**2 + 0.0136)*1e4) == 332
# a month of days: 2/K^2 of each option and the daily trades
r = 0.01*np.random.default_rng(21).normal(size=21)
F = 100*np.exp(np.r_[0, r.cumsum()])
end = np.where(k < 100, np.maximum(k - F[-1], 0), np.maximum(F[-1] - k, 0))
held = 2*(end/k**2).sum()*0.01
daily = 2*((1/F[:-1] - 1/100)*np.diff(F)).sum()
assert abs((held + daily)/(r**2).sum() - 1) < 0.01
# no strike at the forward: the split at K0 and its repair
K = np.arange(61, 141, 2.5)
K0 = K[K <= 100].max()
call = O(K) + np.where(K < 100, 100 - K, 0)
put = call - 100 + K
use = np.where(K < K0, put, np.where(K > K0, call, (put + call)/2))
raw = 24*(2.5/K**2*use).sum()
both = [100*np.sqrt(raw - x) for x in (0, 12*(100/K0 - 1)**2)]
assert K0 == 98.5 and np.allclose(both, [19.14, 18.39], atol=0.01), both
```

=== codechallenge | implied-premium-strip | Build the index from the quotes
skills: implied.variance-premium
minutes: 12
level: advanced

Fourteen strikes of SYA101, one month before expiry, as they are quoted: puts below 100, calls from 100 on. The forward is 100, so the last term of the recipe is zero. A bid of nothing means that nobody wants to buy. (The exchange leaves such strikes out. Here they stay in and weigh next to nothing.)

Compute the middle of each quote as `mid`. Sum over the strikes to get `variance`, a year and as a fraction, and turn it into the `index` in per cent. Then find `left`, the share of the variance that comes from strikes below 95.

```python starter
import numpy as np

strike = np.arange(80, 113, 2.5)
bid = np.array([0.00, 0.02, 0.05, 0.09, 0.17, 0.29, 0.52, 0.98,
                1.87, 0.84, 0.30, 0.08, 0.01, 0.00])
ask = np.array([0.02, 0.04, 0.07, 0.12, 0.20, 0.32, 0.55, 1.02,
                1.94, 0.88, 0.33, 0.11, 0.03, 0.01])
T, step = 1/12, 2.5

mid = ...
variance = ...
index = ...
left = ...
```

```python tests
right = (bid + ask)/2
assert np.allclose(mid, right), "the middle lies between bid and ask"
each = 2/T*step/strike**2*right
assert np.isclose(variance, each.sum()), "2/T times the sum of step/K² O(K)"
assert np.isclose(index, 100*np.sqrt(each.sum())), "a root, in per cent"
share = each[strike < 95].sum()/each.sum()
assert np.isclose(left, share), "strikes below 95 over all strikes"
print(f"The index says {index:.1f} %, the truth is 18.2.")
print(f"Puts below 95 carry {left:.0%} of it.")
print(f"They cost {right[strike < 95].sum():.2f} dollars in all.")
```

```python solution
import numpy as np

strike = np.arange(80, 113, 2.5)
bid = np.array([0.00, 0.02, 0.05, 0.09, 0.17, 0.29, 0.52, 0.98,
                1.87, 0.84, 0.30, 0.08, 0.01, 0.00])
ask = np.array([0.02, 0.04, 0.07, 0.12, 0.20, 0.32, 0.55, 1.02,
                1.94, 0.88, 0.33, 0.11, 0.03, 0.01])
T, step = 1/12, 2.5

mid = (bid + ask)/2
each = 2/T*step/strike**2*mid
variance = each.sum()
index = 100*np.sqrt(variance)
left = each[strike < 95].sum()/variance
```

hint: Each strike adds `2/T*step/strike**2*mid`. Keep that array: you need it twice.
hint: The root of a variance is a volatility. Times 100, it is in per cent.
hint: `each[strike < 95].sum()/each.sum()` is the share on the left.
success: Fourteen prices, no model, and the volatility that made them comes back to a fifth of a point.

=== read | implied-premium-record | Ninety-six good months in a hundred
skills: implied.variance-premium
minutes: 11
level: advanced
figure: implied/decade

Every month somebody sells a variance swap on SYA101, which is insurance against its shaking. The seller receives 332 squared points, the priced variance, and pays out what comes. In 96 months of 100 a profit remains. On average it is 102.

That average is the **variance risk premium**: the priced variance less the one that comes. It is what buyers pay beyond the expected damage, and it is the reward of whoever stands on the other side.

To measure it looks easy. Note the index on the first day, add up the squared returns of the month, subtract, and average over many months. The trouble is hidden in the four other months.

::: statement What a record without a fall looks like
Quiet daily returns are independent and normal with variance $\sigma^2$ a year and mean zero. Falls come at random, $\lambda$ a year on average. Each month a seller receives the priced variance $v$ and pays the realised variance of 21 days, both a year. Then:

1. The average of received less paid is an unbiased estimate of the premium.
2. A record of $Y$ years holds no fall at all with chance $e^{-\lambda Y}$.
3. In such a record a month's gain has mean $v - \sigma^2$ and spread $\sigma^2\sqrt{2/21}$. Its yearly Sharpe ratio is near

$$ {#eq:calm}
\sqrt{12}\;\frac{v - \sigma^2}{\sigma^2\sqrt{2/21}}.
$$
:::

::: proof Three short reasons
The priced variance is the average of the month's variance under $Q$, and what comes has its average under $P$. Their difference is the premium of that month, and an average of unbiased numbers is unbiased.

The number of falls in $Y$ years is a Poisson count with mean $\lambda Y$. It is zero with chance $e^{-\lambda Y}$.

Without falls the realised variance is $\sigma^2$ times the mean of 21 squared standard normals. That mean has average 1 and variance $2/21$. The Sharpe ratio is the mean over the spread, times $\sqrt{12}$ for a year of independent months.
:::

::: example One decade in twelve
Here the priced variance is 332, the quiet one 196, and a fall comes once in four years.

| | A record without a fall | The truth |
|---|---|---|
| Average gain a month | 136 | 102 |
| Spread of the gain | 60 | 334 |
| Sharpe ratio, a year | 7.8 | 1.06 |
| Chance of such a decade | 8 % | |

A month with a fall loses about 1,500 on average: eleven good months. A decade without one happens once in twelve, and it shows a seller of genius.
:::

::: pitfall The standard error that has not seen the fire
The t statistic of a calm decade is about 25. It means nothing. The spread in its denominator was measured on the days that carry no risk. A standard error knows the storms in the sample and no others, and more digits do not help. Ask how many falls the record holds, and what one more would do to it.
:::

## What was found, and what is still open

| Work | Found |
|---|---|
| Coval and Shumway 2001 | At-the-money straddles (a call and a put together), freed of the market's direction, lose about 3 % a week [@coval2001] |
| Bakshi and Kapadia 2003 | Buyers of S&P 500 options who hedge lose on average, and more so when volatility is high [@bakshi2003gains] |
| Carr and Wu 2009 | A clear premium in the S&P and Dow indexes. Of 35 single shares 7 show one beyond doubt, and 23 when it is taken in logarithms [@carrwu2009] |
| Bollerslev, Tauchen and Zhou 2009 | After 1990, a high premium comes before high returns, most of all a quarter ahead [@bollerslev2009] |
| Dew-Becker, Giglio, Le and Rodriguez 2017 | From 1996 to 2014 only the shaking that came was dear. News about later shaking could be hedged for nothing on average [@dewbecker2017] |

**Is it too much?** Bondarenko concludes that no model in the class studied can explain the old prices of index puts [@bondarenko2014]. Broadie, Chernov and Johannes bring a warning that you have just met. Held against samples of the same length drawn from ordinary models, the gains from selling puts are not even inconsistent with Black and Scholes. Straddles are harder to explain, unless falls carry a premium [@broadie2009].

**Is it still there?** Dew-Becker and Giglio built options by trading the index itself back to 1926. Those earned no such premium. In the fifteen years before 2023 the listed options came to look like them, with a variance premium that shrank towards zero. They read this as a price set by the firms in the middle, whose costs of hedging fell [@dewbecker2023]. If they are right, the fear in the prices was partly the dealers' own. That is the subject of [module 4](/lab/option-implied-information/#implied-dealers-sign).

::: practice How to report a premium
- Subtract the variance of the same days that were priced. The month just past is a different month. (As a predictor, known today, Bollerslev, Tauchen and Zhou do use the month just past.)
- Give the number of falls in the sample, and the average with the worst month left out and counted twice.
- Write: "Over 19 years the priced variance stood 102 points above the realised one, on average. The record holds five falls. One more would lower the average by 7."
- How the realised part is measured well is taught in [One close, many minutes](/lab/financial-econometrics-risk-factor-models/#financial-realised-idea).
:::

```python check
import numpy as np
v, quiet, lam = 332.0, 196.0, 0.25
square = 0.10**2 + 0.06**2
fourth = 0.10**4 + 6*0.10**2*0.06**2 + 3*0.06**4
mean = v - quiet - 1e4*lam*square
calm = quiet*np.sqrt(2/21)
extra = 1e8*144*(lam/12)*(fourth + 4*0.14**2/252*square)
spread = np.sqrt(calm**2 + extra)
assert (round(mean), round(v - quiet), round(calm)) == (102, 136, 60)
assert round(spread) == 334
assert round(np.sqrt(12)*(v - quiet)/calm, 1) == 7.8
assert round(np.sqrt(12)*mean/spread, 2) == 1.06
assert round(100*np.exp(-2.5)) == 8 and 12 < np.exp(2.5) < 12.5
rng = np.random.default_rng(5)
r = 0.14/np.sqrt(252)*rng.normal(size=(300000, 21))
n = rng.poisson(lam/252, size=r.shape)
r += -0.10*n + 0.06*np.sqrt(n)*rng.normal(size=r.shape)
gain, fell = v - 1e4*12*(r**2).sum(1), n.sum(1) > 0
assert round(100*(gain > 0).mean()) == 96
assert abs(gain[fell].mean() + 1500) < 60
assert round(1500/136) == 11
assert 24 < np.sqrt(120)*(v - quiet)/calm < 26
assert round(12e4*square/(19*12)) == 7
```

=== code | implied-premium-decades | Forty years of the same business
skills: implied.variance-premium
minutes: 10
level: advanced

One seller, one market, 480 months. Nothing changes from the first day to the last: not the price of the insurance, not the chance of a fall. Only luck does.

The code cuts this career into four decades and gives each its own t statistic. Before you run it, write down how much the four may differ. And in how many of a hundred such careers does a whole decade pass without a fall?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(8)
quiet, size, spread = 0.14, -0.10, 0.06
# falls a year: as they come, and as they are priced
true, priced = 1/4, 1
months, days = 480, 21

shake = quiet/np.sqrt(252)*rng.normal(size=(months, days))
falls = rng.poisson(true/252, size=(months, days))
jump = falls*size + np.sqrt(falls)*spread*rng.normal(size=(months, days))
r = shake + jump

# in squared points a year: what comes in, what is paid out
paid = 1e4*(quiet**2 + priced*(size**2 + spread**2))
came = 1e4*12*(r**2).sum(1)
gain = paid - came

print(f"priced {paid:.0f}, came {came.mean():.0f} on average")
print(f"gain a month {gain.mean():.0f} on average")
print(f"months with a gain {(gain > 0).mean():.0%}")
print(f"worst month {gain.min():,.0f}")
for k in range(4):
    g, n = gain[120*k:120*(k + 1)], falls[120*k:120*(k + 1)].sum()
    t = g.mean()/(g.std(ddof=1)/np.sqrt(120))
    print(f"decade {k + 1}: {n} falls, gain {g.mean():4.0f}, t = {t:.1f}")

year = np.arange(1, months + 1)/12
plt.figure(figsize=(6, 3.7))
plt.plot(year, gain.cumsum()/1000, color="C1")
plt.xlabel("years in the business")
plt.ylabel("all gains so far, thousands")
```

The four decades report t statistics of 23.2, 0.5, 5.0 and 15.0. The business was the same in all four, and its true average is 102.

The first decade saw no fall. A fund with that record would call its 23 a proof. The second saw four, one of them the worst month of the career, and would have closed the fund.

Nor is this career an odd one. Of a hundred such careers 29 hold a decade without a fall. In 45 the best t statistic is more than ten times the worst.

Change the seed and look for a decade that ends below zero. About one in 140 does.

```python check
got = [gain[120*k:120*(k + 1)] for k in range(4)]
t = [round(g.mean()/(g.std(ddof=1)/np.sqrt(120)), 1) for g in got]
assert t == [23.2, 0.5, 5.0, 15.0]
count = [int(falls[120*k:120*(k + 1)].sum()) for k in range(4)]
assert count[0] == 0 and count[1] == 4
assert 120 <= gain.argmin() < 240 and round(gain.mean()) == 101
rng = np.random.default_rng(0)
lost = calm = apart = 0
for _ in range(20):
    s = 0.14/np.sqrt(252)*rng.normal(size=(24000, 21))
    n = rng.poisson(0.25/252, size=s.shape)
    s += -0.10*n + 0.06*np.sqrt(n)*rng.normal(size=s.shape)
    g = (332 - 12e4*(s**2).sum(1)).reshape(50, 4, 120)
    t = g.mean(2)/g.std(2)
    lost += (t < 0).sum()
    apart += (t.max(1) > 10*np.maximum(t.min(1), 0)).sum()
    calm += (n.reshape(50, 4, -1).sum(2).min(1) == 0).sum()
assert 1/220 < lost/4000 < 1/95, lost
assert abs(calm/1000 - 0.29) < 0.05 and abs(apart/1000 - 0.45) < 0.05
```

=== read | implied-premium-floor | A floor without a record
skills: implied.priced-chances, implied.variance-premium
minutes: 10
level: advanced

Forty years were hardly enough to tell a good seller from a lucky one. What can a single evening say about the future of the fund itself?

Take the one-year options on SYA101. Buy one of each that is out of the money, at every whole dollar: puts below 100, calls from 100 on. The bill is 159 dollars. Twice the bill over 100 squared is 0.032.

Now think of somebody who has put everything into the fund, and who is not careless. Whoever is content with that expects the fund to grow by **at least 3.2 % a year above interest**. No record went into this number, and no average.

::: statement One assumption about people, and a floor
Let $R = S_T/F$ be the return over the forward, and $M$ the kernel. Then

$$ {#eq:floor}
\begin{aligned}
\E_P[R] - 1 &= \Var_Q(R) - \Cov_P(MR, R), \\
\Var_Q(R) &= \frac{2}{F^2}\int_0^\infty O(K)\,dK .
\end{aligned}
$$

Take an investor who knows $P$ and holds the fund and nothing else until expiry. Their relative risk aversion is a constant $\gamma \ge 1$, and at these prices they want no option. Then the covariance is not positive, and

$$ {#eq:least}
\E_P[R] - 1 \ge \Var_Q(R) .
$$

For $\gamma = 1$ both sides are equal.
:::

::: proof An identity, a strip and a sign
**The identity.** The forward is a fair price, so $\E_P[MR] = \E_Q[R] = 1$. In the same way $\E_P[MR \cdot R] = \E_Q[R^2] = 1 + \Var_Q(R)$. Hence $\Cov_P(MR, R) = 1 + \Var_Q(R) - \E_P[R]$.

**The strip.** Take $f(S) = (S/F)^2$ in the formula for [any payoff](/lab/option-implied-information/#implied-density-moments). Its second derivative is $2/F^2$ at every strike, so every option counts the same.

**The sign.** The wealth of this investor grows with $R$, and one more dollar is worth $R^{-\gamma}$ to them, up to a factor. At these prices they want neither more nor less of any claim. So each claim costs its payments weighted by that worth, and $M$ is proportional to $R^{-\gamma}$. Then $MR$ is proportional to $R^{1-\gamma}$, which never rises with $R$.

Draw $R$ and $R'$ independently. The product $(R^{1-\gamma} - R'^{\,1-\gamma})(R - R')$ is never positive, and its average is twice the covariance of $R^{1-\gamma}$ and $R$. With $\gamma = 1$ it is zero.
:::

How careful is $\gamma = 1$? Take a coin. Heads adds 12 % to everything you own, tails takes 10 % away. An investor with $\gamma = 1$ accepts. If you would not, your own $\gamma$ is above 1.

So the assumption asks for little. It stays an assumption all the same. What stands in its place is the covariance in [eq:floor], and no price will tell you that one.

## What the floor hears

Turn the fear of this market up and down, as in the [dial](/lab/option-implied-information/#implied-premium-dial), and set the floor beside the truth.

| Priced falls for each true one | 1 | 2 | 4 | 8 |
|---|---|---|---|---|
| Floor for a year | 2.3 % | 2.6 % | 3.2 % | 4.4 % |
| What the fund earns in truth | 0.0 % | 2.4 % | 7.3 % | 17.8 % |

On the left the floor is wrong. Nobody in that market is paid for risk, and the careful investor of the statement does not live there. On the right it holds, but it hardly stirs while the truth runs away from it. **The floor hears how much prices shake. It does not hear how much people mind.** (The dial prints a rate of growth, 7.0 and 16.4 %. Over the whole year that makes 7.3 and 17.8.)

::: pitfall A floor is not a forecast
"The options expect 3.2 %." They expect nothing. They hold a number, and one sentence about people turns it into a lower limit for what those people expect. Without the sentence it is the mistake of the [first lesson](/lab/option-implied-information/#implied-premium-idea) again: a price read as a belief.
:::

::: practice Before you print a floor
- Say whose floor it is: "Somebody who holds the whole market, with a risk aversion of one or more, expects at least 3.2 %."
- Keep it for whole markets. Hardly anybody holds one share and nothing else, so for a share the sign of the covariance is open.
- Look at the strikes. Those missing at the two ends lower the floor, and a lower floor is still true. Wide steps in between lift it, and then it is too high.
:::

::: aside What was found with it
Martin derived this floor and read it from index options. On average it lies near 5 % a year, and at the height of the crisis of 2008 it stood above 20 %. He argues that it is close to the truth [@martin2017]. Back, Crotty and Kazempour tested floors of this kind. They cannot reject that the floors hold, but they do reject that the truth lies on them. Used as forecasts for the market, they look unreasonable in many cases [@back2022].

For single shares Martin and Wagner give a formula with three priced variances: of the market, of the share and of the average share [@martin2019].
:::

```python check
import numpy as np
from math import exp, factorial, log
from scipy.special import ndtr
quiet, size, spread = 0.14, -0.10, 0.06
loss = 1 - exp(size + spread**2/2)
def O(K, falls, T=1.0):
    total = 0
    for n in range(40):
        F = 100*exp(falls*loss*T + n*(size + spread**2/2))
        s = (quiet**2*T + n*spread**2)**0.5
        d = np.log(F/K)/s + s/2
        c = F*ndtr(d) - K*ndtr(d - s)
        total = total + exp(-falls*T)*(falls*T)**n/factorial(n)*np.where(
            K < 100, c - F + K, c)
    return total
K = np.arange(1.0, 1000)
assert round(O(K, 1.0).sum()) == 159
floor = lambda fear: round(200*O(K, fear/4).sum()/1e4, 1)
earns = lambda fear: round(100*(exp((fear - 1)/4*loss) - 1), 1)
assert [floor(f) for f in (1, 2, 4, 8)] == [2.3, 2.6, 3.2, 4.4]
assert [earns(f) for f in (1, 2, 4, 8)] == [0.0, 2.4, 7.3, 17.8]
assert round(75*loss, 1) == 7.0 and round(175*loss, 1) == 16.4
assert round(2*159/100**2, 3) == 0.032
assert log(1.12) + log(0.90) > 0
rng = np.random.default_rng(3)
N = rng.poisson(0.25, 400000)
R = np.exp(quiet*rng.normal(size=len(N)) + size*N
           + spread*np.sqrt(N)*rng.normal(size=len(N)))
for g, side in ((0.5, 1), (1, 0), (2, -1), (5, -1)):
    m = R**-g/np.mean(R**-g)
    r = R/np.mean(m*R)            # over the forward of this investor
    gap = np.mean(m*r*r) - 1 - (r.mean() - 1)
    assert np.isclose(gap, np.cov(m*r, r)[0, 1], atol=1e-6)
    assert np.sign(round(gap, 6)) == side, (g, gap)
```

=== read | implied-premium-event | The move an event is priced for
skills: implied.variance-premium
minutes: 9
level: advanced

SYB202 is a single company. In twenty days it reports its results. Its options at the money stand like this.

| Days to expiry | Volatility |
|---|---|
| 16 | 32.0 % |
| 30 | 38.2 % |
| 58 | 35.4 % |
| 90 | 34.2 % |

Do traders expect a rough month and then a calm one? No. They expect one day. Every option that lives past the report carries it, and the shorter its life, the larger the share of that one day.

::: statement Taking the event out
Let the variance of the log price add up over days. Quiet days bring $\sigma^2$ a year, and the report brings $e^2$ on a known day, independent of the rest. An option that expires after $T$ years, past the report, has the total variance $w(T) = \sigma^2 T + e^2$.

Two expiries $T_1 < T_2$ after the report give

$$ {#eq:event}
\sigma^2 = \frac{w_2 - w_1}{T_2 - T_1}, \qquad
e^2 = \frac{w_1 T_2 - w_2 T_1}{T_2 - T_1}.
$$

An expiry $T_0$ before the report gives $\sigma^2 = w_0/T_0$ directly, and then $e^2 = w_1 - \sigma^2 T_1$. If the surprise is normal, the average size of the move is $e\sqrt{2/\pi} \approx 0.8\,e$.
:::

::: proof Two equations, two unknowns
Independent parts add their variances, so $w_1 = \sigma^2T_1 + e^2$ and $w_2 = \sigma^2T_2 + e^2$. Subtract them and the event is gone, which gives $\sigma^2$. Put it back into $w_1$:

$$
e^2 = w_1 - T_1\,\frac{w_2 - w_1}{T_2 - T_1} = \frac{w_1T_2 - w_2T_1}{T_2 - T_1}.
$$

A normal variable with mean zero and spread $e$ has the average absolute value $e\sqrt{2/\pi}$.
:::

::: example SYB202, thirty and fifty-eight days
Over 30 days the total variance is 0.382² × 30/365 = 0.01199, and over 58 days 0.01991. That leaves a variance of 0.0035 for the event, which is a spread of 5.9 % and an average size of 4.7 %. The market was built with 6.0 and 4.8.

The day after the report, the first of these options falls back to about 32 %. People call that the crush, as if the buyers had been robbed. It was in the price: they paid for one large day, and the day is over.
:::

::: pitfall Three ways to get it wrong
**The straddle.** The 30-day call and put at the money cost 8.7 % of the price together. That is often quoted as "the move the report is priced for". It also pays for thirty days of ordinary shaking. The report's own average move is 4.8 %.

**Rounding.** Let each volatility be off by half a point, in opposite directions. The event's spread then comes out anywhere between 4.7 % and 6.9 %. With the expiry before the report the range is 5.5 % to 6.4 %. Take that one when it exists.

**A slope without an event.** After a shock, volatility is high and expected to calm down. Say it stands at 40 % for 30 days and at 36 % for 58. The formula reports a day of 7.2 %, and there is none on the calendar.
:::

And it is a price, not a forecast. The first lesson of this module applies to a single day as well as to a year. Patell and Wolfson looked for the pattern around earnings dates as early as 1979 [@patell1979]. Dubinsky, Johannes, Kaeck and Seeger built models for it. They find that the priced uncertainty is large, that it varies over time, and that it says something about the volatility that follows [@dubinsky2019].

::: practice Report it like this
- Name the date, the expiries you used, and whether one of them lies before the event.
- Give a range: move both volatilities by half their spread between bid and ask, and solve again.
- Write: "The options price a one-day move with a spread of 5.9 % (4.7 to 6.9). That is an average absolute move of 4.7 %."
:::

```python check
import numpy as np
from scipy.special import ndtr
def event(v1, v2, d1=30, d2=58):
    T1, T2 = d1/365, d2/365
    w1, w2 = v1*v1*T1, v2*v2*T2
    return 100*np.sqrt((w1*T2 - w2*T1)/(T2 - T1))
for d, told in ((16, 32.0), (30, 38.2), (58, 35.4), (90, 34.2)):
    w = 0.32**2*d/365 + (0.06**2 if d > 20 else 0)
    assert round(100*np.sqrt(w*365/d), 1) == told
assert round(event(.382, .354), 1) == 5.9
assert round(0.382**2*30/365, 5) == 0.01199
assert round(0.354**2*58/365, 5) == 0.01991
assert round(event(.382, .354)**2/1e4, 4) == 0.0035
assert round(event(.382, .354)*np.sqrt(2/np.pi), 1) == 4.7
assert round(6*np.sqrt(2/np.pi), 1) == 4.8
assert round(event(.377, .359), 1) == 4.7 and round(event(.387, .349), 1) == 6.9
one = lambda v1, v0: 100*np.sqrt((v1*v1 - v0*v0)*30/365)
assert round(one(.377, .325), 1) == 5.5 and round(one(.387, .315), 1) == 6.4
s = 0.382*np.sqrt(30/365)
assert round(200*(2*ndtr(s/2) - 1), 1) == 8.7
assert round(event(.40, .36), 1) == 7.2
```

=== numeric | implied-premium-least | The least they must expect
skills: implied.priced-chances
minutes: 4
level: advanced

A fund holds a whole market, and its forward is 250. Its options run for half a year. One of each that is out of the money, at every dollar of strike, costs 610 dollars in all, paid at expiry. Somebody with a risk aversion of one or more holds nothing but this fund. What growth above interest do they expect at least, in per cent for the half year?

answer: 1.95
tol: 0.05
unit: %
hint: In this strip every strike counts the same.
hint: The weight of each option is 2 over the squared forward.
explain: 2 × 610 / 62,500 is 0.0195. If the year is made of two such halves, that is about 3.9 % a year.

```python check
answer = 100*2*610/250**2
assert round(answer, 2) == 1.95 and round(2*answer, 1) == 3.9
```

=== numeric | implied-premium-earnings | One day, out of two volatilities
skills: implied.variance-premium
minutes: 4
level: advanced

A company reports in 15 days. Its option that expires in 10 days has a volatility of 30 %, the one that expires in 20 days has 45 %. Quiet days are all alike, and a year has 365. What spread, in per cent, do the prices give to the move on the day of the report?

answer: 7.9
tol: 0.15
unit: %
hint: Total variance is the squared volatility times the time in years.
hint: The option before the report tells you what 20 quiet days would be worth.
explain: 0.45² less 0.30² is 0.1125 a year. Over 20/365 of a year that is 0.00616, and its root is 7.9 %.

```python check
answer = 100*((0.45**2 - 0.30**2)*20/365)**0.5
```

=== quiz | implied-premium-press | A headline about a crash
skills: implied.priced-chances
minutes: 3
level: advanced

A ticket that pays 1 dollar if SYA101 stands below 80 in a year costs 13 cents. Today it stands at 100. Which sentence may a newspaper print?

- [ ] Investors give a loss of 20 % a chance of 13 %. :: Belief and price differ by the kernel, and falls are where it is largest.
- [ ] The market overestimates the danger, which comes in 4 years of 100. :: A premium for insurance is no error about fires.
- [ ] The true chance of a loss of 20 % must exceed 13 %. :: For losses of the whole market the price lies above the chance, not below it.
- [x] Insurance against a loss of 20 % costs 13 cents a dollar. :: That is what was traded, and it needs no theory.
hint: What was bought and sold: an opinion or a policy?
explain: A price is chance times fear. Only the product was traded.

=== multi | implied-premium-holds | What follows from the gap?
skills: implied.variance-premium, implied.priced-chances
minutes: 4
level: advanced

Over twenty years the priced variance of an index stood above the realised one by a third. Which of these follow? Choose every one that does.

- [x] Buyers of this insurance paid more than they got back, on average. :: That is the gap in other words.
- [ ] The options were mispriced. :: They were dearer than their average payment, as every insurance is. Whether too dear is another question.
- [x] The size of the gap depends on how many falls the twenty years held. :: A single fall can cost eleven good months.
- [ ] The implied volatility is useless as a forecast. :: It can be too high and still rise and fall with what comes.
- [ ] A seller of variance will make money in the next twenty years. :: The seller is paid for a risk, and the next twenty years may bring it.
hint: Separate what was seen from what it means.
explain: The gap is a fact about a sample. Its cause, its fairness and its future are three further claims.

=== case | implied-premium-fund | A fund that never sleeps badly
skills: implied.variance-premium, implied.priced-chances
minutes: 7
level: advanced

You advise a pension fund. A manager offers to sell variance on SYA101 for it, month after month. The offer shows ten years.

| Ten years, 120 months | |
|---|---|
| Average gain a month, squared points | 129 |
| Months with a gain | 117 of 120 |
| Sharpe ratio, a year | 7.3 |
| t statistic | 23.2 |
| Largest daily loss of the index in the period | 2.7 % |

Below it stands: "Options are systematically overpriced. The evidence is significant beyond any doubt."

step: Which number on the page do you look at first?
- [x] The largest daily loss of the index: 2.7 %. :: The decade held no fall. So the page cannot show what the business is paid for.
- [ ] The t statistic: 23 leaves no room for chance. :: It is built on the spread of calm months, and only on them.
- [ ] The Sharpe ratio: anything above 3 must be a fraud. :: No fraud is needed. One decade in twelve produces it by luck.
- [ ] The number of months: 120 are too few for a test. :: For the calm part 120 are plenty. For the falls 480 would be few.
explain: Ask what the seller insures, then look for it in the sample. It is not there.

step: You know from longer records that such a market falls about once in four years. What gain a month do you expect?
- [ ] About 129, the average of all the months there are. :: It is the average of a sample that left out the losses.
- [ ] Zero, since fair prices leave nothing to either side. :: Fair prices for insurance still leave the insurer a reward.
- [x] About 100, once a fall in 48 months is counted. :: A fall costs some 1,630 points, and 136 less 1,632/48 is 102.
- [ ] Below zero, since the falls eat all the gains. :: Here they eat about a quarter of them.
explain: Put the missing event back in with its own chance and its own cost. That is worth more than a standard error.

step: What may the manager write?
- [ ] "Options on this fund cost more than they should." :: Dear is not wrong. The buyers insured something that did not happen.
- [x] "Net, buyers paid 129 a month, and no fall came." :: It says what was seen. The next line must say that a month with a fall loses about 1,500.
- [ ] "In ten years the strategy has shown no risk." :: Ten years revealed only that it did not strike.
- [ ] "A fall is less likely than the market believes." :: Ten years without a fall happen in 8 decades of 100 at the true rate.
explain: An honest page names the event it is paid for, and says that the record does not contain it.

```python check
import numpy as np
v = 332.0
rng = np.random.default_rng(8)
shake = 0.14/np.sqrt(252)*rng.normal(size=(480, 21))
falls = rng.poisson(0.25/252, size=(480, 21))
jump = falls*-0.10 + np.sqrt(falls)*0.06*rng.normal(size=(480, 21))
r = (shake + jump)[:120]
g = v - 12e4*(r**2).sum(1)
assert falls[:120].sum() == 0 and round(g.mean()) == 129
assert (g > 0).sum() == 117
assert round(np.sqrt(12)*g.mean()/g.std(ddof=1), 1) == 7.3
assert round(np.sqrt(120)*g.mean()/g.std(ddof=1), 1) == 23.2
assert round(100*(1 - np.exp(r.min())), 1) == 2.7
cost = 12e4*(0.10**2 + 0.06**2)
assert round(cost) == 1632 and round(136 - cost/48) == 102
```
